import Foundation

extension Notification.Name {
    static let carLogChanged = Notification.Name("carLogChanged")
}

/// In-memory log shown on the phone. Kept off disk on purpose: the two variants have different
/// sandbox rules, and the phone screen works the same in both.
@MainActor
enum CarLog {
    private(set) static var lines: [String] = []

    private static let clock: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "HH:mm:ss.SSS"
        return formatter
    }()

    static func add(_ text: String) {
        let line = "\(clock.string(from: Date())) \(text)"
        print(line)
        lines.append(line)
        if lines.count > 500 { lines.removeFirst(lines.count - 500) }
        NotificationCenter.default.post(name: .carLogChanged, object: nil)
    }
}
