import UIKit

/// The car screen on the phone, laid out in the window another car would give and scaled down to
/// fit. For checking the layout only: what CarPlay itself does to a window does not show here.
final class CarPreviewViewController: UIViewController {
    struct Size {
        let name: String
        let width: CGFloat
        let height: CGFloat

        /// Windows left for the app, in points: see docs/carplay-sizes.md. Only the first is
        /// measured, the others are Apple's screen sizes less the CarPlay dock.
        static let all = [
            Size(name: "EK95", width: 380, height: 344),
            Size(name: "Nhỏ nhất", width: 329, height: 228),
            Size(name: "Phổ biến 800x480", width: 355, height: 240),
            Size(name: "Phổ biến, dock dưới", width: 355, height: 195),
            Size(name: "Rộng 1920x720", width: 595, height: 240),
            Size(name: "1280x720", width: 595, height: 360),
            Size(name: "Dọc 900x1200", width: 255, height: 400),
        ]

        /// "380x344", as the launch argument -carPreview gives it.
        init?(_ text: String) {
            let sides = text.split(separator: "x").compactMap { Double($0) }
            guard sides.count == 2, sides.allSatisfy({ $0 >= 100 && $0 <= 2000 }) else { return nil }
            self.init(name: "Tuỳ chọn", width: CGFloat(sides[0]), height: CGFloat(sides[1]))
        }

        init(name: String, width: CGFloat, height: CGFloat) {
            self.name = name
            self.width = width
            self.height = height
        }

        var title: String { "\(name): \(Int(width))x\(Int(height))" }
    }

    private var size: Size
    private let opensKeyboard: Bool
    private let video: String?
    private let screen = CarScreenViewController()
    private let sizeButton = UIButton(type: .system)
    private let close = UIButton(type: .close)
    private let stage = UIView()

    init(size: Size = Size.all[0], opensKeyboard: Bool = false, video: String? = nil) {
        self.size = size
        self.opensKeyboard = opensKeyboard
        self.video = video
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// The preview asked for by launch arguments: -carPreview 380x344 -carKeyboard YES,
    /// or with -carVideo and a video's id, its bar shown for good
    static func fromLaunchArguments() -> CarPreviewViewController? {
        let defaults = UserDefaults.standard
        guard let size = defaults.string(forKey: "carPreview").flatMap({ Size($0) }) else { return nil }
        return CarPreviewViewController(
            size: size, opensKeyboard: defaults.bool(forKey: "carKeyboard"),
            video: defaults.string(forKey: "carVideo"))
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = CarLook.phonePage
        view.tintColor = CarLook.phoneText

        sizeButton.showsMenuAsPrimaryAction = true
        sizeButton.titleLabel?.font = CarLook.buttonFont
        sizeButton.titleLabel?.adjustsFontSizeToFitWidth = true
        close.addAction(UIAction { [weak self] _ in self?.dismiss(animated: true) }, for: .touchUpInside)
        let top = UIStackView(arrangedSubviews: [sizeButton, close])
        top.spacing = CarLook.margin

        for part in [top, stage] {
            part.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(part)
        }
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            top.topAnchor.constraint(equalTo: area.topAnchor, constant: CarLook.gap),
            top.leadingAnchor.constraint(equalTo: area.leadingAnchor, constant: CarLook.margin),
            top.trailingAnchor.constraint(equalTo: area.trailingAnchor, constant: -CarLook.margin),
            top.heightAnchor.constraint(equalToConstant: CarLook.touch),
            stage.topAnchor.constraint(equalTo: top.bottomAnchor, constant: CarLook.gap),
            stage.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            stage.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            stage.bottomAnchor.constraint(equalTo: area.bottomAnchor),
        ])

        addChild(screen)
        screen.view.clipsToBounds = true
        screen.view.autoresizingMask = []
        stage.addSubview(screen.view)
        screen.didMove(toParent: self)
        screen.opensKeyboardWhenLoaded = opensKeyboard
        screen.keepsBar = video != nil
        screen.load(video.flatMap { URL(string: "https://m.youtube.com/watch?v=\($0)") } ?? CarHub.home)
        show(size)
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        close.isHidden = presentingViewController == nil // opened by launch arguments
    }

    private func show(_ size: Size) {
        self.size = size
        sizeButton.setTitle(size.title + "  ▾", for: .normal)
        sizeButton.menu = UIMenu(children: Size.all.map { choice in
            UIAction(title: choice.title, state: choice.title == size.title ? .on : .off) {
                [weak self] _ in self?.show(choice)
            }
        })
        view.setNeedsLayout()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard stage.bounds.width > 0, stage.bounds.height > 0 else { return }
        let scale = min(1, stage.bounds.width / size.width, stage.bounds.height / size.height)
        // Bounds and center, not frame: a frame means nothing under a transform.
        screen.view.bounds = CGRect(x: 0, y: 0, width: size.width, height: size.height)
        screen.view.transform = CGAffineTransform(scaleX: scale, y: scale)
        screen.view.center = CGPoint(x: stage.bounds.midX, y: size.height * scale / 2)
    }
}
