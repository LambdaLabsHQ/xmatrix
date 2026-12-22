///| Pure NodeView state & DOM-diff planning engine for `apps/web/src/components/dashboard/live-block-node-views.ts`.

///|
pub fn lbnv_attachment_id_from_src(src : String, is_channel_hash : Bool) -> String {
  if is_channel_hash {
    return src
  }
  if !ce_starts_with(src, "attachment:") {
    return ""
  }
  let rest = src.unsafe_substring(start=11, end=src.length())
  if rest.length() == 0 {
    return ""
  }
  for i = 0; i < rest.length(); i = i + 1 {
    let cu = rest.code_unit_at(i).to_int()
    if ce_is_space_cu(cu) || cu == 40 || cu == 41 {
      return ""
    }
  }
  rest
}

///|
pub fn lbnv_normalize_code_language(raw_info : String) -> String {
  let trimmed = ce_trim(raw_info)
  let n = trimmed.length()
  let mut i = 0
  while i < n {
    let cu = trimmed.code_unit_at(i).to_int()
    let ok = (cu >= 65 && cu <= 90) ||
      (cu >= 97 && cu <= 122) ||
      (cu >= 48 && cu <= 57) ||
      cu == 95 ||
      cu == 43 ||
      cu == 45
    if ok {
      i += 1
    } else {
      break
    }
  }
  if i == 0 { "" } else { trimmed.unsafe_substring(start=0, end=i) }
}

///|
pub fn lbnv_is_attachment_picture_row(node_type : String, child_kinds : FixedArray[String]) -> Bool {
  if node_type != "paragraph" || child_kinds.length() == 0 {
    return false
  }
  let mut pictures = 0
  for i = 0; i < child_kinds.length(); i = i + 1 {
    let k = child_kinds[i]
    if k == "attachment_image" {
      pictures += 1
    } else if k == "hard_break" || k == "blank_text" {
      continue
    } else {
      return false
    }
  }
  pictures > 0
}

///|
/// Plans portal/frame/surface/progress/remove DOM diffs for `LiveBlockImageNodeView.render()`.
pub fn lbnv_plan_image_render(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let raw_src = ce_str(m, "rawSrc", "")
  let raw_alt = ce_str(m, "rawAlt", "")
  let ref_id = ce_str(m, "refId", "")
  let is_attachment = ref_id.length() > 0
  let has_portals = ce_bool(m, "hasPortals", false)
  let can_portal_att = ce_bool(m, "canRenderViaPortal", false)
  let can_portal_md = ce_bool(m, "canRenderMarkdownViaPortal", false)
  let prev_portal_key = ce_str(m, "portalKey", "")

  let out : Map[String, Json] = Map([])
  if is_attachment && has_portals && can_portal_att {
    let pkey = "attachment:" + ref_id
    out.set("mode", Json::string("portal_attachment"))
    out.set("portalKey", Json::string(pkey))
    out.set("resetBody", Json::boolean(prev_portal_key.length() == 0))
    out.set("mountPortal", Json::boolean(prev_portal_key != pkey))
    out.set("testId", Json::string("live-block-portal-attachment"))
    return Json::object(out).stringify()
  }
  if !is_attachment && has_portals && can_portal_md {
    let pkey = "markdown_image:" + raw_src + "\u0000" + raw_alt
    out.set("mode", Json::string("portal_markdown"))
    out.set("portalKey", Json::string(pkey))
    out.set("resetBody", Json::boolean(prev_portal_key.length() == 0))
    out.set("mountPortal", Json::boolean(prev_portal_key != pkey))
    out.set("testId", Json::string("live-block-portal-markdown-image"))
    return Json::object(out).stringify()
  }

  let unmount_portal = prev_portal_key.length() > 0
  let is_video = ce_bool(m, "isVideo", false)
  let layout_mode = ce_str(m, "layoutMode", "natural")
  let surface_state = ce_str(m, "surfaceState", "fallback_label")
  let effective_url = ce_str(m, "effectiveUrl", "")
  let resolved_name = ce_str(m, "resolvedName", "")
  let label = if resolved_name.length() > 0 {
    resolved_name
  } else if raw_alt.length() > 0 {
    raw_alt
  } else if is_video {
    "video"
  } else {
    "image"
  }
  let has_progress = ce_bool(m, "hasProgress", false)
  let removable = ce_bool(m, "removable", false)
  let last_frame = ce_str(m, "lastFrame", "")
  let frame_changed = last_frame != layout_mode
  let eff_last_surface = if frame_changed { "" } else { ce_str(m, "lastSurfaceState", "") }
  let eff_last_url = if frame_changed { "" } else { ce_str(m, "lastUrl", "") }
  let eff_has_media = if frame_changed { false } else { ce_bool(m, "hasMediaEl", false) }
  let eff_has_dl = if frame_changed { false } else { ce_bool(m, "hasDownloadRefs", false) }
  let media_is_video = ce_bool(m, "mediaIsVideo", false)
  let last_fallback = ce_str(m, "lastFallbackText", "")

  let test_id = if is_video && has_progress {
    "live-block-upload-placeholder"
  } else if is_video {
    "live-block-inline-video"
  } else {
    "live-block-inline-image"
  }

  let surface_action = if surface_state == "media" && effective_url.length() > 0 {
    let needs_mount = !eff_has_media || eff_last_surface != "media" || eff_last_url != effective_url || media_is_video != is_video
    if needs_mount {
      if is_video { "mount_video" } else { "mount_image" }
    } else if is_video {
      "update_video"
    } else {
      "update_image"
    }
  } else if surface_state == "download_progress" {
    if eff_last_surface != "download_progress" || !eff_has_dl {
      "mount_download"
    } else {
      "update_download"
    }
  } else if surface_state == "unavailable" {
    if eff_last_surface != "unavailable" { "mount_unavailable" } else { "keep" }
  } else if surface_state == "loading_skeleton" {
    if eff_last_surface != "loading_skeleton" { "mount_skeleton" } else { "keep" }
  } else if eff_last_surface != "fallback_label" || last_fallback != label {
    "mount_fallback"
  } else {
    "keep"
  }

  let pct = ce_clamp(ce_num(m, "progressPct", 0.0).round(), 0.0, 100.0)
  let measured = ce_bool(m, "progressMeasured", false)
  let ring_circ = 2.0 * 3.141592653589793 * 15.0
  let dash_offset = ring_circ * (1.0 - (if measured { pct } else { 25.0 }) / 100.0)
  let bar_width = if measured { pct } else { 15.0 }

  let has_remove_btn = ce_bool(m, "hasRemoveBtn", false)
  let last_removable = ce_bool(m, "lastRemovable", false)
  let remove_action = if removable && (!has_remove_btn || !last_removable) {
    "mount"
  } else if !removable && has_remove_btn {
    "remove"
  } else if has_remove_btn {
    "update_label"
  } else {
    "none"
  }

  out.set("mode", Json::string("inline"))
  out.set("unmountPortal", Json::boolean(unmount_portal))
  out.set("frameChanged", Json::boolean(frame_changed))
  out.set("testId", Json::string(test_id))
  out.set("label", Json::string(label))
  out.set("surfaceAction", Json::string(surface_action))
  out.set("pct", Json::number(pct))
  out.set("dashOffset", Json::number(dash_offset))
  out.set("barWidth", Json::number(bar_width))
  out.set("removeAction", Json::string(remove_action))
  Json::object(out).stringify()
}

