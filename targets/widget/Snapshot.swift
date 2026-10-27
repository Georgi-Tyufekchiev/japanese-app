import Foundation
import WidgetKit

// The JSON the app writes (utils/widgetSnapshot.ts): today and the next days, worked out ahead so the
// widget stays right past midnight without the app running.
struct WidgetSnapshot: Decodable {
  let version: Int
  let days: [SnapshotDay]
}

struct SnapshotDay: Decodable {
  /// Local date YYYY-MM-DD.
  let date: String
  let kanji: SnapshotKanji?
  /// Nil in snapshots written before Tama joined the widgets.
  let tama: SnapshotTama?
  let writing: Int
  let flashcards: Int
  let done: Int
  let streak: Int
  let studied: Bool

  var left: Int { writing + flashcards }
}

struct SnapshotKanji: Decodable {
  let literal: String
  let meaning: String
  let onyomi: String?
  let kunyomi: String?
  let jlpt: Int?
}

/// Tama (docs/garden.md 4.1): `pose` names the basket picture in art/, or "away": Tama on the road to
/// `toward`. Yuki comes along once home.
struct SnapshotTama: Decodable {
  let pose: String
  let toward: String?
  let title: String
  let detail: String
  let line: String
  let yuki: Bool
  /// An app path: "/garden", or a postcard's.
  let link: String
}

struct DayEntry: TimelineEntry {
  let date: Date
  /// Nil before the app has written a snapshot, or once it is too old.
  let day: SnapshotDay?
}

enum SnapshotStore {
  static func load() -> WidgetSnapshot? {
    guard let url = SharedGroup.snapshotURL(), let data = try? Data(contentsOf: url) else { return nil }
    return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
  }

  static func startOfDay(_ date: String) -> Date? {
    let parts = date.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return Calendar.current.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }

  /// One entry now and one at each following midnight the snapshot covers.
  static func timeline(now: Date = Date()) -> Timeline<DayEntry> {
    let calendar = Calendar.current
    let today = calendar.startOfDay(for: now)
    let tomorrow = calendar.date(byAdding: .day, value: 1, to: today) ?? now.addingTimeInterval(86_400)
    let days = (load()?.days ?? []).compactMap { day -> (Date, SnapshotDay)? in
      guard let start = startOfDay(day.date), start >= today else { return nil }
      return (start, day)
    }
    guard let first = days.first, first.0 == today else {
      return Timeline(entries: [DayEntry(date: now, day: nil)], policy: .after(tomorrow))
    }
    var entries = [DayEntry(date: now, day: first.1)]
    // While Tama is away, an entry every half hour walks Tama further along the road (TamaView).
    if first.1.tama?.pose == "away" {
      var step = Date(timeIntervalSinceReferenceDate: (now.timeIntervalSinceReferenceDate / 1800).rounded(.up) * 1800)
      while step < tomorrow {
        entries.append(DayEntry(date: step, day: first.1))
        step = step.addingTimeInterval(1800)
      }
    }
    for (start, day) in days.dropFirst() { entries.append(DayEntry(date: start, day: day)) }
    let end = calendar.date(byAdding: .day, value: 1, to: days.last?.0 ?? today) ?? tomorrow
    entries.append(DayEntry(date: end, day: nil))
    return Timeline(entries: entries, policy: .after(end))
  }
}

struct SnapshotProvider: TimelineProvider {
  func placeholder(in context: Context) -> DayEntry {
    DayEntry(date: Date(), day: .sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    let entry = SnapshotStore.timeline().entries.first ?? placeholder(in: context)
    completion(context.isPreview && entry.day == nil ? placeholder(in: context) : entry)
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    completion(SnapshotStore.timeline())
  }
}

extension SnapshotDay {
  /// Shown in the widget gallery and while loading.
  static let sample = SnapshotDay(
    date: "",
    kanji: SnapshotKanji(literal: "水", meaning: "water", onyomi: "スイ", kunyomi: "みず", jlpt: 5),
    tama: SnapshotTama(
      pose: "back",
      toward: nil,
      title: "ただいま！ Tama is back",
      detail: "With a postcard from 保土ヶ谷 (Hodogaya).",
      line: "A postcard from 保土ヶ谷.",
      yuki: true,
      link: "/garden"
    ),
    writing: 8,
    flashcards: 24,
    done: 0,
    streak: 5,
    studied: false
  )
}
