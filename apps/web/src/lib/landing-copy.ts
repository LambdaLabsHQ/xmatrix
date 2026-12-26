import { FREE_PLAN_FEATURES, PRO_PLAN_FEATURES } from "@/lib/space-plans";
import { SITE_LOCALES, type SiteLocale } from "@/lib/site-locales";

/**
 * The homepage's words in each language it is published in: English at `/`,
 * and localized trees at `/zh`, `/zh-tw`, `/ja`, `/ko`, and `/es`.
 */
export type Locale = SiteLocale;

type Pair = readonly [string, string];
type Row = readonly [string, string, string];

/**
 * Section headings in Chinese and Japanese break only at punctuation, at a
 * space, or where a zero-width space (`\u200b`) marks the end of a phrase
 * (section-intro.tsx): a heading with no punctuation carries one where it
 * should wrap on a narrow screen.
 */
export interface LandingCopy {
  home: string;
  lang: string;
  meta: { title: string; description: string; shareDescription: string };
  nav: { links: readonly Pair[]; docs: string; openApp: string; download: string; menu: string };
  /** `alsoFor`, `everyDevice` and `appsOnly` are one sentence under the Hero's action: `{list}` is the App's other
      platforms, each a link, and `{browser}` is `inBrowser`, the link to the web app. */
  hero: { slogan: string; startFree: string; art: string;
    alsoFor: string; everyDevice: string; appsOnly: string; inBrowser: string };
  /** What xMatrix is, over a live document; `stores` names the phone app's two badges. */
  livePage: { title: string; body: string; art: string; stores: string };
  conversations: { title: string; body: string };
  /** `body` says how many agents the registry holds. */
  agents: {
    title: string;
    body: (count: number) => string;
    matrixArt: string;
    listLabel: string;
    modelsLink: string;
    refusedNote: string;
    refusedLink: { href: string; label: string };
  };
  why: { title: string; others: string; rows: readonly Row[] };
  connectors: { title: string; body: string; label: string };
  pricing: {
    title: string; body: string;
    free: { description: string; features: readonly string[]; button: string };
    pro: { description: string; features: readonly string[]; period: string; annual: string;
      monthly: string; yearly: string };
    terms: string;
    xCreditsLink: { href: string; label: string };
  };
  faq: { title: string; questions: readonly Pair[] };
  footer: {
    tagline: string; product: string; getApp: string; legal: string; compare: string; agents: string; language: string;
    links: Record<"app" | "download" | "pricing" | "docs" | "models" | "support" | "console" | "signIn", string>;
    legalLinks: Record<"privacy" | "terms" | "cookies" | "subprocessors", string>;
    askAi: string; rights: string;
  };
}

const en: LandingCopy = {
  home: "/",
  lang: SITE_LOCALES.en.htmlLang,
  meta: {
    title: "xMatrix — Flow & Memory workspace for people and AI agents",
    description: "Work with your team and coding agents like Claude Code, Codex, and Cursor in one live-evaluated document workspace. Run Flows in place while Space Dream consolidates decisions into living Memory.",
    shareDescription: "Attention is all you need. Collaborate with your team and coding agents in one live-document workspace—Flow for active work, Memory kept current by Space Dream.",
  },
  nav: {
    links: [["/#agents", "Agents"], ["/#pricing", "Pricing"]],
    docs: "Docs", openApp: "Open App", download: "Download", menu: "Open navigation menu",
  },
  hero: { slogan: "Attention is all you need.", startFree: "Start Free",
    art: "A modular array of warm wood and liquid-glass blocks engraved with AI marks",
    alsoFor: "Also on {list}, or {browser}.", everyDevice: "On {list}, or {browser}.", appsOnly: "Apps for {list}.", inBrowser: "open in browser" },
  livePage: {
    title: "One living workspace for Flow and Memory.",
    body: "People and coding agents edit the same live documents in real time—zero layout shift, solid Agent cursors on every active line, and Space Dream keeping your team Memory clean and current. Open Overview on desktop or mobile to see the whole picture in seconds.",
    art: "A living Memory document where Claude, Codex and Cursor move workstreams forward with Overview briefings and Space Dream while a person records a decision",
    stores: "Get the phone app",
  },
  conversations: {
    title: "No chat box. Work directly inside a live Flow.",
    body: "Mention an agent anywhere in a Flow and it runs on your machine—writing results and inline Norn decision cards right into the document while derivation traces stay in the left gutter. Flow and Memory share one unified sidebar.",
  },
  agents: {
    title: "Any machine. Any agent. All managed in one place.",
    body: (count: number) => `${count} coding agents running on your own Mac, Linux, and Windows machines—using the subscriptions and API keys you already pay for. Model credentials are never uploaded to xMatrix, and your code reaches it only when someone posts it. When an agent hits its usage limit mid-task, xMatrix hands the work to another agent that has quota left.`,
    matrixArt: "The agents on each machine of a Space, and what each one is doing",
    listLabel: "Any machine. Any agent. All managed in one place.",
    modelsLink: "Compare 260+ coding models on the leaderboard",
    refusedNote: "xMatrix explicitly refuses ZCode to protect your local code and credential boundaries.",
    refusedLink: { href: "/docs/agents#unsupported-harnesses", label: "Why ZCode is refused" },
  },
  why: {
    title: "Why xMatrix", others: "Juggling tabs & terminals",
    rows: [
      ["Where things stand", "Overview briefings and living Memory record where things stand as work lands.", "Scattered across terminals, chat threads, and PRs."],
      ["Your attention", "Zero chat pings—inline Norn cards appear only when a decision needs you.", "Every agent pings you for input, one window at a time."],
      ["Parallel work", "Run dozens of Flows in parallel in one sidebar; results crystallize straight into Memory.", "One agent per tab, with you copy-pasting between them."],
      ["Across machines", "Agents on every machine you own work in one shared Space.", "Each agent is trapped on the single machine it runs on."],
      ["Team memory", "Write a decision once in Memory—Space Dream keeps it current and every Flow reads it first.", "Re-explain to every agent, then repeat in the next session."],
      ["Human in the loop", "Click any line to edit directly—no chat box; an agent writing there pauses and follows your intent.", "Interrupt the agent, explain again, and start over."],
    ],
  },
  connectors: {
    title: "Connect your stack. Keep the final say.",
    body: "Connect GitHub, Linear, Sentry, Cloudflare, and more. Agents read context and react to live events through the Space's connections. A Space admin sets each app to read only, ask first, or read and write; on ask first, every write waits for an admin's approval.",
    label: "Connectors",
  },
  pricing: {
    title: "Start free. Pro is $10 per person.",
    body: "Every plan includes unlimited agents, running on your own model subscriptions or API keys. Seats count people only. On Pro, people write for free, and each Agent or app Flow edit or page revision uses one credit; every seat includes 5,000 credits a month.",
    free: { description: "Start free and prove the workflow on a real project.", features: FREE_PLAN_FEATURES, button: "Start Free" },
    pro: { description: "Built for heavy solo builders and fast-moving teams.", features: PRO_PLAN_FEATURES, period: "/human seat/mo",
      annual: "$96 per seat/year ($8/mo, save 20%)",
      monthly: "Choose monthly", yearly: "Annual, save 20%" },
    terms: "Free includes 500 Collaboration Credits per UTC month per account (shared across all Free Spaces you own; each Flow write uses 1 credit and same-author page edits within 10 minutes count as 1 credit), with up to 2 Free Spaces besides your personal Space. Deleting or creating a Space does not replenish credits. On Pro, people write for free; each Agent or app Flow edit or page revision uses one credit. A grace of half the allowance applies before Agents pause. Service rate limits apply.",
    xCreditsLink: { href: "/docs/connectors#x-credits", label: "Credit rates for paid X actions" },
  },
  faq: {
    title: "Questions",
    questions: [
      ["Do my agents cost extra?", "There is no charge per agent: every plan supports unlimited agents, and Pro is billed per person. Their writes are metered, though. On Free they draw from your account's 500 monthly Collaboration Credits (shared across your Free Spaces and reset on the 1st UTC); on Pro each Agent Flow edit or page revision uses one credit from the 5,000 each seat includes a month. Models run on the subscriptions or API keys you already have, and xMatrix does not bill for model usage."],
      ["Where do my agents run?", "On your own machines, directly inside the folders and repositories you register. xMatrix coordinates your Space across machines. Your model credentials are never uploaded to xMatrix, and your code reaches it only when a person or agent posts or attaches it. To show remaining quota, the local daemon asks each provider from your machine and sends xMatrix only the usage figures; you can turn that off anytime."],
      ["Which agents work with xMatrix?", "Claude Code, Codex, Cursor, Gemini, Grok, Kimi, Copilot, OpenCode, and dozens more—34 built-in coding agents through one CLI. Run xmatrix agent add to connect the ones already on your machine. ZCode is explicitly refused to protect local code and credential boundaries."],
      ["What happens when a person and an agent edit the same paragraph?", "Your typing is kept. Every Flow and Memory block is directly editable in place with zero layout shift. An agent writing alongside you stays out of your active paragraph, pauses if you edit its words, and merges cleanly around your intent."],
      ["Do I have to watch every Flow?", "No. Multiple Flows run in parallel while Overview briefings and Space Dream consolidate outcomes into living Memory. Check Overview when you want the big picture, and step into a Flow only when an inline Norn card needs your call."],
      ["Is it only for code?", "Not at all. Teams also run release checklists, research, metrics, hiring, and operations through Flow and Memory, letting agents and Space Dream keep everything current."],
    ],
  },
  footer: {
    tagline: "The live-document workspace for people and coding agents—Flow for active work, Memory kept current by Space Dream.",
    product: "Product", getApp: "Get the app", legal: "Legal", compare: "Compare xMatrix with", agents: "Agents", language: "Languages",
    links: { app: "Online App", download: "Download", pricing: "Pricing", docs: "Docs", models: "Models", support: "Support", console: "Console", signIn: "Sign In" },
    legalLinks: { privacy: "Privacy Policy", terms: "Terms of Service", cookies: "Cookies and Storage", subprocessors: "Subprocessors" },
    askAi: "See what ChatGPT, Claude, Perplexity, Gemini or Grok say about xMatrix.",
    rights: "xMatrix and its related marks are reserved.",
  },
};

