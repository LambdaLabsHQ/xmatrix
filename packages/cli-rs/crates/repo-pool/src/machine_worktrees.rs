//! Every linked worktree on this machine, whoever created it.

use std::collections::{BTreeSet, HashSet};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;

use crate::git::{
    GitRepo, canonical_lossy, parse_worktree_porcelain, read_json_optional, str_enum,
};
use crate::repo_pool;
use crate::run_worktree;

const POLICY_FILE: &str = "worktree-policy.json";
const FOREIGN_AUTO_RECLAIM_KEY: &str = "foreignAutoReclaim";
const HARNESS_ROOT_DEPTH: usize = 3;

str_enum! {
    #[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
    #[serde(rename_all = "kebab-case")]
    pub enum WorktreeOrigin {
        RepoPool => "repo-pool",
        RunWorktree => "run-worktree",
        ClaudeCode => "claude-code",
        Codex => "codex",
        Cursor => "cursor",
        Manual => "manual",
    }
}

impl WorktreeOrigin {
    pub fn label(self) -> &'static str {
        self.as_str()
    }

    pub(crate) fn managed_by_xmatrix(self) -> bool {
        matches!(self, Self::RepoPool | Self::RunWorktree)
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineWorktree {
    pub path: PathBuf,
    pub repository: PathBuf,
    pub origin: WorktreeOrigin,
    pub branch: Option<String>,
    pub locked: Option<String>,
    pub missing: bool,
    pub idle_secs: Option<u64>,
}

#[derive(Debug, Clone)]
pub(crate) struct InventoryRoots {
    pub pools_root: Option<PathBuf>,
    pub run_worktrees_root: PathBuf,
    pub managed_repos_root: PathBuf,
    pub codex_worktrees_root: Option<PathBuf>,
    pub cursor_worktrees_root: Option<PathBuf>,
}

impl InventoryRoots {
    pub fn current() -> Self {
        let home = dirs::home_dir();
        Self {
            pools_root: repo_pool::default_repo_pools_root().ok(),
            run_worktrees_root: run_worktree::run_worktrees_root(),
            managed_repos_root: run_worktree::managed_repos_root(),
            codex_worktrees_root: home.as_ref().map(|h| h.join(".codex").join("worktrees")),
            cursor_worktrees_root: home.as_ref().map(|h| h.join(".cursor").join("worktrees")),
        }
    }

    fn classify(&self, path: &Path) -> WorktreeOrigin {
        let path = canonical_lossy(path);
        let under = |r: &Option<PathBuf>| {
            r.as_ref()
                .is_some_and(|r| path.starts_with(canonical_lossy(r)))
        };
        if under(&self.pools_root) {
            WorktreeOrigin::RepoPool
        } else if path.starts_with(canonical_lossy(&self.run_worktrees_root)) {
            WorktreeOrigin::RunWorktree
        } else if under(&self.codex_worktrees_root) {
            WorktreeOrigin::Codex
        } else if under(&self.cursor_worktrees_root) {
            WorktreeOrigin::Cursor
        } else if path.ancestors().any(|a| a.ends_with(".claude/worktrees")) {
            WorktreeOrigin::ClaudeCode
        } else {
            WorktreeOrigin::Manual
        }
    }
}

pub async fn machine_worktrees(known_cwds: &[PathBuf]) -> Vec<MachineWorktree> {
    machine_worktrees_at(&InventoryRoots::current(), known_cwds).await
}

pub(crate) async fn machine_worktrees_at(
    roots: &InventoryRoots,
    known_cwds: &[PathBuf],
) -> Vec<MachineWorktree> {
    let mut trees = Vec::new();
    for repo in known_repositories(roots, known_cwds).await {
        let Ok(listing) = GitRepo(&repo)
            .str_local(&["worktree", "list", "--porcelain"])
            .await
        else {
            continue;
        };
        for e in parse_worktree_porcelain(&listing).into_iter().skip(1) {
            let missing = !e.path.exists();
            trees.push(MachineWorktree {
                origin: roots.classify(&e.path),
                idle_secs: (!missing)
                    .then(|| repo_pool::slot_idle_for(&e.path).map(|d| d.as_secs()))
                    .flatten(),
                repository: repo.clone(),
                path: e.path,
                branch: e.branch,
                locked: e.locked,
                missing,
            });
        }
    }
    trees.sort_by(|a, b| a.origin.cmp(&b.origin).then_with(|| a.path.cmp(&b.path)));
    trees
}

async fn known_repositories(roots: &InventoryRoots, known_cwds: &[PathBuf]) -> Vec<PathBuf> {
    let mut cands = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&roots.managed_repos_root) {
        cands.extend(
            entries
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.join(".git").is_dir()),
        );
    }
    if let Some(pr) = &roots.pools_root {
        cands.extend(repo_pool::pool_base_repos_at(pr));
    }
    for root in [&roots.codex_worktrees_root, &roots.cursor_worktrees_root]
        .into_iter()
        .flatten()
    {
        collect_linked_trees(root, HARNESS_ROOT_DEPTH, &mut cands);
    }
    cands.extend(known_cwds.iter().filter(|c| c.is_dir()).cloned());

    let mut repos = BTreeSet::new();
    for c in cands {
        if let Ok(common) = GitRepo(&c).common_dir().await {
            repos.insert(canonical_lossy(Path::new(&common)));
        }
    }
    repos.into_iter().collect()
}

