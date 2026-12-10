"use client";

import { useLayoutEffect, useSyncExternalStore, type ComponentProps, type MutableRefObject } from "react";
import type { SerializedSpace } from "@xmatrix/protocol";

import type { CreateAction } from "./list-create";
import { morphDockTabSign, type DockTabSlideStore } from "./use-dock-tab-slide";
import type { MobileListTransitionStore } from "./use-mobile-list-transition";
import { CreateFab, MobileTabDock, TopWorkspaceBar } from "./workspace-shell-chrome";
import { DOCK_TAB_VIEWS, type AppView } from "./workspace-shell-navigation";

const noServerSnapshot = () => null;

/** What every dock tab's own bar shows: the Space's sign and search. */
type TabRootBar = {
  spaces: SerializedSpace[];
  currentSpaceId: string | null;
  onOpenSearch: () => void;
  onSelectSpace: (spaceId: string) => void;
  onBack: () => void;
  onOpenMore: () => void;
};

/**
 * The channel list's own bar and controls, drawn over the conversation's
 * while the two trade places (use-mobile-list-transition): the bar inert and
 * unread, the + and the web dock out of reach until the list is the screen.
 * It renders on its own, so starting or ending the change does not render the
 * shell around it.
 */
export function MobileListTransitionLayer({ store, targetView = "messages", bar, listCreate, webDock, statusLive, onChangeView }: {
  store: MobileListTransitionStore;
  /** The dock root view the list belongs to (Flow for conversations/Overview, Memory for pages). */
  targetView?: AppView;
  bar: TabRootBar;
  /** The list's + (a new conversation or page). */
  listCreate: CreateAction | null;
  /** This client draws the web dock; the iOS app draws its own tab bar. */
  webDock: boolean;
  statusLive: boolean;
  onChangeView: (view: AppView) => void;
}) {
  const stage = useSyncExternalStore(store.subscribe, store.get, noServerSnapshot);
  if (!stage) return null;
  return (
    <>
      {/* The conversation bar's paper, which clears as the list arrives under it. */}
      <div className="app-list-transition-band max-md:fixed max-md:inset-x-0 max-md:top-0 max-md:h-[var(--mobile-topbar-space)] max-md:z-[calc(var(--z-nav)-1)] max-md:pointer-events-none" aria-hidden="true" />
      <TopWorkspaceBar ghost="app-list-transition-target" channel={null} view={targetView} {...bar} />
      <div className="app-list-transition-controls contents" inert aria-hidden="true">
        <CreateFab action={listCreate} />
        {webDock && <MobileTabDock activeView={targetView} statusLive={statusLive} onChangeView={onChangeView} />}
      </div>
      {/* Set up for a swipe that may not come, the page still takes taps. */}
      {stage !== "prepared" && <div className="app-list-transition-shield fixed inset-0 z-[var(--z-toast)]" aria-hidden="true" />}
    </>
  );
}

/**
 * Keeps the + FAB responsive when sliding from a tab without one (Agents/More) to
 * one that has it (Flow/Memory), while keeping an outgoing + mounted so the slide
 * controller can carry it off-screen.
 */
export function SlidingCreateFab({
  slide,
  action,
  actionForSlot,
}: {
  slide: DockTabSlideStore;
  action: CreateAction | null;
  actionForSlot: (slot: number) => CreateAction | null;
}) {
  const pendingSlot = useSyncExternalStore(slide.pending.subscribe, slide.pending.get, noServerSnapshot);
  const pendingAction = pendingSlot !== null ? actionForSlot(pendingSlot) : null;
  const resolved = pendingAction ?? action;
  return <CreateFab action={resolved} />;
}

/** The web dock, marking the tab a slide is going to from the moment it starts (use-dock-tab-slide). */
export function SlidingMobileTabDock({ slide, activeView, ...dock }: ComponentProps<typeof MobileTabDock> & {
  slide: DockTabSlideStore;
}) {
  const pendingSlot = useSyncExternalStore(slide.pending.subscribe, slide.pending.get, noServerSnapshot);
  return <MobileTabDock activeView={DOCK_TAB_VIEWS[pendingSlot ?? -1] ?? activeView} {...dock} />;
}

/** The leaving bar's text layer when a dock tab switch changes the fixed wood plank's title/length. */
export function DockTabSlideLayer({ store, rootRef, bar }: {
  store: DockTabSlideStore;
  rootRef: MutableRefObject<HTMLElement | null>;
  bar: TabRootBar;
}) {
  const slide = useSyncExternalStore(store.subscribe, store.get, noServerSnapshot);
  useLayoutEffect(() => {
    if (!slide) return;
    const morph = rootRef.current ? morphDockTabSign(rootRef.current, slide) : null;
    const clear = () => {
      morph?.cleanup();
      if (store.get() === slide) store.set(null);
    };
    if (morph) {
      void morph.finished.then(clear, clear);
      return () => morph.cleanup();
    }
    clear();
  }, [rootRef, slide, store]);
  if (!slide) return null;
  return <TopWorkspaceBar key={slide.key} ghost="app-dock-tab-slide-outgoing" channel={null} view={slide.leavingView} {...bar} />;
}
