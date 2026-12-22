#export_name("tailRoutesSharedCatalog")
pub fn protocol_tail__routes_shared_catalog() -> FixedArray[@protocol_tail.MbtRouteDescriptor] { @protocol_tail.routes_shared_catalog() }
#export_name("tailRoutesHubExtraCatalog")
pub fn protocol_tail__routes_hub_extra_catalog() -> FixedArray[@protocol_tail.MbtRouteDescriptor] { @protocol_tail.routes_hub_extra_catalog() }
#export_name("tailRoutesWebProxyExtraCatalog")
pub fn protocol_tail__routes_web_proxy_extra_catalog() -> FixedArray[@protocol_tail.MbtRouteDescriptor] { @protocol_tail.routes_web_proxy_extra_catalog() }
#export_name("tailRoutesMaterializeStatic")
pub fn protocol_tail__routes_materialize_static(api : String, entry : @protocol_tail.MbtRouteDescriptor) -> String { @protocol_tail.routes_materialize_static(api, entry) }
#export_name("tailRoutesExpandTemplate")
pub fn protocol_tail__routes_expand_template(api : String, template : String, args : FixedArray[String]) -> String { @protocol_tail.routes_expand_template(api, template, args) }
#export_name("tailPageMdParseGitHubFileReference")
pub fn protocol_tail__page_md_parse_github_file_reference(href : String) -> @protocol_tail.MbtTailGitHubFileRef? { @protocol_tail.page_md_parse_github_file_reference(href) }
#export_name("tailPageMdGitHubFileReferenceHref")
pub fn protocol_tail__page_md_github_file_reference_href(repository : String, path : String, ref_name : String?) -> String { @protocol_tail.page_md_github_file_reference_href(repository, path, ref_name) }
#export_name("tailPageMdGitHubFileUrl")
pub fn protocol_tail__page_md_github_file_url(repository : String, path : String, ref_name : String?) -> String { @protocol_tail.page_md_github_file_url(repository, path, ref_name) }
#export_name("tailPageMdGitHubFileFromUrlParts")
pub fn protocol_tail__page_md_github_file_from_url_parts(protocol : String, hostname : String, trimmed_pathname : String) -> @protocol_tail.MbtTailGitHubFileRef? { @protocol_tail.page_md_github_file_from_url_parts(protocol, hostname, trimmed_pathname) }
#export_name("tailPageMdGitHubFileReferences")
pub fn protocol_tail__page_md_github_file_references(markdown : String) -> FixedArray[String] { @protocol_tail.page_md_github_file_references(markdown) }
#export_name("tailPageMdMediaFile")
pub fn protocol_tail__page_md_media_file(file : String, media_types : FixedArray[@protocol_tail.MbtTailKv]) -> @protocol_tail.MbtTailPageMedia? { @protocol_tail.page_md_media_file(file, media_types) }
#export_name("tailPageMdParseSchemeMedia")
pub fn protocol_tail__page_md_parse_scheme_media(src : String, scheme : String, media_types : FixedArray[@protocol_tail.MbtTailKv]) -> @protocol_tail.MbtTailPageMedia? { @protocol_tail.page_md_parse_scheme_media(src, scheme, media_types) }
#export_name("tailPageMdMediaReference")
pub fn protocol_tail__page_md_media_reference(scheme : String, content_hash : String, extension : String?, media_types : FixedArray[@protocol_tail.MbtTailKv]) -> String? { @protocol_tail.page_md_media_reference(scheme, content_hash, extension, media_types) }
#export_name("tailPageMdMediaReferences")
pub fn protocol_tail__page_md_media_references(markdown : String, scheme : String, media_types : FixedArray[@protocol_tail.MbtTailKv]) -> FixedArray[String] { @protocol_tail.page_md_media_references(markdown, scheme, media_types) }
#export_name("tailPageMdParseSchemeFile")
pub fn protocol_tail__page_md_parse_scheme_file(src : String, scheme : String) -> @page_diff_cards.RawPageFileAttachment? { @protocol_tail.page_md_parse_scheme_file(src, scheme) }
#export_name("tailPageMdFileReferences")
pub fn protocol_tail__page_md_file_references(markdown : String, scheme : String) -> FixedArray[String] { @protocol_tail.page_md_file_references(markdown, scheme) }
#export_name("tailPageMdMediaRefId")
pub fn protocol_tail__page_md_media_ref_id(prefix : String, owner_id : String, content_hash : String) -> String { @protocol_tail.page_md_media_ref_id(prefix, owner_id, content_hash) }
#export_name("tailPageMdResolveBlockId")
pub fn protocol_tail__page_md_resolve_block_id(cleaned_fragment : String, is_section : Bool, target_slug : String, target_occurrence : Int32, outline_ids : FixedArray[String], raw_slugs : FixedArray[String], raw_occurrences : FixedArray[Int32], plain_slugs : FixedArray[String], plain_occurrences : FixedArray[Int32], all_block_ids : FixedArray[String]) -> String { @protocol_tail.page_md_resolve_block_id(cleaned_fragment, is_section, target_slug, target_occurrence, outline_ids, raw_slugs, raw_occurrences, plain_slugs, plain_occurrences, all_block_ids) }
#export_name("tailRoutingBuildHarnessLabelEntries")
pub fn protocol_tail__routing_build_harness_label_entries(presets_json : String) -> FixedArray[@collab_routing.MbtHarnessLabelEntry] { @protocol_tail.routing_build_harness_label_entries(presets_json) }
#export_name("tailRoutingVisibleChoiceIndices")
pub fn protocol_tail__routing_visible_choice_indices(rows_json : String) -> FixedArray[Int32] { @protocol_tail.routing_visible_choice_indices(rows_json) }
#export_name("tailRoutingModelCatalogObservationJson")
pub fn protocol_tail__routing_model_catalog_observation_json(cleaned_json : String, has_at : Bool, at_ms : Double, now : Double) -> String? { @protocol_tail.routing_model_catalog_observation_json(cleaned_json, has_at, at_ms, now) }
#export_name("tailRoutingEvaluateWindowlessFallbackJson")
pub fn protocol_tail__routing_evaluate_windowless_fallback_json(has_quota_usages_non_empty : Bool, observed : Double, now : Double, has_allowed : Bool, allowed : Bool, has_balance : Bool, balance_exhausted : Bool, exhausted_unitless : Bool, is_windowless : Bool) -> String? { @protocol_tail.routing_evaluate_windowless_fallback_json(has_quota_usages_non_empty, observed, now, has_allowed, allowed, has_balance, balance_exhausted, exhausted_unitless, is_windowless) }
#export_name("tailRoutingFormatMaxExpiryIso")
pub fn protocol_tail__routing_format_max_expiry_iso(expires_list : FixedArray[Double]) -> String? { @protocol_tail.routing_format_max_expiry_iso(expires_list) }
#export_name("tailRoutingFormatProviderObservationJson")
pub fn protocol_tail__routing_format_provider_observation_json(value : Double, observed : Double, expires : Double) -> String { @protocol_tail.routing_format_provider_observation_json(value, observed, expires) }
#export_name("tailQuotaProbeUsageWindowsJson")
pub fn protocol_tail__quota_probe_usage_windows_json(windows_json : String) -> String { @protocol_tail.quota_probe_usage_windows_json(windows_json) }
#export_name("tailQuotaProbeIsVerdictOnly")
pub fn protocol_tail__quota_probe_is_verdict_only(row_json : String, account_allowed_is_true : Bool, has_balance : Bool) -> Bool { @protocol_tail.quota_probe_is_verdict_only(row_json, account_allowed_is_true, has_balance) }
#export_name("tailQuotaProbeBuildRecordJson")
pub fn protocol_tail__quota_probe_build_record_json(row_json : String, observed_ms : Double, now : Double, account_json : String?, scoped_expires_at : String?, quota_account_json : String?) -> String? { @protocol_tail.quota_probe_build_record_json(row_json, observed_ms, now, account_json, scoped_expires_at, quota_account_json) }
#export_name("tailQuotaProbeAccountPartExpiry")
pub fn protocol_tail__quota_probe_account_part_expiry(account_expires_at : String?, observed_at_ms : Double) -> String { @protocol_tail.quota_probe_account_part_expiry(account_expires_at, observed_at_ms) }
#export_name("tailQuotaProbeExtractTargetHarness")
pub fn protocol_tail__quota_probe_extract_target_harness(target_id : String) -> String { @protocol_tail.quota_probe_extract_target_harness(target_id) }
#export_name("tailQuotaProbeResolveRefusalTarget")
pub fn protocol_tail__quota_probe_resolve_refusal_target(mode : String, summary : @collab_routing.MbtRefusalAttributionSummary) -> @protocol_tail.MbtRefusalTarget { @protocol_tail.quota_probe_resolve_refusal_target(mode, summary) }
#export_name("tailQuotaProbeApplyRefusalUpdateJson")
pub fn protocol_tail__quota_probe_apply_refusal_update_json(record_json : String, target_is_account : Bool, target_index : Int32) -> @protocol_tail.MbtRefusalWindowsUpdate { @protocol_tail.quota_probe_apply_refusal_update_json(record_json, target_is_account, target_index) }
#export_name("tailQuotaProbeBuildUsageForWindowsJson")
pub fn protocol_tail__quota_probe_build_usage_for_windows_json(observed_at : String, windows_json : String, scoped_json : String?, quota_account_json : String?) -> String { @protocol_tail.quota_probe_build_usage_for_windows_json(observed_at, windows_json, scoped_json, quota_account_json) }
#export_name("tailQuotaProbeAssembleRecordWithWindowsJson")
pub fn protocol_tail__quota_probe_assemble_record_with_windows_json(observed_at : String, windows_json : String, scoped_json : String?, account_json : String?, quota_account_json : String?, expires_at : String?) -> String? { @protocol_tail.quota_probe_assemble_record_with_windows_json(observed_at, windows_json, scoped_json, account_json, quota_account_json, expires_at) }
#export_name("tailQuotaProbeRebuildMergedWindowJson")
pub fn protocol_tail__quota_probe_rebuild_merged_window_json(window_json : String, used_percent : Double, refused : Bool) -> String { @protocol_tail.quota_probe_rebuild_merged_window_json(window_json, used_percent, refused) }
#export_name("tailCollabParseDeclarationJson")
pub fn protocol_tail__collab_parse_declaration_json(text : String) -> String { @protocol_tail.collab_parse_declaration_json(text) }
#export_name("tailCollabParseReconcileDeclarationJson")
pub fn protocol_tail__collab_parse_reconcile_declaration_json(text : String, scope : String, allowed_fields : FixedArray[String]) -> String { @protocol_tail.collab_parse_reconcile_declaration_json(text, scope, allowed_fields) }
#export_name("tailCollabFormatDeclarationJson")
pub fn protocol_tail__collab_format_declaration_json(facts_json : String) -> String { @protocol_tail.collab_format_declaration_json(facts_json) }
#export_name("tailCollabFactsFromPresenceJson")
pub fn protocol_tail__collab_facts_from_presence_json(presence_json : String, machines_json : String) -> String { @protocol_tail.collab_facts_from_presence_json(presence_json, machines_json) }
#export_name("tailCollabFactsFromInstancesJson")
pub fn protocol_tail__collab_facts_from_instances_json(instances_json : String, machines_json : String) -> String { @protocol_tail.collab_facts_from_instances_json(instances_json, machines_json) }
#export_name("tailCollabPrepareReconcileTransitions")
pub fn protocol_tail__collab_prepare_reconcile_transitions(baseline_json : String, prev_declared_json : String?, next_json : String) -> FixedArray[@protocol_tail.MbtCollabTransitionPrep] { @protocol_tail.collab_prepare_reconcile_transitions(baseline_json, prev_declared_json, next_json) }
#export_name("tailCollabFinalizeReconcileJson")
pub fn protocol_tail__collab_finalize_reconcile_json(baseline_json : String, prev_declared_json : String?, removable_ordinals : FixedArray[Int32], stop_transitions : FixedArray[String], next_json : String, next_transitions : FixedArray[String], preps : FixedArray[@protocol_tail.MbtCollabTransitionPrep], dedup_prev_spawns : Bool) -> String { @protocol_tail.collab_finalize_reconcile_json(baseline_json, prev_declared_json, removable_ordinals, stop_transitions, next_json, next_transitions, preps, dedup_prev_spawns) }
#export_name("tailCollabPrepareBirthplaceDelta")
pub fn protocol_tail__collab_prepare_birthplace_delta(born_instances_json : String, prev_bound_json : String, next_bound_json : String, prev_unbound_json : String, next_unbound_json : String) -> FixedArray[@protocol_tail.MbtBirthplacePrepItem] { @protocol_tail.collab_prepare_birthplace_delta(born_instances_json, prev_bound_json, next_bound_json, prev_unbound_json, next_unbound_json) }
#export_name("tailCollabFinalizeBirthplaceDeltaJson")
pub fn protocol_tail__collab_finalize_birthplace_delta_json(born_instances_json : String, preps : FixedArray[@protocol_tail.MbtBirthplacePrepItem], reconcile_actions : FixedArray[String], allow_new_launches : FixedArray[Bool]) -> String { @protocol_tail.collab_finalize_birthplace_delta_json(born_instances_json, preps, reconcile_actions, allow_new_launches) }
#export_name("tailCollabAssembleWrittenCommands")
pub fn protocol_tail__collab_assemble_written_commands(markdown : String, raw_kinds : FixedArray[String], raw_key_prefixes : FixedArray[String], raw_starts : FixedArray[Int32], raw_ends : FixedArray[Int32], raw_dedup_against_prior : FixedArray[Bool], lines : FixedArray[String], collab_spans : FixedArray[@collab_routing.MbtCollabFenceSpan], norn_spans : FixedArray[@collab_routing.MbtCollabFenceSpan]) -> FixedArray[@collab_routing.MbtWrittenCommand] { @protocol_tail.collab_assemble_written_commands(markdown, raw_kinds, raw_key_prefixes, raw_starts, raw_ends, raw_dedup_against_prior, lines, collab_spans, norn_spans) }
#export_name("tailCollabScanBoundDeclarationHeads")
pub fn protocol_tail__collab_scan_bound_declaration_heads(body : String) -> FixedArray[@protocol_tail.MbtBoundDeclHead] { @protocol_tail.collab_scan_bound_declaration_heads(body) }
#export_name("tailCollabClassifySummonHead")
pub fn protocol_tail__collab_classify_summon_head(body : String, summon_start : Int32, summon_text : String, is_condition : Bool, has_cond_end : Bool, cond_end : Int32) -> @protocol_tail.MbtSummonHeadInfo { @protocol_tail.collab_classify_summon_head(body, summon_start, summon_text, is_condition, has_cond_end, cond_end) }
#export_name("tailPageDocPmToMdastJson")
pub fn protocol_tail__page_doc_pm_to_mdast_json(pm_json : String) -> String { @protocol_tail.page_doc_pm_to_mdast_json(pm_json) }
#export_name("tailPageDocChangedBlockSections")
pub fn protocol_tail__page_doc_changed_block_sections(before : String, after : String) -> FixedArray[@protocol_tail.MbtChangedSectionPair] { @protocol_tail.page_doc_changed_block_sections(before, after) }
#export_name("tailPageDocNumberHeadings")
pub fn protocol_tail__page_doc_number_headings(bases : FixedArray[String], titles : FixedArray[String], depths : FixedArray[Int32], positions : FixedArray[Int32]) -> FixedArray[@protocol_tail.MbtPageDocBlock] { @protocol_tail.page_doc_number_headings(bases, titles, depths, positions) }
#export_name("tailPageDocMapSourceSpans")
pub fn protocol_tail__page_doc_map_source_spans(doc_size : Int32, inline_pos : FixedArray[Int32], inline_sizes : FixedArray[Int32], raw_spans : FixedArray[Int32], has_crlf : Bool, orig_offsets : FixedArray[Int32]) -> @protocol_tail.MbtSourceSpanArrays { @protocol_tail.page_doc_map_source_spans(doc_size, inline_pos, inline_sizes, raw_spans, has_crlf, orig_offsets) }
#export_name("tailPageDocOffsetChangesJson")
pub fn protocol_tail__page_doc_offset_changes_json(changes_json : String, delta : Int32) -> String { @protocol_tail.page_doc_offset_changes_json(changes_json, delta) }
#export_name("tailPageDocPlanCarryUnitCopies")
pub fn protocol_tail__page_doc_plan_carry_unit_copies(old_unit_pos : FixedArray[Int32], old_unit_sizes : FixedArray[Int32], now_unit_pos : FixedArray[Int32], hunks_flat : FixedArray[Int32], prefix : Int32) -> FixedArray[Int32] { @protocol_tail.page_doc_plan_carry_unit_copies(old_unit_pos, old_unit_sizes, now_unit_pos, hunks_flat, prefix) }
#export_name("tailPageDocPlanCarryTokenCopies")
pub fn protocol_tail__page_doc_plan_carry_token_copies(a_from : FixedArray[Int32], a_to : FixedArray[Int32], b_from : FixedArray[Int32], hunks_flat : FixedArray[Int32]) -> FixedArray[Int32] { @protocol_tail.page_doc_plan_carry_token_copies(a_from, a_to, b_from, hunks_flat) }
#export_name("tailPageDocPlanPreserveEmptyChecked")
pub fn protocol_tail__page_doc_plan_preserve_empty_checked(before_empty : FixedArray[Bool], target_empty : FixedArray[Bool], before_keys : FixedArray[String], target_keys : FixedArray[String]) -> FixedArray[Int32] { @protocol_tail.page_doc_plan_preserve_empty_checked(before_empty, target_empty, before_keys, target_keys) }
#export_name("tailMathTokenName")
pub fn protocol_tail__math_token_name(op : Int32) -> String { @protocol_tail.math_token_name(op) }
#export_name("tailMathInlineTexFromRaw")
pub fn protocol_tail__math_inline_tex_from_raw(raw : String) -> String { @protocol_tail.math_inline_tex_from_raw(raw) }
#export_name("tailMathPlanStandalonePromotionsJson")
pub fn protocol_tail__math_plan_standalone_promotions_json(tree_json : String) -> String { @protocol_tail.math_plan_standalone_promotions_json(tree_json) }
#export_name("tailCborApplicationTagsJson")
pub fn protocol_tail__cbor_application_tags_json() -> String { @protocol_tail.cbor_application_tags_json() }
#export_name("tailCborParseArrayIndex")
pub fn protocol_tail__cbor_parse_array_index(key : String) -> Double { @protocol_tail.cbor_parse_array_index(key) }
#export_name("tailCborMakePrimitiveNode")
pub fn protocol_tail__cbor_make_primitive_node(kind : Int32, bool_val : Bool, num_val : Double, str_val : String, int_val : Int32) -> @cbor_crypto.CborNode { @protocol_tail.cbor_make_primitive_node(kind, bool_val, num_val, str_val, int_val) }
#export_name("tailCommentSelectResolverJson")
pub fn protocol_tail__comment_select_resolver_json(instances_json : String, thread_json : String, target_json : String, exclude_id : String) -> String? { @protocol_tail.comment_select_resolver_json(instances_json, thread_json, target_json, exclude_id) }
#export_name("tailCommentSelectPageDiscussionResolverJson")
pub fn protocol_tail__comment_select_page_discussion_resolver_json(instances_json : String, listed_json : String, exclude_id : String) -> String? { @protocol_tail.comment_select_page_discussion_resolver_json(instances_json, listed_json, exclude_id) }
#export_name("tailNotionSpliceAssetRewrites")
pub fn protocol_tail__notion_splice_asset_rewrites(markdown : String, starts : FixedArray[Int32], ends : FixedArray[Int32], replacements : FixedArray[String]) -> String { @protocol_tail.notion_splice_asset_rewrites(markdown, starts, ends, replacements) }
#export_name("tailHarnessActionAvailableJson")
pub fn protocol_tail__harness_action_available_json(management_json : String, action : String) -> Bool { @protocol_tail.harness_action_available_json(management_json, action) }
#export_name("tailAdminNumericLimitJson")
pub fn protocol_tail__admin_numeric_limit_json(kind : String, value_json : String) -> Int32 { @protocol_tail.admin_numeric_limit_json(kind, value_json) }
#export_name("tailHumanParseBrowserReadAnswerJson")
pub fn protocol_tail__human_parse_browser_read_answer_json(value_json : String) -> String? { @protocol_tail.human_parse_browser_read_answer_json(value_json) }
#export_name("tailAuthoritySqlInList")
pub fn protocol_tail__authority_sql_in_list(values : FixedArray[String]) -> String { @protocol_tail.authority_sql_in_list(values) }
