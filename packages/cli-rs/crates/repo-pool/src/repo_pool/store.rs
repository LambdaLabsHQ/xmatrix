//! Pool locking (`LockedPool` / `ManifestTx` RAII), generic JSON pool-record
//! storage, manifest validation/reconciliation, path safety, and owner-private fs.

use std::collections::BTreeSet;
use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex as StdMutex, OnceLock};
use std::time::Duration;

use serde::{Serialize, de::DeserializeOwned};
use xmatrix_cli_core::fs::paths_equal_platform;

use super::lease::{validate_shared_binding, validate_shared_slot};
use super::rehydrate::load_rehydrate_records;
use super::types::{
    BindingAuthority, COMPACT_MANIFEST_VERSION, CanonicalRepoIdentity, LeaseRequest, MANIFEST_FILE,
    MANIFEST_VERSION, MAX_BINDINGS, MAX_ID_CHARS, MAX_MANIFEST_BYTES, MAX_SLOTS, POOL_KEY_FILE,
    PoolError, PoolErrorCode, PoolResultExt, RepoKeyId, RepoPoolLayout, RepoPoolManifest,
    SLOT_DIR_CHARS, SlotId, SlotRecord, SlotState, canonical_repo_identity, is_lowercase_hex,
    repo_key_id,
};
use crate::git::{PathCoordinators, lock_unpoisoned, path_coordinator};
use PoolErrorCode as E;

const POOL_LOCK_TIMEOUT: Duration = Duration::from_secs(180);

#[cfg(test)]
thread_local! {
    pub(super) static TEST_FAIL_MANIFEST_SAVE_ON_TICK: std::cell::Cell<u32> = const { std::cell::Cell::new(0) };
    pub(super) static TEST_MANIFEST_SAVE_TICK: std::cell::Cell<u32> = const { std::cell::Cell::new(0) };
    pub(super) static TEST_FAIL_WORKTREE_UNLOCK: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    pub(super) static TEST_FAIL_WORKTREE_REMOVE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    pub(super) static TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

// --- LockedPool & ManifestTx RAII ---

#[derive(Debug)]
pub(super) struct PoolGuard {
    _process_guard: tokio::sync::OwnedMutexGuard<()>,
}

impl PoolGuard {
    pub(super) async fn acquire(layout: &RepoPoolLayout) -> Result<Self, PoolError> {
        Self::acquire_timeout(layout, POOL_LOCK_TIMEOUT).await
    }

    pub(super) async fn acquire_timeout(
        layout: &RepoPoolLayout,
        timeout: Duration,
    ) -> Result<Self, PoolError> {
        layout.revalidate_on_disk()?;
        let pool_root = layout.pool_root().to_path_buf();
        if !pool_root.is_dir() {
            return Err(E::PathEscape.err("pool root missing or not a directory at mutation time"));
        }
        let guard =
            tokio::time::timeout(timeout, process_pool_coordinator(&pool_root).lock_owned())
                .await
                .map_err(|_| {
                    let name = pool_root
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("pool");
                    let secs = timeout.as_secs();
                    E::Internal.err(format!(
                        "timed out after {secs}s waiting for repo pool lock ({name})"
                    ))
                })?;
        layout.revalidate_on_disk()?;
        Ok(Self {
            _process_guard: guard,
        })
    }
}

/// Locked, disk-revalidated manifest transaction.
pub(super) struct ManifestTx<'a> {
    pub(super) layout: &'a RepoPoolLayout,
    guard: PoolGuard,
    pub(super) manifest: RepoPoolManifest,
}

impl<'a> ManifestTx<'a> {
    pub(super) async fn open(layout: &'a RepoPoolLayout) -> Result<Option<Self>, PoolError> {
        Self::open_timeout(layout, POOL_LOCK_TIMEOUT).await
    }

    pub(super) async fn open_timeout(
        layout: &'a RepoPoolLayout,
        timeout: Duration,
    ) -> Result<Option<Self>, PoolError> {
        let guard = PoolGuard::acquire_timeout(layout, timeout).await?;
        let Some(manifest) = load_for_update(layout)? else {
            return Ok(None);
        };
        Ok(Some(Self {
            layout,
            guard,
            manifest,
        }))
    }

    pub(super) async fn open_required(layout: &'a RepoPoolLayout) -> Result<Self, PoolError> {
        Self::open(layout)
            .await?
            .pool_err(E::ManifestCorrupt, "pool manifest missing")
    }

