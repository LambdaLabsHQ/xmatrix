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
    const lines = strippedOfComments(tree.read(file)).split(/\r?\n/);
    lines.forEach((line, index) => {
      if (/<select(?:\s|>|$)/.test(line)) {
        offenders.push(`${tree.relative(file)}:${index + 1}`);
      }
    });
  }
  assert.deepEqual(
    offenders,
    [],
    "use GlassSelect from @/components/ui/glass-select:\n" + offenders.join("\n")
  );

  /* Also guard that `.app-glass-select-list` is excluded from the generic
     `.bg-popover` glass/overflow-hidden sweep and stays flat scrollable paper
     on tool/paper surfaces. */
  const globalsFiles = tree.files(/globals\.css$/);
  assert.equal(globalsFiles.length, 1, "expected globals.css");
  const globalsSrc = strippedOfComments(tree.read(globalsFiles[0]));
  assert.match(
    globalsSrc,
    /\.bg-popover:not\(\.app-glass-select-list\)/u,
    "globals.css .bg-popover glass sweep must exclude .app-glass-select-list so long lists stay scrollable"
  );
  assert.match(
    globalsSrc,
    /\.app-glass-select-trigger,\s*\.app-glass-select-list\)/u,
    "globals.css must style in-flow .app-glass-select-list alongside .app-glass-select-trigger on paper surfaces"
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
  /* Product owner ruling (2026-12-04, extended to ProblemCard on 2026-12-10):
     combining border-radius with a colored left inset rail (`inset 3px 0 0` /
     `border-l-4` on a rounded card) bends the stripe into a curved left arc.
     Rounded cards and notices — including ProblemCard — are pure flat paper
     slips with no left highlight rail. */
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

function findForbiddenMatches(files, checks) {
  const offenders = [];
  for (const file of files) {
    const source = strippedOfComments(tree.read(file));
    source.split("\n").forEach((line, index) => {
      for (const check of checks) {
        if (check.re.test(line)) {
          offenders.push(`${tree.basename(file)}:${index + 1} [${check.name}]: ${line.trim().slice(0, 120)}`);
        }
      }
    });
  }
  return offenders;
}

