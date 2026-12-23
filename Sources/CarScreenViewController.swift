import UIKit
import WebKit

/// What the car shows. Both variants use it; only the way the window is obtained differs.
final class CarScreenViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let pattern = PatternView()
    private let toggleButton = UIButton(type: .system)
    private var webView: WKWebView?
    private var loadedURL: URL?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        fill(pattern)

        // Pressing this on the car screen only works if the car sends real touches.
        toggleButton.setTitle("Hình thử / Web", for: .normal)
        toggleButton.setTitleColor(.white, for: .normal)
        toggleButton.backgroundColor = UIColor(white: 0.15, alpha: 0.85)
        toggleButton.layer.cornerRadius = 8
        toggleButton.addTarget(self, action: #selector(togglePressed), for: .touchUpInside)
        toggleButton.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(toggleButton)
        NSLayoutConstraint.activate([
            toggleButton.leadingAnchor.constraint(
                equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 8),
            toggleButton.bottomAnchor.constraint(
                equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -8),
            toggleButton.widthAnchor.constraint(equalToConstant: 150),
            toggleButton.heightAnchor.constraint(equalToConstant: 44),
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        CarLog.add("Màn xe đã hiện: \(Int(view.bounds.width))x\(Int(view.bounds.height)), lề \(view.safeAreaInsets)")
    }

    func show(_ content: CarContent, url: URL) {
        loadViewIfNeeded()
        switch content {
        case .pattern:
            webView?.isHidden = true
            pattern.isHidden = false
            pattern.start()
        case .web:
            pattern.stop()
            pattern.isHidden = true
            let webView = makeWebViewIfNeeded()
            webView.isHidden = false
            if loadedURL != url {
                loadedURL = url
                webView.load(URLRequest(url: url))
            }
        }
    }

    func stop() {
        pattern.stop()
        webView?.stopLoading()
        webView?.removeFromSuperview()
        webView = nil
        loadedURL = nil
    }

    func scrollWeb(by delta: CGFloat) {
        guard let scroll = webView?.scrollView else { return }
        let bottom = max(0, scroll.contentSize.height - scroll.bounds.height)
        scroll.contentOffset.y = min(max(0, scroll.contentOffset.y + delta), bottom)
    }

    @objc private func togglePressed() {
        CarLog.add("Bấm được nút trên màn xe")
        CarHub.shared.toggle()
    }

    private func makeWebViewIfNeeded() -> WKWebView {
        if let webView { return webView }
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .black
        self.webView = webView
        fill(webView)
        view.bringSubviewToFront(toggleButton)
        return webView
    }

    private func fill(_ child: UIView) {
        child.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(child)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            child.topAnchor.constraint(equalTo: area.topAnchor),
            child.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            child.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            child.trailingAnchor.constraint(equalTo: area.trailingAnchor),
        ])
    }

    // MARK: Web view events

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        CarLog.add("Web tải xong: \(webView.url?.host ?? "?")")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        CarLog.add("Web lỗi: \(error.localizedDescription)")
    }

    func webView(
        _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        loadedURL = nil
        CarLog.add("Web không mở được: \(error.localizedDescription)")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        CarLog.add("Tiến trình web bị iOS tắt, tải lại")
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
