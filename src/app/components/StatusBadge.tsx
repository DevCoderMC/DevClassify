import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { useT } from "../state/settings";

export type ClassStatus = "ok" | "partial" | "failed" | "unavailable";

const STYLES: Record<ClassStatus, { icon: typeof CheckCircle2; className: string; key: "explorer.status.ok" | "explorer.status.partial" | "explorer.status.failed" | "explorer.status.unavailable" }> = {
  ok: { icon: CheckCircle2, className: "border-teal-400/40 bg-teal-400/10 text-teal-400", key: "explorer.status.ok" },
  partial: { icon: AlertTriangle, className: "border-amber-400/40 bg-amber-400/10 text-amber-400", key: "explorer.status.partial" },
  failed: { icon: XCircle, className: "border-rose-400/40 bg-rose-400/10 text-rose-400", key: "explorer.status.failed" },
  unavailable: { icon: MinusCircle, className: "border-line bg-panel-2 text-muted", key: "explorer.status.unavailable" },
};

export function StatusBadge({ status, compact = false }: { status: ClassStatus; compact?: boolean }) {
  const t = useT();
  const style = STYLES[status];
  const Icon = style.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.className}`}>
      <Icon size={compact ? 11 : 12} />
      {t(style.key)}
    </span>
  );
}
