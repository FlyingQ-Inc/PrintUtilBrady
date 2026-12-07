import { M211Bridge } from "./brady-bridge.js";
import {
  M21_SUPPLY_PRESETS,
  WIRE_GAUGE_PRESETS,
  resolveActiveSupply,
  estimateRemainingSupply,
  formatDim,
  inToMm,
  mmToIn,
} from "./supplies.js";
import {
  expandBatchResult,
  supportsCableEndReversal,
  parseDelimitedText,
  parseSelectionRanges,
  MAX_BATCH_ITEMS,
} from "./sequence.js";
import { renderLabelToCanvas, renderItemToPrintImage } from "./label-renderer.js";
import { startThemeSync } from "./theme-sync.js";
import {
  isStaticHost,
  fetchTemplates,
  saveTemplateRecord,
  deleteTemplateRecord,
  parseBinarySpreadsheet,
} from "./runtime.js";

const STATE_STORAGE_KEY = "m211_labels_state_v2";

function createDefaultState() {
  return {
    unit: "in",
    mode: "text",
    supplyPresetId: "M21-750-595-WT",
    selfLamZone: "auto",
    zoom: "fit",
    thermalPreview: false,
    layoutFit: "scale-each",
    lineBalance: "auto",
    itemOverrides: {},
    text: {
      content: "RACK-A1 / SW-CORE-01\nUPLINK PORT 01",
      fontFamily: "sans",
      align: "center",
      valign: "middle",
      border: "none",
      rotation: 0,
      bold: true,
      italic: false,
      inverted: false,
      autoFit: true,
      autoLength: true,
      fontPt: 18,
      lengthIn: 2.5,
    },
    wireWrap: {
      text: "SW1-P{seq}",
      gaugePresetId: "cat6",
      cableOdMm: 6.2,
      wrapMultiplier: 1.5,
      repeatMode: "auto",
      repeatCount: 3,
      orientation: "horizontal",
      fontFamily: "mono",
      bold: true,
      autoLength: true,
      lengthIn: 1.25,
      showDividers: false,
    },
    flag: {
      flagType: "t-flag",
      border: "solid",
      faceA: "FROM: SW1-G0/{seq}",
      faceB: "TO: AP-FL2-{seq}",
      mirror: false,
      foldTicks: true,
      wingLengthIn: 0.9,
      wrapGapMm: 8,
      fontFamily: "sans",
      bold: true,
      align: "center",
    },
    patchPanel: {
      count: 6,
      pitchMm: 15.0,
      groupSize: 0,
      groupGapMm: 6.0,
      labelSource: "auto",
      separators: "lines",
      prefix: "1A-",
      startNumber: 1,
      step: 1,
      padWidth: 2,
      subLabelTemplate: "",
      customLabels: "P01, P02, P03, P04, P05, P06",
      outerBorder: true,
      continueAcrossBatch: true,
      fontFamily: "mono",
      bold: true,
    },
    terminalBlock: {
      count: 8,
      pitchMm: 6.2,
      orientation: "vertical",
      separators: "lines",
      labelSource: "auto",
      prefix: "T",
      startNumber: 1,
      step: 1,
      padWidth: 0,
      customLabels: "L1, L2, L3, N, PE, +24V, 0V, COM",
      outerBorder: true,
      continueAcrossBatch: true,
      fontFamily: "mono",
      bold: true,
    },
    batch: {
      mode: "single",
      singleReverseOtherEnd: false,
      seq1: { type: "numeric", start: "1", count: 8, step: 1, padWidth: 2 },
      useSeq2: false,
      seq2: { type: "alpha-upper", start: "A", count: 4, step: 1, padWidth: 0 },
      combine: "parallel",
      csvText: "",
      csvHasHeader: true,
      csvLine1Col: "",
      csvLine2Col: "",
      csvLine1Prefix: "",
      csvLine2Prefix: "",
      csvReverseOtherEnd: false,
      csvPairOrder: "paired",
      csvFillStripCells: false,
      csvStripColumn: "",
      csvStripSubColumn: "",
    },
    print: {
      copies: 1,
      cutOption: "EndOfLabel",
      collate: true,
      lowTapeStop: true,
      lowTapeMinLabels: 4,
      xOffset: 0,
      yOffset: 0,
      userSetOffset: false,
    },
  };
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function normalizeState(saved) {
  const defaults = createDefaultState();
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    return defaults;
  }
  const s = saved;
  return {
    ...defaults,
    unit: s.unit === "mm" ? "mm" : "in",
    mode: ["text", "wire-wrap", "flag", "patch-panel", "terminal-block"].includes(s.mode)
      ? s.mode
      : defaults.mode,
    supplyPresetId: typeof s.supplyPresetId === "string" ? s.supplyPresetId : defaults.supplyPresetId,
    selfLamZone: ["auto", "top", "bottom", "full"].includes(s.selfLamZone)
      ? s.selfLamZone
      : defaults.selfLamZone,
    zoom: s.zoom === "fit" || [2, 3].includes(Number(s.zoom)) ? s.zoom : defaults.zoom,
    thermalPreview: Boolean(s.thermalPreview),
    layoutFit: ["scale-each", "smart-fill", "uniform"].includes(s.layoutFit)
      ? s.layoutFit
      : defaults.layoutFit,
    lineBalance: ["auto", "top-heavy", "equal", "bottom-heavy"].includes(s.lineBalance)
      ? s.lineBalance
      : defaults.lineBalance,
    itemOverrides:
      s.itemOverrides && typeof s.itemOverrides === "object" && !Array.isArray(s.itemOverrides)
        ? deepClone(s.itemOverrides)
        : {},
    text: { ...defaults.text, ...(s.text && typeof s.text === "object" ? s.text : {}) },
    wireWrap: { ...defaults.wireWrap, ...(s.wireWrap && typeof s.wireWrap === "object" ? s.wireWrap : {}) },
    flag: { ...defaults.flag, ...(s.flag && typeof s.flag === "object" ? s.flag : {}) },
    patchPanel: { ...defaults.patchPanel, ...(s.patchPanel && typeof s.patchPanel === "object" ? s.patchPanel : {}) },
    terminalBlock: { ...defaults.terminalBlock, ...(s.terminalBlock && typeof s.terminalBlock === "object" ? s.terminalBlock : {}) },
    batch: {
      ...defaults.batch,
      ...(s.batch && typeof s.batch === "object" ? s.batch : {}),
      seq1: {
        ...defaults.batch.seq1,
        ...(s.batch?.seq1 && typeof s.batch.seq1 === "object" ? s.batch.seq1 : {}),
      },
      seq2: {
        ...defaults.batch.seq2,
        ...(s.batch?.seq2 && typeof s.batch.seq2 === "object" ? s.batch.seq2 : {}),
      },
    },
    print: { ...defaults.print, ...(s.print && typeof s.print === "object" ? s.print : {}) },
  };
}

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (!raw) return createDefaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

const state = loadSavedState();
let activeBatchIndex = 0;
let batchItems = [];
let batchMeta = { truncated: false, totalRequested: 1, emptyCsv: false };
let lastGeometryWarning = "";
let lastReadabilityWarning = "";
let lastRenderedLabelLengthIn = 2.0;
let isPrinting = false;
let cancelBeforeSend = false;
let templates = [];
let printerSnapshot = { connected: false };
let importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
// Selective print state: null means all labels selected; otherwise a Set of 0-based indices.
let selectedBatchIndices = null;
let queueSearchQuery = "";
let queueExpanded = false;
let lastBatchKey = "";

const undoStack = [];
const redoStack = [];
let lastSnapshotStr = JSON.stringify(state);

const $ = (id) => document.getElementById(id);

const bridge = new M211Bridge((snapshot) => {
  printerSnapshot = snapshot;
  // Auto-apply cartridge-calibrated X offset (e.g. -0.12" on M21-750-427) unless user customized it.
  if (snapshot.connected && !state.print.userSetOffset) {
    const activeSup = getActiveSupply();
    if (
      activeSup.defaultXOffset &&
      Number(state.print.xOffset) === 0
    ) {
      state.print.xOffset = activeSup.defaultXOffset;
      $("printXOffset").value = String(state.print.xOffset);
    }
  }
  renderPrinterStatus();
  renderAll();
});

function showAlert(message, level = "info", options = {}) {
  const strip = $("alertStrip");
  if (!message) {
    strip.hidden = true;
    $("alertReconnectBtn").hidden = true;
    return;
  }
  strip.dataset.level = level;
  $("alertText").textContent = message;
  $("alertReconnectBtn").hidden = !options.showReconnect;
  strip.hidden = false;
}

