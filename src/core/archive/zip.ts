import { unzipSync } from "fflate";

export interface ArchiveLimits {
  maxArchiveBytes: number;
  maxEntries: number;
  maxTotalUncompressed: number;
  maxEntryBytes: number;
  maxCompressionRatio: number;
}

export const DEFAULT_ARCHIVE_LIMITS: ArchiveLimits = {
  maxArchiveBytes: 96 * 1024 * 1024,
  maxEntries: 6000,
  maxTotalUncompressed: 320 * 1024 * 1024,
  maxEntryBytes: 64 * 1024 * 1024,
  maxCompressionRatio: 400,
};

export class ArchiveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArchiveError";
  }
}

export interface ArchiveEntry {
  path: string;
  data: Uint8Array;
  uncompressedSize: number;
}

export interface ManifestInfo {
  mainClass?: string;
  implementationTitle?: string;
  implementationVersion?: string;
  attributes: Record<string, string>;
}

export interface ArchiveResult {
  kind: "jar" | "zip" | "class";
  entries: ArchiveEntry[];
  classEntries: ArchiveEntry[];
  resourceEntries: ArchiveEntry[];
  manifest?: ManifestInfo;
  warnings: string[];
  stats: {
    inputBytes: number;
    entryCount: number;
    classCount: number;
    resourceCount: number;
    totalUncompressed: number;
    largestEntry: number;
  };
}

interface CentralEntry {
  name: string;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  flags: number;
  method: number;
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;

function readU16(bytes: Uint8Array, offset: number): number {
  if (offset + 2 > bytes.length) throw new ArchiveError("ZIP structure is truncated");
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) throw new ArchiveError("ZIP structure is truncated");
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

function readU32Unsafe(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > bytes.length) return 0;
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

function decodeName(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return Array.from(bytes)
      .map((byte) => String.fromCharCode(byte))
      .join("");
  }
}

export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05);
}

export function isClassFile(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xca && bytes[1] === 0xfe && bytes[2] === 0xba && bytes[3] === 0xbe;
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let offset = bytes.length - 22; offset >= minOffset; offset--) {
    if (readU32Unsafe(bytes, offset) === EOCD_SIGNATURE) return offset;
  }
  throw new ArchiveError("No ZIP central directory found. ZIP64 and split archives are not supported.");
}

function readCentralDirectory(bytes: Uint8Array): CentralEntry[] {
  const eocd = findEndOfCentralDirectory(bytes);
  const totalEntries = readU16(bytes, eocd + 10);
  const centralSize = readU32(bytes, eocd + 12);
  const centralOffset = readU32(bytes, eocd + 16);
  if (totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    throw new ArchiveError("ZIP64 archives are not supported by this build");
  }
  if (centralOffset + centralSize > bytes.length) {
    throw new ArchiveError("ZIP central directory points outside the file");
  }
  const entries: CentralEntry[] = [];
  let cursor = centralOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > bytes.length || readU32(bytes, cursor) !== CENTRAL_SIGNATURE) {
      throw new ArchiveError("ZIP central directory entry is malformed");
    }
    const flags = readU16(bytes, cursor + 8);
    const method = readU16(bytes, cursor + 10);
    const compressedSize = readU32(bytes, cursor + 20);
    const uncompressedSize = readU32(bytes, cursor + 24);
    const nameLength = readU16(bytes, cursor + 28);
    const extraLength = readU16(bytes, cursor + 30);
    const commentLength = readU16(bytes, cursor + 32);
    const localHeaderOffset = readU32(bytes, cursor + 42);
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localHeaderOffset === 0xffffffff) {
      throw new ArchiveError("ZIP64 entries are not supported by this build");
    }
    if (cursor + 46 + nameLength > bytes.length) throw new ArchiveError("ZIP entry name is truncated");
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    const name = decodeName(nameBytes).replace(/\\/g, "/");
    entries.push({ name, compressedSize, uncompressedSize, localHeaderOffset, flags, method });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

export function normalizeEntryPath(path: string): string {
  const parts = path.split("/").filter((part) => part.length > 0 && part !== ".");
  const safe: string[] = [];
  for (const part of parts) {
    if (part === "..") {
      safe.pop();
      continue;
    }
    safe.push(part);
  }
  return safe.join("/");
}

function validateCentralEntries(entries: CentralEntry[], archiveBytes: number, limits: ArchiveLimits): void {
  if (entries.length > limits.maxEntries) {
    throw new ArchiveError(`Archive contains ${entries.length} entries, the limit is ${limits.maxEntries}`);
  }
  let total = 0;
  for (const entry of entries) {
    if (entry.uncompressedSize > limits.maxEntryBytes) {
      throw new ArchiveError(
        `Entry "${entry.name}" declares ${Math.round(entry.uncompressedSize / 1024 / 1024)} MB, the per-entry limit is ${Math.round(limits.maxEntryBytes / 1024 / 1024)} MB`,
      );
    }
    total += entry.uncompressedSize;
    if (total > limits.maxTotalUncompressed) {
      throw new ArchiveError(
        `Archive expands to more than ${Math.round(limits.maxTotalUncompressed / 1024 / 1024)} MB, which exceeds the memory safeguard`,
      );
    }
    if (entry.compressedSize > 0) {
      const ratio = entry.uncompressedSize / entry.compressedSize;
      if (ratio > limits.maxCompressionRatio) {
        throw new ArchiveError(
          `Entry "${entry.name}" has a compression ratio of ${Math.round(ratio)}:1; the limit is ${limits.maxCompressionRatio}:1 (possible ZIP bomb)`,
        );
      }
    }
    if (entry.flags & 0x1) {
      throw new ArchiveError(`Entry "${entry.name}" is encrypted, which is not supported`);
    }
    if (entry.localHeaderOffset + 30 > archiveBytes) {
      throw new ArchiveError(`Entry "${entry.name}" has an invalid local header offset`);
    }
  }
}

