import AVFoundation
import SwiftUI

@main
struct VinylHavenApp: App {
    init() {
        // Categoria "playback": toca com a chave de silencioso ligada e com a tela bloqueada
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default)
        try? session.setActive(true)
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
                // "Abrir em Vinyl Haven" (Arquivos, e-mail, WhatsApp…): MP3 ou backup .vinylhaven
                .onOpenURL { url in
                    NotificationCenter.default.post(name: .vinylHavenOpenFile, object: url)
                }
        }
    }
}

struct ContentView: View {
    var body: some View {
        ZStack {
            Color("LaunchBackground").ignoresSafeArea()
            WebAppView()
        }
    }
}

extension Notification.Name {
    static let vinylHavenOpenFile = Notification.Name("VinylHavenOpenFile")
}
