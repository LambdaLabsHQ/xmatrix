///|
test "normalize_notion_id, seeds, posix path, and extract_notion_id_from_url" {
  assert_eq(
    @notion.normalize_notion_id("1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d"),
    Some("1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"),
  )
  assert_eq(
    @notion.normalize_notion_id("  1A2B3C4D-5E6F-7A8B-9C0D-1E2F3A4B5C6D  "),
    Some("1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"),
  )
  assert_eq(@notion.normalize_notion_id("not-a-uuid"), None)
  assert_eq(@notion.normalize_notion_id("1234"), None)
  assert_eq(@notion.normalize_notion_id("111111111111111111111111111111112"), None)
  assert_eq(
    @notion.notion_migrated_page_seed("s1", "k1"),
    "xmatrix-notion-migration:s1:k1",
  )
  assert_eq(
    @notion.notion_migration_space_seed("u1", "ik1"),
    "xmatrix-notion-space:u1:ik1",
  )
  assert_eq(@notion.normalize_notion_posix_path("a\\b/./c/../d"), "a/b/d")
  assert_eq(@notion.normalize_notion_posix_path(""), "")

  let hex32 = "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d"
  let uuid = "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"
  for host in [
    "notion.so",
    "www.notion.so",
    "notion.site",
    "www.notion.site",
    "team.notion.site",
    "app.notion.com",
    "www.app.notion.com",
  ] {
    assert_eq(
      @notion.extract_notion_id_from_url("https://" + host + "/Spec-" + hex32 + "?pvs=4#top"),
      Some(uuid),
    )
  }
  assert_eq(
    @notion.extract_notion_id_from_url("http://user:pw@notion.so:8080/Page-" + hex32),
    Some(uuid),
  )
  for bad_url in [
    "",
    "ftp://notion.so/" + hex32,
    "https:notion.so/" + hex32,
    "https:///" + hex32,
    "https://bad\u{007F}host/" + hex32,
    "https://user@/" + hex32,
    "https://notion.so:abc/" + hex32,
    "https://:8080/" + hex32,
    "https://notion.so",
    "https://notion.so?p=1",
    "https://notion.so#frag",
    "https://notion.so/pricing",
    "https://.notion.site/" + hex32,
    "https://a..notion.site/" + hex32,
    "https://a!b.notion.site/" + hex32,
    "https://example.com/Spec-" + hex32,
  ] {
    assert_eq(@notion.extract_notion_id_from_url(bad_url), None)
  }
}

///|
test "strip_notion_id_suffix and safe_notion_page_title edge cases" {
  let s1 = @notion.strip_notion_id_suffix(
    "Product Roadmap_1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d",
  )
  assert_eq(s1.title, "Product Roadmap")
  assert_eq(s1.notionId, Some("1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"))

  let s2 = @notion.strip_notion_id_suffix("1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d")
  assert_eq(s2.title, "Untitled")
  assert_eq(s2.notionId, Some("1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"))

  let s3 = @notion.strip_notion_id_suffix("1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d")
  assert_eq(s3.title, "Untitled")
  assert_eq(s3.notionId, Some("1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"))

  let s4 = @notion.strip_notion_id_suffix("NotHexSuffix-1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6z")
  assert_eq(s4.notionId, None)
  assert_eq(s4.title, "NotHexSuffix-1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6z")

  let s5 = @notion.strip_notion_id_suffix("   ")
  assert_eq(s5.title, "Untitled")
  assert_eq(s5.notionId, None)

  assert_eq(@notion.safe_notion_page_title(None, ""), "Untitled")
  assert_eq(@notion.safe_notion_page_title(Some("Hi"), "Fallback"), "Hi")
  assert_eq(
    @notion.safe_notion_page_title(
      Some("  ![logo](a.png)   Launch ![b](c.png)  Plan ![empty]() ![unclosed "),
      "Untitled",
    ),
    "Launch Plan ![empty]() ![unclosed",
  )
  assert_eq(
    @notion.safe_notion_page_title(Some("![only](img.png)"), "Fallback"),
    "Fallback",
  )
  assert_eq(
    @notion.safe_notion_page_title(Some("![bad]noparen ![bad2](unclosed"), "Fallback"),
    "![bad]noparen ![bad2](unclosed",
  )
  let long_ascii = "a".repeat(220)
  assert_eq(@notion.safe_notion_page_title(Some(long_ascii), "U").length(), 200)
  let long_emoji = "🚀".repeat(205)
  assert_eq(@notion.safe_notion_page_title(Some(long_emoji), "U").length(), 400)
}

