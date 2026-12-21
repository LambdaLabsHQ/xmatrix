const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { transpileTypeScript } = require("./typescript-require.cjs");

const WEB_SRC = path.resolve(__dirname, "../..");

function createLoader(overrides = {}) {
  const modules = new Map();
  function resolveLocal(baseDir, id) {
    const base = id.startsWith("@/")
      ? path.join(WEB_SRC, id.slice(2))
      : path.resolve(baseDir, id);
    for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
      if (existsSync(candidate)) return candidate;
    }
    return null;
  }
  function load(file) {
    const abs = path.resolve(__dirname, file);
    if (modules.has(abs)) return modules.get(abs);
    const compiled = transpileTypeScript(readFileSync(abs, "utf8"), { fileName: abs, jsx: true });
    const mod = { exports: {} };
    modules.set(abs, mod.exports);
    new Function("exports", "require", "module", compiled)(mod.exports, (id) => {
      if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
      if (id.startsWith(".") || id.startsWith("@/")) {
        const target = resolveLocal(path.dirname(abs), id);
        if (target) {
          const relKey = path.relative(__dirname, target);
          if (Object.prototype.hasOwnProperty.call(overrides, relKey)) return overrides[relKey];
          return load(target);
        }
      }
      return require(id);
    }, mod);
    modules.set(abs, mod.exports);
    return mod.exports;
  }
  return { load };
}

function stubQueryClient(queryData, mutationState = {}) {
  return {
    useQueryClient: () => ({ invalidateQueries: () => undefined, setQueryData: () => undefined }),
    useQuery: () => ({ data: queryData, isLoading: false, isError: false, error: null, refetch: () => undefined }),
    useMutation: () => ({
      isPending: false, error: null, data: undefined, variables: undefined,
      mutate: () => undefined, mutateAsync: async () => undefined,
      ...mutationState,
    }),
  };
}

const iconProxy = new Proxy({}, {
  get: (_target, prop) => {
    if (prop === "__esModule") return true;
    return (props) => React.createElement("svg", { "data-icon": String(prop), className: props?.className });
  },
});

const commonStubs = {
  "lucide-react": iconProxy,
  "@/components/ui/animated-icon": { AnimatedIcon: ({ icon: Icon, className }) => React.createElement(Icon, { className }) },
  "@/components/ui/error-notice": { ErrorNotice: () => null },
  "@/lib/query/use-query-fetch": { useXMatrixQueryFetch: () => async () => new Response("{}") },
  "@/lib/query/hub-read": {
    hubReadResponse: async () => new Response("{}"),
    xmatrixHubRead: async () => ({}),
  },
  "@/lib/query/api-client": { errorFromResponse: async () => new Error("err"), xmatrixApiRequest: async () => ({}) },
  "@/lib/user-facing-error": { userErrorMessage: (err) => (err ? String(err) : null) },
  "@/lib/desktop/bridge": { getDesktopBridge: () => null },
  "@/lib/onboarding-locale": { useReaderLocale: () => "en", useOnboardingCopy: () => ({ tellAgent: () => "", signedInResent: "", sendAgain: "", resendFailed: "" }) },
  "./page-reference-chip": { useNornRequest: () => ({ found: null }) },
  "./workspace-resource-push": { refetchUnlessHumanPush: () => false },
};

test("NornRequestCard renders Handle in side panel instead of Yes/No/Decline/Delegate in inline card mode", () => {
  const { load } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient(null),
  });
  const { NornRequestCard } = load("norn-request-card.tsx");
  const request = {
    ref: "req-1",
    verb: "confirm",
    holder: "@Daniel",
    holderUserId: "u1",
    text: "Deploy to production?",
    about: "Release",
    context: null,
    options: [],
    by: null,
    asker: "claude:1",
    otherwise: null,
    delegatedBy: null,
  };
  const inPanel = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request, channelId: "ch-1", token: "tok", userId: "u1",
  }));
  assert.match(inPanel, />Yes</u);
  assert.match(inPanel, />No</u);
  assert.match(inPanel, /Decline/u);
  assert.match(inPanel, /Delegate/u);
  assert.doesNotMatch(inPanel, /data-handle-in-side-panel/u);

  const inCard = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request, channelId: "ch-1", token: "tok", userId: "u1", onHandleInSidePanel: () => undefined,
  }));
  assert.match(inCard, /Deploy to production\?/u);
  assert.match(inCard, /data-handle-in-side-panel="true"/u);
  assert.match(inCard, /Handle in side panel/u);
  assert.doesNotMatch(inCard, />Yes</u);
  assert.doesNotMatch(inCard, />No</u);
  assert.doesNotMatch(inCard, /Decline/u);
  assert.doesNotMatch(inCard, /Delegate/u);
  assert.doesNotMatch(inCard, /<textarea/u);
});

