import ExpoModulesCore

// Native input for the installed app (services/nativeInput.ts); the tests run without this module.
public class KanjiInputModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KanjiInput")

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
  }
}
