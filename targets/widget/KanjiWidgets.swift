import SwiftUI
import WidgetKit

@main
struct KanjiWidgets: WidgetBundle {
  var body: some Widget {
    TodayWidget()
    KanjiOfTheDayWidget()
    TamaWidget()
  }
}

// MARK: - Widgets

struct TodayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "TodayReviews", provider: SnapshotProvider()) { entry in
      TodayView(day: entry.day)
        .widgetURL(URL(string: "kanjiapp:///review"))
        .containerBackground(Color("paper"), for: .widget)
    }
    .configurationDisplayName("Today")
    .description("Writing and flashcards left today, and your study streak.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

struct KanjiOfTheDayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "KanjiOfTheDay", provider: SnapshotProvider()) { entry in
      KanjiOfTheDayView(kanji: entry.day?.kanji)
        .widgetURL(kanjiURL(entry.day?.kanji))
        .containerBackground(Color("paper"), for: .widget)
    }
    .configurationDisplayName("Kanji of the day")
    .description("The same kanji as on the Dashboard, with its meaning and readings.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

struct TamaWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "Tama", provider: SnapshotProvider()) { entry in
      TamaView(tama: entry.day?.tama)
        .widgetURL(URL(string: "kanjiapp://\(entry.day?.tama?.link ?? "/garden")"))
        .containerBackground(Color("paper"), for: .widget)
    }
    .configurationDisplayName("Tama")
    .description("Tama's basket: napping, packing, on the road or back with a postcard. Yuki too, once home.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

private func kanjiURL(_ kanji: SnapshotKanji?) -> URL? {
  guard let literal = kanji?.literal.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) else {
    return URL(string: "kanjiapp:///")
  }
  return URL(string: "kanjiapp:///kanji/\(literal)")
}

// MARK: - Shared pieces

private enum WidgetFont {
  static func mincho(_ size: CGFloat) -> Font { .custom("HiraMinProN-W6", size: size) }
  static func sans(_ size: CGFloat, bold: Bool = false) -> Font {
    .custom(bold ? "HiraginoSans-W6" : "HiraginoSans-W3", size: size)
  }
}

private struct SectionLabel: View {
  let text: String
  var body: some View {
    Text(text.uppercased())
      .font(.system(size: 11, weight: .semibold))
      .tracking(0.8)
      .foregroundStyle(Color("inkSoft"))
  }
}

private struct OpenAppHint: View {
  var body: some View {
    Text("Open KanjiApp to update")
      .font(.system(size: 13))
      .foregroundStyle(Color("inkSoft"))
  }
}

/// Tama's basket, drawn by the app (targets/widget/art, `npm run widget:art`), and Yuki beside it.
private struct TamaArt: View {
  @Environment(\.colorScheme) private var scheme
  let tama: SnapshotTama
  /// The basket's height; Yuki is drawn to match.
  let height: CGFloat

  var body: some View {
    HStack(alignment: .bottom, spacing: 0) {
      Image(art("tama-\(tama.pose)"))
        .resizable()
        .scaledToFit()
        .frame(height: height)
      if tama.yuki {
        Image(art("yuki"))
          .resizable()
          .scaledToFit()
          .frame(height: height * 0.78)
      }
    }
    .accessibilityElement()
    .accessibilityLabel(tama.title)
  }

  private func art(_ name: String) -> String { scheme == .dark ? "\(name)-dark" : name }
}

private struct CountRow: View {
  let symbol: String
  let label: String
  let count: Int
  let color: Color
  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: symbol)
        .font(.system(size: 12, weight: .semibold))
        .foregroundStyle(color)
        .frame(width: 16)
      Text(label)
        .font(.system(size: 13))
        .foregroundStyle(Color("inkSoft"))
      Spacer(minLength: 4)
      Text("\(count)")
        .font(.system(size: 17, weight: .semibold).monospacedDigit())
        .foregroundStyle(Color("ink"))
    }
  }
}

private struct StreakLabel: View {
  let day: SnapshotDay
  var body: some View {
    HStack(spacing: 4) {
      Image(systemName: "flame.fill")
        .foregroundStyle(day.streak > 0 ? Color("amber") : Color("inkSoft"))
      Text(day.streak == 1 ? "1 day" : "\(day.streak) days")
        .foregroundStyle(Color("ink"))
    }
    .font(.system(size: 13, weight: .medium))
  }
}

