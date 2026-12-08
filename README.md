# PrintUtilBrady

Cross-platform desktop and browser label studio for the **Brady M211** Bluetooth label printer, built on Brady's official `@bradycorporation/brady-web-sdk` (v3.3.4, analytics disabled) over Web Bluetooth with a warm **Dark Earth Tones** workspace.

Designed for telecom, datacom, and electrical field crews who want full Brady Express Labels parity plus desktop keyboard/spreadsheet workflows (native `.BWS`/`.BWT` import from OneDrive, `.xlsx`/`.csv` cutsheets, A/B cable-end reversal, barcodes/QR, cartridge-swap protection, and minimal tape waste).

## Features

- **Cartridge-Swap Detection & Non-Blocking Overrides**:
  - Separates your **Design Target Cartridge** from the **Physical Loaded M211 Cartridge** so swapping cartridges mid-session never silently corrupts a layout or leaks `X = -0.12"` calibration offsets onto a different tape.
  - Pops a side-by-side **New Cartridge Detected** dialog offering **Adapt to New Cartridge** (1-click undoable via `Ctrl+Z`) or **Cancel (Keep Current Design)**.
  - **Never permanently locks you out from printing**: cartridge mismatches, geometry warnings, and the 4-label low-tape pause warn clearly about adverse effects while always offering explicit overrides, including **Override: Print Next Pair (2 labels)** on low tape so you can finish a roll safely pair-by-pair.
  - Accurately parses M211 hardware alerts (`HeadOpen`, `SubstrateOut`, `InvalidMedia`, `CutError`, `FeedError`), wide self-lam cartridges (`1.00"`–`1.50"`), die-cut self-lam, and PermaSleeve geometry.
- **Dark Earth Tones UI, Prominent Text Entry & Label-Only Zoom**:
  - Default **Dark Earth Tones** palette (warm charcoal/umber surfaces, parchment text, desert ochre and sage accents) with opt-in Omarchy desktop theme sync in local mode.
  - Full-width **Label Content Editor** right on the center stage below the live preview with instant `{seq}`, `{seq2}`, `{date}`, `{time}`, and `{iso-date}` insert chips.
  - Independent **Label-Area Zoom** (`25%`–`400%` slider, `−`/`+`/`100%`/`Fit`, cursor-anchored `Ctrl+Wheel`, `Ctrl+=`/`-`/`0`, and drag-to-pan) that zooms only the label preview without scaling the outer UI chrome.
- **Native Brady `.BWS`/`.BWT` & OneDrive File Import**:
  - Built-in pure-JS `brcudf2bin` parser reads real **Brady Express Labels** `.BWS` / `.BWT` files client-side (extracting cartridge SKU/geometry, print options, embedded PNG thumbnail, and all labels).
  - Opens `.BWS`, `.BWT`, `.pub.json` projects, `.xml` custom parts, `.xlsx`, `.csv`, `.tsv`, `.txt`, and `.pdf` via local/OneDrive folder picker (File System Access API remembers your OneDrive folder) or optional Microsoft OneDrive Cloud Picker.
- **10 Label Guides (Express Labels Parity)**:
  - **Text** (multi-line, balanced no-wrap scaling, symbols/icons, monochrome Floyd-Steinberg dithered logo upload, borders, 0°/90° rotation, inverted banner)
  - **Wire Wrap** (cable OD/gauge presets, 360° repeats, self-lam printable zone preview)
  - **Cable Flag** (T-Flag & P-Flag 180° back wing, center fold ticks)
  - **Barcode / QR** (Code 128, Code 39, QR Code, DataMatrix, Interleaved 2 of 5, UPC-A, EAN-13, Codabar, PDF417, Aztec, GS1-128, MSI Plessey via `bwip-js`)
  - **Patch Panel** (exact mm pitch, group gaps, dividers, auto-numbering or custom lists)
  - **Terminal Block / Punch-Down** (DIN-rail pitches plus `66 Block`, `BIX`, and `110 Block` presets)
  - **Breaker Box** (US `1.0"`, QO `0.75"`, and `18mm` DIN pole pitch, Odd/Even/Sequential/Custom numbering)
  - **Heat-Shrink Sleeve** (PermaSleeve B-342 layout with A/B reversal)
  - **Pipe Marker** (flow arrows left/right/both, contents + sub-line, optional invert)
  - **Safety Sign** (`WARNING`, `DANGER`, `CAUTION`, `NOTICE`, `DC POWER`, `FIBER OPTIC` header + vector hazard symbol)
- **Batch, A/B Cable Reversal & Persistence**:
  - Single-label and batch A/B cable-end reversal (`A→B` & `B→A`), selective printing (checkboxes, search, range picker), atomic disk template storage (`~/.local/share/PrintUtilBrady/templates.json` with automatic migration from legacy `m211-labels`), undo/redo, and 203 dpi PNG export.

## Running on Linux (Omarchy / Arch / Ubuntu)

Requires Node.js 18+, BlueZ (`bluez`), and Chromium or Google Chrome.

```bash
npm install
./bin/PrintUtilBrady
```

Installed on Omarchy at `~/.local/bin/PrintUtilBrady` and the desktop launcher (`Super + Space`).

## Running Zero-Install in Browser (Windows, macOS, Linux)

Open **[https://flyingqforge.com/apps/printutilbrady/](https://flyingqforge.com/apps/printutilbrady/)** in **Google Chrome** or **Microsoft Edge**.

- **100% client-side:** `.BWS`/`.BWT`, `.xlsx`, barcodes (`bwip-js`), and Web Bluetooth printing all run directly in your browser. Nothing is uploaded to any server.
- Rebuild the static HTTPS bundle locally:
  ```bash
  npm run build:static
  # or into a custom directory:
  node scripts/build-static.mjs --out /path/to/docs/apps/printutilbrady
  ```

## Running Locally on Windows 10 / 11

1. Install [Node.js (LTS)](https://nodejs.org/) and enable Bluetooth.
2. Run `npm install` once in the project folder.
3. Double-click **`bin\PrintUtilBrady.bat`** (or run `npm start` and open `http://127.0.0.1:41211` in Chrome or Edge).

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+P` | Print selected labels to M211 |
| `Esc` | Stop active print job after current label/pair |
| `Ctrl+O` | Open `.BWS`, `.BWT`, `.pub.json`, `.xlsx`, `.csv`, or `.pdf` |
| `Ctrl+E` | Export active label as 203 dpi thermal PNG |
| `Ctrl+S` | Save current design as a template |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Zoom label preview area only (also `Ctrl+Wheel`) |
| `Alt+1` – `Alt+5` | Switch primary label guide modes |
| `Alt+←` / `Alt+→` | Previous / Next label in batch |
| `?` | Toggle shortcuts overlay |

## Verification

```bash
npm test
npm run build:static
```
