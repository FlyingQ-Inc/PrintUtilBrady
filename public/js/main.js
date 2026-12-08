import { M211Bridge } from "./brady-bridge.js";
import {
  M21_SUPPLY_PRESETS,
  WIRE_GAUGE_PRESETS,
  resolvePresetSupply,
  resolveLiveCartridge,
  makeSupplyKey,
  describeSupplyKind,
  suppliesDifferMaterially,
  evaluateSupplyCompatibility,
  findPresetBySupplyName,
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
import {
  BARCODE_SYMBOLOGIES,
  normalizeWidthScale,
  renderLabelToCanvas,
  renderItemToPrintImage,
  setRendererLogoImage,
} from "./label-renderer.js";
import { LABEL_SYMBOLS } from "./symbols.js";
import { parseBwsBuffer, parseBradyPartInfoXml, bwsLabelsToCsv } from "./bws-parser.js";
import {
  getSavedOneDriveClientId,
  saveOneDriveClientId,
  pickFileFromOneDriveCloud,
  pickLocalOrSyncedFile,
  saveProjectToFile,
} from "./onedrive.js";
import { setThemeSyncMode } from "./theme-sync.js";
import {
  isStaticHost,
  fetchTemplates,
  saveTemplateRecord,
  deleteTemplateRecord,
  parseBinarySpreadsheet,
  loadBrowserBwipJs,
} from "./runtime.js";

const STATE_STORAGE_KEY = "printutilbrady_state_v1";
const LEGACY_STATE_STORAGE_KEY = "m211_labels_state_v2";
const VALID_MODES = [
  "text",
  "wire-wrap",
  "flag",
  "barcode",
  "patch-panel",
  "terminal-block",
  "breaker-box",
  "sleeve",
  "pipe-marker",
  "safety",
];
const BASE_CSS_PPI = 192;
const ZOOM_STOPS = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0];

function createDefaultState() {
  return {
    unit: "in",
    themeMode: "earth",
    mode: "text",
    supplyPresetId: "M21-750-595-WT",
    customDesignSupply: null,
    selfLamZone: "auto",
    zoomMode: "fit",
    zoomLevel: 1.0,
    thermalPreview: false,
    layoutFit: "scale-each",
    lineBalance: "auto",
    widthScale: 1.0,
    itemOverrides: {},
    media: {
      logoDataUrl: "",
      logoThreshold: 165,
    },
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
      symbolId: "none",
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
    barcode: {
      symbology: "code128",
      value: "ASSET-00{seq}",
      labelText: "CORE TELECOM\n{iso-date}",
      lengthIn: 2.25,
      textPosition: "side",
      density: 2,
      border: "none",
      showHumanText: true,
      ecLevel: "M",
      fontFamily: "sans",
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
    breakerBox: {
      count: 6,
      pitchMm: 25.4,
      numberMode: "odd",
      orientation: "horizontal",
      separators: "lines",
      labelSource: "auto",
      prefix: "CKT ",
      startNumber: 1,
      step: 2,
      padWidth: 0,
      subLabelTemplate: "20A",
      customLabels: "RECTIFIER 1, RECTIFIER 2, INVERTER, HVAC, LIGHTS, SPARE",
      outerBorder: true,
      continueAcrossBatch: true,
      fontFamily: "sans",
      bold: true,
    },
    sleeve: {
      text: "DC-48V-{seq}",
      lengthIn: 1.5,
      fontFamily: "mono",
      bold: true,
      repeatTwo: false,
    },
    pipeMarker: {
      text: "FIBER CONDUIT",
      subText: "MAIN FEED - {iso-date}",
      arrowDir: "right",
      lengthIn: 3.0,
      inverted: false,
      border: "solid",
      fontFamily: "sans",
    },
    safety: {
      header: "WARNING",
      message: "-48 VDC POWER\nLOCKOUT BEFORE SERVICE",
      symbolId: "high-voltage",
      lengthIn: 2.75,
      fontFamily: "sans",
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
      offsetsBySupply: {
        "M21-750-427": { xOffset: -0.12, yOffset: 0, userSet: false },
        "M21-1000-427": { xOffset: -0.58, yOffset: 0, userSet: false },
        "M21-1250-427": { xOffset: -0.81, yOffset: 0, userSet: false },
        "M21-1500-427": { xOffset: -0.85, yOffset: 0, userSet: false },
      },
    },
  };
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function clampZoom(z) {
  const n = Number(z);
  if (!Number.isFinite(n)) return 1.0;
  return Math.max(0.25, Math.min(4.0, Number(n.toFixed(2))));
}

function normalizeState(saved) {
  const defaults = createDefaultState();
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    return defaults;
  }
  const s = saved;

  // Migrate legacy zoom ("fit" | 2 | 3) -> zoomMode + zoomLevel
  let zoomMode = s.zoomMode === "manual" ? "manual" : "fit";
  let zoomLevel = clampZoom(s.zoomLevel ?? 1.0);
  if (!s.zoomMode && s.zoom !== undefined) {
    if (s.zoom === "fit") {
      zoomMode = "fit";
      zoomLevel = 1.0;
    } else if (Number.isFinite(Number(s.zoom))) {
      zoomMode = "manual";
      zoomLevel = clampZoom(Number(s.zoom));
    }
  }

  const mergedPrint = {
    ...defaults.print,
    ...(s.print && typeof s.print === "object" ? s.print : {}),
  };
  mergedPrint.offsetsBySupply = {
    ...defaults.print.offsetsBySupply,
    ...(s.print?.offsetsBySupply && typeof s.print.offsetsBySupply === "object"
      ? deepClone(s.print.offsetsBySupply)
      : {}),
  };

  return {
    ...defaults,
    unit: s.unit === "mm" ? "mm" : "in",
    themeMode: s.themeMode === "omarchy" ? "omarchy" : "earth",
    mode: VALID_MODES.includes(s.mode) ? s.mode : defaults.mode,
    supplyPresetId: typeof s.supplyPresetId === "string" ? s.supplyPresetId : defaults.supplyPresetId,
    customDesignSupply:
      s.customDesignSupply && typeof s.customDesignSupply === "object"
        ? deepClone(s.customDesignSupply)
        : null,
    selfLamZone: ["auto", "top", "bottom", "full"].includes(s.selfLamZone)
      ? s.selfLamZone
      : defaults.selfLamZone,
    zoomMode,
    zoomLevel,
    thermalPreview: Boolean(s.thermalPreview),
    layoutFit: ["scale-each", "smart-fill", "uniform"].includes(s.layoutFit)
      ? s.layoutFit
      : defaults.layoutFit,
    lineBalance: ["auto", "top-heavy", "equal", "bottom-heavy"].includes(s.lineBalance)
      ? s.lineBalance
      : defaults.lineBalance,
    widthScale: normalizeWidthScale(s.widthScale),
    itemOverrides:
      s.itemOverrides && typeof s.itemOverrides === "object" && !Array.isArray(s.itemOverrides)
        ? Object.fromEntries(
            Object.entries(deepClone(s.itemOverrides)).map(([k, v]) => [
              k,
              v && typeof v === "object"
                ? {
                    ...v,
                    ...(v.widthScale !== undefined
                      ? { widthScale: normalizeWidthScale(v.widthScale) }
                      : {}),
                  }
                : v,
            ])
          )
        : {},
    media: { ...defaults.media, ...(s.media && typeof s.media === "object" ? s.media : {}) },
    text: { ...defaults.text, ...(s.text && typeof s.text === "object" ? s.text : {}) },
    wireWrap: { ...defaults.wireWrap, ...(s.wireWrap && typeof s.wireWrap === "object" ? s.wireWrap : {}) },
    flag: { ...defaults.flag, ...(s.flag && typeof s.flag === "object" ? s.flag : {}) },
    barcode: { ...defaults.barcode, ...(s.barcode && typeof s.barcode === "object" ? s.barcode : {}) },
    patchPanel: { ...defaults.patchPanel, ...(s.patchPanel && typeof s.patchPanel === "object" ? s.patchPanel : {}) },
    terminalBlock: { ...defaults.terminalBlock, ...(s.terminalBlock && typeof s.terminalBlock === "object" ? s.terminalBlock : {}) },
    breakerBox: { ...defaults.breakerBox, ...(s.breakerBox && typeof s.breakerBox === "object" ? s.breakerBox : {}) },
    sleeve: { ...defaults.sleeve, ...(s.sleeve && typeof s.sleeve === "object" ? s.sleeve : {}) },
    pipeMarker: { ...defaults.pipeMarker, ...(s.pipeMarker && typeof s.pipeMarker === "object" ? s.pipeMarker : {}) },
    safety: { ...defaults.safety, ...(s.safety && typeof s.safety === "object" ? s.safety : {}) },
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
    print: mergedPrint,
  };
}

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (raw) return { state: normalizeState(JSON.parse(raw)), hadSavedState: true };
    const legacy = localStorage.getItem(LEGACY_STATE_STORAGE_KEY);
    if (legacy) {
      const migrated = normalizeState(JSON.parse(legacy));
      localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(migrated));
      return { state: migrated, hadSavedState: true };
    }
    return { state: createDefaultState(), hadSavedState: false };
  } catch {
    return { state: createDefaultState(), hadSavedState: false };
  }
}

const bootLoaded = loadSavedState();
const state = bootLoaded.state;
let userModifiedDesign = bootLoaded.hadSavedState;
let activeBatchIndex = 0;
let batchItems = [];
let batchMeta = { truncated: false, totalRequested: 1, emptyCsv: false };
let lastGeometryWarning = "";
let lastReadabilityWarning = "";
let lastRenderedLabelLengthIn = 2.0;
let lastRenderMetrics = null;
let isPrinting = false;
let cancelBeforeSend = false;
let templates = [];
let printerSnapshot = { connected: false, cartridgeState: "disconnected" };
let importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
let selectedBatchIndices = null;
let queueSearchQuery = "";
let queueExpanded = false;
let lastBatchKey = "";

// Cartridge mismatch / swap & override state
let cartridgeMismatch = false;
let pendingSwapSupply = null;
let pendingSwapSource = "M211";
let lastPromptedSwapKey = "";
let hasConnectedOnceInSession = false;
let pendingOverrideAction = null;
let pendingOverrideContext = null;
let lastLowTapePaused = false;
let zoomRerenderTimer = null;
let bwsThumbObjectUrl = "";
let logoLoadToken = 0;
let logoDecodePromise = Promise.resolve();
// Tracks exact remaining physical print steps across low-tape pair overrides
// (supports copies > 1, collated & uncollated, without ever reprinting finished steps).
let pendingStepQueue = null;

const undoStack = [];
const redoStack = [];
let lastSnapshotStr = JSON.stringify(state);

const $ = (id) => document.getElementById(id);

function getRequestedLengthForMode() {
  if (state.mode === "wire-wrap") return state.wireWrap.lengthIn;
  if (state.mode === "barcode") return state.barcode.lengthIn;
  if (state.mode === "sleeve") return state.sleeve.lengthIn;
  if (state.mode === "pipe-marker") return state.pipeMarker.lengthIn;
  if (state.mode === "safety") return state.safety.lengthIn;
  return state.text.lengthIn;
}

/**
 * Returns the cartridge the current label design targets (never silently overwritten by live swaps).
 */
function getDesignSupply() {
  const custom = state.supplyPresetId === "__custom__" ? state.customDesignSupply : null;
  return resolvePresetSupply(state.supplyPresetId, getRequestedLengthForMode(), custom);
}

/**
 * Returns the physical cartridge currently loaded in the connected M211, or null.
 */
function getPhysicalSupply() {
  if (!printerSnapshot.connected || !printerSnapshot.cartridgeDetected) return null;
  return resolveLiveCartridge(printerSnapshot, getRequestedLengthForMode());
}

function getActiveSupply() {
  return getDesignSupply();
}

function loadOffsetsForSupply(supply) {
  if (!supply) return;
  const key = supply.id || supply.name;
  const saved = state.print.offsetsBySupply?.[key];
  if (saved && saved.userSet) {
    state.print.xOffset = Number(saved.xOffset) || 0;
    state.print.yOffset = Number(saved.yOffset) || 0;
    state.print.userSetOffset = true;
  } else {
    state.print.xOffset = Number(supply.defaultXOffset) || 0;
    state.print.yOffset = 0;
    state.print.userSetOffset = false;
  }
}

function saveOffsetsForSupply(supply) {
  if (!supply) return;
  const key = supply.id || supply.name;
  state.print.offsetsBySupply = state.print.offsetsBySupply || {};
  state.print.offsetsBySupply[key] = {
    xOffset: Number(state.print.xOffset) || 0,
    yOffset: Number(state.print.yOffset) || 0,
    userSet: Boolean(state.print.userSetOffset),
  };
}

