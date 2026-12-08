import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveActiveSupply,
  resolveLiveCartridge,
  resolvePresetSupply,
  suppliesDifferMaterially,
  evaluateSupplyCompatibility,
  estimateRemainingSupply,
  parseDimensionsString,
  DEFAULT_M211_DPI,
} from "../public/js/supplies.js";

test("parseDimensionsString handles object, SDK 1/10000-inch zone array, and string forms", () => {
  assert.deepEqual(parseDimensionsString({ width: 0.75, height: 1.25 }), {
    width: 0.75,
    height: 1.25,
  });
  assert.deepEqual(parseDimensionsString([{ Width: "7500", Height: "10000" }]), {
    width: 0.75,
    height: 1.0,
  });
  assert.deepEqual(parseDimensionsString([{ Width: 0.75, Height: 1.5 }]), {
    width: 0.75,
    height: 1.5,
  });
  assert.deepEqual(parseDimensionsString('0.75" x 1.50"'), {
    width: 0.75,
    height: 1.5,
  });
  assert.equal(parseDimensionsString("invalid"), null);
});

test("resolveActiveSupply falls back to preset when disconnected", () => {
  const supply = resolveActiveSupply({ connected: false }, "M21-500-595-YL", 2.5);
  assert.equal(supply.source, "preset");
  assert.equal(supply.tapeHeightIn, 0.5);
  assert.equal(supply.labelLengthIn, 2.5);
  assert.equal(supply.dpi, DEFAULT_M211_DPI);
  assert.equal(supply.bgColor, "#f7e043");
});

test("resolveActiveSupply locks to live connected M211 die-cut supply", () => {
  const supply = resolveActiveSupply(
    {
      connected: true,
      isSupplyValid: true,
      supplyName: "M21-1250-427",
      supplyWidth: 0.75,
      supplyHeight: 1.25,
      mediaIsDieCut: true,
      dotsPerInch: 203,
    },
    "M21-500-595-WT",
    3.0
  );
  assert.equal(supply.source, "printer");
  assert.equal(supply.isDieCut, true);
  assert.equal(supply.isSelfLam, true);
  assert.equal(supply.tapeHeightIn, 0.75);
  assert.equal(supply.labelLengthIn, 1.25);
});

test("estimateRemainingSupply uses 0.87\" M211 overhead and treats blank strings as unknown", () => {
  const contSupply = resolveActiveSupply({ connected: false }, "M21-750-595-WT", 3.5);
  // 252 in roll at 8% remaining = 20.16 in; 3.5" + 0.87" M211 overhead = 4.37 in -> 4 labels left (triggers <=4 stop!)
  const lowEst = estimateRemainingSupply(contSupply, 8, 3.5);
  assert.equal(lowEst.available, true);
  assert.equal(lowEst.labelsRemaining, 4);

  const highEst = estimateRemainingSupply(contSupply, 50, 2.0);
  assert.equal(highEst.available, true);
  assert.equal(highEst.labelsRemaining, 43);

  // M21-1500-427 is a continuous 14-ft self-laminating roll
  const selfLam = resolveActiveSupply({ connected: false }, "M21-1500-427", 1.5);
  assert.equal(selfLam.isDieCut, false);
  assert.equal(selfLam.isSelfLam, true);

  // Blank or whitespace strings from SDK initialization must NOT become 0% empty cartridge
  assert.equal(estimateRemainingSupply(contSupply, "", 2.0).available, false);
  assert.equal(estimateRemainingSupply(contSupply, "   ", 2.0).available, false);
  assert.equal(estimateRemainingSupply(contSupply, null, 2.0).available, false);
});

test("resolveActiveSupply recognizes live M21-750-427 even when SDK leaves isSupplyValid false", () => {
  const live = resolveActiveSupply(
    {
      connected: true,
      isSupplyValid: false,
      supplyName: "M21-750-427",
      supplyWidth: 0.75,
      supplyHeight: 0.5,
      zoneDimensions: [{ Width: "2550", Height: "5000", OffsetX: "1200", OffsetY: "0" }],
      mediaIsDieCut: false,
      dotsPerInch: 203,
    },
    "M21-750-595-WT",
    2.5
  );
  assert.equal(live.source, "printer");
  assert.equal(live.name, "M21-750-427");
  assert.equal(live.tapeHeightIn, 0.75);
  assert.equal(live.isSelfLam, true);
  assert.equal(live.printableHeightIn, 0.255);
});

