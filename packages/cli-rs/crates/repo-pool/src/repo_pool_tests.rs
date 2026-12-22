// --- tests ---

#[cfg(test)]
#[expect(
    clippy::await_holding_lock,
    reason = "each #[tokio::test] runs on its own thread; the guard only serializes process-global env across test threads"
)]
mod tests {
    use super::*;
    use PoolErrorCode as E;
    use SlotState as S;
    use std::fs;
    use xmatrix_test_support::{
        EnvGuard, TempDir,
        git::{available as git_available, command as git_cmd, run as run_git},
        process_env_lock,
    };

    macro_rules! require_git {
        () => {
            if !git_available() {
                return;
            }
        };
    }

    include!("repo_pool_baseline_tests.rs");
    include!("repo_pool_fetch_tests.rs");

    fn tmp(label: &str) -> TempDir {
        TempDir::short(label)
    }
    fn id(s: &str) -> CanonicalRepoIdentity {
        canonical_repo_identity(s).unwrap()
    }
    fn write(p: &Path, body: &str) {
        fs::write(p, body).unwrap();
    }
    fn read_lf(p: &Path) -> String {
        fs::read_to_string(p).unwrap().replace("\r\n", "\n")
    }
    fn assert_err<T: std::fmt::Debug>(r: Result<T, PoolError>, code: PoolErrorCode) {
        assert_eq!(r.unwrap_err().code, code);
    }
    fn git_commit(dir: &Path, extra: &[&str], msg: &str) {
        let mut args = vec![
            "-c",
            "user.email=t@t",
            "-c",
            "user.name=T",
            "commit",
            "-qm",
            msg,
        ];
        args.extend_from_slice(extra);
        run_git(dir, &args);
    }

