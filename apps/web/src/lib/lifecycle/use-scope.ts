"use client";

import { useEffect, useLayoutEffect, type DependencyList } from "react";
import { createScope, type Scope, type ScopeKind } from "./scope";

/**
 * Binds an RAII `Scope` to a React `useEffect` activation.
 *
 * Creating a fresh `Scope` per effect mount guarantees StrictMode double-invoke
 * safety and deterministic LIFO cleanup when dependencies change or the
 * component unmounts.
 */
export function useScopedEffect<K extends ScopeKind>(
  kind: K,
  label: string,
  setup: (scope: Scope<K>) => void,
  deps: DependencyList,
): void {
  useEffect(() => {
    const scope = createScope(kind, label);
    setup(scope);
    return () => scope.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller supplies explicit dependency list
  }, deps);
}

/**
 * Binds an RAII `Scope` to a React `useLayoutEffect` activation.
 */
export function useScopedLayoutEffect<K extends ScopeKind>(
  kind: K,
  label: string,
  setup: (scope: Scope<K>) => void,
  deps: DependencyList,
): void {
  useLayoutEffect(() => {
    const scope = createScope(kind, label);
    setup(scope);
    return () => scope.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller supplies explicit dependency list
  }, deps);
}
