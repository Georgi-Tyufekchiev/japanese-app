import AVFoundation
import Speech

// On-device Japanese speech recognition for cards answered aloud (docs/speaking.md). Returns what was heard; whether
// it matches the card is decided in TypeScript (utils/voiceMatch.ts). No contextual strings: what the recogniser hears
// unprompted is the point.

enum SpeechRecognitionPermission {
  static var granted: Bool { SFSpeechRecognizer.authorizationStatus() == .authorized }

  static func request(_ done: @escaping (Bool) -> Void) {
    SFSpeechRecognizer.requestAuthorization { status in done(status == .authorized) }
  }
}

/// SFSpeechRecognizer for ja-JP, on the device only.
final class LegacyRecognition: @unchecked Sendable {
  private static var active: LegacyRecognition?
  private let recognizer: SFSpeechRecognizer
  private let request = SFSpeechAudioBufferRecognitionRequest()
  private var task: SFSpeechRecognitionTask?
  private var capture: MicrophoneCapture?
  private let lock = NSLock()
  private var latest: SFSpeechRecognitionResult?
  private var endedAt: Date?
  private var heardSpeech = false
  private var finished = false
  private var startMs = 0
  private let done: ([String: Any]) -> Void

  private init(recognizer: SFSpeechRecognizer, done: @escaping ([String: Any]) -> Void) {
    self.recognizer = recognizer
    self.done = done
  }

  /// Whether ja-JP recognition runs on this device (deviceInfo's legacyOnDevice; the screens choose the engine by it).
  static var onDeviceJapanese: Bool {
    SFSpeechRecognizer(locale: Locale(identifier: "ja-JP"))?.supportsOnDeviceRecognition ?? false
  }

  /// The ja-JP recogniser, or why it can't listen on the device.
  private static func japanese() -> (recognizer: SFSpeechRecognizer?, failure: [String: Any]?) {
    guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "ja-JP")) else {
      return (nil, speechFailure("unsupported", "No Japanese recogniser on this device."))
    }
    guard recognizer.supportsOnDeviceRecognition else {
      return (nil, speechFailure("notOnDevice", "SFSpeechRecognizer has no on-device Japanese here, and the app never sends audio to Apple. Use SpeechTranscriber."))
    }
    guard recognizer.isAvailable else {
      return (nil, speechFailure("unavailable", "The recogniser isn’t available right now."))
    }
    return (recognizer, nil)
  }

  /// Nothing to make ahead: it starts at once. Nil when it can run, else why not.
  static func check() -> [String: Any]? {
    japanese().failure
  }

  static func run(maxSeconds: Double, called: Date, done: @escaping ([String: Any]) -> Void) {
    guard SpeechRecognitionPermission.granted else {
      done(speechFailure("noPermission", "Allow speech recognition in Settings."))
      return
    }
    let found = japanese()
    guard let recognizer = found.recognizer else {
      done(found.failure ?? speechFailure("unsupported", "No Japanese recogniser on this device."))
      return
    }
    let run = LegacyRecognition(recognizer: recognizer, done: done)
    active = run
    run.start(maxSeconds: maxSeconds, called: called)
  }

  private func start(maxSeconds: Double, called: Date) {
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = true
    task = recognizer.recognitionTask(with: request) { [weak self] result, error in
      guard let self else { return }
      if let result {
        self.lock.lock()
        self.latest = result
        self.lock.unlock()
        if result.isFinal { DispatchQueue.main.async { self.finish(error: nil) } }
      } else if let error {
        DispatchQueue.main.async { self.finish(error: error) }
      }
    }
    let capture = MicrophoneCapture(
      onBuffer: { [weak self] buffer in self?.request.append(buffer) },
      onStop: { [weak self] _, heard in
        guard let self else { return }
        self.endedAt = Date()
        self.heardSpeech = heard
        self.request.endAudio()
        // The final result usually follows within a second; don't wait forever for it.
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in self?.finish(error: nil) }
      }
    )
    self.capture = capture
    if let failure = capture.start(maxSeconds: maxSeconds) {
      task?.cancel()
      finished = true
      LegacyRecognition.active = nil
      done(failure)
      return
    }
    startMs = Int(Date().timeIntervalSince(called) * 1000)
  }

  private func finish(error: Error?) {
    guard !finished else { return }
    // An error or a final result can come before the microphone stops; stop it first.
    if endedAt == nil {
      capture?.stop(.cancelled)
    }
    finished = true
    LegacyRecognition.active = nil
    lock.lock()
    let result = latest
    lock.unlock()
    let ms = Int(Date().timeIntervalSince(endedAt ?? Date()) * 1000)
    if result == nil, let error, heardSpeech {
      done(speechFailure("failed", error.localizedDescription))
      return
    }
    let transcript = result?.bestTranscription.formattedString ?? ""
    let alternatives = (result?.transcriptions ?? []).map(\.formattedString).filter { $0 != transcript }
    done(["engine": "legacy", "transcript": transcript, "alternatives": alternatives, "ms": ms, "startMs": startMs])
  }
}

