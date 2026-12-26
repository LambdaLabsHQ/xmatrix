"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { readFileSync } = require("node:fs");
const { renderToStaticMarkup } = require("react-dom/server");
const React = require("react");
const { createIsolatedTsLoader } = require("./isolated-ts-loader.cjs");

const CTX = { channelId: "ch-1", token: "tok", userId: "u1" };
const NOOP = () => undefined;

function stubQueryClient(data, mutationState = {}) {
  return {
    useQueryClient: () => ({ invalidateQueries: NOOP, setQueryData: NOOP }),
    useQuery: () => ({ data, isLoading: false, isError: false, error: null, refetch: NOOP }),
    useMutation: () => ({
      isPending: false,
      error: null,
      data: undefined,
      variables: undefined,
      mutate: NOOP,
      mutateAsync: async () => undefined,
      ...mutationState,
    }),
  };
}

const iconProxy = new Proxy(
  {},
  {
    get: (_t, prop) =>
      prop === "__esModule"
        ? true
        : (props) => React.createElement("svg", { "data-icon": String(prop), className: props?.className }),
  },
);

const commonStubs = {
  "lucide-react": iconProxy,
  "@/components/ui/animated-icon": { AnimatedIcon: ({ icon: Icon, className }) => React.createElement(Icon, { className }) },
  "@/components/ui/error-notice": { ErrorNotice: () => null },
  "@/lib/query/use-query-fetch": { useXMatrixQueryFetch: () => async () => new Response("{}") },
  "@/lib/query/hub-read": { hubReadResponse: async () => new Response("{}"), xmatrixHubRead: async () => ({}) },
  "@/lib/query/api-client": { errorFromResponse: async () => new Error("err"), xmatrixApiRequest: async () => ({}) },
  "@/lib/user-facing-error": { userErrorMessage: (err) => (err ? String(err) : null) },
  "@/lib/desktop/bridge": { getDesktopBridge: () => null },
  "@/lib/onboarding-locale": {
    useReaderLocale: () => "en",
    useOnboardingCopy: () => ({ tellAgent: () => "", signedInResent: "", sendAgain: "", resendFailed: "" }),
  },
  "./page-reference-chip": { useNornRequest: () => ({ found: null }) },
  "./workspace-resource-push": { refetchUnlessHumanPush: () => false },
};

function loadWith(data, extra = {}, mutation = {}) {
  return createIsolatedTsLoader(__dirname, {
    ...commonStubs,
    "@tanstack/react-query": stubQueryClient(data, mutation),
    ...extra,
  });
}

const render = (Comp, props) => renderToStaticMarkup(React.createElement(Comp, props));
const assertAll = (html, patterns) => {
  for (const p of patterns) assert.match(html, p);
};

const settingsCardStubs = {
  "./connector-credentials": { CredentialValueForm: () => React.createElement("form", null, "cred") },
  "./harness-sign-in": { HarnessSignInSection: () => React.createElement("button", null, "Sign in") },
};

test("connector cards distinguish a missing connection from a requested reconnect", () => {
  for (const [locale, state, label] of [
    ["en", "missing", "Connect GitHub"],
    ["en", "invalid", "Reconnect GitHub"],
    ["zh", "missing", "连接 GitHub"],
    ["zh", "verified", "重新连接 GitHub"],
  ]) {
    const setting = {
      address: "connector:github/connect", scope: "GitHub", label: "Connection", control: "connect",
      state, canWrite: true, satisfied: false, href: "/app/sp-1/apps?connector=github",
    };
    const { SettingsCard } = loadWith({ spaceId: "sp-1", settings: [setting], satisfied: false }, {
      ...settingsCardStubs,
      "@/lib/onboarding-locale": { useReaderLocale: () => locale },
    }).load("settings-card.tsx");
    const html = render(SettingsCard, { ...CTX, messageId: "m1", sequence: 1 });
    assert.ok(html.includes(`aria-label="${label}"`), `card heading: ${label}`);
    assert.ok(html.includes(`>${label}</a>`), `connection link: ${label}`);
  }
});

