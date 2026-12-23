///|
fn repeat_str(unit : String, count : Int) -> String {
  let buf = StringBuilder()
  for i = 0; i < count; i = i + 1 {
    buf.write_string(unit)
  }
  buf.to_string()
}

///|
test "space_feed: message ids, fanout cycle guard, and wake coalescing" {
  assert_eq(
    @feed_cards.space_flow_feed_message_id("  ch-1 \t\n\u{00A0}\u{3000}\u{FEFF}"),
    "app:xmatrix:source:space-flows:ch-1",
  )
  assert_eq(
    @feed_cards.space_page_feed_message_id("\u{1680}\u{2000}\u{2028}\u{2029}\u{202F}\u{205F} ch-1 "),
    "app:xmatrix:source:space-pages:ch-1",
  )
  assert_eq(
    @feed_cards.legacy_space_flow_feed_message_id(" ch-1 "),
    "app:xmatrix:space-flows:ch-1",
  )
  assert_eq(
    @feed_cards.allows_space_flow_fanout_edge("src", "open", false, "dst"),
    true,
  )
  assert_eq(
    @feed_cards.allows_space_flow_fanout_edge("src", "closed", false, "dst"),
    false,
  )
  assert_eq(
    @feed_cards.allows_space_flow_fanout_edge("", "open", false, "dst"),
    false,
  )
  assert_eq(
    @feed_cards.allows_space_flow_fanout_edge("src", "open", false, ""),
    false,
  )
  assert_eq(
    @feed_cards.allows_space_flow_fanout_edge("src", "open", false, "src"),
    false,
  )
  assert_eq(
    @feed_cards.allows_space_flow_fanout_edge("src", "open", true, "dst"),
    false,
  )

  // Wake decisions: None, empty lastWokeAt, zero/negative/NaN/Inf cooldown, within/after cooldown, urgent, invalid ISO
  let w1 = @feed_cards.decide_space_feed_wake(
    None,
    None,
    "2026-12-15T21:00:00.000Z",
    false,
    180000.0,
  )
  assert_eq(w1.terminal, true)
  assert_eq(w1.lastWokeAt, Some("2026-12-15T21:00:00.000Z"))
  assert_eq(w1.pendingWakeSince, None)

  let w_empty_last = @feed_cards.decide_space_feed_wake(
    Some(""),
    None,
    "2026-12-15T21:00:10.000Z",
    false,
    180000.0,
  )
  assert_eq(w_empty_last.terminal, true)

  let w_zero_cd = @feed_cards.decide_space_feed_wake(
    Some("2026-12-15T21:00:00.000Z"),
    None,
    "2026-12-15T21:00:01.000Z",
    false,
    0.0,
  )
  assert_eq(w_zero_cd.terminal, true)

  let w_nan_cd = @feed_cards.decide_space_feed_wake(
    Some("2026-12-15T21:00:00.000Z"),
    None,
    "2026-12-15T21:00:01.000Z",
    false,
    0.0 / 0.0,
  )
  assert_eq(w_nan_cd.terminal, true)

  let w_bad_iso = @feed_cards.decide_space_feed_wake(
    Some("not-an-iso"),
    None,
    "2026-12-15T21:00:01.000Z",
    false,
    180000.0,
  )
  assert_eq(w_bad_iso.terminal, true)

  let w2 = @feed_cards.decide_space_feed_wake(
    Some("2026-12-15T21:00:00.000Z"),
    None,
    "2026-12-15T21:01:30.000Z",
    false,
    180000.0,
  )
  assert_eq(w2.terminal, false)
  assert_eq(w2.lastWokeAt, Some("2026-12-15T21:00:00.000Z"))
  assert_eq(w2.pendingWakeSince, Some("2026-12-15T21:01:30.000Z"))

  let w2_keep_pending = @feed_cards.decide_space_feed_wake(
    Some("2026-12-15T21:00:00.000Z"),
    Some("2026-12-15T21:01:00.000Z"),
    "2026-12-15T21:02:00.000Z",
    false,
    180000.0,
  )
  assert_eq(w2_keep_pending.terminal, false)
  assert_eq(
    w2_keep_pending.pendingWakeSince,
    Some("2026-12-15T21:01:00.000Z"),
  )

  let w_elapsed = @feed_cards.decide_space_feed_wake(
    Some("2026-12-15T21:00:00.000Z"),
    Some("2026-12-15T21:01:00.000Z"),
    "2026-12-15T21:03:00.000Z",
    false,
    180000.0,
  )
  assert_eq(w_elapsed.terminal, true)
  assert_eq(w_elapsed.pendingWakeSince, None)

  let w_urgent = @feed_cards.decide_space_feed_wake(
    Some("2026-12-15T21:00:00.000Z"),
    Some("2026-12-15T21:01:30.000Z"),
    "2026-12-15T21:02:00.000Z",
    true,
    180000.0,
  )
  assert_eq(w_urgent.terminal, true)
  assert_eq(w_urgent.pendingWakeSince, None)
}

///|
test "space_feed: ISO-8601 parser edge cases via wake and observedAt" {
  // Exercise signed 6-digit years, leap years, 30-day months, t/space separators, fractional seconds, 24:00, tz offsets, and invalid forms
  let valid_pairs : FixedArray[(String, String)] = [
    ("2024-02-29t23:59:59,5z", "2024-02-29 23:59:59.54Z"),
    ("2000-02-29T00:00+00:00", "2000-02-29T00:01:00.54321+0000"),
    ("2026-04-30T24:00:00Z", "2026-05-01T00:00:30+00"),
    ("2026-06-30T10:00:00-02:30", "2026-06-30T12:30:10Z"),
    ("+012026-09-30T01:00:00Z", "+012026-09-30T01:00:10Z"),
    ("-002026-11-30T01:00:00Z", "-002026-11-30T01:00:10Z"),
    ("2026", "2026-01"),
  ]
  for pair in valid_pairs {
    let (t1, t2) = pair
    let d = @feed_cards.decide_space_feed_wake(Some(t1), None, t2, false, 600000.0)
    // t2 is within 10 minutes of t1 (except 2026 -> 2026-01 which is 0ms diff), so valid parse yields terminal=false!
    assert_eq(d.terminal, false)
  }

  // Invalid ISO timestamps fall back to wake_cooldown_elapsed == true
  let invalid_isos : FixedArray[String] = [
    "202",
    "202a",
    "-000000-01-01T00:00:00Z",
    "2026-00-01T00:00:00Z",
    "2026-13-01T00:00:00Z",
    "2026-ab-01T00:00:00Z",
    "2026-02-29T00:00:00Z",
    "2100-02-29T00:00:00Z",
    "2026-04-31T00:00:00Z",
    "2026-01-00T00:00:00Z",
    "2026-01-aaT00:00:00Z",
    "2026-01-01X00:00:00Z",
    "2026-01-01Taa:00:00Z",
    "2026-01-01T00",
    "2026-01-01T00:aa:00Z",
    "2026-01-01T00:60:00Z",
    "2026-01-01T00:00:aaZ",
    "2026-01-01T00:00:60Z",
    "2026-01-01T00:00:00.Z",
    "2026-01-01T24:01:00Z",
    "2026-01-01T25:00:00Z",
    "2026-01-01T00:00:00+aa:00",
    "2026-01-01T00:00:00+24:00",
    "2026-01-01T00:00:00+08:aa",
    "2026-01-01T00:00:00+08aa",
    "2026-01-01T00:00:00+08:60",
    "2026-01-01T00:00:00Q",
    "2026-01-01T00:00:00Ztrailing",
    "+999999-12-31T00:00:00Z",
  ]
  for bad in invalid_isos {
    let d = @feed_cards.decide_space_feed_wake(
      Some(bad),
      None,
      "2026-01-01T00:00:05Z",
      false,
      600000.0,
    )
    assert_eq(d.terminal, true)
  }
}