test("ConnectorActionApproval renders Handle in side panel instead of Allow once / Disallow in inline card mode", () => {
  const { load } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient(null),
    "@xmatrix/protocol": {
      APP_CONNECTOR_PROVIDER_MANIFESTS: [{ id: "gmail", name: "Gmail" }],
      HUB_ROUTES: { channel_connector_action_requests: () => "" },
      WEB_PROXY_ROUTES: { channel_connector_action_requests: () => "", channel_connector_action_request: () => "" },
    },
  });
  const { ConnectorActionApproval } = load("connector-action-approval.tsx");
  const request = {
    requestId: "act-1",
    channelId: "ch-1",
    providerId: "gmail",
    actionId: "send_email",
    requestedBy: "claude:1",
    preview: { to: "a@example.test", subject: "Hi", body: "Hello" },
    expiresAt: "2026-12-01T00:00:00.000Z",
  };
  const inPanel = renderToStaticMarkup(React.createElement(ConnectorActionApproval, {
    request, token: "tok", userId: "u1",
  }));
  assert.match(inPanel, /Allow once/u);
  assert.match(inPanel, /Disallow/u);

  const inCard = renderToStaticMarkup(React.createElement(ConnectorActionApproval, {
    request, token: "tok", userId: "u1", onHandleInSidePanel: () => undefined,
  }));
  assert.match(inCard, /Send this email\?/u);
  assert.match(inCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(inCard, /Allow once/u);
  assert.doesNotMatch(inCard, /Disallow/u);
});

test("CrossSpaceReadCard renders Handle in side panel instead of Approve / Deny in inline card mode", () => {
  const { load } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient({
      channelId: "ch-other",
      scope: "space",
      status: "pending",
      reason: "Check incident notes",
      agentName: "claude:1",
      expiresAt: "2026-12-01T00:00:00.000Z",
      readCount: 0,
    }),
  });
  const { CrossSpaceReadCard } = load("cross-space-read-card.tsx");
  const request = { grantId: "g1", spaceId: "sp-2", ownerUserId: "u1", agentName: "claude:1" };

  const inPanel = renderToStaticMarkup(React.createElement(CrossSpaceReadCard, {
    request, token: "tok", userId: "u1",
  }));
  assert.match(inPanel, /Approve/u);
  assert.match(inPanel, /Deny/u);
  assert.match(inPanel, /Only this Channel/u);

  const inCard = renderToStaticMarkup(React.createElement(CrossSpaceReadCard, {
    request, token: "tok", userId: "u1", onHandleInSidePanel: () => undefined,
  }));
  assert.match(inCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(inCard, /Approve/u);
  assert.doesNotMatch(inCard, /Deny/u);
  assert.doesNotMatch(inCard, /Only this Channel/u);
});

test("QuestionnaireMessage renders read-only options and Handle in side panel in inline card mode", () => {
  const { load } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient(null),
  });
  const { QuestionnaireMessage } = load("questionnaire-card.tsx");
  const questionnaire = {
    kind: "xmatrix.questionnaire.v1",
    harness: "Claude Code",
    questions: [{
      id: "q1",
      label: "Which mode?",
      selectionMode: "single",
      allowOther: true,
      options: [{ id: "o1", label: "Fast" }, { id: "o2", label: "Safe" }],
    }],
  };
  const message = { id: "m1", messageId: "m1", body: "" };

  const inPanel = renderToStaticMarkup(React.createElement(QuestionnaireMessage, {
    questionnaire, message, onAnswer: async () => true,
  }));
  assert.match(inPanel, /Send answer/u);
  assert.match(inPanel, /<input[^>]+type="radio"/u);
  assert.match(inPanel, /<input[^>]+type="text"/u);

  const inCard = renderToStaticMarkup(React.createElement(QuestionnaireMessage, {
    questionnaire, message, onAnswer: async () => true, onHandleInSidePanel: () => undefined,
  }));
  assert.match(inCard, /Which mode\?/u);
  assert.match(inCard, /Fast/u);
  assert.match(inCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(inCard, /Send answer/u);
  assert.doesNotMatch(inCard, /<input/u);
});

