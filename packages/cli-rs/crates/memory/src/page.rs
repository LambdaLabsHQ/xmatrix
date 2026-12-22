use std::collections::{BTreeMap, HashMap, HashSet};
use std::fmt::Write as _;
use std::io::{self, Write};
use std::path::PathBuf;

use colored::Colorize;
use futures_util::future::join3;
use futures_util::stream::{self, StreamExt};
use serde_json::{Value, json};
use xmatrix_cli_args::{
    BodyInputArgs, CrystallizeDeliveryArgs, PageCommand, PageCommentCommand, PageMigrationCommand,
    PageTargetArgs,
};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::hex::sha256_hex;
use xmatrix_cli_core::http;
use xmatrix_cli_core::hub_client::{
    HubClient, channel_path, emit_json_or, enc, put_flag, put_opt_str, space_path, str_map,
    with_query,
};
use xmatrix_cli_core::media_cache::{CachedMedia, LocalCopy, MEDIA_FETCH_CONCURRENCY};
use xmatrix_cli_core::page_media;
use xmatrix_cli_core::protocol::{channel_pages_route, with_route};
use xmatrix_cli_core::text_input::{self, TextRoutes, TextSource};
use xmatrix_cli_core::wire_struct;

wire_struct! {
    pub(crate) struct PageSummary {
        pub page_id: String,
        pub parent_page_id?: String,
        pub title: String,
        pub position: String,
        pub access_mode: String,
        pub head_revision: u64,
        pub agent_suggest_only~: bool,
        pub can_edit: bool,
        pub governance~: bool,
        pub summary?: PageSummaryLine,
    }

    pub(crate) struct PageSummaryLine {
        pub text: String,
    }

    pub(crate) struct PageSearchHit {
        pub page_id: String,
        pub title: String,
        pub block_id~: String,
        pub block_title~: String,
        pub snippet~: String,
    }

    pub(crate) struct PageAuthor {
        pub kind: String,
        pub label: String,
    }

    pub(crate) struct PageRevision {
        pub revision: u64,
        pub kind~: String,
        pub authors?[]: PageAuthor,
        pub conversation_ids?[]: String,
        pub created_at: String,
    }

    pub(crate) struct PageDocument {
        #[serde(flatten)]
        pub summary: PageSummary,
        pub body: String,
        pub revision_info: PageRevision,
    }

    pub(crate) struct PageAwareness {
        pub blocks?[]: PageBlockAwareness,
    }

    pub(crate) struct PageBlockAwareness {
        pub block_id: String,
        pub updated?: PageRevision,
        pub present?[]: PagePresent,
        pub discussions?[]: PageDiscussion,
        pub working?[]: PageWorkingAgent,
    }

    pub(crate) struct PageWorkingAgent {
        pub name: String,
        pub status: String,
        pub conversation_id: String,
    }

    pub(crate) struct PageDiscussion {
        pub link_id: String,
        pub conversation_id: String,
        pub quote: String,
    }

    pub(crate) struct PagePresent {
        pub name: String,
        pub kind: String,
        pub activity?: String,
        pub conversation_id?: String,
    }

    pub(crate) struct PageOutlineEntry {
        pub id: String,
        pub title: String,
        pub depth: usize,
        pub chars: usize,
    }

    struct PageSectionMark {
        id: String,
    }

    struct PagePartResponse {
        page: PageDocument,
        outline?: Vec<PageOutlineEntry>,
        section?: PageSectionMark,
    }

    struct EditResponse {
        revision: u64,
        kind: String,
        head_revision: u64,
        schedule_problems?[]: PageProgramProblem,
        removed_sections?[]: String,
        merged_conflicts~: u64,
        hygiene_warnings?[]: String,
    }

    struct PageProgramProblem {
        source: String,
        problem: String,
    }

    pub(crate) struct PageChanges {
        pub page_id: String,
        pub since: u64,
        pub head_revision: u64,
        pub revisions?[]: PageRevision,
        pub diff?[]: PageDiffPart,
    }

    pub(crate) struct PageDiffPart {
        pub kind: String,
        pub lines: Vec<String>,
    }

    pub(crate) struct PageMigrationView {
        pub state: String,
        pub version: u64,
        pub drafter?: PageAuthor,
        pub draft: PageMigrationDraftView,
    }

    pub(crate) struct PageMigrationDraftView {
        pub pages: Vec<PageMigrationDraftPageView>,
    }

    pub(crate) struct PageMigrationDraftPageView {
        pub key: String,
        pub parent_key?: String,
        pub title: String,
        pub sources: Vec<String>,
    }
}

const NO_PARTS: &str =
    "This Hub does not serve a page's outline or sections yet; read the whole page.";
const SECTION_HEADER: &str = "section: ";
const LIVE_WRITE_HINT: &str = "writeLive: in your reply, ⟦write page:";
const PAGE_READ_HEADER_KEYS: &[&str] = &[
    "pageId",
    "title",
    "revision",
    "headRevision",
    "canEdit",
    "lastEditedBy",
    "agentEdits",
    "blocks",
    "programs",
    "writeLive",
    "section",
    "edit",
];

pub(crate) const PAGE_TEXT_ROUTES: TextRoutes<'static> = TextRoutes {
    stdin: true,
    file_flag: Some("-f"),
};

pub(crate) fn render_page_search(hits: &[PageSearchHit]) -> String {
    let mut out = String::new();
    for h in hits {
        let (sec, anchor) = if h.block_id.is_empty() {
            (String::new(), String::new())
        } else {
            (format!(" › {}", h.block_title), format!("#{}", h.block_id))
        };
        let _ = writeln!(out, "- {}{sec} (page:{}{anchor})", h.title, h.page_id);
        let snippet = h.snippet.split_whitespace().collect::<Vec<_>>().join(" ");
        if !snippet.is_empty() && snippet != h.title {
            let _ = writeln!(out, "  {snippet}");
        }
    }
    out
}

fn read_header_open(page: &PageDocument) -> String {
    format!(
        "---\npageId: {}\ntitle: {}\nrevision: {}\nheadRevision: {}\ncanEdit: {}\n",
        page.summary.page_id,
        page.summary.title,
        page.revision_info.revision,
        page.summary.head_revision,
        page.summary.can_edit
    )
}

pub(crate) fn render_page_outline(page: &PageDocument, outline: &[PageOutlineEntry]) -> String {
    let mut out = read_header_open(page);
    out.push_str("outline: headings only; read one with --section <slug>\n---\n");
    for e in outline {
        if e.id.is_empty() {
            let _ = writeln!(out, "- (text before the first heading) · {} chars", e.chars);
        } else {
            let _ = writeln!(
                out,
                "{}- {} (#{}) · {} chars",
                "  ".repeat(e.depth.saturating_sub(1)),
                e.title,
                e.id,
                e.chars
            );
        }
    }
    out
}

