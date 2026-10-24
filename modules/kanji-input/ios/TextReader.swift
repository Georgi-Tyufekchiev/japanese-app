import ImageIO
import Vision

/// Japanese text in an image file, read on the device with Vision.
enum TextReader {
  struct Failure: LocalizedError {
    let errorDescription: String?
  }

  static func lines(in uri: String) throws -> [String] {
    let url = URL(string: uri).flatMap { $0.isFileURL ? $0 : nil } ?? URL(fileURLWithPath: uri)
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { throw Failure(errorDescription: "Could not open the image.") }
    let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
    let orientation = (properties?[kCGImagePropertyOrientation] as? UInt32)
      .flatMap(CGImagePropertyOrientation.init(rawValue:)) ?? .up

    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["ja-JP"]
    request.usesLanguageCorrection = true
    try VNImageRequestHandler(cgImage: image, orientation: orientation).perform([request])

    let found = (request.results ?? []).compactMap { observation -> (CGRect, String)? in
      guard let text = observation.topCandidates(1).first?.string else { return nil }
      return (observation.boundingBox, text)
    }
    return readingOrder(found).map(\.1)
  }

  /// Vision boxes are normalised with the origin at the bottom left. Mostly tall boxes are vertical
  /// columns (manga, novels): right to left. Otherwise rows top to bottom, each left to right.
  private static func readingOrder(_ lines: [(CGRect, String)]) -> [(CGRect, String)] {
    let vertical = lines.filter { $0.0.height > $0.0.width * 1.5 }.count * 2 > lines.count
    if vertical {
      return lines.sorted { a, b in
        abs(a.0.midX - b.0.midX) > min(a.0.width, b.0.width) / 2 ? a.0.midX > b.0.midX : a.0.maxY > b.0.maxY
      }
    }
    return lines.sorted { a, b in
      abs(a.0.midY - b.0.midY) > min(a.0.height, b.0.height) / 2 ? a.0.midY > b.0.midY : a.0.minX < b.0.minX
    }
  }
}
