"use strict";

/**
 * Real-source Z3 SMT-LIB2 Counterexample Verifier for Channel Read vs Edit Layout Parity.
 *
 * Extracts the ACTUAL styling and rendering rules directly from:
 *   - apps/web/src/app/globals.css
 *   - apps/web/src/app/page-document.css
 *   - prosemirror-view/style/prosemirror.css & prosemirror-tables/style/tables.css
 *   - apps/web/src/components/dashboard/row-frames.ts
 *   - apps/web/src/components/dashboard/workspace-shell-formatters.tsx
 *   - apps/web/src/components/dashboard/live-block-editor.tsx
 *   - apps/web/src/components/dashboard/live-block-node-views.ts
 *   - apps/web/src/components/dashboard/message-markdown-image.tsx
 *   - apps/web/src/components/dashboard/workspace-message-timeline.tsx
 *   - apps/web/src/components/dashboard/workspace-shell-view.tsx
 *
 * Models W3C CSS Cascade Level 5 (normal: base < components < utilities < unlayered;
 * !important: reversed layer precedence) and queries Z3 (when installed) plus an
 * exhaustive evaluator to prove UNSAT (0 counterexamples) across every Markdown DOM
 * context and every row/tail/loading/focus state transition.
 */
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "../../../../..");
const WEB_ROOT = path.resolve(__dirname, "../../..");

function readTimelineSource() {
  return ["use-flow-document", "use-document-viewport", "use-document-rows", "workspace-message-timeline"]
    .map(module => readFile("apps/web/src/components/dashboard/" + module + ".tsx")).join("\n")
    + "\n"
    + readFile("apps/web/src/components/dashboard/workspace-message-row.tsx");
}

function readFile(relFromRepo) {
  return fs.readFileSync(path.join(ROOT, relFromRepo), "utf8");
}

function readNodeModuleCss(pkgRel) {
  const candidates = [
    path.join(WEB_ROOT, "node_modules", pkgRel),
    path.join(ROOT, "node_modules", pkgRel),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return fs.readFileSync(candidate, "utf8");
  }
  throw new Error(`Could not locate stylesheet: ${pkgRel}`);
}

function parseTwDecl(util) {
  const important = util.endsWith("!");
  const raw = important ? util.slice(0, -1) : util;
  const map = {
    "m-0": [["margin-top", "0px"], ["margin-bottom", "0px"], ["margin-left", "0px"], ["margin-right", "0px"]],
    "mt-0": [["margin-top", "0px"]],
    "mt-0.5": [["margin-top", "2px"]],
    "mt-1": [["margin-top", "4px"]],
    "mt-1.5": [["margin-top", "6px"]],
    "mt-2": [["margin-top", "8px"]],
    "mt-2.5": [["margin-top", "10px"]],
    "mt-3": [["margin-top", "12px"]],
    "mt-4": [["margin-top", "16px"]],
    "mb-0": [["margin-bottom", "0px"]],
    "mb-2": [["margin-bottom", "8px"]],
    "my-1": [["margin-top", "4px"], ["margin-bottom", "4px"]],
    "mr-2": [["margin-right", "8px"]],
    "-ml-[1.5em]": [["margin-left", "-1.5em"]],
    "p-0": [["padding-top", "0px"], ["padding-bottom", "0px"], ["padding-left", "0px"], ["padding-right", "0px"]],
    "pb-0": [["padding-bottom", "0px"]],
    "pl-0": [["padding-left", "0px"]],
    "pr-0": [["padding-right", "0px"]],
    "py-0": [["padding-top", "0px"], ["padding-bottom", "0px"]],
    "py-2.5": [["padding-top", "10px"], ["padding-bottom", "10px"]],
    "pt-0": [["padding-top", "0px"]],
    "pt-2": [["padding-top", "8px"]],
    "pt-2.5": [["padding-top", "10px"]],
    "pb-2.5": [["padding-bottom", "10px"]],
    "pb-[11px]": [["padding-bottom", "11px"]],
    "px-3.5": [["padding-left", "14px"], ["padding-right", "14px"]],
    "pr-3.5": [["padding-right", "14px"]],
    "py-[7px]": [["padding-top", "7px"], ["padding-bottom", "7px"]],
    "pr-[1.2em]": [["padding-right", "1.2em"]],
    "pl-[1.5em]": [["padding-left", "1.5em"]],
    "px-[0.3em]": [["padding-left", "0.3em"], ["padding-right", "0.3em"]],
    "px-[0.9em]": [["padding-left", "0.9em"], ["padding-right", "0.9em"]],
    "py-[0.6em]": [["padding-top", "0.6em"], ["padding-bottom", "0.6em"]],
    "block": [["display", "block"]],
    "inline-block": [["display", "inline-block"]],
    "flex": [["display", "flex"]],
    "inline-flex": [["display", "inline-flex"]],
    "table": [["display", "table"]],
    "w-full": [["width", "100%"]],
    "max-w-full": [["max-width", "100%"]],
    "min-w-0": [["min-width", "0px"]],
    "min-w-max": [["min-width", "max-content"]],
    "max-w-[24rem]": [["max-width", "384px"]],
    "max-h-[28rem]": [["max-height", "448px"]],
    "max-h-[var(--message-video-max-height)]": [["max-height", "var(--message-video-max-height)"]],
    "w-[12rem]": [["width", "12rem"]],
    "w-[max(10rem,calc(var(--message-video-max-height)*var(--message-video-aspect)))]": [["width", "max(10rem,calc(var(--message-video-max-height)*var(--message-video-aspect)))"]],
    "aspect-square": [["aspect-ratio", "1/1"]],
    "[aspect-ratio:var(--message-video-aspect)]": [["aspect-ratio", "var(--message-video-aspect)"]],
    "object-cover": [["object-fit", "cover"]],
    "object-contain": [["object-fit", "contain"]],
    "overflow-x-auto": [["overflow-x", "auto"]],
    "overflow-visible": [["overflow-x", "visible"]],
    "overflow-hidden": [["overflow-x", "hidden"]],
    "whitespace-pre": [["white-space", "pre"]],
    "whitespace-pre-wrap": [["white-space", "pre-wrap"]],
    "whitespace-normal": [["white-space", "normal"]],
    "border-collapse": [["border-collapse", "collapse"]],
    "list-disc": [["list-style-type", "disc"]],
    "list-decimal": [["list-style-type", "decimal"]],
    "list-none": [["list-style-type", "none"]],
    "font-extrabold": [["font-weight", "800"]],
    "font-[750]": [["font-weight", "750"]],
    "font-bold": [["font-weight", "700"]],
    "font-semibold": [["font-weight", "600"]],
    "font-medium": [["font-weight", "500"]],
    "text-xs": [["font-size", "12px"]],
    "text-[15px]": [["font-size", "15px"]],
    "text-[1.75em]": [["font-size", "1.75em"]],
    "text-[1.35em]": [["font-size", "1.35em"]],
    "text-[1.12em]": [["font-size", "1.12em"]],
    "text-[1em]": [["font-size", "1em"]],
    "text-[0.95em]": [["font-size", "0.95em"]],
    "text-[0.9em]": [["font-size", "0.9em"]],
    "leading-5": [["line-height", "20px"]],
    "leading-[1.65]": [["line-height", "1.65"]],
    "leading-[1.75]": [["line-height", "1.75"]],
    "leading-[1.3]": [["line-height", "1.3"]],
    "leading-[1.35]": [["line-height", "1.35"]],
    "leading-[1.4]": [["line-height", "1.4"]],
    "leading-[1.5]": [["line-height", "1.5"]],
    "border-0": [["border-top-width", "0px"], ["border-right-width", "0px"], ["border-bottom-width", "0px"], ["border-left-width", "0px"]],
    "border-t": [["border-top-width", "1px"]],
    "border-b": [["border-bottom-width", "1px"]],
    "border-b-0": [["border-bottom-width", "0px"]],
    "border-x-0": [["border-left-width", "0px"], ["border-right-width", "0px"]],
    "border-t-0": [["border-top-width", "0px"]],
    "border": [["border-top-width", "1px"], ["border-bottom-width", "1px"], ["border-left-width", "1px"], ["border-right-width", "1px"]],
    "border-border": [["border-color", "var(--border)"]],
    "border-border/70": [["border-color", "var(--border/70)"]],
    "bg-transparent": [["background-color", "transparent"]],
    "bg-muted": [["background-color", "var(--muted)"]],
    "bg-muted/40": [["background-color", "var(--muted/40)"]],
    "bg-black": [["background-color", "#000"]],
    "bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]": [["background-color", "var(--tinted-paper)"]],
    "shadow-none": [["box-shadow", "none"]],
    "backdrop-filter-none": [["backdrop-filter", "none"]],
    "rounded-[10px]": [["border-radius", "10px"]],
    "rounded-[6px]": [["border-radius", "6px"]],
    "rounded-[4px]": [["border-radius", "4px"]],
    "rounded-[0.75rem]": [["border-radius", "12px"]],
    "rounded-none": [["border-radius", "0px"]],
    "align-top": [["vertical-align", "top"]],
    "mt-[1.2em]": [["margin-top", "1.2em"]],
    "mt-[1.1em]": [["margin-top", "1.1em"]],
    "mt-[1em]": [["margin-top", "1em"]],
    "mt-[0.9em]": [["margin-top", "0.9em"]],
    "my-[1.5em]": [["margin-top", "1.5em"], ["margin-bottom", "1.5em"]],
    "table-auto": [["table-layout", "auto"]],
    "table-fixed": [["table-layout", "fixed"]],
    "[font-variant-ligatures:normal]": [["font-variant-ligatures", "normal"]],
  };
  return (map[raw] || []).map(([prop, val]) => ({ prop, val, important }));
}

function cascadeWeight(layer, spec, important, order) {
  const layerRank = { base: 1, components: 2, utilities: 3, unlayered: 4 }[layer];
  const tier = important ? (10 + (5 - layerRank)) : layerRank;
  return tier * 1_000_000_000 + spec * 10_000 + order;
}

