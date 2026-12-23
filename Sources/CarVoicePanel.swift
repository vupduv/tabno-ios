import UIKit

/// Over the car screen while VoiceSearch listens: what was heard, large. A tap cancels.
final class CarVoicePanel: UIControl {
    private let icon = UIImageView(image: UIImage(systemName: "mic.fill"))
    private let words = UILabel()
    private let hint = UILabel()

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(white: 0.05, alpha: 0.96)
        isHidden = true
        isAccessibilityElement = true
        accessibilityLabel = "Huỷ tìm bằng giọng nói"
        icon.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 40, weight: .medium)
        words.font = .systemFont(ofSize: 26, weight: .semibold)
        words.textColor = .white
        words.textAlignment = .center
        words.numberOfLines = 3
        words.adjustsFontSizeToFitWidth = true
        words.minimumScaleFactor = 0.6
        hint.font = .systemFont(ofSize: 16)
        hint.textColor = UIColor(white: 0.65, alpha: 1)
        let stack = UIStackView(arrangedSubviews: [icon, words, hint])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 14
        stack.isUserInteractionEnabled = false
        stack.translatesAutoresizingMaskIntoConstraints = false
        addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -20),
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func show(_ text: String, isError: Bool = false) {
        isHidden = false
        words.text = text
        icon.tintColor = isError ? .systemGray : .systemRed
        hint.text = isError ? "Chạm để đóng" : "Chạm để huỷ"
    }
}
