# Google sign-in for xMatrix

The production Google Auth Platform project is [xMatrix Login](https://console.cloud.google.com/auth/clients?project=xmatrix-login-prod) (588431051389), co-owned by `hello@xmatrix.sh` and `madebyrobot.llc@gmail.com` (migrating off `.sh`). Its external Web application handles sign-in for both stable and beta. Google Picker and connectors use a separate application in made-by-robot-xmatrix (218762573462).

Keep both exact redirect URIs registered during the domain migration.

- https://auth.xmatrix.page/api/auth/callback/google
- https://xmatrix-hub.xmatrix.sh/api/auth/callback/google

Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET together in the GitHub production environment before requesting a Hub release. The release deploys them to the same Worker version and checks the binding names before traffic shifts. An incomplete pair blocks deployment. Omitting both preserves existing Worker secrets.

Check the client ID and redirect URI returned by the Google sign-in start route on both Web origins. Verify an existing account can still reach its Spaces. If a rotation fails, restore the last known working pair through the same release process. Keep the previous client until verification is complete.
