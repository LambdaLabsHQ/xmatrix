use super::*;

const TEST_RUN_ID: &str = "run:unix-handoff";
const TEST_EXECUTION_KEY: &str = "execution:unix-handoff";

struct UnixHandoffFixture {
    root: PathBuf,
    registry: DaemonRunRegistry,
    old_pid: u32,
    candidate_pid: u32,
    candidate: Option<std::process::Child>,
    status_path: PathBuf,
    cleanup: Vec<process_tree::ProcessTreeGuard>,
}

fn spawn_sleep_process() -> std::process::Child {
    let mut cmd = std::process::Command::new("sleep");
    cmd.arg("120")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut cmd);
    cmd.spawn().unwrap()
}

fn status_marker(pid: u32, phase: &str, ready: Option<u64>) -> DaemonRunStatusMarker {
    serde_json::from_value(serde_json::json!({
        "pid": pid,
        "phase": phase,
        "completed": phase == "wrapper_startup_failed",
        "delivered": false,
        "updatedAtMillis": unix_millis_now(),
        "wrapperVersion": xmatrix_cli_core::version::current(),
        "wrapperReadyAtMillis": ready,
    }))
    .unwrap()
}

fn single_run_handoff_registry(
    run_id: &str,
    execution_key: &str,
    status_path: &std::path::Path,
    old_proc: Option<std::process::Child>,
    old_pid: u32,
) -> DaemonRunRegistry {
    let mut managed = daemon_run_child_from_persisted(
        PersistedDaemonRun {
            pid: old_pid,
            run_id: Some(run_id.into()),
            execution_key: Some(execution_key.into()),
            status_file_path: Some(status_path.to_path_buf()),
            ..crate::tests::test_empty_persisted_daemon_run()
        },
        None,
        None,
    );
    if let Some(proc) = old_proc {
        managed.process_tree = Some(process_tree::track_detached_std_child(&proc));
        managed.child = Some(proc);
    }
    Arc::new(AsyncMutex::new(HashMap::from([(run_id.into(), managed)])))
}

fn read_pid_file(path: &std::path::Path) -> u32 {
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    loop {
        if let Ok(raw) = std::fs::read_to_string(path)
            && let Ok(pid) = raw.trim().parse::<u32>()
            && pid > 0
        {
            return pid;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "timed out waiting for pid file {}",
            path.display()
        );
        std::thread::sleep(Duration::from_millis(15));
    }
}

fn spawn_session_leader_with_child(pid_file: &std::path::Path) -> (std::process::Child, u32) {
    let mut cmd = std::process::Command::new("sh");
    cmd.args([
        "-c",
        "sleep 120 </dev/null >/dev/null 2>&1 & echo $! > \"$1\"; wait",
        "handoff-session",
        pid_file.to_str().unwrap(),
    ])
    .stdin(Stdio::null())
    .stdout(Stdio::null())
    .stderr(Stdio::null());
    detach_daemon_child_process(&mut cmd);
    let leader = cmd.spawn().unwrap();
    let child_pid = read_pid_file(pid_file);
    (leader, child_pid)
}

