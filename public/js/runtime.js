// Runtime adapter allowing PrintUtilBrady to run identically against either:
// 1. Local Node backend (http://127.0.0.1:41211 with optional Omarchy theme sync & local files)
// 2. Pure static HTTPS hosting (e.g. GitHub Pages on flyingqforge.com) using
//    browser localStorage for templates and client-side read-excel-file / bwip-js.

const LOCAL_TEMPLATES_KEY = "printutilbrady_templates_v1";
const LEGACY_LOCAL_TEMPLATES_KEY = "m211_labels_templates_v1";
const MAX_LOCAL_TEMPLATES = 100;
const MAX_XLSX_BYTES = 15 * 1024 * 1024;
const MAX_SHEETS = 20;
const MAX_ROWS_PER_SHEET = 2000;
const MAX_COLS = 64;
const MAX_CSV_CHARS = 2 * 1024 * 1024;

let xlsxLoaderPromise = null;
let bwipLoaderPromise = null;

export function isStaticHost(env = {}) {
  const doc = env.document ?? (typeof document !== "undefined" ? document : null);
  const loc = env.location ?? (typeof window !== "undefined" ? window.location : null);

  if (doc) {
    const meta = doc.querySelector?.(
      'meta[name="printutilbrady-runtime"], meta[name="m211-runtime"]'
    );
    const content = meta?.getAttribute?.("content")?.trim().toLowerCase();
    if (content === "static") return true;
    if (content === "local") return false;
  }

  if (loc && typeof loc.hostname === "string" && loc.hostname) {
    const host = loc.hostname.toLowerCase();
    const isLoopback =
      host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
    if (!isLoopback) return true;
  }

  return false;
}

function getStorage(storageOverride) {
  if (storageOverride) return storageOverride;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function readLocalTemplates(storageOverride) {
  const storage = getStorage(storageOverride);
  if (!storage) return [];
  try {
    const raw = storage.getItem(LOCAL_TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
    const legacy = storage.getItem(LEGACY_LOCAL_TEMPLATES_KEY);
    if (!legacy) return [];
    const parsedLegacy = JSON.parse(legacy);
    if (Array.isArray(parsedLegacy)) {
      try {
        storage.setItem(LOCAL_TEMPLATES_KEY, JSON.stringify(parsedLegacy.slice(0, MAX_LOCAL_TEMPLATES)));
      } catch {
        // Ignore migration write errors.
      }
      return parsedLegacy;
    }
    return [];
  } catch {
    return [];
  }
}

export function writeLocalTemplates(templates, storageOverride) {
  const storage = getStorage(storageOverride);
  if (!storage) {
    throw new Error("Browser localStorage is unavailable.");
  }
  const trimmed = templates.slice(0, MAX_LOCAL_TEMPLATES);
  try {
    storage.setItem(LOCAL_TEMPLATES_KEY, JSON.stringify(trimmed));
  } catch (err) {
    throw new Error(
      err?.name === "QuotaExceededError"
        ? "Browser storage is full. Delete an older template and try again."
        : err?.message || "Failed to save templates to browser storage."
    );
  }
  return trimmed;
}

function makeTemplateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `tpl_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `tpl_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

export async function fetchTemplates({ staticMode = isStaticHost(), storage } = {}) {
  if (staticMode) {
    return readLocalTemplates(storage);
  }
  const res = await fetch("/api/templates");
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.templates) ? data.templates : [];
}

export async function saveTemplateRecord(
  { name, mode, state, id },
  { staticMode = isStaticHost(), storage } = {}
) {
  const trimmedName = String(name || "").trim();
  if (!trimmedName || !state || typeof state !== "object" || Array.isArray(state)) {
    throw new Error("Template requires a non-empty name and state object.");
  }

  if (staticMode) {
    const existing = readLocalTemplates(storage);
    const record = {
      id: typeof id === "string" && id.trim() ? id.trim() : makeTemplateId(),
      name: trimmedName,
      mode: mode || state.mode || "text",
      state,
      updatedAt: new Date().toISOString(),
    };
    const next = existing.filter(
      (t) => t.id !== record.id && String(t.name || "").toLowerCase() !== trimmedName.toLowerCase()
    );
    next.unshift(record);
    return writeLocalTemplates(next, storage);
  }

  const res = await fetch("/api/templates", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, name: trimmedName, mode, state }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(errData?.error || `Failed to save template (${res.status}).`);
  }
  const data = await res.json();
  return Array.isArray(data.templates) ? data.templates : [];
}

