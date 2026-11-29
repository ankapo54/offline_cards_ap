import SwiftUI
import WebKit

// Card Table: the offline card games (HTML/JS bundled inside the app) shown in a full-screen web view.
@main
struct CardTableApp: App {
    var body: some Scene {
        WindowGroup {
            GameWebView()
                .ignoresSafeArea()
                .background(Color(red: 0.09, green: 0.29, blue: 0.2))
        }
    }
}

struct GameWebView: UIViewRepresentable {
    static let storeKey = "web.localStorage"

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.mediaTypesRequiringUserActionForPlayback = []

        // Keep saved games and stats in the app's own storage (UserDefaults) as well,
        // so they survive no matter what happens to the web view's storage.
        let saved = UserDefaults.standard.dictionary(forKey: Self.storeKey) as? [String: String] ?? [:]
        let json = (try? JSONSerialization.data(withJSONObject: saved)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        let bridge = """
        (function () {
          var saved = \(json);
          try { for (var k in saved) localStorage.setItem(k, saved[k]); } catch (e) {}
          var post = function (k, v) { try { window.webkit.messageHandlers.store.postMessage({ k: k, v: v }); } catch (e) {} };
          var set = Storage.prototype.setItem, del = Storage.prototype.removeItem;
          Storage.prototype.setItem = function (k, v) { set.call(this, k, v); post(String(k), String(v)); };
          Storage.prototype.removeItem = function (k) { del.call(this, k); post(String(k), null); };
        })();
        """
        config.userContentController.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(context.coordinator, name: "store")

        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.09, green: 0.29, blue: 0.2, alpha: 1)
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        if let dir = Bundle.main.url(forResource: "web", withExtension: nil) {
            web.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)
        }
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler {
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let key = body["k"] as? String else { return }
            var store = UserDefaults.standard.dictionary(forKey: GameWebView.storeKey) as? [String: String] ?? [:]
            if let value = body["v"] as? String { store[key] = value } else { store.removeValue(forKey: key) }
            UserDefaults.standard.set(store, forKey: GameWebView.storeKey)
        }
    }
}
