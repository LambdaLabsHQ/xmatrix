/**
 * Public, vendor-neutral contract for Built-in Document AI:
 *   1. Hub <-> Private AI Gateway (`XMatrix-AI-Protocol: 2`, HTTP/SSE)
 *   2. Hub <-> Dual-Pool AI Credit Ledger (`DocAiLedger`: reserve / finalize)
 *   3. Web <-> Hub Built-in Document AI API (`/api/spaces/:spaceId/doc-ai/*`)
 *
 * No upstream provider names, internal model mappings, or credit multipliers
 * ever cross this public boundary.
 */

import { filterOperationalMentions } from "./operational-mention-context.js";

export const XMATRIX_AI_PROTOCOL_HEADER = "XMatrix-AI-Protocol";
export const XMATRIX_AI_PROTOCOL_VERSION = "2";
export const XMATRIX_AI_SIGNATURE_HEADER = "XMatrix-AI-Signature";
export const XMATRIX_AI_HMAC_TIMESTAMP_HEADER = "x-xmatrix-ai-timestamp";
export const XMATRIX_AI_HMAC_SIGNATURE_HEADER = "x-xmatrix-ai-signature";

export const DOC_AI_GATEWAY_CAPABILITIES_PATH = "/v1/capabilities";
export const DOC_AI_GATEWAY_STREAM_PATH = "/v1/doc-ai/stream";

export const DOC_AI_TIERS = ["auto", "select"] as const;
export type DocAiCreditTier = (typeof DOC_AI_TIERS)[number];

export const DOC_AI_PLANS = ["free", "pro", "business"] as const;
export type DocAiPlan = (typeof DOC_AI_PLANS)[number];

export const DOC_AI_POOLS = ["trial", "standard", "select", "space_shared"] as const;
export type DocAiCreditPool = (typeof DOC_AI_POOLS)[number];

export const DOC_AI_TASK_KINDS = [
  "doc_chat",
  "doc_edit",
  "channel_summary",
  "search_qa",
  "connector_action",
  "setup_guide",
] as const;
export type DocAiTaskKind = (typeof DOC_AI_TASK_KINDS)[number];

export const DOC_AI_SELECTION_ACTIONS = [
  "rewrite",
  "expand",
  "summarize",
  "translate",
  "custom",
] as const;
export type DocAiSelectionAction = (typeof DOC_AI_SELECTION_ACTIONS)[number];

export const DOC_AI_MAX_SELECTION_CHARS = 12_000;
export const DOC_AI_MAX_CUSTOM_SELECTION_PROMPT_CHARS = 2_000;

/** Hub-authored messageKind for Flow-native xMatrix AI replies (skips post-commit re-trigger). */
export const XMATRIX_AI_REPLY_MESSAGE_KIND = "xmatrix.system.ai-reply";

const XMATRIX_AI_MENTION_RE = /[@＠]xmatrix(?:-ai)?(?![A-Za-z0-9_:-])/giu;

/** True when `body` contains an operational `@xmatrix` or `@xmatrix-ai` mention outside code/links. */
export function hasXMatrixAiMention(body: string): boolean {
  if (!body || (!body.includes("@") && !body.includes("＠"))) return false;
  const matches: Array<{ start: number; end: number }> = [];
  XMATRIX_AI_MENTION_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = XMATRIX_AI_MENTION_RE.exec(body)) !== null) {
    matches.push({ start: match.index, end: match.index + match[0].length });
  }
  return filterOperationalMentions(body, matches).length > 0;
}

const HARNESS_PRODUCT_NAME_RE = /\b(?:claude\s+code|vs\s*code|visual\s+studio\s+code|opencode)\b/giu;

const BUSINESS_INTENT_RE = new RegExp(
  [
    "\\bpage:[a-z0-9_-]+\\b",
    "https?:\\/\\/github\\.com\\/[^\\s]+",
    "\\b[A-Za-z0-9_.-]+\\/[A-Za-z0-9_.-]+\\b",
    "\\b(page|pages|doc|docs|document|documents|memory|knowledge|summary|summarize|recap|search|query|read|edit|patch|rewrite|draft|analyze|repo|repository|readme|codebase|source\\s+code|file|files|commit|branch|pull\\s+request|issue|issues|ticket|tickets|invoice|invoices|emails?|messages?|events?|meetings?|page_read|github_repo_read|connector_read)\\b",
    "\\b(?:read|edit|fix|review|search|write|inspect|check)\\s+(?:the\\s+|my\\s+|our\\s+)?code\\b",
    "(定价|价格|文档|页面|知识库|记忆页|总结|整理|汇总|改写|编辑|检索|搜索|读取|读一下|读仓|读代码|读文档|仓库|源码|代码|提交|拉取请求|工单|账单报表|邮件|日程)",
    "(?:查一下|查询|看下|看看)[^，。！？\\n]{0,12}(?:页|文档|仓库|代码|源码|邮件|消息|日程|工单|账单|PR|issue|repo|readme)",
  ].join("|"),
  "iu",
);

