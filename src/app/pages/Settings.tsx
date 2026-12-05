import { useState } from "react";
import { Check, Cpu, Database, RotateCcw, ShieldCheck } from "lucide-react";
import { ENGINES } from "../../core/decompiler/engine";
import { useConsent } from "../state/consent";
import { useSettings } from "../state/settings";

export function Settings() {
  const { settings, setSettings, reset, t } = useSettings();
  const { choice, reopen } = useConsent();
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-body">{t("settings.title")}</h1>
      <p className="mt-2 text-sm text-muted">{t("settings.subtitle")}</p>

      <section className="surface mt-6 rounded-2xl p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t("settings.appearance")}</h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-body" htmlFor="settings-language">
              {t("settings.language")}
            </label>
            <p className="mt-0.5 text-[11.5px] text-muted">{t("settings.languageHint")}</p>
            <select
              id="settings-language"
              className="field mt-2"
              value={settings.language}
              onChange={(event) => setSettings({ language: event.target.value === "de" ? "de" : "en" })}
            >
              <option value="en">English</option>
              <option value="de">Deutsch</option>
            </select>
          </div>

          <div>
            <span className="text-xs font-semibold text-body">{t("settings.theme")}</span>
            <p className="mt-0.5 text-[11.5px] text-muted">{t("settings.themeHint")}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["dark", "light"] as const).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  className={`btn ${settings.theme === theme ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => setSettings({ theme })}
                >
                  {settings.theme === theme && <Check size={14} />}
                  {t(theme === "dark" ? "theme.dark" : "theme.light")}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="surface mt-4 rounded-2xl p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t("settings.editor")}</h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="flex items-center justify-between text-xs font-semibold text-body">
              {t("settings.fontSize")}
              <span className="font-mono text-[11px] text-muted">{settings.fontSize}px</span>
            </span>
            <input
              type="range"
              min={11}
              max={22}
              step={1}
              value={settings.fontSize}
              onChange={(event) => setSettings({ fontSize: Number(event.target.value) })}
              className="mt-2 w-full accent-teal-400"
            />
          </label>

          <div>
            <label className="text-xs font-semibold text-body" htmlFor="settings-tab-size">
              {t("settings.tabSize")}
            </label>
            <select
              id="settings-tab-size"
              className="field mt-2"
              value={settings.tabSize}
              onChange={(event) => setSettings({ tabSize: Number(event.target.value) })}
            >
              <option value={2}>2</option>
              <option value={4}>4</option>
              <option value={8}>8</option>
            </select>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {(
            [
              { key: "wordWrap", label: "settings.wordWrap" },
              { key: "minimap", label: "settings.minimap" },
              { key: "lineNumbers", label: "settings.lineNumbers" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                settings[item.key] ? "border-teal-400/40 bg-teal-400/10 text-body" : "border-line bg-panel-2 text-muted"
              }`}
              onClick={() => setSettings({ [item.key]: !settings[item.key] })}
            >
              <span className="font-medium">{t(item.label)}</span>
              <span className="text-[11px]">{settings[item.key] ? t("settings.on") : t("settings.off")}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="surface mt-4 rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Cpu size={16} className="text-sky-400" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t("settings.engine")}</h2>
        </div>
        <p className="mt-2 text-[11.5px] text-muted">{t("settings.engineHint")}</p>
        <div className="mt-3 flex flex-col gap-2">
          {ENGINES.map((engine) => (
            <div
              key={engine.id}
              className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 ${
                engine.available ? "border-line bg-panel-2" : "border-line bg-transparent opacity-70"
              }`}
            >
              <span className="mt-0.5">
                {settings.engine === engine.id ? (
                  <Check size={15} className="text-teal-400" />
                ) : (
                  <span className="block h-[15px] w-[15px] rounded-full border border-line" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-body">
                    {engine.id === "builtin"
                      ? t("settings.engine.builtin")
                      : engine.id === "cfr"
                        ? t("settings.engine.cfr")
                        : t("settings.engine.vineflower")}
                  </span>
                  {!engine.available && (
                    <span className="chip border-amber-400/40 px-1.5 py-0 text-[10px] text-amber-400">
                      {t("settings.engine.unavailable")}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{engine.reason ?? engine.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="surface mt-4 rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Database size={16} className="text-teal-400" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t("settings.privacy")}</h2>
        </div>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-body">{t("settings.consent")}</p>
            <p className="mt-0.5 text-[11.5px] text-muted">{t("settings.consentHint")}</p>
            {choice && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-teal-400">
                <ShieldCheck size={12} />
                {choice === "accepted" ? t("cookies.accept") : t("cookies.reject")}
              </p>
            )}
          </div>
          <button type="button" className="btn btn-ghost shrink-0 text-xs" onClick={reopen}>
            {t("settings.consentReset")}
          </button>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {confirmReset ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted">{t("settings.resetConfirm")}</span>
            <button
              type="button"
              className="btn btn-primary text-xs"
              onClick={() => {
                reset();
                setConfirmReset(false);
              }}
            >
              {t("settings.reset")}
            </button>
            <button type="button" className="btn btn-ghost text-xs" onClick={() => setConfirmReset(false)}>
              {t("actions.cancel")}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost text-xs" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={13} />
            {t("settings.reset")}
          </button>
        )}
        <span className="text-xs text-muted">{t("settings.saved")}</span>
      </div>
    </div>
  );
}
