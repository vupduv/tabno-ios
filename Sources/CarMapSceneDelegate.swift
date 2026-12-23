import CarPlay
import UIKit

/// "Map" variant: the documented CPWindow that navigation apps draw their map into
/// (com.apple.developer.carplay-maps). CarPlay sends no taps here, only buttons and pans.
final class CarMapSceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate, CPMapTemplateDelegate {
    private var interfaceController: CPInterfaceController?
    private var carWindow: CPWindow?
    private var lastTranslation = CGPoint.zero

    func templateApplicationScene(
        _ templateApplicationScene: CPTemplateApplicationScene,
        didConnect interfaceController: CPInterfaceController, to window: CPWindow
    ) {
        self.interfaceController = interfaceController
        carWindow = window

        let screen = CarScreenViewController()
        window.rootViewController = screen
        CarHub.shared.attach(screen)
        CarLog.add("Đã có cửa sổ xe (cách bản đồ)")

        interfaceController.setRootTemplate(makeTemplate(), animated: false) { success, error in
            CarLog.add("Đặt lớp điều khiển: \(success) \(error?.localizedDescription ?? "")")
        }
    }

    func templateApplicationScene(
        _ templateApplicationScene: CPTemplateApplicationScene,
        didDisconnect interfaceController: CPInterfaceController, from window: CPWindow
    ) {
        CarHub.shared.detach()
        window.rootViewController = nil
        self.interfaceController = nil
        carWindow = nil
    }

    private func makeTemplate() -> CPMapTemplate {
        let template = CPMapTemplate()
        template.mapDelegate = self
        template.automaticallyHidesNavigationBar = true
        template.mapButtons = [
            makeButton("arrow.left.arrow.right") { CarHub.shared.toggle() },
            makeButton("chevron.up") { CarHub.shared.screen?.scrollWeb(by: -300) },
            makeButton("chevron.down") { CarHub.shared.screen?.scrollWeb(by: 300) },
        ]
        return template
    }

    private func makeButton(_ symbol: String, action: @escaping @MainActor () -> Void) -> CPMapButton {
        let button = CPMapButton { _ in
            CarLog.add("Nút trên xe: \(symbol)")
            action()
        }
        button.image = UIImage(systemName: symbol)
        return button
    }

    // MARK: Pans on the map

    func mapTemplateDidBeginPanGesture(_ mapTemplate: CPMapTemplate) {
        lastTranslation = .zero
        CarLog.add("Bắt đầu vuốt trên xe")
    }

    func mapTemplate(
        _ mapTemplate: CPMapTemplate,
        didUpdatePanGestureWithTranslation translation: CGPoint, velocity: CGPoint
    ) {
        CarHub.shared.screen?.scrollWeb(by: lastTranslation.y - translation.y)
        lastTranslation = translation
    }

    func mapTemplate(_ mapTemplate: CPMapTemplate, didEndPanGestureWithVelocity velocity: CGPoint) {
        CarLog.add("Hết vuốt, đi được \(Int(lastTranslation.x)), \(Int(lastTranslation.y))")
        lastTranslation = .zero
    }
}
