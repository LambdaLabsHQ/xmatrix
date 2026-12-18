import assert from "node:assert/strict";
import test from "node:test";

import { renderAurPkgbuild, renderAurSrcinfo } from "./render-aur-pkgbuild.mjs";

const VALID_SHA = "a".repeat(64);

test("renders matching PKGBUILD and .SRCINFO without shadowing the xmatrix CLI", () => {
  const pkgbuild = renderAurPkgbuild({ version: "5.1.28", sha256: VALID_SHA });
  const srcinfo = renderAurSrcinfo({ version: "5.1.28", sha256: VALID_SHA });

  assert.match(pkgbuild, /^pkgname=xmatrix-bin$/mu);
  assert.match(pkgbuild, /^pkgver=5\.1\.28$/mu);
  assert.match(pkgbuild, /^license=\('LicenseRef-FSL-1\.1-ALv2'\)$/mu);
  assert.match(pkgbuild, /xmatrix-desktop/u);
  assert.doesNotMatch(pkgbuild, /--no-sandbox/u);
  assert.doesNotMatch(pkgbuild, /\/usr\/bin\/xmatrix"/u);
  assert.match(pkgbuild, new RegExp(`sha256sums=\\('${VALID_SHA}'\\)`, "u"));

  assert.match(srcinfo, /^pkgbase = xmatrix-bin$/mu);
  assert.match(srcinfo, /^\tpkgver = 5\.1\.28$/mu);
  assert.match(srcinfo, new RegExp(`^\tsha256sums = ${VALID_SHA}$`, "mu"));
  assert.match(srcinfo, /^pkgname = xmatrix-bin$/mu);
});

test("rejects prerelease versions and malformed sha256 digests", () => {
  assert.throws(() => renderAurPkgbuild({ version: "5.1.28-beta.1", sha256: VALID_SHA }), /stable semver/u);
  assert.throws(() => renderAurPkgbuild({ version: "5.1.28", sha256: "not-hex" }), /64-char hex/u);
});
