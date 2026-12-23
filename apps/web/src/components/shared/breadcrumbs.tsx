import Link from "@/web/link";

export interface BreadcrumbItem {
  label: string;
  href: string;
}

/**
 * Schema.org `BreadcrumbList` node generated from the same trail rendered visibly
 * on the page so HTML navigation and structured data never drift apart.
 */
export function breadcrumbListNode(items: readonly BreadcrumbItem[], origin: URL) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      item: new URL(item.href, origin).href,
    })),
  };
}

/** Standalone JSON-LD script element for pages whose structured data is a `BreadcrumbList`. */
export function BreadcrumbJsonLd({ items, origin }: { items: readonly BreadcrumbItem[]; origin: URL }) {
  const json = JSON.stringify({
    "@context": "https://schema.org",
    ...breadcrumbListNode(items, origin),
  }).replace(/</gu, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/** Lightweight visible breadcrumb trail matching the page's `BreadcrumbList` JSON-LD. */
export function Breadcrumbs({
  items,
  className = "mb-5",
  centered = false,
}: {
  items: readonly BreadcrumbItem[];
  className?: string;
  centered?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol
        className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground${centered ? " justify-center" : ""}`}
      >
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.href}:${item.label}`} className="inline-flex min-w-0 items-center gap-2">
              {index > 0 && (
                <span aria-hidden className="opacity-45">
                  /
                </span>
              )}
              {isLast ? (
                <span aria-current="page" className="truncate font-medium text-foreground">
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="truncate transition-colors hover:text-foreground">
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
