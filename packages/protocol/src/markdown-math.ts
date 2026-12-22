/**
 * Shared LaTeX math syntax (`$...$` inline and `$$...$$` display) for
 * `@xmatrix/protocol`'s `parseMarkdown` and `@xmatrix/web`'s `react-markdown`
 * surfaces. Backed by `#mbt/markdown_ast`.
 */
import {
  finalizeMathFlow,
  mathCloseFenceInit,
  mathCloseFenceStep,
  mathFlowInit,
  mathFlowStep,
  mathTextInit,
  mathTextPrevious as mbtMathTextPrevious,
  mathTextStep,
  parseMathMarkdownSource as mbtParseMathMarkdownSource,
  standaloneDisplayMathTex,
  type MathTokenState,
} from "#mbt/markdown_ast";

export interface ParsedMathMarkdown {
  readonly tex: string;
  readonly displayMode: boolean;
  readonly raw: string;
}

const CODE_DOLLAR = 36;
const CODE_NULL_SENTINEL = -999;

const MATH_TOKEN_NAMES = [
  "mathFlow",
  "mathFlowFence",
  "mathFlowFenceSequence",
  "whitespace",
  "mathFlowValue",
  "mathFlowContentBreak",
  "lineEnding",
  "linePrefix",
  "mathText",
  "mathTextSequence",
  "mathTextData",
] as const;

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

function replayMathOps(effects: EffectsLike, state: MathTokenState, code: Code): void {
  const count = state.op_count;
  const ops = state.ops;
  for (let i = 0; i < count; i += 1) {
    const op = ops[i]!;
    if (op === 200) effects.consume(code);
    else if (op < 100) effects.enter(MATH_TOKEN_NAMES[op - 1]!);
    else effects.exit(MATH_TOKEN_NAMES[op - 101]!);
  }
}

function tokenizeNonLazyContinuation(
  this: TokenizeContextLike,
  effects: EffectsLike,
  ok: State,
  nok: State,
): State {
  const ctx = this as unknown as { parser: { lazy: Record<number, boolean> }; now(): { line: number } };
  const lineStart: State = (code) => (ctx.parser.lazy[ctx.now().line] ? nok(code) : ok(code));
  const start: State = (code) => {
    if (code === null) return nok(code);
    effects.enter("lineEnding");
    effects.consume(code);
    effects.exit("lineEnding");
    return lineStart;
  };
  return start;
}

const nonLazyContinuation: ConstructLike = {
  partial: true,
  tokenize: tokenizeNonLazyContinuation,
};

function tokenizeCloseFenceLine(
  effectsClose: EffectsLike,
  okClose: State,
  nokClose: State,
): State {
  const state = mathCloseFenceInit();
  const step: State = (code) => {
    const outcome = mathCloseFenceStep(state, code === null ? CODE_NULL_SENTINEL : code);
    replayMathOps(effectsClose, state, code);
    if (outcome === 0) return step;
    if (outcome === 1) return okClose(code);
    return nokClose(code);
  };
  return step;
}

const closeFenceLine: ConstructLike = {
  partial: true,
  tokenize: tokenizeCloseFenceLine,
};

function tokenizeMathFlow(
  this: TokenizeContextLike,
  effects: EffectsLike,
  ok: State,
  nok: State,
): State {
  const state = mathFlowInit(Boolean(this.interrupt));
  const runAtPhase = (phase: number): State => (code) => {
    state.phase = phase;
    return step(code);
  };
  const step: State = (code) => {
    const outcome = mathFlowStep(state, code === null ? CODE_NULL_SENTINEL : code);
    replayMathOps(effects, state, code);
    if (outcome === 0) return step;
    if (outcome === 1) return ok(code);
    if (outcome === 3) return effects.check(nonLazyContinuation, runAtPhase(state.phase), nok)(code);
    if (outcome === 4) {
      return effects.attempt(closeFenceLine, runAtPhase(state.phase), runAtPhase(state.alt_phase))(code);
    }
    return nok(code);
  };
  return step;
}

function mathTextPrevious(this: TokenizeContextLike, code: Code): boolean {
  return mbtMathTextPrevious(code === null ? CODE_NULL_SENTINEL : code);
}

function tokenizeMathText(
  this: TokenizeContextLike,
  effects: EffectsLike,
  ok: State,
  nok: State,
): State {
  const state = mathTextInit();
  const step: State = (code) => {
    const outcome = mathTextStep(state, code === null ? CODE_NULL_SENTINEL : code);
    replayMathOps(effects, state, code);
    if (outcome === 0) return step;
    if (outcome === 1) return ok(code);
    return nok(code);
  };
  return step;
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
  const { tex, raw } = finalizeMathFlow(parts, isMultiLine);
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
          const tex = standaloneDisplayMathTex(raw, mathNode.value ?? "");
          if (tex !== undefined) {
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
  const res = mbtParseMathMarkdownSource(source, blockContext);
  return res ? { tex: res.tex, displayMode: res.display_mode, raw: res.raw } : null;
}
