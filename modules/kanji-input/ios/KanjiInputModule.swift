import ExpoModulesCore
import UIKit

// Native input for the installed app (services/nativeInput.ts); the tests run without this module.
public class KanjiInputModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KanjiInput")

    // While listening (recognition), each microphone buffer's loudness: { db } (RMS, dBFS), for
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

    // Cards answered aloud (docs/speaking.md). Each returns its result, or ["error": code, "message": text].

    // The hardware model ("iPhone18,2") and the iOS version, and whether SFSpeechRecognizer has on-device Japanese
    // here (the cards choose the engine by it).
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

    // Tap to stop: ends the recognition that is listening, as the silence would, so it returns what was
    // heard so far (stoppedBy "tap"). False when nothing is listening.
    AsyncFunction("stopListening") { () -> Bool in
      MicrophoneCapture.stopCurrent()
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
  }
}
