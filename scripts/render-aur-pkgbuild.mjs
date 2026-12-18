#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runCliMain } from "./cli-entrypoint.mjs";

const STABLE_VERSION_PATTERN = /^\d+\.\d+\.\d+$/u;
const SHA256_PATTERN = /^[0-9a-f]{64}$/u;

export function assertValidAurInputs({ version, sha256 }) {
  if (!STABLE_VERSION_PATTERN.test(version)) {
    throw new Error(`AUR xmatrix-bin only publishes stable semver versions; got: ${version}`);
  }
  if (!SHA256_PATTERN.test(sha256)) {
    throw new Error(`Expected lowercase 64-char hex sha256; got: ${sha256}`);
  }
}

export function renderAurPkgbuild({ version, sha256, pkgrel = 1 }) {
  assertValidAurInputs({ version, sha256 });
  const sourceUrl = `https://xmatrix.page/api/desktop/releases/stable/xMatrix-\${pkgver}-x64.tar.gz`;
  return `# Maintainer: xMatrix Team <support@xmatrix.page>
pkgname=xmatrix-bin
pkgver=${version}
pkgrel=${pkgrel}
pkgdesc="Collaborate with AI coding agents (official desktop client)"
arch=('x86_64')
url="https://xmatrix.page"
license=('LicenseRef-FSL-1.1-ALv2')
depends=('alsa-lib' 'gtk3' 'libnotify' 'libxss' 'libxtst' 'nss')
optdepends=('org.freedesktop.secrets: store session secrets in a system keyring')
provides=('xmatrix-desktop')
conflicts=('xmatrix-desktop')
options=('!strip' '!debug')
source=("xMatrix-\${pkgver}-x64.tar.gz::${sourceUrl}")
sha256sums=('${sha256}')

package() {
  local unpacked
  unpacked="$(find "\${srcdir}" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  if [[ -z "\${unpacked}" ]]; then
    echo "Could not locate extracted xMatrix directory in \${srcdir}" >&2
    return 1
  fi

  install -dm755 "\${pkgdir}/opt/xmatrix" "\${pkgdir}/usr/bin" \\
    "\${pkgdir}/usr/share/applications" "\${pkgdir}/usr/share/icons/hicolor/512x512/apps"
  cp -a "\${unpacked}/." "\${pkgdir}/opt/xmatrix/"

  # Expose as xmatrix-desktop so it does not shadow the xmatrix CLI binary.
  local bin_path="\${pkgdir}/opt/xmatrix/xmatrix"
  if [[ ! -x "\${bin_path}" && -x "\${pkgdir}/opt/xmatrix/xMatrix" ]]; then
    bin_path="\${pkgdir}/opt/xmatrix/xMatrix"
  fi
  ln -sf "/opt/xmatrix/$(basename "\${bin_path}")" "\${pkgdir}/usr/bin/xmatrix-desktop"

  if [[ -f "\${pkgdir}/opt/xmatrix/resources/icon.png" ]]; then
    install -Dm644 "\${pkgdir}/opt/xmatrix/resources/icon.png" \\
      "\${pkgdir}/usr/share/icons/hicolor/512x512/apps/xmatrix.png"
  fi

  cat > "\${pkgdir}/usr/share/applications/xmatrix.desktop" <<'DESKTOP'
[Desktop Entry]
Name=xMatrix
Comment=Collaborate with AI coding agents
Exec=/usr/bin/xmatrix-desktop %U
Terminal=false
Type=Application
Icon=xmatrix
StartupWMClass=xMatrix
Categories=Utility;Development;
MimeType=x-scheme-handler/xmatrix;
DESKTOP
}
`;
}

export function renderAurSrcinfo({ version, sha256, pkgrel = 1 }) {
  assertValidAurInputs({ version, sha256 });
  const sourceUrl = `https://xmatrix.page/api/desktop/releases/stable/xMatrix-${version}-x64.tar.gz`;
  return `pkgbase = xmatrix-bin
\tpkgdesc = Collaborate with AI coding agents (official desktop client)
\tpkgver = ${version}
\tpkgrel = ${pkgrel}
\turl = https://xmatrix.page
\tarch = x86_64
\tlicense = LicenseRef-FSL-1.1-ALv2
\tdepends = alsa-lib
\tdepends = gtk3
\tdepends = libnotify
\tdepends = libxss
\tdepends = libxtst
\tdepends = nss
\toptdepends = org.freedesktop.secrets: store session secrets in a system keyring
\tprovides = xmatrix-desktop
\tconflicts = xmatrix-desktop
\toptions = !strip
\toptions = !debug
\tsource = xMatrix-${version}-x64.tar.gz::${sourceUrl}
\tsha256sums = ${sha256}

pkgname = xmatrix-bin
`;
}

export async function writeAurPackageFiles({ outputDirectory, version, sha256, pkgrel = 1 }) {
  const dir = path.resolve(outputDirectory);
  await mkdir(dir, { recursive: true });
  await Promise.all([
    writeFile(path.join(dir, "PKGBUILD"), renderAurPkgbuild({ version, sha256, pkgrel }), "utf8"),
    writeFile(path.join(dir, ".SRCINFO"), renderAurSrcinfo({ version, sha256, pkgrel }), "utf8"),
  ]);
  return [path.join(dir, "PKGBUILD"), path.join(dir, ".SRCINFO")];
}

async function main(argv) {
  let outputDirectory = "";
  let version = "";
  let sha256 = "";
  let pkgrel = 1;
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag === "--out") { outputDirectory = value ?? ""; i += 1; }
    else if (flag === "--version") { version = value ?? ""; i += 1; }
    else if (flag === "--sha256") { sha256 = value ?? ""; i += 1; }
    else if (flag === "--pkgrel") { pkgrel = Number(value ?? "1"); i += 1; }
  }
  if (!outputDirectory || !version || !sha256 || !Number.isInteger(pkgrel) || pkgrel < 1) {
    throw new Error(
      "Usage: node scripts/render-aur-pkgbuild.mjs --out <dir> --version <X.Y.Z> --sha256 <hex> [--pkgrel <n>]",
    );
  }
  await writeAurPackageFiles({ outputDirectory, version, sha256, pkgrel });
}

await runCliMain(import.meta.url, () => main(process.argv.slice(2)), { errorStack: true });