test("a secret card names the request without suggesting a missing value before status arrives", () => {
  const { load } = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(undefined) });
  const { SecretRequestCardView } = load("secret-request-card.tsx");
  const markup = renderToStaticMarkup(React.createElement(SecretRequestCardView, {
    request: { runId: "r1", channelId: "ch-1", secretRef: "inventory", agentName: "agent" },
    token: "tok", userId: "u1",
  }));
  assert.match(markup, /inventory/u);
  assert.doesNotMatch(markup, /Give agent|<input|Let it use this secret/u);
});

test("SecretRequestCardView and SecretAccessRequestCardView hide secret inputs/checkboxes in inline card mode", () => {
  const { load: loadSecret } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient({ saved: false, readable: false, canApprove: true, envName: "API_KEY" }),
  });
  const { SecretRequestCardView } = loadSecret("secret-request-card.tsx");
  const secretReq = { runId: "r1", channelId: "ch-1", secretRef: "stripe-key", agentName: "claude:1" };

  const secretInPanel = renderToStaticMarkup(React.createElement(SecretRequestCardView, {
    request: secretReq, messageId: "m1", token: "tok", userId: "u1",
  }));
  assert.match(secretInPanel, /<input[^>]+type="password"/u);
  assert.match(secretInPanel, />Save</u);

  const secretInCard = renderToStaticMarkup(React.createElement(SecretRequestCardView, {
    request: secretReq, messageId: "m1", token: "tok", userId: "u1", onHandleInSidePanel: () => undefined,
  }));
  assert.match(secretInCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(secretInCard, /<input/u);
  assert.doesNotMatch(secretInCard, />Save</u);

  const { load: loadAccess } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient({
      canApprove: true,
      access: new Map([["s1", { automatic: false }], ["s2", { automatic: false }]]),
    }),
  });
  const { SecretAccessRequestCardView } = loadAccess("secret-request-card.tsx");
  const accessReq = { runId: "r1", channelId: "ch-1", secretRefs: ["s1", "s2"], agentName: "claude:1" };

  const accessInCard = renderToStaticMarkup(React.createElement(SecretAccessRequestCardView, {
    request: accessReq, messageId: "m2", token: "tok", userId: "u1", onHandleInSidePanel: () => undefined,
  }));
  assert.match(accessInCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(accessInCard, /<input[^>]+type="checkbox"/u);
  assert.equal((accessInCard.match(/<button\b/gu) ?? []).length, 1);
  assert.doesNotMatch(accessInCard, /<button[^>]*>[\s\S]*Let Agents read/u);
});

test("SettingsCard and HarnessSignedOutNotice delegate controls to side panel in inline card mode", () => {
  const { load: loadSettings } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient({
      spaceId: "sp-1",
      satisfied: false,
      askedBy: "claude:1",
      settings: [{
        address: "connector.googleplay.reportsBucket",
        label: "Allow write access",
        scope: "Google Play",
        control: "grant",
        satisfied: false,
        canWrite: true,
        writer: "space-admin",
      }],
    }),
    "./connector-credentials": { CredentialValueForm: () => React.createElement("form", null, "cred-form") },
    "./harness-sign-in": { HarnessSignInSection: () => React.createElement("button", null, "Sign in harness") },
  });
  const { SettingsCard } = loadSettings("settings-card.tsx");
  const settingsInPanel = renderToStaticMarkup(React.createElement(SettingsCard, {
    channelId: "ch-1", messageId: "m1", sequence: 1, token: "tok", userId: "u1",
  }));
  assert.match(settingsInPanel, />Allow</u);

  const settingsInCard = renderToStaticMarkup(React.createElement(SettingsCard, {
    channelId: "ch-1", messageId: "m1", sequence: 1, token: "tok", userId: "u1", onHandleInSidePanel: () => undefined,
  }));
  assert.match(settingsInCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(settingsInCard, />Allow</u);

  const { load: loadSignedOut } = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient(null),
    "./use-installed-harnesses": {
      useInstalledHarnesses: () => ({
        catalog: { data: { registrations: [{ key: { ownerUserId: "u1", machineId: "m1", harness: "claude" }, machineName: "Mac" }] } },
        daemons: { data: [] },
      }),
    },
    "./harness-sign-in": { HarnessSignedOutBody: () => React.createElement("button", null, "Sign in on Mac") },
  });
  const { HarnessSignedOutNotice } = loadSignedOut("harness-signed-out-notice.tsx");
  const signedOutInCard = renderToStaticMarkup(React.createElement(HarnessSignedOutNotice, {
    signedOut: { machineId: "m1", harness: "claude", program: "Claude Code" },
    spaceId: "sp-1",
    token: "tok",
    userId: "u1",
    notice: React.createElement("p", null, "Claude Code needs sign-in"),
    onHandleInSidePanel: () => undefined,
  }));
  assert.match(signedOutInCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(signedOutInCard, /Sign in on Mac/u);
});

