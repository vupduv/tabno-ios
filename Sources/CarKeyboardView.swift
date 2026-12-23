import UIKit

/// The keyboard on the car screen. CarPlay shows none for this kind of window, so the app draws
/// its own; what is typed goes to the page's input through Web/car.js.
final class CarKeyboardView: UIView {
    /// What the page's input is for, as car.js names it.
    enum Kind: String {
        case search, text, email, url, number, password
    }

    var onInsert: (String) -> Void = { _ in }
    var onBackspace: () -> Void = {}
    var onSubmit: () -> Void = {}
    var onHide: () -> Void = {}

    private enum Page {
        case letters, symbols, moreSymbols

        /// Three rows of ten, nine and seven keys.
        var rows: [String] {
            switch self {
            case .letters: return ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
            case .symbols: return ["1234567890", "@#&*()'\"/", "-_+=:!?"]
            case .moreSymbols: return ["[]{}%^~`|\\", "<>$€£¥;·°", "₫§©®™÷×"]
            }
        }
    }

    /// A key and its width, in tenths of the keyboard.
    private struct Slot {
        let key: CarKey
        let width: CGFloat
    }

    private static let keyFill = UIColor(white: 0.32, alpha: 1)
    private static let actionFill = UIColor(white: 0.2, alpha: 1)

    private var rows: [[Slot]] = []
    private var letters: [CarKey] = []
    private var shiftKey: CarKey?
    private var page = Page.letters
    private(set) var kind = Kind.search
    private var shifted = false { didSet { showShift() } }
    private var repeatTimer: Timer?

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(white: 0.1, alpha: 1)
        build()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// Back to a fresh keyboard for another input.
    func reset(for kind: Kind) {
        self.kind = kind
        page = kind == .number ? .symbols : .letters
        shifted = false
        build()
    }

    /// Stop a held backspace: the keyboard is going away and may never see the finger lift.
    func stopRepeat() {
        repeatTimer?.invalidate()
        repeatTimer = nil
    }

    // MARK: Keys

    private func build() {
        stopRepeat()
        rows.joined().forEach { $0.key.removeFromSuperview() }
        letters = []
        shiftKey = nil

        let text = page.rows.map { row in row.map { Slot(key: textKey(String($0)), width: 1) } }
        let pages = page == .letters ? pageKey("123", .symbols) : pageKey("ABC", .letters)
        let hide = actionKey("Ẩn bàn phím", "keyboard.chevron.compact.down") { [weak self] in
            self?.onHide()
        }
        rows = [
            text[0],
            text[1],
            [Slot(key: sideKey(), width: 1.5)] + text[2] + [Slot(key: backspaceKey(), width: 1.5)],
            [
                Slot(key: pages, width: 1.5),
                Slot(key: textKey(kind == .email ? "@" : ","), width: 1),
                Slot(key: spaceKey(), width: 4),
                Slot(key: textKey("."), width: 1),
                Slot(key: hide, width: 1),
                Slot(key: submitKey(), width: 1.5),
            ],
        ]
        rows.joined().forEach { addSubview($0.key) }
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let unit = bounds.width / 10
        let height = bounds.height / CGFloat(rows.count)
        for (index, row) in rows.enumerated() {
            var x = (bounds.width - row.reduce(0) { $0 + $1.width } * unit) / 2
            for slot in row {
                slot.key.frame = CGRect(
                    x: x, y: CGFloat(index) * height, width: slot.width * unit, height: height)
                x += slot.width * unit
            }
        }
    }

    /// Types on touch down, so quick taps that slide a little still count.
    private func textKey(_ text: String) -> CarKey {
        let key = CarKey(name: text, title: text, fill: Self.keyFill, inset: 2)
        key.addAction(UIAction { [weak self, weak key] _ in
            guard let self = self, let text = key?.title else { return }
            self.onInsert(text)
            if self.shifted { self.shifted = false }
        }, for: .touchDown)
        if page == .letters, text.first?.isLetter == true { letters.append(key) }
        return key
    }

    private func spaceKey() -> CarKey {
        let key = CarKey(name: "Dấu cách", fill: Self.keyFill, inset: 2)
        key.addAction(UIAction { [weak self] _ in self?.onInsert(" ") }, for: .touchDown)
        return key
    }

    private func backspaceKey() -> CarKey {
        let key = CarKey(name: "Xoá", symbol: "delete.left", fill: Self.actionFill, inset: 2)
        key.addAction(UIAction { [weak self] _ in self?.startRepeat() }, for: .touchDown)
        key.addAction(
            UIAction { [weak self] _ in self?.stopRepeat() },
            for: [.touchUpInside, .touchUpOutside, .touchCancel])
        return key
    }

    private func startRepeat() {
        stopRepeat()
        onBackspace()
        let timer = Timer(
            fireAt: Date(timeIntervalSinceNow: 0.45), interval: 0.08, target: self,
            selector: #selector(repeatBackspace), userInfo: nil, repeats: true)
        RunLoop.main.add(timer, forMode: .common)
        repeatTimer = timer
    }

    @objc private func repeatBackspace() { onBackspace() }

    /// Left of the third row: shift for letters, the other page for symbols.
    private func sideKey() -> CarKey {
        switch page {
        case .letters:
            let key = actionKey("Chữ hoa", "shift") { [weak self] in self?.shifted.toggle() }
            shiftKey = key
            return key
        case .symbols: return pageKey("#+=", .moreSymbols)
        case .moreSymbols: return pageKey("123", .symbols)
        }
    }

    private func pageKey(_ title: String, _ page: Page) -> CarKey {
        let key = CarKey(name: title, title: title, fill: Self.actionFill, inset: 2)
        key.addAction(UIAction { [weak self] _ in
            self?.shifted = false
            self?.page = page
            self?.build()
        }, for: .touchUpInside)
        return key
    }

    private func submitKey() -> CarKey {
        let search = kind == .search
        let key = actionKey(search ? "Tìm" : "Xong", search ? "magnifyingglass" : "return") {
            [weak self] in self?.onSubmit()
        }
        key.fill = .systemRed
        return key
    }

    private func actionKey(_ name: String, _ symbol: String, _ act: @escaping () -> Void) -> CarKey {
        let key = CarKey(name: name, symbol: symbol, fill: Self.actionFill, inset: 2)
        key.addAction(UIAction { _ in act() }, for: .touchUpInside)
        return key
    }

    private func showShift() {
        for key in letters {
            key.title = shifted ? key.title?.uppercased() : key.title?.lowercased()
        }
        shiftKey?.fill = shifted ? .systemGray : Self.actionFill
    }
}
