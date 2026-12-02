// --- tests ---

#[cfg(test)]
#[expect(
    clippy::await_holding_lock,
    reason = "each #[tokio::test] runs on its own thread; the guard only serializes process-global env across test threads"
)]
mod tests {
    use super::*;
    use xmatrix_test_support::{
        EnvGuard, TempDir,
        git::{available as git_available, command as git_cmd, run as run_git},
        process_env_lock,
    };
    include!("repo_pool_baseline_tests.rs");
    include!("repo_pool_fetch_tests.rs");

    #[test]
    fn default_pool_root_tracks_the_local_config_root() {
        let config_root = unique_temp("cfg");
        let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", config_root.path());
        let pool_root = default_repo_pools_root().expect("pool root");
        assert_eq!(pool_root, config_root.join("repo-pools"));
    }

    fn unique_temp(label: &str) -> TempDir {
        TempDir::short(label)
    }

    fn setup_base_with_local_fetch(identity_url: &str) -> (TempDir, TempDir) {
        let remote = unique_temp("br");
        let seed = unique_temp("sd");
        let base = unique_temp("bs");
        run_git(&seed, &["init", "--quiet", "--initial-branch=main"]);
        std::fs::write(seed.join("README.md"), "v1\n").unwrap();
        std::fs::write(seed.join(".gitignore"), "node_modules/\n.env\n").unwrap();
        run_git(&seed, &["add", "."]);
        run_git(
            &seed,
            &[
                "-c",
                "user.email=test@example.com",
                "-c",
                "user.name=Test",
                "commit",
                "--quiet",
                "-m",
                "init",
            ],
        );
        let remote_url = remote.display().to_string();
        let file_url = format!("file://{}", remote_url.replace('\\', "/"));
        // Seed a real bare remote directly from the real commit; a separate
        // empty remote, origin configuration, and push produce the same history.
        run_git(&seed, &["clone", "--bare", "--quiet", ".", &remote_url]);
        let status = git_cmd()
            .args([
                "clone",
                "--quiet",
                "-c",
                "user.email=test@example.com",
                "-c",
                "user.name=Test",
                &remote_url,
                &base.display().to_string(),
            ])
            .status()
            .unwrap();
        assert!(status.success());
        run_git(&base, &["remote", "set-url", "origin", identity_url]);
        run_git(
            &base,
            &["config", &format!("url.{file_url}.insteadOf"), identity_url],
        );
        // Clone already created origin/main at the seeded HEAD.
        (base, remote)
    }

    fn layout_for(identity_url: &str, pools: &Path) -> RepoPoolLayout {
        let identity = canonical_repo_identity(identity_url).unwrap();
        // Ensure pool root exists before first lease (trusted absolute).
        std::fs::create_dir_all(pools).unwrap();
        let pools = if pools.is_absolute() {
            pools.to_path_buf()
        } else {
            std::env::current_dir().unwrap().join(pools)
        };
        RepoPoolLayout::create(&pools, repo_key_id(&identity)).unwrap()
    }


    macro_rules! require_git {
        () => {
            if !git_available() {
                return;
            }
        };
    }

    struct PoolFixture {
        identity_url: &'static str,
        base: TempDir,
        _remote: TempDir,
        pools: TempDir,
        layout: RepoPoolLayout,
    }

    impl PoolFixture {
        fn new(identity_url: &'static str) -> Self {
            let (base, _remote) = setup_base_with_local_fetch(identity_url);
            let pools = unique_temp("pl");
            let layout = layout_for(identity_url, &pools);
            Self { identity_url, base, _remote, pools, layout }
        }

        fn new_legacy(identity_url: &'static str) -> (Self, RepoKeyId) {
            let (base, _remote) = setup_base_with_local_fetch(identity_url);
            let pools = unique_temp("lcy");
            let key = repo_key_id(&canonical_repo_identity(identity_url).unwrap());
            std::fs::create_dir_all(pools.join(key.as_str())).unwrap();
            let layout = RepoPoolLayout::create(&pools, key.clone()).unwrap();
            (Self { identity_url, base, _remote, pools, layout }, key)
        }

        fn remote(&self) -> &Path {
            &self._remote
        }

        async fn try_lease(&self, request: &LeaseRequest) -> Result<LeaseResult, PoolError> {
            lease_available_or_create_at(&self.layout, &self.base, self.identity_url, request).await
        }

        async fn lease(&self, session: &str) -> LeaseResult {
            self.try_lease(&req(session)).await.unwrap()
        }

        async fn lease_req(&self, request: &LeaseRequest) -> LeaseResult {
            self.try_lease(request).await.unwrap()
        }

        async fn lease_err(&self, request: &LeaseRequest) -> PoolError {
            self.try_lease(request).await.unwrap_err()
        }

        async fn retain(&self, session: &str) {
            mark_retained_at(&self.layout, &req(session)).await.unwrap();
        }

        async fn retain_req(&self, request: &LeaseRequest) {
            mark_retained_at(&self.layout, request).await.unwrap();
        }

        async fn return_abandoned(&self, session: &str) {
            return_abandoned_slot_at(&self.layout, &self.base, &req(session)).await.unwrap();
        }

        async fn return_abandoned_err(&self, session: &str) -> PoolError {
            return_abandoned_slot_at(&self.layout, &self.base, &req(session)).await.unwrap_err()
        }

        async fn rebind(&self, expected: &BindingAuthority, replacement: &LeaseRequest) -> Result<LeaseResult, PoolError> {
            rebind_retained_lease_at(&self.layout, &self.base, expected, replacement).await
        }

        async fn claim(&self, request: &LeaseRequest, lease: &LeaseResult) {
            let auth = authority_for(request, &lease.slot_id);
            claim_starting_lease_at(&self.layout, &auth, &lease.spawn_claim_token, &lease.worktree_path)
                .await
                .unwrap();
        }

        async fn reclaim(&self, liveness: &PoolLiveness, keep_idle: usize) -> PoolReclaimOutcome {
            reclaim_pool_slots_at(&self.pools, liveness, keep_idle).await
        }

        fn manifest(&self) -> RepoPoolManifest {
            load_manifest_at(self.layout.pool_root()).unwrap().unwrap()
        }

        fn save_manifest(&self, manifest: &RepoPoolManifest) {
            save_manifest_at(self.layout.pool_root(), manifest).unwrap();
        }

        fn update_manifest(&self, mutate: impl FnOnce(&mut RepoPoolManifest)) -> RepoPoolManifest {
            let mut manifest = self.manifest();
            mutate(&mut manifest);
            self.save_manifest(&manifest);
            manifest
        }

        fn slot_state(&self, slot_id: &str) -> SlotState {
            self.manifest().slots.get(slot_id).expect("slot record").state
        }

        async fn resting_with_commit(&self, session: &str) -> (LeaseResult, String) {
            resting_session_with_commit(&self.layout, &self.base, self.identity_url, session).await
        }
    }

    fn req(session: &str) -> LeaseRequest {
        req_for(session, session)
    }

    fn req_for(session: &str, suffix: &str) -> LeaseRequest {
        LeaseRequest {
            session_key: session.to_string(),
            instance_id: format!("inst-{suffix}"),
            run_id: format!("run-{suffix}"),
            execution_key: format!("exec-{suffix}"),
        }
    }

    async fn replace_with_foreign_worktree(base: &Path, foreign_base: &Path, path: &Path) {
        let path_arg = path.display().to_string();
        let _ = git(base, &["worktree", "unlock", &path_arg], GIT_LOCAL_TIMEOUT).await;
        let _ = git(
            base,
            &["worktree", "remove", "--force", &path_arg],
            GIT_MUTATION_TIMEOUT,
        )
        .await;
        let foreign_oid = git(foreign_base, &["rev-parse", "HEAD"], GIT_LOCAL_TIMEOUT)
            .await
            .unwrap();
        git(
            foreign_base,
            &["worktree", "add", "--detach", &path_arg, &foreign_oid],
            GIT_WORKTREE_ADD_TIMEOUT,
        )
        .await
        .unwrap();
    }

    #[cfg(windows)]
    fn create_junction(link: &Path, target: &Path) -> bool {
        std::process::Command::new("cmd")
            .args([
                "/C",
                "mklink",
                "/J",
                &link.display().to_string(),
                &target.display().to_string(),
            ])
            .status()
            .unwrap()
            .success()
    }

    fn quarantined_manifest(
        layout: &RepoPoolLayout,
        slot_id: &SlotId,
        expected_code: PoolErrorCode,
    ) -> RepoPoolManifest {
        let manifest = load_manifest_at(layout.pool_root()).unwrap().unwrap();
        let slot = manifest.slots.get(slot_id.as_str()).unwrap();
        assert_eq!(slot.state, SlotState::Quarantined);
        assert_eq!(slot.quarantine_code, Some(expected_code));
        manifest
    }

    fn commit_unpushed_work(tree: &Path, branch: &str) {
        run_git(tree, &["checkout", "--quiet", "-b", branch]);
        run_git(tree, &["config", "user.email", "test@example.com"]);
        run_git(tree, &["config", "user.name", "Test"]);
        std::fs::write(tree.join("landed.txt"), "committed\n").unwrap();
        run_git(tree, &["add", "landed.txt"]);
        run_git(tree, &["commit", "--quiet", "-m", "unpushed work"]);
    }

    async fn assert_pool_tree_owned(layout: &RepoPoolLayout, base: &Path, lease: &LeaseResult) {
        verify_pool_worktree_ownership(layout, base, &lease.worktree_path, &lease.slot_id)
            .await
            .unwrap();
    }

    fn assert_evicted_tree(outcome: &PoolReclaimOutcome, slot: &str, tree: &Path) {
        assert_eq!(outcome.evicted, vec![slot.to_string()]);
        assert!(!tree.exists());
    }

    async fn rehydrate_at_original_path(
        layout: &RepoPoolLayout,
        base: &Path,
        record: &RehydrateRecord,
        tree: &Path,
    ) {
        let woken = rehydrate_retained_lease_at(layout, base, record, &replacement_for(record))
            .await
            .unwrap();
        assert_eq!(woken.worktree_path, tree);
        assert_eq!(current_branch(tree), "feat/lost");
    }

    fn authority_for(request: &LeaseRequest, slot_id: &SlotId) -> BindingAuthority {
        BindingRecord::for_lease(slot_id, request).authority()
    }

    fn empty_manifest(identity: &CanonicalRepoIdentity, version: u8) -> RepoPoolManifest {
        RepoPoolManifest {
            version,
            canonical_repo_identity: identity.as_str().into(),
            repo_key_id: repo_key_id(identity).as_str().into(),
            base_repo_path: None,
            slots: BTreeMap::new(),
            bindings: Vec::new(),
        }
    }

    #[test]
    fn compact_pool_paths_preserve_full_authority_and_resume() {
        let pools = unique_temp("cmp");
        let layout = layout_for("acme/widget", &pools);
        assert_eq!(layout.pool_root().file_name().unwrap().len(), 8);
        let slot = SlotId::generate();
        let legacy_path = pools
            .join(layout.repo_key().as_str())
            .join(SLOTS_DIR)
            .join(slot.as_str());
        assert_eq!(
            legacy_path.as_os_str().len() - layout.slot_path(&slot).unwrap().as_os_str().len(),
            88
        );
        assert_eq!(
            layout.slot_path(&slot).unwrap().file_name().unwrap().len(),
            6
        );
        assert!(!layout.pool_root().join(SLOTS_DIR).exists());
        let resumed = RepoPoolLayout::from_persisted(&pools, layout.repo_key().as_str()).unwrap();
        assert_eq!(
            resumed.slot_path(&slot).unwrap(),
            layout.slot_path(&slot).unwrap()
        );
        resumed.revalidate_on_disk().unwrap();
    }

    #[test]
    fn legacy_pool_paths_are_reused_without_moving_slots() {
        let pools = unique_temp("leg");
        let key = repo_key_id(&canonical_repo_identity("acme/widget").unwrap());
        let legacy = pools.join(key.as_str());
        std::fs::create_dir_all(legacy.join(SLOTS_DIR)).unwrap();
        let layout = RepoPoolLayout::from_persisted(&pools, key.as_str()).unwrap();
        assert_eq!(layout.pool_root(), legacy);
        layout.revalidate_on_disk().unwrap();
        assert!(!pools.join(&key.as_str()[..POOL_DIR_KEY_CHARS]).exists());
    }

    #[test]
    fn compact_pool_collision_fails_before_manifest_exists() {
        let pools = unique_temp("col");
        let first = format!("{}{}", "a".repeat(8), "b".repeat(56));
        let second = format!("{}{}", "a".repeat(8), "c".repeat(56));
        let layout = RepoPoolLayout::from_persisted(&pools, &first).unwrap();
        let error = RepoPoolLayout::from_persisted(&pools, &second).unwrap_err();
        assert_eq!(error.code, PoolErrorCode::ManifestMismatch);
        assert!(!layout.pool_root().join(MANIFEST_FILE).exists());
        layout.revalidate_on_disk().unwrap();
    }

    #[test]
    fn compact_pool_partial_or_replaced_claim_fails_closed() {
        let pools = unique_temp("clm");
        let layout = layout_for("acme/widget", &pools);
        for value in ["", &"f".repeat(64)] {
            std::fs::write(layout.pool_root().join(POOL_KEY_FILE), value).unwrap();
            assert_eq!(
                layout.revalidate_on_disk().unwrap_err().code,
                PoolErrorCode::ManifestMismatch
            );
            assert_eq!(
                RepoPoolLayout::from_persisted(&pools, layout.repo_key().as_str())
                    .unwrap_err()
                    .code,
                PoolErrorCode::ManifestMismatch
            );
        }
    }

    #[test]
    fn compact_pool_concurrent_claims_agree_on_full_key() {
        let pools = unique_temp("ccm");
        let key = repo_key_id(&canonical_repo_identity("acme/widget").unwrap());
        let barrier = std::sync::Barrier::new(8);
        std::thread::scope(|scope| {
            for _ in 0..8 {
                scope.spawn(|| {
                    barrier.wait();
                    claim_compact_pool(&pools, &key).unwrap();
                });
            }
        });
        validate_compact_pool_key(&pools, &key).unwrap();
    }

    #[test]
    fn compact_slot_collisions_are_retried_and_corrupt_aliases_rejected() {
        let pools = unique_temp("alc");
        let identity = canonical_repo_identity("acme/widget").unwrap();
        let layout = layout_for(identity.as_str(), &pools);
        let mut manifest = empty_manifest(&identity, COMPACT_MANIFEST_VERSION);
        let first = SlotId::parse(&format!("aaaaaa{}", "1".repeat(26))).unwrap();
        let collision = SlotId::parse(&format!("aaaaaa{}", "2".repeat(26))).unwrap();
        let unrecorded = SlotId::parse(&format!("bbbbbb{}", "3".repeat(26))).unwrap();
        let fresh = SlotId::parse(&format!("cccccc{}", "4".repeat(26))).unwrap();
        let record = SlotRecord {
            slot_id: first.as_str().into(),
            state: SlotState::Quarantined,
            last_base_ref: None,
            last_base_oid: None,
            updated_at: now_rfc3339(),
            quarantine_code: Some(PoolErrorCode::VerifyFailed),
            spawn_claim_token: None,
            last_returned_binding: None,
        };
        manifest.slots.insert(first.as_str().into(), record.clone());
        std::fs::create_dir(layout.slot_path(&unrecorded).unwrap()).unwrap();
        let mut candidates = [collision.clone(), unrecorded, fresh.clone()].into_iter();
        assert_eq!(
            allocate_slot_id(&layout, &manifest, || candidates.next().unwrap()).unwrap(),
            fresh
        );
        assert_eq!(
            allocate_slot_id(&layout, &manifest, || collision.clone())
                .unwrap_err()
                .code,
            PoolErrorCode::WorktreeCreateFailed
        );
        validate_manifest(&manifest).unwrap();
        manifest.slots.insert(
            collision.as_str().into(),
            SlotRecord {
                slot_id: collision.as_str().into(),
                ..record
            },
        );
        assert_eq!(
            validate_manifest(&manifest).unwrap_err().code,
            PoolErrorCode::ManifestCorrupt
        );
        manifest.version = MANIFEST_VERSION;
        validate_manifest(&manifest).unwrap(); // Full names remain distinct in legacy pools.
        assert_eq!(
            validate_manifest_matches_layout(&manifest, &layout)
                .unwrap_err()
                .code,
            PoolErrorCode::ManifestMismatch
        );
    }

