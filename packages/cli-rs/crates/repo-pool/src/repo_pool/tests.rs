use std::collections::BTreeMap;
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::Duration;

use xmatrix_cli_core::fs::paths_equal_platform;
use xmatrix_cli_core::instant::now_utc_rfc3339_or_epoch as now_rfc3339;
use xmatrix_test_support::{
    EnvGuard, TempDir,
    git::{available as git_available, command as git_cmd, run as run_git},
    process_env_lock,
};

use super::baseline::*;
use super::checkout::*;
use super::handoff::*;
use super::lease::*;
use super::reclaim::*;
use super::rehydrate::*;
use super::store::*;
use super::types::*;
use super::worktree::*;
use crate::git::{
    GIT_WORKTREE_ADD_TIMEOUT, GitCommandError, GitRepo, GitRunError, classify_git_failure,
    lock_unpoisoned, parse_ls_remote_head, sanitize_detail,
};
use PoolErrorCode as E;
use SlotState as S;

macro_rules! require_git {
    () => {
        if !git_available() {
            return;
        }
    };
}

trait LeaseExt {
    fn p(&self) -> &Path;
    fn id(&self) -> &str;
}
impl LeaseExt for LeaseResult {
    fn p(&self) -> &Path {
        &self.worktree_path
    }
    fn id(&self) -> &str {
        self.slot_id.as_str()
    }
}

fn tmp(label: &str) -> TempDir {
    TempDir::short(label)
}
fn id(s: &str) -> CanonicalRepoIdentity {
    canonical_repo_identity(s).unwrap()
}
fn wr(p: &Path, body: &str) {
    fs::write(p, body).unwrap();
}
fn rd(p: &Path) -> String {
    fs::read_to_string(p).unwrap().replace("\r\n", "\n")
}
fn assert_err<T: std::fmt::Debug>(r: Result<T, PoolError>, code: PoolErrorCode) {
    assert_eq!(r.unwrap_err().code, code);
}
fn git(dir: &Path, cmd: &str) {
    let args: Vec<&str> = cmd.split_whitespace().collect();
    run_git(dir, &args);
}
fn git_out(dir: &Path, args: &[&str]) -> String {
    let out = git_cmd().arg("-C").arg(dir).args(args).output().unwrap();
    assert!(out.status.success(), "git {args:?} failed");
    String::from_utf8_lossy(&out.stdout).trim().into()
}
fn git_commit(dir: &Path, extra: &[&str], msg: &str) {
    let mut a = vec![
        "-c",
        "user.email=t@t",
        "-c",
        "user.name=T",
        "commit",
        "-qm",
        msg,
    ];
    a.extend_from_slice(extra);
    run_git(dir, &a);
}
fn commit_tree(repo: &Path, tree: &str, parent: Option<&str>, msg: &str) -> String {
    let mut a = vec![
        "-c",
        "user.name=T",
        "-c",
        "user.email=t@t",
        "commit-tree",
        tree,
    ];
    if let Some(p) = parent {
        a.extend(["-p", p]);
    }
    a.extend(["-m", msg]);
    git_out(repo, &a)
}
fn commit_remote(remote: &Path, parent: &str, msg: &str) -> String {
    commit_tree(remote, &format!("{parent}^{{tree}}"), Some(parent), msg)
}
fn rev(p: &Path, r: &str) -> String {
    git_out(p, &["rev-parse", r])
}
fn branch(p: &Path) -> String {
    git_out(p, &["symbolic-ref", "--short", "HEAD"])
}
fn set_ref(repo: &Path, name: &str, val: &str) {
    run_git(repo, &["update-ref", name, val]);
}
fn git_dir(p: &Path) -> PathBuf {
    PathBuf::from(git_out(
        p,
        &["rev-parse", "--path-format=absolute", "--git-dir"],
    ))
}
fn snap_refs(base: &Path, sid: &str, fmt: &str) -> String {
    let pat = format!("refs/xmatrix/snapshot/{sid}/");
    git_out(base, &["for-each-ref", fmt, &pat])
}
fn assert_commit_files(repo: &Path, commit: &str, pairs: &[(&str, &str)]) {
    for (file, exp) in pairs {
        assert_eq!(git_out(repo, &["show", &format!("{commit}:{file}")]), *exp);
    }
}

fn setup_base(url: &str) -> (TempDir, TempDir) {
    let (remote, seed, base) = (tmp("br"), tmp("sd"), tmp("bs"));
    git(&seed, "init -q --initial-branch=main");
    wr(&seed.join("README.md"), "v1\n");
    wr(&seed.join(".gitignore"), "node_modules/\n.env\n");
    git(&seed, "add .");
    git_commit(&seed, &[], "init");
    let r_url = remote.display().to_string();
    run_git(&seed, &["clone", "--bare", "-q", ".", &r_url]);
    let mut cmd = git_cmd();
    cmd.args(["clone", "-q", "-c", "user.email=t@t", "-c", "user.name=T"]);
    assert!(
        cmd.args([&r_url])
            .arg(base.as_os_str())
            .status()
            .unwrap()
            .success()
    );
    run_git(&base, &["remote", "set-url", "origin", url]);
    let cfg = format!("url.file://{}.insteadOf", r_url.replace('\\', "/"));
    run_git(&base, &["config", &cfg, url]);
    (base, remote)
}

fn layout_for(url: &str, pools: &Path) -> RepoPoolLayout {
    fs::create_dir_all(pools).unwrap();
    let abs = if pools.is_absolute() {
        pools.to_path_buf()
    } else {
        std::env::current_dir().unwrap().join(pools)
    };
    RepoPoolLayout::create(&abs, repo_key_id(&id(url))).unwrap()
}

fn req(s: &str) -> LeaseRequest {
    req_for(s, s)
}
fn req_for(s: &str, suf: &str) -> LeaseRequest {
    LeaseRequest {
        session_key: s.into(),
        instance_id: format!("inst-{suf}"),
        run_id: format!("run-{suf}"),
        execution_key: format!("exec-{suf}"),
    }
}
fn req_next(base: &LeaseRequest, suf: &str) -> LeaseRequest {
    LeaseRequest {
        run_id: format!("run-{suf}"),
        execution_key: format!("exec-{suf}"),
        ..base.clone()
    }
}
fn auth_of(r: &LeaseRequest, sid: &SlotId) -> BindingAuthority {
    BindingRecord::for_lease(sid, r).authority()
}
fn repl_of(rec: &RehydrateRecord) -> LeaseRequest {
    LeaseRequest {
        session_key: rec.session_key.clone(),
        instance_id: rec.instance_id.clone(),
        run_id: format!("{}-reborn", rec.run_id),
        execution_key: format!("{}-reborn", rec.execution_key),
    }
}
fn empty_manifest(ident: &CanonicalRepoIdentity, version: u8) -> RepoPoolManifest {
    RepoPoolManifest {
        version,
        canonical_repo_identity: ident.as_str().into(),
        repo_key_id: repo_key_id(ident).as_str().into(),
        base_repo_path: None,
        slots: BTreeMap::new(),
        bindings: Vec::new(),
    }
}
fn sample_slot(slot_id: &str, state: SlotState) -> SlotRecord {
    SlotRecord {
        slot_id: slot_id.into(),
        state,
        last_base_ref: None,
        last_base_oid: None,
        updated_at: now_rfc3339(),
        quarantine_code: None,
        spawn_claim_token: None,
        last_returned_binding: None,
    }
}
fn claims(ids: &[&str]) -> PoolLiveness {
    PoolLiveness {
        slot_ids: ids.iter().map(|s| (*s).into()).collect(),
        ..Default::default()
    }
}
fn no_idle_floors() -> EnvGuard {
    EnvGuard::new()
        .set(REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV, "0")
        .set(REPO_POOL_EVICT_MIN_IDLE_SECS_ENV, "0")
        .set(REPO_POOL_RESTING_EVICT_SECS_ENV, "0")
}
fn commit_unpushed(tree: &Path, br: &str) {
    run_git(tree, &["checkout", "-q", "-b", br]);
    wr(&tree.join("landed.txt"), "committed\n");
    git(tree, "add landed.txt");
    git_commit(tree, &[], "unpushed");
}
fn assert_evicted(out: &PoolReclaimOutcome, slot: &str, tree: &Path) {
    assert_eq!(out.evicted, [slot]);
    assert!(!tree.exists());
}
async fn replace_with_foreign_wt(base: &Path, foreign: &Path, path: &Path) {
    let _ = GitRepo(base).worktree_unlock(path).await;
    let _ = GitRepo(base).worktree_remove(path, true).await;
    let oid = GitRepo(foreign)
        .local(&["rev-parse", "HEAD"])
        .await
        .unwrap();
    let arg = path.display().to_string();
    let args = ["worktree", "add", "--detach", &arg, &oid];
    GitRepo(foreign)
        .run(&args, GIT_WORKTREE_ADD_TIMEOUT)
        .await
        .unwrap();
}
#[cfg(windows)]
fn create_junction(link: &Path, target: &Path) -> bool {
    let (l, t) = (link.display().to_string(), target.display().to_string());
    std::process::Command::new("cmd")
        .args(["/C", "mklink", "/J", &l, &t])
        .status()
        .unwrap()
        .success()
}

struct Fx {
    url: &'static str,
    base: TempDir,
    remote: TempDir,
    pools: TempDir,
    layout: RepoPoolLayout,
}

