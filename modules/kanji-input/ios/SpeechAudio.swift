import AVFoundation

// The microphone for cards answered aloud (docs/speaking.md), shared by both recognition engines
// (SpeechRecognition.swift). Native code only collects input; what it means is decided in TypeScript
// (services/voice.ts).

/// A failure the JS side shows by its code: `["error": code, "message": text]`.
func speechFailure(_ code: String, _ message: String) -> [String: Any] {
  ["error": code, "message": message]
}

/// The app's audio session is playback (expo-audio's `playsInSilentMode`, utils/speech.ts). Recording needs
/// play-and-record for a moment; afterwards the session is put back as it was, still active, so expo-audio and
/// expo-speech carry on without noticing.
enum RecordingSession {
  struct Saved {
    let category: AVAudioSession.Category
    let mode: AVAudioSession.Mode
    let options: AVAudioSession.CategoryOptions
  }

  static func begin() throws -> Saved {
    let session = AVAudioSession.sharedInstance()
    let saved = Saved(category: session.category, mode: session.mode, options: session.categoryOptions)
    var options: AVAudioSession.CategoryOptions = [.defaultToSpeaker]
    #if compiler(>=6.2) // Xcode 26 renamed it (as expo-audio does)
    options.insert(.allowBluetoothHFP)
    #else
    options.insert(.allowBluetooth)
    #endif
    try session.setCategory(.playAndRecord, mode: .default, options: options)
    try session.setActive(true)
    return saved
  }

  static func end(_ saved: Saved) {
    try? AVAudioSession.sharedInstance().setCategory(saved.category, mode: saved.mode, options: saved.options)
  }
}

enum MicrophonePermission {
  static var granted: Bool {
    if #available(iOS 17.0, *) {
      return AVAudioApplication.shared.recordPermission == .granted
    }
    return AVAudioSession.sharedInstance().recordPermission == .granted
  }

  static func request(_ done: @escaping (Bool) -> Void) {
    if #available(iOS 17.0, *) {
      AVAudioApplication.requestRecordPermission(completionHandler: done)
    } else {
      AVAudioSession.sharedInstance().requestRecordPermission(done)
    }
  }
}

/// Speech has started once the level stays above the threshold for a moment; it has ended after `endSilence`
/// seconds below it.
struct SilenceDetector {
  static let thresholdDb: Float = -42
  static let speechToStart: Double = 0.1
  static let endSilence: Double = 0.8

  private(set) var heardSpeech = false
  /// The loudness of the last buffer fed (RMS, dBFS), for the live level.
  private(set) var lastDb: Float?
  private var spoken: Double = 0
  private var silent: Double = 0

  /// A buffer's loudness (RMS of the first channel, dBFS); nil for an empty buffer.
  static func decibels(_ buffer: AVAudioPCMBuffer) -> Float? {
    guard let channels = buffer.floatChannelData, buffer.frameLength > 0 else { return nil }
    let count = Int(buffer.frameLength)
    let samples = channels[0]
    var sum: Float = 0
    for i in 0..<count { sum += samples[i] * samples[i] }
    return 20 * log10(max(sqrt(sum / Float(count)), 1e-7))
  }

  /// Feeds one buffer; true once speech has started and then stopped.
  mutating func feed(_ buffer: AVAudioPCMBuffer) -> Bool {
    guard buffer.format.sampleRate > 0, let db = Self.decibels(buffer) else { return false }
    lastDb = db
    let seconds = Double(buffer.frameLength) / buffer.format.sampleRate
    if db > Self.thresholdDb {
      spoken += seconds
      silent = 0
      if spoken >= Self.speechToStart { heardSpeech = true }
    } else if heardSpeech {
      silent += seconds
    } else {
      spoken = 0
    }
    return heardSpeech && silent >= Self.endSilence
  }
}

/// Converts microphone buffers to another format (a sample-rate converter keeps state between buffers).
final class BufferConverter {
  let output: AVAudioFormat
  private let converter: AVAudioConverter

  init?(from input: AVAudioFormat, to output: AVAudioFormat) {
    guard let converter = AVAudioConverter(from: input, to: output) else { return nil }
    self.output = output
    self.converter = converter
  }

