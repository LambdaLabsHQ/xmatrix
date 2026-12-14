//! Live harness lifecycle test matrix runner.
//!
//! All tests in this binary are `#[ignore]` so normal PR `cargo test` never
//! touches the network or installs external CLIs. Invoked per preset in an
//! isolated sandbox by `scripts/harness-matrix.mjs`.
#![deny(warnings)]

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::time::Instant;

use serde::Serialize;
use serde_json::Value;
use xmatrix_cli_agent::management::AutoUpdateBehavior;
use xmatrix_cli_agent::{AgentPreset, agent_presets};
use xmatrix_cli_runtime::apply_local;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ActionReport {
    status: &'static str,
    duration_ms: u128,
    #[serde(skip_serializing_if = "Option::is_none")]
    exit_code: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    probe_status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    login: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    login_detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    auto_update: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    verification_host: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    output_tail: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct PresetReport {
    preset_id: String,
    display_name: String,
    os: &'static str,
    arch: &'static str,
    duration_ms: u128,
    actions: BTreeMap<String, ActionReport>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScenarioReport {
    scenario: String,
    os: &'static str,
    arch: &'static str,
    status: &'static str,
    duration_ms: u128,
    #[serde(skip_serializing_if = "Option::is_none")]
    summary: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    details: Option<Value>,
}

fn empty_report(status: &'static str, duration_ms: u128, reason: Option<String>) -> ActionReport {
    ActionReport {
        status,
        duration_ms,
        exit_code: None,
        version: None,
        path: None,
        probe_status: None,
        login: None,
        login_detail: None,
        auto_update: None,
        verification_host: None,
        reason,
        output_tail: None,
    }
}

fn str_field<'a>(value: &'a Value, pointer: &str) -> Option<&'a str> {
    value.pointer(pointer).and_then(Value::as_str)
}

fn trim_tail(text: Option<&str>) -> Option<String> {
    let raw = text?.trim();
    if raw.is_empty() {
        return None;
    }
    let keep = 800;
    if raw.chars().count() <= keep {
        Some(raw.to_string())
    } else {
        let tail: String = raw
            .chars()
            .rev()
            .take(keep)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect();
        Some(tail)
    }
}

fn extract_host(url: &str) -> Option<String> {
    let rest = url.strip_prefix("https://")?;
    let host = rest.split('/').next()?.split('?').next()?.trim();
    (!host.is_empty()).then(|| host.to_string())
}

fn from_action_result(
    result: &Value,
    duration_ms: u128,
    passed: bool,
    reason: Option<String>,
) -> ActionReport {
    ActionReport {
        status: if passed { "pass" } else { "fail" },
        duration_ms,
        exit_code: result.get("exitCode").and_then(Value::as_i64),
        version: str_field(result, "/item/version").map(str::to_string),
        path: str_field(result, "/item/path").map(str::to_string),
        probe_status: str_field(result, "/item/probeStatus").map(str::to_string),
        login: str_field(result, "/item/login").map(str::to_string),
        login_detail: str_field(result, "/item/loginDetail").map(str::to_string),
        auto_update: str_field(result, "/item/autoUpdate").map(str::to_string),
        verification_host: str_field(result, "/login/verificationUri").and_then(extract_host),
        reason,
        output_tail: trim_tail(str_field(result, "/outputTail")),
    }
}

fn find_preset(id: &str) -> Option<&'static AgentPreset> {
    agent_presets().iter().find(|preset| preset.id == id)
}

fn write_json_if_requested<T: Serialize>(value: &T) {
    if let Ok(path) = std::env::var("XMATRIX_HARNESS_MATRIX_RESULT_FILE")
        && !path.trim().is_empty()
    {
        let target = PathBuf::from(path);
        if let Some(parent) = target.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let body = serde_json::to_string_pretty(value).expect("serialize matrix report");
        std::fs::write(&target, body).expect("write matrix report");
    }
}

async fn run_verified_action<F>(
    preset: &'static AgentPreset,
    action: &str,
    evaluate: F,
) -> ActionReport
where
    F: FnOnce(&Value, bool, bool) -> Option<String>,
{
    let started = Instant::now();
    match apply_local(&preset.id, action).await {
        Err(error) => empty_report("fail", started.elapsed().as_millis(), Some(error.to_string())),
        Ok(res) => {
            let succeeded = str_field(&res, "/status") == Some("succeeded");
            let installed = res.pointer("/item/installed").and_then(Value::as_bool) == Some(true);
            let reason = evaluate(&res, succeeded, installed);
            let passed = reason.is_none();
            from_action_result(&res, started.elapsed().as_millis(), passed, reason)
        }
    }
}

