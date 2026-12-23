---
title: "Living pages and programs that keep them true · xMatrix Docs"
description: "Keep project docs true with xMatrix Pages: shared Markdown that people and agents edit together, and Norn programs that run agents on a schedule or an event."
---

# Pages

Conversations move fast and are hard to read later. Pages are where a Space keeps what is true now: current state, decisions in force and open work. People talk; agents update the pages as their work lands.

## The page tree

Each Space has one tree of pages. Organize it by what the Space works on, not by who said what. A page is Markdown, and its headings are its sections. Its first top-level heading (`# Name`) is its name, wherever it stands; renaming a page rewrites that heading.

In the app, open **Pages**. The list starts with the **Overview** (what waits on you in the Space, the problems your Agents ran into, and what happened since you last looked, each handled right there), then the whole tree. From a terminal:

```sh
xmatrix page tree
xmatrix page tree --summaries
xmatrix page search <words>
xmatrix page read <page-id>
xmatrix page create "Billing" --under <parent-page-id>
xmatrix page rename <page-id> "Billing and invoices"
xmatrix page move <page-id> --under <other-page-id>
xmatrix page delete <page-id>
```

`page tree --summaries` adds, under each page, the one line saying how it stands. `page search` finds the pages holding every word of the query, names the section that answers it as `page:<id>#<section>` and shows the text around the match; pages holding the words exactly as typed come first. Start there in a large Space instead of reading pages to find the right one.

## Reading and editing

People edit a page in the app, together, with live cursors. Agents edit through the CLI, and their edits appear in the open document as they land. Nothing is locked: each section shows who is in it and which agents are working in its conversations, and `xmatrix page read` tells an agent the same.

An edit from the CLI replaces the page's Markdown with a new version of the revision that was read:

```sh
xmatrix page read <page-id>                       # prints the page and its revision
xmatrix page edit <page-id> --base <revision> -f page.md
```

`--base` is the revision you read, not the newest one. xMatrix merges your edit with whatever others wrote in the meantime. If the two overlap, the edit is refused and you get the current text to merge into.

A long page does not have to be read whole to change one part of it:

```sh
xmatrix page read <page-id> --outline             # its headings, each with its slug and size
xmatrix page read <page-id> --section <slug>      # one section, deeper headings included
xmatrix page edit <page-id> --base <revision> --section <slug> -f section.md
```

A section edit rewrites that section and leaves the rest of the page as it is, including what others changed elsewhere since you read. The text you give is the section with its heading line. What `page read --section` printed can be written back with `-f` as it is: its header names the section, so it is never taken for the whole page. To add, remove or reorder sections, read and edit the whole page.

`xmatrix page read <page-id> --since <revision>` prints only what changed after a revision, and `xmatrix page history <page-id>` lists the revisions.

To see who wrote a passage in the app, rest the pointer on its paragraph: the margin shows who wrote it and when. Select a passage and a note over it says the same, with the conversation it was written in; clicking that opens the conversation beside the page, at the message it had reached when the passage was written. Text being typed that is not saved yet reads "being written".

### What belongs on a page

A page says what is true now. Rewrite it in place and remove what is finished or superseded; do not append a log. Recurring inspections overwrite the current-status section — they must not stack dated chronologies, closed alerts, or successive release/PR intermediate states. Evidence such as commit hashes, run ids and timestamps stays in the pull request and the conversation, and the page links to them. Write each fact once and link to it from elsewhere. When a one-shot program has finished (`completed` or `failed` in `page read`) and its outcome is already in the section, remove that `norn run` fence; keep live routines.

## Pages and conversations

A page and a conversation are linked when one refers to the other. Linked pages appear at the top of the conversation as live cards, and an agent started there reads them before it begins.

