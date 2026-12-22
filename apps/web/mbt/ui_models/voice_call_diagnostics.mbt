///|
fn normalize_candidate_type(raw : String?) -> String {
  match raw {
    Some("host") => "host"
    Some("srflx") => "srflx"
    Some("prflx") => "prflx"
    Some("relay") => "relay"
    _ => "unknown"
  }
}

///|
#export_name("voiceNormalizePeerStateTag")
pub fn voice_normalize_peer_state_tag(raw : String?) -> String? {
  match raw {
    Some("new")
    | Some("connecting")
    | Some("connected")
    | Some("completed")
    | Some("checking")
    | Some("disconnected")
    | Some("failed")
    | Some("closed") => raw
    _ => None
  }
}

///|
fn normalize_content_hint(raw : String?) -> String? {
  match raw {
    None => None
    Some(s) => {
      let trimmed = to_ascii_lower(trim_js(s))
      if trimmed.length() == 0 {
        Some("none")
      } else if trimmed == "speech" || trimmed == "music" {
        Some(trimmed)
      } else {
        Some("other")
      }
    }
  }
}

///|
fn finite_non_neg_int_opt(v : Double?) -> Double? {
  match v {
    Some(n) if is_finite_double(n) && n >= 0.0 => Some(js_round(n))
    _ => None
  }
}

///|
fn non_neg_delta(cur : Double?, prev : Double?) -> Double? {
  match (cur, prev) {
    (Some(c), Some(p)) => {
      let d = c - p
      if d >= 0.0 { Some(d) } else { None }
    }
    _ => None
  }
}

///|
fn max_opt_double(a : Double?, b : Double?) -> Double? {
  match (a, b) {
    (None, x) => x
    (x, None) => x
    (Some(x), Some(y)) => Some(if x >= y { x } else { y })
  }
}

///|
fn min_opt_double(a : Double?, b : Double?) -> Double? {
  match (a, b) {
    (None, x) => x
    (x, None) => x
    (Some(x), Some(y)) => Some(if x <= y { x } else { y })
  }
}

