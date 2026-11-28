# Overview

Status: decided by Daniel on 2026-11-28 after five drawn drafts, and built: the
Hub side (results, read state, the list of what waits on a person) and the Web
view (`page-overview.tsx`, its lists in `page-overview-model.ts`). §1.1 was
added the same day, from the first use on real data: 75 open requests, most of
them weeks old, none of which said what it was about.

Pages are the Space's current state (`pages-and-conversations.md`). The
Overview answers a different question for one person: **what do I have to do,
and what happened while I was away?** It is the first entry of the Pages list
and replaces "Recent changes", which listed the three pages that changed last
with the first text each change added. That was an excerpt of edits: a fixed
typo and a decision read alike.

## 1. What it shows

Two columns where the surface is wide enough for both, stacked under that and
on a phone, under one strip (its name, how many things are left to handle, how
many were handled on this visit):

1. **Needs you**: everything that waits on this person in the Space, as one
   list with the newest first.
   - Each open Norn request they hold (`ask`, `choose`, `confirm`), answered
     where it stands: an option, their own words, or declined.
   - Each conversation with a declared wait on them (`xmatrix send --wait`):
     answered in a line, or marked done.

   A row is one sentence out of a conversation, and "merge it as in the
   picture above?" cannot be answered from the sentence. So each row says which
   conversation it is in, who asked and when, and **opens that conversation
   beside the Overview at the request** (§1.1). A request asked without a
   deadline never closes by itself, so the list can hold questions left for
   weeks: the date tells them from today's, and Decline clears one from its
   row.
2. **Problems**: results of kind `problem` they have not handled. A problem is
   handled by replying (the reply goes to the Agent that made the change, in a
   conversation about that section of the page) or by checking it off.
3. **Happened**: the other results in the range. Nothing to do: once seen they
   are not shown again in the default range. The range is chosen over this
   list, the only one it governs: new since the reader last looked (the
   default), today, yesterday, or the week. It is a segmented control, as
   everywhere in the app, not a menu.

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
- **A problem or a result** opens its page at its section. Back returns to the
  Overview: the browser's on a desktop, the screen's on a phone.

It is not a page: it has no title line, no document, no summary sentence above
the list. An earlier draft opened with two sentences about the situation; they
repeated the list under them and took a third of the first screen. Count tiles
("8 problems") were dropped for the same reason: a count changes no decision.

## 2. Results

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

## 3. A person's place

- `data.page_overview_reads`: how far a person has seen the Space's results.
  The Web moves it forward to the newest result it showed when the person
  leaves the Overview. "While you were away" is what came after it.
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
