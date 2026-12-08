// Pure client-side & Node parser for Brady Express Labels / Brady Workstation
// .BWS and .BWT (brcudf2bin) files, Brady custom part .XML files, and native
// PrintUtilBrady .pub.json project files.

import { findPresetBySupplyName, inferSupplyColors } from "./supplies.js";

const TEXT_DECODER = new TextDecoder("utf-8", { fatal: false });
const OBJECT_GUID_BYTES = new Uint8Array([
  0x10, 0xb0, 0x4e, 0xbe, 0xcf, 0x7b, 0x03, 0xde,
  0x11, 0x8c, 0x30, 0x08, 0x00, 0x20, 0x0c, 0x9a, 0x66,
]);
const RECT_ANCHOR_BYTES = new Uint8Array([
  0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00,
]);
const FONT_SIZE_KEY_BYTES = new TextEncoder().encode(
  "OriginalFontSizeForLinemodeAutosizeFontKey"
);
const PNG_SIG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_IEND = new Uint8Array([0x49, 0x45, 0x4e, 0x44]);

function read7BitInt(bytes, offset, limit = bytes.length) {
  let value = 0;
  let mult = 1;
  let pos = offset;
  let count = 0;
  while (pos < limit && count < 4) {
    const b = bytes[pos++];
    value += (b & 0x7f) * mult;
    if ((b & 0x80) === 0) return { value, next: pos };
    mult *= 128;
    count++;
  }
  // Reject 5-byte / overflowing varints to prevent signed 32-bit wraparound.
  return null;
}

function readLengthPrefixedString(bytes, offset, maxLen = 2 * 1024 * 1024, limit = bytes.length) {
  const safeLimit = Math.min(bytes.length, limit);
  const hdr = read7BitInt(bytes, offset, safeLimit);
  if (!hdr || hdr.value < 0 || hdr.value > maxLen || hdr.next + hdr.value > safeLimit) {
    return null;
  }
  const str = TEXT_DECODER.decode(bytes.subarray(hdr.next, hdr.next + hdr.value));
  return { value: str, next: hdr.next + hdr.value };
}

