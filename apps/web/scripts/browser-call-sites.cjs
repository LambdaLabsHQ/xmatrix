// Symbolic path evaluator for browser requests. Only the protocol builders
// execute. Application code is parsed, never imported or evaluated.
const ts = require("typescript");
const protocol = require("@xmatrix/protocol");
const { webProxyHubPath } = require("@xmatrix/protocol/hub-transport");
const { accepts, standalone } = require("./browser-route-contract.cjs");

const apiNames = new Set(["xmatrixApiRequest", "xmatrixHubRead", "hubReadResponse", "xmatrixRawResponse", "xmatrixQueryRawResponse"]);
const id = "__encoded_id__";
const unknown = "<unresolved>";
const unique = xs => [...new Set(xs)];
const append = (xs, ys) => unique(xs.flatMap(x => x.includes("?") ? [x] : ys.map(y => x + y)));
const property = (node, name) => node?.properties?.find(p => p.name?.text?.toLowerCase() === name.toLowerCase());
const initializer = prop => prop?.initializer ?? prop?.name;
const prop = (node, name) => initializer(property(node, name));

function sourceProgram(sources) {
  const options = { noResolve: true, noLib: true, types: [], target: ts.ScriptTarget.Latest, jsx: ts.JsxEmit.Preserve };
  const host = ts.createCompilerHost(options);
  host.getSourceFile = file => sources.has(file) ? ts.createSourceFile(file, sources.get(file), options.target, true) : undefined;
  return ts.createProgram([...sources.keys()], options, host);
}

