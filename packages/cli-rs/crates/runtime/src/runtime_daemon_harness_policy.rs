//! The owner's recorded automatic-update policy per harness and the native
//! switches it drives. Every switch comes from the compiled registry; a policy
//! file names only preset ids and booleans.
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use xmatrix_cli_agent::management::{
    AutoUpdateBehavior, AutoUpdateControl, DisableSignal, FileControl, HarnessManagement,
};
use xmatrix_cli_agent::{AgentPreset, agent_preset_by_id};
use xmatrix_cli_core::config;

const POLICY_FILE: &str = "harness-policy.json";

/// `{presetId: {"autoUpdate": bool}}`, read fresh at each decision so the CLI
/// and the daemon share one record without an in-memory copy going stale.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub(crate) struct HarnessPolicy(BTreeMap<String, bool>);

impl HarnessPolicy {
    pub(crate) fn path() -> PathBuf {
        config::config_dir().join(POLICY_FILE)
    }

    /// An unreadable file is no recorded policy: inventory reports upstream
    /// defaults and spawns add nothing, rather than guessing.
    pub(crate) fn load() -> Self {
        Self::read(&Self::path()).unwrap_or_default()
    }

    pub fn read(path: &Path) -> Result<Self, String> {
        let bytes = match std::fs::read(path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                return Ok(Self::default());
            }
            Err(error) => return Err(format!("{}: {error}", path.display())),
        };
        let value: serde_json::Value = serde_json::from_slice(&bytes)
            .map_err(|error| format!("{} is not valid JSON: {error}", path.display()))?;
        let object = value
            .as_object()
            .ok_or_else(|| format!("{} is not a JSON object", path.display()))?;
        Ok(Self(
            object
                .iter()
                .filter_map(|(id, entry)| Some((id.clone(), entry.get("autoUpdate")?.as_bool()?)))
                .collect(),
        ))
    }

    pub(crate) fn auto_update(&self, preset_id: &str) -> Option<bool> {
        self.0.get(preset_id).copied()
    }

    /// Fails closed on a malformed file instead of overwriting the owner's
    /// other entries with a fresh document.
    pub fn record(path: &Path, preset_id: &str, enabled: bool) -> Result<(), String> {
        let parent = path
            .parent()
            .ok_or_else(|| "policy has no parent directory".to_string())?;
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        let _lock = lock_policy(path)?;
        let mut policy = Self::read(path)?;
        policy.0.insert(preset_id.to_string(), enabled);
        let document: serde_json::Map<String, serde_json::Value> = policy
            .0
            .iter()
            .map(|(id, enabled)| (id.clone(), serde_json::json!({ "autoUpdate": enabled })))
            .collect();
        config::write_json_atomically(path, &serde_json::Value::Object(document))
    }
}

// Explicit unlock releases the shared open-file description even while a
// concurrently forked child retains its inherited descriptor before exec.
fn lock_policy(path: &Path) -> Result<crate::runtime_private_journal::JournalLock, String> {
    use fs2::FileExt;
    let file = std::fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(path.with_extension("lock"))
        .map_err(|error| error.to_string())?;
    file.try_lock_exclusive()
        .map_err(|_| "another harness policy change is in progress".to_string())?;
    Ok(crate::runtime_private_journal::JournalLock(file))
}

/// The state the harness itself would act on: its switches and disabling
/// conditions as configured on this machine, else its upstream default.
pub(crate) fn effective_auto_update(preset: &AgentPreset, policy: &HarnessPolicy) -> &'static str {
    observed_auto_update(
        preset,
        policy,
        xmatrix_cli_agent::user_home_dir().as_deref(),
        |key| xmatrix_cli_core::run_env::var(key).ok(),
    )
}

