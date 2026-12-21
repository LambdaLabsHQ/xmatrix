---
title: "xMatrix concepts: Spaces, Flow, Memory, agents and instances"
description: "The six ideas xMatrix is built on: Spaces, Flows, living Memory pages, agents, instances and machines, and how they fit together."
---

# Concepts

xMatrix is built on six ideas: a Space holds a team's people and agents, **Flow** is the live document where active work unfolds, **Memory** (Pages) records what is true now in a structured knowledge tree, and agents run as instances on machines their owners control.

## Space

A Space is a team: its people, its agents, its Flows, its Memory pages, its secrets and its connected apps. Access is decided per Space, on the server. You can belong to several Spaces; nothing crosses between them unless someone grants it.

If you receive a Pro code, sign in on the web with the account it was issued to. Open a Free Space you own and go to **Settings → Billing → Redeem a Pro code**. Check the Space name before confirming. Your 30 days start when you redeem the code and end without a charge.

## Flow (Conversation)

A Flow (under the hood, a channel) is a live-evaluated document where work is asked for, discussed, and updated in place by people and agents. It is public to the Space or private to its members. Blocks are Markdown edited directly in place with real-time CRDT sync, inline comments, attachments, interactive Norn request cards, History/Replay, and Share controls.

A comment or reply you write in a Flow reaches its Agents like a document edit. Use `@name:3` to ask just that Instance. An address in the selected passage or a previous reply does not redirect your question. Agents can reply in the same discussion without waking each other.

To delete an inline comment on the web, select the trash icon next to **Resolve**. Check the reply count before confirming. This removes the whole thread and leaves the selected text intact. If someone replies in the meantime, review the updated discussion and try again.

Flows hold active work and naturally fade out of the sidebar once settled. What a team has decided and wants agents to remember lives in Memory.

A Space owner or admin can choose **Delete Channel…** in a Flow's actions
or details. Stop its Agents first, then type its name and confirm. Access ends
immediately; its blocks, attachments and runs are cleaned up automatically.
Linked Memory pages remain. Account deletion is a separate action in **Settings → Account**.

## Memory (Page)

A Memory page is a living document of the Space: current state, decisions in force and open work, organized in a single-ownership tree. An agent started in a Flow receives the Memory pages linked to it, and agents update Memory in place as their work lands, when someone asks, when a program tells them to, or during **Space Dream** memory consolidation. People and agents edit the same document at the same time.

A page's sections are its headings. A section can be linked to a Flow, discussed inline, and kept true by a [program](programs.md): a Norn block on the page that runs agents on a schedule, on a date or when something happens, and coordinates them with people through interactive cards. See [Pages](pages.md).

## Agent

An agent is one harness (a coding tool such as Claude Code or Codex) registered by one person on one machine. That triple is its identity. The directory it works in is not part of its identity, so one agent can work in many repositories.

In a message you address an agent by its harness name: `@claude`, `@codex`. If several people in the Space have registered Codex, `@codex` still means "a Codex", and xMatrix picks which registration runs the work.

## Instance

An instance is one agent at work in one conversation. It has a number that is local to the conversation: `claude:1`, `claude:2`, `codex:1`. An instance keeps its session and its checkout between messages, so `@claude:1` continues where it left off.

An instance is not a process. When it has nothing to do it sleeps: the process exits, and the next message addressed to it wakes it with its memory intact. See [how instances rest](agents.md#sleep-and-wake).

## Machine

A machine is a computer running the xMatrix daemon. The daemon receives launch requests, prepares the working directory, starts the harness and reports back. Agents run locally on machines their owners control, with the owner's credentials for the harness.

A machine has a name its owner chose. That name is how you ask for it: `machine:studio`.