test("workspace-shell-view never mounts BrowserReadApprovalDialog inside the inline web-page popover", () => {
  const source = readFileSync(path.join(__dirname, "workspace-shell-view.tsx"), "utf8");
  assert.match(source, /\{!inlinePopover && <BrowserReadApprovalDialog \/>\}/u);
});

test("NornRequestCard renders rich multi-select options with header, descriptions, recommendations, preview, and Other", () => {
  const { load } = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(null) });
  const { NornRequestCard } = load("norn-request-card.tsx");
  const html = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: {
      ref: "req-rich-1", verb: "choose", holder: "@Daniel", holderKind: "person", holderUserId: "u1",
      text: "已决态怎么展示？", about: null, context: null, options: ["A", "B"], by: null,
      asker: "antigravity:2", otherwise: null, delegatedBy: null,
      header: "展开度", selectionMode: "multiple", allowOther: true,
      richOptions: [
        { value: "A", label: "保留未选项淡化", description: "3项以内直接展开", recommended: true, preview: "```md\n- [x] A\n```" },
        { value: "B", label: "全部折叠成单行", description: "长文档信噪比最高" },
      ],
    },
    channelId: "ch-1", token: "tok", userId: "u1",
  }));
  assert.match(html, /data-ask-card="open"/u);
  assert.match(html, /展开度/u);
  assert.match(html, /保留未选项淡化/u);
  assert.match(html, /3项以内直接展开/u);
  assert.match(html, /推荐/u);
  assert.match(html, /role="checkbox"/u);
  assert.match(html, /其他，直接输入你的想法/u);
  assert.match(html, /Toggle preview/u);
});

