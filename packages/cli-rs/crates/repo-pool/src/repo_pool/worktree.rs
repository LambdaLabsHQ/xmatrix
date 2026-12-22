//! Git worktree materialization, ownership/lock verification, snapshotting,
//! safe cleanup, pinned-base management, and single-flight origin fetch.

use std::borrow::Cow;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex as StdMutex, OnceLock};
use std::time::Duration;

use xmatrix_cli_core::fs::paths_equal_platform;
use xmatrix_cli_core::instant::now_utc_rfc3339_or_epoch as now_rfc3339;

use super::store::{
    ManifestTx, canonicalize_stripped, ensure_path_inside_layout, load_manifest_at, path_is_within,
    read_bounded_regular_file, reject_path_components, reject_reparse, save_manifest_at,
    set_dir_owner_private, strip_extended_length_prefix,
};
#[cfg(test)]
use super::store::{
    TEST_FAIL_WORKTREE_REMOVE, TEST_FAIL_WORKTREE_UNLOCK, TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE,
};
use super::types::{
    CanonicalRepoIdentity, LeaseResult, PoolError, PoolErrorCode, PoolResultExt, RepoPoolLayout,
    RepoPoolManifest, SlotId, SlotState, canonical_repo_identity,
};
use crate::git::{
    GIT_LOCAL_TIMEOUT, GIT_WORKTREE_ADD_TIMEOUT, GitCommandError, GitRepo, GitRunError,
    lock_unpoisoned, parse_ls_remote_head, space_scoped_git_capability,
};
use PoolErrorCode as E;

pub(super) const WORKTREE_LOCK_REASON_PREFIX: &str = "xmatrix-repo-pool:";
pub(super) const MAX_LOCK_REASON_BYTES: u64 = 1024;
const MAX_GITDIR_POINTER_BYTES: u64 = 4096;
pub(super) const GIT_FETCH_TIMEOUT: Duration = Duration::from_secs(120);
const GIT_FETCH_ATTEMPTS: u32 = 3;
const LEFTOVER_REMOVE_ATTEMPTS: u32 = 5;
const LEFTOVER_REMOVE_BACKOFF: Duration = Duration::from_millis(100);

// --- single-flight origin fetch ---

#[derive(Clone, Debug)]
pub(super) struct ResolvedBase {
    pub(super) base_ref: String,
    pub(super) oid: String,
    pub(super) confirmed_at: String,
    pub(super) history_rewritten: Option<bool>,
}

pub(super) async fn fetched_for_pinned_base<'a>(
    fetched_repo: &Path,
    pinned_repo: &Path,
    fetched: &'a ResolvedBase,
) -> Result<Cow<'a, ResolvedBase>, PoolError> {
    if fetch_coordinator_key(fetched_repo) == fetch_coordinator_key(pinned_repo) {
        Ok(Cow::Borrowed(fetched))
    } else {
        required_fetch_and_resolve(pinned_repo)
            .await
            .map(Cow::Owned)
    }
}

pub(super) struct InFlightFetch {
    pub(super) result: StdMutex<Option<Result<ResolvedBase, PoolError>>>,
    pub(super) done: tokio::sync::Notify,
}

pub(super) struct FetchRepoState {
    pub(super) inflight: Option<Arc<InFlightFetch>>,
}

pub(super) fn fetch_repo_states() -> &'static StdMutex<HashMap<PathBuf, FetchRepoState>> {
    static STATES: OnceLock<StdMutex<HashMap<PathBuf, FetchRepoState>>> = OnceLock::new();
    STATES.get_or_init(Default::default)
}

pub(super) fn fetch_coordinator_key(base_repo: &Path) -> PathBuf {
    let abs = std::fs::canonicalize(base_repo).unwrap_or_else(|_| base_repo.to_path_buf());
    #[cfg(windows)]
    {
        PathBuf::from(abs.to_string_lossy().to_ascii_lowercase())
    }
    #[cfg(not(windows))]
    {
        abs
    }
}

#[cfg(test)]
fn fetch_perform_counts() -> &'static StdMutex<HashMap<PathBuf, u32>> {
    static COUNTS: OnceLock<StdMutex<HashMap<PathBuf, u32>>> = OnceLock::new();
    COUNTS.get_or_init(Default::default)
}

#[cfg(test)]
pub(super) fn take_required_fetch_perform_count(base_repo: &Path) -> u32 {
    lock_unpoisoned(fetch_perform_counts())
        .remove(&fetch_coordinator_key(base_repo))
        .unwrap_or(0)
}

