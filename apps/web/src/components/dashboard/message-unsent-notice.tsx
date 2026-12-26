import { LogIn } from "lucide-react";

import { errorSlipSignInActionClass, triggerErrorSignIn } from "@/components/ui/error-notice";
import { isSessionEndedMessage } from "@/lib/user-facing-error";

/** What a determinate send failure says when the server gave no reason of its own. */
export const MESSAGE_SEND_FAILED_FALLBACK = "Couldn't save the new block";

export type UnsentMessageAction = "retry" | "discard";

const ACTION_CLASS_NAME =
  "app-message-unsent-action inline-flex h-11 shrink-0 items-center text-[13px] font-bold underline underline-offset-[3px] decoration-[color-mix(in_oklab,currentColor_35%,transparent)] hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 focus-visible:rounded-[3px] md:h-5";

/**
 * A message of the reader's own that is not in the conversation: the send
 * failed, or it passed its deadline and nobody knows. A label beside the time
 * was read as one more tag and the message was typed again (user 2026-10-13:
 * 这个很难看出来是我消息没发出去), so the row says it the way chat apps do: the
 * filled red "!" of WeChat and Telegram, on a line under the greyed text with
 * the two things left to do, as Slack lays it out. A send whose result is
 * unknown wears a brass "?" instead, since it may have been written.
 * Sending again reuses the row's clientMessageId, which the Hub appends at most
 * once, so a send that did commit is not posted twice.
 */
export function MessageUnsentNotice({ status, error, onAction }: {
  status: "unconfirmed" | "failed";
  error?: string;
  onAction: (action: UnsentMessageAction) => void;
}) {
  const failed = status === "failed";
  const reason = failed && error && error !== MESSAGE_SEND_FAILED_FALLBACK ? error : null;
  const needsSignIn = Boolean(failed && isSessionEndedMessage(reason));
  return (
    <div role={failed ? "alert" : "status"} data-message-unsent={status}
      title={failed ? undefined : "The save timed out. This block may already be in the document."}
      className="app-message-unsent [--app-unsent-ink:var(--m-ink-alert,var(--destructive))] data-[message-unsent=unconfirmed]:[--app-unsent-ink:var(--m-ink-attention,var(--accent))] mt-1 flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5">
      <span aria-hidden="true" className="app-message-unsent-badge inline-flex flex-none items-center justify-center size-[18px] rounded-full bg-[var(--app-unsent-ink)] text-white text-[12px] font-extrabold leading-none">{failed ? "!" : "?"}</span>
      <span className="app-message-unsent-ink text-[var(--app-unsent-ink)] min-w-0 font-bold [overflow-wrap:anywhere]">
        {failed ? "Not saved" : "Not confirmed"}{reason ? ` · ${reason}` : null}
      </span>
      {needsSignIn ? (
        <button
          type="button"
          data-error-sign-in=""
          className={errorSlipSignInActionClass()}
          onClick={() => triggerErrorSignIn({ preserveDraft: true })}
        >
          <LogIn className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Sign in again</span>
        </button>
      ) : null}
      <button type="button" className={ACTION_CLASS_NAME} data-unsent-action="retry" onClick={() => onAction("retry")}>
        Retry save
      </button>
      <button type="button" className={ACTION_CLASS_NAME} data-unsent-action="discard" onClick={() => onAction("discard")}>
        Delete
      </button>
    </div>
  );
}