function analyzeCalls(sources, operations) {
  const program = sourceProgram(sources);
  const checker = program.getTypeChecker();
  const failures = [];
  const resolved = [];
  function report(node, message) {
    const file = node.getSourceFile();
    failures.push(file.fileName + ":" + (file.getLineAndCharacterOfPosition(node.getStart()).line + 1) + " " + message);
  }
  function declaration(node) {
    const symbol = ts.isShorthandPropertyAssignment(node.parent)
      ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
    return symbol?.declarations?.[0];
  }
  function name(node) {
    if (!ts.isIdentifier(node)) return node.getText();
    const decl = declaration(node);
    if (decl && ts.isImportSpecifier(decl)) return (decl.propertyName ?? decl.name).text;
    return node.getText();
  }
  function values(node, depth = 0, bindings = new Map()) {
    if (!node || depth > 16) return [unknown];
    const next = child => values(child, depth + 1, bindings);
    if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return [node.text];
    if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node)) return next(node.expression);
    if (ts.isConditionalExpression(node)) return unique([...next(node.whenTrue), ...next(node.whenFalse)]);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) return append(next(node.left), next(node.right));
    if (ts.isTemplateExpression(node)) {
      return node.templateSpans.reduce((xs, span) =>
        append(append(xs, next(span.expression)), [span.literal.text]), [node.head.text]);
    }
    if (ts.isIdentifier(node)) {
      const decl = declaration(node);
      if (bindings.has(decl)) return bindings.get(decl);
      if (decl && ts.isVariableDeclaration(decl) && decl.parent.flags & ts.NodeFlags.Const) return next(decl.initializer);
      if (decl && ts.isImportSpecifier(decl) && typeof protocol[name(node)] === "string") return [protocol[name(node)]];
    }
    const call = ts.isCallExpression(node);
    const target = call ? node.expression : node;
    const args = call ? node.arguments : [];
    const arg = value => ts.isStringLiteralLike(value) ? value.text : id;
    if (ts.isPropertyAccessExpression(target)) {
      const group = name(target.expression);
      if (["WEB_PROXY_ROUTES", "HUB_ROUTES"].includes(group)) {
        const key = target.name.text;
        const build = protocol[group][key];
        if (!call && typeof build === "string") return [build];
        if (call && typeof build === "function") {
          const params = args.map(arg);
          if (key === "share_resolve") {
            const kinds = declaration(args[0])?.type?.getText() === "PublicShareKind" ? ["channel", "page"] : next(args[0]);
            return kinds.map(kind => build(kind, params[1]));
          }
          return [build(...params)];
        }
      }
    }
    if (call) {
      const callee = name(target);
      if (callee === "encodeURIComponent") return [id];
      const fn = declaration(target);
      if (fn && ts.isFunctionDeclaration(fn) && fn.body) {
        const returns = fn.body.statements.filter(ts.isReturnStatement);
        if (returns.length === 1 && returns[0] === fn.body.statements.at(-1)) {
          const locals = new Map(bindings);
          fn.parameters.forEach((p, i) => locals.set(p, next(args[i])));
          return values(returns[0].expression, depth + 1, locals);
        }
      }
      if ([
        "adminSpaceDetailWebRoute",
        "adminUserDetailWebRoute",
        "adminUserDeletionWebRoute",
        "adminUserDeleteWebRoute",
      ].includes(callee)) return [protocol[callee](id)];
      if (callee === "hubPage") return (args[2] ? next(args[2]) : [""]).map(suffix =>
        protocol.HUB_ROUTES.space_pages(id, id + (suffix ? "/" + suffix : "")));
    }
    const type = checker.getTypeAtLocation(node);
    if (type.flags & ts.TypeFlags.NumberLike) return ["1"];
    const types = type.isUnion() ? type.types : [type];
    return types.every(t => t.isStringLiteral()) ? types.map(t => t.value) : [unknown];
  }

  // Follow forwarding helpers and TanStack mutation inputs back to their
  // callers, keeping the method paired with the URL in the same invocation.
  const aliases = new Set();
  const calls = new Map();
  function collect(node) {
    if (ts.isImportSpecifier(node) && apiNames.has(node.propertyName?.text)) aliases.add(node.name.text);
    if (ts.isCallExpression(node)) {
      const target = node.expression;
      const key = ts.isPropertyAccessExpression(target) && ["mutate", "mutateAsync"].includes(target.name.text)
        ? target.expression : target;
      if (ts.isIdentifier(key)) {
        const list = calls.get(key.text) ?? [];
        list.push(node);
        calls.set(key.text, list);
      }
    }
    ts.forEachChild(node, collect);
  }
  function callers(fn) {
    const mutation = ts.isPropertyAssignment(fn.parent) && fn.parent.name.getText() === "mutationFn";
    const owner = mutation ? fn.parent.parent.parent.parent :
      ts.isFunctionDeclaration(fn) ? fn : ts.isCallExpression(fn.parent) ? fn.parent.parent : fn.parent;
    if (!owner.name || !ts.isIdentifier(owner.name)) return [];
    return (calls.get(owner.name.text) ?? []).filter(call => {
      const target = mutation ? call.expression.expression : call.expression;
      return target && declaration(target) === owner;
    });
  }
  function forwarded(expr, fn, args) {
    if (!expr || typeof expr === "string") return expr;
    const field = expr.field ?? (ts.isPropertyAccessExpression(expr) ? expr.name.text : undefined);
    const param = declaration(field ? expr.expression : expr);
    const index = fn.parameters.indexOf(param);
    if (index < 0) return expr;
    const arg = args[index];
    if (!field || !arg) return arg;
    return ts.isObjectLiteralExpression(arg) ? prop(arg, field) : { expression: arg, field };
  }
  function member(node) {
    if (node?.field) return node.expression;
    return node && ts.isPropertyAccessExpression(node) ? node.expression : node;
  }
  function check(node, url, method, auth, hub, depth = 0) {
    const reject = message => report(node, message);
    if (url && depth < 5) {
      const decl = declaration(member(url));
      if (decl && ts.isParameter(decl)) {
        const targets = callers(decl.parent);
        if (targets.length) {
          for (const target of targets) {
            const pass = expr => forwarded(expr, decl.parent, target.arguments);
            check(target, pass(url), pass(method), auth, hub, depth + 1);
          }
          return;
        }
      }
    }
    if (url?.field || method?.field) return reject("Cannot resolve forwarded request");
    const urls = values(url);
    const methods = typeof method === "string" ? [method] : method ? values(method) : ["GET"];
    const hubPaths = hub ? values(hub).map(s => s.split("?")[0]) : [];
    for (const raw of urls) {
      const path = raw.split("?")[0];
      const mapped = webProxyHubPath(path);
      for (const verb of methods) {
        const request = verb + " " + path;
        if (standalone.get(path)?.includes(verb) && !hub) {
          resolved.push(request);
          continue;
        }
        if (request.includes(unknown) || !mapped) {
          reject(request + " via " + url?.getText().slice(0, 80));
          continue;
        }
        if (hub && (!hubPaths.includes(mapped) || hubPaths.some(p => !urls.some(u => webProxyHubPath(u.split("?")[0]) === p)))) reject("Hub and Web disagree " + mapped + " vs " + hubPaths);
        const parts = mapped.slice(5).split("/");
        const matches = operations.filter(([m, , pattern]) => {
          if (verb !== m) return false;
          const expected = pattern.split("/");
          return parts.length === expected.length && parts.every((value, i) => value === id
            ? expected[i].startsWith(":") : accepts(expected[i], value));
        });
        if (matches.length !== 1) reject("No unique operation " + request);
        else if (!auth && ["read", "command", "direct"].includes(matches[0][1])) reject("Missing session " + request);
        else resolved.push(request);
      }
    }
  }
  function supplied(value) {
    return value && value.kind !== ts.SyntaxKind.NullKeyword && value.getText() !== "undefined" &&
      !(ts.isStringLiteralLike(value) && !value.text.trim());
  }

  function hasAuth(headers) {
    if (!headers) return false;
    if (ts.isConditionalExpression(headers)) return hasAuth(headers.whenTrue) || hasAuth(headers.whenFalse);
    return Boolean(supplied(prop(headers, "authorization")) || headers.properties?.some(p => ts.isSpreadAssignment(p) && hasAuth(p.expression)));
  }
  // These adapters consume external URLs (account SDK, CLI callback and
  // attachment content) or own streaming upload control. Bind each exception
  // to the actual adapter and argument. An extra API call in the same file
  // still goes through ordinary analysis.
  function adapter(node, arg) {
    const file = node.getSourceFile().fileName;
    const owner = ts.findAncestor(node, ts.isFunctionDeclaration)?.name?.text;
    if (file === "web/reader.tsx" && owner === "ReaderContent") {
      // Revalidate the current HTML document, including its access screen.
      const load = declaration(arg)?.initializer;
      return load && ts.isConditionalExpression(load) && ts.isBinaryExpression(load.whenFalse) &&
        load.whenFalse.left.getText() === "location.pathname" && load.whenFalse.right.getText() === "location.search" &&
        prop(prop(node.arguments[1], "headers"), "accept")?.text === "text/html";
    }
    if (file === "lib/auth-client.ts" && ts.isCallExpression(arg) && name(arg.expression) === "accountUrl") return true;
    if (file.endsWith("/login/page.tsx") && owner === "completeLegacyCliLogin") return arg.getText() === "callbackUrl.toString()";
    if (file === "components/dashboard/workspace-shell-helpers.tsx" && owner === "loadAttachmentBlob") {
      return declaration(arg)?.initializer?.expression?.getText() === "attachmentFetchHref";
    }
    if (file === "lib/relay-v2/message-attachment-upload-client.ts" && owner === "replayControlJson") {
      return ts.isTemplateExpression(arg) && arg.templateSpans[0].expression.getText() === "direct.origin"
        || ts.isCallExpression(arg) && name(arg.expression) === "webProxyPath";
    }
    if (file === "lib/browser-error-reporting.ts" && owner === "probeVersionedResourceAsset") {
      // Probe a failed same-origin versioned static asset (/assets/, /_astro/, /static/mermaid/).
      return arg.getText() === "assetUrl" && prop(node.arguments[1], "method")?.text === "HEAD";
    }
    return false;
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) && /\/(api-client|hub-read|use-query-fetch|hub-transport)(?:\.ts)?$/u.test(node.moduleSpecifier.text)) {
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) report(node, "Use named transport imports");
    }
    if (ts.isIdentifier(node) && !ts.isImportSpecifier(node.parent) && !ts.isTypeQueryNode(node.parent) && !ts.isQualifiedName(node.parent)) {
      const parent = node.parent;
      const direct = ts.isCallExpression(parent) && parent.expression === node;
      if (node.text === "fetch" && !declaration(node) && !ts.isPropertySignature(parent) &&
          !(ts.isPropertyAssignment(parent) && parent.name === node)) report(node, "Use the shared transport");
      const binding = aliases.has(node.text);
      if (!direct && (binding || apiNames.has(node.text))) {
        const decl = declaration(node);
        if (decl && ts.isImportSpecifier(decl) && apiNames.has(name(node))) {
          const injectedMedia = ts.isParameter(parent) && parent.initializer === node && node.getSourceFile().fileName === "lib/relay-v2/product-message-attachment-media.ts";
          const testOverride = ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
            parent.right === node && ts.isParenthesizedExpression(parent.parent) && ts.isCallExpression(parent.parent.parent);
          if (!injectedMedia && !testOverride) report(node, "Call the imported transport directly");
        }
      }
    }
    if (ts.isElementAccessExpression(node) && ["window", "self", "globalThis"].includes(node.expression.getText()) &&
        values(node.argumentExpression).includes("fetch")) report(node, "Use the shared transport");
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const [a,b,c] = node.arguments;
      const callee = name(node.expression);
      const decl = declaration(node.expression);
      const query = decl?.initializer && ts.isCallExpression(decl.initializer) && name(decl.initializer.expression) === "useXMatrixQueryFetch";
      const injected = decl && ts.isParameter(decl) && ["typeof fetch", "typeof globalThis.fetch"].includes(decl.type?.getText());
      if (["xmatrixApiRequest", "xmatrixHubRead", "hubReadResponse"].includes(callee)) {
        if (!a || !ts.isObjectLiteralExpression(a) || a.properties.some(ts.isSpreadAssignment)) {
          report(node, "Request options must be explicit");
        }
        const json = callee === "xmatrixApiRequest";
        check(node, prop(a, json ? "url" : "webUrl"), prop(a, "method"),
          supplied(prop(a, "token")) || hasAuth(prop(a, "headers")), json ? undefined : prop(a, "hubPath"));
      } else if (query || injected || ["xmatrixRawResponse", "xmatrixQueryRawResponse"].includes(callee)) {
        if (!adapter(node, a)) {
          if (b && !ts.isObjectLiteralExpression(b)) report(node, "Request options must be explicit");
          const spread = b?.properties?.find(ts.isSpreadAssignment);
          const method = prop(b, "method") ?? (spread && ts.isIdentifier(spread.expression) ? { field: "method", expression: spread.expression } : undefined);
          check(node, a, method, hasAuth(prop(b, "headers")), c);
        }
      } else if (callee === "fetchWithHubTransport") {
        report(node, "Only the API client may dispatch a Hub transport");
      } else if (callee === "postNornRequest" && decl && ts.isImportSpecifier(decl)) {
        check(node, c, "POST", b);
      }
    } else if (ts.isCallExpression(node) && ts.isParenthesizedExpression(node.expression)) {
      const inner = node.expression.expression;
      if (ts.isBinaryExpression(inner) && name(inner.right) === "xmatrixRawResponse") {
        const [url, opts] = node.arguments;
        check(node, url, prop(opts, "method"), hasAuth(prop(opts, "headers")));
      }
    }
    ts.forEachChild(node, visit);
  }
  for (const sf of program.getSourceFiles()) collect(sf);
  for (const sf of program.getSourceFiles()) visit(sf);
  return { failures: unique(failures), resolved };
}
module.exports = { analyzeCalls };
