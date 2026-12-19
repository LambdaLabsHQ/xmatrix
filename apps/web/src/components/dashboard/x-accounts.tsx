"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { WEB_PROXY_ROUTES, type SpaceMember } from "@xmatrix/protocol";
import { ExternalLink, KeyRound, Loader2, PlugZap, Trash2 } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { ErrorNotice } from "@/components/ui/error-notice";
import { Input } from "@/components/ui/input";
import {
  ConnectorAction,
  ConnectorAddRow,
  ConnectorBlock,
  ConnectorEmpty,
  ConnectorField,
  ConnectorFold,
  ConnectorRow,
  ConnectorRows,
} from "./connector-page";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

interface XAccount {
  id: string;
  username: string;
  generation: string;
  ownerUserId: string;
  needsReconnect: boolean;
}

interface XOAuth1FormValues {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}

type XAccountSubmission = Pick<XOAuth1FormValues, "accessToken" | "accessTokenSecret"> &
  (Pick<XOAuth1FormValues, "apiKey" | "apiSecret"> | { expectedAccountId: string; expectedGeneration: string });

const EMPTY_FORM: XOAuth1FormValues = {
  apiKey: "",
  apiSecret: "",
  accessToken: "",
  accessTokenSecret: "",
};

function XAppSetupGuide() {
  return (
    <div className="max-w-[62ch] space-y-2.5 pb-1 text-[13px] leading-[1.5] text-muted-foreground">
      <p>
        Each X account connects with its own X Developer App (OAuth 1.0a keys). Requests sign directly with your App
        and bill your own X Developer balance — never shared with other Spaces.
      </p>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>
          Sign in to the{" "}
          <a
            href="https://console.x.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2"
          >
            X Developer Console <ExternalLink className="size-3" />
          </a>{" "}
          with the X account you want to connect and open (or create) your default App.
        </li>
        <li>
          Open <strong className="text-foreground">User authentication settings</strong> and set App permissions to{" "}
          <strong className="text-foreground">Read and write</strong>, then save.{" "}
          <span className="font-medium text-foreground">
            Important: change permissions to Read and write before generating your Access Token
          </span>{" "}
          — tokens generated earlier stay read-only.
        </li>
        <li>
          Add pay-per-use API credits in <strong className="text-foreground">Billing</strong> (e.g. $5) so X accepts API
          requests.
        </li>
        <li>
          Under <strong className="text-foreground">Keys and tokens</strong>, copy{" "}
          <strong className="text-foreground">API Key</strong>,{" "}
          <strong className="text-foreground">API Key Secret</strong>,{" "}
          <strong className="text-foreground">Access Token</strong>, and{" "}
          <strong className="text-foreground">Access Token Secret</strong>, then paste all four below. No Callback URL
          is needed, and OAuth 1.0a keys do not expire.
        </li>
      </ol>
    </div>
  );
}

