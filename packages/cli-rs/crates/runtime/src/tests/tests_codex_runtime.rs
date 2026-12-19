#[test]
fn websocket_combined_admission_does_not_repeat_the_final_remote_lease_confirmation() {
    assert!(!super::daemon_command_requires_final_remote_confirmation(
        true,
        super::DaemonSpawnDelivery::Socket,
    ));
    assert!(super::daemon_command_requires_final_remote_confirmation(
        false,
        super::DaemonSpawnDelivery::Socket,
    ));
}

#[test]
fn http_fallback_reconfirms_the_lease_immediately_before_spawn() {
    assert!(super::daemon_command_requires_final_remote_confirmation(
        true,
        super::DaemonSpawnDelivery::HttpFallback,
    ));
}

#[test]
fn server_agent_execution_adapter_overrides_stale_local_backend_fields() {
    let mut local = std::collections::BTreeMap::from([
        ("XMATRIX_AGENT_BACKEND".to_string(), "pty".to_string()),
        ("XMATRIX_AGENT_PRESET_ID".to_string(), "old".to_string()),
        ("XMATRIX_ACP_ARGS".to_string(), "[\"old\"]".to_string()),
        ("PROVIDER_SECRET".to_string(), "kept-local".to_string()),
    ]);
    local = super::apply_authoritative_agent_execution_env(
        local,
        Some("acp"),
        Some("custom"),
        &["acp".to_string()],
    )
    .unwrap();
    assert_eq!(
        local.get("XMATRIX_AGENT_BACKEND").map(String::as_str),
        Some("acp")
    );
    assert_eq!(
        local.get("XMATRIX_AGENT_PRESET_ID").map(String::as_str),
        Some("custom")
    );
    assert_eq!(
        local.get("XMATRIX_ACP_ARGS").map(String::as_str),
        Some("[\"acp\"]")
    );
    assert_eq!(
        local.get("PROVIDER_SECRET").map(String::as_str),
        Some("kept-local")
    );
    assert!(
        super::apply_authoritative_agent_execution_env(
            std::collections::BTreeMap::new(),
            Some("pty"),
            None,
            &["acp".to_string()],
        )
        .is_err()
    );
}

#[test]
fn daemon_run_file_labels_keep_long_management_runs_distinct() {
    let shared = "run:management:agent-focus-refresh:run:summon:1d948c910961f3263df970291835a1692aa20208fb63624cf659a4af9168c969:";
    let first = format!("{shared}a2502715-5edb-427b-a57f-334210b2d26b:agent:user:instance");
    let second = format!("{shared}64a50749-b559-4a59-990c-f9656aeacbe2:agent:user:instance");

    let first_label = super::daemon_run_file_label(Some(&first), None, "grok");
    let second_label = super::daemon_run_file_label(Some(&second), None, "grok");

    assert_ne!(first_label, second_label);
    assert!(first_label.len() <= 96);
    assert!(second_label.len() <= 96);
    assert_eq!(
        first_label,
        super::daemon_run_file_label(Some(&first), None, "grok")
    );
}

#[test]
fn daemon_run_file_labels_hash_short_sanitization_collisions() {
    let colon = super::daemon_run_file_label(Some("run:a:b"), None, "codex");
    let slash = super::daemon_run_file_label(Some("run:a/b"), None, "codex");
    let already_safe = super::daemon_run_file_label(Some("run-a-b"), None, "codex");

    assert_ne!(colon, slash);
    assert_ne!(colon, already_safe);
    assert_ne!(slash, already_safe);
    assert_eq!(already_safe, "run-a-b");
}

#[test]
fn codex_runtime_trace_payload_covers_current_app_server_thread_items() {
    let cases = vec![
        (
            "commandExecution",
            serde_json::json!({
                "id": "cmd-1",
                "type": "commandExecution",
                "status": "inProgress",
                "command": "git status --short",
                "commandActions": [{ "type": "execve", "command": "git" }],
                "cwd": "C:/Users/Daniel/Projects/xmatrix",
                "aggregatedOutput": " M packages/cli-rs/src/main.rs",
                "exitCode": 0,
                "durationMs": 42
            }),
        ),
        (
            "fileChange",
            serde_json::json!({
                "id": "file-1",
                "type": "fileChange",
                "status": "completed",
                "changes": [{ "path": "packages/cli-rs/src/main.rs", "kind": "update" }]
            }),
        ),
        (
            "mcpToolCall",
            serde_json::json!({
                "id": "mcp-1",
                "type": "mcpToolCall",
                "status": "completed",
                "server": "chrome_devtools",
                "tool": "take_snapshot",
                "arguments": { "verbose": false },
                "result": { "ok": true },
                "durationMs": 7
            }),
        ),
        (
            "dynamicToolCall",
            serde_json::json!({
                "id": "dyn-1",
                "type": "dynamicToolCall",
                "status": "completed",
                "namespace": "tool_search",
                "tool": "tool_search",
                "arguments": { "query": "browser" },
                "success": true
            }),
        ),
        (
            "collabAgentToolCall",
            serde_json::json!({
                "id": "collab-1",
                "type": "collabAgentToolCall",
                "status": "completed",
                "tool": "send_input",
                "senderThreadId": "thread-1",
                "receiverThreadIds": ["thread-2"],
                "agentsStates": []
            }),
        ),
        (
            "webSearch",
            serde_json::json!({
                "id": "web-1",
                "type": "webSearch",
                "query": "openai codex app-server schema",
                "action": { "type": "search" }
            }),
        ),
        (
            "imageView",
            serde_json::json!({
                "id": "image-view-1",
                "type": "imageView",
                "path": "C:/tmp/screenshot.png"
            }),
        ),
        (
            "imageGeneration",
            serde_json::json!({
                "id": "image-gen-1",
                "type": "imageGeneration",
                "status": "completed",
                "result": { "kind": "saved" },
                "savedPath": "C:/tmp/generated.png",
                "revisedPrompt": "diagram"
            }),
        ),
    ];

    for (item_type, item) in cases {
        let event = serde_json::json!({
            "threadId": "thread-1",
            "turnId": "turn-1",
            "item": item
        });
        let payload =
            codex_runtime_trace_payload("item/completed", &event, "thread-1", Some("turn-1"));

        assert_eq!(payload["category"], "tool", "{item_type}");
        assert_eq!(payload["itemType"], item_type, "{item_type}");
        assert!(
            should_publish_codex_runtime_trace("item/completed", &event),
            "{item_type}"
        );
        assert!(payload.get("details").is_some(), "{item_type}");
    }
}

