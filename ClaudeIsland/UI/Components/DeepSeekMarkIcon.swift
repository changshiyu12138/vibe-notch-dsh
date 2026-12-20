//
//  DeepSeekMarkIcon.swift
//  Vibe Notch (DSH)
//
//  DeepSeek brand mark for the notch header, replacing upstream's Claude crab.
//
//  This is the whale from DeepSeek's own wordmark: the official `deepseek` logo
//  SVG on deepseek.com carries the whale as its last path, in a 0 0 143 23
//  viewBox. Only that glyph is used here (the lettering is separate), flattened
//  to SwiftUI Path calls.
//
//  Note on the source: the site also ships a 知乎 (Zhihu) icon in its footer,
//  labelled `aria-label="Zhihu"`, linking to DeepSeek's Zhihu page. That is NOT
//  DeepSeek's logo and must not be used here.
//
//  Animation: upstream's crab walked its legs while processing. The same "work is
//  happening" cue here is a slow bob with a breathing scale, a glow behind the
//  mark and a light sheen sweeping across it. Idle state holds perfectly still.
//

import Combine
import SwiftUI

struct DeepSeekMarkIcon: View {
    let size: CGFloat
    let color: Color

    /// Drives the swimming animation. When false the mark is static.
    var animated: Bool = false

    /// Frozen phase for previews and snapshot checks; nil means "animate freely".
    var debugPhase: Double? = nil

    /// 0...1 loop position used for the bob and glow.
    @State private var phase: Double = 0

    // 30fps while swimming; slow enough to read as calm, not frantic.
    private let tick = Timer.publish(every: 1.0 / 30.0, on: .main, in: .common).autoconnect()

    // The whale's own bounds inside the wordmark viewBox.
    private static let bounds = CGRect(x: -0.09, y: 1.72, width: 26.90, height: 19.77)

