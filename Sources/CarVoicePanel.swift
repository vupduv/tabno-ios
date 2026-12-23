import UIKit

/// Over the car screen while VoiceSearch listens: what was heard, large. A tap cancels.
final class CarVoicePanel: UIControl {
    /// The disc tells them apart at a glance: red only while it is time to speak.
    enum Phase {
        case opening, listening, heard, searching, failed
    }

    private let disc = UIView()
    private let icon = UIImageView()
    private let words = UILabel()
    private let hint = UILabel()
    private let stack = UIStackView()
    private var discSize: NSLayoutConstraint!
    private var shown = Phase.opening
    private var isLow = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = CarLook.page
        isHidden = true
        isAccessibilityElement = true
        accessibilityLabel = "Huỷ tìm bằng giọng nói"
        icon.contentMode = .center
        icon.translatesAutoresizingMaskIntoConstraints = false
        disc.addSubview(icon)
        words.textAlignment = .center
        words.numberOfLines = 3
        words.adjustsFontSizeToFitWidth = true
        words.minimumScaleFactor = 0.6
        hint.font = .systemFont(ofSize: 16)
        hint.textColor = CarLook.secondaryText
        for part in [disc, words, hint] { stack.addArrangedSubview(part) }
        stack.axis = .vertical
        stack.alignment = .center
        stack.isUserInteractionEnabled = false
        stack.translatesAutoresizingMaskIntoConstraints = false
        addSubview(stack)
        discSize = disc.heightAnchor.constraint(equalToConstant: 0)
        NSLayoutConstraint.activate([
            discSize,
            disc.widthAnchor.constraint(equalTo: disc.heightAnchor),
            icon.centerXAnchor.constraint(equalTo: disc.centerXAnchor),
            icon.centerYAnchor.constraint(equalTo: disc.centerYAnchor),
            stack.centerYAnchor.constraint(equalTo: centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 2 * CarLook.margin),
            stack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -2 * CarLook.margin),
        ])
        resize()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        if isLow != (bounds.height < 260) {
            isLow.toggle()
            resize()
        }
        super.layoutSubviews()
    }

    /// Three lines of words must fit in the lowest windows too, about 195 pt.
    private func resize() {
        let side: CGFloat = isLow ? 48 : 80
        discSize.constant = side
        disc.layer.cornerRadius = side / 2
        icon.preferredSymbolConfiguration = UIImage.SymbolConfiguration(
            pointSize: isLow ? 24 : 38, weight: .medium)
        words.font = .systemFont(ofSize: isLow ? 24 : 28, weight: .semibold)
        stack.spacing = isLow ? CarLook.gap : 2 * CarLook.gap
    }

    /// Without a text the words already there stay, if they are the driver's.
    func show(_ text: String?, _ phase: Phase) {
        if let text = text { words.text = text } else if shown != .heard { words.text = nil }
        shown = phase
        isHidden = false
        disc.backgroundColor = phase == .listening || phase == .heard ? CarLook.accent : CarLook.surface
        words.textColor = phase == .opening ? CarLook.secondaryText : CarLook.text
        icon.tintColor = CarLook.text
        switch phase {
        case .opening: icon.image = UIImage(systemName: "mic")
        case .listening, .heard: icon.image = UIImage(systemName: "mic.fill")
        case .searching: icon.image = UIImage(systemName: "magnifyingglass")
        case .failed: icon.image = UIImage(systemName: "mic.slash")
        }
        switch phase {
        case .opening, .listening, .heard: hint.text = "Chạm để huỷ"
        case .searching: hint.text = "Đang tìm…"
        case .failed: hint.text = "Chạm để đóng"
        }
    }
}
