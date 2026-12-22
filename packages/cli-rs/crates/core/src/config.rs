use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

use crate::error::{CliError, Result};
use crate::hex::sha256_hex;
use crate::human_connection::derive_connection_url as derive_human_connection_url;
use crate::protocol::{AuthUser, DEFAULT_HUB_URL, normalize_hub_url};

/// A configured text value, with surrounding whitespace removed and blanks absent.
pub fn non_empty_env(name: &str) -> Option<String> {
    crate::run_env::var(name)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

/// Whether an optional flag value represents a truthy toggle (`1`, `true`, `yes`, `on`).
pub fn env_flag_enabled(value: Option<&str>) -> bool {
    xmatrix_harness::quota::is_flag_enabled_value(value)
}

/// Whether environment variable `name` is set to a truthy toggle.
pub fn env_flag(name: &str) -> bool {
    env_flag_enabled(crate::run_env::var(name).ok().as_deref())
}

/// The bounded opaque key used by management workspace producers and consumers.
pub fn normalized_management_workspace_key(value: &str) -> Option<&str> {
    let value = value.trim();
    (!value.is_empty()
        && value.len() <= 128
        && value.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | ':')
        }))
    .then_some(value)
}

const MACHINE_ID_PREFIX: &str = "machine:";
pub const SESSION_MAX_AGE_SECS: u64 = 7 * 24 * 60 * 60;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliSession {
    pub token: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub refresh_token: Option<String>,
    pub user: AuthUser,
    pub hub_url: String,
    pub relay_url: String,
    pub updated_at: String,
    pub expires_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineFingerprint {
    pub source: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PreviousMachineId {
    pub machine_id: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub machine_fingerprint: Option<MachineFingerprint>,
    pub rotated_at: String,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MachineIdentity {
    pub machine_id: String,
    pub fingerprint: MachineFingerprint,
    /// Minted ids this config directory used before; see `legacy_machine_ids`.
    pub legacy_machine_ids: Vec<String>,
    /// For a WSL distribution, the Machine id of its Windows host.
    pub parent_machine_id: Option<String>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct CliConfig {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub session: Option<CliSession>,
    #[serde(rename = "machineId", skip_serializing_if = "Option::is_none")]
    pub machine_id: Option<String>,
    #[serde(
        rename = "machineFingerprint",
        skip_serializing_if = "Option::is_none",
        default
    )]
    pub machine_fingerprint: Option<MachineFingerprint>,
    #[serde(
        rename = "previousMachineIds",
        skip_serializing_if = "Vec::is_empty",
        default
    )]
    pub previous_machine_ids: Vec<PreviousMachineId>,
    /// Last-resort host identity for a host that exposes none.
    #[serde(
        rename = "machineSeed",
        skip_serializing_if = "Option::is_none",
        default
    )]
    pub machine_seed: Option<String>,
    /// Whether the local CLI/daemon may read provider credential stores to probe remaining quota.
    #[serde(
        rename = "quotaProbes",
        skip_serializing_if = "Option::is_none",
        default
    )]
    pub quota_probes: Option<bool>,
    /// Per-harness grants to read a harness's local sign-in to show its quota,
    /// for harnesses with no official quota interface (off by default; see
    /// `quota_access`). Never sent anywhere: the Hub sees only granted or not.
    #[serde(
        rename = "quotaAccess",
        skip_serializing_if = "std::collections::BTreeMap::is_empty",
        default
    )]
    pub quota_access: std::collections::BTreeMap<String, xmatrix_harness::quota::SignInReadGrant>,
    /// This machine's explicit choice about CLI network diagnostics; unset defers to the
    /// account's choice and defaults (`telemetry_consent`).
    #[serde(rename = "telemetry", skip_serializing_if = "Option::is_none", default)]
    pub telemetry: Option<bool>,
}

pub const QUOTA_PROBES_DISABLE_ENV: &str = "XMATRIX_DISABLE_QUOTA_PROBES";
pub const TELEMETRY_ENV: &str = "XMATRIX_TELEMETRY";
pub const DO_NOT_TRACK_ENV: &str = "DO_NOT_TRACK";

pub fn parse_bool_setting(value: &str) -> Option<bool> {
    match value.trim().to_ascii_lowercase().as_str() {
        "1" | "true" | "yes" | "on" => Some(true),
        "0" | "false" | "no" | "off" => Some(false),
        _ => None,
    }
}

pub fn quota_probes_disabled_with(
    config: &CliConfig,
    env: impl Fn(&str) -> Option<String>,
) -> bool {
    if let Some(raw) = env(QUOTA_PROBES_DISABLE_ENV)
        && let Some(disabled) = parse_bool_setting(&raw)
    {
        return disabled;
    }
    config.quota_probes == Some(false)
}

pub fn load_config_sync() -> CliConfig {
    let path = config_path();
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|raw| parse_config(&raw).ok())
        .unwrap_or_default()
}

pub fn quota_probes_disabled() -> bool {
    let config = load_config_sync();
    quota_probes_disabled_with(&config, |key| crate::run_env::var(key).ok())
}

pub async fn set_quota_probes_enabled(enabled: bool) -> Result<()> {
    let mut config = load_config().await;
    config.quota_probes = Some(enabled);
    write_config(&config).await
}

pub async fn set_telemetry_enabled(enabled: bool) -> Result<()> {
    let mut config = load_config().await;
    config.telemetry = Some(enabled);
    write_config(&config).await
}

pub fn config_dir() -> PathBuf {
    if let Ok(dir) = TASK_CONFIG_DIR_OVERRIDE.try_with(Clone::clone) {
        return dir;
    }
    if let Ok(dir) = crate::run_env::var("XMATRIX_CONFIG_DIR") {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".config")
        .join("xmatrix")
}

