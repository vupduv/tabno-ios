import UIKit

/// The colors and measures of every screen, the same ones as in Web/car.js's style sheet. In the
/// car always dark; the phone has the dark ones too, and light ones for light mode.
enum CarLook {
    /// The page and the bar under it: one piece, no line between them.
    static let page = UIColor(rgb: 0x0f0f0f)
    /// What lies on the page: keys, buttons, fields.
    static let surface = UIColor(rgb: 0x272727)
    static let pressed = UIColor(rgb: 0x3f3f3f)
    static let picture = UIColor.black
    /// The bar over a picture: white symbols stay readable even on snow.
    static let barOverPicture = page.withAlphaComponent(0.85)

    static let text = UIColor.white
    static let secondaryText = UIColor(rgb: 0xaaaaaa)
    /// What is chosen, and the one main button.
    static let accent = UIColor(rgb: 0xff453a)

    static let phonePage = adaptive(light: .white, dark: page)
    static let phoneSurface = adaptive(light: UIColor(rgb: 0xf0f0f0), dark: surface)
    static let phoneText = adaptive(light: page, dark: text)
    static let phoneSecondaryText = adaptive(light: UIColor(rgb: 0x606060), dark: secondaryText)

    static let barHeight: CGFloat = 44
    static let touch: CGFloat = 44
    static let margin: CGFloat = 12
    static let gap: CGFloat = 8
    static let radius: CGFloat = 10
    static let fade: TimeInterval = 0.15

    static let keyFont = UIFont.systemFont(ofSize: 22, weight: .medium)
    static let buttonFont = UIFont.systemFont(ofSize: 17, weight: .semibold)
    static let secondaryFont = UIFont.systemFont(ofSize: 14)

    private static func adaptive(light: UIColor, dark: UIColor) -> UIColor {
        UIColor { $0.userInterfaceStyle == .dark ? dark : light }
    }
}

extension UIColor {
    fileprivate convenience init(rgb: Int) {
        self.init(
            red: CGFloat(rgb >> 16 & 0xff) / 255, green: CGFloat(rgb >> 8 & 0xff) / 255,
            blue: CGFloat(rgb & 0xff) / 255, alpha: 1)
    }
}
