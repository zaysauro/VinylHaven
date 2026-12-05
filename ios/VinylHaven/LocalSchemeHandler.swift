import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serve o site embutido (pasta "www" do app) pelo endereço vinylhaven://app/.
/// Uma origem própria, em vez de file://, mantém o IndexedDB (a coleção) persistente.
@MainActor
final class LocalSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "vinylhaven"
    static let startURL = URL(string: "vinylhaven://app/index.html")!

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
        let fileURL = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL

        // Só entrega arquivos de dentro da pasta www
        guard fileURL.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: fileURL) else {
            let response = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!
            task.didReceive(response)
            task.didReceive(Data())
            task.didFinish()
            return
        }

        let mime = UTType(filenameExtension: fileURL.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let headers = [
            "Content-Type": mime,
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
        ]
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