#if compiler(>=6.2) // Xcode 26: SpeechAnalyzer and SpeechTranscriber
/// Microphone buffers on their way to the analyzer. Until the analyzer's format is known they wait here (copied), so
/// the microphone starts before the analyzer does and nothing said in between is lost.
@available(iOS 26.0, *)
final class TranscriberAudio: @unchecked Sendable {
  private let lock = NSLock()
  private let feed: AsyncStream<AnalyzerInput>.Continuation
  private var waiting: [AVAudioPCMBuffer] = []
  private var target: AVAudioFormat?
  private var converter: BufferConverter?
  private var ended = false

  init(feed: AsyncStream<AnalyzerInput>.Continuation) {
    self.feed = feed
  }

  func push(_ buffer: AVAudioPCMBuffer) {
    lock.lock()
    defer { lock.unlock() }
    if ended { return }
    if target == nil {
      waiting.append(Self.copy(buffer) ?? buffer)
    } else {
      send(buffer)
    }
  }

  /// The analyzer's format: what waited is converted and sent, and every later buffer goes straight on.
  func begin(format: AVAudioFormat) {
    lock.lock()
    defer { lock.unlock() }
    target = format
    for buffer in waiting { send(buffer) }
    waiting = []
  }

  /// No more audio: the analyzer's input ends after what was sent.
  func end() {
    lock.lock()
    defer { lock.unlock() }
    ended = true
    waiting = []
    feed.finish()
  }

  /// Converts and sends one buffer (the lock is held).
  private func send(_ buffer: AVAudioPCMBuffer) {
    guard let target else { return }
    if converter == nil { converter = BufferConverter(from: buffer.format, to: target) }
    if let converted = converter?.convert(buffer) { feed.yield(AnalyzerInput(buffer: converted)) }
  }

  /// A copy of a tap's buffer, in case the engine reuses its memory.
  private static func copy(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard let source = buffer.floatChannelData,
          let out = AVAudioPCMBuffer(pcmFormat: buffer.format, frameCapacity: buffer.frameLength),
          let destination = out.floatChannelData
    else { return nil }
    out.frameLength = buffer.frameLength
    let frames = Int(buffer.frameLength)
    let channels = Int(buffer.format.channelCount)
    if buffer.format.isInterleaved {
      destination[0].update(from: source[0], count: frames * channels)
    } else {
      for channel in 0..<channels {
        destination[channel].update(from: source[channel], count: frames)
      }
    }
    return out
  }
}

/// What is made ahead of a tap: the locale, the model check and the audio format once, and one analyzer (prepared to
/// analyze) waiting for the next run. An analyzer is finished at the end of its run and takes no more audio, so the
/// next one is made as soon as a run ends.
@available(iOS 26.0, *)
actor TranscriberPreparation {
  static let shared = TranscriberPreparation()

  struct Ready: @unchecked Sendable {
    let transcriber: SpeechTranscriber
    let analyzer: SpeechAnalyzer
    let format: AVAudioFormat
  }

  enum Outcome: Sendable {
    case ready(Ready)
    case failed(code: String, message: String)
  }

  private var locale: Locale?
  private var assetsInstalled = false
  private var format: AVAudioFormat?
  private var ready: Ready?
  private var preparing: Task<Outcome, Never>?

  /// Makes the next run's analyzer unless one is waiting or on its way.
  func prepare() async -> Outcome {
    if let ready { return .ready(ready) }
    return await startPreparing().value
  }

  /// The waiting analyzer (made now when none is); no later run gets it.
  func take() async -> Outcome {
    if ready == nil {
      let outcome = await startPreparing().value
      guard case .ready = outcome else { return outcome }
    }
    guard let made = ready else { return .failed(code: "failed", message: "SpeechTranscriber wasn’t ready.") }
    ready = nil
    return .ready(made)
  }

  private func startPreparing() -> Task<Outcome, Never> {
    if let preparing { return preparing }
    let task = Task { () -> Outcome in
      let outcome = await self.make()
      await self.finished(outcome)
      return outcome
    }
    preparing = task
    return task
  }

  private func finished(_ outcome: Outcome) {
    preparing = nil
    if case .ready(let made) = outcome { ready = made }
  }

  private func make() async -> Outcome {
    if self.locale == nil {
      let supported = await SpeechTranscriber.supportedLocales
      self.locale = supported.first(where: { $0.identifier(.bcp47) == "ja-JP" })
        ?? supported.first(where: { $0.language.languageCode?.identifier == "ja" })
    }
    guard let locale = self.locale else {
      return .failed(code: "unsupported", message: "SpeechTranscriber has no Japanese on this device.")
    }
    let transcriber = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [])
    if !assetsInstalled {
      do {
        if let installation = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
          try await installation.downloadAndInstall()
        }
        assetsInstalled = true
      } catch {
        return .failed(code: "assets", message: "Couldn’t install the Japanese model: \(error.localizedDescription)")
      }
    }
    if self.format == nil {
      self.format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber])
    }
    guard let format = self.format else {
      return .failed(code: "unsupported", message: "No audio format for SpeechTranscriber.")
    }
    let analyzer = SpeechAnalyzer(modules: [transcriber])
    // Loads what the analyzer needs now rather than when the audio comes. Not fatal: start() does it otherwise.
    try? await analyzer.prepareToAnalyze(in: format)
    return .ready(Ready(transcriber: transcriber, analyzer: analyzer, format: format))
  }
}

