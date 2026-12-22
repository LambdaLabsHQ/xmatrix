use std::fmt::Write as _;

use colored::Colorize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};
use xmatrix_cli_args::{BlockCommand, BlockListOrder, BlockRole};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::hub_client::{
    HubClient, emit_json_or, enc, put_opt_str, space_path, str_map, with_query,
};
use xmatrix_cli_core::wire_struct;

use crate::page::{read_body_for, resolve_space};

const BODY_PREVIEW_MAX_CHARS: usize = 120;

wire_struct! {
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
        parent_block_id?: String,
        role: String,
        local_sequence: u64,
        heading_slug?: String,
        updated_at: String,
        can_edit_content: bool,
        can_move_or_unplace: bool,
    }

    struct ListBlocksResponse {
        container_id?: String,
        container_kind?: String,
        blocks: Vec<PlacedBlockView>,
    }

    struct ReadBlockResponse {
        block: PlacedBlockView,
    }

    struct ContainerBlockPlacement {
        container_id: String,
        container_kind: String,
        block_id: String,
        home_container_id: String,
        position: String,
        role: String,
        local_sequence: u64,
        removed_at?: String,
    }

    struct ContainerBlockEvent {
        event_id: String,
        block_id: String,
        event_kind: String,
        actor_kind: String,
        actor_id: String,
        from_position?: String,
        to_position?: String,
        target_kind?: String,
        target_block_id?: String,
        occurred_at: String,
    }

    struct PlacementMutationResponse {
        placement: ContainerBlockPlacement,
        event: ContainerBlockEvent,
    }

    struct NonHomeTargetRef {
        #[allow(dead_code)]
        container_id: String,
    }

    struct EditBlockResponse {
        kind: String,
        block_id: String,
        home_container_id: String,
        home_container_kind: String,
        entity_version: u64,
        revision: u64,
        non_home_targets?[]: NonHomeTargetRef,
    }

    struct TransferHomeResponse {
        block_id: String,
        transferred: bool,
        old_home_container_id: String,
        old_home_container_kind: String,
        new_home_container_id: String,
        new_home_container_kind: String,
        widens_exposure: bool,
        placement?: ContainerBlockPlacement,
        event?: ContainerBlockEvent,
    }

    struct ListEventsResponse {
        events: Vec<ContainerBlockEvent>,
    }
}

fn container_blocks_route(space: &str, container: &str) -> String {
    space_path(space, &format!("/containers/{}/blocks", enc(container)))
}

fn list_blocks_route(
    space: &str,
    container: &str,
    order: Option<BlockListOrder>,
    search: Option<&str>,
    limit: Option<u32>,
) -> String {
    let base = container_blocks_route(space, container);
    let limit_str = limit.map(|n| n.to_string());
    let (path, order_val) = match search {
        Some(_) => (format!("{base}/search"), None),
        None => (base, order.map(BlockListOrder::as_str)),
    };
    with_query(
        &path,
        &[
            ("q", search),
            ("order", order_val),
            ("limit", limit_str.as_deref()),
        ],
    )
}

fn single_block_route(space: &str, container: &str, block: &str) -> String {
    format!(
        "{}/{}",
        container_blocks_route(space, container),
        enc(block)
    )
}

fn block_events_route(
    space: &str,
    container: &str,
    block: Option<&str>,
    limit: Option<u32>,
) -> String {
    let limit_str = limit.map(|n| n.to_string());
    with_query(
        &space_path(
            space,
            &format!("/containers/{}/block-events", enc(container)),
        ),
        &[
            ("blockId", block.map(str::trim).filter(|v| !v.is_empty())),
            ("limit", limit_str.as_deref()),
        ],
    )
}

fn anchor_map(
    role: Option<BlockRole>,
    after: Option<&str>,
    under: Option<&str>,
) -> Map<String, Value> {
    str_map(&[
        ("role", role.map(BlockRole::as_str)),
        ("afterBlockId", after),
        ("underBlockId", under),
    ])
}

