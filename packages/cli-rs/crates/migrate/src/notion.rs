use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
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

fn normalize_posix(raw: &str) -> String {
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
    if hex.len() != 32 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    Some(format!(
        "{}-{}-{}-{}-{}",
        &hex[0..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..32]
    ))
}

pub fn strip_notion_id_suffix(segment: &str) -> (String, Option<String>) {
    let trimmed = segment.trim();
    if let Some(pure) = normalize_notion_id(trimmed) {
        return ("Untitled".to_string(), Some(pure));
    }
    if trimmed.len() > 33 {
        let split_at = trimmed.len() - 32;
        if trimmed.is_char_boundary(split_at) {
            let suffix = &trimmed[split_at..];
            if let Some(id) = normalize_notion_id(suffix) {
                let prefix = &trimmed[..split_at];
                if prefix.ends_with([' ', '-', '_']) {
                    let title = prefix.trim_end_matches([' ', '-', '_']).trim();
                    let final_title = if title.is_empty() { "Untitled" } else { title };
                    return (final_title.to_string(), Some(id));
                }
            }
        }
    }
    let title = if trimmed.is_empty() {
        "Untitled"
    } else {
        trimmed
    };
    (title.to_string(), None)
}

fn extract_zip_bytes(
    bytes: &[u8],
    depth: usize,
    total_files: &mut usize,
    total_bytes: &mut usize,
    raw_entries: &mut HashMap<String, (String, Vec<u8>)>,
    warnings: &mut Vec<String>,
) -> Result<()> {
    let cursor = Cursor::new(bytes);
    let mut archive = zip::ZipArchive::new(cursor)
        .map_err(|err| CliError::Launch(format!("Failed to read Notion export zip: {err}")))?;

    let mut extracted: Vec<(String, Vec<u8>)> = Vec::new();
    for idx in 0..archive.len() {
        let mut file = archive
            .by_index(idx)
            .map_err(|err| CliError::Launch(format!("Failed to read zip entry: {err}")))?;
        if file.is_dir() {
            continue;
        }
        let path = normalize_posix(file.name());
        if path.is_empty()
            || path
                .split('/')
                .any(|seg| seg == "__MACOSX" || seg == ".DS_Store")
        {
            continue;
        }
        let mut buf = Vec::new();
        file.read_to_end(&mut buf)
            .map_err(|err| CliError::Launch(format!("Failed to extract {path}: {err}")))?;
        extracted.push((path, buf));
    }

    // Strip a single Export-.../ or ExportBlock-.../ wrapper dir so multi-part zips merge cleanly.
    if !extracted.is_empty() {
        let tops: HashSet<&str> = extracted
            .iter()
            .filter_map(|(p, _)| p.split('/').next())
            .collect();
        if tops.len() == 1 {
            let sole = *tops.iter().next().unwrap();
            if is_export_wrapper_dir(sole) && extracted.iter().all(|(p, _)| p.contains('/')) {
                let prefix_len = sole.len() + 1;
                extracted = extracted
                    .into_iter()
                    .map(|(p, b)| (p[prefix_len..].to_string(), b))
                    .collect();
            }
        }
    }

    for (path, buf) in extracted {
        if path.to_ascii_lowercase().ends_with(".zip") && depth < MAX_NESTED_ZIP_DEPTH {
            if extract_zip_bytes(
                &buf,
                depth + 1,
                total_files,
                total_bytes,
                raw_entries,
                warnings,
            )
            .is_ok()
            {
                continue;
            }
            warnings.push(format!(
                "Kept \"{path}\" as binary attachment (not a nested Notion export zip)"
            ));
        }
        *total_files += 1;
        *total_bytes += buf.len();
        if *total_files > MAX_EXPORT_ENTRIES {
            return Err(CliError::Launch(format!(
                "Notion export exceeds {MAX_EXPORT_ENTRIES} file safety limit"
            )));
        }
        if *total_bytes > MAX_TOTAL_BYTES {
            return Err(CliError::Launch(
                "Notion export exceeds 512 MiB unpacked safety limit".into(),
            ));
        }
        raw_entries.insert(path.to_ascii_lowercase(), (path, buf));
    }
    Ok(())
}

