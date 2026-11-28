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
   **briefing** for each of the reader's days, today first (§2). It is written
   the way a chief of staff reports to whoever runs the Space: what the day
   comes to, the few things worth telling at length with the writer's own
   judgment in them, the smaller things that are settled, and what waits on the
   reader's own decision. Today's and yesterday's are asked for as the Overview
   opens; an earlier day is one line that is written when it is opened.

   It is drawn as a board, not as a document. The writer's words are its own,
   as a person talks, but its parts are named: a band for what the day comes
   to; a block for each thing told at length, with a bar for how it weighs (at
   risk, a change of course, good news, worth knowing) and the one or two
   figures that carry it; a line for each smaller thing; and what waits on the
   reader set apart, marked now or soon. A page a part draws on is a chip that
   opens it.

   The first builds listed things instead of telling them: first one line per
   change, then one line per changed page. Daniel, on real data: "这看的出来个
   啥？你不是应该 AI 总结吗", then of free prose "起码我愿意读下去，像是读一个
   报告", then "需要输出更结构化的信息避免 UI 像是文档". So the prose is the
   writer's and the frame is the board's.
2. **Needs you** (beside it; first in one column while a conversation is open
   beside the board): what waits on this person in the Space and was asked
   within the week, as one list with the newest first.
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
   conversation about that section of the page) or by checking it off.

What is handled stays where it stood as a receipt of what the reader did, for
as long as they stay, so nothing moves from under their hands; it counts as
handled at once and the count runs to zero. A problem they replied to is listed
as in motion from their next visit, with the conversation the answer comes back
to. The lists are read again when a page's head or summary moves and when what
waits on the reader in a conversation changes; the Overview has no clock of its
own.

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
- **Kept**: `data.page_briefings`, by a hash of the stretches of revisions it
  was written from. The same stretch is written once; a stretch that moved on
  is written again, and until it is, its reader is shown the last one they
  were told. One a Machine fails on, or does not answer, is begun again the
  next time it is asked for.
- **Asked for**: `POST /api/spaces/:spaceId/pages/overview/briefing`
  `{ from, to, offsetMinutes }` answers `none` (nothing changed), `writing`,
  `written`, or `unwritten` (something changed and no Machine can write of it
  now). The Web asks again while one is being written; nothing else keeps time.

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

## 3. A person's place

- `data.page_overview_reads`: how far a person has seen the Space's changes.
  The Web moves it forward to the newest change it showed when the person
  leaves the Overview. What changed after it carries the dot.
- `data.page_result_marks`: the results a person has handled, and the
  conversation they answered in when they replied. When that conversation is
  deleted the mark goes with it, and the result waits on them again.

Both are a person's own; an Agent Run has no Overview.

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
card: it is the list's own row, taller (86 px against a page row's 56), its name
at heading size, and the count left to handle at its end, which becomes a check
when nothing is left.
