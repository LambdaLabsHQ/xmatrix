"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { unifiedSharePath, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { siteAddressOrigin } from "@/lib/app-address";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { userErrorMessage } from "@/lib/user-facing-error";
import { admissionPolicyStanding, type AdmissionPolicyView } from "./admission-policy-standing";
import { settingsCardCopy } from "./settings-card-copy";
import { ToolDetailSection } from "./tool-split";
import { relativeTime } from "./workspace-shell-recovered";

const TEXT = "max-h-72 overflow-auto rounded-md border border-border p-2.5 font-mono text-[12px] whitespace-pre-wrap";

/**
 * Settings › Secrets: the Space's admission policy (docs/design/admission-policy.md).
 * A first policy is adopted on a card an Agent asks with; here a person sees
 * what is in force, adopts the Page's newer text, or withdraws it.
 */
export function AdmissionPolicyRow({ spaceId, token, userId }: { spaceId: string; token: string; userId: string }) {
  const queryClient = useQueryClient();
  const copy = settingsCardCopy(useReaderLocale());
  const key = xmatrixQueryKeys.domain({ userId }, "space-admission-policy", [spaceId]);
  const url = WEB_PROXY_ROUTES.space_admission_policy(spaceId);
  const [confirming, setConfirming] = useState(false);
  const read = useQuery({ queryKey: key, queryFn: ({ signal }) => xmatrixApiRequest<AdmissionPolicyView>({ url, token, signal }) });
  const change = useMutation({
    mutationKey: [...key, "change"],
    mutationFn: (adopt?: { address: string; value: string }) => adopt
      ? xmatrixApiRequest({ method: "PUT", url, token, body: adopt })
      : xmatrixApiRequest({ method: "DELETE", url, token }),
    onSettled: () => { setConfirming(false); return queryClient.invalidateQueries({ queryKey: key }); },
  });
  const view = read.data;
  const policyPageId = view?.policy?.pageId ?? null;
  const missingPublicId = Boolean(policyPageId && !view?.policy?.pagePublicId);
  const policyPageRead = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId }, "space-admission-policy-page-id", [spaceId, policyPageId]),
    enabled: missingPublicId && Boolean(token),
    queryFn: ({ signal }) => pageApi.read(spaceId, policyPageId!, token, undefined, signal).then((r) => r.page.publicId ?? null),
  });
  const resolvedPagePublicId = view?.policy?.pagePublicId ?? policyPageRead.data ?? null;
  // Both words are from the shared list of what a client reports as failed; the list has none for a policy alone.
  const error = change.error ? userErrorMessage(change.error, "Couldn't change these secrets")
    : userErrorMessage(read.error, "Couldn't load secrets");
  const standing = view?.policy ? admissionPolicyStanding(view, copy) : undefined;
  return (
    <ToolDetailSection title={copy.preApprovals}>
      {!view ? (
        <p className="py-4 text-sm text-muted-foreground">{read.isError ? error : "Loading…"}</p>
      ) : !view.policy || !standing ? (
        <p className="max-w-[60ch] py-4 text-sm leading-relaxed text-muted-foreground">
          {copy.noneApproved}
        </p>
      ) : (
        <div className="grid gap-3 py-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold [overflow-wrap:anywhere]">
                {(() => {
                  const label = copy.preApprovalsLabel(view.setting?.label ?? `Secret pre-approvals: ${view.policy.libraryName}`);
                  const shortPath = resolvedPagePublicId
                    ? unifiedSharePath("page", { publicId: resolvedPagePublicId, published: false })
                    : null;
                  if (!shortPath) {
                    const fallbackPath = `/app/${encodeURIComponent(spaceId)}/pages?page=${encodeURIComponent(view.policy.pageId)}`;
                    return (
                      <button
                        type="button"
                        className="text-left underline-offset-2 hover:underline"
                        onClick={() => window.location.assign(fallbackPath)}
                      >
                        {label}
                      </button>
                    );
                  }
                  const href = `${siteAddressOrigin()}${shortPath}`;
                  return (
                    <a
                      className="underline-offset-2 hover:underline"
                      href={href}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
                          return;
                        }
                        event.preventDefault();
                        window.location.assign(shortPath);
                      }}
                    >
                      {label}
                    </a>
                  );
                })()}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{standing.word} · {relativeTime(view.policy.adoptedAt)}</p>
            </div>
            {view.canAdopt && <div className="flex shrink-0 items-center gap-1">
              {confirming ? (
                <>
                  <button type="button" disabled={change.isPending} className={actionClass({ variant: "danger", size: "sm" })}
                    onClick={() => change.mutate(undefined)}>{copy.confirm}</button>
                  <button type="button" disabled={change.isPending} className={actionClass({ variant: "quiet", size: "sm" })}
                    onClick={() => setConfirming(false)}>{copy.cancel}</button>
                </>
              ) : (
                <button type="button" disabled={change.isPending} className={actionClass({ variant: "danger", size: "sm" })}
                  onClick={() => setConfirming(true)}>{copy.turnOff}</button>
              )}
            </div>}
          </div>
          {view.policy.sourceText ? <pre className={TEXT} data-admission-adopted="">{view.policy.sourceText}</pre> : null}
          {standing.note ? <p className="max-w-[60ch] text-sm text-muted-foreground whitespace-pre-wrap">{standing.note}</p> : null}
          {standing.adoptable && view.setting ? (
            <>
              <pre className={TEXT} data-admission-page-text="">{standing.adoptable}</pre>
              <p className="max-w-[60ch] text-[12px] text-muted-foreground">{copy.preApprovalsDescription}</p>
              <div>
                <button type="button" disabled={change.isPending} className={actionClass({ variant: "primary", size: "sm" })}
                  onClick={() => change.mutate({ address: view.setting!.address, value: standing.adoptable! })}>{copy.approveEdited}</button>
              </div>
            </>
          ) : null}
          {change.isError && error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
        </div>
      )}
    </ToolDetailSection>
  );
}