impl Fx {
    fn new(url: &'static str) -> Self {
        let (base, remote) = setup_base(url);
        let pools = tmp("pl");
        let layout = layout_for(url, &pools);
        Self {
            url,
            base,
            remote,
            pools,
            layout,
        }
    }
    fn mpath(&self) -> PathBuf {
        self.layout.pool_root().join(MANIFEST_FILE)
    }
    async fn try_lease(&self, r: &LeaseRequest) -> Result<LeaseResult, PoolError> {
        lease_available_or_create_at(&self.layout, &self.base, self.url, r).await
    }
    async fn lease(&self, s: &str) -> LeaseResult {
        self.try_lease(&req(s)).await.unwrap()
    }
    async fn retain(&self, s: &str) {
        self.retain_req(&req(s)).await;
    }
    async fn retain_req(&self, r: &LeaseRequest) {
        mark_retained_at(&self.layout, r).await.unwrap();
    }
    async fn ret(&self, s: &str) {
        self.ret_req(&req(s)).await;
    }
    async fn ret_req(&self, r: &LeaseRequest) {
        return_abandoned_slot_at(&self.layout, &self.base, r)
            .await
            .unwrap();
    }
    async fn try_ret(&self, s: &str) -> Result<(), PoolError> {
        return_abandoned_slot_at(&self.layout, &self.base, &req(s)).await
    }
    fn has_slot(&self, sid: &str) -> bool {
        self.manifest().slots.contains_key(sid)
    }
    fn prep_slot(&self, sid: &SlotId) -> RepoPoolManifest {
        self.edit_manifest(|m| {
            m.slots
                .get_mut(sid.as_str())
                .unwrap()
                .transition(S::Preparing, None, None);
            m.bindings.retain(|b| b.slot_id != sid.as_str());
        })
    }
    async fn rebind(
        &self,
        a: &BindingAuthority,
        r: &LeaseRequest,
    ) -> Result<LeaseResult, PoolError> {
        rebind_retained_lease_at(&self.layout, &self.base, a, r).await
    }
    async fn xfer(&self, a: &BindingAuthority, r: &LeaseRequest) -> Result<LeaseResult, PoolError> {
        transfer_retained_lease_at(&self.layout, &self.base, a, r).await
    }
    async fn claim(&self, r: &LeaseRequest, l: &LeaseResult) {
        let a = auth_of(r, &l.slot_id);
        claim_starting_lease_at(&self.layout, &a, &l.spawn_claim_token, l.p())
            .await
            .unwrap();
    }
    async fn reclaim(&self, liveness: &PoolLiveness, keep: usize) -> PoolReclaimOutcome {
        reclaim_pool_slots_at(&self.pools, liveness, keep).await
    }
    async fn reclaim_idle(&self, keep: usize) -> PoolReclaimOutcome {
        self.reclaim(&PoolLiveness::default(), keep).await
    }
    fn manifest(&self) -> RepoPoolManifest {
        load_manifest_at(self.layout.pool_root()).unwrap().unwrap()
    }
    fn edit_manifest(&self, f: impl FnOnce(&mut RepoPoolManifest)) -> RepoPoolManifest {
        let mut m = self.manifest();
        f(&mut m);
        save_manifest_at(self.layout.pool_root(), &m).unwrap();
        m
    }
    fn state(&self, sid: &str) -> SlotState {
        self.manifest().slots[sid].state
    }
    async fn admin(&self, p: &Path) -> PathBuf {
        resolve_validated_worktree_admin(&self.base, p)
            .await
            .unwrap()
    }
    async fn assert_owned(&self, l: &LeaseResult) {
        verify_pool_worktree_ownership(&self.layout, &self.base, l.p(), &l.slot_id)
            .await
            .unwrap();
    }
    async fn assert_lock(&self, p: &Path, sid: &SlotId) {
        let exp = pool_worktree_lock_reason(&self.layout, sid);
        let got = read_worktree_lock_reason(&self.base, p).await.unwrap();
        assert_eq!(got.as_deref(), Some(exp.as_str()));
    }
    fn assert_q(&self, sid: &SlotId, code: PoolErrorCode) -> RepoPoolManifest {
        let m = self.manifest();
        let s = &m.slots[sid.as_str()];
        assert_eq!((s.state, s.quarantine_code), (S::Quarantined, Some(code)));
        m
    }
    async fn rec(&self, s: &str) -> Option<RehydrateRecord> {
        rehydrate_record_for_session_at(&self.layout, s)
            .await
            .unwrap()
    }
    async fn wake(
        &self,
        rec: &RehydrateRecord,
        r: &LeaseRequest,
    ) -> Result<LeaseResult, PoolError> {
        rehydrate_retained_lease_at(&self.layout, &self.base, rec, r).await
    }
    async fn assert_rec_wake(&self, s: &str, head: &str, tree: &Path) {
        let r = self.rec(s).await.unwrap();
        assert_eq!(r.head_oid, head);
        let woken = self.wake(&r, &repl_of(&r)).await.unwrap();
        assert_eq!(woken.p(), tree);
        assert_eq!(branch(tree), "feat/lost");
    }
    async fn record_lost(&self, s: &str) -> Result<bool, PoolError> {
        record_lost_retained_checkout_at(&self.layout, &self.base, s).await
    }
    async fn unissued(&self, s: &str) -> Result<Option<RetainedLease>, PoolError> {
        retained_binding_for_unissued_reborn_at(&self.pools, self.layout.repo_key(), s).await
    }
    async fn resting_commit(&self, s: &str) -> (LeaseResult, String) {
        let l = self.lease(s).await;
        commit_unpushed(l.p(), "feat/lost");
        let head = rev(l.p(), "HEAD");
        self.retain(s).await;
        (l, head)
    }
    async fn obs(&self, r: &LeaseRequest, l: &LeaseResult, fetch: bool) -> RepositoryBaseline {
        observe_lease_baseline_at(&self.layout, &self.base, r, l, fetch)
            .await
            .unwrap()
    }
    async fn checkout(&self, r: &LeaseRequest) -> CheckoutResult {
        checkout_for_session_at(&self.layout, &self.base, self.url, r)
            .await
            .unwrap()
    }
    async fn handoff_src(&self, a: &BindingAuthority) -> Result<RetainedHandoffSource, PoolError> {
        retained_handoff_source_at(&self.layout, a).await
    }
    async fn resume_ho(
        &self,
        src: &str,
        inst: &str,
        sid: &str,
        r: &LeaseRequest,
    ) -> Result<LeaseResult, PoolError> {
        resume_handoff_lease_at(&self.layout, &self.base, src, inst, sid, r).await
    }
    async fn fail_create(
        &self,
        m: &mut RepoPoolManifest,
        l: &LeaseResult,
        c: PoolErrorCode,
    ) -> PoolErrorCode {
        let r = finalize_create_failure(&self.layout, m, &self.base, l.p(), &l.slot_id, c.err("p"))
            .await;
        r.unwrap_err().code
    }
}

#[test]
fn layout_compact_legacy_claims_and_slot_allocation_invariants() {
    let cfg = tmp("cfg");
    let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", cfg.path());
    assert_eq!(default_repo_pools_root().unwrap(), cfg.join("repo-pools"));

    let pools = tmp("cmp");
    let layout = layout_for("acme/widget", &pools);
    let slot = SlotId::generate();
    let sp = layout.slot_path(&slot).unwrap();
    let ks = layout.repo_key().as_str();
    let legacy_sp = pools.join(ks).join(SLOTS_DIR).join(slot.as_str());
    assert_eq!(layout.pool_root().file_name().unwrap().len(), 8);
    assert_eq!(sp.file_name().unwrap().len(), 6);
    assert_eq!(legacy_sp.as_os_str().len() - sp.as_os_str().len(), 88);
    assert!(!layout.pool_root().join(SLOTS_DIR).exists());
    let resumed = RepoPoolLayout::from_persisted(&pools, ks).unwrap();
    assert_eq!(resumed.slot_path(&slot).unwrap(), sp);
    resumed.revalidate_on_disk().unwrap();

    let lpools = tmp("leg");
    let key = repo_key_id(&id("acme/widget"));
    let legacy = lpools.join(key.as_str());
    fs::create_dir_all(legacy.join(SLOTS_DIR)).unwrap();
    let llayout = RepoPoolLayout::from_persisted(&lpools, key.as_str()).unwrap();
    assert_eq!(llayout.pool_root(), legacy);
    llayout.revalidate_on_disk().unwrap();
    assert!(!lpools.join(&key.as_str()[..POOL_DIR_KEY_CHARS]).exists());
    wr(&legacy.join(MANIFEST_FILE), "not json");
    let chosen = RepoPoolLayout::for_session(&lpools, key.clone(), &["any"]).unwrap();
    assert_eq!(chosen.pool_root(), legacy);

    let cpools = tmp("col");
    let k1 = format!("{}{}", "a".repeat(8), "b".repeat(56));
    let k2 = format!("{}{}", "a".repeat(8), "c".repeat(56));
    let clayout = RepoPoolLayout::from_persisted(&cpools, &k1).unwrap();
    let col = RepoPoolLayout::from_persisted(&cpools, &k2);
    assert_err(col, E::ManifestMismatch);
    assert!(!clayout.pool_root().join(MANIFEST_FILE).exists());
    clayout.revalidate_on_disk().unwrap();

    for bad in ["", &"f".repeat(64)] {
        wr(&layout.pool_root().join(POOL_KEY_FILE), bad);
        assert_err(layout.revalidate_on_disk(), E::ManifestMismatch);
        assert_err(
            RepoPoolLayout::from_persisted(&pools, ks),
            E::ManifestMismatch,
        );
    }

    let cc_pools = tmp("ccm");
    let barrier = std::sync::Barrier::new(8);
    std::thread::scope(|s| {
        for _ in 0..8 {
            s.spawn(|| {
                barrier.wait();
                claim_compact_pool(&cc_pools, &key).unwrap();
            });
        }
    });
    validate_compact_pool_key(&cc_pools, &key).unwrap();

    let apools = tmp("alc");
    let ident = id("acme/widget");
    let al = layout_for(ident.as_str(), &apools);
    let mut m = empty_manifest(&ident, COMPACT_MANIFEST_VERSION);
    let mk = |p: &str, f: &str| SlotId::parse(&format!("{p}{}", f.repeat(26))).unwrap();
    let (s1, s2, s3, s4) = (
        mk("aaaaaa", "1"),
        mk("aaaaaa", "2"),
        mk("bbbbbb", "3"),
        mk("cccccc", "4"),
    );
    let mut rec = sample_slot(s1.as_str(), S::Quarantined);
    rec.quarantine_code = Some(E::VerifyFailed);
    m.slots.insert(s1.as_str().into(), rec.clone());
    fs::create_dir(al.slot_path(&s3).unwrap()).unwrap();
    let mut cands = [s2.clone(), s3, s4.clone()].into_iter();
    assert_eq!(
        allocate_slot_id(&al, &m, || cands.next().unwrap()).unwrap(),
        s4
    );
    assert_err(
        allocate_slot_id(&al, &m, || s2.clone()),
        E::WorktreeCreateFailed,
    );
    validate_manifest(&m).unwrap();
    m.slots.insert(
        s2.as_str().into(),
        SlotRecord {
            slot_id: s2.as_str().into(),
            ..rec
        },
    );
    assert_err(validate_manifest(&m), E::ManifestCorrupt);
    m.version = MANIFEST_VERSION;
    validate_manifest(&m).unwrap();
    assert_err(
        validate_manifest_matches_layout(&m, &al),
        E::ManifestMismatch,
    );
}

#[test]
fn canonical_repo_identity_equivalences_distinctions_and_rejections() {
    for (a, b) in [
        (
            "https://u:tok@github.com/Acme/W.git?f=1#x",
            "https://github.com/acme/w",
        ),
        ("Acme/Widget", "https://github.com/Acme/Widget.git"),
        ("https://github.com/Acme/W.git", "git@github.com:Acme/W.git"),
        (
            "https://u:pa@ss@gl.ex/G/R.git?tok=x#f",
            "https://gl.ex/G/R.git",
        ),
        (
            "https://github.com/acme/r",
            "https://github.com:443/acme/r.git",
        ),
        ("gl.ex:2222/O/R.git", "git@gl.ex:2222/O/R.git"),
        ("git@[::1]:O/R.git", "[::1]:O/R.git"),
        ("ssh://gitbox/O/R.git", "gitbox:O/R.git"),
        ("git@bücher.ex:O/R.git", "git@xn--bcher-kva.ex:O/R.git"),
    ] {
        let (ca, cb) = (id(a), id(b));
        assert_eq!(ca, cb, "{a} vs {b}");
        assert_eq!(id(ca.as_str()), ca);
        let s = ca.as_str();
        assert!(!s.contains("tok") && !s.contains("pa@ss") && !s.contains('?'));
    }
    for (a, b) in [
        (
            "https://github.com/a/r.git",
            "https://github.com/a/r.git.git",
        ),
        ("https://github.com/a/r", "https://github.com:8443/a/r.git"),
        ("https://gl.ex/Group/R.git", "https://gl.ex/group/R.git"),
        (
            "https://gl.ex/Group/R.git",
            "https://gl.ex:8443/Group/R.git",
        ),
        ("ssh://gl.ex:2222/O/R.git", "gl.ex:2222/O/R.git"),
        ("ssh://[::1]:2222/O/R.git", "git@[::1]:O/R.git"),
        ("ssh://gitbox/O/R.git", "https://gitbox/O/R.git"),
        ("gitbox:Repo.git", "gitbox/Repo"),
        ("gl.ex/acme/a-b", "gl.ex/acme/a_b"),
    ] {
        let (ca, cb) = (id(a), id(b));
        assert_ne!(ca, cb, "{a} vs {b}");
        assert_ne!(repo_key_id(&ca), repo_key_id(&cb));
        assert_eq!(repo_key_id(&ca).as_str().len(), 64);
        for c in [&ca, &cb] {
            if !c.as_str().ends_with(".git") {
                assert_eq!(id(c.as_str()), *c);
            }
        }
    }
    assert_eq!(
        id("https://github.com/a/r.git.git").as_str(),
        "github.com/a/r.git"
    );
    let ipv6 = id("ssh://[::1]/O/R.git");
    assert!(ipv6.as_str().contains("[::1]") && !ipv6.as_str().contains("[["));
    assert!(id("gitbox:Repo.git").as_str().starts_with("ssh://gitbox/"));
    assert!(
        id("https://gitbox/O/R.git")
            .as_str()
            .starts_with("https://gitbox/")
    );
    assert!(
        id("git@bücher.ex:O/R.git")
            .as_str()
            .starts_with("xn--bcher-kva.ex/")
    );
    for bad in [
        "https://github.com/a/b/extra",
        "git@github.com:a/b/extra.git",
        "git@gl.ex:G/R.git?tenant=A",
        "gl.ex/G/R#tenant-A",
        r"C:\repo",
        "file:///tmp/r",
        "https://github.com/a//b",
        "a//b",
    ] {
        assert!(canonical_repo_identity(bad).is_err(), "{bad}");
    }
}

