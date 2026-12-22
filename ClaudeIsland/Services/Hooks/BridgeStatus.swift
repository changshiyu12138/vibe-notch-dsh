//
//  BridgeStatus.swift
//  Vibe Notch (DSH)
//
//  Read-only detection of the DSH bridge plugin.
//
//  The app never installs hooks and never reads or writes Claude Code's
//  configuration. The bridge writes a small log when it loads; its freshness is
//  enough to tell the menu whether the integration is likely running.
//

import Foundation

enum BridgeStatus {
    /// Marker the bridge plugin writes when it loads.
    static var bridgeLogFile: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Logs/VibeNotchDSH/bridge.log")
    }

    /// Whether the bridge has logged activity in the last day.
    static func isActive() -> Bool {
        let fm = FileManager.default
        guard let attrs = try? fm.attributesOfItem(atPath: bridgeLogFile.path),
              let modified = attrs[.modificationDate] as? Date else {
            return false
        }
        return Date().timeIntervalSince(modified) < 86_400
    }
}
