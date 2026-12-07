import { initBrowserErrorReporting } from "./lib/browser-error-reporting";
import { carrySignupSourceAcrossOwnLinks } from "./lib/signup-source";

// Read where this visit came from before any client-side navigation moves the URL.
carrySignupSourceAcrossOwnLinks();

// The Desktop and iOS apps load this same Web app, so this also reports their
// page errors once the signed-in user opts in. Unauthenticated marketing and
// legal pages never load Sentry, and builds without a DSN report nothing.
initBrowserErrorReporting();
