import test from "node:test";
import assert from "node:assert/strict";
import {
  generateSequenceValues,
  parseDelimitedText,
  parseSelectionRanges,
  interpolateTemplate,
  expandBatchItems,
  expandBatchResult,
  buildStripCells,
} from "../public/js/sequence.js";

test("Single A/B reverses Text and Wire Wrap endpoints while keeping later lines", () => {
  const content = "Rack {seq}\nSwitch 2\n\nCable ID 7";
  const forward = "Rack 01\nSwitch 2\n\nCable ID 7";
  const reverse = "Switch 2\nRack 01\n\nCable ID 7";
  for (const mode of ["text", "wire-wrap"]) {
    const state = { mode, text: { content }, wireWrap: { text: content } };
    const ordinary = expandBatchResult(state);
    assert.deepEqual(ordinary.items.map((item) => item.primaryText), [forward]);

    state.batch = { mode: "single", singleReverseOtherEnd: true };
    const pair = expandBatchResult(state);
    assert.equal(pair.totalRequested, 2);
    assert.deepEqual(
      pair.items.map(({ index, primaryText, endTag, pairId }) => [index, primaryText, endTag, pairId]),
      [[0, forward, "A", 0], [1, reverse, "B⇄", 0]]
    );
  }
});

test("Single A/B swaps flag faces and requires two populated endpoints", () => {
  const batch = { mode: "single", singleReverseOtherEnd: true };
  const state = { mode: "flag", flag: { faceA: "Rack\nPort 1", faceB: "Switch 2" }, batch };
  const pair = expandBatchResult(state);
  assert.deepEqual(
    pair.items.map(({ primaryText, secondaryText }) => [primaryText, secondaryText]),
    [["Rack\nPort 1", "Switch 2"], ["Switch 2", "Rack\nPort 1"]]
  );

  for (const incomplete of [
    { ...state, flag: { ...state.flag, mirror: true } },
    { ...state, flag: { ...state.flag, faceB: " " } },
    { mode: "text", text: { content: "Rack\n \nCable ID 7" }, batch },
    { mode: "wire-wrap", wireWrap: { text: "Rack" }, batch },
  ]) {
    const result = expandBatchResult(incomplete);
    assert.ok(result.singlePairError);
    assert.equal(result.totalRequested, 0);
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].pairId, null);
  }
  for (const mode of ["patch-panel", "terminal-block"]) {
    const result = expandBatchResult({ mode, batch });
    assert.equal(result.totalRequested, 1);
    assert.equal(result.singlePairError, "");
  }
});

test("generateSequenceValues supports padded numeric, alpha, and hex sequences", () => {
  assert.deepEqual(
    generateSequenceValues({ type: "numeric", start: "1", count: 4, step: 2, padWidth: 3 }),
    ["001", "003", "005", "007"]
  );
  assert.deepEqual(
    generateSequenceValues({ type: "alpha-upper", start: "Y", count: 4, step: 1 }),
    ["Y", "Z", "AA", "AB"]
  );
  assert.deepEqual(
    generateSequenceValues({ type: "hex", start: "0E", count: 4, step: 1, padWidth: 2 }),
    ["0E", "0F", "10", "11"]
  );
});

test("parseDelimitedText parses RFC-4180 CSV with quotes and TSV from spreadsheets", () => {
  const csv = '\uFEFFCable,From,To\n"CBL,01","SW1 ""A""",AP-01\nCBL-02,SW1-B,AP-02\n';
  const res = parseDelimitedText(csv);
  assert.deepEqual(res.headers, ["Cable", "From", "To"]);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].Cable, "CBL,01");
  assert.equal(res.rows[0].From, 'SW1 "A"');
  assert.equal(res.rows[1].To, "AP-02");

  const tsv = "Port\tVLAN\nP01\t10\nP02\t20";
  const tsvRes = parseDelimitedText(tsv);
  assert.equal(tsvRes.delimiter, "\t");
  assert.equal(tsvRes.rows.length, 2);
  assert.equal(tsvRes.rows[1].VLAN, "20");
});

test("interpolateTemplate expands sequence and case-insensitive column tokens", () => {
  const out = interpolateTemplate("{{cable}} / {seq}-{seq2}", {
    Cable: "CBL-09",
    cable: "CBL-09",
    seq: "01",
    seq2: "B",
  });
  assert.equal(out, "CBL-09 / 01-B");
});

