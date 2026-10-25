import ExpoModulesCore

// Sync between the learner's own devices (services/sync.ts) over Multipeer Connectivity: finding the
// other device and moving files. Merging is done in JS. Only in the installed app; Expo Go has no module.
public class KanjiSyncModule: Module {
  private var peer: SyncPeer?

  public func definition() -> ModuleDefinition {
    Name("KanjiSync")

    Events("onPeer", "onReceive", "onError")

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
