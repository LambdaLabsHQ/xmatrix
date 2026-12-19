/** The append command and attachment facts PostgreSQL message authority accepts. */

export interface AuthorityPrincipal {
  kind: "user" | "agent";
  id: string;
  // Worker-asserted registration Space, bound into the Agent Run token at mint
  // time from the authoritative registration read. Absent claim = no
  // allowance; explicit grants still apply.
  agentSpaceId?: string;
}

export interface ProductMessageAttachmentBinding {
  attachmentId: string;
  objectKey: string;
  contentHash: string;
  encodedBytes: number;
  mimeType: string;
  name: string;
  presentationResidual?: Readonly<Record<string, boolean | null | number | string>>;
}

export interface AppendMessageCommand {
  commandId: string;
  messageId: string;
  channelId: string;
  body: string;
  /** Final intent is only valid with the exact authenticated Agent Run proof. */
  finalReplyExecutionId?: string;
  finalReplyVoiceAction?: import("@xmatrix/protocol").VoiceAction;
  /** The sender declares it is waiting on the people and Agents this message mentions. */
  awaitsResponse?: boolean;
  /** The sender asks that the Agents this message summons start (`xmatrix send --launch`, the web composer).
   * Without it a launch mention is only a mention; no text in the body stands in for it. */
  launch?: boolean;
  /**
   * The Channel sequence the sender has read through. The append is refused
   * while anyone else's message after it is still unread by the sender.
   */
  readThroughSequence?: number;
  /** People a Hub-written card waits on though it mentions nobody. Public HTTP parsing omits this field. */
  waitsOnUserIds?: string[];
  principal: AuthorityPrincipal;
  /**
   * Trusted scheduled-evaluation sponsor, revalidated atomically with append.
   * Public HTTP parsing intentionally omits this field.
   */
  authorityRootUserId?: string;
  /** Open business kind; never a database enum. */
  messageKind?: string;
  /** Immutable sent-time display/runtime facts supplied by a trusted caller. */
  senderSnapshot?: Record<string, unknown>;
  /**
   * Exact live-run proof supplied only by the Agent Instance runtime.
   *
   * Authority uses this to bind every runtime message to its Run and to render an
   * exact management-delegate Run as xMatrix without changing the underlying
   * audited Agent identity.
   */
  agentRunProof?: {
    runId: string;
    executionKey: string;
    instanceId: string;
  };
  /** Only message-owned fields which have no canonical column/aggregate. */
  residual?: Record<string, unknown>;
  /** Insert immediately after this block (inheriting its parent; after its children if top-level). */
  afterMessageId?: string;
  /** Attach under this block as a child (one nesting level; independent of replyToMessageId). */
  underMessageId?: string;
  /**
   * Human-uploaded refs that Authority binds before the initial live delivery.
   * Binary bodies are never accepted here.
   */
  attachments?: ProductMessageAttachmentBinding[];
  /**
   * Trusted product-gateway-only App author. Authorization continues to use
   * principal; public HTTP parsing intentionally omits this field.
   */
  appAuthorId?: string;
  /**
   * Trusted product-gateway-only: xMatrix itself (`system:xmatrix`) is the
   * author. Authorization continues to use principal; HTTP parsing omits it.
   */
  xmatrixAuthor?: true;
  /** Trusted migration-only overrides; HTTP parsing intentionally omits them. */
  senderId?: string;
  sentAt?: string;
  /**
   * Trusted migration-only: who wrote an imported message in the workspace it
   * came from, presented under their own name, email and avatar. It never
   * resolves to an xMatrix account; HTTP parsing omits it.
   */
  importedAuthor?: { source: "slack"; id: string; name: string; email?: string; avatarUrl?: string };
  /**
   * Trusted thread-creation override. A root copy retains the source sender
   * kind while channel access is still checked against the creating Human.
   * HTTP parsing intentionally omits this field.
   */
  threadRootCopyAuthorKind?: "user" | "agent";
  /** Trusted thread-creation override; HTTP parsing intentionally omits it. */
  threadRootCopyEditedAt?: string;
  /**
   * Stable targets resolved by the Channel's Space authority. Public parsers
   * intentionally omit this field; Channel-family accepts no client target metadata.
   */
  resolvedAttentionTargets?: Array<{
    subjectId: string;
    kind: "mention" | "broadcast";
  }>;
  /** Untrusted structured picker intent; only the owning message authority validates it. */
  invocationSelections?: unknown;
}

export const REDACTED_CONTENT_HASH = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
