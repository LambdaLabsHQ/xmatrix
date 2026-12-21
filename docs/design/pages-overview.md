# Overview

Status: decided by Daniel on 2026-11-28 after five drawn drafts, and built: the
Hub side (results, read state, the list of what waits on a person) and the Web
view (`page-overview.tsx`, its lists in `page-overview-model.ts`). Its first
day on real data changed it twice (§1.1, and what leads in §1): it listed 75
open requests, most of them weeks old, none of which said what it was about,
and nothing of what had changed.

Pages are the Space's current state (`pages-and-conversations.md`). The
Overview answers a different question for one person: **what changed while I
was away, and what do I have to do?** It is the first entry of the Pages list
and replaces "Recent changes", which listed the three pages that changed last
with the first text each change added. That was an excerpt of edits: a fixed
typo and a decision read alike.

What changed comes first. The first build led with what waits on the reader
and listed only results under "Happened", new since their last look. Results
exist only from the release that began keeping them, and what is new is empty
after one look, so on its first day the Overview showed no change at all beside
75 requests: an approval list (Daniel, 2026-11-29). What changed must not
depend on anything kept for it.

## 1. What it shows

Two columns where the surface is wide enough for both, one under that and on a
phone, under one strip (its name, how many things are left to handle, how many
were handled on this visit):

1. **What changed, told** (the wide column; first in one column): a
   **pyramid of briefings** (§2): the last 24 hours on top, then the last 7
   days, the last 30 days and the last year. Each tells its whole stretch, so a
   wider one holds what a narrower one tells; none is what is left of another,
   which would misstate it. Each is written the way a chief of staff reports to
   whoever runs the Space: what the stretch comes to, the few things worth
   telling at length with the writer's own judgment in them, the smaller things
   that are settled, and what waits on the reader's own decision. All are
   written in the background (§2.2) and are there when the Overview opens, each
   saying as of when it was written. The three narrower ones are open; the year
   is one line that opens. Each stretch's heading sticks to the top and bottom
   of the scroll viewport while scrolling through the pyramid, so expanding an
   upper stretch docks the lower headings at the bottom instead of pushing them
   out of sight; clicking a docked heading brings its stretch into view
   (opening it first if closed), and clicking an open heading whose body is in
   view folds it.

   The first build gave one briefing per calendar day, seven folded lines that
   all looked alike. Daniel, 2026-11-28: "不是这么分的。这样没意义", then no
   range picker ("我不想搞成切换"), then "有点像金字塔的感觉", "今天就是24小时
   之内", "不要搞昨天" and "也没必要除去，不然你信息就失真". A single
   briefing with no stretch named was also dropped: "如果只是一个的话，不知道他
   代表什么了".

   It is drawn as a board, not as a document. The writer's words are its own,
   as a person talks, but its parts are named: a band for what the stretch comes
   to; a block for each thing told at length, with a bar for how it weighs (at
   risk, a change of course, good news, worth knowing) and the one or two
   figures that carry it; and a line for each smaller thing. A page a part draws
   on is a chip that opens it. Selecting any passage in a briefing or in
   `Suggested actions` opens a floating `Discuss` popover (matching a page's
   selection toolbar) that starts a real conversation beside the Overview with
   the passage quoted and the cited readable pages linked.

   The first builds listed things instead of telling them: first one line per
   change, then one line per changed page. Daniel, on real data: "这看的出来个
   啥？你不是应该 AI 总结吗", then of free prose "起码我愿意读下去，像是读一个
   报告", then "需要输出更结构化的信息避免 UI 像是文档". So the prose is the
   writer's and the frame is the board's.
