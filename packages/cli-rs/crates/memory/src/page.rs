//! `xmatrix page`: the Space's living documents
//! (docs/design/pages-and-conversations.md). Agents read pages as markdown,
//! edit against the revision they read, and every read or edit from a Run is
//! linked to the Run's conversation so a page shows who is working on it.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::PathBuf;

use colored::Colorize;
use futures_util::future::join3;
use futures_util::stream::{self, StreamExt};
use serde::Deserialize;
use serde_json::json;
use xmatrix_cli_args::{PageCommand, PageCommentCommand, PageMigrationCommand};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::hex::sha256_hex;
use xmatrix_cli_core::http;
use xmatrix_cli_core::media_cache::{CachedMedia, LocalCopy, MEDIA_FETCH_CONCURRENCY};
use xmatrix_cli_core::page_media;
use xmatrix_cli_core::protocol::{channel_pages_route, with_route};
use xmatrix_cli_core::text_input::{self, TextRoutes, TextSource};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageSummary {
    pub page_id: String,
    pub parent_page_id: Option<String>,
    pub title: String,
    pub position: String,
    pub access_mode: String,
    pub head_revision: u64,
    #[serde(default)]
    pub agent_suggest_only: bool,
    pub can_edit: bool,
    /// The page that states how the Space is run.
    #[serde(default)]
    pub governance: bool,
    /// One line saying how the page stands.
    #[serde(default)]
    pub summary: Option<PageSummaryLine>,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct PageSummaryLine {
    pub text: String,
}

/// One page a search found, at the section that answers it.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageSearchHit {
    pub page_id: String,
    pub title: String,
    #[serde(default)]
    pub block_id: String,
    #[serde(default)]
    pub block_title: String,
    #[serde(default)]
    pub snippet: String,
}

#[derive(Deserialize)]
struct SearchResponse {
    results: Vec<PageSearchHit>,
}

