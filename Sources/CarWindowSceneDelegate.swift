import UIKit

/// "Window" variant: a plain UIKit window under the private role UIWindowSceneSessionRoleCarPlay,
/// unlocked by the SBStarkCapable entitlement. Touches should reach the views directly.
final class CarWindowSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(
        _ scene: UIScene, willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let scene = scene as? UIWindowScene else {
            CarLog.add("Scene xe không phải UIWindowScene")
            return
        }
        let screen = CarScreenViewController()
        let window = UIWindow(windowScene: scene)
        window.rootViewController = screen
        window.makeKeyAndVisible()
        self.window = window
        CarHub.shared.attach(screen)
        CarLog.add("Đã có cửa sổ xe (cách cửa sổ)")
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        CarHub.shared.detach()
        window = nil
    }
}
