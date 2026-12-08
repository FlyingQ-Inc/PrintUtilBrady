// High-DPI label layout, barcode/symbol/logo, & thermal monochrome bitmap renderer for PrintUtilBrady.
import { mmToIn, inToMm, DEFAULT_M211_DPI } from "./supplies.js";
import { drawSymbolToCanvas } from "./symbols.js";

export const WIDTH_SCALE_OPTIONS = [0.5, 0.75, 1.0, 1.25, 1.5];

export function normalizeWidthScale(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 1.0;
  return Math.max(0.5, Math.min(1.5, Number(n.toFixed(2))));
}

export const BARCODE_SYMBOLOGIES = [
  { id: "code128", label: "Code 128 (Auto)", is2D: false },
  { id: "code39", label: "Code 39", is2D: false },
  { id: "qrcode", label: "QR Code (2D)", is2D: true },
  { id: "datamatrix", label: "DataMatrix (2D)", is2D: true },
  { id: "interleaved2of5", label: "Interleaved 2 of 5 (ITF)", is2D: false },
  { id: "upca", label: "UPC-A (11-12 digits)", is2D: false },
  { id: "ean13", label: "EAN-13 (12-13 digits)", is2D: false },
  { id: "codabar", label: "Codabar", is2D: false },
  { id: "pdf417", label: "PDF417 (2D)", is2D: true },
  { id: "azteccode", label: "Aztec Code (2D)", is2D: true },
  { id: "gs1-128", label: "GS1-128", is2D: false },
  { id: "msi", label: "MSI Plessey", is2D: false },
];

const _barcodeCache = new Map();
let _cachedLogoSrc = "";
let _cachedLogoImg = null;

export function setRendererLogoImage(dataUrl, imgEl) {
  _cachedLogoSrc = dataUrl || "";
  _cachedLogoImg = imgEl || null;
}

