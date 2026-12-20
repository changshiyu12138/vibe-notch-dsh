# 安装状态与续接说明

## 已完成
- 桥接插件：`dsh-plugin/`（Cordis bundle）
- 已装进 profile：符号链接 + `cordis.patch.yml` 条目
- 应用已编译：`build/DerivedData/Build/Products/Debug/Vibe Notch.app`
- 全部测试通过（离线 17 项 + 真机审批往返）

## 重启 DSH 后的验证步骤
1. 确认应用在跑：`ls /tmp/claude-island.sock`
2. 看桥接日志：`tail -f ~/Library/Logs/VibeNotchDSH/bridge.log`
   - 应该出现 `bridge loaded (wire 1, ...)` —— 且时间戳在你重启之后
3. 在 DSH 里跑任意带工具调用的对话，岛屿应出现会话卡片
4. 触发一次需要审批的操作，岛屿应弹出 Allow/Deny

## 如果出问题
回退：
```bash
cd ~/.dsh/profiles/desktop
rm node_modules/vibenotch-dsh-bridge
# 从备份恢复配置
ls cordis.patch.yml.bak-vibenotch-* | tail -1
```
