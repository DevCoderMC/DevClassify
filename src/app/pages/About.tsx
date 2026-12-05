import { Link } from "react-router-dom";
import { ArrowRight, Code2, Cpu, ExternalLink, ShieldCheck, Wrench } from "lucide-react";
import { Logo } from "../components/Logo";
import { useT } from "../state/settings";

export function About() {
  const t = useT();

  const blocks = [
    { title: "about.what", body: "about.whatBody", icon: Wrench },
    { title: "about.stack", body: "about.stackBody", icon: Code2 },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <Logo size={56} />
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-body">{t("about.title")}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{t("about.lead")}</p>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {blocks.map((block) => (
          <section key={block.title} className="surface rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <block.icon size={17} className="text-[color:var(--accent)]" />
              <h2 className="text-sm font-semibold text-body">{t(block.title)}</h2>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{t(block.body)}</p>
          </section>
        ))}
      </div>

      <section className="surface mt-4 rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Cpu size={17} className="text-sky-400" />
          <h2 className="text-sm font-semibold text-body">{t("about.engines")}</h2>
        </div>
        <div className="mt-3 flex flex-col gap-2.5">
          <div className="rounded-lg border border-teal-400/30 bg-teal-400/10 p-3">
            <p className="text-xs font-semibold text-teal-400">{t("settings.engine.builtin")}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t("about.engine.builtin")}</p>
          </div>
          <div className="rounded-lg border border-line bg-panel-2 p-3">
            <p className="text-xs font-semibold text-body">{t("settings.engine.cfr")}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t("about.engine.cfr")}</p>
          </div>
          <div className="rounded-lg border border-line bg-panel-2 p-3">
            <p className="text-xs font-semibold text-body">{t("settings.engine.vineflower")}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t("about.engine.vineflower")}</p>
          </div>
        </div>
      </section>

      <section className="surface mt-4 rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-body">{t("about.limits")}</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">{t("about.limitsBody")}</p>
        <Link to="/privacy" className="link mt-3 inline-flex items-center gap-1 text-xs">
          <ShieldCheck size={13} />
          {t("footer.privacy")}
        </Link>
      </section>

      <section className="mt-4 flex flex-col items-start gap-3 rounded-2xl border border-line bg-panel p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-body">{t("about.credit")}</h2>
          <p className="mt-1 text-[13px] text-muted">{t("about.creditBody")}</p>
        </div>
        <Link to="/" className="btn btn-primary shrink-0 text-xs">
          {t("actions.upload")}
          <ArrowRight size={14} />
        </Link>
      </section>

      <p className="mt-6 flex items-center gap-1.5 text-[11px] text-muted">
        <ExternalLink size={12} />
        {t("footer.local")}
      </p>
    </div>
  );
}