#[doc(hidden)]
pub async fn scope_config_dir_for_test<F: std::future::Future>(
    dir: PathBuf,
    future: F,
) -> F::Output {
    TASK_CONFIG_DIR_OVERRIDE.scope(dir, future).await
}

#[doc(hidden)]
pub fn has_scoped_config_dir_for_test() -> bool {
    TASK_CONFIG_DIR_OVERRIDE.try_with(|_| ()).is_ok()
}

// Agent child commands route through their inherited Run brokers, not the Human
// session store. This is routing only, never a credential or grant.
static PROCESS_AGENT_CLI_HUB: std::sync::OnceLock<String> = std::sync::OnceLock::new();

pub fn install_agent_cli_hub(hub: String) -> Result<()> {
    match PROCESS_AGENT_CLI_HUB.get() {
        Some(current) if current == &hub => Ok(()),
        Some(_) => Err(CliError::Auth("Agent command Hub is already fixed".into())),
        None => PROCESS_AGENT_CLI_HUB
            .set(hub)
            .map_err(|_| CliError::Auth("Failed to fix Agent command Hub".into())),
    }
}

pub fn agent_cli_hub() -> Option<&'static str> {
    PROCESS_AGENT_CLI_HUB.get().map(String::as_str)
}

tokio::task_local! {
    static TASK_CONFIG_DIR_OVERRIDE: PathBuf;
    static TASK_DAEMON_TASKS: DaemonTaskSet;
}

/// Every task a daemon runtime spawned, so the runtime can take them down with it.
///
/// `tokio::spawn` detaches. A daemon runtime that returned (restart,
/// Hub shutdown) used to leave its broker accept loops, registry maintenance
/// and report retries running: the replacement runtime found
/// `auth-broker.sock` still served by the old one, fell back to a TCP port the
/// daemon record never advertised, and two reconcilers fought over one
/// registry file.
#[derive(Clone, Default)]
pub struct DaemonTaskSet {
    handles: std::sync::Arc<std::sync::Mutex<Vec<tokio::task::AbortHandle>>>,
}

impl DaemonTaskSet {
    pub fn new() -> Self {
        Self::default()
    }

    fn track(&self, handle: tokio::task::AbortHandle) {
        if let Ok(mut handles) = self.handles.lock() {
            handles.retain(|tracked| !tracked.is_finished());
            handles.push(handle);
        }
    }

    #[cfg(test)]
    /// Tasks that are still running.
    pub(crate) fn live(&self) -> usize {
        self.handles
            .lock()
            .map(|handles| {
                handles
                    .iter()
                    .filter(|handle| !handle.is_finished())
                    .count()
            })
            .unwrap_or(0)
    }

    /// Cancel every tracked task and wait, briefly, for the runtime to drop
    /// them: a dropped socket listener unlinks its path, which is what the
    /// replacement runtime needs to find gone.
    pub async fn abort_all(&self) -> usize {
        let handles = self
            .handles
            .lock()
            .map(|mut handles| std::mem::take(&mut *handles))
            .unwrap_or_default();
        for handle in &handles {
            handle.abort();
        }
        let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(2);
        while handles.iter().any(|handle| !handle.is_finished())
            && tokio::time::Instant::now() < deadline
        {
            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        }
        handles.len()
    }
}

pub async fn scope_daemon_tasks<F: std::future::Future>(
    tasks: DaemonTaskSet,
    future: F,
) -> F::Output {
    TASK_DAEMON_TASKS.scope(tasks, future).await
}

pub fn spawn_daemon_task<F>(future: F) -> tokio::task::JoinHandle<F::Output>
where
    F: std::future::Future + Send + 'static,
    F::Output: Send + 'static,
{
    let tasks = TASK_DAEMON_TASKS.try_with(Clone::clone).ok();
    let handle = match tasks.clone() {
        Some(tasks) => tokio::spawn(TASK_DAEMON_TASKS.scope(tasks, future)),
        None => tokio::spawn(future),
    };
    if let Some(tasks) = tasks {
        tasks.track(handle.abort_handle());
    }
    handle
}

/// The configured location for local Run logs and registry sidecars.
pub fn daemon_run_log_dir() -> PathBuf {
    crate::run_env::var("XMATRIX_RUN_LOG_DIR")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| config_dir().join("runs"))
}

/// Enumerate sidecar filenames; each consumer still validates its own records.
/// Best-effort callers treat an unreadable directory as an empty iterator.
pub fn daemon_run_sidecar_paths(dir: &Path) -> impl Iterator<Item = PathBuf> {
    std::fs::read_dir(dir)
        .ok()
        .into_iter()
        .flatten()
        .filter_map(std::result::Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.ends_with(".registry.json"))
        })
}

pub fn config_path() -> PathBuf {
    config_dir().join("config.json")
}

pub(crate) fn session_path() -> PathBuf {
    config_dir().join("session.json")
}

pub(crate) fn sessions_dir() -> PathBuf {
    config_dir().join("sessions")
}

pub fn normalized_hub_origin(hub_url: &str) -> String {
    let normalized = normalize_hub_url(Some(hub_url));
    reqwest::Url::parse(&normalized)
        .ok()
        .map(|url| url.origin().ascii_serialization())
        .unwrap_or(normalized)
}

pub fn session_path_for_hub(hub_url: &str) -> PathBuf {
    let hub = normalized_hub_origin(hub_url);
    let file_name = if hub == DEFAULT_HUB_URL {
        "production.json".to_string()
    } else {
        format!("custom-{}.json", sha256_hex(hub.as_bytes()))
    };
    sessions_dir().join(file_name)
}

