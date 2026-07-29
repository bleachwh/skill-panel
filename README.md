# Skill Panel

Skill Panel 是一个运行在本机的 Skill 管理面板，用来扫描、分类和维护本地 Codex / Agent / Hermes Skills。

它适合想用可视化方式管理 `SKILL.md` 的用户：不用每次翻目录、跑 CLI 或手动检查 YAML 元数据，打开浏览器就能看到本机已安装的 Skill 清单、功能详情、使用方法、健康状态和常用维护操作。

## 功能特性

- 本地扫描 Skill：自动读取 `.codex/skills`、`.agents/skills`、Hermes skills 目录。
- 中文功能详情：根据 `description` 和正文摘要生成更容易阅读的中文说明。
- 分类管理：内置视频动效、文案写作、图像视觉、前端与 UI、Figma 设计、开发协作、数据与数据库、采集研究、自动化集成、其他工具。
- 不常用 Skill 清单：按健康状态、分类识别、更新时间等信息归纳低频维护项。
- Skill 详情页：展示功能详情、使用方法、文件信息和操作结果。
- 健康检查：识别缺失 `SKILL.md`、缺少 metadata、YAML frontmatter 解析失败等问题。
- 一键修复：目前支持安全修复常见 `SKILL.md` YAML frontmatter 问题，例如 `description` 中未加引号的冒号。
- 检查更新：对带有 git remote 来源的 Skill，可查询远端分支 HEAD 是否变化。
- 备份 Skill：复制当前 Skill 到本地备份目录。
- 禁用 / 启用：通过 `.disabled` 标记禁用或恢复 Skill，不删除原文件。
- 打开目录：直接打开当前 Skill 所在文件夹。
- Codex 剩余用量面板：保留额度面板样式；没有官方本地额度接口时不会伪造数据。
- 暗黑模式：支持浅色 / 暗黑主题切换，并保存本地偏好。
- 快捷搜索：按 `Ctrl K` 聚焦搜索框。

## 技术栈

- React
- Vite
- Express
- gray-matter
- lucide-react

## 运行环境

需要安装：

- Node.js LTS
- npm
- Windows PowerShell

当前脚本主要面向 Windows 本地使用。前端和后端都只监听 `127.0.0.1`。

## 快速开始

克隆仓库：

```powershell
git clone https://github.com/bleachwh/skill-panel.git
cd skill-panel
```

安装依赖：

```powershell
npm install
```

启动开发服务：

```powershell
npm run dev
```

打开浏览器：

```text
http://127.0.0.1:4177/
```

API 默认运行在：

```text
http://127.0.0.1:4178/
```

## 一键本地安装

Windows 用户可以直接运行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install-local.ps1
```

这个脚本会：

- 检查 `node` 和 `npm`
- 执行 `npm install`
- 在桌面创建 `Skill Panel` 快捷方式
- 启动面板并打开浏览器

以后双击桌面的 `Skill Panel` 快捷方式即可启动。

## 手动启动

如果不想用桌面快捷方式，也可以运行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start-skill-panel.ps1
```

只启动服务、不自动打开浏览器：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start-skill-panel.ps1 -NoBrowser
```

## 朋友分发包

生成一个干净的 zip 包：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\create-share-package.ps1
```

生成位置：

```text
release/skill-panel-local.zip
```

这个包不会包含：

- `node_modules`
- `dist`
- 日志文件
- 截图文件
- 你本机的 Skill 数据
- 本地备份

朋友解压后运行 `install-local.ps1` 即可。

## 扫描目录

面板默认扫描以下目录：

```text
%USERPROFILE%\.codex\skills
%USERPROFILE%\.agents\skills
%USERPROFILE%\AppData\Local\hermes\skills
```

面板只读取这些目录里的 `SKILL.md` 和文件元信息。它不会把你的 Skill 上传到云端。

## 页面使用说明

### 1. 技能总览

左侧点击 `技能总览` 可以查看全部 Skills。中间列表展示：

- Skill 名称
- 本地路径
- 功能详情
- 分类
- Agent 来源
- 健康状态

鼠标悬浮在功能详情上，可以查看完整说明。

### 2. 分类筛选

左侧分类用于快速定位不同类型的 Skill：

- 视频动效
- 文案写作
- 图像视觉
- 前端与 UI
- Figma 设计
- 开发协作
- 数据与数据库
- 采集研究
- 自动化集成
- 其他工具
- 不常用 Skill

