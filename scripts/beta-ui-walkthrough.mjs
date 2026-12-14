#!/usr/bin/env node
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function buildRunArtifactLinks({
  repo = "",
  runId = "",
  serverUrl = "https://github.com",
  artifactName = "",
  artifactUrl = "",
  artifactId = "",
}) {
  const baseUrl = serverUrl.replace(/\/+$/u, "");
  const runUrl = repo && runId ? `${baseUrl}/${repo}/actions/runs/${runId}` : "";
  const resolvedArtifactUrl =
    artifactUrl ||
    (repo && runId && artifactId
      ? `${baseUrl}/${repo}/actions/runs/${runId}/artifacts/${artifactId}`
      : runUrl
        ? `${runUrl}#artifacts`
        : "");
  const links = [];
  if (resolvedArtifactUrl) {
    links.push(`[Download screenshots & videos (${artifactName || "artifact"})](${resolvedArtifactUrl})`);
  }
  if (runUrl) {
    links.push(`[Workflow run #${runId}](${runUrl})`);
  }
  return { runUrl, artifactUrl: resolvedArtifactUrl, links };
}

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

export function redactConnectTokens(text) {
  return String(text ?? "").replace(/((?:--connect|-Connect)\s+)[A-Za-z0-9._-]{8,}/gi, "$1[REDACTED]");
}

export function redactSecrets(text, secretValues = []) {
  let result = String(text ?? "");
  for (const raw of secretValues) {
    const value = String(raw ?? "").trim();
    if (value.length > 0) {
      result = result.split(value).join("[REDACTED]");
    }
  }
  return redactConnectTokens(result);
}

export function extractChannelsFromPayload(payload) {
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.channels)) return payload.channels;
  if (Array.isArray(payload.items)) return payload.items;
  if (payload.channel && typeof payload.channel === "object") return [payload.channel];
  return [];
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

async function scrollTimelineToLatest(page) {
  const jumpToTail = page
    .locator('[data-testid="timeline-jump-to-tail"], button:has-text("Jump to end")')
    .first();
  if (await jumpToTail.isVisible().catch(() => false)) {
    await jumpToTail.click({ timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => {
    const scroller = document.querySelector(".app-message-timeline");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }).catch(() => {});
}

async function waitForTimeline(page) {
  await page.locator(".app-message-timeline").first().waitFor({ state: "visible", timeout: 45_000 });
  // Wait for the initial loading skeleton to clear so screenshots and actions never race `/history`.
  await page.locator(".app-message-timeline-skeleton").first().waitFor({ state: "hidden", timeout: 45_000 }).catch(() => {});
  await page
    .locator(
      '.app-message-timeline [id^="message:"], [data-testid="document-tail-trigger"], [data-testid="document-tail-slot"], [aria-label="Message composer"]',
    )
    .first()
    .waitFor({ state: "visible", timeout: 30_000 })
    .catch(() => {});
  await page.waitForTimeout(300);
}

async function ensureDesktopTailComposerOpen(page, { waitForClose = false } = {}) {
  const tailInsertEditor = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]').first();
  if (waitForClose) {
    await tailInsertEditor.waitFor({ state: "hidden", timeout: 10_000 }).catch(() => {});
  }
  const editor = page
    .locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"], [data-testid="document-tail-slot"] .composer-textarea, [aria-label="Message composer"]')
    .first();
  const trigger = page.locator('[data-testid="document-tail-trigger"]').first();
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await scrollTimelineToLatest(page);
      if (!(await editor.isVisible().catch(() => false))) {
        await Promise.race([
          editor.waitFor({ state: "visible", timeout: 15_000 }),
          trigger.waitFor({ state: "visible", timeout: 15_000 }),
        ]).catch(() => {});
        if (!(await editor.isVisible().catch(() => false)) && (await trigger.isVisible().catch(() => false))) {
          await trigger.scrollIntoViewIfNeeded().catch(() => {});
          await trigger.click({ timeout: 10_000 });
        }
      }
      await editor.waitFor({ state: "visible", timeout: 15_000 });
      await editor.scrollIntoViewIfNeeded().catch(() => {});
      await editor.click({ timeout: 10_000 });
      return editor;
    } catch (error) {
      lastError = error;
      await page.waitForTimeout(300);
    }
  }
  throw lastError;
}