/// Atomically promotes a same-directory temporary file over its destination.
///
/// The temporary file must be on the same filesystem as the destination.
/// Rust maps this to the platform's replace-existing rename operation; callers
/// must not delete the durable destination first and create a crash window.
pub fn replace_file_atomically(temporary: &Path, destination: &Path) -> std::io::Result<()> {
    std::fs::rename(temporary, destination)
}

/// Returns a collision-resistant temporary path beside `destination`.
pub fn unique_temporary_path(destination: &Path) -> PathBuf {
    let mut file_name = destination.file_name().unwrap_or_default().to_os_string();
    file_name.push(format!(
        ".tmp-{}-{}",
        std::process::id(),
        uuid::Uuid::new_v4()
    ));
    destination.with_file_name(file_name)
}

/// Writes `value` as pretty JSON through a same-directory temporary file and a
/// replace-existing rename, creating the parent directory first.
pub fn write_json_atomically(
    path: &Path,
    value: &serde_json::Value,
) -> std::result::Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("{}: {error}", parent.display()))?;
    }
    let mut bytes = serde_json::to_vec_pretty(value).map_err(|error| error.to_string())?;
    bytes.push(b'\n');
    let temporary = unique_temporary_path(path);
    let written =
        std::fs::write(&temporary, &bytes).and_then(|()| replace_file_atomically(&temporary, path));
    if let Err(error) = written {
        let _ = std::fs::remove_file(&temporary);
        return Err(format!("{}: {error}", path.display()));
    }
    Ok(())
}

/// Ensures `path` exists with owner-only (`0700` on Unix) permissions.
pub fn ensure_private_dir(path: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt as _;
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}

fn open_private_file_with(
    path: &Path,
    configure: impl FnOnce(&mut std::fs::OpenOptions),
    strict_chmod: bool,
) -> std::io::Result<std::fs::File> {
    let mut options = std::fs::OpenOptions::new();
    configure(&mut options);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt as _;
        options.mode(0o600);
    }
    let file = options.open(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt as _;
        let res = file.set_permissions(std::fs::Permissions::from_mode(0o600));
        if strict_chmod {
            res?;
        }
    }
    #[cfg(not(unix))]
    let _ = strict_chmod;
    Ok(file)
}

/// Opens `path` for appending with owner-only (`0600` on Unix) permissions.
pub fn open_private_append_file(path: &Path) -> std::io::Result<std::fs::File> {
    open_private_file_with(path, |o| { o.create(true).append(true); }, false)
}

/// Opens or truncates `path` for writing with owner-only (`0600` on Unix) permissions.
pub fn create_private_file(path: &Path) -> std::io::Result<std::fs::File> {
    open_private_file_with(path, |o| { o.create(true).truncate(true).write(true); }, true)
}

/// Writes `bytes` to `path` with owner-only (`0600` on Unix) permissions.
pub fn write_private_file(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    use std::io::Write as _;
    create_private_file(path)?.write_all(bytes)
}

/// Crash-safe, owner-private (`0600` on Unix) atomic file write:
/// creates parent directory, stages into a unique sibling temp file (`create_new`),
/// fsyncs the temp file, and atomically replaces `path` (cleaning up on failure).
pub fn write_private_file_atomically(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    use std::io::Write as _;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let temporary = unique_temporary_path(path);
    let write_res = (|| -> std::io::Result<()> {
        let mut options = std::fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt as _;
            options.mode(0o600);
        }
        let mut file = options.open(&temporary)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        Ok(())
    })();
    let result = write_res.and_then(|()| replace_file_atomically(&temporary, path));
    if result.is_err() {
        let _ = std::fs::remove_file(&temporary);
    } else {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt as _;
            let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
        }
    }
    result
}

/// Root of Claude Code's per-project transcript store (`<claude config>/projects`).
/// Honors `CLAUDE_CONFIG_DIR`, else falls back to `~/.claude`. Claude resolves
/// `--resume <id>` against the transcript directory for the *current* working
/// directory, so this is how we verify a resume session belongs to a given cwd.
pub fn claude_projects_dir() -> Option<PathBuf> {
    if let Ok(dir) = crate::run_env::var("CLAUDE_CONFIG_DIR") {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return Some(PathBuf::from(trimmed).join("projects"));
        }
    }
    dirs::home_dir().map(|home| home.join(".claude").join("projects"))
}

pub(crate) async fn load_config() -> CliConfig {
    let path = config_path();
    match tokio::fs::read_to_string(&path).await {
        Ok(raw) => parse_config(&raw).unwrap_or_else(|err| {
            eprintln!(
                "Warning: failed to parse xMatrix config at {}: {err}",
                path.display()
            );
            CliConfig::default()
        }),
        Err(_) => CliConfig::default(),
    }
}

pub async fn active_hub_url() -> String {
    if let Some(hub) = agent_cli_hub() {
        return hub.to_string();
    }
    if let Some(hub) = non_empty_env("XMATRIX_HUB_URL") {
        return normalized_hub_origin(&hub);
    }
    DEFAULT_HUB_URL.to_string()
}

pub(crate) async fn load_session() -> Option<CliSession> {
    let hub_url = active_hub_url().await;
    load_session_for_hub(&hub_url).await
}

