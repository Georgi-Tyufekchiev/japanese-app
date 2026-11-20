import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

// Apple's on-device model for the speaking test (docs/speaking.md 3.3). The prompts, the fields' names and
// descriptions, the options and every check are TypeScript's (utils/dialoguePrompt.ts, utils/talkChecks.ts); this
// file only runs the model: text in, text or named fields out, and keeps one session per conversation.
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

  /// The conversations' sessions by id (stored untyped: a stored property can't be limited to iOS 26).
  private static let conversations = Conversations()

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

  /// A request's options from its spec: temperature and the cap on the answer's tokens (both optional).
  @available(iOS 26.0, *)
  private static func options(_ spec: [String: Any]) -> GenerationOptions {
    let temperature = (spec["temperature"] as? NSNumber)?.doubleValue
    let maximumResponseTokens = (spec["maximumResponseTokens"] as? NSNumber)?.intValue
    return GenerationOptions(temperature: temperature, maximumResponseTokens: maximumResponseTokens)
  }

  /// The spec's fields as a schema: an object whose properties are strings, or lists of strings ("list": {min, max}).
  @available(iOS 26.0, *)
  private static func schema(_ fields: [Field]) throws -> GenerationSchema {
    let properties = fields.map { field -> DynamicGenerationSchema.Property in
      let text = DynamicGenerationSchema(type: String.self)
      let schema = field.isList
        ? DynamicGenerationSchema(arrayOf: text, minimumElements: field.minimum, maximumElements: field.maximum)
        : text
      return DynamicGenerationSchema.Property(name: field.name, description: field.description, schema: schema)
    }
    let root = DynamicGenerationSchema(name: "Answer", description: nil, properties: properties)
    return try GenerationSchema(root: root, dependencies: [])
  }

  /// One answer to the prompt in this session: the fields when the spec names some, else { text }.
  @available(iOS 26.0, *)
  private static func answer(_ session: LanguageModelSession, prompt: String, spec: [String: Any]) async throws -> [String: Any] {
    let fields = Field.list(spec["fields"])
    let started = Date()
    var out: [String: Any] = [:]
    if fields.isEmpty {
      let response = try await session.respond(to: prompt, options: options(spec))
      out["text"] = response.content
    } else {
      let generationSchema = try schema(fields)
      let response = try await session.respond(to: prompt, schema: generationSchema, options: options(spec))
      var values: [String: Any] = [:]
      for field in fields {
        if field.isList {
          values[field.name] = try response.content.value([String].self, forProperty: field.name)
        } else {
          values[field.name] = try response.content.value(String.self, forProperty: field.name)
        }
      }
      out["fields"] = values
    }
    out["ms"] = Int(Date().timeIntervalSince(started) * 1000)
    return out
  }

  /// A thrown error as a failure by code: contextWindow (the session's 4,096 tokens are used up), guardrail, or
  /// generation (anything else, with Apple's text).
  @available(iOS 26.0, *)
  private static func failure(_ error: Error) -> [String: Any] {
    let message = String(describing: error)
    if let generation = error as? LanguageModelSession.GenerationError {
      switch generation {
      case .exceededContextWindowSize: return speechFailure("contextWindow", message)
      case .guardrailViolation: return speechFailure("guardrail", message)
      default: break
      }
    }
    return speechFailure("generation", message)
  }
  #endif

  /// Runs `work` once the model is known to be available, or answers why it can't run.
  private static func whenAvailable(_ done: @escaping ([String: Any]) -> Void, _ work: @escaping () -> Void) {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      let state = availabilityNow()
      guard state == "available" else {
        done(speechFailure(state, "The on-device model can’t run."))
        return
      }
      work()
      return
    }
    done(speechFailure("needsIOS26", "The on-device model needs iOS 26."))
    #else
    done(speechFailure("noFramework", "This build has no Foundation Models (Xcode 26 needed)."))
    #endif
  }

  /// A spec from TypeScript (JSON), or an empty one.
  private static func parse(_ spec: String) -> [String: Any] {
    guard let data = spec.data(using: .utf8),
          let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
    return object
  }

  /// A fresh session, one answer: { text, ms } (the first speaking test's call, kept as it was).
  static func generate(instructions: String, prompt: String, done: @escaping ([String: Any]) -> Void) {
    generateFields(instructions: instructions, prompt: prompt, spec: "{}", done: done)
  }

  /// A fresh session, one answer: { fields, ms }, or { text, ms } when the spec names no fields.
  static func generateFields(instructions: String, prompt: String, spec: String, done: @escaping ([String: Any]) -> Void) {
    whenAvailable(done) {
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let request = OnDeviceModel.parse(spec)
        Task {
          do {
            let session = LanguageModelSession(instructions: instructions)
            let result = try await OnDeviceModel.answer(session, prompt: prompt, spec: request)
            DispatchQueue.main.async { done(result) }
          } catch {
            let result = OnDeviceModel.failure(error)
            DispatchQueue.main.async { done(result) }
          }
        }
      }
      #endif
    }
  }

  /// A session that keeps the whole conversation (its transcript) under these instructions: { id }.
  static func startConversation(instructions: String, done: @escaping ([String: Any]) -> Void) {
    whenAvailable(done) {
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let id = UUID().uuidString
        OnDeviceModel.conversations.put(id, LanguageModelSession(instructions: instructions))
        done(["id": id])
      }
      #endif
    }
  }

  /// The conversation's answer to the next prompt: { fields, ms } (or { text, ms }); noSession for an unknown id.
  static func converse(id: String, prompt: String, spec: String, done: @escaping ([String: Any]) -> Void) {
    whenAvailable(done) {
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        guard let session = OnDeviceModel.conversations.get(id) as? LanguageModelSession else {
          done(speechFailure("noSession", "This conversation has ended."))
          return
        }
        let request = OnDeviceModel.parse(spec)
        Task {
          do {
            let result = try await OnDeviceModel.answer(session, prompt: prompt, spec: request)
            DispatchQueue.main.async { done(result) }
          } catch {
            let result = OnDeviceModel.failure(error)
            DispatchQueue.main.async { done(result) }
          }
        }
      }
      #endif
    }
  }

  static func endConversation(id: String) {
    conversations.remove(id)
  }
}

/// One field of a guided answer, from the spec's "fields": a string, or a list of strings.
private struct Field {
  let name: String
  let description: String?
  let isList: Bool
  let minimum: Int?
  let maximum: Int?

  static func list(_ value: Any?) -> [Field] {
    guard let items = value as? [[String: Any]] else { return [] }
    return items.compactMap { item in
      guard let name = item["name"] as? String, !name.isEmpty else { return nil }
      let list = item["list"] as? [String: Any]
      return Field(
        name: name,
        description: item["description"] as? String,
        isList: list != nil,
        minimum: (list?["min"] as? NSNumber)?.intValue,
        maximum: (list?["max"] as? NSNumber)?.intValue
      )
    }
  }
}

/// The open conversations' sessions, safe to reach from any thread.
private final class Conversations {
  private var sessions: [String: AnyObject] = [:]
  private let lock = NSLock()

  func put(_ id: String, _ session: AnyObject) {
    lock.lock()
    defer { lock.unlock() }
    sessions[id] = session
  }

  func get(_ id: String) -> AnyObject? {
    lock.lock()
    defer { lock.unlock() }
    return sessions[id]
  }

  func remove(_ id: String) {
    lock.lock()
    defer { lock.unlock() }
    sessions[id] = nil
  }
}