fn read_dir_entries(
    root: &Path,
    dir: &Path,
    total_files: &mut usize,
    total_bytes: &mut usize,
    raw_entries: &mut HashMap<String, (String, Vec<u8>)>,
    warnings: &mut Vec<String>,
) -> Result<()> {
    for entry in fs::read_dir(dir)
        .map_err(|err| CliError::Launch(format!("Failed to read {}: {err}", dir.display())))?
    {
        let entry = entry.map_err(|err| CliError::Launch(err.to_string()))?;
        let path = entry.path();
        if path.is_dir() {
            read_dir_entries(root, &path, total_files, total_bytes, raw_entries, warnings)?;
            continue;
        }
        let rel = path
            .strip_prefix(root)
            .unwrap_or(&path)
            .to_string_lossy()
            .to_string();
        let norm = normalize_posix(&rel);
        if norm.is_empty()
            || norm
                .split('/')
                .any(|seg| seg == "__MACOSX" || seg == ".DS_Store")
        {
            continue;
        }
        let buf = fs::read(&path)
            .map_err(|err| CliError::Launch(format!("Failed to read {}: {err}", path.display())))?;
        if norm.to_ascii_lowercase().ends_with(".zip")
            && extract_zip_bytes(&buf, 1, total_files, total_bytes, raw_entries, warnings).is_ok()
        {
            continue;
        }
        *total_files += 1;
        *total_bytes += buf.len();
        raw_entries.insert(norm.to_ascii_lowercase(), (norm, buf));
    }
    Ok(())
}

