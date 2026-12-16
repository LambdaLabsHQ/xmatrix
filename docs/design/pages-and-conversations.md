# Pages and Conversations

Status: implemented (2026-09-27). Owner: Yiming Hu. Distilled from the
`频道治理` discussion in the x-matrix Space. Companion documents:

- [`pages-and-conversations-migration.md`](pages-and-conversations-migration.md):
  migration surface and build plan.
- [`pages-live-document.md`](pages-live-document.md): the editor, awareness
  for people and Agents, anchored discussions, and what attaches to a page.

xMatrix splits one overloaded object, the Channel, into two things that each do
one job:

- **Pages** are how the organization is read. A page is part of a hierarchy of
  collaboratively edited markdown documents that always describe the current
  state: what exists, what is true, what is in progress, and who is on it.
- **Conversations** are how work gets done. A conversation is a linear chat
  among humans and Agents. Anyone can start one at any time, and there can be
  any number of them.

The two are linked live in both directions. Reading a page shows who is working
on each part of it right now, and a conversation shows which parts of which
pages it touches. Agents keep pages current as a side effect of doing the work,
the way contributors keep an open-source project's code and docs consistent:
the structure is the code, and the documents are the memory.

## 1. Why

### 1.1 What we see

The production x-matrix Space on 2026-09-26:

- **Too many channels, and most are conversations.**
  - 1,237 Channels, of which 511 are archived.
  - Tree depth: 37 Channels at depth 1, 91 at depth 2, 952 at depth 3, and
    157 at depths 4–6.
  - About 130 of the nodes are real organization, meaning projects and areas a
    human created. The other ~1,100 are threads: conversations that became tree
    nodes.
- **Aggregation channels overflow.**
  - `bugs` has 566 direct children and 2,414 root messages.
  - Children are named from truncated message bodies. There are six Channels
    named `attachment`, plus `· 2019`-style suffixes.
  - Depth 4–6 is threads inside threads, for example
    `maintaince › <an announcement body> › <an approval card>`.
- **Agents work in the root of aggregation channels.** At 19:36 UTC the Focus
  delegate posted an `@auto` summon as a new root message in `bugs`. The
  summoned Agent claimed the work in the root and posted its progress there.

### 1.2 Root causes

1. **One object plays two roles.** A thread is a child Channel, so "a place"
   and "a piece of work" are the same thing. Every piece of work becomes a
   sidebar node, and the shape of the tree records chat history instead of the
   organization.
2. **The platform never decides where work happens.** The launch path
   (`registration-launch-*`, `product-agent-mention*`) has no concept of a
   thread. The only guidance is one soft bootstrap line, and working in place
   is the path of least resistance.
3. **Our own coordinator summons in the root.** The Focus `open-loops` section
   tells the delegate to advance a goal with "one message in the project root
   Channel that summons an Agent".
4. **State is never recorded, so it has to be inferred.** Whether a piece of
   work is done is scattered across messages, archive state, `archiveReason`
   and memory. Most of the Focus prompt reverse-engineers state from chat,
   because there is no authoritative state to read.
5. **Organizing is everyone's side effect and nobody's job.** Anyone can grow
   the tree, and nobody prunes it. The product then adds views (tree, list,
   focus), Archive, and Overview to cope with the result.

## 2. Principles

1. **Reading and doing are different surfaces.** The organization is for
   reading, and conversation is for execution.
2. **Pages describe the present, briefly.** A page holds its current state and
   a concise document, rewritten in place. History lives in conversations and
   revisions, never in the page body.
3. **Conversations are cheap and linear.** They are never nested, and nobody
   has to close, file, archive or distill them. An idle conversation sinks.
4. **Structure is deliberate.** Humans and Agents add, move and remove pages
   on purpose, within the owner's page access. A conversation never creates
   structure as a side effect. The Web page header offers Delete to editors,
   with a confirmation explaining permanent history deletion and automation
   shutdown. Child pages must be moved or deleted first; linked conversations
   remain. The server rechecks access and children when deleting.
