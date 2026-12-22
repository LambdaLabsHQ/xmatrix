use reqwest::Url;

use crate::config;

pub(crate) const DAEMON_REQUEST_URL_ENV: &str = "XMATRIX_DAEMON_REQUEST_URL";
pub(crate) const DAEMON_REQUEST_CAPABILITY_ENV: &str = "XMATRIX_DAEMON_REQUEST_CAPABILITY";

/// Largest broker locator this will read. The file holds one small record.
const MAX_BROKER_STATE_BYTES: u64 = 4096;

fn loopback_broker_url(value: &str) -> Option<String> {
    let url = value.trim().trim_end_matches('/').to_string();
    let parsed = Url::parse(&url).ok()?;
    (parsed.scheme() == "http"
        && matches!(
            parsed.host_str(),
            Some("127.0.0.1") | Some("localhost") | Some("::1")
        )
        && parsed.path() == "/")
        .then_some(url)
}

/// The daemon binds an ephemeral port and records it here on every start, so
/// this is the only locator that is current. The spawn-time environment value
/// is a seed: it is correct until the daemon restarts and then names a port
/// that is dead — or worse, one that some unrelated process has since taken.
///
/// Read the profile's own record first for exactly that reason. Preferring the
/// environment and only falling back on a connection failure would hand this
/// Run's capability to whoever now answers on the old port.
fn daemon_request_broker_locator() -> Option<String> {
    // The shared record is where every locator is moving. Prefer it, and say so
    // when it is unreadable: a corrupt record that silently becomes "no record"
    // is indistinguishable from a daemon that never started, and that ambiguity
    // is what made the same failure expensive to diagnose.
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
    // The capability is this Run's own secret and only ever arrives by
    // environment; the locator is public routing and must stay current.
    let capability = crate::run_env::var(DAEMON_REQUEST_CAPABILITY_ENV).ok()?;
    let capability = capability.trim().to_string();
    if capability.is_empty() {
        return None;
    }
    let seed = crate::run_env::var(DAEMON_REQUEST_URL_ENV).ok()?;
    let url = if config::agent_cli_hub().is_some() {
        // A child CLI uses its wrapper's stable, Run-bound proxy; an ambient
        // installation locator may belong to a different connection profile.
        loopback_broker_url(&seed)?
    } else {
        resolve_broker_url(daemon_request_broker_locator(), &seed)?
    };
    Some((url, capability))
}

/// True when this process was spawned by the daemon as an Agent Run. The Hub
/// then authenticates the CLI as that Agent, and Agent principals never manage
/// Agents or decide human-reviewed requests.
pub fn inside_agent_run() -> bool {
    crate::run_env::var("XMATRIX_RUN_ID")
        .ok()
        .is_some_and(|value| !value.trim().is_empty())
}

/// After `xmatrix update`, a live Run still presents its spawn-time capability
/// while the replacement daemon only holds the one-way verifier key restored
/// from the run registry. When those disagree, prefer the exact registry key
/// for this Run/execution so send can re-authorize without re-spawning.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum DaemonRequestCapabilityRediscovery {
    /// One persisted key differs from the spawn-time capability.
    Replacement { url: String, capability: String },
    /// Registry and sidecar disagree about the same Run — do not pick one.
    Ambiguous { distinct_count: usize },
    /// A registry/sidecar path existed but could not be read or parsed.
    Unreadable { detail: String },
    /// No persisted key for this Run/execution.
    None,
}

