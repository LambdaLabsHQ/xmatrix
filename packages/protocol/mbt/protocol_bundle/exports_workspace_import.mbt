#export_name("extractFrontmatterTitle")
pub fn workspace_import__extract_frontmatter_title(yaml : String) -> String? { @workspace_import.extract_frontmatter_title(yaml) }
#export_name("extractFirstMarkdownH1")
pub fn workspace_import__extract_first_markdown_h1(markdown : String) -> @workspace_import.MbtMarkdownH1Result? { @workspace_import.extract_first_markdown_h1(markdown) }
#export_name("htmlToMarkdown")
pub fn workspace_import__html_to_markdown(html : String) -> String { @workspace_import.html_to_markdown(html) }
#export_name("parseObsidianExportMbt")
pub fn workspace_import__parse_obsidian_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_obsidian_export_mbt(files, default_workspace_name) }
#export_name("parseEvernoteExportMbt")
pub fn workspace_import__parse_evernote_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_evernote_export_mbt(files, default_workspace_name) }
#export_name("parseDocxXmlToMarkdownMbt")
pub fn workspace_import__parse_docx_xml_to_markdown_mbt(document_xml : String, rels_xml : String, media_prefix : String, page_dir : String, media_paths : FixedArray[String]) -> String { @workspace_import.parse_docx_xml_to_markdown_mbt(document_xml, rels_xml, media_prefix, page_dir, media_paths) }
#export_name("parseGenericDocsExportMbt")
pub fn workspace_import__parse_generic_docs_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_generic_docs_export_mbt(files, default_workspace_name) }
#export_name("parseT3ExportMbt")
pub fn workspace_import__parse_t3_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_t3_export_mbt(files, default_workspace_name) }
#export_name("parseOrcaExportMbt")
pub fn workspace_import__parse_orca_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_orca_export_mbt(files, default_workspace_name) }
#export_name("parseSlackExportMbt")
pub fn workspace_import__parse_slack_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_slack_export_mbt(files, default_workspace_name) }
#export_name("parseRaftExportMbt")
pub fn workspace_import__parse_raft_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_raft_export_mbt(files, default_workspace_name) }
#export_name("parseMulticaExportMbt")
pub fn workspace_import__parse_multica_export_mbt(files : FixedArray[@workspace_import.MbtWorkspaceImportRawFile], default_workspace_name : String) -> @workspace_import.MbtWorkspaceImportResult { @workspace_import.parse_multica_export_mbt(files, default_workspace_name) }
