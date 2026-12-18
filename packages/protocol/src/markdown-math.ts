/**
 * Shared LaTeX math syntax (`$...$` inline and `$$...$$` display) for
 * `@xmatrix/protocol`'s `parseMarkdown` and `@xmatrix/web`'s `react-markdown`
 * surfaces.
 *
 * Design choices:
 * - Single-dollar inline math uses currency-safe Pandoc/GitHub flanking rules:
 *   no whitespace immediately after opening `$` or before closing `$`, opening
 *   `$` cannot follow an ASCII digit, closing `$` cannot precede an ASCII digit
 *   or `$`, and escaped `\$` inside math stays literal TeX (`\\$` closes).
 * - Double-dollar display math supports both multi-line fenced blocks
 *   (`$$\n...\n$$`) and single-line standalone blocks (`$$...$$`). Unclosed
 *   `$$` falls back cleanly to plain prose instead of swallowing the rest of
 *   the document.
 * - Code spans and fenced/indented code blocks retain standard CommonMark
 *   precedence so `$` inside code stays verbatim.
 */

export interface ParsedMathMarkdown {
  readonly tex: string;
  readonly displayMode: boolean;
  readonly raw: string;
}

const CODE_DOLLAR = 36;
const CODE_BACKTICK = 96;
const CODE_BACKSLASH = 92;
const CODE_DIGIT_0 = 48;
const CODE_DIGIT_9 = 57;
const CODE_SPACE = 32;
const CODE_TAB = -1;
const CODE_VIRTUAL_SPACE = -2;
const CODE_CR = -3;
const CODE_LF = -4;
const CODE_CRLF = -5;

const OPENING_PUNCTUATION_CODES = new Set([
  40, // (
  91, // [
  0xff08, // （
  0xff3b, // ［
  0x3010, // 【
  0x300c, // 「
  0x300e, // 『
  0x201c, // “
  0x2018, // ‘
]);

function isSpace(code: number | null): boolean {
  return code === CODE_SPACE || code === CODE_TAB || code === CODE_VIRTUAL_SPACE;
}

function isLineEnding(code: number | null): boolean {
  return code === CODE_CR || code === CODE_LF || code === CODE_CRLF;
}

function isWhitespace(code: number | null): boolean {
  return isSpace(code) || isLineEnding(code);
}

function isAsciiDigit(code: number | null): boolean {
  return code !== null && code >= CODE_DIGIT_0 && code <= CODE_DIGIT_9;
}

type Code = number | null;
type State = (code: Code) => State | undefined;

interface TokenLike {
  readonly type: string;
}

interface EffectsLike {
  enter(type: string, fields?: Record<string, unknown>): TokenLike;
  exit(type: string): TokenLike;
  consume(code: Code): void;
  attempt(construct: ConstructLike, ok: State, nok: State): State;
  check(construct: ConstructLike, ok: State, nok: State): State;
}

interface TokenizeContextLike {
  readonly previous: Code;
  readonly interrupt?: boolean;
  readonly events: readonly [string, TokenLike, { sliceSerialize(token: TokenLike, expandTabs?: boolean): string }][];
  readonly parser: {
    readonly constructs: {
      readonly document: Record<number, unknown>;
    };
  };
}

interface ConstructLike {
  readonly name?: string;
  readonly concrete?: boolean;
  readonly partial?: boolean;
  readonly previous?: (this: TokenizeContextLike, code: Code) => boolean;
  readonly tokenize: (this: TokenizeContextLike, effects: EffectsLike, ok: State, nok: State) => State;
}

interface CompileContextLike {
  readonly data: Record<string, unknown>;
  enter(node: Record<string, unknown>, token: TokenLike): void;
  exit(token: TokenLike): void;
  buffer(): void;
  resume(): string;
  sliceSerialize(token: TokenLike): string;
}

function tokenizeNonLazyContinuation(
  this: TokenizeContextLike,
  effects: EffectsLike,
  ok: State,
  nok: State,
): State {
  const self = this;
  return start;

  function start(code: Code): State | undefined {
    if (code === null) return nok(code);
    effects.enter("lineEnding");
    effects.consume(code);
    effects.exit("lineEnding");
    return lineStart;
  }

  function lineStart(code: Code): State | undefined {
    return (self as unknown as { parser: { lazy: Record<number, boolean> }; now(): { line: number } }).parser.lazy[
      (self as unknown as { now(): { line: number } }).now().line
    ]
      ? nok(code)
      : ok(code);
  }
}

