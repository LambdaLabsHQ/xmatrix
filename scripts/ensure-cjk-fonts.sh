#!/usr/bin/env bash
set -euo pipefail

if ! fc-list :lang=zh | grep -q .; then
  sudo apt-get update -qq
  sudo apt-get install -y --no-install-recommends fonts-noto-cjk
  fc-cache -f
fi
