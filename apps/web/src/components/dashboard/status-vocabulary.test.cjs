"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { webSourceTree, strippedOfComments } = require("./source-scan-fixture.cjs");

/* The app's language is monochrome plus one brass accent, and globals.css
   enforces it with a sweep that rewrites every `amber-*` / `emerald-*` /
   `sky-*` / `orange-*` utility to grey. A state written as one of those
   colours therefore renders as no state at all, silently, with no error
   anywhere — which is exactly how "Review required" and "cli" ended up as two
   identical grey pills on the Agents page.

   Deleting those 206 utilities once does not keep them gone; the next person
   reaching for a warning colour will reach for amber again, and nothing will
   tell them it did not work. So this test is the thing that tells them. */

const tree = webSourceTree();
const SWEPT = /\b(?:bg|text|border|ring|from|to|via|divide|outline|decoration|shadow|accent|caret|fill|stroke)-(?:amber|emerald|sky|orange)-\d{2,3}\b/;

/* The only exemption, and it is in the sweep itself: presence dots keep the
   product's vivid status colours. globals.css re-asserts the real values for
   `.identity-avatar-status` / `.app-presence-status-dot`, so those utilities
   are load-bearing rather than dead. */
const EXEMPT = new Set(["identity-avatar.tsx"]);

function findTsLineOffenders(predicate, exempt = new Set()) {
  const offenders = [];
  for (const file of tree.files(/\.tsx?$/)) {
    if (exempt.has(tree.basename(file))) continue;
    const lines = strippedOfComments(tree.read(file)).split("\n");
    lines.forEach((line, index) => {
      if (predicate(line)) {
        offenders.push(`${tree.relative(file)}:${index + 1}: ${line.trim().slice(0, 120)}`);
      }
    });
  }
  return offenders;
}

test("no swept colour utility is used to mean a status", () => {
  const offenders = findTsLineOffenders((line) => SWEPT.test(line), EXEMPT);
  assert.deepEqual(
    offenders,
    [],
    "these render as flat grey under the monochrome sweep in globals.css; " +
      "say the state with statusChipClass / noticeClass / statusInkClass from " +
      "@/components/ui/status-tone instead:\n" +
      offenders.join("\n")
  );
});

test("there is exactly one segmented control", () => {
  const offenders = [];
  for (const file of tree.files(/\.tsx?$/)) {
    if (tree.basename(file) === "segmented-tabs.tsx") continue;
    const source = tree.read(file);
    if (/role="tablist"/.test(strippedOfComments(source))) {
      offenders.push(tree.relative(file));
    }
  }
  assert.deepEqual(
    offenders,
    [],
    "a tab bar must be the shared SegmentedTabs from @/components/ui/segmented-tabs; " +
      "four hand-rolled ones drifted into four different materials before it existed:\n" +
      offenders.join("\n")
  );
});

test("there is no native select", () => {
  /* The product owner ruled this twice: "不允许使用系统下拉框", then — when the
     replacement was built as a portalled menu — "我都说了不要悬浮窗". A native
     control paints the platform's own popup, on the platform's background,
     with padding nothing here can reach; a portalled panel is that same popup
     rebuilt in our materials. GlassSelect opens in the document flow instead.

     This is a guard rather than a comment because the ruling was already a
     year old and twenty native selects had accumulated under it. */
  const offenders = [];
  for (const file of tree.files(/\.tsx?$/)) {
    const lines = strippedOfComments(tree.read(file)).split("\n");
    lines.forEach((line, index) => {
      if (/<select[\s>]/.test(line)) {
        offenders.push(`${tree.relative(file)}:${index + 1}`);
      }
    });
  }
  assert.deepEqual(
    offenders,
    [],
    "use GlassSelect from @/components/ui/glass-select:\n" + offenders.join("\n")
  );
});

function eachCssRuleBlock(visit) {
  for (const file of tree.files(/\.css$/)) {
    const source = strippedOfComments(tree.read(file));
    for (const match of source.matchAll(/([^{}]+)\{([^{}]+)\}/gu)) {
      visit(tree.relative(file), match[1].trim().replace(/\s+/gu, " "), match[2]);
    }
  }
}

