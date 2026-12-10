import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "./app-connector-manifests.js";
import type { EventCard, EventCardWords } from "./event-card.js";

/*
 * Unified connector EventCard builders and legacy text parser.
 *
 * The Hub attaches a structured EventCard to every inbound connector event
 * (`xmatrixEventCard`), while keeping `body` intact for Agents, search and
 * notifications. Messages posted before a connector emitted `xmatrixEventCard`
 * are parsed back into the same card on the client so historical timelines
 * render identically to live deliveries.
 */

const PROVIDER_NAMES = new Map<string, string>(
  APP_CONNECTOR_PROVIDER_MANIFESTS.map((manifest) => [manifest.id, manifest.name]),
);

const same = (value: string): EventCardWords => ({ en: value, zh: value });

function openInLabel(providerName: string | undefined): EventCardWords {
  const name = providerName?.trim();
  if (!name || name.toLowerCase() === "webhook") return { en: "Open link", zh: "打开链接" };
  return { en: `Open in ${name}`, zh: `在 ${name} 中查看` };
}

function safeHttpsUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return /^https:\/\/[^\s<>]+$/u.test(trimmed) ? trimmed : undefined;
}

function humanizeToken(code: string): string {
  const words = code.trim().replace(/[_-]+/gu, " ").replace(/\s+/gu, " ").toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : code;
}

function capitalizeSentence(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[a-z]/u.test(trimmed) ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : trimmed;
}

/* ── App Store Connect structured event cards ───────────────────────────── */

interface StateDescriptor {
  readonly en: string;
  readonly zh: string;
  readonly tone: EventCard["tone"];
  readonly note?: EventCardWords;
}

const APP_STORE_VERSION_STATES: Readonly<Record<string, StateDescriptor>> = {
  PREPARE_FOR_SUBMISSION: { en: "Prepare for submission", zh: "准备提交", tone: "plain" },
  READY_FOR_REVIEW: { en: "Ready for review", zh: "待送审", tone: "plain" },
  WAITING_FOR_REVIEW: {
    en: "Waiting for review",
    zh: "等待审核",
    tone: "plain",
    note: { en: "Submitted; waiting for App Review", zh: "已提交，等待 App Store 审核" },
  },
  IN_REVIEW: {
    en: "In review",
    zh: "审核中",
    tone: "plain",
    note: { en: "App Review started", zh: "App Store 已开始审核" },
  },
  DEVELOPER_REJECTED: {
    en: "Withdrawn from review",
    zh: "已撤回审核",
    tone: "plain",
    note: { en: "Withdrawn by developer", zh: "开发者主动撤回" },
  },
  REJECTED: {
    en: "App Review rejected",
    zh: "审核被拒",
    tone: "bad",
    note: { en: "Run review_messages to read Apple's feedback", zh: "可用 review_messages 查看拒审原因" },
  },
  METADATA_REJECTED: {
    en: "Metadata rejected",
    zh: "元数据被拒",
    tone: "bad",
    note: {
      en: "Listing rejected; the build can stay. Run review_messages to read why",
      zh: "商品信息被拒，构建包可保留；可用 review_messages 查看原因",
    },
  },
  INVALID_BINARY: {
    en: "Invalid binary",
    zh: "构建包无效",
    tone: "bad",
    note: { en: "Apple refused the build; upload a new one", zh: "苹果拒绝了该构建包，请重新上传" },
  },
  PENDING_DEVELOPER_RELEASE: {
    en: "Approved · ready to release",
    zh: "审核通过 · 待手动发布",
    tone: "good",
    note: { en: "Waiting for you to release it", zh: "已过审，等待手动发布" },
  },
  PENDING_APPLE_RELEASE: {
    en: "Approved · scheduled release",
    zh: "审核通过 · 待定时发布",
    tone: "good",
    note: { en: "Apple will release it on its scheduled date", zh: "已过审，苹果将按预定时间发布" },
  },
  PROCESSING_FOR_DISTRIBUTION: {
    en: "Processing for distribution",
    zh: "发布处理中",
    tone: "good",
    note: { en: "Approved; being published to the App Store", zh: "已过审，正在发布到 App Store" },
  },
  READY_FOR_DISTRIBUTION: { en: "Live on the App Store", zh: "已上架 App Store", tone: "good" },
  READY_FOR_SALE: { en: "Live on the App Store", zh: "已上架 App Store", tone: "good" },
  PREORDER_READY_FOR_SALE: { en: "Pre-order live", zh: "已开启预订", tone: "good" },
  WAITING_FOR_EXPORT_COMPLIANCE: {
    en: "Export compliance needed",
    zh: "待填写出口合规",
    tone: "bad",
    note: { en: "Waiting for export compliance answers", zh: "等待完成出口合规声明" },
  },
  PENDING_CONTRACT: { en: "Pending contract", zh: "待签署协议", tone: "bad" },
  REMOVED_FROM_SALE: { en: "Removed from sale", zh: "已下架", tone: "plain" },
  DEVELOPER_REMOVED_FROM_SALE: { en: "Removed from sale", zh: "已下架", tone: "plain" },
  REPLACED_WITH_NEW_VERSION: { en: "Replaced by new version", zh: "已被新版本替代", tone: "plain" },
};