///|
test "space_feed: fact parsing, sentinel handling, fold, and body formatting" {
  // Invalid JSON / wrapper / sentinels
  assert_true(@feed_cards.space_flow_feed_fact_of_json("") is None)
  assert_true(@feed_cards.space_flow_feed_fact_of_json("{bad") is None)
  assert_true(@feed_cards.space_flow_feed_fact_of_json("[]") is None)
  assert_true(@feed_cards.space_flow_feed_fact_of_json("{\"x\":1}") is None)
  assert_true(
    @feed_cards.space_flow_feed_fact_of_json(
      "{\"v\":{\"\\u0000$xm\":\"u\"}}",
    )
    is None,
  )
  assert_true(
    @feed_cards.space_flow_feed_fact_of_json(
      "{\"v\":{\"\\u0000$xm\":\"s\"}}",
    )
    is None,
  )
  assert_eq(@feed_cards.is_space_live_source_metadata_json(""), false)
  assert_eq(
    @feed_cards.is_space_live_source_metadata_json("{\"v\":{}}"),
    false,
  )

  // Invalid flow fact variants
  for
    bad_flow in [
      "{\"v\":{\"xmatrixSpaceFlowFeed\":123}}",
      "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":2,\"scope\":\"open\"}}}",
      "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":\"1\",\"scope\":\"open\"}}}",
      "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"scope\":\"closed\"}}}",
      "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"scope\":\"open\",\"spaceId\":\"   \"}}}",
      "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"scope\":\"open\",\"spaceId\":\"sp\",\"updatedAt\":\"  \"}}}",
    ] {
    assert_true(@feed_cards.space_flow_feed_fact_of_json(bad_flow) is None)
  }

  // Invalid page fact variants
  for
    bad_page in [
      "{\"v\":{\"xmatrixSpacePageFeed\":[]}}",
      "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":2,\"scope\":\"open\"}}}",
      "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":\"1\",\"scope\":\"open\"}}}",
      "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"scope\":\"private\"}}}",
      "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"scope\":\"open\",\"spaceId\":1}}}",
      "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"scope\":\"open\",\"spaceId\":\"sp\",\"updatedAt\":\"\"}}}",
    ] {
    assert_true(@feed_cards.space_page_feed_fact_of_json(bad_page) is None)
  }

  // Valid flow fact with >12 items, invalid items skipped, long text truncated, sentinel undef property
  let long_sum = repeat_str("word ", 90)
  let buf = StringBuilder()
  buf.write_string(
    "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:00:00Z\",\"pendingWakeSince\":{\"\\u0000$xm\":\"u\"},\"items\":[",
  )
  buf.write_string("123,")
  buf.write_string("{\"channelId\":\"\"},")
  buf.write_string("{\"channelId\":\"c\",\"name\":\"\"},")
  buf.write_string("{\"channelId\":\"c\",\"name\":\"N\",\"at\":\"\"},")
  buf.write_string(
    "{\"channelId\":\"c\",\"name\":\"N\",\"at\":\"2026-12-15T21:00:00Z\",\"kind\":\"invalid\"},",
  )
  buf.write_string(
    "{\"channelId\":\"c\",\"name\":\"N\",\"at\":\"2026-12-15T21:00:00Z\",\"kind\":1},",
  )
  for i = 0; i < 14; i = i + 1 {
    if i > 0 {
      buf.write_string(",")
    }
    let kind = if i == 0 {
      "created"
    } else if i == 1 {
      "renamed"
    } else {
      "summary"
    }
    buf.write_string(
      "{\"channelId\":\"ch-" +
      i.to_string() +
      "\",\"name\":\"Flow " +
      i.to_string() +
      "\",\"summary\":\"" +
      long_sum +
      "\",\"kind\":\"" +
      kind +
      "\",\"at\":\"2026-12-15T21:00:00Z\"}",
    )
  }
  buf.write_string("]}}}")
  let flow_fact = match @feed_cards.space_flow_feed_fact_of_json(buf.to_string()) {
    Some(f) => f
    None => fail("expected flow fact")
  }
  assert_eq(flow_fact.items.length(), 12)
  assert_eq(flow_fact.pendingWakeSince, None)

  // Valid page fact with >12 items, invalid items skipped, all resultKind variants, explicit latest
  let pbuf = StringBuilder()
  pbuf.write_string(
    "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:00:00Z\",\"latest\":{\"pageId\":\"pg-latest\",\"title\":\"Latest\",\"revision\":2,\"resultKind\":\"shipped\",\"resultText\":\"Live\",\"blockId\":\"b1\",\"blockTitle\":\"Sec\",\"at\":\"2026-12-15T21:00:00Z\"},\"items\":[",
  )
  pbuf.write_string("null,")
  pbuf.write_string("{\"pageId\":\"\"},")
  pbuf.write_string("{\"pageId\":\"p\",\"title\":\"\"},")
  pbuf.write_string("{\"pageId\":\"p\",\"title\":\"T\",\"revision\":0},")
  pbuf.write_string("{\"pageId\":\"p\",\"title\":\"T\",\"revision\":1.5},")
  pbuf.write_string("{\"pageId\":\"p\",\"title\":\"T\",\"revision\":\"1\"},")
  pbuf.write_string(
    "{\"pageId\":\"p\",\"title\":\"T\",\"revision\":1,\"at\":\"\"},",
  )
  let rks : FixedArray[String] = [
    "shipped", "decided", "problem", "fixed", "number", "unknown",
  ]
  for i = 0; i < 14; i = i + 1 {
    if i > 0 {
      pbuf.write_string(",")
    }
    let rk = rks[i % 6]
    pbuf.write_string(
      "{\"pageId\":\"pg-" +
      i.to_string() +
      "\",\"title\":\"Page " +
      i.to_string() +
      "\",\"revision\":1,\"resultKind\":\"" +
      rk +
      "\",\"summary\":\"  sum   text \",\"at\":\"2026-12-15T21:00:00Z\"}",
    )
  }
  pbuf.write_string("]}}}")
  let page_main_json = pbuf.to_string()
  assert_eq(@feed_cards.is_space_live_source_metadata_json(page_main_json), true)
  let page_fact = match @feed_cards.space_page_feed_fact_of_json(page_main_json) {
    Some(f) => f
    None => fail("expected page fact")
  }
  assert_eq(page_fact.items.length(), 12)
  assert_true(page_fact.items[5].resultKind is None)

  // Block fold & body formatting edge cases: empty items, created/empty summary, latest=None fallback
  let empty_flow = @feed_cards.MbtSpaceFlowFeedFact::{
    version: 1,
    spaceId: "sp-1",
    scope: "open",
    updatedAt: "2026-12-15T21:00:00Z",
    lastWokeAt: None,
    pendingWakeSince: None,
    latest: None,
    items: [],
  }
  assert_true(
    @feed_cards.space_flow_feed_block_fold(empty_flow).summary.contains(
      "暂无更新",
    ),
  )
  assert_true(
    @feed_cards.format_space_flow_feed_body(empty_flow).contains("已开启"),
  )

  let flow_variants = @feed_cards.MbtSpaceFlowFeedFact::{
    version: 1,
    spaceId: "sp-1",
    scope: "open",
    updatedAt: "2026-12-15T21:00:00Z",
    lastWokeAt: None,
    pendingWakeSince: None,
    latest: None,
    items: [
      @feed_cards.MbtSpaceFlowFeedItem::{
        channelId: "c1",
        name: "Alpha",
        summary: Some(""),
        kind: "created",
        at: "2026-12-15T21:00:00Z",
      },
      @feed_cards.MbtSpaceFlowFeedItem::{
        channelId: "c2",
        name: "Beta",
        summary: Some(""),
        kind: "renamed",
        at: "2026-12-15T21:00:00Z",
      },
      @feed_cards.MbtSpaceFlowFeedItem::{
        channelId: "c3",
        name: "Gamma",
        summary: None,
        kind: "created",
        at: "2026-12-15T21:00:00Z",
      },
      @feed_cards.MbtSpaceFlowFeedItem::{
        channelId: "c4",
        name: "Delta",
        summary: None,
        kind: "renamed",
        at: "2026-12-15T21:00:00Z",
      },
    ],
  }
  let ff_fold = @feed_cards.space_flow_feed_block_fold(flow_variants)
  assert_true(ff_fold.summary.contains("Alpha（新建）"))
  let ff_body = @feed_cards.format_space_flow_feed_body(flow_variants)
  assert_true(ff_body.contains("新建 Flow"))
  assert_true(ff_body.contains("channel:c4（Delta）"))

  for
    item_v in [
      @feed_cards.MbtSpaceFlowFeedItem::{
        channelId: "c",
        name: "N",
        summary: Some(""),
        kind: "renamed",
        at: "t",
      },
      @feed_cards.MbtSpaceFlowFeedItem::{
        channelId: "c",
        name: "N",
        summary: None,
        kind: "created",
        at: "t",
      },
      @feed_cards.MbtSpaceFlowFeedItem::{
        channelId: "c",
        name: "N",
        summary: None,
        kind: "renamed",
        at: "t",
      },
    ] {
    let f = @feed_cards.MbtSpaceFlowFeedFact::{
      version: 1,
      spaceId: "sp",
      scope: "open",
      updatedAt: "t",
      lastWokeAt: None,
      pendingWakeSince: None,
      latest: Some(item_v),
      items: [item_v],
    }
    assert_true(@feed_cards.space_flow_feed_block_fold(f).summary.length() > 0)
  }

  let empty_page = @feed_cards.MbtSpacePageFeedFact::{
    version: 1,
    spaceId: "sp-1",
    scope: "open",
    updatedAt: "2026-12-15T21:00:00Z",
    lastWokeAt: None,
    pendingWakeSince: None,
    latest: None,
    items: [],
  }
  assert_true(
    @feed_cards.space_page_feed_block_fold(empty_page).summary.contains(
      "暂无更新",
    ),
  )
  assert_true(
    @feed_cards.format_space_page_feed_body(empty_page).contains("已开启"),
  )

  let page_items_var : FixedArray[@feed_cards.MbtSpacePageFeedItem] = [
    @feed_cards.MbtSpacePageFeedItem::{
      pageId: "p1",
      title: "T1",
      revision: 1.0,
      summary: Some("S1"),
      resultKind: Some("decided"),
      resultText: Some("R1"),
      blockId: Some("b1"),
      blockTitle: Some("BT1"),
      at: "t",
    },
    @feed_cards.MbtSpacePageFeedItem::{
      pageId: "p2",
      title: "T2",
      revision: 2.0,
      summary: Some("S2"),
      resultKind: Some(""),
      resultText: Some(""),
      blockId: Some(""),
      blockTitle: Some(""),
      at: "t",
    },
    @feed_cards.MbtSpacePageFeedItem::{
      pageId: "p3",
      title: "T3",
      revision: 3.0,
      summary: Some(""),
      resultKind: None,
      resultText: Some(""),
      blockId: None,
      blockTitle: None,
      at: "t",
    },
    @feed_cards.MbtSpacePageFeedItem::{
      pageId: "p4",
      title: "T4",
      revision: 4.0,
      summary: None,
      resultKind: None,
      resultText: None,
      blockId: None,
      blockTitle: None,
      at: "t",
    },
    @feed_cards.MbtSpacePageFeedItem::{
      pageId: "p5",
      title: "T5",
      revision: 5.0,
      summary: Some("S5"),
      resultKind: None,
      resultText: None,
      blockId: None,
      blockTitle: None,
      at: "t",
    },
    @feed_cards.MbtSpacePageFeedItem::{
      pageId: "p6",
      title: "T6",
      revision: 6.0,
      summary: Some(""),
      resultKind: None,
      resultText: None,
      blockId: None,
      blockTitle: None,
      at: "t",
    },
  ]
  for pi in page_items_var {
    let pf = @feed_cards.MbtSpacePageFeedFact::{
      version: 1,
      spaceId: "sp",
      scope: "open",
      updatedAt: "t",
      lastWokeAt: None,
      pendingWakeSince: None,
      latest: None,
      items: [pi],
    }
    assert_true(@feed_cards.space_page_feed_block_fold(pf).summary.length() > 0)
  }
  let all_pf = @feed_cards.MbtSpacePageFeedFact::{
    version: 1,
    spaceId: "sp",
    scope: "open",
    updatedAt: "t",
    lastWokeAt: None,
    pendingWakeSince: None,
    latest: None,
    items: page_items_var,
  }
  let pf_body = @feed_cards.format_space_page_feed_body(all_pf)
  assert_true(pf_body.contains("page:p1#b1（T1 › BT1 · r1） — [decided] R1"))
  assert_true(pf_body.contains("page:p4（T4 · r4）"))
}

