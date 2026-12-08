// Serialization engine and RFC-4180 CSV/TSV batch parser for Brady M211 labels.

export const MAX_BATCH_ITEMS = 500;
const MAX_ALPHA_INDEX = 1_000_000;

function parseFiniteInt(raw, fallback) {
  if (raw === "" || raw === null || raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isSafeInteger(Math.trunc(n))) {
    return fallback;
  }
  return Math.trunc(n);
}

export function numberToAlpha(index, uppercase = true) {
  const num = Number(index);
  if (!Number.isFinite(num)) return uppercase ? "A" : "a";
  let n = Math.max(0, Math.min(MAX_ALPHA_INDEX, Math.floor(num)));
  let out = "";
  while (true) {
    out = String.fromCharCode((uppercase ? 65 : 97) + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
    if (n < 0) break;
  }
  return out;
}

export function alphaToNumber(str) {
  const clean = String(str || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  if (!clean) return 0;
  let result = 0;
  for (let i = 0; i < clean.length; i++) {
    result = result * 26 + (clean.charCodeAt(i) - 64);
  }
  return result - 1;
}

export function formatSequenceToken(rawValue, options = {}) {
  const { type = "numeric", padWidth = 0 } = options;
  const pad = Math.max(0, Math.min(12, Math.floor(Number(padWidth) || 0)));

  if (type === "alpha-upper") {
    return numberToAlpha(rawValue, true);
  }
  if (type === "alpha-lower") {
    return numberToAlpha(rawValue, false);
  }
  if (type === "hex") {
    const hex = Math.max(0, Math.floor(Number(rawValue) || 0))
      .toString(16)
      .toUpperCase();
    return pad > 0 ? hex.padStart(pad, "0") : hex;
  }

  // Default: numeric (handles negative values safely)
  const n = Math.trunc(Number(rawValue) || 0);
  const sign = n < 0 ? "-" : "";
  const absStr = String(Math.abs(n));
  return sign + (pad > 0 ? absStr.padStart(pad, "0") : absStr);
}

/**
 * Generates an ordered list of formatted sequence tokens.
 */
export function generateSequenceValues(config = {}) {
  const {
    type = "numeric",
    start = "1",
    count = 10,
    step = 1,
    padWidth = 0,
  } = config;

  const safeCount = Math.max(1, Math.min(500, parseFiniteInt(count, 1)));
  const safeStep = parseFiniteInt(step, 1);

  let startNum;
  if (type === "alpha-upper" || type === "alpha-lower") {
    startNum = /^[a-zA-Z]+$/.test(String(start).trim())
      ? alphaToNumber(start)
      : Math.max(0, Math.min(MAX_ALPHA_INDEX, parseFiniteInt(start, 0)));
  } else if (type === "hex") {
    const parsed = parseInt(String(start).trim(), 16);
    startNum = Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
  } else {
    startNum = parseFiniteInt(start, 1);
  }

  const values = [];
  for (let i = 0; i < safeCount; i++) {
    const nextVal = startNum + i * safeStep;
    if (!Number.isSafeInteger(nextVal)) break;
    if ((type === "alpha-upper" || type === "alpha-lower") && (nextVal < 0 || nextVal > MAX_ALPHA_INDEX)) {
      break;
    }
    values.push(formatSequenceToken(nextVal, { type, padWidth }));
  }
  return values.length > 0 ? values : [formatSequenceToken(startNum, { type, padWidth })];
}

/**
 * Quote-aware delimiter detection across the first logical record.
 */
export function detectDelimiter(text) {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  const counts = { "\t": 0, ",": 0, ";": 0 };
  let inQuotes = false;
  let seenContent = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      seenContent = true;
    } else if (ch === "\n" || ch === "\r") {
      if (seenContent) break;
    } else {
      if (ch.trim()) seenContent = true;
      if (ch in counts) counts[ch]++;
    }
  }

  if (counts["\t"] > 0 && counts["\t"] >= counts[","] && counts["\t"] >= counts[";"]) {
    return "\t";
  }
  if (counts[";"] > counts[","] && counts[";"] > 0) {
    return ";";
  }
  return ",";
}

/**
 * RFC-4180 compliant CSV/TSV parser supporting quoted fields, embedded newlines, and escaped quotes.
 */