async fn run_install_or_update(preset: &'static AgentPreset, action: &str) -> ActionReport {
    let Some(management) = preset.management.as_ref() else {
        return empty_report("skip", 0, Some("no management metadata".into()));
    };
    let has_recipe = match action {
        "install" => management.install.current().is_some(),
        "update" => management.update.current().is_some(),
        _ => false,
    };
    if !has_recipe {
        return empty_report("skip", 0, Some(format!("no {action} recipe for platform")));
    }
    let expects_version = management.version.is_some();
    run_verified_action(preset, action, |res, succeeded, installed| {
        if !succeeded {
            return Some(format!(
                "{action} status={}",
                str_field(res, "/status").unwrap_or("unknown")
            ));
        }
        if !installed {
            return Some(format!("launcher missing after {action}"));
        }
        if expects_version && str_field(res, "/item/probeStatus") != Some("ok") {
            return Some(format!(
                "version probe status after {action}={}",
                str_field(res, "/item/probeStatus").unwrap_or("unknown")
            ));
        }
        None
    })
    .await
}

async fn run_check(preset: &'static AgentPreset) -> ActionReport {
    let has_status_cmd = preset
        .management
        .as_ref()
        .and_then(|m| m.login.as_ref())
        .is_some_and(|l| l.status.is_some());
    run_verified_action(preset, "check", |res, succeeded, installed| {
        if !succeeded {
            return Some(format!(
                "check status={}",
                str_field(res, "/status").unwrap_or("unknown")
            ));
        }
        if !installed {
            return Some("not installed during check".into());
        }
        // Only presets with an explicit `login.status` command check account
        // credentials; status-less ACP harnesses probe session open readiness
        // and may open an unauthenticated session cleanly.
        if has_status_cmd && str_field(res, "/item/login") == Some("signed_in") {
            return Some("unexpected signed_in in clean unauthenticated sandbox".into());
        }
        None
    })
    .await
}

async fn run_login_start(preset: &'static AgentPreset) -> ActionReport {
    let Some(login) = preset.management.as_ref().and_then(|m| m.login.as_ref()) else {
        return empty_report("skip", 0, Some("no remote login recipe".into()));
    };
    let started = Instant::now();
    let outcome = apply_local(&preset.id, "login_start").await;
    // Always cancel immediately so no child CLI or PTY outlives the probe.
    let _ = apply_local(&preset.id, "login_cancel").await;
    match outcome {
        Err(error) => empty_report("fail", started.elapsed().as_millis(), Some(error.to_string())),
        Ok(res) => {
            let succeeded = str_field(&res, "/status") == Some("succeeded");
            let awaiting = str_field(&res, "/login/state") == Some("awaiting_user");
            let uri_ok = str_field(&res, "/login/verificationUri")
                .is_some_and(|u| u.starts_with("https://"));
            let code_ok = login.code_regex.is_none()
                || str_field(&res, "/login/userCode").is_some_and(|c| !c.trim().is_empty());
            let passed = succeeded && awaiting && uri_ok && code_ok;
            let reason = if passed {
                None
            } else if !succeeded {
                Some(format!(
                    "login_start status={}",
                    str_field(&res, "/status").unwrap_or("unknown")
                ))
            } else if !awaiting {
                Some(format!(
                    "login state={}",
                    str_field(&res, "/login/state").unwrap_or("none")
                ))
            } else if !uri_ok {
                Some("missing https verificationUri".into())
            } else {
                Some("missing userCode required by codeRegex".into())
            };
            from_action_result(&res, started.elapsed().as_millis(), passed, reason)
        }
    }
}

