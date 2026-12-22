//! Per-run execution worktrees: materialization, GC, disk watermarks, and
//! cross-machine handoff bundle capture/restore.

use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use sha2::Digest as _;
use xmatrix_cli_core::config::env_flag_enabled as flag_value_enabled;
use xmatrix_cli_core::fs::push_unique_path;
use xmatrix_cli_core::hex::lowercase_hex;

use crate::git::{
    GIT_LOCAL_TIMEOUT, GIT_WORKTREE_ADD_TIMEOUT, GitRepo, PathCoordinators, canonical_lossy,
    command_output_with_progress, env_u64, gh, git_command, git_no_cwd, non_empty_lines,
    parse_ls_remote_head, parse_worktree_porcelain, path_coordinator, read_json_optional,
    space_scoped_git_capability,
};
use crate::repo_pool;

pub(crate) const RUN_WORKTREES_ENABLED_ENV: &str = "XMATRIX_RUN_WORKTREES";
pub(crate) const RUN_WORKTREES_DIR_ENV: &str = "XMATRIX_RUN_WORKTREES_DIR";
pub const SPAWN_WORKSPACE_MACHINE_ID_ENV: &str = "XMATRIX_WORKSPACE_MACHINE_ID";
pub const SPAWN_WORKSPACE_CWD_ENV: &str = "XMATRIX_WORKSPACE_CWD";
pub const SPAWN_WORKSPACE_NAME_ENV: &str = "XMATRIX_WORKSPACE_NAME";
pub const RUN_WORKTREE_BASE_REF_ENV: &str = "XMATRIX_RUN_WORKTREE_BASE_REF";
pub(crate) const RUN_WORKTREES_GC_APPLY_ENV: &str = "XMATRIX_RUN_WORKTREES_GC";
pub(crate) const RUN_WORKTREES_KEEP_ENV: &str = "XMATRIX_RUN_WORKTREES_KEEP";
pub(crate) const RUN_WORKTREES_NAMED_TTL_SECS_ENV: &str = "XMATRIX_RUN_WORKTREES_NAMED_TTL_SECS";
pub(crate) const WORKTREE_DISK_WARN_BYTES_ENV: &str = "XMATRIX_WORKTREE_DISK_WARN_BYTES";
pub(crate) const WORKTREE_DISK_MIN_BYTES_ENV: &str = "XMATRIX_WORKTREE_DISK_MIN_BYTES";

const DEFAULT_LRU_KEEP: usize = 12;
const DEFAULT_NAMED_TTL: Duration = Duration::from_secs(7 * 24 * 60 * 60);
const PRESSURE_NAMED_TTL: Duration = Duration::from_secs(24 * 60 * 60);
const DEFAULT_DISK_WARN_BYTES: u64 = 20 * 1024 * 1024 * 1024;
const DEFAULT_DISK_MIN_BYTES: u64 = 5 * 1024 * 1024 * 1024;
const LOCK_REASON_PREFIX: &str = "xmatrix-run:";
const BINDINGS_FILE_NAME: &str = ".xmatrix-run-worktree-bindings.json";
const GIT_FETCH_TIMEOUT: Duration = Duration::from_secs(30);
const GIT_FETCH_STALL_TIMEOUT: Duration = Duration::from_secs(30);
const GIT_FETCH_MAX_TIMEOUT: Duration = Duration::from_secs(180);
const GIT_CLONE_TIMEOUT: Duration = Duration::from_secs(180);
const GIT_HANDOFF_TIMEOUT: Duration = Duration::from_secs(120);
const GH_CLONE_TIMEOUT: Duration = Duration::from_secs(180);

#[cfg(test)]
thread_local! {
    static TEST_DISK_MIN_BYTES: std::cell::Cell<Option<u64>> = const { std::cell::Cell::new(None) };
}

pub struct MaterializedRunWorktree {
    pub path: PathBuf,
    pub base_ref: String,
    pub reused: bool,
}

pub struct RunWorktreeSpawnEnv {
    pub base_machine_id: String,
    pub base_canonical_cwd: String,
    pub base_ref: String,
}

pub struct DaemonProvidedWorkspace {
    pub machine_id: String,
    pub canonical_cwd: String,
}

#[derive(Default, Deserialize, Serialize)]
struct RunWorktreeBindings {
    version: u8,
    bindings: BTreeMap<String, RunWorktreeBinding>,
}

#[derive(Deserialize, Serialize)]
struct RunWorktreeBinding {
    path: String,
    base_workspace: String,
}

#[derive(Clone, Copy)]
enum BaseRefFreshness {
    BestEffort,
    RequireRemoteFetch,
}

pub fn run_worktree_spawn_enabled(marker: bool) -> bool {
    let env = xmatrix_cli_core::run_env::var(RUN_WORKTREES_ENABLED_ENV).ok();
    spawn_enabled_from(marker, env.as_deref())
}

fn spawn_enabled_from(marker: bool, env: Option<&str>) -> bool {
    !flag_value_disabled(env) && (flag_value_enabled(env) || marker)
}

pub fn gc_sweep_enabled() -> bool {
    let env = xmatrix_cli_core::run_env::var(RUN_WORKTREES_ENABLED_ENV).ok();
    !flag_value_disabled(env.as_deref()) && run_worktrees_root().is_dir()
}

fn flag_value_disabled(value: Option<&str>) -> bool {
    matches!(
        value.map(str::trim).map(str::to_ascii_lowercase).as_deref(),
        Some("0" | "false" | "no" | "off")
    )
}

pub fn run_worktrees_root() -> PathBuf {
    if let Ok(dir) = xmatrix_cli_core::run_env::var(RUN_WORKTREES_DIR_ENV) {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".xmatrix")
        .join("worktrees")
}

fn load_bindings(root: &Path) -> Result<RunWorktreeBindings, String> {
    let path = root.join(BINDINGS_FILE_NAME);
    Ok(
        read_json_optional(&path, "cannot read durable run-worktree bindings")?.unwrap_or_else(
            || RunWorktreeBindings {
                version: 1,
                ..Default::default()
            },
        ),
    )
}

fn save_bindings(root: &Path, bindings: &RunWorktreeBindings) -> Result<(), String> {
    let val = serde_json::to_value(bindings)
        .map_err(|e| format!("failed to serialize run-worktree bindings: {e}"))?;
    xmatrix_cli_core::config::write_json_atomically(&root.join(BINDINGS_FILE_NAME), &val)
}

fn record_binding(root: &Path, key: &str, base_cwd: &Path, path: &Path) -> Result<(), String> {
    let bkey =
        run_worktree_dir_name(key).ok_or_else(|| format!("unusable worktree key {key:?}"))?;
    let mut bindings = load_bindings(root)?;
    bindings.version = 1;
    bindings.bindings.insert(
        bkey,
        RunWorktreeBinding {
            path: path.display().to_string(),
            base_workspace: base_cwd.display().to_string(),
        },
    );
    save_bindings(root, &bindings)
}

fn resume_reuse_only_at(
    root: &Path,
    key: &str,
    resume: bool,
    legacy_ok: bool,
) -> Result<bool, String> {
    if !resume || !legacy_ok {
        return Ok(resume);
    }
    let bkey =
        run_worktree_dir_name(key).ok_or_else(|| format!("unusable worktree key {key:?}"))?;
    Ok(load_bindings(root)?.bindings.contains_key(&bkey))
}

pub fn resume_reuse_only(
    key: &str,
    resume: bool,
    legacy_bootstrap_allowed: bool,
) -> Result<bool, String> {
    resume_reuse_only_at(&run_worktrees_root(), key, resume, legacy_bootstrap_allowed)
}

