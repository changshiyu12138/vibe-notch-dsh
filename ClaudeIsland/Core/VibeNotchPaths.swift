//
//  VibeNotchPaths.swift
//  Vibe Notch (DSH)
//
//  Single source of truth for the app's private transcript directory.
//
//  The bridge projects DSH events into Claude-shaped JSONL because the existing
//  parser understands that vocabulary, but the files themselves belong to DSH,
//  not Claude Code. Keeping them under ~/.dsh/vibenotch avoids mixing the two
//  products' data and removes the old "Claude Directory" setting entirely.
//

import Foundation

enum VibeNotchPaths {
    /// Root for all Vibe Notch data owned by this DSH integration.
    ///
    /// `VIBENOTCH_DATA_DIR` is an optional escape hatch for tests or advanced
    /// setups. The bridge plugin reads the same variable, so both halves stay
    /// in sync. It must be set in the environment of both DSH and the app.
    static var dataDir: URL {
        let home = FileManager.default.homeDirectoryForCurrentUser
        if let override = Foundation.ProcessInfo.processInfo.environment["VIBENOTCH_DATA_DIR"],
           !override.isEmpty {
            let expanded = (override as NSString).expandingTildeInPath
            return URL(fileURLWithPath: expanded)
        }
        return home.appendingPathComponent(".dsh/vibenotch")
    }

    /// Project transcripts, laid out as `<escaped-cwd>/<session-id>.jsonl`.
    static var projectsDir: URL {
        dataDir.appendingPathComponent("projects")
    }
}
