#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NotionPrepareResp {
    space: protocol::SerializedSpace,
    created_space: bool,
    existing_page_count: usize,
    already_imported_count: usize,
    max_pages: usize,
    parent_page_id: Option<String>,
}

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NotionPageCounts {
    created: usize,
    updated: usize,
    skipped: usize,
    unchanged: usize,
}

impl NotionPageCounts {
    fn add(&mut self, other: &Self) {
        self.created += other.created;
        self.updated += other.updated;
        self.skipped += other.skipped;
        self.unchanged += other.unchanged;
    }
}

async fn post_notion_json<T: serde::de::DeserializeOwned>(
    hub_url: &str,
    route: &str,
    auth_token: &str,
    body: serde_json::Value,
) -> error::Result<T> {
    http::request_json(
        &with_route(hub_url, route),
        "POST",
        Some(auth_token),
        Some(body),
    )
    .await
}

fn notion_wrap_source_key(parent_page: Option<&str>, root_title: &str) -> String {
    format!(
        "notion-root:{}:{}",
        parent_page.unwrap_or("top"),
        root_title.to_lowercase()
    )
}

async fn prepare_notion_migration_target(
    hub_url: &str,
    auth_token: &str,
    space: Option<&str>,
    ws_name: &str,
    stable_key: &str,
    parent_page: Option<&str>,
    candidate_keys: &[String],
) -> error::Result<NotionPrepareResp> {
    let prep_body = if let Some(space_id) = space {
        serde_json::json!({
            "mode": "existing_space",
            "spaceId": space_id,
            "parentPageId": parent_page,
            "plannedTotalPages": candidate_keys.len(),
            "candidateSourceKeys": candidate_keys,
        })
    } else {
        serde_json::json!({
            "mode": "new_space",
            "spaceName": ws_name,
            "importKey": stable_key,
            "plannedTotalPages": candidate_keys.len(),
            "candidateSourceKeys": candidate_keys,
        })
    };
    post_notion_json(
        hub_url,
        HubRoutes::MIGRATIONS_NOTION_PREPARE,
        auth_token,
        prep_body,
    )
    .await
}

fn report_notion_migration_header(
    kind: &str,
    prepared: &NotionPrepareResp,
    failures: usize,
    failure_label: &str,
) {
    if failures == 0 {
        println!(
            "{} Migrated Notion {kind} into space {} ({}){}",
            "✓".green().bold(),
            prepared.space.name,
            prepared.space.id.dimmed(),
            if prepared.created_space { " [new]" } else { "" }
        );
    } else {
        eprintln!(
            "Notion {kind} migration into space {} ({}) {failure_label}",
            prepared.space.name, prepared.space.id
        );
    }
}

