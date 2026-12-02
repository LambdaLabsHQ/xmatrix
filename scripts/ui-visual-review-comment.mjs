#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const VISUAL_REVIEW_MARKER = "<!-- xmatrix-ui-visual-review -->";

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileSizeLabel(outputDir, fileName) {
  if (!outputDir || !fileName) return "";
  try {
    const stat = fs.statSync(path.join(outputDir, fileName));
    return ` (${formatBytes(stat.size)})`;
  } catch {
    return "";
  }
}

export function buildRunArtifactLinks({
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

export function renderVisualReviewComment({
  manifest,
  outputDir = "",
  repo = "",
  runId = "",
  serverUrl = "https://github.com",
  commitSha = "",
  artifactName = "",
  artifactUrl = "",
  artifactId = "",
}) {
  const shortSha = commitSha ? commitSha.slice(0, 7) : "local";
  const { links: metaLinks } = buildRunArtifactLinks({
    repo,
    runId,
    serverUrl,
    artifactName,
    artifactUrl,
    artifactId,
  });

  const byId = new Map();
  for (const entry of manifest?.scenarios ?? []) {
    const existing = byId.get(entry.id) ?? { id: entry.id, title: entry.title, byWidth: {} };
    existing.title = existing.title || entry.title;
    existing.byWidth[String(entry.width)] = entry;
    byId.set(entry.id, existing);
  }

  const lines = [
    VISUAL_REVIEW_MARKER,
    `### UI Visual Review — 1280 & 390 (\`${shortSha}\`)`,
    "",
  ];

  if (metaLinks.length > 0) {
    lines.push(metaLinks.join(" · "), "");
  }

  const videos = manifest?.videos ?? {};
  const videoParts = ["1280", "390"]
    .filter((width) => Boolean(videos[width]))
    .map((width) => `**${width}px**: \`${videos[width]}\`${fileSizeLabel(outputDir, videos[width])}`);
  if (videoParts.length > 0) {
    lines.push(`**Walkthrough recordings**: ${videoParts.join(" · ")}`, "");
  }

  lines.push(
    "| Scenario | 1280px (Desktop) | 390px (Mobile) |",
    "| --- | --- | --- |",
  );
  for (const row of byId.values()) {
    const d = row.byWidth["1280"];
    const m = row.byWidth["390"];
    const cell = (item) =>
      item ? `✅ \`${item.screenshot}\`${fileSizeLabel(outputDir, item.screenshot)}` : "—";
    lines.push(`| **${row.title}** (\`${row.id}\`) | ${cell(d)} | ${cell(m)} |`);
  }

  if (runId && artifactName) {
    lines.push(
      "",
      "```bash",
      `gh run download ${runId} -n ${artifactName}`,
      "```",
    );
  }
  lines.push("");
  return lines.join("\n");
}

export async function upsertVisualReviewComment({
  body,
  repo,
  prNumber,
  token,
  apiBaseUrl = "https://api.github.com",
  fetchImpl = globalThis.fetch,
}) {
  if (!token || !repo || !prNumber) {
    return { action: "skipped", reason: "missing_pr_context" };
  }
  const base = apiBaseUrl.replace(/\/+$/u, "");
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "xmatrix-ui-visual-review",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const listUrl = `${base}/repos/${repo}/issues/${prNumber}/comments?per_page=100`;
  const listResponse = await fetchImpl(listUrl, { method: "GET", headers });
  if (!listResponse.ok) {
    throw new Error(`Failed to list PR comments (${listResponse.status})`);
  }
  const comments = await listResponse.json();
  const existing = Array.isArray(comments)
    ? comments.find((item) => typeof item?.body === "string" && item.body.includes(VISUAL_REVIEW_MARKER))
    : null;

  if (existing?.id) {
    const updateUrl = `${base}/repos/${repo}/issues/comments/${existing.id}`;
    const updateResponse = await fetchImpl(updateUrl, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ body }),
    });
    if (!updateResponse.ok) {
      throw new Error(`Failed to update PR comment ${existing.id} (${updateResponse.status})`);
    }
    const updated = await updateResponse.json();
    return { action: "updated", commentId: updated.id, url: updated.html_url ?? "" };
  }

  const createUrl = `${base}/repos/${repo}/issues/${prNumber}/comments`;
  const createResponse = await fetchImpl(createUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ body }),
  });
  if (!createResponse.ok) {
    throw new Error(`Failed to create PR comment (${createResponse.status})`);
  }
  const created = await createResponse.json();
  return { action: "created", commentId: created.id, url: created.html_url ?? "" };
}

async function main() {
  const outputDir = path.resolve(
    process.env.VISUAL_REVIEW_OUTPUT_DIR || path.join(process.cwd(), "apps", "web", "test-results", "visual-review"),
  );
  const manifestPath = path.join(outputDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Visual review manifest not found at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const body = renderVisualReviewComment({
    manifest,
    outputDir,
    repo: process.env.GITHUB_REPOSITORY || "",
    runId: process.env.GITHUB_RUN_ID || "",
    serverUrl: process.env.GITHUB_SERVER_URL || "https://github.com",
    commitSha: process.env.COMMIT_SHA || process.env.GITHUB_SHA || "",
    artifactName: process.env.ARTIFACT_NAME || "",
    artifactUrl: process.env.ARTIFACT_URL || "",
    artifactId: process.env.ARTIFACT_ID || "",
  });

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${body}\n`, "utf8");
  }

  const prNumber = String(process.env.PR_NUMBER || "").trim();
  const result = await upsertVisualReviewComment({
    body,
    repo: process.env.GITHUB_REPOSITORY || "",
    prNumber,
    token: process.env.GITHUB_TOKEN || "",
  });
  console.log(`UI visual review comment result: ${JSON.stringify(result)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
