import type { ClassFile } from "../classfile/classfile";
import { emitClass } from "./emitter";

export type EngineId = "builtin" | "cfr" | "vineflower";

export interface EngineDescriptor {
  id: EngineId;
  name: string;
  description: string;
  available: boolean;
  reason?: string;
}

/**
 * Only the built-in engine runs in this build. The CFR and Vineflower adapters
 * are kept as explicit placeholders so the UI never pretends a JVM-only tool
 * produced output it did not produce.
 */
export const ENGINES: EngineDescriptor[] = [
  {
    id: "builtin",
    name: "Built-in engine",
    description:
      "Class-file parser, bytecode dataflow and source reconstruction implemented in TypeScript. Runs in a Web Worker.",
    available: true,
  },
  {
    id: "cfr",
    name: "CFR adapter",
    description: "Adapter for the CFR Java decompiler.",
    available: false,
    reason:
      "CFR ships as a JVM application and needs a JVM and filesystem access, neither of which exists in this static browser build.",
  },
  {
    id: "vineflower",
    name: "Vineflower adapter",
    description: "Adapter for the Vineflower Java decompiler.",
    available: false,
    reason:
      "Vineflower is a JVM tool distributed as a jar. Running it here would require a JVM runtime and local process access, so the adapter reports unavailability instead of fabricating output.",
  },
];

export function engineById(id: EngineId): EngineDescriptor {
  return ENGINES.find((engine) => engine.id === id) ?? ENGINES[0];
}

export interface DecompiledClass {
  internalName: string;
  className: string;
  simpleName: string;
  packageName: string;
  sourceFileName: string;
  source: string;
  status: "ok" | "partial" | "failed" | "unavailable";
  warnings: string[];
  engine: EngineId;
  methodsDecompiled: number;
  methodsFailed: number;
  bytecodeFallbacks: number;
  javaVersion: number;
}

function sourceFileName(internalName: string): string {
  const slash = internalName.lastIndexOf("/");
  const simple = slash >= 0 ? internalName.slice(slash + 1) : internalName;
  return `${simple}.java`;
}

export function decompileClass(
  file: ClassFile,
  engineId: EngineId,
  knownClasses: Set<string>,
): DecompiledClass {
  const slash = file.thisClass.lastIndexOf("/");
  const simpleName = slash >= 0 ? file.thisClass.slice(slash + 1) : file.thisClass;
  const packageName = slash >= 0 ? file.thisClass.slice(0, slash).replace(/\//g, ".") : "";
  const base = {
    internalName: file.thisClass,
    className: file.thisClass.replace(/\//g, "."),
    simpleName,
    packageName,
    sourceFileName: sourceFileName(file.thisClass),
    engine: engineId,
    javaVersion: file.javaVersion,
  };

  if (engineId !== "builtin") {
    const engine = engineById(engineId);
    return {
      ...base,
      source: "",
      status: "unavailable",
      warnings: [engine.reason ?? `${engine.name} is not available in this build`],
      methodsDecompiled: 0,
      methodsFailed: 0,
      bytecodeFallbacks: 0,
    };
  }

  const result = emitClass(file, { knownClasses, className: file.thisClass });
  return {
    ...base,
    source: result.source,
    status: result.status,
    warnings: result.warnings,
    methodsDecompiled: result.methodsDecompiled,
    methodsFailed: result.methodsFailed,
    bytecodeFallbacks: result.bytecodeFallbacks,
  };
}
