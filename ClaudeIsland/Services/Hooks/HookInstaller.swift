//
//  HookInstaller.swift
//  ClaudeIsland
//
//  DSH integration replaces the original Claude Code hook installation.
//
//  Upstream Vibe Notch wrote a Python hook script into ~/.claude/hooks and
//  registered it in ~/.claude/settings.json. DSH has no equivalent hook file:
//  session, tool and approval events are delivered to an in-process plugin
//  (`dsh-plugin/`, a Cordis bundle) that speaks the very same Unix-socket wire
//  format this app already listens for.
//
//  So this type no longer mutates any Claude configuration. It reports whether
//  the DSH bridge is present so the menu can explain what to install, and it
//  cleans up hooks that an older Vibe Notch (or upstream ClaudeIsland) left
//  behind in ~/.claude/settings.json.
//

import Foundation

struct HookInstaller {

    /// Marker the bridge plugin writes when it loads, so the app can tell
    /// "bridge installed and running" from "not installed".
    static var bridgeLogFile: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Logs/VibeNotchDSH/bridge.log")
    }

    /// Install is a no-op now: DSH support lives in the bridge plugin.
    /// Kept so existing call sites keep compiling and the menu still reacts.
    static func installIfNeeded() {
        removeLegacyClaudeHooks()
    }

    /// Whether a DSH bridge has logged activity recently.
    ///
    /// A stale log (older than a day) is not treated as installed: it means the
    /// plugin was unloaded from the profile without writing a shutdown record.
    static func isInstalled() -> Bool {
        let file = bridgeLogFile
        let fm = FileManager.default
        guard let attrs = try? fm.attributesOfItem(atPath: file.path),
              let modified = attrs[.modificationDate] as? Date else {
            return false
        }
        return Date().timeIntervalSince(modified) < 86_400
    }

    /// Remove hook entries that upstream Vibe Notch / ClaudeIsland installed in
    /// a Claude Code settings file. Only Claude-Code paths are touched; DSH
    /// configuration is never modified. Safe to call when no such file exists.
    static func removeLegacyClaudeHooks() {
        let hooksDir = ClaudePaths.hooksDir
        let pythonScript = hooksDir.appendingPathComponent("claude-island-state.py")
        let settings = ClaudePaths.settingsFile

        if FileManager.default.fileExists(atPath: pythonScript.path) {
            try? FileManager.default.removeItem(at: pythonScript)
        }

        guard let data = try? Data(contentsOf: settings),
              var json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              var hooks = json["hooks"] as? [String: Any] else {
            return
        }

        for (event, value) in hooks {
            if var entries = value as? [[String: Any]] {
                entries = entries.compactMap { removingClaudeIslandHooks(from: $0) }
                if entries.isEmpty {
                    hooks.removeValue(forKey: event)
                } else {
                    hooks[event] = entries
                }
            }
        }

        if hooks.isEmpty {
            json.removeValue(forKey: "hooks")
        } else {
            json["hooks"] = hooks
        }

        if let updated = try? JSONSerialization.data(
            withJSONObject: json,
            options: [.prettyPrinted, .sortedKeys]
        ) {
            try? updated.write(to: settings)
        }
    }

    /// Backwards-compatible alias for the menu's "uninstall" action: it only
    /// cleans legacy Claude hooks and never removes DSH configuration.
    static func uninstall() {
        removeLegacyClaudeHooks()
    }

    /// Strip a single hook entry that belongs to this app.
    /// - Parameter entry: one entry from a Claude Code `hooks.<Event>` array.
    /// - Returns: the entry without our hook, or nil when nothing else remains.
    private static func removingClaudeIslandHooks(from entry: [String: Any]) -> [String: Any]? {
        guard let entryHooks = entry["hooks"] as? [[String: Any]] else {
            return entry
        }
        let filtered = entryHooks.filter { hook in
            guard let cmd = hook["command"] as? String else { return true }
            return !cmd.contains("claude-island-state.py")
        }
        if filtered.isEmpty {
            return nil
        }
        var updated = entry
        updated["hooks"] = filtered
        return updated
    }
}
