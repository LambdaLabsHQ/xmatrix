//! Owner worktree actions from the Machine page: list trees with size/unlanded/
//! in-use probes, reclaim chosen foreign trees, and toggle foreign auto-reclaim.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde_json::{Value, json};

use crate::git::str_enum;
use crate::machine_worktrees::{
    self, MachineWorktree, busy_dirs, machine_worktrees, path_in_use, reclaim_foreign_worktrees,
    set_foreign_auto_reclaim,
};
use crate::run_worktree;

const INVENTORY_TREES_MAX: usize = 1_000;
const SIZE_BUDGET: Duration = Duration::from_secs(90);
const PROBE_CONCURRENCY: usize = 8;
const LISTING_BYTES_MAX: usize = 640 * 1024;

str_enum! {
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum WorktreeActionKind {
        List => "list",
        Reclaim => "reclaim",
        AutoReclaimOn => "auto_reclaim_on",
        AutoReclaimOff => "auto_reclaim_off",
    }
}

pub async fn execute_worktree_action(
    action: WorktreeActionKind,
    paths: &[String],
    live_cwds: &HashSet<PathBuf>,
) -> Value {
    let outcome = match action {
        WorktreeActionKind::List => list(live_cwds).await,
        WorktreeActionKind::Reclaim => reclaim(paths, live_cwds).await,
        WorktreeActionKind::AutoReclaimOn | WorktreeActionKind::AutoReclaimOff => {
            let on = action == WorktreeActionKind::AutoReclaimOn;
            set_foreign_auto_reclaim(on).map(|()| json!({ "foreignAutoReclaim": on }))
        }
    };
    let mut result = match outcome {
        Ok(Value::Object(fields)) => Value::Object(fields),
        Ok(_) => json!({}),
        Err(error) => json!({ "status": "failed", "error": bounded(&error) }),
    };
    result["action"] = json!(action.as_str());
    if result.get("status").is_none() {
        result["status"] = json!("succeeded");
    }
    result
}

fn bounded(text: &str) -> String {
    let clean = crate::failure_detail::sanitize(text, 1_000);
    if clean.trim().is_empty() {
        "failed".to_string()
    } else {
        clean
    }
}

async fn list(live_cwds: &HashSet<PathBuf>) -> Result<Value, String> {
    let foreign_auto_reclaim = machine_worktrees::foreign_auto_reclaim_enabled()?;
    let known: Vec<PathBuf> = live_cwds.iter().cloned().collect();
    let mut trees = machine_worktrees(&known).await;
    let mut truncated = trees.len() > INVENTORY_TREES_MAX;
    trees.truncate(INVENTORY_TREES_MAX);
    let busy = busy_dirs(live_cwds);
    let probes = probe_trees(&trees, Instant::now() + SIZE_BUDGET).await;
    let mut entries: Vec<Value> = trees
        .iter()
        .zip(probes)
        .map(|(tree, (size, unlanded))| {
            let mut entry = json!({
                "path": tree.path.to_string_lossy(),
                "origin": tree.origin.label(),
                "locked": tree.locked.is_some(),
                "missing": tree.missing,
                "inUse": !tree.missing && path_in_use(&tree.path, &busy),
            });
            for (key, val) in [
                (
                    "branch",
                    tree.branch
                        .as_deref()
                        .filter(|b| !b.is_empty())
                        .map(|b| json!(b)),
                ),
                ("idleSecs", tree.idle_secs.map(|v| json!(v))),
                ("sizeBytes", size.map(|v| json!(v))),
                ("unlanded", unlanded.map(|v| json!(v))),
            ] {
                if let Some(val) = val {
                    entry[key] = val;
                }
            }
            entry
        })
        .collect();
    let mut bytes: usize = entries.iter().map(|e| e.to_string().len() + 1).sum();
    while bytes > LISTING_BYTES_MAX {
        let Some(entry) = entries.pop() else { break };
        bytes -= entry.to_string().len() + 1;
        truncated = true;
    }
    let mut inventory = json!({
        "capturedAt": time::OffsetDateTime::now_utc()
            .replace_nanosecond(0)
            .ok()
            .and_then(|now| now.format(&time::format_description::well_known::Rfc3339).ok())
            .unwrap_or_default(),
        "foreignAutoReclaim": foreign_auto_reclaim,
        "trees": entries,
    });
    if truncated {
        inventory["truncated"] = json!(true);
    }
    Ok(json!({ "inventory": inventory }))
}

async fn probe_trees(
    trees: &[MachineWorktree],
    deadline: Instant,
) -> Vec<(Option<u64>, Option<bool>)> {
    let permits = Arc::new(tokio::sync::Semaphore::new(PROBE_CONCURRENCY));
    let mut tasks = tokio::task::JoinSet::new();
    for (index, tree) in trees.iter().enumerate() {
        if tree.missing {
            continue;
        }
        let (path, permits) = (tree.path.clone(), permits.clone());
        tasks.spawn(async move {
            let Ok(_permit) = permits.acquire_owned().await else {
                return (index, None, None);
            };
            if Instant::now() >= deadline {
                return (index, None, None);
            }
            let unlanded = run_worktree::reclaim_linked_worktree(&path, false, "probe")
                .await
                .ok();
            let walk = path.clone();
            let size = tokio::task::spawn_blocking(move || disk_usage(&walk, deadline))
                .await
                .ok()
                .flatten();
            (index, size, unlanded)
        });
    }
    let mut probes = vec![(None, None); trees.len()];
    while let Some(joined) = tasks.join_next().await {
        if let Ok((index, size, unlanded)) = joined {
            probes[index] = (size, unlanded);
        }
    }
    probes
}

