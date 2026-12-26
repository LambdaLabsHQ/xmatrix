import type { OnboardingLocale } from "@xmatrix/protocol";

/** The Hub names secret pre-approvals this way; a reader in another language sees the same rules under its own name. */
const PRE_APPROVALS_PREFIX = "Secret pre-approvals: ";

/**
 * The words a settings card and Settings › Secrets draw around the Hub's own
 * descriptors, in the workspace's reader language. Labels and descriptions of
 * other settings come from the Hub (connector manifests) and stay as written.
 */
export interface SettingsCardCopy {
  /** Follows the asking Agent's name. */
  asks: (several: boolean, withReason: boolean) => string;
  anAgent: string;
  settings: string;
  checking: string;
  connect: (scope: string, reconnect: boolean) => string;
  ranAgain: (summary: string) => string;
  waitsOn: { "space-admin": string; "machine-owner": string };
  allSet: string;
  needed: (count: number) => string;
  /** Secret pre-approvals (`adopt`). */
  preApprovals: string;
  preApprovalsLabel: (hubLabel: string) => string;
  preApprovalsDescription: string;
  approve: string;
  approveEdited: string;
  inEffect: string;
  hasErrors: string;
  editedWaiting: string;
  notApproved: string;
  editedOnPage: string;
  editedOnPageNote: string;
  brokenOnPageNote: (problem: string) => string;
  turnOff: string;
  confirm: string;
  cancel: string;
  noneApproved: string;
}

const EN: SettingsCardCopy = {
  asks: (several, withReason) => ` asks for ${several ? "these settings" : "this setting"}${withReason ? ":" : "."}`,
  anAgent: "An Agent",
  settings: "Settings",
  checking: "Checking…",
  connect: (scope, reconnect) => `${reconnect ? "Reconnect" : "Connect"} ${scope}`,
  ranAgain: (summary) => `Ran it again: ${summary}`,
  waitsOn: { "space-admin": "A Space admin can make this.", "machine-owner": "The Machine's owner signs in on it." },
  allSet: "All set",
  needed: (count) => `${count} settings needed`,
  preApprovals: "Secret pre-approvals",
  preApprovalsLabel: (hubLabel) => hubLabel,
  preApprovalsDescription: "Once approved, these rules let the Agent Runs they name use ask-first secrets without an approval card. "
    + "A request they answer AlsoAsk, or do not name, still gets its card. "
    + "An edit on the Page takes effect only when a Space admin approves it again.",
  approve: "Approve these rules",
  approveEdited: "Approve the edited rules",
  inEffect: "In effect",
  hasErrors: "Has errors",
  editedWaiting: "Edited, waiting for approval",
  notApproved: "Not approved yet",
  editedOnPage: "Edited on its Page",
  editedOnPageNote: "The rules were edited on their Page since; the approved rules stay in effect until the edit is approved.",
  brokenOnPageNote: (problem) =>
    `The rules on its Page now have errors and cannot be approved; the approved rules stay in effect. ${problem}`.trim(),
  turnOff: "Turn off",
  confirm: "Confirm",
  cancel: "Cancel",
  noneApproved: "None approved: every Agent asks on a card before it uses an ask secret. Pre-approval rules let the requests "
    + "they name through without a card. They are a norn 1 lib block on a Page that an Agent proposes on a card and only "
    + "a Space admin approves. They decide nothing for an auto secret.",
};

const ZH: SettingsCardCopy = {
  asks: (several, withReason) => ` 请求${several ? "这些设置" : "这项设置"}${withReason ? "：" : "。"}`,
  anAgent: "一个 Agent",
  settings: "设置",
  checking: "检查中…",
  connect: (scope, reconnect) => `${reconnect ? "重新连接" : "连接"} ${scope}`,
  ranAgain: (summary) => `已重新运行：${summary}`,
  waitsOn: { "space-admin": "需要 Space 管理员来设置。", "machine-owner": "需要这台机器的主人在上面登录。" },
  allSet: "全部完成",
  needed: (count) => `还需要 ${count} 项设置`,
  preApprovals: "密钥预授权",
  preApprovalsLabel: (hubLabel) => {
    if (!hubLabel.startsWith(PRE_APPROVALS_PREFIX)) return hubLabel;
    const rest = hubLabel.slice(PRE_APPROVALS_PREFIX.length);
    const on = rest.indexOf(" on ");
    return on < 0 ? `密钥预授权：${rest}` : `密钥预授权：${rest.slice(0, on)}（${rest.slice(on + 4)}）`;
  },
  preApprovalsDescription: "批准后，规则里点名的 Agent Run 使用「每次询问」的密钥时不再发审批卡。"
    + "规则回答 AlsoAsk 或没有点名的请求，照旧发卡。页面上改过规则后，要 Space 管理员再次批准才生效。",
  approve: "批准这些规则",
  approveEdited: "批准修改后的规则",
  inEffect: "已生效",
  hasErrors: "有错误",
  editedWaiting: "已修改，等待批准",
  notApproved: "尚未批准",
  editedOnPage: "页面上已修改",
  editedOnPageNote: "规则在页面上改过；批准修改之前，仍按已批准的版本执行。",
  brokenOnPageNote: (problem) => `页面上的规则现在有错误，不能批准；仍按已批准的版本执行。${problem}`.trim(),
  turnOff: "关闭",
  confirm: "确认",
  cancel: "取消",
  noneApproved: "未批准任何规则：每个 Agent 使用 ask 密钥前都会发卡询问。预授权规则让它点名的请求不用发卡直接放行。"
    + "规则是页面上的一个 norn 1 lib 块，由 Agent 在卡上提议，只有 Space 管理员能批准。它对 auto 密钥不起作用。",
};

export function settingsCardCopy(locale: OnboardingLocale): SettingsCardCopy {
  return locale === "zh" ? ZH : EN;
}
