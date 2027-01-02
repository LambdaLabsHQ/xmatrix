use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use xmatrix_cli_agent::management::LatestRegistry;
use xmatrix_cli_agent::{AgentPreset, agent_presets};
use xmatrix_cli_core::machine_daemon_connection::MachineDaemonConnectionClient;

use crate::JsonExt;
use crate::runtime_daemon_harness_policy::{HarnessPolicy, effective_auto_update};

#[cfg(windows)]
const PROBE_TIMEOUT: Duration = Duration::from_secs(15);
#[cfg(not(windows))]
const PROBE_TIMEOUT: Duration = Duration::from_secs(5);
#[cfg(windows)]
const OPENCODE_MODELS_TIMEOUT: Duration = Duration::from_secs(15);
#[cfg(not(windows))]
const OPENCODE_MODELS_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_OUTPUT: u64 = 16 * 1024;
const LATEST_TIMEOUT: Duration = Duration::from_secs(5);
/// npm `latest` documents carry the readme and PyPI JSON lists every release.
const LATEST_MAX_BODY: usize = 1024 * 1024;

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct InventoryItem {
    pub(crate) id: String,
    pub(crate) installed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) model_ids: Option<Vec<String>>,
    pub(crate) probe_status: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) latest_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) auto_update: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) login: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) login_account: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) quota_access: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) quota_sign_in: Option<&'static str>,
}

/// A harness process the daemon starts itself: closed stdin, piped output, the
/// owner's home as cwd (never a managed repository's hooks/config), no console
/// window on Windows, and its own process tree so a deadline can end it.
pub(crate) fn harness_command(program: &Path, args: &[impl AsRef<OsStr>]) -> Command {
    let mut command = Command::new(program);
    command
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    if let Some(home) = xmatrix_cli_agent::user_home_dir() {
        command.current_dir(home);
    }
    if let Some(paths) = xmatrix_cli_agent::agent_spawn_path(None) {
        command.env("PATH", paths);
    }
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    #[cfg(unix)]
    unsafe {
        // Start in a new session (which also creates a dedicated process group
        // with pgid == pid for process-tree cleanup) and detach any controlling
        // terminal so headless installers (e.g. `devin setup`) cannot stop on
        // SIGTTIN/SIGTTOU when invoked from an interactive terminal.
        command.pre_exec(|| {
            if libc::setsid() == -1 {
                return Err(std::io::Error::last_os_error());
            }
            Ok(())
        });
    }
    #[cfg(not(unix))]
    crate::process_tree::configure_tokio_process_tree(&mut command);
    command
}

/// The launcher a daemon-started Run of this preset would execute: searched
/// on the PATH that Run gets (`agent_spawn_path`), so inventory reports
/// installed exactly when a launch finds the file.
pub(crate) fn resolve_launcher(preset: &AgentPreset) -> Option<PathBuf> {
    resolve_launcher_on(preset, None)
}

/// `resolve_launcher` for a Run whose profile sets its own PATH.
pub(crate) fn resolve_launcher_on(
    preset: &AgentPreset,
    profile_path: Option<&str>,
) -> Option<PathBuf> {
    let home = xmatrix_cli_agent::user_home_dir()?;
    let paths = xmatrix_cli_agent::agent_spawn_path(profile_path)?;
    resolve_launcher_in(preset, &paths, &home)
}

/// Cursor's generic `agent` name is also used by other vendors. Prefer its
/// unambiguous launcher and accept a generic alias only beside that launcher.
pub(crate) fn resolve_launcher_in(
    preset: &AgentPreset,
    paths: &OsStr,
    cwd: &Path,
) -> Option<PathBuf> {
    let cursor = preset.id == "cursor";
    let mut names = preset.launcher_names.iter().collect::<Vec<_>>();
    if cursor {
        names.sort_by_key(|name| xmatrix_cli_agent::launcher_stem(name) != "cursor-agent");
    }
    for name in names {
        if let Ok(mut candidates) = which::which_in_all(name, Some(paths), cwd)
            && let Some(path) =
                candidates.find(|path| !cursor || cursor_launcher_candidate(path, cwd))
        {
            return Some(path);
        }
    }
    None
}

fn cursor_launcher_candidate(path: &Path, cwd: &Path) -> bool {
    let stem = xmatrix_cli_agent::launcher_stem(&path.to_string_lossy());
    if stem == "cursor-agent" {
        return true;
    }
    if stem != "agent" {
        return false;
    }
    let Some(parent) = path.parent() else {
        return false;
    };
    let Ok(search) = std::env::join_paths([parent]) else {
        return false;
    };
    which::which_in("cursor-agent", Some(search), cwd).is_ok()
}

