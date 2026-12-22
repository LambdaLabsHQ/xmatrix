#export_name("notionObjectTitleJson")
pub fn notion__notion_object_title_json(obj_json : String) -> String { @notion.notion_object_title_json(obj_json) }
#export_name("notionRichTextPlainJson")
pub fn notion__notion_rich_text_plain_json(items_json : String) -> String { @notion.notion_rich_text_plain_json(items_json) }
#export_name("notionRichTextToMarkdownJson")
pub fn notion__notion_rich_text_to_markdown_json(items_json : String, notion_id_entries : FixedArray[@notion.MbtKeyValue]) -> String { @notion.notion_rich_text_to_markdown_json(items_json, notion_id_entries) }
#export_name("formatNotionPropertyValueJson")
pub fn notion__format_notion_property_value_json(prop_json : String, notion_id_entries : FixedArray[@notion.MbtKeyValue]) -> String { @notion.format_notion_property_value_json(prop_json, notion_id_entries) }
#export_name("notionPagePropertiesToMarkdownJson")
pub fn notion__notion_page_properties_to_markdown_json(page_json : String, notion_id_entries : FixedArray[@notion.MbtKeyValue]) -> String { @notion.notion_page_properties_to_markdown_json(page_json, notion_id_entries) }
#export_name("notionDatabaseToMarkdownJson")
pub fn notion__notion_database_to_markdown_json(database_json : String, rows_json : String, notion_id_entries : FixedArray[@notion.MbtKeyValue]) -> String { @notion.notion_database_to_markdown_json(database_json, rows_json, notion_id_entries) }
#export_name("notionBlocksToMarkdownJson")
pub fn notion__notion_blocks_to_markdown_json(blocks_json : String, parent_notion_id : String, notion_id_entries : FixedArray[@notion.MbtKeyValue]) -> @notion.MbtBlocksRenderResult { @notion.notion_blocks_to_markdown_json(blocks_json, parent_notion_id, notion_id_entries) }
#export_name("normalizeNotionId")
pub fn notion__normalize_notion_id(raw : String) -> String? { @notion.normalize_notion_id(raw) }
#export_name("extractNotionIdFromUrl")
pub fn notion__extract_notion_id_from_url(url : String) -> String? { @notion.extract_notion_id_from_url(url) }
#export_name("notionMigratedPageSeed")
pub fn notion__notion_migrated_page_seed(space_id : String, source_key : String) -> String { @notion.notion_migrated_page_seed(space_id, source_key) }
#export_name("notionMigrationSpaceSeed")
pub fn notion__notion_migration_space_seed(owner_user_id : String, import_key : String) -> String { @notion.notion_migration_space_seed(owner_user_id, import_key) }
#export_name("stripNotionIdSuffix")
pub fn notion__strip_notion_id_suffix(raw_segment : String) -> @notion.MbtNotionIdSuffix { @notion.strip_notion_id_suffix(raw_segment) }
#export_name("safeNotionPageTitle")
pub fn notion__safe_notion_page_title(title : String?, fallback : String) -> String { @notion.safe_notion_page_title(title, fallback) }
#export_name("planNotionMigrationTreeSync")
pub fn notion__plan_notion_migration_tree_sync(items : FixedArray[@notion.MbtMigrationTreeNodeInput], existing_page_count : Int32, max_pages : Int32, parent_depth : Int32, max_depth : Int32, wrap_in_root_title : String?, wrap_source_key : String?) -> @notion.MbtMigrationTreePlan { @notion.plan_notion_migration_tree_sync(items, existing_page_count, max_pages, parent_depth, max_depth, wrap_in_root_title, wrap_source_key) }
#export_name("parseCsvRows")
pub fn notion__parse_csv_rows(input : String) -> FixedArray[FixedArray[String]] { @notion.parse_csv_rows(input) }
#export_name("csvToMarkdownTable")
pub fn notion__csv_to_markdown_table(csv : String, row_page_ids : FixedArray[@notion.MbtKeyValue], max_rows : Int32) -> @notion.MbtCsvTableResult { @notion.csv_to_markdown_table(csv, row_page_ids, max_rows) }
#export_name("cleanNotionExportMarkdown")
pub fn notion__clean_notion_export_markdown(markdown : String) -> String { @notion.clean_notion_export_markdown(markdown) }
#export_name("normalizeNotionPosixPath")
pub fn notion__normalize_notion_posix_path(path : String) -> String { @notion.normalize_notion_posix_path(path) }
#export_name("rewriteNotionMarkdownLinksCore")
pub fn notion__rewrite_notion_markdown_links_core(markdown : String, current_path : String, export_path_entries : FixedArray[@notion.MbtKeyValue], notion_id_entries : FixedArray[@notion.MbtKeyValue], title_by_page_id_entries : FixedArray[@notion.MbtKeyValue]) -> @notion.MbtLinkRewriteResult { @notion.rewrite_notion_markdown_links_core(markdown, current_path, export_path_entries, notion_id_entries, title_by_page_id_entries) }
#export_name("parseNotionExportEntries")
pub fn notion__parse_notion_export_entries(entries : FixedArray[@notion.MbtExportFileEntry], default_workspace_name : String) -> @notion.MbtParsedNotionExport { @notion.parse_notion_export_entries(entries, default_workspace_name) }