///|
test "plan_notion_migration_tree_sync handles cycles, orphans, wrapper root, and depth clamping" {
  let plan = @notion.plan_notion_migration_tree_sync(
    FixedArray::from_array([
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "   ",
        parentSourceKey: None,
        title: "EmptySkipped",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "child",
        parentSourceKey: Some("root"),
        title: "Child",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "grandchild",
        parentSourceKey: Some("child"),
        title: "GrandChild",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "root",
        parentSourceKey: Some("missing-parent"),
        title: "Root",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "root",
        parentSourceKey: None,
        title: "DuplicateSkipped",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "self-p",
        parentSourceKey: Some("self-p"),
        title: "SelfParent",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "blank-p",
        parentSourceKey: Some("   "),
        title: "BlankParent",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "cyc-a",
        parentSourceKey: Some("cyc-b"),
        title: "Cycle A",
        sourceKind: None,
      },
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "cyc-b",
        parentSourceKey: Some("cyc-a"),
        title: "Cycle B",
        sourceKind: None,
      },
    ]),
    4997,
    5000,
    61,
    64,
    Some("Notion Import ÀØĀĲĹŊŸŹΑΣЁАＡ"),
    None,
  )
  assert_eq(plan.remainingBudget, 3)
  assert_eq(plan.exceedsPageLimit, true)
  assert_eq(plan.cyclesBroken, 1)
  assert_true(plan.depthClampedCount >= 1)
  assert_true(plan.nodes[0].sourceKey.has_prefix("notion-root:notion import"))

  let plan2 = @notion.plan_notion_migration_tree_sync(
    FixedArray::from_array([
      @notion.MbtMigrationTreeNodeInput::{
        sourceKey: "n1",
        parentSourceKey: None,
        title: "N1",
        sourceKind: Some("page"),
      },
    ]),
    -5,
    0,
    -1,
    2,
    Some("   "),
    Some("   "),
  )
  assert_eq(plan2.remainingBudget, 0)
  assert_eq(plan2.exceedsPageLimit, true)
  assert_eq(plan2.nodes.length(), 1)
  assert_eq(plan2.nodes[0].depth, 1)
}

///|
test "parse_csv_rows and csv_to_markdown_table full branches" {
  let empty_tbl = @notion.csv_to_markdown_table("", FixedArray::from_array([]), 10)
  assert_eq(empty_tbl.markdown, "_(Empty database)_")
  assert_eq(empty_tbl.rowCount, 0)

  let rows = @notion.parse_csv_rows(
    "\u{FEFF},Status,Notes\r\n\r\nShip Migration,Done,\"Line 1\r\nLine \"\"2\"\"\"\nShortRow\nLastRow,Open,ok",
  )
  assert_eq(rows.length(), 4)
  assert_eq(rows[1][2], "Line 1\r\nLine \"2\"")

  let tbl = @notion.csv_to_markdown_table(
    ",Pattern,Extra\n\"Ship Migration\",\"foo\\|bar|baz\nline2\"\nRowTwo,val,x\nRowThree,val,y\n",
    FixedArray::from_array([
      @notion.MbtKeyValue::{ key: "ship migration", value: "page-123" },
    ]),
    2,
  )
  assert_true(tbl.markdown.contains("| Column 1 | Pattern | Extra |"))
  assert_true(tbl.markdown.contains("| page:page-123 | foo\\\\\\|bar\\|baz<br>line2 |  |"))
  assert_true(tbl.markdown.contains("| RowTwo | val | x |"))
  assert_eq(tbl.truncated, true)
  assert_eq(tbl.rowCount, 3)
  assert_true(tbl.markdown.contains("_Showing 2 of 3 rows._"))

  let tbl_neg = @notion.csv_to_markdown_table("A\n1\n", FixedArray::from_array([]), -5)
  assert_eq(tbl_neg.truncated, true)
}