fn clear_inflight_slot(key: &Path, inflight: &Arc<InFlightFetch>) {
    let mut states = lock_unpoisoned(fetch_repo_states());
    if let Some(s) = states.get_mut(key)
        && s.inflight
            .as_ref()
            .is_some_and(|c| Arc::ptr_eq(c, inflight))
    {
        s.inflight = None;
    }
}

pub(super) struct InFlightFetchLeadGuard {
    pub(super) key: PathBuf,
    pub(super) inflight: Arc<InFlightFetch>,
    pub(super) completed: bool,
}

impl Drop for InFlightFetchLeadGuard {
    fn drop(&mut self) {
        if !self.completed {
            clear_inflight_slot(&self.key, &self.inflight);
            self.inflight.done.notify_waiters();
        }
    }
}

pub(super) async fn required_fetch_and_resolve(
    base_repo: &Path,
) -> Result<ResolvedBase, PoolError> {
    let key = fetch_coordinator_key(base_repo);
    loop {
        let (is_leader, inflight) = {
            let mut states = lock_unpoisoned(fetch_repo_states());
            let state = states
                .entry(key.clone())
                .or_insert(FetchRepoState { inflight: None });
            if let Some(existing) = state.inflight.clone() {
                (false, existing)
            } else {
                let fresh = Arc::new(InFlightFetch {
                    result: StdMutex::new(None),
                    done: tokio::sync::Notify::new(),
                });
                state.inflight = Some(fresh.clone());
                (true, fresh)
            }
        };
        if is_leader {
            let mut lead = InFlightFetchLeadGuard {
                key: key.clone(),
                inflight: inflight.clone(),
                completed: false,
            };
            let outcome = perform_required_fetch_and_resolve(base_repo).await;
            clear_inflight_slot(&key, &inflight);
            if let Ok(mut slot) = inflight.result.lock() {
                *slot = Some(outcome.clone());
            }
            inflight.done.notify_waiters();
            lead.completed = true;
            return outcome;
        }
        let notified = inflight.done.notified();
        tokio::pin!(notified);
        notified.as_mut().enable();
        if let Some(shared) = inflight.result.lock().ok().and_then(|s| s.clone()) {
            return shared;
        }
        notified.await;
        if let Some(shared) = inflight.result.lock().ok().and_then(|s| s.clone()) {
            return shared;
        }
    }
}

async fn perform_required_fetch_and_resolve(base_repo: &Path) -> Result<ResolvedBase, PoolError> {
    #[cfg(test)]
    {
        *lock_unpoisoned(fetch_perform_counts())
            .entry(fetch_coordinator_key(base_repo))
            .or_insert(0) += 1;
    }
    let mut last_error = GitCommandError::from(GitRunError::Failed);
    let mut refetch = false;
    for attempt in 1..=GIT_FETCH_ATTEMPTS {
        match confirm_origin_default_once(base_repo, refetch).await {
            Ok(resolved) => return Ok(resolved),
            Err(ConfirmError::Git(err)) => last_error = err,
            Err(ConfirmError::Pool(err)) => return Err(err),
        }
        if matches!(last_error.kind, GitRunError::Auth | GitRunError::NotFound) {
            break;
        }
        refetch |= last_error.kind == GitRunError::MissingDeltaBase;
        if attempt < GIT_FETCH_ATTEMPTS {
            let step = if matches!(last_error.kind, GitRunError::Network | GitRunError::Timeout) {
                3_000
            } else {
                400
            };
            tokio::time::sleep(Duration::from_millis(step * u64::from(attempt))).await;
        }
    }
    Err(required_fetch_error(
        last_error,
        space_scoped_git_capability(),
    ))
}

pub(super) fn required_fetch_error(error: GitCommandError, space_scoped: bool) -> PoolError {
    let detail = error.as_str();
    if space_scoped && matches!(error.kind, GitRunError::Auth | GitRunError::NotFound) {
        return E::FetchRequiredFailed.err(format!(
            "repository_access_unavailable: GitHub refused the Space's credential ({detail})"
        ));
    }
    E::FetchRequiredFailed.err(format!("required origin fetch failed ({detail})"))
}

pub(super) enum ConfirmError {
    Git(GitCommandError),
    Pool(PoolError),
}

