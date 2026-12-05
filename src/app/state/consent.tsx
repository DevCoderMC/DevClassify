import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CONSENT_STORAGE_KEY, SETTINGS_STORAGE_KEY } from "./storageKeys";

export type ConsentChoice = "accepted" | "essential";

interface ConsentContextValue {
  choice: ConsentChoice | null;
  decide: (choice: ConsentChoice) => void;
  reopen: () => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

function loadChoice(): ConsentChoice | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    return raw === "accepted" || raw === "essential" ? raw : null;
  } catch {
    return null;
  }
}

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ConsentChoice | null>(() => loadChoice());

  const decide = useCallback((next: ConsentChoice) => {
    setChoice(next);
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, next);
      if (next === "essential") localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore storage failures; the choice still holds for this session.
    }
  }, []);

  const reopen = useCallback(() => {
    setChoice(null);
    try {
      localStorage.removeItem(CONSENT_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const value = useMemo(() => ({ choice, decide, reopen }), [choice, decide, reopen]);
  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}

export function useConsent(): ConsentContextValue {
  const context = useContext(ConsentContext);
  if (!context) throw new Error("useConsent must be used inside ConsentProvider");
  return context;
}
