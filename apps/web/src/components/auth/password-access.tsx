"use client";

import Link from "@/web/link";
import { useMutation } from "@tanstack/react-query";
import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "@/web/navigation";
import { useAuth } from "@/lib/auth-context";
import { requestAccountPassword, resetAccountPassword } from "@/lib/auth-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { ShieldCheck } from "lucide-react";
import {
  AUTH_CHECK_CLASS,
  AUTH_FIELD_CLASS,
  AUTH_HINT_CLASS,
  AUTH_INPUT_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_STACK_CLASS,
  AuthHeading,
  AuthLinks,
  AuthPrimaryButton,
  AuthRequest,
  AuthShell,
} from "@/components/auth/auth-shell";
import { LoginEmailField, useLoginEmail } from "./login-email";
import { Input } from "@/components/ui/input";

function PasswordForm({ reset }: { reset: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const { signInWithPassword } = useAuth();
  const token = reset ? params.get("token") : null;
  const loginHref = !reset && params.toString() ? `/login?${params}` : "/login";
  const handoff = !reset && Boolean(params.get("device_code") || params.get("cli_callback"));
  const [handoffConfirmed, setHandoffConfirmed] = useState(false);
  const loginEmail = useLoginEmail(!reset);
  const { email, setEmail, remember } = loginEmail;
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [complete, setComplete] = useState(false);
  // One submission at a time: whether it is on its way, what it answered and how it failed are read from it.
  const submission = useMutation({
    mutationFn: async (): Promise<string> => {
      if (token) {
        await resetAccountPassword(token, password);
        setPassword(""); setConfirmation(""); setComplete(true);
        return "Password saved. Sign in with your new password.";
      }
      if (reset) {
        await requestAccountPassword(email.trim());
        return "If this account exists, check its email for a password link.";
      }
      const step = await signInWithPassword(email.trim(), password, remember);
      setPassword("");
      // The existing login screen owns native/device handoff, the authenticator
      // code step, and validates its return path.
      const query = new URLSearchParams(params);
      if (step === "two_factor") query.set("two_factor", "1");
      router.replace(`/login${query.toString() ? `?${query}` : ""}`);
      return "";
    },
  });
  const busy = submission.isPending;
  const message = mismatch ? "Passwords do not match."
    : submission.error ? userErrorMessage(submission.error, "That didn't work") ?? "" : submission.data ?? "";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || (handoff && !handoffConfirmed)) return;
    setMismatch(Boolean(token && password !== confirmation));
    if (token && password !== confirmation) return;
    submission.mutate();
  }

  return <AuthShell>
    <AuthHeading title={token ? "Choose a new password" : reset ? "Set or reset your password" : "Sign in with password"}>
      {token
        ? "Use at least 16 characters."
        : reset
          ? "Enter the email of your account. Your email must be verified before you can sign in with a password."
          : "For accounts that already have a password and a verified email."}
    </AuthHeading>
    {!complete && <form onSubmit={submit} className={AUTH_STACK_CLASS}>
      {handoff && <AuthRequest icon={<ShieldCheck className="size-4" />} title="Signing in connects the device that asked"
        code={params.get("user_code")}>
        <label className={AUTH_CHECK_CLASS}><input type="checkbox" checked={handoffConfirmed}
          onChange={event => setHandoffConfirmed(event.target.checked)} />I checked the request and code on my device.</label>
      </AuthRequest>}
      {!reset && <LoginEmailField field={loginEmail} password disabled={busy}
        onChange={() => { setPassword(""); submission.reset(); }} />}
      {reset && !token && <label className={AUTH_FIELD_CLASS}><span className={AUTH_LABEL_CLASS}>Email address</span>
        <Input className={AUTH_INPUT_CLASS} type="email" autoComplete="username" required autoFocus value={email}
          onChange={e => setEmail(e.target.value)} /></label>}
      {(!reset || token) && <label className={AUTH_FIELD_CLASS}><span className={AUTH_LABEL_CLASS}>{reset ? "New password" : "Password"}</span>
        <Input className={AUTH_INPUT_CLASS} type="password" autoComplete={reset ? "new-password" : "current-password"}
          minLength={reset ? 16 : undefined} maxLength={128} required value={password}
          onChange={e => setPassword(e.target.value)} /></label>}
      {token && <label className={AUTH_FIELD_CLASS}><span className={AUTH_LABEL_CLASS}>Confirm password</span>
        <Input className={AUTH_INPUT_CLASS} type="password" autoComplete="new-password" minLength={16} maxLength={128} required
          value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>}
      <AuthPrimaryButton disabled={busy || (handoff && !handoffConfirmed)} type="submit">{busy ? "Please wait…"
        : token ? "Save password" : reset ? "Send password link" : "Sign in"}</AuthPrimaryButton>
    </form>}
    {message && <p role="status" className={AUTH_HINT_CLASS}>{message}</p>}
    <AuthLinks>
      <Link href={loginHref}>Use a login code or Google</Link>
      {(!reset || complete) && <Link href={complete ? "/login/password" : "/reset-password"}>
        {complete ? "Sign in with password" : "Forgot or never set a password?"}</Link>}
    </AuthLinks>
  </AuthShell>;
}

export function PasswordAccess({ reset = false }: { reset?: boolean }) {
  return <Suspense fallback={null}><PasswordForm reset={reset} /></Suspense>;
}
