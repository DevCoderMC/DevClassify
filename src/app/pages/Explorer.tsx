import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileText,
  Folder,
  FolderTree,
  Info,
  Package,
  ScrollText,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import type { DecompiledClass } from "../../core/decompiler/engine";
import { projectToTextFile, projectToZip } from "../../core/project/reconstruct";
import {
  copyText,
  downloadBytes,
  downloadText,
  formatBytes,
  formatDuration,
  formatNumber,
  looksLikeText,
} from "../lib/format";
import { CodeEditor } from "../components/CodeEditor";
import { ReportView } from "../components/ReportView";
import { StatusBadge } from "../components/StatusBadge";
import { useSession } from "../state/session";
import { useT } from "../state/settings";

type TabRef =
  | { key: string; kind: "class"; className: string }
  | { key: string; kind: "resource"; path: string }
  | { key: string; kind: "project"; path: string };

interface TabContent {
  title: string;
  language: string;
  value: string;
  binary: boolean;
  downloadName: string;
  bytes: Uint8Array | null;
}

function extensionLanguage(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".xml") || lower.endsWith(".pom") || lower.endsWith(".xsd")) return "xml";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".properties")) return "ini";
  if (lower.endsWith(".java")) return "java";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  return "plaintext";
}

function baseName(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash >= 0 ? path.slice(slash + 1) : path;
}

const STATUS_DOT: Record<DecompiledClass["status"], string> = {
  ok: "bg-teal-400",
  partial: "bg-amber-400",
  failed: "bg-rose-400",
  unavailable: "bg-slate-500",
};

