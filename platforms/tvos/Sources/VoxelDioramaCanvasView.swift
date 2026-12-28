import SwiftUI

struct VoxelDioramaCanvasView: View {
    let world: VoxelWorld
    let timeOfDay: TimeOfDay
    let oledOrbit: Bool

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0)) { timeline in
            let t = timeline.date.timeIntervalSinceReferenceDate
            Canvas { ctx, size in
                let orbitX = oledOrbit ? sin(t * 0.08) * 6.0 : 0.0
                let orbitY = oledOrbit ? cos(t * 0.06) * 4.0 : 0.0
                ctx.translateBy(x: orbitX, y: orbitY)

                // Sky gradient
                let skyRect = CGRect(x: -16, y: -16, width: size.width + 32, height: size.height + 32)
                ctx.fill(
                    Path(skyRect),
                    with: .linearGradient(
                        Gradient(colors: [world.skyTop, world.skyHorizon]),
                        startPoint: .zero,
                        endPoint: CGPoint(x: 0, y: size.height)
                    )
                )

                // Sun / Moon orb
                let sunCenter = CGPoint(x: size.width * 0.78, y: size.height * 0.24)
                let glowRect = CGRect(x: sunCenter.x - 140, y: sunCenter.y - 140, width: 280, height: 280)
                ctx.fill(Path(ellipseIn: glowRect), with: .color(world.accent.opacity(0.22)))
                let coreRect = CGRect(x: sunCenter.x - 56, y: sunCenter.y - 56, width: 112, height: 112)
                ctx.fill(Path(ellipseIn: coreRect), with: .color(world.accent.opacity(0.85)))

                // Isometric floating voxel platform
                let cx = size.width * 0.5
                let cy = size.height * 0.58 + sin(t * 0.5) * 6.0
                let tileW: CGFloat = 52
                let tileH: CGFloat = 26
                let depth: CGFloat = 30

                for gx in -5...5 {
                    for gz in -5...5 {
                        let px = cx + CGFloat(gx - gz) * (tileW * 0.5)
                        let py = cy + CGFloat(gx + gz) * (tileH * 0.5)
                        let isWater = (gx >= 2 && gz >= -1 && gz <= 2)
                        let topColor = isWater ? world.water.opacity(0.85) : world.ground
                        let leftColor = isWater ? world.water.opacity(0.65) : world.dirt
                        let rightColor = isWater ? world.water.opacity(0.55) : world.dirt.opacity(0.8)

                        drawIsoCube(ctx: &ctx, x: px, y: py, w: tileW, h: tileH, d: depth,
                                    top: topColor, left: leftColor, right: rightColor)
                    }
                }

                // Cozy cottage cubes
                let hx = cx - tileW * 1.4
                let hy = cy - tileH * 2.1
                for level in 0...2 {
                    drawIsoCube(
                        ctx: &ctx,
                        x: hx,
                        y: hy - CGFloat(level) * 28,
                        w: 94,
                        h: 46,
                        d: 30,
                        top: level == 2 ? Color(hex: 0x5C3A21) : Color(hex: 0x8B5E3C),
                        left: Color(hex: 0x7A4E2F),
                        right: Color(hex: 0x613B22)
                    )
                }

                // Warm lantern glow
                let flicker = 0.78 + sin(t * 6.5) * 0.14
                ctx.fill(
                    Path(ellipseIn: CGRect(x: cx + 18, y: cy - 30, width: 90, height: 90)),
                    with: .color(world.accent.opacity(0.32 * flicker))
                )

                // Ambient particles
                for i in 0..<42 {
                    let seed = Double(i) * 19.37
                    let px: CGFloat
                    let py: CGFloat
                    let pw: CGFloat
                    let ph: CGFloat

                    switch world.particle {
                    case "rain":
                        px = CGFloat((seed * 73.1 - t * 90.0).truncatingRemainder(dividingBy: Double(size.width)) + Double(size.width)).truncatingRemainder(dividingBy: size.width)
                        py = CGFloat((seed * 41.7 + t * 520.0).truncatingRemainder(dividingBy: Double(size.height)))
                        pw = 2.5
                        ph = 18
                    case "ember", "bubble":
                        px = CGFloat((seed * 61.3 + sin(t + seed) * 24.0).truncatingRemainder(dividingBy: Double(size.width)) + Double(size.width)).truncatingRemainder(dividingBy: size.width)
                        py = size.height - CGFloat((seed * 53.9 + t * 48.0).truncatingRemainder(dividingBy: Double(size.height)))
                        pw = 6
                        ph = 6
                    default:
                        px = CGFloat((seed * 89.2 + sin(t * 0.8 + seed) * 32.0).truncatingRemainder(dividingBy: Double(size.width)) + Double(size.width)).truncatingRemainder(dividingBy: size.width)
                        py = CGFloat((seed * 37.3 + t * 34.0).truncatingRemainder(dividingBy: Double(size.height)))
                        pw = 6
                        ph = 6
                    }
                    ctx.fill(Path(CGRect(x: px, y: py, width: pw, height: ph)), with: .color(world.accent.opacity(0.72)))
                }
            }
        }
    }

    private func drawIsoCube(
        ctx: inout GraphicsContext,
        x: CGFloat, y: CGFloat,
        w: CGFloat, h: CGFloat, d: CGFloat,
        top: Color, left: Color, right: Color
    ) {
        let hw = w * 0.5
        let hh = h * 0.5

        var topPath = Path()
        topPath.move(to: CGPoint(x: x, y: y - hh))
        topPath.addLine(to: CGPoint(x: x + hw, y: y))
        topPath.addLine(to: CGPoint(x: x, y: y + hh))
        topPath.addLine(to: CGPoint(x: x - hw, y: y))
        topPath.closeSubpath()
        ctx.fill(topPath, with: .color(top))

        var leftPath = Path()
        leftPath.move(to: CGPoint(x: x - hw, y: y))
        leftPath.addLine(to: CGPoint(x: x, y: y + hh))
        leftPath.addLine(to: CGPoint(x: x, y: y + hh + d))
        leftPath.addLine(to: CGPoint(x: x - hw, y: y + d))
        leftPath.closeSubpath()
        ctx.fill(leftPath, with: .color(left))

        var rightPath = Path()
        rightPath.move(to: CGPoint(x: x + hw, y: y))
        rightPath.addLine(to: CGPoint(x: x, y: y + hh))
        rightPath.addLine(to: CGPoint(x: x, y: y + hh + d))
        rightPath.addLine(to: CGPoint(x: x + hw, y: y + d))
        rightPath.closeSubpath()
        ctx.fill(rightPath, with: .color(right))
    }
}
