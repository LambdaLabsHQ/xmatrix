"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ADMIN_BILLING_GRANTS_WEB_ROUTE, WEB_PROXY_ROUTES, type ProCodeDelivery, type ProCodeReceipt } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { ErrorSlip } from "@/components/ui/error-notice";
import { Input } from "@/components/ui/input";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { spaceBillingKey, type SpaceBilling } from "./space-billing";

const secondary = actionClass({ variant: "secondary", size: "md" });

// Keep codes out of URLs and the Query mutation cache. Remount on a Space change.
export function RedeemProCode({ userId, space, disabled }: {
  userId: string; space: { id: string; name: string }; disabled: boolean;
}) {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">Redeem a Pro code</summary>
      <form className="mt-3 space-y-3" onSubmit={async event => {
        event.preventDefault();
        if (disabled || pending) return;
        const input = event.currentTarget.elements.namedItem("code") as HTMLInputElement;
        const code = input.value.trim();
        if (!code) return;
        setError("");
        setPending(true);
        try {
          const { billing } = await xmatrixApiRequest<{ billing: SpaceBilling }>({
            url: WEB_PROXY_ROUTES.space_billing_redeem(space.id), method: "POST", body: { code },
          });
          input.value = "";
          const key = spaceBillingKey(userId, space.id);
          await client.cancelQueries({ queryKey: key });
          client.setQueryData(key, billing);
          if (billing.plan !== "pro") setError("This code has already been used.");
        } catch (cause) {
          setError(userErrorMessage(cause, "Couldn't redeem the Pro code") ?? "");
        } finally { setPending(false); }
      }}>
        <p>Start 30 days of Pro for <strong className="break-all">{space.name}</strong>. Up to 10 seats. No charge or renewal.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Input name="code" aria-label="Pro code" autoComplete="off" spellCheck={false} required
            className="min-w-36 flex-1 font-mono" placeholder="Code from xMatrix" maxLength={80} disabled={pending} />
          <button type="submit" className={secondary} disabled={disabled || pending}>
            {pending ? "Redeeming…" : "Redeem for this Space"}
          </button>
        </div>
        {error && <ErrorSlip message={error} />}
      </form>
    </details>
  );
}

export function AdminProCode({ token, userId, email }: { token?: string; userId: string; email?: string }) {
  const [open, setOpen] = useState(false);
  return open
    ? <IssueProCode token={token} userId={userId} email={email} close={() => setOpen(false)} />
    : <button type="button" className={secondary} onClick={() => setOpen(true)}>Issue a Pro code</button>;
}

function IssueProCode({ token, userId, email, close }: {
  token?: string; userId: string; email?: string; close: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [receipt, setReceipt] = useState<ProCodeReceipt | null>(null);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [resend, setResend] = useState(false);
  const issue = async (delivery: ProCodeDelivery) => {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      setReceipt(await xmatrixApiRequest<ProCodeReceipt>({
        url: ADMIN_BILLING_GRANTS_WEB_ROUTE, method: "POST", token,
        body: { userId, delivery, reference: reference.trim(), reason: reason.trim(), resend },
      }));
    } catch (cause) {
      setError(userErrorMessage(cause, "Couldn't issue the Pro code") ?? "");
    } finally { setPending(false); }
  };
  const disabled = pending || !reference.trim() || !reason.trim();
  return (
    <div className="space-y-3 text-sm">
      <p>One 30-day Pro code for <strong className="break-all">{email || userId}</strong>. Only this account can redeem it.</p>
      {receipt ? (
        <div role="status">
          {receipt.code ? (
            <><p>Copy this code now and share it privately. It won’t be shown again.</p>
              <code className="select-all break-all font-mono">{receipt.code}</code></>
          ) : receipt.grant.status !== "issued" ? "This reward has already been claimed."
            : receipt.replayed ? "A code was already issued. No new email was sent."
              : "The email service accepted the code for delivery."}
        </div>
      ) : (
        <>
          <Input aria-label="Reward reference" placeholder="Unique reference, e.g. issue URL" maxLength={500}
            disabled={pending} value={reference} onChange={event => setReference(event.target.value)} />
          <Input aria-label="Reward reason" placeholder="Reason, without personal details" maxLength={1000}
            disabled={pending} value={reason} onChange={event => setReason(event.target.value)} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={resend} disabled={pending} onChange={event => setResend(event.target.checked)} />
            Replace a missing code and invalidate the previous one
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={secondary} type="button" disabled={disabled} onClick={() => void issue("manual")}>Show code once</button>
            <button className={secondary} type="button" disabled={disabled || !email} onClick={() => void issue("email")}>Email code</button>
          </div>
          {error && <ErrorSlip message={error} />}
        </>
      )}
      <button className={secondary} type="button" disabled={pending} onClick={close}>Close</button>
    </div>
  );
}