const APP_STORE_BUILD_STATES: Readonly<Record<string, StateDescriptor>> = {
  COMPLETE: {
    en: "Build processed",
    zh: "构建已处理完成",
    tone: "good",
    note: { en: "Ready to attach to an App Store version", zh: "已可关联到 App Store 版本" },
  },
  FAILED: {
    en: "Build upload failed",
    zh: "构建上传失败",
    tone: "bad",
    note: { en: "Apple could not process the upload; read the reason in App Store Connect", zh: "苹果无法处理该构建，请在 App Store Connect 查看原因" },
  },
  PROCESSING: { en: "Processing build", zh: "构建处理中", tone: "plain" },
  AWAITING_UPLOAD: { en: "Awaiting build upload", zh: "等待构建上传", tone: "plain" },
};

const APP_STORE_BETA_STATES: Readonly<Record<string, StateDescriptor>> = {
  BETA_APPROVED: { en: "TestFlight approved", zh: "TestFlight 审核通过", tone: "good" },
  IN_BETA_TESTING: { en: "Live on TestFlight", zh: "TestFlight 测试中", tone: "good" },
  READY_FOR_BETA_TESTING: { en: "Ready for TestFlight testing", zh: "已可开始 TestFlight 测试", tone: "good" },
  WAITING_FOR_BETA_REVIEW: { en: "Waiting for TestFlight review", zh: "等待 TestFlight 审核", tone: "plain" },
  IN_BETA_REVIEW: { en: "In TestFlight review", zh: "TestFlight 审核中", tone: "plain" },
  READY_FOR_BETA_SUBMISSION: { en: "Ready for TestFlight submission", zh: "待提交 TestFlight", tone: "plain" },
  BETA_REJECTED: { en: "TestFlight rejected", zh: "TestFlight 审核被拒", tone: "bad" },
  EXPIRED: { en: "TestFlight build expired", zh: "TestFlight 构建已过期", tone: "bad" },
  MISSING_EXPORT_COMPLIANCE: { en: "Export compliance needed", zh: "待填写出口合规", tone: "bad" },
};

const APP_STORE_COMMERCE_STATES: Readonly<Record<string, StateDescriptor>> = {
  APPROVED: { en: "Approved", zh: "审核通过", tone: "good" },
  WAITING_FOR_REVIEW: { en: "Waiting for review", zh: "等待审核", tone: "plain" },
  IN_REVIEW: { en: "In review", zh: "审核中", tone: "plain" },
  SUBMITTED: { en: "Submitted", zh: "已提交", tone: "plain" },
  READY_TO_SUBMIT: { en: "Ready to submit", zh: "待提交", tone: "plain" },
  REJECTED: { en: "Rejected", zh: "审核被拒", tone: "bad" },
  DEVELOPER_ACTION_NEEDED: { en: "Action needed", zh: "需要开发者处理", tone: "bad" },
  MISSING_METADATA: { en: "Missing metadata", zh: "缺少商品信息", tone: "bad" },
  REMOVED_FROM_SALE: { en: "Removed from sale", zh: "已下架", tone: "plain" },
  DEVELOPER_REMOVED_FROM_SALE: { en: "Removed from sale", zh: "已下架", tone: "plain" },
};