#[test]
fn manifest_validation_path_prefix_redaction_and_git_parsers() {
    let root = tmp("mv");
    let ident = id("github.com/acme/schema");
    let mut m = empty_manifest(&ident, MANIFEST_VERSION);
    save_manifest_at(&root, &m).unwrap();
    wr(&root.join("pool.json.stale.tmp"), "not-json");
    let loaded = load_manifest_at(&root).unwrap().unwrap();
    assert_eq!(loaded.repo_key_id, m.repo_key_id);

    m.repo_key_id.make_ascii_uppercase();
    fs::write(root.join(MANIFEST_FILE), serde_json::to_vec(&m).unwrap()).unwrap();
    assert!(load_manifest_at(&root).is_err());

    fs::write(
        root.join(MANIFEST_FILE),
        vec![b'x'; MAX_MANIFEST_BYTES + 64],
    )
    .unwrap();
    assert_err(load_manifest_at(&root), E::ManifestCorrupt);
    assert!(RepoPoolLayout::create(Path::new("rel/pools"), repo_key_id(&ident)).is_err());

    let mut half = empty_manifest(&ident, 1);
    let sid = SlotId::generate().as_str().to_string();
    let mut slot = sample_slot(&sid, S::Preparing);
    slot.last_base_ref = Some("origin/main".into());
    half.slots.insert(sid, slot);
    assert!(validate_manifest(&half).is_err());

    let extra = |mut v: serde_json::Value, k: &str, val: serde_json::Value| {
        v.as_object_mut().unwrap().insert(k.into(), val);
        v
    };
    let mv = serde_json::to_value(empty_manifest(&ident, MANIFEST_VERSION)).unwrap();
    assert!(serde_json::from_value::<RepoPoolManifest>(extra(mv, "x", true.into())).is_err());
    let mut av = sample_slot(SlotId::generate().as_str(), S::Available);
    av.set_base("origin/main".into(), "0".repeat(40));
    let sv = serde_json::to_value(av).unwrap();
    assert!(serde_json::from_value::<SlotRecord>(extra(sv, "worktreePath", "x".into())).is_err());
    let b = BindingRecord::for_lease(&SlotId::generate(), &req("s"));
    let bv = serde_json::to_value(b).unwrap();
    assert!(serde_json::from_value::<BindingRecord>(extra(bv, "repoKey", "x".into())).is_err());

    for (raw, exp) in [
        (r"\\?\C:\Users\x\repo", r"C:\Users\x\repo"),
        (r"\\?\UNC\server\share\repo", r"\\server\share\repo"),
        (r"C:\plain\path", r"C:\plain\path"),
    ] {
        let stripped = strip_extended_length_prefix(PathBuf::from(raw));
        assert_eq!(stripped, PathBuf::from(exp));
    }

    let pe = PoolError::new(E::Internal, "https://u:p@host/r?access_token=zzz#h");
    assert!(!pe.message.contains("access_token=zzz") && !pe.message.contains("u:p@"));
    let raw = "From https://u:s1@gh/a?token=s2\nfatal: password=s3 token=s4 ghp_s5\n ! [rejected] (non-fast-forward)";
    let fe = required_fetch_error(GitCommandError::new(GitRunError::Failed, raw), false);
    assert!(
        ["s1", "s2", "s3", "s4", "ghp_s5"]
            .iter()
            .all(|s| !fe.message.contains(s))
    );
    assert!(fe.message.contains("non-fast-forward"));
    let mut seed = 0x5eed_cafe_1234_u64;
    for i in 0..32u64 {
        seed = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        let tok = format!("sec{seed:x}");
        let pad = "😀".repeat((i % 20) as usize);
        let msg = format!("{pad} https://u:{tok}@h/r?token={tok} password={tok} ghp_{tok}");
        let red = std::panic::catch_unwind(|| sanitize_detail(&msg)).unwrap();
        assert!(!red.contains(&tok) && red.len() <= 2_003);
    }

    let porc = "worktree /repo\nHEAD 1111111111111111111111111111111111111111\nbranch refs/heads/main\n\n\
        worktree /pools/a\nHEAD 2222222222222222222222222222222222222222\nbranch refs/heads/feat/x\nlocked xmatrix-pool:k/a\nprunable\n\n\
        worktree /pools/b\nHEAD 3333333333333333333333333333333333333333\ndetached\n";
    let ha = LostCheckoutHead {
        head_oid: "2".repeat(40),
        branch: Some("feat/x".into()),
    };
    let hb = LostCheckoutHead {
        head_oid: "3".repeat(40),
        branch: None,
    };
    let lost = |lk, p| parse_lost_checkout_head(porc, lk, Path::new(p));
    assert_eq!(lost("xmatrix-pool:k/a", "/o"), Some(ha));
    assert_eq!(lost("xmatrix-pool:k/b", "/pools/b"), Some(hb));
    assert_eq!(lost("xmatrix-pool:k/c", "/pools/c"), None);

    let oid = "0123456789abcdef0123456789abcdef01234567";
    let ls = parse_ls_remote_head;
    let m_out = format!("ref: refs/heads/main\tHEAD\n{oid}\tHEAD\n");
    assert_eq!(ls(&m_out), Some(("main".into(), oid.into())));
    let rel = ls(&format!("ref: refs/heads/release/1.2  HEAD\n{oid}\tHEAD\n"));
    assert_eq!(rel.map(|(b, _)| b).as_deref(), Some("release/1.2"));
    for bad in [
        format!("{oid}\tHEAD\n"),
        "ref: refs/heads/main\tHEAD\n".into(),
        format!("ref: refs/heads/../../etc/passwd\tHEAD\n{oid}\tHEAD\n"),
    ] {
        assert_eq!(ls(&bad), None);
    }

    use GitRunError as G;
    for (stderr, exp) in [
        ("fatal: pack has 1 unresolved delta", G::MissingDeltaBase),
        (
            "fatal: unresolved deltas left after unpacking",
            G::MissingDeltaBase,
        ),
        ("fatal: fetch-pack: invalid index-pack output", G::Failed),
        ("fatal: Unable to create 'main.lock': File exists.", G::Lock),
        ("error: cannot lock ref 'refs/remotes/origin/main'", G::Lock),
        ("fatal: Authentication failed", G::Auth),
        (
            "fatal: could not read Username: terminal prompts disabled",
            G::Auth,
        ),
        ("fatal: The requested URL returned error: 403", G::Auth),
        ("git@github.com: Permission denied (publickey).", G::Auth),
        ("fatal: Could not resolve host", G::Network),
        (
            "error: RPC failed; GnuTLS recv error; early EOF",
            G::Network,
        ),
        ("fatal: OpenSSL SSL_read: SSL_ERROR_SYSCALL", G::Network),
        (
            "error: unable to create file a/b: Filename too long",
            G::PathTooLong,
        ),
        (
            "fatal: unable to create '.git': No space left on device",
            G::DiskFull,
        ),
        (
            "fatal: could not create dirs: Permission denied",
            G::PermissionDenied,
        ),
        ("fatal: '/pool/abc' already exists", G::PathExists),
        (
            "fatal: '/pool/abc' is a missing but already registered worktree",
            G::PathExists,
        ),
        ("fatal: invalid reference: origin/main", G::RefUnresolved),
        ("remote: Repository not found.", G::NotFound),
        ("fatal: The requested URL returned error: 404", G::NotFound),
    ] {
        assert_eq!(classify_git_failure(stderr), exp, "{stderr}");
    }
    assert_eq!(G::PathTooLong.as_str(), "path too long");
    assert_eq!(G::Failed.as_str(), "git command failed");
    let tag = "repository_access_unavailable";
    for err in [G::Auth, G::NotFound] {
        let r = required_fetch_error(err.into(), true);
        assert_eq!(r.code, E::FetchRequiredFailed);
        assert!(
            r.to_string()
                .starts_with(&format!("fetch_required_failed: {tag}: "))
        );
        assert!(
            !required_fetch_error(err.into(), false)
                .to_string()
                .contains(tag)
        );
    }
    assert!(
        !required_fetch_error(G::Network.into(), true)
            .to_string()
            .contains(tag)
    );
}

#[cfg(windows)]
#[tokio::test]
async fn windows_junctions_on_slots_and_pool_root_fail_closed() {
    let (trusted, outside) = (tmp("jn"), tmp("jout"));
    wr(&outside.join("secret"), "x");
    let key = repo_key_id(&id("github.com/a/b"));
    fs::create_dir_all(trusted.join(key.as_str())).unwrap();
    let layout = RepoPoolLayout::create(&trusted, key).unwrap();
    let slots = layout.pool_root().join(SLOTS_DIR);
    let _ = fs::remove_dir_all(&slots);
    if !create_junction(&slots, &outside) {
        return;
    }
    let probe = slots.join(SlotId::generate().as_str());
    assert!(ensure_path_inside_layout(&layout, &probe).is_err());
    require_git!();
    let fx = Fx::new("https://github.com/acme/junc-pool.git");
    let jpout = tmp("jpout");
    let pool_root = fx.layout.pool_root().to_path_buf();
    let _ = fs::remove_dir_all(&pool_root);
    if !create_junction(&pool_root, &jpout) {
        return;
    }
    assert_err(fx.try_lease(&req("j1")).await, E::PathEscape);
    assert!(!jpout.join(MANIFEST_FILE).exists());
    assert_err(fx.layout.revalidate_on_disk(), E::PathEscape);
}

#[cfg(unix)]
#[tokio::test]
async fn unix_modes_and_symlink_escape_boundaries() {
    let (trusted, outside) = (tmp("sy"), tmp("out"));
    wr(&outside.join("secret"), "x");
    let layout = RepoPoolLayout::create(&trusted, repo_key_id(&id("github.com/a/b"))).unwrap();
    let evil = layout.slot_path(&SlotId::generate()).unwrap();
    std::os::unix::fs::symlink(&outside, &evil).unwrap();
    assert!(ensure_path_inside_layout(&layout, &evil).is_err());

    require_git!();
    let fx = Fx::new("https://github.com/acme/modes.git");
    let l1 = fx.lease("md1").await;
    let mode = |p: &Path| fs::metadata(p).unwrap().permissions().mode() & 0o777;
    let slots = fx.layout.slots_root();
    for d in [
        fx.layout.trusted_pools_root(),
        fx.layout.pool_root(),
        &slots,
        l1.p(),
    ] {
        assert_eq!(mode(d), 0o700);
    }
    assert_eq!(mode(&fx.mpath()), 0o600);

    let real_admin = fx.admin(l1.p()).await;
    let common = PathBuf::from(GitRepo(&fx.base).common_dir().await.unwrap());
    let alias_root = tmp("saa");
    let common_alias = alias_root.join("common-alias");
    std::os::unix::fs::symlink(&common, &common_alias).unwrap();
    let alias_admin = common_alias
        .join("worktrees")
        .join(real_admin.file_name().unwrap());
    wr(
        &l1.p().join(".git"),
        &format!("gitdir: {}\n", alias_admin.display()),
    );
    fx.admin(l1.p()).await;
    fx.assert_lock(l1.p(), &l1.slot_id).await;

    let l2 = fx.lease("md2").await;
    let leaf_alias = alias_root.join("admin-leaf-alias");
    std::os::unix::fs::symlink(fx.admin(l2.p()).await, &leaf_alias).unwrap();
    wr(
        &l2.p().join(".git"),
        &format!("gitdir: {}\n", leaf_alias.display()),
    );
    let bad = resolve_validated_worktree_admin(&fx.base, l2.p()).await;
    assert_err(bad, E::PathEscape);

    let victim = outside.join("victim.json");
    wr(&victim, "OUTSIDE_JSON_UNTOUCHED");
    let _ = fs::remove_file(fx.mpath());
    std::os::unix::fs::symlink(&victim, fx.mpath()).unwrap();
    assert_err(load_manifest_at(fx.layout.pool_root()), E::PathEscape);
    assert_eq!(rd(&victim), "OUTSIDE_JSON_UNTOUCHED");
}

