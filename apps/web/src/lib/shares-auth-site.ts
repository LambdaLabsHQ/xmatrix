/** Whether two HTTPS origins are distinct hosts under the same site (e.g. `xmatrix.page` / `auth.xmatrix.page`). */
export function sharesAuthSite(pageOrigin: string, authOrigin: string): boolean {
  if (pageOrigin === authOrigin) return false;
  try {
    const page = new URL(pageOrigin);
    const auth = new URL(authOrigin);
    if (page.protocol !== "https:" || auth.protocol !== "https:") return false;
    const p = page.hostname.toLowerCase().split(".");
    const a = auth.hostname.toLowerCase().split(".");
    let shared = 0;
    while (shared < p.length && shared < a.length && p[p.length - 1 - shared] === a[a.length - 1 - shared]) {
      shared += 1;
    }
    return shared >= 2;
  } catch {
    return false;
  }
}
