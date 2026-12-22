#export_name("agentRuntimePresentationJson")
pub fn feed_cards__agent_runtime_presentation_json(rawJson : String) -> String? { @feed_cards.agent_runtime_presentation_json(rawJson) }
#export_name("agentModelLabel")
pub fn feed_cards__agent_model_label(model : String, hasModels : Bool, models : FixedArray[@feed_cards.MbtModelLabelEntry], existingLabel : String?) -> String { @feed_cards.agent_model_label(model, hasModels, models, existingLabel) }
#export_name("normalizeAgentInstanceDurablePresentationJson")
pub fn feed_cards__normalize_agent_instance_durable_presentation_json(inputJson : String) -> String { @feed_cards.normalize_agent_instance_durable_presentation_json(inputJson) }
#export_name("sanitizeAgentInstancePresentationJson")
pub fn feed_cards__sanitize_agent_instance_presentation_json(valueJson : String) -> String? { @feed_cards.sanitize_agent_instance_presentation_json(valueJson) }
#export_name("initialAgentInstancePresentationJson")
pub fn feed_cards__initial_agent_instance_presentation_json(messageJson : String, runMetadataJson : String, hasWorkspace : Bool, workspaceJson : String) -> String? { @feed_cards.initial_agent_instance_presentation_json(messageJson, runMetadataJson, hasWorkspace, workspaceJson) }
#export_name("agentMessagePresentationJson")
pub fn feed_cards__agent_message_presentation_json(presentationJson : String) -> String? { @feed_cards.agent_message_presentation_json(presentationJson) }
#export_name("compactAgentInstancePresentationForHibernationJson")
pub fn feed_cards__compact_agent_instance_presentation_for_hibernation_json(presentationJson : String) -> String? { @feed_cards.compact_agent_instance_presentation_for_hibernation_json(presentationJson) }
#export_name("mergeAgentInstancePresentationJson")
pub fn feed_cards__merge_agent_instance_presentation_json(currentJson : String, updateJson : String, nowIso : String) -> String? { @feed_cards.merge_agent_instance_presentation_json(currentJson, updateJson, nowIso) }
#export_name("appStoreConnectEventCard")
pub fn feed_cards__app_store_connect_event_card(input : @feed_cards.MbtAppStoreCardInput) -> @feed_cards.MbtEventCard { @feed_cards.app_store_connect_event_card(input) }
#export_name("genericConnectorEventCard")
pub fn feed_cards__generic_connector_event_card(providerId : String?, providerName : String?, providerLabel : String, feature : String?, title : String, url : String?, details : FixedArray[String], excerpt : String?) -> @feed_cards.MbtEventCard { @feed_cards.generic_connector_event_card(providerId, providerName, providerLabel, feature, title, url, details, excerpt) }
#export_name("legacyConnectorEventFactIdentity")
pub fn feed_cards__legacy_connector_event_fact_identity(senderId : String?, providerName : String?, body : String) -> @feed_cards.MbtFactIdentity? { @feed_cards.legacy_connector_event_fact_identity(senderId, providerName, body) }
#export_name("legacyConnectorEventCard")
pub fn feed_cards__legacy_connector_event_card(senderId : String?, providerName : String?, body : String) -> @feed_cards.MbtEventCard? { @feed_cards.legacy_connector_event_card(senderId, providerName, body) }
#export_name("spaceFlowFeedMessageId")
pub fn feed_cards__space_flow_feed_message_id(channelId : String) -> String { @feed_cards.space_flow_feed_message_id(channelId) }
#export_name("spacePageFeedMessageId")
pub fn feed_cards__space_page_feed_message_id(channelId : String) -> String { @feed_cards.space_page_feed_message_id(channelId) }
#export_name("legacySpaceFlowFeedMessageId")
pub fn feed_cards__legacy_space_flow_feed_message_id(channelId : String) -> String { @feed_cards.legacy_space_flow_feed_message_id(channelId) }
#export_name("allowsSpaceFlowFanoutEdge")
pub fn feed_cards__allows_space_flow_fanout_edge(sourceChannelId : String, sourceChannelMode : String, sourceIsSubscriber : Bool, targetChannelId : String) -> Bool { @feed_cards.allows_space_flow_fanout_edge(sourceChannelId, sourceChannelMode, sourceIsSubscriber, targetChannelId) }
#export_name("decideSpaceFeedWake")
pub fn feed_cards__decide_space_feed_wake(previousLastWokeAt : String?, previousPendingWakeSince : String?, at : String, urgent : Bool, cooldownMs : Double) -> @feed_cards.MbtWakeDecision { @feed_cards.decide_space_feed_wake(previousLastWokeAt, previousPendingWakeSince, at, urgent, cooldownMs) }
#export_name("spaceFlowFeedFactOfJson")
pub fn feed_cards__space_flow_feed_fact_of_json(metadataJson : String) -> @feed_cards.MbtSpaceFlowFeedFact? { @feed_cards.space_flow_feed_fact_of_json(metadataJson) }
#export_name("spacePageFeedFactOfJson")
pub fn feed_cards__space_page_feed_fact_of_json(metadataJson : String) -> @feed_cards.MbtSpacePageFeedFact? { @feed_cards.space_page_feed_fact_of_json(metadataJson) }
#export_name("isSpaceLiveSourceMetadataJson")
pub fn feed_cards__is_space_live_source_metadata_json(metadataJson : String) -> Bool { @feed_cards.is_space_live_source_metadata_json(metadataJson) }
#export_name("spaceFlowFeedBlockFold")
pub fn feed_cards__space_flow_feed_block_fold(fact : @feed_cards.MbtSpaceFlowFeedFact) -> @feed_cards.MbtBlockFold { @feed_cards.space_flow_feed_block_fold(fact) }
#export_name("spacePageFeedBlockFold")
pub fn feed_cards__space_page_feed_block_fold(fact : @feed_cards.MbtSpacePageFeedFact) -> @feed_cards.MbtBlockFold { @feed_cards.space_page_feed_block_fold(fact) }
#export_name("formatSpaceFlowFeedBody")
pub fn feed_cards__format_space_flow_feed_body(fact : @feed_cards.MbtSpaceFlowFeedFact) -> String { @feed_cards.format_space_flow_feed_body(fact) }
#export_name("formatSpacePageFeedBody")
pub fn feed_cards__format_space_page_feed_body(fact : @feed_cards.MbtSpacePageFeedFact) -> String { @feed_cards.format_space_page_feed_body(fact) }
#export_name("mergeSpaceFlowFeedFactJson")
pub fn feed_cards__merge_space_flow_feed_fact_json(existingMetadataJson : String, inputJson : String) -> @feed_cards.MbtSpaceFlowMergeResult { @feed_cards.merge_space_flow_feed_fact_json(existingMetadataJson, inputJson) }
#export_name("mergeSpacePageFeedFactJson")
pub fn feed_cards__merge_space_page_feed_fact_json(existingMetadataJson : String, inputJson : String) -> @feed_cards.MbtSpacePageMergeResult { @feed_cards.merge_space_page_feed_fact_json(existingMetadataJson, inputJson) }
#export_name("flushSpaceFlowFeedPendingWakeJson")
pub fn feed_cards__flush_space_flow_feed_pending_wake_json(existingMetadataJson : String, at : String, hasCooldownMs : Bool, cooldownMs : Double) -> @feed_cards.MbtSpaceFlowFlushResult { @feed_cards.flush_space_flow_feed_pending_wake_json(existingMetadataJson, at, hasCooldownMs, cooldownMs) }
#export_name("flushSpacePageFeedPendingWakeJson")
pub fn feed_cards__flush_space_page_feed_pending_wake_json(existingMetadataJson : String, at : String, hasCooldownMs : Bool, cooldownMs : Double) -> @feed_cards.MbtSpacePageFlushResult { @feed_cards.flush_space_page_feed_pending_wake_json(existingMetadataJson, at, hasCooldownMs, cooldownMs) }