pub(crate) fn rediscovered_daemon_request_capability(
    current_capability: &str,
) -> DaemonRequestCapabilityRediscovery {
    let Some(run_id) = crate::run_env::var("XMATRIX_RUN_ID")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
    else {
        return DaemonRequestCapabilityRediscovery::None;
    };
    let Some(execution_key) = run_execution_key() else {
        return DaemonRequestCapabilityRediscovery::None;
    };
    let Some(url) = daemon_request_broker_locator() else {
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

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedRunRequestCapability {
    #[serde(default)]
    run_id: Option<String>,
    #[serde(default)]
    execution_key: Option<String>,
    #[serde(default)]
    request_capability: Option<String>,
}

/// This Run's execution key: the spawn-time environment value, or — when the
/// harness kept it from its tool shell — the one the daemon recorded for the
/// Run whose request capability this process holds.
///
/// Some harnesses drop credential-shaped names from every command they run
/// (DeepSeek Harness removes anything matching `KEY|PASSWORD|SECRET|TOKEN`), so
/// `XMATRIX_EXECUTION_KEY` never arrives while `XMATRIX_RUN_ID` and the request
/// capability do. The Run id alone selects nothing here: the caller must hold
/// the capability the daemon issued to that same Run, which is the proof every
/// brokered request already rests on.
pub fn run_execution_key() -> Option<String> {
    let env = |name: &str| {
        crate::run_env::var(name)
            .ok()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
    };
    if let Some(key) = env("XMATRIX_EXECUTION_KEY") {
        return Some(key);
    }
    let run_id = env("XMATRIX_RUN_ID")?;
    let capability = env(DAEMON_REQUEST_CAPABILITY_ENV)?;
    let runs = read_persisted_runs_for_request_capability().ok()?;
    recorded_execution_key(&runs, &run_id, &capability)
}

/// The one execution key recorded for `run_id` beside `capability`. The
/// registry keeps the capability as its `sha256:` verifier; an older record
/// holds it raw. Records that disagree name no key.
fn recorded_execution_key(
    runs: &[PersistedRunRequestCapability],
    run_id: &str,
    capability: &str,
) -> Option<String> {
    let verifier = format!("sha256:{}", crate::hex::sha256_hex(capability.as_bytes()));
    let mut keys = runs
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
        .collect::<Vec<_>>();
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
    let runs = read_persisted_runs_for_request_capability()?;
    let mut capabilities = Vec::new();
    for run in runs {
        if run.run_id.as_deref() != Some(run_id)
            || run.execution_key.as_deref() != Some(execution_key)
        {
            continue;
        }
        if let Some(capability) = run
            .request_capability
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            capabilities.push(capability.to_string());
        }
    }
    Ok(capabilities)
}

fn read_persisted_runs_for_request_capability()
-> std::result::Result<Vec<PersistedRunRequestCapability>, String> {
    let mut runs = Vec::new();
    let mut saw_readable_source = false;
    let mut first_failure: Option<String> = None;

    let registry = config::config_dir().join("daemon-run-registry.json");
    match std::fs::read_to_string(&registry) {
        Ok(raw) => match serde_json::from_str::<Vec<PersistedRunRequestCapability>>(&raw) {
            Ok(parsed) => {
                saw_readable_source = true;
                runs.extend(parsed);
            }
            Err(err) => {
                first_failure
                    .get_or_insert_with(|| format!("daemon-run-registry.json unparseable: {err}"));
            }
        },
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
        Err(err) => {
            first_failure
                .get_or_insert_with(|| format!("daemon-run-registry.json unreadable: {err}"));
        }
    }

    let dir = config::daemon_run_log_dir();
    match std::fs::read_dir(&dir) {
        Ok(entries) => {
            for entry in entries.flatten() {
                let path = entry.path();
                let is_sidecar = path
                    .file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(|name| name.ends_with(".registry.json"));
                if !is_sidecar {
                    continue;
                }
                match std::fs::read_to_string(&path) {
                    Ok(raw) => match serde_json::from_str::<PersistedRunRequestCapability>(&raw) {
                        Ok(run) => {
                            saw_readable_source = true;
                            runs.push(run);
                        }
                        Err(err) => {
                            first_failure.get_or_insert_with(|| {
                                format!("sidecar {} unparseable: {err}", path.display())
                            });
                        }
                    },
                    Err(err) => {
                        first_failure.get_or_insert_with(|| {
                            format!("sidecar {} unreadable: {err}", path.display())
                        });
                    }
                }
            }
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
        Err(err) => {
            first_failure.get_or_insert_with(|| format!("run registry dir unreadable: {err}"));
        }
    }

    if !saw_readable_source && let Some(detail) = first_failure {
        return Err(detail);
    }
    Ok(runs)
}

/// The recorded locator wins whenever there is one; the spawn-time seed is only
/// for a daemon that has never written its record.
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
