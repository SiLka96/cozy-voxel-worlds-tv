import SwiftUI

struct VoxelWorld: Identifiable, Hashable {
    let id: String
    let name: String
    let subtitle: String
    let free: Bool
    let featured: Bool
    let skyTop: Color
    let skyHorizon: Color
    let ground: Color
    let dirt: Color
    let water: Color
    let accent: Color
    let particle: String
}

enum TimeOfDay: String, CaseIterable, Identifiable {
    case morning, day, sunset, night, auto
    var id: String { rawValue }
    var label: String { rawValue.capitalized }
}

final class AppViewModel: ObservableObject {
    static let worlds: [VoxelWorld] = [
        VoxelWorld(id: "campfire-village", name: "Cozy Campfire Village", subtitle: "Warm lanterns & crackling embers", free: true, featured: true, skyTop: Color(hex: 0x120F24), skyHorizon: Color(hex: 0x2E1F36), ground: Color(hex: 0x2F6E47), dirt: Color(hex: 0x4B3427), water: Color(hex: 0x38BDF8), accent: Color(hex: 0xF59E0B), particle: "ember"),
        VoxelWorld(id: "floating-waterfall", name: "Floating Waterfall Island", subtitle: "Skyborne cliffside & cascading water", free: true, featured: true, skyTop: Color(hex: 0x102A43), skyHorizon: Color(hex: 0x2B6CB0), ground: Color(hex: 0x38A169), dirt: Color(hex: 0x5A4336), water: Color(hex: 0x7DD3FC), accent: Color(hex: 0x38BDF8), particle: "mist"),
        VoxelWorld(id: "sakura-garden", name: "Sakura Zen Garden", subtitle: "Drifting petals & stone lanterns", free: true, featured: true, skyTop: Color(hex: 0x2A1632), skyHorizon: Color(hex: 0x5A2E4D), ground: Color(hex: 0x437A55), dirt: Color(hex: 0x4F3A30), water: Color(hex: 0x93C5FD), accent: Color(hex: 0xF472B6), particle: "petal"),
        VoxelWorld(id: "night-rain-train", name: "Night Voxel Rain Train", subtitle: "Warm cabin glow & raindrop glass", free: false, featured: true, skyTop: Color(hex: 0x0B1224), skyHorizon: Color(hex: 0x1A2945), ground: Color(hex: 0x243B35), dirt: Color(hex: 0x2D2A32), water: Color(hex: 0x60A5FA), accent: Color(hex: 0x60A5FA), particle: "rain"),
        VoxelWorld(id: "coral-reef", name: "Underwater Coral Reef", subtitle: "Sunbeams & glowing reef spires", free: false, featured: false, skyTop: Color(hex: 0x072F40), skyHorizon: Color(hex: 0x0E5A6F), ground: Color(hex: 0x1E6B72), dirt: Color(hex: 0x8C6D46), water: Color(hex: 0x2DD4BF), accent: Color(hex: 0x2DD4BF), particle: "bubble"),
        VoxelWorld(id: "mountain-cabin", name: "Winter Mountain Cabin", subtitle: "Soft snowfall & warm hearthlight", free: false, featured: false, skyTop: Color(hex: 0x111C33), skyHorizon: Color(hex: 0x2B4268), ground: Color(hex: 0xD8E6F2), dirt: Color(hex: 0x4D5B6E), water: Color(hex: 0x93C5FD), accent: Color(hex: 0xFBBF24), particle: "snow"),
        VoxelWorld(id: "cyber-lofi-room", name: "Cyber-LoFi Rooftop Room", subtitle: "Soft neon skyline & rainy window", free: false, featured: false, skyTop: Color(hex: 0x160C29), skyHorizon: Color(hex: 0x371B58), ground: Color(hex: 0x2D2647), dirt: Color(hex: 0x1F1B33), water: Color(hex: 0xC084FC), accent: Color(hex: 0xC084FC), particle: "rain"),
        VoxelWorld(id: "space-station", name: "Orbital Botanical Station", subtitle: "Glass biodome overlooking stars", free: false, featured: false, skyTop: Color(hex: 0x060918), skyHorizon: Color(hex: 0x152248), ground: Color(hex: 0x337A5B), dirt: Color(hex: 0x475569), water: Color(hex: 0x818CF8), accent: Color(hex: 0x818CF8), particle: "star"),
        VoxelWorld(id: "lighthouse-cove", name: "Misty Lighthouse Cove", subtitle: "Sweeping beacon & coastal surf", free: false, featured: false, skyTop: Color(hex: 0x0F1F30), skyHorizon: Color(hex: 0x254159), ground: Color(hex: 0x3E5C50), dirt: Color(hex: 0x475569), water: Color(hex: 0x38BDF8), accent: Color(hex: 0x38BDF8), particle: "mist"),
        VoxelWorld(id: "desert-oasis", name: "Starlit Desert Oasis", subtitle: "Palms, mirror pool & desert stars", free: false, featured: false, skyTop: Color(hex: 0x131129), skyHorizon: Color(hex: 0x3F2A38), ground: Color(hex: 0xC89F62), dirt: Color(hex: 0x9B7242), water: Color(hex: 0x38BDF8), accent: Color(hex: 0xF59E0B), particle: "ember"),
        VoxelWorld(id: "autumn-windmill", name: "Autumn Windmill Valley", subtitle: "Golden foliage & turning sails", free: false, featured: false, skyTop: Color(hex: 0x281820), skyHorizon: Color(hex: 0x6E3B2C), ground: Color(hex: 0xB46B2B), dirt: Color(hex: 0x5A3925), water: Color(hex: 0x60A5FA), accent: Color(hex: 0xFB923C), particle: "petal"),
        VoxelWorld(id: "crystal-cavern", name: "Glowing Crystal Cavern", subtitle: "Bioluminescent clusters & stream", free: false, featured: false, skyTop: Color(hex: 0x0A1324), skyHorizon: Color(hex: 0x132B45), ground: Color(hex: 0x1E3A4C), dirt: Color(hex: 0x172536), water: Color(hex: 0x67E8F9), accent: Color(hex: 0x67E8F9), particle: "bubble"),
        VoxelWorld(id: "cloud-observatory", name: "Brass Cloud Observatory", subtitle: "Brass dome above the cloud sea", free: false, featured: false, skyTop: Color(hex: 0x161E38), skyHorizon: Color(hex: 0x434F6E), ground: Color(hex: 0xB89B5E), dirt: Color(hex: 0x4B5563), water: Color(hex: 0xE2E8F0), accent: Color(hex: 0xEAB308), particle: "star"),
        VoxelWorld(id: "greenhouse-rain", name: "Botanical Rain Conservatory", subtitle: "Glass canopy & lush ferns", free: false, featured: false, skyTop: Color(hex: 0x0E1F20), skyHorizon: Color(hex: 0x1F443D), ground: Color(hex: 0x2F7D4B), dirt: Color(hex: 0x4A3A2D), water: Color(hex: 0x4ADE80), accent: Color(hex: 0x4ADE80), particle: "rain")
    ]