export function parseDelimitedText(input, options = {}) {
  const raw = String(input || "").replace(/^\uFEFF/, "");
  if (!raw.trim()) {
    return { headers: [], rows: [], delimiter: "," };
  }

  const delimiter = options.delimiter || detectDelimiter(raw);
  const hasHeader = options.hasHeader !== false;

  const records = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      records.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      records.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    records.push(row);
  }

  const nonEmpty = records.filter((r) => r.some((cell) => cell !== ""));
  if (nonEmpty.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  let rawHeaders;
  let dataRows;
  if (hasHeader && nonEmpty.length > 1) {
    rawHeaders = nonEmpty[0].map((h, idx) => h || `col${idx + 1}`);
    dataRows = nonEmpty.slice(1);
  } else if (hasHeader && nonEmpty.length === 1) {
    rawHeaders = nonEmpty[0].map((h, idx) => h || `col${idx + 1}`);
    dataRows = [];
  } else {
    const maxCols = Math.max(...nonEmpty.map((r) => r.length));
    rawHeaders = Array.from({ length: maxCols }, (_, idx) => `col${idx + 1}`);
    dataRows = nonEmpty;
  }

  // Disambiguate duplicate header names (e.g. "Port", "Port" -> "Port", "Port (2)") so dropdowns stay unique.
  const seenCounts = new Map();
  const headers = rawHeaders.map((h) => {
    const key = h.toLowerCase();
    const count = (seenCounts.get(key) || 0) + 1;
    seenCounts.set(key, count);
    return count === 1 ? h : `${h} (${count})`;
  });

  const rows = dataRows.map((cells, rowIdx) => {
    const obj = Object.create(null);
    obj._row = String(rowIdx + 1);
    const byName = Object.create(null);
    const byLower = Object.create(null);
    const byIndex = Object.create(null);
    headers.forEach((h, idx) => {
      const value = cells[idx] ?? "";
      if (!(h in byName)) byName[h] = value;
      const lower = h.toLowerCase();
      if (!(lower in byLower)) byLower[lower] = value;
      byIndex[String(idx + 1)] = value;
      if (!(h in obj)) obj[h] = value;
      if (!(lower in obj)) obj[lower] = value;
      if (!(String(idx + 1) in obj)) obj[String(idx + 1)] = value;
    });
    obj._columns = { byName, byLower, byIndex };
    return obj;
  });

  return { headers, rows, delimiter };
}

/**
 * Formats dynamic date/time tokens ({date}, {iso-date}, {time}, {datetime}).
 */
export function formatDateTimeToken(kind, nowInput = null) {
  const d = nowInput instanceof Date ? nowInput : new Date();
  const pad2 = (n) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  if (kind === "iso-date") return `${yyyy}-${mm}-${dd}`;
  if (kind === "time") return `${hh}:${min}`;
  if (kind === "datetime") return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  return `${mm}/${dd}/${yyyy}`;
}

/**
 * Replaces {{Column}} placeholders first (so CSV columns named "seq" never collide),
 * then {seq}, {seq2}, {index}, and dynamic date/time tokens ({date}, {iso-date}, {time}, {datetime}).
 */
export function interpolateTemplate(template, context = {}) {
  const raw = String(template ?? "");
  const cols = context.columns || context._columns;

  const lookupColumn = (key) => {
    if (cols) {
      if (Object.prototype.hasOwnProperty.call(cols.byName, key)) return cols.byName[key];
      const lower = key.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(cols.byLower, lower)) return cols.byLower[lower];
      if (Object.prototype.hasOwnProperty.call(cols.byIndex, key)) return cols.byIndex[key];
      return "";
    }
    if (Object.prototype.hasOwnProperty.call(context, key)) return String(context[key]);
    const lower = key.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(context, lower)) return String(context[lower]);
    return "";
  };

  // Single-pass token replacement avoids double-expanding braces produced by CSV values.
  return raw.replace(
    /\{\{\s*([^}]+?)\s*\}\}|\{(seq|seq2|index|date|iso-date|time|datetime)\}/gi,
    (match, colKey, tokenKey) => {
      if (colKey !== undefined) {
        return String(lookupColumn(colKey.trim()));
      }
      const key = tokenKey.toLowerCase();
      if (key === "seq" && context.seq !== undefined) return String(context.seq);
      if (key === "seq2" && context.seq2 !== undefined) return String(context.seq2);
      if (key === "index" && context.index !== undefined) return String(context.index);
      if (key === "date" || key === "iso-date" || key === "time" || key === "datetime") {
        return formatDateTimeToken(key, context.now);
      }
      return match;
    }
  );
}

/**
 * Expands the current batch configuration and also reports truncation / empty-CSV status.
 */