fn run_worktree_dir_name(key: &str) -> Option<String> {
    let trimmed = key.trim();
    (!trimmed.is_empty()).then(|| {
        let digest = sha2::Sha256::digest(trimmed.as_bytes());
        format!("run-{}", lowercase_hex(&digest[..6]))
    })
}

pub fn is_linked_git_worktree(path: &Path) -> bool {
    path.join(".git").is_file()
}

pub fn daemon_provided_workspace() -> Option<DaemonProvidedWorkspace> {
    let mid = xmatrix_cli_core::run_env::var(SPAWN_WORKSPACE_MACHINE_ID_ENV).ok()?;
    let cwd = xmatrix_cli_core::run_env::var(SPAWN_WORKSPACE_CWD_ENV).ok()?;
    let (mid, cwd) = (mid.trim(), cwd.trim());
    (!mid.is_empty() && !cwd.is_empty()).then(|| DaemonProvidedWorkspace {
        machine_id: mid.to_string(),
        canonical_cwd: cwd.to_string(),
    })
}

pub async fn materialize_run_worktree(
    base_cwd: &Path,
    key: &str,
    reuse_only: bool,
) -> Result<MaterializedRunWorktree, String> {
    materialize_run_worktree_at(
        &run_worktrees_root(),
        base_cwd,
        key,
        reuse_only,
        BaseRefFreshness::BestEffort,
    )
    .await
}

pub async fn materialize_run_worktree_for_remote_with_candidates(
    selected_base_cwd: &Path,
    candidate_base_cwds: &[PathBuf],
    remote_repo: &str,
    key: &str,
    reuse_only: bool,
) -> Result<MaterializedRunWorktree, String> {
    materialize_run_worktree_for_remote_at(
        &run_worktrees_root(),
        selected_base_cwd,
        candidate_base_cwds,
        remote_repo,
        key,
        reuse_only,
    )
    .await
}

async fn materialize_run_worktree_for_remote_at(
    root: &Path,
    selected: &Path,
    candidates_in: &[PathBuf],
    remote_repo: &str,
    key: &str,
    reuse_only: bool,
) -> Result<MaterializedRunWorktree, String> {
    ensure_remote_repo_accessible(remote_repo).await?;
    let mut candidates = Vec::with_capacity(candidates_in.len() + 1);
    push_unique_path(&mut candidates, selected.to_path_buf());
    for p in candidates_in {
        push_unique_path(&mut candidates, p.clone());
    }
    let base_cwd = match find_existing_repo_checkout(&candidates, remote_repo).await {
        Some(path) => path,
        None => ensure_managed_repo_checkout(remote_repo).await?,
    };
    materialize_run_worktree_at(
        root,
        &base_cwd,
        key,
        reuse_only,
        BaseRefFreshness::RequireRemoteFetch,
    )
    .await
}

pub async fn prepare_repo_pool_base(remote_repo: &str) -> Result<PathBuf, String> {
    let skip = space_scoped_git_capability()
        && clean_remote_repo_ref(remote_repo)
            .is_some_and(|r| managed_repo_path(&r).join(".git").exists());
    if !skip {
        ensure_remote_repo_accessible(remote_repo).await?;
    }
    ensure_managed_repo_checkout(remote_repo).await
}

async fn ensure_remote_repo_accessible(remote_repo: &str) -> Result<(), String> {
    let repo_ref = clean_remote_repo_ref(remote_repo)
        .ok_or_else(|| format!("invalid remote repository reference {remote_repo:?}"))?;
    let mut errors = Vec::new();
    let urls = if repo_ref_looks_like_owner_repo(&repo_ref) {
        if space_scoped_git_capability() {
            vec![format!("https://github.com/{repo_ref}.git")]
        } else {
            match gh(
                &["repo", "view", &repo_ref, "--json", "nameWithOwner"],
                GIT_LOCAL_TIMEOUT,
            )
            .await
            {
                Ok(_) => return Ok(()),
                Err(e) => errors.push(e),
            }
            vec![
                format!("https://github.com/{repo_ref}.git"),
                format!("git@github.com:{repo_ref}.git"),
            ]
        }
    } else {
        vec![clone_url_for_repo_ref(&repo_ref)]
    };
    for url in urls {
        match git_no_cwd(
            &["ls-remote", "--exit-code", &url, "HEAD"],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        {
            Ok(_) => return Ok(()),
            Err(e) => errors.push(e),
        }
    }
    let last = errors
        .pop()
        .unwrap_or_else(|| "no access checks were run".into());
    Err(format!(
        "remote repository {repo_ref} is not accessible: {last}"
    ))
}

async fn find_existing_repo_checkout(candidates: &[PathBuf], remote_repo: &str) -> Option<PathBuf> {
    for path in candidates {
        if !path.exists() || is_linked_git_worktree(path) {
            continue;
        }
        let repo = GitRepo(path);
        if repo
            .str_local(&["rev-parse", "--is-inside-work-tree"])
            .await
            .is_ok_and(|o| o == "true")
            && repo
                .str_local(&["remote", "get-url", "origin"])
                .await
                .is_ok_and(|o| git_reference_matches(remote_repo, &o))
        {
            return Some(path.clone());
        }
    }
    None
}

async fn ensure_managed_repo_checkout(remote_repo: &str) -> Result<PathBuf, String> {
    let repo_ref = clean_remote_repo_ref(remote_repo)
        .ok_or_else(|| format!("invalid remote repository reference {remote_repo:?}"))?;
    let path = managed_repo_path(&repo_ref);
    let _guard = acquire_managed_repo_checkout_guard(&path).await?;
    if path.join(".git").exists() {
        return Ok(path);
    }
    if path.exists() {
        return Err(format!(
            "managed repo path {} exists and is not a git checkout",
            path.display()
        ));
    }
    ensure_parent_dir(&path)?;
    let p_arg = path.display().to_string();
    let cloned_gh = !space_scoped_git_capability()
        && repo_ref_looks_like_owner_repo(&repo_ref)
        && gh(
            &["repo", "clone", &repo_ref, &p_arg, "--", "--no-checkout"],
            GH_CLONE_TIMEOUT,
        )
        .await
        .is_ok();
    if !cloned_gh {
        let url = clone_url_for_repo_ref(&repo_ref);
        git_no_cwd(&["clone", "--no-checkout", &url, &p_arg], GIT_CLONE_TIMEOUT).await?;
    }
    Ok(path)
}

fn ensure_parent_dir(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("failed to create {}: {e}", parent.display()))?;
    }
    Ok(())
}

async fn acquire_managed_repo_checkout_guard(
    managed_repo: &Path,
) -> Result<tokio::sync::OwnedMutexGuard<()>, String> {
    if !managed_repo.is_absolute() {
        return Err("managed repository path must be absolute".to_string());
    }
    static COORDINATORS: OnceLock<PathCoordinators> = OnceLock::new();
    Ok(
        path_coordinator(COORDINATORS.get_or_init(Default::default), managed_repo)
            .lock_owned()
            .await,
    )
}

pub(crate) fn managed_repos_root() -> PathBuf {
    run_worktrees_root()
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(|| {
            dirs::home_dir()
                .unwrap_or_else(|| PathBuf::from("."))
                .join(".xmatrix")
        })
        .join("repos")
}

fn managed_repo_path(remote_repo: &str) -> PathBuf {
    let safe: String = remote_repo
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '-'
            }
        })
        .collect();
    managed_repos_root().join(safe.trim_matches('-'))
}

