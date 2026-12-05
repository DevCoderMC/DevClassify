import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import JsonWorker from "monaco-editor/esm/vs/language/json/json.worker?worker";
import CssWorker from "monaco-editor/esm/vs/language/css/css.worker?worker";
import HtmlWorker from "monaco-editor/esm/vs/language/html/html.worker?worker";
import TsWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";

interface MonacoEnvironmentShape {
  getWorker: (moduleId: string, label: string) => Worker;
}

(self as unknown as { MonacoEnvironment: MonacoEnvironmentShape }).MonacoEnvironment = {
  getWorker(_moduleId: string, label: string) {
    switch (label) {
      case "json":
        return new JsonWorker();
      case "css":
      case "scss":
      case "less":
        return new CssWorker();
      case "html":
      case "handlebars":
      case "razor":
        return new HtmlWorker();
      case "typescript":
      case "javascript":
        return new TsWorker();
      default:
        return new EditorWorker();
    }
  },
};

const sharedRules: monaco.editor.ITokenThemeRule[] = [
  { token: "comment", foreground: "6b7f91", fontStyle: "italic" },
  { token: "keyword", foreground: "7dd3fc" },
  { token: "keyword.control", foreground: "7dd3fc" },
  { token: "string", foreground: "a7f3d0" },
  { token: "number", foreground: "fcd34d" },
  { token: "type", foreground: "5eead4" },
  { token: "type.identifier", foreground: "5eead4" },
  { token: "identifier", foreground: "e2e8f0" },
  { token: "annotation", foreground: "c4b5fd" },
  { token: "delimiter", foreground: "94a3b8" },
  { token: "operator", foreground: "cbd5e1" },
];

monaco.editor.defineTheme("jardecompiler-dark", {
  base: "vs-dark",
  inherit: true,
  rules: sharedRules,
  colors: {
    "editor.background": "#0b0f14",
    "editor.foreground": "#e2e8f0",
    "editorLineNumber.foreground": "#3f5566",
    "editorLineNumber.activeForeground": "#2dd4bf",
    "editorCursor.foreground": "#2dd4bf",
    "editor.selectionBackground": "#164e63",
    "editor.lineHighlightBackground": "#0f1a22",
    "editorIndentGuide.background1": "#16212b",
    "editorIndentGuide.activeBackground1": "#27394a",
    "editorGutter.background": "#0b0f14",
    "editorWidget.background": "#0f151c",
    "editorWidget.border": "#1e2c38",
    "editorSuggestWidget.background": "#0f151c",
    "editorSuggestWidget.border": "#1e2c38",
    "editorHoverWidget.background": "#0f151c",
    "editorHoverWidget.border": "#1e2c38",
    "scrollbarSlider.background": "#27394a88",
    "scrollbarSlider.hoverBackground": "#33475a",
    "minimap.background": "#0b0f14",
  },
});

monaco.editor.defineTheme("jardecompiler-light", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "comment", foreground: "6b7280", fontStyle: "italic" },
    { token: "keyword", foreground: "0e7490" },
    { token: "string", foreground: "047857" },
    { token: "number", foreground: "b45309" },
    { token: "type", foreground: "0f766e" },
    { token: "annotation", foreground: "6d28d9" },
  ],
  colors: {
    "editor.background": "#ffffff",
    "editor.foreground": "#0f1a24",
    "editorLineNumber.foreground": "#9aa8b6",
    "editorLineNumber.activeForeground": "#0d9488",
    "editorCursor.foreground": "#0d9488",
    "editor.selectionBackground": "#cce7e3",
    "editor.lineHighlightBackground": "#f3f7fa",
    "minimap.background": "#ffffff",
  },
});

loader.config({ monaco });

export { monaco };
