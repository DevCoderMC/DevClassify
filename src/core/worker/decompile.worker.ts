/// <reference lib="webworker" />

import { entryKind, readArchive } from "../archive/zip";
import { parseClassFile } from "../classfile/parser";
import { decompileClass, engineById, type DecompiledClass } from "../decompiler/engine";
import { analyzeClasses } from "../deobfuscation";
import { reconstructProject } from "../project/reconstruct";
import type {
  ArchiveEntryInfo,
  ArchiveSummary,
  ParseFailure,
  ProcessRequest,
  ProcessResult,
  ProgressPhase,
  WorkerResponse,
} from "./protocol";

const scope = self as unknown as DedicatedWorkerGlobalScope;

function send(message: WorkerResponse): void {
  scope.postMessage(message);
}

function reportProgress(
  requestId: string,
  phase: ProgressPhase,
  message: string,
  current: number,
  total: number,
): void {
  send({ type: "progress", requestId, phase, message, current, total });
}

function handleProcess(request: ProcessRequest): void {
  const started = performance.now();
  const { requestId, fileName, engine } = request;
  try {
    reportProgress(requestId, "reading", "Reading archive metadata", 0, 1);
    const bytes = new Uint8Array(request.buffer);
    const archive = readArchive(fileName, bytes);

    const entries: ArchiveEntryInfo[] = archive.entries.map((entry) => ({
      path: entry.path,
      kind: entryKind(entry.path),
      size: entry.uncompressedSize,
    }));

    const summary: ArchiveSummary = {
      kind: archive.kind,
      fileName,
      warnings: archive.warnings,
      manifest: archive.manifest
        ? {
            mainClass: archive.manifest.mainClass,
            implementationTitle: archive.manifest.implementationTitle,
            implementationVersion: archive.manifest.implementationVersion,
            attributes: archive.manifest.attributes,
          }
        : null,
      stats: archive.stats,
      entries,
    };

    const classEntries = archive.classEntries;
    reportProgress(requestId, "parsing", `Parsing ${classEntries.length} class files`, 0, classEntries.length);
    const parsed = [];
    const parseFailures: ParseFailure[] = [];
    for (let index = 0; index < classEntries.length; index++) {
      const entry = classEntries[index];
      try {
        parsed.push(parseClassFile(entry.data));
      } catch (error) {
        parseFailures.push({
          path: entry.path,
          message: error instanceof Error ? error.message : String(error),
        });
      }
      if (index % 25 === 0 || index === classEntries.length - 1) {
        reportProgress(
          requestId,
          "parsing",
          `Parsed ${index + 1} of ${classEntries.length} class files`,
          index + 1,
          classEntries.length,
        );
      }
    }

    const knownClasses = new Set(parsed.map((file) => file.thisClass));
    const classes: DecompiledClass[] = [];
    for (let index = 0; index < parsed.length; index++) {
      classes.push(decompileClass(parsed[index], engine, knownClasses));
      if (index % 10 === 0 || index === parsed.length - 1) {
        reportProgress(
          requestId,
          "decompiling",
          `Decompiled ${index + 1} of ${parsed.length} classes`,
          index + 1,
          parsed.length,
        );
      }
    }
    classes.sort((a, b) => a.className.localeCompare(b.className));

    reportProgress(requestId, "analyzing", "Running deobfuscation analysis", 0, 1);
    const report = analyzeClasses(parsed);
    const project = reconstructProject({
      archiveName: fileName,
      archive,
      classes,
      report,
      engineName: engineById(engine).name,
    });
    reportProgress(requestId, "done", "Processing finished", 1, 1);

    const result: ProcessResult = {
      archive: summary,
      classes,
      parseFailures,
      report,
      project,
      processingMs: Math.round(performance.now() - started),
    };
    send({ type: "result", requestId, result });
  } catch (error) {
    send({
      type: "error",
      requestId,
      message: error instanceof Error ? error.message : String(error),
      recoverable: false,
    });
  }
}

scope.onmessage = (event: MessageEvent<ProcessRequest>) => {
  const request = event.data;
  if (!request || request.type !== "process") return;
  handleProcess(request);
};
