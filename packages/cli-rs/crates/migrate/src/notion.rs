use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Cursor, Read};
use std::path::Path;

use serde::{Deserialize, Serialize};
use xmatrix_cli_core::error::{CliError, Result};
use xmatrix_cli_core::protocol::notion_migrated_page_id;

const MAX_NESTED_ZIP_DEPTH: usize = 3;
const MAX_EXPORT_ENTRIES: usize = 12_000;
const MAX_TOTAL_BYTES: usize = 512 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotionMigrationPagePayload {
    pub source_key: String,
    pub parent_source_key: Option<String>,
    pub title: String,
    pub body: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_kind: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preserve_existing: Option<bool>,
}

#[derive(Debug, Clone)]
pub struct LoadedNotionExportPage {
    pub source_key: String,
    pub notion_id: Option<String>,
    pub parent_source_key: Option<String>,
    pub export_path: String,
    pub title: String,
    pub raw_body: String,
    pub source_kind: String,
    pub alias_paths: Vec<String>,
}

#[derive(Debug)]
pub struct LoadedNotionExport {
    pub workspace_name: String,
    pub pages: Vec<LoadedNotionExportPage>,
    pub binary_by_lower_path: HashMap<String, (String, Vec<u8>)>,
    pub warnings: Vec<String>,
}

pub(crate) fn normalize_posix(raw: &str) -> String {
    let replaced = raw.replace('\\', "/");
    let mut stack: Vec<&str> = Vec::new();
    for part in replaced.split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            stack.pop();
        } else {
            stack.push(part);
        }
    }
    stack.join("/")
}

fn dirname_posix(path: &str) -> &str {
    match path.rfind('/') {
        Some(idx) => &path[..idx],
        None => "",
    }
}

fn is_export_wrapper_dir(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.starts_with("export-") || lower.starts_with("exportblock-")
}

pub fn normalize_notion_id(raw: &str) -> Option<String> {
    let hex: String = raw
        .trim()
        .chars()
        .filter(|c| *c != '-')
        .map(|c| c.to_ascii_lowercase())
        .collect();
    (hex.len() == 32 && hex.bytes().all(|b| b.is_ascii_hexdigit())).then(|| {
        format!(
            "{}-{}-{}-{}-{}",
            &hex[0..8],
            &hex[8..12],
            &hex[12..16],
            &hex[16..20],
            &hex[20..32]
        )
    })
}

pub fn strip_notion_id_suffix(segment: &str) -> (String, Option<String>) {
    let trimmed = segment.trim();
    if let Some(pure) = normalize_notion_id(trimmed) {
        return ("Untitled".into(), Some(pure));
    }
    if trimmed.len() > 33 {
        let split_at = trimmed.len() - 32;
        if trimmed.is_char_boundary(split_at)
            && let Some(id) = normalize_notion_id(&trimmed[split_at..])
            && trimmed[..split_at].ends_with([' ', '-', '_'])
        {
            let title = trimmed[..split_at].trim_end_matches([' ', '-', '_']).trim();
            return (
                if title.is_empty() { "Untitled" } else { title }.into(),
                Some(id),
            );
        }
    }
    (
        if trimmed.is_empty() {
            "Untitled"
        } else {
            trimmed
        }
        .into(),
        None,
    )
}

fn is_ignored_export_path(path: &str) -> bool {
    path.is_empty()
        || path
            .split('/')
            .any(|seg| seg == "__MACOSX" || seg == ".DS_Store")
}

/// If every entry lives inside a single common top-level directory matching
/// `should_strip`, strips that prefix and returns the stripped directory name.
fn strip_sole_wrapper_dir(
    items: &mut [(String, Vec<u8>)],
    should_strip: impl FnOnce(&str) -> bool,
) -> Option<String> {
    let sole = items.first()?.0.split('/').next()?.to_string();
    if !should_strip(&sole)
        || !items
            .iter()
            .all(|(p, _)| p.starts_with(&sole) && p.as_bytes().get(sole.len()) == Some(&b'/'))
    {
        return None;
    }
    let prefix_len = sole.len() + 1;
    for (p, _) in items.iter_mut() {
        *p = p[prefix_len..].to_string();
    }
    Some(sole)
}

#[derive(Default)]
struct ExportAccumulator {
    raw_entries: HashMap<String, (String, Vec<u8>)>,
    warnings: Vec<String>,
    total_files: usize,
    total_bytes: usize,
}

impl ExportAccumulator {
    fn push_entry(&mut self, path: String, buf: Vec<u8>, depth: usize) -> Result<()> {
        if path.to_ascii_lowercase().ends_with(".zip") && depth < MAX_NESTED_ZIP_DEPTH {
            if self.extract_zip_bytes(&buf, depth + 1).is_ok() {
                return Ok(());
            }
            self.warnings.push(format!(
                "Kept \"{path}\" as binary attachment (not a nested Notion export zip)"
            ));
        }
        self.total_files += 1;
        self.total_bytes += buf.len();
        if self.total_files > MAX_EXPORT_ENTRIES {
            return Err(CliError::Launch(format!(
                "Notion export exceeds {MAX_EXPORT_ENTRIES} file safety limit"
            )));
        }
        if self.total_bytes > MAX_TOTAL_BYTES {
            return Err(CliError::Launch(
                "Notion export exceeds 512 MiB unpacked safety limit".into(),
            ));
        }
        self.raw_entries
            .insert(path.to_ascii_lowercase(), (path, buf));
        Ok(())
    }

    fn extract_zip_bytes(&mut self, bytes: &[u8], depth: usize) -> Result<()> {
        let mut archive = zip::ZipArchive::new(Cursor::new(bytes))
            .map_err(|err| CliError::Launch(format!("Failed to read Notion export zip: {err}")))?;
        let mut extracted = Vec::new();
        for idx in 0..archive.len() {
            let mut file = archive
                .by_index(idx)
                .map_err(|err| CliError::Launch(format!("Failed to read zip entry: {err}")))?;
            if file.is_dir() {
                continue;
            }
            let path = normalize_posix(file.name());
            if is_ignored_export_path(&path) {
                continue;
            }
            let mut buf = Vec::new();
            file.read_to_end(&mut buf)
                .map_err(|err| CliError::Launch(format!("Failed to extract {path}: {err}")))?;
            extracted.push((path, buf));
        }
        // Strip a single Export-.../ or ExportBlock-.../ wrapper dir so multi-part zips merge cleanly.
        strip_sole_wrapper_dir(&mut extracted, is_export_wrapper_dir);
        for (path, buf) in extracted {
            self.push_entry(path, buf, depth)?;
        }
        Ok(())
    }

    fn read_dir_entries(&mut self, root: &Path, dir: &Path) -> Result<()> {
        for entry in fs::read_dir(dir)
            .map_err(|e| CliError::Launch(format!("Failed to read {}: {e}", dir.display())))?
        {
            let path = entry.map_err(|e| CliError::Launch(e.to_string()))?.path();
            if path.is_dir() {
                self.read_dir_entries(root, &path)?;
                continue;
            }
            let norm = normalize_posix(&path.strip_prefix(root).unwrap_or(&path).to_string_lossy());
            if !is_ignored_export_path(&norm) {
                let buf = fs::read(&path).map_err(|e| {
                    CliError::Launch(format!("Failed to read {}: {e}", path.display()))
                })?;
                self.push_entry(norm, buf, 0)?;
            }
        }
        Ok(())
    }
}