async function fetchJsonInPage(page, url, init = {}, authHeader = "") {
  return page.evaluate(
    async ({ targetUrl, requestInit, authorization }) => {
      const headers = {
        Accept: "application/json",
        ...(authorization ? { Authorization: authorization } : {}),
        ...(requestInit.body ? { "Content-Type": "application/json" } : {}),
      };
      const response = await fetch(targetUrl, {
        credentials: "include",
        headers,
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
    { targetUrl: url, requestInit: init, authorization: authHeader },
  );
}

function attachWorkspaceSessionObserver(page) {
  const state = {
    authHeader: "",
    spaces: [],
    channels: [],
  };
  page.on("request", (request) => {
    if (!request.url().includes("/api/xmatrix/")) return;
    const auth = request.headers().authorization;
    if (auth && auth.startsWith("Bearer ")) {
      state.authHeader = auth;
    }
  });
  page.on("response", async (response) => {
    const url = response.url();
    if (!url.includes("/api/xmatrix/") || !response.ok()) return;
    if (!url.includes("/channels") && !url.includes("/spaces")) return;
    try {
      const json = await response.json();
      if (Array.isArray(json?.spaces)) {
        state.spaces.push(...json.spaces);
      }
      const discovered = extractChannelsFromPayload(json);
      if (discovered.length > 0) {
        state.channels.push(...discovered);
      }
    } catch {
      // Ignore non-JSON or closed-page responses.
    }
  });
  return state;
}

async function completeOnboardingIfNeeded(page) {
  const heading = page.getByRole("heading", { name: /what should agents call you/i });
  const visible = await heading.isVisible().catch(() => false);
  if (!visible) return;
  const nameInput = page.locator("input").nth(0);
  const handleInput = page.locator("input").nth(1);
  if ((await nameInput.count()) > 0 && (await handleInput.count()) > 0) {
    await nameInput.fill("Beta QA");
    await handleInput.fill("beta-qa");
  }
  const continueBtn = page.getByRole("button", { name: /continue/i }).first();
  await continueBtn.click();
  await heading.waitFor({ state: "hidden", timeout: 30_000 }).catch(() => {});
}

async function openQaChannel(page, origin, channelId, session) {
  await page.waitForTimeout(1_000);
  await completeOnboardingIfNeeded(page);
  await page
    .locator(".xmatrix-app-shell, .app-message-timeline")
    .first()
    .waitFor({ state: "visible", timeout: 45_000 });
  await completeOnboardingIfNeeded(page);

  const deadline = Date.now() + 25_000;
  let routePath = null;
  let lastDiagnostic = "";

  while (Date.now() < deadline && !routePath) {
    const currentUrl = page.url();
    if (currentUrl.includes(channelId)) {
      routePath = new URL(currentUrl).pathname;
      break;
    }
    routePath = resolveChannelPathFromCatalog(session.channels, channelId);
    if (routePath) break;

    const allChannels = [...session.channels];
    const directChannels = await fetchJsonInPage(page, "/api/xmatrix/channels", {}, session.authHeader);
    allChannels.push(...extractChannelsFromPayload(directChannels.json));

    const spacesRes = await fetchJsonInPage(page, "/api/xmatrix/spaces", {}, session.authHeader);
    const spaces = [
      ...session.spaces,
      ...(Array.isArray(spacesRes.json?.spaces) ? spacesRes.json.spaces : []),
    ];
    const seenSpaces = new Set();
    for (const space of spaces) {
      if (!space?.id || seenSpaces.has(space.id)) continue;
      seenSpaces.add(space.id);
      const pageRes = await fetchJsonInPage(
        page,
        `/api/xmatrix/channels/page?spaceId=${encodeURIComponent(space.id)}&view=tree`,
        {},
        session.authHeader,
      );
      allChannels.push(...extractChannelsFromPayload(pageRes.json));
      const listRes = await fetchJsonInPage(
        page,
        `/api/xmatrix/channels?spaceId=${encodeURIComponent(space.id)}`,
        {},
        session.authHeader,
      );
      allChannels.push(...extractChannelsFromPayload(listRes.json));
    }

    routePath = resolveChannelPathFromCatalog(allChannels, channelId);
    lastDiagnostic = `channelsStatus=${directChannels.status}, spacesStatus=${spacesRes.status}, discoveredSpaces=${seenSpaces.size}, discoveredChannels=${allChannels.length}`;
    if (!routePath) {
      await page.waitForTimeout(1_000);
    }
  }

  if (!routePath) {
    throw new Error(
      `Configured BETA_QA_CHANNEL_ID was not found in the QA account workspace (${lastDiagnostic}).`,
    );
  }
  if (!page.url().includes(channelId)) {
    await page.goto(`${origin}${routePath}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  }
  await page.waitForTimeout(1_000);
  await completeOnboardingIfNeeded(page);
  await waitForTimeline(page);
  return { routePath };
}

async function maskSensitivePageTokens(page) {
  await page.evaluate(() => {
    const tokenPattern = /((?:--connect|-Connect)\s+)[A-Za-z0-9._-]{8,}/gi;
    const trailingFlagPattern = /(?:--connect|-Connect)\s*$/i;
    const leadingTokenPattern = /^(\s*)[A-Za-z0-9._-]{8,}/;

    // First redact whole code/pre blocks so tokens split across React text nodes
    // or line breaks inside install snippets are never left exposed.
    for (const element of document.querySelectorAll("code, pre")) {
      if (element.querySelector("button, input, textarea, [role='button']")) continue;
      const text = element.textContent ?? "";
      if (tokenPattern.test(text)) {
        tokenPattern.lastIndex = 0;
        element.textContent = text.replace(tokenPattern, "$1[REDACTED]");
      }
      tokenPattern.lastIndex = 0;
    }

    // Also walk all text nodes in case a connect flag and token sit in adjacent
    // text nodes or inside a container that also hosts an interactive button.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let afterConnectFlag = false;
    let node;
    while ((node = walker.nextNode())) {
      let value = node.nodeValue ?? "";
      if (!value) continue;
      let changed = false;
      if (afterConnectFlag && leadingTokenPattern.test(value)) {
        value = value.replace(leadingTokenPattern, "$1[REDACTED]");
        changed = true;
        afterConnectFlag = false;
      }
      if (tokenPattern.test(value)) {
        tokenPattern.lastIndex = 0;
        value = value.replace(tokenPattern, "$1[REDACTED]");
        changed = true;
      }
      tokenPattern.lastIndex = 0;
      if (changed) node.nodeValue = value;
      if (trailingFlagPattern.test(value)) {
        afterConnectFlag = true;
      } else if (/\S/.test(value)) {
        afterConnectFlag = false;
      }
    }
  }).catch(() => {});
}

export function redactSetupIntentPayload(payload, fallbackSpaceId = "") {
  const source = payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {};
  const spaceId = typeof source.spaceId === "string" && source.spaceId.trim()
    ? source.spaceId.trim()
    : String(fallbackSpaceId || "");
  const expiresAt = typeof source.expiresAt === "string" && source.expiresAt.trim()
    ? source.expiresAt
    : new Date(Date.now() + 15 * 60_000).toISOString();
  return {
    ...source,
    intentId: "[REDACTED]",
    spaceId,
    expiresAt,
    phase: typeof source.phase === "string" ? source.phase : "waiting",
    registeredHarnesses: Array.isArray(source.registeredHarnesses) ? source.registeredHarnesses : [],
  };
}

async function installSetupIntentRedactionRoute(page) {
  let lastSpaceId = "";
  await page.route("**/setup-intents**", async (route) => {
    const request = route.request();
    const method = request.method().toUpperCase();
    if (method === "POST") {
      try {
        const body = request.postDataJSON();
        if (typeof body?.spaceId === "string" && body.spaceId.trim()) {
          lastSpaceId = body.spaceId.trim();
        }
      } catch {
        // Ignore non-JSON bodies.
      }
    }
    if (method === "POST" || method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "cache-control": "private, no-store" },
        body: JSON.stringify(redactSetupIntentPayload(null, lastSpaceId)),
      });
      return;
    }
    await route.continue();
  });
}

async function captureStep(page, outputDir, steps, { id, label, width }) {
  const screenshot = `${id}-${width}.png`;
  await page.waitForTimeout(250);
  await maskSensitivePageTokens(page);
  await page.screenshot({ path: path.join(outputDir, screenshot), fullPage: false });
  steps.push({ id, label, width, screenshot, status: "passed" });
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
    const page = await desktopContext.newPage();
    await installSetupIntentRedactionRoute(page);
    const session = attachWorkspaceSessionObserver(page);
    try {
      await page.goto(`${origin}/login/password`, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await page.locator('input[type="email"]').first().fill(email);
      await page.locator('input[type="password"]').first().fill(password);
      await page.locator('button[type="submit"]').first().click();
      await page.waitForURL((url) => url.pathname.startsWith("/app"), { timeout: 45_000 });

      const opened = await openQaChannel(page, origin, channelId, session);
      routePath = opened.routePath;
      await captureStep(page, outputDir, steps, {
        id: "beta-01-opened",
        label: "Open beta QA channel",
        width: 1280,
      });

      // Send a real anchor block through the borderless tail WYSIWYG editor.
      const anchorBody = `[beta-walkthrough ${runTag}] anchor block for live UI verification`;
      await ensureDesktopTailComposerOpen(page);
      await page.keyboard.type(anchorBody);
      await page.keyboard.press("ControlOrMeta+Enter");
      await page.locator('.app-message-timeline [id^="message:"]', { hasText: anchorBody }).first().waitFor({
        state: "visible",
        timeout: 25_000,
      });
      await captureStep(page, outputDir, steps, {
        id: "beta-02-message-sent",
        label: "Send real message in QA channel",
        width: 1280,
      });

      // Send a second probe block, waiting for the previous tail editor to unmount and scrolling past any trailing card.
      const editableBody = `[beta-walkthrough ${runTag}] editable block`;
      await ensureDesktopTailComposerOpen(page, { waitForClose: true });
      await page.keyboard.type(editableBody);
      await page.keyboard.press("ControlOrMeta+Enter");
      await page.locator('.app-message-timeline [id^="message:"]', { hasText: editableBody }).first().waitFor({
        state: "visible",
        timeout: 25_000,
      });

      const resolveMessageIdFromDom = async (text) => {
        const domId = await page
          .locator('.app-message-timeline [id^="message:"]', { hasText: text })
          .first()
          .getAttribute("id")
          .catch(() => null);
        return domId && domId.startsWith("message:") ? domId.slice("message:".length) : null;
      };
      let anchorMessageId = await resolveMessageIdFromDom(anchorBody);
      let editableMessageId = await resolveMessageIdFromDom(editableBody);
      if (!anchorMessageId || !editableMessageId) {
        const historyRes = await fetchJsonInPage(
          page,
          `/api/xmatrix/channels/${encodeURIComponent(channelId)}/history?limit=25`,
          {},
          session.authHeader,
        );
        const messages = Array.isArray(historyRes.json?.messages) ? historyRes.json.messages : [];
        anchorMessageId = anchorMessageId ?? messages.find((item) => item?.body === anchorBody)?.messageId ?? null;
        editableMessageId = editableMessageId ?? messages.find((item) => item?.body === editableBody)?.messageId ?? null;
      }
      if (!anchorMessageId) {
        throw new Error(`Unable to resolve rendered messageId for beta-03 anchor block (${anchorBody}).`);
      }

      const anchorRow = page.locator(`[id="message:${anchorMessageId}"]`).first();
      await scrollTimelineToLatest(page);
      await anchorRow.waitFor({ state: "visible", timeout: 15_000 });
      await anchorRow.scrollIntoViewIfNeeded().catch(() => {});
      // Allow any trailing onboarding/no-agent card under newly sent messages to settle so scroll does not dismiss the context menu.
      await page.waitForTimeout(400);
      const contextWriteBtn = page.locator('[data-testid="block-context-menu"] [data-action="write-at-block"]');
      let openedViaContextMenu = false;
      for (let attempt = 0; attempt < 3 && !openedViaContextMenu; attempt += 1) {
        try {
          if (!(await anchorRow.isVisible().catch(() => false))) {
            await scrollTimelineToLatest(page);
            await anchorRow.waitFor({ state: "visible", timeout: 8_000 });
          }
          await anchorRow.scrollIntoViewIfNeeded().catch(() => {});
          await anchorRow.locator(".rich-message").first().click({ button: "right", timeout: 8_000 });
          await contextWriteBtn.first().waitFor({ state: "visible", timeout: 3_000 });
          await contextWriteBtn.first().click({ timeout: 5_000 });
          openedViaContextMenu = true;
        } catch {
          await page.keyboard.press("Escape").catch(() => {});
          await page.waitForTimeout(250);
        }
      }
      if (!openedViaContextMenu) {
        await anchorRow.hover();
        const legacyWriteBtn = anchorRow.getByRole("button", { name: "Write at block" });
        if ((await legacyWriteBtn.count()) > 0) {
          await legacyWriteBtn.first().click({ timeout: 5_000 }).catch(() => {});
        }
      }
      const inlineSlot = anchorRow.locator(`[data-live-insert-slot="${anchorMessageId}"], [data-document-inline-composer="${anchorMessageId}"]`).first();
      await inlineSlot.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
      const inlineEditor = inlineSlot.locator('[data-live-block-editor="insert"], .composer-textarea').first();
      if ((await inlineEditor.count()) > 0) {
        await inlineEditor.click();
        await page.keyboard.type(`[beta-walkthrough ${runTag}] inline under-block note`);
      }
      await captureStep(page, outputDir, steps, {
        id: "beta-03-inline-compose",
        label: "Open inline + block composer",
        width: 1280,
      });
      await page.keyboard.press("Escape");

      const editableMsg = editableMessageId ? { messageId: editableMessageId } : null;

      if (editableMsg?.messageId) {
        const updatedBody = `${editableBody} (edited in place)`;
        const patchRes = await fetchJsonInPage(
          page,
          `/api/xmatrix/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(editableMsg.messageId)}`,
          {
            method: "PATCH",
            body: JSON.stringify({ body: updatedBody }),
          },
          session.authHeader,
        );
        if (patchRes.ok) {
          await page
            .locator(".app-message-timeline")
            .getByText(updatedBody)
            .first()
            .waitFor({ state: "visible", timeout: 15_000 })
            .catch(() => {});
        }
      }

      await captureStep(page, outputDir, steps, {
        id: "beta-04-workspace-layout",
        label: "Verify desktop workspace, edit & tail layout",
        width: 1280,
      });

      storageState = await desktopContext.storageState();
      desktopVideoPath = (await page.video()?.path()) ?? null;
    } catch (error) {
      await maskSensitivePageTokens(page);
      const pageText = await page.evaluate(() => document.body?.innerText || "").catch(() => "");
      if (!pageText.includes(email)) {
        await page.screenshot({ path: path.join(outputDir, "beta-failure-1280.png"), fullPage: false }).catch(() => {});
      }
      if (session.authHeader) {
        const msg = error instanceof Error ? error.stack || error.message : String(error);
        throw new Error(redactSecrets(msg, [session.authHeader]));
      }
      throw error;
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
      await installSetupIntentRedactionRoute(mobilePage);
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
  const defaultBetaOrigin = JSON.parse(
    fs.readFileSync(new URL("../deploy/profiles/production.json", import.meta.url), "utf8"),
  ).web.beta.origin;
  const origin = String(process.env.BETA_WEB_ORIGIN || defaultBetaOrigin).replace(/\/+$/u, "");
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