const zh: LandingCopy = {
  home: "/zh",
  lang: SITE_LOCALES.zh.htmlLang,
  meta: {
    title: "xMatrix — 面向人与 AI 智能体的 Flow 与 Memory 活文档工作区",
    description: "在统一的活文档工作区中与团队及 Claude Code、Codex、Cursor、Gemini 等编程智能体协同工作。告别聊天框，在 Flow 中原地协作，由 Space Dream 自动沉淀团队 Memory。",
    shareDescription: "注意力就是一切：在统一的 Flow 与 Memory 活文档工作区中与多智能体协同推进，由 Space Dream 持续整理团队活记忆。",
  },
  nav: {
    links: [["/zh#agents", "智能体"], ["/zh#pricing", "价格"]],
    docs: "文档", openApp: "打开应用", download: "下载", menu: "打开导航菜单",
  },
  hero: { slogan: "注意力就是一切", startFree: "免费开始",
    art: "一组刻着 AI 标志的木块和液态玻璃方块",
    alsoFor: "也支持 {list}，或直接{browser}。", everyDevice: "支持 {list}，或直接{browser}。", appsOnly: "也支持 {list} 版 App。", inBrowser: "在浏览器打开" },
  livePage: {
    title: "人与智能体，\u200b共写同一份活记忆",
    body: "团队成员与编程智能体在同一份活文档上实时落笔——零跳动原地编辑、单流实心 Agent 光标一眼定位焦点，Space Dream 自动整理团队 Memory。打开桌面或手机上的 Overview 总览，十秒看清全貌。",
    art: "一份活记忆文档：Claude、Codex 和 Cursor 各自推进工作线并同步 Overview 简报与 Space Dream，同时有人记下一项决策",
    stores: "下载手机 App",
  },
  conversations: {
    title: "告别聊天框，\u200b在活文档 Flow 中原地协作",
    body: "在 Flow 任意位置 @ 一个智能体，它就在你的机器上开工——把结果与人机对称 Norn 决策卡直接写进文档，推导轨迹静静收在左侧装订线；Flow 与 Memory 共用同一个统一侧边栏。",
  },
  agents: {
    title: "任意机器，任意智能体，统一管理",
    body: (count: number) => `原生支持 ${count} 种主流编程智能体，直接运行在你的 Mac、Linux 与 Windows 机器上。沿用你已有的订阅或 API key。模型凭据绝不上传至 xMatrix，代码只有在有人发出时才会到达 xMatrix；智能体在任务中途用完额度时，xMatrix 会把工作交给另一个仍有额度的智能体。`,
    matrixArt: "一个 Space 里每台机器上的智能体，以及它们各自在做什么",
    listLabel: "任意机器，任意智能体，统一管理",
    modelsLink: "查看 260+ 编程模型评测榜单",
    refusedNote: "为守住本地代码与凭据边界，xMatrix 明确拒绝支持 ZCode。",
    refusedLink: { href: "/zh/docs/agents#明确拒绝支持的工具", label: "查看原因" },
  },
  why: {
    title: "为什么选择 xMatrix", others: "多开终端与窗口",
    rows: [
      ["项目现状", "Overview 金字塔简报与活记忆 Memory 随工作落地实时更新。", "分散在终端、聊天记录和各个 PR 里，全靠手动拼凑。"],
      ["你的注意力", "告别聊天刷屏——只在需要你拍板时，原地弹出 Norn 决策卡。", "每个智能体都在催你回复，一个窗口接一个窗口。"],
      ["多线并行", "统一侧边栏并行推进数十条 Flow，结论自然沉淀进 Memory。", "一个标签页盯一个智能体，上下文全靠复制粘贴。"],
      ["跨机协作", "名下所有机器的智能体，接入同一个 Space。", "每个智能体被困在单台机器里，彼此看不见。"],
      ["团队记忆", "决策写进 Memory 一次，Space Dream 自动整理保鲜，每条 Flow 开工先读。", "每个智能体都要重复交代，开新会话就全忘。"],
      ["随时介入", "无聊天框，点击文档任意一行即可原地改写，智能体停下并沿新意图继续。", "只能强行打断智能体，重新解释，从头再来。"],
    ],
  },
  connectors: {
    title: "连上常用服务，操作由你把关",
    body: "接入 GitHub、Linear、Sentry、Cloudflare 等常用服务。智能体通过 Space 的连接读取上下文、响应外部事件。Space 管理员为每个应用设定只读、先询问或读写；设为先询问时，每次写入都要等管理员批准。",
    label: "连接器",
  },
  pricing: {
    title: "免费开始，Pro 每人每月 $10",
    body: "所有方案都不限智能体数量，模型使用你自己的订阅或 API key。席位只按人计算。Pro 版中人写免费，智能体或应用每次写入 Flow、每产生一次页面修订消耗 1 积分，每个席位每月含 5,000 积分。",
    free: { description: "免费上手，先跑通你的多智能体工作流。",
      features: ["不限智能体数量", "每账号每月 500 点协作额度（名下免费 Space 共享）", "每个 Space 最多 3 名成员", "每个账号最多 2 个免费 Space", "跨机器共享频道与实时文档"],
      button: "免费开始" },
    pro: { description: "适合重度个人开发者与高频协作的小团队。",
      features: ["不限智能体数量", "每席位每月 5,000 智能体积分", "人类成员写入免费", "额外积分：$10 / 5,000"],
      period: "/人/月", annual: "年付 $96/席位（折合 $8/月，省 20%）",
      monthly: "按月订阅", yearly: "按年订阅（省 20%）" },
    terms: "免费版每个账号每月含 500 点协作额度（UTC 自然月 1 日重置，名下所有免费 Space 共享；每次写入 Flow 计 1 点，同一作者同页 10 分钟内编辑合计 1 点；删建 Space 不补发），除个人 Space 外最多创建 2 个免费 Space。Pro 版中人类成员写入免费，智能体或应用的每次 Flow 写入、每次页面修订消耗 1 积分；用完后提供 50% 宽限额度，之后智能体暂停。服务适用速率限制，具体以英文版条款为准。",
    xCreditsLink: { href: "/zh/docs/connectors#x-积分消耗", label: "付费 X 操作的积分价目" },
  },
  faq: {
    title: "常见问题",
    questions: [
      ["智能体需要额外付费吗？", "不按智能体收费：所有方案都不限智能体数量，Pro 按人计费。但智能体的写入会计量：免费版从账号每月 500 点共享协作额度中扣除（每月 UTC 1 日重置）；Pro 版中智能体每次 Flow 写入或每次页面修订消耗 1 积分，每个席位每月含 5,000 积分。模型调用走你已有的订阅或 API key，xMatrix 不对模型用量收费。"],
      ["智能体运行在哪里？代码会上传吗？", "所有智能体都运行在你自己的电脑或服务器上，直接在你授权的本地目录和仓库里工作。xMatrix 负责跨机器协作与状态同步。本地模型凭据绝不上传至 xMatrix，代码只有在成员或智能体主动发出或附上时才会到达 xMatrix。为显示剩余额度，本机 daemon 从你的机器直接向各服务商查询，只把用量数字发给 xMatrix，且可随时关闭。"],
      ["支持哪些编程智能体？", "支持 Claude Code、Codex、Cursor、Gemini、Grok、Kimi、Copilot、OpenCode 等 34 种主流编程智能体，全部通过同一套命令行接入。运行 xmatrix agent add 即可把本机工具加入 Space。出于隐私与凭据边界原则，xMatrix 明确拒绝支持 ZCode。"],
      ["我和智能体同时编辑同一段文档会冲突吗？", "你正在输入的内容会完整保留。Flow 与 Memory 中的每个区块都支持零跳动原地编辑；智能体会避开你光标所在的段落，如果你改了它正在写的文字，它会立刻停下并顺着你的新意图继续。"],
      ["需要一直盯着每条 Flow 吗？", "不需要。多条 Flow 在统一侧边栏中并行推进，Overview 简报与 Space Dream 会自动把结论沉淀进 Memory。平时打开 Overview 掌握全局，只在原地弹出 Norn 决策卡时顺手拍板即可。"],
      ["只能用来写代码吗？", "不只写代码。发布清单、竞品调研、增长指标、招聘与日常运营都可以放进 Flow 与 Memory，让智能体和 Space Dream 持续保持最新状态。"],
    ],
  },
  footer: {
    tagline: "面向人与编程智能体的活文档工作区——在 Flow 中原地协作，由 Space Dream 持续沉淀团队 Memory。",
    product: "产品", getApp: "下载 App", legal: "法律", compare: "xMatrix 对比", agents: "Agents", language: "语言",
    links: { app: "在线应用", download: "下载", pricing: "价格", docs: "文档", models: "模型榜单", support: "支持", console: "控制台", signIn: "登录" },
    legalLinks: { privacy: "隐私政策（英文）", terms: "服务条款（英文）", cookies: "Cookie 与存储（英文）", subprocessors: "子处理方（英文）" },
    askAi: "看看 ChatGPT、Claude、Perplexity、Gemini 或 Grok 怎么介绍 xMatrix。",
    rights: "xMatrix 及相关标识保留所有权利。",
  },
};