function persistState() {
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

function pushUndoSnapshot() {
  const nowStr = JSON.stringify(state);
  if (nowStr === lastSnapshotStr) return;
  undoStack.push(lastSnapshotStr);
  if (undoStack.length > 60) undoStack.shift();
  redoStack.length = 0;
  lastSnapshotStr = nowStr;
  updateUndoButtons();
  persistState();
}

function updateUndoButtons() {
  $("undoBtn").disabled = undoStack.length === 0;
  $("redoBtn").disabled = redoStack.length === 0;
}

function applySerializedState(jsonStr) {
  const parsed = normalizeState(JSON.parse(jsonStr));
  Object.assign(state, parsed);
  // Keep importedWorkbook metadata honest when undo/redo restores a different sheet or CSV.
  if (importedWorkbook.sheets.length > 0) {
    const matchIdx = importedWorkbook.sheets.findIndex(
      (s) => s.csv === state.batch.csvText
    );
    if (matchIdx >= 0) {
      importedWorkbook.activeSheetIndex = matchIdx;
    } else {
      importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
    }
  }
  lastSnapshotStr = JSON.stringify(state);
  syncControlsFromState();
  renderAll();
  persistState();
  updateUndoButtons();
}

function undo() {
  if (undoStack.length === 0) return;
  redoStack.push(lastSnapshotStr);
  const prev = undoStack.pop();
  applySerializedState(prev);
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(lastSnapshotStr);
  const next = redoStack.pop();
  applySerializedState(next);
}

function populateSelectOptions() {
  const supplySel = $("supplyPresetSelect");
  supplySel.innerHTML = "";
  for (const preset of M21_SUPPLY_PRESETS) {
    const opt = document.createElement("option");
    opt.value = preset.id;
    opt.textContent = `${preset.name} — ${preset.label}`;
    supplySel.appendChild(opt);
  }

  const gaugeSel = $("wrapGaugePreset");
  gaugeSel.innerHTML = "";
  for (const g of WIRE_GAUGE_PRESETS) {
    const opt = document.createElement("option");
    opt.value = g.id;
    opt.textContent = g.label;
    gaugeSel.appendChild(opt);
  }
}

function getActiveSupply() {
  const requestedLen =
    state.mode === "wire-wrap"
      ? state.wireWrap.lengthIn
      : state.text.lengthIn;
  return resolveActiveSupply(printerSnapshot, state.supplyPresetId, requestedLen);
}

function syncUnitLabels() {
  const u = state.unit;
  document.querySelectorAll(".unit-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.unit === u);
  });
  $("textLengthLabel").textContent = `Label Length (${u})`;
  $("wrapLengthLabel").textContent = `Manual Wrap Length (${u})`;
  $("flagWingLabel").textContent = `Wing Length (${u})`;

  $("textLength").value =
    u === "mm" ? inToMm(state.text.lengthIn).toFixed(1) : state.text.lengthIn.toFixed(2);
  $("wrapLength").value =
    u === "mm" ? inToMm(state.wireWrap.lengthIn).toFixed(1) : state.wireWrap.lengthIn.toFixed(2);
  $("flagWingLength").value =
    u === "mm" ? inToMm(state.flag.wingLengthIn).toFixed(1) : state.flag.wingLengthIn.toFixed(2);
}

function syncControlsFromState() {
  // Mode tabs & panels
  document.querySelectorAll(".mode-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === state.mode);
  });
  document.querySelectorAll(".mode-panel").forEach((panel) => {
    panel.hidden = panel.dataset.modePanel !== state.mode;
  });

  $("supplyPresetSelect").value = state.supplyPresetId;
  $("selfLamZoneSelect").value = state.selfLamZone || "auto";
  $("thermalPreviewToggle").checked = Boolean(state.thermalPreview);

  // Text
  $("textContent").value = state.text.content;
  $("textFont").value = state.text.fontFamily;
  $("textAlign").value = state.text.align;
  $("textBorder").value = state.text.border;
  $("textRotation").value = String(state.text.rotation);
  $("textBold").checked = state.text.bold;
  $("textItalic").checked = state.text.italic;
  $("textInverted").checked = state.text.inverted;
  $("textAutoFit").checked = state.text.autoFit;
  $("textAutoLength").checked = state.text.autoLength;
  $("textFontPt").value = String(state.text.fontPt);
  $("textFontPt").disabled = state.text.autoFit;
  $("textLength").disabled = state.text.autoLength;

  // Wire Wrap
  $("wrapText").value = state.wireWrap.text;
  $("wrapGaugePreset").value = state.wireWrap.gaugePresetId;
  $("wrapCableOd").value = String(state.wireWrap.cableOdMm);
  $("wrapMultiplier").value = String(state.wireWrap.wrapMultiplier);
  $("wrapRepeatMode").value = state.wireWrap.repeatMode;
  $("wrapRepeatCount").value = String(state.wireWrap.repeatCount);
  $("wrapRepeatCount").disabled = state.wireWrap.repeatMode !== "fixed";
  $("wrapOrientation").value = state.wireWrap.orientation;
  $("wrapFont").value = state.wireWrap.fontFamily;
  $("wrapAutoLength").checked = state.wireWrap.autoLength;
  $("wrapDividers").checked = state.wireWrap.showDividers;
  $("wrapManualLengthField").hidden = state.wireWrap.autoLength;

  // Flag
  $("flagType").value = state.flag.flagType;
  $("flagBorder").value = state.flag.border;
  $("flagFaceA").value = state.flag.faceA;
  $("flagFaceB").value = state.flag.faceB;
  $("flagMirror").checked = state.flag.mirror;
  $("flagFaceBField").hidden = state.flag.mirror;
  $("flagFoldTicks").checked = state.flag.foldTicks;
  $("flagWrapGap").value = String(state.flag.wrapGapMm);

  // Patch Panel
  $("patchCount").value = String(state.patchPanel.count);
  $("patchPitchMm").value = String(state.patchPanel.pitchMm);
  $("patchGroupSize").value = String(state.patchPanel.groupSize);
  $("patchGroupGapMm").value = String(state.patchPanel.groupGapMm);
  $("patchLabelSource").value = state.patchPanel.labelSource;
  $("patchSeparators").value = state.patchPanel.separators;
  $("patchPrefix").value = state.patchPanel.prefix;
  $("patchStart").value = String(state.patchPanel.startNumber);
  $("patchPad").value = String(state.patchPanel.padWidth);
  $("patchSubLabel").value = state.patchPanel.subLabelTemplate;
  $("patchCustomLabels").value = state.patchPanel.customLabels;
  $("patchOuterBorder").checked = state.patchPanel.outerBorder;
  $("patchContinueBatch").checked = state.patchPanel.continueAcrossBatch;
  $("patchAutoFields").hidden = state.patchPanel.labelSource === "custom";
  $("patchCustomField").hidden = state.patchPanel.labelSource !== "custom";

  // Terminal Block
  $("termCount").value = String(state.terminalBlock.count);
  $("termPitchMm").value = String(state.terminalBlock.pitchMm);
  $("termOrientation").value = state.terminalBlock.orientation;
  $("termSeparators").value = state.terminalBlock.separators;
  $("termLabelSource").value = state.terminalBlock.labelSource;
  $("termPrefix").value = state.terminalBlock.prefix;
  $("termStart").value = String(state.terminalBlock.startNumber);
  $("termPad").value = String(state.terminalBlock.padWidth);
  $("termCustomLabels").value = state.terminalBlock.customLabels;
  $("termOuterBorder").checked = state.terminalBlock.outerBorder;
  $("termContinueBatch").checked = state.terminalBlock.continueAcrossBatch;
  $("termAutoFields").hidden = state.terminalBlock.labelSource === "custom";
  $("termCustomField").hidden = state.terminalBlock.labelSource !== "custom";

  // Batch controls
  document.querySelectorAll("#batchTabs .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.batch === state.batch.mode);
  });
  $("batchSinglePanel").hidden =
    state.batch.mode !== "single" || !supportsCableEndReversal(state.mode);
  $("singleReverseOtherEnd").checked = Boolean(state.batch.singleReverseOtherEnd);
  $("batchSequencePanel").hidden = state.batch.mode !== "sequence";
  $("batchCsvPanel").hidden = state.batch.mode !== "csv";

  $("seq1Type").value = state.batch.seq1.type;
  $("seq1Start").value = String(state.batch.seq1.start);
  $("seq1Count").value = String(state.batch.seq1.count);
  $("seq1Step").value = String(state.batch.seq1.step);
  $("seq1Pad").value = String(state.batch.seq1.padWidth);
  $("useSeq2").checked = state.batch.useSeq2;
  $("seq2Box").hidden = !state.batch.useSeq2;
  $("seq2Type").value = state.batch.seq2.type;
  $("seq2Start").value = String(state.batch.seq2.start);
  $("seq2Count").value = String(state.batch.seq2.count);
  $("seq2Pad").value = String(state.batch.seq2.padWidth);
  $("seqCombine").value = state.batch.combine;

  $("csvText").value = state.batch.csvText;
  $("csvHasHeader").checked = state.batch.csvHasHeader;
  $("csvLine1Prefix").value = state.batch.csvLine1Prefix || "";
  $("csvLine2Prefix").value = state.batch.csvLine2Prefix || "";
  $("csvReverseOtherEnd").checked = Boolean(state.batch.csvReverseOtherEnd);
  $("csvPairOrder").value = state.batch.csvPairOrder || "paired";
  $("csvPairOrderField").hidden = !state.batch.csvReverseOtherEnd;
  $("csvFillStripCells").checked = state.batch.csvFillStripCells;

  // Print options
  $("printCopies").value = String(state.print.copies);
  $("printCutOption").value = state.print.cutOption;
  $("printCollate").checked = state.print.collate;
  $("lowTapeStopToggle").checked = state.print.lowTapeStop !== false;
  $("lowTapeMinLabels").value = String(state.print.lowTapeMinLabels ?? 4);
  $("lowTapeMinLabels").disabled = state.print.lowTapeStop === false;
  $("printXOffset").value = String(state.print.xOffset);
  $("printYOffset").value = String(state.print.yOffset);

  // Zoom buttons
  document.querySelectorAll("[data-zoom]").forEach((btn) => {
    const val = btn.dataset.zoom === "fit" ? "fit" : Number(btn.dataset.zoom);
    btn.classList.toggle("active", val === state.zoom);
  });

  syncUnitLabels();
  refreshCsvHelpers();
}