2. **Right-hand rail (`Suggested actions`, `System status`, `Needs you`,
   `Problems`)** (beside the briefings on desktop; first in one column while a
   conversation is open beside the board):
   - **Suggested actions**: the chief-of-staff calls lifted once from the
     freshest written stretch that has them (`Last 24 hours`, falling back to
     `Last 7 days` / `Last 30 days`), marked `Now` or `Soon`, with clickable
     page chips and selection-driven `Discuss` (renamed from `Your call` and
     moved out of each stretch so the pyramid never repeats the same box).
   - **System status**: compact warm-paper Agent × Machine mini matrix built
     from the client's existing fleet and registration catalog state
     (monochrome ink plus the single brass attention accent), showing working
     run counts, tightest quota usage bars, sign-in/limit blockers, strained
     machine load, and offline machines without burying exceptions behind
     `+N more`; each harness heading, machine row, and agent cell links
     straight into `Agents` / `Machines`.
   - **Needs you**: what waits on this person in the Space and was asked within
     the week, as one list with the newest first.
   - Each open Norn request they hold (`ask`, `choose`, `confirm`), answered
     where it stands: an option, their own words, or declined.
   - Each conversation with a declared wait on them (`xmatrix send --wait`):
     answered in a line, or marked done.

   A row is one sentence out of a conversation, and "merge it as in the
   picture above?" cannot be answered from the sentence. So each row says which
   conversation it is in, who asked and when, and **opens that conversation
   beside the Overview at the request** (§1.1).

   A request asked without a deadline never closes by itself, and one answered
   by typing in the conversation instead of on its card stays open, so a person
   can hold questions left for weeks. What was asked before the week is folded
   under one line ("68 asked more than a week ago") that opens in place, and is
   not counted as left: it does not stand in front of the week.
3. **Problems**: results of kind `problem` they have not handled. A problem is
   handled by replying (the reply goes to the Agent that made the change, in a
   conversation about that section of the page) or by checking it off. The
   "Nothing left to handle." placeholder only appears when the rail has nothing
   else (`Suggested actions`, `System status`, `Needs you`, `Problems`) to show.

What is handled stays where it stood as a receipt of what the reader did, for
as long as they stay, so nothing moves from under their hands; it counts as
handled at once and the count runs to zero. A problem they replied to is listed
as in motion from their next visit, with the conversation the answer comes back
to. The lists, and the briefings, are read again when a page's head or
summary moves and when what waits on the reader in a conversation changes. The
one clock the Overview has is for a briefing the Hub is writing again: it is
asked for until the new one is there.

A desktop's Pages area lands on the Overview when no page is chosen and the
Space has pages, and the URL names it (`page=overview`); a Space without pages
lands on the offer to make the first one. A phone lands on the list and opens
the Overview from its row.

### 1.1 Going in and coming back

Everything on the Overview opens what it is about, and comes back.

- **What waits** opens its conversation beside the Overview, as a conversation
  opens beside a page (`pages-live-document.md` §4.4): the conversation takes
  the right of the window at the message that waits, the board keeps the left
  in one column, and the opened row stays marked. Another row replaces what is
  open. The conversation's ✕, Escape and Back close it and the board is as it
  was. On a phone the conversation is a screen over the Overview and Back
  returns to the Overview.
- **A changed page or a problem** opens its page, at the section its result is
  in. Back returns to the Overview: the browser's on a desktop, the screen's on
  a phone.

It is not a page: it has no title line, no document, no summary sentence above
the list. An earlier draft opened with two sentences about the situation; they
repeated the list under them and took a third of the first screen. Count tiles
("8 problems") were dropped for the same reason: a count changes no decision.

## 2. The briefing

A briefing says what changed in the Space over a stretch of time, and is
written from the changes themselves: for every page the reader may read that
changed in the stretch, its text before the stretch and at its end. So it can
be written whenever it is asked for, for any stretch, and nothing has to have
been kept as the changes were made ("这东西不是任何时候都可以跑吗", Daniel).

- **Who writes it**: one execution of an Agent's harness on a Machine, like a
  page's summary (`page-briefing.ts`): no tools, no token, no conversation.
  It reads the stretch and the present moment in the reader's time, how every
  page stands now in its own line (the big picture, goals included), and each
  changed page's added and removed lines under its place in the tree. The
  changes share the room a task carries: a short one is shown whole, the long
  ones divide what is left.
- **How it is asked to write**: `PAGE_BRIEFING_INSTRUCTION`. Find the story of
  the stretch; set facts from different pages side by side; say why, not only
  what; put its own judgment into the telling; take a page's line as the
  latest truth, so what was settled is not asked again; leave out upkeep. It
  answers one JSON object (`lead`, `items`, `notes`, `calls`), every part
  there only when the stretch has it, pages named in `pages` and never in the
  prose. The wording was settled on one real day until a reader was willing
  to read it to its end.