#[test]
fn codex_runtime_trace_payload_covers_current_app_server_tool_deltas() {
    let command_delta = serde_json::json!({
        "threadId": "thread-1",
        "turnId": "turn-1",
        "itemId": "cmd-1",
        "delta": "Exit code: 0\n"
    });
    let payload = codex_runtime_trace_payload(
        "item/commandExecution/outputDelta",
        &command_delta,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(payload["category"], "tool");
    assert_eq!(payload["status"], "delta");
    assert_eq!(payload["itemId"], "cmd-1");
    assert_eq!(payload["details"]["delta"], "Exit code: 0\n");
    assert!(should_publish_codex_runtime_trace(
        "item/commandExecution/outputDelta",
        &command_delta
    ));

    let patch_update = serde_json::json!({
        "threadId": "thread-1",
        "turnId": "turn-1",
        "itemId": "file-1",
        "changes": [{ "path": "packages/cli-rs/src/main.rs", "kind": "update" }]
    });
    let payload = codex_runtime_trace_payload(
        "item/fileChange/patchUpdated",
        &patch_update,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(payload["category"], "tool");
    assert_eq!(payload["itemId"], "file-1");
    assert_eq!(
        payload["details"]["changes"][0]["path"],
        "packages/cli-rs/src/main.rs"
    );

    let mcp_progress = serde_json::json!({
        "threadId": "thread-1",
        "turnId": "turn-1",
        "itemId": "mcp-1",
        "message": "calling tool"
    });
    let payload = codex_runtime_trace_payload(
        "item/mcpToolCall/progress",
        &mcp_progress,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(payload["category"], "tool");
    assert_eq!(payload["itemId"], "mcp-1");
    assert_eq!(payload["details"]["message"], "calling tool");
}

#[test]
fn codex_runtime_trace_skips_assistant_message_items() {
    let event = serde_json::json!({
        "item": {
            "id": "msg-1",
            "type": "message",
            "role": "assistant",
            "content": [{ "type": "output_text", "text": "already streamed" }]
        }
    });

    assert!(!should_publish_codex_runtime_trace(
        "responseItem/completed",
        &event
    ));
}

#[test]
fn codex_app_event_scope_prefers_the_active_turn_over_a_redirected_thread() {
    let redirected_item = serde_json::json!({
        "threadId": "thread-after-resume",
        "turnId": "turn-1",
        "item": { "id": "cmd-1", "type": "commandExecution" }
    });
    assert!(super::codex_app_event_matches_active_turn(
        &redirected_item,
        "thread-before-resume",
        Some("turn-1")
    ));

    let redirected_completion = serde_json::json!({
        "threadId": "thread-after-resume",
        "turn": { "id": "turn-1", "status": "completed" }
    });
    assert!(super::codex_app_event_matches_active_turn(
        &redirected_completion,
        "thread-before-resume",
        Some("turn-1")
    ));

    let another_turn = serde_json::json!({
        "threadId": "thread-before-resume",
        "turnId": "turn-2"
    });
    assert!(!super::codex_app_event_matches_active_turn(
        &another_turn,
        "thread-before-resume",
        Some("turn-1")
    ));
}

#[test]
fn codex_app_event_scope_falls_back_to_thread_for_thread_only_events() {
    assert!(super::codex_app_event_matches_active_turn(
        &serde_json::json!({ "threadId": "thread-1" }),
        "thread-1",
        Some("turn-1")
    ));
    assert!(!super::codex_app_event_matches_active_turn(
        &serde_json::json!({ "status": "updated" }),
        "thread-1",
        Some("turn-1")
    ));
}

#[test]
fn codex_app_event_turn_id_supports_nested_turns() {
    assert_eq!(
        super::codex_app_event_turn_id(&serde_json::json!({
            "turn": { "id": "turn-nested" }
        })),
        Some("turn-nested")
    );
    assert_eq!(
        super::codex_app_event_turn_id(&serde_json::json!({
            "turnId": "turn-direct",
            "turn": { "id": "turn-nested" }
        })),
        Some("turn-direct")
    );
}

#[test]
fn codex_thread_status_helpers_read_notifications_and_responses() {
    assert_eq!(
        super::codex_thread_status_type(&serde_json::json!({
            "threadId": "thread-1",
            "status": { "type": "idle" }
        })),
        Some("idle")
    );
    assert_eq!(
        super::codex_thread_response_status_type(&serde_json::json!({
            "thread": {
                "id": "thread-1",
                "status": { "type": "active", "activeFlags": [] }
            }
        })),
        Some("active")
    );
    assert!(!super::codex_thread_should_finish_after_completion(
        &serde_json::json!({
            "thread": {
                "id": "thread-1",
                "status": { "type": "active", "activeFlags": [] }
            }
        })
    ));
    assert!(super::codex_thread_should_finish_after_completion(
        &serde_json::json!({
            "thread": {
                "id": "thread-1",
                "status": { "type": "idle" }
            }
        })
    ));
}

#[test]
fn codex_thread_resume_excludes_turns_from_the_restore_payload() {
    let params = super::codex_thread_resume_params("thread-377", Some("/tmp/workspace"));
    assert_eq!(params["threadId"], "thread-377");
    assert_eq!(params["excludeTurns"], true);
    assert!(params.get("turns").is_none());
    assert!(params.get("includeTurns").is_none());
}

#[test]
fn codex_resume_detects_an_interrupted_turn_from_queued_events() {
    let events = std::collections::VecDeque::from([
        serde_json::json!({
            "method": "turn/started",
            "params": {
                "threadId": "thread-1",
                "turn": { "id": "recovered-turn" }
            }
        }),
        serde_json::json!({
            "method": "item/started",
            "params": {
                "threadId": "thread-1",
                "turnId": "recovered-turn",
                "item": { "type": "commandExecution" }
            }
        }),
    ]);

    assert_eq!(
        super::codex_active_turn_id_from_events(&events, "thread-1").as_deref(),
        Some("recovered-turn")
    );
}

#[test]
fn codex_resume_does_not_reuse_a_completed_or_foreign_turn() {
    let events = std::collections::VecDeque::from([
        serde_json::json!({
            "method": "turn/started",
            "params": { "threadId": "other-thread", "turn": { "id": "foreign" } }
        }),
        serde_json::json!({
            "method": "turn/started",
            "params": { "threadId": "thread-1", "turn": { "id": "completed-turn" } }
        }),
        serde_json::json!({
            "method": "turn/completed",
            "params": { "threadId": "thread-1", "turn": { "id": "completed-turn" } }
        }),
    ]);

    assert!(super::codex_active_turn_id_from_events(&events, "thread-1").is_none());
}

#[test]
fn codex_runtime_trace_payload_normalizes_future_unknown_items() {
    let event = serde_json::json!({
        "item": {
            "id": "future-1",
            "type": "future_widget",
            "status": "warming",
            "value": "hello"
        },
        "extra": "kept in preview"
    });

    let payload = codex_runtime_trace_payload(
        "rawResponseItem/futureThing",
        &event,
        "thread-1",
        Some("turn-1"),
    );

    assert_eq!(payload["category"], "item");
    assert_eq!(payload["status"], "info");
    assert_eq!(payload["itemId"], "future-1");
    assert_eq!(payload["itemType"], "future_widget");
    assert!(
        payload["summary"]
            .as_str()
            .unwrap()
            .contains("future_widget")
    );
    assert!(
        payload["rawPreview"]
            .as_str()
            .unwrap()
            .contains("kept in preview")
    );
}

#[test]
fn codex_runtime_trace_payload_omits_assistant_message_text() {
    let event = serde_json::json!({
        "item": {
            "id": "msg-1",
            "type": "message",
            "role": "assistant",
            "content": [{ "type": "output_text", "text": "assistant text should not render" }]
        }
    });

    let payload = codex_runtime_trace_payload(
        "rawResponseItem/completed",
        &event,
        "thread-1",
        Some("turn-1"),
    );

    assert_eq!(payload["category"], "message");
    assert_eq!(payload.get("rawPreview"), None);
    assert_eq!(payload["details"].get("content"), None);
    assert!(
        !payload
            .to_string()
            .contains("assistant text should not render")
    );
}

#[test]
fn codex_runtime_trace_value_redacts_and_truncates_sensitive_payloads() {
    let payload = serde_json::json!({
        "authorization": "Bearer secret-token",
        "nested": {
            "api_key": "secret",
            "image": "data:image/png;base64,abcdef"
        },
        "text": "x".repeat(1400)
    });

    let redacted = codex_runtime_trace_value(&payload, 0);

    assert_eq!(redacted["authorization"], "[redacted]");
    assert_eq!(redacted["nested"]["api_key"], "[redacted]");
    assert_eq!(redacted["nested"]["image"], "[data URL redacted: 28 chars]");
    assert!(redacted["text"].as_str().unwrap().contains("[truncated]"));
}

#[test]
fn codex_visible_output_prefers_primary_phase_over_commentary() {
    assert!(codex_is_primary_output_phase(Some(
        codex_primary_output_phase().as_str()
    )));
    assert!(!codex_is_primary_output_phase(Some("commentary")));
    assert!(codex_is_primary_output_phase(None));
    assert_eq!(
        codex_visible_output(" primary reply ", " commentary update "),
        "primary reply"
    );
    assert_eq!(
        codex_visible_output("   ", " commentary update "),
        "commentary update"
    );
}

#[test]
fn codex_visible_output_allows_empty_turn_text() {
    assert_eq!(codex_visible_output("  ", "\n\t"), "");
}

#[test]
fn codex_failure_local_output_includes_last_visible_output() {
    let answer = codex_failure_local_output(
        " primary update ",
        " progress update ",
        "Codex app-server connection lost",
    )
    .unwrap();

    assert!(answer.contains("connection lost"));
    assert!(answer.contains("Last visible output"));
    assert!(answer.contains("primary update"));
    assert!(!answer.contains("progress update"));
    assert!(codex_failure_local_output(" ", "\n", "failed").is_none());
}

#[test]
fn codex_turn_start_retry_only_covers_pre_start_transport_errors() {
    assert!(codex_turn_error_retryable_before_start(
        "codex app-server flush failed: The pipe is being closed. (os error 232)"
    ));
    assert!(codex_turn_error_retryable_before_start(
        "codex app-server exited"
    ));
    assert!(!codex_turn_error_retryable_before_start(
        "Codex app-server connection lost after final reconnect attempt"
    ));
}

#[test]
fn daemon_run_exit_detail_describes_active_phase_crash() {
    let marker = DaemonRunStatusMarker {
        phase: "turn_running".to_string(),
        pid: 123,
        updated_at_millis: 456,
        ..test_daemon_status_marker()
    };
    assert_eq!(
        daemon_run_exit_detail(Some(&marker), Some(1)).as_deref(),
        Some("agent process exited while processing a channel turn")
    );
    let completed = DaemonRunStatusMarker {
        completed: true,
        ..marker
    };
    assert_eq!(daemon_run_exit_detail(Some(&completed), Some(1)), None);
}

#[test]
fn daemon_run_status_preserves_model_snapshot() {
    let dir = TempDir::new("run-status-preserve-model");
    let path = dir.join("status.json");

    write_daemon_run_status_marker_to_path(&path, "turn_running", false, None);
    let mut marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    marker.model = Some("gpt-5-codex".to_string());
    std::fs::write(&path, serde_json::to_vec_pretty(&marker).unwrap()).unwrap();

    write_daemon_run_status_marker_to_path(&path, "turn_completed", true, None);

    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert_eq!(marker.phase, "turn_completed");
    assert!(marker.completed);
    assert!(
        !marker.delivered,
        "local model completion has no Channel commit receipt"
    );
    assert_eq!(marker.model.as_deref(), Some("gpt-5-codex"));
}

#[test]
fn wake_metrics_accumulate_in_the_sidecar_and_become_one_record() {
    use crate::runtime_wake_metrics::{self, EndedRun, WakeObserver};
    let dir = TempDir::new("wake-sidecar");
    let path = dir.join("run-1.status.json");
    write_daemon_run_status_marker_to_path(&path, "turn_running", false, None);

    // The wrapper's observer writes its block as frames arrive.
    let mut observer = WakeObserver::new("claude_code".into(), true, true, Some(10_000));
    let persist = |observer: &WakeObserver| {
        let pid = std::process::id();
        super::update_daemon_run_status_marker(&path, |marker| {
            if marker.pid == pid {
                marker.wake = Some(observer.metrics().clone());
            }
        });
    };
    assert!(observer.observe_claude(&serde_json::json!({"type": "assistant"}), 12_500));
    persist(&observer);
    // Phase writes rebuild the marker and keep the block.
    write_daemon_run_status_marker_to_path(&path, "turn_running", false, None);
    assert!(observer.observe_claude(
        &serde_json::json!({"type": "system", "subtype": "compact_boundary"}),
        13_000
    ));
    assert!(observer.observe_claude(
        &serde_json::json!({"type": "result", "usage": {"input_tokens": 9, "cache_read_input_tokens": 2_000}}),
        14_000
    ));
    persist(&observer);
    write_daemon_run_status_marker_to_path(&path, "turn_completed", true, None);
    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    let wake = marker.wake.clone().expect("block survives phase writes");
    assert_eq!(wake.compactions, Some(1));
    assert_eq!(wake.first_turn.as_ref().unwrap().total_input_tokens, 2_009);

    // The daemon appends it once the Run ends; a sleep followed by a resumed
    // Run of the same session is a wake.
    let metrics = runtime_wake_metrics::metrics_path(&dir);
    let end = |key: &str, pid: u32, end: &str| {
        runtime_wake_metrics::append_ended_run(
            &metrics,
            &EndedRun {
                registry_key: key,
                pid,
                resume_session_key: Some("session"),
                end,
                wake: &wake,
            },
            1,
            runtime_wake_metrics::METRICS_FILE_MAX_BYTES,
        )
        .unwrap()
    };
    assert!(end("run:first", 1, "sleeping"));
    assert!(end("run:second", 2, "sleeping"));
    let records = runtime_wake_metrics::read_records(&metrics);
    assert_eq!(records[0].launch, "resume");
    assert_eq!(records[1].launch, "wake");
    assert_eq!(records[1].first_response_ms, Some(2_500));
    assert_eq!(records[1].compactions, Some(1));

    // Another wrapper's marker does not inherit the block.
    let mut foreign = read_daemon_run_status_marker(Some(&path)).unwrap();
    foreign.pid = foreign.pid.wrapping_add(1);
    std::fs::write(&path, serde_json::to_vec_pretty(&foreign).unwrap()).unwrap();
    write_daemon_run_status_marker_to_path(&path, "turn_running", false, None);
    assert!(
        read_daemon_run_status_marker(Some(&path))
            .unwrap()
            .wake
            .is_none()
    );
}

#[test]
fn task_execution_survives_phase_writes_and_only_the_wrapper_pid_can_report_it() {
    let dir = TempDir::new("task-marker");
    let path = dir.join("status.json");
    write_daemon_run_status_marker_to_path(&path, "runtime_ready", false, None);
    let mut tracker = super::AgentRuntimeStateTracker::new("test");
    tracker.marker_path = Some(path.clone());
    let mut task = tracker.begin_message_turn(
        Some("channel"),
        Some("message"),
        1,
        vec![super::protocol::AgentRuntimeMessageSource {
            channel_id: "channel".into(),
            message_id: "message".into(),
            sequence: 1,
            entity_version: 3,
            body_hash: "a".repeat(64),
        }],
    );
    task.finish_as("completed");
    write_daemon_run_status_marker_to_path(&path, "turn_completed", true, None);
    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert_eq!(
        marker.task_execution.as_ref().unwrap().recent_executions[0].state,
        "completed"
    );
    assert!(!marker.delivered);
    let request = test_daemon_request_record("task", vec![], "workspace".into(), 30);
    let mut child = test_daemon_run_child(&request, std::process::id());
    child.status_file_path = Some(path.clone());
    let registry = std::collections::HashMap::from([("task".into(), child)]);
    let snapshot = super::daemon_run_snapshot_items_from_guard(&registry);
    let wire = serde_json::to_value(&snapshot).unwrap();
    assert_eq!(
        wire[0]["taskExecution"]["recentExecutions"][0]["sources"][0]["entityVersion"],
        3
    );
    let mut malformed = serde_json::to_value(&marker).unwrap();
    malformed["taskExecution"] = serde_json::json!({"execution":"malformed optional observation"});
    let compatible: DaemonRunStatusMarker = serde_json::from_value(malformed).unwrap();
    assert_eq!(compatible.phase, "turn_completed");
    assert!(compatible.task_execution.is_none());
    write_foreign_status_marker(&path, marker);
    assert!(
        super::daemon_run_snapshot_items_from_guard(&registry)[0]
            .task_execution
            .is_none()
    );
}

#[test]
fn execution_status_never_fabricates_delivery_and_delivery_alone_is_not_terminal() {
    let dir = TempDir::new("execution-without-receipt");
    let path = dir.join("status.json");
    for phase in ["turn_completed", "turn_failed", "wrapper_startup_failed"] {
        write_daemon_run_status_marker_to_path(&path, phase, true, None);
        let mut marker = read_daemon_run_status_marker(Some(&path)).unwrap();
        assert!(marker.completed);
        assert!(!marker.delivered);
        assert!(super::daemon_run_status_is_terminal(&marker));
        // An old wrapper's delivery bit is not evidence that its process ended.
        marker.phase = "turn_running".to_string();
        marker.completed = false;
        marker.delivered = true;
        assert!(!super::daemon_run_status_is_terminal(&marker));
    }
}

fn replacement_ready_marker(
    pid: u32,
    version: &str,
    ready_at: Option<u64>,
) -> DaemonRunStatusMarker {
    DaemonRunStatusMarker {
        phase: "turn_running".to_string(),
        pid,
        updated_at_millis: 1_000,
        wrapper_version: Some(version.to_string()),
        wrapper_ready_at_millis: ready_at,
        ..test_daemon_status_marker()
    }
}

#[test]
fn replacement_wrapper_is_ready_only_on_this_handoff_s_own_proof() {
    use super::replacement_wrapper_is_ready;
    let started = 5_000;

    // The replacement registered and rejoined under the installed version.
    assert!(replacement_wrapper_is_ready(
        &replacement_ready_marker(4242, "0.15.48", Some(started + 10)),
        4242,
        "0.15.48",
        started,
    ));

    // Started but never reported ready: this is the shape that used to retire a
    // working wrapper and leave the run mute.
    assert!(!replacement_wrapper_is_ready(
        &replacement_ready_marker(4242, "0.15.48", None),
        4242,
        "0.15.48",
        started,
    ));

    // A stamp the retiring wrapper left behind before the handoff is not proof.
    assert!(!replacement_wrapper_is_ready(
        &replacement_ready_marker(4242, "0.15.48", Some(started - 1)),
        4242,
        "0.15.48",
        started,
    ));

    // The status file is still owned by some other pid.
    assert!(!replacement_wrapper_is_ready(
        &replacement_ready_marker(999, "0.15.48", Some(started + 10)),
        4242,
        "0.15.48",
        started,
    ));

    // Ready, but it is the old binary — the install did not take.
    assert!(!replacement_wrapper_is_ready(
        &replacement_ready_marker(4242, "0.15.47", Some(started + 10)),
        4242,
        "0.15.48",
        started,
    ));
}

#[test]
fn wrapper_ready_stamp_survives_phase_rewrites_and_rides_the_camel_case_wire() {
    let dir = TempDir::new("run-status-wrapper-ready");
    let path = dir.join("status.json");

    write_daemon_run_status_marker_to_path(&path, "turn_running", false, None);
    assert!(
        read_daemon_run_status_marker(Some(&path))
            .unwrap()
            .wrapper_ready_at_millis
            .is_none()
    );

    // Stamp through the same update path `mark_daemon_run_wrapper_ready` uses.
    use super::update_daemon_run_status_marker;
    assert!(update_daemon_run_status_marker(&path, |marker| {
        marker.wrapper_ready_at_millis = Some(7_777);
    }));
    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert_eq!(marker.wrapper_ready_at_millis, Some(7_777));
    let raw = std::fs::read_to_string(&path).unwrap();
    assert!(raw.contains("\"wrapperReadyAtMillis\""));

    // A later phase write must not drop the proof the handoff waits on.
    write_daemon_run_status_marker_to_path(&path, "turn_completed", true, None);
    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert_eq!(marker.phase, "turn_completed");
    assert_eq!(marker.wrapper_ready_at_millis, Some(7_777));
}

#[test]
fn daemon_run_status_heartbeat_records_and_full_writes_preserve_wrapper_recipe() {
    let dir = TempDir::new("run-status-wrapper-recipe");
    let path = dir.join("status.json");

    write_daemon_run_status_marker_to_path(&path, "turn_running", false, None);
    // The heartbeat records the owning process's exact respawn recipe.
    assert!(refresh_daemon_run_status_heartbeat(&path));
    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert!(marker.wrapper_exe.is_some());
    assert_eq!(
        marker.wrapper_args,
        Some(std::env::args().skip(1).collect::<Vec<_>>())
    );
    assert_eq!(
        marker.wrapper_version.as_deref(),
        Some(xmatrix_cli_core::version::current())
    );
    // Serialized names are the camelCase wire fields update-self reads.
    let raw = std::fs::read_to_string(&path).unwrap();
    assert!(raw.contains("\"wrapperExe\""));
    assert!(raw.contains("\"wrapperArgs\""));
    assert!(raw.contains("\"wrapperVersion\""));

    // Phase rewrites must not drop the recorded recipe.
    write_daemon_run_status_marker_to_path(&path, "turn_completed", true, None);
    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert_eq!(marker.phase, "turn_completed");
    assert!(marker.wrapper_exe.is_some());
    assert_eq!(
        marker.wrapper_version.as_deref(),
        Some(xmatrix_cli_core::version::current())
    );
}

#[test]
fn codex_config_model_reads_top_level_model() {
    let raw = r#"
model = "gpt-5.5"
model_reasoning_effort = "medium"

[profiles.fast]
model = "gpt-4.1"
"#;

    assert_eq!(codex_config_model_from_str(raw).as_deref(), Some("gpt-5.5"));
}

#[test]
fn codex_model_catalog_maps_picker_fields() {
    let response = serde_json::json!({
        "data": [
            {
                "id": "gpt-5.4",
                "model": "gpt-5.4",
                "displayName": "GPT-5.4",
                "hidden": false,
                "isDefault": true,
                "defaultReasoningEffort": "medium",
                "supportedReasoningEfforts": [
                    { "reasoningEffort": "low", "description": "Lower latency" }
                ],
                "inputModalities": ["text", "image"],
                "supportsPersonality": true,
                "upgrade": "gpt-5.5"
            },
            { "displayName": "missing id" }
        ],
        "nextCursor": null
    });
    let models = codex_model_catalog_from_response(&response);
    assert_eq!(models.len(), 1);
    let model = &models[0];
    assert_eq!(model.id, "gpt-5.4");
    assert_eq!(model.model, "gpt-5.4");
    assert_eq!(model.display_name.as_deref(), Some("GPT-5.4"));
    assert_eq!(model.is_default, Some(true));
    assert_eq!(model.default_reasoning_effort.as_deref(), Some("medium"));
    assert_eq!(
        model.supported_reasoning_efforts.as_ref().unwrap()[0].reasoning_effort,
        "low"
    );
    assert_eq!(
        model.input_modalities.as_deref(),
        Some(["text".to_string(), "image".to_string()].as_slice())
    );
    assert_eq!(model.supports_personality, Some(true));
    assert_eq!(model.upgrade.as_deref(), Some("gpt-5.5"));
}

#[test]
fn codex_turn_start_uses_selected_model_override() {
    let params = codex_turn_start_params(
        "thread-1",
        vec![serde_json::json!({ "type": "text", "text": "continue" })],
        Some(" gpt-5.5 "),
        Some(" high "),
    );
    assert_eq!(params["effort"], "high");
    assert_eq!(params["threadId"], "thread-1");
    assert_eq!(params["model"], "gpt-5.5");
    assert_eq!(params["input"][0]["text"], "continue");
}

#[test]
fn codex_config_model_ignores_profile_model() {
    let raw = r#"
[profiles.fast]
model = "gpt-4.1"
"#;

    assert_eq!(codex_config_model_from_str(raw), None);
}

#[tokio::test]
async fn finished_daemon_child_stays_registered_until_reported() {
    #[cfg(windows)]
    let child = std::process::Command::new("cmd.exe")
        .args(["/D", "/C", "exit", "0"])
        .spawn()
        .expect("spawn short-lived native Windows child");
    #[cfg(not(windows))]
    let child = std::process::Command::new("sh")
        .arg("-c")
        .arg("exit 0")
        .spawn()
        .expect("spawn short-lived POSIX child");
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let key = "run:retry-exit".to_string();
    registry.lock().await.insert(
        key.clone(),
        DaemonRunChild {
            pid: child.id(),
            child: Some(child),
            run_id: Some("retry-exit".to_string()),
            agent_name: Some("codex".to_string()),
            agent_preset_id: None,
            ..test_empty_daemon_run_child()
        },
    );

    let exits = collect_finished_test_children(
        &registry,
        Duration::from_secs(2),
        Duration::from_millis(10),
    )
    .await;

    assert_eq!(exits.len(), 1);
    assert_eq!(exits[0].registry_key.as_deref(), Some(key.as_str()));
    assert!(
        registry.lock().await.contains_key(&key),
        "exit report should remain retryable until relay delivery succeeds"
    );

    remove_daemon_run_child(&registry, &key, "test_cleanup").await;
    assert!(!registry.lock().await.contains_key(&key));
}

#[cfg(windows)]
#[tokio::test]
async fn finished_daemon_child_terminates_owned_job_before_reporting_exit() {
    let pid_file = std::env::temp_dir().join(format!(
        "xmatrix-daemon-owned-job-{}.pid",
        uuid::Uuid::new_v4()
    ));
    let script = concat!(
        "$child = Start-Process -FilePath $env:ComSpec ",
        "-ArgumentList '/d','/c','ping -n 30 127.0.0.1 > nul' ",
        "-WindowStyle Hidden -PassThru; ",
        "[IO.File]::WriteAllText($env:XMATRIX_TEST_CHILD_PID_FILE, [string]$child.Id); ",
        "Start-Sleep -Milliseconds 250"
    );
    let mut command = std::process::Command::new("powershell");
    command
        .args(["-NoProfile", "-Command", script])
        .env("XMATRIX_TEST_CHILD_PID_FILE", &pid_file)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    let mut child = command.spawn().expect("spawn wrapper with descendant");
    let process_tree =
        process_tree::guard_std_child(&mut child).expect("bind daemon-owned process-tree job");

    let descendant = {
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        loop {
            if let Ok(value) = std::fs::read_to_string(&pid_file)
                && let Ok(pid) = value.trim().parse::<u32>() {
                break pid;
            }
            assert!(
                std::time::Instant::now() < deadline,
                "descendant pid file was not written"
            );
            tokio::time::sleep(std::time::Duration::from_millis(20)).await;
        }
    };
    assert!(
        process_tree::process_alive(descendant),
        "test setup must keep the provider helper alive after its wrapper exits"
    );

    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let key = "run:owned-job-exit".to_string();
    registry.lock().await.insert(
        key.clone(),
        DaemonRunChild {
            pid: child.id(),
            child: Some(child),
            process_tree: Some(process_tree),
            run_id: Some("owned-job-exit".to_string()),
            agent_name: Some("codex".to_string()),
            agent_preset_id: None,
            ..test_empty_daemon_run_child()
        },
    );

    let exits = collect_finished_test_children(
        &registry,
        Duration::from_secs(5),
        Duration::from_millis(20),
    )
    .await;

    assert_eq!(exits.len(), 1);
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    while process_tree::process_alive(descendant) && std::time::Instant::now() < deadline {
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    assert!(
        !process_tree::process_alive(descendant),
        "repo-pool exit must close the daemon-owned job before the slot can be retained"
    );

    remove_daemon_run_child(&registry, &key, "test_cleanup").await;
    let _ = std::fs::remove_file(pid_file);
}

#[tokio::test]
async fn daemon_rehydrate_keeps_dead_wrapper_registered_until_tree_cleanup() {
    let mut command = if cfg!(windows) {
        let mut command = std::process::Command::new("cmd");
        command.args(["/C", "exit 0"]);
        command
    } else {
        let mut command = std::process::Command::new("sh");
        command.args(["-c", "exit 0"]);
        command
    };
    let mut child = command.spawn().expect("spawn short-lived wrapper");
    let pid = child.id();
    child.wait().expect("wait for short-lived wrapper");
    let run = PersistedDaemonRun {
        pid,
        run_id: Some("rehydrate-dead".to_string()),
        agent_name: Some("codex".to_string()),
        agent_preset_id: None,
        updated_at: "1".to_string(),
        ..test_empty_persisted_daemon_run()
    };
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let key = "run:rehydrate-dead";

    let loaded =
        rehydrate_daemon_run_registry_from_persisted_runs(&registry, vec![run], None, None, false)
            .await;

    assert_eq!(loaded, 1);
    assert!(
        registry.lock().await.contains_key(key),
        "dead wrapper evidence must survive rehydrate until descendant cleanup"
    );
    let exits = collect_finished_daemon_children(&registry).await;
    assert_eq!(exits.len(), 1);
    assert_eq!(exits[0].registry_key.as_deref(), Some(key));
    assert!(
        registry.lock().await.contains_key(key),
        "cleaned run remains retryable until terminal reporting succeeds"
    );

    remove_daemon_run_child(&registry, key, "test_cleanup").await;
}

#[cfg(unix)]
#[tokio::test]
async fn daemon_rehydrate_adopts_live_persisted_run_before_snapshot() {
    let temp_dir = std::env::temp_dir().join(format!(
        "xmatrix-daemon-rehydrate-test-{}",
        uuid::Uuid::new_v4()
    ));
    fs::create_dir_all(&temp_dir).expect("create rehydrate test dir");
    let mut child = std::process::Command::new("sh")
        .args(["-c", "sleep 30"])
        .spawn()
        .expect("spawn live child");
    let pid = child.id();
    let raw_capability = "rehydrate-auth-capability";
    let capability_key = daemon_capability_key(raw_capability);
    let run = PersistedDaemonRun {
        pid,
        cwd: Some(temp_dir.clone()),
        run_id: Some("run:pre-restart".to_string()),
        execution_key: Some("execution-pre-restart".to_string()),
        agent_id: Some("agent:pre-restart".to_string()),
        agent_name: Some("codex-test".to_string()),
        agent_preset_id: None,
        auth_capability: Some(capability_key.clone()),
        request_context: Some(super::DaemonRequestAgentContext {
            agent_id: Some("agent:pre-restart".to_string()),
            agent_name: "codex-test".to_string(),
            space_id: "space:pre-restart".to_string(),
            approval_channel_id: Some("channel:pre-restart".to_string()),
            channel_id: "channel:pre-restart".to_string(),
            run_id: Some("run:pre-restart".to_string()),
            execution_key: Some("execution-pre-restart".to_string()),
            workspace_cwd: temp_dir.display().to_string(),
            admitted_secrets: None,
        }),
        stdout_log_path: Some(temp_dir.join("run-pre-restart.out.log")),
        stderr_log_path: Some(temp_dir.join("run-pre-restart.err.log")),
        updated_at: "1".to_string(),
        ..test_empty_persisted_daemon_run()
    };
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let auth_broker = test_daemon_auth_broker();
    let capabilities = auth_broker.capabilities.clone();

    let loaded = rehydrate_daemon_run_registry_from_persisted_runs(
        &registry,
        vec![run],
        Some(&auth_broker),
        None,
        false,
    )
    .await;

    assert_eq!(loaded, 1);
    assert!(registry.lock().await.contains_key("run:run:pre-restart"));
    {
        let restored = capabilities.lock().expect("auth capabilities");
        assert_eq!(
            restored.len(),
            1,
            "rehydration restores one exact-scope proof"
        );
        assert!(restored.contains_key(&capability_key));
        assert!(!restored.contains_key(raw_capability));
    }
    assert!(
        take_daemon_agent_auth_grant(&capabilities, raw_capability).is_some(),
        "the surviving wrapper's raw capability must satisfy the persisted verifier"
    );
    assert!(take_daemon_agent_auth_grant(&capabilities, "wrong-capability").is_none());
    assert_daemon_registry_snapshot(&registry, "run:pre-restart", pid).await;

    remove_daemon_run_child(&registry, "run:run:pre-restart", "test_cleanup").await;
    assert!(
        capabilities.lock().expect("auth capabilities").is_empty(),
        "dropping a rehydrated child must revoke its restored daemon auth grant"
    );

    child.kill().expect("kill live child");
    let _ = child.wait();
    let _ = fs::remove_dir_all(temp_dir);
}

#[cfg(unix)]
#[tokio::test]
async fn daemon_registry_recovers_live_child_from_recent_sidecar() {
    let temp_dir = std::env::temp_dir().join(format!(
        "xmatrix-daemon-sidecar-test-{}",
        uuid::Uuid::new_v4()
    ));
    fs::create_dir_all(&temp_dir).expect("create sidecar test dir");
    let mut child = std::process::Command::new("sh")
        .args(["-c", "sleep 30"])
        .spawn()
        .expect("spawn live child");
    let pid = child.id();
    let status_file_path = temp_dir.join("run-test-sidecar.status.json");
    let marker = DaemonRunStatusMarker {
        phase: "codex_app_ready".to_string(),
        pid,
        updated_at_millis: u64::MAX,
        ..test_daemon_status_marker()
    };
    assert!(persist_daemon_run_status_marker(&status_file_path, &marker));
    let raw_auth_capability = "sidecar-auth-capability";
    let raw_request_capability = "sidecar-request-capability";
    let auth_capability_key = daemon_capability_key(raw_auth_capability);
    let request_capability_key = daemon_capability_key(raw_request_capability);
    let run = PersistedDaemonRun {
        pid,
        cwd: Some(temp_dir.clone()),
        run_id: Some("run:test-sidecar".to_string()),
        execution_key: Some("execution-test-sidecar".to_string()),
        agent_id: Some("agent:test-sidecar".to_string()),
        agent_name: Some("codex-test".to_string()),
        agent_preset_id: None,
        auth_capability: Some(auth_capability_key.clone()),
        request_capability: Some(request_capability_key.clone()),
        request_context: Some(super::DaemonRequestAgentContext {
            agent_id: Some("agent:test-sidecar".to_string()),
            agent_name: "codex-test".to_string(),
            space_id: "space:test-sidecar".to_string(),
            approval_channel_id: Some("channel:test-sidecar".to_string()),
            channel_id: "channel:test-sidecar".to_string(),
            run_id: Some("run:test-sidecar".to_string()),
            execution_key: Some("execution-test-sidecar".to_string()),
            workspace_cwd: temp_dir.display().to_string(),
            admitted_secrets: None,
        }),
        status_file_path: Some(status_file_path),
        stdout_log_path: Some(temp_dir.join("run-test-sidecar.out.log")),
        stderr_log_path: Some(temp_dir.join("run-test-sidecar.err.log")),
        updated_at: "1".to_string(),
        ..test_empty_persisted_daemon_run()
    };
    assert!(persist_daemon_run_sidecar(&run));
    let sidecar_path = daemon_run_sidecar_path(&run).expect("sidecar path");
    assert!(sidecar_path.exists());
    {
        use std::os::unix::fs::PermissionsExt as _;
        let mode = fs::metadata(&sidecar_path)
            .expect("sidecar metadata")
            .permissions()
            .mode();
        assert_eq!(mode & 0o777, 0o600);
        fs::set_permissions(&temp_dir, fs::Permissions::from_mode(0o770))
            .expect("make recovery directory group-accessible");
    }

    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let auth_broker = test_daemon_auth_broker();
    let capabilities = auth_broker.capabilities.clone();
    let request_broker = test_daemon_request_broker(Vec::new());
    let rejected = recover_daemon_run_registry_from_sidecars_in_dir(
        &registry,
        &temp_dir,
        Some(&auth_broker),
        Some(&request_broker),
        false,
    )
    .await;
    assert_eq!(
        rejected, 0,
        "group-writable run directories must not recover process control"
    );
    {
        use std::os::unix::fs::PermissionsExt as _;
        fs::set_permissions(&temp_dir, fs::Permissions::from_mode(0o700))
            .expect("make recovery directory owner-only");
    }
    let recovered = recover_daemon_run_registry_from_sidecars_in_dir(
        &registry,
        &temp_dir,
        Some(&auth_broker),
        Some(&request_broker),
        false,
    )
    .await;

    assert_eq!(recovered, 1);
    let recovered_again = recover_daemon_run_registry_from_sidecars_in_dir(
        &registry,
        &temp_dir,
        Some(&auth_broker),
        Some(&request_broker),
        false,
    )
    .await;
    assert_eq!(
        recovered_again, 0,
        "existing sidecar entries should restore grants without duplicating registry entries"
    );
    assert!(registry.lock().await.contains_key("run:run:test-sidecar"));
    {
        let restored = capabilities.lock().expect("auth capabilities");
        assert_eq!(restored.len(), 1);
        assert!(restored.contains_key(&auth_capability_key));
        assert!(!restored.contains_key(raw_auth_capability));
    }
    assert!(
        take_daemon_agent_auth_grant(&capabilities, raw_auth_capability).is_some(),
        "the surviving auth proof should work after sidecar recovery"
    );
    {
        let request_capabilities = request_broker
            .agent_capabilities
            .lock()
            .expect("request capabilities");
        assert!(request_capabilities.contains_key(&request_capability_key));
        assert!(!request_capabilities.contains_key(raw_request_capability));
        let context = request_capabilities
            .values()
            .next()
            .expect("rotated request grant should be available immediately");
        assert_eq!(context.agent_id.as_deref(), Some("agent:test-sidecar"));
        assert_eq!(context.channel_id, "channel:test-sidecar");
        assert_eq!(request_capabilities.len(), 1);
    }
    assert_daemon_registry_snapshot(&registry, "run:test-sidecar", pid).await;

    remove_daemon_run_child(&registry, "run:run:test-sidecar", "test_cleanup").await;
    assert!(
        capabilities.lock().expect("auth capabilities").is_empty(),
        "dropping a recovered child must revoke its restored daemon auth grant"
    );
    assert!(
        request_broker
            .agent_capabilities
            .lock()
            .expect("request capabilities")
            .is_empty(),
        "dropping a recovered child must revoke its restored daemon request grant"
    );

    child.kill().expect("kill live child");
    let _ = child.wait();
    let _ = fs::remove_dir_all(temp_dir);
}

#[cfg(unix)]
#[tokio::test]
async fn daemon_registry_rejects_sidecar_without_matching_process_heartbeat() {
    let temp_dir = std::env::temp_dir().join(format!(
        "xmatrix-daemon-sidecar-mismatch-test-{}",
        uuid::Uuid::new_v4()
    ));
    fs::create_dir_all(&temp_dir).expect("create sidecar mismatch test dir");
    {
        use std::os::unix::fs::PermissionsExt as _;
        fs::set_permissions(&temp_dir, fs::Permissions::from_mode(0o700))
            .expect("make mismatch test directory owner-only");
    }
    let mut child = std::process::Command::new("sh")
        .args(["-c", "sleep 30"])
        .spawn()
        .expect("spawn live child");
    let pid = child.id();
    let status_file_path = temp_dir.join("run-test-mismatch.status.json");
    let marker = DaemonRunStatusMarker {
        phase: "codex_app_ready".to_string(),
        pid: pid.saturating_add(1),
        updated_at_millis: u64::MAX,
        ..test_daemon_status_marker()
    };
    assert!(persist_daemon_run_status_marker(&status_file_path, &marker));
    let run = PersistedDaemonRun {
        pid,
        cwd: Some(temp_dir.clone()),
        run_id: Some("run:test-mismatch".to_string()),
        agent_name: Some("codex-test".to_string()),
        agent_preset_id: None,
        status_file_path: Some(status_file_path),
        updated_at: "1".to_string(),
        ..test_empty_persisted_daemon_run()
    };
    assert!(persist_daemon_run_sidecar(&run));

    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let recovered =
        recover_daemon_run_registry_from_sidecars_in_dir(&registry, &temp_dir, None, None, false)
            .await;

    assert_eq!(recovered, 0);
    assert!(registry.lock().await.is_empty());

    child.kill().expect("kill live child");
    let _ = child.wait();
    let _ = fs::remove_dir_all(temp_dir);
}

#[test]
fn daemon_run_status_heartbeat_preserves_state_and_refreshes_pid() {
    let temp_dir = TempDir::new("daemon-heartbeat");
    let path = temp_dir.join("run-heartbeat.status.json");
    let marker = DaemonRunStatusMarker {
        phase: "turn_completed".to_string(),
        completed: true,
        delivered: true,
        detail: Some("message-1".to_string()),
        model: Some("gpt-test".to_string()),
        pid: 1,
        updated_at_millis: 1,
        ..test_daemon_status_marker()
    };
    assert!(persist_daemon_run_status_marker(&path, &marker));

    assert!(refresh_daemon_run_status_heartbeat(&path));
    let refreshed = read_daemon_run_status_marker(Some(&path)).expect("refreshed marker");
    assert_eq!(refreshed.phase, marker.phase);
    assert_eq!(refreshed.completed, marker.completed);
    assert_eq!(refreshed.delivered, marker.delivered);
    assert_eq!(refreshed.detail, marker.detail);
    assert_eq!(refreshed.model, marker.model);
    assert_eq!(refreshed.pid, std::process::id());
    assert!(refreshed.updated_at_millis > marker.updated_at_millis);
}

/// One plain Codex spawn request; tests change the fields they are about.
fn daemon_test_spawn_request() -> super::DaemonSpawnRequest {
    super::DaemonSpawnRequest {
        registration: None,
        launch_id: None,
        request_id: "request-a".to_string(),
        space_id: "space-a".to_string(),
        run_id: Some("run-a".to_string()),
        instance_id: Some("instance-a".to_string()),
        launcher_id: None,
        materializer_id: None,
        execution_key: Some("exec-a".to_string()),
        workspace: protocol::DaemonSpawnWorkspace {
            managed_key: None,
            location: protocol::WorkspaceLocation {
                owner_user_id: "owner-a".to_string(),
                machine_id: "machine-a".to_string(),
                hostname: None,
                canonical_cwd: "C:/workspace-a".to_string(),
                display_name: "workspace-a".to_string(),
                repo_root: None,
                git_remote: None,
                git_branch: None,
            },
            runtimes_seen: vec![],
            bound_channel_ids: vec![],
            visibility: "private".to_string(),
            created_at: "1".to_string(),
            updated_at: "1".to_string(),
            last_seen_at: "1".to_string(),
            metadata: None,
        },
        management_space_id: None,
        channel_id: "channel-a".to_string(),
        runtime: "codex".to_string(),
        runtime_args: vec![],
        agent_backend: None,
        agent_preset_id: None,
        harness: None,
        agent_acp_args: vec![],
        access: None,
        agent_name: "codex-a".to_string(),
        identity_id: None,
        role_initial_prompt: None,
        bootstrap_prompts: None,
        working_mode: None,
        space_rules_page_id: None,
        connected_apps: Vec::new(),
        resume: false,
        resume_instance_id: None,
        resume_session_key: Some("session-a".to_string()),
        repo_identity: None,
        repo_key_id: None,
        slot_id: None,
        resume_worktree_bootstrap: false,
        handoff_transfer: false,
        handoff_source_instance_id: None,
        handoff_source_resume_session_key: None,
        handoff_context: None,
        handoff_package: None,
        goal: None,
        run_worktree: false,
        remote_repo: None,
        source_message_id: Some("message-a".to_string()),
        initial_message_source: None,
        requested_model: None,
        checkout_repo: None,
        preferred_model: None,
        requested_effort: None,
        requested_parameters: None,
        prompt: "test".to_string(),
        attachments: None,
        relay_lease: None,
        inline_launch_context: None,
    }
}

#[test]
fn step2_inline_spawn_protocols_extract_admission_bound_context_and_advertise_capabilities() {
    assert!(
        super::DAEMON_CAPABILITIES.contains(
            &xmatrix_cli_core::machine_daemon_connection::MACHINE_SPAWN_INLINE_AUTH_CAPABILITY
        )
    );
    assert!(super::DAEMON_CAPABILITIES.contains(
        &xmatrix_cli_core::machine_daemon_connection::MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY
    ));

    let spawn_with = |inline_admission, inline_launch_context| {
        serde_json::from_value::<xmatrix_cli_core::machine_daemon_connection::MachineDaemonCommand>(
            serde_json::json!({
                "type": "machine_spawn_agent",
                "requestId": "req-inline-1",
                "spaceId": "space-a",
                "channelId": "channel-a",
                "runtime": "codex",
                "agentName": "codex-a",
                "prompt": "hello",
                "workspace": {
                    "ownerUserId": "owner-a",
                    "machineId": "machine-a",
                    "canonicalCwd": "/work",
                    "displayName": "work",
                    "visibility": "private",
                    "createdAt": "1",
                    "updatedAt": "1",
                    "lastSeenAt": "1"
                },
                "inlineAdmission": inline_admission,
                "inlineLaunchContext": inline_launch_context
            }),
        )
        .expect("spawn command")
    };

    let valid = spawn_with(
        Some(serde_json::json!({
            "leaseUntil": "2026-12-01T00:01:00.000Z",
            "token": "run-jwt-inline",
            "expiresIn": 3600,
            "principal": { "runId": "run-1" }
        })),
        Some(serde_json::json!({
            "text": "Recent channel context",
            "throughSequence": 42
        })),
    );
    assert_eq!(
        super::inline_spawn_admission_token(&valid).as_deref(),
        Some("run-jwt-inline")
    );
    let intent = super::DaemonSpawnRequest::from_command(valid).expect("spawn request");
    let serialized = intent
        .inline_launch_context
        .as_deref()
        .expect("inline launch context");
    assert!(serialized.contains("\"throughSequence\":42"));

    let empty_lease = spawn_with(
        Some(serde_json::json!({
            "leaseUntil": "   ",
            "token": "run-jwt-inline"
        })),
        None,
    );
    assert!(super::inline_spawn_admission_token(&empty_lease).is_none());

    let missing = spawn_with(None, None);
    assert!(super::inline_spawn_admission_token(&missing).is_none());

    let oversized = serde_json::json!({ "text": "x".repeat(512) });
    assert!(super::serialize_inline_launch_context(Some(oversized.clone()), 128).is_none());
    assert!(super::serialize_inline_launch_context(Some(oversized), 1024).is_some());

    let large_channel = serde_json::json!({
        "text": "c".repeat(300 * 1024),
        "throughSequence": 392
    });
    let large_json = super::serialize_inline_launch_context(
        Some(large_channel),
        super::INLINE_LAUNCH_CONTEXT_MAX_BYTES,
    )
    .expect("large launch context should not be dropped at env var limits");

    let aborted = super::write_inline_launch_context_file(Some(&large_json));
    let aborted_path = aborted.path().expect("temp file created").to_path_buf();
    assert!(aborted_path.exists());
    drop(aborted);
    assert!(!aborted_path.exists());

    let mut handed_off = super::write_inline_launch_context_file(Some(&large_json));
    let handed_off_path = handed_off.path().expect("temp file created").to_path_buf();
    handed_off.hand_off_to_child();
    drop(handed_off);
    assert!(handed_off_path.exists());
    let _ = std::fs::remove_file(&handed_off_path);
}

#[test]
fn daemon_repo_pool_authority_admits_reborn_and_handoff_only() {
    let slot = |intent: super::DaemonSpawnRequest| super::DaemonSpawnRequest {
        repo_identity: Some("github.com/acme/app".to_string()),
        repo_key_id: Some("b".repeat(64)),
        slot_id: Some("c".repeat(32)),
        run_worktree: true,
        remote_repo: Some("acme/app".to_string()),
        ..intent
    };
    assert!(!super::daemon_repo_pool_authority(&daemon_test_spawn_request()).unwrap());
    // A reborn resumes its retained slot.
    assert!(
        super::daemon_repo_pool_authority(&slot(super::DaemonSpawnRequest {
            resume: true,
            ..daemon_test_spawn_request()
        }))
        .unwrap()
    );
    // A same-machine handoff transfers it to a new Instance without resuming.
    assert!(
        super::daemon_repo_pool_authority(&slot(super::DaemonSpawnRequest {
            handoff_transfer: true,
            ..daemon_test_spawn_request()
        }))
        .unwrap()
    );
    // Any other spawn naming a slot is refused, as is a partial or misplaced one.
    assert!(super::daemon_repo_pool_authority(&slot(daemon_test_spawn_request())).is_err());
    assert!(
        super::daemon_repo_pool_authority(&super::DaemonSpawnRequest {
            slot_id: Some("c".repeat(32)),
            resume: true,
            ..daemon_test_spawn_request()
        })
        .is_err()
    );
    assert!(
        super::daemon_repo_pool_authority(&super::DaemonSpawnRequest {
            run_worktree: false,
            handoff_transfer: true,
            ..slot(daemon_test_spawn_request())
        })
        .is_err()
    );
}

#[tokio::test]
async fn daemon_spawn_claim_blocks_duplicate_inflight_request() {
    assert_eq!(
        daemon_spawn_claim_key(Some("run-a"), Some("exec-a")).as_deref(),
        Some("run:run-a")
    );
    assert_eq!(
        daemon_spawn_claim_key(None, Some("exec-a")).as_deref(),
        Some("execution:exec-a")
    );

    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let inflight: DaemonSpawnInflight = Arc::new(tokio::sync::Mutex::new(HashSet::new()));
    let intent = daemon_test_spawn_request();

    let first_key = match claim_daemon_spawn(&registry, &inflight, &intent, None, None).await {
        DaemonSpawnClaim::Claimed(Some(key)) => key,
        _ => panic!("first claim should reserve the run key"),
    };
    assert!(matches!(
        claim_daemon_spawn(&registry, &inflight, &intent, None, None).await,
        DaemonSpawnClaim::Inflight
    ));

    release_daemon_spawn_claim(&inflight, Some(first_key)).await;
    let second_key = match claim_daemon_spawn(&registry, &inflight, &intent, None, None).await {
        DaemonSpawnClaim::Claimed(Some(key)) => key,
        _ => panic!("released claim should be reservable again"),
    };
    release_daemon_spawn_claim(&inflight, Some(second_key)).await;

    registry.lock().await.insert(
        "run:run-a".to_string(),
        DaemonRunChild {
            pid: std::process::id(),
            run_id: intent.run_id.clone(),
            execution_key: intent.execution_key.clone(),
            instance_id: intent.instance_id.clone(),
            resume_session_key: intent.resume_session_key.clone(),
            agent_name: Some(intent.agent_name.clone()),
            agent_preset_id: None,
            ..test_empty_daemon_run_child()
        },
    );
    assert_existing_daemon_claim(&registry, &inflight, &intent).await;
    {
        let mut guard = registry.lock().await;
        let legacy = guard
            .get_mut("run:run-a")
            .expect("registered duplicate fixture");
        legacy.instance_id = None;
        legacy.resume_session_key = None;
    }
    assert_existing_daemon_claim(&registry, &inflight, &intent).await;
    {
        let mut guard = registry.lock().await;
        let current = guard
            .get_mut("run:run-a")
            .expect("registered duplicate fixture");
        current.instance_id = intent.instance_id.clone();
        current.resume_session_key = intent.resume_session_key.clone();
    }
    let mut conflicting_intent = intent;
    conflicting_intent.instance_id = Some("instance-conflict".to_string());
    assert!(matches!(
        claim_daemon_spawn(&registry, &inflight, &conflicting_intent, None, None).await,
        DaemonSpawnClaim::Conflict
    ));
}

async fn initialized_codex_fixture(mode: &str) -> CodexAppSession {
    let cwd = env!("CARGO_MANIFEST_DIR");
    let mut session = CodexAppSession::spawn_stdio_with_prefix_args(
        "node",
        &[goal_runtime_fixture_path(), mode.to_string()],
        Some(cwd),
        None,
    )
    .await
    .expect("spawn Codex fixture");
    session
        .initialize(Some(cwd), None, false)
        .await
        .expect("initialize Codex fixture");
    session
}

async fn submit_old_codex_test_turn(
    codex: &mut CodexAppSession,
    events: &mut tokio::sync::mpsc::UnboundedReceiver<AgentInstanceConnectionEvent>,
    pending: &mut VecDeque<AgentInstanceConnectionEvent>,
    agent: &SerializedAgent,
) -> super::InterruptibleCodexTurn {
    super::submit_codex_turn_interruptible(
        codex,
        events,
        pending,
        CodexTurnRequest {
            trace_channel_id: Some("chan-a"),
            interrupt_history_replay: true,
            ..CodexTurnRequest::new("old turn", agent)
        },
    )
    .await
}

fn goal_runtime_fixture_path() -> String {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("fixtures")
        .join("mock-goal-runtime.mjs")
        .to_string_lossy()
        .to_string()
}

async fn run_codex_fixture<F, Fut>(mode: &str, timeout_secs: u64, timeout_msg: &str, f: F)
where
    F: FnOnce(CodexAppSession) -> Fut,
    Fut: std::future::Future<Output = CodexAppSession>,
{
    tokio::time::timeout(Duration::from_secs(timeout_secs), async {
        let codex = initialized_codex_fixture(mode).await;
        let mut codex = f(codex).await;
        codex.shutdown().await;
    })
    .await
    .expect(timeout_msg);
}

#[tokio::test]
async fn codex_submit_turn_finishes_when_idle_precedes_turn_completed() {
    run_codex_fixture(
        "codex-turn-order",
        3,
        "wrapper waited for an impossible post-completion idle event",
        |mut codex| async move {
            let turn = codex
                .submit_turn(CodexTurnRequest::new(
                    "finish this fixture turn",
                    &test_serialized_agent("codex-turn-order"),
                ))
                .await
                .expect("turn/completed must finish the wrapper turn");
            assert_eq!(turn.local_output, "fixture complete");
            assert!(!turn.failed);
            codex
        },
    )
    .await;
}

#[tokio::test]
async fn codex_vendor_error_survives_combined_bootstrap_turn() {
    run_codex_fixture(
        "codex-turn-failure",
        5,
        "Codex failure fixture timed out",
        |mut codex| async move {
            // A renamed profile must not determine the error's vendor.
            let agent = test_serialized_agent("reviewer");
            let expected = "Codex error: This request was blocked by our safety systems. Reason: Potentially unintended activity.";
            let mut bootstrap = Some("bootstrap the channel".to_string());
            let prompt = super::codex_turn_with_bootstrap(&mut bootstrap, "reproduce the failure");
            let turn = codex
                .submit_turn(CodexTurnRequest::new(&prompt, &agent))
                .await
                .expect("vendor failure is a completed adapter result");
            assert!(turn.failed);
            assert!(!turn.restart_after_turn);
            assert_eq!(turn.failure_detail.as_deref(), Some(expected));
            assert!(bootstrap.is_none(), "bootstrap must be consumed exactly once");
            codex
        },
    )
    .await;
}

#[tokio::test]
async fn codex_channel_interrupt_yields_without_provider_completion() {
    let mode = "codex-interrupt-no-completion";
    run_codex_fixture(
        mode,
        3,
        "wrapper waited for turn/completed after native interruption",
        |mut codex| async move {
            let mut event_rx = test_event_after(
                Duration::from_millis(100),
                interrupting_channel_message_event("m2", "chan-a", "continue now"),
                "deliver interrupting channel message",
            );
            let mut pending = VecDeque::new();
            let agent = test_serialized_agent(mode);
            let result =
                submit_old_codex_test_turn(&mut codex, &mut event_rx, &mut pending, &agent).await;
            assert_interrupted_for(&result, &pending, "m2");
            codex
        },
    )
    .await;
}

/// A steer Codex refuses, as when its turn just ended, does not cancel the
/// turn: the message waits as the next input, so it is never lost.
#[tokio::test]
async fn codex_rejected_steer_waits_for_the_next_turn() {
    let mode = "codex-steer-rejected";
    run_codex_fixture(
        mode,
        3,
        "the turn with a rejected steer did not end",
        |mut codex| async move {
            let mut event_rx = test_event_after(
                Duration::from_millis(100),
                steering_channel_message_event("m2", "chan-a", "also check the docs"),
                "deliver steering channel message",
            );
            let mut pending = VecDeque::new();
            let agent = test_serialized_agent(mode);
            let result =
                submit_old_codex_test_turn(&mut codex, &mut event_rx, &mut pending, &agent).await;
            assert!(!matches!(result, super::InterruptibleCodexTurn::Interrupted));
            assert!(matches!(
                pending.front(),
                Some(AgentInstanceConnectionEvent::Server(
                    AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
                )) if message.message_id == "m2"
            ));
            codex
        },
    )
    .await;
}

/// The turn yielded to `message_id`, which waits as the next input.
fn assert_interrupted_for(
    result: &super::InterruptibleCodexTurn,
    pending: &VecDeque<AgentInstanceConnectionEvent>,
    message_id: &str,
) {
    assert!(matches!(result, super::InterruptibleCodexTurn::Interrupted));
    assert!(matches!(
        pending.front(),
        Some(AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
        )) if message.message_id == message_id
    ));
}

fn steering_channel_message_event(
    message_id: &str,
    channel_id: &str,
    body: &str,
) -> AgentInstanceConnectionEvent {
    channel_live_event(
        test_channel_message(message_id, channel_id, body),
        Some(true),
        Some(true),
    )
}

#[tokio::test]
async fn codex_steered_message_joins_the_running_turn() {
    run_codex_fixture("codex-steer", 5, "steered Codex turn timed out", |mut codex| async move {
        // The relay stays open after the message, as a live one does.
        let (event_tx, mut event_rx) = tokio::sync::mpsc::unbounded_channel();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(100)).await;
            event_tx
                .send(steering_channel_message_event("m2", "chan-a", "also check the docs"))
                .expect("deliver steering channel message");
            tokio::time::sleep(Duration::from_secs(10)).await;
        });
        let mut pending = VecDeque::new();
        let agent = test_serialized_agent("codex-steer");
        let result =
            submit_old_codex_test_turn(&mut codex, &mut event_rx, &mut pending, &agent).await;

        let turn = match result {
            super::InterruptibleCodexTurn::Completed(Ok(turn)) => turn,
            super::InterruptibleCodexTurn::Completed(Err(err)) => panic!("turn failed: {err}"),
            _ => panic!("the steered turn did not complete"),
        };
        assert_eq!(turn.local_output, "answered the steer");
        assert!(pending.is_empty(), "the steered message was queued: {pending:?}");
        codex
    })
    .await;
}

