import AVFoundation
import Speech

/// Listens for a search in Vietnamese: a driver cannot type. The car's microphone when CarPlay is
/// connected, by the audio route. The sound goes to YouTube's own voice search (Web/voice.js), which
/// is better at Vietnamese; Apple's recognizer listens too and steps in where YouTube's fails.
@MainActor
final class VoiceSearch {
    enum Event {
        case opening // may wait for an answer to iOS's questions
        case listening
        case heard(String)
        case done(String)
        case answered // YouTube's page opens the results itself
        case failed(String)
    }

    private static let firstWord: TimeInterval = 7 // to begin speaking
    private static let pause: TimeInterval = 1.5 // of silence, and the search starts
    private static let longest: TimeInterval = 15
    private static let youTubeAnswer: TimeInterval = 14

    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "vi-VN"))
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var silence: DispatchWorkItem?
    private var routeChange: NSObjectProtocol?
    private var report: ((Event) -> Void)?
    private var heard = ""
    private var began = Date()
    /// Counts the searches, so that late answers to an earlier one are ignored.
    private var turn = 0
    private var youTubeListens = false
    private var hasSound = false
    private var triedPhone = false
    private var onSound: ((String) -> Void)?

    var isListening: Bool { report != nil }

    /// Asked on the phone, before the first drive: the questions only show there.
    static func askPermission(_ done: @escaping (Bool) -> Void = { _ in }) {
        SFSpeechRecognizer.requestAuthorization { speech in
            AVAudioSession.sharedInstance().requestRecordPermission { microphone in
                if speech != .authorized { DispatchQueue.main.async { CarLog.add("Giọng nói: chưa cho phép nhận giọng của Apple") } }
                DispatchQueue.main.async { done(microphone) }
            }
        }
    }

    /// With `youTube`, onSound gets what Web/voice.js wants.
    func start(youTube: Bool, onSound: @escaping (String) -> Void, _ report: @escaping (Event) -> Void) {
        guard !isListening else { return }
        turn += 1
        let turn = self.turn
        self.report = report
        self.onSound = onSound
        youTubeListens = youTube
        hasSound = false
        triedPhone = false
        heard = ""
        report(.opening)
        Self.askPermission { [weak self] allowed in
            guard let self = self, self.turn == turn, self.isListening else { return }
            if allowed {
                self.listen(turn)
            } else {
                self.fail("Cho phép Tabno dùng micro trong Cài đặt trên điện thoại")
            }
        }
    }

    // MARK: What YouTube's page says

    func youTubeHeard(_ text: String) {
        if isListening, youTubeListens { report?(.heard(text)) }
    }

    func youTubeAnswered() {
        if isListening, youTubeListens { end(.answered) }
    }

    func youTubeFailed() {
        guard isListening, youTubeListens else { return }
        CarLog.add("Giọng nói: YouTube không nhận được, dùng Apple")
        youTubeListens = false
        finish(turn, after: heard.isEmpty ? 2 : 0)
    }

    func cancel() {
        report = nil
        stop()
    }

    private func listen(_ turn: Int) {
        let apple = recognizer.flatMap {
            $0.isAvailable && SFSpeechRecognizer.authorizationStatus() == .authorized ? $0 : nil
        }
        guard youTubeListens || apple != nil else {
            fail("Chưa nhận được giọng nói, kiểm tra mạng")
            return
        }
        let session = AVAudioSession.sharedInstance()
        let engine = AVAudioEngine()
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        request.taskHint = .search
        self.engine = engine
        self.request = request
        AudioKeepAlive.isRecording = true
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.allowBluetooth, .defaultToSpeaker])
            try session.setActive(true)
        } catch {
            CarLog.add("Giọng nói, lỗi audio session: \(error.localizedDescription)")
            fail("Micro đang bận, thử lại")
            return
        }
        guard open(engine, for: request) else { return }
        // From the car's loudspeaker to its microphone the sample rate can change under way: the
        // engine then stops by itself.
        routeChange = NotificationCenter.default.addObserver(
            forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main
        ) { [weak self] _ in
            DispatchQueue.main.async { self?.reopen(turn) }
        }
        let input = session.currentRoute.inputs.first
        CarLog.add("Giọng nói: nghe bằng \(input?.portType.rawValue ?? "?")")
        began = Date()
        report?(.listening)
        task = apple?.recognitionTask(with: request) { [weak self] result, error in
            let text = result?.bestTranscription.formattedString
            let isFinal = result?.isFinal == true
            let problem = error?.localizedDescription
            DispatchQueue.main.async { self?.received(turn, text, isFinal, problem) }
        }
        finish(turn, after: youTubeListens ? Self.youTubeAnswer : Self.firstWord)
        checkSound(turn)
    }

    /// False after telling that it failed.
    private func open(_ engine: AVAudioEngine, for request: SFSpeechAudioBufferRecognitionRequest) -> Bool {
        let format = engine.inputNode.outputFormat(forBus: 0)
        // No microphone on the route; installTap would crash.
        guard format.sampleRate > 0, format.channelCount > 0 else {
            fail("Không thấy micro")
            return false
        }
        let turn = self.turn
        let onLife = { [weak self] in
            DispatchQueue.main.async {
                guard let self = self, self.turn == turn else { return }
                self.hasSound = true
            }
        }
        Self.feed(request, from: engine.inputNode, youTubeListens ? VoicePCM() : nil, onLife) { [weak self] sound in
            DispatchQueue.main.async {
                guard let self = self, self.turn == turn, self.isListening, self.youTubeListens else { return }
                self.onSound?(sound)
            }
        }
        engine.prepare()
        do {
            try engine.start()
            return true
        } catch {
            CarLog.add("Giọng nói, lỗi micro: \(error.localizedDescription)")
            fail("Micro đang bận, thử lại")
            return false
        }
    }

    /// Some cars announce a microphone and send zeros. A real one is never quite silent.
    private func checkSound(_ turn: Int) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
            guard let self = self, self.turn == turn, self.isListening, !self.hasSound else { return }
            let session = AVAudioSession.sharedInstance()
            let inputs = session.availableInputs ?? []
            CarLog.add("Giọng nói: micro câm, có " + inputs.map { $0.portType.rawValue }.joined(separator: ", "))
            guard !self.triedPhone, let phone = inputs.first(where: { $0.portType == .builtInMic }) else {
                self.fail("Micro của xe không có tiếng")
                return
            }
            self.triedPhone = true
            do {
                try session.setPreferredInput(phone)
            } catch {
                CarLog.add("Giọng nói, không đổi được micro: \(error.localizedDescription)")
            }
            guard let engine = self.engine, let request = self.request else { return }
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
            guard self.open(engine, for: request) else { return }
            CarLog.add("Giọng nói: chuyển sang \(session.currentRoute.inputs.first?.portType.rawValue ?? "?")")
            self.report?(.heard("Micro xe không có tiếng, nói vào điện thoại"))
            self.checkSound(turn)
        }
    }

    private func reopen(_ turn: Int) {
        guard self.turn == turn, isListening, let engine = engine, let request = request, !engine.isRunning
        else { return }
        CarLog.add("Giọng nói: đường tiếng đổi, mở lại micro")
        engine.inputNode.removeTap(onBus: 0)
        _ = open(engine, for: request)
    }

    /// Outside the main actor: the tap is called on an audio thread. No format given: one that no
    /// longer fits the route would crash.
    private nonisolated static func feed(
        _ request: SFSpeechAudioBufferRecognitionRequest, from input: AVAudioInputNode,
        _ pcm: VoicePCM?, _ onLife: @escaping () -> Void, _ onSound: @escaping (String) -> Void
    ) {
        var alive = false
        input.installTap(onBus: 0, bufferSize: 4800, format: nil) { buffer, _ in
            request.append(buffer)
            if !alive, let samples = buffer.floatChannelData?[0],
                (0..<Int(buffer.frameLength)).contains(where: { samples[$0] != 0 }) {
                alive = true
                onLife()
            }
            if let sound = pcm?.base64(buffer) { onSound(sound) }
        }
    }

    private func received(_ turn: Int, _ text: String?, _ isFinal: Bool, _ problem: String?) {
        guard self.turn == turn, isListening else { return }
        if let text = text, !text.isEmpty, text != heard {
            heard = text
            if youTubeListens { return } // kept for when YouTube fails
            report?(.heard(text))
            let left = Self.longest - Date().timeIntervalSince(began)
            finish(turn, after: max(0, min(Self.pause, left)))
        }
        if let problem = problem { CarLog.add("Giọng nói, lỗi: \(problem)") }
        if !youTubeListens, isFinal || problem != nil { finish(turn, after: 0) }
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
        if let routeChange = routeChange { NotificationCenter.default.removeObserver(routeChange) }
        routeChange = nil
        if triedPhone { try? AVAudioSession.sharedInstance().setPreferredInput(nil) }
        AudioKeepAlive.isRecording = false
        // Back to playing: in the recording category the car plays through its telephone channel.
        AudioKeepAlive.activate()
    }
}
