// Compiled by the Web tsc job, never bundled. Each @ts-expect-error becomes
// an error itself if a write port starts accepting an unproven input.
import type { HistoryBook } from "./channel-history-book";
import { snapshotFields, type HistoryEdit, type HistorySnapshot } from "./channel-history-input";

declare const book: HistoryBook;
declare const page: HistorySnapshot;
declare const edit: HistoryEdit;
declare const admission: Parameters<HistoryBook["hydrate"]>[0];

book.applyPage(page, "merge");
book.applySocketUpdate(edit);
book.hydrate(admission);
// @ts-expect-error a message id alone cannot withdraw a row
book.invalidate("a", "message");
// @ts-expect-error a regular socket edit cannot certify a deletion
book.invalidate("a", edit);
// @ts-expect-error a row array carries no proof of coverage
book.applyPage(book.messages("a"), "rebuild");
// @ts-expect-error object spread cannot transfer the private receipt
book.applyPage({ ...snapshotFields(page), contentRevision: 999 }, "rebuild");
// @ts-expect-error projected membership is read-only
snapshotFields(page).messages.splice(0);
// @ts-expect-error an edit cannot replace the whole window
book.applyPage(edit, "rebuild");
// @ts-expect-error background read-ahead also requires complete channel-bound coverage
book.warmPage(book.messages("a"));
// @ts-expect-error a page cannot stand in for an individual update
book.applySocketUpdate(page);
// @ts-expect-error a caller cannot choose the legacy deletion boundary
book.applyPage(page, "rebuild", 999);
// @ts-expect-error a copied cache decision has lost its admission
book.hydrate({ ...admission });
// @ts-expect-error a partial merge cannot set the applied revision
book.merge("a", [], false, { contentRevision: 999 });
// @ts-expect-error only a conditional focus response confirms the head
book.confirmHead({ channelId: "a", historyHeadSequence: 999 });
