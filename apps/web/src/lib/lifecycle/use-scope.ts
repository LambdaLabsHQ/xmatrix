"use client";

import { useEffect, useLayoutEffect, type DependencyList } from "react";
import { createScope, type Scope, type ScopeKind } from "./scope";

const runScoped = <K extends ScopeKind>(kind: K, label: string, setup: (scope: Scope<K>) => void) => {
  const scope = createScope(kind, label);
  setup(scope);
  return () => scope.dispose();
};

/** Binds a StrictMode-safe RAII `Scope` to a React `useEffect` activation. */
export const useScopedEffect = <K extends ScopeKind>(kind: K, label: string, setup: (scope: Scope<K>) => void, deps: DependencyList): void =>
  // eslint-disable-next-line react-hooks/exhaustive-deps -- caller supplies explicit dependency list
  useEffect(() => runScoped(kind, label, setup), deps);

/** Binds a StrictMode-safe RAII `Scope` to a React `useLayoutEffect` activation. */
export const useScopedLayoutEffect = <K extends ScopeKind>(kind: K, label: string, setup: (scope: Scope<K>) => void, deps: DependencyList): void =>
  // eslint-disable-next-line react-hooks/exhaustive-deps -- caller supplies explicit dependency list
  useLayoutEffect(() => runScoped(kind, label, setup), deps);
