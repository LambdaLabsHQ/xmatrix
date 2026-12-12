"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { HUB_ROUTES, WEB_PROXY_ROUTES, onboardingLocale, type OnboardingLocale } from "@xmatrix/protocol";
import { ONBOARDING_COPY, type OnboardingCopy } from "./onboarding-copy";

/* The language of the path a new person walks in their first ten minutes
   (onboarding-copy.ts). The Web has no translation framework; only these
   screens follow the person's language. A display locale they saved for the
   Space wins; otherwise the browser's first language does. */

const languageChangeListeners = new Set<() => void>();
let languageChangeHandler: (() => void) | null = null;

function subscribe(onChange: () => void): () => void {
  if (languageChangeListeners.size === 0 && typeof window !== "undefined") {
    languageChangeHandler = () => {
      for (const listener of languageChangeListeners) listener();
    };
    window.addEventListener("languagechange", languageChangeHandler);
  }
  languageChangeListeners.add(onChange);
  return () => {
    languageChangeListeners.delete(onChange);
    if (languageChangeListeners.size === 0 && languageChangeHandler && typeof window !== "undefined") {
      window.removeEventListener("languagechange", languageChangeHandler);
      languageChangeHandler = null;
    }
  };
}

function browserLanguage(): string {
  return navigator.languages?.[0] ?? navigator.language ?? "";
}

/** The browser's language; English while rendering on the server. */
export function useBrowserOnboardingLocale(): OnboardingLocale {
  return onboardingLocale(useSyncExternalStore(subscribe, browserLanguage, () => ""));
}

export function useOnboardingLocale(spaceId: string | null | undefined, token: string | null | undefined,
  userId: string | undefined): OnboardingLocale {
  const browser = useBrowserOnboardingLocale();
  const saved = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "locale-preference", [spaceId]),
    queryFn: ({ signal }) => xmatrixHubRead<{ displayLocale: string | null }>({
      hubPath: HUB_ROUTES.space_locale_preference(spaceId!),
      webUrl: WEB_PROXY_ROUTES.space_locale_preference(spaceId!),
      token: token!,
      signal,
    }),
    enabled: Boolean(spaceId && token && userId), staleTime: 5 * 60_000, retry: false,
  });
  return saved.data?.displayLocale ? onboardingLocale(saved.data.displayLocale) : browser;
}

export function useOnboardingCopy(spaceId: string | null | undefined, token: string | null | undefined,
  userId: string | undefined): OnboardingCopy {
  return ONBOARDING_COPY[useOnboardingLocale(spaceId, token, userId)];
}

/** The workspace's reader language (useOnboardingLocale), for surfaces deep
 * in a message that do not hold the Space or session: refusal chips, launch
 * hints. Outside a workspace it is the browser's language. */
export const ReaderLocaleContext = createContext<OnboardingLocale | null>(null);

export function useReaderLocale(): OnboardingLocale {
  const browser = useBrowserOnboardingLocale();
  return useContext(ReaderLocaleContext) ?? browser;
}
