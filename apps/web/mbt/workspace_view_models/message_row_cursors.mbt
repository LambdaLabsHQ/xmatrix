///| Collaborative cursor, baseline, and selection resolution ViewModels for
///| `workspace-message-row.tsx`.

///|
pub(all) struct WvmRowCursorDescriptor {
  sourceIndex : Int
  actorKind : String
  actorId : String
  color : String
  label : String
  verbText : String?
  liveInstanceId : String?
  showCaret : Bool
  hasClampedChar : Bool
  clampedStart : Int
  clampedEnd : Int
  hasSelection : Bool
  selectionStart : Int
  selectionEnd : Int
}

///|
pub(all) struct WvmCursorBaselineInput {
  recalled : Bool
  editing : Bool
  includeInEditingSurface : Bool
  hasCardBody : Bool
  writing : Bool
  displayBody : String
  senderKind : String
  senderId : String?
  author : String
  writingUserColor : String
  hasPrevious : Bool
  previousActive : Bool
  previousBody : String
  hasRemoteDraft : Bool
  remoteActorId : String
  remoteColor : String
  remoteLabel : String
  hasRemoteCaret : Bool
  remoteCaretOffset : Int
  hasRemoteSelection : Bool
  remoteSelectionStart : Int
  remoteSelectionEnd : Int
  workingCursor : WvmRowCursorDescriptor?
}

///|
pub(all) struct WvmActiveInlineCursor {
  sourceKind : String
  actorId : String
  color : String
  actorKind : String
  label : String
  statusText : String?
  liveInstanceId : String?
  hasCaretOffset : Bool
  caretOffset : Int
  hasSelection : Bool
  selectionStart : Int
  selectionEnd : Int
}

///|
pub(all) struct WvmCursorBaselinePlan {
  suppressed : Bool
  baselineActive : Bool
  baselineBody : String
  needInkRange : Bool
  activeCursor : WvmActiveInlineCursor?
}

///|
#export_name("wvmPlanCursorBaseline")
pub fn wvm_plan_cursor_baseline(
  input : WvmCursorBaselineInput,
) -> WvmCursorBaselinePlan {
  let suppressed = input.recalled ||
    (input.editing && !input.includeInEditingSurface) ||
    input.hasCardBody
  let active_cursor : WvmActiveInlineCursor? = if suppressed {
    None
  } else if input.hasRemoteDraft {
    let has_sel = input.hasRemoteSelection &&
      input.remoteSelectionStart < input.remoteSelectionEnd
    Some({
      sourceKind: "remote",
      actorId: input.remoteActorId,
      color: input.remoteColor,
      actorKind: "user",
      label: input.remoteLabel,
      statusText: Some("正在改"),
      liveInstanceId: None,
      hasCaretOffset: input.hasRemoteCaret,
      caretOffset: input.remoteCaretOffset,
      hasSelection: has_sel,
      selectionStart: input.remoteSelectionStart,
      selectionEnd: input.remoteSelectionEnd,
    })
  } else {
    match input.workingCursor {
      Some(wc) if wc.showCaret =>
        Some({
          sourceKind: "working",
          actorId: wc.actorId,
          color: wc.color,
          actorKind: wc.actorKind,
          label: wc.label,
          statusText: wc.verbText,
          liveInstanceId: wc.liveInstanceId,
          hasCaretOffset: wc.hasClampedChar,
          caretOffset: wc.clampedEnd,
          hasSelection: wc.hasSelection,
          selectionStart: wc.selectionStart,
          selectionEnd: wc.selectionEnd,
        })
      _ =>
        if input.writing && input.senderKind != "agent" {
          let actor_id = match input.senderId {
            Some(sid) => sid
            None => input.author
          }
          Some({
            sourceKind: "writing",
            actorId: actor_id,
            color: input.writingUserColor,
            actorKind: "user",
            label: input.author,
            statusText: Some("正在写"),
            liveInstanceId: None,
            hasCaretOffset: false,
            caretOffset: 0,
            hasSelection: false,
            selectionStart: 0,
            selectionEnd: 0,
          })
        } else {
          None
        }
    }
  }
  let idle_body = if input.writing { "" } else { input.displayBody }
  let (baseline_active, baseline_body) = match active_cursor {
    Some(_) => {
      let body = if input.writing && !(input.hasPrevious && input.previousActive) {
        ""
      } else if input.hasPrevious {
        input.previousBody
      } else {
        idle_body
      }
      (true, body)
    }
    None => (false, idle_body)
  }
  let need_ink = match active_cursor {
    Some(_) => !input.writing
    None => false
  }
  {
    suppressed,
    baselineActive: baseline_active,
    baselineBody: baseline_body,
    needInkRange: need_ink,
    activeCursor: active_cursor,
  }
}

