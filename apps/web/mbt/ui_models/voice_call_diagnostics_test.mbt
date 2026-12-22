///|
test "voice peer state tag, track settings, dc event, and sideband event classification" {
  assert_eq(@ui_models.voice_normalize_peer_state_tag(Some("connected")), Some("connected"))
  assert_eq(@ui_models.voice_normalize_peer_state_tag(Some("failed")), Some("failed"))
  assert_eq(@ui_models.voice_normalize_peer_state_tag(Some("bogus")), None)
  assert_eq(@ui_models.voice_normalize_peer_state_tag(None), None)

  let s1 = @ui_models.voice_extract_track_settings_json(
    wrap_v(
      "{\"echoCancellation\":true,\"noiseSuppression\":false,\"autoGainControl\":true,\"voiceIsolation\":false,\"channelCount\":1,\"sampleRate\":48000,\"sampleSize\":16,\"latency\":0.0125}",
    ),
    Some("speech"),
  )
  assert_true(s1.contains("\"echoCancellation\":true"))
  assert_true(s1.contains("\"latencyMs\":12.5"))
  assert_true(s1.contains("\"contentHint\":\"speech\""))

  let s2 = @ui_models.voice_extract_track_settings_json(
    wrap_v("{\"echoCancellation\":\"all\",\"latency\":-1,\"channelCount\":-5}"),
    Some("  "),
  )
  assert_true(s2.contains("\"echoCancellation\":\"all\""))
  assert_true(s2.contains("\"latencyMs\":null"))
  assert_true(s2.contains("\"channelCount\":null"))
  assert_true(s2.contains("\"contentHint\":\"none\""))

  let s3 = @ui_models.voice_extract_track_settings_json(
    wrap_v("{\"echoCancellation\":\"remote-only\"}"),
    Some("custom"),
  )
  assert_true(s3.contains("\"echoCancellation\":\"remote-only\""))
  assert_true(s3.contains("\"contentHint\":\"other\""))

  let s4 = @ui_models.voice_extract_track_settings_json(
    wrap_v("{\"echoCancellation\":false}"),
    None,
  )
  assert_true(s4.contains("\"echoCancellation\":false"))
  assert_true(s4.contains("\"contentHint\":null"))

  let s5 = @ui_models.voice_extract_track_settings_json("", Some("music"))
  assert_true(s5.contains("\"echoCancellation\":null"))
  assert_true(s5.contains("\"contentHint\":\"music\""))

  // DataChannel events
  assert_eq(@ui_models.voice_classify_dc_event_json("not-json"), None)
  assert_eq(@ui_models.voice_classify_dc_event_json("123"), None)
  assert_eq(@ui_models.voice_classify_dc_event_json("{\"type\":\"  \"}"), None)
  let dc_cases : FixedArray[(String, String)] = [
    ("{\"type\":\"input_audio_buffer.speech_started\"}", "dc_speech_started"),
    ("{\"type\":\"input_audio_buffer.speech_stopped\"}", "dc_speech_stopped"),
    ("{\"type\":\"output_audio_buffer.started\"}", "dc_output_audio_started"),
    ("{\"type\":\"output_audio_buffer.stopped\"}", "dc_output_audio_stopped"),
    ("{\"type\":\"output_audio_buffer.cleared\"}", "dc_output_audio_cleared"),
    ("{\"type\":\"response.created\"}", "dc_response_created"),
    ("{\"type\":\"response.done\"}", "dc_response_done"),
    ("{\"type\":\"response.cancelled\"}", "dc_response_cancelled"),
    ("{\"type\":\"response.canceled\"}", "dc_response_cancelled"),
    ("{\"type\":\"session.context.appended\"}", "dc_context_appended"),
    ("{\"type\":\"turn.created\"}", "dc_turn_created"),
    ("{\"type\":\"turn.done\",\"turn\":{\"role\":\"user\"}}", "\"tag\":\"user\""),
    ("{\"type\":\"turn.done\",\"turn\":{\"role\":\"assistant\"}}", "\"tag\":\"assistant\""),
    ("{\"type\":\"turn.done\",\"turn\":{\"role\":\"other\"}}", "\"tag\":\"datachannel\""),
    ("{\"type\":\"turn.done\"}", "\"tag\":\"datachannel\""),
    ("{\"type\":\"conversation.item.input_audio_transcription.completed\"}", "\"tag\":\"user\""),
    ("{\"type\":\"response.audio_transcript.done\"}", "\"tag\":\"assistant\""),
    ("{\"type\":\"response.output_audio_transcript.done\"}", "\"tag\":\"assistant\""),
    ("{\"type\":\"delegation.created\"}", "dc_delegation_created"),
    ("{\"type\":\"error\"}", "dc_error"),
    ("{\"type\":\"session.updated\"}", "dc_other"),
  ]
  for pair in dc_cases {
    let res = @ui_models.voice_classify_dc_event_json(pair.0)
    assert_true(res is Some(_))
    assert_true(res.unwrap().contains(pair.1))
  }

  // Sideband events
  assert_eq(@ui_models.voice_classify_sideband_event("user_done"), Some("sideband_user_done"))
  assert_eq(@ui_models.voice_classify_sideband_event("assistant_done"), Some("sideband_assistant_done"))
  assert_eq(@ui_models.voice_classify_sideband_event("delegation"), Some("sideband_delegation"))
  assert_eq(@ui_models.voice_classify_sideband_event("tool_call"), Some("sideband_tool_call"))
  assert_eq(@ui_models.voice_classify_sideband_event("reasoning"), Some("sideband_reasoning"))
  assert_eq(@ui_models.voice_classify_sideband_event("error"), Some("sideband_error"))
  assert_eq(@ui_models.voice_classify_sideband_event("closed"), Some("sideband_closed"))
  assert_eq(@ui_models.voice_classify_sideband_event("unknown"), None)
}