    pub(super) async fn open_or_init(
        layout: &'a RepoPoolLayout,
        identity: &CanonicalRepoIdentity,
    ) -> Result<Self, PoolError> {
        let guard = PoolGuard::acquire(layout).await?;
        let manifest = match load_for_update(layout)? {
            Some(m) => {
                if m.repo_key_id != layout.repo_key().as_str()
                    || m.canonical_repo_identity != identity.as_str()
                {
                    return Err(E::ManifestMismatch.err("pool identity mismatch"));
                }
                m
            }
            None => RepoPoolManifest::empty(layout, identity),
        };
        Ok(Self {
            layout,
            guard,
            manifest,
        })
    }

    pub(super) fn pool_root(&self) -> &'a Path {
        self.layout.pool_root()
    }

    pub(super) fn save(&self) -> Result<(), PoolError> {
        save_manifest_at(self.layout.pool_root(), &self.manifest)
    }

    pub(super) fn quarantine_and_save(
        &mut self,
        slot_id: &str,
        code: PoolErrorCode,
    ) -> Result<(), PoolError> {
        self.manifest.quarantine(slot_id, code);
        self.save()
    }

    pub(super) fn quarantine_on_err(
        &mut self,
        res: Result<(), PoolError>,
        slot_id: &SlotId,
    ) -> Result<(), PoolError> {
        if let Err(err) = res {
            self.quarantine_and_save(slot_id.as_str(), err.code)?;
            return Err(err);
        }
        Ok(())
    }

    pub(super) fn into_guard(self) -> PoolGuard {
        self.guard
    }
}

fn process_pool_coordinator(pool_root: &Path) -> Arc<tokio::sync::Mutex<()>> {
    static COORDINATORS: OnceLock<PathCoordinators> = OnceLock::new();
    path_coordinator(COORDINATORS.get_or_init(Default::default), pool_root)
}

// --- generic private JSON record store ---

pub(super) fn load_pool_json<T: DeserializeOwned>(
    pool_root: &Path,
    file_name: &str,
    kind: &'static str,
) -> Result<Option<T>, PoolError> {
    let Some(raw) = read_private_pool_record(&pool_root.join(file_name), kind)? else {
        return Ok(None);
    };
    serde_json::from_slice(&raw)
        .map(Some)
        .pool_err(E::ManifestCorrupt, format!("{kind} json invalid"))
}

pub(super) fn save_pool_json<T: Serialize>(
    pool_root: &Path,
    file_name: &str,
    value: &T,
    kind: &'static str,
    pretty: bool,
) -> Result<(), PoolError> {
    if !pool_root.is_dir() {
        return Err(E::PathEscape.err(format!("pool root missing at {kind} save")));
    }
    let bytes = if pretty {
        serde_json::to_vec_pretty(value)
    } else {
        serde_json::to_vec(value)
    }
    .pool_err(E::Internal, format!("serialize {kind} failed"))?;
    if bytes.len() > MAX_MANIFEST_BYTES {
        return Err(E::ManifestCorrupt.err(format!("{kind} would exceed size limit")));
    }
    save_private_pool_record(&pool_root.join(file_name), &bytes, kind)
}

pub(super) fn load_manifest_at(pool_root: &Path) -> Result<Option<RepoPoolManifest>, PoolError> {
    let Some(m) = load_pool_json::<RepoPoolManifest>(pool_root, MANIFEST_FILE, "manifest")? else {
        return Ok(None);
    };
    validate_manifest(&m)?;
    Ok(Some(m))
}

pub(super) fn save_manifest_at(
    pool_root: &Path,
    manifest: &RepoPoolManifest,
) -> Result<(), PoolError> {
    validate_manifest(manifest)?;
    #[cfg(test)]
    {
        let tick = TEST_MANIFEST_SAVE_TICK.with(|c| {
            let next = c.get() + 1;
            c.set(next);
            next
        });
        let fail_on = TEST_FAIL_MANIFEST_SAVE_ON_TICK.with(|c| c.get());
        if fail_on > 0 && tick == fail_on {
            return Err(E::Io.err("injected manifest save failure"));
        }
    }
    if !pool_root.is_dir() {
        return Err(E::PathEscape.err("pool root missing at manifest save"));
    }
    set_dir_owner_private(pool_root)?;
    save_pool_json(pool_root, MANIFEST_FILE, manifest, "manifest", true)
}