  func convert(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    let ratio = output.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 1024
    guard let out = AVAudioPCMBuffer(pcmFormat: output, frameCapacity: capacity) else { return nil }
    var given = false
    var error: NSError?
    let status = converter.convert(to: out, error: &error) { _, inputStatus in
      if given {
        inputStatus.pointee = .noDataNow
        return nil
      }
      given = true
      inputStatus.pointee = .haveData
      return buffer
    }
    if status == .error || error != nil { return nil }
    return out.frameLength > 0 ? out : nil
  }
}

/// The microphone, through AVAudioEngine: hands every buffer on, and stops on silence after speech, at
/// `maxSeconds`, or when told. One capture at a time.
final class MicrophoneCapture: @unchecked Sendable {
  /// `tap`: the learner tapped stop (`stopCurrent`).
  enum Stop: String {
    case silence, time, cancelled, tap
  }

  private static var current: MicrophoneCapture?
  /// Given each buffer's loudness (dBFS) while listening, on the main queue: the module's `onVoiceLevel` event,
  /// set while JavaScript listens to it. TypeScript turns it into the ring's level (utils/voice.ts).
  static var onLevel: ((Float) -> Void)?

  /// Ends the capture that is listening, as the silence would (tap to stop): what was heard so far is kept. False
  /// when nothing is listening. Call on the main queue.
  @discardableResult
  static func stopCurrent() -> Bool {
    guard let capture = current else { return false }
    capture.stop(.tap)
    return true
  }
  private let engine = AVAudioEngine()
  private let lock = NSLock()
  private var detector = SilenceDetector()
  private var stopped = false
  private var saved: RecordingSession.Saved?
  private let onBuffer: (AVAudioPCMBuffer) -> Void
  private let onStop: (Stop, Bool) -> Void

  /// `onStop(reason, heardSpeech)` runs once, on the main queue.
  init(onBuffer: @escaping (AVAudioPCMBuffer) -> Void, onStop: @escaping (Stop, Bool) -> Void) {
    self.onBuffer = onBuffer
    self.onStop = onStop
  }

  static var busy: Bool { current != nil }

  /// Returns an error code, or nil once listening.
  func start(maxSeconds: Double) -> [String: Any]? {
    if MicrophoneCapture.current != nil { return speechFailure("busy", "Already listening.") }
    if !MicrophonePermission.granted { return speechFailure("noPermission", "Allow the microphone in Settings.") }
    do {
      saved = try RecordingSession.begin()
    } catch {
      return speechFailure("session", error.localizedDescription)
    }
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else {
      restoreSession()
      return speechFailure("noMicrophone", "No microphone input.")
    }
    input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, _ in
      self?.handle(buffer)
    }
    engine.prepare()
    do {
      try engine.start()
    } catch {
      input.removeTap(onBus: 0)
      restoreSession()
      return speechFailure("engine", error.localizedDescription)
    }
    MicrophoneCapture.current = self
    DispatchQueue.main.asyncAfter(deadline: .now() + max(1, maxSeconds)) { [weak self] in
      self?.stop(.time)
    }
    return nil
  }

  var inputFormat: AVAudioFormat { engine.inputNode.outputFormat(forBus: 0) }

  private func handle(_ buffer: AVAudioPCMBuffer) {
    lock.lock()
    if stopped {
      lock.unlock()
      return
    }
    let ended = detector.feed(buffer)
    let db = detector.lastDb
    lock.unlock()
    onBuffer(buffer)
    if let db {
      DispatchQueue.main.async { MicrophoneCapture.onLevel?(db) }
    }
    if ended {
      DispatchQueue.main.async { [weak self] in self?.stop(.silence) }
    }
  }

  func stop(_ reason: Stop) {
    lock.lock()
    if stopped {
      lock.unlock()
      return
    }
    stopped = true
    let heard = detector.heardSpeech
    lock.unlock()
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    restoreSession()
    if MicrophoneCapture.current === self { MicrophoneCapture.current = nil }
    onStop(reason, heard)
  }

  private func restoreSession() {
    if let saved {
      RecordingSession.end(saved)
      self.saved = nil
    }
  }
}