fn disk_usage(root: &Path, deadline: Instant) -> Option<u64> {
    let (mut total, mut stack, mut seen) = (0u64, vec![root.to_path_buf()], 0u32);
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            seen = seen.wrapping_add(1);
            if seen.is_multiple_of(4_096) && Instant::now() >= deadline {
                return None;
            }
            let Ok(metadata) = entry.metadata() else {
                continue;
            };
            if metadata.is_dir() {
                stack.push(entry.path());
            } else {
                total = total.saturating_add(allocated(&metadata));
            }
        }
    }
    Some(total)
}

#[cfg(unix)]
fn allocated(metadata: &std::fs::Metadata) -> u64 {
    use std::os::unix::fs::MetadataExt;
    metadata.blocks().saturating_mul(512)
}

#[cfg(not(unix))]
fn allocated(metadata: &std::fs::Metadata) -> u64 {
    metadata.len()
}

async fn reclaim(paths: &[String], live_cwds: &HashSet<PathBuf>) -> Result<Value, String> {
    let known: Vec<PathBuf> = live_cwds.iter().cloned().collect();
    let asked: HashSet<&str> = paths.iter().map(String::as_str).collect();
    let (mut kept, mut chosen, mut found) = (Vec::new(), Vec::new(), HashSet::new());
    for tree in machine_worktrees(&known).await {
        let path = tree.path.to_string_lossy().to_string();
        if !asked.contains(path.as_str()) || !found.insert(path.clone()) {
            continue;
        }
        let reason = if tree.origin.managed_by_xmatrix() {
            Some("xMatrix cleans up its own worktrees")
        } else if tree.missing {
            Some("its folder is already gone")
        } else if tree.idle_secs.is_none() {
            Some("could not tell when it was last used")
        } else {
            None
        };
        if let Some(reason) = reason {
            kept.push(json!({ "path": path, "reason": reason }));
        } else {
            chosen.push(tree);
        }
    }
    for path in paths {
        if !found.contains(path) {
            kept.push(json!({ "path": path, "reason": "no longer a worktree on this machine" }));
        }
    }
    let outcome = reclaim_foreign_worktrees(&chosen, live_cwds, None, Duration::ZERO, true).await;
    kept.extend(
        outcome
            .in_use
            .iter()
            .map(|p| json!({ "path": p.to_string_lossy(), "reason": "in use" })),
    );
    kept.extend(
        outcome
            .skipped
            .iter()
            .map(|(p, r)| json!({ "path": p.to_string_lossy(), "reason": bounded(r) })),
    );
    let reclaimed: Vec<Value> = outcome
        .reclaimed
        .iter()
        .map(|p| json!({ "path": p.to_string_lossy(), "snapshotted": outcome.snapshotted.contains(p) }))
        .collect();
    Ok(json!({ "reclaimed": reclaimed, "kept": kept }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use xmatrix_test_support::{TempDir, git};

    #[test]
    fn redacts_credentials_and_counts_nested_disk_usage() {
        let r = bounded(
            "fatal: 'https://x:ghs_secret123@github.com/acme/app.git/'\nAuthorization: Bearer abc",
        );
        assert!(
            !r.contains("ghs_secret123")
                && !r.contains("abc")
                && r.contains("github.com/acme/app.git")
        );
        assert_eq!(bounded("\u{1b}"), "failed");

        let dir = TempDir::new("disk-usage");
        fs::create_dir_all(dir.join("a/b")).unwrap();
        fs::write(dir.join("a/b/file"), vec![1u8; 64 * 1024]).unwrap();
        assert!(disk_usage(&dir, Instant::now() + Duration::from_secs(30)).unwrap() >= 64 * 1024);
    }

    #[tokio::test]
    async fn reclaim_acts_only_on_listed_foreign_trees_it_was_asked_for() {
        if !git::available() {
            return;
        }
        let dir = TempDir::new("worktree-action-reclaim");
        let (repo, remote, chosen, other) = (
            dir.join("repo"),
            dir.join("remote.git"),
            dir.join("chosen"),
            dir.join("other"),
        );
        fs::create_dir_all(&repo).unwrap();
        fs::create_dir_all(&remote).unwrap();
        git::seed_remote(&remote, &repo);
        for t in [&chosen, &other] {
            git::run(&repo, &["worktree", "add", "--detach", t.to_str().unwrap()]);
        }
        let out = git::command()
            .args(["worktree", "list", "--porcelain"])
            .current_dir(&repo)
            .output()
            .unwrap();
        let chosen_path = String::from_utf8(out.stdout)
            .unwrap()
            .lines()
            .filter_map(|l| l.strip_prefix("worktree "))
            .find(|p| p.ends_with("chosen"))
            .unwrap()
            .to_string();
        let live: HashSet<PathBuf> = [repo].into_iter().collect();
        let res = execute_worktree_action(
            WorktreeActionKind::Reclaim,
            &[chosen_path.clone(), "/nowhere/at/all".into()],
            &live,
        )
        .await;
        assert_eq!(res["status"], "succeeded");
        assert_eq!(res["reclaimed"][0]["path"], chosen_path);
        assert!(!chosen.exists() && other.exists());
        assert!(
            res["kept"]
                .as_array()
                .unwrap()
                .iter()
                .any(|e| e["path"] == "/nowhere/at/all")
        );
    }
}