/// Why a recipe's command could not be resolved to an executable.
#[derive(Debug, Clone, Eq, PartialEq)]
pub(crate) enum ResolveProgramError {
    /// Cursor's generic `agent` binary was found on PATH without a sibling `cursor-agent`.
    AmbiguousLauncher { command: String },
    /// The agent's own CLI executable was not found on PATH.
    LauncherNotFound { command: String },
    /// A recipe prerequisite tool (such as `npm`, `uv`, or `cargo`) was not found on PATH.
    ToolNotFound { command: String },
}

impl std::fmt::Display for ResolveProgramError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::ToolNotFound { command } => {
                if xmatrix_cli_agent::launcher_stem(command).eq_ignore_ascii_case("npm") {
                    write!(
                        f,
                        "Required tool `{command}` was not found on this machine's PATH. Install Node.js (which includes npm) or add its bin directory to PATH, then retry."
                    )
                } else {
                    write!(
                        f,
                        "Required tool `{command}` was not found on this machine's PATH. Install it or add it to PATH, then retry."
                    )
                }
            }
            Self::AmbiguousLauncher { command } => write!(
                f,
                "Found `{command}` on PATH, but could not verify it belongs to Cursor because `cursor-agent` is missing beside it."
            ),
            Self::LauncherNotFound { command } => {
                write!(
                    f,
                    "Command `{command}` was not found on this machine's PATH."
                )
            }
        }
    }
}

/// A recipe that runs the harness's own launcher (`agy update`, Cursor's
/// generic `agent`) uses the launcher inventory found, rather than resolving
/// that name against PATH a second time: a native install outside PATH still
/// updates. Any other program (`npm`, `bash`) is looked up on PATH.
pub(crate) fn resolve_recipe_program_checked(
    preset_id: &str,
    command: &str,
) -> std::result::Result<PathBuf, ResolveProgramError> {
    let own_launcher = agent_presets().iter().find(|preset| {
        preset.id == preset_id
            && (xmatrix_cli_agent::launcher_stem(&preset.runtime)
                == xmatrix_cli_agent::launcher_stem(command)
                || preset.launcher_names.iter().any(|name| {
                    xmatrix_cli_agent::launcher_stem(name)
                        == xmatrix_cli_agent::launcher_stem(command)
                }))
    });
    match own_launcher {
        Some(preset) => resolve_launcher(preset).ok_or_else(|| {
            if preset.id == "cursor"
                && xmatrix_cli_agent::launcher_stem(command) == "agent"
                && resolve_non_launcher_program(command).is_some()
            {
                ResolveProgramError::AmbiguousLauncher {
                    command: command.to_string(),
                }
            } else {
                ResolveProgramError::LauncherNotFound {
                    command: command.to_string(),
                }
            }
        }),
        None => {
            resolve_non_launcher_program(command).ok_or_else(|| ResolveProgramError::ToolNotFound {
                command: command.to_string(),
            })
        }
    }
}

pub(crate) fn resolve_recipe_program(preset_id: &str, command: &str) -> Option<PathBuf> {
    resolve_recipe_program_checked(preset_id, command).ok()
}

pub(crate) fn resolve_non_launcher_program(command: &str) -> Option<PathBuf> {
    let paths = xmatrix_cli_agent::agent_spawn_path(None);
    if let (Some(home), Some(paths)) = (dirs::home_dir(), paths.as_deref())
        && let Ok(found) = which::which_in(command, Some(paths), home)
    {
        return Some(found);
    }
    which::which(command).ok()
}

fn resolve_version_launcher(
    preset: &AgentPreset,
    launcher: &Path,
    command: &str,
) -> Option<PathBuf> {
    if command == preset.runtime || preset.launcher_names.iter().any(|alias| alias == command) {
        Some(launcher.to_path_buf())
    } else {
        resolve_non_launcher_program(command)
    }
}

fn parse_version(output: &[u8], pattern: &str) -> Option<String> {
    let text = std::str::from_utf8(output).ok()?;
    let captures = regex::Regex::new(pattern).ok()?.captures(text)?;
    let version = captures.get(1)?.as_str();
    (!version.is_empty() && version.len() <= 128 && !version.chars().any(char::is_control))
        .then(|| version.to_string())
}

