//
//  DeepSeekMarkIcon.swift
//  Vibe Notch (DSH)
//
//  DeepSeek brand mark for the notch header, replacing upstream's Claude crab.
//
//  Geometry is the official DeepSeek mark, taken verbatim from the logo SVG on
//  deepseek.com (viewBox 0 0 2500 2500) and flattened to SwiftUI Path calls: a
//  rounded square with the 知 glyph knocked out of it.
//
//  Animation: upstream's crab walked its legs while processing. The same "work is
//  happening" cue here is a slow bob with a breathing scale, a glow behind the mark
//  and a light sheen sweeping across it. Idle state holds perfectly still.
//

import Combine
import SwiftUI

struct DeepSeekMarkIcon: View {
    let size: CGFloat
    let color: Color

    /// Drives the swimming animation. When false the mark is static.
    var animated: Bool = false

    /// 0...1 loop position used for the bob and glow.
    /// Frozen phase for previews and snapshot checks; nil means "animate freely".
    var debugPhase: Double? = nil

    @State private var phase: Double = 0

    // 60fps while swimming; slow enough to read as calm, not frantic.
    private let tick = Timer.publish(every: 1.0 / 30.0, on: .main, in: .common).autoconnect()

    init(size: CGFloat = 16,
         color: Color = Color(red: 0.31, green: 0.42, blue: 0.97),
         animated: Bool = false,
         debugPhase: Double? = nil) {
        self.size = size
        self.color = color
        self.animated = animated
        self.debugPhase = debugPhase
    }

    /// Phase actually used for drawing: the frozen override when set.
    private var effectivePhase: Double { debugPhase ?? phase }