fn observed_auto_update(
    preset: &AgentPreset,
    policy: &HarnessPolicy,
    home: Option<&Path>,
    process_env: impl Fn(&str) -> Option<String>,
) -> &'static str {
    let Some(management) = preset.management.as_ref() else {
        return "unknown";
    };
    let auto = &management.auto_update;
    if auto.behavior == AutoUpdateBehavior::Unsupported {
        return "unknown";
    }
    let state = |enabled| if enabled { "enabled" } else { "disabled" };
    let recorded = policy.auto_update(&preset.id);
    if schedules_updates(management) && (auto.controls.is_empty() || recorded.is_some()) {
        // The daemon's schedule runs only while the recorded policy is on;
        // once recorded, that policy also sets any switch the harness has.
        return state(recorded == Some(true));
    }
    if auto.controls.is_empty() && management.update.current().is_some() && recorded.is_some() {
        // Upstream publishes no switch. The owner's recorded policy replaces
        // the upstream default; with none recorded, the default below stands.
        return state(recorded == Some(true));
    }
    let file_env = preset_env_file_vars(preset, home);
    // An xMatrix launch sets or clears each env switch per the recorded policy;
    // the harness's own settings files still apply on top.
    let env = |key: &str| {
        file_env.get(key).cloned().or_else(|| {
            let switched = auto.controls.iter().any(
                |control| matches!(control, AutoUpdateControl::Env { key: k, .. } if k == key),
            );
            if switched && recorded.is_some() {
                None
            } else {
                process_env(key)
            }
        })
    };
    let mut observed = None;
    for control in &auto.controls {
        let value = match control {
            AutoUpdateControl::Json(file) => match read_json(&file.path, home) {
                Err(()) => return "unknown",
                Ok(document) => match document.as_ref().and_then(|d| dotted(d, &file.key)) {
                    None => None,
                    Some(value) if *value == file.enabled => Some(true),
                    Some(value) if *value == file.disabled => Some(false),
                    Some(_) => return "unknown",
                },
            },
            AutoUpdateControl::Env {
                key,
                enabled,
                disabled,
            } => match recorded {
                Some(false) => Some(false),
                Some(true) => enabled.as_ref().map(|_| true),
                None => env(key).and_then(|value| {
                    if value == *disabled {
                        Some(false)
                    } else if enabled.as_ref() == Some(&value) {
                        Some(true)
                    } else {
                        None
                    }
                }),
            },
            AutoUpdateControl::Flag { .. } => (recorded == Some(false)).then_some(false),
            // No read command exists; a successful switch is recorded.
            AutoUpdateControl::Command { .. } => recorded,
            AutoUpdateControl::Toml(_) => return "unknown",
        };
        if value == Some(false) {
            return "disabled";
        }
        observed = observed.or(value);
    }
    let disabled = auto.disabled_by.iter().any(|signal| match signal {
        DisableSignal::Env { key, values } => env(key).is_some_and(|value| {
            let value = value.trim().to_ascii_lowercase();
            if values.is_empty() {
                !value.is_empty()
            } else {
                values.iter().any(|v| v.eq_ignore_ascii_case(&value))
            }
        }),
        DisableSignal::Json {
            path,
            key,
            value,
            unless,
        } => read_json(path, home)
            .ok()
            .flatten()
            .is_some_and(|document| {
                dotted(&document, key) == Some(value)
                    && (unless.is_empty()
                        || !unless
                            .iter()
                            .all(|(key, value)| dotted(&document, key) == Some(value)))
            }),
    });
    if disabled {
        return "disabled";
    }
    observed
        .or(auto.default_enabled)
        .map(state)
        .unwrap_or("unknown")
}

/// Environment variables declared in a preset's own JSON settings files
/// (for example `~/.claude/settings.json`'s `"env"` object).
pub(crate) fn preset_env_file_vars(
    preset: &AgentPreset,
    home: Option<&Path>,
) -> BTreeMap<String, String> {
    let Some(management) = preset.management.as_ref() else {
        return BTreeMap::new();
    };
    management
        .auto_update
        .env_files
        .iter()
        .filter_map(|path| read_json(path, home).ok().flatten())
        .filter_map(|document| document.get("env")?.as_object().cloned())
        .flatten()
        .filter_map(|(key, value)| Some((key, value.as_str()?.to_string())))
        .collect()
}