test("NornRequestCard renders Agent-held evaluating state with live AI cursor and settles with AI attribution + proof link", () => {
  const { load } = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(null) });
  const { NornRequestCard } = load("norn-request-card.tsx");
  const baseRequest = {
    ref: "req-ai-1", verb: "choose", holder: "@claude:2", holderKind: "agent", holderUserId: null, holderInstanceId: "ch-1:2",
    text: "选择实现方案", about: null, context: null, options: ["A", "B", "C", "D"], by: null,
    asker: "Daniel", otherwise: null, delegatedBy: null, header: "架构拍板",
    richOptions: [
      { value: "A", label: "方案 A", description: "统一账本" },
      { value: "B", label: "方案 B", description: "分轨处理" },
      { value: "C", label: "方案 C", description: "仅改前端" },
      { value: "D", label: "方案 D", description: "暂缓" },
    ],
  };
  const evaluatingHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: baseRequest, channelId: "ch-1", token: "tok", userId: "u1",
    liveCursors: [{ actorKind: "agent", actorId: "ch-1:2", color: "#2563eb", label: "claude:2", verbText: "正在对照代码", live: true }],
  }));
  assert.match(evaluatingHtml, /data-ask-card="evaluating"/u);
  assert.match(evaluatingHtml, /--app-ask-ink:#2563eb/u);
  assert.doesNotMatch(evaluatingHtml, /--app-ask-rail/u);
  assert.match(evaluatingHtml, /data-testid="norn-card-live-cursors"/u);
  assert.match(evaluatingHtml, /data-cursor-actor-key="agent:ch-1:2"/u);
  assert.match(evaluatingHtml, /正在对照代码/u);
  assert.match(evaluatingHtml, /data-testid="norn-agent-evaluating-options"/u);

  const settledHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: baseRequest, channelId: "ch-1", token: "tok", userId: "u1",
    liveCursors: [{ actorKind: "agent", actorId: "ch-1:2", color: "#2563eb", label: "claude:2", verbText: "思考中", live: true }],
    renderAttachedCursors: (remaining) => React.createElement("div", {
      "data-testid": "settled-attached-cursors",
      "data-count": String(remaining.length),
    }),
    outcome: "@claude:2 answered: A",
    resolution: {
      status: "answered", actorKind: "agent", actorLabel: "@claude:2", actorId: "ch-1:2",
      selectedValues: ["A"], text: "A", delegatedBy: "@Daniel", answerMessageId: "norn-answer:req-ai-1:0",
    },
    onJumpToMessage: () => undefined,
  }));
  assert.match(settledHtml, /data-ask-card="settled"/u);
  assert.match(settledHtml, /data-testid="settled-attached-cursors" data-count="1"/u);
  assert.match(settledHtml, /data-redex-option="chosen"/u);
  assert.match(settledHtml, /data-actor-kind="agent"/u);
  assert.match(settledHtml, /claude:2 \(AI\)/u);
  assert.match(settledHtml, /受 Daniel 委托/u);
  assert.match(settledHtml, /其余 3 个备选/u);
  assert.match(settledHtml, /查看 AI 依据/u);
});

test("NornRequestCard renders multi-question harness forms with Delegate and settled revision provenance", () => {
  const { load } = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(null) });
  const { NornRequestCard } = load("norn-request-card.tsx");
  const formRequest = {
    ref: "req-form-1", verb: "ask", holder: "@Daniel", holderKind: "person", holderUserId: "u1",
    text: "确认本次发布参数", about: "Claude Code", context: null, options: [], by: null,
    asker: "@claude:2", otherwise: null, delegatedBy: null,
    questions: [
      {
        id: "q1", header: "环境", label: "目标环境？", selectionMode: "single", allowOther: false,
        options: [{ value: "beta", label: "Beta", recommended: true }, { value: "prod", label: "Prod" }],
      },
      {
        id: "q2", header: "组件", label: "包含哪些组件？", selectionMode: "multiple", allowOther: true,
        options: [{ value: "hub", label: "Hub" }, { value: "web", label: "Web" }],
      },
    ],
    harnessBridge: { requestKey: "hq-1", harness: "claude", source: "ask_user_question" },
  };
  const openFormHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: formRequest, channelId: "ch-1", token: "tok", userId: "u1",
  }));
  assert.match(openFormHtml, /data-testid="norn-multi-question-form"/u);
  assert.match(openFormHtml, /data-testid="norn-form-progress"/u);
  assert.match(openFormHtml, /role="radiogroup"/u);
  assert.match(openFormHtml, /role="group"/u);
  assert.match(openFormHtml, /Delegate/u);

  const settledRevisedHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: formRequest, channelId: "ch-1", token: "tok", userId: "u1",
    outcome: "@Daniel answered: 环境: Prod · 组件: Hub, Web",
    resolution: {
      status: "answered", actorKind: "person", actorLabel: "Daniel", actorId: "u1",
      text: "环境: Prod · 组件: Hub, Web",
      revised: true, previousText: "环境: Beta · 组件: Hub",
      formAnswers: { q1: ["prod"], q2: ["hub", "web"] },
    },
  }));
  assert.match(settledRevisedHtml, /data-redex-revised="true"/u);
  assert.match(settledRevisedHtml, /已修订/u);
  assert.match(settledRevisedHtml, /原选择：环境: Beta · 组件: Hub/u);
  assert.match(settledRevisedHtml, /修订选择/u);

  // Program-asked settled card (asker: null, <= 3 options) must keep zero buttons for E2E contract.
  const programSettledHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: {
      ref: "req-prog-1", verb: "confirm", holder: "@Daniel", holderKind: "person", holderUserId: "u1",
      text: "Ship release?", about: null, context: null, options: [], by: null,
      asker: null, otherwise: null, delegatedBy: null,
    },
    channelId: "ch-1", token: "tok", userId: "u1",
    outcome: "@Daniel answered: No",
  }));
  assert.doesNotMatch(programSettledHtml, /<button/u);
});

