import UIKit

/// A flat button for the car screen. Not a UIButton: in a CarPlay window iOS draws those on
/// white plates of its own.
final class CarKey: UIControl {
    private let plate = UIView()
    private let label = UILabel()
    private let icon = UIImageView()
    private let symbol: String?
    private let inset: CGFloat

    /// Color of the plate at rest. The whole view takes the touch, the plate is only what shows.
    var fill: UIColor { didSet { recolor() } }

    var title: String? {
        didSet {
            showTitle()
            if title != nil { accessibilityLabel = title }
        }
    }

    /// symbolSize is in points of type. Symbols of one size differ in how large they look, so the
    /// bar gives each its own.
    init(
        name: String, title: String? = nil, symbol: String? = nil, symbolSize: CGFloat = 20,
        fill: UIColor = .clear, inset: CGFloat = 2
    ) {
        self.fill = fill
        self.inset = inset
        self.title = title
        self.symbol = symbol
        super.init(frame: .zero)
        isAccessibilityElement = true
        accessibilityLabel = name
        accessibilityTraits = .button

        plate.isUserInteractionEnabled = false
        plate.layer.cornerRadius = CarLook.radius
        label.textAlignment = .center
        label.textColor = CarLook.text
        icon.contentMode = .center
        icon.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: symbolSize, weight: .medium)
        for part in [plate, label, icon] { addSubview(part) }
        showTitle()
        showSymbol()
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

    /// Lights up at once and fades, so that a quick tap shows too.
    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            if isHighlighted {
                plate.layer.removeAllAnimations()
                recolor()
            } else {
                UIView.animate(withDuration: CarLook.fade, delay: 0, options: .allowUserInteraction) {
                    self.recolor()
                }
            }
        }
    }

    /// Chosen: the accent color, and the filled symbol where there is one.
    override var isSelected: Bool {
        didSet { if isSelected != oldValue { showSymbol() } }
    }

    /// Only looks unavailable: a tap still answers, with the reason.
    var isDimmed = false { didSet { icon.alpha = isDimmed ? 0.35 : 1 } }

    private func recolor() {
        plate.backgroundColor = isHighlighted ? CarLook.pressed : fill
    }

    private func showTitle() {
        label.text = title
        label.font = (title?.count ?? 0) > 1 ? CarLook.buttonFont : CarLook.keyFont
    }

    private func showSymbol() {
        guard let symbol = symbol else { return }
        let filled = isSelected ? UIImage(systemName: symbol + ".fill") : nil
        icon.image = filled ?? UIImage(systemName: symbol)
        icon.tintColor = isSelected ? CarLook.accent : CarLook.text
    }
}