function refreshMismatchState() {
  const design = getDesignSupply();
  const physical = getPhysicalSupply();
  const prevMismatch = cartridgeMismatch;
  const isReady = printerSnapshot.connected && printerSnapshot.cartridgeState === "ready";
  cartridgeMismatch = Boolean(
    isReady &&
      physical &&
      suppliesDifferMaterially(design, physical)
  );
  if (prevMismatch && !cartridgeMismatch && isReady && physical) {
    lastPromptedSwapKey = "";
    showAlert(`Original cartridge ${physical.name} restored - design and printer match.`, "success");
  }
  return { design, physical };
}

/**
 * Applies a newly detected physical (or .BWS) cartridge to the current design cleanly
 * with full 1-click Undo support, preserving live measured geometry whenever it differs from presets.
 */
function adaptDesignToSupply(targetSupply, { silent = false, sourceLabel = "M211" } = {}) {
  if (!targetSupply) return;
  const previous = getDesignSupply();
  const compat = evaluateSupplyCompatibility(state, targetSupply, previous);

  saveOffsetsForSupply(previous);

  const matched = findPresetBySupplyName(targetSupply.name);
  const matchedResolved = matched ? resolvePresetSupply(matched.id, getRequestedLengthForMode()) : null;
  const presetMatchesMeasurements = Boolean(
    matchedResolved && !suppliesDifferMaterially(matchedResolved, targetSupply)
  );

  if (presetMatchesMeasurements) {
    state.supplyPresetId = matched.id;
    state.customDesignSupply = null;
  } else {
    state.supplyPresetId = "__custom__";
    state.customDesignSupply = {
      ...targetSupply,
      source: targetSupply.source || "printer",
    };
  }

  if (Boolean(previous.isSelfLam) !== Boolean(targetSupply.isSelfLam)) {
    state.selfLamZone = "auto";
  }

  loadOffsetsForSupply(targetSupply);

  if (targetSupply.isDieCut) {
    if (
      state.mode === "patch-panel" ||
      state.mode === "terminal-block" ||
      state.mode === "breaker-box"
    ) {
      state.mode = compat.recommendedMode || "text";
    } else if (state.mode === "flag") {
      const gapIn = mmToIn(Number(state.flag.wrapGapMm) || 8);
      const maxWing = Math.max(0.4, (targetSupply.labelLengthIn - gapIn) / 2);
      if (state.flag.wingLengthIn > maxWing) {
        state.flag.wingLengthIn = Number(maxWing.toFixed(2));
      }
    }
  }

  cartridgeMismatch = false;
  pendingSwapSupply = null;
  lastPromptedSwapKey = "";
  pendingStepQueue = null;
  populateSupplySelect();
  syncControlsFromState();
  pushUndoSnapshot();
  renderPrinterStatus();
  renderAll();

  if (!silent) {
    showAlert(
      `Adapted design to ${targetSupply.name} (${targetSupply.tapeHeightIn.toFixed(2)}" ${describeSupplyKind(targetSupply)}) from ${sourceLabel}. Press Ctrl+Z to undo.`,
      "success"
    );
  }
}

function invalidateStalePrinterDialogs() {
  const swapModal = $("cartridgeSwapModal");
  if (swapModal?.open && pendingSwapSource === "M211") {
    const live = getPhysicalSupply();
    const stillValid =
      printerSnapshot.connected &&
      printerSnapshot.cartridgeState === "ready" &&
      live &&
      pendingSwapSupply &&
      makeSupplyKey(live) === makeSupplyKey(pendingSwapSupply) &&
      suppliesDifferMaterially(getDesignSupply(), live);
    if (!stillValid) {
      swapModal.close();
      pendingSwapSupply = null;
    }
  }
  const overrideModal = $("printOverrideModal");
  if (overrideModal?.open && pendingOverrideContext) {
    const snap = printerSnapshot;
    const changed =
      snap.supplyKey !== pendingOverrideContext.supplyKey ||
      snap.cartridgeState !== pendingOverrideContext.cartridgeState ||
      snap.connected !== pendingOverrideContext.connected;
    if (changed) {
      overrideModal.close();
      pendingOverrideAction = null;
      pendingOverrideContext = null;
    }
  }
}

function openCartridgeSwapModal(targetSupply, contextLabel = "M211") {
  const modal = $("cartridgeSwapModal");
  if (!modal || !targetSupply) return;
  const design = getDesignSupply();
  const compat = evaluateSupplyCompatibility(state, targetSupply, design);
  pendingSwapSupply = targetSupply;
  pendingSwapSource = contextLabel;

  $("cartridgeSwapTitle").textContent =
    contextLabel === "BWS" ? "Imported File Cartridge Differs" : "New Cartridge Detected";
  $("cartridgeSwapSubtitle").textContent =
    contextLabel === "BWS"
      ? "The imported Brady file targets a different cartridge than your current design. Adapt your workspace to it or cancel to keep your current cartridge?"
      : "The cartridge loaded in your Brady M211 differs from your current label design. Would you like to adapt your layout to the new cartridge?";

  $("swapPrevName").textContent = design.name;
  $("swapPrevMeta").textContent = `${design.tapeHeightIn.toFixed(2)}" · ${describeSupplyKind(design)}${design.isDieCut ? ` (${design.labelLengthIn.toFixed(2)}" fixed)` : ""}`;
  $("swapNextName").textContent = targetSupply.name;
  $("swapNextMeta").textContent = `${targetSupply.tapeHeightIn.toFixed(2)}" · ${describeSupplyKind(targetSupply)}${targetSupply.isDieCut ? ` (${targetSupply.labelLengthIn.toFixed(2)}" fixed)` : ""}`;

  const changesList = $("swapChangesList");
  changesList.innerHTML = "";
  const lines = compat.changes.length > 0
    ? compat.changes
    : [`Updates design target from ${design.name} to ${targetSupply.name}.`];
  for (const ch of lines) {
    const li = document.createElement("li");
    li.textContent = ch;
    changesList.appendChild(li);
  }

  const warnBox = $("swapWarningsBox");
  warnBox.innerHTML = "";
  if (compat.warnings.length > 0) {
    for (const w of compat.warnings) {
      const p = document.createElement("div");
      p.textContent = `⚠ ${w}`;
      warnBox.appendChild(p);
    }
    warnBox.hidden = false;
  } else {
    warnBox.hidden = true;
  }

  if (!modal.open) modal.showModal();
}

function handleLiveCartridgeCheck(changedProps = []) {
  const { design, physical } = refreshMismatchState();
  if (!printerSnapshot.connected || printerSnapshot.cartridgeState !== "ready" || !physical) {
    return;
  }
  const physKey = makeSupplyKey(physical);
  const designKey = makeSupplyKey(design);

  if (physKey === designKey) {
    hasConnectedOnceInSession = true;
    // Ensure non-customized offsets pick up live SDK OffsetX compensation (e.g. -0.81" on M21-1500-427).
    if (!state.print.userSetOffset && physical.defaultXOffset && Number(state.print.xOffset) !== Number(physical.defaultXOffset)) {
      state.print.xOffset = Number(physical.defaultXOffset);
      saveOffsetsForSupply(physical);
      syncControlsFromState();
      persistState();
    }
    return;
  }

  const isFirstQuietBoot = !hasConnectedOnceInSession && !userModifiedDesign;
  hasConnectedOnceInSession = true;

  if (isFirstQuietBoot) {
    adaptDesignToSupply(physical, { silent: false, sourceLabel: "M211" });
    return;
  }

  // Prompt user whenever a distinct cartridge is swapped in (or initial connect disagrees with edited design)
  if (physKey !== lastPromptedSwapKey) {
    lastPromptedSwapKey = physKey;
    openCartridgeSwapModal(physical, "M211");
  }
}

const bridge = new M211Bridge((snapshot, changedProps) => {
  printerSnapshot = snapshot;
  invalidateStalePrinterDialogs();
  handleLiveCartridgeCheck(changedProps || []);
  renderPrinterStatus();
  renderAll();
});

function showAlert(message, level = "info", options = {}) {
  const strip = $("alertStrip");
  if (!message) {
    strip.hidden = true;
    $("alertReconnectBtn").hidden = true;
    $("alertAdaptBtn").hidden = true;
    $("alertOverridePrintBtn").hidden = true;
    $("alertPrintPairBtn").hidden = true;
    return;
  }
  strip.dataset.level = level;
  $("alertText").textContent = message;
  $("alertReconnectBtn").hidden = !options.showReconnect;
  $("alertAdaptBtn").hidden = !options.showAdapt;
  $("alertOverridePrintBtn").hidden = !options.showOverridePrint;
  $("alertPrintPairBtn").hidden = !options.showPrintPair;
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
  userModifiedDesign = true;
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

function hydrateLogoImage() {
  const src = state.media?.logoDataUrl || "";
  const token = ++logoLoadToken;
  if (!src) {
    setRendererLogoImage("", null);
    logoDecodePromise = Promise.resolve();
    return logoDecodePromise;
  }
  logoDecodePromise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (token !== logoLoadToken) {
        resolve(false);
        return;
      }
      setRendererLogoImage(src, img);
      renderAll();
      resolve(true);
    };
    img.onerror = () => {
      if (token === logoLoadToken) {
        setRendererLogoImage("", null);
      }
      resolve(false);
    };
    img.src = src;
  });
  return logoDecodePromise;
}

function applySerializedState(jsonStr) {
  const parsed = normalizeState(JSON.parse(jsonStr));
  Object.assign(state, parsed);
  if (importedWorkbook.sheets.length > 0) {
    const matchIdx = importedWorkbook.sheets.findIndex((s) => s.csv === state.batch.csvText);
    if (matchIdx >= 0) {
      importedWorkbook.activeSheetIndex = matchIdx;
    } else {
      importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
    }
  }
  lastSnapshotStr = JSON.stringify(state);
  setThemeSyncMode(state.themeMode);
  hydrateLogoImage();
  populateSupplySelect();
  refreshMismatchState();
  syncControlsFromState();
  renderPrinterStatus();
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

function populateSupplySelect() {
  const supplySel = $("supplyPresetSelect");
  supplySel.innerHTML = "";
  if (state.customDesignSupply) {
    const opt = document.createElement("option");
    opt.value = "__custom__";
    opt.textContent = `${state.customDesignSupply.name} - ${Number(state.customDesignSupply.tapeHeightIn).toFixed(2)}" ${describeSupplyKind(state.customDesignSupply)} (Imported/Live)`;
    supplySel.appendChild(opt);
  }
  for (const preset of M21_SUPPLY_PRESETS) {
    const opt = document.createElement("option");
    opt.value = preset.id;
    opt.textContent = `${preset.name} - ${preset.label}`;
    supplySel.appendChild(opt);
  }
  supplySel.value = state.supplyPresetId;
}

function populateSelectOptions() {
  populateSupplySelect();

  const gaugeSel = $("wrapGaugePreset");
  gaugeSel.innerHTML = "";
  for (const g of WIRE_GAUGE_PRESETS) {
    const opt = document.createElement("option");
    opt.value = g.id;
    opt.textContent = g.label;
    gaugeSel.appendChild(opt);
  }

  const bcSel = $("barcodeSymbology");
  bcSel.innerHTML = "";
  for (const s of BARCODE_SYMBOLOGIES) {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.label;
    bcSel.appendChild(opt);
  }

  for (const selId of ["textSymbolSelect", "safetySymbolSelect"]) {
    const sel = $(selId);
    sel.innerHTML = "";
    for (const sym of LABEL_SYMBOLS) {
      const opt = document.createElement("option");
      opt.value = sym.id;
      opt.textContent = sym.id === "none" ? "None" : `${sym.label} (${sym.category})`;
      sel.appendChild(opt);
    }
  }
}

function syncUnitLabels() {
  const u = state.unit;
  document.querySelectorAll(".unit-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.unit === u);
  });
  $("textLengthLabel").textContent = `Label Length (${u})`;
  $("wrapLengthLabel").textContent = `Manual Wrap Length (${u})`;
  $("flagWingLabel").textContent = `Wing Length (${u})`;
  $("barcodeLengthLabel").textContent = `Label Length (${u})`;
  $("sleeveLengthLabel").textContent = `Sleeve Length (${u})`;
  $("pipeLengthLabel").textContent = `Marker Length (${u})`;
  $("safetyLengthLabel").textContent = `Label Length (${u})`;

  const fmt = (inches) => (u === "mm" ? inToMm(inches).toFixed(1) : Number(inches).toFixed(2));
  $("textLength").value = fmt(state.text.lengthIn);
  $("wrapLength").value = fmt(state.wireWrap.lengthIn);
  $("flagWingLength").value = fmt(state.flag.wingLengthIn);
  $("barcodeLength").value = fmt(state.barcode.lengthIn);
  $("sleeveLength").value = fmt(state.sleeve.lengthIn);
  $("pipeLength").value = fmt(state.pipeMarker.lengthIn);
  $("safetyLength").value = fmt(state.safety.lengthIn);
}