pub fn load_notion_export(export_path: &Path) -> Result<LoadedNotionExport> {
    let mut raw_entries: HashMap<String, (String, Vec<u8>)> = HashMap::new();
    let mut warnings = Vec::new();
    let mut total_files = 0usize;
    let mut total_bytes = 0usize;

    if export_path.is_dir() {
        read_dir_entries(
            export_path,
            export_path,
            &mut total_files,
            &mut total_bytes,
            &mut raw_entries,
            &mut warnings,
        )?;
    } else if export_path.is_file() {
        let mut bytes = Vec::new();
        File::open(export_path)
            .map_err(|err| CliError::Launch(format!("Failed to open {}: {err}", export_path.display())))?
            .read_to_end(&mut bytes)
            .map_err(|err| CliError::Launch(format!("Failed to read {}: {err}", export_path.display())))?;
        extract_zip_bytes(
            &bytes,
            0,
            &mut total_files,
            &mut total_bytes,
            &mut raw_entries,
            &mut warnings,
        )?;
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
        .unwrap_or_else(|| "Notion Workspace".to_string());

    let mut items: Vec<(String, Vec<u8>)> = raw_entries.into_values().collect();
    // Strip a single common top-level wrapper folder if every file sits inside it.
    if !items.is_empty() {
        let tops: HashSet<&str> = items
            .iter()
            .filter_map(|(p, _)| p.split('/').next())
            .collect();
        if tops.len() == 1 {
            let sole = tops.into_iter().next().unwrap().to_string();
            if items.iter().all(|(p, _)| p.contains('/')) {
                let candidate = strip_notion_id_suffix(&sole).0;
                if !candidate.is_empty() && !is_export_wrapper_dir(&sole) {
                    default_ws = candidate;
                }
                let prefix_len = sole.len() + 1;
                items = items
                    .into_iter()
                    .map(|(p, b)| (p[prefix_len..].to_string(), b))
                    .collect();
            }
        }
    }

    let mut md_entries: Vec<(String, String)> = Vec::new();
    let mut csv_entries: Vec<(String, String)> = Vec::new();
    let mut binary_by_lower_path: HashMap<String, (String, Vec<u8>)> = HashMap::new();

    for (path, bytes) in items {
        let lower = path.to_ascii_lowercase();
        if lower.ends_with(".md") || lower.ends_with(".markdown") {
            md_entries.push((path, String::from_utf8_lossy(&bytes).into_owned()));
        } else if lower.ends_with(".csv") {
            csv_entries.push((path, String::from_utf8_lossy(&bytes).into_owned()));
        } else {
            binary_by_lower_path.insert(lower, (path, bytes));
        }
    }

    // Deduplicate `<base>_all.csv` vs `<base>.csv` (prefer `_all.csv`).
    struct CsvRec {
        path: String,
        text: String,
        aliases: Vec<String>,
        is_all: bool,
    }
    let mut csv_map: HashMap<String, CsvRec> = HashMap::new();
    for (path, text) in csv_entries {
        let lower = path.to_ascii_lowercase();
        let is_all = lower.ends_with("_all.csv");
        let canonical = if is_all {
            format!("{}.csv", &lower[..lower.len() - "_all.csv".len()])
        } else {
            lower.clone()
        };
        match csv_map.get_mut(&canonical) {
            None => {
                csv_map.insert(
                    canonical,
                    CsvRec {
                        path,
                        text,
                        aliases: vec![lower],
                        is_all,
                    },
                );
            }
            Some(existing) => {
                if is_all && !existing.is_all {
                    existing.aliases.push(lower);
                    existing.path = path;
                    existing.text = text;
                    existing.is_all = true;
                } else {
                    existing.aliases.push(lower);
                }
            }
        }
    }

    md_entries.sort_by(|a, b| a.0.cmp(&b.0));
    let mut csv_list: Vec<CsvRec> = csv_map.into_values().collect();
    csv_list.sort_by(|a, b| a.path.cmp(&b.path));

    let mut page_by_folder: HashMap<String, (String, String)> = HashMap::new();
    let mut used_keys: HashSet<String> = HashSet::new();
    let mut next_key = |notion_id: &Option<String>, fallback_path: &str| -> String {
        let base = match notion_id {
            Some(id) => format!("notion:{id}"),
            None => format!("notion-path:{}", fallback_path.to_ascii_lowercase()),
        };
        if used_keys.insert(base.clone()) {
            base
        } else {
            let disambig = format!("notion-path:{}", fallback_path.to_ascii_lowercase());
            used_keys.insert(disambig.clone());
            disambig
        }
    };

    struct RawPage {
        source_key: String,
        notion_id: Option<String>,
        dir_path: String,
        folder_owned: String,
        export_path: String,
        title: String,
        raw_body: String,
        source_kind: String,
        alias_paths: Vec<String>,
    }

    let mut raw_pages: Vec<RawPage> = Vec::new();
    for (path, text) in md_entries {
        let dir_path = dirname_posix(&path).to_string();
        let file_name = path.rsplit('/').next().unwrap_or(&path);
        let base_name = file_name
            .strip_suffix(".markdown")
            .or_else(|| file_name.strip_suffix(".md"))
            .unwrap_or(file_name);
        let (file_title, notion_id) = strip_notion_id_suffix(base_name);
        let cleaned = clean_notion_markdown(&text);
        let (h1, rest) = strip_leading_h1(&cleaned);
        let title = clamp_title(h1.as_deref().unwrap_or(&file_title));
        let source_key = next_key(&notion_id, &path);
        let folder_owned = if dir_path.is_empty() {
            base_name.to_string()
        } else {
            format!("{dir_path}/{base_name}")
        };
        page_by_folder.insert(
            folder_owned.to_ascii_lowercase(),
            (source_key.clone(), "page".to_string()),
        );
        raw_pages.push(RawPage {
            source_key,
            notion_id,
            dir_path,
            folder_owned,
            export_path: path.clone(),
            title,
            raw_body: rest,
            source_kind: "page".to_string(),
            alias_paths: vec![path.to_ascii_lowercase()],
        });
    }

    for entry in csv_list {
        let dir_path = dirname_posix(&entry.path).to_string();
        let file_name = entry.path.rsplit('/').next().unwrap_or(&entry.path);
        let base_name = file_name
            .strip_suffix("_all.csv")
            .or_else(|| file_name.strip_suffix(".csv"))
            .unwrap_or(file_name);
        let (db_title, notion_id) = strip_notion_id_suffix(base_name);
        let folder_owned = if dir_path.is_empty() {
            base_name.to_string()
        } else {
            format!("{dir_path}/{base_name}")
        };
        if let Some(existing) = raw_pages
            .iter_mut()
            .find(|p| p.folder_owned.eq_ignore_ascii_case(&folder_owned))
        {
            existing.alias_paths.extend(entry.aliases);
            let table = csv_to_markdown_table(&entry.text, &HashMap::new());
            if !existing.raw_body.is_empty() {
                existing.raw_body.push_str("\n\n");
            }
            existing.raw_body.push_str(&table);
            continue;
        }
        let source_key = next_key(&notion_id, &entry.path);
        page_by_folder.insert(
            folder_owned.to_ascii_lowercase(),
            (source_key.clone(), "database".to_string()),
        );
        raw_pages.push(RawPage {
            source_key,
            notion_id,
            dir_path,
            folder_owned,
            export_path: entry.path,
            title: clamp_title(&db_title),
            raw_body: entry.text,
            source_kind: "database".to_string(),
            alias_paths: entry.aliases,
        });
    }

    // Synthesize intermediate folder pages when needed.
    let mut folder_pages: Vec<LoadedNotionExportPage> = Vec::new();
    let mut folder_keys: HashMap<String, String> = HashMap::new();

    fn ensure_folder(
        folder: &str,
        page_by_folder: &mut HashMap<String, (String, String)>,
        folder_keys: &mut HashMap<String, String>,
        folder_pages: &mut Vec<LoadedNotionExportPage>,
        used_keys: &mut HashSet<String>,
    ) -> Option<String> {
        if folder.is_empty() {
            return None;
        }
        let lower = folder.to_ascii_lowercase();
        if let Some((k, _)) = page_by_folder.get(&lower) {
            return Some(k.clone());
        }
        if let Some(k) = folder_keys.get(&lower) {
            return Some(k.clone());
        }
        let parent_dir = dirname_posix(folder);
        let parent_key = ensure_folder(
            parent_dir,
            page_by_folder,
            folder_keys,
            folder_pages,
            used_keys,
        );
        let seg = folder.rsplit('/').next().unwrap_or(folder);
        let (title, notion_id) = strip_notion_id_suffix(seg);
        let base = match &notion_id {
            Some(id) => format!("notion:{id}"),
            None => format!("notion-path:folder:{lower}"),
        };
        let key = if used_keys.insert(base.clone()) {
            base
        } else {
            let alt = format!("notion-path:folder:{lower}");
            used_keys.insert(alt.clone());
            alt
        };
        page_by_folder.insert(lower.clone(), (key.clone(), "folder".to_string()));
        folder_keys.insert(lower, key.clone());
        folder_pages.push(LoadedNotionExportPage {
            source_key: key.clone(),
            notion_id,
            parent_source_key: parent_key,
            export_path: folder.to_string(),
            title: clamp_title(&title),
            raw_body: String::new(),
            source_kind: "folder".to_string(),
            alias_paths: Vec::new(),
        });
        Some(key)
    }

    let mut pages: Vec<LoadedNotionExportPage> = Vec::new();
    for page in raw_pages {
        let parent_entry = if page.dir_path.is_empty() {
            None
        } else {
            page_by_folder.get(&page.dir_path.to_ascii_lowercase()).cloned()
        };
        let (parent_source_key, parent_kind) = match parent_entry {
            Some((k, kind)) => (Some(k), Some(kind)),
            None => (
                ensure_folder(
                    &page.dir_path,
                    &mut page_by_folder,
                    &mut folder_keys,
                    &mut folder_pages,
                    &mut used_keys,
                ),
                None,
            ),
        };
        let source_kind = if page.source_kind == "page" && parent_kind.as_deref() == Some("database")
        {
            "database_row".to_string()
        } else {
            page.source_kind
        };
        pages.push(LoadedNotionExportPage {
            source_key: page.source_key,
            notion_id: page.notion_id,
            parent_source_key,
            export_path: page.export_path,
            title: page.title,
            raw_body: page.raw_body,
            source_kind,
            alias_paths: page.alias_paths,
        });
    }

    let mut combined = folder_pages;
    combined.extend(pages);

    if combined.is_empty() {
        return Err(CliError::Launch(
            "No Markdown or CSV pages were found in the Notion export".into(),
        ));
    }

    let ordered = topological_sort_pages(combined);
    Ok(LoadedNotionExport {
        workspace_name: default_ws,
        pages: ordered,
        binary_by_lower_path,
        warnings,
    })
}

fn topological_sort_pages(pages: Vec<LoadedNotionExportPage>) -> Vec<LoadedNotionExportPage> {
    let by_key: HashMap<String, LoadedNotionExportPage> = pages
        .iter()
        .cloned()
        .map(|p| (p.source_key.clone(), p))
        .collect();
    let order: Vec<String> = pages.iter().map(|p| p.source_key.clone()).collect();
    let mut children: HashMap<Option<String>, Vec<String>> = HashMap::new();
    for key in &order {
        let parent = by_key
            .get(key)
            .and_then(|p| p.parent_source_key.clone())
            .filter(|pk| pk != key && by_key.contains_key(pk));
        children.entry(parent).or_default().push(key.clone());
    }
    let mut out = Vec::with_capacity(order.len());
    let mut visited = HashSet::new();
    fn visit(
        key: &str,
        by_key: &HashMap<String, LoadedNotionExportPage>,
        children: &HashMap<Option<String>, Vec<String>>,
        visited: &mut HashSet<String>,
        out: &mut Vec<LoadedNotionExportPage>,
    ) {
        if !visited.insert(key.to_string()) {
            return;
        }
        if let Some(page) = by_key.get(key) {
            out.push(page.clone());
        }
        if let Some(kids) = children.get(&Some(key.to_string())) {
            for kid in kids {
                visit(kid, by_key, children, visited, out);
            }
        }
    }
    if let Some(roots) = children.get(&None) {
        for root in roots {
            visit(root, &by_key, &children, &mut visited, &mut out);
        }
    }
    // Break any cycle leftovers deterministically.
    for key in &order {
        if !visited.contains(key)
            && let Some(mut page) = by_key.get(key).cloned()
        {
            page.parent_source_key = None;
            visited.insert(key.clone());
            out.push(page);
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

fn clean_notion_markdown(markdown: &str) -> String {
    let text = markdown.strip_prefix('\u{FEFF}').unwrap_or(markdown);
    let mut out = Vec::new();
    let mut in_fence = false;
    let mut in_aside = false;
    for raw_line in text.lines() {
        let line = raw_line.trim_end_matches('\r');
        let trimmed = line.trim();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            out.push(line.to_string());
            continue;
        }
        if in_fence {
            out.push(line.to_string());
            continue;
        }
        if trimmed == "<aside>" {
            in_aside = true;
            continue;
        }
        if trimmed == "</aside>" {
            in_aside = false;
            out.push(String::new());
            continue;
        }
        if in_aside {
            out.push(if trimmed.is_empty() {
                ">".to_string()
            } else {
                format!("> {line}")
            });
            continue;
        }
        out.push(line.to_string());
    }
    out.join("\n").trim().to_string()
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
            headers.iter().map(|_| "---").collect::<Vec<_>>().join(" | ")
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
    let mut out_lines = Vec::new();
    let mut in_fence = false;

    for line in markdown.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            out_lines.push(line.to_string());
            continue;
        }
        if in_fence {
            out_lines.push(line.to_string());
            continue;
        }
        out_lines.push(rewrite_line_links(line, base_dir, &ctx, referenced_assets_out));
    }
    out_lines.join("\n")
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
            && (bytes[i] == b'[' || (bytes[i] == b'!' && i + 1 < bytes.len() && bytes[i + 1] == b'['))
        {
            let is_img = bytes[i] == b'!';
            let bracket_start = if is_img { i + 1 } else { i };
            if let Some(close_bracket_rel) = line[bracket_start + 1..].find(']') {
                let close_bracket = bracket_start + 1 + close_bracket_rel;
                if close_bracket + 1 < bytes.len()
                    && bytes[close_bracket + 1] == b'('
                    && let Some(close_paren_rel) = line[close_bracket + 2..].find(')')
                {
                    let close_paren = close_bracket + 2 + close_paren_rel;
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
        if lower.contains("notion.so/") || lower.contains("notion.site/") || lower.contains("app.notion.com/") {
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
        let stem = file_name
            .strip_suffix("_all.csv")
            .or_else(|| file_name.strip_suffix(".csv"))
            .or_else(|| file_name.strip_suffix(".markdown"))
            .or_else(|| file_name.strip_suffix(".md"))
            .unwrap_or(file_name);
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
    let mut index_by_id: HashMap<String, usize> = HashMap::with_capacity(items.len());
    for (idx, item) in items.iter().enumerate() {
        index_by_id.entry(item.id.clone()).or_insert(idx);
    }

    let mut visited: Vec<u8> = vec![0; items.len()]; // 0 = unvisited, 1 = visiting, 2 = done
    let mut ordered: Vec<OrderedNotionItem> = Vec::with_capacity(items.len());

    fn visit(
        idx: usize,
        items: &[DiscoveredNotionItemInput],
        index_by_id: &HashMap<String, usize>,
        visited: &mut [u8],
        ordered: &mut Vec<OrderedNotionItem>,
    ) {
        if visited[idx] == 2 {
            return;
        }
        visited[idx] = 1;
        let item = &items[idx];
        let mut effective_parent_key: Option<String> = None;
        if let Some(ref pid) = item.parent_id
            && let Some(&parent_idx) = index_by_id.get(pid)
            && parent_idx != idx
        {
            if visited[parent_idx] == 0 {
                visit(parent_idx, items, index_by_id, visited, ordered);
                effective_parent_key = Some(format!("notion:{pid}"));
            } else if visited[parent_idx] == 2 {
                effective_parent_key = Some(format!("notion:{pid}"));
            }
            // If visited[parent_idx] == 1, this edge closes a cycle; break it by promoting to None.
        }
        visited[idx] = 2;
        ordered.push(OrderedNotionItem {
            id: item.id.clone(),
            kind: item.kind.clone(),
            parent_source_key: effective_parent_key,
            title: item.title.clone(),
        });
    }

    for idx in 0..items.len() {
        if visited[idx] == 0 {
            visit(idx, &items, &index_by_id, &mut visited, &mut ordered);
        }
    }
    ordered
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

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
            let file = File::create(&zip_path).unwrap();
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
}
