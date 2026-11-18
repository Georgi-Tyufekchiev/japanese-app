import ExpoModulesCore
import WidgetKit

// The app's side of the widgets: writes the snapshot (services/widget.ts) where the widget reads it.
// Only in the installed app; the tests run without this module.
public class KanjiWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KanjiWidget")

    // The shared App Group in use, or nil when the signed app has none (the widget can't get data).
    Function("groupIdentifier") { () -> String? in
      SharedGroup.identifier()
    }

    AsyncFunction("writeSnapshot") { (json: String) -> Bool in
      guard let url = SharedGroup.snapshotURL() else { return false }
      try Data(json.utf8).write(to: url, options: .atomic)
      WidgetCenter.shared.reloadAllTimelines()
      return true
    }
  }
}
