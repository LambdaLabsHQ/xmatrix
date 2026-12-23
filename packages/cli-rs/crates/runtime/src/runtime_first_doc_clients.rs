//! Session-local first-reply checks. Never change a user's trust store or
//! rewrite a project config. The shared checker alone decides when to deny.
use std::{path::Path, process::Stdio, time::Duration};

use serde_json::{Value, json};

use crate::runtime_first_doc_gate as gate;

const CONFIG: &str = "OPENCODE_CONFIG_CONTENT";

fn opencode_config(existing: Option<&str>, dir: &Path) -> Option<String> {
    let mut config = match existing.map(str::trim) {
        None | Some("") => json!({}),
        Some(raw) => serde_json::from_str(raw).ok()?,
    };
    let plugins = config
        .as_object_mut()?
        .entry("plugins")
        .or_insert_with(|| json!([]));
    let plugins = plugins.as_array_mut()?;
    let dir = Value::String(dir.to_str()?.to_owned());
    if !plugins.contains(&dir) {
        plugins.push(dir);
    }
    Some(config.to_string())
}

// OpenCode 1.x does not accept the 2.x plugins schema. Avoid turning an
// optional check into a startup failure for an old or unidentified launcher.
pub(crate) async fn opencode_plugin(cmd: &str, gate_file: &Path) -> Option<(&'static str, String)> {
    if !gate::is_real_vendor_launcher(cmd, "opencode") {
        return None;
    }
    let version = tokio::time::timeout(
        Duration::from_secs(1),
        tokio::process::Command::new(cmd)
            .arg("--version")
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .output(),
    )
    .await
    .ok()?
    .ok()?;
    if !version.status.success()
        || !matches!(
            xmatrix_harness::quota::parse_cli_semver(&String::from_utf8_lossy(&version.stdout)),
            Some((2, 6.., _))
        )
    {
        eprintln!("OpenCode first-doc check inactive (unverified plugin version)");
        return None;
    }
    let dir = gate_file.parent()?.join("opencode-first-doc");
    let raw = std::env::var_os(CONFIG).unwrap_or_default();
    let config = opencode_config(Some(raw.to_str()?), &dir).or_else(|| {
        eprintln!("OpenCode first-doc check inactive (preserving existing configuration)");
        None
    })?;
    let exe = std::env::current_exe().ok()?;
    let script = plugin_script(&exe, gate_file)?;
    std::fs::create_dir_all(&dir).ok()?;
    std::fs::write(dir.join("server.js"), script).ok()?;
    Some((CONFIG, config))
}

fn plugin_script(exe: &Path, file: &Path) -> Option<String> {
    // Encode each path as data. A project shell, PATH lookup or inherited
    // OpenCode service environment must not select the checker or the gate.
    Some(format!(
        "const executable = {};\nconst gateFile = {};\n{}",
        json!(exe.to_str()?),
        json!(file.to_str()?),
        include_str!("first_doc_opencode.js")
    ))
}

pub(crate) fn configure_codex(cmd: &str, args: &mut Vec<String>) -> Option<String> {
    if !gate::is_real_vendor_launcher(cmd, "codex") {
        return None;
    }
    gate::ensure_process_gate_path()?;
    let exe = std::env::current_exe().ok()?;
    let command = gate::hook_command_line(&exe, "codex");
    args.extend(["-c".to_owned(), format!(
        r#"hooks.PreToolUse=[{{matcher=".*",hooks=[{{type="command",command={},timeout=4}}]}}]"#,
        json!(&command)
    )]);
    Some(command)
}

pub(crate) fn codex_hook_trusted(list: &Value, command: &str) -> bool {
    list["data"].as_array().is_some_and(|rows| {
        rows.iter().any(|row| {
            row["hooks"].as_array().is_some_and(|hooks| {
                hooks.iter().any(|hook| {
                    hook["eventName"] == "preToolUse"
                        && hook["source"] == "sessionFlags"
                        && hook["handlerType"] == "command"
                        && hook["command"] == command
                        && hook["enabled"] == true
                        && hook["async"] == false
                        && hook["matcher"] == ".*"
                        && hook["trustStatus"] == "trusted"
                })
            })
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opencode_preserves_existing_plugins_and_escapes_paths() {
        let dir = Path::new("dir with 'quotes' and $dollar");
        let existing = r#"{"plugins":["custom"],"model":"local/toy","nested":{"enabled":true}}"#;
        let once = opencode_config(Some(existing), dir).unwrap();
        assert_eq!(opencode_config(Some(&once), dir).unwrap(), once);
        let merged: Value = serde_json::from_str(&once).unwrap();
        assert_eq!(merged["plugins"], json!(["custom", dir]));
        assert_eq!(merged["model"], "local/toy");
        assert_eq!(merged["nested"]["enabled"], true);
        for bad in ["{ /* jsonc */ }", "[]", r#"{"plugins":"custom"}"#] {
            assert!(opencode_config(Some(bad), dir).is_none());
        }
        let exe = Path::new("weird $'name\n.exe");
        let script = plugin_script(exe, dir).unwrap();
        assert!(script.starts_with(&format!("const executable = {};", json!(exe))));
    }

    #[test]
    fn codex_requires_the_exact_trusted_synchronous_hook() {
        let command = "xmatrix first-doc-gate --format codex";
        let hook = json!({
            "eventName":"preToolUse", "source":"sessionFlags", "handlerType":"command",
            "command":command, "enabled":true, "async":false, "matcher":".*",
            "trustStatus":"trusted"
        });
        let active = |value| codex_hook_trusted(&json!({"data":[{"hooks":[value]}]}), command);
        assert!(active(hook.clone()));
        for (field, value) in [
            ("eventName", json!("postToolUse")),
            ("source", json!("user")),
            ("trustStatus", json!("untrusted")),
            ("trustStatus", Value::Null),
            ("enabled", json!(false)),
            ("async", json!(true)),
            ("matcher", json!("Bash")),
            ("command", json!("unrelated")),
        ] {
            let mut other = hook.clone();
            other[field] = value;
            assert!(!active(other), "{field}");
        }
        assert!(!codex_hook_trusted(&Value::Null, command));
    }
}
