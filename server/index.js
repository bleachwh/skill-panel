import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import matter from "gray-matter";

const app = express();
const PORT = Number(process.env.SKILL_PANEL_API_PORT || 4178);
const execFileAsync = promisify(execFile);

const home = os.homedir();
const roots = [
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
];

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

app.get("/api/skills", async (_req, res) => {
  try {
    const [skills, rootStats] = await scanAllRoots();
    res.json({
      generatedAt: new Date().toISOString(),
      roots: rootStats,
      categories: summarizeCategories(skills),
      skills,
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
    const [skills] = await scanAllRoots();
    const skill = skills.find((item) => item.id === req.params.id);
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

app.get("/api/codex-usage", async (_req, res) => {
  try {
    const [skills, rootStats] = await scanAllRoots();
    const codexSkills = skills.filter((skill) => skill.rootLabel === "Codex");
    const byCategory = summarizeCategories(codexSkills).filter((item) => item.id !== "all" && item.count > 0);
    const codexRoot = roots.find((root) => root.label === "Codex");
    const codexDirSize = codexRoot ? await directorySize(codexRoot.path) : 0;
    res.json({
      generatedAt: new Date().toISOString(),
      note: "这是本机可见的 Codex Skill 使用/维护面板，不包含官方 token、账单或模型调用费用。",
      totals: {
        codexSkills: codexSkills.length,
        allSkills: skills.length,
        broken: codexSkills.filter((skill) => skill.health.level === "broken").length,
        warnings: codexSkills.filter((skill) => skill.health.level === "warning").length,
        rarelyUsed: codexSkills.filter((skill) => skill.rarelyUsed).length,
        codexDirSizeBytes: codexDirSize,
      },
      byCategory,
      roots: rootStats,
      recentCodexSkills: codexSkills
        .slice()
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        .slice(0, 8),
    });
  } catch (error) {
    res.status(500).json({
      error: "Failed to load Codex usage",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/api/codex-quota", async (_req, res) => {
  try {
    const quota = await readQuotaSnapshot();
    res.json(quota);
  } catch (error) {
    res.status(500).json({
      error: "Failed to load Codex quota",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/check-update", async (req, res) => {
  try {
    const [skills] = await scanAllRoots();
    const skill = skills.find((item) => item.id === req.params.id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }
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
    const [skills] = await scanAllRoots();
    const skill = skills.find((item) => item.id === req.params.id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }
    res.json(await fixSkill(skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to fix skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/backup", async (req, res) => {
  try {
    const [skills] = await scanAllRoots();
    const skill = skills.find((item) => item.id === req.params.id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }
    res.json(await backupSkill(skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to backup skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/toggle-disabled", async (req, res) => {
  try {
    const [skills] = await scanAllRoots();
    const skill = skills.find((item) => item.id === req.params.id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }
    res.json(await toggleSkillDisabled(skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to toggle skill",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post("/api/skills/:id/open", async (req, res) => {
  try {
    const [skills] = await scanAllRoots();
    const skill = skills.find((item) => item.id === req.params.id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }
    res.json(await openSkillDirectory(skill));
  } catch (error) {
    res.status(500).json({
      error: "Failed to open skill directory",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Skill Panel API listening on http://127.0.0.1:${PORT}`);
});

async function scanAllRoots() {
  const scanned = await Promise.all(roots.map(scanRoot));
  const skills = scanned.flatMap((entry) => entry.skills);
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

async function scanRoot(root) {
  try {
    const skillDirs = await findSkillDirs(root.path);
    const skills = [];
    for (const skillDir of skillDirs) {
      const skill = await scanSkill(root, skillDir);
      if (skill) skills.push(skill);
    }
    return { ...root, exists: true, count: skills.length, skills };
  } catch (error) {
    return { ...root, exists: false, count: 0, error: error.message, skills: [] };
  }
}

async function findSkillDirs(rootPath, currentPath = rootPath, depth = 0) {
  if (depth > 5) return [];
  const entries = await fs.readdir(currentPath, { withFileTypes: true });
  const hasSkillMd = entries.some((entry) => entry.isFile() && entry.name === "SKILL.md");
  if (hasSkillMd && currentPath !== rootPath) return [currentPath];

  const ignored = new Set([".git", "node_modules", "dist", "build", "out", ".next", "assets", "demos", "template"]);
  const dirs = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && !ignored.has(entry.name));
  const nested = await Promise.all(dirs.map((dir) => findSkillDirs(rootPath, path.join(currentPath, dir.name), depth + 1)));
  return nested.flat();
}

async function scanSkill(root, skillPath) {
  const folderName = path.basename(skillPath);
  const skillMdPath = path.join(skillPath, "SKILL.md");
  let files = [];
  try {
    files = await fs.readdir(skillPath, { withFileTypes: true });
  } catch {
    return null;
  }

  const fileCount = files.length;
  const hasSkillMd = files.some((file) => file.isFile() && file.name === "SKILL.md");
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
  const id = Buffer.from(`${root.label}:${skillPath}`).toString("base64url");
  const disabled = folderName.endsWith(".disabled") || files.some((file) => file.name === ".disabled");

  return {
    id,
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
    sourceInfo: await inferSourceInfo(root, skillPath, folderName),
    path: skillPath,
    skillMdPath: hasSkillMd ? skillMdPath : null,
    fileCount,
    disabled,
    health,
    updatedAt: stats.mtime.toISOString(),
    createdAt: stats.birthtime.toISOString(),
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
  if (root.label === "Shared Agents") return "共享目录";
  if (root.label === "Hermes") return "Hermes";
  return "本地";
}

async function inferSourceInfo(root, skillPath, folderName) {
  const lock = await readCodexSkillLock(root);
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

async function backupSkill(skill) {
  const backupRoot = path.join(home, ".codex", "skill-panel", "backups");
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
  if (skill.disabled) {
    try {
      await fs.unlink(markerPath);
    } catch {
      if (skill.folderName.endsWith(".disabled")) {
        return {
          status: "unknown",
          title: "需要手动启用",
          detail: "这个 Skill 是通过目录名 .disabled 禁用的，面板暂时不会自动重命名目录，避免误改路径。",
          checkedAt: new Date().toISOString(),
        };
      }
    }
    return {
      status: "fixed",
      title: "已启用",
      detail: "已移除 .disabled 标记。刷新后会显示为启用状态。",
      checkedAt: new Date().toISOString(),
    };
  }

  await fs.writeFile(markerPath, `Disabled by Skill Panel at ${new Date().toISOString()}\n`, { flag: "wx" });
  return {
    status: "fixed",
    title: "已禁用",
    detail: "已创建 .disabled 标记。面板会把它计入已禁用清单。",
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

async function readQuotaSnapshot() {
  const configPath = path.join(home, ".codex", "skill-panel", "quota.json");
  try {
    const raw = await fs.readFile(configPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      available: true,
      source: "local-config",
      title: "剩余用量",
      periodLabel: parsed.periodLabel || "1 周",
      remainingPercent: Number.isFinite(parsed.remainingPercent) ? parsed.remainingPercent : null,
      resetDate: parsed.resetDate || null,
      resetLabel: parsed.resetLabel || "下次用量重置",
      planLabel: parsed.planLabel || "升级至 Pro",
      note: "来自本地 quota.json 配置。",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return {
      available: false,
      source: "not-connected",
      title: "剩余用量",
      periodLabel: "1 周",
      remainingPercent: null,
      resetDate: null,
      resetLabel: "下次用量重置",
      planLabel: "升级至 Pro",
      note: "暂未找到 Codex 桌面端可读取的实时额度接口，因此这里先保留额度面板样式，不伪造百分比或重置日期。",
      updatedAt: new Date().toISOString(),
    };
  }
}

async function directorySize(targetPath) {
  try {
    const entries = await fs.readdir(targetPath, { withFileTypes: true });
    const sizes = await Promise.all(
      entries
        .filter((entry) => ![".git", "node_modules"].includes(entry.name))
        .map(async (entry) => {
          const childPath = path.join(targetPath, entry.name);
          if (entry.isDirectory()) return directorySize(childPath);
          const stat = await fs.stat(childPath);
          return stat.size;
        }),
    );
    return sizes.reduce((sum, value) => sum + value, 0);
  } catch {
    return 0;
  }
}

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
