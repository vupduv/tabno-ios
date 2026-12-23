import AVFoundation
import UIKit

/// Keeps the audio session in the playback category and active, so iOS does not suspend the
/// app (and tear down the car web view) when the phone screen is locked.
@MainActor
enum AudioKeepAlive {
    /// VoiceSearch has the microphone: the playback category would take it away.
    static var isRecording = false

    static func activate() {
        guard !isRecording else { return }
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .moviePlayback, options: [])
            try session.setActive(true)
        } catch {
            CarLog.add("Lỗi audio session: \(error.localizedDescription)")
        }
    }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        CarLog.add("Mở app, iOS \(UIDevice.current.systemVersion)")
        AudioKeepAlive.activate()
        CarScrollStrip.disable()
        return true
    }
}