#[tokio::test]
async fn codex_shutdown_interrupts_and_quiesces_active_turn_before_exit() {
    run_codex_fixture(
        "codex-interrupt-no-completion",
        3,
        "graceful shutdown waited for turn/completed instead of idle",
        |mut codex| async move {
            let mut event_rx = test_event_after(
                Duration::from_millis(100),
                AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ShutdownRequested {
                    reason: Some("reborn".to_string()),
                }),
                "deliver shutdown request",
            );
            let mut pending = VecDeque::new();
            let agent = test_serialized_agent("codex-graceful-shutdown");
            let result =
                submit_old_codex_test_turn(&mut codex, &mut event_rx, &mut pending, &agent).await;

            assert!(matches!(
                result,
                super::InterruptibleCodexTurn::Shutdown(reason) if reason == "reborn"
            ));
            assert!(
                codex.active_turn.lock().expect("active turn lock").is_none(),
                "Codex must report idle before shutdown proceeds"
            );
            codex
        },
    )
    .await;
}

#[tokio::test]
async fn codex_shutdown_forces_exit_when_native_interrupt_never_quiesces() {
    run_codex_fixture(
        "codex-interrupt-no-ack",
        super::CODEX_SHUTDOWN_INTERRUPT_GRACE_SECS + 2,
        "unresponsive Codex prevented forced shutdown",
        |mut codex| async move {
            let mut event_rx = test_event_after(
                Duration::from_millis(100),
                AgentInstanceConnectionEvent::Server(
                    AgentInstanceServerMessage::ShutdownRequested {
                        reason: Some("stop".to_string()),
                    },
                ),
                "deliver shutdown request",
            );
            let mut pending = VecDeque::new();
            let agent = test_serialized_agent("codex-forced-shutdown");
            let started = std::time::Instant::now();
            let result =
                submit_old_codex_test_turn(&mut codex, &mut event_rx, &mut pending, &agent).await;

            assert!(matches!(
                result,
                super::InterruptibleCodexTurn::Shutdown(reason) if reason == "stop"
            ));
            assert!(
                started.elapsed()
                    >= Duration::from_secs(super::CODEX_SHUTDOWN_INTERRUPT_GRACE_SECS),
                "shutdown must give Codex its bounded interrupt grace period"
            );
            codex
        },
    )
    .await;
}