/// Bounded pipes and process lifetime; never persist stdout, stderr, or exception text.
async fn probe_output_with(
    path: &Path,
    args: &[String],
    env: &[(&str, &str)],
    timeout: Duration,
) -> Result<(Vec<u8>, Vec<u8>), &'static str> {
    let mut command = harness_command(path, args);
    command.envs(env.iter().copied());
    let mut child = command.spawn().map_err(|_| "failed")?;
    let _tree =
        crate::process_tree::ProcessTreeGuard::bind_tokio_child(&child).map_err(|_| "failed")?;
    let stdout = child.stdout.take().ok_or("failed")?;
    let stderr = child.stderr.take().ok_or("failed")?;
    let read = async {
        let mut out = Vec::new();
        let mut err = Vec::new();
        let mut stdout = stdout.take(MAX_OUTPUT + 1);
        let mut stderr = stderr.take(MAX_OUTPUT + 1);
        let (out_result, err_result, status) = tokio::join!(
            stdout.read_to_end(&mut out),
            stderr.read_to_end(&mut err),
            child.wait(),
        );
        out_result.map_err(|_| "failed")?;
        err_result.map_err(|_| "failed")?;
        if out.len() as u64 > MAX_OUTPUT || err.len() as u64 > MAX_OUTPUT {
            return Err("unrecognized");
        }
        if !status.map_err(|_| "failed")?.success() {
            return Err("failed");
        }
        Ok((out, err))
    };
    tokio::time::timeout(timeout, read)
        .await
        .map_err(|_| "timeout")?
}

async fn probe_output(path: &Path, args: &[String]) -> Result<(Vec<u8>, Vec<u8>), &'static str> {
    probe_output_with(path, args, &[], PROBE_TIMEOUT).await
}

/// OpenCode 2.x routes CLI subcommands through a shared background service
/// unless `--standalone` is passed; an unresponsive service hangs `models`.
fn opencode_models_args(version: Option<&str>) -> Vec<String> {
    let standalone = version
        .and_then(xmatrix_harness::quota::parse_cli_semver)
        .is_none_or(|(major, _, _)| major >= 2);
    if standalone {
        vec!["models".into(), "--standalone".into()]
    } else {
        vec!["models".into()]
    }
}

async fn version_output(path: &Path, args: &[String]) -> Result<Vec<u8>, &'static str> {
    let (mut out, err) = probe_output(path, args).await?;
    out.push(b'\n');
    out.extend(err);
    Ok(out)
}

/// OpenCode prints one provider/model per line. Never publish a partial list
/// or mistake a warning on stderr for a selector.
fn opencode_model_ids(stdout: &[u8]) -> Option<Vec<String>> {
    static SELECTOR: std::sync::LazyLock<regex::Regex> = std::sync::LazyLock::new(|| {
        regex::Regex::new(r"^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_./:+-]+$")
            .expect("valid opencode model selector regex")
    });
    let ids: Vec<_> = std::str::from_utf8(stdout)
        .ok()?
        .lines()
        .filter(|line| !line.is_empty())
        .map(|line| (line.len() <= 160 && SELECTOR.is_match(line)).then(|| line.to_owned()))
        .collect::<Option<_>>()?;
    (serde_json::to_vec(&ids).ok()?.len() <= MAX_OUTPUT as usize).then_some(ids)
}

pub(crate) async fn probe(preset: &AgentPreset, policy: &HarnessPolicy) -> InventoryItem {
    let mut item = probe_launcher(preset).await;
    item.latest_version = cached_latest_version(&preset.id);
    item.auto_update = Some(if item.installed {
        effective_auto_update(preset, policy)
    } else {
        "unknown"
    });
    if item.installed {
        if preset.id == "opencode"
            && let Some(path) = item.path.as_deref()
            && let Ok((stdout, _)) = probe_output_with(
                Path::new(path),
                &opencode_models_args(item.version.as_deref()),
                &[
                    ("OPENCODE_FILEWATCHER_DISABLE", "1"),
                    ("OPENCODE_DISABLE_FILEWATCHER", "1"),
                ],
                OPENCODE_MODELS_TIMEOUT,
            )
            .await
        {
            item.model_ids = opencode_model_ids(&stdout);
        }
        let (login, login_account) =
            crate::runtime_daemon_harness_login::inventory_login(preset).await;
        item.login = login;
        item.login_account = login_account;
    }
    item
}