const nonLazyContinuation: ConstructLike = {
  partial: true,
  tokenize: tokenizeNonLazyContinuation,
};

function consumeOptionalSpaces(effects: EffectsLike, next: State): State {
  return function checkSpace(code: Code): State | undefined {
    if (!isSpace(code)) return next(code);
    effects.enter("whitespace");
    return consumeMore(code);
  };
  function consumeMore(code: Code): State | undefined {
    if (isSpace(code)) {
      effects.consume(code);
      return consumeMore;
    }
    effects.exit("whitespace");
    return next(code);
  }
}

function consumeDollarRun(
  effects: EffectsLike,
  tokenType: string,
  maxDollars: number,
  nok: State,
  onDone: (count: number, code: Code) => State | undefined,
): State {
  let count = 0;
  return function step(code: Code): State | undefined {
    if (code === CODE_DOLLAR) {
      count += 1;
      if (count > maxDollars) return nok(code);
      effects.consume(code);
      return step;
    }
    effects.exit(tokenType);
    return onDone(count, code);
  };
}

function tokenizeMathFlow(
  this: TokenizeContextLike,
  effects: EffectsLike,
  ok: State,
  nok: State,
): State {
  const self = this;
  let singleLineHasNonSpace = false;
  let singleLineBackslashRun = 0;

  const closeFenceLine: ConstructLike = {
    partial: true,
    tokenize: tokenizeCloseFenceLine,
  };

  return start;

  function start(code: Code): State | undefined {
    if (code !== CODE_DOLLAR) return nok(code);
    effects.enter("mathFlow");
    effects.enter("mathFlowFence");
    effects.enter("mathFlowFenceSequence");
    return consumeDollarRun(effects, "mathFlowFenceSequence", 2, nok, (count, nextCode) => {
      if (count !== 2) return nok(nextCode);
      return consumeOptionalSpaces(effects, afterOpenSequence)(nextCode);
    })(code);
  }

  function afterOpenSequence(code: Code): State | undefined {
    if (isLineEnding(code)) {
      effects.exit("mathFlowFence");
      if (self.interrupt) return nok(code);
      return effects.check(nonLazyContinuation, atMultiLineBreak, failMultiLine)(code);
    }
    if (code === null) {
      return nok(code);
    }
    // Single-line standalone `$$...$$`: scan content on this line.
    effects.exit("mathFlowFence");
    effects.enter("mathFlowValue");
    return singleLineBody(code);
  }

  function singleLineBody(code: Code): State | undefined {
    if (code === null || isLineEnding(code)) {
      return nok(code);
    }
    if (code === CODE_DOLLAR && singleLineBackslashRun % 2 === 0) {
      if (!singleLineHasNonSpace) return nok(code);
      effects.exit("mathFlowValue");
      effects.enter("mathFlowFence");
      effects.enter("mathFlowFenceSequence");
      effects.consume(code);
      return singleLineCloseSecond;
    }
    if (!isSpace(code)) singleLineHasNonSpace = true;
    singleLineBackslashRun = code === CODE_BACKSLASH ? singleLineBackslashRun + 1 : 0;
    effects.consume(code);
    return singleLineBody;
  }

  function singleLineCloseSecond(code: Code): State | undefined {
    if (code !== CODE_DOLLAR) return nok(code);
    effects.consume(code);
    effects.exit("mathFlowFenceSequence");
    return consumeOptionalSpaces(effects, singleLineAfterClose);
  }

  function singleLineAfterClose(code: Code): State | undefined {
    if (code === null || isLineEnding(code)) {
      effects.exit("mathFlowFence");
      effects.exit("mathFlow");
      return ok(code);
    }
    return nok(code);
  }

  function failMultiLine(code: Code): State | undefined {
    return nok(code);
  }

  function atMultiLineBreak(code: Code): State | undefined {
    return effects.attempt(closeFenceLine, closeMultiLine, multiLineContentBreak)(code);
  }

  function multiLineContentBreak(code: Code): State | undefined {
    if (code === null) return nok(code);
    effects.enter("mathFlowContentBreak");
    effects.enter("lineEnding");
    effects.consume(code);
    effects.exit("lineEnding");
    effects.exit("mathFlowContentBreak");
    return multiLineContentStart;
  }

  function multiLineContentStart(code: Code): State | undefined {
    if (code === null) return nok(code);
    if (isLineEnding(code)) {
      return effects.check(nonLazyContinuation, atMultiLineBreak, failMultiLine)(code);
    }
    effects.enter("mathFlowValue");
    return multiLineContentChunk(code);
  }

  function multiLineContentChunk(code: Code): State | undefined {
    if (code === null) return nok(code);
    if (isLineEnding(code)) {
      effects.exit("mathFlowValue");
      return effects.check(nonLazyContinuation, atMultiLineBreak, failMultiLine)(code);
    }
    effects.consume(code);
    return multiLineContentChunk;
  }

  function closeMultiLine(code: Code): State | undefined {
    effects.exit("mathFlow");
    return ok(code);
  }

  function tokenizeCloseFenceLine(
    effectsClose: EffectsLike,
    okClose: State,
    nokClose: State,
  ): State {
    let indent = 0;
    return closeLineBreak;

    function closeLineBreak(code: Code): State | undefined {
      if (!isLineEnding(code)) return nokClose(code);
      effectsClose.enter("lineEnding");
      effectsClose.consume(code);
      effectsClose.exit("lineEnding");
      return closeLinePrefix;
    }

    function closeLinePrefix(code: Code): State | undefined {
      if (isSpace(code) && indent < 3) {
        if (indent === 0) effectsClose.enter("linePrefix");
        indent += 1;
        effectsClose.consume(code);
        return closeLinePrefix;
      }
      if (indent > 0) effectsClose.exit("linePrefix");
      if (code !== CODE_DOLLAR) return nokClose(code);
      effectsClose.enter("mathFlowFence");
      effectsClose.enter("mathFlowFenceSequence");
      return consumeDollarRun(effectsClose, "mathFlowFenceSequence", 2, nokClose, (count, nextCode) => {
        if (count !== 2) return nokClose(nextCode);
        return consumeOptionalSpaces(effectsClose, closeEnd)(nextCode);
      })(code);
    }

    function closeEnd(code: Code): State | undefined {
      if (code === null || isLineEnding(code)) {
        effectsClose.exit("mathFlowFence");
        return okClose(code);
      }
      return nokClose(code);
    }
  }
}