pub(crate) fn render_page_section(page: &PageDocument, section: &str) -> String {
    let trail = if page.body.ends_with('\n') { "" } else { "\n" };
    format!(
        "{}{SECTION_HEADER}{section}\nedit: xmatrix page edit {} --base {} --section {section} -f <file>\n---\n{}{trail}",
        read_header_open(page),
        page.summary.page_id,
        page.revision_info.revision,
        page.body
    )
}

fn read_header_section(text: &str) -> Option<String> {
    let end = read_header_end(text)?;
    text[..end]
        .lines()
        .find_map(|l| l.strip_prefix(SECTION_HEADER))
        .map(|s| s.trim().to_string())
}

async fn read_page_part(api: HubClient<'_>, route: &str) -> error::Result<PagePartResponse> {
    let part: PagePartResponse = api.get(route).await?;
    if part.outline.is_none() && part.section.is_none() {
        return Err(CliError::Launch(NO_PARTS.into()));
    }
    Ok(part)
}

fn render_edit_effects(page: &str, base: u64, edited: &EditResponse) -> String {
    let mut out = String::new();
    if edited.merged_conflicts > 0 {
        let _ = writeln!(
            out,
            "⚠ Merged with {} concurrent conflict(s); both versions were kept on the page — \
             read with `xmatrix page read {page}` and combine them.",
            edited.merged_conflicts
        );
    }
    for s in &edited.removed_sections {
        let _ = writeln!(
            out,
            "⚠ Removed section \"{s}\" and everything under it. If that was not meant, \
             see it with: xmatrix page read {page} --revision {base}"
        );
    }
    for p in &edited.schedule_problems {
        let _ = writeln!(
            out,
            "⚠ This does not run as written: {}\n    {}",
            p.problem, p.source
        );
    }
    for w in &edited.hygiene_warnings {
        let _ = writeln!(out, "⚠ {w}");
    }
    out
}

fn run_conversation() -> Option<String> {
    xmatrix_cli_core::config::non_empty_env("XMATRIX_AUTO_JOIN_CHANNEL_ID")
}

pub(crate) async fn resolve_space(
    hub_url: &str,
    token: &str,
    space: Option<String>,
) -> error::Result<String> {
    if let Some(space) = space.filter(|v| !v.trim().is_empty()) {
        return xmatrix_cli_core::space_ref::resolve_space_ref(hub_url, token, &space).await;
    }
    let conv = run_conversation().ok_or_else(|| {
        CliError::Launch(
            "pass --space <space-id> (outside a Run there is no conversation to resolve it from)"
                .into(),
        )
    })?;
    HubClient::new(hub_url, token)
        .get_field(&channel_path(&conv, "/page-space"), "spaceId")
        .await
}

pub(crate) fn page_route(space: &str, page: &str) -> String {
    space_path(space, &format!("/pages/{}", enc(page)))
}

pub(crate) fn render_page_tree(pages: &[PageSummary], summaries: bool) -> String {
    let mut children: BTreeMap<Option<String>, Vec<&PageSummary>> = BTreeMap::new();
    for p in pages {
        children
            .entry(p.parent_page_id.clone())
            .or_default()
            .push(p);
    }
    for list in children.values_mut() {
        list.sort_by(|a, b| a.position.cmp(&b.position).then(a.page_id.cmp(&b.page_id)));
    }
    let known: HashSet<&str> = pages.iter().map(|p| p.page_id.as_str()).collect();
    let mut out = String::new();
    fn walk(
        out: &mut String,
        children: &BTreeMap<Option<String>, Vec<&PageSummary>>,
        parent: Option<String>,
        depth: usize,
        summaries: bool,
    ) {
        let Some(list) = children.get(&parent) else {
            return;
        };
        for p in list {
            let _ = writeln!(
                out,
                "{}- {} ({} · r{}){}{}{}",
                "  ".repeat(depth),
                p.title,
                p.page_id,
                p.head_revision,
                if p.governance { " [governance]" } else { "" },
                if p.access_mode == "restricted" {
                    " [restricted]"
                } else {
                    ""
                },
                if p.can_edit { "" } else { " [read-only]" },
            );
            if summaries && let Some(s) = &p.summary {
                let text = s.text.split_whitespace().collect::<Vec<_>>().join(" ");
                if !text.is_empty() {
                    let _ = writeln!(out, "{}{text}", "  ".repeat(depth + 1));
                }
            }
            if depth < 64 {
                walk(out, children, Some(p.page_id.clone()), depth + 1, summaries);
            }
        }
    }
    walk(&mut out, &children, None, 0, summaries);
    for parent in children.keys().flatten() {
        if !known.contains(parent.as_str()) {
            walk(&mut out, &children, Some(parent.clone()), 0, summaries);
        }
    }
    out
}

fn format_revision_line(r: &PageRevision) -> String {
    let authors = r
        .authors
        .iter()
        .map(|a| a.label.as_str())
        .collect::<Vec<_>>()
        .join(", ");
    match r.conversation_ids.first() {
        Some(conv) => format!(
            "r{} {} by {authors} in conversation {conv}",
            r.revision, r.created_at
        ),
        None => format!("r{} {} by {authors}", r.revision, r.created_at),
    }
}

pub(crate) fn render_page_changes(c: &PageChanges) -> String {
    let mut out = format!(
        "---\npageId: {}\nsince: {}\nheadRevision: {}\n",
        c.page_id, c.since, c.head_revision
    );
    if c.revisions.is_empty() {
        out.push_str("---\n(no changes)\n");
        return out;
    }
    out.push_str("revisions:\n");
    for r in &c.revisions {
        let _ = writeln!(out, "  {}", format_revision_line(r));
    }
    out.push_str("---\n");
    let last = c.diff.len().saturating_sub(1);
    for (idx, part) in c.diff.iter().enumerate() {
        match part.kind.as_str() {
            "added" => part.lines.iter().for_each(|l| {
                let _ = writeln!(out, "+ {l}");
            }),
            "removed" => part.lines.iter().for_each(|l| {
                let _ = writeln!(out, "- {l}");
            }),
            _ => {
                let head = (idx > 0).then(|| part.lines.first()).flatten();
                let tail = (idx < last && (part.lines.len() > 1 || head.is_none()))
                    .then(|| part.lines.last())
                    .flatten();
                let shown = usize::from(head.is_some()) + usize::from(tail.is_some());
                if let Some(l) = head {
                    let _ = writeln!(out, "  {l}");
                }
                if part.lines.len() > shown {
                    out.push_str("  …\n");
                }
                if let Some(l) = tail {
                    let _ = writeln!(out, "  {l}");
                }
            }
        }
    }
    out
}

