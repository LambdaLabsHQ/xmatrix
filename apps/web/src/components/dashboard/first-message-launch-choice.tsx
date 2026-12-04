"use client";

import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { errorCodeEquals, launchFailureCopy, type OpaqueErrorCode, type ProblemLocale, type InteractionDecisionWindow, type InteractionLaunchOption } from "@xmatrix/protocol";
import { LaunchAgentMenu } from "./launch-agent-menu";
import { launchChoiceRead, launchChoiceView } from "./first-message-launch-choice-state";
import { HarnessMark, LAUNCH_ACTION_BUTTON_CLASS, ShimmerText } from "./composer-launch-bar";
import { userErrorMessage } from "@/lib/user-facing-error";

/** Why nothing could start, in words; never a bare error code. */
const failureNote = (code: OpaqueErrorCode, locale: ProblemLocale) => errorCodeEquals(code, "message_ask_stopped")
  ? (locale === "zh" ? "Agent 启动前就停下了" : "Stopped before the Agent started")
  : launchFailureCopy(code, locale);

/** First messages whose author just summoned an Agent from the line's menu:
 * the summon they sent says the rest, so the line is gone before it lands. */
const summonedKey = (messageId: string) => ["first-message-summoned", messageId] as const;

/**
 * Post-send launch status line for Hub-driven `launch-choice.v1` windows
 * (for example messages sent from CLI or fallback when pre-send preview was
 * unavailable). Shares the exact same `IntentInk` feathered shimmer look as
 * `ComposerLaunchBar` and `PendingLaunchDecisionLine`, with no spinner ring
 * or post-send countdown.
 */
export function FirstMessageLaunchChoice({ messageId, window, own, followed, options, onChoose, onSummon, onCompose }: {
  messageId: string;
  /** The Hub's decision window (`launch-choice.v1`). */
  window: InteractionDecisionWindow;
  own: boolean;
  /** Something follows the message in the conversation. */
  followed: boolean;
  /** What the reader may start. */
  options: readonly InteractionLaunchOption[];
  onChoose: (harness: string | null) => Promise<void>;
  /** Sends the author's own summon, as the composer would. */
  onSummon?: (body: string) => Promise<void>;
  /** Puts `@<mention>` in the composer for the author to finish. */
  onCompose?: (mention: string) => void;
}) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
  const queryClient = useQueryClient();
  const line = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  const [menu, setMenu] = useState(false);
  const [summoned, setSummoned] = useState(() => Boolean(queryClient.getQueryData<boolean>(summonedKey(messageId))));
  const [error, setError] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenu(false), []);

  const view = launchChoiceView(window, {}, Date.now());
  if (view.kind === "hidden" || summoned) return null;
  // What was decided is said by what follows: the summon, or the conversation going on.
  if (followed && (view.kind === "chosen" || view.kind === "none")) return null;

  const listed = window.options.length ? window.options : options;
  const undecided = view.kind === "open" || view.kind === "reading";
  const recommended = undecided ? view.recommended : undefined;
  const pick = typeof recommended === "string" ? listed.find(option => option.optionId === recommended) : undefined;
  const acting = own && !pending && (view.kind === "open" || view.kind === "none");
  const canAsk = acting && listed.length > 0 && onSummon !== undefined;

  const decline = async () => {
    setPending(true);
    setError(null);
    try { await onChoose(null); }
    catch (failure) { setError(userErrorMessage(failure, "That didn't work")); }
    finally { setPending(false); }
  };
  const choose = async () => {
    if (view.kind === "open") {
      setPending(true);
      setError(null);
      try { await onChoose(null); }
      catch (failure) { setError(userErrorMessage(failure, "That didn't work")); return; }
      finally { setPending(false); }
    }
    setMenu(true);
  };
  const summon = async (option: InteractionLaunchOption) => {
    const key = summonedKey(messageId);
    queryClient.setQueryData(key, true);
    setSummoned(true);
    try { await onSummon?.(`@${option.harness}`); }
    catch (failure) {
      queryClient.removeQueries({ queryKey: key, exact: true });
      setSummoned(false);
      setError(userErrorMessage(failure, "Couldn't start the Agent"));
    }
  };

  const cause = view.kind !== "none" ? undefined
    : view.failureCode ? failureNote(view.failureCode, locale)
    : view.by === "jev" ? (zh ? "判定为普通对话" : "Read as conversation") : undefined;
  const reading = undecided && !launchChoiceRead(window);
  const asking = view.kind === "none" || recommended === null;
  const marked = view.kind === "chosen" ? view.option : pick;
  const working = !menu && (reading || Boolean(marked) || (undecided && !asking));

  const statusText = menu && canAsk
    ? (zh ? "选择要启动的 Agent" : "Choose who starts")
    : marked
      ? (zh ? `${marked.displayName} 正在启动…` : `${marked.displayName} is starting…`)
      : view.kind === "none"
        ? (cause ? (zh ? `未启动 Agent · ${cause}` : `No Agent started · ${cause}`) : (zh ? "未启动 Agent" : "No Agent started"))
        : recommended === null
          ? (zh ? "判定为普通对话，不启动 Agent" : "Read as conversation · No Agent")
          : (zh ? "正在选择 Agent 与参数…" : "Choosing Agent & parameters…");

  return (
    <div
      ref={line}
      data-launch-line
      className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-muted-foreground"
      data-state={view.kind}
      data-live={reading || undefined}
      data-working={working || undefined}
      role={undecided ? "group" : "status"}
      aria-label={undecided ? (zh ? "启动判定" : "Launch selection") : undefined}
    >
      {working ? (
        <span className="inline-flex min-w-0 items-center gap-2 text-foreground">
          <HarnessMark harness={marked?.harness} displayName={marked?.displayName} />
          <ShimmerText text={statusText} active className="font-medium" />
        </span>
      ) : (
        <span>{statusText}</span>
      )}
      {!menu && canAsk && !asking && (
        <button type="button" className={LAUNCH_ACTION_BUTTON_CLASS} aria-haspopup="menu" aria-expanded={menu} onClick={() => void choose()}>
          {pick ? (zh ? "切换" : "Change") : (zh ? "手动选" : "Pick")}
        </button>
      )}
      {!menu && canAsk && asking && (
        <button type="button" className={LAUNCH_ACTION_BUTTON_CLASS} aria-haspopup="menu" aria-expanded={menu} onClick={() => void choose()}>
          {zh ? "选择 Agent" : "Ask an Agent"}
        </button>
      )}
      {!menu && acting && view.kind === "open" && !asking && (
        <button type="button" className={LAUNCH_ACTION_BUTTON_CLASS} onClick={() => void decline()}>
          {zh ? "不启动" : "Don't start"}
        </button>
      )}
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
      {menu && canAsk && line.current && (
        <LaunchAgentMenu
          anchor={line.current}
          label={zh ? "选择要启动的 Agent" : "Choose the Agent that starts"}
          options={listed}
          recommended={window.recommendation}
          onPick={option => void summon(option)}
          onClose={closeMenu}
          onCompose={onCompose ? () => onCompose(typeof window.recommendation === "string"
            ? listed.find(option => option.optionId === window.recommendation)?.harness ?? "auto" : "auto") : undefined}
        />
      )}
    </div>
  );
}
