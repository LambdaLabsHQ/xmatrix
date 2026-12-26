import { createRootRoute, createRoute, createRouter, lazyRouteComponent, RouterProvider, useParams } from "@tanstack/react-router";
import { lazy, useCallback, useLayoutEffect, useState, type ComponentType } from "react";
import { AppFailureScreen } from "@/components/app-failure/app-failure-screen";
import { appDocument, type documents } from "./routes";
import SiteFrame from "@/components/site-document";
import { createModulePreloader } from "./dynamic";
import { Navigation } from "./navigation";
import { WarmRouteStartupFallback } from "./warm-startup-fallback";
import { preloadMessageTimeline } from "@/components/dashboard/preloaded-message-timeline";

const workspaceLayoutPreloader = createModulePreloader<ComponentType>(() =>
  import("@/app/(en)/workspace/layout").then((mod) => mod.default),
);

function WorkspaceRoute() {
  const [Loaded, setLoaded] = useState<ComponentType | null>(() => workspaceLayoutPreloader.current());
  const [firstFramePainted, setFirstFramePainted] = useState(() => workspaceLayoutPreloader.current() !== null);
  const handleFirstFramePainted = useCallback(() => {
    setFirstFramePainted(true);
  }, []);
  useLayoutEffect(() => {
    if (Loaded) {
      document.getElementById("startup-frame")?.remove();
      return;
    }
    if (!firstFramePainted) return;
    let active = true;
    void preloadMessageTimeline().catch(() => undefined);
    void workspaceLayoutPreloader.preload().then(
      (Component) => {
        if (active) setLoaded(() => Component);
      },
      () => {
        document.getElementById("startup-frame")?.remove();
      },
    );
    return () => {
      active = false;
    };
  }, [Loaded, firstFramePainted]);
  if (Loaded) return <Loaded />;
  return <WarmRouteStartupFallback onFirstFramePainted={handleFirstFramePainted} />;
}
const Invite = lazy(() => import("@/app/(en)/spaces/invite/[token]/invite-client")
  .then(({ SpaceInviteClient }) => ({ default: SpaceInviteClient })));
const Join = lazy(() => import("@/app/(en)/spaces/join/[spaceId]/join-client")
  .then(({ SpaceJoinClient }) => ({ default: SpaceJoinClient })));

const root = createRootRoute({
  errorComponent: ({ error, info, reset }) => {
    if (typeof document !== "undefined") document.getElementById("startup-frame")?.remove();
    return <AppFailureScreen error={error instanceof Error ? error : new Error(String(error))} info={info} reset={reset} />;
  },
});
const screens = {
  "/login": lazyRouteComponent(() => import("@/app/(en)/login/page")),
  "/login/password": lazyRouteComponent(() => import("@/app/(en)/login/password/page")),
  "/reset-password": lazyRouteComponent(() => import("@/app/(en)/reset-password/page")),
  "/upgrade-required": lazyRouteComponent(() => import("@/app/(en)/upgrade-required/page")),
  "/billing": lazyRouteComponent(() => import("@/app/(en)/billing/page")),
  "/console": lazyRouteComponent(() => import("@/app/(en)/console/page")),
  "/account/delete": lazyRouteComponent(() => import("@/app/(en)/account/delete/page")),
  "/oauth/authorize": lazyRouteComponent(() => import("@/app/(en)/oauth/authorize/page")),
  "/oauth/consent": lazyRouteComponent(() => import("@/app/(en)/oauth/consent/page")),
  "/connect/github": lazyRouteComponent(() => import("@/app/(en)/connect/github/page")),
  "/connect/wecom": lazyRouteComponent(() => import("@/app/(en)/connect/wecom/page")),
  "/connect/dingtalk": lazyRouteComponent(() => import("@/app/(en)/connect/dingtalk/page")),
  "/connect/sentry": lazyRouteComponent(() => import("@/app/(en)/connect/sentry/page")),
  "/connect/slack": lazyRouteComponent(() => import("@/app/(en)/connect/slack/page")),
  "/connect/oauth": lazyRouteComponent(() => import("@/app/(en)/connect/oauth/page")),
} satisfies Record<keyof typeof documents, React.ComponentType>;

function InviteScreen() {
  const { token } = useParams({ from: "/spaces/invite/$token" });
  return <Invite token={token} />;
}
function JoinScreen() {
  const { spaceId } = useParams({ from: "/spaces/join/$spaceId" });
  return <Join spaceId={spaceId} />;
}

const routeTree = root.addChildren([
  ...Object.entries(screens).map(([path, component]) => createRoute({ getParentRoute: () => root, path, component })),
  // The splat also matches bare /app. Keep one mounted workspace when the
  // browser history is updated with the selected Space and Flow.
  ...["/app/$", "/workspace"].map(path => createRoute({
    getParentRoute: () => root,
    path,
    component: WorkspaceRoute,
  })),
  createRoute({ getParentRoute: () => root, path: "/spaces/invite/$token", component: InviteScreen }),
  createRoute({ getParentRoute: () => root, path: "/spaces/join/$spaceId", component: JoinScreen }),
  ...(import.meta.env.DEV ? [createRoute({ getParentRoute: () => root, path: "/dev/glass-lab",
    component: lazyRouteComponent(() => import("@/app/(en)/dev/glass-lab/page")) })] : []),
]);

// A URL can include repeated OAuth parameters and opaque CLI callback state.
// Preserve the original query verbatim. Each screen parses its own parameters.
const router = createRouter({
  routeTree,
  parseSearch: raw => ({ raw }),
  stringifySearch: query => query.raw || "",
  defaultPreload: false,
});

// createRoot commits the providers before the lazy route is available. Keep
// the server frame outside that root until the first route (or error) commits.
if (document.getElementById("startup-frame")) {
  const unsubscribe = router.subscribe("onRendered", () => {
    const path = window.location.pathname;
    if (path === "/app" || path.startsWith("/app/") || path === "/workspace" || path.startsWith("/workspace/")) {
      return;
    }
    document.getElementById("startup-frame")?.remove();
    unsubscribe();
  });
}

// Preserve the native bridge and the active AuthProvider across sign-in.
// Public documents and provider handoffs still require a document navigation.
function navigate(href: string, replace: boolean) {
  const url = new URL(href, location.href);
  if (url.origin === location.origin && appDocument(url.pathname)) {
    void router.navigate({ href: url.pathname + url.search + url.hash, replace });
  } else if (replace) location.replace(url.href);
  else location.assign(url.href);
}

const navigation = {
  push: (href: string) => navigate(href, false),
  replace: (href: string) => navigate(href, true),
  back: () => router.history.back(),
  forward: () => router.history.forward(),
};

export default function Application() {
  return (
    <Navigation value={navigation}>
      <SiteFrame>
        <RouterProvider router={router} />
      </SiteFrame>
    </Navigation>
  );
}
