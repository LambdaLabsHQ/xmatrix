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
