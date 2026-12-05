import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks: {
          monaco: ["monaco-editor"],
          vendor: ["react", "react-dom", "react-router-dom", "lucide-react", "fflate"],
        },
      },
    },
  },
  worker: {
    format: "es",
  },
});