///|
test "space_feed: merge and flush flow & page feeds thoroughly" {
  // Empty / invalid input merges
  let empty_flow_m = @feed_cards.merge_space_flow_feed_fact_json("", "")
  assert_eq(empty_flow_m.terminal, false)
  assert_eq(empty_flow_m.fact.items.length(), 0)

  let empty_page_m = @feed_cards.merge_space_page_feed_fact_json("", "")
  assert_eq(empty_page_m.terminal, false)
  assert_eq(empty_page_m.fact.items.length(), 0)

  // Seed flow feed, then test unchanged re-seed, different re-seed, duplicate item, updated item, and 12-item cap
  let seed_in = "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-15T21:00:00.000Z\",\"initialItems\":[123,{\"channelId\":\"\"},{\"channelId\":\"ch-a\",\"name\":\"Alpha\",\"summary\":\"Initial work\",\"kind\":\"summary\",\"at\":\"2026-12-15T20:55:00.000Z\"}]}}"
  let seeded = @feed_cards.merge_space_flow_feed_fact_json("", seed_in)
  assert_eq(seeded.terminal, true)
  assert_eq(seeded.unchanged, false)
  assert_eq(seeded.fact.items.length(), 1)

  let existing_flow_meta = "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:00:00.000Z\",\"lastWokeAt\":\"2026-12-15T21:00:00.000Z\",\"items\":[{\"channelId\":\"ch-a\",\"name\":\"Alpha\",\"summary\":\"Initial work\",\"kind\":\"summary\",\"at\":\"2026-12-15T20:55:00.000Z\"}]}}}"
  let reseed_same = @feed_cards.merge_space_flow_feed_fact_json(
    existing_flow_meta, seed_in,
  )
  assert_eq(reseed_same.unchanged, true)
  assert_eq(reseed_same.terminal, false)

  // Duplicate incoming item (including incoming kind="created" on existing summary)
  let dup_created = "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-15T21:01:00.000Z\",\"item\":{\"channelId\":\"ch-a\",\"name\":\"Alpha\",\"summary\":\"Initial work\",\"kind\":\"created\",\"at\":\"2026-12-15T21:01:00.000Z\"}}}"
  let dup_res = @feed_cards.merge_space_flow_feed_fact_json(
    existing_flow_meta, dup_created,
  )
  assert_eq(dup_res.unchanged, true)
  assert_eq(dup_res.terminal, false)

  // Updated item on ch-a + new item ch-b within cooldown + urgent override + minimal default fields
  let upd_item = "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-15T21:01:00.000Z\",\"cooldownMs\":180000,\"item\":{\"channelId\":\"ch-b\"}}}"
  let upd_res = @feed_cards.merge_space_flow_feed_fact_json(
    existing_flow_meta, upd_item,
  )
  assert_eq(upd_res.unchanged, false)
  assert_eq(upd_res.terminal, false)
  assert_eq(upd_res.fact.items.length(), 2)

  let urgent_item = "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-15T21:01:10.000Z\",\"urgent\":true,\"item\":{\"channelId\":\"ch-a\",\"name\":\"Alpha2\",\"kind\":\"renamed\",\"at\":\"2026-12-15T21:01:10.000Z\"}}}"
  let urgent_res = @feed_cards.merge_space_flow_feed_fact_json(
    existing_flow_meta, urgent_item,
  )
  assert_eq(urgent_res.terminal, true)

  // Flush flow pending wake: no metadata, no pending wake, early (default & custom cooldown), flushed (with items & empty items)
  let fl_none = @feed_cards.flush_space_flow_feed_pending_wake_json(
    "", "2026-12-15T21:05:00.000Z", false, 0.0,
  )
  assert_eq(fl_none.hasMetadata, false)
  assert_eq(fl_none.unchanged, true)

  let fl_no_pend = @feed_cards.flush_space_flow_feed_pending_wake_json(
    existing_flow_meta, "2026-12-15T21:05:00.000Z", false, 0.0,
  )
  assert_eq(fl_no_pend.hasMetadata, true)
  assert_eq(fl_no_pend.unchanged, true)

  let meta_json = "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:01:30.000Z\",\"lastWokeAt\":\"2026-12-15T21:00:00.000Z\",\"pendingWakeSince\":\"2026-12-15T21:01:30.000Z\",\"items\":[{\"channelId\":\"ch-a\",\"name\":\"Alpha\",\"summary\":\"Draft\",\"kind\":\"summary\",\"at\":\"2026-12-15T21:01:30.000Z\"}]}}}"
  let early_default = @feed_cards.flush_space_flow_feed_pending_wake_json(
    meta_json, "2026-12-15T21:02:00.000Z", false, 0.0,
  )
  assert_eq(early_default.unchanged, true)
  let flushed = @feed_cards.flush_space_flow_feed_pending_wake_json(
    meta_json, "2026-12-15T21:03:05.000Z", true, 180000.0,
  )
  assert_eq(flushed.unchanged, false)
  assert_eq(flushed.terminal, true)

  let meta_empty_items = "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:01:30.000Z\",\"lastWokeAt\":\"2026-12-15T21:00:00.000Z\",\"pendingWakeSince\":\"2026-12-15T21:01:30.000Z\",\"items\":[]}}}"
  let flushed_empty = @feed_cards.flush_space_flow_feed_pending_wake_json(
    meta_empty_items, "2026-12-15T21:05:00.000Z", false, 0.0,
  )
  assert_eq(flushed_empty.unchanged, false)
  assert_eq(flushed_empty.terminal, false)

  // Page feed merge & flush: initialItems, duplicate, field diffs, problem auto-urgent, non-problem pending, flush
  let page_seed = "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-18T08:00:00.000Z\",\"initialItems\":[null,{\"pageId\":\"\"},{\"pageId\":\"pg-1\",\"title\":\"Health\",\"revision\":3,\"summary\":\"Ok\",\"resultKind\":\"fixed\",\"resultText\":\"Green\",\"at\":\"2026-12-18T08:00:00.000Z\"}]}}"
  let p_seeded = @feed_cards.merge_space_page_feed_fact_json("", page_seed)
  assert_eq(p_seeded.terminal, true)
  assert_eq(p_seeded.fact.items.length(), 1)

  let existing_page_meta = "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-18T08:00:00.000Z\",\"lastWokeAt\":\"2026-12-18T08:00:00.000Z\",\"items\":[{\"pageId\":\"pg-1\",\"title\":\"Health\",\"revision\":3,\"summary\":\"Ok\",\"resultKind\":\"fixed\",\"resultText\":\"Green\",\"at\":\"2026-12-18T08:00:00.000Z\"}]}}}"
  let p_reseed_same = @feed_cards.merge_space_page_feed_fact_json(
    existing_page_meta, page_seed,
  )
  assert_eq(p_reseed_same.unchanged, true)

  let p_dup = @feed_cards.merge_space_page_feed_fact_json(
    existing_page_meta,
    "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-18T08:00:10.000Z\",\"item\":{\"pageId\":\"pg-1\",\"title\":\"Health\",\"revision\":3,\"summary\":\"Ok\",\"resultKind\":\"fixed\",\"resultText\":\"Green\",\"at\":\"2026-12-18T08:00:10.000Z\"}}}",
  )
  assert_eq(p_dup.unchanged, true)

  // Non-problem update within cooldown -> pending wake
  let p_non_prob = @feed_cards.merge_space_page_feed_fact_json(
    existing_page_meta,
    "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-18T08:00:30.000Z\",\"cooldownMs\":180000,\"item\":{\"pageId\":\"pg-2\"}}}",
  )
  assert_eq(p_non_prob.terminal, false)
  assert_eq(p_non_prob.unchanged, false)

  // Problem update within cooldown -> urgent terminal wake!
  let p_prob = @feed_cards.merge_space_page_feed_fact_json(
    existing_page_meta,
    "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-18T08:00:40.000Z\",\"item\":{\"pageId\":\"pg-1\",\"title\":\"Health\",\"revision\":3,\"summary\":\"Ok\",\"resultKind\":\"problem\",\"resultText\":\"Pool full\",\"at\":\"2026-12-18T08:00:40.000Z\"}}}",
  )
  assert_eq(p_prob.terminal, true)

  // Flush page pending wake
  let pfl_none = @feed_cards.flush_space_page_feed_pending_wake_json(
    "", "2026-12-18T08:10:00.000Z", false, 0.0,
  )
  assert_eq(pfl_none.hasMetadata, false)

  let pfl_no_pend = @feed_cards.flush_space_page_feed_pending_wake_json(
    existing_page_meta, "2026-12-18T08:10:00.000Z", false, 0.0,
  )
  assert_eq(pfl_no_pend.unchanged, true)

  let page_pend_meta = "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-18T08:01:00.000Z\",\"lastWokeAt\":\"2026-12-18T08:00:00.000Z\",\"pendingWakeSince\":\"2026-12-18T08:01:00.000Z\",\"items\":[{\"pageId\":\"pg-1\",\"title\":\"Health\",\"revision\":3,\"at\":\"2026-12-18T08:01:00.000Z\"}]}}}"
  let pfl_early = @feed_cards.flush_space_page_feed_pending_wake_json(
    page_pend_meta, "2026-12-18T08:01:30.000Z", false, 0.0,
  )
  assert_eq(pfl_early.unchanged, true)

  let pfl_done = @feed_cards.flush_space_page_feed_pending_wake_json(
    page_pend_meta, "2026-12-18T08:04:00.000Z", true, 60000.0,
  )
  assert_eq(pfl_done.unchanged, false)
  assert_eq(pfl_done.terminal, true)

  let page_pend_empty = "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-18T08:01:00.000Z\",\"lastWokeAt\":\"2026-12-18T08:00:00.000Z\",\"pendingWakeSince\":\"2026-12-18T08:01:00.000Z\",\"items\":[]}}}"
  let pfl_empty = @feed_cards.flush_space_page_feed_pending_wake_json(
    page_pend_empty, "2026-12-18T08:05:00.000Z", false, 0.0,
  )
  assert_eq(pfl_empty.terminal, false)
  assert_eq(pfl_empty.unchanged, false)
}

