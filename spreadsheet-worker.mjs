import { parentPort, workerData } from "node:worker_threads";
import readXlsxFile from "read-excel-file/node";

const MAX_SHEETS = 20;
const MAX_ROWS_PER_SHEET = 2000;
const MAX_COLS = 64;
const MAX_CSV_CHARS = 2 * 1024 * 1024;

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

async function run() {
  const buffer = Buffer.from(workerData.buffer);
  const rawSheets = await readXlsxFile(buffer);
  if (!Array.isArray(rawSheets) || rawSheets.length === 0) {
    throw new Error("Workbook contains no readable worksheets.");
  }

  const sheets = [];
  let totalChars = 0;

  for (const sheetObj of rawSheets.slice(0, MAX_SHEETS)) {
    const name = String(sheetObj.sheet || `Sheet${sheets.length + 1}`);
    const data = Array.isArray(sheetObj.data) ? sheetObj.data : [];

    const nonEmpty = [];
    let maxCols = 0;
    for (const row of data) {
      if (nonEmpty.length >= MAX_ROWS_PER_SHEET) break;
      if (!Array.isArray(row)) continue;
      const sliced = row.slice(0, MAX_COLS);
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
    if (totalChars > MAX_CSV_CHARS) {
      throw new Error("Spreadsheet text output exceeds 2 MB safety limit.");
    }

    sheets.push({
      name,
      rowCount: nonEmpty.length,
      colCount: maxCols,
      truncatedRows: data.length > MAX_ROWS_PER_SHEET,
      csv,
    });
  }

  parentPort.postMessage({ ok: true, sheets });
}

run().catch((err) => {
  parentPort.postMessage({
    ok: false,
    error: err?.message || "Failed to parse .xlsx workbook.",
  });
});
