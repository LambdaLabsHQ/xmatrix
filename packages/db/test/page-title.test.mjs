import assert from "node:assert/strict";
import test from "node:test";
import { namedPageBody, pageTitle, renamedPageBody } from "../dist/page-control.js";

test("pageTitle rejects image-only titles and strips inline markdown image embeds", () => {
  assert.throws(
    () => pageTitle("![image.png](xmatrix:page-media/7e8316e96f600ffaa6624f95ffb3cae2ae566c289906bf5bc7c7156b17f23378.png)"),
    /invalid_page_title|must contain text/u,
  );
  assert.equal(
    pageTitle("![icon.png](xmatrix:page-media/a.png) Mobile Head Paper"),
    "Mobile Head Paper",
  );
});

test("namedPageBody and renamedPageBody preserve an image-only opening heading instead of deleting the image", () => {
  const imageHeading = "# ![image.png](xmatrix:page-media/7e8316e9.png)\n\n## 现状\n已修复。\n";
  assert.equal(
    namedPageBody(imageHeading, "移动端顶栏纸面"),
    `# 移动端顶栏纸面\n\n${imageHeading}`,
  );
  assert.equal(
    renamedPageBody(imageHeading, "移动端顶栏纸面"),
    `# 移动端顶栏纸面\n\n${imageHeading}`,
  );
  // Normal text heading is still replaced in place.
  assert.equal(
    renamedPageBody("# Old Title\n\nBody\n", "New Title"),
    "# New Title\n\nBody\n",
  );
});