const SETUP_INTENT_RE = new RegExp(
  [
    "\\b(connect|setup|set\\s+up|configure|config|install|onboarding|onboard|link|bind|sign\\s+in|login|auth|authorize|secret|secrets|api\\s+key|token|machine|laptop|computer|desktop\\s+app|cli|daemon|harness|status|readiness|inspect\\s+space|what\\s+can\\s+(?:you|xmatrix)\\s+do|who\\s+are\\s+you|how\\s+do\\s+i|how\\s+to\\s+(?:use|connect|setup|set\\s+up|install|configure)|getting\\s+started|help\\s+me\\s+set|capabilities)\\b",
    "(连接|接入|绑定|配置|安装|设置|开启|启用|登录|授权|密钥|秘钥|凭据|电脑|本机|机器|客户端|桌面|状态|检查.*状态|查一下.*状态|还缺什么|怎么用|怎么配|如何配置|如何连接|如何接入|新手|引导|上手|支持哪些|有什么功能|能做什么|能干什么|能干嘛|可以做什么|可以干什么|你是谁|介绍一下)",
  ].join("|"),
  "iu",
);

/**
 * Classifies a Flow message for xMatrix AI into zero-credit `setup_guide` vs
 * billed `business`. Fail-closed toward `business`: an explicit mention decides
 * who answers, never whether the turn is billed; only pure setup/onboarding/
 * readiness requests with no business doc/repo/connector intent enter
 * `setup_guide` (where tools are additionally hard-locked to setup-only).
 */
export function classifyXMatrixAiFlowMode(body: string): "setup_guide" | "business" {
  const cleaned = body.replace(XMATRIX_AI_MENTION_RE, " ").trim();
  if (!cleaned) return "setup_guide";
  const withoutHarnessNames = cleaned.replace(HARNESS_PRODUCT_NAME_RE, " ");
  if (BUSINESS_INTENT_RE.test(withoutHarnessNames)) return "business";
  if (SETUP_INTENT_RE.test(cleaned)) return "setup_guide";
  return "business";
}

const EXPLICIT_ASSISTANT_REQUEST_RE = new RegExp(
  [
    "(?:帮我|请帮|麻烦帮|能不能帮|可以帮|帮查|帮看|帮读|帮写|帮总结|帮整理|帮分析|帮生成|请读|请查|请总结|请整理)",
    "\\b(?:help\\s+me|can\\s+you|could\\s+you|would\\s+you|please)\\s+(?:read|check|search|summarize|list|review|inspect|find|fetch|query|look\\s+up|open|connect|install|setup|set\\s+up|configure|write|draft|explain)\\b",
    "^\\s*(?:connect|install|setup|set\\s+up)\\b[^.!?\\n]{0,40}\\b(?:and|then)\\s+(?:read|check|search|summarize|list|review|inspect)\\b",
  ].join("|"),
  "iu",
);

/**
 * Decides whether an UNMENTIONED message in a zero-Worker ordinary Flow should
 * be auto-assisted by xMatrix AI.
 *
 * Plain notes, declarative status updates, and human-to-human acknowledgements
 * (e.g. "今天例会改到三点。", "谢谢，已收到。", "GitHub 仓库已连接。",
 * "文档状态已更新。", "Project status update: docs are ready.") return `false`
 * so ordinary Flows stay quiet and never charge AI Credits unexpectedly.
 * Explicit setup/capability questions (free `setup_guide`) and direct help
 * requests with explicit action verbs targeting business docs/repos/connectors
 * (which then hit the billed `business` credit gate) return `true`.
 */
export function shouldAutoAssistOrdinaryFlowMessage(body: string): boolean {
  const cleaned = body.replace(XMATRIX_AI_MENTION_RE, " ").trim();
  if (!cleaned) return false;
  if (classifyXMatrixAiFlowMode(cleaned) === "setup_guide") return true;
  const withoutHarnessNames = cleaned.replace(HARNESS_PRODUCT_NAME_RE, " ");
  if (!BUSINESS_INTENT_RE.test(withoutHarnessNames)) return false;
  return EXPLICIT_ASSISTANT_REQUEST_RE.test(cleaned);
}