#[tokio::test]
async fn codex_submit_turn_drops_session_quota_snapshots_before_presence_updates() {
    run_codex_fixture(
        "codex-session-rate-limit-turn",
        3,
        "session quota snapshot fixture timed out",
        |mut codex| async move {
            let turn = codex
                .submit_turn(CodexTurnRequest::new(
                    "finish this session rate-limit fixture turn",
                    &test_serialized_agent("codex-session-rate-limit"),
                ))
                .await
                .expect("session rate-limit fixture turn");
            assert_eq!(turn.local_output, "session rate limit fixture complete");
            assert!(
                turn.usage.and_then(|usage| usage.quota_usages).is_none(),
                "session-local quota snapshot must not reach PresenceUpdate"
            );
            codex
        },
    )
    .await;
}

#[tokio::test]
async fn codex_submit_turn_accepts_redirected_thread_events_for_the_active_turn() {
    run_codex_fixture(
        "codex-redirected-turn",
        3,
        "redirected active turn did not finish",
        |mut codex| async move {
            let turn = codex
                .submit_turn(CodexTurnRequest::new(
                    "finish this redirected fixture turn",
                    &test_serialized_agent("codex-redirected-turn"),
                ))
                .await
                .expect("redirected turn/completed must finish the wrapper turn");
            assert_eq!(turn.local_output, "redirected fixture complete");
            assert!(!turn.failed);
            codex
        },
    )
    .await;
}

#[tokio::test]
async fn codex_submit_turn_keeps_active_goal_open_across_continuations() {
    run_codex_fixture(
        "codex-goal-turn-order",
        3,
        "active Codex goal continuation did not finish",
        |mut codex| async move {
            let goal = codex
                .set_goal("finish both fixture turns")
                .await
                .ok()
                .and_then(|value| codex_goal_status_from_get_response(&value))
                .expect("set active fixture goal");
            let turn = codex
                .submit_turn(CodexTurnRequest {
                    initial_goal: Some(&goal),
                    ..CodexTurnRequest::new(
                        "start the fixture goal",
                        &test_serialized_agent("codex-goal-turn-order"),
                    )
                })
                .await
                .expect("goal continuation must reach its terminal turn");
            assert_eq!(turn.local_output, "completed goal output");
            assert_eq!(
                turn.goal.and_then(|goal| goal.status).as_deref(),
                Some("complete")
            );
            codex
        },
    )
    .await;
}

async fn submit_claude_text_turn(
    claude: &mut ClaudeStreamSession,
    prompt: &str,
) -> crate::runtime_claude_stream_session::ClaudeStreamOutcome {
    claude
        .submit_turn(
            prompt,
            vec![serde_json::json!({"type":"text","text":prompt})],
            "fixture-channel",
        )
        .await
}

async fn submit_acp_text_turn(
    session: &mut AcpSession,
    prompt: &str,
    goal_command: Option<&GoalCommand>,
    agent: &SerializedAgent,
) -> super::CodexTurnResult {
    session
        .submit_turn(
            prompt,
            vec![serde_json::json!({"type":"text","text":prompt})],
            None,
            goal_command,
            agent,
            None,
            None,
            None,
        )
        .await
        .expect("ACP fixture turn")
}

/// Credential-free adapter E2E: drive the real Codex app-server, Claude
/// stream-json, Grok ACP, and ZCode app-server clients against wire-level
/// subprocess fixtures. This catches command-mapping and response-shape
/// drift without depending on installed provider CLIs or network access.
#[tokio::test]
async fn provider_goal_adapters_round_trip_offline() {
    tokio::time::timeout(Duration::from_secs(20), async {
        require_node_fixture_runtime();

        let fixture = goal_runtime_fixture_path();
        let cwd = env!("CARGO_MANIFEST_DIR");
        let mut codex = initialized_codex_fixture("codex").await;
        let objective = "ship the provider-neutral goal path";
        let set = codex.set_goal(objective).await.expect("Codex goal set");
        let set_goal = codex_goal_status_from_get_response(&set).expect("Codex set goal");
        assert_eq!(set_goal.objective.as_deref(), Some(objective));
        assert_eq!(set_goal.status.as_deref(), Some("active"));
        assert_eq!(set_goal.tokens_used, Some(512));
        assert_eq!(set_goal.time_used_seconds, Some(31));
        assert_eq!(set_goal.iteration_count, Some(4));
        assert_eq!(set_goal.context_used, Some(768));
        assert_eq!(set_goal.tool_call_count, Some(3));
        assert_eq!(set_goal.reason.as_deref(), Some("fixture verification"));
        assert_eq!(set_goal.next_action.as_deref(), Some("fixture next action"));
        let paused = codex.pause_goal().await.expect("Codex goal pause");
        assert_eq!(
            codex_goal_status_from_get_response(&paused)
                .and_then(|goal| goal.status)
                .as_deref(),
            Some("paused")
        );
        let resumed = codex.resume_goal().await.expect("Codex goal resume");
        assert_eq!(
            codex_goal_status_from_get_response(&resumed)
                .and_then(|goal| goal.status)
                .as_deref(),
            Some("active")
        );
        codex.clear_goal().await.expect("Codex goal clear");
        let cleared = codex.get_goal().await.expect("Codex goal after clear");
        assert!(codex_goal_status_from_get_response(&cleared).is_none());
        codex.shutdown().await;

        let mut claude_agent = test_serialized_agent("claude-fixture");
        claude_agent.agent_type = "claude_code".to_string();
        let relay = Arc::new(AgentInstanceConnectionClient::new(
            "ws://127.0.0.1:9/ws".to_string(),
            "fixture-token".to_string(),
            claude_agent.name.clone(),
            claude_agent.agent_type.clone(),
            None,
        ));
        let mut claude = ClaudeStreamSession::new(
            "node",
            &[fixture.clone(), "claude".to_string()],
            Some(cwd),
            None,
            false,
            relay,
            claude_agent,
            None,
        );
        let set_command = GoalCommand::Set {
            objective: objective.to_string(),
        };
        let set_outcome =
            submit_claude_text_turn(&mut claude, &claude_goal_turn_input(&set_command, None)).await;
        assert!(matches!(set_outcome.status, ClaudeTurnStatus::Completed));
        let claude_goal = claude_goal_status_from_result_text(&set_outcome.answer)
            .expect("Claude native goal ack");
        assert_eq!(claude_goal.objective.as_deref(), Some(objective));
        assert_eq!(claude_goal.status.as_deref(), Some("active"));
        let get_outcome = submit_claude_text_turn(
            &mut claude,
            &claude_goal_turn_input(&GoalCommand::Get, Some(&claude_goal)),
        )
        .await;
        let claude_status = claude_goal_status_from_result_text(&get_outcome.answer)
            .expect("Claude native status ack");
        assert_eq!(claude_status.objective.as_deref(), Some(objective));
        let claude_resume_input = claude_goal_turn_input(&GoalCommand::Resume, Some(&claude_goal));
        assert_eq!(
            claude_resume_input,
            format!("Continue working on the current goal: {objective}")
        );
        let resume_outcome = submit_claude_text_turn(&mut claude, &claude_resume_input).await;
        assert!(matches!(resume_outcome.status, ClaudeTurnStatus::Completed));
        let clear_outcome = submit_claude_text_turn(
            &mut claude,
            &claude_goal_turn_input(&GoalCommand::Clear, Some(&claude_goal)),
        )
        .await;
        assert!(matches!(clear_outcome.status, ClaudeTurnStatus::Completed));
        let claude_cleared = claude_goal_status_from_result_text(&clear_outcome.answer)
            .expect("Claude native clear ack");
        assert_eq!(claude_cleared.status.as_deref(), Some("cleared"));
        claude.shutdown().await;

        let mut grok = AcpSession::spawn_stdio_with_prefix_args(
            "node",
            &[fixture, "grok".to_string()],
            &[],
            Some(cwd),
            AcpVendorConfig::grok(),
        )
        .await
        .expect("spawn Grok goal fixture");
        let presentation = grok
            .initialize(Some(cwd), None, false, None)
            .await
            .expect("initialize Grok goal fixture");
        assert_eq!(
            presentation
                .models
                .as_ref()
                .and_then(|models| models.first())
                .map(|model| model.id.as_str()),
            Some("grok-fixture")
        );
        let grok_agent = test_serialized_agent("grok-fixture");
        let grok_set = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&set_command, None),
            Some(&set_command),
            &grok_agent,
        )
        .await;
        let grok_goal = grok_set.goal.expect("Grok structured goal update");
        assert_eq!(grok_goal.objective.as_deref(), Some(objective));
        assert_eq!(grok_goal.status.as_deref(), Some("active"));
        let grok_get = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&GoalCommand::Get, Some(&grok_goal)),
            Some(&GoalCommand::Get),
            &grok_agent,
        )
        .await;
        assert_eq!(
            grok_get.goal.and_then(|goal| goal.objective).as_deref(),
            Some(objective)
        );
        let grok_pause = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&GoalCommand::Pause, Some(&grok_goal)),
            Some(&GoalCommand::Pause),
            &grok_agent,
        )
        .await;
        let grok_paused = grok_pause.goal.expect("Grok paused goal update");
        assert_eq!(grok_paused.status.as_deref(), Some("paused"));
        assert_eq!(grok_paused.active, Some(false));
        let grok_resume = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&GoalCommand::Resume, Some(&grok_paused)),
            Some(&GoalCommand::Resume),
            &grok_agent,
        )
        .await;
        let grok_resumed = grok_resume.goal.expect("Grok resumed goal update");
        assert_eq!(grok_resumed.objective.as_deref(), Some(objective));
        assert_eq!(grok_resumed.status.as_deref(), Some("active"));
        let grok_clear = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&GoalCommand::Clear, Some(&grok_resumed)),
            Some(&GoalCommand::Clear),
            &grok_agent,
        )
        .await;
        assert!(
            grok_clear
                .goal
                .as_ref()
                .is_some_and(goal_status_represents_absence),
            "Grok clear must normalize to an absent goal"
        );
        grok.shutdown().await;
    })
    .await
    .expect("offline provider goal adapters should not hang");
}

/// The ACP wire fixture in `mode`, driven through `tool`'s generic adapter.
async fn spawn_generic_acp_fixture(mode: &str, tool: &str) -> AcpSession {
    AcpSession::spawn_stdio_with_prefix_args(
        "node",
        &[goal_runtime_fixture_path(), mode.to_string()],
        &[],
        Some(env!("CARGO_MANIFEST_DIR")),
        AcpVendorConfig::generic(tool),
    )
    .await
    .expect("spawn generic ACP fixture")
}

#[tokio::test]
async fn acp_standby_claim_uses_the_empty_session_exactly_once() {
    require_node_fixture_runtime();
    let cwd = Some(env!("CARGO_MANIFEST_DIR"));
    let mut app = spawn_generic_acp_fixture("acp-standby", "dsh").await;
    app.handshake().await.unwrap();
    app.warm_up_session(cwd, true).await.unwrap();
    app.open_session(cwd, None, false, None).await.unwrap();
    let agent = test_serialized_agent("deepseek-fixture");
    let turn = submit_acp_text_turn(&mut app, "first question", None, &agent).await;
    assert_eq!(turn.local_output, "session-1 prompt 1");
    app.open_session(cwd, None, false, None).await.unwrap();
    assert_eq!(app.session_id.as_deref(), Some("session-2"));
    app.shutdown().await;
}

#[tokio::test]
async fn acp_standby_rejects_failed_warmup_and_never_reuses_a_different_workspace() {
    require_node_fixture_runtime();
    let cwd = Some(env!("CARGO_MANIFEST_DIR"));
    let mut failed = spawn_generic_acp_fixture("acp-quits", "dsh").await;
    failed.handshake().await.unwrap();
    assert!(failed.warm_up_session(cwd, false).await.is_err());
    failed.shutdown().await;

    let mut app = spawn_generic_acp_fixture("acp-standby", "dsh").await;
    app.handshake().await.unwrap();
    app.warm_up_session(cwd, false).await.unwrap();
    let other = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests");
    app.open_session(other.to_str(), None, false, None)
        .await
        .unwrap();
    assert_eq!(app.session_id.as_deref(), Some("session-2"));
    app.shutdown().await;
}

#[tokio::test]
async fn acp_standby_does_not_replace_a_resume_or_native_session_rules() {
    require_node_fixture_runtime();
    let cwd = Some(env!("CARGO_MANIFEST_DIR"));
    for (tool, resume, rules) in [
        ("dsh", true, None),
        ("antigravity", false, Some("Run-specific system rules")),
    ] {
        let mut app = spawn_generic_acp_fixture("acp-standby", tool).await;
        app.handshake().await.unwrap();
        app.warm_up_session(cwd, true).await.unwrap();
        app.open_session(cwd, None, resume, rules).await.unwrap();
        assert_eq!(app.session_id.as_deref(), Some("session-2"));
        app.shutdown().await;
    }
}

async fn run_generic_acp_fixture<F, Fut>(mode: &str, tool: &str, timeout_msg: &str, f: F)
where
    F: FnOnce(AcpSession, super::AgentPresentationSnapshot) -> Fut,
    Fut: std::future::Future<Output = AcpSession>,
{
    tokio::time::timeout(Duration::from_secs(10), async {
        require_node_fixture_runtime();
        let mut session = spawn_generic_acp_fixture(mode, tool).await;
        let presentation = session
            .initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None)
            .await
            .expect("initialize generic ACP fixture");
        let mut session = f(session, presentation).await;
        session.shutdown().await;
    })
    .await
    .expect(timeout_msg);
}

async fn open_generic_acp_fixture_result(
    mode: &str,
    tool: &str,
    timeout_msg: &str,
) -> xmatrix_cli_core::error::Result<super::AgentPresentationSnapshot> {
    require_node_fixture_runtime();
    let mut session = spawn_generic_acp_fixture(mode, tool).await;
    let opened = tokio::time::timeout(
        Duration::from_secs(10),
        session.initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None),
    )
    .await
    .expect(timeout_msg);
    session.shutdown().await;
    opened
}

/// Kimi adapter against its ACP wire fixture: configOptions presentation,
/// streaming output/usage, and kind-driven permission auto-approval.
#[tokio::test]
async fn generic_acp_session_streams_and_auto_approves_permission() {
    run_generic_acp_fixture(
        "acp",
        "kimi",
        "generic ACP fixture should not hang",
        |mut session, presentation| async move {
            assert_eq!(presentation.model.as_deref(), Some("kimi-fixture"));
            assert_eq!(presentation.effort.as_deref(), Some("high"));
            assert_eq!(presentation.models.as_ref().map(Vec::len), Some(1));
            let chips = presentation.status_chips.expect("Kimi presentation chips");
            for id in ["model", "effort", "mode"] {
                assert!(chips.iter().any(|chip| chip.id == id));
            }
            let agent = test_serialized_agent("kimi-fixture");
            let turn = submit_acp_text_turn(&mut session, "write a file", None, &agent).await;
            assert!(!turn.failed, "{:?}", turn.failure_detail);
            // approve_always comes from kind=="allow_always", not the optionId;
            // auth:false proves the generic path never called authenticate.
            assert_eq!(
                turn.local_output,
                "fixture acp reply (perm:approve_always,auth:false)"
            );
            assert_eq!(
                turn.usage.as_ref().and_then(|usage| usage.total_tokens),
                Some(13)
            );
            assert_kimi_fixture_usage(turn.usage.as_ref().expect("Kimi ACP turn usage"));
            session
        },
    )
    .await;
}

