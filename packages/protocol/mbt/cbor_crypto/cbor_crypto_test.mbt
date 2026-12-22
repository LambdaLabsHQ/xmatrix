///|
fn hex_to_bytes(hex : String) -> Bytes {
  let len = hex.length()
  let out = FixedArray::make(len / 2, b'\x00')
  for i = 0; i < len / 2; i = i + 1 {
    let hi = parse_hex_digit_test(hex.code_unit_at(i * 2).to_int())
    let lo = parse_hex_digit_test(hex.code_unit_at(i * 2 + 1).to_int())
    out[i] = ((hi << 4) | lo).to_byte()
  }
  Bytes::from_array(out)
}

///|
fn parse_hex_digit_test(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else {
    c - 0x41 + 10
  }
}

///|
fn bytes_to_hex_test(b : Bytes) -> String {
  let chars = "0123456789abcdef"
  let sb = StringBuilder()
  for i = 0; i < b.length(); i = i + 1 {
    let v = b[i].to_int()
    sb.write_char(Int::unsafe_to_char(chars.code_unit_at((v >> 4) & 0xF).to_int()))
    sb.write_char(Int::unsafe_to_char(chars.code_unit_at(v & 0xF).to_int()))
  }
  sb.to_string()
}

///|
fn test_node(
  kind : Int,
  bool_val? : Bool = false,
  num_val? : Double = 0.0,
  str_val? : String = "",
  bytes_val? : Bytes = b"",
  int_val? : Int = 0,
  num_val2? : Double = 0.0,
  num_val3? : Double = 0.0,
  keys? : FixedArray[String] = [],
  field_ids? : FixedArray[Double] = [],
  states? : FixedArray[Int] = [],
  children? : FixedArray[@cbor_crypto.CborNode] = [],
) -> @cbor_crypto.CborNode {
  {
    kind,
    boolVal: bool_val,
    numVal: num_val,
    strVal: str_val,
    bytesVal: bytes_val,
    intVal: int_val,
    numVal2: num_val2,
    numVal3: num_val3,
    keys,
    fieldIds: field_ids,
    states,
    children,
  }
}

///|
fn lone_high_surrogate() -> String {
  Bytes::from_array([b'\x00', b'\xD8']).to_unchecked_string()
}

///|
fn lone_low_surrogate() -> String {
  Bytes::from_array([b'\xFF', b'\xDF']).to_unchecked_string()
}

///|
test "resumable_sha256 vectors, streaming, save/resume, and multipart chain" {
  assert_eq(
    @cbor_crypto.sha256_initial_state(),
    "6a09e667bb67ae853c6ef372a54ff53a510e527f9b05688c1f83d9ab5be0cd19",
  )

  // Empty digest
  let c0 = @cbor_crypto.sha256_new()
  assert_eq(@cbor_crypto.sha256_bytes_count(c0), 0.0)
  assert_eq(
    @cbor_crypto.sha256_digest_hex(c0),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  )
  assert_eq(
    bytes_to_hex_test(@cbor_crypto.sha256_digest_bytes(c0)),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  )

  // "abc"
  @cbor_crypto.sha256_update(c0, b"abc")
  assert_eq(@cbor_crypto.sha256_bytes_count(c0), 3.0)
  assert_eq(
    @cbor_crypto.sha256_digest_hex(c0),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  )
  // Cannot save off block boundary
  assert_true(@cbor_crypto.sha256_save(c0) is None)

  // Multi-block streaming + save + resume + 2-block padding (pending >= 56)
  let part1 = Bytes::make(64, b'\x61') // 64 'a's
  let part2 = Bytes::make(64, b'\x62') // 64 'b's
  let part3 = Bytes::make(58, b'\x63') // 58 'c's (triggers 128-byte tail)

  let full = @cbor_crypto.sha256_new()
  @cbor_crypto.sha256_update(full, part1)
  @cbor_crypto.sha256_update(full, part2)
  @cbor_crypto.sha256_update(full, part3)
  let expected_digest = @cbor_crypto.sha256_digest_hex(full)

  // Chunked across pending boundary
  let chunked = @cbor_crypto.sha256_new()
  @cbor_crypto.sha256_update(chunked, Bytes::make(10, b'\x61'))
  @cbor_crypto.sha256_update(chunked, Bytes::make(20, b'\x61'))
  @cbor_crypto.sha256_update(chunked, Bytes::make(34, b'\x61'))
  let s1 = match @cbor_crypto.sha256_save(chunked) {
    Some(s) => s
    None => fail("expected saved state at 64B")
  }
  assert_eq(@cbor_crypto.sha256_bytes_count(chunked), 64.0)

  let r2 = match @cbor_crypto.sha256_resume(s1, 64.0) {
    Some(r) => r
    None => fail("expected resume")
  }
  @cbor_crypto.sha256_update(r2, part2)
  let s2 = match @cbor_crypto.sha256_save(r2) {
    Some(s) => s
    None => fail("expected saved state at 128B")
  }
  let r3 = match @cbor_crypto.sha256_resume(s2, 128.0) {
    Some(r) => r
    None => fail("expected resume 2")
  }
  @cbor_crypto.sha256_update(r3, part3)
  let final_hex = @cbor_crypto.sha256_digest_hex(r3)
  assert_eq(final_hex, expected_digest)

  // Resume validation failures
  assert_true(@cbor_crypto.sha256_resume("short", 64.0) is None)
  assert_true(@cbor_crypto.sha256_resume("A".repeat(64), 64.0) is None)
  assert_true(@cbor_crypto.sha256_resume(s1, 0.0) is None)
  assert_true(@cbor_crypto.sha256_resume(s1, -64.0) is None)
  assert_true(@cbor_crypto.sha256_resume(s1, 65.0) is None)
  assert_true(@cbor_crypto.sha256_resume(s1, 0.0 / 0.0) is None)
  assert_true(@cbor_crypto.sha256_resume(s1, 1.0 / 0.0) is None)

  // Multipart chain verification
  let p1 : @cbor_crypto.MultipartSha256PartInput = {
    etag: "e1",
    inState: @cbor_crypto.sha256_initial_state(),
    outState: s1,
  }
  let p2 : @cbor_crypto.MultipartSha256PartInput = {
    etag: "e2",
    inState: s1,
    outState: s2,
  }
  let p3 : @cbor_crypto.MultipartSha256PartInput = {
    etag: "e3",
    inState: s2,
    outState: final_hex,
  }
  match @cbor_crypto.verify_multipart_sha256_chain(3.0, expected_digest, [Some(p1), Some(p2), Some(p3)]) {
    Some(tags) => assert_eq(tags, ["e1", "e2", "e3"])
    None => fail("expected valid chain")
  }
  // Failure cases
  assert_true(@cbor_crypto.verify_multipart_sha256_chain(0.0, expected_digest, []) is None)
  assert_true(@cbor_crypto.verify_multipart_sha256_chain(1.5, expected_digest, [Some(p1)]) is None)
  assert_true(@cbor_crypto.verify_multipart_sha256_chain(1.0, "bad", [Some(p1)]) is None)
  assert_true(@cbor_crypto.verify_multipart_sha256_chain(2.0, expected_digest, [Some(p1)]) is None)
  assert_true(@cbor_crypto.verify_multipart_sha256_chain(2.0, expected_digest, [Some(p1), None]) is None)
  assert_true(
    @cbor_crypto.verify_multipart_sha256_chain(1.0, s1, [Some({ etag: "", inState: @cbor_crypto.sha256_initial_state(), outState: s1 })]) is None,
  )
  assert_true(
    @cbor_crypto.verify_multipart_sha256_chain(1.0, s1, [Some({ etag: "e1", inState: "bad", outState: s1 })]) is None,
  )
  assert_true(
    @cbor_crypto.verify_multipart_sha256_chain(1.0, s1, [Some({ etag: "e1", inState: @cbor_crypto.sha256_initial_state(), outState: "bad" })]) is None,
  )
  assert_true(
    @cbor_crypto.verify_multipart_sha256_chain(1.0, s1, [Some({ etag: "e1", inState: s2, outState: s1 })]) is None,
  )
  assert_true(
    @cbor_crypto.verify_multipart_sha256_chain(1.0, s2, [Some(p1)]) is None,
  )
}

