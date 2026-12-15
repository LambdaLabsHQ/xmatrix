import path from "node:path";
import ts from "typescript";

// The reducer proof does not constrain which adapters can feed it. Keep the
// entire public surface closed, and check access to the actual TS members
// (including aliases), not local variable names or the text of call sites.
const state = "use-workspace-shell-state.ts";
const actions = "use-workspace-shell-actions.ts";
const read = "channel-history-read.ts";
const relay = "human-relay.ts";
const readOnly = new Set(["get", "messages", "snapshot", "hasLocalChanges", "has", "channelIds", "subscribe"]);
const writers = new Map([
  ["replacePage", [state]],
  ["mergePage", [state]],
  ["warmPage", ["use-channel-history-warmup.ts"]],
  ["confirmHead", [relay]],
  ["applySocketUpdate", [relay]],
  ["hydrate", ["use-workspace-shell-tail-cache.ts"]],
  ["mergePeer", [state]],
  ["merge", [state, actions, read]],
  ["document", [state, actions]],
  ["localChange", [actions]],
  ["recoverChanges", [state]],
  ["beginChange", [actions]],
  ["recordFlush", ["workspace-message-row.tsx"]],
  ["settleFlush", ["use-channel-block-yjs-pool.ts"]],
  ["discardChange", [actions]],
  ["invalidate", [state]],
  ["delete", [state, read]],
  ["pin", [state]],
]);

export function checkHistoryBookPorts(program) {
  const owner = program.getSourceFiles().find(sf => sf.fileName.replaceAll("\\", "/").endsWith("/dashboard/channel-history-book.ts"));
  if (!owner) return [];
  const checker = program.getTypeChecker();
  const errors = [];
  function reject(sf, node, message) {
    errors.push({
      code: "HISTORY_BOOK_PORT", file: sf.fileName,
      line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, message,
    });
  }
  const factory = owner.statements.find(node => ts.isFunctionDeclaration(node)
    && node.name?.text === "createHistoryBook");
  const signature = factory && checker.getSignatureFromDeclaration(factory);
  const members = signature && checker.getReturnTypeOfSignature(signature).getProperties();
  if (!members?.length) {
    reject(owner, owner, "HistoryBook must expose a statically checkable API");
    return errors;
  }
  const origins = new Set();
  for (const member of members) {
    const name = member.getName();
    if (readOnly.has(name)) continue;
    if (!writers.has(name)) reject(owner, factory, "Unclassified HistoryBook port: " + name);
    for (const decl of member.declarations ?? []) origins.add(decl);
  }
  const isPort = symbol => symbol?.declarations?.some(decl => origins.has(decl));
  for (const sf of program.getSourceFiles()) {
    if (sf === owner || sf.isDeclarationFile || sf.fileName.includes("/node_modules/")) continue;
    const consumer = path.relative(path.dirname(owner.fileName), sf.fileName);
    function inspect(node) {
      if (ts.isTypeNode(node)) return;
      let receiver, key;
      if (ts.isPropertyAccessExpression(node)) {
        receiver = node.expression;
        key = node.name.text;
      } else if (ts.isElementAccessExpression(node)) {
        receiver = node.expression;
        const index = checker.getTypeAtLocation(node.argumentExpression);
        if (index.isStringLiteral()) key = index.value;
      } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        receiver = node.parent;
        const name = node.propertyName ?? node.name;
        if (!node.dotDotDotToken && (ts.isIdentifier(name) || ts.isStringLiteral(name))) key = name.text;
      } else if (ts.isSpreadAssignment(node)) {
        receiver = node.expression;
      }
      if (receiver && (key === undefined || writers.has(key))) {
        const type = checker.getNonNullableType(checker.getTypeAtLocation(receiver));
        if (key === undefined) {
          if (type.getProperties().some(isPort)) reject(sf, node, "Cannot spread or dynamically select HistoryBook write ports");
        } else if (isPort(type.getProperty(key)) && !writers.get(key).includes(consumer)) {
          reject(sf, node, "HistoryBook." + key + " is restricted to " + writers.get(key).join(", "));
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(sf);
  }
  return errors;
}
