import selectorParser from "postcss-selector-parser";

const MATCH_ANY = new Set([":is", ":where"]);
const MAX_SELECTORS = 64;

function isMatchAny(node) {
  return node.type === "pseudo" && MATCH_ANY.has(node.value.toLowerCase());
}

const PLAIN_IDENT = /^-?[_a-zA-Z][-_a-zA-Z0-9]*$/;

function plainAttributeName(node) {
  if (node.type !== "attribute" || node.namespace) return null;
  const name = typeof node.attribute === "string" ? node.attribute.trim() : "";
  return PLAIN_IDENT.test(name) ? name : null;
}

/** Necessary simple selector(s) (preferring class > id > tag > attribute, or
 * recursing into a nested :is/:where) from an argument's subject compound.
 * Adding `:where(key)` preserves exact matching and zero specificity while
 * letting Blink place the rule in a class/id/tag/attribute bucket instead of
 * the universal bucket. */
function subjectKeys(argument, depth = 0) {
  if (depth > 4) return null;
  let from = 0;
  argument.nodes.forEach((node, index) => { if (node.type === "combinator") from = index + 1; });
  const compound = argument.nodes.slice(from);
  // Skip pseudo-elements inside the branch (cannot wrap them in :where()).
  if (compound.some((node) => node.type === "pseudo" &&
    (node.value.startsWith("::") || /^:(?:before|after|first-line|first-letter)$/i.test(node.value)))) {
    return null;
  }
  const plain = (node, prefix = "") =>
    PLAIN_IDENT.test(node.value) && node.toString().trim() === `${prefix}${node.value}`;
  const cls = compound.find((node) => node.type === "class" && plain(node, "."));
  if (cls) return [{ type: "class", value: cls.value, id: `.${cls.value}` }];
  const idNode = compound.find((node) => node.type === "id" && plain(node, "#"));
  if (idNode) return [{ type: "id", value: idNode.value, id: `#${idNode.value}` }];
  const tag = compound.find((node) => node.type === "tag" && PLAIN_IDENT.test(node.value) && node.value !== "*");
  if (tag) return [{ type: "tag", value: tag.value, id: tag.value }];
  const attrNode = compound.find((node) => plainAttributeName(node) !== null);
  if (attrNode) {
    const attrName = plainAttributeName(attrNode);
    return [{ type: "attribute", value: attrName, id: `[${attrName}]` }];
  }
  const nestedAny = compound.find((node) => isMatchAny(node) && node.nodes?.length >= 1);
  if (nestedAny) {
    const branches = nestedAny.nodes.map((branch) => subjectKeys(branch, depth + 1));
    if (branches.length > 0 && !branches.some((branch) => branch === null)) {
      return branches.flat();
    }
  }
  return null;
}

function guardNodeForKey(key) {
  const inner = key.type === "class" ? selectorParser.className({ value: key.value })
    : key.type === "id" ? selectorParser.id({ value: key.value })
    : key.type === "attribute" ? selectorParser.attribute({ attribute: key.value })
    : selectorParser.tag({ value: key.value });
  return selectorParser.pseudo({ value: ":where", nodes: [selectorParser.selector({ nodes: [inner] })] });
}

/** Give an unkeyed subject a necessary class/id/tag/attribute key without changing
 * its predicate or specificity: O implies (A or B), so (O and A) or (O and B) is
 * still O. The complete original :is/:where stays; each added :where(key)
 * weighs zero. */
export function bucketSubjectSelectors(selectorText, cap = MAX_SELECTORS) {
  if (!Number.isSafeInteger(cap) || cap < 1) return null;
  const limit = Math.min(cap, MAX_SELECTORS);
  let root;
  try {
    root = selectorParser().astSync(selectorText, { lossless: true });
  } catch {
    return null;
  }
  let unsafe = false;
  root.walk(node => { if (node.type === "nesting" || node.namespace != null) unsafe = true; });
  if (unsafe) return null;

  const selectors = [];
  let changed = false;
  for (const selector of root.nodes) {
    let from = 0;
    selector.nodes.forEach((node, index) => { if (node.type === "combinator") from = index + 1; });
    const compound = selector.nodes.slice(from);
    const pseudoElements = compound.filter(node => node.type === "pseudo" &&
      (node.value.startsWith("::") || /^:(?:before|after|first-line|first-letter)$/i.test(node.value)));
    const terminal = pseudoElements.length === 0 || (pseudoElements.length === 1 &&
      pseudoElements[0] === selector.last && /^:{1,2}(?:before|after)$/i.test(selector.last.value));
    const keyed = compound.some(node => node.type === "class" || node.type === "id" ||
      plainAttributeName(node) !== null ||
      (isMatchAny(node) && node.nodes?.length === 1 && node.first.nodes.length === 1 &&
        (node.first.first.type === "class" || node.first.first.type === "id" ||
          (node.first.first.type === "tag" && node.first.first.value !== "*") ||
          plainAttributeName(node.first.first) !== null)));
    const outerHasTag = compound.some(node => node.type === "tag");
    const any = compound.find(node => isMatchAny(node) && node.nodes?.length >= 1);
    const branchKeys = terminal && !keyed && any ? any.nodes.map(branch => subjectKeys(branch)) : [];
    const usable = branchKeys.length > 0 && !branchKeys.some(key => key === null) &&
      !(outerHasTag && branchKeys.flat().every(key => key.type === "tag"));
    if (!usable) {
      selectors.push(selector.clone());
    } else {
      changed = true;
      const at = selector.nodes.indexOf(any);
      const unique = new Map();
      for (const key of branchKeys.flat()) unique.set(key.id, key);
      for (const key of unique.values()) {
        const copy = selector.clone();
        const guard = guardNodeForKey(key);
        const subject = copy.nodes[at];
        // List-leading space belongs before both predicates; between them it
        // would become a descendant combinator.
        guard.rawSpaceBefore = subject.rawSpaceBefore;
        subject.rawSpaceBefore = "";
        copy.insertBefore(subject, guard);
        selectors.push(copy);
        if (selectors.length > limit) return null;
      }
    }
    if (selectors.length > limit) return null;
  }
  return changed ? selectorParser.root({ nodes: selectors }).toString() : null;
}

function isStandaloneRule(rule) {
  if (rule.nodes?.some(node => node.type === "rule" || node.type === "atrule")) return false;
  for (let parent = rule.parent; parent; parent = parent.parent) {
    if (parent.type === "rule" || (parent.type === "atrule" && /^(?:-[a-z]+-)?keyframes$/i.test(parent.name))) return false;
  }
  return true;
}

/** Run after the other PostCSS visitors; leave declarations, groups and source
 * order intact, and never reinterpret implicit or explicit CSS nesting. */
export default function cssSubjectBuckets() {
  return {
    postcssPlugin: "xmatrix-css-subject-buckets",
    OnceExit(root) {
      root.walkRules(rule => {
        if (!isStandaloneRule(rule)) return;
        const next = bucketSubjectSelectors(rule.selector);
        if (next) rule.selector = next;
      });
    },
  };
}

cssSubjectBuckets.postcss = true;