function findSequence(bytes, needle, from = 0, end = bytes.length) {
  const limit = Math.min(end, bytes.length) - needle.length;
  for (let i = Math.max(0, from); i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) {
      if (bytes[i + j] !== needle[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return i;
  }
  return -1;
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, "&");
}

function extractXmlTag(xml, tag) {
  if (!xml) return "";
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
  const m = xml.match(re);
  return m ? decodeXmlEntities(m[1].trim()) : "";
}

function parseOpenTagAttributes(xml, tag) {
  if (!xml) return {};
  const re = new RegExp(`<${tag}\\b([^>]*)/?>`, "i");
  const m = xml.match(re);
  if (!m) return {};
  const attrs = {};
  const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let am;
  while ((am = attrRe.exec(m[1])) !== null) {
    attrs[am[1].toLowerCase()] = decodeXmlEntities((am[2] ?? am[3] ?? "").trim());
  }
  return attrs;
}

export function parseBradyPartInfoXml(xml) {
  if (!xml || typeof xml !== "string") return null;
  const partMatch = xml.match(/<Part\b[^>]*>[\s\S]*?<\/Part>/i);
  const scope = partMatch ? partMatch[0] : xml;

  const relatedAttrs = parseOpenTagAttributes(scope, "RelatedPart");
  const zoneAttrs = parseOpenTagAttributes(scope, "Zone");

  // Prefer direct child <Name> outside <Zone> so <Zone><Name>Zone1</Name></Zone> never shadows part name.
  const scopeNoZones = scope.replace(/<Zone\b[\s\S]*?(?:<\/Zone>|\/>)/gi, "");
  const name = extractXmlTag(scopeNoZones, "Name") || relatedAttrs.partname || "";
  const yNumber = extractXmlTag(scopeNoZones, "DefaultYNumber") || relatedAttrs.ynumber || "";
  const rawW = Number(extractXmlTag(scopeNoZones, "Width"));
  const rawH = Number(extractXmlTag(scopeNoZones, "Height"));
  const isContinuousStr = extractXmlTag(scopeNoZones, "IsContinuous");
  const sensorType = extractXmlTag(scopeNoZones, "SensorType");
  const zoneW = Number(zoneAttrs.width);
  const zoneH = Number(zoneAttrs.height);
  const zoneOffX = Number(zoneAttrs.offsetx);

  if (!name && !(rawW > 0)) return null;

  const matched = findPresetBySupplyName(name);
  const toIn = (v) => {
    if (!Number.isFinite(v) || v <= 0) return 0;
    const inches = v > 50 ? v / 10000 : v;
    return inches > 0 && inches <= 30 ? inches : 0;
  };
  const widthIn = toIn(rawW) || matched?.tapeHeightIn || 0.75;
  const heightIn = toIn(rawH) || matched?.dieCutLengthIn || matched?.defaultLengthIn || 1.5;
  const zoneWidthIn = toIn(zoneW);
  const zoneHeightIn = toIn(zoneH);
  const isContinuous =
    isContinuousStr
      ? /^true$/i.test(isContinuousStr)
      : sensorType
        ? !/die|notch|gap/i.test(sensorType)
        : matched
          ? !matched.isDieCut
          : true;
  const isDieCut = !isContinuous;
  const isPermaSleeve = Boolean(matched?.isPermaSleeve) || /-C-342\b|342/i.test(name);
  const isSelfLam =
    !isPermaSleeve &&
    (Boolean(matched?.isSelfLam) ||
      /427/i.test(name) ||
      (zoneWidthIn > 0 && zoneWidthIn < widthIn * 0.85));
  const printZoneRatio = isSelfLam
    ? zoneWidthIn > 0 && zoneWidthIn < widthIn * 0.9
      ? Math.max(0.25, Math.min(0.85, zoneWidthIn / widthIn))
      : matched?.printZoneRatio ?? 0.5
    : 1.0;

  const colors = inferSupplyColors(name);
  return {
    source: "bws",
    id: matched?.id || name || "BWS-SUPPLY",
    name: name || matched?.name || "Imported Brady Cartridge",
    yNumber: yNumber || "",
    material:
      matched?.material ||
      (isPermaSleeve ? "B-342 PermaSleeve" : isSelfLam ? "B-427 Self-Lam" : "Brady M21 Supply"),
    tapeHeightIn: Number(widthIn.toFixed(4)),
    dieCutLengthIn: isDieCut ? Number((zoneHeightIn || heightIn).toFixed(4)) : null,
    defaultLengthIn: Number((zoneHeightIn || heightIn || 1.5).toFixed(4)),
    labelLengthIn: Number((zoneHeightIn || heightIn || 1.5).toFixed(4)),
    isDieCut,
    isSelfLam,
    isPermaSleeve,
    printZoneRatio,
    printableHeightIn: isSelfLam ? Number((widthIn * printZoneRatio).toFixed(4)) : Number(widthIn.toFixed(4)),
    defaultXOffset: matched?.defaultXOffset || (/750-427/i.test(name) ? -0.12 : 0),
    zoneOffsetXIn: toIn(zoneOffX),
    totalRollIn: matched?.totalRollIn || 192,
    totalLabels: matched?.totalLabels || null,
    bgColor: matched?.bgColor || colors.bgColor,
    fgColor: matched?.fgColor || colors.fgColor,
    dpi: 203,
  };
}

function parsePrintOptionsXml(xml) {
  if (!xml) return {};
  const copies = Number(extractXmlTag(xml, "LabelCopies"));
  const cutOption = extractXmlTag(xml, "CutOption");
  return {
    copies: Number.isFinite(copies) && copies > 0 ? copies : 1,
    cutOption: ["EndOfLabel", "EndOfJob", "Never"].includes(cutOption) ? cutOption : "EndOfLabel",
  };
}

function extractTextRunsFromObjectChunk(bytes, chunkStart, chunkEnd) {
  const texts = [];
  const fonts = [];
  let fontSizePt = null;

  // Primary structured parse strictly bounded to [chunkStart, chunkEnd].
  const fsKey = findSequence(bytes, FONT_SIZE_KEY_BYTES, chunkStart, chunkEnd);
  if (fsKey !== -1) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let q = fsKey + FONT_SIZE_KEY_BYTES.length;
    if (q + 8 <= chunkEnd) {
      const origPt = view.getFloat64(q, true);
      if (Number.isFinite(origPt) && origPt > 2 && origPt < 200) {
        fontSizePt = Number(origPt.toFixed(2));
      }
    }
    q += 23;
    const f1 = readLengthPrefixedString(bytes, q, 128, chunkEnd);
    if (f1 && f1.value.length >= 2) {
      fonts.push(f1.value);
      q = f1.next + 8 + 29;
      const f2 = readLengthPrefixedString(bytes, q, 128, chunkEnd);
      if (f2) {
        q = f2.next + 8 + 17;
        const f3 = readLengthPrefixedString(bytes, q, 128, chunkEnd);
        if (f3) {
          q = f3.next + 8 + 13;
          const runText = readLengthPrefixedString(bytes, q, 2048, chunkEnd);
          if (runText && runText.value.trim()) {
            texts.push(runText.value.replace(/\r\n/g, "\n"));
          }
        }
      }
    }
  }

  // Fallback scan strictly bounded inside [chunkStart, chunkEnd].
  if (texts.length === 0) {
    const fontNameSet = new Set([
      "Brady Fixed Width Condensed",
      "Arial Alt. Mono For Brady",
      "Arial",
      "Helvetica",
      "Calibri",
      "Courier New",
      "OriginalFontSizeForLinemodeAutosizeFontKey",
    ]);
    let scan = chunkStart + 60;
    while (scan < chunkEnd - 4) {
      const len = bytes[scan];
      if (len >= 1 && len <= 120 && scan + 1 + len <= chunkEnd) {
        let printable = true;
        for (let i = 0; i < len; i++) {
          const c = bytes[scan + 1 + i];
          if (c < 0x20 && c !== 0x0a && c !== 0x0d && c !== 0x09) {
            printable = false;
            break;
          }
          if (c > 0x7e && c < 0xc2) {
            printable = false;
            break;
          }
        }
        if (printable) {
          const s = TEXT_DECODER.decode(bytes.subarray(scan + 1, scan + 1 + len)).trim();
          if (
            s.length >= 2 &&
            !fontNameSet.has(s) &&
            !/^Brady\s|^Arial\s|^System\.|^LayoutManager/i.test(s) &&
            /[A-Za-z0-9]/.test(s)
          ) {
            texts.push(s);
            scan += 1 + len;
            continue;
          }
        }
      }
      scan++;
    }
  }

  return {
    text: texts.join(" ").trim(),
    fontName: fonts[0] || "",
    fontSizePt,
  };
}

