import Foundation
#if compiler(>=6.2) // Xcode 26: TranslationSession(installedSource:target:)
import Translation
#endif

struct TranslateUnavailable: LocalizedError {
  var errorDescription: String? { "On-device translation needs iOS 26 with Japanese and English downloaded." }
}

enum LineTranslator {
  /// Lines sent to the session at once.
  private static let batchSize = 40

  /// Apple Intelligence translates more fluently than the older models, on a phone that has it (iOS 26.4 on) with the
  /// languages it needs; both sides only say which one a translation will come from.
  static func model(_ done: @escaping (String) -> Void) {
    #if compiler(>=6.3)
    if #available(iOS 26.4, *) {
      Task { done(await fluent() ? "fluent" : "standard") }
      return
    }
    #endif
    done("standard")
  }

  #if compiler(>=6.3) // Xcode 26.4: TranslationSession.Strategy
  @available(iOS 26.4, *)
  private static func fluent() async -> Bool {
    let availability = LanguageAvailability(preferredStrategy: .highFidelity)
    return await availability.status(from: Locale.Language(identifier: "ja"), to: Locale.Language(identifier: "en")) == .installed
  }
  #endif

  #if compiler(>=6.2)
  /// Japanese to English on this phone, by either kind of model.
  @available(iOS 26.0, *)
  private static func status() async -> LanguageAvailability.Status {
    #if compiler(>=6.3)
    if #available(iOS 26.4, *), await fluent() { return .installed }
    #endif
    return await LanguageAvailability().status(from: Locale.Language(identifier: "ja"), to: Locale.Language(identifier: "en"))
  }

  @available(iOS 26.0, *)
  private static func makeSession(from source: Locale.Language, to target: Locale.Language) async -> TranslationSession {
    #if compiler(>=6.3)
    if #available(iOS 26.4, *), await fluent() {
      return TranslationSession(installedSource: source, target: target, preferredStrategy: .highFidelity)
    }
    #endif
    return TranslationSession(installedSource: source, target: target)
  }
  #endif

  static func availability(_ done: @escaping (String) -> Void) {
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      Task {
        switch await status() {
        case .installed: done("installed")
        case .supported: done("supported")
        default: done("unsupported")
        }
      }
      return
    }
    #endif
    done("unsupported")
  }

  static func translate(_ lines: [String], _ done: @escaping (Result<[String], Error>) -> Void) {
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      Task {
        do { done(.success(try await run(lines))) } catch { done(.failure(error)) }
      }
      return
    }
    #endif
    done(.failure(TranslateUnavailable()))
  }

  #if compiler(>=6.2)
  @available(iOS 26.0, *)
  private static func run(_ lines: [String]) async throws -> [String] {
    let source = Locale.Language(identifier: "ja")
    let target = Locale.Language(identifier: "en")
    // Without a view, a session only works when both languages are already installed (no download prompt).
    guard await status() == .installed else { throw TranslateUnavailable() }
    let session = await makeSession(from: source, to: target)
    var output = [String](repeating: "", count: lines.count)
    // Empty lines are not sent; the request's clientIdentifier is the line's position, so the answers can be put back in order.
    let wanted = lines.indices.filter { !lines[$0].trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    var start = 0
    while start < wanted.count {
      let slice = wanted[start..<min(start + batchSize, wanted.count)]
      let requests = slice.map { TranslationSession.Request(sourceText: lines[$0], clientIdentifier: String($0)) }
      let responses = try await session.translations(from: requests)
      for response in responses {
        if let id = response.clientIdentifier, let at = Int(id), at >= 0, at < output.count { output[at] = response.targetText }
      }
      start += batchSize
    }
    return output
  }
  #endif
}
