import type { EngineId } from "../../core/decompiler/engine";
import type { ProcessResult, ProgressPhase, WorkerResponse } from "../../core/worker/protocol";

export interface ProcessProgress {
  phase: ProgressPhase;
  message: string;
  current: number;
  total: number;
}

export class ProcessCancelledError extends Error {
  constructor() {
    super("Processing was cancelled");
    this.name = "ProcessCancelledError";
  }
}

export interface ProcessHandle {
  promise: Promise<ProcessResult>;
  cancel: () => void;
}

export function processArchive(
  file: File,
  engine: EngineId,
  onProgress: (progress: ProcessProgress) => void,
): ProcessHandle {
  const requestId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const worker = new Worker(new URL("../../core/worker/decompile.worker.ts", import.meta.url), {
    type: "module",
    name: "jardecompiler-worker",
  });

  let settled = false;
  let rejectPromise: ((reason: unknown) => void) | null = null;

  const settle = (): void => {
    settled = true;
    worker.terminate();
  };

  const promise = new Promise<ProcessResult>((resolve, reject) => {
    rejectPromise = reject;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (settled) return;
      const message = event.data;
      if (!message || message.requestId !== requestId) return;
      if (message.type === "progress") {
        onProgress({
          phase: message.phase,
          message: message.message,
          current: message.current,
          total: message.total,
        });
        return;
      }
      if (message.type === "result") {
        settle();
        resolve(message.result);
        return;
      }
      if (message.type === "error") {
        settle();
        reject(new Error(message.message));
      }
    };

    worker.onerror = (event) => {
      if (settled) return;
      settle();
      reject(new Error(event.message || "The decompiler worker stopped unexpectedly."));
    };

    file
      .arrayBuffer()
      .then((buffer) => {
        if (settled) return;
        worker.postMessage(
          { type: "process", requestId, fileName: file.name, buffer, engine },
          [buffer],
        );
      })
      .catch((error: unknown) => {
        if (settled) return;
        settle();
        reject(error instanceof Error ? error : new Error(String(error)));
      });
  });

  return {
    promise,
    cancel: () => {
      if (settled) return;
      settle();
      rejectPromise?.(new ProcessCancelledError());
    },
  };
}