/// A prompt joined mid-turn (Antigravity) does not end the turn when the
/// agent answers the earlier prompt early: the turn ends with the joined one,
/// and its output carries what the joined prompt said.
#[tokio::test]
async fn acp_turn_joins_a_mid_turn_prompt_instead_of_ending() {
    run_generic_acp_fixture(
        "acp-steer",
        "antigravity",
        "a steered ACP turn should not hang",
        |mut session, _| async move {
            let interrupter = session.interrupter().expect("ACP interrupter");
            assert!(
                interrupter.can_steer(),
                "Antigravity advertises mid-turn steering"
            );
            let agent = test_serialized_agent("antigravity-fixture");
            let steer = async {
                tokio::time::sleep(Duration::from_millis(200)).await;
                interrupter
                    .steer_active_turn("the code word is PINEAPPLE")
                    .await
                    .expect("steer the running turn")
            };
            let turn = submit_acp_text_turn(&mut session, "work on it", None, &agent);
            let (turn, steered) = tokio::join!(turn, steer);
            assert!(steered, "Antigravity takes prompts mid-turn");
            assert!(!turn.failed, "{:?}", turn.failure_detail);
            assert_eq!(turn.local_output, "working;joined:PINEAPPLE");
            session
        },
    )
    .await;
}

async fn run_acp_interruptible_turn_with_mid_turn_events(
    session: &mut AcpSession,
    agent: &protocol::SerializedAgent,
    runtime_state: &AgentRuntimeStateTracker,
    events: Vec<(Duration, xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent)>,
) -> (
    crate::CodexTurnResult,
    VecDeque<xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent>,
) {
    let (event_tx, mut event_rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending_events = VecDeque::new();
    let mut materialized_images = Vec::new();
    let emitter = tokio::spawn(async move {
        for (delay, event) in events {
            tokio::time::sleep(delay).await;
            let _ = event_tx.send(event);
        }
    });
    let turn = crate::submit_acp_turn_interruptible(
        session,
        &mut event_rx,
        &mut pending_events,
        "work on it",
        vec![crate::acp_text_block("work on it")],
        None,
        None,
        true,
        agent,
        None,
        Some("channel-1"),
        runtime_state,
        None,
        &mut materialized_images,
    )
    .await
    .expect("interruptible ACP fixture turn");
    emitter.await.expect("emitter finished");
    (turn, pending_events)
}

async fn run_acp_interruptible_turn_with_mid_turn_event(
    session: &mut AcpSession,
    agent: &protocol::SerializedAgent,
    runtime_state: &AgentRuntimeStateTracker,
    mid_turn_event: xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent,
) -> (
    crate::CodexTurnResult,
    VecDeque<xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent>,
) {
    run_acp_interruptible_turn_with_mid_turn_events(
        session,
        agent,
        runtime_state,
        vec![(Duration::from_millis(120), mid_turn_event)],
    )
    .await
}

/// Drives one mid-turn `LocalCommand` goal steer against the Antigravity ACP
/// fixture whose `available_commands_update` arrives after `session/new`.
async fn run_acp_mid_turn_goal_steer_fixture(
    goal_body: &str,
) -> (
    crate::CodexTurnResult,
    Option<protocol::AgentGoalStatus>,
    VecDeque<xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent>,
) {
    require_node_fixture_runtime();
    let cwd = env!("CARGO_MANIFEST_DIR");
    let mut session = spawn_generic_acp_fixture("acp-steer-goal", "antigravity").await;
    let presentation = session
        .initialize(Some(cwd), None, false, None)
        .await
        .expect("initialize ACP steer-goal fixture");
    assert!(
        session.goal_profile().is_some(),
        "open_session must observe post-session/new available_commands_update"
    );
    assert!(
        session.goal_capabilities().iter().any(|cap| cap == "goal.set"),
        "goal.set must be advertised right after open_session"
    );
    assert!(
        presentation
            .commands
            .as_deref()
            .unwrap_or_default()
            .iter()
            .any(|cmd| cmd.token == "/goal"),
        "initial presentation snapshot must include /goal"
    );
    let agent = test_serialized_agent("antigravity-fixture");
    let runtime_state = AgentRuntimeStateTracker::for_current_run("antigravity_acp");
    let (turn, pending_events) = run_acp_interruptible_turn_with_mid_turn_event(
        &mut session,
        &agent,
        &runtime_state,
        xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::LocalCommand {
            body: goal_body.to_string(),
        },
    )
    .await;
    let current_goal = session.current_goal.clone();
    session.shutdown().await;
    (turn, current_goal, pending_events)
}

#[tokio::test]
async fn acp_open_session_observes_post_open_commands_and_steers_local_goal_mid_turn() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let (turn, current_goal, pending_events) =
            run_acp_mid_turn_goal_steer_fixture("/goal ship beta.81 and verify live").await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert!(
            pending_events.is_empty(),
            "LocalCommand must be steered mid-turn instead of parked in pending_events"
        );
        assert_eq!(
            turn.local_output,
            "working;joined:/goal ship beta.81 and verify live"
        );
        let goal = turn.goal.expect("steered goal must survive into turn result");
        assert_eq!(goal.active, Some(true));
        assert_eq!(goal.status.as_deref(), Some("active"));
        assert_eq!(
            goal.objective.as_deref(),
            Some("ship beta.81 and verify live")
        );
        assert_eq!(
            current_goal.as_ref().and_then(|g| g.objective.as_deref()),
            Some("ship beta.81 and verify live")
        );
    })
    .await
    .expect("mid-turn ACP goal steer test should not hang");
}

#[tokio::test]
async fn acp_mid_turn_steered_goal_observes_sentinel_completion() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let (turn, current_goal, pending_events) =
            run_acp_mid_turn_goal_steer_fixture("/goal FINISH_NOW verify end to end").await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert!(pending_events.is_empty());
        let goal = turn.goal.expect("completed goal in turn result");
        assert_eq!(goal.active, Some(false));
        assert_eq!(goal.status.as_deref(), Some("complete"));
        assert_eq!(
            goal.objective.as_deref(),
            Some("FINISH_NOW verify end to end")
        );
        assert_eq!(
            current_goal.as_ref().and_then(|g| g.status.as_deref()),
            Some("complete")
        );
    })
    .await
    .expect("mid-turn ACP goal completion test should not hang");
}

#[tokio::test]
async fn acp_mid_turn_redundant_local_goal_clear_and_self_echo_are_skipped() {
    tokio::time::timeout(Duration::from_secs(10), async {
        require_node_fixture_runtime();
        let cwd = env!("CARGO_MANIFEST_DIR");

        // Case 1: no active goal -> mid-turn `/goal clear` must not be steered or parked;
        // a real follow-up `/goal` steer still goes through and closes the fixture turn.
        {
            let mut session = spawn_generic_acp_fixture("acp-steer-goal", "antigravity").await;
            session
                .initialize(Some(cwd), None, false, None)
                .await
                .expect("initialize ACP steer-goal fixture");
            let agent = test_serialized_agent("antigravity-fixture");
            let runtime_state = AgentRuntimeStateTracker::for_current_run("antigravity_acp");
            let (turn, pending_events) = run_acp_interruptible_turn_with_mid_turn_events(
                &mut session,
                &agent,
                &runtime_state,
                vec![
                    (
                        Duration::from_millis(80),
                        xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::LocalCommand {
                            body: "/goal clear".to_string(),
                        },
                    ),
                    (
                        Duration::from_millis(80),
                        xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::LocalCommand {
                            body: "/goal ship fix".to_string(),
                        },
                    ),
                ],
            )
            .await;
            assert!(!turn.failed, "{:?}", turn.failure_detail);
            assert!(
                pending_events.is_empty(),
                "redundant local /goal clear must be consumed rather than parked"
            );
            assert_eq!(
                turn.local_output, "working;joined:/goal ship fix",
                "redundant local /goal clear must not be steered before the real goal"
            );
            assert_eq!(
                session
                    .current_goal
                    .as_ref()
                    .and_then(|g| g.objective.as_deref()),
                Some("ship fix")
            );
            session.shutdown().await;
        }

        // Case 2: active turn is already executing GoalCommand::Clear while current_goal is
        // still populated -> mid-turn self-echo `/goal clear` must not steer or loop, and
        // last_turn_goal_command records Clear so post-turn echoes are also dropped.
        {
            let mut session = spawn_generic_acp_fixture("acp-steer-goal", "antigravity").await;
            session
                .initialize(Some(cwd), None, false, None)
                .await
                .expect("initialize ACP steer-goal fixture");
            session.current_goal = Some(protocol::AgentGoalStatus {
                active: Some(true),
                objective: Some("watch PR #513".to_string()),
                status: Some("active".to_string()),
                ..Default::default()
            });
            session
                .shared_goal
                .set_current_goal(session.current_goal.clone());
            let agent = test_serialized_agent("antigravity-fixture");
            let runtime_state = AgentRuntimeStateTracker::for_current_run("antigravity_acp");
            let (event_tx, mut event_rx) = tokio::sync::mpsc::unbounded_channel();
            let mut pending_events = VecDeque::new();
            let mut materialized_images = Vec::new();
            let emitter = tokio::spawn(async move {
                tokio::time::sleep(Duration::from_millis(80)).await;
                let _ = event_tx.send(
                    xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::LocalCommand {
                        body: "/goal clear".to_string(),
                    },
                );
                // Follow with a normal steered channel message so the acp-steer-goal
                // fixture completes the primary turn; the redundant /goal clear must
                // never appear in the steered prompt output.
                tokio::time::sleep(Duration::from_millis(80)).await;
                let _ = event_tx.send(steering_channel_message_event(
                    "msg-finish-clear",
                    "channel-1",
                    "DONE_PING",
                ));
            });
            let clear_cmd = crate::GoalCommand::Clear;
            let turn = crate::submit_acp_turn_interruptible(
                &mut session,
                &mut event_rx,
                &mut pending_events,
                "Stop and cancel the current goal.",
                vec![crate::acp_text_block("Stop and cancel the current goal.")],
                None,
                Some(&clear_cmd),
                true,
                &agent,
                None,
                Some("channel-1"),
                &runtime_state,
                None,
                &mut materialized_images,
            )
            .await
            .expect("clear turn completes");
            emitter.await.expect("emitter finished");
            assert!(!turn.failed, "{:?}", turn.failure_detail);
            assert!(
                pending_events.is_empty(),
                "self-echo /goal clear during a Clear turn must be dropped"
            );
            assert!(
                !turn.local_output.contains("Stop and cancel the current goal.")
                    && !turn.local_output.contains("/goal clear"),
                "self-echo /goal clear must not steer another cancel prompt, got: {}",
                turn.local_output
            );
            assert!(
                turn.local_output.contains("DONE_PING"),
                "follow-up normal steer should complete the fixture turn, got: {}",
                turn.local_output
            );
            assert!(
                session.current_goal.is_none(),
                "Clear turn must settle with no active goal"
            );
            assert_eq!(
                session.shared_goal.last_turn_goal_command(),
                Some(crate::GoalCommand::Clear),
                "completed Clear turn must record last_turn_goal_command so post-turn echoes are also dropped"
            );
            assert!(
                session.shared_goal.active_goal_command().is_none(),
                "active_goal_command must be cleared once the turn finishes"
            );
            session.shutdown().await;
        }
    })
    .await
    .expect("redundant mid-turn goal clear test should not hang");
}

/// Any ACP agent — Grok included — accepts mid-turn prompts without a vendor
/// whitelist. When an agent queues the concurrent prompt and answers the
/// primary prompt first (Grok's ACP queue behavior), the turn stays open until
/// both prompts complete.
#[tokio::test]
async fn acp_grok_queues_mid_turn_prompt_without_vendor_whitelist() {
    tokio::time::timeout(Duration::from_secs(10), async {
        require_node_fixture_runtime();
        let cwd = env!("CARGO_MANIFEST_DIR");
        let mut session = crate::AcpSession::spawn_stdio_with_prefix_args(
            "node",
            &[goal_runtime_fixture_path(), "acp-steer-queue".to_string()],
            &[],
            Some(cwd),
            crate::AcpVendorConfig::grok(),
        )
        .await
        .expect("spawn grok ACP queue fixture");
        session
            .initialize(Some(cwd), None, false, None)
            .await
            .expect("initialize grok ACP queue fixture");
        let interrupter = session.interrupter().expect("ACP interrupter");
        assert!(
            interrupter.can_steer(),
            "Grok ACP uses the unified mid-turn steer path"
        );
        let agent = test_serialized_agent("grok-fixture");
        let steer = async {
            tokio::time::sleep(Duration::from_millis(120)).await;
            interrupter
                .steer_active_turn("check PROGRESS")
                .await
                .expect("send mid-turn prompt")
        };
        let turn = submit_acp_text_turn(&mut session, "work on it", None, &agent);
        let (turn, steered) = tokio::join!(turn, steer);
        assert!(steered);
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert_eq!(turn.local_output, "working;primary-done;queued:PROGRESS");
        session.shutdown().await;
    })
    .await
    .expect("Grok ACP queued mid-turn prompt test should not hang");
}

fn begin_acp_test_primary_turn(
    runtime_state: &AgentRuntimeStateTracker,
    channel_id: &str,
    message_id: &str,
) -> crate::AgentRuntimeTurnGuard {
    let primary_source = protocol::AgentRuntimeMessageSource {
        channel_id: channel_id.to_string(),
        message_id: message_id.to_string(),
        sequence: 1,
        entity_version: 1,
        body_hash: "a".repeat(64),
    };
    runtime_state.begin_message_turn(
        Some(channel_id),
        Some(message_id),
        1,
        vec![primary_source],
    )
}

fn active_execution_source_ids(runtime_state: &AgentRuntimeStateTracker) -> Vec<String> {
    runtime_state
        .snapshot()
        .execution
        .expect("active execution")
        .sources
        .into_iter()
        .map(|source| source.message_id)
        .collect()
}

fn pending_channel_message_ids(
    pending_events: &VecDeque<AgentInstanceConnectionEvent>,
) -> Vec<String> {
    pending_events
        .iter()
        .filter_map(|event| match event {
            AgentInstanceConnectionEvent::Server(
                AgentInstanceServerMessage::ChannelMessageReceived { message, .. },
            ) => Some(message.message_id.clone()),
            _ => None,
        })
        .collect()
}

async fn run_acp_steer_fixture(
    provider: &str,
    launcher: &str,
    agent_name: &str,
    trace_source: &str,
    event: AgentInstanceConnectionEvent,
) -> (
    crate::AcpSession,
    crate::AcpInterrupter,
    Vec<String>,
    crate::CodexTurnResult,
    VecDeque<AgentInstanceConnectionEvent>,
) {
    require_node_fixture_runtime();
    let cwd = env!("CARGO_MANIFEST_DIR");
    let mut session = spawn_generic_acp_fixture(provider, launcher).await;
    session
        .initialize(Some(cwd), None, false, None)
        .await
        .expect("initialize ACP steer fixture");
    let interrupter = session.interrupter().expect("ACP interrupter");
    let agent = test_serialized_agent(agent_name);
    let runtime_state = AgentRuntimeStateTracker::new(trace_source);
    let _turn_guard = begin_acp_test_primary_turn(&runtime_state, "channel-1", "m1");
    let (turn, pending_events) =
        run_acp_interruptible_turn_with_mid_turn_event(&mut session, &agent, &runtime_state, event)
            .await;
    let active_sources = active_execution_source_ids(&runtime_state);
    (session, interrupter, active_sources, turn, pending_events)
}

/// When an ACP agent rejects a concurrent mid-turn `session/prompt` with a
/// JSON-RPC error, the active turn completes undisturbed, mid-turn steering
/// disables itself for the rest of the session, the joined execution source is
/// rolled back, and the original event is restored to `pending_events` for the
/// next turn.
#[tokio::test]
async fn acp_rejected_mid_turn_steer_preserves_turn_defers_event_and_disables_steering() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let (mut session, interrupter, active_sources, turn, pending_events) =
            run_acp_steer_fixture(
                "acp-steer-rejected",
                "kimi",
                "kimi-fixture",
                "kimi_acp",
                steering_channel_message_event("m2", "channel-1", "what is the progress"),
            )
            .await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert_eq!(turn.local_output, "primary-done");
        assert!(
            !interrupter.can_steer(),
            "session must disable mid-turn steering after a JSON-RPC rejection"
        );
        assert!(
            !interrupter
                .steer_active_turn("second probe")
                .await
                .expect("declined steer"),
            "subsequent steers decline immediately without re-probing"
        );
        assert_eq!(
            pending_channel_message_ids(&pending_events),
            vec!["m2"],
            "rejected mid-turn event must be deferred to pending_events, got {pending_events:?}"
        );
        assert_eq!(
            active_sources,
            vec!["m1"],
            "rejected steer message must be unjoined from the primary execution"
        );
        session.shutdown().await;
    })
    .await
    .expect("rejected ACP steer fallback test should not hang");
}

/// Cursor CLI cancels the active prompt and immediately executes a concurrent
/// `session/prompt`, so xMatrix disables mid-turn steer for Cursor and leaves
/// non-interrupt messages queued in `pending_events` for the next turn.
#[tokio::test]
async fn cursor_acp_disables_mid_turn_steer_and_queues_non_interrupt_messages() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let non_interrupt = channel_live_event(
            test_channel_message("m2", "channel-1", "follow-up context"),
            Some(false),
            Some(true),
        );
        let (mut session, interrupter, active_sources, turn, pending_events) =
            run_acp_steer_fixture(
                "acp-steer-preempt-cancel",
                "cursor-agent",
                "cursor-fixture",
                "cursor_acp",
                non_interrupt,
            )
            .await;
        assert!(
            !interrupter.can_steer(),
            "Cursor ACP must disable mid-turn concurrent session/prompt steering"
        );
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert_eq!(turn.local_output, "working;primary-done");
        assert_eq!(
            pending_channel_message_ids(&pending_events),
            vec!["m2"],
            "non-interrupt mid-turn message on Cursor must queue cleanly for the next turn, got {pending_events:?}"
        );
        assert_eq!(
            active_sources,
            vec!["m1"],
            "queued mid-turn message must not join the running Cursor execution"
        );
        session.shutdown().await;
    })
    .await
    .expect("cursor mid-turn steer disable test should not hang");
}

/// Even for an ACP server not named `cursor`, if a concurrent steered
/// `session/prompt` causes the server to cancel the primary prompt without
/// xMatrix sending `session/cancel`, `submit_turn` must wait for the open
/// steered prompt to finish instead of rolling it back and re-sending it.
#[tokio::test]
async fn acp_preemptive_steer_cancel_waits_for_open_steer_instead_of_requeuing() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let (mut session, _interrupter, _active_sources, turn, pending_events) =
            run_acp_steer_fixture(
                "acp-steer-preempt-cancel",
                "kimi",
                "kimi-fixture",
                "kimi_acp",
                steering_channel_message_event("m2", "channel-1", "steer while running"),
            )
            .await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert_eq!(turn.local_output, "working;preempted-steer-done");
        assert!(
            pending_events.is_empty(),
            "running steered prompt must not be rolled back and re-queued, got {pending_events:?}"
        );
        session.shutdown().await;
    })
    .await
    .expect("preemptive steer cancel test should not hang");
}

/// Regression test for Antigravity ACP `-32603` cancel-race after a first steer
/// took over the turn (making `prompt_answered == true`): a second mid-turn
/// steer rejected with "the running prompt is being cancelled" must NOT fail
/// the turn or permanently disable steering; it must unjoin & defer the second
/// message, wait for the active cancelling steer to settle as cancelled, and
/// leave session steering enabled for the next turn.
#[tokio::test]
async fn acp_second_steer_rejected_while_cancelling_preserves_turn_and_keeps_steering_enabled() {
    tokio::time::timeout(Duration::from_secs(10), async {
        require_node_fixture_runtime();
        let cwd = env!("CARGO_MANIFEST_DIR");
        let mut session = spawn_generic_acp_fixture("acp-steer-cancel-race", "antigravity").await;
        session
            .initialize(Some(cwd), None, false, None)
            .await
            .expect("initialize cancel-race ACP fixture");
        let interrupter = session.interrupter().expect("ACP interrupter");
        let agent = test_serialized_agent("antigravity-fixture");
        let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
        let _turn_guard = begin_acp_test_primary_turn(&runtime_state, "channel-1", "m1");
        let versioned_steer = |id: &str, body: &str| {
            let mut msg = test_channel_message(id, "channel-1", body);
            msg.entity_version = Some(1);
            msg.body_hash = Some("b".repeat(64));
            channel_live_event(msg, Some(true), Some(true))
        };
        let (turn, pending_events) = run_acp_interruptible_turn_with_mid_turn_events(
            &mut session,
            &agent,
            &runtime_state,
            vec![
                (
                    Duration::from_millis(80),
                    versioned_steer("m2", "first steer"),
                ),
                (
                    Duration::from_millis(80),
                    versioned_steer("m3", "second steer during cancel"),
                ),
            ],
        )
        .await;
        assert!(
            crate::acp_turn_result_is_cancelled(&turn),
            "turn must settle as cancelled instead of failing with -32603, got {:?}",
            turn.failure_detail
        );
        assert!(
            interrupter.can_steer(),
            "transient cancelling rejection must not permanently disable session mid-turn steering"
        );
        assert_eq!(
            pending_channel_message_ids(&pending_events),
            vec!["m3"],
            "rejected steer during cancel must be deferred to pending_events, got {pending_events:?}"
        );
        assert_eq!(
            active_execution_source_ids(&runtime_state),
            vec!["m1", "m2"],
            "m3 must be unjoined while accepted m2 remains joined"
        );
        session.shutdown().await;
    })
    .await
    .expect("cancel-race ACP steer test should not hang");
}