fn load_for_update(layout: &RepoPoolLayout) -> Result<Option<RepoPoolManifest>, PoolError> {
    let mut manifest = load_manifest_at(layout.pool_root())?;
    if let Some(ref mut m) = manifest {
        validate_manifest_matches_layout(m, layout)?;
        if reconcile_intermediate_states(layout.pool_root(), m) {
            save_manifest_at(layout.pool_root(), m)?;
        }
    }
    Ok(manifest)
}

// --- warming spares & crash reconciliation ---

fn warming_spares() -> &'static StdMutex<BTreeSet<(PathBuf, String)>> {
    static WARMING: OnceLock<StdMutex<BTreeSet<(PathBuf, String)>>> = OnceLock::new();
    WARMING.get_or_init(Default::default)
}

pub(super) struct WarmingSpare(PathBuf, String);

impl WarmingSpare {
    pub(super) fn begin(pool_root: &Path, slot_id: &SlotId) -> Self {
        let key = (pool_root.to_path_buf(), slot_id.as_str().to_string());
        lock_unpoisoned(warming_spares()).insert(key.clone());
        Self(key.0, key.1)
    }
}

impl Drop for WarmingSpare {
    fn drop(&mut self) {
        lock_unpoisoned(warming_spares()).remove(&(self.0.clone(), self.1.clone()));
    }
}

pub(super) fn reconcile_intermediate_states(pool_root: &Path, m: &mut RepoPoolManifest) -> bool {
    let spares = lock_unpoisoned(warming_spares());
    let mut changed = false;
    for (id, slot) in m.slots.iter_mut() {
        if matches!(slot.state, SlotState::Preparing | SlotState::Returning)
            && !spares.contains(&(pool_root.to_path_buf(), id.clone()))
        {
            slot.transition(SlotState::Quarantined, Some(E::IntermediateCrash), None);
            changed = true;
        }
    }
    changed
}

pub(super) fn allocate_slot_id(
    layout: &RepoPoolLayout,
    manifest: &RepoPoolManifest,
    mut generate: impl FnMut() -> SlotId,
) -> Result<SlotId, PoolError> {
    let reserved = load_rehydrate_records(layout).unwrap_or_default();
    for _ in 0..32 {
        let id = generate();
        let comp = layout.slot_component(&id);
        let occupied = manifest
            .slots
            .keys()
            .any(|k| layout.same_slot_component(k, comp))
            || reserved
                .iter()
                .any(|r| layout.same_slot_component(&r.slot_id, comp));
        if occupied {
            continue;
        }
        match std::fs::symlink_metadata(layout.slots_root().join(comp)) {
            Ok(_) => continue,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(id),
            Err(_) => return Err(E::Io.err("inspect slot allocation failed")),
        }
    }
    Err(E::WorktreeCreateFailed.err("slot name allocation exhausted"))
}

// --- manifest & field validation ---

