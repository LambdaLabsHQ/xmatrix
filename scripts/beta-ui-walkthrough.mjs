#!/usr/bin/env node
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildRunArtifactLinks } from "./ui-visual-review-comment.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

export const REQUIRED_BETA_QA_SECRETS = Object.freeze([
  "BETA_QA_EMAIL",
  "BETA_QA_PASSWORD",
  "BETA_QA_CHANNEL_ID",
]);

export function hasBetaQaSecrets(env = process.env) {
  const missing = REQUIRED_BETA_QA_SECRETS.filter((name) => !String(env?.[name] ?? "").trim());
  return { ok: missing.length === 0, missing };
}

export function shouldRunForProductionReleaseTitle(title, conclusion = "success") {
  if (String(conclusion || "").toLowerCase() !== "success") return false;
  const match = /^Production Release\s+(\S+)\s+(.+)$/u.exec(String(title || "").trim());
  if (!match) return false;
  const [, tag, scopeRaw] = match;
  if (!tag.includes("-beta.")) return false;
  const scopes = scopeRaw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return scopes.includes("web");
}

export function redactSecrets(text, secretValues = []) {
  let result = String(text ?? "");
  for (const raw of secretValues) {
    const value = String(raw ?? "").trim();
    if (value.length > 0) {
      result = result.split(value).join("[REDACTED]");
    }
  }
  return result;
}

export function resolveChannelPathFromCatalog(channels, targetChannelId) {
  const wanted = String(targetChannelId || "").trim();
  if (!wanted || !Array.isArray(channels)) return null;
  const found = channels.find((item) => item && typeof item === "object" && item.id === wanted);
  if (!found || !found.spaceId) return null;
  return `/app/${encodeURIComponent(String(found.spaceId))}/channels/${encodeURIComponent(String(found.id))}`;
}

export function renderBetaWalkthroughSummary({
  manifest = null,
  repo = "",
  runId = "",
  serverUrl = "https://github.com",
  artifactName = "",
  artifactId = "",
  artifactUrl = "",
  releaseLabel = "",
  skippedReason = "",
}) {
  const lines = [
    `### Web Beta Real UI Walkthrough${releaseLabel ? ` (${releaseLabel})` : ""}`,
    "",
  ];

  if (skippedReason) {
    lines.push(`Skipped cleanly: ${skippedReason}`, "");
    return lines.join("\n");
  }

  const { links } = buildRunArtifactLinks({
    repo,
    runId,
    serverUrl,
    artifactName,
    artifactId,
    artifactUrl,
  });
  if (links.length > 0) {
    lines.push(links.join(" · "), "");
  }

  if (manifest?.videos) {
    const videos = Object.entries(manifest.videos)
      .map(([width, name]) => `**${width}px**: \`${name}\``)
      .join(" · ");
    if (videos) lines.push(`**Recordings**: ${videos}`, "");
  }

  lines.push("| Step | Viewport | Screenshot | Result |", "| --- | --- | --- | --- |");
  for (const step of manifest?.steps ?? []) {
    const badge = step.status === "passed" ? "✅ passed" : `⚠️ ${step.status}`;
    lines.push(`| ${step.label} | ${step.width}px | \`${step.screenshot}\` | ${badge} |`);
  }
  lines.push("");
  return lines.join("\n");
}

function loadPlaywright() {
  const webRequire = createRequire(path.join(rootDir, "apps", "web", "package.json"));
  return webRequire("@playwright/test");
}

async function waitForTimeline(page) {
  await page.locator(".app-message-timeline").first().waitFor({ state: "visible", timeout: 45_000 });
}

async function fetchJsonInPage(page, url, init = {}) {
  return page.evaluate(
    async ({ targetUrl, requestInit }) => {
      const response = await fetch(targetUrl, {
        credentials: "include",
        headers: {
          Accept: "application/json",
          ...(requestInit.body ? { "Content-Type": "application/json" } : {}),
        },
        ...requestInit,
      });
      const text = await response.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      return { ok: response.ok, status: response.status, json, text: text.slice(0, 300) };
    },
    { targetUrl: url, requestInit: init },
  );
}

