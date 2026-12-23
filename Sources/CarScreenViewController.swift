import UIKit
import WebKit

/// What the car shows: a web view, and under it either a bar of buttons or the keyboard.
/// The bar takes the place of YouTube's own tabs, which Web/car.js hides.
/// While a video is watched the picture has the whole window: the bar lies over its lower edge, with
/// what a driver changes on a video, and goes away by itself.
final class CarScreenViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, UIGestureRecognizerDelegate {
    private var webView: WKWebView!
    /// The web view's place on the screen; the web view itself can be laid out larger and scaled.
    private let webArea = UIView()
    private let bar = UIStackView()
    private let keyboard = CarKeyboardView()
    private let voice = VoiceSearch()
    private let voicePanel = CarVoicePanel()
    /// Changes with every search and every closing, so that a late closing misses the next search.
    private var voiceTurn = 0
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
        configuration.userContentController = makeUserContent()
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
        // Not left to the page alone: it may hang while the bar is away.
        let touch = UITapGestureRecognizer(target: self, action: #selector(webTouched))
        touch.cancelsTouchesInView = false
        touch.delegate = self
        webArea.addGestureRecognizer(touch)
        view.addSubview(webArea)

        buildBar()
        buildKeyboard()
        voicePanel.translatesAutoresizingMaskIntoConstraints = false
        voicePanel.addAction(UIAction { [weak self] _ in self?.closeVoice(resume: true) }, for: .touchUpInside)
        view.addSubview(voicePanel)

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
            voicePanel.topAnchor.constraint(equalTo: view.topAnchor),
            voicePanel.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            voicePanel.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            voicePanel.bottomAnchor.constraint(equalTo: view.bottomAnchor),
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
        addBarKey("Tìm bằng giọng nói", "mic.fill") { $0.startVoice() }
        let search = addBarKey("Tìm kiếm", "magnifyingglass") { $0.runOnYouTube("search") }
        subsKey = addBarKey("Kênh đăng ký", "play.rectangle.on.rectangle") { $0.runOnYouTube("subs") }
        youKey = addBarKey("Bạn", "person.crop.circle") { $0.runOnYouTube("you") }
        let reload = addBarKey("Tải lại", "arrow.clockwise") { $0.reload() }
        browseKeys = [search, subsKey, youKey, reload]

        let fit = addBarKey("Khung hình", "aspectratio") { $0.run("fit") }
        captionsKey = addBarKey("Phụ đề", "captions.bubble") { $0.run("cc") }
        qualityKey = addBarKey("Chất lượng", "slider.horizontal.3") { $0.run("quality") }
        listKey = addBarKey("Tiếp theo", "list.and.film") { $0.run("list") }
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
        setBar(shown: keyboard.isHidden)
        guard mode == "video", isPlaying else { return }
        barTimer = Timer.scheduledTimer(
            timeInterval: Self.barStays, target: self, selector: #selector(hideBar), userInfo: nil, repeats: false)
    }

    @objc private func hideBar() {
        if mode == "video", isPlaying { setBar(shown: false) }
    }

    /// The page moves the captions out of its way.
    private func setBar(shown: Bool) {
        bar.isHidden = !shown
        if mode == "video" { run("bar", String(shown)) }
    }

    @objc private func webTouched() { showBar() }

    func gestureRecognizer(
        _ gestureRecognizer: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
    ) -> Bool { true }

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

    // MARK: Voice

    private func startVoice() {
        guard !voice.isListening else { return }
        voiceTurn += 1
        let turn = voiceTurn
        run("hush") // the microphone would hear the video
        voicePanel.show("Đang mở micro…")
        webView.evaluateJavaScript("!!(window.__tabnoVoice && __tabnoVoice.start())") { [weak self] result, _ in
            guard let self = self, self.voiceTurn == turn else { return }
            self.listen(turn, youTube: result as? Bool == true)
        }
    }

    private func listen(_ turn: Int, youTube: Bool) {
        CarLog.add("Giọng nói: \(youTube ? "YouTube nghe" : "Apple nghe")")
        voice.start(youTube: youTube, onSound: { [weak self] sound in
            self?.webView.evaluateJavaScript("window.__tabnoVoice && __tabnoVoice.feed('\(sound)')")
        }) { [weak self] event in
            guard let self = self else { return }
            switch event {
            case .opening:
                self.voicePanel.show("Đang mở micro…")
            case .listening:
                self.voicePanel.show("Nói tên bài hát, ca sĩ…")
            case .heard(let text):
                self.voicePanel.show(text)
            case .done(let text):
                self.voicePanel.show(text)
                CarLog.add("Tìm bằng giọng nói của Apple (\(text.count) ký tự)")
                self.stopYouTubeVoice()
                // Its way back in the page's history first, or it takes the results away.
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in self?.search(text) }
                self.closeVoice(turn, after: 1, resume: false)
            case .answered:
                CarLog.add("Tìm bằng giọng nói của YouTube")
                self.closeVoice(turn, after: 0.8, resume: false)
            case .failed(let reason):
                self.voicePanel.show(reason, isError: true)
                self.closeVoice(turn, after: 3, resume: true)
            }
        }
    }

