import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  css_cascade_priority,
  mobile_dock_ios_css_beats_web_rule,
} from "../../../../../packages/core-mbt/generated/core.js";
import { cssRules } from "../../../../../scripts/check-css-duplicate-rules.mjs";

/**
 * Tier 3 Real-Stylesheet & Single-Boundary Formal Verification Gate for Mobile Tab Dock Exclusivity.
 *
 * Parses every production stylesheet under `apps/web/src/app/`, computes exact
 * W3C Selectors Level 4 specificity & CSS Cascade Level 5 layer/importance for
 * every rule touching `.app-mobile-tab-dock`, and verifies via Z3-proved
 * `packages/core-mbt/mbt/mobile_dock_exclusivity.mbt` that
 * `html[data-desktop-platform="ios"]` strictly suppresses `.app-mobile-tab-dock`
 * before JS hydration at every viewport.
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");

function splitSelectorList(selectorText) {
  const out = [];
  let paren = 0;
  let bracket = 0;
  let start = 0;
  for (let i = 0; i < selectorText.length; i += 1) {
    const ch = selectorText[i];
    if (ch === "(") paren += 1;
    else if (ch === ")") paren = Math.max(0, paren - 1);
    else if (ch === "[") bracket += 1;
    else if (ch === "]") bracket = Math.max(0, bracket - 1);
    else if (ch === "," && paren === 0 && bracket === 0) {
      const part = selectorText.slice(start, i).trim();
      if (part) out.push(part);
      start = i + 1;
    }
  }
  const tail = selectorText.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function selectorSpecificity(rawSelector) {
  let s = rawSelector.trim();
  let a = 0;
  let b = 0;
  let c = 0;
  s = s.replace(/:where\([^()]*\)/gu, "");
  let changed = true;
  while (changed) {
    changed = false;
    s = s.replace(/:(?:is|not|has)\(([^()]*)\)/gu, (_m, inner) => {
      changed = true;
      const maxSpec = Math.max(0, ...splitSelectorList(inner).map((branch) => selectorSpecificity(branch)));
      a += Math.floor(maxSpec / 1000);
      b += Math.floor((maxSpec % 1000) / 100);
      c += maxSpec % 100;
      return " ";
    });
  }
  s = s.replace(/\[[^\]]*\]/gu, () => { b += 1; return " "; });
  s = s.replace(/::[a-zA-Z0-9_-]+/gu, () => { c += 1; return " "; });
  s = s.replace(/#[a-zA-Z0-9_-]+/gu, () => { a += 1; return " "; });
  s = s.replace(/\.[a-zA-Z0-9_-]+/gu, () => { b += 1; return " "; });
  s = s.replace(/:[a-zA-Z0-9_-]+(?:\([^()]*\))?/gu, () => { b += 1; return " "; });
  for (const token of s.split(/[\s>+~]+/u)) {
    if (/^[a-zA-Z][a-zA-Z0-9_-]*$/u.test(token)) c += 1;
  }
  return a * 1000 + b * 100 + c;
}

function cssLayerRank(context) {
  if (context.includes("@layer base")) return 1;
  if (context.includes("@layer components")) return 2;
  if (context.includes("@layer utilities")) return 3;
  return 4;
}

function declarationValue(body, prop) {
  let found = null;
  for (const decl of body.split(";")) {
    const idx = decl.indexOf(":");
    if (idx === -1) continue;
    const key = decl.slice(0, idx).trim().toLowerCase();
    if (key !== prop) continue;
    const rawVal = decl.slice(idx + 1).trim();
    const important = /!important\s*$/iu.test(rawVal);
    const value = rawVal.replace(/!important\s*$/iu, "").trim().toLowerCase();
    found = { value, important };
  }
  return found;
}

test("real stylesheets CSS Cascade Level 5 proof: iOS pre-paint hide rule strictly beats every .app-mobile-tab-dock rule", () => {
  const cssFiles = [
    "apps/web/src/app/globals.css",
    "apps/web/src/app/liquid-glass.css",
    "apps/web/src/app/themes/materials.css",
    "apps/web/src/app/themes/site.css",
  ];

  const iosHideRules = [];
  const competingDisplayOrVisibilityRules = [];
  let globalOrder = 0;

  for (const rel of cssFiles) {
    const css = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const rule of cssRules(css)) {
      globalOrder += 1;
      if (!rule.selector.includes(".app-mobile-tab-dock")) continue;
      const layer = cssLayerRank(rule.context);
      const displayDecl = declarationValue(rule.body, "display");
      const visibilityDecl = declarationValue(rule.body, "visibility");

      for (const sel of splitSelectorList(rule.selector)) {
        if (!sel.includes(".app-mobile-tab-dock")) continue;
        const afterDock = sel.slice(sel.lastIndexOf(".app-mobile-tab-dock") + ".app-mobile-tab-dock".length);
        if (/[\s>+~]|::/u.test(afterDock)) continue;

        const spec = selectorSpecificity(sel);
        const entry = { rel, line: rule.line, context: rule.context, sel, layer, spec, order: globalOrder, displayDecl, visibilityDecl };

        if (
          sel.includes('html[data-desktop-platform="ios"]')
          && displayDecl?.value === "none"
          && displayDecl.important
          && visibilityDecl?.value === "hidden"
          && visibilityDecl.important
        ) {
          iosHideRules.push(entry);
        } else if (displayDecl || visibilityDecl) {
          competingDisplayOrVisibilityRules.push(entry);
        }
      }
    }
  }

  assert.ok(iosHideRules.length >= 2, "must have both high-specificity shell rule and broad fallback iOS hide rule");
  const strongestIosRule = iosHideRules.reduce((best, cur) => (cur.spec > best.spec ? cur : best));
  assert.equal(strongestIosRule.layer, 4, "iOS hide rule must be unlayered");
  assert.equal(strongestIosRule.context, "", "iOS hide rule must apply unconditionally across all viewports (no @media cap)");
  assert.ok(
    iosHideRules.some((r) => r.sel === 'html[data-desktop-platform="ios"] .app-mobile-tab-dock' && r.layer === 4 && r.context === ""),
    "must include unconditional fallback `html[data-desktop-platform=\"ios\"] .app-mobile-tab-dock`",
  );
  assert.ok(competingDisplayOrVisibilityRules.length >= 1, "expected at least one Web .app-mobile-tab-dock display rule to verify against");

  for (const webRule of competingDisplayOrVisibilityRules) {
    const important = Boolean(webRule.displayDecl?.important || webRule.visibilityDecl?.important);
    assert.ok(
      !important || webRule.layer === 4,
      `FORBIDDEN layered !important display/visibility rule on .app-mobile-tab-dock at ${webRule.rel}:${webRule.line} (${webRule.context})`,
    );
    assert.equal(
      mobile_dock_ios_css_beats_web_rule(
        webRule.layer,
        important,
        webRule.spec,
        webRule.order,
        strongestIosRule.spec,
        strongestIosRule.order,
      ),
      true,
      `iOS hide rule (spec=${strongestIosRule.spec}) must strictly beat ${webRule.rel}:${webRule.line} (${webRule.sel}, layer=${webRule.layer}, important=${important}, spec=${webRule.spec})`,
    );
    assert.ok(
      css_cascade_priority(4, true, strongestIosRule.spec, strongestIosRule.order)
        > css_cascade_priority(webRule.layer, important, webRule.spec, webRule.order),
    );
  }
});

test("structural single-boundary check: no production component can bypass mobileDockResolve or pre-paint data-desktop-platform", () => {
  const siteDoc = fs.readFileSync(path.join(repoRoot, "apps/web/src/components/site-document.tsx"), "utf8");
  assert.match(siteDoc, /window\.xmatrixDesktop\.platform/);
  assert.match(siteDoc, /window\.xmatrixDesktop\.client === "ios"/);
  assert.match(siteDoc, /setAttribute\("data-desktop-platform",\s*desktopPlatform\)/);

  const policySrc = fs.readFileSync(path.join(repoRoot, "apps/web/src/components/dashboard/mobile-dock-policy.ts"), "utf8");
  assert.match(policySrc, /from\s+"@xmatrix\/core-mbt"/);
  assert.match(policySrc, /mobileDockResolve\(/);

  const gateSrc = fs.readFileSync(path.join(repoRoot, "apps/web/src/components/app-preparation/app-preparation-gate.tsx"), "utf8");
  assert.match(gateSrc, /resolveMobileDockVisibility\(/);

  const shellSrc = fs.readFileSync(path.join(repoRoot, "apps/web/src/components/dashboard/workspace-shell-view.tsx"), "utf8");
  assert.match(shellSrc, /resolveMobileDockVisibility\(/);
  assert.match(shellSrc, /showMobileTabDock=\{startupMobileDockDecision\.webDockMounted\}/);
  assert.match(shellSrc, /mobileDockDecision\.webDockMounted\s*&&\s*\(\s*<SlidingMobileTabDock/u);
  assert.match(shellSrc, /webDock=\{swipeBackDockDecision\.webTransitionDockMounted\}/);

  const allowedMobileTabDockFiles = new Set([
    "apps/web/src/components/dashboard/workspace-channel-sidebar.tsx",
    "apps/web/src/components/dashboard/mobile-transition-layers.tsx",
    "apps/web/src/components/dashboard/workspace-shell-chrome.tsx",
  ]);
  const found = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".next") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(?:ts|tsx)$/u.test(ent.name)) {
        const text = fs.readFileSync(full, "utf8");
        if (text.includes("<MobileTabDock")) {
          found.push(path.relative(repoRoot, full).replace(/\\/gu, "/"));
        }
      }
    }
  };
  walk(path.join(repoRoot, "apps/web/src"));
  for (const rel of found) {
    assert.ok(
      allowedMobileTabDockFiles.has(rel),
      `Unexpected <MobileTabDock render site outside verified owning boundaries: ${rel}`,
    );
  }
});