fn clean_remote_repo_ref(raw: &str) -> Option<String> {
    let s = raw.trim().trim_end_matches(['/', '\\']);
    (!s.is_empty() && !s.contains(char::is_whitespace))
        .then(|| s.trim_end_matches(".git").to_string())
}

fn repo_ref_looks_like_owner_repo(s: &str) -> bool {
    let mut it = s.split('/');
    matches!((it.next(), it.next(), it.next()), (Some(a), Some(b), None) if !a.is_empty() && !b.is_empty())
}

fn clone_url_for_repo_ref(s: &str) -> String {
    if !s.contains("://") && !s.starts_with("git@") && repo_ref_looks_like_owner_repo(s) {
        format!("https://github.com/{s}.git")
    } else {
        s.to_string()
    }
}

fn git_reference_matches(reference: &str, value: &str) -> bool {
    let norm = |raw: &str| {
        let mut s = raw
            .trim()
            .replace('\\', "/")
            .trim_end_matches('/')
            .trim_end_matches(".git")
            .to_ascii_lowercase();
        if let Some((_, rest)) = s.split_once("://") {
            s = rest.to_string();
        }
        if let Some(rest) = s.strip_prefix("git@") {
            s = rest.replacen(':', "/", 1);
        }
        s
    };
    let (r, v) = (norm(reference), norm(value));
    !r.is_empty() && !v.is_empty() && (v == r || v.ends_with(&format!("/{r}")))
}

async fn materialize_run_worktree_at(
    root: &Path,
    base_cwd: &Path,
    key: &str,
    reuse_only: bool,
    freshness: BaseRefFreshness,
) -> Result<MaterializedRunWorktree, String> {
    let dir = run_worktree_dir_name(key).ok_or_else(|| format!("unusable worktree key {key:?}"))?;
    let path = root.join(dir);
    let base = GitRepo(base_cwd);
    if path.exists() {
        if path.join(".git").exists() {
            lock_run_worktree(base_cwd, &path, key).await;
            record_binding(root, key, base_cwd, &path)?;
            return Ok(MaterializedRunWorktree {
                path,
                base_ref: "reused".into(),
                reused: true,
            });
        }
        return Err(format!(
            "existing path {} is not a git worktree",
            path.display()
        ));
    }
    if reuse_only {
        return Err("resume run has no existing worktree".into());
    }
    if let Some(reason) = new_worktree_storage_denied_reason(root) {
        return Err(reason);
    }
    if base
        .str_local(&["rev-parse", "--is-inside-work-tree"])
        .await?
        != "true"
    {
        return Err("base workspace is not a git work tree".into());
    }
    let base_ref = resolve_base_ref(base_cwd, freshness).await?;
    ensure_parent_dir(&path)?;
    let p_arg = path.display().to_string();
    base.str_timeout(
        &["worktree", "add", "--detach", &p_arg, &base_ref],
        GIT_WORKTREE_ADD_TIMEOUT,
    )
    .await?;
    lock_run_worktree(base_cwd, &path, key).await;
    record_binding(root, key, base_cwd, &path)?;
    Ok(MaterializedRunWorktree {
        path,
        base_ref,
        reused: false,
    })
}

async fn lock_run_worktree(base_cwd: &Path, path: &Path, key: &str) {
    let (p_arg, reason) = (
        path.display().to_string(),
        format!("{LOCK_REASON_PREFIX}{key}"),
    );
    let _ = GitRepo(base_cwd)
        .str_local(&["worktree", "lock", "--reason", &reason, &p_arg])
        .await;
}

async fn resolve_base_ref(base_cwd: &Path, freshness: BaseRefFreshness) -> Result<String, String> {
    let repo = GitRepo(base_cwd);
    if matches!(freshness, BaseRefFreshness::RequireRemoteFetch) {
        let adv = repo
            .str_timeout(
                &["ls-remote", "--symref", "origin", "HEAD"],
                GIT_FETCH_TIMEOUT,
            )
            .await?;
        let (branch, _) = parse_ls_remote_head(&adv)
            .ok_or_else(|| "origin advertises no default branch commit".to_string())?;
        let tracking = format!("refs/remotes/origin/{branch}");
        let refspec = format!("+refs/heads/{branch}:{tracking}");
        let label = format!("origin/{branch}");
        let args = ["fetch", "--progress", "--no-tags", "origin", &refspec];
        let mut cmd = git_command(base_cwd, &args);
        cmd.env("GIT_PROGRESS_DELAY", "0");
        command_output_with_progress(
            "git",
            &args,
            cmd,
            GIT_FETCH_STALL_TIMEOUT,
            GIT_FETCH_MAX_TIMEOUT,
            &label,
        )
        .await?;
        let _ = repo
            .str_local(&["symbolic-ref", "refs/remotes/origin/HEAD", &tracking])
            .await;
        return Ok(label);
    }
    let Some((_, _, Some(branch))) = resolve_origin_default_ref(base_cwd).await else {
        return Ok("HEAD".into());
    };
    let refspec = format!("+refs/heads/{branch}:refs/remotes/origin/{branch}");
    let _ = repo
        .str_timeout(
            &["fetch", "--quiet", "--no-tags", "origin", &refspec],
            GIT_FETCH_TIMEOUT,
        )
        .await;
    Ok(format!("origin/{branch}"))
}

// --- GC & disk watermarks ---

#[derive(Default)]
pub struct RunWorktreeGcOutcome {
    pub apply: bool,
    pub scanned: usize,
    pub live: usize,
    pub kept: usize,
    pub reclaimed: Vec<String>,
    pub snapshotted: Vec<String>,
    pub skipped: Vec<(String, String)>,
    pub pruned_bindings: Vec<String>,
}

fn gc_apply_from_env(value: Option<&str>) -> bool {
    !flag_value_disabled(value)
}

fn named_orphan_min_age() -> Duration {
    env_u64(RUN_WORKTREES_NAMED_TTL_SECS_ENV).map_or(DEFAULT_NAMED_TTL, Duration::from_secs)
}

pub fn disk_warn_bytes() -> u64 {
    env_u64(WORKTREE_DISK_WARN_BYTES_ENV).unwrap_or(DEFAULT_DISK_WARN_BYTES)
}

pub(crate) fn disk_min_bytes() -> u64 {
    #[cfg(test)]
    if let Some(bytes) = TEST_DISK_MIN_BYTES.with(std::cell::Cell::get) {
        return bytes;
    }
    env_u64(WORKTREE_DISK_MIN_BYTES_ENV).unwrap_or(DEFAULT_DISK_MIN_BYTES)
}

#[cfg(test)]
pub(crate) fn set_test_disk_min_bytes(bytes: Option<u64>) {
    TEST_DISK_MIN_BYTES.with(|cell| cell.set(bytes));
}

pub fn volume_available_bytes(path: &Path) -> Option<u64> {
    let mut probe = path;
    loop {
        if probe.exists() {
            return fs2::available_space(probe).ok();
        }
        probe = probe.parent()?;
    }
}

pub(crate) fn storage_allows_new_worktree(available: Option<u64>, min_bytes: u64) -> bool {
    available.is_none_or(|bytes| bytes >= min_bytes)
}

pub fn new_worktree_storage_denied_reason(path: &Path) -> Option<String> {
    let (avail, min) = (volume_available_bytes(path), disk_min_bytes());
    if storage_allows_new_worktree(avail, min) {
        return None;
    }
    Some(format!(
        "machine free space {} bytes is below the {min}-byte worktree watermark",
        avail?
    ))
}