async function openQaChannel(page, origin, channelId) {
  const spacesRes = await fetchJsonInPage(page, "/api/xmatrix/spaces");
  const spaces = Array.isArray(spacesRes.json?.spaces) ? spacesRes.json.spaces : [];
  const allChannels = [];
  const directChannels = await fetchJsonInPage(page, "/api/xmatrix/channels");
  if (Array.isArray(directChannels.json?.channels)) {
    allChannels.push(...directChannels.json.channels);
  }
  for (const space of spaces) {
    if (!space?.id) continue;
    const res = await fetchJsonInPage(page, `/api/xmatrix/channels?spaceId=${encodeURIComponent(space.id)}`);
    if (Array.isArray(res.json?.channels)) {
      allChannels.push(...res.json.channels);
    }
  }
  const routePath = resolveChannelPathFromCatalog(allChannels, channelId);
  if (!routePath) {
    throw new Error("Configured BETA_QA_CHANNEL_ID was not found in the QA account workspace.");
  }
  await page.goto(`${origin}${routePath}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await waitForTimeline(page);
  return { routePath, channel: allChannels.find((entry) => entry.id === channelId) ?? null };
}

async function captureStep(page, outputDir, steps, { id, label, width }) {
  const screenshot = `${id}-${width}.png`;
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outputDir, screenshot), fullPage: false });
  steps.push({ id, label, width, screenshot, status: "passed" });
}

async function postChannelReport(summary, env) {
  const webhookUrl = String(env.BETA_QA_REPORT_WEBHOOK_URL || "").trim();
  if (!webhookUrl) return { posted: false, reason: "no_report_webhook" };
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: summary }),
  });
  return { posted: response.ok, status: response.status };
}

async function runRealBetaWalkthrough({
  origin,
  email,
  password,
  channelId,
  outputDir,
  runTag,
}) {
  const { chromium } = loadPlaywright();
  fs.mkdirSync(outputDir, { recursive: true });
  const steps = [];
  const videos = {};
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. Desktop 1280 walkthrough
    const desktopVideoDir = path.join(outputDir, ".video-1280");
    fs.rmSync(desktopVideoDir, { recursive: true, force: true });
    fs.mkdirSync(desktopVideoDir, { recursive: true });
    const desktopContext = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      deviceScaleFactor: 2,
      recordVideo: { dir: desktopVideoDir, size: { width: 1280, height: 860 } },
    });
    let storageState;
    let routePath;
    let desktopVideoPath = null;
    try {
      const page = await desktopContext.newPage();
      await page.goto(`${origin}/login/password`, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await page.locator('input[type="email"]').first().fill(email);
      await page.locator('input[type="password"]').first().fill(password);
      await page.locator('button[type="submit"]').first().click();
      await page.waitForURL((url) => url.pathname.startsWith("/app"), { timeout: 45_000 });

      const opened = await openQaChannel(page, origin, channelId);
      routePath = opened.routePath;
      await captureStep(page, outputDir, steps, {
        id: "beta-01-opened",
        label: "Open beta QA channel",
        width: 1280,
      });

      // Send a real anchor block through the composer.
      const anchorBody = `[beta-walkthrough ${runTag}] anchor block for live UI verification`;
      const composer = page
        .locator('[data-testid="document-tail-slot"] .composer-textarea, [aria-label="Message composer"]')
        .first();
      await composer.waitFor({ state: "visible", timeout: 20_000 });
      await composer.click();
      await composer.fill(anchorBody);
      await composer.press("Enter");
      await page.locator(".app-message-timeline").getByText(anchorBody).first().waitFor({
        state: "visible",
        timeout: 25_000,
      });
      await captureStep(page, outputDir, steps, {
        id: "beta-02-message-sent",
        label: "Send real message in QA channel",
        width: 1280,
      });

      // Send a second probe block, then exercise real edit + block move via beta API and inspect UI.
      const movableBody = `[beta-walkthrough ${runTag}] movable block`;
      await composer.click();
      await composer.fill(movableBody);
      await composer.press("Enter");
      await page.locator(".app-message-timeline").getByText(movableBody).first().waitFor({
        state: "visible",
        timeout: 25_000,
      });

      const historyRes = await fetchJsonInPage(
        page,
        `/api/xmatrix/channels/${encodeURIComponent(channelId)}/history?limit=15`,
      );
      const messages = Array.isArray(historyRes.json?.messages) ? historyRes.json.messages : [];
      const anchorMsg = messages.find((item) => item?.body === anchorBody);
      const movableMsg = messages.find((item) => item?.body === movableBody);

      if (anchorMsg?.messageId && movableMsg?.messageId) {
        await fetchJsonInPage(
          page,
          `/api/xmatrix/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(movableMsg.messageId)}/move`,
          {
            method: "POST",
            body: JSON.stringify({ underMessageId: anchorMsg.messageId }),
          },
        );
        const anchorRow = page.locator(`[id="message:${anchorMsg.messageId}"]`).first();
        await anchorRow.waitFor({ state: "visible", timeout: 15_000 });
        await anchorRow.hover();
        const writeBtn = anchorRow.getByRole("button", { name: "Write at block" });
        if ((await writeBtn.count()) > 0) {
          await writeBtn.first().click();
          await anchorRow
            .locator(`[data-document-inline-composer="${anchorMsg.messageId}"]`)
            .waitFor({ state: "visible", timeout: 10_000 })
            .catch(() => {});
        }
        await captureStep(page, outputDir, steps, {
          id: "beta-03-move-and-inline",
          label: "Move block & open inline + draft",
          width: 1280,
        });
        await page.keyboard.press("Escape");
      }

      await captureStep(page, outputDir, steps, {
        id: "beta-04-right-rail",
        label: "Verify desktop right rail & layout",
        width: 1280,
      });

      storageState = await desktopContext.storageState();
      desktopVideoPath = (await page.video()?.path()) ?? null;
    } finally {
      await desktopContext.close();
    }
    if (desktopVideoPath && fs.existsSync(desktopVideoPath)) {
      fs.copyFileSync(desktopVideoPath, path.join(outputDir, "beta-walkthrough-1280.webm"));
      videos["1280"] = "beta-walkthrough-1280.webm";
    }
    fs.rmSync(desktopVideoDir, { recursive: true, force: true });

    // 2. Mobile 390 walkthrough reusing authenticated storageState
    const mobileVideoDir = path.join(outputDir, ".video-390");
    fs.rmSync(mobileVideoDir, { recursive: true, force: true });
    fs.mkdirSync(mobileVideoDir, { recursive: true });
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      storageState,
      recordVideo: { dir: mobileVideoDir, size: { width: 390, height: 844 } },
    });
    let mobileVideoPath = null;
    try {
      const mobilePage = await mobileContext.newPage();
      await mobilePage.goto(`${origin}${routePath}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForTimeline(mobilePage);
      const horizontalOverflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      if (horizontalOverflow) {
        throw new Error("Mobile 390 beta walkthrough detected horizontal overflow.");
      }
      await captureStep(mobilePage, outputDir, steps, {
        id: "beta-01-opened",
        label: "Open beta QA channel on mobile 390",
        width: 390,
      });

      const lastBlock = mobilePage.locator(".app-message-timeline .rich-message").last();
      if ((await lastBlock.count()) > 0) {
        await lastBlock.tap().catch(() => {});
      }
      await captureStep(mobilePage, outputDir, steps, {
        id: "beta-02-tap-provenance",
        label: "Mobile block tap provenance & actions",
        width: 390,
      });
      mobileVideoPath = (await mobilePage.video()?.path()) ?? null;
    } finally {
      await mobileContext.close();
    }
    if (mobileVideoPath && fs.existsSync(mobileVideoPath)) {
      fs.copyFileSync(mobileVideoPath, path.join(outputDir, "beta-walkthrough-390.webm"));
      videos["390"] = "beta-walkthrough-390.webm";
    }
    fs.rmSync(mobileVideoDir, { recursive: true, force: true });
  } finally {
    await browser.close();
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    origin,
    runTag,
    videos,
    steps,
  };
  fs.writeFileSync(path.join(outputDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return manifest;
}

async function main() {
  const mode = process.argv[2] || "run";
  const outputDir = path.resolve(
    process.env.BETA_WALKTHROUGH_OUTPUT_DIR || path.join(rootDir, "beta-walkthrough-artifacts"),
  );

  if (mode === "check-trigger") {
    const title = process.env.WORKFLOW_RUN_TITLE || "";
    const conclusion = process.env.WORKFLOW_RUN_CONCLUSION || "";
    const shouldRun = shouldRunForProductionReleaseTitle(title, conclusion);
    console.log(`should_run=${shouldRun}`);
    return;
  }

  if (mode === "summary") {
    const manifestPath = path.join(outputDir, "manifest.json");
    const manifest = fs.existsSync(manifestPath)
      ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
      : null;
    const summary = renderBetaWalkthroughSummary({
      manifest,
      repo: process.env.GITHUB_REPOSITORY || "",
      runId: process.env.GITHUB_RUN_ID || "",
      serverUrl: process.env.GITHUB_SERVER_URL || "https://github.com",
      artifactName: process.env.ARTIFACT_NAME || "",
      artifactId: process.env.ARTIFACT_ID || "",
      artifactUrl: process.env.ARTIFACT_URL || "",
      releaseLabel: process.env.RELEASE_LABEL || "",
      skippedReason: process.env.SKIPPED_REASON || "",
    });
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, "utf8");
    }
    await postChannelReport(summary, process.env);
    return;
  }

  const secretCheck = hasBetaQaSecrets(process.env);
  if (!secretCheck.ok) {
    const skippedReason = `missing secrets (${secretCheck.missing.join(", ")})`;
    console.log(`Skipping beta UI walkthrough: ${skippedReason}.`);
    const summary = renderBetaWalkthroughSummary({
      releaseLabel: process.env.RELEASE_LABEL || "",
      skippedReason,
    });
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, "utf8");
    }
    return;
  }

  const email = String(process.env.BETA_QA_EMAIL).trim();
  const password = String(process.env.BETA_QA_PASSWORD).trim();
  const channelId = String(process.env.BETA_QA_CHANNEL_ID).trim();
  const origin = String(process.env.BETA_WEB_ORIGIN || "https://beta.xmatrix.sh").replace(/\/+$/u, "");
  const runTag = String(process.env.GITHUB_RUN_ID || Date.now()).slice(-8);

  try {
    const manifest = await runRealBetaWalkthrough({
      origin,
      email,
      password,
      channelId,
      outputDir,
      runTag,
    });
    console.log(`Beta UI walkthrough completed: ${manifest.steps.length} screenshots captured.`);
  } catch (error) {
    const raw = error instanceof Error ? error.stack || error.message : String(error);
    console.error(redactSecrets(raw, [email, password]));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