pub(super) async fn confirm_origin_default_once(
    base_repo: &Path,
    refetch: bool,
) -> Result<ResolvedBase, ConfirmError> {
    let advertised = GitRepo(base_repo)
        .run(
            &["ls-remote", "--symref", "origin", "HEAD"],
            GIT_FETCH_TIMEOUT,
        )
        .await
        .map_err(ConfirmError::Git)?;
    let confirmed_at = now_rfc3339();
    let (branch, oid) = parse_ls_remote_head(&advertised).ok_or_else(|| {
        ConfirmError::Pool(E::BaseRefUnresolved.err("origin advertises no default branch commit"))
    })?;
    materialize_advertised_default(base_repo, &branch, &oid, confirmed_at, refetch).await
}

pub(super) async fn materialize_advertised_default(
    base_repo: &Path,
    branch: &str,
    advertised_oid: &str,
    mut confirmed_at: String,
    refetch: bool,
) -> Result<ResolvedBase, ConfirmError> {
    let repo = GitRepo(base_repo);
    let tracking = format!("refs/remotes/origin/{branch}");
    let tracking_commit = format!("{tracking}^{{commit}}");
    let held = repo
        .local(&["rev-parse", "--verify", "--quiet", &tracking_commit])
        .await
        .ok();
    let prev_default = repo
        .local(&["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"])
        .await
        .ok();
    if refetch || held.as_deref() != Some(advertised_oid) {
        let refspec = format!("+refs/heads/{branch}:{tracking}");
        let mut args = vec!["fetch", "--no-tags"];
        if refetch {
            args.extend(["--refetch", "--no-auto-maintenance"]);
        }
        args.extend(["origin", &refspec]);
        repo.run(&args, GIT_FETCH_TIMEOUT)
            .await
            .map_err(ConfirmError::Git)?;
        confirmed_at = now_rfc3339();
    }
    let oid = repo
        .local(&["rev-parse", "--verify", &tracking_commit])
        .await
        .map_err(|_| {
            ConfirmError::Pool(
                E::BaseRefUnresolved.err(format!("could not resolve origin/{branch}")),
            )
        })?;
    let history_rewritten = if prev_default.as_deref() == Some(tracking.as_str()) {
        match held.as_deref() {
            Some(prev) => proven_ancestor(base_repo, prev, &oid).await.map(|a| !a),
            None => None,
        }
    } else {
        None
    };
    let _ = repo
        .local(&["symbolic-ref", "refs/remotes/origin/HEAD", &tracking])
        .await;
    Ok(ResolvedBase {
        base_ref: format!("origin/{branch}"),
        oid,
        confirmed_at,
        history_rewritten,
    })
}