test("embedded Memory windows stay flat paper slips without card borders, shadows, or glass", () => {
  /* Product owner ruling (2026-12-08): MemoryLiveBlockWindow inside Flows must
     follow xMatrix's flat paper-slip style — never `border`, `shadow-*`,
     `bg-card`/`bg-white`, or `backdrop-blur` (putting `border` on `<section>`
     or `.rounded-{md,lg}` also opts into globals.css's glass card shadow). */
  const targets = tree.files(/memory-live-block-window\.tsx$/);
  assert.equal(targets.length, 1, "expected memory-live-block-window.tsx in web source tree");
  const offenders = findForbiddenMatches(targets, [
    { name: "outer border utility (triggers globals.css glass card shadow)", re: /(?:^|[\s"'`])border(?=$|[\s"'`])/u },
    { name: "shadow utility", re: /\bshadow-/u },
    { name: "card/white background", re: /\bbg-(?:card|white)\b|var\(--card\)/u },
    { name: "backdrop blur", re: /\bbackdrop-blur(?!-none\b)/u },
  ]);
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
  const offenders = findForbiddenMatches(targets, [
    { name: "floating card/popover background", re: /\bbg-(?:card|popover)\b/u },
    { name: "card/popover drop shadow", re: /\bshadow-(?:md|lg|xl|2xl)\b/u },
    { name: "outer border utility", re: /(?:^|[\s"'`])border(?:-[a-z0-9[\].]+)?(?=$|[\s"'`])/u },
    { name: "backdrop blur", re: /\bbackdrop-blur(?!-none\b)/u },
    { name: "spinning loader", re: /\b(?:Loader2|animate-spin)\b/u },
  ]);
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

  const offenders = findForbiddenMatches([completionFile[0], optionFile[0], slashFile[0]], [
    { name: "popover/card background", re: /\bbg-(?:card|popover)\b/u },
    { name: "floating drop shadow", re: /\bshadow-(?:\[|sm|md|lg|xl|2xl)\b/u },
    { name: "backdrop blur", re: /\bbackdrop-blur-(?!none\b)/u },
  ]);
  assert.deepEqual(
    offenders,
    [],
    "completion dropdown must render as a flat PaperPopover with no bg-popover, drop shadow, or backdrop blur:\n" +
      offenders.join("\n")
  );
});

test("message jump highlight uses borderless warm paper style with a 6px brass margin dot and no outline box or left rail", () => {
  /* Product owner ruling (2026-12-09, refined 2026-12-10): jumping to a message
     or Needs-you AskCard must stay pure borderless warm paper — never wrapping
     cards in a sharp-cornered grey slab, a black left rail, or a 1.5px brown
     perimeter border (`inset_0_0_0_1.5px`). Standalone paper cards keep
     `box-shadow: none` with a subtle luminous tint and a 6px brass margin dot. */
  const rowFramesFile = tree.files(/row-frames\.ts$/);
  assert.equal(rowFramesFile.length, 1, "expected row-frames.ts");
  const rowFramesSrc = strippedOfComments(tree.read(rowFramesFile[0]));
  assert.match(rowFramesSrc, /MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME/u);
  assert.match(rowFramesSrc, /MESSAGE_JUMP_CARD_HIGHLIGHT_CLASS_NAME/u);
  assert.match(rowFramesSrc, /has-\[>\[data-has-card-body\]_\.app-paper-card\]:bg-transparent!/u);
  assert.match(rowFramesSrc, /\[&_\.app-paper-card\]:\[box-shadow:none\]!/u);
  assert.doesNotMatch(
    rowFramesSrc,
    /inset_0_0_0_/u,
    "MESSAGE_JUMP_CARD_HIGHLIGHT_CLASS_NAME must not draw an inset outline border around paper cards"
  );

  const jumpLines = findTsLineOffenders((line) => (
    /\bmessage-jump-highlight\b/.test(line)
    && (
      /\brounded-none\b/.test(line)
      || /shadow-\[inset_[1-9]\d*(?:\.\d+)?px_0_0/.test(line)
      || /var\(--primary\)/.test(line)
    )
  ));
  assert.deepEqual(
    jumpLines,
    [],
    "message-jump-highlight must stay rounded warm-paper without a square grey slab or black left bar:\n" +
      jumpLines.join("\n")
  );
});

test("NornRequestCard options render as minimal flat paper rows without nested sub-cards, divider grids, or hover rings", () => {
  /* Product owner ruling (2026-12-09): Norn choice/question cards follow
     xMatrix's ultra-minimal warm paper slip style — transparent option rows
     aligned on the card's left axis with no nested sub-cards, no divider-line
     grid, no hover border rings, and native semibold heading weights. */
  const target = tree.files(/\.tsx$/).filter((file) => tree.basename(file) === "norn-request-card.tsx");
  const askCard = tree.files(/\.tsx$/).filter((file) => tree.basename(file) === "ask-card.tsx");
  assert.equal(target.length, 1, "expected norn-request-card.tsx");
  assert.equal(askCard.length, 1, "expected ask-card.tsx");
  const src = strippedOfComments(tree.read(target[0]));
  assert.doesNotMatch(src, /\bREDEX_OPTION_(?:BASE|CHOSEN|PENDING)\b/u, "legacy nested-box REDEX_OPTION_* styles must stay retired");
  assert.match(src, /\bPAPER_OPTION_LIST\b/u, "NornRequestCard must use minimal PAPER_OPTION_LIST layout");
  assert.doesNotMatch(src, /\bdivide-y\b/u, "NornRequestCard options must not draw horizontal divider-line grids");
  assert.doesNotMatch(strippedOfComments(tree.read(askCard[0])), /\bfont-\[650\]\b/u, "AskCard must use native font-semibold instead of faux-bold 650");
  const offenders = findForbiddenMatches(target, [
    { name: "nested paper sub-card fill", re: /bg-\[color-mix\(in_oklch,var\(--app-panel-paper/u },
    { name: "hover border ring on option row", re: /\bhover:ring-/u },
    { name: "bouncy hover scale on option row", re: /\bgroup-hover\/redex-opt:scale-/u },
  ]);
  assert.deepEqual(
    offenders,
    [],
    "NornRequestCard option rows must stay minimal flat paper rows without nested sub-card boxes or hover rings:\n" +
      offenders.join("\n")
  );
});

test("ProblemCard uses the 5.0 compact rounded warm-paper slip style without a red left rail or square-corner override", () => {
  /* Product owner ruling (2026-12-10): in Flow's live-document paradigm,
     runtime status and problem slips share the same flat 10px warm-paper slip
     language as AskCard and PullRequestSlip — never bulky square boxes with a
     3px crimson left rail or 17px extrabold alarm headings. */
  const problemCard = tree.files(/\.tsx$/).filter((file) => tree.basename(file) === "problem-card.tsx");
  assert.equal(problemCard.length, 1, "expected problem-card.tsx");
  const src = strippedOfComments(tree.read(problemCard[0]));
  assert.match(src, /\brounded-\[10px\]/u, "ProblemCard must use 10px rounded warm-paper slip corners");
  assert.doesNotMatch(src, /\brounded-none\b/u, "ProblemCard must not revert to square corners");
  assert.doesNotMatch(src, /shadow-\[inset_[1-9]\d*(?:\.\d+)?px_0_0/u, "ProblemCard must not draw a left vertical highlight rail");
  assert.doesNotMatch(src, /\bfont-extrabold\b/u, "ProblemCard must use calm font-semibold headings instead of extrabold");
  const globalsFile = tree.files(/globals\.css$/);
  assert.equal(globalsFile.length, 1, "expected globals.css");
  const globalsSrc = strippedOfComments(tree.read(globalsFile[0]));
  assert.doesNotMatch(globalsSrc, /\.app-problem-card[^{]*\{[^}]*border-radius\s*:\s*0/u, "globals.css must not force square corners inside ProblemCard");
});

test("Flow prose stays free of inline Fresh Ink bars, green edit washes, and top Ripple Receipt pills", () => {
  /* Product owner ruling (2026-12-10): matching Page #1522, Flow prose always
     renders current truth with zero inline update markings, green highlight
     washes, per-block `± 对比` / `已读` action bars, or top green Ripple Receipt
     pills. Offscreen updates by Agents or collaborators surface solely through
     the existing `WorkingCursorEdgeCounter` jump pills. */
  const dashboardFiles = tree.files(/\.tsx?$/);
  const offenders = findForbiddenMatches(dashboardFiles, [
    { name: "FreshInkDiffBar component", re: /\bFreshInkDiffBar\b/u },
    { name: "RippleReceiptPill component", re: /\bRippleReceiptPill\b/u },
    { name: "fresh-ink-bar testid", re: /\bfresh-ink-bar\b/u },
    { name: "ripple-receipt-pill testid", re: /\bripple-receipt-pill\b/u },
    { name: "app-fresh-ink-trace class", re: /\bapp-fresh-ink-trace\b/u },
    { name: "dataFreshInk attribute", re: /\bdataFreshInk\b/u },
  ]);
  assert.deepEqual(
    offenders,
    [],
    "Flow prose must stay free of inline Fresh Ink bars/washes and top Ripple Receipt pills:\n" +
      offenders.join("\n")
  );
});

test("MessageNeedsYouBar Done button uses flat borderless paper style without glass pill or shadow", () => {
  /* Product owner ruling (2026-12-11): the inline Needs-you Done button sits
     directly on Flow's warm paper ground and must render in flat borderless
     paper style (no raised translucent-white glass pill, no drop shadow, no
     backdrop blur, no capsule border-radius). Paper action overrides in
     globals.css also cover `.app-message-timeline` and `.app-page-overview`
     so board glass never leaks onto Flow or Overview paper surfaces. */
  const barFiles = tree.files(/message-needs-you-bar\.tsx$/);
  assert.equal(barFiles.length, 1, "expected message-needs-you-bar.tsx");
  const barSrc = strippedOfComments(tree.read(barFiles[0]));
  assert.doesNotMatch(barSrc, /\bactionClass\b/u, "MessageNeedsYouBar must not opt into raised board actionClass pills");
  assert.match(barSrc, /\[box-shadow:none\]/u, "MessageNeedsYouBar Done button must explicitly remain shadowless");
  const offenders = findForbiddenMatches(barFiles, [
    { name: "glass/white background", re: /\bbg-(?:card|white)\b/u },
    { name: "drop shadow utility", re: /\bshadow-(?:sm|md|lg|xl|2xl)\b/u },
    { name: "backdrop blur", re: /\bbackdrop-blur(?!-none\b)/u },
  ]);
  assert.deepEqual(
    offenders,
    [],
    "MessageNeedsYouBar must stay flat warm paper without glass fill, blur, or drop shadow:\n" +
      offenders.join("\n")
  );

  const globalsFile = tree.files(/globals\.css$/);
  assert.equal(globalsFile.length, 1, "expected globals.css");
  const globalsSrc = strippedOfComments(tree.read(globalsFile[0]));
  assert.match(
    globalsSrc,
    /:is\(\.app-tool-detail,\s*\.app-tool-list,\s*\.app-paper-card,\s*\.app-message-timeline,\s*\.app-page-overview,\s*\.app-details,\s*\.app-page-article,\s*\.app-sidebar,\s*\.app-main\)/u,
    "globals.css paper action overrides must cover all paper containers (.app-message-timeline, .app-page-overview, .app-details, .app-page-article, .app-sidebar, .app-main)"
  );
});

test("Memory Dream Flow header controls and Rules popover use flat PaperPopover paper style with MoonStar icon and no native select", () => {
  /* Product owner ruling (2026-12-11): `Dream now` and `Rules` in the
     Memory Dream Flow header sit on the shared warm paper `.app-panel-header`
     band alongside `Voice`, `History`, and `Share`. Every Dream trigger uses
     the unified `MoonStar` icon, and the Rules popover renders as a pure flat
     `PaperPopover` — never `LiquidGlassCard`, `app-dialog-panel`, nested
     `<section>` glass cards, board `actionClass` pills, bordered chrome,
     backdrop blur, drop shadows, or native `<select>`. */
  const dreamFiles = tree.files(/page-overview-dream\.tsx$/);
  assert.equal(dreamFiles.length, 1, "expected page-overview-dream.tsx");
  const dreamSrc = strippedOfComments(tree.read(dreamFiles[0]));
  assert.match(dreamSrc, /<PaperPopover\b/u, "DreamRulesDialog must compose PaperPopover");
  assert.doesNotMatch(dreamSrc, /\bLiquidGlassCard\b/u, "DreamRulesDialog must not use LiquidGlassCard");
  assert.doesNotMatch(dreamSrc, /\bapp-dialog-panel\b/u, "DreamRulesDialog must not use glass app-dialog-panel");
  assert.doesNotMatch(dreamSrc, /\bactionClass\b/u, "Memory Dream controls must not opt into raised board actionClass pills");
  assert.doesNotMatch(dreamSrc, /\bSparkles\b/u, "Memory Dream must use MoonStar, not Sparkles");
  assert.doesNotMatch(dreamSrc, /<select(?:\s|>|$)/mu, "DreamRulesDialog must not use native <select>");
  assert.match(dreamSrc, /<MoonStar\b/u, "Memory Dream buttons must render the MoonStar icon");
  const moonStarCount = (dreamSrc.match(/<MoonStar\b/gu) ?? []).length;
  assert.ok(
    moonStarCount >= 3,
    `expected MoonStar across Memory sidebar entry + mobile topbar + desktop Flow header, found ${moonStarCount}`
  );
  const offenders = findForbiddenMatches(dreamFiles, [
    { name: "glass/white background", re: /\bbg-(?:card|white)\b/u },
    { name: "drop shadow utility", re: /\bshadow-(?:sm|md|lg|xl|2xl)\b/u },
    { name: "backdrop blur", re: /\bbackdrop-blur(?!-none\b)/u },
    { name: "bordered chrome triggering board glass", re: /\bborder-border\b/u },
    { name: "nested <section> box", re: /<section(?:\s|>|$)/u },
    { name: "bordered rounded box (triggers globals.css glass shadow)", re: /\brounded-(?:md|lg|xl)\b[^\n]*(?:^|[\s"'`])border(?=$|[\s"'`])/u },
  ]);
  assert.deepEqual(
    offenders,
    [],
    "page-overview-dream.tsx must stay pure flat warm paper without LiquidGlass, nested cards, border chrome, blur, or drop shadow:\n" +
      offenders.join("\n")
  );
});

test("TaskPlanCard, DocumentCalloutCard, and MarkdownCodeBlock stay pure borderless warm-paper slips without outer borders, shadows, divider grids, or left rails", () => {
  /* Product owner ruling (2026-12-11): live-document task plans, GFM callouts,
     and code blocks share xMatrix's flat 10px borderless warm-paper slip
     language (aligned with AskCard, ProblemCard, PullRequestSlip, and
     blockquote) — never bordered table grids, shaded header bands, drop
     shadows, 1px inset outlines, or nested card-in-card receipts. */
  const taskClassesFile = tree.files(/task-card-classes\.ts$/);
  const calloutModelFile = tree.files(/callout-model\.ts$/);
  const rendererFile = tree.files(/page-doc-react-renderer\.tsx$/);
  assert.equal(taskClassesFile.length, 1, "expected task-card-classes.ts");
  assert.equal(calloutModelFile.length, 1, "expected callout-model.ts");
  assert.equal(rendererFile.length, 1, "expected page-doc-react-renderer.tsx");

  const taskSrc = strippedOfComments(tree.read(taskClassesFile[0]));
  assert.match(taskSrc, /\brounded-\[10px\]/u, "TaskPlanCard must use xMatrix's 10px warm-paper slip radius");
  assert.match(taskSrc, /\bborder-0\b/u, "TaskPlanCard must remain borderless");
  assert.match(taskSrc, /\bshadow-none\b/u, "TaskPlanCard must remain shadowless");
  assert.match(taskSrc, /TASK_HEADER_LABEL_CLASS[\s\S]*text-\[14px\]\s+font-semibold[\s\S]*text-foreground/u, "TaskPlanCard header title must stay prominent 14px semibold ink");
  assert.match(taskSrc, /\[&_div\.app-connector-receipt\]:bg-transparent/u, "nested PullRequestSlip inside TaskPlanCard must fuse transparently without card-in-card shading");
  assert.doesNotMatch(taskSrc, /\[border:1px_solid_/u, "TaskPlanCard must not draw a 1px outer perimeter border");
  assert.doesNotMatch(taskSrc, /\[border-width:/u, "TaskPlanCard step marks must stay borderless flat paper discs with zero wireframe stroke");
  assert.doesNotMatch(taskSrc, /\[box-shadow:0_1px_/u, "TaskPlanCard must not cast a drop shadow");
  assert.doesNotMatch(taskSrc, /inset_0_1px_0/u, "TaskPlanCard must not draw horizontal row-divider grids");
  assert.doesNotMatch(taskSrc, /inset_0_-1px_0/u, "TaskPlanCard header must not draw a bottom divider band");
  assert.doesNotMatch(taskSrc, /inset_[1-9]\d*(?:\.\d+)?px_0_0/u, "TaskPlanCard must not draw a left vertical highlight rail");
  assert.doesNotMatch(taskSrc, /\bdark:/u, "TaskPlanCard must stay single-theme Wood light without dead dark: overrides");

  const pageDocCssFile = tree.files(/page-document\.css$/);
  assert.equal(pageDocCssFile.length, 1, "expected page-document.css");
  const pageDocCss = strippedOfComments(tree.read(pageDocCssFile[0]));
  const taskInputBlocks = pageDocCss.match(/li\.page-task[^{]*>\s*input(?::checked)?\s*\{[^}]*\}/gu) ?? [];
  assert.ok(taskInputBlocks.length >= 4, "expected li.page-task > input rules in page-document.css");
  for (const block of taskInputBlocks) {
    assert.match(block, /\bborder\s*:\s*0\b/u, "li.page-task > input must remain borderless (border: 0) with zero wireframe ring");
    assert.doesNotMatch(block, /\bborder-color\s*:/u, "li.page-task > input must not paint a wireframe border-color");
  }
  const uncheckedTaskInputBlocks = taskInputBlocks.filter((block) => !block.includes(":checked"));
  assert.ok(uncheckedTaskInputBlocks.length >= 2, "expected base and theme-reset unchecked li.page-task > input rules");
  for (const block of uncheckedTaskInputBlocks) {
    assert.match(block, /var\(--task-disc-bg,/u, "unchecked li.page-task > input must honor --task-disc-bg so active step discs are never overwritten to gray");
    assert.match(block, /var\(--task-disc-img,/u, "unchecked li.page-task > input must honor --task-disc-img so active step core dot renders");
    assert.match(block, /var\(--task-disc-size,/u, "unchecked li.page-task > input must honor --task-disc-size so radial gradient is full-disc");
  }
  assert.match(taskSrc, /--task-disc-bg:/u, "taskCheckboxClass('active') must drive --task-disc-bg");
  assert.match(taskSrc, /--task-disc-img:radial-gradient\(/u, "taskCheckboxClass('active') must drive --task-disc-img");
  assert.match(taskSrc, /--task-disc-size:100%/u, "taskCheckboxClass('active') must drive --task-disc-size:100%");

  const calloutSrc = strippedOfComments(tree.read(calloutModelFile[0]));
  assert.match(calloutSrc, /\brounded-\[10px\]/u, "DocumentCalloutCard must use 10px warm-paper slip corners");
  assert.doesNotMatch(calloutSrc, /inset_0_0_0_1px/u, "DocumentCalloutCard must stay borderless without 1px inset outlines");
  assert.doesNotMatch(calloutSrc, /\bdark:/u, "DocumentCalloutCard must stay single-theme Wood light");

  const codeFrameFile = tree.files(/code-block-frame\.ts$/);
  assert.equal(codeFrameFile.length, 1, "expected code-block-frame.ts");
  const codeFrameSrc = strippedOfComments(tree.read(codeFrameFile[0]));
  const codeBlockLines = codeFrameSrc.split(/\r?\n/u).filter((line) => line.includes("message-code-block"));
  assert.ok(codeBlockLines.length > 0, "expected message-code-block container in code-block-frame.ts");
  for (const line of codeBlockLines) {
    assert.doesNotMatch(line, /\[border:1px_solid_/u, "MarkdownCodeBlock must stay borderless warm paper");
    assert.doesNotMatch(line, /\[box-shadow:0_1px_/u, "MarkdownCodeBlock must stay shadowless warm paper");
  }

  const attributedQuoteFile = tree.files(/attributed-quote-model\.ts$/);
  assert.equal(attributedQuoteFile.length, 1, "expected attributed-quote-model.ts");
  const attributedQuoteSrc = strippedOfComments(tree.read(attributedQuoteFile[0]));
  assert.match(attributedQuoteSrc, /rounded-t-\[10px\]!/u, "Attributed quote body must use 10px warm-paper slip top corners");
  assert.match(attributedQuoteSrc, /rounded-b-\[10px\]!/u, "Attributed quote source footer must use 10px warm-paper slip bottom corners");
  assert.match(attributedQuoteSrc, /border-0!/u, "Attributed quote slip must remain borderless");
  assert.match(attributedQuoteSrc, /shadow-none!/u, "Attributed quote slip must remain shadowless");
  assert.doesNotMatch(attributedQuoteSrc, /inset_[1-9]\d*(?:\.\d+)?px_0_0/u, "Attributed quote slip must never draw a left vertical highlight rail");
  assert.doesNotMatch(attributedQuoteSrc, /inset_0_1px_0/u, "Attributed quote slip must use inset before: hairline rather than box-shadow divider");
  assert.doesNotMatch(attributedQuoteSrc, /\bdark:/u, "Attributed quote slip must stay single-theme Wood light");
});

test("block-level errors use flat borderless ErrorSlip below 52px headers without glass cards or wireframe borders", () => {
  /* Product owner ruling (2026-12-15): block-level error surfaces share one
     flat 10px warm-paper ErrorSlip primitive (`@/components/ui/error-notice`)
     built on `noticeClass("alert")` — never raw `bg-destructive/10` /
     `border-destructive/30` boxes, never `LiquidGlassCard` (`ErrorPanel`), and
     never squeezed as a horizontal flex sibling inside the 52px
     `SidebarSpaceHeader` control band. */
  const errorNoticeFile = tree.files(/error-notice\.tsx$/);
  assert.equal(errorNoticeFile.length, 1, "expected components/ui/error-notice.tsx");
  const errorNoticeSrc = strippedOfComments(tree.read(errorNoticeFile[0]));
  assert.match(errorNoticeSrc, /export function ErrorSlip\b/u, "error-notice.tsx must export ErrorSlip");
  assert.match(errorNoticeSrc, /noticeClass\(\s*"alert"/u, "ErrorSlip must compose noticeClass('alert')");
  assert.match(errorNoticeSrc, /role="alert"/u, "ErrorSlip must declare role='alert'");
  assert.match(errorNoticeSrc, /data-error-slip=""/u, "ErrorSlip must carry data-error-slip attribute");
  assert.match(errorNoticeSrc, /\bborder-0!/u, "ErrorSlip must stay borderless");
  assert.match(errorNoticeSrc, /\[box-shadow:none\]!/u, "ErrorSlip must stay shadowless");

  const sidebarFile = tree.files(/workspace-channel-sidebar\.tsx$/);
  assert.equal(sidebarFile.length, 1, "expected workspace-channel-sidebar.tsx");
  const sidebarSrc = strippedOfComments(tree.read(sidebarFile[0]));
  const headerStart = sidebarSrc.indexOf("export function SidebarSpaceHeader(");
  const headerEnd = sidebarSrc.indexOf("export { SpaceAvatar", headerStart);
  assert.ok(headerStart !== -1 && headerEnd > headerStart, "expected SidebarSpaceHeader block");
  const headerSrc = sidebarSrc.slice(headerStart, headerEnd);
  assert.doesNotMatch(
    headerSrc,
    /\bbg-destructive|\bErrorSlip\b|\brole="alert"/u,
    "SidebarSpaceHeader 52px flex band must never render inline error blocks inside the header row",
  );

  const adminFile = tree.files(/workspace-admin-views\.tsx$/);
  assert.equal(adminFile.length, 1, "expected workspace-admin-views.tsx");
  const adminSrc = strippedOfComments(tree.read(adminFile[0]));
  const panelMatch = adminSrc.match(/export function ErrorPanel\([\s\S]*?\n\}/u);
  assert.ok(panelMatch, "expected ErrorPanel in workspace-admin-views.tsx");
  assert.match(panelMatch[0], /<ErrorSlip\b/u, "ErrorPanel must delegate to ErrorSlip");
  assert.doesNotMatch(panelMatch[0], /\bLiquidGlassCard\b|\bborder-destructive\b/u, "ErrorPanel must not use LiquidGlassCard or border-destructive");

  const migratedFiles = [
    ...tree.files(/workspace-channel-sidebar\.tsx$/),
    ...tree.files(/workspace-message-timeline\.tsx$/),
    ...tree.files(/workspace-shell-view\.tsx$/),
    ...tree.files(/message-row-chrome\.tsx$/),
    ...tree.files(/space-agent-setup-card\.tsx$/),
    ...tree.files(/space-first-task-card\.tsx$/),
    ...tree.files(/handoff-target-picker\.tsx$/),
    ...tree.files(/team-spaces\.tsx$/),
    ...tree.files(/zero-space-start-screen\.tsx$/),
  ];
  const offenders = findForbiddenMatches(migratedFiles, [
    { name: "wireframe destructive border", re: /\bborder-destructive\/30\b/u },
    { name: "ad-hoc bg-destructive/10 error box", re: /\bbg-destructive\/10\b/u },
  ]);
  assert.deepEqual(
    offenders,
    [],
    "migrated error surfaces must use ErrorSlip / ErrorNotice instead of ad-hoc bg-destructive/10 or border-destructive/30 boxes:\n" +
      offenders.join("\n"),
  );
});

test("inline reference chips and hover previews use flat paper rectangles and borderless PaperPopover without legacy popup borders or shadows", () => {
  /* Product owner ruling (2026-12-16): inline page/channel/request reference
     chips sit as flat 5px ink-tinted paper rectangles (aligned with @mention
     chips), and their hover preview popover composes the flat borderless
     warm-paper `PaperPopover` — never the legacy bordered/shadowed 16px
     `app-reference-popup-recipe`, `hover:border-*`, drop shadows, backdrop
     blur, or synthetic `font-[650]`. */
  const chipFiles = tree.files(/page-reference-chip\.tsx$/);
  assert.equal(chipFiles.length, 1, "expected components/dashboard/page-reference-chip.tsx");
  const chipSrc = strippedOfComments(tree.read(chipFiles[0]));
  assert.match(chipSrc, /render=\{<PaperPopover\s*\/>\}/u, "ReferenceChip popover must compose PaperPopover");
  assert.match(chipSrc, /PAGE_REFERENCE_CHIP_CLASS\s*=\s*"[^"]*\brounded-\[5px\]/u, "PAGE_REFERENCE_CHIP_CLASS must use 5px paper rectangle corners");
  assert.doesNotMatch(chipSrc, /PAGE_REFERENCE_CHIP_CLASS\s*=\s*"[^"]*\brounded-full\b/u, "PAGE_REFERENCE_CHIP_CLASS must not revert to rounded-full capsule");
  assert.doesNotMatch(chipSrc, /\bapp-reference-popup-recipe\b/u, "ReferenceChip must not use legacy bordered/shadowed app-reference-popup-recipe");
  assert.doesNotMatch(chipSrc, /\bhover:border-/u, "ReferenceChip hover preview must not highlight a perimeter border");
  assert.doesNotMatch(chipSrc, /\bfont-\[650\]/u, "ReferenceChip must use native font-semibold instead of synthetic font-[650]");

  const liquidGlassCss = tree.files(/liquid-glass\.css$/);
  assert.equal(liquidGlassCss.length, 1, "expected app/liquid-glass.css");
  assert.doesNotMatch(
    strippedOfComments(tree.read(liquidGlassCss[0])),
    /\bapp-reference-popup-recipe\b/u,
    "legacy app-reference-popup-recipe utility must remain removed from liquid-glass.css",
  );
});

test("portaled selection comment popovers preserve xmatrix-app scope so PaperPopover radius matches inline comment cards", () => {
  /* Product owner ruling (2026-12-18): the floating text-selection `Comment`
     popover and real inline comment cards both compose `PaperPopover`
     (`rounded-lg` -> `var(--radius)`). Portals mounted on `document.body`
     must carry `xmatrix-app bg-transparent! p-0!` so they resolve
     `.xmatrix-app`'s `--radius` (`0.45rem`) instead of `body.site-canvas`'s
     larger `--radius` (`0.85rem`), without painting an opaque `.xmatrix-app`
     backdrop behind rounded corners. */
  const floatingFiles = tree.files(/floating-selection-action-popover\.tsx$/);
  const toolbarFiles = tree.files(/document-selection-toolbar\.tsx$/);
  assert.equal(floatingFiles.length, 1, "expected floating-selection-action-popover.tsx");
  assert.equal(toolbarFiles.length, 1, "expected document-selection-toolbar.tsx");

  const floatingSrc = strippedOfComments(tree.read(floatingFiles[0]));
  const floatingPortals = [...floatingSrc.matchAll(/createPortal\(\s*<div[\s\S]*?className="([^"]+)"/gu)];
  assert.equal(floatingPortals.length, 2, "expected floating and mobile-dock portals in floating-selection-action-popover.tsx");
  for (const [, className] of floatingPortals) {
    const tokens = new Set(className.trim().split(/\s+/u));
    assert.ok(tokens.has("xmatrix-app"), "selection popover portal must carry .xmatrix-app scope");
    assert.ok(tokens.has("bg-transparent!"), "selection popover portal must stay transparent");
    assert.ok(tokens.has("p-0!"), "selection popover portal must clear .xmatrix-app safe-area padding");
  }

  const toolbarSrc = strippedOfComments(tree.read(toolbarFiles[0]));
  const toolbarPortals = [...toolbarSrc.matchAll(/createPortal\(\s*<div[\s\S]*?className="([^"]+)"/gu)];
  assert.equal(toolbarPortals.length, 1, "expected mobile-dock portal in document-selection-toolbar.tsx");
  for (const [, className] of toolbarPortals) {
    const tokens = new Set(className.trim().split(/\s+/u));
    assert.ok(tokens.has("xmatrix-app"), "document selection toolbar portal must carry .xmatrix-app scope");
    assert.ok(tokens.has("bg-transparent!"), "document selection toolbar portal must stay transparent");
    assert.ok(tokens.has("p-0!"), "document selection toolbar portal must clear .xmatrix-app safe-area padding");
  }
});

test("paper surfaces forbid liquid-glass chips, global border/bg-primary glass leaks, and glass popovers on paper", () => {
  /* Product owner ruling (2026-12-22): liquid glass sits only on wood planks/rail
     and explicit floating OS chrome — never on paper surfaces. PR #3917 once
     accidentally pruned the `.app-shared-chip` paper override, reverting every
     paper status chip (`待评审`, PR status, counts, meters, tags) to white glass
     capsules with drop shadows; legacy CSS sweeps also leaked glass blur/shadow
     onto `.rounded-{md,lg}.border`, `.bg-primary`, `.app-details` fields, and
     `.bg-popover` menus over paper. */
  const globalsSrc = strippedOfComments(tree.readRelative("app/globals.css"));
  const materialsSrc = strippedOfComments(tree.readRelative("app/themes/materials.css"));

  // 1. Paper-chip rules must survive every CSS prune/consolidation pass.
  assert.match(
    globalsSrc,
    /\.app-shared-chip(?:\.app-shared-chip){8}:not\(:is\(\.app-rail,\s*\.app-material-wood-panel,\s*\.app-message-surface-space-setup\)\s*\*\)\s*\{[^}]*app-flat-control-recipe/u,
    "globals.css must flatten non-wood .app-shared-chip tags/status chips/counts onto paper with app-flat-control-recipe",
  );
  assert.match(
    globalsSrc,
    /\.app-shared-chip(?:\.app-shared-chip){8}:not\(:is\(\.app-rail,\s*\.app-material-wood-panel,\s*\.app-message-surface-space-setup\)\s*\*\):not\(\.app-overflow-count\)\s*\{[^}]*border-radius:\s*0\.375rem\s*!important/u,
    "globals.css must keep non-wood .app-shared-chip as 6px rounded paper rectangles (not 999px glass pills)",
  );
  assert.match(
    globalsSrc,
    /\.app-shared-chip(?:\.app-shared-chip){8}:not\(:is\(\.app-rail,\s*\.app-material-wood-panel,\s*\.app-message-surface-space-setup\)\s*\*\)\s*>\s*\.app-usage-meter-fill\s*\{[^}]*opacity:\s*0\.38/u,
    "globals.css must soften usage meter fills on paper chips",
  );
  assert.match(
    globalsSrc,
    /\.app-shared-chip(?:\.app-shared-chip){8}:not\(:is\(\.app-rail,\s*\.app-material-wood-panel,\s*\.app-message-surface-space-setup\)\s*\*\)\s+\.text-white\s*\{[^}]*color:\s*inherit\s*!important/u,
    "globals.css must keep usage meter chip text dark ink on paper",
  );

  // 2. Global CSS must not inject glass blur/shadows onto generic paper borders, bg-primary, details fields, or bg-popover.
  assert.doesNotMatch(
    globalsSrc,
    /\.xmatrix-app\s*:is\([^)]*\.rounded-lg\.border[^)]*\)\s*\{[^}]*app-glass-filter-recipe/u,
    "globals.css must not globally paint .rounded-lg.border / .rounded-md.border / section.border as glass",
  );
  assert.doesNotMatch(
    globalsSrc,
    /\.xmatrix-app\s*:is\(\.bg-primary:not\(\.identity-avatar-face\),/u,
    "globals.css must not turn non-rail .bg-primary elements on paper into translucent glass",
  );
  assert.doesNotMatch(
    materialsSrc,
    /:is\(\.app-tool-surface,\s*\.app-details\)\s*:is\(input[^{]*\{[^}]*backdrop-filter:\s*blur\(/u,
    "materials.css must not apply backdrop-filter blur or glass trough shadows to .app-details / .app-tool-surface inputs",
  );
  assert.doesNotMatch(
    materialsSrc,
    /\.xmatrix-app\s+\.bg-popover[^{]*\{[^}]*blur\(10px\)/u,
    "materials.css must not apply frosted blur(10px) glass to .bg-popover",
  );

  // 3. Paper components must not compose LiquidGlass* or backdrop-blur on paper.
  const paperComponentGuards = [
    { file: /mention-invocation-chip\.tsx$/, forbidden: /\bLiquidGlass(?:Card|Pill|Surface)\b/u, label: "InvocationPopoverFrame" },
    { file: /workspace-admin-views\.tsx$/, forbidden: /\bLiquidGlass(?:Card|Pill|Surface)\b/u, label: "EmptyToolState" },
    { file: /channel-subscriptions-block\.tsx$/, forbidden: /\bLiquidGlass(?:Card|Pill|Surface)\b/u, label: "ChannelSubscriptionsBlock" },
    { file: /workspace-channel-sidebar\.tsx$/, forbidden: /\bLiquidGlass(?:Card|Pill|Surface)\b/u, label: "Sidebar SpaceSwitcher & ChannelRow" },
    { file: /page-chrome\.tsx$/, forbidden: /\bLiquidGlassPill\b/u, label: "PageChangeMark" },
    { file: /segmented-tabs\.tsx$/, forbidden: /backdrop-filter:var\(--app-glass-filter\)/u, label: "SegmentedTabs" },
    { file: /flow-history-view\.tsx$/, forbidden: /\bbackdrop-blur(?!-none\b)/u, label: "FlowHistoryView" },
  ];
  for (const guard of paperComponentGuards) {
    const matches = tree.files(guard.file);
    assert.equal(matches.length, 1, `expected ${guard.file}`);
    const src = strippedOfComments(tree.read(matches[0]));
    assert.doesNotMatch(src, guard.forbidden, `${guard.label} sits on paper and must not render liquid glass or backdrop blur`);
  }
});
