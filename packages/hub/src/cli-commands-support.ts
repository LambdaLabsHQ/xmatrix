import {
  SUPPORT_HANDOFF_PARTS, type SupportDiagnosticEvent, type SupportHandoffPart,
} from "@xmatrix/protocol";
import type { readDocumentExcerpt } from "./channel-document-window";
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
  const lines = messages.map((message) => {
    const seq = message.sequence !== undefined ? `#${message.sequence} ` : "";
    const time = message.sentAt ?? "unknown-time";
    const who = message.senderSnapshot?.name || message.sender?.name || message.senderName || "unknown";
    return `[${seq}${time}] ${who}: ${message.body ?? ""}`;
  });
  if (history?.hasMore && typeof history.oldestSequence === "number") {
    lines.push("", `Use --before ${history.oldestSequence} for earlier blocks.`);
  }
  return lines.length ? `${lines.join("\n")}\n` : "No visible blocks.\n";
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
    about: "Read one part a person shared in a support handoff (document, diagnostics, or logs). They can see each read.",
    positionals: [
      { name: "handoff", help: "The handoff as <spaceId>/<grantId>, shown on the support card" },
      { name: "part", help: "Which shared part to read: document, diagnostics, or logs" },
    ],
    options: [
      { name: "limit", kind: "integer", help: "Maximum document blocks to return (1-100)" },
      { name: "cursor", kind: "string", help: "Read the previous window of the shared document" },
      { name: "before", kind: "integer", help: "Legacy history sequence bound" },
      { name: "json", kind: "flag", help: "Print the Hub's answer as JSON" },
    ],
    async run(call, { positionals, options }) {
      const ref = parseHandoffRef(positionals.handoff ?? "");
      if (typeof ref === "string") return usage(ref);
      const documentView = positionals.part === "document";
      const part = documentView ? "messages" : positionals.part ?? "";
      if (!PARTS.has(part)) return usage(`part must be one of document, diagnostics, logs; got ${part}`);
      if (part !== "messages" && (options.limit !== undefined || options.before !== undefined)) {
        return usage("Pagination applies only to shared text");
      }
      const query = new URLSearchParams();
      if (documentView) {
        if (options.before !== undefined) return usage("Use --cursor with document");
        query.set("view", "document");
        if (options.cursor !== undefined) {
          try {
            const cursor: unknown = JSON.parse(decodeURIComponent(String(options.cursor)));
            if (!Array.isArray(cursor) || cursor.length !== 2 || !cursor.every(v => typeof v === "string" && v)) {
              return usage("Invalid document cursor");
            }
            query.set("beforePosition", cursor[0]);
            query.set("beforeBlockId", cursor[1]);
          } catch { return usage("Invalid document cursor"); }
        }
      } else if (options.cursor !== undefined) return usage("--cursor requires document");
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
        document?: Awaited<ReturnType<typeof readDocumentExcerpt>>;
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
      if (documentView) {
        const doc = answer.document;
        if (!doc) return usage("Document unavailable");
        const lines = doc.blocks.map(block => block.body);
        if (doc.beforePosition && doc.beforeBlockId) {
          const cursor = encodeURIComponent(JSON.stringify([doc.beforePosition, doc.beforeBlockId]));
          lines.push(`Earlier blocks: --cursor ${cursor}`);
        }
        return { stdout: (lines.join("\n\n") || "No visible blocks.") + "\n" };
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
      if (!body) return usage("reply text cannot be empty");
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