pub async fn load_session_for_hub(hub_url: &str) -> Option<CliSession> {
    let hub = normalized_hub_origin(hub_url);
    let path = session_path_for_hub(&hub);
    if let Ok(raw) = tokio::fs::read_to_string(&path).await {
        match parse_session(&raw) {
            Ok(session) if normalized_hub_origin(&session.hub_url) == hub => {
                return Some(session);
            }
            Ok(_) => {
                eprintln!(
                    "Warning: refusing xMatrix session at {} because its Hub origin does not match {}",
                    path.display(),
                    hub
                );
            }
            Err(err) => {
                eprintln!(
                    "Warning: failed to parse xMatrix session at {}: {err}",
                    path.display()
                );
            }
        }
    }

    let legacy = load_legacy_session().await?;
    let legacy_hub = normalized_hub_origin(&legacy.hub_url);
    let legacy_path = session_path_for_hub(&legacy_hub);
    if !legacy_path.exists()
        && let Err(err) = write_session(&legacy).await
    {
        eprintln!("Warning: failed to migrate legacy xMatrix session: {err}");
        return (legacy_hub == hub).then_some(legacy);
    }
    if let Err(err) = remove_legacy_session().await {
        eprintln!("Warning: failed to remove migrated legacy xMatrix session: {err}");
    }
    (legacy_hub == hub).then_some(legacy)
}

pub async fn save_session(
    token: String,
    refresh_token: Option<String>,
    user: AuthUser,
    hub_url: String,
    relay_url: String,
    expires_at: Option<String>,
) -> Result<CliSession> {
    migrate_legacy_session().await?;
    let hub = normalized_hub_origin(&hub_url);
    let relay = if relay_url.is_empty() {
        derive_human_connection_url(&hub)
    } else {
        relay_url
    };

    let session = CliSession {
        token,
        refresh_token,
        user,
        hub_url: hub,
        relay_url: relay,
        updated_at: chrono_now(),
        expires_at: expires_at.unwrap_or_else(default_session_expires_at),
    };

    let dir = config_dir();
    tokio::fs::create_dir_all(&dir).await?;

    write_session(&session).await?;

    let mut config = load_config().await;
    if config.session.is_some() {
        config.session = None;
        write_config(&config).await?;
    }

    Ok(session)
}

pub async fn clear_session_for_hub(hub_url: &str) -> Result<()> {
    let mut config = load_config().await;
    config.session = None;
    let session_remove = tokio::fs::remove_file(session_path_for_hub(hub_url)).await;
    if let Err(e) = session_remove
        && e.kind() != std::io::ErrorKind::NotFound
    {
        return Err(CliError::Io(e));
    }
    write_config(&config).await
}

/// Every session saved under a state root, one per Hub; unreadable files are skipped.
pub async fn sessions_in_state_root(state_root: &Path) -> Vec<CliSession> {
    let mut sessions = Vec::new();
    let Ok(mut entries) = tokio::fs::read_dir(state_root.join("sessions")).await else {
        return sessions;
    };
    while let Ok(Some(entry)) = entries.next_entry().await {
        if let Ok(raw) = tokio::fs::read_to_string(entry.path()).await
            && let Ok(session) = parse_session(&raw)
        {
            sessions.push(session);
        }
    }
    sessions
}

pub async fn clear_all_sessions() -> Result<()> {
    clear_all_sessions_in_state_root(&config_dir()).await
}

