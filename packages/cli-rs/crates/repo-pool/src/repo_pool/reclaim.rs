//! Liveness-aware slot reclamation: demote stranded Starting/Leased slots to
//! Retained and evict idle/quarantined/resting slots beyond the warm budget.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::time::Duration;

use super::rehydrate::{
    capture_rehydrate_record, load_rehydrate_records, lost_checkout_base, record_lost_checkout,
    remember_shared_rehydrate_records, save_rehydrate_records,
};
use super::store::{ManifestTx, create_component_dir_checked, read_compact_pool_key};
use super::types::{
    MANIFEST_FILE, POOL_DIR_KEY_CHARS, PoolError, PoolErrorCode as E, PoolResultExt, RepoKeyId,
    RepoPoolLayout, RepoPoolManifest, SlotRecord, SlotState, default_repo_pools_root,
};
use super::worktree::{
    is_formal_linked_worktree, peek_pinned_base_repo, read_linked_worktree_admin_pointer,
    registered_base_repo_for_worktree, snapshot_if_needed, try_safe_remove_created_worktree,
};
use crate::git::{canonical_lossy, env_duration, env_u64};

pub(super) const REPO_POOL_IDLE_KEEP_ENV: &str = "XMATRIX_REPO_POOL_IDLE_KEEP";
pub(super) const REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV: &str = "XMATRIX_REPO_POOL_ORPHAN_MIN_AGE_SECS";
pub(super) const REPO_POOL_EVICT_MIN_IDLE_SECS_ENV: &str = "XMATRIX_REPO_POOL_EVICT_MIN_IDLE_SECS";
pub(super) const REPO_POOL_RESTING_EVICT_SECS_ENV: &str = "XMATRIX_REPO_POOL_RESTING_EVICT_SECS";

const DEFAULT_IDLE_KEEP: usize = 4;
const DEFAULT_ORPHAN_MIN_AGE: Duration = Duration::from_secs(60 * 60);
const DEFAULT_EVICT_MIN_IDLE: Duration = Duration::from_secs(7 * 24 * 60 * 60);
const DEFAULT_RESTING_EVICT_MIN_IDLE: Duration = Duration::from_secs(3 * 60 * 60);
const PRESSURE_RESTING_EVICT_MIN_IDLE: Duration = Duration::from_secs(10 * 60);
const ORPHANED_DIR: &str = "orphaned";

pub(crate) fn default_idle_keep() -> usize {
    env_u64(REPO_POOL_IDLE_KEEP_ENV).map_or(DEFAULT_IDLE_KEEP, |v| v as usize)
}

fn orphan_min_age() -> Duration {
    env_duration(REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV).unwrap_or(DEFAULT_ORPHAN_MIN_AGE)
}

fn evict_min_idle() -> Duration {
    env_duration(REPO_POOL_EVICT_MIN_IDLE_SECS_ENV).unwrap_or(DEFAULT_EVICT_MIN_IDLE)
}

fn resting_evict_min_idle(keep_idle: usize) -> Duration {
    let default = if keep_idle == 0 {
        PRESSURE_RESTING_EVICT_MIN_IDLE
    } else {
        DEFAULT_RESTING_EVICT_MIN_IDLE
    };
    env_duration(REPO_POOL_RESTING_EVICT_SECS_ENV).unwrap_or(default)
}

pub(crate) fn slot_idle_for(path: &Path) -> Option<Duration> {
    let mut newest = std::fs::metadata(path).ok()?.modified().ok()?;
    if let Ok(entries) = std::fs::read_dir(path) {
        for entry in entries.flatten() {
            if let Ok(m) = entry.metadata().and_then(|m| m.modified()) {
                newest = newest.max(m);
            }
        }
    }
    if let Some(idx) = std::fs::read_to_string(path.join(".git"))
        .ok()
        .and_then(|p| {
            p.trim()
                .strip_prefix("gitdir:")
                .map(|a| Path::new(a.trim()).join("index"))
        })
        && let Ok(m) = std::fs::metadata(idx).and_then(|m| m.modified())
    {
        newest = newest.max(m);
    }
    std::time::SystemTime::now().duration_since(newest).ok()
}

#[derive(Debug, Default, Clone)]
pub(crate) struct PoolReclaimOutcome {
    pub demoted: Vec<String>,
    pub evicted: Vec<String>,
    pub pruned: Vec<String>,
}

