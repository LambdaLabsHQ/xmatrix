    #[tokio::test]
    async fn an_agent_checkout_is_held_retained_and_taken_back_by_its_session() {
        if !git_available() {
            return;
        }
        let identity_url = "https://github.com/acme/checkout.git";
        let (base, _remote) = setup_base_with_local_fetch(identity_url);
        let pools = unique_temp("co");
        let layout = layout_for(identity_url, &pools);

        let first = checkout_for_session_at(&layout, &base, identity_url, &req("co1"))
            .await
            .unwrap();
        assert_eq!(first.outcome, CheckoutOutcome::Created);
        let manifest = load_manifest_at(layout.pool_root()).unwrap().unwrap();
        assert_eq!(manifest.slots.get(first.slot_id.as_str()).unwrap().state, SlotState::Leased);

        // Asking again answers with the slot the Run already holds.
        let again = checkout_for_session_at(&layout, &base, identity_url, &req("co1"))
            .await
            .unwrap();
        assert_eq!(again.outcome, CheckoutOutcome::Held);
        assert_eq!(again.worktree_path, first.worktree_path);

        // A live session claims its checkout although it is neither a launch
        // slot nor a cwd.
        let live = PoolLiveness {
            sessions: ["co1".to_string()].into_iter().collect(),
            ..PoolLiveness::default()
        };
        assert!(live.claims_in(&manifest, first.slot_id.as_str(), &first.worktree_path));
        assert!(!PoolLiveness::default().claims_in(&manifest, first.slot_id.as_str(), &first.worktree_path));

        let found = bindings_where_at(&pools, |held| held.session_key == "co1").await;
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].1.slot_id, first.slot_id.as_str());
        assert!(bindings_where_at(&pools, |held| held.session_key == "other").await.is_empty());

        // Natural exit retains; the session's next Run takes the same tree back.
        assert!(retain_exited_at(&layout, &req("co1")).await.unwrap());
        let next = LeaseRequest {
            session_key: "co1".into(),
            instance_id: "inst-co1".into(),
            run_id: "run-co1-b".into(),
            execution_key: "exec-co1-b".into(),
        };
        let reborn = checkout_for_session_at(&layout, &base, identity_url, &next).await.unwrap();
        assert_eq!(reborn.outcome, CheckoutOutcome::Reborn);
        assert_eq!(reborn.worktree_path, first.worktree_path);
        let manifest = load_manifest_at(layout.pool_root()).unwrap().unwrap();
        assert_eq!(manifest.slots.get(first.slot_id.as_str()).unwrap().state, SlotState::Leased);
        assert_eq!(manifest.bindings.len(), 1);
        assert_eq!(manifest.bindings[0].run_id, "run-co1-b");

        // Another session gets its own tree.
        let other = checkout_for_session_at(&layout, &base, identity_url, &req("co2"))
            .await
            .unwrap();
        assert_ne!(other.worktree_path, first.worktree_path);
    }

    #[tokio::test]
    async fn bindings_where_skips_unrelated_busy_pool_without_blocking() {
        if !git_available() {
            return;
        }
        let pools = unique_temp("co-busy");
        let repo_a = "https://github.com/acme/busy-a.git";
        let repo_b = "https://github.com/acme/free-b.git";
        let (base_a, _remote_a) = setup_base_with_local_fetch(repo_a);
        let (base_b, _remote_b) = setup_base_with_local_fetch(repo_b);
        let layout_a = layout_for(repo_a, &pools);
        let layout_b = layout_for(repo_b, &pools);

        let _lease_a = checkout_for_session_at(&layout_a, &base_a, repo_a, &req("sess-a"))
            .await
            .unwrap();
        let lease_b = checkout_for_session_at(&layout_b, &base_b, repo_b, &req("sess-b"))
            .await
            .unwrap();

        // Hold Pool A's lock while scanning for Pool B's binding.
        let _busy_guard = acquire_pool_guard(&layout_a).await.unwrap();
        let found = tokio::time::timeout(
            Duration::from_secs(2),
            bindings_where_at(&pools, |held| held.session_key == "sess-b"),
        )
        .await
        .expect("bindings_where_at must not block on an unrelated busy pool");
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].1.slot_id, lease_b.slot_id.as_str());
    }