///|
test "clean_notion_export_markdown and rewrite_notion_markdown_links_core full branches" {
  let dirty = "\u{FEFF}<details>  <summary>More</summary>\r\nHello\r\n</details>\r\n\r\n\r\n\r\n<details>\n<summary>InlineSum</summary>\nBody\n</details>\n<details>not-summary\n<summary>unclosed\n<aside>\nCallout line\n\nSecond line\n</aside>\n```md\n<aside>\nKeep raw\n</aside>\n```\n~~~txt\nraw tilde\n~~~"
  let cleaned = @notion.clean_notion_export_markdown(dirty)
  assert_true(cleaned.contains("**More**\n\nHello"))
  assert_true(cleaned.contains("**InlineSum**\n\nBody"))
  assert_true(cleaned.contains("> Callout line\n>\n> Second line"))
  assert_true(cleaned.contains("<aside>\nKeep raw\n</aside>"))
  assert_true(!(cleaned.contains("\n\n\n")))

  let target_id = "bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbbb"
  let by_id_page = "dddddddd-dddd-5ddd-8ddd-dddddddddddd"
  let md_links = [
    "See [Spec](<Spec%2011111111111111111111111111111111.md#plan_é-1>)",
    "and [Spec](Spec%2011111111111111111111111111111111.md \"Spec Title\")",
    "and [Custom Label](Spec%2011111111111111111111111111111111.md#bad!anchor)",
    "and [](Spec%2011111111111111111111111111111111.md)",
    "and [MovedDb](other/Tasks%2022222222222222222222222222222222_all.csv#sec)",
    "and [MovedMd](other/Doc%2022222222222222222222222222222222.markdown)",
    "and [NotionUrl](https://www.notion.so/Doc-22222222222222222222222222222222#intro)",
    "and [UnmappedNotion](https://www.notion.so/Doc-99999999999999999999999999999999)",
    "and [Ext](https://example.com/foo)",
    "and [Frag](#top) [Mail](mailto:a@b.com) [Xm](xmatrix:page-media/1)",
    "and [UTF8](%C3%A9/%E2%82%AC/%F0%9F%9A%80.png) [BadPct](%ZZ/%C3%20/%E0%80%80/%ED%A0%80/%F0%80%80%80/%FF.png)",
    "and ![](img/a.png) and ![dup](img/a.png)",
    "and [outer [inner](img/b.png)] [no-paren] [empty]() [unclosed(abc",
    "and ``code `[skip](a.md)` `` and `unclosed [still](img/c.png)",
    "```\n[fenced](Spec%2011111111111111111111111111111111.md)\n```",
  ].join("\n")

  let rw = @notion.rewrite_notion_markdown_links_core(
    md_links,
    "Engineering/Overview.md",
    FixedArray::from_array([
      @notion.MbtKeyValue::{
        key: "engineering/spec 11111111111111111111111111111111.md",
        value: target_id,
      },
    ]),
    FixedArray::from_array([
      @notion.MbtKeyValue::{
        key: "22222222-2222-2222-2222-222222222222",
        value: by_id_page,
      },
    ]),
    FixedArray::from_array([
      @notion.MbtKeyValue::{ key: target_id, value: "Spec" },
      @notion.MbtKeyValue::{ key: by_id_page, value: "Tasks" },
    ]),
  )
  assert_eq(rw.rewrittenLinks, 7)
  assert_true(rw.markdown.contains("page:" + target_id + "#plan_é-1"))
  assert_true(rw.markdown.contains("Custom Label (page:" + target_id + ")"))
  assert_true(rw.markdown.contains("MovedDb (page:" + by_id_page + "#sec)"))
  assert_true(rw.markdown.contains("NotionUrl (page:" + by_id_page + "#intro)"))
  assert_true(rw.markdown.contains("[fenced](Spec%2011111111111111111111111111111111.md)"))

  // Root-level current_path (base_dir == "")
  let rw_root = @notion.rewrite_notion_markdown_links_core(
    "![pic](pic.png)",
    "Root.md",
    FixedArray::from_array([]),
    FixedArray::from_array([]),
    FixedArray::from_array([]),
  )
  assert_eq(rw_root.referencedAssets[0], "pic.png")
}

///|
test "parse_notion_export_entries hierarchy, folders, database_row, and strip_leading_h1" {
  let parsed = @notion.parse_notion_export_entries(
    FixedArray::from_array([
      @notion.MbtExportFileEntry::{ path: "", text: Some("ignored") },
      @notion.MbtExportFileEntry::{ path: "__MACOSX/._foo.md", text: Some("ignored") },
      @notion.MbtExportFileEntry::{ path: "Acme Team 99999999999999999999999999999999/.DS_Store", text: None },
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Engineering 11111111111111111111111111111111.md",
        text: Some("# Engineering\n\nIntro body"),
      },
      // CSV sharing folder_owned with Engineering .md page (attaches table to page!)
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Engineering 11111111111111111111111111111111.csv",
        text: Some("ColA,ColB\n1,2\n"),
      },
      // Standalone CSV database with _all.csv seen first, then .csv, plus a database_row child .md!
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Engineering 11111111111111111111111111111111/Tasks 22222222222222222222222222222222_all.csv",
        text: Some("Name,Status\nRow1,Open\n"),
      },
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Engineering 11111111111111111111111111111111/Tasks 22222222222222222222222222222222.csv",
        text: Some("Name\nRow1\n"),
      },
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Engineering 11111111111111111111111111111111/Tasks 22222222222222222222222222222222/Row1 33333333333333333333333333333333.markdown",
        text: Some("# TitleOnly"),
      },
      // Duplicate Notion ID collision + synthesized intermediate folders + strip_leading_h1 edge cases + case-only sort
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Dept/Sub/dup 33333333333333333333333333333333.md",
        text: Some("#   \nBody after blank h1"),
      },
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Dept/Sub/A.md",
        text: Some("#   "),
      },
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/Dept/Sub/a.md",
        text: Some("No h1 here"),
      },
      // Binary/None text entries
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/img/logo.png",
        text: None,
      },
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/binary.md",
        text: None,
      },
      @notion.MbtExportFileEntry::{
        path: "Acme Team 99999999999999999999999999999999/binary.csv",
        text: None,
      },
    ]),
    "Default Workspace",
  )
  assert_eq(parsed.workspaceName, "Acme Team")
  assert_eq(parsed.assetPaths.length(), 3)
  let mut saw_db_row = false
  let mut saw_folder = false
  for p in parsed.pages {
    if p.sourceKind == "database_row" {
      saw_db_row = true
    }
    if p.sourceKind == "folder" {
      saw_folder = true
    }
  }
  assert_true(saw_db_row)
  assert_true(saw_folder)

  // Non-nested single root file
  let flat = @notion.parse_notion_export_entries(
    FixedArray::from_array([
      @notion.MbtExportFileEntry::{ path: "RootDoc.md", text: Some("#\nBody") },
    ]),
    "WS",
  )
  assert_eq(flat.workspaceName, "WS")
  assert_eq(flat.pages.length(), 1)
}

