///| Whitebox tests for `mention_complete`, `codex_voice_client`, `live_block_node_views`,
///| `channel_block_yjs_client`, `image_viewer_controller`, and `human_relay`.

///|
test "mention_complete covers actions, target entries, agent lookup, and command completion" {
  assert_eq(mce_normalize_candidate_action("agent-model-switch"), "agent-model-switch")
  assert_eq(mce_normalize_candidate_action("unknown"), "")

  let targets = mce_plan_channel_target_entries("{\"instanceTargetScope\":\"channel\",\"broadcastNames\":[\"all\"],\"humans\":[{\"sourceIndex\":0,\"id\":\"u1\",\"name\":\"Alice\",\"handle\":\"alice\",\"canonicalName\":\"alice\",\"canonicalMention\":\"alice\"},{\"sourceIndex\":1,\"id\":\"u2\",\"name\":\"all\",\"handle\":\"bob\",\"canonicalName\":\"all\",\"canonicalMention\":\"bob\"}],\"agents\":[{\"sourceIndex\":0,\"id\":\"a1\",\"composable\":true,\"canonicalName\":\"claude\",\"nameKey\":\"claude\"}],\"apps\":[{\"sourceIndex\":0,\"id\":\"github\"}]}")
  assert_true(ce_contains(targets, "Alice"))
  assert_true(ce_contains(targets, "app:github"))

  assert_eq(mce_find_mention_agent_index(["claude", "claude"], [false, true], "claude"), 1)
  assert_eq(mce_find_mention_agent_index(["codex"], [false], "codex"), 0)
  assert_eq(mce_find_unique_instance_target_index(["claude:1", "claude:2"], "claude:2"), 1)
  assert_eq(mce_find_unique_instance_target_index(["claude:1", "claude:1"], "claude:1"), -1)

  let cmd_list = mce_plan_agent_command_completion("{\"mention\":\"claude:1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"commandTail\":\"mod\"}")
  assert_true(ce_contains(cmd_list, "command_list"))
  let cfg_list = mce_plan_agent_command_completion("{\"mention\":\"claude:1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"commandTail\":\"config \",\"parameters\":[{\"id\":\"fast\",\"label\":\"Fast\",\"summaryDesc\":\"On\",\"options\":[{\"value\":\"on\",\"label\":\"On\",\"description\":\"Current\"}]}]}")
  assert_true(ce_contains(cfg_list, "/config fast"))
  let fast_opts = mce_plan_agent_command_completion("{\"mention\":\"claude:1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"commandTail\":\"fast o\",\"parameters\":[{\"id\":\"fast\",\"label\":\"Fast\",\"options\":[{\"value\":\"on\",\"label\":\"On\",\"description\":\"Current\"}]}]}")
  assert_true(ce_contains(fast_opts, "/fast on"))
  let model_opts = mce_plan_agent_command_completion("{\"mention\":\"claude:1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"commandTail\":\"model \",\"currentModel\":\"gpt-5\",\"advertised\":[{\"token\":\"/model\",\"argumentSource\":\"agent-models\"}],\"schemaNodes\":[{\"id\":\"model\",\"token\":\"/model\",\"nextSource\":\"agent-models\"}],\"models\":[{\"id\":\"m1\",\"model\":\"gpt-5\",\"displayName\":\"GPT-5\"}]}")
  assert_true(ce_contains(model_opts, "Current model"))
  let effort_opts = mce_plan_agent_command_completion("{\"mention\":\"claude:1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"commandTail\":\"effort \",\"currentEffort\":\"high\",\"advertised\":[{\"token\":\"/effort\",\"argumentSource\":\"agent-efforts\"}],\"schemaNodes\":[],\"efforts\":[{\"effort\":\"high\",\"description\":\"Deep\"},{\"effort\":\"low\",\"description\":\"\"}]}")
  assert_true(ce_contains(effort_opts, "Current effort"))
  let goal_opts = mce_plan_agent_command_completion("{\"mention\":\"claude:1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"commandTail\":\"goal \",\"supportsGoal\":true,\"advertised\":[],\"schemaNodes\":[{\"id\":\"goal\",\"token\":\"/goal\",\"nextSource\":\"\"}]}")
  assert_true(ce_contains(goal_opts, "goal_nodes"))
}

