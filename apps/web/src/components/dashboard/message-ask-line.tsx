"use client";

import { useCallback, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { InteractionLaunchOption } from "@xmatrix/protocol";
import { useOnboardingCopy } from "@/lib/onboarding-locale";
import { userErrorMessage } from "@/lib/user-facing-error";
import { LaunchAgentMenu } from "./launch-agent-menu";
import { BringAgentsIn } from "./bring-agents-in";

/** Positive server evidence, followed by an explicit author choice. Mounting
 * this line or connecting a computer never sends work. It is the launch
 * line's sentence and menu: one line of text, and the Agents behind one word. */
export function MessageAskLine({ options, catalogReady, hasRegistrations, spaceId, token, userId, onAsk }: {
  options: readonly InteractionLaunchOption[]; catalogReady: boolean; hasRegistrations: boolean;
  spaceId: string; token: string | null; userId: string; onAsk: (harness: string) => Promise<void>;
}) {
  const copy = useOnboardingCopy(spaceId, token, userId);
  // Asking is one request. Once it is through the line is on its way out, so it stays held; only a failure
  // gives the choice back.
  const ask = useMutation({ mutationFn: (harness: string) => onAsk(harness) });
  const pending = ask.isPending || ask.isSuccess;
  const error = ask.error ? userErrorMessage(ask.error, "Couldn't start the Agent") : null;
  const [menu, setMenu] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenu(false), []);
  return <div ref={line} className="launch-line mt-1.5 flex min-h-6 max-w-full flex-wrap items-center gap-x-3 text-[13px] font-[450] leading-6 text-muted-foreground [animation:launch-line-enter_320ms_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none pointer-coarse:min-h-8 pointer-coarse:gap-x-2" data-launch-line data-state="ask" role="group" aria-label={copy.askAgent}>
    <span className="launch-line-status min-w-0">{copy.nobodyAsked}</span>
    {options.length > 0 && (
      <button type="button" className="launch-line-action -mx-1.5 h-6 rounded-[6px] border-0 bg-transparent px-1.5 font-[560] text-[color-mix(in_oklab,var(--foreground)_62%,transparent)] transition-colors duration-120 hover:bg-[color-mix(in_oklab,var(--foreground)_7%,transparent)] hover:text-foreground aria-[expanded=true]:bg-[color-mix(in_oklab,var(--foreground)_7%,transparent)] aria-[expanded=true]:text-foreground disabled:cursor-default disabled:opacity-50 pointer-coarse:-mx-2 pointer-coarse:h-8 pointer-coarse:px-2" aria-haspopup="menu" aria-expanded={menu}
        disabled={pending} onClick={() => setMenu(true)}>{copy.askAgent}</button>
    )}
    {catalogReady && !options.length && (hasRegistrations
      ? <span className="launch-line-note">{copy.noAvailableAgent}</span>
      : <BringAgentsIn spaceId={spaceId} token={token} userId={userId} surface="conversation" />)}
    {error && <span role="alert" className="launch-line-error basis-full text-[var(--m-ink-alert,var(--destructive))]">{error}</span>}
    {menu && line.current && (
      <LaunchAgentMenu anchor={line.current} label={copy.askAgent} options={options}
        onPick={option => ask.mutate(option.harness)} onClose={closeMenu} />
    )}
  </div>;
}
