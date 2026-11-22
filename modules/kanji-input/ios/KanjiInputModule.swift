import ExpoModulesCore
import UIKit

// Native input for the installed app (services/nativeInput.ts); the tests run without this module.
public class KanjiInputModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KanjiInput")

    // While listening (a recording or recognition), each microphone buffer's loudness: { db } (RMS, dBFS), for
    // VoiceButton's ring. Sent only while JavaScript listens.
    Events("onVoiceLevel")

    OnStartObserving {
      MicrophoneCapture.onLevel = { [weak self] db in
        self?.sendEvent("onVoiceLevel", ["db": Double(db)])
      }
    }

    OnStopObserving {
      MicrophoneCapture.onLevel = nil
    }

    // Starts watching touches (once; again if the key window changed). Call before asking `touchKind`.
    AsyncFunction("startTouchTracking") {
      TouchTypeTracker.shared.attach()
    }.runOnQueue(.main)

    // "pencil" or "finger" for the touch at this window point (the responder's pageX / pageY), or nil
    // when no recent touch is near it.
    Function("touchKind") { (x: Double, y: Double) -> String? in
      TouchTypeTracker.shared.kind(at: CGPoint(x: x, y: y))
    }

    // The lines of text in an image file, in reading order (Vision, Japanese, on the device).
    AsyncFunction("recognizeText") { (uri: String) throws -> [String] in
      try TextReader.lines(in: uri)
    }

    // The speaking test (docs/speaking.md 3). Each returns its result, or ["error": code, "message": text].

    // The hardware model ("iPhone18,2") and the iOS version, for the test's results, and whether SFSpeechRecognizer
    // has on-device Japanese here (the screens choose the engine by it).
    Function("deviceInfo") { () -> [String: Any] in
      var info = utsname()
      uname(&info)
      let model = withUnsafeBytes(of: &info.machine) { raw in
        String(decoding: raw.prefix(while: { $0 != 0 }), as: UTF8.self)
      }
      return [
        "model": model,
        "system": UIDevice.current.systemVersion,
        "legacyOnDevice": LegacyRecognition.onDeviceJapanese,
      ]
    }

    AsyncFunction("requestMicrophone") { (promise: Promise) in
      MicrophonePermission.request { granted in promise.resolve(granted) }
    }

    // Records until a pause after speech (or maxSeconds): a mono 16 kHz 16-bit WAV in Caches,
    // { uri, durationMs, sampleRate, heardSpeech, stoppedBy }.
    AsyncFunction("recordSamples") { (maxSeconds: Double, promise: Promise) in
      SpeechRecorder.record(maxSeconds: maxSeconds) { result in promise.resolve(result) }
    }.runOnQueue(.main)

    // Tap to stop: ends the recording or recognition that is listening, as the silence would, so it returns what was
    // heard so far (stoppedBy "tap"). False when nothing is listening.
    AsyncFunction("stopListening") { () -> Bool in
      MicrophoneCapture.stopCurrent()
    }.runOnQueue(.main)

    // The voice saying the text, as a WAV in Caches: { uri }. Rate on expo-speech's scale (1 = default).
    AsyncFunction("renderSpeech") { (text: String, voice: String?, rate: Double, promise: Promise) in
      SpeechRenderer.render(text: text, voice: voice, rate: rate) { result in promise.resolve(result) }
    }.runOnQueue(.main)

    AsyncFunction("requestSpeechRecognition") { (promise: Promise) in
      SpeechRecognitionPermission.request { granted in promise.resolve(granted) }
    }

    // Listens until a pause after speech (or maxSeconds) and recognises Japanese on the device.
    // engine "transcriber" (SpeechTranscriber, iOS 26) or "legacy" (SFSpeechRecognizer, on-device only):
    // { engine, transcript, alternatives, ms, startMs } where ms runs from the end of listening to the answer and
    // startMs from the call until the microphone is running.
    AsyncFunction("recognizeSpeech") { (maxSeconds: Double, engine: String, promise: Promise) in
      SpeechRecognition.run(maxSeconds: maxSeconds, engine: engine) { result in promise.resolve(result) }
    }.runOnQueue(.main)

    // The engine's slow setup ahead of the first tap (SpeechTranscriber: locale, model, format, a prepared
    // analyzer): { ready, ms } or a failure.
    AsyncFunction("prepareRecognition") { (engine: String, promise: Promise) in
      SpeechRecognition.prepare(engine: engine) { result in promise.resolve(result) }
    }.runOnQueue(.main)

    // "available" or the reason Apple's on-device model can't run (OnDeviceModel.availability).
    Function("languageModelAvailability") { () -> String in
      OnDeviceModel.availability()
    }

    // The on-device model's answer to the prompt: { text, ms }.
    AsyncFunction("generateText") { (instructions: String, prompt: String, promise: Promise) in
      OnDeviceModel.generate(instructions: instructions, prompt: prompt) { result in promise.resolve(result) }
    }

    // A guided answer in a fresh session: { fields, ms }. `spec` is JSON from TypeScript: the fields (name,
    // description, optional list {min, max}), temperature and maximumResponseTokens.
    AsyncFunction("generateFields") { (instructions: String, prompt: String, spec: String, promise: Promise) in
      OnDeviceModel.generateFields(instructions: instructions, prompt: prompt, spec: spec) { result in promise.resolve(result) }
    }

    // A conversation: one session that keeps its transcript. { id }, then { fields, ms } per turn (error
    // contextWindow when the session is full); End frees it.
    AsyncFunction("startConversation") { (instructions: String, promise: Promise) in
      OnDeviceModel.startConversation(instructions: instructions) { result in promise.resolve(result) }
    }

    AsyncFunction("converse") { (id: String, prompt: String, spec: String, promise: Promise) in
      OnDeviceModel.converse(id: id, prompt: prompt, spec: spec) { result in promise.resolve(result) }
    }

    Function("endConversation") { (id: String) in
      OnDeviceModel.endConversation(id: id)
    }
  }
}