function renderBarcodeCanvas(value, cfg, fgColor) {
  const bwip = typeof window !== "undefined" ? window.bwipjs : null;
  if (!bwip || typeof bwip.toCanvas !== "function") {
    return { canvas: null, error: "Barcode library loading..." };
  }
  const bcid = cfg?.symbology || "code128";
  const text = String(value || "").trim();
  if (!text) {
    return { canvas: null, error: "Enter barcode data" };
  }
  const symMeta = BARCODE_SYMBOLOGIES.find((s) => s.id === bcid) || BARCODE_SYMBOLOGIES[0];
  const includetext = !symMeta.is2D && cfg?.showHumanText !== false;
  const barColor = (fgColor || "#000000").replace(/^#/, "");
  const scale = Math.max(1, Math.min(4, Math.round(Number(cfg?.density) || 2)));
  const cacheKey = `${bcid}|${text}|${includetext ? 1 : 0}|${scale}|${barColor}|${cfg?.ecLevel || "M"}`;
  if (_barcodeCache.has(cacheKey)) {
    return _barcodeCache.get(cacheKey);
  }
  const off = document.createElement("canvas");
  try {
    const opts = {
      bcid,
      text,
      scale,
      includetext,
      textxalign: "center",
      barcolor: barColor,
      textcolor: barColor,
      paddingwidth: 2,
      paddingheight: 2,
    };
    if (!symMeta.is2D) {
      opts.height = Math.max(6, Math.min(20, Number(cfg?.barHeightMm) || 10));
    } else if (bcid === "qrcode") {
      opts.eclevel = cfg?.ecLevel || "M";
    }
    bwip.toCanvas(off, opts);
    const result = { canvas: off, error: "" };
    if (_barcodeCache.size > 80) _barcodeCache.clear();
    _barcodeCache.set(cacheKey, result);
    return result;
  } catch (err) {
    return { canvas: null, error: err?.message || "Invalid barcode value" };
  }
}

function drawDitheredLogo(ctx, img, x, y, w, h, forPrint, threshold = 165) {
  if (!img || !img.naturalWidth || !img.naturalHeight || w <= 2 || h <= 2) return;
  const aspect = img.naturalWidth / img.naturalHeight;
  let drawW = w;
  let drawH = w / aspect;
  if (drawH > h) {
    drawH = h;
    drawW = h * aspect;
  }
  const dx = Math.round(x + (w - drawW) / 2);
  const dy = Math.round(y + (h - drawH) / 2);
  const iw = Math.max(2, Math.round(drawW));
  const ih = Math.max(2, Math.round(drawH));

  if (!forPrint) {
    ctx.drawImage(img, dx, dy, iw, ih);
    return;
  }

  // Floyd-Steinberg 1-bit monochrome dithering for crisp thermal logo printing
  const tmp = document.createElement("canvas");
  tmp.width = iw;
  tmp.height = ih;
  const tctx = tmp.getContext("2d", { willReadFrequently: true });
  tctx.fillStyle = "#ffffff";
  tctx.fillRect(0, 0, iw, ih);
  tctx.drawImage(img, 0, 0, iw, ih);
  const idata = tctx.getImageData(0, 0, iw, ih);
  const d = idata.data;
  const gray = new Float32Array(iw * ih);
  for (let i = 0; i < iw * ih; i++) {
    gray[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
  }
  for (let py = 0; py < ih; py++) {
    for (let px = 0; px < iw; px++) {
      const idx = py * iw + px;
      const oldVal = gray[idx];
      const newVal = oldVal < threshold ? 0 : 255;
      const err = oldVal - newVal;
      gray[idx] = newVal;
      if (px + 1 < iw) gray[idx + 1] += err * (7 / 16);
      if (py + 1 < ih) {
        if (px > 0) gray[idx + iw - 1] += err * (3 / 16);
        gray[idx + iw] += err * (5 / 16);
        if (px + 1 < iw) gray[idx + iw + 1] += err * (1 / 16);
      }
      const o = idx * 4;
      d[o] = newVal;
      d[o + 1] = newVal;
      d[o + 2] = newVal;
      d[o + 3] = 255;
    }
  }
  tctx.putImageData(idata, 0, 0);
  ctx.drawImage(tmp, dx, dy);
}

const FONT_STACKS = {
  sans: '"Inter", "DejaVu Sans", "Liberation Sans", Arial, sans-serif',
  mono: '"JetBrains Mono", "DejaVu Sans Mono", "Liberation Mono", monospace',
  condensed: '"Arial Narrow", "Liberation Sans Narrow", "DejaVu Sans Condensed", sans-serif',
};

function fontCss({ family = "sans", sizePx = 24, bold = true, italic = false }) {
  const stack = FONT_STACKS[family] || FONT_STACKS.sans;
  const weight = bold ? "700" : "400";
  const style = italic ? "italic " : "";
  return `${style}${weight} ${Math.max(6, Math.round(sizePx))}px ${stack}`;
}

function measureLines(ctx, lines, fontSpec, lineHeightMult = 1.16, widthScale = 1.0) {
  const sx = normalizeWidthScale(widthScale);
  ctx.font = fontCss(fontSpec);
  const maxWidth = lines.reduce(
    (max, line) => Math.max(max, ctx.measureText(line || " ").width * sx),
    0
  );
  const lineH = fontSpec.sizePx * lineHeightMult;
  const totalHeight = lines.length * lineH;
  return { maxWidth, lineH, totalHeight };
}

function fitFontSize(ctx, lines, boxW, boxH, fontSpec, minPx = 9, maxPx = 180, widthScale = 1.0) {
  if (boxW <= 4 || boxH <= 4) return minPx;
  let lo = minPx;
  let hi = Math.min(maxPx, Math.floor(boxH * 1.1));
  let best = minPx;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const m = measureLines(ctx, lines, { ...fontSpec, sizePx: mid }, 1.16, widthScale);
    if (m.maxWidth <= boxW && m.totalHeight <= boxH) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

function wrapTextBalanced(text, maxLines) {
  const clean = String(text || "").trim();
  if (!clean || maxLines <= 1) return [clean];
  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean];

  const targetLines = Math.min(maxLines, words.length);
  if (targetLines === 2) {
    // Pick the split point that minimizes the longer of the two lines.
    let bestSplit = 1;
    let bestMaxLen = Infinity;
    for (let i = 1; i < words.length; i++) {
      const left = words.slice(0, i).join(" ");
      const right = words.slice(i).join(" ");
      const worst = Math.max(left.length, right.length);
      if (worst < bestMaxLen) {
        bestMaxLen = worst;
        bestSplit = i;
      }
    }
    return [words.slice(0, bestSplit).join(" "), words.slice(bestSplit).join(" ")];
  }

  // Greedy balanced split for 3+ lines
  const totalLen = clean.length;
  const targetChars = Math.ceil(totalLen / targetLines);
  const lines = [];
  let current = "";
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const remainingWords = words.length - i;
    const remainingSlots = targetLines - lines.length;
    if (!current) {
      current = word;
    } else if (
      lines.length < targetLines - 1 &&
      current.length + 1 + word.length > targetChars &&
      remainingWords >= remainingSlots
    ) {
      lines.push(current);
      current = word;
    } else {
      current += " " + word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function solveBlockFit(ctx, text, boxW, boxH, fontSpec, minPx, maxPx, allowWrap, widthScale = 1.0) {
  const maxWrap = allowWrap ? (String(text || "").trim().length > 16 ? 3 : 2) : 1;
  let best = null;

  for (let k = 1; k <= maxWrap; k++) {
    const wrapped = wrapTextBalanced(text, k);
    if (k > 1 && wrapped.length < k) continue;
    const sizePx = fitFontSize(ctx, wrapped, boxW, boxH, fontSpec, minPx, maxPx, widthScale);
    const lineH = sizePx * 1.12;
    const usedH = wrapped.length * lineH;
    // Prefer larger font; on near-ties prefer fewer wrapped lines for cleanliness.
    const score = sizePx - (wrapped.length - 1) * 0.75;
    if (!best || score > best.score) {
      best = { wrapped, sizePx, lineH, usedH, score };
    }
  }
  return best || { wrapped: [String(text || "")], sizePx: minPx, lineH: minPx * 1.12, usedH: minPx * 1.12, score: 0 };
}

let _measureCtx = null;
function getMeasureCtx() {
  if (!_measureCtx && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    _measureCtx = c.getContext("2d");
  }
  return _measureCtx;
}

function getPrintableBandRect(widthPx, heightPx, supply, state) {
  const zoneMode = state?.selfLamZone || "auto"; // "auto" | "top" | "bottom" | "full"
  const activeSelfLam =
    zoneMode === "full"
      ? false
      : zoneMode === "top" || zoneMode === "bottom" || Boolean(supply?.isSelfLam);

  if (!activeSelfLam) {
    return {
      isSelfLam: false,
      zonePos: "full",
      x: 0,
      y: 0,
      w: widthPx,
      h: heightPx,
      tailY: heightPx,
      tailH: 0,
    };
  }

  const ratio =
    supply?.printZoneRatio > 0 && supply.printZoneRatio < 0.95
      ? supply.printZoneRatio
      : 0.5;
  const printH = Math.max(20, Math.round(heightPx * ratio));
  const tailH = Math.max(0, heightPx - printH);
  const zonePos = zoneMode === "bottom" ? "bottom" : "top";

  if (zonePos === "bottom") {
    return {
      isSelfLam: true,
      zonePos: "bottom",
      x: 0,
      y: tailH,
      w: widthPx,
      h: printH,
      tailY: 0,
      tailH,
    };
  }

  return {
    isSelfLam: true,
    zonePos: "top",
    x: 0,
    y: 0,
    w: widthPx,
    h: printH,
    tailY: printH,
    tailH,
  };
}

function drawSelfLamTailGuide(ctx, band, widthPx, scale) {
  if (!band.isSelfLam || band.tailH <= 2) return;
  ctx.save();
  ctx.fillStyle = "rgba(212, 140, 70, 0.16)";
  ctx.fillRect(0, band.tailY, widthPx, band.tailH);
  const seamY = band.zonePos === "top" ? band.h : band.tailH;
  ctx.strokeStyle = "rgba(212, 140, 70, 0.85)";
  ctx.setLineDash([6 * scale, 4 * scale]);
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(0, seamY);
  ctx.lineTo(widthPx, seamY);
  ctx.stroke();
  ctx.fillStyle = "rgba(122, 82, 42, 0.88)";
  ctx.font = fontCss({ family: "sans", sizePx: Math.max(9, Math.round(10 * scale)), bold: true });
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "CLEAR SELF-LAM TAIL (NON-PRINTABLE)",
    widthPx / 2,
    band.tailY + band.tailH / 2
  );
  ctx.restore();
}

/**
 * Computes exact physical width in inches needed to render single-line text at a crisp,
 * readable target height on the current printable band without shrinking or wrapping line 2.
 */
function measureAutoLengthIn(lines, supply, cfg, state, item = null) {
  const cleanLines = (Array.isArray(lines) ? lines : [""]).filter((l) => String(l).trim().length > 0);
  const activeLines = cleanLines.length > 0 ? cleanLines : [""];
  const dpi = supply.dpi || DEFAULT_M211_DPI;
  const widthScale = normalizeWidthScale(item?.override?.widthScale ?? state?.widthScale ?? 1.0);
  const zoneMode = state?.selfLamZone || "auto";
  const effectiveHeightIn =
    zoneMode === "full"
      ? supply.tapeHeightIn || 0.75
      : zoneMode === "top" || zoneMode === "bottom" || supply.isSelfLam
        ? supply.printableHeightIn || (supply.tapeHeightIn || 0.75) * (supply.printZoneRatio || 0.5)
        : supply.tapeHeightIn || 0.75;
  const usableHPx = Math.max(20, effectiveHeightIn * dpi - Math.round(dpi * 0.06));
  const n = activeLines.length;

  // Target comfortable readable font size proportional to actual printable band height,
  // matching the exact vertical height drawMultilineText can fit into usableHPx so we
  // never over-allocate horizontal blank margins.
  const lineGapPx = n > 1 ? Math.max(2, Math.round(usableHPx * 0.04)) : 0;
  const maxPerLinePx = Math.max(12, Math.floor((usableHPx - lineGapPx * (n - 1)) / n / 1.12));
  const targetMinFontPx =
    cfg?.autoFit === false
      ? Math.max(14, Math.round((Number(cfg?.fontPt) || 14) * (dpi / 72)))
      : Math.max(14, maxPerLinePx);

  const ctx = getMeasureCtx();
  let maxTextW = 0;
  if (ctx) {
    ctx.font = fontCss({
      family: cfg?.fontFamily || "sans",
      sizePx: targetMinFontPx,
      bold: cfg?.bold !== false,
      italic: Boolean(cfg?.italic),
    });
    for (const line of activeLines) {
      maxTextW = Math.max(maxTextW, ctx.measureText(line).width);
    }
  } else {
    const maxChars = Math.max(1, ...activeLines.map((l) => l.length));
    maxTextW = maxChars * targetMinFontPx * 0.6;
  }
  maxTextW *= widthScale;

  // Tight 0.06" total side margin (0.03" per side) to avoid wasting blank tape on continuous rolls.
  const padIn = 0.06 + (cfg?.border && cfg.border !== "none" ? 0.08 : 0);
  return Math.max(0.55, Math.min(18, maxTextW / dpi + padIn));
}

function drawMultilineText(ctx, lines, box, options = {}) {
  const {
    family = "sans",
    bold = true,
    italic = false,
    align = "center",
    valign = "middle",
    autoFit = true,
    fontPt = 14,
    dpi = DEFAULT_M211_DPI,
    scale = 1,
    color = "#000000",
    lineHeightMult = 1.14,
    layoutFit = "scale-each", // "scale-each" (no-wrap balanced default) | "smart-fill" | "uniform"
    lineBalance = "auto", // "auto" | "top-heavy" | "equal" | "bottom-heavy"
    widthScale: rawWidthScale = 1.0,
  } = options;
  const widthScale = normalizeWidthScale(rawWidthScale);

  const rawLines =
    Array.isArray(lines) && lines.length > 0 ? lines : [""];
  const minPx = Math.max(6, Math.round(9 * scale));
  const maxPx = Math.max(180, Math.round(180 * scale));
  const fontSpec = { family, bold, italic };

  // Dynamic per-line layout:
  // - "scale-each" (default): NEVER wraps line 2; scales shorter lines up to fill space
  //   while capping the size ratio between lines (~1.38x) so lines stay visually balanced.
  // - "smart-fill": optionally wraps very long lines across 2-3 balanced lines.
  if (autoFit && layoutFit !== "uniform") {
    const allowWrap = layoutFit === "smart-fill";
    const nonEmpty = rawLines.filter((l) => String(l).trim().length > 0);
    const activeLines = nonEmpty.length > 0 ? nonEmpty : [""];
    const n = activeLines.length;
    const isNarrowBand = box.h <= 72 * scale;
    const gapPx =
      n > 1
        ? isNarrowBand
          ? Math.max(Math.round(1.5 * scale), Math.round(box.h * 0.035))
          : Math.max(Math.round(4 * scale), Math.round(box.h * 0.06))
        : 0;
    const availH = Math.max(8, box.h - gapPx * (n - 1));

    let blocks = [];

    if (n === 1) {
      const b = solveBlockFit(ctx, activeLines[0], box.w, availH, fontSpec, minPx, maxPx, allowWrap, widthScale);
      blocks = [{ ...b, allocH: availH }];
    } else if (n === 2) {
      const candidateRatios =
        lineBalance === "top-heavy"
          ? [0.58]
          : lineBalance === "equal"
            ? [0.5]
            : lineBalance === "bottom-heavy"
              ? [0.42]
              : [0.36, 0.42, 0.46, 0.50, 0.54, 0.58, 0.64];

      // Keep line 1 and line 2 visually balanced: not required to be equal,
      // but never wildly out of proportion (max 1.38x in balanced no-wrap, 1.65x in wrap).
      const maxRatio = allowWrap ? 1.65 : 1.38;

      let bestPair = null;
      for (const r of candidateRatios) {
        const h1 = Math.max(8, availH * r);
        const h2 = Math.max(8, availH * (1 - r));
        let b1 = solveBlockFit(ctx, activeLines[0], box.w, h1, fontSpec, minPx, maxPx, allowWrap, widthScale);
        let b2 = solveBlockFit(ctx, activeLines[1], box.w, h2, fontSpec, minPx, maxPx, allowWrap, widthScale);

        // Enforce tasteful max ratio between the shorter and longer line
        const smaller = Math.min(b1.sizePx, b2.sizePx);
        const capPx = Math.max(minPx, Math.round(smaller * maxRatio));
        if (b1.sizePx > capPx) {
          b1 = { ...b1, sizePx: capPx, lineH: capPx * 1.12, usedH: b1.wrapped.length * capPx * 1.12 };
        }
        if (b2.sizePx > capPx) {
          b2 = { ...b2, sizePx: capPx, lineH: capPx * 1.12, usedH: b2.wrapped.length * capPx * 1.12 };
        }

        const minFont = Math.min(b1.sizePx, b2.sizePx);
        const fillRatio = Math.min(1, (b1.usedH + b2.usedH) / availH);
        const score = minFont * 2.2 + (b1.sizePx + b2.sizePx) * 0.45 + fillRatio * 14 * scale;
        if (!bestPair || score > bestPair.score) {
          bestPair = {
            score,
            blocks: [
              { ...b1, allocH: h1 },
              { ...b2, allocH: h2 },
            ],
          };
        }
      }
      blocks = bestPair.blocks;
    } else {
      const weights = activeLines.map((l) => Math.max(1, Math.sqrt(Math.max(1, l.length) / 14)));
      const totalW = weights.reduce((a, b) => a + b, 0);
      blocks = activeLines.map((line, i) => {
        const h = Math.max(8, (availH * weights[i]) / totalW);
        const b = solveBlockFit(ctx, line, box.w, h, fontSpec, minPx, maxPx, allowWrap, widthScale);
        return { ...b, allocH: h };
      });
      const minFont = Math.min(...blocks.map((b) => b.sizePx));
      const capPx = Math.max(minPx, Math.round(minFont * 1.45));
      blocks = blocks.map((b) =>
        b.sizePx > capPx
          ? { ...b, sizePx: capPx, lineH: capPx * 1.12, usedH: b.wrapped.length * capPx * 1.12 }
          : b
      );
    }

    // Center the combined rendered blocks cleanly inside the box
    const totalUsedH =
      blocks.reduce((sum, b) => sum + b.usedH, 0) + gapPx * (blocks.length - 1);
    let cursorY;
    if (valign === "top") cursorY = box.y;
    else if (valign === "bottom") cursorY = box.y + Math.max(0, box.h - totalUsedH);
    else cursorY = box.y + Math.max(0, (box.h - totalUsedH) / 2);

    let drawX;
    if (align === "left") drawX = box.x;
    else if (align === "right") drawX = box.x + box.w;
    else drawX = box.x + box.w / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.textAlign = align;
    ctx.translate(drawX, 0);
    if (widthScale !== 1) {
      ctx.scale(widthScale, 1);
    }

    let clipped = false;
    for (const block of blocks) {
      ctx.font = fontCss({ ...fontSpec, sizePx: block.sizePx });
      block.wrapped.forEach((subLine, idx) => {
        if (ctx.measureText(subLine || "").width * widthScale > box.w + 2) clipped = true;
        ctx.fillText(subLine, 0, cursorY + idx * block.lineH + block.lineH / 2);
      });
      cursorY += block.usedH + gapPx;
    }
    ctx.restore();
    return { sizePx: Math.min(...blocks.map((b) => b.sizePx)), clipped };
  }

  // Uniform font sizing (or manual point size)
  const cleanLines = rawLines;
  const requestedPx = Math.round((Number(fontPt) || 14) * (dpi / 72));
  const sizePx = autoFit
    ? fitFontSize(ctx, cleanLines, box.w, box.h, fontSpec, minPx, maxPx, widthScale)
    : Math.max(minPx, Math.min(Math.round(200 * scale), requestedPx));

  // Check if any rendered line still overflows box.w at its final size so callers can warn instead of silently clipping.
  let clipped = false;
  ctx.font = fontCss({ ...fontSpec, sizePx });
  for (const line of cleanLines) {
    if (ctx.measureText(line || "").width * widthScale > box.w + 2) clipped = true;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  ctx.font = fontCss({ family, sizePx, bold, italic });
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = align;

  const lineH = sizePx * lineHeightMult;
  const totalH = cleanLines.length * lineH;
  let startY;
  if (valign === "top") startY = box.y + lineH / 2;
  else if (valign === "bottom") startY = box.y + box.h - totalH + lineH / 2;
  else startY = box.y + (box.h - totalH) / 2 + lineH / 2;

  let drawX;
  if (align === "left") drawX = box.x;
  else if (align === "right") drawX = box.x + box.w;
  else drawX = box.x + box.w / 2;

  ctx.translate(drawX, 0);
  if (widthScale !== 1) {
    ctx.scale(widthScale, 1);
  }
  cleanLines.forEach((line, i) => {
    ctx.fillText(line, 0, startY + i * lineH);
  });

  ctx.restore();
  return { sizePx, clipped };
}

function getNormalizedPatchPanel(cfg = {}) {
  const count = Math.max(1, Math.min(48, Math.floor(Number(cfg.count) || 6)));
  const pitchMm = Math.max(6, Math.min(40, Number(cfg.pitchMm) || 15.0));
  const groupSize = Math.max(0, Math.min(24, Math.floor(Number(cfg.groupSize) || 0)));
  const groupGapMm = Math.max(0, Math.min(30, Number(cfg.groupGapMm) || 0));
  return { count, pitchMm, groupSize, groupGapMm };
}

function drawBorder(ctx, x, y, w, h, style, strokePx, color) {
  if (!style || style === "none") return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = strokePx;
  const inset = strokePx / 2;

  if (style === "rounded") {
    const r = Math.min(w, h) * 0.16;
    ctx.beginPath();
    ctx.roundRect(x + inset, y + inset, w - strokePx, h - strokePx, r);
    ctx.stroke();
  } else if (style === "double") {
    ctx.strokeRect(x + inset, y + inset, w - strokePx, h - strokePx);
    const gap = Math.max(3, strokePx * 2.2);
    if (w > gap * 3 && h > gap * 3) {
      ctx.strokeRect(x + gap, y + gap, w - gap * 2, h - gap * 2);
    }
  } else {
    ctx.strokeRect(x + inset, y + inset, w - strokePx, h - strokePx);
  }
  ctx.restore();
}

const MAX_STRIP_LENGTH_IN = 24;

/**
 * Computes physical label length in inches for the active design & supply,
 * plus any geometry overflow warning when exact-pitch or fixed die-cut bounds are exceeded.
 */
export function computeLabelDimensionsIn(state, supply, item) {
  const mode = state.mode || "text";
  const dpi = supply.dpi || DEFAULT_M211_DPI;
  const tapeH = supply.tapeHeightIn;

  // Die-cut cartridges have fixed physical length
  if (supply.isDieCut) {
    let geometryWarning = "";
    if (mode === "flag") {
      const wingIn = Math.max(0.4, Math.min(3.0, Number(state.flag?.wingLengthIn) || 0.9));
      const gapIn = mmToIn(Math.max(2, Math.min(25, Number(state.flag?.wrapGapMm) || 8)));
      const neededIn = wingIn * 2 + gapIn;
      if (neededIn > supply.labelLengthIn + 0.01) {
        geometryWarning = `Flag needs ${neededIn.toFixed(2)}" length, which exceeds the fixed ${supply.labelLengthIn.toFixed(2)}" die-cut supply. Switch to continuous tape or shrink wing length.`;
      }
    } else if (mode === "patch-panel" || mode === "terminal-block" || mode === "breaker-box") {
      geometryWarning = `Die-cut supply (${supply.labelLengthIn.toFixed(2)}") is fixed length; switch to a continuous cartridge for exact-pitch strips.`;
    }
    return {
      widthIn: supply.labelLengthIn,
      heightIn: tapeH,
      dpi,
      autoComputed: false,
      geometryWarning,
    };
  }

  if (mode === "breaker-box") {
    const count = Math.max(1, Math.min(48, Math.floor(Number(state.breakerBox?.count) || 8)));
    const pitchMm = Math.max(10, Math.min(40, Number(state.breakerBox?.pitchMm) || 25.4));
    const totalMm = count * pitchMm;
    const requiredIn = mmToIn(totalMm);
    const maxFittingPoles = Math.max(1, Math.floor((MAX_STRIP_LENGTH_IN * 25.4) / pitchMm));
    const geometryWarning =
      requiredIn > MAX_STRIP_LENGTH_IN
        ? `Breaker strip needs ${requiredIn.toFixed(2)}" for ${count} poles (only ${maxFittingPoles} poles fit in the ${MAX_STRIP_LENGTH_IN}" limit; ${count - maxFittingPoles} circuits would be cut off). Reduce poles to ≤ ${maxFittingPoles} and split across a batch.`
        : "";
    return {
      widthIn: Math.max(0.75, Math.min(MAX_STRIP_LENGTH_IN, requiredIn)),
      heightIn: tapeH,
      dpi,
      autoComputed: true,
      totalMm,
      maxFittingCells: maxFittingPoles,
      geometryWarning,
    };
  }

  if (mode === "barcode") {
    const cfg = state.barcode || {};
    const lenIn = Math.max(0.75, Math.min(10, Number(cfg.lengthIn) || 2.25));
    return {
      widthIn: lenIn,
      heightIn: tapeH,
      dpi,
      autoComputed: false,
      geometryWarning: "",
    };
  }

  if (mode === "sleeve") {
    const cfg = state.sleeve || {};
    const lenIn = Math.max(0.5, Math.min(6, Number(cfg.lengthIn) || 1.5));
    return {
      widthIn: lenIn,
      heightIn: tapeH,
      dpi,
      autoComputed: false,
      geometryWarning: "",
    };
  }

  if (mode === "pipe-marker") {
    const cfg = state.pipeMarker || {};
    const lenIn = Math.max(1.0, Math.min(12, Number(cfg.lengthIn) || 3.0));
    return {
      widthIn: lenIn,
      heightIn: tapeH,
      dpi,
      autoComputed: false,
      geometryWarning: "",
    };
  }

  if (mode === "safety") {
    const cfg = state.safety || {};
    const lenIn = Math.max(1.0, Math.min(10, Number(cfg.lengthIn) || 2.75));
    return {
      widthIn: lenIn,
      heightIn: tapeH,
      dpi,
      autoComputed: false,
      geometryWarning: "",
    };
  }

  if (mode === "wire-wrap") {
    const odMm = Math.max(1.5, Math.min(30, Number(state.wireWrap?.cableOdMm) || 6.2));
    const overlap = Math.max(1.1, Math.min(2.5, Number(state.wireWrap?.wrapMultiplier) || 1.5));
    const computedIn = state.wireWrap?.autoLength !== false
      ? Math.max(0.75, Math.min(6.0, mmToIn(Math.PI * odMm * overlap)))
      : Math.max(0.5, Math.min(8.0, Number(state.wireWrap?.lengthIn) || 1.25));
    return {
      widthIn: computedIn,
      heightIn: tapeH,
      dpi,
      autoComputed: state.wireWrap?.autoLength !== false,
      geometryWarning: "",
    };
  }

  if (mode === "flag") {
    const wingIn = Math.max(0.4, Math.min(3.0, Number(state.flag?.wingLengthIn) || 0.9));
    const gapIn = mmToIn(Math.max(2, Math.min(25, Number(state.flag?.wrapGapMm) || 8)));
    return {
      widthIn: wingIn * 2 + gapIn,
      heightIn: tapeH,
      dpi,
      autoComputed: true,
      geometryWarning: "",
    };
  }

  if (mode === "patch-panel") {
    const { count, pitchMm, groupSize, groupGapMm } = getNormalizedPatchPanel(state.patchPanel);
    const numGaps = groupSize > 0 ? Math.floor((count - 1) / groupSize) : 0;
    const totalMm = count * pitchMm + numGaps * groupGapMm;
    const requiredIn = mmToIn(totalMm);
    const geometryWarning =
      requiredIn > MAX_STRIP_LENGTH_IN
        ? `Patch panel strip requires ${requiredIn.toFixed(2)}" (${totalMm.toFixed(1)} mm), exceeding the ${MAX_STRIP_LENGTH_IN}" single-strip limit. Reduce ports per strip or split across a batch.`
        : "";
    return {
      widthIn: Math.max(0.5, Math.min(MAX_STRIP_LENGTH_IN, requiredIn)),
      heightIn: tapeH,
      dpi,
      autoComputed: true,
      totalMm,
      geometryWarning,
    };
  }

  if (mode === "terminal-block") {
    const count = Math.max(1, Math.min(48, Math.floor(Number(state.terminalBlock?.count) || 8)));
    const pitchMm = Math.max(3, Math.min(30, Number(state.terminalBlock?.pitchMm) || 6.2));
    const totalMm = count * pitchMm;
    const requiredIn = mmToIn(totalMm);
    const geometryWarning =
      requiredIn > MAX_STRIP_LENGTH_IN
        ? `Terminal block strip requires ${requiredIn.toFixed(2)}" (${totalMm.toFixed(1)} mm), exceeding the ${MAX_STRIP_LENGTH_IN}" single-strip limit. Reduce terminals per strip or split across a batch.`
        : "";
    return {
      widthIn: Math.max(0.5, Math.min(MAX_STRIP_LENGTH_IN, requiredIn)),
      heightIn: tapeH,
      dpi,
      autoComputed: true,
      totalMm,
      geometryWarning,
    };
  }

  // General Text mode
  if (state.text?.autoLength) {
    const lines = String(item?.primaryText ?? state.text?.content ?? "").split("\n");
    const estWidthIn = measureAutoLengthIn(lines, supply, state.text, state, item);
    return {
      widthIn: estWidthIn,
      heightIn: tapeH,
      dpi,
      autoComputed: true,
      geometryWarning: "",
    };
  }

  return {
    widthIn: Math.max(0.5, Math.min(MAX_STRIP_LENGTH_IN, Number(state.text?.lengthIn) || supply.labelLengthIn || 2.0)),
    heightIn: tapeH,
    dpi,
    autoComputed: false,
    geometryWarning: "",
  };
}

/**
 * Renders a single label onto an HTMLCanvasElement.
 * When `forPrint === true`, produces crisp black-on-white thermal artwork sized strictly
 * to the printable band (never wasting height on clear self-lam tails, since BradySdk
 * scales the bitmap height into the cartridge's printable zone).
 */
export function renderLabelToCanvas(canvas, state, supply, item, options = {}) {
  const { forPrint = false, previewScale = 1 } = options;
  const dims = computeLabelDimensionsIn(state, supply, item);
  const dpi = dims.dpi;
  const scale = forPrint ? 1 : previewScale;

  const fullWidthPx = Math.max(48, Math.round(dims.widthIn * dpi * scale));
  const fullHeightPx = Math.max(36, Math.round(dims.heightIn * dpi * scale));
  const fullBand = getPrintableBandRect(fullWidthPx, fullHeightPx, supply, state);

  // For actual thermal printing on self-lam tape, render ONLY the printable band height
  // (e.g. 0.375" = 76px) so BradySdk fills 100% of the white printable zone at full font size.
  const widthPx = fullWidthPx;
  const heightPx = forPrint && fullBand.isSelfLam ? fullBand.h : fullHeightPx;
  const band =
    forPrint && fullBand.isSelfLam
      ? { ...fullBand, x: 0, y: 0, w: widthPx, h: heightPx, tailY: heightPx, tailH: 0 }
      : fullBand;

  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = !forPrint;

  const bg = forPrint ? "#ffffff" : supply.bgColor || "#ffffff";
  const fg = forPrint ? "#000000" : supply.fgColor || "#000000";

  // Fill background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, widthPx, heightPx);

  const mode = state.mode || "text";
  const itemOverride = item?.override || {};
  const layoutFit = itemOverride.layoutFit || state.layoutFit || "scale-each";
  const lineBalance = itemOverride.lineBalance || state.lineBalance || "auto";
  const widthScale = normalizeWidthScale(itemOverride.widthScale ?? state.widthScale ?? 1.0);
  const effDpi = dpi * scale;
  const padX = Math.max(3, Math.round(effDpi * 0.03));
  const padY =
    band.h <= 72 * scale
      ? Math.max(1, Math.round(scale))
      : Math.max(2, Math.round(Math.min(effDpi * 0.025, band.h * 0.04)));

  if (!forPrint && band.isSelfLam) {
    drawSelfLamTailGuide(ctx, band, widthPx, scale);
  }

  let smallestFontPx = null;
  let textClipped = false;
  let renderError = "";
  const recordTextMetrics = (res) => {
    if (!res) return;
    if (res.sizePx != null) {
      smallestFontPx = smallestFontPx == null ? res.sizePx : Math.min(smallestFontPx, res.sizePx);
    }
    if (res.clipped) textClipped = true;
  };

  if (mode === "text") {
    const cfg = state.text || {};
    const text = String(item?.primaryText ?? cfg.content ?? "");
    const lines = text.split("\n");
    const inverted = Boolean(cfg.inverted);
    const strokePx = Math.max(2, Math.round(effDpi * 0.013));

    if (inverted) {
      ctx.fillStyle = fg;
      ctx.fillRect(band.x + padX / 2, band.y + padY / 2, band.w - padX, band.h - padY);
    }

    drawBorder(
      ctx,
      band.x + padX / 2,
      band.y + padY / 2,
      band.w - padX,
      band.h - padY,
      cfg.border || "none",
      strokePx,
      inverted ? bg : fg
    );

    const innerPad = cfg.border && cfg.border !== "none" ? strokePx * 2.2 : 0;
    const box = {
      x: band.x + padX + innerPad,
      y: band.y + padY + innerPad,
      w: Math.max(8, band.w - (padX + innerPad) * 2),
      h: Math.max(8, band.h - (padY + innerPad) * 2),
    };

    const textColor = inverted ? bg : fg;
    const hasLogo = Boolean(state.media?.logoDataUrl && _cachedLogoImg && state.media.logoDataUrl === _cachedLogoSrc);
    const hasSymbol = Boolean(cfg.symbolId && cfg.symbolId !== "none");
    if (cfg.rotation !== 90 && (hasLogo || hasSymbol) && box.w > box.h * 1.4) {
      const mediaSize = Math.round(box.h * 0.86);
      const mediaPad = Math.max(4, Math.round(effDpi * 0.04));
      if (hasLogo) {
        drawDitheredLogo(
          ctx,
          _cachedLogoImg,
          box.x,
          box.y + (box.h - mediaSize) / 2,
          mediaSize,
          mediaSize,
          forPrint,
          Number(state.media?.logoThreshold) || 165
        );
      } else if (hasSymbol) {
        drawSymbolToCanvas(
          ctx,
          cfg.symbolId,
          box.x,
          box.y + (box.h - mediaSize) / 2,
          mediaSize,
          textColor
        );
      }
      box.x += mediaSize + mediaPad;
      box.w = Math.max(8, box.w - mediaSize - mediaPad);
    }

    if (cfg.rotation === 90) {
      ctx.save();
      ctx.translate(band.x + band.w / 2, band.y + band.h / 2);
      ctx.rotate(-Math.PI / 2);
      recordTextMetrics(
        drawMultilineText(
          ctx,
          lines,
          { x: -box.h / 2, y: -box.w / 2, w: box.h, h: box.w },
          {
            family: cfg.fontFamily,
            bold: cfg.bold !== false,
            italic: Boolean(cfg.italic),
            align: cfg.align || "center",
            valign: "middle",
            autoFit: cfg.autoFit !== false,
            fontPt: cfg.fontPt || 16,
            dpi: effDpi,
            scale,
            color: textColor,
            layoutFit,
            lineBalance,
            widthScale,
          }
        )
      );
      ctx.restore();
    } else {
      recordTextMetrics(
        drawMultilineText(ctx, lines, box, {
          family: cfg.fontFamily,
          bold: cfg.bold !== false,
          italic: Boolean(cfg.italic),
          align: cfg.align || "center",
          valign: cfg.valign || "middle",
          autoFit: cfg.autoFit !== false,
          fontPt: cfg.fontPt || 16,
          dpi: effDpi,
          scale,
          color: textColor,
          layoutFit,
          lineBalance,
          widthScale,
        })
      );
    }
  } else if (mode === "wire-wrap") {
    const cfg = state.wireWrap || {};
    const rawWrap = String(item?.primaryText ?? cfg.text ?? "").trim();
    const text = rawWrap || (forPrint ? "" : "CBL-01");
    if (forPrint && !rawWrap) {
      renderError = "Wire wrap text is blank.";
    }
    const lines = text.split("\n");
    const printableIn = band.h / effDpi;

    const repeats =
      cfg.repeatMode === "fixed"
        ? Math.max(1, Math.min(8, Math.floor(Number(cfg.repeatCount) || 3)))
        : Math.max(
            band.isSelfLam ? 1 : 2,
            Math.min(6, Math.floor(printableIn / 0.17))
          );

    if (cfg.orientation === "vertical") {
      const colW = (band.w - padX * 2) / repeats;
      for (let i = 0; i < repeats; i++) {
        const cx = band.x + padX + colW * (i + 0.5);
        const cy = band.y + band.h / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-Math.PI / 2);
        recordTextMetrics(
          drawMultilineText(
            ctx,
            lines,
            {
              x: -(band.h - padY * 2) / 2,
              y: -colW * 0.44,
              w: band.h - padY * 2,
              h: colW * 0.88,
            },
            {
              family: cfg.fontFamily || "mono",
              bold: cfg.bold !== false,
              align: "center",
              autoFit: true,
              dpi: effDpi,
              scale,
              color: fg,
              layoutFit,
              lineBalance,
              widthScale,
            }
          )
        );
        ctx.restore();
      }
    } else {
      // Repeat vertically within the printable band (top 0.375" white zone on M21-750-427 self-lam!)
      const usableH = Math.max(8, band.h - padY * 2);
      const rowH = usableH / repeats;
      for (let i = 0; i < repeats; i++) {
        recordTextMetrics(
          drawMultilineText(
            ctx,
            lines,
            {
              x: band.x + padX,
              y: band.y + padY + i * rowH + rowH * 0.04,
              w: Math.max(8, band.w - padX * 2),
              h: Math.max(6, rowH * 0.92),
            },
            {
              family: cfg.fontFamily || "mono",
              bold: cfg.bold !== false,
              align: "center",
              autoFit: true,
              dpi: effDpi,
              scale,
              color: fg,
              layoutFit,
              lineBalance,
              widthScale,
            }
          )
        );
        if (cfg.showDividers && i < repeats - 1) {
          ctx.save();
          ctx.strokeStyle = fg;
          ctx.lineWidth = Math.max(1, Math.round(effDpi * 0.006));
          ctx.setLineDash([4 * scale, 4 * scale]);
          const divY = Math.round(band.y + padY + (i + 1) * rowH);
          ctx.beginPath();
          ctx.moveTo(band.x + padX, divY);
          ctx.lineTo(band.x + band.w - padX, divY);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  } else if (mode === "flag") {
    const cfg = state.flag || {};
    const wingIn = Math.max(0.4, Math.min(3.0, Number(cfg.wingLengthIn) || 0.9));
    const wingPx = Math.round(wingIn * effDpi);
    const gapPx = Math.max(8, widthPx - wingPx * 2);
    const rightX = wingPx + gapPx;
    const strokePx = Math.max(2, Math.round(effDpi * 0.012));

    const faceAText = String(item?.primaryText ?? cfg.faceA ?? "").split("\n");
    const faceBText = String(
      item?.secondaryText ?? (cfg.mirror ? cfg.faceA : cfg.faceB) ?? ""
    ).split("\n");

    // Draw fold/wrap center zone indicator
    if (!forPrint) {
      ctx.save();
      ctx.fillStyle = "rgba(212, 140, 70, 0.16)";
      ctx.fillRect(wingPx, 0, gapPx, heightPx);
      ctx.strokeStyle = "rgba(212, 140, 70, 0.85)";
      ctx.setLineDash([5 * scale, 4 * scale]);
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath();
      ctx.moveTo(wingPx, 0);
      ctx.lineTo(wingPx, heightPx);
      ctx.moveTo(rightX, 0);
      ctx.lineTo(rightX, heightPx);
      ctx.stroke();
      ctx.restore();
    }

    if (cfg.foldTicks !== false) {
      // Tiny alignment ticks on top and bottom edges so technician folds dead-center
      const tickH = Math.max(5, Math.round(heightPx * 0.1));
      ctx.save();
      ctx.strokeStyle = fg;
      ctx.lineWidth = Math.max(1.5, Math.round(effDpi * 0.009));
      const midX = Math.round(widthPx / 2);
      ctx.beginPath();
      ctx.moveTo(midX, 0);
      ctx.lineTo(midX, tickH);
      ctx.moveTo(midX, heightPx - tickH);
      ctx.lineTo(midX, heightPx);
      ctx.stroke();
      ctx.restore();
    }

    const wingPad = padX;
    if (cfg.border && cfg.border !== "none") {
      drawBorder(ctx, wingPad / 2, padY / 2, wingPx - wingPad, heightPx - padY, cfg.border, strokePx, fg);
      drawBorder(ctx, rightX + wingPad / 2, padY / 2, wingPx - wingPad, heightPx - padY, cfg.border, strokePx, fg);
    }

    const innerInset = cfg.border && cfg.border !== "none" ? strokePx * 2.2 : 0;
    const leftBox = {
      x: wingPad + innerInset,
      y: padY + innerInset,
      w: Math.max(8, wingPx - (wingPad + innerInset) * 2),
      h: Math.max(8, heightPx - (padY + innerInset) * 2),
    };
    const rightBox = {
      x: rightX + wingPad + innerInset,
      y: padY + innerInset,
      w: Math.max(8, wingPx - (wingPad + innerInset) * 2),
      h: Math.max(8, heightPx - (padY + innerInset) * 2),
    };

    const textOpts = {
      family: cfg.fontFamily || "sans",
      bold: cfg.bold !== false,
      align: cfg.align || "center",
      autoFit: true,
      dpi: effDpi,
      scale,
      color: fg,
      layoutFit,
      lineBalance,
      widthScale,
    };

    drawMultilineText(ctx, faceAText, leftBox, textOpts);
    if (cfg.flagType === "p-flag") {
      // P-Flag rotates the back wing 180° so both sides read right-side-up when folded over
      ctx.save();
      ctx.translate(rightBox.x + rightBox.w / 2, rightBox.y + rightBox.h / 2);
      ctx.rotate(Math.PI);
      drawMultilineText(
        ctx,
        faceBText,
        { x: -rightBox.w / 2, y: -rightBox.h / 2, w: rightBox.w, h: rightBox.h },
        textOpts
      );
      ctx.restore();
    } else {
      drawMultilineText(ctx, faceBText, rightBox, textOpts);
    }
  } else if (mode === "patch-panel") {
    const cfg = state.patchPanel || {};
    const cells = item?.cells || [];
    const norm = getNormalizedPatchPanel(cfg);
    const count = Math.max(1, cells.length || norm.count);
    const pitchPx = mmToIn(norm.pitchMm) * effDpi;
    const groupSize = norm.groupSize;
    const groupGapPx = mmToIn(norm.groupGapMm) * effDpi;
    const strokePx = Math.max(1.5, Math.round(effDpi * 0.01));

    if (cfg.outerBorder !== false) {
      drawBorder(ctx, strokePx / 2, strokePx / 2, widthPx - strokePx, heightPx - strokePx, "solid", strokePx, fg);
    }

    let cursorX = 0;
    for (let i = 0; i < count; i++) {
      if (i > 0 && groupSize > 0 && i % groupSize === 0 && groupGapPx > 0) {
        if (!forPrint) {
          ctx.fillStyle = "rgba(212, 140, 70, 0.14)";
          ctx.fillRect(cursorX, 0, groupGapPx, heightPx);
        }
        if (cfg.separators !== "none") {
          ctx.fillStyle = fg;
          ctx.fillRect(Math.round(cursorX), 0, Math.max(1, strokePx), heightPx);
          ctx.fillRect(Math.round(cursorX + groupGapPx - strokePx), 0, Math.max(1, strokePx), heightPx);
        }
        cursorX += groupGapPx;
      }

      const cell = cells[i] || { top: `${i + 1}`, bottom: "" };
      const cellPad = Math.max(3, Math.round(pitchPx * 0.08));

      if (i > 0 && cfg.separators !== "none" && !(groupSize > 0 && i % groupSize === 0)) {
        ctx.save();
        ctx.strokeStyle = fg;
        ctx.lineWidth = strokePx;
        ctx.beginPath();
        if (cfg.separators === "ticks") {
          const tick = Math.max(5, Math.round(heightPx * 0.14));
          ctx.moveTo(cursorX, 0);
          ctx.lineTo(cursorX, tick);
          ctx.moveTo(cursorX, heightPx - tick);
          ctx.lineTo(cursorX, heightPx);
        } else {
          ctx.moveTo(cursorX, 0);
          ctx.lineTo(cursorX, heightPx);
        }
        ctx.stroke();
        ctx.restore();
      }

      const hasSub = Boolean(cell.bottom && cell.bottom.trim());
      if (hasSub) {
        drawMultilineText(
          ctx,
          [cell.top],
          {
            x: cursorX + cellPad,
            y: padY,
            w: Math.max(6, pitchPx - cellPad * 2),
            h: Math.max(6, (heightPx - padY * 2) * 0.58),
          },
          {
            family: cfg.fontFamily || "mono",
            bold: true,
            align: "center",
            autoFit: true,
            dpi: effDpi,
            scale,
            color: fg,
            widthScale,
          }
        );
        drawMultilineText(
          ctx,
          [cell.bottom],
          {
            x: cursorX + cellPad,
            y: padY + (heightPx - padY * 2) * 0.6,
            w: Math.max(6, pitchPx - cellPad * 2),
            h: Math.max(6, (heightPx - padY * 2) * 0.38),
          },
          {
            family: cfg.fontFamily || "sans",
            bold: false,
            align: "center",
            autoFit: true,
            dpi: effDpi,
            scale,
            color: fg,
            widthScale,
          }
        );
      } else {
        drawMultilineText(
          ctx,
          String(cell.top || "").split("\n"),
          {
            x: cursorX + cellPad,
            y: padY,
            w: Math.max(6, pitchPx - cellPad * 2),
            h: Math.max(6, heightPx - padY * 2),
          },
          {
            family: cfg.fontFamily || "mono",
            bold: cfg.bold !== false,
            align: "center",
            autoFit: true,
            dpi: effDpi,
            scale,
            color: fg,
            widthScale,
          }
        );
      }

      cursorX += pitchPx;
    }
  } else if (mode === "terminal-block") {
    const cfg = state.terminalBlock || {};
    const cells = item?.cells || [];
    const count = Math.max(1, cells.length || Math.floor(Number(cfg.count) || 8));
    // Always preserve exact physical pitch rather than rescaling to fit a capped canvas.
    const pitchPx = mmToIn(Math.max(3, Math.min(30, Number(cfg.pitchMm) || 6.2))) * effDpi;
    const strokePx = Math.max(1.5, Math.round(effDpi * 0.01));

    if (cfg.outerBorder !== false) {
      drawBorder(ctx, strokePx / 2, strokePx / 2, widthPx - strokePx, heightPx - strokePx, "solid", strokePx, fg);
    }

    for (let i = 0; i < count; i++) {
      const cellX = i * pitchPx;
      const cell = cells[i] || { top: `T${i + 1}`, bottom: "" };

      if (i > 0 && cfg.separators !== "none") {
        ctx.save();
        ctx.strokeStyle = fg;
        ctx.lineWidth = strokePx;
        ctx.beginPath();
        if (cfg.separators === "ticks") {
          const tick = Math.max(5, Math.round(heightPx * 0.14));
          ctx.moveTo(cellX, 0);
          ctx.lineTo(cellX, tick);
          ctx.moveTo(cellX, heightPx - tick);
          ctx.lineTo(cellX, heightPx);
        } else {
          ctx.moveTo(cellX, 0);
          ctx.lineTo(cellX, heightPx);
        }
        ctx.stroke();
        ctx.restore();
      }

      const cellPad = Math.max(2, Math.round(pitchPx * 0.1));
      const lines = String(cell.top || "").split("\n");

      if (cfg.orientation === "vertical") {
        ctx.save();
        ctx.translate(cellX + pitchPx / 2, heightPx / 2);
        ctx.rotate(-Math.PI / 2);
        drawMultilineText(
          ctx,
          lines,
          {
            x: -(heightPx - padY * 2) / 2,
            y: -(pitchPx - cellPad * 2) / 2,
            w: Math.max(6, heightPx - padY * 2),
            h: Math.max(6, pitchPx - cellPad * 2),
          },
          {
            family: cfg.fontFamily || "mono",
            bold: cfg.bold !== false,
            align: "center",
            autoFit: true,
            dpi: effDpi,
            scale,
            color: fg,
            widthScale,
          }
        );
        ctx.restore();
      } else {
        drawMultilineText(
          ctx,
          lines,
          {
            x: cellX + cellPad,
            y: padY,
            w: Math.max(6, pitchPx - cellPad * 2),
            h: Math.max(6, heightPx - padY * 2),
          },
          {
            family: cfg.fontFamily || "mono",
            bold: cfg.bold !== false,
            align: "center",
            autoFit: true,
            dpi: effDpi,
            scale,
            color: fg,
            widthScale,
          }
        );
      }
    }
  } else if (mode === "barcode") {
    const cfg = state.barcode || {};
    const value = String(item?.primaryText ?? cfg.value ?? "").trim();
    const caption = String(item?.secondaryText ?? cfg.labelText ?? "").trim();
    const symMeta = BARCODE_SYMBOLOGIES.find((s) => s.id === (cfg.symbology || "code128")) || BARCODE_SYMBOLOGIES[0];
    const strokePx = Math.max(2, Math.round(effDpi * 0.012));

    if (cfg.border && cfg.border !== "none") {
      drawBorder(ctx, band.x + padX / 2, band.y + padY / 2, band.w - padX, band.h - padY, cfg.border, strokePx, fg);
    }
    const inset = cfg.border && cfg.border !== "none" ? strokePx * 2 : 0;
    const inner = {
      x: band.x + padX + inset,
      y: band.y + padY + inset,
      w: Math.max(12, band.w - (padX + inset) * 2),
      h: Math.max(12, band.h - (padY + inset) * 2),
    };

    const bcRes = renderBarcodeCanvas(value, cfg, fg);
    const sideBySide = Boolean(caption) && (symMeta.is2D || cfg.textPosition === "side");
    let bcBox = inner;
    let txtBox = null;

    if (caption) {
      if (sideBySide) {
        const bcW = symMeta.is2D
          ? Math.min(inner.h, Math.round(inner.w * 0.42))
          : Math.round(inner.w * 0.56);
        const gap = Math.max(4, Math.round(effDpi * 0.05));
        bcBox = { x: inner.x, y: inner.y, w: bcW, h: inner.h };
        txtBox = {
          x: inner.x + bcW + gap,
          y: inner.y,
          w: Math.max(8, inner.w - bcW - gap),
          h: inner.h,
        };
      } else {
        const txtH = Math.max(14, Math.round(inner.h * 0.28));
        bcBox = { x: inner.x, y: inner.y, w: inner.w, h: Math.max(12, inner.h - txtH - 2) };
        txtBox = { x: inner.x, y: inner.y + bcBox.h + 2, w: inner.w, h: txtH };
      }
    }

    if (bcRes.canvas) {
      const cw = bcRes.canvas.width;
      const ch = bcRes.canvas.height;
      let drawW = bcBox.w;
      let drawH = bcBox.h;
      if (symMeta.is2D) {
        const sq = Math.min(bcBox.w, bcBox.h);
        drawW = sq;
        drawH = sq;
      } else {
        const ratio = Math.min(bcBox.w / cw, bcBox.h / ch);
        drawW = Math.max(8, Math.round(cw * ratio));
        drawH = Math.max(8, Math.round(ch * ratio));
      }
      const bx = Math.round(bcBox.x + (bcBox.w - drawW) / 2);
      const by = Math.round(bcBox.y + (bcBox.h - drawH) / 2);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bcRes.canvas, bx, by, drawW, drawH);
      ctx.restore();
    } else {
      renderError = bcRes.error || "Invalid barcode value.";
      if (!forPrint) {
        drawMultilineText(ctx, [renderError], bcBox, {
          family: "mono",
          bold: true,
          align: "center",
          autoFit: true,
          dpi: effDpi,
          scale,
          color: fg,
        });
      }
    }

    if (txtBox && caption) {
      recordTextMetrics(
        drawMultilineText(ctx, caption.split("\n"), txtBox, {
          family: cfg.fontFamily || "sans",
          bold: true,
          align: sideBySide ? "left" : "center",
          autoFit: true,
          dpi: effDpi,
          scale,
          color: fg,
          layoutFit,
          lineBalance,
          widthScale,
        })
      );
    }
  } else if (mode === "breaker-box") {
    const cfg = state.breakerBox || {};
    const cells = item?.cells || [];
    const count = Math.max(1, cells.length || Math.floor(Number(cfg.count) || 8));
    const pitchPx = mmToIn(Math.max(10, Math.min(40, Number(cfg.pitchMm) || 25.4))) * effDpi;
    const strokePx = Math.max(1.5, Math.round(effDpi * 0.011));

    if (cfg.outerBorder !== false) {
      drawBorder(ctx, strokePx / 2, strokePx / 2, widthPx - strokePx, heightPx - strokePx, "solid", strokePx, fg);
    }
    for (let i = 0; i < count; i++) {
      const cellX = i * pitchPx;
      const cell = cells[i] || { top: `CKT ${i + 1}`, bottom: "" };
      if (i > 0 && cfg.separators !== "none") {
        ctx.save();
        ctx.strokeStyle = fg;
        ctx.lineWidth = strokePx;
        ctx.beginPath();
        ctx.moveTo(cellX, 0);
        ctx.lineTo(cellX, heightPx);
        ctx.stroke();
        ctx.restore();
      }
      const cellPad = Math.max(3, Math.round(pitchPx * 0.07));
      const innerH = Math.max(8, heightPx - padY * 2);
      const hasDesc = Boolean(cell.bottom && cell.bottom.trim());
      if (cfg.orientation === "vertical") {
        ctx.save();
        ctx.translate(cellX + pitchPx / 2, heightPx / 2);
        ctx.rotate(-Math.PI / 2);
        drawMultilineText(
          ctx,
          hasDesc ? [cell.top, cell.bottom] : String(cell.top || "").split("\n"),
          {
            x: -innerH / 2,
            y: -(pitchPx - cellPad * 2) / 2,
            w: innerH,
            h: Math.max(6, pitchPx - cellPad * 2),
          },
          { family: cfg.fontFamily || "sans", bold: true, align: "center", autoFit: true, dpi: effDpi, scale, color: fg, widthScale }
        );
        ctx.restore();
      } else if (hasDesc) {
        drawMultilineText(
          ctx,
          [cell.top],
          { x: cellX + cellPad, y: padY, w: Math.max(6, pitchPx - cellPad * 2), h: innerH * 0.44 },
          { family: "mono", bold: true, align: "center", autoFit: true, dpi: effDpi, scale, color: fg, widthScale }
        );
        drawMultilineText(
          ctx,
          [cell.bottom],
          { x: cellX + cellPad, y: padY + innerH * 0.48, w: Math.max(6, pitchPx - cellPad * 2), h: innerH * 0.5 },
          { family: cfg.fontFamily || "sans", bold: false, align: "center", autoFit: true, dpi: effDpi, scale, color: fg, widthScale }
        );
      } else {
        drawMultilineText(
          ctx,
          String(cell.top || "").split("\n"),
          { x: cellX + cellPad, y: padY, w: Math.max(6, pitchPx - cellPad * 2), h: innerH },
          { family: cfg.fontFamily || "sans", bold: true, align: "center", autoFit: true, dpi: effDpi, scale, color: fg, widthScale }
        );
      }
    }
  } else if (mode === "sleeve") {
    const cfg = state.sleeve || {};
    const rawSleeve = String(item?.primaryText ?? cfg.text ?? "").trim();
    if (forPrint && !rawSleeve) {
      renderError = "Heat-shrink sleeve text is blank.";
    }
    const text = rawSleeve || (forPrint ? "" : "W-101");
    const lines = text.split("\n");
    // Draw subtle heat-shrink flattened sleeve crease lines in preview
    if (!forPrint) {
      ctx.save();
      ctx.strokeStyle = "rgba(212, 140, 70, 0.55)";
      ctx.setLineDash([6 * scale, 4 * scale]);
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      const margin = Math.round(heightPx * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, margin);
      ctx.lineTo(widthPx, margin);
      ctx.moveTo(0, heightPx - margin);
      ctx.lineTo(widthPx, heightPx - margin);
      ctx.stroke();
      ctx.restore();
    }
    const sleevePadY = Math.max(padY, Math.round(band.h * 0.12));
    const repeats = cfg.repeatTwo ? 2 : 1;
    const slotH = (band.h - sleevePadY * 2) / repeats;
    for (let r = 0; r < repeats; r++) {
      recordTextMetrics(
        drawMultilineText(
          ctx,
          lines,
          {
            x: band.x + padX * 1.4,
            y: band.y + sleevePadY + r * slotH,
            w: Math.max(8, band.w - padX * 2.8),
            h: Math.max(8, slotH),
          },
          {
            family: cfg.fontFamily || "mono",
            bold: cfg.bold !== false,
            align: "center",
            autoFit: true,
            dpi: effDpi,
            scale,
            color: fg,
            layoutFit,
            lineBalance,
            widthScale,
          }
        )
      );
    }
  } else if (mode === "pipe-marker") {
    const cfg = state.pipeMarker || {};
    const rawPipe = String(item?.primaryText ?? cfg.text ?? "").trim();
    if (forPrint && !rawPipe) {
      renderError = "Pipe marker contents text is blank.";
    }
    const primary = rawPipe || (forPrint ? "" : "PIPE CONTENTS");
    const secondary = String(item?.secondaryText ?? cfg.subText ?? "").trim();
    const inverted = Boolean(cfg.inverted);
    const arrowDir = cfg.arrowDir || "right";
    const ink = inverted ? bg : fg;

    if (inverted) {
      ctx.fillStyle = fg;
      ctx.fillRect(band.x + padX / 2, band.y + padY / 2, band.w - padX, band.h - padY);
    }
    if (cfg.border !== "none") {
      drawBorder(ctx, band.x + padX / 2, band.y + padY / 2, band.w - padX, band.h - padY, "solid", Math.max(2, Math.round(effDpi * 0.012)), ink);
    }
    const arrowSize = Math.round(Math.min(band.h * 0.72, band.w * 0.22));
    const innerPad = Math.max(padX * 1.4, Math.round(effDpi * 0.06));
    let leftX = band.x + innerPad;
    let rightX = band.x + band.w - innerPad;

    if (arrowDir === "left" || arrowDir === "both") {
      drawSymbolToCanvas(ctx, "arrow-left", leftX, band.y + (band.h - arrowSize) / 2, arrowSize, ink);
      leftX += arrowSize + padX;
    }
    if (arrowDir === "right" || arrowDir === "both") {
      rightX -= arrowSize;
      drawSymbolToCanvas(ctx, "arrow-right", rightX, band.y + (band.h - arrowSize) / 2, arrowSize, ink);
      rightX -= padX;
    }

    const lines = secondary ? [primary, secondary] : primary.split("\n");
    recordTextMetrics(
      drawMultilineText(
        ctx,
        lines,
        {
          x: leftX,
          y: band.y + padY * 1.4,
          w: Math.max(12, rightX - leftX),
          h: Math.max(10, band.h - padY * 2.8),
        },
        {
          family: cfg.fontFamily || "sans",
          bold: true,
          align: "center",
          autoFit: true,
          dpi: effDpi,
          scale,
          color: ink,
          layoutFit,
          lineBalance,
          widthScale,
        }
      )
    );
  } else if (mode === "safety") {
    const cfg = state.safety || {};
    const header = String(item?.secondaryText ?? cfg.header ?? "WARNING").trim() || "WARNING";
    const rawMsg = String(item?.primaryText ?? cfg.message ?? "").trim();
    if (forPrint && !rawMsg) {
      renderError = "Safety message text is blank.";
    }
    const message = rawMsg || (forPrint ? "" : "SAFETY MESSAGE");
    const symbolId = cfg.symbolId || "warning";
    const strokePx = Math.max(2, Math.round(effDpi * 0.014));

    drawBorder(ctx, band.x + padX / 2, band.y + padY / 2, band.w - padX, band.h - padY, "solid", strokePx, fg);
    const ix = band.x + padX / 2 + strokePx;
    const iy = band.y + padY / 2 + strokePx;
    const iw = Math.max(12, band.w - padX - strokePx * 2);
    const ih = Math.max(12, band.h - padY - strokePx * 2);

    const headerH = Math.max(14, Math.round(ih * 0.36));
    ctx.fillStyle = fg;
    ctx.fillRect(ix, iy, iw, headerH);

    // Header text (inverted white on black bar)
    drawMultilineText(
      ctx,
      [header.toUpperCase()],
      { x: ix + padX, y: iy + 1, w: Math.max(8, iw - padX * 2), h: Math.max(8, headerH - 2) },
      { family: "sans", bold: true, align: "center", autoFit: true, dpi: effDpi, scale, color: bg, widthScale }
    );

    const bodyY = iy + headerH + Math.max(2, Math.round(scale * 2));
    const bodyH = Math.max(10, ih - headerH - Math.max(3, Math.round(scale * 3)));
    let bodyX = ix + padX;
    let bodyW = Math.max(10, iw - padX * 2);

    if (symbolId && symbolId !== "none" && bodyW > bodyH * 1.6) {
      const symSize = Math.round(bodyH * 0.88);
      drawSymbolToCanvas(ctx, symbolId, bodyX, bodyY + (bodyH - symSize) / 2, symSize, fg);
      bodyX += symSize + padX;
      bodyW = Math.max(8, bodyW - symSize - padX);
    }

    recordTextMetrics(
      drawMultilineText(
        ctx,
        message.split("\n"),
        { x: bodyX, y: bodyY, w: bodyW, h: bodyH },
        {
          family: cfg.fontFamily || "sans",
          bold: true,
          align: "center",
          autoFit: true,
          dpi: effDpi,
          scale,
          color: fg,
          layoutFit,
          lineBalance,
          widthScale,
        }
      )
    );
  }

  // Apply clean 1-bit monochrome thermal threshold for print bitmaps so edges stay razor-sharp at 203 dpi,
  // and trim excess left/right whitespace on Auto-Length continuous text labels to minimize tape waste.
  let finalWidthPx = widthPx;
  if (forPrint) {
    const imgData = ctx.getImageData(0, 0, widthPx, heightPx);
    const data = imgData.data;
    let minInkX = widthPx;
    let maxInkX = -1;
    for (let y = 0; y < heightPx; y++) {
      for (let x = 0; x < widthPx; x++) {
        const i = (y * widthPx + x) * 4;
        const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        const v = lum < 175 ? 0 : 255;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 255;
        if (v === 0) {
          if (x < minInkX) minInkX = x;
          if (x > maxInkX) maxInkX = x;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const shouldTrimHorizontal =
      mode === "text" &&
      Boolean(state.text?.autoLength) &&
      !supply.isDieCut &&
      (!state.text?.border || state.text.border === "none") &&
      !state.text?.inverted &&
      maxInkX > minInkX;

    if (shouldTrimHorizontal) {
      const sidePad = Math.max(4, Math.round(dpi * 0.025)); // ~5 px (0.025") per side
      const cropX = Math.max(0, minInkX - sidePad);
      const cropRight = Math.min(widthPx, maxInkX + 1 + sidePad);
      const croppedW = Math.max(36, cropRight - cropX);
      if (croppedW < widthPx - 6) {
        const cropped = ctx.getImageData(cropX, 0, croppedW, heightPx);
        canvas.width = croppedW;
        ctx.putImageData(cropped, 0, 0);
        finalWidthPx = croppedW;
      }
    }
  }

  const minFontPt =
    smallestFontPx != null ? Number(((smallestFontPx / scale) * (72 / dpi)).toFixed(1)) : null;
  const readabilityWarning = textClipped
    ? `Text overflows the ${dims.widthIn.toFixed(2)}" label width and would clip - shorten text, scale Width to 75% or 50%, or enable Wrap Long Lines.`
    : minFontPt != null && minFontPt < 8 && !state.text?.autoLength && !supply.isDieCut
      ? `Smallest text is ${minFontPt} pt at ${dims.widthIn.toFixed(2)}" fixed length - try 75%/50% Width, Auto Length, or a wider label.`
      : "";

  const finalWidthIn = forPrint ? finalWidthPx / dpi : dims.widthIn;
  const renderedHeightIn = heightPx / (dpi * scale);

  return {
    widthPx: finalWidthPx,
    heightPx,
    widthIn: finalWidthIn,
    heightIn: dims.heightIn,
    renderedHeightIn,
    widthMm: inToMm(finalWidthIn),
    heightMm: inToMm(dims.heightIn),
    dpi,
    widthScale,
    minFontPt,
    clipped: textClipped,
    readabilityWarning,
    geometryWarning: dims.geometryWarning || "",
    renderError,
  };
}

/**
 * Produces a loaded HTMLImageElement ready to hand to bradySdk.printBitmap / printBitmaps.
 */
export async function renderItemToPrintImage(state, supply, item) {
  const canvas = document.createElement("canvas");
  const metrics = renderLabelToCanvas(canvas, state, supply, item, { forPrint: true, previewScale: 1 });
  if (metrics.renderError) {
    throw new Error(metrics.renderError);
  }
  const dataUrl = canvas.toDataURL("image/png");
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  return { img, dataUrl, width: canvas.width, height: canvas.height, metrics };
}