    private func closeVoice(_ turn: Int, after delay: TimeInterval, resume: Bool) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self = self, self.voiceTurn == turn else { return }
            self.closeVoice(resume: resume)
        }
    }

    private func closeVoice(resume: Bool) {
        guard !voicePanel.isHidden else { return }
        voiceTurn += 1
        voicePanel.isHidden = true
        voice.cancel()
        if resume {
            stopYouTubeVoice()
            run("unhush")
        }
    }

    private func stopYouTubeVoice() {
        webView.evaluateJavaScript("window.__tabnoVoice && __tabnoVoice.stop()")
    }

    private func search(_ text: String) {
        var address = URLComponents(string: "https://m.youtube.com/results")!
        address.queryItems = [URLQueryItem(name: "search_query", value: text)]
        // queryItems leaves + alone, which YouTube reads as a space.
        address.percentEncodedQuery = address.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        if let url = address.url { webView.load(URLRequest(url: url)) }
    }

    // MARK: Page script (Web/car.js)

    private func makeUserContent() -> WKUserContentController {
        let content = WKUserContentController()
        content.add(PageMessages(self), name: "tabno")
        for name in ["car", "voice"] {
            if let url = Bundle.main.url(forResource: name, withExtension: "js"),
                let source = try? String(contentsOf: url, encoding: .utf8) {
                content.addUserScript(
                    WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            } else {
                CarLog.add("Thiếu \(name).js trong app")
            }
        }
        return content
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
            let nowPlaying = body["playing"] as? Bool == true
            let barMatters = newMode != mode || nowPlaying != isPlaying
            if newMode != mode { CarLog.add("Trang: \(newMode.isEmpty ? "duyệt" : newMode)") }
            mode = newMode
            isPlaying = nowPlaying
            isSignedIn = body["signedIn"] as? Bool == true
            hasQualities = body["qualities"] as? Bool == true
            let captions = body["captions"] as? String ?? ""
            captionsKey.isSelected = captions == "on"
            captionsKey.isDimmed = captions.isEmpty
            listKey.isSelected = mode == "list"
            updateBar()
            if barMatters {
                layoutWeb()
                showBar()
            }
            homeKey.isSelected = path == "/"
            subsKey.isSelected = path.hasPrefix("/feed/subscriptions")
            youKey.isSelected = path.hasPrefix("/feed/you") || path.hasPrefix("/feed/library")
        case "voice":
            switch body["state"] as? String {
            case "heard": voice.youTubeHeard(body["text"] as? String ?? "")
            case "done": voice.youTubeAnswered()
            case "failed", "closed": voice.youTubeFailed()
            default: break
            }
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
    private func run(_ function: String, _ text: String? = nil) {
        var argument = ""
        if let text = text {
            guard let json = try? JSONEncoder().encode(text) else { return }
            argument = String(decoding: json, as: UTF8.self)
        }
        webView.evaluateJavaScript("void (window.__tabno && window.__tabno.\(function)(\(argument)))") {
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
        webView.evaluateJavaScript(script) { result, _ in done(result as? [String: Any]) }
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
        webView.transform = CGAffineTransform(scaleX: scale, y: scale)
        webView.bounds = CGRect(x: 0, y: 0, width: area.width / scale, height: area.height / scale)
        webView.center = CGPoint(x: area.midX, y: area.midY)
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
        if voice.isListening { stopYouTubeVoice() }
        closeVoice(resume: false) // or the microphone stays open with the car gone
        webView.stopLoading()
    }

    // MARK: Web view events

    // The input the keyboard was open for is gone with its page.
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        hideKeyboard()
        leaveVideo() // car.js tells anew, where it runs
    }

    /// The bar must not stay away over a page that no longer speaks to us.
    private func leaveVideo() {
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