export function XAccounts({
  spaceId,
  token,
  userId,
  members,
  lead = false,
  needsAttention = false,
  connectionError = null,
  onChanged,
}: {
  spaceId: string;
  token: string;
  userId: string;
  members: SpaceMember[];
  lead?: boolean;
  needsAttention?: boolean;
  connectionError?: string | null;
  onChanged: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const key = xmatrixQueryKeys.domain({ userId }, "x-accounts", [spaceId]);
  const [formOpen, setFormOpen] = useState(false);
  const [updatingAccount, setUpdatingAccount] = useState<XAccount | null>(null);
  const [form, setForm] = useState<XOAuth1FormValues>(EMPTY_FORM);

  const accounts = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => xmatrixApiRequest<{ accounts: XAccount[] }>({
      url: WEB_PROXY_ROUTES.space_app_connection_x_accounts(spaceId), token, signal,
    }).then((payload) => payload.accounts),
  });

  const connect = useMutation({
    mutationKey: [...key, "connect"],
    mutationFn: (payload: XAccountSubmission) =>
      xmatrixApiRequest<{ accounts: XAccount[] }>({
        url: WEB_PROXY_ROUTES.space_app_connection_x_accounts(spaceId),
        method: "POST",
        token,
        body: payload,
      }),
    onSuccess: async (payload) => {
      queryClient.setQueryData(key, payload.accounts);
      setForm(EMPTY_FORM);
      setFormOpen(false);
      setUpdatingAccount(null);
      await onChanged();
    },
  });

  const remove = useMutation({
    mutationKey: [...key, "remove"],
    mutationFn: (account: XAccount) => xmatrixApiRequest<{ accounts: XAccount[] }>({
      url: WEB_PROXY_ROUTES.space_app_connection_x_account(spaceId, account.id),
      method: "DELETE",
      token,
      body: { generation: account.generation },
    }),
    onSuccess: async (payload) => {
      queryClient.setQueryData(key, payload.accounts);
      await onChanged();
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
  });

  const ownerLabel = (ownerUserId: string) => {
    if (ownerUserId === userId) return "You";
    const member = members.find((candidate) => candidate.userId === ownerUserId);
    return member?.name || member?.email || "Former Space member";
  };

  const list = accounts.data ?? [];
  const showForm = formOpen || updatingAccount !== null || (lead && !accounts.isPending && list.length === 0);
  const busy = connect.isPending || remove.isPending;
  const apiKey = form.apiKey.trim();
  const apiSecret = form.apiSecret.trim();
  const keepAppKeys = updatingAccount !== null && !apiKey && !apiSecret;
  const canSubmit = Boolean(
    (keepAppKeys || (apiKey && apiSecret)) && form.accessToken.trim() && form.accessTokenSecret.trim(),
  );

  function openAdd() {
    connect.reset();
    setUpdatingAccount(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function openUpdate(account: XAccount) {
    connect.reset();
    setUpdatingAccount(account);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function closeForm() {
    connect.reset();
    setUpdatingAccount(null);
    setForm(EMPTY_FORM);
    setFormOpen(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || busy) return;
    const tokens = { accessToken: form.accessToken.trim(), accessTokenSecret: form.accessTokenSecret.trim() };
    if (updatingAccount) {
      connect.mutate({
        ...tokens,
        expectedAccountId: updatingAccount.id,
        expectedGeneration: updatingAccount.generation,
        ...(keepAppKeys ? {} : { apiKey, apiSecret }),
      });
    } else {
      connect.mutate({ ...tokens, apiKey, apiSecret });
    }
  }

  const title = lead
    ? needsAttention
      ? "X needs attention"
      : "Connect X with your Developer App"
    : "X accounts";
  const note = lead
    ? needsAttention && connectionError
      ? connectionError
      : "Paste the four OAuth 1.0a keys from your own X Developer App. xMatrix verifies your handle with X before connecting."
    : "Each account uses its own X Developer App keys and is used only by the member who connected it and their Agents. Publishing asks for approval by default.";

  const activeError = connect.error ?? remove.error ?? accounts.error;

  return (
    <ConnectorBlock lead={lead} tone={needsAttention ? "alert" : "plain"} title={title} note={note} testId="x-accounts">
      {accounts.isPending ? <p className="py-2.5 text-[13px] text-muted-foreground">Loading X accounts…</p> : null}

      {list.length > 0 || !showForm ? (
        <ConnectorRows>
          {list.map((account) => (
            <ConnectorRow
              key={`${account.id}:${account.generation}`}
              title={`@${account.username}`}
              meta={
                <>
                  Connected by {ownerLabel(account.ownerUserId)}
                  {account.needsReconnect ? (
                    <span className="block text-destructive">Update OAuth 1.0a keys to reconnect this account.</span>
                  ) : null}
                </>
              }
              trailing={
                <>
                  {account.ownerUserId === userId ? (
                    <ConnectorAction
                      disabled={busy}
                      aria-label={`Update keys for @${account.username}`}
                      onClick={() => openUpdate(account)}
                    >
                      <KeyRound className="size-3.5" /> Update keys
                    </ConnectorAction>
                  ) : null}
                  <ConnectorAction
                    aria-label={`Remove @${account.username}`}
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remove @${account.username} from this Space? Pending publishing approvals for this connection will stop working.`,
                        )
                      ) {
                        remove.mutate(account);
                      }
                    }}
                  >
                    {remove.isPending && remove.variables.id === account.id ? (
                      <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                    Remove
                  </ConnectorAction>
                </>
              }
            />
          ))}
          {!accounts.isPending && list.length === 0 ? <ConnectorEmpty>No X account is connected.</ConnectorEmpty> : null}
          {!showForm ? <ConnectorAddRow label="Add X account" onClick={openAdd} disabled={busy} /> : null}
        </ConnectorRows>
      ) : null}

      {showForm ? (
        <form onSubmit={handleSubmit} className="mt-3 space-y-4" data-testid="x-account-form">
          {updatingAccount ? (
            <p className="text-[13px] font-medium text-foreground">
              Update @{updatingAccount.username}. Leave both API Key fields blank to keep the saved app keys.
              For X Ads, use an Access Token and Access Token Secret generated after Ads API approval.
            </p>
          ) : null}
          <div className="grid max-w-xl gap-3 sm:grid-cols-2">
            <ConnectorField label="API Key (Consumer Key)">
              <Input
                id="x-api-key"
                type="password"
                autoComplete="off"
                placeholder={updatingAccount ? "Keep saved API Key" : "Paste API Key"}
                value={form.apiKey}
                onChange={(event) => setForm((prev) => ({ ...prev, apiKey: event.target.value }))}
                disabled={busy}
              />
            </ConnectorField>
            <ConnectorField label="API Key Secret">
              <Input
                id="x-api-secret"
                type="password"
                autoComplete="off"
                placeholder={updatingAccount ? "Keep saved API Key Secret" : "Paste API Key Secret"}
                value={form.apiSecret}
                onChange={(event) => setForm((prev) => ({ ...prev, apiSecret: event.target.value }))}
                disabled={busy}
              />
            </ConnectorField>
            <ConnectorField label="Access Token">
              <Input
                id="x-access-token"
                type="password"
                autoComplete="off"
                placeholder="Paste Access Token"
                value={form.accessToken}
                onChange={(event) => setForm((prev) => ({ ...prev, accessToken: event.target.value }))}
                disabled={busy}
              />
            </ConnectorField>
            <ConnectorField label="Access Token Secret">
              <Input
                id="x-access-token-secret"
                type="password"
                autoComplete="off"
                placeholder="Paste Access Token Secret"
                value={form.accessTokenSecret}
                onChange={(event) => setForm((prev) => ({ ...prev, accessTokenSecret: event.target.value }))}
                disabled={busy}
              />
            </ConnectorField>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!canSubmit || busy}
              className={actionClass({ variant: "primary", size: "md" })}
            >
              {connect.isPending ? (
                <AnimatedIcon icon={Loader2} className="size-4 animate-spin" />
              ) : (
                <PlugZap className="size-4" />
              )}
              {keepAppKeys ? "Verify & update token" : updatingAccount ? "Verify & update keys" : "Verify & connect"}
            </button>
            {list.length > 0 || !lead ? (
              <ConnectorAction disabled={busy} onClick={closeForm}>
                Cancel
              </ConnectorAction>
            ) : null}
          </div>
        </form>
      ) : null}

      {activeError ? (
        <ErrorNotice
          error={activeError}
          action={connect.error ? "Couldn't connect the app" : remove.error ? "Couldn't disconnect the app" : "Couldn't load app connections"}
          className="mt-2"
        />
      ) : null}

      <div className="mt-4">
        {lead && list.length === 0 ? (
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-foreground">How to create your X Developer App (3 min)</p>
            <XAppSetupGuide />
          </div>
        ) : (
          <ConnectorFold summary="How to create your X Developer App (4 steps)">
            <XAppSetupGuide />
          </ConnectorFold>
        )}
      </div>
    </ConnectorBlock>
  );
}