fn collect_linked_trees(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if dir.join(".git").is_file() {
        out.push(dir.to_path_buf());
        return;
    }
    if depth == 0 {
        return;
    }
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            if entry.file_type().is_ok_and(|k| k.is_dir()) {
                collect_linked_trees(&entry.path(), depth - 1, out);
            }
        }
    }
}

pub fn foreign_auto_reclaim_enabled() -> Result<bool, String> {
    read_foreign_auto_reclaim(&policy_path())
}

pub fn set_foreign_auto_reclaim(enabled: bool) -> Result<(), String> {
    write_foreign_auto_reclaim(&policy_path(), enabled)
}

fn policy_path() -> PathBuf {
    xmatrix_cli_core::config::config_dir().join(POLICY_FILE)
}

fn read_policy_doc(path: &Path) -> Result<Option<serde_json::Value>, String> {
    read_json_optional(path, "invalid worktree policy JSON")
}

fn read_foreign_auto_reclaim(path: &Path) -> Result<bool, String> {
    match read_policy_doc(path)?
        .as_ref()
        .and_then(|d| d.get(FOREIGN_AUTO_RECLAIM_KEY))
    {
        None => Ok(false),
        Some(serde_json::Value::Bool(on)) => Ok(*on),
        Some(_) => Err(format!(
            "{} has non-boolean {FOREIGN_AUTO_RECLAIM_KEY}",
            path.display()
        )),
    }
}

fn write_foreign_auto_reclaim(path: &Path, enabled: bool) -> Result<(), String> {
    let mut doc = read_policy_doc(path)?.unwrap_or_else(|| serde_json::json!({}));
    doc.as_object_mut()
        .ok_or_else(|| format!("{} is not a JSON object", path.display()))?
        .insert(
            FOREIGN_AUTO_RECLAIM_KEY.into(),
            serde_json::Value::Bool(enabled),
        );
    xmatrix_cli_core::config::write_json_atomically(path, &doc)
}

#[derive(Debug, Default)]
pub struct ForeignReclaimOutcome {
    pub apply: bool,
    pub reclaimed: Vec<PathBuf>,
    pub snapshotted: Vec<PathBuf>,
    pub in_use: Vec<PathBuf>,
    pub skipped: Vec<(PathBuf, String)>,
}

pub(crate) fn busy_dirs(live_cwds: &HashSet<PathBuf>) -> Vec<PathBuf> {
    let mut busy: Vec<PathBuf> = live_cwds.iter().map(|c| canonical_lossy(c)).collect();
    busy.extend(process_cwds());
    busy
}

pub(crate) fn path_in_use(path: &Path, busy: &[PathBuf]) -> bool {
    let canon = canonical_lossy(path);
    busy.iter().any(|cwd| cwd.starts_with(&canon))
}

pub async fn reclaim_foreign_worktrees(
    trees: &[MachineWorktree],
    live_cwds: &HashSet<PathBuf>,
    origins: Option<&[WorktreeOrigin]>,
    min_idle: Duration,
    apply: bool,
) -> ForeignReclaimOutcome {
    let busy = busy_dirs(live_cwds);
    let mut out = ForeignReclaimOutcome {
        apply,
        ..Default::default()
    };
    for t in trees {
        if t.origin.managed_by_xmatrix()
            || t.missing
            || origins.is_some_and(|o| !o.contains(&t.origin))
            || t.idle_secs
                .is_none_or(|i| Duration::from_secs(i) < min_idle)
        {
            continue;
        }
        if path_in_use(&t.path, &busy) {
            out.in_use.push(t.path.clone());
            continue;
        }
        match run_worktree::reclaim_linked_worktree(&t.path, apply, &snapshot_name(t)).await {
            Ok(snapped) => {
                if snapped {
                    out.snapshotted.push(t.path.clone());
                }
                out.reclaimed.push(t.path.clone());
            }
            Err(r) => out.skipped.push((t.path.clone(), r)),
        }
    }
    out
}