///|
test "notion_api object titles, rich text, properties, and databases" {
  let id_map : FixedArray[@notion.MbtKeyValue] = FixedArray::from_array([
    @notion.MbtKeyValue::{
      key: "44444444-4444-4444-4444-444444444444",
      value: "cccccccc-cccc-5ccc-8ccc-cccccccccccc",
    },
  ])

  // notion_object_title_json
  assert_eq(@notion.notion_object_title_json("{bad"), "Untitled")
  assert_eq(@notion.notion_object_title_json("[]"), "Untitled")
  assert_eq(
    @notion.notion_object_title_json(
      "{\"object\":\"database\",\"title\":[{\"plain_text\":\"Sprint DB\"}]}",
    ),
    "Sprint DB",
  )
  assert_eq(
    @notion.notion_object_title_json("{\"object\":\"database\",\"title\":[]}"),
    "Untitled Database",
  )
  assert_eq(
    @notion.notion_object_title_json(
      "{\"properties\":{\"Other\":{\"type\":\"number\"},\"Name\":{\"type\":\"title\",\"title\":[{\"text\":{\"content\":\"Page From Prop\"}}]}}}",
    ),
    "Page From Prop",
  )
  assert_eq(
    @notion.notion_object_title_json(
      "{\"object\":\"page\",\"title\":[{\"plain_text\":\"Direct Title\"}]}",
    ),
    "Direct Title",
  )

  // notion_rich_text_plain_json & notion_rich_text_to_markdown_json
  assert_eq(@notion.notion_rich_text_plain_json("{}"), "")
  assert_eq(@notion.notion_rich_text_to_markdown_json("{}", id_map), "")
  let rt_md = @notion.notion_rich_text_to_markdown_json(
    "[" +
    "{\"type\":\"mention\",\"mention\":{\"type\":\"page\",\"page\":{\"id\":\"44444444-4444-4444-4444-444444444444\"}}}," +
    "{\"plain_text\":\" \"}," +
    "{\"type\":\"mention\",\"mention\":{\"type\":\"database\",\"database\":{\"id\":\"55555555-5555-5555-5555-555555555555\"}},\"plain_text\":\"UnmappedDB\",\"href\":\"https://notion.so/db\"}," +
    "{\"type\":\"mention\",\"mention\":{\"type\":\"page\",\"page\":{\"id\":\"bad\"}},\"plain_text\":\"\",\"href\":\"https://notion.so/u\"}," +
    "{\"type\":\"mention\",\"mention\":{\"type\":\"user\"},\"plain_text\":\"@Ada\"}," +
    "{\"type\":\"mention\",\"mention\":{\"type\":\"date\",\"date\":{\"start\":\"2026-01-01\",\"end\":\"2026-01-05\"}}}," +
    "{\"type\":\"mention\",\"mention\":{\"type\":\"date\",\"date\":{\"start\":\"2026-02-01\"}}}," +
    "{\"type\":\"mention\",\"mention\":{\"type\":\"date\",\"date\":{}},\"plain_text\":\"@Today\"}," +
    "{\"type\":\"equation\",\"equation\":{\"expression\":\"x^2\"}}," +
    "{\"type\":\"equation\",\"equation\":{},\"plain_text\":\"y^2\"}," +
    "{\"type\":\"equation\",\"equation\":{}}," +
    "{}," +
    "{\"plain_text\":\"   \"}," +
    "{\"plain_text\":\" `tick` \",\"annotations\":{\"code\":true}}," +
    "{\"plain_text\":\"code\",\"annotations\":{\"code\":true}}," +
    "{\"text\":{\"content\":\" all \",\"link\":{\"url\":\"https://example.com\"}},\"annotations\":{\"bold\":true,\"italic\":true,\"strikethrough\":true}}," +
    "{\"plain_text\":\"MappedLink\",\"href\":\"https://www.notion.so/Page-44444444444444444444444444444444\"}," +
    "{\"plain_text\":\"UnmappedLink\",\"href\":\"https://www.notion.so/Page-66666666666666666666666666666666\"}" +
    "]",
    id_map,
  )
  assert_true(rt_md.contains("page:cccccccc-cccc-5ccc-8ccc-cccccccccccc"))
  assert_true(rt_md.contains("[UnmappedDB](https://notion.so/db)"))
  assert_true(rt_md.contains("[https://notion.so/u](https://notion.so/u)"))
  assert_true(rt_md.contains("@Ada"))
  assert_true(rt_md.contains("2026-01-01 \u{2192} 2026-01-05"))
  assert_true(rt_md.contains("2026-02-01"))
  assert_true(rt_md.contains("@Today"))
  assert_true(rt_md.contains("`x^2`"))
  assert_true(rt_md.contains("`y^2`"))
  assert_true(rt_md.contains("`` `tick` ``"))
  assert_true(rt_md.contains("`code`"))
  assert_true(rt_md.contains("[~~***all***~~](https://example.com)"))
  assert_true(rt_md.contains("MappedLink (page:cccccccc-cccc-5ccc-8ccc-cccccccccccc)"))
  assert_true(rt_md.contains("[UnmappedLink](https://www.notion.so/Page-66666666666666666666666666666666)"))

  // format_notion_property_value_json across all property types
  let prop_cases : Array[(String, String)] = [
    ("{\"type\":\"title\",\"title\":[{\"plain_text\":\" T \"}]}", "T"),
    ("{\"type\":\"rich_text\",\"rich_text\":[{\"plain_text\":\"R\",\"annotations\":{\"italic\":true}}]}", "*R*"),
    ("{\"type\":\"number\",\"number\":42}", "42"),
    ("{\"type\":\"number\",\"number\":null}", ""),
    ("{\"type\":\"select\",\"select\":{\"name\":\"P0\"}}", "P0"),
    ("{\"type\":\"status\",\"status\":{\"name\":\"Done\"}}", "Done"),
    ("{\"type\":\"multi_select\",\"multi_select\":[{\"name\":\"A\"},{},{\"name\":\"B\"}]}", "A, B"),
    ("{\"type\":\"multi_select\",\"multi_select\":null}", ""),
    ("{\"type\":\"date\",\"date\":{\"start\":\"2026-01-01\",\"end\":\"2026-01-02\"}}", "2026-01-01 \u{2192} 2026-01-02"),
    ("{\"type\":\"date\",\"date\":{\"start\":\"2026-01-01\"}}", "2026-01-01"),
    ("{\"type\":\"checkbox\",\"checkbox\":true}", "Yes"),
    ("{\"type\":\"checkbox\",\"checkbox\":false}", "No"),
    ("{\"type\":\"url\",\"url\":\"https://xmatrix.page\"}", "[https://xmatrix.page](https://xmatrix.page)"),
    ("{\"type\":\"url\",\"url\":null}", ""),
    ("{\"type\":\"email\",\"email\":\"a@b.com\"}", "a@b.com"),
    ("{\"type\":\"phone_number\",\"phone_number\":\"+123\"}", "+123"),
    ("{\"type\":\"people\",\"people\":[{\"name\":\"Ada\"},{\"id\":\"u-2\"},{}]}", "Ada, u-2"),
    ("{\"type\":\"people\",\"people\":null}", ""),
    ("{\"type\":\"relation\",\"relation\":[{\"id\":\"44444444-4444-4444-4444-444444444444\"},{\"id\":\"55555555-5555-5555-5555-555555555555\"},{\"id\":\"bad\"}]}", "page:cccccccc-cccc-5ccc-8ccc-cccccccccccc, 55555555-5555-5555-5555-555555555555"),
    ("{\"type\":\"relation\",\"relation\":null}", ""),
    ("{\"type\":\"files\",\"files\":[{\"name\":\"doc.pdf\",\"external\":{\"url\":\"https://a/doc.pdf\"}},{\"file\":{\"url\":\"https://a/f\"}},{\"name\":\"nourl\"}]}", "[doc.pdf](https://a/doc.pdf), [file](https://a/f), nourl"),
    ("{\"type\":\"files\",\"files\":null}", ""),
    ("{\"type\":\"created_time\",\"created_time\":\"2026-01-01T00:00:00Z\"}", "2026-01-01T00:00:00Z"),
    ("{\"type\":\"last_edited_time\",\"last_edited_time\":\"2026-01-02T00:00:00Z\"}", "2026-01-02T00:00:00Z"),
    ("{\"type\":\"created_by\",\"created_by\":{\"name\":\"Ada\"}}", "Ada"),
    ("{\"type\":\"last_edited_by\",\"last_edited_by\":{\"name\":\"Bob\"}}", "Bob"),
    ("{\"type\":\"unique_id\",\"unique_id\":{\"prefix\":\"TASK\",\"number\":42}}", "TASK-42"),
    ("{\"type\":\"unique_id\",\"unique_id\":{\"number\":7}}", "7"),
    ("{\"type\":\"formula\",\"formula\":{\"type\":\"string\",\"string\":\"ok\"}}", "ok"),
    ("{\"type\":\"formula\",\"formula\":{\"type\":\"number\",\"number\":9}}", "9"),
    ("{\"type\":\"formula\",\"formula\":{\"type\":\"boolean\",\"boolean\":true}}", "Yes"),
    ("{\"type\":\"formula\",\"formula\":{\"type\":\"boolean\",\"boolean\":false}}", "No"),
    ("{\"type\":\"formula\",\"formula\":{\"type\":\"date\",\"date\":{\"start\":\"2026-03-01\"}}}", "2026-03-01"),
    ("{\"type\":\"formula\",\"formula\":{\"type\":\"other\"}}", ""),
    ("{\"type\":\"rollup\",\"rollup\":{\"type\":\"number\",\"number\":12}}", "12"),
    ("{\"type\":\"rollup\",\"rollup\":{\"type\":\"date\",\"date\":{\"start\":\"2026-04-01\"}}}", "2026-04-01"),
    ("{\"type\":\"rollup\",\"rollup\":{\"type\":\"array\",\"array\":[{\"type\":\"number\",\"number\":1},{\"type\":\"url\",\"url\":null},{\"type\":\"select\",\"select\":{\"name\":\"X\"}}]}}", "1, X"),
    ("{\"type\":\"rollup\",\"rollup\":{\"type\":\"array\",\"array\":null}}", ""),
    ("{\"type\":\"rollup\",\"rollup\":{\"type\":\"other\"}}", ""),
    ("{\"type\":\"unknown_prop\"}", ""),
  ]
  for pair in prop_cases {
    assert_eq(@notion.format_notion_property_value_json(pair.0, id_map), pair.1)
  }

  // notion_page_properties_to_markdown_json
  let props_md = @notion.notion_page_properties_to_markdown_json(
    "{\"properties\":{\"Name\":{\"type\":\"title\",\"title\":[{\"plain_text\":\"Row\"}]},\"Empty\":{\"type\":\"url\",\"url\":null},\"Done\":{\"type\":\"checkbox\",\"checkbox\":true}}}",
    id_map,
  )
  assert_eq(props_md, "- **Done**: Yes")

  // notion_database_to_markdown_json: empty rows + description, non-title schema fallback, mapped & unmapped rows
  let empty_db = @notion.notion_database_to_markdown_json(
    "{\"description\":[{\"plain_text\":\"Team tasks\"}],\"properties\":{}}",
    "{}",
    id_map,
  )
  assert_eq(empty_db, "Team tasks\n\n_(No rows in this database)_")

  let db_no_title = @notion.notion_database_to_markdown_json(
    "{\"properties\":{\"Status\":{\"type\":\"status\"},\"Notes\":{\"type\":\"rich_text\"}}}",
    "[{\"id\":\"unmapped\",\"properties\":{\"Status\":{\"type\":\"status\",\"status\":{\"name\":\"Open\"}},\"Notes\":{\"type\":\"rich_text\",\"rich_text\":[{\"plain_text\":\"hi\"}]}}}]",
    id_map,
  )
  assert_true(db_no_title.contains("| Open | hi |"))

  let db_md = @notion.notion_database_to_markdown_json(
    "{\"object\":\"database\",\"properties\":{\"Status\":{\"type\":\"status\"},\"Name\":{\"type\":\"title\"}}}",
    "[{\"id\":\"44444444-4444-4444-4444-444444444444\",\"properties\":{\"Name\":{\"type\":\"title\",\"title\":[{\"plain_text\":\"Sub\"}]},\"Status\":{\"type\":\"status\",\"status\":{\"name\":\"Active\"}}}}]",
    id_map,
  )
  assert_true(db_md.contains("| Name | Status |"))
  assert_true(db_md.contains("| page:cccccccc-cccc-5ccc-8ccc-cccccccccccc | Active |"))
}