fn unique_source_key(
    used_keys: &mut HashSet<String>,
    notion_id: &Option<String>,
    fallback: String,
) -> String {
    let base = notion_id
        .as_ref()
        .map(|id| format!("notion:{id}"))
        .unwrap_or_else(|| fallback.clone());
    if used_keys.insert(base.clone()) {
        base
    } else {
        used_keys.insert(fallback.clone());
        fallback
    }
}

fn join_folder(dir: &str, base: &str) -> String {
    if dir.is_empty() {
        base.to_string()
    } else {
        format!("{dir}/{base}")
    }
}

fn notion_title_fold(title: &str) -> String {
    let mut out = String::new();
    for ch in title.chars() {
        for lower in ch.to_lowercase() {
            let code = lower as u32;
            let keep = if code < 0x80 {
                lower.is_ascii_alphanumeric()
            } else {
                !lower.is_whitespace()
            };
            if keep {
                out.push(lower);
            }
        }
    }
    out
}

fn notion_folder_candidate_score(
    folder_title: &str,
    folder_notion_id: Option<&str>,
    candidate_file_title: &str,
    candidate_full_title: &str,
    candidate_notion_id: Option<&str>,
) -> usize {
    match (folder_notion_id, candidate_notion_id) {
        (Some(fid), Some(cid)) => {
            // A directory carrying a different explicit Notion ID must never be merged into this page.
            return if fid == cid { 4 } else { 0 };
        }
        (Some(_), None) => return 0,
        (None, _) => {}
    }
    let folder_fold = notion_title_fold(folder_title);
    if folder_fold.is_empty() {
        return 0;
    }
    let full_fold = notion_title_fold(candidate_full_title);
    let file_fold = notion_title_fold(candidate_file_title);
    if folder_fold == full_fold || folder_fold == file_fold {
        return 3;
    }
    // Only allow a prefix match when the exported filename is demonstrably truncated
    // relative to its own full H1 title; both the filename and the folder must be
    // prefixes of that full title, with the folder at least as long as the filename.
    // Match MoonBit's UTF-16 String.length() units so both runtimes gate truncation identically.
    let file_len = file_fold.encode_utf16().count();
    let folder_len = folder_fold.encode_utf16().count();
    let full_len = full_fold.encode_utf16().count();
    if file_len >= 4
        && file_len < full_len
        && full_fold.starts_with(&file_fold)
        && folder_len >= file_len
        && folder_len < full_len
        && full_fold.starts_with(&folder_fold)
    {
        2
    } else {
        0
    }
}

fn find_markdown_link_close_paren(s: &str, start: usize) -> Option<usize> {
    let bytes = s.as_bytes();
    let mut i = start;
    while i < bytes.len() && bytes[i].is_ascii_whitespace() {
        i += 1;
    }
    if i >= bytes.len() {
        return None;
    }
    if bytes[i] == b'<' {
        let mut j = i + 1;
        while j < bytes.len() {
            if bytes[j] == b'\\' && j + 1 < bytes.len() {
                j += 2;
                continue;
            }
            if bytes[j] == b'>' {
                return s[j + 1..].find(')').map(|rel| j + 1 + rel);
            }
            j += 1;
        }
        return None;
    }
    let mut depth = 0usize;
    let mut first_close: Option<usize> = None;
    let mut in_quote: Option<u8> = None;
    while i < bytes.len() {
        let b = bytes[i];
        if b == b'\n' || b == b'\r' {
            break;
        }
        if b == b'\\' && i + 1 < bytes.len() {
            i += 2;
            continue;
        }
        if let Some(q) = in_quote {
            if b == q {
                in_quote = None;
            }
            i += 1;
            continue;
        }
        if (b == b'"' || b == b'\'') && i > start && bytes[i - 1].is_ascii_whitespace() {
            in_quote = Some(b);
            i += 1;
            continue;
        }
        if b == b'(' {
            depth += 1;
        } else if b == b')' {
            if first_close.is_none() {
                first_close = Some(i);
            }
            if depth == 0 {
                return Some(i);
            }
            depth -= 1;
        }
        i += 1;
    }
    first_close
}

fn notion_link_path_matches_folder(target: &str, folder_lower_with_slash: &str) -> bool {
    let raw0 = target.trim();
    let angle_bracketed = raw0.starts_with('<') && raw0.ends_with('>');
    let raw1 = if angle_bracketed {
        raw0[1..raw0.len() - 1].trim()
    } else {
        raw0.split(" \"").next().unwrap_or(raw0).trim()
    };
    let raw2 = if !angle_bracketed && raw1.len() >= 2 {
        let bytes = raw1.as_bytes();
        if (bytes[0] == b'"' || bytes[0] == b'\'') && bytes[bytes.len() - 1] == bytes[0] {
            &raw1[1..raw1.len() - 1]
        } else {
            raw1
        }
    } else {
        raw1
    };
    let raw3 = if angle_bracketed {
        raw2
    } else {
        raw2.split_whitespace().next().unwrap_or("")
    };
    let raw4 = raw3.split(['#', '?']).next().unwrap_or(raw3);
    if raw4.is_empty() {
        return false;
    }
    let decoded = urlencoding::decode(raw4)
        .map(|s| s.into_owned())
        .unwrap_or_else(|_| raw4.to_string());
    let normalized = normalize_posix(&decoded).to_lowercase();
    normalized.starts_with(folder_lower_with_slash)
}

fn notion_body_links_to_folder(raw_body: &str, folder_base: &str) -> bool {
    let folder_lower = format!("{}/", folder_base.trim().to_lowercase());
    let bytes = raw_body.as_bytes();
    let mut i = 0;
    while i + 1 < bytes.len() {
        if bytes[i] == b']'
            && bytes[i + 1] == b'('
            && let Some(close) = find_markdown_link_close_paren(raw_body, i + 2)
        {
            if notion_link_path_matches_folder(&raw_body[i + 2..close], &folder_lower) {
                return true;
            }
            i = close + 1;
            continue;
        }
        i += 1;
    }
    false
}

fn notion_csv_first_column_matches(raw_csv: &str, child_titles: &[String]) -> bool {
    let wanted: HashSet<String> = child_titles
        .iter()
        .map(|title| notion_title_fold(title))
        .filter(|key| !key.is_empty())
        .collect();
    if wanted.is_empty() {
        return false;
    }
    let rows = parse_csv_rows(raw_csv);
    rows.iter().skip(1).any(|row| {
        row.first()
            .is_some_and(|cell| wanted.contains(&notion_title_fold(cell)))
    })
}

fn notion_folder_owner_kind(source_kind: &str) -> &'static str {
    match source_kind {
        "database" => "database",
        _ => "page",
    }
}

