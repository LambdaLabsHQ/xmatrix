import { readScopedStorage, removeScopedStorage, tryWriteScopedStorage } from "./user-space-local-state";

// Explicitly shared by the signed-out forms in this browser profile. This
// opt-in list is for prefilling only and has no account or Space authority.
export const SAVED_LOGIN_EMAILS_KEY = "xmatrix.savedLoginEmails.v1";
const LIMIT = 3;

function validAddress(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+$/u.test(value);
}

export function readLoginEmails(): string[] {
  try {
    const raw = readScopedStorage(SAVED_LOGIN_EMAILS_KEY);
    if (!raw || raw.length > 4096) return [];
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    return [...new Set(values.filter(validAddress).map(value => value.toLowerCase()))].slice(0, LIMIT);
  } catch {
    return [];
  }
}

function writeLoginEmails(emails: string[]) {
  return emails.length
    ? tryWriteScopedStorage(SAVED_LOGIN_EMAILS_KEY, JSON.stringify(emails))
    : removeScopedStorage(SAVED_LOGIN_EMAILS_KEY);
}

export function forgetLoginEmail(email: string) {
  return writeLoginEmails(readLoginEmails().filter(value => value !== email));
}

export function recordLoginEmail(verified: string, requested: string, remember: boolean) {
  const email = verified.trim().toLowerCase();
  if (!validAddress(email) || email !== requested.trim().toLowerCase()) return;
  const saved = readLoginEmails();
  // Reorder existing choices, but don't recreate one forgotten in another tab.
  if (!remember && !saved.includes(email)) return;
  writeLoginEmails([email, ...saved.filter(value => value !== email)].slice(0, LIMIT));
}