export const DOC_AI_RESERVATION_OUTCOMES = [
  "completed",
  "failed_refundable",
  "aborted_ambiguous",
] as const;
export type DocAiReservationOutcome = (typeof DOC_AI_RESERVATION_OUTCOMES)[number];

export type DocAiCreditErrorCode =
  | "ai_trial_exhausted"
  | "ai_business_required"
  | "ai_credits_exhausted";

export const DOC_AI_STOP_REASONS = [
  "end_turn",
  "tool_use",
  "max_tokens",
  "budget_cap",
] as const;
export type DocAiStopReason = (typeof DOC_AI_STOP_REASONS)[number];

/** Default per-turn reservation hard caps (prevents tool-loop credit drain). */
export const DOC_AI_DEFAULT_MAX_TASK_CREDITS: Readonly<Record<DocAiCreditTier, number>> = {
  auto: 50,
  select: 150,
};
export const DOC_AI_HARD_MAX_TASK_CREDITS = 500;
export const DOC_AI_MAX_TOOL_STEPS = 8;
export const DOC_AI_MAX_PROMPT_CHARS = 32_000;
export const DOC_AI_MAX_HISTORY_MESSAGES = 24;

export interface DocAiCatalogModel {
  readonly id: string;
  readonly label: string;
  readonly creditHint?: string;
}

export interface DocAiGatewayCapabilities {
  readonly tiers: readonly DocAiCreditTier[];
  readonly selectModels: readonly DocAiCatalogModel[];
  readonly draining: boolean;
}

export interface DocAiGatewayToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

export interface DocAiGatewayToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: Record<string, unknown>;
  /** Opaque gateway state for this turn only. Never expose it to tools or the client. */
  readonly continuation?: string;
}

export type DocAiGatewayMessage =
  | { readonly role: "system" | "user" | "assistant"; readonly content: string }
  | {
    readonly role: "assistant";
    readonly content: string;
    readonly toolCalls: readonly DocAiGatewayToolCall[];
  }
  | {
    readonly role: "tool";
    readonly toolCallId: string;
    readonly toolName: string;
    readonly content: string;
    readonly isError?: boolean;
  };

export interface DocAiGatewayStreamRequest {
  readonly requestId: string;
  readonly idempotencyKey: string;
  readonly runRef: string;
  readonly spaceId: string;
  readonly spaceRef: string;
  readonly actorUserId: string;
  readonly accountRef: string;
  readonly plan: DocAiPlan;
  readonly tier: DocAiCreditTier;
  readonly modelId?: string;
  readonly modelHint?: string;
  readonly taskKind: DocAiTaskKind;
  readonly maxCreditsBudget: number;
  readonly budget: {
    readonly reservedCredits: number;
    readonly maxCredits: number;
    readonly pool: DocAiCreditPool;
  };
  readonly messages: readonly DocAiGatewayMessage[];
  readonly tools?: readonly DocAiGatewayToolDefinition[];
  readonly cacheKey?: string;
  readonly contextHints?: {
    readonly cacheKey?: string;
    readonly locale?: string;
    readonly stepIndex?: number;
  };
  readonly maxOutputTokens?: number;
}

export type DocAiGatewayEvent =
  | {
    readonly type: "start";
    readonly requestId: string;
    readonly tier: DocAiCreditTier;
    readonly catalogModelId: string;
    readonly priceVersion: string;
  }
  | {
    readonly type: "delta";
    readonly text: string;
  }
  | ({ readonly type: "tool_call" } & DocAiGatewayToolCall)
  | {
    readonly type: "done";
    readonly requestId: string;
    readonly stopReason: DocAiStopReason;
    readonly finishReason: string;
    readonly creditsCharged: number;
    readonly outcomeHint: "completed";
    readonly pool?: DocAiCreditPool;
    readonly priceVersion?: string;
    readonly usageSummary?: {
      readonly stepCount?: number;
      readonly cacheHit?: boolean;
    };
  }
  | {
    readonly type: "error";
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
    readonly creditsCharged: number;
    readonly outcomeHint: "failed_refundable" | "aborted_ambiguous";
  };

/** Shared contract between Hub Built-in Document AI and the Dual-Pool AI Credit Ledger. */
export interface DocAiReserveInput {
  readonly requestId: string;
  readonly commandId: string;
  readonly spaceId: string;
  readonly ownerUserId: string;
  readonly actorUserId: string;
  readonly tier: DocAiCreditTier;
  readonly reserveCredits: number;
  readonly maxTaskCapCredits: number;
  /** A default budget may use the remaining balance under the ledger lock. */
  readonly allowPartial?: boolean;
  readonly now?: string;
}

