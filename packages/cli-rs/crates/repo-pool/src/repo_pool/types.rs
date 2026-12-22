//! Core repo-pool data types, error codes, layout resolution, and canonical
//! repository identity parsing.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use xmatrix_cli_core::hex::sha256_hex;
use xmatrix_cli_core::instant::now_utc_rfc3339_or_epoch as now_rfc3339;

use super::baseline::RepositoryBaseline;
use super::rehydrate::load_rehydrate_records;
use super::store::{
    canonicalize_stripped, claim_compact_pool, create_component_dir_checked,
    ensure_path_inside_layout, load_manifest_at, reject_path_components, set_dir_owner_private,
    validate_compact_pool_key, validate_dir_within_root,
};
use crate::git::{sanitize_detail, str_enum};
use PoolErrorCode as E;

pub(super) const MANIFEST_VERSION: u8 = 1;
pub(super) const COMPACT_MANIFEST_VERSION: u8 = 2;
pub(super) const MANIFEST_FILE: &str = "pool.json";
pub(super) const SLOTS_DIR: &str = "slots";
pub(super) const POOL_KEY_FILE: &str = "repo-key";
pub(super) const POOL_DIR_KEY_CHARS: usize = 8;
pub(super) const SLOT_DIR_CHARS: usize = 6;
pub(super) const MAX_MANIFEST_BYTES: usize = 1_048_576;
pub(super) const MAX_BINDINGS: usize = 512;
pub(super) const MAX_SLOTS: usize = 512;
pub(super) const MAX_ID_CHARS: usize = 256;

str_enum! {
    #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
    #[serde(rename_all = "snake_case")]
    pub enum PoolErrorCode {
        InvalidIdentity => "invalid_identity",
        InvalidKey => "invalid_key",
        InvalidSlotId => "invalid_slot_id",
        InvalidBinding => "invalid_binding",
        ManifestCorrupt => "manifest_corrupt",
        ManifestMismatch => "manifest_mismatch",
        PathEscape => "path_escape",
        RemoteMismatch => "remote_mismatch",
        FetchRequiredFailed => "fetch_required_failed",
        BaseRefUnresolved => "base_ref_unresolved",
        SnapshotCommitFailed => "snapshot_commit_failed",
        SnapshotRefFailed => "snapshot_ref_failed",
        ResetFailed => "reset_failed",
        VerifyFailed => "verify_failed",
        WorktreeCreateFailed => "worktree_create_failed",
        WorktreeMissing => "worktree_missing",
        ForeignWorktreeLock => "foreign_worktree_lock",
        WorktreeLockFailed => "worktree_lock_failed",
        WorktreeCleanupFailed => "worktree_cleanup_failed",
        IntermediateCrash => "intermediate_crash",
        Io => "io",
        Internal => "internal",
        DiskExhausted => "disk_exhausted",
    }
}

impl PoolErrorCode {
    pub(super) fn err(self, message: impl Into<String>) -> PoolError {
        PoolError::new(self, message)
    }
}

pub(super) trait PoolResultExt<T> {
    fn pool_err(self, code: PoolErrorCode, msg: impl Into<String>) -> Result<T, PoolError>;
}

impl<T, Err> PoolResultExt<T> for Result<T, Err> {
    fn pool_err(self, code: PoolErrorCode, msg: impl Into<String>) -> Result<T, PoolError> {
        self.map_err(|_| code.err(msg))
    }
}

impl<T> PoolResultExt<T> for Option<T> {
    fn pool_err(self, code: PoolErrorCode, msg: impl Into<String>) -> Result<T, PoolError> {
        self.ok_or_else(|| code.err(msg))
    }
}

#[derive(Debug, Clone)]
pub struct PoolError {
    pub code: PoolErrorCode,
    pub message: String,
}

impl PoolError {
    pub(super) fn new(code: PoolErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: sanitize_detail(&message.into()),
        }
    }
}

impl std::fmt::Display for PoolError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code.as_str(), self.message)
    }
}

