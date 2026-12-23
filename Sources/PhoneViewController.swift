import UIKit

/// Phone side: a control panel. A search or an address typed here opens on the car, which also
/// has a keyboard of its own (CarKeyboardView).
final class PhoneViewController: UIViewController, UITextFieldDelegate {
    private let field = UITextField()
    private let logView = UITextView()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground

        let title = UILabel()
        title.font = .preferredFont(forTextStyle: .title2)
        title.text = "Tabno"

        let note = UILabel()
        note.font = .preferredFont(forTextStyle: .footnote)
        note.textColor = .secondaryLabel
        note.numberOfLines = 0
        note.text = "Gõ từ khoá để tìm trên YouTube, hoặc dán địa chỉ trang. Chỉ xem video khi xe đã đỗ."

        field.borderStyle = .roundedRect
        field.placeholder = "Tìm trên YouTube hoặc nhập địa chỉ"
        field.text = CarHub.shared.url.absoluteString
        field.autocapitalizationType = .none
        field.autocorrectionType = .no
        field.returnKeyType = .go
        field.clearButtonMode = .whileEditing
        field.delegate = self

        let buttons = UIStackView(arrangedSubviews: [
            makeButton("Mở", #selector(openTapped)),
            makeButton("Trang chủ", #selector(homeTapped)),
            makeButton("Tải lại", #selector(reloadTapped)),
            makeButton("Gửi log", #selector(shareLog)),
        ])
        buttons.distribution = .fillEqually
        buttons.spacing = 8

        logView.isEditable = false
        logView.font = .monospacedSystemFont(ofSize: 11, weight: .regular)
        logView.backgroundColor = .secondarySystemBackground

        let preview = makeButton("Xem thử các cỡ màn xe", #selector(previewTapped))

        let sharpLabel = UILabel()
        sharpLabel.font = .preferredFont(forTextStyle: .footnote)
        sharpLabel.numberOfLines = 0
        sharpLabel.text = "Thử hình nét hơn 360p (có hiệu lực từ lần mở màn xe sau)"
        let sharpSwitch = UISwitch()
        sharpSwitch.isOn = CarPicture.isOn
        sharpSwitch.addTarget(self, action: #selector(sharpChanged), for: .valueChanged)
        let sharp = UIStackView(arrangedSubviews: [sharpLabel, sharpSwitch])
        sharp.alignment = .center
        sharp.spacing = 12

        let stack = UIStackView(arrangedSubviews: [title, note, field, buttons, preview, sharp, logView])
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
            preview.heightAnchor.constraint(equalToConstant: 44),
        ])

        NotificationCenter.default.addObserver(
            self, selector: #selector(refreshLog), name: .carLogChanged, object: nil)
        refreshLog()
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        openTapped()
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

    @objc private func openTapped() {
        view.endEditing(true)
        let text = (field.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        // A plain phrase (no dot, no scheme) becomes a YouTube search.
        if !text.contains("."), !text.contains("://") {
            let query = text.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? text
            CarHub.shared.open("https://m.youtube.com/results?search_query=\(query)")
        } else {
            CarHub.shared.open(text)
        }
    }

    @objc private func homeTapped() {
        CarHub.shared.goHome()
        field.text = CarHub.shared.url.absoluteString
    }

    @objc private func previewTapped() {
        let preview = CarPreviewViewController()
        preview.modalPresentationStyle = .fullScreen
        present(preview, animated: true)
    }

    @objc private func sharpChanged(_ sender: UISwitch) {
        UserDefaults.standard.set(sender.isOn, forKey: CarPicture.key)
        CarLog.add("Thử hình nét: \(sender.isOn ? "bật" : "tắt")")
    }

    @objc private func reloadTapped() { CarHub.shared.reload() }

    @objc private func shareLog(_ sender: UIButton) {
        var text = CarLog.lines.joined(separator: "\n")
        if let previous = CarLog.previous {
            text = "--- Nhật ký trước đó ---\n\(previous)\n--- Nhật ký lần này ---\n\(text)"
        }
        let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = sender
        present(sheet, animated: true)
    }

    @objc private func refreshLog() {
        logView.text = CarLog.lines.suffix(300).joined(separator: "\n") // all of it goes to Gửi log
        logView.scrollRangeToVisible(NSRange(location: (logView.text as NSString).length, length: 0))
    }
}