function mathTextPrevious(this: TokenizeContextLike, code: Code): boolean {
  if (code === CODE_DOLLAR) return false;
  if (isAsciiDigit(code)) return false;
  return true;
}

function tokenizeMathText(
  this: TokenizeContextLike,
  effects: EffectsLike,
  ok: State,
  nok: State,
): State {
  let openCount = 0;
  let hasNonSpace = false;
  let prevCode: Code = null;
  let backslashRun = 0;
  let pendingBlankLine = false;

  return start;

  function start(code: Code): State | undefined {
    if (code !== CODE_DOLLAR) return nok(code);
    effects.enter("mathText");
    effects.enter("mathTextSequence");
    return consumeDollarRun(effects, "mathTextSequence", 2, nok, (count, nextCode) => {
      openCount = count;
      if (nextCode === null) return nok(nextCode);
      if (openCount === 1 && isWhitespace(nextCode)) return nok(nextCode);
      effects.enter("mathTextData");
      return body(nextCode);
    })(code);
  }

  function body(code: Code): State | undefined {
    if (code === null) return nok(code);
    if (isLineEnding(code)) {
      if (pendingBlankLine) return nok(code);
      pendingBlankLine = true;
      prevCode = code;
      backslashRun = 0;
      effects.exit("mathTextData");
      effects.enter("lineEnding");
      effects.consume(code);
      effects.exit("lineEnding");
      return afterLineEnding;
    }
    if (openCount === 1 && code === CODE_BACKTICK && backslashRun % 2 === 0) {
      return nok(code);
    }
    if (code === CODE_DOLLAR && backslashRun % 2 === 0) {
      if (openCount === 1) {
        if (!hasNonSpace || isWhitespace(prevCode) || (prevCode !== null && OPENING_PUNCTUATION_CODES.has(prevCode))) {
          return nok(code);
        }
        effects.exit("mathTextData");
        effects.enter("mathTextSequence");
        effects.consume(code);
        effects.exit("mathTextSequence");
        effects.exit("mathText");
        return afterSingleClose;
      }
      if (!hasNonSpace) return nok(code);
      effects.exit("mathTextData");
      effects.enter("mathTextSequence");
      effects.consume(code);
      return doubleCloseSecond;
    }
    if (!isSpace(code)) {
      hasNonSpace = true;
      pendingBlankLine = false;
    }
    prevCode = code;
    backslashRun = code === CODE_BACKSLASH ? backslashRun + 1 : 0;
    effects.consume(code);
    return body;
  }

  function afterLineEnding(code: Code): State | undefined {
    if (code === null || isLineEnding(code)) return nok(code);
    if (isSpace(code)) {
      prevCode = code;
      effects.enter("mathTextData");
      effects.consume(code);
      return body;
    }
    effects.enter("mathTextData");
    return body(code);
  }

  function afterSingleClose(code: Code): State | undefined {
    if (code === CODE_DOLLAR || isAsciiDigit(code)) return nok(code);
    return ok(code);
  }

  function doubleCloseSecond(code: Code): State | undefined {
    if (code !== CODE_DOLLAR) return nok(code);
    effects.consume(code);
    effects.exit("mathTextSequence");
    effects.exit("mathText");
    return afterDoubleClose;
  }

  function afterDoubleClose(code: Code): State | undefined {
    if (code === CODE_DOLLAR) return nok(code);
    return ok(code);
  }
}

