#!/usr/bin/env bash
# Shared Cloud Run deployment helper for stateless egress relays
# (deploy/bing-relay, deploy/mail-relay). Called by each relay's deploy.sh.
#
# The build runs as its own service account holding only the Cloud Build
# builder role, and the service runs as one holding no role, so the project's
# default compute account is neither used nor granted anything.
set -euo pipefail
SOURCE_DIR="${1:?pass the relay source directory as arg 1}"
DEFAULT_SERVICE="${2:?pass the default Cloud Run service name as arg 2}"
TOKEN_ENV_VAR="${3:?pass the token SHA-256 env var name as arg 3}"
TIMEOUT="${4:-15}"

PROJECT="${PROJECT:?set PROJECT to the Google Cloud project to deploy into}"
REGION="${REGION:-us-central1}"
SERVICE="${SERVICE:-$DEFAULT_SERVICE}"
[[ "${TOKEN_SHA256:-}" =~ ^[a-f0-9]{64}$ ]] || { echo "TOKEN_SHA256 must be a lowercase hex SHA-256" >&2; exit 1; }
cd "$SOURCE_DIR"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com iam.googleapis.com --project "$PROJECT"

account() {
  local name="$1" title="$2" email="$1@$PROJECT.iam.gserviceaccount.com"
  gcloud iam service-accounts describe "$email" --project "$PROJECT" >/dev/null 2>&1 ||
    gcloud iam service-accounts create "$name" --project "$PROJECT" --display-name "$title" >/dev/null
  echo "$email"
}
BUILDER="$(account "$SERVICE-build" "Builds the $SERVICE Cloud Run service")"
RUNTIME="$(account "$SERVICE-run" "Runs the $SERVICE Cloud Run service (no roles)")"
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$BUILDER" \
  --role roles/cloudbuild.builds.builder --condition None >/dev/null

gcloud run deploy "$SERVICE" --project "$PROJECT" --region "$REGION" --source . \
  --build-service-account "projects/$PROJECT/serviceAccounts/$BUILDER" --service-account "$RUNTIME" \
  --allow-unauthenticated --set-env-vars "$TOKEN_ENV_VAR=$TOKEN_SHA256" \
  --cpu 1 --memory 256Mi --min-instances 0 --max-instances 2 --concurrency 20 --timeout "$TIMEOUT" --quiet
gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" --format 'value(status.url)'