function nornReq(overrides = {}) {
  return {
    ref: "req-1",
    verb: "confirm",
    holder: "@Daniel",
    holderKind: "person",
    holderUserId: "u1",
    text: "Deploy to production?",
    about: null,
    context: null,
    options: [],
    by: null,
    asker: "claude:1",
    otherwise: null,
    delegatedBy: null,
    ...overrides,
  };
}

test("approval, questionnaire, secret, settings, and signed-out cards delegate controls in inline mode", () => {
  const delegationCases = [
    {
      comp: loadWith(null).load("norn-request-card.tsx").NornRequestCard,
      props: { ...CTX, request: nornReq({ about: "Release" }) },
      panelMatch: [/>Yes</u, />No</u, /Decline/u, /Delegate/u],
      cardMatch: [/Deploy to production\?/u, /Handle in side panel/u],
      cardForbid: />Yes<|>No<|Decline|Delegate|<textarea/u,
    },
    {
      comp: loadWith(null, {
        "@xmatrix/protocol": {
          APP_CONNECTOR_PROVIDER_MANIFESTS: [{ id: "gmail", name: "Gmail" }],
          HUB_ROUTES: { channel_connector_action_requests: () => "" },
          WEB_PROXY_ROUTES: { channel_connector_action_requests: () => "", channel_connector_action_request: () => "" },
        },
      }).load("connector-action-approval.tsx").ConnectorActionApproval,
      props: {
        token: "tok",
        userId: "u1",
        request: {
          requestId: "act-1",
          channelId: "ch-1",
          providerId: "gmail",
          actionId: "send_email",
          requestedBy: "claude:1",
          preview: { to: "a@example.test", subject: "Hi", body: "Hello" },
          expiresAt: "2026-12-01T00:00:00Z",
        },
      },
      panelMatch: [/Allow once/u, /Disallow/u],
      cardMatch: [/Send this email\?/u],
      cardForbid: /Allow once|Disallow/u,
    },
    {
      comp: loadWith({
        channelId: "ch-other",
        scope: "space",
        status: "pending",
        reason: "Check notes",
        agentName: "claude:1",
        expiresAt: "2026-12-01T00:00:00Z",
        readCount: 0,
      }).load("cross-space-read-card.tsx").CrossSpaceReadCard,
      props: { token: "tok", userId: "u1", request: { grantId: "g1", spaceId: "sp-2", ownerUserId: "u1", agentName: "claude:1" } },
      panelMatch: [/Approve/u, /Deny/u, /Only this Channel/u],
      cardMatch: [],
      cardForbid: /Approve|Deny|Only this Channel/u,
    },
    {
      comp: loadWith(null).load("questionnaire-card.tsx").QuestionnaireMessage,
      props: {
        questionnaire: {
          kind: "xmatrix.questionnaire.v1",
          harness: "Claude Code",
          questions: [{
            id: "q1",
            label: "Which mode?",
            selectionMode: "single",
            allowOther: true,
            options: [{ id: "o1", label: "Fast" }, { id: "o2", label: "Safe" }],
          }],
        },
        message: { id: "m1", messageId: "m1", body: "" },
        onAnswer: async () => true,
      },
      panelMatch: [/Send answer/u, /<input[^>]+type="radio"/u],
      cardMatch: [/Which mode\?/u, /Fast/u],
      cardForbid: /Send answer|<input/u,
    },
    {
      comp: loadWith({ saved: false, readable: false, canApprove: true, envName: "API_KEY" }).load("secret-request-card.tsx").SecretRequestCardView,
      props: { messageId: "m1", token: "tok", userId: "u1", request: { runId: "r1", channelId: "ch-1", secretRef: "stripe-key", agentName: "claude:1" } },
      panelMatch: [/type="password"/u, />Save</u],
      cardMatch: [],
      cardForbid: /<input|>Save</u,
    },
    {
      comp: loadWith(
        {
          spaceId: "sp-1",
          satisfied: false,
          askedBy: "claude:1",
          settings: [{
            address: "connector.gp.bucket",
            label: "Allow write",
            scope: "Google Play",
            control: "grant",
            satisfied: false,
            canWrite: true,
            writer: "admin",
          }],
        },
        settingsCardStubs,
      ).load("settings-card.tsx").SettingsCard,
      props: { ...CTX, messageId: "m1", sequence: 1 },
      panelMatch: [/>Allow</u],
      cardMatch: [],
      cardForbid: />Allow</u,
    },
  ];
  for (const tc of delegationCases) {
    const panelHtml = render(tc.comp, tc.props);
    assertAll(panelHtml, tc.panelMatch);
    assert.doesNotMatch(panelHtml, /data-handle-in-side-panel/u);
    const cardHtml = render(tc.comp, { ...tc.props, onHandleInSidePanel: NOOP });
    assertAll(cardHtml, [/data-handle-in-side-panel="true"/u, ...tc.cardMatch]);
    assert.doesNotMatch(cardHtml, tc.cardForbid);
  }

  const { SecretRequestCardView: LoadingSec } = loadWith(undefined).load("secret-request-card.tsx");
  const loadHtml = render(LoadingSec, { token: "tok", userId: "u1", request: { runId: "r1", channelId: "ch-1", secretRef: "inventory", agentName: "agent" } });
  assert.match(loadHtml, /inventory/u);
  assert.doesNotMatch(loadHtml, /Give agent|<input|Let it use this secret/u);

  const accData = { canApprove: true, access: new Map([["s1", { automatic: false }], ["s2", { automatic: false }]]) };
  const { SecretAccessRequestCardView } = loadWith(accData).load("secret-request-card.tsx");
  const accCard = render(SecretAccessRequestCardView, {
    messageId: "m2",
    token: "tok",
    userId: "u1",
    request: { runId: "r1", channelId: "ch-1", secretRefs: ["s1", "s2"], agentName: "claude:1" },
    onHandleInSidePanel: NOOP,
  });
  assert.match(accCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(accCard, /type="checkbox"|<button[^>]*>[\s\S]*Let Agents read/u);
  assert.equal((accCard.match(/<button\b/gu) ?? []).length, 1);

  const { HarnessSignedOutNotice } = loadWith(null, {
    "./use-installed-harnesses": {
      useInstalledHarnesses: () => ({
        catalog: { data: { registrations: [{ key: { ownerUserId: "u1", machineId: "m1", harness: "claude" }, machineName: "Mac" }] } },
        daemons: { data: [] },
      }),
    },
    "./harness-sign-in": { HarnessSignedOutBody: () => React.createElement("button", null, "Sign in on Mac") },
  }).load("harness-signed-out-notice.tsx");
  const signedCard = render(HarnessSignedOutNotice, {
    signedOut: { machineId: "m1", harness: "claude", program: "Claude Code" },
    spaceId: "sp-1",
    token: "tok",
    userId: "u1",
    notice: React.createElement("p", null, "Needs sign-in"),
    onHandleInSidePanel: NOOP,
  });
  assert.match(signedCard, /data-handle-in-side-panel="true"/u);
  assert.doesNotMatch(signedCard, /Sign in on Mac/u);
  assert.match(readFileSync(path.join(__dirname, "workspace-shell-view.tsx"), "utf8"), /\{!inlinePopover && <BrowserReadApprovalDialog \/>\}/u);
});

test("NornRequestCard and AskCard cover rich options, AI attribution, multi-question forms, cursors, and Overview", () => {
  const idleLoader = loadWith(null);
  const { NornRequestCard } = idleLoader.load("norn-request-card.tsx");
  const { AskCard } = idleLoader.load("ask-card.tsx");

  const richHtml = render(NornRequestCard, {
    ...CTX,
    request: nornReq({
      ref: "req-rich",
      verb: "choose",
      text: "已决态怎么展示？",
      header: "展开度",
      options: ["A", "B"],
      selectionMode: "multiple",
      allowOther: true,
      richOptions: [
        { value: "A", label: "保留未选项淡化", description: "3项以内", recommended: true, preview: "```md\n- [x] A\n```" },
        { value: "B", label: "折叠成单行", description: "信噪比高" },
      ],
    }),
  });
  assertAll(richHtml, [
    /data-ask-card="open"/u,
    /展开度/u,
    /保留未选项淡化/u,
    /Recommended/u,
    /role="checkbox"/u,
    /Other, type your thoughts…/u,
    /Toggle preview/u,
  ]);

  // Agent evaluating + settled attribution
  const aiReq = nornReq({
    ref: "req-ai",
    verb: "choose",
    holder: "@claude:2",
    holderKind: "agent",
    holderUserId: null,
    holderInstanceId: "ch-1:2",
    text: "选择方案",
    header: "架构拍板",
    options: ["A", "B", "C", "D"],
    richOptions: ["A", "B", "C", "D"].map((v) => ({ value: v, label: `方案 ${v}`, description: `desc ${v}` })),
  });
  const aiCur = [{ actorKind: "agent", actorId: "ch-1:2", color: "#2563eb", label: "claude:2", verbText: "对照代码", live: true }];
  const evalHtml = render(NornRequestCard, { ...CTX, request: aiReq, liveCursors: aiCur });
  assertAll(evalHtml, [/data-ask-card="evaluating"/u, /--app-ask-ink:#2563eb/u, /对照代码/u, /norn-agent-evaluating-options/u]);
  assert.doesNotMatch(evalHtml, /--app-ask-rail/u);

  const settledAi = render(NornRequestCard, {
    ...CTX,
    request: aiReq,
    liveCursors: aiCur,
    renderAttachedCursors: (rem) => React.createElement("div", { "data-testid": "sc", "data-count": String(rem.length) }),
    outcome: "@claude:2 answered: A",
    resolution: {
      status: "answered",
      actorKind: "agent",
      actorLabel: "@claude:2",
      actorId: "ch-1:2",
      selectedValues: ["A"],
      text: "A",
      delegatedBy: "@Daniel",
      answerMessageId: "m-ans",
    },
    onJumpToMessage: NOOP,
  });
  assertAll(settledAi, [
    /data-ask-card="settled"/u,
    /data-redex-option="chosen"/u,
    /claude:2 \(AI\)/u,
    /delegated by Daniel/u,
    /3 more options/u,
    /View AI rationale/u,
    /data-testid="sc" data-count="1"/u,
  ]);

  // Multi-question form + revised + program settled + compact routine
  const formReq = nornReq({
    ref: "req-form",
    verb: "ask",
    text: "发布参数",
    about: "Claude Code",
    questions: [
      { id: "q1", header: "环境", label: "环境？", selectionMode: "single", allowOther: false, options: [{ value: "beta", label: "Beta", recommended: true }] },
      { id: "q2", header: "组件", label: "组件？", selectionMode: "multiple", allowOther: true, options: [{ value: "hub", label: "Hub" }] },
    ],
    harnessBridge: { requestKey: "hq-1", harness: "claude", source: "ask_user_question" },
  });
  assertAll(render(NornRequestCard, { ...CTX, request: formReq }), [/norn-multi-question-form/u, /norn-form-progress/u, /radiogroup/u, /Delegate/u]);
  const revHtml = render(NornRequestCard, {
    ...CTX,
    request: formReq,
    outcome: "@Daniel answered: 环境: Prod",
    resolution: {
      status: "answered",
      actorKind: "person",
      actorLabel: "Daniel",
      actorId: "u1",
      text: "环境: Prod",
      revised: true,
      previousText: "环境: Beta",
      formAnswers: { q1: ["prod"], q2: ["hub"] },
    },
  });
  assertAll(revHtml, [/data-redex-revised="true"/u, /· Revised/u, /Previous choice: 环境: Beta/u, /Revise choice/u]);
  assert.doesNotMatch(render(NornRequestCard, { ...CTX, request: nornReq({ asker: null }), outcome: "@Daniel answered: No" }), /<button/u);

  const report = "已完成巡检 page:b44314ae-d6ad-4874-98dd-a86efada743a#cf。\n\n### 一、主账号\n- $41.27";
  const longPrompt = "每日巡检两个 Cloudflare 账号的成本与账单变化，对比最近 28 天账单并核查高消耗 Worker 与 D1 查询，完成后原位改写结论并记录异常项。";
  const routineHtml = render(NornRequestCard, {
    ...CTX,
    request: nornReq({
      ref: "rr",
      verb: "run",
      holder: "@auto",
      holderKind: "agent",
      holderUserId: null,
      asker: null,
      text: longPrompt,
    }),
    outcome: `@auto answered: ${report}`,
    resolution: { status: "answered", actorKind: "agent", actorLabel: "@auto", actorId: "ch-1:15", text: report, answerMessageId: "m-ans" },
    activityFooter: React.createElement("div", { "data-testid": "routine-activity" }, "28 reads · GA, GSC"),
    render: (t) => t.replace(/page:[0-9a-f-]+#[^\s。；]+/gu, "[PAGE_CHIP]"),
    onJumpToMessage: NOOP,
  });
  assertAll(routineHtml, [
    /data-norn-program-task="true"/u,
    /data-testid="norn-program-prompt"/u,
    /data-prompt-collapsible="true"/u,
    /data-testid="norn-program-outcome"/u,
    /@auto answered<\/span>/u,
    /\[PAGE_CHIP\]/u,
    /### 一、主账号/u,
    /\$41\.27/u,
    /data-testid="routine-activity"/u,
    /View AI rationale/u,
  ]);
  assert.doesNotMatch(routineHtml, /@auto answered: 已完成/u);

  // Pending option feedback + outside-section live cursors + AskCard + Overview hosting
  const fbReq = nornReq({
    ref: "req-fb",
    verb: "choose",
    header: "落位",
    text: "采用哪种形态？",
    options: ["浮卡", "行内"],
    richOptions: [
      { value: "浮卡", label: "精确浮卡", description: "不截断", recommended: true },
      { value: "行内", label: "行内撑开", description: "常驻" },
    ],
    selectionMode: "single",
  });
  const idleFb = render(NornRequestCard, { ...CTX, request: fbReq });
  const { NornRequestCard: PendingCard } = loadWith(null, {}, {
    isPending: true,
    variables: { pendingTarget: { kind: "option", values: ["浮卡"] } },
  }).load("norn-request-card.tsx");
  assertAll(render(PendingCard, { ...CTX, request: fbReq }), [
    /aria-busy="true"/u,
    /Saving…/u,
    /data-redex-option-pending="true"/u,
    /Loader2/u,
    /opacity-50/u,
  ]);
  assert.doesNotMatch(render(PendingCard, { ...CTX, request: fbReq }), /保存中…/u);

  const withCursors = render(NornRequestCard, {
    ...CTX,
    request: fbReq,
    liveCursors: [{ actorKind: "agent", actorId: "ch-1:2", color: "#db2777", label: "antigravity:2", verbText: "思考中", live: true }],
    renderAttachedCursors: (list) => React.createElement("div", { "data-testid": "attached" }, String(list.length)),
  });
  const splitIdx = withCursors.indexOf("</section>") + "</section>".length;
  assert.equal(withCursors.slice(0, splitIdx), idleFb);
  assert.match(withCursors.slice(splitIdx), /data-testid="attached">1</u);

  const askHtml = render(AskCard, {
    who: "antigravity:2",
    header: "互通",
    icon: null,
    open: true,
    question: "测试标题",
    liveStatus: React.createElement("span", { "data-testid": "live-st" }, "思考中"),
    children: React.createElement("div", { "data-testid": "opts" }, "Option B"),
  });
  assert.ok(askHtml.indexOf('data-testid="opts"') < askHtml.indexOf('data-testid="live-st"'));

  const ovRich = render(NornRequestCard, {
    ...CTX,
    request: nornReq({
      ref: "req-ov",
      verb: "ask",
      header: "即将触顶",
      text: "视频广告 `4341`。\n\n第二段。",
      by: "2026-12-21T12:00:00Z",
      selectionMode: "single",
      allowOther: true,
      richOptions: [{ value: "stop", label: "自动停投", description: "改用 `paid_social` 确保 **$150**", recommended: true }],
    }),
    collapseFreeformComposer: true,
    hideDeadlineFootnote: true,
    cardDataTestId: "overview-request",
    cardDataOpen: true,
    cardTopRight: React.createElement("span", { "data-testid": "ov-top" }, "Closes 12:00"),
    cardFooterLeft: React.createElement("span", { "data-testid": "ov-meta" }, "x-ads-watch"),
    render: (t) => React.createElement("span", { "data-rendered": "rich" }, t),
  });
  assertAll(ovRich, [/data-testid="overview-request"/u, /data-open="true"/u, /<code>paid_social<\/code>/u, /<strong>\$150<\/strong>/u, /ov-top/u, /ov-meta/u]);
  assert.doesNotMatch(ovRich, /Without an answer by then/u);

  const ovFree = render(NornRequestCard, {
    ...CTX,
    request: nornReq({ ref: "req-free", verb: "ask", text: "请拍板", suggestions: ["批准发布", "先改配图"] }),
    collapseFreeformComposer: true,
  });
  assertAll(ovFree, [/批准发布/u, /先改配图/u, /Write…/u]);
  assert.doesNotMatch(ovFree, /<textarea|Waiting for your answer/u);
});

test("NornRequestCard localizes controls, status badges, and program task chrome for en and zh locales", () => {
  const longPromptEn = "Inspect both Cloudflare accounts daily, compare 28-day billing shifts, verify high-cost Workers and D1 queries, and update the summary page in place.";
  const longReportEn = Array.from({ length: 12 }, (_, i) => `Paragraph ${i + 1}: verified live production metrics and deployment receipts cleanly.`).join("\n\n");

  const { NornRequestCard: EnCard } = loadWith(null).load("norn-request-card.tsx");
  const { NornRequestCard: ZhCard } = loadWith(null, {
    "@/lib/onboarding-locale": {
      useReaderLocale: () => "zh",
      useOnboardingCopy: () => ({ tellAgent: () => "", signedInResent: "", sendAgain: "", resendFailed: "" }),
    },
  }).load("norn-request-card.tsx");

  const taskReq = nornReq({
    ref: "req-loc-task",
    verb: "run",
    holder: "@auto",
    holderKind: "agent",
    holderUserId: null,
    asker: null,
    text: longPromptEn,
  });
  const taskProps = {
    ...CTX,
    request: taskReq,
    outcome: `@auto answered: ${longReportEn}`,
    resolution: { status: "answered", actorKind: "agent", actorLabel: "@auto", actorId: "ch-1:1", text: longReportEn, answerMessageId: "m-1" },
    onJumpToMessage: NOOP,
  };
  const enTask = render(EnCard, taskProps);
  assertAll(enTask, [/Task prompt/u, /Show full report/u, /Collapse/u, /View AI rationale/u]);
  assert.doesNotMatch(enTask, /[\u4e00-\u9fff]/u);

  const zhTask = render(ZhCard, taskProps);
  assertAll(zhTask, [/任务指令/u, /展开完整报告/u, /收起/u, /查看 AI 依据/u]);

  const settledReq = nornReq({
    ref: "req-loc-settled",
    verb: "choose",
    header: "Rollout",
    text: "Pick rollout mode",
    options: ["Canary", "Full", "Hold", "Skip"],
    richOptions: [
      { value: "Canary", label: "Canary", description: "10% first", recommended: true },
      { value: "Full", label: "Full", description: "Immediate" },
      { value: "Hold", label: "Hold", description: "Wait" },
      { value: "Skip", label: "Skip", description: "Skip wave" },
    ],
  });
  const settledProps = {
    ...CTX,
    request: settledReq,
    outcome: "No reply (default: Canary)",
    resolution: {
      status: "no_reply",
      otherwise: "Canary",
      actorKind: "person",
      actorLabel: "Daniel",
      actorId: "u1",
      selectedValues: ["Canary"],
      text: "Canary",
      delegatedBy: "@alice",
      revised: true,
      previousText: "Hold",
    },
  };
  const enSettled = render(EnCard, settledProps);
  assertAll(enSettled, [/Default on timeout/u, /delegated by alice/u, /· Revised/u, /Previous choice: Hold/u, /3 more options/u]);
  assert.doesNotMatch(enSettled, /[\u4e00-\u9fff]/u);

  const zhSettled = render(ZhCard, settledProps);
  assertAll(zhSettled, [/到期默认/u, /受 alice 委托/u, /· 已修订/u, /原选择：Hold/u, /其余 3 个备选/u]);

  const revisableProps = { ...settledProps, outcome: "@Daniel answered: Canary", resolution: { ...settledProps.resolution, status: "answered" } };
  const enRevisable = render(EnCard, revisableProps);
  assertAll(enRevisable, [/Revise choice/u, /3 more options/u]);
  assert.doesNotMatch(enRevisable, /[\u4e00-\u9fff]/u);
  assertAll(render(ZhCard, revisableProps), [/修订选择/u, /其余 3 个备选/u]);
});
