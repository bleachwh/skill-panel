# Skill Panel 本地运行说明

这是一个本地 Skill 管理面板，只读取你电脑上的 Skill 目录：

- `%USERPROFILE%\.codex\skills`
- `%USERPROFILE%\.agents\skills`
- `%USERPROFILE%\AppData\Local\hermes\skills`

## 首次安装

1. 安装 Node.js LTS：https://nodejs.org/
2. 解压 `skill-panel-local.zip`
3. 右键 `install-local.ps1`，选择“使用 PowerShell 运行”
4. 浏览器会自动打开：http://127.0.0.1:4177/

安装脚本会自动执行 `npm install`，并在桌面创建 `Skill Panel` 快捷方式。

## 下次启动

双击桌面的 `Skill Panel` 快捷方式即可。

## 常用功能

- 搜索：按 `Ctrl K`
- 暗黑模式：点击顶部月亮/太阳按钮
- 检查更新：只对有 git remote 来源的 Skill 可自动判断
- 修复：当前主要修复 `SKILL.md` 顶部 YAML 元数据问题
- 备份：备份到 `%USERPROFILE%\.codex\skill-panel\backups`
- 禁用：通过 `.disabled` 标记禁用，不会删除 Skill

## 注意

这个面板不会携带发送者电脑上的 Skills。朋友看到的是自己电脑上的本地 Skills。