///|
test "codex_voice_client covers protocol, payloads, candidates, transport, sideband, batching, and reminders" {
  assert_true(cvc_starts_conversation("speech_started"))
  assert_false(cvc_starts_conversation("context_appended"))
  assert_eq(cvc_parse_entity_version(true, 3.0, false, 0.0), 3)
  assert_eq(cvc_parse_entity_version(false, 0.0, true, 0.5), -1)
  assert_true(ce_contains(cvc_plan_catalog_error("unsupported", "Mac"), "Mac"))
  assert_true(ce_contains(cvc_plan_catalog_error("unsupported", ""), "Codex machine"))
  assert_eq(cvc_plan_catalog_error("", ""), "Couldn't load available Codex voices")

  let send_p = cvc_build_send_message_payload("{\"body\":\"hi\",\"launch\":true,\"clientMessageId\":\" c1 \",\"underMessageId\":\"m1\",\"metadata\":{\"a\":1},\"fold\":{\"kind\":\"x\"},\"voiceHandoff\":{\"surface\":\"s\"}}")
  assert_true(ce_contains(send_p, "\"clientMessageId\":\"c1\""))
  assert_true(ce_contains(send_p, "\"underMessageId\":\"m1\""))
  let patch_p = cvc_build_patch_message_payload("{\"body\":\"v2\",\"baseBody\":\"v1\",\"hasFold\":true,\"fold\":null,\"expectedEntityVersion\":2}")
  assert_true(ce_contains(patch_p, "\"expectedEntityVersion\":2"))

  let cands = cvc_build_machine_candidates("{\"machineId\":\"m1\",\"machineName\":\"Primary\",\"machineCandidates\":[{\"machineId\":\"m2\",\"machineName\":\"Backup\"},{\"machineId\":\"m2\",\"machineName\":\"Dup\"}]}")
  assert_true(ce_contains(cands, "Primary"))

  assert_true(cvc_is_peer_connected("open", "new", "new"))
  assert_true(cvc_is_peer_failed("failed", "connected"))
  assert_eq(cvc_plan_disconnect_state("failed", "new"), "end")
  assert_eq(cvc_plan_disconnect_state("disconnected", "new"), "arm_timer")
  assert_eq(cvc_plan_disconnect_state("connected", "connected"), "clear_timer")

  assert_true(ce_contains(cvc_plan_server_event("speech_started", true), "\"emitVoiceActivity\":true"))
  assert_true(ce_contains(cvc_plan_server_event("error", true), "transcript"))
  assert_true(ce_contains(cvc_plan_server_event("error", false), "state_error"))

  let sb = cvc_plan_sideband_outcome("{\"status\":\"events\",\"currentSeq\":1,\"nextSeq\":3,\"events\":[{\"kind\":\"user_done\",\"seq\":2,\"text\":\"hi\"},{\"kind\":\"delegation\",\"seq\":3,\"text\":\"go\",\"itemId\":\"\"},{\"kind\":\"tool_call\",\"seq\":4,\"text\":\"{}\",\"itemId\":\"tc1\",\"tool\":\"read\"},{\"kind\":\"closed\",\"seq\":5,\"text\":\"\"}]}")
  assert_true(ce_contains(sb, "stop_remote_closed"))
  assert_true(ce_contains(cvc_plan_sideband_outcome("{\"status\":\"failed\",\"error\":\"unsupported\"}"), "exit"))
  assert_true(ce_contains(cvc_plan_sideband_outcome("{\"status\":\"failed\",\"error\":\"session closed\"}"), "stop_remote_closed"))
  assert_true(ce_contains(cvc_plan_sideband_outcome("{\"status\":\"unknown\"}"), "failure"))

  assert_true(ce_contains(cvc_plan_opening_reminder_tick("{\"hasContextAck\":true,\"lastContextAckAt\":2000,\"sentAt\":1000,\"now\":5500,\"speechAvailableAt\":0,\"expiryMs\":6000}"), "\"action\":\"send\""))
  assert_true(ce_contains(cvc_plan_opening_reminder_tick("{\"hasContextAck\":true,\"lastContextAckAt\":2000,\"sentAt\":1000,\"now\":4000,\"speechAvailableAt\":0,\"expiryMs\":6000}"), "\"action\":\"reschedule\""))
  assert_true(ce_contains(cvc_plan_opening_reminder_tick("{\"closed\":true}"), "\"action\":\"noop\""))

  assert_true(ce_contains(cvc_plan_context_batch("user", "developer", 100, 50, 4800), "\"flushBefore\":true"))
  assert_eq(cvc_should_fallback_speak_to_context("failed", "unsupported", false, false), "fallback_context")
  assert_eq(cvc_should_fallback_speak_to_context("failed", "err", true, true), "return_null")
  assert_eq(cvc_should_fallback_speak_to_context("ok", "", false, false), "done")
}

