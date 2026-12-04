import { cn } from "@/lib/utils";
import { tagClass } from "@/components/dashboard/status-tag";

/* One status vocabulary for the whole app.

   The app is monochrome plus a single brass accent, and `globals.css` enforces
   that with a sweep that rewrites every `amber-*` / `emerald-*` / `sky-*` /
   `orange-*` utility to grey. So a state written as a Tailwind colour renders
   as no state: for a long time "Review required" and "cli" sat side by side on
   the Agents page as two identical grey pills, because the only thing telling
   them apart was a `text-amber-700` the sweep had already flattened.

   A state is therefore told in ink on the shared chip material, and these are
   the only four tones there are:

     attention  brass — a person has to do something
     settled    plain ink — nothing to do; this is the resting state
     secondary  stepped back — true, but not what you are here for
     alert      this cannot proceed

   There is no "ok"/"success" tone on purpose. "Fine" is the resting state and
   is said by not being marked at all. */
export type StatusTone = "settled" | "attention" | "secondary" | "alert";

const CHIP_TONE_CLASS: Record<StatusTone, string> = {
  settled: "",
  attention: "app-status-chip-attention text-[var(--m-ink-attention,var(--accent))]",
  secondary: "app-status-chip-secondary text-[var(--m-ink-secondary,var(--muted-foreground))]",
  alert: "app-status-chip-alert text-[var(--m-ink-alert,var(--destructive))]",
};

const NOTICE_TONE_CLASS: Record<StatusTone, string> = {
  settled: "app-notice-settled bg-[var(--m-notice-bg,oklch(0_0_0/0.045))] text-foreground",
  attention: "app-notice-attention bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_30%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-foreground",
  secondary: "app-notice-settled bg-[var(--m-notice-bg,oklch(0_0_0/0.045))] text-muted-foreground",
  alert: "app-notice-alert bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_9%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-[var(--m-ink-alert,var(--destructive))]",
};

/** A chip-scale status label: the shared tag (shape and material) plus one of the four inks. */
export function statusChipClass(tone: StatusTone = "settled", className?: string): string {
  return tagClass("app-status-chip text-inherit", CHIP_TONE_CLASS[tone], className);
}

/** Ink on a bare run of text, for a warning that was never a box. */
export function statusInkClass(tone: StatusTone = "settled", className?: string): string {
  return cn(
    tone === "attention" ? "app-ink-attention text-[var(--m-ink-attention,var(--accent))]" : undefined,
    tone === "secondary" ? "app-ink-secondary text-[var(--m-ink-secondary,var(--muted-foreground))]" : undefined,
    tone === "alert" ? "text-destructive" : undefined,
    className
  );
}

/** A block-scale notice: flat tinted paper slip with no border, shadow, or left rail. */
export function noticeClass(tone: StatusTone = "attention", className?: string): string {
  return cn(
    "app-notice rounded-[10px] px-3 py-2 text-sm",
    NOTICE_TONE_CLASS[tone],
    className
  );
}
