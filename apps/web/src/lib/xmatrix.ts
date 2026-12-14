import { DEFAULT_HUB_URL, normalizeHubUrl } from "@xmatrix/protocol";

/**
 * Next API routes reach the same Hub as the browser without traversing its
 * external accelerator. Both origins are compiled from one deployment profile.
 * Never use the CLI's XMATRIX_HUB_URL, which can persist as a stale Worker secret.
 */
export function getXMatrixHubUrl(
  environment?: {
    NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL?: string;
    NEXT_PUBLIC_XMATRIX_HUB_URL?: string;
  },
): string {
  return normalizeHubUrl(
    environment?.NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL ||
    environment?.NEXT_PUBLIC_XMATRIX_HUB_URL ||
    process.env.NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL ||
    process.env.NEXT_PUBLIC_XMATRIX_HUB_URL ||
    DEFAULT_HUB_URL
  );
}
