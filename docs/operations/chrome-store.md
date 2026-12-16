# Chrome Web Store releases

The [production train](../../.github/workflows/production-release.yml) builds
the extension from the same preflight commit as a stable Web release. The
package uses the tag's stamped `version.json`, including for a later Web wave.
Beta and client-only releases cannot submit. A separate job verifies the ZIP
digest and manifest and submits the existing
[xMatrix listing](https://chromewebstore.google.com/detail/kaickfjmldmlelnfijaahialjpnebnak)
only after a successful deployment receipt. The Web deployment receipt covers
Web. The Chrome job summary records the extension version, SHA-256 and store
state separately.

## Update the store listing

The [Chrome Web Store API](https://developer.chrome.com/docs/webstore/api/reference/rest)
uploads a package. Chrome takes the title and summary from its manifest.
Google manages the remaining [listing fields](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
in the dashboard. The build exports the [English materials](../../apps/chrome-extension/store/listing.md)
from the same checkout as a separate `chrome-listing-<run id>-<attempt>`
artifact. Download it from the run or through the GitHub API with the CLI.

```sh
gh run download "$RUN_ID" --name "chrome-listing-$RUN_ID-$ATTEMPT" --dir chrome-listing
```

If the download expires or fails, use `apps/chrome-extension/store` at
that release tag. Follow `listing.md` once the preceding review has cleared.
Coordinate with the stable release owner so the next upload does not pick up
a partial draft. Only the release train uploads extension code. A listing-only
review can defer the next package until a later stable Web release.

## Activate once

Use a dedicated Google Cloud service account and workload identity pool.
An administrator runs the following in a Google Cloud Shell with the approved
project selected. Check existing resources before creating anything. Leave an
existing publisher binding in place until its owner approves a migration.

```bash
set -euo pipefail
project="$(gcloud config get-value project)"
number="$(gcloud projects describe "$project" --format='value(projectNumber)')"
account="xmatrix-chrome-store@$project.iam.gserviceaccount.com"
pool="projects/$number/locations/global/workloadIdentityPools/xmatrix-chrome"
gcloud services enable chromewebstore.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
gcloud iam service-accounts create xmatrix-chrome-store --display-name='xMatrix Chrome store'
gcloud iam workload-identity-pools create xmatrix-chrome --location=global
condition="$(cat <<'CEL'
assertion.repository_id == '1404687835' &&
assertion.repository_owner_id == '274099744' &&
assertion.environment == 'production' &&
assertion.event_name == 'workflow_dispatch' &&
assertion.ref.matches('^refs/tags/xmatrix-v[0-9]+[.][0-9]+[.][0-9]+([+]wave[.][0-9]+)?$') &&
assertion.workflow_ref == 'LambdaLabsHQ/xmatrix/.github/workflows/production-release.yml@' + assertion.ref
CEL
)"
gcloud iam workload-identity-pools providers create-oidc github \
  --workload-identity-pool=xmatrix-chrome --location=global \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping='google.subject=assertion.sub,attribute.repository_id=assertion.repository_id' \
  --attribute-condition="$condition"
gcloud iam service-accounts add-iam-policy-binding "$account" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/$pool/attribute.repository_id/1404687835"
printf 'CHROME_STORE_PROVIDER=%s/providers/github\nCHROME_STORE_SERVICE_ACCOUNT=%s\n' "$pool" "$account"
```

1. In the [Chrome developer dashboard](https://chrome.google.com/webstore/devconsole),
   select the publisher that owns the listing. Under Account, [link the account email](https://developer.chrome.com/docs/webstore/service-accounts)
   and copy the publisher ID. This grant covers that publisher's items.
   No service account key or project role is needed.
2. Set the two printed **repository Actions variables** in
   [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix/settings/variables/actions).
   Check the current listing, disclosures, draft and review status. The train
   must be the only uploader once enabled. Set `CHROME_STORE_PUBLISHER_ID` to
   the publisher ID last to enable the next stable Web train.
3. Check that run's `chrome-store` summary and the matching version in the
   dashboard. The [v2 API](https://developer.chrome.com/docs/webstore/using-api)
   requests normal review and automatic publication on approval.
   `PENDING_REVIEW` confirms submission. Only `PUBLISHED` confirms publication.
   Check the public listing and an idle store installation after approval.
   Unpacked previews keep their separate local reload procedure.

## Recovery

- An older or identical release leaves the live version or same-version review
  untouched. `DEFERRED` means a different review is active. The next stable Web
  train after that review picks up the latest changes. No review is cancelled.
- A warning, rejection, staged release, ambiguous version, upload timeout or
  failed confirmation requires checking the dashboard. Resolve listing issues
  there. For a transient failure, rerun only the failed job of the original
  immutable train while its seven-day artifact is available. If a draft is
  uncertain, wait for the next higher stable version. Never publish a draft
  whose origin cannot be established.
- Remove `CHROME_STORE_PUBLISHER_ID` to pause future submissions. This leaves
  the current review intact. To withdraw access, remove the publisher binding
  and federation grant. Ship fixes via the next verified beta and higher stable
  Web version. Do not replace an existing version.
