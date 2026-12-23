import UIKit
import WebKit

/// What the car shows: a web view, and under it either a bar of buttons or the keyboard.
/// The bar takes the place of YouTube's own tabs, which Web/car.js hides.
/// While a video is watched the picture has the whole window: the bar lies over its lower edge, with
/// what a driver changes on a video, and goes away by itself.
final class CarScreenViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    /// The trial of a sharper picture, over the web view; nil while it is switched off.
    private var picture: CarPicture?
    /// The web view's place on the screen; the web view itself can be laid out larger and scaled.
    private let webArea = UIView()
    private let bar = UIStackView()
    private let keyboard = CarKeyboardView()
    private var webAboveBar: NSLayoutConstraint!
    private var webAboveKeyboard: NSLayoutConstraint!
    private var webToBottom: NSLayoutConstraint!
    private var homeKey: CarKey!
    private var subsKey: CarKey!
    private var youKey: CarKey!
    private var captionsKey: CarKey!
    private var qualityKey: CarKey!
    private var listKey: CarKey!
    /// Keys for looking around YouTube, and those for the video being watched.
    private var browseKeys: [CarKey] = []
    private var videoKeys: [CarKey] = []
    private var loadedURL: URL?

    /// What the page shows, as Web/car.js tells: "video", "list" (what to play next) or "" for the rest.
    private var mode = ""
    private var isPlaying = false
    private var isSignedIn = false
    private var hasQualities = false
    private var barTimer: Timer?
    private static let barStays: TimeInterval = 4

    /// For the preview's screenshots.
    var opensKeyboardWhenLoaded = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let script = pageScript()
        if CarPicture.isOn, let script = script { picture = CarPicture(script: script) }
        configuration.userContentController = makeUserContent(script)
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.allowsBackForwardNavigationGestures = true
        webArea.clipsToBounds = true
        webArea.translatesAutoresizingMaskIntoConstraints = false
        webArea.addSubview(webView)
        addPicture()
        view.addSubview(webArea)

        buildBar()
        buildKeyboard()

        let area = view.safeAreaLayoutGuide
        webAboveBar = webArea.bottomAnchor.constraint(equalTo: bar.topAnchor)
        webAboveKeyboard = webArea.bottomAnchor.constraint(equalTo: keyboard.topAnchor)
        webToBottom = webArea.bottomAnchor.constraint(equalTo: area.bottomAnchor)
        // About half of the test car's 344 pt. Many cars have only 240: rows of 36 pt at least,
        // and no taller than a finger needs on a bigger screen.
        let keyboardHeight = keyboard.heightAnchor.constraint(equalTo: area.heightAnchor, multiplier: 0.49)
        keyboardHeight.priority = .defaultHigh
        NSLayoutConstraint.activate([
            webArea.topAnchor.constraint(equalTo: area.topAnchor),
            webArea.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            webArea.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            webAboveBar,
            bar.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            bar.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            bar.heightAnchor.constraint(equalToConstant: 44),
            keyboard.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            keyboard.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            keyboard.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            keyboard.heightAnchor.constraint(greaterThanOrEqualToConstant: 144),
            keyboard.heightAnchor.constraint(lessThanOrEqualToConstant: 240),
            keyboardHeight,
        ])
    }

    private func buildBar() {
        bar.axis = .horizontal
        bar.distribution = .fillEqually
        bar.alignment = .fill
        bar.backgroundColor = UIColor(white: 0.08, alpha: 1)
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)
        addBarKey("Quay lại", "chevron.backward") { $0.goBack() }
        homeKey = addBarKey("Trang chủ", "house") { $0.runOnYouTube("home") }
        let search = addBarKey("Tìm kiếm", "magnifyingglass") { $0.runOnYouTube("search") }
        subsKey = addBarKey("Kênh đăng ký", "play.rectangle.on.rectangle") { $0.runOnYouTube("subs") }
        youKey = addBarKey("Bạn", "person.crop.circle") { $0.runOnYouTube("you") }
        let reload = addBarKey("Tải lại", "arrow.clockwise") { $0.reload() }
        browseKeys = [search, subsKey, youKey, reload]

        let fit = addBarKey("Khung hình", "aspectratio") { $0.run("fit", in: $0.videoView) }
        captionsKey = addBarKey("Phụ đề", "captions.bubble") { $0.run("cc", in: $0.videoView) }
        qualityKey = addBarKey("Chất lượng", "slider.horizontal.3") { $0.run("quality") }
        listKey = addBarKey("Tiếp theo", "text.badge.plus") { $0.run("list") }
        videoKeys = [fit, captionsKey, qualityKey, listKey]
        updateBar()
    }

    private func updateBar() {
        let watching = mode != ""
        browseKeys.forEach { $0.isHidden = watching }
        videoKeys.forEach { $0.isHidden = !watching }
        // Not until the page says someone is signed in; not where YouTube has one quality only.
        subsKey.isHidden = watching || !isSignedIn
        qualityKey.isHidden = !watching || !hasQualities
        bar.backgroundColor = UIColor(white: 0.08, alpha: mode == "video" ? 0.8 : 1)
    }

    /// Shows the bar. Over a playing video only for a while.
    private func showBar() {
        barTimer?.invalidate()
        bar.isHidden = !keyboard.isHidden
        guard mode == "video", isPlaying else { return }
        barTimer = Timer.scheduledTimer(withTimeInterval: Self.barStays, repeats: false) { [weak self] _ in
            guard let self = self, self.mode == "video", self.isPlaying else { return }
            self.bar.isHidden = true
        }
    }

    private func layoutWeb() {
        // Off before on: two at once would conflict.
        let bottom: NSLayoutConstraint =
            !keyboard.isHidden ? webAboveKeyboard : mode == "video" ? webToBottom : webAboveBar
        for other in [webAboveBar, webAboveKeyboard, webToBottom] where other !== bottom {
            other?.isActive = false
        }
        bottom.isActive = true
    }

    @discardableResult
    private func addBarKey(
        _ name: String, _ symbol: String, _ act: @escaping (CarScreenViewController) -> Void
    ) -> CarKey {
        let key = CarKey(name: name, symbol: symbol)
        key.addAction(UIAction { [weak self] _ in
            guard let self = self else { return }
            CarLog.add("Nút \(name)")
            act(self)
            self.showBar()
        }, for: .touchUpInside)
        bar.addArrangedSubview(key)
        return key
    }

    // MARK: Keyboard

    private func buildKeyboard() {
        keyboard.isHidden = true
        keyboard.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(keyboard)
        keyboard.onInsert = { [weak self] text in self?.run("insert", text) }
        keyboard.onBackspace = { [weak self] in self?.run("backspace") }
        keyboard.onSubmit = { [weak self] in
            self?.run("submit")
            self?.hideKeyboard()
        }
        keyboard.onHide = { [weak self] in
            self?.run("blur")
            self?.hideKeyboard()
        }
    }

    private func showKeyboard(for kind: CarKeyboardView.Kind) {
        if !keyboard.isHidden, keyboard.kind == kind { return }
        CarLog.add("Mở bàn phím (\(kind.rawValue))")
        keyboard.reset(for: kind)
        setKeyboard(shown: true)
    }

    private func hideKeyboard() {
        guard !keyboard.isHidden else { return }
        CarLog.add("Đóng bàn phím")
        keyboard.stopRepeat()
        setKeyboard(shown: false)
    }

    private func setKeyboard(shown: Bool) {
        keyboard.isHidden = !shown
        showBar()
        layoutWeb()
    }

    // MARK: Page script (Web/car.js)

    private func pageScript() -> String? {
        guard let url = Bundle.main.url(forResource: "car", withExtension: "js"),
            let source = try? String(contentsOf: url, encoding: .utf8)
        else {
            CarLog.add("Thiếu car.js trong app")
            return nil
        }
        return source
    }

    private func makeUserContent(_ script: String?) -> WKUserContentController {
        let content = WKUserContentController()
        content.add(PageMessages(self), name: "tabno")
        if let script = script {
            let source = (picture == nil ? "" : "window.__tabnoSharp = true;\n") + script
            content.addUserScript(
                WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        return content
    }

    // MARK: Sharper picture (trial, see CarPicture)

    private var isPictured: Bool { picture?.video.isEmpty == false }

    /// Where the video plays.
    private var videoView: WKWebView {
        if isPictured, let picture = picture { return picture.webView }
        return webView
    }

    private func addPicture() {
        guard let picture = picture else { return }
        picture.onChange = { [weak self] in self?.pictureChanged() }
        picture.onTouch = { [weak self] in self?.showBar() }
        picture.onPage = { [weak self] function in self?.run(function) }
        webArea.addSubview(picture.webView)
        placePicture()
    }

    /// Transparent, not hidden or gone: under the list of what to play next the sound goes on.
    private func placePicture() {
        let isSeen = isPictured && mode == "video"
        picture?.webView.alpha = isSeen ? 1 : 0
        picture?.webView.isUserInteractionEnabled = isSeen
    }

    private func pictureChanged() {
        placePicture()
        guard isPictured, let picture = picture else { return }
        showCaptions(picture.captions)
        guard picture.isPlaying != isPlaying else { return }
        isPlaying = picture.isPlaying
        showBar()
    }

    private func showCaptions(_ captions: String) {
        captionsKey.isSelected = captions == "on"
        captionsKey.isDimmed = captions.isEmpty
    }

    fileprivate func received(_ body: [String: Any]) {
        switch body["type"] as? String {
        case "keyboard":
            if body["open"] as? Bool == true {
                showKeyboard(for: CarKeyboardView.Kind(rawValue: body["kind"] as? String ?? "") ?? .text)
            } else {
                hideKeyboard()
            }
        case "state":
            let path = body["path"] as? String ?? ""
            let newMode = body["mode"] as? String ?? ""
            if let picture = picture {
                let video = body["video"] as? String ?? ""
                if video.isEmpty { picture.stop() } else { picture.show(video, from: body["at"] as? Int ?? 0) }
            }
            let nowPlaying = isPictured ? picture?.isPlaying == true : body["playing"] as? Bool == true
            let barMatters = newMode != mode || nowPlaying != isPlaying
            if newMode != mode { CarLog.add("Trang: \(newMode.isEmpty ? "duyệt" : newMode)") }
            mode = newMode
            isPlaying = nowPlaying
            isSignedIn = body["signedIn"] as? Bool == true
            hasQualities = body["qualities"] as? Bool == true
            showCaptions((isPictured ? picture?.captions : body["captions"] as? String) ?? "")
            listKey.isSelected = mode == "list"
            placePicture()
            updateBar()
            if barMatters {
                layoutWeb()
                showBar()
            }
            homeKey.isSelected = path == "/"
            subsKey.isSelected = path.hasPrefix("/feed/subscriptions")
            youKey.isSelected = path.hasPrefix("/feed/you") || path.hasPrefix("/feed/library")
        case "touch":
            showBar()
        case "log":
            CarLog.add(body["text"] as? String ?? "")
        default:
            break
        }
    }

    /// Not callAsyncJavaScript: its Swift version needs libswiftWebKit, which the iOS 18.5
    /// simulator lacks, and the app then does not start at all.
    private func run(_ function: String, _ text: String? = nil, in target: WKWebView? = nil) {
        var argument = ""
        if let text = text {
            guard let json = try? JSONEncoder().encode(text) else { return }
            argument = String(decoding: json, as: UTF8.self)
        }
        (target ?? webView).evaluateJavaScript("void (window.__tabno && window.__tabno.\(function)(\(argument)))") {
            _, error in
            // Never the text: it can be a password.
            if let error = error { CarLog.add("JS \(function) lỗi: \(error.localizedDescription)") }
        }
    }

    /// What the page's video is doing, for CarHealth; nil without a video. The frame counters are
    /// left out where WebKit has none.
    func videoStats(_ done: @escaping ([String: Any]?) -> Void) {
        let script = """
            (function () {
            var v = document.querySelector('#movie_player video') || document.querySelector('video');
            if (!v) return null;
            var q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
            var stats = {
                source: v.currentSrc, position: v.currentTime, paused: v.paused,
                width: v.videoWidth, height: v.videoHeight
            };
            var frames = q ? q.totalVideoFrames : v.webkitDecodedFrameCount;
            var dropped = q ? q.droppedVideoFrames : v.webkitDroppedFrameCount;
            if (typeof frames === 'number') stats.frames = frames;
            if (typeof dropped === 'number') stats.dropped = dropped;
            return stats;
            })()
            """
        videoView.evaluateJavaScript(script) { result, _ in done(result as? [String: Any]) }
    }

    /// For the buttons that work through YouTube's page. Elsewhere (Google sign-in, a page that
    /// never loaded) they lead back to YouTube.
    private func runOnYouTube(_ function: String) {
        let host = webView.url?.host ?? ""
        if host == "youtube.com" || host.hasSuffix(".youtube.com") {
            run(function)
        } else {
            load(CarHub.home)
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        // Laid out at 1/scale and scaled down as a whole. Not WKWebView.pageZoom: YouTube then
        // fills only that share of the width.
        let scale = Self.pageScale(for: view.safeAreaLayoutGuide.layoutFrame.size)
        let area = webArea.bounds
        let views: [WKWebView?] = [webView, picture?.webView]
        for web in views.compactMap({ $0 }) {
            web.transform = CGAffineTransform(scaleX: scale, y: scale)
            web.bounds = CGRect(x: 0, y: 0, width: area.width / scale, height: area.height / scale)
            web.center = CGPoint(x: area.midX, y: area.midY)
        }
    }

    /// Smaller pages in low or narrow windows. YouTube wants 320 x 300 CSS px, and from 600 across
    /// puts two videos side by side. Never under 0.8: titles would be too small to read in a car.
    /// By the whole window, so the page does not change size when the keyboard opens.
    private static func pageScale(for window: CGSize) -> CGFloat {
        guard window.width > 0, window.height > 0 else { return 1 }
        var scale = min(1, window.width / 320, window.height / 300)
        if window.width >= 540 { scale = min(scale, window.width / 620) }
        return max(0.8, scale)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        let size = view.bounds.size, safe = view.safeAreaInsets
        CarLog.add(
            "Màn xe đã hiện: \(Int(size.width))x\(Int(size.height)) @\(Int(view.traitCollection.displayScale))x, "
                + "lề trên \(Int(safe.top)) trái \(Int(safe.left)) dưới \(Int(safe.bottom)) phải \(Int(safe.right))")
    }

    // MARK: Commands

    func load(_ url: URL) {
        loadViewIfNeeded()
        loadedURL = url
        webView.load(URLRequest(url: url))
    }

    func reload() {
        picture?.stop() // the page asks for it again
        if webView.url == nil, let url = loadedURL {
            webView.load(URLRequest(url: url))
        } else {
            webView.reload()
        }
    }

    func goBack() {
        if mode == "list" {
            run("list") // back to the picture
            return
        }
        if webView.canGoBack { webView.goBack() } else { load(CarHub.home) }
    }

    func stop() {
        webView.stopLoading()
        picture?.stop()
    }

    // MARK: Web view events

    // The input the keyboard was open for is gone with its page.
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        hideKeyboard()
    }

    /// The bar must not stay away over a page that no longer speaks to us.
    private func leaveVideo() {
        picture?.stop()
        placePicture()
        guard mode != "" else { return }
        mode = ""
        isPlaying = false
        updateBar()
        layoutWeb()
        showBar()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        CarLog.add("Web tải xong: \(webView.url?.host ?? "?")")
        if opensKeyboardWhenLoaded {
            opensKeyboardWhenLoaded = false
            run("search")
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        CarLog.add("Web lỗi: \(error.localizedDescription)")
    }

    func webView(
        _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        CarLog.add("Web không mở được: \(error.localizedDescription)")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        CarLog.add("Tiến trình web bị iOS tắt, tải lại")
        CarHealth.shared.webKills += 1
        hideKeyboard()
        leaveVideo()
        webView.reload()
    }

    // Links that ask for a new window open in place; the car has only one.
    func webView(
        _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        webView.load(navigationAction.request)
        return nil
    }
}

/// Passes the page's messages on. The web view keeps its handler alive, so this holds the screen
/// weakly.
private final class PageMessages: NSObject, WKScriptMessageHandler {
    private weak var screen: CarScreenViewController?

    init(_ screen: CarScreenViewController) { self.screen = screen }

    func userContentController(
        _ controller: WKUserContentController, didReceive message: WKScriptMessage
    ) {
        guard let body = message.body as? [String: Any] else { return }
        screen?.received(body)
    }
}