pub async fn clear_all_sessions_in_state_root(state_root: &Path) -> Result<()> {
    let config_path = state_root.join("config.json");
    let sanitized_config = match tokio::fs::read_to_string(&config_path).await {
        Ok(raw) => {
            let mut value: serde_json::Value =
                serde_json::from_str(raw.trim_start_matches('\u{feff}'))?;
            let Some(object) = value.as_object_mut() else {
                return Err(CliError::Auth(format!(
                    "Invalid xMatrix config at {}",
                    config_path.display()
                )));
            };
            object
                .remove("session")
                .map(|_| serde_json::to_vec_pretty(&value))
                .transpose()?
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => None,
        Err(err) => return Err(CliError::Io(err)),
    };
    ignore_missing(tokio::fs::remove_dir_all(state_root.join("sessions")).await)?;
    ignore_missing(tokio::fs::remove_file(state_root.join("session.json")).await)?;
    if let Some(json) = sanitized_config {
        write_private_json_atomically(&config_path, &json).await?;
    }
    Ok(())
}

fn non_empty_run_env(key: &str) -> Option<String> {
    crate::run_env::var(key)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

/// The owner user id of the active daemon-started Agent Run, if any.
///
/// Daemon-started Runs (and commands they spawn, including claimed standby
/// slots) must identify this Machine for the Run's own owner rather than the
/// human account currently saved in `session.json`, which may have switched
/// accounts or signed out while this Run's daemon remained active.
pub fn active_run_owner_user_id() -> Option<String> {
    if let Some(owner_user_id) = non_empty_run_env("XMATRIX_OWNER_USER_ID") {
        return Some(owner_user_id);
    }
    let raw = non_empty_run_env("XMATRIX_AGENT_REGISTRATION")?;
    serde_json::from_str::<serde_json::Value>(&raw)
        .ok()?
        .get("ownerUserId")
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

/// The Machine id of this host for the active Run's owner, or for the owner
/// logged in to `hub_url`.
pub async fn get_or_create_machine_id(hub_url: &str) -> Result<String> {
    Ok(get_or_create_machine_identity(hub_url).await?.machine_id)
}

/// The Machine identity of this host for the active Run's owner, or for the
/// owner logged in to `hub_url`.
pub async fn get_or_create_machine_identity(hub_url: &str) -> Result<MachineIdentity> {
    if let Some(owner_user_id) = active_run_owner_user_id() {
        return machine_identity_for_owner(&owner_user_id).await;
    }
    if non_empty_run_env("XMATRIX_RUN_ID").is_some() {
        return Err(CliError::Auth(
            "Agent execution context: XMATRIX_OWNER_USER_ID is required to identify this Machine; refusing Owner session fallback"
                .into(),
        ));
    }
    let session = match load_session_for_hub(hub_url).await {
        Some(session) => session,
        None => load_session().await.ok_or_else(|| {
            CliError::Auth("A Machine is identified per owner. Run: xmatrix login".into())
        })?,
    };
    machine_identity_for_owner(&session.user.id).await
}

/// A Machine is its host: the id is derived from the owner and the host
/// fingerprint, so every install, profile and config directory of this host
/// names the same Machine, and a host name change keeps it. Nothing is minted
/// except a last-resort seed where the host exposes no identity at all.
pub async fn machine_identity_for_owner(owner_user_id: &str) -> Result<MachineIdentity> {
    let mut config = load_config().await;
    let fingerprint = match current_machine_fingerprint() {
        Some(fingerprint) => fingerprint,
        None => {
            let seed = match config.machine_seed.clone() {
                Some(seed) if !seed.trim().is_empty() => seed,
                _ => {
                    let seed = format!(
                        "{}{}",
                        uuid::Uuid::new_v4().simple(),
                        uuid::Uuid::new_v4().simple()
                    );
                    config.machine_seed = Some(seed.clone());
                    write_config(&config).await?;
                    seed
                }
            };
            MachineFingerprint {
                source: "config-seed".to_string(),
                value: stable_fingerprint_value("config-seed", &seed),
            }
        }
    };
    let machine_id = derive_machine_id(owner_user_id, &fingerprint.value);
    let parent_machine_id = wsl_host_fingerprint().map(|host| {
        derive_machine_id(
            owner_user_id,
            &stable_fingerprint_value("windows-machineguid", &host),
        )
    });
    Ok(MachineIdentity {
        legacy_machine_ids: legacy_machine_ids(&config, &machine_id),
        machine_id,
        fingerprint,
        parent_machine_id,
    })
}

/// `machine:` + SHA-256 of the owner and the host fingerprint.
pub(crate) fn derive_machine_id(owner_user_id: &str, host_fingerprint: &str) -> String {
    let digest =
        sha256_hex(format!("xmatrix-machine-v1\0{owner_user_id}\0{host_fingerprint}").as_bytes());
    format!("{MACHINE_ID_PREFIX}{digest}")
}

fn is_derived_machine_id(value: &str) -> bool {
    value.strip_prefix(MACHINE_ID_PREFIX).is_some_and(|hex| {
        hex.len() == 64
            && hex
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
    })
}

/// Ids an earlier CLI minted in this config directory; the Hub adopts their
/// records into the derived id once, and they are then forgotten.
fn legacy_machine_ids(config: &CliConfig, machine_id: &str) -> Vec<String> {
    let mut ids = Vec::new();
    let previous = config
        .previous_machine_ids
        .iter()
        .map(|entry| entry.machine_id.as_str());
    for id in valid_machine_id(config.machine_id.as_deref())
        .into_iter()
        .chain(previous)
    {
        let id = id.trim();
        if id != machine_id && !is_derived_machine_id(id) && !ids.iter().any(|known| known == id) {
            ids.push(id.to_string());
        }
    }
    ids
}

/// Legacy ids still waiting for the Hub to adopt them into `machine_id`.
pub(crate) async fn pending_legacy_machine_ids(machine_id: &str) -> Vec<String> {
    legacy_machine_ids(&load_config().await, machine_id)
}

/// Forgets legacy ids after the Hub reported them adopted.
pub(crate) async fn forget_legacy_machine_ids(adopted: &[String]) -> Result<()> {
    if adopted.is_empty() {
        return Ok(());
    }
    let mut config = load_config().await;
    let is_adopted = |id: &str| adopted.iter().any(|value| value == id.trim());
    if config.machine_id.as_deref().is_some_and(is_adopted) {
        config.machine_id = None;
        config.machine_fingerprint = None;
    }
    config
        .previous_machine_ids
        .retain(|entry| !is_adopted(&entry.machine_id));
    write_config(&config).await
}

pub(crate) async fn write_config(config: &CliConfig) -> Result<()> {
    let json = serde_json::to_string_pretty(config)?;
    write_private_json_atomically(&config_path(), json.as_bytes()).await
}

async fn write_session(session: &CliSession) -> Result<()> {
    let json = serde_json::to_string_pretty(session)?;
    write_private_json_atomically(&session_path_for_hub(&session.hub_url), json.as_bytes()).await
}

async fn load_legacy_session() -> Option<CliSession> {
    if let Ok(raw) = tokio::fs::read_to_string(session_path()).await {
        match parse_session(&raw) {
            Ok(session) => return Some(session),
            Err(err) => {
                eprintln!(
                    "Warning: failed to parse legacy xMatrix session at {}: {err}",
                    session_path().display()
                );
            }
        }
    }
    load_config().await.session
}

async fn migrate_legacy_session() -> Result<()> {
    let Some(legacy) = load_legacy_session().await else {
        return Ok(());
    };
    let destination = session_path_for_hub(&legacy.hub_url);
    if !destination.exists() {
        write_session(&legacy).await?;
    }
    remove_legacy_session().await
}

fn ignore_missing(result: std::io::Result<()>) -> Result<()> {
    crate::fs::missing_file_as_none(result)?;
    Ok(())
}

async fn remove_legacy_session() -> Result<()> {
    ignore_missing(tokio::fs::remove_file(session_path()).await)?;
    let mut config = load_config().await;
    if config.session.take().is_some() {
        write_config(&config).await?;
    }
    Ok(())
}

async fn write_private_json_atomically(path: &Path, bytes: &[u8]) -> Result<()> {
    if path.parent().is_none() {
        return Err(CliError::Auth("Invalid xMatrix config file path".into()));
    }
    let destination = path.to_path_buf();
    let owned = bytes.to_vec();
    tokio::task::spawn_blocking(move || write_private_file_atomically(&destination, &owned))
        .await
        .map_err(|err| CliError::Io(std::io::Error::other(err.to_string())))?
        .map_err(CliError::Io)
}

fn valid_machine_id(value: Option<&str>) -> Option<&str> {
    value.map(str::trim).filter(|value| {
        value.starts_with(MACHINE_ID_PREFIX) && value.len() > MACHINE_ID_PREFIX.len()
    })
}

fn current_machine_fingerprint() -> Option<MachineFingerprint> {
    platform_machine_fingerprint().map(|(source, value)| MachineFingerprint {
        source: source.to_string(),
        value: stable_fingerprint_value(source, &value),
    })
}

#[cfg(target_os = "macos")]
fn platform_machine_fingerprint() -> Option<(&'static str, String)> {
    let output = std::process::Command::new("ioreg")
        .args(["-rd1", "-c", "IOPlatformExpertDevice"])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let uuid = stdout.lines().find_map(|line| {
        let (_, value) = line.split_once("\"IOPlatformUUID\" = ")?;
        Some(value.trim().trim_matches('"').to_string())
    })?;
    (!uuid.is_empty()).then_some(("darwin-ioplatformuuid", uuid))
}

#[cfg(target_os = "windows")]
fn platform_machine_fingerprint() -> Option<(&'static str, String)> {
    use std::os::windows::process::CommandExt;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut command = std::process::Command::new("reg");
    command.creation_flags(CREATE_NO_WINDOW);
    let guid = query_machine_guid(command)?;
    Some(("windows-machineguid", guid))
}

/// `reg query` prints the key path before the value line, so the GUID is the
/// last field of the `MachineGuid` line, not of the first line.
#[cfg(any(test, target_os = "windows", all(unix, not(target_os = "macos"))))]
fn parse_machine_guid(output: &str) -> Option<String> {
    output
        .lines()
        .find_map(|line| {
            let mut fields = line.split_whitespace();
            (fields.next() == Some("MachineGuid")).then(|| fields.last().map(str::to_string))?
        })
        .filter(|guid| !guid.is_empty())
}

#[cfg(any(target_os = "windows", all(unix, not(target_os = "macos"))))]
fn query_machine_guid(mut command: std::process::Command) -> Option<String> {
    let output = command
        .args([
            "query",
            r"HKLM\SOFTWARE\Microsoft\Cryptography",
            "/v",
            "MachineGuid",
        ])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    parse_machine_guid(&String::from_utf8_lossy(&output.stdout))
}

#[cfg(all(unix, not(target_os = "macos")))]
fn platform_machine_fingerprint() -> Option<(&'static str, String)> {
    // A WSL distribution is its own Machine on its Windows host. Its own
    // machine-id is often empty without systemd and is copied verbatim by
    // `wsl --export/--import`, so the host GUID plus the distribution name
    // identifies it; without interop the distribution's machine-id is used.
    if let (Some(distro), Some(host)) = (wsl_distro_name(), wsl_host_fingerprint()) {
        return Some(("wsl-distro", format!("{host}\0{distro}")));
    }
    ["/etc/machine-id", "/var/lib/dbus/machine-id"]
        .iter()
        .find_map(|path| {
            let value = std::fs::read_to_string(path).ok()?;
            let trimmed = value.trim().to_string();
            (!trimmed.is_empty()).then_some(("linux-machine-id", trimmed))
        })
}

#[cfg(all(unix, not(target_os = "macos")))]
fn wsl_distro_name() -> Option<String> {
    let release = std::fs::read_to_string("/proc/sys/kernel/osrelease").ok()?;
    if !release.to_ascii_lowercase().contains("microsoft") {
        return None;
    }
    // A service started without WSL's environment still resolves its
    // distribution through `wslpath`, so both paths name the same Machine.
    crate::run_env::var("WSL_DISTRO_NAME")
        .ok()
        .map(|name| name.trim().to_string())
        .filter(|name| !name.is_empty())
        .or_else(|| {
            let output = std::process::Command::new("wslpath")
                .args(["-w", "/"])
                .output()
                .ok()?;
            output
                .status
                .success()
                .then(|| wsl_distro_from_unc(&String::from_utf8_lossy(&output.stdout)))?
        })
}

/// `\\wsl.localhost\Ubuntu\` or `\\wsl$\Ubuntu\` → `Ubuntu`.
#[cfg(any(test, all(unix, not(target_os = "macos"))))]
fn wsl_distro_from_unc(path: &str) -> Option<String> {
    let name = path
        .trim()
        .trim_start_matches('\\')
        .split('\\')
        .nth(1)?
        .trim();
    (!name.is_empty()).then(|| name.to_string())
}

/// The Windows host's MachineGuid, read through WSL interop.
#[cfg(all(unix, not(target_os = "macos")))]
fn wsl_host_fingerprint() -> Option<String> {
    wsl_distro_name()?;
    ["reg.exe", "/mnt/c/Windows/System32/reg.exe"]
        .iter()
        .find_map(|program| query_machine_guid(std::process::Command::new(program)))
}

#[cfg(not(all(unix, not(target_os = "macos"))))]
fn wsl_host_fingerprint() -> Option<String> {
    None
}

#[cfg(not(any(unix, target_os = "windows")))]
fn platform_machine_fingerprint() -> Option<(&'static str, String)> {
    None
}

fn stable_fingerprint_value(source: &str, raw_value: &str) -> String {
    let input = format!("{source}\0{}", raw_value.trim());
    format!("{source}:{}", sha256_hex(input.as_bytes()))
}

fn chrono_now() -> String {
    use std::time::SystemTime;
    let now = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    // Simple ISO-ish timestamp without chrono dependency
    format!("{now}")
}

pub fn unix_now_secs() -> u64 {
    use std::time::SystemTime;
    SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

pub(crate) fn renewed_session_expires_at() -> String {
    unix_now_secs()
        .saturating_add(SESSION_MAX_AGE_SECS)
        .to_string()
}

fn default_session_expires_at() -> String {
    renewed_session_expires_at()
}

fn parse_config(raw: &str) -> serde_json::Result<CliConfig> {
    serde_json::from_str(raw.trim_start_matches('\u{feff}'))
}

fn parse_session(raw: &str) -> serde_json::Result<CliSession> {
    serde_json::from_str(raw.trim_start_matches('\u{feff}'))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::AuthUser;
    use xmatrix_test_support::{EnvGuard, TempDir};

    fn temp_config_env(name: &str) -> (TempDir, EnvGuard) {
        let dir = TempDir::new(name);
        let env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", &dir);
        (dir, env)
    }

    async fn save_test_session(hub_url: &str, token: &str, user_id: &str) {
        let user = AuthUser {
            id: user_id.into(),
            email: format!("{user_id}@example.com"),
            name: Some(user_id.into()),
        };
        save_session(
            token.into(),
            None,
            user,
            hub_url.into(),
            "wss://xmatrix.test/ws".into(),
            None,
        )
        .await
        .unwrap();
    }

    #[test]
    fn config_parsing_machine_ids_paths_and_preferences() {
        let cfg = parse_config(
            "\u{feff}{\"machineId\":\"machine:test\",\"machineFingerprint\":{\"source\":\"test\",\"value\":\"test:1\"}}",
        )
        .unwrap();
        assert_eq!(cfg.machine_id.as_deref(), Some("machine:test"));
        assert_eq!(
            cfg.machine_fingerprint.as_ref().map(|f| f.source.as_str()),
            Some("test")
        );

        for (raw, expected) in [
            (Some(" machine:abc "), Some("machine:abc")),
            (Some("machine:"), None),
            (Some("host:abc"), None),
            (None, None),
        ] {
            assert_eq!(valid_machine_id(raw), expected);
        }

        let before = unix_now_secs().saturating_add(SESSION_MAX_AGE_SECS);
        let expires = renewed_session_expires_at().parse::<u64>().unwrap();
        assert!((before..=unix_now_secs().saturating_add(SESSION_MAX_AGE_SECS)).contains(&expires));

        let dir = TempDir::new("atomic-replace");
        let (dst, tmp) = (dir.join("state.json"), dir.join("state.json.tmp"));
        std::fs::write(&dst, "old").unwrap();
        std::fs::write(&tmp, "new").unwrap();
        replace_file_atomically(&tmp, &dst).unwrap();
        assert_eq!(std::fs::read_to_string(&dst).unwrap(), "new");
        assert!(!tmp.exists());

        let (u1, u2) = (unique_temporary_path(&dst), unique_temporary_path(&dst));
        assert_eq!((u1.parent(), u2.parent()), (dst.parent(), dst.parent()));
        assert!(
            u1 != u2
                && u1
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .starts_with("state.json.tmp-")
        );

        let first = derive_machine_id("owner", "darwin-ioplatformuuid:abc");
        assert!(is_derived_machine_id(&first));
        assert_eq!(
            first,
            derive_machine_id("owner", "darwin-ioplatformuuid:abc")
        );
        assert_ne!(
            first,
            derive_machine_id("other", "darwin-ioplatformuuid:abc")
        );
        assert_ne!(
            first,
            derive_machine_id("owner", "darwin-ioplatformuuid:abd")
        );
        assert!(!is_derived_machine_id(
            "machine:11111111-1111-4111-8111-111111111111"
        ));

        let fp = stable_fingerprint_value("darwin-ioplatformuuid", "ABC-123");
        assert!(fp.starts_with("darwin-ioplatformuuid:") && !fp.contains("ABC-123"));
        assert_eq!(
            fp,
            stable_fingerprint_value("darwin-ioplatformuuid", "ABC-123")
        );

        let reg_out = "\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography\r\n    MachineGuid    REG_SZ    8c4a2f1e-0000-4000-8000-000000000001\r\n";
        assert_eq!(
            parse_machine_guid(reg_out).as_deref(),
            Some("8c4a2f1e-0000-4000-8000-000000000001")
        );
        assert_eq!(
            parse_machine_guid("HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography\r\n"),
            None
        );
        assert_eq!(
            wsl_distro_from_unc("\\\\wsl.localhost\\Ubuntu-22.04\\\n").as_deref(),
            Some("Ubuntu-22.04")
        );
        assert_eq!(
            wsl_distro_from_unc("\\\\wsl$\\Debian\\").as_deref(),
            Some("Debian")
        );
        assert_eq!(wsl_distro_from_unc("/"), None);

        let derived = derive_machine_id("owner", "test:1");
        let cfg = parse_config(&format!(
            r#"{{"machineId":"machine:old","previousMachineIds":[{{"machineId":"machine:older","rotatedAt":"1","reason":"t"}},{{"machineId":"machine:old","rotatedAt":"1","reason":"t"}},{{"machineId":"{derived}","rotatedAt":"1","reason":"t"}}]}}"#
        ))
        .unwrap();
        assert_eq!(
            legacy_machine_ids(&cfg, &derived),
            vec!["machine:old", "machine:older"]
        );

        let opt_out = CliConfig {
            quota_probes: Some(false),
            ..CliConfig::default()
        };
        let env_val =
            |v: &'static str| move |k: &str| (k == QUOTA_PROBES_DISABLE_ENV).then(|| v.into());
        assert!(!quota_probes_disabled_with(&CliConfig::default(), |_| None));
        assert!(quota_probes_disabled_with(
            &CliConfig::default(),
            env_val("1")
        ));
        assert!(quota_probes_disabled_with(&opt_out, |_| None));
        assert!(!quota_probes_disabled_with(&opt_out, env_val("0")));
    }

    #[tokio::test]
    async fn daemon_task_set_tracks_nested_tasks_and_allows_untracked() {
        let tasks = DaemonTaskSet::new();
        let (tx, rx) = tokio::sync::oneshot::channel();
        scope_daemon_tasks(tasks.clone(), async move {
            spawn_daemon_task(async move {
                spawn_daemon_task(std::future::pending::<()>());
                let _ = tx.send(());
                std::future::pending::<()>().await;
            });
        })
        .await;
        rx.await.unwrap();
        assert_eq!(tasks.live(), 2);
        assert_eq!(tasks.abort_all().await, 2);
        assert_eq!(tasks.live(), 0);
        assert_eq!(spawn_daemon_task(async { 7 }).await.unwrap(), 7);
    }

    #[tokio::test]
    async fn sessions_legacy_migration_origin_selection_and_forgetting_legacy_ids() {
        let (_dir, _env) = temp_config_env("sessions-and-legacy");
        let legacy_json = r#"{"machineId":"machine:test","machineFingerprint":{"source":"test","value":"test:1"},"previousMachineIds":[{"machineId":"machine:old","rotatedAt":"1","reason":"test"}],"session":{"token":"legacy-access","refreshToken":"legacy-refresh","user":{"id":"user:test","email":"test@example.com"},"hubUrl":"https://xmatrix.test","relayUrl":"wss://xmatrix.test/ws","updatedAt":"1","expiresAt":"2"}}"#;
        tokio::fs::write(config_path(), legacy_json).await.unwrap();

        let fallback = load_session_for_hub("https://xmatrix.test").await.unwrap();
        assert_eq!(fallback.token, "legacy-access");
        assert_eq!(fallback.refresh_token.as_deref(), Some("legacy-refresh"));

        let saved = save_session(
            "split-access".into(),
            Some("split-refresh".into()),
            AuthUser {
                id: "user:test".into(),
                email: "test@example.com".into(),
                name: None,
            },
            "https://xmatrix.test".into(),
            "wss://xmatrix.test/ws".into(),
            Some("3".into()),
        )
        .await
        .unwrap();
        let cfg = load_config().await;
        let raw_cfg = tokio::fs::read_to_string(config_path()).await.unwrap();
        let raw_sess = tokio::fs::read_to_string(session_path_for_hub("https://xmatrix.test"))
            .await
            .unwrap();
        assert_eq!(saved.token, "split-access");
        assert_eq!(cfg.machine_id.as_deref(), Some("machine:test"));
        assert_eq!(cfg.previous_machine_ids.len(), 1);
        assert!(
            cfg.session.is_none()
                && !raw_cfg.contains("split-access")
                && !raw_cfg.contains("legacy-access")
        );
        assert!(raw_sess.contains("split-access"));
        assert_eq!(
            load_session_for_hub("https://xmatrix.test")
                .await
                .unwrap()
                .token,
            "split-access"
        );

        forget_legacy_machine_ids(&["machine:test".into()])
            .await
            .unwrap();
        let cfg = load_config().await;
        assert!(cfg.machine_id.is_none() && cfg.machine_fingerprint.is_none());
        assert_eq!(
            pending_legacy_machine_ids("machine:x").await,
            vec!["machine:old"]
        );

        save_test_session("https://xmatrix-hub.xmatrix.sh", "prod-token", "u1").await;
        save_test_session("https://hub.example", "custom-token", "u1").await;
        for (url, expected) in [
            ("https://xmatrix-hub.xmatrix.sh", Some("prod-token")),
            ("https://hub.example", Some("custom-token")),
            ("https://hub.example/api/ignored", Some("custom-token")),
            ("https://hub.example:8443", None),
            ("https://other.example", None),
        ] {
            let tok = load_session_for_hub(url).await.map(|s| s.token);
            assert_eq!(tok.as_deref(), expected, "{url}");
        }
    }

    #[tokio::test]
    async fn run_machine_identity_uses_run_or_registration_owner_and_fails_closed() {
        let (_dir, env) = temp_config_env("run-owner-machine-id");
        let hub = "https://xmatrix.test";
        save_test_session(hub, "saved-token", "user-saved-on-disk").await;

        let run_owner = machine_identity_for_owner("user-run-owner")
            .await
            .unwrap()
            .machine_id;
        let reg_owner = machine_identity_for_owner("user-reg-owner")
            .await
            .unwrap()
            .machine_id;
        let saved_owner = machine_identity_for_owner("user-saved-on-disk")
            .await
            .unwrap()
            .machine_id;
        assert_ne!(run_owner, saved_owner);

        let env = env
            .set("XMATRIX_RUN_ID", "chan:1#1")
            .set("XMATRIX_OWNER_USER_ID", "user-run-owner");
        assert_eq!(get_or_create_machine_id(hub).await.unwrap(), run_owner);

        let env = env
            .set("XMATRIX_RUN_ID", "chan:2#1")
            .remove("XMATRIX_OWNER_USER_ID")
            .set(
                "XMATRIX_AGENT_REGISTRATION",
                r#"{"ownerUserId":"user-reg-owner","spaceId":"space-1"}"#,
            );
        assert_eq!(get_or_create_machine_id(hub).await.unwrap(), reg_owner);

        let _env = env
            .set("XMATRIX_RUN_ID", "chan:3#1")
            .remove("XMATRIX_AGENT_REGISTRATION");
        let err = get_or_create_machine_id(hub).await.unwrap_err();
        assert!(err.to_string().contains("XMATRIX_OWNER_USER_ID"), "{err}");
    }
}
