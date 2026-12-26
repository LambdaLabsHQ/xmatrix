import { CLIENT_COMPATIBILITY_POLICY, minimumClientVersionFor } from "@xmatrix/protocol";

const SIGNUP_SOURCE_BROADCAST_CHANNEL = "xmatrix:signup-source";

function escapeHtmlAttr(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("\"", "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Validates that `raw` is strictly a Desktop App RFC 8252 loopback callback
 * (`http://127.0.0.1:<port>/callback?...`) so this endpoint can never act as an
 * open redirect.
 */
export function parseLoopbackAppCallback(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" || parsed.hostname !== "127.0.0.1") return null;
  if (parsed.username || parsed.password || parsed.pathname !== "/callback") return null;
  const port = Number(parsed.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return parsed.toString();
}

/**
 * Same-origin memory-only attribution handoff for a newly created Desktop App
 * account completing OAuth in the system browser. Queries any still-open
 * `xmatrix.page` landing tab via BroadcastChannel (zero cookies / zero storage),
 * forwards the source once with the newly issued browser session, then
 * immediately completes the loopback redirect back to the Desktop App.
 */
export function handleAppSignInHandoffRoute(request, url, env = {}) {
  if (request.method.toUpperCase() !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const next = parseLoopbackAppCallback(url.searchParams.get("next"));
  if (!next) {
    return new Response("Invalid callback URL", {
      status: 400,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow",
      },
    });
  }
  const safeAttr = escapeHtmlAttr(next);
  const safeJson = JSON.stringify(next).replaceAll("<", "\\u003c");
  const channelJson = JSON.stringify(SIGNUP_SOURCE_BROADCAST_CHANNEL);
  const releaseVersion = typeof env?.XMATRIX_RELEASE_VERSION === "string" && env.XMATRIX_RELEASE_VERSION.trim()
    ? env.XMATRIX_RELEASE_VERSION.trim()
    : minimumClientVersionFor({ component: "app", version: "0.0.0" });
  const compatJson = JSON.stringify({
    component: "app",
    version: releaseVersion,
    protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
  }).replaceAll("<", "\\u003c");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<meta name="robots" content="noindex,nofollow"><title>Returning to xMatrix…</title>`
    + `<noscript><meta http-equiv="refresh" content="0;url=${safeAttr}"></noscript>`
    + `</head><body style="font-family:system-ui,sans-serif;background:#f5efe5;color:#2a1c10;padding:40px 24px;max-width:28rem;margin:auto">`
    + `<p>Returning to xMatrix…</p><p><a href="${safeAttr}">Continue to xMatrix</a></p>`
    + `<script>(function(){var next=${safeJson};var compat=${compatJson};var done=false;function go(){if(done)return;done=true;window.location.replace(next);}`
    + `if(typeof BroadcastChannel!=="function"){go();return;}`
    + `var ch;try{ch=new BroadcastChannel(${channelJson});}catch(_e){go();return;}`
    + `var timer=setTimeout(function(){try{ch.close();}catch(_e){}go();},120);`
    + `ch.onmessage=function(ev){var d=ev&&ev.data;if(!d||d.type!=="source"||!d.source||typeof d.source.host!=="string")return;`
    + `clearTimeout(timer);try{ch.close();}catch(_e){}`
    + `var cap=setTimeout(go,500);`
    + `Promise.all([`
    + `fetch("/api/xmatrix/browser-auth/get-session",{credentials:"include",cache:"no-store"}),`
    + `fetch("/api/client-compatibility",{method:"POST",credentials:"include",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify(compat)})`
    + `]).then(function(res){var r=res[0],c=res[1];var jwt=r&&r.headers&&r.headers.get("set-auth-jwt");if(!jwt||!c||!c.ok)return;`
    + `return fetch("/api/xmatrix/me/signup-source",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+jwt},body:JSON.stringify(d.source),keepalive:true});})`
    + `.catch(function(){}).finally(function(){clearTimeout(cap);go();});};`
    + `try{ch.postMessage({type:"request"});}catch(_e){clearTimeout(timer);try{ch.close();}catch(_e2){}go();}`
    + `})();</script></body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
