import Foundation
import Network
import React

@objc(DiscoveryModule)
class DiscoveryModule: RCTEventEmitter {
  private var listener: NWListener?
  private var queue = DispatchQueue(label: "com.camxlink.discovery")
  private var hasListeners = false

  override func startObserving() {
    hasListeners = true
  }

  override func stopObserving() {
    hasListeners = false
  }

  override func supportedEvents() -> [String]! {
    return ["onDeviceDiscovered"]
  }

  @objc override static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc
  func startListening() {
    guard listener == nil else { return }

    do {
      let params = NWParameters.udp
      params.allowLocalEndpointReuse = true
      
      let nwListener = try NWListener(using: params, on: 9010)
      
      nwListener.stateUpdateHandler = { state in
        switch state {
        case .ready:
          print("iOS UDP Listener: Ready on port 9010")
        case .failed(let error):
          print("iOS UDP Listener: Failed with error: \(error)")
        default:
          break
        }
      }
      
      nwListener.newConnectionHandler = { [weak self] connection in
        connection.start(queue: self?.queue ?? DispatchQueue.global())
        self?.receiveData(on: connection)
      }
      
      listener = nwListener
      listener?.start(queue: queue)
    } catch {
      print("iOS UDP Listener: Error starting listener: \(error)")
    }
  }

  @objc
  func stopListening() {
    listener?.cancel()
    listener = nil
  }

  private func receiveData(on connection: NWConnection) {
    connection.receiveMessage { [weak self] (data, context, isComplete, error) in
      if let data = data, !data.isEmpty {
        var senderIp = ""
        let endpointStr = String(describing: connection.endpoint)
        let parts = endpointStr.split(separator: ":")
        if let ip = parts.first {
          senderIp = String(ip)
        }
        
        if let text = String(data: data, encoding: .utf8) {
          self?.parsePayload(text, senderIp: senderIp)
        }
      }
      if error == nil {
        self?.receiveData(on: connection)
      }
    }
  }

  private func parsePayload(_ text: String, senderIp: String) {
    guard let data = text.data(using: .utf8) else { return }
    do {
      if let json = try JSONSerialization.jsonObject(with: data, options: []) as? [String: Any] {
        let service = json["service"] as? String
        if service == "camXlink" {
          let pcName = json["pc_name"] as? String ?? "Unknown-PC"
          let port = json["port"] as? Int ?? 9011
          
          if hasListeners {
            sendEvent(withName: "onDeviceDiscovered", body: [
              "ip": senderIp,
              "pcName": pcName,
              "port": port
            ])
          }
        }
      }
    } catch {
      // Ignored
    }
  }
}