async fn run_auto_update(preset: &'static AgentPreset) -> ActionReport {
    let Some(management) = preset.management.as_ref() else {
        return empty_report("skip", 0, Some("no management metadata".into()));
    };
    let toggleable = !management.auto_update.controls.is_empty()
        || (matches!(
            management.auto_update.behavior,
            AutoUpdateBehavior::Notify | AutoUpdateBehavior::Manual | AutoUpdateBehavior::Unknown
        ) && management.update.current().is_some());
    if !toggleable {
        return empty_report("skip", 0, Some("no controllable auto_update switch".into()));
    }
    let started = Instant::now();
    let on = match apply_local(&preset.id, "auto_update_on").await {
        Ok(res) => res,
        Err(error) => {
            return empty_report("fail", started.elapsed().as_millis(), Some(error.to_string()));
        }
    };
    let on_ok = str_field(&on, "/status") == Some("succeeded")
        && str_field(&on, "/item/autoUpdate") == Some("enabled");
    if !on_ok {
        return from_action_result(
            &on,
            started.elapsed().as_millis(),
            false,
            Some(format!(
                "auto_update_on status={} observed={}",
                str_field(&on, "/status").unwrap_or("unknown"),
                str_field(&on, "/item/autoUpdate").unwrap_or("none")
            )),
        );
    }
    let off = match apply_local(&preset.id, "auto_update_off").await {
        Ok(res) => res,
        Err(error) => {
            return empty_report("fail", started.elapsed().as_millis(), Some(error.to_string()));
        }
    };
    let off_ok = str_field(&off, "/status") == Some("succeeded")
        && str_field(&off, "/item/autoUpdate") == Some("disabled");
    let reason = (!off_ok).then(|| {
        format!(
            "auto_update_off status={} observed={}",
            str_field(&off, "/status").unwrap_or("unknown"),
            str_field(&off, "/item/autoUpdate").unwrap_or("none")
        )
    });
    from_action_result(&off, started.elapsed().as_millis(), off_ok, reason)
}

async fn run_uninstall(preset: &'static AgentPreset) -> ActionReport {
    let Some(management) = preset.management.as_ref() else {
        return empty_report("skip", 0, Some("no management metadata".into()));
    };
    if management.uninstall.current().is_none() {
        return empty_report("skip", 0, Some("no uninstall recipe for platform".into()));
    }
    run_verified_action(preset, "uninstall", |res, succeeded, installed| {
        if !succeeded {
            return Some(format!(
                "uninstall status={}",
                str_field(res, "/status").unwrap_or("unknown")
            ));
        }
        if installed {
            return Some("launcher still detected after uninstall".into());
        }
        None
    })
    .await
}

#[tokio::test]
#[ignore = "Live network harness lifecycle matrix; run via scripts/harness-matrix.mjs"]
async fn harness_lifecycle_matrix_preset() {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let preset_id = std::env::var("XMATRIX_HARNESS_MATRIX_PRESET")
        .expect("set XMATRIX_HARNESS_MATRIX_PRESET=<preset_id>");
    let preset = find_preset(&preset_id).unwrap_or_else(|| panic!("unknown preset `{preset_id}`"));
    let requested: Vec<String> = std::env::var("XMATRIX_HARNESS_MATRIX_ACTIONS")
        .unwrap_or_else(|_| "install,check,login_start,auto_update,update,uninstall".into())
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect();

    let started = Instant::now();
    let mut actions = BTreeMap::new();
    let mut install_skip_reason: Option<&'static str> = None;

    for action in &requested {
        if action != "install"
            && let Some(skip_reason) = install_skip_reason
        {
            actions.insert(
                action.clone(),
                empty_report("skip", 0, Some(skip_reason.into())),
            );
            continue;
        }
        let report = match action.as_str() {
            "install" => {
                let rep = run_install_or_update(preset, "install").await;
                if rep.status == "fail" {
                    install_skip_reason = Some("skipped because install failed");
                } else if rep.status == "skip" {
                    install_skip_reason = Some("skipped because preset has no install recipe");
                }
                rep
            }
            "check" => run_check(preset).await,
            "login_start" => run_login_start(preset).await,
            "auto_update" => run_auto_update(preset).await,
            "update" => run_install_or_update(preset, "update").await,
            "uninstall" => run_uninstall(preset).await,
            other => empty_report("fail", 0, Some(format!("unknown matrix action `{other}`"))),
        };
        actions.insert(action.clone(), report);
    }

    let report = PresetReport {
        preset_id: preset.id.clone(),
        display_name: preset.display_name.clone(),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        duration_ms: started.elapsed().as_millis(),
        actions,
    };
    write_json_if_requested(&report);
    println!(
        "{}",
        serde_json::to_string(&report).expect("serialize preset report")
    );

    if std::env::var("XMATRIX_HARNESS_MATRIX_STRICT").as_deref() == Ok("1") {
        let failed: Vec<&str> = report
            .actions
            .iter()
            .filter(|(_, a)| a.status == "fail")
            .map(|(k, _)| k.as_str())
            .collect();
        assert!(
            failed.is_empty(),
            "preset {} failed actions: {:?}",
            preset.id,
            failed
        );
    }
}

