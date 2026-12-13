const assert = require("node:assert/strict");
const test = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { HubPreconnect } = require("./hub-preconnect");

test("the app shell opens the credentialed session connection before scripts run", () => {
  process.env.NEXT_PUBLIC_XMATRIX_HUB_URL = "https://hub.example";
  process.env.NEXT_PUBLIC_AUTH_BASE_URL = "https://auth.example/";
  const render = () => renderToStaticMarkup(createElement(HubPreconnect));
  const separate = render();
  assert.match(separate, /href="https:\/\/auth\.example" crossorigin="use-credentials"/iu);
  assert.equal(separate.match(/href="https:\/\/hub\.example"/gu)?.length, 2);
  delete process.env.NEXT_PUBLIC_AUTH_BASE_URL;
  const shared = render();
  assert.doesNotMatch(shared, /auth\.example/u);
  assert.equal(shared.match(/rel="preconnect"/gu)?.length, 2);
});