struct WorktreeGcPolicy {
    apply: bool,
    keep: usize,
    named_min_age: Duration,
}

impl WorktreeGcPolicy {
    fn opportunistic() -> Self {
        let env = xmatrix_cli_core::run_env::var(RUN_WORKTREES_GC_APPLY_ENV).ok();
        Self {
            apply: gc_apply_from_env(env.as_deref()),
            keep: env_u64(RUN_WORKTREES_KEEP_ENV).map_or(DEFAULT_LRU_KEEP, |v| v as usize),
            named_min_age: named_orphan_min_age(),
        }
    }

    fn under_pressure() -> Self {
        Self {
            apply: true,
            keep: 0,
            named_min_age: PRESSURE_NAMED_TTL.min(named_orphan_min_age()),
        }
    }
}

pub async fn gc_run_worktrees(live_cwds: HashSet<PathBuf>) -> RunWorktreeGcOutcome {
    gc_run_worktrees_with_policy(
        &run_worktrees_root(),
        &live_cwds,
        WorktreeGcPolicy::opportunistic(),
    )
    .await
}

pub async fn reclaim_worktree_storage_if_needed(
    live_cwds: &HashSet<PathBuf>,
    pool_liveness: &repo_pool::PoolLiveness,
) -> RunWorktreeGcOutcome {
    let root = run_worktrees_root();
    let pressure = volume_available_bytes(&root).is_some_and(|b| b < disk_warn_bytes());
    let policy = if pressure {
        WorktreeGcPolicy::under_pressure()
    } else {
        WorktreeGcPolicy::opportunistic()
    };
    let outcome = gc_run_worktrees_with_policy(&root, live_cwds, policy).await;
    let keep_idle = if pressure {
        0
    } else {
        repo_pool::default_idle_keep()
    };
    repo_pool::log_pool_reclaim_outcome(
        &repo_pool::reclaim_pool_slots(pool_liveness, keep_idle).await,
    );
    let foreign_idle = if pressure {
        PRESSURE_NAMED_TTL.min(named_orphan_min_age())
    } else {
        named_orphan_min_age()
    };
    if let Some(f) =
        crate::machine_worktrees::reclaim_foreign_worktrees_if_enabled(live_cwds, foreign_idle)
            .await
    {
        crate::machine_worktrees::log_foreign_reclaim_outcome(&f);
    }
    outcome
}

async fn gc_run_worktrees_with_policy(
    root: &Path,
    live_cwds: &HashSet<PathBuf>,
    policy: WorktreeGcPolicy,
) -> RunWorktreeGcOutcome {
    let mut out = RunWorktreeGcOutcome {
        apply: policy.apply,
        ..Default::default()
    };
    let live: HashSet<PathBuf> = live_cwds.iter().map(|p| canonical_lossy(p)).collect();
    let Ok(entries) = std::fs::read_dir(root) else {
        return out;
    };
    let now = SystemTime::now();
    let (mut run_pool, mut named_pool) = (Vec::new(), Vec::new());
    for entry in entries.flatten() {
        let (name, path) = (
            entry.file_name().to_string_lossy().to_string(),
            entry.path(),
        );
        if name == BINDINGS_FILE_NAME || !path.is_dir() {
            continue;
        }
        let is_run = name.starts_with("run-");
        if !is_run && !path.join(".git").is_file() {
            continue;
        }
        out.scanned += 1;
        if !path.join(".git").is_file() {
            out.skipped.push((name, "not a linked git worktree".into()));
            continue;
        }
        let canon = canonical_lossy(&path);
        if live.iter().any(|cwd| cwd.starts_with(&canon)) {
            out.live += 1;
            continue;
        }
        let mtime = entry
            .metadata()
            .and_then(|m| m.modified())
            .unwrap_or(SystemTime::UNIX_EPOCH);
        if is_run {
            run_pool.push((path, mtime, name));
        } else if now.duration_since(mtime).unwrap_or(Duration::ZERO) < policy.named_min_age {
            out.kept += 1;
        } else {
            named_pool.push((path, name));
        }
    }
    run_pool.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.2.cmp(&b.2)));
    out.kept += run_pool.len().min(policy.keep);
    for (path, name) in run_pool
        .into_iter()
        .skip(policy.keep)
        .map(|(p, _, n)| (p, n))
        .chain(named_pool)
    {
        match reclaim_run_worktree(&path, policy.apply).await {
            Ok(snapped) => {
                if snapped {
                    out.snapshotted.push(name.clone());
                }
                out.reclaimed.push(name);
            }
            Err(reason) => out.skipped.push((name, reason)),
        }
    }
    if let Ok(pruned) = prune_stale_bindings(root, policy.apply) {
        out.pruned_bindings = pruned;
    }
    out
}

fn prune_stale_bindings(root: &Path, apply: bool) -> Result<Vec<String>, String> {
    let mut bindings = load_bindings(root)?;
    let stale: Vec<String> = bindings
        .bindings
        .iter()
        .filter(|(_, b)| !Path::new(&b.path).exists())
        .map(|(k, _)| k.clone())
        .collect();
    if apply && !stale.is_empty() {
        for k in &stale {
            bindings.bindings.remove(k);
        }
        save_bindings(root, &bindings)?;
    }
    Ok(stale)
}

pub async fn reclaim_run_worktree(path: &Path, apply: bool) -> Result<bool, String> {
    let dir = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .ok_or_else(|| "worktree path has no directory name".to_string())?;
    reclaim_linked_worktree(path, apply, &dir).await
}

pub(crate) async fn reclaim_linked_worktree(
    path: &Path,
    apply: bool,
    snapshot_name: &str,
) -> Result<bool, String> {
    let repo = GitRepo(path);
    let admin = repo.str_local(&["rev-parse", "--absolute-git-dir"]).await?;
    let locked = Path::new(&admin).join("locked");
    if locked.exists() {
        let reason = std::fs::read_to_string(&locked)
            .map(|r| r.trim().to_string())
            .unwrap_or_default();
        if !reason.starts_with(LOCK_REASON_PREFIX) {
            return Err(format!("locked: {reason}"));
        }
    }
    let dirty = !repo.str_local(&["status", "--porcelain"]).await?.is_empty();
    let unpushed = repo
        .unpushed_count()
        .await
        .map_err(|e| e.as_str().to_string())?
        > 0;
    let needs_snapshot = dirty || unpushed;
    let main_wt = main_worktree_of(path).await?;
    if !apply {
        return Ok(needs_snapshot);
    }
    if needs_snapshot {
        if dirty {
            repo.str_mutate(&["add", "-A"]).await?;
            repo.snapshot_commit("xmatrix: run worktree snapshot before reclaim", true)
                .await
                .map_err(|e| e.as_str().to_string())?;
        }
        let sref = format!("refs/xmatrix/snapshot/{snapshot_name}");
        repo.str_local(&["update-ref", &sref, "HEAD"]).await?;
    }
    let main = GitRepo(&main_wt);
    let _ = main.worktree_unlock(path).await;
    main.worktree_remove(path, needs_snapshot)
        .await
        .map_err(|e| e.as_str().to_string())?;
    Ok(needs_snapshot)
}

async fn main_worktree_of(path: &Path) -> Result<PathBuf, String> {
    let listing = GitRepo(path)
        .str_local(&["worktree", "list", "--porcelain"])
        .await?;
    parse_worktree_porcelain(&listing)
        .into_iter()
        .next()
        .map(|e| e.path)
        .ok_or_else(|| "could not resolve main worktree".into())
}

