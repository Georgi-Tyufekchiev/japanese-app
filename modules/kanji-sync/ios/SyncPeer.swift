import Foundation
import MultipeerConnectivity

/// Finds the learner's other device on the local network (Wi-Fi or Bluetooth) and keeps an encrypted
/// Multipeer session with it. Only devices with the same sync code connect: the code's hash is in the
/// advertisement and must come with an invitation. Files (the data snapshots) travel as resources.
final class SyncPeer: NSObject, MCSessionDelegate, MCNearbyServiceAdvertiserDelegate, MCNearbyServiceBrowserDelegate {
  static let serviceType = "kanjiapp-sync"

  /// (event name, body) for JS: "onPeer", "onReceive", "onError".
  var onEvent: ((String, [String: Any]) -> Void)?

  private let deviceId: String
  private let codeHash: String
  private let me: MCPeerID
  private let session: MCSession
  private let advertiser: MCNearbyServiceAdvertiser
  private let browser: MCNearbyServiceBrowser
  /// The other devices' ids (from their advertisement or invitation), by peer. Multipeer calls its
  /// delegates on its own queues and JS asks from another: every access goes through `lock`.
  private var ids: [MCPeerID: String] = [:]
  private let lock = NSLock()

  private func id(of peer: MCPeerID) -> String? {
    lock.lock()
    defer { lock.unlock() }
    return ids[peer]
  }

  private func setId(_ id: String, for peer: MCPeerID) {
    lock.lock()
    ids[peer] = id
    lock.unlock()
  }

  init(deviceName: String, deviceId: String, codeHash: String) {
    self.deviceId = deviceId
    self.codeHash = codeHash
    me = MCPeerID(displayName: String(deviceName.prefix(60)))
    session = MCSession(peer: me, securityIdentity: nil, encryptionPreference: .required)
    advertiser = MCNearbyServiceAdvertiser(
      peer: me,
      discoveryInfo: ["code": codeHash, "id": deviceId],
      serviceType: SyncPeer.serviceType
    )
    browser = MCNearbyServiceBrowser(peer: me, serviceType: SyncPeer.serviceType)
    super.init()
    session.delegate = self
    advertiser.delegate = self
    browser.delegate = self
  }

  func start() {
    advertiser.startAdvertisingPeer()
    browser.startBrowsingForPeers()
  }

  func stop() {
    advertiser.stopAdvertisingPeer()
    browser.stopBrowsingForPeers()
    session.disconnect()
  }

  /// The ids of the devices connected now.
  func connectedIds() -> [String] {
    session.connectedPeers.compactMap { id(of: $0) }
  }

  func send(file: URL, name: String, to id: String) throws {
    guard let peer = session.connectedPeers.first(where: { self.id(of: $0) == id }) else {
      throw NSError(domain: "KanjiSync", code: 1, userInfo: [NSLocalizedDescriptionKey: "That device is not connected."])
    }
    session.sendResource(at: file, withName: name, toPeer: peer) { [weak self] error in
      if let error { self?.emit("onError", ["message": error.localizedDescription]) }
    }
  }

  private func emit(_ name: String, _ body: [String: Any]) {
    DispatchQueue.main.async { self.onEvent?(name, body) }
  }

  private func peerEvent(_ state: String, _ peer: MCPeerID) {
    emit("onPeer", ["state": state, "name": peer.displayName, "id": id(of: peer) ?? ""])
  }

  // MARK: Browser: invite matching devices (only the one with the smaller id invites, so they don't cross).

  func browser(_ browser: MCNearbyServiceBrowser, foundPeer peerID: MCPeerID, withDiscoveryInfo info: [String: String]?) {
    guard let info, info["code"] == codeHash, let id = info["id"], id != deviceId else { return }
    setId(id, for: peerID)
    peerEvent("found", peerID)
    if deviceId < id, !session.connectedPeers.contains(peerID) {
      let context = try? JSONSerialization.data(withJSONObject: ["code": codeHash, "id": deviceId])
      browser.invitePeer(peerID, to: session, withContext: context, timeout: 20)
    }
  }

  func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID) {
    peerEvent("lost", peerID)
  }

  func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: Error) {
    emit("onError", ["message": error.localizedDescription])
  }

  // MARK: Advertiser: accept invitations that carry the same code.

  func advertiser(
    _ advertiser: MCNearbyServiceAdvertiser,
    didReceiveInvitationFromPeer peerID: MCPeerID,
    withContext context: Data?,
    invitationHandler: @escaping (Bool, MCSession?) -> Void
  ) {
    guard
      let context,
      let body = try? JSONSerialization.jsonObject(with: context) as? [String: String],
      body["code"] == codeHash,
      let id = body["id"]
    else {
      invitationHandler(false, nil)
      return
    }
    setId(id, for: peerID)
    invitationHandler(true, session)
  }

  func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: Error) {
    emit("onError", ["message": error.localizedDescription])
  }

  // MARK: Session

  func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState) {
    switch state {
    case .connected: peerEvent("connected", peerID)
    case .connecting: peerEvent("connecting", peerID)
    case .notConnected: peerEvent("disconnected", peerID)
    @unknown default: break
    }
  }

  func session(
    _ session: MCSession,
    didFinishReceivingResourceWithName resourceName: String,
    fromPeer peerID: MCPeerID,
    at localURL: URL?,
    withError error: Error?
  ) {
    if let error {
      emit("onError", ["message": error.localizedDescription])
      return
    }
    guard let localURL else { return }
    // The received file is removed after this call: keep a copy for JS to read.
    let copy = FileManager.default.temporaryDirectory.appendingPathComponent("sync-\(UUID().uuidString).json")
    do {
      try FileManager.default.copyItem(at: localURL, to: copy)
      emit("onReceive", ["name": resourceName, "path": copy.path, "from": id(of: peerID) ?? ""])
    } catch {
      emit("onError", ["message": error.localizedDescription])
    }
  }

  func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID) {}

  func session(
    _ session: MCSession,
    didReceive stream: InputStream,
    withName streamName: String,
    fromPeer peerID: MCPeerID
  ) {}

  func session(
    _ session: MCSession,
    didStartReceivingResourceWithName resourceName: String,
    fromPeer peerID: MCPeerID,
    with progress: Progress
  ) {}
}
