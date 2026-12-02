"use client";

import { ArrowUpRight } from "lucide-react";
import type { ConnectorResultLink } from "@/lib/connector-result";

/** Where the App shows the same thing, as the result's own action rather than a URL run on after its text. */
export function ConnectorResultLinkAction({ link }: { link: ConnectorResultLink }) {
  return (
    <a className="app-connector-receipt-link mt-2 inline-flex items-center gap-[3px] text-[12.5px] font-semibold text-primary no-underline hover:underline hover:underline-offset-2" href={link.href} target="_blank" rel="noreferrer" title={link.href}>
      Open in {link.host}
      <ArrowUpRight aria-hidden="true" className="size-[13px] flex-none" />
    </a>
  );
}