pub(crate) fn render_page_awareness(awareness: &PageAwareness) -> String {
    let mut out = String::new();
    for b in &awareness.blocks {
        let mut lines = Vec::new();
        if let Some(u) = &b.updated {
            lines.push(format!("updated: {}", format_revision_line(u)));
        }
        for p in &b.present {
            let role = if p.kind == "agent" { " (Agent)" } else { "" };
            let conv = p
                .conversation_id
                .as_deref()
                .map(|c| format!(" in conversation {c}"))
                .unwrap_or_default();
            lines.push(format!(
                "{}: {}{role}{conv}",
                p.activity.as_deref().unwrap_or("viewing"),
                p.name
            ));
        }
        for a in &b.working {
            let state = if a.status == "busy" {
                "working"
            } else {
                "idle"
            };
            lines.push(format!(
                "{state}: {} (Agent) in conversation {}",
                a.name, a.conversation_id
            ));
        }
        for d in &b.discussions {
            let quote: String = d.quote.chars().take(80).collect();
            lines.push(format!(
                "discussion: \"{}\" in conversation {} (link {}; `xmatrix page resolve` once its outcome is in the page)",
                quote.replace('"', "'"),
                d.conversation_id,
                d.link_id
            ));
        }
        if lines.is_empty() {
            continue;
        }
        let name = if b.block_id.is_empty() {
            "(top)"
        } else {
            &b.block_id
        };
        let _ = writeln!(out, "  {name}:");
        for l in lines {
            let _ = writeln!(out, "    {l}");
        }
    }
    if out.is_empty() {
        out
    } else {
        format!("blocks:\n{out}")
    }
}

pub(crate) fn render_page_document(page: &PageDocument) -> String {
    render_page_document_with(page, None)
}

pub(crate) fn render_page_document_with(
    page: &PageDocument,
    awareness: Option<&PageAwareness>,
) -> String {
    let authors = page
        .revision_info
        .authors
        .iter()
        .map(|a| a.label.as_str())
        .collect::<Vec<_>>()
        .join(", ");
    let mut header = read_header_open(page);
    let _ = writeln!(header, "lastEditedBy: {authors}");
    if page.summary.agent_suggest_only {
        header.push_str("agentEdits: suggestions for a human to accept\n");
    }
    if let Some(a) = awareness {
        header.push_str(&render_page_awareness(a));
    }
    format!("{header}---\n{}", page.body)
}

pub(crate) async fn page_text_for_agent(
    hub_url: &str,
    token: &str,
    space: &str,
    page: &str,
    body: &str,
) -> String {
    let mut seen = HashSet::new();
    let targets: Vec<_> = page_media::page_media_images(body)
        .into_iter()
        .filter_map(|file| {
            let mime = file
                .rsplit_once('.')
                .and_then(|(_, ext)| page_media::page_media_type(ext))
                .filter(|m| m.starts_with("image/"))?;
            seen.insert(file.clone()).then_some((file, mime))
        })
        .collect();
    let mut saved = HashMap::with_capacity(targets.len());
    let mut downloads = stream::iter(targets)
        .map(|(file, mime_type)| async move {
            let url = with_route(
                hub_url,
                &format!("{}/media/{file}", page_route(space, page)),
            );
            let media = CachedMedia {
                stem: sha256_hex(format!("page-media\0{space}\0{page}\0{file}").as_bytes()),
                expected_size: None,
                content_hash: Some(&file[..64]),
                mime_type,
                copy: LocalCopy::At(page_media::local_page_media_path(&file)),
            };
            let res = media
                .fetch(|| async {
                    http::client()?
                        .get(&url)
                        .bearer_auth(token)
                        .send()
                        .await
                        .map_err(|e| CliError::Http(format!("page image request failed: {e}")))
                })
                .await;
            (file, res)
        })
        .buffer_unordered(MEDIA_FETCH_CONCURRENCY);
    while let Some((file, res)) = downloads.next().await {
        match res {
            Ok(path) => {
                saved.insert(file, path);
            }
            Err(err) => eprintln!(
                "{} failed to save the page's image {file}: {err}",
                "⚠".yellow().bold()
            ),
        }
    }
    page_media::to_local(body, &saved)
}

async fn page_text_from_agent(
    api: HubClient<'_>,
    space: &str,
    base: Option<(&str, u64)>,
    text: &str,
) -> error::Result<String> {
    let text = page_text(text)?;
    let (written, refused) = page_media::to_page(text, HashSet::new());
    let Some((page, revision)) = base.filter(|_| !refused.is_empty()) else {
        return refused_or(written, &refused);
    };
    let existing_page: PageDocument = api
        .get_field(
            &format!("{}?revision={revision}", page_route(space, page)),
            "page",
        )
        .await?;
    let existing = page_media::image_destinations(&existing_page.body)
        .into_iter()
        .collect();
    let (written, refused) = page_media::to_page(text, existing);
    refused_or(written, &refused)
}

fn refused_or(written: String, refused: &[String]) -> error::Result<String> {
    if refused.is_empty() {
        Ok(written)
    } else {
        Err(CliError::Launch(format!(
            "Nothing was written: {}.",
            page_media::refused_images_note(refused)
        )))
    }
}

fn live_write_hint(page_id: &str) -> String {
    format!(
        "{LIVE_WRITE_HINT}{page_id}⟧ ⟦after \"words on the page\"⟧ markdown ⟦/write⟧ goes into the page as you write it\n"
    )
}

pub(crate) fn render_page_read(
    page: &PageDocument,
    awareness: Option<&PageAwareness>,
    header_end: &str,
) -> String {
    let document = render_page_document_with(page, awareness);
    match document.split_once("\n---\n") {
        Some((front, body)) if !header_end.is_empty() => {
            format!("{front}\n{header_end}---\n{body}")
        }
        _ => document,
    }
}

fn page_text(text: &str) -> error::Result<&str> {
    let text = match read_header_end(text) {
        Some(end) => {
            if let Some(key) = partial_read_key(&text[..end]) {
                return Err(CliError::Launch(format!(
                    "Nothing was written: `{key}:` is from a partial `xmatrix page read` (an outline, \
                     history, changes or another view), not from the page. Read the whole page, or one \
                     section, and edit that."
                )));
            }
            &text[end..]
        }
        None => text,
    };
    match read_header_line(text) {
        None => Ok(text),
        Some((number, line)) => Err(CliError::Launch(format!(
            "Nothing was written: line {number} (`{line}`) is from the header `xmatrix page read` prints \
             above a page, not from the page. Give the page's text, which starts after that header's \
             closing `---`, or all of what `page read` printed."
        ))),
    }
}

fn partial_read_key(header: &str) -> Option<&str> {
    header.lines().find_map(|l| {
        if l.is_empty() || l == "---" || l.starts_with([' ', '\t']) {
            return None;
        }
        let (key, _) = l.split_once(':')?;
        (!PAGE_READ_HEADER_KEYS.contains(&key)).then_some(key)
    })
}

fn read_header_end(text: &str) -> Option<usize> {
    let mut end = 0;
    for (i, raw) in text.split_inclusive('\n').enumerate() {
        end += raw.len();
        let line = raw.trim_end();
        match i {
            0 if line != "---" => return None,
            1 if !line.starts_with("pageId: ") => return None,
            0 | 1 => {}
            _ if line == "---" => return Some(end),
            _ => {}
        }
    }
    None
}

