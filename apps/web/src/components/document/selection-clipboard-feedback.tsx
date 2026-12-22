"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { CLIPBOARD_FEEDBACK_EVENT, type ClipboardFeedback } from "./selection-clipboard";

const labels = {
  en: { copied: "Copied", cut: "Cut", failed: "Clipboard unavailable", unsupported: "Select text only", incomplete: "Couldn’t copy the entire document" },
  zh: { copied: "已复制", cut: "已剪切", failed: "剪贴板不可用", unsupported: "请只选择文字", incomplete: "无法复制完整文档" },
};

// One non-interactive confirmation survives the editor being removed by a cut.
export function SelectionClipboardFeedback() {
  const locale = useReaderLocale();
  const [feedback, setFeedback] = useState<ClipboardFeedback | null>(null);
  useEffect(() => {
    let timer: number | undefined;
    const show = (event: Event) => {
      const detail = (event as CustomEvent<ClipboardFeedback>).detail;
      setFeedback(detail);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setFeedback(null), 1400);
    };
    window.addEventListener(CLIPBOARD_FEEDBACK_EVENT, show);
    return () => {
      window.removeEventListener(CLIPBOARD_FEEDBACK_EVENT, show);
      window.clearTimeout(timer);
    };
  }, []);
  if (!feedback) return null;
  const { result, x, y } = feedback;
  const success = result === "copied" || result === "cut";
  return createPortal(
    <div
      className="xmatrix-app pointer-events-none fixed z-[var(--z-toast)] -translate-x-1/2 bg-transparent! p-0! motion-safe:animate-in motion-safe:fade-in"
      style={{
        left: `clamp(6rem, ${x}px, 100vw - 6rem)`,
        top: `clamp(8px, ${y + 54 < window.innerHeight ? y + 12 : y - 56}px, 100vh - 44px)`,
      }}
    >
      <PaperPopover
        role="status"
        className="flex select-none items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 text-xs font-medium"
      >
        {success && <Check aria-hidden className="size-3.5 text-primary" />}
        {labels[locale][result]}
      </PaperPopover>
    </div>,
    document.body,
  );
}
