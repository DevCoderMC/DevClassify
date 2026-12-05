import type { ArchiveError } from "../archive/zip";
import type { ProjectBundle } from "../project/reconstruct";
import type { DecompiledClass, EngineId } from "../decompiler/engine";
import type { DeobfuscationReport } from "../deobfuscation";

export type ProgressPhase = "reading" | "parsing" | "decompiling" | "analyzing" | "done";

export interface ProcessRequest {
  type: "process";
  requestId: string;
  fileName: string;
  buffer: ArrayBuffer;
  engine: EngineId;
}

export interface ArchiveEntryInfo {
  path: string;
  kind: "class" | "manifest" | "resource" | "meta";
  size: number;
}

export interface ArchiveSummary {
  kind: "jar" | "zip" | "class";
  fileName: string;
  warnings: string[];
  manifest: {
    mainClass?: string;
    implementationTitle?: string;
    implementationVersion?: string;
    attributes: Record<string, string>;
  } | null;
  stats: {
    inputBytes: number;
    entryCount: number;
    classCount: number;
    resourceCount: number;
    totalUncompressed: number;
    largestEntry: number;
  };
  entries: ArchiveEntryInfo[];
}

export interface ParseFailure {
  path: string;
  message: string;
}

export interface ProcessResult {
  archive: ArchiveSummary;
  classes: DecompiledClass[];
  parseFailures: ParseFailure[];
  report: DeobfuscationReport;
  project: ProjectBundle;
  processingMs: number;
}

export type WorkerRequest = ProcessRequest;

export type WorkerResponse =
  | {
      type: "progress";
      requestId: string;
      phase: ProgressPhase;
      message: string;
      current: number;
      total: number;
    }
  | { type: "result"; requestId: string; result: ProcessResult }
  | { type: "error"; requestId: string; message: string; recoverable: boolean };

export function isArchiveError(error: unknown): error is ArchiveError {
  return error instanceof Error && error.name === "ArchiveError";
}