pub(super) async fn proven_ancestor(repo_path: &Path, base: &str, tip: &str) -> Option<bool> {
    let repo = GitRepo(repo_path);
    if repo
        .local(&["rev-parse", "--is-shallow-repository"])
        .await
        .ok()?
        .trim()
        != "false"
    {
        return None;
    }
    for oid in [base, tip] {
        repo.local(&["cat-file", "-e", &format!("{oid}^{{commit}}")])
            .await
            .ok()?;
    }
    match repo
        .output(
            &["merge-base", "--is-ancestor", base, tip],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        .ok()?
        .status
        .code()
    {
        Some(0) => Some(true),
        Some(1) => Some(false),
        _ => None,
    }
}

// --- linked worktree creation, reset, snapshot ---

pub(super) async fn add_linked_worktree(
    base_repo: &Path,
    path: &Path,
    target_ref: &str,
    label: &str,
) -> Result<(), PoolError> {
    let p = path.display().to_string();
    GitRepo(base_repo)
        .run(
            &[
                "-c",
                "worktree.useRelativePaths=false",
                "worktree",
                "add",
                "--detach",
                &p,
                target_ref,
            ],
            GIT_WORKTREE_ADD_TIMEOUT,
        )
        .await
        .map_err(|e| {
            E::WorktreeCreateFailed.err(format!("{label} worktree add failed ({})", e.as_str()))
        })?;
    if !path.join(".git").is_file() {
        return Err(
            E::WorktreeCreateFailed.err(format!("{label} did not produce linked .git file"))
        );
    }
    set_dir_owner_private(path)
}

pub(super) async fn create_linked_slot_required_fetch(
    base_repo: &Path,
    path: &Path,
    fetched: &ResolvedBase,
) -> Result<(String, String), PoolError> {
    add_linked_worktree(base_repo, path, &fetched.base_ref, "git").await?;
    GitRepo(path)
        .mutate(&["reset", "--hard", &fetched.oid])
        .await
        .map_err(|e| {
            E::WorktreeCreateFailed.err(format!("post-add reset failed ({})", e.as_str()))
        })?;
    verify_tree_at_oid(path, &fetched.oid).await?;
    Ok((fetched.base_ref.clone(), fetched.oid.clone()))
}

pub(super) async fn prepare_fresh_tree(
    path: &Path,
    slot_id: &str,
    fetched: &ResolvedBase,
) -> Result<(String, String), PoolError> {
    snapshot_if_needed(path, slot_id).await?;
    let repo = GitRepo(path);
    let oid = fetched.oid.as_str();
    repo.mutate(&["checkout", "--detach", oid])
        .await
        .pool_err(E::ResetFailed, "checkout detach failed")?;
    repo.mutate(&["reset", "--hard", oid])
        .await
        .pool_err(E::ResetFailed, "reset --hard failed")?;
    repo.mutate(&["clean", "-ffd"])
        .await
        .pool_err(E::ResetFailed, "git clean failed")?;
    verify_tree_at_oid(path, oid).await?;
    Ok((fetched.base_ref.clone(), fetched.oid.clone()))
}

#[derive(Debug, Clone, Copy, Default)]
pub(super) struct SnapshotOutcome {
    pub(super) dirty_commit: bool,
}

pub(super) async fn snapshot_if_needed(
    path: &Path,
    slot_id: &str,
) -> Result<SnapshotOutcome, PoolError> {
    let repo = GitRepo(path);
    let dirty = !status_porcelain_all(path, E::Io).await?.is_empty();
    let unpushed = repo
        .unpushed_count()
        .await
        .pool_err(E::SnapshotCommitFailed, "rev-list unpushed count failed")?;
    if !dirty && unpushed == 0 {
        return Ok(SnapshotOutcome::default());
    }
    if dirty {
        repo.mutate(&["add", "-A"])
            .await
            .pool_err(E::SnapshotCommitFailed, "git add failed")?;
        let diff_args = [
            "diff",
            "--cached",
            "--diff-filter=A",
            "--raw",
            "--no-abbrev",
            "-z",
        ];
        let raw = repo
            .local(&diff_args)
            .await
            .pool_err(E::SnapshotCommitFailed, "staged entry inspection failed")?;
        if raw.split('\0').any(|r| r.starts_with(":000000 160000 ")) {
            return Err(E::SnapshotCommitFailed.err("untracked nested repository"));
        }
        repo.snapshot_commit("xmatrix: repo pool snapshot before return", false)
            .await
            .pool_err(E::SnapshotCommitFailed, "snapshot commit failed")?;
    }
    let snap_ref = format!(
        "refs/xmatrix/snapshot/{slot_id}/{}",
        uuid::Uuid::new_v4().simple()
    );
    repo.update_ref(&snap_ref, "HEAD")
        .await
        .pool_err(E::SnapshotRefFailed, "snapshot update-ref failed")?;
    Ok(SnapshotOutcome {
        dirty_commit: dirty,
    })
}

async fn verify_tree_at_oid(path: &Path, expected_oid: &str) -> Result<(), PoolError> {
    let repo = GitRepo(path);
    if repo
        .local(&["rev-parse", "HEAD"])
        .await
        .pool_err(E::VerifyFailed, "rev-parse HEAD failed")?
        != expected_oid
    {
        return Err(E::VerifyFailed.err("HEAD does not equal fetched base oid"));
    }
    if repo.local(&["symbolic-ref", "-q", "HEAD"]).await.is_ok() {
        return Err(E::VerifyFailed.err("HEAD is not detached"));
    }
    if !status_porcelain_all(path, E::VerifyFailed)
        .await?
        .is_empty()
    {
        return Err(E::VerifyFailed.err("non-ignored worktree delta remains after reset/clean"));
    }
    Ok(())
}

async fn status_porcelain_all(path: &Path, code: PoolErrorCode) -> Result<String, PoolError> {
    let args = [
        "-c",
        "status.showUntrackedFiles=all",
        "status",
        "--porcelain=v1",
        "-uall",
    ];
    GitRepo(path)
        .local(&args)
        .await
        .pool_err(code, "status with all untracked files failed")
}

// --- ownership, admin pointer, locks, pinned base ---

pub(super) async fn verify_base_matches_identity(
    base_repo: &Path,
    identity: &CanonicalRepoIdentity,
) -> Result<(), PoolError> {
    let origin = GitRepo(base_repo)
        .local(&["config", "--get", "remote.origin.url"])
        .await
        .pool_err(E::RemoteMismatch, "base has no origin remote")?;
    if canonical_repo_identity(&origin)?.as_str() != identity.as_str() {
        return Err(E::RemoteMismatch.err("base remote identity does not match pool"));
    }
    Ok(())
}

pub(super) async fn verify_worktree_belongs_to_base(
    base_repo: &Path,
    wt: &Path,
) -> Result<(), PoolError> {
    if !wt.join(".git").is_file() {
        return Err(E::WorktreeMissing.err("slot is not a linked git worktree"));
    }
    resolve_validated_worktree_admin(base_repo, wt).await?;
    Ok(())
}

async fn canonical_common_dir(
    repo: &Path,
    code: PoolErrorCode,
    label: &str,
) -> Result<PathBuf, PoolError> {
    let raw = GitRepo(repo)
        .common_dir()
        .await
        .pool_err(code, format!("{label} common-dir"))?;
    canonicalize_stripped(
        Path::new(raw.trim()),
        code,
        &format!("canonicalize {label} common-dir"),
    )
}

pub(super) async fn resolve_validated_worktree_admin(
    base_repo: &Path,
    wt: &Path,
) -> Result<PathBuf, PoolError> {
    let admin_ptr = read_linked_worktree_admin_pointer(wt)?;
    let base_c = canonical_common_dir(base_repo, E::VerifyFailed, "base").await?;
    if base_c != canonical_common_dir(wt, E::VerifyFailed, "slot").await? {
        return Err(E::VerifyFailed.err("slot git common-dir does not belong to pool base"));
    }

    let admin_path = PathBuf::from(
        GitRepo(wt)
            .local(&["rev-parse", "--absolute-git-dir"])
            .await
            .pool_err(E::VerifyFailed, "resolve worktree admin dir")?
            .trim(),
    );
    reject_path_components(&admin_path)?;

    let worktrees_root = base_c.join("worktrees");
    if !worktrees_root.is_dir() {
        return Err(E::VerifyFailed.err("base worktrees admin root missing"));
    }
    reject_reparse(&worktrees_root)?;
    let canon = |p: &Path, msg| canonicalize_stripped(p, E::VerifyFailed, msg);
    let wt_root_c = canon(&worktrees_root, "canonicalize worktrees")?;

    let ptr_meta =
        std::fs::symlink_metadata(&admin_ptr).pool_err(E::VerifyFailed, "stat admin pointer")?;
    if ptr_meta.file_type().is_symlink() {
        return Err(E::PathEscape.err("worktree admin dir is a symlink"));
    }
    reject_reparse(&admin_ptr)?;

    let git_admin_c = canon(&admin_path, "canonicalize git admin")?;
    let admin_c = canon(&admin_ptr, "canonicalize admin ptr")?;
    if !paths_equal_platform(&git_admin_c, &admin_c) {
        return Err(E::VerifyFailed.err("worktree admin pointer disagrees with git"));
    }
    if !path_is_within(&wt_root_c, &admin_c) {
        return Err(E::PathEscape.err("worktree admin dir escaped base worktrees root"));
    }
    let parent = admin_c
        .parent()
        .pool_err(E::VerifyFailed, "worktree admin dir has no parent")?;
    let parent_s = strip_extended_length_prefix(parent.to_path_buf());
    if !paths_equal_platform(&parent_s, &wt_root_c) {
        return Err(E::VerifyFailed.err("worktree admin dir is not a direct worktrees child"));
    }
    reject_reparse(&admin_c)?;
    Ok(admin_c)
}

pub(super) fn read_linked_worktree_admin_pointer(wt: &Path) -> Result<PathBuf, PoolError> {
    let raw = read_bounded_regular_file(
        &wt.join(".git"),
        MAX_GITDIR_POINTER_BYTES,
        E::VerifyFailed,
        E::VerifyFailed,
        "linked worktree .git file",
        false,
    )?
    .pool_err(E::WorktreeMissing, "linked worktree .git file missing")?;
    let line = std::str::from_utf8(&raw)
        .pool_err(E::VerifyFailed, "linked worktree .git file is not utf-8")?
        .trim_end_matches(['\r', '\n']);
    if line.contains(['\r', '\n']) {
        return Err(E::VerifyFailed.err("linked worktree .git file has extra lines"));
    }
    let val = line
        .strip_prefix("gitdir: ")
        .filter(|v| !v.is_empty() && !v.chars().any(char::is_control))
        .pool_err(E::VerifyFailed, "linked worktree .git pointer invalid")?;
    let p = PathBuf::from(val);
    let path = if p.is_absolute() { p } else { wt.join(p) };
    reject_path_components(&path)?;
    Ok(path)
}

fn git_dropped_linked_worktree(wt: &Path) -> bool {
    read_linked_worktree_admin_pointer(wt).is_ok_and(|admin| {
        admin.parent().is_some_and(|w| {
            w.file_name().and_then(|n| n.to_str()) == Some("worktrees")
                && !admin.exists()
                && w.parent().is_some_and(Path::is_dir)
        })
    })
}

pub(super) fn is_formal_linked_worktree(wt: &Path) -> bool {
    wt.join(".git").is_file() && !git_dropped_linked_worktree(wt)
}

pub(super) fn pool_worktree_lock_reason(layout: &RepoPoolLayout, slot_id: &SlotId) -> String {
    format!(
        "{WORKTREE_LOCK_REASON_PREFIX}{}/{}",
        layout.repo_key().as_str(),
        slot_id.as_str()
    )
}

fn read_lock_reason_in_admin(admin: &Path) -> Result<Option<String>, PoolError> {
    let Some(raw) = read_bounded_regular_file(
        &admin.join("locked"),
        MAX_LOCK_REASON_BYTES,
        E::Io,
        E::VerifyFailed,
        "worktree lock reason",
        false,
    )?
    else {
        return Ok(None);
    };
    Ok(Some(String::from_utf8_lossy(&raw).trim().to_string()))
}

pub(super) async fn read_worktree_lock_reason(
    base: &Path,
    wt: &Path,
) -> Result<Option<String>, PoolError> {
    read_lock_reason_in_admin(&resolve_validated_worktree_admin(base, wt).await?)
}

pub(super) async fn lock_pool_worktree(
    base: &Path,
    wt: &Path,
    layout: &RepoPoolLayout,
    slot_id: &SlotId,
) -> Result<(), PoolError> {
    let p = wt.display().to_string();
    let reason = pool_worktree_lock_reason(layout, slot_id);
    GitRepo(base)
        .local(&["worktree", "lock", "--reason", &reason, &p])
        .await
        .map_err(|e| {
            E::WorktreeLockFailed.err(format!("git worktree lock failed ({})", e.as_str()))
        })?;
    let got = read_worktree_lock_reason(base, wt)
        .await?
        .pool_err(E::WorktreeLockFailed, "worktree lock missing after lock")?;
    if got != reason {
        return Err(E::WorktreeLockFailed.err("worktree lock reason mismatch after lock"));
    }
    Ok(())
}

pub(super) async fn verify_pool_worktree_ownership(
    layout: &RepoPoolLayout,
    base: &Path,
    wt: &Path,
    slot_id: &SlotId,
) -> Result<(), PoolError> {
    ensure_path_inside_layout(layout, wt)?;
    let admin = resolve_validated_worktree_admin(base, wt).await?;
    let expected = pool_worktree_lock_reason(layout, slot_id);
    match read_lock_reason_in_admin(&admin)? {
        Some(reason) if reason == expected => Ok(()),
        Some(_) => Err(E::ForeignWorktreeLock.err("foreign worktree lock reason")),
        None => Err(E::ForeignWorktreeLock.err("missing pool worktree lock")),
    }
}

pub(super) async fn registered_base_repo_for_worktree(wt: &Path) -> Result<PathBuf, PoolError> {
    let common = canonical_common_dir(wt, E::ManifestMismatch, "worktree").await?;
    if common.file_name().and_then(|v| v.to_str()) != Some(".git") {
        return Err(E::ManifestMismatch.err("common-dir is not a checkout .git directory"));
    }
    let base = common
        .parent()
        .pool_err(E::ManifestMismatch, "common-dir has no parent")?;
    if !base.is_dir() {
        return Err(E::ManifestMismatch.err("pool worktree base checkout is missing"));
    }
    Ok(base.to_path_buf())
}

pub(super) fn canonicalize_pool_base_path(base: &Path) -> Result<PathBuf, PoolError> {
    if !base.is_absolute() {
        return Err(E::PathEscape.err("pool base must be absolute"));
    }
    reject_path_components(base)?;
    canonicalize_stripped(base, E::VerifyFailed, "canonicalize pool base failed")
}

pub(super) fn peek_pinned_base_repo(layout: &RepoPoolLayout) -> Option<PathBuf> {
    let path = PathBuf::from(
        load_manifest_at(layout.pool_root())
            .ok()
            .flatten()?
            .base_repo_path?,
    );
    (path.is_absolute() && path.exists()).then_some(path)
}

pub(super) fn fetch_repo_for_pool(layout: &RepoPoolLayout, provided: &Path) -> PathBuf {
    peek_pinned_base_repo(layout).unwrap_or_else(|| provided.to_path_buf())
}

pub(super) async fn resolve_pinned_pool_base(
    manifest: &mut RepoPoolManifest,
    provided: &Path,
    identity: &CanonicalRepoIdentity,
) -> Result<PathBuf, PoolError> {
    let provided_c = canonicalize_pool_base_path(provided)?;
    if let Some(pinned) = manifest.base_repo_path.as_deref()
        && Path::new(pinned).exists()
    {
        let pinned_c = canonicalize_pool_base_path(Path::new(pinned))?;
        if !paths_equal_platform(&pinned_c, &provided_c) {
            verify_base_matches_identity(&pinned_c, identity).await?;
        }
        return Ok(pinned_c);
    }
    manifest.base_repo_path = Some(provided_c.display().to_string());
    Ok(provided_c)
}

// --- safe cleanup & transaction-coupled helpers ---

impl ManifestTx<'_> {
    pub(super) async fn verify_base_and_slot(
        &self,
        base_repo: &Path,
        slot_id: &SlotId,
        path: &Path,
    ) -> Result<(), PoolError> {
        let identity = canonical_repo_identity(&self.manifest.canonical_repo_identity)?;
        verify_base_matches_identity(base_repo, &identity).await?;
        verify_pool_worktree_ownership(self.layout, base_repo, path, slot_id).await
    }

    pub(super) async fn readmit_quarantined(&mut self, base_repo: &Path) -> Result<(), PoolError> {
        let ids: Vec<String> = self
            .manifest
            .slots
            .iter()
            .filter(|(_, s)| {
                s.state == SlotState::Quarantined
                    && s.quarantine_code == Some(E::VerifyFailed)
                    && s.last_base_ref.is_some()
                    && s.last_base_oid.is_some()
            })
            .map(|(id, _)| id.clone())
            .collect();
        let mut changed = false;
        for id in ids {
            let (parsed, path) = self.layout.parse_slot_path(&id)?;
            if !path.join(".git").is_file()
                || verify_pool_worktree_ownership(self.layout, base_repo, &path, &parsed)
                    .await
                    .is_err()
            {
                continue;
            }
            self.manifest.bindings.retain(|b| b.slot_id != id);
            if let Some(slot) = self.manifest.slots.get_mut(&id) {
                slot.transition(SlotState::Available, None, None);
                slot.last_returned_binding = None;
            }
            changed = true;
        }
        if changed {
            self.save()?;
        }
        Ok(())
    }

    pub(super) async fn discard_broken_idle(
        &mut self,
        base_repo: &Path,
        slot_id: &SlotId,
        path: &Path,
    ) -> Result<(), PoolError> {
        match remove_leftover_idle_slot_directory(self.layout, base_repo, path).await {
            Ok(()) => self.manifest.drop_slot(slot_id.as_str()),
            Err(err) => self.manifest.quarantine(slot_id.as_str(), err.code),
        }
        self.save()
    }

    pub(super) async fn discard_foreign_parent_idle(
        &mut self,
        base_repo: &Path,
        slot_id: &SlotId,
        path: &Path,
    ) -> Result<bool, PoolError> {
        let Ok(foreign) = registered_base_repo_for_worktree(path).await else {
            return Ok(false);
        };
        let Ok(foreign_c) = canonicalize_pool_base_path(&foreign) else {
            return Ok(false);
        };
        if paths_equal_platform(&foreign_c, &canonicalize_pool_base_path(base_repo)?) {
            return Ok(false);
        }
        let repo = GitRepo(&foreign);
        let _ = repo.worktree_unlock(path).await;
        let _ = repo.worktree_remove(path, true).await;
        if is_formal_linked_worktree(path) {
            return Ok(false);
        }
        self.discard_broken_idle(base_repo, slot_id, path).await?;
        Ok(true)
    }
}

