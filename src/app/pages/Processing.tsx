import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Cpu, Loader2, XCircle } from "lucide-react";
import type { ProgressPhase } from "../../core/worker/protocol";
import { useSession } from "../state/session";
import { useT } from "../state/settings";

const PHASES: ProgressPhase[] = ["reading", "parsing", "decompiling", "analyzing", "done"];

const PHASE_LABEL = {
  reading: "processing.phase.reading",
  parsing: "processing.phase.parsing",
  decompiling: "processing.phase.decompiling",
  analyzing: "processing.phase.analyzing",
  done: "processing.phase.done",
} as const;

export function Processing() {
  const t = useT();
  const navigate = useNavigate();
  const { session, cancel, clear } = useSession();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (session.status === "idle") {
      navigate("/", { replace: true });
    }
  }, [session.status, navigate]);

  useEffect(() => {
    if (session.status !== "processing") return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [session.status]);

  useEffect(() => {
    if (session.status === "ready") {
      navigate("/explorer", { replace: true });
    }
  }, [session.status, navigate]);

  const elapsed = session.startedAt ? Math.max(0, (session.finishedAt ?? now) - session.startedAt) : 0;
  const progress = session.progress;
  const currentIndex = progress ? PHASES.indexOf(progress.phase) : 0;
  const percent =
    session.status === "ready"
      ? 100
      : progress && progress.total > 0
        ? Math.min(99, Math.round((progress.current / progress.total) * 100))
        : 4;

  if (session.status === "error") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-20 text-center sm:px-6">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-400/10 text-rose-400">
          <XCircle size={28} />
        </span>
        <h1 className="mt-5 text-2xl font-bold text-body">{t("upload.error.generic")}</h1>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">{session.error}</p>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              clear();
              navigate("/");
            }}
          >
            {t("actions.retry")}
          </button>
        </div>
      </div>
    );
  }

  if (session.status === "cancelled") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-20 text-center sm:px-6">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-panel-2 text-muted">
          <XCircle size={28} />
        </span>
        <h1 className="mt-5 text-2xl font-bold text-body">{t("processing.cancelled")}</h1>
        <button
          type="button"
          className="btn btn-primary mt-6"
          onClick={() => {
            clear();
            navigate("/");
          }}
        >
          {t("actions.retry")}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
      <div className="surface rounded-2xl p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-panel-2 text-[color:var(--accent)]">
            <Loader2 size={22} className="animate-spin" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-body">{t("processing.title")}</h1>
            <p className="mt-1 truncate text-sm text-muted">{session.fileName}</p>
          </div>
          <span className="chip shrink-0">
            <Cpu size={12} />
            {t("processing.elapsed", { seconds: (elapsed / 1000).toFixed(1) })}
          </span>
        </div>

        <div className="mt-6">
          <div className="h-2 w-full overflow-hidden rounded-full bg-panel-2">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-400 transition-[width] duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-muted">
            <span>{progress?.message ?? t("processing.subtitle")}</span>
            <span>{percent}%</span>
          </div>
        </div>

        <ol className="mt-7 space-y-2">
          {PHASES.map((phase, index) => {
            const state = index < currentIndex ? "done" : index === currentIndex ? "active" : "pending";
            return (
              <li
                key={phase}
                className={[
                  "flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                  state === "active"
                    ? "border-teal-400/40 bg-teal-400/10 text-body"
                    : state === "done"
                      ? "border-line bg-panel-2 text-muted"
                      : "border-line bg-transparent text-muted/60",
                ].join(" ")}
              >
                <span className="flex h-6 w-6 items-center justify-center">
                  {state === "done" ? (
                    <CheckCircle2 size={17} className="text-teal-400" />
                  ) : state === "active" ? (
                    <Loader2 size={16} className="animate-spin text-teal-400" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-current" />
                  )}
                </span>
                <span className="font-medium">{t(PHASE_LABEL[phase])}</span>
                {state === "active" && progress && progress.total > 1 && (
                  <span className="ml-auto text-xs text-muted">
                    {t("common.of", { current: progress.current, total: progress.total })}
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-ghost" onClick={cancel}>
            {t("processing.cancel")}
          </button>
          <span className="text-xs text-muted">{t("processing.workerNote")}</span>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs leading-relaxed text-muted">
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
        <span>{t("limitations.body")}</span>
      </div>
    </div>
  );
}
