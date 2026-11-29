import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Work around WHATWG URL stripping literal '\n' from '/@fs/...' paths when workspace folder name contains a newline
function workspaceNewlinePathPlugin(): Plugin {
  const cwd = process.cwd();
  const hasNewlineParent = cwd.includes("\n");
  return {
    name: "workspace-newline-path-fix",
    configureServer(server) {
      if (!hasNewlineParent) return;
      const rootDir = path.resolve(cwd, "../..");
      const rawName = path.basename(rootDir); // "Urban Air\nQuality Assistant"
      const strippedEncoded = encodeURIComponent(rawName.replace(/\n/g, ""));
      const encodedWithNewline = encodeURIComponent(rawName);
      const strippedPlain = rawName.replace(/\n/g, "");
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          if (req.url.includes(strippedEncoded)) {
            req.url = req.url.replaceAll(strippedEncoded, encodedWithNewline);
          } else if (req.url.includes(strippedPlain)) {
            req.url = req.url.replaceAll(strippedPlain, encodedWithNewline);
          }
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [workspaceNewlinePathPlugin(), react(), tailwindcss()],
  build: {
    sourcemap: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/recharts") || id.includes("node_modules/d3-")) {
            return "charts";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "icons";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
});
