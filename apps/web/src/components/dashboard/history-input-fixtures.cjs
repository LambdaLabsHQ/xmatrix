const { decodeHistorySnapshot, decodeHistoryEdit } = require("./channel-history-input.ts");
const { buildProductTailCacheEntry, decideProductTailCacheAdmission } = require("../../lib/relay-v2/product-tail-cache.ts");

function snapshot(channelId, messages, hasMore, { contentRevision, historyHeadSequence } = {}, query = {}) {
  return decodeHistorySnapshot(channelId, {
    messages, hasMore, historyHeadSequence, contentAuthority: { protocolVersion: 1, contentRevision },
  }, query);
}
function rebuild(book, channelId, messages, hasMore, metadata) {
  return book.applyPage(snapshot(channelId, messages, hasMore, metadata), "rebuild");
}
function mergePage(book, channelId, messages, hasMore, metadata) {
  return book.applyPage(snapshot(channelId, messages, hasMore, metadata), "merge");
}
function edit(book, channelId, message, contentRevision) {
  return book.applySocketUpdate(decodeHistoryEdit({
    type: "channel_message_updated", channelId, message, contentAuthority: { protocolVersion: 1, contentRevision },
  }));
}
function admitted(channelId, messages, contentRevision) {
  const entry = buildProductTailCacheEntry({
    userId: "reader", channelId, messages, hasOlderMessages: false, contentRevision, cachedAt: 0,
  });
  return decideProductTailCacheAdmission(entry, {
    channelId, historyHeadSequence: entry.tailSequence, contentRevision,
  }, "reader");
}
module.exports = { snapshot, rebuild, mergePage, edit, admitted };