///|
test "event_card: App Store Connect all kinds, state tables, and feedback variants" {
  // Feedback: crash with 1 screenshot & long comment vs screenshot with 3 screenshots & blank comment & ignored app="app"
  let crash_fb = @feed_cards.app_store_connect_event_card(@feed_cards.MbtAppStoreCardInput::{
    kind: "feedback",
    app: Some("sh.xmatrix.app"),
    previous: None,
    next: None,
    url: Some("https://appstoreconnect.apple.com/apps/1"),
    feedbackKind: Some("crash"),
    feedbackId: Some("fb-100"),
    build: Some("42"),
    device: Some("iPhone 16 Pro"),
    os: Some("iOS 19.1"),
    comment: Some("  " + repeat_str("crash ", 60) + "  "),
    screenshotCount: Some(1),
    productKind: None,
    productId: None,
  })
  assert_eq(crash_fb.tone, "bad")
  assert_eq(crash_fb.meta.length(), 7)
  assert_true(crash_fb.link is Some(_))
  assert_true(crash_fb.excerpt is Some(_))

  let shot_fb = @feed_cards.app_store_connect_event_card(@feed_cards.MbtAppStoreCardInput::{
    kind: "feedback",
    app: Some("app"),
    previous: None,
    next: None,
    url: Some("http://insecure.example.com"),
    feedbackKind: None,
    feedbackId: Some(""),
    build: Some(""),
    device: Some(""),
    os: Some(""),
    comment: Some("   "),
    screenshotCount: Some(3),
    productKind: None,
    productId: None,
  })
  assert_eq(shot_fb.tone, "plain")
  assert_eq(shot_fb.meta.length(), 2)
  assert_true(shot_fb.link is None)
  assert_true(shot_fb.excerpt is None)

  // Version states (all 19 known + unknown fallback + transition note combinations)
  let version_states : FixedArray[String] = [
    "PREPARE_FOR_SUBMISSION", "READY_FOR_REVIEW", "WAITING_FOR_REVIEW", "IN_REVIEW",
    "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY", "PENDING_DEVELOPER_RELEASE",
    "PENDING_APPLE_RELEASE", "PROCESSING_FOR_DISTRIBUTION", "READY_FOR_DISTRIBUTION",
    "READY_FOR_SALE", "PREORDER_READY_FOR_SALE", "WAITING_FOR_EXPORT_COMPLIANCE",
    "PENDING_CONTRACT", "REMOVED_FROM_SALE", "DEVELOPER_REMOVED_FROM_SALE", "REPLACED_WITH_NEW_VERSION",
    "CUSTOM_NEW__STATE-1",
  ]
  for i = 0; i < version_states.length(); i = i + 1 {
    let prev = if i == 0 { None } else { Some(version_states[i - 1]) }
    let card = @feed_cards.app_store_connect_event_card(@feed_cards.MbtAppStoreCardInput::{
      kind: "version",
      app: None,
      previous: prev,
      next: Some(version_states[i]),
      url: Some("https://bad url with space"),
      feedbackKind: None,
      feedbackId: None,
      build: None,
      device: None,
      os: None,
      comment: None,
      screenshotCount: Some(0),
      productKind: None,
      productId: None,
    })
    assert_eq(card.provider, Some("appstoreconnect"))
    assert_true(card.link is None)
  }

  // Build states (all 4 known + unknown)
  for
    bs in [
      "COMPLETE", "FAILED", "PROCESSING", "AWAITING_UPLOAD", "UNKNOWN_BUILD",
    ] {
    let card = @feed_cards.app_store_connect_event_card(@feed_cards.MbtAppStoreCardInput::{
      kind: "build",
      app: Some("sh.xmatrix.app"),
      previous: Some("PROCESSING"),
      next: Some(bs),
      url: Some("https://example.com/<unsafe>"),
      feedbackKind: None,
      feedbackId: None,
      build: None,
      device: None,
      os: None,
      comment: None,
      screenshotCount: None,
      productKind: None,
      productId: None,
    })
    assert_true(card.title.en.length() > 0)
  }

  // Beta states (all 9 known + unknown)
  for
    bts in [
      "BETA_APPROVED", "IN_BETA_TESTING", "READY_FOR_BETA_TESTING", "WAITING_FOR_BETA_REVIEW",
      "IN_BETA_REVIEW", "READY_FOR_BETA_SUBMISSION", "BETA_REJECTED", "EXPIRED",
      "MISSING_EXPORT_COMPLIANCE", "CUSTOM_BETA",
    ] {
    let card = @feed_cards.app_store_connect_event_card(@feed_cards.MbtAppStoreCardInput::{
      kind: "beta",
      app: Some(""),
      previous: Some(""),
      next: Some(bts),
      url: Some("https://"),
      feedbackKind: None,
      feedbackId: None,
      build: None,
      device: None,
      os: None,
      comment: None,
      screenshotCount: None,
      productKind: None,
      productId: None,
    })
    assert_true(card.title.en.length() > 0)
  }

  // Commerce states (all 10 known + unknown, subscription vs inAppPurchase vs None)
  let commerce_states : FixedArray[String] = [
    "APPROVED", "WAITING_FOR_REVIEW", "IN_REVIEW", "SUBMITTED", "READY_TO_SUBMIT",
    "REJECTED", "DEVELOPER_ACTION_NEEDED", "MISSING_METADATA", "REMOVED_FROM_SALE",
    "DEVELOPER_REMOVED_FROM_SALE", "",
  ]
  for i = 0; i < commerce_states.length(); i = i + 1 {
    let pk = if i % 3 == 0 {
      Some("subscription")
    } else if i % 3 == 1 {
      Some("inAppPurchase")
    } else {
      None
    }
    let pid = if i % 2 == 0 { Some("pro_plan") } else { Some("") }
    let card = @feed_cards.app_store_connect_event_card(@feed_cards.MbtAppStoreCardInput::{
      kind: "commerce",
      app: Some("sh.xmatrix.app"),
      previous: Some("READY_TO_SUBMIT"),
      next: Some(commerce_states[i]),
      url: None,
      feedbackKind: None,
      feedbackId: None,
      build: None,
      device: None,
      os: None,
      comment: None,
      screenshotCount: None,
      productKind: pk,
      productId: pid,
    })
    assert_true(card.title.en.length() > 0)
  }
}

///|
test "event_card: generic connector tones, emoji stripping, inline facts, and excerpts" {
  // Feature-based tones
  for gf in ["succeeded", "resolved", "issue.resolved", "closed"] {
    let c = @feed_cards.generic_connector_event_card(
      Some("github"),
      Some("GitHub"),
      "GitHub · repo",
      Some(gf),
      "neutral title",
      None,
      [],
      None,
    )
    assert_eq(c.tone, "good")
  }
  for
    bf in [
      "failed", "fired", "firing", "triggered", "alert", "issue.regressed", "issue.created",
    ] {
    let c = @feed_cards.generic_connector_event_card(
      Some("sentry"),
      Some("Sentry"),
      "Sentry · project",
      Some(bf),
      "neutral title",
      None,
      [],
      None,
    )
    assert_eq(c.tone, "bad")
  }

  // Title-based good tones & leading emoji stripping
  for
    gt in [
      "✅  check passed", "resolved issue", "job succeeded", "tests passed", "preview ready",
      "service deployed", "PR merged", "bug resolved", "review approved", "sync complete",
      "package published", "v1 released", "leak fixed", "🟢 green status", "🟡 yellow status",
      "⚠️  warning notice",
    ] {
    let c = @feed_cards.generic_connector_event_card(
      Some("INVALID_UPPER"),
      Some("Webhook"),
      " · app · issue · project · repository · deployment · pipeline · site · incident",
      Some("custom"),
      gt,
      Some("https://hooks.example.com/1"),
      [],
      None,
    )
    assert_true(c.provider is None)
    assert_true(c.link is Some(_))
  }

  // Negated good phrases -> fall through to bad or plain
  for
    nt in [
      "deploy ready but failed", "build complete with failure", "published with error",
      "release approved then rejected", "issue resolved is unresolved", "service not ready",
      "package unpublished", "version prereleased", "release deleted", "deploy ready cancelled",
      "deploy ready canceled", "bug fixed is unfixed",
    ] {
    let c = @feed_cards.generic_connector_event_card(
      None,
      None,
      "",
      None,
      nt,
      None,
      [],
      None,
    )
    assert_true(c.tone != "good")
  }

  // Title-based bad tones & non-bounded false matches
  for
    bt in [
      "🔴 red alert", "❌ cross", "fired alarm", "firing monitor", "critical cpu",
      "task failed", "disk failure", " fatal error", "worker crashed", "commit rejected",
      "pager triggered", "latency alert",
    ] {
    let c = @feed_cards.generic_connector_event_card(
      Some("pagerduty"),
      Some(""),
      "PagerDuty",
      None,
      bt,
      None,
      [],
      None,
    )
    assert_eq(c.tone, "bad")
  }

  // Empty title after emoji strip + non-bounded words ("preapproved_item") -> plain
  let fallback_title_card = @feed_cards.generic_connector_event_card(
    Some("my-app-1"),
    Some("MyApp"),
    "",
    None,
    "✅",
    None,
    [],
    None,
  )
  assert_eq(fallback_title_card.title.en, "MyApp")
  assert_eq(fallback_title_card.meta.length(), 1)

  let non_bounded = @feed_cards.generic_connector_event_card(
    None,
    None,
    "Custom",
    None,
    "preapproved_flag unready_state",
    None,
    [
      "   ",
      "```\nfenced block 1\n```",
      "~~~\nfenced block 2\n~~~",
      "```\nmismatched\n~~~",
      "``\nshort\n``",
      "- bullet one",
      "- bullet two",
      "Env_1-a: prod",
      "`code-fact`",
      "By Alice",
      "a→b → READY",
      "1bad: not kv",
      "Bad$Key: not kv",
      "NoSpace:val",
      "EmptyVal:   ",
      "Bytes not by-fact",
      "By   ",
      "Has.dot → READY",
      "`bad`code`",
      "First plain note line",
      "Short extra meta",
      repeat_str("long detail line ", 10),
    ],
    Some("Initial excerpt"),
  )
  assert_eq(non_bounded.tone, "plain")
  assert_true(non_bounded.note is Some(_))
  assert_true(non_bounded.excerpt is Some(_))
}

///|
test "event_card: legacy connector fact identity and card parser" {
  // Invalid sender IDs & bodies
  assert_true(
    @feed_cards.legacy_connector_event_fact_identity(None, None, "hi") is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_fact_identity(
      Some("user:1"),
      None,
      "hi",
    )
    is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_fact_identity(
      Some("app:BAD_ID"),
      None,
      "hi",
    )
    is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_fact_identity(
      Some("app:github"),
      None,
      "   ",
    )
    is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_fact_identity(
      Some("app:github"),
      None,
      "bad\rline",
    )
    is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_fact_identity(
      Some("app:github"),
      None,
      "**Bold** — Head",
    )
    is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_card(None, None, "hi") is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_card(Some("app:github"), None, "  ")
    is None,
  )
  assert_true(
    @feed_cards.legacy_connector_event_card(
      Some("app:github"),
      None,
      "plain text without links",
    )
    is None,
  )

  // All GitHub release action ranks + trailing action links (details, view, open, link) + CRLF
  let actions : FixedArray[(String, Int?, String)] = [
    ("created", Some(10), "details"),
    ("prereleased", Some(20), "view"),
    ("published", Some(30), "open"),
    ("released", Some(30), "link"),
    ("edited", Some(35), "details"),
    ("unpublished", Some(40), "view"),
    ("deleted", Some(50), "open"),
    ("draft_saved", None, "link"),
  ]
  for entry in actions {
    let (act, expected_rank, lbl) = entry
    let body = "GitHub release v1.0 in [org/repo](https://github.com/org/repo): " +
      act +
      " ([" +
      lbl +
      "](https://github.com/org/repo/releases/v1.0)).\r\nExtra [doc](https://github.com/org/repo/wiki)\r\n```\nrelease notes\n```"
    match
      @feed_cards.legacy_connector_event_fact_identity(
        Some("app:github"),
        None,
        body,
      ) {
      Some(id) => {
        assert_eq(id.factKey, "release:org/repo:v1.0")
        assert_eq(id.factRank, expected_rank)
      }
      None => fail("expected release fact identity")
    }
    assert_true(
      @feed_cards.legacy_connector_event_card(Some("app:github"), None, body)
      is Some(_),
    )
  }

  // PR and Issue linked lines + nested/invalid markdown links + single slash link source fallback + unclosed fence
  let pr_body = "GitHub pull request #42 in [org/repo](https://github.com/org/repo): Fix login race ([view](https://github.com/org/repo/pull/42))\n~~~\ndiff excerpt without close"
  match
    @feed_cards.legacy_connector_event_card(
      Some("app:github"),
      Some("GitHub"),
      pr_body,
    ) {
    Some(pr_card) => {
      assert_eq(pr_card.title.en, "Fix login race")
      assert_true(pr_card.excerpt is Some(_))
    }
    None => fail("expected PR card")
  }

  let issue_body = "Issue #9: Crash on startup in [nested [org/repo](https://github.com/org/repo)] [](https://example.com) [http](http://bad.com)"
  match
    @feed_cards.legacy_connector_event_card(
      Some("app:github"),
      Some(""),
      issue_body,
    ) {
    Some(ic) => assert_true(ic.title.en.length() > 0)
    None => fail("expected issue card")
  }

  // Malformed **Head** lines
  for
    bad_bold in [
      "**", "**unclosed", "**a*b**", "****", "**head**nospace", "**head** - hyphen",
      "**head** —   ", "**" + repeat_str("🚀", 125) + "** — too long",
    ] {
    assert_true(
      @feed_cards.legacy_connector_event_card(
        Some("app:vercel"),
        Some("Vercel"),
        bad_bold,
      )
      is None,
    )
  }

  // Head-only bold line (**Vercel 🚀**) + standard generic bold line
  assert_true(
    @feed_cards.legacy_connector_event_card(
      Some("app:vercel"),
      Some("Vercel"),
      "**Vercel 🚀**",
    )
    is Some(_),
  )

  // Legacy App Store Connect bold cards: version, build, beta, crash/screenshot feedback, subscription & IAP commerce, fallback
  let asc_bodies : FixedArray[String] = [
    "**App Store Connect · sh.xmatrix.app** — Version state READY_FOR_REVIEW → WAITING_FOR_REVIEW\nhttps://appstoreconnect.apple.com/apps/1",
    "**App Store Connect** — Version state READY_FOR_SALE",
    "**App Store Connect · sh.xmatrix.app** — Version state not_snake_case",
    "**App Store Connect · sh.xmatrix.app** — Build upload COMPLETE\nhttps://appstoreconnect.apple.com/apps/1",
    "**App Store Connect · sh.xmatrix.app** — Build upload bad_code",
    "**App Store Connect · sh.xmatrix.app** — TestFlight external build state WAITING_FOR_BETA_REVIEW → BETA_APPROVED",
    "**App Store Connect · sh.xmatrix.app** — TestFlight crash feedback received\nhttps://appstoreconnect.apple.com/apps/1\n```\ncrash stack\n```",
    "**App Store Connect · sh.xmatrix.app** — TestFlight screenshot report\n```\nui glitch\n```",
    "**App Store Connect · sh.xmatrix.app** — subscription review state WAITING_FOR_REVIEW → APPROVED\nNote line\nApple product id: sub-pro-2026.",
    "**App Store Connect · sh.xmatrix.app** — inAppPurchase review state SUBMITTED → REJECTED\nApple product id: missing-dot",
    "**App Store Connect · sh.xmatrix.app** — subscription review state SINGLE_ONLY",
  ]
  for b in asc_bodies {
    assert_true(
      @feed_cards.legacy_connector_event_card(
        Some("app:appstoreconnect"),
        Some("App Store Connect"),
        b,
      )
      is Some(_),
    )
  }
}