pub(super) fn validate_manifest(m: &RepoPoolManifest) -> Result<(), PoolError> {
    if !matches!(m.version, MANIFEST_VERSION | COMPACT_MANIFEST_VERSION) {
        return Err(E::ManifestCorrupt.err("unsupported manifest version"));
    }
    if m.slots.len() > MAX_SLOTS || m.bindings.len() > MAX_BINDINGS {
        return Err(E::ManifestCorrupt.err("too many slots or bindings"));
    }
    let identity = canonical_repo_identity(&m.canonical_repo_identity)?;
    if identity.as_str() != m.canonical_repo_identity {
        return Err(E::ManifestMismatch.err("canonicalRepoIdentity is not in canonical form"));
    }
    if RepoKeyId::parse_hex64(&m.repo_key_id)?.as_str() != repo_key_id(&identity).as_str() {
        return Err(E::ManifestMismatch.err("repoKeyId does not match identity"));
    }
    if let Some(base) = m.base_repo_path.as_deref() {
        let p = Path::new(base);
        if !p.is_absolute() || base.chars().any(|c| c.is_control() || c == '\0') {
            return Err(E::ManifestCorrupt.err("baseRepoPath must be an absolute path"));
        }
        reject_path_components(p)?;
    }

    let mut seen_paths = BTreeSet::new();
    for (id, slot) in &m.slots {
        if id != SlotId::parse(&slot.slot_id)?.as_str() {
            return Err(E::ManifestCorrupt.err("slot map key must equal slotId"));
        }
        if m.version == COMPACT_MANIFEST_VERSION
            && !seen_paths.insert(&slot.slot_id[..SLOT_DIR_CHARS])
        {
            return Err(E::ManifestCorrupt.err("duplicate compact slot path"));
        }
    }

    let mut seen: [BTreeSet<&str>; 4] = Default::default();
    let mut bound = BTreeSet::new();
    for b in &m.bindings {
        validate_quad("", b.quad())?;
        SlotId::parse(&b.slot_id)?;
        if seen.iter_mut().zip(b.quad()).any(|(s, v)| !s.insert(v)) {
            return Err(E::InvalidBinding.err("duplicate binding fields"));
        }
        let slot = m
            .slots
            .get(&b.slot_id)
            .pool_err(E::InvalidBinding, "binding references missing slot")?;
        if !bound.insert(b.slot_id.as_str())
            && m.bindings_for_slot(&b.slot_id).any(|p| p.state.is_none())
        {
            return Err(E::InvalidBinding.err("shared slot needs per-session lifecycle"));
        }
        validate_shared_binding(b)?;
        if slot.state == SlotState::Available {
            return Err(E::InvalidBinding.err("available slot must not have a binding"));
        }
    }

    let (mut has_base, mut bad_quarantine, mut bad_tok) = (false, false, false);
    for (id, slot) in &m.slots {
        validate_updated_at(&slot.updated_at)?;
        validate_shared_slot(m, slot)?;
        if let Some(r) = slot.last_returned_binding.as_ref() {
            validate_quad("lastReturned.", r.quad())?;
            if SlotId::parse(&r.slot_id)?.as_str() != id {
                return Err(E::InvalidBinding.err("last returned binding references another slot"));
            }
        }
        let is_bound = bound.contains(id.as_str());
        if (slot.state == SlotState::Available && is_bound)
            || ((slot.state.is_active() || slot.state == SlotState::Returning) && !is_bound)
        {
            return Err(E::InvalidBinding.err("slot state disagrees with binding presence"));
        }
        match (&slot.last_base_ref, &slot.last_base_oid) {
            (Some(r), Some(o)) => {
                validate_base_ref(r)?;
                validate_oid(o)?;
            }
            (None, None) if !slot.state.is_active() && slot.state != SlotState::Available => {}
            _ => has_base = true,
        }
        bad_quarantine |= (slot.state == SlotState::Quarantined) != slot.quarantine_code.is_some();
        if slot.state == SlotState::Starting {
            let tok = slot
                .spawn_claim_token
                .as_deref()
                .pool_err(E::ManifestCorrupt, "missing spawnClaimToken")?;
            validate_spawn_claim_token(tok)?;
        } else {
            bad_tok |= slot.spawn_claim_token.is_some();
        }
    }
    if has_base || bad_quarantine || bad_tok {
        return Err(E::ManifestCorrupt.err("invalid slot base, quarantine, or spawn claim token"));
    }
    Ok(())
}

pub(super) fn validate_manifest_matches_layout(
    m: &RepoPoolManifest,
    layout: &RepoPoolLayout,
) -> Result<(), PoolError> {
    if m.version != layout.manifest_version() || m.repo_key_id != layout.repo_key().as_str() {
        return Err(E::ManifestMismatch.err("pool manifest does not match its repo layout"));
    }
    Ok(())
}

pub(super) fn validate_spawn_claim_token(token: &str) -> Result<(), PoolError> {
    is_lowercase_hex(token, 32).then_some(()).pool_err(
        E::ManifestCorrupt,
        "spawnClaimToken must be 32 lowercase hex chars",
    )
}

pub(super) fn fresh_spawn_claim_token() -> String {
    uuid::Uuid::new_v4().simple().to_string()
}

pub(super) fn require_base_pair(slot: &SlotRecord) -> Result<(String, String), PoolError> {
    let (r, o) = slot.base_pair("fresh complete state requires lastBaseRef+lastBaseOid pair")?;
    validate_base_ref(&r)?;
    validate_oid(&o)?;
    Ok((r, o))
}

pub(super) fn validate_oid(oid: &str) -> Result<(), PoolError> {
    (is_lowercase_hex(oid, 40) || is_lowercase_hex(oid, 64))
        .then_some(())
        .pool_err(
            E::ManifestCorrupt,
            "lastBaseOid must be 40 or 64 lowercase hex",
        )
}

