import UIKit

/// In the page's place while there is none: loading, or why it did not load and a button to try
/// again.
final class CarStatusPanel: UIView {
    var onRetry: () -> Void = {}

    private(set) var isFailure = false
    private let title = UILabel()
    private let detail = UILabel()
    private let retry = CarKey(name: "Thử lại", title: "Thử lại", fill: CarLook.accent, inset: 0)
    private var slowTimer: Timer?
    /// With a weak signal iOS itself gives up only after a minute.
    private static let slowAfter: TimeInterval = 12

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = CarLook.page
        isHidden = true
        title.font = .systemFont(ofSize: 20, weight: .semibold)
        detail.font = .systemFont(ofSize: 16)
        detail.textColor = CarLook.secondaryText
        for label in [title, detail] {
            label.textAlignment = .center
            label.numberOfLines = 2
        }
        retry.addAction(UIAction { [weak self] _ in self?.onRetry() }, for: .touchUpInside)
        let stack = UIStackView(arrangedSubviews: [title, detail, retry])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = CarLook.gap
        stack.setCustomSpacing(2 * CarLook.gap, after: detail)
        stack.translatesAutoresizingMaskIntoConstraints = false
        addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 2 * CarLook.margin),
            stack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -2 * CarLook.margin),
            retry.widthAnchor.constraint(equalToConstant: 160),
            retry.heightAnchor.constraint(equalToConstant: 52),
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func showLoading() {
        show("Đang tải…", nil, retries: false)
        title.textColor = CarLook.secondaryText
        slowTimer = Timer.scheduledTimer(
            timeInterval: Self.slowAfter, target: self, selector: #selector(slow), userInfo: nil, repeats: false)
    }

    func showFailure(_ error: NSError) {
        switch (error.domain, error.code) {
        case (NSURLErrorDomain, NSURLErrorNotConnectedToInternet), (NSURLErrorDomain, NSURLErrorDataNotAllowed),
            (NSURLErrorDomain, NSURLErrorInternationalRoamingOff):
            show("Không có mạng", "Kiểm tra mạng trên điện thoại", retries: true)
        case (NSURLErrorDomain, NSURLErrorTimedOut), (NSURLErrorDomain, NSURLErrorNetworkConnectionLost):
            show("Mạng yếu, chưa mở được trang", nil, retries: true)
        default:
            show("Không mở được trang", nil, retries: true)
        }
        isFailure = true
    }

    func hide() {
        slowTimer?.invalidate()
        slowTimer = nil
        isFailure = false
        isHidden = true
    }

    @objc private func slow() {
        show("Mạng yếu, vẫn đang tải…", nil, retries: true)
    }

    private func show(_ text: String, _ more: String?, retries: Bool) {
        hide()
        title.text = text
        title.textColor = CarLook.text
        detail.text = more
        detail.isHidden = more == nil
        retry.isHidden = !retries
        isHidden = false
    }
}
