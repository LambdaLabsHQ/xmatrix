#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

cache_dir="${XMATRIX_CJK_FONT_CACHE_DIR:-$HOME/.cache/xmatrix/cjk-fonts}"
user_font_dir="$HOME/.local/share/fonts/xmatrix-cjk"

has_zh_font() {
  fc-list :lang=zh 2>/dev/null | grep -q .
}

if has_zh_font; then
  exit 0
fi

# Restore from Actions cache when available (avoids ~35s apt-get install on every PR).
if [[ -n "$cache_dir" && -d "$cache_dir" ]]; then
  cached_fonts=("$cache_dir"/*.ttc "$cache_dir"/*.otf "$cache_dir"/*.ttf)
  if (( ${#cached_fonts[@]} > 0 )); then
    mkdir -p "$user_font_dir"
    for font_file in "${cached_fonts[@]}"; do
      ln -sf "$font_file" "$user_font_dir/$(basename "$font_file")"
    done
    fc-cache -f "$user_font_dir"
    if has_zh_font; then
      exit 0
    fi
  fi
fi

sudo apt-get update -qq
sudo apt-get install -y --no-install-recommends fonts-noto-cjk
fc-cache -f

# Populate the cache directory with the installed Noto CJK font files for future runs.
if [[ -n "$cache_dir" ]]; then
  mkdir -p "$cache_dir"
  while IFS= read -r font_file; do
    if [[ -f "$font_file" ]]; then
      cp -f "$font_file" "$cache_dir/$(basename "$font_file")"
    fi
  done < <(dpkg -L fonts-noto-cjk 2>/dev/null | grep -E '\.(ttc|otf|ttf)$' || true)
fi
