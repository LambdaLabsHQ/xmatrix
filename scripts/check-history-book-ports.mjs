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
  ["hydrateProvisional", ["use-workspace-shell-tail-cache.ts"]],
  ["deleteProvisional", ["use-workspace-shell-tail-cache.ts"]],
  ["mergePeer", [state]],
  ["merge", [state, actions, read]],
  ["document", [state, actions]],
  ["localChange", [actions]],
  ["recoverChanges", [state]],
  ["beginChange", [actions]],
  ["recordFlush", ["workspace-message-row.tsx"]],
  ["settleFlush", ["use-channel-block-yjs-pool.ts"]],
  ["projectFlush", ["use-channel-block-yjs-pool.ts"]],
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
  ["decideProvisionalTailCacheAdmission", ["use-workspace-shell-tail-cache.ts"]],
]);
const projections = new Set(["requireSnapshot", "snapshotFields", "editFields", "headFields"]);

export const NON_TS_ASSET_SPEC_RE = /\.(?:css|scss|sass|less|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|eot)(?:\?.*)?$|\?(?:raw|url|inline)$/u;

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

function createPortTypeExposer(checker, origins) {
  const cachedResult = new WeakMap();
  const MAX_DEPTH = 20;

  function inspectType(type, depth, visited, state) {
    if (!type) return false;
    if (type.flags & SIMPLE_TYPE_FLAGS) return false;
    if (cachedResult.has(type)) return cachedResult.get(type);
    if (visited.has(type)) return false;
    if (depth > MAX_DEPTH) {
      state.hitDepth = true;
      return true; // fail-closed on excessively deep types without poisoning shallow cache
    }

    visited.add(type);
    let exposed = false;
    try {
      const props = type.getProperties?.() ?? [];
      for (const prop of props) {
        if (prop.declarations?.some((decl) => origins.has(decl))) {
          exposed = true;
          break;
        }
      }
      if (!exposed && type.typeArguments?.length) {
        for (const arg of type.typeArguments) {
          if (inspectType(arg, depth + 1, visited, state)) {
            exposed = true;
            break;
          }
        }
      }
      if (!exposed && type.aliasTypeArguments?.length) {
        for (const arg of type.aliasTypeArguments) {
          if (inspectType(arg, depth + 1, visited, state)) {
            exposed = true;
            break;
          }
        }
      }
      if (!exposed && typeof checker.getTypeArguments === "function" && (type.flags & ts.TypeFlags.Object)) {
        const ref = type;
        if (ref.target && ref.target !== type) {
          for (const arg of checker.getTypeArguments(ref)) {
            if (inspectType(arg, depth + 1, visited, state)) {
              exposed = true;
              break;
            }
          }
        }
      }
      const sym = type.getSymbol?.() ?? type.aliasSymbol;
      const isExternalDeclaredNominal = Boolean(
        sym
        && sym.declarations?.length
        && sym.declarations.every((decl) => decl.getSourceFile().isDeclarationFile),
      );
      if (!exposed && !isExternalDeclaredNominal && type.isUnionOrIntersection?.()) {
        for (const member of type.types) {
          if (inspectType(member, depth + 1, visited, state)) {
            exposed = true;
            break;
          }
        }
      }
      if (!exposed && !isExternalDeclaredNominal) {
        const sigs = [
          ...(type.getCallSignatures?.() ?? []),
          ...(type.getConstructSignatures?.() ?? []),
        ];
        for (const sig of sigs) {
          if (inspectType(sig.getReturnType(), depth + 1, visited, state)) {
            exposed = true;
            break;
          }
          for (const param of sig.getParameters()) {
            const loc = param.valueDeclaration ?? param.declarations?.[0];
            if (loc && inspectType(checker.getTypeOfSymbolAtLocation(param, loc), depth + 1, visited, state)) {
              exposed = true;
              break;
            }
          }
          if (exposed) break;
        }
      }
      if (!exposed && !isExternalDeclaredNominal) {
        const strIdx = type.getStringIndexType?.();
        const numIdx = type.getNumberIndexType?.();
        if (
          (strIdx && inspectType(strIdx, depth + 1, visited, state))
          || (numIdx && inspectType(numIdx, depth + 1, visited, state))
        ) {
          exposed = true;
        }
      }
      if (!exposed && !isExternalDeclaredNominal && typeof type.getBaseTypes === "function") {
        for (const base of type.getBaseTypes() ?? []) {
          if (inspectType(base, depth + 1, visited, state)) {
            exposed = true;
            break;
          }
        }
      }
      if (!exposed && !isExternalDeclaredNominal && props.length > 0) {
        for (const prop of props) {
          const loc = prop.valueDeclaration ?? prop.declarations?.[0];
          if (loc) {
            if (inspectType(checker.getTypeOfSymbolAtLocation(prop, loc), depth + 1, visited, state)) {
              exposed = true;
              break;
            }
          }
        }
      }
    } catch {
      exposed = true; // fail-closed on unexpected TypeChecker error
    }
    return exposed;
  }

  function inspectRootType(rootType) {
    if (!rootType || (rootType.flags & SIMPLE_TYPE_FLAGS)) return false;
    if (cachedResult.has(rootType)) return cachedResult.get(rootType);
    const visited = new Set();
    const state = { hitDepth: false };
    const exposed = inspectType(rootType, 0, visited, state);
    if (!exposed) {
      // Every node visited during a complete non-exposed DFS has no path to
      // `origins` and never hit MAX_DEPTH, so all of them are permanently false.
      for (const node of visited) cachedResult.set(node, false);
    } else {
      // Starting at depth 0 is the shallowest possible depth: if it reaches
      // `origins` or exceeds MAX_DEPTH from depth 0, it will do so at any depth >= 0.
      cachedResult.set(rootType, true);
    }
    return exposed;
  }

  return (sf) => {
    const modSym = checker.getSymbolAtLocation(sf);
    if (!modSym) return true; // fail-closed
    for (const exp of checker.getExportsOfModule(modSym)) {
      const target = (exp.flags & ts.SymbolFlags.Alias)
        ? (() => {
            try { return checker.getAliasedSymbol(exp); } catch { return exp; }
          })()
        : exp;
      if (target.declarations?.some((decl) => origins.has(decl))) return true;
      try {
        if (inspectRootType(checker.getTypeOfSymbolAtLocation(exp, sf))) return true;
      } catch {
        return true;
      }
      try {
        if (inspectRootType(checker.getDeclaredTypeOfSymbol(target))) return true;
      } catch {
        // ignore symbols without a declared type
      }
    }
    return false;
  };
}

