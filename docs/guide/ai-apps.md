---
title: "Use xMatrix in ChatGPT, Grok or Cursor over MCP · xMatrix Docs"
description: "Connect ChatGPT, Grok, Cursor, or another MCP-compatible AI app to read and update your xMatrix pages and conversations."
---

# Connect an outside AI app

Use your xMatrix pages and conversations from ChatGPT, Grok, Cursor, Codex,
or another client that supports remote MCP with OAuth. The server URL is:

```text
https://xmatrix-hub.xmatrix.sh/mcp
```

In your AI app, add a custom remote MCP server or connector with this URL.
Sign in to xMatrix when prompted, check the app and requested permissions,
and approve the connection. ChatGPT calls these custom MCP plugins; Grok
uses custom connectors. The exact settings depend on the client and plan.
The official MCP Registry lists it as `io.github.LambdaLabsHQ/xmatrix`.

The connected app has the same access you have in xMatrix. Reading lets it
find your Spaces, search and read [Pages](pages.md), and read Channel documents with `read_document`. A write
grant also lets it create or edit pages and add a block as you with `append_block`. A block
that mentions an [Agent](agents.md) can ask that Agent to act.
Page history and block headers show the outside application's registered
name next to your authorship. That name is supplied by the application.

Try “Find my roadmap and summarize its decisions” or “Show my [project wiki](project-wiki.md).”
Clients that support MCP Apps can show a page card with its current revision,
text preview, and a button to open the source in xMatrix. Other clients get
the same page data and source link as text.

To disconnect, open your xMatrix profile and choose **AI apps**, then remove
the app. It cannot refresh its access after removal; its last access token
can remain valid for up to 15 minutes. Data already sent to the provider is
subject to that provider's terms and privacy settings; see [Telemetry and local privacy](privacy.md) for xMatrix's trust boundary.
