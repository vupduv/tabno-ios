import UIKit

/// Test picture: colour bars, a running clock (proves the picture keeps updating) and a mark
/// wherever a touch lands (proves the car sends touches to this window).
final class PatternView: UIView {
    private let info = UILabel()
    private let mark = UIView(frame: CGRect(x: 0, y: 0, width: 36, height: 36))
    private var timer: Timer?

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .black

        let colors: [UIColor] = [.white, .yellow, .cyan, .green, .magenta, .red, .blue]
        let bars = UIStackView(arrangedSubviews: colors.map { color in
            let bar = UIView()
            bar.backgroundColor = color
            return bar
        })
        bars.distribution = .fillEqually
        bars.isUserInteractionEnabled = false
        bars.translatesAutoresizingMaskIntoConstraints = false
        addSubview(bars)

        info.numberOfLines = 0
        info.textAlignment = .center
        info.textColor = .white
        info.font = .monospacedDigitSystemFont(ofSize: 22, weight: .semibold)
        info.translatesAutoresizingMaskIntoConstraints = false
        addSubview(info)

        mark.backgroundColor = .orange
        mark.layer.cornerRadius = 18
        mark.isHidden = true
        mark.isUserInteractionEnabled = false
        addSubview(mark)

        NSLayoutConstraint.activate([
            bars.topAnchor.constraint(equalTo: topAnchor),
            bars.leadingAnchor.constraint(equalTo: leadingAnchor),
            bars.trailingAnchor.constraint(equalTo: trailingAnchor),
            bars.heightAnchor.constraint(equalTo: heightAnchor, multiplier: 0.4),
            info.centerXAnchor.constraint(equalTo: centerXAnchor),
            info.centerYAnchor.constraint(equalTo: centerYAnchor, constant: 60),
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func start() {
        stop()
        tick()
        timer = Timer.scheduledTimer(
            timeInterval: 0.1, target: self, selector: #selector(tick), userInfo: nil, repeats: true)
    }

    func stop() {
        timer?.invalidate()
        timer = nil
    }

    @objc private func tick() {
        let scale = window?.screen.scale ?? 0
        let seconds = Date().timeIntervalSince1970.truncatingRemainder(dividingBy: 1000)
        info.text = String(
            format: "Tabno iOS\n%.0f x %.0f @%.0fx\n%.1f",
            bounds.width, bounds.height, scale, seconds)
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        super.touchesBegan(touches, with: event)
        guard let point = touches.first?.location(in: self) else { return }
        mark.center = point
        mark.isHidden = false
        CarLog.add("CHẠM TRỰC TIẾP tại \(Int(point.x)), \(Int(point.y))")
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        super.touchesMoved(touches, with: event)
        guard let point = touches.first?.location(in: self) else { return }
        mark.center = point
    }
}
