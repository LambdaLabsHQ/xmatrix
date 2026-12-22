//! Shared Git process execution, error classification, progress streaming,
//! porcelain parsing, and per-path async lock coordination.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex as StdMutex, MutexGuard, Weak};
use std::time::{Duration, Instant};

use colored::Colorize;
use serde::de::DeserializeOwned;
use tokio::io::AsyncReadExt;
use xmatrix_cli_core::git_credential;
use xmatrix_process_tree as process_tree;

pub(crate) const GIT_LOCAL_TIMEOUT: Duration = Duration::from_secs(20);
pub(crate) const GIT_WORKTREE_ADD_TIMEOUT: Duration = Duration::from_secs(120);
pub(crate) const GIT_MUTATION_TIMEOUT: Duration = Duration::from_secs(120);
const GIT_PROGRESS_LOG_INTERVAL: Duration = Duration::from_secs(2);
const MAX_SANITIZED_DETAIL: usize = 2_000;

macro_rules! str_enum {
    ($(#[$meta:meta])* $vis:vis enum $name:ident { $( $v:ident => $s:literal ),+ $(,)? }) => {
        $(#[$meta])*
        $vis enum $name { $( $v, )+ }
        impl $name {
            $vis fn as_str(self) -> &'static str {
                match self { $( Self::$v => $s, )+ }
            }
        }
    };
}
pub(crate) use str_enum;

str_enum! {
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub(crate) enum GitRunError {
        Timeout => "timed out",
        Lock => "lock contention",
        Auth => "authentication failed",
        NotFound => "repository not found",
        Network => "could not reach the remote",
        MissingDeltaBase => "missing delta base objects",
        PathTooLong => "path too long",
        DiskFull => "disk full",
        PermissionDenied => "permission denied",
        PathExists => "path already registered or in use",
        RefUnresolved => "ref unresolved",
        Failed => "git command failed",
    }
}

/// Classify a failed git invocation from sanitized stderr keywords only.
pub(crate) fn classify_git_failure(stderr: &str) -> GitRunError {
    use GitRunError as G;
    let s = stderr.to_ascii_lowercase();
    // Filesystem limits precede lock contention (which also mentions "unable to create").
    const PRE_LOCK: &[(G, &str)] = &[
        (G::PathTooLong, "filename too long"),
        (G::PathTooLong, "file name too long"),
        (G::DiskFull, "no space left on device"),
        (G::DiskFull, "disk quota exceeded"),
        (G::Lock, "unable to create"),
        (G::Lock, "cannot lock ref"),
        (G::Lock, "index.lock"),
    ];
    if let Some(&(k, _)) = PRE_LOCK.iter().find(|&&(_, p)| s.contains(p)) {
        return k;
    }
    if s.contains(".lock") && s.contains("file exists") {
        return G::Lock;
    }
    const REMOTE: &[(G, &str)] = &[
        (G::Auth, "authentication failed"),
        (G::Auth, "could not read username"),
        (G::Auth, "terminal prompts disabled"),
        (G::Auth, "permission denied (publickey)"),
        (G::Auth, "invalid username or token"),
        (G::Auth, "http basic: access denied"),
        (G::Auth, "the requested url returned error: 401"),
        (G::Auth, "the requested url returned error: 403"),
        (G::NotFound, "repository not found"),
        (G::NotFound, "the requested url returned error: 404"),
        (G::Network, "could not resolve host"),
        (G::Network, "failed to connect"),
        (G::Network, "connection timed out"),
        (G::Network, "operation timed out"),
        (G::Network, "connection refused"),
        (G::Network, "connection reset"),
        (G::Network, "network is unreachable"),
        (G::Network, "early eof"),
        (G::Network, "unexpected disconnect"),
        (G::Network, "the remote end hung up"),
        (G::Network, "rpc failed"),
        (G::Network, "gnutls"),
        (G::Network, "ssl_"),
        (G::Network, "tls connection"),
        (
            G::MissingDeltaBase,
            "unresolved deltas left after unpacking",
        ),
    ];
    if let Some(&(k, _)) = REMOTE.iter().find(|&&(_, p)| s.contains(p)) {
        return k;
    }
    if s.contains("pack has ") && s.contains(" unresolved delta") {
        return G::MissingDeltaBase;
    }
    const LOCAL: &[(G, &str)] = &[
        (G::PermissionDenied, "permission denied"),
        (G::PermissionDenied, "operation not permitted"),
        (G::PathExists, "already exists"),
        (G::PathExists, "already registered worktree"),
        (G::PathExists, "already checked out"),
        (G::PathExists, "already used by worktree"),
        (G::RefUnresolved, "not a valid object name"),
        (G::RefUnresolved, "invalid reference"),
        (G::RefUnresolved, "unknown revision"),
        (G::RefUnresolved, "not a valid ref"),
    ];
    LOCAL
        .iter()
        .find(|&&(_, p)| s.contains(p))
        .map_or(G::Failed, |&(k, _)| k)
}

#[derive(Debug, Clone)]
pub(crate) struct GitCommandError {
    pub(crate) kind: GitRunError,
    detail: String,
}

impl GitCommandError {
    pub(crate) fn new(kind: GitRunError, detail: &str) -> Self {
        let detail = sanitize_detail(detail.trim());
        Self {
            kind,
            detail: if detail.is_empty() {
                kind.as_str().to_owned()
            } else {
                detail
            },
        }
    }

    pub(crate) fn as_str(&self) -> &str {
        &self.detail
    }
}

impl From<GitRunError> for GitCommandError {
    fn from(kind: GitRunError) -> Self {
        Self::new(kind, kind.as_str())
    }
}

pub(crate) fn sanitize_detail(raw: &str) -> String {
    crate::failure_detail::sanitize(raw, MAX_SANITIZED_DETAIL)
}

pub(crate) fn space_scoped_git_capability() -> bool {
    git_credential::scoped_or_env_capability().is_some()
}

pub(crate) fn background_git_command() -> tokio::process::Command {
    let mut cmd = tokio::process::Command::new("git");
    process_tree::hide_tokio_console_window(&mut cmd);
    cmd.args(["-c", "core.fsmonitor=false"]);
    #[cfg(windows)]
    cmd.args(["-c", "core.longpaths=true"]);
    if let Some(cap) = git_credential::scoped_or_env_capability()
        && let Ok(exe) =
            std::env::current_exe().map(xmatrix_cli_core::fs::resolve_installed_executable_path)
    {
        cmd.args(git_credential::git_credential_config_args(
            &git_credential::git_credential_helper_command(&exe),
        ));
        cmd.env(git_credential::GIT_CREDENTIAL_CAPABILITY_ENV, cap);
    }
    cmd.env_remove("GIT_DIR")
        .env_remove("GIT_WORK_TREE")
        .env_remove("GIT_INDEX_FILE")
        .env("GIT_TERMINAL_PROMPT", "0")
        .stdin(std::process::Stdio::null());
    cmd
}

pub(crate) fn git_command(cwd: &Path, args: &[&str]) -> tokio::process::Command {
    let mut cmd = background_git_command();
    cmd.arg("-C").arg(cwd).args(args);
    cmd
}

pub(crate) fn spawn_guarded_command(
    mut cmd: tokio::process::Command,
) -> Result<(tokio::process::Child, process_tree::ProcessTreeGuard), String> {
    cmd.stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .kill_on_drop(true);
    process_tree::configure_tokio_process_tree(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("failed to start: {e}"))?;
    let tree = process_tree::guard_tokio_child(&mut child)
        .map_err(|e| format!("process-tree setup failed: {e}"))?;
    Ok((child, tree))
}

enum GuardedOutError {
    Spawn(String),
    Wait(std::io::Error),
    Timeout,
}

async fn run_guarded_output(
    cmd: tokio::process::Command,
    timeout: Duration,
) -> Result<std::process::Output, GuardedOutError> {
    let (child, mut tree) = spawn_guarded_command(cmd).map_err(GuardedOutError::Spawn)?;
    match tokio::time::timeout(timeout, child.wait_with_output()).await {
        Ok(Ok(out)) => Ok(out),
        Ok(Err(e)) => Err(GuardedOutError::Wait(e)),
        Err(_) => {
            let _ = tree.terminate();
            Err(GuardedOutError::Timeout)
        }
    }
}

/// Typed command runner bound to a single Git working tree / bare repository.
#[derive(Clone, Copy)]
pub(crate) struct GitRepo<'a>(pub(crate) &'a Path);