#[tokio::test]
async fn legacy_pool_lease_drain_and_reclaim() {
    require_git!();
    let _floors = no_idle_floors();
    let url = "https://github.com/acme/legacy-drain.git";
    let (base, remote) = setup_base(url);
    let pools = tmp("lcy");
    let key = repo_key_id(&id(url));
    fs::create_dir_all(pools.join(key.as_str())).unwrap();
    let layout = RepoPoolLayout::create(&pools, key.clone()).unwrap();
    let fx = Fx {
        url,
        base,
        remote,
        pools,
        layout,
    };

    let held = fx.lease("held").await;
    let ks = key.as_str();
    let expected = fx.pools.join(ks).join(SLOTS_DIR).join(held.id());
    assert_eq!(held.p(), expected);
    assert_eq!(fx.manifest().version, MANIFEST_VERSION);
    let retry = fx.lease("held").await;
    assert_eq!(retry.p(), expected);
    fx.assert_owned(&retry).await;

    let lroot = fx.layout.pool_root();
    let for_s = |ss: &[&str]| RepoPoolLayout::for_session(&fx.pools, key.clone(), ss).unwrap();
    assert_eq!(for_s(&["held"]).pool_root(), lroot);
    assert_eq!(for_s(&["next", "held"]).pool_root(), lroot);
    let by_s = RepoPoolLayout::from_persisted_lease(&fx.pools, ks, None, held.id()).unwrap();
    assert_eq!(by_s.pool_root(), lroot);

    let fresh = for_s(&["fresh"]);
    let new_s = RepoPoolLayout::for_new_sessions(&fx.pools, key.clone()).unwrap();
    assert!(fresh.is_compact() && new_s.is_compact());
    let fl = lease_available_or_create_at(&fresh, &fx.base, url, &req("fresh"))
        .await
        .unwrap();
    let exp_f = fx
        .pools
        .join(&ks[..POOL_DIR_KEY_CHARS])
        .join(&fl.id()[..SLOT_DIR_CHARS]);
    assert_eq!(fl.p(), exp_f);
    let by_f = RepoPoolLayout::from_persisted_lease(&fx.pools, ks, Some("fresh"), fl.id()).unwrap();
    assert_eq!(by_f.pool_root(), fresh.pool_root());

    let mut swept: Vec<_> = pool_layouts_at(&fx.pools)
        .iter()
        .map(|l| l.pool_root().to_path_buf())
        .collect();
    let mut exp = vec![lroot.to_path_buf(), fresh.pool_root().to_path_buf()];
    swept.sort();
    exp.sort();
    assert_eq!(swept, exp);

    fx.ret("held").await;
    let out = fx.reclaim(&claims(&[fl.id()]), 8).await;
    assert_evicted(&out, held.id(), held.p());
}

#[tokio::test]
async fn pool_coordinator_warming_spare_and_lifecycle_with_warm_reuse() {
    let pools = tmp("lb");
    let l1 = layout_for("https://github.com/acme/coordinated.git", &pools);
    let l2 = layout_for("https://github.com/acme/parallel.git", &pools);
    let holder = PoolGuard::acquire(&l1).await.unwrap();
    let g2 = tokio::time::timeout(Duration::from_millis(250), PoolGuard::acquire(&l2)).await;
    drop(g2.unwrap().unwrap());
    let l1_c = l1.clone();
    let waiter = tokio::spawn(async move { PoolGuard::acquire(&l1_c).await.map(|_| ()) });
    tokio::time::sleep(Duration::from_millis(75)).await;
    assert!(!waiter.is_finished());
    drop(holder);
    tokio::time::timeout(Duration::from_secs(2), waiter)
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    assert!(!l1.pool_root().join("pool.lock").exists());
    assert!(!l2.pool_root().join("pool.lock").exists());

    let wr_dir = tmp("wr");
    let sid = SlotId::generate();
    let mut wm = empty_manifest(&id("github.com/acme/warm"), MANIFEST_VERSION);
    wm.slots
        .insert(sid.as_str().into(), SlotRecord::preparing(&sid));
    let warming = WarmingSpare::begin(&wr_dir, &sid);
    assert!(!reconcile_intermediate_states(&wr_dir, &mut wm));
    drop(warming);
    assert!(reconcile_intermediate_states(&wr_dir, &mut wm));
    assert_eq!(
        wm.slots[sid.as_str()].quarantine_code,
        Some(E::IntermediateCrash)
    );

    require_git!();
    let fx = Fx::new("https://github.com/acme/pool-fixture.git");
    let (a, b) = (fx.lease("s1").await, fx.lease("s2").await);
    assert_ne!(git_dir(a.p()), git_dir(b.p()));
    let ca = GitRepo(a.p()).common_dir().await.unwrap();
    let cb = GitRepo(b.p()).common_dir().await.unwrap();
    assert_eq!(ca, cb);

    fs::create_dir_all(a.p().join("node_modules")).unwrap();
    wr(&a.p().join("node_modules/x"), "kept\n");
    wr(&a.p().join("WIP.txt"), "dirty\n");
    fx.retain("s1").await;
    let reason = read_worktree_lock_reason(&fx.base, a.p())
        .await
        .unwrap()
        .unwrap();
    fx.assert_lock(a.p(), &a.slot_id).await;
    assert!(reason.starts_with(WORKTREE_LOCK_REASON_PREFIX));
    assert!(reason.contains(a.id()) && !reason.contains("token"));

    let auth = auth_of(&req("s1"), &a.slot_id);
    assert!(
        !completed_return_receipt_matches_at(&fx.layout, &auth)
            .await
            .unwrap()
    );
    fx.ret("s1").await;
    assert!(
        completed_return_receipt_matches_at(&fx.layout, &auth)
            .await
            .unwrap()
    );
    return_abandoned_authority_at(&fx.layout, &fx.base, &auth)
        .await
        .unwrap();
    return_retained_authority_without_base_at(&fx.layout, &auth)
        .await
        .unwrap();
    assert!(a.p().join("node_modules/x").is_file() && !a.p().join("WIP.txt").exists());

    let again = fx.lease("s4").await;
    assert!(again.reused_available);
    return_abandoned_authority_at(&fx.layout, &fx.base, &auth)
        .await
        .unwrap();
    assert!(fx.manifest().has_session("s4"));
    wr(&again.p().join("WIP2.txt"), "d\n");
    fx.ret("s4").await;
    assert!(!snap_refs(&fx.base, again.id(), "--format=%(refname)").is_empty());

    let ro = fx.lease("retained-only").await;
    let ro_auth = auth_of(&req("retained-only"), &ro.slot_id);
    let r = return_retained_authority_without_base_at(&fx.layout, &ro_auth).await;
    assert_err(r, E::InvalidBinding);
    fx.retain("retained-only").await;
    return_retained_authority_without_base_at(&fx.layout, &ro_auth)
        .await
        .unwrap();

    let wfx = Fx::new("https://github.com/acme/warm-spare.git");
    assert!(!wfx.lease("w1").await.reused_available);
    assert!(
        ensure_warm_spare_at(&wfx.layout, &wfx.base, wfx.url)
            .await
            .unwrap()
    );
    assert!(
        !ensure_warm_spare_at(&wfx.layout, &wfx.base, wfx.url)
            .await
            .unwrap()
    );
    let m = wfx.manifest();
    let spare = m
        .slots
        .values()
        .find(|s| s.state == S::Available)
        .unwrap()
        .slot_id
        .clone();
    let spare_id = SlotId::parse(&spare).unwrap();
    wfx.assert_lock(&wfx.layout.slot_path(&spare_id).unwrap(), &spare_id)
        .await;
    let w2 = wfx.lease("w2").await;
    assert!(w2.reused_available && w2.id() == spare);
}

#[tokio::test]
async fn intermediate_reconcile_swapped_manifest_and_snapshot_safety() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/inter.git");
    let l = fx.lease("i1").await;
    fx.edit_manifest(|m| {
        m.slots
            .get_mut(l.id())
            .unwrap()
            .transition(S::Returning, None, None)
    });
    assert_err(fx.try_lease(&req("i1")).await, E::InvalidBinding);
    fx.assert_q(&l.slot_id, E::IntermediateCrash);
    assert!(fx.manifest().has_session("i1"));

    let fx_b = Fx::new("https://github.com/acme/layout-b.git");
    let lb = fx_b.lease("swap-b").await;
    fx_b.edit_manifest(|m| {
        m.slots
            .get_mut(lb.id())
            .unwrap()
            .transition(S::Returning, None, None)
    });
    fs::copy(fx_b.mpath(), fx.mpath()).unwrap();
    let before = fs::read(fx.mpath()).unwrap();
    assert_err(
        mark_retained_at(&fx.layout, &req("swap-b")).await,
        E::ManifestMismatch,
    );
    let ba = auth_of(&req("swap-b"), &lb.slot_id);
    assert_err(
        fx.rebind(&ba, &req_for("swap-b", "b2")).await,
        E::ManifestMismatch,
    );
    assert_err(fx.try_ret("swap-b").await, E::ManifestMismatch);
    assert_eq!(fs::read(fx.mpath()).unwrap(), before);

    let sfx = Fx::new("https://github.com/acme/snap-safety.git");
    git(&sfx.base, "config worktree.useRelativePaths true");
    let l1 = sfx.lease("shu1").await;
    let ptr = rd(&l1.p().join(".git"));
    assert!(Path::new(ptr.trim().strip_prefix("gitdir: ").unwrap()).is_absolute());
    sfx.assert_owned(&l1).await;

    git(l1.p(), "config status.showUntrackedFiles no");
    let hidden = l1.p().join("HIDDEN_WIP.txt");
    wr(&hidden, "must-be-snapshotted\n");
    sfx.ret("shu1").await;
    assert!(!hidden.exists());
    let oid = snap_refs(&sfx.base, l1.id(), "--format=%(objectname)");
    let spec = format!("{}:HIDDEN_WIP.txt", oid.lines().next().unwrap());
    git_out(&sfx.base, &["cat-file", "-e", &spec]);

    let l2 = sfx.lease("sf1").await;
    let wip = l2.p().join("KEEP_WIP.txt");
    wr(&wip, "must-survive\n");
    let idx_lock = git_dir(l2.p()).join("index.lock");
    let lf = fs::File::create(&idx_lock).unwrap();
    assert_err(sfx.try_ret("sf1").await, E::SnapshotCommitFailed);
    assert_eq!(rd(&wip), "must-survive\n");
    sfx.assert_q(&l2.slot_id, E::SnapshotCommitFailed);
    assert!(sfx.manifest().has_session("sf1"));
    drop(lf);
    let _ = fs::remove_file(&idx_lock);

    let l3 = sfx.lease("nwr1").await;
    let nested = l3.p().join("vendor-repo");
    fs::create_dir_all(&nested).unwrap();
    xmatrix_test_support::git::init_repo_with_commit(&nested);
    let nwip = nested.join("UNCOMMITTED_SECRET.txt");
    wr(&nwip, "must-survive\n");
    assert_err(sfx.try_ret("nwr1").await, E::SnapshotCommitFailed);
    assert_eq!(rd(&nwip), "must-survive\n");
    sfx.assert_q(&l3.slot_id, E::SnapshotCommitFailed);
    assert!(sfx.manifest().has_session("nwr1"));

    let l4 = sfx.lease("ff1").await;
    let re = ["config", "--get-regexp", r"^url\..*\.insteadof$"];
    if let Ok(out) = git_cmd().arg("-C").arg(&sfx.base).args(re).output() {
        for l in String::from_utf8_lossy(&out.stdout).lines() {
            if let Some(k) = l.split_whitespace().next() {
                let _ = git_cmd()
                    .arg("-C")
                    .arg(&sfx.base)
                    .args(["config", "--unset-all", k])
                    .status();
            }
        }
    }
    let missing = tmp("nope");
    let _ = fs::remove_dir_all(&missing);
    let cfg = format!(
        "url.file://{}.insteadOf",
        missing.display().to_string().replace('\\', "/")
    );
    run_git(&sfx.base, &["config", &cfg, sfx.url]);
    assert_err(sfx.try_ret("ff1").await, E::FetchRequiredFailed);
    sfx.assert_q(&l4.slot_id, E::FetchRequiredFailed);
    assert!(sfx.manifest().has_session("ff1"));
    assert_err(sfx.try_ret("ff1").await, E::InvalidBinding);
}