///|
test "voice sample peer stats, collector reducers, and summary formatter" {
  let stats1 = wrap_v(
    "[[\"in-v\",{\"type\":\"inbound-rtp\",\"kind\":\"video\",\"packetsReceived\":9}],[\"in-1\",{\"id\":\"in-1\",\"type\":\"inbound-rtp\",\"kind\":\"audio\",\"packetsReceived\":100,\"packetsLost\":2,\"packetsDiscarded\":1,\"jitter\":0.015,\"audioLevel\":0.5,\"totalAudioEnergy\":1.2,\"totalSamplesReceived\":48000,\"concealedSamples\":960,\"silentConcealedSamples\":480,\"concealmentEvents\":1,\"insertedSamplesForDeceleration\":10,\"removedSamplesForAcceleration\":5,\"jitterBufferDelay\":1.8,\"jitterBufferEmittedCount\":60}],[\"out-1\",{\"type\":\"outbound-rtp\",\"mediaType\":\"audio\",\"packetsSent\":50,\"bytesSent\":4000}],[\"rin-1\",{\"type\":\"remote-inbound-rtp\",\"packetsLost\":1,\"jitter\":0.008,\"roundTripTime\":0.064}],[\"src-fb\",{\"type\":\"media-source\",\"kind\":\"audio\",\"trackIdentifier\":\"other\",\"audioLevel\":0.01}],[\"src-1\",{\"type\":\"media-source\",\"kind\":\"audio\",\"trackIdentifier\":\"mic-1\",\"audioLevel\":0.05,\"totalAudioEnergy\":0.12345,\"echoReturnLoss\":14.5,\"echoReturnLossEnhancement\":18.25}],[\"tr-1\",{\"type\":\"transport\",\"selectedCandidatePairId\":\"pair-1\"}],[\"pair-fb\",{\"type\":\"candidate-pair\",\"state\":\"succeeded\",\"currentRoundTripTime\":0.09}],[\"pair-1\",{\"id\":\"pair-1\",\"type\":\"candidate-pair\",\"state\":\"succeeded\",\"nominated\":true,\"currentRoundTripTime\":0.058,\"localCandidateId\":\"cl\",\"remoteCandidateId\":\"cr\"}],[\"cl\",{\"id\":\"cl\",\"type\":\"local-candidate\",\"candidateType\":\"host\"}],[\"cr\",{\"id\":\"cr\",\"type\":\"remote-candidate\",\"candidateType\":\"prflx\"}],[\"\",{\"type\":\"other\"}]]",
  )
  let r1 = @ui_models.voice_sample_peer_stats_json(
    stats1,
    1,
    1000.0,
    10000.0,
    Some("mic-1"),
    None,
  )
  assert_true(r1.contains("\"inboundJitterMs\":15"))
  assert_true(r1.contains("\"jitterBufferDelayMs\":30"))
  assert_true(r1.contains("\"concealmentRatio\":0.02"))
  assert_true(r1.contains("\"localCandidateType\":\"host\""))
  assert_true(r1.contains("\"remoteCandidateType\":\"prflx\""))

  // Second sample with previous counters + negative delta & fallback pair/source
  let stats2 = wrap_v(
    "[[\"in-1\",{\"type\":\"inbound-rtp\",\"packetsLost\":1,\"totalSamplesReceived\":96000,\"concealedSamples\":5760,\"silentConcealedSamples\":2880,\"concealmentEvents\":3,\"jitterBufferDelay\":4.3,\"jitterBufferEmittedCount\":110}],[\"src-fb\",{\"type\":\"media-source\",\"audioLevel\":0.2}],[\"pair-fb\",{\"type\":\"candidate-pair\",\"state\":\"succeeded\",\"currentRoundTripTime\":0.04,\"localCandidateId\":\"cl2\",\"remoteCandidateId\":\"cr2\"}],[\"cl2\",{\"candidateType\":\"srflx\"}],[\"cr2\",{\"candidateType\":\"relay\"}]]",
  )
  let prev = wrap_v(
    "{\"inboundPacketsLost\":2,\"totalSamplesReceived\":48000,\"concealedSamples\":960,\"silentConcealedSamples\":480,\"concealmentEvents\":1,\"jitterBufferDelaySeconds\":1.8,\"jitterBufferEmittedCount\":60}",
  )
  let r2 = @ui_models.voice_sample_peer_stats_json(
    stats2,
    2,
    -5.0,
    11000.0,
    None,
    Some(prev),
  )
  assert_true(r2.contains("\"deltaInboundPacketsLost\":null"))
  assert_true(r2.contains("\"deltaConcealedSamples\":4800"))
  assert_true(r2.contains("\"concealmentRatio\":0.1"))
  assert_true(r2.contains("\"jitterBufferDelayMs\":50"))
  assert_true(r2.contains("\"localCandidateType\":\"srflx\""))
  assert_true(r2.contains("\"remoteCandidateType\":\"relay\""))

  // Empty stats with unknown candidate type
  let r3 = @ui_models.voice_sample_peer_stats_json(
    wrap_v("[[\"p\",{\"type\":\"candidate-pair\",\"selected\":true,\"localCandidateId\":\"c1\"}],[\"c1\",{\"candidateType\":\"weird\"}]]"),
    3,
    500.0,
    12000.0,
    None,
    Some(""),
  )
  assert_true(r3.contains("\"localCandidateType\":\"unknown\""))

  // Event reducer across all event kinds + eviction
  let mut agg = wrap_v("{}")
  let kinds : FixedArray[String] = [
    "audio_waiting",
    "audio_stalled",
    "audio_playing",
    "audio_waiting",
    "audio_stalled",
    "audio_pause",
    "audio_error",
    "audio_autoplay_blocked",
    "dc_speech_started",
    "dc_output_audio_cleared",
    "dc_response_cancelled",
    "delegation_dispatched",
    "proactive_speech_sent",
    "context_appended",
    "peer_disconnected",
    "peer_failed",
    "session_started",
  ]
  for i = 0; i < kinds.length(); i = i + 1 {
    let ev_res = @ui_models.voice_collector_reduce_event_json(
      agg,
      kinds[i],
      if i == 0 { Some("sideband") } else { None },
      i == 0,
      42.0,
      1000.0,
      1000.0 + i.to_double() * 100.0,
      3,
      if i >= 3 { 3 } else { i },
    )
    assert_true(ev_res.contains("\"entry\""))
    // Extract agg for next iteration via simple parse
    let parsed : Json = @json.parse(ev_res) catch { _ => Json::null() }
    match parsed {
      Object(m) =>
        match m.get("agg") {
          Some(a) => agg = "{\"v\":" + a.stringify() + "}"
          None => ()
        }
      _ => ()
    }
  }
  assert_true(agg.contains("\"audioRebufferCount\":2"))
  assert_true(agg.contains("\"disconnectCount\":2"))
  assert_true(agg.contains("\"firstDisconnectElapsedMs\":1400"))

  // Sample reducer
  let s_agg1 = @ui_models.voice_collector_reduce_sample_json(
    "",
    wrap_v(
      "{\"elapsedMs\":1000,\"inboundPacketsLost\":2,\"inboundPacketsDiscarded\":1,\"concealedSamples\":100,\"silentConcealedSamples\":50,\"concealmentEvents\":1,\"inboundJitterMs\":10,\"jitterBufferDelayMs\":20,\"concealmentRatio\":0.05,\"currentRttMs\":40,\"remoteRttMs\":55,\"echoReturnLossDb\":12,\"echoReturnLossEnhancementDb\":16,\"localCandidateType\":\"host\",\"remoteCandidateType\":\"relay\"}",
    ),
    1,
    1,
  )
  assert_true(s_agg1.contains("\"evictOldest\":true"))
  assert_true(s_agg1.contains("\"maxRttMs\":55"))
  assert_true(s_agg1.contains("\"avgEchoReturnLossEnhancementDb\":16"))
  let s_agg2 = @ui_models.voice_collector_reduce_sample_json(
    wrap_v("{\"droppedSamples\":0}"),
    wrap_v("{}"),
    5,
    0,
  )
  assert_true(s_agg2.contains("\"avgEchoReturnLossEnhancementDb\":null"))

  // Summary formatter with & without captureSettings
  let sum1 = @ui_models.voice_format_diagnostics_summary_json(
    wrap_v(
      "{\"schemaVersion\":1,\"captureSettings\":{\"echoCancellation\":true,\"noiseSuppression\":false,\"autoGainControl\":null,\"voiceIsolation\":null,\"channelCount\":1,\"sampleRateHz\":48000,\"contentHint\":\"speech\"},\"summary\":{\"durationMs\":2500,\"sampleCount\":3,\"eventCount\":9,\"totalInboundPacketsLost\":4,\"totalInboundPacketsDiscarded\":0,\"maxInboundJitterMs\":12.5,\"maxJitterBufferDelayMs\":null,\"totalConcealedSamples\":1920,\"totalSilentConcealedSamples\":960,\"totalConcealmentEvents\":2,\"maxConcealmentRatio\":0.1,\"minEchoReturnLossDb\":12,\"minEchoReturnLossEnhancementDb\":15,\"avgEchoReturnLossEnhancementDb\":15,\"maxRttMs\":60,\"localCandidateType\":\"srflx\",\"remoteCandidateType\":\"relay\",\"audioRebufferCount\":1,\"audioWaitingCount\":2,\"audioStalledCount\":0,\"audioPauseCount\":0,\"audioErrorCount\":0,\"speechStartedCount\":1,\"outputAudioClearedCount\":0,\"responseCancelledCount\":0,\"delegationCount\":1,\"proactiveSpeechCount\":1,\"contextAppendCount\":0,\"disconnectCount\":1,\"firstDisconnectElapsedMs\":2500}}",
    ),
  )
  assert_true(sum1.contains("capture: aec=true ns=false agc=null"))
  assert_true(sum1.contains("maxJitter=12.5ms"))
  assert_true(sum1.contains("firstDisconnectMs=2500"))
  let sum2 = @ui_models.voice_format_diagnostics_summary_json("")
  assert_true(sum2.contains("voice-diagnostics v1"))
  assert_true(sum2.contains("firstDisconnectMs=none"))
}