///|
test "message_attachment sizing, paths, and authority parser" {
  // Sizing
  assert_eq(@cbor_crypto.relay_v2_blob_part_bytes(0.0), 8388608.0)
  assert_eq(@cbor_crypto.relay_v2_blob_part_bytes(0.0 / 0.0), 8388608.0)
  assert_eq(@cbor_crypto.relay_v2_blob_part_bytes(83886080000.0), 8388608.0) // 80 GiB
  assert_eq(@cbor_crypto.relay_v2_blob_part_bytes(83886080001.0), 9437184.0) // 9 MiB
  assert_eq(@cbor_crypto.relay_v2_blob_part_bytes(671088640000.0), 67108864.0) // 625 GiB
  assert_eq(@cbor_crypto.relay_v2_blob_part_bytes(999999999999.0), 67108864.0) // clamped

  assert_eq(@cbor_crypto.relay_v2_blob_part_count(0.0, 67108864.0), 1.0)
  assert_eq(@cbor_crypto.relay_v2_blob_part_count(67108864.0, 67108864.0), 1.0)
  assert_eq(@cbor_crypto.relay_v2_blob_part_count(67108865.0, 67108864.0), 2.0)

  // Paths & URI encoding (ASCII unreserved, reserved, 2-byte, 3-byte, 4-byte emoji, lone surrogates)
  let p = @cbor_crypto.relay_v2_blob_upload_paths_core(
    "id/1 é中😀" + lone_high_surrogate() + "x" + lone_low_surrogate() + lone_high_surrogate(),
    "scope_~!*()'-.",
  )
  assert_true(p.single.contains("%2F"))
  assert_true(p.single.contains("%C3%A9"))
  assert_true(p.single.contains("%E4%B8%AD"))
  assert_true(p.single.contains("%F0%9F%98%80"))
  assert_true(p.single.contains("%EF%BF%BD"))
  assert_true(p.multipart.contains("/multipart/scope/scope_~!*()'-."))
  assert_true(p.complete.contains("/multipart/complete/scope/"))

  let hash = "a".repeat(64)
  let valid_full = "{\"v\":{\"id\":\"att-1\",\"name\":\"diagram.png\",\"mimeType\":\"image/png\",\"size\":12,\"version\":1,\"contentHash\":\"" +
    hash +
    "\",\"objectKey\":\"objects/" +
    hash +
    "\",\"durationMs\":7512,\"width\":1206,\"height\":2622,\"transcodingStatus\":\"ready\"}}"
  let r_ok = @cbor_crypto.parse_relay_v2_message_attachment_authority_json(valid_full)
  assert_true(r_ok.ok)
  match r_ok.authority {
    Some(a) => {
      assert_eq(a.attachment.id, "att-1")
      assert_true(a.attachment.hasDurationMs)
      assert_eq(a.attachment.durationMs, 7512.0)
      assert_true(a.attachment.hasWidth)
      assert_eq(a.attachment.width, 1206.0)
      assert_true(a.attachment.hasHeight)
      assert_eq(a.attachment.height, 2622.0)
      assert_eq(a.attachment.transcodingStatus, Some("ready"))
      assert_eq(a.object.checksum, hash)
    }
    None => fail("expected authority")
  }

  let valid_min = "{\"v\":{\"id\":\"att-1\",\"name\":\"a.bin\",\"mimeType\":\"application/octet-stream\",\"size\":1,\"version\":1,\"contentHash\":\"" +
    hash +
    "\",\"objectKey\":\"objects/" +
    hash +
    "\"}}"
  let r_min = @cbor_crypto.parse_relay_v2_message_attachment_authority_json(valid_min)
  assert_true(r_min.ok)
  match r_min.authority {
    Some(a) => {
      assert_false(a.attachment.hasDurationMs)
      assert_false(a.attachment.hasWidth)
      assert_false(a.attachment.hasHeight)
      assert_true(a.attachment.transcodingStatus is None)
    }
    None => fail("expected min authority")
  }

  // Error branches
  assert_eq(@cbor_crypto.parse_relay_v2_message_attachment_authority_json("bad json").errorCode, Some("invalid_envelope"))
  assert_eq(@cbor_crypto.parse_relay_v2_message_attachment_authority_json("{\"v\":null}").errorCode, Some("invalid_envelope"))
  assert_eq(@cbor_crypto.parse_relay_v2_message_attachment_authority_json("{\"v\":{}}").errorCode, Some("invalid_envelope"))
  let extra_field = "{\"v\":{\"id\":\"att-1\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" +
    hash + "\",\"objectKey\":\"objects/" + hash + "\",\"extra\":1}}"
  assert_eq(@cbor_crypto.parse_relay_v2_message_attachment_authority_json(extra_field).errorCode, Some("invalid_envelope"))

  let mismatch = "{\"v\":{\"id\":\"att-1\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" +
    hash + "\",\"objectKey\":\"objects/" + "b".repeat(64) + "\"}}"
  assert_eq(@cbor_crypto.parse_relay_v2_message_attachment_authority_json(mismatch).errorCode, Some("integrity_mismatch"))

  let bad_cases : FixedArray[String] = [
    // bad contentHash
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"bad\",\"objectKey\":\"objects/a\"}}",
    // bad objectKey (leading ws)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\" objects/" + hash + "\"}}",
    // bad id (control char)
    "{\"v\":{\"id\":\"a\\u0007\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\"}}",
    // bad name (empty)
    "{\"v\":{\"id\":\"a\",\"name\":\"\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\"}}",
    // bad mimeType (non-string)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":123,\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\"}}",
    // bad size (0)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":0,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\"}}",
    // bad size (non-number)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":\"1\",\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\"}}",
    // bad version (0)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":0,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\"}}",
    // bad durationMs (-1)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\",\"durationMs\":-1}}",
    // bad width (0)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\",\"width\":0}}",
    // bad height (0)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\",\"height\":0}}",
    // bad transcodingStatus (C1 control U+0080)
    "{\"v\":{\"id\":\"a\",\"name\":\"a\",\"mimeType\":\"b\",\"size\":1,\"version\":1,\"contentHash\":\"" + hash + "\",\"objectKey\":\"objects/" + hash + "\",\"transcodingStatus\":\"x\\u0080\"}}",
  ]
  for i = 0; i < bad_cases.length(); i = i + 1 {
    let r = @cbor_crypto.parse_relay_v2_message_attachment_authority_json(bad_cases[i])
    assert_false(r.ok)
    assert_eq(r.errorCode, Some("invalid_envelope"))
  }
}