#[tokio::test]
async fn binding_spawn_fence_rebind_transfer_and_unissued_reborn() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/bind.git");
    let r = req("sft1");
    let first = fx.try_lease(&r).await.unwrap();
    let second = fx.try_lease(&r).await.unwrap();
    assert_eq!(first.slot_id, second.slot_id);
    assert_ne!(first.spawn_claim_token, second.spawn_claim_token);
    let auth = auth_of(&r, &second.slot_id);
    let stale = claim_starting_lease_at(&fx.layout, &auth, &first.spawn_claim_token, second.p());
    assert_err(stale.await, E::InvalidBinding);
    let wrong_cwd = tmp("sft-wrong");
    fs::create_dir_all(&wrong_cwd).unwrap();
    let bad = claim_starting_lease_at(&fx.layout, &auth, &second.spawn_claim_token, &wrong_cwd);
    assert_err(bad.await, E::PathEscape);
    fx.claim(&r, &second).await;
    assert_eq!(fx.state(second.id()), S::Leased);
    assert!(fx.manifest().slots[second.id()].spawn_claim_token.is_none());
    assert_err(fx.try_lease(&r).await, E::InvalidBinding);

    let wrong = LeaseRequest {
        run_id: "run-other".into(),
        ..r.clone()
    };
    assert_err(
        mark_retained_at(&fx.layout, &wrong).await,
        E::InvalidBinding,
    );
    assert!(!retain_exited_at(&fx.layout, &wrong).await.unwrap());
    assert_err(
        fx.rebind(&auth, &req_for("sft1", "x")).await,
        E::InvalidBinding,
    );
    assert_eq!(fx.state(second.id()), S::Leased);
    assert!(retain_exited_at(&fx.layout, &r).await.unwrap());

    let same = req_for("sft1", "reborn");
    let bad_sid = BindingAuthority {
        slot_id: SlotId::generate().as_str().into(),
        ..auth.clone()
    };
    let bad_run = BindingAuthority {
        run_id: "other".into(),
        ..auth.clone()
    };
    for (a, rep) in [
        (auth.clone(), req_for("other-s", "reborn")),
        (bad_sid, same.clone()),
        (bad_run, same.clone()),
    ] {
        assert_err(fx.rebind(&a, &rep).await, E::InvalidBinding);
    }
    let reborn = fx.rebind(&auth, &same).await.unwrap();
    assert_eq!(reborn.slot_id, second.slot_id);
    assert_err(fx.try_ret("sft1").await, E::InvalidBinding);
    fx.ret_req(&same).await;

    let ho = fx.lease("ho1").await;
    let ho_auth = auth_of(&req("ho1"), &ho.slot_id);
    fx.claim(&req("ho1"), &ho).await;
    wr(&ho.p().join("DIRTY.txt"), "keep-me");
    fx.retain("ho1").await;
    let succ = req_for("ho-successor", "succ");
    let xfer = fx.xfer(&ho_auth, &succ).await.unwrap();
    assert_eq!(xfer.slot_id, ho.slot_id);
    assert_eq!(xfer.p(), ho.p());
    assert_eq!(rd(&ho.p().join("DIRTY.txt")), "keep-me");
    let m = fx.manifest();
    assert_eq!(m.slots[ho.id()].state, S::Starting);
    assert!(
        m.bindings
            .iter()
            .any(|b| b.session_key == "ho1" && b.state == Some(S::Retained))
    );
    assert!(
        m.bindings
            .iter()
            .any(|b| b.session_key == "ho-successor" && b.instance_id == "inst-succ")
    );
    assert_err(fx.xfer(&ho_auth, &succ).await, E::InvalidBinding);
    fx.claim(&succ, &xfer).await;

    let ho_reborn = req_next(&req("ho1"), "reborn-orig");
    fx.edit_manifest(|leg| leg.bindings.retain(|b| b.session_key != "ho1"));
    let sid = ho.id();
    let bad = fx
        .resume_ho("other", &succ.instance_id, sid, &ho_reborn)
        .await;
    assert_err(bad, E::InvalidBinding);
    let ok = fx
        .resume_ho(&succ.session_key, &succ.instance_id, sid, &ho_reborn)
        .await;
    let resumed = ok.unwrap();
    assert_eq!(resumed.p(), ho.p());
    fx.claim(&ho_reborn, &resumed).await;
    fx.retain_req(&succ).await;
    assert_eq!(fx.state(sid), S::Leased);
    fx.ret_req(&succ).await;
    assert_eq!(rd(&ho.p().join("DIRTY.txt")), "keep-me");
    fx.retain_req(&ho_reborn).await;
    let rb = retained_binding_for_session_at(&fx.layout, "ho1")
        .await
        .unwrap();
    assert_eq!(rb.authority.run_id, "run-reborn-orig");

    let url = "https://github.com/acme/unissued";
    let key = repo_key_id(&id(url));
    let upools = tmp("ur");
    assert!(
        retained_binding_for_unissued_reborn_at(&upools, &key, "ur1")
            .await
            .unwrap()
            .is_none()
    );
    assert!(fs::read_dir(&upools).unwrap().next().is_none());
    let (base, remote) = setup_base(url);
    let layout = layout_for(url, &upools);
    let ufx = Fx {
        url,
        base,
        remote,
        layout,
        pools: upools,
    };
    let ul = ufx.lease("ur1").await;
    ufx.claim(&req("ur1"), &ul).await;
    assert!(ufx.unissued("other").await.unwrap().is_none());
    assert_err(ufx.unissued("ur1").await, E::InvalidBinding);
    ufx.retain("ur1").await;
    let ret = ufx.unissued("ur1").await.unwrap().unwrap();
    assert_eq!(ret.authority.slot_id, ul.id());
    assert_eq!(ret.authority.instance_id, "inst-ur1");
    let ur_rep = req_next(&req("ur1"), "ur1-reborn");
    assert_eq!(
        ufx.rebind(&ret.authority, &ur_rep).await.unwrap().p(),
        ul.p()
    );
    ufx.retain_req(&ur_rep).await;
    fs::remove_dir_all(ul.p()).unwrap();
    assert_eq!(
        ufx.unissued("ur1")
            .await
            .unwrap()
            .unwrap()
            .authority
            .slot_id,
        ul.id()
    );
    assert!(ufx.record_lost("ur1").await.unwrap());
    let rec = ufx.unissued("ur1").await.unwrap().unwrap();
    assert_eq!(rec.authority.slot_id, ul.id());
    assert_eq!(rec.authority.instance_id, "inst-ur1");
}

#[tokio::test]
async fn foreign_locks_drift_common_dir_mismatch_and_forged_admin_fail_closed() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/foreign-checks.git");
    let (other_base, _or) = setup_base("https://github.com/acme/other-base.git");

    let fl = fx.lease("fl1").await;
    let locked = git_dir(fl.p()).join("locked");
    wr(&locked, "manual-operator-lock\n");
    assert_err(fx.try_ret("fl1").await, E::ForeignWorktreeLock);
    fx.assert_q(&fl.slot_id, E::ForeignWorktreeLock);
    assert!(rd(&locked).contains("manual-operator-lock"));

    let cm = fx.lease("cm1").await;
    fx.retain("cm1").await;
    replace_with_foreign_wt(&fx.base, &other_base, cm.p()).await;
    let ca = auth_of(&req("cm1"), &cm.slot_id);
    let code = fx
        .rebind(&ca, &req_for("cm1", "cm1b"))
        .await
        .unwrap_err()
        .code;
    assert!(matches!(
        code,
        E::VerifyFailed | E::ForeignWorktreeLock | E::PathEscape | E::WorktreeMissing
    ));
    assert_eq!(fx.state(cm.id()), S::Quarantined);

    let nl = fx.lease("nl1").await;
    fx.retain("nl1").await;
    let nl_auth = auth_of(&req("nl1"), &nl.slot_id);
    replace_with_foreign_wt(&fx.base, &other_base, nl.p()).await;
    wr(&nl.p().join("FOREIGN-WIP.txt"), "must survive\n");
    let r = return_retained_authority_without_base_at(&fx.layout, &nl_auth).await;
    assert_err(r, E::RemoteMismatch);
    assert!(nl.p().join("FOREIGN-WIP.txt").is_file() && fx.state(nl.id()) == S::Quarantined);
    let _ = GitRepo(&other_base).worktree_remove(nl.p(), true).await;

    let outside = tmp("faout");
    let fa1 = fx.lease("fa1").await;
    let common = GitRepo(&fx.base).common_dir().await.unwrap();
    let fake_admin = outside.join("evil-admin");
    fs::create_dir_all(&fake_admin).unwrap();
    wr(&fake_admin.join("commondir"), &format!("{common}\n"));
    wr(&fake_admin.join("HEAD"), "ref: refs/heads/main\n");
    wr(&fake_admin.join("locked"), "xmatrix-repo-pool:forged\n");
    wr(
        &fa1.p().join(".git"),
        &format!("gitdir: {}\n", fake_admin.display()),
    );
    let r1 = verify_pool_worktree_ownership(&fx.layout, &fx.base, fa1.p(), &fa1.slot_id).await;
    assert!(matches!(
        r1.unwrap_err().code,
        E::PathEscape | E::VerifyFailed
    ));

    let fa2 = fx.lease("fa2").await;
    let big = "L".repeat((MAX_LOCK_REASON_BYTES as usize) + 8);
    wr(&fx.admin(fa2.p()).await.join("locked"), &big);
    assert_err(
        read_worktree_lock_reason(&fx.base, fa2.p()).await,
        E::VerifyFailed,
    );

    let fa3 = fx.lease("fa3").await;
    let l3 = fx.admin(fa3.p()).await.join("locked");
    let _ = fs::remove_file(&l3);
    fs::create_dir(&l3).unwrap();
    let c3 = read_worktree_lock_reason(&fx.base, fa3.p())
        .await
        .unwrap_err()
        .code;
    assert!(matches!(c3, E::VerifyFailed | E::PathEscape | E::Io));

    let fa4 = fx.lease("fa4").await;
    let l4 = fx.admin(fa4.p()).await.join("locked");
    let out_locked = outside.join("secret-locked");
    wr(&out_locked, "SECRET_LOCK_CONTENT\n");
    let _ = fs::remove_file(&l4);
    #[cfg(unix)]
    let linked = {
        std::os::unix::fs::symlink(&out_locked, &l4).unwrap();
        true
    };
    #[cfg(windows)]
    let linked = {
        let (a, b) = (l4.display().to_string(), out_locked.display().to_string());
        std::process::Command::new("cmd")
            .args(["/C", "mklink", &a, &b])
            .status()
            .unwrap()
            .success()
    };
    if linked {
        let c4 = read_worktree_lock_reason(&fx.base, fa4.p())
            .await
            .unwrap_err()
            .code;
        assert!(matches!(c4, E::PathEscape | E::VerifyFailed));
        assert_eq!(rd(&out_locked), "SECRET_LOCK_CONTENT\n");
    }

    let rod = fx.lease("rod1").await;
    fx.retain("rod1").await;
    git(
        &fx.base,
        "remote set-url origin https://github.com/acme/different-origin.git",
    );
    let rod_auth = auth_of(&req("rod1"), &rod.slot_id);
    assert_err(
        fx.rebind(&rod_auth, &req_for("rod1", "rod2")).await,
        E::RemoteMismatch,
    );
    let rod_m = fx.assert_q(&rod.slot_id, E::RemoteMismatch);
    assert!(rod_m.bindings.iter().any(|b| b.authority() == rod_auth));
}