/// Issuing `session/cancel` via `AgentTurnInterruptRequested` must immediately
/// pause mid-turn steering (including live-sync nudges) for the remainder of
/// that cancelling turn, preserving subsequent messages in `pending_events`,
/// and restoring steering once the cancelled turn settles.
#[tokio::test]
async fn acp_interrupt_blocks_subsequent_mid_turn_steers_until_turn_ends() {
    tokio::time::timeout(Duration::from_secs(10), async {
        require_node_fixture_runtime();
        let cwd = env!("CARGO_MANIFEST_DIR");
        let mut session = spawn_generic_acp_fixture("acp-cancel-window", "antigravity").await;
        session
            .initialize(Some(cwd), None, false, None)
            .await
            .expect("initialize cancel-window ACP fixture");
        let interrupter = session.interrupter().expect("ACP interrupter");
        assert!(interrupter.supports_live_sync_nudge());
        let agent = test_serialized_agent("antigravity-fixture");
        let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
        let interrupt_event = AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::AgentTurnInterruptRequested {
                request_id: "int-1".into(),
                channel_id: "channel-1".into(),
                reason: Some("stop turn".into()),
            },
        );
        let (turn, pending_events) = run_acp_interruptible_turn_with_mid_turn_events(
            &mut session,
            &agent,
            &runtime_state,
            vec![
                (Duration::from_millis(60), interrupt_event),
                (
                    Duration::from_millis(30),
                    steering_channel_message_event("m2", "channel-1", "arrived during cancel"),
                ),
            ],
        )
        .await;
        assert!(
            crate::acp_turn_result_is_cancelled(&turn),
            "interrupted turn must settle as cancelled, got {:?}",
            turn.failure_detail
        );
        assert_eq!(
            pending_channel_message_ids(&pending_events),
            vec!["m2"],
            "message arriving during cancel window must queue in pending_events, got {pending_events:?}"
        );
        assert!(
            interrupter.can_steer() && interrupter.supports_live_sync_nudge(),
            "per-turn cancel guard must reset after turn exit"
        );
        session.shutdown().await;
    })
    .await
    .expect("cancel-window ACP test should not hang");
}

/// If a new turn's primary `session/prompt` arrives before the previous prompt
/// finishes cancelling (`-32603: the running prompt is being cancelled`),
/// `submit_turn` must drain stale updates, wait for cancellation teardown, and
/// retry cleanly without exposing a turn failure.
#[tokio::test]
async fn acp_primary_prompt_retries_after_previous_prompt_finishes_cancelling() {
    tokio::time::timeout(Duration::from_secs(10), async {
        require_node_fixture_runtime();
        let cwd = env!("CARGO_MANIFEST_DIR");
        let mut session = spawn_generic_acp_fixture("acp-retry-cancelling", "antigravity").await;
        session
            .initialize(Some(cwd), None, false, None)
            .await
            .expect("initialize retry-cancelling ACP fixture");
        let interrupter = session.interrupter().expect("ACP interrupter");
        let agent = test_serialized_agent("antigravity-fixture");
        let turn = submit_acp_text_turn(&mut session, "try again", None, &agent).await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert_eq!(
            turn.local_output, "recovered-after-cancel",
            "stale chunks emitted during cancellation must not leak into the retried turn"
        );
        assert!(
            interrupter.can_steer(),
            "mid-turn steering must be re-enabled once the retried prompt runs"
        );
        session.shutdown().await;
    })
    .await
    .expect("primary ACP cancelling-retry test should not hang");
}

/// Current Cursor CLI answers authRequired until `authenticate` names the
/// method it advertised (`cursor_login`); `login` is rejected outright.
#[tokio::test]
async fn generic_acp_session_retries_auth_with_advertised_method() {
    open_generic_acp_fixture_result(
        "acp-cursor-login",
        "cursor",
        "cursor_login ACP fixture should not hang",
    )
    .await
    .expect("initialize authenticates with the advertised method");
}

/// Generic ACP harnesses without a sign-in answer `-32000` (authRequired) and
/// must fail fast as signed out without invoking ACP `authenticate` (which by
/// spec may launch a browser OAuth tab, e.g. Auggie / Cosmos or CodeBuddy).
#[tokio::test]
async fn generic_acp_refused_credentials_read_as_signed_out() {
    let refused = open_generic_acp_fixture_result(
        "acp-missing-key",
        "qwen",
        "missing-key ACP fixture should not hang",
    )
    .await
    .expect_err("no provider means no session");
    let detail = refused.to_string();
    assert!(crate::harness_signed_out_error(&detail), "{detail}");
    assert!(detail.contains("Authentication required"), "{detail}");

    // Allowlisted vendors whose `authenticate` refuses credentials still map
    // the refusal error into a signed-out error with the harness's own words.
    let cursor_refused = open_generic_acp_fixture_result(
        "acp-missing-key",
        "cursor",
        "allowlisted missing-key ACP fixture should not hang",
    )
    .await
    .expect_err("refused authenticate means no session");
    let cursor_detail = cursor_refused.to_string();
    assert!(crate::harness_signed_out_error(&cursor_detail), "{cursor_detail}");
    assert!(
        cursor_detail.contains("Missing API key for openai auth"),
        "{cursor_detail}"
    );
}

/// Generic ACP vendors (Auggie, CodeBuddy, Kimi, etc.) without a sign-in answer
/// authRequired; xMatrix must not invoke their browser-opening `authenticate`
/// method on headless runs and instead fails immediately as signed out. Only
/// allowlisted vendors (Cursor) retry `authenticate`, and if that hangs it
/// still fails cleanly as signed out once ACP_AUTH_RETRY_TIMEOUT expires.
#[tokio::test]
async fn generic_acp_auth_waiting_for_a_person_reads_as_signed_out() {
    for vendor in ["auggie", "codebuddy", "kimi"] {
        let start = std::time::Instant::now();
        let refused = open_generic_acp_fixture_result(
            "acp-browser-login",
            vendor,
            "browser-login ACP fixture should not hang",
        )
        .await
        .expect_err("no sign-in means no session");
        let detail = refused.to_string();
        assert!(crate::harness_signed_out_error(&detail), "{vendor}: {detail}");
        assert!(
            !detail.contains("did not answer"),
            "{vendor} must fail fast on -32000 without invoking browser authenticate: {detail}"
        );
        assert!(
            start.elapsed() < Duration::from_secs(2),
            "{vendor} signed-out failure should not wait out ACP_AUTH_RETRY_TIMEOUT"
        );
    }

    // Allowlisted vendor whose authenticate hangs waiting for a person still
    // fails as signed out once ACP_AUTH_RETRY_TIMEOUT expires.
    let hung = open_generic_acp_fixture_result(
        "acp-browser-login",
        "cursor",
        "allowlisted hung browser-login ACP fixture should time out cleanly",
    )
    .await
    .expect_err("hung authenticate means no session");
    let hung_detail = hung.to_string();
    assert!(crate::harness_signed_out_error(&hung_detail), "{hung_detail}");
    assert!(hung_detail.contains("did not answer"), "{hung_detail}");
}

/// Signed-out Cursor CLI receives NO_OPEN_BROWSER=1 on headless ACP spawn so
/// `authenticate(cursor_login)` fails immediately instead of popping open the
/// user's browser, redacts the one-time OAuth URL, and never falls back from a
/// signed-out `session/load` to a second `session/new` retry.
#[tokio::test]
async fn generic_acp_cursor_signed_out_blocks_browser_login_and_skips_session_new_fallback() {
    let start = std::time::Instant::now();
    let refused = open_generic_acp_fixture_result(
        "acp-cursor-signed-out",
        "cursor",
        "signed-out Cursor ACP fixture must fail fast with NO_OPEN_BROWSER=1",
    )
    .await
    .expect_err("signed-out cursor must fail");
    let detail = refused.to_string();
    assert!(crate::harness_signed_out_error(&detail), "{detail}");
    assert!(
        !detail.contains("loginDeepControl") && !detail.contains("secret-challenge"),
        "one-time OAuth URL must not leak into launch errors: {detail}"
    );
    assert!(
        start.elapsed() < Duration::from_secs(2),
        "NO_OPEN_BROWSER=1 should prevent waiting out ACP_AUTH_RETRY_TIMEOUT"
    );

    // Resuming an existing session key must not fall back to `session/new`
    // after `session/load` already failed as signed out.
    let resume_key = format!("cursor-signed-out-{}", std::process::id());
    crate::save_acp_resume_session_id("acp-resume-cursor", Some(&resume_key), Some("old-session"))
        .expect("seed resume session id");
    let mut session = spawn_generic_acp_fixture("acp-cursor-signed-out", "cursor").await;
    let resume_err = tokio::time::timeout(
        Duration::from_secs(5),
        session.initialize(
            Some(env!("CARGO_MANIFEST_DIR")),
            Some(&resume_key),
            true,
            None,
        ),
    )
    .await
    .expect("resumed signed-out cursor should fail fast")
    .expect_err("resumed signed-out cursor must fail");
    session.shutdown().await;
    let _ = crate::save_acp_resume_session_id("acp-resume-cursor", Some(&resume_key), None);
    let resume_detail = resume_err.to_string();
    assert!(
        crate::harness_signed_out_error(&resume_detail),
        "{resume_detail}"
    );
    assert!(
        !resume_detail.contains("unexpected-session-new-fallback"),
        "signed-out session/load must not fall back to session/new: {resume_detail}"
    );
}

/// A real launch must preserve a refusal printed before the session opens.
#[tokio::test]
async fn generic_acp_quitting_before_a_session_cannot_take_work() {
    let opened = open_generic_acp_fixture_result(
        "acp-quits",
        "codebuddy",
        "quitting ACP fixture should not hang",
    )
    .await;
    let Err(error) = opened else {
        panic!("a quit cannot take work")
    };
    let reason = error.to_string();
    assert!(reason.contains("subscription-gate"), "{reason}");
}

#[test]
fn acp_retry_auth_method_prefers_login_then_the_advertised_one() {
    let ids = |values: &[&str]| values.iter().map(|v| v.to_string()).collect::<Vec<_>>();
    assert_eq!(crate::acp_retry_auth_method(&[]), "login");
    assert_eq!(crate::acp_retry_auth_method(&ids(&["login", "other"])), "login");
    assert_eq!(crate::acp_retry_auth_method(&ids(&["cursor_login"])), "cursor_login");
}

#[test]
fn acp_auto_authenticate_retry_is_allowlisted_to_cursor_only() {
    for preset in xmatrix_cli_agent::agent_presets() {
        if preset.backend == "acp" {
            let config = crate::AcpVendorConfig::generic(&preset.runtime);
            assert_eq!(
                config.retries_auth_on_required,
                preset.id == "cursor",
                "preset {} must not auto-invoke ACP authenticate on -32000",
                preset.id
            );
        }
    }
}

/// Live end-to-end check that the runtime's own `CodexAppSession` goal
/// methods drive codex's dedicated `thread/goal/{set,clear}` protocol,
/// including the paused-to-active transition used by `/goal resume`.
/// Requires a valid `codex login` and network access, so it is ignored by
/// default. Run with:
///   cargo test -p xmatrix-cli-runtime -- --ignored codex_session_goal
#[tokio::test]
#[ignore = "requires `codex login` + network"]
async fn codex_session_goal_pause_resume_and_clear_live() {
    let mut session = initialized_live_codex_session("codex-goal-it").await;

    let objective = "Keep the integration test green.";
    let set = session.set_goal(objective).await.expect("set_goal request");
    let goal = set.get("goal").expect("set_goal response carries goal");
    assert_eq!(
        goal.get("objective").and_then(serde_json::Value::as_str),
        Some(objective)
    );
    assert_eq!(
        goal.get("status").and_then(serde_json::Value::as_str),
        Some("active")
    );

    let thread_id = session
        .thread_id
        .clone()
        .expect("initialized session carries thread id");
    let paused = session
        .request(
            "thread/goal/set",
            serde_json::json!({
                "threadId": thread_id,
                "status": "paused"
            }),
        )
        .await
        .expect("pause goal request");
    assert_eq!(
        paused
            .get("goal")
            .and_then(|goal| goal.get("status"))
            .and_then(serde_json::Value::as_str),
        Some("paused")
    );

    let resumed = session.resume_goal().await.expect("resume_goal request");
    assert_eq!(
        resumed
            .get("goal")
            .and_then(|goal| goal.get("objective"))
            .and_then(serde_json::Value::as_str),
        Some(objective)
    );
    assert_eq!(
        resumed
            .get("goal")
            .and_then(|goal| goal.get("status"))
            .and_then(serde_json::Value::as_str),
        Some("active")
    );

    session.clear_goal().await.expect("clear_goal request");
    session.shutdown().await;
}

/// Live check that the installed Codex app-server exposes the model
/// catalog consumed by xMatrix. Requires a valid `codex login` and network
/// access, so it is ignored by default. Run with:
///   cargo test -p xmatrix-cli-runtime -- --ignored codex_session_model_list
#[tokio::test]
#[ignore = "requires `codex login` + network"]
async fn codex_session_model_list_live() {
    let mut session = initialized_live_codex_session("codex-model-it").await;
    let models = session.list_models().await.expect("model/list request");
    assert!(
        !models.is_empty(),
        "model/list should return at least one model"
    );
    assert!(
        models
            .iter()
            .all(|model| !model.id.is_empty() && !model.model.is_empty())
    );
    session.shutdown().await;
}

/// Live end-to-end check of the `set_model` handshake the runtime performs
/// against a real Claude Code process: spawn with the exact stream flags,
/// issue a `set_model` control request, confirm the `control_response`,
/// then verify the next turn's `system/init` reports the switched model.
/// Requires an authenticated `claude` install, so it is ignored by
/// default. Run with:
///   cargo test -p xmatrix-cli-runtime -- --ignored claude_stream_set_model
#[tokio::test]
#[ignore = "requires an authenticated `claude` install + network"]
async fn claude_stream_set_model_switch_live() {
    use super::extract_llm_model;
    use serde_json::Value;
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

    let cwd = std::env::temp_dir().join(format!("claude-model-it-{}", std::process::id()));
    std::fs::create_dir_all(&cwd).expect("create temp cwd");

    let mut args = vec!["--dangerously-skip-permissions".to_string()];
    args.extend(claude_stream_extra_args(None, None, None, None));
    let mut child = tokio::process::Command::new("claude")
        .args(&args)
        .current_dir(&cwd)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
        .expect("spawn claude stream process");
    let mut stdin = child.stdin.take().expect("claude stdin");
    let stdout = child.stdout.take().expect("claude stdout");

    let mut request =
        serde_json::to_vec(&claude_set_model_control_request("it-set-model-1", "haiku"))
            .expect("encode control request");
    request.push(b'\n');
    stdin.write_all(&request).await.expect("write set_model");
    let mut turn = serde_json::to_vec(&claude_stream_user_message(vec![serde_json::json!({
        "type": "text",
        "text": "Reply with exactly the word ok",
    })]))
    .expect("encode user turn");
    turn.push(b'\n');
    stdin.write_all(&turn).await.expect("write user turn");
    stdin.flush().await.expect("flush stdin");

    let mut lines = BufReader::new(stdout).lines();
    let mut switch_confirmed = false;
    let mut init_model = None;
    let deadline = tokio::time::Instant::now() + Duration::from_secs(120);
    while let Ok(Ok(Some(line))) = tokio::time::timeout_at(deadline, lines.next_line()).await {
        let Ok(value) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        if let Some((request_id, outcome)) = claude_control_response_outcome(&value) {
            assert_eq!(request_id, "it-set-model-1");
            outcome.expect("set_model control request should succeed");
            switch_confirmed = true;
            continue;
        }
        if value.get("type").and_then(Value::as_str) == Some("system")
            && value.get("subtype").and_then(Value::as_str) == Some("init")
        {
            init_model = extract_llm_model(&value);
        }
        if value.get("type").and_then(Value::as_str) == Some("result") {
            break;
        }
    }
    let _ = child.start_kill();
    let _ = child.wait().await;

    assert!(switch_confirmed, "no control_response arrived");
    let init_model = init_model.expect("system/init should report a model");
    assert!(
        init_model.contains("haiku"),
        "expected the switched model in init, got {init_model}"
    );
}

#[test]
fn daemon_run_exit_from_status_file_recovers_terminal_run() {
    let (_dir, status_path, marker) = orphan_terminal_status_fixture("turn_completed", true);

    let exit = daemon_run_exit_from_status_file(&status_path, &marker)
        .expect("terminal status should produce a recovered run exit");

    assert_eq!(exit.registry_key, None);
    assert_eq!(exit.run_id.as_deref(), Some("channel:instance#execution"));
    assert_eq!(exit.execution_key.as_deref(), Some("exact-execution-key"));
    assert_eq!(exit.pid, i32::MAX as u32);
    assert_eq!(exit.exit_code, Some(0));
    assert_eq!(exit.completed, Some(true));
    assert_eq!(exit.delivered, Some(true));
    assert_eq!(exit.status_phase.as_deref(), Some("turn_completed"));
}

#[test]
fn daemon_run_exit_from_status_file_preserves_failed_run_outcome() {
    let (_dir, status_path, mut marker) = orphan_terminal_status_fixture("turn_failed", false);
    marker.detail = Some("Reconnecting... 2/5".to_string());

    let exit = daemon_run_exit_from_status_file(&status_path, &marker)
        .expect("failed terminal status should produce a recovered run exit");

    assert_eq!(exit.run_id.as_deref(), Some("channel:instance#execution"));
    assert_eq!(exit.exit_code, None);
    assert_eq!(exit.completed, Some(false));
    assert_eq!(exit.delivered, Some(false));
    assert_eq!(exit.status_phase.as_deref(), Some("turn_failed"));
    assert_eq!(
        exit.run_status_detail.as_deref(),
        Some("Reconnecting... 2/5")
    );
}

fn orphan_terminal_status_fixture(
    phase: &str,
    completed: bool,
) -> (TempDir, PathBuf, DaemonRunStatusMarker) {
    let dir = TempDir::new("orphan-terminal");
    super::set_daemon_private_dir_permissions(&dir);
    let run_id = "channel:instance#execution";
    let label = super::daemon_run_file_label(Some(run_id), None, "codex");
    let status_path = dir.join(format!("{label}.status.json"));
    let marker = DaemonRunStatusMarker {
        phase: phase.to_string(),
        completed,
        delivered: completed,
        pid: i32::MAX as u32,
        updated_at_millis: super::unix_millis_now(),
        ..test_daemon_status_marker()
    };
    assert!(persist_daemon_run_status_marker(&status_path, &marker));
    assert!(super::persist_daemon_run_sidecar(
        &super::PersistedDaemonRun {
            pid: marker.pid,
            run_id: Some(run_id.to_string()),
            execution_key: Some("exact-execution-key".to_string()),
            status_file_path: Some(status_path.clone()),
            ..test_empty_persisted_daemon_run()
        }
    ));
    (dir, status_path, marker)
}

// The receipt handler removes the recovery sidecar, while diagnostics retain
// status/log files. Reconnect must not turn those retained files into new exits.
#[test]
fn orphan_terminal_report_stays_recoverable_until_receipt_then_stops_replaying() {
    let (_dir, status_path, marker) = orphan_terminal_status_fixture("turn_completed", true);
    for _ in 0..2 {
        assert!(
            super::daemon_run_exit_from_orphan_status_file(&status_path, &marker, &HashSet::new())
                .is_some()
        );
    }
    let sidecar = super::daemon_run_sidecar_path_for_status(&status_path).unwrap();
    assert_eq!(
        super::remove_daemon_run_sidecar_path(&sidecar, marker.pid),
        super::DaemonRunSidecarRemoval::Removed
    );
    let retained = read_daemon_run_status_marker(Some(&status_path)).unwrap();
    assert!(
        super::daemon_run_exit_from_orphan_status_file(&status_path, &retained, &HashSet::new())
            .is_none()
    );
    assert_eq!(retained.phase, "turn_completed");
}

