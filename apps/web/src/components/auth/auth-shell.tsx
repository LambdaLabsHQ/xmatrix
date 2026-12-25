import Image from "@/web/image";
import Link from "@/web/link";
import type { ComponentProps, ReactNode } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { WoodPanel } from "@/components/ui/material-surfaces";
import { useLoginCopy } from "@/lib/login-locale";
import { cn } from "@/lib/utils";

export const AUTH_STACK_CLASS = "auth-stack flex flex-col gap-[0.6rem]";
export const AUTH_FIELD_CLASS = "auth-field flex flex-col gap-[0.4rem]";
export const AUTH_LABEL_CLASS = "auth-label px-5 text-[13px] font-semibold text-[var(--site-ink)]";
export const AUTH_INPUT_CLASS = "auth-input h-12! rounded-full! px-5! text-[16px]!";
export const AUTH_CODE_INPUT_CLASS =
  "auth-code-input h-14! text-center! font-mono! text-[1.5rem]! font-semibold! tracking-[0.45em]! [text-indent:0.45em] placeholder:text-[oklch(0.49_0.03_62/0.28)]";
export const AUTH_CHECK_CLASS =
  "auth-check mt-2 flex items-start gap-2 text-[var(--site-ink)] [&_input]:mt-[0.2rem] [&_input]:accent-[var(--site-wood-deep)]";
export const AUTH_HINT_CLASS = "auth-hint text-[13px] leading-[1.5] text-[var(--site-ink-muted)]";
export const AUTH_TEXT_BUTTON_CLASS =
  "auth-text-button cursor-pointer border-0 bg-none p-0 text-[14px] font-semibold text-[var(--site-ink)] underline decoration-[oklch(0.43_0.065_58/35%)] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-wood-deep)] disabled:cursor-default disabled:font-medium disabled:text-[var(--site-ink-muted)] disabled:no-underline";
export const AUTH_BUTTON_CLASS =
  "auth-button inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[15px] font-[650] transition-[transform,background-color,border-color,opacity] duration-120 ease-in-out has-[>.auth-last-used]:before:content-[''] has-[>.auth-last-used]:before:flex-1 active:enabled:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-wood-deep)] disabled:cursor-default disabled:opacity-55 [&>img]:shrink-0 [&>svg]:shrink-0";
export const AUTH_PROVIDER_CLASS =
  "auth-provider relative size-14! flex-none p-0! before:content-none! [&>img]:size-[22px] [&>svg]:size-[22px] [&>.auth-last-used]:absolute [&>.auth-last-used]:top-[calc(100%+0.3rem)] [&>.auth-last-used]:left-1/2 [&>.auth-last-used]:-translate-x-1/2 [&>.auth-last-used]:text-[11px]";
export const AUTH_INLINE_CODE_CLASS = "auth-inline-code font-mono font-[650] text-[var(--site-ink)]";
export const AUTH_COMMAND_CLASS =
  "auth-command mt-2 block rounded-lg bg-white px-3 py-2 font-mono text-[13px] font-[650] text-[var(--site-ink)]";

/* The one frame every sign-in screen (login code, password, reset, device
   approval) is drawn in: the homepage's wood-and-glass art beside a sheet of
   paper, so arriving from "Start Free" still looks like the same product. */
export function AuthShell({ children, legal = true }: { children: ReactNode; legal?: boolean }) {
  const copy = useLoginCopy();
  return (
    <main className="site-page auth-page grid grid-rows-[auto_1fr] bg-[var(--site-paper)]! lg:grid-cols-[minmax(0,1.15fr)_minmax(30rem,1fr)] lg:grid-rows-1">
      <aside className="auth-art relative h-[calc(var(--android-safe-area-top,env(safe-area-inset-top,0px))+17rem)] overflow-hidden bg-[#f0ecec] lg:sticky lg:top-4 lg:my-4 lg:ml-4 lg:h-[calc(100dvh-2rem)] lg:rounded-[var(--site-surface-radius,1.25rem)]" aria-hidden="true">
        <Image
          src="/brand/xmatrix-hero-wood-liquid-glass-ai-logos-compact.png"
          alt=""
          fill
          sizes="(min-width: 1024px) 50vw, 100vw"
          priority
          className="object-cover object-[right_center] lg:object-[88%_50%]"
        />
      </aside>
      <div className="auth-column mx-auto flex w-full max-w-[26rem] flex-col gap-5 px-6 pt-6 pb-[calc(var(--android-safe-area-bottom,env(safe-area-inset-bottom,0px))+0.5rem)] lg:gap-8 lg:px-8 lg:py-10">
        <BrandMark
          href="/"
          className="auth-brand hidden lg:inline-flex"
          iconSrc="/brand/xmatrix-icon-transparent-128.png"
          iconClassName="size-8"
          wordmarkClassName="site-display text-lg"
        />
        <div className="auth-body flex flex-1 flex-col lg:justify-center [&>.auth-hint]:mt-4 [&_.auth-error+.auth-stack]:mt-5 [&_.auth-heading+.auth-error]:mt-5 [&_.auth-heading+.auth-stack]:mt-5 [&_.auth-request+.auth-error]:mt-5 [&_.auth-request+.auth-stack]:mt-5 [&_.auth-stack_.auth-stack]:mt-0">{children}</div>
        {legal ? (
          <p className="auth-legal text-center text-[11.5px] leading-[1.6] text-[var(--site-ink-muted)] [&_a]:font-semibold [&_a]:text-[var(--site-ink)] [&_a]:underline [&_a]:decoration-[oklch(0.43_0.065_58/35%)] [&_a]:underline-offset-4">
            {copy.legalPrefix}<Link href="/terms">{copy.termsLabel}</Link>{copy.legalMid}<Link href="/privacy">{copy.privacyLabel}</Link>{copy.legalSuffix}
          </p>
        ) : null}
      </div>
    </main>
  );
}

