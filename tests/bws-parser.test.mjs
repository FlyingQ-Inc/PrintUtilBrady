import test from "node:test";
import assert from "node:assert/strict";
import { parseBwsBuffer, parseBradyPartInfoXml, bwsLabelsToCsv } from "../public/js/bws-parser.js";

function encode7Bit(n) {
  const out = [];
  let v = n >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return Buffer.from(out);
}

function lstr(str) {
  const buf = Buffer.from(str, "utf8");
  return Buffer.concat([encode7Bit(buf.length), buf]);
}

function buildSyntheticBws({ partName = "M21-750-427", labels = [["LINE-A", "LINE-B"]] }) {
  const partXml = `<?xml version="1.0" encoding="utf-16"?>
<PartsDatabase FileSchemaVersion="1.0"><Parts><Part ID="{1}">
  <Name>${partName}</Name>
  <DefaultYNumber>4900649</DefaultYNumber>
  <Width>7500</Width><Height>15650</Height>
  <IsContinuous>True</IsContinuous>
  <Zone Width="2550" Height="15650" OffsetX="1200" OffsetY="0" />
</Part></Parts></PartsDatabase>`;
  const printOptsXml = `<Options><LabelCopies>2</LabelCopies><Ranges><CutOption>EndOfJob</CutOption></Ranges></Options>`;

  const header = Buffer.concat([
    lstr("brcudf2bin"),
    Buffer.from([15, 0, 0, 0]),
    lstr("ExpressLabelsMobile"),
    lstr("ExpressLabelsMobile"),
    lstr("FileFormat"),
    lstr("BWS"),
    lstr("PartInfo"),
    lstr(partXml),
    lstr("PrintOptions"),
    lstr(printOptsXml),
    lstr("Name"),
    lstr("FieldRun.BWS"),
  ]);

  const objGuid = Buffer.from([
    0x10, 0xb0, 0x4e, 0xbe, 0xcf, 0x7b, 0x03, 0xde,
    0x11, 0x8c, 0x30, 0x08, 0x00, 0x20, 0x0c, 0x9a, 0x66,
  ]);
  const rectAnchor = Buffer.from([0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x01]);
  const fsKey = lstr("OriginalFontSizeForLinemodeAutosizeFontKey");

  const objParts = [];
  labels.forEach((lines, labelIdx) => {
    lines.forEach((lineText, lineIdx) => {
      const prefix = Buffer.alloc(11);
      prefix.writeInt32LE(-1, 0);
      prefix.writeUInt32LE(labelIdx, 6);
      prefix[10] = 1;

      const rectBuf = Buffer.alloc(32);
      rectBuf.writeDoubleLE(0.13, 0);
      rectBuf.writeDoubleLE(1.5, 8);
      rectBuf.writeDoubleLE(0.02, 16);
      rectBuf.writeDoubleLE(0.1 + lineIdx * 0.14, 24);

      const d8 = Buffer.alloc(8);
      d8.writeDoubleLE(10.0, 0);

      const objChunk = Buffer.concat([
        prefix,
        objGuid,
        Buffer.alloc(16),
        rectAnchor,
        rectBuf,
        fsKey,
        d8,
        Buffer.alloc(15),
        lstr("Brady Fixed Width Condensed"),
        d8,
        Buffer.alloc(29),
        lstr("Brady Fixed Width Condensed"),
        d8,
        Buffer.alloc(17),
        lstr("Brady Fixed Width Condensed"),
        d8,
        Buffer.alloc(13),
        lstr(lineText),
        Buffer.alloc(32),
      ]);
      objParts.push(objChunk);
    });
  });

  const objectsBlob = Buffer.concat(objParts);
  const table = Buffer.alloc(48);
  table.writeUInt32LE(44, 0);
  table.writeUInt32LE(44, 4);
  table.writeUInt32LE(4, 8 * 4); // slot[8]: objects start right after tableBase + 4
  table.writeUInt32LE(4 + objectsBlob.length, 10 * 4); // slot[10]: objects end

  return Buffer.concat([header, table, objectsBlob, Buffer.alloc(32)]);
}

test("parseBradyPartInfoXml extracts cartridge SKU, width, continuous/die-cut, and self-lam printable band (including single-quoted XML)", () => {
  const xml = `<PartsDatabase><Parts><Part>
    <Name>M21-750-427</Name><DefaultYNumber>4900649</DefaultYNumber>
    <Width>7500</Width><Height>15650</Height><IsContinuous>True</IsContinuous>
    <Zone Width = '2550' Height = '15650' OffsetX = '1200' ><Name>Zone1</Name></Zone>
  </Part></Parts></PartsDatabase>`;
  const sup = parseBradyPartInfoXml(xml);
  assert.equal(sup.name, "M21-750-427");
  assert.equal(sup.yNumber, "4900649");
  assert.equal(sup.tapeHeightIn, 0.75);
  assert.equal(sup.isDieCut, false);
  assert.equal(sup.isSelfLam, true);
  assert.equal(sup.printableHeightIn, 0.255);
});

test("parseBwsBuffer decodes Express Labels brcudf2bin metadata, cartridge, and 3-line labels verbatim", () => {
  const buf = buildSyntheticBws({
    partName: "M21-750-427",
    labels: [
      ["RR200.02 FDP1 5", "Fiber Rack 100.01 Port 68", "VLAN 200"],
      ["RR200.02 FDP1 12", "Cisco 3850 SFP-13"],
    ],
  });
  const parsed = parseBwsBuffer(buf, "TestRun.BWS");
  assert.equal(parsed.format, "BWS");
  assert.equal(parsed.name, "FieldRun.BWS");
  assert.equal(parsed.supply.name, "M21-750-427");
  assert.equal(parsed.printOptions.copies, 2);
  assert.equal(parsed.printOptions.cutOption, "EndOfJob");
  assert.equal(parsed.labels.length, 2);
  assert.deepEqual(parsed.labels[0].lines, ["RR200.02 FDP1 5", "Fiber Rack 100.01 Port 68", "VLAN 200"]);
  assert.deepEqual(parsed.labels[1].lines, ["RR200.02 FDP1 12", "Cisco 3850 SFP-13"]);

  const csv = bwsLabelsToCsv(parsed.labels);
  assert.match(csv, /^Text,Line 1,Line 2,Line 3\n/);
  assert.match(csv, /"RR200\.02 FDP1 5\nFiber Rack 100\.01 Port 68\nVLAN 200"/);
});

test("parseBwsBuffer rejects invalid signatures cleanly", () => {
  assert.throws(() => parseBwsBuffer(Buffer.from("not a bws file at all 1234567890")), /brcudf2bin/i);
});