export interface DocAiReserveResult {
  readonly reservationId: string;
  /** A replay cannot authorize another inference or tool run. */
  readonly replayed?: true;
  readonly plan: DocAiPlan;
  readonly tier: DocAiCreditTier;
  readonly pool: DocAiCreditPool;
  readonly reservedCredits: number;
  readonly remainingCredits: number;
}

export interface DocAiFinalizeInput {
  readonly requestId: string;
  readonly spaceId: string;
  readonly reservationId: string;
  readonly actualCreditsCharged: number;
  readonly outcome: DocAiReservationOutcome;
  readonly now?: string;
}

export interface DocAiFinalizeResult {
  readonly settledCredits: number;
  readonly refundedCredits: number;
  readonly remainingCredits: number;
  readonly replayed: boolean;
}

export interface DocAiLedger {
  reserve(input: DocAiReserveInput): Promise<DocAiReserveResult>;
  finalize(input: DocAiFinalizeInput): Promise<DocAiFinalizeResult>;
}

/** Hub <-> Web Built-in Document AI status payload. */
export interface DocAiStatusResponse {
  readonly enabled: boolean;
  readonly draining: boolean;
  readonly tiers: readonly DocAiCreditTier[];
  readonly selectModels: readonly DocAiCatalogModel[];
  readonly defaultMaxTaskCredits: Readonly<Record<DocAiCreditTier, number>>;
  readonly maxToolSteps: number;
}

export interface DocAiTurnHistoryMessage {
  readonly role: "user" | "assistant";
  readonly content: string;
}

export interface DocAiSelectionEditRequest {
  readonly action: DocAiSelectionAction;
  readonly selectedText: string;
  readonly targetLocale?: string;
}

export interface DocAiTurnRequest {
  readonly prompt: string;
  readonly tier: DocAiCreditTier;
  readonly modelId?: string;
  readonly taskKind: DocAiTaskKind;
  readonly containerKind?: "page" | "channel";
  readonly pageId?: string;
  readonly channelId?: string;
  readonly maxCredits?: number;
  readonly locale?: string;
  readonly history: readonly DocAiTurnHistoryMessage[];
  readonly selectionEdit?: DocAiSelectionEditRequest;
}

export interface DocAiPageEditReceipt {
  readonly pageId: string;
  readonly sectionId?: string;
  readonly revision?: number;
}

export type DocAiTurnEvent =
  | {
    readonly type: "start";
    readonly requestId: string;
    readonly tier: DocAiCreditTier;
    readonly plan: DocAiPlan;
    readonly pool: DocAiCreditPool;
    readonly reservedCredits: number;
  }
  | {
    readonly type: "delta";
    readonly text: string;
  }
  | {
    readonly type: "tool_start";
    readonly callId: string;
    readonly name: string;
  }
  | {
    readonly type: "tool_result";
    readonly callId: string;
    readonly name: string;
    readonly ok: boolean;
    readonly summary: string;
  }
  | {
    readonly type: "done";
    readonly requestId: string;
    readonly stopReason: DocAiStopReason;
    readonly settledCredits: number;
    readonly refundedCredits: number;
    readonly remainingCredits: number;
    readonly toolCallsCount: number;
    readonly pageEdits: readonly DocAiPageEditReceipt[];
  }
  | {
    readonly type: "error";
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
    readonly settledCredits?: number;
    readonly refundedCredits?: number;
    readonly remainingCredits?: number;
  };

