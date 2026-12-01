import {
  SUPPORT_HANDOFF_PARTS, type SupportDiagnosticEvent, type SupportHandoffPart,
} from "@xmatrix/protocol";
import type { CliCommand, CliOutput } from "./cli-commands";

const PARTS = new Set<string>(SUPPORT_HANDOFF_PARTS);
const usage = (stderr: string): CliOutput => ({ stdout: "", stderr: `error: ${stderr}\n`, exitCode: 2 });

/** `<spaceId>/<grantId>` as shown on a support handoff card. */
function parseHandoffRef(value: string): { spaceId: string; grantId: string } | string {
  const parts = value.split("/");
  const [spaceId = "", grantId = ""] = parts;
  if (parts.length !== 2 || !spaceId || !grantId || /\s/u.test(value)) {
    return `handoff must be <spaceId>/<grantId>, got ${value}`;
  }
  return { spaceId, grantId };
}

function formatIso(ms: number | undefined): string {
  return typeof ms === "number" && Number.isFinite(ms) ? new Date(ms).toISOString() : "unknown-time";
}

function formatDiagnostic(event: SupportDiagnosticEvent): string {
  if (event.kind === "run") {
    const ended = event.finishedAt !== undefined ? ` finished=${formatIso(event.finishedAt)}` : "";
    return `[${formatIso(event.createdAt)}] run ${event.status}${ended}`;
  }
  const fields = [
    event.launchKind ?? "launch",
    event.state,
    ...(event.attempt !== undefined ? [`attempt=${event.attempt}`] : []),
    ...(event.errorStage ? [`stage=${event.errorStage}`] : []),
    ...(event.errorCode ? [`code=${event.errorCode}`] : []),
    ...(event.retryable ? ["retryable"] : []),
    ...(event.firstReplyAt !== undefined ? [`firstReply=${formatIso(event.firstReplyAt)}`] : []),
    ...(event.finishedAt !== undefined ? [`finished=${formatIso(event.finishedAt)}`] : []),
  ];
  return `[${formatIso(event.createdAt)}] launch ${fields.join(" ")}`;
}

interface SupportMessageItem {
  messageId?: string;
  sequence?: number;
  body?: string;
  sentAt?: string;
  senderName?: string;
  sender?: { name?: string };
  senderSnapshot?: { name?: string };
}

function formatMessages(history: { messages?: SupportMessageItem[]; hasMore?: boolean; oldestSequence?: number } | undefined): string {
  const messages = history?.messages ?? [];
  if (!messages.length) return "No messages.\n";
  const lines = messages.map((message) => {
    const seq = message.sequence !== undefined ? `#${message.sequence} ` : "";
    const time = message.sentAt ?? "unknown-time";
    const who = message.senderSnapshot?.name || message.sender?.name || message.senderName || "unknown";
    return `[${seq}${time}] ${who}: ${message.body ?? ""}`;
  });
  if (history?.hasMore && typeof history.oldestSequence === "number") {
    lines.push("", `More messages exist; pass --before ${history.oldestSequence} to read earlier ones.`);
  }
  return `${lines.join("\n")}\n`;
}

/**
 * `xmatrix support …`: read what a person shared in a support handoff and send
 * an approved reply back to their conversation. Defined on the Hub so every
 * CLI that forwards unknown commands has it, and every call goes through the
 * Hub's own support-handoff routes with the caller's credential.
 */
export const SUPPORT_COMMANDS: CliCommand[] = [
  {
    path: ["support", "read"],
    about: "Read one part a person shared in a support handoff (messages, diagnostics, or logs); each read is shown to them",
    positionals: [
      { name: "handoff", help: "The handoff as <spaceId>/<grantId>, shown on the support card" },
      { name: "part", help: "Which shared part to read: messages, diagnostics, or logs" },
    ],
    options: [
      { name: "limit", kind: "integer", help: "Maximum messages to return (1-100, messages part only)" },
      { name: "before", kind: "integer", help: "Read messages before this sequence number (messages part only)" },
      { name: "json", kind: "flag", help: "Print the Hub's answer as JSON" },
    ],
    async run(call, { positionals, options }) {
      const ref = parseHandoffRef(positionals.handoff ?? "");
      if (typeof ref === "string") return usage(ref);
      const part = positionals.part ?? "";
      if (!PARTS.has(part)) return usage(`part must be one of ${SUPPORT_HANDOFF_PARTS.join(", ")}; got ${part}`);
      if (part !== "messages" && (options.limit !== undefined || options.before !== undefined)) {
        return usage("--limit and --before apply only to the messages part");
      }
      const query = new URLSearchParams();
      if (options.limit !== undefined) {
        const limit = Number(options.limit);
        if (limit < 1 || limit > 100) return usage("--limit must be between 1 and 100");
        query.set("limit", String(limit));
      }
      if (options.before !== undefined) {
        const before = Number(options.before);
        if (before < 1) return usage("--before must be a positive sequence number");
        query.set("beforeSequence", String(before));
      }
      const suffix = query.size ? `?${query}` : "";
      const route = `/api/spaces/${encodeURIComponent(ref.spaceId)}/support-handoffs/${encodeURIComponent(ref.grantId)}/${part as SupportHandoffPart}${suffix}`;
      const answer = await call("GET", route) as {
        history?: { messages?: SupportMessageItem[]; hasMore?: boolean; oldestSequence?: number };
        diagnostics?: SupportDiagnosticEvent[];
        logExcerpt?: string;
      };
      if (options.json) return { stdout: `${JSON.stringify(answer)}\n` };
      if (part === "diagnostics") {
        const events = answer.diagnostics ?? [];
        return { stdout: events.length ? `${events.map(formatDiagnostic).join("\n")}\n` : "No diagnostic events recorded.\n" };
      }
      if (part === "logs") {
        const excerpt = (answer.logExcerpt ?? "").trimEnd();
        return { stdout: excerpt ? `${excerpt}\n` : "No daemon log excerpt included.\n" };
      }
      return { stdout: formatMessages(answer.history) };
    },
  },
  {
    path: ["support", "reply"],
    about: "Send an approved reply to the person's conversation as xMatrix support",
    positionals: [
      { name: "handoff", help: "The handoff as <spaceId>/<grantId>, shown on the support card" },
      { name: "message", variadic: true, help: "The reply text to post in the person's conversation" },
    ],
    options: [
      { name: "json", kind: "flag", help: "Print the Hub's answer as JSON" },
    ],
    async run(call, { positionals, lists, options }) {
      const ref = parseHandoffRef(positionals.handoff ?? "");
      if (typeof ref === "string") return usage(ref);
      const body = (lists.message ?? []).join(" ").trim();
      if (!body) return usage("reply message cannot be empty");
      const route = `/api/spaces/${encodeURIComponent(ref.spaceId)}/support-handoffs/${encodeURIComponent(ref.grantId)}/replies`;
      const answer = await call("POST", route, { body }) as { messageId: string };
      if (options.json) return { stdout: `${JSON.stringify(answer)}\n` };
      return { stdout: `Sent to the person's conversation (${answer.messageId}).\n` };
    },
  },
];

export const SUPPORT_GROUP: Record<string, string> = {
  support: "Read shared parts of a support handoff and send an approved reply back to the person's conversation",
};