export function Explorer() {
  const t = useT();
  const navigate = useNavigate();
  const { session, project, resourceBytes, clear } = useSession();

  const [tabs, setTabs] = useState<TabRef[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [panelTab, setPanelTab] = useState<"report" | "details">("details");
  const [mobileReport, setMobileReport] = useState(false);
  const [mobileTree, setMobileTree] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const result = session.result;

  const classes = result?.classes ?? [];

  const filteredClasses = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return classes;
    return classes.filter(
      (entry) =>
        entry.className.toLowerCase().includes(needle) ||
        entry.simpleName.toLowerCase().includes(needle),
    );
  }, [classes, query]);

  const filteredGrouped = useMemo(() => {
    const map = new Map<string, DecompiledClass[]>();
    for (const entry of filteredClasses) {
      const pkg = entry.packageName || "(default)";
      const list = map.get(pkg) ?? [];
      list.push(entry);
      map.set(pkg, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredClasses]);

  const resources = useMemo(() => {
    if (!result) return [];
    return result.archive.entries.filter(
      (entry) => entry.kind !== "class" && entry.path !== "META-INF/MANIFEST.MF",
    );
  }, [result]);

  const filteredResources = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return resources;
    return resources.filter((entry) => entry.path.toLowerCase().includes(needle));
  }, [resources, query]);

  const openTab = (tab: TabRef) => {
    setTabs((current) => (current.some((entry) => entry.key === tab.key) ? current : [...current, tab]));
    setActiveKey(tab.key);
    setMobileTree(false);
  };

  const closeTab = (key: string) => {
    setTabs((current) => {
      const index = current.findIndex((entry) => entry.key === key);
      const next = current.filter((entry) => entry.key !== key);
      if (activeKey === key) {
        const fallback = next[Math.min(index, next.length - 1)];
        setActiveKey(fallback ? fallback.key : null);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!result || tabs.length > 0) return;
    const mainClass = result.archive.manifest?.mainClass;
    const preferred =
      (mainClass && result.classes.find((entry) => entry.className === mainClass)) ||
      result.classes[0];
    if (preferred) {
      const tab: TabRef = { key: `class:${preferred.className}`, kind: "class", className: preferred.className };
      setTabs([tab]);
      setActiveKey(tab.key);
    }
  }, [result, tabs.length]);

  useEffect(() => {
    if (session.status === "idle") navigate("/", { replace: true });
  }, [session.status, navigate]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!result) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-24 text-center">
        <Package size={40} className="text-muted" />
        <h1 className="mt-4 text-2xl font-bold text-body">{t("explorer.empty")}</h1>
        <p className="mt-2 text-sm text-muted">{t("explorer.emptyHint")}</p>
        <Link to="/" className="btn btn-primary mt-6">
          {t("actions.upload")}
        </Link>
      </div>
    );
  }

  const activeTab = tabs.find((entry) => entry.key === activeKey) ?? null;

  const contentFor = (tab: TabRef | null): TabContent | null => {
    if (!tab) return null;
    if (tab.kind === "class") {
      const entry = result.classes.find((item) => item.className === tab.className);
      if (!entry) return null;
      return {
        title: entry.simpleName,
        language: "java",
        value: entry.source || `// ${entry.className} has no reconstructed source\n`,
        binary: false,
        downloadName: entry.sourceFileName,
        bytes: null,
      };
    }
    if (tab.kind === "project") {
      const value = project ? projectToTextFile(project, tab.path) : null;
      return {
        title: baseName(tab.path),
        language: extensionLanguage(tab.path),
        value: value ?? "",
        binary: false,
        downloadName: baseName(tab.path),
        bytes: value ? new TextEncoder().encode(value) : null,
      };
    }
    const data = resourceBytes(tab.path);
    if (!data) {
      return {
        title: baseName(tab.path),
        language: "plaintext",
        value: t("explorer.binary"),
        binary: true,
        downloadName: baseName(tab.path),
        bytes: null,
      };
    }
    const text = looksLikeText(tab.path, data);
    return {
      title: baseName(tab.path),
      language: extensionLanguage(tab.path),
      value: text ? new TextDecoder("utf-8", { fatal: false }).decode(data) : t("explorer.binary"),
      binary: !text,
      downloadName: baseName(tab.path),
      bytes: data,
    };
  };

  const activeContent = contentFor(activeTab);
  const activeClass =
    activeTab?.kind === "class" ? result.classes.find((entry) => entry.className === activeTab.className) : null;

  const handleCopy = async () => {
    if (!activeContent) return;
    const ok = await copyText(activeContent.value);
    setToast(ok ? t("explorer.copyDone") : t("explorer.copyFailed"));
  };

  const handleDownloadActive = () => {
    if (!activeContent) return;
    if (activeContent.bytes) {
      downloadBytes(activeContent.bytes, activeContent.downloadName);
    } else {
      downloadText(activeContent.value, activeContent.downloadName, "text/plain;charset=utf-8");
    }
  };

  const handleDownloadProject = () => {
    if (!project) return;
    downloadBytes(projectToZip(project), `${project.name}-source.zip`, "application/zip");
  };

  const downloadProjectFile = (path: string, fileName: string, type: string) => {
    if (!project) return;
    const value = projectToTextFile(project, path);
    if (value === null) return;
    downloadText(value, fileName, type);
  };

  const togglePackage = (pkg: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(pkg)) next.delete(pkg);
      else next.add(pkg);
      return next;
    });
  };

  const openReport = () => {
    if (!project) return;
    openTab({ key: "project:reports/decompilation-report.md", kind: "project", path: "reports/decompilation-report.md" });
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col bg-app">
      <div className="flex h-10 items-center gap-2 border-b border-line bg-panel px-3">
        <Package size={15} className="text-[color:var(--accent)]" />
        <span className="truncate text-xs font-semibold text-body">{session.fileName}</span>
        <span className="hidden text-[11px] text-muted sm:inline">
          {formatNumber(result.archive.stats.classCount)} {t("explorer.classes").toLowerCase()} · {formatBytes(result.archive.stats.totalUncompressed)} · {formatDuration(result.processingMs)}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            className="btn btn-ghost px-2 py-1 text-xs md:hidden"
            onClick={() => setMobileTree((open) => !open)}
            aria-label={t("explorer.tree")}
            title={t("explorer.tree")}
          >
            <FolderTree size={14} />
          </button>
          <button type="button" className="btn btn-subtle px-2.5 py-1 text-xs" onClick={openReport} title={t("report.title")}>
            <ScrollText size={13} />
            <span className="hidden sm:inline">{t("report.title")}</span>
          </button>
          <button type="button" className="btn btn-subtle px-2.5 py-1 text-xs" onClick={handleDownloadProject} title={t("actions.downloadProject")}>
            <Download size={13} />
            <span className="hidden sm:inline">{t("actions.downloadProject")}</span>
          </button>
          <button type="button" className="btn btn-ghost px-2 py-1 text-xs" onClick={() => setMobileReport(true)} title={t("report.title")}>
            <ShieldAlert size={14} className="xl:hidden" />
          </button>
          <button
            type="button"
            className="btn btn-ghost px-2.5 py-1 text-xs"
            onClick={() => {
              clear();
              navigate("/");
            }}
            title={t("actions.reset")}
          >
            <X size={13} />
            <span className="hidden md:inline">{t("actions.reset")}</span>
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {mobileTree && (
          <button
            type="button"
            className="absolute inset-0 z-20 bg-black/50 md:hidden"
            onClick={() => setMobileTree(false)}
            aria-label={t("actions.close")}
          />
        )}
        <aside
          className={`${mobileTree ? "absolute inset-y-0 left-0 z-30 flex" : "hidden"} w-72 shrink-0 flex-col border-r border-line bg-panel md:static md:z-auto md:flex`}
        >
          <div className="border-b border-line p-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="field pl-8 py-1.5 text-xs"
                  placeholder={t("explorer.search")}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label={t("explorer.search")}
                />
              </div>
              <button
                type="button"
                className="btn btn-ghost px-1.5 py-1 md:hidden"
                onClick={() => setMobileTree(false)}
                aria-label={t("actions.close")}
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-2">
            <div className="mb-1 flex items-center justify-between px-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t("explorer.classes")}</span>
              <span className="text-[10px] text-muted">{formatNumber(filteredClasses.length)}</span>
            </div>
            {filteredGrouped.length === 0 && <p className="px-2 py-2 text-xs text-muted">{t("explorer.noResults")}</p>}
            {filteredGrouped.map(([pkg, list]) => {
              const isCollapsed = collapsed.has(pkg) && !query;
              return (
                <div key={pkg} className="mb-0.5">
                  <button
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-muted hover:bg-panel-2"
                    onClick={() => togglePackage(pkg)}
                  >
                    {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                    <Folder size={12} />
                    <span className="truncate">{pkg}</span>
                    <span className="ml-auto text-[10px] font-normal">{list.length}</span>
                  </button>
                  {!isCollapsed && (
                    <div className="ml-1 flex flex-col">
                      {list.map((entry) => {
                        const key = `class:${entry.className}`;
                        const active = activeKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => openTab({ key, kind: "class", className: entry.className })}
                            title={entry.className}
                            className={`flex items-center gap-2 rounded-md px-2 py-1 text-left text-[12.5px] ${
                              active ? "bg-panel-2 text-body" : "text-muted hover:bg-panel-2 hover:text-body"
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[entry.status]}`} />
                            <FileCode2 size={13} className="shrink-0 opacity-70" />
                            <span className="truncate">{entry.simpleName}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredResources.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between px-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t("explorer.resources")}</span>
                  <span className="text-[10px] text-muted">{formatNumber(filteredResources.length)}</span>
                </div>
                {filteredResources.map((entry) => {
                  const key = `resource:${entry.path}`;
                  const active = activeKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openTab({ key, kind: "resource", path: entry.path })}
                      title={entry.path}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[12.5px] ${
                        active ? "bg-panel-2 text-body" : "text-muted hover:bg-panel-2 hover:text-body"
                      }`}
                    >
                      <FileText size={13} className="shrink-0 opacity-70" />
                      <span className="truncate">{baseName(entry.path)}</span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted">{formatBytes(entry.size)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col bg-[color:var(--bg)]">
          <div className="flex h-9 items-stretch overflow-x-auto border-b border-line bg-panel">
            {tabs.length === 0 && <div className="flex items-center px-3 text-xs text-muted">{t("explorer.selectClass")}</div>}
            {tabs.map((tab) => {
              const active = tab.key === activeKey;
              const title =
                tab.kind === "class"
                  ? result.classes.find((entry) => entry.className === tab.className)?.simpleName ?? tab.className
                  : baseName(tab.path);
              return (
                <div
                  key={tab.key}
                  className={`group flex min-w-0 shrink-0 items-center gap-1.5 border-r border-line px-3 text-xs ${
                    active ? "bg-[color:var(--bg)] text-body" : "text-muted hover:bg-panel-2"
                  }`}
                >
                  <button type="button" className="flex min-w-0 items-center gap-1.5" onClick={() => setActiveKey(tab.key)} title={title}>
                    {tab.kind === "class" ? <FileCode2 size={12} /> : tab.kind === "project" ? <ScrollText size={12} /> : <FileText size={12} />}
                    <span className="max-w-[160px] truncate">{title}</span>
                  </button>
                  <button
                    type="button"
                    className="rounded p-0.5 text-muted opacity-0 hover:bg-panel-2 hover:text-body group-hover:opacity-100"
                    onClick={() => closeTab(tab.key)}
                    aria-label={t("explorer.closeTab")}
                  >
                    <X size={12} />
                  </button>
                </div>
              );
            })}
            {activeContent && (
              <div className="ml-auto flex shrink-0 items-center gap-1 border-l border-line px-2">
                {activeClass && <StatusBadge status={activeClass.status} compact />}
                <button type="button" className="btn btn-ghost px-1.5 py-1" onClick={handleCopy} title={t("actions.copy")} aria-label={t("actions.copy")}>
                  <Copy size={13} />
                </button>
                <button type="button" className="btn btn-ghost px-1.5 py-1" onClick={handleDownloadActive} title={t("actions.download")} aria-label={t("actions.download")}>
                  <Download size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1">
            {activeContent ? (
              <CodeEditor
                key={activeTab?.key ?? "empty"}
                path={activeTab?.key ?? "empty"}
                language={activeContent.language}
                value={activeContent.value}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm text-muted">
                <FileCode2 size={32} />
                <span>{t("explorer.selectClass")}</span>
              </div>
            )}
          </div>

          {activeClass && (
            <div className="flex h-8 shrink-0 items-center gap-3 overflow-x-auto border-t border-line bg-panel px-3 text-[11px] text-muted">
              <span className="truncate font-medium text-body">{activeClass.className}</span>
              <span>{t("explorer.javaVersion", { version: activeClass.javaVersion })}</span>
              <span>{activeClass.methodsDecompiled} {t("explorer.methods")}</span>
              <span className="flex items-center gap-1">
                <AlertTriangle size={11} className={activeClass.warnings.length > 0 ? "text-amber-400" : ""} />
                {activeClass.warnings.length}
              </span>
              <span className="ml-auto hidden shrink-0 sm:inline">{activeClass.engine}</span>
            </div>
          )}
        </section>

        <aside className="hidden w-[360px] shrink-0 flex-col border-l border-line bg-panel xl:flex">
          <div className="flex h-9 shrink-0 items-stretch border-b border-line">
            <button
              type="button"
              className={`flex-1 border-r border-line text-[11px] font-semibold uppercase tracking-wide ${
                panelTab === "details" ? "bg-[color:var(--bg)] text-body" : "text-muted hover:text-body"
              }`}
              onClick={() => setPanelTab("details")}
            >
              {t("explorer.details")}
            </button>
            <button
              type="button"
              className={`flex-1 text-[11px] font-semibold uppercase tracking-wide ${
                panelTab === "report" ? "bg-[color:var(--bg)] text-body" : "text-muted hover:text-body"
              }`}
              onClick={() => setPanelTab("report")}
            >
              {t("report.title")}
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {panelTab === "report" ? (
              <ReportView report={result.report} />
            ) : (
              <div className="flex flex-col gap-3 p-3">
                <div className="rounded-xl border border-line bg-panel-2 p-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("report.archive")}</h3>
                  <dl className="mt-2 space-y-1 text-xs">
                    <div className="flex justify-between gap-2"><dt className="text-muted">{t("report.archive")}</dt><dd className="truncate text-body">{result.archive.kind.toUpperCase()}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted">{t("report.entries")}</dt><dd className="text-body">{formatNumber(result.archive.stats.entryCount)}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted">{t("report.resources")}</dt><dd className="text-body">{formatNumber(result.archive.stats.resourceCount)}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted">{t("report.uncompressed")}</dt><dd className="text-body">{formatBytes(result.archive.stats.totalUncompressed)}</dd></div>
                  </dl>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" className="btn btn-ghost px-2 py-1 text-[11px]" onClick={handleDownloadProject}>
                      <Download size={12} /> {t("actions.downloadProject")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost px-2 py-1 text-[11px]"
                      onClick={() => downloadProjectFile("reports/decompilation-report.md", "decompilation-report.md", "text/markdown")}
                    >
                      {t("actions.downloadReport")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost px-2 py-1 text-[11px]"
                      onClick={() => downloadProjectFile("reports/rename-map.json", "rename-map.json", "application/json")}
                    >
                      {t("actions.downloadRenameMap")}
                    </button>
                  </div>
                </div>

                {result.archive.manifest && (
                  <div className="rounded-xl border border-line bg-panel-2 p-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("explorer.manifest")}</h3>
                    <dl className="mt-2 space-y-1 text-xs">
                      {Object.entries(result.archive.manifest.attributes).slice(0, 14).map(([key, value]) => (
                        <div key={key} className="flex justify-between gap-2">
                          <dt className="shrink-0 text-muted">{key}</dt>
                          <dd className="truncate text-right text-body" title={value}>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {activeClass && (
                  <div className="rounded-xl border border-line bg-panel-2 p-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("explorer.details")}</h3>
                      <StatusBadge status={activeClass.status} compact />
                    </div>
                    <p className="mt-2 break-all font-mono text-[11px] text-body">{activeClass.className}</p>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                      <span className="rounded bg-[color:var(--bg)] px-2 py-1 text-muted">{t("explorer.methods")}: <strong className="text-body">{activeClass.methodsDecompiled}</strong></span>
                      <span className="rounded bg-[color:var(--bg)] px-2 py-1 text-muted">{t("explorer.javaVersion", { version: activeClass.javaVersion })}</span>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                        <AlertTriangle size={12} className={activeClass.warnings.length > 0 ? "text-amber-400" : ""} />
                        {t("explorer.warnings")} ({activeClass.warnings.length})
                      </div>
                      {activeClass.warnings.length === 0 ? (
                        <p className="mt-1 text-[11.5px] text-muted">{t("explorer.noWarnings")}</p>
                      ) : (
                        <ul className="mt-1.5 flex flex-col gap-1">
                          {activeClass.warnings.map((warning, index) => (
                            <li key={index} className="rounded bg-[color:var(--bg)] px-2 py-1 text-[11px] leading-relaxed text-amber-400/90">
                              {warning}
                            </li>
                          ))}
                        </ul>
                      )}
                      {activeClass.status === "partial" && (
                        <p className="mt-2 text-[11px] leading-relaxed text-muted">{t("explorer.bytecodeNote")}</p>
                      )}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-line bg-panel-2 p-3">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <Info size={12} /> {t("report.parseFailures")}
                  </h3>
                  {result.parseFailures.length === 0 ? (
                    <p className="mt-1.5 text-[11.5px] text-muted">{t("report.parseFailures.none")}</p>
                  ) : (
                    <ul className="mt-1.5 flex flex-col gap-1">
                      {result.parseFailures.map((failure) => (
                        <li key={failure.path} className="rounded bg-[color:var(--bg)] px-2 py-1 text-[11px] text-rose-400">
                          <span className="font-mono">{failure.path}</span>: {failure.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {mobileReport && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/60 xl:hidden" onClick={() => setMobileReport(false)}>
          <div className="ml-auto flex h-full w-full max-w-sm flex-col bg-panel" onClick={(event) => event.stopPropagation()}>
            <div className="flex h-11 items-center justify-between border-b border-line px-3">
              <span className="text-sm font-semibold text-body">{t("report.title")}</span>
              <button type="button" className="btn btn-ghost px-2 py-1" onClick={() => setMobileReport(false)} aria-label={t("actions.close")}>
                <X size={16} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ReportView report={result.report} />
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-line bg-panel px-4 py-2 text-xs text-body shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