///|
#export_name("voiceExtractTrackSettingsJson")
pub fn voice_extract_track_settings_json(
  raw_json : String,
  content_hint : String?,
) -> String {
  let raw_obj = match parse_sentinel_root(raw_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let echo_cancel : Json = match raw_obj.get("echoCancellation") {
    Some(True) => Json::boolean(true)
    Some(False) => Json::boolean(false)
    Some(String("all")) => Json::string("all")
    Some(String("remote-only")) => Json::string("remote-only")
    _ => Json::null()
  }
  let latency_ms : Double? = match obj_get_num(raw_obj, "latency") {
    Some(sec) if sec >= 0.0 => Some(round_to(sec * 1000.0, 2))
    _ => None
  }
  let out : Map[String, Json] = Map([])
  out.set("echoCancellation", echo_cancel)
  out.set("noiseSuppression", json_opt_bool(obj_get_bool(raw_obj, "noiseSuppression")))
  out.set("autoGainControl", json_opt_bool(obj_get_bool(raw_obj, "autoGainControl")))
  out.set("voiceIsolation", json_opt_bool(obj_get_bool(raw_obj, "voiceIsolation")))
  out.set("channelCount", json_opt_num(finite_non_neg_int_opt(obj_get_num(raw_obj, "channelCount"))))
  out.set("sampleRateHz", json_opt_num(finite_non_neg_int_opt(obj_get_num(raw_obj, "sampleRate"))))
  out.set("sampleSizeBits", json_opt_num(finite_non_neg_int_opt(obj_get_num(raw_obj, "sampleSize"))))
  out.set("latencyMs", json_opt_num(latency_ms))
  out.set("contentHint", json_opt_str(normalize_content_hint(content_hint)))
  Json::object(out).stringify()
}

///|
#export_name("voiceClassifyDataChannelEventJson")
pub fn voice_classify_dc_event_json(raw : String) -> String? {
  let parsed : Json = @json.parse(raw) catch { _ => return None }
  let obj = match parsed {
    Object(m) => m
    _ => return None
  }
  let ev_type = trim_js(obj_get_str(obj, "type").unwrap_or(""))
  if ev_type.length() == 0 {
    return None
  }
  let (kind, tag) = match ev_type {
    "input_audio_buffer.speech_started" => ("dc_speech_started", "datachannel")
    "input_audio_buffer.speech_stopped" => ("dc_speech_stopped", "datachannel")
    "output_audio_buffer.started" => ("dc_output_audio_started", "datachannel")
    "output_audio_buffer.stopped" => ("dc_output_audio_stopped", "datachannel")
    "output_audio_buffer.cleared" => ("dc_output_audio_cleared", "datachannel")
    "response.created" => ("dc_response_created", "datachannel")
    "response.done" => ("dc_response_done", "datachannel")
    "response.cancelled" | "response.canceled" =>
      ("dc_response_cancelled", "datachannel")
    "session.context.appended" => ("dc_context_appended", "datachannel")
    "turn.created" => ("dc_turn_created", "datachannel")
    "turn.done" => {
      let role_tag = match obj_get_obj(obj, "turn") {
        Some(turn_obj) =>
          match obj_get_str(turn_obj, "role") {
            Some("user") => "user"
            Some("assistant") => "assistant"
            _ => "datachannel"
          }
        None => "datachannel"
      }
      ("dc_turn_done", role_tag)
    }
    "conversation.item.input_audio_transcription.completed" =>
      ("dc_turn_done", "user")
    "response.audio_transcript.done" | "response.output_audio_transcript.done" =>
      ("dc_turn_done", "assistant")
    "delegation.created" => ("dc_delegation_created", "datachannel")
    "error" => ("dc_error", "datachannel")
    _ => ("dc_other", "datachannel")
  }
  let out : Map[String, Json] = Map([])
  out.set("kind", Json::string(kind))
  out.set("tag", Json::string(tag))
  Some(Json::object(out).stringify())
}

///|
#export_name("voiceClassifySidebandEvent")
pub fn voice_classify_sideband_event(kind : String) -> String? {
  match kind {
    "user_done" => Some("sideband_user_done")
    "assistant_done" => Some("sideband_assistant_done")
    "delegation" => Some("sideband_delegation")
    "tool_call" => Some("sideband_tool_call")
    "reasoning" => Some("sideband_reasoning")
    "error" => Some("sideband_error")
    "closed" => Some("sideband_closed")
    _ => None
  }
}

///|
fn is_audio_stats_record(rec : Map[String, Json]) -> Bool {
  let media_kind = match obj_get_str(rec, "kind") {
    Some(k) => Some(k)
    None => obj_get_str(rec, "mediaType")
  }
  match media_kind {
    None => true
    Some("audio") => true
    _ => false
  }
}

///|
#export_name("voiceSamplePeerStatsJson")
pub fn voice_sample_peer_stats_json(
  entries_json : String,
  seq : Int,
  elapsed_ms : Double,
  at_ms : Double,
  local_track_id : String?,
  previous_json : String?,
) -> String {
  let by_id : Map[String, Map[String, Json]] = Map([])
  let order : Array[String] = []
  let mut synthetic_index = 0
  match parse_sentinel_root(entries_json) {
    Some(Array(pairs)) =>
      for pair in pairs {
        match pair {
          Array(kv) if kv.length() >= 2 =>
            match as_plain_obj(kv[1]) {
              Some(rec) => {
                let rec_id = match obj_get_str(rec, "id") {
                  Some(s) if s.length() > 0 => s
                  _ =>
                    match kv[0] {
                      String(k) if k.length() > 0 => k
                      _ => "entry-" + synthetic_index.to_string()
                    }
                }
                synthetic_index = synthetic_index + 1
                if !by_id.contains(rec_id) {
                  order.push(rec_id)
                }
                by_id.set(rec_id, rec)
              }
              None => ()
            }
          _ => ()
        }
      }
    _ => ()
  }

  let mut inbound : Map[String, Json]? = None
  let mut outbound : Map[String, Json]? = None
  let mut remote_inbound : Map[String, Json]? = None
  let mut matched_media_source : Map[String, Json]? = None
  let mut fallback_media_source : Map[String, Json]? = None
  let mut selected_pair_id : String? = None
  let mut selected_pair : Map[String, Json]? = None
  let mut fallback_succeeded_pair : Map[String, Json]? = None

  for id in order {
    let rec = match by_id.get(id) {
      Some(r) => r
      None => continue
    }
    match obj_get_str(rec, "type").unwrap_or("") {
      "inbound-rtp" =>
        if is_audio_stats_record(rec) && inbound is None {
          inbound = Some(rec)
        }
      "outbound-rtp" =>
        if is_audio_stats_record(rec) && outbound is None {
          outbound = Some(rec)
        }
      "remote-inbound-rtp" =>
        if is_audio_stats_record(rec) && remote_inbound is None {
          remote_inbound = Some(rec)
        }
      "media-source" =>
        if is_audio_stats_record(rec) {
          let matched_track = match (local_track_id, obj_get_str(rec, "trackIdentifier")) {
            (Some(lid), Some(tid)) if lid.length() > 0 && lid == tid => true
            _ => false
          }
          if matched_track {
            matched_media_source = Some(rec)
          } else if fallback_media_source is None {
            fallback_media_source = Some(rec)
          }
        }
      "transport" =>
        match obj_get_str(rec, "selectedCandidatePairId") {
          Some(pid) if pid.length() > 0 => selected_pair_id = Some(pid)
          _ => ()
        }
      "candidate-pair" => {
        let is_sel = obj_get_bool(rec, "selected").unwrap_or(false)
        let is_nom = obj_get_bool(rec, "nominated").unwrap_or(false)
        let state = obj_get_str(rec, "state").unwrap_or("")
        if is_sel || (is_nom && state == "succeeded") {
          selected_pair = Some(rec)
        } else if state == "succeeded" && fallback_succeeded_pair is None {
          fallback_succeeded_pair = Some(rec)
        }
      }
      _ => ()
    }
  }

  let active_pair : Map[String, Json]? = match selected_pair_id {
    Some(pid) =>
      match by_id.get(pid) {
        Some(p) => Some(p)
        None =>
          match selected_pair {
            Some(p) => Some(p)
            None => fallback_succeeded_pair
          }
      }
    None =>
      match selected_pair {
        Some(p) => Some(p)
        None => fallback_succeeded_pair
      }
  }
  let media_source = match matched_media_source {
    Some(ms) => Some(ms)
    None => fallback_media_source
  }
  let local_cand = match active_pair {
    Some(ap) =>
      match obj_get_str(ap, "localCandidateId") {
        Some(cid) => by_id.get(cid)
        None => None
      }
    None => None
  }
  let remote_cand = match active_pair {
    Some(ap) =>
      match obj_get_str(ap, "remoteCandidateId") {
        Some(cid) => by_id.get(cid)
        None => None
      }
    None => None
  }

  let prev_obj : Map[String, Json]? = match previous_json {
    Some(pj) =>
      match parse_sentinel_root(pj) {
        Some(v) => as_plain_obj(v)
        None => None
      }
    None => None
  }

  let inbound_packets_received = match inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "packetsReceived"))
    None => None
  }
  let inbound_packets_lost = match inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "packetsLost"))
    None => None
  }
  let inbound_packets_discarded = match inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "packetsDiscarded"))
    None => None
  }
  let inbound_jitter_ms = match inbound {
    Some(r) =>
      match obj_get_num(r, "jitter") {
        Some(sec) if sec >= 0.0 => Some(round_to(sec * 1000.0, 2))
        _ => None
      }
    None => None
  }
  let inbound_audio_level = match inbound {
    Some(r) =>
      match obj_get_num(r, "audioLevel") {
        Some(v) => Some(round_to(v, 4))
        None => None
      }
    None => None
  }
  let inbound_total_audio_energy = match inbound {
    Some(r) => obj_get_num(r, "totalAudioEnergy")
    None => None
  }
  let total_samples_received = match inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "totalSamplesReceived"))
    None => None
  }
  let concealed_samples = match inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "concealedSamples"))
    None => None
  }
  let silent_concealed_samples = match inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "silentConcealedSamples"))
    None => None
  }
  let concealment_events = match inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "concealmentEvents"))
    None => None
  }
  let inserted_samples = match inbound {
    Some(r) =>
      finite_non_neg_int_opt(obj_get_num(r, "insertedSamplesForDeceleration"))
    None => None
  }
  let removed_samples = match inbound {
    Some(r) =>
      finite_non_neg_int_opt(obj_get_num(r, "removedSamplesForAcceleration"))
    None => None
  }
  let jb_delay_sec = match inbound {
    Some(r) => obj_get_num(r, "jitterBufferDelay")
    None => None
  }
  let jb_emitted = match inbound {
    Some(r) => obj_get_num(r, "jitterBufferEmittedCount")
    None => None
  }

  let prev_lost = match prev_obj {
    Some(p) => obj_get_num(p, "inboundPacketsLost")
    None => None
  }
  let prev_total_samples = match prev_obj {
    Some(p) => obj_get_num(p, "totalSamplesReceived")
    None => None
  }
  let prev_concealed = match prev_obj {
    Some(p) => obj_get_num(p, "concealedSamples")
    None => None
  }
  let prev_silent = match prev_obj {
    Some(p) => obj_get_num(p, "silentConcealedSamples")
    None => None
  }
  let prev_ce = match prev_obj {
    Some(p) => obj_get_num(p, "concealmentEvents")
    None => None
  }
  let prev_jb_delay = match prev_obj {
    Some(p) => obj_get_num(p, "jitterBufferDelaySeconds")
    None => None
  }
  let prev_jb_emitted = match prev_obj {
    Some(p) => obj_get_num(p, "jitterBufferEmittedCount")
    None => None
  }

  let delta_lost = non_neg_delta(inbound_packets_lost, prev_lost)
  let delta_total_samples = non_neg_delta(
    total_samples_received,
    prev_total_samples,
  )
  let delta_concealed = non_neg_delta(concealed_samples, prev_concealed)
  let delta_silent = non_neg_delta(silent_concealed_samples, prev_silent)
  let delta_ce = non_neg_delta(concealment_events, prev_ce)

  let concealment_ratio : Double? = match (delta_concealed, delta_total_samples) {
    (Some(dc), Some(dt)) if dt > 0.0 => {
      let r = dc / dt
      Some(round_to(if r > 1.0 { 1.0 } else { r }, 4))
    }
    _ =>
      if prev_obj is None {
        match (concealed_samples, total_samples_received) {
          (Some(c), Some(t)) if t > 0.0 => {
            let r = c / t
            Some(round_to(if r > 1.0 { 1.0 } else { r }, 4))
          }
          _ => None
        }
      } else {
        None
      }
  }

  let delta_jb_delay = non_neg_delta(jb_delay_sec, prev_jb_delay)
  let delta_jb_emitted = non_neg_delta(jb_emitted, prev_jb_emitted)
  let jb_delay_ms : Double? = match (delta_jb_delay, delta_jb_emitted) {
    (Some(dd), Some(de)) if de > 0.0 => Some(round_to(dd / de * 1000.0, 2))
    _ =>
      match (jb_delay_sec, jb_emitted) {
        (Some(d), Some(e)) if d >= 0.0 && e > 0.0 =>
          Some(round_to(d / e * 1000.0, 2))
        _ => None
      }
  }

  let outbound_packets_sent = match outbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "packetsSent"))
    None => None
  }
  let outbound_bytes_sent = match outbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "bytesSent"))
    None => None
  }
  let remote_packets_lost = match remote_inbound {
    Some(r) => finite_non_neg_int_opt(obj_get_num(r, "packetsLost"))
    None => None
  }
  let remote_jitter_ms = match remote_inbound {
    Some(r) =>
      match obj_get_num(r, "jitter") {
        Some(sec) if sec >= 0.0 => Some(round_to(sec * 1000.0, 2))
        _ => None
      }
    None => None
  }
  let remote_rtt_ms = match remote_inbound {
    Some(r) =>
      match obj_get_num(r, "roundTripTime") {
        Some(sec) if sec >= 0.0 => Some(round_to(sec * 1000.0, 2))
        _ => None
      }
    None => None
  }
  let mic_audio_level = match media_source {
    Some(r) =>
      match obj_get_num(r, "audioLevel") {
        Some(v) => Some(round_to(v, 4))
        None => None
      }
    None => None
  }
  let mic_total_audio_energy = match media_source {
    Some(r) =>
      match obj_get_num(r, "totalAudioEnergy") {
        Some(v) => Some(round_to(v, 4))
        None => None
      }
    None => None
  }
  let erl_db = match media_source {
    Some(r) =>
      match obj_get_num(r, "echoReturnLoss") {
        Some(v) => Some(round_to(v, 2))
        None => None
      }
    None => None
  }
  let erle_db = match media_source {
    Some(r) =>
      match obj_get_num(r, "echoReturnLossEnhancement") {
        Some(v) => Some(round_to(v, 2))
        None => None
      }
    None => None
  }
  let current_rtt_ms = match active_pair {
    Some(r) =>
      match obj_get_num(r, "currentRoundTripTime") {
        Some(sec) if sec >= 0.0 => Some(round_to(sec * 1000.0, 2))
        _ => None
      }
    None => None
  }
  let local_cand_type : String? = match local_cand {
    Some(c) => Some(normalize_candidate_type(obj_get_str(c, "candidateType")))
    None => None
  }
  let remote_cand_type : String? = match remote_cand {
    Some(c) => Some(normalize_candidate_type(obj_get_str(c, "candidateType")))
    None => None
  }

  let rounded_elapsed = js_round(elapsed_ms)
  let sample : Map[String, Json] = Map([])
  sample.set("seq", Json::number(seq.to_double()))
  sample.set("elapsedMs", Json::number(if rounded_elapsed > 0.0 { rounded_elapsed } else { 0.0 }))
  sample.set("atMs", Json::number(js_round(at_ms)))
  sample.set("inboundPacketsReceived", json_opt_num(inbound_packets_received))
  sample.set("inboundPacketsLost", json_opt_num(inbound_packets_lost))
  sample.set("inboundPacketsDiscarded", json_opt_num(inbound_packets_discarded))
  sample.set("deltaInboundPacketsLost", json_opt_num(delta_lost))
  sample.set("inboundJitterMs", json_opt_num(inbound_jitter_ms))
  sample.set("inboundTotalAudioEnergy", json_opt_num(inbound_total_audio_energy))
  sample.set("inboundAudioLevel", json_opt_num(inbound_audio_level))
  sample.set("totalSamplesReceived", json_opt_num(total_samples_received))
  sample.set("concealedSamples", json_opt_num(concealed_samples))
  sample.set("silentConcealedSamples", json_opt_num(silent_concealed_samples))
  sample.set("concealmentEvents", json_opt_num(concealment_events))
  sample.set("deltaConcealedSamples", json_opt_num(delta_concealed))
  sample.set("deltaSilentConcealedSamples", json_opt_num(delta_silent))
  sample.set("deltaConcealmentEvents", json_opt_num(delta_ce))
  sample.set("concealmentRatio", json_opt_num(concealment_ratio))
  sample.set("insertedSamplesForDeceleration", json_opt_num(inserted_samples))
  sample.set("removedSamplesForAcceleration", json_opt_num(removed_samples))
  sample.set("jitterBufferDelayMs", json_opt_num(jb_delay_ms))
  sample.set("outboundPacketsSent", json_opt_num(outbound_packets_sent))
  sample.set("outboundBytesSent", json_opt_num(outbound_bytes_sent))
  sample.set("remotePacketsLost", json_opt_num(remote_packets_lost))
  sample.set("remoteJitterMs", json_opt_num(remote_jitter_ms))
  sample.set("remoteRttMs", json_opt_num(remote_rtt_ms))
  sample.set("micAudioLevel", json_opt_num(mic_audio_level))
  sample.set("micTotalAudioEnergy", json_opt_num(mic_total_audio_energy))
  sample.set("echoReturnLossDb", json_opt_num(erl_db))
  sample.set("echoReturnLossEnhancementDb", json_opt_num(erle_db))
  sample.set("currentRttMs", json_opt_num(current_rtt_ms))
  sample.set("localCandidateType", json_opt_str(local_cand_type))
  sample.set("remoteCandidateType", json_opt_str(remote_cand_type))

  let next_counters : Map[String, Json] = Map([])
  next_counters.set("inboundPacketsLost", json_opt_num(inbound_packets_lost))
  next_counters.set("totalSamplesReceived", json_opt_num(total_samples_received))
  next_counters.set("concealedSamples", json_opt_num(concealed_samples))
  next_counters.set("silentConcealedSamples", json_opt_num(silent_concealed_samples))
  next_counters.set("concealmentEvents", json_opt_num(concealment_events))
  next_counters.set("jitterBufferDelaySeconds", json_opt_num(jb_delay_sec))
  next_counters.set("jitterBufferEmittedCount", json_opt_num(jb_emitted))

  let out : Map[String, Json] = Map([])
  out.set("sample", Json::object(sample))
  out.set("nextCounters", Json::object(next_counters))
  Json::object(out).stringify()
}

