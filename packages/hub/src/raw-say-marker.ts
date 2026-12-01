/**
 * Detects an unescaped top-level `⟦say …⟧ … ⟦/say⟧` marker block outside
 * inline code spans and fenced code blocks.
 *
 * A marker-capable runtime strips `⟦say …⟧` and `⟦/say⟧` before posting to
 * the Hub, and a valid marked reply can never contain a non-code closing
 * `⟦/say⟧` inside its own body. Any Agent message arriving with both a
 * top-level opening `⟦say` and closing `⟦/say⟧` is therefore a raw marker
 * mistakenly passed into a retired send command by an older runtime.
 */
export function containsRawSayMarker(body: string | undefined): boolean {
  if (!body || !body.includes("⟦say") || !body.includes("⟦/say⟧")) return false;
  let fenceChar = "";
  let fenceLen = 0;
  let hasOpen = false;
  let hasClose = false;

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
    if (/⟦say(?:[ \t][^\n⟦⟧]*|)?⟧/u.test(plain)) hasOpen = true;
    if (plain.includes("⟦/say⟧")) hasClose = true;
    if (hasOpen && hasClose) return true;
  }
  return false;
}
