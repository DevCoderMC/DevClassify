import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { useT } from "../state/settings";

export function NotFound() {
  const t = useT();
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-24 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-panel-2 text-[color:var(--accent)]">
        <Compass size={30} />
      </span>
      <p className="mt-4 font-mono text-sm text-muted">404</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-body">{t("notfound.title")}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{t("notfound.body")}</p>
      <Link to="/" className="btn btn-primary mt-6">
        {t("notfound.home")}
      </Link>
    </div>
  );
}
