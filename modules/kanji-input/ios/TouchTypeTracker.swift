import UIKit
import UIKit.UIGestureRecognizerSubclass

/// Watches every touch in the key window without taking part in any gesture, and remembers which ones are
/// Apple Pencil, so JS can ask about a touch it gets from the responder system (which doesn't say).
final class TouchTypeTracker: UIGestureRecognizer, UIGestureRecognizerDelegate {
  static let shared = TouchTypeTracker()

  private struct Record {
    let start: CGPoint
    var location: CGPoint
    let pencil: Bool
    var updated: TimeInterval
  }

  /// How far (points) the asked point may be from a touch, and how long a lifted touch is remembered.
  private static let matchDistance: CGFloat = 48
  private static let memory: TimeInterval = 3

  private let lock = NSLock()
  private var records: [ObjectIdentifier: Record] = [:]
  private weak var attachedWindow: UIWindow?

  private init() {
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    requiresExclusiveTouchType = false
    delegate = self
  }

  /// Main thread.
  func attach() {
    let window = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
      .first(where: \.isKeyWindow)
    guard let window, attachedWindow !== window else { return }
    attachedWindow?.removeGestureRecognizer(self)
    window.addGestureRecognizer(self)
    attachedWindow = window
  }

  func kind(at point: CGPoint) -> String? {
    lock.lock()
    defer { lock.unlock() }
    let now = ProcessInfo.processInfo.systemUptime
    let near = records.values
      .filter { now - $0.updated < Self.memory }
      .map { record in (record, min(Self.distance(record.start, point), Self.distance(record.location, point))) }
      .filter { $0.1 <= Self.matchDistance }
      .min { $0.1 < $1.1 }
    guard let match = near else { return nil }
    return match.0.pencil ? "pencil" : "finger"
  }

  private static func distance(_ a: CGPoint, _ b: CGPoint) -> CGFloat {
    hypot(a.x - b.x, a.y - b.y)
  }

  private func track(_ touches: Set<UITouch>, began: Bool) {
    lock.lock()
    defer { lock.unlock() }
    for touch in touches {
      let id = ObjectIdentifier(touch)
      let location = touch.location(in: nil)
      if began || records[id] == nil {
        records[id] = Record(start: location, location: location, pencil: touch.type == .pencil, updated: touch.timestamp)
      } else {
        records[id]?.location = location
        records[id]?.updated = touch.timestamp
      }
    }
    let now = ProcessInfo.processInfo.systemUptime
    records = records.filter { now - $0.value.updated < Self.memory }
  }

  /// Never recognises: once every touch is up, fail so the next touches start a fresh sequence.
  private func finishIfIdle(_ event: UIEvent) {
    let lifted = event.allTouches?.allSatisfy { $0.phase == .ended || $0.phase == .cancelled } ?? true
    if lifted { state = .failed }
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    track(touches, began: true)
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    track(touches, began: false)
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    track(touches, began: false)
    finishIfIdle(event)
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    track(touches, began: false)
    finishIfIdle(event)
  }

  override func canPrevent(_ preventedGestureRecognizer: UIGestureRecognizer) -> Bool { false }
  override func canBePrevented(by preventingGestureRecognizer: UIGestureRecognizer) -> Bool { false }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
  ) -> Bool {
    true
  }
}