fn read_header_line(text: &str) -> Option<(usize, &str)> {
    let mut fence: Option<String> = None;
    for (i, raw) in text.lines().enumerate() {
        let line = raw.trim();
        let marker: String = match line.chars().next() {
            Some(first @ ('`' | '~')) => line.chars().take_while(|c| *c == first).collect(),
            _ => String::new(),
        };
        if marker.len() >= 3 {
            match &fence {
                None => fence = Some(marker),
                Some(open) if marker.starts_with(open.as_str()) && line.len() == marker.len() => {
                    fence = None
                }
                Some(_) => {}
            }
            continue;
        }
        let is_hdr = line
            .strip_prefix("pageId: ")
            .is_some_and(|id| !id.is_empty() && !id.contains(char::is_whitespace))
            || line
                .strip_prefix("headRevision: ")
                .is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
            || line.starts_with(LIVE_WRITE_HINT);
        if fence.is_none() && is_hdr {
            return Some((i + 1, line));
        }
    }
    None
}

pub(crate) fn read_body_for(
    label: &str,
    body: Option<String>,
    file: Option<PathBuf>,
    stdin: bool,
) -> error::Result<String> {
    if [body.is_some(), file.is_some(), stdin]
        .into_iter()
        .filter(|x| *x)
        .count()
        != 1
    {
        return Err(CliError::Launch(format!(
            "give the {label} with exactly one of -m, -f or --stdin"
        )));
    }
    let (text, source) = match (body, file) {
        (Some(body), _) => (body, TextSource::Argument),
        (None, Some(file)) => (text_input::read_text_file(&file)?, TextSource::File),
        (None, None) => (text_input::read_stdin_text()?, TextSource::Stdin),
    };
    text_input::ensure_text_intact(label, &text, source, PAGE_TEXT_ROUTES)?;
    Ok(text)
}

fn read_body(input: BodyInputArgs) -> error::Result<String> {
    read_body_for("page markdown", input.body, input.file, input.stdin)
}

async fn resolve_page_target(
    api: HubClient<'_>,
    target: PageTargetArgs,
) -> error::Result<(String, String)> {
    if let Some(public_id) = xmatrix_cli_core::route_key::share_short_id(&target.page, "p") {
        let res: Value = api
            .get(&format!("/api/share/resolve/page/{public_id}"))
            .await?;
        let target_id = res["target"]["targetId"]
            .as_str()
            .ok_or_else(|| CliError::Relay("share resolve response missing targetId".into()))?
            .to_string();
        let space = match target.space {
            Some(explicit) => resolve_space(api.url, api.token, Some(explicit)).await?,
            None => res["target"]["spaceId"]
                .as_str()
                .ok_or_else(|| CliError::Relay("share resolve response missing spaceId".into()))?
                .to_string(),
        };
        return Ok((space, target_id));
    }
    Ok((
        resolve_space(api.url, api.token, target.space).await?,
        target.page,
    ))
}

fn write_page_output(mut out: impl Write, text: &str) -> io::Result<()> {
    xmatrix_cli_core::stdout::write_str(&mut out, text).map(|_| ())
}

