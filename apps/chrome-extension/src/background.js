// The service worker owns the extension's session: the side panel's app asks
// it for a current access token and the account (the refresh token never
// leaves here), and it queues what the person picks on a page until the panel
// hands it over.

import { initBackgroundRuntime } from "./background-runtime.js";

initBackgroundRuntime({
  chrome: globalThis.chrome,
  fetch: (...args) => globalThis.fetch(...args),
  crypto: globalThis.crypto,
});