function refreshCsvHelpers() {
  const isStripMode =
    state.mode === "patch-panel" || state.mode === "terminal-block";
  $("csvStripOptions").hidden = !isStripMode;
  $("csvStripColSelects").hidden = !(isStripMode && state.batch.csvFillStripCells);

  // Excel multi-sheet bar
  const hasWorkbook = importedWorkbook.sheets.length > 0;
  $("excelSheetBar").hidden = !hasWorkbook;
  if (hasWorkbook) {
    $("excelFileLabel").textContent = `${importedWorkbook.filename || "Workbook"} — Sheet`;
    const sheetSel = $("excelSheetSelect");
    sheetSel.innerHTML = "";
    importedWorkbook.sheets.forEach((s, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = `${s.name} (${s.rowCount} rows)`;
      sheetSel.appendChild(opt);
    });
    sheetSel.value = String(importedWorkbook.activeSheetIndex);
  }

  const parsed = parseDelimitedText(state.batch.csvText, {
    hasHeader: state.batch.csvHasHeader,
  });

  const formatHeaderOption = (header) => {
    const firstRow = parsed.rows[0];
    const sample = firstRow ? String(firstRow[header] ?? "").trim() : "";
    if (!sample) return header;
    const clipped = sample.length > 26 ? `${sample.slice(0, 25)}…` : sample;
    return `${header} — ${clipped}`;
  };

  // Populate Line 1 / Line 2 column mapper for Text, Wire Wrap, and Cable Flag
  const supportsLineMap = !isStripMode && parsed.headers.length > 0;
  $("csvLineMapBox").hidden = !supportsLineMap;
  if (supportsLineMap) {
    const l1Sel = $("csvLine1Col");
    const l2Sel = $("csvLine2Col");
    l1Sel.innerHTML = '<option value="">(Use label text box)</option>';
    l2Sel.innerHTML = '<option value="">(None)</option>';
    parsed.headers.forEach((header) => {
      const label = formatHeaderOption(header);
      const o1 = document.createElement("option");
      o1.value = header;
      o1.textContent = label;
      l1Sel.appendChild(o1);

      const o2 = document.createElement("option");
      o2.value = header;
      o2.textContent = label;
      l2Sel.appendChild(o2);
    });

    if (state.batch.csvLine1Col && !parsed.headers.includes(state.batch.csvLine1Col)) {
      state.batch.csvLine1Col = "";
    }
    if (state.batch.csvLine2Col && !parsed.headers.includes(state.batch.csvLine2Col)) {
      state.batch.csvLine2Col = "";
    }
    l1Sel.value = state.batch.csvLine1Col || "";
    l2Sel.value = state.batch.csvLine2Col || "";

    const hintEl = $("csvLineMapHint");
    if (state.batch.csvLine1Col || state.batch.csvLine2Col) {
      const a = state.batch.csvLine1Col || "—";
      const b = state.batch.csvLine2Col || "—";
      hintEl.textContent = state.batch.csvReverseOtherEnd
        ? `Near End: ${a} / ${b}  ·  Far End: ${b} / ${a} (${parsed.rows.length * 2} labels)`
        : `Mapping: Line 1 = ${a}${state.batch.csvLine2Col ? `, Line 2 = ${b}` : ""} (${parsed.rows.length} labels)`;
    } else if (state.batch.csvReverseOtherEnd) {
      hintEl.textContent =
        "Pick Line 1 & Line 2 columns (or enter 2 lines in the label text box) to print both cable ends.";
    } else {
      hintEl.textContent =
        "Choose Line 1 & Line 2 columns directly, or click a {{Column}} chip below to use custom template text.";
    }
  }

  const chips = $("csvColumnChips");
  chips.innerHTML = "";
  if (parsed.headers.length > 0) {
    parsed.headers.forEach((header) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.textContent = `{{${header}}}`;
      btn.title = `Insert {{${header}}} placeholder`;
      btn.addEventListener("click", () => insertPlaceholder(`{{${header}}}`));
      chips.appendChild(btn);
    });
  }

  const colSel = $("csvStripCol");
  const subSel = $("csvStripSubCol");
  colSel.innerHTML = "";
  subSel.innerHTML = '<option value="">(None)</option>';
  parsed.headers.forEach((header) => {
    const o1 = document.createElement("option");
    o1.value = header;
    o1.textContent = header;
    colSel.appendChild(o1);

    const o2 = document.createElement("option");
    o2.value = header;
    o2.textContent = header;
    subSel.appendChild(o2);
  });

  if (state.batch.csvStripColumn && parsed.headers.includes(state.batch.csvStripColumn)) {
    colSel.value = state.batch.csvStripColumn;
  } else if (parsed.headers[0]) {
    state.batch.csvStripColumn = parsed.headers[0];
    colSel.value = parsed.headers[0];
  }
  subSel.value = state.batch.csvStripSubColumn || "";
}

function insertPlaceholder(token) {
  if (state.mode === "text") {
    state.text.content += token;
  } else if (state.mode === "wire-wrap") {
    state.wireWrap.text += token;
  } else if (state.mode === "flag") {
    state.flag.faceA += token;
  } else if (state.mode === "patch-panel") {
    state.patchPanel.prefix += token;
  } else if (state.mode === "terminal-block") {
    state.terminalBlock.prefix += token;
  }
  syncControlsFromState();
  pushUndoSnapshot();
  renderAll();
}

function renderTapeGauge() {
  const p = printerSnapshot;
  if (!p.connected) return;
  const supply = getActiveSupply();
  const est = estimateRemainingSupply(
    supply,
    p.supplyRemainingPercentage,
    lastRenderedLabelLengthIn
  );
  const minThreshold = Math.max(1, Number(state.print.lowTapeMinLabels) || 4);

  const gauge = $("topTapeGauge");
  const fill = $("topTapeGaugeFill");
  const card = $("liveCartridgeCard");
  const cardMeter = $("liveCartridgeMeter");
  const cardRemain = $("liveCartridgeRemain");
  const cardEst = $("liveCartridgeEstimate");

  if (!est.available) {
    gauge.dataset.level = "ok";
    card.dataset.tape = "ok";
    fill.style.width = "0%";
    cardMeter.style.width = "0%";
    $("supplyChip").textContent = `${p.supplyName || "Supply"} · —`;
    cardRemain.textContent = "—";
    cardEst.textContent = "Tape remaining % not reported yet by printer.";
    return;
  }

  const level =
    est.labelsRemaining <= minThreshold
      ? "low"
      : est.labelsRemaining <= minThreshold + 6
        ? "warn"
        : "ok";

  gauge.dataset.level = level;
  card.dataset.tape = level;
  fill.style.width = `${est.percent}%`;
  cardMeter.style.width = `${est.percent}%`;
  cardRemain.textContent = `${est.percent}%`;

  const lblText = `~${est.labelsRemaining} label${est.labelsRemaining === 1 ? "" : "s"}`;
  $("supplyChip").textContent = `${est.percent}% · ${lblText}`;
  cardEst.textContent =
    level === "low"
      ? `LOW TAPE: ${lblText} left (stop threshold ≤ ${minThreshold})`
      : `${lblText} remaining at ${lastRenderedLabelLengthIn.toFixed(2)}" (~${(est.remainingIn / 12).toFixed(1)} ft)`;
}

function updatePrintAvailability() {
  $("printBtn").disabled = Boolean(printerSnapshot.busy || isPrinting || batchMeta.singlePairError);
}

