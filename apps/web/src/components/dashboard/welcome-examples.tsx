"use client";

import { useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { welcomeAction } from "./welcome-row";
import type { OnboardingCopy } from "@/lib/onboarding-copy";
import { copyTextToClipboard } from "./workspace-shell-formatters";

export function WelcomeExamples({ handle, copy }: { handle: string; copy: OnboardingCopy }) {
  const { guide } = copy;
  const [copied, setCopied] = useState<string | null>(null);
  async function copyPrompt(prompt: string) {
    try {
      await copyTextToClipboard(prompt);
      setCopied(prompt);
    } catch {
      setCopied("");
    }
  }
  return (
    <div data-testid="welcome-examples">
      <details className="group/examples">
        <summary className={`${welcomeAction} list-none [&::-webkit-details-marker]:hidden`}>
          <BookOpen className="size-4" aria-hidden="true" />
          <span className="flex items-center justify-between gap-2">
            {guide.title}
            <ChevronDown className="size-4 text-muted-foreground group-open/examples:rotate-180" aria-hidden="true" />
          </span>
        </summary>
        <div className="pl-8 text-sm leading-5">
          <p className="text-[13px] text-muted-foreground">{guide.instructions}</p>
          {guide.examples.map(({ title, prompt }) => {
            const text = `${handle} ${prompt}`;
            return (
              <div key={title} className="mt-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-medium">{title}</strong>
                  <button type="button" className={actionClass({ variant: "quiet", size: "sm" })}
                    aria-label={`${copy.copy(copied === text)} ${title}`} onClick={() => void copyPrompt(text)}>
                    {copy.copy(copied === text)}
                  </button>
                </div>
                <p className="mt-1 select-text break-words">{text}</p>
              </div>
            );
          })}
          {copied === "" && <p role="alert" className="mt-2">{guide.copyFailed}</p>}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 underline underline-offset-2">
            <a href={guide.wikiHref} target="_blank" rel="noopener noreferrer">{guide.wiki}</a>
            <a href="/import">{guide.import}</a>
          </div>
        </div>
      </details>
      <p className="mt-3 pl-8 text-[13px] leading-5 text-muted-foreground">{guide.done}</p>
    </div>
  );
}
