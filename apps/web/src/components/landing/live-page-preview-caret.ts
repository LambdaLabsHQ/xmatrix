import * as Y from "yjs";

/** Plain text of a Yjs XML element or text node, read directly from its delta inserts without XML serialization. */
export function yXmlPlainText(node: Y.XmlElement | Y.XmlText): string {
  if (node instanceof Y.XmlText) {
    return (node.toDelta() as ReadonlyArray<{ insert?: unknown }>)
      .map((op) => (typeof op.insert === "string" ? op.insert : ""))
      .join("");
  }
  return node.toArray().reduce<string>(
    (acc, child) => (child instanceof Y.XmlText || child instanceof Y.XmlElement ? acc + yXmlPlainText(child) : acc),
    "",
  );
}

/** Locate the Yjs relative caret position immediately after `text`, scoped to `sectionHeading` when present. */
export function caretAfterInFragment(
  root: Y.XmlFragment,
  text: string,
  sectionHeading?: string,
): { anchor: unknown; head: unknown } | null {
  const walk = (type: Y.XmlFragment | Y.XmlElement): Y.XmlText | null => {
    for (const child of type.toArray()) {
      if (child instanceof Y.XmlText && yXmlPlainText(child).includes(text)) return child;
      if (child instanceof Y.XmlElement) {
        const found = walk(child);
        if (found) return found;
      }
    }
    return null;
  };
  let node: Y.XmlText | null = null;
  if (sectionHeading) {
    let inSection = false;
    for (const child of root.toArray()) {
      if (child instanceof Y.XmlElement && child.nodeName === "heading") {
        const headingText = yXmlPlainText(child);
        if (inSection) break;
        if (headingText.includes(sectionHeading)) inSection = true;
        continue;
      }
      if (inSection && child instanceof Y.XmlElement) {
        const found = walk(child);
        if (found) {
          node = found;
          break;
        }
      }
    }
  }
  node ??= walk(root);
  if (!node) return null;
  const plain = yXmlPlainText(node);
  const at = Y.relativePositionToJSON(
    Y.createRelativePositionFromTypeIndex(node, plain.lastIndexOf(text) + text.length),
  );
  return { anchor: at, head: at };
}
