import AppKit
import UniformTypeIdentifiers
import WebKit

/// O toca-discos (site em www/) num WKWebView, com as janelas nativas do Mac
/// para abrir e salvar arquivos.
@MainActor
final class WebController: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    let webView: WKWebView
    private var exports: [String: (folder: URL, file: URL, handle: FileHandle)] = [:]
    private var pageReady = false
    private var pending: [String] = []

    override init() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalSchemeHandler(), forURLScheme: LocalSchemeHandler.scheme)
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()
        // O site usa a mesma ponte do iOS; isto só muda o nome da plataforma
        config.userContentController.addUserScript(WKUserScript(
            source: "window.vinylHavenPlatform = 'mac';",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.add(WeakScriptMessageHandler(self), name: "vinylHaven")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.setValue(false, forKey: "drawsBackground")
        webView.allowsMagnification = true
        #if DEBUG
        if #available(macOS 13.3, *) { webView.isInspectable = true }
        #endif
    }

    func load() {
        pageReady = false
        webView.load(URLRequest(url: LocalSchemeHandler.startURL))
    }

    /// Roda JavaScript na página (espera ela carregar, se preciso).
    func run(_ js: String) {
        if pageReady { webView.evaluateJavaScript(js) } else { pending.append(js) }
    }

    /// Clica num botão do site (usado pelos menus).
    func click(_ id: String) {
        run("document.querySelectorAll('dialog[open]').length === 0 && document.getElementById('\(id)') && document.getElementById('\(id)').click()")
    }

    // MARK: Arquivo vindo do Finder

    /// Copia o arquivo para a pasta temporária e entrega ao site (window.vinylHavenOpenFile).
    func receive(_ url: URL) {
        guard url.isFileURL else { return }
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

        let args = ["\(LocalSchemeHandler.scheme)://app/shared/\(token)", url.lastPathComponent, mime]
        guard
            let json = try? JSONSerialization.data(withJSONObject: args),
            let list = String(data: json, encoding: .utf8)
        else { return }
        run("window.vinylHavenOpenFile && window.vinylHavenOpenFile(...\(list))")
    }

    // MARK: Navegação

    func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        // Links externos abrem no navegador padrão
        if let url = action.request.url, ["http", "https", "mailto"].contains(url.scheme ?? "") {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        pending.forEach { webView.evaluateJavaScript($0) }
        pending.removeAll()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        load()
    }

    // MARK: <input type="file"> → janela "Abrir" do Mac

    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.prompt = "Escolher"
        if let window = webView.window {
            panel.beginSheetModal(for: window) { response in
                completionHandler(response == .OK ? panel.urls : nil)
            }
        } else {
            completionHandler(panel.runModal() == .OK ? panel.urls : nil)
        }
    }

    // MARK: alert() e confirm() do JavaScript

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        if let window = webView.window {
            alert.beginSheetModal(for: window) { _ in completionHandler() }
        } else {
            alert.runModal()
            completionHandler()
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancelar")
        if let window = webView.window {
            alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
        } else {
            completionHandler(alert.runModal() == .alertFirstButtonReturn)
        }
    }

    // MARK: Arquivos vindos do site (exportar coleção, baixar capa) → janela "Salvar"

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
            save(export.file, cleanup: export.folder)

        default:
            break
        }
    }

    private func save(_ file: URL, cleanup folder: URL) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = file.lastPathComponent
        panel.canCreateDirectories = true
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        let finish: (NSApplication.ModalResponse) -> Void = { response in
            if response == .OK, let target = panel.url {
                try? FileManager.default.removeItem(at: target)
                do {
                    try FileManager.default.moveItem(at: file, to: target)
                    self.toast("Arquivo salvo.", error: false)
                } catch {
                    self.toast("Não consegui salvar o arquivo.", error: true)
                }
            }
            try? FileManager.default.removeItem(at: folder)
        }
        if let window = webView.window {
            panel.beginSheetModal(for: window, completionHandler: finish)
        } else {
            finish(panel.runModal())
        }
    }

    private func toast(_ text: String, error: Bool) {
        let args: [Any] = [text, error]
        guard
            let json = try? JSONSerialization.data(withJSONObject: args),
            let list = String(data: json, encoding: .utf8)
        else { return }
        run("typeof showToast === 'function' && showToast(...\(list))")
    }

    private func sanitize(_ name: String) -> String {
        let invalid = CharacterSet(charactersIn: "/\\:?%*|\"<>").union(.controlCharacters)
        let clean = name.components(separatedBy: invalid).joined(separator: "_")
            .trimmingCharacters(in: .whitespaces)
        return clean.isEmpty ? "arquivo" : String(clean.prefix(120))
    }
}

/// Evita o ciclo de retenção entre WKUserContentController e o controlador.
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
