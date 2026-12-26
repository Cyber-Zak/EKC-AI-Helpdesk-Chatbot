import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { chromium } from "@playwright/test";

const HOST = "127.0.0.1";
const PORT = 3000;
const BASE_URL = `http://${HOST}:${PORT}`;
const OUT_DIR = path.resolve(process.cwd(), "docs/screenshots");

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Wait for startup.
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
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
      // Already exited.
    }
  }
  child.stdout?.destroy();
  child.stderr?.destroy();
}

async function installMockApi(page) {
  const sampleConv = {
    id: "11111111-1111-4111-8111-111111111111",
    title: "B.Tech programmes & Cyber Security intake",
    createdAt: "2026-12-26T09:00:00.000Z",
    updatedAt: "2026-12-26T09:00:00.000Z",
  };

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();

    if (url.pathname === "/api/conversations" && method === "GET") {
      await route.fulfill({
        status: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversations: [sampleConv] }),
      });
      return;
    }

    if (url.pathname === "/api/chat" && method === "POST") {
      const sources = [
        {
          slug: "seat-structure-and-intake",
          title: "Seat Structure and Approved Intake",
          heading: "2026 KEAM Prospectus Intake (B.Tech)",
          sourceDate: "2026-12-26",
        },
        {
          slug: "courses-and-departments",
          title: "Courses and Departments",
          heading: "B.Tech Programmes",
          sourceDate: "2026-12-26",
        },
      ];
      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-EKC-Refusal": "false",
          "X-EKC-Conversation-Id": sampleConv.id,
          "X-EKC-Conversation-Title": encodeURIComponent(sampleConv.title),
          "X-EKC-User-Message-Id": "22222222-2222-4222-8222-222222222222",
          "X-EKC-Message-Id": "33333333-3333-4333-8333-333333333333",
          "X-EKC-Sources": encodeURIComponent(JSON.stringify(sources)),
        },
        body:
          "The 2026 KEAM prospectus lists 360 total B.Tech seats across 8 programmes:\n" +
          "• Civil, CSE, ECE, and CSE (Cyber Security): 60 seats each\n" +
          "• Mechanical, Safety & Fire, AI & DS, and CSBS: 30 seats each",
      });
      return;
    }

    await route.continue();
  });
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", HOST, "-p", String(PORT)],
  { stdio: ["ignore", "pipe", "pipe"] }
);

let browser;
try {
  await waitForServer(BASE_URL);
  browser = await chromium.launch();

  // Desktop Light
  const deskCtx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    colorScheme: "light",
  });
  const deskPage = await deskCtx.newPage();
  await installMockApi(deskPage);
  await deskPage.goto(BASE_URL);
  await deskPage.getByLabel(/ask a question about ekctc/i).fill("How many B.Tech seats are listed in KEAM 2026?");
  await deskPage.getByRole("button", { name: /send message/i }).click();
  await deskPage.getByLabel("Sources").waitFor({ state: "visible" });
  await deskPage.screenshot({ path: path.join(OUT_DIR, "desktop-light.png") });

  // Desktop Dark
  await deskPage.getByRole("button", { name: /switch to dark mode/i }).click();
  await deskPage.waitForTimeout(150);
  await deskPage.screenshot({ path: path.join(OUT_DIR, "desktop-dark.png") });
  await deskCtx.close();

  // Mobile Empty Home
  const mobCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
  });
  const mobPage = await mobCtx.newPage();
  await installMockApi(mobPage);
  await mobPage.goto(BASE_URL);
  await mobPage.getByRole("heading", { name: /ekc ai helpdesk/i }).waitFor({ state: "visible" });
  await mobPage.screenshot({ path: path.join(OUT_DIR, "mobile-home.png") });
  await mobCtx.close();

  console.log("Captured 3 screenshots to docs/screenshots/");
} finally {
  if (browser) await browser.close();
  stopProcessTree(server);
}
process.exit(0);
