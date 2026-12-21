import ExpoModulesCore

// Apple's on-device translation of Japanese song lines (docs/songs.md 14); services/songTranslation.ts decides when to
// ask and what to keep, the tests run without this module. This side only translates.
public class KanjiTranslateModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KanjiTranslate")

    // "installed" (Japanese and English are on the device: translation works offline), "supported" (could be
    // downloaded in Settings), or "unsupported" (iOS before 26, or the pair is not offered).
    AsyncFunction("availability") { (promise: Promise) in
      LineTranslator.availability { status in promise.resolve(status) }
    }

    // The English of each line, in the same order; an empty line gives "". Rejects when the languages are not installed.
    AsyncFunction("translate") { (lines: [String], promise: Promise) in
      LineTranslator.translate(lines) { result in
        switch result {
        case .success(let translated): promise.resolve(translated)
        case .failure(let error): promise.reject("ERR_TRANSLATE", error.localizedDescription)
        }
      }
    }
  }
}
