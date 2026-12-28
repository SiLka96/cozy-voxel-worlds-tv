import AVFoundation
import Foundation

final class ProceduralAudioEngine: ObservableObject {
    private let engine = AVAudioEngine()
    private var sourceNode: AVAudioSourceNode?
    private var running = false

    private var gains: [String: Float] = [
        "fire": 0.75, "rain": 0.0, "wind": 0.2,
        "stream": 0.0, "waves": 0.0, "whitenoise": 0.0
    ]
    private var lpFire: Float = 0
    private var lpRain: Float = 0
    private var lpWind: Float = 0
    private var lpStream: Float = 0
    private var phase: Float = 0

    func updateChannels(_ next: [String: Float]) {
        gains = next
    }

    func start() {
        guard !running else { return }
        let sampleRate = Float(engine.outputNode.outputFormat(forBus: 0).sampleRate)
        let format = AVAudioFormat(standardFormatWithSampleRate: Double(sampleRate), channels: 2)!

        let node = AVAudioSourceNode { [weak self] _, _, frameCount, audioBufferList -> OSStatus in
            guard let self = self else { return noErr }
            let ablPointer = UnsafeMutableAudioBufferListPointer(audioBufferList)
            for frame in 0..<Int(frameCount) {
                let white = Float.random(in: -1...1)
                self.phase += 1.0 / max(1.0, sampleRate)

                self.lpFire += (white - self.lpFire) * 0.08
                self.lpRain += (white - self.lpRain) * 0.22
                self.lpWind += (white - self.lpWind) * 0.025
                self.lpStream += (white - self.lpStream) * 0.14

                let waveLfo = 0.5 + 0.5 * sin(self.phase * 0.45)
                let crackle: Float = Float.random(in: 0...1) > 0.9985 ? Float.random(in: -0.6...0.6) : 0

                let sample =
                    (self.lpFire * 0.45 + crackle) * (self.gains["fire"] ?? 0) * 0.35 +
                    self.lpRain * (self.gains["rain"] ?? 0) * 0.24 +
                    self.lpWind * (self.gains["wind"] ?? 0) * 0.30 +
                    self.lpStream * (self.gains["stream"] ?? 0) * 0.22 +
                    self.lpWind * waveLfo * (self.gains["waves"] ?? 0) * 0.35 +
                    white * (self.gains["whitenoise"] ?? 0) * 0.08

                let clamped = max(-0.85, min(0.85, sample))
                for buffer in ablPointer {
                    let buf = buffer.mData?.assumingMemoryBound(to: Float.self)
                    buf?[frame] = clamped
                }
            }
            return noErr
        }

        sourceNode = node
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: format)
        do {
            try engine.start()
            running = true
        } catch {
            running = false
        }
    }

    func stop() {
        guard running else { return }
        engine.stop()
        running = false
    }
}