/**
 * Keeps the prominent center-stage text/content editor synchronized with whichever
 * of the 10 Label Guide modes is currently active.
 */
function syncStageEditorFromState() {
  const primary = $("stagePrimaryInput");
  const secondaryWrap = $("stageSecondaryWrap");
  const secondary = $("stageSecondaryInput");
  const secondaryLabel = $("stageSecondaryLabel");
  const titleEl = $("stageEditorTitle");
  const statsEl = $("stageEditorStats");

  const mode = state.mode;
  let val1 = "";
  let val2 = "";
  let showSecond = false;
  let title = "Label Text";
  let placeholder1 = "Type your label text here… (press Enter for Line 2)";
  let placeholder2 = "";
  let secLabel = "Secondary";

  if (mode === "text") {
    title = "Label Text";
    val1 = state.text.content;
    placeholder1 = "Type label text… (Enter for Line 2 · supports {seq}, {date}, {{Column}})";
  } else if (mode === "wire-wrap") {
    title = "Wire & Cable Wrap ID";
    val1 = state.wireWrap.text;
    placeholder1 = "SW1-P{seq} (Enter for Line 2 / Far End)";
  } else if (mode === "flag") {
    title = state.flag.mirror ? "Cable Flag Text (Mirrored Both Sides)" : "Cable Flag Faces (A & B)";
    val1 = state.flag.faceA;
    val2 = state.flag.faceB;
    showSecond = !state.flag.mirror;
    placeholder1 = "Face A (Left Wing) — e.g. FROM: SW1-G0/{seq}";
    secLabel = "Face B (Right Wing)";
    placeholder2 = "TO: AP-FL2-{seq}";
  } else if (mode === "barcode") {
    title = "Barcode / QR Value & Caption";
    val1 = state.barcode.value;
    val2 = state.barcode.labelText;
    showSecond = true;
    placeholder1 = "Encoded barcode/QR data (e.g. ASSET-00{seq})";
    secLabel = "Human Caption (optional)";
    placeholder2 = "Side or bottom caption text…";
  } else if (mode === "patch-panel") {
    const isCustom = state.patchPanel.labelSource === "custom";
    title = isCustom ? "Patch Panel Custom Port List" : "Patch Panel Port Prefix";
    val1 = isCustom ? state.patchPanel.customLabels : state.patchPanel.prefix;
    val2 = state.patchPanel.subLabelTemplate;
    showSecond = !isCustom;
    placeholder1 = isCustom
      ? "Comma or newline separated ports: P01, P02, P03, P04…"
      : "Port prefix (e.g. 1A-)";
    secLabel = "Sub-Line (optional)";
    placeholder2 = "VLAN 20";
  } else if (mode === "terminal-block") {
    const isCustom = state.terminalBlock.labelSource === "custom";
    title = isCustom ? "Terminal Block Custom List" : "Terminal Block Prefix";
    val1 = isCustom ? state.terminalBlock.customLabels : state.terminalBlock.prefix;
    placeholder1 = isCustom
      ? "Comma or newline separated: L1, L2, L3, N, PE, +24V…"
      : "Terminal prefix (e.g. T)";
  } else if (mode === "breaker-box") {
    const isCustom = state.breakerBox.labelSource === "custom";
    title = isCustom ? "Breaker Box Custom Circuit List" : "Breaker Box Circuit Prefix";
    val1 = isCustom ? state.breakerBox.customLabels : state.breakerBox.prefix;
    val2 = state.breakerBox.subLabelTemplate;
    showSecond = !isCustom;
    placeholder1 = isCustom
      ? "Comma or newline separated circuits: RECTIFIER 1, INVERTER, HVAC…"
      : "Circuit prefix (e.g. CKT )";
    secLabel = "Amperage / Sub-Line";
    placeholder2 = "20A";
  } else if (mode === "sleeve") {
    title = "Heat-Shrink Sleeve Wire ID";
    val1 = state.sleeve.text;
    placeholder1 = "DC-48V-{seq}";
  } else if (mode === "pipe-marker") {
    title = "Pipe / Conduit Marker Contents";
    val1 = state.pipeMarker.text;
    val2 = state.pipeMarker.subText;
    showSecond = true;
    placeholder1 = "Primary contents (e.g. FIBER CONDUIT / CHILLED WATER)";
    secLabel = "Sub-Line (Voltage / Pressure / Date)";
    placeholder2 = "MAIN FEED - {iso-date}";
  } else if (mode === "safety") {
    title = "Safety Sign Message & Header";
    val1 = state.safety.message;
    val2 = state.safety.header;
    showSecond = true;
    placeholder1 = "Main safety instructions (Enter for Line 2)";
    secLabel = "Signal Word (Header Bar)";
    placeholder2 = "WARNING / DANGER / CAUTION";
  }

  titleEl.textContent = title;
  if (primary.value !== val1) primary.value = val1;
  primary.placeholder = placeholder1;
  secondaryWrap.hidden = !showSecond;
  if (showSecond) {
    secondaryLabel.textContent = secLabel;
    if (secondary.value !== val2) secondary.value = val2;
    secondary.placeholder = placeholder2;
  }

  const lines = String(val1 || "").split("\n").length;
  statsEl.textContent = `${String(val1 || "").length} chars · ${lines} line${lines === 1 ? "" : "s"}`;
}

function applyStageEditorInput(which, value) {
  const mode = state.mode;
  if (which === "primary") {
    if (mode === "text") state.text.content = value;
    else if (mode === "wire-wrap") state.wireWrap.text = value;
    else if (mode === "flag") state.flag.faceA = value;
    else if (mode === "barcode") state.barcode.value = value;
    else if (mode === "patch-panel") {
      if (state.patchPanel.labelSource === "custom") state.patchPanel.customLabels = value;
      else {
        state.patchPanel.prefix = value;
        $("patchPrefix").value = value;
      }
    } else if (mode === "terminal-block") {
      if (state.terminalBlock.labelSource === "custom") state.terminalBlock.customLabels = value;
      else {
        state.terminalBlock.prefix = value;
        $("termPrefix").value = value;
      }
    } else if (mode === "breaker-box") {
      if (state.breakerBox.labelSource === "custom") state.breakerBox.customLabels = value;
      else {
        state.breakerBox.prefix = value;
        $("breakerPrefix").value = value;
      }
    } else if (mode === "sleeve") state.sleeve.text = value;
    else if (mode === "pipe-marker") state.pipeMarker.text = value;
    else if (mode === "safety") state.safety.message = value;
  } else {
    if (mode === "flag") state.flag.faceB = value;
    else if (mode === "barcode") state.barcode.labelText = value;
    else if (mode === "patch-panel") {
      state.patchPanel.subLabelTemplate = value;
      $("patchSubLabel").value = value;
    } else if (mode === "breaker-box") {
      state.breakerBox.subLabelTemplate = value;
      $("breakerSubLabel").value = value;
    } else if (mode === "pipe-marker") state.pipeMarker.subText = value;
    else if (mode === "safety") state.safety.header = value;
  }
  const lines = String($("stagePrimaryInput").value || "").split("\n").length;
  $("stageEditorStats").textContent = `${$("stagePrimaryInput").value.length} chars · ${lines} line${lines === 1 ? "" : "s"}`;
}

function syncControlsFromState() {
  document.querySelectorAll(".mode-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === state.mode);
  });
  document.querySelectorAll(".mode-panel").forEach((panel) => {
    panel.hidden = panel.dataset.modePanel !== state.mode;
  });

  const designSup = getDesignSupply();
  $("supplyPresetSelect").value = state.supplyPresetId;
  $("selfLamZoneSelect").value = state.selfLamZone || "auto";
  $("thermalPreviewToggle").checked = Boolean(state.thermalPreview);

  // Disable length controls cleanly when design targets a die-cut supply
  const isDieCut = Boolean(designSup.isDieCut);

  // Text
  $("textFont").value = state.text.fontFamily;
  $("textAlign").value = state.text.align;
  $("textBorder").value = state.text.border;
  $("textRotation").value = String(state.text.rotation);
  $("textBold").checked = state.text.bold;
  $("textItalic").checked = state.text.italic;
  $("textInverted").checked = state.text.inverted;
  $("textAutoFit").checked = state.text.autoFit;
  $("textAutoLength").checked = state.text.autoLength;
  $("textAutoLength").disabled = isDieCut;
  $("textFontPt").value = String(state.text.fontPt);
  $("textFontPt").disabled = state.text.autoFit;
  $("textLength").disabled = state.text.autoLength || isDieCut;
  $("textSymbolSelect").value = state.text.symbolId || "none";
  const hasLogo = Boolean(state.media?.logoDataUrl);
  $("clearLogoBtn").hidden = !hasLogo;
  $("logoThresholdField").hidden = !hasLogo;
  $("logoThreshold").value = String(state.media?.logoThreshold ?? 165);
  $("logoThresholdVal").textContent = String(state.media?.logoThreshold ?? 165);

  // Wire Wrap
  $("wrapGaugePreset").value = state.wireWrap.gaugePresetId;
  $("wrapCableOd").value = String(state.wireWrap.cableOdMm);
  $("wrapMultiplier").value = String(state.wireWrap.wrapMultiplier);
  $("wrapRepeatMode").value = state.wireWrap.repeatMode;
  $("wrapRepeatCount").value = String(state.wireWrap.repeatCount);
  $("wrapRepeatCount").disabled = state.wireWrap.repeatMode !== "fixed";
  $("wrapOrientation").value = state.wireWrap.orientation;
  $("wrapFont").value = state.wireWrap.fontFamily;
  $("wrapAutoLength").checked = state.wireWrap.autoLength;
  $("wrapAutoLength").disabled = isDieCut;
  $("wrapDividers").checked = state.wireWrap.showDividers;
  $("wrapManualLengthField").hidden = state.wireWrap.autoLength || isDieCut;

  // Flag
  $("flagType").value = state.flag.flagType;
  $("flagBorder").value = state.flag.border;
  $("flagMirror").checked = state.flag.mirror;
  $("flagFoldTicks").checked = state.flag.foldTicks;
  $("flagWrapGap").value = String(state.flag.wrapGapMm);

  // Barcode
  $("barcodeSymbology").value = state.barcode.symbology;
  $("barcodeTextPos").value = state.barcode.textPosition;
  $("barcodeDensity").value = String(state.barcode.density);
  $("barcodeBorder").value = state.barcode.border;
  $("barcodeShowHumanText").checked = state.barcode.showHumanText !== false;
  $("barcodeLength").disabled = isDieCut;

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
  $("patchOuterBorder").checked = state.patchPanel.outerBorder;
  $("patchContinueBatch").checked = state.patchPanel.continueAcrossBatch;
  $("patchAutoFields").hidden = state.patchPanel.labelSource === "custom";

  // Terminal Block
  $("termCount").value = String(state.terminalBlock.count);
  $("termPitchMm").value = String(state.terminalBlock.pitchMm);
  $("termOrientation").value = state.terminalBlock.orientation;
  $("termSeparators").value = state.terminalBlock.separators;
  $("termLabelSource").value = state.terminalBlock.labelSource;
  $("termPrefix").value = state.terminalBlock.prefix;
  $("termStart").value = String(state.terminalBlock.startNumber);
  $("termPad").value = String(state.terminalBlock.padWidth);
  $("termOuterBorder").checked = state.terminalBlock.outerBorder;
  $("termContinueBatch").checked = state.terminalBlock.continueAcrossBatch;
  $("termAutoFields").hidden = state.terminalBlock.labelSource === "custom";

  // Breaker Box
  $("breakerCount").value = String(state.breakerBox.count);
  $("breakerPitchMm").value = String(state.breakerBox.pitchMm);
  $("breakerNumberMode").value = state.breakerBox.numberMode || "odd";
  $("breakerOrientation").value = state.breakerBox.orientation || "horizontal";
  $("breakerPrefix").value = state.breakerBox.prefix;
  $("breakerStart").value = String(state.breakerBox.startNumber);
  $("breakerSubLabel").value = state.breakerBox.subLabelTemplate || "";
  $("breakerOuterBorder").checked = state.breakerBox.outerBorder !== false;
  $("breakerContinueBatch").checked = state.breakerBox.continueAcrossBatch !== false;
  $("breakerAutoFields").hidden = state.breakerBox.labelSource === "custom";

  // Sleeve
  $("sleeveFont").value = state.sleeve.fontFamily || "mono";
  $("sleeveBold").checked = state.sleeve.bold !== false;
  $("sleeveRepeatTwo").checked = Boolean(state.sleeve.repeatTwo);
  $("sleeveLength").disabled = isDieCut;

  // Pipe Marker
  $("pipeArrowDir").value = state.pipeMarker.arrowDir || "right";
  $("pipeInverted").checked = Boolean(state.pipeMarker.inverted);
  $("pipeBorder").checked = state.pipeMarker.border !== "none";
  $("pipeLength").disabled = isDieCut;

  // Safety
  const headerUpper = String(state.safety.header || "WARNING").toUpperCase();
  const presetEl = $("safetyHeaderPreset");
  if (Array.from(presetEl.options).some((o) => o.value === headerUpper)) {
    presetEl.value = headerUpper;
  }
  $("safetySymbolSelect").value = state.safety.symbolId || "warning";
  $("safetyLength").disabled = isDieCut;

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

  // Print & Theme options
  $("printCopies").value = String(state.print.copies);
  $("printCutOption").value = state.print.cutOption;
  $("printCollate").checked = state.print.collate;
  $("lowTapeStopToggle").checked = state.print.lowTapeStop !== false;
  $("lowTapeMinLabels").value = String(state.print.lowTapeMinLabels ?? 4);
  $("lowTapeMinLabels").disabled = state.print.lowTapeStop === false;
  $("printXOffset").value = String(state.print.xOffset);
  $("printYOffset").value = String(state.print.yOffset);
  $("offsetSummaryVal").textContent = `X ${Number(state.print.xOffset || 0).toFixed(2)}", Y ${Number(state.print.yOffset || 0).toFixed(2)}"`;
  $("themeModeSelect").value = state.themeMode || "earth";
  $("themeModeField").hidden = isStaticHost();

  syncStageEditorFromState();
  syncUnitLabels();
  refreshCsvHelpers();
}

