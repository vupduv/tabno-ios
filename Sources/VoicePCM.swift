import AVFoundation

/// The microphone's sound as Web/voice.js wants it: 16 kHz, 16 bit, one channel. Used on the audio thread only.
final class VoicePCM: @unchecked Sendable {
    private let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true)!
    private var converter: AVAudioConverter?

    func base64(_ buffer: AVAudioPCMBuffer) -> String? {
        if converter?.inputFormat != buffer.format { converter = AVAudioConverter(from: buffer.format, to: format) }
        let frames = AVAudioFrameCount(Double(buffer.frameLength) * 16000 / buffer.format.sampleRate) + 64
        guard let converter = converter, let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames)
        else { return nil }
        var given = false
        var error: NSError?
        converter.convert(to: out, error: &error) { _, status in
            status.pointee = given ? .noDataNow : .haveData
            defer { given = true }
            return given ? nil : buffer
        }
        guard error == nil, out.frameLength > 0, let samples = out.int16ChannelData else { return nil }
        return Data(bytes: samples[0], count: Int(out.frameLength) * 2).base64EncodedString()
    }
}