///|
pub(all) struct WvmResolvedCursorNode {
  sourceKind : String
  sourceIndex : Int
  actorKey : String
  blockId : String
  color : String
  actorKind : String
  actorId : String
  label : String
  statusText : String?
  liveInstanceId : String?
  live : Bool
  parked : Bool
  streaming : Bool
  typing : Bool
  statusAriaLabel : String?
  hasEditOffsets : Bool
  editStartOffset : Int
  editEndOffset : Int
  hasSelection : Bool
  selectionStart : Int
  selectionEnd : Int
}

///|
pub(all) struct WvmResolvedCursorTree {
  primary : WvmResolvedCursorNode?
  extras : FixedArray[WvmResolvedCursorNode]
}

///|
pub(all) struct WvmResolveCursorTreeInput {
  suppressed : Bool
  cursorBlockId : String
  displayBodyLength : Int
  writing : Bool
  streamActive : Bool
  advancing : Bool
  activeCursor : WvmActiveInlineCursor?
  hasActiveEditRange : Bool
  activeEditStart : Int
  activeEditEnd : Int
  workingCursor : WvmRowCursorDescriptor?
  extraActiveCursors : FixedArray[WvmRowCursorDescriptor]
  parkedCursors : FixedArray[WvmRowCursorDescriptor]
  hasReadingFocus : Bool
  readingFocusActorId : String
  readingFocusStart : Int
  readingFocusEnd : Int
}

///|
fn wvm_descriptor_to_node(
  cursor : WvmRowCursorDescriptor,
  source_kind : String,
  block_id : String,
  is_live : Bool,
) -> WvmResolvedCursorNode {
  {
    sourceKind: source_kind,
    sourceIndex: cursor.sourceIndex,
    actorKey: cursor.actorKind + ":" + cursor.actorId,
    blockId: block_id,
    color: cursor.color,
    actorKind: cursor.actorKind,
    actorId: cursor.actorId,
    label: cursor.label,
    statusText: cursor.verbText,
    liveInstanceId: if is_live { cursor.liveInstanceId } else { None },
    live: is_live,
    parked: !is_live,
    streaming: false,
    typing: false,
    statusAriaLabel: None,
    hasEditOffsets: cursor.hasClampedChar,
    editStartOffset: cursor.clampedStart,
    editEndOffset: cursor.clampedEnd,
    hasSelection: cursor.hasSelection,
    selectionStart: cursor.selectionStart,
    selectionEnd: cursor.selectionEnd,
  }
}

