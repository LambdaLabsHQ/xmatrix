import path from "node:path";
import ts from "typescript";

// The reducer proof does not constrain which adapters can feed it. Keep the
// entire public surface closed, and check access to the actual TS members
// (including aliases), not local variable names or the text of call sites.
const state = "use-workspace-shell-state.ts";
const actions = "use-workspace-shell-actions.ts";
const read = "channel-history-read.ts";
const relay = "human-relay.ts";
const readOnlyHistoryPorts = new Set(["get", "messages", "snapshot", "has", "channelIds", "subscribe"]);
const historyWriters = new Map([
  ["replacePage", [state, "use-channel-history-warmup.ts"]],
  ["mergePage", [state]],
  ["confirmHead", [relay]],
  ["applySocketUpdate", [relay]],
  ["hydrate", ["use-workspace-shell-tail-cache.ts"]],
  ["mergePeer", [state]],
  ["merge", [state, actions, read]],
  ["optimistic", [actions]],
  ["invalidate", [state]],
  ["delete", [state, read]],
  ["pin", [state]],
]);

const readOnlyStreamPorts = new Set(["newBlocks", "entry", "isStreaming", "localCommit", "subscribe"]);
const streamWriters = new Map([
  ["receive", [relay]],
  ["committed", [relay]],
  ["reconcileHistory", [relay]],
  ["recordLocalCommit", ["workspace-message-row.tsx", "use-channel-block-yjs-pool.ts"]],
  ["clearLocalCommit", ["workspace-message-row.tsx", "use-channel-block-yjs-pool.ts"]],
  ["focus", ["channel-live.ts"]],
  ["suspend", ["channel-live.ts"]],
  ["clear", ["channel-live.ts"]],
  ["flush", ["channel-live.ts"]],
]);

function checkClosedOwnerPorts(program, spec) {
  const owner = program.getSourceFiles().find(sf => sf.fileName.replaceAll("\\", "/").endsWith(spec.ownerSuffix));
  if (!owner) return [];
  const checker = program.getTypeChecker();
  const errors = [];
  function reject(sf, node, message) {
    errors.push({
      code: spec.code, file: sf.fileName,
      line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, message,
    });
  }
  const factory = owner.statements.find(node => ts.isFunctionDeclaration(node)
    && node.name?.text === spec.factoryName);
  const signature = factory && checker.getSignatureFromDeclaration(factory);
  const members = signature && checker.getReturnTypeOfSignature(signature).getProperties();
  if (!members?.length) {
    reject(owner, owner, spec.label + " must expose a statically checkable API");
    return errors;
  }
  const origins = new Set();
  for (const member of members) {
    const name = member.getName();
    if (spec.readOnly.has(name)) continue;
    if (!spec.writers.has(name)) reject(owner, factory, "Unclassified " + spec.label + " port: " + name);
    for (const decl of member.declarations ?? []) origins.add(decl);
  }
  const isPort = symbol => symbol?.declarations?.some(decl => origins.has(decl));
  for (const sf of program.getSourceFiles()) {
    if (sf === owner || sf.isDeclarationFile || sf.fileName.includes("/node_modules/")) continue;
    const consumer = path.relative(path.dirname(owner.fileName), sf.fileName).replaceAll("\\", "/");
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
      if (receiver && (key === undefined || spec.writers.has(key))) {
        const type = checker.getNonNullableType(checker.getTypeAtLocation(receiver));
        if (key === undefined) {
          if (type.getProperties().some(isPort)) reject(sf, node, "Cannot spread or dynamically select " + spec.label + " write ports");
        } else if (isPort(type.getProperty(key)) && !spec.writers.get(key).includes(consumer)) {
          reject(sf, node, spec.label + "." + key + " is restricted to " + spec.writers.get(key).join(", "));
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(sf);
  }
  return errors;
}

export function checkHistoryBookPorts(program) {
  return checkClosedOwnerPorts(program, {
    ownerSuffix: "/dashboard/channel-history-book.ts",
    factoryName: "createHistoryBook",
    label: "HistoryBook",
    code: "HISTORY_BOOK_PORT",
    readOnly: readOnlyHistoryPorts,
    writers: historyWriters,
  });
}

export function checkStreamStorePorts(program) {
  return checkClosedOwnerPorts(program, {
    ownerSuffix: "/dashboard/channel-block-stream-store.ts",
    factoryName: "createChannelBlockStreamStore",
    label: "ChannelBlockStreamStore",
    code: "STREAM_STORE_PORT",
    readOnly: readOnlyStreamPorts,
    writers: streamWriters,
  });
}
