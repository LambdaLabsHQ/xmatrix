#export_name("parseBlockStreamPlacementJson")
pub fn cbor_crypto__parse_block_stream_placement_json(raw : String, id_max_chars : Int32) -> @cbor_crypto.RawBlockStreamPlacementResult { @cbor_crypto.parse_block_stream_placement_json(raw, id_max_chars) }
#export_name("parseHumanChannelBlockStateJson")
pub fn cbor_crypto__parse_human_channel_block_state_json(raw : String, delta_max_chars : Int32, body_max_bytes : Int32, id_max_chars : Int32, channel_id_max_chars : Int32) -> @cbor_crypto.RawHumanChannelBlockState? { @cbor_crypto.parse_human_channel_block_state_json(raw, delta_max_chars, body_max_bytes, id_max_chars, channel_id_max_chars) }
#export_name("parseAgentBlockStreamOpenJson")
pub fn cbor_crypto__parse_agent_block_stream_open_json(raw : String, body_max_bytes : Int32, id_max_chars : Int32, channel_id_max_chars : Int32) -> @cbor_crypto.RawAgentBlockStreamOpen? { @cbor_crypto.parse_agent_block_stream_open_json(raw, body_max_bytes, id_max_chars, channel_id_max_chars) }
#export_name("parseAgentBlockStreamDeltaJson")
pub fn cbor_crypto__parse_agent_block_stream_delta_json(raw : String, delta_max_chars : Int32, id_max_chars : Int32, channel_id_max_chars : Int32) -> @cbor_crypto.RawAgentBlockStreamDelta? { @cbor_crypto.parse_agent_block_stream_delta_json(raw, delta_max_chars, id_max_chars, channel_id_max_chars) }
#export_name("parseAgentBlockStreamCloseJson")
pub fn cbor_crypto__parse_agent_block_stream_close_json(raw : String, body_max_bytes : Int32, id_max_chars : Int32, channel_id_max_chars : Int32) -> @cbor_crypto.RawAgentBlockStreamClose? { @cbor_crypto.parse_agent_block_stream_close_json(raw, body_max_bytes, id_max_chars, channel_id_max_chars) }
#export_name("parseAgentBlockStreamAbortJson")
pub fn cbor_crypto__parse_agent_block_stream_abort_json(raw : String, id_max_chars : Int32, channel_id_max_chars : Int32, reason_max_chars : Int32) -> @cbor_crypto.RawAgentBlockStreamAbort? { @cbor_crypto.parse_agent_block_stream_abort_json(raw, id_max_chars, channel_id_max_chars, reason_max_chars) }
#export_name("maxBlockCrossContainerPlacements")
pub fn cbor_crypto__max_block_cross_container_placements() -> Int32 { @cbor_crypto.max_block_cross_container_placements() }
#export_name("parseUnifiedBlockDiffFrameJson")
pub fn cbor_crypto__parse_unified_block_diff_frame_json(raw : String) -> @cbor_crypto.RawUnifiedBlockDiffFrame? { @cbor_crypto.parse_unified_block_diff_frame_json(raw) }
#export_name("validateFieldPresence")
pub fn cbor_crypto__validate_field_presence(field_ids : FixedArray[Double], states : FixedArray[Int32]) -> @cbor_crypto.FieldPresenceValidateResult { @cbor_crypto.validate_field_presence(field_ids, states) }
#export_name("validateLogicalRecord")
pub fn cbor_crypto__validate_logical_record(field_ids : FixedArray[Double], is_presence : FixedArray[Bool]) -> @cbor_crypto.LogicalRecordValidateResult { @cbor_crypto.validate_logical_record(field_ids, is_presence) }
#export_name("encodeCanonicalCloneCborV1Core")
pub fn cbor_crypto__encode_canonical_clone_cbor_v1_core(node : @cbor_crypto.CborNode) -> @cbor_crypto.CborEncodeResult { @cbor_crypto.encode_canonical_clone_cbor_v1_core(node) }
#export_name("decodeCanonicalCloneCborV1Core")
pub fn cbor_crypto__decode_canonical_clone_cbor_v1_core(bytes : Bytes) -> @cbor_crypto.CborDecodeResult { @cbor_crypto.decode_canonical_clone_cbor_v1_core(bytes) }
#export_name("digestCanonicalCloneCborV1Core")
pub fn cbor_crypto__digest_canonical_clone_cbor_v1_core(node : @cbor_crypto.CborNode) -> @cbor_crypto.CborDigestResult { @cbor_crypto.digest_canonical_clone_cbor_v1_core(node) }
#export_name("digestCanonicalCloneCborV1BytesCore")
pub fn cbor_crypto__digest_canonical_clone_cbor_v1_bytes_core(bytes : Bytes) -> @cbor_crypto.CborDigestResult { @cbor_crypto.digest_canonical_clone_cbor_v1_bytes_core(bytes) }
#export_name("relayV2BlobPartBytes")
pub fn cbor_crypto__relay_v2_blob_part_bytes(encoded_bytes : Double) -> Double { @cbor_crypto.relay_v2_blob_part_bytes(encoded_bytes) }
#export_name("relayV2BlobPartCount")
pub fn cbor_crypto__relay_v2_blob_part_count(encoded_bytes : Double, part_bytes : Double) -> Double { @cbor_crypto.relay_v2_blob_part_count(encoded_bytes, part_bytes) }
#export_name("relayV2BlobUploadPathsCore")
pub fn cbor_crypto__relay_v2_blob_upload_paths_core(intent_id : String, visibility_scope_id : String) -> @cbor_crypto.RawAttachmentUploadPaths { @cbor_crypto.relay_v2_blob_upload_paths_core(intent_id, visibility_scope_id) }
#export_name("parseRelayV2MessageAttachmentAuthorityJson")
pub fn cbor_crypto__parse_relay_v2_message_attachment_authority_json(raw : String) -> @cbor_crypto.ParseAttachmentAuthorityResult { @cbor_crypto.parse_relay_v2_message_attachment_authority_json(raw) }
#export_name("sha256InitialState")
pub fn cbor_crypto__sha256_initial_state() -> String { @cbor_crypto.sha256_initial_state() }
#export_name("sha256New")
pub fn cbor_crypto__sha256_new() -> @cbor_crypto.Sha256State { @cbor_crypto.sha256_new() }
#export_name("sha256Resume")
pub fn cbor_crypto__sha256_resume(state_hex : String, processed_bytes : Double) -> @cbor_crypto.Sha256State? { @cbor_crypto.sha256_resume(state_hex, processed_bytes) }
#export_name("sha256BytesCount")
pub fn cbor_crypto__sha256_bytes_count(ctx : @cbor_crypto.Sha256State) -> Double { @cbor_crypto.sha256_bytes_count(ctx) }
#export_name("sha256Update")
pub fn cbor_crypto__sha256_update(ctx : @cbor_crypto.Sha256State, data : Bytes) -> Unit { @cbor_crypto.sha256_update(ctx, data) }
#export_name("sha256Save")
pub fn cbor_crypto__sha256_save(ctx : @cbor_crypto.Sha256State) -> String? { @cbor_crypto.sha256_save(ctx) }
#export_name("sha256DigestHex")
pub fn cbor_crypto__sha256_digest_hex(ctx : @cbor_crypto.Sha256State) -> String { @cbor_crypto.sha256_digest_hex(ctx) }
#export_name("sha256DigestBytes")
pub fn cbor_crypto__sha256_digest_bytes(ctx : @cbor_crypto.Sha256State) -> Bytes { @cbor_crypto.sha256_digest_bytes(ctx) }
#export_name("verifyMultipartSha256Chain")
pub fn cbor_crypto__verify_multipart_sha256_chain(part_count : Double, expected_digest : String, parts : FixedArray[@cbor_crypto.MultipartSha256PartInput?]) -> FixedArray[String]? { @cbor_crypto.verify_multipart_sha256_chain(part_count, expected_digest, parts) }
