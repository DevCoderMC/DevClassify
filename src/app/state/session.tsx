import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { EngineId } from "../../core/decompiler/engine";
import type { ProcessResult } from "../../core/worker/protocol";
import type { ProjectBundle } from "../../core/project/reconstruct";
import { processArchive, ProcessCancelledError, type ProcessHandle, type ProcessProgress } from "../lib/processArchive";

export type SessionStatus = "idle" | "processing" | "ready" | "error" | "cancelled";

export interface SessionState {
  status: SessionStatus;
  fileName: string | null;
  progress: ProcessProgress | null;
  result: ProcessResult | null;
  error: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}

const INITIAL: SessionState = {
  status: "idle",
  fileName: null,
  progress: null,
  result: null,
  error: null,
  startedAt: null,
  finishedAt: null,
};

interface SessionContextValue {
  session: SessionState;
  start: (file: File, engine: EngineId) => void;
  cancel: () => void;
  clear: () => void;
  project: ProjectBundle | null;
  resourceBytes: (path: string) => Uint8Array | null;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>(INITIAL);
  const handleRef = useRef<ProcessHandle | null>(null);
  const runIdRef = useRef(0);

  const cancel = useCallback(() => {
    handleRef.current?.cancel();
    handleRef.current = null;
    runIdRef.current += 1;
    setSession((current) =>
      current.status === "processing"
        ? { ...current, status: "cancelled", progress: null, finishedAt: Date.now() }
        : current,
    );
  }, []);

  const start = useCallback((file: File, engine: EngineId) => {
    handleRef.current?.cancel();
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    const startedAt = Date.now();
    setSession({
      status: "processing",
      fileName: file.name,
      progress: { phase: "reading", message: file.name, current: 0, total: 1 },
      result: null,
      error: null,
      startedAt,
      finishedAt: null,
    });

    const handle = processArchive(file, engine, (progress) => {
      if (runIdRef.current !== runId) return;
      setSession((current) => (current.status === "processing" ? { ...current, progress } : current));
    });
    handleRef.current = handle;

    handle.promise.then(
      (result) => {
        if (runIdRef.current !== runId) return;
        handleRef.current = null;
        setSession((current) => ({
          ...current,
          status: "ready",
          result,
          progress: null,
          error: null,
          finishedAt: Date.now(),
        }));
      },
      (error: unknown) => {
        if (runIdRef.current !== runId) return;
        handleRef.current = null;
        if (error instanceof ProcessCancelledError) {
          setSession((current) => ({
            ...current,
            status: "cancelled",
            progress: null,
            finishedAt: Date.now(),
          }));
          return;
        }
        setSession((current) => ({
          ...current,
          status: "error",
          error: error instanceof Error ? error.message : String(error),
          progress: null,
          finishedAt: Date.now(),
        }));
      },
    );
  }, []);

  const clear = useCallback(() => {
    handleRef.current?.cancel();
    handleRef.current = null;
    runIdRef.current += 1;
    setSession(INITIAL);
  }, []);

  const project = session.result?.project ?? null;

  const resourceBytes = useCallback(
    (path: string): Uint8Array | null => {
      if (!project) return null;
      const file = project.files.find((entry) => entry.path === `src/main/resources/${path}`);
      return file ? file.data : null;
    },
    [project],
  );

  const value = useMemo<SessionContextValue>(
    () => ({ session, start, cancel, clear, project, resourceBytes }),
    [session, start, cancel, clear, project, resourceBytes],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside SessionProvider");
  return context;
}