function renderPrinterStatus() {
  const p = printerSnapshot;
  const connected = Boolean(p.connected);

  const pill = $("connectionPill");
  pill.dataset.state = connected ? "online" : p.connectionLost ? "lost" : "offline";
  $("connectionLabel").textContent = connected
    ? `${p.printerName || "Brady M211"} (${p.printerModel || "M211"})`
    : p.connectionLost
      ? `Connection Lost (${p.lastPrinterName || "M211"})`
      : "Offline Design Mode";

  $("connectBtn").textContent =
    p.connectionLost || p.pendingReconnect ? "Reconnect M211" : "Connect M211";
  $("printerTelemetry").hidden = !connected;
  $("connectBtn").hidden = connected;
  $("feedBtn").hidden = !connected;
  $("cutBtn").hidden = !connected;
  $("disconnectBtn").hidden = !connected;

  const activelyPrinting = Boolean(isPrinting || p.printing);
  $("connectBtn").disabled = Boolean(p.busy || isPrinting);
  $("feedBtn").disabled = Boolean(p.busy || isPrinting);
  $("cutBtn").disabled = Boolean(p.busy || isPrinting);
  $("disconnectBtn").disabled = Boolean(p.busy || isPrinting);
  $("printBtn").hidden = activelyPrinting;
  updatePrintAvailability();
  $("stopPrintBtn").hidden = !activelyPrinting;
  $("stopPrintBtn").disabled = Boolean(p.cancelRequested || cancelBeforeSend);
  $("stopPrintBtn").textContent =
    p.cancelRequested || cancelBeforeSend ? "Stopping…" : "Stop Print";

  if (connected) {
    const bat = p.batteryLevelPercentage != null ? `${p.batteryLevelPercentage}%` : "—";
    $("batteryChip").textContent = `${p.isAcConnected ? "⚡" : "🔋"} ${bat}`;
    $("printerStatusChip").textContent = p.status || "Ready";
    if (p.autoShutoffTimeInMinutes != null) {
      $("autoShutoffInput").value = String(p.autoShutoffTimeInMinutes);
    }
  }

  const supplyActive = connected && p.cartridgeDetected && p.isSupplyValid !== false;
  $("supplyPresetField").hidden = supplyActive;
  $("supplyPresetSelect").disabled = supplyActive;
  $("liveCartridgeCard").hidden = !connected;
  $("supplySourceChip").textContent = connected
    ? p.cartridgeDetected
      ? "M211 Live"
      : "Detecting…"
    : "Preset";

  if (connected) {
    const card = $("liveCartridgeCard");
    card.dataset.detected = String(Boolean(p.cartridgeDetected));
    card.dataset.valid = String(p.isSupplyValid !== false);

    const partTitle = p.supplyName || p.supplyYNumber || "Waiting for cartridge…";
    $("liveCartridgeName").textContent = partTitle;
    $("liveCartridgeBadge").textContent = !p.cartridgeDetected
      ? "Reading…"
      : p.isSupplyValid === false
        ? "Invalid"
        : "✓ Acknowledged";

    const dimsText =
      p.supplyDimensions ||
      (p.supplyWidth > 0
        ? `${p.supplyWidth}"${p.supplyHeight > 0 ? ` × ${p.supplyHeight}"` : ""}`
        : "Dimensions pending");
    const kindText = p.mediaIsDieCut ? "Die-Cut" : "Continuous";
    const yText = p.supplyYNumber ? ` · Y# ${p.supplyYNumber}` : "";
    $("liveCartridgeMeta").textContent = `${dimsText} · ${kindText} · ${p.dotsPerInch || 203} dpi${yText}`;

    renderTapeGauge();

    const remPct =
      p.supplyRemainingPercentage != null
        ? Math.max(0, Math.min(100, Number(p.supplyRemainingPercentage)))
        : null;
    const grid = $("liveTelemetryGrid");
    grid.innerHTML = "";
    const rows = [
      ["Printer", `${p.printerName || "—"} (${p.printerModel || "—"})`],
      ["Status", p.status || "—"],
      ["Firmware", p.firmwareVersionNumber || "—"],
      ["Battery", p.batteryLevelPercentage != null ? `${p.batteryLevelPercentage}%${p.isAcConnected ? " (AC)" : ""}` : "—"],
      ["Supply Name", p.supplyName || "—"],
      ["Y-Number", p.supplyYNumber || "—"],
      ["Supply Dims", p.supplyDimensions || `${p.supplyWidth} × ${p.supplyHeight}`],
      ["Zone Dims", p.zoneDimensions ? JSON.stringify(p.zoneDimensions) : "—"],
      ["Die-Cut", String(p.mediaIsDieCut)],
      ["Supply Valid", String(p.isSupplyValid)],
      ["Remaining", remPct != null ? `${remPct}%` : "—"],
      ["DPI / Orient", `${p.dotsPerInch || 203} / ${p.orientation || "—"}`],
    ];
    for (const [k, v] of rows) {
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = v;
      grid.append(dt, dd);
    }
  }

  const hasRealPrinterAlert =
    connected &&
    Boolean(p.message) &&
    !/^(PrinterStatus_Initialized|PrinterStatus_Ready|Ready|OK)$/i.test(String(p.message).trim()) &&
    Boolean(p.errorSeverity);

  if (p.connectionLost) {
    showAlert(
      p.lastActionMessage ||
        `Connection lost to ${p.lastPrinterName || "Brady M211"}. Check printer power/Bluetooth and reconnect.`,
      "error",
      { showReconnect: true }
    );
  } else if (hasRealPrinterAlert) {
    const level =
      String(p.errorSeverity).toLowerCase() === "error" ? "error" : "warning";
    showAlert(
      `${p.messageTitle ? p.messageTitle + ": " : ""}${p.message}${p.messageRemedy ? " — " + p.messageRemedy : ""}`,
      level
    );
  } else if (p.lastActionMessage) {
    showAlert(p.lastActionMessage, p.lastActionLevel || "info", {
      showReconnect: !connected && Boolean(p.pendingReconnect),
    });
  }
}

function renderRuler(widthIn) {
  const ruler = $("rulerTop");
  ruler.innerHTML = "";
  const ticks = 5;
  for (let i = 0; i <= ticks; i++) {
    const span = document.createElement("span");
    const val = (widthIn * i) / ticks;
    span.textContent =
      state.unit === "mm"
        ? `${inToMm(val).toFixed(0)}mm`
        : `${val.toFixed(2)}"`;
    ruler.appendChild(span);
  }
}

function isItemSelected(index) {
  return selectedBatchIndices === null || selectedBatchIndices.has(index);
}

function getSelectedIndicesList(totalCount) {
  if (selectedBatchIndices === null) {
    return Array.from({ length: totalCount }, (_, i) => i);
  }
  const out = [];
  for (let i = 0; i < totalCount; i++) {
    if (selectedBatchIndices.has(i)) out.push(i);
  }
  return out;
}

function isCableEnd(item) {
  return item?.pairId != null && Boolean(item.endTag);
}

function getPartnerIndicesForItem(index) {
  const item = batchItems[index];
  if (!isCableEnd(item)) return [index];
  const indices = [];
  for (let i = 0; i < batchItems.length; i++) {
    if (isCableEnd(batchItems[i]) && batchItems[i].pairId === item.pairId) indices.push(i);
  }
  return indices;
}

function expandSelectionWithCablePairs(indexSet) {
  const expanded = new Set();
  for (const idx of indexSet) {
    for (const pIdx of getPartnerIndicesForItem(idx)) {
      expanded.add(pIdx);
    }
  }
  return expanded;
}
function ensureSelectionSet(totalCount) {
  if (selectedBatchIndices === null) {
    selectedBatchIndices = new Set(Array.from({ length: totalCount }, (_, i) => i));
  }
  return selectedBatchIndices;
}

function syncFitToolbarForActiveItem() {
  const isTextLike =
    state.mode === "text" || state.mode === "wire-wrap" || state.mode === "flag";
  $("contentFitControls").hidden = !isTextLike;
  if (!isTextLike) return;

  const isMulti = batchItems.length > 1;
  $("overrideThisLabelWrap").hidden = !isMulti;
  const overrides = state.itemOverrides || {};
  const activeOvr = isMulti ? overrides[String(activeBatchIndex)] : null;
  $("overrideThisLabelToggle").checked = Boolean(activeOvr);
  $("layoutFitSelect").value = activeOvr?.layoutFit || state.layoutFit || "smart-fill";
  $("lineBalanceSelect").value = activeOvr?.lineBalance || state.lineBalance || "auto";
}

function renderFilmstrip() {
  const list = $("filmstripList");
  list.innerHTML = "";

  const totalLabels = batchItems.length;
  const isMulti = totalLabels > 1;
  $("queueTools").hidden = !isMulti;
  $("filmstripBar").classList.toggle("expanded", isMulti && queueExpanded);
  $("queueExpandBtn").textContent = queueExpanded ? "Compact" : "Expand";

  const selectedIndices = getSelectedIndicesList(totalLabels);
  const selectedCount = selectedIndices.length;
  const copies = Math.max(1, Number(state.print.copies) || 1);
  const totalCopies = batchMeta.singlePairError ? 0 : selectedCount * copies;

  $("batchCountChip").textContent = isMulti
    ? `${selectedCount}/${totalLabels} sel`
    : "1 label";
  $("printCountBadge").textContent = String(totalCopies);
  $("filmstripSummary").textContent = batchMeta.singlePairError
    ? "A/B pair incomplete"
    : !isMulti
      ? `Single label (${totalCopies} to print)`
      : `${selectedCount} of ${totalLabels} selected (${totalCopies} to print)`;

  $("prevItemBtn").disabled = activeBatchIndex <= 0;
  $("nextItemBtn").disabled = activeBatchIndex >= totalLabels - 1;

  const query = queueSearchQuery.trim().toLowerCase();
  $("queueSelectFilteredBtn").hidden = !query;

  const overrides = state.itemOverrides || {};
  batchItems.forEach((item, idx) => {
    const searchHaystack = `#${idx + 1} ${item.title} ${item.primaryText || ""} ${item.secondaryText || ""}`.toLowerCase();
    if (query && !searchHaystack.includes(query)) return;

    const checked = isItemSelected(idx);
    const row = document.createElement("div");
    row.className =
      "filmstrip-item" +
      (idx === activeBatchIndex ? " active" : "") +
      (!checked ? " unselected" : "");

    if (isMulti) {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = checked;
      cb.title = checked ? "Exclude from print job" : "Include in print job";
      cb.addEventListener("click", (e) => e.stopPropagation());
      cb.addEventListener("change", () => {
        const set = ensureSelectionSet(totalLabels);
        const targets = getPartnerIndicesForItem(idx);
        for (const t of targets) {
          if (cb.checked) set.add(t);
          else set.delete(t);
        }
        if (set.size === totalLabels) selectedBatchIndices = null;
        renderFilmstrip();
      });
      row.appendChild(cb);
    }

    const idxSpan = document.createElement("span");
    idxSpan.className = "idx";
    idxSpan.textContent = `#${idx + 1}`;

    const lblSpan = document.createElement("span");
    lblSpan.className = "lbl";
    lblSpan.textContent = item.title;

    row.append(idxSpan, lblSpan);

    if (overrides[String(idx)]) {
      const dot = document.createElement("span");
      dot.className = "ovr-dot";
      dot.textContent = "★";
      dot.title = "Custom per-label layout override";
      row.appendChild(dot);
    }

    row.addEventListener("click", () => {
      activeBatchIndex = idx;
      renderAll();
    });
    list.appendChild(row);
  });
}