fn snapshot_name(t: &MachineWorktree) -> String {
    let safe: String = t
        .path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '-' | '_') {
                c
            } else {
                '-'
            }
        })
        .collect();
    let digest = xmatrix_cli_core::hex::sha256_hex(t.path.to_string_lossy().as_bytes());
    format!("foreign/{}/{safe}-{}", t.origin.label(), &digest[..8])
}

#[cfg(target_os = "linux")]
pub(crate) fn process_cwds() -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir("/proc") else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|e| {
            e.file_name()
                .to_str()
                .is_some_and(|n| n.bytes().all(|b| b.is_ascii_digit()))
        })
        .filter_map(|e| std::fs::read_link(e.path().join("cwd")).ok())
        .collect()
}

#[cfg(not(target_os = "linux"))]
pub(crate) fn process_cwds() -> Vec<PathBuf> {
    Vec::new()
}

pub(crate) async fn reclaim_foreign_worktrees_if_enabled(
    live_cwds: &HashSet<PathBuf>,
    min_idle: Duration,
) -> Option<ForeignReclaimOutcome> {
    match foreign_auto_reclaim_enabled() {
        Ok(true) => {}
        Ok(false) => return None,
        Err(e) => {
            eprintln!("worktree reclaim: not reclaiming foreign worktrees: {e}");
            return None;
        }
    }
    let known: Vec<PathBuf> = live_cwds.iter().cloned().collect();
    let trees = machine_worktrees(&known).await;
    Some(reclaim_foreign_worktrees(&trees, live_cwds, None, min_idle, true).await)
}

