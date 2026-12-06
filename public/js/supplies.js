// Catalog of common Brady M21 / M211 cartridges and live-supply resolution helpers.

export const MM_PER_INCH = 25.4;
export const DEFAULT_M211_DPI = 203;
// Installed Brady M211 SDK calculates ~0.87" continuous header/trailer feed allowance per cut label.
export const CONTINUOUS_CUT_OVERHEAD_IN = 0.87;

export const M21_SUPPLY_PRESETS = [
  {
    id: "M21-750-595-WT",
    name: "M21-750-595-WT",
    label: '0.75" (19mm) Vinyl — White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 252, // 21 ft
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 2.5,
  },
  {
    id: "M21-750-595-YL",
    name: "M21-750-595-YL",
    label: '0.75" (19mm) Vinyl — Yellow (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#f7e043",
    fgColor: "#000000",
    defaultLengthIn: 2.5,
  },
  {
    id: "M21-500-595-WT",
    name: "M21-500-595-WT",
    label: '0.50" (12.7mm) Vinyl — White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.5,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 2.0,
  },
  {
    id: "M21-500-595-YL",
    name: "M21-500-595-YL",
    label: '0.50" (12.7mm) Vinyl — Yellow (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.5,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#f7e043",
    fgColor: "#000000",
    defaultLengthIn: 2.0,
  },
  {
    id: "M21-375-595-WT",
    name: "M21-375-595-WT",
    label: '0.375" (9.5mm) Vinyl — White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.375,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.75,
  },
  {
    id: "M21-250-595-WT",
    name: "M21-250-595-WT",
    label: '0.25" (6.4mm) Vinyl — White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.25,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
  {
    id: "M21-750-499",
    name: "M21-750-499",
    label: '0.75" (19mm) Nylon Cloth — White (Continuous)',
    material: "B-499 Nylon Cloth",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 192, // 16 ft
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#faf9f5",
    fgColor: "#000000",
    defaultLengthIn: 2.5,
  },
  {
    id: "M21-500-499",
    name: "M21-500-499",
    label: '0.50" (12.7mm) Nylon Cloth — White (Continuous)',
    material: "B-499 Nylon Cloth",
    tapeHeightIn: 0.5,
    dieCutLengthIn: null,
    totalRollIn: 192,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#faf9f5",
    fgColor: "#000000",
    defaultLengthIn: 2.0,
  },
  {
    id: "M21-375-499",
    name: "M21-375-499",
    label: '0.375" (9.5mm) Nylon Cloth — White (Continuous)',
    material: "B-499 Nylon Cloth",
    tapeHeightIn: 0.375,
    dieCutLengthIn: null,
    totalRollIn: 192,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#faf9f5",
    fgColor: "#000000",
    defaultLengthIn: 1.75,
  },
  {
    id: "M21-750-427",
    name: "M21-750-427",
    label: '0.75" (14 ft) Self-Lam Wire Wrap (Continuous)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 168, // 14 ft continuous self-lam
    totalLabels: null,
    isDieCut: false,
    isSelfLam: true,
    printZoneRatio: 0.5,
    defaultXOffset: -0.12, // Hardware-verified center alignment into M21-750-427 white band on M211
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.0,
  },
  {
    id: "M21-1000-427",
    name: "M21-1000-427",
    label: '1.00" (14 ft) Self-Lam Wire Wrap (Continuous)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 168,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: true,
    printZoneRatio: 0.375,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.0,
  },
  {
    id: "M21-1250-427",
    name: "M21-1250-427",
    label: '1.25" (14 ft) Self-Lam Wire Wrap (Continuous)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 168,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: true,
    printZoneRatio: 0.4,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.25,
  },
  {
    id: "M21-1500-427",
    name: "M21-1500-427",
    label: '1.50" (14 ft) Self-Lam Wire Wrap (Continuous)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 168,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: true,
    printZoneRatio: 0.333,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
  {
    id: "M21-375-C-342",
    name: "M21-375-C-342",
    label: '0.375" PermaSleeve Heat-Shrink (Continuous)',
    material: "B-342 Polyolefin",
    tapeHeightIn: 0.375,
    dieCutLengthIn: null,
    totalRollIn: 84, // 7 ft
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
  {
    id: "M21-500-C-342",
    name: "M21-500-C-342",
    label: '0.50" PermaSleeve Heat-Shrink (Continuous)',
    material: "B-342 Polyolefin",
    tapeHeightIn: 0.5,
    dieCutLengthIn: null,
    totalRollIn: 84,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
];

export const WIRE_GAUGE_PRESETS = [
  { id: "cat6", label: "Cat6 / Cat6A (6.2mm OD)", odMm: 6.2, recommendedLengthIn: 1.25 },
  { id: "cat5e", label: "Cat5e (5.2mm OD)", odMm: 5.2, recommendedLengthIn: 1.0 },
  { id: "fiber-2mm", label: "Fiber Simplex (2.0mm OD)", odMm: 2.0, recommendedLengthIn: 0.75 },
  { id: "fiber-3mm", label: "Fiber Duplex (3.0mm OD)", odMm: 3.0, recommendedLengthIn: 0.85 },
  { id: "awg12", label: "12 AWG THHN (3.3mm OD)", odMm: 3.3, recommendedLengthIn: 0.85 },
  { id: "awg14", label: "14 AWG THHN (2.8mm OD)", odMm: 2.8, recommendedLengthIn: 0.8 },
  { id: "awg18", label: "18 AWG Control (2.2mm OD)", odMm: 2.2, recommendedLengthIn: 0.75 },
  { id: "coax-rg6", label: "RG6 Coax (6.9mm OD)", odMm: 6.9, recommendedLengthIn: 1.4 },
  { id: "power-10mm", label: "Power Cord (10.0mm OD)", odMm: 10.0, recommendedLengthIn: 1.75 },
  { id: "custom", label: "Custom Cable OD", odMm: 6.0, recommendedLengthIn: 1.25 },
];

export function inToMm(inches) {
  return Number(inches) * MM_PER_INCH;
}

export function mmToIn(mm) {
  return Number(mm) / MM_PER_INCH;
}

export function formatDim(inches, unit = "in") {
  if (!Number.isFinite(inches)) return "—";
  if (unit === "mm") return `${inToMm(inches).toFixed(1)} mm`;
  return `${Number(inches).toFixed(2)}"`;
}

export function parseDimensionsString(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const parsed = parseDimensionsString(entry);
      if (parsed) return parsed;
    }
    return null;
  }
  if (typeof raw === "object") {
    const isSdkCapitalized = "Width" in raw || "Height" in raw;
    let w = Number(raw.width ?? raw.Width ?? raw.w);
    let h = Number(raw.height ?? raw.Height ?? raw.h);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
      return null;
    }
    // Brady SDK printable-zone arrays report dimensions in 1/10,000th-inch units (e.g. "7500" -> 0.75").
    if (isSdkCapitalized && (w > 50 || h > 50)) {
      w = w / 10000;
      h = h / 10000;
    }
    if (w <= 0 || h <= 0 || w > 30 || h > 30) {
      return null;
    }
    return { width: w, height: h };
  }
  if (typeof raw === "string") {
    const nums = raw.match(/\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 2) {
      const w = Number(nums[0]);
      const h = Number(nums[1]);
      if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 && w <= 30 && h <= 30) {
        return { width: w, height: h };
      }
    }
  }
  return null;
}