#[tokio::test(flavor = "current_thread")]
async fn failpoints_cover_final_save_cleanup_failures_and_disk_watermark() {
    require_git!();
    struct ResetDiskMin;
    impl Drop for ResetDiskMin {
        fn drop(&mut self) {
            crate::run_worktree::set_test_disk_min_bytes(None);
        }
    }
    let _reset = ResetDiskMin;
    crate::run_worktree::set_test_disk_min_bytes(Some(u64::MAX));
    let dfx = Fx::new("https://github.com/acme/disk-gate");
    assert_err(dfx.try_lease(&req("dg1")).await, E::DiskExhausted);
    crate::run_worktree::set_test_disk_min_bytes(None);

    let fsfx = Fx::new("https://github.com/acme/final-save.git");
    TEST_MANIFEST_SAVE_TICK.with(|c| c.set(0));
    TEST_FAIL_MANIFEST_SAVE_ON_TICK.with(|c| c.set(2));
    assert_err(fsfx.try_lease(&req("fs1")).await, E::Io);
    TEST_FAIL_MANIFEST_SAVE_ON_TICK.with(|c| c.set(0));
    let m = fsfx.manifest();
    let sid = SlotId::parse(&m.slots.values().next().unwrap().slot_id).unwrap();
    assert!(
        m.slots
            .values()
            .all(|s| !matches!(s.state, S::Available | S::Leased))
    );
    fsfx.assert_lock(&fsfx.layout.slot_path(&sid).unwrap(), &sid)
        .await;
    assert!(!fsfx.lease("fs2").await.reused_available);

    let fx = Fx::new("https://github.com/acme/cleanup-fail.git");

    let l1 = fx.lease("cf1").await;
    let mut m1 = fx.prep_slot(&l1.slot_id);
    TEST_FAIL_WORKTREE_REMOVE.with(|c| c.set(true));
    let e1 = fx.fail_create(&mut m1, &l1, E::WorktreeLockFailed).await;
    TEST_FAIL_WORKTREE_REMOVE.with(|c| c.set(false));
    assert_eq!(e1, E::WorktreeCleanupFailed);
    assert!(l1.p().join(".git").is_file());
    fx.assert_lock(l1.p(), &l1.slot_id).await;
    fx.assert_q(&l1.slot_id, E::WorktreeCleanupFailed);
    let again = fx.lease("cf1b").await;
    assert!(!again.reused_available && again.slot_id != l1.slot_id);

    let l2 = fx.lease("cf2").await;
    let mut m2 = fx.prep_slot(&l2.slot_id);
    let locked = fx.admin(l2.p()).await.join("locked");
    wr(&locked, "foreign-operator\n");
    let e2 = fx.fail_create(&mut m2, &l2, E::WorktreeCreateFailed).await;
    assert_eq!(e2, E::ForeignWorktreeLock);
    assert!(l2.p().exists() && rd(&locked).contains("foreign-operator"));
    fx.assert_q(&l2.slot_id, E::ForeignWorktreeLock);

    let l3 = fx.lease("cf3").await;
    let mut m3 = fx.prep_slot(&l3.slot_id);
    TEST_FAIL_WORKTREE_UNLOCK.with(|c| c.set(true));
    let e3 = fx.fail_create(&mut m3, &l3, E::WorktreeCreateFailed).await;
    TEST_FAIL_WORKTREE_UNLOCK.with(|c| c.set(false));
    assert_eq!(e3, E::WorktreeCleanupFailed);
    fx.assert_lock(l3.p(), &l3.slot_id).await;
    assert_eq!(fx.state(l3.id()), S::Quarantined);
}

#[tokio::test]
async fn sweep_idle_floors_eviction_demotion_quarantine_and_archival() {
    require_git!();
    {
        let _floors = EnvGuard::new()
            .remove(REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV)
            .remove(REPO_POOL_EVICT_MIN_IDLE_SECS_ENV);
        let fx = Fx::new("https://github.com/acme/young-and-busy");
        let (young, busy) = (fx.lease("yl1").await, fx.lease("bs1").await);
        fx.retain("bs1").await;
        let out = fx.reclaim_idle(0).await;
        assert!(out.demoted.is_empty() && out.evicted.is_empty());
        assert_eq!(fx.state(young.id()), S::Starting);
        assert!(busy.p().exists());
    }

    let _floors = no_idle_floors();
    let fx = Fx::new("https://github.com/acme/evict-available");
    let ev = fx.lease("ev1").await;
    fx.retain("ev1").await;
    assert!(fx.reclaim(&claims(&[ev.id()]), 0).await.evicted.is_empty());
    fx.ret("ev1").await;
    assert!(fx.reclaim_idle(1).await.evicted.is_empty() && ev.p().exists());
    assert_evicted(&fx.reclaim_idle(0).await, ev.id(), ev.p());
    assert!(!fx.has_slot(ev.id()));

    let sl = fx.lease("sl1").await;
    let before_ts = fx.manifest().slots[sl.id()].updated_at.clone();
    assert!(fx.reclaim(&claims(&[sl.id()]), 8).await.demoted.is_empty());
    assert_eq!(fx.reclaim_idle(8).await.demoted, [sl.id()]);
    let rec = &fx.manifest().slots[sl.id()];
    assert_eq!(rec.state, S::Retained);
    assert!(rec.spawn_claim_token.is_none() && rec.updated_at == before_ts);
    let sl2 = fx.lease("sl2").await;
    assert_ne!(sl2.id(), sl.id());
    assert_eq!(fx.reclaim(&claims(&[sl2.id()]), 8).await.evicted, [sl.id()]);
    assert!(fx.rec("sl1").await.is_some());
    fx.ret("sl2").await;
    fx.reclaim_idle(0).await;

    let qe = fx.lease("qe1").await;
    fx.retain("qe1").await;
    fx.edit_manifest(|m| m.quarantine(qe.id(), E::FetchRequiredFailed));
    assert_evicted(&fx.reclaim_idle(8).await, qe.id(), qe.p());

    let ed = fx.lease("ed1").await;
    fx.retain("ed1").await;
    wr(&ed.p().join("unlanded.txt"), "keep me");
    assert_evicted(&fx.reclaim_idle(0).await, ed.id(), ed.p());
    let snap = snap_refs(&fx.base, ed.id(), "--format=%(refname)");
    assert_eq!(
        git_out(&fx.base, &["show", &format!("{snap}:unlanded.txt")]),
        "keep me"
    );

    let eo = fx.lease("eo1").await;
    fx.retain("eo1").await;
    wr(&eo.p().join("unlanded.txt"), "keep me");
    wr(
        &eo.p().join(".git"),
        "gitdir: /nonexistent/clone/.git/worktrees/gone\n",
    );
    assert!(
        fx.reclaim_idle(0)
            .await
            .evicted
            .iter()
            .any(|s| s == eo.id())
    );
    assert!(!fx.has_slot(eo.id()) && !eo.p().exists());
    let archived = fx
        .layout
        .pool_root()
        .join("orphaned")
        .join(eo.id())
        .join("unlanded.txt");
    assert_eq!(rd(&archived), "keep me");

    let vs = fx.lease("vs1").await;
    fx.retain("vs1").await;
    fs::remove_dir_all(vs.p()).unwrap();
    assert_eq!(fx.reclaim_idle(8).await.pruned, [vs.id()]);
    assert!(!fx.has_slot(vs.id()) && !fx.manifest().has_session("vs1"));

    let (ef1, ef2) = (fx.lease("ef1").await, fx.lease("ef2").await);
    fx.retain("ef1").await;
    fx.retain("ef2").await;
    let stuck = ef1.p().display().to_string();
    run_git(&fx.base, &["worktree", "unlock", &stuck]);
    run_git(
        &fx.base,
        &["worktree", "lock", "--reason", "someone else", &stuck],
    );
    assert_evicted(&fx.reclaim_idle(8).await, ef2.id(), ef2.p());
    assert!(ef1.p().join(".git").is_file() && fx.manifest().has_session("ef1"));
    let recs = load_rehydrate_records(&fx.layout).unwrap();
    assert!(recs.iter().all(|r| r.session_key != "ef1"));
    assert!(recs.iter().any(|r| r.session_key == "ef2"));
}