const mathFlowConstruct: ConstructLike = {
  concrete: true,
  name: "mathFlow",
  tokenize: tokenizeMathFlow,
};

const mathTextConstruct: ConstructLike = {
  name: "mathText",
  previous: mathTextPrevious,
  tokenize: tokenizeMathText,
};

/** Micromark syntax extension enabling `$...$` inline math and `$$...$$` display math. */
export function mathMicromarkExtension(): Record<string, unknown> {
  return {
    flow: { [CODE_DOLLAR]: mathFlowConstruct },
    text: { [CODE_DOLLAR]: mathTextConstruct },
  };
}

function enterMathFlow(this: CompileContextLike, token: TokenLike): void {
  this.enter(
    {
      type: "math",
      meta: null,
      value: "",
      data: {
        hName: "pre",
        hProperties: { "data-math-formula": "block" },
      },
    },
    token,
  );
  this.data.mathFlowLines = [] as string[];
  this.data.mathFlowMultiLine = false;
  this.buffer();
}

function exitMathFlowFence(this: CompileContextLike, _token: TokenLike): void {
  void _token;
}

function exitMathFlowValue(this: CompileContextLike, token: TokenLike): void {
  const lines = this.data.mathFlowLines as string[] | undefined;
  if (lines) {
    lines.push(this.sliceSerialize(token));
  }
}

function exitMathFlowContentBreak(this: CompileContextLike): void {
  const lines = this.data.mathFlowLines as string[] | undefined;
  if (!lines) return;
  if (lines.length === 0) {
    this.data.mathFlowMultiLine = true;
  } else {
    lines.push("\n");
  }
}

function exitMathFlow(this: CompileContextLike, token: TokenLike): void {
  this.resume();
  const parts = (this.data.mathFlowLines as string[] | undefined) ?? [];
  const isMultiLine = Boolean(this.data.mathFlowMultiLine);
  delete this.data.mathFlowLines;
  delete this.data.mathFlowMultiLine;
  // Drop a trailing newline immediately before the closing `$$` fence line.
  const joined = parts.join("").replace(/\n$/u, "");
  const tex = joined.trim();
  const raw = isMultiLine || tex.includes("\n") ? `$$\n${joined}\n$$` : `$$${joined}$$`;
  const node = (this as unknown as { stack: Record<string, unknown>[] }).stack.at(-1);
  if (node) {
    node.value = tex;
    const data = node.data as { hProperties?: Record<string, unknown>; hChildren?: unknown[] };
    data.hProperties = { "data-math-formula": "block", "data-math-raw": raw };
    data.hChildren = [{ type: "text", value: tex }];
  }
  this.exit(token);
}

function enterMathText(this: CompileContextLike, token: TokenLike): void {
  this.enter(
    {
      type: "inlineMath",
      value: "",
      data: {
        hName: "code",
        hProperties: { "data-math-formula": "inline" },
      },
    },
    token,
  );
  this.buffer();
}

