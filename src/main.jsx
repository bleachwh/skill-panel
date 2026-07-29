import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleSlash,
  ClipboardList,
  Database,
  ExternalLink,
  FileText,
  Film,
  Folder,
  Gauge,
  Image,
  Layers3,
  Moon,
  PencilRuler,
  RefreshCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  TerminalSquare,
  TimerReset,
  Wand2,
  Wrench,
} from "lucide-react";
import "./styles.css";

const API_BASE = "";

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
  const [payload, setPayload] = useState({ skills: [], categories: [], roots: [] });
  const [usage, setUsage] = useState(null);
  const [quota, setQuota] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [status, setStatus] = useState("loading");
  const [updateChecks, setUpdateChecks] = useState({});
  const [fixResults, setFixResults] = useState({});
  const [actionResults, setActionResults] = useState({});
  const [theme, setTheme] = useState(() => localStorage.getItem("skill-panel-theme") || "light");
  const searchInputRef = useRef(null);

  const loadSkills = async () => {
    setStatus("loading");
    try {
      const response = await fetch(`${API_BASE}/api/skills`);
      const data = await response.json();
      setPayload(data);
      setSelectedId((current) => current || data.skills[0]?.id || null);
      setStatus("ready");
    } catch (error) {
      setStatus(error.message);
    }
  };

  useEffect(() => {
    loadSkills();
    loadUsage();
    loadQuota();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("skill-panel-theme", theme);
  }, [theme]);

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

  useEffect(() => {
    if (categoryId !== "usage" || usage) return;
    loadUsage();
  }, [categoryId, usage]);

  const loadUsage = async () => {
    const response = await fetch(`${API_BASE}/api/codex-usage`);
    const data = await response.json();
    setUsage(data);
  };

  const loadQuota = async () => {
    const response = await fetch(`${API_BASE}/api/codex-quota`);
    const data = await response.json();
    setQuota(data);
  };

  const checkUpdate = async (skill) => {
    setUpdateChecks((current) => ({
      ...current,
      [skill.id]: { status: "checking", title: "正在检查", detail: "正在查询远端来源..." },
    }));
    try {
      const response = await fetch(`${API_BASE}/api/skills/${skill.id}/check-update`, { method: "POST" });
      const data = await response.json();
      setUpdateChecks((current) => ({ ...current, [skill.id]: data }));
    } catch (error) {
      setUpdateChecks((current) => ({
        ...current,
        [skill.id]: { status: "error", title: "检查失败", detail: error.message },
      }));
    }
  };

  const fixSkill = async (skill) => {
    setFixResults((current) => ({
      ...current,
      [skill.id]: { status: "checking", title: "正在修复", detail: "正在备份并检查 SKILL.md 元数据..." },
    }));
    try {
      const response = await fetch(`${API_BASE}/api/skills/${skill.id}/fix`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || data.error || "修复失败");
      }
      setFixResults((current) => ({ ...current, [skill.id]: data }));
      if (data.status === "fixed") {
        await loadSkills();
        await loadUsage();
      }
    } catch (error) {
      setFixResults((current) => ({
        ...current,
        [skill.id]: { status: "error", title: "修复失败", detail: error.message },
      }));
    }
  };

  const runSkillAction = async (skill, action) => {
    const loadingCopy = {
      backup: ["正在备份", "正在复制 Skill 文件到备份目录..."],
      "toggle-disabled": [skill.disabled ? "正在启用" : "正在禁用", "正在更新本地禁用标记..."],
      open: ["正在打开", "正在调用系统文件管理器..."],
    }[action] || ["正在处理", "正在执行操作..."];

    setActionResults((current) => ({
      ...current,
      [skill.id]: { status: "checking", title: loadingCopy[0], detail: loadingCopy[1] },
    }));

    try {
      const response = await fetch(`${API_BASE}/api/skills/${skill.id}/${action}`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || data.error || "操作失败");
      }
      setActionResults((current) => ({ ...current, [skill.id]: data }));
      if (["backup", "toggle-disabled"].includes(action)) {
        await loadSkills();
        await loadUsage();
      }
    } catch (error) {
      setActionResults((current) => ({
        ...current,
        [skill.id]: { status: "error", title: "操作失败", detail: error.message },
      }));
    }
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return payload.skills.filter((skill) => {
      const categoryMatch =
        categoryId === "all" ||
        categoryId === "usage" ||
        (categoryId === "rare" ? skill.rarelyUsed : skill.category.id === categoryId);
      const queryMatch =
        !needle ||
        [skill.name, skill.chineseDescription, skill.originalDescription, skill.category.name, skill.agent, skill.path]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      return categoryMatch && queryMatch;
    });
  }, [payload.skills, query, categoryId]);

  const selected = payload.skills.find((skill) => skill.id === selectedId) || filtered[0] || payload.skills[0];
  const brokenCount = payload.skills.filter((skill) => skill.health.level === "broken").length;
  const warningCount = payload.skills.filter((skill) => skill.health.level === "warning").length;
  const disabledCount = payload.skills.filter((skill) => skill.disabled).length;
  const codexCount = payload.roots.find((root) => root.label === "Codex")?.count || 0;
  const rareCount = payload.categories.find((item) => item.id === "rare")?.count || 0;
  const visibleCategories = useMemo(() => orderSidebarCategories(payload.categories), [payload.categories]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Sparkles size={24} />
          </div>
          <div>
            <strong>Skill Panel</strong>
            <span>本地 Skill 管理</span>
          </div>
        </div>

        <button className={`quota-card ${categoryId === "usage" ? "active" : ""}`} onClick={() => setCategoryId("usage")}>
          <span className="quota-card-head">
            <span>
              <Gauge size={16} />
              剩余用量
            </span>
            <ChevronDown size={16} />
          </span>
          <span className="quota-card-main">
            <strong>{quota?.remainingPercent != null ? `${quota.remainingPercent}%` : "暂未接入"}</strong>
            <em>{quota?.periodLabel || "1 周"}</em>
          </span>
          <span className="quota-progress" aria-hidden="true">
            <span style={{ width: quota?.remainingPercent != null ? `${quota.remainingPercent}%` : "0%" }} />
          </span>
          <span className="quota-row">
            <span>{quota?.planLabel || "升级至 Pro"}</span>
            <ExternalLink size={14} />
          </span>
          <span className="quota-row">
            <span>{quota?.resetDate || quota?.resetLabel || "下次用量重置"}</span>
            <ChevronRight size={14} />
          </span>
        </button>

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

        <div className="profile">
          <Settings size={18} />
          <div>
            <strong>tinker</strong>
            <span>127.0.0.1 本地模式</span>
          </div>
        </div>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <h1>技能总览</h1>
            <p>按功能分类查看已安装 Skills，重点显示用途说明和健康状态。</p>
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
            <button className="icon-button" onClick={loadSkills} title="刷新">
              <RefreshCcw size={18} />
            </button>
            <button className="primary-button" title="安装入口需要仓库校验和覆盖预检，下一步接入" disabled>
              <Folder size={18} />
              安装规划中
            </button>
          </div>
        </header>

        <section className="summary-band">
          <SummaryTile label="已扫描" value={payload.skills.length} detail="跨 Codex / 共享 / Hermes 目录" />
          <SummaryTile label="当前视图" value={categoryId === "usage" ? "剩余用量" : categoryId === "all" ? "全部" : payload.categories.find((item) => item.id === categoryId)?.name || "全部"} detail={`${filtered.length} 个匹配结果`} />
          <SummaryTile label="健康检查" value={brokenCount ? `${brokenCount} 个失败` : "通过"} detail={warningCount ? `${warningCount} 个提示` : "暂无警告"} tone={brokenCount ? "danger" : "success"} />
        </section>

        {categoryId === "usage" ? (
          <UsagePanel usage={usage} quota={quota} onRefresh={() => { loadQuota(); loadUsage(); }} />
        ) : (
          <section className="table-wrap">
            <div className="table-head">
              <span className="col-name">Skill</span>
              <span className="col-desc">功能详情</span>
              <span>分类</span>
              <span>Agent</span>
              <span>状态</span>
            </div>
            <div className="rows">
              {filtered.map((skill) => (
                <SkillRow key={skill.id} skill={skill} selected={selected?.id === skill.id} onClick={() => setSelectedId(skill.id)} />
              ))}
              {!filtered.length && <div className="empty-state">没有找到匹配的 Skill。</div>}
            </div>
          </section>
        )}
      </main>

      <SkillDetails
        skill={selected}
        roots={payload.roots}
        status={status}
        updateCheck={selected ? updateChecks[selected.id] : null}
        fixResult={selected ? fixResults[selected.id] : null}
        actionResult={selected ? actionResults[selected.id] : null}
        onCheckUpdate={checkUpdate}
        onFixSkill={fixSkill}
        onRunAction={runSkillAction}
      />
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

function SummaryTile({ label, value, detail, tone = "default" }) {
  return (
    <div className={`summary-tile ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{detail}</p>
    </div>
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
      </span>
      <span className="agent">{skill.agent}</span>
      <HealthBadge health={skill.health} />
    </button>
  );
}

function UsagePanel({ usage, quota, onRefresh }) {
  if (!usage || !quota) {
    return <div className="usage-panel empty-state">正在读取 Codex 用量数据。</div>;
  }

  return (
    <section className="usage-panel">
      <div className="quota-hero">
        <div>
          <span className="quota-eyebrow">
            <Gauge size={18} />
            剩余用量
          </span>
          <h2>{quota.remainingPercent != null ? `${quota.remainingPercent}%` : "暂未接入实时额度"}</h2>
          <p>{quota.note}</p>
        </div>
        <button onClick={onRefresh}>
          <RefreshCcw size={16} />
          刷新
        </button>
      </div>

      <div className="quota-detail-grid">
        <section>
          <span>周期</span>
          <strong>{quota.periodLabel || "1 周"}</strong>
        </section>
        <section>
          <span>剩余额度</span>
          <strong>{quota.remainingPercent != null ? `${quota.remainingPercent}%` : "--"}</strong>
        </section>
        <section>
          <span>重置时间</span>
          <strong>{quota.resetDate || "未接入"}</strong>
        </section>
        <section>
          <span>方案</span>
          <strong>{quota.planLabel || "升级至 Pro"}</strong>
        </section>
      </div>

      <div className="usage-note">
        <BarChart3 size={20} />
        <p>下面是本地 Skill 维护统计，用来辅助管理，不代表账号额度或 token/账单消耗。</p>
        <button onClick={onRefresh}>
          <RefreshCcw size={16} />
          刷新
        </button>
      </div>

      <div className="usage-grid">
        <SummaryTile label="Codex Skills" value={usage.totals.codexSkills} detail={`全部来源共 ${usage.totals.allSkills} 个`} />
        <SummaryTile label="不常用 Skill" value={usage.totals.rarelyUsed} detail="按本地维护痕迹估算" />
        <SummaryTile label="健康问题" value={usage.totals.broken ? `${usage.totals.broken} 个失败` : "0"} detail={`${usage.totals.warnings} 个提示`} tone={usage.totals.broken ? "danger" : "success"} />
        <SummaryTile label="Codex 目录占用" value={formatBytes(usage.totals.codexDirSizeBytes)} detail="不含 token / 账单数据" />
      </div>

      <div className="usage-columns">
        <section>
          <h3>分类分布</h3>
          {usage.byCategory.map((item) => (
            <div className="usage-row" key={item.id}>
              <span>{item.name}</span>
              <strong>{item.count}</strong>
            </div>
          ))}
        </section>
        <section>
          <h3>最近更新的 Codex Skills</h3>
          {usage.recentCodexSkills.map((skill) => (
            <div className="usage-row" key={skill.id}>
              <span>{skill.name}</span>
              <strong>{formatDate(skill.updatedAt)}</strong>
            </div>
          ))}
        </section>
      </div>
    </section>
  );
}

function SkillDetails({ skill, roots, status, updateCheck, fixResult, actionResult, onCheckUpdate, onFixSkill, onRunAction }) {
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
            <Fact label="路径" value={skill.path} />
            <Fact label="Agent" value={skill.agent} />
            <Fact label="来源" value={skill.source} />
            <Fact label="更新来源" value={skill.sourceInfo?.url || "未记录"} />
            <Fact label="文件数" value={`${skill.fileCount}`} />
            <Fact label="更新时间" value={formatDate(skill.updatedAt)} />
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
          <p className="long-copy">当前仅显示操作结果卡片。后续可以接入安装、备份、禁用、更新检查的完整审计日志。</p>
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

function formatBytes(value) {
  if (!value) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

createRoot(document.getElementById("root")).render(<App />);