#[tokio::test]
async fn resting_sessions_rehydrate_recover_lost_trees_and_discard_broken_slots() {
    require_git!();
    for cold in [false, true] {
        let _env = cold.then(no_idle_floors);
        let _lock = (!cold).then(process_env_lock);
        let fx = Fx::new("https://github.com/acme/held-retained");
        let first = fx.lease("hr1").await;
        wr(&first.p().join("WIP.txt"), "dirty\n");
        fx.retain("hr1").await;
        let second = fx.lease("hr2").await;
        assert!(!second.reused_available && first.slot_id != second.slot_id);
        assert!(first.p().join("WIP.txt").is_file() && fx.manifest().has_session("hr1"));
        assert!(fx.unissued("hr1").await.unwrap().is_some());
    }

    let _floors = no_idle_floors();
    let fx = Fx::new("https://github.com/acme/rehydrate");
    let rh = fx.lease("rh1").await;
    let (tree, slot) = (rh.p().to_path_buf(), rh.id().to_string());
    commit_unpushed(&tree, "feat/rest");
    wr(&tree.join("draft.txt"), "uncommitted\n");
    fx.retain("rh1").await;
    let peer = req("rh-peer");
    fx.xfer(&auth_of(&req("rh1"), &rh.slot_id), &peer)
        .await
        .unwrap();
    mark_retained_at(&fx.layout, &peer).await.unwrap();

    assert_evicted(&fx.reclaim_idle(8).await, &slot, &tree);
    let rec = fx.rec("rh1").await.unwrap();
    assert_eq!(rec.slot_id, slot);
    assert_eq!(rec.instance_id, "inst-rh1");
    assert_eq!(rec.branch.as_deref(), Some("feat/rest"));
    assert!(rec.dirty_snapshot);
    let mut offered = vec![rh.slot_id.clone()].into_iter();
    let pick = || offered.next().unwrap_or_else(SlotId::generate);
    let fresh = allocate_slot_id(&fx.layout, &fx.manifest(), pick).unwrap();
    assert_ne!(
        fx.layout.slot_component(&fresh),
        fx.layout.slot_component(&rh.slot_id)
    );
    let stranger = LeaseRequest {
        instance_id: "inst-other".into(),
        ..req("rh1")
    };
    assert_err(fx.wake(&rec, &stranger).await, E::InvalidBinding);

    let succ = req_next(&req("rh1"), "rh1b");
    let woken = fx.wake(&rec, &succ).await.unwrap();
    assert_eq!(woken.p(), tree);
    assert_eq!(fx.state(&slot), S::Starting);
    fx.claim(&succ, &woken).await;
    let pb = retained_binding_for_session_at(&fx.layout, "rh-peer")
        .await
        .unwrap();
    let pr = req_next(&peer, "peer-reborn");
    let pl = fx.rebind(&pb.authority, &pr).await.unwrap();
    fx.claim(&pr, &pl).await;
    assert_eq!(pl.p(), tree);
    assert_eq!(branch(&tree), "feat/rest");
    assert_eq!(rd(&tree.join("landed.txt")), "committed\n");
    assert_eq!(rd(&tree.join("draft.txt")), "uncommitted\n");
    assert!(git_out(&tree, &["status", "--porcelain"]).contains("?? draft.txt"));
    assert!(fx.rec("rh1").await.is_none());

    for residue in [false, true] {
        let lfx = Fx::new("https://github.com/acme/lost-recover");
        let (l, head) = lfx.resting_commit("ld1").await;
        if residue {
            fs::remove_file(l.p().join(".git")).unwrap();
            wr(&l.p().join("stray.txt"), "residue\n");
        } else {
            fs::remove_dir_all(l.p()).unwrap();
        }
        assert!(lfx.record_lost("ld1").await.unwrap() && !l.p().exists());
        let r = lfx.rec("ld1").await.unwrap();
        assert_eq!(r.slot_id, l.id());
        assert_eq!(r.branch.as_deref(), Some("feat/lost"));
        assert!(!r.dirty_snapshot);
        lfx.assert_rec_wake("ld1", &head, l.p()).await;
        assert_eq!(rd(&l.p().join("landed.txt")), "committed\n");
        lfx.assert_owned(&l).await;
        assert!(!lfx.record_lost("ld1").await.unwrap());
    }

    let swfx = Fx::new("https://github.com/acme/lost-sweep");
    let (swl, sw_head) = swfx.resting_commit("ls1").await;
    fs::remove_dir_all(swl.p()).unwrap();
    assert_eq!(swfx.reclaim_idle(8).await.pruned, [swl.id()]);
    let swr = swfx.rec("ls1").await.unwrap();
    assert_eq!(swr.slot_id, swl.id());
    assert_eq!(swr.head_oid, sw_head);

    let ehfx = Fx::new("https://github.com/acme/evict-half-removed");
    let (ehl, eh_head) = ehfx.resting_commit("eh1").await;
    let admin = read_linked_worktree_admin_pointer(ehl.p()).unwrap();
    TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE.with(|c| c.set(true));
    let eh_out = ehfx.reclaim_idle(8).await;
    TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE.with(|c| c.set(false));
    assert!(!admin.exists());
    assert_evicted(&eh_out, ehl.id(), ehl.p());
    assert!(!ehfx.record_lost("eh1").await.unwrap());
    assert!(
        retained_binding_for_session_at(&ehfx.layout, "eh1")
            .await
            .is_err()
    );
    ehfx.assert_rec_wake("eh1", &eh_head, ehl.p()).await;

    let hwfx = Fx::new("https://github.com/acme/half-removed-wake");
    let (hwl, hw_head) = hwfx.resting_commit("hw1").await;
    let hwm = hwfx.manifest();
    let hwb = hwm
        .bindings
        .iter()
        .find(|b| b.session_key == "hw1")
        .cloned()
        .unwrap();
    let snap = SnapshotOutcome::default();
    let hw_cap = capture_rehydrate_record(hwl.p(), &hwb, &hwm.slots[hwl.id()], snap)
        .await
        .unwrap();
    fs::remove_dir_all(read_linked_worktree_admin_pointer(hwl.p()).unwrap()).unwrap();
    wr(&hwl.p().join("stray.txt"), "residue\n");
    assert_err(hwfx.record_lost("hw1").await, E::WorktreeCleanupFailed);
    assert!(hwl.p().join("stray.txt").is_file());
    save_rehydrate_records(&hwfx.layout, &[hw_cap]).unwrap();
    assert!(hwfx.record_lost("hw1").await.unwrap() && !hwl.p().exists());
    hwfx.assert_rec_wake("hw1", &hw_head, hwl.p()).await;

    let bfx = Fx::new("https://github.com/acme/broken-slots");
    let mg1 = bfx.lease("mg1").await;
    bfx.ret("mg1").await;
    fs::remove_file(mg1.p().join(".git")).unwrap();
    let mg2 = bfx.lease("mg2").await;
    assert_ne!(mg1.slot_id, mg2.slot_id);
    assert!(mg2.p().join(".git").is_file() && !mg1.p().exists());
    assert!(!bfx.has_slot(mg1.id()));

    bfx.retain("mg2").await;
    fs::remove_file(mg2.p().join(".git")).unwrap();
    let ma = auth_of(&req("mg2"), &mg2.slot_id);
    assert_err(
        bfx.rebind(&ma, &req_for("mg2", "mg2b")).await,
        E::WorktreeMissing,
    );
    assert_eq!(bfx.state(mg2.id()), S::Retained);
    let mg3 = bfx.lease("mg3").await;
    assert!(!mg2.p().exists() && !bfx.has_slot(mg2.id()));
    let mr = bfx.rec("mg2").await.unwrap();
    assert_eq!(bfx.wake(&mr, &repl_of(&mr)).await.unwrap().p(), mg2.p());

    let (other_base, _or) = setup_base(bfx.url);
    bfx.ret("mg3").await;
    replace_with_foreign_wt(&bfx.base, &other_base, mg3.p()).await;
    let fp2 = bfx.lease("fp2").await;
    assert_ne!(fp2.slot_id, mg3.slot_id);
    assert!(!bfx.has_slot(mg3.id()));
    bfx.assert_owned(&fp2).await;

    bfx.ret("fp2").await;
    bfx.edit_manifest(|m| m.quarantine(fp2.id(), E::VerifyFailed));
    let ra2 = bfx.lease("ra2").await;
    assert_eq!(ra2.slot_id, fp2.slot_id);
    let slot = &bfx.manifest().slots[fp2.id()];
    assert_eq!((slot.state, slot.quarantine_code), (S::Starting, None));
}

#[tokio::test]
async fn origin_fetch_confirm_branch_switch_rewrites_single_flight_and_base_pinning() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/fetch-confirm.git");
    let _ = take_required_fetch_perform_count(&fx.base);
    let first = fx.lease("fs1").await;
    let merged = commit_remote(&fx.remote, "main", "merged");
    set_ref(&fx.remote, "refs/heads/main", &merged);
    let second = fx.lease("fs2").await;
    assert_eq!(take_required_fetch_perform_count(&fx.base), 2);
    assert_eq!(rev(second.p(), "HEAD"), merged);
    assert_ne!(rev(first.p(), "HEAD"), merged);

    let f1 = required_fetch_and_resolve(&fx.base);
    let f2 = required_fetch_and_resolve(&fx.base);
    let (a, b) = tokio::join!(f1, f2);
    let (a, b) = (a.unwrap(), b.unwrap());
    assert_eq!((a.oid, a.base_ref), (b.oid, b.base_ref));
    assert_eq!(take_required_fetch_perform_count(&fx.base), 1);

    let (ws, _ws_r) = setup_base(fx.url);
    wr(&ws.join("README.md"), "workspace-distinct\n");
    git(&ws, "add README.md");
    git_commit(&ws, &[], "workspace diverge");
    fx.ret("fs1").await;
    let pl = lease_available_or_create_at(&fx.layout, &ws, fx.url, &req("pin2"))
        .await
        .unwrap();
    assert_eq!(pl.slot_id, first.slot_id);
    fx.assert_owned(&pl).await;
    let raw_p = PathBuf::from(fx.manifest().base_repo_path.unwrap());
    let p_base = canonicalize_pool_base_path(&raw_p).unwrap();
    let b_canon = canonicalize_pool_base_path(&fx.base).unwrap();
    assert!(paths_equal_platform(&p_base, &b_canon));

    git(&fx.remote, "symbolic-ref HEAD refs/heads/gone");
    assert_err(fx.try_lease(&req("nd1")).await, E::BaseRefUnresolved);

    for (delete_old, stale_new) in [(false, false), (true, false), (false, true)] {
        let sfx = Fx::new("https://github.com/acme/default-switch.git");
        let init = rev(&sfx.remote, "main");
        if stale_new {
            set_ref(&sfx.remote, "refs/heads/trunk", &init);
            git(
                &sfx.base,
                "fetch -q origin +refs/heads/trunk:refs/remotes/origin/trunk",
            );
        }
        let trunk = commit_remote(&sfx.remote, &init, "trunk tip");
        let main_tip = commit_remote(&sfx.remote, &init, "main moved");
        set_ref(&sfx.remote, "refs/heads/trunk", &trunk);
        set_ref(&sfx.remote, "refs/heads/main", &main_tip);
        git(&sfx.remote, "symbolic-ref HEAD refs/heads/trunk");
        if delete_old {
            git(&sfx.remote, "update-ref -d refs/heads/main");
        }
        assert_eq!(rev(&sfx.base, "origin/HEAD"), init);
        let l = sfx.lease("ds1").await;
        assert_eq!(l.base_ref, "origin/trunk");
        assert_eq!(rev(l.p(), "HEAD"), trunk);
        assert_eq!(rev(&sfx.base, "origin/HEAD"), trunk);
    }

    for unrelated in [false, true] {
        let rfx = Fx::new("https://github.com/acme/rewritten-origin");
        let orig = rev(&rfx.base, "HEAD");
        let active = rfx.lease("active").await;
        let orig_readme = rd(&active.p().join("README.md"));
        wr(&active.p().join("README.md"), "active work\n");
        git_commit(&rfx.base, &["--allow-empty"], "local-only");
        let local = rev(&rfx.base, "HEAD");
        set_ref(&rfx.base, "refs/remotes/origin/main", &local);
        wr(&rfx.base.join("README.md"), "local work\n");
        let target = if unrelated {
            commit_tree(&rfx.remote, "main^{tree}", None, "root")
        } else {
            orig.clone()
        };
        set_ref(&rfx.remote, "refs/heads/main", &target);
        let fresh = rfx.lease("fresh").await;
        assert_eq!(rev(&rfx.base, "origin/main"), target);
        assert_eq!(rev(&rfx.base, "HEAD"), local);
        assert_eq!(rev(active.p(), "HEAD"), orig);
        assert_eq!(rev(fresh.p(), "HEAD"), target);
        assert_eq!(rd(&rfx.base.join("README.md")), "local work\n");
        assert_eq!(rd(&active.p().join("README.md")), "active work\n");
        assert_eq!(rd(&fresh.p().join("README.md")), orig_readme);
    }

    let (rbase, _rrem) = setup_base("https://github.com/acme/rejected-fetch");
    git_commit(&rbase, &["--allow-empty"], "local-only");
    set_ref(&rbase, "refs/remotes/origin/main", "HEAD");
    let f_args = [
        "fetch",
        "--no-tags",
        "origin",
        "refs/heads/main:refs/remotes/origin/main",
    ];
    let fail = GitRepo(&rbase)
        .run(&f_args, GIT_FETCH_TIMEOUT)
        .await
        .unwrap_err();
    let ferr = required_fetch_error(fail, false);
    assert_eq!(ferr.code, E::FetchRequiredFailed);
    assert!(ferr.message.contains("[rejected]") && ferr.message.contains("non-fast-forward"));
    assert!(!ferr.message.contains("git command failed"));

    let occ = tmp("wt-add-classified");
    fs::create_dir_all(&occ).unwrap();
    xmatrix_test_support::git::init_repo_with_commit(&occ);
    let fetched = ResolvedBase {
        base_ref: "main".into(),
        oid: rev(&occ, "HEAD"),
        confirmed_at: now_rfc3339(),
        history_rewritten: None,
    };
    let occupied = occ.join("occupied");
    fs::create_dir_all(occupied.join("something")).unwrap();
    let werr = create_linked_slot_required_fetch(&occ, &occupied, &fetched)
        .await
        .unwrap_err();
    assert_eq!(werr.code, E::WorktreeCreateFailed);
    assert!(werr.message.contains("already exists") && werr.message.contains("fatal:"));
}