pub fn load_notion_export(export_path: &Path) -> Result<LoadedNotionExport> {
    let mut acc = ExportAccumulator::default();
    if export_path.is_dir() {
        acc.read_dir_entries(export_path, export_path)?;
    } else if export_path.is_file() {
        let bytes = fs::read(export_path).map_err(|e| {
            CliError::Launch(format!("Failed to read {}: {e}", export_path.display()))
        })?;
        acc.extract_zip_bytes(&bytes, 0)?;
    } else {
        return Err(CliError::Launch(format!(
            "Notion export path must be a .zip file or directory: {}",
            export_path.display()
        )));
    }

    let mut default_ws = export_path
        .file_stem()
        .and_then(|s| s.to_str())
        .map(|s| strip_notion_id_suffix(s).0)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("untitled"))
        .unwrap_or_else(|| "Notion Workspace".into());

    let mut items: Vec<(String, Vec<u8>)> = acc.raw_entries.into_values().collect();
    if let Some(sole) = strip_sole_wrapper_dir(&mut items, |_| true) {
        let candidate = strip_notion_id_suffix(&sole).0;
        if !candidate.is_empty() && !is_export_wrapper_dir(&sole) {
            default_ws = candidate;
        }
    }

    let (mut md_entries, mut csv_map, mut binary_by_lower_path) = (
        Vec::new(),
        HashMap::<String, (String, String, Vec<String>, bool)>::new(),
        HashMap::new(),
    );
    let mut directories_by_lower: HashMap<String, String> = HashMap::new();
    for (path, bytes) in items {
        let mut dir = dirname_posix(&path);
        while !dir.is_empty() {
            directories_by_lower
                .entry(dir.to_lowercase())
                .or_insert_with(|| dir.to_string());
            dir = dirname_posix(dir);
        }
        let lower = path.to_ascii_lowercase();
        if lower.ends_with(".md") || lower.ends_with(".markdown") {
            md_entries.push((path, String::from_utf8_lossy(&bytes).into_owned()));
        } else if lower.ends_with(".csv") {
            let text = String::from_utf8_lossy(&bytes).into_owned();
            let is_all = lower.ends_with("_all.csv");
            let canonical = lower
                .strip_suffix("_all.csv")
                .map_or_else(|| lower.clone(), |base| format!("{base}.csv"));
            csv_map
                .entry(canonical)
                .and_modify(|e| {
                    e.2.push(lower.clone());
                    if is_all && !e.3 {
                        (e.0, e.1, e.3) = (path.clone(), text.clone(), true);
                    }
                })
                .or_insert_with(|| (path, text, vec![lower], is_all));
        } else {
            binary_by_lower_path.insert(lower, (path, bytes));
        }
    }

    md_entries.sort_by(|a, b| a.0.cmp(&b.0));
    let mut csv_list: Vec<_> = csv_map.into_values().collect();
    csv_list.sort_by(|a, b| a.0.cmp(&b.0));

    let (mut page_by_folder, mut used_keys, mut raw_pages) =
        (HashMap::new(), HashSet::new(), Vec::new());

    for (path, text) in md_entries {
        let dir_path = dirname_posix(&path).to_string();
        let base_name = strip_doc_ext(path.rsplit('/').next().unwrap_or(&path));
        let (file_title, notion_id) = strip_notion_id_suffix(base_name);
        let (h1, rest) = strip_leading_h1(&clean_notion_markdown(&text));
        let source_key = unique_source_key(
            &mut used_keys,
            &notion_id,
            format!("notion-path:{}", path.to_ascii_lowercase()),
        );
        let folder_owned = join_folder(&dir_path, base_name);
        page_by_folder.insert(folder_owned.to_lowercase(), (source_key.clone(), "page"));
        raw_pages.push((
            dir_path,
            folder_owned,
            LoadedNotionExportPage {
                source_key,
                notion_id,
                parent_source_key: None,
                title: clamp_title(h1.as_deref().unwrap_or(&file_title)),
                raw_body: rest,
                source_kind: "page".into(),
                alias_paths: vec![path.to_ascii_lowercase()],
                export_path: path,
            },
        ));
    }

    for (path, text, aliases, _) in csv_list {
        let dir_path = dirname_posix(&path).to_string();
        let base_name = strip_doc_ext(path.rsplit('/').next().unwrap_or(&path));
        let (db_title, notion_id) = strip_notion_id_suffix(base_name);
        let folder_owned = join_folder(&dir_path, base_name);
        if let Some((_, _, existing)) = raw_pages
            .iter_mut()
            .find(|(_, owned, _)| owned.eq_ignore_ascii_case(&folder_owned))
        {
            existing.alias_paths.extend(aliases);
            let table = csv_to_markdown_table(&text, &HashMap::new());
            if !existing.raw_body.is_empty() {
                existing.raw_body.push_str("\n\n");
            }
            existing.raw_body.push_str(&table);
            continue;
        }
        let source_key = unique_source_key(
            &mut used_keys,
            &notion_id,
            format!("notion-path:{}", path.to_ascii_lowercase()),
        );
        page_by_folder.insert(
            folder_owned.to_lowercase(),
            (source_key.clone(), "database"),
        );
        raw_pages.push((
            dir_path,
            folder_owned,
            LoadedNotionExportPage {
                source_key,
                notion_id,
                parent_source_key: None,
                export_path: path,
                title: clamp_title(&db_title),
                raw_body: text,
                source_kind: "database".into(),
                alias_paths: aliases,
            },
        ));
    }

    // Pair pages/databases with their sibling subpage folder. Older Notion exports keep the
    // 32-hex ID on both the file and folder; current exports drop the ID from the folder name
    // (and cap long titles differently), so exact legacy matching alone would synthesize an
    // empty duplicate folder shell next to the real page.
    let mut directories: Vec<&String> = directories_by_lower.values().collect();
    directories.sort();
    for actual_dir in directories {
        let actual_lower = actual_dir.to_lowercase();
        if page_by_folder.contains_key(&actual_lower) {
            continue;
        }
        let parent_lower = dirname_posix(actual_dir).to_lowercase();
        let folder_base = actual_dir.rsplit('/').next().unwrap_or(actual_dir);
        let (folder_title, folder_notion_id) = strip_notion_id_suffix(folder_base);
        let mut child_titles: Vec<String> = Vec::new();
        for (child_dir, child_owned, child) in &raw_pages {
            if child_dir.to_lowercase() == actual_lower {
                child_titles.push(child.title.clone());
                let child_base = child_owned.rsplit('/').next().unwrap_or(child_owned);
                child_titles.push(strip_notion_id_suffix(child_base).0);
            }
        }
        let mut top_indices: Vec<usize> = Vec::new();
        let mut best_score = 0usize;
        for (idx, (candidate_dir, candidate_owned, candidate)) in raw_pages.iter().enumerate() {
            if candidate_dir.to_lowercase() != parent_lower {
                continue;
            }
            let candidate_base = candidate_owned
                .rsplit('/')
                .next()
                .unwrap_or(candidate_owned);
            let (candidate_file_title, _) = strip_notion_id_suffix(candidate_base);
            let score = notion_folder_candidate_score(
                &folder_title,
                folder_notion_id.as_deref(),
                &candidate_file_title,
                &candidate.title,
                candidate.notion_id.as_deref(),
            );
            if score > best_score {
                best_score = score;
                top_indices.clear();
                top_indices.push(idx);
            } else if score > 0 && score == best_score {
                top_indices.push(idx);
            }
        }
        let chosen_idx = if top_indices.len() == 1 {
            Some(top_indices[0])
        } else if top_indices.len() > 1 {
            // Same-title pages/databases are disambiguated only by explicit evidence: a page body
            // linking into the child directory, or a CSV database whose first column names children.
            // Still ambiguous -> leave unpaired (safer than silently attaching children to the wrong page).
            let evidenced: Vec<usize> = top_indices
                .into_iter()
                .filter(|idx| {
                    let (_, _, candidate) = &raw_pages[*idx];
                    let linked = notion_body_links_to_folder(&candidate.raw_body, folder_base);
                    let csv_matched = candidate.source_kind == "database"
                        && notion_csv_first_column_matches(&candidate.raw_body, &child_titles);
                    linked || csv_matched
                })
                .collect();
            (evidenced.len() == 1).then(|| evidenced[0])
        } else {
            None
        };
        if let Some(idx) = chosen_idx {
            let (_, _, owner) = &raw_pages[idx];
            page_by_folder.insert(
                actual_lower,
                (
                    owner.source_key.clone(),
                    notion_folder_owner_kind(&owner.source_kind),
                ),
            );
        }
    }

    fn ensure_folder(
        folder: &str,
        page_by_folder: &mut HashMap<String, (String, &'static str)>,
        folder_pages: &mut Vec<LoadedNotionExportPage>,
        used_keys: &mut HashSet<String>,
    ) -> Option<String> {
        if folder.is_empty() {
            return None;
        }
        let lower = folder.to_lowercase();
        if let Some((k, _)) = page_by_folder.get(&lower) {
            return Some(k.clone());
        }
        let parent_key = ensure_folder(
            dirname_posix(folder),
            page_by_folder,
            folder_pages,
            used_keys,
        );
        let (title, notion_id) =
            strip_notion_id_suffix(folder.rsplit('/').next().unwrap_or(folder));
        let key = unique_source_key(used_keys, &notion_id, format!("notion-path:folder:{lower}"));
        page_by_folder.insert(lower, (key.clone(), "folder"));
        folder_pages.push(LoadedNotionExportPage {
            source_key: key.clone(),
            notion_id,
            parent_source_key: parent_key,
            export_path: folder.to_string(),
            title: clamp_title(&title),
            raw_body: String::new(),
            source_kind: "folder".into(),
            alias_paths: Vec::new(),
        });
        Some(key)
    }

    let mut folder_pages = Vec::new();
    let mut pages = Vec::with_capacity(raw_pages.len());
    for (dir_path, _, mut page) in raw_pages {
        let parent_entry = (!dir_path.is_empty())
            .then(|| page_by_folder.get(&dir_path.to_lowercase()).cloned())
            .flatten();
        let (parent_key, parent_kind) = match parent_entry {
            Some((k, kind)) => (Some(k), Some(kind)),
            None => (
                ensure_folder(
                    &dir_path,
                    &mut page_by_folder,
                    &mut folder_pages,
                    &mut used_keys,
                ),
                None,
            ),
        };
        page.parent_source_key = parent_key;
        if page.source_kind == "page" && parent_kind == Some("database") {
            page.source_kind = "database_row".into();
        }
        pages.push(page);
    }

    folder_pages.extend(pages);
    if folder_pages.is_empty() {
        return Err(CliError::Launch(
            "No Markdown or CSV pages were found in the Notion export".into(),
        ));
    }
    Ok(LoadedNotionExport {
        workspace_name: default_ws,
        pages: topo_sort_parents_first(
            folder_pages,
            |p| p.source_key.as_str(),
            |p| p.parent_source_key.as_deref(),
            |mut p, parent| {
                p.parent_source_key = parent.map(str::to_string);
                p
            },
        ),
        binary_by_lower_path,
        warnings: acc.warnings,
    })
}