///|
test "block_stream placement and all 5 frame parsers" {
  // Placement
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("bad", 300).status, 1)
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("{\"v\":{\"\\u0000$xm\":\"u\"}}", 300).status, 0)
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("{\"v\":123}", 300).status, 1)
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("{\"v\":{}}", 300).status, 0)
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("{\"v\":{\"afterMessageId\":\"\"}}", 300).status, 1)
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("{\"v\":{\"underMessageId\":123}}", 300).status, 1)
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("{\"v\":{\"replyToMessageId\":\"   \"}}", 300).status, 1)
  assert_eq(@cbor_crypto.parse_block_stream_placement_json("{\"v\":{\"afterMessageId\":\"a\",\"underMessageId\":\"b\"}}", 300).status, 1)
  let pl_ok = @cbor_crypto.parse_block_stream_placement_json("{\"v\":{\"afterMessageId\":\" a \",\"replyToMessageId\":\" r \"}}", 300)
  assert_eq(pl_ok.status, 2)
  match pl_ok.placement {
    Some(p) => {
      assert_eq(p.afterMessageId, Some("a"))
      assert_eq(p.replyToMessageId, Some("r"))
    }
    None => fail("expected placement")
  }

  // Human channel block state
  let h_full = "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\" ch-1 \",\"blockId\":\" b-1 \",\"entityVersion\":0,\"liveRev\":1,\"status\":\"streaming\",\"body\":\"hi é中😀\",\"placement\":{\"underMessageId\":\"u1\"},\"since\":1700000000000.9,\"from\":{\"kind\":\"agent\"}}}"
  match @cbor_crypto.parse_human_channel_block_state_json(h_full, 8000, 65536, 300, 180) {
    Some(st) => {
      assert_eq(st.channelId, "ch-1")
      assert_eq(st.blockId, "b-1")
      assert_eq(st.body, Some("hi é中😀"))
      assert_true(st.hasSince)
      assert_eq(st.since, 1700000000000.0)
      assert_true(st.hasFrom)
    }
    None => fail("expected human state")
  }
  let h_delta = "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"ch-1\",\"blockId\":\"b-1\",\"entityVersion\":1,\"liveRev\":2,\"status\":\"persisted\",\"baseLiveRev\":1,\"append\":\" world\"}}"
  assert_true(@cbor_crypto.parse_human_channel_block_state_json(h_delta, 8000, 65536, 300, 180) is Some(_))
  let h_abandoned = "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"ch-1\",\"blockId\":\"b-1\",\"entityVersion\":0,\"liveRev\":1,\"status\":\"abandoned\"}}"
  assert_true(@cbor_crypto.parse_human_channel_block_state_json(h_abandoned, 8000, 65536, 300, 180) is Some(_))

  let h_bad : FixedArray[String] = [
    "bad",
    "{\"v\":null}",
    "{\"v\":{\"type\":\"other\",\"channelId\":\"c\",\"blockId\":\"b\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"\",\"blockId\":\"b\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":-1,\"liveRev\":0,\"status\":\"abandoned\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":\"x\",\"status\":\"abandoned\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"weird\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":123}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"streaming\",\"body\":\"toolong\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"streaming\",\"append\":\"toolong\",\"baseLiveRev\":0}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"streaming\",\"append\":\"ok\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"streaming\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"abandoned\",\"placement\":123}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"abandoned\",\"since\":-1}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"abandoned\",\"since\":\"bad\"}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"abandoned\",\"from\":123}}",
    "{\"v\":{\"type\":\"channel_block_state\",\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"liveRev\":0,\"status\":\"abandoned\",\"from\":{\"kind\":123}}}",
  ]
  for i = 0; i < h_bad.length(); i = i + 1 {
    assert_true(@cbor_crypto.parse_human_channel_block_state_json(h_bad[i], 3, 3, 300, 180) is None)
  }

  // Open
  let open_ok = "{\"v\":{\"type\":\"block_stream_open\",\"requestId\":\" req-1 \",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"replace\",\"placement\":{\"afterMessageId\":\"a\"},\"initialText\":\"hi\",\"baseBody\":\"old\",\"expectedEntityVersion\":2}}"
  match @cbor_crypto.parse_agent_block_stream_open_json(open_ok, 65536, 300, 180) {
    Some(o) => {
      assert_eq(o.requestId, Some("req-1"))
      assert_eq(o.mode, "replace")
      assert_true(o.hasExpectedEntityVersion)
      assert_eq(o.expectedEntityVersion, 2.0)
    }
    None => fail("expected open")
  }
  let open_min = "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"append\"}}"
  assert_true(@cbor_crypto.parse_agent_block_stream_open_json(open_min, 65536, 300, 180) is Some(_))
  let open_bad : FixedArray[String] = [
    "{\"v\":{\"type\":\"x\"}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"bad\"}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":1}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"placement\":1}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"requestId\":\"\"}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"initialText\":\"toolong\"}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"initialText\":1}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"baseBody\":\"toolong\"}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"baseBody\":1}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"expectedEntityVersion\":0}}",
    "{\"v\":{\"type\":\"block_stream_open\",\"channelId\":\"c\",\"blockId\":\"b\",\"mode\":\"create\",\"expectedEntityVersion\":\"1\"}}",
  ]
  for i = 0; i < open_bad.length(); i = i + 1 {
    assert_true(@cbor_crypto.parse_agent_block_stream_open_json(open_bad[i], 3, 300, 180) is None)
  }

  // Delta
  assert_true(@cbor_crypto.parse_agent_block_stream_delta_json("{\"v\":{\"type\":\"block_stream_delta\",\"channelId\":\"c\",\"blockId\":\"b\",\"seq\":1,\"append\":\"hi\"}}", 10, 300, 180) is Some(_))
  assert_true(@cbor_crypto.parse_agent_block_stream_delta_json("{\"v\":{\"type\":\"x\"}}", 10, 300, 180) is None)
  assert_true(@cbor_crypto.parse_agent_block_stream_delta_json("{\"v\":{\"type\":\"block_stream_delta\",\"channelId\":\"c\",\"blockId\":\"b\",\"seq\":0,\"append\":\"hi\"}}", 10, 300, 180) is None)
  assert_true(@cbor_crypto.parse_agent_block_stream_delta_json("{\"v\":{\"type\":\"block_stream_delta\",\"channelId\":\"c\",\"blockId\":\"b\",\"seq\":\"1\",\"append\":\"hi\"}}", 10, 300, 180) is None)
  assert_true(@cbor_crypto.parse_agent_block_stream_delta_json("{\"v\":{\"type\":\"block_stream_delta\",\"channelId\":\"c\",\"blockId\":\"b\",\"seq\":1,\"append\":\"\"}}", 10, 300, 180) is None)
  assert_true(@cbor_crypto.parse_agent_block_stream_delta_json("{\"v\":{\"type\":\"block_stream_delta\",\"channelId\":\"c\",\"blockId\":\"b\",\"seq\":1,\"append\":1}}", 10, 300, 180) is None)

  // Close
  let close_ok = "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r1\",\"channelId\":\"c\",\"blockId\":\"b\",\"finalBody\":\"ok\",\"finalReplyExecutionId\":\"ex1\",\"launch\":true,\"wait\":false,\"readThroughSequence\":5,\"metadata\":{}}}"
  match @cbor_crypto.parse_agent_block_stream_close_json(close_ok, 10, 300, 180) {
    Some(cl) => {
      assert_true(cl.hasLaunch && cl.launch)
      assert_true(cl.hasWait && !cl.wait)
      assert_true(cl.hasReadThroughSequence && cl.readThroughSequence == 5.0)
      assert_true(cl.hasMetadata)
    }
    None => fail("expected close")
  }
  let close_ok2 = "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r1\",\"channelId\":\"c\",\"blockId\":\"b\",\"launch\":false,\"wait\":true}}"
  assert_true(@cbor_crypto.parse_agent_block_stream_close_json(close_ok2, 10, 300, 180) is Some(_))
  let close_bad : FixedArray[String] = [
    "{\"v\":{\"type\":\"x\"}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"channelId\":\"c\",\"blockId\":\"b\"}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"finalBody\":\"toolong\"}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"finalBody\":1}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"finalReplyExecutionId\":\"\"}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"launch\":1}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"wait\":1}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"readThroughSequence\":-1}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"readThroughSequence\":\"0\"}}",
    "{\"v\":{\"type\":\"block_stream_close\",\"requestId\":\"r\",\"channelId\":\"c\",\"blockId\":\"b\",\"metadata\":[]}}",
  ]
  for i = 0; i < close_bad.length(); i = i + 1 {
    assert_true(@cbor_crypto.parse_agent_block_stream_close_json(close_bad[i], 3, 300, 180) is None)
  }

  // Abort
  match @cbor_crypto.parse_agent_block_stream_abort_json("{\"v\":{\"type\":\"block_stream_abort\",\"requestId\":\"r1\",\"channelId\":\"c\",\"blockId\":\"b\",\"reason\":\" stop \"}}", 300, 180, 20) {
    Some(ab) => {
      assert_eq(ab.requestId, Some("r1"))
      assert_eq(ab.reason, Some("stop"))
    }
    None => fail("expected abort")
  }
  match @cbor_crypto.parse_agent_block_stream_abort_json("{\"v\":{\"type\":\"block_stream_abort\",\"channelId\":\"c\",\"blockId\":\"b\",\"reason\":\"   \"}}", 300, 180, 20) {
    Some(ab) => assert_true(ab.reason is None)
    None => fail("expected abort empty reason")
  }
  assert_true(@cbor_crypto.parse_agent_block_stream_abort_json("{\"v\":{\"type\":\"x\"}}", 300, 180, 20) is None)
  assert_true(@cbor_crypto.parse_agent_block_stream_abort_json("{\"v\":{\"type\":\"block_stream_abort\",\"requestId\":\"\",\"channelId\":\"c\",\"blockId\":\"b\"}}", 300, 180, 20) is None)
  assert_true(@cbor_crypto.parse_agent_block_stream_abort_json("{\"v\":{\"type\":\"block_stream_abort\",\"channelId\":\"c\",\"blockId\":\"b\",\"reason\":\"123456\"}}", 300, 180, 3) is None)
  assert_true(@cbor_crypto.parse_agent_block_stream_abort_json("{\"v\":{\"type\":\"block_stream_abort\",\"channelId\":\"c\",\"blockId\":\"b\",\"reason\":1}}", 300, 180, 20) is None)
}