pub(super) fn validate_base_ref(r: &str) -> Result<(), PoolError> {
    let rest = r.strip_prefix("origin/").filter(|rest| {
        !r.is_empty()
            && r.len() <= MAX_ID_CHARS
            && !r.starts_with('-')
            && !r
                .chars()
                .any(|c| c.is_control() || c == '\0' || c.is_whitespace())
            && !rest.is_empty()
            && !rest.contains("..")
    });
    rest.pool_err(E::ManifestCorrupt, "lastBaseRef invalid")?;
    Ok(())
}

pub(super) fn validate_updated_at(s: &str) -> Result<(), PoolError> {
    time::OffsetDateTime::parse(s, &time::format_description::well_known::Rfc3339)
        .pool_err(E::ManifestCorrupt, "updatedAt must be RFC3339")?;
    Ok(())
}

pub(super) fn validate_binding_field(name: &str, value: &str) -> Result<(), PoolError> {
    if value.is_empty()
        || value.len() > MAX_ID_CHARS
        || value.chars().any(|c| c.is_control() || c == '\0')
    {
        return Err(E::InvalidBinding.err(format!("{name} invalid")));
    }
    Ok(())
}

pub(super) fn validate_quad(prefix: &str, quad: [&str; 4]) -> Result<(), PoolError> {
    for (field, value) in ["sessionKey", "instanceId", "runId", "executionKey"]
        .into_iter()
        .zip(quad)
    {
        validate_binding_field(&format!("{prefix}{field}"), value)?;
    }
    Ok(())
}

pub(super) fn validate_request(r: &LeaseRequest) -> Result<(), PoolError> {
    validate_quad("", r.quad())
}

pub(super) fn validate_authority(a: &BindingAuthority) -> Result<(), PoolError> {
    validate_quad("", a.quad())?;
    SlotId::parse(&a.slot_id)?;
    Ok(())
}

// --- compact pool key claim ---

pub(super) fn claim_compact_pool(pool_root: &Path, key: &RepoKeyId) -> Result<(), PoolError> {
    static CLAIM_GUARD: StdMutex<()> = StdMutex::new(());
    let _guard = lock_unpoisoned(&CLAIM_GUARD);
    let path = pool_root.join(POOL_KEY_FILE);
    match OpenOptions::new().write(true).create_new(true).open(&path) {
        Ok(mut f) => f
            .write_all(key.as_str().as_bytes())
            .and_then(|_| f.sync_all())
            .pool_err(E::Io, "write compact pool key failed")?,
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
        Err(_) => return Err(E::Io.err("claim compact pool failed")),
    }
    validate_compact_pool_key(pool_root, key)
}

pub(super) fn validate_compact_pool_key(
    pool_root: &Path,
    key: &RepoKeyId,
) -> Result<(), PoolError> {
    if read_compact_pool_key(pool_root)? != *key {
        return Err(E::ManifestMismatch.err("compact pool key collision"));
    }
    Ok(())
}

pub(super) fn read_compact_pool_key(pool_root: &Path) -> Result<RepoKeyId, PoolError> {
    reject_reparse(pool_root)?;
    let bytes = read_bounded_regular_file(
        &pool_root.join(POOL_KEY_FILE),
        64,
        E::ManifestMismatch,
        E::ManifestMismatch,
        "compact pool key",
        false,
    )?
    .pool_err(E::ManifestMismatch, "compact pool key missing")?;
    if bytes.len() != 64 {
        return Err(E::ManifestMismatch.err("invalid compact pool key"));
    }
    RepoKeyId::parse_hex64(std::str::from_utf8(&bytes).unwrap_or_default())
}

// --- path safety & owner-private filesystem ---

pub(super) fn strip_extended_length_prefix(path: PathBuf) -> PathBuf {
    let s = path.to_string_lossy();
    PathBuf::from(xmatrix_cli_workspace::normalize_workspace_path_string_for_storage(&s))
}

pub(super) fn canonicalize_stripped(
    path: &Path,
    code: PoolErrorCode,
    msg: &str,
) -> Result<PathBuf, PoolError> {
    std::fs::canonicalize(path)
        .pool_err(code, msg)
        .map(strip_extended_length_prefix)
}

pub(super) fn reject_path_components(path: &Path) -> Result<(), PoolError> {
    for c in path.components() {
        match c {
            Component::ParentDir => return Err(E::PathEscape.err("path contains ..")),
            Component::Normal(n) if n.to_string_lossy().contains('\0') || n == ".." => {
                return Err(E::PathEscape.err("illegal path component"));
            }
            _ => {}
        }
    }
    Ok(())
}