pub(crate) fn log_foreign_reclaim_outcome(o: &ForeignReclaimOutcome) {
    if !o.reclaimed.is_empty() || !o.skipped.is_empty() {
        eprintln!(
            "worktree reclaim: foreign trees reclaimed {:?} (snapshotted {:?}), in use {:?}, skipped {:?}",
            o.reclaimed, o.snapshotted, o.in_use, o.skipped
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use xmatrix_test_support::{TempDir, git};

    fn published_repo(dir: &Path) {
        let remote = dir.with_extension("remote.git");
        fs::create_dir_all(&remote).unwrap();
        git::seed_remote(&remote, dir);
    }
    fn add_wt(base: &Path, path: &Path) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        let arg = path.display().to_string();
        git::run(base, &["worktree", "add", "--detach", "-q", &arg, "HEAD"]);
    }
    fn roots_under(s: &Path) -> InventoryRoots {
        InventoryRoots {
            pools_root: Some(s.join("repo-pools")),
            run_worktrees_root: s.join("xmatrix/worktrees"),
            managed_repos_root: s.join("xmatrix/repos"),
            codex_worktrees_root: Some(s.join("codex/worktrees")),
            cursor_worktrees_root: Some(s.join("cursor/worktrees")),
        }
    }

    #[test]
    fn porcelain_parsing_layout_classification_and_policy_file() {
        let listing = "worktree /repo\nHEAD abc\nbranch refs/heads/main\n\nworktree /tmp/fix\nHEAD def\ndetached\nlocked held by me\n\nworktree /tmp/gone\nHEAD 123\nbranch refs/heads/feat/x\nprunable gone";
        let trees = parse_worktree_porcelain(listing);
        assert_eq!(trees.len(), 3);
        assert_eq!(trees[0].branch.as_deref(), Some("main"));
        assert_eq!(trees[1].path, PathBuf::from("/tmp/fix"));
        assert_eq!(trees[1].branch, None);
        assert_eq!(trees[1].locked.as_deref(), Some("held by me"));
        assert_eq!(trees[2].branch.as_deref(), Some("feat/x"));

        let s = TempDir::new("classify");
        let roots = roots_under(&s);
        use WorktreeOrigin as O;
        for (p, origin) in [
            (s.join("repo-pools/b43d/abf4"), O::RepoPool),
            (s.join("xmatrix/worktrees/run-1"), O::RunWorktree),
            (s.join("codex/worktrees/a1/repo"), O::Codex),
            (s.join("cursor/worktrees/repo/x"), O::Cursor),
            (
                s.join("xmatrix/repos/r/.claude/worktrees/a1"),
                O::ClaudeCode,
            ),
            (PathBuf::from("/tmp/some-fix"), O::Manual),
        ] {
            assert_eq!(roots.classify(&p), origin, "{}", p.display());
        }

        let path = s.join(POLICY_FILE);
        assert!(!read_foreign_auto_reclaim(&path).unwrap());
        fs::write(&path, r#"{"other": 1}"#).unwrap();
        assert!(!read_foreign_auto_reclaim(&path).unwrap());
        write_foreign_auto_reclaim(&path, true).unwrap();
        assert!(read_foreign_auto_reclaim(&path).unwrap());
        let doc: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(doc["other"], 1);
        write_foreign_auto_reclaim(&path, false).unwrap();
        assert!(!read_foreign_auto_reclaim(&path).unwrap());
        fs::write(&path, "not json").unwrap();
        assert!(read_foreign_auto_reclaim(&path).is_err());
        assert!(write_foreign_auto_reclaim(&path, true).is_err());
    }

    #[tokio::test]
    async fn inventories_and_reclaims_only_foreign_trees() {
        if !git::available() {
            return;
        }
        let s = TempDir::new("inventory");
        let roots = roots_under(&s);
        let base = roots.managed_repos_root.join("owner-repo");
        fs::create_dir_all(&base).unwrap();
        published_repo(&base);
        let run_t = roots.run_worktrees_root.join("run-abc");
        let claude_t = base.join(".claude/worktrees/agent-1");
        let manual_t = s.join("tmp/fix");
        let busy_t = s.join("tmp/busy");
        for t in [&run_t, &claude_t, &manual_t, &busy_t] {
            add_wt(&base, t);
        }
        fs::write(manual_t.join("wip.txt"), "unlanded").unwrap();

        let outside = s.join("outside-repo");
        fs::create_dir_all(&outside).unwrap();
        published_repo(&outside);
        let codex_t = roots
            .codex_worktrees_root
            .as_ref()
            .unwrap()
            .join("a1/outside-repo");
        add_wt(&outside, &codex_t);

        let trees = machine_worktrees_at(&roots, &[]).await;
        let origin = |p: &Path| {
            trees
                .iter()
                .find(|t| canonical_lossy(&t.path) == canonical_lossy(p))
                .map(|t| t.origin)
        };
        assert_eq!(origin(&run_t), Some(WorktreeOrigin::RunWorktree));
        assert_eq!(origin(&claude_t), Some(WorktreeOrigin::ClaudeCode));
        assert_eq!(origin(&manual_t), Some(WorktreeOrigin::Manual));
        assert_eq!(origin(&codex_t), Some(WorktreeOrigin::Codex));
        assert_eq!(origin(&base), None);

        let live: HashSet<PathBuf> = [busy_t.clone()].into_iter().collect();
        let dry = reclaim_foreign_worktrees(&trees, &live, None, Duration::ZERO, false).await;
        assert!(dry.reclaimed.len() == 3 && manual_t.exists());

        let out = reclaim_foreign_worktrees(&trees, &live, None, Duration::ZERO, true).await;
        let in_use: Vec<_> = out.in_use.iter().map(|p| canonical_lossy(p)).collect();
        assert_eq!(in_use, [canonical_lossy(&busy_t)]);
        assert!(run_t.exists() && busy_t.exists());
        assert!(!claude_t.exists() && !manual_t.exists() && !codex_t.exists());
        let snapped: Vec<_> = out
            .snapshotted
            .iter()
            .filter_map(|p| p.file_name())
            .collect();
        assert_eq!(snapped, [std::ffi::OsStr::new("fix")]);
        let mut cmd = git::command();
        cmd.arg("-C").arg(&base).args([
            "for-each-ref",
            "--format=%(refname)",
            "refs/xmatrix/snapshot/",
        ]);
        let refs = cmd.output().unwrap();
        let out_s = String::from_utf8_lossy(&refs.stdout);
        assert!(out_s.contains("refs/xmatrix/snapshot/foreign/manual/fix-"));
        let aged =
            reclaim_foreign_worktrees(&trees, &live, None, Duration::from_secs(3600), true).await;
        assert!(aged.reclaimed.is_empty());
    }
}