///|
/// Plans code-block presentation state (mermaid vs source, error banner, collapse/fade/expand) for `LiveBlockCodeBlockNodeView`.
pub fn lbnv_plan_code_block_sync(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let is_mermaid = ce_bool(m, "isMermaid", false)
  let normalized_mermaid = ce_str(m, "normalizedMermaid", "")
  let show_mermaid_source = ce_bool(m, "showMermaidSource", false)
  let mermaid_error = ce_str(m, "mermaidError", "")
  let last_rendered = ce_str(m, "lastRenderedMermaidSource", "")
  let line_count = ce_int(m, "lineCount", 0)
  let threshold = ce_int(m, "longThreshold", 20)
  let should_collapse = ce_bool(m, "shouldCollapseLong", false)

  let effective_show_source = !is_mermaid || show_mermaid_source || normalized_mermaid.length() == 0
  let has_err = mermaid_error.length() > 0
  let showing_diagram = is_mermaid && !effective_show_source && !has_err
  let start_render = is_mermaid && !effective_show_source && last_rendered != normalized_mermaid
  let canvas_hidden = effective_show_source || has_err
  let error_hidden = effective_show_source || !has_err
  let body_hidden = is_mermaid && !effective_show_source && !has_err

  let is_collapsible_long = !showing_diagram && line_count > threshold
  let is_collapsed_long = !showing_diagram && should_collapse

  let out : Map[String, Json] = Map([])
  out.set("headerShowMermaidSource", Json::boolean(effective_show_source || has_err))
  out.set("startMermaidRender", Json::boolean(start_render))
  out.set("canvasHidden", Json::boolean(canvas_hidden))
  out.set("errorHidden", Json::boolean(error_hidden))
  out.set("bodyHidden", Json::boolean(body_hidden))
  out.set("isCollapsibleLong", Json::boolean(is_collapsible_long))
  out.set("isCollapsedLong", Json::boolean(is_collapsed_long))
  Json::object(out).stringify()
}