    init(size: CGFloat = 16,
         color: Color = TerminalColors.brand,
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
                var path = Path()
                path.move(to: CGPoint(x: 26.5174, y: 3.39471))
                path.addCurve(to: CGPoint(x: 25.9487, y: 3.6535), control1: CGPoint(x: 26.2350, y: 3.2567), control2: CGPoint(x: 26.1137, y: 3.5201))
                path.addCurve(to: CGPoint(x: 25.7969, y: 3.8047), control1: CGPoint(x: 25.8923, y: 3.6966), control2: CGPoint(x: 25.8446, y: 3.7529))
                path.addCurve(to: CGPoint(x: 24.2737, y: 4.4999), control1: CGPoint(x: 25.3846, y: 4.2452), control2: CGPoint(x: 24.9027, y: 4.5344))
                path.addCurve(to: CGPoint(x: 21.8735, y: 5.4412), control1: CGPoint(x: 23.3536, y: 4.4481), control2: CGPoint(x: 22.5682, y: 4.7374))
                path.addCurve(to: CGPoint(x: 20.4889, y: 3.7230), control1: CGPoint(x: 21.7258, y: 4.5735), control2: CGPoint(x: 21.2353, y: 4.0554))
                path.addCurve(to: CGPoint(x: 19.4297, y: 3.0020), control1: CGPoint(x: 20.0985, y: 3.5505), control2: CGPoint(x: 19.7034, y: 3.3775))
                path.addCurve(to: CGPoint(x: 19.0910, y: 2.1429), control1: CGPoint(x: 19.2388, y: 2.7346), control2: CGPoint(x: 19.1865, y: 2.4367))
                path.addCurve(to: CGPoint(x: 18.7656, y: 1.7542), control1: CGPoint(x: 19.0301, y: 1.9658), control2: CGPoint(x: 18.9697, y: 1.7847))
                path.addCurve(to: CGPoint(x: 18.3705, y: 2.0607), control1: CGPoint(x: 18.5442, y: 1.7197), control2: CGPoint(x: 18.4574, y: 1.9054))
                path.addCurve(to: CGPoint(x: 17.9019, y: 4.1031), control1: CGPoint(x: 18.0232, y: 2.6955), control2: CGPoint(x: 17.8887, y: 3.3947))
                path.addCurve(to: CGPoint(x: 19.9421, y: 7.8683), control1: CGPoint(x: 17.9324, y: 5.6965), control2: CGPoint(x: 18.6051, y: 6.9656))
                path.addCurve(to: CGPoint(x: 20.0852, y: 8.2266), control1: CGPoint(x: 20.0939, y: 7.9718), control2: CGPoint(x: 20.1330, y: 8.0754))
                path.addCurve(to: CGPoint(x: 19.7903, y: 9.1506), control1: CGPoint(x: 19.9938, y: 8.5377), control2: CGPoint(x: 19.8857, y: 8.8395))
                path.addCurve(to: CGPoint(x: 19.4257, y: 9.3059), control1: CGPoint(x: 19.7293, y: 9.3490), control2: CGPoint(x: 19.6384, y: 9.3927))
                path.addCurve(to: CGPoint(x: 17.4982, y: 7.9977), control1: CGPoint(x: 18.6920, y: 8.9994), control2: CGPoint(x: 18.0583, y: 8.5457))
                path.addCurve(to: CGPoint(x: 14.6162, y: 5.2687), control1: CGPoint(x: 16.5477, y: 7.0783), control2: CGPoint(x: 15.6881, y: 6.0634))
                path.addCurve(to: CGPoint(x: 13.8521, y: 4.7460), control1: CGPoint(x: 14.3644, y: 5.0830), control2: CGPoint(x: 14.1125, y: 4.9104))
                path.addCurve(to: CGPoint(x: 14.2816, y: 2.7081), control1: CGPoint(x: 12.7584, y: 3.6839), control2: CGPoint(x: 13.9952, y: 2.8116))
                path.addCurve(to: CGPoint(x: 13.4179, y: 2.2332), control1: CGPoint(x: 14.5812, y: 2.6000), control2: CGPoint(x: 14.3857, y: 2.2286))
                path.addCurve(to: CGPoint(x: 10.4359, y: 2.9933), control1: CGPoint(x: 12.4502, y: 2.2372), control2: CGPoint(x: 11.5646, y: 2.5615))
                path.addCurve(to: CGPoint(x: 9.9195, y: 3.1446), control1: CGPoint(x: 10.2708, y: 3.0583), control2: CGPoint(x: 10.0972, y: 3.1055))
                path.addCurve(to: CGPoint(x: 6.7207, y: 3.0324), control1: CGPoint(x: 8.8954, y: 2.9502), control2: CGPoint(x: 7.8316, y: 2.9071))
                path.addCurve(to: CGPoint(x: 1.7295, y: 5.9426), control1: CGPoint(x: 4.6288, y: 3.2653), control2: CGPoint(x: 2.9578, y: 4.2544))
                path.addCurve(to: CGPoint(x: 0.3317, y: 12.6824), control1: CGPoint(x: 0.2540, y: 7.9718), control2: CGPoint(x: -0.0933, y: 10.2777))
                path.addCurve(to: CGPoint(x: 4.0601, y: 18.9558), control1: CGPoint(x: 0.7785, y: 15.2171), control2: CGPoint(x: 2.0722, y: 17.3153))
                path.addCurve(to: CGPoint(x: 11.2047, y: 21.3306), control1: CGPoint(x: 6.1215, y: 20.6567), control2: CGPoint(x: 8.4958, y: 21.4905))
                path.addCurve(to: CGPoint(x: 16.7473, y: 19.2669), control1: CGPoint(x: 12.8498, y: 21.2358), control2: CGPoint(x: 14.6812, y: 21.0155))
                path.addCurve(to: CGPoint(x: 18.7219, y: 19.7074), control1: CGPoint(x: 17.2682, y: 19.5262), control2: CGPoint(x: 17.8151, y: 19.6297))
                path.addCurve(to: CGPoint(x: 20.6143, y: 19.5648), control1: CGPoint(x: 19.4205, y: 19.7723), control2: CGPoint(x: 20.0933, y: 19.6729))
                path.addCurve(to: CGPoint(x: 21.0789, y: 18.4981), control1: CGPoint(x: 21.4302, y: 19.3923), control2: CGPoint(x: 21.3739, y: 18.6367))
                path.addCurve(to: CGPoint(x: 18.7351, y: 17.4706), control1: CGPoint(x: 18.6874, y: 17.3843), control2: CGPoint(x: 19.2124, y: 17.8374))
                path.addCurve(to: CGPoint(x: 22.3790, y: 9.9982), control1: CGPoint(x: 19.9501, y: 16.0330), control2: CGPoint(x: 21.8063, y: 13.4776))
                path.addCurve(to: CGPoint(x: 22.4986, y: 8.7619), control1: CGPoint(x: 22.4353, y: 9.6141), control2: CGPoint(x: 22.5072, y: 9.0730))
                path.addCurve(to: CGPoint(x: 22.7545, y: 8.4767), control1: CGPoint(x: 22.4940, y: 8.5722), control2: CGPoint(x: 22.5377, y: 8.4986))
                path.addCurve(to: CGPoint(x: 24.4692, y: 7.9500), control1: CGPoint(x: 23.3536, y: 8.4077), control2: CGPoint(x: 23.9350, y: 8.2438))
                path.addCurve(to: CGPoint(x: 26.7911, y: 4.0468), control1: CGPoint(x: 26.0188, y: 7.1036), control2: CGPoint(x: 26.6439, y: 5.7132))
                path.addCurve(to: CGPoint(x: 26.5174, y: 3.3947), control1: CGPoint(x: 26.8129, y: 3.7920), control2: CGPoint(x: 26.7865, y: 3.5287))
                path.closeSubpath()
                path.move(to: CGPoint(x: 13.0143, y: 18.3946))
                path.addCurve(to: CGPoint(x: 9.1082, y: 15.9985), control1: CGPoint(x: 10.6964, y: 16.5724), control2: CGPoint(x: 9.5722, y: 15.9726))
                path.addCurve(to: CGPoint(x: 8.8477, y: 16.8449), control1: CGPoint(x: 8.6740, y: 16.0244), control2: CGPoint(x: 8.7522, y: 16.5212))
                path.addCurve(to: CGPoint(x: 9.2600, y: 17.6655), control1: CGPoint(x: 8.9477, y: 17.1646), control2: CGPoint(x: 9.0777, y: 17.3849))
                path.addCurve(to: CGPoint(x: 9.1340, y: 18.3348), control1: CGPoint(x: 9.3859, y: 17.8512), control2: CGPoint(x: 9.4727, y: 18.1272))
                path.addCurve(to: CGPoint(x: 7.0289, y: 18.1491), control1: CGPoint(x: 8.3877, y: 18.7965), control2: CGPoint(x: 7.0899, y: 18.1796))
                path.addCurve(to: CGPoint(x: 3.3655, y: 14.4793), control1: CGPoint(x: 5.5183, y: 17.2595), control2: CGPoint(x: 4.2556, y: 16.0853))
                path.addCurve(to: CGPoint(x: 1.9245, y: 9.5054), control1: CGPoint(x: 2.5058, y: 12.9337), control2: CGPoint(x: 2.0067, y: 11.2753))
                path.addCurve(to: CGPoint(x: 2.4541, y: 8.8493), control1: CGPoint(x: 1.9026, y: 9.0782), control2: CGPoint(x: 2.0286, y: 8.9269))
                path.addCurve(to: CGPoint(x: 4.1509, y: 8.8062), control1: CGPoint(x: 3.0141, y: 8.7458), control2: CGPoint(x: 3.5914, y: 8.7240))
                path.addCurve(to: CGPoint(x: 10.2185, y: 11.8848), control1: CGPoint(x: 6.5166, y: 9.1518), control2: CGPoint(x: 8.5303, y: 10.2092))
                path.addCurve(to: CGPoint(x: 12.6623, y: 15.0929), control1: CGPoint(x: 11.1822, y: 12.8388), control2: CGPoint(x: 11.9114, y: 13.9790))
                path.addCurve(to: CGPoint(x: 15.4144, y: 18.3268), control1: CGPoint(x: 13.4610, y: 16.2757), control2: CGPoint(x: 14.3201, y: 17.4027))
                path.addCurve(to: CGPoint(x: 16.4040, y: 19.0783), control1: CGPoint(x: 15.8008, y: 18.6505), control2: CGPoint(x: 16.1090, y: 18.8966))
                path.addCurve(to: CGPoint(x: 13.0143, y: 18.3958), control1: CGPoint(x: 15.5144, y: 19.1778), control2: CGPoint(x: 14.0297, y: 19.1991))
                path.addLine(to: CGPoint(x: 13.0143, y: 18.3946))
                path.closeSubpath()
                path.move(to: CGPoint(x: 14.1252, y: 11.2489))
                path.addCurve(to: CGPoint(x: 14.4679, y: 10.9079), control1: CGPoint(x: 14.1252, y: 11.0591), control2: CGPoint(x: 14.2770, y: 10.9079))
                path.addCurve(to: CGPoint(x: 14.5852, y: 10.9292), control1: CGPoint(x: 14.5110, y: 10.9079), control2: CGPoint(x: 14.5501, y: 10.9165))
                path.addCurve(to: CGPoint(x: 14.7111, y: 11.0114), control1: CGPoint(x: 14.6329, y: 10.9464), control2: CGPoint(x: 14.6766, y: 10.9723))
                path.addCurve(to: CGPoint(x: 14.8066, y: 11.2489), control1: CGPoint(x: 14.7721, y: 11.0718), control2: CGPoint(x: 14.8066, y: 11.1580))
                path.addCurve(to: CGPoint(x: 14.4639, y: 11.5899), control1: CGPoint(x: 14.8066, y: 11.4386), control2: CGPoint(x: 14.6548, y: 11.5899))
                path.addCurve(to: CGPoint(x: 14.1252, y: 11.2489), control1: CGPoint(x: 14.2730, y: 11.5899), control2: CGPoint(x: 14.1252, y: 11.4386))
                path.closeSubpath()
                path.move(to: CGPoint(x: 17.5759, y: 13.0188))
                path.addCurve(to: CGPoint(x: 16.9203, y: 13.1959), control1: CGPoint(x: 17.3545, y: 13.1096), control2: CGPoint(x: 17.1331, y: 13.1873))
                path.addCurve(to: CGPoint(x: 16.0348, y: 12.9153), control1: CGPoint(x: 16.5903, y: 13.2131), control2: CGPoint(x: 16.2303, y: 13.0791))
                path.addCurve(to: CGPoint(x: 15.4230, y: 12.0734), control1: CGPoint(x: 15.7312, y: 12.6605), control2: CGPoint(x: 15.5139, y: 12.5179))
                path.addCurve(to: CGPoint(x: 15.4402, y: 11.4214), control1: CGPoint(x: 15.3839, y: 11.8837), control2: CGPoint(x: 15.4057, y: 11.5899))
                path.addCurve(to: CGPoint(x: 15.1757, y: 10.6140), control1: CGPoint(x: 15.5185, y: 11.0585), control2: CGPoint(x: 15.4316, y: 10.8257))
                path.addCurve(to: CGPoint(x: 14.4115, y: 10.3938), control1: CGPoint(x: 14.9676, y: 10.4415), control2: CGPoint(x: 14.7025, y: 10.3938))
                path.addCurve(to: CGPoint(x: 14.1292, y: 10.3076), control1: CGPoint(x: 14.3029, y: 10.3938), control2: CGPoint(x: 14.2034, y: 10.3461))
                path.addCurve(to: CGPoint(x: 14.0033, y: 9.9102), control1: CGPoint(x: 14.0079, y: 10.2472), control2: CGPoint(x: 13.9078, y: 10.0960))
                path.addCurve(to: CGPoint(x: 14.2160, y: 9.6773), control1: CGPoint(x: 14.0338, y: 9.8498), control2: CGPoint(x: 14.1815, y: 9.7032))
                path.addCurve(to: CGPoint(x: 15.4880, y: 9.6946), control1: CGPoint(x: 14.6111, y: 9.4525), control2: CGPoint(x: 15.0665, y: 9.5261))
                path.addCurve(to: CGPoint(x: 16.5989, y: 10.5623), control1: CGPoint(x: 15.8784, y: 9.8544), control2: CGPoint(x: 16.1740, y: 10.1477))
                path.addCurve(to: CGPoint(x: 17.3585, y: 11.5772), control1: CGPoint(x: 17.0330, y: 11.0631), control2: CGPoint(x: 17.1112, y: 11.2011))
                path.addCurve(to: CGPoint(x: 17.8536, y: 12.5185), control1: CGPoint(x: 17.5540, y: 11.8710), control2: CGPoint(x: 17.7317, y: 12.1729))
                path.addCurve(to: CGPoint(x: 17.5759, y: 13.0188), control1: CGPoint(x: 17.9272, y: 12.7341), control2: CGPoint(x: 17.8317, y: 12.9107))
                path.closeSubpath()

                // Normalise the whale's bounds into the icon box, letting the aspect
                // ratio decide the fit so the mark never stretches.
                let box = Self.bounds
                let fit = min(canvasSize.width / box.width, canvasSize.height / box.height)
                let wave = sin(effectivePhase * 2 * .pi)
                let bob = animated ? wave * (size * 0.08) : 0
                let breathe = animated ? 1 + 0.08 * wave : 1
                let cx = canvasSize.width / 2
                let cy = canvasSize.height / 2

                let transform = CGAffineTransform(translationX: cx, y: cy + bob)
                    .scaledBy(x: fit * breathe, y: fit * breathe)
                    .translatedBy(x: -(box.midX), y: -(box.midY))

                context.fill(path.applying(transform), with: .color(color))

                // A sheen sweeping across the mark while working: a brighter copy
                // clipped to the mark and shifted horizontally each cycle.
                if animated {
                    let sweep = CGRect(x: canvasSize.width * (effectivePhase * 1.6 - 0.3),
                                       y: 0,
                                       width: canvasSize.width * 0.35,
                                       height: canvasSize.height)
                    var sheenContext = context
                    sheenContext.clip(to: path.applying(transform))
                    sheenContext.fill(Path(sweep), with: .linearGradient(
                        Gradient(colors: [color.opacity(0.0), .white.opacity(0.45), color.opacity(0.0)]),
                        startPoint: CGPoint(x: sweep.minX, y: 0),
                        endPoint: CGPoint(x: sweep.maxX, y: 0)
                    ))
                }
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