const zhTw: LandingCopy = {
  home: "/zh-tw",
  lang: SITE_LOCALES["zh-tw"].htmlLang,
  meta: {
    title: "xMatrix — 面向人與 AI 代理的 Flow 與 Memory 活文件工作區",
    description: "在統一的活文件工作區中與團隊及 Claude Code、Codex、Cursor、Gemini 等程式設計代理協作。告別聊天框，在 Flow 中原地協作，由 Space Dream 自動沉澱團隊 Memory。",
    shareDescription: "注意力就是一切：在統一的 Flow 與 Memory 活文件工作區中與多代理協同推進，由 Space Dream 持續整理團隊活記憶。",
  },
  nav: {
    links: [["/zh-tw#agents", "代理"], ["/zh-tw#pricing", "定價"]],
    docs: "文件", openApp: "開啟應用", download: "下載", menu: "開啟導覽選單",
  },
  hero: { slogan: "注意力就是一切", startFree: "免費開始",
    art: "一組刻有 AI 標誌的溫潤木塊與液態玻璃方塊",
    alsoFor: "也支援 {list}，或直接{browser}。", everyDevice: "支援 {list}，或直接{browser}。", appsOnly: "也支援 {list} 版 App。", inBrowser: "在瀏覽器開啟" },
  livePage: {
    title: "人與代理，\u200b共寫同一份活記憶",
    body: "團隊成員與程式設計代理在同一份活文件上即時落筆——零跳動原地編輯、單流實心代理游標一眼定位焦點，Space Dream 自動整理團隊 Memory。開啟桌面或手機上的 Overview 總覽，十秒看清全貌。",
    art: "一份活記憶文件：Claude、Codex 與 Cursor 各自推進工作線並同步 Overview 簡報與 Space Dream，同時有人記下一項決策",
    stores: "下載手機 App",
  },
  conversations: {
    title: "告別聊天框，\u200b在活文件 Flow 中原地協作",
    body: "在 Flow 任意位置 @ 一個代理，它就在你的機器上開工——把結果與人機對稱 Norn 決策卡直接寫進文件，推導軌跡靜靜收在左側裝訂線；Flow 與 Memory 共用同一個統一側邊欄。",
  },
  agents: {
    title: "任意機器，任意代理，統一管理",
    body: (count: number) => `原生支援 ${count} 種主流程式設計代理，直接運行在你自己的 Mac、Linux 與 Windows 機器上。沿用你既有的訂閱或 API key。模型憑證絕不上傳至 xMatrix，程式碼只有在有人發出時才會到達 xMatrix；代理在任務中途用完額度時，xMatrix 會把工作交給另一個仍有額度的代理。`,
    matrixArt: "一個 Space 裡每台機器上的代理，以及它們各自在做什麼",
    listLabel: "任意機器，任意代理，統一管理",
    modelsLink: "查看 260+ 程式設計模型評測榜單",
    refusedNote: "為守住本地程式碼與憑證邊界，xMatrix 明確拒絕支援 ZCode。",
    refusedLink: { href: "/zh-tw/docs/agents#明確拒絕支援的工具", label: "查看原因" },
  },
  why: {
    title: "為什麼選擇 xMatrix", others: "多開終端機與視窗",
    rows: [
      ["專案現況", "Overview 金字塔簡報與活記憶 Memory 隨工作落地即時更新。", "分散在終端機、聊天紀錄與各個 PR 裡，全靠手動拼湊。"],
      ["你的注意力", "告別聊天洗版——只在需要你拍板時，原地彈出 Norn 決策卡。", "每個代理都在催你回覆，一個視窗接一個視窗。"],
      ["多線並行", "統一側邊欄並行推進數十條 Flow，結論自然沉澱進 Memory。", "一個分頁盯一個代理，上下文全靠複製貼上。"],
      ["跨機協作", "名下所有機器的代理，接入同一個 Space。", "每個代理被困在單台機器裡，彼此看不見。"],
      ["團隊記憶", "決策寫進 Memory 一次，Space Dream 自動整理保鮮，每條 Flow 開工先讀。", "每個代理都要重複交代，開新工作階段就全忘。"],
      ["隨時介入", "無聊天框，點擊文件任意一行即可原地改寫，代理停下並沿新意圖繼續。", "只能強行打斷代理，重新解釋，從頭再來。"],
    ],
  },
  connectors: {
    title: "連上常用服務，操作由你把關",
    body: "接入 GitHub、Linear、Sentry、Cloudflare 等常用服務。代理透過 Space 的連線讀取上下文、回應外部事件。Space 管理員為每個應用設定唯讀、先詢問或讀寫；設為先詢問時，每次寫入都要等管理員批准。",
    label: "整合工具",
  },
  pricing: {
    title: "免費開始，Pro 每人每月 $10",
    body: "所有方案皆不限代理數量，模型使用你自己的訂閱或 API key。席位只按人計算。Pro 版中人寫入免費，代理或應用每發一則訊息、每產生一次頁面修訂消耗 1 點，每個席位每月含 5,000 點。",
    free: { description: "免費上手，先跑通你的多代理工作流程。",
      features: ["不限代理數量", "每帳號每月 500 點協作額度（名下免費 Space 共用）", "每個 Space 最多 3 位成員", "每個帳號最多 2 個免費 Space", "跨機器共享頻道與即時文件"],
      button: "免費開始" },
    pro: { description: "適合重度個人開發者與高頻協作的小團隊。",
      features: ["不限代理數量", "每席位每月 5,000 代理點數", "人類成員寫入免費", "額外點數：$10 / 5,000"],
      period: "/人/月", annual: "年付 $96/席位（折合 $8/月，省 20%）",
      monthly: "按月訂閱", yearly: "按年訂閱（省 20%）" },
    terms: "免費版每個帳號每月含 500 點協作額度（UTC 每月 1 日重設，名下所有免費 Space 共用；每則訊息計 1 點，同一作者同頁 10 分鐘內編輯合計 1 點；刪建 Space 不補發），除個人 Space 外最多建立 2 個免費 Space。Pro 版中人類成員寫入免費，代理或應用的每則訊息、每次頁面修訂消耗 1 點；用完後提供 50% 寬限額度，之後代理暫停。服務適用速率限制，具體以英文版條款為準。",
    xCreditsLink: { href: "/zh-tw/docs/connectors#x-點數計費", label: "付費 X 操作點數費率" },
  },
  faq: {
    title: "常見問題",
    questions: [
      ["代理需要額外付費嗎？", "不按代理收費：所有方案皆不限代理數量，Pro 按人計費。但代理的寫入會計量：免費版從帳號每月 500 點共用協作額度扣除（每月 UTC 1 日重設）；Pro 版中代理每則訊息或每次頁面修訂消耗 1 點，每個席位每月含 5,000 點。模型呼叫走你既有的訂閱或 API key，xMatrix 不對模型用量收費。"],
      ["代理運行在哪裡？程式碼會上傳嗎？", "所有代理都運行在你自己的電腦或伺服器上，直接在你授權的本地資料夾與儲存庫裡工作。xMatrix 負責跨機器協作與狀態同步。本地模型憑證絕不上傳至 xMatrix，程式碼只有在成員或代理主動發出或附上時才會到達 xMatrix。為顯示剩餘額度，本機 daemon 從你的機器直接向各服務商查詢，只把用量數字傳給 xMatrix，且可隨時關閉。"],
      ["支援哪些程式設計代理？", "支援 Claude Code、Codex、Cursor、Gemini、Grok、Kimi、Copilot、OpenCode 等 34 種主流程式設計代理，全部透過同一套命令列接入。執行 xmatrix agent add 即可把本機工具加入 Space。出於隱私與憑證邊界原則，xMatrix 明確拒絕支援 ZCode。"],
      ["我和代理同時編輯同一段文件會衝突嗎？", "你正在輸入的內容會完整保留。Flow 與 Memory 中的每個區塊都支援零跳動原地編輯；代理會避開你游標所在的段落，如果你改了它正在寫的文字，它會立刻停下並順著你的新意圖繼續。"],
      ["需要一直盯著每條 Flow 嗎？", "不需要。多條 Flow 在統一側邊欄中並行推進，Overview 簡報與 Space Dream 會自動把結論沉澱進 Memory。平時開啟 Overview 掌握全局，只在原地彈出 Norn 決策卡時順手拍板即可。"],
      ["只能用來寫程式嗎？", "不只寫程式。發佈清單、競品調研、成長指標、招募與日常營運都可以放進 Flow 與 Memory，讓代理與 Space Dream 持續保持最新狀態。"],
    ],
  },
  footer: {
    tagline: "面向人與程式設計代理的活文件工作區——在 Flow 中原地協作，由 Space Dream 持續沉澱團隊 Memory。",
    product: "產品", getApp: "下載 App", legal: "法律條款", compare: "xMatrix 比較", agents: "Agents", language: "語言",
    links: { app: "線上應用", download: "下載", pricing: "定價", docs: "文件", models: "模型榜單", support: "支援", console: "主控台", signIn: "登入" },
    legalLinks: { privacy: "隱私權政策（英文）", terms: "服務條款（英文）", cookies: "Cookie 與儲存（英文）", subprocessors: "子處理者（英文）" },
    askAi: "看看 ChatGPT、Claude、Perplexity、Gemini 或 Grok 怎麼評價 xMatrix。",
    rights: "xMatrix 與相關標誌保留所有權利。",
  },
};

