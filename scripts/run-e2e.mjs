import { spawn, spawnSync } from "node:child_process";
import process from "node:process";

const HOST = "127.0.0.1";
const PORT = 3000;
const BASE_URL = `http://${HOST}:${PORT}`;

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet.
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

function stopProcessTree(child) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    try {
      child.kill("SIGTERM");
    } catch {
      // Ignore if already exited.
    }
  }
  child.stdout?.destroy();
  child.stderr?.destroy();
}

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", HOST, "-p", String(PORT)],
  {
    stdio: ["ignore", "pipe", "pipe"],
  }
);

server.stdout?.on("data", (chunk) => process.stdout.write(`[next] ${chunk}`));
server.stderr?.on("data", (chunk) => process.stderr.write(`[next] ${chunk}`));

let exitCode = 1;
try {
  await waitForServer(BASE_URL);
  const args = [
    "node_modules/@playwright/test/cli.js",
    "test",
    ...process.argv.slice(2),
  ];
  exitCode = await new Promise((resolve) => {
    const pw = spawn(process.execPath, args, {
      stdio: "inherit",
      env: { ...process.env, E2E_EXTERNAL_SERVER: "1" },
    });
    pw.on("close", (code) => resolve(code ?? 1));
    pw.on("error", () => resolve(1));
  });
} finally {
  stopProcessTree(server);
}

process.exit(exitCode);