pub(crate) async fn probe_launcher(preset: &AgentPreset) -> InventoryItem {
    use xmatrix_cli_core::quota_access;
    let path = resolve_launcher(preset);
    let mut item = InventoryItem {
        id: preset.id.clone(),
        installed: path.is_some(),
        path: path.as_ref().and_then(|p| {
            let text = p.to_string_lossy();
            (text.len() <= 1024 && !text.chars().any(char::is_control)).then(|| text.into_owned())
        }),
        probe_status: if path.is_some() {
            "unsupported"
        } else {
            "missing"
        },
        ..Default::default()
    };
    if let Some(recipe) = preset.management.as_ref().and_then(|m| m.version.as_ref())
        && let Some(launcher) = path.as_deref()
    {
        if let Some(version_path) = resolve_version_launcher(preset, launcher, &recipe.command) {
            match version_output(&version_path, &recipe.args).await {
                Ok(output) => {
                    item.version = parse_version(&output, &recipe.regex);
                    item.probe_status = if item.version.is_some() {
                        "ok"
                    } else {
                        "unrecognized"
                    };
                }
                Err(status) => item.probe_status = status,
            }
        } else {
            item.probe_status = "failed";
        }
    } else if preset
        .management
        .as_ref()
        .and_then(|m| m.version.as_ref())
        .is_none()
    {
        item.probe_status = "unsupported";
    }
    if quota_access::quota_access_applies(&preset.id, item.version.as_deref()) {
        let state = quota_access::quota_access(&preset.id);
        item.quota_access = Some(state.as_str());
        item.quota_sign_in = (state == quota_access::QuotaAccess::Granted
            && quota_access::sign_in_expired(&preset.id))
        .then_some("expired");
    }
    item
}

pub(crate) async fn inventory() -> serde_json::Value {
    let captured_at = time::OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();
    let policy = HarnessPolicy::load();
    let mut items = Vec::new();
    // Serial probes cap process concurrency at one and total duration at 18 * 5s.
    for preset in agent_presets() {
        items.push(probe(preset, &policy).await);
    }
    let mut result = serde_json::json!({ "schemaVersion": 1,
        "capturedAt": captured_at,
        "items": items,
    });
    // Keep the whole inventory usable even on machines with long launcher paths.
    if result.to_string().len() > 24 * 1024
        && let Some(entries) = result["items"].as_array_mut()
    {
        for entry in entries
            .iter_mut()
            .filter_map(serde_json::Value::as_object_mut)
        {
            entry.remove("modelIds");
        }
    }
    result
}

/// Last registry answer per preset, read when Hub reports a release or the
/// owner refreshes; never on a timer.
static LATEST_VERSIONS: Mutex<BTreeMap<String, String>> = Mutex::new(BTreeMap::new());

fn cached_latest_version(preset_id: &str) -> Option<String> {
    LATEST_VERSIONS.lock().ok()?.get(preset_id).cloned()
}

/// Bounded like the version capture: visible ASCII package-version characters.
pub(crate) fn valid_latest_version(value: &str) -> bool {
    (1..=128).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'+' | b'-'))
}

fn valid_package_segment(segment: &str) -> bool {
    let mut bytes = segment.bytes();
    let Some(first) = bytes.next() else {
        return false;
    };
    (first.is_ascii_lowercase() || first.is_ascii_digit())
        && bytes.all(|byte| {
            byte.is_ascii_lowercase() || byte.is_ascii_digit() || matches!(byte, b'.' | b'_' | b'-')
        })
}

fn valid_package_name(name: &str) -> bool {
    if !(1..=214).contains(&name.len()) {
        return false;
    }
    if let Some(rest) = name.strip_prefix('@') {
        let Some((scope, pkg)) = rest.split_once('/') else {
            return false;
        };
        valid_package_segment(scope) && valid_package_segment(pkg)
    } else {
        valid_package_segment(name)
    }
}

pub(crate) fn latest_version_url(kind: LatestRegistry, package: &str) -> Option<String> {
    if !valid_package_name(package) {
        return None;
    }
    Some(match kind {
        LatestRegistry::Npm => format!(
            "https://registry.npmjs.org/{}/latest",
            package.replace('/', "%2f")
        ),
        LatestRegistry::Pypi => format!("https://pypi.org/pypi/{package}/json"),
    })
}

pub(crate) fn latest_version_from_body(kind: LatestRegistry, body: &[u8]) -> Option<String> {
    let value: serde_json::Value = serde_json::from_slice(body).ok()?;
    let version = match kind {
        LatestRegistry::Npm => value.str_field("version")?,
        LatestRegistry::Pypi => value.str_at("/info/version")?,
    };
    valid_latest_version(version).then(|| version.to_string())
}

pub(crate) enum LatestRead {
    Ready(String),
    PendingPlatformPackage,
    Unavailable,
}

const MAX_OPTIONAL_DEP_CHECKS: usize = 16;