function describeState(table: Readonly<Record<string, StateDescriptor>>, code: string): StateDescriptor {
  const known = table[code];
  if (known) return known;
  const label = humanizeToken(code);
  return { en: label, zh: label, tone: "plain" };
}

function combineTransitionNote(previous: StateDescriptor | undefined, note: EventCardWords | undefined): EventCardWords | undefined {
  if (note && previous) {
    return {
      en: `${note.en} · From ${previous.en}`,
      zh: `${note.zh} · 原状态：${previous.zh}`,
    };
  }
  if (note) return note;
  if (previous) {
    return {
      en: `From ${previous.en}`,
      zh: `原状态：${previous.zh}`,
    };
  }
  return undefined;
}

export type AppStoreConnectCardInput =
  | { kind: "version"; app?: string; previous?: string; next: string; url?: string }
  | { kind: "build"; app?: string; next: string; url?: string }
  | { kind: "beta"; app?: string; previous?: string; next: string; url?: string }
  | { kind: "feedback"; app?: string; feedbackKind: "crash" | "screenshot"; url?: string }
  | { kind: "commerce"; app?: string; productKind: "subscription" | "inAppPurchase"; previous?: string; next: string; productId?: string; url?: string };

/** Builds a bilingual, semantic `EventCard` for any App Store Connect webhook or commerce event. */
export function appStoreConnectEventCard(input: AppStoreConnectCardInput): EventCard {
  const url = safeHttpsUrl(input.url);
  const link = url ? { url, label: openInLabel("App Store Connect") } : undefined;
  const appMeta = input.app && input.app !== "app" ? [same(input.app)] : [];

  const stateCard = (
    table: Readonly<Record<string, StateDescriptor>>,
    nextCode: string,
    previousCode: string | undefined,
    extraMeta: EventCardWords[],
    titlePrefix?: EventCardWords,
  ): EventCard => {
    const next = describeState(table, nextCode);
    const previous = previousCode ? describeState(table, previousCode) : undefined;
    const note = combineTransitionNote(previous, next.note);
    return {
      tone: next.tone,
      provider: "appstoreconnect",
      title: titlePrefix
        ? { en: `${titlePrefix.en} · ${next.en}`, zh: `${titlePrefix.zh} · ${next.zh}` }
        : { en: next.en, zh: next.zh },
      ...(note ? { note } : {}),
      meta: [...appMeta, ...extraMeta],
      ...(link ? { link } : {}),
    };
  };

  if (input.kind === "version") {
    return stateCard(APP_STORE_VERSION_STATES, input.next, input.previous, [{ en: "App Store version", zh: "App Store 版本" }]);
  }
  if (input.kind === "build") {
    return stateCard(APP_STORE_BUILD_STATES, input.next, undefined, [{ en: "Build upload", zh: "构建上传" }]);
  }
  if (input.kind === "beta") {
    return stateCard(APP_STORE_BETA_STATES, input.next, input.previous, [{ en: "TestFlight external build", zh: "TestFlight 外部测试" }]);
  }
  if (input.kind === "feedback") {
    const isCrash = input.feedbackKind === "crash";
    return {
      tone: isCrash ? "bad" : "plain",
      provider: "appstoreconnect",
      title: isCrash
        ? { en: "TestFlight crash feedback", zh: "收到 TestFlight 崩溃反馈" }
        : { en: "TestFlight screenshot feedback", zh: "收到 TestFlight 截图反馈" },
      meta: [...appMeta, { en: "TestFlight", zh: "TestFlight" }],
      ...(link ? { link } : {}),
    };
  }

  const kindLabel = input.productKind === "subscription"
    ? { en: "Subscription", zh: "订阅商品" }
    : { en: "In-app purchase", zh: "内购商品" };
  return stateCard(
    APP_STORE_COMMERCE_STATES,
    input.next,
    input.previous,
    input.productId ? [same(`ID ${input.productId}`)] : [],
    kindLabel,
  );
}

