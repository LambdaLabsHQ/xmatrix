use reqwest::Url;

use crate::config;

pub(crate) const DAEMON_REQUEST_URL_ENV: &str = "XMATRIX_DAEMON_REQUEST_URL";
pub(crate) const DAEMON_REQUEST_CAPABILITY_ENV: &str = "XMATRIX_DAEMON_REQUEST_CAPABILITY";
const MAX_BROKER_STATE_BYTES: u64 = 4096;

fn loopback_broker_url(value: &str) -> Option<String> {
    let url = value.trim().trim_end_matches('/').to_string();
    let parsed = Url::parse(&url).ok()?;
    (parsed.scheme() == "http"
        && matches!(parsed.host_str(), Some("127.0.0.1" | "localhost" | "::1"))
        && parsed.path() == "/")
        .then_some(url)
}

fn daemon_request_broker_locator() -> Option<String> {
    match crate::daemon_record::read_record() {
        Ok(Some(record)) => {
            if let Some(url) = record
                .request_broker_url
                .as_deref()
                .and_then(loopback_broker_url)
            {
                return Some(url);
            }
        }
        Ok(None) => {}
        Err(error) => {
            eprintln!("⚠ daemon record unusable, falling back to the per-broker file: {error}")
        }
    }
    let path = config::config_dir().join("daemon-request-broker.json");
    let metadata = std::fs::symlink_metadata(&path).ok()?;
    if metadata.file_type().is_symlink()
        || !metadata.is_file()
        || metadata.len() > MAX_BROKER_STATE_BYTES
    {
        return None;
    }
    broker_url_from_state(&std::fs::read(&path).ok()?)
}

fn broker_url_from_state(bytes: &[u8]) -> Option<String> {
    let state: serde_json::Value = serde_json::from_slice(bytes).ok()?;
    loopback_broker_url(state.get("url")?.as_str()?)
}

pub(crate) fn daemon_request_broker() -> Option<(String, String)> {
    let capability = config::non_empty_env(DAEMON_REQUEST_CAPABILITY_ENV)?;
    let seed = crate::run_env::var(DAEMON_REQUEST_URL_ENV).ok()?;
    let url = if config::agent_cli_hub().is_some() {
        loopback_broker_url(&seed)?
    } else {
        resolve_broker_url(daemon_request_broker_locator(), &seed)?
    };
    Some((url, capability))
}

