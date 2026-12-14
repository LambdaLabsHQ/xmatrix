# Google AdMob connector

`googleadmob` lets people and Agents read an AdMob publisher account's apps, ad
units, mediation setup, and network or mediation earnings reports from a
Channel, without opening the AdMob web console or maintaining a local OAuth
script. It is read-only: a separate Google OAuth grant on the company's Google
OAuth application, holding only `https://www.googleapis.com/auth/admob.readonly`.
The Hub requires exactly that scope on exchange and refresh, deletes the grant
on disconnect, and does not borrow Drive, Search Console, AdSense, Analytics,
Ads, Play or GCP tokens. Calls use the AdMob API (`https://admob.googleapis.com`,
v1 and read-only v1beta routes).

Registration, production deployment and native acceptance are recorded in the
Space's Connector application registration page; fixture tests alone do not
establish native acceptance.

## Connect

1. Enable the **AdMob API** (`admob.googleapis.com`) in the company OAuth
   client's Cloud project (`made-by-robot-xmatrix`).
2. Add `https://www.googleapis.com/auth/admob.readonly` to the project's OAuth
   consent configuration (Google Auth Platform → Data Access). If Google marks
   the scope Sensitive on the project, complete incremental OAuth verification
   before opening it to external users.
3. In Space **Apps → Google AdMob**, connect with the Google user who can read
   the AdMob publisher account. **Check** calls `GET /v1/accounts?pageSize=1`
   without storing the account list.

## Actions

An account is `pub-…` or `accounts/pub-…`. Google decides which publisher
accounts the connected user may read.

| Action | Returns |
| --- | --- |
| `list_accounts:*` | Publisher account resource name, publisher ID, reporting time zone and currency code |
| `list_apps:<pub-…>` | Each app's AdMob app ID (`ca-app-pub-…~…`), platform (`ANDROID` / `IOS`), display name, store ID and approval state |
| `list_adunits:<pub-…> [app=ca-app-pub-…~…]` | Each ad unit's ID (`ca-app-pub-…/…`), display name, format, app ID and ad types |
| `report:<pub-…> [type=network\|mediation] [by=…] [days=1-1095 \| start=YYYY-MM-DD end=YYYY-MM-DD] [limit=1-250] [app=ca-app-pub-…~…] [ad_unit=ca-app-pub-…/…] [platform=android\|ios] [include_today]` | Timezone-aligned Network or Mediation report table with micros converted to currency units and exact period `TOTAL` row when un-truncated |
| `api_schema:* [keyword]` | Allowlisted AdMob v1 / v1beta read-only REST gateway routes |
| `api_read:[METHOD:]/path[?k=v] [select=…]` | Structured JSON read against any allowlisted AdMob v1 / v1beta route (including `mediationGroups`, `adUnitMappings`, `adSources`, `adapters`, and `campaignReport:generate`) |

### Report details

- `type=network` (default) metrics: `ESTIMATED_EARNINGS`, `IMPRESSIONS`,
  `CLICKS`, `IMPRESSION_CTR`, `IMPRESSION_RPM`, `AD_REQUESTS`,
  `MATCHED_REQUESTS`, `MATCH_RATE`, `SHOW_RATE`. When `by` includes `ad_type`,
  `AD_REQUESTS`, `MATCH_RATE` and `IMPRESSION_RPM` are omitted because the AdMob
  API marks them incompatible with `AD_TYPE`.
- `type=mediation` metrics: `ESTIMATED_EARNINGS`, `IMPRESSIONS`, `CLICKS`,
  `IMPRESSION_CTR`, `OBSERVED_ECPM`, `AD_REQUESTS`, `MATCHED_REQUESTS`,
  `MATCH_RATE`.
- `by` is `none` or up to three dimensions (at most one time dimension among
  `date`, `month`, `week`). Common dimensions: `date`, `month`, `week`, `app`,
  `ad_unit`, `format`, `platform`, `country`, `os_version`, `sdk_version`,
  `app_version`, `serving_restriction`. Network adds `ad_type`; Mediation adds
  `ad_source`, `ad_source_instance`, `mediation_group`. Defaults:
  `type=network by=date days=7 limit=50`.
- Days are whole calendar days in the account's `reportingTimeZone`, read from
  `GET /v1/accounts/<pub-…>` before each report: the range ends yesterday unless
  `include_today` is passed (today's figures are estimates and keep changing).
- Currency metrics (`ESTIMATED_EARNINGS`, `IMPRESSION_RPM`, `OBSERVED_ECPM`) are
  converted from AdMob integer micros (`1_000_000` micros = `1.00` unit) to
  exact decimal strings.

## What the API does not expose publicly

- **Writes (creating apps, ad units, ad unit mappings, mediation groups and A/B
  experiments).** AdMob's `v1beta` mutation endpoints require Google's
  limited-access allowlisting (`admob.monetization`) per Cloud project and are
  not publicly open in Discovery OAuth scopes. This connector intentionally has
  no write actions.
- **Linking an app to Google Play / App Store and payment history.** Store
  linking and payment/payout details are not covered by `admob.readonly`; manage
  them in the AdMob console (and read AdSense payouts via `@googleadsense`).