export function normalizePercentage(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return n;
}

export function findPresetBySupplyName(supplyName) {
  if (!supplyName || typeof supplyName !== "string") return null;
  const normalized = supplyName.trim().toUpperCase();
  const exact = M21_SUPPLY_PRESETS.find(
    (p) => p.name.toUpperCase() === normalized || p.id.toUpperCase() === normalized
  );
  if (exact) return exact;
  return (
    M21_SUPPLY_PRESETS.find((p) => normalized.includes(p.name.toUpperCase())) ||
    null
  );
}

/**
 * Resolves the active physical label dimensions (in inches and dots) using either:
 * 1) Live connected Brady M211 cartridge data (when connected and valid), or
 * 2) The user's selected offline preset.
 */
export function resolveActiveSupply(livePrinter, selectedPresetId, requestedLengthIn) {
  const fallback =
    M21_SUPPLY_PRESETS.find((p) => p.id === selectedPresetId) ||
    M21_SUPPLY_PRESETS[0];

  const liveValid =
    Boolean(livePrinter?.connected) &&
    Boolean(
      livePrinter?.supplyName ||
        Number(livePrinter?.supplyWidth) > 0 ||
        Number(livePrinter?.supplyHeight) > 0
    );

  if (!liveValid) {
    const lengthIn = fallback.isDieCut
      ? fallback.dieCutLengthIn
      : Math.max(0.4, Math.min(24, Number(requestedLengthIn) || fallback.defaultLengthIn));
    return {
      source: "preset",
      id: fallback.id,
      name: fallback.name,
      material: fallback.material,
      isDieCut: fallback.isDieCut,
      isSelfLam: fallback.isSelfLam,
      printZoneRatio: fallback.printZoneRatio,
      defaultXOffset: fallback.defaultXOffset || 0,
      printableHeightIn: fallback.isSelfLam
        ? Number((fallback.tapeHeightIn * (fallback.printZoneRatio || 0.5)).toFixed(4))
        : fallback.tapeHeightIn,
      totalRollIn: fallback.totalRollIn || 192,
      totalLabels: fallback.totalLabels || null,
      tapeHeightIn: fallback.tapeHeightIn,
      labelLengthIn: lengthIn,
      dpi: DEFAULT_M211_DPI,
      bgColor: fallback.bgColor,
      fgColor: fallback.fgColor,
      widthPx: Math.max(40, Math.round(lengthIn * DEFAULT_M211_DPI)),
      heightPx: Math.max(32, Math.round(fallback.tapeHeightIn * DEFAULT_M211_DPI)),
    };
  }

  const matchedPreset = findPresetBySupplyName(livePrinter.supplyName);
  const dpi = Number(livePrinter.dotsPerInch) > 0 ? Number(livePrinter.dotsPerInch) : DEFAULT_M211_DPI;
  const isDieCut = Boolean(livePrinter.mediaIsDieCut);
  const zone = parseDimensionsString(livePrinter.zoneDimensions);
  const rawW = Number(livePrinter.supplyWidth) || zone?.width || matchedPreset?.tapeHeightIn || 0.75;
  const rawH = Number(livePrinter.supplyHeight) || zone?.height || matchedPreset?.dieCutLengthIn || 0;

  let tapeHeightIn;
  let labelLengthIn;

  if (isDieCut) {
    // Die-cut cartridges have fixed printable dimensions; use zoneDimensions when provided.
    const w = zone?.width || rawW;
    const h = zone?.height || rawH || matchedPreset?.dieCutLengthIn || 1.0;
    // Keep landscape preview consistent (tape height <= 0.75" on M211).
    if (w <= 0.8 && h >= w) {
      tapeHeightIn = w;
      labelLengthIn = h;
    } else {
      tapeHeightIn = Math.min(h, 0.8);
      labelLengthIn = w;
    }
  } else {
    // Continuous tape: on M211, supplyWidth is the cross-tape cartridge width (e.g. 0.75" on M21-750-427),
    // while supplyHeight may report a nominal feed increment (e.g. 0.5"). Prefer supplyWidth when valid.
    tapeHeightIn =
      rawW > 0 && rawW <= 0.85
        ? rawW
        : matchedPreset?.tapeHeightIn ||
          (rawH > 0 && rawH <= 0.85 ? rawH : 0.75);
    labelLengthIn = Math.max(
      0.4,
      Math.min(24, Number(requestedLengthIn) || matchedPreset?.defaultLengthIn || 2.0)
    );
  }

  const name = livePrinter.supplyName || matchedPreset?.name || "Detected M211 Cartridge";
  // Detect self-lam either by SKU (427) or when SDK reports a printable zone height narrower than full tape height.
  const zoneMinor = zone ? Math.min(zone.width, zone.height) : 0;
  const zoneIndicatesSelfLam =
    !isDieCut && zoneMinor > 0 && zoneMinor < tapeHeightIn * 0.85;
  const isSelfLam =
    Boolean(matchedPreset?.isSelfLam) || /427/i.test(name) || zoneIndicatesSelfLam;
  const printZoneRatio = zoneIndicatesSelfLam
    ? Math.max(0.25, Math.min(0.85, zoneMinor / tapeHeightIn))
    : matchedPreset?.printZoneRatio ?? (isSelfLam ? 0.5 : 1.0);
  const printableHeightIn = isSelfLam
    ? Number((tapeHeightIn * printZoneRatio).toFixed(4))
    : tapeHeightIn;
  const inferRollIn = () => {
    if (matchedPreset?.totalRollIn) return matchedPreset.totalRollIn;
    if (/595/i.test(name)) return 252; // 21 ft B-595 vinyl
    if (/499/i.test(name)) return 192; // 16 ft B-499 nylon
    if (/427/i.test(name)) return 168; // 14 ft B-427 self-lam
    if (/342/i.test(name)) return 84;  // 7 ft B-342 heat-shrink
    return 192;
  };

  return {
    source: "printer",
    id: name,
    name,
    material: matchedPreset?.material || (isSelfLam ? "B-427 Self-Lam" : "Brady M21 Supply"),
    isDieCut,
    isSelfLam,
    printZoneRatio,
    defaultXOffset: matchedPreset?.defaultXOffset || (/750-427/i.test(name) ? -0.12 : 0),
    printableHeightIn,
    totalRollIn: inferRollIn(),
    totalLabels: matchedPreset?.totalLabels || null,
    tapeHeightIn,
    labelLengthIn,
    dpi,
    bgColor: matchedPreset?.bgColor || (/YL/i.test(name) ? "#f7e043" : "#ffffff"),
    fgColor: matchedPreset?.fgColor || "#000000",
    widthPx: Math.max(40, Math.round(labelLengthIn * dpi)),
    heightPx: Math.max(32, Math.round(tapeHeightIn * dpi)),
  };
}