export async function deleteTemplateRecord(id, { staticMode = isStaticHost(), storage } = {}) {
  if (staticMode) {
    const existing = readLocalTemplates(storage);
    const next = existing.filter((t) => t.id !== id);
    return writeLocalTemplates(next, storage);
  }

  const res = await fetch(`/api/templates/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(errData?.error || `Failed to delete template (${res.status}).`);
  }
  const data = await res.json();
  return Array.isArray(data.templates) ? data.templates : [];
}

function formatCell(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  }
  return String(value);
}

function escapeCsvCell(value) {
  const str = formatCell(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function convertWorkbookSheetsToCsv(rawSheets, limits = {}) {
  const maxSheets = limits.maxSheets ?? MAX_SHEETS;
  const maxRowsPerSheet = limits.maxRowsPerSheet ?? MAX_ROWS_PER_SHEET;
  const maxColsLimit = limits.maxCols ?? MAX_COLS;
  const maxCsvChars = limits.maxCsvChars ?? MAX_CSV_CHARS;

  if (!Array.isArray(rawSheets) || rawSheets.length === 0) {
    throw new Error("Workbook contains no readable worksheets.");
  }

  const sheets = [];
  let totalChars = 0;

  for (const sheetObj of rawSheets.slice(0, maxSheets)) {
    const name = String(sheetObj?.sheet || `Sheet${sheets.length + 1}`);
    const data = Array.isArray(sheetObj?.data) ? sheetObj.data : [];

    const nonEmpty = [];
    let maxCols = 0;
    for (const row of data) {
      if (nonEmpty.length >= maxRowsPerSheet) break;
      if (!Array.isArray(row)) continue;
      const sliced = row.slice(0, maxColsLimit);
      let lastNonEmpty = -1;
      for (let i = 0; i < sliced.length; i++) {
        if (formatCell(sliced[i]).trim() !== "") lastNonEmpty = i;
      }
      if (lastNonEmpty === -1) continue;
      maxCols = Math.max(maxCols, lastNonEmpty + 1);
      nonEmpty.push(sliced);
    }

    const csvLines = nonEmpty.map((r) => {
      const padded = Array.from({ length: maxCols }, (_, i) => escapeCsvCell(r[i]));
      return padded.join(",");
    });
    const csv = csvLines.join("\n");
    totalChars += csv.length;
    if (totalChars > maxCsvChars) {
      throw new Error("Spreadsheet text output exceeds 2 MB safety limit.");
    }

    sheets.push({
      name,
      rowCount: nonEmpty.length,
      colCount: maxCols,
      truncatedRows: data.length > maxRowsPerSheet,
      csv,
    });
  }

  return { sheets };
}

function loadBrowserXlsxReader() {
  if (typeof window !== "undefined" && typeof window.readXlsxFile === "function") {
    return Promise.resolve(window.readXlsxFile);
  }
  if (!xlsxLoaderPromise) {
    xlsxLoaderPromise = new Promise((resolve, reject) => {
      if (typeof document === "undefined") {
        reject(new Error("Browser document is unavailable for .xlsx parsing."));
        return;
      }
      const script = document.createElement("script");
      script.src = "./vendor/read-excel-file.min.js";
      script.async = true;
      script.onload = () => {
        if (typeof window.readXlsxFile === "function") {
          resolve(window.readXlsxFile);
        } else {
          xlsxLoaderPromise = null;
          reject(new Error("Excel parser script loaded without readXlsxFile global."));
        }
      };
      script.onerror = () => {
        xlsxLoaderPromise = null;
        reject(new Error("Could not load client-side Excel (.xlsx) parser."));
      };
      document.head.appendChild(script);
    });
  }
  return xlsxLoaderPromise;
}

export function loadBrowserBwipJs() {
  if (typeof window !== "undefined" && window.bwipjs && typeof window.bwipjs.toCanvas === "function") {
    return Promise.resolve(window.bwipjs);
  }
  if (!bwipLoaderPromise) {
    bwipLoaderPromise = new Promise((resolve, reject) => {
      if (typeof document === "undefined") {
        reject(new Error("Browser document is unavailable for barcode rendering."));
        return;
      }
      const script = document.createElement("script");
      script.src = "./vendor/bwip-js-min.js";
      script.async = true;
      script.onload = () => {
        if (window.bwipjs && typeof window.bwipjs.toCanvas === "function") {
          resolve(window.bwipjs);
        } else {
          bwipLoaderPromise = null;
          reject(new Error("Barcode script loaded without bwipjs global."));
        }
      };
      script.onerror = () => {
        bwipLoaderPromise = null;
        reject(new Error("Could not load barcode renderer (bwip-js)."));
      };
      document.head.appendChild(script);
    });
  }
  return bwipLoaderPromise;
}

export async function parseBinarySpreadsheet(file, { staticMode = isStaticHost() } = {}) {
  const lowerName = String(file?.name || "").toLowerCase();
  if (file?.size > MAX_XLSX_BYTES) {
    throw new Error("Spreadsheet exceeds 15 MB limit.");
  }

  if (staticMode) {
    if (/\.(xls|xlsb|ods)$/i.test(lowerName)) {
      throw new Error("Legacy .xls/.xlsb/.ods files are not supported in browser mode. Save as .xlsx or .csv first.");
    }
    const readXlsx = await loadBrowserXlsxReader();
    const rawSheets = await readXlsx(file);
    return convertWorkbookSheetsToCsv(rawSheets);
  }

  const buf = await file.arrayBuffer();
  const res = await fetch("/api/spreadsheet/parse", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: buf,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || `Import failed (${res.status})`);
  }
  return data;
}
