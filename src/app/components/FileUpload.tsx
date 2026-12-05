import { useRef, useState, type DragEvent } from "react";
import { FileArchive, ShieldCheck, UploadCloud } from "lucide-react";
import { DEFAULT_ARCHIVE_LIMITS } from "../../core/archive/zip";
import { formatBytes } from "../lib/format";
import { useT } from "../state/settings";

interface FileUploadProps {
  onFile: (file: File) => void;
  disabled?: boolean;
  compact?: boolean;
}

const ACCEPTED = [".jar", ".zip", ".class"];

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export function FileUpload({ onFile, disabled = false, compact = false }: FileUploadProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = (file: File): boolean => {
    if (!ACCEPTED.includes(extensionOf(file.name))) {
      setError(t("upload.error.type"));
      return false;
    }
    if (file.size > DEFAULT_ARCHIVE_LIMITS.maxArchiveBytes) {
      setError(t("upload.error.size", { size: formatBytes(DEFAULT_ARCHIVE_LIMITS.maxArchiveBytes) }));
      return false;
    }
    if (file.size === 0) {
      setError(t("upload.error.generic"));
      return false;
    }
    setError(null);
    return true;
  };

  const handleFile = (file: File | undefined | null): void => {
    if (!file) return;
    if (!validate(file)) return;
    onFile(file);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    handleFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div className="w-full">
      <div
        role="button"
        tabIndex={0}
        aria-disabled={disabled}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === " ") && !disabled) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={[
          "group relative flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-colors",
          compact ? "gap-2 px-4 py-6" : "gap-3 px-6 py-12",
          dragging ? "border-[color:var(--accent)] bg-panel-2" : "border-line bg-panel hover:border-[color:var(--accent)]/60",
          disabled ? "pointer-events-none opacity-60" : "",
        ].join(" ")}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-panel-2 text-[color:var(--accent)]">
          <UploadCloud size={24} />
        </span>
        <span className={compact ? "text-sm font-semibold text-body" : "text-lg font-semibold text-body"}>
          {dragging ? t("upload.drop") : t("upload.title")}
        </span>
        <span className="text-sm text-muted">{t("upload.hint")}</span>
        <span className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <span className="chip">
            <FileArchive size={12} />
            {t("upload.accept")}
          </span>
          <span className="chip">
            <ShieldCheck size={12} />
            {t("upload.max", { size: formatBytes(DEFAULT_ARCHIVE_LIMITS.maxArchiveBytes) })}
          </span>
        </span>
        <input
          ref={inputRef}
          type="file"
          accept=".jar,.zip,.class,application/java-archive,application/zip"
          className="hidden"
          onChange={(event) => {
            handleFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
      {error && (
        <p className="mt-2 rounded-lg border border-rose-400/40 bg-rose-400/10 px-3 py-2 text-sm text-rose-400" role="alert">
          {error}
        </p>
      )}
      <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted">
        <ShieldCheck size={13} />
        {t("upload.privacy")}
      </p>
    </div>
  );
}
