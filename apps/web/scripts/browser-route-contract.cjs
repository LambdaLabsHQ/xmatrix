// A template is a product of segment languages. For each position equality
// with a literal, positive decimal, other decimal and other nonempty string
// are the only distinctions the matcher makes. Intersect one position at a
// time. No enumeration of IDs (or exponential product of examples) is needed.
const { webProxyHubPath, matchesHubTransportSegment: accepts } = require("@xmatrix/protocol/hub-transport");

const param = s => s.startsWith(":");
function intersection(a, b) {
  const left = a.split("/");
  const right = b.split("/");
  const witness = [];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const x = left[i], y = right[i];
    if (x === "*" || y === "*") {
      const tail = (x === "*" ? right : left).slice(i);
      return witness.concat(tail.filter(s => s !== "*").map(s => param(s) ? "1" : s)).join("/");
    }
    if (!x || !y) return;
    const value = !param(x) ? x : !param(y) ? y : "1";
    if (!accepts(x, value) || !accepts(y, value)) return;
    witness.push(value);
  }
  return witness.join("/");
}

function disjoint(rules) {
  const failures = [];
  for (const [i, [method, , a]] of rules.entries()) {
    for (const [other, , b] of rules.slice(i + 1)) {
      if (method !== other) continue;
      const witness = intersection(a, b);
      if (witness) failures.push(method + " " + witness + " matches both " + a + " and " + b);
    }
  }
  return failures;
}

const key = path => path.split("/").map(part =>
  part === ":revision" ? ":number" : param(part) && ![":positive", ":number"].includes(part) ? ":" : part
).join("/");

// Catch-all families are server dispatchers, not browser capabilities.
// Only these reviewed writes and the concrete Hub templates may use them.
const submissions = {
  POST: [
    "governance/participation", "page-migration/apply", "page-migration/import", "page-links",
    "pages", "pages/overview/dream/run", "pages/overview/dream/:dreamId/proposals/:proposalId/apply",
    "pages/overview/live/initialize", "pages/overview/live/rotate",
    "pages/:pageId/guests", "pages/:pageId/revisions/:revision/promote", "pages/:pageId/co-writing",
    "pages/:pageId/co-writing/:conversationId/undo", "pages/:pageId/suggestions/review",
    "pages/:pageId/comments", "pages/:pageId/comments/:commentId/replies",
  ],
  PUT: [
    "governance", "page-migration/draft", "page-links/:linkId/resolution", "secrets", "pages/:pageId",
    "pages/:pageId/publication", "pages/overview/handled", "pages/overview/dream/rules",
    "pages/overview/dream/:dreamId/proposals/:proposalId/state", "pages/overview/live",
  ],
  PATCH: ["page-migration/draft", "pages/:pageId", "pages/:pageId/comments/:commentId"],
  DELETE: ["page-links", "secrets/:ref", "pages/:pageId", "pages/:pageId/guests/:email", "pages/:pageId/co-writing/:conversationId"],
};

const nested = Object.entries(submissions).flatMap(([method, paths]) =>
  paths.map(path => [method, "web", "spaces/:spaceId/" + path]));

const standalone = new Map([
  ["/api/web-build", ["GET"]],
  ["/api/releases/latest", ["GET"]],
  ["/api/client-compatibility", ["POST"]],
  ["/api/client-defects", ["POST"]],
  ["/api/secret-requests/fulfill", ["POST"]],
  ["/api/xmatrix/native-session", ["GET", "POST", "DELETE"]],
  ["/api/xmatrix/me/avatar", ["POST", "DELETE"]],
  ["/api/public/engagement", ["GET"]],
  ["/api/public/engagement/react", ["POST"]],
  ["/api/public/engagement/vote", ["POST"]],
  ["/api/public/engagement/comments", ["POST"]],
]);

function browserRules(registry, transports, children = nested) {
  const failures = [];
  const web = [];
  const operations = [];
  for (const [pattern, methods, , webOnly = {}] of registry) {
    if (pattern.split("/").some((s, i, parts) => !s || (s === "*" && i !== parts.length - 1))) {
      failures.push("Invalid Web template " + pattern);
    }
    for (const method of Object.keys(webOnly)) {
      if (!methods[method]) failures.push("Unused Web policy " + method + " " + pattern);
    }
    for (const method of Object.keys(methods)) {
      const reason = webOnly[method];
      if (reason === "submission" && ["GET", "HEAD"].includes(method)) failures.push("Read marked as submission " + pattern);
      const mapped = webProxyHubPath("/api/xmatrix/" + pattern).slice(5);
      const patterns = mapped === "share/resolve/:kind/:publicId" ? ["channel", "page"].map(v => mapped.replace(":kind", v)) : [mapped];
      for (const path of patterns) {
        web.push([method, reason, path]);
        if (path.endsWith("/*")) {
          if (reason) failures.push("Classify specific operations under " + pattern);
          continue;
        }
        const policies = transports.filter(([m, , p]) => m === method && key(path) === key(p));
        if (policies.length + Number(Boolean(reason)) !== 1) failures.push("Classify exactly once: " + method + " " + path);
        if (reason) operations.push([method, "web", path]);
      }
    }
  }
  failures.push(...disjoint(web));
  const rules = [...transports, ...children];
  for (const [method, , prefix] of web.filter(([, , p]) => p.endsWith("/*"))) {
    if (!rules.some(([m, , p]) => m === method && (key(p) + "/").startsWith(key(prefix).slice(0, -1)))) {
      failures.push("Unclassified catch-all method " + method + " " + prefix);
    }
  }
  for (const [method, kind, path] of rules) {
    if (path.includes("*") || path.startsWith(":") || path.split("/").includes("")) failures.push("Invalid Hub template " + path);
    if (path === "secret-requests/status" && method === "POST" || kind === "direct" && method === "PUT" && path.startsWith("relay-v2/private-r2/uploads/")) continue;
    const owners = web.filter(([m, , p]) => m === method && (key(p) === key(path) || p.endsWith("/*") &&
      (key(path) + "/").startsWith(key(p).slice(0, -1))));
    if (owners.length !== 1) failures.push("Missing unique Web handler: " + method + " " + path);
  }
  const all = [...operations, ...rules];
  failures.push(...disjoint(all));
  return { failures, operations: all };
}

module.exports = { browserRules, disjoint, intersection, accepts, standalone };
