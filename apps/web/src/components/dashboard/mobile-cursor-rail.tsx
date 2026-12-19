"use client";

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { FaceOf } from "@xmatrix/protocol";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { Face } from "./face";
import { whilePageActive } from "@/lib/connectivity/connectivity";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { readActiveGlideOffset } from "./use-working-cursor";
import {
  buildMobileRailAnchorPoint,
  layoutMobileCursorRail,
  MOBILE_CURSOR_AVATAR_SIZE_PX,
  MOBILE_CURSOR_RAIL_MEDIA_QUERY,
  type MobileCursorRailDirection,
} from "./mobile-cursor-rail-layout";

export function buildMobileHumanCursorPopover(item: MobileCursorRailItem, rect: DOMRect) {
  return {
    ...buildMobileRailAnchorPoint(rect, item.actorKey),
    details: {
      actorKind: "user" as const,
      instanceId: item.actorId,
      name: item.name,
      face: item.face,
      color: item.color,
      status: item.active ? "active" : "idle",
      statusText: item.statusText,
    },
  };
}

export interface MobileCursorRailItem {
  readonly actorKey: string;
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly name: string;
  readonly face: FaceOf;
  readonly color: string;
  readonly active: boolean;
  readonly waitingOnViewer?: boolean;
  readonly statusText?: string;
  readonly blockId?: string;
  readonly direction: MobileCursorRailDirection;
  readonly targetY: number;
  readonly priority: number;
}

/**
 * Tracks whether the viewport is in the mobile single-column range (`<= 767px`),
 * matching the repository-wide `PHONE_MEDIA_QUERY` / Tailwind `max-md` breakpoint.
 */
export function useIsMobileCursorViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia(MOBILE_CURSOR_RAIL_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(MOBILE_CURSOR_RAIL_MEDIA_QUERY);
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener?.("change", update);
    return () => mql.removeEventListener?.("change", update);
  }, []);

  return isMobile;
}

export interface MeasuredMobileCaretPosition {
  readonly direction: MobileCursorRailDirection;
  readonly targetY: number;
  /** True when the collaborator's inline nameplate fits on-screen without covering text, so the right rail omits a duplicate avatar. */
  readonly inlined?: boolean;
}

function caretPositionsEqual(
  a: ReadonlyMap<string, MeasuredMobileCaretPosition>,
  b: ReadonlyMap<string, MeasuredMobileCaretPosition>,
): boolean {
  if (a.size !== b.size) return false;
  for (const [key, va] of a) {
    const vb = b.get(key);
    if (!vb || vb.direction !== va.direction || Boolean(vb.inlined) !== Boolean(va.inlined)
      || (va.direction === "in" && !va.inlined && Math.abs(vb.targetY - va.targetY) > 1)) {
      return false;
    }
  }
  return true;
}

export function useMobileCaretPositions(
  scrollRoot: HTMLElement | null,
  enabled: boolean,
  depsSignature?: string,
): ReadonlyMap<string, MeasuredMobileCaretPosition> {
  const paneActive = useAnimationActivity();
  const [positions, setPositions] = useState<ReadonlyMap<string, MeasuredMobileCaretPosition>>(() => new Map());

  useLayoutEffect(() => {
    if (!paneActive || !enabled || !scrollRoot) {
      setPositions((prev) => (prev.size === 0 ? prev : new Map()));
      return;
    }

    let frame = 0;
    const measure = () => {
      frame = 0;
      const carets = scrollRoot.querySelectorAll<HTMLElement>("[data-working-cursor-caret][data-cursor-actor-key]");
      if (!carets.length) {
        setPositions((prev) => (prev.size === 0 ? prev : new Map()));
        return;
      }
      const rootRect = scrollRoot.getBoundingClientRect();
      if (rootRect.height <= 0) return;
      const layoutHeight = scrollRoot.clientHeight || rootRect.height;
      const scaleY = layoutHeight > 0 ? rootRect.height / layoutHeight : 1;
      const next = new Map<string, MeasuredMobileCaretPosition>();
      for (const el of carets) {
        const key = el.dataset.cursorActorKey;
        if (!key) continue;
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0) continue;
        const { dy } = readActiveGlideOffset(el);
        const centerY = Math.round((rect.top - rootRect.top) / scaleY - dy + rect.height / (2 * scaleY));
        const direction: MobileCursorRailDirection =
          centerY < 0 ? "above" : centerY > layoutHeight ? "below" : "in";
        const flag = el.querySelector<HTMLElement>('[data-working-cursor-flag="true"]');
        const inlined = direction === "in" && Boolean(flag) && !flag!.hasAttribute("data-mobile-rail-fallback");
        next.set(key, { direction, targetY: centerY, inlined });
      }
      setPositions((prev) => (caretPositionsEqual(prev, next) ? prev : next));
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    return whilePageActive(() => {
      measure();
      scrollRoot.addEventListener("scroll", schedule, { passive: true });
      const resize = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
      resize?.observe(scrollRoot);
      const mutations = new MutationObserver(schedule);
      mutations.observe(scrollRoot, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-cursor-actor-key", "data-cursor-state", "data-mobile-rail-fallback"],
      });

      return () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        scrollRoot.removeEventListener("scroll", schedule);
        resize?.disconnect();
        mutations.disconnect();
      };
    });
  }, [enabled, paneActive, scrollRoot, depsSignature]);

  return positions;
}