///|
test "live_block_node_views covers attachment parsing, language norm, picture rows, image render and code sync" {
  assert_eq(lbnv_attachment_id_from_src("attachment:abc123", false), "abc123")
  assert_eq(lbnv_attachment_id_from_src("attachment:bad space", false), "")
  assert_eq(lbnv_attachment_id_from_src("hash123", true), "hash123")
  assert_eq(lbnv_normalize_code_language("  typescript title=foo "), "typescript")
  assert_eq(lbnv_normalize_code_language("   "), "")
  assert_true(lbnv_is_attachment_picture_row("paragraph", ["attachment_image", "hard_break", "blank_text"]))
  assert_false(lbnv_is_attachment_picture_row("paragraph", ["attachment_image", "other"]))

  assert_true(ce_contains(lbnv_plan_image_render("{\"refId\":\"r1\",\"hasPortals\":true,\"canRenderViaPortal\":true,\"portalKey\":\"\"}"), "portal_attachment"))
  assert_true(ce_contains(lbnv_plan_image_render("{\"rawSrc\":\"https://x\",\"rawAlt\":\"a\",\"refId\":\"\",\"hasPortals\":true,\"canRenderMarkdownViaPortal\":true,\"portalKey\":\"\"}"), "portal_markdown"))
  assert_true(ce_contains(lbnv_plan_image_render("{\"refId\":\"r1\",\"isVideo\":true,\"layoutMode\":\"video\",\"surfaceState\":\"media\",\"effectiveUrl\":\"blob:1\",\"hasProgress\":true,\"progressPct\":40,\"progressMeasured\":true,\"removable\":true}"), "mount_video"))
  assert_true(ce_contains(lbnv_plan_image_render("{\"refId\":\"r1\",\"isVideo\":false,\"layoutMode\":\"image_tile\",\"surfaceState\":\"download_progress\",\"hasDownloadRefs\":false}"), "mount_download"))
  assert_true(ce_contains(lbnv_plan_image_render("{\"refId\":\"r1\",\"surfaceState\":\"unavailable\",\"lastFrame\":\"natural\",\"layoutMode\":\"natural\"}"), "mount_unavailable"))
  assert_true(ce_contains(lbnv_plan_image_render("{\"refId\":\"r1\",\"surfaceState\":\"loading_skeleton\",\"lastFrame\":\"natural\",\"layoutMode\":\"natural\"}"), "mount_skeleton"))
  assert_true(ce_contains(lbnv_plan_image_render("{\"refId\":\"r1\",\"surfaceState\":\"fallback_label\",\"lastFrame\":\"natural\",\"layoutMode\":\"natural\"}"), "mount_fallback"))

  let code_plan = lbnv_plan_code_block_sync("{\"isMermaid\":true,\"normalizedMermaid\":\"graph TD; A-->B\",\"showMermaidSource\":false,\"mermaidError\":\"\",\"lastRenderedMermaidSource\":\"\",\"lineCount\":30,\"longThreshold\":20,\"shouldCollapseLong\":true}")
  assert_true(ce_contains(code_plan, "\"startMermaidRender\":true"))
  assert_true(ce_contains(code_plan, "\"bodyHidden\":true"))
}

