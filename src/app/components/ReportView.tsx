import { AlertTriangle, Info, ShieldAlert, ShieldCheck } from "lucide-react";
import type { DeobfuscationReport, FindingSeverity } from "../../core/deobfuscation";
import { formatNumber } from "../lib/format";
import { useT } from "../state/settings";

const SEVERITY_STYLE: Record<FindingSeverity, { className: string; key: "report.severity.info" | "report.severity.low" | "report.severity.medium" | "report.severity.high" }> = {
  info: { className: "border-sky-400/40 bg-sky-400/10 text-sky-400", key: "report.severity.info" },
  low: { className: "border-teal-400/40 bg-teal-400/10 text-teal-400", key: "report.severity.low" },
  medium: { className: "border-amber-400/40 bg-amber-400/10 text-amber-400", key: "report.severity.medium" },
  high: { className: "border-rose-400/40 bg-rose-400/10 text-rose-400", key: "report.severity.high" },
};

function gradeKey(grade: DeobfuscationReport["grade"]) {
  switch (grade) {
    case "clean":
      return "report.grade.clean" as const;
    case "lightly obfuscated":
      return "report.grade.lightly" as const;
    case "obfuscated":
      return "report.grade.obfuscated" as const;
    default:
      return "report.grade.heavily" as const;
  }
}

export function ReportView({ report }: { report: DeobfuscationReport }) {
  const t = useT();
  const stats = [
    { label: t("report.classes"), value: report.stats.classCount },
    { label: t("report.methods"), value: report.stats.methodCount },
    { label: t("report.fields"), value: report.stats.fieldCount },
    { label: t("report.synthetic"), value: report.stats.syntheticMembers },
    { label: t("report.strings"), value: report.stats.stringConstantCount },
    { label: t("report.suspicious"), value: report.stats.suspiciousStringCount },
  ];

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="rounded-xl border border-line bg-panel-2 p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t("report.score")}</span>
          <span className="text-sm font-bold text-body">{report.score}/100</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[color:var(--bg)]">
          <div
            className={`h-full rounded-full ${report.score >= 65 ? "bg-rose-400" : report.score >= 40 ? "bg-amber-400" : report.score >= 15 ? "bg-sky-400" : "bg-teal-400"}`}
            style={{ width: `${Math.max(2, report.score)}%` }}
          />
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-sm font-medium text-body">
          {report.score >= 40 ? <ShieldAlert size={15} className="text-amber-400" /> : <ShieldCheck size={15} className="text-teal-400" />}
          {t(gradeKey(report.grade))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg border border-line bg-panel-2 px-2.5 py-2">
            <div className="text-lg font-bold leading-tight text-body">{formatNumber(stat.value)}</div>
            <div className="text-[11px] text-muted">{stat.label}</div>
          </div>
        ))}
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("report.findings")}</h3>
        {report.findings.length === 0 ? (
          <p className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs text-muted">{t("report.noFindings")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {report.findings.map((finding) => {
              const style = SEVERITY_STYLE[finding.severity];
              return (
                <div key={finding.id} className="rounded-lg border border-line bg-panel-2 p-2.5">
                  <div className="flex items-start gap-2">
                    <span className={`mt-0.5 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${style.className}`}>
                      {finding.severity === "info" ? <Info size={10} /> : <AlertTriangle size={10} />}
                      {t(style.key)}
                    </span>
                    <span className="text-[11px] text-muted">{t("report.confidence", { value: Math.round(finding.confidence * 100) })}</span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-body">{finding.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{finding.description}</p>
                  {finding.evidence.length > 0 && (
                    <ul className="mt-1.5 flex flex-col gap-0.5">
                      {finding.evidence.slice(0, 6).map((item, index) => (
                        <li key={`${finding.id}-${index}`} className="truncate rounded bg-[color:var(--bg)] px-1.5 py-0.5 font-mono text-[10.5px] text-muted" title={item}>
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("report.renames")}</h3>
        {report.renames.length === 0 ? (
          <p className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs text-muted">{t("report.noRenames")}</p>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              {report.renames.slice(0, 60).map((rename, index) => (
                <div key={`${rename.owner}-${rename.from}-${index}`} className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-[11px]">
                  <span className="chip shrink-0 px-1.5 py-0 text-[10px]">{rename.kind}</span>
                  <span className="truncate font-mono text-body">{rename.from}</span>
                  <span className="text-muted">-&gt;</span>
                  <span className="truncate font-mono text-teal-400">{rename.to}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">{t("report.renameNote")}</p>
          </>
        )}
      </div>
    </div>
  );
}