pub(crate) fn parse_npm_optional_dep<'a>(
    name: &'a str,
    spec: &'a str,
) -> Option<(&'a str, &'a str)> {
    let (pkg, ver) = if let Some(rest) = spec.strip_prefix("npm:") {
        let (pkg, ver) = rest.rsplit_once('@')?;
        if pkg.is_empty() {
            return None;
        }
        (pkg, ver)
    } else {
        (name, spec)
    };
    (valid_package_name(pkg) && valid_latest_version(ver)).then_some((pkg, ver))
}

fn matches_platform_optional_dep(name: &str, version: &str, os: &str, arch: &str) -> bool {
    let os_tokens: &[&str] = match os {
        "linux" => &["linux", "linuxmusl"],
        "macos" => &["darwin"],
        "windows" => &["win32", "windows"],
        _ => return false,
    };
    let arch_tokens: &[&str] = match arch {
        "x86_64" => &["x64"],
        "aarch64" => &["arm64"],
        _ => return false,
    };
    let combined = format!("{name} {version}").to_ascii_lowercase();
    let mut has_os = false;
    let mut has_arch = false;
    for token in combined.split(|c: char| !c.is_ascii_alphanumeric()) {
        if os_tokens.contains(&token) {
            has_os = true;
        }
        if arch_tokens.contains(&token) {
            has_arch = true;
        }
    }
    has_os && has_arch
}

/// Co-versioned npm `optionalDependencies` that match this host's OS and arch.
/// Publishers like Codex upload the wrapper before platform tarballs finish,
/// and `npm install` silently exits 0 when an optional dependency 404s.
pub(crate) fn npm_platform_optional_dep_urls(body: &[u8], os: &str, arch: &str) -> Vec<String> {
    let Ok(value) = serde_json::from_slice::<serde_json::Value>(body) else {
        return Vec::new();
    };
    let Some(version) = value
        .str_field("version")
        .filter(|v| valid_latest_version(v))
    else {
        return Vec::new();
    };
    let Some(optional) = value.obj_field("optionalDependencies") else {
        return Vec::new();
    };
    let prefix = format!("{version}-");
    let mut urls = Vec::new();
    for (name, spec) in optional {
        let Some(spec) = spec.as_str() else {
            continue;
        };
        let Some((pkg, dep_ver)) = parse_npm_optional_dep(name, spec) else {
            continue;
        };
        if dep_ver != version && !dep_ver.starts_with(&prefix) {
            continue;
        }
        if !matches_platform_optional_dep(name, dep_ver, os, arch) {
            continue;
        }
        let url = format!(
            "https://registry.npmjs.org/{}/{}",
            pkg.replace('/', "%2f"),
            dep_ver
        );
        if !urls.contains(&url) {
            urls.push(url);
            if urls.len() >= MAX_OPTIONAL_DEP_CHECKS {
                break;
            }
        }
    }
    urls
}

async fn npm_optional_deps_ready(urls: &[String]) -> bool {
    if urls.is_empty() {
        return true;
    }
    let Ok(client) = xmatrix_cli_core::http::client() else {
        return false;
    };
    let checks = urls.iter().map(|url| {
        let client = client.clone();
        async move {
            let head = async {
                let response = client.head(url).send().await.ok()?;
                Some(response.status().is_success())
            };
            tokio::time::timeout(LATEST_TIMEOUT, head)
                .await
                .ok()
                .flatten()
                .unwrap_or(false)
        }
    });
    futures_util::future::join_all(checks)
        .await
        .into_iter()
        .all(|ok| ok)
}

async fn fetch_latest_release(kind: LatestRegistry, package: &str) -> LatestRead {
    let Some(url) = latest_version_url(kind, package) else {
        return LatestRead::Unavailable;
    };
    let fetch = async {
        let mut response = xmatrix_cli_core::http::client()
            .ok()?
            .get(&url)
            .header("accept", "application/json")
            .send()
            .await
            .ok()?;
        if !response.status().is_success() {
            return None;
        }
        let mut body = Vec::new();
        while let Some(chunk) = response.chunk().await.ok()? {
            if body.len() + chunk.len() > LATEST_MAX_BODY {
                return None;
            }
            body.extend_from_slice(&chunk);
        }
        let version = latest_version_from_body(kind, &body)?;
        let optional_urls = if kind == LatestRegistry::Npm {
            npm_platform_optional_dep_urls(&body, std::env::consts::OS, std::env::consts::ARCH)
        } else {
            Vec::new()
        };
        Some((version, optional_urls))
    };
    let Some((version, optional_urls)) = tokio::time::timeout(LATEST_TIMEOUT, fetch)
        .await
        .ok()
        .flatten()
    else {
        return LatestRead::Unavailable;
    };
    if !npm_optional_deps_ready(&optional_urls).await {
        return LatestRead::PendingPlatformPackage;
    }
    LatestRead::Ready(version)
}

