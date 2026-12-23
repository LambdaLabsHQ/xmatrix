# X Ads API v12 pinned reference specifications

These files are unmodified snapshots of the official X Ads API v12 Markdown
reference pages retrieved on 2026-12-23 from `https://docs.x.com/x-ads-api/llms.txt`:

- `campaign-management-reference.md` — `https://docs.x.com/x-ads-api/campaign-management/reference.md`
  SHA-256: `d5f61486093f2a089918cc10c5cc371a13a4b03f1c6c7a8333e7c452563369f3`
- `creatives-reference.md` — `https://docs.x.com/x-ads-api/creatives/reference.md`
  SHA-256: `a187cb3313be3474783773b5301983842fc25c27bff83a104debaa543e7d36b5`
- `audiences-reference.md` — `https://docs.x.com/x-ads-api/audiences/reference.md`
  SHA-256: `b0d33363c71d5a99cd29f0137b1ee9c1ccbbd0c0a158d5ecf4680d43434b52bd`
- `analytics.md` — `https://docs.x.com/x-ads-api/analytics.md`
  SHA-256: `d56d32519eb188934b8a9c2cf28b38eee3be4b4762cc872d0eb7ef52b7338b51`

`pnpm xads:generate` compiles these pinned Markdown reference specs into the
Hub's X Ads API v12 operation & parameter catalog
(`packages/hub/src/connectors/generated/x-ads.json`). `pnpm xads:check` is a
drift check: the generated catalog must match this snapshot. Neither the
generator nor the Hub fetches a remote schema at runtime.

To refresh, download the updated Markdown pages from `docs.x.com`, update the
hashes above, run `pnpm xads:generate`, and run the connector tests
(`packages/hub/test/connector-x-actions.test.mjs`).
