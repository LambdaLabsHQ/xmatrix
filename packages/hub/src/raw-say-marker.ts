import { CHANNEL_CONTROL_CONTRACT } from "@xmatrix/protocol";

const DOC_CONTROL_VERBS = CHANNEL_CONTROL_CONTRACT.markedDocControlVerbs.allowed
  .map((verb) => verb.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
  .join("|");
const UNPAIRED_DOC_CONTROL_OR_TARGET_RE = new RegExp(
  `⟦doc[ \\t]+(?:(?:${DOC_CONTROL_VERBS})(?:[ \\t:]|⟧)|(?:edit|patch|under|after|reply):\\S+|append(?:[ \\t]|⟧))[^\\n⟦⟧]*⟧`,
  "u",
);

/**
 * Detects an unescaped top-level `⟦say …⟧ … ⟦/say⟧`, `⟦doc …⟧ … ⟦/doc⟧`,
 * `⟦status⟧ … ⟦/status⟧`, or unpaired valid `⟦doc <target|control> …⟧`
 * marker outside inline code spans and fenced code blocks.
 *
 * A marker-capable runtime strips reply/doc/status markers before posting to
 * the Hub, so any Agent message arriving with raw top-level markers (including
 * a nested `⟦doc ask|confirm|choose …⟧` whose closing `⟦/doc⟧` was consumed by
 * an outer block on an older CLI) is an unstripped marker leak.
 */
export function containsRawSayMarker(body: string | undefined): boolean {
  if (!body || !body.includes("⟦")) return false;
  const mayHaveSay = body.includes("⟦say") && body.includes("⟦/say⟧");
  const mayHaveDoc = body.includes("⟦doc");
  const mayHaveStatus = body.includes("⟦status") && body.includes("⟦/status⟧");
  if (!mayHaveSay && !mayHaveDoc && !mayHaveStatus) return false;
  let fenceChar = "";
  let fenceLen = 0;
  let hasSayOpen = false;
  let hasSayClose = false;
  let hasDocOpen = false;
  let hasDocClose = false;
  let hasStatusOpen = false;
  let hasStatusClose = false;

  for (const line of body.split(/\r?\n/u)) {
    const trimmed = line.replace(/^ {0,3}/u, "");
    if (fenceLen > 0) {
      const closeMatch = trimmed.match(/^(`{3,}|~{3,})[ \t]*$/u);
      if (closeMatch && closeMatch[1]![0] === fenceChar && closeMatch[1]!.length >= fenceLen) {
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }
    const openFence = trimmed.match(/^(`{3,}|~{3,})/u);
    if (openFence && !(openFence[1]![0] === "`" && trimmed.slice(openFence[1]!.length).includes("`"))) {
      fenceChar = openFence[1]![0]!;
      fenceLen = openFence[1]!.length;
      continue;
    }
    // Strip inline code spans on this line before checking markers.
    let i = 0;
    let plain = "";
    while (i < line.length) {
      if (line[i] === "`") {
        let ticks = 0;
        while (i + ticks < line.length && line[i + ticks] === "`") ticks += 1;
        const close = line.indexOf("`".repeat(ticks), i + ticks);
        if (close !== -1) {
          i = close + ticks;
          continue;
        }
        i += ticks;
        continue;
      }
      plain += line[i]!;
      i += 1;
    }
    if (UNPAIRED_DOC_CONTROL_OR_TARGET_RE.test(plain)) return true;
    if (/⟦say(?:[ \t][^\n⟦⟧]*|)?⟧/u.test(plain)) hasSayOpen = true;
    if (plain.includes("⟦/say⟧")) hasSayClose = true;
    if (/⟦doc(?:[ \t][^\n⟦⟧]*|)?⟧/u.test(plain)) hasDocOpen = true;
    if (plain.includes("⟦/doc⟧")) hasDocClose = true;
    if (/⟦status[ \t]*⟧/u.test(plain)) hasStatusOpen = true;
    if (plain.includes("⟦/status⟧")) hasStatusClose = true;
    if ((hasSayOpen && hasSayClose) || (hasDocOpen && hasDocClose) || (hasStatusOpen && hasStatusClose)) {
      return true;
    }
  }
  return false;
}