/**
 * Estimates remaining tape (inches) and remaining labels for the current label length
 * based on the connected printer's supplyRemainingPercentage and cartridge roll capacity.
 */
export function estimateRemainingSupply(supply, remainingPct, labelLengthIn) {
  const pct = normalizePercentage(remainingPct);
  if (pct === null) {
    return {
      available: false,
      percent: null,
      remainingIn: null,
      labelsRemaining: null,
    };
  }
  if (supply?.isDieCut && supply?.totalLabels > 0) {
    const labelsRemaining = Math.floor((supply.totalLabels * pct) / 100);
    return {
      available: true,
      percent: pct,
      remainingIn: Number(((supply.totalRollIn || 168) * (pct / 100)).toFixed(1)),
      labelsRemaining,
    };
  }

  const totalRollIn = Number(supply?.totalRollIn) > 0 ? Number(supply.totalRollIn) : 192;
  const remainingIn = totalRollIn * (pct / 100);
  const perLabelIn = Math.max(0.5, Number(labelLengthIn) || 1.5) + CONTINUOUS_CUT_OVERHEAD_IN;
  const labelsRemaining = Math.floor(remainingIn / perLabelIn);

  return {
    available: true,
    percent: pct,
    remainingIn: Number(remainingIn.toFixed(1)),
    labelsRemaining,
  };
}
