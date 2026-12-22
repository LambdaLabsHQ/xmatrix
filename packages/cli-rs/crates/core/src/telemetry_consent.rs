//! Network diagnostics consent gate backed by `GET /api/me/diagnostics`.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Deserialize;

use crate::config::{self, CliConfig, DO_NOT_TRACK_ENV, TELEMETRY_ENV, parse_bool_setting};
use crate::http;
use crate::protocol::{HubRoutes, with_route};

pub const CONSENT_FRESH: Duration = Duration::from_secs(10 * 60);
const CONSENT_READ_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum DiagnosticsRegime {
    ConsentRequired,
    DefaultOk,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum DiagnosticsChoice {
    OptedIn,
    OptedOut,
}

impl DiagnosticsChoice {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::OptedIn => "opted-in",
            Self::OptedOut => "opted-out",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticsConsent {
    pub account_regime: DiagnosticsRegime,
    pub request_regime: DiagnosticsRegime,
    #[serde(default, deserialize_with = "lenient_choice")]
    pub choice: Option<DiagnosticsChoice>,
}

fn lenient_choice<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Option<DiagnosticsChoice>, D::Error> {
    Ok(
        match Option::<String>::deserialize(deserializer)?.as_deref() {
            Some("opted-in") => Some(DiagnosticsChoice::OptedIn),
            Some("opted-out") => Some(DiagnosticsChoice::OptedOut),
            _ => None,
        },
    )
}

pub fn is_beta_version(version: &str) -> bool {
    version.contains("-beta")
}

pub fn local_choice_with(
    config: &CliConfig,
    env: &impl Fn(&str) -> Option<String>,
) -> Option<DiagnosticsChoice> {
    let enabled = env(TELEMETRY_ENV)
        .and_then(|raw| parse_bool_setting(&raw))
        .or(config.telemetry)?;
    Some(if enabled {
        DiagnosticsChoice::OptedIn
    } else {
        DiagnosticsChoice::OptedOut
    })
}

pub fn telemetry_decision(
    local: Option<DiagnosticsChoice>,
    do_not_track: bool,
    beta: bool,
    consent: Option<(&DiagnosticsConsent, Duration)>,
) -> bool {
    if local == Some(DiagnosticsChoice::OptedOut) {
        return false;
    }
    let Some((consent, _)) = consent.filter(|(_, age)| *age <= CONSENT_FRESH) else {
        return false;
    };
    match local.or(consent.choice) {
        Some(DiagnosticsChoice::OptedIn) => true,
        Some(DiagnosticsChoice::OptedOut) => false,
        None => {
            !do_not_track
                && beta
                && consent.account_regime == DiagnosticsRegime::DefaultOk
                && consent.request_regime == DiagnosticsRegime::DefaultOk
        }
    }
}

fn do_not_track_with(env: &impl Fn(&str) -> Option<String>) -> bool {
    env(DO_NOT_TRACK_ENV).and_then(|raw| parse_bool_setting(&raw)) == Some(true)
}

#[derive(Default)]
pub struct ConsentGate {
    last: Mutex<Option<(DiagnosticsConsent, Instant)>>,
}

impl ConsentGate {
    pub const fn new() -> Self {
        Self {
            last: Mutex::new(None),
        }
    }

    pub fn invalidate(&self) {
        if let Ok(mut last) = self.last.lock() {
            *last = None;
        }
    }

    pub async fn allowed(
        &self,
        hub_base_url: &str,
        token: &str,
        local: Option<DiagnosticsChoice>,
        do_not_track: bool,
        beta: bool,
    ) -> bool {
        if local == Some(DiagnosticsChoice::OptedOut) {
            return false;
        }
        let cached = self.last.lock().ok().and_then(|last| *last);
        let answer = match cached.filter(|(_, at)| at.elapsed() <= CONSENT_FRESH) {
            Some(answer) => Some(answer),
            None => {
                let read = read_consent(hub_base_url, token, beta)
                    .await
                    .map(|c| (c, Instant::now()));
                if let Ok(mut last) = self.last.lock() {
                    *last = read;
                }
                read
            }
        };
        telemetry_decision(
            local,
            do_not_track,
            beta,
            answer.as_ref().map(|(c, at)| (c, at.elapsed())),
        )
    }
}

static PROCESS_GATE: ConsentGate = ConsentGate::new();

pub fn invalidate_consent() {
    PROCESS_GATE.invalidate();
}

pub async fn read_consent(
    hub_base_url: &str,
    token: &str,
    beta: bool,
) -> Option<DiagnosticsConsent> {
    let url = format!(
        "{}?build={}",
        with_route(hub_base_url, HubRoutes::ME_DIAGNOSTICS),
        if beta { "beta" } else { "stable" }
    );
    tokio::time::timeout(
        CONSENT_READ_TIMEOUT,
        http::request_json::<DiagnosticsConsent>(&url, "GET", Some(token), None),
    )
    .await
    .ok()?
    .ok()
}

pub async fn write_choice(hub_base_url: &str, token: &str, choice: DiagnosticsChoice) -> bool {
    let url = with_route(hub_base_url, HubRoutes::ME_DIAGNOSTICS);
    tokio::time::timeout(
        CONSENT_READ_TIMEOUT,
        http::request_json::<serde_json::Value>(
            &url,
            "PUT",
            Some(token),
            Some(serde_json::json!({ "choice": choice.as_str() })),
        ),
    )
    .await
    .is_ok_and(|r| r.is_ok())
}

pub async fn telemetry_on_by_default(hub_base_url: &str, token: &str) -> bool {
    let config = config::load_config_sync();
    let env = |key: &str| crate::run_env::var(key).ok();
    let beta = is_beta_version(crate::version::current());
    if !beta || local_choice_with(&config, &env).is_some() {
        return false;
    }
    let Some(consent) = read_consent(hub_base_url, token, beta).await else {
        return false;
    };
    consent.choice.is_none()
        && telemetry_decision(
            None,
            do_not_track_with(&env),
            beta,
            Some((&consent, Duration::ZERO)),
        )
}

pub async fn telemetry_allowed_now(hub_base_url: &str, token: &str) -> bool {
    let config = config::load_config_sync();
    let env = |key: &str| crate::run_env::var(key).ok();
    PROCESS_GATE
        .allowed(
            hub_base_url,
            token,
            local_choice_with(&config, &env),
            do_not_track_with(&env),
            is_beta_version(crate::version::current()),
        )
        .await
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;

    use super::{DiagnosticsChoice::*, DiagnosticsRegime::*, *};
    use crate::test_support::{http_json, http_reply, spawn_http_replies};

    fn consent(
        account_regime: DiagnosticsRegime,
        request_regime: DiagnosticsRegime,
        choice: Option<DiagnosticsChoice>,
    ) -> DiagnosticsConsent {
        DiagnosticsConsent {
            account_regime,
            request_regime,
            choice,
        }
    }

    #[test]
    fn consent_decision_matrix_freshness_local_override_and_parsing() {
        for beta in [true, false] {
            for account in [DefaultOk, ConsentRequired] {
                for request in [DefaultOk, ConsentRequired] {
                    for choice in [None, Some(OptedIn), Some(OptedOut)] {
                        for dnt in [false, true] {
                            let ans = consent(account, request, choice);
                            let want = match choice {
                                Some(OptedIn) => true,
                                Some(OptedOut) => false,
                                None => {
                                    !dnt && beta && account == DefaultOk && request == DefaultOk
                                }
                            };
                            assert_eq!(
                                telemetry_decision(None, dnt, beta, Some((&ans, Duration::ZERO))),
                                want
                            );
                        }
                    }
                }
            }
        }

        let def = consent(DefaultOk, DefaultOk, None);
        let yes = consent(DefaultOk, DefaultOk, Some(OptedIn));
        let no = consent(DefaultOk, DefaultOk, Some(OptedOut));
        assert!(!telemetry_decision(None, false, true, None));
        assert!(!telemetry_decision(Some(OptedIn), false, true, None));
        let stale = CONSENT_FRESH + Duration::from_secs(1);
        for ans in [&def, &yes] {
            assert!(!telemetry_decision(None, false, true, Some((ans, stale))));
            assert!(telemetry_decision(
                None,
                false,
                true,
                Some((ans, CONSENT_FRESH))
            ));
        }

        let cfg_on = CliConfig {
            telemetry: Some(true),
            ..CliConfig::default()
        };
        let env = |v: &'static str| move |k: &str| (k == TELEMETRY_ENV).then(|| v.into());
        assert_eq!(local_choice_with(&cfg_on, &env("0")), Some(OptedOut));
        assert_eq!(
            local_choice_with(&CliConfig::default(), &env("1")),
            Some(OptedIn)
        );
        assert_eq!(local_choice_with(&cfg_on, &|_| None), Some(OptedIn));
        assert_eq!(local_choice_with(&CliConfig::default(), &|_| None), None);
        assert!(!telemetry_decision(
            Some(OptedOut),
            false,
            true,
            Some((&yes, Duration::ZERO))
        ));
        assert!(telemetry_decision(
            Some(OptedIn),
            true,
            false,
            Some((&no, Duration::ZERO))
        ));

        let raw =
            r#"{"accountRegime":"default-ok","requestRegime":"consent-required","choice":"maybe"}"#;
        assert_eq!(
            serde_json::from_str::<DiagnosticsConsent>(raw).unwrap(),
            consent(DefaultOk, ConsentRequired, None)
        );
        assert!(
            serde_json::from_str::<DiagnosticsConsent>(r#"{"accountRegime":"default-ok"}"#)
                .is_err()
        );
        assert!(is_beta_version("2.3.1-beta.4"));
        assert!(!is_beta_version("2.3.1") && !is_beta_version("0.0.0-unregistered"));
    }

    #[tokio::test]
    async fn consent_gate_caches_invalidates_and_fails_closed() {
        let ok = http_json(
            "200 OK",
            r#"{"accountRegime":"default-ok","requestRegime":"default-ok","choice":null}"#,
        );
        let (addr, reads, server) = spawn_http_replies(vec![ok.clone(), ok.clone(), ok]).await;
        let hub = format!("http://{addr}");
        let gate = ConsentGate::new();
        assert!(gate.allowed(&hub, "t", None, false, true).await);
        assert!(gate.allowed(&hub, "t", None, false, true).await);
        assert_eq!(reads.load(Ordering::SeqCst), 1);
        gate.invalidate();
        assert!(gate.allowed(&hub, "t", None, false, true).await);
        assert_eq!(reads.load(Ordering::SeqCst), 2);
        assert!(
            !ConsentGate::new()
                .allowed(&hub, "t", None, false, false)
                .await
        );
        for req in server.await.unwrap() {
            assert!(req.starts_with("GET /api/me/diagnostics?build="), "{req}");
        }

        let req_consent = http_json(
            "200 OK",
            r#"{"accountRegime":"default-ok","requestRegime":"consent-required","choice":null}"#,
        );
        let (addr, _, server) = spawn_http_replies(vec![req_consent]).await;
        assert!(
            !ConsentGate::new()
                .allowed(&format!("http://{addr}"), "t", None, false, true)
                .await
        );
        server.await.unwrap();

        let (addr, _, _) =
            spawn_http_replies(vec![http_reply("503 Service Unavailable", "", b"")]).await;
        assert!(
            !ConsentGate::new()
                .allowed(&format!("http://{addr}"), "t", Some(OptedIn), false, true)
                .await
        );
        assert!(
            !ConsentGate::new()
                .allowed("http://127.0.0.1:9", "t", None, false, true)
                .await
        );

        let opted = http_json(
            "200 OK",
            r#"{"accountRegime":"default-ok","requestRegime":"default-ok","choice":"opted-in"}"#,
        );
        let (addr, reads, _) = spawn_http_replies(vec![opted]).await;
        assert!(
            !ConsentGate::new()
                .allowed(&format!("http://{addr}"), "t", Some(OptedOut), false, true)
                .await
        );
        assert_eq!(reads.load(Ordering::SeqCst), 0);
    }
}
