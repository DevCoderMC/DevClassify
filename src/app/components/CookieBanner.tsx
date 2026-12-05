import { Link } from "react-router-dom";
import { Cookie, ShieldCheck } from "lucide-react";
import { useConsent } from "../state/consent";
import { useT } from "../state/settings";

export function CookieBanner() {
  const t = useT();
  const { choice, decide } = useConsent();

  if (choice) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-panel/98 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-5 sm:px-6">
        <div className="flex items-start gap-2.5">
          <Cookie size={18} className="mt-0.5 shrink-0 text-[color:var(--accent)]" />
          <div>
            <p className="text-xs font-semibold text-body">{t("cookies.title")}</p>
            <p className="mt-0.5 max-w-3xl text-[11.5px] leading-relaxed text-muted">{t("cookies.body")}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:ml-auto">
          <Link to="/privacy" className="btn btn-ghost px-2.5 py-1.5 text-xs">
            {t("cookies.learn")}
          </Link>
          <button type="button" className="btn btn-ghost px-2.5 py-1.5 text-xs" onClick={() => decide("essential")}>
            {t("cookies.reject")}
          </button>
          <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" onClick={() => decide("accepted")}>
            <ShieldCheck size={13} />
            {t("cookies.accept")}
          </button>
        </div>
      </div>
    </div>
  );
}