impl PoolReclaimOutcome {
    fn is_empty(&self) -> bool {
        self.demoted.is_empty() && self.evicted.is_empty() && self.pruned.is_empty()
    }
    fn absorb(&mut self, other: Self) {
        self.demoted.extend(other.demoted);
        self.evicted.extend(other.evicted);
        self.pruned.extend(other.pruned);
    }
}

#[derive(Debug, Default)]
pub struct PoolLiveness {
    pub slot_ids: BTreeSet<String>,
    pub cwds: BTreeSet<PathBuf>,
    pub sessions: BTreeSet<String>,
}

impl PoolLiveness {
    pub(super) fn claims_in(&self, m: &RepoPoolManifest, slot_id: &str, slot_path: &Path) -> bool {
        if self.slot_ids.contains(slot_id)
            || m.bindings_for_slot(slot_id)
                .any(|b| self.sessions.contains(&b.session_key))
        {
            return true;
        }
        let canon = canonical_lossy(slot_path);
        self.cwds
            .iter()
            .any(|cwd| canonical_lossy(cwd).starts_with(&canon))
    }
}

pub(super) fn pool_layouts_at(pools_root: &Path) -> Vec<RepoPoolLayout> {
    let Ok(entries) = std::fs::read_dir(pools_root) else {
        return Vec::new();
    };
    let mut layouts = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.join(MANIFEST_FILE).is_file() {
            continue;
        }
        let Some(name) = entry.file_name().to_str().map(str::to_string) else {
            continue;
        };
        let is_compact = name.len() == POOL_DIR_KEY_CHARS;
        let Ok(key) = (if is_compact {
            read_compact_pool_key(&path).and_then(|k| {
                k.as_str()
                    .starts_with(&name)
                    .then_some(k)
                    .pool_err(E::ManifestMismatch, "prefix")
            })
        } else {
            RepoKeyId::parse_hex64(&name)
        }) else {
            continue;
        };
        let layout = if is_compact {
            RepoPoolLayout::for_new_sessions(pools_root, key)
        } else {
            RepoPoolLayout::create(pools_root, key)
        };
        if let Ok(layout) = layout
            && layout.pool_root().file_name() == Some(entry.file_name().as_os_str())
        {
            layouts.push(layout);
        }
    }
    layouts.sort_by(|a, b| a.pool_root().cmp(b.pool_root()));
    layouts
}

fn slot_age(slot: &SlotRecord, now: time::OffsetDateTime) -> Option<Duration> {
    let ts = time::OffsetDateTime::parse(
        &slot.updated_at,
        &time::format_description::well_known::Rfc3339,
    )
    .ok()?;
    Duration::try_from(now - ts).ok()
}

fn demote_orphaned_leases(
    layout: &RepoPoolLayout,
    m: &mut RepoPoolManifest,
    live: &PoolLiveness,
) -> Vec<String> {
    let (now, min_age) = (time::OffsetDateTime::now_utc(), orphan_min_age());
    let ids: Vec<String> = m.slots.keys().cloned().collect();
    let mut demoted = Vec::new();
    for id in ids {
        let Some(slot) = m.slots.get(&id) else {
            continue;
        };
        if !matches!(slot.state, SlotState::Starting | SlotState::Leased)
            || slot_age(slot, now).is_none_or(|age| age < min_age)
        {
            continue;
        }
        let Ok(path) = layout.slot_path_for_id(&id) else {
            continue;
        };
        if live.claims_in(m, &id, &path) || slot_idle_for(&path).is_none_or(|i| i < min_age) {
            continue;
        }
        // Keep updated_at untouched so stranded slots don't look freshly warm.
        if let Some(s) = m.slots.get_mut(&id) {
            s.state = SlotState::Retained;
            s.spawn_claim_token = None;
            s.quarantine_code = None;
        }
        for b in m
            .bindings
            .iter_mut()
            .filter(|b| b.slot_id == id && b.state.is_some())
        {
            b.state = Some(SlotState::Retained);
            b.spawn_claim_token = None;
        }
        demoted.push(id);
    }
    demoted
}