#[allow(clippy::too_many_arguments)]
async fn cmd_migrate_notion(
    hub_url: &str,
    token_override: Option<&str>,
    export_path: Option<PathBuf>,
    notion_token: Option<String>,
    from_space: Option<String>,
    space: Option<String>,
    space_name: Option<String>,
    import_key: Option<String>,
    parent_page: Option<String>,
    root_title: Option<String>,
    restricted: bool,
    on_duplicate: NotionDuplicatePolicy,
    dry_run: bool,
) -> error::Result<()> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct DiscoverItem {
        id: String,
        kind: String,
        title: String,
        parent_id: Option<String>,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct DiscoverResp {
        workspace_name: Option<String>,
        items: Vec<DiscoverItem>,
        has_more: bool,
        next_cursor: Option<String>,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct DiscoveredChild {
        id: String,
        kind: String,
        title: String,
        parent_id: String,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct SyncFailed {
        title: String,
        error: String,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct SyncResp {
        #[serde(flatten)]
        counts: NotionPageCounts,
        discovered_children: Vec<DiscoveredChild>,
        media_uploaded: usize,
        warnings: Vec<String>,
        failed: Vec<SyncFailed>,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct MediaUploadResp {
        url: String,
        inline_image: bool,
    }

    let dup_str = match on_duplicate {
        NotionDuplicatePolicy::Skip => "skip",
        NotionDuplicatePolicy::Update => "update",
    };
    let access_mode = if restricted { "restricted" } else { "open" };
    let clean_root_title = root_title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    if let Some(export_path) = export_path {
        let loaded = slack_migrate::notion::load_notion_export(&export_path)?;
        let ws_name = space_name
            .clone()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| loaded.workspace_name.clone());
        let db_count = loaded
            .pages
            .iter()
            .filter(|p| p.source_kind == "database")
            .count();
        println!(
            "{} Notion export prepared: {} pages ({} databases), {} attachments",
            "✓".green().bold(),
            loaded.pages.len(),
            db_count,
            loaded.binary_by_lower_path.len()
        );
        for warning in &loaded.warnings {
            eprintln!("  warning: {warning}");
        }
        if dry_run {
            println!("Dry run only. No data was written.");
            return Ok(());
        }

        let auth_token = resolve_auth_token(token_override, hub_url).await?;
        let stable_key =
            import_key.unwrap_or_else(|| format!("cli-export:{ws_name}:{}", export_path.display()));
        let wrap_source_key = clean_root_title
            .as_deref()
            .map(|wt| notion_wrap_source_key(parent_page.as_deref(), wt));
        let candidate_keys: Vec<String> = wrap_source_key
            .iter()
            .cloned()
            .chain(loaded.pages.iter().map(|p| p.source_key.clone()))
            .collect();
        let prepared = prepare_notion_migration_target(
            hub_url,
            &auth_token,
            space.as_deref(),
            &ws_name,
            &stable_key,
            parent_page.as_deref(),
            &candidate_keys,
        )
        .await?;

        let (by_path, by_notion_id, row_pages_by_db) =
            slack_migrate::notion::build_export_page_maps(&prepared.space.id, &loaded.pages);
        let mut final_pages: Vec<slack_migrate::notion::NotionMigrationPagePayload> = Vec::new();
        if let (Some(wt), Some(wk)) = (&clean_root_title, &wrap_source_key) {
            final_pages.push(slack_migrate::notion::NotionMigrationPagePayload {
                source_key: wk.clone(),
                parent_source_key: None,
                title: wt.clone(),
                body: format!("Imported from Notion ({}).", loaded.workspace_name),
                source_kind: Some("folder".to_string()),
                preserve_existing: None,
            });
        }

        let http_client = xmatrix_cli_core::http::client()?;
        let empty_rows = std::collections::HashMap::new();
        let empty_assets = std::collections::HashMap::new();
        let mut media_uploaded = 0usize;
        let mut attachment_failed_pages = 0usize;
        let mut warnings = Vec::new();

        for page in &loaded.pages {
            let raw_md = if page.source_kind == "database" {
                let row_map = row_pages_by_db.get(&page.source_key).unwrap_or(&empty_rows);
                slack_migrate::notion::csv_to_markdown_table(&page.raw_body, row_map)
            } else {
                page.raw_body.clone()
            };

            let mut referenced = Vec::new();
            let _ = slack_migrate::notion::rewrite_export_markdown(
                &raw_md,
                &page.export_path,
                &by_path,
                &by_notion_id,
                &empty_assets,
                &mut referenced,
            );

            let mut uploaded_for_page = std::collections::HashMap::new();
            let mut attachment_failed = false;
            for asset_path in referenced {
                let lower = asset_path.to_ascii_lowercase();
                let Some((orig_path, bytes)) = loaded.binary_by_lower_path.get(&lower) else {
                    continue;
                };
                let filename = orig_path.rsplit('/').next().unwrap_or("attachment");
                let mut url = format!(
                    "{}?spaceId={}&sourceKey={}&filename={}",
                    with_route(hub_url, HubRoutes::MIGRATIONS_NOTION_MEDIA),
                    urlencoding::encode(&prepared.space.id),
                    urlencoding::encode(&page.source_key),
                    urlencoding::encode(filename)
                );
                if let Some(ref pp) = prepared.parent_page_id {
                    url.push_str(&format!("&parentPageId={}", urlencoding::encode(pp)));
                }
                match http_client
                    .post(&url)
                    .header("authorization", format!("Bearer {auth_token}"))
                    .header("content-type", "application/octet-stream")
                    .body(bytes.clone())
                    .send()
                    .await
                {
                    Ok(r) if r.status().is_success() => match r.json::<MediaUploadResp>().await {
                        Ok(parsed) => {
                            uploaded_for_page.insert(lower, (parsed.url, parsed.inline_image));
                            media_uploaded += 1;
                        }
                        Err(_) => {
                            attachment_failed = true;
                            warnings.push(format!(
                                "Attachment \"{orig_path}\" returned invalid upload metadata"
                            ));
                        }
                    },
                    Ok(r) => {
                        attachment_failed = true;
                        warnings.push(format!(
                            "Attachment \"{orig_path}\" failed (HTTP {})",
                            r.status()
                        ));
                    }
                    Err(err) => {
                        attachment_failed = true;
                        warnings.push(format!("Attachment \"{orig_path}\" failed: {err}"));
                    }
                }
            }

            let rewritten = slack_migrate::notion::rewrite_export_markdown(
                &raw_md,
                &page.export_path,
                &by_path,
                &by_notion_id,
                &uploaded_for_page,
                &mut Vec::new(),
            );
            if attachment_failed {
                attachment_failed_pages += 1;
            }
            final_pages.push(slack_migrate::notion::NotionMigrationPagePayload {
                source_key: page.source_key.clone(),
                parent_source_key: page
                    .parent_source_key
                    .clone()
                    .or_else(|| wrap_source_key.clone()),
                title: page.title.clone(),
                body: rewritten,
                source_kind: Some(page.source_kind.clone()),
                preserve_existing: attachment_failed.then_some(true),
            });
        }

        let mut counts = NotionPageCounts::default();
        for (idx, chunk) in final_pages.chunks(50).enumerate() {
            let mut body = serde_json::json!({
                "spaceId": prepared.space.id,
                "parentPageId": prepared.parent_page_id,
                "accessMode": access_mode,
                "onDuplicate": dup_str,
                "pages": chunk,
            });
            if idx == 0 {
                body["plannedNewPages"] = serde_json::json!(
                    final_pages
                        .len()
                        .saturating_sub(prepared.already_imported_count)
                );
            }
            let res: NotionPageCounts = post_notion_json(
                hub_url,
                HubRoutes::MIGRATIONS_NOTION_IMPORT_BATCH,
                &auth_token,
                body,
            )
            .await?;
            counts.add(&res);
        }

        report_notion_migration_header(
            "export",
            &prepared,
            attachment_failed_pages,
            &format!("completed with {attachment_failed_pages} page(s) with failed attachments"),
        );
        println!(
            "  Pages: {} created, {} updated, {} skipped/unchanged  Attachments: {media_uploaded}",
            counts.created,
            counts.updated,
            counts.skipped + counts.unchanged
        );
        for w in warnings {
            eprintln!("  warning: {w}");
        }
        if attachment_failed_pages > 0 {
            return Err(error::CliError::Launch(format!(
                "Notion export migration failed {attachment_failed_pages} page attachment upload(s)"
            )));
        }
        return Ok(());
    }

    // Online Notion API migration (via --from-space or --notion-token)
    if from_space.is_none() && notion_token.is_none() {
        return Err(error::CliError::Launch(
            "Provide an export .zip/directory path, --from-space <spaceId>, or --notion-token <token>".into(),
        ));
    }
    let auth_token = resolve_auth_token(token_override, hub_url).await?;
    let mut discovered_items: Vec<DiscoverItem> = Vec::new();
    let mut seen_ids = std::collections::HashSet::new();
    let mut ws_name_detected: Option<String> = None;
    let mut cursor: Option<String> = None;

    for _ in 0..50 {
        let mut body = serde_json::Map::new();
        for (k, v) in [
            ("sourceSpaceId", from_space.as_ref()),
            ("notionToken", notion_token.as_ref()),
            ("cursor", cursor.as_ref()),
        ] {
            if let Some(val) = v {
                body.insert(k.into(), serde_json::json!(val));
            }
        }
        let resp: DiscoverResp = post_notion_json(
            hub_url,
            HubRoutes::MIGRATIONS_NOTION_DISCOVER,
            &auth_token,
            serde_json::Value::Object(body),
        )
        .await?;
        ws_name_detected = ws_name_detected.or(resp.workspace_name);
        for item in resp.items {
            if seen_ids.insert(item.id.clone()) {
                discovered_items.push(item);
            }
        }
        if !resp.has_more || resp.next_cursor.is_none() {
            break;
        }
        cursor = resp.next_cursor;
    }

    let ws_name = space_name
        .filter(|s| !s.trim().is_empty())
        .or(ws_name_detected)
        .unwrap_or_else(|| "Notion Workspace".to_string());
    println!(
        "{} Notion workspace discovered ({ws_name}): {} items from search (nested children & database rows will also be traversed)",
        "✓".green().bold(),
        discovered_items.len()
    );
    if dry_run {
        println!("Dry run only. No data was written.");
        return Ok(());
    }

    let stable_key = import_key.unwrap_or_else(|| format!("cli-api:{ws_name}"));
    let candidate_keys: Vec<String> = discovered_items
        .iter()
        .map(|i| format!("notion:{}", i.id))
        .collect();
    let prepared = prepare_notion_migration_target(
        hub_url,
        &auth_token,
        space.as_deref(),
        &ws_name,
        &stable_key,
        parent_page.as_deref(),
        &candidate_keys,
    )
    .await?;

    let mut effective_parent = prepared.parent_page_id.clone();
    if let Some(wt) = clean_root_title.as_deref() {
        let wk = notion_wrap_source_key(parent_page.as_deref(), wt);
        let _: NotionPageCounts = post_notion_json(
            hub_url,
            HubRoutes::MIGRATIONS_NOTION_IMPORT_BATCH,
            &auth_token,
            serde_json::json!({
                "spaceId": prepared.space.id,
                "parentPageId": prepared.parent_page_id,
                "accessMode": access_mode,
                "onDuplicate": dup_str,
                "pages": [{
                    "sourceKey": wk,
                    "parentSourceKey": null,
                    "title": wt,
                    "body": format!("Imported from Notion ({ws_name})."),
                }],
            }),
        )
        .await?;
        effective_parent = Some(protocol::notion_migrated_page_id(&prepared.space.id, &wk));
    }

    let ordered_initial = slack_migrate::notion::order_discovered_notion_items(
        discovered_items
            .into_iter()
            .map(|i| slack_migrate::notion::DiscoveredNotionItemInput {
                id: i.id,
                kind: i.kind,
                parent_id: i.parent_id,
                title: i.title,
            })
            .collect(),
    );
    let mut queue: Vec<(String, String, Option<String>, String)> = ordered_initial
        .into_iter()
        .map(|i| (i.id, i.kind, i.parent_source_key, i.title))
        .collect();
    let mut known: Vec<String> = seen_ids.iter().cloned().collect();
    let mut enqueued = seen_ids;

    let mut idx = 0usize;
    let mut counts = NotionPageCounts::default();
    let mut media_uploaded = 0usize;
    let mut extra_traversed = 0usize;
    let mut failed_total = 0usize;
    let max_remaining = prepared
        .max_pages
        .saturating_sub(prepared.existing_page_count)
        .saturating_add(prepared.already_imported_count);

    while idx < queue.len() {
        let end = (idx + 3).min(queue.len());
        let batch_items: Vec<serde_json::Value> = queue[idx..end]
            .iter()
            .map(|(nid, kind, pkey, title)| {
                serde_json::json!({
                    "notionId": nid,
                    "kind": kind,
                    "parentSourceKey": pkey,
                    "titleHint": title,
                })
            })
            .collect();
        idx = end;

        let mut body = serde_json::json!({
            "targetSpaceId": prepared.space.id,
            "parentPageId": effective_parent,
            "accessMode": access_mode,
            "onDuplicate": dup_str,
            "knownNotionIds": known,
            "items": batch_items,
        });
        if let Some(ref sid) = from_space {
            body["sourceSpaceId"] = serde_json::json!(sid);
        }
        if let Some(ref tok) = notion_token {
            body["notionToken"] = serde_json::json!(tok);
        }
        let res: SyncResp = post_notion_json(
            hub_url,
            HubRoutes::MIGRATIONS_NOTION_SYNC_PAGES,
            &auth_token,
            body,
        )
        .await?;
        counts.add(&res.counts);
        media_uploaded += res.media_uploaded;
        for w in res.warnings {
            eprintln!("  warning: {w}");
        }
        for f in res.failed {
            failed_total += 1;
            eprintln!("  failed: {} ({})", f.title, f.error);
        }
        for child in res.discovered_children {
            if enqueued.insert(child.id.clone()) && queue.len() < max_remaining {
                known.push(child.id.clone());
                extra_traversed += 1;
                queue.push((
                    child.id,
                    child.kind,
                    Some(format!("notion:{}", child.parent_id)),
                    child.title,
                ));
            }
        }
    }

    report_notion_migration_header(
        "workspace",
        &prepared,
        failed_total,
        &format!("finished with {failed_total} failed item(s)"),
    );
    println!(
        "  Pages: {} created, {} updated, {} skipped/unchanged, {failed_total} failed  Extra traversed: {extra_traversed}  Attachments: {media_uploaded}",
        counts.created,
        counts.updated,
        counts.skipped + counts.unchanged
    );
    if failed_total > 0 {
        return Err(error::CliError::Launch(format!(
            "Notion workspace migration finished with {failed_total} failed item(s)"
        )));
    }
    Ok(())
}
