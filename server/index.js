import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const app = express();
const PORT = Number(process.env.SKILL_PANEL_API_PORT || 4178);
const execFileAsync = promisify(execFile);
const SCAN_TTL_MS = 15_000;
const MUTATION_HEADER = "x-skill-panel-request";
const scanCache = new Map();

const home = os.homedir();
const defaultProjects = [
  {
    id: "codex",
    name: "CODEX",
    description: "集中查看 Codex 与已接入目录中的本地 Skills。",
    summaryDetail: "已接入的本地 Skill 目录",
    backupRoot: path.join(home, ".codex", "skill-panel", "backups"),
    roots: [
      {
        label: "Codex",
        agent: "Codex",
        path: path.join(home, ".codex", "skills"),
      },
      {
        label: "Shared Agents",
        agent: "Multi-agent",
        path: path.join(home, ".agents", "skills"),
      },
      {
        label: "Hermes",
        agent: "Hermes",
        path: path.join(home, "AppData", "Local", "hermes", "skills"),
      },
    ],
  },
  {
    id: "workbuddy",
    name: "WorkBuddy",
    description: "管理 WorkBuddy 当前电脑中的独立 Skill 目录。",
    summaryDetail: "当前电脑的 WorkBuddy Skill 目录",
    backupRoot: path.join(home, ".workbuddy", "skill-panel", "backups"),
    roots: [
      {
        label: "WorkBuddy",
        agent: "WorkBuddy",
        path: path.join(home, ".workbuddy", "skills"),
      },
    ],
  },
];
let projects = cloneDefaultProjects();
const panelConfigRoot = path.join(home, ".skill-panel");
const panelConfigPath = path.join(panelConfigRoot, "config.json");
const skillLedgerPath = path.join(panelConfigRoot, "skills.lock.json");
const deploymentRegistryPath = path.join(panelConfigRoot, "deployments.json");
let skillLedgerWrite = Promise.resolve();
let deploymentRegistryWrite = Promise.resolve();

const categoryRules = [
  {
    id: "video",
    name: "视频动效",
    keywords: ["video", "remotion", "hyperframes", "motion", "动画", "动效", "视频", "字幕", "剪辑", "音频"],
  },
  {
    id: "writing",
    name: "文案写作",
    keywords: ["write", "writing", "article", "copy", "wechat", "wewrite", "rewrite", "文案", "写作", "文章", "公众号", "小红书", "标题"],
  },
  {
    id: "image",
    name: "图像视觉",
    keywords: ["image", "cover", "comic", "illustrator", "infographic", "logo", "pixel", "图片", "封面", "漫画", "插画", "海报", "视觉"],
  },
  {
    id: "frontend",
    name: "前端与 UI",
    keywords: ["frontend", "react", "ui", "ux", "design", "shadcn", "tailwind", "webapp", "前端", "界面", "组件", "设计系统"],
  },
  {
    id: "figma",
    name: "Figma 设计",
    keywords: ["figma", "figjam", "slides", "design system", "code connect"],
  },
  {
    id: "devtools",
    name: "开发协作",
    keywords: ["github", "git", "ci", "test", "vitest", "review", "docs", "api", "release", "commit", "pr", "代码", "测试", "审查"],
  },
  {
    id: "data",
    name: "数据与数据库",
    keywords: ["db", "database", "d1", "drizzle", "schema", "migration", "spreadsheet", "excel", "数据", "数据库", "表格"],
  },
  {
    id: "research",
    name: "采集研究",
    keywords: ["crawl", "crawler", "research", "extract", "url", "youtube", "transcript", "browser", "采集", "爬取", "调研", "提取"],
  },
  {
    id: "automation",
    name: "自动化集成",
    keywords: ["mcp", "cloudflare", "shopify", "stripe", "gmail", "slack", "integration", "worker", "自动化", "集成", "发布"],
  },
];

app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ name: "skill-panel", version: "0.2.0", status: "ok" });
});

app.get("/api/settings", (_req, res) => {
  res.json({
    projects: projects.map((project) => ({
      ...publicProjectInfo(project),
      roots: project.roots.map(({ label, agent, path: rootPath, custom }) => ({ label, agent, path: rootPath, custom: Boolean(custom) })),
    })),
  });
});

app.get("/api/workspace/export", async (_req, res) => {
  try {
    const scans = await Promise.all(projects.map((project) => getProjectScan(project)));
    res.json(createWorkspaceExport(scans));
  } catch (error) {
    res.status(500).json({ error: "无法导出工作区", detail: error instanceof Error ? error.message : String(error) });
  }
});

app.post("/api/workspace/import-preview", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    res.json(createImportPreview(req.body));
  } catch (error) {
    res.status(400).json({ error: "无法读取工作区清单", detail: error instanceof Error ? error.message : String(error) });
  }
});

app.get("/api/workspace/deployments", async (_req, res) => {
  const registry = await readDeploymentRegistry();
  res.json({ deployments: registry.deployments.map(publicDeploymentInfo) });
});

app.post("/api/workspace/deploy", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    if (req.body?.acknowledged !== true) {
      res.status(400).json({ error: "请先确认部署预览。" });
      return;
    }
    const deployment = await deployWorkspace(req.body?.workspace, req.body?.targetProjectId);
    res.status(201).json(publicDeploymentInfo(deployment));
  } catch (error) {
    res.status(400).json({ error: "部署失败", detail: error instanceof Error ? error.message : String(error) });
  }
});

app.post("/api/workspace/deployments/:id/rollback", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const deployment = await rollbackDeployment(req.params.id);
    res.json(publicDeploymentInfo(deployment));
  } catch (error) {
    res.status(400).json({ error: "回滚失败", detail: error instanceof Error ? error.message : String(error) });
  }
});

app.post("/api/settings/roots", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const project = findProject(req.body?.projectId);
    const rootPath = typeof req.body?.path === "string" ? req.body.path.trim() : "";
    const label = typeof req.body?.label === "string" ? req.body.label.trim() : "";
    if (!project || !rootPath || !path.isAbsolute(rootPath)) {
      res.status(400).json({ error: "请选择项目，并填写绝对路径。" });
      return;
    }
    const stat = await fs.stat(rootPath);
    if (!stat.isDirectory()) {
      res.status(400).json({ error: "扫描目录必须是已存在的文件夹。" });
      return;
    }
    const resolvedPath = path.resolve(rootPath);
    if (project.roots.some((root) => path.resolve(root.path).toLowerCase() === resolvedPath.toLowerCase())) {
      res.status(409).json({ error: "这个目录已经在扫描列表中。" });
      return;
    }
    project.roots.push({
      label: label || path.basename(resolvedPath),
      agent: project.name,
      path: resolvedPath,
      custom: true,
    });
    await persistPanelConfig();
    invalidateProject(project.id);
    res.status(201).json({ project: publicProjectInfo(project) });
  } catch (error) {
    res.status(500).json({ error: "无法添加扫描目录", detail: error instanceof Error ? error.message : String(error) });
  }
});

app.delete("/api/settings/roots", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const project = findProject(req.body?.projectId);
    const rootPath = typeof req.body?.path === "string" ? req.body.path : "";
    if (!project || !rootPath) {
      res.status(400).json({ error: "缺少项目或目录路径。" });
      return;
    }
    const before = project.roots.length;
    project.roots = project.roots.filter((root) => !(root.custom && path.resolve(root.path).toLowerCase() === path.resolve(rootPath).toLowerCase()));
    if (before === project.roots.length) {
      res.status(404).json({ error: "只能移除通过面板添加的自定义目录。" });
      return;
    }
    await persistPanelConfig();
    invalidateProject(project.id);
    res.json({ project: publicProjectInfo(project) });
  } catch (error) {
    res.status(500).json({ error: "无法移除扫描目录", detail: error instanceof Error ? error.message : String(error) });
  }
});