/**
 * Parses a Brady Express Labels / Workstation .BWS or .BWT binary file (`brcudf2bin`).
 * Works identically in Chrome/Edge (ArrayBuffer/Uint8Array) and Node.js (Buffer).
 */
export function parseBwsBuffer(input, fileName = "") {
  const bytes =
    input instanceof Uint8Array
      ? input
      : input instanceof ArrayBuffer
        ? new Uint8Array(input)
        : ArrayBuffer.isView(input)
          ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
          : null;

  if (!bytes || bytes.length < 32) {
    throw new Error("Invalid or empty Brady .BWS file.");
  }

  const magicRec = readLengthPrefixedString(bytes, 0, 32);
  if (!magicRec || !/^brcudf2bin$/i.test(magicRec.value)) {
    throw new Error("Unsupported file signature (expected Brady brcudf2bin .BWS/.BWT file).");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = magicRec.next;
  if (pos + 4 > bytes.length) throw new Error("Truncated .BWS version header.");
  const schemaVersion = view.getInt32(pos, true);
  pos += 4;

  const creatorApp = readLengthPrefixedString(bytes, pos, 256);
  if (!creatorApp) throw new Error("Corrupt .BWS creator header.");
  pos = creatorApp.next;
  const lastEditorApp = readLengthPrefixedString(bytes, pos, 256);
  if (!lastEditorApp) throw new Error("Corrupt .BWS editor header.");
  pos = lastEditorApp.next;

  const metadata = {};
  let safety = 0;
  while (pos < bytes.length - 64 && safety < 64) {
    safety++;
    const u0 = view.getUint32(pos, true);
    const u1 = view.getUint32(pos + 4, true);
    if (u0 >= 24 && u0 <= 128 && u0 === u1 && u0 % 4 === 0) {
      break;
    }
    const k = readLengthPrefixedString(bytes, pos, 256);
    if (!k || !/^[A-Za-z0-9_.-]+$/.test(k.value)) break;
    const v = readLengthPrefixedString(bytes, k.next, 512 * 1024);
    if (!v) break;
    metadata[k.value] = v.value;
    pos = v.next;
  }

  const tablePos = pos;
  const tableSize = tablePos + 4 <= bytes.length ? view.getUint32(tablePos, true) : 0;
  const tableBase = tablePos + (tableSize >= 24 && tableSize <= 128 ? tableSize : 44);
  const slots = [];
  for (let i = 0; i < 16 && tablePos + (i + 1) * 4 <= bytes.length; i++) {
    slots.push(view.getUint32(tablePos + i * 4, true));
  }

  let thumbnailPng = null;
  const pngStart = findSequence(bytes, PNG_SIG, tablePos, Math.min(bytes.length, tablePos + 256));
  if (pngStart !== -1) {
    const iendIdx = findSequence(bytes, PNG_IEND, pngStart, Math.min(bytes.length, pngStart + 512 * 1024));
    if (iendIdx !== -1 && iendIdx + 8 <= bytes.length) {
      thumbnailPng = bytes.slice(pngStart, iendIdx + 8);
    }
  }

  let objStart = tableBase + (slots[8] || 0);
  let objEnd = tableBase + (slots[10] || 0);
  if (!(objStart > tableBase && objEnd > objStart && objEnd <= bytes.length)) {
    objStart = pngStart !== -1 ? pngStart : tablePos;
    objEnd = bytes.length;
  }

  // Each Brady object header repeats OBJECT_GUID_BYTES up to 3 times within ~72 bytes
  // (primary GUID + secondary/parent GUIDs), so deduplicate strictly within 80 bytes
  // (never suppressing distinct compact adjacent objects!).
  const distinctObjectOffsets = [];
  let searchPos = objStart;
  while (searchPos < objEnd) {
    const hit = findSequence(bytes, OBJECT_GUID_BYTES, searchPos, objEnd);
    if (hit === -1) break;
    const hasRecordMarker =
      hit >= objStart + 11 &&
      view.getInt32(hit - 11, true) === -1 &&
      bytes[hit - 1] === 1;
    const prevHit = distinctObjectOffsets[distinctObjectOffsets.length - 1];
    if (
      distinctObjectOffsets.length === 0 ||
      hasRecordMarker ||
      hit - prevHit > 80
    ) {
      distinctObjectOffsets.push(hit);
    }
    searchPos = hit + OBJECT_GUID_BYTES.length;
  }

  const objectsByLabel = new Map();
  let lastValidLabelIndex = 0;
  let skippedObjects = 0;

  for (let i = 0; i < distinctObjectOffsets.length; i++) {
    const start = distinctObjectOffsets[i];
    const end = i + 1 < distinctObjectOffsets.length ? distinctObjectOffsets[i + 1] : objEnd;

    let labelIndex = lastValidLabelIndex;
    if (start >= objStart + 11 && view.getInt32(start - 11, true) === -1 && bytes[start - 1] === 1) {
      const candidate = view.getUint32(start - 5, true);
      if (candidate < 10000) {
        labelIndex = candidate;
        lastValidLabelIndex = candidate;
      }
    }

    let rect = { height: 0, width: 0, x: 0, y: i * 0.1 };
    const anchor = findSequence(bytes, RECT_ANCHOR_BYTES, start, Math.min(end, start + 260));
    if (anchor !== -1 && anchor + 9 + 32 <= end) {
      const d0 = view.getFloat64(anchor + 9, true);
      const d1 = view.getFloat64(anchor + 17, true);
      const d2 = view.getFloat64(anchor + 25, true);
      const d3 = view.getFloat64(anchor + 33, true);
      if ([d0, d1, d2, d3].every((n) => Number.isFinite(n) && Math.abs(n) < 100)) {
        rect = { height: d0, width: d1, x: d2, y: d3 };
      }
    }

    const extracted = extractTextRunsFromObjectChunk(bytes, start, end);
    if (!extracted.text) {
      skippedObjects++;
      continue;
    }

    if (!objectsByLabel.has(labelIndex)) {
      objectsByLabel.set(labelIndex, []);
    }
    objectsByLabel.get(labelIndex).push({
      ...extracted,
      rect,
      order: i,
    });
  }

  const sortedLabelKeys = Array.from(objectsByLabel.keys()).sort((a, b) => a - b);
  const labels = sortedLabelKeys.map((labelIdx, idx) => {
    const objs = objectsByLabel.get(labelIdx);
    objs.sort((a, b) => (a.rect.y - b.rect.y) || (a.rect.x - b.rect.x) || (a.order - b.order));
    const lines = objs.map((o) => o.text).filter(Boolean);
    return {
      index: idx,
      sourceLabelIndex: labelIdx,
      lines,
      text: lines.join("\n"),
      objects: objs,
    };
  });

  const supply = parseBradyPartInfoXml(metadata.PartInfo || "");
  const printOptions = parsePrintOptionsXml(metadata.PrintOptions || "");
  const rawName = metadata.Name || fileName || "Imported.BWS";
  const baseName = rawName.split(/[\\/]/).pop() || rawName;

  return {
    format: metadata.FileFormat || "BWS",
    schemaVersion,
    creatorApp: creatorApp.value,
    lastEditorApp: lastEditorApp.value,
    name: baseName,
    createDate: metadata.CreateDate || "",
    lastSaveDate: metadata.LastSaveDate || "",
    appType: metadata.AppType || "Custom",
    supply,
    printOptions,
    labels,
    skippedObjects,
    thumbnailPng,
  };
}

/**
 * Converts a parsed .BWS document into RFC-4180 CSV text preserving ALL lines of each label
 * in a single `Text` column (plus individual `Line 1..N` columns for convenience).
 */
export function bwsLabelsToCsv(labels) {
  if (!Array.isArray(labels) || labels.length === 0) return "";
  const maxLines = Math.max(1, ...labels.map((l) => (l.lines?.length || 1)));
  const headers = ["Text", ...Array.from({ length: maxLines }, (_, i) => `Line ${i + 1}`)];
  const escape = (v) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [headers.join(",")];
  for (const label of labels) {
    const fullText = (label.lines || []).join("\n");
    const cells = [
      escape(fullText),
      ...Array.from({ length: maxLines }, (_, i) => escape(label.lines?.[i] || "")),
    ];
    rows.push(cells.join(","));
  }
  return rows.join("\n");
}