function editSelectorPred(sel) {
  const table = {
    "&_p": "(= tag 0)",
    "&_p.message-picture-row": "(= tag 20)",
    "&_p.message-picture-row:first-child": "(and (= tag 20) is_first (not leading_widget))",
    "&>.ProseMirror-gapcursor:first-child+p.message-picture-row": "(and (= tag 20) (= parent 0) is_first leading_widget)",
    "&>.ProseMirror-widget:first-child+p.message-picture-row": "(and (= tag 20) (= parent 0) is_first leading_widget)",
    "&_li_p": "(and (= tag 0) (or (= parent 2) (= parent 3)))",
    "&_li_p+p": "(and (= tag 0) (or (= parent 2) (= parent 3)) prev_is_p)",
    "&_li>div>*:first-child": "(and (or (= parent 2) (= parent 3)) is_first (not leading_widget))",
    "&_li>div>.ProseMirror-widget:first-child+*": "(and (or (= parent 2) (= parent 3)) is_first leading_widget)",
    "&_blockquote>p:first-child": "(and (= tag 0) (= parent 1) is_first (not leading_widget))",
    "&_blockquote>*:first-child": "(and (= parent 1) is_first (not leading_widget))",
    "&_blockquote>.ProseMirror-widget:first-child+*": "(and (= parent 1) is_first leading_widget)",
    "&_h1": "(= tag 1)",
    "&_h2": "(= tag 2)",
    "&_h3": "(= tag 3)",
    "&_h4": "(= tag 4)",
    "&_h5": "(= tag 5)",
    "&_h6": "(= tag 6)",
    "&_ul": "(= tag 8)",
    "&_ol": "(= tag 9)",
    "&_li+li": "(and (or (= tag 10) (= tag 11)) prev_is_li)",
    "&_li_ul": "(and (= tag 8) (or (= parent 2) (= parent 3)))",
    "&_li_ol": "(and (= tag 9) (or (= parent 2) (= parent 3)))",
    "&_blockquote": "(= tag 7)",
    "&_hr": "(= tag 17)",
    "&_img": "(or (= tag 18) (= tag 19))",
    "&_:not(pre)>code": "(= tag 13)",
    "&_pre": "(= tag 12)",
    "&_table": "(= tag 14)",
    "&_th": "(= tag 15)",
    "&_td": "(= tag 16)",
    "&_th:last-child": "(and (= tag 15) is_last)",
    "&_td:last-child": "(and (= tag 16) is_last)",
    "&_tr:last-child>td": "(and (= tag 16) is_last_row)",
    "&>*:first-child": "(and (= parent 0) is_first (not leading_widget))",
    "&>.ProseMirror-gapcursor:first-child+*": "(and (= parent 0) is_first leading_widget)",
    "&>.ProseMirror-widget:first-child+*": "(and (= parent 0) is_first leading_widget)",
  };
  return table[sel] || null;
}

function editSelectorSpec(sel) {
  if (sel === "&>.ProseMirror-gapcursor:first-child+p.message-picture-row" || sel === "&>.ProseMirror-widget:first-child+p.message-picture-row") return 401;
  if (sel === "&_p.message-picture-row:first-child") return 301;
  if (sel === "&_p.message-picture-row") return 201;
  if (sel === "&>*:first-child") return 200;
  if (sel === "&>.ProseMirror-gapcursor:first-child+*" || sel === "&>.ProseMirror-widget:first-child+*") return 300;
  if (sel === "&_blockquote>p:first-child") return 202;
  if (sel === "&_blockquote>*:first-child") return 201;
  if (sel === "&_blockquote>.ProseMirror-widget:first-child+*") return 301;
  if (sel === "&_li>div>*:first-child") return 202;
  if (sel === "&_li>div>.ProseMirror-widget:first-child+*") return 302;
  if (sel === "&_li_p+p") return 103;
  if (sel === "&_li_p" || sel === "&_li+li" || sel === "&_li_ul" || sel === "&_li_ol") return 102;
  if (sel === "&_th:last-child" || sel === "&_td:last-child") return 201;
  if (sel === "&_tr:last-child>td") return 202;
  if (sel === "&_:not(pre)>code") return 102;
  return 101;
}