pub(super) fn path_is_within(root: &Path, candidate: &Path) -> bool {
    let mut c = candidate;
    loop {
        if c == root {
            return true;
        }
        match c.parent() {
            Some(p) if p != c => c = p,
            _ => return false,
        }
    }
}

fn ensure_within_root(root_c: &Path, path: &Path, label: &str) -> Result<PathBuf, PoolError> {
    let p_c = canonicalize_stripped(path, E::PathEscape, &format!("canonicalize {label} failed"))?;
    if !path_is_within(root_c, &p_c) && p_c != root_c {
        return Err(E::PathEscape.err(format!("{label} escaped root")));
    }
    Ok(p_c)
}

pub(super) fn validate_dir_within_root(
    trusted_c: &Path,
    dir: &Path,
    label: &str,
) -> Result<PathBuf, PoolError> {
    let meta =
        std::fs::symlink_metadata(dir).pool_err(E::PathEscape, format!("{label} missing"))?;
    reject_reparse(dir)?;
    if !meta.is_dir() {
        return Err(E::PathEscape.err(format!("{label} is not a directory")));
    }
    ensure_within_root(trusted_c, dir, label)
}

pub(super) fn create_component_dir_checked(trusted: &Path, dir: &Path) -> Result<(), PoolError> {
    if dir.exists() {
        reject_reparse(dir)?;
        let meta = std::fs::symlink_metadata(dir).pool_err(E::PathEscape, "metadata failed")?;
        if !meta.is_dir() {
            return Err(E::PathEscape.err("pool component is not a directory"));
        }
        set_dir_owner_private(dir)?;
    } else {
        create_dir_owner_private(dir)?;
        reject_reparse(dir)?;
    }
    let trusted_c = canonicalize_stripped(trusted, E::PathEscape, "canonicalize trusted failed")?;
    validate_dir_within_root(&trusted_c, dir, "pool component")?;
    Ok(())
}

pub(super) fn ensure_path_inside_layout(
    layout: &RepoPoolLayout,
    candidate: &Path,
) -> Result<(), PoolError> {
    reject_path_components(candidate)?;
    let slot_name = candidate
        .file_name()
        .and_then(|s| s.to_str())
        .pool_err(E::PathEscape, "invalid slot path")?;
    let expected_len = if layout.is_compact() {
        SLOT_DIR_CHARS
    } else {
        32
    };
    if !is_lowercase_hex(slot_name, expected_len) {
        return Err(E::PathEscape.err("invalid slot directory name"));
    }
    if !paths_equal_platform(candidate, &layout.slots_root().join(slot_name)) {
        return Err(E::PathEscape.err("slot path does not match pool layout"));
    }
    let trusted = layout.trusted_pools_root();
    reject_reparse_under_root(trusted, layout.pool_root())?;
    reject_reparse_under_root(trusted, candidate)?;

    if layout.pool_root().exists() {
        let trusted_c = if trusted.exists() {
            canonicalize_stripped(trusted, E::PathEscape, "canonicalize trusted root")?
        } else {
            trusted.to_path_buf()
        };
        let root_c = ensure_within_root(&trusted_c, layout.pool_root(), "pool root")?;
        if candidate.exists() {
            ensure_within_root(&root_c, candidate, "slot path")?;
        }
    } else if candidate.exists() {
        return Err(E::PathEscape.err("slot exists but pool root is missing"));
    }
    Ok(())
}

fn reject_reparse_under_root(trusted: &Path, path: &Path) -> Result<(), PoolError> {
    let trusted_len = trusted.components().count();
    let mut cursor = PathBuf::new();
    for (i, component) in path.components().enumerate() {
        cursor.push(component);
        if i >= trusted_len && cursor.exists() {
            reject_reparse(&cursor)?;
        }
    }
    Ok(())
}

pub(super) fn reject_reparse(path: &Path) -> Result<(), PoolError> {
    let meta = std::fs::symlink_metadata(path).pool_err(E::PathEscape, "metadata failed")?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return Err(E::PathEscape.err("refusing reparse/junction/symlink"));
        }
    }
    #[cfg(not(windows))]
    if meta.file_type().is_symlink() {
        return Err(E::PathEscape.err("refusing symlink"));
    }
    Ok(())
}

