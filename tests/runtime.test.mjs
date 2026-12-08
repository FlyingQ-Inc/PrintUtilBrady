import test from "node:test";
import assert from "node:assert/strict";
import {
  isStaticHost,
  fetchTemplates,
  saveTemplateRecord,
  deleteTemplateRecord,
  convertWorkbookSheetsToCsv,
} from "../public/js/runtime.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("isStaticHost detects meta override and non-loopback hostnames", () => {
  const makeDoc = (content) => ({
    querySelector: () => (content ? { getAttribute: () => content } : null),
  });

  assert.equal(isStaticHost({ document: makeDoc("static"), location: { hostname: "127.0.0.1" } }), true);
  assert.equal(isStaticHost({ document: makeDoc("local"), location: { hostname: "flyingqforge.com" } }), false);
  assert.equal(isStaticHost({ document: makeDoc(null), location: { hostname: "flyingqforge.com" } }), true);
  assert.equal(isStaticHost({ document: makeDoc(null), location: { hostname: "127.0.0.1" } }), false);
  assert.equal(isStaticHost({ document: makeDoc(null), location: { hostname: "localhost" } }), false);
});

test("static mode templates persist, deduplicate by name, delete, and survive corrupt storage", async () => {
  const storage = createMemoryStorage();
  assert.deepEqual(await fetchTemplates({ staticMode: true, storage }), []);

  const after1 = await saveTemplateRecord(
    { name: "Cat6 Self-Lam", mode: "text", state: { mode: "text", supplyPresetId: "M21-750-427" } },
    { staticMode: true, storage }
  );
  assert.equal(after1.length, 1);
  assert.equal(after1[0].name, "Cat6 Self-Lam");

  // Case-insensitive overwrite keeps list clean
  const after2 = await saveTemplateRecord(
    { name: "cat6 self-lam", mode: "wire-wrap", state: { mode: "wire-wrap" } },
    { staticMode: true, storage }
  );
  assert.equal(after2.length, 1);
  assert.equal(after2[0].mode, "wire-wrap");

  const after3 = await saveTemplateRecord(
    { name: "Patch Panel 24", mode: "patch-panel", state: { mode: "patch-panel" } },
    { staticMode: true, storage }
  );
  assert.equal(after3.length, 2);

  const afterDel = await deleteTemplateRecord(after3[0].id, { staticMode: true, storage });
  assert.equal(afterDel.length, 1);

  // Corrupt JSON degrades gracefully to empty list
  storage.setItem("printutilbrady_templates_v1", "{bad json");
  assert.deepEqual(await fetchTemplates({ staticMode: true, storage }), []);

  // Legacy m211_labels_templates_v1 migrates automatically when new key is absent
  const legacyStorage = createMemoryStorage();
  legacyStorage.setItem(
    "m211_labels_templates_v1",
    JSON.stringify([{ id: "legacy_1", name: "Old Template", mode: "text", state: { mode: "text" } }])
  );
  const migrated = await fetchTemplates({ staticMode: true, storage: legacyStorage });
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].name, "Old Template");
  assert.ok(legacyStorage.getItem("printutilbrady_templates_v1"));
});

test("convertWorkbookSheetsToCsv escapes quotes, formats dates, strips blank rows, and enforces limits", () => {
  const result = convertWorkbookSheetsToCsv([
    {
      sheet: "Cutsheet",
      data: [
        ["Cable", "From", "To", "Installed"],
        ["", "", "", ""],
        ["C-01", 'Rack "A", Port 1', "AP-01", new Date("2026-12-06T00:00:00.000Z")],
      ],
    },
  ]);

  assert.equal(result.sheets.length, 1);
  assert.equal(result.sheets[0].name, "Cutsheet");
  assert.equal(result.sheets[0].rowCount, 2);
  assert.equal(result.sheets[0].colCount, 4);
  assert.equal(
    result.sheets[0].csv,
    'Cable,From,To,Installed\nC-01,"Rack ""A"", Port 1",AP-01,2026-12-06'
  );

  assert.throws(() => convertWorkbookSheetsToCsv([]), /no readable worksheets/i);
  assert.throws(
    () =>
      convertWorkbookSheetsToCsv(
        [{ sheet: "Huge", data: [["a".repeat(200)]] }],
        { maxCsvChars: 50 }
      ),
    /safety limit/i
  );
});