impl<'a> GitRepo<'a> {
    pub(crate) async fn output(
        &self,
        args: &[&str],
        timeout: Duration,
    ) -> Result<std::process::Output, GitCommandError> {
        run_guarded_output(git_command(self.0, args), timeout)
            .await
            .map_err(|e| match e {
                GuardedOutError::Spawn(msg) => GitCommandError::new(GitRunError::Failed, &msg),
                GuardedOutError::Wait(io) => {
                    GitCommandError::new(GitRunError::Failed, &io.to_string())
                }
                GuardedOutError::Timeout => {
                    let sub = args.first().unwrap_or(&"command");
                    let secs = timeout.as_secs();
                    GitCommandError::new(
                        GitRunError::Timeout,
                        &format!("git {sub} timed out after {secs} seconds"),
                    )
                }
            })
    }

    pub(crate) async fn run(
        &self,
        args: &[&str],
        timeout: Duration,
    ) -> Result<String, GitCommandError> {
        let out = self.output(args, timeout).await?;
        if !out.status.success() {
            let stderr = String::from_utf8_lossy(&out.stderr);
            let detail = if stderr.trim().is_empty() {
                format!(
                    "git {} failed with {}",
                    args.first().unwrap_or(&"command"),
                    out.status
                )
            } else {
                stderr.into_owned()
            };
            return Err(GitCommandError::new(classify_git_failure(&detail), &detail));
        }
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    }