    @Published var selectedWorld: VoxelWorld = AppViewModel.worlds[0]
    @Published var timeOfDay: TimeOfDay = .night
    @Published var oledOrbit: Bool = true
    @Published var showDrawer: Bool = false
    @Published var showPaywall: Bool = false
    @Published var demoSecondsLeft: Int = 0
    @Published var audioMixer: [String: Float] = [
        "fire": 0.75, "rain": 0.0, "wind": 0.2,
        "stream": 0.0, "waves": 0.0, "whitenoise": 0.0
    ]

    private var demoTimer: Timer?

    func selectWorld(_ world: VoxelWorld, isPro: Bool) {
        selectedWorld = world
        if !world.free && !isPro {
            startDemoCountdown()
        } else {
            stopDemoCountdown()
        }
    }

    func startDemoCountdown() {
        stopDemoCountdown()
        demoSecondsLeft = 15
        demoTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            guard let self = self else { return }
            if self.demoSecondsLeft > 1 {
                self.demoSecondsLeft -= 1
            } else {
                self.stopDemoCountdown()
                self.selectedWorld = AppViewModel.worlds[0]
            }
        }
    }

    func stopDemoCountdown() {
        demoTimer?.invalidate()
        demoTimer = nil
        demoSecondsLeft = 0
    }
}

