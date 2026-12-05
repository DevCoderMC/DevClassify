import Editor from "@monaco-editor/react";
import { Loader2 } from "lucide-react";
import "../lib/monaco";
import { useSettings } from "../state/settings";

interface CodeEditorProps {
  value: string;
  language: string;
  path: string;
}

export function CodeEditor({ value, language, path }: CodeEditorProps) {
  const { settings } = useSettings();
  return (
    <Editor
      height="100%"
      path={path}
      language={language}
      value={value}
      theme={settings.theme === "dark" ? "jardecompiler-dark" : "jardecompiler-light"}
      loading={
        <div className="flex h-full items-center justify-center gap-2 text-sm text-muted">
          <Loader2 size={16} className="animate-spin" />
          <span>Loading editor</span>
        </div>
      }
      options={{
        readOnly: true,
        domReadOnly: true,
        fontSize: settings.fontSize,
        tabSize: settings.tabSize,
        wordWrap: settings.wordWrap ? "on" : "off",
        minimap: { enabled: settings.minimap, renderCharacters: false, maxColumn: 80 },
        lineNumbers: settings.lineNumbers ? "on" : "off",
        automaticLayout: true,
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        renderLineHighlight: "all",
        cursorBlinking: "smooth",
        cursorStyle: "line",
        fontFamily: "'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
        fontLigatures: true,
        padding: { top: 12, bottom: 12 },
        folding: true,
        glyphMargin: false,
        lineDecorationsWidth: 8,
        lineNumbersMinChars: 4,
        overviewRulerBorder: false,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
        contextmenu: false,
        selectOnLineNumbers: true,
        copyWithSyntaxHighlighting: true,
      }}
    />
  );
}
