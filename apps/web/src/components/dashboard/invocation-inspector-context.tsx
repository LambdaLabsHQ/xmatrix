"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type {
  DetailsErrorCode,
  FaceOf,
  LaunchParameterEvidence,
  OpaqueErrorCode,
  PresentedRoutingDecision,
} from "@xmatrix/protocol";
import type { InvocationView } from "./mention-invocation-state";

export type InvocationAction = {
  label: string;
  busyLabel: string;
  explanation?: string;
  failure: string;
  run: () => Promise<void>;
};

export type InvocationJevSource = {
  channelId: string;
  messageId: string;
  sourceMention?: string;
  invocationId?: string;
  rejectedAt?: string;
  parameters?: LaunchParameterEvidence;
};

export interface InvocationInspectorEntry {
  readonly id: string;
  readonly title: ReactNode;
  readonly plainTitle: string;
  readonly subtitle: string;
  readonly face?: FaceOf;
  readonly view: InvocationView;
  readonly sourceAddress: string;
  readonly jev?: InvocationJevSource;
  readonly decision?: PresentedRoutingDecision;
  readonly lead?: ReactNode;
  readonly context?: ReactNode;
  readonly details?: ReactNode;
  readonly errorCode?: OpaqueErrorCode | DetailsErrorCode | string;
  readonly diagnosticId?: string;
  readonly invocationId?: string;
  readonly action?: InvocationAction;
  readonly sourceMessageId?: string;
  readonly instanceId?: string;
  readonly channelId?: string;
}

interface InvocationInspectorStore {
  readonly available: boolean;
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => InvocationInspectorEntry | null;
  readonly getActiveId: () => string | null;
  readonly open: (entry: InvocationInspectorEntry) => void;
  readonly toggle: (entry: InvocationInspectorEntry) => void;
  readonly syncActive: (entry: InvocationInspectorEntry) => void;
  readonly close: (options?: { keepOverlay?: boolean }) => void;
}

const InvocationInspectorContext = createContext<InvocationInspectorStore | null>(null);

export function InvocationInspectorProvider({
  scopeKey,
  viewportKey,
  onEnsureVisible,
  onDismissOverlay,
  children,
}: {
  readonly scopeKey?: string | null;
  readonly viewportKey?: string;
  readonly onEnsureVisible?: () => void;
  readonly onDismissOverlay?: () => void;
  readonly children: ReactNode;
}) {
  const callbacksRef = useRef({ onEnsureVisible, onDismissOverlay });
  callbacksRef.current = { onEnsureVisible, onDismissOverlay };

  const store = useMemo<InvocationInspectorStore>(() => {
    let activeEntry: InvocationInspectorEntry | null = null;
    const listeners = new Set<() => void>();
    const emit = () => {
      for (const listener of listeners) listener();
    };
    return {
      available: true,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      getSnapshot: () => activeEntry,
      getActiveId: () => activeEntry?.id ?? null,
      open: (entry) => {
        activeEntry = entry;
        emit();
        callbacksRef.current.onEnsureVisible?.();
      },
      toggle: (entry) => {
        if (activeEntry?.id === entry.id) {
          activeEntry = null;
          emit();
          callbacksRef.current.onDismissOverlay?.();
          return;
        }
        activeEntry = entry;
        emit();
        callbacksRef.current.onEnsureVisible?.();
      },
      syncActive: (entry) => {
        if (activeEntry?.id !== entry.id) return;
        activeEntry = entry;
        emit();
      },
      close: (options) => {
        if (!activeEntry) return;
        activeEntry = null;
        emit();
        if (!options?.keepOverlay) {
          callbacksRef.current.onDismissOverlay?.();
        }
      },
    };
  }, []);

  const previousScopeRef = useRef(scopeKey);
  useEffect(() => {
    if (previousScopeRef.current !== scopeKey) {
      previousScopeRef.current = scopeKey;
      store.close({ keepOverlay: true });
    }
  }, [scopeKey, store]);

  const previousViewportRef = useRef(viewportKey);
  useEffect(() => {
    if (previousViewportRef.current !== viewportKey) {
      previousViewportRef.current = viewportKey;
      if (store.getSnapshot()) {
        callbacksRef.current.onEnsureVisible?.();
      }
    }
  }, [viewportKey, store]);

  return (
    <InvocationInspectorContext.Provider value={store}>
      {children}
    </InvocationInspectorContext.Provider>
  );
}

const EMPTY_SUBSCRIBE = () => () => {};
const EMPTY_NULL = () => null;

export function useInvocationInspector() {
  return useContext(InvocationInspectorContext);
}

export function useActiveInvocationInspector(): {
  readonly entry: InvocationInspectorEntry | null;
  readonly close: (options?: { keepOverlay?: boolean }) => void;
} {
  const store = useContext(InvocationInspectorContext);
  const entry = useSyncExternalStore(
    store ? store.subscribe : EMPTY_SUBSCRIBE,
    store ? store.getSnapshot : EMPTY_NULL,
    EMPTY_NULL,
  );
  return {
    entry,
    close: store ? store.close : () => {},
  };
}

export function useIsInvocationInspected(id: string | undefined): boolean {
  const store = useContext(InvocationInspectorContext);
  const activeId = useSyncExternalStore(
    store ? store.subscribe : EMPTY_SUBSCRIBE,
    store ? store.getActiveId : EMPTY_NULL,
    EMPTY_NULL,
  );
  return Boolean(id && activeId === id);
}

/**
 * Editable inline controls injected only when a landed `@` command chip renders
 * inside an active `LiveBlockEditor`. Keeps the chip's existing visual highlight
 * intact while layering hover edit/delete buttons and two-step delete confirmation.
 */
export interface LiveBlockChipActions {
  readonly spanKey: string;
  readonly armed: boolean;
  readonly armedByKeyboard: boolean;
  /** True when deleting this declaration stops/removes a live or starting instance. */
  readonly stopsInstance: boolean;
  /** Human-readable instance target (e.g. `@antigravity:2`) for confirmation copy. */
  readonly targetLabel: string;
  readonly onEdit: () => void;
  readonly onArmDelete: () => void;
  readonly onConfirmDelete: () => void;
  readonly onCancelDelete: () => void;
}

const LiveBlockChipActionsContext = createContext<LiveBlockChipActions | null>(null);

export function LiveBlockChipActionsProvider({
  value,
  children,
}: {
  readonly value: LiveBlockChipActions | null;
  readonly children: ReactNode;
}) {
  return (
    <LiveBlockChipActionsContext.Provider value={value}>
      {children}
    </LiveBlockChipActionsContext.Provider>
  );
}

export function useLiveBlockChipActions(): LiveBlockChipActions | null {
  return useContext(LiveBlockChipActionsContext);
}