function exitMathText(this: CompileContextLike, token: TokenLike): void {
  this.resume();
  const raw = this.sliceSerialize(token);
  const parsed = parseMathMarkdownSource(raw, false);
  const node = (this as unknown as { stack: Record<string, unknown>[] }).stack.at(-1);
  if (node) {
    const tex = parsed ? parsed.tex : raw;
    node.value = tex;
    const data = node.data as { hProperties?: Record<string, unknown>; hChildren?: unknown[] };
    data.hProperties = { "data-math-formula": "inline", "data-math-raw": raw };
    data.hChildren = [{ type: "text", value: tex }];
  }
  this.exit(token);
}

/** `mdast-util-from-markdown` extension mapping math tokens to `math` / `inlineMath` nodes. */
export function mathFromMarkdown(): Record<string, unknown> {
  return {
    enter: {
      mathFlow: enterMathFlow,
      mathText: enterMathText,
    },
    exit: {
      mathFlowFence: exitMathFlowFence,
      mathFlowValue: exitMathFlowValue,
      mathFlowContentBreak: exitMathFlowContentBreak,
      mathFlow: exitMathFlow,
      mathText: exitMathText,
    },
  };
}

interface MathTreeNodeLike {
  type: string;
  value?: string;
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    hChildren?: unknown[];
  };
  position?: unknown;
  children?: MathTreeNodeLike[];
}

/**
 * Promotes a paragraph whose sole non-whitespace child is a `$$...$$`
 * `inlineMath` node (e.g., multi-line `$$a +\nb$$` without a line break right
 * after opening `$$`) to a display `math` block node.
 */
export function promoteStandaloneDisplayMath<TNode extends MathTreeNodeLike>(tree: TNode): void {
  const stack: MathTreeNodeLike[] = [tree];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const children = current.children;
    if (!Array.isArray(children)) continue;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i]!;
      if (child.type === "paragraph" && Array.isArray(child.children)) {
        const meaningful = child.children.filter(
          (item) => !(item.type === "text" && !(item.value ?? "").trim()),
        );
        if (meaningful.length === 1 && meaningful[0]!.type === "inlineMath") {
          const mathNode = meaningful[0]!;
          const raw = typeof mathNode.data?.hProperties?.["data-math-raw"] === "string"
            ? mathNode.data.hProperties["data-math-raw"]
            : "";
          if (raw.startsWith("$$") && raw.endsWith("$$")) {
            const tex = (mathNode.value ?? "").trim();
            if (tex) {
              children[i] = {
                type: "math",
                value: tex,
                ...(child.position ? { position: child.position } : {}),
                data: {
                  hName: "pre",
                  hProperties: { "data-math-formula": "block", "data-math-raw": raw },
                  hChildren: [{ type: "text", value: tex }],
                },
              };
              continue;
            }
          }
        }
      }
      if (Array.isArray(child.children)) stack.push(child);
    }
  }
}

/**
 * Extracts TeX source and display mode from a raw Markdown math delimiter slice
 * stored in `pageSchema`'s `markdown` (`displayMode: true`) or `markdown_inline`
 * (`displayMode: false`) nodes. Returns `null` for non-math raw markdown such as
 * raw HTML (`<details>`, `<kbd>`) or footnote references (`[^1]`).
 */
export function parseMathMarkdownSource(
  source: string,
  blockContext = false,
): ParsedMathMarkdown | null {
  if (!source) return null;
  if (blockContext) {
    const trimmed = source.trim();
    if (!trimmed.startsWith("$$") || !trimmed.endsWith("$$") || trimmed.length <= 4) {
      return null;
    }
    if (trimmed.startsWith("$$$") || trimmed.endsWith("$$$")) {
      return null;
    }
    const inner = trimmed.slice(2, -2).trim();
    if (!inner) return null;
    return { tex: inner, displayMode: true, raw: source };
  }
  if (source.startsWith("$$") && source.endsWith("$$") && source.length > 4) {
    if (source.startsWith("$$$") || source.endsWith("$$$")) return null;
    const inner = source.slice(2, -2).trim();
    if (!inner) return null;
    return { tex: inner, displayMode: false, raw: source };
  }
  if (source.startsWith("$") && source.endsWith("$") && source.length > 2 && !source.startsWith("$$")) {
    const inner = source.slice(1, -1);
    if (!inner.trim()) return null;
    return { tex: inner, displayMode: false, raw: source };
  }
  return null;
}
