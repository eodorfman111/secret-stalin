import AVFoundation
import SwiftUI
import WebKit

private func activatePlaybackSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
    try? session.setActive(true)
}

@main
struct SecretStalinApp: App {
    @Environment(\.scenePhase) private var phase
    init() { activatePlaybackSession() }
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 0.063, green: 0.09, blue: 0.098).ignoresSafeArea()
                Table()
                if phase != .active {
                    Color.black.ignoresSafeArea()
                    Text("CLASSIFIED").bold().tracking(3).foregroundColor(.white)
                }
            }
            .preferredColorScheme(.dark)
            .onChange(of: phase) { next in
                if next == .active { activatePlaybackSession() }
            }
        }
    }
}

struct Table: UIViewRepresentable {
    func makeCoordinator() -> Dialogs { Dialogs() }
    func makeUIView(context: Context) -> WKWebView {
        activatePlaybackSession()
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.uiDelegate = context.coordinator
        if let page = Bundle.main.url(forResource: "Game", withExtension: "html") {
            view.loadFileURL(page, allowingReadAccessTo: page)
        }
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Dialogs: NSObject, WKUIDelegate {
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            guard let root = webView.window?.rootViewController else { completionHandler(false); return }
            let alert = UIAlertController(title: message, message: nil, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "End game", style: .destructive) { _ in completionHandler(true) })
            root.present(alert, animated: true)
        }
    }
}
