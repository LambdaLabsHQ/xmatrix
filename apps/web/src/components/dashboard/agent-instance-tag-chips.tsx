"use client";

/* The live instance's tags, with editable ones prefilling the visible channel
 * command (`@agent:1 /model ` or `@agent:1 /effort `) into the composer draft
 * so the reader picks from existing completion and sends explicitly with Enter
 * — never a hidden mini-form.
 *
 * Queued next-turn switches (`pendingModel` / `pendingEffort`) read straight
 * from the instance presentation and show `current → next` on the tag until
 * the turn boundary clears them.
 */

import { useMemo } from "react";
import type { SerializedAgentInstance } from "@xmatrix/protocol";

import {
  agentInstancePendingTagValue,
  agentInstanceTagEdits,
  agentInstanceTagPrefillCommand,
} from "./agent-instance-tag-edits";
import { StatusChipBadge, type StatusChip } from "./workspace-shell-recovered";

export function AgentInstanceTagChips({
  instance,
  chips,
  mention,
  onPrefillCommand,
  onAfterPrefill,
}: {
  instance: SerializedAgentInstance;
  chips: StatusChip[];
  /** `@agent:<n>`, the address the prefilled command targets. */
  mention?: string;
  onPrefillCommand?: (commandPrefix: string) => void;
  onAfterPrefill?: () => void;
}) {
  const editable = Boolean(mention && onPrefillCommand);
  const edits = useMemo(
    () => (editable ? agentInstanceTagEdits(instance) : []),
    [editable, instance],
  );

  return (
    <>
      {chips.map((chip) => {
        const edit = edits.find((candidate) => candidate.chipId === chip.id);
        const prefill = mention && edit ? agentInstanceTagPrefillCommand(mention, edit) : undefined;
        const pending = agentInstancePendingTagValue(instance, chip.id);
        return (
          <StatusChipBadge
            key={chip.id}
            chip={chip}
            pending={pending?.label}
            {...(prefill && onPrefillCommand
              ? {
                  onToggleEditor: () => {
                    onPrefillCommand(prefill);
                    onAfterPrefill?.();
                  },
                }
              : {})}
          />
        );
      })}
    </>
  );
}
