/**
 * The one shape of a committed channel message.
 *
 * There is no second declaration. Live agent frames, live human frames, and
 * history reads all carry this object verbatim under `message`, so a message
 * cannot describe different things depending on how it reached the reader. How
 * a frame travels — delivery acks, interrupt hints, optimistic-echo
 * correlation — belongs on the frame around it, never in here.
 */
import type {
  ChannelAppMention,
  ChannelAttachment,
  ChannelMentionReadStatus,
  ChannelReaction,
  ChannelReplyContext,
  MessageSender,
} from "./authority.js";

/**
 * The bounded projection a parent-channel history page needs to render an
 * existing Thread without first loading that Thread through Channel Catalog.
 * Replies are the latest two non-root entries in chronological order; `replyCount` remains the
 * authoritative count of every non-root reply in the Thread.
 */
export interface ChannelMessageThreadSummary {
  channelId: string;
  updatedAt: string;
  replyCount: number;
  replies: ChannelMessage[];
}

export interface ChannelMessage {
  messageId: string;
  channelId: string;
  /** Monotonic per-channel sequence. Older persisted messages may not have one. */
  sequence?: number;
  /**
   * Effective Base-62 fractional sort key for document-order reads (`order=position`),
   * compared bytewise (`COLLATE "C"`), with `messageId` breaking ties. Unpositioned
   * tail/legacy messages resolve to `defaultMessagePosition(sequence)`.
   */
  position?: string;
  /**
   * Structural parent block id set when written `under:<messageId>` (or inherited
   * when written `after:<childId>`). Currently capped at one level of nesting:
   * targeting a child block attaches to the same parent. Independent of
   * `replyToMessageId`, which records conversational provenance rather than
   * document hierarchy.
   */
  parentMessageId?: string;
  /**
   * Write-time anchor block id specified when this block was inserted via
   * `after:<messageId>`. Recorded once at write time and never updated if later
   * blocks are inserted between that anchor and this block — do not treat it as
   * the live immediate predecessor.
   */
  afterMessageId?: string;
  /** Authority publication coordinates. Absent when an older transport cannot prove them. */
  entityVersion?: number;
  bodyHash?: string;
  from: MessageSender;
  body: string;
  sentAt: string;
  replyToMessageId?: string;
  replyTo?: ChannelReplyContext;
  attachments?: ChannelAttachment[];
  appMentions?: ChannelAppMention[];
  /** Rich metadata; live frames and history reads both use this one name. */
  metadata?: Record<string, unknown>;
  mentionReadStatuses?: ChannelMentionReadStatus[];
  /**
   * State a message accumulates after it is committed. A live frame simply has
   * none of it yet; that is a value difference, not a shape difference, so it
   * stays on the message instead of forking a second history-only declaration.
   */
  reactions?: ChannelReaction[];
  /** Present on parent history reads when this message already owns a Thread. */
  thread?: ChannelMessageThreadSummary;
  editedAt?: string;
  /** First changed UTF-16 offset in this revision, including a deletion boundary. */
  editStart?: number;
  editedBy?: MessageSender;
  /** Additional paragraph authors in first contribution order. The creator remains in from. */
  paragraphCoauthors?: readonly (
    | { kind: "user"; userId: string; label: string }
    | { kind: "agent"; instanceId: string; label: string }
  )[];
  /**
   * Body immediately prior to the latest edit, attached on live
   * `channel_message_updated` frames when changed (bounded to 16 KiB) so both
   * humans and peer Agents immediately see what changed regardless of author.
   */
  previousBody?: string;
  movedAt?: string;
  movedBy?: MessageSender;
  recalledAt?: string;
  /** A committed permanent-deletion tombstone; no payload or task-source evidence. */
  deletedAt?: string;
  recalledBy?: MessageSender;
  /**
   * A questionnaire card's settled state: answered by its person or withdrawn
   * by the Instance that asked. Derived from the Hub's own annotation; absent
   * while the card is open.
   */
  questionnaireState?: import("./channel-activity-constants.js").QuestionnaireState;
  /**
   * What the command this message wrote came to (a switch, a stop, a refused
   * reborn or handoff). Derived from the Hub's own annotations; absent until
   * the Hub answers.
   */
  commandResult?: import("./command-result.js").CommandResult;
}
