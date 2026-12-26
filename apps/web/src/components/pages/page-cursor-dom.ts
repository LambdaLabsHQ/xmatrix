import { faceInitials, staticFace, type FaceOf } from "@xmatrix/protocol";
import { collaborativeSelectionBackground } from "../dashboard/collaborative-selection";

// Keep hit testing stable while the flag fades so clicks still open Agent
// details. Tailwind scopes hover to pointing devices with hover support.
// Local flags pass pointer events through and supply their own transform glide.
export const CURSOR_FLAG_FADE = "hover:not-focus-visible:opacity-50 active:opacity-50 data-pointer-over:opacity-50 motion-safe:[transition:opacity_200ms_ease-in-out,var(--cursor-glide,transform_0s)]";
export const CURSOR_FLAG_CLASS = `ProseMirror-yjs-cursor-label data-mobile-rail-fallback:invisible data-mobile-rail-fallback:w-0! data-margin-avatar:w-[24px]! data-margin-avatar:px-[2px]! data-margin-avatar:not-focus-visible:shadow-none! ${CURSOR_FLAG_FADE}`;

export interface PageCursorAwarenessUser {
  readonly id?: string;
  readonly name?: string;
  readonly color?: string;
  readonly kind?: string;
  readonly harness?: string | null;
}

export interface PageCursorRenderOptions {
  /** Resolved collaborator identity so the 20px concentric avatar uses the exact Face directory / vendor mark. */
  readonly face?: FaceOf | null;
  /** Pre-resolved avatar image URL (e.g. from `faceDirectory` or `staticFace`). */
  readonly imageUrl?: string | null;
  /** Optional awareness activity (`viewing` / `editing` / `writing` / `thinking`) rendered identically for Humans and Agents. */
  readonly activity?: string | null;
  /** Reader display locale (`"zh"` by default). */
  readonly locale?: "en" | "zh";
}

/**
 * Formats a Page awareness activity token into concise unified cursor status text
 * shared identically by Humans and Agents (`在看` / `正在改` / `正在写` / `思考中`).
 */
export function formatPageAwarenessActivity(
  activity: unknown,
  idle = false,
  locale: "en" | "zh" = "zh",
): string | undefined {
  if (idle || typeof activity !== "string") return undefined;
  const zh = locale !== "en";
  switch (activity.trim().toLowerCase()) {
    case "editing":
      return zh ? "正在改" : "Editing";
    case "writing":
      return zh ? "正在写" : "Writing";
    case "thinking":
      return zh ? "思考中" : "Thinking";
    case "viewing":
    case "reading":
      return zh ? "在看" : "Viewing";
    default:
      return undefined;
  }
}

/** Updates or removes the inline status span (`· 在看` / `· 正在改`) inside a rendered Yjs cursor pill. */
export function syncPageCursorStatusNode(cursor: HTMLElement, statusText: string | undefined): void {
  const pill = cursor.querySelector<HTMLElement>(".ProseMirror-yjs-cursor-label");
  if (!pill) return;
  let statusNode = pill.querySelector<HTMLElement>(".ProseMirror-yjs-cursor-status");
  if (!statusText) {
    statusNode?.remove();
    return;
  }
  if (!statusNode) {
    statusNode = cursor.ownerDocument.createElement("span");
    statusNode.className = "ProseMirror-yjs-cursor-status";
    statusNode.dataset.workingCursorStatus = "true";
    statusNode.style.fontWeight = "500";
    statusNode.style.opacity = "0.95";
    statusNode.style.whiteSpace = "nowrap";
    statusNode.style.minWidth = "0";
    statusNode.style.overflow = "hidden";
    statusNode.style.textOverflow = "ellipsis";
    pill.append(statusNode);
  }
  const text = `· ${statusText}`;
  if (statusNode.textContent !== text) statusNode.textContent = text;
}

function createInitialsNode(name: string, color: string): HTMLSpanElement {
  const initials = document.createElement("span");
  initials.className = "ProseMirror-yjs-cursor-initials";
  initials.textContent = faceInitials(name);
  initials.style.color = color;
  initials.style.fontSize = "10px";
  initials.style.fontWeight = "700";
  initials.style.lineHeight = "1";
  initials.style.letterSpacing = "-0.02em";
  return initials;
}

/**
 * Resolves the best synchronously available avatar image URL for a Pages awareness
 * cursor without ever parsing an Agent's display name for a harness.
 */
function resolveStaticImageUrl(
  user: PageCursorAwarenessUser,
  options?: PageCursorRenderOptions,
): string | undefined {
  if (options?.imageUrl) return options.imageUrl;
  if (options?.face) return staticFace(options.face)?.imageUrl;
  if (user.kind === "agent" && user.harness) {
    return staticFace({ kind: "agent", harness: user.harness, name: user.name ?? "Agent" })?.imageUrl;
  }
  return undefined;
}

