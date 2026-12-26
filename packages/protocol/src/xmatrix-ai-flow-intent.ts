import { XMATRIX_AI_MENTION_RE } from "./xmatrix-ai-mention.js";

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