///|
test "channel_block_yjs_client covers close/ticket/notice transitions and recovery deltas" {
  assert_eq(cby_fallback_reason(true, 403, ""), "http_403")
  assert_eq(cby_fallback_reason(false, 0, "boom"), "boom")
  assert_eq(cby_fallback_reason(false, 0, ""), "unavailable")
  assert_true(cby_can_transmit_sync(false, false, false, false, false))
  assert_false(cby_can_transmit_sync(false, false, false, false, true))

  assert_true(ce_contains(cby_plan_close_decision(false, false, 4090, 4090, true), "crdt_epoch_reset"))
  assert_true(ce_contains(cby_plan_close_decision(false, false, 4004, 4090, true), "deleted"))
  assert_true(ce_contains(cby_plan_close_decision(false, false, 1006, 4090, false), "ws_closed_1006"))
  assert_true(ce_contains(cby_plan_close_decision(false, false, 1006, 4090, true), "reconnect"))

  assert_true(ce_contains(cby_plan_ticket_validation("{\"protocol\":\"xmatrix-block-v1\",\"expectedPrefix\":\"xmatrix-block-\",\"canEdit\":true,\"hasEntityVersion\":true,\"entityVersion\":5,\"heartbeat\":\"ping\",\"expectedHeartbeat\":\"ping\"}"), "\"ok\":true"))
  assert_true(ce_contains(cby_plan_ticket_validation("{\"protocol\":\"bad\",\"expectedPrefix\":\"xmatrix-block-\"}"), "unsupported_protocol"))
  assert_true(ce_contains(cby_plan_ticket_validation("{\"protocol\":\"xmatrix-block-v1\",\"expectedPrefix\":\"xmatrix-block-\",\"canEdit\":false,\"canAppend\":false}"), "read_only"))

  assert_true(ce_contains(cby_plan_notice_transition("{\"draining\":true,\"noticeType\":\"committed\",\"pendingFlushCount\":1,\"noticeEntityVersion\":7}"), "\"closeNow\":true"))
  assert_true(ce_contains(cby_plan_notice_transition("{\"draining\":true,\"noticeType\":\"error\",\"noticeMessage\":\"bad\"}"), "\"settleTombstones\":\"error\""))
  assert_true(ce_contains(cby_plan_notice_transition("{\"draining\":true,\"noticeType\":\"closed\"}"), "\"settleTombstones\":\"ok\""))
  assert_true(ce_contains(cby_plan_notice_transition("{\"draining\":false,\"noticeType\":\"session\",\"noticeEntityVersion\":3}"), "\"checkEpoch\":true"))
  assert_true(ce_contains(cby_plan_notice_transition("{\"draining\":false,\"noticeType\":\"closed\"}"), "\"stopAndEvict\":true"))

  let deltas = cby_compute_recovery_deltas("{\"docClientId\":1,\"createdRange\":[1,10,2],\"deletedIds\":[[1,2,3]],\"textNodes\":[[{\"client\":1,\"clock\":1,\"length\":1,\"deleted\":false,\"countable\":false,\"hasFmtKey\":true,\"fmtKey\":\"bold\",\"fmtVal\":true},{\"client\":1,\"clock\":10,\"length\":1,\"deleted\":false,\"countable\":false,\"hasFmtKey\":true,\"fmtKey\":\"bold\",\"fmtVal\":null},{\"client\":1,\"clock\":5,\"length\":4,\"deleted\":false,\"countable\":true,\"str\":\"abcd\"},{\"client\":1,\"clock\":2,\"length\":3,\"deleted\":true,\"countable\":true,\"str\":\"xyz\"}]],\"elementAttrs\":[{\"client\":1,\"clock\":0,\"entries\":[{\"key\":\"level\",\"afterPresent\":true,\"afterVal\":2,\"history\":[{\"client\":1,\"clock\":10,\"deleted\":false,\"hasVal\":true,\"val\":2},{\"client\":1,\"clock\":0,\"deleted\":true,\"hasVal\":true,\"val\":1}]}]}]}")
  assert_true(ce_contains(deltas, "formatChanges"))
  assert_true(ce_contains(deltas, "deletedTextSlices"))
  assert_true(ce_contains(deltas, "attrChanges"))
}