///|
test "notion_blocks_to_markdown_json covers all block types, media urls, and nested trees" {
  let id_map : FixedArray[@notion.MbtKeyValue] = FixedArray::from_array([
    @notion.MbtKeyValue::{
      key: "44444444-4444-4444-4444-444444444444",
      value: "cccccccc-cccc-5ccc-8ccc-cccccccccccc",
    },
  ])
  assert_eq(@notion.notion_blocks_to_markdown_json("{}", "p", id_map).markdown, "")

  let blocks = "[" +
    "{\"archived\":true,\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"skip1\"}]}}," +
    "{\"in_trash\":true,\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"skip2\"}]}}," +
    "{\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"Para 1\"}]},\"children\":[{\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"Child Para\"}]}}]}," +
    "{\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[]}}," +
    "{\"type\":\"heading_1\",\"heading_1\":{\"rich_text\":[{\"plain_text\":\"H1\"}]}}," +
    "{\"type\":\"heading_2\",\"heading_2\":{\"rich_text\":[{\"plain_text\":\"H2\"}]}}," +
    "{\"type\":\"heading_3\",\"heading_3\":{\"rich_text\":[]}}," +
    "{\"type\":\"bulleted_list_item\",\"bulleted_list_item\":{\"rich_text\":[{\"plain_text\":\"B1\"}]},\"children\":[{\"type\":\"bulleted_list_item\",\"bulleted_list_item\":{\"rich_text\":[{\"plain_text\":\"B1.1\"}]}}]}," +
    "{\"type\":\"numbered_list_item\",\"numbered_list_item\":{\"rich_text\":[{\"plain_text\":\"N1\"}]}}," +
    "{\"type\":\"numbered_list_item\",\"numbered_list_item\":{\"rich_text\":[{\"plain_text\":\"N2\"}]},\"children\":[{\"type\":\"numbered_list_item\",\"numbered_list_item\":{\"rich_text\":[{\"plain_text\":\"N2.1\"}]}}]}," +
    "{\"type\":\"to_do\",\"to_do\":{\"checked\":true,\"rich_text\":[{\"plain_text\":\"Done\"}]},\"children\":[{\"type\":\"to_do\",\"to_do\":{\"checked\":false,\"rich_text\":[{\"plain_text\":\"SubTodo\"}]}}]}," +
    "{\"type\":\"toggle\",\"toggle\":{\"rich_text\":[]},\"children\":[{\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"Inside toggle\"}]}}]}," +
    "{\"type\":\"quote\",\"quote\":{\"rich_text\":[{\"plain_text\":\"Q1\\nQ2\"}]},\"children\":[{\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"QChild\"}]}}]}," +
    "{\"type\":\"callout\",\"callout\":{\"icon\":{\"type\":\"emoji\",\"emoji\":\"💡\"},\"rich_text\":[{\"plain_text\":\"Idea\"}]}}," +
    "{\"type\":\"callout\",\"callout\":{\"icon\":{\"type\":\"external\"},\"rich_text\":[{\"plain_text\":\"NoEmoji\"}]}}," +
    "{\"type\":\"code\",\"code\":{\"language\":\"Plain Text\",\"rich_text\":[{\"plain_text\":\"txt\"}],\"caption\":[{\"plain_text\":\"cap\"}]}}," +
    "{\"type\":\"code\",\"code\":{\"language\":\"rust\",\"rich_text\":[{\"plain_text\":\"fn main() {}\"}]}}," +
    "{\"type\":\"equation\",\"equation\":{\"expression\":\"E=mc^2\"}}," +
    "{\"type\":\"equation\",\"equation\":{\"expression\":\"\"}}," +
    "{\"type\":\"divider\",\"divider\":{}}," +
    "{\"type\":\"table\",\"table\":{},\"children\":[{\"type\":\"other\"},{\"type\":\"table_row\",\"table_row\":{\"cells\":[[{\"plain_text\":\"C1\"}],[{\"plain_text\":\"C2\"}]]}},{\"type\":\"table_row\",\"table_row\":{\"cells\":[[{\"plain_text\":\"Only1\"}]]}},{\"type\":\"table_row\",\"table_row\":{}}]}," +
    "{\"type\":\"table\",\"table\":{}}," +
    "{\"type\":\"column_list\",\"column_list\":{},\"children\":[{\"type\":\"column\",\"column\":{},\"children\":[{\"type\":\"synced_block\",\"synced_block\":{},\"children\":[{\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"ColSync\"}]}}]}]}]}," +
    "{\"id\":\"44444444-4444-4444-4444-444444444444\",\"type\":\"child_page\",\"child_page\":{\"title\":\"Sub Page\"}}," +
    "{\"id\":\"55555555-5555-5555-5555-555555555555\",\"type\":\"child_database\",\"child_database\":{\"title\":\"\"}}," +
    "{\"id\":\"bad\",\"type\":\"child_page\",\"child_page\":{\"title\":\"BadIdPage\"}}," +
    "{\"type\":\"link_to_page\",\"link_to_page\":{\"page_id\":\"44444444-4444-4444-4444-444444444444\"}}," +
    "{\"type\":\"link_to_page\",\"link_to_page\":{\"database_id\":\"55555555-5555-5555-5555-555555555555\"}}," +
    "{\"type\":\"link_to_page\",\"link_to_page\":{\"database_id\":\"bad\"}}," +
    "{\"type\":\"bookmark\",\"bookmark\":{\"url\":\"https://xmatrix.page\",\"caption\":[{\"plain_text\":\"Site\"}]}}," +
    "{\"type\":\"embed\",\"embed\":{\"url\":\"https://xmatrix.page/embed\"}}," +
    "{\"type\":\"link_preview\",\"link_preview\":{\"url\":\"\"}}," +
    "{\"type\":\"image\",\"image\":{\"type\":\"external\",\"external\":{\"url\":\"https://cdn.example.com/a/My%20Img.png?x=1#f\"},\"caption\":[{\"plain_text\":\"pic\"}]}}," +
    "{\"type\":\"video\",\"video\":{\"type\":\"file\",\"name\":\"clip.mp4\",\"file\":{\"url\":\"https://cdn.example.com/v.mp4\"}}}," +
    "{\"type\":\"file\",\"file\":{\"type\":\"external\",\"external\":{\"url\":\"https://cdn.example.com?q=1\"}}}," +
    "{\"type\":\"pdf\",\"pdf\":{\"type\":\"external\",\"external\":{\"url\":\"1bad://x\"}}}," +
    "{\"type\":\"audio\",\"audio\":{\"type\":\"external\",\"external\":{\"url\":\"ht!tp://x\"}}}," +
    "{\"type\":\"image\",\"image\":{\"type\":\"external\",\"external\":{\"url\":\"relative/no-scheme.png\"}}}," +
    "{\"type\":\"image\",\"image\":{\"type\":\"external\",\"external\":{\"url\":\"data:image/png;base64,AAA\"}}}," +
    "{\"type\":\"image\",\"image\":{\"type\":\"external\",\"external\":{\"url\":\"https:///empty-auth\"}}}," +
    "{\"type\":\"image\",\"image\":{\"type\":\"external\",\"external\":{\"url\":\"https://bad\\u007Fauth/a.png\"}}}," +
    "{\"type\":\"image\",\"image\":{\"type\":\"external\",\"external\":{\"url\":\"   \"}}}," +
    "{\"type\":\"image\",\"image\":{\"type\":\"other\"}}," +
    "{\"type\":\"table_of_contents\",\"table_of_contents\":{}}," +
    "{\"type\":\"breadcrumb\",\"breadcrumb\":{}}," +
    "{\"type\":\"custom_unknown\",\"custom_unknown\":{\"rich_text\":[{\"plain_text\":\"Fallback block\"}]},\"children\":[{\"type\":\"paragraph\",\"paragraph\":{\"rich_text\":[{\"plain_text\":\"Fallback child\"}]}}]}" +
    "]"

  let res = @notion.notion_blocks_to_markdown_json(
    blocks,
    "11111111-1111-1111-1111-111111111111",
    id_map,
  )
  assert_true(!(res.markdown.contains("skip1")))
  assert_true(res.markdown.contains("## H1"))
  assert_true(res.markdown.contains("### H2"))
  assert_true(res.markdown.contains("#### Untitled"))
  assert_true(res.markdown.contains("1. N1\n2. N2\n  1. N2.1"))
  assert_true(res.markdown.contains("- [x] Done\n  - [ ] SubTodo"))
  assert_true(res.markdown.contains("**Details**"))
  assert_true(res.markdown.contains("> 💡 Idea"))
  assert_true(res.markdown.contains("_cap_"))
  assert_true(res.markdown.contains("```math\nE=mc^2\n```"))
  assert_true(res.markdown.contains("| C1 | C2 |"))
  assert_true(res.markdown.contains("ColSync"))
  assert_true(res.markdown.contains("- page:cccccccc-cccc-5ccc-8ccc-cccccccccccc"))
  assert_true(res.markdown.contains("- Database"))
  assert_true(res.markdown.contains("[Site](https://xmatrix.page)"))
  assert_true(res.markdown.contains("Fallback block"))
  assert_eq(res.discoveredChildren.length(), 2)
  assert_eq(res.mediaRefs.length(), 9)
  assert_eq(res.mediaRefs[0].filename, "My Img.png")
  assert_eq(res.mediaRefs[1].filename, "clip.mp4")
  assert_eq(res.mediaRefs[2].filename, "file")
}
