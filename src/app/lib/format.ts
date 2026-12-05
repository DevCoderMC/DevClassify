export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** exponent;
  const digits = exponent === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[exponent]}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined).format(value);
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" }).format(date);
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`;
}

export function downloadBytes(data: Uint8Array, fileName: string, type = "application/octet-stream"): void {
  const buffer = new ArrayBuffer(data.byteLength);
  new Uint8Array(buffer).set(data);
  const blob = new Blob([buffer], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(text: string, fileName: string, type = "text/plain;charset=utf-8"): void {
  downloadBytes(new TextEncoder().encode(text), fileName, type);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function isProbablyBinary(data: Uint8Array): boolean {
  const sample = data.subarray(0, Math.min(data.length, 512));
  for (const byte of sample) {
    if (byte === 0) return true;
  }
  return false;
}

const TEXT_EXTENSIONS = [
  ".txt",
  ".md",
  ".json",
  ".xml",
  ".yml",
  ".yaml",
  ".properties",
  ".cfg",
  ".conf",
  ".ini",
  ".toml",
  ".html",
  ".htm",
  ".css",
  ".js",
  ".ts",
  ".java",
  ".kt",
  ".gradle",
  ".mf",
  ".csv",
  ".sql",
  ".sh",
  ".bat",
  ".gitignore",
];

export function looksLikeText(path: string, data: Uint8Array): boolean {
  const lower = path.toLowerCase();
  if (lower.endsWith(".class")) return false;
  if (TEXT_EXTENSIONS.some((extension) => lower.endsWith(extension))) return !isProbablyBinary(data);
  return !isProbablyBinary(data);
}

export function classToTreePath(className: string): string {
  return `${className.replace(/\./g, "/")}.java`;
}
