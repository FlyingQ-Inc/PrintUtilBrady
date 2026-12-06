import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveActiveSupply,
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
