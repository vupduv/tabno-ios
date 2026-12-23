import UIKit

/// Phone side: a control panel. A search or an address typed here opens on the car, which also
/// has a keyboard of its own (CarKeyboardView).
final class PhoneViewController: UIViewController, UITextFieldDelegate {
    private let field = UITextField()
    private let logView = UITextView()
    private static let rowHeight: CGFloat = 48

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = CarLook.phonePage
        view.tintColor = CarLook.accent

        let title = UILabel()
        title.font = .systemFont(ofSize: 28, weight: .bold)
        title.textColor = CarLook.phoneText
        title.text = "Tabno"

        let note = UILabel()
        note.font = CarLook.secondaryFont
        note.textColor = CarLook.phoneSecondaryText
        note.numberOfLines = 0
        note.text = "Gõ từ khoá để tìm trên YouTube, hoặc dán địa chỉ trang. Chỉ xem video khi xe đã đỗ."

        field.backgroundColor = CarLook.phoneSurface
        field.textColor = CarLook.phoneText
        field.font = .systemFont(ofSize: 17)
        field.layer.cornerRadius = CarLook.radius
        field.leftView = UIView(frame: CGRect(x: 0, y: 0, width: CarLook.margin, height: 0))
        field.leftViewMode = .always
        field.placeholder = "Tìm trên YouTube hoặc nhập địa chỉ"
        field.text = CarHub.shared.url.absoluteString
        field.autocapitalizationType = .none
        field.autocorrectionType = .no
        field.returnKeyType = .go
        field.clearButtonMode = .whileEditing
        field.delegate = self

        let open = makeButton("Mở", #selector(openTapped), isMain: true)
        let entry = UIStackView(arrangedSubviews: [field, open])
        entry.spacing = CarLook.gap

        let buttons = UIStackView(arrangedSubviews: [
            makeButton("Trang chủ", #selector(homeTapped)),
            makeButton("Tải lại", #selector(reloadTapped)),
            makeButton("Gửi log", #selector(shareLog)),
        ])
        buttons.distribution = .fillEqually
        buttons.spacing = CarLook.gap

        logView.isEditable = false
        logView.font = .monospacedSystemFont(ofSize: 13, weight: .regular)
        logView.textColor = CarLook.phoneSecondaryText
        logView.backgroundColor = CarLook.phoneSurface
        logView.layer.cornerRadius = CarLook.radius
        logView.textContainerInset = UIEdgeInsets(
            top: CarLook.margin, left: CarLook.gap, bottom: CarLook.margin, right: CarLook.gap)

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

        let stack = UIStackView(arrangedSubviews: [title, note, entry, buttons, preview, sharp, logView])
        stack.axis = .vertical
        stack.spacing = CarLook.margin
        stack.setCustomSpacing(CarLook.gap, after: buttons)
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: area.topAnchor, constant: CarLook.margin),
            stack.bottomAnchor.constraint(equalTo: area.bottomAnchor, constant: -CarLook.margin),
            stack.leadingAnchor.constraint(equalTo: area.leadingAnchor, constant: CarLook.margin),
            stack.trailingAnchor.constraint(equalTo: area.trailingAnchor, constant: -CarLook.margin),
            entry.heightAnchor.constraint(equalToConstant: Self.rowHeight),
            open.widthAnchor.constraint(equalToConstant: 76),
            buttons.heightAnchor.constraint(equalToConstant: Self.rowHeight),
            preview.heightAnchor.constraint(equalToConstant: Self.rowHeight),
        ])

        NotificationCenter.default.addObserver(
            self, selector: #selector(refreshLog), name: .carLogChanged, object: nil)
        refreshLog()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        // Here and now: once on the road, nobody looks at the phone for these questions.
        VoiceSearch.askPermission()
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        openTapped()
        return true
    }

    private func makeButton(_ title: String, _ action: Selector, isMain: Bool = false) -> UIButton {
        let button = UIButton(type: .system)
        button.setTitle(title, for: .normal)
        button.setTitleColor(isMain ? CarLook.text : CarLook.phoneText, for: .normal)
        button.titleLabel?.font = CarLook.buttonFont
        button.backgroundColor = isMain ? CarLook.accent : CarLook.phoneSurface
        button.layer.cornerRadius = CarLook.radius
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