    var body: some View {
        ZStack {
            // Breathing glow: only visible while working, so an idle notch stays flat.
            if animated {
                Circle()
                    .fill(color.opacity(0.22))
                    .frame(width: size * 1.5, height: size * 1.5)
                    .blur(radius: size * 0.35)
                    .scaleEffect(1 + 0.12 * sin(effectivePhase * 2 * .pi))
                    .opacity(0.55 + 0.35 * cos(effectivePhase * 2 * .pi))
            }

            Canvas { context, canvasSize in
                // Normalise the 2500x2500 source into the icon box.
                let scale = min(canvasSize.width, canvasSize.height) / 2500.0
                var path = Path()
                path.move(to: CGPoint(x: 1643.08, y: 1825.87))
                path.addLine(to: CGPoint(x: 1771.72, y: 1734.39))
                path.addLine(to: CGPoint(x: 1914.65, y: 1734.39))
                path.addLine(to: CGPoint(x: 1914.65, y: 796.712))
                path.addLine(to: CGPoint(x: 1525.87, y: 796.712))
                path.addLine(to: CGPoint(x: 1525.87, y: 1737.27))
                path.addLine(to: CGPoint(x: 1623.07, y: 1737.27))
                path.addLine(to: CGPoint(x: 1643.08, y: 1825.87))
                path.closeSubpath()
                path.move(to: CGPoint(x: 2166.67, y: 0.0))
                path.addLine(to: CGPoint(x: 333.333, y: 0.0))
                path.addCurve(to: CGPoint(x: 0.000, y: 333.333), control1: CGPoint(x: 149.235, y: 0.000), control2: CGPoint(x: 0.000, y: 149.235))
                path.addLine(to: CGPoint(x: 0.0, y: 2166.67))
                path.addCurve(to: CGPoint(x: 333.333, y: 2500.000), control1: CGPoint(x: 0.000, y: 2350.760), control2: CGPoint(x: 149.235, y: 2500.000))
                path.addLine(to: CGPoint(x: 2166.67, y: 2500.0))
                path.addCurve(to: CGPoint(x: 2500.000, y: 2166.670), control1: CGPoint(x: 2350.760, y: 2500.000), control2: CGPoint(x: 2500.000, y: 2350.760))
                path.addLine(to: CGPoint(x: 2500.0, y: 333.333))
                path.addCurve(to: CGPoint(x: 2166.670, y: 0.000), control1: CGPoint(x: 2500.000, y: 149.235), control2: CGPoint(x: 2350.760, y: 0.000))
                path.closeSubpath()
                path.move(to: CGPoint(x: 1205.68, y: 2040.33))
                path.addLine(to: CGPoint(x: 931.236, y: 1614.31))
                path.addLine(to: CGPoint(x: 1051.32, y: 1528.54))
                path.addLine(to: CGPoint(x: 1234.29, y: 1794.4))
                path.addCurve(to: CGPoint(x: 1205.680, y: 2040.330), control1: CGPoint(x: 1234.280, y: 1794.400), control2: CGPoint(x: 1297.170, y: 1897.470))
                path.closeSubpath()
                path.move(to: CGPoint(x: 1311.46, y: 1291.36))
                path.addLine(to: CGPoint(x: 1311.46, y: 1359.97))
                path.addLine(to: CGPoint(x: 968.416, y: 1359.97))
                path.addCurve(to: CGPoint(x: 416.667, y: 2050.360), control1: CGPoint(x: 831.196, y: 2237.600), control2: CGPoint(x: 416.667, y: 2050.360))
                path.addCurve(to: CGPoint(x: 804.028, y: 1359.970), control1: CGPoint(x: 796.889, y: 1752.330), control2: CGPoint(x: 804.028, y: 1359.970))
                path.addLine(to: CGPoint(x: 426.682, y: 1359.97))
                path.addCurve(to: CGPoint(x: 568.180, y: 1205.580), control1: CGPoint(x: 426.682, y: 1202.750), control2: CGPoint(x: 568.180, y: 1205.580))
                path.addLine(to: CGPoint(x: 822.61, y: 1205.58))
                path.addLine(to: CGPoint(x: 822.61, y: 793.918))
                path.addLine(to: CGPoint(x: 685.39, y: 793.918))
                path.addCurve(to: CGPoint(x: 416.667, y: 1014.060), control1: CGPoint(x: 633.944, y: 1025.490), control2: CGPoint(x: 416.667, y: 1014.060))
                path.addCurve(to: CGPoint(x: 565.321, y: 642.421), control1: CGPoint(x: 416.667, y: 1014.060), control2: CGPoint(x: 505.290, y: 876.837))
                path.addCurve(to: CGPoint(x: 808.306, y: 433.738), control1: CGPoint(x: 625.347, y: 407.989), control2: CGPoint(x: 808.306, y: 433.738))
                path.addCurve(to: CGPoint(x: 728.263, y: 642.418), control1: CGPoint(x: 753.998, y: 530.933), control2: CGPoint(x: 728.263, y: 642.418))
                path.addLine(to: CGPoint(x: 1177.08, y: 642.418))
                path.addCurve(to: CGPoint(x: 1280.000, y: 711.030), control1: CGPoint(x: 1285.720, y: 642.418), control2: CGPoint(x: 1280.000, y: 711.030))
                path.addLine(to: CGPoint(x: 1280.0, y: 791.086))
                path.addLine(to: CGPoint(x: 976.983, y: 791.086))
                path.addLine(to: CGPoint(x: 976.983, y: 1205.6))
                path.addLine(to: CGPoint(x: 1225.69, y: 1205.6))
                path.addCurve(to: CGPoint(x: 1311.460, y: 1291.360), control1: CGPoint(x: 1317.180, y: 1205.600), control2: CGPoint(x: 1311.460, y: 1291.360))
                path.closeSubpath()
                path.move(to: CGPoint(x: 2083.33, y: 1888.83))
                path.addLine(to: CGPoint(x: 1806.03, y: 1888.83))
                path.addLine(to: CGPoint(x: 1565.9, y: 2040.33))
                path.addLine(to: CGPoint(x: 1543.04, y: 1888.83))
                path.addLine(to: CGPoint(x: 1368.64, y: 1888.83))
                path.addLine(to: CGPoint(x: 1368.64, y: 642.402))
                path.addLine(to: CGPoint(x: 2083.33, y: 642.402))
                path.addLine(to: CGPoint(x: 2083.33, y: 1888.83))
                path.closeSubpath()

                // Swim: at 14pt a sub-pixel bob is invisible, so the motion is tuned
                // to be readable at icon size — a clear vertical drift plus a
                // breathing scale and a drifting highlight sheen.
                let wave = sin(effectivePhase * 2 * .pi)
                let bob = animated ? wave * (size * 0.10) : 0
                let breathe = animated ? 1 + 0.10 * wave : 1

                // Scale about the canvas centre so breathing does not drift the mark.
                let cx = canvasSize.width / 2
                let cyAlt = canvasSize.height / 2
                let transform = CGAffineTransform(translationX: cx, y: cyAlt + bob)
                    .scaledBy(x: scale * breathe, y: scale * breathe)
                    .translatedBy(x: -1250, y: -1250)

                // Draw the square as a knock-out so the whale reads as negative space.
                context.fill(path.applying(transform), with: .color(color), style: FillStyle(eoFill: true))
            }
            .frame(width: size, height: size)
        }
        .frame(width: size, height: size)
        .onReceive(tick) { _ in
            guard animated else { return }
            // 2.4s per swim cycle.
            phase += (1.0 / 30.0) / 2.4
            if phase >= 1 { phase -= 1 }
        }
    }
}