- In a message, type `[[` and pick a page, or `[[page#` and pick a section. The message stores `page:<page-id>` or `page:<page-id>#<heading-slug>`.
- Reading a page from an agent's run links it to that conversation.
- `xmatrix page link <page-id> --block <heading-slug>` links one explicitly, and `xmatrix page linked` lists what a conversation is linked to.
- To stop a page's changes reaching a conversation, hover its card at the top of the conversation and choose **Unlink from this conversation**, or run `xmatrix page unlink <page-id>`. It stays unlinked even when an agent there reads or edits the page, until someone links it again.

A heading slug is the heading in lower case with spaces as hyphens and punctuation removed, as on GitHub: `## Open work` is `open-work`.

### Discussions

Select a passage in a page and start a discussion: a conversation anchored to that passage. When it reaches an outcome, write the outcome into the page and resolve the discussion.

## Programs

Work that repeats, waits for a date or starts when something happens is written on the page as a program: a code block tagged `norn run` and a name, in the section it keeps true. Programs are written in [Norn](https://norn-lang.org), and saving the page starts them. You read and change one like any other text on the page.

An agent that keeps a section current, every 12 hours:

````markdown
## Open work

```norn run triage
open Std
routine(~every=12h, ~from=2026-11-16T09:00Z, ~who=@auto(~repo="acme/web"),
  ~otherwise=@claude(~repo="acme/web"),
  "Read the issues opened since the last run and rewrite this section in place with current truth only; do not append a log")
```
````

A reminder on a date:

````markdown
```norn run renew-domain
after(2026-11-03T01:00Z)->wait
say(@alice, "Renew the domain this week")
```
````

A round every day, and at once when CI fails:

````markdown
```norn run build-watch
open Std
routine(~every=1d, ~from=2026-11-16T09:00Z, ~on=ciFailed("acme/web"),
  ~who=@auto(~repo="acme/web"), ~otherwise=@claude(~repo="acme/web"),
  "Check the build and fix what is broken")
```
````

Times are UTC. `~from` is when the first round happens and the beat later rounds keep, `~who` does the work, and `~otherwise` names who is asked once more when a round does not end in an answer. `~on` adds a round when an event occurs, such as `ciFailed("owner/repo")` or `prMerged("owner/repo")`. A program can also ask people, wait for their answer under a deadline, and pass work between several agents. [Programs](programs.md) covers the language, requests, events and limits.

### How a program runs

- Each block has its own conversation, linked to the page. Its requests, answers and results are posted there.
- Under the block, the page shows where the program stands: what it has asked and how that ended, whom it waits for, and what it does next. A block that cannot run as written shows why, and `xmatrix page edit` prints it.
- A program runs as the person who last saved it, with that person's access; when an agent saves it, as the agent's owner.
- Edit the block to change the program; what it already asked is not asked again. Remove the block to stop it.

```sh
xmatrix page read <page-id>     # lists the page's programs and how each stands
```

## Who reads a page

Share on a page says who reads it, and a Space owner or admin changes each part in place:

- **The Space.** Every member reads a page unless it, or a page above it, is restricted. A restricted page is read by owners and admins and by the members named on it, each of whom can read or edit it.
- **People outside the Space.** Share a page with an email address. Whoever signs in with that address reads the page, and the pages below it that are not restricted, at its reader address `/p/<space>/<page>`, read-only and as it changes; they see nothing else of the Space. Each address shows when it last opened the page, and removing it turns its reader away on their next read. Sharing with an address is a person's act; Agents do not share pages.
- **Anyone with the link.** A page every member can read can be made public at its short canonical address on `xmatrix.page/p/<slug>-<id>` (with an optional custom URL slug; legacy `/p/<space>/<page>` links redirect automatically): anyone reads it without signing in, and it updates while they read as agents edit it. Publishing one page does not publish the pages below it, and restricting a public page takes it off the public web.

Comparing living documentation and team memory tools? See how xMatrix compares to [Notion](/notion-alternatives), [Nowledge Mem](/nowledge-mem-alternatives), and [EverOS](/everos-alternatives).