#[test]
fn orphan_terminal_report_refuses_mismatched_or_unknown_recovery_identity() {
    for invalid in ["pid", "path", "identity", "malformed"] {
        let (_dir, status_path, marker) = orphan_terminal_status_fixture("turn_failed", false);
        let sidecar = super::daemon_run_sidecar_path_for_status(&status_path).unwrap();
        let mut run: super::PersistedDaemonRun =
            serde_json::from_slice(&fs::read(&sidecar).unwrap()).unwrap();
        match invalid {
            "pid" => run.pid -= 1,
            "path" => {
                run.status_file_path = Some(status_path.with_file_name("another.status.json"))
            }
            "identity" => {
                run.run_id = None;
                run.execution_key = None;
            }
            "malformed" => {}
            _ => unreachable!(),
        }
        let bytes = if invalid == "malformed" {
            b"{".to_vec()
        } else {
            serde_json::to_vec(&run).unwrap()
        };
        fs::write(&sidecar, bytes).unwrap();
        assert!(
            daemon_run_exit_from_status_file(&status_path, &marker).is_none(),
            "{invalid}"
        );
        assert!(sidecar.exists(), "invalid recovery evidence is preserved");
    }
}

#[test]
fn daemon_run_exit_from_status_file_ignores_live_pid() {
    let marker = DaemonRunStatusMarker {
        phase: "turn_completed".to_string(),
        completed: true,
        delivered: true,
        pid: std::process::id(),
        updated_at_millis: super::unix_millis_now(),
        ..test_daemon_status_marker()
    };
    let status_path = PathBuf::from("/tmp/run-live.status.json");

    assert!(daemon_run_exit_from_status_file(&status_path, &marker).is_none());
}

#[test]
fn managed_status_file_is_never_reported_as_an_orphan() {
    let marker = DaemonRunStatusMarker {
        phase: "turn_completed".to_string(),
        completed: true,
        delivered: true,
        pid: u32::MAX,
        updated_at_millis: super::unix_millis_now(),
        ..test_daemon_status_marker()
    };
    let status_path = PathBuf::from("/tmp/run-managed.status.json");
    let managed = HashSet::from([status_path.clone()]);

    assert!(
        super::daemon_run_exit_from_orphan_status_file(&status_path, &marker, &managed).is_none()
    );
}

#[test]
fn daemon_run_artifact_pruning_is_bounded_and_preserves_recovery_evidence() {
    let temp_dir = TempDir::new("run-artifact-prune");
    for index in 0..(super::DAEMON_RUN_ARTIFACT_RETENTION_MAX_GROUPS + 2) {
        fs::write(temp_dir.join(format!("run-{index}.status.json")), b"{}")
            .expect("status artifact");
        fs::write(temp_dir.join(format!("run-{index}.out.log")), b"output")
            .expect("output artifact");
    }
    let managed_status = temp_dir.join("run-managed.status.json");
    fs::write(&managed_status, b"{}").expect("managed status");
    fs::write(temp_dir.join("run-managed.err.log"), b"error").expect("managed error");
    fs::write(temp_dir.join("run-sidecar.status.json"), b"{}").expect("sidecar status");
    fs::write(temp_dir.join("run-sidecar.registry.json"), b"{}").expect("sidecar");

    let now = super::unix_millis_now()
        .saturating_add(super::DAEMON_RUN_ARTIFACT_RETENTION_GRACE_MILLIS)
        .saturating_add(1);
    let (groups, files) = super::prune_daemon_run_artifacts_in_dir(
        &temp_dir,
        &HashSet::from([managed_status.clone()]),
        now,
    );

    assert_eq!(groups, 2);
    assert_eq!(files, 4);
    assert!(managed_status.exists());
    assert!(temp_dir.join("run-managed.err.log").exists());
    assert!(temp_dir.join("run-sidecar.status.json").exists());
    assert!(temp_dir.join("run-sidecar.registry.json").exists());
    assert_eq!(
        fs::read_dir(&temp_dir)
            .expect("read artifacts")
            .filter_map(Result::ok)
            .filter(|entry| {
                entry
                    .file_name()
                    .to_string_lossy()
                    .ends_with(".status.json")
            })
            .count(),
        super::DAEMON_RUN_ARTIFACT_RETENTION_MAX_GROUPS + 2
    );
}

#[test]
fn daemon_run_artifact_pruning_expires_old_unprotected_groups() {
    let temp_dir = TempDir::new("run-artifact-expiry");
    let status_path = temp_dir.join("run-expired.status.json");
    let stderr_path = temp_dir.join("run-expired.err.log");
    fs::write(&status_path, b"{}").expect("status artifact");
    fs::write(&stderr_path, b"error").expect("error artifact");

    let now = super::unix_millis_now()
        .saturating_add(super::DAEMON_RUN_ARTIFACT_RETENTION_MAX_AGE_MILLIS)
        .saturating_add(1);
    assert_eq!(
        super::prune_daemon_run_artifacts_in_dir(&temp_dir, &HashSet::new(), now),
        (1, 2)
    );
    assert!(!status_path.exists());
    assert!(!stderr_path.exists());
}

#[test]
fn nested_process_cannot_mutate_sidecar_owned_status_file() {
    let temp_dir = TempDir::new("sidecar-status-owner");
    let status_path = temp_dir.join("run-owned.status.json");
    write_daemon_run_status_marker_to_path(&status_path, "spawned", false, None);

    let run = super::PersistedDaemonRun {
        pid: std::process::id().saturating_add(1),
        run_id: Some("run:owned".to_string()),
        execution_key: Some("exec:owned".to_string()),
        agent_id: Some("agent:owned".to_string()),
        agent_name: Some("codex".to_string()),
        agent_preset_id: None,
        status_file_path: Some(status_path.clone()),
        updated_at: "100".to_string(),
        ..test_empty_persisted_daemon_run()
    };
    assert!(super::persist_daemon_run_sidecar(&run));

    write_daemon_run_status_marker_to_path(&status_path, "turn_completed", true, None);
    assert!(!refresh_daemon_run_status_heartbeat(&status_path));
    let marker = read_daemon_run_status_marker(Some(&status_path)).expect("status marker");
    assert_eq!(marker.phase, "spawned");
    assert!(!marker.completed);
    assert_eq!(marker.pid, std::process::id());
}

#[test]
fn registry_reconciliation_detects_missing_sidecar() {
    let temp_dir = TempDir::new("sidecar-reconcile");
    let status_path = temp_dir.join("run-reconcile.status.json");
    let run = super::PersistedDaemonRun {
        pid: std::process::id(),
        run_id: Some("run:reconcile".to_string()),
        execution_key: Some("exec:reconcile".to_string()),
        agent_id: Some("agent:reconcile".to_string()),
        agent_name: Some("codex".to_string()),
        agent_preset_id: None,
        status_file_path: Some(status_path),
        updated_at: "100".to_string(),
        ..test_empty_persisted_daemon_run()
    };

    assert!(!super::persisted_daemon_run_sidecars_match(
        std::slice::from_ref(&run)
    ));
    assert!(super::persist_daemon_run_sidecar(&run));
    assert!(super::persisted_daemon_run_sidecars_match(
        std::slice::from_ref(&run)
    ));
    fs::remove_file(super::daemon_run_sidecar_path(&run).expect("sidecar path"))
        .expect("remove sidecar");
    assert!(!super::persisted_daemon_run_sidecars_match(
        std::slice::from_ref(&run)
    ));
}

#[test]
fn daemon_run_sidecar_removal_reports_removed_missing_and_failed() {
    let temp_dir = TempDir::new("sidecar-removal");
    let sidecar_path = temp_dir.join("run.json");
    fs::write(&sidecar_path, b"{}").expect("sidecar");

    assert_eq!(
        super::remove_daemon_run_sidecar_path(&sidecar_path, 424242),
        super::DaemonRunSidecarRemoval::Removed
    );
    assert!(
        !sidecar_path.exists(),
        "removed sidecar should no longer exist"
    );
    assert_eq!(
        super::remove_daemon_run_sidecar_path(&sidecar_path, 424242),
        super::DaemonRunSidecarRemoval::Missing
    );
    assert_eq!(
        super::remove_daemon_run_sidecar_path(&temp_dir, 424242),
        super::DaemonRunSidecarRemoval::Failed
    );
}

#[test]
fn orphan_sidecar_removed_audit_event_only_emits_for_removed_file() {
    let path = PathBuf::from("run-recovered.sidecar.json");

    let event = super::orphan_sidecar_removed_audit_event(
        424242,
        &path,
        super::DaemonRunSidecarRemoval::Removed,
    )
    .expect("removed sidecar should emit audit event");
    assert_eq!(
        event,
        "orphan_sidecar_removed pid=424242 path=run-recovered.sidecar.json"
    );
    assert_eq!(
        super::orphan_sidecar_removed_audit_event(
            424242,
            &path,
            super::DaemonRunSidecarRemoval::Missing,
        ),
        None
    );
    assert_eq!(
        super::orphan_sidecar_removed_audit_event(
            424242,
            &path,
            super::DaemonRunSidecarRemoval::Failed,
        ),
        None
    );
}

#[test]
fn rate_limit_snapshots_and_unclaimed_shapes_are_not_quota_usage() {
    // The generic event parser reports token and context telemetry only;
    // provider-specific online readers are the sole quota source.
    let window = |used: serde_json::Value, mins: u32| {
        serde_json::json!({ "usedPercent": used, "windowDurationMins": mins, "resetsAt": 1790012345 })
    };
    let limit = |id: &str, primary: serde_json::Value, secondary: serde_json::Value| {
        serde_json::json!({ "limitId": id, "limitName": id, "primary": primary, "secondary": secondary })
    };
    let codex = limit("codex", window(42.5.into(), 300), window(12.into(), 10080));
    let cases = [
        // A rate-limit snapshot keyed by limit id.
        serde_json::json!({ "rateLimitsByLimitId": {
            "other": limit("other", window(0.into(), 300), window(0.into(), 10080)),
            "codex": codex.clone(),
        } }),
        // A usage-limit error that carries the snapshot.
        serde_json::json!({ "method": "error", "params": { "error": {
            "message": "Usage limit reached",
            "rateLimitsByLimitId": { "codex": limit("codex", window(100.into(), 300), window(65.into(), 10080)) },
        } } }),
        // Windows reported as used/limit/remaining counts.
        serde_json::json!({ "rateLimitsByLimitId": { "codex": limit(
            "codex",
            serde_json::json!({ "used": 25, "limit": 100, "windowDurationMins": 300 }),
            serde_json::json!({ "remaining": 75, "limit": 100, "windowDurationMins": 10080 }),
        ) } }),
        // The per-model shape: a top-level rateLimits plus one entry per model.
        serde_json::json!({
            "rateLimits": codex.clone(),
            "rateLimitsByLimitId": {
                "codex": codex,
                "codex_bengalfox": limit("codex_bengalfox", window(0.into(), 300), window(0.into(), 10080)),
            },
        }),
        // Snake-case snapshots from Codex and Claude sessions are session-local too.
        serde_json::json!({ "rate_limits": {
            "primary": { "usedPercent": 12, "windowDurationMins": 300 },
            "secondary": { "usedPercent": 34, "windowDurationMins": 10080 },
        } }),
        serde_json::json!({ "rate_limits": {
            "five_hour": { "used_percentage": 23.5, "resets_at": 1738425600 },
            "seven_day": { "used_percentage": 41.2, "resets_at": 1738857600 },
        } }),
        // No catch-all: a percentage next to a reset is not a quota because it
        // looks like one, and a label does not rescue a shape no vendor claims.
        serde_json::json!({ "limits": [
            { "percent": 100, "resets_at": "2026-08-05T12:59:59+00:00" },
            { "percent": 38, "resets_at": "2026-08-04T18:00:00+00:00" },
        ] }),
        serde_json::json!({ "limits": [{ "label": "5h", "percent": 38, "resets_at": "2026-08-04T18:00:00+00:00" }] }),
    ];
    for payload in cases {
        assert!(extract_llm_usage(&payload).is_none(), "{payload}");
    }
}

#[test]
fn claude_stream_result_extracts_token_usage() {
    let payload = serde_json::json!({
        "type": "result",
        "result": "Done",
        "usage": {
            "input_tokens": 1234,
            "output_tokens": 56,
            "cache_creation_input_tokens": 78,
            "cache_read_input_tokens": 90
        }
    });

    let usage = extract_llm_usage(&payload).unwrap();

    assert_eq!(usage.input_tokens, Some(1234));
    assert_eq!(usage.output_tokens, Some(56));
    assert_eq!(usage.total_tokens, Some(1290));
    assert_eq!(usage.cache_creation_input_tokens, Some(78));
    assert_eq!(usage.cache_read_input_tokens, Some(90));
}

#[test]
fn acp_end_turn_usage_extracts_rfd_token_fields() {
    // ACP End-Turn Token Usage RFD shape on a session/prompt response.
    let payload = serde_json::json!({
        "stopReason": "end_turn",
        "usage": {
            "totalTokens": 53000,
            "inputTokens": 35000,
            "outputTokens": 12000,
            "thoughtTokens": 5000,
            "cachedReadTokens": 5000,
            "cachedWriteTokens": 1000
        }
    });

    let usage = extract_llm_usage(&payload).unwrap();

    assert_eq!(usage.total_tokens, Some(53000));
    assert_eq!(usage.input_tokens, Some(35000));
    assert_eq!(usage.output_tokens, Some(12000));
    assert_eq!(usage.reasoning_tokens, Some(5000));
    assert_eq!(usage.cached_input_tokens, Some(5000));
    assert_eq!(usage.cache_read_input_tokens, Some(5000));
    assert_eq!(usage.cache_creation_input_tokens, Some(1000));
}

#[test]
fn data_url_redaction_preserves_plain_text() {
    let text = "plain data point with no inline payload";

    assert_eq!(redact_data_urls(text), text);
}

#[test]
fn daemon_control_polling_recovers_faster_while_disconnected() {
    assert_eq!(daemon_control_idle_wait_ms(), 2_000);
}

#[cfg(not(windows))]
#[test]
fn submission_enter_preserves_kkp_on_unix_like_platforms() {
    assert_eq!(encode_submission_enter(0), b"\r");
    assert_eq!(encode_submission_enter(1), b"\x1b[13u");
}

#[cfg(windows)]
#[test]
fn submission_enter_uses_raw_lf_on_windows() {
    assert_eq!(encode_submission_enter(0), b"\n");
    assert_eq!(encode_submission_enter(1), b"\n");
}

#[cfg(unix)]
#[test]
fn signal_killed_child_is_classified_as_external_termination() {
    use std::process::Command;

    let signal_status = Command::new("sh")
        .args(["-c", "kill -9 $$"])
        .status()
        .expect("spawn signal-exit probe");
    assert!(
        crate::runtime_claude_turn::exit_status_signal_terminated(signal_status),
        "a SIGKILL exit must be classified as external termination"
    );

    let crash_exit_status = Command::new("sh")
        .args(["-c", "exit 3"])
        .status()
        .expect("spawn nonzero-exit probe");
    assert!(
        !crate::runtime_claude_turn::exit_status_signal_terminated(crash_exit_status),
        "a nonzero exit code keeps the normal crash-recovery path"
    );

    let clean_status = Command::new("sh")
        .args(["-c", "exit 0"])
        .status()
        .expect("spawn clean-exit probe");
    assert!(!crate::runtime_claude_turn::exit_status_signal_terminated(
        clean_status
    ));
}

#[tokio::test]
async fn blob_url_attachment_skips_direct_download_and_requires_coordinates() {
    let attachment = ChannelAttachment {
        id: "att-blob".to_string(),
        kind: "image".to_string(),
        name: "mobile-shot.png".to_string(),
        mime_type: "image/png".to_string(),
        size: 100,
        channel_id: None,
        message_id: None,
        data_url: String::new(),
        url: Some("blob:https://xmatrix.sh/abc123".to_string()),
    };
    let result = materialize_local_image_files(Some(&[attachment]), None).await;
    let err = match result {
        Err(err) => err.to_string(),
        Ok(_) => panic!("expected materialize to fail without owner coordinates"),
    };
    assert!(err.contains("omitted its body and owner coordinates"));
}

#[test]
fn inbound_event_backfills_attachment_channel_and_message_id() {
    let event =
        AgentInstanceConnectionEvent::Server(AgentInstanceServerMessage::ChannelMessageReceived {
            prompt: None,
            message: ChannelMessage {
                attachments: Some(vec![test_attachment("att-1", "screen.png")]),
                ..test_channel_message("msg-42", "chan-7", "screenshot")
            },
            client_message_id: None,
            ack_required: Some(true),
            interrupt_requested: None,
            steer_allowed: None,
            delivery_intent: None,
            wake_entity_version: None,
        });

    let message = inbound_channel_message_from_event(event).unwrap();
    let attachments = message.attachments.unwrap();
    assert_eq!(attachments[0].channel_id, Some("chan-7".to_string()));
    assert_eq!(attachments[0].message_id, Some("msg-42".to_string()));
}

const CONTENT_BLOCK_SHAPES: [ImageBlockShape; 2] =
    [ImageBlockShape::Acp, ImageBlockShape::Anthropic];

fn content_block_image_attachment(
    id: &str,
    name: &str,
    size: usize,
    data_url: String,
) -> protocol::ChannelAttachment {
    protocol::ChannelAttachment {
        id: id.into(),
        kind: "image".into(),
        name: name.into(),
        mime_type: "image/png".into(),
        size: size as u64,
        channel_id: None,
        message_id: None,
        data_url,
        url: None,
    }
}

/// The image block each vendor shape carries `encoded` PNG bytes in.
fn assert_png_image_block(shape: ImageBlockShape, block: &Value, encoded: &str) {
    assert_eq!(block["type"], "image");
    match shape {
        ImageBlockShape::Acp => {
            assert_eq!(block["mimeType"], "image/png");
            assert_eq!(block["data"], encoded);
        }
        ImageBlockShape::Anthropic => {
            assert_eq!(block["source"]["type"], "base64");
            assert_eq!(block["source"]["media_type"], "image/png");
            assert_eq!(block["source"]["data"], encoded);
        }
    }
}

#[test]
fn prompt_content_blocks_text_only() {
    for shape in CONTENT_BLOCK_SHAPES {
        let blocks = prompt_content_blocks("hello", None, None, shape).unwrap();
        assert_eq!(blocks.len(), 1);
        assert_eq!(blocks[0]["type"], "text");
        assert_eq!(blocks[0]["text"], "hello");
    }
}

#[test]
fn prompt_content_blocks_from_data_url() {
    let raw = b"fake-image-bytes";
    let encoded = base64::engine::general_purpose::STANDARD.encode(raw);
    let attachments = vec![content_block_image_attachment(
        "att-1",
        "test.png",
        raw.len(),
        format!("data:image/png;base64,{encoded}"),
    )];
    for shape in CONTENT_BLOCK_SHAPES {
        let blocks = prompt_content_blocks("look", Some(&attachments), None, shape).unwrap();
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0]["type"], "text");
        assert_png_image_block(shape, &blocks[1], &encoded);
    }
}

#[test]
fn prompt_content_blocks_from_local_path() {
    let raw = b"local-fake-image-bytes";
    let encoded = base64::engine::general_purpose::STANDARD.encode(raw);
    let dir = TempDir::new("prompt-image");
    let path = dir.join("local.png");
    std::fs::write(&path, raw).unwrap();
    let attachments = vec![content_block_image_attachment(
        "att-2",
        "local.png",
        raw.len(),
        String::new(),
    )];
    for shape in CONTENT_BLOCK_SHAPES {
        let blocks = prompt_content_blocks(
            "see",
            Some(&attachments),
            Some(std::slice::from_ref(&path)),
            shape,
        );
        let blocks = blocks.unwrap();
        assert_eq!(blocks.len(), 2);
        assert_png_image_block(shape, &blocks[1], &encoded);
    }
}

