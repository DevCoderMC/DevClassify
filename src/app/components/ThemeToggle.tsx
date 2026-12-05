import { Moon, Sun } from "lucide-react";
import { useSettings } from "../state/settings";

export function ThemeToggle() {
  const { settings, setSettings, t } = useSettings();
  const next = settings.theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="btn btn-ghost px-2.5"
      onClick={() => setSettings({ theme: next })}
      title={`${t("theme.toggle")}: ${t(next === "dark" ? "theme.dark" : "theme.light")}`}
      aria-label={t("theme.toggle")}
    >
      {settings.theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
