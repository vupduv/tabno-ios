import AVFoundation
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        let variant = Bundle.main.object(forInfoDictionaryKey: "TabnoVariant") as? String ?? "?"
        CarLog.add("Mở app, bản: \(variant), iOS \(UIDevice.current.systemVersion)")
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
        } catch {
            CarLog.add("Lỗi audio session: \(error.localizedDescription)")
        }
        // Records every scene iOS hands us, including ones we did not expect.
        NotificationCenter.default.addObserver(
            self, selector: #selector(sceneWillConnect(_:)),
            name: UIScene.willConnectNotification, object: nil)
        NotificationCenter.default.addObserver(
            self, selector: #selector(sceneDidDisconnect(_:)),
            name: UIScene.didDisconnectNotification, object: nil)
        return true
    }

    @objc private func sceneWillConnect(_ note: Notification) {
        guard let scene = note.object as? UIScene else { return }
        CarLog.add("Scene nối: \(scene.session.role.rawValue) (\(type(of: scene)))")
    }

    @objc private func sceneDidDisconnect(_ note: Notification) {
        guard let scene = note.object as? UIScene else { return }
        CarLog.add("Scene ngắt: \(scene.session.role.rawValue)")
    }
}