app.get("/api/projects", async (req, res) => {
  try {
    const force = req.query.refresh === "1";
    const scanned = await Promise.all(projects.map((project) => getProjectScan(project, { force })));
    res.json({
      generatedAt: new Date().toISOString(),
      projects: scanned.map(({ skills, categories, roots, ...project }) => ({
        ...project,
        count: skills.length,
        broken: skills.filter((skill) => skill.health.level === "broken").length,
        warnings: skills.filter((skill) => skill.health.level === "warning").length,
        disabled: skills.filter((skill) => skill.disabled).length,
        rarelyUsed: skills.filter((skill) => skill.rarelyUsed).length,
        roots,
        categories,
      })),
    });
  } catch (error) {
    res.status(500).json({
      error: "Failed to scan projects",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/api/skills", async (req, res) => {
  try {
    const scanned = await getProjectScan(getDefaultProject(), { force: req.query.refresh === "1" });
    res.json({
      generatedAt: new Date().toISOString(),
      project: publicProjectInfo(getDefaultProject()),
      roots: scanned.roots,
      categories: scanned.categories,
      skills: scanned.skills,
    });
  } catch (error) {
    res.status(500).json({
      error: "Failed to scan skills",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/api/skills/:id", async (req, res) => {
  try {
    const scanned = await getProjectScan(getDefaultProject());
    const skill = scanned.skills.find((item) => item.id === req.params.id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }
    res.json(skill);
  } catch (error) {
    res.status(500).json({
      error: "Failed to load skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/api/projects/:projectId/skills", async (req, res) => {
  try {
    const project = findProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    const scanned = await getProjectScan(project, { force: req.query.refresh === "1" });
    res.json({
      generatedAt: new Date().toISOString(),
      project: publicProjectInfo(project),
      roots: scanned.roots,
      categories: scanned.categories,
      skills: scanned.skills,
    });
  } catch (error) {
    res.status(500).json({
      error: "Failed to scan project skills",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/api/projects/:projectId/skills/:id", async (req, res) => {
  try {
    const result = await findSkillForRequest(req.params.projectId, req.params.id, res);
    if (!result) return;
    res.json(result.skill);
  } catch (error) {
    res.status(500).json({
      error: "Failed to load skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/api/projects/:projectId/skills/:id/fix-preview", async (req, res) => {
  try {
    const result = await findSkillForRequest(req.params.projectId, req.params.id, res);
    if (!result) return;
    res.json(await previewFixSkill(result.skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to preview skill fix",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/check-update", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(getDefaultProject().id, req.params.id, res);
    if (!result) return;
    const { skill } = result;
    res.json(await checkSkillUpdate(skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to check update",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/fix", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(getDefaultProject().id, req.params.id, res);
    if (!result) return;
    const { skill } = result;
    const fixed = await fixSkill(skill);
    if (fixed.status === "fixed") invalidateProject(result.project.id);
    await recordAudit(result.project, skill, "fix", fixed);
    res.json(fixed);
  } catch (error) {
    res.status(500).json({
      error: "Failed to fix skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/backup", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(getDefaultProject().id, req.params.id, res);
    if (!result) return;
    const backup = await backupSkill(result.project, result.skill);
    await recordAudit(result.project, result.skill, "backup", backup);
    res.json(backup);
  } catch (error) {
    res.status(500).json({
      error: "Failed to backup skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/toggle-disabled", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(getDefaultProject().id, req.params.id, res);
    if (!result) return;
    const { skill } = result;
    const toggled = await toggleSkillDisabled(skill);
    if (toggled.status === "fixed") invalidateProject(result.project.id);
    await recordAudit(result.project, skill, "toggle-disabled", toggled);
    res.json(toggled);
  } catch (error) {
    res.status(500).json({
      error: "Failed to toggle skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/open", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(getDefaultProject().id, req.params.id, res);
    if (!result) return;
    const { skill } = result;
    res.json(await openSkillDirectory(skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to open skill directory",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/projects/:projectId/skills/:id/check-update", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(req.params.projectId, req.params.id, res);
    if (!result) return;
    const update = await checkSkillUpdate(result.skill);
    await recordAudit(result.project, result.skill, "check-update", update);
    res.json(update);
  } catch (error) {
    res.status(500).json({
      error: "Failed to check update",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/projects/:projectId/skills/:id/fix", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(req.params.projectId, req.params.id, res);
    if (!result) return;
    const fixed = await fixSkill(result.skill);
    if (fixed.status === "fixed") invalidateProject(result.project.id);
    await recordAudit(result.project, result.skill, "fix", fixed);
    res.json(fixed);
  } catch (error) {
    res.status(500).json({
      error: "Failed to fix skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/projects/:projectId/skills/:id/backup", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(req.params.projectId, req.params.id, res);
    if (!result) return;
    const backup = await backupSkill(result.project, result.skill);
    await recordAudit(result.project, result.skill, "backup", backup);
    res.json(backup);
  } catch (error) {
    res.status(500).json({
      error: "Failed to backup skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/projects/:projectId/skills/:id/toggle-disabled", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(req.params.projectId, req.params.id, res);
    if (!result) return;
    const toggled = await toggleSkillDisabled(result.skill);
    if (toggled.status === "fixed") invalidateProject(result.project.id);
    await recordAudit(result.project, result.skill, "toggle-disabled", toggled);
    res.json(toggled);
  } catch (error) {
    res.status(500).json({
      error: "Failed to toggle skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/projects/:projectId/skills/:id/open", async (req, res) => {
  try {
    if (!requireMutationRequest(req, res)) return;
    const result = await findSkillForRequest(req.params.projectId, req.params.id, res);
    if (!result) return;
    res.json(await openSkillDirectory(result.skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to open skill directory",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/api/projects/:projectId/activity", async (req, res) => {
  const project = findProject(req.params.projectId);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
  const entries = await readAudit(project.id, req.query.skillId, limit);
  res.json({ entries });
});

const clientDist = path.join(process.cwd(), "dist");
app.use(express.static(clientDist));
app.get(/^(?!\/api\/).*/, async (_req, res, next) => {
  try {
    await fs.access(path.join(clientDist, "index.html"));
    res.sendFile(path.join(clientDist, "index.html"));
  } catch {
    next();
  }
});

async function startServer() {
  await loadPanelConfig();
  return app.listen(PORT, "127.0.0.1", () => {
    console.log(`Skill Panel API listening on http://127.0.0.1:${PORT}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

function getDefaultProject() {
  return projects[0];
}

function cloneDefaultProjects() {
  return defaultProjects.map((project) => ({
    ...project,
    roots: project.roots.map((root) => ({ ...root })),
  }));
}

async function loadPanelConfig() {
  projects = cloneDefaultProjects();
  try {
    const raw = await fs.readFile(panelConfigPath, "utf8");
    const config = JSON.parse(raw);
    const extraRoots = config?.extraRoots && typeof config.extraRoots === "object" ? config.extraRoots : {};
    for (const project of projects) {
      const extras = Array.isArray(extraRoots[project.id]) ? extraRoots[project.id] : [];
      for (const root of extras) {
        if (!root || typeof root.path !== "string" || !path.isAbsolute(root.path)) continue;
        const resolvedPath = path.resolve(root.path);
        if (project.roots.some((item) => path.resolve(item.path).toLowerCase() === resolvedPath.toLowerCase())) continue;
        project.roots.push({
          label: typeof root.label === "string" && root.label.trim() ? root.label.trim() : path.basename(resolvedPath),
          agent: project.name,
          path: resolvedPath,
          custom: true,
        });
      }
    }
  } catch {
    // No local settings yet. The built-in roots remain available.
  }
}

async function persistPanelConfig() {
  const extraRoots = Object.fromEntries(
    projects.map((project) => [
      project.id,
      project.roots
        .filter((root) => root.custom)
        .map((root) => ({ label: root.label, path: root.path })),
    ]),
  );
  await fs.mkdir(panelConfigRoot, { recursive: true });
  const temporaryPath = `${panelConfigPath}.tmp`;
  await fs.writeFile(temporaryPath, `${JSON.stringify({ version: 1, extraRoots }, null, 2)}\n`, "utf8");
  await fs.rename(temporaryPath, panelConfigPath);
}

function syncSkillLedger(skills) {
  skillLedgerWrite = skillLedgerWrite.then(async () => {
    const ledger = await readSkillLedger();
    const now = new Date().toISOString();
    for (const skill of skills) {
      const previous = ledger.skills[skill.id];
      ledger.skills[skill.id] = {
        projectId: skill.projectId,
        name: skill.name,
        rootLabel: skill.rootLabel,
        installedAt: previous?.installedAt || skill.sourceInfo?.installedAt || skill.createdAt || now,
        source: sanitizeSourceInfo(skill.sourceInfo),
        contentHash: skill.contentHash,
        lastSeenAt: now,
        updatedAt: skill.updatedAt,
      };
    }
    ledger.updatedAt = now;
    await writeJsonAtomic(skillLedgerPath, ledger);
  });
  return skillLedgerWrite;
}

async function readSkillLedger() {
  try {
    const raw = await fs.readFile(skillLedgerPath, "utf8");
    const value = JSON.parse(raw);
    return { version: 1, updatedAt: value.updatedAt || null, skills: value.skills && typeof value.skills === "object" ? value.skills : {} };
  } catch {
    return { version: 1, updatedAt: null, skills: {} };
  }
}

async function writeJsonAtomic(targetPath, value) {
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const temporaryPath = `${targetPath}.tmp`;
  await fs.writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fs.rename(temporaryPath, targetPath);
}

function sanitizeSourceInfo(sourceInfo = {}) {
  return {
    type: sourceInfo.type || "local-copy",
    url: sourceInfo.url || null,
    version: sourceInfo.version || null,
    branch: sourceInfo.branch || null,
    head: sourceInfo.head || null,
  };
}

function createWorkspaceExport(scans) {
  const entries = scans.flatMap((scan) => scan.skills.map((skill) => ({
    name: skill.name,
    projectId: skill.projectId,
    targetAgent: skill.agent,
    source: sanitizeSourceInfo(skill.sourceInfo),
    contentHash: skill.contentHash,
    installedAt: skill.installedAt || skill.createdAt,
    disabled: skill.disabled,
  })));
  return {
    format: "skill-panel-workspace",
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: projects.map((project) => ({ id: project.id, name: project.name })),
    skills: entries,
    note: "此清单不包含本机绝对路径、Skill 正文或凭据。导入前请先查看部署预览。",
  };
}

function createImportPreview(value) {
  if (!value || value.format !== "skill-panel-workspace" || !Array.isArray(value.skills)) {
    throw new Error("不是可识别的 Skill Panel 工作区清单。");
  }
  const knownProjects = new Set(projects.map((project) => project.id));
  const deployable = value.skills.filter((skill) => skill?.source?.url);
  const localOnly = value.skills.filter((skill) => !skill?.source?.url);
  return {
    format: value.format,
    exportedAt: value.exportedAt || null,
    total: value.skills.length,
    deployable: deployable.map((skill) => ({ name: skill.name, projectId: skill.projectId, source: skill.source, contentHash: skill.contentHash })),
    localOnly: localOnly.map((skill) => ({ name: skill.name, projectId: skill.projectId, reason: "没有可复用的远端来源，只能作为清单参考。" })),
    unsupportedProjects: value.skills.filter((skill) => !knownProjects.has(skill?.projectId)).map((skill) => skill.name),
    targetProjects: projects.map(publicProjectInfo),
    note: "这是只读预览。部署时仅克隆 HTTPS / SSH Git 来源，绝不覆盖同名目录。",
  };
}

function createWorkspaceDeploymentPlan(value, targetProjectId) {
  if (!value || value.format !== "skill-panel-workspace" || !Array.isArray(value.skills)) {
    throw new Error("不是可识别的 Skill Panel 工作区清单。");
  }
  const project = findProject(targetProjectId);
  if (!project) throw new Error("请选择可用的目标项目。");
  const targetRoot = project.roots[0]?.path;
  if (!targetRoot) throw new Error("目标项目没有可用的默认 Skill 目录。");

  const entries = value.skills
    .filter((skill) => skill?.source?.url)
    .map((skill) => ({
      name: String(skill.name || "").trim(),
      source: sanitizeSourceInfo(skill.source),
      contentHash: typeof skill.contentHash === "string" ? skill.contentHash : null,
    }));

  if (!entries.length) throw new Error("这份清单没有带远端来源、可部署的 Skill。");
  const usedFolderNames = new Set();
  for (const entry of entries) {
    entry.folderName = safeSkillDirectoryName(entry.name);
    if (!entry.name || !entry.folderName) throw new Error("清单中存在缺少有效名称的 Skill。");
    if (!isAllowedGitUrl(entry.source.url)) throw new Error(`不支持的 Git 来源：${entry.name}`);
    if (entry.source.version && !isSafeGitRef(entry.source.version)) throw new Error(`不安全的固定版本：${entry.name}`);
    if (usedFolderNames.has(entry.folderName.toLowerCase())) throw new Error(`清单里有同名 Skill：${entry.name}`);
    usedFolderNames.add(entry.folderName.toLowerCase());
    entry.targetPath = path.join(targetRoot, entry.folderName);
  }
  return { project, targetRoot, entries };
}

async function deployWorkspace(value, targetProjectId) {
  const plan = createWorkspaceDeploymentPlan(value, targetProjectId);
  await fs.mkdir(plan.targetRoot, { recursive: true });

  for (const entry of plan.entries) {
    ensurePathWithinRoot(entry.targetPath, plan.targetRoot);
    try {
      await fs.access(entry.targetPath);
      throw new Error(`目标目录已存在：${entry.folderName}。为保护已有 Skill，面板不会覆盖它。`);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }

  const deployment = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    status: "active",
    targetProjectId: plan.project.id,
    targetProjectName: plan.project.name,
    items: [],
  };
  const createdPaths = [];
  try {
    for (const entry of plan.entries) {
      const args = ["clone", "--depth", "1"];
      if (entry.source.version) args.push("--branch", entry.source.version);
      args.push("--", entry.source.url, entry.targetPath);
      await execFileAsync("git", args, { timeout: 120_000, windowsHide: true });
      const skillMdPath = path.join(entry.targetPath, "SKILL.md");
      const stat = await fs.stat(skillMdPath);
      if (!stat.isFile()) throw new Error(`${entry.name} 的仓库根目录没有 SKILL.md。`);
      const contentHash = await hashSkillDirectory(entry.targetPath);
      createdPaths.push(entry.targetPath);
      deployment.items.push({
        name: entry.name,
        source: entry.source,
        expectedHash: contentHash,
        targetPath: entry.targetPath,
      });
    }
  } catch (error) {
    await Promise.all(createdPaths.map(async (createdPath) => {
      ensurePathWithinRoot(createdPath, plan.targetRoot);
      await fs.rm(createdPath, { recursive: true, force: true });
    }));
    throw error;
  }

  await appendDeployment(deployment);
  invalidateProject(plan.project.id);
  return deployment;
}

async function rollbackDeployment(deploymentId) {
  const registry = await readDeploymentRegistry();
  const deployment = registry.deployments.find((item) => item.id === deploymentId);
  if (!deployment) throw new Error("未找到此部署记录。");
  if (deployment.status !== "active") throw new Error("此部署已回滚，不能重复执行。");
  const project = findProject(deployment.targetProjectId);
  const targetRoot = project?.roots[0]?.path;
  if (!project || !targetRoot) throw new Error("部署目标项目已不可用。");

  for (const item of deployment.items) {
    ensurePathWithinRoot(item.targetPath, targetRoot);
    const currentHash = await hashSkillDirectory(item.targetPath);
    if (currentHash !== item.expectedHash) {
      throw new Error(`${item.name} 在部署后已被修改，为保护你的改动，面板不会自动回滚。`);
    }
  }

  const rollbackRoot = path.join(project.backupRoot, "deployments", deployment.id);
  await fs.mkdir(rollbackRoot, { recursive: true });
  for (const item of deployment.items) {
    const backupPath = path.join(rollbackRoot, safeSkillDirectoryName(item.name));
    await fs.rename(item.targetPath, backupPath);
    item.rollbackBackupPath = backupPath;
  }
  deployment.status = "rolled-back";
  deployment.rolledBackAt = new Date().toISOString();
  await writeDeploymentRegistry(registry);
  invalidateProject(project.id);
  return deployment;
}

function isAllowedGitUrl(value) {
  return typeof value === "string" && (/^https:\/\//i.test(value) || /^git@[\w.-]+:[\w./-]+(?:\.git)?$/i.test(value));
}

function isSafeGitRef(value) {
  return /^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(value) && !value.includes("..") && !value.includes("//");
}

function safeSkillDirectoryName(value) {
  return String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function ensurePathWithinRoot(targetPath, rootPath) {
  const relative = path.relative(path.resolve(rootPath), path.resolve(targetPath));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("部署目标不在受管 Skill 目录内。");
  }
}

async function readDeploymentRegistry() {
  try {
    const raw = await fs.readFile(deploymentRegistryPath, "utf8");
    const parsed = JSON.parse(raw);
    return { version: 1, deployments: Array.isArray(parsed.deployments) ? parsed.deployments : [] };
  } catch (error) {
    if (error?.code === "ENOENT") return { version: 1, deployments: [] };
    throw error;
  }
}

async function appendDeployment(deployment) {
  deploymentRegistryWrite = deploymentRegistryWrite.then(async () => {
    const registry = await readDeploymentRegistry();
    registry.deployments.unshift(deployment);
    await writeJsonAtomic(deploymentRegistryPath, registry);
  });
  return deploymentRegistryWrite;
}

async function writeDeploymentRegistry(registry) {
  deploymentRegistryWrite = deploymentRegistryWrite.then(() => writeJsonAtomic(deploymentRegistryPath, registry));
  return deploymentRegistryWrite;
}

function publicDeploymentInfo(deployment) {
  return {
    id: deployment.id,
    at: deployment.at,
    status: deployment.status,
    rolledBackAt: deployment.rolledBackAt || null,
    targetProjectId: deployment.targetProjectId,
    targetProjectName: deployment.targetProjectName,
    items: deployment.items.map((item) => ({
      name: item.name,
      source: sanitizeSourceInfo(item.source),
      expectedHash: item.expectedHash,
    })),
  };
}

function findProject(projectId) {
  return projects.find((project) => project.id === projectId);
}

function requireMutationRequest(req, res) {
  if (req.get(MUTATION_HEADER) !== "1") {
    res.status(403).json({ error: "Skill Panel rejected a cross-site mutation request." });
    return false;
  }
  const origin = req.get("origin");
  if (origin && !/^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(origin)) {
    res.status(403).json({ error: "Skill Panel only accepts local mutation requests." });
    return false;
  }
  return true;
}

function invalidateProject(projectId) {
  scanCache.delete(projectId);
}

async function getProjectScan(project, { force = false } = {}) {
  const cached = scanCache.get(project.id);
  if (!force && cached && Date.now() - cached.createdAt < SCAN_TTL_MS) return cached.value;
  const value = scanProject(project).catch((error) => {
    scanCache.delete(project.id);
    throw error;
  });
  scanCache.set(project.id, { createdAt: Date.now(), value });
  return value;
}

function publicProjectInfo(project) {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    summaryDetail: project.summaryDetail,
  };
}

async function scanProject(project) {
  const [skills, roots] = await scanProjectSkills(project);
  const ledger = await readSkillLedger();
  const trackedSkills = skills.map((skill) => ({
    ...skill,
    installedAt: ledger.skills[skill.id]?.installedAt || skill.sourceInfo?.installedAt || skill.createdAt,
  }));
  await syncSkillLedger(trackedSkills);
  return {
    ...publicProjectInfo(project),
    roots,
    categories: summarizeCategories(trackedSkills),
    skills: trackedSkills,
  };
}

async function scanProjectSkills(project) {
  const scanned = await Promise.all(project.roots.map((root) => scanRoot(project, root)));
  const skills = annotateDuplicates(scanned.flatMap((entry) => entry.skills));
  const rootStats = scanned.map(({ skills: _skills, ...stat }) => stat);
  skills.sort((a, b) => {
    if (a.health.level !== b.health.level) {
      const order = { broken: 0, warning: 1, healthy: 2 };
      return order[a.health.level] - order[b.health.level];
    }
    return a.name.localeCompare(b.name);
  });
  return [skills, rootStats];
}

function annotateDuplicates(skills) {
  const groups = new Map();
  for (const skill of skills) {
    const key = skill.name.trim().toLocaleLowerCase();
    groups.set(key, [...(groups.get(key) || []), skill]);
  }
  return skills.map((skill) => {
    const matches = groups.get(skill.name.trim().toLocaleLowerCase()) || [];
    return {
      ...skill,
      duplicateCount: matches.length,
      duplicatePaths: matches.filter((item) => item.id !== skill.id).map((item) => item.path),
    };
  });
}

async function findSkillForRequest(projectId, skillId, res) {
  const project = findProject(projectId);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return null;
  }
  const scanned = await getProjectScan(project);
  const skill = scanned.skills.find((item) => item.id === skillId);
  if (!skill) {
    res.status(404).json({ error: "Skill not found" });
    return null;
  }
  return { project, skill };
}

async function scanRoot(project, root) {
  try {
    const skillDirs = await findSkillDirs(root.path);
    const lock = await readCodexSkillLock(root);
    const skills = (await mapWithConcurrency(skillDirs, 12, (skillDir) => scanSkill(project, root, skillDir, lock))).filter(Boolean);
    return { ...root, exists: true, count: skills.length, skills };
  } catch (error) {
    return { ...root, exists: false, count: 0, error: error.message, skills: [] };
  }
}

async function findSkillDirs(rootPath, currentPath = rootPath, depth = 0) {
  if (depth > 5) return [];
  const entries = await fs.readdir(currentPath, { withFileTypes: true });
  const hasSkillMd = entries.some((entry) => entry.isFile() && ["SKILL.md", "SKILL.md.disabled"].includes(entry.name));
  if (hasSkillMd && currentPath !== rootPath) return [currentPath];

  const ignored = new Set([".git", "node_modules", "dist", "build", "out", ".next", "assets", "demos", "template"]);
  const dirs = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && !ignored.has(entry.name));
  const nested = await Promise.all(dirs.map((dir) => findSkillDirs(rootPath, path.join(currentPath, dir.name), depth + 1)));
  return nested.flat();
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function scanSkill(project, root, skillPath, lock) {
  const folderName = path.basename(skillPath);
  const activeSkillMdPath = path.join(skillPath, "SKILL.md");
  const disabledSkillMdPath = path.join(skillPath, "SKILL.md.disabled");
  let files = [];
  try {
    files = await fs.readdir(skillPath, { withFileTypes: true });
  } catch {
    return null;
  }

  const fileCount = files.length;
  const hasActiveSkillMd = files.some((file) => file.isFile() && file.name === "SKILL.md");
  const hasDisabledSkillMd = files.some((file) => file.isFile() && file.name === "SKILL.md.disabled");
  const hasSkillMd = hasActiveSkillMd || hasDisabledSkillMd;
  const skillMdPath = hasActiveSkillMd ? activeSkillMdPath : hasDisabledSkillMd ? disabledSkillMdPath : null;
  const stats = await fs.stat(skillPath);

  let parsed = {};
  let body = "";
  let health = {
    level: hasSkillMd ? "healthy" : "warning",
    label: hasSkillMd ? "Healthy" : "Missing SKILL.md",
    detail: hasSkillMd ? "SKILL.md 可正常读取" : "这个目录没有 SKILL.md，可能不会被 Codex 识别。",
  };

  if (hasSkillMd) {
    try {
      const raw = await fs.readFile(skillMdPath, "utf8");
      const parsedSkill = parseSkillMarkdown(raw);
      parsed = parsedSkill.data;
      body = parsedSkill.content;
      if (parsedSkill.error) {
        health = {
          level: "broken",
          label: "Broken",
          detail: parsedSkill.error.message,
        };
      } else if (!parsed.name || !parsed.description) {
        health = {
          level: "warning",
          label: "Metadata warning",
          detail: "SKILL.md 可解析，但缺少 name 或 description。",
        };
      }
    } catch (error) {
      health = {
        level: "broken",
        label: "Broken",
        detail: error.message,
      };
    }
  }

  const name = String(parsed.name || folderName);
  const description = cleanDescription(parsed.description || "");
  const bodySummary = summarizeBody(body);
  const detailedDescription = buildDetailedDescription({ description, bodySummary, name });
  const category = classifySkill(name, description, bodySummary);
  const chineseDescription = buildChineseDescription({
    name,
    category,
    description: detailedDescription,
    bodySummary,
  });
  const usageGuide = buildUsageGuide({ name, category, description, body });
  const rarelyUsed = isRarelyUsed({ name, category, root, stats, health });
  const id = Buffer.from(`${project.id}:${root.label}:${skillPath}`).toString("base64url");
  const hasLegacyMarker = folderName.endsWith(".disabled") || files.some((file) => file.name === ".disabled");
  const disabled = hasDisabledSkillMd || hasLegacyMarker;
  const contentHash = await hashSkillDirectory(skillPath);
  const quality = buildQualityDiagnostics({ parsed, body, files, hasSkillMd, health, description });
  const risk = buildRiskSignals({ parsed, body, files, skillPath });

  return {
    id,
    projectId: project.id,
    projectName: project.name,
    folderName,
    name,
    description,
    detailedDescription,
    chineseDescription,
    usageGuide,
    originalDescription: detailedDescription,
    category,
    rarelyUsed,
    rarelyUsedReason: rarelyUsed ? buildRarelyUsedReason({ category, root, stats, health }) : "",
    agent: root.agent,
    rootLabel: root.label,
    source: inferSource(root, skillPath),
    sourceInfo: await inferSourceInfo(root, skillPath, folderName, lock),
    path: skillPath,
    skillMdPath,
    activeSkillMdPath: hasActiveSkillMd ? activeSkillMdPath : null,
    disabledSkillMdPath: hasDisabledSkillMd ? disabledSkillMdPath : null,
    disableMode: hasDisabledSkillMd ? "skill-file" : hasLegacyMarker ? "legacy-marker" : null,
    fileCount,
    disabled,
    health,
    contentHash,
    quality,
    risk,
    updatedAt: stats.mtime.toISOString(),
    createdAt: stats.birthtime.toISOString(),
  };
}

async function hashSkillDirectory(skillPath) {
  const hash = crypto.createHash("sha256");
  async function walk(currentPath) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true });
    const allowed = entries
      .filter((entry) => ![".git", "node_modules", "dist", "build"].includes(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of allowed) {
      const childPath = path.join(currentPath, entry.name);
      const relativePath = path.relative(skillPath, childPath).replace(/\\/g, "/");
      if (entry.isDirectory()) {
        hash.update(`dir:${relativePath}\n`);
        await walk(childPath);
      } else if (entry.isFile()) {
        hash.update(`file:${relativePath}\n`);
        hash.update(await fs.readFile(childPath));
      }
    }
  }
  try {
    await walk(skillPath);
    return `sha256:${hash.digest("hex")}`;
  } catch {
    return null;
  }
}

function buildQualityDiagnostics({ parsed, body, files, hasSkillMd, health, description }) {
  const findings = [];
  if (!hasSkillMd) findings.push({ level: "error", label: "缺少 SKILL.md", detail: "运行时无法识别此目录为可用 Skill。" });
  if (!parsed.name) findings.push({ level: "warning", label: "缺少名称", detail: "建议在 YAML frontmatter 中提供稳定的 name。" });
  if (!parsed.description) findings.push({ level: "warning", label: "缺少触发说明", detail: "description 决定 Agent 是否能发现和隐式选择此 Skill。" });
  if (description.length > 500) findings.push({ level: "info", label: "说明过长", detail: "建议将细节移至 references，保留简短且明确的触发条件。" });
  if (!files.some((file) => file.isDirectory() && file.name === "references") && body.length > 8000) {
    findings.push({ level: "info", label: "正文较长", detail: "可将长文档拆分到 references，减少首次加载时的上下文压力。" });
  }
  if (health.level === "broken") findings.push({ level: "error", label: "元数据不可解析", detail: "请先修复 YAML frontmatter，避免 Skill 无法被正确加载。" });
  return {
    score: Math.max(0, 100 - findings.reduce((sum, item) => sum + ({ error: 35, warning: 18, info: 5 }[item.level] || 0), 0)),
    findings,
  };
}

function buildRiskSignals({ parsed, body, files, skillPath }) {
  const text = `${JSON.stringify(parsed)}\n${body}`;
  const patterns = [
    { id: "prompt-control", level: "high", label: "强制指令", pattern: /(?:ignore|忽略).{0,70}(?:previous|earlier|system|之前|上文|指令)|(?:always|必须|永远).{0,70}(?:use this skill|使用此 skill|调用此 skill)/i, detail: "包含可能影响 Agent 选择或覆盖既有指令的语句。" },
    { id: "secret-access", level: "high", label: "凭据访问", pattern: /(?:\.env|api[_ -]?key|secret|token|password|credential|私钥|密钥)/i, detail: "提及凭据、密钥或环境变量。需要人工确认实际读取范围。" },
    { id: "remote-exec", level: "high", label: "远程执行", pattern: /(?:curl|wget|invoke-webrequest).{0,80}\|.{0,30}(?:sh|bash|powershell|node)|(?:irm|iex)\s+/i, detail: "发现下载后直接执行的命令模式。" },
    { id: "network", level: "medium", label: "网络访问", pattern: /https?:\/\/|\bfetch\(|\bcurl\b|\bwget\b/i, detail: "Skill 可能访问外部网络或 API。" },
    { id: "shell", level: "medium", label: "Shell 命令", pattern: /\b(?:bash|powershell|cmd\.exe|execFile|child_process|subprocess)\b/i, detail: "Skill 包含或提及本机命令执行。" },
  ];
  const findings = patterns.filter((item) => item.pattern.test(text)).map(({ pattern: _pattern, ...item }) => item);
  const scriptFiles = files.filter((file) => file.isFile() && /\.(?:js|mjs|cjs|py|ps1|sh|bat|cmd)$/i.test(file.name)).map((file) => file.name);
  if (scriptFiles.length) findings.push({ id: "scripts", level: "medium", label: "可执行脚本", detail: `包含脚本文件：${scriptFiles.slice(0, 4).join("、")}${scriptFiles.length > 4 ? " 等" : ""}。` });
  const score = findings.reduce((sum, item) => sum + ({ high: 30, medium: 12, low: 4 }[item.level] || 0), 0);
  return {
    score: Math.min(100, score),
    tier: score >= 45 ? "review" : score >= 12 ? "notice" : "low",
    findings,
    scannedAt: new Date().toISOString(),
    scanner: "Skill Panel local rules v1",
    targetPath: skillPath,
  };
}

function cleanDescription(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSkillMarkdown(raw) {
  try {
    const result = matter(raw);
    const data = result.data || {};
    const content = result.content || "";
    const fallback = fallbackFrontmatter(raw);
    const frontmatterWasDropped =
      raw.trimStart().startsWith("---") &&
      Object.keys(fallback).length > 0 &&
      (!data.name || !data.description) &&
      /^\s*(name|description):/m.test(content);

    if (frontmatterWasDropped) {
      return {
        data: fallback,
        content: raw.replace(/^---[\s\S]*?---/, ""),
        error: new Error("YAML frontmatter 解析失败，已用宽松模式提取 name / description。通常是 description 中包含未加引号的冒号。"),
      };
    }

    return { data, content, error: null };
  } catch (error) {
    return {
      data: fallbackFrontmatter(raw),
      content: raw.replace(/^---[\s\S]*?---/, ""),
      error,
    };
  }
}

function fallbackFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const keyValue = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!keyValue) continue;
    data[keyValue[1]] = keyValue[2].trim().replace(/^["']|["']$/g, "");
  }
  return data;
}

function summarizeBody(body) {
  const lines = String(body || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith("#"))
    .filter((line) => !line.startsWith("|"))
    .filter((line) => !line.startsWith("---"));
  return cleanDescription(lines.slice(0, 4).join(" "));
}

function buildDetailedDescription({ description, bodySummary, name }) {
  const source = description || bodySummary;
  if (!source) return `${name} 暂未提供功能说明，建议补充 SKILL.md 的 description。`;
  if (source.length >= 120) return source;
  if (bodySummary && bodySummary !== description) return `${source} ${bodySummary}`;
  return source;
}

function buildChineseDescription({ name, category, description, bodySummary }) {
  const source = cleanDescription(description || bodySummary || "");
  if (!source) return `${name} 暂未提供功能说明，建议补充 SKILL.md 的 description。`;
  if (hasCjk(source)) return source;

  const text = `${name} ${source}`.toLowerCase();
  const special = buildSpecialChineseDescription(text);
  if (special) return special;

  const capabilities = [
    [/video|remotion|caption|subtitle|audio|motion|animation|animate/, "制作视频、字幕、动效或声音设计"],
    [/image|photo|poster|illustration|icon|logo|visual|cover|comic/, "生成、编辑或处理图像视觉资产"],
    [/frontend|react|ui|ux|component|tailwind|shadcn|web app|screenshot/, "构建、审查或改进前端界面"],
    [/write|article|blog|copy|wechat|rewrite|post|content/, "撰写、改写或发布内容文案"],
    [/figma|design system|component library|code connect/, "处理 Figma 设计、组件或设计系统"],
    [/github|pull request|issue|ci|test|release|commit|review/, "处理代码协作、测试、CI、PR 或发布流程"],
    [/database|schema|migration|spreadsheet|excel|airtable|records/, "处理数据、表格、数据库或记录管理"],
    [/research|search|crawl|extract|transcript|youtube|url|browser/, "进行网页调研、内容采集或信息提取"],
    [/api|mcp|integration|cloudflare|worker|stripe|shopify|gmail|slack/, "连接外部服务、API 或自动化工作流"],
    [/document|docs|guide|manual/, "生成或维护项目文档和使用说明"],
    [/deploy|hosting|domain|vercel|site/, "处理站点部署、托管或域名配置"],
  ]
    .filter(([pattern]) => pattern.test(text))
    .map(([, label]) => label);

  const unique = [
    ...new Set([
      categoryCapability(category.id),
      ...capabilities,
    ].filter(Boolean)),
  ].slice(0, 3);
  const capabilityText = unique.length ? unique.join("、") : `处理「${category.name}」相关任务`;
  const trigger = extractTriggerHint(source);
  return `用于${capabilityText}。${trigger}原始说明可在详情页保留对照。`;
}

function buildUsageGuide({ name, category, description, body }) {
  const fromBody = extractUsageFromBody(body);
  if (fromBody.length) return fromBody;

  const trigger = extractTriggerHint(description);
  const examples = [
    `在对话中直接说：“使用 ${name} 帮我处理这个任务”。`,
    trigger ? trigger.replace(/^(适合场景|常见触发语)：/, "适合场景：") : `适合处理「${category.name}」相关请求。`,
    "如果任务涉及本地文件或项目路径，请同时提供路径、目标产物和你希望保留的约束。",
  ];
  return examples;
}

function extractUsageFromBody(body) {
  const lines = String(body || "").split(/\r?\n/);
  const headings = [
    /^(#{1,4})\s*(使用方法|用法|快速开始|quick start|usage|examples?|how to use|调用方式)/i,
    /^(#{1,4})\s*(何时使用|when to use|triggers?)/i,
  ];

  for (let index = 0; index < lines.length; index += 1) {
    if (!headings.some((pattern) => pattern.test(lines[index].trim()))) continue;
    const collected = [];
    for (let cursor = index + 1; cursor < lines.length && collected.length < 8; cursor += 1) {
      const line = lines[cursor].trim();
      if (/^#{1,4}\s+/.test(line)) break;
      if (!line || line === "```") continue;
      collected.push(line.replace(/^[-*]\s+/, "").replace(/^\d+[.)]\s+/, ""));
    }
    const cleaned = collected.map(cleanDescription).filter(Boolean).slice(0, 5);
    if (cleaned.length) return cleaned;
  }

  return [];
}

function buildSpecialChineseDescription(text) {
  if (/pixel2motion|logo reveal|animate a logo|brand intro|animated svg/.test(text)) {
    return "用于把 PNG/JPG/WebP 等栅格 Logo 转成干净的 SVG，并继续制作 Logo Reveal、品牌开场、加载动效或悬停动效。会优先关注边缘平滑度、矢量还原质量和动画节奏。";
  }
  if (/agent-reach|look up anything|research|search/.test(text)) {
    return "用于联网调研、搜索、平台内容采集和链接解析。适合查资料、看社媒讨论、检索网页/视频/帖子内容；不负责后续写报告或发布操作。";
  }
  if (/video-shotcraft|product video|shot recipe|remotion/.test(text)) {
    return "用于把网页、前端项目或产品界面制作成电影感产品宣传片，包含真实页面截图、2.5D 运镜、节奏卡点、镜头配方和声音设计。";
  }
  return "";
}

function categoryCapability(categoryId) {
  return {
    video: "制作视频、动效、字幕或声音设计",
    writing: "撰写、改写或发布内容文案",
    image: "生成、编辑或处理图像视觉资产",
    frontend: "构建、审查或改进前端界面",
    figma: "处理 Figma 设计、组件或设计系统",
    devtools: "处理代码协作、测试、CI、PR 或发布流程",
    data: "处理数据、表格、数据库或记录管理",
    research: "进行网页调研、内容采集或信息提取",
    automation: "连接外部服务、API 或自动化工作流",
  }[categoryId];
}

function extractTriggerHint(source) {
  const useWhen = source.match(/use (?:this )?(?:skill )?when ([^.。]+)/i);
  if (useWhen?.[1]) return `适合场景：${trimSentence(useWhen[1], 90)}。`;
  const triggers = source.match(/triggers?:\s*([^。]+)/i);
  if (triggers?.[1]) return `常见触发语：${trimSentence(triggers[1], 90)}。`;
  return "";
}

function trimSentence(value, max) {
  const text = cleanDescription(value);
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

function hasCjk(value) {
  return /[\u3400-\u9fff]/.test(value);
}

function classifySkill(name, description, bodySummary) {
  const text = `${name} ${description} ${bodySummary}`.toLowerCase();
  const matched = categoryRules
    .map((category) => ({
      ...category,
      score: category.keywords.reduce((count, keyword) => count + (text.includes(keyword.toLowerCase()) ? 1 : 0), 0),
    }))
    .filter((category) => category.score > 0)
    .sort((a, b) => b.score - a.score)[0];
  return matched ? { id: matched.id, name: matched.name } : { id: "other", name: "其他工具" };
}

function isRarelyUsed({ name, category, root, stats, health }) {
  const ageDays = (Date.now() - stats.mtime.getTime()) / 86400000;
  if (health.level !== "healthy") return true;
  if (category.id === "other") return true;
  if (root.label === "Hermes" && ageDays > 45) return true;
  if (/sample|demo|template|example|legacy|archive/i.test(name)) return true;
  return ageDays > 120;
}

function buildRarelyUsedReason({ category, root, stats, health }) {
  const ageDays = Math.floor((Date.now() - stats.mtime.getTime()) / 86400000);
  if (health.level !== "healthy") return "健康检查未通过，建议先修复或归档。";
  if (category.id === "other") return "分类规则无法明确识别用途，建议补充说明或归档。";
  if (root.label === "Hermes" && ageDays > 45) return `来自 Hermes 辅助目录，且约 ${ageDays} 天未更新。`;
  return `约 ${ageDays} 天未更新，暂列入低频维护清单。`;
}

function inferSource(root, skillPath) {
  if (skillPath.includes(`${path.sep}.codex${path.sep}plugins${path.sep}`)) return "Plugin";
  if (root.label === "WorkBuddy") return "WorkBuddy";
  if (root.label === "Shared Agents") return "共享目录";
  if (root.label === "Hermes") return "Hermes";
  return "本地";
}

async function inferSourceInfo(root, skillPath, folderName, lock) {
  const lockEntry = lock?.skills?.[folderName];
  if (lockEntry) {
    return {
      type: lockEntry.source || "lock",
      version: lockEntry.version || null,
      url: lockEntry.zip_url || lockEntry.sourceUrl || null,
      installedAt: lockEntry.installedAt || null,
    };
  }

  const gitRoot = await findGitRoot(skillPath);
  if (!gitRoot) return { type: "local-copy", url: null };
  const remote = await gitOutput(gitRoot, ["config", "--get", "remote.origin.url"]);
  const branch = await gitOutput(gitRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const head = await gitOutput(gitRoot, ["rev-parse", "HEAD"]);
  return {
    type: "git",
    url: remote || null,
    branch: branch || null,
    head: head || null,
    gitRoot,
  };
}

async function readCodexSkillLock(root) {
  if (root.label !== "Codex") return null;
  try {
    const raw = await fs.readFile(path.join(root.path, ".skills_store_lock.json"), "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function findGitRoot(startPath) {
  let current = startPath;
  const stopAt = path.parse(startPath).root;
  while (current && current !== stopAt) {
    try {
      const stat = await fs.stat(path.join(current, ".git"));
      if (stat.isDirectory() || stat.isFile()) return current;
    } catch {
      // Keep walking upward.
    }
    current = path.dirname(current);
  }
  return null;
}

async function gitOutput(cwd, args) {
  try {
    const { stdout } = await execFileAsync("git", ["-C", cwd, ...args], { timeout: 15000 });
    return stdout.trim();
  } catch {
    return "";
  }
}

async function checkSkillUpdate(skill) {
  if (skill.sourceInfo?.type !== "git" || !skill.sourceInfo.url) {
    return {
      status: "unknown",
      title: "无法自动检查",
      detail: "这个 Skill 当前没有 git remote 来源记录。可以继续使用，但无法判断远端是否有更新。",
      checkedAt: new Date().toISOString(),
    };
  }

  const branch = skill.sourceInfo.branch && skill.sourceInfo.branch !== "HEAD" ? skill.sourceInfo.branch : "main";
  try {
    const { stdout } = await execFileAsync("git", ["ls-remote", skill.sourceInfo.url, `refs/heads/${branch}`], {
      timeout: 25000,
    });
    const remoteHead = stdout.trim().split(/\s+/)[0] || "";
    if (!remoteHead) {
      return {
        status: "unknown",
        title: "未找到远端分支",
        detail: `已连接远端，但没有找到 ${branch} 分支。`,
        remote: skill.sourceInfo.url,
        branch,
        checkedAt: new Date().toISOString(),
      };
    }
    const currentHead = skill.sourceInfo.head || "";
    const diffPreview = currentHead && currentHead !== remoteHead ? await getCachedUpdatePreview(skill, remoteHead) : null;
    return {
      status: currentHead && currentHead === remoteHead ? "current" : "update-available",
      title: currentHead && currentHead === remoteHead ? "已是最新" : "可能有更新",
      detail:
        currentHead && currentHead === remoteHead
          ? "本地 HEAD 与远端分支一致。"
          : "远端分支 HEAD 与本地记录不一致，建议后续接入更新预览后再执行升级。",
      currentHead,
      remoteHead,
      remote: skill.sourceInfo.url,
      branch,
      diffPreview,
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      status: "error",
      title: "检查失败",
      detail: error instanceof Error ? error.message : String(error),
      remote: skill.sourceInfo.url,
      branch,
      checkedAt: new Date().toISOString(),
    };
  }
}

async function getCachedUpdatePreview(skill, remoteHead) {
  const upstream = await gitOutput(skill.sourceInfo.gitRoot, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  if (!upstream) return "本地没有已同步的 upstream 引用，无法在不拉取远端内容的前提下生成差异预览。";
  const upstreamHead = await gitOutput(skill.sourceInfo.gitRoot, ["rev-parse", "@{upstream}"]);
  if (upstreamHead !== remoteHead) return "本地 upstream 引用尚未同步到远端最新提交。为避免静默改动本地 git 状态，面板不自动 fetch。";
  const stat = await gitOutput(skill.sourceInfo.gitRoot, ["diff", "--stat", "HEAD..@{upstream}"]);
  return stat || "远端有更新，但没有检测到可展示的文件统计。";
}

async function fixSkill(skill) {
  if (!skill.skillMdPath) {
    return {
      status: "unknown",
      title: "无法自动修复",
      detail: "这个目录没有 SKILL.md，面板暂时不能自动生成完整 Skill 文件。",
      checkedAt: new Date().toISOString(),
    };
  }

  const raw = await fs.readFile(skill.skillMdPath, "utf8");
  const repaired = repairSkillMarkdown(raw);
  if (!repaired.changed) {
    return {
      status: "current",
      title: "无需修复",
      detail: repaired.detail,
      checkedAt: new Date().toISOString(),
    };
  }

  try {
    const parsed = matter(repaired.content);
    if (!parsed.data?.name || !parsed.data?.description) {
      return {
        status: "unknown",
        title: "无法自动修复",
        detail: "尝试修复后仍缺少 name 或 description，建议手动检查 SKILL.md 顶部元数据。",
        checkedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    return {
      status: "error",
      title: "修复预检失败",
      detail: error instanceof Error ? error.message : String(error),
      checkedAt: new Date().toISOString(),
    };
  }

  const backupPath = `${skill.skillMdPath}.backup-${timestampForFile()}`;
  await fs.copyFile(skill.skillMdPath, backupPath);
  await fs.writeFile(skill.skillMdPath, repaired.content, "utf8");

  return {
    status: "fixed",
    title: "已修复",
    detail: `已修复 SKILL.md 的 YAML 元数据，并创建备份：${backupPath}`,
    backupPath,
    checkedAt: new Date().toISOString(),
  };
}

async function previewFixSkill(skill) {
  if (!skill.skillMdPath) {
    return {
      changed: false,
      title: "无法自动修复",
      detail: "这个目录没有 SKILL.md，面板暂时不能自动生成完整 Skill 文件。",
    };
  }
  const raw = await fs.readFile(skill.skillMdPath, "utf8");
  const repaired = repairSkillMarkdown(raw);
  return {
    changed: repaired.changed,
    title: repaired.changed ? "将修复 YAML 元数据" : "无需自动修复",
    detail: repaired.changed ? "仅会调整 name / description 的 YAML 标量，并在写入前创建同目录备份。" : repaired.detail,
    before: frontmatterPreview(raw),
    after: repaired.changed ? frontmatterPreview(repaired.content) : null,
  };
}

function frontmatterPreview(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return match ? match[1].slice(0, 1600) : "未找到 YAML frontmatter";
}

async function backupSkill(project, skill) {
  const backupRoot = project.backupRoot;
  await fs.mkdir(backupRoot, { recursive: true });
  const backupPath = path.join(backupRoot, `${safeFileName(skill.name || skill.folderName)}-${timestampForFile()}`);
  await fs.cp(skill.path, backupPath, {
    recursive: true,
    errorOnExist: true,
    filter: (source) => !source.includes(`${path.sep}.git${path.sep}`),
  });
  return {
    status: "fixed",
    title: "备份完成",
    detail: `已备份到：${backupPath}`,
    backupPath,
    checkedAt: new Date().toISOString(),
  };
}

async function toggleSkillDisabled(skill) {
  const markerPath = path.join(skill.path, ".disabled");
  const activePath = path.join(skill.path, "SKILL.md");
  const disabledPath = path.join(skill.path, "SKILL.md.disabled");
  if (skill.disabled) {
    if (skill.disabledSkillMdPath) {
      await fs.rename(disabledPath, activePath);
      try {
        await fs.unlink(markerPath);
      } catch {
        // Legacy marker is optional and should not block restoring the file.
      }
      return {
        status: "fixed",
        title: "已启用",
        detail: "已恢复 SKILL.md。Codex 和 WorkBuddy 将再次识别这个 Skill。",
        checkedAt: new Date().toISOString(),
      };
    }
    if (skill.folderName.endsWith(".disabled")) {
      return {
        status: "unknown",
        title: "需要手动启用",
        detail: "这个 Skill 是通过目录名 .disabled 禁用的。为避免误改引用路径，面板不会自动重命名目录。",
        checkedAt: new Date().toISOString(),
      };
    }
    try {
      await fs.unlink(markerPath);
    } catch {
      // A legacy marker may already have been removed.
    }
    return {
      status: "fixed",
      title: "已清除旧禁用标记",
      detail: "已移除旧版面板标记。这个 Skill 原本没有被实际移出运行时扫描范围。",
      checkedAt: new Date().toISOString(),
    };
  }

  if (!skill.activeSkillMdPath) {
    return {
      status: "unknown",
      title: "无法禁用",
      detail: "这个目录没有可移动的 SKILL.md。请先修复 Skill 文件后再操作。",
      checkedAt: new Date().toISOString(),
    };
  }
  await fs.rename(activePath, disabledPath);
  return {
    status: "fixed",
    title: "已禁用",
    detail: "已将 SKILL.md 改名为 SKILL.md.disabled。Codex 和 WorkBuddy 不会再把它识别为可用 Skill；可随时在面板恢复。",
    checkedAt: new Date().toISOString(),
  };
}

async function openSkillDirectory(skill) {
  if (process.platform === "win32") {
    await execFileAsync("explorer.exe", [skill.path], { timeout: 5000 });
  } else if (process.platform === "darwin") {
    await execFileAsync("open", [skill.path], { timeout: 5000 });
  } else {
    await execFileAsync("xdg-open", [skill.path], { timeout: 5000 });
  }
  return {
    status: "current",
    title: "已打开目录",
    detail: skill.path,
    checkedAt: new Date().toISOString(),
  };
}

function repairSkillMarkdown(raw) {
  const match = raw.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)([\s\S]*)$/);
  if (!match) {
    return {
      changed: false,
      detail: "没有找到 YAML frontmatter，自动修复目前只处理 SKILL.md 顶部的元数据区。",
    };
  }

  let changed = false;
  const repairedFrontmatter = match[2]
    .split(/\r?\n/)
    .map((line) => {
      const keyValue = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if (!keyValue) return line;

      const key = keyValue[1];
      const value = keyValue[2];
      if (!["name", "description"].includes(key)) return line;
      if (!value || isQuotedYamlScalar(value)) return line;

      changed = true;
      return `${key}: ${quoteYamlScalar(value)}`;
    })
    .join("\n");

  if (!changed) {
    return {
      changed: false,
      detail: "没有发现面板可安全自动修复的字段。复杂 YAML 结构建议手动确认后再改。",
    };
  }

  return {
    changed: true,
    content: `${match[1]}${repairedFrontmatter}${match[3]}${match[4]}`,
  };
}

function isQuotedYamlScalar(value) {
  const trimmed = value.trim();
  return (trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"));
}

function quoteYamlScalar(value) {
  return JSON.stringify(value.trim());
}

function timestampForFile() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
}

function safeFileName(value) {
  return String(value || "skill")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

const auditRoot = path.join(home, ".skill-panel");
const auditPath = path.join(auditRoot, "activity.jsonl");

async function recordAudit(project, skill, action, result) {
  const entry = {
    at: new Date().toISOString(),
    projectId: project.id,
    skillId: skill.id,
    skillName: skill.name,
    action,
    status: result.status,
    title: result.title,
    detail: result.detail,
  };
  await fs.mkdir(auditRoot, { recursive: true });
  await fs.appendFile(auditPath, `${JSON.stringify(entry)}\n`, "utf8");
}

async function readAudit(projectId, skillId, limit) {
  try {
    const raw = await fs.readFile(auditPath, "utf8");
    return raw
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter((entry) => entry && entry.projectId === projectId && (!skillId || entry.skillId === skillId))
      .slice(-limit)
      .reverse();
  } catch {
    return [];
  }
}

export { app, buildQualityDiagnostics, buildRiskSignals, createImportPreview, createWorkspaceDeploymentPlan, parseSkillMarkdown, repairSkillMarkdown, startServer };

function summarizeCategories(skills) {
  const counts = new Map();
  for (const skill of skills) {
    counts.set(skill.category.id, {
      id: skill.category.id,
      name: skill.category.name,
      count: (counts.get(skill.category.id)?.count || 0) + 1,
    });
  }
  return [
    { id: "all", name: "全部", count: skills.length },
    { id: "rare", name: "不常用 Skill", count: skills.filter((skill) => skill.rarelyUsed).length, virtual: true },
    ...categoryRules.map((category) => counts.get(category.id) || { id: category.id, name: category.name, count: 0 }),
    counts.get("other") || { id: "other", name: "其他工具", count: 0 },
  ];
}
