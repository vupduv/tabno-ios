import UIKit

enum CarContent: Int {
    case pattern
    case web
}

/// Links the phone screen to whichever car screen is connected.
@MainActor
final class CarHub {
    static let shared = CarHub()

    private(set) var content: CarContent = .pattern
    private(set) var url = URL(string: "https://m.youtube.com")!
    private(set) weak var screen: CarScreenViewController?

    func attach(_ screen: CarScreenViewController) {
        self.screen = screen
        screen.show(content, url: url)
    }

    func detach() {
        screen?.stop()
        screen = nil
    }

    func show(_ content: CarContent) {
        self.content = content
        CarLog.add(content == .pattern ? "Chọn hình thử" : "Chọn trang web")
        screen?.show(content, url: url)
    }

    func toggle() {
        show(content == .pattern ? .web : .pattern)
    }

    func open(_ url: URL) {
        self.url = url
        show(.web)
    }
}
