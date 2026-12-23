import UIKit
import WebKit

/// Trial, off by default: the picture from YouTube's embedded player, in a web view of its own over
/// the page. An iPhone has no MediaSource, and YouTube's mobile page then has one quality for it,
/// 360p. To Safari on a Mac the embedded player gives an HLS address (144p to 1080p), which iOS
/// plays by itself. The mobile page stays below, paused: it knows what plays next. Where the
/// embedded player does not play a video, the page plays it as before.
@MainActor
final class CarPicture: NSObject, WKNavigationDelegate {
    static let key = "sharpPicture"
    static var isOn: Bool { UserDefaults.standard.bool(forKey: key) }

    private static let mac =
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) "
        + "Version/15.6 Safari/605.1.15"
    /// How long a video has to start.
    private static let patience: TimeInterval = 25

    let webView: WKWebView
    /// The video shown; empty while the page plays by itself.
    private(set) var video = ""
    private(set) var isPlaying = false
    private(set) var captions = ""
    private var height = 0
    private var timer: Timer?

    var onChange: () -> Void = {}
    var onTouch: () -> Void = {}
    /// A function of Web/car.js for the page below: "next", "previous" or, to play there, "playHere".
    var onPage: (String) -> Void = { _ in }

    /// The script is Web/car.js, which knows the embedded player too.
    init(script: String) {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let messages = PictureMessages()
        configuration.userContentController.add(messages, name: "tabno")
        configuration.userContentController.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        messages.picture = self
        webView.customUserAgent = Self.mac
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
    }

    func show(_ id: String, from seconds: Int) {
        guard id != video else { return }
        stop()
        guard id.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil else { return }
        var address = URLComponents()
        address.scheme = "https"
        address.host = "www.youtube.com"
        address.path = "/embed/\(id)"
        address.queryItems = [
            URLQueryItem(name: "autoplay", value: "1"), URLQueryItem(name: "playsinline", value: "1"),
            URLQueryItem(name: "controls", value: "0"), URLQueryItem(name: "rel", value: "0"),
            URLQueryItem(name: "start", value: String(max(0, seconds))),
        ]
        guard let url = address.url else { return }
        video = id
        var request = URLRequest(url: url)
        // YouTube wants to know which app embeds its player: without it, error 153.
        let app = (Bundle.main.bundleIdentifier ?? "app").lowercased()
        request.setValue("https://\(app)/", forHTTPHeaderField: "Referer")
        CarLog.add("Hình nét: mở")
        webView.load(request)
        timer = Timer.scheduledTimer(withTimeInterval: Self.patience, repeats: false) { [weak self] _ in
            Task { @MainActor in self?.giveUp("chưa phát sau \(Int(Self.patience)) giây") }
        }
    }

    func stop() {
        timer?.invalidate()
        timer = nil
        guard !video.isEmpty else { return }
        video = ""
        isPlaying = false
        captions = ""
        height = 0
        if let blank = URL(string: "about:blank") { webView.load(URLRequest(url: blank)) }
    }

    private func giveUp(_ why: String) {
        guard !video.isEmpty else { return }
        CarLog.add("Hình nét: \(why), về trình phát cũ")
        stop()
        onPage("playHere")
        onChange()
    }

    fileprivate func received(_ body: [String: Any]) {
        // The page before may still have had something to say.
        guard !video.isEmpty else { return }
        switch body["type"] as? String {
        case "state":
            guard body["path"] as? String == "/embed/\(video)" else { return }
            isPlaying = body["playing"] as? Bool == true
            captions = body["captions"] as? String ?? ""
            if isPlaying {
                timer?.invalidate()
                timer = nil
            }
            let now = body["height"] as? Int ?? 0
            if now != height, now > 0 { CarLog.add("Hình nét: \(now)p") }
            height = now
            onChange()
        case "touch":
            onTouch()
        case "next":
            onPage("next")
        case "previous":
            onPage("previous")
        case "failed":
            giveUp("YouTube báo lỗi \(body["code"] as? Int ?? 0)")
        case "log":
            CarLog.add(body["text"] as? String ?? "")
        default:
            break
        }
    }

    // Nothing but the player: its title and logo lead to YouTube's desktop page.
    func webView(
        _ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        let url = navigationAction.request.url
        let isMain = navigationAction.targetFrame?.isMainFrame ?? true
        let fits = url?.absoluteString == "about:blank" || url?.path.hasPrefix("/embed/") == true
        decisionHandler(!isMain || fits ? .allow : .cancel)
    }

    func webView(
        _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        // Cancelled: the next video took its place. 102: a link this class did not follow.
        let code = (error as NSError).code
        guard code != NSURLErrorCancelled, code != 102 else { return }
        giveUp(error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        CarHealth.shared.webKills += 1
        giveUp("tiến trình web bị iOS tắt")
    }
}

/// The web view keeps its handler alive, so this holds the picture weakly.
private final class PictureMessages: NSObject, WKScriptMessageHandler {
    weak var picture: CarPicture?

    func userContentController(
        _ controller: WKUserContentController, didReceive message: WKScriptMessage
    ) {
        guard let body = message.body as? [String: Any] else { return }
        picture?.received(body)
    }
}