/// `Ok(None)` when the file does not exist; `Err` when it cannot be read as JSON.
fn read_json(path: &str, home: Option<&Path>) -> Result<Option<serde_json::Value>, ()> {
    let path = expand_home(path, home.ok_or(())?).map_err(|_| ())?;
    if !path.exists() {
        return Ok(None);
    }
    let bytes = read_settings(&path).map_err(|_| ())?;
    serde_json::from_slice(&bytes).map(Some).map_err(|_| ())
}

fn dotted<'a>(document: &'a serde_json::Value, key: &str) -> Option<&'a serde_json::Value> {
    key.split('.')
        .try_fold(document, |cursor, part| cursor.get(part))
}

/// Bound settings reads, including malformed or unexpectedly large documents.
fn read_settings(path: &Path) -> Result<Vec<u8>, String> {
    use std::io::Read;
    const MAX_SETTINGS: u64 = 1024 * 1024;
    let file = std::fs::File::open(path).map_err(|error| format!("{}: {error}", path.display()))?;
    let mut bytes = Vec::new();
    file.take(MAX_SETTINGS + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() as u64 > MAX_SETTINGS {
        return Err("harness settings exceed 1 MiB".into());
    }
    Ok(bytes)
}

/// Harnesses that never update themselves are updated by the daemon, and the
/// switch defaults off until the owner turns it on.
pub(crate) fn schedules_updates(management: &HarnessManagement) -> bool {
    matches!(
        management.auto_update.behavior,
        AutoUpdateBehavior::Notify | AutoUpdateBehavior::Manual | AutoUpdateBehavior::Unknown
    ) && management.update.current().is_some()
}

/// An update recipe with no native control is itself a switch: xMatrix records
/// the owner's choice and runs the recipe. Upstream `automatic` harnesses with
/// no published switch (Cursor, Trae) are included.
pub(crate) fn policy_switch(management: &HarnessManagement) -> bool {
    management.auto_update.behavior != AutoUpdateBehavior::Unsupported
        && management.auto_update.controls.is_empty()
        && management.update.current().is_some()
}

/// Whether the daemon runs this harness's update recipe itself: whenever its
/// automatic-update switch shows on and it has a recipe. A harness's own
/// updater is not relied on, since an xMatrix launch is headless and many
/// updaters run only interactively or refuse the install layout they find.
pub(crate) fn daemon_runs_updates(preset: &AgentPreset, policy: &HarnessPolicy) -> bool {
    runs_updates(preset, || effective_auto_update(preset, policy))
}

fn runs_updates(preset: &AgentPreset, observed: impl FnOnce() -> &'static str) -> bool {
    preset
        .management
        .as_ref()
        .is_some_and(|management| management.update.current().is_some())
        && observed() == "enabled"
}

fn expand_home(path: &str, home: &Path) -> Result<PathBuf, String> {
    let relative = path
        .strip_prefix("~/")
        .filter(|rest| !rest.is_empty() && !rest.split('/').any(|part| part == ".."))
        .ok_or_else(|| format!("settings path {path} is not inside the home directory"))?;
    Ok(home.join(relative))
}

fn set_dotted_key(
    document: &mut serde_json::Value,
    dotted: &str,
    value: serde_json::Value,
) -> Result<(), String> {
    let mut parts = dotted.split('.').peekable();
    let mut cursor = document;
    while let Some(part) = parts.next() {
        if part.is_empty() {
            return Err(format!("invalid settings key {dotted}"));
        }
        let object = cursor
            .as_object_mut()
            .ok_or_else(|| format!("settings key {dotted} crosses a non-object value"))?;
        if parts.peek().is_none() {
            object.insert(part.to_string(), value);
            return Ok(());
        }
        cursor = object
            .entry(part.to_string())
            .or_insert_with(|| serde_json::Value::Object(Default::default()));
    }
    Err(format!("invalid settings key {dotted}"))
}

/// Set one registry-named switch in a JSON settings file, creating the file
/// and its parents when absent and keeping every other key. A file that is not
/// plain JSON (for example JSON with comments) is left untouched.
pub(crate) fn set_json_control(
    control: &FileControl,
    enabled: bool,
    home: &Path,
) -> Result<PathBuf, String> {
    let path = expand_home(&control.path, home)?;
    let mut document = match std::fs::metadata(&path) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => serde_json::json!({}),
        Err(error) => return Err(error.to_string()),
        Ok(_) => match read_settings(&path)? {
            bytes if bytes.iter().all(u8::is_ascii_whitespace) => serde_json::json!({}),
            bytes => serde_json::from_slice(&bytes).map_err(|_| {
                format!(
                    "{} is not plain JSON; it was left unchanged",
                    path.display()
                )
            })?,
        },
    };
    if !document.is_object() {
        return Err(format!("{} is not a JSON object", path.display()));
    }
    let value = if enabled {
        control.enabled
    } else {
        control.disabled
    };
    set_dotted_key(&mut document, &control.key, serde_json::Value::Bool(value))?;
    config::write_json_atomically(&path, &document)?;
    Ok(path)
}