fn strip_doc_ext(file_name: &str) -> &str {
    for ext in ["_all.csv", ".csv", ".markdown", ".md"] {
        if let Some(stem) = file_name.strip_suffix(ext) {
            return stem;
        }
    }
    file_name
}

fn topo_sort_parents_first<T, O>(
    items: Vec<T>,
    id_of: impl Fn(&T) -> &str,
    parent_of: impl Fn(&T) -> Option<&str>,
    build: impl Fn(T, Option<&str>) -> O,
) -> Vec<O> {
    let mut index_by_id: HashMap<String, usize> = HashMap::with_capacity(items.len());
    for (idx, item) in items.iter().enumerate() {
        index_by_id.entry(id_of(item).to_string()).or_insert(idx);
    }
    let mut slots: Vec<Option<T>> = items.into_iter().map(Some).collect();
    let mut state: Vec<u8> = vec![0; slots.len()]; // 0 = unvisited, 1 = visiting, 2 = done
    let mut out = Vec::with_capacity(slots.len());

    #[allow(clippy::too_many_arguments)]
    fn visit<T, O>(
        idx: usize,
        slots: &mut [Option<T>],
        index_by_id: &HashMap<String, usize>,
        state: &mut [u8],
        out: &mut Vec<O>,
        parent_of: &impl Fn(&T) -> Option<&str>,
        build: &impl Fn(T, Option<&str>) -> O,
    ) {
        if state[idx] == 2 {
            return;
        }
        state[idx] = 1;
        let parent_id = parent_of(slots[idx].as_ref().unwrap()).map(str::to_string);
        let mut resolved_parent = None;
        if let Some(pid) = parent_id
            && let Some(&pidx) = index_by_id.get(&pid)
            && pidx != idx
        {
            if state[pidx] == 0 {
                visit(pidx, slots, index_by_id, state, out, parent_of, build);
                resolved_parent = Some(pid);
            } else if state[pidx] == 2 {
                resolved_parent = Some(pid);
            }
        }
        state[idx] = 2;
        out.push(build(
            slots[idx].take().unwrap(),
            resolved_parent.as_deref(),
        ));
    }

    for idx in 0..slots.len() {
        if state[idx] == 0 {
            visit(
                idx,
                &mut slots,
                &index_by_id,
                &mut state,
                &mut out,
                &parent_of,
                &build,
            );
        }
    }
    out
}

fn clamp_title(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return "Untitled".to_string();
    }
    trimmed.chars().take(200).collect()
}

fn strip_leading_h1(markdown: &str) -> (Option<String>, String) {
    let trimmed = markdown.trim_start();
    if let Some(rest) = trimmed.strip_prefix("# ") {
        if let Some(nl) = rest.find('\n') {
            return (
                Some(rest[..nl].trim().to_string()),
                rest[nl + 1..].trim_start().to_string(),
            );
        }
        return (Some(rest.trim().to_string()), String::new());
    }
    (None, trimmed.to_string())
}

fn map_markdown_lines(markdown: &str, mut f: impl FnMut(&str, bool, &mut Vec<String>)) -> String {
    let mut out = Vec::new();
    let mut in_fence = false;
    for raw_line in markdown.lines() {
        let line = raw_line.trim_end_matches('\r');
        let trimmed = line.trim();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            out.push(line.to_string());
            continue;
        }
        f(line, in_fence, &mut out);
    }
    out.join("\n")
}

