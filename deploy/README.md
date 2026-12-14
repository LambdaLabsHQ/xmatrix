# Deployment profiles

The committed Wrangler configs (`packages/hub/wrangler.toml`,
`apps/web/wrangler.jsonc`) describe
the product: bindings, Durable Object classes and migrations, product flags,
and default resource names. A profile in `profiles/` describes one deployment.
`scripts/deploy-config.mjs` merges the two:

```sh
node scripts/deploy-config.mjs render <profile>        # writes wrangler.generated.<profile>.* next to each config
node scripts/deploy-config.mjs env <profile> [web-beta] # origins and rendered config paths as KEY=VALUE
pnpm --dir packages/hub exec wrangler deploy --config wrangler.generated.<profile>.toml
```

Any string in a profile may be `{ "env": "NAME" }`; it is read from the
environment at render time and rendering fails if it is unset.

| Field | Meaning |
| --- | --- |
| `cloudflare.accountId` | Account the Workers deploy to. |
| `billing` | Optional path (from the repository root) to a billing package. Its `src/index.ts` replaces `@xmatrix/billing` in the Hub bundle. Without it nothing is metered: an account may create any number of Spaces, and every Space admits any number of members and messages. The official deployments name their own plan policy here. |
| `hub.config` | Committed Hub config to render (default `packages/hub/wrangler.toml`). |
| `hub.workerName`, `web.workerName` | Worker script names. |
| `hub.origin`, `web.origin` | Bare `https://` origins. By default they become the custom-domain routes and the Hub's `HUB_URL` / `APP_URL`, and the Web build's `NEXT_PUBLIC_*` URLs. |
| `hub.externalDnsOrigins`, `web.externalDnsOrigins`, `web.beta.externalDnsOrigins` | Optional list of distinct origins already declared on the same Worker (primary, auth, site or legacy). Wrangler omits these custom domains so that an external router can manage their DNS. All origin variables and trust settings stay unchanged. |
| `web.hubServiceBinding`, `web.beta.hubServiceBinding` | Optional boolean. When `true`, renders a Cloudflare Worker Service Binding (`XMATRIX_HUB`) pointing directly to `hub.workerName` so server-side Web → Hub subrequests bypass public DNS/TLS and same-zone SaaS recursion while keeping `XMATRIX_HUB_ORIGIN` as the canonical URL/fallback. |
| `hub.placementRegion` | Optional Smart Placement region, normally the database's region. |
| `hub.workersDev`, `hub.previewUrls`, `web.workersDev`, `web.previewUrls` | Optional `workers.dev` and preview URL switches. |
| `hub.hyperdrive` | Hyperdrive config id for every `[[hyperdrive]]` binding the deployment keeps. A single-database deployment binds only `RELAY_POSTGRES` and omits `RELAY_POSTGRES_SHARD_1`. |
| `hub.vars` | Deployment-owned Hub vars: `AUTH_COOKIE_DOMAIN`, `AUTH_COOKIE_PREFIX`, `XMATRIX_EMAIL_FROM`, `PLATFORM_ADMIN_EMAILS`, `PLATFORM_ADMIN_SPACE_ID`, `SUPPORT_SPACE_ID` (the Space that receives support handoffs; defaults to the platform admin Space), and `RELAY_POSTGRES_SHARD_<n>_ID` for each extra database shard binding. A var may live in the committed config or the profile, never both. |
| `hub.omitBindings`, `web.omitBindings` | Optional bindings this deployment does not provision (for example `RELAY_POSTGRES_SHARD_1`, `RELEASE_ASSETS`). |
| `web.siteOrigin` | Optional second origin where the stable Web serves the marketing site (its pages, Markdown, robots and sitemap) beside `web.origin`. Canonical URLs, the sitemap and robots name this origin (`NEXT_PUBLIC_SITE_URL`), so search engines index the site there while every page still answers at `web.origin`. Any other path at it is redirected to `web.origin` (`apps/web/site-host.mjs`), because sign-in and signed-in surfaces need the session cookie, which this origin sits outside of. The Hub does not trust it. By default it is rendered as a second custom domain of the stable Web only, so its zone must be in `cloudflare.accountId`. |
| `web.beta` | Optional beta Web that every beta release deploys. It accepts `workerName`, `origin`, `siteOrigin`, `legacyOrigins`, `externalDnsOrigins`, `workersDev` and `previewUrls`. `web` is then the stable Web, which only stable releases deploy. The component `web-beta` renders it (`wrangler.generated.<profile>-beta.json`) and `env <profile> web-beta` gives its build URLs. Its origin becomes the Hub's `APP_BETA_URL`, trusted exactly like `APP_URL`, and must sit inside `AUTH_COOKIE_DOMAIN`. |
| `web.beta.siteOrigin` | Optional site origin of the beta Web, arranged as `web.siteOrigin` is beside `web.origin`: the marketing site answers there, the beta build's canonical URLs name it, and any other path is redirected to `web.beta.origin`. It shows the site at an address of its own before a stable carries it to `web.siteOrigin`. Like every beta origin it stays out of search: the beta build's robots disallows everything and its pages answer `noindex`. The Hub does not trust it. By default it is rendered as a second custom domain of the beta Web only, so its zone must be in `cloudflare.accountId`. |

`production.json` is the official xMatrix deployment and is
used by the release workflows. Its identity — account, Hyperdrive ids,
operator emails and Space ids — is read through env references from the
release environments' secrets (`CLOUDFLARE_ACCOUNT_ID`, `XMATRIX_HYPERDRIVE_ID`,
`XMATRIX_HYPERDRIVE_SHARD_1_ID`, `XMATRIX_PLATFORM_ADMIN_EMAILS`,
`XMATRIX_PLATFORM_ADMIN_SPACE_ID`), so the profile ships in the public source
and the values do not. `node scripts/deploy-config.mjs origin <profile> hub|web|web-beta`
prints one public origin without reading those secrets. `ci.json` holds placeholder values for the CI bundle check, and
`example.json` shows the profile shape.

## Production DNS ownership

The external router serves `auth.xmatrix.page`, `hub.xmatrix.page` and
`beta.xmatrix.page` through service bindings. After deploying the Hub and
beta Web, verify that their DNS aliases still resolve through the geographic
router and that the Hub health endpoints and beta `/app` respond over HTTPS.
Keep the external entries during an application rollback. To return DNS to
Wrangler, first arrange a controlled handoff from the external router, then
remove the matching exclusions in a CI-validated release.
