import { spawn, spawnSync } from "node:child_process";

// Perform an initial production bundle (~500ms) so preview serves complete CSS/fonts immediately,
// avoiding Vite dev's /@fs/ URL newline-stripping when the workspace folder name contains '\n'.
const initBuild = spawnSync("npx", ["vite", "build"], { stdio: "inherit" });
if (initBuild.status !== 0) {
  process.exit(initBuild.status ?? 1);
}

const watcher = spawn("npx", ["vite", "build", "--watch"], { stdio: "inherit" });
const preview = spawn("npx", ["vite", "preview", "--port", "5173"], {
  stdio: "inherit",
});

function shutdown() {
  watcher.kill();
  preview.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
preview.on("exit", (code) => {
  watcher.kill();
  process.exit(code ?? 0);
});