function collectOwnerReachableFiles(program, checker, owner, candidateFiles, origins, depsCollector, importRootsCollector) {
  if (
    candidateFiles.length <= 20
    || typeof program.getResolvedModuleFromModuleSpecifier !== "function"
    || (owner.moduleAugmentations?.length ?? 0) > 0
    || owner.text.includes("declare global")
  ) {
    const all = new Set(candidateFiles.map(sf => sf.fileName));
    if (depsCollector) for (const f of all) depsCollector.add(f);
    if (importRootsCollector) for (const f of all) importRootsCollector.add(f);
    return all;
  }
  const importers = new Map();
  const unresolved = new Set();
  for (const sf of candidateFiles) {
    for (const imp of sf.imports ?? []) {
      const resolved = program.getResolvedModuleFromModuleSpecifier(imp, sf)?.resolvedModule?.resolvedFileName;
      if (!resolved) {
        if (
          typeof imp.text === "string"
          && (imp.text.startsWith(".") || imp.text.startsWith("@/"))
          && !NON_TS_ASSET_SPEC_RE.test(imp.text)
        ) {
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
  const exportExposesPort = createPortTypeExposer(checker, origins);
  const reachable = new Set([owner.fileName, ...unresolved]);
  const queue = [owner.fileName, ...unresolved];
  while (queue.length > 0) {
    const cur = queue.pop();
    if (depsCollector) depsCollector.add(cur);
    const curSf = program.getSourceFile(cur);
    if (!curSf) continue;
    if (cur !== owner.fileName && !unresolved.has(cur) && !exportExposesPort(curSf)) {
      continue;
    }
    if (importRootsCollector) importRootsCollector.add(cur);
    for (const imp of importers.get(cur) ?? []) {
      if (!reachable.has(imp)) {
        reachable.add(imp);
        queue.push(imp);
      }
    }
  }
  return reachable;
}

function checkClosedOwnerPorts(program, spec, depsCollector, importRootsCollector, options = {}) {
  const owner = program.getSourceFiles().find(sf => sf.fileName.replaceAll("\\", "/").endsWith(spec.ownerSuffix));
  if (!owner) return [];
  const checker = program.getTypeChecker();
  const compilerOptions = program.getCompilerOptions();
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
  const typeHasPortCache = new WeakMap();
  const typeHasAnyPort = (type) => {
    if (!type || (type.flags & SIMPLE_TYPE_FLAGS)) return false;
    if (typeHasPortCache.has(type)) return typeHasPortCache.get(type);
    const has = type.getProperties().some(isPort);
    typeHasPortCache.set(type, has);
    return has;
  };

  const excludeTestFiles = Boolean(options?.excludeTestFiles);
  const userFiles = program.getSourceFiles().filter(
    sf => !sf.isDeclarationFile
      && !sf.fileName.includes("/node_modules/")
      && (!excludeTestFiles || !/\.test\./u.test(path.basename(sf.fileName))),
  );
  const reachablePortFiles = collectOwnerReachableFiles(
    program,
    checker,
    owner,
    userFiles,
    origins,
    depsCollector,
    importRootsCollector,
  );
  const ownerDir = path.dirname(owner.fileName);

  for (const sf of userFiles) {
    const consumer = path.relative(ownerDir, sf.fileName).replaceAll("\\", "/");
    const checkPorts = reachablePortFiles.has(sf.fileName);

    function checkImport(node) {
      if (!spec.checkHistoryReceipts) return;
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
      if (!spec.checkHistoryReceipts) continue;
      // File cannot receive closed write ports; only enforce receipt-module import boundaries.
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
    if (sf === owner) continue;
    function inspect(node) {
      if (ts.isTypeNode(node)) return;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isExternalModuleReference(node)
        || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
          || (ts.isIdentifier(node.expression) && node.expression.text === "require")))) checkImport(node);
      // Block type-erasure escapes (`book as any`, `book as unknown`, `const b: any = book`)
      // and `Reflect.get(book, ...)` that would otherwise bypass closed write-port checks.
      if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
        const targetType = checker.getTypeAtLocation(node);
        if (targetType.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
          const exprType = checker.getNonNullableType(checker.getTypeAtLocation(node.expression));
          if (typeHasAnyPort(exprType)) {
            reject(sf, node, "Cannot cast " + spec.label + " to any/unknown");
          }
        }
      } else if (ts.isVariableDeclaration(node) && node.type && node.initializer) {
        const declaredType = checker.getTypeAtLocation(node.type);
        if (declaredType.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
          const initType = checker.getNonNullableType(checker.getTypeAtLocation(node.initializer));
          if (typeHasAnyPort(initType)) {
            reject(sf, node, "Cannot widen " + spec.label + " into an any/unknown binding");
          }
        }
      } else if (
        ts.isCallExpression(node)
        && ts.isPropertyAccessExpression(node.expression)
        && ts.isIdentifier(node.expression.expression)
        && node.expression.expression.text === "Reflect"
        && (node.expression.name.text === "get" || node.expression.name.text === "apply")
        && node.arguments.length >= 1
      ) {
        const targetArg = node.expression.name.text === "apply" ? node.arguments[1] : node.arguments[0];
        if (targetArg) {
          const targetType = checker.getNonNullableType(checker.getTypeAtLocation(targetArg));
          if (typeHasAnyPort(targetType)) {
            reject(sf, node, "Cannot reflectively access " + spec.label + " write ports");
          }
        }
      }
      let receiver, key;
      if (ts.isPropertyAccessExpression(node)) {
        if (spec.writers.has(node.name.text)) {
          receiver = node.expression;
          key = node.name.text;
        }
      } else if (ts.isElementAccessExpression(node)) {
        const arg = node.argumentExpression;
        if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
          receiver = node.expression;
          key = arg.text;
        } else if (!ts.isNumericLiteral(arg)) {
          const index = checker.getTypeAtLocation(arg);
          if (index.isStringLiteral()) {
            receiver = node.expression;
            key = index.value;
          } else if (!(index.flags & ts.TypeFlags.NumberLike)) {
            receiver = node.expression;
          }
        }
      } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        receiver = node.parent;
        const name = node.propertyName ?? node.name;
        if (!node.dotDotDotToken && (ts.isIdentifier(name) || ts.isStringLiteral(name))) key = name.text;
      } else if (ts.isSpreadAssignment(node)) {
        receiver = node.expression;
      }
      if (receiver && !isTrivialNonBookExpr(receiver) && (key === undefined || spec.writers.has(key))) {
        const type = checker.getNonNullableType(checker.getTypeAtLocation(receiver));
        if (key === undefined) {
          if (typeHasAnyPort(type)) reject(sf, node, "Cannot spread or dynamically select " + spec.label + " write ports");
        } else if (!(type.flags & SIMPLE_TYPE_FLAGS) && typeHasPortCache.get(type) !== false && isPort(type.getProperty(key)) && !spec.writers.get(key).includes(consumer)) {
          reject(sf, node, spec.label + "." + key + " is restricted to " + spec.writers.get(key).join(", "));
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(sf);
  }
  return errors;
}

export function checkHistoryBookPorts(program, depsCollector, importRootsCollector, options) {
  return checkClosedOwnerPorts(program, {
    ownerSuffix: "/dashboard/channel-history-book.ts",
    factoryName: "createHistoryBook",
    label: "HistoryBook",
    code: "HISTORY_BOOK_PORT",
    readOnly: readOnlyHistoryPorts,
    writers: historyWriters,
    checkHistoryReceipts: true,
  }, depsCollector, importRootsCollector, options);
}

export function checkStreamStorePorts(program, depsCollector, importRootsCollector, options) {
  return checkClosedOwnerPorts(program, {
    ownerSuffix: "/dashboard/channel-block-stream-store.ts",
    factoryName: "createChannelBlockStreamStore",
    label: "ChannelBlockStreamStore",
    code: "STREAM_STORE_PORT",
    readOnly: readOnlyStreamPorts,
    writers: streamWriters,
  }, depsCollector, importRootsCollector, options);
}