export function supportsCableEndReversal(mode) {
  return mode === "text" || mode === "wire-wrap" || mode === "flag" || mode === "sleeve";
}

export function expandBatchResult(state) {
  const mode = state.mode || "text";
  const batchMode = state.batch?.mode || "single";

  const batch = state.batch || {};
  const line1Col = String(batch.csvLine1Col || "").trim();
  const line2Col = String(batch.csvLine2Col || "").trim();
  const line1Prefix = String(batch.csvLine1Prefix || "");
  const line2Prefix = String(batch.csvLine2Prefix || "");
  const hasMappedLines = batchMode === "csv" && Boolean(line1Col || line2Col);
  const reverseOtherEnd = Boolean(batch.csvReverseOtherEnd);
  const pairOrder = batch.csvPairOrder === "grouped" ? "grouped" : "paired";

  const lookupCtxCol = (ctx, colName) => {
    if (!colName) return "";
    const cols = ctx?.columns || ctx?._columns;
    if (!cols) return "";
    if (Object.prototype.hasOwnProperty.call(cols.byName, colName)) return cols.byName[colName];
    const lower = colName.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(cols.byLower, lower)) return cols.byLower[lower];
    if (Object.prototype.hasOwnProperty.call(cols.byIndex, colName)) return cols.byIndex[colName];
    return "";
  };

  const makeItemFromContext = (ctx, idx, options = {}) => {
    const { reversed = false, endTag = "", pairId = null } = options;
    const tagPrefix = endTag ? `[${endTag}] ` : "";

    if (mode === "flag") {
      let faceA;
      let faceB;
      if (hasMappedLines) {
        const fallbackA = interpolateTemplate(state.flag?.faceA ?? "", ctx);
        const fallbackB = interpolateTemplate(state.flag?.faceB ?? "", ctx);
        const v1 = line1Col ? `${line1Prefix}${lookupCtxCol(ctx, line1Col)}` : fallbackA;
        const v2 = line2Col ? `${line2Prefix}${lookupCtxCol(ctx, line2Col)}` : fallbackB;
        const canSwap = Boolean(v1 && v2);
        faceA = reversed && canSwap ? v2 : v1;
        faceB = state.flag?.mirror ? faceA : reversed && canSwap ? v1 : v2;
      } else {
        const rawA = interpolateTemplate(state.flag?.faceA ?? "", ctx);
        const rawB = state.flag?.mirror
          ? rawA
          : interpolateTemplate(state.flag?.faceB ?? "", ctx);
        faceA = reversed ? rawB : rawA;
        faceB = reversed ? rawA : rawB;
      }
      return {
        index: idx,
        pairId,
        endTag,
        title: `${tagPrefix}${faceA || `Label ${idx + 1}`}`,
        primaryText: faceA,
        secondaryText: faceB,
        context: ctx,
      };
    }

    const buildMappedTwoLines = (fallbackTemplate) => {
      const fallbackLines = interpolateTemplate(fallbackTemplate ?? "", ctx).split("\n");
      const raw1 = line1Col ? lookupCtxCol(ctx, line1Col) : (fallbackLines[0] || "");
      const raw2 = line2Col ? lookupCtxCol(ctx, line2Col) : "";
      const has1 = Boolean(line1Col || raw1.trim());
      const has2 = Boolean(line2Col);
      const val1 = reversed && has1 && has2 ? raw2 : raw1;
      const val2 = reversed && has1 && has2 ? raw1 : raw2;
      const out = [];
      if (has1) out.push(line1Col ? `${line1Prefix}${val1}` : val1);
      if (has2) out.push(`${line2Prefix}${val2}`);
      return out.join("\n");
    };

    if (mode === "wire-wrap") {
      let text;
      if (hasMappedLines) {
        text = buildMappedTwoLines(state.wireWrap?.text);
      } else {
        const raw = interpolateTemplate(state.wireWrap?.text ?? "", ctx);
        if (reversed) {
          const parts = raw.split("\n");
          text = parts.length >= 2 ? [parts[1], parts[0], ...parts.slice(2)].join("\n") : raw;
        } else {
          text = raw;
        }
      }
      return {
        index: idx,
        pairId,
        endTag,
        title: `${tagPrefix}${text.replace(/\n/g, " / ") || `Wrap ${idx + 1}`}`,
        primaryText: text,
        context: ctx,
      };
    }

    if (mode === "patch-panel") {
      const cells = buildStripCells(state.patchPanel, ctx, idx);
      return {
        index: idx,
        pairId,
        endTag,
        title: `${cells[0]?.top || "Patch"} … ${cells[cells.length - 1]?.top || ""}`,
        cells,
        context: ctx,
      };
    }

    if (mode === "terminal-block") {
      const cells = buildStripCells(state.terminalBlock, ctx, idx);
      return {
        index: idx,
        pairId,
        endTag,
        title: `${cells[0]?.top || "Term"} … ${cells[cells.length - 1]?.top || ""}`,
        cells,
        context: ctx,
      };
    }

    if (mode === "breaker-box") {
      const cells = buildStripCells(state.breakerBox, ctx, idx);
      return {
        index: idx,
        pairId,
        endTag,
        title: `${cells[0]?.top || "CKT"} … ${cells[cells.length - 1]?.top || ""}`,
        cells,
        context: ctx,
      };
    }

    if (mode === "barcode") {
      let value;
      let labelText;
      if (hasMappedLines) {
        value = line1Col
          ? `${line1Prefix}${lookupCtxCol(ctx, line1Col)}`
          : interpolateTemplate(state.barcode?.value ?? "", ctx);
        labelText = line2Col
          ? `${line2Prefix}${lookupCtxCol(ctx, line2Col)}`
          : interpolateTemplate(state.barcode?.labelText ?? "", ctx);
      } else {
        value = interpolateTemplate(state.barcode?.value ?? "", ctx);
        labelText = interpolateTemplate(state.barcode?.labelText ?? "", ctx);
      }
      return {
        index: idx,
        pairId,
        endTag,
        title: `${value || labelText || `Barcode ${idx + 1}`}`,
        primaryText: value,
        secondaryText: labelText,
        context: ctx,
      };
    }

    if (mode === "sleeve") {
      let text;
      if (hasMappedLines) {
        text = buildMappedTwoLines(state.sleeve?.text);
      } else {
        const raw = interpolateTemplate(state.sleeve?.text ?? "", ctx);
        if (reversed) {
          const parts = raw.split("\n");
          text = parts.length >= 2 ? [parts[1], parts[0], ...parts.slice(2)].join("\n") : raw;
        } else {
          text = raw;
        }
      }
      return {
        index: idx,
        pairId,
        endTag,
        title: `${tagPrefix}${text.replace(/\n/g, " / ") || `Sleeve ${idx + 1}`}`,
        primaryText: text,
        context: ctx,
      };
    }

    if (mode === "pipe-marker") {
      const primary = hasMappedLines && line1Col
        ? `${line1Prefix}${lookupCtxCol(ctx, line1Col)}`
        : interpolateTemplate(state.pipeMarker?.text ?? "", ctx);
      const secondary = hasMappedLines && line2Col
        ? `${line2Prefix}${lookupCtxCol(ctx, line2Col)}`
        : interpolateTemplate(state.pipeMarker?.subText ?? "", ctx);
      return {
        index: idx,
        pairId,
        endTag,
        title: `${primary || `Pipe ${idx + 1}`}`,
        primaryText: primary,
        secondaryText: secondary,
        context: ctx,
      };
    }

    if (mode === "safety") {
      const primary = hasMappedLines && line1Col
        ? `${line1Prefix}${lookupCtxCol(ctx, line1Col)}`
        : interpolateTemplate(state.safety?.message ?? "", ctx);
      const header = interpolateTemplate(state.safety?.header ?? "WARNING", ctx);
      return {
        index: idx,
        pairId,
        endTag,
        title: `${header}: ${primary.replace(/\n/g, " / ") || `Safety ${idx + 1}`}`,
        primaryText: primary,
        secondaryText: header,
        context: ctx,
      };
    }

    let text;
    if (hasMappedLines) {
      text = buildMappedTwoLines(state.text?.content);
    } else {
      const raw = interpolateTemplate(state.text?.content ?? "", ctx);
      if (reversed) {
        const parts = raw.split("\n");
        text = parts.length >= 2 ? [parts[1], parts[0], ...parts.slice(2)].join("\n") : raw;
      } else {
        text = raw;
      }
    }
    return {
      index: idx,
      pairId,
      endTag,
      title: `${tagPrefix}${text.replace(/\n/g, " / ") || `Label ${idx + 1}`}`,
      primaryText: text,
      context: ctx,
    };
  };

  if (batchMode === "single") {
    const context = { seq: "01", seq2: "A", index: 1 };
    const item = makeItemFromContext(context, 0);
    const items = [item];
    let singlePairError = "";
    if (batch.singleReverseOtherEnd && supportsCableEndReversal(mode)) {
      if (mode === "flag") {
        if (state.flag?.mirror) {
          singlePairError = "Turn off Mirror to enter both cable ends.";
        } else if (!item.primaryText.trim() || !item.secondaryText.trim()) {
          singlePairError = "Enter a cable end on each flag face.";
        }
      } else {
        const [first = "", second = ""] = item.primaryText.split("\n");
        if (!first.trim() || !second.trim()) {
          singlePairError = "Enter the two cable ends on the first two lines.";
        }
      }
      if (!singlePairError) {
        items[0] = makeItemFromContext(context, 0, { endTag: "A", pairId: 0 });
        items.push(makeItemFromContext(context, 1, { reversed: true, endTag: "B⇄", pairId: 0 }));
      }
    }
    return {
      items,
      truncated: false,
      totalRequested: singlePairError ? 0 : items.length,
      emptyCsv: false,
      singlePairError,
    };
  }

  if (batchMode === "sequence") {
    const seq1 = generateSequenceValues(state.batch?.seq1 || {});
    const useSeq2 = Boolean(state.batch?.useSeq2);
    const seq2 = useSeq2 ? generateSequenceValues(state.batch?.seq2 || {}) : [""];
    const combine = state.batch?.combine || "parallel";

    const totalRequested =
      useSeq2 && combine === "nested" ? seq1.length * seq2.length : seq1.length;

    const contexts = [];
    if (useSeq2 && combine === "nested") {
      let idx = 1;
      for (const a of seq1) {
        for (const b of seq2) {
          contexts.push({ seq: a, seq2: b, index: idx++ });
          if (contexts.length >= MAX_BATCH_ITEMS) break;
        }
        if (contexts.length >= MAX_BATCH_ITEMS) break;
      }
    } else {
      for (let i = 0; i < Math.min(seq1.length, MAX_BATCH_ITEMS); i++) {
        contexts.push({
          seq: seq1[i],
          seq2: useSeq2 ? seq2[i % seq2.length] : "",
          index: i + 1,
        });
      }
    }

    return {
      items: contexts.map((ctx, i) => makeItemFromContext(ctx, i)),
      truncated: totalRequested > MAX_BATCH_ITEMS,
      totalRequested,
      emptyCsv: false,
    };
  }

  if (batchMode === "csv") {
    const parsed = parseDelimitedText(state.batch?.csvText || "", {
      hasHeader: state.batch?.csvHasHeader !== false,
    });
    if (parsed.rows.length === 0) {
      return {
        items: [makeItemFromContext({ seq: "01", seq2: "A", index: 1 }, 0)],
        truncated: false,
        totalRequested: 0,
        emptyCsv: true,
      };
    }

    if (
      (mode === "patch-panel" || mode === "terminal-block" || mode === "breaker-box") &&
      state.batch?.csvFillStripCells
    ) {
      const stripCfg =
        mode === "patch-panel"
          ? state.patchPanel
          : mode === "breaker-box"
            ? state.breakerBox
            : state.terminalBlock;
      const perStrip = Math.max(1, Math.min(48, parseFiniteInt(stripCfg?.count, 8)));
      const labelCol = state.batch?.csvStripColumn || parsed.headers[0] || "1";
      const subCol = state.batch?.csvStripSubColumn || "";
      const totalStrips = Math.ceil(parsed.rows.length / perStrip);
      const items = [];

      for (let offset = 0; offset < parsed.rows.length && items.length < MAX_BATCH_ITEMS; offset += perStrip) {
        const slice = parsed.rows.slice(offset, offset + perStrip);
        const cells = Array.from({ length: perStrip }, (_, j) => {
          const row = slice[j];
          if (!row) return { top: "", bottom: "" };
          const cols = row._columns;
          const getVal = (k) =>
            cols?.byName?.[k] ?? cols?.byLower?.[String(k).toLowerCase()] ?? cols?.byIndex?.[k] ?? "";
          return {
            top: getVal(labelCol),
            bottom: subCol ? getVal(subCol) : "",
          };
        });
        items.push({
          index: items.length,
          title: `Strip ${items.length + 1} (${slice.length} cells)`,
          cells,
          context: slice[0] || {},
        });
      }
      return {
        items,
        truncated: totalStrips > MAX_BATCH_ITEMS,
        totalRequested: totalStrips,
        emptyCsv: false,
      };
    }

    const emitReversed = reverseOtherEnd && supportsCableEndReversal(mode);
    const totalRequested = emitReversed ? parsed.rows.length * 2 : parsed.rows.length;

    const contexts = parsed.rows.map((row, i) => ({
      columns: row._columns,
      seq: formatSequenceToken(i + 1, { padWidth: 2 }),
      index: i + 1,
    }));

    const items = [];
    if (emitReversed && pairOrder === "grouped") {
      for (let r = 0; r < contexts.length; r++) {
        if (items.length >= MAX_BATCH_ITEMS) break;
        items.push(makeItemFromContext(contexts[r], items.length, { reversed: false, endTag: "A", pairId: r }));
      }
      for (let r = 0; r < contexts.length; r++) {
        if (items.length >= MAX_BATCH_ITEMS) break;
        items.push(makeItemFromContext(contexts[r], items.length, { reversed: true, endTag: "B⇄", pairId: r }));
      }
    } else if (emitReversed) {
      for (let r = 0; r < contexts.length; r++) {
        if (items.length >= MAX_BATCH_ITEMS) break;
        items.push(makeItemFromContext(contexts[r], items.length, { reversed: false, endTag: "A", pairId: r }));
        if (items.length >= MAX_BATCH_ITEMS) break;
        items.push(makeItemFromContext(contexts[r], items.length, { reversed: true, endTag: "B⇄", pairId: r }));
      }
    } else {
      for (let r = 0; r < contexts.length; r++) {
        if (items.length >= MAX_BATCH_ITEMS) break;
        items.push(makeItemFromContext(contexts[r], items.length, { pairId: r }));
      }
    }

    return {
      items,
      truncated: totalRequested > MAX_BATCH_ITEMS,
      totalRequested,
      emptyCsv: false,
    };
  }

  return {
    items: [makeItemFromContext({ seq: "01", seq2: "A", index: 1 }, 0)],
    truncated: false,
    totalRequested: 1,
    emptyCsv: false,
  };
}