`不常用 Skill` 是一个额外归纳清单，不会改变原始分类。

### 3. 搜索

点击搜索框，或按：

```text
Ctrl K
```

可以按名称、功能详情、分类、Agent、路径搜索。

### 4. 详情页

右侧详情页包含四个 Tab：

- `详情`：功能详情、原始说明、健康状态、路径、来源、更新时间。
- `使用方法`：从 `SKILL.md` 中提取用法说明；如果没有明确写法，会生成基础提示词。
- `文件`：展示 `SKILL.md` 路径、所在目录、文件数。
- `日志`：展示当前页面中的操作结果。

### 5. 检查更新

点击 `检查更新` 后，面板会尝试读取 Skill 的 git remote 信息。

如果 Skill 是直接复制进来的，或者没有 `.git` / remote 来源，面板会提示无法自动检查。这是正常情况。

### 6. Fix 修复

点击 `Fix 修复` 后，面板会尝试安全修复常见 `SKILL.md` 元数据问题。

当前主要支持：

- YAML frontmatter 解析失败
- `description` 中包含未加引号的冒号
- `name` / `description` 简单字符串需要补引号

修复前会自动创建备份，例如：

```text
SKILL.md.backup-20260729-155314
```

如果问题太复杂，面板会提示需要手动修复，不会强行改文件。

### 7. Disable 禁用 / Enable 启用

点击 `Disable 禁用` 会在 Skill 目录下创建：

```text
.disabled
```

再次点击 `Enable 启用` 会移除这个标记。

这个操作不会删除 Skill，也不会移动目录。

### 8. Backup 备份

点击 `Backup 备份` 会复制当前 Skill 到：

```text
%USERPROFILE%\.codex\skill-panel\backups
```

备份目录会带时间戳，方便回滚。

### 9. Open 打开目录

点击 `Open 打开目录` 会调用系统文件管理器打开当前 Skill 文件夹。

### 10. 暗黑模式

点击顶部月亮 / 太阳按钮可以切换浅色和暗黑模式。

主题设置会保存到浏览器 `localStorage`。

## Codex 剩余用量说明

面板中有一个 `剩余用量` 区域，但目前没有读取 Codex 官方实时额度的本地接口。

因此默认情况下，它会显示 `暂未接入`，不会伪造百分比、重置日期或套餐信息。

如果你想临时手动填入展示数据，可以创建：

```text
%USERPROFILE%\.codex\skill-panel\quota.json
```

示例：

```json
{
  "periodLabel": "1 周",
  "remainingPercent": 89,
  "resetDate": "8月5日",
  "resetLabel": "2次可用重置",
  "planLabel": "升级至 Pro"
}
```

这只是本地展示值，不代表官方账号额度。

## 常用命令

安装依赖：

```powershell
npm install
```

开发模式：

```powershell
npm run dev
```

只启动 API：

```powershell
npm run api
```

只启动前端：

```powershell
npm run ui
```

构建检查：

```powershell
npm run build
```

## API 概览

```text
GET  /api/skills
GET  /api/skills/:id
GET  /api/codex-usage
GET  /api/codex-quota
POST /api/skills/:id/check-update
POST /api/skills/:id/fix
POST /api/skills/:id/backup
POST /api/skills/:id/toggle-disabled
POST /api/skills/:id/open
```

## 安全边界

- 面板只在本地运行。
- 默认监听 `127.0.0.1`，不会暴露到局域网。
- 不会上传本机 Skill 内容。
- 不会读取 API Key、Cookie、Token 等敏感凭据。
- 禁用操作只写 `.disabled` 标记。
- 修复操作会先备份，再修改 `SKILL.md`。

## 已知限制

- `安装 Skill` 入口目前还在规划中，尚未接入仓库预检和安全安装流程。
- 检查更新依赖 git remote；没有来源记录的 Skill 无法自动判断远端更新。
- Codex 剩余用量没有官方本地接口时只能显示占位或本地配置值。
- 当前脚本优先支持 Windows。

## 建议升级方向

- 安装 Skill 向导：输入 GitHub 地址、预检、检测重名、确认安装。
- 批量操作：批量备份、批量禁用、批量检查更新。
- 持久化操作日志：记录每次修复、备份、禁用、检查更新。
- 更新差异预览：先展示远端差异，再决定是否升级。
- 自定义扫描目录：允许用户在面板里新增 Skill 根目录。