function refreshCsvHelpers() {
  const isStripMode =
    state.mode === "patch-panel" ||
    state.mode === "terminal-block" ||
    state.mode === "breaker-box";
  $("csvStripOptions").hidden = !isStripMode;
  $("csvStripColSelects").hidden = !(isStripMode && state.batch.csvFillStripCells);

  const hasWorkbook = importedWorkbook.sheets.length > 0;
  $("excelSheetBar").hidden = !hasWorkbook;
  if (hasWorkbook) {
    $("excelFileLabel").textContent = `${importedWorkbook.filename || "Workbook"} - Sheet`;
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
    return `${header} - ${clipped}`;
  };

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
        ? `Near End: ${a} / ${b} · Far End: ${b} / ${a} (${parsed.rows.length * 2} labels)`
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
      btn.addEventListener("click", () => insertTokenAtStageCursor(`{{${header}}}`));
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

function insertTokenAtStageCursor(token) {
  const el = $("stagePrimaryInput");
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const next = el.value.slice(0, start) + token + el.value.slice(end);
  el.value = next;
  applyStageEditorInput("primary", next);
  pushUndoSnapshot();
  renderAll();
  el.focus();
  const caret = start + token.length;
  el.setSelectionRange(caret, caret);
}

function renderTapeGauge() {
  const p = printerSnapshot;
  if (!p.connected) return;
  const supply = getPhysicalSupply() || getDesignSupply();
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
      ? `LOW TAPE: ${lblText} left (pause ≤ ${minThreshold}, pair override available)`
      : `${lblText} remaining at ${lastRenderedLabelLengthIn.toFixed(2)}" (~${(est.remainingIn / 12).toFixed(1)} ft)`;
}

function updatePrintAvailability() {
  // Never permanently lock out printing on cartridge mismatch, low tape, or geometry warnings!
  // Warnings are surfaced via explicit override dialogs instead.
  $("printBtn").disabled = Boolean(printerSnapshot.busy || isPrinting || batchMeta.singlePairError);
}

function renderPrinterStatus() {
  const p = printerSnapshot;
  const connected = Boolean(p.connected);
  const physical = getPhysicalSupply();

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
    $("printerStatusChip").textContent =
      p.cartridgeState === "cover-open"
        ? "Cover Open"
        : p.cartridgeState === "missing"
          ? "No Cartridge"
          : p.cartridgeState === "invalid"
            ? "Invalid Media"
            : p.status || "Ready";
    if (p.autoShutoffTimeInMinutes != null) {
      $("autoShutoffInput").value = String(p.autoShutoffTimeInMinutes);
    }
  }

  // Design Target Cartridge selector stays ALWAYS visible so Caleb can always see & manage
  // what his design targets vs what is physically loaded in the M211.
  $("liveCartridgeCard").hidden = !connected;
  $("supplySourceChip").textContent = connected
    ? cartridgeMismatch
      ? "Mismatch"
      : p.cartridgeDetected
        ? "Matched to M211"
        : "Detecting…"
    : "Design Preset";

  if (connected) {
    const card = $("liveCartridgeCard");
    card.dataset.detected = String(Boolean(p.cartridgeDetected));
    card.dataset.valid = String(p.isSupplyValid !== false);
    card.dataset.mismatch = String(Boolean(cartridgeMismatch));

    const partTitle = p.supplyName || p.supplyYNumber || "Waiting for cartridge…";
    $("liveCartridgeName").textContent = partTitle;
    $("liveCartridgeBadge").textContent =
      p.cartridgeState === "cover-open"
        ? "Cover Open"
        : p.cartridgeState === "missing"
          ? "Empty / Removed"
          : p.cartridgeState === "invalid"
            ? "Invalid Media"
            : !p.cartridgeDetected
              ? "Reading…"
              : cartridgeMismatch
                ? "Different Cartridge"
                : "✓ Matched";

    const dimsText =
      p.supplyDimensions ||
      (p.supplyWidth > 0
        ? `${p.supplyWidth}"${p.supplyHeight > 0 ? ` × ${p.supplyHeight}"` : ""}`
        : "Dimensions pending");
    const kindText = physical ? describeSupplyKind(physical) : p.mediaIsDieCut ? "Die-Cut" : "Continuous";
    const yText = p.supplyYNumber ? ` · Y# ${p.supplyYNumber}` : "";
    $("liveCartridgeMeta").textContent = `${dimsText} · ${kindText} · ${p.dotsPerInch || 203} dpi${yText}`;

    $("cartridgeMismatchRow").hidden = !cartridgeMismatch;
    if (cartridgeMismatch && physical) {
      const design = getDesignSupply();
      $("cartridgeMismatchNote").textContent = `Design targets ${design.name} (${design.tapeHeightIn.toFixed(2)}").`;
    }

    renderTapeGauge();

    const remPct =
      p.supplyRemainingPercentage != null
        ? Math.max(0, Math.min(100, Number(p.supplyRemainingPercentage)))
        : null;
    const grid = $("liveTelemetryGrid");
    grid.innerHTML = "";
    const rows = [
      ["Printer", `${p.printerName || "—"} (${p.printerModel || "—"})`],
      ["Status", `${p.status || "—"} (${p.cartridgeState || "—"})`],
      ["Firmware", p.firmwareVersionNumber || "—"],
      ["Battery", p.batteryLevelPercentage != null ? `${p.batteryLevelPercentage}%${p.isAcConnected ? " (AC)" : ""}` : "—"],
      ["Supply Name", p.supplyName || "—"],
      ["Y-Number", p.supplyYNumber || "—"],
      ["Supply Dims", p.supplyDimensions || `${p.supplyWidth} × ${p.supplyHeight}`],
      ["Zone Dims", p.zoneDimensions ? JSON.stringify(p.zoneDimensions) : "—"],
      ["Die-Cut", String(p.mediaIsDieCut)],
      ["Supply Valid", String(p.isSupplyValid)],
      ["Remaining", remPct != null ? `${remPct}%` : "—"],
      ["Message", p.message || "—"],
    ];
    for (const [k, v] of rows) {
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = v;
      grid.append(dt, dd);
    }
  }

  if (p.connectionLost) {
    showAlert(
      p.lastActionMessage ||
        `Connection lost to ${p.lastPrinterName || "Brady M211"}. Check printer power/Bluetooth and reconnect.`,
      "error",
      { showReconnect: true }
    );
  } else if (connected && p.hasPrinterError && p.humanError) {
    showAlert(p.humanError, "error");
  } else if (connected && cartridgeMismatch && physical) {
    const design = getDesignSupply();
    showAlert(
      `Cartridge mismatch: design targets ${design.name} (${design.tapeHeightIn.toFixed(2)}"), but ${physical.name} (${physical.tapeHeightIn.toFixed(2)}") is loaded. Printing may clip or align off-center.`,
      "warning",
      { showAdapt: true, showOverridePrint: true }
    );
  } else if (lastLowTapePaused) {
    // Keep the low-tape pair-override banner visible until user prints or dismisses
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

/**
 * Independent Label-Area Zoom sizing: decouples physical CSS dimensions from
 * 1-bit Thermal / DPR bitmap scale so zooming NEVER shrinks thermal preview
 * and NEVER zooms outer UI chrome.
 */
function computeEffectiveZoom(metrics) {
  const viewport = $("canvasViewport");
  const baseCssW = Math.max(40, metrics.widthIn * BASE_CSS_PPI);
  const baseCssH = Math.max(24, (metrics.renderedHeightIn || metrics.heightIn) * BASE_CSS_PPI);

  if (state.zoomMode === "fit") {
    const availW = Math.max(200, viewport.clientWidth - 92);
    const availH = Math.max(96, viewport.clientHeight - 108);
    const fitRatio = Math.min(availW / baseCssW, availH / baseCssH);
    return Math.max(0.25, Math.min(3.5, Number(fitRatio.toFixed(3))));
  }
  return clampZoom(state.zoomLevel);
}

function applyPreviewZoom(metrics = lastRenderMetrics, { scheduleCrispRerender = false } = {}) {
  if (!metrics) return;
  const canvas = $("previewCanvas");
  const viewport = $("canvasViewport");
  const effZoom = computeEffectiveZoom(metrics);
  const baseCssW = metrics.widthIn * BASE_CSS_PPI;
  const baseCssH = (metrics.renderedHeightIn || metrics.heightIn) * BASE_CSS_PPI;

  const cssW = Math.max(40, Math.round(baseCssW * effZoom));
  const cssH = Math.max(20, Math.round(baseCssH * effZoom));

  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.dataset.thermal = state.thermalPreview ? "true" : "false";

  const pct = Math.round(effZoom * 100);
  $("zoomPctBtn").textContent = `${pct}%`;
  $("zoomSlider").value = String(Math.max(25, Math.min(400, pct)));
  $("zoomFitBtn").classList.toggle("active", state.zoomMode === "fit");
  $("zoomPctBtn").classList.toggle("active", state.zoomMode === "manual" && Math.abs(effZoom - 1) < 0.02);

  const overflows =
    viewport.scrollWidth > viewport.clientWidth + 4 ||
    viewport.scrollHeight > viewport.clientHeight + 4;
  viewport.classList.toggle("pannable", overflows);

  if (scheduleCrispRerender && !state.thermalPreview) {
    clearTimeout(zoomRerenderTimer);
    zoomRerenderTimer = setTimeout(() => {
      renderCanvasOnly();
    }, 110);
  }
}

function setManualZoom(nextZoom, anchorClient = null) {
  const viewport = $("canvasViewport");
  const clamped = clampZoom(nextZoom);

  // Preserve cursor anchor position inside the scrollable viewport when zooming via wheel
  let relX = 0.5;
  let relY = 0.5;
  if (anchorClient && viewport.scrollWidth > 0 && viewport.scrollHeight > 0) {
    const rect = viewport.getBoundingClientRect();
    const vx = anchorClient.x - rect.left;
    const vy = anchorClient.y - rect.top;
    relX = (viewport.scrollLeft + vx) / Math.max(1, viewport.scrollWidth);
    relY = (viewport.scrollTop + vy) / Math.max(1, viewport.scrollHeight);
  }

  state.zoomMode = "manual";
  state.zoomLevel = clamped;
  persistState();
  applyPreviewZoom(lastRenderMetrics, { scheduleCrispRerender: true });

  if (anchorClient) {
    const rect = viewport.getBoundingClientRect();
    const vx = anchorClient.x - rect.left;
    const vy = anchorClient.y - rect.top;
    viewport.scrollLeft = Math.max(0, relX * viewport.scrollWidth - vx);
    viewport.scrollTop = Math.max(0, relY * viewport.scrollHeight - vy);
  }
}

function stepZoom(direction) {
  const cur = lastRenderMetrics ? computeEffectiveZoom(lastRenderMetrics) : state.zoomLevel;
  if (direction > 0) {
    const next = ZOOM_STOPS.find((s) => s > cur + 0.02) ?? 4.0;
    setManualZoom(next);
  } else {
    const prev = [...ZOOM_STOPS].reverse().find((s) => s < cur - 0.02) ?? 0.25;
    setManualZoom(prev);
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
    state.mode === "text" ||
    state.mode === "wire-wrap" ||
    state.mode === "flag" ||
    state.mode === "sleeve" ||
    state.mode === "pipe-marker" ||
    state.mode === "safety";
  $("contentFitControls").hidden = false;
  $("layoutFitSelect").hidden = !isTextLike;
  $("lineBalanceSelect").hidden = !isTextLike;

  const isMulti = batchItems.length > 1;
  $("overrideThisLabelWrap").hidden = !isMulti;
  const overrides = state.itemOverrides || {};
  const activeOvr = isMulti ? overrides[String(activeBatchIndex)] : null;
  $("overrideThisLabelToggle").checked = Boolean(activeOvr);
  $("layoutFitSelect").value = activeOvr?.layoutFit || state.layoutFit || "scale-each";
  $("lineBalanceSelect").value = activeOvr?.lineBalance || state.lineBalance || "auto";
  const activeScale = normalizeWidthScale(activeOvr?.widthScale ?? state.widthScale ?? 1.0);
  document.querySelectorAll("#widthScaleGroup .width-scale-btn").forEach((btn) => {
    const isActive = Math.abs(Number(btn.dataset.widthScale) - activeScale) < 0.01;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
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

  $("batchCountChip").textContent = isMulti ? `${selectedCount}/${totalLabels} sel` : "1 label";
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

function renderCanvasOnly() {
  const supply = getDesignSupply();
  const activeItem = batchItems[activeBatchIndex] || batchItems[0];
  if (!activeItem) return null;
  const canvas = $("previewCanvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const effZoom = lastRenderMetrics ? computeEffectiveZoom(lastRenderMetrics) : state.zoomLevel || 1.5;
  const previewScale = state.thermalPreview
    ? 1
    : Math.max(1.5, Math.min(4, effZoom * dpr));

  const metrics = renderLabelToCanvas(canvas, state, supply, activeItem, {
    forPrint: Boolean(state.thermalPreview),
    previewScale,
  });
  lastRenderMetrics = metrics;
  applyPreviewZoom(metrics);
  return metrics;
}

function renderAll() {
  if (state.mode === "barcode" && !window.bwipjs) {
    loadBrowserBwipJs()
      .then(() => renderCanvasOnly())
      .catch(() => {});
  }

  const supply = getDesignSupply();
  const expanded = expandBatchResult(state);
  const newBatchKey = computeBatchSignature(state.mode, state.batch.mode, expanded.items);
  if (newBatchKey !== lastBatchKey) {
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
  const hint =
    batchMeta.singlePairError ||
    (state.mode === "flag"
      ? "The second label swaps the two flag faces."
      : "The second label swaps the first two lines.");
  if (pairHint.textContent !== hint) pairHint.textContent = hint;

  updatePrintAvailability();
  if (activeBatchIndex >= batchItems.length) {
    activeBatchIndex = Math.max(0, batchItems.length - 1);
  }
  const activeItem = batchItems[activeBatchIndex] || batchItems[0];

  syncFitToolbarForActiveItem();

  const metrics = renderCanvasOnly();
  if (!metrics) return;

  lastGeometryWarning = metrics.geometryWarning || "";
  lastReadabilityWarning = metrics.readabilityWarning || "";
  lastRenderedLabelLengthIn = metrics.widthIn;
  renderTapeGauge();

  const physical = getPhysicalSupply();
  const mismatchTag = cartridgeMismatch && physical ? ` (M211 has ${physical.name})` : "";
  $("supplyBadge").textContent = `${supply.name} · ${formatDim(supply.tapeHeightIn, state.unit)} ${describeSupplyKind(supply)}${mismatchTag}`;
  $("dimsReadout").textContent = `${metrics.widthIn.toFixed(2)}" × ${metrics.heightIn.toFixed(2)}" (${metrics.widthMm.toFixed(1)} × ${metrics.heightMm.toFixed(1)} mm)`;
  const printW = Math.round(metrics.widthIn * metrics.dpi);
  const printH = Math.round(metrics.heightIn * metrics.dpi);
  const ptTag = metrics.minFontPt != null ? ` · min ${metrics.minFontPt}pt` : "";
  const wScaleTag =
    metrics.widthScale && Math.abs(metrics.widthScale - 1) >= 0.01
      ? ` · ${Math.round(metrics.widthScale * 100)}% W`
      : "";
  $("pxReadout").textContent = `${printW} × ${printH} px @ ${metrics.dpi} dpi${ptTag}${wScaleTag}`;
  const selStatus =
    batchItems.length > 1 && !isItemSelected(activeBatchIndex)
      ? " [EXCLUDED FROM PRINT]"
      : "";
  $("tapeCaption").textContent = `Label ${activeBatchIndex + 1} of ${batchItems.length} - ${activeItem.title}${selStatus}`;

  const preserveHighPriorityAlert = Boolean(
    printerSnapshot.connectionLost ||
      printerSnapshot.hasPrinterError ||
      cartridgeMismatch ||
      lastLowTapePaused ||
      isPrinting ||
      printerSnapshot.printing ||
      (!printerSnapshot.connected && printerSnapshot.pendingReconnect)
  );
  if (!preserveHighPriorityAlert) {
    if (lastGeometryWarning) {
      showAlert(lastGeometryWarning, "warning", { showOverridePrint: printerSnapshot.connected });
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

// Templates API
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
      hydrateLogoImage();
      populateSupplySelect();
      refreshMismatchState();
      syncControlsFromState();
      pushUndoSnapshot();
      renderPrinterStatus();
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
  await logoDecodePromise;
  if (state.mode === "barcode" && !window.bwipjs) {
    await loadBrowserBwipJs();
  }
  const supply = getDesignSupply();
  const item = batchItems[activeBatchIndex] || batchItems[0];
  try {
    const rendered = await renderItemToPrintImage(state, supply, item);
    const a = document.createElement("a");
    a.href = rendered.dataUrl;
    const safeName = (item.title || "label")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 40);
    a.download = `PrintUtilBrady_${state.mode}_${safeName}.png`;
    a.click();
    showAlert(
      `Exported ${rendered.width}×${rendered.height} px (203 dpi) thermal PNG.`,
      "success"
    );
  } catch (err) {
    showAlert(`Cannot export PNG: ${err?.message || err}`, "error");
  }
}

function openPrintOverrideModal({
  title,
  body,
  reasons = [],
  showAdapt = false,
  showPairOverride = false,
  allBtnLabel = "Print Anyway (Override)",
  onPrintPair = null,
  onPrintAll = null,
}) {
  const modal = $("printOverrideModal");
  $("overrideModalTitle").textContent = title;
  $("overrideModalBody").textContent = body;
  const ul = $("overrideReasonsList");
  ul.innerHTML = "";
  for (const r of reasons) {
    const li = document.createElement("li");
    li.textContent = r;
    ul.appendChild(li);
  }
  $("overrideAdaptFirstBtn").hidden = !showAdapt;
  $("overridePrintPairBtn").hidden = !showPairOverride;
  $("overridePrintAllBtn").textContent = allBtnLabel;
  pendingOverrideAction = { onPrintPair, onPrintAll };
  pendingOverrideContext = {
    connected: printerSnapshot.connected,
    supplyKey: printerSnapshot.supplyKey,
    cartridgeState: printerSnapshot.cartridgeState,
  };
  if (!modal.open) modal.showModal();
}

function buildPhysicalStepsForJob(selectedIndices, copies, collate) {
  const steps = [];
  if (collate) {
    for (let c = 0; c < copies; c++) {
      for (const itemIdx of selectedIndices) {
        steps.push({ itemIndex: itemIdx, copyIndex: c });
      }
    }
  } else {
    for (const itemIdx of selectedIndices) {
      for (let c = 0; c < copies; c++) {
        steps.push({ itemIndex: itemIdx, copyIndex: c });
      }
    }
  }
  return steps;
}

async function handlePrint(overrideOpts = {}) {
  const {
    bypassWarnings = false,
    lowTapePairOverride = false,
    lowTapeFullOverride = false,
    approvedSupplyKey = null,
  } = overrideOpts;

  if (isPrinting || printerSnapshot.busy) return;
  if (batchMeta.singlePairError) {
    showAlert(batchMeta.singlePairError, "warning");
    return;
  }
  if (!printerSnapshot.connected) {
    showAlert(
      printerSnapshot.connectionLost
        ? `Connection lost to ${printerSnapshot.lastPrinterName || "Brady M211"}. Reconnect before printing.`
        : 'No M211 connected. Click "Connect M211" first (or use PNG export to preview the 203 dpi bitmap).',
      printerSnapshot.connectionLost ? "error" : "warning",
      { showReconnect: true }
    );
    return;
  }
  if (batchMeta.emptyCsv) {
    showAlert("Cannot print an empty spreadsheet batch. Add at least one data row first.", "warning");
    return;
  }

  const selectedSnapshot = getSelectedIndicesList(batchItems.length);
  if (selectedSnapshot.length === 0) {
    showAlert("No labels selected to print. Check the labels you want or click All.", "warning");
    return;
  }

  const designSupply = getDesignSupply();
  const physicalSupply = getPhysicalSupply();
  const liveSnapNow = bridge.getSnapshot();
  const lowTapeEnabled = state.print.lowTapeStop !== false;
  const lowTapeMin = Math.max(1, Number(state.print.lowTapeMinLabels) || 4);
  const copies = Math.max(1, Math.min(99, Math.round(Number(state.print.copies) || 1)));
  const collate = Boolean(state.print.collate);

  // Revalidate approved cartridge key so a late swap right before confirm never silently slips through.
  if (approvedSupplyKey && liveSnapNow.supplyKey !== approvedSupplyKey) {
    showAlert("Cartridge changed before print started. Review the loaded cartridge and try again.", "warning");
    return;
  }

  // Never let a low-tape override silently bypass cover-open, missing cartridge, or invalid media!
  if (lowTapePairOverride && liveSnapNow.cartridgeState !== "ready") {
    showAlert(liveSnapNow.humanError || "Printer cover is open or cartridge is missing.", "error");
    return;
  }

  // Ensure pendingStepQueue matches current batch/selection/copies/collate; reset if user changed design.
  const queueSig = `${lastBatchKey}|${selectedSnapshot.join(",")}|${copies}|${collate}`;
  if (!pendingStepQueue || pendingStepQueue.sig !== queueSig) {
    pendingStepQueue = {
      sig: queueSig,
      steps: buildPhysicalStepsForJob(selectedSnapshot, copies, collate),
    };
  }
  if (pendingStepQueue.steps.length === 0) {
    pendingStepQueue.steps = buildPhysicalStepsForJob(selectedSnapshot, copies, collate);
  }

  if (!bypassWarnings && !lowTapePairOverride && !lowTapeFullOverride) {
    const warnings = [];
    let isLowTape = false;

    if (liveSnapNow.hasPrinterError && liveSnapNow.humanError) {
      warnings.push(`Printer status: ${liveSnapNow.humanError}`);
    }
    if (cartridgeMismatch && physicalSupply) {
      warnings.push(
        `Cartridge mismatch: design targets ${designSupply.name} (${designSupply.tapeHeightIn.toFixed(2)}" ${describeSupplyKind(designSupply)}), but ${physicalSupply.name} (${physicalSupply.tapeHeightIn.toFixed(2)}" ${describeSupplyKind(physicalSupply)}) is loaded. Output may clip or print off-center.`
      );
    }
    if (lastGeometryWarning) {
      warnings.push(`Geometry warning: ${lastGeometryWarning}`);
    }
    if (lowTapeEnabled) {
      const est = estimateRemainingSupply(
        physicalSupply || designSupply,
        liveSnapNow.supplyRemainingPercentage,
        lastRenderedLabelLengthIn
      );
      if (est.available && est.labelsRemaining <= lowTapeMin) {
        isLowTape = true;
        warnings.push(
          `Low tape warning: ~${est.labelsRemaining} label${est.labelsRemaining === 1 ? "" : "s"} left (${est.percent}% remaining, pause threshold ≤ ${lowTapeMin}). Printing past end of roll may cut off mid-label.`
        );
      }
    }

    if (warnings.length > 0) {
      const hasMultipleSteps = pendingStepQueue.steps.length > 1;
      const snapKey = liveSnapNow.supplyKey;
      openPrintOverrideModal({
        title: isLowTape && warnings.length === 1
          ? "Low Tape Warning - Override Available"
          : cartridgeMismatch
            ? "Cartridge Mismatch Warning"
            : "Print Caution - Review Adverse Effects",
        body: isLowTape
          ? "Tape is below your low-tape threshold. You can override one pair (2 labels) at a time to finish the roll safely, or print all remaining."
          : "Printing right now could produce clipped, misaligned, or unexpected labels. You can adapt first or override and print anyway.",
        reasons: warnings,
        showAdapt: Boolean(cartridgeMismatch && physicalSupply),
        showPairOverride: Boolean(isLowTape && hasMultipleSteps),
        allBtnLabel: isLowTape ? "Print Full Remaining Batch" : "Print Anyway (Override)",
        onPrintPair: () =>
          handlePrint({ bypassWarnings: true, lowTapePairOverride: true, approvedSupplyKey: snapKey }),
        onPrintAll: () =>
          handlePrint({ bypassWarnings: true, lowTapeFullOverride: true, approvedSupplyKey: snapKey }),
      });
      return;
    }
  }

  lastLowTapePaused = false;
  const snapshotSupply = designSupply;
  const jobBatchSignature = lastBatchKey;
  const jobPhysicalKey = liveSnapNow.supplyKey;

  isPrinting = true;
  cancelBeforeSend = false;
  renderPrinterStatus();
  try {
    await logoDecodePromise;
    if (state.mode === "barcode" && !window.bwipjs) {
      await loadBrowserBwipJs();
    }

    const snapshotState = deepClone(state);
    const expanded = expandBatchResult(snapshotState);
    if (expanded.emptyCsv || expanded.items.length === 0) {
      showAlert("Nothing to print.", "warning");
      return;
    }

    const stepsToExecute = lowTapePairOverride
      ? pendingStepQueue.steps.slice(0, 2)
      : pendingStepQueue.steps.slice();

    // Render and validate EVERY unique item needed for this run BEFORE sending a single label!
    const renderedByItemIdx = new Map();
    const uniqueItemIndices = [...new Set(stepsToExecute.map((s) => s.itemIndex))];
    for (const itemIdx of uniqueItemIndices) {
      if (cancelBeforeSend) {
        showAlert("Print canceled before sending to printer.", "warning");
        return;
      }
      const rawItem = expanded.items[itemIdx];
      if (!rawItem) continue;
      const ovr = snapshotState.itemOverrides?.[String(itemIdx)];
      const item = ovr ? { ...rawItem, override: ovr } : rawItem;
      try {
        const rendered = await renderItemToPrintImage(snapshotState, snapshotSupply, item);
        renderedByItemIdx.set(itemIdx, {
          img: rendered.img,
          widthIn: rendered.width / (snapshotSupply.dpi || 203),
        });
      } catch (renderErr) {
        showAlert(
          `Print aborted before sending: Label #${itemIdx + 1} failed validation (${renderErr?.message || renderErr}).`,
          "error"
        );
        return;
      }
    }
    if (cancelBeforeSend) {
      showAlert("Print canceled before sending to printer.", "warning");
      return;
    }

    const concreteSteps = stepsToExecute
      .map((s) => {
        const r = renderedByItemIdx.get(s.itemIndex);
        return r ? { ...s, img: r.img, widthIn: r.widthIn } : null;
      })
      .filter(Boolean);

    if (concreteSteps.length === 0) {
      showAlert("No printable labels matched the current batch.", "warning");
      return;
    }

    const effectivePrintOpts = { ...snapshotState.print };
    if (!effectivePrintOpts.userSetOffset) {
      const autoOff = Number(physicalSupply?.defaultXOffset || snapshotSupply.defaultXOffset || 0);
      if (autoOff !== 0) {
        effectivePrintOpts.xOffset = autoOff;
      }
    }

    const res = await bridge.printImages(
      concreteSteps.map((s) => s.img),
      {
        ...effectivePrintOpts,
        steps: concreteSteps,
        maxSteps: lowTapePairOverride ? 2 : Infinity,
        checkBeforeEach: (liveSnap, chunk, totalSteps, stepIdx) => {
          // Cover open / missing / invalid media ALWAYS pauses even during low-tape override.
          if (liveSnap.cartridgeState !== "ready") {
            return {
              stop: true,
              reason: "printer-status",
              message: liveSnap.humanError || "Printer reported a cover or cartridge fault mid-job.",
            };
          }
          // Cartridge swap mid-batch ALWAYS pauses even during low-tape override.
          if (jobPhysicalKey && liveSnap.supplyKey !== jobPhysicalKey) {
            return {
              stop: true,
              reason: "cartridge-changed",
              message: `Cartridge changed mid-batch to ${liveSnap.supplyName || "another roll"}. Paused so you can adapt or resume.`,
            };
          }
          if (lowTapeEnabled && !lowTapePairOverride && !lowTapeFullOverride) {
            const chunkMaxWidth = Math.max(
              ...chunk.map((c) => Number(c.widthIn) || lastRenderedLabelLengthIn)
            );
            const est = estimateRemainingSupply(
              physicalSupply || snapshotSupply,
              liveSnap.supplyRemainingPercentage,
              chunkMaxWidth
            );
            if (est.available && est.labelsRemaining < chunk.length + Math.max(0, lowTapeMin - 1)) {
              return {
                stop: true,
                reason: "low-tape",
                message: `Paused at label ${stepIdx + 1} of ${totalSteps}: low tape (~${est.labelsRemaining} labels left, ${est.percent}%). Use "Override: Print Next Pair (2)" to step through remaining tape.`,
              };
            }
          }
          return { stop: false };
        },
      }
    );

    // Pop ONLY acknowledged printed steps from pendingStepQueue so multi-copy & pair overrides never reprint!
    if (res.acknowledgedSteps?.length > 0 && pendingStepQueue && lastBatchKey === jobBatchSignature) {
      const ackKeys = new Set(res.acknowledgedSteps.map((s) => `${s.itemIndex}:${s.copyIndex}`));
      pendingStepQueue.steps = pendingStepQueue.steps.filter(
        (s) => !ackKeys.has(`${s.itemIndex}:${s.copyIndex}`)
      );

      // Update batch checkboxes for any items whose copies are all now finished
      if (batchItems.length > 1) {
        const stillNeededItems = new Set(pendingStepQueue.steps.map((s) => s.itemIndex));
        if (stillNeededItems.size === 0) {
          pendingStepQueue = null;
        } else {
          selectedBatchIndices = stillNeededItems;
          activeBatchIndex = Math.min(...stillNeededItems);
          pendingStepQueue.sig = `${lastBatchKey}|${getSelectedIndicesList(batchItems.length).join(",")}|${copies}|${collate}`;
        }
        renderAll();
      } else if (pendingStepQueue.steps.length === 0) {
        pendingStepQueue = null;
      }
    } else if (res.ok) {
      pendingStepQueue = null;
    }

    if (res.reason === "low-tape") {
      lastLowTapePaused = true;
      showAlert(
        res.guardMessage || "Paused for low tape. Override one pair (2 labels) at a time or replace cartridge.",
        "warning",
        { showPrintPair: true }
      );
    } else if (lowTapePairOverride && res.ok) {
      const stepsLeft = pendingStepQueue?.steps?.length || 0;
      if (stepsLeft > 0) {
        lastLowTapePaused = true;
        showAlert(
          `Printed override pair (${res.printedCount} label${res.printedCount === 1 ? "" : "s"}). ${stepsLeft} label step${stepsLeft === 1 ? "" : "s"} remaining - click "Override: Print Next Pair (2)" to continue.`,
          "warning",
          { showPrintPair: true }
        );
      }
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

function showBwsImportCard(parsed) {
  const card = $("bwsImportCard");
  $("bwsFileName").textContent = parsed.name || "Imported.BWS";
  const supText = parsed.supply ? `${parsed.supply.name} (${parsed.supply.tapeHeightIn.toFixed(2)}")` : "Unknown cartridge";
  $("bwsFileMeta").textContent = `${parsed.labels.length} label${parsed.labels.length === 1 ? "" : "s"} · ${supText} · ${parsed.creatorApp}`;

  const thumb = $("bwsThumbImg");
  if (bwsThumbObjectUrl) {
    URL.revokeObjectURL(bwsThumbObjectUrl);
    bwsThumbObjectUrl = "";
  }
  if (parsed.thumbnailPng && parsed.thumbnailPng.length > 0) {
    const blob = new Blob([parsed.thumbnailPng], { type: "image/png" });
    bwsThumbObjectUrl = URL.createObjectURL(blob);
    thumb.src = bwsThumbObjectUrl;
    thumb.hidden = false;
  } else {
    thumb.hidden = true;
  }
  card.hidden = false;
}

/**
 * Universal importer for Brady .BWS/.BWT files, PrintUtilBrady .pub.json projects,
 * Brady custom part .XML files, Excel/CSV spreadsheets, and PDF label files.
 */
async function handleUniversalFile(file) {
  if (!file) return;
  const lower = String(file.name || "").toLowerCase();

  try {
    if (lower.endsWith(".bws") || lower.endsWith(".bwt")) {
      showAlert(`Parsing Brady file "${file.name}"…`, "info");
      const buf = await file.arrayBuffer();
      const parsed = parseBwsBuffer(buf, file.name);
      if (!parsed.labels || parsed.labels.length === 0) {
        throw new Error(
          `No readable text labels found in "${parsed.name}" (${parsed.skippedObjects || 0} non-text/symbol objects skipped). Current design was left unchanged.`
        );
      }
      showBwsImportCard(parsed);

      if (parsed.printOptions?.copies) state.print.copies = parsed.printOptions.copies;
      if (parsed.printOptions?.cutOption) state.print.cutOption = parsed.printOptions.cutOption;

      // Clear stale prefixes & A/B reversal so imported Brady labels print verbatim
      state.batch.singleReverseOtherEnd = false;
      state.batch.csvLine1Prefix = "";
      state.batch.csvLine2Prefix = "";
      state.batch.csvReverseOtherEnd = false;
      state.batch.csvLine2Col = "";
      pendingStepQueue = null;

      if (parsed.labels.length === 1) {
        state.mode = "text";
        state.batch.mode = "single";
        state.text.content = parsed.labels[0].text;
      } else {
        const csv = bwsLabelsToCsv(parsed.labels);
        importedWorkbook = { filename: parsed.name, sheets: [], activeSheetIndex: 0 };
        state.mode = "text";
        state.batch.mode = "csv";
        state.batch.csvText = csv;
        state.batch.csvHasHeader = true;
        // Map full multi-line `Text` column so 3+ line labels never lose lines!
        state.batch.csvLine1Col = "Text";
        activeBatchIndex = 0;
      }

      syncControlsFromState();
      pushUndoSnapshot();
      renderAll();

      if (parsed.supply) {
        const currentDesign = getDesignSupply();
        if (suppliesDifferMaterially(currentDesign, parsed.supply)) {
          openCartridgeSwapModal(parsed.supply, "BWS");
        }
      }
      const skipNote = parsed.skippedObjects > 0 ? ` (${parsed.skippedObjects} non-text object(s) skipped)` : "";
      showAlert(
        `Imported "${parsed.name}" (${parsed.labels.length} label${parsed.labels.length === 1 ? "" : "s"}${parsed.supply ? `, saved for ${parsed.supply.name}` : ""})${skipNote}.`,
        "success"
      );
      return;
    }

    if (lower.endsWith(".json")) {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const payloadState = parsed?.state && typeof parsed.state === "object" ? parsed.state : parsed;
      const normalized = normalizeState(payloadState);
      Object.assign(state, normalized);
      importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
      activeBatchIndex = 0;
      hydrateLogoImage();
      populateSupplySelect();
      refreshMismatchState();
      syncControlsFromState();
      pushUndoSnapshot();
      renderPrinterStatus();
      renderAll();
      showAlert(`Opened project "${file.name}".`, "success");
      return;
    }

    if (lower.endsWith(".xml")) {
      const xml = await file.text();
      const supply = parseBradyPartInfoXml(xml);
      if (!supply) throw new Error("No Brady <Part> definition found in XML file.");
      openCartridgeSwapModal(supply, "BWS");
      showAlert(`Parsed Brady custom part XML: ${supply.name} (${supply.tapeHeightIn.toFixed(2)}").`, "success");
      return;
    }

    if (lower.endsWith(".pdf")) {
      showAlert(`Rasterizing PDF "${file.name}" via Brady SDK…`, "info");
      const imgs = await bridge.parsePdfToImages(file);
      if (!imgs || imgs.length === 0) throw new Error("PDF contained no printable pages.");
      if (!printerSnapshot.connected) {
        showAlert(`Rasterized ${imgs.length} PDF page${imgs.length === 1 ? "" : "s"}. Connect your M211 and open the PDF again to print.`, "info");
        return;
      }
      const pdfReasons = [`File: ${file.name} (${imgs.length} rasterized page${imgs.length === 1 ? "" : "s"})`];
      if (cartridgeMismatch) {
        pdfReasons.push("Warning: loaded cartridge differs from current design preset.");
      }
      openPrintOverrideModal({
        title: `Print PDF (${imgs.length} Page${imgs.length === 1 ? "" : "s"})`,
        body: "Review before sending rasterized PDF pages to the connected Brady M211.",
        reasons: pdfReasons,
        showAdapt: false,
        showPairOverride: imgs.length > 2,
        allBtnLabel: `Print All ${imgs.length} Page${imgs.length === 1 ? "" : "s"}`,
        onPrintPair: () => bridge.printImages(imgs, { ...state.print, maxSteps: 2 }),
        onPrintAll: () => bridge.printImages(imgs, state.print),
      });
      return;
    }

    // Spreadsheets (.xlsx / .csv / .tsv / .txt)
    const isBinarySheet = /\.(xlsx|xls|xlsm|xlsb|ods)$/i.test(lower);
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
        `Imported "${file.name}" (${importedWorkbook.sheets.length} sheet${importedWorkbook.sheets.length === 1 ? "" : "s"}, ${firstSheet?.rowCount || 0} rows).`,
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
    if (err?.name === "AbortError" || err?.message === "CANCELED") return;
    showAlert(`File import error: ${err?.message || err}`, "error");
  }
}

async function triggerUniversalOpen() {
  try {
    const picked = await pickLocalOrSyncedFile();
    if (picked?.file) {
      await handleUniversalFile(picked.file);
      return;
    }
    $("universalFileInput").click();
  } catch (err) {
    if (err?.name === "AbortError") return;
    $("universalFileInput").click();
  }
}

async function triggerOneDriveCloudOpen() {
  const cid = getSavedOneDriveClientId();
  if (!cid) {
    $("oneDriveClientIdInput").value = "";
    $("oneDriveModal").showModal();
    return;
  }
  try {
    showAlert("Opening Microsoft OneDrive Picker…", "info");
    const res = await pickFileFromOneDriveCloud(cid);
    if (res?.file) {
      await handleUniversalFile(res.file);
    }
  } catch (err) {
    if (err?.message === "CANCELED") {
      showAlert("");
      return;
    }
    showAlert(`OneDrive Picker error: ${err?.message || err}`, "error");
  }
}

async function triggerSaveProject() {
  try {
    const payload = {
      app: "PrintUtilBrady",
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      supply: getDesignSupply(),
      state: deepClone(state),
    };
    const safeMode = state.mode.replace(/[^a-z0-9_-]/gi, "");
    const res = await saveProjectToFile(payload, `PrintUtilBrady_${safeMode}.pub.json`);
    if (res?.ok) {
      showAlert(`Saved project "${res.name}" (ready for OneDrive sync).`, "success");
    }
  } catch (err) {
    if (err?.name === "AbortError") return;
    showAlert(`Could not save project file: ${err?.message || err}`, "error");
  }
}

function bindViewportPanAndZoom() {
  const viewport = $("canvasViewport");

  // Ctrl/Cmd + Wheel zooms ONLY the label preview area anchored under the cursor!
  viewport.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const cur = lastRenderMetrics ? computeEffectiveZoom(lastRenderMetrics) : state.zoomLevel;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setManualZoom(cur * factor, { x: e.clientX, y: e.clientY });
    },
    { passive: false }
  );

  // Drag-to-pan when zoomed larger than viewport
  let dragState = null;
  viewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    const overflows =
      viewport.scrollWidth > viewport.clientWidth + 4 ||
      viewport.scrollHeight > viewport.clientHeight + 4;
    if (!overflows) return;
    dragState = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
    };
    viewport.classList.add("dragging");
    viewport.setPointerCapture?.(e.pointerId);
  });
  viewport.addEventListener("pointermove", (e) => {
    if (!dragState || e.pointerId !== dragState.id) return;
    viewport.scrollLeft = dragState.scrollLeft - (e.clientX - dragState.startX);
    viewport.scrollTop = dragState.scrollTop - (e.clientY - dragState.startY);
  });
  const endDrag = (e) => {
    if (!dragState || e.pointerId !== dragState.id) return;
    viewport.classList.remove("dragging");
    dragState = null;
  };
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      if (state.zoomMode === "fit" && lastRenderMetrics) {
        applyPreviewZoom(lastRenderMetrics);
      }
    });
    ro.observe(viewport);
  }
}

function bindEvents() {
  $("alertCloseBtn").addEventListener("click", () => {
    lastLowTapePaused = false;
    showAlert("");
  });
  $("alertAdaptBtn").addEventListener("click", () => {
    const physical = getPhysicalSupply();
    if (physical) adaptDesignToSupply(physical, { sourceLabel: "M211" });
  });
  $("cardAdaptCartridgeBtn").addEventListener("click", () => {
    const physical = getPhysicalSupply();
    if (physical) openCartridgeSwapModal(physical, "M211");
  });
  $("alertOverridePrintBtn").addEventListener("click", () => handlePrint());
  $("alertPrintPairBtn").addEventListener("click", () =>
    handlePrint({ bypassWarnings: true, lowTapePairOverride: true })
  );

  // Cartridge Swap modal actions
  const swapModal = $("cartridgeSwapModal");
  $("confirmAdaptBtn").addEventListener("click", () => {
    swapModal.close();
    if (pendingSwapSource === "M211") {
      if (!printerSnapshot.connected || printerSnapshot.cartridgeState !== "ready") {
        showAlert("Printer cartridge is no longer ready. Close the cover and try adapting again.", "warning");
        pendingSwapSupply = null;
        return;
      }
      const liveTarget = getPhysicalSupply();
      if (liveTarget) adaptDesignToSupply(liveTarget, { sourceLabel: "M211" });
    } else if (pendingSwapSupply) {
      adaptDesignToSupply(pendingSwapSupply, { sourceLabel: ".BWS file" });
    }
  });
  $("cancelSwapBtn").addEventListener("click", () => {
    swapModal.close();
    pendingSwapSupply = null;
    refreshMismatchState();
    renderPrinterStatus();
    renderAll();
  });

  // Print Override modal actions
  const overrideModal = $("printOverrideModal");
  $("overrideCancelBtn").addEventListener("click", () => {
    overrideModal.close();
    pendingOverrideAction = null;
  });
  $("overrideAdaptFirstBtn").addEventListener("click", () => {
    overrideModal.close();
    pendingOverrideAction = null;
    const physical = getPhysicalSupply();
    if (physical) adaptDesignToSupply(physical, { sourceLabel: "M211" });
  });
  $("overridePrintPairBtn").addEventListener("click", () => {
    const fn = pendingOverrideAction?.onPrintPair;
    overrideModal.close();
    pendingOverrideAction = null;
    if (fn) fn();
  });
  $("overridePrintAllBtn").addEventListener("click", () => {
    const fn = pendingOverrideAction?.onPrintAll;
    overrideModal.close();
    pendingOverrideAction = null;
    if (fn) fn();
  });

  // OneDrive / Universal file actions
  $("topOpenFileBtn").addEventListener("click", triggerUniversalOpen);
  $("openBradyFileBtn").addEventListener("click", triggerUniversalOpen);
  $("oneDriveCloudBtn").addEventListener("click", triggerOneDriveCloudOpen);
  $("topSaveProjectBtn").addEventListener("click", triggerSaveProject);
  $("saveProjectBtn").addEventListener("click", triggerSaveProject);
  $("bwsCloseBtn").addEventListener("click", () => {
    $("bwsImportCard").hidden = true;
  });
  $("universalFileInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (file) await handleUniversalFile(file);
    e.target.value = "";
  });

  const odModal = $("oneDriveModal");
  $("oneDriveConfigBtn").addEventListener("click", () => {
    $("oneDriveClientIdInput").value = getSavedOneDriveClientId();
    odModal.showModal();
  });
  $("closeOneDriveBtn").addEventListener("click", () => odModal.close());
  $("oneDriveForm").addEventListener("submit", (e) => {
    e.preventDefault();
    saveOneDriveClientId($("oneDriveClientIdInput").value);
    odModal.close();
    showAlert(
      getSavedOneDriveClientId()
        ? "Saved OneDrive Client ID. Click OneDrive Cloud to open your OneDrive files."
        : "Cleared OneDrive Client ID.",
      "success"
    );
  });

  // Drag & drop .BWS/.BWT/.pub.json/.xlsx/.csv anywhere onto workspace
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) await handleUniversalFile(file);
  });

  // Printer buttons
  $("connectBtn").addEventListener("click", () => bridge.connect());
  $("alertReconnectBtn").addEventListener("click", () => bridge.connect());
  $("disconnectBtn").addEventListener("click", () => bridge.disconnect());
  $("feedBtn").addEventListener("click", () => bridge.feed());
  $("cutBtn").addEventListener("click", () => bridge.cut());
  $("printBtn").addEventListener("click", () => handlePrint());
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

  // Theme selector
  $("themeModeSelect").addEventListener("change", (e) => {
    state.themeMode = e.target.value === "omarchy" ? "omarchy" : "earth";
    setThemeSyncMode(state.themeMode);
    persistState();
    showAlert(
      state.themeMode === "omarchy"
        ? "Synced colors with Omarchy desktop theme."
        : "Switched to Dark Earth Tones display.",
      "info"
    );
  });

  // Prominent Center-Stage Text Editor bindings
  $("stagePrimaryInput").addEventListener("input", (e) => {
    applyStageEditorInput("primary", e.target.value);
    pushUndoSnapshot();
    renderAll();
  });
  $("stageSecondaryInput").addEventListener("input", (e) => {
    applyStageEditorInput("secondary", e.target.value);
    pushUndoSnapshot();
    renderAll();
  });
  $("stageTokenBar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-insert-token]");
    if (!btn) return;
    insertTokenAtStageCursor(btn.dataset.insertToken);
  });

  // Independent Label-Area Zoom buttons & slider
  $("zoomOutBtn").addEventListener("click", () => stepZoom(-1));
  $("zoomInBtn").addEventListener("click", () => stepZoom(1));
  $("zoomPctBtn").addEventListener("click", () => setManualZoom(1.0));
  $("zoomFitBtn").addEventListener("click", () => {
    state.zoomMode = "fit";
    persistState();
    applyPreviewZoom(lastRenderMetrics, { scheduleCrispRerender: true });
  });
  $("zoomSlider").addEventListener("input", (e) => {
    setManualZoom(Number(e.target.value) / 100);
  });
  bindViewportPanAndZoom();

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

  // Design Target Supply preset & self-lam printable zone
  $("supplyPresetSelect").addEventListener("change", (e) => {
    const prevSupply = getDesignSupply();
    saveOffsetsForSupply(prevSupply);
    state.supplyPresetId = e.target.value;
    if (state.supplyPresetId !== "__custom__") {
      state.customDesignSupply = null;
    }
    const nextSupply = getDesignSupply();
    if (Boolean(prevSupply.isSelfLam) !== Boolean(nextSupply.isSelfLam)) {
      state.selfLamZone = "auto";
    }
    loadOffsetsForSupply(nextSupply);
    refreshMismatchState();
    syncControlsFromState();
    pushUndoSnapshot();
    renderPrinterStatus();
    renderAll();
  });
  $("selfLamZoneSelect").addEventListener("change", (e) => {
    state.selfLamZone = e.target.value;
    pushUndoSnapshot();
    renderAll();
  });

  $("thermalPreviewToggle").addEventListener("change", (e) => {
    state.thermalPreview = e.target.checked;
    persistState();
    renderCanvasOnly();
  });

  // Per-content layout fit, width scale, & per-label override controls
  const updateFitSetting = (field, value) => {
    const isPerLabel = batchItems.length > 1 && $("overrideThisLabelToggle").checked;
    if (isPerLabel) {
      state.itemOverrides = state.itemOverrides || {};
      const key = String(activeBatchIndex);
      state.itemOverrides[key] = {
        layoutFit: state.itemOverrides[key]?.layoutFit || state.layoutFit || "scale-each",
        lineBalance: state.itemOverrides[key]?.lineBalance || state.lineBalance || "auto",
        widthScale: normalizeWidthScale(state.itemOverrides[key]?.widthScale ?? state.widthScale ?? 1.0),
        [field]: value,
      };
    } else {
      state[field] = value;
    }
    pushUndoSnapshot();
    renderAll();
  };
  $("layoutFitSelect").addEventListener("change", (e) => updateFitSetting("layoutFit", e.target.value));
  $("lineBalanceSelect").addEventListener("change", (e) => updateFitSetting("lineBalance", e.target.value));
  document.querySelectorAll("#widthScaleGroup .width-scale-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      updateFitSetting("widthScale", normalizeWidthScale(btn.dataset.widthScale));
    });
  });
  $("overrideThisLabelToggle").addEventListener("change", (e) => {
    state.itemOverrides = state.itemOverrides || {};
    const key = String(activeBatchIndex);
    if (e.target.checked) {
      const activeScaleBtn = document.querySelector("#widthScaleGroup .width-scale-btn.active");
      state.itemOverrides[key] = {
        layoutFit: $("layoutFitSelect").value,
        lineBalance: $("lineBalanceSelect").value,
        widthScale: normalizeWidthScale(activeScaleBtn?.dataset.widthScale ?? state.widthScale ?? 1.0),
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
    activeBatchIndex = Math.min(...picked);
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

  const bindInput = (id, eventName, updater, syncAfter = false) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener(eventName, (e) => {
      updater(e.target);
      if (syncAfter) syncControlsFromState();
      pushUndoSnapshot();
      renderAll();
    });
  };

  // Text formatting & logo bindings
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
  bindInput("textSymbolSelect", "change", (el) => (state.text.symbolId = el.value));
  $("logoFileInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.media.logoDataUrl = String(reader.result || "");
      hydrateLogoImage();
      syncControlsFromState();
      pushUndoSnapshot();
      renderAll();
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  });
  $("clearLogoBtn").addEventListener("click", () => {
    state.media.logoDataUrl = "";
    setRendererLogoImage("", null);
    syncControlsFromState();
    pushUndoSnapshot();
    renderAll();
  });
  bindInput("logoThreshold", "input", (el) => {
    state.media.logoThreshold = Number(el.value) || 165;
    $("logoThresholdVal").textContent = String(state.media.logoThreshold);
  });

  // Wire wrap bindings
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
  bindInput("flagMirror", "change", (el) => (state.flag.mirror = el.checked), true);
  bindInput("flagFoldTicks", "change", (el) => (state.flag.foldTicks = el.checked));
  bindInput("flagWingLength", "input", (el) => {
    const val = Number(el.value) || 0.9;
    state.flag.wingLengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });
  bindInput("flagWrapGap", "input", (el) => (state.flag.wrapGapMm = Number(el.value) || 8));

  // Barcode bindings
  bindInput("barcodeSymbology", "change", (el) => (state.barcode.symbology = el.value));
  bindInput("barcodeLength", "input", (el) => {
    const val = Number(el.value) || 2.25;
    state.barcode.lengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });
  bindInput("barcodeTextPos", "change", (el) => (state.barcode.textPosition = el.value));
  bindInput("barcodeDensity", "change", (el) => (state.barcode.density = Number(el.value) || 2));
  bindInput("barcodeBorder", "change", (el) => (state.barcode.border = el.value));
  bindInput("barcodeShowHumanText", "change", (el) => (state.barcode.showHumanText = el.checked));

  // Patch panel bindings
  bindInput("patchCount", "input", (el) => (state.patchPanel.count = Number(el.value) || 6));
  bindInput("patchPitchMm", "input", (el) => (state.patchPanel.pitchMm = Number(el.value) || 15));
  bindInput("patchGroupSize", "input", (el) => (state.patchPanel.groupSize = Number(el.value) || 0));
  bindInput("patchGroupGapMm", "input", (el) => (state.patchPanel.groupGapMm = Number(el.value) || 0));
  bindInput("patchLabelSource", "change", (el) => (state.patchPanel.labelSource = el.value), true);
  bindInput("patchSeparators", "change", (el) => (state.patchPanel.separators = el.value));
  bindInput("patchPrefix", "input", (el) => (state.patchPanel.prefix = el.value), true);
  bindInput("patchStart", "input", (el) => (state.patchPanel.startNumber = Number(el.value) || 1));
  bindInput("patchPad", "input", (el) => (state.patchPanel.padWidth = Number(el.value) || 0));
  bindInput("patchSubLabel", "input", (el) => (state.patchPanel.subLabelTemplate = el.value), true);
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
  bindInput("termPrefix", "input", (el) => (state.terminalBlock.prefix = el.value), true);
  bindInput("termStart", "input", (el) => (state.terminalBlock.startNumber = Number(el.value) || 1));
  bindInput("termPad", "input", (el) => (state.terminalBlock.padWidth = Number(el.value) || 0));
  bindInput("termOuterBorder", "change", (el) => (state.terminalBlock.outerBorder = el.checked));
  bindInput("termContinueBatch", "change", (el) => (state.terminalBlock.continueAcrossBatch = el.checked));

  // Breaker Box bindings
  bindInput("breakerCount", "input", (el) => (state.breakerBox.count = Number(el.value) || 6));
  bindInput("breakerPitchMm", "input", (el) => (state.breakerBox.pitchMm = Number(el.value) || 25.4));
  $("breakerPitchChips").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-breaker-pitch]");
    if (!btn) return;
    state.breakerBox.pitchMm = Number(btn.dataset.breakerPitch);
    $("breakerPitchMm").value = String(state.breakerBox.pitchMm);
    pushUndoSnapshot();
    renderAll();
  });
  bindInput(
    "breakerNumberMode",
    "change",
    (el) => {
      state.breakerBox.numberMode = el.value;
      if (el.value === "custom") {
        state.breakerBox.labelSource = "custom";
      } else {
        state.breakerBox.labelSource = "auto";
        state.breakerBox.step = el.value === "seq" ? 1 : 2;
        state.breakerBox.startNumber = el.value === "even" ? 2 : 1;
      }
    },
    true
  );
  bindInput("breakerOrientation", "change", (el) => (state.breakerBox.orientation = el.value));
  bindInput("breakerPrefix", "input", (el) => (state.breakerBox.prefix = el.value), true);
  bindInput("breakerStart", "input", (el) => (state.breakerBox.startNumber = Number(el.value) || 1));
  bindInput("breakerSubLabel", "input", (el) => (state.breakerBox.subLabelTemplate = el.value), true);
  bindInput("breakerOuterBorder", "change", (el) => (state.breakerBox.outerBorder = el.checked));
  bindInput("breakerContinueBatch", "change", (el) => (state.breakerBox.continueAcrossBatch = el.checked));

  // Sleeve bindings
  bindInput("sleeveLength", "input", (el) => {
    const val = Number(el.value) || 1.5;
    state.sleeve.lengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });
  bindInput("sleeveFont", "change", (el) => (state.sleeve.fontFamily = el.value));
  bindInput("sleeveBold", "change", (el) => (state.sleeve.bold = el.checked));
  bindInput("sleeveRepeatTwo", "change", (el) => (state.sleeve.repeatTwo = el.checked));

  // Pipe Marker bindings
  bindInput("pipeArrowDir", "change", (el) => (state.pipeMarker.arrowDir = el.value));
  bindInput("pipeLength", "input", (el) => {
    const val = Number(el.value) || 3.0;
    state.pipeMarker.lengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });
  bindInput("pipeInverted", "change", (el) => (state.pipeMarker.inverted = el.checked));
  bindInput("pipeBorder", "change", (el) => (state.pipeMarker.border = el.checked ? "solid" : "none"));

  // Safety bindings
  bindInput("safetyHeaderPreset", "change", (el) => (state.safety.header = el.value), true);
  bindInput("safetySymbolSelect", "change", (el) => (state.safety.symbolId = el.value));
  bindInput("safetyLength", "input", (el) => {
    const val = Number(el.value) || 2.75;
    state.safety.lengthIn = state.unit === "mm" ? mmToIn(val) : val;
  });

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

  bindInput(
    "csvText",
    "input",
    (el) => {
      state.batch.csvText = el.value;
      if (!el.value.trim()) {
        importedWorkbook = { filename: "", sheets: [], activeSheetIndex: 0 };
      }
    },
    true
  );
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
    if (file) await handleUniversalFile(file);
    e.target.value = "";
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

  // Print options & per-cartridge offsets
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
    saveOffsetsForSupply(getDesignSupply());
    $("offsetSummaryVal").textContent = `X ${state.print.xOffset.toFixed(2)}", Y ${Number(state.print.yOffset || 0).toFixed(2)}"`;
  });
  bindInput("printYOffset", "input", (el) => {
    state.print.yOffset = Number(el.value) || 0;
    state.print.userSetOffset = true;
    saveOffsetsForSupply(getDesignSupply());
    $("offsetSummaryVal").textContent = `X ${Number(state.print.xOffset || 0).toFixed(2)}", Y ${state.print.yOffset.toFixed(2)}"`;
  });

  const nudgeOffset = (axis, delta) => {
    const cur = Number(state.print[axis]) || 0;
    const lim = axis === "xOffset" ? 1.25 : 0.5;
    const next = Math.max(-lim, Math.min(lim, Number((cur + delta).toFixed(2))));
    state.print[axis] = next;
    state.print.userSetOffset = true;
    saveOffsetsForSupply(getDesignSupply());
    syncControlsFromState();
    pushUndoSnapshot();
    showAlert(
      `Saved ${getDesignSupply().name} offset: X ${state.print.xOffset.toFixed(2)}", Y ${state.print.yOffset.toFixed(2)}"`,
      "info"
    );
  };
  $("nudgeXNegBtn").addEventListener("click", () => nudgeOffset("xOffset", -0.06));
  $("nudgeXPosBtn").addEventListener("click", () => nudgeOffset("xOffset", 0.06));
  $("nudgeUpBtn").addEventListener("click", () => nudgeOffset("yOffset", -0.06));
  $("nudgeDownBtn").addEventListener("click", () => nudgeOffset("yOffset", 0.06));
  $("resetOffsetBtn").addEventListener("click", () => {
    const designSup = getDesignSupply();
    state.print.xOffset = designSup.defaultXOffset || 0;
    state.print.yOffset = 0;
    state.print.userSetOffset = false;
    saveOffsetsForSupply(designSup);
    syncControlsFromState();
    pushUndoSnapshot();
    showAlert(
      `Reset ${designSup.name} offset to default (X: ${state.print.xOffset.toFixed(2)}", Y: 0.00").`,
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

  // Global keyboard shortcuts (including scoped label-only zoom!)
  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if (e.key === "Escape" && (isPrinting || printerSnapshot.printing)) {
      e.preventDefault();
      handleStopPrint();
    } else if (e.ctrlKey && (e.key === "=" || e.key === "+")) {
      e.preventDefault();
      stepZoom(1);
    } else if (e.ctrlKey && e.key === "-") {
      e.preventDefault();
      stepZoom(-1);
    } else if (e.ctrlKey && e.key === "0") {
      e.preventDefault();
      setManualZoom(1.0);
    } else if (e.ctrlKey && e.key.toLowerCase() === "o") {
      e.preventDefault();
      triggerUniversalOpen();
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
      const modes = ["text", "wire-wrap", "flag", "barcode", "patch-panel"];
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
}

// Boot
if (isStaticHost()) {
  const homeLink = $("hostedHomeLink");
  if (homeLink) homeLink.hidden = false;
}
// Upgrade stale saved xOffset=0 on self-lam cartridges when user has not manually overridden offset.
if (!state.print.userSetOffset) {
  const bootSup = getDesignSupply();
  if (bootSup.defaultXOffset && Number(state.print.xOffset) !== Number(bootSup.defaultXOffset)) {
    state.print.xOffset = Number(bootSup.defaultXOffset);
    saveOffsetsForSupply(bootSup);
    persistState();
  }
}
setThemeSyncMode(state.themeMode);
hydrateLogoImage();
populateSelectOptions();
bindEvents();
syncControlsFromState();
updateUndoButtons();
renderPrinterStatus();
renderAll();
loadTemplates();

// Warm up barcode engine in the background so switching to Barcode / QR renders immediately.
loadBrowserBwipJs()
  .then(() => {
    if (state.mode === "barcode") renderCanvasOnly();
  })
  .catch(() => {});

// Automatically retry connecting to a previously paired M211 when the app opens.
if (bridge.hasPreviousPrinter()) {
  bridge.tryStartupReconnect();
}