/// SpeechTranscriber (iOS 26) for Japanese, installing its model through AssetInventory when it is missing.
@available(iOS 26.0, *)
enum TranscriberRecognition {
  static func run(maxSeconds: Double, called: Date) async -> [String: Any] {
    let (inputs, feed) = AsyncStream<AnalyzerInput>.makeStream()
    let audio = TranscriberAudio(feed: feed)
    let (stops, stopped) = AsyncStream<Date>.makeStream()

    // The microphone first: what is said while the analyzer gets ready waits in `audio`.
    let mic: (capture: MicrophoneCapture?, listening: Date, failure: [String: Any]?) = await withCheckedContinuation { continuation in
      DispatchQueue.main.async {
        let capture = MicrophoneCapture(
          onBuffer: { buffer in audio.push(buffer) },
          onStop: { _, _ in
            stopped.yield(Date())
            stopped.finish()
          }
        )
        let failure = capture.start(maxSeconds: maxSeconds)
        continuation.resume(returning: (failure == nil ? capture : nil, Date(), failure))
      }
    }
    guard let capture = mic.capture else {
      audio.end()
      return mic.failure ?? speechFailure("engine", "The microphone didn’t start.")
    }
    let startMs = Int(mic.listening.timeIntervalSince(called) * 1000)
    func stopListening() {
      DispatchQueue.main.async { capture.stop(.cancelled) }
      audio.end()
    }

    let outcome = await TranscriberPreparation.shared.take()
    guard case .ready(let ready) = outcome else {
      stopListening()
      if case .failed(let code, let message) = outcome { return speechFailure(code, message) }
      return speechFailure("failed", "SpeechTranscriber wasn’t ready.")
    }
    audio.begin(format: ready.format)
    let collector = Task { () -> [String] in
      var finals: [String] = []
      do {
        for try await result in ready.transcriber.results where result.isFinal {
          finals.append(String(result.text.characters))
        }
      } catch {}
      return finals
    }
    do {
      try await ready.analyzer.start(inputSequence: inputs)
    } catch {
      stopListening()
      collector.cancel()
      prepareNext()
      return speechFailure("failed", error.localizedDescription)
    }

    var stopIterator = stops.makeAsyncIterator()
    let ended = await stopIterator.next() ?? Date()
    audio.end()
    do {
      try await ready.analyzer.finalizeAndFinishThroughEndOfInput()
    } catch {
      collector.cancel()
      prepareNext()
      return speechFailure("failed", error.localizedDescription)
    }
    let finals = await collector.value
    let ms = Int(Date().timeIntervalSince(ended) * 1000)
    prepareNext()
    return ["engine": "transcriber", "transcript": finals.joined(), "alternatives": [String](), "ms": ms, "startMs": startMs]
  }

  /// Does the slow setup ahead of a tap: { ready, ms } or the failure a run would give.
  static func prepare(called: Date) async -> [String: Any] {
    switch await TranscriberPreparation.shared.prepare() {
    case .ready:
      return ["ready": true, "ms": Int(Date().timeIntervalSince(called) * 1000)]
    case .failed(let code, let message):
      return speechFailure(code, message)
    }
  }

  /// The next run's analyzer, made while the learner reads the result.
  private static func prepareNext() {
    Task { _ = await TranscriberPreparation.shared.prepare() }
  }
}
#endif

enum SpeechRecognition {
  static func run(maxSeconds: Double, engine: String, done: @escaping ([String: Any]) -> Void) {
    let called = Date()
    if engine == "legacy" {
      LegacyRecognition.run(maxSeconds: maxSeconds, called: called, done: done)
      return
    }
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      guard MicrophonePermission.granted else {
        done(speechFailure("noPermission", "Allow the microphone in Settings."))
        return
      }
      Task {
        let result = await TranscriberRecognition.run(maxSeconds: maxSeconds, called: called)
        DispatchQueue.main.async { done(result) }
      }
      return
    }
    done(speechFailure("needsIOS26", "SpeechTranscriber needs iOS 26."))
    #else
    done(speechFailure("needsIOS26", "This build has no SpeechTranscriber (Xcode 26 needed)."))
    #endif
  }

  /// The slow setup ahead of a tap (the screens call it when they open): { ready, ms } or a failure, which the screens
  /// ignore (a run reports it again). The legacy engine has nothing to make ahead.
  static func prepare(engine: String, done: @escaping ([String: Any]) -> Void) {
    let called = Date()
    if engine == "legacy" {
      done(LegacyRecognition.check() ?? ["ready": true, "ms": 0])
      return
    }
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      Task {
        let result = await TranscriberRecognition.prepare(called: called)
        DispatchQueue.main.async { done(result) }
      }
      return
    }
    done(speechFailure("needsIOS26", "SpeechTranscriber needs iOS 26."))
    #else
    done(speechFailure("needsIOS26", "This build has no SpeechTranscriber (Xcode 26 needed)."))
    #endif
  }
}