fn is_notion_aside_icon_img_line(trimmed: &str) -> bool {
    if trimmed.len() < 14 || !trimmed.ends_with('>') {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    lower.starts_with("<img ")
        && (lower.contains("src=\"/icons/")
            || lower.contains("src='/icons/")
            || lower.contains("src=\"https://www.notion.so/icons/")
            || lower.contains("src='https://www.notion.so/icons/"))
}

fn match_details_summary_line(trimmed: &str) -> Option<&str> {
    let lower = trimmed.to_ascii_lowercase();
    if !lower.starts_with("<details>") || !lower.ends_with("</summary>") {
        return None;
    }
    let rest = trimmed[9..].trim_start();
    let rest_lower = rest.to_ascii_lowercase();
    if !rest_lower.starts_with("<summary>") || rest.len() < 19 {
        return None;
    }
    Some(rest[9..rest.len() - 10].trim())
}

fn match_inline_summary_line(trimmed: &str) -> Option<&str> {
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("<summary>") && lower.ends_with("</summary>") && trimmed.len() >= 19 {
        Some(trimmed[9..trimmed.len() - 10].trim())
    } else {
        None
    }
}

fn collapse_blank_lines(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut nl_run = 0usize;
    for ch in input.chars() {
        if ch == '\n' {
            nl_run += 1;
            if nl_run <= 2 {
                out.push('\n');
            }
        } else {
            nl_run = 0;
            out.push(ch);
        }
    }
    out
}

fn clean_notion_markdown(markdown: &str) -> String {
    let text = markdown.strip_prefix('\u{FEFF}').unwrap_or(markdown);
    let mut in_aside = false;
    let mut aside_skip_blank = false;
    let joined = map_markdown_lines(text, |line, in_fence, out| {
        if in_fence {
            out.push(line.to_string());
            return;
        }
        let trimmed = line.trim();
        if trimmed == "<aside>" {
            in_aside = true;
            aside_skip_blank = false;
        } else if trimmed == "</aside>" {
            in_aside = false;
            aside_skip_blank = false;
            out.push(String::new());
        } else if in_aside {
            if is_notion_aside_icon_img_line(trimmed) {
                aside_skip_blank = true;
                return;
            }
            if aside_skip_blank && trimmed.is_empty() {
                aside_skip_blank = false;
                return;
            }
            aside_skip_blank = false;
            out.push(if trimmed.is_empty() {
                ">".to_string()
            } else {
                format!("> {line}")
            });
        } else if let Some(summary) = match_details_summary_line(trimmed) {
            out.push(format!("**{summary}**"));
            out.push(String::new());
        } else if trimmed == "<details>" || trimmed == "</details>" {
            // drop wrapper tags
        } else if let Some(summary) = match_inline_summary_line(trimmed) {
            out.push(format!("**{summary}**"));
            out.push(String::new());
        } else {
            out.push(line.to_string());
        }
    });
    collapse_blank_lines(&joined).trim().to_string()
}

pub fn parse_csv_rows(input: &str) -> Vec<Vec<String>> {
    let text = input.strip_prefix('\u{FEFF}').unwrap_or(input);
    let mut rows = Vec::new();
    let mut row = Vec::new();
    let mut cell = String::new();
    let mut in_quotes = false;
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        if in_quotes {
            if ch == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    cell.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                cell.push(ch);
            }
            continue;
        }
        match ch {
            '"' if cell.is_empty() => in_quotes = true,
            ',' => {
                row.push(std::mem::take(&mut cell));
            }
            '\r' | '\n' => {
                if ch == '\r' && chars.peek() == Some(&'\n') {
                    chars.next();
                }
                row.push(std::mem::take(&mut cell));
                if row.iter().any(|v| !v.is_empty()) {
                    rows.push(std::mem::take(&mut row));
                } else {
                    row.clear();
                }
            }
            _ => cell.push(ch),
        }
    }
    if !cell.is_empty() || !row.is_empty() {
        row.push(cell);
        if row.iter().any(|v| !v.is_empty()) {
            rows.push(row);
        }
    }
    rows
}

fn escape_table_cell(value: &str) -> String {
    value
        .replace("\r\n", "<br>")
        .replace('\n', "<br>")
        .replace('|', "\\|")
        .trim()
        .to_string()
}

pub fn csv_to_markdown_table(csv: &str, row_page_by_title: &HashMap<String, String>) -> String {
    let rows = parse_csv_rows(csv);
    if rows.is_empty() {
        return "_(Empty database)_".to_string();
    }
    let headers: Vec<String> = rows[0]
        .iter()
        .enumerate()
        .map(|(idx, c)| {
            let clean = escape_table_cell(c);
            if clean.is_empty() {
                format!("Column {}", idx + 1)
            } else {
                clean
            }
        })
        .collect();
    let col_count = headers.len();
    let mut lines = vec![
        format!("| {} |", headers.join(" | ")),
        format!(
            "| {} |",
            headers
                .iter()
                .map(|_| "---")
                .collect::<Vec<_>>()
                .join(" | ")
        ),
    ];
    for raw_row in rows.iter().skip(1).take(500) {
        let mut cells = Vec::with_capacity(col_count);
        for col in 0..col_count {
            let raw = raw_row.get(col).map(String::as_str).unwrap_or("").trim();
            if col == 0
                && !raw.is_empty()
                && let Some(pid) = row_page_by_title.get(&raw.to_lowercase())
            {
                cells.push(format!("page:{pid}"));
                continue;
            }
            cells.push(escape_table_cell(raw));
        }
        lines.push(format!("| {} |", cells.join(" | ")));
    }
    if rows.len() > 501 {
        lines.push(String::new());
        lines.push(format!("_Showing 500 of {} rows._", rows.len() - 1));
    }
    lines.join("\n")
}

struct ExportRewriteContext<'a> {
    page_id_by_path: &'a HashMap<String, String>,
    page_id_by_notion_id: &'a HashMap<String, String>,
    uploaded_assets: &'a HashMap<String, (String, bool)>,
}

/// Rewrites internal relative `.md`/`.csv` links & local asset paths for a Notion export page.
pub fn rewrite_export_markdown(
    markdown: &str,
    current_path: &str,
    page_id_by_path: &HashMap<String, String>,
    page_id_by_notion_id: &HashMap<String, String>,
    uploaded_assets: &HashMap<String, (String, bool)>,
    referenced_assets_out: &mut Vec<String>,
) -> String {
    let base_dir = dirname_posix(current_path);
    let ctx = ExportRewriteContext {
        page_id_by_path,
        page_id_by_notion_id,
        uploaded_assets,
    };
    map_markdown_lines(markdown, |line, in_fence, out| {
        if in_fence {
            out.push(line.to_string());
        } else {
            out.push(rewrite_line_links(
                line,
                base_dir,
                &ctx,
                referenced_assets_out,
            ));
        }
    })
}

fn rewrite_line_links(
    line: &str,
    base_dir: &str,
    ctx: &ExportRewriteContext<'_>,
    referenced_assets_out: &mut Vec<String>,
) -> String {
    let bytes = line.as_bytes();
    let mut result = String::with_capacity(line.len());
    let mut i = 0usize;
    let mut in_code = false;

    while i < bytes.len() {
        if bytes[i] == b'`' {
            in_code = !in_code;
            result.push('`');
            i += 1;
            continue;
        }
        if !in_code
            && (bytes[i] == b'['
                || (bytes[i] == b'!' && i + 1 < bytes.len() && bytes[i + 1] == b'['))
        {
            let is_img = bytes[i] == b'!';
            let bracket_start = if is_img { i + 1 } else { i };
            if let Some(close_bracket_rel) = line[bracket_start + 1..].find(']') {
                let close_bracket = bracket_start + 1 + close_bracket_rel;
                if close_bracket + 1 < bytes.len()
                    && bytes[close_bracket + 1] == b'('
                    && let Some(close_paren) =
                        find_markdown_link_close_paren(line, close_bracket + 2)
                {
                    let label = &line[bracket_start + 1..close_bracket];
                    let raw_target = line[close_bracket + 2..close_paren].trim();
                    if let Some(replaced) = rewrite_single_target(
                        label,
                        raw_target,
                        base_dir,
                        ctx,
                        referenced_assets_out,
                    ) {
                        result.push_str(&replaced);
                        i = close_paren + 1;
                        continue;
                    }
                }
            }
        }
        let ch = line[i..].chars().next().unwrap();
        result.push(ch);
        i += ch.len_utf8();
    }
    result
}

