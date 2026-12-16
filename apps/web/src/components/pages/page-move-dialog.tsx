"use client";

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import {
  CenteredDialogShell, DialogButton, DialogPanelFooter, DialogPanelHeader,
} from "@/components/dashboard/centered-dialog-shell";
import { actionClass } from "@/components/ui/action-tone";
import { ErrorSlip } from "@/components/ui/error-notice";
import { pageChildren, type PageSummary } from "@/lib/pages/page-client";
import { pagePath, pathLabel } from "@/lib/pages/page-path";
import { userErrorMessage } from "@/lib/user-facing-error";
import { useMovePage } from "./use-move-page";

interface Destination {
  parentPageId: string | null;
  label: string;
}

function destinations(pages: readonly PageSummary[], page: PageSummary, admin: boolean) {
  const byId = new Map(pages.map(item => [item.pageId, item]));
  const source = pathLabel(pagePath(byId, page.pageId));
  const choices: Destination[] = [];
  if (admin && page.parentPageId !== null) choices.push({ parentPageId: null, label: "Memory (top level)" });
  const children = pageChildren(pages);
  function visit(parent: string | null) {
    for (const entry of children.get(parent) ?? []) {
      if (entry.pageId === page.pageId) continue; // Includes the whole moving subtree.
      if (entry.canEdit && entry.pageId !== page.parentPageId) {
        choices.push({ parentPageId: entry.pageId, label: pathLabel(pagePath(byId, entry.pageId)) });
      }
      visit(entry.pageId);
    }
  }
  visit(null);
  return { choices, source };
}

export function PageMoveDialog({ spaceId, token, page, pages, admin, onClose, onMoved }: {
  spaceId: string;
  token: string;
  page: PageSummary;
  pages: readonly PageSummary[];
  admin: boolean;
  onClose: () => void;
  onMoved: () => void;
}) {
  const move = useMovePage(spaceId, token);
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string | null | undefined>();
  const { choices, source } = useMemo(() => destinations(pages, page, admin), [pages, page, admin]);
  const words = search.trim().toLowerCase().split(/\s+/u);
  const matches = search.trim() ? choices.filter(({ label }) => {
    const path = label.toLowerCase();
    return words.every(word => path.includes(word));
  }) : choices;
  const target = matches.find(item => item.parentPageId === chosen);
  const busy = move.isPending;
  return (
    <CenteredDialogShell open busy={busy} labelledBy="move-page-title" onCancel={onClose}
      panelClassName="flex max-w-md flex-col overflow-hidden">
      <DialogPanelHeader labelledBy="move-page-title" title="Move page" subtitle={source}
        description="Choose a new parent. Child pages move with this page. Inherited access may change." />
      <div className="px-5 pt-3 pb-2">
        <input type="search" value={search} disabled={busy} placeholder="Search by page or path"
          aria-label="Search by page or path" className="w-full rounded-lg px-3 py-2 text-base sm:text-sm"
          onChange={event => { setSearch(event.target.value); setChosen(undefined); }} />
      </div>
      <div className="min-h-0 max-h-[42dvh] overflow-y-auto overscroll-contain px-3 pb-3 text-sm">
        {matches.map(({ parentPageId, label }) => (
          <button key={parentPageId ?? ""} type="button" aria-pressed={chosen === parentPageId} disabled={busy}
            className={actionClass({ variant: "quiet", size: "lg" }, "min-h-fit w-full text-left whitespace-normal aria-pressed:bg-muted")}
            onClick={() => setChosen(parentPageId)}>
            <span className="min-w-0 flex-1 py-2 [overflow-wrap:anywhere]">{label}</span>
            {chosen === parentPageId && <Check aria-hidden="true" className="size-4 shrink-0" />}
          </button>
        ))}
        {!matches.length && <p className="px-2 py-3 text-muted-foreground">
          {choices.length ? "No matching pages." : "No other editable locations."}
        </p>}
      </div>
      {move.error && <div className="px-5 pb-2">
        <ErrorSlip density="compact" message={userErrorMessage(move.error, "Couldn't move this page")} />
      </div>}
      <DialogPanelFooter>
        <DialogButton disabled={busy} onClick={onClose}>Cancel</DialogButton>
        <DialogButton tone="primary" busy={busy} disabled={busy || !target}
          onClick={() => target && move.mutate({
            pageId: page.pageId, drop: { parentPageId: target.parentPageId, afterPageId: null },
          }, { onSuccess: onMoved })}>Move</DialogButton>
      </DialogPanelFooter>
    </CenteredDialogShell>
  );
}
