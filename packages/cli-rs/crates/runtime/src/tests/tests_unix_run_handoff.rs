use super::*;
use xmatrix_cli_core::profile::{InstallationRoot, ProfileContext, ProfileId, ProfileStateKind};

const TEST_RUN_ID: &str = "run:unix-handoff";
const TEST_EXECUTION_KEY: &str = "execution:unix-handoff";

struct UnixHandoffFixture {
    root: PathBuf,
    profile: ProfileContext,
    registry: DaemonRunRegistry,
    old_pid: u32,
    candidate_pid: u32,
    candidate: Option<std::process::Child>,
    status_path: PathBuf,
    cleanup: Vec<process_tree::ProcessTreeGuard>,
}

fn spawn_sleep_process() -> std::process::Child {
    let mut command = std::process::Command::new("sleep");
    command
        .arg("120")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut command);
    command.spawn().unwrap()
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

impl UnixHandoffFixture {
    fn new() -> Self {
        let root =
            std::env::temp_dir().join(format!("xmatrix-unix-handoff-{}", uuid::Uuid::new_v4()));
        let id = ProfileId::new();
        let profile = ProfileContext {
            state_root: InstallationRoot::new(root.clone()).profile_state_root(&id),
            id,
            name: "unix-handoff-test".into(),
            hub_origin: "https://example.invalid".into(),
            registry_revision: 1,
            state_kind: ProfileStateKind::Isolated,
        };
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
            profile,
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
        assert!(run.child.is_some());
        assert!(run.process_tree.is_some());
        assert!(run.handoff.is_none());
        assert!(!run.exit_audited);
        assert!(crate::process_tree::process_alive(self.old_pid));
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
    let profile = fixture.profile.clone();
    let candidate_pid = fixture.candidate_pid;
    config::scope_profile_context(profile, async {
        fixture.rebind_to(candidate_pid).await;
        body(fixture).await;
    })
    .await;
}

#[tokio::test]
async fn unix_handoff_candidate_exit_restores_original_without_reporting_run_exit() {
    run_with_candidate_handoff(|mut fixture| async move {
        let old_pid = fixture.old_pid;
        let candidate_pid = fixture.candidate_pid;
        {
            let guard = fixture.registry.lock().await;
            assert_eq!(guard[TEST_RUN_ID].pid, candidate_pid);
            assert!(guard[TEST_RUN_ID].handoff.is_some());
            assert!(guard[TEST_RUN_ID].child.is_none());
        }

        fixture.kill_candidate_and_mark_failed();
        {
            let guard = fixture.registry.lock().await;
            let snapshots = daemon_run_snapshot_items_from_guard(&guard);
            assert_eq!(snapshots[0].pid, Some(old_pid));
            assert_ne!(
                snapshots[0].status_phase.as_deref(),
                Some("wrapper_startup_failed")
            );
        }

        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty(),
            "candidate startup failure must not report the live Run as exited"
        );

        fixture.assert_restored_original().await;
        let restored_marker = read_daemon_run_status_marker(Some(&fixture.status_path)).unwrap();
        assert_eq!(restored_marker.pid, old_pid);
        assert_eq!(restored_marker.phase, "runtime_ready");

        // Idempotent rollback: the old wrapper's update-self may also rebind back.
        fixture.rebind_to(old_pid).await;
        assert!(fixture.registry.lock().await[TEST_RUN_ID].child.is_some());
        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
    })
    .await;
}

#[tokio::test]
async fn unix_handoff_retries_when_status_restore_fails() {
    run_with_candidate_handoff(|mut fixture| async move {
        fixture.kill_candidate_and_mark_failed();
        {
            let mut guard = fixture.registry.lock().await;
            guard.get_mut(TEST_RUN_ID).unwrap().status_file_path = Some(fixture.root.clone());
        }
        assert!(collect_finished_daemon_children(&fixture.registry).await.is_empty());
        {
            let mut guard = fixture.registry.lock().await;
            let run = guard.get_mut(TEST_RUN_ID).unwrap();
            assert!(run.handoff.is_some());
            assert_eq!(daemon_run_snapshot_items_from_guard(&guard)[0].pid, Some(fixture.old_pid));
            guard.get_mut(TEST_RUN_ID).unwrap().status_file_path = Some(fixture.status_path.clone());
        }
        assert!(collect_finished_daemon_children(&fixture.registry).await.is_empty());
        fixture.assert_restored_original().await;
        assert_eq!(read_daemon_run_status_marker(Some(&fixture.status_path)).unwrap().pid, fixture.old_pid);
    }).await;
}

