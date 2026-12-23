import UIKit

/// A flat button for the car screen. Not a UIButton: in a CarPlay window iOS draws those on
/// white plates of its own.
final class CarKey: UIControl {
    private let plate = UIView()
    private let label = UILabel()
    private let icon = UIImageView()
    private let inset: CGFloat

    /// Color of the plate at rest. The whole view takes the touch, the plate is only what shows.
    var fill: UIColor { didSet { recolor() } }

    var title: String? {
        didSet {
            label.text = title
            if title != nil { accessibilityLabel = title }
        }
    }

    init(name: String, title: String? = nil, symbol: String? = nil, fill: UIColor = .clear, inset: CGFloat = 0) {
        self.fill = fill
        self.inset = inset
        self.title = title
        super.init(frame: .zero)
        isAccessibilityElement = true
        accessibilityLabel = name
        accessibilityTraits = .button

        plate.isUserInteractionEnabled = false
        plate.layer.cornerRadius = 6
        label.text = title
        label.textAlignment = .center
        label.textColor = .white
        label.font = .systemFont(ofSize: 20)
        icon.contentMode = .center
        icon.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 19, weight: .regular)
        if let symbol = symbol { icon.image = UIImage(systemName: symbol) }
        for part in [plate, label, icon] { addSubview(part) }
        recolor()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        plate.frame = bounds.insetBy(dx: inset, dy: inset)
        label.frame = bounds
        icon.frame = bounds
    }

    override var isHighlighted: Bool { didSet { recolor() } }
    override var isSelected: Bool { didSet { recolor() } }
    /// Only looks unavailable: a tap still answers, with the reason.
    var isDimmed = false { didSet { icon.alpha = isDimmed ? 0.35 : 1 } }

    private func recolor() {
        plate.backgroundColor = isHighlighted ? UIColor(white: 0.5, alpha: 1) : fill
        icon.tintColor = isSelected ? .systemRed : .white
    }
}