/* ── Generic connector EventCard builder ────────────────────────────────── */

const GOOD_FEATURES = new Set(["succeeded", "resolved", "issue.resolved", "closed"]);
const BAD_FEATURES = new Set(["failed", "fired", "firing", "triggered", "alert", "issue.regressed", "issue.created"]);

function stripLeadingStatusEmoji(title: string): string {
  return title.replace(/^(?:✅|🔴|🟢|🟡|⚠️|❌)\s*/u, "").trim();
}

function inferTone(feature: string | undefined, title: string): EventCard["tone"] {
  if (feature) {
    if (GOOD_FEATURES.has(feature)) return "good";
    if (BAD_FEATURES.has(feature)) return "bad";
  }
  const lower = title.toLowerCase();
  if (/^(?:✅|resolved\b)/u.test(lower) || /\b(?:succeeded|passed|ready|deployed|merged|resolved|approved|complete)\b/u.test(lower)) {
    if (!/\b(?:failed|error|rejected|unresolved|not ready)\b/u.test(lower)) return "good";
  }
  if (/^(?:🔴|❌|fired\b|firing\b|critical\b)/u.test(lower) || /\b(?:failed|failure|error|crashed|rejected|triggered|critical|alert)\b/u.test(lower)) {
    return "bad";
  }
  return "plain";
}