pub fn inside_agent_run() -> bool {
    config::non_empty_env("XMATRIX_RUN_ID").is_some()
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum DaemonRequestCapabilityRediscovery {
    Replacement { url: String, capability: String },
    Ambiguous { distinct_count: usize },
    Unreadable { detail: String },
    None,
}

pub(crate) fn rediscovered_daemon_request_capability(
    current_capability: &str,
) -> DaemonRequestCapabilityRediscovery {
    let (Some(run_id), Some(execution_key), Some(url)) = (
        config::non_empty_env("XMATRIX_RUN_ID"),
        run_execution_key(),
        daemon_request_broker_locator(),
    ) else {
        return DaemonRequestCapabilityRediscovery::None;
    };
    let current = current_capability.trim();
    match read_persisted_request_capabilities_for_run(&run_id, &execution_key) {
        Err(detail) => DaemonRequestCapabilityRediscovery::Unreadable { detail },
        Ok(mut capabilities) => {
            capabilities.sort_unstable();
            capabilities.dedup();
            match capabilities.as_slice() {
                [capability] if capability != current => {
                    DaemonRequestCapabilityRediscovery::Replacement {
                        url,
                        capability: capability.clone(),
                    }
                }
                [] | [_] => DaemonRequestCapabilityRediscovery::None,
                many => DaemonRequestCapabilityRediscovery::Ambiguous {
                    distinct_count: many.len(),
                },
            }
        }
    }
}

wire_struct! {
    struct PersistedRunRequestCapability {
        run_id?: String,
        execution_key?: String,
        request_capability?: String,
    }
}

pub fn run_execution_key() -> Option<String> {
    if let Some(key) = config::non_empty_env("XMATRIX_EXECUTION_KEY") {
        return Some(key);
    }
    let run_id = config::non_empty_env("XMATRIX_RUN_ID")?;
    let capability = config::non_empty_env(DAEMON_REQUEST_CAPABILITY_ENV)?;
    let runs = config::read_persisted_daemon_runs().ok()?;
    recorded_execution_key(&runs, &run_id, &capability)
}

fn recorded_execution_key(
    runs: &[PersistedRunRequestCapability],
    run_id: &str,
    capability: &str,
) -> Option<String> {
    let verifier = format!("sha256:{}", crate::hex::sha256_hex(capability.as_bytes()));
    let mut keys: Vec<_> = runs
        .iter()
        .filter(|run| run.run_id.as_deref() == Some(run_id))
        .filter(|run| {
            run.request_capability
                .as_deref()
                .map(str::trim)
                .is_some_and(|recorded| recorded == verifier || recorded == capability)
        })
        .filter_map(|run| run.execution_key.as_deref().map(str::trim))
        .filter(|key| !key.is_empty())
        .collect();
    keys.sort_unstable();
    keys.dedup();
    match keys.as_slice() {
        [key] => Some((*key).to_string()),
        _ => None,
    }
}

fn read_persisted_request_capabilities_for_run(
    run_id: &str,
    execution_key: &str,
) -> std::result::Result<Vec<String>, String> {
    let runs: Vec<PersistedRunRequestCapability> = config::read_persisted_daemon_runs()?;
    Ok(runs
        .into_iter()
        .filter(|r| {
            r.run_id.as_deref() == Some(run_id) && r.execution_key.as_deref() == Some(execution_key)
        })
        .filter_map(|r| {
            r.request_capability
                .as_deref()
                .map(str::trim)
                .filter(|v| !v.is_empty())
                .map(str::to_string)
        })
        .collect())
}

fn resolve_broker_url(recorded: Option<String>, seed: &str) -> Option<String> {
    recorded.or_else(|| loopback_broker_url(seed))
}

#[cfg(test)]
mod broker_locator_tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn broker_locator_validation_and_execution_key_lookup() {
        let state = |url: &str| serde_json::to_vec(&json!({ "url": url })).unwrap();
        assert_eq!(
            resolve_broker_url(
                Some("http://127.0.0.1:62953".into()),
                "http://127.0.0.1:56945"
            ),
            Some("http://127.0.0.1:62953".into())
        );
        assert_eq!(
            resolve_broker_url(None, "http://127.0.0.1:56945"),
            Some("http://127.0.0.1:56945".into())
        );
        assert_eq!(resolve_broker_url(None, "http://10.0.0.5:56945"), None);
        assert_eq!(
            broker_url_from_state(&state("http://127.0.0.1:62953")),
            Some("http://127.0.0.1:62953".into())
        );
        assert_eq!(
            loopback_broker_url("http://127.0.0.1:62953/"),
            Some("http://127.0.0.1:62953".into())
        );
        for bad in [
            "https://127.0.0.1:62953",
            "http://192.0.2.1:62953",
            "http://example.com:62953",
            "http://127.0.0.1:62953/request/hub-json",
        ] {
            assert_eq!(loopback_broker_url(bad), None, "{bad}");
            assert_eq!(broker_url_from_state(&state(bad)), None, "{bad}");
        }
        assert_eq!(broker_url_from_state(b"not json"), None);
        assert_eq!(broker_url_from_state(b"{}"), None);

        let verifier = format!("sha256:{}", crate::hex::sha256_hex(b"cap-a"));
        let row = |run: &str, key: &str, cap: &str| PersistedRunRequestCapability {
            run_id: Some(run.into()),
            execution_key: Some(key.into()),
            request_capability: Some(cap.into()),
        };
        let runs = vec![
            row("run-a", "exec-a", &verifier),
            row("run-a", "exec-a", &verifier),
            row("run-b", "exec-b", "sha256:other"),
        ];
        assert_eq!(
            recorded_execution_key(&runs, "run-a", "cap-a").as_deref(),
            Some("exec-a")
        );
        assert_eq!(recorded_execution_key(&runs, "run-b", "cap-a"), None);
        assert_eq!(recorded_execution_key(&runs, "run-a", "cap-b"), None);
        assert_eq!(
            recorded_execution_key(&[row("run-a", "exec-a", "cap-a")], "run-a", "cap-a").as_deref(),
            Some("exec-a")
        );
        let split = vec![
            row("run-a", "exec-a", &verifier),
            row("run-a", "exec-z", &verifier),
        ];
        assert_eq!(recorded_execution_key(&split, "run-a", "cap-a"), None);
    }

    #[test]
    fn rediscovery_returns_exact_verifier_key_or_reports_ambiguity() {
        let run_case = |label: &str, run_id: &str, exec_key: &str, url: &str, caps: &[&str]| {
            let dir = xmatrix_test_support::TempDir::new(&format!("req-rediscovery-{label}"));
            let cfg = dir.join("config");
            std::fs::create_dir_all(cfg.join("runs")).unwrap();
            let _env = xmatrix_test_support::EnvGuard::new()
                .set("XMATRIX_CONFIG_DIR", &cfg)
                .set("XMATRIX_RUN_ID", run_id)
                .set("XMATRIX_EXECUTION_KEY", exec_key);
            std::fs::write(
                cfg.join("daemon-record.json"),
                json!({"schemaVersion": 1, "pid": 1, "requestBrokerUrl": url, "updatedAt": "1"})
                    .to_string(),
            )
            .unwrap();
            let rows: Vec<_> = caps
                .iter()
                .enumerate()
                .map(|(i, cap)| {
                    json!({
                        "pid": 42 + i,
                        "runId": run_id,
                        "executionKey": exec_key,
                        "requestCapability": cap,
                        "updatedAt": (i + 1).to_string()
                    })
                })
                .collect();
            std::fs::write(
                cfg.join("daemon-run-registry.json"),
                serde_json::to_string(&rows).unwrap(),
            )
            .unwrap();
            rediscovered_daemon_request_capability("spawn-time-raw-capability-that-diverged")
        };

        let key = "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
        assert_eq!(
            run_case("exact", "run-r", "exec-r", "http://127.0.0.1:19876", &[key]),
            DaemonRequestCapabilityRediscovery::Replacement {
                url: "http://127.0.0.1:19876".into(),
                capability: key.into(),
            }
        );
        let cap_a = format!("sha256:{}", "a".repeat(64));
        let cap_b = format!("sha256:{}", "b".repeat(64));
        assert_eq!(
            run_case(
                "ambiguous",
                "run-a",
                "exec-a",
                "http://127.0.0.1:19877",
                &[&cap_a, &cap_b]
            ),
            DaemonRequestCapabilityRediscovery::Ambiguous { distinct_count: 2 }
        );
    }
}