fn place_payload(
    block: &str,
    role: Option<BlockRole>,
    after: Option<&str>,
    under: Option<&str>,
    heading_slug: Option<&str>,
) -> Value {
    let mut body = anchor_map(role, after, under);
    body.insert("blockId".into(), json!(block));
    put_opt_str(&mut body, "headingSlug", heading_slug);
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
    let mut body = anchor_map(role, after, under);
    body.insert("targetContainerId".into(), json!(target_container));
    if confirm_exposure_widening {
        body.insert("confirmExposureWidening".into(), json!(true));
    }
    if remove_from_old_home {
        body.insert("keepInOldHome".into(), json!(false));
    }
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
    let cid = response
        .container_id
        .as_deref()
        .unwrap_or(container_fallback);
    if response.blocks.is_empty() {
        return format!("(no blocks in container {cid})\n");
    }
    let kind_pfx = response
        .container_kind
        .as_deref()
        .map(|k| format!("{k}:"))
        .unwrap_or_default();
    let mut out = format!(
        "container: {kind_pfx}{cid} · {} block(s)\n",
        response.blocks.len()
    );
    for b in &response.blocks {
        let mut flags = Vec::new();
        if b.is_external_placement {
            flags.push(format!(
                "external home={}:{}",
                b.home_container_kind, b.home_container_id
            ));
        }
        flags.push(if b.can_edit_content {
            "can-edit".into()
        } else {
            "read-only".into()
        });
        if b.can_move_or_unplace {
            flags.push("can-move".into());
        }
        if let Some(slug) = b.heading_slug.as_deref().filter(|s| !s.is_empty()) {
            flags.push(format!("#{slug}"));
        }
        let _ = writeln!(
            out,
            "- {} [{}/{}] v{} pos={} seq={} [{}]",
            b.block_id,
            b.block_kind,
            b.role,
            b.entity_version,
            b.position,
            b.local_sequence,
            flags.join(" · ")
        );
        let preview = body_preview(&b.body);
        if !preview.is_empty() {
            let _ = writeln!(out, "  {preview}");
        }
    }
    out
}

fn render_block_read(b: &PlacedBlockView) -> String {
    let opt = |k: &str, v: Option<&str>| {
        v.filter(|s| !s.is_empty())
            .map(|s| format!("{k}: {s}\n"))
            .unwrap_or_default()
    };
    let trail = if b.body.ends_with('\n') { "" } else { "\n" };
    format!(
        "---\nblockId: {}\ncontainer: {}:{}\nhome: {}:{}\nisExternalPlacement: {}\n\
         blockKind: {}\nrole: {}\nentityVersion: {}\nposition: {}\nlocalSequence: {}\n\
         {}{}author: {}:{}\ncanEditContent: {}\ncanMoveOrUnplace: {}\n\
         updatedAt: {}\n---\n{}{trail}",
        b.block_id,
        b.container_kind,
        b.container_id,
        b.home_container_kind,
        b.home_container_id,
        b.is_external_placement,
        b.block_kind,
        b.role,
        b.entity_version,
        b.position,
        b.local_sequence,
        opt("parentBlockId", b.parent_block_id.as_deref()),
        opt("headingSlug", b.heading_slug.as_deref()),
        b.author_kind,
        b.author_id,
        b.can_edit_content,
        b.can_move_or_unplace,
        b.updated_at,
        b.body,
    )
}

