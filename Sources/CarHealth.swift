import UIKit

/// How the phone copes while the car screen is up: a line or two in the log each minute, and at
/// once when iOS reports another heat level. The app plays audio, so this goes on under a locked
/// screen; should iOS suspend the app after all, the next line tells how long the gap was.
@MainActor
final class CarHealth: NSObject {
    static let shared = CarHealth()

    /// Times iOS killed the web process since the app started.
    var webKills = 0

    /// The video's own counters at the last look: only their change says anything.
    private struct Sample {
        let source: String
        let position: Double
        let frames: Double?
        let dropped: Double?
        let date = Date()
    }

    private static let interval: TimeInterval = 60

    private weak var screen: CarScreenViewController?
    private var timer: Timer?
    private var lastReport: Date?
    private var lastVideo: Sample?

    private override init() {
        super.init()
        UIDevice.current.isBatteryMonitoringEnabled = true
        // iOS sends this only to a process that has read the state once.
        _ = ProcessInfo.processInfo.thermalState
        NotificationCenter.default.addObserver(
            forName: ProcessInfo.thermalStateDidChangeNotification, object: nil, queue: .main
        ) { _ in
            Task { @MainActor in CarHealth.shared.report() }
        }
    }

    func start(_ screen: CarScreenViewController) {
        stop()
        self.screen = screen
        let timer = Timer(
            timeInterval: Self.interval, target: self, selector: #selector(report), userInfo: nil,
            repeats: true)
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
        report()
    }

    func stop() {
        timer?.invalidate()
        timer = nil
        lastReport = nil
        lastVideo = nil
    }

    @objc private func report() {
        guard timer != nil else { return }
        let process = ProcessInfo.processInfo
        var parts = ["nhiệt \(Self.name(process.thermalState))", Self.battery()]
        if let bytes = Self.footprint() { parts.append("app \(bytes / 1_048_576) MB") }
        parts.append("web bị tắt \(webKills) lần")
        // Known only on a phone with a passcode, and some seconds after it was locked.
        parts.append(UIApplication.shared.isProtectedDataAvailable ? "không khoá" : "đang khoá")
        if process.isLowPowerModeEnabled { parts.append("chế độ nguồn điện thấp") }
        let now = Date()
        if let last = lastReport, now.timeIntervalSince(last) > Self.interval * 1.5 {
            parts.append("app ngưng \(Int(now.timeIntervalSince(last))) giây")
        }
        lastReport = now
        CarLog.add("Máy: " + parts.joined(separator: ", "))
        // A line of its own: a page that hangs never answers.
        screen?.videoStats { [weak self] stats in
            if let stats = stats { self?.reportVideo(stats) }
        }
    }

    private func reportVideo(_ stats: [String: Any]) {
        guard timer != nil, let position = stats["position"] as? Double else { return }
        let sample = Sample(
            source: stats["source"] as? String ?? "", position: position,
            frames: stats["frames"] as? Double, dropped: stats["dropped"] as? Double)
        defer { lastVideo = sample }

        let size = "\(stats["width"] as? Int ?? 0)x\(stats["height"] as? Int ?? 0)"
        var parts = [size, stats["paused"] as? Bool == true ? "đang dừng" : "đang phát"]
        if let last = lastVideo, last.source == sample.source {
            let seconds = sample.date.timeIntervalSince(last.date)
            // Seconds of video per seconds passed: less while playing means it stalled.
            parts.append("chạy \(Int((position - last.position).rounded()))/\(Int(seconds.rounded())) giây")
            if let frames = sample.frames, let before = last.frames, frames >= before, seconds >= 1 {
                parts.append(String(format: "%.1f hình/giây", (frames - before) / seconds))
            }
            if let dropped = sample.dropped, let before = last.dropped, dropped >= before {
                parts.append("rơi \(Int(dropped - before)) hình")
            }
        }
        CarLog.add("Video: " + parts.joined(separator: ", "))
    }

    // MARK: Readings

    private static func name(_ state: ProcessInfo.ThermalState) -> String {
        switch state {
        case .nominal: return "bình thường"
        case .fair: return "ấm"
        case .serious: return "NÓNG"
        case .critical: return "QUÁ NÓNG"
        @unknown default: return "?"
        }
    }

    private static func battery() -> String {
        let device = UIDevice.current
        let level = device.batteryLevel < 0 ? "?" : "\(Int((device.batteryLevel * 100).rounded()))"
        switch device.batteryState {
        case .charging: return "pin \(level)% đang sạc"
        case .full: return "pin \(level)% đầy"
        default: return "pin \(level)%"
        }
    }

    /// What iOS counts against the app's memory limit. The page is in a process of its own.
    private static func footprint() -> UInt64? {
        var info = task_vm_info_data_t()
        let size = MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size
        var count = mach_msg_type_number_t(size)
        let result = withUnsafeMutablePointer(to: &info) { pointer in
            pointer.withMemoryRebound(to: integer_t.self, capacity: size) {
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
            }
        }
        return result == KERN_SUCCESS ? info.phys_footprint : nil
    }
}