    async fn assert_missing_checkout_pruned(pools: &Path, checkout: &Path, slot: &str) {
        std::fs::remove_dir_all(checkout).unwrap();
        let outcome = reclaim_pool_slots_at(pools, &PoolLiveness::default(), 8).await;
        assert_eq!(outcome.pruned, vec![slot.to_string()]);
    }

    #[tokio::test]
    async fn legacy_pool_lease_and_retry_keep_full_slot_path_and_v1_manifest() {
        require_git!();
        let (fx, key) = PoolFixture::new_legacy("https://github.com/acme/legacy-path.git");
        let request = req("legacy");
        let lease = fx.lease_req(&request).await;
        let expected = fx.pools.join(key.as_str()).join(SLOTS_DIR).join(lease.slot_id.as_str());
        assert_eq!(lease.worktree_path, expected);
        assert_eq!(fx.manifest().version, MANIFEST_VERSION);
        let retry = fx.lease_req(&request).await;
        assert_eq!(retry.worktree_path, expected);
        assert_pool_tree_owned(&fx.layout, &fx.base, &retry).await;
    }

    #[tokio::test]
    async fn new_sessions_leave_a_legacy_pool_to_the_sessions_it_holds() {
        require_git!();
        let (fx, key) = PoolFixture::new_legacy("https://github.com/acme/legacy-drain.git");
        let held = fx.lease("held").await;

        // The session the legacy pool holds keeps its tree there.
        let same = RepoPoolLayout::for_session(&fx.pools, key.clone(), &["held"]).unwrap();
        assert_eq!(same.pool_root(), fx.layout.pool_root());
        let handoff = RepoPoolLayout::for_session(&fx.pools, key.clone(), &["next", "held"]).unwrap();
        assert_eq!(handoff.pool_root(), fx.layout.pool_root());
        let by_slot = RepoPoolLayout::from_persisted_lease(&fx.pools, key.as_str(), None, held.slot_id.as_str()).unwrap();
        assert_eq!(by_slot.pool_root(), fx.layout.pool_root());

        // A new session gets the 88-character-shorter compact tree.
        let fresh = RepoPoolLayout::for_session(&fx.pools, key.clone(), &["fresh"]).unwrap();
        assert!(fresh.is_compact());
        let lease = lease_available_or_create_at(&fresh, &fx.base, fx.identity_url, &req("fresh"))
            .await
            .unwrap();
        assert_eq!(
            lease.worktree_path,
            fx.pools
                .join(&key.as_str()[..POOL_DIR_KEY_CHARS])
                .join(&lease.slot_id.as_str()[..SLOT_DIR_CHARS])
        );
        assert!(RepoPoolLayout::for_new_sessions(&fx.pools, key.clone()).unwrap().is_compact());
        assert_eq!(
            RepoPoolLayout::from_persisted_lease(&fx.pools, key.as_str(), Some("fresh"), lease.slot_id.as_str())
                .unwrap()
                .pool_root(),
            fresh.pool_root()
        );

        // Both pools are swept, each in its own directory.
        let mut swept: Vec<PathBuf> = pool_layouts_at(&fx.pools)
            .iter()
            .map(|layout| layout.pool_root().to_path_buf())
            .collect();
        swept.sort();
        let mut expected = vec![fx.layout.pool_root().to_path_buf(), fresh.pool_root().to_path_buf()];
        expected.sort();
        assert_eq!(swept, expected);
    }

    #[test]
    fn an_unreadable_legacy_pool_keeps_every_session() {
        let pools = unique_temp("lur");
        let key = repo_key_id(&canonical_repo_identity("acme/widget").unwrap());
        let legacy = pools.join(key.as_str());
        std::fs::create_dir_all(legacy.join(SLOTS_DIR)).unwrap();
        std::fs::write(legacy.join(MANIFEST_FILE), b"not json").unwrap();
        let layout = RepoPoolLayout::for_session(&pools, key.clone(), &["any"]).unwrap();
        assert_eq!(layout.pool_root(), legacy);
    }

    #[test]
    fn k1_token_url_and_clean_url_same_key() {
        let a = canonical_repo_identity("https://user:token@github.com/Acme/Widget.git?foo=1#frag")
            .unwrap();
        let b = canonical_repo_identity("https://github.com/acme/widget").unwrap();
        assert_eq!(a.as_str(), b.as_str());
        assert!(!a.as_str().contains("token"));
        assert!(!a.as_str().contains('?'));
    }

    #[test]
    fn identity_rejects_github_extra_path_and_query_variants() {
        assert!(canonical_repo_identity("https://github.com/a/b/extra").is_err());
        assert!(canonical_repo_identity("git@github.com:a/b/extra.git").is_err());
        assert!(
            canonical_repo_identity("git@gitlab.example.com:Group/Repo.git?tenant=A").is_err(),
            "scp-like ? is a path byte, not URL query syntax; reject rather than collide"
        );
        assert!(
            canonical_repo_identity("gitlab.example.com/Group/Repo#tenant-A").is_err(),
            "host shorthand # is ambiguous and must fail closed"
        );
        assert!(canonical_repo_identity(r"C:\repo").is_err());
        assert!(canonical_repo_identity("file:///tmp/r").is_err());
    }

    #[test]
    fn k2_owner_repo_https_ssh_equivalent() {
        let a = canonical_repo_identity("Acme/Widget").unwrap();
        let b = canonical_repo_identity("https://github.com/Acme/Widget.git").unwrap();
        let c = canonical_repo_identity("git@github.com:Acme/Widget.git").unwrap();
        assert_eq!(a, b);
        assert_eq!(b, c);
    }

    #[test]
    fn k3_identity_preserves_meaningful_repo_and_host_distinctions() {
        let clean = canonical_repo_identity("https://gitlab.example/Group/Repo.git").unwrap();
        let raw_at_password =
            canonical_repo_identity("https://user:pa@ss@gitlab.example/Group/Repo.git?token=x#f")
                .unwrap();
        assert_eq!(raw_at_password, clean);
        assert!(!raw_at_password.as_str().contains("user"));
        assert!(!raw_at_password.as_str().contains("pa@ss"));

        let repo = canonical_repo_identity("https://github.com/acme/repo.git").unwrap();
        let repo_named_dot_git =
            canonical_repo_identity("https://github.com/acme/repo.git.git").unwrap();
        assert_ne!(repo, repo_named_dot_git, "strip at most one .git suffix");
        assert_eq!(repo_named_dot_git.as_str(), "github.com/acme/repo.git");

        let github = canonical_repo_identity("https://github.com/acme/repo").unwrap();
        let github_default =
            canonical_repo_identity("https://github.com:443/acme/repo.git").unwrap();
        let github_nondefault =
            canonical_repo_identity("https://github.com:8443/acme/repo.git").unwrap();
        assert_eq!(github, github_default);
        assert_ne!(github, github_nondefault);
        assert!(github_nondefault.as_str().contains(":8443/"));
        assert_eq!(
            canonical_repo_identity(github_nondefault.as_str()).unwrap(),
            github_nondefault,
            "canonical non-default-port identity must be idempotent"
        );

        let case_a = canonical_repo_identity("https://gitlab.example/Group/Repo.git").unwrap();
        let case_b = canonical_repo_identity("https://gitlab.example/group/Repo.git").unwrap();
        let port = canonical_repo_identity("https://gitlab.example:8443/Group/Repo.git").unwrap();
        assert_ne!(case_a, case_b, "non-GitHub path case is identity");
        assert_ne!(case_a, port, "explicit non-default port is identity");
        assert_eq!(canonical_repo_identity(port.as_str()).unwrap(), port);

        let ssh_port = canonical_repo_identity("ssh://gitlab.example:2222/Org/Repo.git").unwrap();
        let scp_numeric_path = canonical_repo_identity("gitlab.example:2222/Org/Repo.git").unwrap();
        let scp_numeric_path_with_user =
            canonical_repo_identity("git@gitlab.example:2222/Org/Repo.git").unwrap();
        assert_ne!(
            ssh_port, scp_numeric_path,
            "URL port and scp numeric path segment are different repo identities"
        );
        assert_eq!(scp_numeric_path, scp_numeric_path_with_user);
        assert!(ssh_port.as_str().starts_with("ssh://"));
        assert_eq!(
            canonical_repo_identity(ssh_port.as_str()).unwrap(),
            ssh_port
        );

        let ipv6 = canonical_repo_identity("ssh://[::1]/Org/Repo.git").unwrap();
        let ipv6_port = canonical_repo_identity("ssh://[::1]:2222/Org/Repo.git").unwrap();
        let ipv6_scp = canonical_repo_identity("git@[::1]:Org/Repo.git").unwrap();
        let ipv6_scp_without_user = canonical_repo_identity("[::1]:Org/Repo.git").unwrap();
        assert_eq!(canonical_repo_identity(ipv6.as_str()).unwrap(), ipv6);
        assert_eq!(
            canonical_repo_identity(ipv6_port.as_str()).unwrap(),
            ipv6_port
        );
        assert_eq!(ipv6_scp, ipv6_scp_without_user);
        assert_eq!(
            canonical_repo_identity(ipv6_scp.as_str()).unwrap(),
            ipv6_scp
        );
        assert_ne!(ipv6_port, ipv6_scp);
        assert!(!ipv6.as_str().contains("[["));
        assert!(!ipv6_port.as_str().contains("[["));

        let short_ssh = canonical_repo_identity("ssh://gitbox/Org/Repo.git").unwrap();
        let short_scp = canonical_repo_identity("gitbox:Org/Repo.git").unwrap();
        let short_scp_one_segment = canonical_repo_identity("gitbox:Repo.git").unwrap();
        let short_https = canonical_repo_identity("https://gitbox/Org/Repo.git").unwrap();
        assert_eq!(short_ssh, short_scp);
        assert!(short_ssh.as_str().starts_with("ssh://gitbox/"));
        assert!(short_scp_one_segment.as_str().starts_with("ssh://gitbox/"));
        assert!(short_https.as_str().starts_with("https://gitbox/"));
        for identity in [&short_ssh, &short_scp_one_segment, &short_https] {
            assert_eq!(
                canonical_repo_identity(identity.as_str()).unwrap(),
                *identity
            );
            assert!(!identity.as_str().starts_with("github.com/"));
        }
        assert_ne!(short_ssh, short_https);
        assert_ne!(
            short_scp_one_segment,
            canonical_repo_identity("gitbox/Repo").unwrap(),
            "dotless scp host must not become GitHub owner/repo shorthand"
        );

        let unicode_scp = canonical_repo_identity("git@bücher.example:Org/Repo.git").unwrap();
        let punycode_scp =
            canonical_repo_identity("git@xn--bcher-kva.example:Org/Repo.git").unwrap();
        assert_eq!(unicode_scp, punycode_scp);
        assert!(unicode_scp.as_str().starts_with("xn--bcher-kva.example/"));
        assert_eq!(
            canonical_repo_identity(unicode_scp.as_str()).unwrap(),
            unicode_scp
        );
    }

    #[test]
    fn k4_full_hash_avoids_safe_character_replacement_collisions() {
        let dash = canonical_repo_identity("gitlab.example/acme/a-b").unwrap();
        let underscore = canonical_repo_identity("gitlab.example/acme/a_b").unwrap();
        assert_ne!(dash, underscore);
        assert_ne!(repo_key_id(&dash), repo_key_id(&underscore));
        assert_eq!(repo_key_id(&dash).as_str().len(), 64);
    }

    #[test]
    fn uppercase_repo_key_rejected_on_load() {
        let root = unique_temp("up");
        let identity = canonical_repo_identity("github.com/acme/w").unwrap();
        let mut m = empty_manifest(&identity, 1);
        m.repo_key_id.make_ascii_uppercase();
        std::fs::write(root.join(MANIFEST_FILE), serde_json::to_vec(&m).unwrap()).unwrap();
        assert!(load_manifest_at(&root).is_err());
    }

    #[test]
    fn manifest_schema_rejects_unknown_fields_at_every_level() {
        let identity = canonical_repo_identity("github.com/acme/schema").unwrap();
        let manifest = empty_manifest(&identity, MANIFEST_VERSION);
        let mut value = serde_json::to_value(&manifest).unwrap();
        value
            .as_object_mut()
            .unwrap()
            .insert("futureAuthority".into(), serde_json::json!(true));
        assert!(serde_json::from_value::<RepoPoolManifest>(value).is_err());

        let slot = SlotRecord {
            slot_id: SlotId::generate().as_str().into(),
            state: SlotState::Available,
            last_base_ref: Some("origin/main".into()),
            last_base_oid: Some("0".repeat(40)),
            updated_at: now_rfc3339(),
            quarantine_code: None,
            spawn_claim_token: None,
            last_returned_binding: None,
        };
        let mut slot_value = serde_json::to_value(&slot).unwrap();
        slot_value
            .as_object_mut()
            .unwrap()
            .insert("worktreePath".into(), serde_json::json!("outside"));
        assert!(serde_json::from_value::<SlotRecord>(slot_value).is_err());

        let binding = BindingRecord {
            state: None,
            spawn_claim_token: None,
            session_key: "s".into(),
            instance_id: "i".into(),
            run_id: "r".into(),
            execution_key: "e".into(),
            slot_id: SlotId::generate().as_str().into(),
        };
        let mut binding_value = serde_json::to_value(&binding).unwrap();
        binding_value
            .as_object_mut()
            .unwrap()
            .insert("repoKey".into(), serde_json::json!("wrong-layer"));
        assert!(serde_json::from_value::<BindingRecord>(binding_value).is_err());
    }

    #[test]
    fn layout_rejects_relative_pools_root() {
        let key = repo_key_id(&canonical_repo_identity("github.com/a/b").unwrap());
        assert!(RepoPoolLayout::create(Path::new("relative/pools"), key).is_err());
    }

    #[test]
    fn stale_temp_does_not_override_manifest() {
        let root = unique_temp("tmp");
        let identity = canonical_repo_identity("github.com/acme/w").unwrap();
        let m = empty_manifest(&identity, 1);
        save_manifest_at(&root, &m).unwrap();
        std::fs::write(root.join("pool.json.stale.tmp"), b"not-json").unwrap();
        let loaded = load_manifest_at(&root).unwrap().unwrap();
        assert_eq!(loaded.repo_key_id, m.repo_key_id);
    }