pub async fn cmd_page(hub_url: &str, token: &str, command: PageCommand) -> error::Result<()> {
    let api = HubClient::new(hub_url, token);
    let output = |text: &str| write_page_output(io::stdout().lock(), text);
    let ok = "✓".green().bold();
    match command {
        PageCommand::Upload { page, file, space } => {
            let (space, page) = resolve_page_target(api, PageTargetArgs { page, space }).await?;
            println!(
                "{}",
                crate::page_upload::upload(hub_url, token, &space, &page, &file).await?
            );
            Ok(())
        }
        PageCommand::Linked { conversation } => {
            let conv = conversation.or_else(run_conversation).ok_or_else(|| {
                CliError::Launch("page linked needs --conversation outside a Run".into())
            })?;
            let pages = linked_pages(hub_url, token, &channel_pages_route(&conv)).await?;
            output(&render_linked_pages(&pages))?;
            Ok(())
        }
        PageCommand::Tree { space, summaries } => {
            let space = resolve_space(hub_url, token, space).await?;
            let pages: Vec<PageSummary> = api
                .get_field(&space_path(&space, "/pages"), "pages")
                .await?;
            if pages.is_empty() {
                output("(no pages yet)\n")?;
            } else {
                output(&render_page_tree(&pages, summaries))?;
            }
            Ok(())
        }
        PageCommand::Search { query, space } => {
            let q = query.join(" ");
            if q.trim().is_empty() {
                return Err(CliError::Launch("page search needs words to find".into()));
            }
            let space = resolve_space(hub_url, token, space).await?;
            let route = with_query(
                &space_path(&space, "/pages/search"),
                &[("query", Some(q.trim()))],
            );
            let results: Vec<PageSearchHit> = api.get_field(&route, "results").await?;
            if results.is_empty() {
                output("(no page holds every word of that; try fewer words)\n")?;
            } else {
                output(&render_page_search(&results))?;
            }
            Ok(())
        }
        PageCommand::Read {
            target,
            revision,
            since,
            block,
            outline,
            section,
            no_link,
        } => {
            let (space, page) = resolve_page_target(api, target).await?;
            let base_route = page_route(&space, &page);
            if let Some(since) = since {
                let changes: PageChanges = api
                    .get(&format!("{base_route}/changes?since={since}"))
                    .await?;
                output(&render_page_changes(&changes))?;
                return Ok(());
            }
            let rev_str = revision.map(|r| r.to_string());
            let conv = (!no_link).then(run_conversation).flatten();
            let link_block = if outline || section.is_some() {
                section.as_deref().filter(|s| !s.is_empty())
            } else {
                block.as_deref()
            };
            let route = with_query(
                &base_route,
                &[
                    ("revision", rev_str.as_deref()),
                    ("section", section.as_deref()),
                    ("outline", (outline && section.is_none()).then_some("1")),
                    ("conversationId", conv.as_deref()),
                    ("blockId", conv.as_ref().and(link_block)),
                ],
            );
            if outline || section.is_some() {
                let mut part = read_page_part(api, &route).await?;
                match (&part.outline, &part.section) {
                    (Some(outline), _) => output(&render_page_outline(&part.page, outline))?,
                    (None, Some(mark)) => {
                        part.page.body = page_text_for_agent(
                            hub_url,
                            token,
                            &space,
                            &part.page.summary.page_id,
                            &part.page.body,
                        )
                        .await;
                        output(&render_page_section(&part.page, &mark.id))?;
                    }
                    (None, None) => {}
                }
                return Ok(());
            }
            let mut page_read: PageDocument = api.get_field(&route, "page").await?;
            let awareness_route = format!("{base_route}/awareness");
            let (awareness, programs, rendered_body): (Option<PageAwareness>, _, String) = join3(
                async {
                    if revision.is_none() {
                        api.get(&awareness_route).await.ok()
                    } else {
                        None
                    }
                },
                async {
                    if revision.is_none() {
                        crate::page_program::page_programs(hub_url, token, &space, &page).await
                    } else {
                        Vec::new()
                    }
                },
                page_text_for_agent(
                    hub_url,
                    token,
                    &space,
                    &page_read.summary.page_id,
                    &page_read.body,
                ),
            )
            .await;
            page_read.body = rendered_body;
            let mut header = crate::page_program::render_page_programs_header(&programs);
            if run_conversation().is_some()
                && page_read.summary.can_edit
                && !page_read.summary.agent_suggest_only
                && revision.is_none()
            {
                header.push_str(&live_write_hint(&page_read.summary.page_id));
            }
            output(&render_page_read(&page_read, awareness.as_ref(), &header))?;
            Ok(())
        }
        PageCommand::Edit {
            target,
            base,
            input,
            mut blocks,
            section,
            conversation,
            remove_programs,
        } => {
            let (space, page) = resolve_page_target(api, target).await?;
            let text = read_body(input)?;
            let section = section.or_else(|| read_header_section(&text));
            let route = page_route(&space, &page);
            if let Some(sec) = &section {
                read_page_part(
                    api,
                    &format!("{route}?revision={base}&section={}", enc(sec)),
                )
                .await?;
                if blocks.is_empty() && !sec.is_empty() {
                    blocks.push(sec.clone());
                }
            }
            let text = page_text_from_agent(api, &space, Some((&page, base)), &text).await?;
            let conversations: Vec<String> =
                conversation.or_else(run_conversation).into_iter().collect();
            let mut payload = json!({
                "baseRevision": base,
                "body": text,
                "conversationIds": conversations,
                "blockIds": blocks,
            });
            if let Some(sec) = &section {
                payload["sectionId"] = json!(sec);
            }
            if !remove_programs.is_empty() {
                payload["removePrograms"] = json!(remove_programs);
            }
            match api.put::<EditResponse>(&route, payload).await {
                Ok(edited) => {
                    let verb = if edited.kind == "suggestion" {
                        "Suggested"
                    } else {
                        "Committed"
                    };
                    println!(
                        "{ok} {verb} revision {} of {page} (head r{})",
                        edited.revision, edited.head_revision
                    );
                    print!("{}", render_edit_effects(&page, base, &edited));
                    Ok(())
                }
                Err(error)
                    if error
                        .http_message()
                        .is_some_and(|m| m.contains("changed since you read it")) =>
                {
                    let current: PageDocument = api.get_field(&format!("{route}?"), "page").await?;
                    eprintln!(
                        "{} {error}\nCurrent head (r{}) follows; merge your change into it and edit again with --base {}:",
                        "!".yellow().bold(),
                        current.summary.head_revision,
                        current.summary.head_revision
                    );
                    print!("{}", render_page_document(&current));
                    Err(error)
                }
                Err(error) => Err(error),
            }
        }
        PageCommand::Create {
            title,
            parent,
            after,
            restricted,
            space,
            input,
        } => {
            let space = resolve_space(hub_url, token, space).await?;
            let mut req = str_map(&[
                ("title", Some(&title)),
                ("parentPageId", parent.as_deref()),
                ("afterPageId", after.as_deref()),
                ("accessMode", restricted.then_some("restricted")),
            ]);
            if input.body.is_some() || input.file.is_some() || input.stdin {
                let text = read_body(input)?;
                req.insert(
                    "body".into(),
                    json!(page_text_from_agent(api, &space, None, &text).await?),
                );
            }
            let created: PageSummary = api
                .field(
                    "POST",
                    &space_path(&space, "/pages"),
                    Some(Value::Object(req)),
                    "page",
                )
                .await?;
            println!(
                "{ok} Created {} ({} · r{})",
                created.title, created.page_id, created.head_revision
            );
            Ok(())
        }
        PageCommand::Move {
            target,
            parent,
            root,
            after,
            before,
        } => {
            if parent.is_none() && !root && after.is_none() && before.is_none() {
                return Err(CliError::Http(
                    "Name where the page goes: --under <page>, --root, --after <page>, or --before <page>".into(),
                ));
            }
            let (space, page) = resolve_page_target(api, target).await?;
            let mut req = str_map(&[
                ("afterPageId", after.as_deref()),
                ("beforePageId", before.as_deref()),
            ]);
            if root {
                req.insert("parentPageId".into(), Value::Null);
            } else {
                put_opt_str(&mut req, "parentPageId", parent.as_deref());
            }
            let moved: PageSummary = api
                .field(
                    "PATCH",
                    &page_route(&space, &page),
                    Some(Value::Object(req)),
                    "page",
                )
                .await?;
            println!(
                "{ok} Moved {} under {}",
                moved.title,
                moved.parent_page_id.as_deref().unwrap_or("the root")
            );
            Ok(())
        }
        PageCommand::History { target } => {
            let (space, page) = resolve_page_target(api, target).await?;
            let revisions: Vec<PageRevision> = api
                .get_field(
                    &format!("{}/history", page_route(&space, &page)),
                    "revisions",
                )
                .await?;
            for r in revisions {
                let authors = r
                    .authors
                    .iter()
                    .map(|a| format!("{} ({})", a.label, a.kind))
                    .collect::<Vec<_>>()
                    .join(", ");
                let conv = if r.conversation_ids.is_empty() {
                    String::new()
                } else {
                    format!(" · from {}", r.conversation_ids.join(", "))
                };
                println!(
                    "r{} {} {} by {authors}{conv}",
                    r.revision, r.kind, r.created_at
                );
            }
            Ok(())
        }
        PageCommand::Summary {
            target,
            base,
            body,
            stdin,
        } => {
            let (space, page) = resolve_page_target(api, target).await?;
            let text = read_body_for("page markdown", body, None, stdin)?;
            let res: Value = api
                .put(
                    &format!("{}/summary", page_route(&space, &page)),
                    json!({ "baseRevision": base, "summary": text }),
                )
                .await?;
            println!(
                "{ok} Summary of {page} at r{base}: {}",
                res["summary"]["text"].as_str().unwrap_or_default()
            );
            Ok(())
        }
        PageCommand::PreReview { verdict, summary } => {
            let conv = run_conversation().ok_or_else(|| {
                CliError::Launch("run this from the pull request's review conversation".into())
            })?;
            let head_sha: String = api
                .field(
                    "POST",
                    &channel_path(&conv, "/pre-review"),
                    Some(json!({ "verdict": verdict, "summary": summary })),
                    "headSha",
                )
                .await?;
            println!("{ok} Recorded pre-review {verdict} on {head_sha}");
            Ok(())
        }
        PageCommand::Migration { command } => cmd_page_migration(api, command).await,
        PageCommand::Comment { command } => cmd_page_comment(api, command).await,
        PageCommand::Crystallize {
            link_id,
            space,
            delivery,
        } => {
            let space_id = resolve_space(hub_url, token, space).await?;
            let route = space_path(
                &space_id,
                &format!("/page-links/{}/crystallize", enc(&link_id)),
            );
            post_page_crystallize(
                api,
                &route,
                None,
                delivery,
                &format!("page discussion {link_id}"),
            )
            .await
        }
    }
}

