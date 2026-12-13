import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serve o site embutido (pasta "www" do app) pelo endereço vinylhaven://app/.
/// Uma origem própria, em vez de file://, mantém o IndexedDB (a coleção) persistente.
@MainActor
final class LocalSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "vinylhaven"
    static let startURL = URL(string: "vinylhaven://app/index.html")!

    /// Arquivos recebidos de outros apps, servidos em vinylhaven://app/shared/<token>
    static var sharedFiles: [String: (url: URL, mime: String)] = [:]

    private let root: URL = Bundle.main.resourceURL!
        .appendingPathComponent("www", isDirectory: true)
        .standardizedFileURL

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }

        if path.hasPrefix("/shared/") {
            let token = String(path.dropFirst("/shared/".count))
            guard let shared = Self.sharedFiles[token],
                  let data = try? Data(contentsOf: shared.url, options: .mappedIfSafe) else {
                respond(task, url: url, status: 404, data: Data(), mime: "text/plain")
                return
            }
            respond(task, url: url, status: 200, data: data, mime: shared.mime)
            return
        }

        let fileURL = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL

        // Só entrega arquivos de dentro da pasta www
        guard fileURL.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: fileURL) else {
            respond(task, url: url, status: 404, data: Data(), mime: "text/plain")
            return
        }
        respond(task, url: url, status: 200, data: data, mime: Self.mimeType(for: fileURL))
    }

    static func mimeType(for file: URL) -> String {
        if file.pathExtension.lowercased() == "woff2" { return "font/woff2" }
        return UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
    }

    private func respond(_ task: WKURLSchemeTask, url: URL, status: Int, data: Data, mime: String) {
        let headers = [
            "Content-Type": mime,
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
        ]
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
