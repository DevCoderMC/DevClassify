import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { EngineId } from "../../core/decompiler/engine";
import { translate, type Language, type MessageKey } from "../i18n";
import { useConsent } from "./consent";
import { SETTINGS_STORAGE_KEY } from "./storageKeys";

export type Theme = "dark" | "light";

export interface Settings {
  language: Language;
  theme: Theme;
  fontSize: number;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
  lineNumbers: boolean;
  engine: EngineId;
}

const DEFAULTS: Settings = {
  language: "en",
  theme: "dark",
  fontSize: 13,
  tabSize: 4,
  wordWrap: false,
  minimap: true,
  lineNumbers: true,
  engine: "builtin",
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const merged = { ...DEFAULTS, ...parsed };
    if (merged.language !== "en" && merged.language !== "de") merged.language = DEFAULTS.language;
    if (merged.theme !== "dark" && merged.theme !== "light") merged.theme = DEFAULTS.theme;
    if (merged.engine !== "builtin") merged.engine = "builtin";
    merged.fontSize = Math.min(22, Math.max(11, Number(merged.fontSize) || DEFAULTS.fontSize));
    merged.tabSize = [2, 4, 8].includes(Number(merged.tabSize)) ? Number(merged.tabSize) : DEFAULTS.tabSize;
    return merged;
  } catch {
    return DEFAULTS;
  }
}

interface SettingsContextValue {
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
  reset: () => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { choice } = useConsent();
  const [settings, setState] = useState<Settings>(() => (choice === "accepted" ? loadSettings() : DEFAULTS));


  useEffect(() => {
    if (choice !== "accepted") return;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Storage can be full or disabled; the app continues with in-memory settings.
    }
  }, [settings, choice]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.language;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", settings.theme === "dark" ? "#0b0f14" : "#f5f7fa");
  }, [settings.theme, settings.language]);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setState((current) => ({ ...current, ...patch }));
  }, []);

  const reset = useCallback(() => setState(DEFAULTS), []);

  const value = useMemo<SettingsContextValue>(() => {
    return {
      settings,
      setSettings,
      reset,
      t: (key, vars) => translate(settings.language, key, vars),
    };
  }, [settings, setSettings, reset]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error("useSettings must be used inside SettingsProvider");
  return context;
}

export function useT(): (key: MessageKey, vars?: Record<string, string | number>) => string {
  return useSettings().t;
}
