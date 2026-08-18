# Skill Panel 使用说明

这是一个只在本机运行的 Skill 管理工具。它不会携带发送者的 Skill；你打开后看到的是自己电脑上的 Codex 和 WorkBuddy Skills。

## 安装

1. 安装 Node.js 20 或更高版本：https://nodejs.org/
2. 解压 `skill-panel-local.zip`。
3. 右键运行 `install-local.ps1`。
4. 浏览器将打开 `http://127.0.0.1:4177/`。

之后双击桌面的 `Skill Panel` 快捷方式即可启动。

## 使用

- 左侧在 `CODEX` 和 `WorkBuddy` 两个项目间切换；数据、备份和操作记录彼此隔离。
- 使用顶部搜索、状态、排序和密度菜单管理大量 Skill。
- 点击 Skill 查看用途、文件、使用方法和维护日志。
- `Fix 修复` 会先显示修改预览；确认后才会写入，并自动备份。
- `Disable 禁用` 会将 `SKILL.md` 改名为 `SKILL.md.disabled`；再次点击即可恢复。
- 右上角齿轮可以给任意项目添加额外扫描目录。

## 本地数据位置

- 自定义扫描目录与操作日志：`%USERPROFILE%\.skill-panel`
- Codex 备份：`%USERPROFILE%\.codex\skill-panel\backups`
- WorkBuddy 备份：`%USERPROFILE%\.workbuddy\skill-panel\backups`

工具只监听 `127.0.0.1`，不会把任何 Skill 内容上传到网络。
