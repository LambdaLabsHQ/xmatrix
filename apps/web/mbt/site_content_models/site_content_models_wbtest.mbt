///|
test "alternatives content JSON parses with expected entry coverage" {
  assert_true(site_content_json_valid(sc_direct_competitors_json()))
  assert_true(site_content_json_valid(sc_control_planes_json()))
  assert_true(site_content_json_valid(sc_adjacent_platforms_json()))
  assert_true(sc_direct_competitors_json().length() > 1000)
  assert_true(sc_control_planes_json().length() > 1000)
  assert_true(sc_adjacent_platforms_json().length() > 1000)
}
