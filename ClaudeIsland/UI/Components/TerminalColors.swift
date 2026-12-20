//
//  TerminalColors.swift
//  ClaudeIsland
//
//  Color palette for terminal-style UI
//

import SwiftUI

struct TerminalColors {
    /// Official DeepSeek brand blue (#4D6BFE).
    ///
    /// Upstream used Claude's orange (#D97857) as the accent throughout the UI.
    /// This build is branded for DeepSeek, so every accent that stood in for
    /// "the agent is working" now uses this value instead. Keep it as the single
    /// source of truth: `DeepSeekMarkIcon`, the spinner and the status colours
    /// all reference it rather than hard-coding their own.
    static let brand = Color(red: 77/255, green: 107/255, blue: 254/255)

    /// A lighter tint of `brand`, for text and glows on dark surfaces.
    static let brandLight = Color(red: 0.47, green: 0.59, blue: 1.0)

    /// "Needs you now" state (a pending approval).
    ///
    /// Deliberately NOT the brand blue: blue already means "working normally",
    /// so a second blue for "blocked on you" would be indistinguishable at icon
    /// size. This is a warm amber chosen to sit next to #4D6BFE instead of
    /// Claude's original salmon (#D97857), which read as off-brand here.
    static let attention = Color(red: 1.0, green: 0.68, blue: 0.24)

    static let green = Color(red: 0.4, green: 0.75, blue: 0.45)
    static let amber = Color(red: 1.0, green: 0.7, blue: 0.0)
    static let red = Color(red: 1.0, green: 0.3, blue: 0.3)
    static let cyan = Color(red: 0.0, green: 0.8, blue: 0.8)
    static let blue = Color(red: 0.4, green: 0.6, blue: 1.0)
    static let magenta = Color(red: 0.8, green: 0.4, blue: 0.8)
    static let dim = Color.white.opacity(0.4)
    static let dimmer = Color.white.opacity(0.2)
    static let prompt = brand  // was Claude orange (#d97857)
    static let background = Color.white.opacity(0.05)
    static let backgroundHover = Color.white.opacity(0.1)
}