/// The newest published version of one preset, verifying its npm platform
/// optionalDependencies are published for this host before declaring it ready.
pub(crate) async fn read_latest_release(preset: &AgentPreset) -> LatestRead {
    let Some(latest) = preset.management.as_ref().and_then(|m| m.latest.as_ref()) else {
        return LatestRead::Unavailable;
    };
    let outcome = fetch_latest_release(latest.kind, &latest.package).await;
    if let LatestRead::Ready(ref version) = outcome
        && let Ok(mut cache) = LATEST_VERSIONS.lock()
    {
        cache.insert(preset.id.clone(), version.clone());
    }
    outcome
}

/// The newest published version of one preset, read from its registry now.
/// A failed or pending read keeps the last answer.
pub(crate) async fn read_latest_version(preset: &AgentPreset) -> Option<String> {
    match read_latest_release(preset).await {
        LatestRead::Ready(version) => Some(version),
        LatestRead::PendingPlatformPackage | LatestRead::Unavailable => None,
    }
}

/// Probe every preset and publish it to Hub.
pub(crate) async fn report_inventory(relay: &MachineDaemonConnectionClient) {
    if let Err(error) = relay.report_harness_inventory(inventory().await) {
        eprintln!("Harness inventory report deferred: {error}");
    }
}

pub(crate) struct InventoryReportTask(tokio::task::JoinHandle<()>);

impl Drop for InventoryReportTask {
    fn drop(&mut self) {
        self.0.abort();
    }
}

/// A harness installed, linked or removed outside xMatrix changes nothing
/// xMatrix observes, so the daemon also re-probes on this cadence.
const INVENTORY_REPROBE: std::time::Duration = std::time::Duration::from_secs(6 * 3600);