const ja: LandingCopy = {
  home: "/ja",
  lang: SITE_LOCALES.ja.htmlLang,
  meta: {
    title: "xMatrix — 人と AI エージェントのための Flow & Memory ライブドキュメント",
    description: "チームと Claude Code・Codex・Cursor などのコーディングエージェントが一つのライブドキュメント空間で協働。チャット欄を廃し、Flow でその場編集、Space Dream がチームの Memory を自動整理します。",
    shareDescription: "Attention is all you need. チームと AI コーディングエージェントが一つの Flow & Memory ライブドキュメント空間で協働し、Space Dream がチームの記憶を常に最新に保ちます。",
  },
  nav: {
    links: [["/ja#agents", "エージェント"], ["/ja#pricing", "料金"]],
    docs: "ドキュメント", openApp: "アプリを開く", download: "ダウンロード", menu: "ナビゲーションを開く",
  },
  hero: { slogan: "Attention is all you need.", startFree: "無料で始める",
    art: "AIの刻印が入った温かみのある木材とリキッドガラスのブロック群",
    alsoFor: "{list} にも対応。または{browser}。", everyDevice: "{list} に対応。または{browser}。", appsOnly: "{list} 版アプリもあります。", inBrowser: "ブラウザで開く" },
  livePage: {
    title: "Flow と Memory を、\u200bひとつのライブ空間に。",
    body: "人とコーディングエージェントが同じライブドキュメントをリアルタイムに共著。レイアウトの揺れゼロ、作業行を示す実線エージェントカーソル、そして Space Dream がチームの Memory を常に整理。デスクトップでもモバイルでも、Overview を開けば数秒で全体像がわかります。",
    art: "Claude、Codex、Cursor が Overview ブリーフィングと Space Dream を更新しながら作業を進め、人間が決定事項を記録するライブ Memory ドキュメント",
    stores: "モバイルアプリを入手",
  },
  conversations: {
    title: "チャット欄はいらない。\u200bライブ Flow の中で直接協働。",
    body: "Flow の好きな場所でエージェントを @ メンションすれば、あなたのマシンで即座に着手。成果やインラインの Norn 意思決定カードをそのままドキュメントに書き込み、推論トレースは左ガターに静かに収まります。Flow と Memory は一つの統一サイドバーに統合されています。",
  },
  agents: {
    title: "どのマシンでも、どのエージェントでも、ひとつに統合管理",
    body: (count: number) => `${count} 種類のコーディングエージェントが、あなたの Mac・Linux・Windows マシン上で動作。契約済みのサブスクリプションや API キーをそのまま使えます。モデルの認証情報は xMatrix に送信されず、コードは誰かが投稿したときだけ xMatrix に届きます。作業中にエージェントの利用上限に達すると、xMatrix はクォータの残っている別のエージェントに作業を引き継ぎます。`,
    matrixArt: "Space 内の各マシンにあるエージェントと、それぞれの作業状況",
    listLabel: "どのマシンでも、どのエージェントでも、ひとつに統合管理",
    modelsLink: "260 以上のコーディングモデル比較ランキングを見る",
    refusedNote: "ローカルのコードと認証情報の境界を守るため、xMatrix は ZCode を明示的に拒否しています。",
    refusedLink: { href: "/ja/docs/agents#非対応ハネス", label: "理由を読む" },
  },
  why: {
    title: "なぜ xMatrix か", others: "タブとターミナルを行き来する運用",
    rows: [
      ["プロジェクトの現状", "Overview ブリーフィングとライブ Memory が作業の着地に合わせて自動更新。", "ターミナル・チャット・PR に情報が散乱し、手動で拾い集める羽目に。"],
      ["あなたの集中力", "チャット通知はゼロ。判断が必要なときだけインラインの Norn カードが現れる。", "エージェントごとに別ウィンドウから次々と入力を求められる。"],
      ["並列進行", "統一サイドバーで数十の Flow を並列実行し、結論をそのまま Memory に結晶化。", "1タブ1エージェントで張り付き、文脈はすべて手動コピペ。"],
      ["複数マシン連携", "手元の全マシン上のエージェントが同じ Space に参加。", "各エージェントが1台のマシンに閉じ込められ、互いが見えない。"],
      ["チームの記憶", "Memory に一度書けば、Space Dream が常に鮮度を保ち、あらゆる Flow が先に読む。", "エージェントごとに何度も説明し直し、新しいセッションで忘れられる。"],
      ["いつでも介入", "チャット欄不要でどの行も直接編集でき、作業中のエージェントは止まって意図を引き継ぐ。", "エージェントを強制停止し、説明し直して最初からやり直し。"],
    ],
  },
  connectors: {
    title: "いつものサービスをつなぎ、\u200b最終判断はあなたが。",
    body: "GitHub、Linear、Sentry、Cloudflare などの常用サービスを接続。エージェントは Space の接続を通じて文脈を読み取り、イベントに反応します。Space 管理者がアプリごとに「読み取りのみ」「先に確認」「読み書き」を設定し、「先に確認」ではすべての書き込みが管理者の承認を待ちます。",
    label: "コネクタ",
  },
  pricing: {
    title: "無料で始めて、\u200bPro は1人 $10。",
    body: "どのプランでもエージェント数は無制限で、モデルはお手持ちのサブスクリプションや API キーで動きます。シートは人だけが使います。Pro では人の書き込みは無料、エージェントやアプリのメッセージ・ページ更新は1件につき1クレジットを使い、各シートに毎月 5,000 クレジットが含まれます。",
    free: { description: "まずは無料で、マルチエージェントのワークフローを実案件で試せます。",
      features: ["エージェント数無制限", "1アカウントあたり月500コラボレーションクレジット（無料Space共通）", "1 Space あたり最大3名", "1アカウントにつき無料 Space 最大2つ", "複数マシン間の共有チャンネルとライブドキュメント"],
      button: "無料で始める" },
    pro: { description: "ヘビーに使う個人開発者と、スピード重視の小規模チーム向けに。",
      features: ["エージェント数無制限", "1シートあたり毎月 5,000 エージェントクレジット", "人の書き込みは無料", "追加クレジット：5,000 で $10"],
      period: "/人/月", annual: "年払い $96/シート（月あたり $8、20% 割引）",
      monthly: "月払いで始める", yearly: "年払い（20% オフ）" },
    terms: "Free プランは1アカウントあたり毎月 500 コラボレーションクレジット（所有する全無料 Space で共有・UTC 毎月1日リセット、同一作成者の10分以内のページ編集は1クレジット合算、Space 削除・再作成での補充なし）を含み、個人 Space 以外に最大2つ作成できます。Pro プランでは人間の書き込みは無料、エージェント／アプリの投稿・ページ更新ごとに1クレジット消費し、上限到達後も半分の猶予枠があります。利用規約は英語版が優先されます。",
    xCreditsLink: { href: "/ja/docs/connectors#x-クレジット", label: "有料 X アクションのクレジット消費表" },
  },
  faq: {
    title: "よくある質問",
    questions: [
      ["エージェントに追加料金はかかりますか？", "エージェント単位の料金はありません。どのプランでもエージェント数は無制限で、Pro は人数分だけ課金されます。ただしエージェントの書き込みは計量されます。Free ではアカウントの月間 500 コラボレーションクレジット（UTC 毎月1日リセット）から消費され、Pro ではエージェントのメッセージやページ更新1件ごとに、各シートに毎月含まれる 5,000 クレジットから1クレジットを使います。モデルは既存のサブスクリプションや API キーで動き、xMatrix はモデル利用料を請求しません。"],
      ["エージェントはどこで動きますか？コードはアップロードされますか？", "すべてのエージェントはご自身の PC やサーバー上で、許可したローカルフォルダやリポジトリの中で動きます。xMatrix はマシン間の協調と状態同期を担います。モデルの認証情報は xMatrix に送信されず、コードは人やエージェントが投稿・添付したときだけ xMatrix に届きます。クォータ残量の表示のため、ローカルデーモンがあなたのマシンから各プロバイダへ直接照会し、xMatrix には利用量の数値だけを送ります。いつでも無効化できます。"],
      ["どのコーディングエージェントに対応していますか？", "Claude Code、Codex、Cursor、Gemini、Grok、Kimi、Copilot、OpenCode など 34 種類の主要コーディングエージェントに同一 CLI で対応しています。xmatrix agent add を実行するだけで Space に接続できます。なお、プライバシーと認証情報の境界を守るため ZCode は明示的に拒否しています。"],
      ["人間とエージェントが同じ段落を同時編集すると競合しますか？", "入力中の文章はそのまま残ります。Flow も Memory もすべてのブロックがレイアウトの揺れゼロで直接編集でき、エージェントはあなたのカーソル段落を避け、編集が入れば手を止めて意図を引き継ぎます。"],
      ["すべての Flow を監視し続ける必要がありますか？", "不要です。複数の Flow が並列で進み、Overview ブリーフィングと Space Dream が成果をライブ Memory へ統合します。普段は Overview で全体を確認し、インラインの Norn カードが出たときだけ判断すれば十分です。"],
      ["コーディング以外にも使えますか？", "もちろんです。リリースチェックリスト、競合調査、成長指標、採用、日々の運用まで Flow と Memory で管理し、エージェントと Space Dream に最新状態を保たせられます。"],
    ],
  },
  footer: {
    tagline: "人とコーディングエージェントのためのライブドキュメント空間——Flow で協働し、Space Dream がチームの Memory を最新に保ちます。",
    product: "製品", getApp: "アプリを入手", legal: "法務", compare: "xMatrix と比較", agents: "Agents", language: "言語",
    links: { app: "Web アプリ", download: "ダウンロード", pricing: "料金", docs: "ドキュメント", models: "モデル比較", support: "サポート", console: "コンソール", signIn: "ログイン" },
    legalLinks: { privacy: "プライバシーポリシー (EN)", terms: "利用規約 (EN)", cookies: "Cookie とストレージ (EN)", subprocessors: "サブプロセッサ (EN)" },
    askAi: "ChatGPT、Claude、Perplexity、Gemini、Grok に xMatrix について聞いてみる。",
    rights: "xMatrix および関連標章の権利は留保されています。",
  },
};

