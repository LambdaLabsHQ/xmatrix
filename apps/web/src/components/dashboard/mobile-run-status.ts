/**
 * Formats a concise full timestamp with explicit UTC offset for the mobile tap/long-press
 * provenance row (e.g. `Dec 2, 07:18 UTC+8` or `Dec 1, 23:18 UTC`).
 */
export function formatMobileProvenanceTime(isoTimestamp: string, locale = "en-US"): string {
  const date = new Date(isoTimestamp);
  if (!Number.isFinite(date.getTime())) return isoTimestamp;

  const formatted = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);

  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) return `${formatted} UTC`;
  const sign = offsetMinutes > 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  const tz = mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${String(mins).padStart(2, "0")}`;
  return `${formatted} ${tz}`;
}