async fn post_page_crystallize(
    api: HubClient<'_>,
    route: &str,
    channel: Option<String>,
    delivery: CrystallizeDeliveryArgs,
    subject: &str,
) -> error::Result<()> {
    let mut payload = str_map(&[
        ("to", delivery.to.as_deref()),
        ("channelId", channel.as_deref()),
        ("note", delivery.note.as_deref()),
        ("finalForExecutionId", delivery.final_for.as_deref()),
    ]);
    put_flag(&mut payload, "launch", delivery.launch);
    put_flag(&mut payload, "wait", delivery.wait);
    let res: Value = api.post(route, Some(Value::Object(payload))).await?;
    emit_json_or(delivery.json, &res, || {
        let ok = "✓".green().bold();
        if res["mode"].as_str() == Some("self") {
            println!("{ok} Marked {subject} as resolving (self)");
        } else {
            let resolver = res["resolver"].as_str().unwrap_or("auto");
            let trig = &res["triggerMessage"];
            println!(
                "{ok} Initiated crystallization on {subject} via @{resolver} [#{} ({})]",
                trig["sequence"].as_u64().unwrap_or(0),
                trig["messageId"].as_str().unwrap_or("")
            );
        }
    })
}

async fn cmd_page_comment(api: HubClient<'_>, command: PageCommentCommand) -> error::Result<()> {
    let ok = "✓".green().bold();
    let comment_route = |space_id: &str, page: &str, tail: &str| {
        format!("{}/comments{tail}", page_route(space_id, page))
    };
    match command {
        PageCommentCommand::List { target, all, json } => {
            let space_id = resolve_space(api.url, api.token, target.space).await?;
            let tail = if all { "?includeResolved=true" } else { "" };
            let res: Value = api
                .get(&comment_route(&space_id, &target.page, tail))
                .await?;
            emit_json_or(json, &res, || {
                let comments = res["comments"].as_array().map(Vec::as_slice).unwrap_or(&[]);
                if comments.is_empty() {
                    println!("No page comments.");
                    return;
                }
                for item in comments {
                    let (id, status, block, author, quote, body) = (
                        item["commentId"].as_str().unwrap_or(""),
                        item["status"].as_str().unwrap_or("open"),
                        item["blockId"].as_str().unwrap_or(""),
                        item["authorLabel"].as_str().unwrap_or("unknown"),
                        item["anchor"]["quote"].as_str().unwrap_or(""),
                        item["body"].as_str().unwrap_or(""),
                    );
                    if quote.is_empty() {
                        println!("[{status}] {id} (#{block}) {author}: {body}");
                    } else {
                        println!("[{status}] {id} (#{block}) {author} on \"{quote}\": {body}");
                    }
                    for reply in item["replies"].as_array().into_iter().flatten() {
                        println!(
                            "    - {}: {}",
                            reply["authorLabel"].as_str().unwrap_or("unknown"),
                            reply["body"].as_str().unwrap_or("")
                        );
                    }
                }
            })
        }
        PageCommentCommand::Add {
            target,
            quote,
            block,
            before,
            after,
            body: text,
            json,
        } => {
            let space_id = resolve_space(api.url, api.token, target.space).await?;
            let payload = str_map(&[
                ("quote", Some(&quote)),
                ("body", Some(&text)),
                ("blockId", block.as_deref()),
                ("contextBefore", before.as_deref()),
                ("contextAfter", after.as_deref()),
            ]);
            let res: Value = api
                .post(
                    &comment_route(&space_id, &target.page, ""),
                    Some(Value::Object(payload)),
                )
                .await?;
            emit_json_or(json, &res, || {
                println!(
                    "{ok} Commented on page {} (#{}, commentId={})",
                    target.page,
                    res["comment"]["blockId"].as_str().unwrap_or(""),
                    res["comment"]["commentId"].as_str().unwrap_or("")
                );
            })
        }
        PageCommentCommand::Reply {
            target,
            comment_id,
            body: text,
            json,
        } => {
            let space_id = resolve_space(api.url, api.token, target.space).await?;
            let res: Value = api
                .post(
                    &comment_route(
                        &space_id,
                        &target.page,
                        &format!("/{}/replies", enc(&comment_id)),
                    ),
                    Some(json!({ "body": text })),
                )
                .await?;
            emit_json_or(json, &res, || {
                println!("{ok} Replied to page {} comment {comment_id}", target.page);
            })
        }
        PageCommentCommand::Resolve {
            target,
            comment_id,
            reopen,
            json,
        } => {
            let space_id = resolve_space(api.url, api.token, target.space).await?;
            let (status, verb) = if reopen {
                ("open", "Reopened")
            } else {
                ("resolved", "Resolved")
            };
            let res: Value = api
                .patch(
                    &comment_route(&space_id, &target.page, &format!("/{}", enc(&comment_id))),
                    json!({ "status": status }),
                )
                .await?;
            emit_json_or(json, &res, || {
                println!("{ok} {verb} page {} comment {comment_id}", target.page);
            })
        }
        PageCommentCommand::Crystallize {
            target,
            comment_id,
            channel,
            delivery,
        } => {
            let space_id = resolve_space(api.url, api.token, target.space).await?;
            post_page_crystallize(
                api,
                &comment_route(
                    &space_id,
                    &target.page,
                    &format!("/{}/crystallize", enc(&comment_id)),
                ),
                channel,
                delivery,
                &format!("page {} comment {comment_id}", target.page),
            )
            .await
        }
    }
}

pub(crate) fn render_page_migration(view: &PageMigrationView) -> String {
    let mut out = format!("state: {} · version: {}", view.state, view.version);
    if let Some(d) = &view.drafter {
        let _ = write!(out, " · drafted by {}", d.label);
    }
    out.push('\n');
    let mut depth: BTreeMap<&str, usize> = BTreeMap::new();
    for p in &view.draft.pages {
        let level = p
            .parent_key
            .as_deref()
            .and_then(|parent| depth.get(parent))
            .map_or(0, |l| l + 1);
        depth.insert(&p.key, level);
        let _ = writeln!(
            out,
            "{}- {} [{}] · {} source(s)",
            "  ".repeat(level),
            p.title,
            p.key,
            p.sources.len()
        );
    }
    out
}

