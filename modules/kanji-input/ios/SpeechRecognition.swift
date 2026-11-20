import AVFoundation
import Speech

// On-device Japanese speech recognition for the speaking test (docs/speaking.md 3.2). Returns what was heard;
// whether it matches is decided in TypeScript (utils/speakingTest.ts). No contextual strings: the test is what the
// recogniser hears unprompted.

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
  private let done: ([String: Any]) -> Void

  private init(recognizer: SFSpeechRecognizer, done: @escaping ([String: Any]) -> Void) {
    self.recognizer = recognizer
    self.done = done
  }

  static func run(maxSeconds: Double, done: @escaping ([String: Any]) -> Void) {
    guard SpeechRecognitionPermission.granted else {
      done(speechFailure("noPermission", "Allow speech recognition in Settings."))
      return
    }
    guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "ja-JP")) else {
      done(speechFailure("unsupported", "No Japanese recogniser on this device."))
      return
    }
    guard recognizer.supportsOnDeviceRecognition else {
      done(speechFailure("notOnDevice", "SFSpeechRecognizer has no on-device Japanese here, and the test never sends audio to Apple. Use SpeechTranscriber."))
      return
    }
    guard recognizer.isAvailable else {
      done(speechFailure("unavailable", "The recogniser isn’t available right now."))
      return
    }
    let run = LegacyRecognition(recognizer: recognizer, done: done)
    active = run
    run.start(maxSeconds: maxSeconds)
  }

  private func start(maxSeconds: Double) {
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
    }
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
    done(["engine": "legacy", "transcript": transcript, "alternatives": alternatives, "ms": ms])
  }
}

#if compiler(>=6.2) // Xcode 26: SpeechAnalyzer and SpeechTranscriber
/// SpeechTranscriber (iOS 26) for Japanese, installing its model through AssetInventory when it is missing.
@available(iOS 26.0, *)
enum TranscriberRecognition {
  static func run(maxSeconds: Double) async -> [String: Any] {
    let supported = await SpeechTranscriber.supportedLocales
    guard let locale = supported.first(where: { $0.identifier(.bcp47) == "ja-JP" })
      ?? supported.first(where: { $0.language.languageCode?.identifier == "ja" })
    else {
      return speechFailure("unsupported", "SpeechTranscriber has no Japanese on this device.")
    }
    let transcriber = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [])
    do {
      if let installation = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
        try await installation.downloadAndInstall()
      }
    } catch {
      return speechFailure("assets", "Couldn’t install the Japanese model: \(error.localizedDescription)")
    }
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
      return speechFailure("unsupported", "No audio format for SpeechTranscriber.")
    }

    let analyzer = SpeechAnalyzer(modules: [transcriber])
    let (inputs, feed) = AsyncStream<AnalyzerInput>.makeStream()
    let collector = Task { () -> [String] in
      var finals: [String] = []
      do {
        for try await result in transcriber.results where result.isFinal {
          finals.append(String(result.text.characters))
        }
      } catch {}
      return finals
    }
    do {
      try await analyzer.start(inputSequence: inputs)
    } catch {
      collector.cancel()
      return speechFailure("failed", error.localizedDescription)
    }

    let stop: (ended: Date, failure: [String: Any]?) = await withCheckedContinuation { continuation in
      DispatchQueue.main.async {
        var converter: BufferConverter?
        let capture = MicrophoneCapture(
          onBuffer: { buffer in
            if converter == nil { converter = BufferConverter(from: buffer.format, to: format) }
            if let converted = converter?.convert(buffer) { feed.yield(AnalyzerInput(buffer: converted)) }
          },
          onStop: { _, _ in continuation.resume(returning: (Date(), nil)) }
        )
        if let failure = capture.start(maxSeconds: maxSeconds) {
          continuation.resume(returning: (Date(), failure))
        }
      }
    }
    feed.finish()
    if let failure = stop.failure {
      try? await analyzer.finalizeAndFinishThroughEndOfInput()
      collector.cancel()
      return failure
    }
    do {
      try await analyzer.finalizeAndFinishThroughEndOfInput()
    } catch {
      collector.cancel()
      return speechFailure("failed", error.localizedDescription)
    }
    let finals = await collector.value
    let ms = Int(Date().timeIntervalSince(stop.ended) * 1000)
    let transcript = finals.joined()
    return ["engine": "transcriber", "transcript": transcript, "alternatives": [String](), "ms": ms]
  }
}
#endif

enum SpeechRecognition {
  static func run(maxSeconds: Double, engine: String, done: @escaping ([String: Any]) -> Void) {
    if engine == "legacy" {
      LegacyRecognition.run(maxSeconds: maxSeconds, done: done)
      return
    }
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      guard MicrophonePermission.granted else {
        done(speechFailure("noPermission", "Allow the microphone in Settings."))
        return
      }
      Task {
        let result = await TranscriberRecognition.run(maxSeconds: maxSeconds)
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
