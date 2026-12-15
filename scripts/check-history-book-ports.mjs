import path from "node:path";
import ts from "typescript";

// The reducer proof does not constrain which adapters can feed it. Keep the
// entire public surface closed, and check access to the actual TS members
// (including aliases), not local variable names or the text of call sites.
const state = "use-workspace-shell-state.ts";
const actions = "use-workspace-shell-actions.ts";
const read = "channel-history-read.ts";
const relay = "human-relay.ts";
const readOnlyHistoryPorts = new Set(["get", "messages", "snapshot", "hasLocalChanges", "has", "channelIds", "subscribe"]);
const historyWriters = new Map([
  ["applyPage", [state]],
  ["warmPage", ["use-channel-history-warmup.ts"]],
  ["baseAtRead", [read, state]],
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

const readOnlyStreamPorts = new Set(["newBlocks", "entry", "isStreaming", "subscribe"]);
const streamWriters = new Map([
  ["receive", [relay]],
  ["committed", [relay]],
  ["reconcileHistory", [relay]],
  ["focus", ["channel-live.ts"]],
  ["suspend", ["channel-live.ts"]],
  ["clear", ["channel-live.ts"]],
  ["flush", ["channel-live.ts"]],
]);

// Only a transport adapter may turn wire rows into a receipt. Resolve the
// source module, including path aliases. No barrel or namespace escapes.
const inputModule = "channel-history-input.ts";
const cacheModule = "../../lib/relay-v2/product-tail-cache.ts";
const issuers = new Map([
  ["decodeHistorySnapshot", [relay, "workspace-admin-views.tsx"]],
  ["decodeHistoryEdit", [relay]],
  ["decodeHistoryHead", [relay]],
  ["decodeHistoryRemoval", [relay]],
  ["decideProductTailCacheAdmission", ["use-workspace-shell-tail-cache.ts"]],
]);
const projections = new Set(["requireSnapshot", "snapshotFields", "editFields", "headFields"]);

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
    if (sf.isDeclarationFile || sf.fileName.includes("/node_modules/")) continue;
    const consumer = path.relative(path.dirname(owner.fileName), sf.fileName).replaceAll("\\", "/");
    function checkImport(node) {
      if (!spec.checkHistoryReceipts) return;
      const isImport = ts.isImportDeclaration(node);
      if (isImport && node.importClause?.isTypeOnly) return;
      if (ts.isExportDeclaration(node) && node.isTypeOnly) return;
      const specifier = isImport || ts.isExportDeclaration(node) ? node.moduleSpecifier
        : ts.isExternalModuleReference(node) ? node.expression : node.arguments[0];
      if (!specifier || !ts.isStringLiteralLike(specifier)) return;
      const source = checker.getSymbolAtLocation(specifier)?.declarations?.find(ts.isSourceFile);
      // CommonJS and some dynamic imports have no symbol at the string literal.
      const file = source?.fileName ?? ts.resolveModuleName(
        specifier.text, sf.fileName, program.getCompilerOptions(), ts.sys,
      ).resolvedModule?.resolvedFileName ?? (specifier.text.startsWith(".")
        ? path.resolve(path.dirname(sf.fileName), specifier.text + ".ts") : undefined);
      if (!file) return;
      const target = path.relative(path.dirname(owner.fileName), file).replaceAll("\\", "/");
      if (target !== inputModule && target !== cacheModule) return;
      const bindings = isImport && node.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings) || node.importClause.name) {
        reject(sf, node, "History receipt modules require explicit named imports");
        return;
      }
      for (const item of bindings.elements) {
        if (item.isTypeOnly) continue;
        const name = (item.propertyName ?? item.name).text;
        const authorized = issuers.get(name);
        if (authorized ? !authorized.includes(consumer) : target === inputModule && !projections.has(name)) {
          reject(sf, item, "Unauthorized history receipt import: " + name);
        }
      }
    }
    if (sf === owner) continue;
    function inspect(node) {
      if (ts.isTypeNode(node)) return;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isExternalModuleReference(node)
        || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
          || (ts.isIdentifier(node.expression) && node.expression.text === "require")))) checkImport(node);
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
    checkHistoryReceipts: true,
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
