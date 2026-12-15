"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  HUMAN_DISPLAY_NAME_MAX_LENGTH,
  HUMAN_HANDLE_MAX_LENGTH,
  WEB_PROXY_ROUTES,
  canonicalHumanHandle,
  suggestHumanHandle,
  type HumanProfileEdit,
} from "@xmatrix/protocol";
import {
  AUTH_FIELD_CLASS,
  AUTH_HINT_CLASS,
  AUTH_INPUT_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_STACK_CLASS,
  AUTH_TEXT_BUTTON_CLASS,
  AuthError,
  AuthHeading,
  AuthLinks,
  AuthPrimaryButton,
  AuthShell,
} from "@/components/auth/auth-shell";
import { humanProfileErrorMessage } from "@/components/dashboard/human-profile-editor";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-context";
import { XMatrixApiError, xmatrixApiRequest } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";

/* Asked once, before the app opens, of an account that still carries a
   placeholder name: agents address people by name and mention them by handle,
   and the first Space is named after them. The name starts as a guess from
   the email address for the person to confirm or correct; the handle follows
   the name until the person types one of their own. Someone who signed in with
   the wrong account signs out here and picks another way in, such as Google. */
export function NameYourselfStep({ token, email, onNamed }: {
  token: string;
  email: string;
  onNamed: () => void;
}) {
  const [name, setName] = useState(() => nameFromEmail(email));
  const [typedHandle, setTypedHandle] = useState<string | null>(null);
  // Saving the name is one request. Once it is through this step is on its way out, so it stays held; a
  // failure gives the form back, and writing on puts the failure away.
  const saved = useMutation({
    mutationFn: (profile: HumanProfileEdit) => xmatrixApiRequest({
      url: WEB_PROXY_ROUTES.me_profile,
      method: "PATCH",
      token,
      rawBody: JSON.stringify(profile),
      headers: { "content-type": "application/json" },
    }),
    onSuccess: () => onNamed(),
  });
  const saving = saved.isPending || saved.isSuccess;
  const error = !saved.error ? ""
    : saved.error instanceof XMatrixApiError && saved.error.code
      ? humanProfileErrorMessage(saved.error.code)
      : userErrorMessage(saved.error, "Couldn't update your profile") ?? "";
  const { logout } = useAuth();
  const handle = typedHandle ?? suggestHumanHandle(name) ?? "";

  function save(event: FormEvent) {
    event.preventDefault();
    saved.mutate({ displayName: name.trim(), handle });
  }

  return (
    <AuthShell legal={false}>
      <AuthHeading title="What should agents call you?">
        Agents address you by this name and mention you by your handle. You are signed in as {email}.
      </AuthHeading>
      <form onSubmit={save} className={AUTH_STACK_CLASS}>
        <label className={AUTH_FIELD_CLASS}>
          <span className={AUTH_LABEL_CLASS}>Your name</span>
          <Input
            autoComplete="name"
            placeholder="Ada Lovelace"
            required
            autoFocus
            onFocus={(event) => event.target.select()}
            maxLength={HUMAN_DISPLAY_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => { setName(event.target.value); saved.reset(); }}
            className={AUTH_INPUT_CLASS}
          />
        </label>
        <label className={AUTH_FIELD_CLASS}>
          <span className={AUTH_LABEL_CLASS}>Handle</span>
          <Input
            autoCapitalize="none"
            spellCheck={false}
            placeholder="ada-lovelace"
            required
            maxLength={HUMAN_HANDLE_MAX_LENGTH}
            value={handle}
            onChange={(event) => { setTypedHandle(canonicalHumanHandle(event.target.value)); saved.reset(); }}
            className={AUTH_INPUT_CLASS}
          />
        </label>
        <p className={AUTH_HINT_CLASS}>{handle ? `Agents mention you as @${handle}.` : "Letters, numbers and hyphens."}</p>
        <AuthError>{error}</AuthError>
        <AuthPrimaryButton type="submit" disabled={saving || !name.trim() || !handle}>
          {saving ? "Saving…" : "Continue"}
        </AuthPrimaryButton>
      </form>
      <AuthLinks>
        <button type="button" className={AUTH_TEXT_BUTTON_CLASS} disabled={saving} onClick={() => void logout()}>
          Use a different account
        </button>
      </AuthLinks>
    </AuthShell>
  );
}

function trimTrailingAsciiDigits(value: string): string {
  let end = value.length;
  while (end > 0) {
    const code = value.charCodeAt(end - 1);
    if (code < 48 || code > 57) break;
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

/** `daniel.wang+xm@…` → "Daniel Wang"; trailing digits dropped, nothing for an all-digit address. */
export function nameFromEmail(email: string): string {
  const local = email.split("@")[0]?.split("+")[0] ?? "";
  return local.split(/[._-]+/u)
    .map(trimTrailingAsciiDigits)
    .filter((word) => /[a-z]/iu.test(word))
    .map((word) => word[0]!.toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
    .slice(0, HUMAN_DISPLAY_NAME_MAX_LENGTH);
}
