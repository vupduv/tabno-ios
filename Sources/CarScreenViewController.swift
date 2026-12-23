import UIKit
import WebKit

/// What the car shows: a full-screen web view plus a small bar of touch buttons.
final class CarScreenViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    private let bar = UIStackView()
    private var loadedURL: URL?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.allowsBackForwardNavigationGestures = true
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)

        buildBar()

        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: area.topAnchor),
            webView.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: bar.topAnchor),
            bar.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            bar.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            bar.heightAnchor.constraint(equalToConstant: 48),
        ])
    }

    private func buildBar() {
        bar.axis = .horizontal
        bar.distribution = .fillEqually
        bar.alignment = .fill
        bar.backgroundColor = UIColor(white: 0.08, alpha: 0.95)
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)
        bar.addArrangedSubview(makeButton("chevron.backward", #selector(backTapped)))
        bar.addArrangedSubview(makeButton("house", #selector(homeTapped)))
        bar.addArrangedSubview(makeButton("arrow.clockwise", #selector(reloadTapped)))
    }

    private func makeButton(_ symbol: String, _ action: Selector) -> UIButton {
        let button = UIButton(type: .system)
        button.setImage(UIImage(systemName: symbol), for: .normal)
        button.tintColor = .white
        button.addTarget(self, action: action, for: .touchUpInside)
        return button
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        CarLog.add("Màn xe đã hiện: \(Int(view.bounds.width))x\(Int(view.bounds.height))")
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
        if webView.canGoBack { webView.goBack() } else { CarHub.shared.goHome() }
    }

    func stop() {
        webView.stopLoading()
    }

    @objc private func backTapped() { CarLog.add("Nút Back"); goBack() }
    @objc private func homeTapped() { CarLog.add("Nút Home"); CarHub.shared.goHome() }
    @objc private func reloadTapped() { CarLog.add("Nút Tải lại"); reload() }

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