async fn cmd_page_migration(
    api: HubClient<'_>,
    command: PageMigrationCommand,
) -> error::Result<()> {
    let ok = "✓".green().bold();
    match command {
        PageMigrationCommand::Show { space, json } => {
            let space = resolve_space(api.url, api.token, space).await?;
            let response: Value = api.get(&space_path(&space, "/page-migration")).await?;
            if json {
                emit_json_or(true, &response, || {})
            } else {
                let view: PageMigrationView = serde_json::from_value(response)?;
                print!("{}", render_page_migration(&view));
                Ok(())
            }
        }
        PageMigrationCommand::Submit {
            input,
            replaces,
            space,
        } => {
            let space = resolve_space(api.url, api.token, space).await?;
            let text = std::fs::read_to_string(&input)
                .map_err(|e| CliError::Launch(format!("read {}: {e}", input.display())))?;
            let draft: Value = serde_json::from_str(&text)
                .map_err(|e| CliError::Launch(format!("{} is not JSON: {e}", input.display())))?;
            let view: PageMigrationView = api
                .put(
                    &space_path(&space, "/page-migration/draft"),
                    json!({ "version": replaces, "draft": draft }),
                )
                .await?;
            println!(
                "{ok} Submitted draft version {} with {} page(s); a Space owner or admin reviews it in Pages",
                view.version,
                view.draft.pages.len()
            );
            Ok(())
        }
        PageMigrationCommand::Apply { version, space } => {
            let space = resolve_space(api.url, api.token, space).await?;
            let view: PageMigrationView = api
                .post(
                    &space_path(&space, "/page-migration/apply"),
                    Some(json!({ "version": version })),
                )
                .await?;
            println!(
                "{ok} The Space now runs on pages (state {}, version {})",
                view.state, view.version
            );
            Ok(())
        }
    }
}

pub(crate) async fn linked_pages(
    hub_url: &str,
    token: &str,
    route: &str,
) -> error::Result<Vec<PageDocument>> {
    HubClient::new(hub_url, token)
        .get_field(route, "pages")
        .await
}