///|
test "blocks unified diff frames and ISO timestamp edge cases" {
  assert_eq(@cbor_crypto.max_block_cross_container_placements(), 32)

  // Valid ISO variants
  let iso_valid : FixedArray[String] = [
    "2024-02-29",
    "2025-04-30T23:59",
    "2026-12-02 08:30:00Z",
    "2026-12-02t08:30:00.123z",
    "2026-12-02T08:30:00+08:00",
    "2026-12-02T08:30:00-0530",
    "2026-12-02T08:30:00",
  ]
  for i = 0; i < iso_valid.length(); i = i + 1 {
    let raw = "{\"v\":{\"type\":\"block_collapsed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"collapsed\":false,\"updatedAt\":\"" + iso_valid[i] + "\"}}"
    assert_true(@cbor_crypto.parse_unified_block_diff_frame_json(raw) is Some(_))
  }
  // Invalid ISO variants
  let iso_bad : FixedArray[String] = [
    "2025-02-29",
    "2026/12/02",
    "abcd-12-02",
    "2026-13-01",
    "2026-12-02X08:30",
    "2026-12-02T08",
    "2026-12-02T25:00",
    "2026-12-02T08:30:9",
    "2026-12-02T08:30:60",
    "2026-12-02T08:30:00.",
    "2026-12-02T08:30:00Z1",
    "2026-12-02T08:30:00+99",
    "2026-12-02T08:30:00?",
  ]
  for i = 0; i < iso_bad.length(); i = i + 1 {
    let raw = "{\"v\":{\"type\":\"block_collapsed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"collapsed\":false,\"updatedAt\":\"" + iso_bad[i] + "\"}}"
    assert_true(@cbor_crypto.parse_unified_block_diff_frame_json(raw) is None)
  }

  let ts = "2026-12-02T08:30:00.000Z"
  // Valid frames for all 4 types
  let ok_frames : FixedArray[String] = [
    "{\"v\":{\"type\":\"block_collapsed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"collapsed\":true,\"summary\":\"sum\",\"entityVersion\":2,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"p\",\"containerKind\":\"page\",\"blockId\":\"b\",\"homeContainerId\":\"c\",\"action\":\"moved\",\"position\":\"1.2\",\"parentBlockId\":\"h1\",\"role\":\"body\",\"localSequence\":3,\"movedChildren\":[{\"blockId\":\"b2\",\"position\":\"1.2.1\",\"entityVersion\":2},{\"blockId\":\"b3\",\"position\":\"1.2.2\"}],\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"p\",\"containerKind\":\"page\",\"blockId\":\"b\",\"action\":\"placed\",\"parentBlockId\":null,\"role\":\"stream\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"p\",\"containerKind\":\"page\",\"blockId\":\"b\",\"action\":\"removed\",\"role\":\"pinned\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"p\",\"containerKind\":\"page\",\"blockId\":\"b\",\"action\":\"reverted\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"p\",\"containerKind\":\"page\",\"blockId\":\"b\",\"action\":\"home_transferred\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"contentHash\":\"h\",\"body\":\"\",\"tombstone\":\"deleted\",\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"tombstone\":\"recalled\",\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"p\",\"containerKind\":\"page\",\"blockId\":\"b\",\"entityVersion\":3,\"baseRevision\":2,\"hasConflict\":true,\"conflictCount\":1,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"p\",\"containerKind\":\"page\",\"blockId\":\"b\",\"entityVersion\":3,\"baseRevision\":2,\"hasConflict\":false,\"conflictCount\":0,\"updatedAt\":\"" + ts + "\"}}",
  ]
  for i = 0; i < ok_frames.length(); i = i + 1 {
    assert_true(@cbor_crypto.parse_unified_block_diff_frame_json(ok_frames[i]) is Some(_))
  }

  // Invalid frames
  let bad_frames : FixedArray[String] = [
    "bad",
    "{\"v\":1}",
    "{\"v\":{\"containerId\":\"\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"containerId\":\"c\",\"containerKind\":\"space\",\"blockId\":\"b\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"updatedAt\":123}}",
    "{\"v\":{\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"unknown\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"updatedAt\":\"" + ts + "\"}}",
    // block_collapsed bad fields
    "{\"v\":{\"type\":\"block_collapsed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"collapsed\":\"yes\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_collapsed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"collapsed\":true,\"summary\":\"\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_collapsed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"collapsed\":true,\"entityVersion\":0,\"updatedAt\":\"" + ts + "\"}}",
    // block_placement_changed bad fields
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"bad\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":1,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"homeContainerId\":\"\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"position\":\"\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"parentBlockId\":\"\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"role\":\"other\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"localSequence\":0,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"movedChildren\":123,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"movedChildren\":[123],\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"movedChildren\":[{\"blockId\":\"\",\"position\":\"1\"}],\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"movedChildren\":[{\"blockId\":\"b1\",\"position\":\"\"}],\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_placement_changed\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"action\":\"moved\",\"movedChildren\":[{\"blockId\":\"b1\",\"position\":\"1\",\"entityVersion\":0}],\"updatedAt\":\"" + ts + "\"}}",
    // block_updated bad fields
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"space\",\"entityVersion\":1,\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":0,\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"readOnlyView\":false,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"contentHash\":\"\",\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"body\":123,\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"tombstone\":\"purged\",\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_updated\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"homeContainerId\":\"p\",\"homeContainerKind\":\"page\",\"entityVersion\":1,\"tombstone\":1,\"readOnlyView\":true,\"updatedAt\":\"" + ts + "\"}}",
    // block_conflict bad fields
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"entityVersion\":0,\"baseRevision\":1,\"hasConflict\":false,\"conflictCount\":0,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"entityVersion\":1,\"baseRevision\":0,\"hasConflict\":false,\"conflictCount\":0,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"entityVersion\":1,\"baseRevision\":1,\"hasConflict\":\"yes\",\"conflictCount\":0,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"entityVersion\":1,\"baseRevision\":1,\"hasConflict\":false,\"conflictCount\":-1,\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"entityVersion\":1,\"baseRevision\":1,\"hasConflict\":false,\"conflictCount\":\"0\",\"updatedAt\":\"" + ts + "\"}}",
    "{\"v\":{\"type\":\"block_conflict\",\"containerId\":\"c\",\"containerKind\":\"channel\",\"blockId\":\"b\",\"entityVersion\":1,\"baseRevision\":1,\"hasConflict\":true,\"conflictCount\":0,\"updatedAt\":\"" + ts + "\"}}",
  ]
  for i = 0; i < bad_frames.length(); i = i + 1 {
    assert_true(@cbor_crypto.parse_unified_block_diff_frame_json(bad_frames[i]) is None)
  }
}