const FENCED_BLOCK = /^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1$/u;
const INLINE_KEY_VALUE = /^[A-Za-z][A-Za-z0-9 _-]{0,24}:\s+\S[^\n\r\u2028\u2029]*$/u;
const INLINE_CODE_FACT = /^`[^`\n]{1,160}`$/u;
const INLINE_BY_FACT = /^By\s+\S[^\n\r\u2028\u2029]*$/u;

function isInlineTransitionFact(detail: string): boolean {
  if (detail.includes(".") || detail.includes("\n")) return false;
  for (let arrowIdx = detail.indexOf("→"); arrowIdx !== -1; arrowIdx = detail.indexOf("→", arrowIdx + 1)) {
    const leftRaw = detail.slice(0, arrowIdx);
    const rightRaw = detail.slice(arrowIdx + 1);
    const left = leftRaw.trimEnd();
    const right = rightRaw.trimStart();
    if (
      left.length > 0 && left.length < leftRaw.length && left.length <= 60 &&
      right.length > 0 && right.length < rightRaw.length && right.length <= 60
    ) {
      return true;
    }
  }
  return false;
}

function isInlineFact(detail: string): boolean {
  if (detail.length === 0 || detail.length > 120) return false;
  return (
    INLINE_KEY_VALUE.test(detail) ||
    INLINE_CODE_FACT.test(detail) ||
    INLINE_BY_FACT.test(detail) ||
    isInlineTransitionFact(detail)
  );
}

function cleanInlineFact(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith("`") && trimmed.endsWith("`") && trimmed.length > 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export interface GenericConnectorCardInput {
  readonly providerId?: string;
  readonly providerLabel: string;
  readonly feature?: string;
  readonly title: string;
  readonly url?: string;
  readonly details?: readonly (string | undefined)[];
  readonly excerpt?: string;
}

/** Builds a clean unified `EventCard` for any inbound connector event. */
export function genericConnectorEventCard(input: GenericConnectorCardInput): EventCard {
  const providerParts = input.providerLabel.split(" · ").map((part) => part.trim()).filter(Boolean);
  const baseProvider = providerParts[0] || (input.providerId ? PROVIDER_NAMES.get(input.providerId) : undefined) || "App";
  const sourceParts = providerParts.slice(1);
  const rawTitle = stripLeadingStatusEmoji(input.title.trim());
  const titleText = capitalizeSentence(rawTitle) || baseProvider;
  const tone = inferTone(input.feature, input.title);
  const url = safeHttpsUrl(input.url);
  const linkLabel = openInLabel(PROVIDER_NAMES.get(input.providerId ?? "") ?? baseProvider);

  const meta: EventCardWords[] = [];
  for (const part of sourceParts) {
    if (part && part.toLowerCase() !== "app" && part.toLowerCase() !== "issue" && part.toLowerCase() !== "project" && part.toLowerCase() !== "repository" && part.toLowerCase() !== "deployment" && part.toLowerCase() !== "pipeline" && part.toLowerCase() !== "site" && part.toLowerCase() !== "incident") {
      meta.push(same(part));
    }
  }

  let noteText: string | undefined;
  const excerptParts: string[] = [];
  if (input.excerpt?.trim()) excerptParts.push(input.excerpt.trim());

  const bulletLines: string[] = [];
  for (const rawDetail of input.details ?? []) {
    const detail = rawDetail?.trim();
    if (!detail) continue;
    const fenced = FENCED_BLOCK.exec(detail);
    if (fenced) {
      const inner = fenced[2]?.trim();
      if (inner) excerptParts.push(inner);
      continue;
    }
    if (detail.startsWith("- ")) {
      bulletLines.push(detail);
      continue;
    }
    if (detail.length <= 120 && meta.length < 4 && isInlineFact(detail)) {
      meta.push(same(cleanInlineFact(detail)));
      continue;
    }
    if (!noteText) {
      noteText = detail;
    } else if (meta.length < 4 && detail.length <= 100) {
      meta.push(same(detail));
    } else {
      excerptParts.push(detail);
    }
  }
  if (bulletLines.length > 0) {
    excerptParts.push(bulletLines.join("\n"));
  }
  if (meta.length === 0 && !url && baseProvider) {
    meta.push(same(baseProvider));
  }

  const excerpt = excerptParts.join("\n\n").trim().slice(0, 1_200);
  const provider = input.providerId && /^[a-z0-9-]{1,64}$/u.test(input.providerId) ? input.providerId : undefined;

  return {
    tone,
    ...(provider ? { provider } : {}),
    title: same(titleText),
    ...(noteText ? { note: same(noteText) } : {}),
    ...(excerpt ? { excerpt } : {}),
    meta,
    ...(url ? { link: { url, label: linkLabel } } : {}),
  };
}

/* ── Legacy text-only event message fallback parser ─────────────────────── */

const LEGACY_EVENT_HEAD = /^\*\*([^*\n]{1,120})\*\*(?:\s+—\s+(\S[^\n\r\u2028\u2029]*))?$/u;
const LEGACY_SKIP_PROVIDERS = new Set(["github", "stripe", "gmail"]);
const ASC_VERSION_TITLE = /^Version state (?:([A-Z][A-Z0-9_]*) → )?([A-Z][A-Z0-9_]*)$/u;
const ASC_BUILD_TITLE = /^Build upload ([A-Z][A-Z0-9_]*)$/u;
const ASC_BETA_TITLE = /^TestFlight external build state (?:([A-Z][A-Z0-9_]*) → )?([A-Z][A-Z0-9_]*)$/u;
const ASC_FEEDBACK_TITLE = /^TestFlight (crash|screenshot) feedback received$/u;
const ASC_COMMERCE_TITLE = /^(subscription|inAppPurchase) review state ([A-Z][A-Z0-9_]*) → ([A-Z][A-Z0-9_]*)$/u;
const ASC_PRODUCT_ID = /^Apple product id:\s*([A-Za-z0-9-]+)\./u;

function splitLegacyDetails(lines: readonly string[]): { details: string[]; excerpt?: string } {
  const details: string[] = [];
  const excerptBlocks: string[] = [];
  let inFence: string | null = null;
  let fenceLines: string[] = [];
  for (const line of lines) {
    if (inFence !== null) {
      if (line.trim() === inFence) {
        const block = fenceLines.join("\n").trim();
        if (block) excerptBlocks.push(block);
        inFence = null;
        fenceLines = [];
      } else {
        fenceLines.push(line);
      }
      continue;
    }
    const open = /^(`{3,}|~{3,})[^\n]*$/u.exec(line.trim());
    if (open) {
      inFence = open[1]!;
      fenceLines = [];
      continue;
    }
    const trimmed = line.trim();
    if (trimmed) details.push(trimmed);
  }
  if (inFence !== null && fenceLines.length > 0) {
    const block = fenceLines.join("\n").trim();
    if (block) excerptBlocks.push(block);
  }
  const excerpt = excerptBlocks.join("\n\n").trim();
  return { details, ...(excerpt ? { excerpt } : {}) };
}

