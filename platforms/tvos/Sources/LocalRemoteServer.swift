import Foundation
import Network

final class LocalRemoteServer: ObservableObject {
    @Published var remoteURL: String = "http://127.0.0.1:3838/remote"

    private let port: NWEndpoint.Port = 3838
    private var listener: NWListener?
    private let sseQueue = DispatchQueue(label: "com.cozyvoxel.remote.sse")
    private var sseConnections: [NWConnection] = []
    private var onStateUpdate: (([String: Any]) -> Void)?

    func start(onStateUpdate: @escaping ([String: Any]) -> Void) {
        self.onStateUpdate = onStateUpdate
        do {
            let listener = try NWListener(using: .tcp, on: port)
            self.listener = listener
            listener.newConnectionHandler = { [weak self] conn in
                self?.handle(connection: conn)
            }
            listener.start(queue: .global(qos: .utility))
        } catch {
            remoteURL = "Unavailable"
        }
    }

    func stop() {
        listener?.cancel()
        listener = nil
        sseQueue.async { [weak self] in
            guard let self = self else { return }
            self.sseConnections.forEach { $0.cancel() }
            self.sseConnections.removeAll()
        }
    }

    private func handle(connection: NWConnection) {
        connection.start(queue: .global(qos: .utility))
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, _, _ in
            guard let self = self, let data = data, let request = String(data: data, encoding: .utf8) else {
                connection.cancel()
                return
            }
            let firstLine = request.split(separator: "\r\n").first ?? ""
            let parts = firstLine.split(separator: " ")
            let method = parts.first.map(String.init) ?? "GET"
            let path = parts.count > 1 ? String(parts[1]) : "/"

            if method == "GET" && path == "/api/info" {
                let json = "{\"app\":\"Cozy Voxel Worlds TV\",\"platform\":\"tvos\",\"port\":3838}"
                self.sendHTTP(connection, status: "200 OK", contentType: "application/json", body: json)
            } else if method == "POST" && path == "/api/state" {
                if let bodyRange = request.range(of: "\r\n\r\n") {
                    let bodyStr = String(request[bodyRange.upperBound...])
                    if let bodyData = bodyStr.data(using: .utf8),
                       let obj = try? JSONSerialization.jsonObject(with: bodyData) as? [String: Any] {
                        self.onStateUpdate?(obj)
                        self.broadcastSSE(bodyStr)
                    }
                }
                self.sendHTTP(connection, status: "200 OK", contentType: "application/json", body: "{\"ok\":true}")
            } else if method == "GET" && path == "/api/events" {
                let headers = "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n\r\nevent: ready\ndata: {\"ok\":true}\n\n"
                connection.send(content: headers.data(using: .utf8), completion: .contentProcessed { [weak self] error in
                    guard let self = self else { return }
                    if error != nil {
                        connection.cancel()
                        return
                    }
                    self.sseQueue.async {
                        self.sseConnections.append(connection)
                    }
                })
            } else {
                let html = "<!doctype html><html><body style='background:#0e0b1a;color:#fff;font-family:sans-serif;padding:24px'><h2>Cozy Voxel Worlds TV Remote</h2><p>Connected to Apple TV.</p></body></html>"
                self.sendHTTP(connection, status: "200 OK", contentType: "text/html; charset=utf-8", body: html)
            }
        }
    }

    private func broadcastSSE(_ json: String) {
        let frame = "event: state\ndata: \(json)\n\n"
        guard let data = frame.data(using: .utf8) else { return }
        sseQueue.async { [weak self] in
            guard let self = self else { return }
            let snapshot = self.sseConnections
            for conn in snapshot {
                conn.send(content: data, completion: .contentProcessed { [weak self] error in
                    if error != nil {
                        conn.cancel()
                        self?.sseQueue.async {
                            self?.sseConnections.removeAll { $0 === conn }
                        }
                    }
                })
            }
        }
    }

    private func sendHTTP(_ conn: NWConnection, status: String, contentType: String, body: String) {
        let bodyData = body.data(using: .utf8) ?? Data()
        let headers = "HTTP/1.1 \(status)\r\nContent-Type: \(contentType)\r\nContent-Length: \(bodyData.count)\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n"
        var payload = headers.data(using: .utf8) ?? Data()
        payload.append(bodyData)
        conn.send(content: payload, completion: .contentProcessed { _ in
            conn.cancel()
        })
    }
}
