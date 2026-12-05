import type { ClassFile, MethodInfo } from "../classfile/classfile";
import { hasFlag, ACC_ABSTRACT, ACC_NATIVE, ACC_SYNTHETIC, ACC_BRIDGE } from "../classfile/classfile";

export type FindingSeverity = "info" | "low" | "medium" | "high";

export interface DeobfuscationFinding {
  id: string;
  title: string;
  severity: FindingSeverity;
  description: string;
  evidence: string[];
  confidence: number;
}

export interface RenameSuggestion {
  kind: "class" | "method" | "field";
  owner: string;
  from: string;
  to: string;
  confidence: number;
  reason: string;
  reversible: true;
}

export interface DeobfuscationStats {
  classCount: number;
  methodCount: number;
  fieldCount: number;
  syntheticMembers: number;
  bridgeMethods: number;
  abstractMethods: number;
  nativeMethods: number;
  shortClassNames: number;
  shortMemberNames: number;
  stringConstantCount: number;
  suspiciousStringCount: number;
  javaVersions: number[];
  packages: string[];
}

export interface DeobfuscationReport {
  findings: DeobfuscationFinding[];
  renames: RenameSuggestion[];
  stats: DeobfuscationStats;
  score: number;
  grade: "clean" | "lightly obfuscated" | "obfuscated" | "heavily obfuscated";
}

const SHORT_NAME = /^[a-zA-Z_$]{1,2}[0-9]*$/;
const BASE64_LIKE = /^[A-Za-z0-9+/]{24,}={0,2}$/;
const HEX_LIKE = /^(?:[0-9a-fA-F]{2}){12,}$/;
const URL_LIKE = /\b(?:https?|ftp):\/\/[^\s]+/i;

const REFLECTION = [
  "java/lang/Class.forName",
  "java/lang/ClassLoader",
  "java/lang/reflect/",
  "java/lang/invoke/MethodHandles",
  "java/lang/invoke/MethodHandle.invoke",
  "sun/misc/Unsafe",
];
const PROCESS = ["java/lang/Runtime.exec", "java/lang/ProcessBuilder", "java/lang/ProcessHandle"];
const NETWORK = [
  "java/net/URL",
  "java/net/Socket",
  "java/net/HttpURLConnection",
  "java/net/http/HttpClient",
  "javax/net/",
];
const NATIVE_LOAD = ["java/lang/System.load", "java/lang/System.loadLibrary", "java/lang/Runtime.load"];

function simpleName(internal: string): string {
  const slash = internal.lastIndexOf("/");
  const value = slash >= 0 ? internal.slice(slash + 1) : internal;
  return value;
}

