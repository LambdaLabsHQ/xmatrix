//! Reading a harness's local sign-in only on its owner's word.
//!
//! Some harnesses (Cursor, and OpenCode before 2.2.0) offer no official way
//! to ask for their quota: the only answer is to read the sign-in that harness stored for itself and call
//! the provider's dashboard with it. That sign-in exists for the harness, not
//! as permission for xMatrix to use it, so its reader takes a
//! [`SignInReadGrant`] — a person's explicit, per-machine permission — and
//! opens no credential source without one.
//!
//! A grant is bound to the sign-in it was first used with: a local-only
//! fingerprint of that account, keyed by a random per-grant key so it cannot
//! be compared across grants or machines. When the account or credential
//! changes, the reader reports [`GrantedRead::SignInChanged`] instead of
//! asking the provider, and the caller voids the grant.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::usage::LlmUsage;

/// A person's permission to read one harness's local sign-in on this machine,
/// only to ask that harness's provider for its own usage. It never leaves the
/// machine: the fingerprint is compared here and nowhere else.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SignInReadGrant {
    /// Random per-grant key the fingerprint is keyed with.
    pub key: String,
    /// Fingerprint of the sign-in the grant is bound to; `None` until the
    /// first read under the grant binds it.
    #[serde(rename = "signIn", default, skip_serializing_if = "Option::is_none")]
    pub sign_in: Option<String>,
}

impl SignInReadGrant {
    /// A new, unbound grant under `key` (the caller supplies the randomness).
    pub fn new(key: impl Into<String>) -> Self {
        Self {
            key: key.into(),
            sign_in: None,
        }
    }
}

/// What a read under a grant did.
#[derive(Clone, Debug)]
pub enum GrantedRead {
    /// No grant, or every quota probe is switched off: nothing was opened or read.
    Closed,
    /// The sign-in differs from the one the grant is bound to. The provider
    /// was not asked; the grant is void and its last reading must be dropped.
    SignInChanged,
    /// The sign-in's token has expired. The provider was not asked and the
    /// token was not refreshed on the harness's behalf; its last reading is
    /// dropped until the harness signs in again.
    SignInExpired,
    /// Read under the grant. `bound` is the fingerprint this read bound an
    /// unbound grant to, for the caller to keep with the grant.
    Read {
        usage: Option<LlmUsage>,
        bound: Option<String>,
    },
}

/// How a sign-in compares with the grant it is read under.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum GrantMatch {
    /// The grant's own sign-in; `bound` is set when this read binds it.
    Same {
        bound: Option<String>,
    },
    Changed,
}

pub(crate) fn match_grant(grant: &SignInReadGrant, token: &str) -> GrantMatch {
    let fingerprint = sign_in_fingerprint(&grant.key, token);
    match grant.sign_in.as_deref() {
        None => GrantMatch::Same {
            bound: Some(fingerprint),
        },
        Some(bound) if bound == fingerprint => GrantMatch::Same { bound: None },
        Some(_) => GrantMatch::Changed,
    }
}

/// The account a credential signs in as: a JWT's subject when the token is
/// one (so a refreshed token of the same account keeps its grant), else the
/// credential itself (an API key).
fn sign_in_identity(token: &str) -> String {
    jwt_subject(token)
        .map(|subject| format!("sub:{subject}"))
        .unwrap_or_else(|| format!("credential:{token}"))
}

fn jwt_subject(token: &str) -> Option<String> {
    use base64::Engine;
    let mut parts = token.split('.');
    let (_, payload, _) = (parts.next()?, parts.next()?, parts.next()?);
    if parts.next().is_some() {
        return None;
    }
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(payload.trim_end_matches('='))
        .ok()?;
    let claims: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    claims
        .get("sub")
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|subject| !subject.is_empty())
        .map(str::to_string)
}

/// Keyed digest of the sign-in's account; meaningful only beside its grant.
pub(crate) fn sign_in_fingerprint(key: &str, token: &str) -> String {
    let mut digest = Sha256::new();
    digest.update(b"xmatrix-sign-in-read-grant-v1\0");
    digest.update(key.as_bytes());
    digest.update(b"\0");
    digest.update(sign_in_identity(token).as_bytes());
    crate::host::lowercase_hex(&digest.finalize())
}

/// Shared granted HTTP quota fetch: verifies/binds `grant` against `token`,
/// checks the per-provider account meter cache, fetches JSON, parses, and stores.
pub(crate) async fn read_under_grant(
    meter: super::cache::AccountMeter,
    vendor: &str,
    force: bool,
    grant: &SignInReadGrant,
    token: &str,
    build_request: impl FnOnce(&str) -> reqwest::RequestBuilder,
    parse: impl FnOnce(&serde_json::Value) -> Option<LlmUsage>,
) -> GrantedRead {
    let cache = super::cache::account_meter_cache(meter);
    let bound = match match_grant(grant, token) {
        GrantMatch::Same { bound } => bound,
        GrantMatch::Changed => {
            cache.clear();
            return GrantedRead::SignInChanged;
        }
    };
    if let Some(cached) = cache.hit_unless_forced(force || bound.is_some()) {
        return GrantedRead::Read {
            usage: cached,
            bound,
        };
    }
    let Some(value) = cache.fetch_json(vendor, build_request(token)).await else {
        return GrantedRead::Read { usage: None, bound };
    };
    let usage = parse(&value);
    cache.store(usage.clone());
    GrantedRead::Read { usage, bound }
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;

    fn jwt(sub: &str, iat: u64) -> String {
        let enc = |v: serde_json::Value| {
            base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(v.to_string())
        };
        format!(
            "{}.{}.signature",
            enc(serde_json::json!({"alg": "HS256"})),
            enc(serde_json::json!({"sub": sub, "iat": iat}))
        )
    }

    #[test]
    fn grant_binding_refresh_mismatch_and_fingerprint_isolation() {
        for (first, same, other) in [
            (jwt("user_a", 1), jwt("user_a", 2), jwt("user_b", 2)),
            ("key_one".into(), "key_one".into(), "key_two".into()),
        ] {
            let grant = SignInReadGrant::new("grant-key");
            let GrantMatch::Same { bound: Some(bound) } = match_grant(&grant, &first) else {
                panic!("first read must bind");
            };
            let bound_grant = SignInReadGrant {
                sign_in: Some(bound),
                ..grant
            };
            assert_eq!(
                match_grant(&bound_grant, &same),
                GrantMatch::Same { bound: None }
            );
            assert_eq!(match_grant(&bound_grant, &other), GrantMatch::Changed);
        }

        let token = jwt("user_sentinel", 1);
        let (one, two) = (
            sign_in_fingerprint("key-one", &token),
            sign_in_fingerprint("key-two", &token),
        );
        assert_ne!(one, two);
        for fp in [&one, &two] {
            assert!(!fp.contains("user_sentinel") && !token.contains(fp.as_str()));
        }
    }
}
