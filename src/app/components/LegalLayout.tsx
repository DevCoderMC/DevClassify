import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileText } from "lucide-react";
import { useT } from "../state/settings";

interface LegalLayoutProps {
  title: string;
  updated: string;
  children: ReactNode;
}

export function LegalLayout({ title, updated, children }: LegalLayoutProps) {
  const t = useT();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Link to="/" className="link inline-flex items-center gap-1.5 text-xs">
        <ArrowLeft size={13} />
        {t("actions.back")}
      </Link>
      <div className="mt-4 flex items-center gap-2">
        <FileText size={20} className="text-[color:var(--accent)]" />
        <h1 className="text-2xl font-bold tracking-tight text-body">{title}</h1>
      </div>
      <p className="mt-1 text-xs text-muted">{t("legal.updated", { date: updated })}</p>
      <div className="prose-legal mt-4">{children}</div>
    </div>
  );
}
