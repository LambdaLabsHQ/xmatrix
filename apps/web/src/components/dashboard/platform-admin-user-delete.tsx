"use client";

/**
 * Operator account-deletion panel inside Platform Admin user detail.
 *
 * Previews live cross-shard blockers and solo Space impacts before asking for
 * explicit email + `DELETE` confirmation. Reuses the Hub's single account
 * deletion authority so test accounts can re-run onboarding with the same email.
 */

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AdminUserDeletionBlocker, AdminUserDeletionResult } from "@xmatrix/protocol";

import { Button } from "@/components/ui/button";
import { ErrorSlip } from "@/components/ui/error-notice";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { deleteAdminUser, useAdminUserDeletionPreview } from "./platform-admin-data";
import { ToolDetailSection } from "./tool-split";

function blockerDescription(blocker: AdminUserDeletionBlocker): string {
  switch (blocker.kind) {
    case "self":
      return "You cannot delete your own account from Platform admin.";
    case "platform_admin":
      return "Platform admin accounts cannot be deleted here.";
    case "pinned_space":
      return `Owns deployment-pinned Space ${blocker.name ?? blocker.spaceId ?? ""}.`.trim();
    case "shared_owned_space":
      return `Owns shared Space ${blocker.name ?? blocker.spaceId ?? ""} (${blocker.members ?? 2} members). Close or transfer it first.`;
    case "paid_subscription":
      return `Owns Space ${blocker.name ?? blocker.spaceId ?? ""} with an active paid subscription.`;
    case "pending_checkout":
      return `Owns Space ${blocker.name ?? blocker.spaceId ?? ""} with a pending billing checkout.`;
    case "active_execution":
      return "Account has active Runs or pending Machine commands.";
    case "capacity":
      return "Account has too many sessions, Spaces, or credentials to delete in one admin action.";
    case "already_deleted":
      return "This account has already been deleted.";
    case "in_progress":
      return "Account deletion is already in progress.";
  }
}

export function AdminUserDeleteSection({
  token,
  userId,
  email,
  onDeleted,
}: {
  token?: string;
  userId: string;
  email?: string;
  onDeleted: (summary: { email?: string; result: AdminUserDeletionResult }) => void;
}) {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [typedEmail, setTypedEmail] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [acknowledge, setAcknowledge] = useState(false);

  const previewQuery = useAdminUserDeletionPreview(token, userId, open);
  const preview = previewQuery.data;
  const targetEmail = preview?.email ?? email ?? "";

  const mutation = useMutation({
    mutationFn: () => deleteAdminUser(token, userId, {
      email: typedEmail,
      confirmation,
      acknowledge,
    }),
    onSuccess: (result) => {
      const actor = { userId: currentUser?.id ?? "anonymous" };
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(actor, "platform-overview", []) });
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(actor, "platform-audit", []) });
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(actor, "platform-user", [userId]) });
      onDeleted({ email: targetEmail || undefined, result });
    },
  });

  const confirmed = Boolean(
    preview?.eligible &&
    targetEmail &&
    acknowledge &&
    confirmation === "DELETE" &&
    typedEmail.trim().toLowerCase() === targetEmail.toLowerCase(),
  );

  const closePanel = () => {
    setOpen(false);
    setTypedEmail("");
    setConfirmation("");
    setAcknowledge(false);
    mutation.reset();
  };

  const errorMessage = previewQuery.isError
    ? userErrorMessage(previewQuery.error, "Couldn't check deletion requirements")
    : mutation.isError
      ? userErrorMessage(mutation.error, "Couldn't delete the account")
      : null;

  return (
    <ToolDetailSection title="Admin actions">
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Permanently delete this account, close its solo owned Spaces, and free the email for a fresh sign-up.
          </p>
          <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
            Delete account…
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            This permanently deletes the account&apos;s login, sessions, OAuth/passkey credentials, enrolled Machines, and private settings, and records a <span className="font-mono">user.delete</span> audit entry.
          </p>

          {previewQuery.isPending ? (
            <p className="text-xs text-muted-foreground">Checking deletion requirements…</p>
          ) : preview ? (
            preview.eligible ? (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (confirmed && !mutation.isPending) mutation.mutate();
                }}
              >
                {preview.soloOwnedSpacesToClose.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <p className="font-medium text-foreground">
                      Solo owned Spaces to close ({preview.soloOwnedSpacesToClose.length}):
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                      {preview.soloOwnedSpacesToClose.map((space) => (
                        <li key={space.spaceId}>{space.name}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {preview.membershipsToRemove.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <p className="font-medium text-foreground">
                      Space memberships to remove ({preview.membershipsToRemove.length}):
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                      {preview.membershipsToRemove.map((space) => (
                        <li key={space.spaceId}>{space.name} (other members&apos; work stays intact)</li>
                      ))}
                    </ul>
                  </div>
                )}

                <label className="block text-xs">
                  <span className="font-medium text-foreground">
                    Account email{targetEmail ? ` (${targetEmail})` : ""}
                  </span>
                  <Input
                    className="mt-1"
                    type="email"
                    autoComplete="off"
                    value={typedEmail}
                    onChange={(event) => setTypedEmail(event.target.value)}
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-foreground">Type DELETE</span>
                  <Input
                    className="mt-1"
                    autoComplete="off"
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                  />
                </label>

                <label className="flex items-start gap-2.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={acknowledge}
                    onChange={(event) => setAcknowledge(event.target.checked)}
                  />
                  <span>
                    I understand this permanently deletes this account and schedules deletion of its solo owned Spaces.
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="destructive" size="sm" type="submit" disabled={!confirmed || mutation.isPending}>
                    {mutation.isPending ? "Deleting account…" : "Permanently delete account"}
                  </Button>
                  <Button variant="secondary" size="sm" type="button" disabled={mutation.isPending} onClick={closePanel}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-medium text-foreground">This account cannot be deleted right now:</p>
                <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                  {preview.blockers.map((blocker, index) => (
                    <li key={`${blocker.kind}:${blocker.spaceId ?? index}`}>{blockerDescription(blocker)}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" type="button" onClick={() => void previewQuery.refetch()}>
                    Check again
                  </Button>
                  <Button variant="secondary" size="sm" type="button" onClick={closePanel}>
                    Close
                  </Button>
                </div>
              </div>
            )
          ) : null}

          {errorMessage ? <ErrorSlip message={errorMessage} /> : null}
        </div>
      )}
    </ToolDetailSection>
  );
}