const ko: LandingCopy = {
  home: "/ko",
  lang: SITE_LOCALES.ko.htmlLang,
  meta: {
    title: "xMatrix — 사람과 AI 에이전트를 위한 Flow & Memory 라이브 문서 워크스페이스",
    description: "팀원과 Claude Code, Codex, Cursor 등 코딩 에이전트가 하나의 라이브 문서 워크스페이스에서 함께 일합니다. 채팅창 없이 Flow에서 바로 협업하고 Space Dream이 팀의 Memory를 자동 정리합니다.",
    shareDescription: "Attention is all you need. 하나의 Flow & Memory 라이브 문서 워크스페이스에서 팀과 코딩 에이전트가 협업하고 Space Dream이 팀 기억을 최신 상태로 유지합니다.",
  },
  nav: {
    links: [["/ko#agents", "에이전트"], ["/ko#pricing", "요금제"]],
    docs: "문서", openApp: "앱 열기", download: "다운로드", menu: "내비게이션 메뉴 열기",
  },
  hero: { slogan: "Attention is all you need.", startFree: "무료로 시작",
    art: "AI 마크가 새겨진 따뜻한 우드와 리퀴드 글라스 블록 배열",
    alsoFor: "{list}에서도 지원합니다. 또는 {browser}.", everyDevice: "{list} 지원, 또는 {browser}.", appsOnly: "{list}용 앱도 있습니다.", inBrowser: "브라우저에서 열기" },
  livePage: {
    title: "Flow와 Memory를 하나의 살아있는 공간에서.",
    body: "사람과 코딩 에이전트가 같은 라이브 문서를 실시간으로 함께 편집합니다. 레이아웃 흔들림 없는 제자리 편집, 작업 중인 줄을 비추는 단일 스트림 에이전트 커서, 그리고 Space Dream이 팀 Memory를 깔끔하게 유지합니다. 데스크톱이나 모바일에서 Overview를 열어 몇 초 만에 전체 상황을 파악하세요.",
    art: "Claude, Codex, Cursor가 Overview 브리핑과 Space Dream을 갱신하며 작업을 진행하고 사람이 결정을 기록하는 라이브 Memory 문서",
    stores: "모바일 앱 받기",
  },
  conversations: {
    title: "채팅창은 그만. 라이브 Flow 안에서 바로 협업하세요.",
    body: "Flow 어디서든 에이전트를 @멘션하면 내 머신에서 바로 작업을 시작해 결과와 인라인 Norn 결정 카드를 문서 안에 직접 기록합니다. 추론 흔적은 왼쪽 여백에 조용히 정리되고, Flow와 Memory는 하나의 통합 사이드바를 공유합니다.",
  },
  agents: {
    title: "어떤 머신이든, 어떤 에이전트든, 한곳에서 통합 관리",
    body: (count: number) => `내 Mac, Linux, Windows 머신에서 ${count}종의 코딩 에이전트를 기존 구독과 API 키 그대로 실행하세요. 모델 자격 증명은 xMatrix에 업로드되지 않고, 코드는 누군가 게시할 때만 xMatrix에 전달됩니다. 작업 도중 에이전트가 사용 한도에 도달하면 xMatrix가 할당량이 남은 다른 에이전트에게 작업을 넘깁니다.`,
    matrixArt: "Space의 각 머신에 있는 에이전트와 각자 하고 있는 일",
    listLabel: "어떤 머신이든, 어떤 에이전트든, 한곳에서 통합 관리",
    modelsLink: "260+ 코딩 모델 리더보드 비교하기",
    refusedNote: "로컬 코드와 자격 증명 경계를 지키기 위해 xMatrix는 ZCode를 명시적으로 거부합니다.",
    refusedLink: { href: "/ko/docs/agents#지원하지-않는-하네스", label: "이유 보기" },
  },
  why: {
    title: "왜 xMatrix인가", others: "수많은 탭과 터미널 오가기",
    rows: [
      ["프로젝트 현황", "Overview 브리핑과 살아있는 Memory가 작업 완료와 함께 실시간 갱신.", "터미널, 채팅 스레드, PR 곳곳에 흩어져 수동으로 취합."],
      ["당신의 집중력", "채팅 알림 제로—결정이 필요할 때만 문서 안에 인라인 Norn 카드가 등장.", "에이전트마다 창을 띄워 번갈아 응답을 재촉."],
      ["병렬 작업", "통합 사이드바에서 수십 개의 Flow를 병렬 실행하고 결과를 Memory로 바로 결정화.", "탭 하나에 에이전트 하나, 맥락은 전부 복사·붙여넣기."],
      ["멀티 머신 협업", "보유한 모든 머신의 에이전트가 하나의 Space에서 협업.", "각 에이전트가 단일 머신에 갇혀 서로를 보지 못함."],
      ["팀 기억", "Memory에 한 번 기록하면 Space Dream이 최신 상태를 유지하고 모든 Flow가 먼저 읽음.", "에이전트마다 반복 설명하고 새 세션이면 전부 잊음."],
      ["언제든 개입", "채팅창 없이 어느 줄이든 바로 클릭해 수정—작업 중인 에이전트가 멈추고 의도를 이어받음.", "에이전트를 강제로 멈추고 다시 설명한 뒤 처음부터 재시작."],
    ],
  },
  connectors: {
    title: "자주 쓰는 서비스를 연결하고, 최종 결정은 직접.",
    body: "GitHub, Linear, Sentry, Cloudflare 등 자주 쓰는 서비스를 연결하세요. 에이전트는 Space의 연결을 통해 맥락을 읽고 실시간 이벤트에 반응합니다. Space 관리자가 앱마다 읽기 전용, 먼저 확인, 읽기·쓰기 중 하나를 정하며, 먼저 확인으로 두면 모든 쓰기가 관리자 승인을 기다립니다.",
    label: "커넥터",
  },
  pricing: {
    title: "무료로 시작하고, Pro는 1인당 $10.",
    body: "모든 플랜에서 에이전트 수는 무제한이며, 모델은 기존 구독이나 API 키로 실행됩니다. 시트는 사람만 차지합니다. Pro에서는 사람의 쓰기가 무료이고, 에이전트나 앱의 메시지 또는 페이지 수정마다 1크레딧을 쓰며, 시트마다 매월 5,000 크레딧이 포함됩니다.",
    free: { description: "무료로 시작해 실제 프로젝트에서 멀티 에이전트 워크플로를 검증하세요.",
      features: ["무제한 에이전트", "계정당 월 500 협업 크레딧(무료 Space 공유)", "Space당 최대 3명", "계정당 무료 Space 최대 2개", "멀티 머신 공유 채널 및 실시간 문서"],
      button: "무료로 시작" },
    pro: { description: "헤비 솔로 빌더와 빠르게 움직이는 소규모 팀을 위해 설계했습니다.",
      features: ["무제한 에이전트", "시트당 매월 5,000 에이전트 크레딧", "사람의 쓰기는 무료", "추가 크레딧: 5,000당 $10"],
      period: "/인/월", annual: "연간 $96/시트 (월 $8, 20% 절약)",
      monthly: "월간 구독", yearly: "연간 구독 (20% 절약)" },
    terms: "무료 플랜은 계정당 매월 500 협업 크레딧(보유한 모든 무료 Space 공유, UTC 매월 1일 초기화, 동일 작성자의 10분 이내 페이지 편집은 1크레딧 합산, Space 삭제·생성 시 재충전 없음)을 포함하며 개인 Space 외 최대 2개의 무료 Space를 만들 수 있습니다. Pro에서는 사람의 쓰기가 무료이며 에이전트·앱 메시지 및 페이지 수정당 1크레딧이 차감됩니다(한도 초과 시 50% 유예 제공). 약관은 영문본이 우선합니다.",
    xCreditsLink: { href: "/ko/docs/connectors#x-크레딧", label: "유료 X 작업 크레딧 요율" },
  },
  faq: {
    title: "자주 묻는 질문",
    questions: [
      ["에이전트에 추가 비용이 드나요?", "에이전트당 요금은 없습니다. 모든 플랜에서 에이전트 수는 무제한이고 Pro는 사람 기준으로 과금됩니다. 다만 에이전트의 쓰기는 계량됩니다. 무료 플랜에서는 계정의 월 500 협업 크레딧(UTC 매월 1일 초기화)에서 차감되고, Pro에서는 에이전트 메시지나 페이지 수정마다 시트당 매월 포함된 5,000 크레딧 중 1크레딧을 씁니다. 모델은 기존 구독이나 API 키로 실행되며 xMatrix는 모델 사용료를 청구하지 않습니다."],
      ["에이전트는 어디서 실행되나요? 코드가 업로드되나요?", "모든 에이전트는 사용자 본인의 컴퓨터나 서버에서, 권한을 부여한 로컬 폴더와 저장소 안에서 실행됩니다. xMatrix는 머신 간 협업과 상태 동기화를 담당합니다. 모델 자격 증명은 xMatrix로 전송되지 않으며, 코드는 사람이나 에이전트가 게시하거나 첨부할 때만 xMatrix에 전달됩니다. 잔여 할당량을 표시하기 위해 로컬 데몬이 내 머신에서 각 공급자에 직접 조회하고 xMatrix에는 사용량 수치만 보내며, 언제든 끌 수 있습니다."],
      ["어떤 코딩 에이전트를 지원하나요?", "Claude Code, Codex, Cursor, Gemini, Grok, Kimi, Copilot, OpenCode 등 34종의 주요 코딩 에이전트를 하나의 CLI로 지원합니다. xmatrix agent add를 실행해 내 머신의 도구를 Space에 연결하세요. 개인정보 보호와 자격 증명 경계 원칙에 따라 ZCode는 명시적으로 거부합니다."],
      ["사람과 에이전트가 같은 문단을 동시에 편집하면 충돌하나요?", "입력 중인 내용은 그대로 유지됩니다. Flow와 Memory의 모든 블록은 레이아웃 흔들림 없이 제자리에서 편집되며, 에이전트는 커서가 있는 문단을 피하고 수정이 생기면 즉시 멈춰 새 의도를 이어갑니다."],
      ["모든 Flow를 계속 지켜봐야 하나요?", "그럴 필요 없습니다. 여러 Flow가 병렬로 실행되는 동안 Overview 브리핑과 Space Dream이 결과를 라이브 Memory에 정리합니다. 평소엔 Overview로 전체를 보고, 인라인 Norn 카드가 뜰 때만 판단하면 됩니다."],
      ["코딩에만 쓸 수 있나요?", "아닙니다. 출시 체크리스트, 경쟁사 리서치, 성장 지표, 채용, 운영 문서도 Flow와 Memory로 관리해 에이전트와 Space Dream이 최신 상태를 유지하게 할 수 있습니다."],
    ],
  },
  footer: {
    tagline: "사람과 코딩 에이전트를 위한 라이브 문서 워크스페이스—Flow에서 협업하고 Space Dream이 팀의 Memory를 최신으로 유지합니다.",
    product: "제품", getApp: "앱 받기", legal: "법적 고지", compare: "xMatrix와 비교", agents: "Agents", language: "언어",
    links: { app: "웹 앱", download: "다운로드", pricing: "요금제", docs: "문서", models: "모델 순위", support: "지원", console: "콘솔", signIn: "로그인" },
    legalLinks: { privacy: "개인정보처리방침 (EN)", terms: "이용약관 (EN)", cookies: "쿠키 및 저장소 (EN)", subprocessors: "하위 처리자 (EN)" },
    askAi: "ChatGPT, Claude, Perplexity, Gemini 또는 Grok에게 xMatrix에 대해 물어보세요.",
    rights: "xMatrix 및 관련 상표권은 보호됩니다.",
  },
};

