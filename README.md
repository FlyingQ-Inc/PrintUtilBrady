# Brady M211 Labels

Cross-platform desktop label designer and Bluetooth print studio for the **Brady M211** label printer, built with Brady's official `@bradycorporation/brady-web-sdk` (v3.3.4, telemetry disabled) over Web Bluetooth.

Designed for telecom, datacom, and electrical field crews who want full desktop keyboard/spreadsheet workflows (direct `.xlsx` import, A-end / B-end cable reversal, selective batch reprinting, and minimal tape waste) without needing Brady's mobile-only Express Labels app.

## Features

- **Direct Brady M211 BLE Connection**:
  - Bluetooth discovery with SDK-managed M211 ownership persistence, startup reconnect prompt/retry, and a 2-second **Connection Lost** watchdog with 1-click Reconnect.
  - **Live Cartridge Acknowledgement Card**: Displays detected cartridge SKU, Y-number, printable zone geometry, battery/AC status, firmware version, and a collapsible raw M211 telemetry inspector.
  - **Tape Remaining Gauge & Low-Tape Print Stop**: Color-coded gauge in the top bar and cartridge card estimating remaining labels using M211's actual `0.87"` continuous cut overhead, with an automatic print stop at **≤ 4 labels remaining** (configurable).
  - **Stop Print (`Esc`)**: Cancel active multi-label print jobs cleanly between cable pairs/steps while keeping unprinted labels selected for easy resume.
- **5 Label Guides**:
  - **Text**: Multi-line, balanced single-line no-wrap auto-scaling (capped at `1.38×` ratio between lines so shorter lines scale up without dwarfing longer lines), optional balanced word-wrap, ink-tight horizontal trimming on Auto Length, borders, 0°/90° rotation, inverted banners, and per-label layout overrides (`★`).
  - **Wire Wrap**: Cable OD & gauge presets (Cat6/5e, Fiber, 12–18 AWG, RG6, Power), auto-calculated wrap length, 360° repeating lines, and self-laminating printable-zone preview.
  - **Cable Flag**: T-Flag and P-Flag (180° back wing), mirrored or independent From/To wings, and center fold alignment ticks.
  - **Patch Panel**: Exact mm port pitch (6–40 mm), group gaps (e.g., 4×6-port blocks), dividers, auto-numbering or custom lists, and optional VLAN/sub-line.
  - **Terminal Block**: DIN-rail pitch chips (`5.08`–`10.0 mm`), vertical/horizontal orientation, dividers, and sequential or custom lists.
- **Single-Label & Batch Cable-End Reversal (`A→B` & `B→A`)**:
  - **Single-Label A/B Cable Ends**: In **Single** mode for **Text**, **Wire Wrap**, and **Cable Flag**, check **Print A/B cable ends** to automatically emit both `[A]` and `[B⇄]` labels (swapping the first two lines while keeping later lines intact, or swapping Flag Face A and Face B when Mirror is off) with inline validation and linked pair selection.
- **Excel (`.xlsx`) & CSV Batch Workflows**:
  - **Native `.xlsx` Multi-Sheet Import**: Parsed inside a bounded Node `worker_threads` worker (`read-excel-file`, 4s timeout, 128 MB memory cap) with worksheet picker and one-click **Clear**.
  - **Line 1 / Line 2 Column Picker**: Dropdowns show Row 1 sample values alongside headers, optional prefixes, and quick `⇄ Swap`.
  - **Batch Reverse for Other End of Cable (`A→B` & `B→A`)**: Automatically generates both cable ends across imported spreadsheets (Paired `A→B, B→A` or Grouped `All A-Ends, then All B-Ends`) and links each pair by `pairId` so checking a cable selects both ends together.
  - **Selective Batch Printing (up to 500 labels)**: Per-item checkboxes, live search filter + **Select Filtered**, print-dialog range picker (`1-4, 8, 12-15`), `All` / `None`, and an expandable multi-column checklist for 80+ label sites.
