import UIKit

/// Phone side: choose what the car shows, and read the log.
final class PhoneViewController: UIViewController, UITextFieldDelegate {
    private let address = UITextField()
    private let logView = UITextView()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground

        let title = UILabel()
        title.font = .preferredFont(forTextStyle: .title2)
        title.text = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String

        let warning = UILabel()
        warning.font = .preferredFont(forTextStyle: .footnote)
        warning.textColor = .secondaryLabel
        warning.numberOfLines = 0
        warning.text = "Bản thử nghiệm. Chỉ xem video khi xe đã đỗ."

        address.borderStyle = .roundedRect
        address.text = CarHub.shared.url.absoluteString
        address.keyboardType = .URL
        address.autocapitalizationType = .none
        address.autocorrectionType = .no
        address.returnKeyType = .go
        address.delegate = self

        let buttons = UIStackView(arrangedSubviews: [
            makeButton("Hình thử", #selector(showPattern)),
            makeButton("Mở web", #selector(openWeb)),
            makeButton("Gửi log", #selector(shareLog)),
        ])
        buttons.distribution = .fillEqually
        buttons.spacing = 8

        logView.isEditable = false
        logView.font = .monospacedSystemFont(ofSize: 11, weight: .regular)
        logView.backgroundColor = .secondarySystemBackground

        let stack = UIStackView(arrangedSubviews: [title, warning, address, buttons, logView])
        stack.axis = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: area.topAnchor, constant: 12),
            stack.bottomAnchor.constraint(equalTo: area.bottomAnchor, constant: -12),
            stack.leadingAnchor.constraint(equalTo: area.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: area.trailingAnchor, constant: -16),
            buttons.heightAnchor.constraint(equalToConstant: 44),
        ])

        NotificationCenter.default.addObserver(
            self, selector: #selector(refreshLog), name: .carLogChanged, object: nil)
        refreshLog()
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        openWeb()
        return true
    }

    private func makeButton(_ title: String, _ action: Selector) -> UIButton {
        let button = UIButton(type: .system)
        button.setTitle(title, for: .normal)
        button.backgroundColor = .secondarySystemBackground
        button.layer.cornerRadius = 8
        button.addTarget(self, action: action, for: .touchUpInside)
        return button
    }

    @objc private func showPattern() {
        CarHub.shared.show(.pattern)
    }

    @objc private func openWeb() {
        view.endEditing(true)
        var text = (address.text ?? "").trimmingCharacters(in: .whitespaces)
        if !text.contains("://") { text = "https://" + text }
        guard let url = URL(string: text), url.host != nil else {
            CarLog.add("Địa chỉ không hợp lệ")
            return
        }
        CarHub.shared.open(url)
    }

    @objc private func shareLog(_ sender: UIButton) {
        let sheet = UIActivityViewController(
            activityItems: [CarLog.lines.joined(separator: "\n")], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = sender
        present(sheet, animated: true)
    }

    @objc private func refreshLog() {
        logView.text = CarLog.lines.joined(separator: "\n")
        logView.scrollRangeToVisible(NSRange(location: (logView.text as NSString).length, length: 0))
    }
}