macro_rules! str_newtype {
    ($($(#[$meta:meta])* pub struct $name:ident;)+) => {
        $(
            $(#[$meta])*
            #[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
            #[serde(transparent)]
            pub struct $name(String);
            impl $name {
                pub fn as_str(&self) -> &str {
                    &self.0
                }
            }
        )+
    };
}

str_newtype! {
    pub struct CanonicalRepoIdentity;
    pub struct RepoKeyId;
    #[derive(Hash)]
    pub struct SlotId;
}

pub(super) fn is_lowercase_hex(raw: &str, len: usize) -> bool {
    raw.len() == len
        && raw
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

impl RepoKeyId {
    pub(super) fn parse_hex64(raw: &str) -> Result<Self, PoolError> {
        is_lowercase_hex(raw, 64)
            .then(|| Self(raw.to_string()))
            .pool_err(E::InvalidKey, "repoKeyId must be 64 lowercase hex chars")
    }
}

impl SlotId {
    pub(super) fn parse(raw: &str) -> Result<Self, PoolError> {
        is_lowercase_hex(raw, 32)
            .then(|| Self(raw.to_string()))
            .pool_err(E::InvalidSlotId, "slotId must be 32 lowercase hex chars")
    }

    pub(super) fn generate() -> Self {
        Self(uuid::Uuid::new_v4().simple().to_string())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum SlotState {
    Available,
    Starting,
    Leased,
    Retained,
    Preparing,
    Returning,
    Quarantined,
}

impl SlotState {
    pub(super) fn is_active(self) -> bool {
        matches!(self, Self::Starting | Self::Leased | Self::Retained)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(deny_unknown_fields)]
pub(super) struct SlotRecord {
    pub(super) slot_id: String,
    pub(super) state: SlotState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) last_base_ref: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) last_base_oid: Option<String>,
    pub(super) updated_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) quarantine_code: Option<PoolErrorCode>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) spawn_claim_token: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) last_returned_binding: Option<BindingRecord>,
}

impl SlotRecord {
    pub(super) fn preparing(slot_id: &SlotId) -> Self {
        Self {
            slot_id: slot_id.as_str().to_string(),
            state: SlotState::Preparing,
            last_base_ref: None,
            last_base_oid: None,
            updated_at: now_rfc3339(),
            quarantine_code: None,
            spawn_claim_token: None,
            last_returned_binding: None,
        }
    }

    pub(super) fn transition(
        &mut self,
        state: SlotState,
        quarantine_code: Option<PoolErrorCode>,
        spawn_claim_token: Option<String>,
    ) {
        self.state = state;
        self.quarantine_code = quarantine_code;
        self.spawn_claim_token = spawn_claim_token;
        self.updated_at = now_rfc3339();
    }

    pub(super) fn set_base(&mut self, base_ref: String, base_oid: String) {
        self.last_base_ref = Some(base_ref);
        self.last_base_oid = Some(base_oid);
    }

    pub(super) fn base_pair(&self, msg: &str) -> Result<(String, String), PoolError> {
        match (&self.last_base_ref, &self.last_base_oid) {
            (Some(r), Some(o)) => Ok((r.clone(), o.clone())),
            _ => Err(E::ManifestCorrupt.err(msg)),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(deny_unknown_fields)]
pub(super) struct BindingRecord {
    pub(super) session_key: String,
    pub(super) instance_id: String,
    pub(super) run_id: String,
    pub(super) execution_key: String,
    pub(super) slot_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) state: Option<SlotState>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) spawn_claim_token: Option<String>,
}

macro_rules! impl_quad {
    ($($ty:ident),+) => {
        $(impl $ty {
            pub(super) fn quad(&self) -> [&str; 4] {
                [&self.session_key, &self.instance_id, &self.run_id, &self.execution_key]
            }
        })+
    };
}
impl_quad!(BindingRecord, BindingAuthority, LeaseRequest);

impl BindingRecord {
    pub(super) fn authority(&self) -> BindingAuthority {
        BindingAuthority::new(
            &self.session_key,
            &self.instance_id,
            &self.run_id,
            &self.execution_key,
            &self.slot_id,
        )
    }

    pub(super) fn for_lease(slot_id: &SlotId, r: &LeaseRequest) -> Self {
        Self {
            session_key: r.session_key.clone(),
            instance_id: r.instance_id.clone(),
            run_id: r.run_id.clone(),
            execution_key: r.execution_key.clone(),
            slot_id: slot_id.as_str().to_string(),
            state: None,
            spawn_claim_token: None,
        }
    }

    pub(super) fn matches_request(&self, r: &LeaseRequest) -> bool {
        self.quad() == r.quad()
    }

    pub(super) fn matches_authority(&self, a: &BindingAuthority) -> bool {
        self.quad() == a.quad() && self.slot_id == a.slot_id
    }

    pub(super) fn effective_state(&self, slot: &SlotRecord) -> SlotState {
        self.state.unwrap_or(slot.state)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(deny_unknown_fields)]
pub(super) struct RepoPoolManifest {
    pub(super) version: u8,
    pub(super) canonical_repo_identity: String,
    pub(super) repo_key_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) base_repo_path: Option<String>,
    pub(super) slots: BTreeMap<String, SlotRecord>,
    pub(super) bindings: Vec<BindingRecord>,
}

impl RepoPoolManifest {
    pub(super) fn empty(layout: &RepoPoolLayout, identity: &CanonicalRepoIdentity) -> Self {
        Self {
            version: layout.manifest_version(),
            canonical_repo_identity: identity.as_str().to_string(),
            repo_key_id: layout.repo_key().as_str().to_string(),
            base_repo_path: None,
            slots: BTreeMap::new(),
            bindings: Vec::new(),
        }
    }

    pub(super) fn slot(&self, id: &str) -> Result<&SlotRecord, PoolError> {
        self.slots
            .get(id)
            .pool_err(E::InvalidSlotId, "binding slot missing")
    }

    pub(super) fn slot_mut(&mut self, id: &str) -> Result<&mut SlotRecord, PoolError> {
        self.slots
            .get_mut(id)
            .pool_err(E::InvalidSlotId, "binding slot missing")
    }

    pub(super) fn find_binding(&self, req: &LeaseRequest) -> Result<&BindingRecord, PoolError> {
        self.bindings
            .iter()
            .find(|b| b.matches_request(req))
            .pool_err(E::InvalidBinding, "exact binding not found")
    }

    pub(super) fn find_authority_index(&self, a: &BindingAuthority) -> Result<usize, PoolError> {
        self.bindings
            .iter()
            .position(|b| b.matches_authority(a))
            .pool_err(E::InvalidBinding, "exact old binding not found")
    }

    pub(super) fn has_session(&self, session_key: &str) -> bool {
        self.bindings.iter().any(|b| b.session_key == session_key)
    }

    pub(super) fn bindings_for_slot<'a>(
        &'a self,
        slot_id: &'a str,
    ) -> impl Iterator<Item = &'a BindingRecord> {
        self.bindings.iter().filter(move |b| b.slot_id == slot_id)
    }

    pub(super) fn is_slot_bound(&self, slot_id: &str) -> bool {
        self.bindings_for_slot(slot_id).next().is_some()
    }

    pub(super) fn receipt_matches(&self, a: &BindingAuthority) -> bool {
        self.slots
            .get(&a.slot_id)
            .and_then(|s| s.last_returned_binding.as_ref())
            .is_some_and(|r| r.matches_authority(a))
    }

    pub(super) fn quarantine(&mut self, slot_id: &str, code: PoolErrorCode) {
        if let Some(slot) = self.slots.get_mut(slot_id) {
            slot.transition(SlotState::Quarantined, Some(code), None);
        }
    }

    pub(super) fn drop_slot(&mut self, slot_id: &str) {
        self.slots.remove(slot_id);
        self.bindings.retain(|b| b.slot_id != slot_id);
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BindingAuthority {
    pub session_key: String,
    pub instance_id: String,
    pub run_id: String,
    pub execution_key: String,
    pub slot_id: String,
}

impl BindingAuthority {
    pub fn new(
        session_key: &str,
        instance_id: &str,
        run_id: &str,
        execution_key: &str,
        slot_id: &str,
    ) -> Self {
        Self {
            session_key: session_key.to_string(),
            instance_id: instance_id.to_string(),
            run_id: run_id.to_string(),
            execution_key: execution_key.to_string(),
            slot_id: slot_id.to_string(),
        }
    }
}

#[derive(Debug, Clone, Eq, PartialEq)]
pub struct LeaseRequest {
    pub session_key: String,
    pub instance_id: String,
    pub run_id: String,
    pub execution_key: String,
}

impl LeaseRequest {
    pub(super) fn from_authority(a: &BindingAuthority) -> Self {
        Self {
            session_key: a.session_key.clone(),
            instance_id: a.instance_id.clone(),
            run_id: a.run_id.clone(),
            execution_key: a.execution_key.clone(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct LeaseResult {
    pub slot_id: SlotId,
    pub worktree_path: PathBuf,
    pub base_ref: String,
    pub reused_available: bool,
    pub spawn_claim_token: String,
    pub baseline: Option<RepositoryBaseline>,
}

impl LeaseResult {
    pub(super) fn starting(
        slot_id: SlotId,
        worktree_path: PathBuf,
        base_ref: String,
        spawn_claim_token: String,
    ) -> Self {
        Self {
            slot_id,
            worktree_path,
            base_ref,
            reused_available: false,
            spawn_claim_token,
            baseline: None,
        }
    }

    pub(super) fn with_baseline(mut self, reused: bool, baseline: RepositoryBaseline) -> Self {
        self.reused_available = reused;
        self.baseline = Some(baseline);
        self
    }
}

#[derive(Debug, Clone)]
pub struct RetainedLease {
    pub authority: BindingAuthority,
    pub canonical_repo_identity: String,
}

// --- trusted layout ---

#[derive(Debug, Clone, Copy)]
enum LegacyPoolUse<'a> {
    WhenPresent,
    Holding {
        sessions: &'a [&'a str],
        slot: Option<&'a str>,
    },
    Never,
}

#[derive(Debug, Clone)]
pub struct RepoPoolLayout {
    trusted_pools_root: PathBuf,
    repo_key: RepoKeyId,
    pool_root: PathBuf,
}

impl RepoPoolLayout {
    pub fn create(trusted_pools_root: &Path, repo_key: RepoKeyId) -> Result<Self, PoolError> {
        Self::resolve(trusted_pools_root, repo_key, LegacyPoolUse::WhenPresent)
    }

    pub fn from_persisted(trusted_pools_root: &Path, repo_key_id: &str) -> Result<Self, PoolError> {
        Self::create(trusted_pools_root, RepoKeyId::parse_hex64(repo_key_id)?)
    }

    pub fn for_session(
        trusted_pools_root: &Path,
        repo_key: RepoKeyId,
        session_keys: &[&str],
    ) -> Result<Self, PoolError> {
        let mode = LegacyPoolUse::Holding {
            sessions: session_keys,
            slot: None,
        };
        Self::resolve(trusted_pools_root, repo_key, mode)
    }

    pub fn for_new_sessions(
        trusted_pools_root: &Path,
        repo_key: RepoKeyId,
    ) -> Result<Self, PoolError> {
        Self::resolve(trusted_pools_root, repo_key, LegacyPoolUse::Never)
    }

    pub fn from_persisted_lease(
        trusted_pools_root: &Path,
        repo_key_id: &str,
        session_key: Option<&str>,
        slot_id: &str,
    ) -> Result<Self, PoolError> {
        let sessions: Vec<&str> = session_key.into_iter().collect();
        let mode = LegacyPoolUse::Holding {
            sessions: &sessions,
            slot: Some(slot_id),
        };
        Self::resolve(
            trusted_pools_root,
            RepoKeyId::parse_hex64(repo_key_id)?,
            mode,
        )
    }

    fn resolve(
        trusted_pools_root: &Path,
        repo_key: RepoKeyId,
        legacy_use: LegacyPoolUse<'_>,
    ) -> Result<Self, PoolError> {
        if !trusted_pools_root.is_absolute() {
            return Err(E::PathEscape.err("trusted pools root must be absolute"));
        }
        reject_path_components(trusted_pools_root)?;
        std::fs::create_dir_all(trusted_pools_root)
            .pool_err(E::Io, "create trusted pools root failed")?;
        set_dir_owner_private(trusted_pools_root)?;
        let trusted = canonicalize_stripped(
            trusted_pools_root,
            E::PathEscape,
            "canonicalize trusted root",
        )?;
        let legacy = trusted.join(repo_key.as_str());
        let compact = trusted.join(&repo_key.as_str()[..POOL_DIR_KEY_CHARS]);
        let pool_root = match std::fs::symlink_metadata(&legacy) {
            Ok(_) => match legacy_use {
                LegacyPoolUse::WhenPresent => legacy,
                LegacyPoolUse::Holding { sessions, slot }
                    if legacy_pool_holds(&trusted, &repo_key, &legacy, sessions, slot) =>
                {
                    legacy
                }
                _ => compact,
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => compact,
            Err(_) => return Err(E::Io.err("inspect legacy pool failed")),
        };
        create_component_dir_checked(&trusted, &pool_root)?;
        if pool_root.file_name().and_then(|n| n.to_str()) == Some(repo_key.as_str()) {
            create_component_dir_checked(&trusted, &pool_root.join(SLOTS_DIR))?;
        } else {
            claim_compact_pool(&pool_root, &repo_key)?;
        }
        Ok(Self {
            trusted_pools_root: trusted,
            repo_key,
            pool_root,
        })
    }

    pub(crate) fn pool_root(&self) -> &Path {
        &self.pool_root
    }
    pub(super) fn trusted_pools_root(&self) -> &Path {
        &self.trusted_pools_root
    }
    pub(super) fn repo_key(&self) -> &RepoKeyId {
        &self.repo_key
    }
    pub(super) fn is_compact(&self) -> bool {
        self.pool_root.file_name().and_then(|n| n.to_str()) != Some(self.repo_key.as_str())
    }
    pub(super) fn manifest_version(&self) -> u8 {
        if self.is_compact() {
            COMPACT_MANIFEST_VERSION
        } else {
            MANIFEST_VERSION
        }
    }
    pub(super) fn slots_root(&self) -> PathBuf {
        if self.is_compact() {
            self.pool_root.clone()
        } else {
            self.pool_root.join(SLOTS_DIR)
        }
    }
    pub(super) fn slot_component<'a>(&self, slot_id: &'a SlotId) -> &'a str {
        if self.is_compact() {
            &slot_id.as_str()[..SLOT_DIR_CHARS]
        } else {
            slot_id.as_str()
        }
    }
    pub(super) fn same_slot_component(&self, key: &str, component: &str) -> bool {
        if self.is_compact() {
            &key[..SLOT_DIR_CHARS] == component
        } else {
            key == component
        }
    }
    pub(super) fn slot_path_for_id(&self, slot_id: &str) -> Result<PathBuf, PoolError> {
        self.slot_path(&SlotId::parse(slot_id)?)
    }
    pub(super) fn slot_path(&self, slot_id: &SlotId) -> Result<PathBuf, PoolError> {
        let path = self.slots_root().join(self.slot_component(slot_id));
        ensure_path_inside_layout(self, &path)?;
        Ok(path)
    }
    pub(super) fn parse_slot_path(&self, raw: &str) -> Result<(SlotId, PathBuf), PoolError> {
        let id = SlotId::parse(raw)?;
        let path = self.slot_path(&id)?;
        Ok((id, path))
    }
    pub(super) fn assert_identity(
        &self,
        identity: &CanonicalRepoIdentity,
    ) -> Result<(), PoolError> {
        if repo_key_id(identity).as_str() != self.repo_key.as_str() {
            return Err(E::ManifestMismatch.err("layout repo key does not match identity"));
        }
        Ok(())
    }

    pub(super) fn revalidate_on_disk(&self) -> Result<(), PoolError> {
        if !self.trusted_pools_root.is_absolute() || !self.trusted_pools_root.exists() {
            return Err(E::PathEscape.err("trusted pools root missing or not absolute"));
        }
        let trusted_c = canonicalize_stripped(
            &self.trusted_pools_root,
            E::PathEscape,
            "canonicalize trusted root",
        )?;
        let name = self
            .pool_root
            .file_name()
            .and_then(|n| n.to_str())
            .filter(|n| {
                *n == self.repo_key.as_str() || *n == &self.repo_key.as_str()[..POOL_DIR_KEY_CHARS]
            })
            .pool_err(E::PathEscape, "invalid pool directory")?;
        let repo_dir = trusted_c.join(name);
        let slots_dir = if self.is_compact() {
            repo_dir.clone()
        } else {
            repo_dir.join(SLOTS_DIR)
        };
        let expected_pool = validate_dir_within_root(&trusted_c, &repo_dir, "pool component")?;
        validate_dir_within_root(&trusted_c, &slots_dir, "pool component")?;
        if canonicalize_stripped(&self.pool_root, E::PathEscape, "canonicalize pool_root")?
            != expected_pool
        {
            return Err(E::PathEscape.err("pool_root no longer matches layout identity"));
        }
        if self.is_compact() {
            validate_compact_pool_key(&repo_dir, &self.repo_key)?;
        }
        Ok(())
    }
}

fn legacy_pool_holds(
    trusted: &Path,
    repo_key: &RepoKeyId,
    legacy: &Path,
    sessions: &[&str],
    slot_id: Option<&str>,
) -> bool {
    let held = |k: &str| sessions.contains(&k);
    match load_manifest_at(legacy) {
        Ok(Some(m))
            if slot_id.is_some_and(|s| m.slots.contains_key(s))
                || m.bindings.iter().any(|b| held(&b.session_key)) =>
        {
            return true;
        }
        Ok(_) => {}
        Err(_) => return true,
    }
    let layout = RepoPoolLayout {
        trusted_pools_root: trusted.to_path_buf(),
        repo_key: repo_key.clone(),
        pool_root: legacy.to_path_buf(),
    };
    load_rehydrate_records(&layout).map_or(true, |rs| rs.iter().any(|r| held(&r.session_key)))
}

pub fn default_repo_pools_root() -> Result<PathBuf, PoolError> {
    let root = xmatrix_cli_core::config::config_dir();
    root.is_absolute()
        .then(|| root.join("repo-pools"))
        .pool_err(
            E::PathEscape,
            "repo pool requires an absolute local config root",
        )
}

// --- canonical repository identity ---

pub fn canonical_repo_identity(input: &str) -> Result<CanonicalRepoIdentity, PoolError> {
    let s = input.trim();
    if s.is_empty() || s.contains(char::is_whitespace) {
        return Err(E::InvalidIdentity.err("empty or whitespace repo reference"));
    }
    if looks_like_local_path(s) {
        return Err(E::InvalidIdentity.err("local path is not a remote repo identity"));
    }
    if let Some(id) = parse_scheme_url_identity(s)? {
        return Ok(CanonicalRepoIdentity(id));
    }
    if let Some(id) = parse_host_path_identity(s) {
        return Ok(CanonicalRepoIdentity(id));
    }
    if let Some(id) = parse_scp_identity(s)? {
        return Ok(CanonicalRepoIdentity(id));
    }
    let trimmed = strip_optional_dot_git(s);
    if trimmed.split('/').count() == 2 && trimmed.split('/').all(is_valid_gh_seg) {
        return Ok(CanonicalRepoIdentity(exact_github_owner_repo(trimmed)?));
    }
    Err(E::InvalidIdentity.err("unrecognized repo reference"))
}

pub fn repo_key_id(identity: &CanonicalRepoIdentity) -> RepoKeyId {
    RepoKeyId(sha256_hex(identity.as_str().as_bytes()))
}

fn looks_like_local_path(v: &str) -> bool {
    v.starts_with("file:")
        || v.starts_with('.')
        || v.starts_with('/')
        || v.starts_with('\\')
        || (v.len() >= 3
            && v.as_bytes()[0].is_ascii_alphabetic()
            && v.as_bytes()[1] == b':'
            && matches!(v.as_bytes()[2], b'\\' | b'/'))
}

fn is_valid_gh_seg(part: &str) -> bool {
    !part.is_empty()
        && part
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn exact_github_owner_repo(path: &str) -> Result<String, PoolError> {
    let parts: Vec<_> = path.split('/').collect();
    if parts.len() != 2 || !parts.iter().all(|p| is_valid_gh_seg(p)) {
        return Err(E::InvalidIdentity.err("github path must be valid owner/repo"));
    }
    Ok(format!(
        "github.com/{}/{}",
        parts[0].to_ascii_lowercase(),
        parts[1].to_ascii_lowercase()
    ))
}

fn format_canonical_host_identity(
    scheme: &str,
    host_lower: &str,
    port: Option<u16>,
    default_port: u16,
    path: &str,
) -> Result<String, PoolError> {
    if host_lower == "github.com" && port.is_none_or(|v| v == default_port) {
        return exact_github_owner_repo(path);
    }
    let authority = format_host_port(host_lower, port);
    let bare = host_lower
        .strip_prefix('[')
        .and_then(|h| h.strip_suffix(']'))
        .unwrap_or(host_lower);
    if port.is_some() || (!bare.contains('.') && !bare.contains(':')) {
        Ok(format!("{scheme}://{authority}/{path}"))
    } else {
        Ok(format!("{authority}/{path}"))
    }
}

fn parse_scheme_url_identity(input: &str) -> Result<Option<String>, PoolError> {
    let lower = input.to_ascii_lowercase();
    let is_ssh = if lower.starts_with("http://") || lower.starts_with("https://") {
        false
    } else if lower.starts_with("ssh://") {
        true
    } else {
        return Ok(None);
    };
    let url = url::Url::parse(input).pool_err(E::InvalidIdentity, "invalid repo URL")?;
    let host = url
        .host_str()
        .pool_err(E::InvalidIdentity, "url missing host")?;
    let path = strip_optional_dot_git(url.path().strip_prefix('/').unwrap_or(url.path()));
    if path.is_empty() {
        return Err(E::InvalidIdentity.err("url missing path"));
    }
    let host_lower = if is_ssh {
        host.to_ascii_lowercase()
    } else {
        normalize_scp_host(host)?
    };
    let default_port = match url.scheme() {
        "http" => 80,
        "ssh" => 22,
        _ => 443,
    };
    format_canonical_host_identity(url.scheme(), &host_lower, url.port(), default_port, path)
        .map(Some)
}

fn parse_scp_identity(input: &str) -> Result<Option<String>, PoolError> {
    if input.contains("://") {
        return Ok(None);
    }
    if input.contains(['?', '#']) {
        return Err(E::InvalidIdentity.err("scp-like repo path contains query/fragment"));
    }
    let Some(sep) = input.find("]:").map(|i| i + 1).or_else(|| input.find(':')) else {
        return Ok(None);
    };
    let (user_host, raw_path) = (&input[..sep], &input[sep + 1..]);
    if user_host.len() == 1 {
        return Ok(None);
    }
    let host = user_host.rsplit_once('@').map_or(user_host, |(_, h)| h);
    if host.is_empty() || host.contains(['/', '?', '#']) {
        return Ok(None);
    }
    if (host.starts_with('[') || host.ends_with(']'))
        && !(host.starts_with('[') && host.ends_with(']') && host[1..host.len() - 1].contains(':'))
    {
        return Err(E::InvalidIdentity.err("scp-like IPv6 host brackets invalid"));
    }
    let path = strip_optional_dot_git(raw_path);
    if path.is_empty() {
        return Err(E::InvalidIdentity.err("scp path empty"));
    }
    let host_lower = normalize_scp_host(host)?;
    format_canonical_host_identity("ssh", &host_lower, None, 22, path).map(Some)
}

fn parse_host_path_identity(input: &str) -> Option<String> {
    if input.contains(['?', '#']) {
        return None;
    }
    let (host_port, path) = strip_optional_dot_git(input).split_once('/')?;
    if host_port.is_empty() || path.is_empty() || host_port.contains('@') {
        return None;
    }
    if host_port.contains(':') && !(host_port.starts_with('[') && host_port.ends_with(']')) {
        return None;
    }
    let auth = url::Url::parse(&format!("ssh://{host_port}/")).ok()?;
    let host = auth.host_str()?;
    if !host.contains('.') && !host.contains(':') {
        return None;
    }
    let host_lower = host.to_ascii_lowercase();
    if host_lower == "github.com" && auth.port().is_none() {
        return exact_github_owner_repo(path).ok();
    }
    Some(format!(
        "{}/{path}",
        format_host_port(&host_lower, auth.port())
    ))
}

fn strip_optional_dot_git(value: &str) -> &str {
    let v = value.trim_end_matches('/');
    v.strip_suffix(".git").unwrap_or(v)
}

fn format_host_port(host: &str, port: Option<u16>) -> String {
    let wrapped = if host.contains(':') && !(host.starts_with('[') && host.ends_with(']')) {
        format!("[{host}]")
    } else {
        host.to_string()
    };
    port.map_or(wrapped.clone(), |p| format!("{wrapped}:{p}"))
}

fn normalize_scp_host(host: &str) -> Result<String, PoolError> {
    let url = url::Url::parse(&format!("https://{host}/"))
        .pool_err(E::InvalidIdentity, "invalid scp host")?;
    if url.port().is_some() {
        return Err(E::InvalidIdentity.err("scp-like host must not encode a URL port"));
    }
    url.host_str()
        .map(str::to_ascii_lowercase)
        .pool_err(E::InvalidIdentity, "scp host missing")
}