test("NornRequestCard keeps settled routine answers compact, avoids duplicating long reports in the status chip, and renders rich references", () => {
  const { load } = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(null) });
  const { NornRequestCard } = load("norn-request-card.tsx");
  const longReport = "已完成 2026-12-04 11:03 UTC Cloudflare 成本巡检，结果已原位写回 page:b44314ae-d6ad-4874-98dd-a86efada743a#cloudflare-成本优化。\n\n### 一、主账号\n- 账期计量 $41.27";
  const html = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: {
      ref: "rjc4js66vu8", verb: "run", holder: "@auto", holderKind: "agent", holderUserId: null,
      text: "每日巡检两个 Cloudflare 账号的成本与账单变化，完成后原位改写本节的结论、观察中的改动和遗留。",
      about: null, context: null, options: [], by: null,
      asker: null, otherwise: null, delegatedBy: null,
    },
    channelId: "ch-1", token: "tok", userId: "u1",
    outcome: `@auto answered: ${longReport}`,
    resolution: {
      status: "answered", actorKind: "agent", actorLabel: "@auto", actorId: "ch-1:15",
      text: longReport, answerMessageId: "norn-answer:rjc4js66vu8:0",
    },
    render: (text) => text.replace(/page:[0-9a-f-]+#[^\s。；]+/gu, "[PAGE_CHIP]"),
    onJumpToMessage: () => undefined,
  }));
  // Status chip stays concise and bounded instead of dumping the full report on the metadata line.
  assert.match(html, /max-w-full min-w-0 shrink overflow-hidden/u);
  assert.match(html, /@auto answered<\/span>/u);
  assert.doesNotMatch(html, /@auto answered: 已完成/u);
  // Long routine prompt uses calm body weight instead of 16.5px extrabold heading.
  assert.match(html, /text-\[14px\] font-medium leading-\[1\.6\]/u);
  // Settled freeform box renders via `render` (resolving page references) and omits trailing report headings.
  assert.match(html, /\[PAGE_CHIP\]/u);
  assert.doesNotMatch(html, /page:b44314ae-d6ad-4874-98dd-a86efada743a/u);
  assert.doesNotMatch(html, /### 一、主账号/u);
  assert.match(html, /查看 AI 依据/u);
});

test("NornRequestCard shows immediate interactive feedback on rich option rows while answer submission is in flight", () => {
  const richRequest = {
    ref: "req-feedback-1",
    verb: "choose",
    holder: "@Daniel",
    holderKind: "person",
    holderUserId: "u1",
    text: "评论卡片采用哪种形态？",
    header: "多行段落中划词评论卡的精确落位方式",
    about: null,
    context: null,
    options: ["浮卡", "行内撑开"],
    richOptions: [
      { value: "浮卡", label: "精确贴在划词正下方浮卡", description: "不截断句子", recommended: true },
      { value: "行内撑开", label: "直接在划词处行内撑开", description: "常驻不遮挡" },
    ],
    selectionMode: "single",
    by: null,
    asker: "antigravity:1",
    otherwise: null,
    delegatedBy: null,
  };

  // Idle open state exposes tactile pointer + flat paper wash hover (no hover border ring).
  const idleLoader = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(null) });
  const { NornRequestCard: IdleCard } = idleLoader.load("norn-request-card.tsx");
  const idleHtml = renderToStaticMarkup(React.createElement(IdleCard, {
    request: richRequest, channelId: "ch-1", token: "tok", userId: "u1",
  }));
  assert.match(idleHtml, /cursor-pointer/u);
  assert.match(idleHtml, /hover:bg-\[color-mix\(in_oklch,var\(--foreground\)_4\.5%,transparent\)\]/u);
  assert.doesNotMatch(idleHtml, /hover:ring-/u);
  assert.doesNotMatch(idleHtml, /data-redex-option-pending="true"/u);

  // In-flight single-select submission highlights the clicked row with spinner + 保存中…, dims siblings, and shows Saving… on the card.
  const pendingLoader = createLoader({
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient(null, {
      isPending: true,
      variables: { pendingTarget: { kind: "option", values: ["浮卡"] } },
    }),
  });
  const { NornRequestCard: PendingCard } = pendingLoader.load("norn-request-card.tsx");
  const pendingHtml = renderToStaticMarkup(React.createElement(PendingCard, {
    request: richRequest, channelId: "ch-1", token: "tok", userId: "u1",
  }));
  assert.match(pendingHtml, /aria-busy="true"/u);
  assert.match(pendingHtml, /Saving…/u);
  assert.match(pendingHtml, /data-redex-option-pending="true"/u);
  assert.match(pendingHtml, /data-redex-option-saving="true"/u);
  assert.match(pendingHtml, /保存中…/u);
  assert.match(pendingHtml, /data-icon="Loader2"/u);
  assert.match(pendingHtml, /opacity-50/u);
});

