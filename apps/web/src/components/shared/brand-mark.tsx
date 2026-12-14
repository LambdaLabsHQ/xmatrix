import Image from "@/web/image";
import Link from "@/web/link";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  href?: string;
  showWordmark?: boolean;
  className?: string;
  iconClassName?: string;
  iconSrc?: string;
  wordmarkClassName?: string;
};

export function BrandMark({
  href,
  showWordmark = true,
  className,
  iconClassName,
  iconSrc = "/brand/xmatrix-icon-128.png",
  wordmarkClassName,
}: BrandMarkProps) {
  const content = (
    <>
      <span
        className={cn(
          "relative flex size-9 shrink-0 items-center justify-center overflow-hidden",
          iconClassName
        )}
      >
        <Image
          src={iconSrc}
          alt=""
          width={128}
          height={128}
          className="size-full object-cover"
          priority
        />
      </span>
      {showWordmark && (
        <span
          className={cn(
            "text-lg font-semibold tracking-tight text-foreground",
            wordmarkClassName
          )}
        >
          xMatrix
        </span>
      )}
    </>
  );

  const classes = cn("inline-flex items-center gap-2.5", className);

  if (href) {
    return (
      <Link href={href} className={classes} aria-label="xMatrix home" onClick={event => {
        if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        // A second click on the current homepage should not reload its fonts,
        // islands and scroll position while the browser is restoring history.
        if (event.currentTarget.href === window.location.href) {
          event.preventDefault();
          window.scrollTo({ top: 0, behavior: "instant" });
        }
      }}>
        {content}
      </Link>
    );
  }

  return <div className={classes}>{content}</div>;
}