async fn scenario_latest_registries() -> ScenarioReport {
    let started = Instant::now();
    let expected: Vec<&str> = agent_presets()
        .iter()
        .filter(|p| p.management.as_ref().and_then(|m| m.latest.as_ref()).is_some())
        .map(|p| p.id.as_str())
        .collect();
    match apply_local("custom", "refresh").await {
        Err(error) => ScenarioReport {
            scenario: "latest-registries".into(),
            os: std::env::consts::OS,
            arch: std::env::consts::ARCH,
            status: "fail",
            duration_ms: started.elapsed().as_millis(),
            summary: Some(error.to_string()),
            details: None,
        },
        Ok(res) => {
            let mut resolved = BTreeMap::new();
            let mut missing = Vec::new();
            let items = res
                .pointer("/inventory/items")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            for id in &expected {
                let latest = items
                    .iter()
                    .find(|item| item.get("id").and_then(Value::as_str) == Some(*id))
                    .and_then(|item| item.get("latestVersion"))
                    .and_then(Value::as_str);
                if let Some(ver) = latest {
                    resolved.insert((*id).to_string(), ver.to_string());
                } else {
                    missing.push((*id).to_string());
                }
            }
            let status = if missing.is_empty() { "pass" } else { "fail" };
            ScenarioReport {
                scenario: "latest-registries".into(),
                os: std::env::consts::OS,
                arch: std::env::consts::ARCH,
                status,
                duration_ms: started.elapsed().as_millis(),
                summary: Some(format!(
                    "{}/{} latest registries resolved{}",
                    resolved.len(),
                    expected.len(),
                    if missing.is_empty() {
                        String::new()
                    } else {
                        format!("; missing: {}", missing.join(", "))
                    }
                )),
                details: Some(serde_json::json!({ "resolved": resolved, "missing": missing })),
            }
        }
    }
}

async fn scenario_opencode_stale_db() -> ScenarioReport {
    let started = Instant::now();
    let Some(preset) = find_preset("opencode") else {
        return ScenarioReport {
            scenario: "opencode-stale-db".into(),
            os: std::env::consts::OS,
            arch: std::env::consts::ARCH,
            status: "fail",
            duration_ms: 0,
            summary: Some("opencode preset missing".into()),
            details: None,
        };
    };
    let install = run_install_or_update(preset, "install").await;
    if install.status != "pass" {
        return ScenarioReport {
            scenario: "opencode-stale-db".into(),
            os: std::env::consts::OS,
            arch: std::env::consts::ARCH,
            status: "fail",
            duration_ms: started.elapsed().as_millis(),
            summary: Some(format!("opencode install failed: {:?}", install.reason)),
            details: Some(serde_json::to_value(&install).unwrap_or(Value::Null)),
        };
    }

    // Seed a non-empty file at ~/.local/share/opencode/opencode.db (the path
    // shared between OpenCode 1.x and 2.x) to observe how `check` and `update`
    // behave when an incompatible/corrupt DB is present.
    if let Some(home) = dirs::home_dir() {
        let data_dir = home.join(".local").join("share").join("opencode");
        let _ = std::fs::create_dir_all(&data_dir);
        let db_path = data_dir.join("opencode.db");
        let _ = std::fs::write(&db_path, b"SQLite format 3\0not-a-v1-session-table");
    }

    let check = run_check(preset).await;
    let update = run_install_or_update(preset, "update").await;
    let passed = check.status == "pass" && update.status == "pass";
    ScenarioReport {
        scenario: "opencode-stale-db".into(),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        status: if passed { "pass" } else { "fail" },
        duration_ms: started.elapsed().as_millis(),
        summary: Some(format!(
            "version={} check={} (login={}) update={}",
            install.version.as_deref().unwrap_or("?"),
            check.status,
            check.login.as_deref().unwrap_or("none"),
            update.status
        )),
        details: Some(serde_json::json!({
            "install": install,
            "check": check,
            "update": update,
        })),
    }
}

#[tokio::test]
#[ignore = "Live network harness scenario; run via scripts/harness-matrix.mjs"]
async fn harness_lifecycle_matrix_scenario() {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let scenario = std::env::var("XMATRIX_HARNESS_MATRIX_SCENARIO")
        .expect("set XMATRIX_HARNESS_MATRIX_SCENARIO=<name>");
    let report = match scenario.as_str() {
        "latest-registries" => scenario_latest_registries().await,
        "opencode-stale-db" => scenario_opencode_stale_db().await,
        other => ScenarioReport {
            scenario: other.into(),
            os: std::env::consts::OS,
            arch: std::env::consts::ARCH,
            status: "fail",
            duration_ms: 0,
            summary: Some(format!("unknown scenario `{other}`")),
            details: None,
        },
    };
    write_json_if_requested(&report);
    println!(
        "{}",
        serde_json::to_string(&report).expect("serialize scenario report")
    );
}
