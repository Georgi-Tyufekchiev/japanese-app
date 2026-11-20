import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

// Apple's on-device model for the speaking test (docs/speaking.md 3.3). Text in, text out: the prompt is built and
// the answer checked in TypeScript (utils/dialoguePrompt.ts).
enum OnDeviceModel {
  /// "available", or why the model can't run: deviceNotEligible, appleIntelligenceNotEnabled, modelNotReady,
  /// unavailable (a reason this build doesn't know), needsIOS26, noFramework (built without the iOS 26 SDK).
  static func availability() -> String {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      return availabilityNow()
    }
    return "needsIOS26"
    #else
    return "noFramework"
    #endif
  }

  #if canImport(FoundationModels)
  @available(iOS 26.0, *)
  private static func availabilityNow() -> String {
    let availability = SystemLanguageModel.default.availability
    if case .available = availability { return "available" }
    if case .unavailable(let reason) = availability {
      switch reason {
      case .deviceNotEligible: return "deviceNotEligible"
      case .appleIntelligenceNotEnabled: return "appleIntelligenceNotEnabled"
      case .modelNotReady: return "modelNotReady"
      default: return "unavailable"
      }
    }
    return "unavailable"
  }
  #endif

  static func generate(instructions: String, prompt: String, done: @escaping ([String: Any]) -> Void) {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      let state = availabilityNow()
      guard state == "available" else {
        done(speechFailure(state, "The on-device model can’t run."))
        return
      }
      Task {
        let started = Date()
        do {
          let session = LanguageModelSession(instructions: instructions)
          let response = try await session.respond(to: prompt)
          let ms = Int(Date().timeIntervalSince(started) * 1000)
          let text: String = response.content
          DispatchQueue.main.async { done(["text": text, "ms": ms]) }
        } catch {
          let message = String(describing: error)
          DispatchQueue.main.async { done(speechFailure("generation", message)) }
        }
      }
      return
    }
    done(speechFailure("needsIOS26", "The on-device model needs iOS 26."))
    #else
    done(speechFailure("noFramework", "This build has no Foundation Models (Xcode 26 needed)."))
    #endif
  }
}