test("NornRequestCard and AskCard keep live thinking cursors outside card header/headline layout", () => {
  const { load } = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(null) });
  const { NornRequestCard } = load("norn-request-card.tsx");
  const { AskCard } = load("ask-card.tsx");

  const openHumanRequest = {
    ref: "req-layout-1",
    verb: "choose",
    holder: "@Daniel",
    holderKind: "person",
    holderUserId: "u1",
    header: "NomadCafe beta↔正式站用户互通",
    text: "你最想先解决哪一类摩擦？若是「不想在 beta 再注册」选 B；若是「TestFlight 要用真豆子/推送」选 C。",
    about: null,
    context: null,
    options: ["B", "C", "D"],
    richOptions: [
      { value: "B", label: "B 账号互通", description: "无需重新注册" },
      { value: "C", label: "C 生产数据", description: "真豆子与推送" },
      { value: "D", label: "D 全打通", description: "共享会话与库（高风险）" },
    ],
    selectionMode: "single",
    by: null,
    asker: "antigravity:2",
    otherwise: null,
    delegatedBy: null,
  };

  const baseProps = {
    request: openHumanRequest,
    channelId: "ch-1",
    token: "tok",
    userId: "u1",
  };
  const thinkingCursors = [{
    actorKind: "agent",
    actorId: "ch-1:2",
    color: "#db2777",
    label: "antigravity:2",
    verbText: "思考中",
    live: true,
  }];

  const idleHtml = renderToStaticMarkup(React.createElement(NornRequestCard, baseProps));

  const thinkingHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    ...baseProps,
    liveCursors: thinkingCursors,
    renderAttachedCursors: (cursors) => React.createElement("div", {
      "data-testid": "attached-card-cursors",
      "data-count": String(cursors.length),
    }, cursors.map((c) => `${c.label} · ${c.verbText ?? ""}`).join(",")),
  }));

  // The `<section data-ask-card="open">…</section>` markup must be byte-for-byte identical
  // with or without an active thinking cursor, and cursors must render strictly after `</section>`.
  const sectionCloseIdx = thinkingHtml.indexOf("</section>");
  assert.ok(sectionCloseIdx > 0, "expected closing </section> in card markup");
  assert.equal(thinkingHtml.slice(0, sectionCloseIdx + "</section>".length), idleHtml);
  const trailingHtml = thinkingHtml.slice(sectionCloseIdx + "</section>".length);
  assert.match(trailingHtml, /data-testid="attached-card-cursors" data-count="1"/u);
  assert.match(trailingHtml, /antigravity:2 · 思考中/u);

  // Even without `renderAttachedCursors` (standalone fallback), live cursors render outside `</section>`.
  const standaloneHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    ...baseProps,
    liveCursors: thinkingCursors,
  }));
  const standaloneCloseIdx = standaloneHtml.indexOf("</section>");
  assert.equal(standaloneHtml.slice(0, standaloneCloseIdx + "</section>".length), idleHtml);
  assert.match(standaloneHtml.slice(standaloneCloseIdx + "</section>".length), /data-testid="norn-card-live-cursors"/u);

  // Direct `AskCard` callers passing `liveStatus` render it after children, never beside the heading.
  const askWithLiveHtml = renderToStaticMarkup(React.createElement(AskCard, {
    who: "antigravity:2",
    header: "NomadCafe beta↔正式站用户互通",
    icon: null,
    open: true,
    question: "测试标题不被挤压",
    liveStatus: React.createElement("span", { "data-testid": "direct-live-status" }, "思考中"),
  }, React.createElement("div", { "data-testid": "card-options" }, "Option B")));
  assert.ok(
    askWithLiveHtml.indexOf('data-testid="card-options"') < askWithLiveHtml.indexOf('data-testid="direct-live-status"'),
    "AskCard liveStatus must render below card body children so it never squeezes header/question",
  );
});