/** Whitelisted Built-in Document AI tool catalog exposed to the gateway. */
export const DOC_AI_TOOL_DEFINITIONS: readonly DocAiGatewayToolDefinition[] = [
  {
    name: "page_list",
    description: "List pages in the current Space (id, title, parentPageId, headRevision).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "page_search",
    description: "Search pages in the current Space by keyword query.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", minLength: 1, maxLength: 200 } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "page_read",
    description: "Read a page's markdown, outline, or a specific section in the current Space.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", minLength: 1, maxLength: 120 },
        sectionId: { type: "string", minLength: 1, maxLength: 200 },
        outlineOnly: { type: "boolean" },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "page_patch_section",
    description: "Read the page first for its baseRevision and sectionId. Replace one markdown section including the heading.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", minLength: 1, maxLength: 120 },
        baseRevision: { type: "integer", minimum: 1 },
        sectionId: { type: "string", minLength: 1, maxLength: 200 },
        body: { type: "string", minLength: 1, maxLength: 60000 },
      },
      required: ["pageId", "baseRevision", "sectionId", "body"],
      additionalProperties: false,
    },
  },
  {
    name: "page_create",
    description: "Create a new page in the current Space.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, maxLength: 200 },
        body: { type: "string", maxLength: 60000 },
        parentPageId: { type: "string", maxLength: 120 },
      },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    name: "channel_read_document",
    description: "Read visible blocks at the end of a Channel document in document order.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", minLength: 1, maxLength: 120 },
        limit: { type: "integer", minimum: 1, maximum: 40 },
      },
      required: ["channelId"],
      additionalProperties: false,
    },
  },
  {
    name: "channel_append_block",
    description: "Append Markdown to a Channel document, optionally under a specific block.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", minLength: 1, maxLength: 120 },
        body: { type: "string", minLength: 1, maxLength: 24000 },
        underBlockId: { type: "string", maxLength: 120 },
      },
      required: ["channelId", "body"],
      additionalProperties: false,
    },
  },
  {
    name: "connector_list",
    description: "List connected external apps available in the current Space.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "connector_read",
    description: "Run a read-only command against a connected app in the current Space (e.g. `@github:issue ...`).",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", minLength: 1, maxLength: 120 },
        command: { type: "string", minLength: 2, maxLength: 2000 },
      },
      required: ["channelId", "command"],
      additionalProperties: false,
    },
  },
  {
    name: "space_inspect_status",
    description: "Read-only Space readiness snapshot: online/offline machines, enabled/signed-out agents, connected app providers, and page count (no business content or secrets).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "settings_request_card",
    description:
      "Insert a native inline settings card in the current Channel so a Space admin or machine owner can connect an app, save a secret, or sign in a harness. " +
      "Every entry in `settings` MUST use a canonical address: connector:<app>/connect (e.g. connector:github/connect), connector:<app>/<field>, secret:<alias>, secret-access:<alias>, admission:<pageId>/<library>, or harness:<machine>/<harness>/sign-in.",
    inputSchema: {
      type: "object",
      properties: {
        settings: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: { type: "string", minLength: 3, maxLength: 200 },
        },
        reason: { type: "string", maxLength: 500 },
      },
      required: ["settings"],
      additionalProperties: false,
    },
  },
  {
    name: "github_repo_read",
    description: "Read a GitHub repository overview (README, markdown paths, open issues) or a specific file via the Space's GitHub App connection without starting a sandbox.",
    inputSchema: {
      type: "object",
      properties: {
        owner: { type: "string", minLength: 1, maxLength: 100 },
        repo: { type: "string", minLength: 1, maxLength: 120 },
        path: { type: "string", minLength: 1, maxLength: 400 },
        ref: { type: "string", minLength: 1, maxLength: 120 },
      },
      required: ["owner", "repo"],
      additionalProperties: false,
    },
  },
  {
    name: "dispatch_worker",
    description:
      "Hand off a heavy coding, debugging, or multi-step execution task in the current Channel to an available Worker AI via the Space's deterministic scheduler. " +
      "Never call this for light Q&A, setup guidance, or simple page/repo reads. If no enabled online Worker is available, returns a structured status so you can guide the user instead.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", minLength: 1, maxLength: 4000 },
        harness: { type: "string", minLength: 1, maxLength: 32 },
        machine: { type: "string", minLength: 1, maxLength: 128 },
        model: { type: "string", minLength: 1, maxLength: 80 },
        repo: { type: "string", minLength: 3, maxLength: 200 },
        reason: { type: "string", maxLength: 300 },
      },
      required: ["prompt"],
      additionalProperties: false,
    },
  },
];

const WORKER_HARNESS_RE = /^[a-z][a-z0-9_-]{0,31}$/iu;
const WORKER_MACHINE_RE = /^[\p{L}\p{N}._:-](?:[\p{L}\p{N} ._:-]{0,126}[\p{L}\p{N}._:-])?$/u;
const WORKER_MODEL_RE = /^[A-Za-z0-9._:/-]{1,80}$/u;
const WORKER_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u;
const FORBIDDEN_DISPATCH_HARNESSES = new Set(["xmatrix", "xmatrix-ai"]);

export interface ValidatedWorkerDispatchSpec {
  readonly harness: string;
  readonly machine?: string;
  readonly model?: string;
  readonly repo?: string;
  readonly prompt: string;
  readonly declarationLine: string;
  readonly body: string;
}

