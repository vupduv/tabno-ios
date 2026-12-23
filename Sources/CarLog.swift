import Foundation

extension Notification.Name {
    static let carLogChanged = Notification.Name("carLogChanged")
}

/// The log shown on the phone. Also written to a file, so that a run iOS put an end to can still
/// be read after the next start. It leaves the phone only through the share button.
@MainActor
enum CarLog {
    /// Enough for a day of CarHealth's lines.
    private static let maxLines = 3000
    private static let maxFileBytes = 1_000_000

    private(set) static var lines: [String] = []

    private static var file = openFile()
    private static var fileBytes = 0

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
        if lines.count > maxLines { lines.removeFirst(lines.count - maxLines) }
        write(line)
        NotificationCenter.default.post(name: .carLogChanged, object: nil)
    }

    /// The log before this file: the run before this one, or the start of a very long run.
    static var previous: String? {
        guard let folder = logFolder() else { return nil }
        return try? String(contentsOf: folder.appendingPathComponent(previousName), encoding: .utf8)
    }

    // MARK: File

    nonisolated private static let currentName = "log.txt"
    nonisolated private static let previousName = "log-previous.txt"

    private static func write(_ line: String) {
        if fileBytes > maxFileBytes {
            try? file?.close()
            file = openFile()
            fileBytes = 0
        }
        let data = Data((line + "\n").utf8)
        try? file?.write(contentsOf: data)
        fileBytes += data.count
    }

    /// The app runs outside a sandbox, where this is the folder all system apps share: hence one
    /// of its own inside it.
    nonisolated private static func logFolder() -> URL? {
        guard let id = Bundle.main.bundleIdentifier else { return nil }
        return FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?
            .appendingPathComponent(id, isDirectory: true)
    }

    /// A new file; the last one is kept beside it.
    nonisolated private static func openFile() -> FileHandle? {
        guard let folder = logFolder() else { return nil }
        let files = FileManager.default
        try? files.createDirectory(at: folder, withIntermediateDirectories: true)
        let current = folder.appendingPathComponent(currentName)
        let previous = folder.appendingPathComponent(previousName)
        if files.fileExists(atPath: current.path) {
            try? files.removeItem(at: previous)
            try? files.moveItem(at: current, to: previous)
        }
        // Writable while the phone is locked.
        files.createFile(
            atPath: current.path, contents: Data("Từ \(Date())\n".utf8),
            attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
        guard let file = try? FileHandle(forWritingTo: current) else { return nil }
        _ = try? file.seekToEnd()
        return file
    }
}