///|
fn wvm_collect_extra_cursors(
  primary_key : String,
  include_passive : Bool,
  block_id : String,
  passive_working : WvmRowCursorDescriptor?,
  extra_active : FixedArray[WvmRowCursorDescriptor],
  parked : FixedArray[WvmRowCursorDescriptor],
) -> FixedArray[WvmResolvedCursorNode] {
  let seen : Map[String, Bool] = Map([])
  seen.set(primary_key, true)
  let out : Array[WvmResolvedCursorNode] = []
  for i = 0; i < extra_active.length(); i = i + 1 {
    let item = extra_active[i]
    let key = item.actorKind + ":" + item.actorId
    if seen.get(key) is None {
      seen.set(key, true)
      out.push(wvm_descriptor_to_node(item, "extra", block_id, item.showCaret))
    }
  }
  if include_passive {
    match passive_working {
      Some(pw) => {
        let key = pw.actorKind + ":" + pw.actorId
        if seen.get(key) is None {
          seen.set(key, true)
          out.push(wvm_descriptor_to_node(pw, "working", block_id, false))
        }
      }
      None => ()
    }
  }
  for i = 0; i < parked.length(); i = i + 1 {
    let item = parked[i]
    let key = item.actorKind + ":" + item.actorId
    if seen.get(key) is None {
      seen.set(key, true)
      out.push(wvm_descriptor_to_node(item, "parked", block_id, false))
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("wvmResolveCollaborativeCursorTree")
pub fn wvm_resolve_collaborative_cursor_tree(
  input : WvmResolveCursorTreeInput,
) -> WvmResolvedCursorTree {
  if input.suppressed {
    return { primary: None, extras: [] }
  }
  let passive_working : WvmRowCursorDescriptor? = match input.workingCursor {
    Some(wc) if !wc.showCaret => Some(wc)
    _ => None
  }
  match input.activeCursor {
    Some(active) => {
      let primary_key = active.actorKind + ":" + active.actorId
      let extras = wvm_collect_extra_cursors(
        primary_key,
        true,
        input.cursorBlockId,
        passive_working,
        input.extraActiveCursors,
        input.parkedCursors,
      )
      let (has_edit, edit_start, edit_end) = if active.hasCaretOffset {
        (true, active.caretOffset, active.caretOffset)
      } else if input.hasActiveEditRange &&
        input.activeEditEnd < input.displayBodyLength {
        (true, input.activeEditStart, input.activeEditEnd)
      } else {
        (false, 0, 0)
      }
      let primary : WvmResolvedCursorNode = {
        sourceKind: active.sourceKind,
        sourceIndex: 0,
        actorKey: primary_key,
        blockId: input.cursorBlockId,
        color: active.color,
        actorKind: active.actorKind,
        actorId: active.actorId,
        label: active.label,
        statusText: active.statusText,
        liveInstanceId: active.liveInstanceId,
        live: true,
        parked: false,
        streaming: input.writing || input.streamActive || input.advancing,
        typing: input.advancing,
        statusAriaLabel: if input.writing { Some("Writing") } else { None },
        hasEditOffsets: has_edit,
        editStartOffset: edit_start,
        editEndOffset: edit_end,
        hasSelection: active.hasSelection,
        selectionStart: active.selectionStart,
        selectionEnd: active.selectionEnd,
      }
      return { primary: Some(primary), extras }
    }
    None => ()
  }
  match passive_working {
    Some(pw) => {
      let primary_key = pw.actorKind + ":" + pw.actorId
      let extras = wvm_collect_extra_cursors(
        primary_key,
        false,
        input.cursorBlockId,
        None,
        input.extraActiveCursors,
        input.parkedCursors,
      )
      let base = wvm_descriptor_to_node(pw, "working", input.cursorBlockId, false)
      let (has_edit, edit_start, edit_end) = if pw.hasClampedChar {
        (true, pw.clampedStart, pw.clampedEnd)
      } else if input.hasReadingFocus && input.readingFocusActorId == pw.actorId {
        (true, input.readingFocusStart, input.readingFocusEnd)
      } else {
        (base.hasEditOffsets, base.editStartOffset, base.editEndOffset)
      }
      let primary : WvmResolvedCursorNode = {
        ..base,
        hasEditOffsets: has_edit,
        editStartOffset: edit_start,
        editEndOffset: edit_end,
      }
      return { primary: Some(primary), extras }
    }
    None => ()
  }
  if input.parkedCursors.length() > 0 {
    let first = wvm_descriptor_to_node(
      input.parkedCursors[0],
      "parked",
      input.cursorBlockId,
      false,
    )
    let rest : Array[WvmResolvedCursorNode] = []
    for i = 1; i < input.parkedCursors.length(); i = i + 1 {
      rest.push(
        wvm_descriptor_to_node(
          input.parkedCursors[i],
          "parked",
          input.cursorBlockId,
          false,
        ),
      )
    }
    return { primary: Some(first), extras: FixedArray::from_array(rest) }
  }
  { primary: None, extras: [] }
}