/** Validates and formats a single-target Worker handoff declaration, rejecting self-recursion or directive injection. */
export function buildWorkerDispatchSpec(input: {
  readonly harness: string;
  readonly machine?: string;
  readonly model?: string;
  readonly repo?: string;
  readonly prompt: string;
}): ValidatedWorkerDispatchSpec | string {
  const harness = input.harness.trim().toLowerCase();
  if (!WORKER_HARNESS_RE.test(harness) || FORBIDDEN_DISPATCH_HARNESSES.has(harness)) {
    return `Invalid worker harness \`${input.harness}\``;
  }
  const machine = input.machine?.trim();
  if (machine && !WORKER_MACHINE_RE.test(machine)) {
    return `Invalid worker machine \`${input.machine}\``;
  }
  const model = input.model?.trim();
  if (model && !WORKER_MODEL_RE.test(model)) {
    return `Invalid worker model \`${input.model}\``;
  }
  const repo = input.repo?.trim();
  if (repo && !WORKER_REPO_RE.test(repo)) {
    return `Invalid repository \`${input.repo}\` (expected owner/repo)`;
  }
  const prompt = input.prompt.trim();
  if (!prompt || prompt.length > 4_000) {
    return "prompt must be 1 to 4000 characters";
  }
  // Neutralize any operational @mentions inside `prompt` so only the validated
  // top-line declaration can trigger a Worker launch (prevents multi-summon injection).
  const safePrompt = neutralizeOperationalMentions(prompt);
  const parts = [`@${harness}`];
  if (machine) parts.push(machine.includes(" ") ? `machine:"${machine}"` : `machine:${machine}`);
  if (model) parts.push(`model:${model}`);
  if (repo) parts.push(`repo:${repo}`);
  const declarationLine = parts.join(" ");
  return {
    harness,
    ...(machine ? { machine } : {}),
    ...(model ? { model } : {}),
    ...(repo ? { repo } : {}),
    prompt: safePrompt,
    declarationLine,
    body: `${declarationLine}\n${safePrompt}`,
  };
}

const RAW_MENTION_RE = /(?<![A-Za-z0-9._%+-])[@＠][A-Za-z0-9_][A-Za-z0-9_:-]*/gu;

function neutralizeOperationalMentions(text: string): string {
  if (!text.includes("@") && !text.includes("＠")) return text;
  const matches: Array<{ start: number; end: number }> = [];
  RAW_MENTION_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = RAW_MENTION_RE.exec(text)) !== null) {
    matches.push({ start: match.index, end: match.index + match[0].length });
  }
  const operational = filterOperationalMentions(text, matches);
  if (operational.length === 0) return text;
  let result = "";
  let cursor = 0;
  for (const span of operational) {
    result += text.slice(cursor, span.start);
    result += `\`${text.slice(span.start, span.end)}\``;
    cursor = span.end;
  }
  result += text.slice(cursor);
  return result;
}

export const DOC_AI_TOOL_NAMES: ReadonlySet<string> = new Set(
  DOC_AI_TOOL_DEFINITIONS.map((tool) => tool.name),
);

/** Hard-isolated zero-credit tool allowlist for `setup_guide` mode. */
export const DOC_AI_SETUP_TOOL_NAMES: ReadonlySet<string> = new Set([
  "space_inspect_status",
  "settings_request_card",
]);

export const DOC_AI_SETUP_TOOL_DEFINITIONS: readonly DocAiGatewayToolDefinition[] =
  DOC_AI_TOOL_DEFINITIONS.filter((tool) => DOC_AI_SETUP_TOOL_NAMES.has(tool.name));

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function boundedString(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  return trimmed;
}

export function isDocAiCreditTier(value: unknown): value is DocAiCreditTier {
  return value === "auto" || value === "select";
}

export function isDocAiTaskKind(value: unknown): value is DocAiTaskKind {
  return typeof value === "string" && (DOC_AI_TASK_KINDS as readonly string[]).includes(value);
}

export function isDocAiSelectionAction(value: unknown): value is DocAiSelectionAction {
  return typeof value === "string" && (DOC_AI_SELECTION_ACTIONS as readonly string[]).includes(value);
}

export function isDocAiCreditPool(value: unknown): value is DocAiCreditPool {
  return typeof value === "string" && (DOC_AI_POOLS as readonly string[]).includes(value);
}

export function isDocAiStopReason(value: unknown): value is DocAiStopReason {
  return typeof value === "string" && (DOC_AI_STOP_REASONS as readonly string[]).includes(value);
}

