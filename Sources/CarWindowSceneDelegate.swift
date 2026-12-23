import AVFoundation
import UIKit

/// The car window, under the private role UIWindowSceneSessionRoleCarPlay (unlocked by
/// SBStarkCapable). Touches reach the views directly.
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
        window.backgroundColor = CarLook.page
        window.rootViewController = screen
        window.makeKeyAndVisible()
        self.window = window
        CarHub.shared.attach(screen)
        AudioKeepAlive.activate()
        CarLog.add("Đã có cửa sổ xe")
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        CarHub.shared.detach()
        window = nil
    }

    // Keep the audio session alive across phone lock so playback is not torn down.
    func sceneDidBecomeActive(_ scene: UIScene) {
        AudioKeepAlive.activate()
    }

    func sceneWillResignActive(_ scene: UIScene) {
        CarLog.add("Màn xe tạm nghỉ (có thể do khoá máy)")
    }
}