async fn record_lost_checkouts(
    layout: &RepoPoolLayout,
    m: &mut RepoPoolManifest,
    live: &PoolLiveness,
) -> Vec<String> {
    let Some(base_repo) = lost_checkout_base(m, None) else {
        return Vec::new();
    };
    let ids: Vec<String> = m.bindings.iter().map(|b| b.slot_id.clone()).collect();
    let mut recorded = Vec::new();
    for id in ids {
        let Ok(path) = layout.slot_path_for_id(&id) else {
            continue;
        };
        if is_formal_linked_worktree(&path) || live.claims_in(m, &id, &path) {
            continue;
        }
        match record_lost_checkout(layout, &base_repo, m, &id).await {
            Ok(true) => recorded.push(id),
            Ok(false) => {}
            Err(e) => eprintln!("repo pool reclaim: keeping lost slot {id} ({e})"),
        }
    }
    recorded
}

fn prune_missing_slot_dirs(
    layout: &RepoPoolLayout,
    m: &mut RepoPoolManifest,
    live: &PoolLiveness,
) -> Vec<String> {
    let ids: Vec<String> = m.slots.keys().cloned().collect();
    let mut pruned = Vec::new();
    for id in ids {
        let Ok(path) = layout.slot_path_for_id(&id) else {
            continue;
        };
        let resting = m
            .slots
            .get(&id)
            .is_some_and(|s| s.state == SlotState::Retained && m.is_slot_bound(&id));
        if resting || path.exists() || live.claims_in(m, &id, &path) {
            continue;
        }
        m.drop_slot(&id);
        pruned.push(id);
    }
    pruned
}

