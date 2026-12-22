import SwiftUI
import WebKit
import AVFoundation

@main
struct SecretStalinApp: App {
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 0.063, green: 0.09, blue: 0.098).ignoresSafeArea()
                Table()
                if phase != .active {
                    Color.black.ignoresSafeArea()
                    Text("CLASSIFIED").bold().tracking(3).foregroundColor(.white)
                }
            }.preferredColorScheme(.dark)
        }
    }
}

struct Table: UIViewRepresentable {
    func makeCoordinator() -> Dialogs { Dialogs() }
    func makeUIView(context: Context) -> WKWebView {
        let audio = AVAudioSession.sharedInstance()
        do {
            try audio.setCategory(.playback, options: [.mixWithOthers])
            try audio.setActive(true)
        } catch { print("Audio session unavailable: \(error)") }
        let config = WKWebViewConfiguration()
        config.userContentController.add(context.coordinator, name: "impact")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.uiDelegate = context.coordinator
        if let url = URL(string: "GAME_SERVER_ORIGIN"), url.scheme == "https", url.host != nil {
            view.load(URLRequest(url: url))
        } else if let page = Bundle.main.url(forResource: "Game", withExtension: "html") {
            view.loadFileURL(page, allowingReadAccessTo: page)
        }
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Dialogs: NSObject, WKUIDelegate, WKScriptMessageHandler, WKNavigationDelegate {
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            if message.frameInfo.isMainFrame && message.name == "impact" {
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
        }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            guard (error as NSError).code != NSURLErrorCancelled,
                  webView.url?.isFileURL != true,
                  let page = Bundle.main.url(forResource: "Game", withExtension: "html") else { return }
            webView.loadFileURL(page, allowingReadAccessTo: page)
        }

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