/**
 * Parses a historical `eventMessage()` text body from an App sender (posted before
 * `xmatrixEventCard` metadata existed) into the same unified `EventCard`.
 * Returns `undefined` for non-event prose or providers with their own dedicated cards.
 */
export function legacyConnectorEventCard(senderId: string | undefined, body: string): EventCard | undefined {
  const providerId = senderId?.startsWith("app:") ? senderId.slice(4) : undefined;
  if (!providerId || LEGACY_SKIP_PROVIDERS.has(providerId)) return undefined;
  const lines = body.replace(/\r\n/gu, "\n").trim().split("\n");
  const head = LEGACY_EVENT_HEAD.exec(lines[0]?.trim() ?? "");
  if (!head) return undefined;
  const providerLabel = head[1]!.trim();
  const title = head[2]?.trim() ?? "";
  let index = 1;
  let url: string | undefined;
  if (lines[index] && safeHttpsUrl(lines[index])) {
    url = lines[index]!.trim();
    index += 1;
  }
  const { details, excerpt } = splitLegacyDetails(lines.slice(index));

  if (providerId === "appstoreconnect") {
    const app = providerLabel.split(" · ").slice(1).join(" · ").trim() || undefined;
    const versionMatch = ASC_VERSION_TITLE.exec(title);
    if (versionMatch) {
      return appStoreConnectEventCard({
        kind: "version",
        ...(app ? { app } : {}),
        ...(versionMatch[1] ? { previous: versionMatch[1] } : {}),
        next: versionMatch[2]!,
        ...(url ? { url } : {}),
      });
    }
    const buildMatch = ASC_BUILD_TITLE.exec(title);
    if (buildMatch) {
      return appStoreConnectEventCard({ kind: "build", ...(app ? { app } : {}), next: buildMatch[1]!, ...(url ? { url } : {}) });
    }
    const betaMatch = ASC_BETA_TITLE.exec(title);
    if (betaMatch) {
      return appStoreConnectEventCard({
        kind: "beta",
        ...(app ? { app } : {}),
        ...(betaMatch[1] ? { previous: betaMatch[1] } : {}),
        next: betaMatch[2]!,
        ...(url ? { url } : {}),
      });
    }
    const feedbackMatch = ASC_FEEDBACK_TITLE.exec(title);
    if (feedbackMatch) {
      return appStoreConnectEventCard({
        kind: "feedback",
        ...(app ? { app } : {}),
        feedbackKind: feedbackMatch[1] as "crash" | "screenshot",
        ...(url ? { url } : {}),
      });
    }
    const commerceMatch = ASC_COMMERCE_TITLE.exec(title);
    if (commerceMatch) {
      const productId = details.map((d) => ASC_PRODUCT_ID.exec(d)?.[1]).find(Boolean);
      return appStoreConnectEventCard({
        kind: "commerce",
        ...(app ? { app } : {}),
        productKind: commerceMatch[1] as "subscription" | "inAppPurchase",
        previous: commerceMatch[2]!,
        next: commerceMatch[3]!,
        ...(productId ? { productId } : {}),
        ...(url ? { url } : {}),
      });
    }
  }

  return genericConnectorEventCard({
    providerId,
    providerLabel,
    title,
    ...(url ? { url } : {}),
    details,
    ...(excerpt ? { excerpt } : {}),
  });
}