pub(super) async fn remove_leftover_idle_slot_directory(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    wt: &Path,
) -> Result<(), PoolError> {
    ensure_path_inside_layout(layout, wt)?;
    let _ = GitRepo(base_repo).local(&["worktree", "prune"]).await;
    if !wt.exists() {
        return Ok(());
    }
    let meta = std::fs::symlink_metadata(wt).pool_err(E::Io, "stat leftover idle slot failed")?;
    if meta.file_type().is_symlink() || !meta.is_dir() {
        return Err(E::PathEscape.err("leftover slot is symlink or non-directory"));
    }
    reject_reparse(wt)?;
    if is_formal_linked_worktree(wt) {
        return Err(
            E::WorktreeCleanupFailed.err("refusing leftover delete of formal linked worktree")
        );
    }
    let mut last_err = None;
    for attempt in 1..=LEFTOVER_REMOVE_ATTEMPTS {
        match std::fs::remove_dir_all(wt) {
            Ok(()) => return Ok(()),
            Err(_) if !wt.exists() => return Ok(()),
            Err(e) => last_err = Some(e),
        }
        if attempt < LEFTOVER_REMOVE_ATTEMPTS {
            tokio::time::sleep(LEFTOVER_REMOVE_BACKOFF * attempt).await;
        }
    }
    let kind = last_err.map_or_else(|| "unknown".into(), |e| e.kind().to_string());
    Err(E::WorktreeCleanupFailed.err(format!(
        "failed to remove leftover slot {} after {LEFTOVER_REMOVE_ATTEMPTS} attempts ({kind})",
        wt.display()
    )))
}