function packageOf(internal: string): string {
  const slash = internal.lastIndexOf("/");
  return slash >= 0 ? internal.slice(0, slash).replace(/\//g, ".") : "";
}

function planRename(name: string, kind: "class" | "method" | "field", index: number, evidence: string): RenameSuggestion | null {
  if (!SHORT_NAME.test(name)) return null;
  if (name === "this" || name === "super") return null;
  const prefix = kind === "class" ? "Class" : kind === "method" ? "method" : "field";
  return {
    kind,
    owner: evidence,
    from: name,
    to: `${prefix}${index + 1}`,
    confidence: name.length <= 1 ? 0.9 : 0.7,
    reason: `Single-letter or two-letter ${kind} name is a common obfuscation pattern`,
    reversible: true,
  };
}

function collectConstantStrings(file: ClassFile): string[] {
  const strings: string[] = [];
  const entries = file.constantPool.entries;
  for (let index = 1; index < entries.length; index++) {
    const entry = entries[index];
    if (!entry || entry.tag !== 8) continue;
    try {
      strings.push(file.constantPool.stringValue(index));
    } catch {
      // skip malformed entries
    }
  }
  return strings;
}

function collectMemberReferences(file: ClassFile): string[] {
  const references: string[] = [];
  const entries = file.constantPool.entries;
  for (let index = 1; index < entries.length; index++) {
    const entry = entries[index];
    if (!entry || (entry.tag !== 9 && entry.tag !== 10 && entry.tag !== 11)) continue;
    try {
      const member = file.constantPool.member(index);
      references.push(`${member.className}.${member.name}`);
    } catch {
      // skip malformed entries
    }
  }
  return references;
}

function isSuspiciousString(value: string): boolean {
  if (value.length < 12) return false;
  if (URL_LIKE.test(value)) return true;
  if (BASE64_LIKE.test(value)) return true;
  if (HEX_LIKE.test(value)) return true;
  if (value.length > 48 && !value.includes(" ")) return true;
  return false;
}

function countSynthetic(file: ClassFile): { synthetic: number; bridge: number; abstract: number; native: number } {
  let synthetic = 0;
  let bridge = 0;
  let abstract = 0;
  let native = 0;
  for (const method of file.methods) {
    if (hasFlag(method.accessFlags, ACC_SYNTHETIC)) synthetic++;
    if (hasFlag(method.accessFlags, ACC_BRIDGE)) bridge++;
    if (hasFlag(method.accessFlags, ACC_ABSTRACT)) abstract++;
    if (hasFlag(method.accessFlags, ACC_NATIVE)) native++;
  }
  for (const field of file.fields) {
    if (hasFlag(field.accessFlags, ACC_SYNTHETIC)) synthetic++;
  }
  return { synthetic, bridge, abstract, native };
}

function shortMemberNames(file: ClassFile): number {
  let count = 0;
  for (const method of file.methods) {
    if (method.name.startsWith("<")) continue;
    if (SHORT_NAME.test(method.name)) count++;
  }
  for (const field of file.fields) {
    if (SHORT_NAME.test(field.name)) count++;
  }
  return count;
}

function mainClassMethods(file: ClassFile): MethodInfo[] {
  return file.methods.filter(
    (method) => method.name === "main" && method.descriptor.startsWith("([Ljava/lang/String;)V"),
  );
}

function buildFindings(
  classes: ClassFile[],
  stats: DeobfuscationStats,
  references: string[],
  strings: string[],
  perClass: Array<{ file: ClassFile; synthetic: ReturnType<typeof countSynthetic>; shortMembers: number }>,
): DeobfuscationFinding[] {
  const findings: DeobfuscationFinding[] = [];
  const add = (finding: DeobfuscationFinding): void => {
    findings.push(finding);
  };

  const totalNames = stats.methodCount + stats.fieldCount + stats.classCount;
  const shortRatio = totalNames > 0 ? (stats.shortClassNames + stats.shortMemberNames) / totalNames : 0;
  const shortClassRatio = stats.classCount > 0 ? stats.shortClassNames / stats.classCount : 0;
  if (shortRatio > 0.2 || shortClassRatio > 0.15) {
    add({
      id: "naming.short",
      title: "Short identifier names indicate renaming",
      severity:
        shortRatio > 0.5 || shortClassRatio > 0.4 ? "high" : shortRatio > 0.2 || shortClassRatio > 0.15 ? "medium" : "low",
      description:
        "A noticeable share of classes, methods and fields use one or two character names. This is the most common sign of a bytecode obfuscator such as ProGuard, Allatori or Zelix.",
      evidence: [
        `${stats.shortClassNames} of ${stats.classCount} class names are short`,
        `${stats.shortMemberNames} of ${stats.methodCount + stats.fieldCount} member names are short`,
      ],
      confidence: Math.min(0.95, 0.5 + Math.max(shortRatio, shortClassRatio) / 2),
    });
  }

  if (stats.syntheticMembers > 0) {
    add({
      id: "synthetic.members",
      title: "Synthetic members are present",
      severity: "info",
      description:
        "Synthetic fields, accessors and bridge methods were emitted by the Java compiler. They are shown for completeness but often make the source noisier.",
      evidence: [`${stats.syntheticMembers} synthetic members`, `${stats.bridgeMethods} bridge methods`],
      confidence: 1,
    });
  }

  const reflection = references.filter((reference) => REFLECTION.some((needle) => reference.includes(needle)));
  if (reflection.length > 0) {
    add({
      id: "behavior.reflection",
      title: "Reflection and dynamic class loading",
      severity: "medium",
      description:
        "The code references reflection or dynamic class loading. Obfuscators use this for string decryption, hidden dispatch and integrity checks. Inspect the call sites before trusting the code.",
      evidence: [...new Set(reflection)].slice(0, 10),
      confidence: 0.75,
    });
  }

  const process = references.filter((reference) => PROCESS.some((needle) => reference.includes(needle)));
  if (process.length > 0) {
    add({
      id: "behavior.process",
      title: "Process execution APIs",
      severity: "high",
      description:
        "The code can start external processes. This is not always malicious, but it is worth reviewing in an unknown archive. Nothing is executed by this app.",
      evidence: [...new Set(process)].slice(0, 10),
      confidence: 0.9,
    });
  }

  const network = references.filter((reference) => NETWORK.some((needle) => reference.includes(needle)));
  if (network.length > 0) {
    add({
      id: "behavior.network",
      title: "Network access APIs",
      severity: "medium",
      description:
        "The code references network APIs. Combined with dynamic loading or process execution this can indicate a downloader or remote payload loader.",
      evidence: [...new Set(network)].slice(0, 10),
      confidence: 0.7,
    });
  }

  const native = references.filter((reference) => NATIVE_LOAD.some((needle) => reference.includes(needle)));
  if (native.length > 0 || stats.nativeMethods > 0) {
    add({
      id: "behavior.native",
      title: "Native code usage",
      severity: "medium",
      description:
        "The archive declares native methods or loads native libraries. Native code cannot be decompiled and hides behaviour from bytecode analysis.",
      evidence: [
        ...[...new Set(native)].slice(0, 10),
        ...(stats.nativeMethods > 0 ? [`${stats.nativeMethods} native methods declared`] : []),
      ],
      confidence: 0.85,
    });
  }

  const suspicious = strings.filter(isSuspiciousString);
  if (suspicious.length > 0) {
    add({
      id: "strings.suspicious",
      title: "Suspicious string constants",
      severity: suspicious.length > 20 ? "medium" : "low",
      description:
        "Long base64-like, hex-like or URL-like strings can be encrypted payloads, encoded class names or remote endpoints. The strings are listed in the project report, not decoded.",
      evidence: [...new Set(suspicious)].slice(0, 12).map((value) => (value.length > 96 ? `${value.slice(0, 93)}...` : value)),
      confidence: 0.6,
    });
  }

  const versions = stats.javaVersions;
  if (versions.length > 0) {
    add({
      id: "metadata.java",
      title: "Class file versions",
      severity: "info",
      description: "The archive mixes or targets the following Java class file versions.",
      evidence: versions.map((version) => `Java ${version}`),
      confidence: 1,
    });
  }

  const emptyClasses = perClass.filter(
    (entry) =>
      entry.file.methods.length === 0 &&
      entry.file.fields.length === 0 &&
      entry.file.interfaces.length === 0 &&
      entry.file.superClass === "java/lang/Object",
  );
  if (emptyClasses.length > 0) {
    add({
      id: "structure.empty",
      title: "Empty marker classes",
      severity: "info",
      description: "Some classes have no members. They may be markers, generated holders or obfuscator artefacts.",
      evidence: emptyClasses.slice(0, 12).map((entry) => entry.file.thisClass),
      confidence: 0.9,
    });
  }

  const withMain = classes.filter((file) => mainClassMethods(file).length > 0);
  if (withMain.length > 0) {
    add({
      id: "metadata.entrypoints",
      title: "Executable entry points",
      severity: "info",
      description: "Classes with a public static void main(String[]) method are listed as entry points in the project report.",
      evidence: withMain.map((file) => file.thisClass.replace(/\//g, ".")),
      confidence: 1,
    });
  }

  return findings;
}

export function analyzeClasses(classes: ClassFile[]): DeobfuscationReport {
  const packages = new Set<string>();
  const versions = new Set<number>();
  const renames: RenameSuggestion[] = [];
  const allReferences: string[] = [];
  const allStrings: string[] = [];
  const perClass: Array<{ file: ClassFile; synthetic: ReturnType<typeof countSynthetic>; shortMembers: number }> = [];
  let methodCount = 0;
  let fieldCount = 0;
  let syntheticMembers = 0;
  let bridgeMethods = 0;
  let abstractMethods = 0;
  let nativeMethods = 0;
  let shortClassNames = 0;
  let shortMemberNamesTotal = 0;

  classes.forEach((file, classIndex) => {
    const pkg = packageOf(file.thisClass);
    if (pkg) packages.add(pkg);
    versions.add(file.javaVersion);
    methodCount += file.methods.length;
    fieldCount += file.fields.length;
    const synthetic = countSynthetic(file);
    syntheticMembers += synthetic.synthetic;
    bridgeMethods += synthetic.bridge;
    abstractMethods += synthetic.abstract;
    nativeMethods += synthetic.native;
    const shortMembers = shortMemberNames(file);
    shortMemberNamesTotal += shortMembers;
    perClass.push({ file, synthetic, shortMembers });
    allReferences.push(...collectMemberReferences(file));
    allStrings.push(...collectConstantStrings(file));

    const name = simpleName(file.thisClass);
    if (SHORT_NAME.test(name)) {
      shortClassNames++;
      const rename = planRename(name, "class", classIndex, file.thisClass);
      if (rename) renames.push(rename);
    }
    file.methods.forEach((method, methodIndex) => {
      if (method.name.startsWith("<")) return;
      const rename = planRename(method.name, "method", methodIndex, `${file.thisClass}#${method.name}`);
      if (rename) renames.push(rename);
    });
    file.fields.forEach((field, fieldIndex) => {
      const rename = planRename(field.name, "field", fieldIndex, `${file.thisClass}.${field.name}`);
      if (rename) renames.push(rename);
    });
  });

  const stats: DeobfuscationStats = {
    classCount: classes.length,
    methodCount,
    fieldCount,
    syntheticMembers,
    bridgeMethods,
    abstractMethods,
    nativeMethods,
    shortClassNames,
    shortMemberNames: shortMemberNamesTotal,
    stringConstantCount: allStrings.length,
    suspiciousStringCount: allStrings.filter(isSuspiciousString).length,
    javaVersions: [...versions].sort((a, b) => a - b),
    packages: [...packages].sort(),
  };

  const findings = buildFindings(classes, stats, allReferences, allStrings, perClass);
  const weights: Record<FindingSeverity, number> = { info: 0, low: 6, medium: 20, high: 32 };
  let score = 0;
  for (const finding of findings) score += weights[finding.severity] * finding.confidence;
  score = Math.min(100, Math.round(score));
  const grade: DeobfuscationReport["grade"] =
    score >= 65 ? "heavily obfuscated" : score >= 40 ? "obfuscated" : score >= 10 ? "lightly obfuscated" : "clean";

  return { findings, renames, stats, score, grade };
}

export function renameReportToJson(report: DeobfuscationReport): string {
  const date = new Date().toISOString();
  return JSON.stringify(
    {
      generatedAt: date,
      reversible: true,
      note: "This file maps original names to suggested names. Keep it with the original archive to reverse any manual renaming.",
      grade: report.grade,
      score: report.score,
      stats: report.stats,
      renames: report.renames,
      findings: report.findings,
    },
    null,
    2,
  );
}