extension Color {
    init(hex: UInt32, alpha: Double = 1.0) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255.0,
            green: Double((hex >> 8) & 0xFF) / 255.0,
            blue: Double(hex & 0xFF) / 255.0,
            opacity: alpha
        )
    }
}

@main
struct CozyVoxelWorldsTVApp: App {
    @StateObject private var vm = AppViewModel()
    @StateObject private var store = StoreKitManager()
    @StateObject private var audio = ProceduralAudioEngine()
    @StateObject private var remoteServer = LocalRemoteServer()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(vm)
                .environmentObject(store)
                .environmentObject(audio)
                .environmentObject(remoteServer)
                .onAppear {
                    audio.start()
                    audio.updateChannels(vm.audioMixer)
                    remoteServer.start { payload in
                        if let wid = payload["worldId"] as? String,
                           let match = AppViewModel.worlds.first(where: { $0.id == wid }) {
                            DispatchQueue.main.async {
                                vm.selectWorld(match, isPro: store.isPro)
                            }
                        }
                    }
                }
        }
    }
}

struct ContentView: View {
    @EnvironmentObject var vm: AppViewModel
    @EnvironmentObject var store: StoreKitManager
    @EnvironmentObject var audio: ProceduralAudioEngine
    @EnvironmentObject var remoteServer: LocalRemoteServer

    var body: some View {
        ZStack {
            VoxelDioramaCanvasView(
                world: vm.selectedWorld,
                timeOfDay: vm.timeOfDay,
                oledOrbit: vm.oledOrbit
            )
            .ignoresSafeArea()

            VStack {
                HStack(alignment: .top) {
                    if vm.demoSecondsLeft > 0 {
                        Text("Pro Demo · \(vm.demoSecondsLeft)s left")
                            .font(.headline)
                            .foregroundColor(Color(hex: 0xFDE68A))
                            .padding(.horizontal, 24)
                            .padding(.vertical, 12)
                            .background(Color(hex: 0x0E0B1A, alpha: 0.85))
                            .cornerRadius(16)
                    }
                    Spacer()
                    ClockCardView(worldName: vm.selectedWorld.name)
                }
                .padding(48)

                Spacer()

                VStack(alignment: .leading, spacing: 20) {
                    // 4 Hero cards
                    HStack(spacing: 24) {
                        ForEach(AppViewModel.worlds.prefix(4)) { world in
                            Button {
                                vm.selectWorld(world, isPro: store.isPro)
                            } label: {
                                VStack(alignment: .leading, spacing: 8) {
                                    Text(world.free ? "FREE" : (store.isPro ? "PRO" : "PRO · 15s"))
                                        .font(.caption.bold())
                                        .foregroundColor(world.accent)
                                    Text(world.name)
                                        .font(.headline)
                                        .foregroundColor(.white)
                                        .lineLimit(1)
                                    Text(world.subtitle)
                                        .font(.caption)
                                        .foregroundColor(.white.opacity(0.75))
                                        .lineLimit(1)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(20)
                                .background(Color(hex: 0x0E0B1A, alpha: vm.selectedWorld.id == world.id ? 0.92 : 0.72))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 18)
                                        .stroke(vm.selectedWorld.id == world.id ? world.accent : Color.white.opacity(0.16), lineWidth: 2)
                                )
                                .cornerRadius(18)
                            }
                            .buttonStyle(.card)
                        }
                    }

                    // Quick Scenes + Drawer trigger
                    HStack(spacing: 16) {
                        ForEach(AppViewModel.worlds.dropFirst(4).prefix(5)) { world in
                            Button(world.name) {
                                vm.selectWorld(world, isPro: store.isPro)
                            }
                        }
                        Spacer()
                        Button("Collection & Mixer") { vm.showDrawer = true }
                        Button(store.isPro ? "Pro Active" : "Unlock Pro") { vm.showPaywall = true }
                    }
                }
                .padding(40)
            }
        }
        .sheet(isPresented: $vm.showDrawer) {
            DrawerView()
                .environmentObject(vm)
                .environmentObject(store)
                .environmentObject(audio)
                .environmentObject(remoteServer)
        }
        .sheet(isPresented: $vm.showPaywall) {
            ParentalGatePaywallView()
                .environmentObject(store)
        }
    }
}