test("expandBatchItems handles nested dual sequences and CSV strip-cell filling", () => {
  const nestedItems = expandBatchItems({
    mode: "wire-wrap",
    wireWrap: { text: "R{seq}-P{seq2}" },
    batch: {
      mode: "sequence",
      seq1: { type: "numeric", start: "1", count: 2, step: 1, padWidth: 2 },
      useSeq2: true,
      seq2: { type: "alpha-upper", start: "A", count: 2, step: 1, padWidth: 0 },
      combine: "nested",
    },
  });
  assert.deepEqual(
    nestedItems.map((i) => i.primaryText),
    ["R01-PA", "R01-PB", "R02-PA", "R02-PB"]
  );

  const csvStrips = expandBatchItems({
    mode: "patch-panel",
    patchPanel: { count: 2 },
    batch: {
      mode: "csv",
      csvText: "Port,VLAN\nA01,10\nA02,10\nA03,20",
      csvHasHeader: true,
      csvFillStripCells: true,
      csvStripColumn: "Port",
      csvStripSubColumn: "VLAN",
    },
  });
  assert.equal(csvStrips.length, 2);
  assert.deepEqual(csvStrips[0].cells, [
    { top: "A01", bottom: "10" },
    { top: "A02", bottom: "10" },
  ]);
  assert.deepEqual(csvStrips[1].cells, [
    { top: "A03", bottom: "20" },
    { top: "", bottom: "" },
  ]);
});

test("buildStripCells continues numbering across batch strips when enabled", () => {
  const strip0 = buildStripCells(
    { count: 3, prefix: "P", startNumber: 1, step: 1, padWidth: 2, continueAcrossBatch: true },
    {},
    0
  );
  const strip1 = buildStripCells(
    { count: 3, prefix: "P", startNumber: 1, step: 1, padWidth: 2, continueAcrossBatch: true },
    {},
    1
  );
  assert.deepEqual(strip0.map((c) => c.top), ["P01", "P02", "P03"]);
  assert.deepEqual(strip1.map((c) => c.top), ["P04", "P05", "P06"]);

  // Explicit zero startNumber must be preserved rather than falling back to 1.
  const zeroStart = buildStripCells({ count: 2, prefix: "P", startNumber: 0, padWidth: 2 }, {}, 0);
  assert.deepEqual(zeroStart.map((c) => c.top), ["P00", "P01"]);
});

test("sequence and CSV edge cases: non-finite alpha, quoted delimiter, and {{seq}} column", () => {
  const safeAlpha = generateSequenceValues({ type: "alpha-upper", start: "1e309", count: 2 });
  assert.equal(safeAlpha.length, 2);

  const semi = parseDelimitedText('"Rack, room, row";Port\n"A,B,C";P01\n');
  assert.equal(semi.delimiter, ";");
  assert.deepEqual(semi.headers, ["Rack, room, row", "Port"]);
  assert.equal(semi.rows[0].Port, "P01");

  const items = expandBatchItems({
    mode: "text",
    text: { content: "{{seq}} / {seq}" },
    batch: {
      mode: "csv",
      csvText: "seq,Name\nCUSTOM-9,Alpha\nCUSTOM-10,Beta",
      csvHasHeader: true,
    },
  });
  assert.deepEqual(
    items.map((i) => i.primaryText),
    ["CUSTOM-9 / 01", "CUSTOM-10 / 02"]
  );
});

test("CSV Line 1 / Line 2 mapping and reverse-for-other-end pairing (paired and grouped)", () => {
  const baseBatch = {
    mode: "csv",
    csvText: "From,To\nSW1-P01,AP-01\nSW1-P02,AP-02",
    csvHasHeader: true,
    csvLine1Col: "From",
    csvLine2Col: "To",
    csvLine1Prefix: "",
    csvLine2Prefix: "",
    csvReverseOtherEnd: true,
  };

  const paired = expandBatchItems({
    mode: "wire-wrap",
    wireWrap: { text: "" },
    batch: { ...baseBatch, csvPairOrder: "paired" },
  });
  assert.deepEqual(
    paired.map((i) => i.primaryText),
    ["SW1-P01\nAP-01", "AP-01\nSW1-P01", "SW1-P02\nAP-02", "AP-02\nSW1-P02"]
  );

  const grouped = expandBatchItems({
    mode: "text",
    text: { content: "" },
    batch: {
      ...baseBatch,
      csvLine1Prefix: "HERE: ",
      csvLine2Prefix: "TO: ",
      csvPairOrder: "grouped",
    },
  });
  assert.deepEqual(
    grouped.map((i) => i.primaryText),
    [
      "HERE: SW1-P01\nTO: AP-01",
      "HERE: SW1-P02\nTO: AP-02",
      "HERE: AP-01\nTO: SW1-P01",
      "HERE: AP-02\nTO: SW1-P02",
    ]
  );

  const flags = expandBatchItems({
    mode: "flag",
    flag: { faceA: "", faceB: "", mirror: false },
    batch: { ...baseBatch, csvPairOrder: "paired" },
  });
  assert.deepEqual(
    flags.map((i) => [i.primaryText, i.secondaryText]),
    [
      ["SW1-P01", "AP-01"],
      ["AP-01", "SW1-P01"],
      ["SW1-P02", "AP-02"],
      ["AP-02", "SW1-P02"],
    ]
  );
});

