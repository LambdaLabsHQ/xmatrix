import { useMemo, useSyncExternalStore } from "react";

// Cross-document navigation also works in the extension, whose Navigation API
// handler owns the boundary between the side panel and a browser tab.
const router = {
  push: (href: string) => window.location.assign(href),
  replace: (href: string) => window.location.replace(href),
  back: () => window.history.back(),
  forward: () => window.history.forward(),
};

export function useRouter() {
  return router;
}

function subscribeAddress(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

export function usePathname() {
  return useSyncExternalStore(subscribeAddress, () => location.pathname, () => "/app");
}

export function useSearchParams() {
  const search = useSyncExternalStore(subscribeAddress, () => location.search, () => "");
  return useMemo(() => new URLSearchParams(search), [search]);
}
