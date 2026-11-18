import ExpoModulesCore

// Sync between the learner's own devices (services/sync.ts) over Multipeer Connectivity: finding the
// other device and moving files. Merging is done in JS. Only in the installed app; the tests run without it.
public class KanjiSyncModule: Module {
  private var peer: SyncPeer?
  private let link = LinkListener()

  public func definition() -> ModuleDefinition {
    Name("KanjiSync")

    Events("onPeer", "onReceive", "onError", "onLinkConnection", "onLinkFrame", "onLinkError")

    OnCreate {
      self.link.onEvent = { [weak self] name, body in self?.sendEvent(name, body) }
    }

    // The home Wi-Fi link with Onigi Reader (LinkListener): bytes only, JS does the rest.
    AsyncFunction("linkStart") { (port: Int) in
      try self.link.start(port: UInt16(clamping: port))
    }.runOnQueue(.main)

    AsyncFunction("linkStop") {
      self.link.stop()
    }.runOnQueue(.main)

    AsyncFunction("linkSend") { (path: String, id: String) in
      try self.link.send(path: path, to: id)
    }

    Function("linkClose") { (id: String) in
      self.link.close(id)
    }

    Function("linkAddresses") { () -> [String] in
      LinkListener.addresses()
    }

    // Starts looking for devices with the same sync code (again, after a change of code).
    AsyncFunction("start") { (deviceName: String, deviceId: String, codeHash: String) in
      self.peer?.stop()
      let peer = SyncPeer(deviceName: deviceName, deviceId: deviceId, codeHash: codeHash)
      peer.onEvent = { [weak self] name, body in self?.sendEvent(name, body) }
      peer.start()
      self.peer = peer
    }.runOnQueue(.main)

    AsyncFunction("stop") {
      self.peer?.stop()
      self.peer = nil
    }.runOnQueue(.main)

    // Ids of the devices connected now.
    Function("connected") { () -> [String] in
      self.peer?.connectedIds() ?? []
    }

    // Sends a file (a path) to a connected device.
    AsyncFunction("send") { (path: String, name: String, to: String) in
      guard let peer = self.peer else {
        throw NSError(domain: "KanjiSync", code: 2, userInfo: [NSLocalizedDescriptionKey: "Sync is off."])
      }
      try peer.send(file: URL(fileURLWithPath: path), name: name, to: to)
    }.runOnQueue(.main)
  }
}