pub fn log_gc_outcome(o: &RunWorktreeGcOutcome) {
    if o.reclaimed.is_empty() && o.skipped.is_empty() && o.pruned_bindings.is_empty() {
        return;
    }
    let verb = if o.apply {
        "reclaimed"
    } else {
        "would reclaim (dry-run; set XMATRIX_RUN_WORKTREES_GC=0 to keep dry-run)"
    };
    eprintln!(
        "run worktree gc: scanned {} (live {}, kept {}), {verb} {:?} (snapshotted {:?}), skipped {:?}, stale bindings {:?}",
        o.scanned, o.live, o.kept, o.reclaimed, o.snapshotted, o.skipped, o.pruned_bindings
    );
}

// --- handoff work capture & bundle round-trip ---

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HandoffWork {
    pub base: String,
    pub commit: String,
    pub dirty: bool,
}

pub async fn capture_handoff_work(cwd: &Path, label: &str) -> Result<HandoffWork, String> {
    let repo = GitRepo(cwd);
    let base = repo
        .str_local(&["rev-parse", "--verify", "HEAD^{commit}"])
        .await?;
    let index =
        std::env::temp_dir().join(format!("xmatrix-handoff-{}.index", uuid::Uuid::new_v4()));
    let env = [("GIT_INDEX_FILE", index.as_os_str())];
    let staged = async {
        repo.str_env(&["read-tree", "HEAD"], &env, GIT_HANDOFF_TIMEOUT)
            .await?;
        repo.str_env(&["add", "--all", "--", "."], &env, GIT_HANDOFF_TIMEOUT)
            .await?;
        repo.str_env(&["write-tree"], &env, GIT_HANDOFF_TIMEOUT)
            .await
    }
    .await;
    let _ = std::fs::remove_file(&index);
    let tree = staged?;
    if tree
        == repo
            .str_local(&["rev-parse", "--verify", "HEAD^{tree}"])
            .await?
    {
        return Ok(HandoffWork {
            commit: base.clone(),
            base,
            dirty: false,
        });
    }
    let msg = format!("xMatrix handoff: uncommitted work of {label}");
    let author = std::ffi::OsStr::new("xMatrix");
    let email = std::ffi::OsStr::new("handoff@xmatrix.sh");
    let commit = repo
        .str_env(
            &["commit-tree", &tree, "-p", &base, "-m", &msg],
            &[
                ("GIT_AUTHOR_NAME", author),
                ("GIT_AUTHOR_EMAIL", email),
                ("GIT_COMMITTER_NAME", author),
                ("GIT_COMMITTER_EMAIL", email),
            ],
            GIT_LOCAL_TIMEOUT,
        )
        .await?;
    Ok(HandoffWork {
        base,
        commit,
        dirty: true,
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CapturedHandoffBundle {
    pub branch: Option<String>,
    pub base_commit: String,
    pub head_commit: String,
    pub dirty: bool,
    pub unpushed_commits: Vec<String>,
    pub changed_files: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RestoredHandoffWork {
    pub branch: Option<String>,
    pub head_commit: String,
    pub dirty_restored: bool,
}

async fn resolve_origin_default_ref(cwd: &Path) -> Option<(String, String, Option<String>)> {
    let repo = GitRepo(cwd);
    let mut cands = Vec::with_capacity(3);
    if let Ok(sym) = repo
        .str_local(&["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"])
        .await
    {
        cands.push(sym);
    }
    cands.extend([
        "refs/remotes/origin/main".into(),
        "refs/remotes/origin/master".into(),
    ]);
    for c in cands {
        if let Ok(oid) = repo.str_local(&["rev-parse", "--verify", &c]).await {
            let short = c.strip_prefix("refs/remotes/origin/").map(str::to_string);
            return Some((c, oid, short));
        }
    }
    None
}

pub async fn capture_handoff_bundle(
    cwd: &Path,
    work: &HandoffWork,
    bundle_out: &Path,
) -> Result<Option<CapturedHandoffBundle>, String> {
    let repo = GitRepo(cwd);
    let branch = repo
        .str_local(&["branch", "--show-current"])
        .await
        .ok()
        .filter(|s| !s.is_empty());
    let origin = resolve_origin_default_ref(cwd).await;
    let default_ref = origin.as_ref().map(|(r, _, _)| r.as_str());
    let default_oid = origin.as_ref().map(|(_, o, _)| o.as_str());
    let default_short = origin.as_ref().and_then(|(_, _, s)| s.as_deref());
    if !work.dirty
        && default_oid == Some(work.commit.as_str())
        && (branch.is_none() || branch.as_deref() == default_short)
    {
        return Ok(None);
    }

    let unpushed_args = [
        "log",
        "--oneline",
        "-n",
        "30",
        &work.base,
        "--not",
        "--remotes=origin",
    ];
    let mut unpushed: Vec<String> = repo
        .str_local(&unpushed_args)
        .await
        .map(|r| non_empty_lines(&r).collect())
        .unwrap_or_default();
    if unpushed.is_empty()
        && let Some(oref) = default_ref
    {
        let range = format!("{oref}..{}", work.base);
        if let Ok(r) = repo
            .str_local(&["log", "--oneline", "-n", "30", &range])
            .await
        {
            unpushed = non_empty_lines(&r).collect();
        }
    }
    let changed_files = if work.dirty {
        repo.str_local(&["diff", "--name-status", &work.base, &work.commit])
            .await
            .map(|r| non_empty_lines(&r).take(200).collect())
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    let temp_ref = format!("refs/xmatrix/handoff-pack-{}", uuid::Uuid::new_v4());
    repo.str_local(&["update-ref", &temp_ref, &work.commit])
        .await?;
    let b_arg = bundle_out.to_string_lossy().to_string();
    let exclude = default_ref.map(|r| format!("^{r}"));
    let ex_ref = exclude.as_deref();
    let pack = async {
        let mut last_err = String::new();
        let extras: [Option<&[&str]>; 3] = [
            ex_ref.as_ref().map(std::slice::from_ref),
            Some(&["--not", "--remotes=origin"]),
            Some(&[]),
        ];
        for tail in extras.into_iter().flatten() {
            let mut args = vec!["bundle", "create", &b_arg, &temp_ref];
            args.extend_from_slice(tail);
            match repo.str_timeout(&args, GIT_HANDOFF_TIMEOUT).await {
                Ok(_) if bundle_out.is_file() => return Ok(()),
                Ok(_) => last_err = "git bundle create produced no bundle".into(),
                Err(e) => last_err = e,
            }
            let _ = std::fs::remove_file(bundle_out);
        }
        Err(last_err)
    }
    .await;
    let _ = repo.str_local(&["update-ref", "-d", &temp_ref]).await;
    pack?;

    Ok(Some(CapturedHandoffBundle {
        branch,
        base_commit: work.base.clone(),
        head_commit: work.commit.clone(),
        dirty: work.dirty,
        unpushed_commits: unpushed,
        changed_files,
    }))
}

pub async fn restore_handoff_bundle(
    cwd: &Path,
    bundle_path: &Path,
    target_branch: Option<&str>,
    dirty: bool,
) -> Result<RestoredHandoffWork, String> {
    let repo = GitRepo(cwd);
    let b_arg = bundle_path.to_string_lossy().to_string();
    let heads = repo.str_local(&["bundle", "list-heads", &b_arg]).await?;
    let src = heads
        .lines()
        .find_map(|l| l.split_whitespace().nth(1))
        .ok_or_else(|| "handoff git bundle contained no refs".to_string())?
        .to_string();
    let imp = format!("refs/xmatrix/handoff-import-{}", uuid::Uuid::new_v4());
    repo.str_timeout(
        &["fetch", "--no-tags", &b_arg, &format!("{src}:{imp}")],
        GIT_HANDOFF_TIMEOUT,
    )
    .await?;

    let restore = async {
        let mut branch_out = None;
        if let Some(br) = target_branch
            .map(str::trim)
            .filter(|n| !n.is_empty() && !matches!(*n, "main" | "master"))
            && repo
                .str_local(&["check-ref-format", "--branch", br])
                .await
                .is_ok()
            && repo.str_local(&["checkout", "-B", br, &imp]).await.is_ok()
        {
            branch_out = Some(br.to_string());
        }
        if branch_out.is_none() {
            repo.str_local(&["checkout", "--detach", &imp]).await?;
        }
        if dirty {
            repo.str_local(&["reset", "--mixed", "HEAD~1"]).await?;
        }
        let head = repo
            .str_local(&["rev-parse", "--verify", "HEAD^{commit}"])
            .await?;
        Ok::<_, String>(RestoredHandoffWork {
            branch: branch_out,
            head_commit: head,
            dirty_restored: dirty,
        })
    }
    .await;
    let _ = repo.str_local(&["update-ref", "-d", &imp]).await;
    restore
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use xmatrix_test_support::{TempDir, git as test_git};

    struct LocalFixture {
        base: TempDir,
        root: TempDir,
    }

    impl LocalFixture {
        fn new(label: &str) -> Self {
            let base = TempDir::new(&format!("{label}-base"));
            let root = TempDir::new(&format!("{label}-root"));
            test_git::init_repo_with_commit(&base);
            Self { base, root }
        }
        async fn mat(&self, run: &str, reuse: bool) -> MaterializedRunWorktree {
            let f = BaseRefFreshness::BestEffort;
            materialize_run_worktree_at(&self.root, &self.base, run, reuse, f)
                .await
                .unwrap()
        }
    }

    fn git(cwd: &Path, cmd: &str) {
        let args: Vec<&str> = cmd.split_whitespace().collect();
        test_git::run(cwd, &args);
    }
    fn update_remote(seed: &Path, body: &str) {
        fs::write(seed.join("README.md"), body).unwrap();
        git(seed, "add .");
        git(seed, "commit -q -m latest");
        git(seed, "push -q origin main");
    }
    fn clone_to(remote: &str, dest: &Path) {
        test_git::run_no_cwd(&["clone", "-q", remote, &dest.display().to_string()]);
    }
    fn git_out(cwd: &Path, args: &[&str]) -> String {
        let out = test_git::command()
            .arg("-C")
            .arg(cwd)
            .args(args)
            .output()
            .unwrap();
        assert!(out.status.success(), "git {args:?} failed");
        String::from_utf8(out.stdout).unwrap().trim().into()
    }
    fn read_trim(p: &Path) -> String {
        fs::read_to_string(p).unwrap().trim_end().into()
    }
    async fn snap_ok(base: &Path, dir: &str) -> bool {
        let r = format!("refs/xmatrix/snapshot/{dir}");
        GitRepo(base)
            .str_local(&["rev-parse", "--verify", "-q", &r])
            .await
            .is_ok()
    }
    async fn gc_at(
        root: &Path,
        live: &HashSet<PathBuf>,
        apply: bool,
        keep: usize,
    ) -> RunWorktreeGcOutcome {
        let pol = WorktreeGcPolicy {
            apply,
            keep,
            named_min_age: named_orphan_min_age(),
        };
        gc_run_worktrees_with_policy(root, live, pol).await
    }
    async fn run_prog(
        prog: &str,
        args: &[&str],
        stall_ms: u64,
        max_s: u64,
        lbl: &str,
    ) -> Result<String, String> {
        let mut cmd = tokio::process::Command::new(prog);
        cmd.args(args);
        command_output_with_progress(
            prog,
            args,
            cmd,
            Duration::from_millis(stall_ms),
            Duration::from_secs(max_s),
            lbl,
        )
        .await
    }

    #[test]
    fn env_flags_watermarks_dir_names_remote_refs_and_progress_fragments() {
        for (v, e) in [
            (Some("1"), true),
            (Some("true"), true),
            (Some(" ON "), true),
            (Some("0"), false),
            (Some(""), false),
            (None, false),
        ] {
            assert_eq!(flag_value_enabled(v), e);
        }
        for (v, e) in [
            (None, true),
            (Some("1"), true),
            (Some("0"), false),
            (Some("false"), false),
            (Some("off"), false),
        ] {
            assert_eq!(gc_apply_from_env(v), e);
        }
        let min = DEFAULT_DISK_MIN_BYTES;
        assert!(storage_allows_new_worktree(Some(min), min));
        assert!(!storage_allows_new_worktree(Some(min - 1), min));
        assert!(storage_allows_new_worktree(None, min));
        for (m, env, e) in [
            (true, None, true),
            (false, None, false),
            (true, Some("0"), false),
            (true, Some("off"), false),
            (false, Some("1"), true),
            (true, Some("maybe"), true),
            (false, Some("maybe"), false),
        ] {
            assert_eq!(spawn_enabled_from(m, env), e);
        }

        let (a, b) = (
            run_worktree_dir_name("u1:c1:i1").unwrap(),
            run_worktree_dir_name("u1:c1:i2").unwrap(),
        );
        assert_eq!(a, run_worktree_dir_name("u1:c1:i1").unwrap());
        assert!(a != b && a.starts_with("run-") && a.len() == 16);
        assert!(run_worktree_dir_name("   ").is_none() && run_worktree_dir_name("").is_none());

        assert_eq!(
            clean_remote_repo_ref(" xmatrix/ex.git ").as_deref(),
            Some("xmatrix/ex")
        );
        assert_eq!(
            clone_url_for_repo_ref("xmatrix/ex"),
            "https://github.com/xmatrix/ex.git"
        );
        let ssh = "git@github.com:xmatrix/ex.git";
        assert_eq!(clone_url_for_repo_ref(ssh), ssh);
        assert!(git_reference_matches(
            "xmatrix/ex",
            "https://github.com/xmatrix/ex.git"
        ));
        assert!(git_reference_matches("xmatrix/ex", ssh));
        assert!(!git_reference_matches(
            "xmatrix/ex",
            "https://github.com/other/ex.git"
        ));

        let legacy = TempDir::new("legacy-bootstrap-root");
        assert!(!resume_reuse_only_at(&legacy, "legacy-run-1234", true, true).unwrap());
        assert!(resume_reuse_only_at(&legacy, "legacy-run-1234", true, false).unwrap());

        let mut p = Vec::new();
        let frags = crate::git::progress_fragments_from_bytes;
        assert_eq!(frags(b"Recv: 10%\r", &mut p), ["Recv: 10%"]);
        assert_eq!(frags(b"Recv: 50%\nDone\n", &mut p), ["Recv: 50%", "Done"]);
        assert!(p.is_empty() && frags(b"Recv: 7", &mut p).is_empty());
        assert_eq!(String::from_utf8_lossy(&p), "Recv: 7");
        assert_eq!(frags(b"5%\r", &mut p), ["Recv: 75%"]);
    }

    #[tokio::test]
    async fn local_materialization_reuse_linked_detection_and_failure_modes() {
        if !test_git::available() {
            return;
        }
        let fx = LocalFixture::new("local");
        assert!(!is_linked_git_worktree(&fx.base));
        let mat = fx.mat("run-id-1234abcd", false).await;
        assert!(!mat.reused && mat.base_ref == "HEAD" && is_linked_git_worktree(&mat.path));
        assert_eq!(
            mat.path,
            fx.root
                .join(run_worktree_dir_name("run-id-1234abcd").unwrap())
        );
        assert!(mat.path.join("README.md").is_file());
        let reused = fx.mat("run-id-1234abcd", true).await;
        assert!(reused.reused && reused.path == mat.path);

        let reg = fx.mat("restart-run-1234", false).await;
        assert!(resume_reuse_only_at(&fx.root, "restart-run-1234", true, true).unwrap());
        fs::remove_dir_all(&reg.path).unwrap();
        let f = BaseRefFreshness::BestEffort;
        assert!(
            materialize_run_worktree_at(&fx.root, &fx.base, "restart-run-1234", true, f)
                .await
                .is_err()
        );
        assert!(!reg.path.exists());
        let wt_list = git_out(&fx.base, &["worktree", "list", "--porcelain"]);
        assert!(wt_list.contains(&run_worktree_dir_name("restart-run-1234").unwrap()));
        assert!(
            materialize_run_worktree_at(&fx.root, &fx.base, "resume-run-9999", true, f)
                .await
                .is_err()
        );
        let plain = TempDir::new("plain");
        assert!(!is_linked_git_worktree(&plain));
        assert!(
            materialize_run_worktree_at(&fx.root, &plain, "plain-run-0001", false, f)
                .await
                .is_err()
        );
    }

    #[tokio::test]
    async fn remote_materialization_fetches_latest_renamed_branch_candidates_and_rejects_inaccessible()
     {
        if !test_git::available() {
            return;
        }
        let (remote, seed) = (TempDir::new("r-bare"), TempDir::new("r-seed"));
        let (base, root) = (TempDir::new("r-base"), TempDir::new("r-root"));
        let r_arg = test_git::seed_remote(&remote, &seed);
        clone_to(&r_arg, &base);
        update_remote(&seed, "latest\n");
        assert_eq!(read_trim(&base.join("README.md")), "hello");
        let req = BaseRefFreshness::RequireRemoteFetch;
        let latest = materialize_run_worktree_at(&root, &base, "remote-latest", false, req)
            .await
            .unwrap();
        assert_eq!(latest.base_ref, "origin/main");
        assert_eq!(read_trim(&latest.path.join("README.md")), "latest");

        git(&seed, "checkout -q -b trunk");
        fs::write(seed.join("README.md"), "trunk\n").unwrap();
        git(&seed, "commit -q -am trunk");
        git(&seed, "push -q origin trunk");
        git(&remote, "symbolic-ref HEAD refs/heads/trunk");
        git(&remote, "update-ref -d refs/heads/main");
        let renamed = materialize_run_worktree_at(&root, &base, "remote-renamed", false, req)
            .await
            .unwrap();
        assert_eq!(renamed.base_ref, "origin/trunk");
        assert_eq!(read_trim(&renamed.path.join("README.md")), "trunk");

        let (c_rem, c_seed) = (TempDir::new("c-bare"), TempDir::new("c-seed"));
        let (sel, ex, c_root) = (
            TempDir::new("c-sel"),
            TempDir::new("c-ex"),
            TempDir::new("c-root"),
        );
        let c_arg = test_git::seed_remote(&c_rem, &c_seed);
        test_git::init_repo_with_commit(&sel);
        clone_to(&c_arg, &ex);
        update_remote(&c_seed, "latest from remote\n");
        let cands = [ex.to_path_buf()];
        let cand = materialize_run_worktree_for_remote_at(
            &c_root, &sel, &cands, &c_arg, "cand-run", false,
        )
        .await
        .unwrap();
        let main_c = main_worktree_of(&cand.path)
            .await
            .unwrap()
            .canonicalize()
            .unwrap();
        assert_eq!(main_c, ex.canonicalize().unwrap());
        assert_eq!(cand.base_ref, "origin/main");
        assert_eq!(
            read_trim(&cand.path.join("README.md")),
            "latest from remote"
        );

        let miss = TempDir::new("inaccessible");
        fs::remove_dir_all(&miss).unwrap();
        let m_str = miss.display().to_string();
        let err =
            materialize_run_worktree_for_remote_at(&c_root, &sel, &[], &m_str, "bad-run", false)
                .await
                .err()
                .unwrap();
        assert!(err.contains("is not accessible"));
        assert!(
            !c_root
                .join(run_worktree_dir_name("bad-run").unwrap())
                .exists()
        );
    }

    #[tokio::test]
    async fn managed_checkout_coordinator_and_progress_command_timeouts() {
        let root = TempDir::new("managed-checkout-coordinator");
        let managed = root.join("owner-repo");
        let holder = acquire_managed_repo_checkout_guard(&managed).await.unwrap();
        let other_path = root.join("other-repo");
        let other = acquire_managed_repo_checkout_guard(&other_path);
        drop(
            tokio::time::timeout(Duration::from_millis(250), other)
                .await
                .unwrap()
                .unwrap(),
        );
        let waiting = managed.clone();
        let waiter =
            tokio::spawn(async move { acquire_managed_repo_checkout_guard(&waiting).await });
        tokio::time::sleep(Duration::from_millis(75)).await;
        assert!(!waiter.is_finished());
        drop(holder);
        drop(
            tokio::time::timeout(Duration::from_secs(2), waiter)
                .await
                .unwrap()
                .unwrap()
                .unwrap(),
        );
        assert!(!root.join(".locks").exists());

        #[cfg(windows)]
        let (sp, sa): (&str, &[&str]) = (
            "powershell",
            &["-NoProfile", "-Command", "Start-Sleep -Seconds 30"],
        );
        #[cfg(not(windows))]
        let (sp, sa): (&str, &[&str]) = ("sleep", &["30"]);
        let err = run_prog(sp, sa, 200, 5, "stall").await.unwrap_err();
        assert!(
            err.contains("stalled") && err.contains("no download progress"),
            "{err}"
        );

        #[cfg(windows)]
        let (fp, fa): (&str, &[&str]) = (
            "cmd",
            &[
                "/Q",
                "/C",
                "echo chunk start 1>&2 & (for %i in (1 2 3 4 5) do (ping -n 2 127.0.0.1 >nul & echo chunk %i 1>&2)) & echo ok",
            ],
        );
        #[cfg(not(windows))]
        let (fp, fa): (&str, &[&str]) = (
            "sh",
            &[
                "-c",
                "echo 'chunk start' >&2; for i in 1 2 3 4 5; do sleep 0.15; echo \"chunk $i\" >&2; done; echo ok",
            ],
        );
        assert_eq!(
            run_prog(fp, fa, 1_700, 8, "flow").await.unwrap().trim(),
            "ok"
        );
    }

    #[tokio::test]
    async fn gc_policies_cover_ordering_dry_run_snapshots_foreign_locks_and_named_trees() {
        if !test_git::available() {
            return;
        }
        let fx = LocalFixture::new("gc");
        let mut paths = Vec::new();
        for (i, run) in ["gc-run-aaaa", "gc-run-bbbb", "gc-run-cccc"]
            .into_iter()
            .enumerate()
        {
            let p = fx.mat(run, false).await.path;
            if i == 0 {
                fs::write(p.join("wip.txt"), "unsaved work").unwrap();
            }
            paths.push(p);
            std::thread::sleep(Duration::from_millis(60));
        }
        let live: HashSet<PathBuf> = [paths[1].clone()].into_iter().collect();
        let oldest = run_worktree_dir_name("gc-run-aaaa").unwrap();

        let dry = gc_at(&fx.root, &live, false, 1).await;
        assert!(!dry.apply && dry.reclaimed == [oldest.clone()] && paths[0].exists());
        assert!(!snap_ok(&fx.base, &oldest).await);

        let out = gc_at(&fx.root, &live, true, 1).await;
        assert_eq!((out.scanned, out.live, out.kept), (3, 1, 1));
        assert!(
            out.reclaimed == [oldest.clone()]
                && out.snapshotted == [oldest.clone()]
                && out.skipped.is_empty()
        );
        assert!(
            !paths[0].exists()
                && paths[1].exists()
                && paths[2].exists()
                && snap_ok(&fx.base, &oldest).await
        );
        assert_eq!(
            git_out(
                &fx.base,
                &["show", &format!("refs/xmatrix/snapshot/{oldest}:wip.txt")]
            ),
            "unsaved work"
        );

        let lock_fx = LocalFixture::new("gc-lock");
        let locked = lock_fx.mat("gc-lock-run-1", false).await.path;
        let arg = locked.display().to_string();
        test_git::run(&lock_fx.base, &["worktree", "unlock", &arg]);
        test_git::run(
            &lock_fx.base,
            &["worktree", "lock", "--reason", "manual-hold", &arg],
        );
        let lout = gc_at(&lock_fx.root, &HashSet::new(), true, 0).await;
        assert!(lout.reclaimed.is_empty() && lout.skipped.len() == 1 && locked.exists());
        assert!(lout.skipped[0].1.contains("manual-hold"));

        let nfx = LocalFixture::new("gc-named");
        let named = nfx.root.join("channel-orphan-views");
        let n_arg = named.display().to_string();
        test_git::run(
            &nfx.base,
            &["worktree", "add", "--detach", "-q", &n_arg, "HEAD"],
        );
        let mut b = load_bindings(&nfx.root).unwrap();
        b.version = 1;
        b.bindings.insert(
            "run-deadbeefdead".into(),
            RunWorktreeBinding {
                path: nfx.root.join("run-deadbeefdead").display().to_string(),
                base_workspace: nfx.base.display().to_string(),
            },
        );
        save_bindings(&nfx.root, &b).unwrap();

        let empty = HashSet::new();
        let pol = |age| WorktreeGcPolicy {
            apply: true,
            keep: 12,
            named_min_age: age,
        };
        let keep =
            gc_run_worktrees_with_policy(&nfx.root, &empty, pol(Duration::from_secs(3600))).await;
        assert!(keep.reclaimed.is_empty() && named.exists());
        assert_eq!(keep.pruned_bindings, ["run-deadbeefdead"]);
        assert!(load_bindings(&nfx.root).unwrap().bindings.is_empty());
        let prune = gc_run_worktrees_with_policy(&nfx.root, &empty, pol(Duration::ZERO)).await;
        assert!(prune.reclaimed.iter().any(|n| n == "channel-orphan-views") && !named.exists());
    }

    #[tokio::test]
    async fn handoff_captures_dirty_clean_and_roundtrips_bundle() {
        if !test_git::available() {
            return;
        }
        let remote = TempDir::new("ho-bare");
        let co = TempDir::new("ho-co");
        let scratch = TempDir::new("ho-bdl");
        git(&remote, "init --bare -q --initial-branch=main");
        test_git::init_repo_with_commit(&co);
        fs::write(co.join(".gitignore"), "target/\n").unwrap();
        git(&co, "add .gitignore");
        git(&co, "commit -q -m ignore");
        let r_str = remote.display().to_string();
        test_git::run(&co, &["remote", "add", "origin", &r_str]);
        git(&co, "push -q -u origin main");

        let untouched = capture_handoff_work(&co, "@claude:1").await.unwrap();
        let clean_b = scratch.join("clean.bundle");
        assert!(
            capture_handoff_bundle(&co, &untouched, &clean_b)
                .await
                .unwrap()
                .is_none()
        );

        git(&co, "checkout -b fix/search-panel");
        fs::write(co.join(".gitignore"), "target/\nsecret.local\n").unwrap();
        fs::write(co.join("committed.txt"), "unpushed commit content\n").unwrap();
        git(&co, "add .gitignore committed.txt");
        test_git::run(&co, &["commit", "-q", "-m", "feat: unpushed local work"]);
        let head = git_out(&co, &["rev-parse", "HEAD"]);
        let clean = HandoffWork {
            base: head.clone(),
            commit: head.clone(),
            dirty: false,
        };
        assert_eq!(capture_handoff_work(&co, "@codex:1").await.unwrap(), clean);

        fs::write(co.join("README.md"), "edited\n").unwrap();
        fs::write(co.join("staged.txt"), "staged\n").unwrap();
        git(&co, "add staged.txt");
        fs::write(co.join("untracked.txt"), "untracked\n").unwrap();
        fs::create_dir_all(co.join("target")).unwrap();
        fs::write(co.join("target/out.bin"), "ignored").unwrap();
        fs::write(co.join("secret.local"), "ignored secret\n").unwrap();
        let status_before = git_out(&co, &["status", "--porcelain"]);

        let work = capture_handoff_work(&co, "@claude:3").await.unwrap();
        assert!(work.dirty && work.base == head && work.commit != work.base);
        assert_eq!(git_out(&co, &["status", "--porcelain"]), status_before);
        assert_eq!(git_out(&co, &["rev-parse", "HEAD"]), head);
        for (p, body) in [
            ("README.md", "edited"),
            ("staged.txt", "staged"),
            ("untracked.txt", "untracked"),
            ("committed.txt", "unpushed commit content"),
        ] {
            assert_eq!(
                git_out(&co, &["show", &format!("{}:{p}", work.commit)]),
                body
            );
        }
        let mut ign = test_git::command();
        ign.arg("-C")
            .arg(&co)
            .args(["cat-file", "-e", &format!("{}:target/out.bin", work.commit)]);
        assert!(!ign.status().unwrap().success());
        let who = git_out(&co, &["log", "-1", "--format=%an <%ae>", &work.commit]);
        assert_eq!(who, "xMatrix <handoff@xmatrix.sh>");
        assert_eq!(
            git_out(&co, &["rev-parse", &format!("{}^", work.commit)]),
            head
        );

        fs::write(co.join("untracked.txt"), "later\n").unwrap();
        let again = capture_handoff_work(&co, "@claude:3").await.unwrap();
        assert_ne!(again.commit, work.commit);
        assert_eq!(
            git_out(&co, &["show", &format!("{}:untracked.txt", again.commit)]),
            "later"
        );

        let bundle = scratch.join("handoff.bundle");
        let cap = capture_handoff_bundle(&co, &again, &bundle)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(cap.branch.as_deref(), Some("fix/search-panel"));
        assert!(cap.base_commit == head && cap.dirty);
        assert!(
            cap.unpushed_commits
                .iter()
                .any(|l| l.contains("feat: unpushed local work"))
        );
        assert!(
            cap.changed_files
                .iter()
                .any(|l| l.contains("untracked.txt"))
        );
        assert!(!cap.changed_files.iter().any(|l| l.contains("secret.local")));

        let recv = scratch.join("receiver");
        clone_to(&r_str, &recv);
        let res = restore_handoff_bundle(&recv, &bundle, cap.branch.as_deref(), cap.dirty)
            .await
            .unwrap();
        assert_eq!(res.branch.as_deref(), Some("fix/search-panel"));
        assert_eq!(res.head_commit, head);
        assert!(res.dirty_restored);
        assert_eq!(read_trim(&recv.join("untracked.txt")), "later");
        assert!(!recv.join("secret.local").exists());
    }
}
