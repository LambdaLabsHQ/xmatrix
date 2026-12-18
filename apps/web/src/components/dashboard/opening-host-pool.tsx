import { createContext, startTransition, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const MAX_OPENING_HOST_POOL_SIZE = 48;
const PREWARM_OPENING_HOST_COUNT = 32;

export interface OpeningHostPool {
  acquire(): HTMLDivElement;
  release(host: HTMLDivElement): void;
  releaseMap(hosts: Map<string, HTMLDivElement>): void;
}

function scrubDetachedHost(host: HTMLDivElement): void {
  while (host.attributes.length > 0) {
    const attr = host.attributes[0];
    if (!attr) break;
    host.removeAttribute(attr.name);
  }
}

export function createOpeningHostPool(_ownerKey?: string): OpeningHostPool & {
  readonly ownerKey?: string;
  isPrewarmed(): boolean;
  markPrewarmed(): void;
  warmCount(): number;
} {
  const warmPool: HTMLDivElement[] = [];
  const pendingRelease = new Set<HTMLDivElement>();
  const state = { flushScheduled: false, prewarmed: false };

  const flushReleases = () => {
    state.flushScheduled = false;
    for (const host of pendingRelease) {
      pendingRelease.delete(host);
      if (host.isConnected || host.childNodes.length > 0) continue;
      if (warmPool.length >= MAX_OPENING_HOST_POOL_SIZE) continue;
      scrubDetachedHost(host);
      warmPool.push(host);
    }
  };

  const release = (host: HTMLDivElement) => {
    if (typeof window === "undefined") return;
    pendingRelease.add(host);
    if (state.flushScheduled) return;
    state.flushScheduled = true;
    window.requestAnimationFrame(() => {
      window.setTimeout(flushReleases, 0);
    });
  };

  return {
    acquire() {
      while (warmPool.length > 0) {
        const host = warmPool.pop()!;
        if (!host.isConnected && host.childNodes.length === 0) {
          scrubDetachedHost(host);
          return host;
        }
      }
      return document.createElement("div");
    },
    release,
    releaseMap(hosts: Map<string, HTMLDivElement>) {
      if (hosts.size === 0) return;
      for (const host of hosts.values()) {
        release(host);
      }
      hosts.clear();
    },
    isPrewarmed: () => state.prewarmed,
    markPrewarmed: () => { state.prewarmed = true; },
    warmCount: () => warmPool.length,
    ownerKey: _ownerKey,
  };
}

const fallbackOpeningHostPool: OpeningHostPool = {
  acquire: () => document.createElement("div"),
  release: () => undefined,
  releaseMap: (hosts) => { hosts.clear(); },
};

const OpeningHostPoolContext = createContext<OpeningHostPool>(fallbackOpeningHostPool);

export function useOpeningHostPool(): OpeningHostPool {
  return useContext(OpeningHostPoolContext);
}

/**
 * Account-scoped pool of detached `HTMLDivElement` portal containers whose React DOM
 * event delegation is pre-initialized once during post-paint idle time, eliminating
 * ~140 native `addEventListener` calls per opening row on Frame 0 of channel switches.
 */
export function OpeningHostPoolProvider({ ownerKey, children }: { ownerKey: string; children: ReactNode }) {
  const pool = useMemo(() => createOpeningHostPool(ownerKey), [ownerKey]);
  const [warmingHosts, setWarmingHosts] = useState<readonly HTMLDivElement[] | null>(null);

  useEffect(() => {
    if (pool.isPrewarmed() || typeof window === "undefined" || typeof document === "undefined") return;
    let timer: number | null = null;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        timer = null;
        if (pool.isPrewarmed()) return;
        const needed = Math.max(0, PREWARM_OPENING_HOST_COUNT - pool.warmCount());
        if (needed === 0) {
          pool.markPrewarmed();
          return;
        }
        const batch = Array.from({ length: needed }, () => document.createElement("div"));
        startTransition(() => {
          setWarmingHosts(batch);
        });
      }, 40);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [pool]);

  useEffect(() => {
    if (!warmingHosts) return;
    pool.markPrewarmed();
    const batch = warmingHosts;
    startTransition(() => {
      setWarmingHosts(null);
    });
    for (const host of batch) {
      pool.release(host);
    }
  }, [pool, warmingHosts]);

  return (
    <OpeningHostPoolContext value={pool}>
      {children}
      {warmingHosts ? warmingHosts.map((host, idx) => createPortal(null, host, `opening-host-prewarm-${idx}`)) : null}
    </OpeningHostPoolContext>
  );
}