    pub(crate) async fn local(&self, args: &[&str]) -> Result<String, GitCommandError> {
        self.run(args, GIT_LOCAL_TIMEOUT).await
    }

    pub(crate) async fn mutate(&self, args: &[&str]) -> Result<String, GitCommandError> {
        self.run(args, GIT_MUTATION_TIMEOUT).await
    }

    pub(crate) async fn common_dir(&self) -> Result<String, GitCommandError> {
        self.local(&["rev-parse", "--path-format=absolute", "--git-common-dir"])
            .await
    }

    pub(crate) async fn unpushed_count(&self) -> Result<u64, GitCommandError> {
        let raw = self
            .local(&["rev-list", "--count", "HEAD", "--not", "--remotes"])
            .await?;
        raw.parse()
            .map_err(|_| GitCommandError::new(GitRunError::Failed, "unparseable rev-list count"))
    }

    pub(crate) async fn snapshot_commit(
        &self,
        msg: &str,
        allow_empty: bool,
    ) -> Result<String, GitCommandError> {
        let mut args = vec![
            "-c",
            "user.name=xmatrix-daemon",
            "-c",
            "user.email=daemon@xmatrix.local",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "--quiet",
            "--no-verify",
        ];
        if allow_empty {
            args.push("--allow-empty");
        }
        args.extend(["-m", msg]);
        self.mutate(&args).await
    }

    pub(crate) async fn update_ref(
        &self,
        name: &str,
        target: &str,
    ) -> Result<String, GitCommandError> {
        self.local(&["update-ref", name, target]).await
    }

    pub(crate) async fn worktree_unlock(&self, path: &Path) -> Result<String, GitCommandError> {
        let p = path.display().to_string();
        self.local(&["worktree", "unlock", &p]).await
    }

    pub(crate) async fn worktree_remove(
        &self,
        path: &Path,
        force: bool,
    ) -> Result<String, GitCommandError> {
        let p = path.display().to_string();
        let args: &[&str] = if force {
            &["worktree", "remove", "--force", &p]
        } else {
            &["worktree", "remove", &p]
        };
        self.mutate(args).await
    }

    pub(crate) async fn str_timeout(
        &self,
        args: &[&str],
        timeout: Duration,
    ) -> Result<String, String> {
        self.str_env(args, &[], timeout).await
    }