test("PermaSleeve is not misclassified as self-lam, wide self-lam keeps full width, and die-cut self-lam avoids double-crop", () => {
  const sleeve = resolveLiveCartridge(
    {
      connected: true,
      supplyName: "M21-375-C-342",
      supplyWidth: 0.645,
      supplyHeight: 0.5,
      zoneDimensions: [{ Width: "5700", Height: "5000" }],
      mediaIsDieCut: false,
    },
    1.5
  );
  assert.equal(sleeve.isPermaSleeve, true);
  assert.equal(sleeve.isSelfLam, false);
  assert.equal(sleeve.tapeHeightIn, 0.645);

  const wideSelfLam = resolveLiveCartridge(
    {
      connected: true,
      supplyName: "M21-1000-427",
      supplyWidth: 1.0,
      supplyHeight: 0.5,
      zoneDimensions: [{ Width: "3750", Height: "5000" }],
      mediaIsDieCut: false,
    },
    1.5
  );
  assert.equal(wideSelfLam.tapeHeightIn, 1.0);
  assert.equal(wideSelfLam.isSelfLam, true);
  assert.equal(wideSelfLam.printableHeightIn, 0.375);

  const dieCutSelfLam = resolveLiveCartridge(
    {
      connected: true,
      supplyName: "M21-11-427",
      supplyWidth: 0.75,
      supplyHeight: 0.5,
      zoneDimensions: [{ Width: "3700", Height: "5000" }],
      mediaIsDieCut: true,
    },
    2.0
  );
  assert.equal(dieCutSelfLam.isDieCut, true);
  assert.equal(dieCutSelfLam.isSelfLam, true);
  assert.equal(dieCutSelfLam.tapeHeightIn, 0.75);
  assert.equal(dieCutSelfLam.labelLengthIn, 0.5);
  assert.ok(dieCutSelfLam.printableHeightIn > 0.35 && dieCutSelfLam.printableHeightIn < 0.39);
});

test("cartridge swap mismatch detection and compatibility evaluation catch type/offset/mode changes", () => {
  const prev = resolvePresetSupply("M21-750-427", 1.5);
  const next = resolvePresetSupply("M21-500-595-WT", 2.0);
  assert.equal(suppliesDifferMaterially(prev, next), true);
  assert.equal(suppliesDifferMaterially(prev, resolvePresetSupply("M21-750-427", 2.0)), false);

  const compat = evaluateSupplyCompatibility(
    { mode: "text", print: { xOffset: -0.12 } },
    next,
    prev
  );
  assert.equal(compat.compatible, true);
  assert.ok(compat.changes.some((c) => /0\.75".*0\.50"/.test(c)));
  assert.ok(compat.changes.some((c) => /-0\.12".*0\.00"/.test(c)));

  const dieCut = resolvePresetSupply("M21-11-499", 1.0);
  const stripCompat = evaluateSupplyCompatibility({ mode: "patch-panel", print: { xOffset: 0 } }, dieCut, prev);
  assert.equal(stripCompat.compatible, false);
  assert.equal(stripCompat.recommendedMode, "text");
  assert.ok(stripCompat.warnings.length > 0);

  // Ordinary die-cut with 0.75" cross-tape width and 0.50" feed length must NOT transpose axes
  const wideShortDieCut = resolveLiveCartridge(
    {
      connected: true,
      supplyName: "M21-CUSTOM-DIE",
      supplyWidth: 0.75,
      supplyHeight: 0.5,
      mediaIsDieCut: true,
    },
    1.0
  );
  assert.equal(wideShortDieCut.tapeHeightIn, 0.75);
  assert.equal(wideShortDieCut.labelLengthIn, 0.5);

  // Same SKU with different measured printable band height must be flagged as materially different
  const bandA = { ...prev, printableHeightIn: 0.255 };
  const bandB = { ...prev, printableHeightIn: 0.375 };
  assert.equal(suppliesDifferMaterially(bandA, bandB), true);

  // Live M21-1500-427 with OffsetX=8100 must match its preset without looping Adapt AND apply calibrated X = -0.85"
  const live1500 = resolveLiveCartridge(
    {
      connected: true,
      supplyName: "M21-1500-427",
      supplyWidth: 1.5,
      supplyHeight: 0.5,
      zoneDimensions: [{ Width: "5000", Height: "5000", OffsetX: "8100", OffsetY: "0" }],
      mediaIsDieCut: false,
      dotsPerInch: 203,
    },
    2.0
  );
  const preset1500 = resolvePresetSupply("M21-1500-427", 2.0);
  assert.equal(suppliesDifferMaterially(preset1500, live1500), false);
  assert.equal(live1500.defaultXOffset, -0.85);
  assert.equal(preset1500.defaultXOffset, -0.85);

  // Unknown continuous self-lam SKU still auto-neutralizes SDK OffsetX
  const customSelfLam = resolveLiveCartridge(
    {
      connected: true,
      supplyName: "M21-9999-427",
      supplyWidth: 1.25,
      supplyHeight: 0.5,
      zoneDimensions: [{ Width: "4300", Height: "5000", OffsetX: "7600", OffsetY: "0" }],
      mediaIsDieCut: false,
      dotsPerInch: 203,
    },
    2.0
  );
  assert.equal(customSelfLam.defaultXOffset, -0.76);
});
