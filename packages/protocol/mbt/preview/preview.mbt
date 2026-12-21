///|
pub(all) struct RawPreviewSegment {
  mark : String
  text : String
}

///|
priv enum PreviewMarkKind {
  Text
  Strong
  Em
  Code
  Strike
}

///|
priv enum TokenKind {
  Mark(PreviewMarkKind)
  Link
  Image
  Autolink
}

///|
priv struct InlineToken {
  kind : TokenKind
  text : String
  end : Int32
}

///|
priv enum PreviewBlock {
  CodeBlock(String)
  LineBlock(String)
  BlankBlock
}

///|
priv struct OpenDelimiter {
  start : Int32
  delim : String
}

///|
let unicode_letter_ranges : FixedArray[Int32] = [
  65, 90, 97, 122, 170, 170, 181, 181, 186, 186, 192, 214, 216, 246, 248, 705, 710,
  721, 736, 740, 748, 748, 750, 750, 880, 884, 886, 887, 890, 893, 895, 895, 902,
  902, 904, 906, 908, 908, 910, 929, 931, 1013, 1015, 1153, 1162, 1327, 1329, 1366,
  1369, 1369, 1376, 1416, 1488, 1514, 1519, 1522, 1568, 1610, 1646, 1647, 1649, 1747,
  1749, 1749, 1765, 1766, 1774, 1775, 1786, 1788, 1791, 1791, 1808, 1808, 1810, 1839,
  1869, 1957, 1969, 1969, 1994, 2026, 2036, 2037, 2042, 2042, 2048, 2069, 2074, 2074,
  2084, 2084, 2088, 2088, 2112, 2136, 2144, 2154, 2160, 2183, 2185, 2191, 2208, 2249,
  2308, 2361, 2365, 2365, 2384, 2384, 2392, 2401, 2417, 2432, 2437, 2444, 2447, 2448,
  2451, 2472, 2474, 2480, 2482, 2482, 2486, 2489, 2493, 2493, 2510, 2510, 2524, 2525,
  2527, 2529, 2544, 2545, 2556, 2556, 2565, 2570, 2575, 2576, 2579, 2600, 2602, 2608,
  2610, 2611, 2613, 2614, 2616, 2617, 2649, 2652, 2654, 2654, 2674, 2676, 2693, 2701,
  2703, 2705, 2707, 2728, 2730, 2736, 2738, 2739, 2741, 2745, 2749, 2749, 2768, 2768,
  2784, 2785, 2809, 2809, 2821, 2828, 2831, 2832, 2835, 2856, 2858, 2864, 2866, 2867,
  2869, 2873, 2877, 2877, 2908, 2909, 2911, 2913, 2929, 2929, 2947, 2947, 2949, 2954,
  2958, 2960, 2962, 2965, 2969, 2970, 2972, 2972, 2974, 2975, 2979, 2980, 2984, 2986,
  2990, 3001, 3024, 3024, 3077, 3084, 3086, 3088, 3090, 3112, 3114, 3129, 3133, 3133,
  3160, 3162, 3164, 3165, 3168, 3169, 3200, 3200, 3205, 3212, 3214, 3216, 3218, 3240,
  3242, 3251, 3253, 3257, 3261, 3261, 3292, 3294, 3296, 3297, 3313, 3314, 3332, 3340,
  3342, 3344, 3346, 3386, 3389, 3389, 3406, 3406, 3412, 3414, 3423, 3425, 3450, 3455,
  3461, 3478, 3482, 3505, 3507, 3515, 3517, 3517, 3520, 3526, 3585, 3632, 3634, 3635,
  3648, 3654, 3713, 3714, 3716, 3716, 3718, 3722, 3724, 3747, 3749, 3749, 3751, 3760,
  3762, 3763, 3773, 3773, 3776, 3780, 3782, 3782, 3804, 3807, 3840, 3840, 3904, 3911,
  3913, 3948, 3976, 3980, 4096, 4138, 4159, 4159, 4176, 4181, 4186, 4189, 4193, 4193,
  4197, 4198, 4206, 4208, 4213, 4225, 4238, 4238, 4256, 4293, 4295, 4295, 4301, 4301,
  4304, 4346, 4348, 4680, 4682, 4685, 4688, 4694, 4696, 4696, 4698, 4701, 4704, 4744,
  4746, 4749, 4752, 4784, 4786, 4789, 4792, 4798, 4800, 4800, 4802, 4805, 4808, 4822,
  4824, 4880, 4882, 4885, 4888, 4954, 4992, 5007, 5024, 5109, 5112, 5117, 5121, 5740,
  5743, 5759, 5761, 5786, 5792, 5866, 5873, 5880, 5888, 5905, 5919, 5937, 5952, 5969,
  5984, 5996, 5998, 6000, 6016, 6067, 6103, 6103, 6108, 6108, 6176, 6264, 6272, 6276,
  6279, 6312, 6314, 6314, 6320, 6389, 6400, 6430, 6480, 6509, 6512, 6516, 6528, 6571,
  6576, 6601, 6656, 6678, 6688, 6740, 6823, 6823, 6917, 6963, 6981, 6988, 7043, 7072,
  7086, 7087, 7098, 7141, 7168, 7203, 7245, 7247, 7258, 7293, 7296, 7306, 7312, 7354,
  7357, 7359, 7401, 7404, 7406, 7411, 7413, 7414, 7418, 7418, 7424, 7615, 7680, 7957,
  7960, 7965, 7968, 8005, 8008, 8013, 8016, 8023, 8025, 8025, 8027, 8027, 8029, 8029,
  8031, 8061, 8064, 8116, 8118, 8124, 8126, 8126, 8130, 8132, 8134, 8140, 8144, 8147,
  8150, 8155, 8160, 8172, 8178, 8180, 8182, 8188, 8305, 8305, 8319, 8319, 8336, 8348,
  8450, 8450, 8455, 8455, 8458, 8467, 8469, 8469, 8473, 8477, 8484, 8484, 8486, 8486,
  8488, 8488, 8490, 8493, 8495, 8505, 8508, 8511, 8517, 8521, 8526, 8526, 8579, 8580,
  11264, 11492, 11499, 11502, 11506, 11507, 11520, 11557, 11559, 11559, 11565, 11565,
  11568, 11623, 11631, 11631, 11648, 11670, 11680, 11686, 11688, 11694, 11696, 11702,
  11704, 11710, 11712, 11718, 11720, 11726, 11728, 11734, 11736, 11742, 11823, 11823,
  12293, 12294, 12337, 12341, 12347, 12348, 12353, 12438, 12445, 12447, 12449, 12538,
  12540, 12543, 12549, 12591, 12593, 12686, 12704, 12735, 12784, 12799, 13312, 19903,
  19968, 42124, 42192, 42237, 42240, 42508, 42512, 42527, 42538, 42539, 42560, 42606,
  42623, 42653, 42656, 42725, 42775, 42783, 42786, 42888, 42891, 42972, 42993, 43009,
  43011, 43013, 43015, 43018, 43020, 43042, 43072, 43123, 43138, 43187, 43250, 43255,
  43259, 43259, 43261, 43262, 43274, 43301, 43312, 43334, 43360, 43388, 43396, 43442,
  43471, 43471, 43488, 43492, 43494, 43503, 43514, 43518, 43520, 43560, 43584, 43586,
  43588, 43595, 43616, 43638, 43642, 43642, 43646, 43695, 43697, 43697, 43701, 43702,
  43705, 43709, 43712, 43712, 43714, 43714, 43739, 43741, 43744, 43754, 43762, 43764,
  43777, 43782, 43785, 43790, 43793, 43798, 43808, 43814, 43816, 43822, 43824, 43866,
  43868, 43881, 43888, 44002, 44032, 55203, 55216, 55238, 55243, 55291, 63744, 64109,
  64112, 64217, 64256, 64262, 64275, 64279, 64285, 64285, 64287, 64296, 64298, 64310,
  64312, 64316, 64318, 64318, 64320, 64321, 64323, 64324, 64326, 64433, 64467, 64829,
  64848, 64911, 64914, 64967, 65008, 65019, 65136, 65140, 65142, 65276, 65313, 65338,
  65345, 65370, 65382, 65470, 65474, 65479, 65482, 65487, 65490, 65495, 65498, 65500,
  65536, 65547, 65549, 65574, 65576, 65594, 65596, 65597, 65599, 65613, 65616, 65629,
  65664, 65786, 66176, 66204, 66208, 66256, 66304, 66335, 66349, 66368, 66370, 66377,
  66384, 66421, 66432, 66461, 66464, 66499, 66504, 66511, 66560, 66717, 66736, 66771,
  66776, 66811, 66816, 66855, 66864, 66915, 66928, 66938, 66940, 66954, 66956, 66962,
  66964, 66965, 66967, 66977, 66979, 66993, 66995, 67001, 67003, 67004, 67008, 67059,
  67072, 67382, 67392, 67413, 67424, 67431, 67456, 67461, 67463, 67504, 67506, 67514,
  67584, 67589, 67592, 67592, 67594, 67637, 67639, 67640, 67644, 67644, 67647, 67669,
  67680, 67702, 67712, 67742, 67808, 67826, 67828, 67829, 67840, 67861, 67872, 67897,
  67904, 67929, 67968, 68023, 68030, 68031, 68096, 68096, 68112, 68115, 68117, 68119,
  68121, 68149, 68192, 68220, 68224, 68252, 68288, 68295, 68297, 68324, 68352, 68405,
  68416, 68437, 68448, 68466, 68480, 68497, 68608, 68680, 68736, 68786, 68800, 68850,
  68864, 68899, 68938, 68965, 68975, 68997, 69248, 69289, 69296, 69297, 69314, 69319,
  69376, 69404, 69415, 69415, 69424, 69445, 69488, 69505, 69552, 69572, 69600, 69622,
  69635, 69687, 69745, 69746, 69749, 69749, 69763, 69807, 69840, 69864, 69891, 69926,
  69956, 69956, 69959, 69959, 69968, 70002, 70006, 70006, 70019, 70066, 70081, 70084,
  70106, 70106, 70108, 70108, 70144, 70161, 70163, 70187, 70207, 70208, 70272, 70278,
  70280, 70280, 70282, 70285, 70287, 70301, 70303, 70312, 70320, 70366, 70405, 70412,
  70415, 70416, 70419, 70440, 70442, 70448, 70450, 70451, 70453, 70457, 70461, 70461,
  70480, 70480, 70493, 70497, 70528, 70537, 70539, 70539, 70542, 70542, 70544, 70581,
  70583, 70583, 70609, 70609, 70611, 70611, 70656, 70708, 70727, 70730, 70751, 70753,
  70784, 70831, 70852, 70853, 70855, 70855, 71040, 71086, 71128, 71131, 71168, 71215,
  71236, 71236, 71296, 71338, 71352, 71352, 71424, 71450, 71488, 71494, 71680, 71723,
  71840, 71903, 71935, 71942, 71945, 71945, 71948, 71955, 71957, 71958, 71960, 71983,
  71999, 71999, 72001, 72001, 72096, 72103, 72106, 72144, 72161, 72161, 72163, 72163,
  72192, 72192, 72203, 72242, 72250, 72250, 72272, 72272, 72284, 72329, 72349, 72349,
  72368, 72440, 72640, 72672, 72704, 72712, 72714, 72750, 72768, 72768, 72818, 72847,
  72960, 72966, 72968, 72969, 72971, 73008, 73030, 73030, 73056, 73061, 73063, 73064,
  73066, 73097, 73112, 73112, 73136, 73179, 73440, 73458, 73474, 73474, 73476, 73488,
  73490, 73523, 73648, 73648, 73728, 74649, 74880, 75075, 77712, 77808, 77824, 78895,
  78913, 78918, 78944, 82938, 82944, 83526, 90368, 90397, 92160, 92728, 92736, 92766,
  92784, 92862, 92880, 92909, 92928, 92975, 92992, 92995, 93027, 93047, 93053, 93071,
  93504, 93548, 93760, 93823, 93856, 93880, 93883, 93907, 93952, 94026, 94032, 94032,
  94099, 94111, 94176, 94177, 94179, 94179, 94194, 94195, 94208, 101589, 101631,
  101662, 101760, 101874, 110576, 110579, 110581, 110587, 110589, 110590, 110592,
  110882, 110898, 110898, 110928, 110930, 110933, 110933, 110948, 110951, 110960,
  111355, 113664, 113770, 113776, 113788, 113792, 113800, 113808, 113817, 119808,
  119892, 119894, 119964, 119966, 119967, 119970, 119970, 119973, 119974, 119977,
  119980, 119982, 119993, 119995, 119995, 119997, 120003, 120005, 120069, 120071,
  120074, 120077, 120084, 120086, 120092, 120094, 120121, 120123, 120126, 120128,
  120132, 120134, 120134, 120138, 120144, 120146, 120485, 120488, 120512, 120514,
  120538, 120540, 120570, 120572, 120596, 120598, 120628, 120630, 120654, 120656,
  120686, 120688, 120712, 120714, 120744, 120746, 120770, 120772, 120779, 122624,
  122654, 122661, 122666, 122928, 122989, 123136, 123180, 123191, 123197, 123214,
  123214, 123536, 123565, 123584, 123627, 124112, 124139, 124368, 124397, 124400,
  124400, 124608, 124638, 124640, 124642, 124644, 124645, 124647, 124653, 124656,
  124660, 124670, 124671, 124896, 124902, 124904, 124907, 124909, 124910, 124912,
  124926, 124928, 125124, 125184, 125251, 125259, 125259, 126464, 126467, 126469,
  126495, 126497, 126498, 126500, 126500, 126503, 126503, 126505, 126514, 126516,
  126519, 126521, 126521, 126523, 126523, 126530, 126530, 126535, 126535, 126537,
  126537, 126539, 126539, 126541, 126543, 126545, 126546, 126548, 126548, 126551,
  126551, 126553, 126553, 126555, 126555, 126557, 126557, 126559, 126559, 126561,
  126562, 126564, 126564, 126567, 126570, 126572, 126578, 126580, 126583, 126585,
  126588, 126590, 126590, 126592, 126601, 126603, 126619, 126625, 126627, 126629,
  126633, 126635, 126651, 131072, 173791, 173824, 178205, 178208, 183981, 183984,
  191456, 191472, 192093, 194560, 195101, 196608, 201546, 201552, 210041,
]

