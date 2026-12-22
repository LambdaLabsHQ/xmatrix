"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { patchGlobals } = require("./test-fixtures.cjs");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { handleWorkerApiRequest } = require("../../worker/api-router.mjs");
const { parseLoopbackAppCallback } = require("../../worker/api/app-sign-in-handoff.mjs");
const {
  DownloadRecommendation,
  PostDownloadSignInLink,
  isDesktopInstallerHref,
} = require("../components/landing/download-recommendation.tsx");
const {
  SIGNUP_SOURCE_BROADCAST_CHANNEL,
  __resetSignupSourceForTests,
  carrySignupSourceAcrossOwnLinks,
  currentSignupSource,
  waitForOpenTabSignupSource,
} = require("./signup-source.ts");
const {
  __resetSignupSourceSendForTests,
  sendSignupSource,
} = require("./signup-source-send.ts");
const { sitePagesCopy } = require("./site-pages-copy.ts");

function createFakeBroadcastChannelClass() {
  const peers = new Map();
  return class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.closed = false;
      this.onmessage = null;
      if (!peers.has(name)) peers.set(name, new Set());
      peers.get(name).add(this);
    }
    postMessage(data) {
      if (this.closed) return;
      const group = peers.get(this.name);
      if (!group) return;
      for (const peer of [...group]) {
        if (peer === this || peer.closed) continue;
        queueMicrotask(() => {
          if (!peer.closed && typeof peer.onmessage === "function") {
            peer.onmessage({ data });
          }
        });
      }
    }
    close() {
      this.closed = true;
      peers.get(this.name)?.delete(this);
    }
  };
}

test("signup-source BroadcastChannel relays explicit visit attribution purely in memory across same-origin tabs", async (t) => {
  const FakeBC = createFakeBroadcastChannelClass();
  const landingPeer = new FakeBC(SIGNUP_SOURCE_BROADCAST_CHANNEL);
  const expected = {
    host: "t.co",
    ref: "x",
    utmSource: "x",
    utmMedium: "paid_social",
    utmCampaign: "attention_30s",
    utmContent: "hq_video",
    paidClick: "x",
  };
  landingPeer.onmessage = (event) => {
    if (event.data?.type === "request") {
      landingPeer.postMessage({ type: "source", source: expected });
    }
  };

  const restore = patchGlobals({
    BroadcastChannel: FakeBC,
    window: { location: new URL("https://xmatrix.page/login") },
    document: {
      referrer: "",
      addEventListener() {},
    },
  });
  t.after(() => {
    landingPeer.close();
    __resetSignupSourceForTests();
    restore();
  });
  __resetSignupSourceForTests();

  const resolved = await waitForOpenTabSignupSource(100);
  assert.deepEqual(resolved, expected);
  assert.deepEqual(currentSignupSource(), expected);
});

test("signup-source BroadcastChannel ignores invalid payloads and keeps an explicit source on the current tab", async (t) => {
  const FakeBC = createFakeBroadcastChannelClass();
  const noisyPeer = new FakeBC(SIGNUP_SOURCE_BROADCAST_CHANNEL);
  noisyPeer.onmessage = (event) => {
    if (event.data?.type === "request") {
      noisyPeer.postMessage({ type: "source", source: { host: "" } });
    }
  };

  const restore = patchGlobals({
    BroadcastChannel: FakeBC,
    window: { location: new URL("https://xmatrix.page/?ref=hn&utm_campaign=launch") },
    document: {
      referrer: "https://news.ycombinator.com/item?id=1",
      addEventListener() {},
    },
  });
  t.after(() => {
    noisyPeer.close();
    __resetSignupSourceForTests();
    restore();
  });
  __resetSignupSourceForTests();

  carrySignupSourceAcrossOwnLinks();
  const resolved = await waitForOpenTabSignupSource(30);
  assert.equal(resolved?.host, "news.ycombinator.com");
  assert.equal(resolved?.ref, "hn");
  assert.equal(resolved?.utmCampaign, "launch");
});

test("sendSignupSource waits briefly for an open landing tab over BroadcastChannel before posting direct", async (t) => {
  const FakeBC = createFakeBroadcastChannelClass();
  const landingPeer = new FakeBC(SIGNUP_SOURCE_BROADCAST_CHANNEL);
  const posted = [];
  landingPeer.onmessage = (event) => {
    if (event.data?.type === "request") {
      landingPeer.postMessage({
        type: "source",
        source: { host: "x.com", ref: "x", utmCampaign: "attention_30s", paidClick: "x" },
      });
    }
  };

  const restore = patchGlobals({
    BroadcastChannel: FakeBC,
    window: { location: new URL("https://xmatrix.page/app") },
    document: { referrer: "" },
    fetch: async (input, init) => {
      posted.push({ url: typeof input === "string" ? input : input.url, body: JSON.parse(String(init?.body ?? "null")) });
      return Response.json({ recorded: true }, { status: 200 });
    },
  });
  t.after(() => {
    landingPeer.close();
    __resetSignupSourceForTests();
    __resetSignupSourceSendForTests();
    restore();
  });
  __resetSignupSourceForTests();
  __resetSignupSourceSendForTests();

  sendSignupSource("token-123", { newAccount: true });
  await new Promise((resolve) => setTimeout(resolve, 30));

  assert.equal(posted.length, 1);
  assert.equal(posted[0].url, "/api/xmatrix/me/signup-source");
  assert.equal(posted[0].body.host, "x.com");
  assert.equal(posted[0].body.ref, "x");
  assert.equal(posted[0].body.utmCampaign, "attention_30s");
  assert.equal(posted[0].body.paidClick, "x");
});

