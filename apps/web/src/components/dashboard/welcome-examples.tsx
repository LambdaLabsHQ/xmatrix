"use client";

import { useState } from "react";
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
    <div className="mt-4 text-sm leading-5" data-testid="welcome-examples">
      <details>
        <summary className="cursor-pointer py-1 font-medium">{guide.title}</summary>
        <p className="mt-2 text-muted-foreground">{guide.instructions}</p>
        {guide.examples.map(({ title, prompt }) => {
          const text = `${handle} ${prompt}`;
          return (
            <div key={title} className="app-paper-tile mt-3 px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="font-medium">{title}</strong>
                <button type="button" className="px-1 py-1 underline underline-offset-2"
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
      </details>
      <p className="mt-2 text-muted-foreground">{guide.done}</p>
    </div>
  );
}
