import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Bug,
  CheckCircle2,
  Code2,
  Cpu,
  FileSearch,
  Lock,
  PackageOpen,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import { useSettings, useT } from "../state/settings";
import { useSession } from "../state/session";
import { FileUpload } from "../components/FileUpload";
import { Logo } from "../components/Logo";

const FEATURES = [
  { icon: FileSearch, title: "features.parse.title", desc: "features.parse.desc" },
  { icon: Workflow, title: "features.decompile.title", desc: "features.decompile.desc" },
  { icon: Bug, title: "features.deobf.title", desc: "features.deobf.desc" },
  { icon: PackageOpen, title: "features.export.title", desc: "features.export.desc" },
  { icon: Lock, title: "features.privacy.title", desc: "features.privacy.desc" },
  { icon: Code2, title: "features.editor.title", desc: "features.editor.desc" },
] as const;

const STEPS = [
  { title: "how.step1.title", desc: "how.step1.desc" },
  { title: "how.step2.title", desc: "how.step2.desc" },
  { title: "how.step3.title", desc: "how.step3.desc" },
  { title: "how.step4.title", desc: "how.step4.desc" },
] as const;

export function Dashboard() {
  const t = useT();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const { session, start } = useSession();

  const handleFile = (file: File) => {
    start(file, settings.engine);
    navigate("/processing");
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
      <section className="grid-bg relative overflow-hidden rounded-3xl border border-line bg-panel px-5 py-10 sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-sky-400/10 blur-3xl" />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <span className="chip border-teal-400/40 text-teal-400">
              <ShieldCheck size={13} />
              {t("hero.badge")}
            </span>
            <h1 className="mt-4 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-body sm:text-4xl lg:text-[2.7rem]">
              {t("hero.title")}
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">{t("hero.subtitle")}</p>
            <div className="mt-6 flex flex-wrap gap-2 text-xs">
              <span className="chip"><Cpu size={13} /> {t("hero.stat.local")}</span>
              <span className="chip"><Boxes size={13} /> {t("hero.stat.formats")}</span>
              <span className="chip"><Code2 size={13} /> {t("hero.stat.engine")}</span>
            </div>
            {session.status === "ready" && session.result && (
              <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-teal-400/40 bg-teal-400/10 px-4 py-3">
                <CheckCircle2 size={18} className="text-teal-400" />
                <span className="text-sm text-body">
                  <strong>{session.fileName}</strong> · {session.result.classes.length} {t("explorer.classes").toLowerCase()}
                </span>
                <Link to="/explorer" className="btn btn-primary ml-auto px-3 py-1.5 text-xs">
                  {t("actions.openExplorer")}
                  <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>
          <div className="glow rounded-2xl border border-line bg-panel-2/60 p-3 sm:p-4">
            <FileUpload onFile={handleFile} disabled={session.status === "processing"} />
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-body">{t("features.title")}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t("features.subtitle")}</p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="surface rounded-xl p-5 transition-colors hover:border-[color:var(--accent)]/50">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-panel-2 text-[color:var(--accent)]">
                <feature.icon size={18} />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-body">{t(feature.title)}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{t(feature.desc)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="surface rounded-2xl p-6 sm:p-8">
        <h2 className="text-xl font-bold tracking-tight text-body">{t("how.title")}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <div key={step.title} className="relative rounded-xl border border-line bg-panel-2 p-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[color:var(--accent)] text-xs font-bold text-[#04141a]">
                {index + 1}
              </span>
              <h3 className="mt-3 text-sm font-semibold text-body">{t(step.title)}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{t(step.desc)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 py-12 lg:grid-cols-3">
        <div className="surface rounded-2xl p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-teal-400" />
            <h2 className="text-lg font-bold text-body">{t("privacy.title")}</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t("privacy.body")}</p>
          <ul className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-3">
            {[t("privacy.point1"), t("privacy.point2"), t("privacy.point3")].map((point) => (
              <li key={point} className="flex items-start gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-teal-400" />
                <span className="text-[12.5px] leading-snug">{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="surface flex flex-col gap-4 rounded-2xl p-6">
          <div>
            <div className="flex items-center gap-2">
              <Cpu size={18} className="text-sky-400" />
              <h2 className="text-base font-bold text-body">{t("engines.title")}</h2>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{t("engines.body")}</p>
          </div>
          <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3">
            <div className="flex items-center gap-2 text-amber-400">
              <AlertTriangle size={15} />
              <span className="text-xs font-semibold uppercase tracking-wide">{t("limitations.title")}</span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{t("limitations.body")}</p>
          </div>
        </div>
      </section>

      <section className="mb-12 flex flex-col items-center gap-3 rounded-2xl border border-line bg-panel px-6 py-10 text-center">
        <Logo size={40} />
        <h2 className="text-xl font-bold text-body">{t("brand.name")}</h2>
        <p className="max-w-lg text-sm text-muted">{t("brand.credit")}</p>
        <Link to="/about" className="btn btn-ghost mt-1 text-xs">
          {t("actions.learnMore")}
          <ArrowRight size={14} />
        </Link>
      </section>
    </div>
  );
}