fn render_linked_pages(pages: &[PageDocument]) -> String {
    if pages.is_empty() {
        return "(no pages linked to this conversation)\n".into();
    }
    pages
        .iter()
        .map(render_page_document)
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod page_tests {
    use super::*;

    fn page(id: &str, parent: Option<&str>, position: &str) -> PageSummary {
        PageSummary {
            page_id: id.into(),
            parent_page_id: parent.map(Into::into),
            title: id.to_uppercase(),
            position: position.into(),
            access_mode: "open".into(),
            head_revision: 1,
            agent_suggest_only: false,
            can_edit: true,
            governance: false,
            summary: None,
        }
    }

    fn doc_rev(id: &str, body: &str, revision: u64, author: Option<(&str, &str)>) -> PageDocument {
        let authors = author
            .map(|(k, l)| PageAuthor {
                kind: k.into(),
                label: l.into(),
            })
            .into_iter()
            .collect();
        PageDocument {
            summary: page(id, None, "V"),
            body: body.into(),
            revision_info: PageRevision {
                revision,
                kind: "edit".into(),
                authors,
                conversation_ids: vec![],
                created_at: "2026-09-30T00:00:00Z".into(),
            },
        }
    }

    fn doc(id: &str, body: &str) -> PageDocument {
        doc_rev(id, body, 7, None)
    }

    fn parse<T: serde::de::DeserializeOwned>(raw: &str) -> T {
        serde_json::from_str(raw).unwrap()
    }

    #[test]
    fn edit_effects_tree_search_and_outline_rendering() {
        let edited: EditResponse = parse(
            r#"{"revision":225,"kind":"edit","headRevision":225,"removedSections":["Releases"],"scheduleProblems":[{"source":"```norn run","problem":"1:1 Unbound name remind"}]}"#,
        );
        assert_eq!(
            render_edit_effects("roadmap", 224, &edited),
            "⚠ Removed section \"Releases\" and everything under it. If that was not meant, see it with: xmatrix page read roadmap --revision 224\n\
             ⚠ This does not run as written: 1:1 Unbound name remind\n    ```norn run\n"
        );
        assert_eq!(
            render_edit_effects(
                "p",
                1,
                &parse(r#"{"revision":2,"kind":"edit","headRevision":2}"#)
            ),
            ""
        );
        let notice = render_edit_effects(
            "roadmap",
            2,
            &parse(r#"{"revision":4,"kind":"edit","headRevision":4,"mergedConflicts":2}"#),
        );
        assert!(
            notice.contains("2 concurrent conflict(s)")
                && notice.contains("xmatrix page read roadmap")
        );

        let outline = render_page_outline(
            &doc("plan", ""),
            &parse::<Vec<PageOutlineEntry>>(
                r#"[{"id":"","title":"","depth":0,"chars":12},{"id":"plan","title":"Plan","depth":1,"chars":900},{"id":"now","title":"Now","depth":2,"chars":400}]"#,
            ),
        );
        assert!(outline.starts_with("---\npageId: plan\ntitle: PLAN\nrevision: 7\n"));
        assert!(outline.ends_with("---\n- (text before the first heading) · 12 chars\n- Plan (#plan) · 900 chars\n  - Now (#now) · 400 chars\n"));

        // Single tree covers summary toggle, sibling ordering, governance/read-only badges, and orphan promotion.
        let tree = [
            page("b", Some("root"), "W"),
            PageSummary {
                summary: Some(PageSummaryLine {
                    text: "Ships\nFriday".into(),
                }),
                ..page("root", None, "V")
            },
            PageSummary {
                governance: true,
                can_edit: false,
                ..page("a", Some("root"), "V")
            },
            page("orphan", Some("hidden"), "V"),
        ];
        assert_eq!(
            render_page_tree(&tree, true),
            "- ROOT (root · r1)\n  Ships Friday\n  - A (a · r1) [governance] [read-only]\n  - B (b · r1)\n- ORPHAN (orphan · r1)\n"
        );
        assert_eq!(
            render_page_tree(&tree, false),
            "- ROOT (root · r1)\n  - A (a · r1) [governance] [read-only]\n  - B (b · r1)\n- ORPHAN (orphan · r1)\n"
        );

        assert_eq!(
            render_page_search(&parse::<Vec<PageSearchHit>>(
                r#"[{"pageId":"p1","title":"Plan","blockId":"goals","blockTitle":"Goals","snippet":"…ship the\nledger…"},{"pageId":"p1","title":"Plan","blockId":"","blockTitle":"","snippet":"Plan"}]"#,
            )),
            "- Plan › Goals (page:p1#goals)\n  …ship the ledger…\n- Plan (page:p1)\n"
        );
    }

    #[test]
    fn page_read_roundtrip_section_linked_pipe_and_header_refusal() {
        let d = doc("plan", "## Now\n\nship\n");
        let section = render_page_section(&d, "now");
        assert!(section.contains("section: now\nedit: xmatrix page edit plan --base 7 --section now -f <file>\n---\n## Now\n\nship\n"));
        assert_eq!(read_header_section(&section).as_deref(), Some("now"));
        assert_eq!(page_text(&section).unwrap(), d.body);
        assert_eq!(
            read_header_section(&render_page_document_with(&doc("plan", "# Plan\n"), None)),
            None
        );
        assert_eq!(read_header_section("section: now\n## Now\n"), None);

        let outline = render_page_outline(
            &doc("plan", ""),
            &parse::<Vec<PageOutlineEntry>>(r#"[{"id":"now","title":"Now","depth":1,"chars":10}]"#),
        );
        let changes = render_page_changes(&parse(
            r#"{"pageId":"plan","since":1,"headRevision":7,"revisions":[],"diff":[]}"#,
        ));
        let revisions = "---\npageId: plan\nrevisions:\n  r7 by ana\n---\n# Plan\n".to_string();
        for (rendered, key) in [
            (&outline, "outline"),
            (&changes, "since"),
            (&revisions, "revisions"),
        ] {
            let err = page_text(rendered).unwrap_err().to_string();
            assert!(
                err.contains(&format!("`{key}:`")) && err.contains("partial `xmatrix page read`")
            );
        }

        let full_doc = doc_rev(
            "p",
            "# NomadCafe\n\n## 现状\n\nOpen in Canggu.\n",
            61,
            Some(("agent", "codex")),
        );
        let rendered_doc = render_page_document(&full_doc);
        assert!(rendered_doc.starts_with(
            "---\npageId: p\ntitle: P\nrevision: 61\nheadRevision: 1\ncanEdit: true\nlastEditedBy: codex\n---\n"
        ));
        let awareness: PageAwareness = parse(
            r#"{"blocks":[{"blockId":"现状","updated":{"revision":60,"authors":[{"kind":"agent","label":"codex"}],"conversationIds":["conv-1"],"createdAt":"2026-11-04T04:59:39.273Z"}},{"blockId":"","working":[{"name":"claude:1","status":"busy","conversationId":"conv-2"}]}]}"#,
        );
        let programs: Vec<crate::page_program::PageProgram> =
            parse(r#"[{"name":"audit","channelId":"conv-1","state":"running","requests":[]}]"#);
        let printed = render_page_read(
            &full_doc,
            Some(&awareness),
            &(crate::page_program::render_page_programs_header(&programs) + &live_write_hint("p")),
        );
        for candidate in [&printed, &rendered_doc, &full_doc.body] {
            assert_eq!(page_text(candidate).unwrap(), full_doc.body);
        }
        for cut in [
            &printed[4..],
            &printed[printed.find("writeLive").unwrap()..],
        ] {
            assert!(
                page_text(cut)
                    .unwrap_err()
                    .to_string()
                    .contains("Nothing was written: line 1 (")
            );
        }
        let quoted = "# CLI\n\n```\npageId: p\nheadRevision: 3\n```\n";
        assert_eq!(page_text(quoted).unwrap(), quoted);

        // Seeded roundtrip property check over arbitrary generated markdown bodies.
        let mut seed = 0x517c_c1b7_2722_0a95u64;
        let frags = [
            "# Title\n",
            "## Sub\n",
            "body\n",
            "---\n",
            "```\npageId: x\n```\n",
            "\n",
        ];
        for i in 0..32 {
            let mut body = format!("# Page {i}\n\n");
            for _ in 0..6 {
                seed = seed.wrapping_add(0x9e37_79b9_7f4a_7c15);
                let z = (seed ^ (seed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
                body.push_str(frags[(z as usize) % frags.len()]);
            }
            assert_eq!(
                page_text(&render_page_document(&doc("prop", &body))).unwrap(),
                body
            );
        }

        let linked = render_linked_pages(&[
            doc_rev("second", "# second\n", 7, None),
            doc_rev("first", "# first\n", 3, None),
        ]);
        assert!(linked.find("pageId: second").unwrap() < linked.find("pageId: first").unwrap());
        assert!(linked.contains("revision: 7") && linked.contains("revision: 3"));
        assert!(linked.contains("# second\n") && linked.contains("# first\n"));
        let empty = render_linked_pages(&[]);
        assert_eq!(empty, "(no pages linked to this conversation)\n");

        let (reader, writer) = io::pipe().unwrap();
        drop(reader);
        write_page_output(writer, &empty).unwrap();
        assert_eq!(
            write_page_output(&mut [0; 1][..], &empty)
                .unwrap_err()
                .kind(),
            io::ErrorKind::WriteZero
        );
    }

    #[test]
    fn awareness_changes_and_migration_rendering() {
        let awareness: PageAwareness = parse(
            r#"{"pageId":"p","headRevision":12,"blocks":[{"blockId":"","updated":null,"present":[],"working":[{"name":"codex:1","status":"idle","conversationId":"conv-9"}]},{"blockId":"status","updated":{"revision":12,"authors":[{"kind":"agent","id":"a","label":"claude:1"}],"conversationIds":["conv-1"],"createdAt":"2026-09-27T13:00:00.000Z"},"present":[{"name":"claude:3","kind":"agent","activity":"editing","blockId":"status","conversationId":"conv-3"},{"name":"Yiming","kind":"user","activity":"viewing","blockId":"status","conversationId":null}],"discussions":[{"linkId":"l1","conversationId":"conv-4","quote":"Shipped \"today\""}],"working":[{"name":"claude:2","status":"busy","conversationId":"conv-5"}]},{"blockId":"notes","updated":null,"present":[]}]}"#,
        );
        assert_eq!(
            render_page_awareness(&awareness),
            "blocks:\n  (top):\n    idle: codex:1 (Agent) in conversation conv-9\n  status:\n    updated: r12 2026-09-27T13:00:00.000Z by claude:1 in conversation conv-1\n    editing: claude:3 (Agent) in conversation conv-3\n    viewing: Yiming\n    working: claude:2 (Agent) in conversation conv-5\n    discussion: \"Shipped 'today'\" in conversation conv-4 (link l1; `xmatrix page resolve` once its outcome is in the page)\n"
        );
        assert_eq!(render_page_awareness(&PageAwareness { blocks: vec![] }), "");

        let changes: PageChanges = parse(
            r###"{"pageId":"p","since":3,"headRevision":5,"revisions":[{"revision":4,"kind":"edit","authors":[{"kind":"agent","id":"a","label":"claude:1"}],"conversationIds":["conv-1"],"createdAt":"2026-09-27T13:00:00.000Z"},{"revision":5,"kind":"edit","authors":[{"kind":"user","id":"u","label":"Yiming"}],"conversationIds":[],"createdAt":"2026-09-27T14:00:00.000Z"}],"diff":[{"kind":"same","lines":["# P","","## Status",""]},{"kind":"removed","lines":["In progress"]},{"kind":"added","lines":["Shipped"]},{"kind":"same","lines":["","## Notes","","none"]}]}"###,
        );
        assert_eq!(
            render_page_changes(&changes),
            "---\npageId: p\nsince: 3\nheadRevision: 5\nrevisions:\n  r4 2026-09-27T13:00:00.000Z by claude:1 in conversation conv-1\n  r5 2026-09-27T14:00:00.000Z by Yiming\n---\n  …\n  \n- In progress\n+ Shipped\n  \n  …\n"
        );

        let migration: PageMigrationView = parse(
            r#"{"state":"proposed","version":2,"drafter":{"kind":"agent","id":"agent-1","label":"claude"},"draft":{"pages":[{"key":"company","parentKey":null,"title":"Company","body":"","sources":["c1"]},{"key":"relay","parentKey":"company","title":"Relay","body":"","sources":[]}]}}"#,
        );
        assert_eq!(
            render_page_migration(&migration),
            "state: proposed · version: 2 · drafted by claude\n- Company [company] · 1 source(s)\n  - Relay [relay] · 0 source(s)\n"
        );
    }
}
