#export_name("hasReuseSugarSuffix")
pub fn authority_mentions__has_reuse_sugar_suffix(text : String) -> Bool { @authority_mentions.has_reuse_sugar_suffix(text) }
#export_name("launchReusePolicy")
pub fn authority_mentions__launch_reuse_policy(reuse : String) -> String? { @authority_mentions.launch_reuse_policy(reuse) }
#export_name("machineLaunchTagValue")
pub fn authority_mentions__machine_launch_tag_value(machine_id : String) -> String { @authority_mentions.machine_launch_tag_value(machine_id) }
#export_name("machineMentionValue")
pub fn authority_mentions__machine_mention_value(machine_id : String, machine_name : String) -> String { @authority_mentions.machine_mention_value(machine_id, machine_name) }
#export_name("machineTagSelects")
pub fn authority_mentions__machine_tag_selects(tag : String, machine_id : String, has_name : Bool, machine_name : String) -> Bool { @authority_mentions.machine_tag_selects(tag, machine_id, has_name, machine_name) }
#export_name("quoteConditionValue")
pub fn authority_mentions__quote_condition_value(value : String) -> String { @authority_mentions.quote_condition_value(value) }
#export_name("decodeConditionValue")
pub fn authority_mentions__decode_condition_value(source : String) -> String { @authority_mentions.decode_condition_value(source) }
#export_name("isConditionSummonText")
pub fn authority_mentions__is_condition_summon_text(text : String) -> Bool { @authority_mentions.is_condition_summon_text(text) }
#export_name("autoLaunchSummonPrefixLen")
pub fn authority_mentions__auto_launch_summon_prefix_len(text : String) -> Int32 { @authority_mentions.auto_launch_summon_prefix_len(text) }
#export_name("checkTrailingConditionError")
pub fn authority_mentions__check_trailing_condition_error(slice : String) -> String? { @authority_mentions.check_trailing_condition_error(slice) }
#export_name("validateAutoLaunchTagsJson")
pub fn authority_mentions__validate_auto_launch_tags_json(tags_json : String, has_resolved_harness : Bool, resolved_harness : String) -> @authority_mentions.TagValidationResultMbt { @authority_mentions.validate_auto_launch_tags_json(tags_json, has_resolved_harness, resolved_harness) }
#export_name("parseAutoLaunchTagsJson")
pub fn authority_mentions__parse_auto_launch_tags_json(raw_envelope : String, has_resolved_harness : Bool, resolved_harness : String) -> @authority_mentions.TagValidationResultMbt { @authority_mentions.parse_auto_launch_tags_json(raw_envelope, has_resolved_harness, resolved_harness) }
#export_name("assignConditionFieldJson")
pub fn authority_mentions__assign_condition_field_json(raw_key : String, raw_value : String, tags_json : String) -> @authority_mentions.AssignConditionResultMbt { @authority_mentions.assign_condition_field_json(raw_key, raw_value, tags_json) }
#export_name("formatAutoLaunchMentionJson")
pub fn authority_mentions__format_auto_launch_mention_json(tags_json : String, direct_harness_id : String) -> String { @authority_mentions.format_auto_launch_mention_json(tags_json, direct_harness_id) }
#export_name("formatHandoffMentionJson")
pub fn authority_mentions__format_handoff_mention_json(source_address : String, tags_json : String, direct_harness_id : String, has_harness_tag : Bool, condition_first : Bool) -> String { @authority_mentions.format_handoff_mention_json(source_address, tags_json, direct_harness_id, has_harness_tag, condition_first) }
#export_name("agentInvocationTailLength")
pub fn authority_mentions__agent_invocation_tail_length(tail : String) -> Int32 { @authority_mentions.agent_invocation_tail_length(tail) }
#export_name("isAbsoluteLocalPath")
pub fn authority_mentions__is_absolute_local_path(value : String) -> Bool { @authority_mentions.is_absolute_local_path(value) }
#export_name("repoSummonReference")
pub fn authority_mentions__repo_summon_reference(value : String) -> String? { @authority_mentions.repo_summon_reference(value) }
#export_name("githubRepositoryReference")
pub fn authority_mentions__github_repository_reference(value : String) -> @authority_mentions.GitHubRepoRefMbt? { @authority_mentions.github_repository_reference(value) }
#export_name("isAgentName")
pub fn authority_mentions__is_agent_name(value : String) -> Bool { @authority_mentions.is_agent_name(value) }
#export_name("isHandoffSuccessorName")
pub fn authority_mentions__is_handoff_successor_name(value : String) -> Bool { @authority_mentions.is_handoff_successor_name(value) }
#export_name("isAutoHandoffSuccessor")
pub fn authority_mentions__is_auto_handoff_successor(value : String) -> Bool { @authority_mentions.is_auto_handoff_successor(value) }
#export_name("parseHandoffInstanceTarget")
pub fn authority_mentions__parse_handoff_instance_target(raw : String) -> @authority_mentions.ParsedHandoffInstanceMentionMbt? { @authority_mentions.parse_handoff_instance_target(raw) }
#export_name("encodeUriComponent")
pub fn authority_mentions__encode_uri_component(input : String) -> String { @authority_mentions.encode_uri_component(input) }
#export_name("encodeFormComponent")
pub fn authority_mentions__encode_form_component(input : String) -> String { @authority_mentions.encode_form_component(input) }
#export_name("expandRouteTemplate")
pub fn authority_mentions__expand_route_template(prefix : String, template : String, args : FixedArray[String]) -> String { @authority_mentions.expand_route_template(prefix, template, args) }
#export_name("buildCompletionRoute")
pub fn authority_mentions__build_completion_route(api : String, space_id : String, provider_id : String, source : String, channel_id : String, parent : String) -> String { @authority_mentions.build_completion_route(api, space_id, provider_id, source, channel_id, parent) }
#export_name("buildGithubAppInstallRoute")
pub fn authority_mentions__build_github_app_install_route(api : String, space_id : String, mode : String, installation_id : String) -> String { @authority_mentions.build_github_app_install_route(api, space_id, mode, installation_id) }
#export_name("buildSpaceAppConnectionsRoute")
pub fn authority_mentions__build_space_app_connections_route(api : String, space_id : String, channel_id : String) -> String { @authority_mentions.build_space_app_connections_route(api, space_id, channel_id) }
#export_name("buildWebProxyAgentInstanceRoute")
pub fn authority_mentions__build_web_proxy_agent_instance_route(space_id : String, channel_id : String, instance_id : String) -> String { @authority_mentions.build_web_proxy_agent_instance_route(space_id, channel_id, instance_id) }
#export_name("defaultHubUrl")
pub fn authority_mentions__default_hub_url() -> String { @authority_mentions.default_hub_url() }
#export_name("appSignInFinishPath")
pub fn authority_mentions__app_sign_in_finish_path() -> String { @authority_mentions.app_sign_in_finish_path() }
#export_name("normalizeHubUrl")
pub fn authority_mentions__normalize_hub_url(input : String) -> String { @authority_mentions.normalize_hub_url(input) }
#export_name("deriveHumanConnectionUrlFast")
pub fn authority_mentions__derive_human_connection_url_fast(hub_url : String) -> String? { @authority_mentions.derive_human_connection_url_fast(hub_url) }
#export_name("withRouteFast")
pub fn authority_mentions__with_route_fast(base_url : String, route : String) -> String? { @authority_mentions.with_route_fast(base_url, route) }
#export_name("clientDefectAction")
pub fn authority_mentions__client_defect_action(value : String) -> String? { @authority_mentions.client_defect_action(value) }
#export_name("parseClientDefectReportJson")
pub fn authority_mentions__parse_client_defect_report_json(raw : String) -> @authority_mentions.ClientDefectReportMbt? { @authority_mentions.parse_client_defect_report_json(raw) }
#export_name("hubTransportRoutes")
pub fn authority_mentions__hub_transport_routes() -> FixedArray[@authority_mentions.HubTransportRouteEntry] { @authority_mentions.hub_transport_routes() }
#export_name("webProxyHubPath")
pub fn authority_mentions__web_proxy_hub_path(url : String) -> String? { @authority_mentions.web_proxy_hub_path(url) }
#export_name("matchesHubTransportSegment")
pub fn authority_mentions__matches_hub_transport_segment(segment : String, actual : String) -> Bool { @authority_mentions.matches_hub_transport_segment(segment, actual) }
#export_name("hubTransport")
pub fn authority_mentions__hub_transport(http_method : String, pathname : String) -> String? { @authority_mentions.hub_transport(http_method, pathname) }
#export_name("isEdgeHubRouteAllowed")
pub fn authority_mentions__is_edge_hub_route_allowed(http_method : String, pathname : String) -> Bool { @authority_mentions.is_edge_hub_route_allowed(http_method, pathname) }
#export_name("directHubMethods")
pub fn authority_mentions__direct_hub_methods(pathname : String) -> FixedArray[String] { @authority_mentions.direct_hub_methods(pathname) }
#export_name("parseLaunchParameterEvidenceJson")
pub fn authority_mentions__parse_launch_parameter_evidence_json(raw : String) -> String? { @authority_mentions.parse_launch_parameter_evidence_json(raw) }
