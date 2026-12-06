#!/usr/bin/env bash
# Deploy the Mail IMAP/SMTP egress relay to Cloud Run. Run as a project owner
# (for example in Google Cloud Shell):   PROJECT=<project-id> TOKEN_SHA256=<hex> bash deploy.sh
# TOKEN_SHA256 is the SHA-256 of the Hub's CONNECTOR_MAIL_RELAY_TOKEN; it is
# not a secret. Prints the service URL to store as CONNECTOR_MAIL_RELAY_URL.
set -euo pipefail
export REGION="${REGION:-asia-east1}"
HERE="$(cd "$(dirname "$0")" && pwd)"
exec bash "$HERE/../cloud-run-relay.sh" "$HERE" "mail-relay" "MAIL_RELAY_TOKEN_SHA256" "30"
