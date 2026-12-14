const assert = require("node:assert/strict");
const test = require("node:test");
const {
  installTypeScriptRequire,
  loadTypeScriptModule,
} = require("../../components/dashboard/typescript-require.cjs");
installTypeScriptRequire();

let fetchCall;
const { proxyMessageAttachmentUpload } = loadTypeScriptModule(
  `${__dirname}/message-attachment-upload-proxy.ts`,
  {
    globals: {
      AbortController,
      Request,
      Response,
      clearTimeout,
      setTimeout,
      fetch: async (url, init) => {
        fetchCall = { url, init };
        return Response.json({ ok: true });
      },
    },
    mocks: {
      "@xmatrix/protocol/relay-v2/message-attachment": {
        RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER: "x-xmatrix-content-sha256",
        RELAY_V2_BLOB_UPLOAD_PREFIX: "/api/relay-v2/private-r2/uploads",
      },
      "@xmatrix/protocol": { withRoute: (origin, route) => `${origin}${route}` },
      "@/lib/xmatrix": { getXMatrixHubUrl: () => "https://hub.example" },
      "@/lib/xmatrix-server-hub": {
        fetchXMatrixHub: async (url, init) => {
          fetchCall = { url: String(url), init };
          return { response: Response.json({ ok: true }), transport: "https", placement: "", hubDurationMs: 0 };
        },
      },
      "@/lib/xmatrix-proxy": { getProxyAuthorization: async () => "Bearer resolved" },
      "@/lib/xmatrix-proxy-failure": require(`${__dirname}/../xmatrix-proxy-failure.ts`),
    },
    fallbackRequire: require,
  },
);

test("the Web proxy preserves the scoped attachment authority route", async () => {
  fetchCall = undefined;
  const request = new Request("https://app.example/upload", {
    method: "PUT",
    headers: {
      authorization: "Bearer browser",
      "content-type": "image/png",
      "x-xmatrix-content-sha256": "a".repeat(64),
    },
    body: new Uint8Array([1, 2, 3]),
    duplex: "half",
  });

  const response = await proxyMessageAttachmentUpload({
    request,
    intentId: "intent/1",
    visibilityScopeId: "space:space-1",
  });

  assert.equal(response.status, 200);
  assert.equal(
    fetchCall.url,
    "https://hub.example/api/relay-v2/private-r2/uploads/intent%2F1/scope/space%3Aspace-1",
  );
  assert.equal(fetchCall.init.headers.authorization, "Bearer resolved");
  assert.equal(fetchCall.init.headers["content-type"], "image/png");
  assert.equal(fetchCall.init.headers["x-xmatrix-content-sha256"], "a".repeat(64));
});
