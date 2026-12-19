// A device-local suggestion list. Never read it to decide who is signed in.
export const SAVED_LOGIN_EMAILS_KEY = "xmatrix.savedLoginEmails.v1";
const LIMIT = 3;

function validAddress(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+$/u.test(value);
}

export function readLoginEmails(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_LOGIN_EMAILS_KEY);
    if (!raw || raw.length > 4096) return [];
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    return [...new Set(values.filter(validAddress).map(value => value.toLowerCase()))].slice(0, LIMIT);
  } catch {
    return [];
  }
}

function writeLoginEmails(emails: string[]) {
  try {
    if (emails.length) window.localStorage.setItem(SAVED_LOGIN_EMAILS_KEY, JSON.stringify(emails));
    else window.localStorage.removeItem(SAVED_LOGIN_EMAILS_KEY);
    return true;
  } catch {
    // A storage restriction must never interrupt sign-in.
    return false;
  }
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