- **Whose it is**: a briefing is written from what one reader may read, on a
  Machine whose owner may read the very same changes (the reader's own first),
  and names only pages its reader was briefed from. Two readers who may read
  the same changes share one.
- **The stretches** (`PAGE_BRIEFING_WINDOWS`, `pageBriefingWindow`): each
  ends at the close of the current hour and reaches back 24 hours, 7, 30 or
  365 days, so it is the same stretch all that hour. A day tells what moved in
  it; a wider stretch tells the arc, not a log of its days.
- **Kept**: `data.page_briefings`, by a hash of the stretches of revisions it
  was written from and the stretch's length, which are read without any page's
  text. The same changes told as a day and as a year are two briefings. The same stretch
  is written once; a stretch that moved on is written again in the background
  (§2.2), and until it is, its reader is shown the last one they were told of
  a stretch as long (the one an hour before, as the stretches roll on), with
  when it was written.
- **Asked for**: `POST /api/spaces/:spaceId/pages/overview/briefing`
  `{ from, to, offsetMinutes, timeZone }` answers `none` (nothing changed);
  `written`, the reader's last briefing of the stretch with `writtenAt`, and
  `behind` when pages changed after it (`writing`: the Hub is writing it again
  now; `waiting`: it will when it is next due); and for a reader with no
  briefing of the stretch yet, `writing`, or `unwritten` when no Machine can
  write of it now. Asking writes nothing, except that first one.

## 2.1 Results

A **result** is what one change to a page resulted in, in one sentence, with a
kind: `shipped`, `decided`, `problem`, `fixed` or `number`. It is written by
the page's summary execution (`page-summary.ts`): the same one-shot task that
writes the page's one-line summary is handed the lines the change added and
took out since the summary was last written, and answers a second line with the
result, or `none` for bookkeeping, rewording and routine logs. The Hub keeps it
in `data.page_results` for the revision the summary read, with the first section
that change touched. A summary whose page has moved on is dropped with its
result, so the next one covers the whole span once.

Results exist from the release that added them: earlier changes have none.
They are what the Overview's **Problems** are made of. They are not what tells
the reader what changed: that is the briefing, which needs no history of them.

## 2.2 Written in the background

The first build began a briefing when its reader asked for it. Every opening
after a page had changed showed "Today · being written…" for about a minute,
and it was the opening that spent a Machine's quota. Daniel, 2026-11-29: "不能
我每次打开一次就重写吧，这个要异步，要定期或者有个机制去写". The products he
named do the same thing: Nowledge Mem writes its briefing once a day at a set
hour and refreshes a working memory a while after new material arrives; Grok's
automations, OpenClaw's and ChatGPT Pulse run on a clock in the cloud or on an
always-on host. In all of them the reader opens on a finished result with its
time, and nothing is written by opening.

So a briefing is written away from its reader, and the Overview opens on what
is written (`page-briefing.ts`):

- **Who is written for**: `data.page_briefing_readers`, a person who has opened
  a Space's Overview, with the time zone their days begin and end in (their Web
  says it with every asking). One who has not opened it for the week it covers
  is no longer written for, until they open it again: a briefing spends its
  writer's quota. Those already briefed when this shipped were made readers
  by the migration, from the days their briefings were of.
- **What makes them due**: a page of the Space changed and was left, which is
  when its summary execution answers (`page-summary-answer.ts`). Every reader
  who is not already due becomes due five minutes later, so what was changed
  along with it is told with it. No clock runs for a Space nothing changes in.
- **What writes**: the Hub's minute pass (`writeDueBriefings`) reads the
  readers who are due on each shard, takes each (so a change made meanwhile
  makes them due again), and writes what is behind of each of their four
  stretches. It is where the retries live: it looks again ten minutes after it
  began a briefing, to find it written or begin it again, and ten minutes after
  it found no Machine to write on.
- **How often**: however often its pages change, the last 24 hours are
  written again at most once an hour, the 7 days every 3 hours, the 30 days
  every 12 hours and the year once a day: a wider stretch moves less in an
  hour, and each writing spends a Machine's quota. The pass comes back when the
  soonest is due.