///|
test "image_viewer_controller covers will-change, render diff, transitions, gestures, tap, wheel and keys" {
  assert_true(ce_contains(ivc_plan_will_change("{\"hasImage\":true,\"hasTrack\":true,\"gestureKind\":\"pan\"}"), "\"imageActive\":true"))
  assert_true(ivc_plan_spring_already_there(1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.001, 0.5))
  assert_true(ce_contains(ivc_plan_render_diff("{\"x\":10,\"y\":20,\"scale\":2,\"opacity\":0.5,\"track\":5,\"backdrop\":0.8,\"fadeOut\":true,\"heading\":2,\"zoomedScale\":1.02,\"naturalScale\":1}"), "Fit to screen"))
  assert_true(ce_contains(ivc_plan_open_transition("{\"reducedMotion\":false,\"hasOrigin\":true,\"sizeWidth\":200,\"sizeHeight\":100,\"elapsedMs\":50,\"originWidth\":50,\"originHeight\":50,\"fromScale\":0.5,\"backdropValue\":0}"), "open_fade"))
  assert_true(ce_contains(ivc_plan_open_transition("{\"reducedMotion\":true}"), "reduced"))
  assert_true(ce_contains(ivc_plan_close_transition("{\"hasOrigin\":false,\"vy\":1.0,\"y\":10,\"scale\":1,\"viewportHeight\":800,\"trackValue\":2}"), "\"fadeOut\":true"))
  assert_true(ce_contains(ivc_plan_navigate(false, 3, 2, 1, false, 0.0), "\"nextIndex\":0"))
  assert_true(ce_contains(ivc_plan_navigate(false, 1, 0, 1, false, 0.0), "nudge"))
  assert_eq(ivc_plan_press_transition(1.0, 1.0, "mouse", 1.0, 1.02), "stay")
  assert_eq(ivc_plan_press_transition(10.0, 0.0, "mouse", 2.0, 1.02), "pan")
  assert_eq(ivc_plan_press_transition(10.0, 2.0, "mouse", 1.0, 1.02), "swipe")
  assert_eq(ivc_plan_press_transition(2.0, 10.0, "mouse", 1.0, 1.02), "dismiss")
  assert_true(ce_contains(ivc_plan_dismiss_step(0.0, 0.0, 1.0, 5.0, 100.0, 500.0), "\"backdrop\""))
  assert_true(ce_contains(ivc_plan_tap_action("{\"pressTime\":100,\"upTime\":200,\"pointerType\":\"touch\",\"onImage\":true,\"zoomed\":false,\"hasPrevTap\":true,\"prevPointerType\":\"touch\",\"prevTime\":0,\"prevDistance\":5}"), "toggle_zoom"))
  assert_true(ce_contains(ivc_plan_tap_action("{\"pressTime\":100,\"upTime\":200,\"pointerType\":\"touch\",\"onImage\":true,\"zoomed\":false,\"hasPrevTap\":false}"), "close_delayed"))
  assert_true(ce_contains(ivc_plan_tap_action("{\"pressTime\":100,\"upTime\":200,\"pointerType\":\"mouse\",\"onImage\":false,\"zoomed\":true}"), "reset_zoom"))
  assert_true(ce_contains(ivc_plan_wheel_action("{\"deltaMode\":1,\"deltaX\":10,\"deltaY\":0,\"ctrlKey\":false,\"baseScale\":2,\"zoomedScale\":1.02}"), "pan_x"))
  assert_true(ce_contains(ivc_plan_wheel_action("{\"deltaMode\":0,\"deltaX\":0,\"deltaY\":20,\"ctrlKey\":true,\"baseScale\":1,\"zoomedScale\":1.02}"), "zoom"))
  assert_eq(ivc_plan_key_down_action("Escape"), "close")
  assert_eq(ivc_plan_key_down_action("ArrowLeft"), "prev")
  assert_eq(ivc_plan_key_down_action("ArrowRight"), "next")
  assert_eq(ivc_plan_key_down_action("+"), "zoom_in")
  assert_eq(ivc_plan_key_down_action("-"), "zoom_out")
  assert_eq(ivc_plan_key_down_action("0"), "reset")
  assert_eq(ivc_plan_key_down_action("a"), "ignore")
}

