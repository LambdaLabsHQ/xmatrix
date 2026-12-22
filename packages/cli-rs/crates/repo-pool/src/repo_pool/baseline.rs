//! Presentation evidence for the recorded checkout base (never execution authority).

use std::path::Path;

use serde::{Deserialize, Serialize};
use xmatrix_cli_core::hex::sha256_hex;

use super::rehydrate::load_rehydrate_records;
use super::store::{
    ManifestTx, load_pool_json, require_base_pair, save_pool_json, validate_base_ref,
    validate_binding_field, validate_oid, validate_updated_at,
};
use super::types::{
    LeaseRequest, LeaseResult, PoolError, PoolErrorCode as E, RepoPoolLayout, SlotId,
};
use super::worktree::{
    ResolvedBase, confirm_origin_default_once, fetch_repo_for_pool, proven_ancestor,
};
use crate::git::GIT_LOCAL_TIMEOUT;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryBaseline {
    pub base_ref: String,
    pub base_oid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub confirmed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub history_rewritten: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub remote: Option<ConfirmedRemoteBase>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub relationship: Option<BaseRelationship>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notice_key: Option<String>,
    #[serde(skip)]
    pub warn_agent: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfirmedRemoteBase {
    pub base_ref: String,
    pub base_oid: String,
    pub confirmed_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BaseRelationship {
    Ancestor,
    Diverged,
    Unknown,
}

impl RepositoryBaseline {
    fn recorded(base_ref: String, base_oid: String) -> Self {
        Self {
            base_ref,
            base_oid,
            confirmed_at: None,
            history_rewritten: None,
            remote: None,
            relationship: None,
            notice_key: None,
            warn_agent: false,
        }
    }
}

impl ResolvedBase {
    pub(super) fn baseline(&self) -> RepositoryBaseline {
        RepositoryBaseline {
            confirmed_at: Some(self.confirmed_at.clone()),
            history_rewritten: self.history_rewritten,
            ..RepositoryBaseline::recorded(self.base_ref.clone(), self.oid.clone())
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BaselineReceipt {
    slot_id: String,
    task_key: String,
    baseline: RepositoryBaseline,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    warning_run_id: Option<String>,
}

const BASELINE_RECEIPTS_FILE: &str = "baseline-evidence.json";
const MAX_BASELINE_RECEIPTS: usize = 512;

fn load_baseline_receipts(layout: &RepoPoolLayout) -> Result<Vec<BaselineReceipt>, PoolError> {
    let Some(records) = load_pool_json::<Vec<BaselineReceipt>>(
        layout.pool_root(),
        BASELINE_RECEIPTS_FILE,
        "baseline evidence",
    )?
    else {
        return Ok(Vec::new());
    };
    if records.len() > MAX_BASELINE_RECEIPTS {
        return Err(E::ManifestCorrupt.err("too many baseline receipts"));
    }
    for r in &records {
        SlotId::parse(&r.slot_id)?;
        validate_binding_field("sessionKey", &r.task_key)?;
        validate_base_ref(&r.baseline.base_ref)?;
        validate_oid(&r.baseline.base_oid)?;
        if r.baseline.remote.is_some()
            || r.baseline.relationship.is_some()
            || r.baseline.notice_key.is_some()
        {
            return Err(E::ManifestCorrupt.err("baseline receipt contains transient evidence"));
        }
        if let Some(at) = &r.baseline.confirmed_at {
            validate_updated_at(at)?;
        }
        if let Some(run) = &r.warning_run_id {
            validate_binding_field("runId", run)?;
        }
    }
    Ok(records)
}

fn save_baseline_receipts(
    layout: &RepoPoolLayout,
    records: &[BaselineReceipt],
) -> Result<(), PoolError> {
    if records.len() > MAX_BASELINE_RECEIPTS {
        return Err(E::Internal.err("baseline receipt bound exceeded"));
    }
    save_pool_json(
        layout.pool_root(),
        BASELINE_RECEIPTS_FILE,
        &records,
        "baseline evidence",
        false,
    )
}

pub async fn observe_lease_baseline_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    request: &LeaseRequest,
    lease: &LeaseResult,
    continued: bool,
) -> Result<RepositoryBaseline, PoolError> {
    let recorded = {
        let tx = ManifestTx::open_required(layout).await?;
        recorded_lease_base(&tx, request, Some(lease.slot_id.as_str()))?
    };
    let fetch_repo = fetch_repo_for_pool(layout, base_repo);
    let remote = if continued {
        tokio::time::timeout(
            GIT_LOCAL_TIMEOUT,
            confirm_origin_default_once(&fetch_repo, false),
        )
        .await
        .ok()
        .and_then(Result::ok)
    } else {
        None
    };
    let relationship = if continued {
        let anc = match remote.as_ref() {
            Some(r) => tokio::time::timeout(
                GIT_LOCAL_TIMEOUT,
                proven_ancestor(&fetch_repo, &recorded.1, &r.oid),
            )
            .await
            .ok()
            .flatten(),
            None => None,
        };
        Some(match anc {
            Some(true) => BaseRelationship::Ancestor,
            Some(false) => BaseRelationship::Diverged,
            None => BaseRelationship::Unknown,
        })
    } else {
        None
    };

    let tx = ManifestTx::open_required(layout).await?;
    if recorded_lease_base(&tx, request, Some(lease.slot_id.as_str()))? != recorded {
        return Err(E::InvalidBinding.err("baseline changed during observation"));
    }
    let evicted = load_rehydrate_records(layout)?;
    let mut records = load_baseline_receipts(layout)?;
    records.retain(|r| {
        tx.manifest.slots.contains_key(&r.slot_id)
            || evicted.iter().any(|old| old.slot_id == r.slot_id)
    });
    let slot_id = lease.slot_id.as_str();
    let index = records.iter().position(|r| r.slot_id == slot_id);
    let fresh_task = !continued && lease.baseline.is_some();
    let original = index.filter(|_| !fresh_task).and_then(|i| {
        let r = &records[i];
        (r.baseline.base_ref == recorded.0 && r.baseline.base_oid == recorded.1).then(|| r.clone())
    });
    let baseline = lease
        .baseline
        .clone()
        .filter(|v| v.base_ref == recorded.0 && v.base_oid == recorded.1)
        .or_else(|| original.as_ref().map(|r| r.baseline.clone()))
        .unwrap_or_else(|| RepositoryBaseline::recorded(recorded.0, recorded.1));
    let receipt = BaselineReceipt {
        slot_id: slot_id.to_string(),
        task_key: original
            .as_ref()
            .map_or_else(|| request.session_key.clone(), |r| r.task_key.clone()),
        baseline: baseline.clone(),
        warning_run_id: original.and_then(|r| r.warning_run_id),
    };
    let mut result = baseline;
    result.remote = remote.map(|r| ConfirmedRemoteBase {
        base_ref: r.base_ref,
        base_oid: r.oid,
        confirmed_at: r.confirmed_at,
    });
    result.relationship = relationship;
    if relationship == Some(BaseRelationship::Diverged) {
        let key_in = format!(
            "{}:{}:{slot_id}:{}:{}",
            layout.repo_key().as_str(),
            receipt.task_key,
            result.base_ref,
            result.base_oid
        );
        result.notice_key = Some(sha256_hex(key_in.as_bytes()));
        result.warn_agent = receipt
            .warning_run_id
            .as_deref()
            .is_none_or(|run| run == request.run_id);
    }
    match index {
        Some(i) => records[i] = receipt,
        None => records.push(receipt),
    }
    save_baseline_receipts(layout, &records)?;
    Ok(result)
}

fn recorded_lease_base(
    tx: &ManifestTx<'_>,
    request: &LeaseRequest,
    expected_slot: Option<&str>,
) -> Result<(String, String), PoolError> {
    let binding = tx.manifest.find_binding(request)?;
    if expected_slot.is_some_and(|s| s != binding.slot_id) {
        return Err(E::InvalidBinding.err("baseline slot does not match exact binding"));
    }
    require_base_pair(tx.manifest.slot(&binding.slot_id)?)
}

pub async fn acknowledge_baseline_warning_at(
    layout: &RepoPoolLayout,
    request: &LeaseRequest,
) -> Result<(), PoolError> {
    let tx = ManifestTx::open_required(layout).await?;
    let recorded = recorded_lease_base(&tx, request, None)?;
    let binding = tx.manifest.find_binding(request)?;
    let mut records = load_baseline_receipts(layout)?;
    if let Some(r) = records
        .iter_mut()
        .find(|r| r.slot_id == binding.slot_id && r.baseline.base_oid == recorded.1)
        && r.warning_run_id.is_none()
    {
        r.warning_run_id = Some(request.run_id.clone());
        save_baseline_receipts(layout, &records)?;
    }
    Ok(())
}