async fn assert_pid_exits(pid: u32, context: &str) {
    tokio::time::timeout(Duration::from_secs(5), async {
        while crate::process_tree::process_alive(pid) {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap_or_else(|_| panic!("{context}: pid {pid} remained alive"));
}

impl UnixHandoffFixture {
    fn new() -> Self {
        let root =
            std::env::temp_dir().join(format!("xmatrix-unix-handoff-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&root).unwrap();
        let processes = [spawn_sleep_process(), spawn_sleep_process()];
        let cleanup = processes
            .iter()
            .map(process_tree::track_detached_std_child)
            .collect();
        let [old, candidate] = processes;
        let (old_pid, candidate_pid) = (old.id(), candidate.id());
        let status_path = root.join("run.status.json");
        let persisted: PersistedDaemonRun = serde_json::from_value(serde_json::json!({
            "pid": old_pid,
            "runId": TEST_RUN_ID,
            "executionKey": TEST_EXECUTION_KEY,
            "instanceId": "instance:unix-handoff",
            "statusFilePath": status_path,
            "updatedAt": "1",
        }))
        .unwrap();
        let mut managed = daemon_run_child_from_persisted(persisted, None, None);
        managed.process_tree = Some(process_tree::track_detached_std_child(&old));
        managed.child = Some(old);
        persist_daemon_run_sidecar(&persisted_daemon_run_from_child(&managed));
        persist_daemon_run_status_marker_unlocked(
            &status_path,
            &status_marker(
                old_pid,
                "runtime_ready",
                Some(unix_millis_now().saturating_sub(1_000)),
            ),
        );
        Self {
            root,
            registry: Arc::new(AsyncMutex::new(HashMap::from([(
                TEST_RUN_ID.into(),
                managed,
            )]))),
            old_pid,
            candidate_pid,
            candidate: Some(candidate),
            status_path,
            cleanup,
        }
    }

    async fn rebind_to(&self, pid: u32) {
        let mut guard = self.registry.lock().await;
        rebind_managed_daemon_run_pid(&mut guard, TEST_RUN_ID, TEST_EXECUTION_KEY, pid).unwrap();
    }

    async fn assert_restored_original(&self) {
        let guard = self.registry.lock().await;
        let run = &guard[TEST_RUN_ID];
        assert_eq!(run.pid, self.old_pid);
        assert!(run.child.is_some() && run.process_tree.is_some() && run.handoff.is_none());
        assert!(!run.exit_audited && crate::process_tree::process_alive(self.old_pid));
    }

    fn kill_candidate_and_mark_failed(&mut self) {
        if let Some(mut child) = self.candidate.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        persist_daemon_run_status_marker_unlocked(
            &self.status_path,
            &status_marker(self.candidate_pid, "wrapper_startup_failed", None),
        );
    }
}

impl Drop for UnixHandoffFixture {
    fn drop(&mut self) {
        if let Some(mut child) = self.candidate.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        for tree in &mut self.cleanup {
            let _ = tree.terminate();
        }
        let _ = std::fs::remove_dir_all(&self.root);
    }
}

async fn run_with_candidate_handoff<F, Fut>(body: F)
where
    F: FnOnce(UnixHandoffFixture) -> Fut,
    Fut: std::future::Future<Output = ()>,
{
    let fixture = UnixHandoffFixture::new();
    let state_root = fixture.root.clone();
    let candidate_pid = fixture.candidate_pid;
    config::scope_config_dir_for_test(state_root, async {
        fixture.rebind_to(candidate_pid).await;
        body(fixture).await;
    })
    .await;
}

#[tokio::test]
async fn unix_handoff_rollback_retry_explicit_zombie_and_daemon_recovery() {
    // 1. Candidate exit restores original, retries on status restore failure, and handles idempotent rebind.
    run_with_candidate_handoff(|mut fixture| async move {
        let (old_pid, candidate_pid) = (fixture.old_pid, fixture.candidate_pid);
        {
            let guard = fixture.registry.lock().await;
            assert_eq!(guard[TEST_RUN_ID].pid, candidate_pid);
            assert!(guard[TEST_RUN_ID].handoff.is_some() && guard[TEST_RUN_ID].child.is_none());
        }
        let persisted =
            persisted_daemon_run_from_child(&fixture.registry.lock().await[TEST_RUN_ID]);
        fixture.kill_candidate_and_mark_failed();
        {
            let mut guard = fixture.registry.lock().await;
            let snaps = daemon_run_snapshot_items_from_guard(&guard);
            assert_eq!(snaps[0].pid, Some(old_pid));
            assert_ne!(
                snaps[0].status_phase.as_deref(),
                Some("wrapper_startup_failed")
            );
            // Force first status restore attempt to fail by pointing status_file_path at a directory.
            guard.get_mut(TEST_RUN_ID).unwrap().status_file_path = Some(fixture.root.clone());
        }
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
        {
            let mut guard = fixture.registry.lock().await;
            assert!(guard[TEST_RUN_ID].handoff.is_some());
            assert_eq!(
                daemon_run_snapshot_items_from_guard(&guard)[0].pid,
                Some(old_pid)
            );
            guard.get_mut(TEST_RUN_ID).unwrap().status_file_path =
                Some(fixture.status_path.clone());
        }
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
        fixture.assert_restored_original().await;
        let marker = read_daemon_run_status_marker(Some(&fixture.status_path)).unwrap();
        assert_eq!(
            (marker.pid, marker.phase.as_str()),
            (old_pid, "runtime_ready")
        );

        // Idempotent rollback rebind keeps ownership.
        fixture.rebind_to(old_pid).await;
        assert!(fixture.registry.lock().await[TEST_RUN_ID].child.is_some());
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );

        // Daemon restart recovery restores original, and rejects mismatched start_time.
        let restored = daemon_run_child_from_persisted(persisted.clone(), None, None);
        assert_eq!(restored.pid, old_pid);
        assert!(restored.handoff.is_none());
        let mut recycled = persisted;
        recycled.handoff.as_mut().unwrap().previous_start_time = Some(1);
        assert!(!daemon_run_sidecar_is_recoverable(&recycled));
        assert_ne!(
            daemon_run_child_from_persisted(recycled, None, None).pid,
            old_pid
        );
    })
    .await;

    // 2. Explicit rollback before sweep terminates candidate and restores original.
    run_with_candidate_handoff(|mut fixture| async move {
        let (old_pid, candidate_pid) = (fixture.old_pid, fixture.candidate_pid);
        fixture.rebind_to(old_pid).await;
        if let Some(mut child) = fixture.candidate.take() {
            let _ = child.wait();
        }
        fixture.assert_restored_original().await;
        assert!(!crate::process_tree::process_alive(candidate_pid));
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
    })
    .await;

    // 3. Unreaped zombie candidate still triggers rollback.
    run_with_candidate_handoff(|mut fixture| async move {
        let _ = fixture.candidate.as_mut().unwrap().kill();
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
        fixture.assert_restored_original().await;
    })
    .await;

    // 4. Ready candidate commits handoff and stops original.
    run_with_candidate_handoff(|fixture| async move {
        let (old_pid, candidate_pid) = (fixture.old_pid, fixture.candidate_pid);
        persist_daemon_run_status_marker_unlocked(
            &fixture.status_path,
            &status_marker(candidate_pid, "runtime_ready", Some(unix_millis_now() + 1)),
        );
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
        {
            let guard = fixture.registry.lock().await;
            assert_eq!(guard[TEST_RUN_ID].pid, candidate_pid);
            assert!(guard[TEST_RUN_ID].handoff.is_none());
            assert!(crate::process_tree::process_alive(candidate_pid));
        }
        assert_pid_exits(old_pid, "committed handoff must stop original").await;
    })
    .await;
}

#[tokio::test]
async fn unix_handoff_session_isolation_and_orphan_sweeps() {
    let fixture = UnixHandoffFixture::new();

    // 1. Commit sweeps orphaned descendants of an exited rehydrated wrapper while leaving replacement alive.
    let (mut old_leader, old_orphan) =
        spawn_session_leader_with_child(&fixture.root.join("prev.pid"));
    let old_pid = old_leader.id();
    let mut cand = spawn_sleep_process();
    let cand_pid = cand.id();
    let mut cleanup = vec![
        process_tree::track_detached_std_child(&old_leader),
        process_tree::track_detached_std_child(&cand),
    ];
    config::scope_config_dir_for_test(fixture.root.clone(), async {
        let status_path = fixture.root.join("rehydrated.status.json");
        let registry =
            single_run_handoff_registry("run:reh", "exec:reh", &status_path, None, old_pid);
        assert!(registry.lock().await["run:reh"].process_tree.is_none());
        rebind_managed_daemon_run_pid(&mut *registry.lock().await, "run:reh", "exec:reh", cand_pid)
            .unwrap();
        assert_eq!(
            unsafe { libc::kill(old_pid as libc::pid_t, libc::SIGKILL) },
            0
        );
        let _ = old_leader.wait();
        assert!(crate::process_tree::process_alive(old_orphan));
        persist_daemon_run_status_marker_unlocked(
            &status_path,
            &status_marker(cand_pid, "runtime_ready", Some(unix_millis_now() + 1)),
        );
        assert!(collect_finished_daemon_children(&registry).await.is_empty());
        assert_pid_exits(old_orphan, "commit must sweep orphaned prev descendants").await;
        assert!(cand.try_wait().unwrap().is_none() && crate::process_tree::process_alive(cand_pid));
    })
    .await;
    let _ = cand.kill();
    let _ = cand.wait();

    // 2. Rollback sweeps orphaned descendants of an exited candidate.
    let (mut cand_leader, cand_orphan) =
        spawn_session_leader_with_child(&fixture.root.join("cand.pid"));
    let cl_pid = cand_leader.id();
    cleanup.push(process_tree::track_detached_std_child(&cand_leader));
    config::scope_config_dir_for_test(fixture.root.clone(), async {
        fixture.rebind_to(cl_pid).await;
        assert_eq!(
            unsafe { libc::kill(cl_pid as libc::pid_t, libc::SIGKILL) },
            0
        );
        let _ = cand_leader.wait();
        assert!(crate::process_tree::process_alive(cand_orphan));
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
        fixture.assert_restored_original().await;
        assert_pid_exits(
            cand_orphan,
            "rollback must sweep orphaned candidate descendants",
        )
        .await;
    })
    .await;

    for tree in &mut cleanup {
        let _ = tree.terminate();
    }
}

#[test]
#[ignore = "subprocess helper simulating old_wrapper -> update-self -> setsid(replacement)"]
fn unix_handoff_nested_replacement_helper() {
    if std::env::var("XMATRIX_TEST_HANDOFF_NESTED_HELPER").as_deref() != Ok("1") {
        return;
    }
    let cand_file = std::env::var_os("XMATRIX_TEST_CANDIDATE_PID_FILE").unwrap();
    let orphan_file = std::env::var_os("XMATRIX_TEST_ORPHAN_PID_FILE").unwrap();
    let mut old_agent = std::process::Command::new("sleep");
    old_agent
        .arg("120")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    process_tree::configure_std_process_tree(&mut old_agent);
    let mut old_child = old_agent.spawn().unwrap();
    std::fs::write(&orphan_file, old_child.id().to_string()).unwrap();
    let mut cand_child = spawn_sleep_process();
    std::fs::write(&cand_file, cand_child.id().to_string()).unwrap();
    let _ = old_child.wait();
    let _ = cand_child.wait();
}

#[tokio::test]
async fn unix_handoff_commit_preserves_replacement_spawned_inside_old_wrapper_tree() {
    let fixture = UnixHandoffFixture::new();
    let cand_file = fixture.root.join("nested-candidate.pid");
    let orphan_file = fixture.root.join("nested-old-agent.pid");
    let mut old_cmd = std::process::Command::new(std::env::current_exe().unwrap());
    old_cmd
        .args([
            "--exact",
            "unix_run_handoff_tests::unix_handoff_nested_replacement_helper",
            "--ignored",
        ])
        .env("XMATRIX_TEST_HANDOFF_NESTED_HELPER", "1")
        .env("XMATRIX_TEST_CANDIDATE_PID_FILE", &cand_file)
        .env("XMATRIX_TEST_ORPHAN_PID_FILE", &orphan_file)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut old_cmd);
    let old_proc = old_cmd.spawn().unwrap();
    let old_pid = old_proc.id();
    let mut old_cleanup = process_tree::track_detached_std_child(&old_proc);
    let (old_agent_pid, candidate_pid) = (read_pid_file(&orphan_file), read_pid_file(&cand_file));

    config::scope_config_dir_for_test(fixture.root.clone(), async {
        let status_path = fixture.root.join("nested-handoff.status.json");
        let registry = single_run_handoff_registry(
            "run:nested",
            "exec:nested",
            &status_path,
            Some(old_proc),
            old_pid,
        );
        rebind_managed_daemon_run_pid(
            &mut *registry.lock().await,
            "run:nested",
            "exec:nested",
            candidate_pid,
        )
        .unwrap();
        persist_daemon_run_status_marker_unlocked(
            &status_path,
            &status_marker(
                candidate_pid,
                "acp_app_starting",
                Some(unix_millis_now() + 1),
            ),
        );
        assert!(collect_finished_daemon_children(&registry).await.is_empty());
        assert_pid_exits(old_pid, "retiring wrapper").await;
        assert_pid_exits(old_agent_pid, "old session child").await;
        assert!(crate::process_tree::process_alive(candidate_pid));
        assert!(collect_finished_daemon_children(&registry).await.is_empty());
    })
    .await;

    let _ = process_tree::terminate_process_tree(candidate_pid);
    let _ = old_cleanup.terminate();
}