fn render_placement_mutation(verb: &str, r: &PlacementMutationResponse) -> String {
    let (p, e) = (&r.placement, &r.event);
    let removed = p
        .removed_at
        .as_deref()
        .map(|ts| format!(", removedAt={ts}"))
        .unwrap_or_default();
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

fn render_edit_result(r: &EditBlockResponse) -> String {
    let (prefix, fanout) = if r.kind == "suggestion" {
        ("Proposed suggestion for block", String::new())
    } else if r.non_home_targets.is_empty() {
        ("Edited block", String::new())
    } else {
        (
            "Edited block",
            format!(
                ", fanned out to {} non-home container(s)",
                r.non_home_targets.len()
            ),
        )
    };
    format!(
        "{} {prefix} {} (home={}:{}, v{}, r{}{fanout})\n",
        "✓".green().bold(),
        r.block_id,
        r.home_container_kind,
        r.home_container_id,
        r.entity_version,
        r.revision
    )
}

fn render_transfer_home_result(r: &TransferHomeResponse) -> String {
    if !r.transferred {
        return format!(
            "{} Block {} is already homed in {}:{}\n",
            "✓".green().bold(),
            r.block_id,
            r.new_home_container_kind,
            r.new_home_container_id
        );
    }
    let widened = if r.widens_exposure {
        " [exposure widened]"
    } else {
        ""
    };
    let placement = r
        .placement
        .as_ref()
        .map(|p| {
            format!(
                " (role={}, pos={}, seq={})",
                p.role, p.position, p.local_sequence
            )
        })
        .unwrap_or_default();
    let event = r
        .event
        .as_ref()
        .map(|e| format!(" [event={}:{}]", e.event_kind, e.event_id))
        .unwrap_or_default();
    format!(
        "{} Transferred home of block {}: {}:{} -> {}:{}{widened}{placement}{event}\n",
        "✓".green().bold(),
        r.block_id,
        r.old_home_container_kind,
        r.old_home_container_id,
        r.new_home_container_kind,
        r.new_home_container_id
    )
}

fn render_block_events(events: &[ContainerBlockEvent]) -> String {
    if events.is_empty() {
        return "(no block placement events)\n".into();
    }
    let mut out = String::new();
    for e in events {
        let mut details = Vec::new();
        match (e.from_position.as_deref(), e.to_position.as_deref()) {
            (Some(from), Some(to)) => details.push(format!("pos {from} -> {to}")),
            (None, Some(to)) => details.push(format!("pos={to}")),
            (Some(from), None) => details.push(format!("from pos={from}")),
            (None, None) => {}
        }
        if let (Some(k), Some(t)) = (e.target_kind.as_deref(), e.target_block_id.as_deref()) {
            details.push(format!("{k}:{t}"));
        }
        let suffix = if details.is_empty() {
            String::new()
        } else {
            format!(" ({})", details.join(", "))
        };
        let _ = writeln!(
            out,
            "- {} {} block={} by={}:{}{suffix} [{}]",
            e.occurred_at, e.event_kind, e.block_id, e.actor_kind, e.actor_id, e.event_id
        );
    }
    out
}

async fn run_block_req<T: DeserializeOwned>(
    api: HubClient<'_>,
    space: Option<String>,
    json_out: bool,
    method: &str,
    route: impl FnOnce(&str) -> String,
    body: Option<Value>,
    render: impl FnOnce(&T) -> String,
) -> error::Result<()> {
    let space = resolve_space(api.url, api.token, space).await?;
    let raw: Value = api.request(method, &route(&space), body).await?;
    if json_out {
        return emit_json_or(true, &raw, || {});
    }
    print!("{}", render(&serde_json::from_value::<T>(raw)?));
    Ok(())
}

pub async fn cmd_block(hub_url: &str, token: &str, command: BlockCommand) -> error::Result<()> {
    let api = HubClient::new(hub_url, token);
    match command {
        BlockCommand::List {
            container,
            space,
            order,
            search,
            limit,
            json,
        } => {
            let q = search
                .map(|s| {
                    let t = s.trim().to_string();
                    (!t.is_empty()).then_some(t).ok_or_else(|| {
                        CliError::Launch("block list --search needs words to find".into())
                    })
                })
                .transpose()?;
            run_block_req::<ListBlocksResponse>(
                api,
                space,
                json,
                "GET",
                |sp| list_blocks_route(sp, &container, order, q.as_deref(), limit),
                None,
                |r| render_block_list(&container, r),
            )
            .await
        }
        BlockCommand::Read { target } => {
            run_block_req::<ReadBlockResponse>(
                api,
                target.space,
                target.json,
                "GET",
                |sp| single_block_route(sp, &target.container, &target.block),
                None,
                |r| render_block_read(&r.block),
            )
            .await
        }
        BlockCommand::Place {
            target,
            placement,
            heading_slug,
        } => {
            let body = place_payload(
                &target.block,
                placement.role,
                placement.after.as_deref(),
                placement.under.as_deref(),
                heading_slug.as_deref(),
            );
            run_block_req::<PlacementMutationResponse>(
                api,
                target.space,
                target.json,
                "POST",
                |sp| format!("{}/place", container_blocks_route(sp, &target.container)),
                Some(body),
                |r| render_placement_mutation("Placed", r),
            )
            .await
        }
        BlockCommand::Move { target, placement } => {
            let body = Value::Object(anchor_map(
                placement.role,
                placement.after.as_deref(),
                placement.under.as_deref(),
            ));
            run_block_req::<PlacementMutationResponse>(
                api,
                target.space,
                target.json,
                "POST",
                |sp| {
                    format!(
                        "{}/move",
                        single_block_route(sp, &target.container, &target.block)
                    )
                },
                Some(body),
                |r| render_placement_mutation("Moved", r),
            )
            .await
        }
        BlockCommand::Unplace { target } => {
            run_block_req::<PlacementMutationResponse>(
                api,
                target.space,
                target.json,
                "DELETE",
                |sp| single_block_route(sp, &target.container, &target.block),
                None,
                |r| render_placement_mutation("Unplaced", r),
            )
            .await
        }
        BlockCommand::Edit {
            target,
            input,
            expected_version,
        } => {
            let body_text = read_body_for("block body", input.body, input.file, input.stdin)?;
            let mut payload = Map::from_iter([("body".into(), json!(body_text))]);
            if let Some(v) = expected_version {
                payload.insert("expectedVersion".into(), json!(v));
            }
            run_block_req::<EditBlockResponse>(
                api,
                target.space,
                target.json,
                "PATCH",
                |sp| single_block_route(sp, &target.container, &target.block),
                Some(Value::Object(payload)),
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
            placement,
            json,
        } => {
            let body = transfer_home_payload(
                &target_container,
                confirm_exposure_widening,
                remove_from_old_home,
                placement.role,
                placement.after.as_deref(),
                placement.under.as_deref(),
            );
            run_block_req::<TransferHomeResponse>(
                api,
                space,
                json,
                "POST",
                |sp| space_path(sp, &format!("/blocks/{}/transfer-home", enc(&block))),
                Some(body),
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
            run_block_req::<ListEventsResponse>(
                api,
                space,
                json,
                "GET",
                |sp| block_events_route(sp, &container, block.as_deref(), limit),
                None,
                |r| render_block_events(&r.events),
            )
            .await
        }
    }
}

#[cfg(test)]
mod block_tests {
    use super::*;

    fn sample_block_json(external: bool) -> Value {
        let mut v: Value = serde_json::from_str(
            r#"{"blockId":"blk-1","containerId":"page-b","containerKind":"page","homeContainerId":"page-b","homeContainerKind":"page","isExternalPlacement":false,"blockKind":"section","entityVersion":3,"contentHash":"abc123","body":"Ship unified\nblocks cleanly.","payloadBundleBase64":null,"authorKind":"user","authorId":"u-1","position":"V","parentBlockId":null,"role":"body","localSequence":2,"headingSlug":"status","placedAt":"2026-12-02T13:00:00Z","updatedAt":"2026-12-02T13:05:00Z","editedAt":null,"recalledAt":null,"canEditContent":true,"canMoveOrUnplace":true}"#,
        )
        .unwrap();
        if external {
            v["homeContainerId"] = json!("chan-a");
            v["homeContainerKind"] = json!("channel");
            v["isExternalPlacement"] = json!(true);
            v["canEditContent"] = json!(false);
        }
        v
    }

    #[test]
    fn route_payload_and_renderer_contracts() {
        colored::control::set_override(false);

        // Edge cases not already exercised end-to-end by `cmd_block_exercises_all_phase4_routes_over_http`.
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
            place_payload(
                "b-1",
                Some(BlockRole::Pinned),
                Some("b-0"),
                None,
                Some("overview")
            ),
            json!({"blockId": "b-1", "role": "pinned", "afterBlockId": "b-0", "headingSlug": "overview"})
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
            json!({"targetContainerId": "page-target", "confirmExposureWidening": true,
                "keepInOldHome": false, "role": "stream", "afterBlockId": "b-prev"})
        );
        assert_eq!(
            transfer_home_payload("page-target", false, false, None, None, None),
            json!({"targetContainerId": "page-target"})
        );

        let list_out = render_block_list(
            "page-b",
            &serde_json::from_value(json!({"containerId": "page-b", "containerKind": "page", "blocks": [sample_block_json(true)]})).unwrap(),
        );
        assert!(list_out.contains("container: page:page-b · 1 block(s)"));
        assert!(list_out.contains("- blk-1 [section/body] v3 pos=V seq=2 [external home=channel:chan-a · read-only · can-move · #status]"));
        assert!(list_out.contains("  Ship unified blocks cleanly.\n"));

        let read_resp: ReadBlockResponse =
            serde_json::from_value(json!({"block": sample_block_json(false)})).unwrap();
        let read_out = render_block_read(&read_resp.block);
        assert!(
            read_out
                .starts_with("---\nblockId: blk-1\ncontainer: page:page-b\nhome: page:page-b\n")
        );
        assert!(read_out.contains("canEditContent: true\ncanMoveOrUnplace: true\n"));
        assert!(read_out.ends_with("---\nShip unified\nblocks cleanly.\n"));

        fn parse<T: serde::de::DeserializeOwned>(s: &str) -> T {
            serde_json::from_str(s).unwrap()
        }
        let placed_out = render_placement_mutation(
            "Placed",
            &parse(
                r#"{"placement":{"spaceId":"sp-1","containerId":"page-b","containerKind":"page","blockId":"blk-1","homeContainerId":"chan-a","position":"V","parentBlockId":null,"role":"body","localSequence":4,"placedAt":"2026-12-02T13:00:00Z","updatedAt":"2026-12-02T13:00:00Z"},"event":{"eventId":"ev-1","blockId":"blk-1","eventKind":"placed","actorKind":"agent","actorId":"ag-6","toPosition":"V","occurredAt":"2026-12-02T13:00:00Z"}}"#,
            ),
        );
        assert!(
            placed_out.contains("Placed block blk-1 in page:page-b")
                && placed_out.contains("home=chan-a, event=placed:ev-1")
        );

        assert!(render_edit_result(&parse(
            r#"{"kind":"edit","blockId":"blk-1","homeContainerId":"page-a","homeContainerKind":"page","entityVersion":2,"revision":2,"nonHomeTargets":[{"containerId":"page-b","containerKind":"page"}]}"#,
        )).contains("Edited block blk-1 (home=page:page-a, v2, r2, fanned out to 1 non-home container(s))"));
        assert!(render_edit_result(&parse(
            r#"{"kind":"suggestion","blockId":"blk-1","homeContainerId":"page-a","homeContainerKind":"page","entityVersion":2,"revision":3,"nonHomeTargets":[]}"#,
        )).contains("Proposed suggestion for block blk-1"));

        let tr_out = render_transfer_home_result(&parse(
            r#"{"blockId":"blk-1","transferred":true,"oldHomeContainerId":"page-a","oldHomeContainerKind":"page","newHomeContainerId":"page-b","newHomeContainerKind":"page","widensExposure":true,"placement":{"containerId":"page-b","containerKind":"page","blockId":"blk-1","homeContainerId":"page-b","position":"W","role":"body","localSequence":5},"event":{"eventId":"ev-2","blockId":"blk-1","eventKind":"home_transferred","actorKind":"user","actorId":"u-1","occurredAt":"2026-12-02T13:10:00Z"}}"#,
        ));
        assert!(
            tr_out.contains(
                "Transferred home of block blk-1: page:page-a -> page:page-b [exposure widened]"
            ) && tr_out.contains("[event=home_transferred:ev-2]")
        );

        let events_resp: ListEventsResponse = parse(
            r#"{"events":[{"eventId":"ev-3","blockId":"blk-1","eventKind":"moved","actorKind":"agent","actorId":"ag-6","fromPosition":"V","toPosition":"W","targetKind":"after","targetBlockId":"blk-0","occurredAt":"2026-12-02T13:05:00Z"}]}"#,
        );
        assert_eq!(
            render_block_events(&events_resp.events),
            "- 2026-12-02T13:05:00Z moved block=blk-1 by=agent:ag-6 (pos V -> W, after:blk-0) [ev-3]\n"
        );
    }

    #[tokio::test]
    async fn cmd_block_exercises_all_phase4_routes_over_http() {
        use BlockCommand as B;
        use std::net::TcpListener;
        use xmatrix_test_support::http as http_fixture;

        let _ = rustls::crypto::ring::default_provider().install_default();
        let sid = "11111111-1111-1111-1111-111111111111";
        let sp = || Some(sid.to_string());
        let (a, b, blk) = ("page-a", "page-b", "blk-1");
        let list_reply = json!({"containerId": a, "containerKind": "page", "blocks": [sample_block_json(false)]});
        let ok = json!({"ok": true});

        // Step 0 checks typed deserialization + render (`json: false`); steps 1..7 check raw JSON
        // emission while exercising every HTTP verb, route, bearer auth, and JSON request body.
        let tgt = |c: &str| xmatrix_cli_args::ContainerBlockTargetArgs {
            container: c.into(),
            block: blk.into(),
            space: sp(),
            json: true,
        };
        let steps: Vec<(BlockCommand, &str, Option<Value>)> = vec![
            (
                B::List {
                    container: a.into(),
                    space: sp(),
                    order: Some(BlockListOrder::Position),
                    search: None,
                    limit: Some(10),
                    json: false,
                },
                "GET containers/page-a/blocks?order=position&limit=10",
                None,
            ),
            (
                B::Read { target: tgt(a) },
                "GET containers/page-a/blocks/blk-1",
                None,
            ),
            (
                B::Place {
                    target: tgt(b),
                    placement: xmatrix_cli_args::BlockPlacementArgs {
                        role: Some(BlockRole::Body),
                        after: Some("blk-0".into()),
                        under: None,
                    },
                    heading_slug: None,
                },
                "POST containers/page-b/blocks/place",
                Some(json!({"blockId": blk, "role": "body", "afterBlockId": "blk-0"})),
            ),
            (
                B::Move {
                    target: tgt(b),
                    placement: xmatrix_cli_args::BlockPlacementArgs {
                        role: Some(BlockRole::Pinned),
                        after: None,
                        under: Some("blk-root".into()),
                    },
                },
                "POST containers/page-b/blocks/blk-1/move",
                Some(json!({"role": "pinned", "underBlockId": "blk-root"})),
            ),
            (
                B::Edit {
                    target: tgt(b),
                    input: xmatrix_cli_args::BodyInputArgs {
                        body: Some("updated body".into()),
                        file: None,
                        stdin: false,
                    },
                    expected_version: Some(3),
                },
                "PATCH containers/page-b/blocks/blk-1",
                Some(json!({"body": "updated body", "expectedVersion": 3})),
            ),
            (
                B::Unplace { target: tgt(b) },
                "DELETE containers/page-b/blocks/blk-1",
                None,
            ),
            (
                B::TransferHome {
                    block: blk.into(),
                    target_container: b.into(),
                    space: sp(),
                    confirm_exposure_widening: false,
                    remove_from_old_home: true,
                    placement: xmatrix_cli_args::BlockPlacementArgs {
                        role: None,
                        after: None,
                        under: None,
                    },
                    json: true,
                },
                "POST blocks/blk-1/transfer-home",
                Some(json!({"targetContainerId": b, "keepInOldHome": false})),
            ),
            (
                B::Events {
                    container: b.into(),
                    block: Some(blk.into()),
                    space: sp(),
                    limit: Some(5),
                    json: true,
                },
                "GET containers/page-b/block-events?blockId=blk-1&limit=5",
                None,
            ),
        ];

        let replies: Vec<_> = steps
            .iter()
            .enumerate()
            .map(|(i, (cmd, _, _))| {
                let status = if matches!(cmd, B::Place { .. }) {
                    "201 Created"
                } else {
                    "200 OK"
                };
                (status, if i == 0 { &list_reply } else { &ok }.to_string())
            })
            .collect();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let hub = format!("http://{}", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            replies
                .into_iter()
                .map(|(status, encoded)| {
                    let (mut socket, _) = listener.accept().unwrap();
                    let (headers, bytes) = http_fixture::read_request(&mut socket);
                    assert!(
                        headers
                            .to_ascii_lowercase()
                            .contains("authorization: bearer test-block-token")
                    );
                    let line = headers.lines().next().unwrap_or("").to_string();
                    let body = if bytes.is_empty() {
                        Value::Null
                    } else {
                        serde_json::from_slice(&bytes).unwrap()
                    };
                    http_fixture::write_response(
                        &mut socket,
                        status,
                        "application/json",
                        encoded.as_bytes(),
                    );
                    (line, body)
                })
                .collect::<Vec<_>>()
        });

        let mut expected = Vec::with_capacity(steps.len());
        for (command, verb_route, expected_body) in steps {
            let (verb, route) = verb_route.split_once(' ').unwrap();
            cmd_block(&hub, "test-block-token", command).await.unwrap();
            expected.push((format!("{verb} /api/spaces/{sid}/{route} "), expected_body));
        }
        for ((line, body), (prefix, exp_body)) in server.join().unwrap().into_iter().zip(expected) {
            assert!(
                line.starts_with(&prefix),
                "expected {prefix:?}, got {line:?}"
            );
            if let Some(exp) = exp_body {
                assert_eq!(body, exp);
            }
        }
    }
}
