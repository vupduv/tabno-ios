import UIKit

/// Links the phone screen to the car screen. One web view, shown on the car.
@MainActor
final class CarHub {
    static let shared = CarHub()

    static let home = URL(string: "https://m.youtube.com")!

    private(set) var url = CarHub.home
    private(set) weak var screen: CarScreenViewController?

    func attach(_ screen: CarScreenViewController) {
        self.screen = screen
        screen.load(url)
        CarHealth.shared.start(screen)
    }

    func detach() {
        CarHealth.shared.stop()
        screen?.stop()
        screen = nil
    }

    /// Open an address typed on the phone. Returns false if it is not a usable URL.
    @discardableResult
    func open(_ text: String) -> Bool {
        var text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.isEmpty { return false }
        if !text.contains("://") { text = "https://" + text }
        guard let url = URL(string: text), url.host != nil else {
            CarLog.add("Địa chỉ không hợp lệ: \(text)")
            return false
        }
        self.url = url
        screen?.load(url)
        return true
    }

    func goHome() {
        url = CarHub.home
        screen?.load(url)
    }

    func goBack() { screen?.goBack() }
    func reload() { screen?.reload() }
}