///|
let unicode_number_ranges : FixedArray[Int32] = [
  48, 57, 178, 179, 185, 185, 188, 190, 1632, 1641, 1776, 1785, 1984, 1993, 2406,
  2415, 2534, 2543, 2548, 2553, 2662, 2671, 2790, 2799, 2918, 2927, 2930, 2935, 3046,
  3058, 3174, 3183, 3192, 3198, 3302, 3311, 3416, 3422, 3430, 3448, 3558, 3567, 3664,
  3673, 3792, 3801, 3872, 3891, 4160, 4169, 4240, 4249, 4969, 4988, 5870, 5872, 6112,
  6121, 6128, 6137, 6160, 6169, 6470, 6479, 6608, 6618, 6784, 6793, 6800, 6809, 6992,
  7001, 7088, 7097, 7232, 7241, 7248, 7257, 8304, 8304, 8308, 8313, 8320, 8329, 8528,
  8578, 8581, 8585, 9312, 9371, 9450, 9471, 10102, 10131, 11517, 11517, 12295, 12295,
  12321, 12329, 12344, 12346, 12690, 12693, 12832, 12841, 12872, 12879, 12881, 12895,
  12928, 12937, 12977, 12991, 42528, 42537, 42726, 42735, 43056, 43061, 43216, 43225,
  43264, 43273, 43472, 43481, 43504, 43513, 43600, 43609, 44016, 44025, 65296, 65305,
  65799, 65843, 65856, 65912, 65930, 65931, 66273, 66299, 66336, 66339, 66369, 66369,
  66378, 66378, 66513, 66517, 66720, 66729, 67672, 67679, 67705, 67711, 67751, 67759,
  67835, 67839, 67862, 67867, 68028, 68029, 68032, 68047, 68050, 68095, 68160, 68168,
  68221, 68222, 68253, 68255, 68331, 68335, 68440, 68447, 68472, 68479, 68521, 68527,
  68858, 68863, 68912, 68921, 68928, 68937, 69216, 69246, 69405, 69414, 69457, 69460,
  69573, 69579, 69714, 69743, 69872, 69881, 69942, 69951, 70096, 70105, 70113, 70132,
  70384, 70393, 70736, 70745, 70864, 70873, 71248, 71257, 71360, 71369, 71376, 71395,
  71472, 71483, 71904, 71922, 72016, 72025, 72688, 72697, 72784, 72812, 73040, 73049,
  73120, 73129, 73184, 73193, 73552, 73561, 73664, 73684, 74752, 74862, 90416, 90425,
  92768, 92777, 92864, 92873, 93008, 93017, 93019, 93025, 93552, 93561, 93824, 93846,
  94196, 94198, 118000, 118009, 119488, 119507, 119520, 119539, 119648, 119672, 120782,
  120831, 123200, 123209, 123632, 123641, 124144, 124153, 124401, 124410, 125127,
  125135, 125264, 125273, 126065, 126123, 126125, 126127, 126129, 126132, 126209,
  126253, 126255, 126269, 127232, 127244, 130032, 130041,
]