    fn setup_base_with_local_fetch(url: &str) -> (TempDir, TempDir) {
        let (remote, seed, base) = (tmp("br"), tmp("sd"), tmp("bs"));
        run_git(&seed, &["init", "--quiet", "--initial-branch=main"]);
        write(&seed.join("README.md"), "v1\n");
        write(&seed.join(".gitignore"), "node_modules/\n.env\n");
        run_git(&seed, &["add", "."]);
        git_commit(&seed, &[], "init");
        let r_url = remote.display().to_string();
        run_git(&seed, &["clone", "--bare", "--quiet", ".", &r_url]);
        let mut cmd = git_cmd();
        cmd.args([
            "clone",
            "-q",
            "-c",
            "user.email=t@t",
            "-c",
            "user.name=T",
            &r_url,
        ]);
        assert!(cmd.arg(base.as_os_str()).status().unwrap().success());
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

    struct PoolFixture {
        identity_url: &'static str,
        base: TempDir,
        remote: TempDir,
        pools: TempDir,
        layout: RepoPoolLayout,
    }

    impl PoolFixture {
        fn new(url: &'static str) -> Self {
            let (base, remote) = setup_base_with_local_fetch(url);
            let pools = tmp("pl");
            let layout = layout_for(url, &pools);
            Self {
                identity_url: url,
                base,
                remote,
                pools,
                layout,
            }
        }
        fn new_legacy(url: &'static str) -> (Self, RepoKeyId) {
            let (base, remote) = setup_base_with_local_fetch(url);
            let pools = tmp("lcy");
            let key = repo_key_id(&id(url));
            fs::create_dir_all(pools.join(key.as_str())).unwrap();
            let layout = RepoPoolLayout::create(&pools, key.clone()).unwrap();
            (
                Self {
                    identity_url: url,
                    base,
                    remote,
                    pools,
                    layout,
                },
                key,
            )
        }
        fn mpath(&self) -> PathBuf {
            self.layout.pool_root().join(MANIFEST_FILE)
        }
        async fn try_lease(&self, r: &LeaseRequest) -> Result<LeaseResult, PoolError> {
            lease_available_or_create_at(&self.layout, &self.base, self.identity_url, r).await
        }
        async fn lease(&self, s: &str) -> LeaseResult {
            self.try_lease(&req(s)).await.unwrap()
        }
        async fn lease_req(&self, r: &LeaseRequest) -> LeaseResult {
            self.try_lease(r).await.unwrap()
        }
        async fn retain(&self, s: &str) {
            mark_retained_at(&self.layout, &req(s)).await.unwrap();
        }
        async fn retain_req(&self, r: &LeaseRequest) {
            mark_retained_at(&self.layout, r).await.unwrap();
        }
        async fn return_abandoned(&self, s: &str) {
            return_abandoned_slot_at(&self.layout, &self.base, &req(s))
                .await
                .unwrap();
        }
        async fn try_return(&self, s: &str) -> Result<(), PoolError> {
            return_abandoned_slot_at(&self.layout, &self.base, &req(s)).await
        }
        async fn rebind(
            &self,
            a: &BindingAuthority,
            r: &LeaseRequest,
        ) -> Result<LeaseResult, PoolError> {
            rebind_retained_lease_at(&self.layout, &self.base, a, r).await
        }
        async fn xfer(
            &self,
            a: &BindingAuthority,
            r: &LeaseRequest,
        ) -> Result<LeaseResult, PoolError> {
            transfer_retained_lease_at(&self.layout, &self.base, a, r).await
        }
        async fn claim(&self, r: &LeaseRequest, l: &LeaseResult) {
            let a = authority_for(r, &l.slot_id);
            claim_starting_lease_at(&self.layout, &a, &l.spawn_claim_token, &l.worktree_path)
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
        fn update_manifest(&self, f: impl FnOnce(&mut RepoPoolManifest)) -> RepoPoolManifest {
            let mut m = self.manifest();
            f(&mut m);
            save_manifest_at(self.layout.pool_root(), &m).unwrap();
            m
        }
        fn quarantine(&self, id: &str, code: PoolErrorCode) {
            self.update_manifest(|m| {
                let s = m.slots.get_mut(id).unwrap();
                s.state = S::Quarantined;
                s.quarantine_code = Some(code);
            });
        }
        fn state(&self, id: &str) -> SlotState {
            self.manifest().slots[id].state
        }
        fn has_slot(&self, id: &str) -> bool {
            self.manifest().slots.contains_key(id)
        }
        fn has_binding(&self, s: &str) -> bool {
            self.manifest().bindings.iter().any(|b| b.session_key == s)
        }
        async fn assert_owned(&self, l: &LeaseResult) {
            verify_pool_worktree_ownership(&self.layout, &self.base, &l.worktree_path, &l.slot_id)
                .await
                .unwrap();
        }
        async fn lock_reason(&self, p: &Path) -> Option<String> {
            read_worktree_lock_reason(&self.base, p).await.unwrap()
        }
        async fn assert_owned_lock(&self, p: &Path, sid: &SlotId) {
            let exp = pool_worktree_lock_reason(&self.layout, sid);
            assert_eq!(self.lock_reason(p).await.as_deref(), Some(exp.as_str()));
        }
        async fn admin(&self, p: &Path) -> PathBuf {
            resolve_validated_worktree_admin(&self.base, p)
                .await
                .unwrap()
        }
        fn assert_quarantined(&self, sid: &SlotId, code: PoolErrorCode) -> RepoPoolManifest {
            let m = self.manifest();
            let s = &m.slots[sid.as_str()];
            assert_eq!(s.state, S::Quarantined);
            assert_eq!(s.quarantine_code, Some(code));
            m
        }
        async fn git_out(&self, dir: &Path, args: &[&str]) -> String {
            git(dir, args, GIT_LOCAL_TIMEOUT).await.unwrap()
        }
        async fn rehydrate_rec(&self, s: &str) -> Option<RehydrateRecord> {
            rehydrate_record_for_session_at(&self.layout, s)
                .await
                .unwrap()
        }
        async fn rehydrate(
            &self,
            rec: &RehydrateRecord,
            r: &LeaseRequest,
        ) -> Result<LeaseResult, PoolError> {
            rehydrate_retained_lease_at(&self.layout, &self.base, rec, r).await
        }
        async fn record_lost(&self, s: &str) -> Result<bool, PoolError> {
            record_lost_retained_checkout_at(&self.layout, &self.base, s).await
        }
        async fn unissued(&self, s: &str) -> Result<Option<RetainedLease>, PoolError> {
            retained_binding_for_unissued_reborn_at(&self.pools, self.layout.repo_key(), s).await
        }
        async fn retained_binding(&self, s: &str) -> Result<RetainedLease, PoolError> {
            retained_binding_for_session_at(&self.layout, s).await
        }
        async fn finalize_fail(
            &self,
            m: &mut RepoPoolManifest,
            l: &LeaseResult,
            c: PoolErrorCode,
        ) -> PoolErrorCode {
            let e = PoolError::new(c, "primary");
            let r = finalize_create_failure(
                self.layout.pool_root(),
                m,
                &self.layout,
                &self.base,
                &l.worktree_path,
                &l.slot_id,
                e,
            );
            r.await.unwrap_err().code
        }
        async fn resting_with_commit(&self, s: &str) -> (LeaseResult, String) {
            let l = self.lease(s).await;
            commit_unpushed_work(&l.worktree_path, "feat/lost");
            let head = rev(&l.worktree_path, "HEAD");
            self.retain(s).await;
            (l, head)
        }
        async fn obs(&self, r: &LeaseRequest, l: &LeaseResult, fetch: bool) -> RepositoryBaseline {
            observe_lease_baseline_at(&self.layout, &self.base, r, l, fetch)
                .await
                .unwrap()
        }
        async fn checkout(&self, r: &LeaseRequest) -> CheckoutResult {
            checkout_for_session_at(&self.layout, &self.base, self.identity_url, r)
                .await
                .unwrap()
        }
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
    fn authority_for(r: &LeaseRequest, sid: &SlotId) -> BindingAuthority {
        BindingRecord::for_lease(sid, r).authority()
    }
    fn replacement_for(rec: &RehydrateRecord) -> LeaseRequest {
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
            ..PoolLiveness::default()
        }
    }
    fn no_idle_floors() -> EnvGuard {
        EnvGuard::new()
            .set(REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV, "0")
            .set(REPO_POOL_EVICT_MIN_IDLE_SECS_ENV, "0")
            .set(REPO_POOL_RESTING_EVICT_SECS_ENV, "0")
    }
    fn commit_unpushed_work(tree: &Path, branch: &str) {
        run_git(tree, &["checkout", "--quiet", "-b", branch]);
        write(&tree.join("landed.txt"), "committed\n");
        run_git(tree, &["add", "landed.txt"]);
        git_commit(tree, &[], "unpushed");
    }
    fn commit_on_remote(remote: &Path, parent: &str, msg: &str) -> String {
        let t = format!("{parent}^{{tree}}");
        let a = [
            "-c",
            "user.name=T",
            "-c",
            "user.email=t@t",
            "commit-tree",
            &t,
            "-p",
            parent,
            "-m",
            msg,
        ];
        let out = git_cmd().arg("-C").arg(remote).args(a).output().unwrap();
        assert!(out.status.success());
        String::from_utf8_lossy(&out.stdout).trim().into()
    }
    fn rev(path: &Path, r: &str) -> String {
        let out = git_cmd()
            .arg("-C")
            .arg(path)
            .args(["rev-parse", r])
            .output()
            .unwrap();
        assert!(out.status.success(), "rev-parse {r}");
        String::from_utf8_lossy(&out.stdout).trim().into()
    }
    fn current_branch(tree: &Path) -> String {
        let out = git_cmd()
            .arg("-C")
            .arg(tree)
            .args(["symbolic-ref", "--short", "HEAD"])
            .output()
            .unwrap();
        String::from_utf8(out.stdout).unwrap().trim().into()
    }
    fn assert_evicted(outcome: &PoolReclaimOutcome, slot: &str, tree: &Path) {
        assert_eq!(outcome.evicted, [slot]);
        assert!(!tree.exists());
    }
    async fn replace_with_foreign_worktree(base: &Path, foreign: &Path, path: &Path) {
        let arg = path.display().to_string();
        let _ = git(base, &["worktree", "unlock", &arg], GIT_LOCAL_TIMEOUT).await;
        let _ = git(
            base,
            &["worktree", "remove", "--force", &arg],
            GIT_MUTATION_TIMEOUT,
        )
        .await;
        let oid = git(foreign, &["rev-parse", "HEAD"], GIT_LOCAL_TIMEOUT)
            .await
            .unwrap();
        let args = ["worktree", "add", "--detach", &arg, &oid];
        git(foreign, &args, GIT_WORKTREE_ADD_TIMEOUT).await.unwrap();
    }
    async fn rehydrate_at_original_path(fx: &PoolFixture, rec: &RehydrateRecord, tree: &Path) {
        let woken = fx.rehydrate(rec, &replacement_for(rec)).await.unwrap();
        assert_eq!(woken.worktree_path, tree);
        assert_eq!(current_branch(tree), "feat/lost");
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

    #[test]
    fn layout_compact_legacy_claims_and_slot_allocation_invariants() {
        let cfg = tmp("cfg");
        let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", cfg.path());
        assert_eq!(default_repo_pools_root().unwrap(), cfg.join("repo-pools"));

        let pools = tmp("cmp");
        let layout = layout_for("acme/widget", &pools);
        let slot = SlotId::generate();
        let sp = layout.slot_path(&slot).unwrap();
        let key_s = layout.repo_key().as_str();
        let legacy_sp = pools.join(key_s).join(SLOTS_DIR).join(slot.as_str());
        assert_eq!(layout.pool_root().file_name().unwrap().len(), 8);
        assert_eq!(sp.file_name().unwrap().len(), 6);
        assert_eq!(legacy_sp.as_os_str().len() - sp.as_os_str().len(), 88);
        assert!(!layout.pool_root().join(SLOTS_DIR).exists());
        let resumed = RepoPoolLayout::from_persisted(&pools, key_s).unwrap();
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
        write(&legacy.join(MANIFEST_FILE), "not json");
        let fb = RepoPoolLayout::for_session(&lpools, key.clone(), &["any"]).unwrap();
        assert_eq!(fb.pool_root(), legacy);

        let cpools = tmp("col");
        let k1 = format!("{}{}", "a".repeat(8), "b".repeat(56));
        let k2 = format!("{}{}", "a".repeat(8), "c".repeat(56));
        let clayout = RepoPoolLayout::from_persisted(&cpools, &k1).unwrap();
        assert_err(
            RepoPoolLayout::from_persisted(&cpools, &k2),
            E::ManifestMismatch,
        );
        assert!(!clayout.pool_root().join(MANIFEST_FILE).exists());
        clayout.revalidate_on_disk().unwrap();

        for bad in ["", &"f".repeat(64)] {
            write(&layout.pool_root().join(POOL_KEY_FILE), bad);
            assert_err(layout.revalidate_on_disk(), E::ManifestMismatch);
            assert_err(
                RepoPoolLayout::from_persisted(&pools, key_s),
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
        let alayout = layout_for(ident.as_str(), &apools);
        let mut m = empty_manifest(&ident, COMPACT_MANIFEST_VERSION);
        let mk = |p: &str, f: &str| SlotId::parse(&format!("{p}{}", f.repeat(26))).unwrap();
        let (s1, s2) = (mk("aaaaaa", "1"), mk("aaaaaa", "2"));
        let (s3, s4) = (mk("bbbbbb", "3"), mk("cccccc", "4"));
        let mut rec = sample_slot(s1.as_str(), S::Quarantined);
        rec.quarantine_code = Some(E::VerifyFailed);
        m.slots.insert(s1.as_str().into(), rec.clone());
        fs::create_dir(alayout.slot_path(&s3).unwrap()).unwrap();
        let mut cands = [s2.clone(), s3, s4.clone()].into_iter();
        assert_eq!(
            allocate_slot_id(&alayout, &m, || cands.next().unwrap()).unwrap(),
            s4
        );
        assert_err(
            allocate_slot_id(&alayout, &m, || s2.clone()),
            E::WorktreeCreateFailed,
        );
        validate_manifest(&m).unwrap();
        let rec2 = SlotRecord {
            slot_id: s2.as_str().into(),
            ..rec
        };
        m.slots.insert(s2.as_str().into(), rec2);
        assert_err(validate_manifest(&m), E::ManifestCorrupt);
        m.version = MANIFEST_VERSION;
        validate_manifest(&m).unwrap();
        assert_err(
            validate_manifest_matches_layout(&m, &alayout),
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
        write(&root.join("pool.json.stale.tmp"), "not-json");
        assert_eq!(
            load_manifest_at(&root).unwrap().unwrap().repo_key_id,
            m.repo_key_id
        );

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
        av.last_base_ref = Some("origin/main".into());
        av.last_base_oid = Some("0".repeat(40));
        let sv = serde_json::to_value(av).unwrap();
        assert!(
            serde_json::from_value::<SlotRecord>(extra(sv, "worktreePath", "x".into())).is_err()
        );
        let bv =
            serde_json::to_value(BindingRecord::for_lease(&SlotId::generate(), &req("s"))).unwrap();
        assert!(serde_json::from_value::<BindingRecord>(extra(bv, "repoKey", "x".into())).is_err());

        for (raw, exp) in [
            (r"\\?\C:\Users\x\repo", r"C:\Users\x\repo"),
            (r"\\?\UNC\server\share\repo", r"\\server\share\repo"),
            (r"C:\plain\path", r"C:\plain\path"),
        ] {
            assert_eq!(
                strip_extended_length_prefix(PathBuf::from(raw)),
                PathBuf::from(exp)
            );
        }

        let pe = PoolError::new(E::Internal, "https://u:p@host/r?access_token=zzz#h");
        assert!(!pe.message.contains("access_token=zzz") && !pe.message.contains("u:p@"));
        let raw = "From https://u:s1@gh/a?token=s2\nfatal: password=s3 token=s4 ghp_s5\n ! [rejected] (non-fast-forward)";
        let fe = required_fetch_error(GitCommandError::new(GitRunError::Failed, raw), false);
        for sec in ["s1", "s2", "s3", "s4", "ghp_s5"] {
            assert!(!fe.message.contains(sec));
        }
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
            assert!(!red.contains(&tok) && red.len() <= MAX_SANITIZED_DETAIL + 3);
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
        assert_eq!(
            parse_lost_checkout_head(porc, "xmatrix-pool:k/a", Path::new("/o")),
            Some(ha)
        );
        assert_eq!(
            parse_lost_checkout_head(porc, "xmatrix-pool:k/b", Path::new("/pools/b")),
            Some(hb)
        );
        assert_eq!(
            parse_lost_checkout_head(porc, "xmatrix-pool:k/c", Path::new("/pools/c")),
            None
        );

        let oid = "0123456789abcdef0123456789abcdef01234567";
        let main_ls = format!("ref: refs/heads/main\tHEAD\n{oid}\tHEAD\n");
        assert_eq!(
            parse_ls_remote_head(&main_ls),
            Some(("main".into(), oid.into()))
        );
        let rel_ls = format!("ref: refs/heads/release/1.2  HEAD\n{oid}\tHEAD\n");
        assert_eq!(
            parse_ls_remote_head(&rel_ls).map(|(b, _)| b).as_deref(),
            Some("release/1.2")
        );
        for bad in [
            format!("{oid}\tHEAD\n"),
            "ref: refs/heads/main\tHEAD\n".into(),
            format!("ref: refs/heads/../../etc/passwd\tHEAD\n{oid}\tHEAD\n"),
        ] {
            assert_eq!(parse_ls_remote_head(&bad), None);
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
        for err in [G::Auth, G::NotFound] {
            let r = required_fetch_error(err.into(), true);
            assert_eq!(r.code, E::FetchRequiredFailed);
            assert!(
                r.to_string()
                    .starts_with("fetch_required_failed: repository_access_unavailable: ")
            );
            let nf = required_fetch_error(err.into(), false).to_string();
            assert!(!nf.contains("repository_access_unavailable"));
        }
        let net = required_fetch_error(G::Network.into(), true).to_string();
        assert!(!net.contains("repository_access_unavailable"));
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn windows_junctions_on_slots_and_pool_root_fail_closed() {
        let (trusted, outside) = (tmp("jn"), tmp("jout"));
        write(&outside.join("secret"), "x");
        let key = repo_key_id(&id("github.com/a/b"));
        fs::create_dir_all(trusted.join(key.as_str())).unwrap();
        let layout = RepoPoolLayout::create(&trusted, key).unwrap();
        let slots = layout.pool_root().join(SLOTS_DIR);
        let _ = fs::remove_dir_all(&slots);
        if !create_junction(&slots, &outside) {
            return;
        }
        let p = slots.join(SlotId::generate().as_str());
        assert!(ensure_path_inside_layout(&layout, &p).is_err());

        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/junc-pool.git");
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
        write(&outside.join("secret"), "x");
        let layout = RepoPoolLayout::create(&trusted, repo_key_id(&id("github.com/a/b"))).unwrap();
        let evil = layout.slot_path(&SlotId::generate()).unwrap();
        std::os::unix::fs::symlink(&outside, &evil).unwrap();
        assert!(ensure_path_inside_layout(&layout, &evil).is_err());

        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/modes.git");
        let l1 = fx.lease("md1").await;
        let mode = |p: &Path| fs::metadata(p).unwrap().permissions().mode() & 0o777;
        for d in [
            fx.layout.trusted_pools_root(),
            fx.layout.pool_root(),
            &fx.layout.slots_root(),
            &l1.worktree_path,
        ] {
            assert_eq!(mode(d), 0o700);
        }
        assert_eq!(mode(&fx.mpath()), 0o600);

        let real_admin = fx.admin(&l1.worktree_path).await;
        let cd_args = ["rev-parse", "--path-format=absolute", "--git-common-dir"];
        let common = PathBuf::from(fx.git_out(&fx.base, &cd_args).await.trim());
        let alias_root = tmp("saa");
        let common_alias = alias_root.join("common-alias");
        std::os::unix::fs::symlink(&common, &common_alias).unwrap();
        let alias_admin = common_alias
            .join("worktrees")
            .join(real_admin.file_name().unwrap());
        write(
            &l1.worktree_path.join(".git"),
            &format!("gitdir: {}\n", alias_admin.display()),
        );
        fx.admin(&l1.worktree_path).await;
        fx.assert_owned_lock(&l1.worktree_path, &l1.slot_id).await;

        let l2 = fx.lease("md2").await;
        let leaf_alias = alias_root.join("admin-leaf-alias");
        std::os::unix::fs::symlink(fx.admin(&l2.worktree_path).await, &leaf_alias).unwrap();
        write(
            &l2.worktree_path.join(".git"),
            &format!("gitdir: {}\n", leaf_alias.display()),
        );
        assert_err(
            resolve_validated_worktree_admin(&fx.base, &l2.worktree_path).await,
            E::PathEscape,
        );

        let victim = outside.join("victim.json");
        write(&victim, "OUTSIDE_JSON_UNTOUCHED");
        let mp = fx.mpath();
        let _ = fs::remove_file(&mp);
        std::os::unix::fs::symlink(&victim, &mp).unwrap();
        assert_err(load_manifest_at(fx.layout.pool_root()), E::PathEscape);
        assert_eq!(read_lf(&victim), "OUTSIDE_JSON_UNTOUCHED");
    }

    #[tokio::test]
    async fn legacy_pool_lease_drain_and_reclaim() {
        require_git!();
        let _floors = no_idle_floors();
        let (fx, key) = PoolFixture::new_legacy("https://github.com/acme/legacy-drain.git");
        let held = fx.lease("held").await;
        let ks = key.as_str();
        let expected = fx
            .pools
            .join(ks)
            .join(SLOTS_DIR)
            .join(held.slot_id.as_str());
        assert_eq!(held.worktree_path, expected);
        assert_eq!(fx.manifest().version, MANIFEST_VERSION);
        let retry = fx.lease("held").await;
        assert_eq!(retry.worktree_path, expected);
        fx.assert_owned(&retry).await;

        let lroot = fx.layout.pool_root();
        let for_s = |ss: &[&str]| RepoPoolLayout::for_session(&fx.pools, key.clone(), ss).unwrap();
        assert_eq!(for_s(&["held"]).pool_root(), lroot);
        assert_eq!(for_s(&["next", "held"]).pool_root(), lroot);
        let by_slot =
            RepoPoolLayout::from_persisted_lease(&fx.pools, ks, None, held.slot_id.as_str());
        assert_eq!(by_slot.unwrap().pool_root(), lroot);

        let fresh = for_s(&["fresh"]);
        assert!(fresh.is_compact());
        assert!(
            RepoPoolLayout::for_new_sessions(&fx.pools, key.clone())
                .unwrap()
                .is_compact()
        );
        let fl = lease_available_or_create_at(&fresh, &fx.base, fx.identity_url, &req("fresh"))
            .await
            .unwrap();
        let exp_c = fx
            .pools
            .join(&ks[..POOL_DIR_KEY_CHARS])
            .join(&fl.slot_id.as_str()[..SLOT_DIR_CHARS]);
        assert_eq!(fl.worktree_path, exp_c);
        let by_f =
            RepoPoolLayout::from_persisted_lease(&fx.pools, ks, Some("fresh"), fl.slot_id.as_str());
        assert_eq!(by_f.unwrap().pool_root(), fresh.pool_root());

        let mut swept: Vec<_> = pool_layouts_at(&fx.pools)
            .iter()
            .map(|l| l.pool_root().to_path_buf())
            .collect();
        swept.sort();
        let mut exp_roots = vec![lroot.to_path_buf(), fresh.pool_root().to_path_buf()];
        exp_roots.sort();
        assert_eq!(swept, exp_roots);

        fx.return_abandoned("held").await;
        let out = fx.reclaim(&claims(&[fl.slot_id.as_str()]), 8).await;
        assert_evicted(&out, held.slot_id.as_str(), &held.worktree_path);
    }

    #[tokio::test]
    async fn pool_coordinator_warming_spare_and_lifecycle_with_warm_reuse() {
        let pools = tmp("lb");
        let l1 = layout_for("https://github.com/acme/coordinated.git", &pools);
        let l2 = layout_for("https://github.com/acme/parallel.git", &pools);
        let holder = acquire_pool_guard(&l1).await.unwrap();
        let g2 = tokio::time::timeout(Duration::from_millis(250), acquire_pool_guard(&l2)).await;
        drop(g2.unwrap().unwrap());
        let l1_c = l1.clone();
        let waiter = tokio::spawn(async move { acquire_pool_guard(&l1_c).await });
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
        assert!(!l1.pool_root().join("pool.lock").exists());
        assert!(!l2.pool_root().join("pool.lock").exists());

        let wr = tmp("wr");
        let sid = SlotId::generate();
        let mut wm = empty_manifest(&id("github.com/acme/warm"), MANIFEST_VERSION);
        wm.slots
            .insert(sid.as_str().into(), SlotRecord::preparing(&sid));
        let warming = WarmingSpare::begin(&wr, &sid);
        assert!(!reconcile_intermediate_states(&wr, &mut wm));
        drop(warming);
        assert!(reconcile_intermediate_states(&wr, &mut wm));
        assert_eq!(
            wm.slots[sid.as_str()].quarantine_code,
            Some(E::IntermediateCrash)
        );

        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/pool-fixture.git");
        let (a, b) = (fx.lease("s1").await, fx.lease("s2").await);
        let gd = ["rev-parse", "--path-format=absolute", "--git-dir"];
        let cd = ["rev-parse", "--path-format=absolute", "--git-common-dir"];
        assert_ne!(
            fx.git_out(&a.worktree_path, &gd).await,
            fx.git_out(&b.worktree_path, &gd).await
        );
        assert_eq!(
            fx.git_out(&a.worktree_path, &cd).await,
            fx.git_out(&b.worktree_path, &cd).await
        );

        fs::create_dir_all(a.worktree_path.join("node_modules")).unwrap();
        write(&a.worktree_path.join("node_modules/x"), "kept\n");
        write(&a.worktree_path.join("WIP.txt"), "dirty\n");
        fx.retain("s1").await;
        let reason = fx.lock_reason(&a.worktree_path).await.unwrap();
        fx.assert_owned_lock(&a.worktree_path, &a.slot_id).await;
        assert!(reason.starts_with(WORKTREE_LOCK_REASON_PREFIX));
        assert!(reason.contains(a.slot_id.as_str()) && !reason.contains("token"));

        let auth = authority_for(&req("s1"), &a.slot_id);
        assert!(
            !completed_return_receipt_matches_at(&fx.layout, &auth)
                .await
                .unwrap()
        );
        fx.return_abandoned("s1").await;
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
        assert!(a.worktree_path.join("node_modules/x").is_file());
        assert!(!a.worktree_path.join("WIP.txt").exists());

        let again = fx.lease("s4").await;
        assert!(again.reused_available);
        return_abandoned_authority_at(&fx.layout, &fx.base, &auth)
            .await
            .unwrap();
        assert!(fx.has_binding("s4"));
        write(&again.worktree_path.join("WIP2.txt"), "d\n");
        fx.return_abandoned("s4").await;
        let pat = format!("refs/xmatrix/snapshot/{}/", again.slot_id.as_str());
        assert!(
            !fx.git_out(&fx.base, &["for-each-ref", "--format=%(refname)", &pat])
                .await
                .is_empty()
        );

        let ro = fx.lease("retained-only").await;
        let ro_auth = authority_for(&req("retained-only"), &ro.slot_id);
        let e = return_retained_authority_without_base_at(&fx.layout, &ro_auth).await;
        assert_err(e, E::InvalidBinding);
        fx.retain("retained-only").await;
        return_retained_authority_without_base_at(&fx.layout, &ro_auth)
            .await
            .unwrap();

        let wfx = PoolFixture::new("https://github.com/acme/warm-spare.git");
        assert!(!wfx.lease("w1").await.reused_available);
        assert!(
            ensure_warm_spare_at(&wfx.layout, &wfx.base, wfx.identity_url)
                .await
                .unwrap()
        );
        assert!(
            !ensure_warm_spare_at(&wfx.layout, &wfx.base, wfx.identity_url)
                .await
                .unwrap()
        );
        let wm = wfx.manifest();
        let spare = wm
            .slots
            .values()
            .find(|s| s.state == S::Available)
            .unwrap()
            .slot_id
            .clone();
        let spare_id = SlotId::parse(&spare).unwrap();
        wfx.assert_owned_lock(&wfx.layout.slot_path(&spare_id).unwrap(), &spare_id)
            .await;
        let w2 = wfx.lease("w2").await;
        assert!(w2.reused_available && w2.slot_id.as_str() == spare);
    }

    #[tokio::test]
    async fn intermediate_reconcile_swapped_manifest_and_snapshot_safety() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/inter.git");
        let l = fx.lease("i1").await;
        fx.update_manifest(|m| {
            let s = m.slots.get_mut(l.slot_id.as_str()).unwrap();
            s.state = S::Returning;
            s.quarantine_code = None;
            s.spawn_claim_token = None;
        });
        assert_err(fx.try_lease(&req("i1")).await, E::InvalidBinding);
        fx.assert_quarantined(&l.slot_id, E::IntermediateCrash);
        assert!(fx.has_binding("i1"));

        let fx_b = PoolFixture::new("https://github.com/acme/layout-b.git");
        let lb = fx_b.lease("swap-b").await;
        fx_b.update_manifest(|m| {
            let s = m.slots.get_mut(lb.slot_id.as_str()).unwrap();
            s.state = S::Returning;
            s.spawn_claim_token = None;
        });
        fs::copy(fx_b.mpath(), fx.mpath()).unwrap();
        let before = fs::read(fx.mpath()).unwrap();
        assert_err(
            mark_retained_at(&fx.layout, &req("swap-b")).await,
            E::ManifestMismatch,
        );
        let auth_b = authority_for(&req("swap-b"), &lb.slot_id);
        assert_err(
            fx.rebind(&auth_b, &req_for("swap-b", "b2")).await,
            E::ManifestMismatch,
        );
        assert_err(fx.try_return("swap-b").await, E::ManifestMismatch);
        assert_eq!(fs::read(fx.mpath()).unwrap(), before);

        let sfx = PoolFixture::new("https://github.com/acme/snap-safety.git");
        run_git(&sfx.base, &["config", "worktree.useRelativePaths", "true"]);
        let l1 = sfx.lease("shu1").await;
        let ptr = read_lf(&l1.worktree_path.join(".git"));
        assert!(Path::new(ptr.trim().strip_prefix("gitdir: ").unwrap()).is_absolute());
        sfx.assert_owned(&l1).await;

        run_git(
            &l1.worktree_path,
            &["config", "status.showUntrackedFiles", "no"],
        );
        let hidden = l1.worktree_path.join("HIDDEN_WIP.txt");
        write(&hidden, "must-be-snapshotted\n");
        sfx.return_abandoned("shu1").await;
        assert!(!hidden.exists());
        let pat = format!("refs/xmatrix/snapshot/{}/", l1.slot_id.as_str());
        let oids = sfx
            .git_out(&sfx.base, &["for-each-ref", "--format=%(objectname)", &pat])
            .await;
        let obj = format!("{}:HIDDEN_WIP.txt", oids.lines().next().unwrap());
        sfx.git_out(&sfx.base, &["cat-file", "-e", &obj]).await;

        let l2 = sfx.lease("sf1").await;
        let wip = l2.worktree_path.join("KEEP_WIP.txt");
        write(&wip, "must-survive\n");
        let gd = ["rev-parse", "--path-format=absolute", "--git-dir"];
        let idx_lock =
            PathBuf::from(sfx.git_out(&l2.worktree_path, &gd).await.trim()).join("index.lock");
        let lock_file = fs::File::create(&idx_lock).unwrap();
        assert_err(sfx.try_return("sf1").await, E::SnapshotCommitFailed);
        assert_eq!(read_lf(&wip), "must-survive\n");
        sfx.assert_quarantined(&l2.slot_id, E::SnapshotCommitFailed);
        assert!(sfx.has_binding("sf1"));
        drop(lock_file);
        let _ = fs::remove_file(&idx_lock);

        let l3 = sfx.lease("nwr1").await;
        let nested = l3.worktree_path.join("vendor-repo");
        fs::create_dir_all(&nested).unwrap();
        xmatrix_test_support::git::init_repo_with_commit(&nested);
        let nwip = nested.join("UNCOMMITTED_SECRET.txt");
        write(&nwip, "must-survive\n");
        assert_err(sfx.try_return("nwr1").await, E::SnapshotCommitFailed);
        assert_eq!(read_lf(&nwip), "must-survive\n");
        sfx.assert_quarantined(&l3.slot_id, E::SnapshotCommitFailed);
        assert!(sfx.has_binding("nwr1"));

        let l4 = sfx.lease("ff1").await;
        let pat_cfg = ["config", "--get-regexp", r"^url\..*\.insteadof$"];
        if let Ok(out) = git_cmd().arg("-C").arg(&sfx.base).args(pat_cfg).output() {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                if let Some(k) = line.split_whitespace().next() {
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
        run_git(&sfx.base, &["config", &cfg, sfx.identity_url]);
        assert_err(sfx.try_return("ff1").await, E::FetchRequiredFailed);
        sfx.assert_quarantined(&l4.slot_id, E::FetchRequiredFailed);
        assert!(sfx.has_binding("ff1"));
        assert_err(sfx.try_return("ff1").await, E::InvalidBinding);
    }

    #[tokio::test]
    async fn binding_spawn_fence_rebind_transfer_and_unissued_reborn() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/bind.git");
        let r = req("sft1");
        let (first, second) = (fx.lease_req(&r).await, fx.lease_req(&r).await);
        assert_eq!(first.slot_id.as_str(), second.slot_id.as_str());
        assert_ne!(first.spawn_claim_token, second.spawn_claim_token);
        let auth = authority_for(&r, &second.slot_id);
        let stale = claim_starting_lease_at(
            &fx.layout,
            &auth,
            &first.spawn_claim_token,
            &second.worktree_path,
        );
        assert_err(stale.await, E::InvalidBinding);
        let wrong_cwd = tmp("sft-wrong");
        fs::create_dir_all(&wrong_cwd).unwrap();
        let bad = claim_starting_lease_at(&fx.layout, &auth, &second.spawn_claim_token, &wrong_cwd);
        assert_err(bad.await, E::PathEscape);
        fx.claim(&r, &second).await;
        assert_eq!(fx.state(second.slot_id.as_str()), S::Leased);
        assert!(
            fx.manifest().slots[second.slot_id.as_str()]
                .spawn_claim_token
                .is_none()
        );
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
        assert_eq!(fx.state(second.slot_id.as_str()), S::Leased);
        assert_eq!(fx.manifest().bindings[0].instance_id, "inst-sft1");
        assert!(retain_exited_at(&fx.layout, &r).await.unwrap());

        let same = req_for("sft1", "reborn");
        let bad_slot = BindingAuthority {
            slot_id: SlotId::generate().as_str().into(),
            ..auth.clone()
        };
        let bad_run = BindingAuthority {
            run_id: "other".into(),
            ..auth.clone()
        };
        for (a, rep) in [
            (&auth, &req_for("other-s", "reborn")),
            (&bad_slot, &same),
            (&bad_run, &same),
        ] {
            assert_err(fx.rebind(a, rep).await, E::InvalidBinding);
        }
        assert_eq!(fx.state(second.slot_id.as_str()), S::Retained);
        let reborn = fx.rebind(&auth, &same).await.unwrap();
        assert_eq!(reborn.slot_id.as_str(), second.slot_id.as_str());
        assert_err(fx.try_return("sft1").await, E::InvalidBinding);
        return_abandoned_slot_at(&fx.layout, &fx.base, &same)
            .await
            .unwrap();

        let ho = fx.lease("ho1").await;
        let ho_auth = authority_for(&req("ho1"), &ho.slot_id);
        fx.claim(&req("ho1"), &ho).await;
        write(&ho.worktree_path.join("DIRTY.txt"), "keep-me");
        fx.retain("ho1").await;
        let succ = req_for("ho-successor", "succ");
        let xfer = fx.xfer(&ho_auth, &succ).await.unwrap();
        assert_eq!(xfer.slot_id.as_str(), ho.slot_id.as_str());
        assert_eq!(xfer.worktree_path, ho.worktree_path);
        assert_eq!(read_lf(&ho.worktree_path.join("DIRTY.txt")), "keep-me");
        let m = fx.manifest();
        assert_eq!(m.slots[ho.slot_id.as_str()].state, S::Starting);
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
        fx.update_manifest(|leg| leg.bindings.retain(|b| b.session_key != "ho1"));
        let sid = ho.slot_id.as_str();
        let bad_res = resume_handoff_lease_at(
            &fx.layout,
            &fx.base,
            "other",
            &succ.instance_id,
            sid,
            &ho_reborn,
        );
        assert_err(bad_res.await, E::InvalidBinding);
        let ok_res = resume_handoff_lease_at(
            &fx.layout,
            &fx.base,
            &succ.session_key,
            &succ.instance_id,
            sid,
            &ho_reborn,
        );
        let resumed = ok_res.await.unwrap();
        assert_eq!(resumed.worktree_path, ho.worktree_path);
        fx.claim(&ho_reborn, &resumed).await;
        fx.retain_req(&succ).await;
        assert_eq!(fx.state(sid), S::Leased);
        return_abandoned_slot_at(&fx.layout, &fx.base, &succ)
            .await
            .unwrap();
        assert_eq!(read_lf(&ho.worktree_path.join("DIRTY.txt")), "keep-me");
        fx.retain_req(&ho_reborn).await;
        assert_eq!(
            fx.retained_binding("ho1").await.unwrap().authority.run_id,
            "run-reborn-orig"
        );

        let id_url = "https://github.com/acme/unissued";
        let ident = id(id_url);
        let key = repo_key_id(&ident);
        let upools = tmp("ur");
        assert!(
            retained_binding_for_unissued_reborn_at(&upools, &key, "ur1")
                .await
                .unwrap()
                .is_none()
        );
        assert!(fs::read_dir(&upools).unwrap().next().is_none());
        let (ubase, uremote) = setup_base_with_local_fetch(id_url);
        let layout = layout_for(id_url, &upools);
        let ufx = PoolFixture {
            identity_url: id_url,
            base: ubase,
            remote: uremote,
            layout,
            pools: upools,
        };
        let ul = ufx.lease("ur1").await;
        ufx.claim(&req("ur1"), &ul).await;
        assert!(ufx.unissued("other").await.unwrap().is_none());
        assert_err(ufx.unissued("ur1").await, E::InvalidBinding);
        ufx.retain("ur1").await;
        let ret = ufx.unissued("ur1").await.unwrap().unwrap();
        assert_eq!(ret.authority.slot_id, ul.slot_id.as_str());
        assert_eq!(ret.authority.instance_id, "inst-ur1");
        assert_eq!(ret.canonical_repo_identity, ident.as_str());
        let ur_rep = req_next(&req("ur1"), "ur1-reborn");
        assert_eq!(
            ufx.rebind(&ret.authority, &ur_rep)
                .await
                .unwrap()
                .worktree_path,
            ul.worktree_path
        );
        ufx.retain_req(&ur_rep).await;
        fs::remove_dir_all(&ul.worktree_path).unwrap();
        assert_eq!(
            ufx.unissued("ur1")
                .await
                .unwrap()
                .unwrap()
                .authority
                .slot_id,
            ul.slot_id.as_str()
        );
        assert!(ufx.record_lost("ur1").await.unwrap());
        let rec = ufx.unissued("ur1").await.unwrap().unwrap();
        assert_eq!(rec.authority.slot_id, ul.slot_id.as_str());
        assert_eq!(rec.authority.instance_id, "inst-ur1");
    }

    #[tokio::test]
    async fn foreign_locks_drift_common_dir_mismatch_and_forged_admin_fail_closed() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/foreign-checks.git");
        let (other_base, _or) =
            setup_base_with_local_fetch("https://github.com/acme/other-base.git");

        let fl = fx.lease("fl1").await;
        let gdir = fx
            .git_out(&fl.worktree_path, &["rev-parse", "--absolute-git-dir"])
            .await;
        let locked = PathBuf::from(gdir.trim()).join("locked");
        write(&locked, "manual-operator-lock\n");
        assert_err(fx.try_return("fl1").await, E::ForeignWorktreeLock);
        fx.assert_quarantined(&fl.slot_id, E::ForeignWorktreeLock);
        assert!(read_lf(&locked).contains("manual-operator-lock"));

        let cm = fx.lease("cm1").await;
        fx.retain("cm1").await;
        replace_with_foreign_worktree(&fx.base, &other_base, &cm.worktree_path).await;
        let cm_auth = authority_for(&req("cm1"), &cm.slot_id);
        let code = fx
            .rebind(&cm_auth, &req_for("cm1", "cm1b"))
            .await
            .unwrap_err()
            .code;
        assert!(matches!(
            code,
            E::VerifyFailed | E::ForeignWorktreeLock | E::PathEscape | E::WorktreeMissing
        ));
        assert_eq!(fx.state(cm.slot_id.as_str()), S::Quarantined);

        let nl = fx.lease("nl1").await;
        fx.retain("nl1").await;
        let nl_auth = authority_for(&req("nl1"), &nl.slot_id);
        replace_with_foreign_worktree(&fx.base, &other_base, &nl.worktree_path).await;
        write(&nl.worktree_path.join("FOREIGN-WIP.txt"), "must survive\n");
        let e = return_retained_authority_without_base_at(&fx.layout, &nl_auth).await;
        assert_err(e, E::RemoteMismatch);
        assert!(nl.worktree_path.join("FOREIGN-WIP.txt").is_file());
        assert_eq!(fx.state(nl.slot_id.as_str()), S::Quarantined);
        assert!(
            fx.manifest()
                .bindings
                .iter()
                .any(|b| b.authority() == nl_auth)
        );
        let nl_s = nl.worktree_path.display().to_string();
        let _ = git(
            &other_base,
            &["worktree", "remove", "--force", &nl_s],
            GIT_MUTATION_TIMEOUT,
        )
        .await;

        let outside = tmp("faout");
        let fa1 = fx.lease("fa1").await;
        let cd_args = ["rev-parse", "--path-format=absolute", "--git-common-dir"];
        let common = fx.git_out(&fx.base, &cd_args).await;
        let fake_admin = outside.join("evil-admin");
        fs::create_dir_all(&fake_admin).unwrap();
        write(
            &fake_admin.join("commondir"),
            &format!("{}\n", common.trim()),
        );
        write(&fake_admin.join("HEAD"), "ref: refs/heads/main\n");
        write(&fake_admin.join("locked"), "xmatrix-repo-pool:forged\n");
        write(
            &fa1.worktree_path.join(".git"),
            &format!("gitdir: {}\n", fake_admin.display()),
        );
        let r1 =
            verify_pool_worktree_ownership(&fx.layout, &fx.base, &fa1.worktree_path, &fa1.slot_id)
                .await;
        assert!(matches!(
            r1.unwrap_err().code,
            E::PathEscape | E::VerifyFailed
        ));

        let fa2 = fx.lease("fa2").await;
        let big = "L".repeat((MAX_LOCK_REASON_BYTES as usize) + 8);
        write(&fx.admin(&fa2.worktree_path).await.join("locked"), &big);
        assert_err(
            read_worktree_lock_reason(&fx.base, &fa2.worktree_path).await,
            E::VerifyFailed,
        );

        let fa3 = fx.lease("fa3").await;
        let l3 = fx.admin(&fa3.worktree_path).await.join("locked");
        let _ = fs::remove_file(&l3);
        fs::create_dir(&l3).unwrap();
        let c3 = read_worktree_lock_reason(&fx.base, &fa3.worktree_path)
            .await
            .unwrap_err()
            .code;
        assert!(matches!(c3, E::VerifyFailed | E::PathEscape | E::Io));

        let fa4 = fx.lease("fa4").await;
        let l4 = fx.admin(&fa4.worktree_path).await.join("locked");
        let out_locked = outside.join("secret-locked");
        write(&out_locked, "SECRET_LOCK_CONTENT\n");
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
            let c4 = read_worktree_lock_reason(&fx.base, &fa4.worktree_path)
                .await
                .unwrap_err()
                .code;
            assert!(matches!(c4, E::PathEscape | E::VerifyFailed));
            assert_eq!(read_lf(&out_locked), "SECRET_LOCK_CONTENT\n");
        }

        let rod = fx.lease("rod1").await;
        fx.retain("rod1").await;
        let diff = "https://github.com/acme/different-origin.git";
        run_git(&fx.base, &["remote", "set-url", "origin", diff]);
        let rod_auth = authority_for(&req("rod1"), &rod.slot_id);
        assert_err(
            fx.rebind(&rod_auth, &req_for("rod1", "rod2")).await,
            E::RemoteMismatch,
        );
        let rod_m = fx.assert_quarantined(&rod.slot_id, E::RemoteMismatch);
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
        let dfx = PoolFixture::new("https://github.com/acme/disk-gate");
        assert_err(dfx.try_lease(&req("dg1")).await, E::DiskExhausted);
        crate::run_worktree::set_test_disk_min_bytes(None);

        let fsfx = PoolFixture::new("https://github.com/acme/final-save.git");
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
        let path = fsfx.layout.slot_path(&sid).unwrap();
        assert!(path.exists());
        fsfx.assert_owned_lock(&path, &sid).await;
        assert!(!fsfx.lease("fs2").await.reused_available);

        let fx = PoolFixture::new("https://github.com/acme/cleanup-fail.git");
        let prep = |sid: &SlotId| {
            fx.update_manifest(|m| {
                let s = m.slots.get_mut(sid.as_str()).unwrap();
                s.state = S::Preparing;
                s.spawn_claim_token = None;
                m.bindings.retain(|b| b.slot_id != sid.as_str());
            })
        };
        let l1 = fx.lease("cf1").await;
        let mut m1 = prep(&l1.slot_id);
        TEST_FAIL_WORKTREE_REMOVE.with(|c| c.set(true));
        let e1 = fx.finalize_fail(&mut m1, &l1, E::WorktreeLockFailed).await;
        TEST_FAIL_WORKTREE_REMOVE.with(|c| c.set(false));
        assert_eq!(e1, E::WorktreeCleanupFailed);
        assert!(l1.worktree_path.join(".git").is_file());
        fx.assert_owned_lock(&l1.worktree_path, &l1.slot_id).await;
        let qm = fx.assert_quarantined(&l1.slot_id, E::WorktreeCleanupFailed);
        assert!(!qm.bindings.iter().any(|b| b.slot_id == l1.slot_id.as_str()));
        let again = fx.lease("cf1b").await;
        assert!(!again.reused_available && again.slot_id.as_str() != l1.slot_id.as_str());

        let l2 = fx.lease("cf2").await;
        let mut m2 = prep(&l2.slot_id);
        let locked = fx.admin(&l2.worktree_path).await.join("locked");
        write(&locked, "foreign-operator\n");
        let e2 = fx
            .finalize_fail(&mut m2, &l2, E::WorktreeCreateFailed)
            .await;
        assert_eq!(e2, E::ForeignWorktreeLock);
        assert!(l2.worktree_path.exists() && read_lf(&locked).contains("foreign-operator"));
        fx.assert_quarantined(&l2.slot_id, E::ForeignWorktreeLock);

        let l3 = fx.lease("cf3").await;
        let mut m3 = prep(&l3.slot_id);
        TEST_FAIL_WORKTREE_UNLOCK.with(|c| c.set(true));
        let e3 = fx
            .finalize_fail(&mut m3, &l3, E::WorktreeCreateFailed)
            .await;
        TEST_FAIL_WORKTREE_UNLOCK.with(|c| c.set(false));
        assert_eq!(e3, E::WorktreeCleanupFailed);
        fx.assert_owned_lock(&l3.worktree_path, &l3.slot_id).await;
        assert_eq!(fx.state(l3.slot_id.as_str()), S::Quarantined);
    }

    #[tokio::test]
    async fn sweep_idle_floors_eviction_demotion_quarantine_and_archival() {
        require_git!();
        {
            let _floors = EnvGuard::new()
                .remove(REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV)
                .remove(REPO_POOL_EVICT_MIN_IDLE_SECS_ENV);
            let fx = PoolFixture::new("https://github.com/acme/young-and-busy");
            let (young, busy) = (fx.lease("yl1").await, fx.lease("bs1").await);
            fx.retain("bs1").await;
            let out = fx.reclaim_idle(0).await;
            assert!(out.demoted.is_empty() && out.evicted.is_empty());
            assert_eq!(fx.state(young.slot_id.as_str()), S::Starting);
            assert!(busy.worktree_path.exists());
        }

        let _floors = no_idle_floors();
        let fx = PoolFixture::new("https://github.com/acme/evict-available");
        let ev = fx.lease("ev1").await;
        let ev_id = ev.slot_id.as_str().to_string();
        fx.retain("ev1").await;
        assert!(fx.reclaim(&claims(&[&ev_id]), 0).await.evicted.is_empty());
        fx.return_abandoned("ev1").await;
        assert!(fx.reclaim_idle(1).await.evicted.is_empty() && ev.worktree_path.exists());
        assert_evicted(&fx.reclaim_idle(0).await, &ev_id, &ev.worktree_path);
        assert!(!fx.has_slot(&ev_id));

        let sl = fx.lease("sl1").await;
        let sl_id = sl.slot_id.as_str().to_string();
        let before_ts = fx.manifest().slots[&sl_id].updated_at.clone();
        assert!(fx.reclaim(&claims(&[&sl_id]), 8).await.demoted.is_empty());
        assert_eq!(fx.reclaim_idle(8).await.demoted, [sl_id.as_str()]);
        assert_eq!(fx.state(&sl_id), S::Retained);
        assert!(fx.manifest().slots[&sl_id].spawn_claim_token.is_none());
        assert_eq!(fx.manifest().slots[&sl_id].updated_at, before_ts);
        assert!(sl.worktree_path.exists());
        let sl2 = fx.lease("sl2").await;
        assert_ne!(sl2.slot_id.as_str(), sl_id);
        let ev_sl = fx.reclaim(&claims(&[sl2.slot_id.as_str()]), 8).await;
        assert_eq!(ev_sl.evicted, [sl_id.as_str()]);
        assert!(fx.rehydrate_rec("sl1").await.is_some());
        fx.return_abandoned("sl2").await;
        fx.reclaim_idle(0).await;

        let qe = fx.lease("qe1").await;
        fx.retain("qe1").await;
        fx.quarantine(qe.slot_id.as_str(), E::FetchRequiredFailed);
        assert_evicted(
            &fx.reclaim_idle(8).await,
            qe.slot_id.as_str(),
            &qe.worktree_path,
        );

        let ed = fx.lease("ed1").await;
        fx.retain("ed1").await;
        write(&ed.worktree_path.join("unlanded.txt"), "keep me");
        assert_evicted(
            &fx.reclaim_idle(0).await,
            ed.slot_id.as_str(),
            &ed.worktree_path,
        );
        let pat = format!("refs/xmatrix/snapshot/{}/*", ed.slot_id.as_str());
        let snap = fx
            .git_out(&fx.base, &["for-each-ref", "--format=%(refname)", &pat])
            .await;
        assert!(!snap.is_empty());
        assert_eq!(
            fx.git_out(&fx.base, &["show", &format!("{snap}:unlanded.txt")])
                .await,
            "keep me"
        );

        let eo = fx.lease("eo1").await;
        fx.retain("eo1").await;
        write(&eo.worktree_path.join("unlanded.txt"), "keep me");
        write(
            &eo.worktree_path.join(".git"),
            "gitdir: /nonexistent/clone/.git/worktrees/gone\n",
        );
        let eo_s = eo.slot_id.as_str();
        assert!(fx.reclaim_idle(0).await.evicted.iter().any(|s| s == eo_s));
        assert!(!fx.has_slot(eo_s) && !eo.worktree_path.exists());
        let arch = fx.layout.pool_root().join("orphaned").join(eo_s);
        assert_eq!(read_lf(&arch.join("unlanded.txt")), "keep me");

        let vs = fx.lease("vs1").await;
        fx.retain("vs1").await;
        fs::remove_dir_all(&vs.worktree_path).unwrap();
        assert_eq!(fx.reclaim_idle(8).await.pruned, [vs.slot_id.as_str()]);
        assert!(!fx.has_slot(vs.slot_id.as_str()) && !fx.has_binding("vs1"));

        let (ef1, ef2) = (fx.lease("ef1").await, fx.lease("ef2").await);
        fx.retain("ef1").await;
        fx.retain("ef2").await;
        let stuck_arg = ef1.worktree_path.display().to_string();
        run_git(&fx.base, &["worktree", "unlock", &stuck_arg]);
        run_git(
            &fx.base,
            &["worktree", "lock", "--reason", "someone else", &stuck_arg],
        );
        assert_evicted(
            &fx.reclaim_idle(8).await,
            ef2.slot_id.as_str(),
            &ef2.worktree_path,
        );
        assert!(ef1.worktree_path.join(".git").is_file() && fx.has_binding("ef1"));
        assert!(!fx.has_slot(ef2.slot_id.as_str()));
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
            let fx = PoolFixture::new("https://github.com/acme/held-retained");
            let first = fx.lease("hr1").await;
            write(&first.worktree_path.join("WIP.txt"), "dirty\n");
            fx.retain("hr1").await;
            let second = fx.lease("hr2").await;
            assert!(!second.reused_available && first.slot_id.as_str() != second.slot_id.as_str());
            assert!(first.worktree_path.join("WIP.txt").is_file() && fx.has_binding("hr1"));
            assert!(fx.unissued("hr1").await.unwrap().is_some());
        }

        let _floors = no_idle_floors();
        let fx = PoolFixture::new("https://github.com/acme/rehydrate");
        let rh = fx.lease("rh1").await;
        let (tree, slot) = (rh.worktree_path.clone(), rh.slot_id.as_str().to_string());
        commit_unpushed_work(&tree, "feat/rest");
        write(&tree.join("draft.txt"), "uncommitted\n");
        fx.retain("rh1").await;
        let peer = req("rh-peer");
        fx.xfer(&authority_for(&req("rh1"), &rh.slot_id), &peer)
            .await
            .unwrap();
        fx.retain_req(&peer).await;

        assert_evicted(&fx.reclaim_idle(8).await, &slot, &tree);
        let rec = fx.rehydrate_rec("rh1").await.unwrap();
        assert_eq!(rec.slot_id, slot);
        assert_eq!(rec.instance_id, "inst-rh1");
        assert_eq!(rec.branch.as_deref(), Some("feat/rest"));
        assert!(rec.dirty_snapshot);
        let slot_id = SlotId::parse(&slot).unwrap();
        let mut offered = vec![slot_id.clone()].into_iter();
        let pick = || offered.next().unwrap_or_else(SlotId::generate);
        let fresh = allocate_slot_id(&fx.layout, &fx.manifest(), pick).unwrap();
        assert_ne!(
            fx.layout.slot_component(&fresh),
            fx.layout.slot_component(&slot_id)
        );
        let stranger = LeaseRequest {
            instance_id: "inst-other".into(),
            ..req("rh1")
        };
        assert_err(fx.rehydrate(&rec, &stranger).await, E::InvalidBinding);

        let succ = req_next(&req("rh1"), "rh1b");
        let woken = fx.rehydrate(&rec, &succ).await.unwrap();
        assert_eq!(woken.worktree_path, tree);
        assert_eq!(fx.state(&slot), S::Starting);
        fx.claim(&succ, &woken).await;
        let pb = fx.retained_binding("rh-peer").await.unwrap();
        let pr = req_next(&peer, "peer-reborn");
        let pl = fx.rebind(&pb.authority, &pr).await.unwrap();
        fx.claim(&pr, &pl).await;
        assert_eq!(pl.worktree_path, tree);
        assert_eq!(current_branch(&tree), "feat/rest");
        assert_eq!(read_lf(&tree.join("landed.txt")), "committed\n");
        assert_eq!(read_lf(&tree.join("draft.txt")), "uncommitted\n");
        assert!(
            fx.git_out(&tree, &["status", "--porcelain"])
                .await
                .contains("?? draft.txt")
        );
        assert!(fx.rehydrate_rec("rh1").await.is_none());

        for residue in [false, true] {
            let lfx = PoolFixture::new("https://github.com/acme/lost-recover");
            let (l, head) = lfx.resting_with_commit("ld1").await;
            if residue {
                fs::remove_file(l.worktree_path.join(".git")).unwrap();
                write(&l.worktree_path.join("stray.txt"), "residue\n");
            } else {
                fs::remove_dir_all(&l.worktree_path).unwrap();
            }
            assert!(lfx.record_lost("ld1").await.unwrap() && !l.worktree_path.exists());
            let r = lfx.rehydrate_rec("ld1").await.unwrap();
            assert_eq!(r.slot_id, l.slot_id.as_str());
            assert_eq!(r.head_oid, head);
            assert_eq!(r.branch.as_deref(), Some("feat/lost"));
            assert!(!r.dirty_snapshot);
            rehydrate_at_original_path(&lfx, &r, &l.worktree_path).await;
            assert_eq!(read_lf(&l.worktree_path.join("landed.txt")), "committed\n");
            lfx.assert_owned(&l).await;
            assert!(!lfx.record_lost("ld1").await.unwrap());
        }

        let swfx = PoolFixture::new("https://github.com/acme/lost-sweep");
        let (swl, sw_head) = swfx.resting_with_commit("ls1").await;
        fs::remove_dir_all(&swl.worktree_path).unwrap();
        assert_eq!(swfx.reclaim_idle(8).await.pruned, [swl.slot_id.as_str()]);
        let swr = swfx.rehydrate_rec("ls1").await.unwrap();
        assert_eq!(swr.slot_id, swl.slot_id.as_str());
        assert_eq!(swr.head_oid, sw_head);

        let ehfx = PoolFixture::new("https://github.com/acme/evict-half-removed");
        let (ehl, eh_head) = ehfx.resting_with_commit("eh1").await;
        let admin = read_linked_worktree_admin_pointer(&ehl.worktree_path).unwrap();
        TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE.with(|c| c.set(true));
        let eh_out = ehfx.reclaim_idle(8).await;
        TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE.with(|c| c.set(false));
        assert!(!admin.exists());
        assert_evicted(&eh_out, ehl.slot_id.as_str(), &ehl.worktree_path);
        assert!(!ehfx.record_lost("eh1").await.unwrap());
        assert!(ehfx.retained_binding("eh1").await.is_err());
        let ehr = ehfx.rehydrate_rec("eh1").await.unwrap();
        assert_eq!(ehr.head_oid, eh_head);
        rehydrate_at_original_path(&ehfx, &ehr, &ehl.worktree_path).await;

        let hwfx = PoolFixture::new("https://github.com/acme/half-removed-wake");
        let (hwl, hw_head) = hwfx.resting_with_commit("hw1").await;
        let hwm = hwfx.manifest();
        let hwb = hwm
            .bindings
            .iter()
            .find(|b| b.session_key == "hw1")
            .cloned()
            .unwrap();
        let hws = &hwm.slots[hwl.slot_id.as_str()];
        let hw_cap =
            capture_rehydrate_record(&hwl.worktree_path, &hwb, hws, SnapshotOutcome::default())
                .await
                .unwrap();
        let hw_adm = read_linked_worktree_admin_pointer(&hwl.worktree_path).unwrap();
        fs::remove_dir_all(hw_adm).unwrap();
        write(&hwl.worktree_path.join("stray.txt"), "residue\n");
        assert_err(hwfx.record_lost("hw1").await, E::WorktreeCleanupFailed);
        assert!(hwl.worktree_path.join("stray.txt").is_file());
        save_rehydrate_records(&hwfx.layout, &[hw_cap]).unwrap();
        assert!(hwfx.record_lost("hw1").await.unwrap() && !hwl.worktree_path.exists());
        let hwr = hwfx.rehydrate_rec("hw1").await.unwrap();
        assert_eq!(hwr.head_oid, hw_head);
        rehydrate_at_original_path(&hwfx, &hwr, &hwl.worktree_path).await;

        let bfx = PoolFixture::new("https://github.com/acme/broken-slots");
        let mg1 = bfx.lease("mg1").await;
        bfx.return_abandoned("mg1").await;
        fs::remove_file(mg1.worktree_path.join(".git")).unwrap();
        let mg2 = bfx.lease("mg2").await;
        assert_ne!(mg1.slot_id.as_str(), mg2.slot_id.as_str());
        assert!(mg2.worktree_path.join(".git").is_file() && !mg1.worktree_path.exists());
        assert!(!bfx.has_slot(mg1.slot_id.as_str()));

        bfx.retain("mg2").await;
        fs::remove_file(mg2.worktree_path.join(".git")).unwrap();
        let mg2_auth = authority_for(&req("mg2"), &mg2.slot_id);
        assert_err(
            bfx.rebind(&mg2_auth, &req_for("mg2", "mg2b")).await,
            E::WorktreeMissing,
        );
        assert_eq!(bfx.state(mg2.slot_id.as_str()), S::Retained);
        let mg3 = bfx.lease("mg3").await;
        assert_ne!(mg3.slot_id.as_str(), mg2.slot_id.as_str());
        assert!(!mg2.worktree_path.exists() && !bfx.has_slot(mg2.slot_id.as_str()));
        let mr = bfx.rehydrate_rec("mg2").await.unwrap();
        let mr_w = bfx.rehydrate(&mr, &replacement_for(&mr)).await.unwrap();
        assert_eq!(mr_w.worktree_path, mg2.worktree_path);

        let (other_base, _or) = setup_base_with_local_fetch(bfx.identity_url);
        bfx.return_abandoned("mg3").await;
        replace_with_foreign_worktree(&bfx.base, &other_base, &mg3.worktree_path).await;
        let fp2 = bfx.lease("fp2").await;
        assert_ne!(fp2.slot_id.as_str(), mg3.slot_id.as_str());
        assert!(!bfx.has_slot(mg3.slot_id.as_str()));
        bfx.assert_owned(&fp2).await;

        bfx.return_abandoned("fp2").await;
        bfx.quarantine(fp2.slot_id.as_str(), E::VerifyFailed);
        let ra2 = bfx.lease("ra2").await;
        assert_eq!(ra2.slot_id.as_str(), fp2.slot_id.as_str());
        assert_eq!(bfx.state(fp2.slot_id.as_str()), S::Starting);
        assert_eq!(
            bfx.manifest().slots[fp2.slot_id.as_str()].quarantine_code,
            None
        );
    }

    #[tokio::test]
    async fn origin_fetch_confirm_branch_switch_rewrites_single_flight_and_base_pinning() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/fetch-confirm.git");
        let _ = take_required_fetch_perform_count(&fx.base);
        let first = fx.lease("fs1").await;
        let merged = commit_on_remote(&fx.remote, "main", "merged");
        run_git(&fx.remote, &["update-ref", "refs/heads/main", &merged]);
        let second = fx.lease("fs2").await;
        assert_eq!(take_required_fetch_perform_count(&fx.base), 2);
        assert_eq!(rev(&second.worktree_path, "HEAD"), merged);
        assert_ne!(rev(&first.worktree_path, "HEAD"), merged);

        let (a, b) = tokio::join!(
            required_fetch_and_resolve(&fx.base),
            required_fetch_and_resolve(&fx.base)
        );
        let (a, b) = (a.unwrap(), b.unwrap());
        assert_eq!(a.oid, b.oid);
        assert_eq!(a.base_ref, b.base_ref);
        assert_eq!(take_required_fetch_perform_count(&fx.base), 1);

        let (ws, _ws_r) = setup_base_with_local_fetch(fx.identity_url);
        write(&ws.join("README.md"), "workspace-distinct\n");
        run_git(&ws, &["add", "README.md"]);
        run_git(&ws, &["commit", "--quiet", "-m", "workspace diverge"]);
        fx.return_abandoned("fs1").await;
        let pl = lease_available_or_create_at(&fx.layout, &ws, fx.identity_url, &req("pin2"))
            .await
            .unwrap();
        assert_eq!(pl.slot_id.as_str(), first.slot_id.as_str());
        fx.assert_owned(&pl).await;
        let p_base =
            canonicalize_pool_base_path(&PathBuf::from(fx.manifest().base_repo_path.unwrap()));
        let f_base = canonicalize_pool_base_path(&fx.base);
        assert!(paths_equal_platform(&p_base.unwrap(), &f_base.unwrap()));

        run_git(&fx.remote, &["symbolic-ref", "HEAD", "refs/heads/gone"]);
        assert_err(fx.try_lease(&req("nd1")).await, E::BaseRefUnresolved);

        for (delete_old, stale_new) in [(false, false), (true, false), (false, true)] {
            let sfx = PoolFixture::new("https://github.com/acme/default-switch.git");
            let init = rev(&sfx.remote, "main");
            if stale_new {
                run_git(&sfx.remote, &["update-ref", "refs/heads/trunk", &init]);
                let fspec = "+refs/heads/trunk:refs/remotes/origin/trunk";
                run_git(&sfx.base, &["fetch", "-q", "origin", fspec]);
            }
            let trunk = commit_on_remote(&sfx.remote, &init, "trunk tip");
            run_git(&sfx.remote, &["update-ref", "refs/heads/trunk", &trunk]);
            let main_tip = commit_on_remote(&sfx.remote, &init, "main moved");
            run_git(&sfx.remote, &["update-ref", "refs/heads/main", &main_tip]);
            run_git(&sfx.remote, &["symbolic-ref", "HEAD", "refs/heads/trunk"]);
            if delete_old {
                run_git(&sfx.remote, &["update-ref", "-d", "refs/heads/main"]);
            }
            assert_eq!(rev(&sfx.base, "origin/HEAD"), init);
            let l = sfx.lease("ds1").await;
            assert_eq!(l.base_ref, "origin/trunk");
            assert_eq!(rev(&l.worktree_path, "HEAD"), trunk);
            assert_eq!(rev(&sfx.base, "origin/HEAD"), trunk);
        }

        for unrelated in [false, true] {
            let rfx = PoolFixture::new("https://github.com/acme/rewritten-origin");
            let orig = rev(&rfx.base, "HEAD");
            let active = rfx.lease("active").await;
            let orig_readme = read_lf(&active.worktree_path.join("README.md"));
            write(&active.worktree_path.join("README.md"), "active work\n");
            run_git(&rfx.base, &["commit", "--allow-empty", "-qm", "local-only"]);
            let local = rev(&rfx.base, "HEAD");
            run_git(
                &rfx.base,
                &["update-ref", "refs/remotes/origin/main", &local],
            );
            write(&rfx.base.join("README.md"), "local work\n");
            let target = if unrelated {
                let args = [
                    "-c",
                    "user.name=T",
                    "-c",
                    "user.email=t@t",
                    "commit-tree",
                    "main^{tree}",
                    "-m",
                    "root",
                ];
                rfx.git_out(&rfx.remote, &args).await
            } else {
                orig.clone()
            };
            run_git(&rfx.remote, &["update-ref", "refs/heads/main", &target]);
            let fresh = rfx.lease("fresh").await;
            assert_eq!(rev(&rfx.base, "origin/main"), target);
            assert_eq!(rev(&rfx.base, "HEAD"), local);
            assert_eq!(rev(&active.worktree_path, "HEAD"), orig);
            assert_eq!(rev(&fresh.worktree_path, "HEAD"), target);
            assert_eq!(read_lf(&rfx.base.join("README.md")), "local work\n");
            assert_eq!(
                read_lf(&active.worktree_path.join("README.md")),
                "active work\n"
            );
            assert_eq!(read_lf(&fresh.worktree_path.join("README.md")), orig_readme);
        }

        let (rbase, _rrem) = setup_base_with_local_fetch("https://github.com/acme/rejected-fetch");
        git_commit(&rbase, &["--allow-empty"], "local-only");
        run_git(&rbase, &["update-ref", "refs/remotes/origin/main", "HEAD"]);
        let fargs = [
            "fetch",
            "--no-tags",
            "origin",
            "refs/heads/main:refs/remotes/origin/main",
        ];
        let fail = git(&rbase, &fargs, GIT_FETCH_TIMEOUT).await.unwrap_err();
        let ferr = required_fetch_error(fail, false);
        assert_eq!(ferr.code, E::FetchRequiredFailed);
        assert!(ferr.message.contains("[rejected]") && ferr.message.contains("non-fast-forward"));
        assert!(!ferr.message.contains("git command failed"));

        let occ_base = tmp("wt-add-classified");
        fs::create_dir_all(&occ_base).unwrap();
        xmatrix_test_support::git::init_repo_with_commit(&occ_base);
        let fetched = ResolvedBase {
            base_ref: "main".into(),
            oid: rev(&occ_base, "HEAD"),
            confirmed_at: now_rfc3339(),
            history_rewritten: None,
        };
        let occupied = occ_base.join("occupied");
        fs::create_dir_all(occupied.join("something")).unwrap();
        let werr = create_linked_slot_required_fetch(&occ_base, &occupied, &fetched)
            .await
            .unwrap_err();
        assert_eq!(werr.code, E::WorktreeCreateFailed);
        assert!(werr.message.contains("already exists") && werr.message.contains("fatal:"));
    }

    include!("repo_pool_handoff_tests.rs");
    include!("repo_pool_checkout_tests.rs");
}