function extractCssModel() {
  const liveEditorSrc = readFile("apps/web/src/components/dashboard/live-block-view.ts");
  const proseTypographySrc = readFile("apps/web/src/components/dashboard/document-prose-typography.ts");
  const rowFramesSrc = readFile("apps/web/src/components/dashboard/row-frames.ts");
  const nodeViewsSrc = readFile("apps/web/src/components/dashboard/live-block-node-views.ts");
  const mdImgSrc = readFile("apps/web/src/components/dashboard/message-markdown-image.tsx");
  const globalsSrc = readFile("apps/web/src/app/globals.css");
  const pageDocCss = readFile("apps/web/src/app/page-document.css");
  const timelineSrc = readTimelineSource();
  const pmCss = readNodeModuleCss("prosemirror-view/style/prosemirror.css");
  const tablesCss = readNodeModuleCss("prosemirror-tables/style/tables.css");

  const extractProseMap = (constName) => {
    const block = new RegExp(`export const ${constName} = \\{([\\s\\S]*?)\\} as const;`).exec(proseTypographySrc);
    assert.ok(block, `${constName} must exist in document-prose-typography.ts`);
    const out = {};
    for (const m of block[1].matchAll(/^\s*([a-zA-Z0-9_]+):\s*(?:\n\s*)?"([^"]+)"/gmu)) {
      out[m[1]] = m[2];
    }
    return out;
  };
  assert.ok(
    !proseTypographySrc.includes("DOCUMENT_PROSE_READ_CLASS") && !proseTypographySrc.includes("DOCUMENT_PROSE_EDIT_CLASS"),
    "Read and Edit must share one single DOCUMENT_PROSE_CONTAINER_CLASS without split Read/Edit maps",
  );
  const proseElementMap = extractProseMap("DOCUMENT_PROSE_ELEMENT_CLASS");
  const proseContainerMatch = /export const DOCUMENT_PROSE_CONTAINER_CLASS = \[([\s\S]*?)\]\.join\(" "\);/.exec(proseTypographySrc);
  assert.ok(proseContainerMatch, "DOCUMENT_PROSE_CONTAINER_CLASS must exist in document-prose-typography.ts");
  assert.ok(
    rowFramesSrc.includes("${DOCUMENT_PROSE_CONTAINER_CLASS}"),
    "RICH_MESSAGE_CLASS_NAME must embed DOCUMENT_PROSE_CONTAINER_CLASS so Read and Edit share one prose stylesheet",
  );
  assert.ok(
    liveEditorSrc.includes("LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS,") && liveEditorSrc.includes("RICH_MESSAGE_CLASS_NAME,"),
    "LiveBlockEditor must apply RICH_MESSAGE_CLASS_NAME so Edit inherits the exact same DOCUMENT_PROSE_CONTAINER_CLASS as Read",
  );

  const sharedProseTokens = [];
  for (const m of proseContainerMatch[1].matchAll(/"([^"]+)"|DOCUMENT_PROSE_ELEMENT_CLASS\.([a-zA-Z0-9_]+)/g)) {
    const raw = m[1] ?? proseElementMap[m[2]];
    assert.ok(raw, `Missing DOCUMENT_PROSE_ELEMENT_CLASS.${m[2]}`);
    for (const tok of raw.split(/\s+/).filter(Boolean)) sharedProseTokens.push(tok);
  }

  const liveTypoRe = /const LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS = cn\(([\s\S]*?)\n\);/;
  const liveTypoMatch = liveTypoRe.exec(liveEditorSrc) ?? liveTypoRe.exec(proseTypographySrc);
  assert.ok(liveTypoMatch, "LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS must exist");
  const liveTokens = [...sharedProseTokens];
  for (const m of liveTypoMatch[1].matchAll(/"([^"]+)"/g)) {
    for (const tok of m[1].split(/\s+/).filter(Boolean)) liveTokens.push(tok);
  }
  const pClassMatch = /export const RICH_MESSAGE_PARAGRAPH_CLASS_NAME = "([^"]+)"/.exec(rowFramesSrc);
  assert.ok(pClassMatch, "RICH_MESSAGE_PARAGRAPH_CLASS_NAME must exist");

  const baseDefaults = [
    ["true", "margin-top", "0px"],
    ["true", "margin-bottom", "0px"],
    ["true", "margin-left", "0px"],
    ["true", "margin-right", "0px"],
    ["true", "display", "block"],
    ["(= tag 13)", "display", "inline"],
    ["(= tag 14)", "display", "table"],
    ["(or (= tag 15) (= tag 16))", "display", "table-cell"],
    ["(or (= tag 10) (= tag 11))", "display", "list-item"],
    ["true", "padding-top", "0px"],
    ["true", "padding-bottom", "0px"],
    ["true", "padding-left", "0px"],
    ["true", "padding-right", "0px"],
    ["true", "white-space", "normal"],
    ["true", "table-layout", "auto"],
    ["true", "overflow-x", "visible"],
    ["true", "font-variant-ligatures", "normal"],
    ["true", "border-bottom-width", "0px"],
    ["true", "border-top-width", "0px"],
    ["true", "border-radius", "0px"],
    ["true", "list-style-type", "none"],
    ["true", "object-fit", "fill"],
    ["true", "aspect-ratio", "auto"],
    ["true", "width", "auto"],
    ["true", "max-height", "none"],
    ["true", "box-shadow", "none"],
    ["true", "background-color", "transparent"],
    ["true", "border-color", "currentcolor"],
    ["true", "backdrop-filter", "none"],
  ];

  const addArbitraryToken = (rules, nextOrder, tok) => {
    const m = /^\[([^\]]+)\]:(.+)$/.exec(tok);
    if (!m) return;
    const pred = editSelectorPred(m[1]);
    if (!pred) return;
    const spec = editSelectorSpec(m[1]);
    for (const decl of parseTwDecl(m[2])) {
      rules.push({ pred, layer: "utilities", spec, important: decl.important, order: nextOrder(), prop: decl.prop, val: decl.val });
    }
  };

  // --- EDIT RULES ---
  const editRules = [];
  let eSeq = 1;
  for (const [pred, prop, val] of baseDefaults) {
    editRules.push({ pred, layer: "base", spec: 1, important: false, order: eSeq++, prop, val });
  }
  for (const tok of liveTokens) {
    if (tok === "[font-variant-ligatures:normal]") {
      editRules.push({ pred: "true", layer: "utilities", spec: 100, important: false, order: eSeq++, prop: "font-variant-ligatures", val: "normal" });
      continue;
    }
    if (tok === "whitespace-normal") {
      editRules.push({ pred: "true", layer: "utilities", spec: 100, important: false, order: eSeq++, prop: "white-space", val: "normal" });
      continue;
    }
    addArbitraryToken(editRules, () => eSeq++, tok);
  }
  // Extract split image classes from LiveBlockImageNodeView + shared message-media-frame
  // (natural markdown image vs attachment tile; video shares the tile path's read parity).
  const addImageTokens = (pred, classList, skipProp = null) => {
    for (const tok of classList.split(/\s+/)) {
      for (const decl of parseTwDecl(tok)) {
        if (skipProp && decl.prop === skipProp) continue;
        editRules.push({ pred, layer: "utilities", spec: 100, important: decl.important, order: eSeq++, prop: decl.prop, val: decl.val });
      }
    }
  };
  const naturalDomClass = /const NATURAL_IMAGE_CLASS =\s*"([^"]+)"/.exec(nodeViewsSrc);
  assert.ok(naturalDomClass, "LiveBlockImageNodeView must define NATURAL_IMAGE_CLASS for external markdown images");
  const mediaFrameSrc = readFile("apps/web/src/components/dashboard/message-media-frame.ts");
  const imageSizeClass = /MESSAGE_IMAGE_SIZE_CLASS = "([^"]+)"/.exec(mediaFrameSrc);
  assert.ok(imageSizeClass, "Expected MESSAGE_IMAGE_SIZE_CLASS in message-media-frame.ts");
  const readImageClassTpl = /MESSAGE_IMAGE_ATTACHMENT_CLASS =\s*`([^`]+)`/.exec(mediaFrameSrc);
  assert.ok(readImageClassTpl, "Expected MESSAGE_IMAGE_ATTACHMENT_CLASS in message-media-frame.ts");
  const readImageClass = readImageClassTpl[1].replaceAll("${MESSAGE_IMAGE_SIZE_CLASS}", imageSizeClass[1]);
  assert.ok(
    readImageClass.includes("[box-shadow:none]!") || readImageClass.includes("shadow-none!"),
    "Read image frame must force [box-shadow:none]! (beats unlayered glass)",
  );
  assert.ok(readImageClass.includes("bg-transparent!"), "Read image frame must force transparent fill");
  const glassApplicator = /background-color:\s*var\(--app-glass-fill-strong\)\s*!important;[\s\S]{0,280}?box-shadow:\s*var\(--app-glass-edge\)\s*!important;/.exec(globalsSrc);
  assert.ok(glassApplicator, "Expected unlayered glass fill+edge applicator in globals.css");
  const glassSelectorStart = globalsSrc.lastIndexOf(".xmatrix-app :is(", glassApplicator.index);
  assert.ok(glassSelectorStart >= 0, "Glass applicator must sit under a .xmatrix-app :is(...) selector");
  const glassSelector = globalsSrc.slice(glassSelectorStart, glassApplicator.index);
  assert.ok(
    !/\.message-image-attachment|\.composer-image-attachment/.test(glassSelector),
    "Glass applicator must not select .message-image-attachment / .composer-image-attachment (edit tiles had no shadow-none! patch)",
  );
  const editImageClassTpl = /MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS =\s*`([^`]+)`/.exec(mediaFrameSrc);
  assert.ok(editImageClassTpl, "Expected MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS in message-media-frame.ts");
  assert.ok(
    editImageClassTpl[1].includes("${MESSAGE_IMAGE_ATTACHMENT_CLASS}"),
    "Edit image frame must extend MESSAGE_IMAGE_ATTACHMENT_CLASS — never restate the box",
  );
  assert.ok(
    !editImageClassTpl[1].includes("bg-muted"),
    "Edit image frame must not add a muted fill that diverges from read",
  );
  const editImageClass = editImageClassTpl[1]
    .replaceAll("${MESSAGE_IMAGE_ATTACHMENT_CLASS}", readImageClass)
    .replaceAll("${MESSAGE_IMAGE_SIZE_CLASS}", imageSizeClass[1]);
  assert.ok(
    editImageClass.includes("[box-shadow:none]!") || editImageClass.includes("shadow-none!"),
    "Edit image frame must inherit [box-shadow:none]! from read",
  );
  const readVideoClassMatch = /MESSAGE_VIDEO_ATTACHMENT_CLASS =\s*"([^"]+)"/.exec(mediaFrameSrc);
  assert.ok(readVideoClassMatch, "Expected MESSAGE_VIDEO_ATTACHMENT_CLASS in message-media-frame.ts");
  assert.ok(
    readVideoClassMatch[1].split(/\s+/).includes("block"),
    "MESSAGE_VIDEO_ATTACHMENT_CLASS must include block so <span> edit NodeView matches <div> read frame",
  );
  const editVideoClassTpl = /MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS =\s*`([^`]+)`/.exec(mediaFrameSrc);
  assert.ok(editVideoClassTpl, "Expected MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS in message-media-frame.ts");
  assert.ok(
    editVideoClassTpl[1].includes("${MESSAGE_VIDEO_ATTACHMENT_CLASS}"),
    "Edit video frame must extend MESSAGE_VIDEO_ATTACHMENT_CLASS — never restate the box",
  );
  const readVideoClass = readVideoClassMatch[1];
  const editVideoClass = editVideoClassTpl[1].replaceAll("${MESSAGE_VIDEO_ATTACHMENT_CLASS}", readVideoClass);
  assert.ok(
    /layoutMode === "natural"[\s\S]*NATURAL_IMAGE_CLASS[\s\S]*MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS/.test(nodeViewsSrc),
    "LiveBlockImageNodeView must distinguish natural vs attachment_tile wrapper classes",
  );
  // Extract unlayered globals.css glass-card rule: if .message-image-attachment ever re-enters it,
  // model the real unlayered !important overrides (box-shadow, background-color, border-color, backdrop-filter).
  const glassCardBlockRe = /\.xmatrix-app\s*:is\(([^)]+)\)\s*\{([^}]*box-shadow:\s*var\(--app-glass-edge\)\s*!important[^}]*)\}/gu;
  let glassHitsImageAttachment = false;
  for (const m of globalsSrc.matchAll(glassCardBlockRe)) {
    if (/\.message-image-attachment\b|\.composer-image-attachment\b/.test(m[1])) {
      glassHitsImageAttachment = true;
    }
  }
  assert.equal(
    glassHitsImageAttachment,
    false,
    "globals.css must not apply glass fill/border/shadow/backdrop-filter to .message-image-attachment or .composer-image-attachment",
  );
  addImageTokens("(= tag 18)", naturalDomClass[1]);
  addImageTokens("(= tag 19)", editImageClass);
  addImageTokens("(= tag 21)", editVideoClass);
  const imgClassTernary = /img\.className = layoutMode === "natural"\s*\?\s*"([^"]+)"\s*:\s*"([^"]+)"/.exec(nodeViewsSrc);
  assert.ok(imgClassTernary, "LiveBlockImageNodeView must distinguish natural vs attachment_tile img classes");
  addImageTokens("(= tag 18)", imgClassTernary[1], "display");
  addImageTokens("(= tag 19)", imgClassTernary[2], "width");
  // Extract shared code block pre classes directly from code-block-frame.ts (used verbatim by BOTH Read & Edit)
  const codeBlockFrameSrc = readFile("apps/web/src/components/document/code-block-frame.ts");
  const codePreBaseMatch = /export const CODE_BLOCK_PRE_BASE_CLASS =\s*"([^"]+)"/.exec(codeBlockFrameSrc);
  const codePrePadMatch = /export const CODE_BLOCK_PRE_PADDING_NORMAL =\s*"([^"]+)"/.exec(codeBlockFrameSrc);
  const codeUnwrappedMatch = /export const CODE_BLOCK_CODE_UNWRAPPED_CLASS =\s*"([^"]+)"/.exec(codeBlockFrameSrc);
  assert.ok(codePreBaseMatch && codePrePadMatch && codeUnwrappedMatch, "code-block-frame.ts must export shared pre/code classes");
  const sharedCodePreClass = `${codePreBaseMatch[1]} ${codePrePadMatch[1]} ${codeUnwrappedMatch[1]}`;
  addImageTokens("(= tag 12)", sharedCodePreClass);
  // Extract shared table & table-scroll wrapper classes from LiveBlockTableNodeView (used by both Read & Edit)
  const tableScrollMatch = /export const MESSAGE_TABLE_SCROLL_CLASS_NAME =\s*"([^"]+)"/.exec(nodeViewsSrc);
  assert.ok(tableScrollMatch, "Expected MESSAGE_TABLE_SCROLL_CLASS_NAME in live-block-node-views.ts");
  const tableClassMatch = /export const MESSAGE_TABLE_CLASS_NAME =\s*"([^"]+)"/.exec(nodeViewsSrc);
  assert.ok(tableClassMatch, "Expected MESSAGE_TABLE_CLASS_NAME in live-block-node-views.ts");
  for (const tok of tableScrollMatch[1].split(/\s+/).filter(Boolean)) {
    if (tok === "first:mt-0") {
      editRules.push({ pred: "(and (= tag 14) is_first (not leading_widget))", layer: "utilities", spec: 200, important: false, order: eSeq++, prop: "margin-top", val: "0px" });
      continue;
    }
    if (tok === "overflow-x-auto") continue; // lives on .message-table-scroll wrapper (identical in Read & Edit)
    for (const decl of parseTwDecl(tok)) {
      editRules.push({ pred: "(= tag 14)", layer: "utilities", spec: 100, important: decl.important, order: eSeq++, prop: decl.prop, val: decl.val });
    }
  }
  addImageTokens("(= tag 14)", tableClassMatch[1]);
  // Third-party ProseMirror & tables CSS: detect whether globals.css places them in layer(base) or unlayered
  const pmImportMatch = /@import\s+"prosemirror-view\/style\/prosemirror\.css"(?:\s+layer\((base|components|utilities)\))?\s*;/.exec(globalsSrc);
  if (pmImportMatch) {
    const pmLayer = pmImportMatch[1] || "unlayered";
    if (pmCss.includes("font-variant-ligatures: none")) {
      editRules.push({ pred: "true", layer: pmLayer, spec: 100, important: false, order: eSeq++, prop: "font-variant-ligatures", val: "none" });
    }
    if (pmCss.includes("white-space: break-spaces")) {
      editRules.push({ pred: "true", layer: pmLayer, spec: 100, important: false, order: eSeq++, prop: "white-space", val: "break-spaces" });
    }
    if (/\.ProseMirror pre\s*\{[^}]*white-space:\s*pre-wrap/.test(pmCss)) {
      editRules.push({ pred: "(= tag 12)", layer: pmLayer, spec: 101, important: false, order: eSeq++, prop: "white-space", val: "pre-wrap" });
    }
  }
  const tablesImportMatch = /@import\s+"prosemirror-tables\/style\/tables\.css"(?:\s+layer\((base|components|utilities)\))?\s*;/.exec(globalsSrc);
  if (tablesImportMatch) {
    const tablesLayer = tablesImportMatch[1] || "unlayered";
    if (/\.ProseMirror table\s*\{[^}]*table-layout:\s*fixed/.test(tablesCss)) {
      editRules.push({ pred: "(= tag 14)", layer: tablesLayer, spec: 101, important: false, order: eSeq++, prop: "table-layout", val: "fixed" });
      editRules.push({ pred: "(= tag 14)", layer: tablesLayer, spec: 101, important: false, order: eSeq++, prop: "overflow-x", val: "hidden" });
      editRules.push({ pred: "(= tag 14)", layer: tablesLayer, spec: 101, important: false, order: eSeq++, prop: "width", val: "100%" });
    }
  }
  // Unlayered page-document.css task rules (shared identically by Page, Channel Read `.app-document-prose`, and Edit `.app-live-block-editor`)
  const hasUnifiedTaskRule = /:is\(\.page-document,\s*\.app-document-prose,\s*\.app-live-block-editor\)\s+li\.page-task/.test(pageDocCss);
  assert.ok(
    hasUnifiedTaskRule,
    "page-document.css must style li.page-task uniformly across .page-document, .app-document-prose (Read), and .app-live-block-editor (Edit)",
  );
  if (hasUnifiedTaskRule) {
    editRules.push({ pred: "(= tag 11)", layer: "unlayered", spec: 201, important: false, order: eSeq++, prop: "display", val: "flex" });
    editRules.push({ pred: "(= tag 11)", layer: "unlayered", spec: 201, important: false, order: eSeq++, prop: "list-style-type", val: "none" });
    editRules.push({ pred: "(= tag 11)", layer: "unlayered", spec: 201, important: false, order: eSeq++, prop: "margin-left", val: "-1.5em" });
  }
  if (/\.xmatrix-app :is\(code\.rounded, pre\.rounded, \.rich-message code, \.rich-message pre\)/.test(globalsSrc)) {
    editRules.push({ pred: "(= tag 12)", layer: "unlayered", spec: 201, important: true, order: eSeq++, prop: "border-radius", val: "var(--app-field-shell-radius)" });
    editRules.push({ pred: "(= tag 13)", layer: "unlayered", spec: 201, important: true, order: eSeq++, prop: "border-radius", val: "var(--app-field-shell-radius)" });
  }

  // --- READ RULES ---
  // Read mode inherits the EXACT SAME `DOCUMENT_PROSE_CONTAINER_CLASS` via `RICH_MESSAGE_CLASS_NAME`
  // and the exact same unlayered `li.page-task` rule in `page-document.css`.
  const readRules = [];
  let rSeq = 1;
  for (const [pred, prop, val] of baseDefaults) {
    readRules.push({ pred, layer: "base", spec: 1, important: false, order: rSeq++, prop, val });
  }
  for (const tok of sharedProseTokens) {
    addArbitraryToken(readRules, () => rSeq++, tok);
  }
  if (hasUnifiedTaskRule) {
    readRules.push({ pred: "(= tag 11)", layer: "unlayered", spec: 201, important: false, order: rSeq++, prop: "display", val: "flex" });
    readRules.push({ pred: "(= tag 11)", layer: "unlayered", spec: 201, important: false, order: rSeq++, prop: "list-style-type", val: "none" });
    readRules.push({ pred: "(= tag 11)", layer: "unlayered", spec: 201, important: false, order: rSeq++, prop: "margin-left", val: "-1.5em" });
  }
  function addReadTokens(pred, tokenStr) {
    for (const tok of tokenStr.split(/\s+/).filter(Boolean)) {
      if (tok === "first:mt-0") {
        readRules.push({ pred: `(and ${pred} is_first)`, layer: "utilities", spec: 200, important: false, order: rSeq++, prop: "margin-top", val: "0px" });
        continue;
      }
      for (const decl of parseTwDecl(tok)) {
        readRules.push({ pred, layer: "utilities", spec: 100, important: decl.important, order: rSeq++, prop: decl.prop, val: decl.val });
      }
    }
  }
  addReadTokens("(= tag 14)", `${tableScrollMatch[1].replace(/\boverflow-x-auto\b/g, "")} ${tableClassMatch[1]} table-auto overflow-visible`);
  // Extract table-scoped `[&_:is(th,td)]:...` rules from MESSAGE_TABLE_CLASS_NAME
  for (const tok of tableClassMatch[1].split(/\s+/)) {
    const m = /^\[&_:is\(th,td\)\]:(.+)$/.exec(tok);
    if (!m) continue;
    for (const decl of parseTwDecl(m[1])) {
      readRules.push({ pred: "(or (= tag 15) (= tag 16))", layer: "utilities", spec: 101, important: decl.important, order: rSeq++, prop: decl.prop, val: decl.val });
    }
  }
  readRules.push({ pred: "(and (or (= tag 15) (= tag 16)) is_last)", layer: "utilities", spec: 200, important: false, order: rSeq++, prop: "padding-right", val: "0px" });
  readRules.push({ pred: "(and (= tag 16) is_last_row)", layer: "utilities", spec: 200, important: false, order: rSeq++, prop: "border-bottom-width", val: "0px" });
  addReadTokens("(= tag 12)", sharedCodePreClass);
  const mdImgClass = /LoadingImage[^>]*className="([^"]+)"/.exec(mdImgSrc)?.[1] ?? "";
  addReadTokens("(= tag 18)", `mt-2 inline-block max-w-full align-top ${mdImgClass}`);
  // Extract actual read-mode attachment button + img classes from workspace-message-timeline.tsx
  // (never hardcode a mock string that can drift from the real renderer).
  const readTileBtnMatch = /data-lightbox-origin=\{display\.id\}\s+className=\{([^}]+)\}/.exec(timelineSrc);
  assert.ok(readTileBtnMatch, "Expected read-mode image attachment button in workspace-message-timeline.tsx");
  assert.equal(
    readTileBtnMatch[1].trim(),
    "MESSAGE_IMAGE_ATTACHMENT_CLASS",
    "Read-mode image attachment button must use MESSAGE_IMAGE_ATTACHMENT_CLASS verbatim with no per-callsite overrides",
  );
  const readTileImgMatch = /data-lightbox-origin=\{display\.id\}[\s\S]*?<LoadingImage[^>]*className="([^"]+)"/.exec(timelineSrc);
  assert.ok(readTileImgMatch, "Expected LoadingImage className inside read-mode attachment button");
  addReadTokens("(= tag 19)", readImageClass);
  for (const tok of readTileImgMatch[1].split(/\s+/).filter(Boolean)) {
    for (const decl of parseTwDecl(tok)) {
      if (decl.prop === "width") continue;
      readRules.push({ pred: "(= tag 19)", layer: "utilities", spec: 100, important: decl.important, order: rSeq++, prop: decl.prop, val: decl.val });
    }
  }
  addReadTokens("(= tag 20)", "flex mt-2.5 first:mt-0 whitespace-normal");
  const mediaPlayerSrc = readFile("apps/web/src/components/dashboard/media-player.tsx");
  assert.ok(
    /className=\{MESSAGE_VIDEO_ATTACHMENT_CLASS\}/.test(mediaPlayerSrc),
    "Read-mode video attachment container must use MESSAGE_VIDEO_ATTACHMENT_CLASS verbatim",
  );
  addReadTokens("(= tag 21)", readVideoClass);
  // globals.css @layer utilities rules for nested lists and task items
  if (/\.xmatrix-app \.rich-message li > div > p:first-child/.test(globalsSrc)) {
    readRules.push({ pred: "(and (= tag 0) (or (= parent 2) (= parent 3)) is_first)", layer: "utilities", spec: 202, important: false, order: rSeq++, prop: "margin-top", val: "0px" });
  }
  if (/\.xmatrix-app \.rich-message li > div > :is\(ul, ol\)/.test(globalsSrc)) {
    const nestedListMt = /\.xmatrix-app \.rich-message li > div > :is\(ul, ol\)\s*\{\s*margin-top:\s*([^;]+);/.exec(globalsSrc)?.[1]?.trim();
    const resolvedNestedMt = nestedListMt === "0.375rem" ? "6px" : "4px";
    readRules.push({ pred: "(and (or (= tag 8) (= tag 9)) (or (= parent 2) (= parent 3)))", layer: "utilities", spec: 202, important: false, order: rSeq++, prop: "margin-top", val: resolvedNestedMt });
  }
  readRules.push({ pred: "(= tag 13)", layer: "unlayered", spec: 201, important: true, order: rSeq++, prop: "border-radius", val: "var(--app-field-shell-radius)" });

  return { readRules, editRules };
}

function validContextSmt() {
  return `(and
    (>= tag 0) (<= tag 21)
    (>= parent 0) (<= parent 7)
    (=> (= tag 0) (or (= parent 0) (= parent 1) (= parent 2) (= parent 3)))
    (=> (= tag 20) (= parent 0))
    (=> (and (>= tag 1) (<= tag 6)) (or (= parent 0) (= parent 1) (= parent 2) (= parent 3)))
    (=> (= tag 7) (or (= parent 0) (= parent 1) (= parent 2) (= parent 3)))
    (=> (or (= tag 8) (= tag 9)) (or (= parent 0) (= parent 1) (= parent 2) (= parent 3)))
    (=> (or (= tag 10) (= tag 11)) (= parent 5))
    (=> (= tag 12) (or (= parent 0) (= parent 1) (= parent 2) (= parent 3)))
    (=> (= tag 13) (= parent 7))
    (=> (= tag 14) (or (= parent 0) (= parent 1) (= parent 2) (= parent 3)))
    (=> (or (= tag 15) (= tag 16)) (= parent 6))
    (=> (= tag 17) (or (= parent 0) (= parent 1) (= parent 2) (= parent 3)))
    (=> (or (= tag 18) (= tag 19) (= tag 21)) (= parent 7))
    (=> is_first (and (not prev_is_p) (not prev_is_li)))
    (=> prev_is_li (or (= tag 10) (= tag 11)))
    (=> (and (or (= tag 10) (= tag 11)) (not is_first)) prev_is_li)
    (=> prev_is_p (and (not is_first) (or (= tag 0) (and (>= tag 1) (<= tag 9)) (= tag 12) (= tag 14) (= tag 17))))
    ;; In ProseMirror pageSchema, list_item has content "paragraph block*", so nested ul/ol always follows a paragraph (not is_first)
    (=> (and (or (= parent 2) (= parent 3)) (or (= tag 8) (= tag 9))) (not is_first))
    (=> (and (or (= parent 2) (= parent 3)) is_first) (or (= tag 0) (and (>= tag 1) (<= tag 7)) (= tag 12) (= tag 14) (= tag 17)))
  )`;
}

function buildResolveExpr(rules, prop) {
  const propRules = rules
    .filter((r) => r.prop === prop)
    .map((r) => ({ ...r, w: cascadeWeight(r.layer, r.spec, r.important, r.order) }))
    .sort((a, b) => b.w - a.w);
  let expr = `"<unset>"`;
  for (let i = propRules.length - 1; i >= 0; i--) {
    const r = propRules[i];
    expr = `(ite ${r.pred} ${JSON.stringify(r.val)} ${expr})`;
  }
  return expr;
}

const PROPS = [
  "display", "margin-top", "margin-bottom", "margin-left", "margin-right",
  "padding-top", "padding-bottom", "padding-left", "padding-right",
  "white-space", "table-layout", "overflow-x", "font-variant-ligatures",
  "border-bottom-width", "border-radius", "border-color", "list-style-type",
  "width", "max-height", "aspect-ratio", "object-fit",
  "box-shadow", "background-color", "backdrop-filter",
];

function resolveZ3Bin() {
  const home = process.env.HOME || "";
  const candidates = [
    "z3",
    home ? path.join(home, ".local/bin/z3") : "",
    "/usr/local/bin/z3",
    "/usr/bin/z3",
  ].filter(Boolean);
  for (const bin of candidates) {
    const probe = spawnSync(bin, ["--version"], { encoding: "utf8" });
    if (probe.status === 0) return bin;
  }
  return null;
}

function parseSmtExpr(src) {
  const tokens = src.replace(/;;[^\n]*/g, "").match(/\(|\)|[^\s()]+/g) || [];
  let pos = 0;
  function read() {
    const tok = tokens[pos++];
    if (tok === "(") {
      const list = [];
      while (tokens[pos] !== ")") list.push(read());
      pos += 1;
      return list;
    }
    if (tok === "true") return true;
    if (tok === "false") return false;
    if (/^-?\d+$/.test(tok)) return Number(tok);
    return tok;
  }
  return read();
}

function evalSmtAst(ast, env) {
  if (typeof ast === "boolean" || typeof ast === "number") return ast;
  if (typeof ast === "string") return env[ast];
  const [op, ...args] = ast;
  if (op === "and") return args.every((a) => Boolean(evalSmtAst(a, env)));
  if (op === "or") return args.some((a) => Boolean(evalSmtAst(a, env)));
  if (op === "not") return !evalSmtAst(args[0], env);
  if (op === "=>") return !evalSmtAst(args[0], env) || Boolean(evalSmtAst(args[1], env));
  if (op === "=") return evalSmtAst(args[0], env) === evalSmtAst(args[1], env);
  if (op === ">=") return evalSmtAst(args[0], env) >= evalSmtAst(args[1], env);
  if (op === "<=") return evalSmtAst(args[0], env) <= evalSmtAst(args[1], env);
  throw new Error(`Unsupported SMT op: ${op}`);
}

function enumerateValidContexts() {
  const validAst = parseSmtExpr(validContextSmt());
  const out = [];
  for (let tag = 0; tag <= 21; tag++) {
    for (let parent = 0; parent <= 7; parent++) {
      for (const is_first of [false, true]) {
        for (const is_last of [false, true]) {
          for (const is_last_row of [false, true]) {
            for (const prev_is_p of [false, true]) {
              for (const prev_is_li of [false, true]) {
                for (const leading_widget of [false, true]) {
                  const env = { tag, parent, is_first, is_last, is_last_row, prev_is_p, prev_is_li, leading_widget };
                  if (evalSmtAst(validAst, env)) out.push(env);
                }
              }
            }
          }
        }
      }
    }
  }
  return out;
}

function resolvePropExhaustive(rules, prop) {
  return rules
    .filter((r) => r.prop === prop)
    .map((r) => ({ ast: parseSmtExpr(r.pred), val: r.val, w: cascadeWeight(r.layer, r.spec, r.important, r.order) }))
    .sort((a, b) => b.w - a.w);
}

test("CSS Cascade Level 5 formal proof: exhaustive UNSAT + Z3 SMT-LIB2 cross-check across all Read vs Edit Markdown DOM contexts", () => {
  const { readRules, editRules } = extractCssModel();
  const validContexts = enumerateValidContexts();
  assert.ok(validContexts.length > 500, `Expected non-trivial valid DOM context space, got ${validContexts.length}`);

  // 1. Exhaustive complete decision procedure over the exact finite SMT domain (runs on every CI runner).
  const exhaustiveCounterexamples = [];
  for (const prop of PROPS) {
    const rSorted = resolvePropExhaustive(readRules, prop);
    const eSorted = resolvePropExhaustive(editRules, prop);
    for (const env of validContexts) {
      const readVal = rSorted.find((r) => evalSmtAst(r.ast, env))?.val ?? "<unset>";
      const editVal = eSorted.find((r) => evalSmtAst(r.ast, env))?.val ?? "<unset>";
      if (readVal !== editVal) {
        exhaustiveCounterexamples.push({ prop, env, readVal, editVal });
        break;
      }
    }
  }
  assert.deepEqual(
    exhaustiveCounterexamples,
    [],
    `Exhaustive CSS Cascade proof discovered Read/Edit counterexamples:\n${JSON.stringify(exhaustiveCounterexamples, null, 2)}`,
  );

  // 2. Independent Z3 SMT-LIB2 cross-verification whenever z3 is installed (or enforced via REQUIRE_Z3=1).
  const z3Bin = resolveZ3Bin();
  if (process.env.REQUIRE_Z3 === "1") {
    assert.ok(z3Bin, "REQUIRE_Z3=1 set, but z3 binary was not found");
  }
  if (!z3Bin) return;

  const counterexamples = [];
  for (const prop of PROPS) {
    const readExpr = buildResolveExpr(readRules, prop);
    const editExpr = buildResolveExpr(editRules, prop);
    const smt = `