    #[cfg(windows)]
    #[test]
    fn windows_junction_on_slots_component_rejected() {
        let trusted = unique_temp("jn");
        let outside = unique_temp("jout");
        std::fs::write(outside.join("secret"), "x").unwrap();
        let key = repo_key_id(&canonical_repo_identity("github.com/a/b").unwrap());
        std::fs::create_dir_all(trusted.join(key.as_str())).unwrap();
        let layout = RepoPoolLayout::create(&trusted, key.clone()).unwrap();
        let slots = layout.pool_root().join(SLOTS_DIR);
        let _ = std::fs::remove_dir_all(&slots);
        if !create_junction(&slots, &outside) {
            return;
        }
        let slot = SlotId::generate();
        let evil = slots.join(slot.as_str());
        assert!(ensure_path_inside_layout(&layout, &evil).is_err());
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn windows_junction_on_pool_root_blocks_lease() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/junc-pool.git");
        let outside = unique_temp("jpout");
        let pool_root = fx.layout.pool_root().to_path_buf();
        // Replace repo/pool_root component with junction to outside.
        let _ = std::fs::remove_dir_all(&pool_root);
        if !create_junction(&pool_root, &outside) {
            return;
        }
        assert_eq!(fx.lease_err(&req("j1")).await.code, PoolErrorCode::PathEscape);
        assert!(
            !outside.join(MANIFEST_FILE).exists(),
            "pool.json must not be created outside the trusted root"
        );
        assert_eq!(fx.layout.revalidate_on_disk().unwrap_err().code, PoolErrorCode::PathEscape);
    }

    #[cfg(unix)]
    #[test]
    fn symlink_escape_under_trusted_root_rejected() {
        let trusted = unique_temp("sy");
        let outside = unique_temp("out");
        std::fs::write(outside.join("secret"), "x").unwrap();
        let key = repo_key_id(&canonical_repo_identity("github.com/a/b").unwrap());
        let layout = RepoPoolLayout::create(&trusted, key).unwrap();
        let slot = SlotId::generate();
        let evil = layout.slot_path(&slot).unwrap();
        std::os::unix::fs::symlink(&outside, &evil).unwrap();
        assert!(ensure_path_inside_layout(&layout, &evil).is_err());
    }

