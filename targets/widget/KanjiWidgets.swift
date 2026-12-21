import SwiftUI
import WidgetKit

@main
struct KanjiWidgets: WidgetBundle {
  var body: some Widget {
    TodayWidget()
    KanjiOfTheDayWidget()
    TamaWidget()
    SentenceOfTheDayWidget()
    LyricOfTheDayWidget()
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
    .description("The same kanji as on the Today tab, with its meaning and readings.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

struct TamaWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "Tama", provider: SnapshotProvider()) { entry in
      TamaView(tama: entry.day?.tama, date: entry.date)
        .widgetURL(URL(string: "kanjiapp://\(entry.day?.tama?.link ?? "/journey")"))
        .containerBackground(Color("paper"), for: .widget)
    }
    .configurationDisplayName("Tama")
    .description("Tama napping in the basket, back with a postcard, or walking the road to the next station. Yuki too, once home.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

struct SentenceOfTheDayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SentenceOfTheDay", provider: SnapshotProvider()) { entry in
      DailyLineView(day: entry.day, preferLyric: false)
        .widgetURL(dailyURL(entry.day, preferLyric: false))
        .containerBackground(Color("paper"), for: .widget)
    }
    .configurationDisplayName("Sentence of the day")
    .description("A real sentence with one of your words marked.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

struct LyricOfTheDayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "LyricOfTheDay", provider: SnapshotProvider()) { entry in
      DailyLineView(day: entry.day, preferLyric: true)
        .widgetURL(dailyURL(entry.day, preferLyric: true))
        .containerBackground(Color("paper"), for: .widget)
    }
    .configurationDisplayName("Lyric of the day")
    .description("A line from a song you saved a word from.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

private func kanjiURL(_ kanji: SnapshotKanji?) -> URL? {
  guard let literal = kanji?.literal.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) else {
    return URL(string: "kanjiapp:///")
  }
  return URL(string: "kanjiapp:///kanji/\(literal)")
}

private func dailyURL(_ day: SnapshotDay?, preferLyric: Bool) -> URL? {
  URL(string: "kanjiapp://\(dailyLine(day, preferLyric: preferLyric)?.link ?? "/")")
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

/// One of Tama's or Yuki's pictures (targets/widget/art, drawn by the app: `npm run widget:art`): in
/// bright colours on the Home Screen (dark mode too), a white mask tinted by the system (`lock-`) on the Lock Screen.
private struct Art: View {
  let name: String
  let height: CGFloat
  var mono = false

  var body: some View {
    Group {
      if mono {
        Image("lock-\(name)").renderingMode(.template).resizable()
      } else {
        Image(name).resizable()
      }
    }
    .scaledToFit()
    .frame(height: height)
  }
}

/// Width over height of the road pictures (scripts/widget-art), to lay them out on the road.
private enum ArtShape {
  static let tamaRoad: CGFloat = 90 / 72
  static let yukiRoad: CGFloat = 72 / 54
  /// Yuki's height beside Tama of height 1.
  static let yukiRoadHeight: CGFloat = 54 / 72
}

/// Tama at home: the basket in its pose, and Yuki beside it. On the Lock Screen the two are one picture
/// (`lock-home-*`, Yuki curled up against the basket while Tama sleeps), so they keep their sizes in the small space.
private struct HomeArt: View {
  let tama: SnapshotTama
  /// The basket's height.
  let height: CGFloat
  var mono = false

  var body: some View {
    HStack(alignment: .bottom, spacing: 0) {
      if mono && tama.yuki {
        Art(name: "home-\(tama.pose)", height: height, mono: true)
      } else {
        Art(name: "tama-\(tama.pose)", height: height, mono: mono)
        if tama.yuki {
          Art(name: "yuki", height: height * 0.78)
        }
      }
    }
    .accessibilityElement()
    .accessibilityLabel(tama.title)
  }
}

/// Tama walking, Yuki trotting alongside, facing the next station.
private struct Walkers: View {
  let tama: SnapshotTama
  let height: CGFloat
  var mono = false

  static func width(_ tama: SnapshotTama, height: CGFloat) -> CGFloat {
    height * ArtShape.tamaRoad + (tama.yuki ? height * ArtShape.yukiRoadHeight * ArtShape.yukiRoad : 0)
  }

  var body: some View {
    HStack(alignment: .bottom, spacing: 0) {
      Art(name: "tama-road", height: height, mono: mono)
      if tama.yuki {
        Art(name: "yuki-road", height: height * ArtShape.yukiRoadHeight, mono: mono)
      }
    }
    .accessibilityElement()
    .accessibilityLabel(tama.title)
  }
}

/// How far along the road Tama is: setting off at 6:00, at the station by 23:00. Widgets can't animate on
/// their own, so the timeline has an entry every half hour while Tama is away (Snapshot.swift) and the
/// walkers slide on to the next spot.
private func roadProgress(_ date: Date) -> CGFloat {
  let time = Calendar.current.dateComponents([.hour, .minute], from: date)
  let hours = Double(time.hour ?? 0) + Double(time.minute ?? 0) / 60
  return CGFloat(min(max((hours - 6) / 17, 0), 1))
}

/// The road to the next station: a dotted path, the station's name at its end, Tama and Yuki on the way.
private struct RoadScene: View {
  let tama: SnapshotTama
  let date: Date
  /// Tama's height.
  let height: CGFloat
  var mono = false

  var body: some View {
    HStack(alignment: .bottom, spacing: 4) {
      GeometryReader { geo in
        let room = max(0, geo.size.width - Walkers.width(tama, height: height))
        ZStack(alignment: .bottomLeading) {
          Path { path in
            path.move(to: CGPoint(x: 0, y: geo.size.height - 1))
            path.addLine(to: CGPoint(x: geo.size.width, y: geo.size.height - 1))
          }
          .stroke(style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [2, 4]))
          .foregroundStyle(mono ? AnyShapeStyle(HierarchicalShapeStyle.secondary) : AnyShapeStyle(Color("inkSoft")))
          Walkers(tama: tama, height: height, mono: mono)
            .padding(.bottom, 1)
            .offset(x: room * roadProgress(date))
            .animation(.easeInOut(duration: 1.5), value: roadProgress(date))
        }
      }
      .frame(height: height + 2)
      if let toward = tama.toward {
        Text(toward)
          .font(WidgetFont.mincho(mono ? 13 : 14))
          .foregroundStyle(mono ? AnyShapeStyle(HierarchicalShapeStyle.primary) : AnyShapeStyle(Color("ink")))
          .fixedSize()
      }
    }
  }
}

/// Tama in the Today widget's corner: the basket, or on the road while away.
private struct TamaArt: View {
  let tama: SnapshotTama
  let height: CGFloat

  var body: some View {
    if tama.pose == "away" {
      Walkers(tama: tama, height: height * 0.9)
    } else {
      HomeArt(tama: tama, height: height)
    }
  }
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
  /// The timeline entry's time: how far along the road Tama is while away.
  let date: Date

  var body: some View {
    switch family {
    case .accessoryCircular: circular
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
        if tama.pose == "away" {
          RoadScene(tama: tama, date: date, height: 40)
        } else {
          HomeArt(tama: tama, height: 56)
            .frame(maxWidth: .infinity)
        }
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

  private func words(_ tama: SnapshotTama) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      SectionLabel(text: "たま")
      Text(tama.title)
        .font(.system(size: 16, weight: .semibold))
        .foregroundStyle(Color("ink"))
        .lineLimit(2)
      Text(tama.detail)
        .font(.system(size: 13))
        .foregroundStyle(Color("inkSoft"))
        .lineLimit(tama.pose == "away" ? 2 : 3)
        .minimumScaleFactor(0.85)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var medium: some View {
    if let tama {
      if tama.pose == "away" {
        VStack(alignment: .leading, spacing: 4) {
          words(tama)
          Spacer(minLength: 0)
          RoadScene(tama: tama, date: date, height: 44)
        }
      } else {
        HStack(spacing: 14) {
          HomeArt(tama: tama, height: 66)
            .frame(width: tama.yuki ? 140 : 100)
          words(tama)
        }
      }
    } else {
      small
    }
  }

  private var circular: some View {
    ZStack {
      AccessoryWidgetBackground()
      if let tama {
        if tama.pose == "away" {
          Art(name: "tama-road", height: 42, mono: true)
        } else {
          Art(name: "tama-\(tama.pose)", height: 36, mono: true)
        }
      } else {
        Text("たま").font(WidgetFont.mincho(18))
      }
    }
    .widgetAccentable()
  }

  /// On the system's frosted backdrop, so Tama stays clear on a busy wallpaper.
  private var rectangular: some View {
    ZStack {
      AccessoryWidgetBackground()
      rectangularContent
        .padding(.horizontal, 7)
        .padding(.vertical, 3)
    }
  }

  @ViewBuilder private var rectangularContent: some View {
    if let tama {
      if tama.pose == "away" {
        VStack(alignment: .leading, spacing: 2) {
          Text(tama.line)
            .font(.system(size: 12, weight: .semibold))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
          RoadScene(tama: tama, date: date, height: 36, mono: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        HStack(spacing: 6) {
          // The picture keeps its size; the line wraps or shrinks beside it.
          HomeArt(tama: tama, height: 40, mono: true)
            .widgetAccentable()
            .layoutPriority(1)
          Text(tama.line)
            .font(.system(size: 12, weight: .medium))
            .lineLimit(3)
            .minimumScaleFactor(0.75)
          Spacer(minLength: 0)
        }
      }
    } else {
      VStack(alignment: .leading, spacing: 2) {
        Text("たま").font(.system(size: 15, weight: .semibold))
        Text("Open KanjiApp to update").font(.system(size: 13))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  @ViewBuilder private var inline: some View {
    if let tama {
      Text(tama.line)
    } else {
      Text("Open KanjiApp")
    }
  }
}

// MARK: - Sentence and lyric of the day

/// One line of Japanese with a word of the learner's marked: a Tatoeba sentence, or a saved song line.
private struct DailyLine {
  let isLyric: Bool
  let word: String
  let reading: String
  let meaning: String
  let before: String
  let marked: String
  let after: String
  /// The English (the sentence's, or the song's human translation); nil when there is none.
  let english: String?
  /// Who the translation is from ("LyricsTranslate").
  let credit: String?
  /// "title · artist" for a lyric.
  let song: String?
  /// An app path: the word's page, or Reels at the line.
  let link: String

  init(sentence: SnapshotSentence) {
    isLyric = false
    word = sentence.word
    reading = sentence.reading
    meaning = sentence.meaning
    before = sentence.before
    marked = sentence.marked
    after = sentence.after
    english = sentence.english.isEmpty ? nil : sentence.english
    credit = nil
    song = nil
    link = sentence.link
  }

  init(lyric: SnapshotLyric) {
    isLyric = true
    word = lyric.word
    reading = lyric.reading
    meaning = lyric.meaning
    before = lyric.before
    marked = lyric.marked
    after = lyric.after
    let translation = lyric.translation ?? ""
    english = translation.isEmpty ? nil : translation
    credit = translation.isEmpty ? nil : lyric.translationBy
    song = lyric.artist.isEmpty ? lyric.songTitle : "\(lyric.songTitle) · \(lyric.artist)"
    link = lyric.link
  }

  /// The reading beside the word, or the word itself when it has no other reading (a kana word).
  var readingOrWord: String { reading.isEmpty ? word : reading }

  /// "word（reading）meaning", without the brackets when the word is its own reading.
  var wordLine: String {
    reading.isEmpty || reading == word ? "\(word) \(meaning)" : "\(word)（\(reading)）\(meaning)"
  }
}

/// The lyric widget shows the sentence when the day has no lyric; the sentence widget never shows a lyric.
private func dailyLine(_ day: SnapshotDay?, preferLyric: Bool) -> DailyLine? {
  guard let day else { return nil }
  if preferLyric, let lyric = day.lyric { return DailyLine(lyric: lyric) }
  if let sentence = day.sentence { return DailyLine(sentence: sentence) }
  return nil
}

private struct DailyLineView: View {
  @Environment(\.widgetFamily) private var family
  let day: SnapshotDay?
  let preferLyric: Bool

  private var line: DailyLine? { dailyLine(day, preferLyric: preferLyric) }

  private var label: String {
    if let line { return line.isLyric ? "今日の歌詞" : "今日の一文" }
    return preferLyric ? "今日の歌詞" : "今日の一文"
  }

  var body: some View {
    switch family {
    case .accessoryRectangular: rectangular
    case .accessoryInline: inline
    case .systemMedium: medium
    default: small
    }
  }

  /// The line in three parts, the marked word bold (and indigo on the Home Screen; the Lock Screen draws in one tint).
  private func japanese(_ line: DailyLine, size: CGFloat, accent: Bool = true) -> Text {
    var before = Text(verbatim: line.before)
    var after = Text(verbatim: line.after)
    var marked = Text(verbatim: line.marked).bold()
    if accent {
      before = before.foregroundColor(Color("ink"))
      after = after.foregroundColor(Color("ink"))
      marked = marked.foregroundColor(Color("indigo"))
    }
    return (before + marked + after).font(WidgetFont.sans(size))
  }

  /// Nothing yet: the stale hint when the app hasn't written today, else one quiet line.
  @ViewBuilder private var note: some View {
    if day == nil {
      OpenAppHint()
    } else {
      Text(preferLyric ? "Save a word from a song" : "Add words to My words")
        .font(.system(size: 13))
        .foregroundStyle(Color("inkSoft"))
        .lineLimit(2)
    }
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 4) {
      SectionLabel(text: label)
      if let line {
        Spacer(minLength: 0)
        japanese(line, size: 15)
          .lineLimit(4)
          .minimumScaleFactor(0.7)
        Spacer(minLength: 0)
        Text(verbatim: "\(line.readingOrWord) · \(line.meaning)")
          .font(.system(size: 12))
          .foregroundStyle(Color("inkSoft"))
          .lineLimit(1)
          .minimumScaleFactor(0.8)
      } else {
        Spacer(minLength: 0)
        note
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  @ViewBuilder private var medium: some View {
    if let line {
      VStack(alignment: .leading, spacing: 4) {
        SectionLabel(text: label)
        japanese(line, size: 16)
          .lineLimit(3)
          .minimumScaleFactor(0.7)
          .layoutPriority(1)
        Text(verbatim: line.wordLine)
          .font(.system(size: 12, weight: .medium))
          .foregroundStyle(Color("inkSoft"))
          .lineLimit(1)
          .minimumScaleFactor(0.8)
        if let english = line.english {
          englishText(english, credit: line.credit)
            .lineLimit(2)
            .minimumScaleFactor(0.85)
        }
        Spacer(minLength: 0)
        if let song = line.song {
          Text(verbatim: song)
            .font(.system(size: 11))
            .foregroundStyle(Color("inkSoft"))
            .lineLimit(1)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    } else {
      small
    }
  }

  private func englishText(_ english: String, credit: String?) -> Text {
    let body = Text(verbatim: english)
      .font(.system(size: 12))
      .foregroundColor(Color("ink"))
    guard let credit, !credit.isEmpty else { return body }
    return body + Text(verbatim: "  — \(credit)")
      .font(.system(size: 9))
      .foregroundColor(Color("inkSoft"))
  }

  @ViewBuilder private var rectangular: some View {
    if let line {
      VStack(alignment: .leading, spacing: 1) {
        japanese(line, size: 13, accent: false)
          .lineLimit(2)
          .minimumScaleFactor(0.7)
        Text(verbatim: "\(line.word) · \(line.meaning)")
          .font(.system(size: 12))
          .lineLimit(1)
          .widgetAccentable()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    } else {
      VStack(alignment: .leading, spacing: 2) {
        Text(label).font(.system(size: 15, weight: .semibold))
        Text(day == nil ? "Open KanjiApp to update" : (preferLyric ? "Save a word from a song" : "Add words to My words"))
          .font(.system(size: 13))
          .lineLimit(2)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  @ViewBuilder private var inline: some View {
    if let line {
      Text(verbatim: line.isLyric ? "♪ \(line.word) · \(line.meaning)" : "\(line.word) · \(line.meaning)")
    } else if day == nil {
      Text("Open KanjiApp")
    } else {
      Text(preferLyric ? "Save a word from a song" : "Add words to My words")
    }
  }
}