5. **Every piece of knowledge has exactly one home.** Knowledge that changes
   with code lives in that code's repository. Knowledge about the organization
   around the code lives in pages (§3.5).
6. **Agents are visible collaborators.** Agents edit through the same real-time
   co-editing humans use, with their own cursor, name and attribution.
7. **One authority per fact.** Page content has one authority, the page
   revision store. Links have one authority, the link record. Presence is
   derived from live state and never stored (guardrails 1, 5, 6).
8. **Language decides, not syntax.** Jev judges which pages a conversation
   belongs to from meaning, not from tags, prefixes or channel types.

## 3. Concepts

### 3.1 Page

- A page is a node in the Space's page hierarchy, for example
  `Company › xMatrix › Relay › Storage`. The hierarchy has the shape of a file
  tree: every page is a markdown document, and headings define its blocks.
- By convention a page opens with **Status**, one or two lines saying what is
  true now, what is in progress and what is blocked. The document proper
  follows: goals, decisions in force, how things work, and open questions.
- Metadata:
  - title, read from the document itself: its first top-level heading
    (`pages-live-document.md` §4.1), never stored beside it;
  - parent and position;
  - permissions (§7);
  - attached configuration: launch targets,
    connector subscriptions and Automations (`pages-live-document.md` §6).
- Pages replace Channel memory, `MEMORY.md`, goals and `PROJECTS.md`. A project
  is simply a page whose document states goals.

### 3.2 Conversation

- A linear message stream whose participants are humans and Agent Instances.
- Keeps everything today's Channel messages have: mentions and summons,
  attachments, reactions, in-place block editing and placement (`Write here` /
  `after:` / `under:`, replacing quote-replies) and the invocation status chip.
- Has no parent, no children, no archive state and no view modes. Its only
  organizing property is its links to pages.
- Its title is generated from its content and kept current.
- Anyone starts one from anywhere: the conversation list, a page block
  ("Discuss"), a mention, an Automation or Focus.
- **Pictures within a message** name the message's attachments by position
  (`![name](attachment:1)`). The final rendered Markdown tree records the files
  it actually draws; remaining attachments stay beneath the message. Code,
  quoted passages shown as text, collapsed-away content, plain-text fallback
  and system cards cannot consume a file they do not render. Markdown image
  references use the same image nodes and do not duplicate the fallback tile.
  Draft picture controls, file removal and the send transform inventory actual image nodes
  from the shared GFM tree, restricted to the composer's whole-line picture
  syntax. Attachment-looking lines in code or HTML remain literal source;
  sending never resolves or removes those examples as uploads.
- **"Discuss" on a selected page passage** starts a
  new conversation named by what its first message says, as New conversation
  is, and by the passage only until something is written. Its first message opens with the
  passage and a link back to where it came from, so every Agent in
  it reads that context; a mention inside the passage stays plain text, and
  previews show what was written after it. People see the passage once: it is
  linked to the page passage, which is its anchor (marked in the
  text, and the head of its margin thread), so neither its composer nor its
  first message in that thread shows it again, while the conversation opened
  anywhere else (Conversations, docked beside the page) shows its first
  message whole. Channel messages no longer offer quote/citation or "Discuss in
  new channel" selection popups; in-place live-doc editing and block placement
  (`Write here` / `after:` / `under:`) supersede quoting.

### 3.3 Link

A link is the one durable record that a conversation relates to a page, a block
of a page, or a section of a mounted repository document. Links are created
automatically:

| Source | Behavior |
|---|---|
| Jev at conversation start | Attaches the most relevant pages or blocks; when unsure, the nearest common ancestor |
| An Agent reads or edits a block | The block is linked, and the edit is attributed to that Instance and conversation |
| A pasted page or block reference | Renders as a live card and becomes a link |
| A human drags or removes a link | Manual correction, always allowed |

