import SwiftUI
import UIKit
import WebKit

/// O toca-discos (site em www/) dentro de um WKWebView.
struct WebAppView: UIViewRepresentable {
    func makeCoordinator() -> WebCoordinator { WebCoordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalSchemeHandler(), forURLScheme: LocalSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()
        config.userContentController.add(WeakScriptMessageHandler(context.coordinator), name: "vinylHaven")

        let webView = WKWebView(frame: .zero, configuration: config)
        let background = UIColor(red: 0x16 / 255, green: 0x0D / 255, blue: 0x07 / 255, alpha: 1)
        webView.isOpaque = false
        webView.backgroundColor = background
        webView.scrollView.backgroundColor = background
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif

        context.coordinator.webView = webView
        webView.load(URLRequest(url: LocalSchemeHandler.startURL))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}
}

/// Evita o ciclo de retenção entre WKUserContentController e o coordenador.
@MainActor
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}

@MainActor
final class WebCoordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    weak var webView: WKWebView?
    private var exports: [String: (folder: URL, file: URL, handle: FileHandle)] = [:]
    private var pageReady = false
    private var pendingOpen: [String] = []
    private var openObserver: NSObjectProtocol?

    override init() {
        super.init()
        openObserver = NotificationCenter.default.addObserver(
            forName: .vinylHavenOpenFile, object: nil, queue: .main
        ) { [weak self] note in
            guard let url = note.object as? URL else { return }
            MainActor.assumeIsolated { self?.receive(url) }
        }
    }

    deinit {
        if let openObserver { NotificationCenter.default.removeObserver(openObserver) }
    }

    // MARK: Arquivo aberto em outro app

    /// Copia o arquivo para a pasta temporária e entrega ao site (window.vinylHavenOpenFile).
    private func receive(_ url: URL) {
        guard url.isFileURL else { return }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let token = UUID().uuidString
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("shared-\(token)", isDirectory: true)
        let copy = folder.appendingPathComponent(url.lastPathComponent)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try FileManager.default.copyItem(at: url, to: copy)
        } catch {
            return
        }
        let mime = LocalSchemeHandler.mimeType(for: copy)
        LocalSchemeHandler.sharedFiles[token] = (copy, mime)

        let args = [
            "\(LocalSchemeHandler.scheme)://app/shared/\(token)",
            url.lastPathComponent,
            mime,
        ]
        guard
            let json = try? JSONSerialization.data(withJSONObject: args),
            let list = String(data: json, encoding: .utf8)
        else { return }
        let js = "window.vinylHavenOpenFile && window.vinylHavenOpenFile(...\(list))"
        if pageReady { webView?.evaluateJavaScript(js) } else { pendingOpen.append(js) }
    }

    // MARK: Navegação

    func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        // Links externos (http/https) abrem no Safari; o app fica no próprio site
        if let url = action.request.url, ["http", "https"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        pendingOpen.forEach { webView.evaluateJavaScript($0) }
        pendingOpen.removeAll()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        pageReady = false
        // O iOS pode encerrar o processo da página em segundo plano: recarrega
        webView.load(URLRequest(url: LocalSchemeHandler.startURL))
    }

    // MARK: alert() e confirm() do JavaScript

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        if !present(alert) { completionHandler() }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .destructive) { _ in completionHandler(true) })
        if !present(alert) { completionHandler(false) }
    }

    // MARK: Arquivos vindos do site (exportar coleção, baixar capa)

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard
            let body = message.body as? [String: Any],
            let action = body["action"] as? String,
            let id = body["id"] as? String
        else { return }

        switch action {
        case "begin":
            let name = sanitize(body["name"] as? String ?? "arquivo")
            let safeId = String(id.filter { $0.isLetter || $0.isNumber }.prefix(40))
            let folder = FileManager.default.temporaryDirectory
                .appendingPathComponent("export-\(safeId.isEmpty ? "file" : safeId)", isDirectory: true)
            try? FileManager.default.removeItem(at: folder)
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let file = folder.appendingPathComponent(name)
            FileManager.default.createFile(atPath: file.path, contents: nil)
            if let handle = try? FileHandle(forWritingTo: file) {
                exports[id] = (folder, file, handle)
            }

        case "append":
            guard
                let export = exports[id],
                let base64 = body["data"] as? String,
                let data = Data(base64Encoded: base64)
            else { return }
            try? export.handle.write(contentsOf: data)

        case "finish":
            guard let export = exports.removeValue(forKey: id) else { return }
            try? export.handle.close()
            share(export.file, cleanup: export.folder)

        default:
            break
        }
    }

    private func share(_ file: URL, cleanup folder: URL) {
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: folder)
        }
        if let popover = sheet.popoverPresentationController, let webView {
            popover.sourceView = webView
            popover.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        if !present(sheet) { try? FileManager.default.removeItem(at: folder) }
    }

    private func sanitize(_ name: String) -> String {
        let invalid = CharacterSet(charactersIn: "/\\:?%*|\"<>").union(.controlCharacters)
        let clean = name.components(separatedBy: invalid).joined(separator: "_")
            .trimmingCharacters(in: .whitespaces)
        return clean.isEmpty ? "arquivo" : String(clean.prefix(120))
    }

    @discardableResult
    private func present(_ controller: UIViewController) -> Bool {
        guard var top = webView?.window?.rootViewController else { return false }
        while let presented = top.presentedViewController { top = presented }
        top.present(controller, animated: true)
        return true
    }
}