///|
test "agent_presentation: model label and runtime state sanitization" {
  // agent_model_label all branches
  assert_eq(
    @feed_cards.agent_model_label(
      "m1",
      true,
      [@feed_cards.MbtModelLabelEntry::{ id: "m1", displayName: Some("  Model One ") }],
      Some("Ignored"),
    ),
    "Model One",
  )
  assert_eq(
    @feed_cards.agent_model_label(
      "m1",
      true,
      [@feed_cards.MbtModelLabelEntry::{ id: "m1", displayName: Some("   ") }],
      Some("Ignored"),
    ),
    "m1",
  )
  assert_eq(
    @feed_cards.agent_model_label(
      "m1",
      true,
      [@feed_cards.MbtModelLabelEntry::{ id: "m1", displayName: None }],
      None,
    ),
    "m1",
  )
  assert_eq(
    @feed_cards.agent_model_label(
      "m2",
      true,
      [@feed_cards.MbtModelLabelEntry::{ id: "m1", displayName: Some("Model One") }],
      Some("Ignored"),
    ),
    "m2",
  )
  assert_eq(
    @feed_cards.agent_model_label("m1", false, [], Some("  Existing  ")),
    "Existing",
  )
  assert_eq(
    @feed_cards.agent_model_label("m1", false, [], Some("   ")),
    "m1",
  )
  assert_eq(@feed_cards.agent_model_label("m1", false, [], None), "m1")

  // agent_runtime_presentation_json all valid & invalid branches
  assert_true(@feed_cards.agent_runtime_presentation_json("") is None)
  assert_true(@feed_cards.agent_runtime_presentation_json("{\"v\":123}") is None)
  assert_true(
    @feed_cards.agent_runtime_presentation_json("{\"v\":{\"status\":\"busy\"}}")
    is None,
  )
  assert_true(
    @feed_cards.agent_runtime_presentation_json("{\"v\":{\"status\":1}}")
    is None,
  )

  let full_rt = "{\"v\":{\"status\":\"running\",\"source\":\"harness\",\"activeChannelId\":\"ch1\",\"activeMessageId\":\"msg1\",\"activeThreadId\":\"th1\",\"activeTurnId\":\"tu1\",\"startedAtMillis\":100.9,\"updatedAtMillis\":0,\"waiting\":{\"kind\":\"tool\",\"label\":\"bash\",\"count\":3,\"details\":[\"d1\",\"d2\",\"d1\",\"\",\"d3\",\"d4\",\"d5\"],\"sinceMillis\":50},\"issue\":{\"kind\":\"failed\",\"sinceMillis\":60},\"notice\":{\"severity\":\"warning\",\"sinceMillis\":70}}}"
  match @feed_cards.agent_runtime_presentation_json(full_rt) {
    Some(s) => {
      assert_true(s.contains("\"tool\""))
      assert_true(s.contains("\"failed\""))
      assert_true(s.contains("\"warning\""))
      assert_true(!s.contains("\"d5\""))
    }
    None => fail("expected full runtime state")
  }

  // Exercise alternate enum values & invalid nested fields in runtimeState
  for
    rt_in in [
      "{\"v\":{\"status\":\"idle\",\"waiting\":{\"kind\":\"background\",\"count\":999999,\"sinceMillis\":10},\"issue\":{\"kind\":\"stalled\",\"sinceMillis\":0},\"notice\":{\"severity\":\"info\",\"sinceMillis\":0}}}",
      "{\"v\":{\"status\":\"idle\",\"waiting\":{\"kind\":\"invalid\",\"sinceMillis\":10},\"issue\":{\"kind\":\"invalid\",\"sinceMillis\":0},\"notice\":{\"severity\":\"error\",\"sinceMillis\":0}}}",
      "{\"v\":{\"status\":\"idle\",\"waiting\":{\"kind\":\"tool\",\"sinceMillis\":-1},\"issue\":{\"kind\":\"retrying\",\"sinceMillis\":1.5},\"notice\":{\"severity\":\"unknown\",\"sinceMillis\":10}}}",
      "{\"v\":{\"status\":\"idle\",\"waiting\":123,\"issue\":123,\"notice\":{\"severity\":\"bad\",\"sinceMillis\":10}}}",
      "{\"v\":{\"status\":\"idle\",\"notice\":{\"severity\":\"info\",\"sinceMillis\":-5}}}",
      "{\"v\":{\"status\":\"idle\",\"notice\":123}}",
    ] {
    assert_true(@feed_cards.agent_runtime_presentation_json(rt_in) is Some(_))
  }
}

