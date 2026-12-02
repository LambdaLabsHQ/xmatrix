//! `xmatrix block`: cross-container unified block placements
//! (list, read, place, move, unplace, edit, transfer-home, events).
//!
//! Targets only the Phase 4 `/api/spaces/:spaceId/containers/:containerId/blocks*`
//! and `/api/spaces/:spaceId/blocks/:blockId/transfer-home` Hub routes using
//! standard CLI authentication (`resolve_auth_token` + `http::request_json`).

use std::fmt::Write as _;

use colored::Colorize;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};
use xmatrix_cli_args::{BlockCommand, BlockListOrder, BlockRole};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::with_route;

use crate::page::{enc, read_body_for, resolve_space};

const BODY_PREVIEW_MAX_CHARS: usize = 120;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PlacedBlockView {
    block_id: String,
    container_id: String,
    container_kind: String,
    home_container_id: String,
    home_container_kind: String,
    is_external_placement: bool,
    block_kind: String,
    entity_version: u64,
    body: String,
    author_kind: String,
    author_id: String,
    position: String,
    #[serde(default)]
    parent_block_id: Option<String>,
    role: String,
    local_sequence: u64,
    #[serde(default)]
    heading_slug: Option<String>,
    updated_at: String,
    can_edit_content: bool,
    can_move_or_unplace: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ListBlocksResponse {
    #[serde(default)]
    container_id: Option<String>,
    #[serde(default)]
    container_kind: Option<String>,
    blocks: Vec<PlacedBlockView>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReadBlockResponse {
    block: PlacedBlockView,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ContainerBlockPlacement {
    container_id: String,
    container_kind: String,
    block_id: String,
    home_container_id: String,
    position: String,
    role: String,
    local_sequence: u64,
    #[serde(default)]
    removed_at: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ContainerBlockEvent {
    event_id: String,
    block_id: String,
    event_kind: String,
    actor_kind: String,
    actor_id: String,
    #[serde(default)]
    from_position: Option<String>,
    #[serde(default)]
    to_position: Option<String>,
    #[serde(default)]
    target_kind: Option<String>,
    #[serde(default)]
    target_block_id: Option<String>,
    occurred_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PlacementMutationResponse {
    placement: ContainerBlockPlacement,
    event: ContainerBlockEvent,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NonHomeTargetRef {
    #[allow(dead_code)]
    container_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EditBlockResponse {
    kind: String,
    block_id: String,
    home_container_id: String,
    home_container_kind: String,
    entity_version: u64,
    revision: u64,
    #[serde(default)]
    non_home_targets: Vec<NonHomeTargetRef>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TransferHomeResponse {
    block_id: String,
    transferred: bool,
    old_home_container_id: String,
    old_home_container_kind: String,
    new_home_container_id: String,
    new_home_container_kind: String,
    widens_exposure: bool,
    #[serde(default)]
    placement: Option<ContainerBlockPlacement>,
    #[serde(default)]
    event: Option<ContainerBlockEvent>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ListEventsResponse {
    events: Vec<ContainerBlockEvent>,
}

fn container_blocks_route(space: &str, container: &str) -> String {
    format!(
        "/api/spaces/{}/containers/{}/blocks",
        enc(space),
        enc(container)
    )
}

fn list_blocks_route(
    space: &str,
    container: &str,
    order: Option<BlockListOrder>,
    search: Option<&str>,
    limit: Option<u32>,
) -> String {
    let base = container_blocks_route(space, container);
    let mut query = Vec::new();
    let path = match search {
        Some(q) => {
            query.push(format!("q={}", enc(q)));
            format!("{base}/search")
        }
        None => {
            if let Some(order) = order {
                query.push(format!("order={}", order.as_str()));
            }
            base
        }
    };
    if let Some(limit) = limit {
        query.push(format!("limit={limit}"));
    }
    append_query(path, query)
}

fn single_block_route(space: &str, container: &str, block: &str) -> String {
    format!(
        "{}/{}",
        container_blocks_route(space, container),
        enc(block)
    )
}

fn place_block_route(space: &str, container: &str) -> String {
    format!("{}/place", container_blocks_route(space, container))
}

fn move_block_route(space: &str, container: &str, block: &str) -> String {
    format!("{}/move", single_block_route(space, container, block))
}

fn transfer_home_route(space: &str, block: &str) -> String {
    format!(
        "/api/spaces/{}/blocks/{}/transfer-home",
        enc(space),
        enc(block)
    )
}

fn block_events_route(
    space: &str,
    container: &str,
    block: Option<&str>,
    limit: Option<u32>,
) -> String {
    let path = format!(
        "/api/spaces/{}/containers/{}/block-events",
        enc(space),
        enc(container)
    );
    let mut query = Vec::new();
    if let Some(block) = block.filter(|value| !value.trim().is_empty()) {
        query.push(format!("blockId={}", enc(block.trim())));
    }
    if let Some(limit) = limit {
        query.push(format!("limit={limit}"));
    }
    append_query(path, query)
}

fn append_query(path: String, query: Vec<String>) -> String {
    if query.is_empty() {
        path
    } else {
        format!("{path}?{}", query.join("&"))
    }
}

fn insert_anchor_fields(
    body: &mut Map<String, Value>,
    role: Option<BlockRole>,
    after: Option<&str>,
    under: Option<&str>,
) {
    if let Some(role) = role {
        body.insert("role".into(), json!(role.as_str()));
    }
    if let Some(after) = after {
        body.insert("afterBlockId".into(), json!(after));
    }
    if let Some(under) = under {
        body.insert("underBlockId".into(), json!(under));
    }
}

fn place_payload(
    block: &str,
    role: Option<BlockRole>,
    after: Option<&str>,
    under: Option<&str>,
    heading_slug: Option<&str>,
) -> Value {
    let mut body = Map::new();
    body.insert("blockId".into(), json!(block));
    insert_anchor_fields(&mut body, role, after, under);
    if let Some(slug) = heading_slug {
        body.insert("headingSlug".into(), json!(slug));
    }
    Value::Object(body)
}

fn move_payload(after: Option<&str>, under: Option<&str>, role: Option<BlockRole>) -> Value {
    let mut body = Map::new();
    insert_anchor_fields(&mut body, role, after, under);
    Value::Object(body)
}

fn edit_payload(body_text: &str, expected_version: Option<u64>) -> Value {
    let mut body = Map::new();
    body.insert("body".into(), json!(body_text));
    if let Some(version) = expected_version {
        body.insert("expectedVersion".into(), json!(version));
    }
    Value::Object(body)
}

fn transfer_home_payload(
    target_container: &str,
    confirm_exposure_widening: bool,
    remove_from_old_home: bool,
    role: Option<BlockRole>,
    after: Option<&str>,
    under: Option<&str>,
) -> Value {
    let mut body = Map::new();
    body.insert("targetContainerId".into(), json!(target_container));
    if confirm_exposure_widening {
        body.insert("confirmExposureWidening".into(), json!(true));
    }
    if remove_from_old_home {
        body.insert("keepInOldHome".into(), json!(false));
    }
    insert_anchor_fields(&mut body, role, after, under);
    Value::Object(body)
}

fn body_preview(body: &str) -> String {
    let collapsed = body.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut chars = collapsed.chars();
    let head: String = chars.by_ref().take(BODY_PREVIEW_MAX_CHARS).collect();
    if chars.next().is_some() {
        format!("{head}…")
    } else {
        head
    }
}

fn render_block_list(container_fallback: &str, response: &ListBlocksResponse) -> String {
    let container_id = response
        .container_id
        .as_deref()
        .unwrap_or(container_fallback);
    if response.blocks.is_empty() {
        return format!("(no blocks in container {container_id})\n");
    }
    let mut out = String::new();
    match response.container_kind.as_deref() {
        Some(kind) => {
            let _ = writeln!(
                out,
                "container: {kind}:{container_id} · {} block(s)",
                response.blocks.len()
            );
        }
        None => {
            let _ = writeln!(
                out,
                "container: {container_id} · {} block(s)",
                response.blocks.len()
            );
        }
    }
    for block in &response.blocks {
        let mut flags = Vec::new();
        if block.is_external_placement {
            flags.push(format!(
                "external home={}:{}",
                block.home_container_kind, block.home_container_id
            ));
        }
        flags.push(if block.can_edit_content {
            "can-edit".into()
        } else {
            "read-only".into()
        });
        if block.can_move_or_unplace {
            flags.push("can-move".into());
        }
        if let Some(slug) = block.heading_slug.as_deref().filter(|s| !s.is_empty()) {
            flags.push(format!("#{slug}"));
        }
        let _ = writeln!(
            out,
            "- {} [{}/{}] v{} pos={} seq={} [{}]",
            block.block_id,
            block.block_kind,
            block.role,
            block.entity_version,
            block.position,
            block.local_sequence,
            flags.join(" · ")
        );
        let preview = body_preview(&block.body);
        if !preview.is_empty() {
            let _ = writeln!(out, "  {preview}");
        }
    }
    out
}

fn render_block_read(block: &PlacedBlockView) -> String {
    let mut out = String::from("---\n");
    let _ = writeln!(out, "blockId: {}", block.block_id);
    let _ = writeln!(
        out,
        "container: {}:{}",
        block.container_kind, block.container_id
    );
    let _ = writeln!(
        out,
        "home: {}:{}",
        block.home_container_kind, block.home_container_id
    );
    let _ = writeln!(out, "isExternalPlacement: {}", block.is_external_placement);
    let _ = writeln!(out, "blockKind: {}", block.block_kind);
    let _ = writeln!(out, "role: {}", block.role);
    let _ = writeln!(out, "entityVersion: {}", block.entity_version);
    let _ = writeln!(out, "position: {}", block.position);
    let _ = writeln!(out, "localSequence: {}", block.local_sequence);
    if let Some(parent) = block.parent_block_id.as_deref().filter(|s| !s.is_empty()) {
        let _ = writeln!(out, "parentBlockId: {parent}");
    }
    if let Some(slug) = block.heading_slug.as_deref().filter(|s| !s.is_empty()) {
        let _ = writeln!(out, "headingSlug: {slug}");
    }
    let _ = writeln!(out, "author: {}:{}", block.author_kind, block.author_id);
    let _ = writeln!(out, "canEditContent: {}", block.can_edit_content);
    let _ = writeln!(out, "canMoveOrUnplace: {}", block.can_move_or_unplace);
    let _ = writeln!(out, "updatedAt: {}", block.updated_at);
    out.push_str("---\n");
    out.push_str(&block.body);
    if !block.body.ends_with('\n') {
        out.push('\n');
    }
    out
}

fn render_placement_mutation(verb: &str, response: &PlacementMutationResponse) -> String {
    let p = &response.placement;
    let e = &response.event;
    let removed = match p.removed_at.as_deref() {
        Some(ts) => format!(", removedAt={ts}"),
        None => String::new(),
    };
    format!(
        "{} {verb} block {} in {}:{} (role={}, pos={}, seq={}, home={}{removed}, event={}:{})\n",
        "✓".green().bold(),
        p.block_id,
        p.container_kind,
        p.container_id,
        p.role,
        p.position,
        p.local_sequence,
        p.home_container_id,
        e.event_kind,
        e.event_id
    )
}

fn render_edit_result(response: &EditBlockResponse) -> String {
    if response.kind == "suggestion" {
        return format!(
            "{} Proposed suggestion for block {} (home={}:{}, v{}, r{})\n",
            "✓".green().bold(),
            response.block_id,
            response.home_container_kind,
            response.home_container_id,
            response.entity_version,
            response.revision
        );
    }
    let fanout = if response.non_home_targets.is_empty() {
        String::new()
    } else {
        format!(
            ", fanned out to {} non-home container(s)",
            response.non_home_targets.len()
        )
    };
    format!(
        "{} Edited block {} (home={}:{}, v{}, r{}{fanout})\n",
        "✓".green().bold(),
        response.block_id,
        response.home_container_kind,
        response.home_container_id,
        response.entity_version,
        response.revision
    )
}

fn render_transfer_home_result(response: &TransferHomeResponse) -> String {
    if !response.transferred {
        return format!(
            "{} Block {} is already homed in {}:{}\n",
            "✓".green().bold(),
            response.block_id,
            response.new_home_container_kind,
            response.new_home_container_id
        );
    }
    let widened = if response.widens_exposure {
        " [exposure widened]"
    } else {
        ""
    };
    let placement_suffix = match &response.placement {
        Some(p) => format!(
            " (role={}, pos={}, seq={})",
            p.role, p.position, p.local_sequence
        ),
        None => String::new(),
    };
    let event_suffix = match &response.event {
        Some(e) => format!(" [event={}:{}]", e.event_kind, e.event_id),
        None => String::new(),
    };
    format!(
        "{} Transferred home of block {}: {}:{} -> {}:{}{widened}{placement_suffix}{event_suffix}\n",
        "✓".green().bold(),
        response.block_id,
        response.old_home_container_kind,
        response.old_home_container_id,
        response.new_home_container_kind,
        response.new_home_container_id
    )
}

fn render_block_events(events: &[ContainerBlockEvent]) -> String {
    if events.is_empty() {
        return "(no block placement events)\n".into();
    }
    let mut out = String::new();
    for event in events {
        let mut details = Vec::new();
        match (event.from_position.as_deref(), event.to_position.as_deref()) {
            (Some(from), Some(to)) => details.push(format!("pos {from} -> {to}")),
            (None, Some(to)) => details.push(format!("pos={to}")),
            (Some(from), None) => details.push(format!("from pos={from}")),
            (None, None) => {}
        }
        if let (Some(kind), Some(target)) = (
            event.target_kind.as_deref(),
            event.target_block_id.as_deref(),
        ) {
            details.push(format!("{kind}:{target}"));
        }
        let suffix = if details.is_empty() {
            String::new()
        } else {
            format!(" ({})", details.join(", "))
        };
        let _ = writeln!(
            out,
            "- {} {} block={} by={}:{}{suffix} [{}]",
            event.occurred_at,
            event.event_kind,
            event.block_id,
            event.actor_kind,
            event.actor_id,
            event.event_id
        );
    }
    out
}

fn emit_response<T: DeserializeOwned>(
    raw: Value,
    json_output: bool,
    render: impl FnOnce(&T) -> String,
) -> error::Result<()> {
    if json_output {
        println!("{}", serde_json::to_string_pretty(&raw)?);
    } else {
        let parsed: T = serde_json::from_value(raw)?;
        print!("{}", render(&parsed));
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn request_and_emit<T: DeserializeOwned>(
    hub_url: &str,
    token: &str,
    space: Option<String>,
    method: &str,
    route_for_space: impl FnOnce(&str) -> String,
    body: Option<Value>,
    json_output: bool,
    render: impl FnOnce(&T) -> String,
) -> error::Result<()> {
    let space = resolve_space(hub_url, token, space).await?;
    let route = route_for_space(&space);
    let raw: Value =
        http::request_json(&with_route(hub_url, &route), method, Some(token), body).await?;
    emit_response::<T>(raw, json_output, render)
}

pub async fn cmd_block(hub_url: &str, token: &str, command: BlockCommand) -> error::Result<()> {
    match command {
        BlockCommand::List {
            container,
            space,
            order,
            search,
            limit,
            json,
        } => {
            let trimmed_search = match search.as_deref() {
                Some(raw) => {
                    let trimmed = raw.trim();
                    if trimmed.is_empty() {
                        return Err(CliError::Launch(
                            "block list --search needs words to find".into(),
                        ));
                    }
                    Some(trimmed)
                }
                None => None,
            };
            request_and_emit::<ListBlocksResponse>(
                hub_url,
                token,
                space,
                "GET",
                |sp| list_blocks_route(sp, &container, order, trimmed_search, limit),
                None,
                json,
                |resp| render_block_list(&container, resp),
            )
            .await
        }
        BlockCommand::Read {
            container,
            block,
            space,
            json,
        } => {
            request_and_emit::<ReadBlockResponse>(
                hub_url,
                token,
                space,
                "GET",
                |sp| single_block_route(sp, &container, &block),
                None,
                json,
                |resp| render_block_read(&resp.block),
            )
            .await
        }
        BlockCommand::Place {
            container,
            block,
            space,
            role,
            after,
            under,
            heading_slug,
            json,
        } => {
            let payload = place_payload(
                &block,
                role,
                after.as_deref(),
                under.as_deref(),
                heading_slug.as_deref(),
            );
            request_and_emit::<PlacementMutationResponse>(
                hub_url,
                token,
                space,
                "POST",
                |sp| place_block_route(sp, &container),
                Some(payload),
                json,
                |resp| render_placement_mutation("Placed", resp),
            )
            .await
        }
        BlockCommand::Move {
            container,
            block,
            space,
            after,
            under,
            role,
            json,
        } => {
            let payload = move_payload(after.as_deref(), under.as_deref(), role);
            request_and_emit::<PlacementMutationResponse>(
                hub_url,
                token,
                space,
                "POST",
                |sp| move_block_route(sp, &container, &block),
                Some(payload),
                json,
                |resp| render_placement_mutation("Moved", resp),
            )
            .await
        }
        BlockCommand::Unplace {
            container,
            block,
            space,
            json,
        } => {
            request_and_emit::<PlacementMutationResponse>(
                hub_url,
                token,
                space,
                "DELETE",
                |sp| single_block_route(sp, &container, &block),
                None,
                json,
                |resp| render_placement_mutation("Unplaced", resp),
            )
            .await
        }
        BlockCommand::Edit {
            container,
            block,
            space,
            body,
            file,
            stdin,
            expected_version,
            json,
        } => {
            let body_text = read_body_for("block body", body, file, stdin)?;
            let payload = edit_payload(&body_text, expected_version);
            request_and_emit::<EditBlockResponse>(
                hub_url,
                token,
                space,
                "PATCH",
                |sp| single_block_route(sp, &container, &block),
                Some(payload),
                json,
                render_edit_result,
            )
            .await
        }
        BlockCommand::TransferHome {
            block,
            target_container,
            space,
            confirm_exposure_widening,
            remove_from_old_home,
            role,
            after,
            under,
            json,
        } => {
            let payload = transfer_home_payload(
                &target_container,
                confirm_exposure_widening,
                remove_from_old_home,
                role,
                after.as_deref(),
                under.as_deref(),
            );
            request_and_emit::<TransferHomeResponse>(
                hub_url,
                token,
                space,
                "POST",
                |sp| transfer_home_route(sp, &block),
                Some(payload),
                json,
                render_transfer_home_result,
            )
            .await
        }
        BlockCommand::Events {
            container,
            block,
            space,
            limit,
            json,
        } => {
            request_and_emit::<ListEventsResponse>(
                hub_url,
                token,
                space,
                "GET",
                |sp| block_events_route(sp, &container, block.as_deref(), limit),
                None,
                json,
                |resp| render_block_events(&resp.events),
            )
            .await
        }
    }
}

#[cfg(test)]
mod block_tests {
    use super::*;

    fn sample_block_json(external: bool) -> Value {
        json!({
            "blockId": "blk-1",
            "containerId": "page-b",
            "containerKind": "page",
            "homeContainerId": if external { "chan-a" } else { "page-b" },
            "homeContainerKind": if external { "channel" } else { "page" },
            "isExternalPlacement": external,
            "blockKind": "section",
            "entityVersion": 3,
            "contentHash": "abc123",
            "body": "Ship unified\nblocks cleanly.",
            "payloadBundleBase64": null,
            "authorKind": "user",
            "authorId": "u-1",
            "position": "V",
            "parentBlockId": null,
            "role": "body",
            "localSequence": 2,
            "headingSlug": "status",
            "placedAt": "2026-12-02T13:00:00Z",
            "updatedAt": "2026-12-02T13:05:00Z",
            "editedAt": null,
            "recalledAt": null,
            "canEditContent": !external,
            "canMoveOrUnplace": true
        })
    }

    #[test]
    fn route_builders_encode_segments_and_query_params() {
        assert_eq!(
            list_blocks_route(
                "sp 1",
                "c/1",
                Some(BlockListOrder::Sequence),
                None,
                Some(25)
            ),
            "/api/spaces/sp%201/containers/c%2F1/blocks?order=sequence&limit=25"
        );
        assert_eq!(
            list_blocks_route("sp-1", "c-1", None, Some("alpha beta"), Some(10)),
            "/api/spaces/sp-1/containers/c-1/blocks/search?q=alpha%20beta&limit=10"
        );
        assert_eq!(
            place_block_route("sp-1", "c-2"),
            "/api/spaces/sp-1/containers/c-2/blocks/place"
        );
        assert_eq!(
            move_block_route("sp-1", "c-2", "b-1"),
            "/api/spaces/sp-1/containers/c-2/blocks/b-1/move"
        );
        assert_eq!(
            single_block_route("sp-1", "c-2", "b-1"),
            "/api/spaces/sp-1/containers/c-2/blocks/b-1"
        );
        assert_eq!(
            transfer_home_route("sp-1", "b-1"),
            "/api/spaces/sp-1/blocks/b-1/transfer-home"
        );
        assert_eq!(
            block_events_route("sp-1", "c-2", Some("b-1"), Some(20)),
            "/api/spaces/sp-1/containers/c-2/block-events?blockId=b-1&limit=20"
        );
    }

    #[test]
    fn payload_builders_match_phase4_hub_route_contracts() {
        assert_eq!(
            place_payload(
                "b-1",
                Some(BlockRole::Pinned),
                Some("b-0"),
                None,
                Some("overview")
            ),
            json!({
                "blockId": "b-1",
                "role": "pinned",
                "afterBlockId": "b-0",
                "headingSlug": "overview"
            })
        );
        assert_eq!(
            move_payload(None, Some("b-parent"), Some(BlockRole::Body)),
            json!({
                "role": "body",
                "underBlockId": "b-parent"
            })
        );
        assert_eq!(
            edit_payload("new body", Some(4)),
            json!({ "body": "new body", "expectedVersion": 4 })
        );
        assert_eq!(
            transfer_home_payload(
                "page-target",
                true,
                true,
                Some(BlockRole::Stream),
                Some("b-prev"),
                None
            ),
            json!({
                "targetContainerId": "page-target",
                "confirmExposureWidening": true,
                "keepInOldHome": false,
                "role": "stream",
                "afterBlockId": "b-prev"
            })
        );
        assert_eq!(
            transfer_home_payload("page-target", false, false, None, None, None),
            json!({ "targetContainerId": "page-target" })
        );
    }

    #[test]
    fn list_and_read_renderers_surface_external_home_and_permissions() {
        let list_resp: ListBlocksResponse = serde_json::from_value(json!({
            "containerId": "page-b",
            "containerKind": "page",
            "blocks": [sample_block_json(true)]
        }))
        .unwrap();
        let rendered_list = render_block_list("page-b", &list_resp);
        assert!(rendered_list.contains("container: page:page-b · 1 block(s)"));
        assert!(rendered_list.contains(
            "- blk-1 [section/body] v3 pos=V seq=2 [external home=channel:chan-a · read-only · can-move · #status]"
        ));
        assert!(rendered_list.contains("  Ship unified blocks cleanly.\n"));

        let read_resp: ReadBlockResponse = serde_json::from_value(json!({
            "block": sample_block_json(false)
        }))
        .unwrap();
        let rendered_read = render_block_read(&read_resp.block);
        assert!(
            rendered_read
                .starts_with("---\nblockId: blk-1\ncontainer: page:page-b\nhome: page:page-b\n")
        );
        assert!(rendered_read.contains("canEditContent: true\ncanMoveOrUnplace: true\n"));
        assert!(rendered_read.ends_with("---\nShip unified\nblocks cleanly.\n"));
    }

    #[test]
    fn mutation_and_event_renderers_format_phase4_responses() {
        colored::control::set_override(false);
        let mutation: PlacementMutationResponse = serde_json::from_value(json!({
            "placement": {
                "spaceId": "sp-1",
                "containerId": "page-b",
                "containerKind": "page",
                "blockId": "blk-1",
                "homeContainerId": "chan-a",
                "position": "V",
                "parentBlockId": null,
                "role": "body",
                "localSequence": 4,
                "placedAt": "2026-12-02T13:00:00Z",
                "updatedAt": "2026-12-02T13:00:00Z"
            },
            "event": {
                "eventId": "ev-1",
                "blockId": "blk-1",
                "eventKind": "placed",
                "actorKind": "agent",
                "actorId": "ag-6",
                "toPosition": "V",
                "occurredAt": "2026-12-02T13:00:00Z"
            }
        }))
        .unwrap();
        let placed_out = render_placement_mutation("Placed", &mutation);
        assert!(placed_out.contains("Placed block blk-1 in page:page-b"));
        assert!(placed_out.contains("home=chan-a, event=placed:ev-1"));

        let edit: EditBlockResponse = serde_json::from_value(json!({
            "kind": "edit",
            "blockId": "blk-1",
            "homeContainerId": "page-a",
            "homeContainerKind": "page",
            "entityVersion": 2,
            "revision": 2,
            "nonHomeTargets": [{ "containerId": "page-b", "containerKind": "page" }]
        }))
        .unwrap();
        let edit_out = render_edit_result(&edit);
        assert!(edit_out.contains(
            "Edited block blk-1 (home=page:page-a, v2, r2, fanned out to 1 non-home container(s))"
        ));

        let suggestion: EditBlockResponse = serde_json::from_value(json!({
            "kind": "suggestion",
            "blockId": "blk-1",
            "homeContainerId": "page-a",
            "homeContainerKind": "page",
            "entityVersion": 2,
            "revision": 3,
            "nonHomeTargets": []
        }))
        .unwrap();
        assert!(render_edit_result(&suggestion).contains("Proposed suggestion for block blk-1"));

        let transfer: TransferHomeResponse = serde_json::from_value(json!({
            "blockId": "blk-1",
            "transferred": true,
            "oldHomeContainerId": "page-a",
            "oldHomeContainerKind": "page",
            "newHomeContainerId": "page-b",
            "newHomeContainerKind": "page",
            "widensExposure": true,
            "placement": {
                "containerId": "page-b",
                "containerKind": "page",
                "blockId": "blk-1",
                "homeContainerId": "page-b",
                "position": "W",
                "role": "body",
                "localSequence": 5
            },
            "event": {
                "eventId": "ev-2",
                "blockId": "blk-1",
                "eventKind": "home_transferred",
                "actorKind": "user",
                "actorId": "u-1",
                "occurredAt": "2026-12-02T13:10:00Z"
            }
        }))
        .unwrap();
        let transfer_out = render_transfer_home_result(&transfer);
        assert!(transfer_out.contains(
            "Transferred home of block blk-1: page:page-a -> page:page-b [exposure widened]"
        ));
        assert!(transfer_out.contains("[event=home_transferred:ev-2]"));

        let events_resp: ListEventsResponse = serde_json::from_value(json!({
            "events": [{
                "eventId": "ev-3",
                "blockId": "blk-1",
                "eventKind": "moved",
                "actorKind": "agent",
                "actorId": "ag-6",
                "fromPosition": "V",
                "toPosition": "W",
                "targetKind": "after",
                "targetBlockId": "blk-0",
                "occurredAt": "2026-12-02T13:05:00Z"
            }]
        }))
        .unwrap();
        let events_out = render_block_events(&events_resp.events);
        assert_eq!(
            events_out,
            "- 2026-12-02T13:05:00Z moved block=blk-1 by=agent:ag-6 (pos V -> W, after:blk-0) [ev-3]\n"
        );
    }

    #[tokio::test]
    async fn cmd_block_exercises_all_phase4_routes_over_http() {
        use std::io::Write;
        use std::net::TcpListener;
        use xmatrix_test_support::http as http_fixture;

        let _ = rustls::crypto::ring::default_provider().install_default();
        let space_id = "11111111-1111-1111-1111-111111111111";
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let hub = format!("http://{}", listener.local_addr().unwrap());

        let server = std::thread::spawn(move || {
            let mut seen = Vec::new();
            for step in 0..8 {
                let (mut socket, _) = listener.accept().unwrap();
                let (headers, bytes) = http_fixture::read_request(&mut socket);
                assert!(
                    headers
                        .to_ascii_lowercase()
                        .contains("authorization: bearer test-block-token"),
                    "missing bearer auth in step {step}: {headers}"
                );
                let request_line = headers.lines().next().unwrap_or("").to_string();
                let body: Value = if bytes.is_empty() {
                    Value::Null
                } else {
                    serde_json::from_slice(&bytes).unwrap()
                };
                seen.push((request_line, body));
                let (status, payload) = match step {
                    0 => (
                        "200 OK",
                        json!({
                            "containerId": "page-a",
                            "containerKind": "page",
                            "blocks": [sample_block_json(false)]
                        }),
                    ),
                    1 => ("200 OK", json!({ "block": sample_block_json(false) })),
                    2 => (
                        "201 Created",
                        json!({
                            "placement": {
                                "containerId": "page-b",
                                "containerKind": "page",
                                "blockId": "blk-1",
                                "homeContainerId": "page-a",
                                "position": "V",
                                "role": "body",
                                "localSequence": 1
                            },
                            "event": {
                                "eventId": "ev-place",
                                "blockId": "blk-1",
                                "eventKind": "placed",
                                "actorKind": "agent",
                                "actorId": "ag-6",
                                "occurredAt": "2026-12-02T13:00:00Z"
                            }
                        }),
                    ),
                    3 => (
                        "200 OK",
                        json!({
                            "placement": {
                                "containerId": "page-b",
                                "containerKind": "page",
                                "blockId": "blk-1",
                                "homeContainerId": "page-a",
                                "position": "W",
                                "role": "pinned",
                                "localSequence": 1
                            },
                            "event": {
                                "eventId": "ev-move",
                                "blockId": "blk-1",
                                "eventKind": "moved",
                                "actorKind": "agent",
                                "actorId": "ag-6",
                                "occurredAt": "2026-12-02T13:01:00Z"
                            }
                        }),
                    ),
                    4 => (
                        "200 OK",
                        json!({
                            "kind": "edit",
                            "blockId": "blk-1",
                            "homeContainerId": "page-a",
                            "homeContainerKind": "page",
                            "entityVersion": 4,
                            "revision": 4,
                            "nonHomeTargets": [{ "containerId": "page-b", "containerKind": "page" }]
                        }),
                    ),
                    5 => (
                        "200 OK",
                        json!({
                            "placement": {
                                "containerId": "page-b",
                                "containerKind": "page",
                                "blockId": "blk-1",
                                "homeContainerId": "page-a",
                                "position": "W",
                                "role": "pinned",
                                "localSequence": 1,
                                "removedAt": "2026-12-02T13:02:00Z"
                            },
                            "event": {
                                "eventId": "ev-unplace",
                                "blockId": "blk-1",
                                "eventKind": "unplaced",
                                "actorKind": "agent",
                                "actorId": "ag-6",
                                "occurredAt": "2026-12-02T13:02:00Z"
                            }
                        }),
                    ),
                    6 => (
                        "200 OK",
                        json!({
                            "blockId": "blk-1",
                            "transferred": true,
                            "oldHomeContainerId": "page-a",
                            "oldHomeContainerKind": "page",
                            "newHomeContainerId": "page-b",
                            "newHomeContainerKind": "page",
                            "widensExposure": false,
                            "placement": null,
                            "event": null
                        }),
                    ),
                    _ => (
                        "200 OK",
                        json!({
                            "events": [{
                                "eventId": "ev-place",
                                "blockId": "blk-1",
                                "eventKind": "placed",
                                "actorKind": "agent",
                                "actorId": "ag-6",
                                "occurredAt": "2026-12-02T13:00:00Z"
                            }]
                        }),
                    ),
                };
                let encoded = payload.to_string();
                write!(
                    socket,
                    "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{encoded}",
                    encoded.len()
                )
                .unwrap();
            }
            seen
        });

        let sp = Some(space_id.to_string());
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::List {
                container: "page-a".into(),
                space: sp.clone(),
                order: Some(BlockListOrder::Position),
                search: None,
                limit: Some(10),
                json: false,
            },
        )
        .await
        .unwrap();
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::Read {
                container: "page-a".into(),
                block: "blk-1".into(),
                space: sp.clone(),
                json: true,
            },
        )
        .await
        .unwrap();
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::Place {
                container: "page-b".into(),
                block: "blk-1".into(),
                space: sp.clone(),
                role: Some(BlockRole::Body),
                after: Some("blk-0".into()),
                under: None,
                heading_slug: None,
                json: false,
            },
        )
        .await
        .unwrap();
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::Move {
                container: "page-b".into(),
                block: "blk-1".into(),
                space: sp.clone(),
                after: None,
                under: Some("blk-root".into()),
                role: Some(BlockRole::Pinned),
                json: false,
            },
        )
        .await
        .unwrap();
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::Edit {
                container: "page-b".into(),
                block: "blk-1".into(),
                space: sp.clone(),
                body: Some("updated body".into()),
                file: None,
                stdin: false,
                expected_version: Some(3),
                json: false,
            },
        )
        .await
        .unwrap();
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::Unplace {
                container: "page-b".into(),
                block: "blk-1".into(),
                space: sp.clone(),
                json: false,
            },
        )
        .await
        .unwrap();
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::TransferHome {
                block: "blk-1".into(),
                target_container: "page-b".into(),
                space: sp.clone(),
                confirm_exposure_widening: false,
                remove_from_old_home: true,
                role: None,
                after: None,
                under: None,
                json: false,
            },
        )
        .await
        .unwrap();
        cmd_block(
            &hub,
            "test-block-token",
            BlockCommand::Events {
                container: "page-b".into(),
                block: Some("blk-1".into()),
                space: sp,
                limit: Some(5),
                json: false,
            },
        )
        .await
        .unwrap();

        let seen = server.join().unwrap();
        assert_eq!(seen.len(), 8);
        assert!(seen[0].0.starts_with(&format!(
            "GET /api/spaces/{space_id}/containers/page-a/blocks?order=position&limit=10 "
        )));
        assert!(seen[1].0.starts_with(&format!(
            "GET /api/spaces/{space_id}/containers/page-a/blocks/blk-1 "
        )));
        assert!(seen[2].0.starts_with(&format!(
            "POST /api/spaces/{space_id}/containers/page-b/blocks/place "
        )));
        assert_eq!(
            seen[2].1,
            json!({ "blockId": "blk-1", "role": "body", "afterBlockId": "blk-0" })
        );
        assert!(seen[3].0.starts_with(&format!(
            "POST /api/spaces/{space_id}/containers/page-b/blocks/blk-1/move "
        )));
        assert_eq!(
            seen[3].1,
            json!({ "role": "pinned", "underBlockId": "blk-root" })
        );
        assert!(seen[4].0.starts_with(&format!(
            "PATCH /api/spaces/{space_id}/containers/page-b/blocks/blk-1 "
        )));
        assert_eq!(
            seen[4].1,
            json!({ "body": "updated body", "expectedVersion": 3 })
        );
        assert!(seen[5].0.starts_with(&format!(
            "DELETE /api/spaces/{space_id}/containers/page-b/blocks/blk-1 "
        )));
        assert!(seen[6].0.starts_with(&format!(
            "POST /api/spaces/{space_id}/blocks/blk-1/transfer-home "
        )));
        assert_eq!(
            seen[6].1,
            json!({ "targetContainerId": "page-b", "keepInOldHome": false })
        );
        assert!(seen[7].0.starts_with(&format!(
            "GET /api/spaces/{space_id}/containers/page-b/block-events?blockId=blk-1&limit=5 "
        )));
    }
}