/// Launch-time additions for one Run of `preset_id` while its recorded policy
/// is off: the preset's env switch and disabled flag, nothing else.
#[derive(Debug, PartialEq, Eq)]
pub(crate) struct SpawnAutoUpdate {
    pub(crate) runtime_args: Vec<String>,
    pub(crate) acp_args: Vec<String>,
    pub(crate) env: Vec<(String, String)>,
    pub(crate) remove_env: Vec<String>,
}

pub(crate) fn spawn_auto_update_overrides(
    preset_id: Option<&str>,
    backend: Option<&str>,
    runtime_args: &[String],
    acp_args: &[String],
) -> SpawnAutoUpdate {
    spawn_overrides_with_policy(
        &HarnessPolicy::load(),
        preset_id,
        backend,
        runtime_args,
        acp_args,
    )
}

pub(crate) fn spawn_overrides_with_policy(
    policy: &HarnessPolicy,
    preset_id: Option<&str>,
    backend: Option<&str>,
    runtime_args: &[String],
    acp_args: &[String],
) -> SpawnAutoUpdate {
    let mut overrides = SpawnAutoUpdate {
        runtime_args: runtime_args.to_vec(),
        acp_args: acp_args.to_vec(),
        env: Vec::new(),
        remove_env: Vec::new(),
    };
    let Some(preset) = preset_id
        .and_then(agent_preset_by_id)
        .filter(|preset| Some(preset.id.as_str()) == preset_id)
    else {
        return overrides;
    };
    let Some(enabled_policy) = policy.auto_update(&preset.id) else {
        return overrides;
    };
    let Some(management) = preset.management.as_ref() else {
        return overrides;
    };
    for control in &management.auto_update.controls {
        match control {
            AutoUpdateControl::Env {
                key,
                enabled,
                disabled,
            } => {
                if !enabled_policy {
                    overrides.env.push((key.clone(), disabled.clone()));
                } else if let Some(value) = enabled {
                    overrides.env.push((key.clone(), value.clone()));
                } else {
                    overrides.remove_env.push(key.clone());
                }
            }
            AutoUpdateControl::Flag { disabled } => {
                if enabled_policy {
                    overrides.runtime_args.retain(|arg| arg != disabled);
                    overrides.acp_args.retain(|arg| arg != disabled);
                    continue;
                }
                // An ACP launch without explicit argv uses its ACP args, which
                // default to the preset's own (see `generic_acp_spawn_args`).
                let args = if backend == Some("acp") && overrides.runtime_args.is_empty() {
                    if overrides.acp_args.is_empty() {
                        overrides.acp_args = preset
                            .acp_args
                            .clone()
                            .unwrap_or_else(|| vec!["acp".to_string()]);
                    }
                    &mut overrides.acp_args
                } else {
                    &mut overrides.runtime_args
                };
                if !args.contains(disabled) {
                    args.push(disabled.clone());
                }
            }
            AutoUpdateControl::Json(_)
            | AutoUpdateControl::Toml(_)
            | AutoUpdateControl::Command { .. } => {}
        }
    }
    overrides
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_test_support::TempDir;

    #[test]
    fn policy_persistence_locks_observations_json_controls_and_spawn_overrides() {
        // 1. Atomic persistence preserves other presets & malformed files.
        let dir = TempDir::new("harness-policy");
        let path = dir.join("nested").join(POLICY_FILE);
        assert_eq!(
            HarnessPolicy::read(&path).unwrap(),
            HarnessPolicy::default()
        );
        HarnessPolicy::record(&path, "codex", true).unwrap();
        HarnessPolicy::record(&path, "claude", false).unwrap();
        HarnessPolicy::record(&path, "codex", false).unwrap();
        let policy = HarnessPolicy::read(&path).unwrap();
        assert_eq!(
            (
                policy.auto_update("codex"),
                policy.auto_update("claude"),
                policy.auto_update("gemini")
            ),
            (Some(false), Some(false), None)
        );
        let raw: serde_json::Value =
            serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(raw["claude"], serde_json::json!({"autoUpdate": false}));
        assert_eq!(
            std::fs::read_dir(path.parent().unwrap()).unwrap().count(),
            2
        );
        std::fs::write(&path, b"{not json").unwrap();
        assert!(HarnessPolicy::record(&path, "codex", true).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"{not json");

        #[cfg(unix)]
        {
            let ldir = TempDir::new("policy-lock");
            let lpath = ldir.join(POLICY_FILE);
            let held = lock_policy(&lpath).unwrap();
            let inherited = held.0.try_clone().unwrap();
            assert!(
                HarnessPolicy::record(&lpath, "codex", true)
                    .unwrap_err()
                    .contains("in progress")
            );
            drop(held);
            HarnessPolicy::record(&lpath, "codex", true).unwrap();
            assert_eq!(
                HarnessPolicy::read(&lpath).unwrap().auto_update("codex"),
                Some(true)
            );
            drop(inherited);
        }

        // 2. Observed auto-update states & daemon update scheduling.
        let home = TempDir::new("policy-obs");
        let empty = HarnessPolicy::default();
        let preset = |id| agent_preset_by_id(id).unwrap();
        let obs = |id, p| observed_auto_update(preset(id), p, Some(&home), |_| None);
        for (id, state) in [
            ("claude", "enabled"),
            ("cursor", "enabled"),
            ("gemini", "enabled"),
            ("openclaw", "disabled"),
            ("codex", "disabled"),
            ("kiro", "enabled"),
            ("custom", "unknown"),
        ] {
            assert_eq!(obs(id, &empty), state, "{id}");
        }
        let mut pol = HarnessPolicy::default();
        for (id, v) in [
            ("gemini", true),
            ("codex", true),
            ("claude", false),
            ("kiro", false),
            ("grok", true),
        ] {
            pol.0.insert(id.into(), v);
        }
        let mut grok_off = HarnessPolicy::default();
        grok_off.0.insert("grok".into(), false);
        assert_eq!(
            (obs("codex", &pol), obs("claude", &pol), obs("kiro", &pol)),
            ("enabled", "disabled", "disabled")
        );
        assert_eq!(
            (
                obs("grok", &empty),
                obs("grok", &pol),
                obs("grok", &grok_off)
            ),
            ("unknown", "enabled", "disabled")
        );

        let AutoUpdateControl::Json(ctrl) = &preset("gemini")
            .management
            .as_ref()
            .unwrap()
            .auto_update
            .controls[0]
        else {
            panic!()
        };
        let gpath = set_json_control(ctrl, false, &home).unwrap();
        assert_eq!(obs("gemini", &pol), "disabled");
        set_json_control(ctrl, true, &home).unwrap();
        assert_eq!(obs("gemini", &pol), "enabled");
        std::fs::write(&gpath, b"not json").unwrap();
        assert_eq!(obs("gemini", &pol), "unknown");
        assert!(
            schedules_updates(preset("codex").management.as_ref().unwrap())
                && !schedules_updates(preset("claude").management.as_ref().unwrap())
                && !schedules_updates(preset("cursor").management.as_ref().unwrap())
                && policy_switch(preset("cursor").management.as_ref().unwrap())
                && policy_switch(preset("trae").management.as_ref().unwrap())
                && !policy_switch(preset("amp").management.as_ref().unwrap())
                && !policy_switch(preset("custom").management.as_ref().unwrap())
        );
        let mut cursor_off = HarnessPolicy::default();
        cursor_off.0.insert("cursor".into(), false);
        let mut cursor_on = HarnessPolicy::default();
        cursor_on.0.insert("cursor".into(), true);
        assert_eq!(
            (
                obs("cursor", &empty),
                obs("cursor", &cursor_off),
                obs("cursor", &cursor_on),
                obs("trae", &empty)
            ),
            ("enabled", "disabled", "enabled", "enabled")
        );
        assert!(
            daemon_runs_updates(preset("cursor"), &empty)
                && !daemon_runs_updates(preset("cursor"), &cursor_off)
                && daemon_runs_updates(preset("cursor"), &cursor_on)
        );

        for id in ["claude", "cursor", "codex", "copilot"] {
            assert!(
                runs_updates(preset(id), || "enabled")
                    && !runs_updates(preset(id), || "disabled")
                    && !runs_updates(preset(id), || "unknown")
            );
        }
        assert!(
            daemon_runs_updates(preset("codex"), &pol)
                && !daemon_runs_updates(preset("codex"), &empty)
        );

        // 3. Claude updater gate (env vars, .claude.json, .claude/settings.json).
        let chome = TempDir::new("claude-gate");
        let cobs = |p: &HarnessPolicy, vars: &[(&str, &str)]| {
            let m: BTreeMap<_, _> = vars
                .iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect();
            observed_auto_update(preset("claude"), p, Some(&chome), |k| m.get(k).cloned())
        };
        assert_eq!(cobs(&empty, &[]), "enabled");
        for (k, v, exp) in [
            ("DISABLE_AUTOUPDATER", "true", "disabled"),
            ("DISABLE_AUTOUPDATER", "0", "enabled"),
            ("DISABLE_UPDATES", "x", "disabled"),
            ("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "1", "disabled"),
        ] {
            assert_eq!(cobs(&empty, &[(k, v)]), exp);
        }
        let mut on = HarnessPolicy::default();
        on.0.insert("claude".into(), true);
        assert_eq!(cobs(&on, &[("DISABLE_AUTOUPDATER", "1")]), "enabled");
        std::fs::write(
            chome.join(".claude.json"),
            br#"{"autoUpdates":false,"installMethod":"npm"}"#,
        )
        .unwrap();
        assert_eq!(cobs(&empty, &[]), "disabled");
        std::fs::write(chome.join(".claude.json"), br#"{"autoUpdates":false,"installMethod":"native","autoUpdatesProtectedForNative":true}"#).unwrap();
        assert_eq!(cobs(&empty, &[]), "enabled");
        std::fs::create_dir_all(chome.join(".claude")).unwrap();
        std::fs::write(
            chome.join(".claude/settings.json"),
            br#"{"env":{"DISABLE_AUTOUPDATER":"1"}}"#,
        )
        .unwrap();
        assert_eq!(
            (cobs(&empty, &[]), cobs(&on, &[])),
            ("disabled", "disabled")
        );

        // 4. JSON control preserves sibling keys, rejects invalid JSON/paths.
        let jhome = TempDir::new("json-ctrl");
        let fc = FileControl {
            path: "~/.gemini/settings.json".into(),
            key: "general.enableAutoUpdate".into(),
            enabled: true,
            disabled: false,
        };
        let jpath = set_json_control(&fc, false, &jhome).unwrap();
        let read_j = || {
            serde_json::from_slice::<serde_json::Value>(&std::fs::read(&jpath).unwrap()).unwrap()
        };
        assert_eq!(
            read_j(),
            serde_json::json!({"general":{"enableAutoUpdate":false}})
        );
        std::fs::write(
            &jpath,
            br#"{"theme":"dark","general":{"vimMode":true,"enableAutoUpdate":false},"mcp":[1,2]}"#,
        )
        .unwrap();
        set_json_control(&fc, true, &jhome).unwrap();
        assert_eq!(
            read_j(),
            serde_json::json!({"theme":"dark","general":{"vimMode":true,"enableAutoUpdate":true},"mcp":[1,2]})
        );
        for bad in [
            &b"{ // comment\n \"a\": 1 }"[..],
            b"[1, 2]",
            br#"{"general": "flat"}"#,
        ] {
            std::fs::write(&jpath, bad).unwrap();
            assert!(
                set_json_control(&fc, true, &jhome).is_err()
                    && std::fs::read(&jpath).unwrap() == bad
            );
        }
        for esc in ["/etc/settings.json", "~/../x.json", "~/"] {
            assert!(
                set_json_control(
                    &FileControl {
                        path: esc.into(),
                        ..fc.clone()
                    },
                    true,
                    &jhome
                )
                .is_err()
            );
        }

        // 5. Spawn overrides for enabled vs disabled presets.
        let mut en = HarnessPolicy::default();
        for id in ["claude", "copilot", "junie"] {
            en.0.insert(id.into(), true);
        }
        assert_eq!(
            spawn_overrides_with_policy(&en, Some("claude"), None, &[], &[]).remove_env,
            ["DISABLE_AUTOUPDATER"]
        );
        assert_eq!(
            spawn_overrides_with_policy(&en, Some("copilot"), None, &[], &[]).env,
            [("COPILOT_AUTO_UPDATE".into(), "true".into())]
        );
        assert!(
            spawn_overrides_with_policy(
                &en,
                Some("junie"),
                Some("acp"),
                &[],
                &["--skip-update-check".into()]
            )
            .acp_args
            .is_empty()
        );

        let mut dis = HarnessPolicy::default();
        dis.0.insert("claude".into(), false);
        dis.0.insert("junie".into(), false);
        dis.0.insert("kimi".into(), true);
        let args = vec!["--dangerously-skip-permissions".to_string()];
        let c = spawn_overrides_with_policy(&dis, Some("claude"), None, &args, &[]);
        assert_eq!(
            (c.runtime_args, c.env),
            (
                args.clone(),
                vec![("DISABLE_AUTOUPDATER".into(), "1".into())]
            )
        );
        for id in [Some("kimi"), Some("gemini"), Some("no-such"), None] {
            let n = spawn_overrides_with_policy(&dis, id, None, &args, &[]);
            assert!(n.env.is_empty() && n.runtime_args == args);
        }
        let j = spawn_overrides_with_policy(&dis, Some("junie"), Some("acp"), &[], &[]);
        assert_eq!(j.acp_args, ["--acp=true", "--skip-update-check"]);
        let j_exp = spawn_overrides_with_policy(
            &dis,
            Some("junie"),
            Some("acp"),
            &["--acp=true".into(), "--skip-update-check".into()],
            &[],
        );
        assert!(
            j_exp.acp_args.is_empty()
                && j_exp.runtime_args == ["--acp=true", "--skip-update-check"]
        );
    }
}
