import Foundation

// Keep in sync with modules/kanji-widget/ios/SharedGroup.swift (the app's copy).
//
// The App Group the app and the widget share. Sideloading tools (SideStore, AltStore) sign with a free
// Apple ID and rename App Groups for that account's team, so the name in app.json is only a fallback:
// the renamed groups are listed under ALTAppGroups in Info.plist, or follow the renamed bundle id.
enum SharedGroup {
  static let base = "group.com.personal.kanjiapp"
  static let snapshotFile = "widget-snapshot.json"

  static func identifier() -> String? {
    candidates().first { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) != nil }
  }

  static func snapshotURL() -> URL? {
    guard let group = identifier(),
          let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
    else { return nil }
    return container.appendingPathComponent(snapshotFile)
  }

  static func candidates() -> [String] {
    var result: [String] = []
    for bundle in [Bundle.main, containingApp()].compactMap({ $0 }) {
      if let groups = bundle.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] {
        result += groups.filter { $0.hasPrefix(base) } + groups
      }
    }
    // A team id (10 capitals and digits) added to the bundle id: group.<base>.<team>.
    let parts = (Bundle.main.bundleIdentifier ?? "").split(separator: ".").map(String.init)
    for part in parts where part.count == 10 && part.allSatisfy({ $0.isUppercase || $0.isNumber }) {
      result.append("\(base).\(part)")
    }
    result.append(base)
    var seen = Set<String>()
    return result.filter { seen.insert($0).inserted }
  }

  /// The app that contains this extension (…/KanjiApp.app/PlugIns/KanjiWidgets.appex).
  private static func containingApp() -> Bundle? {
    let url = Bundle.main.bundleURL
    guard url.pathExtension == "appex" else { return nil }
    return Bundle(url: url.deletingLastPathComponent().deletingLastPathComponent())
  }
}
