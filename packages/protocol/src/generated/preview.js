// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
function _M0TP37xmatrix13protocol__mbt7preview22PageBriefingWindowSpec(param0, param1, param2) {
  this.key = param0;
  this.hours = param1;
  this.everyMs = param2;
}
function _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Mark(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Mark.prototype.$tag = 0;
function _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Link() {}
_M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Link.prototype.$tag = 1;
var _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Link__ = new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Link();
function _M0DTP37xmatrix13protocol__mbt7preview9TokenKind5Image() {}
_M0DTP37xmatrix13protocol__mbt7preview9TokenKind5Image.prototype.$tag = 2;
var _M0DTP37xmatrix13protocol__mbt7preview9TokenKind5Image__ = new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind5Image();
function _M0DTP37xmatrix13protocol__mbt7preview9TokenKind8Autolink() {}
_M0DTP37xmatrix13protocol__mbt7preview9TokenKind8Autolink.prototype.$tag = 3;
var _M0DTP37xmatrix13protocol__mbt7preview9TokenKind8Autolink__ = new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind8Autolink();
function _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(param0, param1) {
  this.mark = param0;
  this.text = param1;
}
function $oob() {
  throw new Error("Index out of bounds");
}
class $PanicError extends Error {}
function $panic(message) {
  throw new $PanicError(message);
}
function _M0TPB13StringBuilder(param0) {
  this.val = param0;
}
function _M0TPC16string10StringView(param0, param1, param2) {
  this.str = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FPB19int__to__string__js = (x, radix) => {
  return x.toString(radix);
};
function $make_array_len_and_init(a, b) {
  const arr = new Array(a);
  arr.fill(b);
  return arr;
}
function _M0TPB5ArrayGsE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUiiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview12PreviewBlockE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock9CodeBlock(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock9CodeBlock.prototype.$tag = 0;
function _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock9LineBlock(param0) {
  this._0 = param0;
}
_M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock9LineBlock.prototype.$tag = 1;
function _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock10BlankBlock() {}
_M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock10BlankBlock.prototype.$tag = 2;
var _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock10BlankBlock__ = new _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock10BlankBlock();
function _M0TP37xmatrix13protocol__mbt7preview11InlineToken(param0, param1, param2) {
  this.kind = param0;
  this.text = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix13protocol__mbt7preview13OpenDelimiter(param0, param1) {
  this.start = param0;
  this.delim = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TP37xmatrix13protocol__mbt7preview23PageBriefingWindowRange(param0, param1) {
  this.from = param0;
  this.to = param1;
}
function _M0TP37xmatrix13protocol__mbt7preview17RawNornNamedBlock(param0, param1, param2) {
  this.name = param0;
  this.edition = param1;
  this.problem = param2;
}
function _M0TP37xmatrix13protocol__mbt7preview17RawNornFactsBlock(param0, param1, param2) {
  this.typeName = param0;
  this.edition = param1;
  this.problem = param2;
}
function _M0TP37xmatrix13protocol__mbt7preview21NornMessageProgramRef(param0, param1) {
  this.messageId = param0;
  this.blockIndex = param1;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FP37xmatrix13protocol__mbt7preview23unicode__letter__ranges = [65, 90, 97, 122, 170, 170, 181, 181, 186, 186, 192, 214, 216, 246, 248, 705, 710, 721, 736, 740, 748, 748, 750, 750, 880, 884, 886, 887, 890, 893, 895, 895, 902, 902, 904, 906, 908, 908, 910, 929, 931, 1013, 1015, 1153, 1162, 1327, 1329, 1366, 1369, 1369, 1376, 1416, 1488, 1514, 1519, 1522, 1568, 1610, 1646, 1647, 1649, 1747, 1749, 1749, 1765, 1766, 1774, 1775, 1786, 1788, 1791, 1791, 1808, 1808, 1810, 1839, 1869, 1957, 1969, 1969, 1994, 2026, 2036, 2037, 2042, 2042, 2048, 2069, 2074, 2074, 2084, 2084, 2088, 2088, 2112, 2136, 2144, 2154, 2160, 2183, 2185, 2191, 2208, 2249, 2308, 2361, 2365, 2365, 2384, 2384, 2392, 2401, 2417, 2432, 2437, 2444, 2447, 2448, 2451, 2472, 2474, 2480, 2482, 2482, 2486, 2489, 2493, 2493, 2510, 2510, 2524, 2525, 2527, 2529, 2544, 2545, 2556, 2556, 2565, 2570, 2575, 2576, 2579, 2600, 2602, 2608, 2610, 2611, 2613, 2614, 2616, 2617, 2649, 2652, 2654, 2654, 2674, 2676, 2693, 2701, 2703, 2705, 2707, 2728, 2730, 2736, 2738, 2739, 2741, 2745, 2749, 2749, 2768, 2768, 2784, 2785, 2809, 2809, 2821, 2828, 2831, 2832, 2835, 2856, 2858, 2864, 2866, 2867, 2869, 2873, 2877, 2877, 2908, 2909, 2911, 2913, 2929, 2929, 2947, 2947, 2949, 2954, 2958, 2960, 2962, 2965, 2969, 2970, 2972, 2972, 2974, 2975, 2979, 2980, 2984, 2986, 2990, 3001, 3024, 3024, 3077, 3084, 3086, 3088, 3090, 3112, 3114, 3129, 3133, 3133, 3160, 3162, 3164, 3165, 3168, 3169, 3200, 3200, 3205, 3212, 3214, 3216, 3218, 3240, 3242, 3251, 3253, 3257, 3261, 3261, 3292, 3294, 3296, 3297, 3313, 3314, 3332, 3340, 3342, 3344, 3346, 3386, 3389, 3389, 3406, 3406, 3412, 3414, 3423, 3425, 3450, 3455, 3461, 3478, 3482, 3505, 3507, 3515, 3517, 3517, 3520, 3526, 3585, 3632, 3634, 3635, 3648, 3654, 3713, 3714, 3716, 3716, 3718, 3722, 3724, 3747, 3749, 3749, 3751, 3760, 3762, 3763, 3773, 3773, 3776, 3780, 3782, 3782, 3804, 3807, 3840, 3840, 3904, 3911, 3913, 3948, 3976, 3980, 4096, 4138, 4159, 4159, 4176, 4181, 4186, 4189, 4193, 4193, 4197, 4198, 4206, 4208, 4213, 4225, 4238, 4238, 4256, 4293, 4295, 4295, 4301, 4301, 4304, 4346, 4348, 4680, 4682, 4685, 4688, 4694, 4696, 4696, 4698, 4701, 4704, 4744, 4746, 4749, 4752, 4784, 4786, 4789, 4792, 4798, 4800, 4800, 4802, 4805, 4808, 4822, 4824, 4880, 4882, 4885, 4888, 4954, 4992, 5007, 5024, 5109, 5112, 5117, 5121, 5740, 5743, 5759, 5761, 5786, 5792, 5866, 5873, 5880, 5888, 5905, 5919, 5937, 5952, 5969, 5984, 5996, 5998, 6000, 6016, 6067, 6103, 6103, 6108, 6108, 6176, 6264, 6272, 6276, 6279, 6312, 6314, 6314, 6320, 6389, 6400, 6430, 6480, 6509, 6512, 6516, 6528, 6571, 6576, 6601, 6656, 6678, 6688, 6740, 6823, 6823, 6917, 6963, 6981, 6988, 7043, 7072, 7086, 7087, 7098, 7141, 7168, 7203, 7245, 7247, 7258, 7293, 7296, 7306, 7312, 7354, 7357, 7359, 7401, 7404, 7406, 7411, 7413, 7414, 7418, 7418, 7424, 7615, 7680, 7957, 7960, 7965, 7968, 8005, 8008, 8013, 8016, 8023, 8025, 8025, 8027, 8027, 8029, 8029, 8031, 8061, 8064, 8116, 8118, 8124, 8126, 8126, 8130, 8132, 8134, 8140, 8144, 8147, 8150, 8155, 8160, 8172, 8178, 8180, 8182, 8188, 8305, 8305, 8319, 8319, 8336, 8348, 8450, 8450, 8455, 8455, 8458, 8467, 8469, 8469, 8473, 8477, 8484, 8484, 8486, 8486, 8488, 8488, 8490, 8493, 8495, 8505, 8508, 8511, 8517, 8521, 8526, 8526, 8579, 8580, 11264, 11492, 11499, 11502, 11506, 11507, 11520, 11557, 11559, 11559, 11565, 11565, 11568, 11623, 11631, 11631, 11648, 11670, 11680, 11686, 11688, 11694, 11696, 11702, 11704, 11710, 11712, 11718, 11720, 11726, 11728, 11734, 11736, 11742, 11823, 11823, 12293, 12294, 12337, 12341, 12347, 12348, 12353, 12438, 12445, 12447, 12449, 12538, 12540, 12543, 12549, 12591, 12593, 12686, 12704, 12735, 12784, 12799, 13312, 19903, 19968, 42124, 42192, 42237, 42240, 42508, 42512, 42527, 42538, 42539, 42560, 42606, 42623, 42653, 42656, 42725, 42775, 42783, 42786, 42888, 42891, 42972, 42993, 43009, 43011, 43013, 43015, 43018, 43020, 43042, 43072, 43123, 43138, 43187, 43250, 43255, 43259, 43259, 43261, 43262, 43274, 43301, 43312, 43334, 43360, 43388, 43396, 43442, 43471, 43471, 43488, 43492, 43494, 43503, 43514, 43518, 43520, 43560, 43584, 43586, 43588, 43595, 43616, 43638, 43642, 43642, 43646, 43695, 43697, 43697, 43701, 43702, 43705, 43709, 43712, 43712, 43714, 43714, 43739, 43741, 43744, 43754, 43762, 43764, 43777, 43782, 43785, 43790, 43793, 43798, 43808, 43814, 43816, 43822, 43824, 43866, 43868, 43881, 43888, 44002, 44032, 55203, 55216, 55238, 55243, 55291, 63744, 64109, 64112, 64217, 64256, 64262, 64275, 64279, 64285, 64285, 64287, 64296, 64298, 64310, 64312, 64316, 64318, 64318, 64320, 64321, 64323, 64324, 64326, 64433, 64467, 64829, 64848, 64911, 64914, 64967, 65008, 65019, 65136, 65140, 65142, 65276, 65313, 65338, 65345, 65370, 65382, 65470, 65474, 65479, 65482, 65487, 65490, 65495, 65498, 65500, 65536, 65547, 65549, 65574, 65576, 65594, 65596, 65597, 65599, 65613, 65616, 65629, 65664, 65786, 66176, 66204, 66208, 66256, 66304, 66335, 66349, 66368, 66370, 66377, 66384, 66421, 66432, 66461, 66464, 66499, 66504, 66511, 66560, 66717, 66736, 66771, 66776, 66811, 66816, 66855, 66864, 66915, 66928, 66938, 66940, 66954, 66956, 66962, 66964, 66965, 66967, 66977, 66979, 66993, 66995, 67001, 67003, 67004, 67008, 67059, 67072, 67382, 67392, 67413, 67424, 67431, 67456, 67461, 67463, 67504, 67506, 67514, 67584, 67589, 67592, 67592, 67594, 67637, 67639, 67640, 67644, 67644, 67647, 67669, 67680, 67702, 67712, 67742, 67808, 67826, 67828, 67829, 67840, 67861, 67872, 67897, 67904, 67929, 67968, 68023, 68030, 68031, 68096, 68096, 68112, 68115, 68117, 68119, 68121, 68149, 68192, 68220, 68224, 68252, 68288, 68295, 68297, 68324, 68352, 68405, 68416, 68437, 68448, 68466, 68480, 68497, 68608, 68680, 68736, 68786, 68800, 68850, 68864, 68899, 68938, 68965, 68975, 68997, 69248, 69289, 69296, 69297, 69314, 69319, 69376, 69404, 69415, 69415, 69424, 69445, 69488, 69505, 69552, 69572, 69600, 69622, 69635, 69687, 69745, 69746, 69749, 69749, 69763, 69807, 69840, 69864, 69891, 69926, 69956, 69956, 69959, 69959, 69968, 70002, 70006, 70006, 70019, 70066, 70081, 70084, 70106, 70106, 70108, 70108, 70144, 70161, 70163, 70187, 70207, 70208, 70272, 70278, 70280, 70280, 70282, 70285, 70287, 70301, 70303, 70312, 70320, 70366, 70405, 70412, 70415, 70416, 70419, 70440, 70442, 70448, 70450, 70451, 70453, 70457, 70461, 70461, 70480, 70480, 70493, 70497, 70528, 70537, 70539, 70539, 70542, 70542, 70544, 70581, 70583, 70583, 70609, 70609, 70611, 70611, 70656, 70708, 70727, 70730, 70751, 70753, 70784, 70831, 70852, 70853, 70855, 70855, 71040, 71086, 71128, 71131, 71168, 71215, 71236, 71236, 71296, 71338, 71352, 71352, 71424, 71450, 71488, 71494, 71680, 71723, 71840, 71903, 71935, 71942, 71945, 71945, 71948, 71955, 71957, 71958, 71960, 71983, 71999, 71999, 72001, 72001, 72096, 72103, 72106, 72144, 72161, 72161, 72163, 72163, 72192, 72192, 72203, 72242, 72250, 72250, 72272, 72272, 72284, 72329, 72349, 72349, 72368, 72440, 72640, 72672, 72704, 72712, 72714, 72750, 72768, 72768, 72818, 72847, 72960, 72966, 72968, 72969, 72971, 73008, 73030, 73030, 73056, 73061, 73063, 73064, 73066, 73097, 73112, 73112, 73136, 73179, 73440, 73458, 73474, 73474, 73476, 73488, 73490, 73523, 73648, 73648, 73728, 74649, 74880, 75075, 77712, 77808, 77824, 78895, 78913, 78918, 78944, 82938, 82944, 83526, 90368, 90397, 92160, 92728, 92736, 92766, 92784, 92862, 92880, 92909, 92928, 92975, 92992, 92995, 93027, 93047, 93053, 93071, 93504, 93548, 93760, 93823, 93856, 93880, 93883, 93907, 93952, 94026, 94032, 94032, 94099, 94111, 94176, 94177, 94179, 94179, 94194, 94195, 94208, 101589, 101631, 101662, 101760, 101874, 110576, 110579, 110581, 110587, 110589, 110590, 110592, 110882, 110898, 110898, 110928, 110930, 110933, 110933, 110948, 110951, 110960, 111355, 113664, 113770, 113776, 113788, 113792, 113800, 113808, 113817, 119808, 119892, 119894, 119964, 119966, 119967, 119970, 119970, 119973, 119974, 119977, 119980, 119982, 119993, 119995, 119995, 119997, 120003, 120005, 120069, 120071, 120074, 120077, 120084, 120086, 120092, 120094, 120121, 120123, 120126, 120128, 120132, 120134, 120134, 120138, 120144, 120146, 120485, 120488, 120512, 120514, 120538, 120540, 120570, 120572, 120596, 120598, 120628, 120630, 120654, 120656, 120686, 120688, 120712, 120714, 120744, 120746, 120770, 120772, 120779, 122624, 122654, 122661, 122666, 122928, 122989, 123136, 123180, 123191, 123197, 123214, 123214, 123536, 123565, 123584, 123627, 124112, 124139, 124368, 124397, 124400, 124400, 124608, 124638, 124640, 124642, 124644, 124645, 124647, 124653, 124656, 124660, 124670, 124671, 124896, 124902, 124904, 124907, 124909, 124910, 124912, 124926, 124928, 125124, 125184, 125251, 125259, 125259, 126464, 126467, 126469, 126495, 126497, 126498, 126500, 126500, 126503, 126503, 126505, 126514, 126516, 126519, 126521, 126521, 126523, 126523, 126530, 126530, 126535, 126535, 126537, 126537, 126539, 126539, 126541, 126543, 126545, 126546, 126548, 126548, 126551, 126551, 126553, 126553, 126555, 126555, 126557, 126557, 126559, 126559, 126561, 126562, 126564, 126564, 126567, 126570, 126572, 126578, 126580, 126583, 126585, 126588, 126590, 126590, 126592, 126601, 126603, 126619, 126625, 126627, 126629, 126633, 126635, 126651, 131072, 173791, 173824, 178205, 178208, 183981, 183984, 191456, 191472, 192093, 194560, 195101, 196608, 201546, 201552, 210041];
var _M0FP37xmatrix13protocol__mbt7preview23unicode__number__ranges = [48, 57, 178, 179, 185, 185, 188, 190, 1632, 1641, 1776, 1785, 1984, 1993, 2406, 2415, 2534, 2543, 2548, 2553, 2662, 2671, 2790, 2799, 2918, 2927, 2930, 2935, 3046, 3058, 3174, 3183, 3192, 3198, 3302, 3311, 3416, 3422, 3430, 3448, 3558, 3567, 3664, 3673, 3792, 3801, 3872, 3891, 4160, 4169, 4240, 4249, 4969, 4988, 5870, 5872, 6112, 6121, 6128, 6137, 6160, 6169, 6470, 6479, 6608, 6618, 6784, 6793, 6800, 6809, 6992, 7001, 7088, 7097, 7232, 7241, 7248, 7257, 8304, 8304, 8308, 8313, 8320, 8329, 8528, 8578, 8581, 8585, 9312, 9371, 9450, 9471, 10102, 10131, 11517, 11517, 12295, 12295, 12321, 12329, 12344, 12346, 12690, 12693, 12832, 12841, 12872, 12879, 12881, 12895, 12928, 12937, 12977, 12991, 42528, 42537, 42726, 42735, 43056, 43061, 43216, 43225, 43264, 43273, 43472, 43481, 43504, 43513, 43600, 43609, 44016, 44025, 65296, 65305, 65799, 65843, 65856, 65912, 65930, 65931, 66273, 66299, 66336, 66339, 66369, 66369, 66378, 66378, 66513, 66517, 66720, 66729, 67672, 67679, 67705, 67711, 67751, 67759, 67835, 67839, 67862, 67867, 68028, 68029, 68032, 68047, 68050, 68095, 68160, 68168, 68221, 68222, 68253, 68255, 68331, 68335, 68440, 68447, 68472, 68479, 68521, 68527, 68858, 68863, 68912, 68921, 68928, 68937, 69216, 69246, 69405, 69414, 69457, 69460, 69573, 69579, 69714, 69743, 69872, 69881, 69942, 69951, 70096, 70105, 70113, 70132, 70384, 70393, 70736, 70745, 70864, 70873, 71248, 71257, 71360, 71369, 71376, 71395, 71472, 71483, 71904, 71922, 72016, 72025, 72688, 72697, 72784, 72812, 73040, 73049, 73120, 73129, 73184, 73193, 73552, 73561, 73664, 73684, 74752, 74862, 90416, 90425, 92768, 92777, 92864, 92873, 93008, 93017, 93019, 93025, 93552, 93561, 93824, 93846, 94196, 94198, 118000, 118009, 119488, 119507, 119520, 119539, 119648, 119672, 120782, 120831, 123200, 123209, 123632, 123641, 124144, 124153, 124401, 124410, 125127, 125135, 125264, 125273, 126065, 126123, 126125, 126127, 126129, 126132, 126209, 126253, 126255, 126269, 127232, 127244, 130032, 130041];
var _M0FP37xmatrix13protocol__mbt7preview20page__author__colors = ["#b85a3b", "#2f6f5e", "#4b6382", "#7a5389", "#a54960", "#5c6a2e", "#8a5a2b"];
var _M0FP37xmatrix13protocol__mbt7preview31norn__message__block__delimiter = "#norn:";
var _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS916 = new _M0TP37xmatrix13protocol__mbt7preview22PageBriefingWindowSpec("day", 24, 3600000);
var _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS917 = new _M0TP37xmatrix13protocol__mbt7preview22PageBriefingWindowSpec("week", 168, 10800000);
var _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS918 = new _M0TP37xmatrix13protocol__mbt7preview22PageBriefingWindowSpec("month", 720, 43200000);
var _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS919 = new _M0TP37xmatrix13protocol__mbt7preview22PageBriefingWindowSpec("year", 8760, 86400000);
var _M0FP37xmatrix13protocol__mbt7preview22read__flattened__fenceN6constrS633 = new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Mark(3);
var _M0FP37xmatrix13protocol__mbt7preview22read__flattened__fenceN6constrS634 = new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Mark(3);
var _M0FP37xmatrix13protocol__mbt7preview10read__codeN6constrS650 = new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Mark(3);
var _M0FP37xmatrix13protocol__mbt7preview14read__emphasisN6constrS713 = new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Mark(2);
var _M0FP37xmatrix13protocol__mbt7preview20parse__preview__lineN6recordS771 = new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("text", " ");
var _M0FP37xmatrix13protocol__mbt7preview20parse__preview__lineN6recordS772 = new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("text", " ");
var _M0FP37xmatrix13protocol__mbt7preview20parse__preview__lineN6recordS773 = new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("text", "• ");
var _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__arrayN6recordS886 = new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("text", "\n");
var _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__arrayN6recordS887 = new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("text", "\n");
var _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__arrayN6recordS888 = new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("text", "\n");
var _M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__stringN7day__msS953 = 86400000n;
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGsEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPB18UninitializedArray12unsafe__blitGUiiEE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGsEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGUiiEE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGUiiEE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGUiiEE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGUiiEE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB13StringBuilder21StringBuilder_2einner(capacity) {
  return capacity >= 0 ? new _M0TPB13StringBuilder("") : $panic("capacity must be non-negative");
}
function _M0IPB13StringBuilderPB6Logger11write__char(self, ch) {
  self.val = `${self.val}${String.fromCodePoint(ch)}`;
}
function _M0IPB13StringBuilderPB6Logger13write__string(self, str) {
  self.val = `${self.val}${str}`;
}
function _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPC16string6String21clamped__view_2einner(self, start, end) {
  const len = self.length;
  let lo;
  if (start <= 0) {
    lo = 0;
  } else {
    if (start >= len) {
      lo = len;
    } else {
      let _tmp;
      const _p = self.charCodeAt(start);
      if (_p >= 56320 && _p <= 57343) {
        const _p$2 = self.charCodeAt(start - 1 | 0);
        _tmp = _p$2 >= 55296 && _p$2 <= 56319;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        lo = start + 1 | 0;
      } else {
        lo = start;
      }
    }
  }
  let hi;
  if (end === undefined) {
    hi = len;
  } else {
    const _Some = end;
    const _e = _Some;
    if (_e <= 0) {
      hi = 0;
    } else {
      if (_e >= len) {
        hi = len;
      } else {
        let _tmp;
        const _p = self.charCodeAt(_e);
        if (_p >= 56320 && _p <= 57343) {
          const _p$2 = self.charCodeAt(_e - 1 | 0);
          _tmp = _p$2 >= 55296 && _p$2 <= 56319;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          hi = _e - 1 | 0;
        } else {
          hi = _e;
        }
      }
    }
  }
  return lo >= hi ? new _M0TPC16string10StringView(self, lo, lo) : new _M0TPC16string10StringView(self, lo, hi);
}
function _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(self, value, start, len) {
  _M0IPB13StringBuilderPB6Logger11write__view(self, _M0MPC16string6String21clamped__view_2einner(value, start, start + len | 0));
}
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPC16string10StringView9to__owned(self) {
  return self.str.substring(self.start, self.end);
}
function _M0IPB13StringBuilderPB6Logger11write__view(self, str) {
  self.val = `${self.val}${_M0MPC16string10StringView9to__owned(str)}`;
}
function _M0FPB23array__growth__capacity(current, len, required) {
  if (required < len) {
    $panic("Array capacity overflow");
  }
  const start = current === 0 ? 8 : current;
  let _tmp = start;
  while (true) {
    const space = _tmp;
    if (space < required) {
      const next = Math.imul(space, 2) | 0;
      if (next <= space) {
        return required;
      }
      _tmp = next;
      continue;
    } else {
      return space;
    }
  }
}
function _M0MPC15array5Array8capacityGUiiEE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGUiiEE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGUiiEE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGiE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGUiiEE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGUiiEE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGUiiEE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGUiiEE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGUiiEE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGiE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGiE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0IPC13int3IntPB4Show10to__string(self) {
  return _M0MPC13int3Int18to__string_2einner(self, 10);
}
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE(array) {
  const _p = array.end - array.start | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, array.buf[array.start + 0 | 0]);
    let _tmp = 1;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = array.buf[array.start + _p$3 | 0];
        } else {
          $oob();
        }
        _tmp = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _p$2;
  }
}
function _M0MPC16double6Double5floor(_tmp) {
  return Math.floor(_tmp);
}
function _M0FP37xmatrix13protocol__mbt7preview21in__codepoint__ranges(ranges, cp) {
  if (2 === 0) {
    $panic();
  }
  const pairs = ranges.length / 2 | 0;
  let lo = 0;
  let hi = pairs - 1 | 0;
  while (true) {
    if (lo <= hi) {
      const _tmp = lo;
      if (2 === 0) {
        $panic();
      }
      const mid = _tmp + ((hi - lo | 0) / 2 | 0) | 0;
      const _tmp$2 = Math.imul(mid, 2) | 0;
      const start = _tmp$2 >>> 0 < ranges.length ? ranges[_tmp$2] : $oob();
      const _tmp$3 = (Math.imul(mid, 2) | 0) + 1 | 0;
      const end = _tmp$3 >>> 0 < ranges.length ? ranges[_tmp$3] : $oob();
      if (cp < start) {
        hi = mid - 1 | 0;
      } else {
        if (cp > end) {
          lo = mid + 1 | 0;
        } else {
          return true;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix13protocol__mbt7preview19is__unicode__letter(cp) {
  return _M0FP37xmatrix13protocol__mbt7preview21in__codepoint__ranges(_M0FP37xmatrix13protocol__mbt7preview23unicode__letter__ranges, cp);
}
function _M0FP37xmatrix13protocol__mbt7preview19is__unicode__number(cp) {
  return _M0FP37xmatrix13protocol__mbt7preview21in__codepoint__ranges(_M0FP37xmatrix13protocol__mbt7preview23unicode__number__ranges, cp);
}
function _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, start, end) {
  return end <= start ? "" : s.substring(start, end);
}
function _M0FP37xmatrix13protocol__mbt7preview13is__js__space(cu) {
  return cu === 32 || (cu >= 9 && cu <= 13 || (cu === 160 || (cu === 5760 || (cu >= 8192 && cu <= 8202 || (cu === 8232 || (cu === 8233 || (cu === 8239 || (cu === 8287 || (cu === 12288 || cu === 65279)))))))));
}
function _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(s, start, end) {
  let a = start;
  while (true) {
    let _tmp;
    if (a < end) {
      const _p = a;
      _tmp = _M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      a = a + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let b = end;
  while (true) {
    let _tmp;
    if (b > a) {
      const _p = b - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      b = b - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: a, _1: b };
}
function _M0FP37xmatrix13protocol__mbt7preview8js__trim(s) {
  const len = s.length;
  const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(s, 0, len);
  const _a = _bind._0;
  const _b = _bind._1;
  return _a === 0 && _b === len ? s : _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, _a, _b);
}
function _M0FP37xmatrix13protocol__mbt7preview15js__trim__start(s) {
  const len = s.length;
  let a = 0;
  while (true) {
    let _tmp;
    if (a < len) {
      const _p = a;
      _tmp = _M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      a = a + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return a === 0 ? s : _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, a, len);
}
function _M0FP37xmatrix13protocol__mbt7preview13js__trim__end(s) {
  const len = s.length;
  let b = len;
  while (true) {
    let _tmp;
    if (b > 0) {
      const _p = b - 1 | 0;
      _tmp = _M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      b = b - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return b === len ? s : _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, 0, b);
}
function _M0FP37xmatrix13protocol__mbt7preview16starts__with__at(s, pos, prefix) {
  const plen = prefix.length;
  if (pos < 0 || (pos + plen | 0) > s.length) {
    return false;
  }
  let i = 0;
  while (true) {
    if (i < plen) {
      const _p = pos + i | 0;
      const _tmp = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      const _p$2 = i;
      if (_tmp !== (_p$2 >>> 0 < prefix.length ? prefix.charCodeAt(_p$2) : $oob())) {
        return false;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt7preview37starts__with__ignore__ascii__case__at(s, pos, upper_prefix) {
  const plen = upper_prefix.length;
  if (pos < 0 || (pos + plen | 0) > s.length) {
    return false;
  }
  let i = 0;
  while (true) {
    if (i < plen) {
      const _p = pos + i | 0;
      let c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c >= 97 && c <= 122) {
        c = c - 32 | 0;
      }
      const _tmp = c;
      const _p$2 = i;
      if (_tmp !== (_p$2 >>> 0 < upper_prefix.length ? upper_prefix.charCodeAt(_p$2) : $oob())) {
        return false;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt7preview15index__of__char(s, target_cu, from) {
  const len = s.length;
  let i = from < 0 ? 0 : from;
  while (true) {
    if (i < len) {
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === target_cu) {
        return i;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt7preview14index__of__sub(s, needle, from) {
  const slen = s.length;
  const nlen = needle.length;
  const start = from < 0 ? 0 : from;
  if (nlen === 0) {
    return start <= slen ? start : slen;
  }
  if ((start + nlen | 0) > slen) {
    return -1;
  }
  const c0 = 0 >>> 0 < needle.length ? needle.charCodeAt(0) : $oob();
  const limit = slen - nlen | 0;
  let i = start;
  while (true) {
    if (i <= limit) {
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === c0) {
        let j = 1;
        let matched = true;
        while (true) {
          if (j < nlen) {
            const _p$2 = i + j | 0;
            const _tmp = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
            const _p$3 = j;
            if (_tmp !== (_p$3 >>> 0 < needle.length ? needle.charCodeAt(_p$3) : $oob())) {
              matched = false;
              break;
            }
            j = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (matched) {
          return i;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt7preview12repeat__char(ch, count) {
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < count) {
      _M0IPB13StringBuilderPB6Logger11write__char(sb, ch);
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt7preview33collapse__js__whitespace__trimmed(s) {
  const len = s.length;
  const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(s, 0, len);
  const _a = _bind._0;
  const _b = _bind._1;
  if (_a >= _b) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let chunk_start = _a;
  let i = _a;
  let changed = _a > 0 || _b < len;
  while (true) {
    if (i < _b) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (_M0FP37xmatrix13protocol__mbt7preview13is__js__space(c)) {
        let _tmp;
        if (c === 32) {
          let _tmp$2;
          if ((i + 1 | 0) < _b) {
            const _p$2 = i + 1 | 0;
            _tmp$2 = !_M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          i = i + 1 | 0;
        } else {
          changed = true;
          if (i > chunk_start) {
            const _p$2 = _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, chunk_start, i);
            sb.val = `${sb.val}${_p$2}`;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
          i = i + 1 | 0;
          while (true) {
            let _tmp$2;
            if (i < _b) {
              const _p$2 = i;
              _tmp$2 = _M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob());
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              i = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          chunk_start = i;
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  if (chunk_start === _a && (_a > 0 && sb.val === "")) {
    return _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, _a, _b);
  }
  if (_b > chunk_start) {
    const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, chunk_start, _b);
    sb.val = `${sb.val}${_p}`;
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt7preview32collapse__ascii__blanks__trimmed(s) {
  const len = s.length;
  const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(s, 0, len);
  const _a = _bind._0;
  const _b = _bind._1;
  if (_a >= _b) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let chunk_start = _a;
  let i = _a;
  let changed = _a > 0 || _b < len;
  while (true) {
    if (i < _b) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c === 32 || c === 9) {
        let _tmp;
        if (c === 32) {
          let _tmp$2;
          if ((i + 1 | 0) < _b) {
            const _p$2 = i + 1 | 0;
            const _p$3 = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
            _tmp$2 = !(_p$3 === 32 || _p$3 === 9);
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          i = i + 1 | 0;
        } else {
          changed = true;
          if (i > chunk_start) {
            const _p$2 = _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, chunk_start, i);
            sb.val = `${sb.val}${_p$2}`;
          }
          _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
          i = i + 1 | 0;
          while (true) {
            let _tmp$2;
            if (i < _b) {
              const _p$2 = i;
              const _p$3 = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
              _tmp$2 = _p$3 === 32 || _p$3 === 9;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              i = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          chunk_start = i;
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  if (_b > chunk_start) {
    const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, chunk_start, _b);
    sb.val = `${sb.val}${_p}`;
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt7preview20postgres__json__text(value) {
  const len = value.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let chunk_start = 0;
  let index = 0;
  while (true) {
    if (index < len) {
      const _p = index;
      const code = _p >>> 0 < value.length ? value.charCodeAt(_p) : $oob();
      if (code === 0) {
        if (index > chunk_start) {
          const _p$2 = _M0FP37xmatrix13protocol__mbt7preview8sub__str(value, chunk_start, index);
          sb.val = `${sb.val}${_p$2}`;
        }
        chunk_start = index + 1 | 0;
        index = index + 1 | 0;
        continue;
      }
      if (code >= 55296 && code <= 56319) {
        let next;
        if ((index + 1 | 0) < len) {
          const _p$2 = index + 1 | 0;
          next = _p$2 >>> 0 < value.length ? value.charCodeAt(_p$2) : $oob();
        } else {
          next = 0;
        }
        if (next >= 56320 && next <= 57343) {
          index = index + 2 | 0;
          continue;
        }
        if (index > chunk_start) {
          const _p$2 = _M0FP37xmatrix13protocol__mbt7preview8sub__str(value, chunk_start, index);
          sb.val = `${sb.val}${_p$2}`;
        }
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 65533);
        chunk_start = index + 1 | 0;
        index = index + 1 | 0;
        continue;
      }
      if (code >= 56320 && code <= 57343) {
        if (index > chunk_start) {
          const _p$2 = _M0FP37xmatrix13protocol__mbt7preview8sub__str(value, chunk_start, index);
          sb.val = `${sb.val}${_p$2}`;
        }
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 65533);
        chunk_start = index + 1 | 0;
      }
      index = index + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (chunk_start === 0) {
    return value;
  } else {
    if (len > chunk_start) {
      const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(value, chunk_start, len);
      sb.val = `${sb.val}${_p}`;
    }
    return sb.val;
  }
}
function _M0FP37xmatrix13protocol__mbt7preview24slice__code__units__safe(value, max_code_units) {
  if (max_code_units <= 0) {
    return "";
  }
  const len = value.length;
  if (len <= max_code_units) {
    return value;
  }
  let cut = max_code_units;
  const _p = cut - 1 | 0;
  const last = _p >>> 0 < value.length ? value.charCodeAt(_p) : $oob();
  if (last >= 55296 && last <= 56319) {
    const _p$2 = cut;
    const next = _p$2 >>> 0 < value.length ? value.charCodeAt(_p$2) : $oob();
    if (next >= 56320 && next <= 57343) {
      cut = cut - 1 | 0;
    }
  }
  return _M0FP37xmatrix13protocol__mbt7preview8sub__str(value, 0, cut);
}
function _M0FP37xmatrix13protocol__mbt7preview27match__discussion__head__at(body, at) {
  const len = body.length;
  if (at >= len || (at >>> 0 < body.length ? body.charCodeAt(at) : $oob()) !== 62) {
    return undefined;
  }
  let p = at + 1 | 0;
  while (true) {
    while (true) {
      let _tmp;
      if (p < len) {
        const _p = p;
        _tmp = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) !== 10;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        p = p + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp;
    if ((p + 1 | 0) < len) {
      let _tmp$2;
      const _p = p;
      if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 10) {
        const _p$2 = p + 1 | 0;
        _tmp$2 = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) === 62;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 2 | 0;
    } else {
      break;
    }
    continue;
  }
  if (!_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(body, p, "\n\n— [")) {
    return undefined;
  }
  p = p + 5 | 0;
  while (true) {
    if (p >= len) {
      return undefined;
    }
    const _p = p;
    const c = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
    if (c === 93) {
      break;
    }
    if (c === 10) {
      return undefined;
    }
    if (c === 92) {
      if ((p + 1 | 0) >= len) {
        return undefined;
      }
      const _p$2 = p + 1 | 0;
      const next = _p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob();
      if (next === 10 || (next === 13 || (next === 8232 || next === 8233))) {
        return undefined;
      }
      if (next >= 55296 && (next <= 56319 && (p + 2 | 0) < len)) {
        const _p$3 = p + 2 | 0;
        const low = _p$3 >>> 0 < body.length ? body.charCodeAt(_p$3) : $oob();
        if (low >= 56320 && low <= 57343) {
          p = p + 3 | 0;
        } else {
          p = p + 2 | 0;
        }
      } else {
        p = p + 2 | 0;
      }
    } else {
      p = p + 1 | 0;
    }
    continue;
  }
  let _tmp;
  if ((p + 1 | 0) >= len) {
    _tmp = true;
  } else {
    let _tmp$2;
    const _p = p;
    if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) !== 93) {
      _tmp$2 = true;
    } else {
      const _p$2 = p + 1 | 0;
      _tmp$2 = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) !== 40;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  p = p + 2 | 0;
  if (p >= len) {
    return undefined;
  }
  const _p = p;
  if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 60) {
    p = p + 1 | 0;
    while (true) {
      if (p < len) {
        const _p$2 = p;
        const c = _p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob();
        if (c === 60 || (c === 62 || c === 10)) {
          break;
        }
        p = p + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2;
    if (p >= len) {
      _tmp$2 = true;
    } else {
      const _p$2 = p;
      _tmp$2 = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) !== 62;
    }
    if (_tmp$2) {
      return undefined;
    }
    p = p + 1 | 0;
  } else {
    const dest_start = p;
    while (true) {
      if (p < len) {
        const _p$2 = p;
        const c = _p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob();
        if (_M0FP37xmatrix13protocol__mbt7preview13is__js__space(c) || (c === 40 || (c === 41 || (c === 60 || c === 62)))) {
          break;
        }
        p = p + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (p === dest_start) {
      return undefined;
    }
  }
  let _tmp$2;
  if (p >= len) {
    _tmp$2 = true;
  } else {
    const _p$2 = p;
    _tmp$2 = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) !== 41;
  }
  if (_tmp$2) {
    return undefined;
  }
  p = p + 1 | 0;
  let _tmp$3;
  if ((p + 1 | 0) < len) {
    let _tmp$4;
    const _p$2 = p;
    if ((_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) === 10) {
      const _p$3 = p + 1 | 0;
      _tmp$4 = (_p$3 >>> 0 < body.length ? body.charCodeAt(_p$3) : $oob()) === 10;
    } else {
      _tmp$4 = false;
    }
    _tmp$3 = _tmp$4;
  } else {
    _tmp$3 = false;
  }
  if (_tmp$3) {
    return p + 2 | 0;
  }
  if (p === len) {
    return p;
  }
  let _tmp$4;
  if ((p + 1 | 0) === len) {
    const _p$2 = p;
    _tmp$4 = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) === 10;
  } else {
    _tmp$4 = false;
  }
  if (_tmp$4) {
    return p + 1 | 0;
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview35collapse__triple__newlines__trimmed(s) {
  const len = s.length;
  const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(s, 0, len);
  const _a = _bind._0;
  const _b = _bind._1;
  if (_a >= _b) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let chunk_start = _a;
  let i = _a;
  let changed = _a > 0 || _b < len;
  while (true) {
    if (i < _b) {
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 10) {
        const run_start = i;
        while (true) {
          let _tmp;
          if (i < _b) {
            const _p$2 = i;
            _tmp = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 10;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            i = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if ((i - run_start | 0) >= 3) {
          changed = true;
          if (run_start > chunk_start) {
            const _p$2 = _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, chunk_start, run_start);
            sb.val = `${sb.val}${_p$2}`;
          }
          const _p$2 = "\n\n";
          sb.val = `${sb.val}${_p$2}`;
          chunk_start = i;
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (!changed) {
    return s;
  }
  if (_b > chunk_start) {
    const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, chunk_start, _b);
    sb.val = `${sb.val}${_p}`;
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt7preview26without__discussion__heads(body) {
  const len = body.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let at = 0;
  let chunk_start = 0;
  while (true) {
    if (at < len) {
      const _bind = _M0FP37xmatrix13protocol__mbt7preview27match__discussion__head__at(body, at);
      if (_bind === undefined) {
        const nl = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(body, 10, at);
        if (nl < 0) {
          break;
        }
        at = nl + 1 | 0;
      } else {
        const _Some = _bind;
        const _head_end = _Some;
        if (at > chunk_start) {
          const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(body, chunk_start, at);
          sb.val = `${sb.val}${_p}`;
        }
        at = _head_end;
        chunk_start = at;
      }
      continue;
    } else {
      break;
    }
  }
  let joined;
  if (chunk_start === 0) {
    joined = body;
  } else {
    if (len > chunk_start) {
      const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(body, chunk_start, len);
      sb.val = `${sb.val}${_p}`;
    }
    joined = sb.val;
  }
  return _M0FP37xmatrix13protocol__mbt7preview35collapse__triple__newlines__trimmed(joined);
}
function _M0FP37xmatrix13protocol__mbt7preview36strip__comment__header__for__preview(body) {
  if (!_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(body, 0, "```comment")) {
    return body;
  }
  const len = body.length;
  let p = 10;
  while (true) {
    let _tmp;
    if (p < len) {
      const _p = p;
      const _p$2 = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
      _tmp = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let open_nl = -1;
  let _tmp;
  if (p < len) {
    const _p = p;
    _tmp = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 10;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    open_nl = p + 1 | 0;
  } else {
    let _tmp$2;
    if ((p + 1 | 0) < len) {
      let _tmp$3;
      const _p = p;
      if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 13) {
        const _p$2 = p + 1 | 0;
        _tmp$3 = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) === 10;
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      open_nl = p + 2 | 0;
    }
  }
  if (open_nl >= 0) {
    let nl = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(body, 10, open_nl);
    while (true) {
      if (nl >= 0) {
        if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(body, nl + 1 | 0, "```")) {
          let q = nl + 4 | 0;
          while (true) {
            let _tmp$2;
            if (q < len) {
              const _p = q;
              const _p$2 = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
              _tmp$2 = _p$2 === 32 || _p$2 === 9;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              q = q + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let multi_end = -1;
          if (q === len) {
            multi_end = q;
          } else {
            const _p = q;
            if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 10) {
              multi_end = q + 1 | 0;
            } else {
              let _tmp$2;
              if ((q + 1 | 0) < len) {
                let _tmp$3;
                const _p$2 = q;
                if ((_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) === 13) {
                  const _p$3 = q + 1 | 0;
                  _tmp$3 = (_p$3 >>> 0 < body.length ? body.charCodeAt(_p$3) : $oob()) === 10;
                } else {
                  _tmp$3 = false;
                }
                _tmp$2 = _tmp$3;
              } else {
                _tmp$2 = false;
              }
              if (_tmp$2) {
                multi_end = q + 2 | 0;
              }
            }
          }
          if (multi_end >= 0) {
            let r = multi_end;
            let _tmp$2;
            if ((r + 1 | 0) < len) {
              let _tmp$3;
              const _p = r;
              if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 13) {
                const _p$2 = r + 1 | 0;
                _tmp$3 = (_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob()) === 10;
              } else {
                _tmp$3 = false;
              }
              _tmp$2 = _tmp$3;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              r = r + 2 | 0;
              while (true) {
                let _tmp$3;
                if (r < len) {
                  const _p = r;
                  _tmp$3 = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 10;
                } else {
                  _tmp$3 = false;
                }
                if (_tmp$3) {
                  r = r + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            } else {
              let _tmp$3;
              if (r < len) {
                const _p = r;
                _tmp$3 = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 10;
              } else {
                _tmp$3 = false;
              }
              if (_tmp$3) {
                while (true) {
                  let _tmp$4;
                  if (r < len) {
                    const _p = r;
                    _tmp$4 = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 10;
                  } else {
                    _tmp$4 = false;
                  }
                  if (_tmp$4) {
                    r = r + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
              }
            }
            return _M0FP37xmatrix13protocol__mbt7preview8sub__str(body, r, len);
          }
        }
        nl = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(body, 10, nl + 1 | 0);
        continue;
      } else {
        break;
      }
    }
  }
  let fp = 10;
  while (true) {
    let _tmp$2;
    if (fp < len) {
      const _p = fp;
      const _p$2 = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
      _tmp$2 = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      fp = fp + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (fp > 10 && _M0FP37xmatrix13protocol__mbt7preview16starts__with__at(body, fp, "target:")) {
    fp = fp + 7 | 0;
    const after_colon = fp;
    while (true) {
      let _tmp$2;
      if (fp < len) {
        const _p = fp;
        const _p$2 = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
        _tmp$2 = _p$2 === 32 || _p$2 === 9;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        fp = fp + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2;
    if (fp > after_colon) {
      let _tmp$3;
      if (fp < len) {
        const _p = fp;
        _tmp$3 = !_M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob());
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      const _p = fp;
      const c0 = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
      if (c0 >= 55296 && (c0 <= 56319 && (fp + 1 | 0) < len)) {
        const _p$2 = fp + 1 | 0;
        const c1 = _p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob();
        if (c1 >= 56320 && c1 <= 57343) {
          fp = fp + 2 | 0;
        } else {
          fp = fp + 1 | 0;
        }
      } else {
        fp = fp + 1 | 0;
      }
      let close = _M0FP37xmatrix13protocol__mbt7preview14index__of__sub(body, "```", fp);
      while (true) {
        if (close >= 0) {
          const after_fence = close + 3 | 0;
          if (after_fence === len) {
            return "";
          }
          const _p$2 = after_fence >>> 0 < body.length ? body.charCodeAt(after_fence) : $oob();
          if (_p$2 === 32 || _p$2 === 9) {
            let end_blanks = after_fence;
            while (true) {
              let _tmp$3;
              if (end_blanks < len) {
                const _p$3 = end_blanks;
                const _p$4 = _p$3 >>> 0 < body.length ? body.charCodeAt(_p$3) : $oob();
                _tmp$3 = _p$4 === 32 || _p$4 === 9;
              } else {
                _tmp$3 = false;
              }
              if (_tmp$3) {
                end_blanks = end_blanks + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            return _M0FP37xmatrix13protocol__mbt7preview15js__trim__start(_M0FP37xmatrix13protocol__mbt7preview8sub__str(body, end_blanks, len));
          }
          close = _M0FP37xmatrix13protocol__mbt7preview14index__of__sub(body, "```", close + 1 | 0);
          continue;
        } else {
          break;
        }
      }
    }
  }
  return body;
}
function _M0FP37xmatrix13protocol__mbt7preview28is__table__sep__cell__bounds(s, start, end) {
  const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(s, start, end);
  const _a = _bind._0;
  const _b = _bind._1;
  if (_a >= _b) {
    return false;
  }
  let p = _a;
  const _p = p;
  if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 58) {
    p = p + 1 | 0;
  }
  const dash_start = p;
  while (true) {
    let _tmp;
    if (p < _b) {
      const _p$2 = p;
      _tmp = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 45;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if ((p - dash_start | 0) < 3) {
    return false;
  }
  let _tmp;
  if (p < _b) {
    const _p$2 = p;
    _tmp = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === 58;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    p = p + 1 | 0;
  }
  return p === _b;
}
function _M0FP37xmatrix13protocol__mbt7preview26is__table__separator__line(line) {
  const len = line.length;
  const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(line, 0, len);
  const _a0 = _bind._0;
  const _b0 = _bind._1;
  if (_a0 >= _b0 || (_M0FP37xmatrix13protocol__mbt7preview15index__of__char(line, 124, _a0) < 0 || _M0FP37xmatrix13protocol__mbt7preview15index__of__char(line, 124, _a0) >= _b0)) {
    return false;
  }
  const a = (_a0 >>> 0 < line.length ? line.charCodeAt(_a0) : $oob()) === 124 ? _a0 + 1 | 0 : _a0;
  let b;
  let _tmp;
  if (_b0 > a) {
    const _p = _b0 - 1 | 0;
    _tmp = (_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 124;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    b = _b0 - 1 | 0;
  } else {
    b = _b0;
  }
  let cell_count = 0;
  let cell_start = a;
  let i = a;
  while (true) {
    if (i <= b) {
      let _tmp$2;
      if (i === b) {
        _tmp$2 = true;
      } else {
        const _p = i;
        _tmp$2 = (_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 124;
      }
      if (_tmp$2) {
        if (!_M0FP37xmatrix13protocol__mbt7preview28is__table__sep__cell__bounds(line, cell_start, i)) {
          return false;
        }
        cell_count = cell_count + 1 | 0;
        cell_start = i + 1 | 0;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return cell_count >= 2;
}
function _M0FP37xmatrix13protocol__mbt7preview19is__thematic__break(line) {
  const len = line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      const _p$2 = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
      _tmp = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (i >= len) {
    return false;
  }
  const _p = i;
  const marker = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
  if (marker !== 45 && (marker !== 42 && marker !== 95)) {
    return false;
  }
  let count = 0;
  while (true) {
    if (i < len) {
      const _p$2 = i;
      const c = _p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob();
      if (c === marker) {
        count = count + 1 | 0;
      } else {
        if (!(c === 32 || c === 9)) {
          return false;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return count >= 3;
}
function _M0FP37xmatrix13protocol__mbt7preview21extract__atx__heading(line) {
  const len = line.length;
  let hashes = 0;
  while (true) {
    let _tmp;
    if (hashes < len) {
      const _p = hashes;
      _tmp = (_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 35;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      hashes = hashes + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (hashes === 0 || hashes > 6) {
    return undefined;
  }
  let _tmp;
  if (hashes >= len) {
    _tmp = true;
  } else {
    const _p = hashes;
    const _p$2 = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
    _tmp = !(_p$2 === 32 || _p$2 === 9);
  }
  if (_tmp) {
    return undefined;
  }
  let content = _M0FP37xmatrix13protocol__mbt7preview8js__trim(_M0FP37xmatrix13protocol__mbt7preview8sub__str(line, hashes + 1 | 0, len));
  if (content.length === 0) {
    return undefined;
  }
  const clen = content.length;
  let end = clen;
  while (true) {
    let _tmp$2;
    if (end > 0) {
      const _p = content;
      const _p$2 = end - 1 | 0;
      _tmp$2 = (_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) === 35;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      end = end - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2;
  if (end < clen) {
    let _tmp$3;
    if (end > 0) {
      const _p = content;
      const _p$2 = end - 1 | 0;
      const _p$3 = _p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob();
      _tmp$3 = _p$3 === 32 || _p$3 === 9;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    content = _M0FP37xmatrix13protocol__mbt7preview13js__trim__end(_M0FP37xmatrix13protocol__mbt7preview8sub__str(content, 0, end));
  }
  return content.length === 0 ? undefined : content;
}
function _M0FP37xmatrix13protocol__mbt7preview31find__flattened__heading__break(body) {
  const len = body.length;
  let i = 1;
  while (true) {
    if (i < len) {
      const _p = i - 1 | 0;
      const _p$2 = _p >>> 0 < body.length ? body.charCodeAt(_p) : $oob();
      if (!(_p$2 === 32 || _p$2 === 9)) {
        i = i + 1 | 0;
        continue;
      }
      const _p$3 = i;
      const ch = _p$3 >>> 0 < body.length ? body.charCodeAt(_p$3) : $oob();
      if (ch === 35) {
        let end = i;
        while (true) {
          let _tmp;
          if (end < len) {
            const _p$4 = end;
            _tmp = (_p$4 >>> 0 < body.length ? body.charCodeAt(_p$4) : $oob()) === 35;
          } else {
            _tmp = false;
          }
          if (_tmp) {
            end = end + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const count = end - i | 0;
        let _tmp;
        if (count >= 2) {
          let _tmp$2;
          if (count <= 6) {
            let _tmp$3;
            if (end < len) {
              const _p$4 = end;
              const _p$5 = _p$4 >>> 0 < body.length ? body.charCodeAt(_p$4) : $oob();
              _tmp$3 = _p$5 === 32 || _p$5 === 9;
            } else {
              _tmp$3 = false;
            }
            _tmp$2 = _tmp$3;
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          return i;
        }
        i = end;
      } else {
        if (ch === 96) {
          let end = i;
          while (true) {
            let _tmp;
            if (end < len) {
              const _p$4 = end;
              _tmp = (_p$4 >>> 0 < body.length ? body.charCodeAt(_p$4) : $oob()) === 96;
            } else {
              _tmp = false;
            }
            if (_tmp) {
              end = end + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if ((end - i | 0) >= 3) {
            return i;
          }
          i = end;
        } else {
          i = i + 1 | 0;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt7preview18parse__fence__open(raw_line) {
  const len = raw_line.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p = i;
      const _p$2 = _p >>> 0 < raw_line.length ? raw_line.charCodeAt(_p) : $oob();
      _tmp = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (i >= len) {
    return undefined;
  }
  const _p = i;
  const ch = _p >>> 0 < raw_line.length ? raw_line.charCodeAt(_p) : $oob();
  if (ch !== 96 && ch !== 126) {
    return undefined;
  }
  const start = i;
  while (true) {
    let _tmp;
    if (i < len) {
      const _p$2 = i;
      _tmp = (_p$2 >>> 0 < raw_line.length ? raw_line.charCodeAt(_p$2) : $oob()) === ch;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const fence_len = i - start | 0;
  if (fence_len < 3) {
    return undefined;
  }
  return { _0: ch, _1: fence_len, _2: _M0FP37xmatrix13protocol__mbt7preview8sub__str(raw_line, i, len) };
}
function _M0FP37xmatrix13protocol__mbt7preview19flush__fence__lines(fence_lines) {
  const parts = new _M0TPB5ArrayGsE([], 0);
  let i = 0;
  while (true) {
    if (i < fence_lines.len) {
      const _bind = i;
      if (_bind < 0 || _bind >= fence_lines.len) {
        $panic();
      }
      const t = _M0FP37xmatrix13protocol__mbt7preview8js__trim(fence_lines.buf[_bind]);
      if (t.length > 0) {
        _M0MPC15array5Array4pushGUiiEE(parts, t);
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (parts.len === 0) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let j = 0;
  while (true) {
    if (j < parts.len) {
      if (j > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
      }
      const _bind = j;
      if (_bind < 0 || _bind >= parts.len) {
        $panic();
      }
      const _p = parts.buf[_bind];
      sb.val = `${sb.val}${_p}`;
      j = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt7preview33collapse__js__whitespace__trimmed(sb.val);
}
function _M0FP37xmatrix13protocol__mbt7preview21scan__preview__blocks(source, allow_single_line_fence) {
  const len = source.length;
  const line_spans = new _M0TPB5ArrayGUiiEE([], 0);
  let line_start = 0;
  let pos = 0;
  while (true) {
    if (pos < len) {
      const _p = pos;
      if ((_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 10) {
        _M0MPC15array5Array4pushGUiiEE(line_spans, { _0: line_start, _1: pos });
        line_start = pos + 1 | 0;
      }
      pos = pos + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGUiiEE(line_spans, { _0: line_start, _1: len });
  const num_lines = line_spans.len;
  const single_line = num_lines === 1;
  const blocks = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview12PreviewBlockE([], 0);
  let in_fence_char = 0;
  let in_fence_len = 0;
  let fence_lines = new _M0TPB5ArrayGsE([], 0);
  let i = 0;
  while (true) {
    if (i < num_lines) {
      const _bind = i;
      if (_bind < 0 || _bind >= line_spans.len) {
        $panic();
      }
      const _bind$2 = line_spans.buf[_bind];
      const _ls = _bind$2._0;
      const _le0 = _bind$2._1;
      let le;
      let _tmp;
      if (_le0 > _ls) {
        const _p = _le0 - 1 | 0;
        _tmp = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 13;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        le = _le0 - 1 | 0;
      } else {
        le = _le0;
      }
      const raw_line = _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, _ls, le);
      if (in_fence_char !== 0) {
        _L: {
          _L$2: {
            const _bind$3 = _M0FP37xmatrix13protocol__mbt7preview18parse__fence__open(raw_line);
            if (_bind$3 === undefined) {
              break _L$2;
            } else {
              const _Some = _bind$3;
              const _x = _Some;
              const _fc = _x._0;
              const _fl = _x._1;
              const _rest = _x._2;
              if (_fc === in_fence_char && (_fl >= in_fence_len && _M0FP37xmatrix13protocol__mbt7preview8js__trim(_rest).length === 0)) {
                const code = _M0FP37xmatrix13protocol__mbt7preview19flush__fence__lines(fence_lines);
                fence_lines = new _M0TPB5ArrayGsE([], 0);
                in_fence_char = 0;
                in_fence_len = 0;
                if (code.length > 0) {
                  _M0MPC15array5Array4pushGUiiEE(blocks, new _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock9CodeBlock(code));
                }
              } else {
                break _L$2;
              }
            }
            break _L;
          }
          _M0MPC15array5Array4pushGUiiEE(fence_lines, raw_line);
        }
        i = i + 1 | 0;
        continue;
      }
      if (!single_line || allow_single_line_fence) {
        const _bind$3 = _M0FP37xmatrix13protocol__mbt7preview18parse__fence__open(raw_line);
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          const _fc = _x._0;
          const _fl = _x._1;
          const _rest = _x._2;
          if (_M0FP37xmatrix13protocol__mbt7preview15index__of__char(_rest, 96, 0) < 0) {
            in_fence_char = _fc;
            in_fence_len = _fl;
            fence_lines = new _M0TPB5ArrayGsE([], 0);
            i = i + 1 | 0;
            continue;
          }
        }
      }
      const _bind$3 = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(raw_line, 0, raw_line.length);
      const _ta = _bind$3._0;
      const _tb = _bind$3._1;
      if (_ta >= _tb) {
        if (i < (num_lines - 1 | 0)) {
          _M0MPC15array5Array4pushGUiiEE(blocks, _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock10BlankBlock__);
        }
        i = i + 1 | 0;
        continue;
      }
      if (_M0FP37xmatrix13protocol__mbt7preview19is__thematic__break(raw_line) || _M0FP37xmatrix13protocol__mbt7preview26is__table__separator__line(raw_line)) {
        i = i + 1 | 0;
        continue;
      }
      _M0MPC15array5Array4pushGUiiEE(blocks, new _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock9LineBlock(raw_line));
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (in_fence_char !== 0) {
    const code = _M0FP37xmatrix13protocol__mbt7preview19flush__fence__lines(fence_lines);
    if (code.length > 0) {
      _M0MPC15array5Array4pushGUiiEE(blocks, new _M0DTP37xmatrix13protocol__mbt7preview12PreviewBlock9CodeBlock(code));
    }
  }
  return { _0: blocks, _1: single_line };
}
function _M0FP37xmatrix13protocol__mbt7preview25strip__blockquote__prefix(s) {
  const len = s.length;
  if (len === 0 || (0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) !== 62) {
    return { _0: s, _1: false };
  }
  let p = 0;
  while (true) {
    let _tmp;
    if (p < len) {
      const _p = p;
      _tmp = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 62;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      let _tmp$2;
      if (p < len) {
        const _p = p;
        const _p$2 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
        _tmp$2 = _p$2 === 32 || _p$2 === 9;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        p = p + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return { _0: _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, p, len), _1: true };
}
function _M0FP37xmatrix13protocol__mbt7preview17strip__alert__tag(s) {
  const len = s.length;
  if (len < 7 || ((0 >>> 0 < s.length ? s.charCodeAt(0) : $oob()) !== 91 || (1 >>> 0 < s.length ? s.charCodeAt(1) : $oob()) !== 33)) {
    return s;
  }
  const tags = ["NOTE]", "TIP]", "IMPORTANT]", "WARNING]", "CAUTION]"];
  let t = 0;
  while (true) {
    if (t < tags.length) {
      const _tmp = t;
      const tag = _tmp >>> 0 < tags.length ? tags[_tmp] : $oob();
      if (_M0FP37xmatrix13protocol__mbt7preview37starts__with__ignore__ascii__case__at(s, 2, tag)) {
        const after_bracket = 2 + tag.length | 0;
        let p = after_bracket;
        while (true) {
          let _tmp$2;
          if (p < len) {
            const _p = p;
            const _p$2 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
            _tmp$2 = _p$2 === 32 || _p$2 === 9;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            p = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (p > after_bracket) {
          return _M0FP37xmatrix13protocol__mbt7preview8sub__str(s, p, len);
        }
      }
      t = t + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return s;
}
function _M0FP37xmatrix13protocol__mbt7preview17match__task__list(s) {
  const len = s.length;
  if (len < 6) {
    return undefined;
  }
  const c0 = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (c0 !== 45 && (c0 !== 42 && c0 !== 43)) {
    return undefined;
  }
  let p = 1;
  while (true) {
    let _tmp;
    if (p < len) {
      const _p = p;
      const _p$2 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      _tmp = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (p === 1) {
    _tmp = true;
  } else {
    let _tmp$2;
    if ((p + 3 | 0) >= len) {
      _tmp$2 = true;
    } else {
      const _p = p;
      _tmp$2 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) !== 91;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const _p = p + 1 | 0;
  const box_char = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
  let _tmp$2;
  if (box_char !== 32 && (box_char !== 120 && box_char !== 88)) {
    _tmp$2 = true;
  } else {
    const _p$2 = p + 2 | 0;
    _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) !== 93;
  }
  if (_tmp$2) {
    return undefined;
  }
  const after_box = p + 3 | 0;
  let q = after_box;
  while (true) {
    let _tmp$3;
    if (q < len) {
      const _p$2 = q;
      const _p$3 = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
      _tmp$3 = _p$3 === 32 || _p$3 === 9;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      q = q + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (q === after_box) {
    return undefined;
  }
  return { _0: box_char === 120 || box_char === 88, _1: q };
}
function _M0FP37xmatrix13protocol__mbt7preview19match__bullet__list(s) {
  const len = s.length;
  if (len < 2) {
    return undefined;
  }
  const c0 = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (c0 !== 45 && (c0 !== 42 && c0 !== 43)) {
    return undefined;
  }
  let p = 1;
  while (true) {
    let _tmp;
    if (p < len) {
      const _p = p;
      const _p$2 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      _tmp = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return p === 1 ? undefined : p;
}
function _M0FP37xmatrix13protocol__mbt7preview21extract__table__cells(line) {
  const len = line.length;
  const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(line, 0, len);
  const _a = _bind._0;
  const _b = _bind._1;
  let _tmp;
  if ((_b - _a | 0) < 3) {
    _tmp = true;
  } else {
    let _tmp$2;
    if ((_a >>> 0 < line.length ? line.charCodeAt(_a) : $oob()) !== 124) {
      _tmp$2 = true;
    } else {
      const _p = _b - 1 | 0;
      _tmp$2 = (_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) !== 124;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const inner_start = _a + 1 | 0;
  const inner_end = _b - 1 | 0;
  const cells = new _M0TPB5ArrayGsE([], 0);
  let cell_start = inner_start;
  let i = inner_start;
  while (true) {
    if (i <= inner_end) {
      let _tmp$2;
      if (i === inner_end) {
        _tmp$2 = true;
      } else {
        const _p = i;
        _tmp$2 = (_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 124;
      }
      if (_tmp$2) {
        const _bind$2 = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(line, cell_start, i);
        const _ca = _bind$2._0;
        const _cb = _bind$2._1;
        if (_cb > _ca && !_M0FP37xmatrix13protocol__mbt7preview28is__table__sep__cell__bounds(line, _ca, _cb)) {
          _M0MPC15array5Array4pushGUiiEE(cells, _M0FP37xmatrix13protocol__mbt7preview8sub__str(line, _ca, _cb));
        }
        cell_start = i + 1 | 0;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (cells.len === 0) {
    return undefined;
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let j = 0;
  while (true) {
    if (j < cells.len) {
      if (j > 0) {
        const _p = " · ";
        sb.val = `${sb.val}${_p}`;
      }
      const _bind$2 = j;
      if (_bind$2 < 0 || _bind$2 >= cells.len) {
        $panic();
      }
      const _p = cells.buf[_bind$2];
      sb.val = `${sb.val}${_p}`;
      j = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt7preview18is__escaped__punct(cu) {
  return cu === 92 || (cu === 96 || (cu === 42 || (cu === 95 || (cu === 123 || (cu === 125 || (cu === 91 || (cu === 93 || (cu === 40 || (cu === 41 || (cu === 35 || (cu === 43 || (cu === 45 || (cu === 46 || (cu === 33 || cu === 126))))))))))))));
}
function _M0FP37xmatrix13protocol__mbt7preview13escaped__char(source, index) {
  const len = source.length;
  if ((index >>> 0 < source.length ? source.charCodeAt(index) : $oob()) !== 92 || (index + 1 | 0) >= len) {
    return undefined;
  }
  const _p = index + 1 | 0;
  const next = _p >>> 0 < source.length ? source.charCodeAt(_p) : $oob();
  return _M0FP37xmatrix13protocol__mbt7preview18is__escaped__punct(next) ? _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, index + 1 | 0, index + 2 | 0) : undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview32read__mid__line__heading__marker(source, index) {
  const len = source.length;
  let _tmp;
  if ((index >>> 0 < source.length ? source.charCodeAt(index) : $oob()) !== 35) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (index === 0) {
      _tmp$2 = true;
    } else {
      const _p = index - 1 | 0;
      _tmp$2 = !_M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return index;
  }
  let cursor = index;
  while (true) {
    let _tmp$2;
    if (cursor < len) {
      const _p = cursor;
      _tmp$2 = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 35;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      cursor = cursor + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const hash_count = cursor - index | 0;
  if (hash_count < 2 || hash_count > 6) {
    return index;
  }
  let _tmp$2;
  if (cursor >= len) {
    _tmp$2 = true;
  } else {
    const _p = cursor;
    const _p$2 = _p >>> 0 < source.length ? source.charCodeAt(_p) : $oob();
    _tmp$2 = !(_p$2 === 32 || _p$2 === 9);
  }
  if (_tmp$2) {
    return index;
  }
  while (true) {
    let _tmp$3;
    if (cursor < len) {
      const _p = cursor;
      const _p$2 = _p >>> 0 < source.length ? source.charCodeAt(_p) : $oob();
      _tmp$3 = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      cursor = cursor + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return cursor;
}
function _M0FP37xmatrix13protocol__mbt7preview21is__fence__lang__char(cu) {
  return cu >= 97 && cu <= 122 || (cu >= 65 && cu <= 90 || (cu >= 48 && cu <= 57 || (cu === 95 || (cu === 43 || (cu === 35 || (cu === 46 || cu === 45))))));
}
function _M0FP37xmatrix13protocol__mbt7preview22read__flattened__fence(source, index) {
  const len = source.length;
  let tick_end = index;
  while (true) {
    let _tmp;
    if (tick_end < len) {
      const _p = tick_end;
      _tmp = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 96;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      tick_end = tick_end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const tick_count = tick_end - index | 0;
  if (tick_count < 3) {
    return undefined;
  }
  let p = tick_end;
  while (true) {
    let _tmp;
    if (p < len) {
      const _p = p;
      _tmp = _M0FP37xmatrix13protocol__mbt7preview21is__fence__lang__char(_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const blank_start = p;
  while (true) {
    let _tmp;
    if (p < len) {
      const _p = p;
      const _p$2 = _p >>> 0 < source.length ? source.charCodeAt(_p) : $oob();
      _tmp = _p$2 === 32 || _p$2 === 9;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (p === blank_start) {
    return undefined;
  }
  const content_start = p;
  const fence = _M0FP37xmatrix13protocol__mbt7preview12repeat__char(96, tick_count);
  const close = _M0FP37xmatrix13protocol__mbt7preview14index__of__sub(source, fence, content_start);
  if (close >= 0) {
    const text = _M0FP37xmatrix13protocol__mbt7preview8js__trim(_M0FP37xmatrix13protocol__mbt7preview8sub__str(source, content_start, close));
    if (text.length > 0) {
      return new _M0TP37xmatrix13protocol__mbt7preview11InlineToken(_M0FP37xmatrix13protocol__mbt7preview22read__flattened__fenceN6constrS633, text, close + tick_count | 0);
    } else {
      return undefined;
    }
  }
  const text = _M0FP37xmatrix13protocol__mbt7preview8js__trim(_M0FP37xmatrix13protocol__mbt7preview8sub__str(source, content_start, len));
  return text.length > 0 ? new _M0TP37xmatrix13protocol__mbt7preview11InlineToken(_M0FP37xmatrix13protocol__mbt7preview22read__flattened__fenceN6constrS634, text, len) : undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview10read__code(source, index) {
  const len = source.length;
  if ((index >>> 0 < source.length ? source.charCodeAt(index) : $oob()) !== 96) {
    return undefined;
  }
  let tick_end = index;
  while (true) {
    let _tmp;
    if (tick_end < len) {
      const _p = tick_end;
      _tmp = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 96;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      tick_end = tick_end + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const tick_count = tick_end - index | 0;
  if (tick_count >= 3) {
    const _bind = _M0FP37xmatrix13protocol__mbt7preview22read__flattened__fence(source, index);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _tok = _Some;
      return _tok;
    }
  }
  const delimiter = _M0FP37xmatrix13protocol__mbt7preview12repeat__char(96, tick_count);
  let cursor = tick_end;
  while (true) {
    if (cursor < len) {
      const close = _M0FP37xmatrix13protocol__mbt7preview14index__of__sub(source, delimiter, cursor);
      if (close < 0) {
        return undefined;
      }
      let prev_tick;
      if (close > 0) {
        const _p = close - 1 | 0;
        prev_tick = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 96;
      } else {
        prev_tick = false;
      }
      let next_tick;
      if ((close + tick_count | 0) < len) {
        const _p = close + tick_count | 0;
        next_tick = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 96;
      } else {
        next_tick = false;
      }
      if (prev_tick || next_tick) {
        cursor = close + 1 | 0;
        continue;
      }
      if (_M0FP37xmatrix13protocol__mbt7preview15index__of__char(source, 10, tick_end) >= 0 && _M0FP37xmatrix13protocol__mbt7preview15index__of__char(source, 10, tick_end) < close) {
        return undefined;
      }
      const raw_len = close - tick_end | 0;
      let text;
      let _tmp;
      if (tick_count > 1) {
        let _tmp$2;
        if (raw_len >= 2) {
          let _tmp$3;
          const _p = tick_end;
          if ((_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 32) {
            let _tmp$4;
            const _p$2 = close - 1 | 0;
            if ((_p$2 >>> 0 < source.length ? source.charCodeAt(_p$2) : $oob()) === 32) {
              const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(source, tick_end, close);
              const _ta = _bind._0;
              const _tb = _bind._1;
              _tmp$4 = _tb > _ta;
            } else {
              _tmp$4 = false;
            }
            _tmp$3 = _tmp$4;
          } else {
            _tmp$3 = false;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        _tmp = _tmp$2;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        text = _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, tick_end + 1 | 0, close - 1 | 0);
      } else {
        text = _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, tick_end, close);
      }
      if (text.length === 0) {
        return undefined;
      }
      return new _M0TP37xmatrix13protocol__mbt7preview11InlineToken(_M0FP37xmatrix13protocol__mbt7preview10read__codeN6constrS650, text, close + tick_count | 0);
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview14line__boundary(source, from) {
  const nl = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(source, 10, from);
  return nl < 0 ? source.length : nl;
}
function _M0FP37xmatrix13protocol__mbt7preview24edge__whitespace__bounds(s, start, end) {
  if (end <= start) {
    return false;
  } else {
    if (_M0FP37xmatrix13protocol__mbt7preview13is__js__space(start >>> 0 < s.length ? s.charCodeAt(start) : $oob())) {
      return true;
    } else {
      const _p = end - 1 | 0;
      return _M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
    }
  }
}
function _M0FP37xmatrix13protocol__mbt7preview13read__wrapped(source, index, delimiter, mark) {
  if (!_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(source, index, delimiter)) {
    return undefined;
  }
  const dlen = delimiter.length;
  const content_start = index + dlen | 0;
  const line_end = _M0FP37xmatrix13protocol__mbt7preview14line__boundary(source, content_start);
  let cursor = content_start;
  while (true) {
    if (cursor < line_end) {
      const close = _M0FP37xmatrix13protocol__mbt7preview14index__of__sub(source, delimiter, cursor);
      if (close < 0 || close >= line_end) {
        return undefined;
      }
      if (close > content_start && !_M0FP37xmatrix13protocol__mbt7preview24edge__whitespace__bounds(source, content_start, close)) {
        return new _M0TP37xmatrix13protocol__mbt7preview11InlineToken(new _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Mark(mark), _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, content_start, close), close + dlen | 0);
      }
      cursor = close + dlen | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview11read__media(source, index) {
  const len = source.length;
  const image = (index >>> 0 < source.length ? source.charCodeAt(index) : $oob()) === 33;
  const start = image ? index + 1 | 0 : index;
  if (start >= len || (start >>> 0 < source.length ? source.charCodeAt(start) : $oob()) !== 91) {
    return undefined;
  }
  const label_end = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(source, 93, start + 1 | 0);
  let _tmp;
  if (label_end < 0) {
    _tmp = true;
  } else {
    let _tmp$2;
    if ((label_end + 1 | 0) >= len) {
      _tmp$2 = true;
    } else {
      const _p = label_end + 1 | 0;
      _tmp$2 = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) !== 40;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  const url_end = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(source, 41, label_end + 2 | 0);
  if (url_end < 0) {
    return undefined;
  }
  const nl_text = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(source, 10, start + 1 | 0);
  if (nl_text >= 0 && nl_text < label_end) {
    return undefined;
  }
  const nl_url = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(source, 10, label_end + 2 | 0);
  if (nl_url >= 0 && nl_url < url_end) {
    return undefined;
  }
  if (!image) {
    const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(source, start + 1 | 0, label_end);
    const _ta = _bind._0;
    const _tb = _bind._1;
    if (_ta >= _tb) {
      return undefined;
    }
  } else {
    const _bind = _M0FP37xmatrix13protocol__mbt7preview16js__trim__bounds(source, label_end + 2 | 0, url_end);
    const _ua = _bind._0;
    const _ub = _bind._1;
    if (_ua >= _ub) {
      return undefined;
    }
  }
  return new _M0TP37xmatrix13protocol__mbt7preview11InlineToken(image ? _M0DTP37xmatrix13protocol__mbt7preview9TokenKind5Image__ : _M0DTP37xmatrix13protocol__mbt7preview9TokenKind4Link__, _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, start + 1 | 0, label_end), url_end + 1 | 0);
}
function _M0FP37xmatrix13protocol__mbt7preview14read__autolink(source, index) {
  const len = source.length;
  if ((index >>> 0 < source.length ? source.charCodeAt(index) : $oob()) !== 60) {
    return undefined;
  }
  const after_lt = index + 1 | 0;
  let host_start;
  if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(source, after_lt, "https://")) {
    host_start = after_lt + 8 | 0;
  } else {
    if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(source, after_lt, "http://")) {
      host_start = after_lt + 7 | 0;
    } else {
      return undefined;
    }
  }
  let p = host_start;
  while (true) {
    if (p < len) {
      const _p = p;
      const c = _p >>> 0 < source.length ? source.charCodeAt(_p) : $oob();
      if (_M0FP37xmatrix13protocol__mbt7preview13is__js__space(c) || (c === 60 || c === 62)) {
        break;
      }
      p = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp;
  if (p === host_start) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (p >= len) {
      _tmp$2 = true;
    } else {
      const _p = p;
      _tmp$2 = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) !== 62;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return undefined;
  }
  return new _M0TP37xmatrix13protocol__mbt7preview11InlineToken(_M0DTP37xmatrix13protocol__mbt7preview9TokenKind8Autolink__, _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, after_lt, p), p + 1 | 0);
}
function _M0FP37xmatrix13protocol__mbt7preview20word__code__unit__at(source, index) {
  if (index < 0 || index >= source.length) {
    return false;
  }
  const cu = index >>> 0 < source.length ? source.charCodeAt(index) : $oob();
  if (cu === 95) {
    return true;
  }
  if (cu >= 55296 && cu <= 57343) {
    return false;
  }
  return _M0FP37xmatrix13protocol__mbt7preview19is__unicode__letter(cu) || _M0FP37xmatrix13protocol__mbt7preview19is__unicode__number(cu);
}
function _M0FP37xmatrix13protocol__mbt7preview14read__emphasis(source, index) {
  const len = source.length;
  const marker = index >>> 0 < source.length ? source.charCodeAt(index) : $oob();
  if (marker !== 42 && marker !== 95) {
    return undefined;
  }
  if (marker === 95 && _M0FP37xmatrix13protocol__mbt7preview20word__code__unit__at(source, index - 1 | 0)) {
    return undefined;
  }
  let _tmp;
  if ((index + 1 | 0) < len) {
    const _p = index + 1 | 0;
    _tmp = (_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === marker;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return undefined;
  }
  const line_end = _M0FP37xmatrix13protocol__mbt7preview14line__boundary(source, index + 1 | 0);
  let cursor = index + 1 | 0;
  while (true) {
    if (cursor < line_end) {
      let _tmp$2;
      const _p = cursor;
      if ((_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) !== marker) {
        _tmp$2 = true;
      } else {
        let _tmp$3;
        let _tmp$4;
        if ((cursor + 1 | 0) < len) {
          const _p$2 = cursor + 1 | 0;
          _tmp$4 = (_p$2 >>> 0 < source.length ? source.charCodeAt(_p$2) : $oob()) === marker;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          _tmp$3 = true;
        } else {
          const _p$2 = cursor - 1 | 0;
          _tmp$3 = (_p$2 >>> 0 < source.length ? source.charCodeAt(_p$2) : $oob()) === marker;
        }
        _tmp$2 = _tmp$3;
      }
      if (_tmp$2) {
        cursor = cursor + 1 | 0;
        continue;
      }
      if (marker === 95 && _M0FP37xmatrix13protocol__mbt7preview20word__code__unit__at(source, cursor + 1 | 0)) {
        cursor = cursor + 1 | 0;
        continue;
      }
      if (cursor > (index + 1 | 0) && !_M0FP37xmatrix13protocol__mbt7preview24edge__whitespace__bounds(source, index + 1 | 0, cursor)) {
        return new _M0TP37xmatrix13protocol__mbt7preview11InlineToken(_M0FP37xmatrix13protocol__mbt7preview14read__emphasisN6constrS713, _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, index + 1 | 0, cursor), cursor + 1 | 0);
      }
      cursor = cursor + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview11read__token(source, index) {
  const cu = index >>> 0 < source.length ? source.charCodeAt(index) : $oob();
  if (cu === 96) {
    return _M0FP37xmatrix13protocol__mbt7preview10read__code(source, index);
  }
  if (cu === 42) {
    const _bind = _M0FP37xmatrix13protocol__mbt7preview13read__wrapped(source, index, "***", 1);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _t = _Some;
      return _t;
    }
    const _bind$2 = _M0FP37xmatrix13protocol__mbt7preview13read__wrapped(source, index, "**", 1);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _t = _Some;
      return _t;
    }
    return _M0FP37xmatrix13protocol__mbt7preview14read__emphasis(source, index);
  }
  if (cu === 95) {
    const _bind = _M0FP37xmatrix13protocol__mbt7preview13read__wrapped(source, index, "___", 1);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _t = _Some;
      return _t;
    }
    const _bind$2 = _M0FP37xmatrix13protocol__mbt7preview13read__wrapped(source, index, "__", 1);
    if (_bind$2 === undefined) {
    } else {
      const _Some = _bind$2;
      const _t = _Some;
      return _t;
    }
    return _M0FP37xmatrix13protocol__mbt7preview14read__emphasis(source, index);
  }
  if (cu === 126) {
    return _M0FP37xmatrix13protocol__mbt7preview13read__wrapped(source, index, "~~", 4);
  }
  if (cu === 33 || cu === 91) {
    return _M0FP37xmatrix13protocol__mbt7preview11read__media(source, index);
  }
  if (cu === 60) {
    return _M0FP37xmatrix13protocol__mbt7preview14read__autolink(source, index);
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview16mark__to__string(mark) {
  switch (mark) {
    case 0: {
      return "text";
    }
    case 1: {
      return "strong";
    }
    case 2: {
      return "em";
    }
    case 3: {
      return "code";
    }
    default: {
      return "strike";
    }
  }
}
function _M0FP37xmatrix13protocol__mbt7preview15merge__segments(segments) {
  const merged = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([], 0);
  let i = 0;
  while (true) {
    if (i < segments.len) {
      const _bind = i;
      if (_bind < 0 || _bind >= segments.len) {
        $panic();
      }
      const seg = segments.buf[_bind];
      if (seg.text.length > 0) {
        const mlen = merged.len;
        let _tmp;
        if (mlen > 0) {
          const _bind$2 = mlen - 1 | 0;
          if (_bind$2 < 0 || _bind$2 >= merged.len) {
            $panic();
          }
          _tmp = merged.buf[_bind$2].mark === seg.mark;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          const _bind$2 = mlen - 1 | 0;
          const _tmp$2 = seg.mark;
          const _bind$3 = mlen - 1 | 0;
          if (_bind$3 < 0 || _bind$3 >= merged.len) {
            $panic();
          }
          const _bind$4 = new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(_tmp$2, `${merged.buf[_bind$3].text}${seg.text}`);
          if (_bind$2 < 0 || _bind$2 >= merged.len) {
            $panic();
          }
          merged.buf[_bind$2] = _bind$4;
        } else {
          _M0MPC15array5Array4pushGUiiEE(merged, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(seg.mark, seg.text));
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return merged;
}
function _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(dst, src) {
  let i = 0;
  while (true) {
    if (i < src.len) {
      const _bind = i;
      if (_bind < 0 || _bind >= src.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUiiEE(dst, src.buf[_bind]);
      i = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt7preview13parse__inline(source, base_mark) {
  const len = source.length;
  const segments = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([], 0);
  const base_str = _M0FP37xmatrix13protocol__mbt7preview16mark__to__string(base_mark);
  let text_start = 0;
  let index = 0;
  while (true) {
    if (index < len) {
      const _bind = _M0FP37xmatrix13protocol__mbt7preview13escaped__char(source, index);
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _esc = _Some;
        if (index > text_start) {
          _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(base_str, _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, text_start, index)));
        }
        _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(base_str, _esc));
        index = index + 2 | 0;
        text_start = index;
        continue;
      }
      const mid_heading_end = _M0FP37xmatrix13protocol__mbt7preview32read__mid__line__heading__marker(source, index);
      if (mid_heading_end > index) {
        if (index > text_start) {
          _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(base_str, _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, text_start, index)));
        }
        index = mid_heading_end;
        text_start = index;
        continue;
      }
      const _bind$2 = _M0FP37xmatrix13protocol__mbt7preview11read__token(source, index);
      if (_bind$2 === undefined) {
        index = index + 1 | 0;
      } else {
        const _Some = _bind$2;
        const _token = _Some;
        if (index > text_start) {
          _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(base_str, _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, text_start, index)));
        }
        const _bind$3 = _token.kind;
        switch (_bind$3.$tag) {
          case 1: {
            _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(segments, _M0FP37xmatrix13protocol__mbt7preview13parse__inline(_token.text, base_mark));
            break;
          }
          case 2: {
            if (_M0FP37xmatrix13protocol__mbt7preview8js__trim(_token.text).length > 0) {
              _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(segments, _M0FP37xmatrix13protocol__mbt7preview13parse__inline(_token.text, base_mark));
            } else {
              _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(base_str, "[Image]"));
            }
            break;
          }
          case 3: {
            _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(base_str, _token.text));
            break;
          }
          default: {
            const _Mark = _bind$3;
            const _x = _Mark._0;
            if (_x === 3) {
              _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("code", _token.text));
            } else {
              _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(segments, _M0FP37xmatrix13protocol__mbt7preview13parse__inline(_token.text, _x));
            }
          }
        }
        index = _token.end;
        text_start = index;
      }
      continue;
    } else {
      break;
    }
  }
  if (len > text_start) {
    _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment(base_str, _M0FP37xmatrix13protocol__mbt7preview8sub__str(source, text_start, len)));
  }
  return _M0FP37xmatrix13protocol__mbt7preview15merge__segments(segments);
}
function _M0FP37xmatrix13protocol__mbt7preview20parse__preview__line(raw_line, single_line) {
  let line = raw_line;
  const trimmed_start = _M0FP37xmatrix13protocol__mbt7preview15js__trim__start(line);
  if (trimmed_start.length > 0 && (0 >>> 0 < trimmed_start.length ? trimmed_start.charCodeAt(0) : $oob()) === 62) {
    const _bind = _M0FP37xmatrix13protocol__mbt7preview25strip__blockquote__prefix(trimmed_start);
    const _after_bq = _bind._0;
    line = _M0FP37xmatrix13protocol__mbt7preview17strip__alert__tag(_after_bq);
    if (_M0FP37xmatrix13protocol__mbt7preview8js__trim(line).length === 0 || (_M0FP37xmatrix13protocol__mbt7preview19is__thematic__break(line) || _M0FP37xmatrix13protocol__mbt7preview26is__table__separator__line(line))) {
      return new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([], 0);
    }
  }
  const ts = _M0FP37xmatrix13protocol__mbt7preview15js__trim__start(line);
  if (single_line && _M0FP37xmatrix13protocol__mbt7preview16starts__with__at(ts, 0, "```")) {
    const _bind = _M0FP37xmatrix13protocol__mbt7preview22read__flattened__fence(ts, 0);
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _fence = _Some;
      const rest = _M0FP37xmatrix13protocol__mbt7preview15js__trim__start(_M0FP37xmatrix13protocol__mbt7preview8sub__str(ts, _fence.end, ts.length));
      if (rest.length > 0) {
        const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("code", _fence.text), _M0FP37xmatrix13protocol__mbt7preview20parse__preview__lineN6recordS771], 2);
        _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(out, _M0FP37xmatrix13protocol__mbt7preview13parse__inline(rest, 0));
        return out;
      } else {
        return new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("code", _fence.text)], 1);
      }
    }
  }
  const _bind = _M0FP37xmatrix13protocol__mbt7preview21extract__atx__heading(ts);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _heading_body = _Some;
    if (single_line) {
      const break_index = _M0FP37xmatrix13protocol__mbt7preview31find__flattened__heading__break(_heading_body);
      if (break_index > 0) {
        const head_part = _M0FP37xmatrix13protocol__mbt7preview13js__trim__end(_M0FP37xmatrix13protocol__mbt7preview8sub__str(_heading_body, 0, break_index));
        const rest_part = _M0FP37xmatrix13protocol__mbt7preview15js__trim__start(_M0FP37xmatrix13protocol__mbt7preview8sub__str(_heading_body, break_index, _heading_body.length));
        const out = _M0FP37xmatrix13protocol__mbt7preview13parse__inline(head_part, 1);
        _M0MPC15array5Array4pushGUiiEE(out, _M0FP37xmatrix13protocol__mbt7preview20parse__preview__lineN6recordS772);
        _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(out, _M0FP37xmatrix13protocol__mbt7preview20parse__preview__line(rest_part, true));
        return out;
      }
    }
    return _M0FP37xmatrix13protocol__mbt7preview13parse__inline(_heading_body, 1);
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt7preview17match__task__list(ts);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    const _checked = _x._0;
    const _end_idx = _x._1;
    const marker = _checked ? "☑ " : "☐ ";
    const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("text", marker)], 1);
    _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(out, _M0FP37xmatrix13protocol__mbt7preview13parse__inline(_M0FP37xmatrix13protocol__mbt7preview8sub__str(ts, _end_idx, ts.length), 0));
    return out;
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt7preview19match__bullet__list(ts);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _end_idx = _Some;
    const out = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([_M0FP37xmatrix13protocol__mbt7preview20parse__preview__lineN6recordS773], 1);
    _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(out, _M0FP37xmatrix13protocol__mbt7preview13parse__inline(_M0FP37xmatrix13protocol__mbt7preview8sub__str(ts, _end_idx, ts.length), 0));
    return out;
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt7preview21extract__table__cells(line);
  if (_bind$4 === undefined) {
    return _M0FP37xmatrix13protocol__mbt7preview13parse__inline(line, 0);
  } else {
    const _Some = _bind$4;
    const _table_cells = _Some;
    return _M0FP37xmatrix13protocol__mbt7preview13parse__inline(_table_cells, 0);
  }
}
function _M0FP37xmatrix13protocol__mbt7preview38strip__conflicting__strong__delimiters(text) {
  const len = text.length;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let chunk_start = 0;
  let index = 0;
  while (true) {
    if (index < len) {
      const _bind = _M0FP37xmatrix13protocol__mbt7preview10read__code(text, index);
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _code = _Some;
        index = _code.end;
        continue;
      }
      if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(text, index, "**") || _M0FP37xmatrix13protocol__mbt7preview16starts__with__at(text, index, "__")) {
        if (index > chunk_start) {
          const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(text, chunk_start, index);
          sb.val = `${sb.val}${_p}`;
        }
        index = index + 2 | 0;
        chunk_start = index;
        continue;
      }
      index = index + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (chunk_start === 0) {
    return text;
  } else {
    if (len > chunk_start) {
      const _p = _M0FP37xmatrix13protocol__mbt7preview8sub__str(text, chunk_start, len);
      sb.val = `${sb.val}${_p}`;
    }
    return sb.val;
  }
}
function _M0FP37xmatrix13protocol__mbt7preview18wrap__inline__code(code) {
  const len = code.length;
  let longest = 0;
  let current = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if ((_p >>> 0 < code.length ? code.charCodeAt(_p) : $oob()) === 96) {
        current = current + 1 | 0;
        if (current > longest) {
          longest = current;
        }
      } else {
        current = 0;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const fence = _M0FP37xmatrix13protocol__mbt7preview12repeat__char(96, longest + 1 | 0);
  let needs_space;
  if (len > 0) {
    let _tmp;
    if ((0 >>> 0 < code.length ? code.charCodeAt(0) : $oob()) === 96) {
      _tmp = true;
    } else {
      const _p = len - 1 | 0;
      _tmp = (_p >>> 0 < code.length ? code.charCodeAt(_p) : $oob()) === 96;
    }
    needs_space = _tmp;
  } else {
    needs_space = false;
  }
  return needs_space ? `${fence} ${code} ${fence}` : `${fence}${code}${fence}`;
}
function _M0FP37xmatrix13protocol__mbt7preview23normalize__single__line(line) {
  let text = line;
  const _bind = _M0FP37xmatrix13protocol__mbt7preview25strip__blockquote__prefix(text);
  const _after_bq = _bind._0;
  const _had_bq = _bind._1;
  if (_had_bq) {
    text = _M0FP37xmatrix13protocol__mbt7preview8js__trim(_after_bq);
    text = _M0FP37xmatrix13protocol__mbt7preview8js__trim(_M0FP37xmatrix13protocol__mbt7preview17strip__alert__tag(text));
    if (text.length === 0 || (_M0FP37xmatrix13protocol__mbt7preview19is__thematic__break(text) || _M0FP37xmatrix13protocol__mbt7preview26is__table__separator__line(text))) {
      return "";
    }
  }
  const _bind$2 = _M0FP37xmatrix13protocol__mbt7preview21extract__atx__heading(text);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _heading = _Some;
    const inner = _M0FP37xmatrix13protocol__mbt7preview33collapse__js__whitespace__trimmed(_M0FP37xmatrix13protocol__mbt7preview38strip__conflicting__strong__delimiters(_heading));
    return inner.length > 0 ? `**${inner}**` : "";
  }
  const _bind$3 = _M0FP37xmatrix13protocol__mbt7preview17match__task__list(text);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    const _checked = _x._0;
    const _end_idx = _x._1;
    const marker = _checked ? "☑" : "☐";
    const rest = _M0FP37xmatrix13protocol__mbt7preview33collapse__js__whitespace__trimmed(_M0FP37xmatrix13protocol__mbt7preview8sub__str(text, _end_idx, text.length));
    return rest.length > 0 ? `${marker} ${rest}` : "";
  }
  const _bind$4 = _M0FP37xmatrix13protocol__mbt7preview19match__bullet__list(text);
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _end_idx = _Some;
    const rest = _M0FP37xmatrix13protocol__mbt7preview33collapse__js__whitespace__trimmed(_M0FP37xmatrix13protocol__mbt7preview8sub__str(text, _end_idx, text.length));
    return rest.length > 0 ? `• ${rest}` : "";
  }
  const _bind$5 = _M0FP37xmatrix13protocol__mbt7preview21extract__table__cells(text);
  if (_bind$5 === undefined) {
    return _M0FP37xmatrix13protocol__mbt7preview33collapse__js__whitespace__trimmed(text);
  } else {
    const _Some = _bind$5;
    return _Some;
  }
}
function _M0FP37xmatrix13protocol__mbt7preview38normalize__markdown__to__preview__line(source) {
  const _bind = _M0FP37xmatrix13protocol__mbt7preview21scan__preview__blocks(source, true);
  const _blocks = _bind._0;
  const parts = new _M0TPB5ArrayGsE([], 0);
  let i = 0;
  while (true) {
    if (i < _blocks.len) {
      const _bind$2 = i;
      if (_bind$2 < 0 || _bind$2 >= _blocks.len) {
        $panic();
      }
      const _bind$3 = _blocks.buf[_bind$2];
      switch (_bind$3.$tag) {
        case 2: {
          break;
        }
        case 0: {
          const _CodeBlock = _bind$3;
          const _code = _CodeBlock._0;
          _M0MPC15array5Array4pushGUiiEE(parts, _M0FP37xmatrix13protocol__mbt7preview18wrap__inline__code(_code));
          break;
        }
        default: {
          const _LineBlock = _bind$3;
          const _line = _LineBlock._0;
          const normalized = _M0FP37xmatrix13protocol__mbt7preview23normalize__single__line(_M0FP37xmatrix13protocol__mbt7preview8js__trim(_line));
          if (normalized.length > 0) {
            _M0MPC15array5Array4pushGUiiEE(parts, normalized);
          }
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (parts.len === 0) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let j = 0;
  while (true) {
    if (j < parts.len) {
      if (j > 0) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
      }
      const _bind$2 = j;
      if (_bind$2 < 0 || _bind$2 >= parts.len) {
        $panic();
      }
      const _p = parts.buf[_bind$2];
      sb.val = `${sb.val}${_p}`;
      j = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt7preview32collapse__ascii__blanks__trimmed(sb.val);
}
function _M0FP37xmatrix13protocol__mbt7preview33find__unclosed__inline__delimiter(source, limit) {
  const len = source.length;
  let index = 0;
  while (true) {
    if (index < limit && index < len) {
      let _tmp;
      const _p = index;
      if ((_p >>> 0 < source.length ? source.charCodeAt(_p) : $oob()) === 92) {
        _tmp = (index + 1 | 0) < len;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        index = index + 2 | 0;
        continue;
      }
      const _bind = _M0FP37xmatrix13protocol__mbt7preview11read__token(source, index);
      if (_bind === undefined) {
        index = index + 1 | 0;
      } else {
        const _Some = _bind;
        const _token = _Some;
        if (_token.end <= limit) {
          index = _token.end;
          continue;
        }
        if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(source, index, "**")) {
          return new _M0TP37xmatrix13protocol__mbt7preview13OpenDelimiter(index, "**");
        }
        if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(source, index, "__")) {
          return new _M0TP37xmatrix13protocol__mbt7preview13OpenDelimiter(index, "__");
        }
        if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(source, index, "~~")) {
          return new _M0TP37xmatrix13protocol__mbt7preview13OpenDelimiter(index, "~~");
        }
        const _p$2 = index;
        if ((_p$2 >>> 0 < source.length ? source.charCodeAt(_p$2) : $oob()) === 96) {
          let tick_end = index;
          while (true) {
            let _tmp$2;
            if (tick_end < len) {
              const _p$3 = tick_end;
              _tmp$2 = (_p$3 >>> 0 < source.length ? source.charCodeAt(_p$3) : $oob()) === 96;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              tick_end = tick_end + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return new _M0TP37xmatrix13protocol__mbt7preview13OpenDelimiter(index, _M0FP37xmatrix13protocol__mbt7preview12repeat__char(96, tick_end - index | 0));
        }
        return undefined;
      }
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix13protocol__mbt7preview27truncate__preview__balanced(normalized, max_length) {
  if (normalized.length <= max_length) {
    return normalized;
  }
  const _bind = _M0FP37xmatrix13protocol__mbt7preview33find__unclosed__inline__delimiter(normalized, max_length - 3 | 0);
  if (_bind === undefined) {
    return `${_M0FP37xmatrix13protocol__mbt7preview24slice__code__units__safe(normalized, max_length - 3 | 0)}...`;
  } else {
    const _Some = _bind;
    const _open = _Some;
    const dlen = _open.delim.length;
    const budget = (max_length - 3 | 0) - dlen | 0;
    return budget <= (_open.start + dlen | 0) ? `${_M0FP37xmatrix13protocol__mbt7preview13js__trim__end(_M0FP37xmatrix13protocol__mbt7preview24slice__code__units__safe(normalized, _open.start))}...` : `${_M0FP37xmatrix13protocol__mbt7preview13js__trim__end(_M0FP37xmatrix13protocol__mbt7preview24slice__code__units__safe(normalized, budget))}...${_open.delim}`;
  }
}
function _M0FP37xmatrix13protocol__mbt7preview34prepare__body__for__preview__label(body) {
  const without_head = _M0FP37xmatrix13protocol__mbt7preview26without__discussion__heads(body);
  const base = without_head.length === 0 ? body : without_head;
  return _M0FP37xmatrix13protocol__mbt7preview36strip__comment__header__for__preview(base);
}
function _M0FP37xmatrix13protocol__mbt7preview26finalize__labeled__preview(labeled) {
  const normalized = _M0FP37xmatrix13protocol__mbt7preview20postgres__json__text(_M0FP37xmatrix13protocol__mbt7preview38normalize__markdown__to__preview__line(labeled));
  return _M0FP37xmatrix13protocol__mbt7preview27truncate__preview__balanced(normalized, 240);
}
function _M0FP37xmatrix13protocol__mbt7preview38compact__message__body__preview__plain(body) {
  return _M0FP37xmatrix13protocol__mbt7preview26finalize__labeled__preview(_M0FP37xmatrix13protocol__mbt7preview34prepare__body__for__preview__label(body));
}
function _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__array(source) {
  const cleaned = _M0FP37xmatrix13protocol__mbt7preview36strip__comment__header__for__preview(source);
  if (cleaned.length === 0) {
    return new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([], 0);
  }
  const _bind = _M0FP37xmatrix13protocol__mbt7preview21scan__preview__blocks(cleaned, false);
  const _blocks = _bind._0;
  const _single_line = _bind._1;
  const segments = new _M0TPB5ArrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE([], 0);
  let emitted_line = false;
  let i = 0;
  while (true) {
    if (i < _blocks.len) {
      const _bind$2 = i;
      if (_bind$2 < 0 || _bind$2 >= _blocks.len) {
        $panic();
      }
      const _bind$3 = _blocks.buf[_bind$2];
      switch (_bind$3.$tag) {
        case 2: {
          if (emitted_line) {
            _M0MPC15array5Array4pushGUiiEE(segments, _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__arrayN6recordS886);
          }
          break;
        }
        case 0: {
          const _CodeBlock = _bind$3;
          const _code = _CodeBlock._0;
          if (emitted_line) {
            _M0MPC15array5Array4pushGUiiEE(segments, _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__arrayN6recordS887);
          }
          emitted_line = true;
          _M0MPC15array5Array4pushGUiiEE(segments, new _M0TP37xmatrix13protocol__mbt7preview17RawPreviewSegment("code", _code));
          break;
        }
        default: {
          const _LineBlock = _bind$3;
          const _line = _LineBlock._0;
          const line_segments = _M0FP37xmatrix13protocol__mbt7preview20parse__preview__line(_line, _single_line);
          if (line_segments.len > 0) {
            if (emitted_line) {
              _M0MPC15array5Array4pushGUiiEE(segments, _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__arrayN6recordS888);
            }
            emitted_line = true;
            _M0FP37xmatrix13protocol__mbt7preview21append__all__segments(segments, line_segments);
          }
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt7preview15merge__segments(segments);
}
function _M0FP37xmatrix13protocol__mbt7preview31inline__preview__segments__core(source) {
  const _bind = _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__array(source);
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE(new _M0TPB9ArrayViewGRP37xmatrix13protocol__mbt7preview17RawPreviewSegmentE(_bind.buf, 0, _bind.len));
}
function _M0FP37xmatrix13protocol__mbt7preview20plain__preview__text(source) {
  const segs = _M0FP37xmatrix13protocol__mbt7preview32inline__preview__segments__array(source);
  if (segs.len === 0) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < segs.len) {
      const _bind = i;
      if (_bind < 0 || _bind >= segs.len) {
        $panic();
      }
      const _p = segs.buf[_bind].text;
      sb.val = `${sb.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix13protocol__mbt7preview33collapse__js__whitespace__trimmed(sb.val);
}
function _M0FP37xmatrix13protocol__mbt7preview28page__body__safety__max__mib() {
  return 16;
}
function _M0FP37xmatrix13protocol__mbt7preview30page__body__safety__max__bytes() {
  return 16777216;
}
function _M0FP37xmatrix13protocol__mbt7preview39is__within__page__body__safety__ceiling(utf8_byte_length) {
  return utf8_byte_length >= 0 && utf8_byte_length <= 16777216;
}
function _M0FP37xmatrix13protocol__mbt7preview25page__briefing__max__days() {
  return 365;
}
function _M0FP37xmatrix13protocol__mbt7preview24page__document__fragment() {
  return "prosemirror";
}
function _M0FP37xmatrix13protocol__mbt7preview28max__message__norn__programs() {
  return 20;
}
function _M0FP37xmatrix13protocol__mbt7preview34space__dream__channel__created__by() {
  return "space-dream";
}
function _M0FP37xmatrix13protocol__mbt7preview28space__dream__channel__title() {
  return "Memory Dream";
}
function _M0FP37xmatrix13protocol__mbt7preview19page__result__kinds() {
  return ["shipped", "decided", "problem", "fixed", "number"];
}
function _M0FP37xmatrix13protocol__mbt7preview22is__page__result__kind(kind) {
  return kind === "shipped" || (kind === "decided" || (kind === "problem" || (kind === "fixed" || kind === "number")));
}
function _M0FP37xmatrix13protocol__mbt7preview21page__briefing__tones() {
  return ["risk", "shift", "win", "note"];
}
function _M0FP37xmatrix13protocol__mbt7preview24is__page__briefing__tone(tone) {
  return tone === "risk" || (tone === "shift" || (tone === "win" || tone === "note"));
}
function _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specs() {
  return [_M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS916, _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS917, _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS918, _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specsN6recordS919];
}
function _M0FP37xmatrix13protocol__mbt7preview26page__cursor__trail__verbs() {
  return ["reading", "editing"];
}
function _M0FP37xmatrix13protocol__mbt7preview29is__page__cursor__trail__verb(verb) {
  return verb === "reading" || verb === "editing";
}
function _M0FP37xmatrix13protocol__mbt7preview27page__cursor__trail__scopes() {
  return ["section", "full", "outline", "changes", "search", "block", "injected"];
}
function _M0FP37xmatrix13protocol__mbt7preview30is__page__cursor__trail__scope(scope) {
  return scope === "section" || (scope === "full" || (scope === "outline" || (scope === "changes" || (scope === "search" || (scope === "block" || scope === "injected")))));
}
function _M0FP37xmatrix13protocol__mbt7preview28space__dream__finding__kinds() {
  return ["contradiction", "stale", "duplicate", "bloat", "orphan", "structure"];
}
function _M0FP37xmatrix13protocol__mbt7preview31is__space__dream__finding__kind(kind) {
  return kind === "contradiction" || (kind === "stale" || (kind === "duplicate" || (kind === "bloat" || (kind === "orphan" || kind === "structure"))));
}
function _M0FP37xmatrix13protocol__mbt7preview24space__dream__severities() {
  return ["high", "medium", "low"];
}
function _M0FP37xmatrix13protocol__mbt7preview26is__space__dream__severity(severity) {
  return severity === "high" || (severity === "medium" || severity === "low");
}
function _M0FP37xmatrix13protocol__mbt7preview29space__dream__proposal__kinds() {
  return ["delete_empty", "rename_page", "reparent_page", "merge_pages", "prune_page", "resolve_contradiction", "update_stale", "organize_structure"];
}
function _M0FP37xmatrix13protocol__mbt7preview32is__space__dream__proposal__kind(kind) {
  return kind === "delete_empty" || (kind === "rename_page" || (kind === "reparent_page" || (kind === "merge_pages" || (kind === "prune_page" || (kind === "resolve_contradiction" || (kind === "update_stale" || kind === "organize_structure"))))));
}
function _M0FP37xmatrix13protocol__mbt7preview27format__page__author__label(label, client_id, app_name) {
  _L: {
    if (client_id === undefined) {
      break _L;
    } else {
      const _Some = client_id;
      const _cid = _Some;
      if (app_name === undefined) {
        break _L;
      } else {
        const _Some$2 = app_name;
        const _name = _Some$2;
        return _cid.length > 0 && (_cid.length <= 300 && (_name.length > 0 && _name.length <= 80)) ? `${label} via ${_name}` : label;
      }
    }
  }
  return label;
}
function _M0FP37xmatrix13protocol__mbt7preview28compute__page__author__color(kind, id) {
  const combined = `${kind}:${id}`;
  const len = combined.length;
  let hash = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const cu = _p >>> 0 < combined.length ? combined.charCodeAt(_p) : $oob();
      hash = ((Math.imul(hash, 31) | 0) >>> 0) + (cu >>> 0) | 0;
      if (cu >= 55296 && (cu <= 56319 && (i + 1 | 0) < len)) {
        const _p$2 = i + 1 | 0;
        const next = _p$2 >>> 0 < combined.length ? combined.charCodeAt(_p$2) : $oob();
        if (next >= 56320 && next <= 57343) {
          i = i + 2 | 0;
        } else {
          i = i + 1 | 0;
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  if (7 === 0) {
    $panic();
  }
  const idx = (hash >>> 0) % (7 >>> 0) | 0;
  return idx >>> 0 < _M0FP37xmatrix13protocol__mbt7preview20page__author__colors.length ? _M0FP37xmatrix13protocol__mbt7preview20page__author__colors[idx] : $oob();
}
function _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, value, width) {
  const digits = new _M0TPB5ArrayGiE([], 0);
  let v = value;
  let k = 0;
  while (true) {
    if (k < width) {
      if (10 === 0) {
        $panic();
      }
      _M0MPC15array5Array4pushGiE(digits, v % 10 | 0);
      if (10 === 0) {
        $panic();
      }
      v = v / 10 | 0;
      k = k + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let idx = width - 1 | 0;
  while (true) {
    if (idx >= 0) {
      const _bind = idx;
      if (_bind < 0 || _bind >= digits.len) {
        $panic();
      }
      _M0IPB13StringBuilderPB6Logger11write__char(sb, 48 + digits.buf[_bind] | 0);
      idx = idx - 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__string(ms) {
  if (!(ms >= -8.64e+15 && ms <= 8.64e+15)) {
    $panic("Invalid time value");
  }
  const total_ms = $i64_trunc_f64(ms);
  if (_M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__stringN7day__msS953 === 0n) {
    $panic();
  }
  let day = BigInt.asUintN(64, BigInt.asIntN(64, total_ms) / BigInt.asIntN(64, _M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__stringN7day__msS953));
  if (_M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__stringN7day__msS953 === 0n) {
    $panic();
  }
  let rem = BigInt.asUintN(64, BigInt.asIntN(64, total_ms) % BigInt.asIntN(64, _M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__stringN7day__msS953));
  if (BigInt.asIntN(64, rem) < BigInt.asIntN(64, 0n)) {
    rem = BigInt.asUintN(64, rem + _M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__stringN7day__msS953);
    day = BigInt.asUintN(64, day - 1n);
  }
  if (3600000n === 0n) {
    $panic();
  }
  const hour = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, rem) / BigInt.asIntN(64, 3600000n)))) | 0;
  if (3600000n === 0n) {
    $panic();
  }
  const rem2 = BigInt.asUintN(64, BigInt.asIntN(64, rem) % BigInt.asIntN(64, 3600000n));
  if (60000n === 0n) {
    $panic();
  }
  const minute = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, rem2) / BigInt.asIntN(64, 60000n)))) | 0;
  if (60000n === 0n) {
    $panic();
  }
  const rem3 = BigInt.asUintN(64, BigInt.asIntN(64, rem2) % BigInt.asIntN(64, 60000n));
  if (1000n === 0n) {
    $panic();
  }
  const second = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, rem3) / BigInt.asIntN(64, 1000n)))) | 0;
  if (1000n === 0n) {
    $panic();
  }
  const millis = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asIntN(64, rem3) % BigInt.asIntN(64, 1000n)))) | 0;
  const z = BigInt.asUintN(64, day + 719468n);
  if (146097n === 0n) {
    $panic();
  }
  const era = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asIntN(64, z) >= BigInt.asIntN(64, 0n) ? z : BigInt.asUintN(64, z - 146096n)) / BigInt.asIntN(64, 146097n));
  const doe = BigInt.asUintN(64, z - BigInt.asUintN(64, era * 146097n));
  if (1460n === 0n) {
    $panic();
  }
  const _tmp = BigInt.asUintN(64, doe - BigInt.asUintN(64, BigInt.asIntN(64, doe) / BigInt.asIntN(64, 1460n)));
  if (36524n === 0n) {
    $panic();
  }
  const _tmp$2 = BigInt.asUintN(64, _tmp + BigInt.asUintN(64, BigInt.asIntN(64, doe) / BigInt.asIntN(64, 36524n)));
  if (146096n === 0n) {
    $panic();
  }
  if (365n === 0n) {
    $panic();
  }
  const yoe = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, _tmp$2 - BigInt.asUintN(64, BigInt.asIntN(64, doe) / BigInt.asIntN(64, 146096n)))) / BigInt.asIntN(64, 365n));
  const y = BigInt.asUintN(64, yoe + BigInt.asUintN(64, era * 400n));
  const _tmp$3 = BigInt.asUintN(64, 365n * yoe);
  if (4n === 0n) {
    $panic();
  }
  const _tmp$4 = BigInt.asUintN(64, _tmp$3 + BigInt.asUintN(64, BigInt.asIntN(64, yoe) / BigInt.asIntN(64, 4n)));
  if (100n === 0n) {
    $panic();
  }
  const doy = BigInt.asUintN(64, doe - BigInt.asUintN(64, _tmp$4 - BigInt.asUintN(64, BigInt.asIntN(64, yoe) / BigInt.asIntN(64, 100n))));
  if (153n === 0n) {
    $panic();
  }
  const mp = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, 5n * doy) + 2n)) / BigInt.asIntN(64, 153n));
  if (5n === 0n) {
    $panic();
  }
  const d = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asUintN(64, doy - BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, 153n * mp) + 2n)) / BigInt.asIntN(64, 5n))) + 1n))) | 0;
  const m = Number(BigInt.asIntN(32, BigInt.asUintN(64, mp + (BigInt.asIntN(64, mp) < BigInt.asIntN(64, 10n) ? 3n : 18446744073709551607n)))) | 0;
  const year = Number(BigInt.asIntN(32, BigInt.asUintN(64, y + (m <= 2 ? 1n : 0n)))) | 0;
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  if (year >= 0 && year <= 9999) {
    _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, year, 4);
  } else {
    if (year < 0) {
      _M0IPB13StringBuilderPB6Logger11write__char(sb, 45);
      _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, -year | 0, 6);
    } else {
      _M0IPB13StringBuilderPB6Logger11write__char(sb, 43);
      _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, year, 6);
    }
  }
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 45);
  _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, m, 2);
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 45);
  _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, d, 2);
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 84);
  _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, hour, 2);
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 58);
  _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, minute, 2);
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 58);
  _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, second, 2);
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 46);
  _M0FP37xmatrix13protocol__mbt7preview19write__zero__padded(sb, millis, 3);
  _M0IPB13StringBuilderPB6Logger11write__char(sb, 90);
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt7preview23briefing__window__hours(key) {
  return key === "day" ? 24 : key === "week" ? 168 : key === "month" ? 720 : key === "year" ? 8760 : $panic(`Unknown briefing window key: ${key}`);
}
function _M0FP37xmatrix13protocol__mbt7preview31compute__page__briefing__window(now, key) {
  const hours = _M0FP37xmatrix13protocol__mbt7preview23briefing__window__hours(key);
  const to_ms = _M0MPC16double6Double5floor(now / 3600000) * 3600000 + 3600000;
  const from_ms = to_ms - hours * 3600000;
  return new _M0TP37xmatrix13protocol__mbt7preview23PageBriefingWindowRange(_M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__string(from_ms), _M0FP37xmatrix13protocol__mbt7preview26epoch__ms__to__iso__string(to_ms));
}
function _M0FP37xmatrix13protocol__mbt7preview28is__supported__norn__edition(edition) {
  return edition === "1";
}
function _M0FP37xmatrix13protocol__mbt7preview23is__ascii__ident__start(cu) {
  return cu >= 65 && cu <= 90 || (cu >= 97 && cu <= 122 || cu === 95);
}
function _M0FP37xmatrix13protocol__mbt7preview22is__ascii__ident__cont(cu) {
  return _M0FP37xmatrix13protocol__mbt7preview23is__ascii__ident__start(cu) || cu >= 48 && cu <= 57;
}
function _M0FP37xmatrix13protocol__mbt7preview24is__norn__edition__token(s) {
  const len = s.length;
  if (len === 0) {
    return false;
  }
  let need_digit = true;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c >= 48 && c <= 57) {
        need_digit = false;
      } else {
        if (c === 46 && !need_digit) {
          need_digit = true;
        } else {
          return false;
        }
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return !need_digit;
}
function _M0FP37xmatrix13protocol__mbt7preview30is__valid__norn__program__name(s) {
  const len = s.length;
  if (len === 0) {
    return false;
  }
  let cp_count = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c0 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      let cp = c0;
      if (c0 >= 55296 && c0 <= 56319) {
        if ((i + 1 | 0) >= len) {
          return false;
        }
        const _p$2 = i + 1 | 0;
        const c1 = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
        if (c1 < 56320 || c1 > 57343) {
          return false;
        }
        cp = (65536 + (c0 - 55296 << 10) | 0) + (c1 - 56320 | 0) | 0;
        i = i + 2 | 0;
      } else {
        if (c0 >= 56320 && c0 <= 57343) {
          return false;
        } else {
          i = i + 1 | 0;
        }
      }
      cp_count = cp_count + 1 | 0;
      if (cp_count > 40) {
        return false;
      }
      if (cp_count === 1) {
        if (!_M0FP37xmatrix13protocol__mbt7preview19is__unicode__letter(cp)) {
          return false;
        }
      } else {
        if (!(_M0FP37xmatrix13protocol__mbt7preview19is__unicode__letter(cp) || (_M0FP37xmatrix13protocol__mbt7preview19is__unicode__number(cp) || (cp === 95 || cp === 45)))) {
          return false;
        }
      }
      continue;
    } else {
      break;
    }
  }
  return cp_count >= 1;
}
function _M0FP37xmatrix13protocol__mbt7preview30is__valid__norn__library__name(s) {
  const len = s.length;
  let _tmp;
  if (len < 1) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (len > 40) {
      _tmp$2 = true;
    } else {
      const _p = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
      _tmp$2 = !(_p >= 65 && _p <= 90);
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return false;
  }
  let i = 1;
  while (true) {
    if (i < len) {
      const _p = i;
      if (!_M0FP37xmatrix13protocol__mbt7preview22is__ascii__ident__cont(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob())) {
        return false;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt7preview28is__ascii__ident__40__bounds(s, start, end) {
  const n = end - start | 0;
  if (n < 1 || (n > 40 || !_M0FP37xmatrix13protocol__mbt7preview23is__ascii__ident__start(start >>> 0 < s.length ? s.charCodeAt(start) : $oob()))) {
    return false;
  }
  let i = start + 1 | 0;
  while (true) {
    if (i < end) {
      const _p = i;
      if (!_M0FP37xmatrix13protocol__mbt7preview22is__ascii__ident__cont(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob())) {
        return false;
      }
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix13protocol__mbt7preview33is__valid__norn__fact__type__name(s) {
  const dot = _M0FP37xmatrix13protocol__mbt7preview15index__of__char(s, 46, 0);
  return dot < 0 ? _M0FP37xmatrix13protocol__mbt7preview28is__ascii__ident__40__bounds(s, 0, s.length) : _M0FP37xmatrix13protocol__mbt7preview28is__ascii__ident__40__bounds(s, 0, dot) && _M0FP37xmatrix13protocol__mbt7preview28is__ascii__ident__40__bounds(s, dot + 1 | 0, s.length);
}
function _M0FP37xmatrix13protocol__mbt7preview16split__js__words(info) {
  const len = info.length;
  const words = new _M0TPB5ArrayGsE([], 0);
  let i = 0;
  while (true) {
    if (i < len) {
      while (true) {
        let _tmp;
        if (i < len) {
          const _p = i;
          _tmp = _M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < info.length ? info.charCodeAt(_p) : $oob());
        } else {
          _tmp = false;
        }
        if (_tmp) {
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const start = i;
      while (true) {
        let _tmp;
        if (i < len) {
          const _p = i;
          _tmp = !_M0FP37xmatrix13protocol__mbt7preview13is__js__space(_p >>> 0 < info.length ? info.charCodeAt(_p) : $oob());
        } else {
          _tmp = false;
        }
        if (_tmp) {
          i = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (i > start) {
        _M0MPC15array5Array4pushGUiiEE(words, _M0FP37xmatrix13protocol__mbt7preview8sub__str(info, start, i));
      }
      continue;
    } else {
      break;
    }
  }
  return words;
}
function _M0FP37xmatrix13protocol__mbt7preview17join__words__from(words, start_idx) {
  if (start_idx >= words.len) {
    return "";
  }
  const sb = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = start_idx;
  while (true) {
    if (i < words.len) {
      if (i > start_idx) {
        _M0IPB13StringBuilderPB6Logger11write__char(sb, 32);
      }
      const _bind = i;
      if (_bind < 0 || _bind >= words.len) {
        $panic();
      }
      const _p = words.buf[_bind];
      sb.val = `${sb.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return sb.val;
}
function _M0FP37xmatrix13protocol__mbt7preview27parse__norn__header__tokens(info, keyword, default_name) {
  const words = _M0FP37xmatrix13protocol__mbt7preview16split__js__words(info);
  let _tmp;
  if (words.len < 2) {
    _tmp = true;
  } else {
    if (0 >= words.len) {
      $panic();
    }
    const _p = words.buf[0];
    const _p$2 = "norn";
    _tmp = !(_p === _p$2);
  }
  if (_tmp) {
    return undefined;
  }
  let edition = undefined;
  let rest_start = 0;
  if (1 >= words.len) {
    $panic();
  }
  if (words.buf[1] === keyword) {
    rest_start = 2;
  } else {
    let _tmp$2;
    if (words.len >= 3) {
      let _tmp$3;
      if (1 >= words.len) {
        $panic();
      }
      if (_M0FP37xmatrix13protocol__mbt7preview24is__norn__edition__token(words.buf[1])) {
        if (2 >= words.len) {
          $panic();
        }
        _tmp$3 = words.buf[2] === keyword;
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      if (1 >= words.len) {
        $panic();
      }
      edition = words.buf[1];
      rest_start = 3;
    } else {
      return undefined;
    }
  }
  const joined = _M0FP37xmatrix13protocol__mbt7preview17join__words__from(words, rest_start);
  const name = rest_start < words.len ? joined : default_name;
  const name_suffix = name.length > 0 ? ` ${name}` : "";
  const _bind = edition;
  let tag;
  if (_bind === undefined) {
    tag = `norn ${keyword}${name_suffix}`;
  } else {
    const _Some = _bind;
    const _ed = _Some;
    tag = `norn ${_ed} ${keyword}${name_suffix}`;
  }
  return { _0: name, _1: edition, _2: tag };
}
function _M0FP37xmatrix13protocol__mbt7preview23parse__norn__lib__block(info) {
  const _bind = _M0FP37xmatrix13protocol__mbt7preview27parse__norn__header__tokens(info, "lib", "");
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _name = _x._0;
    const _edition = _x._1;
    const _tag = _x._2;
    if (_name.length === 0 || !_M0FP37xmatrix13protocol__mbt7preview30is__valid__norn__library__name(_name)) {
      return new _M0TP37xmatrix13protocol__mbt7preview17RawNornNamedBlock(_name, _edition, `\`${_tag}\` names no library: a library name starts with an uppercase letter followed by letters, digits, or _ (at most 40 characters), as in \`norn 1 lib Review\`.`);
    }
    _L: {
      if (_edition === undefined) {
        break _L;
      } else {
        const _Some$2 = _edition;
        const _ed = _Some$2;
        if (!(_ed === "1")) {
          return new _M0TP37xmatrix13protocol__mbt7preview17RawNornNamedBlock(_name, _edition, `\`${_tag}\` uses Norn edition ${_ed}, which this host does not support yet (supported: edition 1).`);
        } else {
          break _L;
        }
      }
    }
    return new _M0TP37xmatrix13protocol__mbt7preview17RawNornNamedBlock(_name, _edition, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt7preview25parse__norn__facts__block(info) {
  const _bind = _M0FP37xmatrix13protocol__mbt7preview27parse__norn__header__tokens(info, "facts", "");
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _name = _x._0;
    const _edition = _x._1;
    const _tag = _x._2;
    if (_name.length === 0 || !_M0FP37xmatrix13protocol__mbt7preview33is__valid__norn__fact__type__name(_name)) {
      return new _M0TP37xmatrix13protocol__mbt7preview17RawNornFactsBlock(_name, _edition, `\`${_tag}\` names no fact type: name one declared type, as in \`norn 1 facts Products.Site\`.`);
    }
    _L: {
      if (_edition === undefined) {
        break _L;
      } else {
        const _Some$2 = _edition;
        const _ed = _Some$2;
        if (!(_ed === "1")) {
          return new _M0TP37xmatrix13protocol__mbt7preview17RawNornFactsBlock(_name, _edition, `\`${_tag}\` uses Norn edition ${_ed}, which this host does not support yet (supported: edition 1).`);
        } else {
          break _L;
        }
      }
    }
    return new _M0TP37xmatrix13protocol__mbt7preview17RawNornFactsBlock(_name, _edition, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt7preview23parse__norn__run__block(info) {
  const _bind = _M0FP37xmatrix13protocol__mbt7preview27parse__norn__header__tokens(info, "run", "main");
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _x = _Some;
    const _name = _x._0;
    const _edition = _x._1;
    const _tag = _x._2;
    if (_name.length === 0 || !_M0FP37xmatrix13protocol__mbt7preview30is__valid__norn__program__name(_name)) {
      return new _M0TP37xmatrix13protocol__mbt7preview17RawNornNamedBlock(_name, _edition, `\`${_tag}\` names no program: a program's name is one word, a letter and then letters, digits, _ or -, at most 40 characters. Rename the block.`);
    }
    _L: {
      if (_edition === undefined) {
        break _L;
      } else {
        const _Some$2 = _edition;
        const _ed = _Some$2;
        if (!(_ed === "1")) {
          return new _M0TP37xmatrix13protocol__mbt7preview17RawNornNamedBlock(_name, _edition, `\`${_tag}\` uses Norn edition ${_ed}, which this host does not support yet (supported: edition 1). Keep the block or change its edition to 1 to update it.`);
        } else {
          break _L;
        }
      }
    }
    return new _M0TP37xmatrix13protocol__mbt7preview17RawNornNamedBlock(_name, _edition, undefined);
  }
}
function _M0FP37xmatrix13protocol__mbt7preview26norn__message__program__id(messageId, blockIndex) {
  return blockIndex === 0 ? messageId : `${messageId}${_M0FP37xmatrix13protocol__mbt7preview31norn__message__block__delimiter}${String(blockIndex)}`;
}
function _M0FP37xmatrix13protocol__mbt7preview20last__index__of__sub(s, needle) {
  const slen = s.length;
  const nlen = needle.length;
  if (nlen === 0) {
    return slen;
  }
  if (nlen > slen) {
    return -1;
  }
  let i = slen - nlen | 0;
  while (true) {
    if (i >= 0) {
      if (_M0FP37xmatrix13protocol__mbt7preview16starts__with__at(s, i, needle)) {
        return i;
      }
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return -1;
}
function _M0FP37xmatrix13protocol__mbt7preview39parse__norn__message__program__id__core(programId) {
  const at = _M0FP37xmatrix13protocol__mbt7preview20last__index__of__sub(programId, _M0FP37xmatrix13protocol__mbt7preview31norn__message__block__delimiter);
  if (at > 0) {
    const suffix_start = at + _M0FP37xmatrix13protocol__mbt7preview31norn__message__block__delimiter.length | 0;
    const len = programId.length;
    if (suffix_start < len) {
      const first = suffix_start >>> 0 < programId.length ? programId.charCodeAt(suffix_start) : $oob();
      if (first >= 49 && first <= 57) {
        let acc = (first - 48 | 0) + 0;
        let valid = true;
        let i = suffix_start + 1 | 0;
        while (true) {
          if (i < len) {
            const _p = i;
            const c = _p >>> 0 < programId.length ? programId.charCodeAt(_p) : $oob();
            if (c >= 48 && c <= 57) {
              acc = acc * 10 + ((c - 48 | 0) + 0);
            } else {
              valid = false;
              break;
            }
            i = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (valid) {
          return new _M0TP37xmatrix13protocol__mbt7preview21NornMessageProgramRef(_M0FP37xmatrix13protocol__mbt7preview8sub__str(programId, 0, at), acc);
        }
      }
    }
  }
  return new _M0TP37xmatrix13protocol__mbt7preview21NornMessageProgramRef(programId, 0);
}
export { _M0FP37xmatrix13protocol__mbt7preview36strip__comment__header__for__preview as stripCommentHeaderForPreview, _M0FP37xmatrix13protocol__mbt7preview34prepare__body__for__preview__label as prepareBodyForPreviewLabel, _M0FP37xmatrix13protocol__mbt7preview26finalize__labeled__preview as finalizeLabeledPreview, _M0FP37xmatrix13protocol__mbt7preview38compact__message__body__preview__plain as compactMessageBodyPreviewPlain, _M0FP37xmatrix13protocol__mbt7preview31inline__preview__segments__core as inlinePreviewSegmentsCore, _M0FP37xmatrix13protocol__mbt7preview20plain__preview__text as plainPreviewText, _M0FP37xmatrix13protocol__mbt7preview28page__body__safety__max__mib as pageBodySafetyMaxMib, _M0FP37xmatrix13protocol__mbt7preview30page__body__safety__max__bytes as pageBodySafetyMaxBytes, _M0FP37xmatrix13protocol__mbt7preview39is__within__page__body__safety__ceiling as isWithinPageBodySafetyCeiling, _M0FP37xmatrix13protocol__mbt7preview25page__briefing__max__days as pageBriefingMaxDays, _M0FP37xmatrix13protocol__mbt7preview24page__document__fragment as pageDocumentFragment, _M0FP37xmatrix13protocol__mbt7preview28max__message__norn__programs as maxMessageNornPrograms, _M0FP37xmatrix13protocol__mbt7preview34space__dream__channel__created__by as spaceDreamChannelCreatedBy, _M0FP37xmatrix13protocol__mbt7preview28space__dream__channel__title as spaceDreamChannelTitle, _M0FP37xmatrix13protocol__mbt7preview19page__result__kinds as pageResultKinds, _M0FP37xmatrix13protocol__mbt7preview22is__page__result__kind as isPageResultKind, _M0FP37xmatrix13protocol__mbt7preview21page__briefing__tones as pageBriefingTones, _M0FP37xmatrix13protocol__mbt7preview24is__page__briefing__tone as isPageBriefingTone, _M0FP37xmatrix13protocol__mbt7preview29page__briefing__window__specs as pageBriefingWindowSpecs, _M0FP37xmatrix13protocol__mbt7preview26page__cursor__trail__verbs as pageCursorTrailVerbs, _M0FP37xmatrix13protocol__mbt7preview29is__page__cursor__trail__verb as isPageCursorTrailVerb, _M0FP37xmatrix13protocol__mbt7preview27page__cursor__trail__scopes as pageCursorTrailScopes, _M0FP37xmatrix13protocol__mbt7preview30is__page__cursor__trail__scope as isPageCursorTrailScope, _M0FP37xmatrix13protocol__mbt7preview28space__dream__finding__kinds as spaceDreamFindingKinds, _M0FP37xmatrix13protocol__mbt7preview31is__space__dream__finding__kind as isSpaceDreamFindingKind, _M0FP37xmatrix13protocol__mbt7preview24space__dream__severities as spaceDreamSeverities, _M0FP37xmatrix13protocol__mbt7preview26is__space__dream__severity as isSpaceDreamSeverity, _M0FP37xmatrix13protocol__mbt7preview29space__dream__proposal__kinds as spaceDreamProposalKinds, _M0FP37xmatrix13protocol__mbt7preview32is__space__dream__proposal__kind as isSpaceDreamProposalKind, _M0FP37xmatrix13protocol__mbt7preview27format__page__author__label as formatPageAuthorLabel, _M0FP37xmatrix13protocol__mbt7preview28compute__page__author__color as computePageAuthorColor, _M0FP37xmatrix13protocol__mbt7preview31compute__page__briefing__window as computePageBriefingWindow, _M0FP37xmatrix13protocol__mbt7preview28is__supported__norn__edition as isSupportedNornEdition, _M0FP37xmatrix13protocol__mbt7preview23parse__norn__lib__block as parseNornLibBlock, _M0FP37xmatrix13protocol__mbt7preview25parse__norn__facts__block as parseNornFactsBlock, _M0FP37xmatrix13protocol__mbt7preview23parse__norn__run__block as parseNornRunBlock, _M0FP37xmatrix13protocol__mbt7preview26norn__message__program__id as nornMessageProgramId, _M0FP37xmatrix13protocol__mbt7preview39parse__norn__message__program__id__core as parseNornMessageProgramIdCore }
//# sourceMappingURL=preview.js.map