function computeBatchSignature(mode, batchMode, items) {
  let h = 2166136261;
  const feed = (str) => {
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  };
  feed(`${mode}|${batchMode}|${items.length}|`);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    feed(`${it.endTag || ""}:${it.primaryText || ""}:${it.secondaryText || ""}|`);
    if (Array.isArray(it.cells)) {
      for (const c of it.cells) feed(`${c.top || ""}/${c.bottom || ""};`);
    }
  }
  return `${mode}|${batchMode}|${items.length}|${(h >>> 0).toString(16)}`;
}

function attachOverrideToItem(item, idx) {
  const ovr = state.itemOverrides?.[String(idx)];
  return ovr ? { ...item, override: ovr } : item;
}

function renderAll() {
  const supply = getActiveSupply();
  const expanded = expandBatchResult(state);
  const newBatchKey = computeBatchSignature(state.mode, state.batch.mode, expanded.items);
  if (newBatchKey !== lastBatchKey) {
    // Content/order changed: reset selection and stale per-position overrides cleanly.
    selectedBatchIndices = null;
    if (lastBatchKey) {
      state.itemOverrides = {};
    }
    lastBatchKey = newBatchKey;
  }

  batchItems = expanded.items.map((item, idx) => attachOverrideToItem(item, idx));
  batchMeta = expanded;
  const pairHint = $("singlePairHint");
  pairHint.hidden = $("batchSinglePanel").hidden || !state.batch.singleReverseOtherEnd;
  const hint = batchMeta.singlePairError || (state.mode === "flag"
    ? "The second label swaps the two flag faces."
    : "The second label swaps the first two lines.");
  if (pairHint.textContent !== hint) pairHint.textContent = hint;
  updatePrintAvailability();
  if (activeBatchIndex >= batchItems.length) {
    activeBatchIndex = Math.max(0, batchItems.length - 1);
  }
  const activeItem = batchItems[activeBatchIndex] || batchItems[0];

  syncFitToolbarForActiveItem();

  const canvas = $("previewCanvas");
  const viewport = $("canvasViewport");
  const previewScale = state.zoom === "fit" ? 2 : Number(state.zoom) || 2;
  const metrics = renderLabelToCanvas(canvas, state, supply, activeItem, {
    forPrint: Boolean(state.thermalPreview),
    previewScale,
  });
  lastGeometryWarning = metrics.geometryWarning || "";
  lastReadabilityWarning = metrics.readabilityWarning || "";
  lastRenderedLabelLengthIn = metrics.widthIn;
  renderTapeGauge();

  if (state.zoom === "fit") {
    const availW = Math.max(240, viewport.clientWidth - 90);
    const ratio = Math.min(3, availW / metrics.widthPx);
    canvas.style.width = `${Math.round(metrics.widthPx * ratio)}px`;
    canvas.style.height = "auto";
  } else {
    canvas.style.width = `${metrics.widthPx}px`;
    canvas.style.height = `${metrics.heightPx}px`;
  }

  $("supplyBadge").textContent = `${supply.name} · ${formatDim(supply.tapeHeightIn, state.unit)} ${supply.isDieCut ? "Die-Cut" : "Continuous"}`;
  $("dimsReadout").textContent = `${metrics.widthIn.toFixed(2)}" × ${metrics.heightIn.toFixed(2)}" (${metrics.widthMm.toFixed(1)} × ${metrics.heightMm.toFixed(1)} mm)`;
  const printW = Math.round(metrics.widthIn * metrics.dpi);
  const printH = Math.round(metrics.heightIn * metrics.dpi);
  const ptTag = metrics.minFontPt != null ? ` · min ${metrics.minFontPt}pt` : "";
  $("pxReadout").textContent = `${printW} × ${printH} px @ ${metrics.dpi} dpi${ptTag}`;
  const selStatus =
    batchItems.length > 1 && !isItemSelected(activeBatchIndex)
      ? " [EXCLUDED FROM PRINT]"
      : "";
  $("tapeCaption").textContent = `Label ${activeBatchIndex + 1} of ${batchItems.length} — ${activeItem.title}${selStatus}`;

  // Never let lower-priority layout hints overwrite a Connection Lost / active print alert.
  const preserveHighPriorityAlert = Boolean(
    printerSnapshot.connectionLost ||
      isPrinting ||
      printerSnapshot.printing ||
      (!printerSnapshot.connected && printerSnapshot.pendingReconnect)
  );
  if (!preserveHighPriorityAlert) {
    if (lastGeometryWarning) {
      showAlert(lastGeometryWarning, "warning");
    } else if (lastReadabilityWarning) {
      showAlert(lastReadabilityWarning, "warning");
    } else if (batchMeta.truncated) {
      showAlert(
        `Batch capped at ${MAX_BATCH_ITEMS} labels (${batchMeta.totalRequested} requested). Split into smaller batches to print all rows.`,
        "warning"
      );
    } else if (batchMeta.emptyCsv) {
      showAlert("Spreadsheet batch has no data rows yet. Paste or import rows to enable batch printing.", "warning");
    }
  }

  renderRuler(metrics.widthIn);
  renderFilmstrip();
}

// Templates API (local server or browser localStorage in static hosted mode)
async function loadTemplates() {
  try {
    templates = await fetchTemplates();
    renderTemplates();
  } catch {
    // Ignore offline error
  }
}

function renderTemplates() {
  const list = $("templateList");
  list.innerHTML = "";
  if (templates.length === 0) {
    const p = document.createElement("p");
    p.className = "hint-text";
    p.textContent = "No saved templates yet. Press Ctrl+S to save.";
    list.appendChild(p);
    return;
  }

  templates.forEach((tpl) => {
    const row = document.createElement("div");
    row.className = "template-row";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "template-load";
    loadBtn.textContent = tpl.name;
    loadBtn.title = `Load template "${tpl.name}"`;
    loadBtn.addEventListener("click", () => {
      const normalized = normalizeState(tpl.state);
      Object.assign(state, normalized);
      importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
      activeBatchIndex = 0;
      syncControlsFromState();
      pushUndoSnapshot();
      renderAll();
      showAlert(`Loaded template "${tpl.name}".`, "success");
    });

    const modeTag = document.createElement("span");
    modeTag.className = "template-mode";
    modeTag.textContent = tpl.mode || "text";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-xs btn-ghost";
    delBtn.textContent = "×";
    delBtn.title = "Delete template";
    delBtn.addEventListener("click", async () => {
      try {
        templates = await deleteTemplateRecord(tpl.id);
        renderTemplates();
      } catch (err) {
        showAlert(`Could not delete template: ${err?.message || err}`, "error");
      }
    });

    row.append(loadBtn, modeTag, delBtn);
    list.appendChild(row);
  });
}

async function exportCurrentPng() {
  const supply = getActiveSupply();
  const item = batchItems[activeBatchIndex] || batchItems[0];
  const rendered = await renderItemToPrintImage(state, supply, item);
  const a = document.createElement("a");
  a.href = rendered.dataUrl;
  const safeName = (item.title || "label")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .slice(0, 40);
  a.download = `m211_${state.mode}_${safeName}.png`;
  a.click();
  showAlert(
    `Exported ${rendered.width}×${rendered.height} px (203 dpi) thermal PNG.`,
    "success"
  );
}

