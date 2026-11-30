import { EXTENSION_ID } from "@/lib/extension-embed-origins";

/** Public store listings of the xMatrix phone app and Chrome extension. Country-neutral links: each store opens the visitor's own storefront. */
export const APP_STORE_ID = "6766625147";
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;
export const ANDROID_PACKAGE = "sh.xmatrix.app";
export const GOOGLE_PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
export const CHROME_WEB_STORE_URL = `https://chromewebstore.google.com/detail/${EXTENSION_ID}`;