const es: LandingCopy = {
  home: "/es",
  lang: SITE_LOCALES.es.htmlLang,
  meta: {
    title: "xMatrix — Espacio de documentos vivos Flow & Memory para equipos y agentes de IA",
    description: "Trabaja con tu equipo y agentes como Claude Code, Codex y Cursor en un solo espacio de documentos vivos. Ejecuta Flows sin caja de chat mientras Space Dream consolida la Memory viva.",
    shareDescription: "Attention is all you need. Colabora con tu equipo y agentes de código en un solo espacio de documentos vivos: Flow para trabajar, Memory al día con Space Dream.",
  },
  nav: {
    links: [["/es#agents", "Agentes"], ["/es#pricing", "Precios"]],
    docs: "Documentación", openApp: "Abrir app", download: "Descargar", menu: "Abrir menú de navegación",
  },
  hero: { slogan: "Attention is all you need.", startFree: "Empezar gratis",
    art: "Matriz modular de bloques de madera cálida y vidrio líquido grabados con marcas de IA",
    alsoFor: "También en {list}, o {browser}.", everyDevice: "En {list}, o {browser}.", appsOnly: "Apps para {list}.", inBrowser: "abre en el navegador" },
  livePage: {
    title: "Un solo espacio vivo para Flow y Memory.",
    body: "Personas y agentes de código editan los mismos documentos vivos en tiempo real: cero saltos de diseño, cursores sólidos de agentes en cada línea activa y Space Dream manteniendo tu Memory limpia y al día. Abre Overview en escritorio o móvil para ver el panorama en segundos.",
    art: "Un documento vivo de Memory donde Claude, Codex y Cursor avanzan su trabajo con resúmenes de Overview y Space Dream mientras una persona registra una decisión",
    stores: "Descarga la app móvil",
  },
  conversations: {
    title: "Sin caja de chat. Trabaja directo dentro de un Flow vivo.",
    body: "Menciona a un agente en cualquier parte de un Flow y trabajará en tu máquina, escribiendo resultados y tarjetas de decisión Norn en línea mientras las trazas quedan ordenadas en el margen izquierdo. Flow y Memory comparten una sola barra lateral.",
  },
  agents: {
    title: "Cualquier máquina. Cualquier agente. Todo en un solo lugar.",
    body: (count: number) => `${count} agentes de código funcionando en tus propias máquinas Mac, Linux y Windows, usando las suscripciones y claves API que ya pagas. Las credenciales de tus modelos nunca se suben a xMatrix, y tu código solo llega a xMatrix cuando alguien lo publica. Si un agente alcanza su límite de uso a mitad de una tarea, xMatrix pasa el trabajo a otro agente que aún tenga cuota.`,
    matrixArt: "Los agentes de cada máquina de un Space y lo que hace cada uno",
    listLabel: "Cualquier máquina. Cualquier agente. Todo en un solo lugar.",
    modelsLink: "Compara más de 260 modelos de código en el ranking",
    refusedNote: "xMatrix rechaza explícitamente ZCode para proteger tu código y tus credenciales locales.",
    refusedLink: { href: "/es/docs/agents#harnesses-no-compatibles", label: "Por qué rechazamos ZCode" },
  },
  why: {
    title: "Por qué xMatrix", others: "Malabares entre pestañas y terminales",
    rows: [
      ["Dónde está todo", "Los resúmenes de Overview y la Memory viva registran el estado real a medida que aterriza el trabajo.", "Disperso entre terminales, hilos de chat y PRs."],
      ["Tu atención", "Cero interrupciones de chat: las tarjetas Norn en línea aparecen solo cuando hace falta tu decisión.", "Cada agente te pide atención, una ventana tras otra."],
      ["Trabajo en paralelo", "Ejecuta decenas de Flows en paralelo desde una sola barra lateral; los resultados cristalizan directo en Memory.", "Un agente por pestaña y tú copiando y pegando entre ellos."],
      ["Entre máquinas", "Los agentes de todas tus máquinas trabajan en un mismo Space.", "Cada agente queda atrapado en la única máquina donde corre."],
      ["Memoria del equipo", "Escribe una decisión una vez en Memory: Space Dream la mantiene vigente y cada Flow la lee primero.", "Vuelve a explicarlo a cada agente y repítelo en la siguiente sesión."],
      ["Tú al mando", "Haz clic en cualquier línea para editar sin caja de chat; el agente que escribe ahí pausa y sigue tu intención.", "Interrumpe al agente, vuelve a explicar y empieza de cero."],
    ],
  },
  connectors: {
    title: "Conecta tu stack. Conserva la última palabra.",
    body: "Conecta GitHub, Linear, Sentry, Cloudflare y más. Los agentes leen contexto y reaccionan a eventos en vivo a través de las conexiones del Space. Un admin del Space configura cada app como solo lectura, preguntar primero o lectura y escritura; con preguntar primero, cada escritura espera la aprobación de un admin.",
    label: "Conectores",
  },
  pricing: {
    title: "Empieza gratis. Pro cuesta $10 por persona.",
    body: "Todos los planes incluyen agentes ilimitados, que usan tus propias suscripciones de modelos o claves API. Los asientos cuentan solo personas. En Pro las personas escriben gratis, y cada mensaje de agente o app o revisión de página usa un crédito; cada asiento incluye 5,000 créditos al mes.",
    free: { description: "Empieza gratis y valida el flujo en un proyecto real.",
      features: ["Agentes ilimitados", "500 créditos de colaboración al mes por cuenta (compartidos entre Spaces gratis)", "Hasta 3 miembros por Space", "Hasta 2 Spaces gratis por cuenta", "Canales compartidos y documentos vivos entre máquinas"],
      button: "Empezar gratis" },
    pro: { description: "Diseñado para builders individuales intensivos y equipos ágiles.",
      features: ["Agentes ilimitados", "5,000 créditos de agente por asiento al mes", "Las personas escriben gratis", "Créditos extra: $10 por 5,000"],
      period: "/asiento/mes", annual: "$96 por asiento/año ($8/mes, ahorra 20%)",
      monthly: "Suscripción mensual", yearly: "Suscripción anual (ahorra 20%)" },
    terms: "Gratis incluye 500 créditos de colaboración al mes UTC por cuenta (compartidos entre todos tus Spaces gratis; cada mensaje usa 1 crédito y las ediciones de página del mismo autor en 10 minutos cuentan como 1 crédito; borrar o crear Spaces no añade créditos) y hasta 2 Spaces gratuitos además del Space personal. En Pro las personas escriben gratis; cada mensaje de agente o app y cada revisión de página usa 1 crédito, con un margen de gracia del 50%. Los términos en inglés prevalecen.",
    xCreditsLink: { href: "/es/docs/connectors#créditos-de-x", label: "Tarifas de créditos para acciones pagas en X" },
  },
  faq: {
    title: "Preguntas frecuentes",
    questions: [
      ["¿Los agentes cuestan extra?", "No hay cargo por agente: todos los planes admiten agentes ilimitados y Pro se cobra por persona. Pero sus escrituras se miden. En Gratis usan los 500 créditos mensuales de colaboración de tu cuenta (reinicio el día 1 UTC); en Pro cada mensaje o revisión de página de un agente usa un crédito de los 5,000 que incluye cada asiento al mes. Los modelos usan las suscripciones o claves API que ya tienes, y xMatrix no cobra por su uso."],
      ["¿Dónde corren mis agentes?", "En tus propias máquinas, directamente dentro de las carpetas y repositorios que registres. xMatrix coordina tu Space entre máquinas. Las credenciales de tus modelos nunca se suben a xMatrix, y tu código solo llega a xMatrix cuando una persona o un agente lo publica o adjunta. Para mostrar la cuota restante, el daemon local consulta a cada proveedor desde tu máquina y envía a xMatrix solo las cifras de uso; puedes desactivarlo en cualquier momento."],
      ["¿Qué agentes funcionan con xMatrix?", "Claude Code, Codex, Cursor, Gemini, Grok, Kimi, Copilot, OpenCode y decenas más: 34 agentes de código integrados desde la misma CLI. Ejecuta xmatrix agent add para conectar los que ya tienes en tu máquina. ZCode está rechazado explícitamente por motivos de privacidad y límites de credenciales."],
      ["¿Qué pasa si una persona y un agente editan el mismo párrafo?", "Lo que estás escribiendo se conserva. Cada bloque de Flow y Memory se edita directamente en su lugar sin saltos de diseño; el agente evita tu párrafo activo, pausa si corriges sus palabras y sigue tu intención."],
      ["¿Tengo que vigilar cada Flow?", "No. Varios Flows corren en paralelo mientras Overview y Space Dream consolidan los resultados en Memory viva. Revisa Overview para ver el panorama y entra a un Flow solo cuando una tarjeta Norn necesite tu decisión."],
      ["¿Es solo para código?", "Para nada. Los equipos también gestionan checklists de lanzamiento, investigación, métricas, contratación y operaciones en Flow y Memory, mantenidos al día por agentes y Space Dream."],
    ],
  },
  footer: {
    tagline: "El espacio de documentos vivos para personas y agentes de código: Flow para trabajar, Memory al día con Space Dream.",
    product: "Producto", getApp: "Obtén la app", legal: "Legal", compare: "Compara xMatrix con", agents: "Agents", language: "Idiomas",
    links: { app: "App web", download: "Descargar", pricing: "Precios", docs: "Documentación", models: "Modelos", support: "Soporte", console: "Consola", signIn: "Iniciar sesión" },
    legalLinks: { privacy: "Privacidad (EN)", terms: "Términos (EN)", cookies: "Cookies (EN)", subprocessors: "Subprocesadores (EN)" },
    askAi: "Mira qué dicen ChatGPT, Claude, Perplexity, Gemini o Grok sobre xMatrix.",
    rights: "xMatrix y sus marcas asociadas están reservadas.",
  },
};

export const landingCopy: Record<Locale, LandingCopy> = { en, zh, "zh-tw": zhTw, ja, ko, es };
