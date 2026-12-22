///|
test "timeline fact key, badge copy, sha, pr ref, workflow event, status label" {
  assert_eq(@ui_models.timeline_pr_fact_key("LambdaLabsHQ/xMatrix", 42), "lambdalabshq/xmatrix#42")

  assert_true(
    @ui_models.timeline_pr_review_badge_copy_json("changes_with_count", 2)
    .unwrap()
    .contains("2"),
  )
  assert_true(
    @ui_models.timeline_pr_review_badge_copy_json("pending_review", 0)
    .unwrap()
    .contains("attention"),
  )
  assert_true(
    @ui_models.timeline_pr_review_badge_copy_json("changes_requested", 0)
    .unwrap()
    .contains("attention"),
  )
  assert_true(
    @ui_models.timeline_pr_review_badge_copy_json("approved", 0)
    .unwrap()
    .contains("settled"),
  )
  assert_eq(@ui_models.timeline_pr_review_badge_copy_json("settled", 0), None)

  assert_eq(
    @ui_models.timeline_extract_commit_sha(["  ABCDEF1234  "], "body"),
    Some("abcdef1"),
  )
  assert_eq(
    @ui_models.timeline_extract_commit_sha(["not-hex", "123"], "Merged at a708f3429d86"),
    Some("a708f34"),
  )
  assert_eq(
    @ui_models.timeline_extract_commit_sha([], "train from 628cb53"),
    Some("628cb53"),
  )
  assert_eq(
    @ui_models.timeline_extract_commit_sha([], "commit deadbeef done"),
    Some("deadbee"),
  )
  assert_eq(@ui_models.timeline_extract_commit_sha([], "no sha here"), None)
  assert_eq(@ui_models.timeline_extract_commit_sha([], "myfrom abcdef1 from123"), None)

  let ref1 = @ui_models.timeline_parse_pr_ref_from_text_json("Opened org/repo#123 now")
  assert_true(ref1.unwrap().contains("\"number\":123"))
  let ref2 = @ui_models.timeline_parse_pr_ref_from_text_json(
    "See https://github.com/org/repo/pull/456 today",
  )
  assert_true(ref2.unwrap().contains("\"number\":456"))
  assert_eq(
    @ui_models.timeline_parse_pr_ref_from_text_json(
      "bad #0 org/repo#1z -/a#1 https://github.com/bad https://github.com/org/repo/issues/1 https://github.com/org/repo/pull/123456789",
    ),
    None,
  )

  let known_num = wrap_v(
    "{\"2402\":{\"repository\":\"LambdaLabsHQ/xmatrix\",\"number\":2402,\"url\":\"https://github.com/LambdaLabsHQ/xmatrix/pull/2402\"}}",
  )
  let known_sha = wrap_v(
    "{\"a708f34\":{\"repository\":\"LambdaLabsHQ/xmatrix\",\"number\":2402,\"url\":\"https://github.com/LambdaLabsHQ/xmatrix/pull/2402\"}}",
  )
  let wf1 = @ui_models.timeline_parse_workflow_pr_event_json(
    "Production Release xmatrix-v4.16.1-beta.58 #2402",
    "passed",
    None,
    None,
    false,
    Some("passed"),
    known_num,
    known_sha,
  )
  assert_true(wf1.unwrap().contains("\"status\":\"released\""))
  assert_true(wf1.unwrap().contains("\"releaseLabel\":\"v4.16.1-beta.58\""))

  let wf2 = @ui_models.timeline_parse_workflow_pr_event_json(
    "Production Release beta.99 from a708f34",
    "ok",
    None,
    None,
    false,
    Some("passed"),
    wrap_v("{}"),
    known_sha,
  )
  assert_true(wf2.unwrap().contains("\"releaseLabel\":\"beta.99\""))

  let wf3 = @ui_models.timeline_parse_workflow_pr_event_json(
    "CI org/repo#7",
    "failed",
    None,
    None,
    false,
    Some("timed_out"),
    wrap_v("{}"),
    wrap_v("{}"),
  )
  assert_true(wf3.unwrap().contains("\"status\":\"ci_failed\""))

  let wf4 = @ui_models.timeline_parse_workflow_pr_event_json(
    "CI",
    "https://github.com/org/repo/pull/8",
    None,
    None,
    true,
    None,
    wrap_v("{}"),
    wrap_v("{}"),
  )
  assert_true(wf4.unwrap().contains("\"status\":\"opened\""))

  let wf5 = @ui_models.timeline_parse_workflow_pr_event_json(
    "Build 1.2.3",
    "passed",
    Some("a708f34"),
    None,
    false,
    Some("passed"),
    wrap_v("{}"),
    known_sha,
  )
  assert_true(wf5.unwrap().contains("\"status\":\"ci_passed\""))

  assert_eq(
    @ui_models.timeline_parse_workflow_pr_event_json(
      "Release v1.x v1.2.x beta.x #999999999",
      "body",
      None,
      None,
      false,
      None,
      "",
      "",
    ),
    None,
  )

  assert_eq(
    @ui_models.timeline_format_pr_status_label("released", Some("v1.0.0")),
    "\u5DF2\u53D1\u5E03 v1.0.0",
  )
  assert_eq(
    @ui_models.timeline_format_pr_status_label("opened", None),
    "\u5DF2\u5F00\u542F",
  )
  assert_eq(@ui_models.timeline_format_pr_status_label("ci_passed", None), "CI \u901A\u8FC7")
  assert_eq(@ui_models.timeline_format_pr_status_label("ci_failed", None), "CI \u5931\u8D25")
  assert_eq(@ui_models.timeline_format_pr_status_label("merged", None), "\u5DF2\u5408\u5E76")
  assert_eq(@ui_models.timeline_format_pr_status_label("closed", None), "\u5DF2\u5173\u95ED")
  assert_eq(@ui_models.timeline_format_pr_status_label("released", None), "\u5DF2\u53D1\u5E03")
  assert_eq(@ui_models.timeline_format_pr_status_label("other", None), "other")
}