    #[tokio::test]
    async fn intermediate_persisted_before_same_session_early_return() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/inter.git");
        let lease = fx.lease("i1").await;
        fx.update_manifest(|m| {
            let slot = m.slots.get_mut(lease.slot_id.as_str()).unwrap();
            slot.state = SlotState::Returning;
            slot.quarantine_code = None;
            slot.spawn_claim_token = None;
        });
        // Same session hits "session already bound" AFTER load_for_update persists quarantine.
        assert_eq!(fx.lease_err(&req("i1")).await.code, PoolErrorCode::InvalidBinding);
        let m2 = quarantined_manifest(&fx.layout, &lease.slot_id, PoolErrorCode::IntermediateCrash);
        assert!(m2.bindings.iter().any(|b| b.session_key == "i1"));
    }

    #[tokio::test]
    async fn swapped_manifest_is_rejected_before_intermediate_reconcile() {
        require_git!();
        let fx_a = PoolFixture::new("https://github.com/acme/layout-a.git");
        let fx_b = PoolFixture::new("https://github.com/acme/layout-b.git");
        let _lease_a = fx_a.lease("swap-a").await;
        let lease_b = fx_b.lease("swap-b").await;

        fx_b.update_manifest(|foreign| {
            let foreign_slot = foreign.slots.get_mut(lease_b.slot_id.as_str()).unwrap();
            foreign_slot.state = SlotState::Returning;
            foreign_slot.spawn_claim_token = None;
        });
        std::fs::copy(
            fx_b.layout.pool_root().join(MANIFEST_FILE),
            fx_a.layout.pool_root().join(MANIFEST_FILE),
        )
        .unwrap();
        let before = std::fs::read(fx_a.layout.pool_root().join(MANIFEST_FILE)).unwrap();
        let assert_unchanged = || {
            assert_eq!(
                std::fs::read(fx_a.layout.pool_root().join(MANIFEST_FILE)).unwrap(),
                before,
                "layout binding must fail before reconciling/persisting foreign intermediates"
            );
        };
        assert_eq!(
            mark_retained_at(&fx_a.layout, &req("swap-b")).await.unwrap_err().code,
            PoolErrorCode::ManifestMismatch
        );
        assert_unchanged();

        let expected = authority_for(&req("swap-b"), &lease_b.slot_id);
        let replacement = req_for("swap-b", "swap-b2");
        assert_eq!(
            fx_a.rebind(&expected, &replacement).await.unwrap_err().code,
            PoolErrorCode::ManifestMismatch
        );
        assert_unchanged();
        assert_eq!(
            fx_a.return_abandoned_err("swap-b").await.code,
            PoolErrorCode::ManifestMismatch
        );
        assert_unchanged();
    }

    #[tokio::test]
    async fn s1_l1_linked_worktree_lifecycle() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/pool-fixture.git");

        let lease = fx.lease("s1").await;
        let lease2 = fx.lease("s2").await;
        let git_dir1 = git(&lease.worktree_path, &["rev-parse", "--path-format=absolute", "--git-dir"], GIT_LOCAL_TIMEOUT).await.unwrap();
        let git_dir2 = git(&lease2.worktree_path, &["rev-parse", "--path-format=absolute", "--git-dir"], GIT_LOCAL_TIMEOUT).await.unwrap();
        assert_ne!(git_dir1, git_dir2);
        let common1 = git(&lease.worktree_path, &["rev-parse", "--path-format=absolute", "--git-common-dir"], GIT_LOCAL_TIMEOUT).await.unwrap();
        let common2 = git(&lease2.worktree_path, &["rev-parse", "--path-format=absolute", "--git-common-dir"], GIT_LOCAL_TIMEOUT).await.unwrap();
        assert_eq!(common1, common2);

        std::fs::create_dir_all(lease.worktree_path.join("node_modules")).unwrap();
        std::fs::write(lease.worktree_path.join("node_modules/x"), "kept\n").unwrap();
        std::fs::write(lease.worktree_path.join("WIP.txt"), "dirty\n").unwrap();
        fx.retain("s1").await;
        // Pool lock reason is verifiable and contains repo/slot only.
        let reason = read_worktree_lock_reason(&fx.base, &lease.worktree_path)
            .await
            .unwrap()
            .expect("pool worktree lock");
        let expected = pool_worktree_lock_reason(&fx.layout, &lease.slot_id);
        assert_eq!(reason, expected);
        assert!(reason.starts_with(WORKTREE_LOCK_REASON_PREFIX));
        assert!(reason.contains(fx.layout.repo_key().as_str()));
        assert!(reason.contains(lease.slot_id.as_str()));
        assert!(!reason.contains("token"));
        let returned_authority = authority_for(&req("s1"), &lease.slot_id);
        assert!(!completed_return_receipt_matches_at(&fx.layout, &returned_authority).await.unwrap());
        fx.return_abandoned("s1").await;
        assert!(completed_return_receipt_matches_at(&fx.layout, &returned_authority).await.unwrap());
        return_abandoned_authority_at(&fx.layout, &fx.base, &returned_authority)
            .await
            .expect("exact abandon retry must be idempotent after registry-persist failure");
        return_retained_authority_without_base_at(&fx.layout, &returned_authority)
            .await
            .expect("no-live exact retry must consume the completed return receipt");
        assert!(lease.worktree_path.join("node_modules/x").is_file());
        assert!(!lease.worktree_path.join("WIP.txt").exists());

        let again = fx.lease("s4").await;
        assert!(again.reused_available);
        return_abandoned_authority_at(&fx.layout, &fx.base, &returned_authority)
            .await
            .expect("late exact retry must not disturb the slot's newer lease");
        let after_late_retry = fx.manifest();
        assert!(after_late_retry.bindings.iter().any(|binding| {
            binding.session_key == req("s4").session_key
                && binding.slot_id == again.slot_id.as_str()
        }));
        std::fs::write(again.worktree_path.join("WIP2.txt"), "d\n").unwrap();
        fx.return_abandoned("s4").await;
        let refs = git(
            &fx.base,
            &["for-each-ref", "--format=%(refname)", &format!("refs/xmatrix/snapshot/{}/", again.slot_id.as_str())],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        .unwrap();
        assert!(refs.lines().filter(|l| !l.is_empty()).count() >= 1, "snapshot hierarchy under slotId: {refs:?}");

        let retained_only = req("retained-only");
        let retained_only_lease = fx.lease_req(&retained_only).await;
        let retained_only_authority = authority_for(&retained_only, &retained_only_lease.slot_id);
        let live_err = return_retained_authority_without_base_at(&fx.layout, &retained_only_authority)
            .await
            .expect_err("no-live return must not treat a leased slot as stopped");
        assert_eq!(live_err.code, PoolErrorCode::InvalidBinding);
        fx.retain_req(&retained_only).await;
        return_retained_authority_without_base_at(&fx.layout, &retained_only_authority)
            .await
            .expect("retained exact authority may return to the pool");
    }

    #[tokio::test]
    async fn fetch_failure_quarantines_with_binding() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/fetch-fail.git");
        let lease = fx.lease("ff1").await;
        if let Ok(out) = git_cmd()
            .arg("-C")
            .arg(&fx.base)
            .args(["config", "--get-regexp", r"^url\..*\.insteadof$"])
            .output()
        {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                if let Some(key) = line.split_whitespace().next() {
                    let _ = git_cmd().arg("-C").arg(&fx.base).args(["config", "--unset-all", key]).status();
                }
            }
        }
        let missing = unique_temp("nope");
        let _ = std::fs::remove_dir_all(&missing);
        let missing_url = format!("file://{}", missing.display().to_string().replace('\\', "/"));
        run_git(&fx.base, &["config", &format!("url.{missing_url}.insteadOf"), fx.identity_url]);
        assert_eq!(fx.return_abandoned_err("ff1").await.code, PoolErrorCode::FetchRequiredFailed);
        let m = quarantined_manifest(&fx.layout, &lease.slot_id, PoolErrorCode::FetchRequiredFailed);
        assert!(m.bindings.iter().any(|b| b.session_key == "ff1"));
        assert_eq!(fx.return_abandoned_err("ff1").await.code, PoolErrorCode::InvalidBinding);
    }

    #[tokio::test]
    async fn snapshot_add_failure_via_index_lock_does_not_reset_wip() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/snapfail.git");
        let lease = fx.lease("sf1").await;
        let wip = lease.worktree_path.join("KEEP_WIP.txt");
        std::fs::write(&wip, "must-survive\n").unwrap();
        // Force git add failure with a held index.lock (no hooks; --no-verify stays on).
        let git_dir = git(&lease.worktree_path, &["rev-parse", "--path-format=absolute", "--git-dir"], GIT_LOCAL_TIMEOUT).await.unwrap();
        let index_lock = PathBuf::from(git_dir.trim()).join("index.lock");
        let _lock_file = std::fs::File::create(&index_lock).unwrap();
        assert_eq!(fx.return_abandoned_err("sf1").await.code, PoolErrorCode::SnapshotCommitFailed);
        assert!(wip.is_file(), "WIP must remain when git add fails");
        assert!(std::fs::read_to_string(&wip).unwrap().contains("must-survive"));
        let m = fx.manifest();
        assert_eq!(m.slots.get(lease.slot_id.as_str()).unwrap().state, SlotState::Quarantined);
        assert!(m.bindings.iter().any(|b| b.session_key == "sf1"));
        drop(_lock_file);
        let _ = std::fs::remove_file(&index_lock);
    }

    #[tokio::test]
    async fn hidden_untracked_config_cannot_bypass_snapshot() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/status-hidden.git");
        let lease = fx.lease("shu1").await;
        run_git(&lease.worktree_path, &["config", "status.showUntrackedFiles", "no"]);
        let hidden = lease.worktree_path.join("HIDDEN_WIP.txt");
        std::fs::write(&hidden, "must-be-snapshotted\n").unwrap();

        fx.return_abandoned("shu1").await;
        assert!(!hidden.exists(), "fresh available tree removes nonignored WIP");
        let refs = git(
            &fx.base,
            &["for-each-ref", "--format=%(objectname)", &format!("refs/xmatrix/snapshot/{}/", lease.slot_id.as_str())],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        .unwrap();
        let snapshot_oid = refs.lines().next().expect("snapshot ref must exist");
        git(&fx.base, &["cat-file", "-e", &format!("{snapshot_oid}:HIDDEN_WIP.txt")], GIT_LOCAL_TIMEOUT)
            .await
            .expect("hidden-by-config WIP must be present in snapshot commit");
    }

    #[tokio::test]
    async fn untracked_nested_repo_quarantines_without_destroying_nested_wip() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/nested-wip.git");
        let lease = fx.lease("nwr1").await;
        let nested = lease.worktree_path.join("vendor-repo");
        std::fs::create_dir_all(&nested).unwrap();
        run_git(&nested, &["init", "--quiet", "--initial-branch=main"]);
        run_git(&nested, &["config", "user.email", "nested@example.com"]);
        run_git(&nested, &["config", "user.name", "Nested"]);
        std::fs::write(nested.join("committed.txt"), "base\n").unwrap();
        run_git(&nested, &["add", "committed.txt"]);
        run_git(&nested, &["commit", "--quiet", "-m", "nested base"]);
        let nested_wip = nested.join("UNCOMMITTED_SECRET.txt");
        std::fs::write(&nested_wip, "must-survive\n").unwrap();

        assert_eq!(fx.return_abandoned_err("nwr1").await.code, PoolErrorCode::SnapshotCommitFailed);
        assert!(nested_wip.is_file(), "nested WIP must remain in quarantined slot");
        assert_eq!(std::fs::read_to_string(&nested_wip).unwrap(), "must-survive\n");
        let manifest = quarantined_manifest(&fx.layout, &lease.slot_id, PoolErrorCode::SnapshotCommitFailed);
        assert!(manifest.bindings.iter().any(|b| b.session_key == "nwr1"));
    }

    #[tokio::test]
    async fn worktree_add_forces_absolute_gitdir_pointer() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/absolute-pointer.git");
        run_git(&fx.base, &["config", "worktree.useRelativePaths", "true"]);
        let lease = fx.lease("abs1").await;
        let pointer = std::fs::read_to_string(lease.worktree_path.join(".git")).unwrap();
        let raw_path = pointer.trim().strip_prefix("gitdir: ").expect("linked worktree pointer");
        assert!(
            Path::new(raw_path).is_absolute(),
            "pool worktree pointer must ignore user relative-path config: {raw_path}"
        );
        assert_pool_tree_owned(&fx.layout, &fx.base, &lease).await;
    }

    #[test]
    fn half_base_pair_rejected() {
        let identity = canonical_repo_identity("github.com/acme/w").unwrap();
        let mut m = empty_manifest(&identity, 1);
        let sid = SlotId::generate().as_str().to_string();
        m.slots.insert(
            sid.clone(),
            SlotRecord {
                slot_id: sid,
                state: SlotState::Preparing,
                last_base_ref: Some("origin/main".into()),
                last_base_oid: None,
                updated_at: now_rfc3339(),
                quarantine_code: None,
                spawn_claim_token: None,
                last_returned_binding: None,
            },
        );
        assert!(validate_manifest(&m).is_err());
    }

    #[test]
    fn github_double_slash_rejected() {
        assert!(canonical_repo_identity("https://github.com/a//b").is_err());
        assert!(canonical_repo_identity("a//b").is_err());
    }

    #[tokio::test]
    async fn exact_binding_mismatch_rejected() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/bind.git");
        let _ = fx.lease("b1").await;
        let mut wrong = req("b1");
        wrong.run_id = "run-other".into();
        assert_eq!(
            mark_retained_at(&fx.layout, &wrong).await.unwrap_err().code,
            PoolErrorCode::InvalidBinding
        );
        // An exited Run whose session slot now belongs to another Run has
        // nothing to retain; the bound Run still retains its own slot.
        assert!(!retain_exited_at(&fx.layout, &wrong).await.unwrap());
        assert!(retain_exited_at(&fx.layout, &req("b1")).await.unwrap());
    }

    #[test]
    fn credential_like_output_is_sanitized() {
        let s = sanitize_detail(
            "fatal: https://user:super-secret-token@github.com/a/b.git?token=abc#frag denied",
        );
        assert!(!s.contains("super-secret-token"));
        assert!(!s.contains("token=abc"));
        assert!(s.contains("***@") || s.contains("?<redacted>"));
        let scp = sanitize_detail("git@github.com:org/repo.git password=hunter2");
        assert!(!scp.contains("hunter2"));
        let long = "x".repeat(400);
        let bounded = sanitize_detail(&long);
        assert!(bounded.len() <= MAX_SANITIZED_DETAIL + 3);
        // Multi-byte Unicode must not panic on boundary truncation.
        let unicode = format!(
            "{}secret=泄漏密钥token=隐藏值{}",
            "😀".repeat(80),
            "日".repeat(80)
        );
        let out = std::panic::catch_unwind(|| sanitize_detail(&unicode)).expect("no panic");
        assert!(!out.contains("泄漏密钥"));
        assert!(!out.contains("隐藏值"));
        assert!(out.len() <= MAX_SANITIZED_DETAIL + 3);
        // Multiple credential markers all redacted.
        let multi = sanitize_detail(
            "https://a:b@h/r?access_token=tok1&password=pw2 secret=s3 token=t4#frag",
        );
        assert!(!multi.contains("tok1"));
        assert!(!multi.contains("pw2"));
        assert!(!multi.contains("s3"));
        assert!(!multi.contains("t4"));
        // PoolError applies sanitize
        let err = PoolError::new(
            PoolErrorCode::Internal,
            "https://u:p@host/r?access_token=zzz#h",
        );
        assert!(!err.message.contains("access_token=zzz"));
        assert!(!err.message.contains("u:p@"));
    }

    #[tokio::test]
    async fn pool_coordinator_serializes_same_daemon_repo_mutations() {
        let identity_url = "https://github.com/acme/coordinated.git";
        let pools = unique_temp("lb");
        let layout = layout_for(identity_url, &pools);
        let holder = acquire_pool_guard(&layout).await.unwrap();
        let other_layout = layout_for("https://github.com/acme/parallel.git", &pools);
        let other = tokio::time::timeout(
            Duration::from_millis(250),
            acquire_pool_guard(&other_layout),
        )
        .await
        .expect("different repositories must remain parallel")
        .expect("different-repo coordinator must be independent");
        drop(other);
        let waiting_layout = layout.clone();
        let waiter = tokio::spawn(async move { acquire_pool_guard(&waiting_layout).await });
        tokio::time::sleep(Duration::from_millis(75)).await;
        assert!(
            !waiter.is_finished(),
            "same-daemon mutations for one repo must be serialized"
        );
        drop(holder);
        let acquired = tokio::time::timeout(Duration::from_secs(2), waiter)
            .await
            .expect("waiter should acquire after release")
            .expect("waiter task should not fail")
            .expect("daemon coordinator must admit the next mutation");
        drop(acquired);
        assert!(!layout.pool_root().join("pool.lock").exists());
        assert!(!other_layout.pool_root().join("pool.lock").exists());
    }

    #[tokio::test]
    async fn foreign_worktree_lock_quarantines_without_unlock() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/foreign-lock.git");
        let lease = fx.lease("fl1").await;
        // Overwrite lock reason with foreign content.
        let admin = git(&lease.worktree_path, &["rev-parse", "--absolute-git-dir"], GIT_LOCAL_TIMEOUT).await.unwrap();
        let locked = PathBuf::from(admin.trim()).join("locked");
        std::fs::write(&locked, "manual-operator-lock\n").unwrap();
        assert_eq!(fx.return_abandoned_err("fl1").await.code, PoolErrorCode::ForeignWorktreeLock);
        quarantined_manifest(&fx.layout, &lease.slot_id, PoolErrorCode::ForeignWorktreeLock);
        // Foreign lock must still be present (we never unlock foreign).
        assert!(std::fs::read_to_string(&locked).unwrap().contains("manual-operator-lock"));
    }

    #[tokio::test]
    async fn warm_spare_is_built_once_and_taken_by_the_next_new_session() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/warm-spare.git");
        let first = fx.lease("w1").await;
        assert!(!first.reused_available);

        assert!(ensure_warm_spare_at(&fx.layout, &fx.base, fx.identity_url).await.unwrap());
        assert!(
            !ensure_warm_spare_at(&fx.layout, &fx.base, fx.identity_url).await.unwrap(),
            "one spare is enough"
        );
        let spare = fx
            .manifest()
            .slots
            .values()
            .find(|slot| slot.state == SlotState::Available)
            .expect("spare is Available")
            .slot_id
            .clone();
        let spare_id = SlotId::parse(&spare).unwrap();
        assert_eq!(
            read_worktree_lock_reason(&fx.base, &fx.layout.slot_path(&spare_id).unwrap()).await.unwrap(),
            Some(pool_worktree_lock_reason(&fx.layout, &spare_id))
        );

        let second = fx.lease("w2").await;
        assert!(second.reused_available);
        assert_eq!(second.slot_id.as_str(), spare);
    }

    #[tokio::test]
    async fn a_spare_being_built_is_not_reconciled_as_a_crash() {
        let pool_root = unique_temp("wr");
        let slot_id = SlotId::generate();
        let mut manifest = RepoPoolManifest {
            version: MANIFEST_VERSION,
            canonical_repo_identity: "github.com/acme/warm".into(),
            repo_key_id: "k".into(),
            base_repo_path: None,
            slots: BTreeMap::from([(slot_id.as_str().to_string(), SlotRecord::preparing(&slot_id))]),
            bindings: Vec::new(),
        };
        let warming = WarmingSpare::begin(&pool_root, &slot_id);
        assert!(!reconcile_intermediate_states(&pool_root, &mut manifest));
        drop(warming);
        assert!(reconcile_intermediate_states(&pool_root, &mut manifest));
        assert_eq!(
            manifest.slots[slot_id.as_str()].quarantine_code,
            Some(PoolErrorCode::IntermediateCrash)
        );
    }

    // current_thread so thread-local failpoint is visible across .await points.
    #[tokio::test(flavor = "current_thread")]
    async fn final_manifest_save_failure_no_rentable_slot() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/final-save.git");
        // Create path: save#1 Preparing, save#2 final Leased — fail final.
        TEST_MANIFEST_SAVE_TICK.with(|c| c.set(0));
        TEST_FAIL_MANIFEST_SAVE_ON_TICK.with(|c| c.set(2));
        assert_eq!(fx.lease_err(&req("fs1")).await.code, PoolErrorCode::Io);
        TEST_FAIL_MANIFEST_SAVE_ON_TICK.with(|c| c.set(0));
        let m = fx.manifest();
        let mut failed_slot_id = None;
        for slot in m.slots.values() {
            assert_ne!(slot.state, SlotState::Available);
            assert_ne!(slot.state, SlotState::Leased);
            failed_slot_id = Some(slot.slot_id.clone());
        }
        let sid = SlotId::parse(failed_slot_id.as_deref().unwrap()).unwrap();
        let path = fx.layout.slot_path(&sid).unwrap();
        assert!(path.exists(), "failed slot path must remain as orphan evidence");
        let reason = read_worktree_lock_reason(&fx.base, &path)
            .await
            .unwrap()
            .expect("exact owned lock must remain after final-save failure");
        assert_eq!(reason, pool_worktree_lock_reason(&fx.layout, &sid));
        // Re-lease must not treat a phantom Available as reusable.
        let lease2 = fx.lease("fs2").await;
        assert!(!lease2.reused_available);
    }

    #[tokio::test]
    async fn starting_retry_rotates_token_and_fences_stale_pre_spawn_command() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/spawn-fence.git");
        let request = req("sft1");
        let first = fx.lease_req(&request).await;
        let second = fx.lease_req(&request).await;
        assert_eq!(first.slot_id.as_str(), second.slot_id.as_str());
        assert_ne!(first.spawn_claim_token, second.spawn_claim_token);
        let authority = authority_for(&request, &second.slot_id);
        assert_eq!(
            claim_starting_lease_at(&fx.layout, &authority, &first.spawn_claim_token, &second.worktree_path)
                .await
                .unwrap_err()
                .code,
            PoolErrorCode::InvalidBinding
        );
        let wrong_cwd = unique_temp("sft-wrong");
        std::fs::create_dir_all(&wrong_cwd).unwrap();
        assert_eq!(
            claim_starting_lease_at(&fx.layout, &authority, &second.spawn_claim_token, &wrong_cwd)
                .await
                .unwrap_err()
                .code,
            PoolErrorCode::PathEscape
        );
        fx.claim(&request, &second).await;
        let manifest = fx.manifest();
        let slot = manifest.slots.get(second.slot_id.as_str()).unwrap();
        assert_eq!(slot.state, SlotState::Leased);
        assert!(slot.spawn_claim_token.is_none());
        assert_eq!(fx.lease_err(&request).await.code, PoolErrorCode::InvalidBinding);
    }

    #[tokio::test]
    async fn exact_rebind_requires_old_and_new_authority() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/rebind.git");
        let lease = fx.lease("rb1").await;
        // Leased rebind must be rejected without mutating state/binding.
        let expected_live = authority_for(&req("rb1"), &lease.slot_id);
        fx.claim(&req("rb1"), &lease).await;
        assert_eq!(
            fx.rebind(&expected_live, &req_for("rb1", "x")).await.unwrap_err().code,
            PoolErrorCode::InvalidBinding
        );
        let m_live = fx.manifest();
        assert_eq!(m_live.slots.get(lease.slot_id.as_str()).unwrap().state, SlotState::Leased);
        assert_eq!(m_live.bindings[0].instance_id, "inst-rb1", "binding must be unchanged after rejected Leased rebind");

        fx.retain("rb1").await;
        let expected = authority_for(&req("rb1"), &lease.slot_id);
        // Cross-session replacement rejected; state stays Retained.
        let cross = req_for("other-session", "reborn");
        assert_eq!(fx.rebind(&expected, &cross).await.unwrap_err().code, PoolErrorCode::InvalidBinding);
        assert_eq!(fx.slot_state(lease.slot_id.as_str()), SlotState::Retained);
        // Wrong slotId and wrong run_id rejected.
        let same_session = req_for("rb1", "reborn");
        let mut bad = expected.clone();
        bad.slot_id = SlotId::generate().as_str().to_string();
        assert_eq!(fx.rebind(&bad, &same_session).await.unwrap_err().code, PoolErrorCode::InvalidBinding);
        let mut bad_run = expected.clone();
        bad_run.run_id = "other".into();
        assert_eq!(fx.rebind(&bad_run, &same_session).await.unwrap_err().code, PoolErrorCode::InvalidBinding);
        let reborn = fx.rebind(&expected, &same_session).await.unwrap();
        assert_eq!(reborn.slot_id.as_str(), lease.slot_id.as_str());
        // Old instance/run authority no longer works for return.
        assert_eq!(fx.return_abandoned_err("rb1").await.code, PoolErrorCode::InvalidBinding);
        return_abandoned_slot_at(&fx.layout, &fx.base, &same_session).await.unwrap();
    }

    #[tokio::test]
    async fn transfer_moves_retained_slot_to_a_new_session_without_reset() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/handoff.git");
        let lease = fx.lease("ho1").await;
        let expected = authority_for(&req("ho1"), &lease.slot_id);
        fx.claim(&req("ho1"), &lease).await;
        std::fs::write(lease.worktree_path.join("DIRTY.txt"), "keep-me").unwrap();
        fx.retain("ho1").await;
        let successor = req_for("ho-successor", "succ");
        let transferred = transfer_retained_lease_at(&fx.layout, &fx.base, &expected, &successor)
            .await
            .unwrap();
        assert_eq!(transferred.slot_id.as_str(), lease.slot_id.as_str());
        assert_eq!(transferred.worktree_path, lease.worktree_path);
        assert_eq!(std::fs::read_to_string(lease.worktree_path.join("DIRTY.txt")).unwrap(), "keep-me");
        let manifest = fx.manifest();
        assert_eq!(manifest.slots.get(lease.slot_id.as_str()).unwrap().state, SlotState::Starting);
        assert_eq!(manifest.bindings[0].session_key, "ho1");
        assert_eq!(manifest.bindings[0].state, Some(SlotState::Retained));
        assert_eq!(manifest.bindings[1].session_key, "ho-successor");
        assert_eq!(manifest.bindings[1].instance_id, "inst-succ");
        assert_eq!(
            transfer_retained_lease_at(&fx.layout, &fx.base, &expected, &successor)
                .await
                .unwrap_err()
                .code,
            PoolErrorCode::InvalidBinding
        );
        fx.claim(&successor, &transferred).await;
        let reborn = LeaseRequest { run_id: "reborn-original".into(), execution_key: "reborn-exec".into(), ..req("ho1") };
        // Older daemons removed this binding on transfer. Recovery must prove
        // the exact successor, never attach by path or slot id alone.
        fx.update_manifest(|legacy| legacy.bindings.retain(|binding| binding.session_key != "ho1"));
        assert_eq!(resume_handoff_lease_at(&fx.layout, &fx.base, "unrelated-session", &successor.instance_id,
            lease.slot_id.as_str(), &reborn).await.unwrap_err().code, PoolErrorCode::InvalidBinding);
        let resumed = resume_handoff_lease_at(&fx.layout, &fx.base, &successor.session_key, &successor.instance_id, lease.slot_id.as_str(), &reborn).await.unwrap();
        assert_eq!(resumed.worktree_path, lease.worktree_path);
        fx.claim(&reborn, &resumed).await;
        fx.retain_req(&successor).await;
        assert_eq!(fx.slot_state(lease.slot_id.as_str()), SlotState::Leased, "the reborn original still owns a live lease");
        return_abandoned_slot_at(&fx.layout, &fx.base, &successor).await.unwrap();
        assert_eq!(std::fs::read_to_string(lease.worktree_path.join("DIRTY.txt")).unwrap(), "keep-me");
        fx.retain_req(&reborn).await;
        assert_eq!(retained_binding_for_session_at(&fx.layout, "ho1").await.unwrap().authority.run_id, "reborn-original");
    }

    #[tokio::test]
    async fn rebind_remote_drift_quarantines_exact_retained_binding() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/rebind-origin.git");
        let lease = fx.lease("rod1").await;
        fx.retain("rod1").await;
        run_git(&fx.base, &["remote", "set-url", "origin", "https://github.com/acme/different-origin.git"]);
        let expected = authority_for(&req("rod1"), &lease.slot_id);
        let replacement = req_for("rod1", "rod2");
        assert_eq!(fx.rebind(&expected, &replacement).await.unwrap_err().code, PoolErrorCode::RemoteMismatch);
        let manifest = quarantined_manifest(&fx.layout, &lease.slot_id, PoolErrorCode::RemoteMismatch);
        assert!(manifest.bindings.iter().any(|binding| binding.authority() == expected));
    }

    #[tokio::test]
    async fn reborn_common_dir_mismatch_quarantines() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/common-mismatch.git");
        let (other_base, _other_remote) =
            setup_base_with_local_fetch("https://github.com/acme/other-base.git");
        let lease = fx.lease("cm1").await;
        fx.retain("cm1").await;
        // Point slot path at a worktree from a different base (common-dir mismatch).
        replace_with_foreign_worktree(&fx.base, &other_base, &lease.worktree_path).await;
        let expected = authority_for(&req("cm1"), &lease.slot_id);
        let err = fx.rebind(&expected, &req_for("cm1", "cm1b")).await.unwrap_err();
        assert!(
            matches!(
                err.code,
                PoolErrorCode::VerifyFailed
                    | PoolErrorCode::ForeignWorktreeLock
                    | PoolErrorCode::PathEscape
                    | PoolErrorCode::WorktreeMissing
            ),
            "got {:?}",
            err.code
        );
        assert_eq!(fx.slot_state(lease.slot_id.as_str()), SlotState::Quarantined);
    }

    #[tokio::test]
    async fn no_live_return_derives_and_rejects_a_foreign_registered_base() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/no-live-base.git");
        let (other_base, _other_remote) =
            setup_base_with_local_fetch("https://github.com/acme/no-live-foreign.git");
        let request = req("no-live-base");
        let lease = fx.lease_req(&request).await;
        fx.retain_req(&request).await;
        let authority = authority_for(&request, &lease.slot_id);

        replace_with_foreign_worktree(&fx.base, &other_base, &lease.worktree_path).await;
        std::fs::write(lease.worktree_path.join("FOREIGN-WIP.txt"), "must survive\n")
            .expect("write foreign sentinel");

        let err = return_retained_authority_without_base_at(&fx.layout, &authority)
            .await
            .expect_err("no-live return must reject a foreign registered base");
        assert_eq!(err.code, PoolErrorCode::RemoteMismatch);
        assert!(
            lease.worktree_path.join("FOREIGN-WIP.txt").is_file(),
            "foreign worktree must not be reset or cleaned"
        );
        let manifest = fx.manifest();
        assert_eq!(manifest.slots.get(lease.slot_id.as_str()).unwrap().state, SlotState::Quarantined);
        assert!(manifest.bindings.iter().any(|binding| binding.authority() == authority));

        let path_arg = lease.worktree_path.display().to_string();
        let _ = git(&other_base, &["worktree", "remove", "--force", &path_arg], GIT_MUTATION_TIMEOUT).await;
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn unix_pool_modes_owner_private() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/modes.git");
        let lease = fx.lease("md1").await;
        let mode = |p: &Path| std::fs::metadata(p).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(fx.layout.trusted_pools_root()), 0o700);
        assert_eq!(mode(fx.layout.pool_root()), 0o700);
        assert_eq!(mode(&fx.layout.slots_root()), 0o700);
        assert_eq!(mode(&lease.worktree_path), 0o700);
        assert_eq!(mode(&fx.layout.pool_root().join(MANIFEST_FILE)), 0o600);
    }

    // current_thread for thread-local cleanup failpoints.
    #[tokio::test(flavor = "current_thread")]
    async fn cleanup_remove_failure_keeps_orphan_and_quarantines() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/cleanup-fail.git");
        let prepare_intermediate = |slot_id: &SlotId| {
            fx.update_manifest(|m| {
                let slot = m.slots.get_mut(slot_id.as_str()).unwrap();
                slot.state = SlotState::Preparing;
                slot.spawn_claim_token = None;
                m.bindings.retain(|b| b.slot_id != slot_id.as_str());
            })
        };

        // --- remove failure via real finalize_create_failure ---
        let lease = fx.lease("cf1").await;
        let path = lease.worktree_path.clone();
        let slot_id = lease.slot_id.clone();
        let mut m = prepare_intermediate(&slot_id);

        TEST_FAIL_WORKTREE_REMOVE.with(|c| c.set(true));
        let primary = PoolError::new(PoolErrorCode::WorktreeLockFailed, "simulated lock fail");
        let err = finalize_create_failure(fx.layout.pool_root(), &mut m, &fx.layout, &fx.base, &path, &slot_id, primary)
            .await
            .unwrap_err();
        TEST_FAIL_WORKTREE_REMOVE.with(|c| c.set(false));
        assert_eq!(err.code, PoolErrorCode::WorktreeCleanupFailed);
        assert!(path.exists(), "orphan path must remain");
        assert!(path.join(".git").is_file());
        // Owned lock restored after unlock+remove-fail.
        let reason = read_worktree_lock_reason(&fx.base, &path)
            .await
            .unwrap()
            .expect("exact owned lock restored after remove failure");
        assert_eq!(reason, pool_worktree_lock_reason(&fx.layout, &slot_id));
        let m2 = quarantined_manifest(&fx.layout, &slot_id, PoolErrorCode::WorktreeCleanupFailed);
        assert!(
            !m2.bindings.iter().any(|b| b.slot_id == slot_id.as_str()),
            "failed create slot must not remain rentable via binding"
        );
        let again = fx.lease("cf1b").await;
        assert!(!again.reused_available);
        assert_ne!(again.slot_id.as_str(), slot_id.as_str());

        // --- foreign lock: finalizer must not unlock/remove ---
        let lease2 = fx.lease("cf2").await;
        let mut m3 = prepare_intermediate(&lease2.slot_id);
        let admin = resolve_validated_worktree_admin(&fx.base, &lease2.worktree_path).await.unwrap();
        let locked = admin.join("locked");
        std::fs::write(&locked, "foreign-operator\n").unwrap();
        let err_f = finalize_create_failure(
            fx.layout.pool_root(),
            &mut m3,
            &fx.layout,
            &fx.base,
            &lease2.worktree_path,
            &lease2.slot_id,
            PoolError::new(PoolErrorCode::WorktreeCreateFailed, "primary"),
        )
        .await
        .unwrap_err();
        assert_eq!(err_f.code, PoolErrorCode::ForeignWorktreeLock);
        assert!(lease2.worktree_path.exists());
        assert!(std::fs::read_to_string(&locked).unwrap().contains("foreign-operator"));
        quarantined_manifest(&fx.layout, &lease2.slot_id, PoolErrorCode::ForeignWorktreeLock);

        // --- unlock failure: owned lock remains, quarantine via finalizer ---
        let lease3 = fx.lease("cf3").await;
        let mut m5 = prepare_intermediate(&lease3.slot_id);
        TEST_FAIL_WORKTREE_UNLOCK.with(|c| c.set(true));
        let err_u = finalize_create_failure(
            fx.layout.pool_root(),
            &mut m5,
            &fx.layout,
            &fx.base,
            &lease3.worktree_path,
            &lease3.slot_id,
            PoolError::new(PoolErrorCode::WorktreeCreateFailed, "primary"),
        )
        .await
        .unwrap_err();
        TEST_FAIL_WORKTREE_UNLOCK.with(|c| c.set(false));
        assert_eq!(err_u.code, PoolErrorCode::WorktreeCleanupFailed);
        let still = read_worktree_lock_reason(&fx.base, &lease3.worktree_path)
            .await
            .unwrap()
            .expect("owned lock must remain when unlock fails");
        assert_eq!(still, pool_worktree_lock_reason(&fx.layout, &lease3.slot_id));
        assert_eq!(fx.slot_state(lease3.slot_id.as_str()), SlotState::Quarantined);
    }

    #[tokio::test]
    async fn fake_external_gitdir_admin_rejected() {
        if !git_available() {
            return;
        }
        let fx = PoolFixture::new("https://github.com/acme/fake-admin.git");
        let lease = fx.lease("fa1").await;
        let outside = unique_temp("faout");
        // Build fake admin that points commondir back at the real fx.base common-dir.
        let real_common = git(
            &fx.base,
            &["rev-parse", "--path-format=absolute", "--git-common-dir"],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        .unwrap();
        let fake_admin = outside.join("evil-admin");
        std::fs::create_dir_all(&fake_admin).unwrap();
        std::fs::write(
            fake_admin.join("commondir"),
            format!("{}\n", real_common.trim()),
        )
        .unwrap();
        std::fs::write(fake_admin.join("HEAD"), "ref: refs/heads/main\n").unwrap();
        std::fs::write(fake_admin.join("locked"), "xmatrix-repo-pool:forged\n").unwrap();
        // Point slot .git at external admin.
        let git_file = lease.worktree_path.join(".git");
        std::fs::write(&git_file, format!("gitdir: {}\n", fake_admin.display())).unwrap();
        let err =
            verify_pool_worktree_ownership(&fx.layout, &fx.base, &lease.worktree_path, &lease.slot_id)
                .await
                .unwrap_err();
        assert!(
            matches!(
                err.code,
                PoolErrorCode::PathEscape | PoolErrorCode::VerifyFailed
            ),
            "got {:?}",
            err.code
        );
        // Oversize locked file under a real admin should also fail closed.
        let lease2 = fx.lease("fa2").await;
        let admin2 = resolve_validated_worktree_admin(&fx.base, &lease2.worktree_path)
            .await
            .unwrap();
        let big = "L".repeat((MAX_LOCK_REASON_BYTES as usize) + 8);
        std::fs::write(admin2.join("locked"), big).unwrap();
        let err_big = read_worktree_lock_reason(&fx.base, &lease2.worktree_path)
            .await
            .unwrap_err();
        assert_eq!(err_big.code, PoolErrorCode::VerifyFailed);
        // locked as directory / non-file rejected
        let lease3 = fx.lease("fa3").await;
        let admin3 = resolve_validated_worktree_admin(&fx.base, &lease3.worktree_path)
            .await
            .unwrap();
        let locked3 = admin3.join("locked");
        let _ = std::fs::remove_file(&locked3);
        std::fs::create_dir(&locked3).unwrap();
        let err_dir = read_worktree_lock_reason(&fx.base, &lease3.worktree_path)
            .await
            .unwrap_err();
        assert!(matches!(
            err_dir.code,
            PoolErrorCode::VerifyFailed | PoolErrorCode::PathEscape | PoolErrorCode::Io
        ));
        // locked as symlink must fail closed without reading target.
        let lease4 = fx.lease("fa4").await;
        let admin4 = resolve_validated_worktree_admin(&fx.base, &lease4.worktree_path)
            .await
            .unwrap();
        let locked4 = admin4.join("locked");
        let outside_locked = outside.join("secret-locked");
        std::fs::write(&outside_locked, "SECRET_LOCK_CONTENT\n").unwrap();
        let _ = std::fs::remove_file(&locked4);
        #[cfg(unix)]
        std::os::unix::fs::symlink(&outside_locked, &locked4).unwrap();
        #[cfg(windows)]
        {
            // Windows: junction/symlink may need elevation; skip if unavailable.
            let status = std::process::Command::new("cmd")
                .args([
                    "/C",
                    "mklink",
                    &locked4.display().to_string(),
                    &outside_locked.display().to_string(),
                ])
                .status()
                .unwrap();
            if !status.success() {
                return;
            }
        }
        let err_sym = read_worktree_lock_reason(&fx.base, &lease4.worktree_path)
            .await
            .unwrap_err();
        assert!(
            matches!(
                err_sym.code,
                PoolErrorCode::PathEscape | PoolErrorCode::VerifyFailed
            ),
            "got {:?}",
            err_sym.code
        );
        assert_eq!(
            std::fs::read_to_string(&outside_locked).unwrap(),
            "SECRET_LOCK_CONTENT\n",
            "outside locked target must not be modified"
        );
    }

    #[test]
    fn oversized_manifest_not_fully_loaded() {
        let root = unique_temp("big");
        // Regular file larger than MAX_MANIFEST_BYTES: must fail before unbounded read.
        let big = vec![b'x'; MAX_MANIFEST_BYTES + 64];
        std::fs::write(root.join(MANIFEST_FILE), &big).unwrap();
        let err = load_manifest_at(&root).unwrap_err();
        assert_eq!(err.code, PoolErrorCode::ManifestCorrupt);
    }

    #[test]
    fn strip_extended_length_prefix_drive_and_unc() {
        let drive = strip_extended_length_prefix(PathBuf::from(r"\\?\C:\Users\x\repo"));
        assert_eq!(drive, PathBuf::from(r"C:\Users\x\repo"));
        let unc = strip_extended_length_prefix(PathBuf::from(r"\\?\UNC\server\share\repo"));
        assert_eq!(
            unc,
            PathBuf::from(r"\\server\share\repo"),
            "UNC must not become relative UNC\\server\\..."
        );
        let plain = strip_extended_length_prefix(PathBuf::from(r"C:\plain\path"));
        assert_eq!(plain, PathBuf::from(r"C:\plain\path"));
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn unix_manifest_symlink_to_outside_rejected() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/ctrl-sym.git");
        // Establish a real pool manifest first.
        let _ = fx.lease("cs1").await;
        let outside = unique_temp("csout");
        let outside_json = outside.join("victim.json");
        std::fs::write(&outside_json, b"OUTSIDE_JSON_UNTOUCHED").unwrap();
        let json_path = fx.layout.pool_root().join(MANIFEST_FILE);
        let _ = std::fs::remove_file(&json_path);
        std::os::unix::fs::symlink(&outside_json, &json_path).unwrap();
        // load must refuse symlink (no follow / no full read of outside).
        assert_eq!(load_manifest_at(fx.layout.pool_root()).unwrap_err().code, PoolErrorCode::PathEscape);
        assert_eq!(std::fs::read(&outside_json).unwrap(), b"OUTSIDE_JSON_UNTOUCHED");
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn unix_symlink_above_worktrees_boundary_still_accepts() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/sym-above.git");
        let lease = fx.lease("sa1").await;

        // Rewrite the linked-worktree pointer through a symlink *above* the
        // canonical common-dir/worktrees boundary. The canonical admin remains
        // the same direct worktrees child, so this is a legitimate spelling.
        let real_admin = resolve_validated_worktree_admin(&fx.base, &lease.worktree_path).await.unwrap();
        let common_raw = git(&fx.base, &["rev-parse", "--path-format=absolute", "--git-common-dir"], GIT_LOCAL_TIMEOUT).await.unwrap();
        let common = PathBuf::from(common_raw.trim());
        let alias_root = unique_temp("saa");
        let common_alias = alias_root.join("common-alias");
        std::os::unix::fs::symlink(&common, &common_alias).unwrap();
        let alias_admin = common_alias.join("worktrees").join(real_admin.file_name().unwrap());
        std::fs::write(lease.worktree_path.join(".git"), format!("gitdir: {}\n", alias_admin.display())).unwrap();
        resolve_validated_worktree_admin(&fx.base, &lease.worktree_path)
            .await
            .expect("admin alias above the trusted worktrees boundary must be accepted");
        let reason = read_worktree_lock_reason(&fx.base, &lease.worktree_path)
            .await
            .unwrap()
            .expect("owned lock readable");
        assert_eq!(reason, pool_worktree_lock_reason(&fx.layout, &lease.slot_id));

        // In contrast, the admin leaf itself may not be a symlink, even when
        // it resolves to the real direct child.
        let lease2 = fx.lease("sa2").await;
        let real_admin2 = resolve_validated_worktree_admin(&fx.base, &lease2.worktree_path).await.unwrap();
        let admin_leaf_alias = alias_root.join("admin-leaf-alias");
        std::os::unix::fs::symlink(&real_admin2, &admin_leaf_alias).unwrap();
        std::fs::write(lease2.worktree_path.join(".git"), format!("gitdir: {}\n", admin_leaf_alias.display())).unwrap();
        assert_eq!(
            resolve_validated_worktree_admin(&fx.base, &lease2.worktree_path).await.unwrap_err().code,
            PoolErrorCode::PathEscape
        );
    }

    #[tokio::test(flavor = "current_thread")]
    async fn new_slot_create_fails_closed_below_disk_watermark() {
        require_git!();
        struct ResetDiskMin;
        impl Drop for ResetDiskMin {
            fn drop(&mut self) {
                crate::run_worktree::set_test_disk_min_bytes(None);
            }
        }
        let _reset = ResetDiskMin;
        crate::run_worktree::set_test_disk_min_bytes(Some(u64::MAX));
        let fx = PoolFixture::new("https://github.com/acme/disk-gate");
        let err = fx.lease_err(&req("dg1")).await;
        crate::run_worktree::set_test_disk_min_bytes(None);
        assert_eq!(err.code, PoolErrorCode::DiskExhausted);
    }

    /// The sweep's whole job is to stop trusting a recorded state on its own,
    /// so every case below is expressed as "who does liveness still claim".
    fn claims(slot_ids: &[&str]) -> PoolLiveness {
        PoolLiveness {
            slot_ids: slot_ids.iter().map(|id| id.to_string()).collect(),
            ..PoolLiveness::default()
        }
    }

    /// Hold the shipped idle floors against a sibling test lowering them.
    fn default_idle_floors() -> EnvGuard {
        EnvGuard::new()
            .remove(REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV)
            .remove(REPO_POOL_EVICT_MIN_IDLE_SECS_ENV)
    }

    /// Age out both idle floors so a freshly minted slot is sweepable.
    struct NoIdleFloors;

    impl NoIdleFloors {
        fn enter() -> EnvGuard {
            EnvGuard::new()
                .set(REPO_POOL_ORPHAN_MIN_AGE_SECS_ENV, "0")
                .set(REPO_POOL_EVICT_MIN_IDLE_SECS_ENV, "0")
                .set(REPO_POOL_RESTING_EVICT_SECS_ENV, "0")
        }
    }

    #[tokio::test]
    async fn sweep_drains_a_legacy_pools_unbound_trees_inside_the_warm_budget() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let (fx, _key) = PoolFixture::new_legacy("https://github.com/acme/legacy-spares");
        let lease = fx.lease("ls1").await;
        fx.return_abandoned("ls1").await;
        // A compact pool would keep this tree warm under a budget of 8; no new
        // session starts in a legacy pool, so it goes.
        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        assert_evicted_tree(&outcome, lease.slot_id.as_str(), &lease.worktree_path);
    }

    #[tokio::test]
    async fn sweep_evicts_surplus_idle_slots_but_never_a_claimed_one() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/evict-available");
        let lease = fx.lease("ev1").await;
        let slot = lease.slot_id.as_str().to_string();
        fx.retain("ev1").await;
        assert!(
            fx.reclaim(&claims(&[&slot]), 0).await.evicted.is_empty(),
            "a slot its run still claims must survive even at keep_idle 0"
        );
        fx.return_abandoned("ev1").await;
        assert!(
            fx.reclaim(&PoolLiveness::default(), 1).await.evicted.is_empty(),
            "the warm-cache budget is honored"
        );
        assert!(lease.worktree_path.exists());
        let outcome = fx.reclaim(&PoolLiveness::default(), 0).await;
        assert_evicted_tree(&outcome, &slot, &lease.worktree_path);
        assert!(!fx.manifest().slots.contains_key(&slot));
    }

    #[tokio::test]
    async fn stranded_lease_returns_to_the_reusable_pool() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/stranded-lease");
        // A crash or self-update never reaches the typed stop, so the slot is
        // left exactly as the lease wrote it.
        let lease = fx.lease("sl1").await;
        let slot = lease.slot_id.as_str().to_string();
        assert_eq!(fx.slot_state(&slot), SlotState::Starting);

        assert!(
            fx.reclaim(&claims(&[&slot]), 8).await.demoted.is_empty(),
            "a live process still owns this tree"
        );
        assert_eq!(fx.slot_state(&slot), SlotState::Starting);

        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        assert_eq!(outcome.demoted, vec![slot.clone()]);
        assert_eq!(fx.slot_state(&slot), SlotState::Retained);
        assert!(
            fx.manifest().slots.get(&slot).unwrap().spawn_claim_token.is_none(),
            "a returned lease must not keep a live spawn claim"
        );
        assert!(lease.worktree_path.exists(), "demotion must not touch the tree");
        // Retained for its session now: a new session grows the pool, and a
        // later sweep reclaims the tree behind a rehydrate record.
        let next = fx.lease("sl2").await;
        assert_ne!(next.slot_id.as_str(), slot);
        let outcome = fx.reclaim(&claims(&[next.slot_id.as_str()]), 8).await;
        assert_eq!(outcome.evicted, vec![slot.clone()]);
        assert!(rehydrate_record_for_session_at(&fx.layout, "sl1").await.unwrap().is_some());
    }

    #[tokio::test]
    async fn demotion_keeps_the_recency_the_eviction_budget_reads() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/demote-recency");
        let stranded = fx.lease("dr1").await;
        let stranded_id = stranded.slot_id.as_str().to_string();
        let before = fx.manifest().slots.get(&stranded_id).unwrap().updated_at.clone();

        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        assert_eq!(outcome.demoted, vec![stranded_id.clone()]);
        // Stamping the correction would make the most stranded slot look like
        // the freshest one, so the budget would spare it and evict a warm tree.
        assert_eq!(
            fx.manifest().slots.get(&stranded_id).unwrap().updated_at,
            before,
            "a bookkeeping correction is not activity"
        );
    }

    #[tokio::test]
    async fn a_young_stranded_lease_is_left_alone() {
        require_git!();
        let _floors = default_idle_floors();
        let fx = PoolFixture::new("https://github.com/acme/young-lease");
        let lease = fx.lease("yl1").await;
        let slot = lease.slot_id.as_str().to_string();
        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        assert!(outcome.demoted.is_empty());
        assert!(outcome.evicted.is_empty());
        assert_eq!(fx.slot_state(&slot), SlotState::Starting);
    }

    #[tokio::test]
    async fn a_recently_touched_slot_survives_even_with_no_liveness_evidence() {
        require_git!();
        let _floors = default_idle_floors();
        let fx = PoolFixture::new("https://github.com/acme/busy-slot");
        let lease = fx.lease("bs1").await;
        fx.retain("bs1").await;
        let outcome = fx.reclaim(&PoolLiveness::default(), 0).await;
        assert!(outcome.evicted.is_empty(), "recent work must hold the slot");
        assert!(outcome.demoted.is_empty());
        assert!(lease.worktree_path.exists());
    }

    #[tokio::test]
    async fn quarantined_slots_are_given_up_before_reusable_ones() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/quarantine-evict");
        let lease = fx.lease("qe1").await;
        let slot = lease.slot_id.as_str().to_string();
        fx.retain("qe1").await;
        fx.update_manifest(|manifest| {
            let record = manifest.slots.get_mut(&slot).unwrap();
            record.state = SlotState::Quarantined;
            record.quarantine_code = Some(PoolErrorCode::FetchRequiredFailed);
        });
        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        assert_evicted_tree(&outcome, &slot, &lease.worktree_path);
    }

    #[tokio::test]
    async fn a_slot_whose_repository_is_gone_is_archived_not_retried() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/evict-orphan");
        let lease = fx.lease("eo1").await;
        let slot = lease.slot_id.as_str().to_string();
        fx.retain("eo1").await;
        std::fs::write(lease.worktree_path.join("unlanded.txt"), "keep me").unwrap();
        std::fs::write(
            lease.worktree_path.join(".git"),
            "gitdir: /nonexistent/clone/.git/worktrees/gone\n",
        )
        .unwrap();

        let outcome = fx.reclaim(&PoolLiveness::default(), 0).await;
        assert!(outcome.evicted.contains(&slot) && !fx.manifest().slots.contains_key(&slot));
        assert!(!lease.worktree_path.exists());
        let archived = fx.layout.pool_root().join("orphaned").join(&slot);
        assert_eq!(
            std::fs::read_to_string(archived.join("unlanded.txt")).unwrap(),
            "keep me",
            "the archived tree keeps its files"
        );
    }

    #[tokio::test]
    async fn evicting_a_retained_slot_preserves_its_un_landed_work() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/evict-dirty");
        let lease = fx.lease("ed1").await;
        let slot = lease.slot_id.as_str().to_string();
        fx.retain("ed1").await;
        std::fs::write(lease.worktree_path.join("unlanded.txt"), "keep me").unwrap();

        let outcome = fx.reclaim(&PoolLiveness::default(), 0).await;
        assert_evicted_tree(&outcome, &slot, &lease.worktree_path);

        let snapshot = git(
            &fx.base,
            &["for-each-ref", "--format=%(refname)", &format!("refs/xmatrix/snapshot/{slot}/*")],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        .unwrap();
        assert!(!snapshot.is_empty(), "eviction must pin un-landed work");
        let blob = git(&fx.base, &["show", &format!("{snapshot}:unlanded.txt")], GIT_LOCAL_TIMEOUT)
            .await
            .unwrap();
        assert_eq!(blob, "keep me");
    }

    #[tokio::test]
    async fn records_for_vanished_slot_directories_are_pruned() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/vanished-slot");
        let lease = fx.lease("vs1").await;
        let slot = lease.slot_id.as_str().to_string();
        fx.retain("vs1").await;
        assert_missing_checkout_pruned(&fx.pools, &lease.worktree_path, &slot).await;
        let manifest = fx.manifest();
        assert!(!manifest.slots.contains_key(&slot));
        assert!(
            !manifest.bindings.iter().any(|b| b.slot_id == slot),
            "a pruned record must not leave its binding behind"
        );
    }

    #[tokio::test]
    async fn new_lease_leaves_a_recent_session_its_slot_for_reborn() {
        require_git!();
        let _lock = process_env_lock();
        let fx = PoolFixture::new("https://github.com/acme/held-retained");
        let first = fx.lease("hr1").await;
        std::fs::write(first.worktree_path.join("WIP.txt"), "dirty\n").unwrap();
        fx.retain("hr1").await;

        let second = fx.lease("hr2").await;
        assert!(!second.reused_available, "the pool grows instead of displacing hr1");
        assert_ne!(first.slot_id.as_str(), second.slot_id.as_str());
        assert!(first.worktree_path.join("WIP.txt").is_file(), "the stopped session's checkout is left exactly as it was");
        let manifest = fx.manifest();
        assert!(
            manifest.bindings.iter().any(|b| b.session_key == "hr1" && b.slot_id == first.slot_id.as_str()),
            "hr1 can still be reborn into its own slot"
        );
        assert!(
            retained_binding_for_unissued_reborn_at(&fx.pools, fx.layout.repo_key(), "hr1")
                .await
                .unwrap()
                .is_some()
        );
    }

    #[tokio::test]
    async fn new_lease_never_displaces_a_resting_session_however_cold() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/recycle-retained");
        let first = fx.lease("rc1").await;
        std::fs::write(first.worktree_path.join("WIP.txt"), "dirty\n").unwrap();
        fx.retain("rc1").await;

        let second = fx.lease("rc2").await;
        assert!(!second.reused_available);
        assert_ne!(first.slot_id.as_str(), second.slot_id.as_str());
        assert!(first.worktree_path.join("WIP.txt").is_file());
        assert!(fx.manifest().bindings.iter().any(|b| b.session_key == "rc1" && b.slot_id == first.slot_id.as_str()));
    }

    #[tokio::test]
    async fn a_reclaimed_resting_session_rehydrates_in_place_with_its_work() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/rehydrate");
        let lease = fx.lease("rh1").await;
        let tree = lease.worktree_path.clone();
        let slot = lease.slot_id.as_str().to_string();
        commit_unpushed_work(&tree, "feat/rest");
        std::fs::write(tree.join("draft.txt"), "uncommitted\n").unwrap();
        fx.retain("rh1").await;
        let peer = req("rh-peer");
        transfer_retained_lease_at(&fx.layout, &fx.base, &authority_for(&req("rh1"), &lease.slot_id), &peer).await.unwrap();
        fx.retain_req(&peer).await;

        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        assert_eq!(outcome.evicted, vec![slot.clone()], "a resting tree is reclaimed outside the warm budget");
        assert!(!tree.exists());
        let record = rehydrate_record_for_session_at(&fx.layout, "rh1")
            .await
            .unwrap()
            .expect("the reclaimed session is recorded");
        assert_eq!(record.slot_id, slot);
        assert_eq!(record.instance_id, "inst-rh1");
        assert_eq!(record.branch.as_deref(), Some("feat/rest"));
        assert!(record.dirty_snapshot);

        // No new slot may take the recorded path.
        let manifest = fx.manifest();
        let reserved = fx.layout.slot_component(&SlotId::parse(&slot).unwrap()).to_string();
        let mut offered = vec![SlotId::parse(&slot).unwrap()].into_iter();
        let fresh = allocate_slot_id(&fx.layout, &manifest, || offered.next().unwrap_or_else(SlotId::generate)).unwrap();
        assert_ne!(fx.layout.slot_component(&fresh).to_string(), reserved);

        // Another Instance cannot take the session's checkout.
        let mut stranger = req("rh1");
        stranger.instance_id = "inst-other".into();
        assert_eq!(
            rehydrate_retained_lease_at(&fx.layout, &fx.base, &record, &stranger).await.unwrap_err().code,
            PoolErrorCode::InvalidBinding
        );

        let successor = LeaseRequest { run_id: "run-rh1b".into(), execution_key: "exec-rh1b".into(), ..req("rh1") };
        let woken = rehydrate_retained_lease_at(&fx.layout, &fx.base, &record, &successor).await.unwrap();
        assert_eq!(woken.worktree_path, tree, "the session wakes at the path its transcript names");
        assert_eq!(fx.slot_state(&slot), SlotState::Starting);
        fx.claim(&successor, &woken).await;
        let peer_binding = retained_binding_for_session_at(&fx.layout, "rh-peer").await.unwrap();
        let peer_reborn = LeaseRequest { run_id: "peer-reborn".into(), execution_key: "peer-reborn-exec".into(), ..peer };
        let peer_lease = fx.rebind(&peer_binding.authority, &peer_reborn).await.unwrap();
        fx.claim(&peer_reborn, &peer_lease).await;
        assert_eq!(peer_lease.worktree_path, tree, "all sessions recover the same shared directory");
        assert_eq!(current_branch(&tree), "feat/rest");
        assert_eq!(std::fs::read_to_string(tree.join("landed.txt")).unwrap().replace("\r\n", "\n"), "committed\n");
        assert_eq!(std::fs::read_to_string(tree.join("draft.txt")).unwrap().replace("\r\n", "\n"), "uncommitted\n");
        let status = git(&tree, &["status", "--porcelain"], GIT_LOCAL_TIMEOUT).await.unwrap();
        assert!(status.contains("?? draft.txt"), "the dirty tree is uncommitted again, not a snapshot commit");
        assert!(rehydrate_record_for_session_at(&fx.layout, "rh1").await.unwrap().is_none());
    }

    fn replacement_for(record: &RehydrateRecord) -> LeaseRequest {
        LeaseRequest {
            session_key: record.session_key.clone(),
            instance_id: record.instance_id.clone(),
            run_id: format!("{}-reborn", record.run_id),
            execution_key: format!("{}-reborn", record.execution_key),
        }
    }

    /// A resting session on `feat/lost` with one unpushed commit.
    async fn resting_session_with_commit(
        layout: &RepoPoolLayout,
        base: &Path,
        identity_url: &str,
        session: &str,
    ) -> (LeaseResult, String) {
        let lease = lease_available_or_create_at(layout, base, identity_url, &req(session))
            .await
            .unwrap();
        let tree = lease.worktree_path.clone();
        commit_unpushed_work(&tree, "feat/lost");
        let head = git_cmd()
            .args(["-C", tree.to_str().unwrap(), "rev-parse", "HEAD"])
            .output()
            .unwrap();
        mark_retained_at(layout, &req(session)).await.unwrap();
        (
            lease,
            String::from_utf8(head.stdout).unwrap().trim().to_string(),
        )
    }

    fn current_branch(tree: &Path) -> String {
        let out = git_cmd()
            .args([
                "-C",
                tree.to_str().unwrap(),
                "symbolic-ref",
                "--short",
                "HEAD",
            ])
            .output()
            .unwrap();
        String::from_utf8(out.stdout).unwrap().trim().to_string()
    }

    #[tokio::test]
    async fn a_retained_checkout_deleted_outside_the_pool_is_reborn_in_place() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/lost-deleted");
        let (lease, head) = fx.resting_with_commit("ld1").await;
        let tree = lease.worktree_path.clone();
        std::fs::remove_dir_all(&tree).unwrap();

        assert!(record_lost_retained_checkout_at(&fx.layout, &fx.base, "ld1").await.unwrap());
        let record = rehydrate_record_for_session_at(&fx.layout, "ld1")
            .await
            .unwrap()
            .expect("the lost session is recorded");
        assert_eq!(record.slot_id, lease.slot_id.as_str());
        assert_eq!(record.head_oid, head, "git's worktree entry names its HEAD");
        assert_eq!(record.branch.as_deref(), Some("feat/lost"));
        assert!(!record.dirty_snapshot);

        rehydrate_at_original_path(&fx.layout, &fx.base, &record, &tree).await;
        assert_eq!(std::fs::read_to_string(tree.join("landed.txt")).unwrap().replace("\r\n", "\n"), "committed\n");
        verify_pool_worktree_ownership(&fx.layout, &fx.base, &tree, &lease.slot_id)
            .await
            .expect("the recreated tree is a locked pool worktree again");
        assert!(!record_lost_retained_checkout_at(&fx.layout, &fx.base, "ld1").await.unwrap());
    }

    #[tokio::test]
    async fn a_retained_checkout_left_as_residue_is_reborn_in_place() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/lost-residue");
        let (lease, head) = fx.resting_with_commit("lr1").await;
        let tree = lease.worktree_path.clone();
        // A half-finished delete: the link to git is gone, files remain.
        std::fs::remove_file(tree.join(".git")).unwrap();
        std::fs::write(tree.join("stray.txt"), "residue\n").unwrap();

        assert!(record_lost_retained_checkout_at(&fx.layout, &fx.base, "lr1").await.unwrap());
        assert!(!tree.exists(), "residue is cleared for the recreated tree");
        let record = rehydrate_record_for_session_at(&fx.layout, "lr1").await.unwrap().unwrap();
        assert_eq!(record.head_oid, head);
        rehydrate_at_original_path(&fx.layout, &fx.base, &record, &tree).await;
        assert!(tree.join("landed.txt").is_file());
    }

    /// `git worktree remove --force` with a process still writing into the
    /// tree deletes git's admin directory, stops on the files, and fails. The
    /// tree then has nothing left to relock, so eviction finishes the delete.
    #[tokio::test]
    async fn an_eviction_git_unregistered_but_could_not_finish_completes_and_its_session_wakes() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/evict-half-removed");
        let (lease, head) = fx.resting_with_commit("eh1").await;
        let tree = lease.worktree_path.clone();
        let slot = lease.slot_id.as_str().to_string();
        let admin = read_linked_worktree_admin_pointer(&tree).unwrap();

        TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE.with(|c| c.set(true));
        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        TEST_UNREGISTER_THEN_FAIL_WORKTREE_REMOVE.with(|c| c.set(false));
        assert!(!admin.exists(), "the failpoint dropped git's registration");
        assert_evicted_tree(&outcome, &slot, &tree);
        let manifest = fx.manifest();
        assert!(!manifest.slots.contains_key(&slot));
        assert!(manifest.bindings.iter().all(|b| b.session_key != "eh1"));

        // The wake, in the daemon's order: nothing lost to record, no binding
        // to rebind, and the eviction's record rebuilds the checkout.
        assert!(!record_lost_retained_checkout_at(&fx.layout, &fx.base, "eh1").await.unwrap());
        assert!(retained_binding_for_session_at(&fx.layout, "eh1").await.is_err());
        let record = rehydrate_record_for_session_at(&fx.layout, "eh1")
            .await
            .unwrap()
            .expect("the evicted session is recorded");
        assert_eq!(record.head_oid, head);
        rehydrate_at_original_path(&fx.layout, &fx.base, &record, &tree).await;
    }

    /// What an older daemon left behind after that failure: the eviction's
    /// record, a bound slot, and a tree whose `.git` names a dropped admin dir.
    #[tokio::test]
    async fn a_bound_tree_git_unregistered_wakes_from_its_eviction_record() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/half-removed-wake");
        let (lease, head) = fx.resting_with_commit("hw1").await;
        let tree = lease.worktree_path.clone();
        let manifest = fx.manifest();
        let binding = manifest.bindings.iter().find(|b| b.session_key == "hw1").cloned().unwrap();
        let slot = manifest.slots.get(lease.slot_id.as_str()).unwrap();
        let record = capture_rehydrate_record(&tree, &binding, slot, SnapshotOutcome::default()).await.unwrap();
        std::fs::remove_dir_all(read_linked_worktree_admin_pointer(&tree).unwrap()).unwrap();
        std::fs::write(tree.join("stray.txt"), "residue\n").unwrap();

        // Nothing says these files were preserved: they are kept, loudly.
        assert_eq!(
            record_lost_retained_checkout_at(&fx.layout, &fx.base, "hw1").await.unwrap_err().code,
            PoolErrorCode::WorktreeCleanupFailed
        );
        assert!(tree.join("stray.txt").is_file());

        save_rehydrate_records(&fx.layout, &[record]).unwrap();
        assert!(record_lost_retained_checkout_at(&fx.layout, &fx.base, "hw1").await.unwrap());
        assert!(!tree.exists(), "the half-removed tree is cleared");
        let record = rehydrate_record_for_session_at(&fx.layout, "hw1")
            .await
            .unwrap()
            .expect("the eviction's record is kept, not replaced");
        assert_eq!(record.head_oid, head);
        rehydrate_at_original_path(&fx.layout, &fx.base, &record, &tree).await;
    }

    #[tokio::test]
    async fn one_slot_that_cannot_be_evicted_does_not_stop_the_sweep() {
        require_git!();
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/evict-one-fails");
        let mut leases = Vec::new();
        for session in ["ef1", "ef2"] {
            let lease = fx.lease(session).await;
            fx.retain(session).await;
            leases.push(lease);
        }
        let (stuck, free) = (&leases[0], &leases[1]);
        let stuck_arg = stuck.worktree_path.display().to_string();
        run_git(&fx.base, &["worktree", "unlock", &stuck_arg]);
        run_git(&fx.base, &["worktree", "lock", "--reason", "someone else", &stuck_arg]);

        let outcome = fx.reclaim(&PoolLiveness::default(), 8).await;
        assert_evicted_tree(&outcome, free.slot_id.as_str(), &free.worktree_path);
        assert!(stuck.worktree_path.join(".git").is_file());
        let manifest = fx.manifest();
        assert!(manifest.bindings.iter().any(|b| b.session_key == "ef1"));
        assert!(!manifest.slots.contains_key(free.slot_id.as_str()));
        let records = load_rehydrate_records(&fx.layout).unwrap();
        assert!(records.iter().all(|r| r.session_key != "ef1"), "the kept session wakes in its tree, not from a record");
        assert!(records.iter().any(|r| r.session_key == "ef2"));
    }

    #[tokio::test]
    async fn the_sweep_records_a_lost_retained_checkout_instead_of_forgetting_it() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/lost-sweep");
        let (lease, head) = fx.resting_with_commit("ls1").await;
        let slot = lease.slot_id.as_str().to_string();
        assert_missing_checkout_pruned(&fx.pools, &lease.worktree_path, &slot).await;
        let record = rehydrate_record_for_session_at(&fx.layout, "ls1")
            .await
            .unwrap()
            .expect("the sweep keeps the session wakeable");
        assert_eq!(record.slot_id, slot);
        assert_eq!(record.head_oid, head);
    }

    #[test]
    fn a_lost_checkout_is_found_by_its_pool_lock_or_its_path() {
        let porcelain = "worktree /repo\nHEAD 1111111111111111111111111111111111111111\nbranch refs/heads/main\n\n\
worktree /pools/a\nHEAD 2222222222222222222222222222222222222222\nbranch refs/heads/feat/x\nlocked xmatrix-pool:k/a\nprunable gitdir file points to non-existent location\n\n\
worktree /pools/b\nHEAD 3333333333333333333333333333333333333333\ndetached\n";
        assert_eq!(
            parse_lost_checkout_head(porcelain, "xmatrix-pool:k/a", Path::new("/elsewhere")),
            Some(LostCheckoutHead {
                head_oid: "2".repeat(40),
                branch: Some("feat/x".into()),
            })
        );
        assert_eq!(
            parse_lost_checkout_head(porcelain, "xmatrix-pool:k/b", Path::new("/pools/b")),
            Some(LostCheckoutHead {
                head_oid: "3".repeat(40),
                branch: None,
            })
        );
        assert_eq!(
            parse_lost_checkout_head(porcelain, "xmatrix-pool:k/c", Path::new("/pools/c")),
            None
        );
    }

    #[tokio::test]
    async fn new_repo_lease_discards_available_slot_missing_git_file() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/missing-git");
        let first = fx.lease("mg1").await;
        fx.return_abandoned("mg1").await;
        let leftover = first.worktree_path.clone();
        std::fs::remove_file(leftover.join(".git")).unwrap();

        let second = fx.lease("mg2").await;
        assert_ne!(first.slot_id.as_str(), second.slot_id.as_str());
        assert!(second.worktree_path.join(".git").is_file());
        assert!(!leftover.exists(), "managed leftover slot directory must be removed");
        let manifest = fx.manifest();
        assert!(!manifest.slots.contains_key(first.slot_id.as_str()), "broken idle slot must be dropped from the pool manifest");
        assert!(manifest.slots.contains_key(second.slot_id.as_str()));
    }

    #[tokio::test]
    async fn new_repo_lease_records_a_lost_retained_slot_before_clearing_it() {
        require_git!();
        // The retained session is cold, so its broken tree is fair game.
        let _floors = NoIdleFloors::enter();
        let fx = PoolFixture::new("https://github.com/acme/missing-git-retained");
        let first = fx.lease("mr1").await;
        fx.retain("mr1").await;
        let leftover = first.worktree_path.clone();
        std::fs::remove_file(leftover.join(".git")).unwrap();

        let expected = authority_for(&req("mr1"), &first.slot_id);
        assert_eq!(
            fx.rebind(&expected, &req_for("mr1", "mr1b")).await.unwrap_err().code,
            PoolErrorCode::WorktreeMissing
        );
        assert_eq!(
            fx.slot_state(first.slot_id.as_str()),
            SlotState::Retained,
            "exact reborn must fail closed without deleting the missing tree"
        );

        let second = fx.lease("mr2").await;
        assert_ne!(first.slot_id.as_str(), second.slot_id.as_str());
        assert!(second.worktree_path.join(".git").is_file());
        assert!(!leftover.exists());
        let manifest = fx.manifest();
        assert!(!manifest.slots.contains_key(first.slot_id.as_str()));
        assert!(manifest.slots.contains_key(second.slot_id.as_str()));
        // The resting session can still wake: its checkout was recorded first.
        let record = rehydrate_record_for_session_at(&fx.layout, "mr1")
            .await
            .unwrap()
            .expect("the lost session is recorded for rehydrate");
        assert_eq!(record.slot_id, first.slot_id.as_str());
        let woken = rehydrate_retained_lease_at(&fx.layout, &fx.base, &record, &replacement_for(&record))
            .await
            .unwrap();
        assert_eq!(woken.worktree_path, leftover);
    }

    #[test]
    fn ls_remote_symref_names_the_default_branch_and_its_tip() {
        let oid = "0123456789abcdef0123456789abcdef01234567";
        assert_eq!(
            parse_ls_remote_head(&format!("ref: refs/heads/main\tHEAD\n{oid}\tHEAD\n")),
            Some(("main".to_string(), oid.to_string()))
        );
        assert_eq!(
            parse_ls_remote_head(&format!("ref: refs/heads/release/1.2  HEAD\n{oid}\tHEAD\n"))
                .map(|(branch, _)| branch),
            Some("release/1.2".to_string())
        );
        // Detached remote HEAD, a symref without a tip, and unsafe names name nothing.
        assert_eq!(parse_ls_remote_head(&format!("{oid}\tHEAD\n")), None);
        assert_eq!(parse_ls_remote_head("ref: refs/heads/main\tHEAD\n"), None);
        assert_eq!(
            parse_ls_remote_head(&format!("ref: refs/heads/../../etc/passwd\tHEAD\n{oid}\tHEAD\n")),
            None
        );
    }

    fn commit_on_remote(remote: &Path, parent: &str, message: &str) -> String {
        let out = git_cmd()
            .arg("-C")
            .arg(remote)
            .args(["-c", "user.name=Test", "-c", "user.email=t@t", "commit-tree",
                &format!("{parent}^{{tree}}"), "-p", parent, "-m", message])
            .output()
            .unwrap();
        assert!(out.status.success());
        String::from_utf8_lossy(&out.stdout).trim().to_string()
    }

    fn rev(path: &Path, reference: &str) -> String {
        let out = git_cmd().arg("-C").arg(path).args(["rev-parse", reference]).output().unwrap();
        assert!(out.status.success(), "rev-parse {reference}");
        String::from_utf8_lossy(&out.stdout).trim().to_string()
    }

    #[tokio::test]
    async fn every_lease_confirms_origin_again() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/fetch-confirm.git");
        let _ = take_required_fetch_perform_count(&fx.base);
        let first = fx.lease("fs1").await;
        // Merged right after the first lease: the very next lease must see it.
        let merged = commit_on_remote(fx.remote(), "main", "merged");
        run_git(fx.remote(), &["update-ref", "refs/heads/main", &merged]);
        let second = fx.lease("fs2").await;
        assert_eq!(take_required_fetch_perform_count(&fx.base), 2, "each lease asks origin");
        assert_eq!(rev(&second.worktree_path, "HEAD"), merged);
        assert_ne!(rev(&first.worktree_path, "HEAD"), merged);
    }

    /// Origin renames its default branch from `main` to `trunk`; the checkout
    /// still notes `origin/HEAD -> origin/main`.
    #[tokio::test]
    async fn lease_follows_origin_default_branch_switch() {
        require_git!();
        // (old branch deleted, stale origin/trunk already known)
        for (delete_old, stale_new) in [(false, false), (true, false), (false, true)] {
            let fx = PoolFixture::new("https://github.com/acme/default-switch.git");
            let first = rev(fx.remote(), "main");
            if stale_new {
                run_git(fx.remote(), &["update-ref", "refs/heads/trunk", &first]);
                run_git(&fx.base, &["fetch", "-q", "origin", "+refs/heads/trunk:refs/remotes/origin/trunk"]);
            }
            let trunk = commit_on_remote(fx.remote(), &first, "trunk tip");
            run_git(fx.remote(), &["update-ref", "refs/heads/trunk", &trunk]);
            let main_tip = commit_on_remote(fx.remote(), &first, "main moved on");
            run_git(fx.remote(), &["update-ref", "refs/heads/main", &main_tip]);
            run_git(fx.remote(), &["symbolic-ref", "HEAD", "refs/heads/trunk"]);
            if delete_old {
                run_git(fx.remote(), &["update-ref", "-d", "refs/heads/main"]);
            }
            assert_eq!(rev(&fx.base, "origin/HEAD"), first, "local note is stale");
            let lease = fx.try_lease(&req("ds1"))
                .await
                .unwrap_or_else(|error| panic!("delete_old={delete_old} stale_new={stale_new}: {error}"));
            assert_eq!(lease.base_ref, "origin/trunk");
            assert_eq!(rev(&lease.worktree_path, "HEAD"), trunk);
            assert_eq!(rev(&fx.base, "origin/HEAD"), trunk, "local note follows origin");
        }
    }

    #[tokio::test]
    async fn origin_without_a_default_branch_fails_without_a_stale_base() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/no-default.git");
        // Origin's HEAD names a branch that does not exist; origin/main is still cached locally.
        run_git(fx.remote(), &["symbolic-ref", "HEAD", "refs/heads/gone"]);
        let error = fx.lease_err(&req("nd1")).await;
        assert_eq!(error.code, PoolErrorCode::BaseRefUnresolved, "{error}");
    }

    #[tokio::test]
    async fn concurrent_required_fetches_single_flight() {
        require_git!();
        let (base, _remote) = setup_base_with_local_fetch("https://github.com/acme/fetch-join.git");
        let _ = take_required_fetch_perform_count(&base);
        let (a, b) = tokio::join!(required_fetch_and_resolve(&base), required_fetch_and_resolve(&base));
        let (a, b) = (a.expect("left fetch"), b.expect("right fetch"));
        assert_eq!(a.oid, b.oid);
        assert_eq!(a.base_ref, b.base_ref);
        assert_eq!(take_required_fetch_perform_count(&base), 1, "two waiters must share one origin fetch");
    }

    #[test]
    fn git_failures_are_classified_without_raw_stderr() {
        for (stderr, expected) in [
            ("fatal: pack has 51 unresolved deltas\nfatal: fetch-pack: invalid index-pack output", GitRunError::MissingDeltaBase),
            ("fatal: pack has 1 unresolved delta", GitRunError::MissingDeltaBase),
            ("fatal: unresolved deltas left after unpacking\nfatal: unpack-objects failed", GitRunError::MissingDeltaBase),
            ("fatal: fetch-pack: invalid index-pack output", GitRunError::Failed),
            ("fatal: Unable to create '/repo/.git/refs/remotes/origin/main.lock': File exists.", GitRunError::Lock),
            ("error: cannot lock ref 'refs/remotes/origin/main'", GitRunError::Lock),
            ("fatal: Authentication failed for 'https://github.com/acme/repo.git/'", GitRunError::Auth),
            ("fatal: could not read Username for 'https://github.com': terminal prompts disabled", GitRunError::Auth),
            ("fatal: unable to access 'https://github.com/acme/repo.git/': The requested URL returned error: 403", GitRunError::Auth),
            ("git@github.com: Permission denied (publickey).", GitRunError::Auth),
            ("fatal: unable to access 'https://github.com/acme/repo.git/': Could not resolve host", GitRunError::Network),
            ("fatal: unable to access 'https://github.com/acme/repo.git/': Failed to connect to github.com port 443 after 75003 ms: Couldn't connect to server", GitRunError::Network),
            ("error: RPC failed; curl 56 GnuTLS recv error (-54): Error in the pull function.\nfatal: early EOF", GitRunError::Network),
            ("fatal: unable to access 'https://github.com/acme/repo.git/': OpenSSL SSL_read: SSL_ERROR_SYSCALL, errno 54", GitRunError::Network),
            ("error: unable to create file src/very/deep/path.rs: Filename too long", GitRunError::PathTooLong),
            ("fatal: unable to create '/pool/slots/abc/.git': No space left on device", GitRunError::DiskFull),
            ("fatal: could not create leading directories of '/pool/slots/abc': Permission denied", GitRunError::PermissionDenied),
            ("fatal: '/pool/slots/abc' already exists", GitRunError::PathExists),
            ("fatal: '/pool/slots/abc' is a missing but already registered worktree;\nuse 'add -f' to override, or 'prune' or 'remove' to clear", GitRunError::PathExists),
            ("fatal: invalid reference: origin/main", GitRunError::RefUnresolved),
            ("remote: Repository not found.\nfatal: repository 'https://github.com/acme/gone.git/' not found", GitRunError::NotFound),
            ("fatal: unable to access 'https://github.com/acme/gone.git/': The requested URL returned error: 404", GitRunError::NotFound),
        ] {
            assert_eq!(classify_git_failure(stderr), expected, "{stderr}");
        }
        assert_eq!(GitRunError::PathTooLong.as_str(), "path too long");
        assert_eq!(GitRunError::Failed.as_str(), "git command failed");
    }

    #[test]
    fn a_refused_space_credential_is_a_repository_access_failure() {
        for error in [GitRunError::Auth, GitRunError::NotFound] {
            let refused = required_fetch_error(error.into(), true);
            assert_eq!(refused.code, PoolErrorCode::FetchRequiredFailed);
            assert!(
                refused.to_string().starts_with("fetch_required_failed: repository_access_unavailable: "),
                "{refused}"
            );
            // The host's own login refusing is not the Space connection's answer.
            assert!(!required_fetch_error(error.into(), false).to_string().contains("repository_access_unavailable"));
        }
        assert!(!required_fetch_error(GitRunError::Network.into(), true).to_string().contains("repository_access_unavailable"));
    }

    #[tokio::test]
    async fn rejected_fetch_preserves_git_stderr() {
        require_git!();
        let (base, _remote) = setup_base_with_local_fetch("https://github.com/acme/rejected-fetch");
        run_git(&base, &["-c", "user.email=t@t", "-c", "user.name=t", "commit", "--allow-empty", "-qm", "local-only"]);
        run_git(&base, &["update-ref", "refs/remotes/origin/main", "HEAD"]);
        // Deliberately request an unforced fetch to keep real-Git diagnostic coverage.
        let failure = git(&base, &["fetch", "--no-tags", "origin",
            "refs/heads/main:refs/remotes/origin/main"], GIT_FETCH_TIMEOUT).await.unwrap_err();
        let error = required_fetch_error(failure, false);
        assert_eq!(error.code, PoolErrorCode::FetchRequiredFailed);
        assert!(error.message.contains("[rejected]"), "{error}");
        assert!(error.message.contains("non-fast-forward"), "{error}");
        assert!(!error.message.contains("git command failed"), "{error}");
    }

    #[tokio::test]
    async fn lease_follows_rewritten_origin_without_changing_local_work() {
        require_git!();
        for unrelated in [false, true] {
            let fx = PoolFixture::new("https://github.com/acme/rewritten-origin");
            let original = rev(&fx.base, "HEAD");
            let active = fx.lease("active").await;
            let original_content = std::fs::read_to_string(active.worktree_path.join("README.md")).unwrap();
            std::fs::write(active.worktree_path.join("README.md"), "active work\n").unwrap();
            run_git(&fx.base, &["commit", "--allow-empty", "-qm", "local-only"]);
            let local = rev(&fx.base, "HEAD");
            run_git(&fx.base, &["update-ref", "refs/remotes/origin/main", &local]);
            std::fs::write(fx.base.join("README.md"), "local work\n").unwrap();
            let target = if unrelated {
                git(fx.remote(), &["-c", "user.name=Test", "-c", "user.email=t@t",
                    "commit-tree", "main^{tree}", "-m", "replacement root"], GIT_LOCAL_TIMEOUT)
                    .await.unwrap()
            } else { original.clone() };
            run_git(fx.remote(), &["update-ref", "refs/heads/main", &target]);
            let fresh = fx.lease("fresh").await;
            for (path, reference, expected) in [
                (fx.base.path(), "origin/main", &target), (fx.base.path(), "HEAD", &local),
                (active.worktree_path.as_path(), "HEAD", &original),
                (fresh.worktree_path.as_path(), "HEAD", &target),
            ] {
                assert_eq!(rev(path, reference), *expected);
            }
            assert_eq!(std::fs::read_to_string(fx.base.join("README.md")).unwrap(), "local work\n");
            assert_eq!(std::fs::read_to_string(active.worktree_path.join("README.md")).unwrap(), "active work\n");
            assert_eq!(std::fs::read_to_string(fresh.worktree_path.join("README.md")).unwrap(), original_content);
        }
    }

    #[test]
    fn stderr_redacts_every_secret_without_losing_later_failure_lines() {
        let raw = "From https://u:first@github.com/a/b?token=second\nremote: https://u:third@github.com/c/d\nfatal: password=fourth token=fifth ghp_sixth\n ! [rejected] main -> origin/main (non-fast-forward)";
        let error = required_fetch_error(GitCommandError::new(GitRunError::Failed, raw), false);
        for secret in ["first", "second", "third", "fourth", "fifth", "ghp_sixth"] {
            assert!(!error.message.contains(secret), "{error}");
        }
        assert!(error.message.contains("non-fast-forward"), "{error}");
    }

    #[tokio::test]
    async fn worktree_add_failure_reports_git_classification() {
        require_git!();
        let base = unique_temp("wt-add-classified");
        std::fs::create_dir_all(&base).unwrap();
        xmatrix_test_support::git::init_repo_with_commit(&base);
        let fetched = ResolvedBase {
            base_ref: "main".to_string(),
            oid: rev(&base, "HEAD"),
            confirmed_at: now_rfc3339(),
            history_rewritten: None,
        };
        // Occupy the target path with a plain directory so `git worktree add` refuses it.
        let occupied = base.join("occupied");
        std::fs::create_dir_all(occupied.join("something")).unwrap();
        let err = create_linked_slot_required_fetch(&base, &occupied, &fetched)
            .await
            .expect_err("worktree add into an occupied path must fail");
        assert_eq!(err.code, PoolErrorCode::WorktreeCreateFailed);
        assert!(err.message.contains("already exists"), "{err}");
        assert!(err.message.contains("fatal:"), "{err}");
    }

    #[tokio::test]
    async fn lease_pins_base_and_ignores_later_workspace_checkout() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/pin-base");
        let (workspace, _workspace_remote) = setup_base_with_local_fetch(fx.identity_url);
        // Distinct HEAD so a workspace-local fetch cannot be checked out in
        // the pinned parent's object store.
        std::fs::write(workspace.join("README.md"), "workspace-distinct\n").unwrap();
        run_git(&workspace, &["add", "README.md"]);
        run_git(&workspace, &["commit", "--quiet", "-m", "workspace diverge"]);
        let first = fx.lease("pin1").await;
        fx.return_abandoned("pin1").await;

        let second = lease_available_or_create_at(&fx.layout, &workspace, fx.identity_url, &req("pin2"))
            .await
            .unwrap();
        assert_eq!(first.slot_id.as_str(), second.slot_id.as_str());
        assert_pool_tree_owned(&fx.layout, &fx.base, &second).await;
        let pinned = PathBuf::from(fx.manifest().base_repo_path.expect("pin recorded"));
        assert!(paths_equal_platform(
            &canonicalize_pool_base_path(&pinned).unwrap(),
            &canonicalize_pool_base_path(&fx.base).unwrap()
        ));
    }

    #[tokio::test]
    async fn new_lease_discards_idle_foreign_parent_slot() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/foreign-parent");
        let (other_base, _other_remote) = setup_base_with_local_fetch(fx.identity_url);
        let first = fx.lease("fp1").await;
        fx.return_abandoned("fp1").await;
        let path = first.worktree_path.clone();
        replace_with_foreign_worktree(&fx.base, &other_base, &path).await;

        let second = fx.lease("fp2").await;
        assert_ne!(first.slot_id.as_str(), second.slot_id.as_str());
        assert_pool_tree_owned(&fx.layout, &fx.base, &second).await;
        assert!(!fx.manifest().slots.contains_key(first.slot_id.as_str()));
        assert!(!path.exists() || !path.join(".git").is_file(), "foreign-parent leftover must be detached");
    }

    #[tokio::test]
    async fn quarantined_verify_failed_slot_is_readmitted_when_parent_matches() {
        require_git!();
        let fx = PoolFixture::new("https://github.com/acme/readmit");
        let first = fx.lease("ra1").await;
        fx.return_abandoned("ra1").await;
        fx.update_manifest(|manifest| {
            let slot = manifest.slots.get_mut(first.slot_id.as_str()).unwrap();
            slot.state = SlotState::Quarantined;
            slot.quarantine_code = Some(PoolErrorCode::VerifyFailed);
        });

        let second = fx.lease("ra2").await;
        assert_eq!(first.slot_id.as_str(), second.slot_id.as_str());
        let manifest = fx.manifest();
        let slot = manifest.slots.get(first.slot_id.as_str()).unwrap();
        assert_eq!(slot.state, SlotState::Starting);
        assert_eq!(slot.quarantine_code, None);
    }

    /// A reborn whose Hub carried no pool authority must still find the exact
    /// slot this machine retained for its session -- the only cwd its harness
    /// session can resume in -- and must fail, not fall back, when that slot
    /// cannot be reborn.
    #[tokio::test]
    async fn unissued_reborn_finds_the_session_retained_slot_or_fails_closed() {
        require_git!();
        let identity_url = "https://github.com/acme/unissued";
        let identity = canonical_repo_identity(identity_url).unwrap();
        let key = repo_key_id(&identity);
        let pools = unique_temp("ur");
        // A machine that never pooled this repo keeps the historical path.
        assert!(retained_binding_for_unissued_reborn_at(&pools, &key, "ur1").await.unwrap().is_none());
        assert!(
            std::fs::read_dir(&pools).unwrap().next().is_none(),
            "the lookup must not create a pool for an unpooled repo"
        );

        let (base, _remote) = setup_base_with_local_fetch(identity_url);
        let layout = layout_for(identity_url, &pools);
        let fx = PoolFixture { identity_url, base, _remote, pools, layout };
        let lease = fx.lease("ur1").await;
        fx.claim(&req("ur1"), &lease).await;
        // A session this machine never bound is not this reborn's business.
        assert!(retained_binding_for_unissued_reborn_at(&fx.pools, &key, "someone-else").await.unwrap().is_none());
        // Bound but still leased (the predecessor has not stopped): fail closed.
        assert_eq!(
            retained_binding_for_unissued_reborn_at(&fx.pools, &key, "ur1").await.unwrap_err().code,
            PoolErrorCode::InvalidBinding
        );

        fx.retain("ur1").await;
        let retained = retained_binding_for_unissued_reborn_at(&fx.pools, &key, "ur1")
            .await
            .unwrap()
            .expect("the retained slot for this session");
        assert_eq!(retained.authority.slot_id, lease.slot_id.as_str());
        assert_eq!(retained.authority.instance_id, "inst-ur1");
        assert_eq!(retained.canonical_repo_identity, identity.as_str());
        // The authority it yields leases back the exact same directory.
        let reborn = LeaseRequest { run_id: "run-ur1-reborn".into(), execution_key: "exec-ur1-reborn".into(), ..req("ur1") };
        let rebound = fx.rebind(&retained.authority, &reborn).await.unwrap();
        assert_eq!(rebound.worktree_path, lease.worktree_path);
        fx.retain_req(&reborn).await;

        // The retained directory is gone: still this session's slot, which
        // the reborn recreates in place.
        std::fs::remove_dir_all(&lease.worktree_path).unwrap();
        let lost = retained_binding_for_unissued_reborn_at(&fx.pools, &key, "ur1")
            .await
            .unwrap()
            .expect("a lost retained slot still answers");
        assert_eq!(lost.authority.slot_id, lease.slot_id.as_str());
        // Once recorded for rehydrate, the record answers instead.
        assert!(record_lost_retained_checkout_at(&fx.layout, &fx.base, "ur1").await.unwrap());
        let recorded = retained_binding_for_unissued_reborn_at(&fx.pools, &key, "ur1")
            .await
            .unwrap()
            .expect("a recorded session still answers");
        assert_eq!(recorded.authority.slot_id, lease.slot_id.as_str());
        assert_eq!(recorded.authority.instance_id, "inst-ur1");
    }

    include!("repo_pool_handoff_tests.rs");
    include!("repo_pool_checkout_tests.rs");
}