test("NornRequestCard supports Overview hosting: rich options on ask cards, inline markdown in options, collapsed freeform Write trigger, and custom header/footer slots", () => {
  const { load } = createLoader({ ...commonStubs, "@tanstack/react-query": stubQueryClient(null) });
  const { NornRequestCard } = load("norn-request-card.tsx");

  const richAskHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: {
      ref: "req-overview-rich",
      verb: "ask",
      holder: "@Daniel",
      holderKind: "person",
      holderUserId: "u1",
      text: "视频广告 `43419996` 已花 **$134.51 / $150.00**。\n\n详见第二段补充说明。",
      about: null,
      context: null,
      options: [],
      by: "2026-12-21T12:00:00.000Z",
      asker: "antigravity:7",
      otherwise: null,
      delegatedBy: null,
      header: "43419996 即将触顶（余 $15.49）",
      selectionMode: "single",
      allowOther: true,
      richOptions: [
        {
          value: "自动停投等新赠金后起新系列",
          label: "自动停投等新赠金后起新系列",
          description: "改用独立 `paid_social` UTM，确保 **$150** 归因清晰",
          recommended: true,
        },
        {
          value: "给原系列加预算",
          label: "给原系列加预算",
          description: "延续原系列投放",
        },
      ],
    },
    channelId: "ch-ads",
    token: "tok",
    userId: "u1",
    collapseFreeformComposer: true,
    hideDeadlineFootnote: true,
    cardDataTestId: "overview-request",
    cardDataOpen: true,
    cardTopRight: React.createElement("span", { "data-testid": "overview-top-right" }, "Closes 12:00"),
    cardFooterLeft: React.createElement("span", { "data-testid": "overview-need-meta" }, "x-ads-watch · antigravity:7"),
    render: (text) => React.createElement("span", { "data-rendered": "rich" }, text),
  }));

  assert.match(richAskHtml, /data-testid="overview-request"/u);
  assert.match(richAskHtml, /data-open="true"/u);
  assert.match(richAskHtml, /43419996 即将触顶（余 \$15\.49）/u);
  assert.match(richAskHtml, /data-rendered="rich"[^>]*>视频广告/u);
  assert.match(richAskHtml, /详见第二段补充说明/u);
  assert.match(richAskHtml, /<code>paid_social<\/code>/u);
  assert.match(richAskHtml, /<strong>\$150<\/strong>/u);
  assert.match(richAskHtml, /推荐/u);
  assert.match(richAskHtml, /其他，直接输入你的想法/u);
  assert.match(richAskHtml, /data-testid="overview-top-right"/u);
  assert.match(richAskHtml, /data-testid="overview-need-meta"/u);
  assert.doesNotMatch(richAskHtml, /Without an answer by then it counts as no reply/u);

  const freeformAskHtml = renderToStaticMarkup(React.createElement(NornRequestCard, {
    request: {
      ref: "req-overview-freeform",
      verb: "ask",
      holder: "@Daniel",
      holderKind: "person",
      holderUserId: "u1",
      text: "今天的英文主帖用 **OpenAI EIM1** 初步报告，请拍板。",
      about: null,
      context: null,
      options: [],
      by: null,
      asker: "grok:12",
      otherwise: null,
      delegatedBy: null,
      suggestions: ["批准发布", "先改配图"],
    },
    channelId: "ch-x",
    token: "tok",
    userId: "u1",
    collapseFreeformComposer: true,
    render: (text) => React.createElement("span", { "data-rendered": "rich" }, text),
  }));

  assert.match(freeformAskHtml, /批准发布/u);
  assert.match(freeformAskHtml, /先改配图/u);
  assert.match(freeformAskHtml, /Write…/u);
  assert.doesNotMatch(freeformAskHtml, /<textarea/u);
  assert.doesNotMatch(freeformAskHtml, /Waiting for your answer/u);
});
