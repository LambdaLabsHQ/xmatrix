#!/usr/bin/env bash
# Install kache (https://github.com/kunobi-ninja/kache) on Unix runners and wire
# it up as RUSTC_WRAPPER. Windows runners use setup-kache.ps1. Cargo keeps the
# default in-package target dir (packages/cli-rs/target) so concurrent jobs and
# worktrees stay isolated; do not redirect CARGO_TARGET_DIR.
set -euo pipefail

version="${KACHE_VERSION:-2.5.1}"
system="$(uname -s)"
machine="$(uname -m)"

case "${system}-${machine}" in
  Linux-x86_64)
    target="x86_64-unknown-linux-musl"
    ;;
  Linux-aarch64 | Linux-arm64)
    target="aarch64-unknown-linux-musl"
    ;;
  Darwin-x86_64)
    target="x86_64-apple-darwin"
    ;;
  Darwin-arm64)
    target="aarch64-apple-darwin"
    ;;
  *)
    echo "kache has no release for ${system}-${machine}; building without a compile cache"
    exit 0
    ;;
esac

install_root="${HOME}/.local/accelerator-ci/kache"
install_dir="${install_root}/v${version}"
kache_bin="${install_dir}/kache"
kache_engine_bin="${install_dir}/kache-engine"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
kache_config="${repo_root}/scripts/kache.toml"
if [[ ! -f "${kache_config}" ]]; then
  echo "required kache configuration is missing: ${kache_config}" >&2
  exit 1
fi

if [[ ! -x "${kache_bin}" || ! -x "${kache_engine_bin}" ]]; then
  tmp_root="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
  asset="${tmp_root}/kache-${target}.tar.gz"
  checksum="${asset}.sha256"
  extract_dir="${tmp_root}/kache-${target}"
  rm -rf "${asset}" "${checksum}" "${extract_dir}"
  mkdir -p "${install_dir}" "${extract_dir}"

  base_url="https://github.com/kunobi-ninja/kache/releases/download/v${version}"
  if ! curl -fsSL --http1.1 --retry 8 --retry-all-errors --retry-delay 2 "${base_url}/$(basename "${asset}")" -o "${asset}"; then
    echo "kache download failed; building without a compile cache" >&2
    exit 0
  fi
  if ! curl -fsSL --http1.1 --retry 8 --retry-all-errors --retry-delay 2 "${base_url}/$(basename "${checksum}")" -o "${checksum}"; then
    echo "kache checksum download failed; building without a compile cache" >&2
    exit 0
  fi
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "${tmp_root}" && sha256sum -c "$(basename "${checksum}")")
  else
    (cd "${tmp_root}" && shasum -a 256 -c "$(basename "${checksum}")")
  fi

  tar -xzf "${asset}" -C "${extract_dir}"
  for bin_name in kache kache-engine; do
    found_bin="$(find "${extract_dir}" -type f -name "${bin_name}" -perm -u+x | head -n 1)"
    if [[ -z "${found_bin}" ]]; then
      echo "${bin_name} binary not found in release archive" >&2
      exit 1
    fi
    install -m 0755 "${found_bin}" "${install_dir}/${bin_name}"
  done
  for optional_bin in kache-cl kache-clang-cl; do
    found_bin="$(find "${extract_dir}" -type f -name "${optional_bin}" -perm -u+x | head -n 1 || true)"
    if [[ -n "${found_bin}" ]]; then
      install -m 0755 "${found_bin}" "${install_dir}/${optional_bin}"
    fi
  done
fi

cache_dir="${KACHE_CACHE_DIR:-${HOME}/.cache/kache}"
mkdir -p "${cache_dir}"

"${kache_bin}" --version || true
echo "${install_dir}" >> "${GITHUB_PATH}"
{
  echo "RUSTC_WRAPPER=${kache_bin}"
  echo "KACHE_CACHE_DIR=${cache_dir}"
  echo "KACHE_CONFIG=${kache_config}"
  echo "KACHE_CACHE_EXECUTABLES=true"
} >> "${GITHUB_ENV}"
echo "kache enabled: wrapper=${kache_bin} cache=${cache_dir} config=${kache_config} cache_executables=true"
