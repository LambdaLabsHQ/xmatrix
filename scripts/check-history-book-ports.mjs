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

// Only a transport adapter may turn wire rows into a receipt. Resolve the
// source module, including path aliases. No barrel or namespace escapes.
const inputModule = "channel-history-input.ts";
const cacheModule = "../../lib/relay-v2/product-tail-cache.ts";
const issuers = new Map([
  ["decodeHistorySnapshot", [relay, "workspace-admin-views.tsx"]],
  ["decodeHistoryEdit", [relay]],
  ["decodeHistoryHead", [relay]],
  ["decideProductTailCacheAdmission", ["use-workspace-shell-tail-cache.ts"]],
]);
const projections = new Set(["requireSnapshot", "snapshotFields", "editFields", "headFields"]);

export const SIMPLE_TYPE_FLAGS =
  ts.TypeFlags.StringLike
  | ts.TypeFlags.NumberLike
  | ts.TypeFlags.BooleanLike
  | ts.TypeFlags.Undefined
  | ts.TypeFlags.Null
  | ts.TypeFlags.Void
  | ts.TypeFlags.Never
  | ts.TypeFlags.Any
  | ts.TypeFlags.Unknown
  | ts.TypeFlags.ESSymbolLike
  | ts.TypeFlags.BigIntLike;

function isTrivialNonBookExpr(node) {
  return (
    ts.isStringLiteral(node)
    || ts.isNumericLiteral(node)
    || ts.isNoSubstitutionTemplateLiteral(node)
    || ts.isTemplateExpression(node)
    || ts.isArrayLiteralExpression(node)
    || node.kind === ts.SyntaxKind.TrueKeyword
    || node.kind === ts.SyntaxKind.FalseKeyword
    || node.kind === ts.SyntaxKind.NullKeyword
  );
}

function collectHistoryBookReachableFiles(program, owner, candidateFiles) {
  if (
    candidateFiles.length <= 20
    || typeof program.getResolvedModuleFromModuleSpecifier !== "function"
    || (owner.moduleAugmentations?.length ?? 0) > 0
    || owner.text.includes("declare global")
  ) {
    return new Set(candidateFiles.map(sf => sf.fileName));
  }
  const importers = new Map();
  const unresolved = new Set();
  for (const sf of candidateFiles) {
    for (const imp of sf.imports ?? []) {
      const resolved = program.getResolvedModuleFromModuleSpecifier(imp, sf)?.resolvedModule?.resolvedFileName;
      if (!resolved) {
        if (typeof imp.text === "string" && (imp.text.startsWith(".") || imp.text.startsWith("@/"))) {
          unresolved.add(sf.fileName);
        }
        continue;
      }
      let set = importers.get(resolved);
      if (!set) {
        set = new Set();
        importers.set(resolved, set);
      }
      set.add(sf.fileName);
    }
  }
  const reachable = new Set([owner.fileName, ...unresolved]);
  const queue = [owner.fileName, ...unresolved];
  while (queue.length > 0) {
    const cur = queue.pop();
    for (const imp of importers.get(cur) ?? []) {
      if (!reachable.has(imp)) {
        reachable.add(imp);
        queue.push(imp);
      }
    }
  }
  return reachable;
}

