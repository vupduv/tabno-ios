import AVFoundation
import Speech

/// Listens for a search in Vietnamese: a driver cannot type. The car's microphone when CarPlay is
/// connected, by the audio route. Apple's recognizer needs a network for Vietnamese on older phones.
@MainActor
final class VoiceSearch {
    enum Event {
        case listening
        case heard(String)
        case done(String)
        case failed(String)
    }

    private static let firstWord: TimeInterval = 7 // to begin speaking
    private static let pause: TimeInterval = 1.5 // of silence, and the search starts
    private static let longest: TimeInterval = 15

    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "vi-VN"))
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var silence: DispatchWorkItem?
    private var report: ((Event) -> Void)?
    private var heard = ""
    private var began = Date()
    /// Counts the searches, so that late answers to an earlier one are ignored.
    private var turn = 0

    var isListening: Bool { report != nil }

    /// Asked on the phone, before the first drive: the questions only show there.
    static func askPermission(_ done: @escaping (Bool) -> Void = { _ in }) {
        SFSpeechRecognizer.requestAuthorization { speech in
            AVAudioSession.sharedInstance().requestRecordPermission { microphone in
                DispatchQueue.main.async { done(speech == .authorized && microphone) }
            }
        }
    }

    func start(_ report: @escaping (Event) -> Void) {
        guard !isListening else { return }
        turn += 1
        let turn = self.turn
        self.report = report
        heard = ""
        report(.listening)
        Self.askPermission { [weak self] allowed in
            guard let self = self, self.turn == turn, self.isListening else { return }
            if allowed {
                self.listen(turn)
            } else {
                self.fail("Cho phép Tabno dùng micro và nhận giọng nói trong Cài đặt trên điện thoại")
            }
        }
    }

    func cancel() {
        report = nil
        stop()
    }

    private func listen(_ turn: Int) {
        guard let recognizer = recognizer, recognizer.isAvailable else {
            fail("Chưa nhận được giọng nói, kiểm tra mạng")
            return
        }
        let session = AVAudioSession.sharedInstance()
        let engine = AVAudioEngine()
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        request.taskHint = .search
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.allowBluetooth, .defaultToSpeaker])
            try session.setActive(true)
            let format = engine.inputNode.outputFormat(forBus: 0)
            // installTap crashes on a format like this: no microphone on the route.
            guard format.sampleRate > 0, format.channelCount > 0 else {
                fail("Không thấy micro")
                return
            }
            Self.feed(request, from: engine.inputNode, format)
            engine.prepare()
            try engine.start()
        } catch {
            CarLog.add("Giọng nói, lỗi micro: \(error.localizedDescription)")
            engine.inputNode.removeTap(onBus: 0)
            fail("Micro đang bận, thử lại")
            return
        }
        let input = session.currentRoute.inputs.first
        CarLog.add("Giọng nói: nghe bằng \(input?.portType.rawValue ?? "?")")
        self.engine = engine
        self.request = request
        began = Date()
        task = recognizer.recognitionTask(with: request) { [weak self] result, error in
            let text = result?.bestTranscription.formattedString
            let isFinal = result?.isFinal == true
            let problem = error?.localizedDescription
            DispatchQueue.main.async { self?.received(turn, text, isFinal, problem) }
        }
        finish(turn, after: Self.firstWord)
    }

    /// Outside the main actor: the tap is called on an audio thread.
    private nonisolated static func feed(
        _ request: SFSpeechAudioBufferRecognitionRequest, from input: AVAudioInputNode, _ format: AVAudioFormat
    ) {
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
    }

    private func received(_ turn: Int, _ text: String?, _ isFinal: Bool, _ problem: String?) {
        guard self.turn == turn, isListening else { return }
        if let text = text, !text.isEmpty, text != heard {
            heard = text
            report?(.heard(text))
            let left = Self.longest - Date().timeIntervalSince(began)
            finish(turn, after: max(0, min(Self.pause, left)))
        }
        if let problem = problem { CarLog.add("Giọng nói, lỗi: \(problem)") }
        if isFinal || problem != nil { finish(turn, after: 0) }
    }

    private func finish(_ turn: Int, after delay: TimeInterval) {
        silence?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self = self, self.turn == turn, self.isListening else { return }
            if self.heard.isEmpty {
                self.fail("Chưa nghe rõ, thử lại")
            } else {
                self.end(.done(self.heard))
            }
        }
        silence = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    private func fail(_ text: String) {
        CarLog.add("Giọng nói: \(text)")
        end(.failed(text))
    }

    private func end(_ event: Event) {
        let report = self.report
        self.report = nil
        stop()
        report?(event)
    }

    private func stop() {
        silence?.cancel()
        silence = nil
        task?.cancel()
        task = nil
        request?.endAudio()
        request = nil
        if let engine = engine {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
        }
        engine = nil
        // Back to playing: in the recording category the car plays through its telephone channel.
        AudioKeepAlive.activate()
    }
}
