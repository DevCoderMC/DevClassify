import { Languages } from "lucide-react";
import { LANGUAGES, type Language } from "../i18n";
import { useSettings } from "../state/settings";

export function LanguageToggle() {
  const { settings, setSettings, t } = useSettings();
  const next: Language = settings.language === "en" ? "de" : "en";
  const nextLabel = LANGUAGES.find((entry) => entry.id === next)?.label ?? next;
  return (
    <button
      type="button"
      className="btn btn-ghost gap-1.5 px-2.5 text-xs font-semibold uppercase"
      onClick={() => setSettings({ language: next })}
      title={`${t("language.label")}: ${nextLabel}`}
      aria-label={`${t("language.label")}: ${nextLabel}`}
    >
      <Languages size={16} />
      <span>{settings.language}</span>
    </button>
  );
}