#[test]
fn structured_failure_survives_owned_marker_and_snapshot_and_clears_on_recovery() {
    let dir = TempDir::new("failure-marker");
    let path = dir.join("status.json");
    let failure = super::protocol::AgentOperationFailure {
        code: "agent_run_binding_mismatch".into(),
        stage: "relay.authenticate".into(),
        origin_stage: Some("authority.request".into()),
        retryable: false,
        diagnostic_id: "diag_11111111-1111-4111-8111-111111111111".into(),
    };
    super::write_daemon_run_status_marker_with_failure(
        &path,
        "wrapper_startup_failed",
        true,
        None,
        Some(&failure),
    );
    let marker = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert_eq!(marker.operation_failure.as_ref(), Some(&failure));
    let request = test_daemon_request_record("failure", vec![], "workspace".into(), 30);
    let mut child = test_daemon_run_child(&request, std::process::id());
    child.status_file_path = Some(path.clone());
    let registry = std::collections::HashMap::from([("failure".into(), child)]);
    assert_eq!(
        super::daemon_run_snapshot_items_from_guard(&registry)[0]
            .operation_failure
            .as_ref(),
        Some(&failure)
    );
    let mut malformed = serde_json::to_value(&marker).unwrap();
    malformed["operationFailure"] = serde_json::json!({ "code": "PRIVATE", "token": "PRIVATE" });
    let compatible: DaemonRunStatusMarker = serde_json::from_value(malformed).unwrap();
    assert_eq!(compatible.phase, "wrapper_startup_failed");
    assert!(compatible.operation_failure.is_none());
    write_foreign_status_marker(&path, marker);
    assert!(
        super::daemon_run_snapshot_items_from_guard(&registry)[0]
            .operation_failure
            .is_none()
    );
    write_daemon_run_status_marker_to_path(&path, "relay_registered", false, None);
    assert!(
        read_daemon_run_status_marker(Some(&path))
            .unwrap()
            .operation_failure
            .is_none()
    );
}

fn handoff_candidate(
    key: &str,
    version: &str,
    phase: &str,
    pending_at: Option<u64>,
) -> super::DaemonRunHandoffCandidate {
    let mut marker = replacement_ready_marker(7, version, Some(1));
    marker.phase = phase.to_string();
    marker.background_tasks = Some(0);
    super::DaemonRunHandoffCandidate {
        key: key.to_string(),
        pid: 7,
        marker: Some(marker),
        pending: pending_at.map(|at| super::DaemonHandoffRequest {
            version: "0.16.500".to_string(),
            executable: PathBuf::from("/opt/xmatrix"),
            requested_at_millis: at,
        }),
    }
}

#[test]
fn daemon_moves_only_idle_runs_behind_its_version() {
    use super::next_daemon_run_handoff;
    let now = 100 * 60 * 1000;
    let requested = HashMap::new();
    let pick = |candidates: &[super::DaemonRunHandoffCandidate]| {
        next_daemon_run_handoff(candidates, &requested, "0.16.500", now)
            .map(|candidate| candidate.key.clone())
    };

    assert_eq!(
        pick(&[handoff_candidate(
            "current",
            "0.16.500",
            "turn_completed",
            None
        )]),
        None
    );
    assert_eq!(
        pick(&[handoff_candidate("busy", "0.16.499", "turn_running", None)]),
        None
    );
    assert_eq!(
        pick(&[
            handoff_candidate("busy", "0.16.499", "turn_running", None),
            handoff_candidate("idle", "0.16.499", "turn_completed", None),
        ]),
        Some("idle".to_string())
    );

    // The marker must be the tracked wrapper's own.
    let mut foreign = handoff_candidate("foreign", "0.16.499", "turn_completed", None);
    foreign.pid = 8;
    assert_eq!(pick(&[foreign]), None);

    // Between turns with a background task (a CI wait) still running is not
    // idle: the move would kill it.
    let mut waiting = handoff_candidate("waiting", "0.16.499", "turn_completed", None);
    waiting.marker.as_mut().unwrap().background_tasks = Some(1);
    assert_eq!(pick(&[waiting]), None);
    // A runtime that never reports tasks (unset count) is idle: no watch.
    let mut unknown = handoff_candidate("unknown", "0.16.499", "turn_completed", None);
    unknown.marker.as_mut().unwrap().background_tasks = None;
    assert_eq!(pick(&[unknown]), Some("unknown".to_string()));
}

#[test]
fn daemon_moves_runs_one_at_a_time_and_backs_off() {
    use super::next_daemon_run_handoff;
    let now = 100 * 60 * 1000;
    let requested = HashMap::new();

    // A fresh request elsewhere is still being carried out.
    let fresh = [
        handoff_candidate("moving", "0.16.499", "turn_completed", Some(now - 1_000)),
        handoff_candidate("waiting", "0.16.499", "turn_completed", None),
    ];
    assert!(next_daemon_run_handoff(&fresh, &requested, "0.16.500", now).is_none());

    // A stale one (its run stayed busy) no longer holds the others back, and
    // is not rewritten.
    let stale = [
        handoff_candidate(
            "stuck",
            "0.16.499",
            "turn_completed",
            Some(now - 4 * 60 * 1000),
        ),
        handoff_candidate("waiting", "0.16.499", "turn_completed", None),
    ];
    assert_eq!(
        next_daemon_run_handoff(&stale, &requested, "0.16.500", now)
            .map(|candidate| candidate.key.as_str()),
        Some("waiting")
    );

    // A run that was asked recently and did not move waits for the retry.
    let candidates = [handoff_candidate(
        "failed",
        "0.16.499",
        "turn_completed",
        None,
    )];
    let recent = HashMap::from([("failed".to_string(), now - 60 * 1000)]);
    assert!(next_daemon_run_handoff(&candidates, &recent, "0.16.500", now).is_none());
    let old = HashMap::from([("failed".to_string(), now - 11 * 60 * 1000)]);
    assert!(next_daemon_run_handoff(&candidates, &old, "0.16.500", now).is_some());
}

#[test]
fn a_handoff_request_sits_next_to_its_run_status_file() {
    use super::daemon_handoff_request_path;
    assert_eq!(
        daemon_handoff_request_path(Path::new("/runs/run-1.status.json")),
        Some(PathBuf::from("/runs/run-1.handoff.json"))
    );
    assert_eq!(
        daemon_handoff_request_path(Path::new("/runs/other.json")),
        None
    );
}

#[test]
fn daemon_supersedes_stale_or_older_version_handoff_requests_while_preferring_fresh_runs() {
    use super::next_daemon_run_handoff;
    let now = 100 * 60 * 1000;
    let requested = HashMap::new();

    // A pending request for an older daemon version (past the 3m in-progress window)
    // is superseded so a stale `.handoff.json` never blocks future upgrades.
    let mut older_version_pending = handoff_candidate(
        "old-pending",
        "0.16.498",
        "turn_completed",
        Some(now - 4 * 60 * 1000),
    );
    older_version_pending.pending.as_mut().unwrap().version = "0.16.499".to_string();
    assert_eq!(
        next_daemon_run_handoff(&[older_version_pending], &requested, "0.16.500", now)
            .map(|candidate| candidate.key.as_str()),
        Some("old-pending")
    );

    // Same-version pending past the 10m retry window is also eligible again,
    // while runs with no pending file are still picked first.
    let retryable_pending = || {
        handoff_candidate(
            "retryable",
            "0.16.499",
            "turn_completed",
            Some(now - 11 * 60 * 1000),
        )
    };
    let fresh_waiting = handoff_candidate("fresh", "0.16.499", "turn_completed", None);
    assert_eq!(
        next_daemon_run_handoff(
            &[retryable_pending(), fresh_waiting],
            &requested,
            "0.16.500",
            now,
        )
        .map(|candidate| candidate.key.as_str()),
        Some("fresh")
    );
    assert_eq!(
        next_daemon_run_handoff(&[retryable_pending()], &requested, "0.16.500", now)
            .map(|candidate| candidate.key.as_str()),
        Some("retryable")
    );

    // Same-version pending between 3m and 10m is NOT immediately rewritten.
    let cooling_down = handoff_candidate(
        "cooling",
        "0.16.499",
        "turn_completed",
        Some(now - 4 * 60 * 1000),
    );
    assert!(next_daemon_run_handoff(&[cooling_down], &requested, "0.16.500", now).is_none());
}

#[test]
fn stale_antigravity_background_tasks_clear_only_when_resting_and_disk_idle() {
    use super::should_clear_stale_antigravity_background_tasks;
    let brain = std::env::temp_dir().join(format!(
        "xmatrix-stale-agy-bg-{}",
        uuid::Uuid::new_v4()
    ));
    let session_id = "sess-ghost-bg";
    let sys = brain.join(session_id).join(".system_generated");
    std::fs::create_dir_all(sys.join("tasks")).unwrap();
    std::fs::create_dir_all(sys.join("messages").join("undelivered")).unwrap();

    let now = 200 * 60 * 1000;
    let mut marker = replacement_ready_marker(42, "4.16.1-beta.378", Some(now - 5 * 60 * 1000));
    marker.phase = "turn_completed".to_string();
    marker.wrapper_args = Some(vec!["agy".to_string()]);
    marker.background_tasks = Some(2);

    // Resting Antigravity run with no active subagents, task logs, or wakeups clears.
    assert!(should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &marker,
        Some(&brain),
        Some(session_id),
        now,
    ));

    // Non-Antigravity harness (Claude) is never touched.
    let mut claude_marker = marker.clone();
    claude_marker.wrapper_args = Some(vec!["claude".to_string()]);
    assert!(!should_clear_stale_antigravity_background_tasks(
        42,
        Some("claude"),
        &claude_marker,
        Some(&brain),
        Some(session_id),
        now,
    ));

    // Within the 60s resting grace window, keep reported background tasks.
    let mut just_finished = marker.clone();
    just_finished.wrapper_ready_at_millis = Some(now - 30 * 1000);
    assert!(!should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &just_finished,
        Some(&brain),
        Some(session_id),
        now,
    ));

    // Active turn is never cleared.
    let mut running = marker.clone();
    running.phase = "turn_running".to_string();
    assert!(!should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &running,
        Some(&brain),
        Some(session_id),
        now,
    ));

    // A fresh running background command log blocks clearing.
    let task_log = sys.join("tasks").join("task-101.log");
    std::fs::write(&task_log, "running\n").unwrap();
    assert!(!should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &marker,
        Some(&brain),
        Some(session_id),
        now,
    ));
    std::fs::remove_file(&task_log).unwrap();

    // A fresh undelivered wakeup message blocks clearing.
    let wakeup = sys.join("messages").join("undelivered").join("wake.json");
    std::fs::write(&wakeup, r#"{"sender":"system","content":"wake"}"#).unwrap();
    assert!(!should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &marker,
        Some(&brain),
        Some(session_id),
        now,
    ));
    std::fs::remove_file(&wakeup).unwrap();

    // Without a session id, require the full 45m ANTIGRAVITY_TASK_STALE_AFTER window.
    assert!(!should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &marker,
        Some(&brain),
        None,
        now,
    ));
    let mut long_idle = marker.clone();
    long_idle.wrapper_ready_at_millis = Some(now - 46 * 60 * 1000);
    assert!(should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &long_idle,
        Some(&brain),
        None,
        now,
    ));

    let _ = std::fs::remove_dir_all(&brain);
}

#[test]
fn recovered_standby_run_env_populates_run_identity_and_drops_standby_slot() {
    use super::{HANDOFF_REPLACEMENT_REMOVED_ENV, recovered_run_env_from_persisted_run};
    assert!(
        HANDOFF_REPLACEMENT_REMOVED_ENV
            .contains(&xmatrix_cli_core::run_env::STANDBY_SLOT_ENV)
    );
    let run: super::PersistedDaemonRun = serde_json::from_value(serde_json::json!({
        "pid": 4000800,
        "profileId": "profile:test",
        "cwd": "/home/daniel/.xmatrix-management/standby-abc",
        "runId": "chan-1:1#1",
        "executionKey": "exec:1",
        "instanceId": "chan-1:1",
        "resumeSessionKey": "resume:u:chan-1:chan-1:1",
        "agentId": "chan-1:1",
        "agentName": "antigravity",
        "agentPresetId": "antigravity",
        "authCapability": "sha256:authcap",
        "requestCapability": "sha256:reqcap",
        "requestContext": {
            "agentId": "chan-1:1",
            "agentName": "antigravity",
            "spaceId": "space-1",
            "channelId": "chan-1",
            "runId": "chan-1:1#1",
            "executionKey": "exec:1",
            "workspaceCwd": "/home/daniel/.xmatrix-management/standby-abc",
            "admittedSecrets": []
        },
        "statusFilePath": "/home/daniel/.config/xmatrix/runs/chan-1.status.json",
        "stdoutLogPath": "/home/daniel/.config/xmatrix/runs/chan-1.out.log",
        "stderrLogPath": "/home/daniel/.config/xmatrix/runs/chan-1.err.log",
        "updatedAt": "1"
    }))
    .unwrap();
    let env = recovered_run_env_from_persisted_run(
        &run,
        Some("http://127.0.0.1:41001"),
        Some("http://127.0.0.1:41002"),
        Some(r#"{"ownerUserId":"owner-1","machineId":"machine:abc"}"#),
    );
    assert_eq!(
        env.get("XMATRIX_OWNER_USER_ID").map(String::as_str),
        Some("owner-1")
    );
    assert_eq!(
        env.get("XMATRIX_RUN_STATUS_FILE").map(String::as_str),
        Some("/home/daniel/.config/xmatrix/runs/chan-1.status.json")
    );
    assert_eq!(env.get("XMATRIX_RUN_ID").map(String::as_str), Some("chan-1:1#1"));
    assert_eq!(env.get("XMATRIX_EXECUTION_KEY").map(String::as_str), Some("exec:1"));
    assert_eq!(
        env.get("XMATRIX_AUTO_JOIN_CHANNEL_ID").map(String::as_str),
        Some("chan-1")
    );
    assert_eq!(
        env.get("XMATRIX_RESUME_SESSION_KEY").map(String::as_str),
        Some("resume:u:chan-1:chan-1:1")
    );
    assert_eq!(
        env.get("XMATRIX_DAEMON_AUTH_CAPABILITY").map(String::as_str),
        Some("sha256:authcap")
    );
    assert_eq!(
        env.get("XMATRIX_DAEMON_REQUEST_CAPABILITY").map(String::as_str),
        Some("sha256:reqcap")
    );
    assert_eq!(
        env.get("XMATRIX_DAEMON_AUTH_URL").map(String::as_str),
        Some("http://127.0.0.1:41001")
    );
    assert_eq!(
        env.get("XMATRIX_DAEMON_REQUEST_URL").map(String::as_str),
        Some("http://127.0.0.1:41002")
    );
    assert_eq!(
        env.get("XMATRIX_WORKSPACE_MACHINE_ID").map(String::as_str),
        Some("machine:abc")
    );
    assert!(!env.contains_key(xmatrix_cli_core::run_env::STANDBY_SLOT_ENV));
}

#[cfg(unix)]
async fn assert_daemon_registry_snapshot(registry: &DaemonRunRegistry, run_id: &str, pid: u32) {
    let snapshot = {
        let guard = registry.lock().await;
        super::daemon_run_snapshot_items_from_guard(&guard)
    };
    assert_eq!(snapshot.len(), 1);
    assert_eq!(snapshot[0].run_id.as_deref(), Some(run_id));
    assert_eq!(snapshot[0].pid, Some(pid));
}

fn require_node_fixture_runtime() {
    let node = std::process::Command::new("node")
        .arg("--version")
        .output()
        .expect("Node.js is required by the workspace test toolchain");
    assert!(node.status.success(), "Node.js must be runnable");
}

async fn initialized_live_codex_session(slug: &str) -> CodexAppSession {
    let cwd = std::env::temp_dir().join(format!("{slug}-{}", std::process::id()));
    std::fs::create_dir_all(&cwd).expect("create temp cwd");
    let cwd = cwd.to_string_lossy().to_string();
    let mut session = CodexAppSession::spawn("codex", Some(&cwd), None)
        .await
        .expect("spawn codex app-server");
    session
        .initialize(Some(&cwd), None, false)
        .await
        .expect("initialize codex app-server");
    session
}

async fn assert_existing_daemon_claim(
    registry: &DaemonRunRegistry,
    inflight: &super::DaemonSpawnInflight,
    intent: &super::DaemonSpawnRequest,
) {
    assert!(matches!(
        claim_daemon_spawn(registry, inflight, intent, None, None).await,
        DaemonSpawnClaim::Existing(DaemonSpawnResultParts { ok: true, .. })
    ));
}

fn write_foreign_status_marker(path: &std::path::Path, mut marker: DaemonRunStatusMarker) {
    marker.pid = marker.pid.saturating_add(1);
    std::fs::write(path, serde_json::to_vec(&marker).unwrap()).unwrap();
}

#[tokio::test]
async fn codex_trace_flushes_text_before_later_tools_and_preserves_message_ids() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let agent = test_serialized_agent("codex-trace");
        let (url, _, traces, _) = trace_fixture_hub(agent.clone()).await;
        let relay = AgentInstanceConnectionClient::new(
            url,
            "token".into(),
            "codex-trace".into(),
            "codex".into(),
            None,
        );
        relay.register().await.unwrap();
        let relay = Arc::new(relay);
        let mut session = initialized_codex_fixture("codex-trace-order").await;
        let turn = session
            .submit_turn(CodexTurnRequest {
                trace_relay: Some(&relay),
                trace_channel_id: Some("channel-1"),
                ..CodexTurnRequest::new("work", &agent)
            })
            .await
            .unwrap();
        assert_eq!(turn.local_output, "firstsecond");
        let events = completed_trace_events(&traces).await;
        let text = events
            .iter()
            .position(|event| event["metadata"]["payload"]["phase"] == "assistant_delta")
            .unwrap();
        let tool = events
            .iter()
            .position(|event| {
                event["metadata"]["payload"]["payload"]["runtimeMethod"] == "item/started"
            })
            .unwrap();
        assert!(
            text < tool,
            "received text must precede the tool that follows it"
        );
        let messages = events
            .iter()
            .filter(|event| event["metadata"]["payload"]["phase"] == "assistant_delta")
            .map(|event| {
                event["metadata"]["payload"]["payload"]["messageId"]
                    .as_str()
                    .unwrap()
            })
            .collect::<Vec<_>>();
        assert_eq!(messages, ["message-1", "message-2"]);
        session.shutdown().await;
        relay.disconnect();
    })
    .await
    .expect("Codex trace fixture completes");
}

/// #2050: a resume Codex refuses because another live app-server writes the
/// thread used to fail with Codex's bare refusal, which named no process and
/// gave the user nothing to do. It must name the process that opened the
/// thread, say how to end the conflict, keep the session's thread, and never
/// start a new thread in its place.
#[tokio::test]
async fn codex_resume_refused_by_active_writer_names_the_holder_and_keeps_the_thread() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let root = TempDir::new("codex-writer");
        let _env = EnvGuard::new()
            .set("XMATRIX_CONFIG_DIR", root.path())
            .set("XMATRIX_RUN_ID", "instance-held#1");
        let key = Some("resume:owner:channel:instance-held");
        let fixture = |capture: &Path| {
            vec![
                goal_runtime_fixture_path(),
                "codex-resume-held".to_string(),
                format!("--capture-requests={}", capture.display()),
            ]
        };

        // The first Run opens the thread and keeps its app-server running.
        let first_capture = root.join("first.jsonl");
        let mut holder = CodexAppSession::spawn_stdio_with_prefix_args(
            "node",
            &fixture(&first_capture),
            root.to_str(),
            None,
        )
        .await
        .unwrap();
        holder.initialize(root.to_str(), key, false).await.unwrap();
        let holder_pid = holder.child.id().unwrap();

        // The next Run of the same session is refused by Codex.
        let second_capture = root.join("second.jsonl");
        let mut refused = CodexAppSession::spawn_stdio_with_prefix_args(
            "node",
            &fixture(&second_capture),
            root.to_str(),
            None,
        )
        .await
        .unwrap();
        let error = refused
            .initialize(root.to_str(), key, true)
            .await
            .unwrap_err()
            .to_string();
        refused.shutdown().await;
        holder.shutdown().await;

        assert!(error.starts_with("harness_session_in_use: "), "{error}");
        assert!(error.contains("codex-fixture-thread"), "{error}");
        assert!(error.contains(&format!("Codex process {holder_pid}")), "{error}");
        assert!(error.contains(&format!("xMatrix process {}", std::process::id())), "{error}");
        assert!(error.contains("Run instance-held#1"), "{error}");
        assert!(error.contains("then send the message again"), "{error}");
        assert_eq!(
            load_codex_resume_session_id(key).as_deref(),
            Some("codex-fixture-thread"),
            "the session keeps its thread"
        );
        let methods: Vec<String> = std::fs::read_to_string(&second_capture)
            .unwrap()
            .lines()
            .filter_map(|line| {
                serde_json::from_str::<Value>(line).ok()?["method"]
                    .as_str()
                    .map(str::to_string)
            })
            .collect();
        assert!(methods.contains(&"thread/resume".to_string()));
        assert!(
            !methods.contains(&"thread/start".to_string()),
            "a refused resume must not start a new thread: {methods:?}"
        );

        // Once the holder is gone, the record no longer names a live process.
        let gone = codex_thread_in_use_error(
            "codex-fixture-thread",
            load_codex_thread_writer(key).as_ref(),
            &[],
        )
        .to_string();
        assert!(gone.contains("another Codex process on this computer"), "{gone}");
        assert!(!gone.contains(&holder_pid.to_string()), "{gone}");
    })
    .await
    .expect("Codex writer fixture completes");
}
