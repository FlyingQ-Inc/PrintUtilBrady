// Catalog of Brady M21 / M211 cartridges, dynamic live-supply resolution,
// and cartridge-swap compatibility helpers for PrintUtilBrady.

export const MM_PER_INCH = 25.4;
export const DEFAULT_M211_DPI = 203;
// Installed Brady M211 SDK calculates ~0.87" continuous header/trailer feed allowance per cut label.
export const CONTINUOUS_CUT_OVERHEAD_IN = 0.87;

export const M21_SUPPLY_PRESETS = [
  {
    id: "M21-750-595-WT",
    name: "M21-750-595-WT",
    label: '0.75" (19mm) Vinyl - White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 252, // 21 ft
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 2.5,
  },
  {
    id: "M21-750-595-YL",
    name: "M21-750-595-YL",
    label: '0.75" (19mm) Vinyl - Yellow (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#f7e043",
    fgColor: "#000000",
    defaultLengthIn: 2.5,
  },
  {
    id: "M21-500-595-WT",
    name: "M21-500-595-WT",
    label: '0.50" (12.7mm) Vinyl - White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.5,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 2.0,
  },
  {
    id: "M21-500-595-YL",
    name: "M21-500-595-YL",
    label: '0.50" (12.7mm) Vinyl - Yellow (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.5,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#f7e043",
    fgColor: "#000000",
    defaultLengthIn: 2.0,
  },
  {
    id: "M21-375-595-WT",
    name: "M21-375-595-WT",
    label: '0.375" (9.5mm) Vinyl - White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.375,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.75,
  },
  {
    id: "M21-250-595-WT",
    name: "M21-250-595-WT",
    label: '0.25" (6.4mm) Vinyl - White (Continuous)',
    material: "B-595 Vinyl",
    tapeHeightIn: 0.25,
    dieCutLengthIn: null,
    totalRollIn: 252,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
  {
    id: "M21-750-499",
    name: "M21-750-499",
    label: '0.75" (19mm) Nylon Cloth - White (Continuous)',
    material: "B-499 Nylon Cloth",
    tapeHeightIn: 0.75,
    dieCutLengthIn: null,
    totalRollIn: 192, // 16 ft
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#faf9f5",
    fgColor: "#000000",
    defaultLengthIn: 2.5,
  },
  {
    id: "M21-500-499",
    name: "M21-500-499",
    label: '0.50" (12.7mm) Nylon Cloth - White (Continuous)',
    material: "B-499 Nylon Cloth",
    tapeHeightIn: 0.5,
    dieCutLengthIn: null,
    totalRollIn: 192,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#faf9f5",
    fgColor: "#000000",
    defaultLengthIn: 2.0,
  },
  {
    id: "M21-375-499",
    name: "M21-375-499",
    label: '0.375" (9.5mm) Nylon Cloth - White (Continuous)',
    material: "B-499 Nylon Cloth",
    tapeHeightIn: 0.375,
    dieCutLengthIn: null,
    totalRollIn: 192,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: false,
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
    isPermaSleeve: false,
    printZoneRatio: 0.255 / 0.75,
    defaultXOffset: -0.12, // Neutralizes SDK OffsetX=1200 (0.12"); hardware-verified on M211
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.0,
  },
  {
    id: "M21-1000-427",
    name: "M21-1000-427",
    label: '1.00" (14 ft) Self-Lam Wire Wrap (Continuous)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 1.0,
    dieCutLengthIn: null,
    totalRollIn: 168,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: true,
    isPermaSleeve: false,
    printZoneRatio: 0.335 / 1.0,
    defaultXOffset: -0.58, // Neutralizes SDK OffsetX=5850 (0.585") on 0.63" M211 printhead
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.0,
  },
  {
    id: "M21-1250-427",
    name: "M21-1250-427",
    label: '1.25" (14 ft) Self-Lam Wire Wrap (Continuous)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 1.25,
    dieCutLengthIn: null,
    totalRollIn: 168,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: true,
    isPermaSleeve: false,
    printZoneRatio: 0.43 / 1.25,
    defaultXOffset: -0.81, // Neutralizes SDK OffsetX=8100 (0.81") so artwork stays inside 0.63" canvas
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.25,
  },
  {
    id: "M21-1500-427",
    name: "M21-1500-427",
    label: '1.50" (14 ft) Self-Lam Wire Wrap (Continuous)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 1.5,
    dieCutLengthIn: null,
    totalRollIn: 168,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: true,
    isPermaSleeve: false,
    printZoneRatio: 0.5 / 1.5,
    defaultXOffset: -0.85, // Neutralizes SDK OffsetX=8100 (0.81") + 0.04" up-nudge verified on M211
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
  {
    id: "M21-11-427",
    name: "M21-11-427",
    label: '0.75" × 0.50" Self-Lam Wire Wrap (Die-Cut)',
    material: "B-427 Self-Lam Vinyl",
    tapeHeightIn: 0.75,
    dieCutLengthIn: 0.5,
    totalRollIn: 168,
    totalLabels: 220,
    isDieCut: true,
    isSelfLam: true,
    isPermaSleeve: false,
    printZoneRatio: 0.493,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 0.5,
  },
  {
    id: "M21-11-499",
    name: "M21-11-499",
    label: '0.50" × 0.75" Nylon Cloth (Die-Cut)',
    material: "B-499 Nylon Cloth",
    tapeHeightIn: 0.5,
    dieCutLengthIn: 0.75,
    totalRollIn: 168,
    totalLabels: 220,
    isDieCut: true,
    isSelfLam: false,
    isPermaSleeve: false,
    printZoneRatio: 1.0,
    bgColor: "#faf9f5",
    fgColor: "#000000",
    defaultLengthIn: 0.75,
  },
  {
    id: "M21-375-C-342",
    name: "M21-375-C-342",
    label: '0.375" (0.645" Flat) PermaSleeve Heat-Shrink (Continuous)',
    material: "B-342 Polyolefin",
    tapeHeightIn: 0.645,
    dieCutLengthIn: null,
    totalRollIn: 84, // 7 ft
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: true,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
  {
    id: "M21-500-C-342",
    name: "M21-500-C-342",
    label: '0.50" (0.85" Flat) PermaSleeve Heat-Shrink (Continuous)',
    material: "B-342 Polyolefin",
    tapeHeightIn: 0.85,
    dieCutLengthIn: null,
    totalRollIn: 84,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: true,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.5,
  },
  {
    id: "M21-250-C-342",
    name: "M21-250-C-342",
    label: '0.25" (0.439" Flat) PermaSleeve Heat-Shrink (Continuous)',
    material: "B-342 Polyolefin",
    tapeHeightIn: 0.439,
    dieCutLengthIn: null,
    totalRollIn: 84,
    totalLabels: null,
    isDieCut: false,
    isSelfLam: false,
    isPermaSleeve: true,
    printZoneRatio: 1.0,
    bgColor: "#ffffff",
    fgColor: "#000000",
    defaultLengthIn: 1.25,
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

export function inferSupplyColors(supplyName) {
  const upper = String(supplyName || "").toUpperCase();
  if (/-YL\b|YELLOW/i.test(upper)) return { bgColor: "#f7e043", fgColor: "#000000" };
  if (/-OR\b|ORANGE/i.test(upper)) return { bgColor: "#f38b3c", fgColor: "#000000" };
  if (/-RD\b|RED/i.test(upper)) return { bgColor: "#d94343", fgColor: "#ffffff" };
  if (/-BL\b|BLUE/i.test(upper)) return { bgColor: "#2d6cb5", fgColor: "#ffffff" };
  if (/-GN\b|GREEN/i.test(upper)) return { bgColor: "#2f855a", fgColor: "#ffffff" };
  if (/-BK\b|BLACK/i.test(upper)) return { bgColor: "#1b1b1b", fgColor: "#ffffff" };
  if (/-CL\b|CLEAR/i.test(upper) && !/-WT-CL/i.test(upper)) {
    return { bgColor: "#eef2f5", fgColor: "#000000" };
  }
  if (/499/i.test(upper)) return { bgColor: "#faf9f5", fgColor: "#000000" };
  return { bgColor: "#ffffff", fgColor: "#000000" };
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

export function makeSupplyKey(supply) {
  if (!supply) return "";
  const id = String(supply.name || supply.id || "").trim().toUpperCase();
  const w = Number(supply.tapeHeightIn || 0).toFixed(3);
  const printable = Number(supply.printableHeightIn ?? supply.tapeHeightIn ?? 0).toFixed(3);
  const dieCutLen = supply.isDieCut ? Number(supply.dieCutLengthIn ?? supply.labelLengthIn ?? 0).toFixed(3) : "CONT";
  const kind = supply.isPermaSleeve ? "SLV" : supply.isSelfLam ? "SLAM" : supply.isDieCut ? "DIE" : "STD";
  return `${id}|${w}|${printable}|${dieCutLen}|${kind}`;
}

export function describeSupplyKind(supply) {
  if (!supply) return "Unknown";
  const parts = [];
  if (supply.isPermaSleeve) parts.push("PermaSleeve");
  else if (supply.isSelfLam) parts.push("Self-Lam");
  parts.push(supply.isDieCut ? "Die-Cut" : "Continuous");
  return parts.join(" ");
}

export function parseZoneOffsetXIn(raw) {
  if (!raw) return 0;
  const entry = Array.isArray(raw) ? raw[0] : raw;
  if (!entry || typeof entry !== "object") return 0;
  let off = Number(entry.OffsetX ?? entry.offsetX);
  if (!Number.isFinite(off) || off <= 0) return 0;
  if (off > 50) off = off / 10000;
  return off > 0 && off <= 3 ? Number(off.toFixed(4)) : 0;
}

export function suppliesDifferMaterially(designSupply, physicalSupply) {
  if (!designSupply || !physicalSupply) return false;
  const nameA = String(designSupply.name || designSupply.id || "").trim().toUpperCase();
  const nameB = String(physicalSupply.name || physicalSupply.id || "").trim().toUpperCase();
  if (nameA !== nameB) return true;
  if (Boolean(designSupply.isDieCut) !== Boolean(physicalSupply.isDieCut)) return true;
  if (Boolean(designSupply.isSelfLam) !== Boolean(physicalSupply.isSelfLam)) return true;
  if (Boolean(designSupply.isPermaSleeve) !== Boolean(physicalSupply.isPermaSleeve)) return true;
  if (Math.abs(Number(designSupply.tapeHeightIn || 0) - Number(physicalSupply.tapeHeightIn || 0)) >= 0.015) {
    return true;
  }
  const printA = Number(designSupply.printableHeightIn ?? designSupply.tapeHeightIn ?? 0);
  const printB = Number(physicalSupply.printableHeightIn ?? physicalSupply.tapeHeightIn ?? 0);
  if (Math.abs(printA - printB) >= 0.015) return true;
  if (designSupply.isDieCut) {
    const lenA = Number(designSupply.dieCutLengthIn ?? designSupply.labelLengthIn ?? 0);
    const lenB = Number(physicalSupply.dieCutLengthIn ?? physicalSupply.labelLengthIn ?? 0);
    if (Math.abs(lenA - lenB) >= 0.015) return true;
  }
  return false;
}

/**
 * Resolves a preset or custom design-supply descriptor WITHOUT letting a live
 * connected printer silently overwrite it.
 */
export function resolvePresetSupply(selectedPresetId, requestedLengthIn, customDescriptor = null) {
  if (customDescriptor && typeof customDescriptor === "object" && Number(customDescriptor.tapeHeightIn) > 0) {
    const dpi = Number(customDescriptor.dpi) > 0 ? Number(customDescriptor.dpi) : DEFAULT_M211_DPI;
    const isDieCut = Boolean(customDescriptor.isDieCut);
    const dieCutLen = Number(customDescriptor.dieCutLengthIn || customDescriptor.labelLengthIn || 1.0);
    const lengthIn = isDieCut
      ? dieCutLen
      : Math.max(0.4, Math.min(24, Number(requestedLengthIn) || Number(customDescriptor.defaultLengthIn) || 2.0));
    const tapeHeightIn = Number(customDescriptor.tapeHeightIn);
    const isSelfLam = Boolean(customDescriptor.isSelfLam) && !customDescriptor.isPermaSleeve;
    const printZoneRatio = isSelfLam
      ? Math.max(0.25, Math.min(0.85, Number(customDescriptor.printZoneRatio) || 0.5))
      : 1.0;
    const colors = inferSupplyColors(customDescriptor.name || customDescriptor.id);
    return {
      source: customDescriptor.source || "custom",
      id: customDescriptor.id || customDescriptor.name || "CUSTOM",
      name: customDescriptor.name || customDescriptor.id || "Custom M21 Supply",
      material: customDescriptor.material || (isSelfLam ? "B-427 Self-Lam" : "Brady M21 Supply"),
      isDieCut,
      isSelfLam,
      isPermaSleeve: Boolean(customDescriptor.isPermaSleeve),
      printZoneRatio,
      defaultXOffset: Number(customDescriptor.defaultXOffset) || 0,
      printableHeightIn: isSelfLam
        ? Number((tapeHeightIn * printZoneRatio).toFixed(4))
        : tapeHeightIn,
      totalRollIn: Number(customDescriptor.totalRollIn) || 192,
      totalLabels: customDescriptor.totalLabels || null,
      tapeHeightIn,
      dieCutLengthIn: isDieCut ? dieCutLen : null,
      labelLengthIn: lengthIn,
      dpi,
      bgColor: customDescriptor.bgColor || colors.bgColor,
      fgColor: customDescriptor.fgColor || colors.fgColor,
      widthPx: Math.max(40, Math.round(lengthIn * dpi)),
      heightPx: Math.max(32, Math.round(tapeHeightIn * dpi)),
    };
  }

  const fallback =
    M21_SUPPLY_PRESETS.find((p) => p.id === selectedPresetId) ||
    M21_SUPPLY_PRESETS[0];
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
    isPermaSleeve: Boolean(fallback.isPermaSleeve),
    printZoneRatio: fallback.printZoneRatio,
    defaultXOffset: fallback.defaultXOffset || 0,
    printableHeightIn: fallback.isSelfLam
      ? Number((fallback.tapeHeightIn * (fallback.printZoneRatio || 0.5)).toFixed(4))
      : fallback.tapeHeightIn,
    totalRollIn: fallback.totalRollIn || 192,
    totalLabels: fallback.totalLabels || null,
    tapeHeightIn: fallback.tapeHeightIn,
    dieCutLengthIn: fallback.dieCutLengthIn || null,
    labelLengthIn: lengthIn,
    dpi: DEFAULT_M211_DPI,
    bgColor: fallback.bgColor,
    fgColor: fallback.fgColor,
    widthPx: Math.max(40, Math.round(lengthIn * DEFAULT_M211_DPI)),
    heightPx: Math.max(32, Math.round(fallback.tapeHeightIn * DEFAULT_M211_DPI)),
  };
}

/**
 * Resolves the physical cartridge currently reported by a connected M211, or null if unavailable.
 */
export function resolveLiveCartridge(livePrinter, requestedLengthIn) {
  const liveValid =
    Boolean(livePrinter?.connected) &&
    Boolean(
      livePrinter?.supplyName ||
        Number(livePrinter?.supplyWidth) > 0 ||
        Number(livePrinter?.supplyHeight) > 0
    );
  if (!liveValid) return null;

  const matchedPreset = findPresetBySupplyName(livePrinter.supplyName);
  const dpi = Number(livePrinter.dotsPerInch) > 0 ? Number(livePrinter.dotsPerInch) : DEFAULT_M211_DPI;
  const isDieCut = Boolean(livePrinter.mediaIsDieCut);
  const zone = parseDimensionsString(livePrinter.zoneDimensions);
  const rawW = Number(livePrinter.supplyWidth) || zone?.width || matchedPreset?.tapeHeightIn || 0.75;
  const rawH = Number(livePrinter.supplyHeight) || zone?.height || matchedPreset?.dieCutLengthIn || 0;
  const name = livePrinter.supplyName || matchedPreset?.name || `M21 Cartridge (${rawW.toFixed(2)}")`;

  const isPermaSleeve = Boolean(matchedPreset?.isPermaSleeve) || /-C-342\b|342/i.test(name);

  let tapeHeightIn;
  let labelLengthIn;
  let dieCutLengthIn = null;

  if (isDieCut) {
    // Die-cut cartridges on M211: supplyWidth is cross-tape stock width (tapeHeightIn),
    // and supplyHeight / zone.height is along-tape feed length (labelLengthIn). Never transpose axes.
    const fullW = rawW > 0 && rawW <= 1.6 ? rawW : zone?.width || matchedPreset?.tapeHeightIn || 0.75;
    const cutLen = zone?.height || rawH || matchedPreset?.dieCutLengthIn || 1.0;
    const nameLooksSelfLam = Boolean(matchedPreset?.isSelfLam) || /427/i.test(name);
    const zoneIsSubBand = Boolean(zone && zone.width > 0 && zone.width < fullW * 0.85);

    tapeHeightIn = nameLooksSelfLam || zoneIsSubBand ? fullW : (rawW > 0 && rawW <= 1.6 ? rawW : zone?.width || fullW);
    labelLengthIn = cutLen;
    dieCutLengthIn = labelLengthIn;
  } else {
    // Continuous tape: allow up to 1.55" to support wide M21-1000/1250/1500-427 cartridges.
    tapeHeightIn =
      rawW > 0 && rawW <= 1.55
        ? rawW
        : matchedPreset?.tapeHeightIn ||
          (rawH > 0 && rawH <= 1.55 ? rawH : 0.75);
    labelLengthIn = Math.max(
      0.4,
      Math.min(24, Number(requestedLengthIn) || matchedPreset?.defaultLengthIn || 2.0)
    );
  }

  // Detect self-lam strictly via cross-tape printable width (zone.width), NEVER Math.min(w, h)
  // (which caused PermaSleeve nominal 0.50" feed height to masquerade as self-lam).
  const zoneCrossWidth = zone?.width || 0;
  const zoneIndicatesSelfLam =
    !isPermaSleeve &&
    zoneCrossWidth > 0 &&
    zoneCrossWidth < tapeHeightIn * 0.85;
  const isSelfLam =
    !isPermaSleeve &&
    (Boolean(matchedPreset?.isSelfLam) || /427/i.test(name) || zoneIndicatesSelfLam);

  const printZoneRatio = isSelfLam
    ? zoneIndicatesSelfLam
      ? Math.max(0.25, Math.min(0.85, zoneCrossWidth / tapeHeightIn))
      : matchedPreset?.printZoneRatio ?? 0.5
    : 1.0;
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

  const inferredColors = inferSupplyColors(name);
  const zoneOffsetXIn = parseZoneOffsetXIn(livePrinter.zoneDimensions);
  // Brady Web SDK v3.3.4 adds zone.OffsetX onto the 0.63"-tall M211 printhead canvas without subtracting
  // the clear tail width, pushing wide self-lam labels (e.g. M21-1500-427 OffsetX=0.81") completely off-canvas!
  // Prefer hardware-calibrated preset offset when defined, otherwise neutralize SDK zone.OffsetX automatically.
  const sdkAutoXOffset =
    isSelfLam && !isDieCut && zoneOffsetXIn > 0
      ? Number((-zoneOffsetXIn).toFixed(2))
      : 0;
  const defaultXOffset =
    typeof matchedPreset?.defaultXOffset === "number" && matchedPreset.defaultXOffset !== 0
      ? matchedPreset.defaultXOffset
      : sdkAutoXOffset !== 0
        ? sdkAutoXOffset
        : /750-427/i.test(name)
          ? -0.12
          : 0;

  return {
    source: "printer",
    id: matchedPreset?.id || name,
    name,
    material:
      matchedPreset?.material ||
      (isPermaSleeve ? "B-342 PermaSleeve" : isSelfLam ? "B-427 Self-Lam" : "Brady M21 Supply"),
    isDieCut,
    isSelfLam,
    isPermaSleeve,
    printZoneRatio,
    defaultXOffset,
    zoneOffsetXIn,
    printableHeightIn,
    totalRollIn: inferRollIn(),
    totalLabels: matchedPreset?.totalLabels || null,
    tapeHeightIn,
    dieCutLengthIn,
    labelLengthIn,
    dpi,
    bgColor: matchedPreset?.bgColor || inferredColors.bgColor,
    fgColor: matchedPreset?.fgColor || inferredColors.fgColor,
    widthPx: Math.max(40, Math.round(labelLengthIn * dpi)),
    heightPx: Math.max(32, Math.round(tapeHeightIn * dpi)),
  };
}

/**
 * Resolves the active physical label dimensions (in inches and dots) using either:
 * 1) Live connected Brady M211 cartridge data (when connected and valid), or
 * 2) The user's selected offline preset.
 */
export function resolveActiveSupply(livePrinter, selectedPresetId, requestedLengthIn) {
  const live = resolveLiveCartridge(livePrinter, requestedLengthIn);
  if (live) return live;
  return resolvePresetSupply(selectedPresetId, requestedLengthIn);
}

/**
 * Evaluates what changes and warnings apply if the user adapts their current design
 * to a newly detected cartridge.
 */
export function evaluateSupplyCompatibility(state, targetSupply, previousSupply = null) {
  const warnings = [];
  const changes = [];
  let recommendedMode = state?.mode || "text";
  let compatible = true;

  if (!targetSupply) {
    return { compatible: true, warnings, changes, recommendedMode };
  }

  const mode = state?.mode || "text";
  if (previousSupply) {
    const prevW = Number(previousSupply.tapeHeightIn || 0);
    const nextW = Number(targetSupply.tapeHeightIn || 0);
    if (Math.abs(prevW - nextW) >= 0.02) {
      changes.push(
        `Tape width changes from ${prevW.toFixed(2)}" to ${nextW.toFixed(2)}"`
      );
      if (nextW < prevW) {
        warnings.push(
          `New tape is narrower (${nextW.toFixed(2)}" vs ${prevW.toFixed(2)}"). Text and barcodes will scale smaller to fit.`
        );
      }
    }
    if (Boolean(previousSupply.isDieCut) !== Boolean(targetSupply.isDieCut)) {
      changes.push(
        targetSupply.isDieCut
          ? `Switches from Continuous tape to fixed ${targetSupply.labelLengthIn.toFixed(2)}" Die-Cut labels`
          : "Switches from Die-Cut to Continuous tape (auto/manual length unlocked)"
      );
    }
    if (Boolean(previousSupply.isSelfLam) !== Boolean(targetSupply.isSelfLam)) {
      changes.push(
        targetSupply.isSelfLam
          ? `Activates Self-Lam printable band (${targetSupply.printableHeightIn.toFixed(2)}" printable zone)`
          : "Resets Self-Lam printable band to full-width printing"
      );
    }
    const prevOff = Number(state?.print?.xOffset || 0);
    const nextOff = Number(targetSupply.defaultXOffset || 0);
    if (Math.abs(prevOff - nextOff) >= 0.005) {
      changes.push(
        `Updates X print offset from ${prevOff.toFixed(2)}" to ${nextOff.toFixed(2)}" for ${targetSupply.name}`
      );
    }
  }

  if (targetSupply.isDieCut) {
    if (mode === "patch-panel" || mode === "terminal-block" || mode === "breaker-box") {
      compatible = false;
      recommendedMode = "text";
      warnings.push(
        `${mode.replace("-", " ")} strips need continuous tape. Adapting will switch the guide to Text (or you can Cancel and print/swap back).`
      );
    } else if (mode === "wire-wrap") {
      warnings.push(
        `Die-cut length is fixed at ${targetSupply.labelLengthIn.toFixed(2)}" and overrides cable OD auto-wrap length.`
      );
    } else if (mode === "flag") {
      const wing = Number(state?.flag?.wingLengthIn || 0.75);
      const gap = Number(state?.flag?.centerGapIn || 0.2);
      if (wing * 2 + gap > targetSupply.labelLengthIn + 0.01) {
        warnings.push(
          `Current flag length (${(wing * 2 + gap).toFixed(2)}") exceeds die-cut length (${targetSupply.labelLengthIn.toFixed(2)}"). Wing length will shrink to fit.`
        );
      }
    }
  }

  if (targetSupply.isSelfLam && (mode === "patch-panel" || mode === "terminal-block" || mode === "breaker-box")) {
    warnings.push(
      `Self-lam wire-wrap tape loaded (${targetSupply.printableHeightIn.toFixed(2)}" white band). Strip text will be compressed into the printable band.`
    );
  }

  if (targetSupply.isPermaSleeve && mode !== "sleeve" && mode !== "wire-wrap" && mode !== "text") {
    warnings.push(
      `PermaSleeve heat-shrink tubing loaded. Consider switching to the Heat-Shrink Sleeve or Text guide.`
    );
  }

  return { compatible, warnings, changes, recommendedMode };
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