struct ClockCardView: View {
    let worldName: String
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1.0)) { context in
            VStack(alignment: .trailing, spacing: 4) {
                Text(context.date, format: .dateTime.hour().minute())
                    .font(.system(size: 52, weight: .bold, design: .rounded))
                    .foregroundColor(.white)
                Text(worldName)
                    .font(.caption)
                    .foregroundColor(.white.opacity(0.75))
            }
            .padding(.horizontal, 28)
            .padding(.vertical, 16)
            .background(Color(hex: 0x0E0B1A, alpha: 0.74))
            .cornerRadius(20)
        }
    }
}

struct DrawerView: View {
    @EnvironmentObject var vm: AppViewModel
    @EnvironmentObject var store: StoreKitManager
    @EnvironmentObject var audio: ProceduralAudioEngine
    @EnvironmentObject var remoteServer: LocalRemoteServer
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("All 14 Original Voxel Worlds") {
                    ForEach(AppViewModel.worlds) { world in
                        Button {
                            vm.selectWorld(world, isPro: store.isPro)
                            dismiss()
                        } label: {
                            HStack {
                                Text(world.name)
                                Spacer()
                                Text(world.free ? "FREE" : (store.isPro ? "UNLOCKED" : "PRO"))
                                    .foregroundColor(world.accent)
                            }
                        }
                    }
                }
                Section("6-Channel Ambient Sound Mixer") {
                    ForEach(["fire", "rain", "wind", "stream", "waves", "whitenoise"], id: \.self) { ch in
                        HStack {
                            Text(ch.capitalized)
                            Spacer()
                            Button("-") {
                                let v = max(0, (vm.audioMixer[ch] ?? 0) - 0.1)
                                vm.audioMixer[ch] = v
                                audio.updateChannels(vm.audioMixer)
                            }
                            Text("\(Int((vm.audioMixer[ch] ?? 0) * 100))%")
                                .frame(width: 72)
                            Button("+") {
                                let v = min(1, (vm.audioMixer[ch] ?? 0) + 0.1)
                                vm.audioMixer[ch] = v
                                audio.updateChannels(vm.audioMixer)
                            }
                        }
                    }
                }
                Section("Display & Wi-Fi Remote") {
                    Toggle("OLED Pixel Orbit", isOn: $vm.oledOrbit)
                    Text("Remote URL: \(remoteServer.remoteURL)")
                        .foregroundColor(.secondary)
                }
            }
            .navigationTitle("Cozy Voxel Settings")
        }
    }
}

struct ParentalGatePaywallView: View {
    @EnvironmentObject var store: StoreKitManager
    @Environment(\.dismiss) var dismiss
    @State private var a = Int.random(in: 12...36)
    @State private var b = Int.random(in: 11...29)
    @State private var unlockedGate = false

    private var answer: Int { a + b }
    private var options: [Int] { [answer, answer + 4, answer - 3, answer + 8].shuffled() }

    var body: some View {
        VStack(spacing: 28) {
            Text("Cozy Voxel Pro")
                .font(.largeTitle.bold())
            if !unlockedGate {
                Text("Parental Gate: \(a) + \(b) = ?")
                    .font(.title2)
                HStack(spacing: 24) {
                    ForEach(options, id: \.self) { value in
                        Button("\(value)") {
                            if value == answer { unlockedGate = true }
                        }
                    }
                }
            } else {
                Text("Unlock all 14 worlds, Auto Time & 6-channel Mixer")
                    .foregroundColor(.secondary)
                HStack(spacing: 24) {
                    Button("Monthly ($1.99)") {
                        Task { await store.purchase(skuId: StoreKitManager.monthlySKU); dismiss() }
                    }
                    Button("Yearly ($9.99)") {
                        Task { await store.purchase(skuId: StoreKitManager.yearlySKU); dismiss() }
                    }
                    Button("Lifetime ($5.99)") {
                        Task { await store.purchase(skuId: StoreKitManager.lifetimeSKU); dismiss() }
                    }
                }
                Button("Restore Purchases") {
                    Task { await store.restorePurchases() }
                }
            }
        }
        .padding(60)
    }
}
