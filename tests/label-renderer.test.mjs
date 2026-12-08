import test from "node:test";
import assert from "node:assert/strict";
import {
  WIDTH_SCALE_OPTIONS,
  normalizeWidthScale,
  computeLabelDimensionsIn,
  renderLabelToCanvas,
} from "../public/js/label-renderer.js";
import { resolvePresetSupply } from "../public/js/supplies.js";

function createMockCanvas() {
  const ops = [];
  let currentFontSize = 16;
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    textBaseline: "middle",
    textAlign: "center",
    set font(val) {
      const m = String(val).match(/(\d+(?:\.\d+)?)px/);
      if (m) currentFontSize = Number(m[1]);
    },
    get font() {
      return `${currentFontSize}px sans-serif`;
    },
    save() { ops.push({ op: "save" }); },
    restore() { ops.push({ op: "restore" }); },
    beginPath() {},
    rect() {},
    clip() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    setLineDash() {},
    strokeRect() {},
    roundRect() {},
    fillRect() {},
    translate(x, y) { ops.push({ op: "translate", x, y }); },
    rotate(r) { ops.push({ op: "rotate", r }); },
    scale(sx, sy) { ops.push({ op: "scale", sx, sy }); },
    measureText(text) {
      return { width: String(text || "").length * currentFontSize * 0.6 };
    },
    fillText(text, x, y) { ops.push({ op: "fillText", text, x, y, fontSize: currentFontSize }); },
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext() { return ctx; },
  };
  return { canvas, ops };
}

test("normalizeWidthScale handles all 5 Express Labels stops and clamps out-of-range values", () => {
  assert.deepEqual(WIDTH_SCALE_OPTIONS, [0.5, 0.75, 1.0, 1.25, 1.5]);
  assert.equal(normalizeWidthScale(0.5), 0.5);
  assert.equal(normalizeWidthScale(0.75), 0.75);
  assert.equal(normalizeWidthScale(1), 1.0);
  assert.equal(normalizeWidthScale(1.25), 1.25);
  assert.equal(normalizeWidthScale(1.5), 1.5);
  assert.equal(normalizeWidthScale(0.2), 0.5);
  assert.equal(normalizeWidthScale(2.5), 1.5);
  assert.equal(normalizeWidthScale("bad"), 1.0);
  assert.equal(normalizeWidthScale(undefined), 1.0);
});

test("widthScale proportionally reduces Auto Length tape use at 50%/75% and expands at 125%/150%", () => {
  const supply = resolvePresetSupply("M21-1500-427", 1.5);
  const baseState = {
    mode: "text",
    selfLamZone: "auto",
    text: {
      content: "RACK-A1 / SW-CORE-01\nUPLINK PORT 01",
      autoLength: true,
      autoFit: true,
      fontFamily: "sans",
      bold: true,
      border: "none",
    },
  };

  const w50 = computeLabelDimensionsIn({ ...baseState, widthScale: 0.5 }, supply).widthIn;
  const w75 = computeLabelDimensionsIn({ ...baseState, widthScale: 0.75 }, supply).widthIn;
  const w100 = computeLabelDimensionsIn({ ...baseState, widthScale: 1.0 }, supply).widthIn;
  const w125 = computeLabelDimensionsIn({ ...baseState, widthScale: 1.25 }, supply).widthIn;
  const w150 = computeLabelDimensionsIn({ ...baseState, widthScale: 1.5 }, supply).widthIn;

  assert.ok(w50 < w75 && w75 < w100 && w100 < w125 && w125 < w150, `Expected monotonic lengths: ${w50}, ${w75}, ${w100}, ${w125}, ${w150}`);
  // 50% width should cut total label length by at least 40% (accounting for 0.06" side padding)
  assert.ok(w50 < w100 * 0.58, `Expected 50% width (${w50}) to cut length near half of 100% (${w100})`);
  assert.ok(w75 < w100 * 0.80, `Expected 75% width (${w75}) to cut length near 25% of 100% (${w100})`);

  // Per-label item override should take precedence over global widthScale
  const overridden = computeLabelDimensionsIn(
    { ...baseState, widthScale: 1.0 },
    supply,
    { primaryText: baseState.text.content, override: { widthScale: 0.5 } }
  ).widthIn;
  assert.equal(overridden, w50);
});

test("renderLabelToCanvas applies horizontal ctx.scale and increases readable font height on fixed-width labels", () => {
  const supply = resolvePresetSupply("M21-750-595-WT", 1.5);
  const fixedState = {
    mode: "text",
    layoutFit: "scale-each",
    lineBalance: "auto",
    text: {
      content: "LONG-DISTRIBUTION-PANEL-FEED-01",
      autoLength: false,
      lengthIn: 1.5,
      autoFit: true,
      fontFamily: "sans",
      bold: true,
      align: "center",
      valign: "middle",
    },
  };

  const normal = createMockCanvas();
  const m100 = renderLabelToCanvas(normal.canvas, { ...fixedState, widthScale: 1.0 }, supply, null, { previewScale: 1 });
  assert.equal(m100.widthScale, 1.0);
  assert.equal(normal.ops.some((o) => o.op === "scale"), false);

  const condensed = createMockCanvas();
  const m50 = renderLabelToCanvas(condensed.canvas, { ...fixedState, widthScale: 0.5 }, supply, null, { previewScale: 1 });
  assert.equal(m50.widthScale, 0.5);
  assert.ok(condensed.ops.some((o) => o.op === "scale" && o.sx === 0.5 && o.sy === 1));
  assert.ok(
    m50.minFontPt > m100.minFontPt,
    `Expected 50% width (${m50.minFontPt}pt) to allow taller text than 100% (${m100.minFontPt}pt) in fixed 1.5" label`
  );

  // Also verify scale applies in patch-panel mode
  const patchMock = createMockCanvas();
  const patchMetrics = renderLabelToCanvas(
    patchMock.canvas,
    {
      mode: "patch-panel",
      widthScale: 0.75,
      patchPanel: { count: 4, pitchMm: 15, separators: "lines", outerBorder: true },
    },
    supply,
    { cells: [{ top: "SW01-P01", bottom: "" }, { top: "SW01-P02", bottom: "" }] },
    { previewScale: 1 }
  );
  assert.equal(patchMetrics.widthScale, 0.75);
  assert.ok(patchMock.ops.some((o) => o.op === "scale" && o.sx === 0.75 && o.sy === 1));
});