export function AuthHeading({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="auth-heading text-center [&_strong]:font-semibold [&_strong]:text-[var(--site-ink)]">
      <h1 className="site-display text-[1.75rem] leading-[1.1] font-[650] text-[var(--site-ink)] lg:text-[2rem]">{title}</h1>
      {children ? <p className="mt-[0.4rem] text-[14.5px] leading-[1.55] text-[var(--site-ink-muted)]">{children}</p> : null}
    </header>
  );
}

/** The screen's one main action: the homepage "Start Free" wood plank. */
export function AuthPrimaryButton({ className, type = "button", ...props }: Omit<ComponentProps<"button">, "ref">) {
  return <WoodPanel as="button" type={type} className={cn("site-wood-pill", AUTH_BUTTON_CLASS, className)} {...props} />;
}

export function AuthSecondaryButton({ className, type = "button", ...props }: ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={cn(
        AUTH_BUTTON_CLASS,
        "auth-button-secondary border border-[oklch(0.46_0.05_60/18%)] bg-white text-[var(--site-ink)] shadow-[0_1px_2px_oklch(0.2_0.03_55/0.06)] [@media(hover:hover)]:hover:enabled:border-[oklch(0.46_0.05_60/30%)] [@media(hover:hover)]:hover:enabled:bg-[oklch(0.995_0.004_86)]",
        className,
      )}
      {...props}
    />
  );
}

export function AuthDivider({ children = "or" }: { children?: ReactNode }) {
  return (
    <div
      className="auth-divider my-2 flex items-center gap-3 text-[13px] text-[var(--site-ink-muted)] before:h-px before:flex-1 before:bg-[var(--site-wood-line)] before:content-[''] after:h-px after:flex-1 after:bg-[var(--site-wood-line)] after:content-['']"
      role="separator"
    >
      {children}
    </div>
  );
}

/** Who asked for this sign-in, shown before the person approves a handoff. */
export function AuthRequest({ icon, title, code, children }: {
  icon: ReactNode;
  title: ReactNode;
  code?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="auth-request mt-6 rounded-2xl bg-[var(--site-paper-soft)] px-[1.125rem] py-4 [&_strong]:font-semibold [&_strong]:text-[var(--site-ink)]">
      <div className="auth-request-title flex items-center gap-2 text-[14px] font-[650] text-[var(--site-ink)] [&>[data-slot='animated-icon']]:shrink-0 [&>[data-slot='animated-icon']]:text-[var(--site-wood-deep)] [&>svg]:shrink-0 [&>svg]:text-[var(--site-wood-deep)]">{icon}<span>{title}</span></div>
      {code ? <p className="auth-request-code mt-3 font-mono text-[1.75rem] font-[650] tracking-[0.08em] text-[var(--site-ink)]" data-testid="device-approval-code">{code}</p> : null}
      {children ? <div className="auth-request-body mt-[0.4rem] text-[13px] leading-[1.5] text-[var(--site-ink-muted)]">{children}</div> : null}
    </div>
  );
}

export function AuthError({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="auth-error text-[14px] leading-[1.45] text-destructive">{children}</p> : null;
}

export function AuthLinks({ children }: { children: ReactNode }) {
  return (
    <div className="auth-links mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 [&_a]:text-[14px] [&_a]:font-semibold [&_a]:text-[var(--site-ink)] [&_a]:underline [&_a]:decoration-[oklch(0.43_0.065_58/35%)] [&_a]:underline-offset-4 [&_a]:focus-visible:outline-2 [&_a]:focus-visible:outline-offset-2 [&_a]:focus-visible:outline-[var(--site-wood-deep)]">
      {children}
    </div>
  );
}