Jev is put every page the author can read, each as its path in the tree and the
one line saying how it stands. A Space whose pages do not fit one question is
asked in batches, each naming its best page, and a last question chooses among
those; past six batches the pages changed longest ago go unasked.

A new Run of a conversation is given its linked pages whole, except a page that
was only read there: one Run looking a page up is not the conversation working
on it, so later Runs get that page as a line (its name, how it stands, the read
that fetches it) and read it when they need it. A page becomes one the
conversation works on when it is linked, referenced or edited there.

A page is read a level at a time: the tree with each page's one line, a search
that names the section holding the words, a page's outline (headings with their
sizes), one section, the whole page. A part of a page is never written back as
the page: a section goes back through an edit that names it, which the Hub
applies to the revision it was read from and then merges like any other edit.
What reaches a Run without its asking (the launch context) is still whole pages
or a line naming one, never a cut page.

Unlinking a page from a conversation (a bookmark's **Unlink from this
conversation**, or `xmatrix page unlink <page-id>`) removes every link between
them, stops co-writing between them, and records the unlink in
`data.page_unlinks`. The page then no longer reaches the conversation: new Runs
there do not get it as launch context, it leaves the header cards, and typing on
it does not wake the conversation's Agent. Reading, editing or mentioning the
page from that conversation afterwards does not link it again; only an explicit
link (`xmatrix page link`, a human's link, an attachment) does, and it clears
the unlink. Whoever may read the page and post in the conversation may unlink.

A conversation inherits context from its linked pages and their ancestors. This
replaces today's inheritance through ancestor Channels.

### 3.4 Presence

Presence answers "who is on this block right now". It is derived and never
stored. It combines:

- people and Agents with the page open, and where their cursors are;
- Agents currently reading or editing the block, from editor awareness;
- Agents whose live Run is in a conversation linked to the block, with their
  invocation state (Working, Waiting, Needs input).

### 3.5 Two homes for knowledge

| Knowledge | Home | Why |
|---|---|---|
| Architecture, APIs, how it works, runbooks, `AGENTS.md`, implementation-bound decisions | The product repository | It must match the code at every commit and is reviewed in the same PR as the code |
| Goals, status, who is on what, roadmap, cross-project decisions, customers, marketing, finance, people | Pages | It does not change with any commit and often spans several repositories or none |

The test: **if the text should change in the same pull request as the code,
it belongs in the repository.**

- **Link or embed repository files, never copy or mount them.** A page that
  needs a repository document links to it on GitHub, or embeds that one file
  so it reads in place (pages-live-document.md §6.5); the embed is read
  through from GitHub when the page is opened. Repositories do not share one
  layout for their docs, so xMatrix assumes none, and the page store never
  holds a copy. (Mounting a repository's `docs/` directory into the page tree
  was built and removed: it assumed that layout and only re-showed what
  GitHub already shows.)
- **Projects without repositories** lose nothing. Teams that do not use git
  only have pages.

## 4. Product experience

### 4.1 Navigation rail

1. **Memory** lists pages in Recent or Tree view. A document's breadcrumbs,
   Recent path, tree row and move destinations follow the same visible parent
   links. A readable page whose parent is hidden appears at the top level.
   Opening a page in Tree expands its ancestors and scrolls its row into view.
   *Show in tree* also does this from Recent or after a manual collapse. On a
   phone it returns to the list. Other branches keep their disclosure state.

   *Move to…* searches editable destinations by path, including pages with
   no children. The current parent and moving subtree are excluded. Space
   owners and admins can also choose the top level. A confirmed move reveals
   the page in its new location. The Hub checks access and ancestry on write.

   A row that can be edited is dragged with the mouse and dropped on another
   row. The lower half places it immediately after that page, as the same kind
   of sibling; the upper half places it immediately before. The page store
   keeps that order. A touch still scrolls the list and long-presses a row.
   A page row's summary or latest discussion reply renders inline bold,
   italic, code, and strikethrough using the conversation preview renderer.
   It stays on one line with an ellipsis; links and images show their labels,
   and author and activity names remain plain text.
   A summary describes the page's current state only when its revision equals
   the page's head. Otherwise the row shows who is reading, or when the page
   was edited; editing and discussion activity still take precedence. Summary
   executions read through the ordinary page authority as the selected
   Machine's owner, so restricted pages and inherited restrictions apply
   before any text is sent to that Machine.
   Summary startup retries a transient PostgreSQL failure once per preparation
   or command issue. Preparation rechecks page access; command replay keeps the
   same request and payload so an uncertain commit cannot start a second task.
   Concurrent startup callbacks share their pending dispatch. Exhausted retries
   still report an error; failed harness executions wait for a new page revision.
   Conversation page bookmarks and page-reference hover previews share these
   inline marks. Extracting a status line removes block markers while keeping
   leading emphasis delimiters intact.
2. **Conversations.** A flat list ordered by latest activity, with search and
   unread state. Each row shows the generated title, participants, live
   invocation state and the pages the conversation touches.
3. **Tools.** Machines, Schedules, Agents, App, Team, Settings and Platform
   admin, in that order. Each reads like conversations and pages: its list in
   the panel's list column, the item chosen from it on the paper beside it
   (a domain query field names it: `connector`, `agent`, `machine`, `schedule`, `section` or `space`), pushed over the list on a phone. Schedules lists a
   Space's Automations page by page and makes none; This Machine is the first
   row of Machines on the desktop app; Settings, Platform admin and Team list
   their sections. (Discover and Role Studio left Agents with the retired
   Agent Role.)

**Removed:**

- Overview. Its "what needs attention" role moves to the root page, and its
  management event stream moves to Agents.
- The Channels tree, list and focus views.
- The Archive category.

### 4.2 Reading a page

- **Live co-editing.** The document is edited live by everyone and every Agent
  with access, and it feels like Google Docs: colored cursors, names,
  selections and live typing.
- **Presence on each heading.** The avatars of who is on each section, and
  why. For example: "claude:2 · Working · in *Fix attachment 403*". Clicking
  one opens that conversation beside the page.
- **Conversations beside what they are about.** The live conversations linked
  to the page sit in its margin next to their passage or section, and one
  opens there in its card's place, as a comment thread does in Google Docs,
  so reading or joining one never leaves the page
  (`pages-live-document.md` §4.4).
- **Section footer.** Shows "Last updated by *X* in *conversation Y*, 2 h ago",
  and counts the section's conversations that have gone quiet.
- **Root page.** Carries **Needs attention**, which Focus maintains (§6.3).
- **"Discuss" on any block** starts a conversation that is already linked to
  that block and opens it beside the page.

### 4.3 In a conversation

- **Header cards.** Linked pages and blocks appear as live cards showing the
  title, the current Status line and the last update. The cards change when the
  page does.
- **Inline references.** A message refers to a page as `page:<page-id>`,
  to one of its sections as `page:<page-id>#<heading-slug>`, and to a channel
  as `channel:<channel-id>`. Each renders as a chip with the current title,
  section or channel name, and opens its target; a section reference scrolls
  the page to that section. The id is the reference, so renames never break
  old messages. A reference grants nothing: a channel the reader cannot see
  renders as "private channel", and a page they cannot read does not load.
  A page reference also links the page to the conversation.
  Section IDs preserve the shared Markdown parser's heading slugs, including
  leading hyphens or underscores (for example, `🚀 Launch` is `-launch`). Page
  commits, reads and discussion links accept those IDs with the same 200-character
  bound; whitespace, URL delimiters and other non-slug characters are refused.
  Compact previews (conversation rows, page margin cards and hover previews)
  resolve references against the reader's current Space catalog, rendering
  plain titles inside the surrounding clickable surface. Unavailable references,
  missing context and truncated preview locators use generic Page/Channel labels,
  never an ID fallback. Message chips without a readable section heading say Section.
  Web lint rejects direct Page IDs in visible JSX text/labels and DOM text writes,
  including local aliases and string formatting. This bounded static check does
  not prove arbitrary message contents safe; the shared preview/reference
  renderers own those dynamic strings. IDs remain in routing, data attributes,
  editor source and Agent/CLI instructions.
- **Typing references.** In the composer, `#` lists the Space's channels and
  `[[` (or `【【` from a Chinese input method) lists its pages;
  `[[page#section` lists that page's sections. The draft shows `#name` or
  `[[Title]]`, and the message is sent with the id tokens above. `#` followed
  by a digit stays text, so `#3484` remains a pull-request number. Editing a
  picked name drops the pick and sends the text as written.
- **Edit cards.** An Agent's message carries a card for each page its
  Instance changed from that conversation since its previous message there,
  as a tool call carries its result. It is not a chat message of its own. The
  card names the page (and the section when all changes are in one), counts
  the changed lines, and shows up to three of them as History marks what a
  version changed: a margin bar, new words underlined, words taken
  out struck through, a whole new or removed line labelled. No code diff, no
  markdown syntax. Opening the card opens the page as it is now at the first
  change, with a back control that returns to the message; the card itself
  unfolds to every change, and the page's History has them in place. The
  Hub answers the cards for the Agent
  messages a reader has on screen (`POST /api/channels/:id/page-edits/query`),
  from revision authorship and the conversation the revision names; only
  pages the reader can open are named.
- **Summons.** Invocation status works as it does today.

### 4.4 Watching Agents collaborate

When two Agents work on the same page, you see two cursors moving through the
document. Each cursor is labeled with the Agent and its conversation. A human
can type alongside them, and nothing is overwritten.

## 5. Documents: storage and collaboration

### 5.1 Authority

- **PostgreSQL is the page store and the single authority.** It holds:
  - the page tree: nodes, parents, order and permissions;
  - an immutable, linear revision history per page. Each revision is the full
    markdown plus its authors, source conversations and time;
  - the link records.
- **Attachments and large embedded content live in R2.**
- **Every page gets a linear history, not a DAG.** Concurrent editing is
  merged live in the editing session (§5.2), so the durable record never needs
  branches or merges.
- **Revisions provide history, blame, diff and restore.**
- **Deletion is a bounded, audited purge.** A secret written into a page by
  mistake, or a user's deletion request, is removed from the store and its
  revisions without rewriting anyone else's history (guardrails 2, 3).

### 5.2 Live editing session

- **Each page has one Durable Object** that hosts its live session, following
  the one-object-per-entity rule in `docs/architecture/entity-coordinators.md`.
  The object:
  - authorizes every connection from current page permissions and the caller's
    stable identity (a human session or an Agent Run principal);
  - relays edits and awareness (cursors, selection, presence);
  - commits the merged document as a new revision when the session goes idle.
    That revision is attributed to every participant.
- **The engine is Yjs in Web and native clients**, with a ProseMirror editor
  over a markdown-lossless schema (`pages-live-document.md` §4.1). yrs, the official Rust implementation
  of the same protocol, is used where the CLI, runtime or daemon joins a live
  session. The repository has no CRDT or editor dependency today.
- **CRDT state is session state, not authority.** A new session loads the
  latest revision. Offline and weak-network edits merge when the client
  reconnects.

### 5.3 Agents as editors

- **Reading.** Agents read pages as markdown through `xmatrix page read`, with
  block ids. Files remain the Agent's native medium.
- **Writing.** `xmatrix page edit` submits a whole-document edit against the
  revision the Agent read. The page's live session is the only writer of
  page content. It three-way merges the edit with the current text, including
  edits that humans have not committed yet, saves the result as a revision
  (which authorizes it), and only then applies it to the live text as minimal
  operations in one transaction, under the Agent's cursor. If the edit overlaps a newer change, it
  is refused with the current text, and the Agent merges and retries. This is
  a freshness gate, not a lock.
- **Cursor.** Agent awareness carries the Agent's display name, color, Instance
  and conversation. Reading moves the cursor, and writing streams block by
  block.
- **Suggest mode.** A page can be set so that Agent edits appear as proposed
  changes for a human to accept. By default Agents edit directly.

### 5.4 Git as an access protocol

For each user, the Hub exposes the page store as a git remote whose content is
only the pages that user can read. Commits are derived deterministically from
revisions.

- **Git users** can clone, pull, edit in an IDE and push. A push is an ordinary
  authorized edit request: it is checked, attributed and committed as revisions.
- **People with different permissions clone different views**, so nothing
  leaks through history.
- **Teams that do not use git never see it.**
- **Mounted repository documents stay in their real repositories** and do not
  pass through this interface.

`git clone https://<hub>/git/<space>.git`, with an xMatrix token as the
password, gives the reader a repository of the pages they can read now. Each
commit is one page revision, authored by whoever wrote it, with
`xMatrix-Page`, `xMatrix-Revision` and `xMatrix-Conversation` trailers, so the
same reader always gets the same commit ids.

The repository is an [Open Knowledge Format](https://github.com/GoogleCloudPlatform/knowledge-catalog/tree/main/okf)
v0.2 bundle, so any OKF tool reads a Space's pages as they are:

- **Every page is a concept, `<title>.md`.** A page with pages below it also
  has a directory `<title>/` holding them. Its frontmatter, which xMatrix
  writes, carries `type: xMatrix Page`, `title`, a one-line `description`
  from the text, the page's link as `resource`, `generated` (the latest
  revision's author as `human:<id>` or `<agent>/xmatrix`, and its time), and
  `xmatrix_page`/`xmatrix_revision`.
- **`page:<id>` references are bundle links** (`[page:<id>](/company/relay.md)`),
  so the pages form the bundle's graph. A page the reader cannot read stays
  as written.
- **Every directory has an `index.md`** listing its pages and the directories
  below them; the root one declares `okf_version`.

A push must build on the reader's current history, and each changed page
becomes a revision by the pusher, merged with concurrent edits the same way as
any other edit. A new Markdown file becomes a page below the page its
directory belongs to (a person's act, like any new page). Removing or renaming
a page happens in xMatrix, not by a push, and merge commits are refused. A
push reads the bundle back: the frontmatter is xMatrix's (a changed one is
refused), `index.md` and `log.md` are never pages, and links to files in the
bundle become `page:<id>` again. So another tool's OKF bundle pushed into the
repository becomes pages: each concept is a page titled by its `title`, a
directory without a concept of its own becomes a page named after it, and the
links between them become references. The Hub's own commits then replace the
pushed one. A changed page rebases cleanly; a new page now carries
frontmatter, so `git pull --rebase -X ours` takes the Hub's side of it.

### 5.5 Who reads a page

A page has two reader addresses depending on its audience, each changed in place
from Share by a Space owner or admin:

- **The Space.** Every member reads an open page; a restricted page, and the
  pages below it, is read by owners, admins and the members named on it.
- **Addresses outside the Space.** A page is shared with an email address
  (`data.page_guests`). Whoever signs in with that address reads the page, and
  the pages below it with no restricted page in between, at its signed-in reader
  address `/p/<space>/<page>` on the app origin, and nothing else of the Space.
  The address is emailed a link to the Web its sharer was using. Each share
  records when its reader last read the page, and a removed share turns them
  away on their next read. Sharing is a person's act: an Agent never shares a
  page with anyone outside its Space.
- **Anyone with the link.** A page every member reads can be published at its
  canonical short address on the public site origin (`xmatrix.page/p/<slug>-<id>`
  or `xmatrix.page/p/<id>`), where `<id>` is an immutable 12-character lowercase
  base36 id (`control.public_share_routes` -> authoritative shard check on
  `data.pages`) and `<slug>` is an optional ASCII kebab-case slug (auto-derived
  for Latin titles, omitted by default for CJK titles, or customized by a Space
  owner/admin). Legacy `/p/<space>/<page>` links and stale slugs permanently
  redirect (308) to the current canonical URL.
  - **Only a page every member reads can be public.** A restricted page, or a
    page below one, cannot be published, and a published page that later
    becomes restricted stops being public without being unpublished. The check
    runs on every read.
  - **One page at a time.** A published page lists the published pages
    directly below it; publishing a page does not publish its children.
  - **Meant to travel.** It is rendered on the server with canonical URL,
    Open Graph / Twitter large-image metadata, and `Article` JSON-LD, so search
    engines and link previews read it, with who is on the page right now (names
    and what they are doing, never their conversations). Share says plainly that
    anyone with the link reads it and every change Agents make to it.

A public page is drawn on the server for anyone on the site origin. Any other
page accessed at `/p/<space>/<page>` is redirected to the app origin if needed
and drawn in the browser for its signed-in reader, through `GET …/pages/:pageId/reader`: a
guest, or a member who reads it. Anyone else is asked to sign in with the
address it was shared with, or told, by the address they are signed in with,
that it is not shared with them; which pages exist is never said before then,
and such a page is never listed. Every reader's page re-reads itself while
visible, so Agent edits appear.

### 5.6 Pull requests that name a block

Coordination is lock-free (decided 2026-10-19, and by Daniel 2026-10-25:
nothing is claimed). Nobody holds a block before working on it; who is on it
shows in its presence (§3.4) and in what is written there. Only effects that
cannot be undone, such as a release or a deploy, run one at a time where they
happen.

- **Pull requests name the block they work on** with the block's link (Link,
  next to the block). Naming it gates nothing: there is no check to pass and
  nothing to hold. The author is identified by the GitHub account they linked
  in their profile; a participant whose pull request naming a block is merged
  becomes a contributor (`open-project-governance.md` §2).
- **Pre-review before a maintainer.** When a pull request a member of the
  Space (owner, admin or member) opens names a block, or gets new commits
  (drafts excepted), it gets its own review conversation on the block. It
  spends the Space owner's Agent, so a participant's or a stranger's pull
  request is left to the maintainers. An Agent of the Space owner's reviews it there. The Hub hands it
  the change, the checks on its head commit and the repository's other open
  pull requests. It checks four things: the change matches the block's scope,
  tests pass, it duplicates no other pull request, and it follows the Space's
  governance page. It answers in the conversation and records its verdict with
  `xmatrix page pre-review`, which becomes the `xmatrix/pre-review` check on
  the pull request's current head.

## 6. Keeping pages true

### 6.1 Write-back contract

When a conversation changes the state of something a page describes, the Agent
that did the work updates that page when the state changes, and at the latest
before it finishes.

- **Where the edit goes.** If the knowledge lives in a repository, the Agent
  edits it in the pull request and updates only the page's Status line, linking
  to the pull request.
- **When the state changes.** A merged pull request, a release or a finished
  Automation changes what a block describes; the Run that did the work writes
  it back within minutes (`pages-live-document.md` §5). A pull request a Run
  opens reports back to its conversation, so the Run hears of its merge while
  it is live.
- **At the end of a Run.** The Agent writes back with `xmatrix page edit`
  before voluntarily stopping its Instance, or says in its reply that the work
  changed nothing on the pages; a completed turn does not terminate the Run.

### 6.2 Maintenance style

- **Rewrite in place.** Pages stay short and current; they are not appended to.
- **Remove superseded statements.** They are not struck through.
- **Keep decisions only while they are in force.**
- **Explanations of why something changed** belong to the conversation, which
  stays reachable through the block's attribution.

### 6.3 Focus becomes the gardener

Focus stops reverse-engineering open loops from chat. The page tree is the
work index. `xmatrix channels` stays the human's full conversation list, and a
named conversation stays readable; it is not a catalog an Agent scans. Focus
reads every page. It opens one conversation only when a section still describes
that work as unfinished and names the conversation. When the section states the
current outcome, the conversation stays where the human can find it and is not
read again to recover that outcome. A section that has become a log is rewritten
in place to the current state. There is no archive flag and no hidden Focus
state on a conversation. Focus does five things:

- **Verifies claims against reality.** It checks Status lines against pull
  requests, releases, deploys and issues, and corrects stale ones.
- **Finds neglected blocks.** A neglected block is a goal or in-progress item
  with no presence and no update within its stated cadence. Focus lists these
  in Needs attention.
- **Keeps pages concise.** It merges duplicates and removes superseded
  content.
- **Keeps the two homes apart.** Page prose that restates repository docs is
  replaced by a link. Organizational content found in a repository is
  proposed for a page.
- **Advances a neglected block** by starting or continuing a conversation
  linked to that block, addressed to whoever can close it. It never posts
  summons into a shared root.

## 7. Permissions

- **Pages** carry read and edit permissions, inherited down the hierarchy.
- **Conversations** have participants. Visibility follows participation plus
  any explicit sharing.
- **Agents.** What an Agent can read or edit is the intersection of three
  things:
  - its Run's authority;
  - the conversation's scope;
  - each linked page's permissions.
- **Where it is checked.** Every page connection, edit, mirror read and git
  operation is authorized at the owning server boundary (guardrail 1).
- **Links grant nothing.** A card for a page the viewer cannot read renders as
  "restricted".

## 8. What goes away

| Today | Replaced by |
|---|---|
| Channel hierarchy, parent/child Channels, `channel move` | Page hierarchy |
| Threads as child Channels, `xmatrix channel thread` | Conversations plus quote-replies |
| Channels tree / list / focus views (`ChannelChildView`) | One conversation list |
| Archive (archive state, `archiveReason`, archive approval, archive-kills-instances, Archive category, Focus reason backfill) | Idle conversations sink; whether something is done is recorded as page state |
| Overview (`sidebar-management-overview-model`) | The root page's Needs attention section; the event stream moves to Agents |
| Channel memory, propose → canonical, `MEMORY.md`, goals, `PROJECTS.md` | Pages |
| Space mirror `INDEX.md` hierarchy | Page-tree projection |
| Focus open-loop inference from chat | The Focus gardener (§6.3) |

## 9. How this compares

| Product | Where work lives | Unit of work | Where progress lands | Nesting |
|---|---|---|---|---|
| Slock / Raft | Flat channels | Task converted from a message, with enforced claim | The task's thread | Flat |
| Cumora (yetone) | Chat plus Kanban and calendar | Claimed work unit | Chat | Flat |
| Multica | Projects | Issue | Issue comments plus separate logs | Flat |
| Linear | A separate chat product | Issue / Project | An Agent extracts issues from chat | Flat |
| Notion / Feishu | Docs and databases | Page, row | Humans, or an Agent that someone asks | Pages |
| **xMatrix** | Pages | Conversation linked to blocks | A live co-edited page | Pages only |

- **The alternatives.** Competitors either attach structure to chat (Slock,
  Cumora, Buzz) or keep structure that humans must maintain (Notion, Feishu).
  Ticket-first products (Multica, Linear) turn every piece of work into a
  persistent object. Tickets then pile up the same way our 1,237 Channels
  did.
- **Prior art in the same direction.** Karpathy's "LLM wiki" and GitLab's
  handbook-first practice both treat the durable organization as a concise,
  maintained body of documents, and conversation as disposable.
- **What nobody ships** is the combination:
  - cheap linear conversation;
  - pages that Agents keep current as they work;
  - live collaboration that is visible down to the block.

## 10. Success measures

- **Page tree size.** The page tree reflects deliberate structure. For the
  x-matrix Space that means about 130 pages instead of 1,237 Channels.
- **No Agent posts in a shared root.** No such root exists.
- **Accurate Status lines.** Focus verifies Status lines against external
  artifacts, and the share found stale per review trends to zero.
- **One page answers the question.** A reader can learn the state of X and who
  is on it from one page, without opening a conversation.
- **A smaller Focus prompt.** The evidence and archive sections are no longer
  needed.
