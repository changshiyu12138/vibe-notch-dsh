# 安装状态与续接说明

## 当前实现
- 桥接插件：`dsh-plugin/`（Cordis bundle），通过 profile 的符号链接加载。
- 应用安装位置：`/Applications/Vibe Notch.app`。
- 一键更新：`./scripts/update-app.sh`。
- Transcript 根目录：`~/.dsh/vibenotch/projects/`；不再读写 `~/.claude`。
- 旧数据迁移：`./scripts/migrate-transcripts.sh`（只移动 `session-*` 条目）。

## 验证
```bash
node test/bridge.test.mjs
node test/transcript.test.mjs
./scripts/update-app.sh
```

修改桥接插件后需要重启 DSH 才会重新加载。应用本身可通过更新脚本自动替换并重启。
