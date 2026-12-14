const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "../../../../..");
const read = (relPath) => fs.readFileSync(path.join(repoRoot, relPath), "utf8");

test("phone Memory list renders directly in the outer vertical scroll viewport without nested overflow-y-auto or mouse drag handlers", () => {
  const source = read("apps/web/src/components/pages/page-tree-panel.tsx");

  const phoneBranch = source.match(/return layout === "phone" \? \(([\s\S]*?)\) : \(/u);
  assert.ok(phoneBranch, "PageTreePanel must keep a dedicated phone layout branch");
  const phoneMarkup = phoneBranch[1];

  assert.match(
    phoneMarkup,
    /app-material-scroll-viewport[^>]*overflow-x-hidden[^>]*overflow-y-auto[^>]*overscroll-x-none[^>]*overscroll-y-contain[^>]*touch-pan-y/u,
    "Phone Memory list viewport must lock scrolling to vertical only",
  );
  assert.match(
    phoneMarkup,
    /app-mobile-page-list[^>]*w-full[^>]*max-w-full[^>]*overflow-x-hidden[^>]*>\{listBody\}<\/div>/u,
    "Phone Memory list must render listBody directly without a nested overflow-y-auto container",
  );
  assert.doesNotMatch(
    phoneMarkup,
    /\{contents\}/u,
    "Phone Memory list must not reuse the desktop nested overflow-y-auto contents wrapper",
  );
  assert.match(
    source,
    /drag=\{layout === "phone" \? undefined : drag\}/u,
    "Phone Memory tree rows must not bind desktop mouse row-drag handlers",
  );
});

test("phone Memory document, overview, and details scrollers lock panning to vertical only", () => {
  const pagesView = read("apps/web/src/components/pages/pages-view.tsx");
  assert.match(
    pagesView,
    /app-mobile-page-article[^>]*overflow-x-hidden[^>]*overflow-y-auto[^>]*overscroll-x-none[^>]*overscroll-y-contain[^>]*touch-pan-y/u,
    "Phone Memory article must disable horizontal scrolling and lock touch panning to vertical",
  );

  const pageOverview = read("apps/web/src/components/pages/page-overview.tsx");
  assert.match(
    pageOverview,
    /ref=\{scrollerRef\}\s+className=\{phone[\s\S]*?overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain touch-pan-y/u,
    "Phone Memory overview scroller must lock touch panning to vertical",
  );

  const detailsDrawer = read("apps/web/src/components/pages/page-details-drawer.tsx");
  assert.match(
    detailsDrawer,
    /app-material-scroll-viewport[^>]*overflow-x-hidden[^>]*overflow-y-auto[^>]*overscroll-x-none[^>]*overscroll-y-contain[^>]*touch-pan-y/u,
    "Memory details drawer scroller must lock touch panning to vertical",
  );
});

test("mobile Memory CSS enforces vertical-only scroll on panes and keeps code/tables self-contained horizontally", () => {
  const globalsCss = read("apps/web/src/app/globals.css");
  assert.match(
    globalsCss,
    /\.xmatrix-app \.app-mobile-page-article\s*\{[^}]*overflow-x:\s*hidden;[^}]*overscroll-behavior-x:\s*none;[^}]*overscroll-behavior-y:\s*contain;[^}]*touch-action:\s*pan-y;/u,
    "globals.css must lock .app-mobile-page-article to vertical panning",
  );
  assert.match(
    globalsCss,
    /\.app-mobile-chat-list,\s*\r?\n\s*\.xmatrix-app\.xmatrix-app-shell \.app-mobile-page-list\s*\{[^}]*width:\s*100%;[^}]*max-width:\s*100%;[^}]*overflow-x:\s*hidden;/u,
    "globals.css must clip .app-mobile-page-list horizontally like .app-mobile-chat-list",
  );
  assert.match(
    globalsCss,
    /\.app-mobile-chat-row,\s*\r?\n\s*\.xmatrix-app\.xmatrix-app-shell \.app-mobile-page-list \.app-page-row\s*\{[^}]*touch-action:\s*pan-y;/u,
    "globals.css must apply touch-action: pan-y to mobile Memory list rows",
  );

  const pageDocCss = read("apps/web/src/app/page-document.css");
  assert.match(
    pageDocCss,
    /@media \(max-width: 767px\)\s*\{\s*\.page-document\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*overflow-wrap:\s*anywhere;/u,
    "page-document.css must constrain and wrap long unbroken tokens on phones",
  );
  assert.match(
    pageDocCss,
    /\.page-document pre\s*\{[^}]*overflow-x:\s*auto;[^}]*overscroll-behavior-x:\s*contain;[^}]*touch-action:\s*pan-x pan-y;/u,
    "page-document.css must keep code blocks horizontally scrollable inside their own box",
  );
  assert.match(
    pageDocCss,
    /\.page-document \.page-table-scroll\s*\{[^}]*overflow-x:\s*auto;[^}]*overscroll-behavior-x:\s*contain;[^}]*touch-action:\s*pan-x pan-y;/u,
    "page-document.css must keep wide tables horizontally scrollable inside their own box",
  );
});
