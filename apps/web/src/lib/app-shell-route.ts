/**
 * Every address here uses the anonymous startup frame. The app reads the
 * selected Space and view from location, including the retired automation
 * view. Legacy redirects live in src/web/routes.ts.
 */
const SHELL_SEGMENTS = new Set([
  "activity", "admin", "agents", "apps", "automation", "channels", "import", "local", "machines",
  "more", "pages", "profile", "projects", "search", "security", "settings", "status", "team",
]);

export function isAppShellPath(pathname: string): boolean {
  const [empty, app, space, segment, channel, ...rest] = pathname.split("/");
  if (empty !== "" || app !== "app" || rest.length > 0) return false;
  if (space === undefined) return true;
  if (!space) return false;
  if (segment === undefined) return true;
  if (channel === undefined) return SHELL_SEGMENTS.has(segment);
  return segment === "channels" && channel !== "";
}