export function parseDocAiTurnRequest(raw: unknown): DocAiTurnRequest | null {
  if (!isRecord(raw)) return null;
  let selectionEdit: DocAiSelectionEditRequest | undefined;
  if (raw.selectionEdit !== undefined) {
    if (!isRecord(raw.selectionEdit)) return null;
    if (!isDocAiSelectionAction(raw.selectionEdit.action)) return null;
    const selectedText = boundedString(raw.selectionEdit.selectedText, DOC_AI_MAX_SELECTION_CHARS);
    if (!selectedText) return null;
    const targetLocale = raw.selectionEdit.targetLocale === undefined
      ? undefined
      : boundedString(raw.selectionEdit.targetLocale, 32);
    if (raw.selectionEdit.targetLocale !== undefined && !targetLocale) return null;
    selectionEdit = {
      action: raw.selectionEdit.action,
      selectedText,
      ...(targetLocale ? { targetLocale } : {}),
    };
  }
  const rawPrompt = boundedString(
    raw.prompt,
    selectionEdit ? DOC_AI_MAX_CUSTOM_SELECTION_PROMPT_CHARS : DOC_AI_MAX_PROMPT_CHARS,
  );
  if (selectionEdit?.action === "custom" && !rawPrompt) return null;
  const prompt = rawPrompt ?? (selectionEdit && selectionEdit.action !== "custom" ? selectionEdit.action : null);
  if (!prompt) return null;
  const tier: DocAiCreditTier = raw.tier === undefined ? "auto" : isDocAiCreditTier(raw.tier) ? raw.tier : (null as never);
  if (!tier) return null;
  const modelId = raw.modelId === undefined ? undefined : boundedString(raw.modelId, 120);
  if (raw.modelId !== undefined && !modelId) return null;
  const containerKind = raw.containerKind === undefined
    ? undefined
    : raw.containerKind === "page" || raw.containerKind === "channel"
      ? raw.containerKind
      : null;
  if (containerKind === null) return null;
  const pageId = raw.pageId === undefined ? undefined : boundedString(raw.pageId, 120);
  if (raw.pageId !== undefined && !pageId) return null;
  const channelId = raw.channelId === undefined ? undefined : boundedString(raw.channelId, 120);
  if (raw.channelId !== undefined && !channelId) return null;
  const defaultTaskKind: DocAiTaskKind = selectionEdit
    ? "doc_edit"
    : containerKind === "channel"
      ? "channel_summary"
      : "doc_chat";
  const taskKind = raw.taskKind === undefined
    ? defaultTaskKind
    : isDocAiTaskKind(raw.taskKind)
      ? raw.taskKind
      : null;
  if (!taskKind) return null;
  // Selection edits are always billed `doc_edit` turns (never zero-credit `setup_guide`).
  if (selectionEdit && taskKind !== "doc_edit") return null;
  let maxCredits: number | undefined;
  if (raw.maxCredits !== undefined) {
    if (
      typeof raw.maxCredits !== "number"
      || !Number.isSafeInteger(raw.maxCredits)
      || raw.maxCredits < 1
      || raw.maxCredits > DOC_AI_HARD_MAX_TASK_CREDITS
    ) {
      return null;
    }
    maxCredits = raw.maxCredits;
  }
  const locale = raw.locale === undefined ? undefined : boundedString(raw.locale, 32);
  if (raw.locale !== undefined && !locale) return null;
  const history: DocAiTurnHistoryMessage[] = [];
  if (raw.history !== undefined) {
    if (!Array.isArray(raw.history) || raw.history.length > DOC_AI_MAX_HISTORY_MESSAGES) return null;
    for (const item of raw.history) {
      if (!isRecord(item)) return null;
      if (item.role !== "user" && item.role !== "assistant") return null;
      const content = boundedString(item.content, DOC_AI_MAX_PROMPT_CHARS);
      if (!content) return null;
      history.push({ role: item.role, content });
    }
  }
  return {
    prompt,
    tier,
    ...(modelId ? { modelId } : {}),
    taskKind,
    ...(containerKind ? { containerKind } : {}),
    ...(pageId ? { pageId } : {}),
    ...(channelId ? { channelId } : {}),
    ...(maxCredits !== undefined ? { maxCredits } : {}),
    ...(locale ? { locale } : {}),
    history,
    ...(selectionEdit ? { selectionEdit } : {}),
  };
}

export function parseDocAiGatewayCapabilities(raw: unknown): DocAiGatewayCapabilities | null {
  if (!isRecord(raw) || !Array.isArray(raw.tiers)) return null;
  const tiers = raw.tiers.filter(isDocAiCreditTier);
  if (tiers.length === 0) return null;
  const selectModels: DocAiCatalogModel[] = [];
  if (Array.isArray(raw.selectModels)) {
    for (const entry of raw.selectModels) {
      if (!isRecord(entry)) continue;
      const id = boundedString(entry.id, 120);
      const label = boundedString(entry.label, 120);
      if (!id || !label) continue;
      const creditHint = boundedString(entry.creditHint, 64);
      selectModels.push({ id, label, ...(creditHint ? { creditHint } : {}) });
    }
  }
  return {
    tiers,
    selectModels,
    draining: raw.draining === true,
  };
}