test("post-download sign-in prompt copy, desktop installer detection, and signup-source handoff link", (t) => {
  assert.equal(isDesktopInstallerHref("/api/desktop/releases/stable/latest-arm64.dmg"), true);
  assert.equal(isDesktopInstallerHref("/api/desktop/releases/stable/latest-x64.exe"), true);
  assert.equal(isDesktopInstallerHref("https://apps.apple.com/app/id1"), false);
  assert.equal(isDesktopInstallerHref("/download"), false);

  assert.equal(sitePagesCopy.zh.download.signInToConnectComputer, "登录 xMatrix，以准备好连接电脑");
  assert.equal(sitePagesCopy.zh.download.signInToXMatrix, "登录 xMatrix");

  const restore = patchGlobals({
    window: { location: new URL("https://xmatrix.page/zh?ref=x&utm_campaign=attention_30s&twclid=click1") },
    document: { referrer: "https://t.co/abc" },
  });
  t.after(() => {
    __resetSignupSourceForTests();
    restore();
  });
  __resetSignupSourceForTests();

  const html = renderToStaticMarkup(createElement(PostDownloadSignInLink, {
    prompt: sitePagesCopy.zh.download.signInToConnectComputer,
    buttonLabel: sitePagesCopy.zh.download.signInToXMatrix,
  }));
  assert.match(html, /登录 xMatrix，以准备好连接电脑/u);
  assert.match(html, /登录 xMatrix<\/span>/u);
  assert.match(html, /href="(?:https:\/\/xmatrix\.page)?\/login\?[^"]*ref=x[^"]*utm_campaign=attention_30s[^"]*xm_paid=x"/u);

  const hidden = renderToStaticMarkup(createElement(DownloadRecommendation, { locale: "zh", downloadStarted: false }));
  assert.doesNotMatch(hidden, /data-testid="post-download-sign-in"/u);

  const visible = renderToStaticMarkup(createElement(DownloadRecommendation, { locale: "zh", downloadStarted: true }));
  assert.match(visible, /data-testid="post-download-sign-in"/u);
  assert.match(visible, /登录 xMatrix，以准备好连接电脑/u);
});

test("/api/xmatrix/app-sign-in-handoff strictly validates loopback callbacks and serves memory-only BroadcastChannel bridge", async () => {
  const validCallback = "http://127.0.0.1:53682/callback?code=abc123&state=xyz&new_account=1";
  assert.equal(parseLoopbackAppCallback(validCallback), validCallback);
  for (const bad of [
    "",
    "https://evil.example/callback?code=1",
    "http://localhost:53682/callback?code=1",
    "https://127.0.0.1:53682/callback?code=1",
    "http://127.0.0.1:53682/other?code=1",
    "http://user:pass@127.0.0.1:53682/callback?code=1",
    "http://127.0.0.1/callback?code=1",
  ]) {
    assert.equal(parseLoopbackAppCallback(bad), null, `should reject ${bad}`);
  }

  const okUrl = new URL(`https://xmatrix.page/api/xmatrix/app-sign-in-handoff?next=${encodeURIComponent(validCallback)}`);
  const okRes = await handleWorkerApiRequest(new Request(okUrl, { method: "GET" }), okUrl);
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get("cache-control"), "no-store");
  assert.equal(okRes.headers.get("x-robots-tag"), "noindex, nofollow");
  const body = await okRes.text();
  assert.match(body, /BroadcastChannel\("xmatrix:signup-source"\)/u);
  assert.match(body, /\/api\/xmatrix\/browser-auth\/get-session/u);
  assert.match(body, /\/api\/xmatrix\/me\/signup-source/u);
  assert.match(body, /http:\/\/127\.0\.0\.1:53682\/callback\?code=abc123&amp;state=xyz&amp;new_account=1/u);

  const badUrl = new URL("https://xmatrix.page/api/xmatrix/app-sign-in-handoff?next=https%3A%2F%2Fevil.example%2Fcallback");
  const badRes = await handleWorkerApiRequest(new Request(badUrl, { method: "GET" }), badUrl);
  assert.equal(badRes.status, 400);

  const postRes = await handleWorkerApiRequest(new Request(okUrl, { method: "POST" }), okUrl);
  assert.equal(postRes.status, 405);
});
