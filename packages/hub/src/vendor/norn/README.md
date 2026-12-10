# Norn snapshot

Source: https://github.com/norn-lang/norn/tree/071ab292601705a832cc3b63c49054a0a0429b24

Apache-2.0; see LICENSE. The parser, the checker, the compiler, the evaluator,
the serializable continuation runtime and the request ledger are included.
New programs suspend delimited continuations in the ledger without top-down
replay or `~key`; legacy v1/v2 replay ledgers remain supported for backward
compatibility.
The standard library's text is `std.ts`. The file reader
(`frontend/check/node.ts`), the simulated team, the browser entry and the
CLI are not included.
Refresh with `node scripts/vendor-norn-core.mjs <local-norn-checkout>`.

## Files

- `frontend/ast.ts`
- `frontend/check/builtins.ts`
- `frontend/check/declarations.ts`
- `frontend/check/diagnostics.ts`
- `frontend/check/effects.ts`
- `frontend/check/elaborate.ts`
- `frontend/check/events.ts`
- `frontend/check/exhaustiveness.ts`
- `frontend/check/forms.ts`
- `frontend/check/index.ts`
- `frontend/check/infer.ts`
- `frontend/check/interface.ts`
- `frontend/check/modules.ts`
- `frontend/check/removed.ts`
- `frontend/check/source.ts`
- `frontend/check/types.ts`
- `frontend/diagnostics.ts`
- `frontend/json.ts`
- `frontend/lexer.ts`
- `frontend/parser.ts`
- `runtime/code.ts`
- `runtime/continuation.ts`
- `runtime/facts.ts`
- `runtime/form.ts`
- `runtime/generated/decode_core.ts`
- `runtime/generated/env_core.ts`
- `runtime/generated/fiber_core.ts`
- `runtime/generated/ledger_core.ts`
- `runtime/generated/stream_core.ts`
- `runtime/ledger.ts`
- `runtime/machine.ts`
- `runtime/pattern.ts`
- `runtime/sha256.ts`
- `runtime/std.ts`
- `runtime/trace.ts`
- `runtime/value.ts`

## Changes from upstream

Never edit these files by hand. The script applies every change:

- every file: a provenance header, and `.ts` import suffixes rewritten to `.js`
- `frontend/parser.ts`: unused `noAnnotation` helper removed for Hub noUnusedLocals
- `runtime/continuation.ts`: redundant carryover spread fallback removed for Hub lint
- `runtime/continuation.ts`: redundant wait stream spread fallback removed for Hub lint
- `runtime/ledger.ts`: unused `TraceEvent` import removed for Hub noUnusedLocals
- `runtime/machine.ts`: unused parameter `env` renamed `_env`
- `runtime/std.ts`: local `module` renamed `linkedModule`
- `runtime/std.ts`: its one use renamed with it
- `runtime/value.ts`: redundant `\"` escapes in a template literal written as `"`