export function checkHistoryBookPorts(program) {
  const owner = program.getSourceFiles().find(sf => sf.fileName.replaceAll("\\", "/").endsWith("/dashboard/channel-history-book.ts"));
  if (!owner) return [];
  const checker = program.getTypeChecker();
  const compilerOptions = program.getCompilerOptions();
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
  const typeHasPortCache = new WeakMap();
  const typeHasAnyPort = (type) => {
    if (!type || (type.flags & SIMPLE_TYPE_FLAGS)) return false;
    if (typeHasPortCache.has(type)) return typeHasPortCache.get(type);
    const has = type.getProperties().some(isPort);
    typeHasPortCache.set(type, has);
    return has;
  };

  const userFiles = program.getSourceFiles().filter(
    sf => !sf.isDeclarationFile && !sf.fileName.includes("/node_modules/"),
  );
  const reachablePortFiles = collectHistoryBookReachableFiles(program, owner, userFiles);
  const ownerDir = path.dirname(owner.fileName);

  for (const sf of userFiles) {
    const consumer = path.relative(ownerDir, sf.fileName).replaceAll("\\", "/");
    const checkPorts = reachablePortFiles.has(sf.fileName);

    function checkImport(node) {
      const isImport = ts.isImportDeclaration(node);
      if (isImport && node.importClause?.isTypeOnly) return;
      if (ts.isExportDeclaration(node) && node.isTypeOnly) return;
      const specifier = isImport || ts.isExportDeclaration(node) ? node.moduleSpecifier
        : ts.isExternalModuleReference(node) ? node.expression : node.arguments[0];
      if (!specifier || !ts.isStringLiteralLike(specifier)) return;
      let file = typeof program.getResolvedModuleFromModuleSpecifier === "function"
        ? program.getResolvedModuleFromModuleSpecifier(specifier, sf)?.resolvedModule?.resolvedFileName
        : undefined;
      if (!file) {
        const source = checker.getSymbolAtLocation(specifier)?.declarations?.find(ts.isSourceFile);
        // CommonJS and some dynamic imports have no symbol at the string literal.
        file = source?.fileName ?? ts.resolveModuleName(
          specifier.text, sf.fileName, compilerOptions, ts.sys,
        ).resolvedModule?.resolvedFileName ?? (specifier.text.startsWith(".")
          ? path.resolve(path.dirname(sf.fileName), specifier.text + ".ts") : undefined);
      }
      if (!file) return;
      const target = path.relative(ownerDir, file).replaceAll("\\", "/");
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

    if (!checkPorts) {
      // File cannot receive HistoryBook write ports; only enforce receipt-module import boundaries.
      for (const stmt of sf.statements) {
        if (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) {
          checkImport(stmt);
        } else if (ts.isImportEqualsDeclaration(stmt) && ts.isExternalModuleReference(stmt.moduleReference)) {
          checkImport(stmt.moduleReference);
        }
      }
      if (sf.text.includes("import(") || sf.text.includes("require(")) {
        function inspectDynamicImports(node) {
          if (ts.isTypeNode(node)) return;
          if (
            ts.isExternalModuleReference(node)
            || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
              || (ts.isIdentifier(node.expression) && node.expression.text === "require")))
          ) {
            checkImport(node);
          }
          ts.forEachChild(node, inspectDynamicImports);
        }
        inspectDynamicImports(sf);
      }
      continue;
    }

    function inspect(node) {
      if (ts.isTypeNode(node)) return;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isExternalModuleReference(node)
        || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
          || (ts.isIdentifier(node.expression) && node.expression.text === "require")))) checkImport(node);
      let receiver, key;
      if (ts.isPropertyAccessExpression(node)) {
        if (writers.has(node.name.text)) {
          receiver = node.expression;
          key = node.name.text;
        }
      } else if (ts.isElementAccessExpression(node)) {
        receiver = node.expression;
        const arg = node.argumentExpression;
        if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
          key = arg.text;
        } else if (!ts.isNumericLiteral(arg)) {
          const index = checker.getTypeAtLocation(arg);
          if (index.isStringLiteral()) key = index.value;
        }
      } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        receiver = node.parent;
        const name = node.propertyName ?? node.name;
        if (!node.dotDotDotToken && (ts.isIdentifier(name) || ts.isStringLiteral(name))) key = name.text;
      } else if (ts.isSpreadAssignment(node)) {
        receiver = node.expression;
      }
      if (receiver && !isTrivialNonBookExpr(receiver) && (key === undefined || writers.has(key))) {
        const type = checker.getNonNullableType(checker.getTypeAtLocation(receiver));
        if (key === undefined) {
          if (typeHasAnyPort(type)) reject(sf, node, "Cannot spread or dynamically select HistoryBook write ports");
        } else if (!(type.flags & SIMPLE_TYPE_FLAGS) && typeHasPortCache.get(type) !== false && isPort(type.getProperty(key)) && !writers.get(key).includes(consumer)) {
          reject(sf, node, "HistoryBook." + key + " is restricted to " + writers.get(key).join(", "));
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(sf);
  }
  return errors;
}