/** Allowlisted parser for one gateway SSE event payload (`event: <name>` + JSON data). */
export function parseDocAiGatewayEvent(eventName: string, raw: unknown): DocAiGatewayEvent | null {
  if (!isRecord(raw)) return null;
  const kind = eventName || (typeof raw.type === "string" ? raw.type : "");
  if (kind === "start") {
    const requestId = boundedString(raw.requestId, 160);
    const tier = isDocAiCreditTier(raw.tier) ? raw.tier : null;
    const catalogModelId = boundedString(raw.catalogModelId, 120) ?? "auto";
    const priceVersion = boundedString(raw.priceVersion, 64) ?? "v1";
    if (!requestId || !tier) return null;
    return { type: "start", requestId, tier, catalogModelId, priceVersion };
  }
  if (kind === "delta") {
    if (typeof raw.text !== "string") return null;
    return { type: "delta", text: raw.text };
  }
  if (kind === "tool_call") {
    const id = boundedString(raw.id, 120);
    const name = boundedString(raw.name, 80);
    if (!id || !name) return null;
    const args = isRecord(raw.arguments) ? raw.arguments : {};
    const continuation = raw.continuation;
    if (continuation !== undefined && (typeof continuation !== "string" || continuation.length > 32_768
      || !/^[A-Za-z0-9+/_-]+={0,2}$/u.test(continuation))) return null;
    return { type: "tool_call", id, name, arguments: args, ...(continuation ? { continuation } : {}) };
  }
  if (kind === "done") {
    const requestId = boundedString(raw.requestId, 160) ?? "";
    const creditsCharged = typeof raw.creditsCharged === "number"
      && Number.isSafeInteger(raw.creditsCharged)
      && raw.creditsCharged >= 0
      ? raw.creditsCharged
      : null;
    if (creditsCharged === null) return null;
    const rawStop = typeof raw.stopReason === "string" ? raw.stopReason : raw.finishReason;
    const stopReason: DocAiStopReason = isDocAiStopReason(rawStop) ? rawStop : "end_turn";
    const finishReason = boundedString(raw.finishReason, 64) ?? stopReason;
    const pool = isDocAiCreditPool(raw.pool) ? raw.pool : undefined;
    const priceVersion = boundedString(raw.priceVersion, 64);
    const usage = isRecord(raw.usageSummary)
      ? {
        ...(typeof raw.usageSummary.stepCount === "number" && Number.isSafeInteger(raw.usageSummary.stepCount)
          ? { stepCount: raw.usageSummary.stepCount }
          : {}),
        ...(typeof raw.usageSummary.cacheHit === "boolean" ? { cacheHit: raw.usageSummary.cacheHit } : {}),
      }
      : undefined;
    return {
      type: "done",
      requestId,
      stopReason,
      finishReason,
      creditsCharged,
      outcomeHint: "completed",
      ...(pool ? { pool } : {}),
      ...(priceVersion ? { priceVersion } : {}),
      ...(usage ? { usageSummary: usage } : {}),
    };
  }
  if (kind === "error") {
    const code = boundedString(raw.code, 80) ?? "gateway_error";
    const message = boundedString(raw.message, 400) ?? "Document AI request failed";
    const retryable = raw.retryable === true;
    const creditsCharged = typeof raw.creditsCharged === "number"
      && Number.isSafeInteger(raw.creditsCharged)
      && raw.creditsCharged >= 0
      ? raw.creditsCharged
      : 0;
    const outcomeHint = raw.outcomeHint === "aborted_ambiguous" ? "aborted_ambiguous" : "failed_refundable";
    return { type: "error", code, message, retryable, creditsCharged, outcomeHint };
  }
  return null;
}

/** Build the canonical signing string for both Ed25519 and HMAC-SHA256 gateway auth. */
export function docAiGatewaySigningPayload(input: {
  readonly method: string;
  readonly path: string;
  readonly timestampSec: string;
  readonly bodySha256Hex: string;
  readonly scheme: "ed25519" | "hmac";
}): string {
  const method = input.method.toUpperCase();
  return input.scheme === "ed25519"
    ? `${method}\n${input.path}\n${input.timestampSec}\n${input.bodySha256Hex}`
    : `${input.timestampSec}\n${method}\n${input.path}\n${input.bodySha256Hex}`;
}