async function handlePrint() {
  if (isPrinting || printerSnapshot.busy) {
    return;
  }
  if (batchMeta.singlePairError) {
    showAlert(batchMeta.singlePairError, "warning");
    return;
  }
  if (!printerSnapshot.connected) {
    showAlert(
      printerSnapshot.connectionLost
        ? `Connection lost to ${printerSnapshot.lastPrinterName || "Brady M211"}. Reconnect before printing.`
        : 'No M211 connected. Click "Connect M211" first (or use Export PNG to inspect the 203 dpi bitmap).',
      printerSnapshot.connectionLost ? "error" : "warning",
      { showReconnect: true }
    );
    return;
  }
  if (batchMeta.emptyCsv) {
    showAlert("Cannot print an empty CSV batch. Add at least one data row first.", "warning");
    return;
  }
  if (lastGeometryWarning) {
    showAlert(`Fix label geometry before printing: ${lastGeometryWarning}`, "error");
    return;
  }

  // Acquire lock and snapshot design/supply/selection before any await so edits during rendering never mix jobs.
  const selectedSnapshot = getSelectedIndicesList(batchItems.length);
  if (selectedSnapshot.length === 0) {
    showAlert("No labels selected to print. Check the labels you want or click All.", "warning");
    return;
  }

  const snapshotSupply = getActiveSupply();
  const jobBatchSignature = lastBatchKey;
  const lowTapeEnabled = state.print.lowTapeStop !== false;
  const lowTapeMin = Math.max(1, Number(state.print.lowTapeMinLabels) || 4);

  isPrinting = true;
  cancelBeforeSend = false;
  renderPrinterStatus();
  try {
    const snapshotState = deepClone(state);
    const expanded = expandBatchResult(snapshotState);
    if (expanded.emptyCsv || expanded.items.length === 0) {
      showAlert("Nothing to print.", "warning");
      return;
    }
    const itemsToPrint = selectedSnapshot
      .filter((idx) => idx >= 0 && idx < expanded.items.length)
      .map((idx) => {
        const item = expanded.items[idx];
        const ovr = snapshotState.itemOverrides?.[String(idx)];
        return ovr ? { ...item, override: ovr } : item;
      });
    if (itemsToPrint.length === 0) {
      showAlert("No selected labels matched the current batch.", "warning");
      return;
    }
    const images = [];
    const widthsIn = [];
    for (let i = 0; i < itemsToPrint.length; i++) {
      if (cancelBeforeSend) {
        showAlert("Print canceled before sending to printer.", "warning");
        return;
      }
      const item = itemsToPrint[i];
      const rendered = await renderItemToPrintImage(snapshotState, snapshotSupply, item);
      images.push(rendered.img);
      widthsIn.push(rendered.width / (snapshotSupply.dpi || 203));
    }
    if (cancelBeforeSend) {
      showAlert("Print canceled before sending to printer.", "warning");
      return;
    }

    // Preflight low-tape check uses the actual width of the first selected label, not an unrelated preview.
    if (lowTapeEnabled) {
      const est = estimateRemainingSupply(
        snapshotSupply,
        bridge.getSnapshot().supplyRemainingPercentage,
        widthsIn[0] || lastRenderedLabelLengthIn
      );
      if (est.available && est.labelsRemaining <= lowTapeMin) {
        showAlert(
          `Print stopped — low tape (~${est.labelsRemaining} label${est.labelsRemaining === 1 ? "" : "s"} remaining, ${est.percent}%). Replace cartridge or adjust Low-Tape Stop in Print Options.`,
          "error"
        );
        return;
      }
    }

    const res = await bridge.printImages(images, {
      ...snapshotState.print,
      checkBeforeEach: lowTapeEnabled
        ? (liveSnap, itemIdx, totalSteps, stepIdx) => {
            const est = estimateRemainingSupply(
              snapshotSupply,
              liveSnap.supplyRemainingPercentage,
              widthsIn[itemIdx] || widthsIn[0] || lastRenderedLabelLengthIn
            );
            if (est.available && est.labelsRemaining <= lowTapeMin) {
              return {
                stop: true,
                reason: "low-tape",
                message: `Print stopped at label ${stepIdx + 1} of ${totalSteps}: low tape (~${est.labelsRemaining} labels left, ${est.percent}%). Replace cartridge to finish remaining labels.`,
              };
            }
            return { stop: false };
          }
        : null,
    });

    // Only apply resume selection updates if the user hasn't switched/edited the batch while printing.
    if (
      !res.ok &&
      res.completedItemIndices?.length > 0 &&
      batchItems.length > 1 &&
      lastBatchKey === jobBatchSignature
    ) {
      const doneBatchIndices = new Set(
        res.completedItemIndices
          .map((pos) => selectedSnapshot[pos])
          .filter((idx) => idx !== undefined)
      );
      const remaining = new Set(
        selectedSnapshot.filter((idx) => !doneBatchIndices.has(idx))
      );
      selectedBatchIndices = remaining;
      if (remaining.size > 0) {
        activeBatchIndex = Math.min(...remaining);
      }
      renderAll();
    }
  } catch (err) {
    showAlert(`Failed preparing print bitmaps: ${err?.message || err}`, "error");
  } finally {
    isPrinting = false;
    cancelBeforeSend = false;
    renderPrinterStatus();
  }
}

function handleStopPrint() {
  if (!isPrinting && !printerSnapshot.printing) return;
  if (printerSnapshot.printing) {
    bridge.requestStopPrint();
  } else {
    cancelBeforeSend = true;
    showAlert("Canceling print preparation…", "warning");
  }
  renderPrinterStatus();
}

