#export_name("pemComputeCursorGlide")
pub fn page_editor_models__compute_cursor_glide(dx : Double, dy : Double, ageMs : Double, reducedMotion : Bool) -> @page_editor_models.CursorGlidePlan? { @page_editor_models.compute_cursor_glide(dx, dy, ageMs, reducedMotion) }
#export_name("pemIsLiveBlockImeInputEvent")
pub fn page_editor_models__is_live_block_ime_input_event(inputType : String?, isComposing : Bool) -> Bool { @page_editor_models.is_live_block_ime_input_event(inputType, isComposing) }
#export_name("pemIsLiveBlockImeKeyEvent")
pub fn page_editor_models__is_live_block_ime_key_event(isComposing : Bool, key : String?, keyCode : Int) -> Bool { @page_editor_models.is_live_block_ime_key_event(isComposing, key, keyCode) }
#export_name("pemShouldDeferLiveBlockCommit")
pub fn page_editor_models__should_defer_live_block_commit(composing : Bool, viewComposing : Bool, settling : Bool) -> Bool { @page_editor_models.should_defer_live_block_commit(composing, viewComposing, settling) }
#export_name("pemShouldKeepLiveBlockOpenOnBlur")
pub fn page_editor_models__should_keep_live_block_open_on_blur(hasDocumentFocus : Bool, hasRelatedTarget : Bool, pointerDownOutside : Bool, attachmentPickerOpen : Bool) -> Bool { @page_editor_models.should_keep_live_block_open_on_blur(hasDocumentFocus, hasRelatedTarget, pointerDownOutside, attachmentPickerOpen) }
#export_name("pemDecideCrdtAttach")
pub fn page_editor_models__decide_crdt_attach(composing : Bool, committing : Bool, lastUserInputAt : Double, now : Double, quietMs : Double, hasLocalHttpCommit : Bool, lastConfirmedServerBody : String, syncedMd : String, hasReceivedPostCommitSync : Bool) -> @page_editor_models.CrdtAttachDecision { @page_editor_models.decide_crdt_attach(composing, committing, lastUserInputAt, now, quietMs, hasLocalHttpCommit, lastConfirmedServerBody, syncedMd, hasReceivedPostCommitSync) }
#export_name("pemMinimalTextPatch")
pub fn page_editor_models__minimal_text_patch(previous : String, next : String) -> @page_editor_models.TextPatch { @page_editor_models.minimal_text_patch(previous, next) }
#export_name("pemRemapMarkdownOffsetAcrossDiff")
pub fn page_editor_models__remap_markdown_offset_across_diff(previous : String, next : String, offset : Int) -> Int { @page_editor_models.remap_markdown_offset_across_diff(previous, next, offset) }
#export_name("pemSelectionEntersInvocationSpan")
pub fn page_editor_models__selection_enters_invocation_span(selFrom : Int, selTo : Int, from : Int, to : Int) -> Bool { @page_editor_models.selection_enters_invocation_span(selFrom, selTo, from, to) }
#export_name("pemStepIntoInvocationSpan")
pub fn page_editor_models__step_into_invocation_span(starts : FixedArray[Int], ends : FixedArray[Int], caretPos : Int, directionLeft : Bool) -> Int? { @page_editor_models.step_into_invocation_span(starts, ends, caretPos, directionLeft) }
#export_name("pemAdjacentInvocationSpanIndex")
pub fn page_editor_models__adjacent_invocation_span_index(starts : FixedArray[Int], ends : FixedArray[Int], caretPos : Int, directionBackward : Bool) -> Int? { @page_editor_models.adjacent_invocation_span_index(starts, ends, caretPos, directionBackward) }
#export_name("pemRemoveDeclarationFromMarkdown")
pub fn page_editor_models__remove_declaration_from_markdown(body : String, declarationText : String) -> String { @page_editor_models.remove_declaration_from_markdown(body, declarationText) }
#export_name("pemRectIntersectsDragSweep")
pub fn page_editor_models__rect_intersects_drag_sweep(left : Double, top : Double, right : Double, bottom : Double, startX : Double, startY : Double, endX : Double, endY : Double) -> Bool { @page_editor_models.rect_intersects_drag_sweep(left, top, right, bottom, startX, startY, endX, endY) }
#export_name("pemComputeMediaDragSelectionSpan")
pub fn page_editor_models__compute_media_drag_selection_span(anchorPos : Int?, focusPos : Int?, nodes : FixedArray[@page_editor_models.MediaDragNode], sweep : @page_editor_models.DragSweep) -> @page_editor_models.SpanRange? { @page_editor_models.compute_media_drag_selection_span(anchorPos, focusPos, nodes, sweep) }
#export_name("pemOlderHistoryQueryScopeKey")
pub fn page_editor_models__older_history_query_scope_key(hasValue : Bool, value : Double) -> Int { @page_editor_models.older_history_query_scope_key(hasValue, value) }
#export_name("pemOlderPageAdvancedCursor")
pub fn page_editor_models__older_page_advanced_cursor(hasRequested : Bool, requestedPos : String, requestedMsg : String, hasNext : Bool, nextPos : String, nextMsg : String) -> Bool { @page_editor_models.older_page_advanced_cursor(hasRequested, requestedPos, requestedMsg, hasNext, nextPos, nextMsg) }
#export_name("pemPlanNextOlderPrefetchCursor")
pub fn page_editor_models__plan_next_older_prefetch_cursor(startHas : Bool, startPos : String, startMsg : String?, pages : FixedArray[@page_editor_models.OlderPageEntry], contentRevision : Int, nowMs : Double, maxDepth : Int, ttlMs : Double) -> @page_editor_models.OlderCursor? { @page_editor_models.plan_next_older_prefetch_cursor(startHas, startPos, startMsg, pages, contentRevision, nowMs, maxDepth, ttlMs) }
#export_name("pemSystemNoticeTone")
pub fn page_editor_models__system_notice_tone(body : String) -> String { @page_editor_models.system_notice_tone(body) }
#export_name("pemMessageProvenance")
pub fn page_editor_models__message_provenance(value : String?) -> String? { @page_editor_models.message_provenance(value) }
#export_name("pemTimelineItemId")
pub fn page_editor_models__timeline_item_id(clientMessageId : String?, messageId : String?) -> String { @page_editor_models.timeline_item_id(clientMessageId, messageId) }
#export_name("pemShortId")
pub fn page_editor_models__short_id(id : String) -> String { @page_editor_models.short_id(id) }
#export_name("pemNormalizePageFocusText")
pub fn page_editor_models__normalize_page_focus_text(text : String) -> String { @page_editor_models.normalize_page_focus_text(text) }
#export_name("pemBuildPageFocusNeedles")
pub fn page_editor_models__build_page_focus_needles(focusTexts : FixedArray[String]) -> FixedArray[String] { @page_editor_models.build_page_focus_needles(focusTexts) }
#export_name("pemMatchesFocusNeedles")
pub fn page_editor_models__matches_focus_needles(haystack : String, needles : FixedArray[String]) -> Bool { @page_editor_models.matches_focus_needles(haystack, needles) }
#export_name("pemPlanPageFocusScroll")
pub fn page_editor_models__plan_page_focus_scroll(alignStart : Bool, kindIsHeading : Bool, containerTop : Double, containerHeight : Double, elementTop : Double, elementHeight : Double, scrollTop : Double, scrollHeight : Double, clientHeight : Double) -> @page_editor_models.FocusScrollPlan { @page_editor_models.plan_page_focus_scroll(alignStart, kindIsHeading, containerTop, containerHeight, elementTop, elementHeight, scrollTop, scrollHeight, clientHeight) }
#export_name("pemDecodeUnverifiedJwtClaims")
pub fn page_editor_models__decode_unverified_jwt_claims(token : String) -> @page_editor_models.JwtClaims? { @page_editor_models.decode_unverified_jwt_claims(token) }
#export_name("pemJwtSubjectAndExp")
pub fn page_editor_models__jwt_subject_and_exp(token : String) -> @page_editor_models.JwtSubjectExp? { @page_editor_models.jwt_subject_and_exp(token) }
#export_name("pemSameSubjectReplacementJwt")
pub fn page_editor_models__same_subject_replacement_jwt(callerToken : String, candidateToken : String?, hasNow : Bool, nowSeconds : Double, requireStrictlyLaterExp : Bool) -> String? { @page_editor_models.same_subject_replacement_jwt(callerToken, candidateToken, hasNow, nowSeconds, requireStrictlyLaterExp) }
#export_name("pemIsTransientAuthStatus")
pub fn page_editor_models__is_transient_auth_status(status : Int?) -> Bool { @page_editor_models.is_transient_auth_status(status) }
#export_name("pemJwtExpiresAtSeconds")
pub fn page_editor_models__jwt_expires_at_seconds(token : String) -> @page_editor_models.JwtExpiresAt? { @page_editor_models.jwt_expires_at_seconds_result(token) }
#export_name("pemAccessTokenNeedsRefresh")
pub fn page_editor_models__access_token_needs_refresh(token : String, nowSeconds : Double, refreshMarginSeconds : Double) -> Bool { @page_editor_models.access_token_needs_refresh(token, nowSeconds, refreshMarginSeconds) }
#export_name("pemShouldRefreshAuthSessionState")
pub fn page_editor_models__should_refresh_auth_session_state(loading : Bool, hasSession : Bool, hasUser : Bool, hasAccessToken : Bool, hasExpiresAt : Bool, expiresAt : Double, nowSeconds : Double, refreshMarginSeconds : Double) -> Bool { @page_editor_models.should_refresh_auth_session_state(loading, hasSession, hasUser, hasAccessToken, hasExpiresAt, expiresAt, nowSeconds, refreshMarginSeconds) }
#export_name("pemIsTransientNetworkSessionError")
pub fn page_editor_models__is_transient_network_session_error(name : String?, message : String?) -> Bool { @page_editor_models.is_transient_network_session_error(name, message) }
#export_name("pemShouldApplySessionRead")
pub fn page_editor_models__should_apply_session_read(currentTruthy : Bool, nextTruthy : Bool) -> Bool { @page_editor_models.should_apply_session_read(currentTruthy, nextTruthy) }
#export_name("pemTimelineEntranceProgress")
pub fn page_editor_models__timeline_entrance_progress(time : Double) -> Double { @page_editor_models.timeline_entrance_progress(time) }
#export_name("pemTimelineEntranceKeyframes")
pub fn page_editor_models__timeline_entrance_keyframes(duration : Double) -> FixedArray[@page_editor_models.EntranceKeyframe] { @page_editor_models.timeline_entrance_keyframes(duration) }
#export_name("pemTimelineSpringAt")
pub fn page_editor_models__timeline_spring_at(from : Double, velocity : Double, elapsed : Double) -> @page_editor_models.RiseState { @page_editor_models.timeline_spring_at(from, velocity, elapsed) }
#export_name("pemTimelineRiseWay")
pub fn page_editor_models__timeline_rise_way(from : Double, velocity : Double) -> @page_editor_models.RiseWay { @page_editor_models.timeline_rise_way(from, velocity) }
#export_name("pemTimelineRiseWayLasting")
pub fn page_editor_models__timeline_rise_way_lasting(way : @page_editor_models.RiseWay, duration : Double) -> @page_editor_models.RiseWay { @page_editor_models.timeline_rise_way_lasting(way, duration) }
#export_name("pemTimelineRiseAt")
pub fn page_editor_models__timeline_rise_at(way : @page_editor_models.RiseWay, elapsed : Double) -> @page_editor_models.RiseState { @page_editor_models.timeline_rise_at(way, elapsed) }
#export_name("pemIsStaleBuild")
pub fn page_editor_models__is_stale_build(errorName : String, message : String, isTypeError : Bool, stack : String) -> Bool { @page_editor_models.is_stale_build(errorName, message, isTypeError, stack) }
#export_name("pemIsBrowserNoticeMessage")
pub fn page_editor_models__is_browser_notice_message(message : String) -> Bool { @page_editor_models.is_browser_notice_message(message) }
#export_name("pemIsSignedInAppRoutePath")
pub fn page_editor_models__is_signed_in_app_route_path(path : String) -> Bool { @page_editor_models.is_signed_in_app_route_path(path) }
#export_name("pemIsAppShellRouteLocation")
pub fn page_editor_models__is_app_shell_route_location(location : String) -> Bool { @page_editor_models.is_app_shell_route_location(location) }
#export_name("pemSanitizeScriptFilename")
pub fn page_editor_models__sanitize_script_filename(hasFilename : Bool, filename : String) -> String? { @page_editor_models.sanitize_script_filename(hasFilename, filename) }
#export_name("pemClassifyOnboardingDevice")
pub fn page_editor_models__classify_onboarding_device(hasBridge : Bool, bridgeClient : String, bridgePlatform : String, platform : String, userAgent : String, maxTouchPoints : Int, narrowViewport : Bool, coarsePointer : Bool) -> String { @page_editor_models.classify_onboarding_device(hasBridge, bridgeClient, bridgePlatform, platform, userAgent, maxTouchPoints, narrowViewport, coarsePointer) }
#export_name("pemParseChannelRevision")
pub fn page_editor_models__parse_channel_revision(protocolVersionOk : Bool, hasRevision : Bool, revision : Double) -> @page_editor_models.ChannelRevisionValue? { @page_editor_models.parse_channel_revision(protocolVersionOk, hasRevision, revision) }
#export_name("pemChooseIncomingAuthority")
pub fn page_editor_models__choose_incoming_authority(priorValid : Bool, priorRev : Double, incomingValid : Bool, incomingRev : Double) -> Bool { @page_editor_models.choose_incoming_authority(priorValid, priorRev, incomingValid, incomingRev) }
#export_name("pemIsPeerChannelSnapshotStale")
pub fn page_editor_models__is_peer_channel_snapshot_stale(priorValid : Bool, priorRev : Double, incomingValid : Bool, incomingRev : Double, priorHead : Double, incomingHead : Double) -> Bool { @page_editor_models.is_peer_channel_snapshot_stale(priorValid, priorRev, incomingValid, incomingRev, priorHead, incomingHead) }
#export_name("pemLocalizedSitePath")
pub fn page_editor_models__localized_site_path(locale : String, basePath : String) -> String { @page_editor_models.localized_site_path(locale, basePath) }
#export_name("pemMayStartCommand")
pub fn page_editor_models__may_start_command(body : String) -> Bool { @page_editor_models.may_start_command(body) }
#export_name("pemCanAutoReloadStaleBuild")
pub fn page_editor_models__can_auto_reload_stale_build(hasPrevious : Bool, previousBuildId : String, previousAt : Double, buildId : String, now : Double, cooldownMs : Double) -> Bool { @page_editor_models.can_auto_reload_stale_build(hasPrevious, previousBuildId, previousAt, buildId, now, cooldownMs) }
