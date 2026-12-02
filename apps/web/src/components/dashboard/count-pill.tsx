import { cn } from "@/lib/utils";
import { COUNT_CHIP_MATERIAL_CLASS } from "./workspace-shell-constants";

export function formatUnreadCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

/**
 * The one count chip in the app. It has no material of its own — it wears
 * COUNT_CHIP_MATERIAL_CLASS. Only its size and numerals are its own, and those
 * live in one CSS rule keyed on `app-count-pill`.
 */
export function CountPill({
  count,
  title,
  className,
}: {
  count: number;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "app-count-pill box-border inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full border-0 px-[0.3125rem] text-inherit",
        COUNT_CHIP_MATERIAL_CLASS,
        className,
      )}
    >
      <span className="app-count-pill-value block text-[11px] font-[620] leading-none tabular-nums tracking-[0]! [text-rendering:geometricPrecision] [text-shadow:none]!">{formatUnreadCount(count)}</span>
    </span>
  );
}