/// The daemon's start is when Hub first needs this machine's harnesses; later
/// reports follow the events that change them (releases, updates, actions),
/// plus a periodic re-probe for changes made outside xMatrix.
/// Hub tells a daemon whose inventory lacks a preset's latest version.
///
/// Background inventory reports stay lightweight (binary resolution, `--version`,
/// and vendor non-interactive status commands only) and never eagerly spawn
/// status-less ACP servers; those are probed on demand via `HarnessAction::Check`
/// or real launches.
pub(crate) fn spawn_inventory_report(
    relay: Arc<MachineDaemonConnectionClient>,
) -> InventoryReportTask {
    InventoryReportTask(tokio::spawn(async move {
        let mut every = tokio::time::interval(INVENTORY_REPROBE);
        every.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            every.tick().await;
            report_inventory(&relay).await;
        }
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_test_support::TempDir;

    #[test]
    fn launcher_identity_errors_versions_optional_deps_and_opencode_selectors() {
        // 1. Legacy cursor alias vs adapter version probes & recipe bindings.
        let cursor = agent_presets().iter().find(|p| p.id == "cursor").unwrap();
        let legacy = Path::new("/legacy/cursor-agent");
        assert_eq!(
            resolve_version_launcher(cursor, legacy, "agent"),
            Some(legacy.to_path_buf())
        );
        for (id, cmd) in [("pi", "pi"), ("vibe", "vibe")] {
            let p = agent_presets().iter().find(|p| p.id == id).unwrap();
            assert_eq!(
                resolve_version_launcher(p, Path::new("/adapter"), cmd),
                which::which(cmd).ok()
            );
        }
        assert_eq!(
            resolve_recipe_program("cursor", "agent"),
            resolve_launcher(cursor)
        );
        assert_eq!(
            resolve_recipe_program("cursor", "cursor-agent"),
            resolve_launcher(cursor)
        );
        assert_eq!(
            resolve_recipe_program("codex", "npm"),
            resolve_non_launcher_program("npm")
        );
        let agy = agent_presets()
            .iter()
            .find(|p| p.id == "antigravity")
            .unwrap();
        assert_eq!(
            resolve_recipe_program("antigravity", "agy"),
            resolve_launcher(agy)
        );
        let cursor_pat = &cursor
            .management
            .as_ref()
            .unwrap()
            .version
            .as_ref()
            .unwrap()
            .regex;
        assert_eq!(
            parse_version(b"2026.09.28-64d2043", cursor_pat).as_deref(),
            Some("2026.09.28-64d2043")
        );

        // 2. Cursor never uses an unrelated `agent` binary and prefers `cursor-agent`.
        let root = TempDir::new("cursor-identity");
        let (grok, cdir) = (root.join(".grok/bin"), root.join("cursor"));
        std::fs::create_dir_all(&grok).unwrap();
        std::fs::create_dir_all(&cdir).unwrap();
        let suffix = if cfg!(windows) { ".cmd" } else { "" };
        let mk = |dir: &Path, name: &str| {
            let p = dir.join(format!("{name}{suffix}"));
            std::fs::write(&p, b"fixture").unwrap();
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755)).unwrap();
            }
            p
        };
        let other = mk(&grok, "agent");
        let paths = std::env::join_paths([&grok, &cdir]).unwrap();
        assert!(
            resolve_launcher_in(cursor, &paths, &root).is_none()
                && !cursor_launcher_candidate(&other, &root)
        );
        let expected = mk(&cdir, "cursor-agent");
        let alias = mk(&cdir, "agent");
        assert_eq!(resolve_launcher_in(cursor, &paths, &root), Some(expected));
        assert!(cursor_launcher_candidate(&alias, &root));
        let mut generic = cursor.clone();
        generic.launcher_names = vec![format!("agent{suffix}")];
        assert_eq!(resolve_launcher_in(&generic, &paths, &root), Some(alias));

        // 3. Error messages are actionable and free of harness jargon.
        let npm_e = ResolveProgramError::ToolNotFound {
            command: "npm".into(),
        }
        .to_string();
        assert!(
            npm_e.contains("Install Node.js")
                && !npm_e.to_ascii_lowercase().contains("harness")
                && !npm_e.contains("ambiguous")
        );
        let uv_e = ResolveProgramError::ToolNotFound {
            command: "uv".into(),
        }
        .to_string();
        assert!(
            uv_e.contains("Required tool `uv`") && !uv_e.to_ascii_lowercase().contains("harness")
        );
        assert!(
            ResolveProgramError::AmbiguousLauncher {
                command: "agent".into()
            }
            .to_string()
            .contains("cursor-agent")
        );
        assert!(
            ResolveProgramError::LauncherNotFound {
                command: "codex".into()
            }
            .to_string()
            .contains("Command `codex` was not found")
        );

        // 4. Version parsing, latest validation/URLs, npm optional deps, and opencode model selectors.
        let pat = "([0-9]+(?:\\.[0-9]+){1,3}(?:[-+][0-9A-Za-z.-]+)?)";
        for s in [
            "codex-cli 0.128.0",
            "2.1.100 (Claude Code)",
            "v1.2.3-beta.1",
        ] {
            assert!(parse_version(s.as_bytes(), pat).is_some());
        }
        assert!(
            parse_version(b"secret", pat).is_none()
                && parse_version(b"1.2.3", "(").is_none()
                && parse_version(&[0xff], pat).is_none()
                && parse_version(&[b'1'; 200], "([0-9]+)").is_none()
        );

        for v in ["1.2.3", "0.128.0-alpha.1", "2.0.0+build.7", "v1"] {
            assert!(valid_latest_version(v));
        }
        let long = "9".repeat(129);
        for bad in ["", "1.2.3 ", "1.2\n3", "1/2", "<script>", long.as_str()] {
            assert!(!valid_latest_version(bad));
        }
        assert_eq!(
            latest_version_from_body(LatestRegistry::Npm, br#"{"name":"x","version":"1.4.0"}"#)
                .as_deref(),
            Some("1.4.0")
        );
        assert_eq!(
            latest_version_from_body(LatestRegistry::Pypi, br#"{"info":{"version":"2.1.0"}}"#)
                .as_deref(),
            Some("2.1.0")
        );
        assert!(
            latest_version_from_body(LatestRegistry::Npm, br#"{"version":"1.0 rm -rf"}"#).is_none()
        );
        assert!(latest_version_from_body(LatestRegistry::Pypi, br#"{"version":"1.0"}"#).is_none());
        assert!(latest_version_from_body(LatestRegistry::Npm, b"not json").is_none());
        assert_eq!(
            latest_version_url(LatestRegistry::Npm, "@openai/codex").as_deref(),
            Some("https://registry.npmjs.org/@openai%2fcodex/latest")
        );
        assert_eq!(
            latest_version_url(LatestRegistry::Pypi, "mistral-vibe").as_deref(),
            Some("https://pypi.org/pypi/mistral-vibe/json")
        );
        assert!(latest_version_url(LatestRegistry::Npm, "../x?y").is_none());
        for p in agent_presets() {
            if let Some(l) = p.management.as_ref().and_then(|m| m.latest.as_ref()) {
                assert!(latest_version_url(l.kind, &l.package).is_some());
            }
        }

        let codex_pkg = br#"{"name":"@openai/codex","version":"0.173.0","optionalDependencies":{"@openai/codex-linux-x64":"npm:@openai/codex@0.173.0-linux-x64","@openai/codex-darwin-arm64":"npm:@openai/codex@0.173.0-darwin-arm64","@openai/codex-win32-x64":"npm:@openai/codex@0.173.0-win32-x64","@esbuild/linux-x64":"0.28.2","../evil-linux-x64":"0.173.0"}}"#;
        for (os, arch, exp) in [
            (
                "linux",
                "x86_64",
                "https://registry.npmjs.org/@openai%2fcodex/0.173.0-linux-x64",
            ),
            (
                "macos",
                "aarch64",
                "https://registry.npmjs.org/@openai%2fcodex/0.173.0-darwin-arm64",
            ),
            (
                "windows",
                "x86_64",
                "https://registry.npmjs.org/@openai%2fcodex/0.173.0-win32-x64",
            ),
        ] {
            assert_eq!(npm_platform_optional_dep_urls(codex_pkg, os, arch), [exp]);
        }
        assert_eq!(
            npm_platform_optional_dep_urls(br#"{"name":"cline","version":"3.0.76","optionalDependencies":{"@cline/cli-windows-x64":"3.0.76","@cline/cli-linux-x64":"3.0.76"}}"#, "windows", "x86_64"),
            ["https://registry.npmjs.org/@cline%2fcli-windows-x64/3.0.76"]
        );

        assert_eq!(
            opencode_models_args(Some("2.6.7")),
            ["models", "--standalone"]
        );
        assert_eq!(
            opencode_models_args(Some("2.0.0")),
            ["models", "--standalone"]
        );
        assert_eq!(opencode_models_args(None), ["models", "--standalone"]);
        assert_eq!(opencode_models_args(Some("1.19.6")), ["models"]);
        assert_eq!(
            opencode_model_ids(b"p/one\r\np/sub/two:v2\r\n").unwrap(),
            ["p/one", "p/sub/two:v2"]
        );
        assert_eq!(opencode_model_ids(b""), Some(Vec::new()));
        let too_many = "p/a\n".repeat(4200);
        for bad in ["warning", "p/with spaces", "/path", "p/", too_many.as_str()] {
            assert_eq!(
                opencode_model_ids(format!("p/good\n{bad}").as_bytes()),
                None
            );
        }
    }

    #[tokio::test]
    async fn probe_launcher_version_output_and_spawn_path_propagation() {
        let mut preset = agent_presets()[0].clone();
        preset.launcher_names = vec!["xmatrix-no-such-harness-8f76ad".into()];
        let item = probe_launcher(&preset).await;
        assert!(
            !item.installed
                && item.probe_status == "missing"
                && item.path.is_none()
                && item.version.is_none()
        );

        let path = which::which(if cfg!(windows) { "powershell" } else { "sh" }).unwrap();
        let cases = if cfg!(windows) {
            [
                ("Write-Output 'tool 1.2.3'", "ok"),
                ("exit 7", "failed"),
                ("Write-Output ('x' * 20000)", "unrecognized"),
                ("Start-Sleep -Seconds 30", "timeout"),
            ]
        } else {
            [
                ("printf 'tool 1.2.3'", "ok"),
                ("exit 7", "failed"),
                ("head -c 20000 /dev/zero", "unrecognized"),
                ("sleep 30", "timeout"),
            ]
        };
        for (script, expected) in cases {
            let args: Vec<String> = if cfg!(windows) {
                vec!["-NoProfile".into(), "-Command".into(), script.into()]
            } else {
                vec!["-c".into(), script.into()]
            };
            let r = version_output(&path, &args).await;
            if expected == "ok" {
                assert!(r.is_ok());
            } else {
                assert_eq!(r.unwrap_err(), expected);
            }
        }

        if let Some(expected_path) = xmatrix_cli_agent::agent_spawn_path(None) {
            let args: Vec<String> = if cfg!(windows) {
                vec![
                    "-NoProfile".into(),
                    "-Command".into(),
                    "Write-Output $env:PATH".into(),
                ]
            } else {
                vec!["-c".into(), "printf '%s' \"$PATH\"".into()]
            };
            let out = harness_command(&path, &args).output().await.unwrap();
            assert!(out.status.success());
            let obs = String::from_utf8_lossy(&out.stdout);
            for entry in std::env::split_paths(&expected_path).take(4) {
                assert!(obs.contains(&entry.to_string_lossy().into_owned()));
            }
        }
    }
}