/**
 * Builds the DOM caret used by Pages' `yCursorPlugin` (`page-editor-setup.ts`),
 * matching Channel's `#2512` pure solid-color `24px` pill with a leftmost `20px`
 * strictly concentric circular avatar (`pl-[2px]`), crisp white label, and `2.5px`
 * vertical caret bar (zero legacy floating 6×6 square flag).
 */
export function buildUnifiedPageCursorElement(
  user: PageCursorAwarenessUser,
  clientId: number,
  idle: boolean,
  options?: PageCursorRenderOptions,
): HTMLElement {
  const color = user.color?.trim() || "#888888";
  const displayName = user.name?.trim() || "Someone";
  const actorKind = user.kind === "agent" ? "agent" : "user";

  const cursor = document.createElement("span");
  cursor.className = `ProseMirror-yjs-cursor is-active${idle ? " is-idle" : ""}`;
  cursor.dataset.client = String(clientId);
  cursor.dataset.cursorActorKey = `${actorKind}:${user.id?.trim() || displayName}`;
  cursor.dataset.workingCursorCaret = "true";
  cursor.dataset.workingCursorActorKind = actorKind;
  cursor.style.borderColor = color;
  cursor.style.color = color;
  cursor.style.borderLeftStyle = "none";
  cursor.style.display = "inline-block";
  cursor.style.width = "0";
  cursor.style.margin = "0";
  cursor.style.overflow = "visible";
  cursor.style.zIndex = "20";
  if (actorKind === "agent") cursor.dataset.agent = "";

  const label = document.createElement("div");
  label.className = CURSOR_FLAG_CLASS;
  if (actorKind === "agent") label.style.cursor = "pointer";
  label.dataset.workingCursorFlag = "true";
  label.dataset.workingCursorActorKind = actorKind;
  label.style.backgroundColor = color;
  label.style.color = "#ffffff";
  label.style.minWidth = "0";

  const avatar = document.createElement("span");
  avatar.className = "ProseMirror-yjs-cursor-avatar";
  avatar.dataset.cursorAvatar = "true";
  avatar.setAttribute("aria-hidden", "true");

  const imageUrl = resolveStaticImageUrl(user, options);
  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.alt = "";
    img.draggable = false;
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      img.replaceWith(createInitialsNode(displayName, color));
    }, { once: true });
    avatar.append(img);
  } else {
    avatar.append(createInitialsNode(displayName, color));
  }

  const name = document.createElement("span");
  name.className = "ProseMirror-yjs-cursor-name";
  name.style.maxWidth = "12rem";
  name.style.minWidth = "0";
  name.style.overflow = "hidden";
  name.style.textOverflow = "ellipsis";
  name.textContent = displayName;

  const statusText = formatPageAwarenessActivity(options?.activity, idle, options?.locale);
  if (statusText) {
    const status = document.createElement("span");
    status.className = "ProseMirror-yjs-cursor-status";
    status.dataset.workingCursorStatus = "true";
    status.style.fontWeight = "500";
    status.style.opacity = "0.95";
    status.style.whiteSpace = "nowrap";
    status.style.minWidth = "0";
    status.style.overflow = "hidden";
    status.style.textOverflow = "ellipsis";
    status.textContent = `· ${statusText}`;
    label.append(avatar, name, status);
  } else {
    label.append(avatar, name);
  }
  cursor.append("\u2060", label, "\u2060");
  return cursor;
}

export interface PageCommentAwarenessCursor {
  readonly actorKey: string;
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly commentId: string;
  readonly label: string;
  readonly color: string;
  readonly statusText?: string;
  readonly face?: FaceOf;
  readonly live: boolean;
}

/**
 * Projects live Yjs awareness states targeting an open inline Page comment into
 * unified solid-color cursors for both Humans and Agents (deduplicated per actor).
 */
