"use client";

/**
 * Platform admin reads and the address state its views share.
 *
 * Every read here is metadata only and is recorded in the Hub's admin audit
 * trail; the Hub re-checks operator authority on each request.
 */

import { useCallback, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ADMIN_AUDIT_WEB_ROUTE,
  ADMIN_OPERATIONS_WEB_ROUTE,
  ADMIN_OVERVIEW_WEB_ROUTE,
  adminSpaceDetailWebRoute,
  adminUserDeleteWebRoute,
  adminUserDeletionWebRoute,
  adminUserDetailWebRoute,
  type AdminAuditEvent,
  type AdminOperations,
  type AdminSpaceDetail,
  type AdminPlatformOverview,
  type AdminUserDeletionPreview,
  type AdminUserDeletionResult,
  type AdminUserDetail,
} from "@xmatrix/protocol";

import { useAuth } from "@/lib/auth-context";
import { xmatrixApiRequest, XMatrixApiError } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { parseAppLocation, pushBrowserPath, replaceBrowserPath } from "./workspace-shell-navigation";
import { ADMIN_OVERVIEW_SERIES_DAYS } from "./platform-admin-analytics";

const PARAM_EVENT = "xmatrix:admin-param";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(PARAM_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(PARAM_EVENT, onChange);
  };
}

/**
 * One search parameter of the admin address, so a filtered table or an open
 * user can be shared and Back undoes it. `push` makes the change a step Back
 * returns from; typing into a search replaces instead.
 */
export function useAdminParam(name: string): [string, (value: string, options?: { push?: boolean }) => void] {
  const read = useCallback(
    () => parseAppLocation(window.location.href).searchParams.get(name) ?? "",
    [name],
  );
  const value = useSyncExternalStore(subscribe, read, () => "");
  const set = useCallback((next: string, options: { push?: boolean } = {}) => {
    if (next === read()) return;
    const url = parseAppLocation(window.location.href);
    if (next) url.searchParams.set(name, next);
    else url.searchParams.delete(name);
    const path = `${url.pathname}${url.search}${url.hash}`;
    if (options.push) pushBrowserPath(path);
    else replaceBrowserPath(path);
    window.dispatchEvent(new Event(PARAM_EVENT));
  }, [name, read]);
  return [value, set];
}

/**
 * Go to another admin section and record, such as a member's user detail
 * from a Space, as one step Back returns from. An empty value removes it.
 */
export function openAdminLocation(params: Record<string, string>) {
  const url = parseAppLocation(window.location.href);
  for (const [name, value] of Object.entries(params)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  pushBrowserPath(`${url.pathname}${url.search}${url.hash}`);
  window.dispatchEvent(new Event(PARAM_EVENT));
  // The section list follows its own address event.
  window.dispatchEvent(new Event("xmatrix:url-query"));
}

export function openAdminUser(userId: string) {
  openAdminLocation({ section: "users", user: userId, space: "" });
}

export function openAdminSpace(spaceId: string) {
  openAdminLocation({ section: "spaces", space: spaceId, user: "" });
}

export function isForbidden(error: unknown): boolean {
  return error instanceof XMatrixApiError && error.status === 403;
}

/**
 * The overview every list shares: Overview, Users and Spaces read the same
 * year of daily activity, so moving between them or changing the range never
 * waits on the Hub again.
 */
export function usePlatformOverview(token: string | undefined) {
  const { user } = useAuth();
  return useQuery<AdminPlatformOverview | null>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "platform-overview",
      [ADMIN_OVERVIEW_SERIES_DAYS]),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        activityDays: String(ADMIN_OVERVIEW_SERIES_DAYS), spaceLimit: "200", userLimit: "10000",
      });
      return xmatrixApiRequest<{ overview?: AdminPlatformOverview }>({
        url: `${ADMIN_OVERVIEW_WEB_ROUTE}?${params}`, token, signal,
      }).then((payload) => payload.overview ?? null);
    },
    enabled: Boolean(token && user?.id),
    staleTime: 60_000,
  });
}

export function useAdminUserDetail(token: string | undefined, userId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "platform-user", [userId]),
    queryFn: ({ signal }) => xmatrixApiRequest<{ detail?: AdminUserDetail }>({
      url: adminUserDetailWebRoute(userId), token, signal,
    }).then((payload) => payload.detail ?? null),
    enabled: Boolean(token && user?.id && userId),
    staleTime: 60_000,
  });
}

export function useAdminUserDeletionPreview(token: string | undefined, userId: string, enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "platform-user-deletion", [userId]),
    queryFn: ({ signal }) => xmatrixApiRequest<{ preview?: AdminUserDeletionPreview }>({
      url: adminUserDeletionWebRoute(userId), token, signal,
    }).then((payload) => payload.preview ?? null),
    enabled: Boolean(enabled && token && user?.id && userId),
    staleTime: 0,
  });
}

export function deleteAdminUser(
  token: string | undefined,
  userId: string,
  body: { email: string; confirmation: string; acknowledge: boolean },
): Promise<AdminUserDeletionResult> {
  return xmatrixApiRequest<{ result: AdminUserDeletionResult }>({
    url: adminUserDeleteWebRoute(userId),
    method: "POST",
    token,
    body,
  }).then((payload) => payload.result);
}

export function useAdminAudit(token: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "platform-audit", []),
    queryFn: ({ signal }) => xmatrixApiRequest<{ events?: AdminAuditEvent[] }>({
      url: `${ADMIN_AUDIT_WEB_ROUTE}?limit=500`, token, signal,
    }).then((payload) => payload.events ?? []),
    enabled: Boolean(token && user?.id),
  });
}

export function useAdminSpaceDetail(token: string | undefined, spaceId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "platform-space", [spaceId]),
    queryFn: ({ signal }) => xmatrixApiRequest<{ detail?: AdminSpaceDetail }>({
      url: adminSpaceDetailWebRoute(spaceId), token, signal,
    }).then((payload) => payload.detail ?? null),
    enabled: Boolean(token && user?.id && spaceId),
    staleTime: 60_000,
  });
}

export function useAdminOperations(token: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "platform-operations", []),
    queryFn: ({ signal }) => xmatrixApiRequest<{ operations?: AdminOperations }>({
      url: ADMIN_OPERATIONS_WEB_ROUTE, token, signal,
    }).then((payload) => payload.operations ?? null),
    enabled: Boolean(token && user?.id),
    staleTime: 60_000,
  });
}