/**
 * Parses a human-entered selection range expression like "1-4, 8, 12-15" into a Set of 0-based indices.
 */
export function parseSelectionRanges(expr, maxCount) {
  const result = new Set();
  const clean = String(expr || "").trim();
  if (!clean || maxCount <= 0) return result;
  for (const part of clean.split(/[\s,;]+/)) {
    if (!part) continue;
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      let a = Number(rangeMatch[1]);
      let b = Number(rangeMatch[2]);
      if (a > b) [a, b] = [b, a];
      for (let n = Math.max(1, a); n <= Math.min(maxCount, b); n++) {
        result.add(n - 1);
      }
    } else if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n >= 1 && n <= maxCount) result.add(n - 1);
    }
  }
  return result;
}
export function expandBatchItems(state) {
  return expandBatchResult(state).items;
}

/**
 * Generates cell labels for Patch Panel or Terminal Block strips.
 */
export function buildStripCells(stripCfg = {}, context = {}, batchIdx = 0) {
  const count = Math.max(1, Math.min(48, parseFiniteInt(stripCfg.count, 8)));

  if (stripCfg.labelSource === "custom") {
    const rawList = String(stripCfg.customLabels || "")
      .split(/[\n,]/)
      .map((s) => s.trim());
    return Array.from({ length: count }, (_, i) => ({
      top: interpolateTemplate(rawList[i] ?? "", context),
      bottom: stripCfg.subLabelTemplate
        ? interpolateTemplate(stripCfg.subLabelTemplate, {
            ...context,
            port: i + 1,
          })
        : "",
    }));
  }

  const startNum = parseFiniteInt(stripCfg.startNumber, 1);
  const step = parseFiniteInt(stripCfg.step, 1);
  const padWidth = Math.max(0, Math.min(6, parseFiniteInt(stripCfg.padWidth, 0)));
  const prefix = interpolateTemplate(stripCfg.prefix ?? "", context);
  const suffix = interpolateTemplate(stripCfg.suffix ?? "", context);
  const seqType = stripCfg.seqType || "numeric";

  const baseOffset = stripCfg.continueAcrossBatch ? batchIdx * count * step : 0;

  return Array.from({ length: count }, (_, i) => {
    const token = formatSequenceToken(startNum + baseOffset + i * step, {
      type: seqType,
      padWidth,
    });
    const top = `${prefix}${token}${suffix}`;
    const bottom = stripCfg.subLabelTemplate
      ? interpolateTemplate(stripCfg.subLabelTemplate, {
          ...context,
          seq: token,
          index: i + 1,
        })
      : "";
    return { top, bottom };
  });
}