#[tokio::test]
async fn unix_handoff_explicit_rollback_before_monitor_sweep_restores_original() {
    run_with_candidate_handoff(|mut fixture| async move {
        let old_pid = fixture.old_pid;
        let candidate_pid = fixture.candidate_pid;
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
}

#[tokio::test]
async fn unix_handoff_ready_candidate_commits_and_stops_original() {
    run_with_candidate_handoff(|fixture| async move {
        let old_pid = fixture.old_pid;
        let candidate_pid = fixture.candidate_pid;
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
            let run = &guard[TEST_RUN_ID];
            assert_eq!(run.pid, candidate_pid);
            assert!(run.handoff.is_none());
            assert!(crate::process_tree::process_alive(candidate_pid));
        }

        tokio::time::timeout(Duration::from_secs(5), async {
            while crate::process_tree::process_alive(old_pid) {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .expect("committed handoff must stop and reap the original wrapper");
    })
    .await;
}

#[tokio::test]
async fn unix_handoff_daemon_restart_recovers_and_restores_original() {
    run_with_candidate_handoff(|mut fixture| async move {
        let old_pid = fixture.old_pid;
        let persisted = persisted_daemon_run_from_child(&fixture.registry.lock().await[TEST_RUN_ID]);
        fixture.kill_candidate_and_mark_failed();

        let restored = daemon_run_child_from_persisted(persisted.clone(), None, None);
        assert_eq!(restored.pid, old_pid);
        assert!(restored.handoff.is_none());
        assert_eq!(
            read_daemon_run_status_marker(Some(&fixture.status_path))
                .unwrap()
                .pid,
            old_pid
        );

        let mut recycled = persisted;
        recycled.handoff.as_mut().unwrap().previous_start_time = Some(1);
        assert!(!daemon_run_sidecar_is_recoverable(&recycled));
        let rejected = daemon_run_child_from_persisted(recycled, None, None);
        assert_ne!(rejected.pid, old_pid);
    })
    .await;
}

#[tokio::test]
async fn unix_handoff_unreaped_zombie_candidate_triggers_rollback() {
    run_with_candidate_handoff(|mut fixture| async move {
        let old_pid = fixture.old_pid;
        let _ = fixture.candidate.as_mut().unwrap().kill();
        tokio::time::sleep(Duration::from_millis(50)).await;

        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
        fixture.assert_restored_original().await;
        assert_eq!(
            fixture.registry.lock().await[TEST_RUN_ID].pid,
            old_pid
        );
    })
    .await;
}

#[tokio::test]
async fn unix_handoff_commit_leaves_session_isolated_replacement_alive() {
    let fixture = UnixHandoffFixture::new();
    let mut tree_cleanup = Vec::new();
    // Simulate update-self inside the old session leader spawning a replacement
    // via detach_daemon_child_process (setsid). Without setsid, the replacement
    // stays in old's session and terminate_process_tree(old_pid) kills it too.
    let mut old_shell = std::process::Command::new("sh");
    old_shell
        .arg("-c")
        .arg("sleep 120")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut old_shell);
    let old_proc = old_shell.spawn().unwrap();
    let old_pid = old_proc.id();
    tree_cleanup.push(process_tree::track_detached_std_child(&old_proc));

    let mut candidate_cmd = std::process::Command::new("sleep");
    candidate_cmd
        .arg("120")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut candidate_cmd);
    let mut candidate_proc = candidate_cmd.spawn().unwrap();
    let candidate_pid = candidate_proc.id();
    tree_cleanup.push(process_tree::track_detached_std_child(&candidate_proc));

    config::scope_profile_context(fixture.profile.clone(), async {
        let status_path = fixture.root.join("session-isolation.status.json");
        let mut managed = daemon_run_child_from_persisted(
            PersistedDaemonRun {
                pid: old_pid,
                run_id: Some("run:session-isolation".into()),
                execution_key: Some("exec:session-isolation".into()),
                status_file_path: Some(status_path.clone()),
                ..crate::tests::test_empty_persisted_daemon_run()
            },
            None,
            None,
        );
        managed.process_tree = Some(process_tree::track_detached_std_child(&old_proc));
        managed.child = Some(old_proc);
        let registry: DaemonRunRegistry = Arc::new(AsyncMutex::new(HashMap::from([(
            "run:session-isolation".into(),
            managed,
        )])));
        {
            let mut guard = registry.lock().await;
            rebind_managed_daemon_run_pid(
                &mut guard,
                "run:session-isolation",
                "exec:session-isolation",
                candidate_pid,
            )
            .unwrap();
        }
        persist_daemon_run_status_marker_unlocked(
            &status_path,
            &status_marker(candidate_pid, "runtime_ready", Some(unix_millis_now() + 1)),
        );
        assert!(collect_finished_daemon_children(&registry).await.is_empty());
        assert!(candidate_proc.try_wait().unwrap().is_none());
        assert!(crate::process_tree::process_alive(candidate_pid));
    })
    .await;

    let _ = candidate_proc.kill();
    let _ = candidate_proc.wait();
    for mut tree in tree_cleanup {
        let _ = tree.terminate();
    }
}

/// Spawns a session leader that launches a detached-input sleeper in its own
/// session and writes the sleeper's pid to `pid_file`. Killing only the leader
/// leaves the sleeper running as an orphan inside `leader_pid`'s session.
fn spawn_session_leader_with_child(pid_file: &std::path::Path) -> (std::process::Child, u32) {
    let mut command = std::process::Command::new("sh");
    command
        .args([
            "-c",
            "sleep 120 </dev/null >/dev/null 2>&1 & echo $! > \"$1\"; wait",
            "handoff-session",
            pid_file.to_str().unwrap(),
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut command);
    let leader = command.spawn().unwrap();
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    let child_pid = loop {
        if let Ok(raw) = std::fs::read_to_string(pid_file)
            && let Ok(pid) = raw.trim().parse::<u32>()
            && pid > 0
        {
            break pid;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "session child never wrote pid to {}",
            pid_file.display()
        );
        std::thread::sleep(Duration::from_millis(10));
    };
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

#[tokio::test]
async fn unix_handoff_commit_sweeps_orphaned_descendants_after_rehydrated_wrapper_exits() {
    let fixture = UnixHandoffFixture::new();
    let child_pid_file = fixture.root.join("orphan-prev-child.pid");
    let (mut old_leader, orphan_child_pid) = spawn_session_leader_with_child(&child_pid_file);
    let old_pid = old_leader.id();
    let mut candidate_proc = spawn_sleep_process();
    let candidate_pid = candidate_proc.id();
    let mut cleanup = vec![
        process_tree::track_detached_std_child(&old_leader),
        process_tree::track_detached_std_child(&candidate_proc),
    ];

    config::scope_profile_context(fixture.profile.clone(), async {
        let status_path = fixture.root.join("rehydrated-commit.status.json");
        // Rehydrated row after a daemon restart: no Child or ProcessTreeGuard handle.
        let managed = daemon_run_child_from_persisted(
            PersistedDaemonRun {
                pid: old_pid,
                run_id: Some("run:rehydrated-commit".into()),
                execution_key: Some("exec:rehydrated-commit".into()),
                status_file_path: Some(status_path.clone()),
                ..crate::tests::test_empty_persisted_daemon_run()
            },
            None,
            None,
        );
        assert!(managed.process_tree.is_none());
        let registry: DaemonRunRegistry = Arc::new(AsyncMutex::new(HashMap::from([(
            "run:rehydrated-commit".into(),
            managed,
        )])));
        {
            let mut guard = registry.lock().await;
            rebind_managed_daemon_run_pid(
                &mut guard,
                "run:rehydrated-commit",
                "exec:rehydrated-commit",
                candidate_pid,
            )
            .unwrap();
        }
        // Simulate the old wrapper dying on SIGTERM before `handoff_committed`,
        // leaving its child process alive inside the dead leader's session.
        assert_eq!(unsafe { libc::kill(old_pid as libc::pid_t, libc::SIGKILL) }, 0);
        let _ = old_leader.wait();
        assert!(!crate::process_tree::process_alive(old_pid));
        assert!(crate::process_tree::process_alive(orphan_child_pid));

        persist_daemon_run_status_marker_unlocked(
            &status_path,
            &status_marker(candidate_pid, "runtime_ready", Some(unix_millis_now() + 1)),
        );
        assert!(collect_finished_daemon_children(&registry).await.is_empty());
        assert_pid_exits(
            orphan_child_pid,
            "committed handoff must sweep orphaned descendants of an exited rehydrated wrapper",
        )
        .await;
        assert!(crate::process_tree::process_alive(candidate_pid));
    })
    .await;

    let _ = candidate_proc.kill();
    let _ = candidate_proc.wait();
    for tree in &mut cleanup {
        let _ = tree.terminate();
    }
}

#[tokio::test]
async fn unix_handoff_rollback_sweeps_orphaned_descendants_after_candidate_exits() {
    let fixture = UnixHandoffFixture::new();
    let old_pid = fixture.old_pid;
    let child_pid_file = fixture.root.join("orphan-cand-child.pid");
    let (mut candidate_leader, orphan_child_pid) = spawn_session_leader_with_child(&child_pid_file);
    let candidate_pid = candidate_leader.id();
    let mut candidate_cleanup = process_tree::track_detached_std_child(&candidate_leader);

    config::scope_profile_context(fixture.profile.clone(), async {
        fixture.rebind_to(candidate_pid).await;
        // Candidate dies after spawning a child in its session.
        assert_eq!(
            unsafe { libc::kill(candidate_pid as libc::pid_t, libc::SIGKILL) },
            0
        );
        let _ = candidate_leader.wait();
        assert!(!crate::process_tree::process_alive(candidate_pid));
        assert!(crate::process_tree::process_alive(orphan_child_pid));

        assert!(
            collect_finished_daemon_children(&fixture.registry)
                .await
                .is_empty()
        );
        fixture.assert_restored_original().await;
        assert_eq!(fixture.registry.lock().await[TEST_RUN_ID].pid, old_pid);
        assert_pid_exits(
            orphan_child_pid,
            "rolled-back handoff must sweep orphaned descendants of an exited candidate",
        )
        .await;
    })
    .await;

    let _ = candidate_cleanup.terminate();
}

#[test]
#[ignore = "subprocess helper simulating old_wrapper -> update-self -> setsid(replacement)"]
fn unix_handoff_nested_replacement_helper() {
    if std::env::var("XMATRIX_TEST_HANDOFF_NESTED_HELPER").as_deref() != Ok("1") {
        return;
    }
    let candidate_pid_file = std::env::var_os("XMATRIX_TEST_CANDIDATE_PID_FILE")
        .expect("candidate pid file path");
    let orphan_pid_file =
        std::env::var_os("XMATRIX_TEST_ORPHAN_PID_FILE").expect("orphan pid file path");

    // 1. Spawn a sibling provider child in the old wrapper's session (must be killed).
    let mut old_agent = std::process::Command::new("sleep");
    old_agent
        .arg("120")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    process_tree::configure_std_process_tree(&mut old_agent);
    let mut old_agent_child = old_agent.spawn().expect("spawn old session agent");
    std::fs::write(&orphan_pid_file, old_agent_child.id().to_string())
        .expect("write old agent pid");

    // 2. Spawn the replacement wrapper via setsid() while keeping this parent
    // alive, reproducing `old_wrapper -> update-self -> new_wrapper` during
    // the 0-250ms readiness polling race.
    let mut candidate_cmd = std::process::Command::new("sleep");
    candidate_cmd
        .arg("120")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut candidate_cmd);
    let mut candidate_child = candidate_cmd.spawn().expect("spawn detached candidate");
    std::fs::write(&candidate_pid_file, candidate_child.id().to_string())
        .expect("write candidate pid");

    let _ = old_agent_child.wait();
    let _ = candidate_child.wait();
}

#[tokio::test]
async fn unix_handoff_commit_preserves_replacement_spawned_inside_old_wrapper_tree() {
    let fixture = UnixHandoffFixture::new();
    let candidate_pid_file = fixture.root.join("nested-candidate.pid");
    let orphan_pid_file = fixture.root.join("nested-old-agent.pid");

    let mut old_cmd =
        std::process::Command::new(std::env::current_exe().expect("resolve test executable"));
    old_cmd
        .args([
            "--exact",
            "unix_run_handoff_tests::unix_handoff_nested_replacement_helper",
            "--ignored",
        ])
        .env("XMATRIX_TEST_HANDOFF_NESTED_HELPER", "1")
        .env("XMATRIX_TEST_CANDIDATE_PID_FILE", &candidate_pid_file)
        .env("XMATRIX_TEST_ORPHAN_PID_FILE", &orphan_pid_file)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_daemon_child_process(&mut old_cmd);
    let old_proc = old_cmd.spawn().expect("spawn old wrapper session leader");
    let old_pid = old_proc.id();
    let mut old_cleanup = process_tree::track_detached_std_child(&old_proc);

    let read_pid = |path: &std::path::Path| -> u32 {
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
            std::thread::sleep(Duration::from_millis(20));
        }
    };
    let old_agent_pid = read_pid(&orphan_pid_file);
    let candidate_pid = read_pid(&candidate_pid_file);
    assert!(crate::process_tree::process_alive(old_agent_pid));
    assert!(crate::process_tree::process_alive(candidate_pid));

    config::scope_profile_context(fixture.profile.clone(), async {
        let status_path = fixture.root.join("nested-handoff.status.json");
        let mut managed = daemon_run_child_from_persisted(
            PersistedDaemonRun {
                pid: old_pid,
                run_id: Some("run:nested-handoff".into()),
                execution_key: Some("exec:nested-handoff".into()),
                status_file_path: Some(status_path.clone()),
                ..crate::tests::test_empty_persisted_daemon_run()
            },
            None,
            None,
        );
        managed.process_tree = Some(process_tree::track_detached_std_child(&old_proc));
        managed.child = Some(old_proc);
        let registry: DaemonRunRegistry = Arc::new(AsyncMutex::new(HashMap::from([(
            "run:nested-handoff".into(),
            managed,
        )])));
        {
            let mut guard = registry.lock().await;
            rebind_managed_daemon_run_pid(
                &mut guard,
                "run:nested-handoff",
                "exec:nested-handoff",
                candidate_pid,
            )
            .unwrap();
        }
        persist_daemon_run_status_marker_unlocked(
            &status_path,
            &status_marker(candidate_pid, "acp_app_starting", Some(unix_millis_now() + 1)),
        );

        // First sweep commits handoff and terminates old_pid's tree while
        // old_pid is still the parent of candidate_pid.
        assert!(collect_finished_daemon_children(&registry).await.is_empty());
        assert_pid_exits(old_pid, "committed handoff must terminate retiring wrapper").await;
        assert_pid_exits(
            old_agent_pid,
            "committed handoff must sweep old wrapper's session children",
        )
        .await;
        assert!(
            crate::process_tree::process_alive(candidate_pid),
            "replacement wrapper spawned inside old wrapper tree must survive handoff commit"
        );
        // Second sweep must not report a spurious `process no longer exists`.
        assert!(collect_finished_daemon_children(&registry).await.is_empty());
    })
    .await;

    let _ = process_tree::terminate_process_tree(candidate_pid);
    let _ = old_cleanup.terminate();
}
