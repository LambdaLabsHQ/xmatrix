///|
test "common helpers cover all string, whitespace, clamp, and array branches" {
  assert_eq(is_js_ws(0x20), true)
  assert_eq(is_js_ws(0x0A), true)
  assert_eq(is_js_ws(0x00A0), true)
  assert_eq(is_js_ws(0x1680), true)
  assert_eq(is_js_ws(0x2003), true)
  assert_eq(is_js_ws(0x2028), true)
  assert_eq(is_js_ws(0x2029), true)
  assert_eq(is_js_ws(0x202F), true)
  assert_eq(is_js_ws(0x205F), true)
  assert_eq(is_js_ws(0x3000), true)
  assert_eq(is_js_ws(0xFEFF), true)
  assert_eq(is_js_ws(0x41), false)

  assert_eq(slice_str("hello", -1, 10), "hello")
  assert_eq(slice_str("hello", 10, 2), "")
  assert_eq(slice_str("hello", 1, 4), "ell")
  assert_eq(slice_str("hello", 3, 1), "")

  assert_eq(trim_js("  \t hi \n "), "hi")
  assert_eq(trim_js("   "), "")
  assert_eq(trim_end_js("hi \t "), "hi")
  assert_eq(trim_end_js("   "), "")

  assert_eq(str_starts_with("abc", "ab"), true)
  assert_eq(str_starts_with("a", "ab"), false)
  assert_eq(str_starts_with("abc", "ax"), false)

  assert_eq(str_ends_with("abc", "bc"), true)
  assert_eq(str_ends_with("a", "ab"), false)
  assert_eq(str_ends_with("abc", "xb"), false)

  assert_eq(str_contains_char("hello@world", 0x40), true)
  assert_eq(str_contains_char("hello", 0x40), false)

  assert_eq(str_last_index_of_char("a@b@c", 0x40), 3)
  assert_eq(str_last_index_of_char("abc", 0x40), -1)

  assert_eq(str_has_ws("a b", -1), true)
  assert_eq(str_has_ws("a b", 2), false)

  assert_eq(clamp_int(-5, 0, 10), 0)
  assert_eq(clamp_int(15, 0, 10), 10)
  assert_eq(clamp_int(5, 0, 10), 5)
  assert_eq(max_int(3, 7), 7)
  assert_eq(max_int(9, 2), 9)
  assert_eq(min_int(3, 7), 3)
  assert_eq(min_int(9, 2), 2)

  assert_eq(is_ascii_digit(0x35), true)
  assert_eq(is_ascii_digit(0x41), false)
  assert_eq(is_ascii_hex(0x39), true)
  assert_eq(is_ascii_hex(0x63), true)
  assert_eq(is_ascii_hex(0x46), true)
  assert_eq(is_ascii_hex(0x7A), false)

  assert_eq(normalize_dom_spaces("plain text"), "plain text")
  assert_eq(normalize_dom_spaces("a\u00A0b\u00A0"), "a b ")

  let strs : FixedArray[String] = ["a", "b", "c"]
  assert_eq(fixed_str_contains(strs, "b"), true)
  assert_eq(fixed_str_contains(strs, "z"), false)
  assert_eq(fixed_str_index_of(strs, "c"), 2)
  assert_eq(fixed_str_index_of(strs, "z"), -1)

  let ints : FixedArray[Int] = [1, 2, 3]
  assert_eq(fixed_int_contains(ints, 2), true)
  assert_eq(fixed_int_contains(ints, 9), false)
}