///|
test "human_relay covers packet classification, channel updated, history gate, membership, quota, and norn ref" {
  assert_eq(hr_classify_packet_frame("space_channel_catalog_changed", false, false), "skip")
  assert_eq(hr_classify_packet_frame("instance_live", false, false), "instance_live")
  assert_eq(hr_classify_packet_frame("channel_created", false, false), "relay_batch")

  let cu = hr_plan_channel_updated_effects("{\"hasPrevious\":true,\"sameAsPrevious\":false,\"prevMode\":\"a\",\"nextMode\":\"b\",\"prevHead\":1,\"nextHead\":2,\"channelId\":\"c1\",\"selectedChannelId\":\"c1\"}")
  assert_true(ce_contains(cu, "\"invalidateAgentTrace\":true"))
  assert_true(ce_contains(cu, "invalidate_sidecars"))

  assert_true(hr_events_affect_shell("activity", []))
  assert_true(hr_events_affect_shell("messages", ["channel_mention"]))
  assert_false(hr_events_affect_shell("messages", ["other"]))

  assert_true(ce_contains(hr_plan_channel_history_gate("{\"channelId\":\"c1\",\"selectedChannelId\":\"c1\",\"unchanged\":true,\"hasBookEntry\":true,\"hasSocketRev\":true,\"socketRev\":5,\"hasHeldRev\":true,\"heldRev\":5,\"rawCount\":1,\"onlineCount\":1}"), "conditional"))
  assert_true(ce_contains(hr_plan_channel_history_gate("{\"channelId\":\"c1\",\"selectedChannelId\":\"c1\",\"unchanged\":true,\"hasBookEntry\":false}"), "invalidate_stale"))
  assert_true(ce_contains(hr_plan_history_commit_watermark("{\"hasCurrentFloor\":true,\"currentFloor\":5,\"hasSocketRev\":true,\"socketRev\":3}"), "\"abort\":true"))
  assert_true(ce_contains(hr_plan_history_commit_watermark("{\"provesSequenceHead\":false,\"hasHistoryHeadSequence\":false,\"onlineMaxSequence\":10,\"hadBookEntry\":false}"), "online_max"))

  assert_true(ce_contains(hr_plan_space_membership_effects("{\"type\":\"space_member_removed\",\"retainsAccess\":false,\"hasGlobalTraceTarget\":true}"), "remove_revoke"))
  assert_eq(hr_plan_registration_quota_refetch(true, "agents"), "none")
  assert_eq(hr_plan_registration_quota_refetch(false, "agents"), "active")
  assert_eq(hr_plan_registration_quota_refetch(false, "messages"), "none_refetch")

  assert_true(ce_contains(hr_plan_message_updated("{\"isAgent\":true,\"sameChannel\":true,\"hasRecalledAt\":true}"), "recall"))
  assert_true(ce_contains(hr_plan_message_updated("{\"isAgent\":true,\"sameChannel\":true,\"hasDeletedAt\":true}"), "delete"))
  assert_true(ce_contains(hr_plan_message_updated("{\"isAgent\":true,\"sameChannel\":true}"), "edit"))

  assert_true(ce_contains(hr_plan_focus_channel_source("c1", "", "messages", "", "", ""), "direct"))
  assert_true(ce_contains(hr_plan_focus_channel_source("", "", "messages", "ck", "", ""), "route_raw"))
  assert_true(ce_contains(hr_plan_focus_channel_source("", "", "other", "", "", ""), "none"))

  assert_eq(hr_extract_norn_request_ref("norn:r12ab:9", "x:norn-request"), "r12ab")
  assert_eq(hr_extract_norn_request_ref("norn:bad:9", "x:norn-request"), "")
}
