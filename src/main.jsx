import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle,
  Archive,
  BriefcaseBusiness,
  CheckCircle2,
  CircleSlash,
  ClipboardList,
  Database,
  Download,
  FileText,
  Film,
  Folder,
  Image,
  Layers3,
  Moon,
  PencilRuler,
  RefreshCcw,
  Rocket,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  TerminalSquare,
  TimerReset,
  Wand2,
  Waves,
  Wrench,
  Upload,
} from "lucide-react";
import "./styles.css";

const API_BASE = "";
const THEME_VERSION = "neo-brutalist-light-v1";

const categoryIcons = {
  all: Layers3,
  rare: TimerReset,
  video: Film,
  writing: FileText,
  image: Image,
  frontend: PencilRuler,
  figma: Wand2,
  devtools: TerminalSquare,
  data: Database,
  research: Search,
  automation: Wrench,
  other: Folder,
};

function App() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(() => localStorage.getItem("skill-panel-project") || "codex");
  const [payload, setPayload] = useState({ skills: [], categories: [], roots: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [status, setStatus] = useState("loading");
  const [updateChecks, setUpdateChecks] = useState({});
  const [fixResults, setFixResults] = useState({});
  const [actionResults, setActionResults] = useState({});
  const [theme, setTheme] = useState(() => (
    localStorage.getItem("skill-panel-theme-version") === THEME_VERSION
      ? localStorage.getItem("skill-panel-theme") || "light"
      : "light"
  ));
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("health");
  const [page, setPage] = useState(1);
  const [density, setDensity] = useState(() => localStorage.getItem("skill-panel-density") || "comfortable");
  const [activity, setActivity] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState({ projects: [] });
  const searchInputRef = useRef(null);

  const activeProject = projects.find((project) => project.id === selectedProjectId) || payload.project || projects[0];

  const loadProjects = async (refresh = false) => {
    try {
      const response = await fetch(`${API_BASE}/api/projects${refresh ? "?refresh=1" : ""}`);
      const data = await response.json();
      const nextProjects = Array.isArray(data.projects) ? data.projects : [];
      setProjects(nextProjects);
      setSelectedProjectId((current) => (nextProjects.some((project) => project.id === current) ? current : nextProjects[0]?.id || "codex"));
    } catch (error) {
      setStatus(error.message);
    }
  };

  const loadSettings = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/settings`);
      const data = await response.json();
      setSettings({ projects: Array.isArray(data.projects) ? data.projects : [] });
    } catch {
      setSettings({ projects: [] });
    }
  };

  const loadSkills = async (projectId = selectedProjectId, refresh = false) => {
    setStatus("loading");
    try {
      const response = await fetch(`${API_BASE}/api/projects/${projectId}/skills${refresh ? "?refresh=1" : ""}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || data.error || "读取 Skill 失败");
      }
      setPayload(data);
      setSelectedId((current) => (data.skills.some((skill) => skill.id === current) ? current : data.skills[0]?.id || null));
      setStatus("ready");
    } catch (error) {
      setStatus(error.message);
    }
  };

  useEffect(() => {
    loadProjects();
    loadSettings();
  }, []);

  useEffect(() => {
    localStorage.setItem("skill-panel-project", selectedProjectId);
    setCategoryId("all");
    setSelectedId(null);
    loadSkills(selectedProjectId);
  }, [selectedProjectId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("skill-panel-theme", theme);
    localStorage.setItem("skill-panel-theme-version", THEME_VERSION);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.density = density;
    localStorage.setItem("skill-panel-density", density);
  }, [density]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const loadActivity = async (skill) => {
    if (!skill) {
      setActivity([]);
      return;
    }
    try {
      const response = await fetch(`${API_BASE}/api/projects/${skill.projectId}/activity?skillId=${encodeURIComponent(skill.id)}`);
      const data = await response.json();
      setActivity(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setActivity([]);
    }
  };

  const post = (url) => fetch(url, { method: "POST", headers: { "x-skill-panel-request": "1" } });

  const addRoot = async ({ projectId, label, path }) => {
    const response = await fetch(`${API_BASE}/api/settings/roots`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-skill-panel-request": "1" },
      body: JSON.stringify({ projectId, label, path }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || data.error || "添加失败");
    await Promise.all([loadSettings(), loadProjects(true), loadSkills(projectId, true)]);
  };

  const removeRoot = async ({ projectId, path }) => {
    const response = await fetch(`${API_BASE}/api/settings/roots`, {
      method: "DELETE",
      headers: { "content-type": "application/json", "x-skill-panel-request": "1" },
      body: JSON.stringify({ projectId, path }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || data.error || "移除失败");
    await Promise.all([loadSettings(), loadProjects(true), loadSkills(projectId, true)]);
  };

  const checkUpdate = async (skill) => {
    setUpdateChecks((current) => ({
      ...current,
      [skill.id]: { status: "checking", title: "正在检查", detail: "正在查询远端来源..." },
    }));
    try {
      const response = await post(`${API_BASE}/api/projects/${skill.projectId}/skills/${skill.id}/check-update`);
      const data = await response.json();
      setUpdateChecks((current) => ({ ...current, [skill.id]: data }));
      loadActivity(skill);
    } catch (error) {
      setUpdateChecks((current) => ({
        ...current,
        [skill.id]: { status: "error", title: "检查失败", detail: error.message },
      }));
    }
  };

  const fixSkill = async (skill) => {
    try {
      const previewResponse = await fetch(`${API_BASE}/api/projects/${skill.projectId}/skills/${skill.id}/fix-preview`);
      const preview = await previewResponse.json();
      if (!previewResponse.ok) throw new Error(preview.detail || preview.error || "无法读取修复预览");
      if (!preview.changed) {
        setFixResults((current) => ({ ...current, [skill.id]: { status: "current", ...preview } }));
        return;
      }
      const confirmed = window.confirm(`${preview.title}\n\n${preview.detail}\n\n修改前：\n${preview.before}\n\n修改后：\n${preview.after}`);
      if (!confirmed) return;
    } catch (error) {
      setFixResults((current) => ({ ...current, [skill.id]: { status: "error", title: "无法读取修复预览", detail: error.message } }));
      return;
    }
    setFixResults((current) => ({
      ...current,
      [skill.id]: { status: "checking", title: "正在修复", detail: "正在备份并检查 SKILL.md 元数据..." },
    }));
    try {
      const response = await post(`${API_BASE}/api/projects/${skill.projectId}/skills/${skill.id}/fix`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || data.error || "修复失败");
      }
      setFixResults((current) => ({ ...current, [skill.id]: data }));
      if (data.status === "fixed") {
        await loadSkills(skill.projectId, true);
        await loadProjects(true);
      }
      loadActivity(skill);
    } catch (error) {
      setFixResults((current) => ({
        ...current,
        [skill.id]: { status: "error", title: "修复失败", detail: error.message },
      }));
    }
  };

  const runSkillAction = async (skill, action) => {
    if (action === "toggle-disabled") {
      const copy = skill.disabled
        ? "将恢复 SKILL.md，Codex 和 WorkBuddy 会重新识别这个 Skill。"
        : "将 SKILL.md 改名为 SKILL.md.disabled，使 Codex 和 WorkBuddy 停止识别这个 Skill。";
      if (!window.confirm(`${copy}\n\n此操作可在面板中恢复。`)) return;
    }
    const loadingCopy = {
      backup: ["正在备份", "正在复制 Skill 文件到备份目录..."],
      "toggle-disabled": [skill.disabled ? "正在启用" : "正在禁用", "正在更新 SKILL.md 的可识别状态..."],
      open: ["正在打开", "正在调用系统文件管理器..."],
    }[action] || ["正在处理", "正在执行操作..."];

    setActionResults((current) => ({
      ...current,
      [skill.id]: { status: "checking", title: loadingCopy[0], detail: loadingCopy[1] },
    }));

    try {
      const response = await post(`${API_BASE}/api/projects/${skill.projectId}/skills/${skill.id}/${action}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || data.error || "操作失败");
      }
      setActionResults((current) => ({ ...current, [skill.id]: data }));
      if (["backup", "toggle-disabled"].includes(action)) {
        await loadSkills(skill.projectId, true);
        await loadProjects(true);
      }
      loadActivity(skill);
    } catch (error) {
      setActionResults((current) => ({
        ...current,
        [skill.id]: { status: "error", title: "操作失败", detail: error.message },
      }));
    }
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const results = payload.skills.filter((skill) => {
      const categoryMatch =
        categoryId === "all" ||
        (categoryId === "rare" ? skill.rarelyUsed : skill.category.id === categoryId);
      const queryMatch =
        !needle ||
        [skill.name, skill.chineseDescription, skill.originalDescription, skill.category.name, skill.agent, skill.path]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      const stateMatch =
        statusFilter === "all" ||
        (statusFilter === "healthy" && skill.health.level === "healthy" && !skill.disabled) ||
        (statusFilter === "issues" && skill.health.level !== "healthy") ||
        (statusFilter === "disabled" && skill.disabled) ||
        (statusFilter === "duplicates" && skill.duplicateCount > 1);
      return categoryMatch && queryMatch && stateMatch;
    });
    return results.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name, "zh-CN");
      if (sortBy === "updated") return new Date(b.updatedAt) - new Date(a.updatedAt);
      if (sortBy === "installed") {
        const installedAt = (skill) => Date.parse(skill.installedAt) || Date.parse(skill.createdAt) || Date.parse(skill.updatedAt) || 0;
        return installedAt(b) - installedAt(a) || new Date(b.updatedAt) - new Date(a.updatedAt);
      }
      if (sortBy === "duplicates") return b.duplicateCount - a.duplicateCount || a.name.localeCompare(b.name, "zh-CN");
      const healthOrder = { broken: 0, warning: 1, healthy: 2 };
      return healthOrder[a.health.level] - healthOrder[b.health.level] || Number(b.disabled) - Number(a.disabled) || a.name.localeCompare(b.name, "zh-CN");
    });
  }, [payload.skills, query, categoryId, statusFilter, sortBy]);

  const selected = payload.skills.find((skill) => skill.id === selectedId) || filtered[0] || payload.skills[0];
  const brokenCount = payload.skills.filter((skill) => skill.health.level === "broken").length;
  const warningCount = payload.skills.filter((skill) => skill.health.level === "warning").length;
  const disabledCount = payload.skills.filter((skill) => skill.disabled).length;
  const rareCount = payload.categories.find((item) => item.id === "rare")?.count || 0;
  const visibleCategories = useMemo(() => orderSidebarCategories(payload.categories), [payload.categories]);
  const pageSize = density === "compact" ? 80 : 45;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageSkills = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [query, categoryId, statusFilter, sortBy, selectedProjectId, density]);

  useEffect(() => {
    loadActivity(selected);
  }, [selected?.id]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark wave-mark" aria-label="Wavehaze Lab 海浪标记">
            <Waves className="wave-mark-icon" size={25} aria-hidden="true" />
          </div>
          <div>
            <strong>Skill Panel</strong>
            <span>Wavehaze Lab</span>
          </div>
        </div>

        <section className="project-switcher">
          <span className="sidebar-label">项目</span>
          {(projects.length ? projects : [{ id: selectedProjectId, name: activeProject?.name || "CODEX", count: payload.skills.length }]).map((project) => (
            <ProjectItem
              key={project.id}
              active={selectedProjectId === project.id}
              project={project}
              onClick={() => setSelectedProjectId(project.id)}
            />
          ))}
        </section>

        <nav className="nav">
          <NavItem active={categoryId === "all"} icon={ClipboardList} label="技能总览" count={payload.skills.length} onClick={() => setCategoryId("all")} />
          {visibleCategories
            .map((category) => {
              const Icon = categoryIcons[category.id] || Folder;
              return (
                <NavItem
                  key={category.id}
                  active={categoryId === category.id}
                  icon={Icon}
                  label={category.name}
                  count={category.count}
                  onClick={() => setCategoryId(category.id)}
                />
              );
            })}
        </nav>

        <div className="sidebar-status">
          <StatusLine tone="danger" label="解析失败" value={brokenCount} />
          <StatusLine tone="warn" label="需要留意" value={warningCount} />
          <StatusLine tone="muted" label="已禁用" value={disabledCount} />
          <StatusLine tone="muted" label="低频候选" value={rareCount} />
        </div>

        {selectedProjectId === "workbuddy" && (
          <div className="daily-reminder" role="note">
            <Sparkles size={16} aria-hidden="true" />
            <span>别忘了每日领取积分哟~</span>
          </div>
        )}

        <div className="profile">
          <Settings size={18} />
          <div>
            <strong>本机模式</strong>
            <span>仅管理当前电脑</span>
          </div>
        </div>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <h1>{activeProject?.name || "Skill"} 技能总览</h1>
            <p>{activeProject?.description || "按功能分类查看已安装 Skills，重点显示用途说明和健康状态。"}</p>
          </div>
          <div className="toolbar">
            <label className="searchbox">
              <Search size={18} />
              <input ref={searchInputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索 Skill、功能、路径" />
              <kbd>Ctrl K</kbd>
            </label>
            <button className="icon-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} title={theme === "dark" ? "切换浅色模式" : "切换暗黑模式"}>
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="icon-button" onClick={() => { loadSkills(selectedProjectId, true); loadProjects(true); }} title="重新扫描目录">
              <RefreshCcw size={18} />
            </button>
            <button className="icon-button" onClick={() => setSettingsOpen(true)} title="扫描目录设置">
              <Settings size={18} />
            </button>
          </div>
        </header>

        <section className="filterbar" aria-label="Skill 筛选与排序">
          <label>
            状态
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">全部</option>
              <option value="healthy">健康</option>
              <option value="issues">需处理</option>
              <option value="disabled">已禁用</option>
              <option value="duplicates">重名副本</option>
            </select>
          </label>
          <label>
            排序
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="health">健康优先</option>
              <option value="installed">最近安装</option>
              <option value="updated">最近更新</option>
              <option value="name">名称</option>
              <option value="duplicates">重复优先</option>
            </select>
          </label>
          <label>
            密度
            <select value={density} onChange={(event) => setDensity(event.target.value)}>
              <option value="comfortable">舒适</option>
              <option value="compact">紧凑</option>
            </select>
          </label>
        </section>

        <SummaryStrip
          projectDetail={activeProject?.summaryDetail || payload.project?.summaryDetail || "当前项目目录"}
          scanned={payload.skills.length}
          view={categoryId === "all" ? "全部" : payload.categories.find((item) => item.id === categoryId)?.name || "全部"}
          matched={filtered.length}
          broken={brokenCount}
          warnings={warningCount}
        />

        <section className="table-wrap">
            <div className="table-head">
              <span className="col-name">Skill</span>
              <span className="col-desc">功能详情</span>
              <span>分类</span>
              <span>Agent</span>
              <span>状态</span>
            </div>
            <div className="rows">
              {pageSkills.map((skill) => (
                <SkillRow key={skill.id} skill={skill} selected={selected?.id === skill.id} onClick={() => setSelectedId(skill.id)} />
              ))}
              {!filtered.length && <div className="empty-state">没有找到匹配的 Skill。</div>}
            </div>
            {filtered.length > pageSize && (
              <div className="pagination">
                <span>第 {currentPage} / {totalPages} 页，共 {filtered.length} 个</span>
                <div>
                  <button onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage === 1}>上一页</button>
                  <button onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={currentPage === totalPages}>下一页</button>
                </div>
              </div>
            )}
        </section>
      </main>

      <SkillDetails
        skill={selected}
        roots={payload.roots}
        project={activeProject || payload.project}
        status={status}
        updateCheck={selected ? updateChecks[selected.id] : null}
        fixResult={selected ? fixResults[selected.id] : null}
        actionResult={selected ? actionResults[selected.id] : null}
        activity={activity}
        onCheckUpdate={checkUpdate}
        onFixSkill={fixSkill}
        onRunAction={runSkillAction}
      />
      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        selectedProjectId={selectedProjectId}
        onClose={() => setSettingsOpen(false)}
        onAdd={addRoot}
        onRemove={removeRoot}
        onDeploymentComplete={async (projectId) => {
          await Promise.all([loadProjects(true), loadSkills(projectId || selectedProjectId, true)]);
        }}
      />
    </div>
  );
}

function SettingsDialog({ open, settings, selectedProjectId, onClose, onAdd, onRemove, onDeploymentComplete }) {
  const [projectId, setProjectId] = useState(selectedProjectId);
  const [label, setLabel] = useState("");
  const [rootPath, setRootPath] = useState("");
  const [message, setMessage] = useState("");
  const [workspaceText, setWorkspaceText] = useState("");
  const [importPreview, setImportPreview] = useState(null);
  const [deploymentTarget, setDeploymentTarget] = useState(selectedProjectId);
  const [deploymentResult, setDeploymentResult] = useState(null);
  const [deployments, setDeployments] = useState([]);
  const [deploying, setDeploying] = useState(false);

  useEffect(() => {
    if (open) {
      setProjectId(selectedProjectId);
      setDeploymentTarget(selectedProjectId);
      setMessage("");
      setImportPreview(null);
      setDeploymentResult(null);
    }
  }, [open, selectedProjectId]);

  const loadDeployments = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/workspace/deployments`);
      const data = await response.json();
      setDeployments(Array.isArray(data.deployments) ? data.deployments : []);
    } catch {
      setDeployments([]);
    }
  };

  useEffect(() => {
    if (open) loadDeployments();
  }, [open]);

  if (!open) return null;
  const project = settings.projects.find((item) => item.id === projectId);
  const submit = async (event) => {
    event.preventDefault();
    try {
      await onAdd({ projectId, label, path: rootPath });
      setLabel("");
      setRootPath("");
      setMessage("扫描目录已添加。");
    } catch (error) {
      setMessage(error.message);
    }
  };
  const remove = async (root) => {
    if (!window.confirm(`停止扫描此目录？\n\n${root.path}`)) return;
    try {
      await onRemove({ projectId, path: root.path });
      setMessage("自定义目录已移除。");
    } catch (error) {
      setMessage(error.message);
    }
  };
  const exportWorkspace = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/workspace/export`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || "导出失败");
      const url = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "skill-panel-workspace.json";
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage("已生成不含本机路径与 Skill 正文的工作区清单。");
    } catch (error) {
      setMessage(error.message);
    }
  };
  const previewWorkspace = async () => {
    try {
      const workspace = JSON.parse(workspaceText);
      const response = await fetch(`${API_BASE}/api/workspace/import-preview`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-skill-panel-request": "1" },
        body: JSON.stringify(workspace),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || "无法生成预览");
      setImportPreview(data);
      setDeploymentTarget(selectedProjectId);
      setMessage("已生成只读部署预览，尚未写入或下载任何 Skill。");
    } catch (error) {
      setImportPreview(null);
      setMessage(error instanceof SyntaxError ? "清单不是有效 JSON。" : error.message);
    }
  };
  const deployWorkspace = async () => {
    try {
      const workspace = JSON.parse(workspaceText);
      const target = settings.projects.find((item) => item.id === deploymentTarget);
      const count = importPreview?.deployable?.length || 0;
      if (!window.confirm(`将把 ${count} 个带远端 Git 来源的 Skill 发布到 ${target?.name || deploymentTarget}。\n\n不会覆盖已存在的同名目录；若任一项失败，已克隆的本次文件会自动清理。`)) return;
      setDeploying(true);
      const response = await fetch(`${API_BASE}/api/workspace/deploy`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-skill-panel-request": "1" },
        body: JSON.stringify({ workspace, targetProjectId: deploymentTarget, acknowledged: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || "部署失败");
      setDeploymentResult(data);
      setMessage(`已发布 ${data.items.length} 个 Skill 到 ${data.targetProjectName}，可在下方历史记录中回滚。`);
      await Promise.all([loadDeployments(), onDeploymentComplete?.(deploymentTarget)]);
    } catch (error) {
      setDeploymentResult(null);
      setMessage(error instanceof SyntaxError ? "清单不是有效 JSON。" : error.message);
    } finally {
      setDeploying(false);
    }
  };
  const rollback = async (deployment) => {
    if (!window.confirm(`回滚 ${deployment.targetProjectName} 的这次部署？\n\n已部署的目录会移入备份区；若部署后内容已有变动，面板会拒绝回滚以保护改动。`)) return;
    try {
      setDeploying(true);
      const response = await fetch(`${API_BASE}/api/workspace/deployments/${deployment.id}/rollback`, {
        method: "POST",
        headers: { "x-skill-panel-request": "1" },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || "回滚失败");
      setMessage(`已回滚 ${data.items.length} 个 Skill，文件已移入该项目的备份区。`);
      await Promise.all([loadDeployments(), onDeploymentComplete?.(deployment.targetProjectId)]);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div className="settings-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="settings-dialog" role="dialog" aria-modal="true" aria-label="扫描目录设置" onMouseDown={(event) => event.stopPropagation()}>
        <div className="settings-heading">
          <div>
            <h2>扫描目录设置</h2>
            <p>默认目录不会被修改；这里只管理额外加入扫描的本地目录。</p>
          </div>
          <button className="icon-button" onClick={onClose} title="关闭设置">×</button>
        </div>
        <label className="settings-field">
          项目
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            {settings.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div className="root-list">
          {(project?.roots || []).map((root) => (
            <div className="root-item" key={root.path}>
              <div><strong>{root.label}</strong><span>{root.path}</span></div>
              {root.custom ? <button onClick={() => remove(root)}>移除</button> : <em>默认</em>}
            </div>
          ))}
        </div>
        <form className="root-form" onSubmit={submit}>
          <label className="settings-field">名称<input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="例如：团队共享 Skill" /></label>
          <label className="settings-field">绝对路径<input required value={rootPath} onChange={(event) => setRootPath(event.target.value)} placeholder="C:\\Skills\\team" /></label>
          <button className="primary-button" type="submit">添加扫描目录</button>
        </form>
        <section className="workspace-transfer">
          <div>
            <h3>工作区清单</h3>
            <p>清单只记录来源、固定版本、内容 hash 和目标项目，可用于朋友之间复现配置。</p>
          </div>
          <button className="secondary-button" type="button" onClick={exportWorkspace}><Download size={16} />导出清单</button>
          <label className="settings-field">
            导入清单预览
            <textarea value={workspaceText} onChange={(event) => setWorkspaceText(event.target.value)} placeholder="粘贴 skill-panel-workspace.json 内容" rows={5} />
          </label>
          <button className="secondary-button" type="button" onClick={previewWorkspace} disabled={!workspaceText.trim()}><Upload size={16} />生成部署预览</button>
          {importPreview && (
            <div className="import-preview">
              <strong>{importPreview.total} 个 Skill</strong>
              <span>可按远端来源复现 {importPreview.deployable.length} 个</span>
              <span>仅作本地参考 {importPreview.localOnly.length} 个</span>
              {importPreview.unsupportedProjects.length > 0 && <span>未识别项目：{importPreview.unsupportedProjects.join("、")}</span>}
              <p>{importPreview.note}</p>
              {importPreview.deployable.length > 0 && (
                <div className="deployment-actions">
                  <label className="settings-field">发布到
                    <select value={deploymentTarget} onChange={(event) => setDeploymentTarget(event.target.value)}>
                      {(importPreview.targetProjects || settings.projects).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                  <button className="primary-button" type="button" onClick={deployWorkspace} disabled={deploying}><Rocket size={16} />{deploying ? "发布中" : `发布 ${importPreview.deployable.length} 个 Skill`}</button>
                </div>
              )}
            </div>
          )}
        </section>
        <section className="deployment-history">
          <div><h3>部署历史</h3><p>仅记录通过本面板发布的远端 Skill。回滚会先校验内容指纹，再移入备份区。</p></div>
          {deployments.length ? deployments.map((deployment) => (
            <div className="deployment-item" key={deployment.id}>
              <div>
                <strong>{deployment.targetProjectName} · {deployment.items.length} 个 Skill</strong>
                <span>{formatDate(deployment.at)} · {deployment.status === "active" ? "已发布" : "已回滚"}</span>
                <p>{deployment.items.map((item) => item.name).join("、")}</p>
              </div>
              {deployment.status === "active" && <button className="secondary-button" type="button" onClick={() => rollback(deployment)} disabled={deploying}><RotateCcw size={16} />回滚</button>}
            </div>
          )) : <p className="empty-deployments">还没有通过面板发布的 Skill。</p>}
          {deploymentResult && <p className="deployment-result">本次部署 ID：{deploymentResult.id}</p>}
        </section>
        {message && <p className="settings-message">{message}</p>}
      </section>
    </div>
  );
}

function NavItem({ active, icon: Icon, label, count, onClick }) {
  return (
    <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}>
      <Icon size={20} />
      <span>{label}</span>
      <em>{count}</em>
    </button>
  );
}

function ProjectItem({ active, project, onClick }) {
  return (
    <button className={`project-item ${active ? "active" : ""}`} onClick={onClick}>
      <BriefcaseBusiness size={18} />
      <span>
        <strong>{project.name}</strong>
        <small>{project.description || "本地 Skill 项目"}</small>
      </span>
      <em>{project.count ?? 0}</em>
    </button>
  );
}

function orderSidebarCategories(categories) {
  const baseOrder = ["video", "writing", "image", "frontend", "figma", "devtools", "data", "research", "automation", "other", "rare"];
  const lookup = new Map(categories.filter((item) => item.id !== "all").map((item) => [item.id, item]));
  return baseOrder.map((id) => lookup.get(id)).filter(Boolean);
}

function StatusLine({ tone, label, value }) {
  return (
    <div className={`status-line ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function SummaryStrip({ projectDetail, scanned, view, matched, broken, warnings }) {
  const healthCopy = broken ? `${broken} 个需要处理` : "检查通过";
  const healthDetail = warnings ? `${warnings} 个提示待确认` : "没有待处理提示";

  return (
    <section className="summary-strip" aria-label="当前项目摘要">
      <div className="summary-overview">
        <span>扫描结果</span>
        <strong>{scanned}</strong>
        <p>{projectDetail}</p>
      </div>
      <dl className="summary-facts">
        <div>
          <dt>当前视图</dt>
          <dd>{view}</dd>
          <small>{matched} 个匹配结果</small>
        </div>
        <div className={broken ? "needs-attention" : "is-healthy"}>
          <dt>健康状态</dt>
          <dd>{healthCopy}</dd>
          <small>{healthDetail}</small>
        </div>
      </dl>
    </section>
  );
}

function SkillRow({ skill, selected, onClick }) {
  return (
    <button className={`skill-row ${selected ? "selected" : ""}`} onClick={onClick}>
      <span className="skill-name col-name">
        <span className={`skill-icon ${skill.category.id}`}>
          {renderCategoryIcon(skill.category.id, 18)}
        </span>
        <span>
          <strong>{skill.name}</strong>
          <small>{skill.path}</small>
        </span>
      </span>
      <span className="skill-desc col-desc" data-tooltip={skill.chineseDescription}>
        <span className="skill-desc-text">{skill.chineseDescription}</span>
      </span>
      <span>
        <Badge>{skill.category.name}</Badge>
        {skill.duplicateCount > 1 && <span className="duplicate-note">重名 {skill.duplicateCount}</span>}
      </span>
      <span className="agent">{skill.agent}</span>
      <HealthBadge health={skill.health} />
    </button>
  );
}

function SkillDetails({ skill, roots, project, status, updateCheck, fixResult, actionResult, activity, onCheckUpdate, onFixSkill, onRunAction }) {
  const [activeTab, setActiveTab] = useState("details");

  useEffect(() => {
    setActiveTab("details");
  }, [skill?.id]);

  if (!skill) {
    return (
      <aside className="details">
        <h2>等待扫描</h2>
        <p>{status === "loading" ? "正在读取本地 skill 目录。" : String(status)}</p>
      </aside>
    );
  }

  return (
    <aside className="details">
      <div className="details-title">
        <div className={`large-icon ${skill.category.id}`}>{renderCategoryIcon(skill.category.id, 24)}</div>
        <div>
          <h2>{skill.name}</h2>
          <p>{skill.category.name}</p>
        </div>
      </div>

      <div className="tabs">
        <button className={activeTab === "details" ? "active" : ""} onClick={() => setActiveTab("details")}>详情</button>
        <button className={activeTab === "usage" ? "active" : ""} onClick={() => setActiveTab("usage")}>使用方法</button>
        <button className={activeTab === "files" ? "active" : ""} onClick={() => setActiveTab("files")}>文件</button>
        <button className={activeTab === "logs" ? "active" : ""} onClick={() => setActiveTab("logs")}>日志</button>
      </div>

      {activeTab === "details" && (
        <>
          <section className="detail-section">
            <h3>功能详情</h3>
            <p className="long-copy">{skill.chineseDescription}</p>
            <details className="original-copy">
              <summary>查看原始说明</summary>
              <p>{skill.originalDescription}</p>
            </details>
          </section>

          {skill.rarelyUsed && <section className="rare-card">不常用清单原因：{skill.rarelyUsedReason}</section>}

          <section className={`health-card ${skill.health.level}`}>
            <div>
              {skill.health.level === "healthy" ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
              <strong>{skill.health.label}</strong>
            </div>
            <p>{skill.health.detail}</p>
          </section>

          <section className="facts">
            <Fact label="项目" value={project?.name || skill.projectName || "-"} />
            <Fact label="路径" value={skill.path} />
            <Fact label="Agent" value={skill.agent} />
            <Fact label="来源" value={skill.source} />
            <Fact label="更新来源" value={skill.sourceInfo?.url || "未记录"} />
            <Fact label="文件数" value={`${skill.fileCount}`} />
            <Fact label="安装时间" value={formatDate(skill.installedAt || skill.createdAt)} />
            <Fact label="更新时间" value={formatDate(skill.updatedAt)} />
            <Fact label="重名副本" value={skill.duplicateCount > 1 ? `${skill.duplicateCount} 个（本项目内）` : "无"} />
          </section>

          <section className="lifecycle-card">
            <h3>来源与版本</h3>
            <Fact label="来源类型" value={sourceLabel(skill.sourceInfo?.type)} />
            <Fact label="远端来源" value={skill.sourceInfo?.url || "本机目录，未记录远端来源"} />
            <Fact label="固定版本" value={skill.sourceInfo?.head || skill.sourceInfo?.version || "未固定"} />
            <Fact label="内容指纹" value={skill.contentHash || "暂时无法计算"} />
          </section>

          <section className={`risk-card ${skill.risk?.tier || "low"}`}>
            <div><ShieldAlert size={19} /><strong>安全提示</strong><span>{riskLabel(skill.risk?.tier)}</span></div>
            {skill.risk?.findings?.length ? (
              <ul>{skill.risk.findings.map((item) => <li key={item.id}><strong>{item.label}</strong>：{item.detail}</li>)}</ul>
            ) : <p>未发现本机规则覆盖的风险信号。安装第三方 Skill 前仍建议阅读完整内容。</p>}
          </section>

          <section className="quality-card">
            <div><ShieldCheck size={19} /><strong>质量诊断</strong><span>{skill.quality?.score ?? 100} / 100</span></div>
            {skill.quality?.findings?.length ? (
              <ul>{skill.quality.findings.map((item, index) => <li key={`${item.label}-${index}`}><strong>{item.label}</strong>：{item.detail}</li>)}</ul>
            ) : <p>元数据、说明长度和目录结构均未发现需要处理的问题。</p>}
          </section>
        </>
      )}

      {activeTab === "usage" && <UsageGuide skill={skill} />}

      {activeTab === "files" && (
        <section className="detail-section">
          <h3>文件信息</h3>
          <div className="facts">
            <Fact label="Skill 文件" value={skill.skillMdPath || "未找到"} />
            <Fact label="所在目录" value={skill.path} />
            <Fact label="文件数" value={`${skill.fileCount}`} />
          </div>
        </section>
      )}

      {activeTab === "logs" && (
        <section className="detail-section">
          <h3>日志</h3>
          {activity.length ? (
            <div className="activity-list">
              {activity.map((entry) => (
                <div className="activity-item" key={`${entry.at}-${entry.action}`}>
                  <strong>{entry.title}</strong>
                  <span>{formatDate(entry.at)}</span>
                  <p>{entry.detail}</p>
                </div>
              ))}
            </div>
          ) : <p className="long-copy">尚无此 Skill 的维护记录。</p>}
        </section>
      )}

      <section className="actions">
        <button onClick={() => onCheckUpdate(skill)} disabled={updateCheck?.status === "checking"}>
          <RefreshCcw size={18} />
          {updateCheck?.status === "checking" ? "检查中" : "检查更新"}
        </button>
        <button className="primary-button" onClick={() => onFixSkill(skill)} disabled={fixResult?.status === "checking"}>
          <Wrench size={18} />
          {fixResult?.status === "checking" ? "修复中" : "Fix 修复"}
        </button>
        <button onClick={() => onRunAction(skill, "toggle-disabled")} disabled={actionResult?.status === "checking"}>
          <CircleSlash size={18} />
          {skill.disabled ? "Enable 启用" : "Disable 禁用"}
        </button>
        <button onClick={() => onRunAction(skill, "backup")} disabled={actionResult?.status === "checking"}>
          <Archive size={18} />
          Backup 备份
        </button>
        <button onClick={() => onRunAction(skill, "open")} disabled={actionResult?.status === "checking"}>
          <Folder size={18} />
          Open 打开目录
        </button>
      </section>

      {updateCheck && (
        <section className={`update-card ${updateCheck.status}`}>
          <strong>{updateCheck.title}</strong>
          <p>{updateCheck.detail}</p>
          {updateCheck.diffPreview && <pre className="diff-preview">{updateCheck.diffPreview}</pre>}
          {updateCheck.checkedAt && <span>{formatDate(updateCheck.checkedAt)}</span>}
        </section>
      )}

      {fixResult && (
        <section className={`update-card ${fixResult.status}`}>
          <strong>{fixResult.title}</strong>
          <p>{fixResult.detail}</p>
          {fixResult.checkedAt && <span>{formatDate(fixResult.checkedAt)}</span>}
        </section>
      )}

      {actionResult && (
        <section className={`update-card ${actionResult.status}`}>
          <strong>{actionResult.title}</strong>
          <p>{actionResult.detail}</p>
          {actionResult.checkedAt && <span>{formatDate(actionResult.checkedAt)}</span>}
        </section>
      )}

      <section className="roots">
        <h3>扫描目录</h3>
        {roots.map((root) => (
          <div key={root.path}>
            <span>{root.label}</span>
            <strong>{root.exists ? `${root.count} 个` : "未找到"}</strong>
          </div>
        ))}
      </section>
    </aside>
  );
}

function UsageGuide({ skill }) {
  const guide = Array.isArray(skill.usageGuide) && skill.usageGuide.length ? skill.usageGuide : [`在对话中直接说：“使用 ${skill.name} 帮我处理这个任务”。`];
  return (
    <section className="usage-guide">
      <h3>使用方法</h3>
      <ol>
        {guide.map((item, index) => (
          <li key={`${skill.id}-usage-${index}`}>{item}</li>
        ))}
      </ol>
      <div className="prompt-sample">
        <span>示例提示词</span>
        <code>使用 {skill.name}：帮我处理这个任务，并按你的流程给出结果。</code>
      </div>
    </section>
  );
}

function Fact({ label, value }) {
  return (
    <div className="fact">
      <span>{label}</span>
      <strong title={value}>{value}</strong>
    </div>
  );
}

function HealthBadge({ health }) {
  const icon = health.level === "healthy" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />;
  return (
    <span className={`health-badge ${health.level}`}>
      {icon}
      {health.label}
    </span>
  );
}

function Badge({ children }) {
  return <span className="badge">{children}</span>;
}

function renderCategoryIcon(categoryId, size) {
  const Icon = categoryIcons[categoryId] || Folder;
  return <Icon size={size} />;
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function sourceLabel(type) {
  return ({ git: "Git 仓库", lock: "安装锁文件", local: "本地来源", "local-copy": "本地副本" }[type] || type || "本机目录");
}

function riskLabel(tier) {
  return ({ review: "建议人工审查", notice: "需要留意", low: "低风险信号" }[tier] || "未扫描");
}

const rootElement = document.getElementById("root");
const root = window.__skillPanelRoot || createRoot(rootElement);
window.__skillPanelRoot = root;
root.render(<App />);