///|
#export_name("voiceCollectorReduceEventJson")
pub fn voice_collector_reduce_event_json(
  agg_json : String,
  kind : String,
  tag : String?,
  has_value : Bool,
  value : Double,
  started_at_ms : Double,
  at_ms : Double,
  max_events : Int,
  current_events_len : Int,
) -> String {
  let agg = match parse_sentinel_root(agg_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let rounded_at = js_round(at_ms)
  let raw_elapsed = rounded_at - js_round(started_at_ms)
  let elapsed_ms = if raw_elapsed > 0.0 { raw_elapsed } else { 0.0 }
  let event_seq = obj_get_num(agg, "eventSeq").unwrap_or(0.0).to_int() + 1
  let mut dropped_events = obj_get_num(agg, "droppedEvents").unwrap_or(0.0).to_int()
  let evict_oldest = current_events_len + 1 > max_events
  if evict_oldest {
    dropped_events = dropped_events + 1
  }
  let mut audio_has_played = obj_get_bool(agg, "audioHasPlayed").unwrap_or(false)
  let mut audio_waiting = obj_get_num(agg, "audioWaitingCount").unwrap_or(0.0).to_int()
  let mut audio_stalled = obj_get_num(agg, "audioStalledCount").unwrap_or(0.0).to_int()
  let mut audio_rebuffer = obj_get_num(agg, "audioRebufferCount").unwrap_or(0.0).to_int()
  let mut audio_pause = obj_get_num(agg, "audioPauseCount").unwrap_or(0.0).to_int()
  let mut audio_error = obj_get_num(agg, "audioErrorCount").unwrap_or(0.0).to_int()
  let mut autoplay_blocked = obj_get_num(agg, "autoplayBlockedCount").unwrap_or(0.0).to_int()
  let mut speech_started = obj_get_num(agg, "speechStartedCount").unwrap_or(0.0).to_int()
  let mut output_cleared = obj_get_num(agg, "outputAudioClearedCount").unwrap_or(0.0).to_int()
  let mut resp_cancelled = obj_get_num(agg, "responseCancelledCount").unwrap_or(0.0).to_int()
  let mut delegation = obj_get_num(agg, "delegationCount").unwrap_or(0.0).to_int()
  let mut proactive_speech = obj_get_num(agg, "proactiveSpeechCount").unwrap_or(0.0).to_int()
  let mut context_append = obj_get_num(agg, "contextAppendCount").unwrap_or(0.0).to_int()
  let mut disconnect = obj_get_num(agg, "disconnectCount").unwrap_or(0.0).to_int()
  let mut first_disconnect = obj_get_num(agg, "firstDisconnectElapsedMs")

  match kind {
    "audio_playing" => audio_has_played = true
    "audio_waiting" => {
      audio_waiting = audio_waiting + 1
      if audio_has_played {
        audio_rebuffer = audio_rebuffer + 1
      }
    }
    "audio_stalled" => {
      audio_stalled = audio_stalled + 1
      if audio_has_played {
        audio_rebuffer = audio_rebuffer + 1
      }
    }
    "audio_pause" => audio_pause = audio_pause + 1
    "audio_error" => audio_error = audio_error + 1
    "audio_autoplay_blocked" => autoplay_blocked = autoplay_blocked + 1
    "dc_speech_started" => speech_started = speech_started + 1
    "dc_output_audio_cleared" => output_cleared = output_cleared + 1
    "dc_response_cancelled" => resp_cancelled = resp_cancelled + 1
    "delegation_dispatched" | "sideband_delegation" | "dc_delegation_created" =>
      delegation = delegation + 1
    "proactive_speech_sent"
    | "opening_greeting_sent"
    | "opening_greeting_reminder_sent"
    | "agent_reply_speech_sent"
    | "agent_question_speech_sent" => proactive_speech = proactive_speech + 1
    "context_appended" => context_append = context_append + 1
    "peer_disconnected" | "peer_failed" | "sideband_closed" => {
      disconnect = disconnect + 1
      if first_disconnect is None {
        first_disconnect = Some(elapsed_ms)
      }
    }
    _ => ()
  }

  let entry : Map[String, Json] = Map([])
  entry.set("seq", Json::number(event_seq.to_double()))
  entry.set("elapsedMs", Json::number(elapsed_ms))
  entry.set("atMs", Json::number(rounded_at))
  entry.set("kind", Json::string(kind))
  match tag {
    Some(t) if t.length() > 0 => entry.set("tag", Json::string(t))
    _ => ()
  }
  if has_value && is_finite_double(value) {
    entry.set("value", Json::number(value))
  }

  let next_agg : Map[String, Json] = Map([])
  next_agg.set("eventSeq", Json::number(event_seq.to_double()))
  next_agg.set("droppedEvents", Json::number(dropped_events.to_double()))
  next_agg.set("audioHasPlayed", Json::boolean(audio_has_played))
  next_agg.set("audioWaitingCount", Json::number(audio_waiting.to_double()))
  next_agg.set("audioStalledCount", Json::number(audio_stalled.to_double()))
  next_agg.set("audioRebufferCount", Json::number(audio_rebuffer.to_double()))
  next_agg.set("audioPauseCount", Json::number(audio_pause.to_double()))
  next_agg.set("audioErrorCount", Json::number(audio_error.to_double()))
  next_agg.set("autoplayBlockedCount", Json::number(autoplay_blocked.to_double()))
  next_agg.set("speechStartedCount", Json::number(speech_started.to_double()))
  next_agg.set("outputAudioClearedCount", Json::number(output_cleared.to_double()))
  next_agg.set("responseCancelledCount", Json::number(resp_cancelled.to_double()))
  next_agg.set("delegationCount", Json::number(delegation.to_double()))
  next_agg.set("proactiveSpeechCount", Json::number(proactive_speech.to_double()))
  next_agg.set("contextAppendCount", Json::number(context_append.to_double()))
  next_agg.set("disconnectCount", Json::number(disconnect.to_double()))
  next_agg.set("firstDisconnectElapsedMs", json_opt_num(first_disconnect))

  let out : Map[String, Json] = Map([])
  out.set("entry", Json::object(entry))
  out.set("evictOldest", Json::boolean(evict_oldest))
  out.set("agg", Json::object(next_agg))
  Json::object(out).stringify()
}

///|
#export_name("voiceCollectorReduceSampleJson")
pub fn voice_collector_reduce_sample_json(
  agg_json : String,
  sample_json : String,
  max_samples : Int,
  current_samples_len : Int,
) -> String {
  let agg = match parse_sentinel_root(agg_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let sample = match parse_sentinel_root(sample_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let mut dropped_samples = obj_get_num(agg, "droppedSamples").unwrap_or(0.0).to_int()
  let evict_oldest = current_samples_len + 1 > max_samples
  if evict_oldest {
    dropped_samples = dropped_samples + 1
  }
  let lost_prev = obj_get_num(agg, "totalInboundPacketsLost").unwrap_or(0.0)
  let total_lost = match obj_get_num(sample, "inboundPacketsLost") {
    Some(v) if v > lost_prev => v
    _ => lost_prev
  }
  let disc_prev = obj_get_num(agg, "totalInboundPacketsDiscarded").unwrap_or(0.0)
  let total_disc = match obj_get_num(sample, "inboundPacketsDiscarded") {
    Some(v) if v > disc_prev => v
    _ => disc_prev
  }
  let conc_prev = obj_get_num(agg, "totalConcealedSamples").unwrap_or(0.0)
  let total_conc = match obj_get_num(sample, "concealedSamples") {
    Some(v) if v > conc_prev => v
    _ => conc_prev
  }
  let silent_prev = obj_get_num(agg, "totalSilentConcealedSamples").unwrap_or(0.0)
  let total_silent = match obj_get_num(sample, "silentConcealedSamples") {
    Some(v) if v > silent_prev => v
    _ => silent_prev
  }
  let ce_prev = obj_get_num(agg, "totalConcealmentEvents").unwrap_or(0.0)
  let total_ce = match obj_get_num(sample, "concealmentEvents") {
    Some(v) if v > ce_prev => v
    _ => ce_prev
  }
  let max_jitter = max_opt_double(
    obj_get_num(agg, "maxInboundJitterMs"),
    obj_get_num(sample, "inboundJitterMs"),
  )
  let max_jb = max_opt_double(
    obj_get_num(agg, "maxJitterBufferDelayMs"),
    obj_get_num(sample, "jitterBufferDelayMs"),
  )
  let max_ratio = max_opt_double(
    obj_get_num(agg, "maxConcealmentRatio"),
    obj_get_num(sample, "concealmentRatio"),
  )
  let sample_rtt = max_opt_double(
    obj_get_num(sample, "currentRttMs"),
    obj_get_num(sample, "remoteRttMs"),
  )
  let max_rtt = max_opt_double(obj_get_num(agg, "maxRttMs"), sample_rtt)
  let min_erl = min_opt_double(
    obj_get_num(agg, "minEchoReturnLossDb"),
    obj_get_num(sample, "echoReturnLossDb"),
  )
  let erle = obj_get_num(sample, "echoReturnLossEnhancementDb")
  let min_erle = min_opt_double(
    obj_get_num(agg, "minEchoReturnLossEnhancementDb"),
    erle,
  )
  let mut erle_sum = obj_get_num(agg, "erleSum").unwrap_or(0.0)
  let mut erle_count = obj_get_num(agg, "erleCount").unwrap_or(0.0).to_int()
  match erle {
    Some(v) => {
      erle_sum = erle_sum + v
      erle_count = erle_count + 1
    }
    None => ()
  }
  let avg_erle : Double? = if erle_count > 0 {
    Some(round_to(erle_sum / erle_count.to_double(), 2))
  } else {
    None
  }
  let local_cand = match obj_get_str(sample, "localCandidateType") {
    Some(s) if s.length() > 0 => Some(s)
    _ => obj_get_str(agg, "localCandidateType")
  }
  let remote_cand = match obj_get_str(sample, "remoteCandidateType") {
    Some(s) if s.length() > 0 => Some(s)
    _ => obj_get_str(agg, "remoteCandidateType")
  }
  let last_elapsed = match obj_get_num(sample, "elapsedMs") {
    Some(v) => Some(v)
    None => obj_get_num(agg, "lastSampleElapsedMs")
  }

  let next_agg : Map[String, Json] = Map([])
  next_agg.set("droppedSamples", Json::number(dropped_samples.to_double()))
  next_agg.set("totalInboundPacketsLost", Json::number(total_lost))
  next_agg.set("totalInboundPacketsDiscarded", Json::number(total_disc))
  next_agg.set("maxInboundJitterMs", json_opt_num(max_jitter))
  next_agg.set("maxJitterBufferDelayMs", json_opt_num(max_jb))
  next_agg.set("totalConcealedSamples", Json::number(total_conc))
  next_agg.set("totalSilentConcealedSamples", Json::number(total_silent))
  next_agg.set("totalConcealmentEvents", Json::number(total_ce))
  next_agg.set("maxConcealmentRatio", json_opt_num(max_ratio))
  next_agg.set("maxRttMs", json_opt_num(max_rtt))
  next_agg.set("minEchoReturnLossDb", json_opt_num(min_erl))
  next_agg.set("minEchoReturnLossEnhancementDb", json_opt_num(min_erle))
  next_agg.set("avgEchoReturnLossEnhancementDb", json_opt_num(avg_erle))
  next_agg.set("erleSum", Json::number(erle_sum))
  next_agg.set("erleCount", Json::number(erle_count.to_double()))
  next_agg.set("localCandidateType", json_opt_str(local_cand))
  next_agg.set("remoteCandidateType", json_opt_str(remote_cand))
  next_agg.set("lastSampleElapsedMs", json_opt_num(last_elapsed))

  let out : Map[String, Json] = Map([])
  out.set("evictOldest", Json::boolean(evict_oldest))
  out.set("agg", Json::object(next_agg))
  Json::object(out).stringify()
}

///|
fn js_str_of_json(v : Json?) -> String {
  match v {
    Some(True) => "true"
    Some(False) => "false"
    Some(String(s)) => s
    Some(Number(n, ..)) => format_num_clean(n)
    _ => "null"
  }
}

///|
fn opt_num_or(m : Map[String, Json], key : String, fallback : String) -> String {
  match obj_get_num(m, key) {
    Some(n) => format_num_clean(n)
    None => fallback
  }
}

///|
fn opt_str_or(m : Map[String, Json], key : String, fallback : String) -> String {
  match obj_get_str(m, key) {
    Some(s) => s
    None => fallback
  }
}

///|
#export_name("voiceFormatDiagnosticsSummaryJson")
pub fn voice_format_diagnostics_summary_json(snapshot_json : String) -> String {
  let root = match parse_sentinel_root(snapshot_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let schema_ver = opt_num_or(root, "schemaVersion", "1")
  let summary = obj_get_obj(root, "summary").unwrap_or(Map([]))
  let lines : Array[String] = []
  lines.push(
    "voice-diagnostics v" +
    schema_ver +
    " | duration=" +
    opt_num_or(summary, "durationMs", "0") +
    "ms samples=" +
    opt_num_or(summary, "sampleCount", "0") +
    " events=" +
    opt_num_or(summary, "eventCount", "0"),
  )
  match obj_get_obj(root, "captureSettings") {
    Some(cap) =>
      lines.push(
        "capture: aec=" +
        js_str_of_json(cap.get("echoCancellation")) +
        " ns=" +
        js_str_of_json(cap.get("noiseSuppression")) +
        " agc=" +
        js_str_of_json(cap.get("autoGainControl")) +
        " voiceIso=" +
        js_str_of_json(cap.get("voiceIsolation")) +
        " ch=" +
        js_str_of_json(cap.get("channelCount")) +
        " rate=" +
        opt_num_or(cap, "sampleRateHz", "n/a") +
        "Hz hint=" +
        opt_str_or(cap, "contentHint", "n/a"),
      )
    None => ()
  }
  lines.push(
    "rx: lost=" +
    opt_num_or(summary, "totalInboundPacketsLost", "0") +
    " discarded=" +
    opt_num_or(summary, "totalInboundPacketsDiscarded", "0") +
    " maxJitter=" +
    opt_num_or(summary, "maxInboundJitterMs", "n/a") +
    "ms maxJbDelay=" +
    opt_num_or(summary, "maxJitterBufferDelayMs", "n/a") +
    "ms concealed=" +
    opt_num_or(summary, "totalConcealedSamples", "0") +
    " (silent=" +
    opt_num_or(summary, "totalSilentConcealedSamples", "0") +
    ", events=" +
    opt_num_or(summary, "totalConcealmentEvents", "0") +
    ", maxRatio=" +
    opt_num_or(summary, "maxConcealmentRatio", "n/a") +
    ")",
  )
  lines.push(
    "aec/net: minErl=" +
    opt_num_or(summary, "minEchoReturnLossDb", "n/a") +
    "dB minErle=" +
    opt_num_or(summary, "minEchoReturnLossEnhancementDb", "n/a") +
    "dB avgErle=" +
    opt_num_or(summary, "avgEchoReturnLossEnhancementDb", "n/a") +
    "dB maxRtt=" +
    opt_num_or(summary, "maxRttMs", "n/a") +
    "ms ice=" +
    opt_str_or(summary, "localCandidateType", "n/a") +
    "->" +
    opt_str_or(summary, "remoteCandidateType", "n/a"),
  )
  lines.push(
    "playback/vad: rebuffer=" +
    opt_num_or(summary, "audioRebufferCount", "0") +
    " waiting=" +
    opt_num_or(summary, "audioWaitingCount", "0") +
    " stalled=" +
    opt_num_or(summary, "audioStalledCount", "0") +
    " pause=" +
    opt_num_or(summary, "audioPauseCount", "0") +
    " err=" +
    opt_num_or(summary, "audioErrorCount", "0") +
    " speechStart=" +
    opt_num_or(summary, "speechStartedCount", "0") +
    " audioCleared=" +
    opt_num_or(summary, "outputAudioClearedCount", "0") +
    " respCancel=" +
    opt_num_or(summary, "responseCancelledCount", "0"),
  )
  lines.push(
    "flow: delegations=" +
    opt_num_or(summary, "delegationCount", "0") +
    " proactiveSpeech=" +
    opt_num_or(summary, "proactiveSpeechCount", "0") +
    " contextAppends=" +
    opt_num_or(summary, "contextAppendCount", "0") +
    " disconnects=" +
    opt_num_or(summary, "disconnectCount", "0") +
    " firstDisconnectMs=" +
    opt_num_or(summary, "firstDisconnectElapsedMs", "none"),
  )
  let buf = StringBuilder()
  for i = 0; i < lines.length(); i = i + 1 {
    if i > 0 {
      buf.write_char('\n')
    }
    buf.write_string(lines[i])
  }
  buf.to_string()
}
