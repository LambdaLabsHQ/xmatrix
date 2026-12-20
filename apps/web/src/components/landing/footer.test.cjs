const assert = require("node:assert/strict");
const test = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

test("the beta footer opens the localized model leaderboard on the production site", (t) => {
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = {
    ...previous,
    NEXT_PUBLIC_APP_URL: "https://beta.example.org",
    NEXT_PUBLIC_SITE_URL: "https://beta.example.org",
    NEXT_PUBLIC_SHARE_SITE_URL: "https://www.example.org",
  };
  const { Footer } = require("./footer.tsx");
  const paths = { en: "/models/", zh: "/models/zh/", "zh-tw": "/models/zh/", ja: "/models/", ko: "/models/", es: "/models/" };
  for (const [locale, path] of Object.entries(paths)) {
    const markup = renderToStaticMarkup(createElement(Footer, { locale }));
    const links = [...markup.matchAll(/href="([^"]*\/models\/[^"]*)"/gu)].map((match) => match[1]);
    assert.deepEqual(links, [`https://www.example.org${path}`], locale);
  }
});
