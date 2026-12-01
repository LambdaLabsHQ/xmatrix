/** One `instance_live` frame as the Hub relays it, with the fields a test names set over a writing Instance's. */
function liveFrame(fields) {
  return {
    type: "instance_live", instanceId: "instance-1", channelId: "channel-1", seq: 1, segmentId: "segment-1",
    state: "writing", ...fields,
  };
}

module.exports = { liveFrame };
