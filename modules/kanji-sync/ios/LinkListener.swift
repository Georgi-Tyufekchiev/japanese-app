import Foundation
import Network

/// The home Wi-Fi link with Onigi Reader on the PC (docs/pc-reader.md 5.4): a WebSocket listener that only moves
/// bytes. Each binary message is written to a temporary file for JS (services/link.ts), which runs the handshake,
/// the encryption and the merge (utils/link.ts); JS sends files back the same way. JS starts it while the app is in
/// front and stops it in the background.
final class LinkListener {
  /// (event name, body) for JS: "onLinkConnection", "onLinkFrame", "onLinkError".
  var onEvent: ((String, [String: Any]) -> Void)?

  /// A little over utils/link.ts MAX_FRAME_BYTES, which JS enforces.
  static let maxMessageSize = 50 * 1024 * 1024 + 1024

  private let queue = DispatchQueue(label: "com.personal.kanjiapp.link")
  private var listener: NWListener?
  /// Open connections by id; touched only on `queue`.
  private var connections: [String: NWConnection] = [:]

  func start(port: UInt16) throws {
    stop()
    let websocket = NWProtocolWebSocket.Options()
    websocket.autoReplyPing = true
    websocket.maximumMessageSize = LinkListener.maxMessageSize
    // Onigi Reader only: a web page open on the PC could otherwise reach the phone through the PC's browser (the
    // connection comes from the PC's own home-network address). Browsers always send Origin and a page can't set it;
    // a request without one (not a browser) is let through.
    websocket.setClientRequestHandler(queue) { _, headers in
      let origin = headers.first { $0.name.lowercased() == "origin" }?.value
      let allowed = origin.map { $0.hasPrefix("chrome-extension://") } ?? true
      return NWProtocolWebSocket.Response(status: allowed ? .accept : .reject, subprotocol: nil, additionalHeaders: nil)
    }
    let parameters = NWParameters.tcp
    parameters.defaultProtocolStack.applicationProtocols.insert(websocket, at: 0)
    parameters.allowLocalEndpointReuse = true
    // The home network only: never over cellular.
    parameters.prohibitedInterfaceTypes = [.cellular]
    guard let nwPort = NWEndpoint.Port(rawValue: port) else {
      throw NSError(domain: "KanjiSync", code: 3, userInfo: [NSLocalizedDescriptionKey: "Bad port."])
    }
    let listener = try NWListener(using: parameters, on: nwPort)
    listener.newConnectionHandler = { [weak self] connection in self?.accept(connection) }
    listener.stateUpdateHandler = { [weak self, weak listener] state in
      // `listener`: JS starts it again (services/link.ts).
      if case .failed(let error) = state {
        listener?.cancel()
        self?.emit("onLinkError", ["message": error.localizedDescription, "listener": true])
      }
    }
    listener.start(queue: queue)
    self.listener = listener
  }

  func stop() {
    listener?.cancel()
    listener = nil
    queue.async {
      for connection in self.connections.values { connection.cancel() }
      self.connections = [:]
    }
  }

  func close(_ id: String) {
    queue.async { self.connections[id]?.cancel() }
  }

  func send(path: String, to id: String) throws {
    let data = try Data(contentsOf: URL(fileURLWithPath: path))
    queue.async {
      guard let connection = self.connections[id] else { return }
      let metadata = NWProtocolWebSocket.Metadata(opcode: .binary)
      let context = NWConnection.ContentContext(identifier: "frame", metadata: [metadata])
      connection.send(content: data, contentContext: context, isComplete: true, completion: .contentProcessed { [weak self] error in
        if let error { self?.emit("onLinkError", ["message": error.localizedDescription]) }
      })
    }
  }

  /// This device's IPv4 addresses on Wi-Fi or Ethernet, for Settings → Sync ("192.168.1.23").
  static func addresses() -> [String] {
    var result: [String] = []
    var first: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&first) == 0, let start = first else { return [] }
    defer { freeifaddrs(first) }
    var pointer: UnsafeMutablePointer<ifaddrs>? = start
    while let item = pointer {
      let interface = item.pointee
      let name = String(cString: interface.ifa_name)
      if name.hasPrefix("en"), let address = interface.ifa_addr, address.pointee.sa_family == UInt8(AF_INET) {
        var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
        if getnameinfo(address, socklen_t(address.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 {
          result.append(String(cString: host))
        }
      }
      pointer = interface.ifa_next
    }
    return result
  }

  // MARK: Connections (on `queue`)

  private func accept(_ connection: NWConnection) {
    let id = UUID().uuidString
    connections[id] = connection
    var address = ""
    if case .hostPort(let host, _) = connection.endpoint { address = "\(host)" }
    connection.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        self.emit("onLinkConnection", ["id": id, "state": "open", "address": address])
      case .failed, .cancelled:
        if self.connections.removeValue(forKey: id) != nil {
          self.emit("onLinkConnection", ["id": id, "state": "closed", "address": address])
        }
      default:
        break
      }
    }
    connection.start(queue: queue)
    receive(connection, id)
  }

  private func receive(_ connection: NWConnection, _ id: String) {
    connection.receiveMessage { [weak self] data, context, _, error in
      guard let self else { return }
      if error != nil {
        connection.cancel()
        return
      }
      let metadata = context?.protocolMetadata(definition: NWProtocolWebSocket.definition) as? NWProtocolWebSocket.Metadata
      switch metadata?.opcode {
      case .binary?:
        if let data { self.deliver(data, from: id) }
      case .close?:
        connection.cancel()
        return
      default:
        // Nothing more will come (the other side went away): don't wait on it forever.
        if data == nil {
          connection.cancel()
          return
        }
      }
      self.receive(connection, id)
    }
  }

  private func deliver(_ data: Data, from id: String) {
    let file = FileManager.default.temporaryDirectory.appendingPathComponent("link-in-\(UUID().uuidString).bin")
    do {
      try data.write(to: file)
      emit("onLinkFrame", ["id": id, "path": file.path])
    } catch {
      emit("onLinkError", ["message": error.localizedDescription])
    }
  }

  private func emit(_ name: String, _ body: [String: Any]) {
    DispatchQueue.main.async { self.onEvent?(name, body) }
  }
}