pub(super) async fn try_safe_remove_created_worktree(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    wt: &Path,
    slot_id: &SlotId,
) -> Result<(), PoolError> {
    if !wt.exists() {
        return Ok(());
    }
    ensure_path_inside_layout(layout, wt)?;
    if !wt.join(".git").is_file() {
        return Err(E::WorktreeCleanupFailed.err("incomplete worktree left without linked .git"));
    }
    let admin = resolve_validated_worktree_admin(base_repo, wt).await?;
    let expected = pool_worktree_lock_reason(layout, slot_id);
    let mut unlocked = false;
    if let Some(reason) = read_lock_reason_in_admin(&admin)? {
        if reason != expected {
            return Err(E::ForeignWorktreeLock.err("refusing cleanup under foreign worktree lock"));
        }
        #[cfg(test)]
        if TEST_FAIL_WORKTREE_UNLOCK.with(|c| c.get()) {
            return Err(E::WorktreeCleanupFailed.err("injected worktree unlock failure"));
        }
        GitRepo(base_repo)
            .worktree_unlock(wt)
            .await
            .pool_err(E::WorktreeCleanupFailed, "git worktree unlock failed")?;
        unlocked = true;
    }
    #[cfg(test)]
    if TEST_FAIL_WORKTREE_REMOVE.with(|c| c.get()) {
        if unlocked {
            lock_pool_worktree(base_repo, wt, layout, slot_id).await?;
        }
        return Err(E::WorktreeCleanupFailed.err("injected worktree remove failure"));
    }
    #[cfg(test)]
    let injected_unregister = TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE.with(|c| c.get());
    #[cfg(not(test))]
    let injected_unregister = false;
    let removed = if injected_unregister {
        std::fs::remove_dir_all(&admin).pool_err(E::Io, "injected unregister failed")?;
        false
    } else {
        GitRepo(base_repo).worktree_remove(wt, true).await.is_ok()
    };
    if !removed {
        if git_dropped_linked_worktree(wt) {
            return remove_leftover_idle_slot_directory(layout, base_repo, wt).await;
        }
        if unlocked {
            lock_pool_worktree(base_repo, wt, layout, slot_id)
                .await
                .pool_err(
                    E::WorktreeCleanupFailed,
                    "worktree remove and owned lock restore failed",
                )?;
        }
        return Err(E::WorktreeCleanupFailed.err("git worktree remove failed"));
    }
    Ok(())
}

pub(super) async fn finalize_create_failure(
    layout: &RepoPoolLayout,
    manifest: &mut RepoPoolManifest,
    base_repo: &Path,
    path: &Path,
    slot_id: &SlotId,
    primary: PoolError,
) -> Result<LeaseResult, PoolError> {
    let returned = match try_safe_remove_created_worktree(layout, base_repo, path, slot_id).await {
        Ok(()) => primary,
        Err(err) if matches!(err.code, E::ForeignWorktreeLock | E::WorktreeCleanupFailed) => err,
        Err(err) => E::WorktreeCleanupFailed.err(format!("cleanup failed ({})", err.code.as_str())),
    };
    manifest.quarantine(slot_id.as_str(), returned.code);
    save_manifest_at(layout.pool_root(), manifest)?;
    Err(returned)
}