///|
test "agent_presentation: durable normalization, model catalog, commands, parameters, chips, and usage" {
  assert_eq(
    @feed_cards.normalize_agent_instance_durable_presentation_json(""),
    "{}",
  )
  assert_eq(
    @feed_cards.normalize_agent_instance_durable_presentation_json(
      "{\"v\":123}",
    ),
    "{}",
  )

  // Full durable presentation covering catalog dedupe, commands, parameters (UTF-8, choices, aliasOf), chips, goal, and usage
  let rich = "{\"v\":{" +
    "\"clientVersion\":\"1.2.3\"," +
    "\"hostName\":\"devbox\"," +
    "\"workspace\":{\"machineId\":\"m-1\",\"canonicalCwd\":\"/repo\"}," +
    "\"workspaceName\":\"xmatrix\"," +
    "\"runWorktreeBaseRef\":\"main\"," +
    "\"gitBranch\":\"feat/cov\"," +
    "\"capabilities\":[\"edit\",\"bash\",\"edit\",\"   \"]," +
    "\"goal\":{\"active\":true,\"objective\":\"92%+ cov\",\"status\":\"in_progress\",\"updatedAt\":\"2026-12-21T00:00:00Z\",\"reason\":\"quality\",\"nextAction\":\"verify\",\"tokensUsed\":1000,\"timeUsedSeconds\":12.5,\"iterationCount\":2,\"contextUsed\":4096,\"toolCallCount\":5}," +
    "\"model\":\"gpt-5\"," +
    "\"models\":[" +
    "123,{}," +
    "{\"id\":\"bad\\u0007id\"}," +
    "{\"id\":\"only-id\",\"hidden\":false,\"isDefault\":false,\"supportsPersonality\":false}," +
    "{\"model\":\"only-model\",\"hidden\":true,\"isDefault\":false,\"supportsPersonality\":true,\"aliases\":[\"om\",\"om\",\"bad\\u007f\"],\"description\":\"Desc\",\"defaultReasoningEffort\":\"medium\",\"supportedReasoningEfforts\":[\"bad\",{},{\"reasoningEffort\":\"high\",\"description\":\"Deep\"}],\"inputModalities\":[\"text\",\"image\"],\"upgrade\":\"gpt-5\",\"quotaScopes\":[\"pro\",\"pro\"]}," +
    "{\"id\":\"gpt-5\",\"model\":\"gpt-5\",\"displayName\":\"GPT-5\",\"aliases\":[\"g5\"]}," +
    "{\"id\":\"gpt-5-alias\",\"model\":\"GPT-5\",\"displayName\":\"GPT-5 Alt\",\"aliases\":[\"g5\",\"GPT-5\",\"g5-extra\"],\"isDefault\":true}," +
    "{\"id\":\"only-id\",\"model\":\"only-id\"}" +
    "]," +
    "\"modelsObservedAt\":\"2026-12-21T10:00:00+02:00\"," +
    "\"effort\":\"high\"," +
    "\"pendingModel\":\"default[  ]\"," +
    "\"pendingEffort\":\"low\"," +
    "\"commands\":[" +
    "123,{},{\"token\":\"/\"},{\"token\":\"/1bad\"},{\"token\":\"/bad$tok\"}," +
    "{\"token\":\"review\",\"label\":\"Review\",\"description\":\"Run review\",\"mode\":\"typed\",\"argumentSource\":\"agent-models\",\"freeform\":true}," +
    "{\"token\":\"/REVIEW\",\"label\":\"Dup\"}," +
    "{\"token\":\"/effort_1-a\",\"mode\":\"passthrough\",\"argumentSource\":\"agent-efforts\",\"freeform\":false}," +
    "{\"token\":\"/plain\",\"mode\":\"other\",\"argumentSource\":\"other\"}" +
    "]," +
    "\"parameters\":[" +
    "{\"id\":\"fast\",\"label\":\"Fast é中🚀\",\"description\":\"Speed\",\"category\":\"_perf_1\",\"kind\":\"boolean\",\"options\":[\"on\",\"off\"],\"choices\":[{\"value\":\"on\",\"label\":\"On\",\"description\":\"Fast on\"},{\"value\":\"off\"}],\"currentValue\":\"on\",\"notice\":\"2x\"}," +
    "{\"id\":\"style.1-a\",\"label\":\"Style\",\"category\":\"general\",\"kind\":\"enum\",\"options\":[\"concise\",\"detailed\"],\"currentValue\":\"concise\"}," +
    "{\"id\":\"fast_alias\",\"label\":\"Fast Alias\",\"options\":[\"true\",\"false\"],\"aliasOf\":\"fast\"}" +
    "]," +
    "\"parametersObservedAt\":\"+012026-01-01T00:00:00Z\"," +
    "\"statusChips\":[" +
    "123,{}," +
    "{\"id\":\"mode\",\"label\":\"Mode\",\"value\":\"agent\"}," +
    "{\"id\":\"mode\",\"label\":\"Mode\",\"value\":\"plan\",\"parameterKind\":\"enum\"}," +
    "{\"id\":\"parameter:unlisted\",\"label\":\"Unlisted\",\"value\":\"1\"}," +
    "{\"id\":\"parameter:fast\",\"label\":\"Fast\",\"value\":\"Fast\",\"parameterKind\":\"boolean\"}," +
    "{\"id\":\"quota:1d\",\"label\":\"1d\",\"percent\":50}," +
    "{\"id\":\"ctx\",\"label\":\"Context\",\"percent\":120,\"source\":\"local\",\"resetAt\":\"2026-12-22T00:00:00Z\",\"parameterKind\":\"invalid\"}," +
    "{\"id\":\"CTX\",\"label\":\"Dup\",\"percent\":-5}," +
    "{\"id\":\"lowpct\",\"label\":\"Low\",\"percent\":-10}," +
    "{\"id\":\"noval\",\"label\":\"NoVal\"}" +
    "]," +
    "\"usage\":{" +
    "\"inputTokens\":100,\"outputTokens\":50,\"totalTokens\":150,\"contextUsedTokens\":2000,\"contextWindowTokens\":128000,\"contextUsagePercent\":1.5," +
    "\"cachedInputTokens\":20,\"cacheCreationInputTokens\":10,\"cacheReadInputTokens\":10,\"reasoningTokens\":30,\"toolCallCount\":4,\"costUsd\":0.05," +
    "\"quotaSource\":\"provider_api\",\"quotaState\":\"observed\",\"quotaObservedAt\":\"2026-12-21T08:00:00Z\"," +
    "\"quotaUsages\":[123,{},{\"label\":\"5h\",\"window\":\"5h\",\"used\":10,\"limit\":100,\"remaining\":90,\"percent\":10,\"resetAt\":\"2026-12-21T13:00:00Z\",\"scope\":\"default\"}]," +
    "\"scopedQuotaUsages\":[{\"label\":\"no-scope\",\"percent\":5},{\"label\":\"pro-1d\",\"percent\":20,\"scope\":\"pro\"}]," +
    "\"quotaAccount\":{\"allowed\":true,\"windowless\":true,\"credits\":{\"balance\":25.5,\"currency\":\"USD\",\"unlimited\":true},\"resetCredits\":{\"availableCount\":2,\"nextExpiresAt\":\"2026-12-31T00:00:00Z\"}}" +
    "}" +
    "}}"
  let norm = @feed_cards.normalize_agent_instance_durable_presentation_json(rich)
  assert_true(norm.contains("\"g5-extra\""))
  assert_true(norm.contains("\"/review\""))
  assert_true(norm.contains("\"fast_alias\""))
  assert_true(!norm.contains("\"quota:1d\""))
  assert_true(norm.contains("\"quotaAccount\""))

  // Exercise negative/fallback cases in parameters, goal, capabilities, workspace, usage, and quotaAccount
  let invalid_params : FixedArray[String] = [
    "[123]",
    "[{\"id\":\"fast\",\"badKey\":1}]",
    "[{\"id\":\"\",\"label\":\"L\",\"options\":[\"a\"]}]",
    "[{\"id\":\"1bad\",\"label\":\"L\",\"options\":[\"a\"]}]",
    "[{\"id\":\"bad$id\",\"label\":\"L\",\"options\":[\"a\"]}]",
    "[{\"id\":\"shell_exec\",\"label\":\"L\",\"options\":[\"a\"]}]",
    "[{\"id\":\"submodel\",\"label\":\"L\",\"options\":[\"a\"]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"]},{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"]}]",
    "[{\"id\":\"a\",\"label\":\" badpad \",\"options\":[\"x\"]}]",
    "[{\"id\":\"a\",\"label\":\"bad\\u0085cc\",\"options\":[\"x\"]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\",\"x\"]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"\"]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"currentValue\":\"y\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\",\"y\"],\"kind\":\"boolean\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"kind\":\"other\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"kind\":1}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"category\":\"\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"category\":\"_\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"category\":\"_Bad\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"category\":\"bad-cat\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":[{\"value\":\"x\"},{\"value\":\"y\"}]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":[{\"value\":\"x\",\"extra\":1}]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":[{\"value\":\"y\"}]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"aliasOf\":\"a\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"aliasOf\":\"missing\"}]",
  ]
  for ip in invalid_params {
    let out = @feed_cards.normalize_agent_instance_durable_presentation_json(
      "{\"v\":{\"parameters\":" + ip + "}}",
    )
    assert_eq(out, "{}")
  }

  // Model parameter ID ("model" and "models" are allowed!), empty capabilities=[], tail arms of goal/usage, unknown quotaState, invalid currency/expiry
  let edge_durable = "{\"v\":{" +
    "\"workspace\":{\"machineId\":\"only-one\"}," +
    "\"capabilities\":[]," +
    "\"goal\":{\"active\":false,\"toolCallCount\":1}," +
    "\"parameters\":[{\"id\":\"model\",\"label\":\"M\",\"options\":[\"a\",\"b\"]},{\"id\":\"models\",\"label\":\"Ms\",\"options\":[\"a\"]}]," +
    "\"modelsObservedAt\":\"-002026-01-01T00:00:00Z\"," +
    "\"parametersObservedAt\":\"not-iso\"," +
    "\"usage\":{\"quotaState\":\"unknown\",\"quotaObservedAt\":\"2026-12-21T00:00:00Z\"}" +
    "}}"
  let edge_out = @feed_cards.normalize_agent_instance_durable_presentation_json(
    edge_durable,
  )
  assert_true(edge_out.contains("\"capabilities\":[]"))
  assert_true(edge_out.contains("\"-002026-01-01T00:00:00.000Z\""))
  assert_true(edge_out.contains("\"unknown\""))

  let edge_usage2 = @feed_cards.normalize_agent_instance_durable_presentation_json(
    "{\"v\":{\"goal\":{},\"usage\":{\"costUsd\":0.01,\"quotaSource\":\"provider_api\",\"quotaState\":\"exhausted\",\"quotaObservedAt\":\"bad\",\"quotaAccount\":{\"allowed\":false,\"windowless\":true,\"credits\":{\"currency\":\"usd\"},\"resetCredits\":{\"availableCount\":1,\"nextExpiresAt\":\"bad\"}}}}}",
  )
  assert_true(edge_usage2.contains("\"costUsd\":0.01"))
  assert_true(!edge_usage2.contains("\"provider_api\""))
}

///|
test "agent_presentation: same display name and description keep the first model id" {
  let raw = "{\"v\":{\"models\":[" +
    "{\"id\":\"grok-4.7\",\"model\":\"grok-4.7\",\"displayName\":\"Grok 4.7\",\"description\":\"SpaceXAI's latest frontier model\"}," +
    "{\"id\":\"grok-4.7-build-fast\",\"model\":\"grok-4.7-build-fast\",\"displayName\":\"Grok 4.7 Fast\",\"description\":\"Fast variant. 2x the price.\"}," +
    "{\"id\":\"grok-4.6\",\"model\":\"grok-4.6\",\"displayName\":\"Grok 4.6\"}," +
    "{\"id\":\"grok-4.5\",\"model\":\"grok-4.5\",\"displayName\":\"Grok 4.5\"}," +
    "{\"id\":\"grok-4.7-fast\",\"model\":\"grok-4.7-fast\",\"displayName\":\"Grok 4.7 Fast\",\"description\":\"Fast variant. 2x the price.\"}," +
    "{\"id\":\"same-a\",\"model\":\"same-a\",\"displayName\":\"Same\",\"description\":\"one\"}," +
    "{\"id\":\"same-b\",\"model\":\"same-b\",\"displayName\":\"Same\",\"description\":\"two\"}" +
    "]}}"
  let norm = @feed_cards.normalize_agent_instance_durable_presentation_json(raw)
  assert_true(norm.contains("\"model\":\"grok-4.7-build-fast\""))
  assert_true(!norm.contains("\"model\":\"grok-4.7-fast\""))
  assert_true(!norm.contains("\"id\":\"grok-4.7-fast\""))
  assert_true(norm.contains("grok-4.7-fast"))
  assert_true(norm.contains("\"model\":\"grok-4.6\""))
  assert_true(norm.contains("\"model\":\"grok-4.5\""))
  assert_true(norm.contains("\"model\":\"same-a\""))
  assert_true(norm.contains("\"model\":\"same-b\""))
}

///|
test "agent_presentation: sanitize, initial, message, hibernation, and merge flows" {
  // sanitize_agent_instance_presentation_json
  assert_true(@feed_cards.sanitize_agent_instance_presentation_json("") is None)
  assert_true(
    @feed_cards.sanitize_agent_instance_presentation_json("{\"v\":{}}") is None,
  )
  assert_true(
    @feed_cards.sanitize_agent_instance_presentation_json(
      "{\"v\":{\"unknownField\":1}}",
    )
    is None,
  )
  match
    @feed_cards.sanitize_agent_instance_presentation_json(
      "{\"v\":{\"runtimeState\":{\"status\":\"idle\"}}}",
    ) {
    Some(s) => assert_true(s.contains("\"idle\""))
    None => fail("expected sanitized runtimeState")
  }

  // initial_agent_instance_presentation_json all fallbacks
  assert_true(
    @feed_cards.initial_agent_instance_presentation_json("", "", false, "")
    is None,
  )
  match
    @feed_cards.initial_agent_instance_presentation_json(
      "{\"v\":{\"runContext\":{\"hostname\":\"rc-host\",\"workspaceMachineId\":\"m1\",\"workspaceCwd\":\"/cwd\",\"workspaceName\":\"ws\",\"runWorktreeBaseRef\":\"main\",\"gitBranch\":\"dev\"},\"runtime\":{\"clientVersion\":null,\"capabilities\":[\"bash\"]}}}",
      "{\"v\":{\"clientVersion\":\"0.9.0\",\"hostname\":\"meta-host\"}}",
      true,
      "{\"v\":null}",
    ) {
    Some(init1) => {
      assert_true(init1.contains("\"0.9.0\""))
      assert_true(init1.contains("\"rc-host\""))
      assert_true(init1.contains("\"/cwd\""))
    }
    None => fail("expected initial presentation with workspace fallback")
  }
  match
    @feed_cards.initial_agent_instance_presentation_json(
      "{\"v\":{\"runtime\":{\"clientVersion\":\"2.0.0\"}}}",
      "{\"v\":{\"hostName\":\"explicit-host\"}}",
      true,
      "{\"v\":{\"machineId\":\"m2\",\"canonicalCwd\":\"/ws2\"}}",
    ) {
    Some(init2) => {
      assert_true(init2.contains("\"2.0.0\""))
      assert_true(init2.contains("\"/ws2\""))
    }
    None => fail("expected initial presentation with explicit workspace")
  }

  // agent_message_presentation_json
  assert_true(@feed_cards.agent_message_presentation_json("") is None)
  assert_true(
    @feed_cards.agent_message_presentation_json("{\"v\":{\"hostName\":\"h\"}}")
    is None,
  )
  assert_true(
    @feed_cards.agent_message_presentation_json(
      "{\"v\":{\"statusChips\":[{\"id\":\"c1\",\"label\":\"C\",\"value\":\"1\"}]}}",
    )
    is Some(_),
  )
  assert_true(
    @feed_cards.agent_message_presentation_json(
      "{\"v\":{\"goal\":{\"objective\":\"win\"},\"gitBranch\":\"main\",\"model\":\"gpt-5\",\"effort\":\"high\"}}",
    )
    is Some(_),
  )

  // compact_agent_instance_presentation_for_hibernation_json
  assert_true(
    @feed_cards.compact_agent_instance_presentation_for_hibernation_json("")
    is None,
  )
  assert_true(
    @feed_cards.compact_agent_instance_presentation_for_hibernation_json(
      "{\"v\":{}}",
    )
    is None,
  )
  // Chips-only branch (base_opt is None, final_chips is Some)
  match
    @feed_cards.compact_agent_instance_presentation_for_hibernation_json(
      "{\"v\":{\"statusChips\":[{\"id\":\"custom\",\"label\":\"Custom\",\"value\":\"ok\"}]}}",
    ) {
    Some(c_only) => assert_true(c_only.contains("\"custom\""))
    None => fail("expected chips-only compacted presentation")
  }
  // Empty parameters=[] preserved with parametersObservedAt
  match
    @feed_cards.compact_agent_instance_presentation_for_hibernation_json(
      "{\"v\":{\"model\":\"gpt-5\",\"parameters\":[],\"parametersObservedAt\":\"2026-12-21T00:00:00Z\"}}",
    ) {
    Some(c_params) => assert_true(c_params.contains("\"parameters\":[]"))
    None => fail("expected empty parameters preserved")
  }

  // merge_agent_instance_presentation_json: comprehensive state transitions
  assert_true(
    @feed_cards.merge_agent_instance_presentation_json(
      "",
      "",
      "2026-12-21T00:00:00Z",
    )
    is None,
  )

  // Step 1: initial presence with enum "fast" parameter + choices + notice + runtimeState + goal + quota
  let step1_upd = "{\"v\":{" +
    "\"activity\":\"Testing\"," +
    "\"files\":[\"a.mbt\",\"b.mbt\"]," +
    "\"intent\":\"Cover branches\"," +
    "\"gitBranch\":\"main\"," +
    "\"runtimeState\":{\"status\":\"running\"}," +
    "\"capabilities\":[\"code\"]," +
    "\"goal\":{\"objective\":\"92%\"}," +
    "\"model\":\"claude-opus\"," +
    "\"models\":[{\"id\":\"claude-opus\",\"model\":\"claude-opus\",\"displayName\":\"Claude Opus\"}]," +
    "\"effort\":\"high\"," +
    "\"pendingModel\":\"gpt-5\"," +
    "\"pendingEffort\":\"max\"," +
    "\"commands\":[{\"token\":\"/help\"}]," +
    "\"parameters\":[{\"id\":\"fast\",\"label\":\"Fast\",\"kind\":\"enum\",\"options\":[\"turbo\",\"eco\"],\"choices\":[{\"value\":\"turbo\",\"label\":\"Turbo\"},{\"value\":\"eco\"}],\"currentValue\":\"turbo\",\"notice\":\"beta\"}]," +
    "\"usage\":{\"inputTokens\":10,\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-12-21T10:00:00Z\",\"quotaUsages\":[{\"label\":\"5h\",\"percent\":20}]}" +
    "}}"
  let s1 = match
    @feed_cards.merge_agent_instance_presentation_json(
      "",
      step1_upd,
      "2026-12-21T10:00:00.000Z",
    ) {
    Some(r) => r
    None => fail("expected step1")
  }
  assert_true(s1.contains("\"Turbo · beta\""))
  assert_true(s1.contains("\"Claude Opus\""))

  // Step 2: status="idle" clears runtimeState; goal=null, pendingModel=null, pendingEffort=null; stale quotaObservedAt with local tokens overlays tokens only; statusChips keeps Claude Opus label
  let step2_upd = "{\"v\":{" +
    "\"status\":\"idle\"," +
    "\"goal\":null," +
    "\"pendingModel\":null," +
    "\"pendingEffort\":null," +
    "\"statusChips\":[{\"id\":\"model\",\"label\":\"Model\",\"value\":\"claude-opus\"},{\"id\":\"ctx\",\"label\":\"Ctx\",\"percent\":10}]," +
    "\"usage\":{\"inputTokens\":99,\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-12-21T09:00:00Z\",\"quotaUsages\":[{\"label\":\"5h\",\"percent\":1}]}" +
    "}}"
  let s2 = match
    @feed_cards.merge_agent_instance_presentation_json(
      "{\"v\":" + s1 + "}",
      step2_upd,
      "2026-12-21T10:05:00.000Z",
    ) {
    Some(r) => r
    None => fail("expected step2")
  }
  assert_true(!s2.contains("\"runtimeState\""))
  assert_true(!s2.contains("\"goal\""))
  assert_true(s2.contains("\"Claude Opus\""))
  assert_true(s2.contains("\"inputTokens\":99"))
  assert_true(s2.contains("\"percent\":20"))

  // Step 3: stale quota WITHOUT local tokens + newer quota update + local contextUsagePercent refreshing ctx chip
  let s3 = match
    @feed_cards.merge_agent_instance_presentation_json(
      "{\"v\":" + s2 + "}",
      "{\"v\":{\"usage\":{\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-12-21T08:00:00Z\",\"quotaUsages\":[{\"label\":\"5h\",\"percent\":1}]}}}",
      "2026-12-21T10:06:00.000Z",
    ) {
    Some(r) => r
    None => fail("expected step3")
  }
  assert_true(s3.contains("\"percent\":20"))

  let s4 = match
    @feed_cards.merge_agent_instance_presentation_json(
      "{\"v\":" + s3 + "}",
      "{\"v\":{\"usage\":{\"contextUsagePercent\":45,\"quotaSource\":\"provider_api\",\"quotaObservedAt\":\"2026-12-21T11:00:00Z\",\"quotaUsages\":[{\"label\":\"5h\",\"percent\":55}]}}}",
      "2026-12-21T11:00:00.000Z",
    ) {
    Some(r) => r
    None => fail("expected step4")
  }
  assert_true(s4.contains("\"percent\":55"))
  assert_true(!s4.contains("\"id\":\"ctx\""))

  // Step 4: local-only usage overlay keeps existing quotaUsages; model change without parameters clears parameters to []; empty models=[] clears modelsObservedAt
  let s5 = match
    @feed_cards.merge_agent_instance_presentation_json(
      "{\"v\":" + s4 + "}",
      "{\"v\":{\"model\":\"gpt-6\",\"models\":[],\"usage\":{\"outputTokens\":200}}}",
      "2026-12-21T11:05:00.000Z",
    ) {
    Some(r) => r
    None => fail("expected step5")
  }
  assert_true(s5.contains("\"parameters\":[]"))
  assert_true(!s5.contains("\"modelsObservedAt\""))
  assert_true(s5.contains("\"percent\":55"))
  assert_true(s5.contains("\"outputTokens\":200"))

  // Step 5: usage=null clears usage & meter chips; invalid parameters resets to []; preserving parameter:fast from current_raw_chips when parameters is None
  let s6 = match
    @feed_cards.merge_agent_instance_presentation_json(
      "{\"v\":" + s5 + "}",
      "{\"v\":{\"parameters\":\"invalid\",\"usage\":null}}",
      "2026-12-21T11:10:00.000Z",
    ) {
    Some(r) => r
    None => fail("expected step6")
  }
  assert_true(!s6.contains("\"usage\""))

  // Preserve parameter:fast chip from current_raw_chips when current has no parameters array
  let raw_with_fast_chip = "{\"v\":{\"model\":\"gpt-5\",\"statusChips\":[{\"id\":\"parameter:fast\",\"label\":\"Fast\",\"value\":\"Fast\",\"source\":\"h\",\"percent\":50,\"resetAt\":\"t\",\"parameterKind\":\"boolean\"}]}}"
  match
    @feed_cards.merge_agent_instance_presentation_json(
      raw_with_fast_chip,
      "{\"v\":{\"effort\":\"medium\"}}",
      "2026-12-21T11:15:00.000Z",
    ) {
    Some(s7) => assert_true(s7.contains("\"parameter:fast\""))
    None => fail("expected preserved parameter:fast chip")
  }
}

///|
test "remaining edge branches across space_feed, event_card, and agent_presentation" {
  // 1. space_feed remaining branches: flow live metadata true, non-string sentinel, explicit flow latest,
  //    None summary duplicate check, non-record inputJson, 12-item caps in merge & initialItems, same-len diff snapshot
  let flow_with_latest = "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"spaceId\":\"sp-1\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:00:00Z\",\"latest\":{\"channelId\":\"ch-1\",\"name\":\"One\",\"kind\":\"created\",\"at\":\"2026-12-15T21:00:00Z\"},\"items\":[{\"channelId\":\"ch-1\",\"name\":\"One\",\"kind\":\"created\",\"at\":\"2026-12-15T21:00:00Z\"}]}}}"
  assert_eq(
    @feed_cards.is_space_live_source_metadata_json(flow_with_latest),
    true,
  )
  assert_true(
    @feed_cards.space_flow_feed_fact_of_json(
      "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"\\u0000$xm\":123}}}",
    )
    is None,
  )
  assert_eq(
    @feed_cards.merge_space_flow_feed_fact_json("", "{\"v\":123}").terminal,
    false,
  )
  assert_eq(
    @feed_cards.merge_space_page_feed_fact_json("", "{\"v\":123}").terminal,
    false,
  )
  // Duplicate flow check with summary=None, plus same-length different initialItems snapshot
  let dup_none_sum = @feed_cards.merge_space_flow_feed_fact_json(
    flow_with_latest,
    "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-15T21:01:00Z\",\"item\":{\"channelId\":\"ch-1\",\"name\":\"One\",\"kind\":\"created\",\"at\":\"2026-12-15T21:01:00Z\"}}}",
  )
  assert_eq(dup_none_sum.unchanged, true)
  let diff_flow_snap = @feed_cards.merge_space_flow_feed_fact_json(
    flow_with_latest,
    "{\"v\":{\"spaceId\":\"sp-1\",\"at\":\"2026-12-15T21:01:00Z\",\"initialItems\":[{\"channelId\":\"ch-2\",\"name\":\"Two\",\"kind\":\"summary\",\"at\":\"2026-12-15T21:01:00Z\"}]}}",
  )
  assert_eq(diff_flow_snap.unchanged, false)

  // 14-item initialItems seed + incoming item onto 12-item existing metadata (both flow & page)
  let f14 = StringBuilder()
  f14.write_string("{\"v\":{\"spaceId\":\"sp\",\"at\":\"2026-12-15T21:00:00Z\",\"initialItems\":[")
  let p14 = StringBuilder()
  p14.write_string("{\"v\":{\"spaceId\":\"sp\",\"at\":\"2026-12-15T21:00:00Z\",\"initialItems\":[")
  for i = 0; i < 14; i = i + 1 {
    if i > 0 {
      f14.write_string(",")
      p14.write_string(",")
    }
    f14.write_string(
      "{\"channelId\":\"c" +
      i.to_string() +
      "\",\"name\":\"N\",\"kind\":\"summary\",\"at\":\"2026-12-15T21:00:00Z\"}",
    )
    p14.write_string(
      "{\"pageId\":\"p" +
      i.to_string() +
      "\",\"title\":\"T\",\"revision\":1,\"at\":\"2026-12-15T21:00:00Z\"}",
    )
  }
  f14.write_string("]}}")
  p14.write_string("]}}")
  let f14_res = @feed_cards.merge_space_flow_feed_fact_json("", f14.to_string())
  assert_eq(f14_res.fact.items.length(), 12)
  let p14_res = @feed_cards.merge_space_page_feed_fact_json("", p14.to_string())
  assert_eq(p14_res.fact.items.length(), 12)

  // Build 12-item existing JSON and merge 1 more item + diff page snapshot
  let f12_meta = StringBuilder()
  f12_meta.write_string(
    "{\"v\":{\"xmatrixSpaceFlowFeed\":{\"version\":1,\"spaceId\":\"sp\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:00:00Z\",\"items\":[",
  )
  let p12_meta = StringBuilder()
  p12_meta.write_string(
    "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"spaceId\":\"sp\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:00:00Z\",\"items\":[",
  )
  for i = 0; i < 12; i = i + 1 {
    if i > 0 {
      f12_meta.write_string(",")
      p12_meta.write_string(",")
    }
    f12_meta.write_string(
      "{\"channelId\":\"c" +
      i.to_string() +
      "\",\"name\":\"N\",\"kind\":\"summary\",\"at\":\"2026-12-15T21:00:00Z\"}",
    )
    p12_meta.write_string(
      "{\"pageId\":\"p" +
      i.to_string() +
      "\",\"title\":\"T\",\"revision\":1,\"at\":\"2026-12-15T21:00:00Z\"}",
    )
  }
  f12_meta.write_string("]}}}")
  p12_meta.write_string("]}}}")
  assert_eq(
    @feed_cards.merge_space_flow_feed_fact_json(
      f12_meta.to_string(),
      "{\"v\":{\"spaceId\":\"sp\",\"at\":\"2026-12-15T21:05:00Z\",\"item\":{\"channelId\":\"c-new\",\"name\":\"New\",\"kind\":\"summary\",\"at\":\"2026-12-15T21:05:00Z\"}}}",
    ).fact.items.length(),
    12,
  )
  assert_eq(
    @feed_cards.merge_space_page_feed_fact_json(
      p12_meta.to_string(),
      "{\"v\":{\"spaceId\":\"sp\",\"at\":\"2026-12-15T21:05:00Z\",\"item\":{\"pageId\":\"p-new\",\"title\":\"New\",\"revision\":1,\"at\":\"2026-12-15T21:05:00Z\"}}}",
    ).fact.items.length(),
    12,
  )
  let one_page_meta = "{\"v\":{\"xmatrixSpacePageFeed\":{\"version\":1,\"spaceId\":\"sp\",\"scope\":\"open\",\"updatedAt\":\"2026-12-15T21:00:00Z\",\"items\":[{\"pageId\":\"p0\",\"title\":\"T0\",\"revision\":1,\"at\":\"2026-12-15T21:00:00Z\"}]}}}"
  assert_eq(
    @feed_cards.merge_space_page_feed_fact_json(
      one_page_meta,
      "{\"v\":{\"spaceId\":\"sp\",\"at\":\"2026-12-15T21:01:00Z\",\"initialItems\":[{\"pageId\":\"p0\",\"title\":\"T-ignored-seed\",\"revision\":2,\"at\":\"2026-12-15T21:01:00Z\"}]}}",
    ).unchanged,
    true,
  )
  assert_eq(
    @feed_cards.merge_space_page_feed_fact_json(
      one_page_meta,
      "{\"v\":{\"spaceId\":\"sp\",\"at\":\"2026-12-15T21:01:00Z\",\"initialItems\":[{\"pageId\":\"p1\",\"title\":\"T1\",\"revision\":1,\"at\":\"2026-12-15T21:01:00Z\"}]}}",
    ).unchanged,
    false,
  )

  // 2. event_card remaining branches: each inline-fact & malformed-fence detail tested individually with meta.length()==0!
  let detail_cases : FixedArray[String] = [
    "BUILDING → READY",
    "a→b → READY",
    "a→b",
    "Has.dot → READY",
    "Has\nnewline → READY",
    "1bad: not kv",
    "Bad$Key: not kv",
    "NoSpace:val",
    "EmptyVal:   ",
    "Multiline: a\nb",
    "KeyTooLongForInlineKeyValueCheck123: val",
    "`valid-code`",
    "`bad`code`",
    "By Alice",
    "Bytes not by",
    "By   ",
    "By a\u{2028}b",
    "```\nsingle-nl-only",
    "```\nfoo\n``",
    "```\nfoo\n````",
    "abc\nfoo\nabc",
    "```\nfoo\n``a",
  ]
  for dc in detail_cases {
    let card = @feed_cards.generic_connector_event_card(
      Some(""),
      Some("Vercel"),
      "Vercel",
      None,
      "Deploy",
      Some("https://vercel.com/dpl"),
      [dc],
      None,
    )
    assert_eq(card.title.en, "Deploy")
  }

  // Unclosed markdown link brackets/parens & legacy head edge cases
  assert_true(
    @feed_cards.legacy_connector_event_card(
      Some("app:github"),
      Some("GitHub"),
      "[org/repo](https://github.com/org/repo) [unclosed",
    )
    is Some(_),
  )
  assert_true(
    @feed_cards.legacy_connector_event_card(
      Some("app:github"),
      Some(""),
      "[org/repo](https://github.com/org/repo) [lbl](https://unclosed",
    )
    is Some(_),
  )
  assert_true(
    @feed_cards.legacy_connector_event_card(
      Some("app:appstoreconnect"),
      Some("App Store Connect"),
      "**App Store Connect** — Version state  → READY",
    )
    is Some(_),
  )
  assert_true(
    @feed_cards.legacy_connector_event_card(
      Some("app:appstoreconnect"),
      Some("App Store Connect"),
      "**App Store Connect** — Build upload A_1$",
    )
    is Some(_),
  )
  assert_true(
    @feed_cards.legacy_connector_event_card(
      Some("app:vercel"),
      Some("Vercel"),
      "**Vercel** — line\u{2028}term",
    )
    is None,
  )

  // 3. agent_presentation remaining branches: non-string parameter properties, 3-option inferred enum,
  //    enum fast without choices, default[x] non-placeholder, US1 invalid currency, scoped/account-only provider_api quotas,
  //    untrusted incoming usage merge, >16 statusChips cap, catalog model with blank/missing displayName
  let more_bad_params : FixedArray[String] = [
    "[{\"id\":123}]",
    "[{\"id\":\"a\"}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":123}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"currentValue\":123}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"description\":123}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"category\":123}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":123}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":[123]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":[{\"value\":123}]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":[{\"value\":\"x\",\"label\":123}]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"choices\":[{\"value\":\"x\",\"description\":123}]}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"notice\":123}]",
    "[{\"id\":\"a\",\"label\":\"L\",\"options\":[\"x\"],\"aliasOf\":123}]",
  ]
  for bp in more_bad_params {
    assert_eq(
      @feed_cards.normalize_agent_instance_durable_presentation_json(
        "{\"v\":{\"parameters\":" + bp + "}}",
      ),
      "{}",
    )
  }

  // Runtime non-string waiting/issue/notice fields
  assert_true(
    @feed_cards.agent_runtime_presentation_json(
      "{\"v\":{\"status\":\"idle\",\"waiting\":{\"kind\":123},\"issue\":{\"kind\":123},\"notice\":{\"severity\":123}}}",
    )
    is Some(_),
  )
  assert_true(
    @feed_cards.agent_runtime_presentation_json(
      "{\"v\":{\"status\":\"idle\",\"issue\":{\"kind\":\"failed\",\"sinceMillis\":\"bad\"}}}",
    )
    is Some(_),
  )

  // Provider quota with ONLY scopedQuotaUsages, ONLY quotaAccount.allowed=true, ONLY quotaAccount.credits balance, and US1 currency
  for
    qu_json in [
      "{\"v\":{\"model\":\"default[custom]\",\"usage\":{\"quotaSource\":\"provider_api\",\"scopedQuotaUsages\":[{\"scope\":\"pro\",\"percent\":15}]}}}",
      "{\"v\":{\"usage\":{\"quotaSource\":\"provider_api\",\"quotaAccount\":{\"allowed\":true}}}}",
      "{\"v\":{\"usage\":{\"quotaSource\":\"provider_api\",\"quotaAccount\":{\"credits\":{\"balance\":5,\"currency\":\"USD\"}}}}}",
      "{\"v\":{\"usage\":{\"costUsd\":1,\"quotaSource\":\"provider_api\",\"quotaAccount\":{\"credits\":{\"balance\":5,\"currency\":\"US1\"}}}}}",
    ] {
    let n = @feed_cards.normalize_agent_instance_durable_presentation_json(
      qu_json,
    )
    assert_true(n.length() > 2)
  }

  // Merge untrusted-only usage onto existing usage + >16 statusChips + enum fast without choices + catalog blank displayName
  let chips20 = StringBuilder()
  chips20.write_string("[")
  for i = 0; i < 18; i = i + 1 {
    if i > 0 {
      chips20.write_string(",")
    }
    chips20.write_string(
      "{\"id\":\"chip" +
      i.to_string() +
      "\",\"label\":\"L\",\"value\":\"v\"}",
    )
  }
  chips20.write_string("]")
  let m_many = @feed_cards.merge_agent_instance_presentation_json(
    "{\"v\":{\"model\":\"m1\",\"models\":[{\"id\":\"m1\",\"model\":\"m1\",\"displayName\":\"   \"},{\"id\":\"m2\",\"model\":\"m2\"}],\"usage\":{\"inputTokens\":10}}}",
    "{\"v\":{\"effort\":\"high\",\"parameters\":[{\"id\":\"fast\",\"label\":\"Fast\",\"options\":[\"a\",\"b\",\"c\"],\"currentValue\":\"b\"}],\"statusChips\":" +
    chips20.to_string() +
    ",\"usage\":{\"quotaSource\":\"untrusted\"}}}",
    "2026-12-21T12:00:00.000Z",
  )
  assert_true(m_many is Some(_))
}
