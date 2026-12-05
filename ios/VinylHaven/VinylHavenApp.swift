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