pub(super) fn read_private_pool_record(
    path: &Path,
    kind: &'static str,
) -> Result<Option<Vec<u8>>, PoolError> {
    read_bounded_regular_file(
        path,
        MAX_MANIFEST_BYTES as u64,
        E::Io,
        E::ManifestCorrupt,
        kind,
        true,
    )
}

pub(super) fn read_bounded_regular_file(
    path: &Path,
    max_bytes: u64,
    io_code: PoolErrorCode,
    size_code: PoolErrorCode,
    kind: &'static str,
    owner_private: bool,
) -> Result<Option<Vec<u8>>, PoolError> {
    let meta = match std::fs::symlink_metadata(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err(io_code.err(format!("cannot stat {kind}"))),
        Ok(m) => m,
    };
    ensure_regular_file_no_reparse(path, &meta)?;
    if meta.len() > max_bytes {
        return Err(size_code.err(format!("{kind} exceeds size limit")));
    }
    let file = if owner_private {
        open_file_owner_private(path, false)?
    } else {
        let mut opts = OpenOptions::new();
        opts.read(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.custom_flags(libc::O_NOFOLLOW);
        }
        opts.open(path)
            .pool_err(io_code, format!("open {kind} failed"))?
    };
    let mut raw = Vec::new();
    file.take(max_bytes + 1)
        .read_to_end(&mut raw)
        .pool_err(io_code, format!("cannot read {kind}"))?;
    if raw.len() as u64 > max_bytes {
        return Err(size_code.err(format!("{kind} exceeds size limit")));
    }
    Ok(Some(raw))
}

fn save_private_pool_record(
    final_path: &Path,
    bytes: &[u8],
    kind: &'static str,
) -> Result<(), PoolError> {
    if let Ok(meta) = std::fs::symlink_metadata(final_path) {
        ensure_regular_file_no_reparse(final_path, &meta)?;
    }
    let temp = xmatrix_cli_core::config::unique_temporary_path(final_path);
    {
        let mut f = open_file_owner_private(&temp, true)?;
        f.write_all(bytes)
            .pool_err(E::Io, format!("write {kind} temp failed"))?;
        f.sync_all()
            .pool_err(E::Io, format!("sync {kind} temp failed"))?;
        set_file_owner_private(&temp)?;
    }
    if xmatrix_cli_core::config::replace_file_atomically(&temp, final_path).is_err() {
        let _ = std::fs::remove_file(&temp);
        return Err(E::Io.err(format!("atomic replace {kind} failed")));
    }
    set_file_owner_private(final_path)
}

fn ensure_regular_file_no_reparse(path: &Path, meta: &std::fs::Metadata) -> Result<(), PoolError> {
    reject_reparse(path)?;
    if meta.file_type().is_symlink() || !meta.is_file() {
        return Err(E::PathEscape.err("control path is not a regular file"));
    }
    Ok(())
}

fn create_dir_owner_private(path: &Path) -> Result<(), PoolError> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        std::fs::DirBuilder::new()
            .mode(0o700)
            .create(path)
            .pool_err(E::Io, "create dir 0700 failed")?;
        set_dir_owner_private(path)?;
    }
    #[cfg(windows)]
    std::fs::create_dir(path).pool_err(E::Io, "create dir failed")?;
    Ok(())
}

fn open_file_owner_private(path: &Path, create: bool) -> Result<File, PoolError> {
    match std::fs::symlink_metadata(path) {
        Ok(meta) => ensure_regular_file_no_reparse(path, &meta)?,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound && create => {}
        Err(_) => return Err(E::Io.err("stat control file failed")),
    }
    let mut opts = OpenOptions::new();
    opts.read(true).write(true).create(create);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600).custom_flags(libc::O_NOFOLLOW);
    }
    opts.open(path).pool_err(E::Io, "open private file failed")
}

pub(super) fn set_dir_owner_private(path: &Path) -> Result<(), PoolError> {
    set_owner_private(path, 0o700, "set dir 0700 failed")
}

fn set_file_owner_private(path: &Path) -> Result<(), PoolError> {
    set_owner_private(path, 0o600, "set file 0600 failed")
}

fn set_owner_private(path: &Path, mode: u32, msg: &str) -> Result<(), PoolError> {
    #[cfg(unix)]
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode)).pool_err(E::Io, msg)?;
    #[cfg(windows)]
    let _ = (path, mode, msg);
    Ok(())
}