///|
test "canonical_clone_cbor golden vectors, field presence, logical record, and all error paths" {
  // validateFieldPresence & validateLogicalRecord
  let fp_ok = @cbor_crypto.validate_field_presence([7.0, 1.0, 4.0], [2, 0, 1])
  assert_true(fp_ok.ok)
  assert_eq(fp_ok.fieldIds, [1.0, 4.0, 7.0])
  assert_eq(fp_ok.states, [0, 1, 2])
  assert_false(@cbor_crypto.validate_field_presence([1.0], []).ok)
  assert_false(@cbor_crypto.validate_field_presence([4294967296.0], [0]).ok)
  assert_false(@cbor_crypto.validate_field_presence([1.0], [3]).ok)
  assert_false(@cbor_crypto.validate_field_presence([1.0, 1.0], [0, 2]).ok)

  let lr_ok = @cbor_crypto.validate_logical_record([9.0, 2.0, 1.0], [false, true, false])
  assert_true(lr_ok.ok)
  assert_eq(lr_ok.order, [2, 1, 0])
  assert_false(@cbor_crypto.validate_logical_record([1.0], []).ok)
  assert_false(@cbor_crypto.validate_logical_record([-1.0], [true]).ok)
  assert_false(@cbor_crypto.validate_logical_record([1.0, 1.0], [true, false]).ok)
  assert_false(@cbor_crypto.validate_logical_record([1.0], [false]).ok)
  assert_false(@cbor_crypto.validate_logical_record([1.0, 2.0], [true, true]).ok)

  // Golden vectors (all 18)
  let hi = lone_high_surrogate()
  let lo = lone_low_surrogate()
  let presence_node = test_node(10, field_ids=[1.0, 4.0, 7.0], states=[0, 1, 2])
  let logical_node = test_node(
    12,
    field_ids=[1.0, 2.0, 9.0],
    children=[
      test_node(13, str_val="id" + hi),
      presence_node,
      test_node(9, bool_val=false, keys=["z", "a"], children=[test_node(2), test_node(0)]),
    ],
  )
  let golden : FixedArray[(String, @cbor_crypto.CborNode, String, String)] = [
    ("null", test_node(0), "f6", "9b05bc676d4cfc20d7b477e8c979bd7caaf5d7503acaf353d5654c467effdbbd"),
    ("false", test_node(1, bool_val=false), "f4", "c90b3855d318a8e3187d2add09f42f840b43ad643e285c9a1aafe320538bc742"),
    ("true", test_node(1, bool_val=true), "f5", "5b4815f82058caf75dd459fe97a208695ad685d09c8acc9bfaa6b7edddab90b1"),
    ("undefined", test_node(2), "d9ea6040", "f9834627dd1722286a9a4eb68215e104e4a4e5e33298e026c6574c83d89f4429"),
    ("neg-zero", test_node(4, num_val=-0.0), "d9ea62488000000000000000", "38b8e86c85c74aafe1230fd7ac2629dab868e04a780baf5aeb725328c3d190b9"),
    ("nan", test_node(4, num_val=0.0 / 0.0), "d9ea62487ff8000000000000", "8a4d43d223b5c608c7d3ba1ca93d3e3d94e7797bef2d84d267ff08548eab9476"),
    ("inf", test_node(4, num_val=1.0 / 0.0), "d9ea62487ff0000000000000", "dd38cf8c1cea359d968424f37868acae2b7c1334b31a083cd262a944add20933"),
    ("bigint-neg", test_node(5, int_val=1, str_val="102"), "d9ea638201420102", "290eebfacbfd1c263b8dcfbe2acfe14ca91b2c79fd3d6cc027bdb185b73a11cc"),
    ("date-valid", test_node(6, bool_val=true, num_val=-1.0), "d9ea6482f520", "62fd39b67f4ef26e6403e44fdfd285f1f728736896044f056425b3b5a1b42c91"),
    ("date-invalid", test_node(6, bool_val=false, num_val=0.0 / 0.0), "d9ea6481f4", "42c591149009390e3041040c06d6f66b1404e04a476adeb146741ee7c6f65b50"),
    ("array-buffer", test_node(7, bytes_val=b"\x00\xff\x10"), "d9ea654300ff10", "78d97f6f590e0277372fe582c44b95fd81e4124d08400cefa720897dd98eac9c"),
    ("uint16-view", test_node(8, int_val=5, num_val2=2.0, num_val3=2.0, bytes_val=b"\x00\x01\x02\x03\x04\x05"), "d9ea668405020246000102030405", "2f383669a511620802f28133bfbc73d773c663c2fe9e16758cfda8530b8c5c8b"),
    ("sparse-array", test_node(11, children=[test_node(3), test_node(2), test_node(0)]), "d9ea69820383d9ea6140d9ea6040f6", "1cc254e3814793f08ceee6587b90c4af1c2a3651233ca863a649ca6c382143df"),
    ("plain-object", test_node(9, bool_val=false, keys=[hi, "a"], children=[test_node(13, str_val="lone"), test_node(4, num_val=1.0)]), "d9ea6782008282d9ea6b420061d9ea62483ff000000000000082d9ea6b42d800d9ea6b48006c006f006e0065", "75f470bcaa334cf8fb2a51d183820f3f102265ede31218f50c91dc527ae39e4c"),
    ("null-object", test_node(9, bool_val=true, keys=[lo, "a"], children=[test_node(13, str_val="tail"), test_node(4, num_val=1.0)]), "d9ea6782018282d9ea6b420061d9ea62483ff000000000000082d9ea6b42dfffd9ea6b48007400610069006c", "de7004817d5fdb102699de80a75872b4122db72acc2efd17f6ad9040ebdb67af"),
    ("clone-string", test_node(13, str_val="A\u{0000}" + hi), "d9ea6b4600410000d800", "f50b236173e1f0248194919afb31d32c13b7629b45b6e4fe2a6f858c6ef7fbc9"),
    ("field-presence", presence_node, "d9ea6883820100820401820702", "088fb0bca5a818e93317361a904d160c093c85db7bd3f8bd23dc4e38d8049b1b"),
    ("logical-record", logical_node, "d9ea6a838201d9ea6b4600690064d8008202d9ea68838201008204018207028209d9ea6782008282d9ea6b420061f682d9ea6b42007ad9ea6040", "ddd8edaadfd73dec52570430d8f937d128354a6664e27cb4e55cc7c5b642d631"),
  ]
  for i = 0; i < golden.length(); i = i + 1 {
    let (_, node, exp_hex, exp_digest) = golden[i]
    let enc = @cbor_crypto.encode_canonical_clone_cbor_v1_core(node)
    assert_true(enc.ok)
    let raw_bytes = match enc.bytes {
      Some(b) => b
      None => fail("missing bytes")
    }
    assert_eq(bytes_to_hex_test(raw_bytes), exp_hex)
    let dig = @cbor_crypto.digest_canonical_clone_cbor_v1_core(node)
    assert_eq(dig.digest, Some(exp_digest))
    let dig_b = @cbor_crypto.digest_canonical_clone_cbor_v1_bytes_core(raw_bytes)
    assert_eq(dig_b.digest, Some(exp_digest))
    let dec = @cbor_crypto.decode_canonical_clone_cbor_v1_core(raw_bytes)
    assert_true(dec.ok)
    match dec.node {
      Some(n2) => {
        let re = @cbor_crypto.encode_canonical_clone_cbor_v1_core(n2)
        assert_eq(bytes_to_hex_test(re.bytes.unwrap()), exp_hex)
      }
      None => fail("missing decoded node")
    }
  }

  // Additional round-trips: all integer width tiers (1/2/4/8 byte), BigInt 0/even/upper,
  // Date max/min epochs, empty string, all 12 view subtypes, prefix-ordered object keys
  let extra_nodes : FixedArray[@cbor_crypto.CborNode] = [
    test_node(5, int_val=0, str_val="0"),
    test_node(5, int_val=0, str_val="ABCD"),
    test_node(5, int_val=1, str_val="00"),
    test_node(6, bool_val=true, num_val=0.0),
    test_node(6, bool_val=true, num_val=250.0),
    test_node(6, bool_val=true, num_val=60000.0),
    test_node(6, bool_val=true, num_val=100000.0),
    test_node(6, bool_val=true, num_val=8640000000000000.0),
    test_node(6, bool_val=true, num_val=-8640000000000000.0),
    test_node(13, str_val=""),
    test_node(9, bool_val=false, keys=["ab", "a", "abc"], children=[test_node(0), test_node(0), test_node(0)]),
    test_node(8, int_val=0, num_val2=1.0, num_val3=3.0, bytes_val=Bytes::make(16, b'\x01')),
    test_node(8, int_val=6, num_val2=4.0, num_val3=2.0, bytes_val=Bytes::make(16, b'\x02')),
    test_node(8, int_val=9, num_val2=8.0, num_val3=1.0, bytes_val=Bytes::make(16, b'\x03')),
  ]
  for i = 0; i < extra_nodes.length(); i = i + 1 {
    let e = @cbor_crypto.encode_canonical_clone_cbor_v1_core(extra_nodes[i])
    assert_true(e.ok)
    let d = @cbor_crypto.decode_canonical_clone_cbor_v1_core(e.bytes.unwrap())
    assert_true(d.ok)
  }

  // Encoder error paths
  assert_false(@cbor_crypto.encode_canonical_clone_cbor_v1_core(test_node(99)).ok)
  assert_false(@cbor_crypto.digest_canonical_clone_cbor_v1_core(test_node(99)).ok)
  assert_false(@cbor_crypto.encode_canonical_clone_cbor_v1_core(test_node(5, str_val="g")).ok)
  assert_false(@cbor_crypto.encode_canonical_clone_cbor_v1_core(test_node(5, str_val="ag")).ok)
  assert_false(@cbor_crypto.encode_canonical_clone_cbor_v1_core(test_node(6, bool_val=true, num_val=1.5)).ok)
  assert_false(@cbor_crypto.encode_canonical_clone_cbor_v1_core(test_node(8, int_val=0, num_val2=-1.0, num_val3=0.0, bytes_val=b"")).ok)

  // Decoder error paths (every branch)
  let malformed : FixedArray[String] = [
    "", // empty
    "00", // non-tag logical value
    "f7", // native undefined
    "fb0000000000000000", // native float
    "f600", // trailing bytes
    "df", // indefinite-length (additional 31)
    "dc", // reserved additional 28
    "d9ea", // truncated argument
    "da0000ea6040", // non-shortest 4-byte tag
    "d9ea605800", // non-shortest 1-byte length
    "d9ea605900ff", // non-shortest 2-byte length
    "d9ea605b00000000ffffffff", // non-shortest 8-byte length
    "d9ea604100", // undefined with non-zero bytes
    "d9ea6000", // wrong major type for bytes
    "d9ea605b7fffffffffffffff", // length > safe
    "d9ea604500", // length > remaining
    "d9ea6140", // hole outside array
    "d9ea62487ff0000000000001", // non-canonical NaN
    "d9ea6382004100", // BigInt leading zero
    "d9ea63820140", // BigInt negative zero
    "d9ea638100", // BigInt wrong array len
    "d9ea6480", // Date len 0
    "d9ea6482f400", // invalid Date with epoch
    "d9ea6481f5", // valid Date without epoch
    "d9ea648100", // Date non-bool flag
    "d9ea6482f540", // Date non-int epoch
    "d9ea6482f51b0020000000000000", // Date epoch > safe int
    "d9ea6482f51b001f000000000000", // Date epoch > valid Date range
    "d9ea6482f53b0020000000000000", // Date neg epoch < -safe int
    "d9ea6482f53b001f000000000000", // Date neg epoch < -valid Date range
    "d9ea6684040101420001", // misaligned Int16 view
    "d9ea6684040002420001", // view length exceeds backing
    "d9ea6684001b00200000000000000040", // view offset > safe int
    "d9ea67820280", // object proto > 1
    "d9ea6782008182d9ea6040f6", // object key wrong tag
    "d9ea6782008282d9ea6b420062f682d9ea6b420061f6", // unsorted object keys
    "d9ea6882820200820100", // unsorted field-presence ids
    "d9ea69820281f6", // array slot count mismatch
    "d9ea6a818201f6", // logical record without field presence
    "d9ea6a828202d9ea68808201f6", // logical record unsorted ids
    "d9ea6b4100", // odd clone-string byte length
    "d9ea6c40", // tag > 60011
    "d8ff40", // tag < 60000
  ]
  for i = 0; i < malformed.length(); i = i + 1 {
    let b = hex_to_bytes(malformed[i])
    let dec = @cbor_crypto.decode_canonical_clone_cbor_v1_core(b)
    assert_false(dec.ok)
    assert_eq(dec.errorCode, Some("malformed-cbor"))
    let dig = @cbor_crypto.digest_canonical_clone_cbor_v1_bytes_core(b)
    assert_false(dig.ok)
  }
}