// MARK: - Today

struct TodayView: View {
  @Environment(\.widgetFamily) private var family
  let day: SnapshotDay?

  var body: some View {
    switch family {
    case .accessoryCircular: circular
    case .accessoryRectangular: rectangular
    case .accessoryInline: inline
    case .systemMedium: medium
    default: small
    }
  }

  private var counts: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let day {
        if day.left == 0 {
          Label("All done", systemImage: "checkmark.circle.fill")
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(Color("sage"))
        } else {
          CountRow(symbol: "pencil.line", label: "Writing", count: day.writing, color: Color("indigo"))
          CountRow(symbol: "rectangle.on.rectangle", label: "Cards", count: day.flashcards, color: Color("sage"))
        }
        Spacer(minLength: 0)
        StreakLabel(day: day)
      } else {
        OpenAppHint()
        Spacer(minLength: 0)
      }
    }
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top) {
        SectionLabel(text: "Today")
        Spacer(minLength: 4)
        if let tama = day?.tama {
          TamaArt(tama: tama, height: 30)
            .padding(.top, -6)
        }
      }
      counts
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private var medium: some View {
    HStack(spacing: 16) {
      small
      Divider()
      KanjiOfTheDayView(kanji: day?.kanji, compact: true)
    }
  }

  private var circular: some View {
    ZStack {
      AccessoryWidgetBackground()
      if let day {
        if day.left == 0 {
          Image(systemName: "checkmark")
            .font(.system(size: 22, weight: .bold))
            .widgetAccentable()
        } else {
          VStack(spacing: -2) {
            Text("\(day.left)")
              .font(.system(size: 20, weight: .bold).monospacedDigit())
              .minimumScaleFactor(0.6)
              .widgetAccentable()
            Text("due")
              .font(.system(size: 10))
          }
        }
      } else {
        Text("漢").font(WidgetFont.mincho(24))
      }
    }
  }

  private var rectangular: some View {
    VStack(alignment: .leading, spacing: 2) {
      if let day {
        Text(day.left == 0 ? "All done today" : "\(day.left) reviews left")
          .font(.system(size: 15, weight: .semibold))
          .widgetAccentable()
        if day.left > 0 {
          Text("Writing \(day.writing) · Cards \(day.flashcards)")
            .font(.system(size: 13))
        }
        Label(day.streak == 1 ? "1 day" : "\(day.streak) days", systemImage: "flame.fill")
          .font(.system(size: 13))
      } else {
        Text("KanjiApp").font(.system(size: 15, weight: .semibold))
        Text("Open the app to update").font(.system(size: 13))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var inline: some View {
    if let day {
      if day.left == 0 {
        Label("All done · \(day.streak)-day streak", systemImage: "checkmark.circle")
      } else {
        Label("\(day.writing) writing · \(day.flashcards) cards", systemImage: "pencil.line")
      }
    } else {
      Text("Open KanjiApp")
    }
  }
}

// MARK: - Kanji of the day

struct KanjiOfTheDayView: View {
  @Environment(\.widgetFamily) private var family
  let kanji: SnapshotKanji?
  /// Inside the medium Today widget.
  var compact = false

  var body: some View {
    if compact {
      stacked(glyphSize: 52)
    } else {
      switch family {
      case .accessoryCircular: circular
      case .accessoryRectangular: rectangular
      case .accessoryInline: inline
      case .systemMedium: medium
      default: stacked(glyphSize: 64)
      }
    }
  }

  @ViewBuilder private func readings(_ kanji: SnapshotKanji, size: CGFloat) -> some View {
    if let on = kanji.onyomi {
      Text(on).font(WidgetFont.sans(size)).foregroundStyle(Color("indigo")).lineLimit(1)
    }
    if let kun = kanji.kunyomi {
      Text(kun).font(WidgetFont.sans(size)).foregroundStyle(Color("sage")).lineLimit(1)
    }
  }

  private func stacked(glyphSize: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      SectionLabel(text: "今日の漢字")
      if let kanji {
        Spacer(minLength: 0)
        Text(kanji.literal)
          .font(WidgetFont.mincho(glyphSize))
          .foregroundStyle(Color("ink"))
          .frame(maxWidth: .infinity)
        Spacer(minLength: 0)
        Text(kanji.meaning)
          .font(.system(size: 13, weight: .medium))
          .foregroundStyle(Color("ink"))
          .lineLimit(1)
          .minimumScaleFactor(0.8)
      } else {
        Spacer(minLength: 0)
        OpenAppHint()
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private var medium: some View {
    HStack(spacing: 16) {
      if let kanji {
        Text(kanji.literal)
          .font(WidgetFont.mincho(84))
          .foregroundStyle(Color("ink"))
          .frame(width: 110)
        VStack(alignment: .leading, spacing: 6) {
          SectionLabel(text: kanji.jlpt.map { "今日の漢字 · N\($0)" } ?? "今日の漢字")
          Text(kanji.meaning)
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(Color("ink"))
            .lineLimit(2)
          readings(kanji, size: 14)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        stacked(glyphSize: 64)
      }
    }
  }

  private var circular: some View {
    ZStack {
      AccessoryWidgetBackground()
      Text(kanji?.literal ?? "漢")
        .font(WidgetFont.mincho(30))
        .minimumScaleFactor(0.5)
        .widgetAccentable()
    }
  }

  private var rectangular: some View {
    HStack(spacing: 8) {
      Text(kanji?.literal ?? "漢")
        .font(WidgetFont.mincho(40))
        .widgetAccentable()
      VStack(alignment: .leading, spacing: 1) {
        if let kanji {
          Text(kanji.meaning).font(.system(size: 14, weight: .semibold)).lineLimit(1)
          if let reading = kanji.kunyomi ?? kanji.onyomi {
            Text(reading).font(WidgetFont.sans(12)).lineLimit(1)
          }
        } else {
          Text("Open KanjiApp").font(.system(size: 13))
        }
      }
      Spacer(minLength: 0)
    }
  }

  @ViewBuilder private var inline: some View {
    if let kanji {
      Text("\(kanji.literal) · \(kanji.meaning)")
    } else {
      Text("Open KanjiApp")
    }
  }
}

// MARK: - Tama

struct TamaView: View {
  @Environment(\.widgetFamily) private var family
  let tama: SnapshotTama?

  var body: some View {
    switch family {
    case .accessoryRectangular: rectangular
    case .accessoryInline: inline
    case .systemMedium: medium
    default: small
    }
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 4) {
      SectionLabel(text: "たま")
      if let tama {
        Spacer(minLength: 0)
        TamaArt(tama: tama, height: 56)
          .frame(maxWidth: .infinity)
        Spacer(minLength: 0)
        Text(tama.line)
          .font(.system(size: 13, weight: .medium))
          .foregroundStyle(Color("ink"))
          .lineLimit(2)
          .minimumScaleFactor(0.85)
      } else {
        Spacer(minLength: 0)
        OpenAppHint()
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private var medium: some View {
    HStack(spacing: 14) {
      if let tama {
        TamaArt(tama: tama, height: 66)
          .frame(width: tama.yuki ? 140 : 100)
        VStack(alignment: .leading, spacing: 6) {
          SectionLabel(text: "たま")
          Text(tama.title)
            .font(.system(size: 16, weight: .semibold))
            .foregroundStyle(Color("ink"))
            .lineLimit(2)
          Text(tama.detail)
            .font(.system(size: 13))
            .foregroundStyle(Color("inkSoft"))
            .lineLimit(3)
            .minimumScaleFactor(0.85)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        small
      }
    }
  }

  private var rectangular: some View {
    VStack(alignment: .leading, spacing: 2) {
      if let tama {
        Text(tama.title)
          .font(.system(size: 15, weight: .semibold))
          .lineLimit(1)
          .widgetAccentable()
        Text(tama.line)
          .font(.system(size: 13))
          .lineLimit(2)
      } else {
        Text("KanjiApp").font(.system(size: 15, weight: .semibold))
        Text("Open the app to update").font(.system(size: 13))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var inline: some View {
    if let tama {
      Text(tama.line)
    } else {
      Text("Open KanjiApp")
    }
  }
}
