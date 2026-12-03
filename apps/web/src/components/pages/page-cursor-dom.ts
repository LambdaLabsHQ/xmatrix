import { faceInitials, staticFace, type FaceOf } from "@xmatrix/protocol";
import { collaborativeSelectionBackground } from "../dashboard/collaborative-selection";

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
  cursor.dataset.workingCursorCaret = "true";
  cursor.dataset.workingCursorActorKind = actorKind;
  cursor.style.borderColor = color;
  cursor.style.color = color;
  if (actorKind === "agent") cursor.dataset.agent = "";

  const label = document.createElement("div");
  label.className = "ProseMirror-yjs-cursor-label";
  label.dataset.workingCursorFlag = "true";
  label.dataset.workingCursorActorKind = actorKind;
  label.style.backgroundColor = color;
  label.style.color = "#ffffff";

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
  name.style.overflow = "hidden";
  name.style.textOverflow = "ellipsis";
  name.textContent = displayName;

  label.append(avatar, name);
  cursor.append("\u2060", label, "\u2060");
  return cursor;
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