fn eviction_candidates(
    layout: &RepoPoolLayout,
    m: &RepoPoolManifest,
    live: &PoolLiveness,
    keep_idle: usize,
) -> Vec<String> {
    let resting_floor = resting_evict_min_idle(keep_idle);
    let (mut quarantined, mut idle, mut legacy_spares, mut resting) =
        (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for (id, slot) in &m.slots {
        let Ok(path) = layout.slot_path_for_id(id) else {
            continue;
        };
        if live.claims_in(m, id, &path) {
            continue;
        }
        let bound = m.is_slot_bound(id);
        let key = || (id.clone(), slot.updated_at.clone());
        match slot.state {
            SlotState::Quarantined => quarantined.push(key()),
            SlotState::Retained
                if bound
                    && path.join(".git").is_file()
                    && slot_idle_for(&path).is_some_and(|i| i >= resting_floor) =>
            {
                resting.push(id.clone())
            }
            SlotState::Available if !bound && !layout.is_compact() => legacy_spares.push(key()),
            SlotState::Available | SlotState::Retained => idle.push(key()),
            _ => {}
        }
    }
    for bucket in [&mut quarantined, &mut idle, &mut legacy_spares] {
        bucket.sort_by(|a, b| a.1.cmp(&b.1).then_with(|| a.0.cmp(&b.0)));
    }
    let surplus = idle.len().saturating_sub(keep_idle);
    let min_idle = evict_min_idle();
    let aged = |id: &String| {
        layout
            .slot_path_for_id(id)
            .ok()
            .is_some_and(|p| !p.exists() || slot_idle_for(&p).is_some_and(|i| i >= min_idle))
    };
    resting.sort();
    resting
        .into_iter()
        .chain(
            quarantined
                .into_iter()
                .chain(legacy_spares)
                .chain(idle.into_iter().take(surplus))
                .map(|(id, _)| id)
                .filter(aged),
        )
        .collect()
}

async fn reclaim_pool_slots_one(
    layout: &RepoPoolLayout,
    live: &PoolLiveness,
    keep_idle: usize,
) -> Result<PoolReclaimOutcome, PoolError> {
    let Some(mut tx) = ManifestTx::open(layout).await? else {
        return Ok(PoolReclaimOutcome::default());
    };
    let mut pruned = record_lost_checkouts(layout, &mut tx.manifest, live).await;
    pruned.extend(prune_missing_slot_dirs(layout, &mut tx.manifest, live));
    let mut outcome = PoolReclaimOutcome {
        pruned,
        demoted: demote_orphaned_leases(layout, &mut tx.manifest, live),
        evicted: Vec::new(),
    };
    let demoted_now: BTreeSet<String> = outcome.demoted.iter().cloned().collect();
    for slot_id in eviction_candidates(layout, &tx.manifest, live, keep_idle)
        .into_iter()
        .filter(|id| !demoted_now.contains(id))
    {
        match evict_slot(layout, &tx.manifest, &slot_id).await {
            Ok(true) => {
                tx.manifest.drop_slot(&slot_id);
                outcome.evicted.push(slot_id);
            }
            Ok(false) => {}
            Err(e) => eprintln!("repo pool reclaim: keeping slot {slot_id}; eviction failed ({e})"),
        }
    }
    if !outcome.is_empty() {
        tx.save()?;
    }
    Ok(outcome)
}

async fn evict_slot(
    layout: &RepoPoolLayout,
    m: &RepoPoolManifest,
    slot_id: &str,
) -> Result<bool, PoolError> {
    let (parsed, wt) = layout.parse_slot_path(slot_id)?;
    if !wt.exists() {
        return Ok(true);
    }
    if read_linked_worktree_admin_pointer(&wt).is_ok_and(|admin| !admin.exists()) {
        let archive = layout.pool_root().join(ORPHANED_DIR);
        let moved = create_component_dir_checked(layout.trusted_pools_root(), &archive)
            .and_then(|()| std::fs::rename(&wt, archive.join(slot_id)).pool_err(E::Io, "archive"));
        if let Err(e) = moved {
            eprintln!("repo pool reclaim: keeping orphaned slot {slot_id} ({e})");
            return Ok(false);
        }
        return Ok(true);
    }
    let snapshot = match snapshot_if_needed(&wt, slot_id).await {
        Ok(s) => s,
        Err(e) => {
            eprintln!("repo pool reclaim: keeping slot {slot_id}; snapshot failed ({e})");
            return Ok(false);
        }
    };
    let mut recorded_over = None;
    if let (Some(b), Some(s)) = (m.bindings_for_slot(slot_id).next(), m.slots.get(slot_id)) {
        let res = match capture_rehydrate_record(&wt, b, s, snapshot).await {
            Ok(rec) => load_rehydrate_records(layout).and_then(|mut rs| {
                let prev = rs.clone();
                remember_shared_rehydrate_records(&mut rs, m, rec)?;
                save_rehydrate_records(layout, &rs)?;
                Ok(prev)
            }),
            Err(e) => Err(e),
        };
        match res {
            Ok(prev) => recorded_over = Some(prev),
            Err(e) => {
                eprintln!("repo pool reclaim: keeping slot {slot_id}; rehydrate failed ({e})");
                return Ok(false);
            }
        }
    }
    let removed = match registered_base_repo_for_worktree(&wt).await {
        Ok(base_repo) => try_safe_remove_created_worktree(layout, &base_repo, &wt, &parsed).await,
        Err(e) => Err(e),
    };
    if let Err(e) = removed {
        if let Some(prev) = recorded_over
            && is_formal_linked_worktree(&wt)
            && let Err(re) = save_rehydrate_records(layout, &prev)
        {
            eprintln!("repo pool reclaim: slot {slot_id} kept tree; retract failed ({re})");
        }
        return Err(e);
    }
    Ok(true)
}

pub(super) async fn reclaim_pool_slots_at(
    pools_root: &Path,
    live: &PoolLiveness,
    keep_idle: usize,
) -> PoolReclaimOutcome {
    let mut outcome = PoolReclaimOutcome::default();
    for layout in pool_layouts_at(pools_root) {
        match reclaim_pool_slots_one(&layout, live, keep_idle).await {
            Ok(one) => outcome.absorb(one),
            Err(e) => eprintln!(
                "repo pool reclaim: skipped pool {}: {e}",
                layout.repo_key().as_str()
            ),
        }
    }
    outcome
}

pub(crate) async fn reclaim_pool_slots(
    live: &PoolLiveness,
    keep_idle: usize,
) -> PoolReclaimOutcome {
    match default_repo_pools_root() {
        Ok(root) => reclaim_pool_slots_at(&root, live, keep_idle).await,
        Err(_) => PoolReclaimOutcome::default(),
    }
}

pub(crate) fn pool_base_repos_at(pools_root: &Path) -> Vec<PathBuf> {
    pool_layouts_at(pools_root)
        .iter()
        .filter_map(peek_pinned_base_repo)
        .collect()
}

pub(crate) fn log_pool_reclaim_outcome(outcome: &PoolReclaimOutcome) {
    if !outcome.is_empty() {
        eprintln!(
            "repo pool reclaim: returned {:?} stranded lease(s), evicted {:?}, pruned {:?} missing record(s)",
            outcome.demoted, outcome.evicted, outcome.pruned
        );
    }
}
