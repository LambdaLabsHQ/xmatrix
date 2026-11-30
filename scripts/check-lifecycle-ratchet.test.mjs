import assert from "node:assert/strict";
import test from "node:test";

import { compareToBudget, lifecycleShapes } from "./check-lifecycle-ratchet.mjs";

test("a one-shot request kept as state, and the ref that remembers handling it, are each counted", () => {
  const text = [
    "const [mentionInsertRequest, setMentionInsertRequest] = useState<Request | null>(null);",
    "const handledMentionInsertRequestIdRef = useRef<number | null>(null);",
    "const [draft, setDraft] = useState(\"\");",
    "const fieldRef = useRef(null);",
  ].join("\n");
  assert.equal(lifecycleShapes(text).eventAsState, 2);
});

test("module-level variables and empty collections are counted; tables and function-local ones are not", () => {
  const text = [
    "let openedPassage: Passage | null = null;",
    "export let serial = 0;",
    "const latestRevisions = new Map<string, number>();",
    "const written: Set<string> = new Set();",
    "const GENERIC_CODES = new Set([\"a\", \"b\"]);",
    "const perClient = new WeakMap<QueryClient, Map<string, number>>();",
    "function read() {",
    "  let count = 0;",
    "  const seen = new Set<string>();",
    "  return count + seen.size;",
    "}",
  ].join("\n");
  assert.equal(lifecycleShapes(text).moduleState, 4);
});

test("direct storage calls are counted, and a shape named in a comment or a string is not", () => {
  const text = [
    "window.localStorage.setItem(KEY, value);",
    "const kept = sessionStorage.getItem(KEY);",
    "// localStorage.getItem(KEY) was read here before.",
    "const hint = \"let x = localStorage.getItem(key)\";",
    "/*",
    "let old = 1;",
    "*/",
  ].join("\n");
  assert.deepEqual(lifecycleShapes(text), { eventAsState: 0, moduleState: 0, rawStorage: 2 });
});

test("a file over its budget, a new file with a shape, and a file under its budget are all reported", () => {
  const budget = { eventAsState: {}, moduleState: { "a.ts": 2, "b.ts": 1 }, rawStorage: {} };
  const counts = { eventAsState: {}, moduleState: { "a.ts": 3, "new.ts": 1 }, rawStorage: {} };
  const { over, under } = compareToBudget(counts, budget);
  assert.deepEqual(over.map((entry) => [entry.file, entry.found, entry.allowed]), [["a.ts", 3, 2], ["new.ts", 1, 0]]);
  assert.deepEqual(under.map((entry) => [entry.file, entry.found, entry.allowed]), [["b.ts", 0, 1]]);
  assert.deepEqual(compareToBudget(budget, budget), { over: [], under: [] });
});
