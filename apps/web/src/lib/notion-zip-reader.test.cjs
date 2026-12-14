const assert = require("node:assert/strict");
const test = require("node:test");
const zlib = require("node:zlib");
const { unpackNotionZipBuffers } = require("./notion-zip-reader.ts");

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Builds a valid ZIP archive buffer with UTF-8 filenames (method 0 stored or method 8 deflate). */
function buildZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const method = entry.deflate ? 8 : 0;
    const compBuf = entry.deflate ? zlib.deflateRawSync(rawBuf) : rawBuf;
    const crc = crc32(rawBuf);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compBuf.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    localParts.push(local, nameBuf, compBuf);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    cdParts.push(cd, nameBuf);

    offset += local.length + nameBuf.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return new Uint8Array(Buffer.concat([...localParts, cdBuf, eocd]));
}

test("unpackNotionZipBuffers extracts UTF-8 Chinese paths, deflate entries, and nested split Part ZIPs", async () => {
  const part1 = buildZip([
    {
      name: "ExportBlock-11111111-1111-1111-1111-111111111111-Part-1/产品规划 11111111111111111111111111111111.md",
      data: "# 产品规划\n\n第一部分内容\n",
      deflate: true,
    },
  ]);
  const part2 = buildZip([
    {
      name: "ExportBlock-22222222-2222-2222-2222-222222222222-Part-2/产品规划 11111111111111111111111111111111/子页面 22222222222222222222222222222222.md",
      data: "# 子页面\n\n![架构图](架构图.png)\n",
      deflate: true,
    },
    {
      name: "ExportBlock-22222222-2222-2222-2222-222222222222-Part-2/产品规划 11111111111111111111111111111111/架构图.png",
      data: Buffer.from([137, 80, 78, 71]),
      deflate: false,
    },
  ]);
  const outer = buildZip([
    { name: "Export-Part-1.zip", data: Buffer.from(part1), deflate: false },
    { name: "Export-Part-2.zip", data: Buffer.from(part2), deflate: false },
  ]);

  const unpacked = await unpackNotionZipBuffers([{ name: "notion-export.zip", bytes: outer }]);
  assert.equal(unpacked.zipCount, 3);
  assert.equal(unpacked.entries.length, 3);
  const paths = unpacked.entries.map((e) => e.path).sort();
  assert.deepEqual(paths, [
    "产品规划 11111111111111111111111111111111.md",
    "产品规划 11111111111111111111111111111111/子页面 22222222222222222222222222222222.md",
    "产品规划 11111111111111111111111111111111/架构图.png",
  ]);
  const png = unpacked.binaryByPath.get("产品规划 11111111111111111111111111111111/架构图.png");
  assert.deepEqual(png, new Uint8Array([137, 80, 78, 71]));
});