test("rounded paper surfaces never draw a curved left highlight rail", () => {
  /* Product owner ruling (2026-12-04): combining border-radius with a colored
     left inset rail (`inset 3px 0 0` / `border-l-4` on a rounded card) bends
     the stripe into a curved left arc ("左侧高亮的弧形" AI slop). Rounded cards
     and notices are pure flat paper slips; only explicitly square-cornered
     surfaces (`rounded-none`) such as ProblemCard may carry a sharp vertical
     left rule. */
  const NON_ZERO_ROUNDED = /(?:^|[\s"'`!])rounded(?:-(?!none(?:!|(?=$|[\s"'`])))[a-z0-9[\].]+)?!?(?=$|[\s"'`])/u;
  const LEFT_INSET_RAIL_CLASS = /shadow-\[inset_(?:[1-9]\d*(?:\.\d+)?px|var\([^)]*rail[^)]*\))_0_0|\bborder-[ls]-(?:[348]|\[[2-9]\d*px\])/;
  const offenders = findTsLineOffenders((line) => NON_ZERO_ROUNDED.test(line) && LEFT_INSET_RAIL_CLASS.test(line));
  const CSS_NON_ZERO_RADIUS = /border-radius\s*:\s*(?!0(?:\D|$))[^;]+/i;
  const CSS_LEFT_INSET_RAIL = /box-shadow\s*:\s*[^;]*inset\s+(?:[1-9]\d*(?:\.\d+)?px|var\([^)]*rail[^)]*\))\s+0\s+0/i;
  eachCssRuleBlock((file, selector, body) => {
    if (CSS_NON_ZERO_RADIUS.test(body) && CSS_LEFT_INSET_RAIL.test(body)) {
      offenders.push(`${file}: ${selector.slice(0, 120)}`);
    }
  });
  assert.deepEqual(
    offenders,
    [],
    "rounded cards/notices must be pure flat paper slips without a curved left highlight rail:\n" +
      offenders.join("\n")
  );
});

test("paper controls use flat color-block hover without shadows, blur, or vertical lift", () => {
  /* Product owner ruling (2026-12-05): paper-surface controls (header bar,
     sidebar, tool pages, composer) highlight on hover with a flat color block
     only — never a cast shadow, frosted backdrop-filter, or vertical lift. */
  const PAPER_HOVER_SCOPE = /\.(?:app-panel-header|app-sidebar|app-tool-surface|app-composer)\b/;
  const isZeroValue = (value) => /^none(?:\s+!important)?$/i.test(value.trim());
  const offenders = [];
  eachCssRuleBlock((file, selector, body) => {
    if (!selector.includes(":hover") || !PAPER_HOVER_SCOPE.test(selector)) return;
    for (const rawDecl of body.split(";")) {
      const colon = rawDecl.indexOf(":");
      if (colon === -1) continue;
      const prop = rawDecl.slice(0, colon).trim().toLowerCase();
      const value = rawDecl.slice(colon + 1).trim();
      if ((prop === "box-shadow" || prop === "backdrop-filter" || prop === "-webkit-backdrop-filter") && !isZeroValue(value)) {
        offenders.push(`${file}: ${selector.slice(0, 120)} -> ${prop}: ${value}`);
      } else if (prop === "transform" && /translateY\s*\(/i.test(value)) {
        offenders.push(`${file}: ${selector.slice(0, 120)} -> ${prop}: ${value}`);
      }
    }
  });
  assert.deepEqual(
    offenders,
    [],
    "paper-surface hover rules must not add box-shadow, backdrop-filter, or translateY lift:\n" +
      offenders.join("\n")
  );
});

test("channel content surfaces do not paint bg-card over the shared paper canvas", () => {
  /* Product owner ruling (2026-12-07): the right details rail and the channel
     content pane share one `--app-panel-paper` surface without a background
     color distinction. Painting `bg-card` (`--card`, near-white) on the
     timeline frame/scrollport or header creates a bright rectangle against
     the warm paper header and right rail. */
  const CHANNEL_SURFACE = /\bapp-(?:message-timeline-frame|message-timeline|panel-header)\b/;
  const SOLID_CARD_BG = /\bbg-(?:card|white)\b/;
  const offenders = findTsLineOffenders(
    (line) => CHANNEL_SURFACE.test(line) && SOLID_CARD_BG.test(line)
  );
  assert.deepEqual(
    offenders,
    [],
    "channel content containers inherit `--app-panel-paper` instead of painting bg-card/bg-white:\n" +
      offenders.join("\n")
  );
});

test("embedded Memory windows stay flat paper slips without card borders, shadows, or glass", () => {
  /* Product owner ruling (2026-12-08): MemoryLiveBlockWindow inside Flows must
     follow xMatrix's flat paper-slip style — never `border`, `shadow-*`,
     `bg-card`/`bg-white`, or `backdrop-blur` (putting `border` on `<section>`
     or `.rounded-{md,lg}` also opts into globals.css's glass card shadow). */
  const targets = tree.files(/memory-live-block-window\.tsx$/);
  assert.equal(targets.length, 1, "expected memory-live-block-window.tsx in web source tree");
  const source = strippedOfComments(tree.read(targets[0]));
  const offenders = [];
  const FORBIDDEN = [
    { name: "outer border utility (triggers globals.css glass card shadow)", re: /(?:^|[\s"'`])border(?=$|[\s"'`])/u },
    { name: "shadow utility", re: /\bshadow-/u },
    { name: "card/white background", re: /\bbg-(?:card|white)\b|var\(--card\)/u },
    { name: "backdrop blur", re: /\bbackdrop-blur\b/u },
  ];
  source.split("\n").forEach((line, index) => {
    for (const check of FORBIDDEN) {
      if (check.re.test(line)) {
        offenders.push(`memory-live-block-window.tsx:${index + 1} [${check.name}]: ${line.trim().slice(0, 120)}`);
      }
    }
  });
  assert.deepEqual(
    offenders,
    [],
    "MemoryLiveBlockWindow must render as a flat paper slip with no border, shadow, white card bg, or blur:\n" +
      offenders.join("\n")
  );
});

test("Codex Voice UI stays in-place on flat paper/PaperPopover without detached floating cards or spinners", () => {
  /* Product owner ruling (2026-12-08): Live voice shows its status in place
     where it is toggled, using flat paper slips and borderless PaperPopover —
     never a detached bottom-right bg-card/shadow-xl dock, bordered bg-popover
     dialog, backdrop-blur, or Loader2 spinner. */
  const targets = tree.files(/codex-voice-(?:control|popover)\.tsx$/);
  assert.equal(targets.length, 2, "expected codex-voice-control.tsx and codex-voice-popover.tsx");
  assert.equal(tree.files(/codex-voice-dock\.tsx$/).length, 0, "detached codex-voice-dock.tsx must not return");
  const FORBIDDEN = [
    { name: "floating card/popover background", re: /\bbg-(?:card|popover)\b/u },
    { name: "card/popover drop shadow", re: /\bshadow-(?:md|lg|xl|2xl)\b/u },
    { name: "outer border utility", re: /(?:^|[\s"'`])border(?:-[a-z0-9[\].]+)?(?=$|[\s"'`])/u },
    { name: "backdrop blur", re: /\bbackdrop-blur\b/u },
    { name: "spinning loader", re: /\b(?:Loader2|animate-spin)\b/u },
  ];
  const offenders = [];
  for (const file of targets) {
    const source = strippedOfComments(tree.read(file));
    source.split("\n").forEach((line, index) => {
      for (const check of FORBIDDEN) {
        if (check.re.test(line)) {
          offenders.push(`${tree.basename(file)}:${index + 1} [${check.name}]: ${line.trim().slice(0, 120)}`);
        }
      }
    });
  }
  assert.deepEqual(
    offenders,
    [],
    "Codex Voice UI must follow xMatrix flat paper + PaperPopover design rules:\n" + offenders.join("\n")
  );
});

test("completion dropdown stays a flat PaperPopover with xmatrix-app portal scope and shadowless rows", () => {
  /* Product owner ruling (2026-12-08): the @ / / / # / [[ completion dropdown
     must follow xMatrix's flat paper-slip style (`PaperPopover`, full-bleed
     rows, restored coloured flat section labels via `.xmatrix-app` portal
     scope, shadowless faces) — never a floating `bg-popover`/`bg-card` card
     with outer border, drop shadow, or backdrop-blur. */
  const completionFile = tree.files(/composer-completion\.tsx$/);
  const optionFile = tree.files(/completion-option-button\.tsx$/);
  const slashFile = tree.files(/slash-command-panel\.tsx$/);
  assert.equal(completionFile.length, 1, "expected composer-completion.tsx");
  assert.equal(optionFile.length, 1, "expected completion-option-button.tsx");
  assert.equal(slashFile.length, 1, "expected slash-command-panel.tsx");

  const completionSrc = strippedOfComments(tree.read(completionFile[0]));
  assert.match(completionSrc, /<PaperPopover\b/u, "CompletionPopover must compose PaperPopover");
  assert.match(completionSrc, /\bxmatrix-app\b/u, "COMPLETION_PORTAL_CLASS must preserve .xmatrix-app scope");
  assert.doesNotMatch(completionSrc, /\bCOMPLETION_POPOVER_CARD_CLASS\b/u, "legacy shadowed COMPLETION_POPOVER_CARD_CLASS must stay retired");

  const FORBIDDEN = [
    { name: "popover/card background", re: /\bbg-(?:card|popover)\b/u },
    { name: "floating drop shadow", re: /\bshadow-(?:\[|sm|md|lg|xl|2xl)\b/u },
    { name: "backdrop blur", re: /\bbackdrop-blur-(?!none\b)/u },
  ];
  const offenders = [];
  for (const file of [completionFile[0], optionFile[0], slashFile[0]]) {
    const source = strippedOfComments(tree.read(file));
    source.split("\n").forEach((line, index) => {
      for (const check of FORBIDDEN) {
        if (check.re.test(line)) {
          offenders.push(`${tree.basename(file)}:${index + 1} [${check.name}]: ${line.trim().slice(0, 120)}`);
        }
      }
    });
  }
  assert.deepEqual(
    offenders,
    [],
    "completion dropdown must render as a flat PaperPopover with no bg-popover, drop shadow, or backdrop blur:\n" +
      offenders.join("\n")
  );
});