- **Serialization & Templates**:
  - `{seq}` and secondary `{seq2}` (Numeric, A–Z, a–z, Hex; parallel or nested).
  - Atomic persistent template storage (`~/.local/share/m211-labels/templates.json` on Linux, `%USERPROFILE%\.local\share\m211-labels\templates.json` on Windows), undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z`), and offline 203 dpi 1-bit PNG export (`Ctrl+E`).

## Hardware Calibration Notes (`M21-750-427`)

Verified directly on a physical **Brady M211** (`firmware 1.0.1053703`) with **`M21-750-427`** (`0.75"` continuous self-laminating vinyl, Y# `4900649`):
- **Cross-tape alignment (`X = -0.12"`):** Brady SDK v3.3.4 maps `xOffset` across the tape width (Up/Down) and `yOffset` along the tape length (Left/Right). `M21-750-427` auto-applies `X = -0.12"` to center text dead-on inside the white printable band (adjustable anytime under **Print Position Offset**).
- **Printable band rendering:** `M21-750-427` reports a `0.255"` (`52 px @ 203 dpi`) SDK printable zone; `forPrint` crops strictly to the printable zone height and trims empty horizontal margins down to `~0.03"` per side so labels stay compact and readable.
- **Cut / Tape Modes:** `Cut Each Label (Stoppable)` sends cable pairs via native `printBitmaps()` to cut cleanly between every label; `Save Tape — Chain & Cut at End` (`EndOfJob`) and `Save Tape — No Tail Feed` (`Never`) minimize continuous-tape cutter waste on long runs.
- **SDK `isSupplyValid` quirk:** SDK v3.3.4 leaves `isSupplyValid: false` on M211 even with genuine cartridges; the bridge derives validity from detected supply telemetry and active status errors.

## Running on Linux (Omarchy / Arch / Ubuntu)

Requires Node.js 18+, BlueZ (`bluez`), and Chromium or Google Chrome.

```bash
npm install
./bin/m211-labels
```

On Omarchy, **Brady M211 Labels** is installed in `~/.local/bin/m211-labels` and the desktop app launcher (`Super + Space`), with live theme sync from `~/.local/state/omarchy/current/theme/colors.toml`.

## Running Zero-Install in Browser (Windows, macOS, Linux)

Open **[https://flyingqforge.com/apps/m211-labels/](https://flyingqforge.com/apps/m211-labels/)** in **Google Chrome** or **Microsoft Edge**.

- **100% client-side:** `.xlsx` spreadsheets are parsed directly in your browser (`read-excel-file/browser`), templates save to `localStorage`, and printing talks directly to your M211 over Web Bluetooth. Nothing is uploaded to any server.
- To rebuild the static HTTPS bundle locally:
  ```bash
  npm run build:static
  # or into a custom output directory:
  node scripts/build-static.mjs --out /path/to/docs/apps/m211-labels
  ```

## Running Locally on Windows 10 / 11

Web Bluetooth works **out of the box** in Google Chrome and Microsoft Edge on Windows 10/11 (no extra flags required). If you prefer running locally instead of the hosted HTTPS web app:

1. Install [Node.js (LTS)](https://nodejs.org/) and ensure Bluetooth is enabled in Windows Settings.
2. Clone or copy this folder and run once in PowerShell / Command Prompt:
   ```powershell
   npm install
   ```
3. Double-click **`bin\m211-labels.bat`** (or run `npm start` and open `http://127.0.0.1:41211` in Chrome or Edge).
4. Click **Connect M211**, select your printer in the browser Bluetooth picker, and click **Pair**.

> **M211 Bluetooth Ownership Tip:** If the M211 Bluetooth LED is solid blue because your phone still holds ownership, press and hold the M211 power button for **5 seconds** to release ownership, then click **Connect M211**.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+P` | Print selected labels to M211 |
| `Esc` | Stop active print job after current label/pair |
| `Ctrl+E` | Export active label as 203 dpi thermal PNG |
| `Ctrl+S` | Save current design as a template |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo |
| `Alt+1` – `Alt+5` | Switch label guide mode |
| `Alt+←` / `Alt+→` | Previous / Next label in batch |
| `?` | Toggle shortcuts overlay |

## Verification & Hardening

```bash
npm test
```

Includes 21 automated unit and integration tests covering sequence/CSV/Excel parsing, static browser runtime & `localStorage` templates, single-label and batch cable-end pair reversal, range selection, M211 supply telemetry & `0.87"` tape-remaining math, concurrent atomic template writes, corrupt store preservation, localhost same-port origin enforcement, and bounded sparse-workbook `.xlsx` parsing. Hardened through two read-only Codex adversarial audits.
