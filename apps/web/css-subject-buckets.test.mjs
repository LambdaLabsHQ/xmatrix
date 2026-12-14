import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import postcss from "postcss";
import { SourceMapConsumer } from "source-map-js";
import { build } from "vite";
import cssSubjectBuckets, { bucketSubjectSelectors } from "./css-subject-buckets.mjs";

const SOURCE_CSS = `@layer components {
  .scope :is(.alpha, .beta) {
    color: red;
    --artifact-marker: original;
  }
  .tail {
    border-width: 0px;
  }
}
`;

async function artifact(root, bucketed) {
  const result = await build({
    root, configFile: false, logLevel: "silent",
    css: { postcss: { plugins: bucketed ? [cssSubjectBuckets()] : [] } },
    build: { write: false, manifest: true, cssMinify: false, sourcemap: true,
      rolldownOptions: { input: path.join(root, "entry.js") } },
  });
  const output = result.output;
  const manifest = JSON.parse(output.find(asset => asset.fileName.endsWith("manifest.json")).source);
  const name = manifest["entry.js"].css[0];
  const css = output.find(asset => asset.fileName === name).source;
  const mapped = await postcss(bucketed ? [cssSubjectBuckets()] : []).process(SOURCE_CSS, {
    from: "fixture-source.css", to: name, map: { inline: false, annotation: false },
  });
  return { name, css, original: { css: mapped.css, map: mapped.map.toJSON() } };
}

function declarations(css) {
  const values = [];
  postcss.parse(css).walkDecls((declaration) => {
    values.push([declaration.prop, declaration.value, declaration.important]);
  });
  return values;
}

function assertOriginalDeclaration(artifact, property, sourceLine, sourceColumn) {
  const offset = artifact.css.indexOf(property);
  assert.ok(offset >= 0, `${property} must survive the build`);
  const preceding = artifact.css.slice(0, offset).split("\n");
  const consumer = new SourceMapConsumer(artifact.map);
  const original = consumer.originalPositionFor({ line: preceding.length, column: preceding.at(-1).length });
  assert.ok(original.source?.endsWith("fixture-source.css"));
  assert.equal(original.line, sourceLine);
  assert.equal(original.column, sourceColumn);
  assert.equal(consumer.sourceContentFor(original.source), SOURCE_CSS);
}

test("final CSS buckets retain content hashes, manifest links and composed source maps across warm builds", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "xmatrix-css-artifact-"));
  try {
    await writeFile(path.join(root, "entry.js"), 'import "./fixture-source.css";');
    await writeFile(path.join(root, "fixture-source.css"), SOURCE_CSS);
    const before = await artifact(root, false);
    const after = await artifact(root, true);
    assert.ok(!before.css.includes(":where("));
    assert.ok(after.css.includes(":where(.alpha)") && after.css.includes(":where(.beta)"),
      "the final minified asset must retain both subject buckets");
    assert.notEqual(after.name, before.name, "the selector change must affect the content hash");
    assert.deepEqual(declarations(after.css), declarations(before.css), "declarations and their order must stay intact");
    assertOriginalDeclaration(after.original, "--artifact-marker", 4, 4);
    assertOriginalDeclaration(after.original, "border-width", 7, 4);

    assert.deepEqual(await artifact(root, true), after);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("subject bucketing guards tag lists and compound/mixed :is() subjects with zero-specificity :where() keys", () => {
  const tags = bucketSubjectSelectors(".scope :is(p, li)");
  assert.ok(tags?.includes(":where(p):is(p, li)") && tags?.includes(":where(li):is(p, li)"));

  const mixed = bucketSubjectSelectors(".scope :is(.rounded-md.border, textarea)");
  assert.ok(mixed?.includes(":where(.rounded-md):is(.rounded-md.border, textarea)"));
  assert.ok(mixed?.includes(":where(textarea):is(.rounded-md.border, textarea)"));

  const complex = bucketSubjectSelectors(".scope :is(.context > .deep-a, .deep-b)");
  assert.ok(complex?.includes(":where(.deep-a):is(.context > .deep-a, .deep-b)"));
  assert.ok(complex?.includes(":where(.deep-b):is(.context > .deep-a, .deep-b)"));

  const attrs = bucketSubjectSelectors('.scope :is(.btn, [data-slot="button"]:not([data-variant="ghost"]), button:not(.app-glass))');
  assert.ok(attrs?.includes(":where(.btn):is("));
  assert.ok(attrs?.includes(":where([data-slot]):is("));
  assert.ok(attrs?.includes(":where(button):is("));

  const singleCompoundWhere = bucketSubjectSelectors(".scope :where(.rounded-md.border)");
  assert.equal(singleCompoundWhere, ".scope :where(.rounded-md):where(.rounded-md.border)");
});

test("unwraps single-compound Tailwind :is(<ancestor> *) selectors to avoid Blink whole-subtree hover invalidation", () => {
  assert.equal(
    bucketSubjectSelectors(".group-hover\\/channel-row\\:opacity-100:is(:where(.group\\/channel-row):hover *)"),
    ":where(.group\\/channel-row):hover .group-hover\\/channel-row\\:opacity-100",
  );
  assert.equal(
    bucketSubjectSelectors(".group-data-\\[live\\]\\/pulse\\:block:is(:where(.group\\/pulse)[data-live] *)"),
    ":where(.group\\/pulse)[data-live] .group-data-\\[live\\]\\/pulse\\:block",
  );
  assert.equal(
    bucketSubjectSelectors(".a, .foo:not(:disabled):is(:where(.group):hover *)::before"),
    ".a, :where(.group):hover .foo:not(:disabled)::before",
  );

  // Guardrails: never alter selectors with outer combinators, non-descendant combinators, :where(... *), or dual ancestor :is()
  assert.equal(bucketSubjectSelectors(".sidebar .foo:is(:where(.group):hover *)"), null);
  assert.equal(bucketSubjectSelectors(".foo:is(:where(.group):hover > *)"), null);
  assert.equal(bucketSubjectSelectors(".foo:where(:where(.group):hover *)"), null);
  assert.equal(bucketSubjectSelectors(".foo:is(:where(.a):hover *):is(:where(.b):focus *)"), null);
});