    pub(crate) async fn str_env(
        &self,
        args: &[&str],
        envs: &[(&str, &std::ffi::OsStr)],
        timeout: Duration,
    ) -> Result<String, String> {
        let mut cmd = git_command(self.0, args);
        for &(k, v) in envs {
            cmd.env(k, v);
        }
        command_output("git", args, cmd, timeout).await
    }

    pub(crate) async fn str_local(&self, args: &[&str]) -> Result<String, String> {
        self.str_timeout(args, GIT_LOCAL_TIMEOUT).await
    }

    pub(crate) async fn str_mutate(&self, args: &[&str]) -> Result<String, String> {
        self.str_timeout(args, GIT_MUTATION_TIMEOUT).await
    }
}

pub(crate) async fn command_output(
    program: &str,
    args: &[&str],
    cmd: tokio::process::Command,
    timeout: Duration,
) -> Result<String, String> {
    let joined = || args.join(" ");
    let out = run_guarded_output(cmd, timeout)
        .await
        .map_err(|e| match e {
            GuardedOutError::Spawn(msg) => format!("{program} {} {msg}", joined()),
            GuardedOutError::Wait(io) => format!("{program} {} wait failed: {io}", joined()),
            GuardedOutError::Timeout => {
                format!("{program} {} timed out after {timeout:?}", joined())
            }
        })?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        let msg = stderr.trim().lines().last().unwrap_or("unknown error");
        return Err(format!("{program} {} failed: {msg}", joined()));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub(crate) async fn git_no_cwd(args: &[&str], timeout: Duration) -> Result<String, String> {
    let mut cmd = background_git_command();
    cmd.args(args);
    command_output("git", args, cmd, timeout).await
}

pub(crate) async fn gh(args: &[&str], timeout: Duration) -> Result<String, String> {
    let mut cmd = tokio::process::Command::new("gh");
    process_tree::hide_tokio_console_window(&mut cmd);
    cmd.args(args).stdin(std::process::Stdio::null());
    command_output("gh", args, cmd, timeout).await
}

async fn read_pipe<R: AsyncReadExt + Unpin>(
    pipe: &mut Option<R>,
    buf: &mut [u8],
) -> std::io::Result<usize> {
    match pipe.as_mut() {
        Some(p) => p.read(buf).await,
        None => std::future::pending().await,
    }
}

/// Stream a command while watching stderr/stdout progress for stalls vs max wall clock.
pub(crate) async fn command_output_with_progress(
    program: &str,
    args: &[&str],
    cmd: tokio::process::Command,
    stall_timeout: Duration,
    max_timeout: Duration,
    label: &str,
) -> Result<String, String> {
    let joined = args.join(" ");
    let (mut child, mut tree) =
        spawn_guarded_command(cmd).map_err(|e| format!("{program} {joined} {e}"))?;
    let (mut stdout, mut stderr) = (child.stdout.take(), child.stderr.take());
    eprintln!(
        "{} git fetch starting ({label}): {program} {joined}",
        "↓".cyan()
    );

    let (mut stdout_buf, mut stderr_buf, mut pending) = (Vec::new(), Vec::new(), Vec::new());
    let (mut out_tmp, mut err_tmp) = ([0u8; 4096], [0u8; 4096]);
    let (mut last_progress, mut saw_progress) = (None::<String>, false);
    let started = Instant::now();
    let mut last_activity = started;
    let mut last_log_at = started
        .checked_sub(GIT_PROGRESS_LOG_INTERVAL)
        .unwrap_or(started);
    let max_deadline = tokio::time::Instant::now() + max_timeout;

    let status = loop {
        let stall_at =
            tokio::time::Instant::now() + stall_timeout.saturating_sub(last_activity.elapsed());
        tokio::select! {
            biased;
            status = child.wait() => {
                break status.map_err(|e| format!("{program} {joined} wait failed: {e}"))?;
            }
            res = read_pipe(&mut stderr, &mut err_tmp) => match res {
                Ok(0) => stderr = None,
                Ok(n) => {
                    stderr_buf.extend_from_slice(&err_tmp[..n]);
                    last_activity = Instant::now();
                    for frag in progress_fragments_from_bytes(&err_tmp[..n], &mut pending) {
                        saw_progress = true;
                        last_progress = Some(frag.clone());
                        if last_log_at.elapsed() >= GIT_PROGRESS_LOG_INTERVAL {
                            eprintln!("{} git fetch progress ({label}): {frag}", "↓".cyan());
                            last_log_at = Instant::now();
                        }
                    }
                }
                Err(e) => return Err(format!("{program} {joined} stderr read failed: {e}")),
            },
            res = read_pipe(&mut stdout, &mut out_tmp) => match res {
                Ok(0) => stdout = None,
                Ok(n) => {
                    stdout_buf.extend_from_slice(&out_tmp[..n]);
                    last_activity = Instant::now();
                }
                Err(e) => return Err(format!("{program} {joined} stdout read failed: {e}")),
            },
            _ = tokio::time::sleep_until(stall_at.min(max_deadline)) => {
                let hit_max = started.elapsed() >= max_timeout;
                if hit_max || last_activity.elapsed() >= stall_timeout {
                    let _ = tree.terminate();
                    let detail = match last_progress.as_deref() {
                        Some(line) => format!("; last progress: {line}"),
                        None if hit_max && saw_progress => String::new(),
                        None => "; no progress output observed".into(),
                    };
                    let why = if hit_max {
                        format!("exceeded max fetch time {max_timeout:?} while still active")
                    } else {
                        format!("stalled for {stall_timeout:?} with no download progress")
                    };
                    return Err(format!("{program} {joined} {why}{detail}"));
                }
            }
        }
    };

    if let Some(mut p) = stdout.take() {
        let _ = p.read_to_end(&mut stdout_buf).await;
    }
    if let Some(mut p) = stderr.take() {
        let before = stderr_buf.len();
        let _ = p.read_to_end(&mut stderr_buf).await;
        for frag in progress_fragments_from_bytes(&stderr_buf[before..], &mut pending) {
            last_progress = Some(frag);
            saw_progress = true;
        }
    }
    if let Some(frag) = finalize_progress_fragment(&mut pending) {
        eprintln!("{} git fetch progress ({label}): {frag}", "↓".cyan());
        last_progress = Some(frag);
        saw_progress = true;
    }
    if !status.success() {
        let err = String::from_utf8_lossy(&stderr_buf);
        let cause = err
            .trim()
            .lines()
            .last()
            .or(last_progress.as_deref())
            .unwrap_or("unknown error");
        return Err(format!("{program} {joined} failed: {cause}"));
    }
    let suffix = match (saw_progress, last_progress.as_deref()) {
        (true, Some(line)) => format!("; {line}"),
        (true, None) => String::new(),
        (false, _) => " (no progress lines; already up to date?)".into(),
    };
    let secs = started.elapsed().as_secs_f32();
    eprintln!(
        "{} git fetch complete ({label}) in {secs:.1}s{suffix}",
        "✓".green().bold()
    );
    Ok(String::from_utf8_lossy(&stdout_buf).trim().to_string())
}

pub(crate) fn progress_fragments_from_bytes(bytes: &[u8], pending: &mut Vec<u8>) -> Vec<String> {
    let mut out = Vec::new();
    for &byte in bytes {
        if matches!(byte, b'\n' | b'\r') {
            out.extend(finalize_progress_fragment(pending));
        } else {
            pending.push(byte);
        }
    }
    out
}

fn finalize_progress_fragment(pending: &mut Vec<u8>) -> Option<String> {
    if pending.is_empty() {
        return None;
    }
    let cleaned: String = String::from_utf8_lossy(pending)
        .chars()
        .filter(|ch| !ch.is_control() || *ch == '\t')
        .collect::<String>()
        .trim()
        .to_string();
    pending.clear();
    (!cleaned.is_empty()).then_some(cleaned)
}

pub(crate) fn parse_ls_remote_head(output: &str) -> Option<(String, String)> {
    let (mut branch, mut oid) = (None, None);
    for line in output.lines().map(str::trim) {
        if let Some(rest) = line.strip_prefix("ref:") {
            let mut parts = rest.split(['\t', ' ']).filter(|p| !p.is_empty());
            if let (Some(name), Some("HEAD")) = (parts.next(), parts.next()) {
                branch = name
                    .strip_prefix("refs/heads/")
                    .filter(|n| {
                        !n.is_empty()
                            && !n.starts_with('-')
                            && !n.contains("..")
                            && !n.contains('\\')
                            && n.chars().all(|c| {
                                c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-' | '.')
                            })
                    })
                    .map(str::to_string);
            }
        } else if let Some((v, "HEAD")) = line.split_once('\t').map(|(v, n)| (v.trim(), n.trim()))
            && matches!(v.len(), 40 | 64)
            && v.chars().all(|c| c.is_ascii_hexdigit())
        {
            oid = Some(v.to_ascii_lowercase());
        }
    }
    Some((branch?, oid?))
}

#[derive(Debug, Default, PartialEq, Eq)]
pub(crate) struct ListedWorktree {
    pub(crate) path: PathBuf,
    pub(crate) head_oid: String,
    pub(crate) branch: Option<String>,
    pub(crate) locked: Option<String>,
}

pub(crate) fn parse_worktree_porcelain(listing: &str) -> Vec<ListedWorktree> {
    let mut trees = Vec::new();
    let mut current: Option<ListedWorktree> = None;
    for line in listing.lines() {
        if let Some(path) = line.strip_prefix("worktree ") {
            trees.extend(current.take());
            current = Some(ListedWorktree {
                path: PathBuf::from(path),
                ..Default::default()
            });
            continue;
        }
        let Some(tree) = current.as_mut() else {
            continue;
        };
        if let Some(oid) = line.strip_prefix("HEAD ") {
            tree.head_oid = oid.trim().to_string();
        } else if let Some(branch) = line.strip_prefix("branch ") {
            let b = branch.strip_prefix("refs/heads/").unwrap_or(branch).trim();
            tree.branch = Some(b.to_string());
        } else if line == "locked" {
            tree.locked = Some(String::new());
        } else if let Some(reason) = line.strip_prefix("locked ") {
            tree.locked = Some(reason.trim().to_string());
        }
    }
    trees.extend(current);
    trees
}

pub(crate) type PathCoordinators = StdMutex<HashMap<PathBuf, Weak<tokio::sync::Mutex<()>>>>;

pub(crate) fn lock_unpoisoned<T>(m: &StdMutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

pub(crate) fn path_coordinator(reg: &PathCoordinators, path: &Path) -> Arc<tokio::sync::Mutex<()>> {
    let mut map = lock_unpoisoned(reg);
    map.retain(|_, c| c.strong_count() > 0);
    if let Some(c) = map.get(path).and_then(Weak::upgrade) {
        return c;
    }
    let c = Arc::new(tokio::sync::Mutex::new(()));
    map.insert(path.to_path_buf(), Arc::downgrade(&c));
    c
}

pub(crate) fn read_json_optional<T: DeserializeOwned>(
    path: &Path,
    err_prefix: &str,
) -> Result<Option<T>, String> {
    match std::fs::read(path) {
        Ok(b) => serde_json::from_slice(&b)
            .map(Some)
            .map_err(|e| format!("{err_prefix} at {}: {e}", path.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("{err_prefix} at {}: {e}", path.display())),
    }
}

pub(crate) fn env_u64(name: &str) -> Option<u64> {
    xmatrix_cli_core::run_env::var(name)
        .ok()
        .and_then(|raw| raw.trim().parse().ok())
}

pub(crate) fn env_duration(name: &str) -> Option<Duration> {
    env_u64(name).map(Duration::from_secs)
}

pub(crate) fn canonical_lossy(path: &Path) -> PathBuf {
    path.canonicalize().unwrap_or_else(|_| path.to_path_buf())
}

pub(crate) fn non_empty_lines(raw: &str) -> impl Iterator<Item = String> + '_ {
    raw.lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .map(str::to_string)
}