test("parseSelectionRanges parses single indices, reversed ranges, and clamps to maxCount", () => {
  const picked = parseSelectionRanges("1-3, 10, 15-12, 999, 0", 20);
  assert.deepEqual(
    Array.from(picked).sort((a, b) => a - b),
    [0, 1, 2, 9, 11, 12, 13, 14]
  );
});

test("adversarial sequence/CSV fixes: duplicate headers, line-2-only fallback, and safe-int overflow", () => {
  const dup = parseDelimitedText("Port,Port\nSW1,AP1\n");
  assert.deepEqual(dup.headers, ["Port", "Port (2)"]);
  assert.equal(dup.rows[0]["Port"], "SW1");
  assert.equal(dup.rows[0]["Port (2)"], "AP1");

  const line2Only = expandBatchItems({
    mode: "text",
    text: { content: "CABLING" },
    batch: {
      mode: "csv",
      csvText: "From,To\nSW1,AP1",
      csvHasHeader: true,
      csvLine1Col: "",
      csvLine2Col: "To",
      csvReverseOtherEnd: true,
      csvPairOrder: "paired",
    },
  });
  assert.deepEqual(
    line2Only.map((i) => i.primaryText),
    ["CABLING\nAP1", "AP1\nCABLING"]
  );

  // Unsafe integer overflow stops cleanly instead of repeating duplicate IDs
  const nearMax = generateSequenceValues({
    type: "numeric",
    start: String(Number.MAX_SAFE_INTEGER),
    count: 3,
    step: 1,
  });
  assert.deepEqual(nearMax, [String(Number.MAX_SAFE_INTEGER)]);
});

test("date/time tokens and Express Labels parity modes expand cleanly", () => {
  const fixedNow = new Date(2026, 11, 7, 14, 5, 0);
  assert.equal(
    interpolateTemplate("{iso-date} {date} {time} {datetime}", { now: fixedNow }),
    "2026-12-07 12/07/2026 14:05 2026-12-07 14:05"
  );

  const bcItems = expandBatchItems({
    mode: "barcode",
    barcode: { value: "ASSET-{seq}", labelText: "RACK-{seq}" },
    batch: { mode: "sequence", seq1: { type: "numeric", start: "1", count: 2, step: 1, padWidth: 3 } },
  });
  assert.deepEqual(
    bcItems.map((i) => [i.primaryText, i.secondaryText]),
    [["ASSET-001", "RACK-001"], ["ASSET-002", "RACK-002"]]
  );

  const sleevePair = expandBatchResult({
    mode: "sleeve",
    sleeve: { text: "END-A\nEND-B" },
    batch: { mode: "single", singleReverseOtherEnd: true },
  });
  assert.equal(sleevePair.items.length, 2);
  assert.equal(sleevePair.items[1].primaryText, "END-B\nEND-A");

  const breaker = expandBatchItems({
    mode: "breaker-box",
    breakerBox: { count: 3, prefix: "CKT ", startNumber: 1, step: 2, subLabelTemplate: "20A" },
    batch: { mode: "single" },
  });
  assert.deepEqual(
    breaker[0].cells.map((c) => `${c.top}/${c.bottom}`),
    ["CKT 1/20A", "CKT 3/20A", "CKT 5/20A"]
  );

  const pipe = expandBatchItems({
    mode: "pipe-marker",
    pipeMarker: { text: "FIBER", subText: "MAIN" },
    batch: { mode: "single" },
  });
  assert.equal(pipe[0].primaryText, "FIBER");
  assert.equal(pipe[0].secondaryText, "MAIN");

  const safety = expandBatchItems({
    mode: "safety",
    safety: { header: "DANGER", message: "-48 VDC" },
    batch: { mode: "single" },
  });
  assert.equal(safety[0].secondaryText, "DANGER");
  assert.equal(safety[0].primaryText, "-48 VDC");
});