fn rewrite_single_target(
    label: &str,
    raw_target: &str,
    base_dir: &str,
    ctx: &ExportRewriteContext<'_>,
    referenced_assets_out: &mut Vec<String>,
) -> Option<String> {
    let target = raw_target
        .trim_matches(|c| c == '<' || c == '>')
        .split(" \"")
        .next()
        .unwrap_or(raw_target)
        .trim();
    if target.is_empty()
        || target.starts_with('#')
        || target.starts_with("mailto:")
        || target.starts_with("xmatrix:")
    {
        return None;
    }
    if target.starts_with("http://") || target.starts_with("https://") {
        let lower = target.to_ascii_lowercase();
        if lower.contains("notion.so/")
            || lower.contains("notion.site/")
            || lower.contains("app.notion.com/")
        {
            let without_query = target.split(['?', '#']).next().unwrap_or(target);
            if without_query.len() >= 32 {
                let tail = &without_query[without_query.len() - 32..];
                if let Some(nid) = normalize_notion_id(tail)
                    && let Some(pid) = ctx.page_id_by_notion_id.get(&nid)
                {
                    return Some(format!("page:{pid}"));
                }
            }
        }
        return None;
    }

    let path_part = target.split('#').next().unwrap_or(target);
    let decoded = urlencoding::decode(path_part)
        .map(|s| s.into_owned())
        .unwrap_or_else(|_| path_part.to_string());
    let joined = if base_dir.is_empty() {
        decoded
    } else {
        format!("{base_dir}/{decoded}")
    };
    let resolved = normalize_posix(&joined);
    let lower = resolved.to_ascii_lowercase();

    if let Some(pid) = ctx.page_id_by_path.get(&lower) {
        return Some(format!("page:{pid}"));
    }
    let file_name = resolved.rsplit('/').next().unwrap_or(&resolved);
    if lower.ends_with(".md") || lower.ends_with(".markdown") || lower.ends_with(".csv") {
        let stem = strip_doc_ext(file_name);
        if let (_, Some(nid)) = strip_notion_id_suffix(stem)
            && let Some(pid) = ctx.page_id_by_notion_id.get(&nid)
        {
            return Some(format!("page:{pid}"));
        }
    }

    if !referenced_assets_out.contains(&resolved) {
        referenced_assets_out.push(resolved.clone());
    }
    if let Some((url, inline_img)) = ctx.uploaded_assets.get(&lower) {
        let clean_label = if label.trim().is_empty() {
            file_name
        } else {
            label.trim()
        };
        return Some(if *inline_img {
            format!("![{clean_label}]({url})")
        } else {
            format!("[{clean_label}]({url})")
        });
    }
    None
}

/// Builds deterministic lookup tables for rewriting internal links across a Space.
pub fn build_export_page_maps(
    space_id: &str,
    pages: &[LoadedNotionExportPage],
) -> (
    HashMap<String, String>,
    HashMap<String, String>,
    HashMap<String, HashMap<String, String>>,
) {
    let mut by_path = HashMap::new();
    let mut by_notion_id = HashMap::new();
    let mut row_pages_by_db: HashMap<String, HashMap<String, String>> = HashMap::new();

    for page in pages {
        let pid = notion_migrated_page_id(space_id, &page.source_key);
        for alias in &page.alias_paths {
            by_path.insert(alias.clone(), pid.clone());
        }
        if let Some(nid) = &page.notion_id {
            by_notion_id.insert(nid.clone(), pid.clone());
        }
        if page.source_kind == "database_row"
            && let Some(parent_key) = &page.parent_source_key
        {
            row_pages_by_db
                .entry(parent_key.clone())
                .or_default()
                .insert(page.title.to_lowercase(), pid);
        }
    }
    (by_path, by_notion_id, row_pages_by_db)
}