/// Each hit as the reference that names it, then the text around the match.
pub(crate) fn render_page_search(hits: &[PageSearchHit]) -> String {
    let mut out = String::new();
    for hit in hits {
        let section = if hit.block_id.is_empty() {
            String::new()
        } else {
            format!(" › {}", hit.block_title)
        };
        let anchor = if hit.block_id.is_empty() {
            String::new()
        } else {
            format!("#{}", hit.block_id)
        };
        out.push_str(&format!(
            "- {}{} (page:{}{})\n",
            hit.title, section, hit.page_id, anchor
        ));
        let snippet = hit.snippet.split_whitespace().collect::<Vec<_>>().join(" ");
        if !snippet.is_empty() && snippet != hit.title {
            out.push_str(&format!("  {snippet}\n"));
        }
    }
    out
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageAuthor {
    pub kind: String,
    pub label: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageRevision {
    pub revision: u64,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub authors: Vec<PageAuthor>,
    #[serde(default)]
    pub conversation_ids: Vec<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageDocument {
    #[serde(flatten)]
    pub summary: PageSummary,
    pub body: String,
    pub revision_info: PageRevision,
}

/// What a reader of each section should know besides its text: when and
/// where it last changed, and who is on it now.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageAwareness {
    #[serde(default)]
    pub blocks: Vec<PageBlockAwareness>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageBlockAwareness {
    pub block_id: String,
    #[serde(default)]
    pub updated: Option<PageRevision>,
    #[serde(default)]
    pub present: Vec<PagePresent>,
    #[serde(default)]
    pub discussions: Vec<PageDiscussion>,
    #[serde(default)]
    pub working: Vec<PageWorkingAgent>,
}

/// An Agent live in a conversation linked to a section, whether or not it has
/// the page open.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageWorkingAgent {
    pub name: String,
    pub status: String,
    pub conversation_id: String,
}

/// An open discussion anchored in a section's text.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageDiscussion {
    pub link_id: String,
    pub conversation_id: String,
    pub quote: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PagePresent {
    pub name: String,
    pub kind: String,
    #[serde(default)]
    pub activity: Option<String>,
    #[serde(default)]
    pub conversation_id: Option<String>,
}

#[derive(Deserialize)]
struct TreeResponse {
    pages: Vec<PageSummary>,
}

#[derive(Deserialize)]
struct PageResponse {
    page: PageDocument,
}

/// One heading of a page and the characters its section holds.
#[derive(Debug, Clone, Deserialize)]
pub(crate) struct PageOutlineEntry {
    pub id: String,
    pub title: String,
    pub depth: usize,
    pub chars: usize,
}

#[derive(Deserialize)]
struct PageSectionMark {
    id: String,
}

/// A read of part of a page. A Hub that does not serve parts answers with the whole page and
/// neither field, which must never be taken for the part.
#[derive(Deserialize)]
struct PagePartResponse {
    page: PageDocument,
    #[serde(default)]
    outline: Option<Vec<PageOutlineEntry>>,
    #[serde(default)]
    section: Option<PageSectionMark>,
}

const NO_PARTS: &str =
    "This Hub does not serve a page's outline or sections yet; read the whole page.";

/// The header every read of a page opens with, without its closing line.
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

/// A page's headings, nested, each with its slug and size: what to read next, not the page.
pub(crate) fn render_page_outline(page: &PageDocument, outline: &[PageOutlineEntry]) -> String {
    let mut out = read_header_open(page);
    out.push_str("outline: headings only; read one with --section <slug>\n---\n");
    for entry in outline {
        if entry.id.is_empty() {
            out.push_str(&format!(
                "- (text before the first heading) · {} chars\n",
                entry.chars
            ));
            continue;
        }
        out.push_str(&format!(
            "{}- {} (#{}) · {} chars\n",
            "  ".repeat(entry.depth.saturating_sub(1)),
            entry.title,
            entry.id,
            entry.chars
        ));
    }
    out
}

/// One section under a header that names it, so writing the read back rewrites that section only.
pub(crate) fn render_page_section(page: &PageDocument, section: &str) -> String {
    let mut out = read_header_open(page);
    out.push_str(&format!(
        "{SECTION_HEADER}{section}\nedit: xmatrix page edit {} --base {} --section {section} -f <file>\n---\n{}",
        page.summary.page_id, page.revision_info.revision, page.body
    ));
    if !page.body.ends_with('\n') {
        out.push('\n');
    }
    out
}

const SECTION_HEADER: &str = "section: ";

/// The section a read's header names, when `text` opens with the header of a section read.
fn read_header_section(text: &str) -> Option<String> {
    let end = read_header_end(text)?;
    text[..end]
        .lines()
        .find_map(|line| line.strip_prefix(SECTION_HEADER))
        .map(|section| section.trim().to_string())
}

async fn read_page_part(
    hub_url: &str,
    token: &str,
    route: &str,
) -> error::Result<PagePartResponse> {
    let part: PagePartResponse =
        http::request_json(&with_route(hub_url, route), "GET", Some(token), None).await?;
    if part.outline.is_none() && part.section.is_none() {
        return Err(CliError::Launch(NO_PARTS.into()));
    }
    Ok(part)
}

#[derive(Deserialize)]
struct PageSummaryResponse {
    page: PageSummary,
}

/// An edit is merged and committed by the page's live session, which says
/// what it did besides its text.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EditResponse {
    revision: u64,
    kind: String,
    head_revision: u64,
    // Absent from a Hub before these were reported.
    #[serde(default)]
    schedule_problems: Vec<PageProgramProblem>,
    #[serde(default)]
    removed_sections: Vec<String>,
    #[serde(default)]
    merged_conflicts: u64,
    #[serde(default)]
    hygiene_warnings: Vec<String>,
}

/// A `norn run` block that does not run as written; the wire field keeps its
/// older name.
#[derive(Deserialize)]
struct PageProgramProblem {
    source: String,
    problem: String,
}

/// What an edit did besides its text, one line each, so a writer whose edit
/// dropped sections or left a program block that cannot run sees it at once.
fn render_edit_effects(page: &str, base: u64, edited: &EditResponse) -> String {
    let mut out = String::new();
    if edited.merged_conflicts > 0 {
        out.push_str(&format!(
            "⚠ Merged with {} concurrent conflict(s); both versions were kept on the page — \
             read with `xmatrix page read {page}` and combine them.\n",
            edited.merged_conflicts
        ));
    }
    for section in &edited.removed_sections {
        out.push_str(&format!(
            "⚠ Removed section \"{section}\" and everything under it. If that was not meant, \
             see it with: xmatrix page read {page} --revision {base}\n"
        ));
    }
    for program in &edited.schedule_problems {
        out.push_str(&format!(
            "⚠ This does not run as written: {}\n    {}\n",
            program.problem, program.source
        ));
    }
    for warning in &edited.hygiene_warnings {
        out.push_str(&format!("⚠ {warning}\n"));
    }
    out
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PreReviewResponse {
    head_sha: String,
}

#[derive(Deserialize)]
struct HistoryResponse {
    revisions: Vec<PageRevision>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpaceResponse {
    space_id: String,
}

pub(crate) fn enc(value: &str) -> String {
    urlencoding::encode(value).into_owned()
}

/// The conversation this Run works in, if it is a Run.
fn run_conversation() -> Option<String> {
    xmatrix_cli_core::run_env::var("XMATRIX_AUTO_JOIN_CHANNEL_ID")
        .ok()
        .filter(|value| !value.trim().is_empty())
}

pub(crate) async fn resolve_space(
    hub_url: &str,
    token: &str,
    space: Option<String>,
) -> error::Result<String> {
    if let Some(space) = space.filter(|value| !value.trim().is_empty()) {
        return xmatrix_cli_core::space_ref::resolve_space_ref(hub_url, token, &space).await;
    }
    let Some(conversation) = run_conversation() else {
        return Err(CliError::Launch(
            "pass --space <space-id> (outside a Run there is no conversation to resolve it from)"
                .into(),
        ));
    };
    let url = with_route(
        hub_url,
        &format!("/api/channels/{}/page-space", enc(&conversation)),
    );
    let response: SpaceResponse = http::request_json(&url, "GET", Some(token), None).await?;
    Ok(response.space_id)
}

pub(crate) fn page_route(space: &str, page: &str) -> String {
    format!("/api/spaces/{}/pages/{}", enc(space), enc(page))
}

/// Children listed under their parent, in sibling order.
/// A page's one line, indented under it; nothing for a page that has none yet.
fn push_summary(out: &mut String, page: &PageSummary, depth: usize) {
    let Some(summary) = &page.summary else {
        return;
    };
    let text = summary
        .text
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if !text.is_empty() {
        out.push_str(&format!("{}{}\n", "  ".repeat(depth), text));
    }
}

pub(crate) fn render_page_tree(pages: &[PageSummary], summaries: bool) -> String {
    let mut children: BTreeMap<Option<String>, Vec<&PageSummary>> = BTreeMap::new();
    for page in pages {
        children
            .entry(page.parent_page_id.clone())
            .or_default()
            .push(page);
    }
    for list in children.values_mut() {
        list.sort_by(|a, b| a.position.cmp(&b.position).then(a.page_id.cmp(&b.page_id)));
    }
    let known: std::collections::HashSet<&str> = pages.iter().map(|p| p.page_id.as_str()).collect();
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
        for page in list {
            let marks = format!(
                "{}{}{}",
                if page.governance { " [governance]" } else { "" },
                if page.access_mode == "restricted" {
                    " [restricted]"
                } else {
                    ""
                },
                if page.can_edit { "" } else { " [read-only]" }
            );
            out.push_str(&format!(
                "{}- {} ({} · r{}){}\n",
                "  ".repeat(depth),
                page.title,
                page.page_id,
                page.head_revision,
                marks
            ));
            if summaries {
                push_summary(out, page, depth + 1);
            }
            if depth < 64 {
                walk(
                    out,
                    children,
                    Some(page.page_id.clone()),
                    depth + 1,
                    summaries,
                );
            }
        }
    }
    walk(&mut out, &children, None, 0, summaries);
    // A page whose parent this reader cannot open is shown at the top level.
    for (parent, list) in &children {
        if let Some(parent) = parent
            && !known.contains(parent.as_str())
        {
            for page in list {
                out.push_str(&format!(
                    "- {} ({} · r{})\n",
                    page.title, page.page_id, page.head_revision
                ));
                if summaries {
                    push_summary(&mut out, page, 1);
                }
                walk(
                    &mut out,
                    &children,
                    Some(page.page_id.clone()),
                    1,
                    summaries,
                );
            }
        }
    }
    out
}

/// What changed on a page since a revision someone read.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageChanges {
    pub page_id: String,
    pub since: u64,
    pub head_revision: u64,
    #[serde(default)]
    pub revisions: Vec<PageRevision>,
    #[serde(default)]
    pub diff: Vec<PageDiffPart>,
}

#[derive(Debug, Clone, Deserialize)]
pub(crate) struct PageDiffPart {
    pub kind: String,
    pub lines: Vec<String>,
}

/// The revisions after `since` and a diff of the page since then, with a line of context around each change.
pub(crate) fn render_page_changes(changes: &PageChanges) -> String {
    let mut out = format!(
        "---\npageId: {}\nsince: {}\nheadRevision: {}\n",
        changes.page_id, changes.since, changes.head_revision
    );
    if changes.revisions.is_empty() {
        out.push_str("---\n(no changes)\n");
        return out;
    }
    out.push_str("revisions:\n");
    for revision in &changes.revisions {
        let authors = revision
            .authors
            .iter()
            .map(|a| a.label.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        let mut line = format!(
            "  r{} {} by {}",
            revision.revision, revision.created_at, authors
        );
        if let Some(conversation) = revision.conversation_ids.first() {
            line.push_str(&format!(" in conversation {conversation}"));
        }
        out.push_str(&line);
        out.push('\n');
    }
    out.push_str("---\n");
    let last = changes.diff.len().saturating_sub(1);
    for (index, part) in changes.diff.iter().enumerate() {
        match part.kind.as_str() {
            "added" => part
                .lines
                .iter()
                .for_each(|line| out.push_str(&format!("+ {line}\n"))),
            "removed" => part
                .lines
                .iter()
                .for_each(|line| out.push_str(&format!("- {line}\n"))),
            _ => {
                // Unchanged text: one line of context beside each change.
                let lines = &part.lines;
                let head = if index > 0 { lines.first() } else { None };
                let tail = if index < last && (lines.len() > 1 || head.is_none()) {
                    lines.last()
                } else {
                    None
                };
                let shown = usize::from(head.is_some()) + usize::from(tail.is_some());
                if let Some(line) = head {
                    out.push_str(&format!("  {line}\n"));
                }
                if lines.len() > shown {
                    out.push_str("  …\n");
                }
                if let Some(line) = tail {
                    out.push_str(&format!("  {line}\n"));
                }
            }
        }
    }
    out
}

/// The `blocks:` front matter: per section, its last change and who is on it.
pub(crate) fn render_page_awareness(awareness: &PageAwareness) -> String {
    let mut out = String::new();
    for block in &awareness.blocks {
        let mut lines = Vec::new();
        if let Some(updated) = &block.updated {
            let authors = updated
                .authors
                .iter()
                .map(|a| a.label.as_str())
                .collect::<Vec<_>>()
                .join(", ");
            let mut line = format!(
                "updated: r{} {} by {}",
                updated.revision, updated.created_at, authors
            );
            if let Some(conversation) = updated.conversation_ids.first() {
                line.push_str(&format!(" in conversation {conversation}"));
            }
            lines.push(line);
        }
        for person in &block.present {
            let mut line = format!(
                "{}: {}",
                person.activity.as_deref().unwrap_or("viewing"),
                person.name
            );
            if person.kind == "agent" {
                line.push_str(" (Agent)");
            }
            if let Some(conversation) = &person.conversation_id {
                line.push_str(&format!(" in conversation {conversation}"));
            }
            lines.push(line);
        }
        for agent in &block.working {
            let state = if agent.status == "busy" {
                "working"
            } else {
                "idle"
            };
            lines.push(format!(
                "{state}: {} (Agent) in conversation {}",
                agent.name, agent.conversation_id
            ));
        }
        for discussion in &block.discussions {
            let quote: String = discussion.quote.chars().take(80).collect();
            lines.push(format!(
                "discussion: \"{}\" in conversation {} (link {}; `xmatrix page resolve` once its outcome is in the page)",
                quote.replace('"', "'"),
                discussion.conversation_id,
                discussion.link_id
            ));
        }
        if lines.is_empty() {
            continue;
        }
        let name = if block.block_id.is_empty() {
            "(top)"
        } else {
            block.block_id.as_str()
        };
        out.push_str(&format!("  {name}:\n"));
        for line in lines {
            out.push_str(&format!("    {line}\n"));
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

/// The page with its header; the header carries each section's awareness when it is known.
pub(crate) fn render_page_document_with(
    page: &PageDocument,
    awareness: Option<&PageAwareness>,
) -> String {
    let authors = page
        .revision_info
        .authors
        .iter()
        .map(|author| author.label.clone())
        .collect::<Vec<_>>()
        .join(", ");
    let mut header = format!(
        "---\npageId: {}\ntitle: {}\nrevision: {}\nheadRevision: {}\ncanEdit: {}\nlastEditedBy: {}\n",
        page.summary.page_id,
        page.summary.title,
        page.revision_info.revision,
        page.summary.head_revision,
        page.summary.can_edit,
        authors
    );
    if page.summary.agent_suggest_only {
        header.push_str("agentEdits: suggestions for a human to accept\n");
    }
    if let Some(awareness) = awareness {
        header.push_str(&render_page_awareness(awareness));
    }
    header.push_str("---\n");
    format!("{header}{}", page.body)
}

/// The page's text as the Agent reads it (`page_media`): each image pasted
/// into the page is saved on this machine, as Channel images are, and named
/// by its local path where it stands. A video, or an image that could not be
/// saved, keeps the page's reference.
pub(crate) async fn page_text_for_agent(
    hub_url: &str,
    token: &str,
    space: &str,
    page: &str,
    body: &str,
) -> String {
    let mut seen = HashSet::new();
    let targets: Vec<(String, &'static str)> = page_media::page_media_images(body)
        .into_iter()
        .filter_map(|file| {
            let mime_type = file
                .rsplit_once('.')
                .and_then(|(_, extension)| page_media::page_media_type(extension))
                .filter(|mime_type| mime_type.starts_with("image/"))?;
            seen.insert(file.clone()).then_some((file, mime_type))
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
            let fetched = media
                .fetch(|| async {
                    http::client()?
                        .get(&url)
                        .bearer_auth(token)
                        .send()
                        .await
                        .map_err(|err| CliError::Http(format!("page image request failed: {err}")))
                })
                .await;
            (file, fetched)
        })
        .buffer_unordered(MEDIA_FETCH_CONCURRENCY);
    while let Some((file, fetched)) = downloads.next().await {
        match fetched {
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

/// Text the Agent writes into a page, as the page takes it (`page_media`):
/// the images it read are the page's own again, and an image of a local file
/// is refused — one the page already showed at `base` is not the Agent's to
/// answer for. The header `page read` prints is not the page's (`page_text`).
async fn page_text_from_agent(
    hub_url: &str,
    token: &str,
    space: &str,
    base: Option<(&str, u64)>,
    text: &str,
) -> error::Result<String> {
    let text = page_text(text)?;
    let (written, refused) = page_media::to_page(text, HashSet::new());
    let Some((page, revision)) = base.filter(|_| !refused.is_empty()) else {
        return refused_or(written, &refused);
    };
    let url = with_route(
        hub_url,
        &format!("{}?revision={revision}", page_route(space, page)),
    );
    let response: PageResponse = http::request_json(&url, "GET", Some(token), None).await?;
    let existing = page_media::image_destinations(&response.page.body)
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

/// How a Run writes into the page as it replies, said where it reads the page.
fn live_write_hint(page_id: &str) -> String {
    format!(
        "{LIVE_WRITE_HINT}{page_id}⟧ ⟦after \"words on the page\"⟧ markdown ⟦/write⟧ goes into the page as you write it\n"
    )
}

const LIVE_WRITE_HINT: &str = "writeLive: in your reply, ⟦write page:";

/// What `page read` prints: the page under its header, whose last lines say how the page's
/// programs stand and how a Run writes into it.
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

/// The keys a whole-page or one-section read prints above its text. A header with any other
/// key is another read (an outline, history, changes or a later view), whose text is not the page.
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

/// The page's own text in what an Agent writes into it (`page edit`, `page create`): all of
/// what `page read` printed leaves its header out. A line of that header anywhere else means
/// the text was cut out of a read by hand, so nothing is written: a page never carries it.
/// A read that is not the whole page or one section is refused before any request, because
/// writing its text back would replace the page with an outline, a diff or a history.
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

/// The first top-level key of a read's header that only a whole-page or section read prints.
fn partial_read_key(header: &str) -> Option<&str> {
    header.lines().find_map(|line| {
        if line.is_empty() || line == "---" || line.starts_with(' ') || line.starts_with('\t') {
            return None;
        }
        let (key, _) = line.split_once(':')?;
        (!PAGE_READ_HEADER_KEYS.contains(&key)).then_some(key)
    })
}

/// Where the page's text starts in `text` that opens with the header `page read` prints.
fn read_header_end(text: &str) -> Option<usize> {
    let mut end = 0;
    for (index, line) in text.split_inclusive('\n').enumerate() {
        end += line.len();
        let line = line.trim_end();
        match index {
            0 if line != "---" => return None,
            1 if !line.starts_with("pageId: ") => return None,
            0 | 1 => {}
            _ if line == "---" => return Some(end),
            _ => {}
        }
    }
    None
}

/// The first line outside fenced code that only `page read`'s header writes, numbered from 1.
fn read_header_line(text: &str) -> Option<(usize, &str)> {
    let mut fence: Option<String> = None;
    for (index, line) in text.lines().enumerate() {
        let line = line.trim();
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
        let header = line
            .strip_prefix("pageId: ")
            .is_some_and(|id| !id.is_empty() && !id.contains(char::is_whitespace))
            || line
                .strip_prefix("headRevision: ")
                .is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
            || line.starts_with(LIVE_WRITE_HINT);
        if fence.is_none() && header {
            return Some((index + 1, line));
        }
    }
    None
}

/// Page markdown can be resent with -f or --stdin.
pub(crate) const PAGE_TEXT_ROUTES: TextRoutes<'static> = TextRoutes {
    stdin: true,
    file_flag: Some("-f"),
};

pub(crate) fn read_body_for(
    label: &str,
    body: Option<String>,
    file: Option<PathBuf>,
    stdin: bool,
) -> error::Result<String> {
    let given = [body.is_some(), file.is_some(), stdin]
        .iter()
        .filter(|x| **x)
        .count();
    if given != 1 {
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

fn read_body(body: Option<String>, file: Option<PathBuf>, stdin: bool) -> error::Result<String> {
    read_body_for("page markdown", body, file, stdin)
}

async fn resolve_page_target(
    hub_url: &str,
    token: &str,
    space: Option<String>,
    raw_page: String,
) -> error::Result<(String, String)> {
    if let Some(public_id) = xmatrix_cli_core::route_key::share_short_id(&raw_page, "p") {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct ShareResolveTarget {
            space_id: String,
            target_id: String,
        }
        #[derive(Deserialize)]
        struct ShareResolveResponse {
            target: ShareResolveTarget,
        }
        let route = format!("/api/share/resolve/page/{public_id}");
        let response: ShareResolveResponse =
            http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
        let resolved_space = match space {
            Some(explicit) => resolve_space(hub_url, token, Some(explicit)).await?,
            None => response.target.space_id,
        };
        return Ok((resolved_space, response.target.target_id));
    }
    let resolved_space = resolve_space(hub_url, token, space).await?;
    Ok((resolved_space, raw_page))
}

pub async fn cmd_page(hub_url: &str, token: &str, command: PageCommand) -> error::Result<()> {
    match command {
        PageCommand::Upload { page, file, space } => {
            let (space, page) = resolve_page_target(hub_url, token, space, page).await?;
            println!(
                "{}",
                crate::page_upload::upload(hub_url, token, &space, &page, &file).await?
            );
            Ok(())
        }
        PageCommand::Linked { conversation } => {
            let conversation = conversation.or_else(run_conversation).ok_or_else(|| {
                CliError::Launch("page linked needs --conversation outside a Run".into())
            })?;
            let pages = linked_pages(hub_url, token, &channel_pages_route(&conversation)).await?;
            print!("{}", render_linked_pages(&pages));
            Ok(())
        }
        PageCommand::Tree { space, summaries } => {
            let space = resolve_space(hub_url, token, space).await?;
            let url = with_route(hub_url, &format!("/api/spaces/{}/pages", enc(&space)));
            let response: TreeResponse = http::request_json(&url, "GET", Some(token), None).await?;
            if response.pages.is_empty() {
                println!("(no pages yet)");
            } else {
                print!("{}", render_page_tree(&response.pages, summaries));
            }
            Ok(())
        }
        PageCommand::Search { query, space } => {
            let query = query.join(" ");
            if query.trim().is_empty() {
                return Err(CliError::Launch("page search needs words to find".into()));
            }
            let space = resolve_space(hub_url, token, space).await?;
            let route = format!(
                "/api/spaces/{}/pages/search?query={}",
                enc(&space),
                enc(query.trim())
            );
            let response: SearchResponse =
                http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
            if response.results.is_empty() {
                println!("(no page holds every word of that; try fewer words)");
            } else {
                print!("{}", render_page_search(&response.results));
            }
            Ok(())
        }
        PageCommand::Read {
            page,
            space,
            revision,
            since,
            block,
            outline,
            section,
            no_link,
        } => {
            let (space, page) = resolve_page_target(hub_url, token, space, page).await?;
            if outline || section.is_some() {
                let mut query = Vec::new();
                if let Some(revision) = revision {
                    query.push(format!("revision={revision}"));
                }
                match &section {
                    Some(section) => query.push(format!("section={}", enc(section))),
                    None => query.push("outline=1".into()),
                }
                if !no_link && let Some(conversation) = run_conversation() {
                    query.push(format!("conversationId={}", enc(&conversation)));
                    if let Some(section) = section.as_ref().filter(|section| !section.is_empty()) {
                        query.push(format!("blockId={}", enc(section)));
                    }
                }
                let route = format!("{}?{}", page_route(&space, &page), query.join("&"));
                let mut part = read_page_part(hub_url, token, &route).await?;
                match (&part.outline, &part.section) {
                    (Some(outline), _) => print!("{}", render_page_outline(&part.page, outline)),
                    (None, Some(mark)) => {
                        part.page.body = page_text_for_agent(
                            hub_url,
                            token,
                            &space,
                            &part.page.summary.page_id,
                            &part.page.body,
                        )
                        .await;
                        print!("{}", render_page_section(&part.page, &mark.id));
                    }
                    (None, None) => {}
                }
                return Ok(());
            }
            if let Some(since) = since {
                let route = format!("{}/changes?since={since}", page_route(&space, &page));
                let changes: PageChanges =
                    http::request_json(&with_route(hub_url, &route), "GET", Some(token), None)
                        .await?;
                print!("{}", render_page_changes(&changes));
                return Ok(());
            }
            let mut query = Vec::new();
            if let Some(revision) = revision {
                query.push(format!("revision={revision}"));
            }
            if !no_link && let Some(conversation) = run_conversation() {
                query.push(format!("conversationId={}", enc(&conversation)));
                if let Some(block) = &block {
                    query.push(format!("blockId={}", enc(block)));
                }
            }
            let mut route = page_route(&space, &page);
            if !query.is_empty() {
                route.push('?');
                route.push_str(&query.join("&"));
            }
            let url = with_route(hub_url, &route);
            let response: PageResponse = http::request_json(&url, "GET", Some(token), None).await?;
            let mut page_read = response.page;
            // The head is read with who is on what; an older revision stands alone.
            // Awareness, program status, and embedded page images are independent
            // reads and run concurrently once the page read itself has linked this Run.
            let awareness_route = format!("{}/awareness", page_route(&space, &page));
            let (awareness, programs, rendered_body): (Option<PageAwareness>, _, String) = join3(
                async {
                    if revision.is_none() {
                        http::request_json(&with_route(hub_url, &awareness_route), "GET", Some(token), None)
                            .await
                            .ok()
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
            let response = PageResponse { page: page_read };
            // A page's Norn programs run from its text: the header says how each one stands.
            let mut header = crate::page_program::render_page_programs_header(&programs);
            // A Run's reply goes into a page as it is written (runtime_page_stream_write).
            if run_conversation().is_some()
                && response.page.summary.can_edit
                && !response.page.summary.agent_suggest_only
                && revision.is_none()
            {
                header.push_str(&live_write_hint(&response.page.summary.page_id));
            }
            print!(
                "{}",
                render_page_read(&response.page, awareness.as_ref(), &header)
            );
            Ok(())
        }
        PageCommand::Edit {
            page,
            base,
            space,
            body,
            file,
            stdin,
            mut blocks,
            section,
            conversation,
            remove_programs,
        } => {
            let (space, page) = resolve_page_target(hub_url, token, space, page).await?;
            let text = read_body(body, file, stdin)?;
            // What a section read printed is written back as that section, never as the page.
            let section = section.or_else(|| read_header_section(&text));
            if let Some(section) = &section {
                // A Hub that ignored the section would take its text for the whole page: ask first.
                let route = format!(
                    "{}?revision={base}&section={}",
                    page_route(&space, &page),
                    enc(section)
                );
                read_page_part(hub_url, token, &route).await?;
                if blocks.is_empty() && !section.is_empty() {
                    blocks.push(section.clone());
                }
            }
            let text =
                page_text_from_agent(hub_url, token, &space, Some((&page, base)), &text).await?;
            let conversations: Vec<String> =
                conversation.or_else(run_conversation).into_iter().collect();
            let url = with_route(hub_url, &page_route(&space, &page));
            let mut payload = json!({
                "baseRevision": base,
                "body": text,
                "conversationIds": conversations,
                "blockIds": blocks,
            });
            if let Some(section) = &section {
                payload["sectionId"] = json!(section);
            }
            if !remove_programs.is_empty() {
                payload["removePrograms"] = json!(remove_programs);
            }
            let result: error::Result<EditResponse> =
                http::request_json(&url, "PUT", Some(token), Some(payload)).await;
            match result {
                Ok(edited) => {
                    let verb = if edited.kind == "suggestion" {
                        "Suggested"
                    } else {
                        "Committed"
                    };
                    println!(
                        "{} {} revision {} of {} (head r{})",
                        "✓".green().bold(),
                        verb,
                        edited.revision,
                        page,
                        edited.head_revision
                    );
                    print!("{}", render_edit_effects(&page, base, &edited));
                    Ok(())
                }
                Err(error)
                    if error
                        .http_message()
                        .is_some_and(|message| message.contains("changed since you read it")) =>
                {
                    let message = error.to_string();
                    // Hand the Agent the current head so it can merge and retry.
                    let current: PageResponse = http::request_json(
                        &with_route(hub_url, &format!("{}?", page_route(&space, &page))),
                        "GET",
                        Some(token),
                        None,
                    )
                    .await?;
                    eprintln!(
                        "{} {message}\nCurrent head (r{}) follows; merge your change into it and edit again with --base {}:",
                        "!".yellow().bold(),
                        current.page.summary.head_revision,
                        current.page.summary.head_revision
                    );
                    print!("{}", render_page_document(&current.page));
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
            body,
            file,
            stdin,
        } => {
            let space = resolve_space(hub_url, token, space).await?;
            let mut request = json!({ "title": title });
            if body.is_some() || file.is_some() || stdin {
                let text = read_body(body, file, stdin)?;
                request["body"] =
                    json!(page_text_from_agent(hub_url, token, &space, None, &text).await?);
            }
            if let Some(parent) = parent {
                request["parentPageId"] = json!(parent);
            }
            if let Some(after) = after {
                request["afterPageId"] = json!(after);
            }
            if restricted {
                request["accessMode"] = json!("restricted");
            }
            let url = with_route(hub_url, &format!("/api/spaces/{}/pages", enc(&space)));
            let created: PageSummaryResponse =
                http::request_json(&url, "POST", Some(token), Some(request)).await?;
            println!(
                "{} Created {} ({} · r{})",
                "✓".green().bold(),
                created.page.title,
                created.page.page_id,
                created.page.head_revision
            );
            Ok(())
        }
        PageCommand::Move {
            page,
            parent,
            root,
            after,
            before,
            space,
        } => {
            if parent.is_none() && !root && after.is_none() && before.is_none() {
                return Err(CliError::Http(
                    "Name where the page goes: --under <page>, --root, --after <page>, or --before <page>"
                        .into(),
                ));
            }
            let (space, page) = resolve_page_target(hub_url, token, space, page).await?;
            let mut request = json!({});
            if root {
                request["parentPageId"] = serde_json::Value::Null;
            } else if let Some(parent) = parent {
                request["parentPageId"] = json!(parent);
            }
            if let Some(after) = after {
                request["afterPageId"] = json!(after);
            }
            if let Some(before) = before {
                request["beforePageId"] = json!(before);
            }
            let url = with_route(hub_url, &page_route(&space, &page));
            let moved: PageSummaryResponse =
                http::request_json(&url, "PATCH", Some(token), Some(request)).await?;
            println!(
                "{} Moved {} under {}",
                "✓".green().bold(),
                moved.page.title,
                moved.page.parent_page_id.as_deref().unwrap_or("the root")
            );
            Ok(())
        }
        PageCommand::History { page, space } => {
            let (space, page) = resolve_page_target(hub_url, token, space, page).await?;
            let url = with_route(hub_url, &format!("{}/history", page_route(&space, &page)));
            let response: HistoryResponse =
                http::request_json(&url, "GET", Some(token), None).await?;
            for revision in response.revisions {
                let authors = revision
                    .authors
                    .iter()
                    .map(|author| format!("{} ({})", author.label, author.kind))
                    .collect::<Vec<_>>()
                    .join(", ");
                println!(
                    "r{} {} {} by {}{}",
                    revision.revision,
                    revision.kind,
                    revision.created_at,
                    authors,
                    if revision.conversation_ids.is_empty() {
                        String::new()
                    } else {
                        format!(" · from {}", revision.conversation_ids.join(", "))
                    }
                );
            }
            Ok(())
        }
        PageCommand::Summary {
            page,
            base,
            space,
            body,
            stdin,
        } => {
            let (space, page) = resolve_page_target(hub_url, token, space, page).await?;
            let text = read_body(body, None, stdin)?;
            let url = with_route(hub_url, &format!("{}/summary", page_route(&space, &page)));
            let response: serde_json::Value = http::request_json(
                &url,
                "PUT",
                Some(token),
                Some(json!({ "baseRevision": base, "summary": text })),
            )
            .await?;
            println!(
                "{} Summary of {} at r{}: {}",
                "✓".green().bold(),
                page,
                base,
                response["summary"]["text"].as_str().unwrap_or_default()
            );
            Ok(())
        }
        PageCommand::PreReview { verdict, summary } => {
            let conversation = run_conversation().ok_or_else(|| {
                CliError::Launch("run this from the pull request's review conversation".into())
            })?;
            let url = with_route(
                hub_url,
                &format!("/api/channels/{}/pre-review", enc(&conversation)),
            );
            let response: PreReviewResponse = http::request_json(
                &url,
                "POST",
                Some(token),
                Some(json!({ "verdict": verdict, "summary": summary })),
            )
            .await?;
            println!(
                "{} Recorded pre-review {verdict} on {}",
                "✓".green().bold(),
                response.head_sha
            );
            Ok(())
        }
        PageCommand::Migration { command } => cmd_page_migration(hub_url, token, command).await,
        PageCommand::Comment { command } => cmd_page_comment(hub_url, token, command).await,
        PageCommand::Crystallize {
            link_id,
            to,
            note,
            launch,
            wait,
            final_for,
            space,
            json: as_json,
        } => {
            let space_id = resolve_space(hub_url, token, space).await?;
            let mut payload = serde_json::Map::new();
            if let Some(target) = to {
                payload.insert("to".into(), serde_json::Value::String(target));
            }
            if let Some(note_text) = note {
                payload.insert("note".into(), serde_json::Value::String(note_text));
            }
            if launch {
                payload.insert("launch".into(), serde_json::Value::Bool(true));
            }
            if wait {
                payload.insert("wait".into(), serde_json::Value::Bool(true));
            }
            if let Some(exec_id) = final_for {
                payload.insert("finalForExecutionId".into(), serde_json::Value::String(exec_id));
            }
            let url = with_route(
                hub_url,
                &format!(
                    "/api/spaces/{}/page-links/{}/crystallize",
                    enc(&space_id),
                    enc(&link_id)
                ),
            );
            let res: serde_json::Value = http::request_json(
                &url,
                "POST",
                Some(token),
                Some(serde_json::Value::Object(payload)),
            )
            .await?;
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                let resolver = res["resolver"].as_str().unwrap_or("auto");
                let trig = &res["triggerMessage"];
                println!(
                    "{} Initiated crystallization for page discussion {link_id} via @{resolver} [#{} ({})]",
                    "✓".green().bold(),
                    trig["sequence"].as_u64().unwrap_or(0),
                    trig["messageId"].as_str().unwrap_or("")
                );
            }
            Ok(())
        }
    }
}

async fn cmd_page_comment(
    hub_url: &str,
    token: &str,
    command: PageCommentCommand,
) -> error::Result<()> {
    match command {
        PageCommentCommand::List {
            page,
            all,
            space,
            json: as_json,
        } => {
            let space_id = resolve_space(hub_url, token, space).await?;
            let suffix = if all {
                "comments?includeResolved=true"
            } else {
                "comments"
            };
            let url = with_route(
                hub_url,
                &format!(
                    "/api/spaces/{}/pages/{}/{suffix}",
                    enc(&space_id),
                    enc(&page)
                ),
            );
            let res: serde_json::Value = http::request_json(&url, "GET", Some(token), None).await?;
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res)?);
                return Ok(());
            }
            let comments = res["comments"].as_array().cloned().unwrap_or_default();
            if comments.is_empty() {
                println!("No page comments.");
                return Ok(());
            }
            for item in &comments {
                let id = item["commentId"].as_str().unwrap_or("");
                let status = item["status"].as_str().unwrap_or("open");
                let block = item["blockId"].as_str().unwrap_or("");
                let author = item["authorLabel"].as_str().unwrap_or("unknown");
                let quote = item["anchor"]["quote"].as_str().unwrap_or("");
                let body = item["body"].as_str().unwrap_or("");
                if quote.is_empty() {
                    println!("[{status}] {id} (#{block}) {author}: {body}");
                } else {
                    println!("[{status}] {id} (#{block}) {author} on \"{quote}\": {body}");
                }
                if let Some(replies) = item["replies"].as_array() {
                    for reply in replies {
                        let r_author = reply["authorLabel"].as_str().unwrap_or("unknown");
                        let r_body = reply["body"].as_str().unwrap_or("");
                        println!("    - {r_author}: {r_body}");
                    }
                }
            }
            Ok(())
        }
        PageCommentCommand::Add {
            page,
            quote,
            block,
            before,
            after,
            body: text,
            space,
            json: as_json,
        } => {
            let space_id = resolve_space(hub_url, token, space).await?;
            let mut payload = serde_json::Map::new();
            payload.insert("quote".into(), serde_json::Value::String(quote));
            payload.insert("body".into(), serde_json::Value::String(text));
            if let Some(block_id) = block {
                payload.insert("blockId".into(), serde_json::Value::String(block_id));
            }
            if let Some(ctx_before) = before {
                payload.insert("contextBefore".into(), serde_json::Value::String(ctx_before));
            }
            if let Some(ctx_after) = after {
                payload.insert("contextAfter".into(), serde_json::Value::String(ctx_after));
            }
            let url = with_route(
                hub_url,
                &format!("/api/spaces/{}/pages/{}/comments", enc(&space_id), enc(&page)),
            );
            let res: serde_json::Value = http::request_json(
                &url,
                "POST",
                Some(token),
                Some(serde_json::Value::Object(payload)),
            )
            .await?;
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                let id = res["comment"]["commentId"].as_str().unwrap_or("");
                let block_id = res["comment"]["blockId"].as_str().unwrap_or("");
                println!(
                    "{} Commented on page {page} (#{block_id}, commentId={id})",
                    "✓".green().bold()
                );
            }
            Ok(())
        }
        PageCommentCommand::Reply {
            page,
            comment_id,
            body: text,
            space,
            json: as_json,
        } => {
            let space_id = resolve_space(hub_url, token, space).await?;
            let url = with_route(
                hub_url,
                &format!(
                    "/api/spaces/{}/pages/{}/comments/{}/replies",
                    enc(&space_id),
                    enc(&page),
                    enc(&comment_id)
                ),
            );
            let res: serde_json::Value =
                http::request_json(&url, "POST", Some(token), Some(json!({ "body": text })))
                    .await?;
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                println!(
                    "{} Replied to page {page} comment {comment_id}",
                    "✓".green().bold()
                );
            }
            Ok(())
        }
        PageCommentCommand::Resolve {
            page,
            comment_id,
            reopen,
            space,
            json: as_json,
        } => {
            let space_id = resolve_space(hub_url, token, space).await?;
            let status = if reopen { "open" } else { "resolved" };
            let url = with_route(
                hub_url,
                &format!(
                    "/api/spaces/{}/pages/{}/comments/{}",
                    enc(&space_id),
                    enc(&page),
                    enc(&comment_id)
                ),
            );
            let res: serde_json::Value = http::request_json(
                &url,
                "PATCH",
                Some(token),
                Some(json!({ "status": status })),
            )
            .await?;
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                let verb = if reopen { "Reopened" } else { "Resolved" };
                println!(
                    "{} {verb} page {page} comment {comment_id}",
                    "✓".green().bold()
                );
            }
            Ok(())
        }
        PageCommentCommand::Crystallize {
            page,
            comment_id,
            to,
            channel,
            note,
            launch,
            wait,
            final_for,
            space,
            json: as_json,
        } => {
            let space_id = resolve_space(hub_url, token, space).await?;
            let mut payload = serde_json::Map::new();
            if let Some(target) = to {
                payload.insert("to".into(), serde_json::Value::String(target));
            }
            if let Some(channel_id) = channel {
                payload.insert("channelId".into(), serde_json::Value::String(channel_id));
            }
            if let Some(note_text) = note {
                payload.insert("note".into(), serde_json::Value::String(note_text));
            }
            if launch {
                payload.insert("launch".into(), serde_json::Value::Bool(true));
            }
            if wait {
                payload.insert("wait".into(), serde_json::Value::Bool(true));
            }
            if let Some(exec_id) = final_for {
                payload.insert("finalForExecutionId".into(), serde_json::Value::String(exec_id));
            }
            let url = with_route(
                hub_url,
                &format!(
                    "/api/spaces/{}/pages/{}/comments/{}/crystallize",
                    enc(&space_id),
                    enc(&page),
                    enc(&comment_id)
                ),
            );
            let res: serde_json::Value = http::request_json(
                &url,
                "POST",
                Some(token),
                Some(serde_json::Value::Object(payload)),
            )
            .await?;
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else if res["mode"].as_str() == Some("self") {
                println!(
                    "{} Marked page {page} comment {comment_id} as resolving (self)",
                    "✓".green().bold()
                );
            } else {
                let resolver = res["resolver"].as_str().unwrap_or("auto");
                let trig = &res["triggerMessage"];
                println!(
                    "{} Initiated crystallization on page {page} comment {comment_id} via @{resolver} [#{} ({})]",
                    "✓".green().bold(),
                    trig["sequence"].as_u64().unwrap_or(0),
                    trig["messageId"].as_str().unwrap_or("")
                );
            }
            Ok(())
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageMigrationView {
    pub state: String,
    pub version: u64,
    pub drafter: Option<PageAuthor>,
    pub draft: PageMigrationDraftView,
}

#[derive(Debug, Deserialize)]
pub(crate) struct PageMigrationDraftView {
    pub pages: Vec<PageMigrationDraftPageView>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageMigrationDraftPageView {
    pub key: String,
    pub parent_key: Option<String>,
    pub title: String,
    pub sources: Vec<String>,
}

/// The drafted tree as an outline: each page's key, title and source count.
pub(crate) fn render_page_migration(view: &PageMigrationView) -> String {
    let mut out = format!("state: {} · version: {}", view.state, view.version);
    if let Some(drafter) = &view.drafter {
        out.push_str(&format!(" · drafted by {}", drafter.label));
    }
    out.push('\n');
    let mut depth: BTreeMap<&str, usize> = BTreeMap::new();
    for page in &view.draft.pages {
        let level = page
            .parent_key
            .as_deref()
            .and_then(|parent| depth.get(parent))
            .map_or(0, |parent| parent + 1);
        depth.insert(&page.key, level);
        out.push_str(&format!(
            "{}- {} [{}] · {} source(s)\n",
            "  ".repeat(level),
            page.title,
            page.key,
            page.sources.len()
        ));
    }
    out
}

async fn cmd_page_migration(
    hub_url: &str,
    token: &str,
    command: PageMigrationCommand,
) -> error::Result<()> {
    match command {
        PageMigrationCommand::Show { space, json } => {
            let space = resolve_space(hub_url, token, space).await?;
            let url = with_route(
                hub_url,
                &format!("/api/spaces/{}/page-migration", enc(&space)),
            );
            let response: serde_json::Value =
                http::request_json(&url, "GET", Some(token), None).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&response)?);
            } else {
                let view: PageMigrationView = serde_json::from_value(response)?;
                print!("{}", render_page_migration(&view));
            }
            Ok(())
        }
        PageMigrationCommand::Submit {
            input,
            replaces,
            space,
        } => {
            let space = resolve_space(hub_url, token, space).await?;
            let text = std::fs::read_to_string(&input)
                .map_err(|e| CliError::Launch(format!("read {}: {e}", input.display())))?;
            let draft: serde_json::Value = serde_json::from_str(&text)
                .map_err(|e| CliError::Launch(format!("{} is not JSON: {e}", input.display())))?;
            let url = with_route(
                hub_url,
                &format!("/api/spaces/{}/page-migration/draft", enc(&space)),
            );
            let view: PageMigrationView = http::request_json(
                &url,
                "PUT",
                Some(token),
                Some(json!({ "version": replaces, "draft": draft })),
            )
            .await?;
            println!(
                "{} Submitted draft version {} with {} page(s); a Space owner or admin reviews it in Pages",
                "✓".green().bold(),
                view.version,
                view.draft.pages.len()
            );
            Ok(())
        }
        PageMigrationCommand::Apply { version, space } => {
            let space = resolve_space(hub_url, token, space).await?;
            let url = with_route(
                hub_url,
                &format!("/api/spaces/{}/page-migration/apply", enc(&space)),
            );
            let view: PageMigrationView = http::request_json(
                &url,
                "POST",
                Some(token),
                Some(json!({ "version": version })),
            )
            .await?;
            println!(
                "{} The Space now runs on pages (state {}, version {})",
                "✓".green().bold(),
                view.state,
                view.version
            );
            Ok(())
        }
    }
}

#[derive(Deserialize)]
struct LinkedPagesResponse {
    pages: Vec<PageDocument>,
}

/// The pages a conversation is linked to, whole, as the mirror reader.
pub(crate) async fn linked_pages(
    hub_url: &str,
    token: &str,
    route: &str,
) -> error::Result<Vec<PageDocument>> {
    let url = with_route(hub_url, route);
    let response: LinkedPagesResponse = http::request_json(&url, "GET", Some(token), None).await?;
    Ok(response.pages)
}

/// A read-only, on-demand snapshot; no local files or persistent cache.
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

    #[test]
    fn edit_reports_removed_sections_and_program_blocks_that_cannot_run() {
        let edited: EditResponse = serde_json::from_value(json!({
            "revision": 225, "kind": "edit", "headRevision": 225,
            "removedSections": ["Releases"],
            "scheduleProblems": [{ "source": "```norn run",
              "problem": "1:1 Unbound name remind" }],
        }))
        .unwrap();
        assert_eq!(
            render_edit_effects("roadmap", 224, &edited),
            "⚠ Removed section \"Releases\" and everything under it. If that was not meant, see it with: xmatrix page read roadmap --revision 224\n\
             ⚠ This does not run as written: 1:1 Unbound name remind\n    ```norn run\n"
        );
    }

    #[test]
    fn edit_from_an_older_hub_reports_nothing_more() {
        let edited: EditResponse =
            serde_json::from_value(json!({ "revision": 2, "kind": "edit", "headRevision": 2 }))
                .unwrap();
        assert_eq!(render_edit_effects("p", 1, &edited), "");
    }

    #[test]
    fn edit_reports_preserved_concurrent_conflicts() {
        let edited: EditResponse = serde_json::from_value(json!({
            "revision": 4, "kind": "edit", "headRevision": 4, "mergedConflicts": 2
        }))
        .unwrap();
        let notice = render_edit_effects("roadmap", 2, &edited);
        assert!(notice.contains("2 concurrent conflict(s)"), "{notice}");
        assert!(notice.contains("xmatrix page read roadmap"), "{notice}");
    }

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

    fn document(id: &str, body: &str) -> PageDocument {
        PageDocument {
            summary: page(id, None, "V"),
            body: body.into(),
            revision_info: PageRevision {
                revision: 7,
                kind: "edit".into(),
                authors: vec![],
                conversation_ids: vec![],
                created_at: "2026-09-30T00:00:00Z".into(),
            },
        }
    }

    #[test]
    fn an_outline_lists_headings_by_depth_with_their_slug_and_size() {
        let entry = |id: &str, title: &str, depth, chars| PageOutlineEntry {
            id: id.into(),
            title: title.into(),
            depth,
            chars,
        };
        let rendered = render_page_outline(
            &document("plan", ""),
            &[
                entry("", "", 0, 12),
                entry("plan", "Plan", 1, 900),
                entry("now", "Now", 2, 400),
            ],
        );
        assert!(rendered.starts_with("---\npageId: plan\ntitle: PLAN\nrevision: 7\n"));
        assert!(rendered.ends_with(
            "---\n- (text before the first heading) · 12 chars\n- Plan (#plan) · 900 chars\n  - Now (#now) · 400 chars\n"
        ));
    }

    #[test]
    fn a_section_read_written_back_names_its_section_and_leaves_its_header_out() {
        let rendered = render_page_section(&document("plan", "## Now\n\nship\n"), "now");
        assert!(rendered.contains(
            "section: now\nedit: xmatrix page edit plan --base 7 --section now -f <file>\n---\n## Now\n\nship\n"
        ));
        assert_eq!(read_header_section(&rendered).as_deref(), Some("now"));
        assert_eq!(page_text(&rendered).unwrap(), "## Now\n\nship\n");
        // A whole-page read names no section, and a page that merely says `section:` is not a header.
        let whole = render_page_document_with(&document("plan", "# Plan\n"), None);
        assert_eq!(read_header_section(&whole), None);
        assert_eq!(read_header_section("section: now\n## Now\n"), None);
    }

    #[test]
    fn a_partial_read_is_never_written_back_as_the_page() {
        let doc = document("plan", "## Now\n\nship\n");
        let outline = render_page_outline(
            &document("plan", ""),
            &[PageOutlineEntry {
                id: "now".into(),
                title: "Now".into(),
                depth: 1,
                chars: 10,
            }],
        );
        let changes = render_page_changes(&PageChanges {
            page_id: "plan".into(),
            since: 1,
            head_revision: 7,
            revisions: vec![],
            diff: vec![],
        });
        let revisions = "---\npageId: plan\nrevisions:\n  r7 by ana\n---\n# Plan\n".to_string();
        for (rendered, key) in [
            (&outline, "outline"),
            (&changes, "since"),
            (&revisions, "revisions"),
        ] {
            let refused = page_text(rendered).unwrap_err().to_string();
            assert!(refused.contains(&format!("`{key}:`")), "{refused}");
            assert!(refused.contains("partial `xmatrix page read`"), "{refused}");
        }
        // The whole page and one section still write back.
        assert_eq!(page_text(&render_page_document(&doc)).unwrap(), doc.body);
        assert_eq!(
            page_text(&render_page_section(&doc, "now")).unwrap(),
            doc.body
        );
    }

    #[test]
    fn tree_shows_each_page_s_line_only_when_asked() {
        let pages = [
            PageSummary {
                summary: Some(PageSummaryLine {
                    text: "Ships\nFriday".into(),
                }),
                ..page("plan", None, "V")
            },
            page("notes", Some("plan"), "V"),
        ];
        assert_eq!(
            render_page_tree(&pages, true),
            "- PLAN (plan · r1)\n  Ships Friday\n  - NOTES (notes · r1)\n"
        );
        assert_eq!(
            render_page_tree(&pages, false),
            "- PLAN (plan · r1)\n  - NOTES (notes · r1)\n"
        );
    }

    #[test]
    fn search_names_each_hit_by_its_reference_and_shows_the_text_around_it() {
        let hit = |block: &str, snippet: &str| PageSearchHit {
            page_id: "p1".into(),
            title: "Plan".into(),
            block_id: block.into(),
            block_title: if block.is_empty() {
                String::new()
            } else {
                "Goals".into()
            },
            snippet: snippet.into(),
        };
        assert_eq!(
            render_page_search(&[hit("goals", "…ship the\nledger…"), hit("", "Plan")]),
            "- Plan › Goals (page:p1#goals)\n  …ship the ledger…\n- Plan (page:p1)\n"
        );
    }

    #[test]
    fn tree_marks_the_governance_page() {
        let rules = PageSummary {
            governance: true,
            can_edit: false,
            ..page("rules", None, "V")
        };
        assert_eq!(
            render_page_tree(&[rules], false),
            "- RULES (rules · r1) [governance] [read-only]\n"
        );
    }

    #[test]
    fn tree_lists_children_under_their_parent_in_sibling_order() {
        let rendered = render_page_tree(
            &[
                page("b", Some("root"), "W"),
                page("root", None, "V"),
                page("a", Some("root"), "V"),
                page("orphan", Some("hidden"), "V"),
            ],
            false,
        );
        assert_eq!(
            rendered,
            "- ROOT (root · r1)\n  - A (a · r1)\n  - B (b · r1)\n- ORPHAN (orphan · r1)\n"
        );
    }

    #[test]
    fn document_header_carries_the_revision_to_edit_against() {
        let doc = PageDocument {
            summary: page("p", None, "V"),
            body: "# P\n".into(),
            revision_info: PageRevision {
                revision: 1,
                kind: "edit".into(),
                authors: vec![PageAuthor {
                    kind: "user".into(),
                    label: "Yiming".into(),
                }],
                conversation_ids: vec![],
                created_at: "2026-09-26T00:00:00Z".into(),
            },
        };
        let rendered = render_page_document(&doc);
        assert!(rendered.starts_with("---\npageId: p\ntitle: P\nrevision: 1\nheadRevision: 1\ncanEdit: true\nlastEditedBy: Yiming\n---\n# P\n"));
    }

    /// What a Run's `page read` printed for NomadCafe on 2026-11-04, header and all.
    fn printed_read() -> (PageDocument, String) {
        let doc = PageDocument {
            summary: page("p", None, "V"),
            body: "# NomadCafe\n\n## 现状\n\nOpen in Canggu.\n".into(),
            revision_info: PageRevision {
                revision: 61,
                kind: "edit".into(),
                authors: vec![PageAuthor {
                    kind: "agent".into(),
                    label: "codex".into(),
                }],
                conversation_ids: vec![],
                created_at: "2026-11-04T04:59:39.273Z".into(),
            },
        };
        let awareness: PageAwareness = serde_json::from_value(json!({ "blocks": [
            { "blockId": "现状", "updated": { "revision": 60, "authors": [{ "kind": "agent", "label": "codex" }],
                "conversationIds": ["conv-1"], "createdAt": "2026-11-04T04:59:39.273Z" } },
            { "blockId": "", "working": [{ "name": "claude:1", "status": "busy", "conversationId": "conv-2" }] }
        ] }))
        .unwrap();
        let programs: Vec<crate::page_program::PageProgram> = serde_json::from_value(json!([
            { "name": "audit", "channelId": "conv-1", "state": "running", "requests": [] }
        ]))
        .unwrap();
        let end =
            crate::page_program::render_page_programs_header(&programs) + &live_write_hint("p");
        let printed = render_page_read(&doc, Some(&awareness), &end);
        (doc, printed)
    }

    #[test]
    fn what_page_read_printed_is_written_back_as_the_page_text() {
        let (doc, printed) = printed_read();
        assert_eq!(page_text(&printed).unwrap(), doc.body);
        // As a refused edit prints the head, and as the page's own text.
        assert_eq!(page_text(&render_page_document(&doc)).unwrap(), doc.body);
        assert_eq!(page_text(&doc.body).unwrap(), doc.body);
    }

    #[test]
    fn a_page_read_header_cut_out_by_hand_never_reaches_the_page() {
        let (_, printed) = printed_read();
        // What Agents left above a page's heading: the header without its first line, or its tail.
        for cut in [
            &printed[4..],
            &printed[printed.find("writeLive").unwrap()..],
        ] {
            let refused = page_text(cut).unwrap_err().to_string();
            assert!(
                refused.contains("Nothing was written: line 1 ("),
                "{refused}"
            );
        }
        // The same lines quoted as code are the page's text.
        let quoted = "# CLI\n\n```\npageId: p\nheadRevision: 3\n```\n";
        assert_eq!(page_text(quoted).unwrap(), quoted);
    }

    #[test]
    fn linked_pages_render_the_body_and_revision_in_link_order() {
        let document = |id: &str, revision| PageDocument {
            summary: page(id, None, "V"),
            body: format!("# {id}\n"),
            revision_info: PageRevision {
                revision,
                kind: "edit".into(),
                authors: vec![],
                conversation_ids: vec![],
                created_at: "2026-09-30T00:00:00Z".into(),
            },
        };
        let rendered = render_linked_pages(&[document("second", 7), document("first", 3)]);
        assert!(rendered.find("pageId: second").unwrap() < rendered.find("pageId: first").unwrap());
        assert!(rendered.contains("revision: 7") && rendered.contains("revision: 3"));
        assert!(rendered.contains("# second\n") && rendered.contains("# first\n"));
        assert_eq!(
            render_linked_pages(&[]),
            "(no pages linked to this conversation)\n"
        );
    }

    #[test]
    fn a_page_read_says_who_is_on_each_section_and_when_it_last_changed() {
        let awareness: PageAwareness = serde_json::from_value(json!({
            "pageId": "p", "headRevision": 12,
            "blocks": [
                { "blockId": "status", "updated": { "revision": 12, "authors": [{ "kind": "agent", "id": "a", "label": "claude:1" }],
                    "conversationIds": ["conv-1"], "createdAt": "2026-09-27T13:00:00.000Z" },
                  "present": [{ "name": "claude:3", "kind": "agent", "activity": "editing", "blockId": "status", "conversationId": "conv-3" },
                    { "name": "Yiming", "kind": "user", "activity": "viewing", "blockId": "status", "conversationId": null }],
                  "discussions": [{ "linkId": "l1", "conversationId": "conv-4", "quote": "Shipped \"today\"" }] },
                { "blockId": "notes", "updated": null, "present": [] }
            ]
        }))
        .unwrap();
        assert_eq!(
            render_page_awareness(&awareness),
            "blocks:\n  status:\n    updated: r12 2026-09-27T13:00:00.000Z by claude:1 in conversation conv-1\n    editing: claude:3 (Agent) in conversation conv-3\n    viewing: Yiming\n    discussion: \"Shipped 'today'\" in conversation conv-4 (link l1; `xmatrix page resolve` once its outcome is in the page)\n"
        );
        assert_eq!(render_page_awareness(&PageAwareness { blocks: vec![] }), "");
    }

    #[test]
    fn a_page_read_names_the_agents_working_in_conversations_linked_to_a_section() {
        let awareness: PageAwareness = serde_json::from_value(json!({
            "pageId": "p", "headRevision": 3,
            "blocks": [
                { "blockId": "", "updated": null, "present": [],
                  "working": [{ "name": "codex:1", "status": "idle", "conversationId": "conv-9" }] },
                { "blockId": "release", "updated": null, "present": [],
                  "working": [{ "name": "claude:2", "status": "busy", "conversationId": "conv-5" }] }
            ]
        }))
        .unwrap();
        assert_eq!(
            render_page_awareness(&awareness),
            "blocks:\n  (top):\n    idle: codex:1 (Agent) in conversation conv-9\n  release:\n    working: claude:2 (Agent) in conversation conv-5\n"
        );
    }

    #[test]
    fn a_page_read_since_shows_the_revisions_after_it_and_a_diff() {
        let changes: PageChanges = serde_json::from_value(json!({
            "pageId": "p", "since": 3, "headRevision": 5,
            "revisions": [
                { "revision": 4, "kind": "edit", "authors": [{ "kind": "agent", "id": "a", "label": "claude:1" }],
                  "conversationIds": ["conv-1"], "createdAt": "2026-09-27T13:00:00.000Z" },
                { "revision": 5, "kind": "edit", "authors": [{ "kind": "user", "id": "u", "label": "Yiming" }],
                  "conversationIds": [], "createdAt": "2026-09-27T14:00:00.000Z" }
            ],
            "diff": [
                { "kind": "same", "lines": ["# P", "", "## Status", ""] },
                { "kind": "removed", "lines": ["In progress"] },
                { "kind": "added", "lines": ["Shipped"] },
                { "kind": "same", "lines": ["", "## Notes", "", "none"] }
            ]
        }))
        .unwrap();
        assert_eq!(
            render_page_changes(&changes),
            "---\npageId: p\nsince: 3\nheadRevision: 5\nrevisions:\n  r4 2026-09-27T13:00:00.000Z by claude:1 in conversation conv-1\n  r5 2026-09-27T14:00:00.000Z by Yiming\n---\n  …\n  \n- In progress\n+ Shipped\n  \n  …\n"
        );
    }

    #[test]
    fn a_drafted_migration_renders_as_an_outline() {
        let view: PageMigrationView = serde_json::from_value(json!({
            "state": "proposed", "version": 2,
            "drafter": { "kind": "agent", "id": "agent-1", "label": "claude" },
            "draft": { "pages": [
                { "key": "company", "parentKey": null, "title": "Company", "body": "", "sources": ["c1"] },
                { "key": "relay", "parentKey": "company", "title": "Relay", "body": "", "sources": [] }
            ] }
        }))
        .unwrap();
        assert_eq!(
            render_page_migration(&view),
            "state: proposed · version: 2 · drafted by claude\n- Company [company] · 1 source(s)\n  - Relay [relay] · 0 source(s)\n"
        );
    }
}
