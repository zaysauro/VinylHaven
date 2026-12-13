import AppKit

/// App do Mac: uma janela com o toca-discos (site em www/) e os menus de sempre.
@main
@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var window: NSWindow!
    private let web = WebController()
    /// Arquivos abertos pelo Finder antes da janela existir
    private var pendingFiles: [URL] = []

    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        app.run()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = buildMenu()

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1320, height: 880),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "Vinyl Haven"
        window.titlebarAppearsTransparent = true
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(red: 0x16 / 255, green: 0x0D / 255, blue: 0x07 / 255, alpha: 1)
        window.minSize = NSSize(width: 820, height: 600)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.contentView = web.webView
        window.center()
        window.setFrameAutosaveName("VinylHavenMain")
        window.makeKeyAndOrderFront(nil)

        web.load()
        pendingFiles.forEach { web.receive($0) }
        pendingFiles.removeAll()
        NSApp.activate(ignoringOtherApps: true)
    }

    /// Finder: "Abrir com > Vinyl Haven", arrastar para o ícone do Dock ou duplo clique em .vinylhaven
    func application(_ application: NSApplication, open urls: [URL]) {
        if window == nil {
            pendingFiles.append(contentsOf: urls)
        } else {
            urls.forEach { web.receive($0) }
            window.makeKeyAndOrderFront(nil)
        }
    }

    /// Fechar a janela esconde o app e a música continua; o ícone do Dock traz de volta.
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.hide(nil)
        return false
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window.makeKeyAndOrderFront(nil)
        return true
    }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    // MARK: Menus

    @objc private func uploadDisc() { web.click("uploadBtn") }
    @objc private func importCollection() { web.click("importBtn") }
    @objc private func exportCollection() { web.click("exportBtn") }
    @objc private func togglePlay() { web.click("playPauseBtn") }
    @objc private func seekBack() { web.run("window.vinylHavenMedia && window.vinylHavenMedia('skip', -10)") }
    @objc private func seekForward() { web.run("window.vinylHavenMedia && window.vinylHavenMedia('skip', 10)") }
    @objc private func rpm33() { web.click("rpm33") }
    @objc private func rpm45() { web.click("rpm45") }
    @objc private func reloadPage() { web.load() }
    @objc private func showMainWindow() { window.makeKeyAndOrderFront(nil) }

    private func buildMenu() -> NSMenu {
        let main = NSMenu()

        func submenu(_ title: String, _ items: [NSMenuItem]) {
            let holder = NSMenuItem()
            let menu = NSMenu(title: title)
            items.forEach { menu.addItem($0) }
            holder.submenu = menu
            main.addItem(holder)
        }
        /// Item padrão do sistema (vai para quem estiver em foco: campo de texto, janela, app)
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let it = NSMenuItem(title: title, action: action, keyEquivalent: key)
            it.keyEquivalentModifierMask = mods
            return it
        }
        /// Item do próprio app
        func own(_ title: String, _ action: Selector, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let it = item(title, action, key, mods)
            it.target = self
            return it
        }

        submenu("Vinyl Haven", [
            item("Sobre o Vinyl Haven", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("Ocultar Vinyl Haven", #selector(NSApplication.hide(_:)), "h"),
            item("Ocultar Outros", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Mostrar Tudo", #selector(NSApplication.unhideAllApplications(_:))),
            .separator(),
            item("Encerrar Vinyl Haven", #selector(NSApplication.terminate(_:)), "q"),
        ])
        submenu("Arquivo", [
            own("Subir Disco…", #selector(uploadDisc), "o"),
            .separator(),
            own("Importar Coleção…", #selector(importCollection), "i", [.command, .shift]),
            own("Exportar Coleção…", #selector(exportCollection), "e", [.command, .shift]),
            .separator(),
            item("Fechar Janela", #selector(NSWindow.performClose(_:)), "w"),
        ])
        submenu("Editar", [
            item("Desfazer", Selector(("undo:")), "z"),
            item("Refazer", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Recortar", #selector(NSText.cut(_:)), "x"),
            item("Copiar", #selector(NSText.copy(_:)), "c"),
            item("Colar", #selector(NSText.paste(_:)), "v"),
            item("Selecionar Tudo", #selector(NSText.selectAll(_:)), "a"),
        ])
        submenu("Toca-discos", [
            own("Tocar / Pausar", #selector(togglePlay), "p"),
            own("Voltar 10 s", #selector(seekBack)),
            own("Avançar 10 s", #selector(seekForward)),
            .separator(),
            own("33 RPM", #selector(rpm33), "3"),
            own("45 RPM", #selector(rpm45), "4"),
        ])
        submenu("Visualizar", [
            own("Recarregar", #selector(reloadPage), "r"),
            item("Entrar em Tela Cheia", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        let windowMenu: [NSMenuItem] = [
            item("Minimizar", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
            .separator(),
            own("Vinyl Haven", #selector(showMainWindow), "1"),
        ]
        submenu("Janela", windowMenu)
        NSApp.windowsMenu = main.items.last?.submenu
        return main
    }
}