function parseManifest(data: Uint8Array): ManifestInfo {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(data);
  const attributes: Record<string, string> = {};
  let current = "";
  for (const rawLine of text.split(/\r?\n/)) {
    if (rawLine.startsWith(" ")) {
      if (current) attributes[current] = `${attributes[current] ?? ""}${rawLine.slice(1)}`;
      continue;
    }
    const colon = rawLine.indexOf(":");
    if (colon < 0) continue;
    const key = rawLine.slice(0, colon).trim();
    const value = rawLine.slice(colon + 1).trim();
    current = key;
    attributes[key] = value;
  }
  return {
    mainClass: attributes["Main-Class"],
    implementationTitle: attributes["Implementation-Title"],
    implementationVersion: attributes["Implementation-Version"],
    attributes,
  };
}

function splitEntries(entries: ArchiveEntry[]): { classEntries: ArchiveEntry[]; resourceEntries: ArchiveEntry[] } {
  const classEntries: ArchiveEntry[] = [];
  const resourceEntries: ArchiveEntry[] = [];
  for (const entry of entries) {
    if (entry.path.endsWith(".class")) classEntries.push(entry);
    else resourceEntries.push(entry);
  }
  return { classEntries, resourceEntries };
}

export function readArchive(
  fileName: string,
  bytes: Uint8Array,
  limits: ArchiveLimits = DEFAULT_ARCHIVE_LIMITS,
): ArchiveResult {
  if (bytes.length === 0) throw new ArchiveError("The selected file is empty");
  if (bytes.length > limits.maxArchiveBytes) {
    throw new ArchiveError(
      `The archive is ${Math.round(bytes.length / 1024 / 1024)} MB, the limit is ${Math.round(limits.maxArchiveBytes / 1024 / 1024)} MB`,
    );
  }

  if (!isZip(bytes)) {
    if (!isClassFile(bytes)) {
      throw new ArchiveError("The file is neither a ZIP/JAR archive nor a Java class file");
    }
    const entry: ArchiveEntry = {
      path: fileName || "Single.class",
      data: bytes,
      uncompressedSize: bytes.length,
    };
    return {
      kind: "class",
      entries: [entry],
      classEntries: [entry],
      resourceEntries: [],
      warnings: [],
      stats: {
        inputBytes: bytes.length,
        entryCount: 1,
        classCount: 1,
        resourceCount: 0,
        totalUncompressed: bytes.length,
        largestEntry: bytes.length,
      },
    };
  }

  const central = readCentralDirectory(bytes);
  validateCentralEntries(central, bytes.length, limits);

  let raw: Record<string, Uint8Array>;
  try {
    raw = unzipSync(bytes);
  } catch (error) {
    throw new ArchiveError(`ZIP extraction failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  const warnings: string[] = [];
  const seen = new Map<string, Uint8Array>();
  const entries: ArchiveEntry[] = [];
  let total = 0;
  let largest = 0;

  for (const [rawName, data] of Object.entries(raw)) {
    if (rawName.endsWith("/") || rawName.endsWith("\\")) continue;
    const path = normalizeEntryPath(rawName);
    if (!path) continue;
    if (path.endsWith("/")) continue;
    if (seen.has(path)) {
      warnings.push(`Duplicate entry "${path}" was ignored`);
      continue;
    }
    if (seen.size >= limits.maxEntries) {
      throw new ArchiveError(`Archive contains more than ${limits.maxEntries} usable entries`);
    }
    if (data.length > limits.maxEntryBytes) {
      throw new ArchiveError(
        `Entry "${path}" expanded to ${Math.round(data.length / 1024 / 1024)} MB, the per-entry limit is ${Math.round(limits.maxEntryBytes / 1024 / 1024)} MB`,
      );
    }
    total += data.length;
    if (total > limits.maxTotalUncompressed) {
      throw new ArchiveError(
        `Archive expanded beyond ${Math.round(limits.maxTotalUncompressed / 1024 / 1024)} MB during extraction`,
      );
    }
    largest = Math.max(largest, data.length);
    seen.set(path, data);
    entries.push({ path, data, uncompressedSize: data.length });
  }

  if (entries.length === 0) throw new ArchiveError("The archive does not contain any files");

  const manifestEntry = entries.find((entry) => entry.path === "META-INF/MANIFEST.MF");
  const manifest = manifestEntry ? parseManifest(manifestEntry.data) : undefined;
  const { classEntries, resourceEntries } = splitEntries(entries);
  if (classEntries.length === 0) {
    warnings.push("The archive does not contain any .class files");
  }

  const extension = fileName.toLowerCase().endsWith(".jar") ? "jar" : "zip";
  return {
    kind: extension,
    entries,
    classEntries,
    resourceEntries,
    manifest,
    warnings,
    stats: {
      inputBytes: bytes.length,
      entryCount: entries.length,
      classCount: classEntries.length,
      resourceCount: resourceEntries.length,
      totalUncompressed: total,
      largestEntry: largest,
    },
  };
}

export function entryKind(path: string): "class" | "manifest" | "resource" | "meta" {
  if (path.endsWith(".class")) return "class";
  if (path === "META-INF/MANIFEST.MF") return "manifest";
  if (path.startsWith("META-INF/")) return "meta";
  return "resource";
}