export function collectPageCommentAwarenessCursors(
  states: ReadonlyMap<number, Record<string, unknown>>,
  options?: {
    readonly ownClientId?: number;
    readonly presenceOf?: (clientId: number) => "active" | "idle" | null;
    readonly meta?: ReadonlyMap<number, { readonly lastUpdated?: number }>;
    readonly resolveAppearance?: (state: Record<string, unknown>) => PageCursorRenderOptions | undefined;
  },
): ReadonlyMap<string, readonly PageCommentAwarenessCursor[]> {
  const byComment = new Map<string, PageCommentAwarenessCursor[]>();
  const seenActors = new Set<string>();
  for (const [clientId, state] of states) {
    if (options?.ownClientId !== undefined && clientId === options.ownClientId) continue;
    const rawCommentId = typeof state.commentId === "string" ? state.commentId.trim() : "";
    if (!rawCommentId) continue;
    if (!isPrimaryAgentAwarenessClient(states, clientId, {
      ownClientId: options?.ownClientId,
      presenceOf: options?.presenceOf,
      meta: options?.meta,
    })) {
      continue;
    }
    const user = state.user as PageCursorAwarenessUser | undefined;
    if (!user?.name?.trim()) continue;
    const actorKind: "agent" | "user" = user.kind === "agent" ? "agent" : "user";
    const actorId = user.id?.trim() || user.name.trim();
    const actorKey = `${actorKind}:${actorId}`;
    if (seenActors.has(actorKey)) continue;
    seenActors.add(actorKey);

    const presence = options?.presenceOf ? options.presenceOf(clientId) : (state.idle ? "idle" : "active");
    const idle = presence === "idle";
    const activity = typeof state.activity === "string" ? state.activity : undefined;
    const statusText = formatPageAwarenessActivity(activity ?? "viewing", idle);
    const live = !idle && (activity === "editing" || activity === "writing" || activity === "thinking");
    const appearance = options?.resolveAppearance?.(state);
    const face: FaceOf | undefined = appearance?.face ?? (
      actorKind === "agent"
        ? { kind: "agent", id: actorId, name: user.name.trim(), harness: user.harness ?? null }
        : { kind: "user", id: actorId, name: user.name.trim() }
    );
    const entry: PageCommentAwarenessCursor = {
      actorKey,
      actorKind,
      actorId,
      commentId: rawCommentId,
      label: user.name.trim(),
      color: user.color?.trim() || "#888888",
      ...(statusText ? { statusText } : {}),
      ...(face ? { face } : {}),
      live,
    };
    const list = byComment.get(rawCommentId);
    if (list) list.push(entry);
    else byComment.set(rawCommentId, [entry]);
  }
  return byComment;
}

/**
 * Enforces the Single-Attention Axiom on Yjs awareness: when an Agent Instance
 * momentarily holds multiple awareness `clientId`s (for example across a reconnect
 * before the previous client's timeout expires), keeps at most one canonical
 * `clientId` per Agent identity (`active` beats `idle`, then newest `lastUpdated`,
 * then highest `clientId`).
 */
export function isPrimaryAgentAwarenessClient(
  states: ReadonlyMap<number, Record<string, unknown>>,
  clientId: number,
  options?: {
    readonly ownClientId?: number;
    readonly presenceOf?: (id: number) => "active" | "idle" | null;
    readonly meta?: ReadonlyMap<number, { readonly lastUpdated?: number }>;
  },
): boolean {
  if (options?.ownClientId !== undefined && clientId === options.ownClientId) return false;
  const state = states.get(clientId);
  if (!state) return false;
  const presenceOf = options?.presenceOf ?? ((id: number) => {
    const entry = states.get(id);
    if (!entry) return null;
    return entry.idle ? "idle" : "active";
  });
  const selfPresence = presenceOf(clientId);
  if (selfPresence === null) return false;

  const user = state.user as PageCursorAwarenessUser | undefined;
  if (user?.kind !== "agent") return true;
  const actorKey = user.id?.trim() || user.name?.trim();
  if (!actorKey) return true;

  const selfActive = selfPresence === "active" ? 1 : 0;
  const selfUpdated = options?.meta?.get(clientId)?.lastUpdated ?? 0;

  for (const [otherId, otherState] of states) {
    if (otherId === clientId) continue;
    if (options?.ownClientId !== undefined && otherId === options.ownClientId) continue;
    const otherUser = otherState.user as PageCursorAwarenessUser | undefined;
    if (otherUser?.kind !== "agent") continue;
    const otherKey = otherUser.id?.trim() || otherUser.name?.trim();
    if (otherKey !== actorKey) continue;
    const otherPresence = presenceOf(otherId);
    if (otherPresence === null) continue;
    const otherActive = otherPresence === "active" ? 1 : 0;
    const otherUpdated = options?.meta?.get(otherId)?.lastUpdated ?? 0;
    if (
      otherActive > selfActive
      || (otherActive === selfActive && otherUpdated > selfUpdated)
      || (otherActive === selfActive && otherUpdated === selfUpdated && otherId > clientId)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Builds `yCursorPlugin`'s `selectionBuilder` attributes so remote selections on
 * Pages use the exact same ~22% translucent cursor-color wash as Channel without
 * dimming foreground text opacity.
 */
export function buildUnifiedPageSelectionAttrs(user: { readonly color?: string }): {
  readonly class: string;
  readonly style: string;
  readonly "data-collaborative-selection": "true";
} {
  const color = user.color?.trim() || "#888888";
  return {
    class: "ProseMirror-yjs-selection",
    style: `background-color: ${collaborativeSelectionBackground(color)};`,
    "data-collaborative-selection": "true",
  };
}
