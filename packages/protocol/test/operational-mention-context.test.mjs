import assert from "node:assert/strict";
import test from "node:test";
import { fromMarkdown } from "mdast-util-from-markdown";
import { createInstanceMentionScanner, existingInstanceMentionScanner } from "../dist/agent-mention.js";
import { mentionAddressTokens, scanMentionAddresses } from "../dist/mention-address.js";
import { filterOperationalMentions, hasOperationalAgentInvocation, literalMentionSourceOffsets,
  nonOperationalMentionRanges, isOperationalMentionStart } from "../dist/operational-mention-context.js";

const address = "@Alpha:new:/tmp/project";
test("address rendering preserves full invocation tails with spaces and dotted names", () => {
  const addresses = ['＠Alpha:new:"C:\\work space\\repo.v2"', '@Alpha:1:handoff:@Beta.dev', '@Alpha:1:reborn'];
  const body = addresses.join(" next ");
  assert.deepEqual(scanMentionAddresses(body, mentionAddressTokens(["Alpha"]))
    .map(match => body.slice(match.start, match.end)), addresses);
});
test("Markdown examples and quoted contexts cannot start invocations", () => {
  for (const body of [
    `\`${address}\``, `\`\`\`sh\n${address}\n\`\`\``, `~~~\n${address}\n~~~`, `    ${address}`,
    `> ${address}`, `> quote\n>\n> ${address}`, `[${address}](https://example.test)`,
    `![${address}](https://example.test/image.png)`, `~~${address}~~`,
    `<div>\n${address}\n</div>`, `<!-- ${address} -->`, `[x]: https://example.test " ${address} "`,
    `> ${address}\ncontinuation of the quote ${address}`,
  ]) assert.equal(hasOperationalAgentInvocation(body), false, body);
});

test("ordinary list and heading calls survive with exact UTF-16 and CRLF positions", () => {
  const body = `😀\r\n\`\`\`\r\n${address}\r\n\`\`\`\r\n# ＠Beta:once:"C:\\work space\\repo"\r\n\r\n- ${address}`;
  const matches = [...body.matchAll(createInstanceMentionScanner())].map(match => ({
    start: match.index + match[0].length - match[1].length - 1,
    end: match.index + match[0].length,
  }));
  assert.deepEqual(filterOperationalMentions(body, matches).map(match => body.slice(match.start, match.end)),
    ["＠Beta:once:\"C:\\work space\\repo\"", address]);
  assert.equal(hasOperationalAgentInvocation(`- item\n  - ${address}`), true);
  assert.equal(hasOperationalAgentInvocation(`\`example\`${address}`), false, "filtering must not invent an opening boundary");
});

test("quoted working directory bytes are not rewritten by Markdown context filtering", () => {
  const body = '@Alpha:new:"/tmp/a `literal` folder" inspect';
  assert.equal(hasOperationalAgentInvocation(body), true);
  const start = body.indexOf("@");
  assert.equal(isOperationalMentionStart(start, nonOperationalMentionRanges(body)), true);
  assert.equal(body, '@Alpha:new:"/tmp/a `literal` folder" inspect');
});

test("rendered escapes and entities do not acquire another occurrence's invocation state", () => {
  const raw = `\\${address} &commat;Alpha:new:/tmp/project 😀 ${address}`;
  const rendered = fromMarkdown(raw).children[0].children[0].value;
  const positions = literalMentionSourceOffsets(raw, rendered);
  assert.equal(positions.size, 1);
  assert.deepEqual([...positions.values()], [raw.lastIndexOf("@")]);
  assert.equal(literalMentionSourceOffsets("different", address), undefined);
});

function existingMentionCandidates(body) {
  return [...body.matchAll(existingInstanceMentionScanner())].map(match => ({
    start: match.index + match[0].length - match[1].length - 1,
    end: match.index + match[0].length,
  }));
}

function operationalExistingMentions(body) {
  return filterOperationalMentions(body, existingMentionCandidates(body))
    .map(({ start, end }) => body.slice(start, end));
}

test("autolinks inside JSON exclude only their source while preserving real mentions", () => {
  const url = "https://example.test/a(@Beta:2)";
  const body = `😀\r\n@Alpha:1 inspect {"urls":["${url}","${url}"]}\r\n@Gamma:3`;
  const candidates = existingMentionCandidates(body);
  assert.deepEqual(operationalExistingMentions(body), ["@Alpha:1", "@Gamma:3"]);
  assert.equal(candidates.length, 4, "both URL occurrences also look like addresses before context filtering");
});

test("an ancestor with unsupported link structure stays fail closed", () => {
  const url = "https://example.test/a(@Alpha:1)";
  const body = `{"urls":["${url}"]} [${url} @Beta:2](https://other.test) @Gamma:3`;
  const ranges = nonOperationalMentionRanges(body);
  assert.equal(isOperationalMentionStart(body.indexOf("@Beta:2"), ranges), false);
  assert.equal(isOperationalMentionStart(body.indexOf("@Gamma:3"), ranges), false);
});

test("literal email and www autolinks can be mapped, while decoded source remains fail closed", () => {
  for (const text of ["agent@example.test", "www.example.test/path"]) {
    const body = `@Alpha:1 inspect {"values":["${text}"]}`;
    assert.equal(isOperationalMentionStart(0, nonOperationalMentionRanges(body)), true, text);
  }
  const body = '@Alpha:1 inspect {"urls":["https://example.test/?x=&amp;y"]}';
  assert.equal(isOperationalMentionStart(0, nonOperationalMentionRanges(body)), false,
    "a decoded autolink without an exact source match cannot authorize a call");
});

test("a decoded autolink cannot borrow an identical literal URL's source", () => {
  const invocation = "@Alpha:new:/tmp/project";
  const decoded = `https://example.test/a/(${invocation})`;
  for (const copy of [`\`${decoded}\``, decoded]) {
    const body = `[https://example.test/&#x61;/(${invocation}) ${copy}]`;
    assert.equal(hasOperationalAgentInvocation(body), false, body);
  }
});

test("indented multiline JSON with email or URL autolinks preserves operational mentions outside the links", () => {
  for (const nl of ["\n", "\r\n"]) {
    const body = [
      `@Alpha:1 inspect`,
      `{`,
      `  "owners": [`,
      `    "owner@example.test",`,
      `    "admin@example.test"`,
      `  ],`,
      `  "urls": [`,
      `    "https://example.test/a(@Beta:2)"`,
      `  ]`,
      `}`,
      `@Gamma:3`,
    ].join(nl);
    assert.deepEqual(operationalExistingMentions(body), ["@Alpha:1", "@Gamma:3"], `line ending ${JSON.stringify(nl)}`);
  }
});

test("CJK autolink splitting rebases link positions instead of shadowing earlier mentions", () => {
  const body = "@Alpha:1 看 https://example.test/a(@Beta:2)，然后看 https://example.test/b，联系 @Gamma:3";
  assert.deepEqual(operationalExistingMentions(body), ["@Alpha:1", "@Gamma:3"]);
  // An unpositioned autolink with CJK punctuation inside JSON must not fabricate offset-0 ranges.
  const jsonBody = '@Alpha:1 {"url":"https://example.test/a，中文"}';
  assert.equal(isOperationalMentionStart(0, nonOperationalMentionRanges(jsonBody)), true);
});
