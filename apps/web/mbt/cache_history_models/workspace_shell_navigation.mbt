///| Pure route parsing, view classification, mobile back state, browser path
/// write planning, and pending navigation TTL checks for `workspace-shell-navigation.ts`.

///|
pub(all) struct MbtMobileBackState {
  conversationOverPage : Bool
  pageOpen : Bool
  composingOpen : Bool
  conversationOpen : Bool
  showBack : Bool
}

///|
pub(all) struct MbtAppRouteInfo {
  spaceKey : String?
  channelKey : String?
  legacyChannelId : String?
  conversationKey : String?
  view : String
}

///|
#export_name("wsnMobileBackState")
pub fn wsn_mobile_back_state(
  view : String,
  channel : Bool,
  page : Bool,
  composing : Bool,
  conversation_over_page_in : Bool,
) -> MbtMobileBackState {
  let conversation_over_page = view == "pages" && channel && conversation_over_page_in
  let page_open = view == "pages" && page && !conversation_over_page
  let composing_open = view == "messages" && composing
  let conversation_open = (view == "messages" || conversation_over_page) && channel
  {
    conversationOverPage: conversation_over_page,
    pageOpen: page_open,
    composingOpen: composing_open,
    conversationOpen: conversation_open,
    showBack: conversation_open || page_open || composing_open,
  }
}

///|
#export_name("wsnIsFleetView")
pub fn wsn_is_fleet_view(view : String) -> Bool {
  view == "status" || view == "agents" || view == "machines" || view == "local"
}

///|
#export_name("wsnDockTabOf")
pub fn wsn_dock_tab_of(view : String) -> String {
  if view == "pages" || view == "messages" {
    view
  } else if wsn_is_fleet_view(view) {
    "status"
  } else {
    "more"
  }
}

///|
#export_name("wsnIsAppView")
pub fn wsn_is_app_view(value : String) -> Bool {
  match value {
    "pages"
    | "messages"
    | "local"
    | "machines"
    | "status"
    | "agents"
    | "apps"
    | "import"
    | "activity"
    | "team"
    | "profile"
    | "settings"
    | "admin"
    | "more" => true
    _ => false
  }
}

///|
#export_name("wsnViewForRouteSegment")
pub fn wsn_view_for_route_segment(value : String) -> String? {
  if value.length() == 0 {
    return None
  }
  match value {
    "direct" | "flow" => Some("messages")
    "memory" | "automation" => Some("pages")
    "roles" => Some("agents")
    _ => if wsn_is_app_view(value) { Some(value) } else { None }
  }
}

///|
#export_name("wsnConversationViewOpen")
pub fn wsn_conversation_view_open(view : String) -> Bool {
  view == "messages" || view == "pages"
}

///|
#export_name("wsnAppRouteInfo")
pub fn wsn_app_route_info(
  decoded_segments : FixedArray[String],
  legacy_channel_id_raw : String,
  query_view : String,
  query_conversation_id_raw : String,
) -> MbtAppRouteInfo {
  let legacy_trimmed = trim_str(legacy_channel_id_raw)
  let legacy_channel_id : String? = if legacy_trimmed.length() > 0 {
    Some(legacy_trimmed)
  } else {
    None
  }
  let fallback_view = wsn_view_for_route_segment(query_view).unwrap_or("messages")
  if decoded_segments.length() == 0 || decoded_segments[0] != "app" {
    return {
      spaceKey: None,
      channelKey: None,
      legacyChannelId: legacy_channel_id,
      conversationKey: None,
      view: fallback_view,
    }
  }
  let top_level_view = if decoded_segments.length() == 2 {
    wsn_view_for_route_segment(decoded_segments[1])
  } else {
    None
  }
  let space_key : String? = match top_level_view {
    Some(_) => None
    None =>
      if decoded_segments.length() >= 2 && decoded_segments[1].length() > 0 {
        Some(decoded_segments[1])
      } else {
        None
      }
  }
  let app_child = if decoded_segments.length() >= 3 { decoded_segments[2] } else { "" }
  let channel_key : String? = if (app_child == "channels" || app_child == "c") &&
    decoded_segments.length() >= 4 &&
    decoded_segments[3].length() > 0 {
    Some(decoded_segments[3])
  } else {
    None
  }
  let segment_view = wsn_view_for_route_segment(app_child)
  let view = if channel_key is Some(_) || legacy_channel_id is Some(_) {
    "messages"
  } else {
    match top_level_view {
      Some(v) => v
      None =>
        match segment_view {
          Some(v) => v
          None => if decoded_segments.length() == 2 { "messages" } else { fallback_view }
        }
    }
  }
  let conv_trimmed = trim_str(query_conversation_id_raw)
  let conversation_key : String? = if view == "pages" && conv_trimmed.length() > 0 {
    Some(conv_trimmed)
  } else {
    None
  }
  {
    spaceKey: space_key,
    channelKey: channel_key,
    legacyChannelId: legacy_channel_id,
    conversationKey: conversation_key,
    view,
  }
}

///|
#export_name("wsnAppViewPath")
pub fn wsn_app_view_path(
  view : String,
  has_channel : Bool,
  channel_space_path : String,
  channel_path : String,
  has_route_space : Bool,
  route_space_path : String,
) -> String {
  let space_path = if view == "messages" && has_channel {
    channel_space_path
  } else if has_route_space {
    route_space_path
  } else if has_channel {
    channel_space_path
  } else {
    "/app"
  }
  if view == "messages" {
    if has_channel {
      return channel_path
    }
    return if has_route_space { "\{space_path}/channels" } else { space_path }
  }
  "\{space_path}/\{view}"
}

///|
#export_name("wsnPathnameOnly")
pub fn wsn_pathname_only(path : String) -> String {
  let len = path.length()
  let mut end = len
  for i = 0; i < len; i = i + 1 {
    let c = path.code_unit_at(i)
    if c == 63 || c == 35 {
      end = i
      break
    }
  }
  if end == 0 { "/" } else { path.unsafe_substring(start=0, end~) }
}

///|
#export_name("wsnPlanBrowserPathPush")
pub fn wsn_plan_browser_path_push(
  current_return_path : String,
  current_location : String,
  next_path : String,
  is_phone : Bool,
) -> String {
  if current_return_path == next_path {
    return "noop"
  }
  if !next_path.contains("#") && current_location == next_path {
    return "noop"
  }
  if is_phone { "replace" } else { "push" }
}

///|
#export_name("wsnPlanPendingNavStatus")
pub fn wsn_plan_pending_nav_status(
  now : Double,
  requested_at : Double,
  ttl_ms : Double,
  channel_present : Bool,
) -> String {
  if now - requested_at > ttl_ms {
    return "expired"
  }
  if channel_present {
    return "ready"
  }
  "wait"
}
