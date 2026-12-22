#export_name("pmCanonicalHumanHandle")
pub fn protocol_models__canonical_human_handle(handle : String) -> String { @protocol_models.canonical_human_handle(handle) }
#export_name("pmIsReservedHumanHandle")
pub fn protocol_models__is_reserved_human_handle(handle : String) -> Bool { @protocol_models.is_reserved_human_handle(handle) }
#export_name("pmHumanHandleRefusal")
pub fn protocol_models__human_handle_refusal(value : String?) -> String? { @protocol_models.human_handle_refusal(value) }
#export_name("pmHumanDisplayNameRefusal")
pub fn protocol_models__human_display_name_refusal(value : String?) -> String? { @protocol_models.human_display_name_refusal(value) }
#export_name("pmIsUnusableHumanIdentitySource")
pub fn protocol_models__is_unusable_human_identity_source(displayName : String?) -> Bool { @protocol_models.is_unusable_human_identity_source(displayName) }
#export_name("pmSuggestHumanHandle")
pub fn protocol_models__suggest_human_handle(displayName : String?) -> String? { @protocol_models.suggest_human_handle(displayName) }
#export_name("pmNeutralHumanIdentity")
pub fn protocol_models__neutral_human_identity(shortCode : String) -> @protocol_models.NeutralHumanIdentity? { @protocol_models.neutral_human_identity(shortCode) }
#export_name("pmHumanHandleShortCode")
pub fn protocol_models__human_handle_short_code(userId : String) -> String? { @protocol_models.human_handle_short_code(userId) }
#export_name("pmIsPlaceholderHumanName")
pub fn protocol_models__is_placeholder_human_name(displayName : String?, userId : String) -> Bool { @protocol_models.is_placeholder_human_name(displayName, userId) }
#export_name("pmHumanHandleMintCandidates")
pub fn protocol_models__human_handle_mint_candidates(displayName : String?, userId : String) -> FixedArray[String] { @protocol_models.human_handle_mint_candidates(displayName, userId) }
#export_name("pmHumanAvatarMimeType")
pub fn protocol_models__human_avatar_mime_type(value : String?) -> String? { @protocol_models.human_avatar_mime_type(value) }
#export_name("pmHumanAvatarExtension")
pub fn protocol_models__human_avatar_extension(mimeType : String) -> String { @protocol_models.human_avatar_extension(mimeType) }
#export_name("pmHumanAvatarMimeTypeForObjectKey")
pub fn protocol_models__human_avatar_mime_type_for_object_key(key : String) -> String? { @protocol_models.human_avatar_mime_type_for_object_key(key) }
#export_name("pmHumanAvatarObjectKey")
pub fn protocol_models__human_avatar_object_key(userId : String, contentHash : String, mimeType : String) -> String { @protocol_models.human_avatar_object_key(userId, contentHash, mimeType) }
#export_name("pmIsHumanAvatarObjectPath")
pub fn protocol_models__is_human_avatar_object_path(value : String) -> Bool { @protocol_models.is_human_avatar_object_path(value) }
#export_name("pmHumanAvatarBytesMatchMimeType")
pub fn protocol_models__human_avatar_bytes_match_mime_type(bytes : Bytes, mimeType : String) -> Bool { @protocol_models.human_avatar_bytes_match_mime_type(bytes, mimeType) }
#export_name("pmIsValidMessagePosition")
pub fn protocol_models__is_valid_message_position(value : String) -> Bool { @protocol_models.is_valid_message_position(value) }
#export_name("pmCompareBytewise")
pub fn protocol_models__compare_bytewise(left : String, right : String) -> Int { @protocol_models.compare_bytewise(left, right) }
#export_name("pmCompareMessagePosition")
pub fn protocol_models__compare_message_position(leftPosition : String, leftMessageId : String, rightPosition : String, rightMessageId : String) -> Int { @protocol_models.compare_message_position(leftPosition, leftMessageId, rightPosition, rightMessageId) }
#export_name("pmMessagePositionBetween")
pub fn protocol_models__message_position_between(lo : String, hi : String, maxLength : Int) -> @protocol_models.PositionBetweenResult { @protocol_models.message_position_between(lo, hi, maxLength) }
#export_name("pmDiagnosticsRegimeForCountry")
pub fn protocol_models__diagnostics_regime_for_country(country : String?) -> String { @protocol_models.diagnostics_regime_for_country(country) }
#export_name("pmDiagnosticsDecision")
pub fn protocol_models__diagnostics_decision(build : String, hasConsent : Bool, accountRegime : String, requestRegime : String, hasChoice : Bool, choice : String, consentAgeMs : Double, privacySignal : Bool) -> @protocol_models.DiagnosticsDecision { @protocol_models.diagnostics_decision(build, hasConsent, accountRegime, requestRegime, hasChoice, choice, consentAgeMs, privacySignal) }
#export_name("pmNormalizeSignupSourceHost")
pub fn protocol_models__normalize_signup_source_host(value : String?) -> String? { @protocol_models.normalize_signup_source_host(value) }
#export_name("pmNormalizeSignupSourceRef")
pub fn protocol_models__normalize_signup_source_ref(value : String?) -> String? { @protocol_models.normalize_signup_source_ref(value) }
#export_name("pmNormalizeSignupSourceUtm")
pub fn protocol_models__normalize_signup_source_utm(value : String?) -> String? { @protocol_models.normalize_signup_source_utm(value) }
#export_name("pmNormalizeSignupPaidClick")
pub fn protocol_models__normalize_signup_paid_click(value : String?) -> String? { @protocol_models.normalize_signup_paid_click(value) }
#export_name("pmIsOwnSignupSourceHost")
pub fn protocol_models__is_own_signup_source_host(host : String) -> Bool { @protocol_models.is_own_signup_source_host(host) }
#export_name("pmHasExplicitSignupSource")
pub fn protocol_models__has_explicit_signup_source(host : String, refTag : String?, utmSource : String?, utmMedium : String?, utmCampaign : String?, utmContent : String?, paidClick : String?) -> Bool { @protocol_models.has_explicit_signup_source(host, refTag, utmSource, utmMedium, utmCampaign, utmContent, paidClick) }
#export_name("pmCanCarrySignupSourceOnReturn")
pub fn protocol_models__can_carry_signup_source_on_return(pathname : String) -> Bool { @protocol_models.can_carry_signup_source_on_return(pathname) }
#export_name("pmSupportHandoffRequestProblemJson")
pub fn protocol_models__support_handoff_request_problem_json(raw : String) -> String? { @protocol_models.support_handoff_request_problem_json(raw) }
#export_name("pmLogExcerptRequestIdValid")
pub fn protocol_models__log_excerpt_request_id_valid(id : String) -> Bool { @protocol_models.log_excerpt_request_id_valid(id) }
#export_name("pmLogExcerptResultProblemJson")
pub fn protocol_models__log_excerpt_result_problem_json(raw : String) -> String? { @protocol_models.log_excerpt_result_problem_json(raw) }