#[derive(Debug, Clone)]
pub struct DiscoveredNotionItemInput {
    pub id: String,
    pub kind: String,
    pub parent_id: Option<String>,
    pub title: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OrderedNotionItem {
    pub id: String,
    pub kind: String,
    pub parent_source_key: Option<String>,
    pub title: String,
}

/// Topologically orders discovered Notion API items so every parent appears strictly
/// before its children (breaking cycles and promoting orphans whose parent is outside
/// the discovered set to top-level `None`).
pub fn order_discovered_notion_items(
    items: Vec<DiscoveredNotionItemInput>,
) -> Vec<OrderedNotionItem> {
    topo_sort_parents_first(
        items,
        |item| item.id.as_str(),
        |item| item.parent_id.as_deref(),
        |item, parent| OrderedNotionItem {
            id: item.id,
            kind: item.kind,
            parent_source_key: parent.map(|pid| format!("notion:{pid}")),
            title: item.title,
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn load_entries_for_test(tag: &str, entries: &[(&str, &str)]) -> LoadedNotionExport {
        let dir = std::env::temp_dir().join(format!("notion-{tag}-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let zip_path = dir.join("export.zip");
        {
            let file = fs::File::create(&zip_path).unwrap();
            let mut w = zip::ZipWriter::new(file);
            let opts = zip::write::SimpleFileOptions::default();
            for (path, text) in entries {
                w.start_file(*path, opts).unwrap();
                w.write_all(text.as_bytes()).unwrap();
            }
            w.finish().unwrap();
        }
        let loaded = load_notion_export(&zip_path).unwrap();
        let _ = fs::remove_dir_all(&dir);
        loaded
    }

    #[test]
    fn orders_discovered_items_parents_before_children_and_breaks_cycles() {
        let items = vec![
            DiscoveredNotionItemInput {
                id: "child-1".to_string(),
                kind: "page".to_string(),
                parent_id: Some("parent-1".to_string()),
                title: "Weekly notes".to_string(),
            },
            DiscoveredNotionItemInput {
                id: "grandchild-1".to_string(),
                kind: "page".to_string(),
                parent_id: Some("child-1".to_string()),
                title: "Action items".to_string(),
            },
            DiscoveredNotionItemInput {
                id: "parent-1".to_string(),
                kind: "page".to_string(),
                parent_id: Some("missing-workspace-parent".to_string()),
                title: "项目总览".to_string(),
            },
            DiscoveredNotionItemInput {
                id: "cyc-a".to_string(),
                kind: "page".to_string(),
                parent_id: Some("cyc-b".to_string()),
                title: "Cycle A".to_string(),
            },
            DiscoveredNotionItemInput {
                id: "cyc-b".to_string(),
                kind: "page".to_string(),
                parent_id: Some("cyc-a".to_string()),
                title: "Cycle B".to_string(),
            },
        ];

        let ordered = order_discovered_notion_items(items);
        let pos: HashMap<&str, usize> = ordered
            .iter()
            .enumerate()
            .map(|(i, item)| (item.id.as_str(), i))
            .collect();
        assert_eq!(ordered.len(), 5);
        assert!(pos["parent-1"] < pos["child-1"]);
        assert!(pos["child-1"] < pos["grandchild-1"]);
        assert_eq!(ordered[pos["parent-1"]].parent_source_key, None);
        assert_eq!(
            ordered[pos["child-1"]].parent_source_key.as_deref(),
            Some("notion:parent-1")
        );
        assert_eq!(
            ordered[pos["grandchild-1"]].parent_source_key.as_deref(),
            Some("notion:child-1")
        );
        for item in &ordered {
            if let Some(ref pkey) = item.parent_source_key {
                let pid = pkey.strip_prefix("notion:").unwrap();
                assert!(pos[pid] < pos[item.id.as_str()]);
            }
        }
    }

    #[test]
    fn loads_nested_split_zip_with_chinese_paths_and_csv_dedup() {
        let dir = std::env::temp_dir().join(format!("notion-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let zip_path = dir.join("export.zip");

        let mut part1_buf = Vec::new();
        {
            let mut w = zip::ZipWriter::new(Cursor::new(&mut part1_buf));
            let opts = zip::write::SimpleFileOptions::default();
            w.start_file(
                "ExportBlock-aaa-Part-1/产品规划 11111111111111111111111111111111.md",
                opts,
            )
            .unwrap();
            w.write_all("# 产品规划\n\n<aside>\n重点结论\n</aside>\n".as_bytes())
                .unwrap();
            w.finish().unwrap();
        }
        let mut part2_buf = Vec::new();
        {
            let mut w = zip::ZipWriter::new(Cursor::new(&mut part2_buf));
            let opts = zip::write::SimpleFileOptions::default();
            w.start_file(
                "ExportBlock-bbb-Part-2/产品规划 11111111111111111111111111111111/任务 22222222222222222222222222222222_all.csv",
                opts,
            )
            .unwrap();
            w.write_all("Name,Status\n发布,Done\n".as_bytes()).unwrap();
            w.start_file(
                "ExportBlock-bbb-Part-2/产品规划 11111111111111111111111111111111/任务 22222222222222222222222222222222/发布 33333333333333333333333333333333.md",
                opts,
            )
            .unwrap();
            w.write_all("# 发布\n\n正文\n".as_bytes()).unwrap();
            w.finish().unwrap();
        }
        {
            let file = fs::File::create(&zip_path).unwrap();
            let mut w = zip::ZipWriter::new(file);
            let opts = zip::write::SimpleFileOptions::default();
            w.start_file("Part-1.zip", opts).unwrap();
            w.write_all(&part1_buf).unwrap();
            w.start_file("Part-2.zip", opts).unwrap();
            w.write_all(&part2_buf).unwrap();
            w.finish().unwrap();
        }

        let loaded = load_notion_export(&zip_path).unwrap();
        assert_eq!(loaded.pages.len(), 3);
        assert_eq!(loaded.pages[0].title, "产品规划");
        assert!(loaded.pages[0].raw_body.contains("> 重点结论"));
        assert_eq!(loaded.pages[1].source_kind, "database");
        assert_eq!(loaded.pages[2].source_kind, "database_row");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn pairs_modern_idless_subpage_folders_without_shell_duplicates() {
        let loaded = load_entries_for_test(
            "modern",
            &[
                (
                    "Export-aaaa/Notes 11111111111111111111111111111111.md",
                    "# Notes\n\nRoot body\n\n[Child](Notes/Child%2022222222222222222222222222222222.md)",
                ),
                (
                    "Export-aaaa/Notes/Child 22222222222222222222222222222222.md",
                    "# Child\n\nChild body",
                ),
                (
                    "Export-aaaa/Notes/Child/Grand 33333333333333333333333333333333.md",
                    "# Grand\n\nGrand body",
                ),
                (
                    "Export-aaaa/Tasks 44444444444444444444444444444444_all.csv",
                    "Name,Status\nShip,Done\n",
                ),
                (
                    "Export-aaaa/Tasks/Row 55555555555555555555555555555555.md",
                    "# Row\n\nRow body",
                ),
                (
                    "Export-aaaa/Extremely long Notion page title that gets 66666666666666666666666666666666.md",
                    "# Extremely long Notion page title that gets truncated differently in the folder\n\nLong body",
                ),
                (
                    "Export-aaaa/Extremely long Notion page title that gets truncated differently in the folder/Long child 77777777777777777777777777777777.md",
                    "# Long child\n\nLong child body",
                ),
            ],
        );
        assert_eq!(loaded.pages.len(), 7);
        assert!(loaded.pages.iter().all(|p| p.source_kind != "folder"));
        let by_title: HashMap<&str, &LoadedNotionExportPage> =
            loaded.pages.iter().map(|p| (p.title.as_str(), p)).collect();
        let notes = by_title["Notes"];
        let child = by_title["Child"];
        let grand = by_title["Grand"];
        let tasks = by_title["Tasks"];
        let row = by_title["Row"];
        let long_page = by_title["Extremely long Notion page title that gets truncated differently in the folder"];
        let long_child = by_title["Long child"];
        assert!(notes.raw_body.contains("Root body"));
        assert_eq!(
            child.parent_source_key.as_deref(),
            Some(notes.source_key.as_str())
        );
        assert_eq!(
            grand.parent_source_key.as_deref(),
            Some(child.source_key.as_str())
        );
        assert_eq!(tasks.source_kind, "database");
        assert_eq!(row.source_kind, "database_row");
        assert_eq!(
            row.parent_source_key.as_deref(),
            Some(tasks.source_key.as_str())
        );
        assert!(long_page.raw_body.contains("Long body"));
        assert_eq!(
            long_child.parent_source_key.as_deref(),
            Some(long_page.source_key.as_str())
        );
    }

    #[test]
    fn rejects_cross_id_directories_and_disambiguates_same_title_folders() {
        // A different explicit folder ID must never merge into a same-title page.
        let cross = load_entries_for_test(
            "cross-id",
            &[
                (
                    "Cross Notes 11111111111111111111111111111111.md",
                    "# Cross Notes\n\nPage A body",
                ),
                (
                    "Cross Notes 22222222222222222222222222222222/Child 33333333333333333333333333333333.md",
                    "# Child\n\nChild body",
                ),
            ],
        );
        assert_eq!(cross.pages.len(), 3);
        let cross_page = cross
            .pages
            .iter()
            .find(|p| p.title == "Cross Notes" && p.source_kind == "page")
            .unwrap();
        let cross_folder = cross
            .pages
            .iter()
            .find(|p| p.title == "Cross Notes" && p.source_kind == "folder")
            .unwrap();
        let cross_child = cross.pages.iter().find(|p| p.title == "Child").unwrap();
        assert_eq!(
            cross_child.parent_source_key.as_deref(),
            Some(cross_folder.source_key.as_str())
        );
        assert_ne!(
            cross_child.parent_source_key.as_deref(),
            Some(cross_page.source_key.as_str())
        );

        // Same-title pages: a body link into the child folder selects the real owner.
        let linked = load_entries_for_test(
            "same-title-link",
            &[
                (
                    "Meeting Notes 11111111111111111111111111111111.md",
                    "# Meeting Notes\n\nOlder body",
                ),
                (
                    "Meeting Notes 22222222222222222222222222222222.md",
                    "# Meeting Notes\n\nNewer body\n\n[Child](Meeting%20Notes/Child%2033333333333333333333333333333333.md)",
                ),
                (
                    "Meeting Notes/Child 33333333333333333333333333333333.md",
                    "# Child\n\nChild body",
                ),
            ],
        );
        assert_eq!(linked.pages.len(), 3);
        let newer = linked
            .pages
            .iter()
            .find(|p| p.raw_body.contains("Newer body"))
            .unwrap();
        let linked_child = linked.pages.iter().find(|p| p.title == "Child").unwrap();
        assert_eq!(
            linked_child.parent_source_key.as_deref(),
            Some(newer.source_key.as_str())
        );

        // Same-title pages without linking evidence stay unmerged.
        let ambiguous = load_entries_for_test(
            "same-title-ambiguous",
            &[
                (
                    "Ambiguous Notes 11111111111111111111111111111111.md",
                    "# Ambiguous Notes\n\nFirst body",
                ),
                (
                    "Ambiguous Notes 22222222222222222222222222222222.md",
                    "# Ambiguous Notes\n\nSecond body",
                ),
                (
                    "Ambiguous Notes/Ambig Child 33333333333333333333333333333333.md",
                    "# Ambig Child\n\nChild body",
                ),
            ],
        );
        assert_eq!(ambiguous.pages.len(), 4);
        let ambiguous_folder = ambiguous
            .pages
            .iter()
            .find(|p| p.source_kind == "folder")
            .unwrap();
        let ambiguous_child = ambiguous
            .pages
            .iter()
            .find(|p| p.title == "Ambig Child")
            .unwrap();
        assert_eq!(
            ambiguous_child.parent_source_key.as_deref(),
            Some(ambiguous_folder.source_key.as_str())
        );

        // Same-title page + CSV database: CSV first-column row titles select the database owner.
        let db = load_entries_for_test(
            "same-title-db",
            &[
                (
                    "Tasks 11111111111111111111111111111111.md",
                    "# Tasks\n\nPage named Tasks",
                ),
                (
                    "Tasks 22222222222222222222222222222222_all.csv",
                    "Name,Status\nRow A,Done\n",
                ),
                (
                    "Tasks/Row A 33333333333333333333333333333333.md",
                    "# Row A\n\nRow body",
                ),
            ],
        );
        assert_eq!(db.pages.len(), 3);
        let db_owner = db
            .pages
            .iter()
            .find(|p| p.source_kind == "database")
            .unwrap();
        let db_row = db.pages.iter().find(|p| p.title == "Row A").unwrap();
        assert_eq!(db_row.source_kind, "database_row");
        assert_eq!(
            db_row.parent_source_key.as_deref(),
            Some(db_owner.source_key.as_str())
        );
    }

    #[test]
    fn pairs_cjk_long_titles_via_h1_without_swallowing_unrelated_prefix_folders() {
        let full_cjk = "这是一个非常长的中文笔记标题用来测试截断后的目录配对规则";
        let file_cjk = "这是一个非常长的中文笔记标题用来";
        let folder_cjk = "这是一个非常长的中文笔记标题用来测试截断后的目录";
        let cjk_root_path = format!("{file_cjk} 11111111111111111111111111111111.md");
        let cjk_child_path = format!("{folder_cjk}/子页 22222222222222222222222222222222.md");
        let cjk = load_entries_for_test(
            "cjk-long-title",
            &[
                (&cjk_root_path, &format!("# {full_cjk}\n\n中文正文") as &str),
                (&cjk_child_path, "# 子页\n\n子页正文"),
            ],
        );
        assert_eq!(cjk.pages.len(), 2);
        assert!(cjk.pages.iter().all(|p| p.source_kind != "folder"));
        let cjk_root = cjk.pages.iter().find(|p| p.title == full_cjk).unwrap();
        let cjk_child = cjk.pages.iter().find(|p| p.title == "子页").unwrap();
        assert_eq!(
            cjk_child.parent_source_key.as_deref(),
            Some(cjk_root.source_key.as_str())
        );

        let prefix = load_entries_for_test(
            "prefix-false-positive",
            &[
                (
                    "Quarterly Engineering Architecture Review 11111111111111111111111111111111.md",
                    "# Quarterly Engineering Architecture Review\n\nFull title body",
                ),
                (
                    "Quarterly Engineering Architecture Review 2026 Q4/Child 22222222222222222222222222222222.md",
                    "# Child\n\nChild body",
                ),
            ],
        );
        assert_eq!(prefix.pages.len(), 3);
        let prefix_page = prefix
            .pages
            .iter()
            .find(|p| p.title == "Quarterly Engineering Architecture Review")
            .unwrap();
        let prefix_folder = prefix
            .pages
            .iter()
            .find(|p| p.source_kind == "folder")
            .unwrap();
        let prefix_child = prefix.pages.iter().find(|p| p.title == "Child").unwrap();
        assert_eq!(
            prefix_child.parent_source_key.as_deref(),
            Some(prefix_folder.source_key.as_str())
        );
        assert_ne!(
            prefix_child.parent_source_key.as_deref(),
            Some(prefix_page.source_key.as_str())
        );
    }

    #[test]
    fn cleans_details_and_aside_icons_and_rewrites_parenthesized_links() {
        let cleaned = clean_notion_markdown(
            "<details><summary>Toggle Title</summary>\nInside toggle\n</details>\n\n\n\n<aside>\n<img src=\"/icons/lightbulb_gray.svg\" width=\"40px\" />\n\nCallout line\n</aside>",
        );
        assert!(cleaned.contains("**Toggle Title**\n\nInside toggle"));
        assert!(!cleaned.contains("<details>"));
        assert!(!cleaned.contains("<img"));
        assert!(!cleaned.contains("\n\n\n"));
        assert!(cleaned.contains("> Callout line"));

        let mut by_path = HashMap::new();
        by_path.insert(
            "notes (2025) 11111111111111111111111111111111.md".to_string(),
            "pg-paren".to_string(),
        );
        let by_id = HashMap::new();
        let mut uploaded = HashMap::new();
        uploaded.insert(
            "dir (1)/shot (2).png".to_string(),
            ("xmatrix:page-media/shot2".to_string(), true),
        );
        let mut refs = Vec::new();
        let rewritten = rewrite_export_markdown(
            "See [Notes (2025)](Notes%20(2025)%2011111111111111111111111111111111.md) and ![shot](Dir%20(1)/Shot%20(2).png)",
            "Root.md",
            &by_path,
            &by_id,
            &uploaded,
            &mut refs,
        );
        assert!(rewritten.contains("page:pg-paren"));
        assert!(rewritten.contains("![shot](xmatrix:page-media/shot2)"));
        assert_eq!(refs, vec!["Dir (1)/Shot (2).png".to_string()]);

        let disambig = load_entries_for_test(
            "paren-folder-link",
            &[
                (
                    "Notes (2025) 11111111111111111111111111111111.md",
                    "# Notes (2025)\n\nNo children",
                ),
                (
                    "Notes (2025) 22222222222222222222222222222222.md",
                    "# Notes (2025)\n\n[Sub](<Notes (2025)/Sub 33333333333333333333333333333333.md>)",
                ),
                (
                    "Notes (2025)/Sub 33333333333333333333333333333333.md",
                    "# Sub\n\nSub body",
                ),
            ],
        );
        assert_eq!(disambig.pages.len(), 3);
        let owner2 = disambig
            .pages
            .iter()
            .find(|p| p.notion_id.as_deref() == Some("22222222-2222-2222-2222-222222222222"))
            .unwrap();
        let sub = disambig.pages.iter().find(|p| p.title == "Sub").unwrap();
        assert_eq!(
            sub.parent_source_key.as_deref(),
            Some(owner2.source_key.as_str())
        );
    }
}