#[tokio::test]
async fn baseline_tracks_actual_fetch_tip_and_avoids_false_rewrite_notices() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/baseline-race");
    let old = rev(&fx.remote, "main");
    let advertised = commit_remote(&fx.remote, &old, "advertised");
    let tip = commit_remote(&fx.remote, &advertised, "moved before fetch");
    set_ref(&fx.remote, "refs/heads/main", &tip);
    let r = materialize_advertised_default(&fx.base, "main", &advertised, now_rfc3339(), false);
    let res = r.await.ok().unwrap();
    assert_eq!(res.oid, tip);
    assert_eq!(res.history_rewritten, Some(false));
    validate_updated_at(&res.confirmed_at).unwrap();
    let path = tmp("actual-base");
    fs::remove_dir(&path).unwrap();
    let (_, used) = create_linked_slot_required_fetch(&fx.base, &path, &res)
        .await
        .unwrap();
    assert_eq!(used, tip);
    assert_eq!(rev(&path, "HEAD"), tip);

    let confirm_rw = || async {
        confirm_origin_default_once(&fx.base, false)
            .await
            .ok()
            .unwrap()
            .history_rewritten
    };
    set_ref(&fx.remote, "refs/heads/main", &old);
    assert_eq!(confirm_rw().await, Some(true));
    set_ref(&fx.remote, "refs/heads/trunk", &advertised);
    git(&fx.remote, "symbolic-ref HEAD refs/heads/trunk");
    assert_eq!(confirm_rw().await, None);
    git(&fx.base, "update-ref -d refs/remotes/origin/trunk");
    assert_eq!(confirm_rw().await, None);

    let oid = rev(&fx.base, "HEAD");
    assert_eq!(proven_ancestor(&fx.base, &oid, &oid).await, Some(true));
    assert_eq!(proven_ancestor(&fx.base, &"0".repeat(40), &oid).await, None);
    let shallow = tmp("shallow");
    let url = format!("file://{}", fx.remote.display());
    run_git(&shallow, &["clone", "-q", "--depth", "1", &url, "."]);
    assert_eq!(proven_ancestor(&shallow, &oid, &oid).await, None);
}

#[tokio::test]
async fn retained_baseline_uses_recorded_base_preserves_work_and_warns_once() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/baseline-retained");
    let request = req("baseline");
    let lease = fx.try_lease(&request).await.unwrap();
    let fresh = fx.obs(&request, &lease, false).await;
    assert_eq!(fresh.base_oid, rev(lease.p(), "HEAD"));
    assert!(fresh.confirmed_at.is_some());
    commit_unpushed(lease.p(), "normal-work");
    wr(&lease.p().join("dirty.txt"), "keep this\n");
    let head = rev(lease.p(), "HEAD");
    let ord = fx.obs(&request, &lease, true).await;
    assert_eq!(ord.relationship, Some(BaseRelationship::Ancestor));
    assert!(!ord.warn_agent);

    let root = commit_tree(
        &fx.remote,
        &format!("{}^{{tree}}", fresh.base_oid),
        None,
        "root",
    );
    set_ref(&fx.remote, "refs/heads/main", &root);
    let div = fx.obs(&request, &lease, true).await;
    assert_eq!(div.relationship, Some(BaseRelationship::Diverged));
    assert!(div.warn_agent && div.notice_key.is_some());
    assert!(fx.obs(&request, &lease, true).await.warn_agent);
    acknowledge_baseline_warning_at(&fx.layout, &request)
        .await
        .unwrap();
    mark_retained_at(&fx.layout, &request).await.unwrap();

    let ret = retained_binding_for_session_at(&fx.layout, &request.session_key)
        .await
        .unwrap();
    let repl = req_next(&request, "later");
    let resumed = fx.rebind(&ret.authority, &repl).await.unwrap();
    let later = fx.obs(&repl, &resumed, true).await;
    assert!(!later.warn_agent && later.notice_key == div.notice_key);
    assert_eq!(later.confirmed_at, fresh.confirmed_at);
    assert_eq!(rev(resumed.p(), "HEAD"), head);
    assert_eq!(rd(&resumed.p().join("dirty.txt")), "keep this\n");

    git(&fx.remote, "symbolic-ref HEAD refs/heads/missing");
    let unk = fx.obs(&repl, &resumed, true).await;
    assert_eq!(unk.relationship, Some(BaseRelationship::Unknown));
    assert!(unk.notice_key.is_none() && !unk.warn_agent);
    assert_eq!(rev(resumed.p(), "HEAD"), head);
}

#[tokio::test]
async fn lease_recovers_missing_delta_bases_and_cancelled_fetch_leader_wakes_waiter() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/delta-recovery");
    let writer = tmp("writer");
    run_git(
        &writer,
        &["clone", "-q", &fx.remote.display().to_string(), "."],
    );
    let original: String = (0..3000)
        .map(|i| format!("{i:06} stable content that is unchanged between revisions\n"))
        .collect();
    wr(&writer.join("payload.txt"), &original);
    git(&writer, "add .");
    git_commit(&writer, &[], "base");
    git(&writer, "push -q origin main");
    git(&fx.base, "-c fetch.unpackLimit=999999 fetch -q origin");
    let (old_tip, blob) = (
        rev(&fx.base, "origin/main"),
        rev(&fx.base, "origin/main:payload.txt"),
    );
    let older = fx.lease("old").await;
    commit_unpushed(older.p(), "keep-local-work");
    let local_tip = rev(older.p(), "HEAD");
    wr(&older.p().join("README.md"), "uncommitted work\n");

    let updated = original.replace("001500 stable content", "001500 changed content");
    wr(&writer.join("payload.txt"), &updated);
    git(&writer, "add .");
    git_commit(&writer, &[], "delta");
    git(&writer, "push -q origin main");
    let new_tip = rev(&writer, "HEAD");
    fs::remove_file(
        fx.base
            .join(".git/objects")
            .join(&blob[..2])
            .join(&blob[2..]),
    )
    .unwrap();
    git(&fx.base, "config fetch.unpackLimit 1");
    let f_args = [
        "fetch",
        "--no-tags",
        "origin",
        "+refs/heads/main:refs/remotes/origin/main",
    ];
    let failed = GitRepo(&fx.base)
        .run(&f_args, GIT_FETCH_TIMEOUT)
        .await
        .unwrap_err();
    assert!(failed.as_str().contains("unresolved delta"));
    assert_eq!(rev(&fx.base, "origin/main"), old_tip);

    let recovered = fx.lease("new").await;
    assert_eq!(rev(recovered.p(), "HEAD"), new_tip);
    assert_eq!(rd(&recovered.p().join("payload.txt")), updated);
    assert_eq!(rev(older.p(), "HEAD"), local_tip);
    assert_eq!(branch(older.p()), "keep-local-work");
    assert_eq!(rd(&older.p().join("README.md")), "uncommitted work\n");
    git(&fx.base, "fsck --full");

    let key = fetch_coordinator_key(&fx.base);
    let inflight = Arc::new(InFlightFetch {
        result: StdMutex::new(None),
        done: tokio::sync::Notify::new(),
    });
    let st = FetchRepoState {
        inflight: Some(inflight.clone()),
    };
    lock_unpoisoned(fetch_repo_states()).insert(key.clone(), st);
    let lead = InFlightFetchLeadGuard {
        key,
        inflight,
        completed: false,
    };
    let base = fx.base.to_path_buf();
    let waiter = tokio::spawn(async move { required_fetch_and_resolve(&base).await });
    tokio::time::sleep(Duration::from_millis(30)).await;
    drop(lead);
    let res = tokio::time::timeout(Duration::from_secs(10), waiter).await;
    assert_eq!(res.unwrap().unwrap().unwrap().base_ref, "origin/main");
}

#[tokio::test]
async fn retained_handoff_captures_exact_work_before_and_after_eviction() {
    require_git!();
    let _floors = no_idle_floors();
    let fx = Fx::new("https://github.com/acme/retained-handoff");
    let request = req("he1");
    let lease = fx.try_lease(&request).await.unwrap();
    commit_unpushed(lease.p(), "feat/unfinished");
    wr(&lease.p().join("draft.txt"), "half done\n");
    let exact = auth_of(&request, &lease.slot_id);
    assert!(fx.handoff_src(&exact).await.is_err());
    mark_retained_at(&fx.layout, &request).await.unwrap();

    for field in ["session", "instance", "run", "execution", "slot"] {
        let mut stale = exact.clone();
        match field {
            "session" => stale.session_key = "another".into(),
            "instance" => stale.instance_id = "another".into(),
            "run" => stale.run_id = "another".into(),
            "execution" => stale.execution_key = "another".into(),
            _ => stale.slot_id = "a".repeat(32),
        }
        assert!(fx.handoff_src(&stale).await.is_err(), "{field}");
    }

    let expected = [("landed.txt", "committed"), ("draft.txt", "half done")];
    let source = fx.handoff_src(&exact).await.unwrap();
    assert!(source.cwd == lease.p() && source.captured.is_none());
    let fast = tokio::time::timeout(Duration::from_millis(50), fx.reclaim_idle(8)).await;
    assert!(fast.is_err());
    let work = crate::run_worktree::capture_handoff_work(&source.cwd, "sleeping")
        .await
        .unwrap();
    assert_commit_files(&source.cwd, &work.commit, &expected);
    drop(source);

    assert_evicted(&fx.reclaim_idle(8).await, lease.id(), lease.p());
    let source = fx.handoff_src(&exact).await.unwrap();
    let captured = source.captured.as_ref().unwrap();
    assert!(captured.dirty);
    assert_commit_files(&source.cwd, &captured.commit, &expected);
    drop(source);
    let stale = BindingAuthority {
        run_id: "later-run".into(),
        ..exact
    };
    assert!(fx.handoff_src(&stale).await.is_err());
}

#[tokio::test]
async fn agent_checkout_lifecycle_and_nonblocking_bindings_scan() {
    require_git!();
    let fx = Fx::new("https://github.com/acme/checkout.git");
    let first = fx.checkout(&req("co1")).await;
    let fid = first.slot_id.as_str();
    assert_eq!(first.outcome, CheckoutOutcome::Created);
    assert_eq!(fx.state(fid), S::Leased);
    let again = fx.checkout(&req("co1")).await;
    assert_eq!(again.outcome, CheckoutOutcome::Held);
    assert_eq!(again.worktree_path, first.worktree_path);

    let m = fx.manifest();
    let live = PoolLiveness {
        sessions: ["co1".into()].into_iter().collect(),
        ..Default::default()
    };
    assert!(live.claims_in(&m, fid, &first.worktree_path));
    assert!(!PoolLiveness::default().claims_in(&m, fid, &first.worktree_path));

    let found = bindings_where_at(&fx.pools, |h| h.session_key == "co1").await;
    assert!(found.len() == 1 && found[0].1.slot_id == fid);
    assert!(
        bindings_where_at(&fx.pools, |h| h.session_key == "other")
            .await
            .is_empty()
    );

    assert!(retain_exited_at(&fx.layout, &req("co1")).await.unwrap());
    let reborn = fx.checkout(&req_next(&req("co1"), "co1-b")).await;
    assert_eq!(reborn.outcome, CheckoutOutcome::Reborn);
    assert_eq!(reborn.worktree_path, first.worktree_path);
    let m2 = fx.manifest();
    assert_eq!(m2.slots[fid].state, S::Leased);
    assert!(m2.bindings.len() == 1 && m2.bindings[0].run_id == "run-co1-b");
    assert_ne!(
        fx.checkout(&req("co2")).await.worktree_path,
        first.worktree_path
    );

    let repo_b = "https://github.com/acme/free-b.git";
    let (base_b, _rb) = setup_base(repo_b);
    let layout_b = layout_for(repo_b, &fx.pools);
    let lb = checkout_for_session_at(&layout_b, &base_b, repo_b, &req("sess-b"))
        .await
        .unwrap();
    let _busy = PoolGuard::acquire(&fx.layout).await.unwrap();
    let scan = bindings_where_at(&fx.pools, |h| h.session_key == "sess-b");
    let scanned = tokio::time::timeout(Duration::from_secs(2), scan)
        .await
        .expect("must not block on unrelated busy pool");
    assert!(scanned.len() == 1 && scanned[0].1.slot_id == lb.slot_id.as_str());
}