///|
test "timeline_fold_plan_json handles grouping, rank non-regression, multi_event, multi_slip, pendingReviews" {
  assert_eq(@ui_models.timeline_fold_plan_json(""), "[]")
  assert_eq(@ui_models.timeline_fold_plan_json(wrap_v("{\"itemCount\":0}")), "[]")

  let plan1 = @ui_models.timeline_fold_plan_json(
    wrap_v(
      "{\"itemCount\":5,\"prCollapseMode\":\"all\",\"expandedGroupIds\":[\"fold-pr:org/repo#1\"],\"reviewStates\":{\"org/repo#1\":\"approved\"},\"multiSlipIndices\":[3],\"events\":[{\"itemIndex\":0,\"eventId\":0,\"key\":\"org/repo#1\",\"fromMultiSlip\":false,\"repository\":\"org/repo\",\"number\":1,\"url\":\"u1\",\"status\":\"ci_passed\",\"statusRank\":2,\"isTerminal\":false,\"title\":\"T1\",\"hasPendingReviews\":true,\"hasResolvedReviewCount\":true,\"resolvedReviewCount\":1,\"unread\":false},{\"itemIndex\":2,\"eventId\":1,\"key\":\"org/repo#1\",\"fromMultiSlip\":false,\"repository\":\"org/repo\",\"number\":1,\"url\":\"u1\",\"status\":\"opened\",\"statusRank\":1,\"isTerminal\":false,\"unread\":true},{\"itemIndex\":3,\"eventId\":2,\"key\":\"org/repo#2\",\"fromMultiSlip\":true,\"repository\":\"org/repo\",\"number\":2,\"url\":\"u2\",\"status\":\"merged\",\"statusRank\":4,\"isTerminal\":true,\"releaseLabel\":\"v1.0.0\",\"hasPendingReviews\":false,\"hasResolvedReviewCount\":false,\"resolvedReviewCount\":0,\"unread\":false}]}",
    ),
  )
  assert_true(plan1.contains("\"kind\":\"pr_lifecycle\""))
  assert_true(plan1.contains("\"kind\":\"multi_slip\""))
  assert_true(plan1.contains("\"reviewState\":\"changes_requested\""))
  assert_true(plan1.contains("\"reviewState\":\"settled\""))
  assert_true(plan1.contains("\"resolvedReviewCount\":1"))

  // multi_event mode drops single-row PRs and keeps multi-row PRs
  let plan2 = @ui_models.timeline_fold_plan_json(
    wrap_v(
      "{\"itemCount\":3,\"prCollapseMode\":\"multi_event\",\"expandedGroupIds\":[],\"reviewStates\":{},\"multiSlipIndices\":[],\"events\":[{\"itemIndex\":0,\"eventId\":0,\"key\":\"org/repo#9\",\"fromMultiSlip\":false,\"repository\":\"org/repo\",\"number\":9,\"url\":\"u9\",\"status\":\"opened\",\"statusRank\":1,\"isTerminal\":false,\"hasPendingReviews\":false,\"hasResolvedReviewCount\":false,\"resolvedReviewCount\":0,\"unread\":false},{\"itemIndex\":1,\"eventId\":1,\"key\":\"org/repo#10\",\"fromMultiSlip\":false,\"repository\":\"org/repo\",\"number\":10,\"url\":\"u10\",\"status\":\"opened\",\"statusRank\":1,\"isTerminal\":false,\"hasPendingReviews\":true,\"hasResolvedReviewCount\":false,\"resolvedReviewCount\":0,\"unread\":false},{\"itemIndex\":1,\"eventId\":2,\"key\":\"org/repo#10\",\"fromMultiSlip\":false,\"repository\":\"org/repo\",\"number\":10,\"url\":\"u10\",\"status\":\"ci_passed\",\"statusRank\":2,\"isTerminal\":false,\"hasPendingReviews\":true,\"hasResolvedReviewCount\":true,\"resolvedReviewCount\":2,\"unread\":false},{\"itemIndex\":2,\"eventId\":3,\"key\":\"org/repo#10\",\"fromMultiSlip\":false,\"repository\":\"org/repo\",\"number\":10,\"url\":\"u10\",\"status\":\"merged\",\"statusRank\":4,\"isTerminal\":true,\"hasPendingReviews\":false,\"hasResolvedReviewCount\":false,\"resolvedReviewCount\":0,\"unread\":false}]}",
    ),
  )
  assert_true(plan2.contains("\"activeKeys\":[\"org/repo#10\"]"))
  assert_true(plan2.contains("\"itemIndex\":0"))

  // Two distinct PRs anchored at the same multi-slip itemIndex
  let plan3 = @ui_models.timeline_fold_plan_json(
    wrap_v(
      "{\"itemCount\":1,\"prCollapseMode\":\"all\",\"expandedGroupIds\":[],\"reviewStates\":{},\"multiSlipIndices\":[0],\"events\":[{\"itemIndex\":0,\"eventId\":0,\"key\":\"org/repo#11\",\"fromMultiSlip\":true,\"repository\":\"org/repo\",\"number\":11,\"url\":\"u11\",\"status\":\"opened\",\"statusRank\":1,\"isTerminal\":false,\"hasPendingReviews\":false,\"hasResolvedReviewCount\":false,\"resolvedReviewCount\":0,\"unread\":false},{\"itemIndex\":0,\"eventId\":1,\"key\":\"org/repo#12\",\"fromMultiSlip\":true,\"repository\":\"org/repo\",\"number\":12,\"url\":\"u12\",\"status\":\"opened\",\"statusRank\":1,\"isTerminal\":false,\"hasPendingReviews\":false,\"hasResolvedReviewCount\":false,\"resolvedReviewCount\":0,\"unread\":false}]}",
    ),
  )
  assert_true(plan3.contains("fold-pr:org/repo#11"))
  assert_true(plan3.contains("fold-pr:org/repo#12"))
}