/**
 * Synchronizes `data-mobile-inspected-actor` on the document scroll root and
 * `data-mobile-cursor-focused="true"` on the inspected collaborator's inline caret
 * so opening a mobile `CursorInstancePopover` dims unrelated carets and highlights
 * the exact caret belonging to the opened card.
 */
export function useMobileInspectedCaretHighlight(
  rootEl: HTMLElement | null,
  inspectedActorKey: string | null | undefined,
): void {
  useLayoutEffect(() => {
    if (!rootEl) return;
    const clearAll = () => {
      delete rootEl.dataset.mobileInspectedActor;
      for (const el of rootEl.querySelectorAll<HTMLElement>("[data-working-cursor-caret]")) {
        if (el.dataset.mobileCursorFocused !== undefined) delete el.dataset.mobileCursorFocused;
        if (el.dataset.mobileCursorDimmed !== undefined) {
          delete el.dataset.mobileCursorDimmed;
          el.style.removeProperty("opacity");
        }
      }
    };
    if (!inspectedActorKey) {
      clearAll();
      return;
    }

    const sync = () => {
      rootEl.dataset.mobileInspectedActor = inspectedActorKey;
      for (const el of rootEl.querySelectorAll<HTMLElement>("[data-working-cursor-caret]")) {
        const key = el.dataset.cursorActorKey;
        if (key === inspectedActorKey) {
          el.dataset.mobileCursorFocused = "true";
          if (el.dataset.mobileCursorDimmed !== undefined) delete el.dataset.mobileCursorDimmed;
          el.style.opacity = "1";
        } else {
          if (el.dataset.mobileCursorFocused !== undefined) delete el.dataset.mobileCursorFocused;
          el.dataset.mobileCursorDimmed = "true";
          el.style.opacity = "0.28";
        }
      }
    };

    sync();
    const observer = new MutationObserver(sync);
    observer.observe(rootEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-cursor-actor-key"] });
    return () => {
      observer.disconnect();
      clearAll();
    };
  }, [rootEl, inspectedActorKey]);
}

const WAITING_AMBER = "#b45309";
const BUTTON_HIT_SIZE = 32;

/**
 * Fixed-X right-edge vertical avatar column for mobile Flow Channels and Memory Pages.
 *
 * - Keeps prose completely free of floating cursor flags: only the pure 2.5px caret renders inline.
 * - Each collaborator's flat circular avatar sits in this single right column with constant X
 *   while its Y glides smoothly alongside its caret line.
 * - Offscreen collaborators pin at the top (`above`) or bottom (`below`) with directional chevrons;
 *   tapping an offscreen avatar jumps to its line, tapping an in-view avatar opens `CursorInstancePopover`.
 */
export const MobileCursorRail = memo(function MobileCursorRail({
  items,
  inspectedActorKey,
  bottomInsetPx = 0,
  onJump,
  onInspect,
  className,
}: {
  readonly items: readonly MobileCursorRailItem[];
  readonly inspectedActorKey?: string | null;
  readonly bottomInsetPx?: number;
  readonly onJump: (item: MobileCursorRailItem) => void;
  readonly onInspect: (item: MobileCursorRailItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
  readonly className?: string;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [trackHeight, setTrackHeight] = useState(0);

  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.round(el.clientHeight);
      setTrackHeight((prev) => (Math.abs(prev - next) <= 1 ? prev : next));
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [items.length]);

  const placements = useMemo(() => {
    if (items.length === 0 || trackHeight <= 0) return [];
    const byKey = new Map(items.map((item) => [item.actorKey, item]));
    return layoutMobileCursorRail(
      items.map((item) => ({
        actorKey: item.actorKey,
        direction: item.direction,
        targetY: item.targetY,
        priority: item.priority,
      })),
      trackHeight,
      { bottomInset: Math.max(22, bottomInsetPx + 22) },
    )
      .map((placement) => {
        const item = byKey.get(placement.actorKey);
        return item ? { item, placement } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [bottomInsetPx, items, trackHeight]);

  if (items.length === 0) return null;

  return (
    <div
      ref={trackRef}
      data-testid="mobile-cursor-rail"
      aria-label="Active collaborators"
      className={cn(
        "app-mobile-cursor-rail pointer-events-none absolute inset-y-0 right-[4px] z-20 w-[32px] overflow-visible select-none",
        className,
      )}
    >
      {placements.map(({ item, placement }) => {
        const ringColor = item.waitingOnViewer ? WAITING_AMBER : item.color;
        const isInspected = inspectedActorKey === item.actorKey;
        const isDimmed = Boolean(inspectedActorKey && !isInspected);
        const topOffset = Math.round(placement.y - BUTTON_HIT_SIZE / 2);
        const dirLabel = item.direction === "above"
          ? "above viewport, tap to jump"
          : item.direction === "below"
            ? "below viewport, tap to jump"
            : item.statusText || (item.active ? "active" : "idle");

        return (
          <button
            key={item.actorKey}
            type="button"
            data-mobile-cursor-rail-actor={item.actorKey}
            data-actor-kind={item.actorKind}
            data-mobile-cursor-rail-direction={item.direction}
            data-block-id={item.blockId}
            data-active={item.active ? "true" : undefined}
            data-waiting-on-viewer={item.waitingOnViewer ? "true" : undefined}
            data-mobile-rail-inspected={isInspected ? "true" : undefined}
            aria-label={`${item.name} (${dirLabel})`}
            aria-expanded={item.direction === "in" ? isInspected : undefined}
            title={item.statusText ? `${item.name} · ${item.statusText}` : item.name}
            style={{
              transform: `translate3d(0, ${topOffset}px, 0)`,
              "--mobile-rail-color": ringColor,
            } as CSSProperties}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (item.direction !== "in") {
                onJump(item);
                return;
              }
              onInspect(item, event);
            }}
            className={cn(
              "pointer-events-auto absolute left-0 top-0 grid size-[32px] place-items-center rounded-full p-0 [box-shadow:none] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary [-webkit-tap-highlight-color:transparent]",
              "transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none",
              isDimmed ? "opacity-30" : "opacity-100",
            )}
          >
            {item.direction === "above" && (
              <ChevronUp
                aria-hidden="true"
                strokeWidth={2.75}
                style={{ color: ringColor }}
                className="pointer-events-none absolute -top-[9px] left-1/2 size-3 -translate-x-1/2"
              />
            )}
            <span
              style={{
                width: MOBILE_CURSOR_AVATAR_SIZE_PX,
                height: MOBILE_CURSOR_AVATAR_SIZE_PX,
                borderColor: ringColor,
                borderWidth: 2,
              }}
              className="relative inline-flex items-center justify-center rounded-full bg-white shadow-none"
            >
              <Face
                of={item.face}
                size="xs"
                shape="circle"
                showKindBadge={false}
                glass={false}
                className="size-[22px]! shrink-0 rounded-full shadow-none [&_.identity-avatar-face]:!size-[22px]"
              />
              {item.active && (
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: ringColor }}
                  className="pointer-events-none absolute -bottom-[2px] -right-[2px] size-[8px] rounded-full border-[1.5px] border-[var(--app-panel-paper,#f8f6f2)]"
                />
              )}
            </span>
            {item.direction === "below" && (
              <ChevronDown
                aria-hidden="true"
                strokeWidth={2.75}
                style={{ color: ringColor }}
                className="pointer-events-none absolute -bottom-[9px] left-1/2 size-3 -translate-x-1/2"
              />
            )}
          </button>
        );
      })}
    </div>
  );
});
