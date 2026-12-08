import test from "node:test";
import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createAppServer, parseSimpleToml } from "../server.mjs";

// Minimal deterministic ZIP builder for generating valid in-memory .xlsx fixtures without external deps.
function makeZip(files) {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, "utf8");
    const raw = Buffer.from(content, "utf8");
    const comp = zlib.deflateRawSync(raw);
    const crc = crc32(raw);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    locals.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + comp.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, eocd]);
}

function makeTestXlsx() {
  return makeZip({
    "[Content_Types].xml":
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Cables" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":
      '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:XFD1048576"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>From</t></is></c><c r="B1" t="inlineStr"><is><t>To</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>SW1-P01</t></is></c><c r="B2" t="inlineStr"><is><t>AP-LOBBY</t></is></c></row></sheetData></worksheet>',
  });
}

test("parseSimpleToml parses Omarchy colors.toml cleanly", () => {
  const parsed = parseSimpleToml('# comment\naccent = "#89b4fa"\nbackground = "#1e1e2e"\n');
  assert.equal(parsed.accent, "#89b4fa");
  assert.equal(parsed.background, "#1e1e2e");
});

test("server exposes health, theme, SDK/vendor bundles, and atomic template CRUD", async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "printutilbrady-test-"));
  const themePath = path.join(tmpDir, "colors.toml");
  const templatesFile = path.join(tmpDir, "templates.json");
  await fsp.writeFile(themePath, 'accent = "#ff9900"\nbackground = "#111111"\n', "utf8");

  const server = createAppServer({ themePath, templatesFile });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.app, "PrintUtilBrady");
    assert.equal(health.sdkReady, true);
    assert.equal(health.barcodeReady, true);

    const bwipRes = await fetch(`${base}/vendor/bwip-js-min.js`);
    assert.equal(bwipRes.status, 200);

    const theme = await (await fetch(`${base}/api/theme`)).json();
    assert.equal(theme.accent, "#ff9900");
    assert.equal(theme.source, "omarchy");

    const sdkRes = await fetch(`${base}/sdk/bundle.js`);
    assert.equal(sdkRes.status, 200);

    const wasmRes = await fetch(`${base}/sdk/brady_printing_core_web.wasm`);
    assert.equal(wasmRes.status, 200);
    assert.match(wasmRes.headers.get("content-type") || "", /application\/wasm/);

    const saveRes = await fetch(`${base}/api/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Rack Wrap", mode: "wire-wrap", state: { mode: "wire-wrap" } }),
    });
    assert.equal(saveRes.status, 200);
    const saved = await saveRes.json();
    assert.equal(saved.templates.length, 1);
    const id = saved.template.id;

    const list = await (await fetch(`${base}/api/templates`)).json();
    assert.equal(list.templates[0].name, "Rack Wrap");

    const del = await (await fetch(`${base}/api/templates/${id}`, { method: "DELETE" })).json();
    assert.equal(del.templates.length, 0);

    // Malformed URL must return 400 rather than crashing the server.
    const badUrl = await fetch(`${base}/%`);
    assert.equal(badUrl.status, 400);

    // Foreign Origin and non-JSON writes must be rejected.
    const foreign = await fetch(`${base}/api/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
      body: JSON.stringify({ name: "Bad", state: {} }),
    });
    assert.equal(foreign.status, 403);

    // Different localhost port Origin must also be rejected (prevents cross-port local CSRF).
    const otherLocalPort = await fetch(`${base}/api/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:9999" },
      body: JSON.stringify({ name: "Bad", state: {} }),
    });
    assert.equal(otherLocalPort.status, 403);

    // Valid IPv6 loopback Origin on matching port must be allowed.
    const ipv6Ok = await fetch(`${base}/api/health`, {
      headers: { Origin: `http://[::1]:${port}` },
    });
    assert.equal(ipv6Ok.status, 200);

    const wrongCt = await fetch(`${base}/api/templates`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ name: "Bad", state: {} }),
    });
    assert.equal(wrongCt.status, 415);

    // 12 concurrent saves must all succeed without losing records or colliding temp files.
    const burst = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        fetch(`${base}/api/templates`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: `Burst ${i}`, mode: "text", state: { mode: "text", i } }),
        })
      )
    );
    assert.ok(burst.every((r) => r.status === 200));
    const afterBurst = await (await fetch(`${base}/api/templates`)).json();
    assert.equal(afterBurst.templates.length, 12);

    // Bounded worker parses sparse A1:XFD1048576 .xlsx cleanly without hanging
    const xlsxBuf = makeTestXlsx();
    const xlRes = await fetch(`${base}/api/spreadsheet/parse`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: xlsxBuf,
    });
    assert.equal(xlRes.status, 200);
    const xlData = await xlRes.json();
    assert.equal(xlData.sheets.length, 1);
    assert.equal(xlData.sheets[0].name, "Cables");
    assert.equal(xlData.sheets[0].rowCount, 2);
    assert.match(xlData.sheets[0].csv, /SW1-P01,AP-LOBBY/);

    // Non-ZIP legacy/garbage payload returns 400
    const badXl = await fetch(`${base}/api/spreadsheet/parse`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: Buffer.from("not-an-xlsx"),
    });
    assert.equal(badXl.status, 400);

    // Corrupt templates.json must refuse writes (500) and never silently overwrite original bytes
    await fsp.writeFile(templatesFile, "{corrupt", "utf8");
    const corruptSave = await fetch(`${base}/api/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New", state: {} }),
    });
    assert.equal(corruptSave.status, 500);
    assert.equal(await fsp.readFile(templatesFile, "utf8"), "{corrupt");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