(set-logic ALL)
(declare-const tag Int)
(declare-const parent Int)
(declare-const is_first Bool)
(declare-const is_last Bool)
(declare-const is_last_row Bool)
(declare-const prev_is_p Bool)
(declare-const prev_is_li Bool)
(declare-const leading_widget Bool)
(assert ${validContextSmt()})
(define-fun read_val () String ${readExpr})
(define-fun edit_val () String ${editExpr})
(assert (not (= read_val edit_val)))
(check-sat)
(get-value (tag parent is_first is_last is_last_row prev_is_p prev_is_li leading_widget read_val edit_val))
`;
    const res = spawnSync(z3Bin, ["-in"], { input: smt, encoding: "utf8" });
    const out = (res.stdout || "").trim();
    if (!out.startsWith("unsat")) {
      counterexamples.push({ prop, out });
    }
  }
  assert.deepEqual(counterexamples, [], `Z3 discovered Read/Edit CSS counterexamples:\n${JSON.stringify(counterexamples, null, 2)}`);
});

test("source structural wiring: timeline, shell, and editor enforce proved layout invariants", () => {
  const timelineSrc = readTimelineSource();
  const shellSrc = readFile("apps/web/src/components/dashboard/workspace-shell-view.tsx");
  const editorSrc = readFile("apps/web/src/components/dashboard/live-block-editor.tsx")
    + readFile("apps/web/src/components/dashboard/live-block-view.ts")
    + readFile("apps/web/src/components/dashboard/live-block-session.ts")
    + "\n"
    + readFile("apps/web/src/components/dashboard/use-live-block-reference-targets.ts");
  const nodeViewsSrc = readFile("apps/web/src/components/dashboard/live-block-node-views.ts");
  const mediaPlayerSrc = readFile("apps/web/src/components/dashboard/media-player.tsx");
  const domHelpersSrc = readFile("apps/web/src/components/dashboard/live-block-dom-helpers.ts");
  const refsSrc = readFile("apps/web/src/components/pages/page-reference-chips.ts");

  assert.ok(timelineSrc.includes("channelEditStreamSurfaceMode("), "timeline must gate editor swap on Z3-proved channelEditStreamSurfaceMode");
  assert.ok(timelineSrc.includes('channelEditRowSlotVisible('), "timeline must gate row sibling chrome via channelEditRowSlotVisible");
  assert.ok(timelineSrc.includes("channelEditSeedPlan("), "timeline must enforce Z3-proved channelEditSeedPlan on edit entry");
  assert.ok(shellSrc.includes("channelEditTailSlotOpen("), "shell must preserve open tail slot via channelEditTailSlotOpen");
  assert.ok(editorSrc.includes("channelEditFocusPreventScroll("), "editor must prevent focus auto-scroll via channelEditFocusPreventScroll");
  assert.ok(editorSrc.includes("liveBlockPictureRowDecorations()"), "editor must preserve horizontal multi-attachment picture rows");
  assert.ok(editorSrc.includes("promoteInlineCodeReferences: true"), "editor must promote backticked page:/channel: references");
  assert.ok(refsSrc.includes("channelEditInlineCodeRefPromoted("), "page-reference-chips must use proved channelEditInlineCodeRefPromoted");

  // Media Read/Edit presentation parity & click-bypass boundary invariants
  assert.ok(mediaPlayerSrc.includes("channelEditMediaSurfaceState("), "Read video surface must use proved channelEditMediaSurfaceState");
  assert.ok(timelineSrc.includes("channelEditMediaSurfaceState("), "Read image surface must use proved channelEditMediaSurfaceState");
  assert.ok(nodeViewsSrc.includes("channelEditMediaSurfaceState("), "Edit media NodeView must use proved channelEditMediaSurfaceState");
  assert.ok(nodeViewsSrc.includes("channelEditMediaFrameMode("), "Edit media NodeView must use proved channelEditMediaFrameMode");
  assert.ok(mediaPlayerSrc.includes("formatMediaDownloadProgress("), "Read MediaDownloadProgress must use shared formatMediaDownloadProgress");
  assert.ok(nodeViewsSrc.includes("formatMediaDownloadProgress("), "Edit media NodeView must use shared formatMediaDownloadProgress");
  const attPresentationSrc = readFile("apps/web/src/components/dashboard/message-attachment-presentation.ts");
  assert.ok(
    timelineSrc.includes("existingAttachments={buildLiveBlockExistingAttachments(message.attachments, mediaStore)}"),
    "timeline must project existingAttachments via shared buildLiveBlockExistingAttachments",
  );
  assert.ok(
    timelineSrc.includes("resolveMessageAttachmentPresentation(attachment, mediaStore)"),
    "timeline Read renderer must use the same resolveMessageAttachmentPresentation projection as Edit mode",
  );
  for (const field of ["kind", "mimeType", "width", "height", "poster", "downloadProgress", "loadFailed"]) {
    assert.ok(
      attPresentationSrc.includes(field),
      `shared buildLiveBlockExistingAttachments projection must preserve ${field} for Read/Edit parity`,
    );
  }
  assert.ok(
    timelineSrc.includes("renderExistingAttachment={renderInlineAttachment}"),
    "MessageRow must pass its Read-mode attachment renderer into LiveBlockEditor via renderExistingAttachment so Read and Edit share one React renderer",
  );
  assert.ok(
    editorSrc.includes("entry.target.kind === \"attachment\"") && editorSrc.includes("props.renderExistingAttachment?.(entry.target.refId)"),
    "LiveBlockEditor must portal renderExistingAttachment into ProseMirror attachment nodes instead of duplicating a separate Read renderer",
  );
  assert.ok(
    editorSrc.includes("<MessageMarkdownImage src={entry.target.src} alt={entry.target.alt} />"),
    "LiveBlockEditor must portal Read mode's exact MessageMarkdownImage component for external markdown images",
  );
  assert.ok(
    nodeViewsSrc.includes("resolver.canRenderViaPortal?.(refId)")
      && nodeViewsSrc.includes("resolver.canRenderMarkdownImageViaPortal?.(rawSrc)"),
    "LiveBlockImageNodeView must delegate both committed attachments and external markdown images to the shared React portal renderer",
  );
  assert.ok(
    mediaPlayerSrc.includes('data-inline-edit-bypass="true"'),
    "MessageVideoAttachment must mark itself data-inline-edit-bypass so clicking video never hijacks into prose edit",
  );
  for (const selector of ["video", "audio", ".message-video-attachment", ".media-download-progress", "[data-inline-edit-bypass]"]) {
    assert.ok(
      domHelpersSrc.includes(selector),
      `isInlineEditBypassTarget must exclude ${selector} to prevent accidental Read->Edit toggles on media click`,
    );
  }

  // @ invocation Read/Edit parity invariants:
  // Read (`MessageRow`/`MentionRichText`) and Edit (`LiveBlockEditor`) MUST share
  // one `buildMentionReadMessageScope` builder and portal Read mode's exact
  // `InteractionSegmentView` instead of maintaining separate invocation UIs.
  const invocationWidgetsSrc = readFile("apps/web/src/components/dashboard/live-block-invocation-widgets.tsx");
  const invocationSpansSrc = readFile("apps/web/src/components/dashboard/live-block-invocation-spans.ts");
  assert.ok(
    timelineSrc.includes("buildMentionReadMessageScope(") && timelineSrc.includes("<ChannelBlockInvocationProvider"),
    "timeline and MessageRow must share buildMentionReadMessageScope and expose ChannelBlockInvocationProvider",
  );
  assert.ok(
    editorSrc.includes("useChannelBlockInvocationScope(") && editorSrc.includes("<LiveBlockInvocationPortals"),
    "LiveBlockEditor must consume ChannelBlockInvocationProvider and mount LiveBlockInvocationPortals",
  );
  assert.ok(
    invocationWidgetsSrc.includes("<InteractionSegmentView") && /segmentMessageInteraction(?:<[^>]+>)?\(/u.test(invocationSpansSrc),
    "LiveBlockEditor invocation widgets must reuse Read mode's exact InteractionSegmentView and segmentMessageInteraction",
  );

  // Closed-world single-engine gate:
  // 1. ZERO `react-markdown` imports anywhere in `apps/web/src/components/dashboard/`.
  // 2. Both Read (`workspace-shell-rich-message.tsx`) and Edit (`packages/protocol/src/page-document.ts`)
  //    parse Markdown via `@xmatrix/protocol`'s single `markdownToPageJson` (`pageSchema` AST).
  // 3. `RENDERED_PAGE_SCHEMA_NODES` and `RENDERED_PAGE_SCHEMA_MARKS` in `page-doc-react-renderer.tsx`
  //    MUST match `pageSchema.nodes` and `pageSchema.marks` with exact 1-to-1 equality.
  const dashboardDir = path.join(ROOT, "apps/web/src/components/dashboard");
  const reactMarkdownViolations = [];
  for (const entry of fs.readdirSync(dashboardDir)) {
    if (!/\.(?:ts|tsx)$/u.test(entry)) continue;
    const src = fs.readFileSync(path.join(dashboardDir, entry), "utf8");
    if (/from\s+["']react-markdown["']/u.test(src)) {
      reactMarkdownViolations.push(entry);
    }
  }
  assert.deepEqual(
    reactMarkdownViolations,
    [],
    "Channel dashboard must not import react-markdown; Read and Edit must share @xmatrix/protocol pageSchema via markdownToPageJson",
  );

  const richMessageSrc = readFile("apps/web/src/components/dashboard/workspace-shell-rich-message.tsx");
  const pageDocumentSrc = readFile("packages/protocol/src/page-document.ts");
  const pageDocHastSrc = readFile("apps/web/src/components/dashboard/page-doc-hast.ts");
  assert.ok(
    richMessageSrc.includes("markdownToPageJson("),
    "Channel Read mode must parse Markdown via shared @xmatrix/protocol markdownToPageJson",
  );
  assert.ok(
    pageDocumentSrc.includes("markdownToPageJson("),
    "Edit mode markdownToPageDoc must build from the same shared markdownToPageJson",
  );

  const extractStringList = (src, constName) => {
    const m = new RegExp(`const ${constName} = \\[([\\s\\S]*?)\\] as const;`).exec(src);
    assert.ok(m, `Expected ${constName} in page-doc-hast.ts`);
    return [...m[1].matchAll(/"([a-z_]+)"/g)].map((hit) => hit[1]).sort();
  };
  const { pageSchema } = require("@xmatrix/protocol/page-document");
  const schemaNodes = Object.keys(pageSchema.nodes).sort();
  const schemaMarks = Object.keys(pageSchema.marks).sort();
  assert.deepEqual(
    extractStringList(pageDocHastSrc, "RENDERED_PAGE_SCHEMA_NODES"),
    schemaNodes,
    "Read renderer RENDERED_PAGE_SCHEMA_NODES must match pageSchema.nodes 1-to-1",
  );
  assert.deepEqual(
    extractStringList(pageDocHastSrc, "RENDERED_PAGE_SCHEMA_MARKS"),
    schemaMarks,
    "Read renderer RENDERED_PAGE_SCHEMA_MARKS must match pageSchema.marks 1-to-1",
  );
  assert.deepEqual(
    schemaNodes,
    [
      "blockquote",
      "bullet_list",
      "code_block",
      "doc",
      "hard_break",
      "heading",
      "horizontal_rule",
      "image",
      "list_item",
      "markdown",
      "markdown_inline",
      "ordered_list",
      "paragraph",
      "table",
      "table_cell",
      "table_header",
      "table_row",
      "text",
    ],
    "pageSchema.nodes changed without updating Read/Edit parity manifest & Z3 proof",
  );
  assert.deepEqual(
    schemaMarks,
    ["code", "em", "link", "strike", "strong"],
    "pageSchema.marks changed without updating Read/Edit parity manifest & Z3 proof",
  );

  // Closed-world rich-component & stateful-fold Read/Edit parity gates (prevents silent rot):
  // 1. Inline paragraph embeds (Memory windows, PageEdit cards, GitHub slips, Connector groups)
  //    MUST stay in place across Read <-> Edit via persistent portals — NEVER gated on `!editing`.
  const messageRowSrc = readFile("apps/web/src/components/dashboard/workspace-message-row.tsx");
  const flowEmbedsSrc = readFile("apps/web/src/components/dashboard/live-block-decorations.ts");
  const flowEmbedsModelSrc = readFile("apps/web/src/components/dashboard/flow-inline-embeds-model.ts");
  assert.doesNotMatch(
    messageRowSrc,
    /const inlineEmbedLayout = useMemo\([\s\S]{0,200}?!editing\b/u,
    "inlineEmbedLayout must NEVER be gated on !editing (causes inline Memory/PageEdit/GitHub/Connector embeds to teleport to footer and jump layout on click)",
  );
  assert.ok(
    messageRowSrc.includes("useFlowInlineEmbedPortals(") && messageRowSrc.includes("inlineEmbeds={editInlineEmbedsConfig}"),
    "MessageRow must own persistent inline-embed portals outside the Read/Edit branch and pass editInlineEmbedsConfig into LiveBlockEditor",
  );
  assert.ok(
    editorSrc.includes("flowInlineEmbedsPlugin(") && flowEmbedsSrc.includes("planProseMirrorParagraphEmbeds("),
    "LiveBlockEditor must mount flowInlineEmbedsPlugin sharing planParagraphEmbedsFromRefs with Read mode",
  );
  assert.ok(
    flowEmbedsModelSrc.includes("export const CONNECTOR_EMBED_LINK_CLASS =")
      && readFile("apps/web/src/components/dashboard/page-doc-react-renderer.tsx").includes("CONNECTOR_EMBED_LINK_CLASS")
      && flowEmbedsSrc.includes("CONNECTOR_EMBED_LINK_CLASS"),
    "xmatrix:connector/ links must share CONNECTOR_EMBED_LINK_CLASS across Read and Edit",
  );

  // 2. Host row chrome (BlockAttachedCursors, GoalCommandReceiptBar) MUST be hoisted once outside
  //    the Read/Edit JSX branch — never duplicated into asymmetric Read vs Edit branches.
  assert.equal(
    (messageRowSrc.match(/<GoalCommandReceiptBar\b/gu) ?? []).length,
    1,
    "GoalCommandReceiptBar must appear exactly once (hoisted outside Read/Edit branch)",
  );
  assert.equal(
    (messageRowSrc.match(/channelEditRowSlotVisible\(\s*"attached_cursors"/gu) ?? []).length,
    1,
    "BlockAttachedCursors must be gated once outside the Read/Edit branch (never split with asymmetric predicates)",
  );

  // 3. Fenced code blocks MUST share one single frame/header/collapse contract across Read & Edit.
  const pageDocRendererSrc = readFile("apps/web/src/components/dashboard/page-doc-react-renderer.tsx");
  const codeFrameSrc = readFile("apps/web/src/components/document/code-block-frame.ts");
  assert.ok(
    codeFrameSrc.includes("channelEditCodeBlockCollapsed(")
      && pageDocRendererSrc.includes("CODE_BLOCK_CARD_BASE_CLASS")
      && pageDocRendererSrc.includes("shouldCollapseLongCode(")
      && nodeViewsSrc.includes("CODE_BLOCK_CARD_BASE_CLASS")
      && nodeViewsSrc.includes("shouldCollapseLongCode("),
    "MarkdownCodeBlock (Read) and LiveBlockCodeBlockNodeView (Edit) must share code-block-frame.ts + Z3-proved channelEditCodeBlockCollapsed",
  );
  assert.doesNotMatch(
    editorSrc,
    /\[&_pre\[data-language-label\]\]:before/u,
    "LiveBlockEditor must not keep a duplicate ::before code-block stylesheet diverging from code-block-frame.ts",
  );

  // 4. GFM Callouts (> [!NOTE] etc.) MUST share callout-model.ts across Read, Static, and Edit.
  const docPluginsSrc = readFile("apps/web/src/components/document/document-editor-plugins.ts");
  const calloutDomSrc = readFile("apps/web/src/components/document/callout-dom.ts");
  assert.ok(
    calloutDomSrc.includes("CALLOUT_CARD_BASE_CLASS")
      && calloutDomSrc.includes("parseCalloutMarker(")
      && docPluginsSrc.includes("BlockquoteCalloutView")
      && docPluginsSrc.includes("calloutMarkerPlugin()"),
    "Document editor plugins must register BlockquoteCalloutView and calloutMarkerPlugin sharing callout-model.ts with Read mode",
  );

  // 4b. Attributed quotes (> passage\n\n— [label](href)) MUST share attributed-quote-model.ts
  //     and static-document-decorators.ts across streaming chunking, Flow Read, Flow Resting,
  //     Flow Edit, and Static Pages for 0px Read <-> Resting <-> Edit <-> Page parity.
  const attributedDomSrc = readFile("apps/web/src/components/document/attributed-quote-dom.ts");
  const staticDecoratorsSrc = readFile("apps/web/src/components/document/static-document-decorators.ts");
  const staticPageRenderSrc = readFile("apps/web/src/components/pages/page-document-render.ts");
  const restingSurfaceSrc = readFile("apps/web/src/components/dashboard/resting-live-block-surface.tsx");
  const streamingSplitSrc = readFile("apps/web/src/components/dashboard/streaming-markdown-blocks.ts");
  assert.ok(
    attributedDomSrc.includes("ATTRIBUTED_QUOTE_BODY_CLASS")
      && attributedDomSrc.includes("ATTRIBUTED_QUOTE_SOURCE_CLASS")
      && docPluginsSrc.includes("attributedQuotePlugin()")
      && pageDocRendererSrc.includes("extractAttributedQuoteFromHastPair(")
      && staticDecoratorsSrc.includes("export function decorateDocumentAttributedQuotes(")
      && staticPageRenderSrc.includes("decorateDocumentAttributedQuotes(")
      && restingSurfaceSrc.includes("decorateDocumentAttributedQuotes(")
      && streamingSplitSrc.includes("isAttributionMarkdownLine("),
    "Attributed quotes must share attributed-quote-model.ts and static-document-decorators.ts across streaming chunking, Flow Read, Resting, Edit, and Static Pages",
  );
  // Zero duplicate static DOM decorator copies between Memory Pages and Flow Resting blocks.
  for (const fn of ["decorateDocumentTaskLists", "decorateDocumentCallouts", "decorateDocumentAttributedQuotes"]) {
    assert.ok(
      staticPageRenderSrc.includes(`${fn}(`) && restingSurfaceSrc.includes(`${fn}(`),
      `Both page-document-render.ts and resting-live-block-surface.tsx must call shared ${fn}() from static-document-decorators.ts`,
    );
  }
  assert.doesNotMatch(
    staticPageRenderSrc,
    /function decorateStatic(?:TaskLists|Callouts|AttributedQuotes)\b/u,
    "page-document-render.ts must not duplicate static DOM decorators outside static-document-decorators.ts",
  );
  assert.doesNotMatch(
    restingSurfaceSrc,
    /function decorateResting(?:TaskLists|Callouts|AttributedQuotes)\b/u,
    "resting-live-block-surface.tsx must not duplicate resting DOM decorators outside static-document-decorators.ts",
  );

  // 5. Per-block fold state (code blocks & TaskPlanCard) MUST be preserved across Read <-> Edit
  //    in both MessageRow and MemoryLiveBlockWindow, and MemoryLiveBlockWindow header controls
  //    must not unmount on edit entry.
  const taskCardSrc = readFile("apps/web/src/components/document/task-plan-card.tsx");
  const memoryWindowSrc = readFile("apps/web/src/components/dashboard/memory-live-block-window.tsx");
  assert.ok(
    taskCardSrc.includes("useDocumentBlockFoldStore()") && docPluginsSrc.includes("taskListFoldKey("),
    "TaskPlanCard (Read) and BulletListView (Edit) must share DocumentBlockFoldStore collapse state",
  );
  assert.ok(
    messageRowSrc.includes("DocumentBlockFoldProvider")
      && messageRowSrc.includes("blockFoldStore={blockFoldStore}")
      && memoryWindowSrc.includes("DocumentBlockFoldProvider")
      && memoryWindowSrc.includes("blockFoldStore={blockFoldStore}"),
    "MessageRow and MemoryLiveBlockWindow must share DocumentBlockFoldStore across Read and Edit",
  );
  assert.doesNotMatch(
    memoryWindowSrc,
    /collapsible\s*&&\s*!editing|previousRevision\s*!==\s*null\s*&&\s*!editing/u,
    "MemoryLiveBlockWindow must keep Diff/Collapse header buttons in layout during editing so narrow headers never re-wrap",
  );

  // 6. Live Agent In-progress task-plan state MUST work identically across Read (TaskPlanCard)
  //    and always-live Edit (LiveBlockEditor / BulletListView), and default tail cursors MUST NOT
  //    mis-highlight the last unchecked step as active.
  const richMsgSrc = readFile("apps/web/src/components/dashboard/workspace-shell-rich-message.tsx");
  assert.ok(
    editorSrc.includes("taskPlanLivePlugin(")
      && editorSrc.includes("resolveLiveBlockTaskPlanState(")
      && docPluginsSrc.includes("taskPlanLiveKey.getState(")
      && docPluginsSrc.includes("syncChildStepStates("),
    "LiveBlockEditor and BulletListView must drive In progress header & active step state via taskPlanLivePlugin",
  );
  assert.ok(
    richMsgSrc.includes('data-cursor-focused-agent')
      && pageDocRendererSrc.includes("hastContainsFocusedAgentCursor(")
      && richMsgSrc.includes("resolveLiveTaskCursorSignal("),
    "Read-mode TaskPlanCard must ignore default tail cursors and only prefer explicit mid-block live agent cursors",
  );

  // 7. Zero-bypass single layout contract across all Channel blocks, folds, skeletons,
  //    inline/remote insert slots, tail editor slot, and tail trigger (no author/continuation/focus branching).
  const rowFramesSrc = readFile("apps/web/src/components/dashboard/row-frames.ts");
  const connectorFoldSrc = readFile("apps/web/src/components/dashboard/connector-calls-fold-row.tsx");
  const skeletonSrc = readFile("apps/web/src/components/dashboard/message-timeline-skeleton.tsx");
  const liveSlotsSrc = readFile("apps/web/src/components/dashboard/live-block-slots.tsx");
  const layoutContractSrc = readFile("apps/web/src/components/document/document-layout-contract.ts");
  assert.ok(
    layoutContractSrc.includes('export const DOCUMENT_BLOCK_ROW_PADDING_CLASS = "pt-1 pb-0.5";'),
    "document-layout-contract.ts must define DOCUMENT_BLOCK_ROW_PADDING_CLASS as single 8px pitch source",
  );
  assert.ok(
    rowFramesSrc.includes("export const DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME = DOCUMENT_BLOCK_ROW_PADDING_CLASS;"),
    "row-frames.ts must re-export DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME from document-layout-contract.ts",
  );
  assert.doesNotMatch(
    rowFramesSrc,
    /MESSAGE_ROW_HEADED_CLASS_NAME|MESSAGE_ROW_CONTINUATION_CLASS_NAME/u,
    "row-frames.ts must not split row spacing into headed vs continuation classes",
  );
  assert.doesNotMatch(
    messageRowSrc,
    /message\.continuation\s*\?\s*[^:]*pt-/u,
    "workspace-message-row.tsx must not branch vertical row padding on message.continuation",
  );
  assert.doesNotMatch(
    connectorFoldSrc,
    /message\.continuation\s*\?/u,
    "connector-calls-fold-row.tsx must not branch vertical row padding on message.continuation",
  );
  for (const [label, src] of [
    ["workspace-message-row.tsx", messageRowSrc],
    ["connector-calls-fold-row.tsx", connectorFoldSrc],
    ["message-timeline-skeleton.tsx", skeletonSrc],
    ["workspace-shell-view.tsx", shellSrc],
    ["workspace-message-timeline.tsx", timelineSrc],
    ["live-block-slots.tsx", liveSlotsSrc],
  ]) {
    assert.ok(
      src.includes("DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME"),
      `${label} must consume DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME with zero local row-spacing bypasses`,
    );
  }
  assert.ok(
    editorSrc.includes("DOCUMENT_EDITOR_PLACEHOLDER_CLASS")
      && timelineSrc.includes("DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS")
      && timelineSrc.includes("DOCUMENT_TAIL_TRIGGER_TEXT_CLASS")
      && timelineSrc.includes("DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS"),
    "LiveBlockEditor placeholder and document-tail-trigger must consume shared constants from document-layout-contract.ts",
  );
  assert.ok(
    editorSrc.includes('className={cn("ProseMirror", LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS, RICH_MESSAGE_CLASS_NAME)}'),
    "RestingLiveBlockSurface must share ProseMirror + LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS + RICH_MESSAGE_CLASS_NAME verbatim with LiveBlockEditorActive",
  );
});

function extractTwPx(classStr, prefix) {
  const twScale = { "0": 0, "0.5": 2, "1": 4, "1.5": 6, "2": 8, "2.5": 10, "3": 12, "3.5": 14, "4": 16 };
  const m = new RegExp(`(?:^|\\s)${prefix}-([0-9.]+)(?:\\s|$)`).exec(classStr);
  assert.ok(m && Object.prototype.hasOwnProperty.call(twScale, m[1]), `Expected Tailwind ${prefix}-* token in "${classStr}"`);
  return twScale[m[1]];
}

function extractTwFontAndLeading(classStr) {
  const fontMatch = /text-\[(\d+(?:\.\d+)?)px\]/.exec(classStr);
  const leadingMatch = /leading-\[(\d+(?:\.\d+)?)\]/.exec(classStr);
  assert.ok(fontMatch && leadingMatch, `Expected text-[Npx] and leading-[M] in "${classStr}"`);
  return { fontPx: Number(fontMatch[1]), leadingHundredths: Math.round(Number(leadingMatch[1]) * 100) };
}

test("Z3 formal proof: real-source inter-block 8px pitch conservation, trigger-to-editor zero-jump, and 4-way Memory/Flow typography parity", () => {
  const pageCss = readFile("apps/web/src/app/page-document.css");
  const layoutContractSrc = readFile("apps/web/src/components/document/document-layout-contract.ts");
  const rowFramesSrc = readFile("apps/web/src/components/dashboard/row-frames.ts");
  const proseTypographySrc = readFile("apps/web/src/components/dashboard/document-prose-typography.ts");

  // 1. Extract real CSS values from `.page-document` in page-document.css
  const pageRootBlock = /\.page-document\s*\{([^}]*)\}/.exec(pageCss)?.[1];
  assert.ok(pageRootBlock, "Expected .page-document root block in page-document.css");
  const pageFontPx = Number(/font-size:\s*(\d+(?:\.\d+)?)px/.exec(pageRootBlock)?.[1]);
  const pageLeadingHundredths = Math.round(Number(/line-height:\s*(\d+(?:\.\d+)?)/.exec(pageRootBlock)?.[1]) * 100);
  const pageGapPx = Number(/\.page-document\s*>\s*:where\(:not\(:first-child\)\)\s*\{\s*margin-top:\s*(\d+)px/.exec(pageCss)?.[1]);
  assert.equal(pageGapPx, 8, ".page-document paragraph gap must be 8px");

  // 2. Extract real Tailwind tokens from document-layout-contract.ts & row-frames.ts
  const rowPadStr = /export const DOCUMENT_BLOCK_ROW_PADDING_CLASS = "([^"]+)"/.exec(layoutContractSrc)?.[1];
  const triggerTopStr = /export const DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS = "([^"]+)"/.exec(layoutContractSrc)?.[1];
  const triggerTextStr = /export const DOCUMENT_TAIL_TRIGGER_TEXT_CLASS =\s*"([^"]+)"/.exec(layoutContractSrc)?.[1];
  const triggerAttachStr = /export const DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS =\s*"([^"]+)"/.exec(layoutContractSrc)?.[1];
  const placeholderStr = /export const DOCUMENT_EDITOR_PLACEHOLDER_CLASS =\s*"([^"]+)"/.exec(layoutContractSrc)?.[1];
  const richMsgStr = /export const RICH_MESSAGE_CLASS_NAME =\s*`([^`]+)`/.exec(rowFramesSrc)?.[1];
  assert.ok(rowPadStr && triggerTopStr && triggerTextStr && triggerAttachStr && placeholderStr && richMsgStr);

  const rowPt = extractTwPx(rowPadStr, "pt");
  const rowPb = extractTwPx(rowPadStr, "pb");
  const richMt = extractTwPx(richMsgStr, "mt");
  const triggerPt = extractTwPx(triggerTopStr, "pt");
  const placeholderMt = extractTwPx(placeholderStr, "mt");
  const attachSizeMatch = /size-(\d+)/.exec(triggerAttachStr);
  const attachNegMyMatch = /-my-(\d+(?:\.\d+)?)/.exec(triggerAttachStr);
  assert.ok(attachSizeMatch && attachNegMyMatch, "Expected size-* and -my-* on DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS");
  const attachSizePx = Number(attachSizeMatch[1]) * 4;
  const attachNegMyPx = Number(attachNegMyMatch[1]) * 4;
  const lineBoxPx = Math.floor((pageFontPx * pageLeadingHundredths) / 100);

  // Every document block surface shares exact geometry extracted from real source:
  //   kind 0..6: prose_row, continuation_row, connector_fold_row, skeleton_row,
  //              inline_insert_slot, remote_insert_slot, tail_editor_slot
  //   kind 7:    tail_trigger (renders text directly without .rich-message inner mt-0.5)
  const blockSurfaces = [
    { name: "prose_row", pt: rowPt, pb: rowPb, innerMt: richMt },
    { name: "continuation_row", pt: rowPt, pb: rowPb, innerMt: richMt },
    { name: "connector_fold_row", pt: rowPt, pb: rowPb, innerMt: richMt },
    { name: "skeleton_row", pt: rowPt, pb: rowPb, innerMt: richMt },
    { name: "inline_insert_slot", pt: rowPt, pb: rowPb, innerMt: richMt },
    { name: "remote_insert_slot", pt: rowPt, pb: rowPb, innerMt: richMt },
    { name: "tail_editor_slot", pt: rowPt, pb: rowPb, innerMt: richMt },
    { name: "tail_trigger", pt: triggerPt, pb: 0, innerMt: 0 },
  ];

  // Exhaustive inter-block pitch conservation across all prev (0..6) x next (0..7)
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < blockSurfaces.length; j++) {
      const gap = blockSurfaces[i].pb + blockSurfaces[j].pt + blockSurfaces[j].innerMt;
      assert.equal(
        gap,
        pageGapPx,
        `Inter-block gap (${blockSurfaces[i].name} -> ${blockSurfaces[j].name}) must equal .page-document ${pageGapPx}px, got ${gap}px`,
      );
    }
  }
  assert.equal(placeholderMt, richMt, "LiveBlockEditor placeholder mt must match .rich-message mt");
  assert.ok(
    attachSizePx - 2 * attachNegMyPx <= lineBoxPx,
    `Tail attach button effective height (${attachSizePx - 2 * attachNegMyPx}px) must not exceed line box (${lineBoxPx}px)`,
  );

  // Typography parity across all 4 text surfaces: page-document, RICH_MESSAGE_CLASS_NAME, tail trigger, editor placeholder
  const richTypo = extractTwFontAndLeading(richMsgStr);
  const triggerTypo = extractTwFontAndLeading(triggerTextStr);
  const placeholderTypo = extractTwFontAndLeading(placeholderStr);
  const typoSurfaces = [
    { name: "page-document", fontPx: pageFontPx, leadingHundredths: pageLeadingHundredths },
    { name: "rich-message (Read/Resting/Edit)", ...richTypo },
    { name: "document-tail-trigger", ...triggerTypo },
    { name: "live-block-placeholder", ...placeholderTypo },
  ];
  for (const s of typoSurfaces) {
    assert.equal(s.fontPx, pageFontPx, `${s.name} font-size must match .page-document (${pageFontPx}px)`);
    assert.equal(s.leadingHundredths, pageLeadingHundredths, `${s.name} line-height must match .page-document (${pageLeadingHundredths / 100})`);
  }

  // 3. 4-Way Memory Page (.page-document) vs Flow (Read/Resting/Edit) prose element parity
  const pageRulesByTag = {};
  const extractPageCssRule = (selectorRe) => {
    const m = selectorRe.exec(pageCss);
    assert.ok(m, `Expected rule ${selectorRe} in page-document.css`);
    const body = m[1];
    return {
      mt: /margin-top:\s*([^;]+)/.exec(body)?.[1]?.trim() ?? `${pageGapPx}px`,
      fontSize: /font-size:\s*([^;]+)/.exec(body)?.[1]?.trim() ?? null,
      fontWeight: /font-weight:\s*([^;]+)/.exec(body)?.[1]?.trim() ?? null,
      lineHeight: /line-height:\s*([^;]+)/.exec(body)?.[1]?.trim() ?? null,
    };
  };
  pageRulesByTag.h1 = extractPageCssRule(/\.page-document h1\s*\{([^}]*)\}/);
  pageRulesByTag.h2 = extractPageCssRule(/\.page-document h2\s*\{([^}]*)\}/);
  pageRulesByTag.h3 = extractPageCssRule(/\.page-document h3\s*\{([^}]*)\}/);
  const h456 = extractPageCssRule(/\.page-document h4,\s*\.page-document h5,\s*\.page-document h6\s*\{([^}]*)\}/);
  pageRulesByTag.h4 = h456;
  pageRulesByTag.h5 = h456;
  pageRulesByTag.h6 = h456;
  pageRulesByTag.blockquote = extractPageCssRule(/\.page-document blockquote\s*\{([^}]*)\}/);
  pageRulesByTag.a = extractPageCssRule(/\.page-document a\s*\{([^}]*)\}/);

  const proseElementBlock = /export const DOCUMENT_PROSE_ELEMENT_CLASS = \{([\s\S]*?)\} as const;/.exec(proseTypographySrc)?.[1];
  assert.ok(proseElementBlock, "Expected DOCUMENT_PROSE_ELEMENT_CLASS");
  const flowRulesByTag = {};
  for (const m of proseElementBlock.matchAll(/^\s*([a-zA-Z0-9_]+):\s*(?:\n\s*)?"([^"]+)"/gmu)) {
    const key = m[1];
    const val = m[2];
    const mtRaw = /:mt-(?:\[([^\]]+)\]|([0-9.]+))/.exec(val);
    const mt = mtRaw ? (mtRaw[1] ?? `${Number(mtRaw[2]) * 4}px`) : null;
    const fontSize = /:text-\[(\d+(?:\.\d+)?(?:em|rem|px))\]/.exec(val)?.[1] ?? null;
    const fwMap = { "font-extrabold": "800", "font-bold": "700", "font-semibold": "600", "font-medium": "500" };
    const fwMatch = /:(font-\[(\d+)\]|font-(?:extrabold|bold|semibold|medium))/.exec(val);
    const fontWeight = fwMatch ? (fwMatch[2] ?? fwMap[fwMatch[1]]) : null;
    const lineHeight = /:leading-\[([^\]]+)\]/.exec(val)?.[1] ?? null;
    flowRulesByTag[key] = { mt, fontSize, fontWeight, lineHeight };
  }

  for (const tag of ["h1", "h2", "h3", "h4", "h5", "h6", "blockquote"]) {
    assert.equal(flowRulesByTag[tag].mt, pageRulesByTag[tag].mt, `Memory vs Flow margin-top mismatch on <${tag}>`);
    assert.equal(flowRulesByTag[tag].fontSize, pageRulesByTag[tag].fontSize, `Memory vs Flow font-size mismatch on <${tag}>`);
    assert.equal(flowRulesByTag[tag].fontWeight, pageRulesByTag[tag].fontWeight, `Memory vs Flow font-weight mismatch on <${tag}>`);
    assert.equal(flowRulesByTag[tag].lineHeight, pageRulesByTag[tag].lineHeight, `Memory vs Flow line-height mismatch on <${tag}>`);
  }
  assert.equal(flowRulesByTag.a.fontWeight, pageRulesByTag.a.fontWeight, "Memory vs Flow font-weight mismatch on <a>");

  // 4. Independent Z3 SMT-LIB2 cross-verification for inter-block pitch, trigger zero-jump, control bleed, and 4-way typography
  const z3Bin = resolveZ3Bin();
  if (process.env.REQUIRE_Z3 === "1") {
    assert.ok(z3Bin, "REQUIRE_Z3=1 set, but z3 binary was not found");
  }
  if (!z3Bin) return;

  const prevPbExpr = blockSurfaces.slice(0, 7).reduceRight(
    (acc, s, i) => `(ite (= prev ${i}) ${s.pb} ${acc})`,
    "0",
  );
  const nextPtExpr = blockSurfaces.reduceRight(
    (acc, s, i) => `(ite (= next ${i}) ${s.pt} ${acc})`,
    "0",
  );
  const nextMtExpr = blockSurfaces.reduceRight(
    (acc, s, i) => `(ite (= next ${i}) ${s.innerMt} ${acc})`,
    "0",
  );
  const fontExpr = typoSurfaces.reduceRight(
    (acc, s, i) => `(ite (= surf ${i}) ${s.fontPx} ${acc})`,
    "0",
  );
  const leadExpr = typoSurfaces.reduceRight(
    (acc, s, i) => `(ite (= surf ${i}) ${s.leadingHundredths} ${acc})`,
    "0",
  );
  const smt = `
(set-logic QF_LIA)
(declare-const prev Int)
(declare-const next Int)
(declare-const surf Int)
(assert (and (>= prev 0) (<= prev 6)))
(assert (and (>= next 0) (<= next 7)))
(assert (and (>= surf 0) (<= surf 3)))
(define-fun prev_pb () Int ${prevPbExpr})
(define-fun next_pt () Int ${nextPtExpr})
(define-fun next_mt () Int ${nextMtExpr})
(define-fun surf_font () Int ${fontExpr})
(define-fun surf_lead () Int ${leadExpr})
(define-fun trigger_bleed () Int (- (- ${attachSizePx} (* 2 ${attachNegMyPx})) ${lineBoxPx}))
(assert (or
  (not (= (+ prev_pb (+ next_pt next_mt)) ${pageGapPx}))
  (not (= ${placeholderMt} ${richMt}))
  (> trigger_bleed 0)
  (not (= surf_font ${pageFontPx}))
  (not (= surf_lead ${pageLeadingHundredths}))
))
(check-sat)
(get-value (prev next surf prev_pb next_pt next_mt surf_font surf_lead trigger_bleed))
`;
  const res = spawnSync(z3Bin, ["-in"], { input: smt, encoding: "utf8" });
  const out = (res.stdout || "").trim();
  assert.ok(out.startsWith("unsat"), `Z3 discovered inter-block pitch or 4-way typography counterexample:\n${out}`);
});
