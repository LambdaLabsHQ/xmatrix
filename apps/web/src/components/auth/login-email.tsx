"use client";

import { Popover } from "@base-ui/react/popover";
import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useLoginCopy } from "@/lib/login-locale";
import { forgetLoginEmail, readLoginEmails, SAVED_LOGIN_EMAILS_KEY } from "@/lib/saved-login-emails";
import { AUTH_CHECK_CLASS, AUTH_FIELD_CLASS, AUTH_HINT_CLASS, AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AuthError } from "./auth-shell";

export function useLoginEmail(enabled = true) {
  const [email, setEmail] = useState(() => enabled ? readLoginEmails()[0] ?? "" : "");
  const [remember, setRemember] = useState(false);

  return { email, setEmail, remember, setRemember };
}

export function LoginEmailField({ field, password, passkeys, disabled, onChange }: {
  field: ReturnType<typeof useLoginEmail>;
  password?: boolean;
  passkeys?: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const copy = useLoginCopy();
  const { email, setEmail, remember, setRemember } = field;
  const [saved, setSaved] = useState(readLoginEmails);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const known = saved.includes(email.trim().toLowerCase());

  useEffect(() => {
    if (disabled) return;
    function refresh(event: StorageEvent) {
      if (event.key !== null && event.key !== SAVED_LOGIN_EMAILS_KEY) return;
      const next = readLoginEmails();
      setSaved(next);
      // Never replace a typed address or silently switch the destination.
      setEmail(current => saved.includes(current) && !next.includes(current) ? "" : current);
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [disabled, saved, setEmail]);

  function change(value: string) {
    if (known || saved.includes(value.trim().toLowerCase())) setRemember(false);
    setEmail(value);
    setOpen(false);
    setError("");
    onChange();
  }

  function select(value: string) {
    change(value);
    setRemember(false);
    input.current?.focus();
  }

  function forget(value: string) {
    if (!forgetLoginEmail(value)) {
      setError("Couldn't remove this email. Check your browser storage settings.");
      setOpen(false);
      return;
    }
    setError("");
    setSaved(readLoginEmails());
    if (value === email.trim().toLowerCase()) select("");
    else setOpen(false);
  }

  return <div className={AUTH_FIELD_CLASS}>
    <label htmlFor="login-email" className={password ? AUTH_LABEL_CLASS : "sr-only"}>{copy.emailLabel}</label>
    <div className="relative">
      <Input ref={input} id="login-email" type="email" name="email" autoComplete={passkeys ? "username webauthn" : "username"}
        placeholder={copy.emailPlaceholder} required autoFocus disabled={disabled} value={email}
        onChange={event => change(event.target.value)}
        className={saved.length ? `${AUTH_INPUT_CLASS} pr-12!` : AUTH_INPUT_CLASS} />
      {saved.length > 0 && <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger aria-label="Saved emails" disabled={disabled}
          className="absolute top-0 right-0 grid size-12 cursor-pointer place-items-center rounded-full text-[var(--site-ink)]">
          <ChevronDown className={open ? "size-4 rotate-180" : "size-4"} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner anchor={input} sideOffset={6} className="z-50 w-[var(--anchor-width)]">
            <Popover.Popup render={<PaperPopover />} finalFocus={input}
              className="max-h-[var(--available-height)] overflow-auto p-1 text-sm text-[var(--site-ink)]">
              <Popover.Title className={`${AUTH_HINT_CLASS} px-4 pt-2`}>Saved on this device</Popover.Title>
              {saved.map(value => <div key={value} className="flex items-center">
                <button type="button" title={value} onClick={() => select(value)}
                  className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-md px-4 py-2 text-left [overflow-wrap:anywhere] hover:bg-black/5">
                  {value}
                </button>
                <button type="button" aria-label={`Forget ${value}`} title="Forget on this device"
                  className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-black/5"
                  onClick={() => forget(value)}><X className="size-4" /></button>
              </div>)}
              <button type="button" className="h-11 w-full cursor-pointer rounded-md px-4 text-left font-semibold hover:bg-black/5"
                onClick={() => select("")}>Use another email</button>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>}
    </div>
    <AuthError>{error}</AuthError>
    {!known && <label className={`${AUTH_CHECK_CLASS} mx-5 mt-1! cursor-pointer text-[13px]`}>
      <input type="checkbox" checked={remember} disabled={disabled}
        onChange={event => setRemember(event.target.checked)} />
      {copy.rememberEmail}
    </label>}
    {!known && remember && <p className={`${AUTH_HINT_CLASS} mx-5`}>{copy.rememberEmailHint}</p>}
  </div>;
}
