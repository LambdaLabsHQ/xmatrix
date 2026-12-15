"use client";

import type { ReactNode } from "react";
import { AlertCircle, LogIn, X } from "lucide-react";
import type { ClientDefectAction } from "@xmatrix/protocol";

import { noticeClass, statusInkClass } from "@/components/ui/status-tone";
import { requestEmbedSignIn } from "@/lib/extension-embed";
import { describeError, isSessionEndedMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";

/**
 * Flat warm-paper action button inside an ErrorSlip or ErrorNotice.
 * Stays borderless, shadowless, and free of glass pills per the Design Spec.
 */
export function errorSlipActionClass(
  variant: "primary" | "quiet" = "primary",
  className?: string,
): string {
  return cn(
    "inline-flex items-center gap-1 rounded-md border-0! px-2.5 py-1 text-[12px] leading-none font-semibold [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none! disabled:pointer-events-none disabled:opacity-45",
    variant === "primary"
      ? "bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_13%,transparent)]! text-[var(--m-ink-alert,var(--destructive))]! hover:bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_20%,transparent)]!"
      : "bg-transparent! px-1.5 text-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_82%,transparent)]! hover:bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_10%,transparent)]! hover:text-[var(--m-ink-alert,var(--destructive))]!",
    className,
  );
}

/**
 * Primary Wood-accent pill for sign-in recovery inside an ErrorSlip or ErrorNotice.
 * Flat, borderless, shadowless, and unmistakable as the next step after 401.
 */
export function errorSlipSignInActionClass(className?: string): string {
  return cn(
    "inline-flex items-center gap-1.5 rounded-full border-0! bg-primary! px-3 py-1.5 text-[12px] leading-none font-semibold text-primary-foreground! [box-shadow:none]! backdrop-blur-none! transition-colors hover:bg-primary/90! before:content-none! after:content-none! disabled:pointer-events-none disabled:opacity-45",
    className,
  );
}

/** Builds a `/login` destination that returns to the current page after sign-in. */
export function buildErrorSignInHref(): string {
  if (typeof window === "undefined") return "/login";
  const path = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/login")) return "/login";
  return `/login?next=${encodeURIComponent(path)}`;
}

/**
 * Starts sign-in recovery from an error surface: inside the Chrome extension
 * side panel it wakes the panel's in-place sign-in bar so the editor and draft
 * stay mounted; in a browser tab with `preserveDraft`, it opens `/login` in a
 * new tab first so unsent editor text survives.
 */
export function triggerErrorSignIn(options?: { preserveDraft?: boolean }): void {
  if (typeof window === "undefined") return;
  if (requestEmbedSignIn()) return;
  const href = buildErrorSignInHref();
  if (options?.preserveDraft) {
    const opened = window.open(href, "_blank", "noopener,noreferrer");
    if (opened) return;
  }
  window.location.assign(href);
}

/**
 * The single block-level error surface across the app: a flat 10px rounded
 * warm-paper slip with no outer border, drop shadow, or left highlight rail.
 * Never placed inside a fixed 52px horizontal header row; always rendered in
 * document or list flow with optional title, recovery actions, and dismiss.
 */
export function ErrorSlip({
  message,
  title,
  density = "default",
  requiresSignIn = false,
  onSignIn,
  signInLabel = "Sign in again",
  preserveDraftOnSignIn = false,
  onRetry,
  retryLabel = "Try again",
  onDismiss,
  dismissLabel = "Dismiss error",
  actions,
  meta,
  className,
  testId,
}: {
  message: ReactNode;
  title?: ReactNode;
  density?: "default" | "compact";
  requiresSignIn?: boolean;
  onSignIn?: () => void;
  signInLabel?: string;
  preserveDraftOnSignIn?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  dismissLabel?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
  testId?: string;
}) {
  if (message === null || message === undefined || message === "") return null;
  const compact = density === "compact";
  const showSignIn = Boolean(!actions && (requiresSignIn || isSessionEndedMessage(message)));
  const showRetry = Boolean(onRetry && !showSignIn);
  const hasFooter = Boolean(actions || showSignIn || showRetry || meta);
  return (
    <div
      role="alert"
      data-error-slip=""
      data-error-density={density}
      data-testid={testId}
      className={noticeClass(
        "alert",
        cn(
          "flex items-start border-0! [box-shadow:none]! backdrop-blur-none! before:content-none! after:content-none!",
          compact ? "gap-2 px-2.5 py-2 text-[12px] leading-[1.45]" : "gap-2.5 px-3.5 py-2.5 text-[13px] leading-[1.5]",
          className,
        ),
      )}
    >
      <AlertCircle
        className={cn(
          "shrink-0 text-[var(--m-ink-alert,var(--destructive))]",
          compact ? "mt-[2.5px] size-3.5" : "mt-[2.5px] size-4",
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {title ? (
          <p className={cn("font-semibold leading-[1.35] text-[var(--m-ink-alert,var(--destructive))]", compact ? "text-[12.5px]" : "text-[13.5px]")}>
            {title}
          </p>
        ) : null}
        <div className={cn(title ? "mt-0.5 text-foreground/85" : "font-medium")}>
          {message}
        </div>
        {hasFooter ? (
          <div className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-1.5", compact ? "mt-1.5" : "mt-2")}>
            {actions}
            {showSignIn ? (
              <button
                type="button"
                data-error-sign-in=""
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => (onSignIn ? onSignIn() : triggerErrorSignIn({ preserveDraft: preserveDraftOnSignIn }))}
                className={errorSlipSignInActionClass()}
              >
                <LogIn className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{signInLabel}</span>
              </button>
            ) : null}
            {showRetry ? (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={onRetry}
                className={errorSlipActionClass("primary")}
              >
                {retryLabel}
              </button>
            ) : null}
            {meta}
          </div>
        ) : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          aria-label={dismissLabel}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onDismiss}
          className={cn(
            "-mr-1 -mt-0.5 inline-flex shrink-0 items-center justify-center rounded-md border-0! bg-transparent! text-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_75%,transparent)]! [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none! hover:bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_12%,transparent)]! hover:text-[var(--m-ink-alert,var(--destructive))]!",
            compact ? "size-5" : "size-6",
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * The one way a structured failure is shown: `describeError`'s sentence, a
 * "Sign in again" button when the session ended, a "Try again" action when a
 * retry can succeed, and the Hub's code for a person reporting it. A request
 * its caller cancelled renders nothing.
 * Use `variant="banner"` for block-level surfaces (`ErrorSlip`); the default
 * `"inline"` renders alert ink on a bare run of text.
 */
export function ErrorNotice({
  error,
  action,
  variant = "inline",
  density = "default",
  title,
  onSignIn,
  signInLabel,
  preserveDraftOnSignIn = false,
  onRetry,
  onDismiss,
  actions,
  className,
  testId,
}: {
  error: unknown;
  /** What failed, as a sentence: "Couldn't load transfer proposals". */
  action: ClientDefectAction;
  variant?: "inline" | "banner";
  density?: "default" | "compact";
  title?: ReactNode;
  onSignIn?: () => void;
  signInLabel?: string;
  preserveDraftOnSignIn?: boolean;
  onRetry?: () => void;
  onDismiss?: () => void;
  actions?: ReactNode;
  className?: string;
  testId?: string;
}) {
  const failure = describeError(error, action);
  if (!failure) return null;
  const meta = (failure.reference || failure.report) ? (
    <>
      {failure.reference ? <span className="text-[11.5px] text-muted-foreground">Error code: {failure.reference}</span> : null}
      {failure.report ? <span className="select-all text-[11.5px] text-muted-foreground">Report: {failure.report}</span> : null}
    </>
  ) : null;

  if (variant === "banner") {
    return (
      <ErrorSlip
        title={title}
        message={failure.message}
        density={density}
        requiresSignIn={failure.requiresSignIn}
        onSignIn={onSignIn}
        signInLabel={signInLabel}
        preserveDraftOnSignIn={preserveDraftOnSignIn}
        onRetry={onRetry && failure.retryable ? onRetry : undefined}
        onDismiss={onDismiss}
        actions={actions}
        meta={meta}
        className={className}
        testId={testId}
      />
    );
  }

  const showSignIn = Boolean(!actions && failure.requiresSignIn);
  return (
    <div role="alert" data-testid={testId} className={className ?? statusInkClass("alert", "text-sm")}>
      <p>{failure.message}</p>
      {(meta || actions || showSignIn || (onRetry && failure.retryable)) ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-2">
          {actions}
          {showSignIn ? (
            <button
              type="button"
              data-error-sign-in=""
              onClick={() => (onSignIn ? onSignIn() : triggerErrorSignIn({ preserveDraft: preserveDraftOnSignIn }))}
              className={errorSlipSignInActionClass()}
            >
              <LogIn className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{signInLabel ?? "Sign in again"}</span>
            </button>
          ) : null}
          {!showSignIn && onRetry && failure.retryable ? (
            <button type="button" onClick={onRetry} className={errorSlipActionClass("primary")}>
              Try again
            </button>
          ) : null}
          {meta}
        </p>
      ) : null}
    </div>
  );
}