///|
fn in_codepoint_ranges(ranges : FixedArray[Int32], cp : Int32) -> Bool {
  let pairs = ranges.length() / 2
  let mut lo = 0
  let mut hi = pairs - 1
  while lo <= hi {
    let mid = lo + (hi - lo) / 2
    let start = ranges[mid * 2]
    let end = ranges[mid * 2 + 1]
    if cp < start {
      hi = mid - 1
    } else if cp > end {
      lo = mid + 1
    } else {
      return true
    }
  }
  false
}

///|
fn is_unicode_letter(cp : Int32) -> Bool {
  in_codepoint_ranges(unicode_letter_ranges, cp)
}

///|
fn is_unicode_number(cp : Int32) -> Bool {
  in_codepoint_ranges(unicode_number_ranges, cp)
}

///|
fn cu_at(s : String, i : Int32) -> Int32 {
  s.code_unit_at(i).to_int()
}

///|
fn sub_str(s : String, start : Int32, end : Int32) -> String {
  if end <= start {
    ""
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn is_ascii_blank(cu : Int32) -> Bool {
  cu == 32 || cu == 9
}

///|
fn is_js_space(cu : Int32) -> Bool {
  cu == 0x20 ||
  (cu >= 0x09 && cu <= 0x0D) ||
  cu == 0xA0 ||
  cu == 0x1680 ||
  (cu >= 0x2000 && cu <= 0x200A) ||
  cu == 0x2028 ||
  cu == 0x2029 ||
  cu == 0x202F ||
  cu == 0x205F ||
  cu == 0x3000 ||
  cu == 0xFEFF
}

///|
fn js_trim_bounds(s : String, start : Int32, end : Int32) -> (Int32, Int32) {
  let mut a = start
  while a < end && is_js_space(cu_at(s, a)) {
    a = a + 1
  }
  let mut b = end
  while b > a && is_js_space(cu_at(s, b - 1)) {
    b = b - 1
  }
  (a, b)
}

///|
fn js_trim(s : String) -> String {
  let len = s.length()
  let (a, b) = js_trim_bounds(s, 0, len)
  if a == 0 && b == len {
    s
  } else {
    sub_str(s, a, b)
  }
}

///|
fn js_trim_start(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && is_js_space(cu_at(s, a)) {
    a = a + 1
  }
  if a == 0 {
    s
  } else {
    sub_str(s, a, len)
  }
}

///|
fn js_trim_end(s : String) -> String {
  let len = s.length()
  let mut b = len
  while b > 0 && is_js_space(cu_at(s, b - 1)) {
    b = b - 1
  }
  if b == len {
    s
  } else {
    sub_str(s, 0, b)
  }
}

///|
fn starts_with_at(s : String, pos : Int32, prefix : String) -> Bool {
  let plen = prefix.length()
  if pos < 0 || pos + plen > s.length() {
    return false
  }
  let mut i = 0
  while i < plen {
    if cu_at(s, pos + i) != cu_at(prefix, i) {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn starts_with_ignore_ascii_case_at(
  s : String,
  pos : Int32,
  upper_prefix : String,
) -> Bool {
  let plen = upper_prefix.length()
  if pos < 0 || pos + plen > s.length() {
    return false
  }
  let mut i = 0
  while i < plen {
    let mut c = cu_at(s, pos + i)
    if c >= 97 && c <= 122 {
      c = c - 32
    }
    if c != cu_at(upper_prefix, i) {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn index_of_char(s : String, target_cu : Int32, from : Int32) -> Int32 {
  let len = s.length()
  let mut i = if from < 0 { 0 } else { from }
  while i < len {
    if cu_at(s, i) == target_cu {
      return i
    }
    i = i + 1
  }
  -1
}

///|
fn index_of_sub(s : String, needle : String, from : Int32) -> Int32 {
  let slen = s.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= slen { start } else { slen }
  }
  if start + nlen > slen {
    return -1
  }
  let c0 = cu_at(needle, 0)
  let limit = slen - nlen
  let mut i = start
  while i <= limit {
    if cu_at(s, i) == c0 {
      let mut j = 1
      let mut matched = true
      while j < nlen {
        if cu_at(s, i + j) != cu_at(needle, j) {
          matched = false
          break
        }
        j = j + 1
      }
      if matched {
        return i
      }
    }
    i = i + 1
  }
  -1
}

///|
fn repeat_char(ch : Char, count : Int32) -> String {
  let sb = StringBuilder()
  let mut i = 0
  while i < count {
    sb.write_char(ch)
    i = i + 1
  }
  sb.to_string()
}

///|
fn collapse_js_whitespace_trimmed(s : String) -> String {
  let len = s.length()
  let (a, b) = js_trim_bounds(s, 0, len)
  if a >= b {
    return ""
  }
  let sb = StringBuilder()
  let mut chunk_start = a
  let mut i = a
  let mut changed = a > 0 || b < len
  while i < b {
    let c = cu_at(s, i)
    if is_js_space(c) {
      if c == 0x20 && i + 1 < b && !is_js_space(cu_at(s, i + 1)) {
        i = i + 1
      } else {
        changed = true
        if i > chunk_start {
          sb.write_string(sub_str(s, chunk_start, i))
        }
        sb.write_char(' ')
        i = i + 1
        while i < b && is_js_space(cu_at(s, i)) {
          i = i + 1
        }
        chunk_start = i
      }
    } else {
      i = i + 1
    }
  }
  if !changed {
    return s
  }
  if chunk_start == a && a > 0 && sb.is_empty() {
    return sub_str(s, a, b)
  }
  if b > chunk_start {
    sb.write_string(sub_str(s, chunk_start, b))
  }
  sb.to_string()
}

///|
fn collapse_ascii_blanks_trimmed(s : String) -> String {
  let len = s.length()
  let (a, b) = js_trim_bounds(s, 0, len)
  if a >= b {
    return ""
  }
  let sb = StringBuilder()
  let mut chunk_start = a
  let mut i = a
  let mut changed = a > 0 || b < len
  while i < b {
    let c = cu_at(s, i)
    if is_ascii_blank(c) {
      if c == 0x20 && i + 1 < b && !is_ascii_blank(cu_at(s, i + 1)) {
        i = i + 1
      } else {
        changed = true
        if i > chunk_start {
          sb.write_string(sub_str(s, chunk_start, i))
        }
        sb.write_char(' ')
        i = i + 1
        while i < b && is_ascii_blank(cu_at(s, i)) {
          i = i + 1
        }
        chunk_start = i
      }
    } else {
      i = i + 1
    }
  }
  if !changed {
    return s
  }
  if b > chunk_start {
    sb.write_string(sub_str(s, chunk_start, b))
  }
  sb.to_string()
}

///|
fn postgres_json_text(value : String) -> String {
  let len = value.length()
  let sb = StringBuilder()
  let mut chunk_start = 0
  let mut index = 0
  while index < len {
    let code = cu_at(value, index)
    if code == 0 {
      if index > chunk_start {
        sb.write_string(sub_str(value, chunk_start, index))
      }
      chunk_start = index + 1
      index = index + 1
      continue
    }
    if code >= 0xD800 && code <= 0xDBFF {
      let next = if index + 1 < len { cu_at(value, index + 1) } else { 0 }
      if next >= 0xDC00 && next <= 0xDFFF {
        index = index + 2
        continue
      }
      if index > chunk_start {
        sb.write_string(sub_str(value, chunk_start, index))
      }
      sb.write_char('\u{FFFD}')
      chunk_start = index + 1
      index = index + 1
      continue
    }
    if code >= 0xDC00 && code <= 0xDFFF {
      if index > chunk_start {
        sb.write_string(sub_str(value, chunk_start, index))
      }
      sb.write_char('\u{FFFD}')
      chunk_start = index + 1
    }
    index = index + 1
  }
  if chunk_start == 0 {
    value
  } else {
    if len > chunk_start {
      sb.write_string(sub_str(value, chunk_start, len))
    }
    sb.to_string()
  }
}

///|
fn slice_code_units_safe(value : String, max_code_units : Int32) -> String {
  if max_code_units <= 0 {
    return ""
  }
  let len = value.length()
  if len <= max_code_units {
    return value
  }
  let mut cut = max_code_units
  let last = cu_at(value, cut - 1)
  if last >= 0xD800 && last <= 0xDBFF {
    let next = cu_at(value, cut)
    if next >= 0xDC00 && next <= 0xDFFF {
      cut = cut - 1
    }
  }
  sub_str(value, 0, cut)
}

///|
fn match_discussion_head_at(body : String, at : Int32) -> Int32? {
  let len = body.length()
  if at >= len || cu_at(body, at) != 62 {
    return None
  }
  let mut p = at + 1
  while true {
    while p < len && cu_at(body, p) != 10 {
      p = p + 1
    }
    if p + 1 < len && cu_at(body, p) == 10 && cu_at(body, p + 1) == 62 {
      p = p + 2
    } else {
      break
    }
  }
  if !starts_with_at(body, p, "\n\n\u{2014} [") {
    return None
  }
  p = p + 5
  while true {
    if p >= len {
      return None
    }
    let c = cu_at(body, p)
    if c == 93 {
      break
    }
    if c == 10 {
      return None
    }
    if c == 92 {
      if p + 1 >= len {
        return None
      }
      let next = cu_at(body, p + 1)
      if next == 10 || next == 13 || next == 0x2028 || next == 0x2029 {
        return None
      }
      if next >= 0xD800 && next <= 0xDBFF && p + 2 < len {
        let low = cu_at(body, p + 2)
        if low >= 0xDC00 && low <= 0xDFFF {
          p = p + 3
        } else {
          p = p + 2
        }
      } else {
        p = p + 2
      }
    } else {
      p = p + 1
    }
  }
  if p + 1 >= len || cu_at(body, p) != 93 || cu_at(body, p + 1) != 40 {
    return None
  }
  p = p + 2
  if p >= len {
    return None
  }
  if cu_at(body, p) == 60 {
    p = p + 1
    while p < len {
      let c = cu_at(body, p)
      if c == 60 || c == 62 || c == 10 {
        break
      }
      p = p + 1
    }
    if p >= len || cu_at(body, p) != 62 {
      return None
    }
    p = p + 1
  } else {
    let dest_start = p
    while p < len {
      let c = cu_at(body, p)
      if is_js_space(c) || c == 40 || c == 41 || c == 60 || c == 62 {
        break
      }
      p = p + 1
    }
    if p == dest_start {
      return None
    }
  }
  if p >= len || cu_at(body, p) != 41 {
    return None
  }
  p = p + 1
  if p + 1 < len && cu_at(body, p) == 10 && cu_at(body, p + 1) == 10 {
    return Some(p + 2)
  }
  if p == len {
    return Some(p)
  }
  if p + 1 == len && cu_at(body, p) == 10 {
    return Some(p + 1)
  }
  None
}

///|
fn collapse_triple_newlines_trimmed(s : String) -> String {
  let len = s.length()
  let (a, b) = js_trim_bounds(s, 0, len)
  if a >= b {
    return ""
  }
  let sb = StringBuilder()
  let mut chunk_start = a
  let mut i = a
  let mut changed = a > 0 || b < len
  while i < b {
    if cu_at(s, i) == 10 {
      let run_start = i
      while i < b && cu_at(s, i) == 10 {
        i = i + 1
      }
      if i - run_start >= 3 {
        changed = true
        if run_start > chunk_start {
          sb.write_string(sub_str(s, chunk_start, run_start))
        }
        sb.write_string("\n\n")
        chunk_start = i
      }
    } else {
      i = i + 1
    }
  }
  if !changed {
    return s
  }
  if b > chunk_start {
    sb.write_string(sub_str(s, chunk_start, b))
  }
  sb.to_string()
}

///|
fn without_discussion_heads(body : String) -> String {
  let len = body.length()
  let sb = StringBuilder()
  let mut at = 0
  let mut chunk_start = 0
  while at < len {
    match match_discussion_head_at(body, at) {
      Some(head_end) => {
        if at > chunk_start {
          sb.write_string(sub_str(body, chunk_start, at))
        }
        at = head_end
        chunk_start = at
      }
      None => {
        let nl = index_of_char(body, 10, at)
        if nl < 0 {
          break
        }
        at = nl + 1
      }
    }
  }
  let joined = if chunk_start == 0 {
    body
  } else {
    if len > chunk_start {
      sb.write_string(sub_str(body, chunk_start, len))
    }
    sb.to_string()
  }
  collapse_triple_newlines_trimmed(joined)
}

///|
#export_name("stripCommentHeaderForPreview")
pub fn strip_comment_header_for_preview(body : String) -> String {
  if !starts_with_at(body, 0, "```comment") {
    return body
  }
  let len = body.length()
  let mut p = 10
  while p < len && is_ascii_blank(cu_at(body, p)) {
    p = p + 1
  }
  let mut open_nl = -1
  if p < len && cu_at(body, p) == 10 {
    open_nl = p + 1
  } else if p + 1 < len && cu_at(body, p) == 13 && cu_at(body, p + 1) == 10 {
    open_nl = p + 2
  }
  if open_nl >= 0 {
    let mut nl = index_of_char(body, 10, open_nl)
    while nl >= 0 {
      if starts_with_at(body, nl + 1, "```") {
        let mut q = nl + 4
        while q < len && is_ascii_blank(cu_at(body, q)) {
          q = q + 1
        }
        let mut multi_end = -1
        if q == len {
          multi_end = q
        } else if cu_at(body, q) == 10 {
          multi_end = q + 1
        } else if q + 1 < len &&
          cu_at(body, q) == 13 &&
          cu_at(body, q + 1) == 10 {
          multi_end = q + 2
        }
        if multi_end >= 0 {
          let mut r = multi_end
          if r + 1 < len && cu_at(body, r) == 13 && cu_at(body, r + 1) == 10 {
            r = r + 2
            while r < len && cu_at(body, r) == 10 {
              r = r + 1
            }
          } else if r < len && cu_at(body, r) == 10 {
            while r < len && cu_at(body, r) == 10 {
              r = r + 1
            }
          }
          return sub_str(body, r, len)
        }
      }
      nl = index_of_char(body, 10, nl + 1)
    }
  }
  let mut fp = 10
  while fp < len && is_ascii_blank(cu_at(body, fp)) {
    fp = fp + 1
  }
  if fp > 10 && starts_with_at(body, fp, "target:") {
    fp = fp + 7
    let after_colon = fp
    while fp < len && is_ascii_blank(cu_at(body, fp)) {
      fp = fp + 1
    }
    if fp > after_colon && fp < len && !is_js_space(cu_at(body, fp)) {
      let c0 = cu_at(body, fp)
      if c0 >= 0xD800 && c0 <= 0xDBFF && fp + 1 < len {
        let c1 = cu_at(body, fp + 1)
        if c1 >= 0xDC00 && c1 <= 0xDFFF {
          fp = fp + 2
        } else {
          fp = fp + 1
        }
      } else {
        fp = fp + 1
      }
      let mut close = index_of_sub(body, "```", fp)
      while close >= 0 {
        let after_fence = close + 3
        if after_fence == len {
          return ""
        }
        if is_ascii_blank(cu_at(body, after_fence)) {
          let mut end_blanks = after_fence
          while end_blanks < len && is_ascii_blank(cu_at(body, end_blanks)) {
            end_blanks = end_blanks + 1
          }
          return js_trim_start(sub_str(body, end_blanks, len))
        }
        close = index_of_sub(body, "```", close + 1)
      }
    }
  }
  body
}

///|
fn is_table_sep_cell_bounds(s : String, start : Int32, end : Int32) -> Bool {
  let (a, b) = js_trim_bounds(s, start, end)
  if a >= b {
    return false
  }
  let mut p = a
  if cu_at(s, p) == 58 {
    p = p + 1
  }
  let dash_start = p
  while p < b && cu_at(s, p) == 45 {
    p = p + 1
  }
  if p - dash_start < 3 {
    return false
  }
  if p < b && cu_at(s, p) == 58 {
    p = p + 1
  }
  p == b
}

///|
fn is_table_separator_line(line : String) -> Bool {
  let len = line.length()
  let (a0, b0) = js_trim_bounds(line, 0, len)
  if a0 >= b0 ||
    index_of_char(line, 124, a0) < 0 ||
    index_of_char(line, 124, a0) >= b0 {
    return false
  }
  let a = if cu_at(line, a0) == 124 { a0 + 1 } else { a0 }
  let b = if b0 > a && cu_at(line, b0 - 1) == 124 { b0 - 1 } else { b0 }
  let mut cell_count = 0
  let mut cell_start = a
  let mut i = a
  while i <= b {
    if i == b || cu_at(line, i) == 124 {
      if !is_table_sep_cell_bounds(line, cell_start, i) {
        return false
      }
      cell_count = cell_count + 1
      cell_start = i + 1
    }
    i = i + 1
  }
  cell_count >= 2
}

///|
fn is_thematic_break(line : String) -> Bool {
  let len = line.length()
  let mut i = 0
  while i < len && is_ascii_blank(cu_at(line, i)) {
    i = i + 1
  }
  if i >= len {
    return false
  }
  let marker = cu_at(line, i)
  if marker != 45 && marker != 42 && marker != 95 {
    return false
  }
  let mut count = 0
  while i < len {
    let c = cu_at(line, i)
    if c == marker {
      count = count + 1
    } else if !is_ascii_blank(c) {
      return false
    }
    i = i + 1
  }
  count >= 3
}

///|
fn extract_atx_heading(line : String) -> String? {
  let len = line.length()
  let mut hashes = 0
  while hashes < len && cu_at(line, hashes) == 35 {
    hashes = hashes + 1
  }
  if hashes == 0 || hashes > 6 {
    return None
  }
  if hashes >= len || !is_ascii_blank(cu_at(line, hashes)) {
    return None
  }
  let mut content = js_trim(sub_str(line, hashes + 1, len))
  if content.length() == 0 {
    return None
  }
  let clen = content.length()
  let mut end = clen
  while end > 0 && cu_at(content, end - 1) == 35 {
    end = end - 1
  }
  if end < clen && end > 0 && is_ascii_blank(cu_at(content, end - 1)) {
    content = js_trim_end(sub_str(content, 0, end))
  }
  if content.length() == 0 {
    None
  } else {
    Some(content)
  }
}

///|
fn find_flattened_heading_break(body : String) -> Int32 {
  let len = body.length()
  let mut i = 1
  while i < len {
    if !is_ascii_blank(cu_at(body, i - 1)) {
      i = i + 1
      continue
    }
    let ch = cu_at(body, i)
    if ch == 35 {
      let mut end = i
      while end < len && cu_at(body, end) == 35 {
        end = end + 1
      }
      let count = end - i
      if count >= 2 &&
        count <= 6 &&
        end < len &&
        is_ascii_blank(cu_at(body, end)) {
        return i
      }
      i = end
    } else if ch == 96 {
      let mut end = i
      while end < len && cu_at(body, end) == 96 {
        end = end + 1
      }
      if end - i >= 3 {
        return i
      }
      i = end
    } else {
      i = i + 1
    }
  }
  -1
}

///|
fn parse_fence_open(raw_line : String) -> (Int32, Int32, String)? {
  let len = raw_line.length()
  let mut i = 0
  while i < len && is_ascii_blank(cu_at(raw_line, i)) {
    i = i + 1
  }
  if i >= len {
    return None
  }
  let ch = cu_at(raw_line, i)
  if ch != 96 && ch != 126 {
    return None
  }
  let start = i
  while i < len && cu_at(raw_line, i) == ch {
    i = i + 1
  }
  let fence_len = i - start
  if fence_len < 3 {
    return None
  }
  Some((ch, fence_len, sub_str(raw_line, i, len)))
}

///|
fn flush_fence_lines(fence_lines : Array[String]) -> String {
  let parts : Array[String] = []
  let mut i = 0
  while i < fence_lines.length() {
    let t = js_trim(fence_lines[i])
    if t.length() > 0 {
      parts.push(t)
    }
    i = i + 1
  }
  if parts.length() == 0 {
    return ""
  }
  let sb = StringBuilder()
  let mut j = 0
  while j < parts.length() {
    if j > 0 {
      sb.write_char(' ')
    }
    sb.write_string(parts[j])
    j = j + 1
  }
  collapse_js_whitespace_trimmed(sb.to_string())
}

///|
fn scan_preview_blocks(
  source : String,
  allow_single_line_fence : Bool,
) -> (Array[PreviewBlock], Bool) {
  let len = source.length()
  let line_spans : Array[(Int32, Int32)] = []
  let mut line_start = 0
  let mut pos = 0
  while pos < len {
    if cu_at(source, pos) == 10 {
      line_spans.push((line_start, pos))
      line_start = pos + 1
    }
    pos = pos + 1
  }
  line_spans.push((line_start, len))
  let num_lines = line_spans.length()
  let single_line = num_lines == 1
  let blocks : Array[PreviewBlock] = []
  let mut in_fence_char = 0
  let mut in_fence_len = 0
  let mut fence_lines : Array[String] = []

  let mut i = 0
  while i < num_lines {
    let (ls, le0) = line_spans[i]
    let le = if le0 > ls && cu_at(source, le0 - 1) == 13 {
      le0 - 1
    } else {
      le0
    }
    let raw_line = sub_str(source, ls, le)
    if in_fence_char != 0 {
      match parse_fence_open(raw_line) {
        Some((fc, fl, rest)) if fc == in_fence_char &&
          fl >= in_fence_len &&
          js_trim(rest).length() == 0 => {
          let code = flush_fence_lines(fence_lines)
          fence_lines = []
          in_fence_char = 0
          in_fence_len = 0
          if code.length() > 0 {
            blocks.push(CodeBlock(code))
          }
        }
        _ => fence_lines.push(raw_line)
      }
      i = i + 1
      continue
    }

    if !single_line || allow_single_line_fence {
      match parse_fence_open(raw_line) {
        Some((fc, fl, rest)) if index_of_char(rest, 96, 0) < 0 => {
          in_fence_char = fc
          in_fence_len = fl
          fence_lines = []
          i = i + 1
          continue
        }
        _ => ()
      }
    }

    let (ta, tb) = js_trim_bounds(raw_line, 0, raw_line.length())
    if ta >= tb {
      if i < num_lines - 1 {
        blocks.push(BlankBlock)
      }
      i = i + 1
      continue
    }
    if is_thematic_break(raw_line) || is_table_separator_line(raw_line) {
      i = i + 1
      continue
    }
    blocks.push(LineBlock(raw_line))
    i = i + 1
  }

  if in_fence_char != 0 {
    let code = flush_fence_lines(fence_lines)
    if code.length() > 0 {
      blocks.push(CodeBlock(code))
    }
  }
  (blocks, single_line)
}

///|
fn strip_blockquote_prefix(s : String) -> (String, Bool) {
  let len = s.length()
  if len == 0 || cu_at(s, 0) != 62 {
    return (s, false)
  }
  let mut p = 0
  while p < len && cu_at(s, p) == 62 {
    p = p + 1
    if p < len && is_ascii_blank(cu_at(s, p)) {
      p = p + 1
    }
  }
  (sub_str(s, p, len), true)
}

///|
fn strip_alert_tag(s : String) -> String {
  let len = s.length()
  if len < 7 || cu_at(s, 0) != 91 || cu_at(s, 1) != 33 {
    return s
  }
  let tags : FixedArray[String] = [
    "NOTE]", "TIP]", "IMPORTANT]", "WARNING]", "CAUTION]",
  ]
  let mut t = 0
  while t < tags.length() {
    let tag = tags[t]
    if starts_with_ignore_ascii_case_at(s, 2, tag) {
      let after_bracket = 2 + tag.length()
      let mut p = after_bracket
      while p < len && is_ascii_blank(cu_at(s, p)) {
        p = p + 1
      }
      if p > after_bracket {
        return sub_str(s, p, len)
      }
    }
    t = t + 1
  }
  s
}

///|
fn match_task_list(s : String) -> (Bool, Int32)? {
  let len = s.length()
  if len < 6 {
    return None
  }
  let c0 = cu_at(s, 0)
  if c0 != 45 && c0 != 42 && c0 != 43 {
    return None
  }
  let mut p = 1
  while p < len && is_ascii_blank(cu_at(s, p)) {
    p = p + 1
  }
  if p == 1 || p + 3 >= len || cu_at(s, p) != 91 {
    return None
  }
  let box_char = cu_at(s, p + 1)
  if (box_char != 32 && box_char != 120 && box_char != 88) ||
    cu_at(s, p + 2) != 93 {
    return None
  }
  let after_box = p + 3
  let mut q = after_box
  while q < len && is_ascii_blank(cu_at(s, q)) {
    q = q + 1
  }
  if q == after_box {
    return None
  }
  Some((box_char == 120 || box_char == 88, q))
}

///|
fn match_bullet_list(s : String) -> Int32? {
  let len = s.length()
  if len < 2 {
    return None
  }
  let c0 = cu_at(s, 0)
  if c0 != 45 && c0 != 42 && c0 != 43 {
    return None
  }
  let mut p = 1
  while p < len && is_ascii_blank(cu_at(s, p)) {
    p = p + 1
  }
  if p == 1 {
    None
  } else {
    Some(p)
  }
}

///|
fn extract_table_cells(line : String) -> String? {
  let len = line.length()
  let (a, b) = js_trim_bounds(line, 0, len)
  if b - a < 3 || cu_at(line, a) != 124 || cu_at(line, b - 1) != 124 {
    return None
  }
  let inner_start = a + 1
  let inner_end = b - 1
  let cells : Array[String] = []
  let mut cell_start = inner_start
  let mut i = inner_start
  while i <= inner_end {
    if i == inner_end || cu_at(line, i) == 124 {
      let (ca, cb) = js_trim_bounds(line, cell_start, i)
      if cb > ca && !is_table_sep_cell_bounds(line, ca, cb) {
        cells.push(sub_str(line, ca, cb))
      }
      cell_start = i + 1
    }
    i = i + 1
  }
  if cells.length() == 0 {
    return None
  }
  let sb = StringBuilder()
  let mut j = 0
  while j < cells.length() {
    if j > 0 {
      sb.write_string(" \u{00B7} ")
    }
    sb.write_string(cells[j])
    j = j + 1
  }
  Some(sb.to_string())
}

///|
fn is_escaped_punct(cu : Int32) -> Bool {
  cu == 92 ||
  cu == 96 ||
  cu == 42 ||
  cu == 95 ||
  cu == 123 ||
  cu == 125 ||
  cu == 91 ||
  cu == 93 ||
  cu == 40 ||
  cu == 41 ||
  cu == 35 ||
  cu == 43 ||
  cu == 45 ||
  cu == 46 ||
  cu == 33 ||
  cu == 126
}

///|
fn escaped_char(source : String, index : Int32) -> String? {
  let len = source.length()
  if cu_at(source, index) != 92 || index + 1 >= len {
    return None
  }
  let next = cu_at(source, index + 1)
  if is_escaped_punct(next) {
    Some(sub_str(source, index + 1, index + 2))
  } else {
    None
  }
}

///|
fn read_mid_line_heading_marker(source : String, index : Int32) -> Int32 {
  let len = source.length()
  if cu_at(source, index) != 35 ||
    index == 0 ||
    !is_js_space(cu_at(source, index - 1)) {
    return index
  }
  let mut cursor = index
  while cursor < len && cu_at(source, cursor) == 35 {
    cursor = cursor + 1
  }
  let hash_count = cursor - index
  if hash_count < 2 || hash_count > 6 {
    return index
  }
  if cursor >= len || !is_ascii_blank(cu_at(source, cursor)) {
    return index
  }
  while cursor < len && is_ascii_blank(cu_at(source, cursor)) {
    cursor = cursor + 1
  }
  cursor
}

///|
fn is_fence_lang_char(cu : Int32) -> Bool {
  (cu >= 97 && cu <= 122) ||
  (cu >= 65 && cu <= 90) ||
  (cu >= 48 && cu <= 57) ||
  cu == 95 ||
  cu == 43 ||
  cu == 35 ||
  cu == 46 ||
  cu == 45
}

///|
fn read_flattened_fence(source : String, index : Int32) -> InlineToken? {
  let len = source.length()
  let mut tick_end = index
  while tick_end < len && cu_at(source, tick_end) == 96 {
    tick_end = tick_end + 1
  }
  let tick_count = tick_end - index
  if tick_count < 3 {
    return None
  }
  let mut p = tick_end
  while p < len && is_fence_lang_char(cu_at(source, p)) {
    p = p + 1
  }
  let blank_start = p
  while p < len && is_ascii_blank(cu_at(source, p)) {
    p = p + 1
  }
  if p == blank_start {
    return None
  }
  let content_start = p
  let fence = repeat_char('`', tick_count)
  let close = index_of_sub(source, fence, content_start)
  if close >= 0 {
    let text = js_trim(sub_str(source, content_start, close))
    if text.length() > 0 {
      return Some({ kind: Mark(Code), text, end: close + tick_count, })
    } else {
      return None
    }
  }
  let text = js_trim(sub_str(source, content_start, len))
  if text.length() > 0 {
    Some({ kind: Mark(Code), text, end: len, })
  } else {
    None
  }
}

///|
fn read_code(source : String, index : Int32) -> InlineToken? {
  let len = source.length()
  if cu_at(source, index) != 96 {
    return None
  }
  let mut tick_end = index
  while tick_end < len && cu_at(source, tick_end) == 96 {
    tick_end = tick_end + 1
  }
  let tick_count = tick_end - index
  if tick_count >= 3 {
    match read_flattened_fence(source, index) {
      Some(tok) => return Some(tok)
      None => ()
    }
  }
  let delimiter = repeat_char('`', tick_count)
  let mut cursor = tick_end
  while cursor < len {
    let close = index_of_sub(source, delimiter, cursor)
    if close < 0 {
      return None
    }
    let prev_tick = close > 0 && cu_at(source, close - 1) == 96
    let next_tick = close + tick_count < len &&
      cu_at(source, close + tick_count) == 96
    if prev_tick || next_tick {
      cursor = close + 1
      continue
    }
    if index_of_char(source, 10, tick_end) >= 0 &&
      index_of_char(source, 10, tick_end) < close {
      return None
    }
    let raw_len = close - tick_end
    let text = if tick_count > 1 &&
      raw_len >= 2 &&
      cu_at(source, tick_end) == 32 &&
      cu_at(source, close - 1) == 32 &&
      ({
        let (ta, tb) = js_trim_bounds(source, tick_end, close)
        tb > ta
      }) {
      sub_str(source, tick_end + 1, close - 1)
    } else {
      sub_str(source, tick_end, close)
    }
    if text.length() == 0 {
      return None
    }
    return Some({ kind: Mark(Code), text, end: close + tick_count, })
  }
  None
}

///|
fn line_boundary(source : String, from : Int32) -> Int32 {
  let nl = index_of_char(source, 10, from)
  if nl < 0 {
    source.length()
  } else {
    nl
  }
}

///|
fn edge_whitespace_bounds(s : String, start : Int32, end : Int32) -> Bool {
  if end <= start {
    false
  } else {
    is_js_space(cu_at(s, start)) || is_js_space(cu_at(s, end - 1))
  }
}

///|
fn read_wrapped(
  source : String,
  index : Int32,
  delimiter : String,
  mark : PreviewMarkKind,
) -> InlineToken? {
  if !starts_with_at(source, index, delimiter) {
    return None
  }
  let dlen = delimiter.length()
  let content_start = index + dlen
  let line_end = line_boundary(source, content_start)
  let mut cursor = content_start
  while cursor < line_end {
    let close = index_of_sub(source, delimiter, cursor)
    if close < 0 || close >= line_end {
      return None
    }
    if close > content_start &&
      !edge_whitespace_bounds(source, content_start, close) {
      return Some({
        kind: Mark(mark),
        text: sub_str(source, content_start, close),
        end: close + dlen,
      })
    }
    cursor = close + dlen
  }
  None
}

///|
fn read_media(source : String, index : Int32) -> InlineToken? {
  let len = source.length()
  let image = cu_at(source, index) == 33
  let start = if image { index + 1 } else { index }
  if start >= len || cu_at(source, start) != 91 {
    return None
  }
  let label_end = index_of_char(source, 93, start + 1)
  if label_end < 0 || label_end + 1 >= len || cu_at(source, label_end + 1) != 40 {
    return None
  }
  let url_end = index_of_char(source, 41, label_end + 2)
  if url_end < 0 {
    return None
  }
  let nl_text = index_of_char(source, 10, start + 1)
  if nl_text >= 0 && nl_text < label_end {
    return None
  }
  let nl_url = index_of_char(source, 10, label_end + 2)
  if nl_url >= 0 && nl_url < url_end {
    return None
  }
  if !image {
    let (ta, tb) = js_trim_bounds(source, start + 1, label_end)
    if ta >= tb {
      return None
    }
  } else {
    let (ua, ub) = js_trim_bounds(source, label_end + 2, url_end)
    if ua >= ub {
      return None
    }
  }
  Some({
    kind: if image {
      Image
    } else {
      Link
    },
    text: sub_str(source, start + 1, label_end),
    end: url_end + 1,
  })
}

///|
fn read_autolink(source : String, index : Int32) -> InlineToken? {
  let len = source.length()
  if cu_at(source, index) != 60 {
    return None
  }
  let after_lt = index + 1
  let host_start = if starts_with_at(source, after_lt, "https://") {
    after_lt + 8
  } else if starts_with_at(source, after_lt, "http://") {
    after_lt + 7
  } else {
    return None
  }
  let mut p = host_start
  while p < len {
    let c = cu_at(source, p)
    if is_js_space(c) || c == 60 || c == 62 {
      break
    }
    p = p + 1
  }
  if p == host_start || p >= len || cu_at(source, p) != 62 {
    return None
  }
  Some({ kind: Autolink, text: sub_str(source, after_lt, p), end: p + 1, })
}

///|
fn word_code_unit_at(source : String, index : Int32) -> Bool {
  if index < 0 || index >= source.length() {
    return false
  }
  let cu = cu_at(source, index)
  if cu == 95 {
    return true
  }
  if cu >= 0xD800 && cu <= 0xDFFF {
    return false
  }
  is_unicode_letter(cu) || is_unicode_number(cu)
}

///|
fn read_emphasis(source : String, index : Int32) -> InlineToken? {
  let len = source.length()
  let marker = cu_at(source, index)
  if marker != 42 && marker != 95 {
    return None
  }
  if marker == 95 && word_code_unit_at(source, index - 1) {
    return None
  }
  if index + 1 < len && cu_at(source, index + 1) == marker {
    return None
  }
  let line_end = line_boundary(source, index + 1)
  let mut cursor = index + 1
  while cursor < line_end {
    if cu_at(source, cursor) != marker ||
      (cursor + 1 < len && cu_at(source, cursor + 1) == marker) ||
      cu_at(source, cursor - 1) == marker {
      cursor = cursor + 1
      continue
    }
    if marker == 95 && word_code_unit_at(source, cursor + 1) {
      cursor = cursor + 1
      continue
    }
    if cursor > index + 1 && !edge_whitespace_bounds(source, index + 1, cursor) {
      return Some({
        kind: Mark(Em),
        text: sub_str(source, index + 1, cursor),
        end: cursor + 1,
      })
    }
    cursor = cursor + 1
  }
  None
}

///|
fn read_token(source : String, index : Int32) -> InlineToken? {
  let cu = cu_at(source, index)
  if cu == 96 {
    return read_code(source, index)
  }
  if cu == 42 {
    match read_wrapped(source, index, "***", Strong) {
      Some(t) => return Some(t)
      None => ()
    }
    match read_wrapped(source, index, "**", Strong) {
      Some(t) => return Some(t)
      None => ()
    }
    return read_emphasis(source, index)
  }
  if cu == 95 {
    match read_wrapped(source, index, "___", Strong) {
      Some(t) => return Some(t)
      None => ()
    }
    match read_wrapped(source, index, "__", Strong) {
      Some(t) => return Some(t)
      None => ()
    }
    return read_emphasis(source, index)
  }
  if cu == 126 {
    return read_wrapped(source, index, "~~", Strike)
  }
  if cu == 33 || cu == 91 {
    return read_media(source, index)
  }
  if cu == 60 {
    return read_autolink(source, index)
  }
  None
}

///|
fn mark_to_string(mark : PreviewMarkKind) -> String {
  match mark {
    Text => "text"
    Strong => "strong"
    Em => "em"
    Code => "code"
    Strike => "strike"
  }
}

///|
fn merge_segments(
  segments : Array[RawPreviewSegment],
) -> Array[RawPreviewSegment] {
  let merged : Array[RawPreviewSegment] = []
  let mut i = 0
  while i < segments.length() {
    let seg = segments[i]
    if seg.text.length() > 0 {
      let mlen = merged.length()
      if mlen > 0 && merged[mlen - 1].mark == seg.mark {
        merged[mlen - 1] = {
          mark: seg.mark,
          text: merged[mlen - 1].text + seg.text,
        }
      } else {
        merged.push({ mark: seg.mark, text: seg.text, })
      }
    }
    i = i + 1
  }
  merged
}

///|
fn append_all_segments(
  dst : Array[RawPreviewSegment],
  src : Array[RawPreviewSegment],
) -> Unit {
  let mut i = 0
  while i < src.length() {
    dst.push(src[i])
    i = i + 1
  }
}

///|
fn parse_inline(
  source : String,
  base_mark : PreviewMarkKind,
) -> Array[RawPreviewSegment] {
  let len = source.length()
  let segments : Array[RawPreviewSegment] = []
  let base_str = mark_to_string(base_mark)
  let mut text_start = 0
  let mut index = 0

  while index < len {
    match escaped_char(source, index) {
      Some(esc) => {
        if index > text_start {
          segments.push({
            mark: base_str,
            text: sub_str(source, text_start, index),
          })
        }
        segments.push({ mark: base_str, text: esc, })
        index = index + 2
        text_start = index
        continue
      }
      None => ()
    }

    let mid_heading_end = read_mid_line_heading_marker(source, index)
    if mid_heading_end > index {
      if index > text_start {
        segments.push({
          mark: base_str,
          text: sub_str(source, text_start, index),
        })
      }
      index = mid_heading_end
      text_start = index
      continue
    }

    match read_token(source, index) {
      None => index = index + 1
      Some(token) => {
        if index > text_start {
          segments.push({
            mark: base_str,
            text: sub_str(source, text_start, index),
          })
        }
        match token.kind {
          Link =>
            append_all_segments(segments, parse_inline(token.text, base_mark))
          Image =>
            if js_trim(token.text).length() > 0 {
              append_all_segments(segments, parse_inline(token.text, base_mark))
            } else {
              segments.push({ mark: base_str, text: "[Image]", })
            }
          Autolink => segments.push({ mark: base_str, text: token.text, })
          Mark(Code) => segments.push({ mark: "code", text: token.text, })
          Mark(m) => append_all_segments(segments, parse_inline(token.text, m))
        }
        index = token.end
        text_start = index
      }
    }
  }
  if len > text_start {
    segments.push({ mark: base_str, text: sub_str(source, text_start, len), })
  }
  merge_segments(segments)
}

///|
fn parse_preview_line(
  raw_line : String,
  single_line : Bool,
) -> Array[RawPreviewSegment] {
  let mut line = raw_line
  let trimmed_start = js_trim_start(line)
  if trimmed_start.length() > 0 && cu_at(trimmed_start, 0) == 62 {
    let (after_bq, _) = strip_blockquote_prefix(trimmed_start)
    line = strip_alert_tag(after_bq)
    if js_trim(line).length() == 0 ||
      is_thematic_break(line) ||
      is_table_separator_line(line) {
      return []
    }
  }

  let ts = js_trim_start(line)
  if single_line && starts_with_at(ts, 0, "```") {
    match read_flattened_fence(ts, 0) {
      Some(fence) => {
        let rest = js_trim_start(sub_str(ts, fence.end, ts.length()))
        if rest.length() > 0 {
          let out : Array[RawPreviewSegment] = [
            { mark: "code", text: fence.text, },
            { mark: "text", text: " ", },
          ]
          append_all_segments(out, parse_inline(rest, Text))
          return out
        } else {
          return [{ mark: "code", text: fence.text, }]
        }
      }
      None => ()
    }
  }

  match extract_atx_heading(ts) {
    Some(heading_body) => {
      if single_line {
        let break_index = find_flattened_heading_break(heading_body)
        if break_index > 0 {
          let head_part = js_trim_end(sub_str(heading_body, 0, break_index))
          let rest_part = js_trim_start(
            sub_str(heading_body, break_index, heading_body.length()),
          )
          let out = parse_inline(head_part, Strong)
          out.push({ mark: "text", text: " ", })
          append_all_segments(out, parse_preview_line(rest_part, true))
          return out
        }
      }
      return parse_inline(heading_body, Strong)
    }
    None => ()
  }

  match match_task_list(ts) {
    Some((checked, end_idx)) => {
      let marker = if checked { "\u{2611} " } else { "\u{2610} " }
      let out : Array[RawPreviewSegment] = [{ mark: "text", text: marker, }]
      append_all_segments(
        out,
        parse_inline(sub_str(ts, end_idx, ts.length()), Text),
      )
      return out
    }
    None => ()
  }

  match match_bullet_list(ts) {
    Some(end_idx) => {
      let out : Array[RawPreviewSegment] = [
        { mark: "text", text: "\u{2022} ", },
      ]
      append_all_segments(
        out,
        parse_inline(sub_str(ts, end_idx, ts.length()), Text),
      )
      return out
    }
    None => ()
  }

  match extract_table_cells(line) {
    Some(table_cells) => parse_inline(table_cells, Text)
    None => parse_inline(line, Text)
  }
}

///|
fn strip_conflicting_strong_delimiters(text : String) -> String {
  let len = text.length()
  let sb = StringBuilder()
  let mut chunk_start = 0
  let mut index = 0
  while index < len {
    match read_code(text, index) {
      Some(code) => {
        index = code.end
        continue
      }
      None => ()
    }
    if starts_with_at(text, index, "**") || starts_with_at(text, index, "__") {
      if index > chunk_start {
        sb.write_string(sub_str(text, chunk_start, index))
      }
      index = index + 2
      chunk_start = index
      continue
    }
    index = index + 1
  }
  if chunk_start == 0 {
    text
  } else {
    if len > chunk_start {
      sb.write_string(sub_str(text, chunk_start, len))
    }
    sb.to_string()
  }
}

///|
fn wrap_inline_code(code : String) -> String {
  let len = code.length()
  let mut longest = 0
  let mut current = 0
  let mut i = 0
  while i < len {
    if cu_at(code, i) == 96 {
      current = current + 1
      if current > longest {
        longest = current
      }
    } else {
      current = 0
    }
    i = i + 1
  }
  let fence = repeat_char('`', longest + 1)
  let needs_space = len > 0 &&
    (cu_at(code, 0) == 96 || cu_at(code, len - 1) == 96)
  if needs_space {
    fence + " " + code + " " + fence
  } else {
    fence + code + fence
  }
}

///|
fn normalize_single_line(line : String) -> String {
  let mut text = line
  let (after_bq, had_bq) = strip_blockquote_prefix(text)
  if had_bq {
    text = js_trim(after_bq)
    text = js_trim(strip_alert_tag(text))
    if text.length() == 0 ||
      is_thematic_break(text) ||
      is_table_separator_line(text) {
      return ""
    }
  }

  match extract_atx_heading(text) {
    Some(heading) => {
      let inner = collapse_js_whitespace_trimmed(
        strip_conflicting_strong_delimiters(heading),
      )
      return if inner.length() > 0 { "**" + inner + "**" } else { "" }
    }
    None => ()
  }

  match match_task_list(text) {
    Some((checked, end_idx)) => {
      let marker = if checked { "\u{2611}" } else { "\u{2610}" }
      let rest = collapse_js_whitespace_trimmed(
        sub_str(text, end_idx, text.length()),
      )
      return if rest.length() > 0 { marker + " " + rest } else { "" }
    }
    None => ()
  }

  match match_bullet_list(text) {
    Some(end_idx) => {
      let rest = collapse_js_whitespace_trimmed(
        sub_str(text, end_idx, text.length()),
      )
      return if rest.length() > 0 { "\u{2022} " + rest } else { "" }
    }
    None => ()
  }

  match extract_table_cells(text) {
    Some(table_cells) => table_cells
    None => collapse_js_whitespace_trimmed(text)
  }
}

///|
fn normalize_markdown_to_preview_line(source : String) -> String {
  let (blocks, _) = scan_preview_blocks(source, true)
  let parts : Array[String] = []
  let mut i = 0
  while i < blocks.length() {
    match blocks[i] {
      BlankBlock => ()
      CodeBlock(code) => parts.push(wrap_inline_code(code))
      LineBlock(line) => {
        let normalized = normalize_single_line(js_trim(line))
        if normalized.length() > 0 {
          parts.push(normalized)
        }
      }
    }
    i = i + 1
  }
  if parts.length() == 0 {
    return ""
  }
  let sb = StringBuilder()
  let mut j = 0
  while j < parts.length() {
    if j > 0 {
      sb.write_char(' ')
    }
    sb.write_string(parts[j])
    j = j + 1
  }
  collapse_ascii_blanks_trimmed(sb.to_string())
}

///|
fn find_unclosed_inline_delimiter(
  source : String,
  limit : Int32,
) -> OpenDelimiter? {
  let len = source.length()
  let mut index = 0
  while index < limit && index < len {
    if cu_at(source, index) == 92 && index + 1 < len {
      index = index + 2
      continue
    }
    match read_token(source, index) {
      Some(token) => {
        if token.end <= limit {
          index = token.end
          continue
        }
        if starts_with_at(source, index, "**") {
          return Some({ start: index, delim: "**", })
        }
        if starts_with_at(source, index, "__") {
          return Some({ start: index, delim: "__", })
        }
        if starts_with_at(source, index, "~~") {
          return Some({ start: index, delim: "~~", })
        }
        if cu_at(source, index) == 96 {
          let mut tick_end = index
          while tick_end < len && cu_at(source, tick_end) == 96 {
            tick_end = tick_end + 1
          }
          return Some({
            start: index,
            delim: repeat_char('`', tick_end - index),
          })
        }
        return None
      }
      None => index = index + 1
    }
  }
  None
}

///|
fn truncate_preview_balanced(normalized : String, max_length : Int32) -> String {
  if normalized.length() <= max_length {
    return normalized
  }
  match find_unclosed_inline_delimiter(normalized, max_length - 3) {
    None => slice_code_units_safe(normalized, max_length - 3) + "..."
    Some(open) => {
      let dlen = open.delim.length()
      let budget = max_length - 3 - dlen
      if budget <= open.start + dlen {
        js_trim_end(slice_code_units_safe(normalized, open.start)) + "..."
      } else {
        js_trim_end(slice_code_units_safe(normalized, budget)) +
        "..." +
        open.delim
      }
    }
  }
}

///|
#export_name("prepareBodyForPreviewLabel")
pub fn prepare_body_for_preview_label(body : String) -> String {
  let without_head = without_discussion_heads(body)
  let base = if without_head.length() == 0 { body } else { without_head }
  strip_comment_header_for_preview(base)
}

///|
#export_name("finalizeLabeledPreview")
pub fn finalize_labeled_preview(labeled : String) -> String {
  let normalized = postgres_json_text(
    normalize_markdown_to_preview_line(labeled),
  )
  truncate_preview_balanced(normalized, 240)
}

///|
#export_name("compactMessageBodyPreviewPlain")
pub fn compact_message_body_preview_plain(body : String) -> String {
  finalize_labeled_preview(prepare_body_for_preview_label(body))
}

///|
fn inline_preview_segments_array(source : String) -> Array[RawPreviewSegment] {
  let cleaned = strip_comment_header_for_preview(source)
  if cleaned.length() == 0 {
    return []
  }
  let (blocks, single_line) = scan_preview_blocks(cleaned, false)
  let segments : Array[RawPreviewSegment] = []
  let mut emitted_line = false

  let mut i = 0
  while i < blocks.length() {
    match blocks[i] {
      BlankBlock =>
        if emitted_line {
          segments.push({ mark: "text", text: "\n", })
        }
      CodeBlock(code) => {
        if emitted_line {
          segments.push({ mark: "text", text: "\n", })
        }
        emitted_line = true
        segments.push({ mark: "code", text: code, })
      }
      LineBlock(line) => {
        let line_segments = parse_preview_line(line, single_line)
        if line_segments.length() > 0 {
          if emitted_line {
            segments.push({ mark: "text", text: "\n", })
          }
          emitted_line = true
          append_all_segments(segments, line_segments)
        }
      }
    }
    i = i + 1
  }
  merge_segments(segments)
}

///|
#export_name("inlinePreviewSegmentsCore")
pub fn inline_preview_segments_core(
  source : String,
) -> FixedArray[RawPreviewSegment] {
  FixedArray::from_array(inline_preview_segments_array(source))
}

///|
#export_name("plainPreviewText")
pub fn plain_preview_text(source : String) -> String {
  let segs = inline_preview_segments_array(source)
  if segs.length() == 0 {
    return ""
  }
  let sb = StringBuilder()
  let mut i = 0
  while i < segs.length() {
    sb.write_string(segs[i].text)
    i = i + 1
  }
  collapse_js_whitespace_trimmed(sb.to_string())
}
