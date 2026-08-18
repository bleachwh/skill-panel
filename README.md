# Skill Panel

本地 Skill 管理面板，面向 Codex 与 WorkBuddy。它只在你的电脑上扫描、整理和维护 `SKILL.md`，不会上传 Skill 内容、Token、Cookie 或 API Key。

![License](https://img.shields.io/badge/license-MIT-0e8278)
![Node](https://img.shields.io/badge/node-20%2B-0e8278)

## 能做什么

- 分项目管理：`CODEX` 与 `WorkBuddy` 独立扫描、筛选、备份和操作日志。
- 健康检查：识别缺失 metadata、YAML 解析异常和不规范的 `SKILL.md`。
- 安全修复：先预览差异、二次确认、自动备份，再修复可安全处理的 YAML 标量。
- 实际禁用：将 `SKILL.md` 改名为 `SKILL.md.disabled`；重新启用时恢复原文件名。
- 管理体验：搜索、分类、状态筛选、排序、舒适/紧凑密度、分页与重复 Skill 提示。
- 本地维护：检查 git 远端更新、隔离备份、打开目录、持久化维护日志。
- 自定义目录：通过面板的“扫描目录设置”给任一项目加入额外 Skill 根目录。
- 响应式界面：桌面三栏、笔记本两栏和手机单列都可使用。

## 默认扫描目录

| 项目 | 默认目录 |
| --- | --- |
| CODEX | `%USERPROFILE%\.codex\skills`、`%USERPROFILE%\.agents\skills`、`%USERPROFILE%\AppData\Local\hermes\skills` |
| WorkBuddy | `%USERPROFILE%\.workbuddy\skills` |

缺少某个目录不是错误，面板会显示为空。额外目录保存在 `%USERPROFILE%\.skill-panel\config.json`，不会写入仓库。

## 快速开始（Windows）

前提：Node.js 20 或更高版本。

```powershell
git clone https://github.com/bleachwh/skill-panel.git
cd skill-panel
npm install
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install-local.ps1
```

安装脚本会在桌面创建快捷方式。之后双击快捷方式，或执行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start-skill-panel.ps1
```

面板默认在 [http://127.0.0.1:4178/](http://127.0.0.1:4178/) 打开。启动脚本会先构建前端，再以单个本地服务提供界面和 API。

## 开发与验证

```powershell
npm run dev       # Vite + API 开发模式
npm run check     # 语法检查、单测、生产构建
npm audit --omit=dev
```

## 安全边界

- 服务只监听 `127.0.0.1`，不暴露到局域网。
- 修复、备份、启用/禁用和设置目录等写操作需要面板专用请求头；普通跨站表单无法触发这些操作。
- Fix 会先显示 YAML 预览并要求确认，写入前会生成同目录备份。
- 禁用不会删除文件，只会把 `SKILL.md` 改为 `SKILL.md.disabled`。不同 Agent 的重新加载时机由其自身决定。
- 备份互相隔离：Codex 为 `%USERPROFILE%\.codex\skill-panel\backups`，WorkBuddy 为 `%USERPROFILE%\.workbuddy\skill-panel\backups`。
- 维护日志与目录配置只保存在 `%USERPROFILE%\.skill-panel`。

## API

所有读取 API 可直接在本机使用。修改本机文件的 API 需要 `x-skill-panel-request: 1` 请求头。

```text
GET    /api/health
GET    /api/projects
GET    /api/projects/:projectId/skills
GET    /api/projects/:projectId/skills/:id/fix-preview
GET    /api/projects/:projectId/activity
GET    /api/settings
POST   /api/projects/:projectId/skills/:id/check-update
POST   /api/projects/:projectId/skills/:id/fix
POST   /api/projects/:projectId/skills/:id/backup
POST   /api/projects/:projectId/skills/:id/toggle-disabled
POST   /api/projects/:projectId/skills/:id/open
POST   /api/settings/roots
DELETE /api/settings/roots
```

## 发布朋友分发包

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\create-share-package.ps1
```

生成 `release/skill-panel-local.zip`。压缩包不包含本机 Skill、备份、日志、配置、`node_modules` 或构建缓存。

## 贡献

请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请不要公开提交 Issue，先私下联系维护者。

## License

[MIT](LICENSE)