function bindEvents() {
  $("alertCloseBtn").addEventListener("click", () => showAlert(""));

  // Printer buttons
  $("connectBtn").addEventListener("click", () => bridge.connect());
  $("alertReconnectBtn").addEventListener("click", () => bridge.connect());
  $("disconnectBtn").addEventListener("click", () => bridge.disconnect());
  $("feedBtn").addEventListener("click", () => bridge.feed());
  $("cutBtn").addEventListener("click", () => bridge.cut());
  $("printBtn").addEventListener("click", handlePrint);
  $("stopPrintBtn").addEventListener("click", handleStopPrint);
  $("exportPngBtn").addEventListener("click", exportCurrentPng);
  $("applyShutoffBtn").addEventListener("click", () =>
    bridge.setAutomaticShutdownTime($("autoShutoffInput").value)
  );
  $("forgetOwnershipBtn").addEventListener("click", () => {
    bridge.clearOwnershipId();
    showAlert(
      "Cleared saved M211 ownership ID (ownershipID). Hold M211 power 5s if its LED is still solid blue.",
      "info"
    );
  });

  // Mode tabs
  $("modeTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".mode-tab");
    if (!btn) return;
    state.mode = btn.dataset.mode;
    activeBatchIndex = 0;
    syncControlsFromState();
    pushUndoSnapshot();
    renderAll();
  });

  // Units
  document.querySelectorAll(".unit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.unit = btn.dataset.unit;
      syncUnitLabels();
      persistState();
      renderAll();
    });
  });

  // Supply preset & self-lam printable zone
  $("supplyPresetSelect").addEventListener("change", (e) => {
    state.supplyPresetId = e.target.value;
    pushUndoSnapshot();
    renderAll();
  });
  $("selfLamZoneSelect").addEventListener("change", (e) => {
    state.selfLamZone = e.target.value;
    pushUndoSnapshot();
    renderAll();
  });

  // Zoom & preview options
  document.querySelectorAll("[data-zoom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.zoom = btn.dataset.zoom === "fit" ? "fit" : Number(btn.dataset.zoom);
      syncControlsFromState();
      persistState();
      renderAll();
    });
  });
  $("thermalPreviewToggle").addEventListener("change", (e) => {
    state.thermalPreview = e.target.checked;
    persistState();
    renderAll();
  });

  // Per-content layout fit & per-label override controls
  const updateFitSetting = (field, value) => {
    const isPerLabel = batchItems.length > 1 && $("overrideThisLabelToggle").checked;
    if (isPerLabel) {
      state.itemOverrides = state.itemOverrides || {};
      const key = String(activeBatchIndex);
      state.itemOverrides[key] = {
        layoutFit: state.itemOverrides[key]?.layoutFit || state.layoutFit || "smart-fill",
        lineBalance: state.itemOverrides[key]?.lineBalance || state.lineBalance || "auto",
        [field]: value,
      };
    } else {
      state[field] = value;
    }
    pushUndoSnapshot();
    renderAll();
  };

  $("layoutFitSelect").addEventListener("change", (e) =>
    updateFitSetting("layoutFit", e.target.value)
  );
  $("lineBalanceSelect").addEventListener("change", (e) =>
    updateFitSetting("lineBalance", e.target.value)
  );
  $("overrideThisLabelToggle").addEventListener("change", (e) => {
    state.itemOverrides = state.itemOverrides || {};
    const key = String(activeBatchIndex);
    if (e.target.checked) {
      state.itemOverrides[key] = {
        layoutFit: $("layoutFitSelect").value,
        lineBalance: $("lineBalanceSelect").value,
      };
    } else {
      delete state.itemOverrides[key];
    }
    pushUndoSnapshot();
    renderAll();
  });

  // Selective print queue controls
  $("queueSearchInput").addEventListener("input", (e) => {
    queueSearchQuery = e.target.value;
    renderFilmstrip();
  });

  const applyRangePick = () => {
    const raw = $("queueRangeInput").value.trim();
    if (!raw) return;
    let picked;
    if (batchItems.some(isCableEnd)) {
      // Interpret range numbers as cable row numbers (1..N cables) and include BOTH [A] and [B⇄] ends!
      const maxCable = Math.max(...batchItems.map((it) => (it.pairId ?? 0) + 1));
      const cableSet = parseSelectionRanges(raw, maxCable);
      picked = new Set();
      batchItems.forEach((it, idx) => {
        if (isCableEnd(it) && cableSet.has(it.pairId)) picked.add(idx);
      });
    } else {
      picked = parseSelectionRanges(raw, batchItems.length);
    }
    if (picked.size === 0) {
      showAlert(`No valid numbers in "${raw}".`, "warning");
      return;
    }
    selectedBatchIndices = picked.size === batchItems.length ? null : picked;
    const firstIdx = Math.min(...picked);
    activeBatchIndex = firstIdx;
    renderAll();
    showAlert(`Selected ${picked.size} of ${batchItems.length} labels from range "${raw}".`, "success");
  };

  $("queueRangeApplyBtn").addEventListener("click", applyRangePick);
  $("queueRangeInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyRangePick();
    }
  });

  $("queueSelectAllBtn").addEventListener("click", () => {
    selectedBatchIndices = null;
    renderAll();
  });

  $("queueSelectNoneBtn").addEventListener("click", () => {
    selectedBatchIndices = new Set();
    renderAll();
  });

  $("queueSelectFilteredBtn").addEventListener("click", () => {
    const query = queueSearchQuery.trim().toLowerCase();
    if (!query) return;
    const rawPicked = new Set();
    batchItems.forEach((item, idx) => {
      const hay = `#${idx + 1} ${item.title} ${item.primaryText || ""} ${item.secondaryText || ""}`.toLowerCase();
      if (hay.includes(query)) rawPicked.add(idx);
    });
    const picked = expandSelectionWithCablePairs(rawPicked);
    selectedBatchIndices = picked;
    if (picked.size > 0) activeBatchIndex = Math.min(...picked);
    renderAll();
    showAlert(`Selected ${picked.size} label${picked.size === 1 ? "" : "s"} matching "${queueSearchQuery}".`, "info");
  });

  $("queueExpandBtn").addEventListener("click", () => {
    queueExpanded = !queueExpanded;
    renderFilmstrip();
  });

  $("undoBtn").addEventListener("click", undo);
  $("redoBtn").addEventListener("click", redo);

  $("prevItemBtn").addEventListener("click", () => {
    if (activeBatchIndex > 0) {
      activeBatchIndex--;
      renderAll();
    }
  });
  $("nextItemBtn").addEventListener("click", () => {
    if (activeBatchIndex < batchItems.length - 1) {
      activeBatchIndex++;
      renderAll();
    }
  });

  // Helper for binding inputs
  const bindInput = (id, eventName, updater, syncAfter = false) => {
    $(id).addEventListener(eventName, (e) => {
      updater(e.target);
      if (syncAfter) syncControlsFromState();
      pushUndoSnapshot();
      renderAll();
    });
  };

  // Text mode bindings
  bindInput("textContent", "input", (el) => (state.text.content = el.value));
  bindInput("textFont", "change", (el) => (state.text.fontFamily = el.value));
  bindInput("textAlign", "change", (el) => (state.text.align = el.value));
  bindInput("textBorder", "change", (el) => (state.text.border = el.value));
  bindInput("textRotation", "change", (el) => (state.text.rotation = Number(el.value)));
  bindInput("textBold", "change", (el) => (state.text.bold = el.checked));
  bindInput("textItalic", "change", (el) => (state.text.italic = el.checked));
  bindInput("textInverted", "change", (el) => (state.text.inverted = el.checked));
  bindInput("textAutoFit", "change", (el) => (state.text.autoFit = el.checked), true);
  bindInput("textAutoLength", "change", (el) => (state.text.autoLength = el.checked), true);
  bindInput("textFontPt", "input", (el) => (state.text.fontPt = Number(el.value) || 16));
  bindInput("textLength", "input", (el) => {
    const val = Number(el.value) || 1;
    state.text.lengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });

  // Wire wrap bindings
  bindInput("wrapText", "input", (el) => (state.wireWrap.text = el.value));
  bindInput(
    "wrapGaugePreset",
    "change",
    (el) => {
      state.wireWrap.gaugePresetId = el.value;
      const preset = WIRE_GAUGE_PRESETS.find((g) => g.id === el.value);
      if (preset && preset.id !== "custom") {
        state.wireWrap.cableOdMm = preset.odMm;
        state.wireWrap.lengthIn = preset.recommendedLengthIn;
      }
    },
    true
  );
  bindInput("wrapCableOd", "input", (el) => {
    state.wireWrap.cableOdMm = Number(el.value) || 6;
    state.wireWrap.gaugePresetId = "custom";
    $("wrapGaugePreset").value = "custom";
  });
  bindInput("wrapMultiplier", "input", (el) => (state.wireWrap.wrapMultiplier = Number(el.value) || 1.5));
  bindInput("wrapRepeatMode", "change", (el) => (state.wireWrap.repeatMode = el.value), true);
  bindInput("wrapRepeatCount", "input", (el) => (state.wireWrap.repeatCount = Number(el.value) || 3));
  bindInput("wrapOrientation", "change", (el) => (state.wireWrap.orientation = el.value));
  bindInput("wrapFont", "change", (el) => (state.wireWrap.fontFamily = el.value));
  bindInput("wrapAutoLength", "change", (el) => (state.wireWrap.autoLength = el.checked), true);
  bindInput("wrapDividers", "change", (el) => (state.wireWrap.showDividers = el.checked));
  bindInput("wrapLength", "input", (el) => {
    const val = Number(el.value) || 1;
    state.wireWrap.lengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });

  // Flag bindings
  bindInput("flagType", "change", (el) => (state.flag.flagType = el.value));
  bindInput("flagBorder", "change", (el) => (state.flag.border = el.value));
  bindInput("flagFaceA", "input", (el) => (state.flag.faceA = el.value));
  bindInput("flagFaceB", "input", (el) => (state.flag.faceB = el.value));
  bindInput("flagMirror", "change", (el) => (state.flag.mirror = el.checked), true);
  bindInput("flagFoldTicks", "change", (el) => (state.flag.foldTicks = el.checked));
  bindInput("flagWingLength", "input", (el) => {
    const val = Number(el.value) || 0.9;
    state.flag.wingLengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });
  bindInput("flagWrapGap", "input", (el) => (state.flag.wrapGapMm = Number(el.value) || 8));

  // Patch panel bindings
  bindInput("patchCount", "input", (el) => (state.patchPanel.count = Number(el.value) || 6));
  bindInput("patchPitchMm", "input", (el) => (state.patchPanel.pitchMm = Number(el.value) || 15));
  bindInput("patchGroupSize", "input", (el) => (state.patchPanel.groupSize = Number(el.value) || 0));
  bindInput("patchGroupGapMm", "input", (el) => (state.patchPanel.groupGapMm = Number(el.value) || 0));
  bindInput("patchLabelSource", "change", (el) => (state.patchPanel.labelSource = el.value), true);
  bindInput("patchSeparators", "change", (el) => (state.patchPanel.separators = el.value));
  bindInput("patchPrefix", "input", (el) => (state.patchPanel.prefix = el.value));
  bindInput("patchStart", "input", (el) => (state.patchPanel.startNumber = Number(el.value) || 1));
  bindInput("patchPad", "input", (el) => (state.patchPanel.padWidth = Number(el.value) || 0));
  bindInput("patchSubLabel", "input", (el) => (state.patchPanel.subLabelTemplate = el.value));
  bindInput("patchCustomLabels", "input", (el) => (state.patchPanel.customLabels = el.value));
  bindInput("patchOuterBorder", "change", (el) => (state.patchPanel.outerBorder = el.checked));
  bindInput("patchContinueBatch", "change", (el) => (state.patchPanel.continueAcrossBatch = el.checked));

  // Terminal block bindings
  bindInput("termCount", "input", (el) => (state.terminalBlock.count = Number(el.value) || 8));
  bindInput("termPitchMm", "input", (el) => (state.terminalBlock.pitchMm = Number(el.value) || 6.2));
  $("termPitchChips").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pitch]");
    if (!btn) return;
    state.terminalBlock.pitchMm = Number(btn.dataset.pitch);
    $("termPitchMm").value = String(state.terminalBlock.pitchMm);
    pushUndoSnapshot();
    renderAll();
  });
  bindInput("termOrientation", "change", (el) => (state.terminalBlock.orientation = el.value));
  bindInput("termSeparators", "change", (el) => (state.terminalBlock.separators = el.value));
  bindInput("termLabelSource", "change", (el) => (state.terminalBlock.labelSource = el.value), true);
  bindInput("termPrefix", "input", (el) => (state.terminalBlock.prefix = el.value));
  bindInput("termStart", "input", (el) => (state.terminalBlock.startNumber = Number(el.value) || 1));
  bindInput("termPad", "input", (el) => (state.terminalBlock.padWidth = Number(el.value) || 0));
  bindInput("termCustomLabels", "input", (el) => (state.terminalBlock.customLabels = el.value));
  bindInput("termOuterBorder", "change", (el) => (state.terminalBlock.outerBorder = el.checked));
  bindInput("termContinueBatch", "change", (el) => (state.terminalBlock.continueAcrossBatch = el.checked));

  // Batch tabs & inputs
  $("batchTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    state.batch.mode = btn.dataset.batch;
    activeBatchIndex = 0;
    syncControlsFromState();
    pushUndoSnapshot();
    renderAll();
  });

  bindInput("singleReverseOtherEnd", "change", (el) => (state.batch.singleReverseOtherEnd = el.checked));
  bindInput("seq1Type", "change", (el) => (state.batch.seq1.type = el.value));
  bindInput("seq1Start", "input", (el) => (state.batch.seq1.start = el.value));
  bindInput("seq1Count", "input", (el) => (state.batch.seq1.count = Number(el.value) || 1));
  bindInput("seq1Step", "input", (el) => (state.batch.seq1.step = Number(el.value) || 1));
  bindInput("seq1Pad", "input", (el) => (state.batch.seq1.padWidth = Number(el.value) || 0));
  bindInput("useSeq2", "change", (el) => (state.batch.useSeq2 = el.checked), true);
  bindInput("seq2Type", "change", (el) => (state.batch.seq2.type = el.value));
  bindInput("seq2Start", "input", (el) => (state.batch.seq2.start = el.value));
  bindInput("seq2Count", "input", (el) => (state.batch.seq2.count = Number(el.value) || 1));
  bindInput("seq2Pad", "input", (el) => (state.batch.seq2.padWidth = Number(el.value) || 0));
  bindInput("seqCombine", "change", (el) => (state.batch.combine = el.value));

  bindInput("csvText", "input", (el) => {
    state.batch.csvText = el.value;
    if (!el.value.trim()) {
      importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
    }
  }, true);
  bindInput("csvHasHeader", "change", (el) => (state.batch.csvHasHeader = el.checked), true);
  bindInput("csvLine1Col", "change", (el) => (state.batch.csvLine1Col = el.value), true);
  bindInput("csvLine2Col", "change", (el) => (state.batch.csvLine2Col = el.value), true);
  bindInput("csvLine1Prefix", "input", (el) => (state.batch.csvLine1Prefix = el.value), true);
  bindInput("csvLine2Prefix", "input", (el) => (state.batch.csvLine2Prefix = el.value), true);
  bindInput("csvReverseOtherEnd", "change", (el) => (state.batch.csvReverseOtherEnd = el.checked), true);
  bindInput("csvPairOrder", "change", (el) => (state.batch.csvPairOrder = el.value), true);
  bindInput("csvFillStripCells", "change", (el) => (state.batch.csvFillStripCells = el.checked), true);
  bindInput("csvStripCol", "change", (el) => (state.batch.csvStripColumn = el.value));
  bindInput("csvStripSubCol", "change", (el) => (state.batch.csvStripSubColumn = el.value));

  $("csvSwapLinesBtn").addEventListener("click", () => {
    const tmpCol = state.batch.csvLine1Col;
    state.batch.csvLine1Col = state.batch.csvLine2Col;
    state.batch.csvLine2Col = tmpCol;
    syncControlsFromState();
    pushUndoSnapshot();
    renderAll();
  });

  $("excelSheetSelect").addEventListener("change", (e) => {
    const idx = Number(e.target.value) || 0;
    const sheet = importedWorkbook.sheets[idx];
    if (!sheet) return;
    importedWorkbook.activeSheetIndex = idx;
    state.batch.csvText = sheet.csv;
    activeBatchIndex = 0;
    syncControlsFromState();
    pushUndoSnapshot();
    renderAll();
    showAlert(`Switched to worksheet "${sheet.name}" (${sheet.rowCount} rows).`, "info");
  });

  $("csvClearBtn").addEventListener("click", () => {
    state.batch.csvText = "";
    state.batch.csvLine1Col = "";
    state.batch.csvLine2Col = "";
    state.batch.csvLine1Prefix = "";
    state.batch.csvLine2Prefix = "";
    state.batch.csvReverseOtherEnd = false;
    state.batch.csvStripColumn = "";
    state.batch.csvStripSubColumn = "";
    state.itemOverrides = {};
    selectedBatchIndices = null;
    queueSearchQuery = "";
    $("queueSearchInput").value = "";
    $("queueRangeInput").value = "";
    importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
    activeBatchIndex = 0;
    syncControlsFromState();
    pushUndoSnapshot();
    renderAll();
    showAlert("Cleared spreadsheet input and column mappings.", "info");
  });

  $("csvFileInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const isBinarySheet = /\.(xlsx|xls|xlsm|xlsb|ods)$/i.test(lowerName);

    try {
      if (isBinarySheet) {
        showAlert(`Importing "${file.name}"…`, "info");
        const data = await parseBinarySpreadsheet(file);
        importedWorkbook = {
          filename: file.name,
          sheets: data.sheets || [],
          activeSheetIndex: 0,
        };
        const firstSheet = importedWorkbook.sheets[0];
        state.batch.csvText = firstSheet?.csv || "";
        state.batch.mode = "csv";
        activeBatchIndex = 0;
        syncControlsFromState();
        pushUndoSnapshot();
        renderAll();
        showAlert(
          `Imported "${file.name}" (${importedWorkbook.sheets.length} sheet${importedWorkbook.sheets.length === 1 ? "" : "s"}, ${firstSheet?.rowCount || 0} rows). Choose Line 1 & Line 2 columns below.`,
          "success"
        );
      } else {
        importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
        state.batch.csvText = await file.text();
        state.batch.mode = "csv";
        activeBatchIndex = 0;
        syncControlsFromState();
        pushUndoSnapshot();
        renderAll();
        showAlert(`Imported "${file.name}".`, "success");
      }
    } catch (err) {
      showAlert(`Spreadsheet import error: ${err?.message || err}`, "error");
    } finally {
      e.target.value = "";
    }
  });

  $("csvSampleBtn").addEventListener("click", () => {
    importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
    state.batch.csvText = [
      "Cable,From,To,VLAN",
      "CBL-01,SW1-P01,AP-LOBBY,10",
      "CBL-02,SW1-P02,AP-CONF,10",
      "CBL-03,SW1-P03,CAM-NORTH,30",
      "CBL-04,SW1-P04,CAM-SOUTH,30",
      "CBL-05,SW1-P05,POS-FRONT,20",
      "CBL-06,SW1-P06,UPS-MGMT,99",
    ].join("\n");
    state.batch.csvHasHeader = true;
    state.batch.csvLine1Col = "From";
    state.batch.csvLine2Col = "To";
    state.batch.csvReverseOtherEnd = true;
    syncControlsFromState();
    pushUndoSnapshot();
    renderAll();
  });

  // Print options
  bindInput("printCopies", "input", (el) => (state.print.copies = Number(el.value) || 1));
  bindInput("printCutOption", "change", (el) => (state.print.cutOption = el.value));
  bindInput("printCollate", "change", (el) => (state.print.collate = el.checked));
  bindInput("lowTapeStopToggle", "change", (el) => (state.print.lowTapeStop = el.checked), true);
  bindInput(
    "lowTapeMinLabels",
    "input",
    (el) => (state.print.lowTapeMinLabels = Math.max(1, Math.min(50, Number(el.value) || 4))),
    false
  );
  bindInput("printXOffset", "input", (el) => {
    state.print.xOffset = Number(el.value) || 0;
    state.print.userSetOffset = true;
  });
  bindInput("printYOffset", "input", (el) => {
    state.print.yOffset = Number(el.value) || 0;
    state.print.userSetOffset = true;
  });

  const nudgeOffset = (axis, delta) => {
    const cur = Number(state.print[axis]) || 0;
    const next = Math.max(-0.5, Math.min(0.5, Number((cur + delta).toFixed(2))));
    state.print[axis] = next;
    state.print.userSetOffset = true;
    syncControlsFromState();
    pushUndoSnapshot();
    showAlert(
      `Print offset set to X: ${state.print.xOffset.toFixed(2)}", Y: ${state.print.yOffset.toFixed(2)}"`,
      "info"
    );
  };
  $("nudgeXNegBtn").addEventListener("click", () => nudgeOffset("xOffset", -0.06));
  $("nudgeXPosBtn").addEventListener("click", () => nudgeOffset("xOffset", 0.06));
  $("nudgeUpBtn").addEventListener("click", () => nudgeOffset("yOffset", -0.06));
  $("nudgeDownBtn").addEventListener("click", () => nudgeOffset("yOffset", 0.06));
  $("resetOffsetBtn").addEventListener("click", () => {
    const activeSup = getActiveSupply();
    state.print.xOffset = activeSup.defaultXOffset || 0;
    state.print.yOffset = 0;
    state.print.userSetOffset = false;
    syncControlsFromState();
    pushUndoSnapshot();
    showAlert(
      `Reset print offset to cartridge default (X: ${state.print.xOffset.toFixed(2)}", Y: 0.00").`,
      "info"
    );
  });

  // Save template modal
  const tplModal = $("saveTemplateModal");
  $("saveTemplateBtn").addEventListener("click", () => {
    $("templateNameInput").value = "";
    tplModal.showModal();
    $("templateNameInput").focus();
  });
  $("cancelTemplateBtn").addEventListener("click", () => tplModal.close());
  $("saveTemplateForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("templateNameInput").value.trim();
    if (!name) return;
    try {
      templates = await saveTemplateRecord({
        name,
        mode: state.mode,
        state: deepClone(state),
      });
      renderTemplates();
      showAlert(`Saved template "${name}".`, "success");
      tplModal.close();
    } catch (err) {
      showAlert(`Could not save template: ${err?.message || err}`, "error");
    }
  });

  // Help modal
  const helpModal = $("helpModal");
  $("helpBtn").addEventListener("click", () => helpModal.showModal());
  $("closeHelpBtn").addEventListener("click", () => helpModal.close());

  // Global keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if (e.key === "Escape" && (isPrinting || printerSnapshot.printing)) {
      e.preventDefault();
      handleStopPrint();
    } else if (e.ctrlKey && e.key.toLowerCase() === "p") {
      e.preventDefault();
      handlePrint();
    } else if (e.ctrlKey && e.key.toLowerCase() === "e") {
      e.preventDefault();
      exportCurrentPng();
    } else if (e.ctrlKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      $("saveTemplateBtn").click();
    } else if (e.ctrlKey && !inInput && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (e.altKey && ["1", "2", "3", "4", "5"].includes(e.key)) {
      e.preventDefault();
      const modes = ["text", "wire-wrap", "flag", "patch-panel", "terminal-block"];
      state.mode = modes[Number(e.key) - 1];
      activeBatchIndex = 0;
      syncControlsFromState();
      pushUndoSnapshot();
      renderAll();
    } else if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      $("prevItemBtn").click();
    } else if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      $("nextItemBtn").click();
    } else if (!inInput && e.key === "?") {
      e.preventDefault();
      if (helpModal.open) helpModal.close();
      else helpModal.showModal();
    }
  });

  window.addEventListener("resize", () => {
    if (state.zoom === "fit") renderAll();
  });
}

// Boot
if (isStaticHost()) {
  const homeLink = $("hostedHomeLink");
  if (homeLink) homeLink.hidden = false;
}
startThemeSync();
populateSelectOptions();
bindEvents();
syncControlsFromState();
updateUndoButtons();
renderPrinterStatus();
renderAll();
loadTemplates();

// Automatically retry connecting to a previously paired M211 when the app opens.
if (bridge.hasPreviousPrinter()) {
  bridge.tryStartupReconnect();
}