- **Opening**: reads. A briefing that is behind is shown with when it was
  written ("as of 10:05") and makes its reader due if they are not; the Web
  asks again until the new one is there and puts it in place. Only where a
  reader has no briefing of a stretch that long at all (their first visit) is
  one begun by asking, and waited for.

There is no hour to set, as a daily briefing has: what a reader finds in the
morning is already the last 24 hours, and the wider stretches as of their last
writing.

## 3. A person's place

- `data.page_overview_reads`: how far a person has seen the Space's changes.
  The Web moves it forward to the newest change it showed when the person
  leaves the Overview. What changed after it carries the dot.
- `data.page_result_marks`: the results a person has handled, and the
  conversation they answered in when they replied. When that conversation is
  deleted the mark goes with it, and the result waits on them again.
- `data.page_briefing_readers`: that they read the Space's Overview, and when
  their briefings are next written (§2.2).

All are a person's own; an Agent Run has no Overview.

## 4. Hub

- `GET /api/spaces/:spaceId/pages/overview`: the last week's results on the
  pages the caller can read, their `seenAt`, and what they have handled.
- `PUT /api/spaces/:spaceId/pages/overview/seen` `{ through }`.
- `PUT /api/spaces/:spaceId/pages/overview/handled` `{ pageId, revision, conversationId? }`.
- `GET /api/spaces/:spaceId/norn-requests`: the open requests the caller holds
  in the Space, each as its card shows it, with the conversation that carries
  the card. Answers go to the existing per-request routes.

Declared waits come from the conversation catalog's attention summaries, which
the Web already holds.

## 5. Entry in the Pages list

One section label over one row, where "Recent changes" stood. The row is not a
card: it is the list's own row, flat on the list surface.

- **Desktop**: because the Overview board already opens beside the sidebar by
  default, the sidebar row acts as a compact navigation entry—taller (86 px
  against a page row's 56), its name at heading size, and the labeled counts
  underneath (`N changed · N need you · N problems`, or `All caught up`).
- **Phone**: a phone lands on the Pages list alone without a split pane, so a
  bare `Overview` title with raw counts hides the substance behind an extra tap
  (Daniel, 2026-11-29). Instead, the section names the stretch (`Last 24 hours`,
  falling back to `Last 7 days` when the last 24 hours are quiet) with an
  `Overview` text action at the right end of the heading, and the row directly
  displays the briefing's lead, up to three weighted highlights (tone bar, topic
  and figures), the top `Suggested actions` item when present, and a compact footer with what
  waits and the `as of` time. When no briefing is written yet, it surfaces the
  top unhandled problems, recent waiting items, or freshly changed pages
  directly; when truly caught up, it reads `All caught up`. Tapping opens the
  full Overview board.


## 6. Opt-in Live Overview & Personal Restricted Overlay

Spaces may opt in to a **Live Overview** Flow (`liveOverviewEnabled` +
`liveOverviewChannelId` + optional `liveOverviewRulesPageId` in Space metadata,
disabled by default for all Spaces during internal validation):

- `GET /api/spaces/:spaceId/pages/overview/live` (human-only): returns the
  bound open Flow, official read-only baseline prompt
  (`packages/hub/prompts/space-live-overview.md`), optional Space custom rules
  page, deterministic mobile `digest` extracted from the Flow's top-level live
  document blocks (`extractLiveOverviewDigest`), and `personalRestricted`
  (recent closed Flows and restricted Memory Pages strictly authorized for the
  caller on the server).
- `PUT /api/spaces/:spaceId/pages/overview/live` (Space owner/admin): toggles
  opt-in state or binds an open Flow / open custom rules page.
- `POST /api/spaces/:spaceId/pages/overview/live/initialize` (Space owner/admin):
  creates or reuses a deterministic open Flow (`createdBy: "xmatrix-live-overview"`),
  subscribes it to Space live sources (`space:flows`, `space:pages`), persists
  the binding, and launches a Space-routed resident Agent.
- `POST /api/spaces/:spaceId/pages/overview/live/rotate` (Space owner/admin):
  cleanly rotates or fails over the resident Agent via Space auto-routing
  without losing document edits.
