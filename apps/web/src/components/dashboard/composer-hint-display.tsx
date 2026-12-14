"use client";

import { composerHintParts, useComposerHint } from "./composer-hints";

/** Rotating trigger hint isolated in a leaf so its 4s interval never re-renders ComposerEditor or LiveBlockEditor. */
export function RotatingComposerHint({
  active,
  commands,
  channels,
}: {
  readonly active: boolean;
  readonly commands: boolean;
  readonly channels: boolean;
}) {
  const hint = useComposerHint(active, { commands, channels });
  return <ComposerHint hint={hint} />;
}

/** Faint words after the trigger they teach; keyed by text so each change rises in. */
export function ComposerHint({ hint }: { readonly hint: string }) {
  const parts = composerHintParts(hint);
  if (!parts) {
    return (
      <span
        data-testid="composer-hint"
        className="app-composer-hint ml-[0.18em] text-[color-mix(in_oklab,var(--muted-foreground)_55%,transparent)]"
      >
        {hint}
      </span>
    );
  }
  const summon = parts.trigger === "@";
  const words = (glint: boolean) => (
    <>
      <span
        className={`app-composer-hint-trigger relative isolate mr-[0.1em] px-[0.28em] font-semibold text-[color-mix(in_oklab,var(--hint-ink)_75%,var(--muted-foreground))] before:content-[''] before:absolute before:-z-[1] before:inset-0 before:rounded-[0.3em] ${
          summon
            ? "[--hint-ink:oklch(0.62_0.16_285)] before:bg-[color-mix(in_oklab,var(--hint-ink)_11%,transparent)]"
            : "[--hint-ink:var(--primary)] before:bg-[color-mix(in_oklab,var(--hint-ink)_9%,transparent)]"
        }`}
      >
        {glint && summon && (
          <span
            className="app-composer-hint-sweep absolute -z-[1] inset-0 overflow-hidden rounded-[0.3em] motion-reduce:hidden before:content-[''] before:absolute before:inset-y-0 before:left-[-168%] before:w-[240%] before:[background:linear-gradient(100deg,transparent_20%,color-mix(in_oklab,var(--hint-ink)_26%,transparent)_50%,transparent_80%)] before:animate-[composer-hint-summon_2.4s_cubic-bezier(.45,0,.25,1)_300ms_1]"
            aria-hidden="true"
          />
        )}
        {parts.trigger}
      </span>
      {parts.rest}
    </>
  );
  return (
    <span
      key={hint}
      className="app-composer-hint ml-[0.18em] text-[color-mix(in_oklab,var(--muted-foreground)_55%,transparent)] relative inline-block animate-[composer-hint-in_420ms_cubic-bezier(.2,.7,.2,1)_both] motion-reduce:animate-none"
      data-rotating="true"
      data-summon={summon ? "true" : undefined}
    >
      <span
        data-testid="composer-hint"
        className="app-composer-hint-sharp inline-block animate-[composer-hint-sharpen_420ms_cubic-bezier(.2,.7,.2,1)_both] motion-reduce:animate-none"
      >
        {words(true)}
      </span>
      <span
        className="app-composer-hint-blur absolute inset-0 pointer-events-none opacity-0 blur-[3px] animate-[composer-hint-soften_420ms_cubic-bezier(.2,.7,.2,1)_both] motion-reduce:hidden"
        aria-hidden="true"
      >
        {words(false)}
      </span>
    </span>
  );
}
