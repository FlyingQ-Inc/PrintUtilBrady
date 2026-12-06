import BradySdk from "brady-web-sdk";
import { normalizePercentage } from "./supplies.js";
import { isStaticHost } from "./runtime.js";

// Installed Brady Web SDK v3.3.4 manages M211 ownership persistence under this key.
const SDK_OWNERSHIP_STORAGE_KEY = "ownershipID";
const LEGACY_OWNERSHIP_STORAGE_KEY = "m211_labels_ownership_id";
const LAST_PRINTER_STORAGE_KEY = "m211_last_printer_name";

// M211-supported cut option values from Brady Web SDK API documentation.
export const CUT_OPTIONS = {
  EndOfJob: 0,
  EndOfLabel: 1,
  Never: 2,
  UsePrinterSettings: 4,
};

export class M211Bridge {
  constructor(onChange) {
    this.onChange = typeof onChange === "function" ? onChange : () => {};
    this.sdk = null;
    this.initError = null;
    this.busy = false;
    this.printing = false;
    this.cancelRequested = false;
    this.lastActionMessage = "";
    this.lastActionLevel = "info";
    this.lastSupplyKey = "";
    this.wasConnected = false;
    this.intentionalDisconnect = false;
    this.connectionLost = false;
    this.pendingReconnect = false;
    this.lastPrinterName = this.getLastPrinterName();
    this._watchdogTimer = null;

    try {
      // Pass false as second arg to opt out of SDK analytics telemetry.
      this.sdk = new BradySdk((changedProps) => {
        const snap = this.getSnapshot();
        this._handleConnectivityTransition(snap);
        this._checkSupplyAcknowledgement(snap);
        this.onChange(this.getSnapshot(), changedProps || []);
      }, false);

      // Watchdog catches silent Bluetooth drops (power off, out of range, sleep)
      // and reconciles silent recovery if the SDK reconnects without a callback.
      if (typeof setInterval === "function") {
        this._watchdogTimer = setInterval(() => {
          if (!this.sdk) return;
          const nowConnected = Boolean(this.sdk.isConnected && this.sdk.isConnected());
          if (this.wasConnected && !nowConnected && !this.intentionalDisconnect) {
            this._markConnectionLost();
          } else if (!this.wasConnected && nowConnected) {
            const snap = this.getSnapshot();
            this._handleConnectivityTransition(snap);
            this._checkSupplyAcknowledgement(snap);
            this.onChange(this.getSnapshot(), ["reconnected"]);
          }
        }, 2000);
      }
    } catch (err) {
      this.initError = err?.message || String(err);
    }
  }

  getLastPrinterName() {
    try {
      return localStorage.getItem(LAST_PRINTER_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  }

  saveLastPrinterName(name) {
    this.lastPrinterName = name || "";
    try {
      if (name) localStorage.setItem(LAST_PRINTER_STORAGE_KEY, String(name));
      else localStorage.removeItem(LAST_PRINTER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  hasPreviousPrinter() {
    return Boolean(this.getSavedOwnershipId() || this.getLastPrinterName());
  }

  _markConnectionLost() {
    this.wasConnected = false;
    this.connectionLost = true;
    this.pendingReconnect = true;
    this.lastSupplyKey = "";
    const label = this.lastPrinterName || "Brady M211";
    this.lastActionMessage = `Connection lost to ${label}. Check printer power or Bluetooth range, then click Reconnect.`;
    this.lastActionLevel = "error";
    this.onChange(this.getSnapshot(), ["connectionLost"]);
  }

  _handleConnectivityTransition(snap) {
    if (snap.connected) {
      this.wasConnected = true;
      this.connectionLost = false;
      this.pendingReconnect = false;
      this.intentionalDisconnect = false;
      if (snap.printerName) {
        this.saveLastPrinterName(snap.printerName);
      }
    } else if (this.wasConnected && !this.intentionalDisconnect) {
      this._markConnectionLost();
    }
  }

  _reportTelemetry(snap, extra = {}) {
    if (isStaticHost() || typeof fetch !== "function") return;
    fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ snapshot: snap, ...extra }),
    }).catch(() => {});
  }

  _checkSupplyAcknowledgement(snap) {
    if (!snap.connected) {
      this.lastSupplyKey = "";
      return;
    }
    const hasSupply = Boolean(
      snap.supplyName ||
        snap.supplyYNumber ||
        snap.supplyDimensions ||
        snap.supplyWidth > 0 ||
        snap.supplyHeight > 0
    );
    if (!hasSupply) return;
    const key = [
      snap.supplyName,
      snap.supplyYNumber,
      snap.supplyDimensions,
      snap.supplyWidth,
      snap.supplyHeight,
      snap.mediaIsDieCut,
      snap.isSupplyValid,
    ].join("|");
    if (key === this.lastSupplyKey) return;
    this.lastSupplyKey = key;
    this._reportTelemetry(snap);

    const name = snap.supplyName || snap.supplyYNumber || "M211 Cartridge";
    const dims =
      snap.supplyDimensions ||
      (snap.supplyWidth > 0
        ? `${snap.supplyWidth}"${snap.supplyHeight > 0 ? ` × ${snap.supplyHeight}"` : ""}`
        : "");
    const rem =
      snap.supplyRemainingPercentage != null
        ? ` · ${snap.supplyRemainingPercentage}% left`
        : "";
    const kind = snap.mediaIsDieCut ? "Die-Cut" : "Continuous";
    const statusErr = /no.?supply|invalid.?supply|missing/i.test(
      `${snap.status} ${snap.message} ${snap.errorSeverity}`
    );
    if (statusErr) {
      this.lastActionMessage = `Cartridge warning: ${name} reported invalid or missing.`;
      this.lastActionLevel = "warning";
    } else {
      this.lastActionMessage = `Cartridge acknowledged: ${name}${dims ? ` (${dims} ${kind})` : ` (${kind})`}${rem}`;
      this.lastActionLevel = "success";
    }
  }

  getSavedOwnershipId() {
    try {
      return localStorage.getItem(SDK_OWNERSHIP_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  }

  clearOwnershipId() {
    try {
      localStorage.removeItem(SDK_OWNERSHIP_STORAGE_KEY);
      localStorage.removeItem(LEGACY_OWNERSHIP_STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }

  async isBluetoothSupported() {
    if (!this.sdk) return false;
    try {
      const sdkCheck = await this.sdk.isSupportedBrowser();
      return Boolean(sdkCheck && typeof navigator !== "undefined" && navigator.bluetooth);
    } catch {
      return Boolean(typeof navigator !== "undefined" && navigator.bluetooth);
    }
  }

  getSnapshot() {
    const sdk = this.sdk;
    const connected = Boolean(sdk && sdk.isConnected && sdk.isConnected());
    return {
      sdkReady: Boolean(sdk),
      initError: this.initError,
      connected,
      connectionLost: this.connectionLost,
      pendingReconnect: this.pendingReconnect,
      lastPrinterName: this.lastPrinterName,
      busy: this.busy,
      printing: this.printing,
      cancelRequested: this.cancelRequested,
      ownershipIdSaved: Boolean(this.getSavedOwnershipId()),
      status: connected
        ? sdk.status || "Connected"
        : this.connectionLost
          ? "Connection Lost"
          : "Disconnected",
      printerName: connected ? sdk.printerName || "Brady M211" : "",
      printerModel: connected ? sdk.printerModel || "M211" : "",
      firmwareVersionNumber: connected
        ? typeof sdk.firmwareVersionNumber === "object"
          ? sdk.firmwareVersionNumber?.value || ""
          : String(sdk.firmwareVersionNumber || "")
        : "",
      batteryLevelPercentage: connected
        ? normalizePercentage(sdk.batteryLevelPercentage)
        : null,
      isAcConnected: connected ? Boolean(sdk.isAcConnected) : false,
      autoShutoffTimeInMinutes: connected
        ? sdk.autoShutoffTimeInMinutes ?? null
        : null,
      supplyName: connected ? sdk.supplyName || "" : "",
      supplyYNumber: connected ? sdk.supplyYNumber || "" : "",
      supplyRemainingPercentage: connected
        ? normalizePercentage(sdk.supplyRemainingPercentage)
        : null,
      // On M211, SDK v3.3.4 leaves isSupplyValid false even when a genuine cartridge is loaded;
      // derive validity from whether a real cartridge is detected and no supply error is active.
      isSupplyValid: connected
        ? Boolean(
            sdk.supplyName ||
              sdk.supplyYNumber ||
              Number(sdk.supplyWidth) > 0
          ) &&
          !/no.?supply|invalid.?supply|missing/i.test(
            `${sdk.status || ""} ${sdk.message || ""}`
          )
        : true,
      supplyDimensions: connected ? sdk.supplyDimensions || "" : "",
      supplyWidth: connected ? Number(sdk.supplyWidth) || 0 : 0,
      supplyHeight: connected ? Number(sdk.supplyHeight) || 0 : 0,
      zoneDimensions: connected ? sdk.zoneDimensions || null : null,
      mediaIsDieCut: connected ? Boolean(sdk.mediaIsDieCut) : false,
      dotsPerInch: connected ? Number(sdk.dotsPerInch) || 203 : 203,
      orientation: connected ? sdk.orientation || "" : "",
      rotation: connected ? sdk.rotation ?? "" : "",
      supplyIsDirectThermal: connected ? Boolean(sdk.supplyIsDirectThermal) : false,
      leftOffset: connected ? sdk.leftOffset ?? null : null,
      verticalOffset: connected ? sdk.verticalOffset ?? null : null,
      cartridgeDetected: connected
        ? Boolean(
            sdk.supplyName ||
              sdk.supplyYNumber ||
              sdk.supplyDimensions ||
              Number(sdk.supplyWidth) > 0 ||
              Number(sdk.supplyHeight) > 0
          )
        : false,
      messageTitle: connected ? sdk.messageTitle || "" : "",
      message: connected ? sdk.message || "" : "",
      messageRemedy: connected ? sdk.messageRemedy || "" : "",
      errorSeverity: connected ? sdk.errorSeverity || "" : "",
      lastActionMessage: this.lastActionMessage,
      lastActionLevel: this.lastActionLevel,
    };
  }

  _setFeedback(message, level = "info") {
    this.lastActionMessage = message;
    this.lastActionLevel = level;
    this.onChange(this.getSnapshot(), ["actionFeedback"]);
  }

  async connect({ isAutoRetry = false, maxAttempts = 1 } = {}) {
    if (this.busy) {
      return { ok: false, error: "Printer operation already in progress." };
    }
    if (!this.sdk) {
      return { ok: false, error: this.initError || "Brady Web SDK failed to initialize." };
    }
    const supported = await this.isBluetoothSupported();
    if (!supported) {
      const msg =
        "Web Bluetooth is not enabled in this browser. Launch via m211-labels (Chromium with Web Bluetooth enabled) or enable chrome://flags/#enable-experimental-web-platform-features.";
      this._setFeedback(msg, "error");
      return { ok: false, error: msg };
    }

    this.busy = true;
    this.intentionalDisconnect = false;
    const attempts = Math.max(1, Math.min(3, Number(maxAttempts) || 1));

    try {
      for (let attempt = 1; attempt <= attempts; attempt++) {
        this._setFeedback(
          isAutoRetry
            ? `Reconnecting to ${this.lastPrinterName || "Brady M211"}${attempts > 1 ? ` (attempt ${attempt}/${attempts})` : ""}…`
            : "Opening Bluetooth device picker…",
          "info"
        );

        let connected = false;
        let thrownErr = "";
        try {
          // Installed SDK v3.3.4 reads/writes localStorage.ownershipID internally and returns boolean.
          connected = Boolean(await this.sdk.showDiscoveredBleDevices());
        } catch (err) {
          thrownErr = err?.message || String(err);
        }

        if (connected) {
          this.wasConnected = true;
          this.connectionLost = false;
          this.pendingReconnect = false;
          if (this.sdk.printerName) {
            this.saveLastPrinterName(this.sdk.printerName);
          }
          const snap = this.getSnapshot();
          this._reportTelemetry(snap, { event: "connected" });
          this.lastSupplyKey = "";
          this._checkSupplyAcknowledgement(snap);
          if (!snap.cartridgeDetected) {
            this._setFeedback(
              `Connected to ${this.sdk.printerName || "Brady M211"} — reading cartridge…`,
              "success"
            );
          } else {
            this.onChange(this.getSnapshot(), ["connected", "supply"]);
          }
          return { ok: true, snapshot: this.getSnapshot() };
        }

        const rawErr = thrownErr || this.sdk.getConnectionErrorMessage?.() || "";
        const isGestureBlocked = /user gesture|Must be handling a user gesture|SecurityError/i.test(rawErr);
        const isCanceled = /cancel|chosen|NotFoundError/i.test(rawErr);

        if (isAutoRetry && isGestureBlocked) {
          this.pendingReconnect = true;
          const label = this.lastPrinterName || "Brady M211";
          this._setFeedback(
            `Remembered ${label} — click Reconnect (browser requires a click to open Bluetooth).`,
            "info"
          );
          return { ok: false, needsGesture: true, error: rawErr };
        }

        if (isCanceled || attempt === attempts) {
          const error =
            rawErr ||
            "Connection canceled or failed. If the M211 Bluetooth LED is solid blue from another device, hold the power button for 5 seconds to release ownership and try again.";
          this._setFeedback(error, isAutoRetry ? "warning" : "error");
          return { ok: false, error };
        }

        await new Promise((r) => setTimeout(r, 2000));
      }
      return { ok: false, error: "Could not connect to Brady M211." };
    } finally {
      this.busy = false;
      this.intentionalDisconnect = false;
      this.wasConnected = Boolean(this.sdk?.isConnected?.());
      this.onChange(this.getSnapshot(), ["busy"]);
    }
  }

  async tryStartupReconnect() {
    if (!this.hasPreviousPrinter() || this.sdk?.isConnected?.()) {
      return { ok: false, skipped: true };
    }
    return this.connect({ isAutoRetry: true, maxAttempts: 2 });
  }

  async disconnect() {
    if (this.busy) return { ok: false, error: "Printer operation already in progress." };
    if (!this.sdk || !this.sdk.isConnected()) {
      this.wasConnected = false;
      this.connectionLost = false;
      return { ok: true };
    }
    this.busy = true;
    this.intentionalDisconnect = true;
    this._setFeedback("Disconnecting from printer…", "info");
    try {
      // Brady Web SDK disconnect() releases GATT and clears SDK ownershipID.
      const ok = await this.sdk.disconnect();
      this.wasConnected = false;
      this.connectionLost = false;
      this.pendingReconnect = false;
      this._setFeedback(
        ok ? "Disconnected from Brady M211." : "Disconnect did not confirm cleanly.",
        ok ? "info" : "warning"
      );
      return { ok: Boolean(ok) };
    } catch (err) {
      const error = err?.message || String(err);
      this._setFeedback(`Disconnect error: ${error}`, "error");
      return { ok: false, error };
    } finally {
      this.busy = false;
      this.intentionalDisconnect = false;
      this.wasConnected = Boolean(this.sdk?.isConnected?.());
      this.onChange(this.getSnapshot(), ["busy"]);
    }
  }

  async feed() {
    if (this.busy) return false;
    if (!this.sdk?.isConnected()) {
      this._setFeedback("Connect an M211 printer first.", "warning");
      return false;
    }
    this.busy = true;
    this._setFeedback("Feeding blank label…", "info");
    try {
      const ok = await this.sdk.feed();
      this._setFeedback(ok ? "Fed one label." : "Feed failed.", ok ? "success" : "error");
      return Boolean(ok);
    } catch (err) {
      this._setFeedback(`Feed error: ${err?.message || err}`, "error");
      return false;
    } finally {
      this.busy = false;
      this.intentionalDisconnect = false;
      this.wasConnected = Boolean(this.sdk?.isConnected?.());
      this.onChange(this.getSnapshot(), ["busy"]);
    }
  }

  async cut() {
    if (this.busy) return false;
    if (!this.sdk?.isConnected()) {
      this._setFeedback("Connect an M211 printer first.", "warning");
      return false;
    }
    this.busy = true;
    this._setFeedback("Cutting tape…", "info");
    try {
      const ok = await this.sdk.cut();
      this._setFeedback(ok ? "Tape cut complete." : "Cut failed.", ok ? "success" : "error");
      return Boolean(ok);
    } catch (err) {
      this._setFeedback(`Cut error: ${err?.message || err}`, "error");
      return false;
    } finally {
      this.busy = false;
      this.intentionalDisconnect = false;
      this.wasConnected = Boolean(this.sdk?.isConnected?.());
      this.onChange(this.getSnapshot(), ["busy"]);
    }
  }

  async setAutomaticShutdownTime(minutes) {
    if (this.busy) return false;
    if (!this.sdk?.isConnected()) {
      this._setFeedback("Connect an M211 printer first.", "warning");
      return false;
    }
    const mins = Math.max(0, Math.min(240, Math.round(Number(minutes) || 0)));
    this.busy = true;
    this._setFeedback(`Setting auto-shutoff to ${mins} min…`, "info");
    try {
      const ok = await this.sdk.setAutomaticShutdownTime(mins);
      this._setFeedback(
        ok ? `Auto-shutoff set to ${mins} minutes.` : "Failed to update auto-shutoff.",
        ok ? "success" : "error"
      );
      return Boolean(ok);
    } catch (err) {
      this._setFeedback(`Auto-shutoff error: ${err?.message || err}`, "error");
      return false;
    } finally {
      this.busy = false;
      this.intentionalDisconnect = false;
      this.wasConnected = Boolean(this.sdk?.isConnected?.());
      this.onChange(this.getSnapshot(), ["busy"]);
    }
  }

  requestStopPrint() {
    if (!this.printing) return false;
    this.cancelRequested = true;
    this._setFeedback("Stopping print after current label finishes…", "warning");
    return true;
  }

  async printImages(imageElements, options = {}) {
    if (this.busy) {
      this._setFeedback("Printer is already busy with another job.", "warning");
      return { ok: false, printedCount: 0, reason: "busy" };
    }
    if (!this.sdk?.isConnected()) {
      if (this.wasConnected) this._markConnectionLost();
      else this._setFeedback("Connect an M211 printer before printing.", "warning");
      return { ok: false, printedCount: 0, reason: "disconnected" };
    }
    if (!Array.isArray(imageElements) || imageElements.length === 0) {
      this._setFeedback("Nothing to print.", "warning");
      return { ok: false, printedCount: 0, reason: "empty" };
    }

    const copies = Math.max(1, Math.min(99, Math.round(Number(options.copies) || 1)));
    const collate = Boolean(options.collate);
    const cutKey = options.cutOption || "EndOfLabel";
    const cutCode =
      cutKey in CUT_OPTIONS ? CUT_OPTIONS[cutKey] : CUT_OPTIONS.EndOfLabel;
    const xOffset = Number.isFinite(Number(options.xOffset))
      ? Number(options.xOffset)
      : 0;
    const yOffset = Number.isFinite(Number(options.yOffset))
      ? Number(options.yOffset)
      : 0;
    const checkBeforeEach =
      typeof options.checkBeforeEach === "function" ? options.checkBeforeEach : null;

    // Expand the job into an explicit ordered sequence of single-label print steps
    // so Stop Print, low-tape guard, and connection-loss checks run between EVERY label.
    const printSteps = [];
    if (collate) {
      for (let c = 0; c < copies; c++) {
        for (let i = 0; i < imageElements.length; i++) {
          printSteps.push({ img: imageElements[i], itemIndex: i, copyIndex: c });
        }
      }
    } else {
      for (let i = 0; i < imageElements.length; i++) {
        for (let c = 0; c < copies; c++) {
          printSteps.push({ img: imageElements[i], itemIndex: i, copyIndex: c });
        }
      }
    }

    this.busy = true;
    this.printing = true;
    this.cancelRequested = false;
    this.onChange(this.getSnapshot(), ["busy", "printing"]);

    let printedSteps = 0;
    const itemPrintedCounts = new Map();
    const getCompletedItemIndices = () => {
      const done = [];
      for (const [idx, count] of itemPrintedCounts.entries()) {
        if (count >= copies) done.push(idx);
      }
      return done.sort((a, b) => a - b);
    };

    const finalizeEndOfJobCut = async () => {
      if (cutKey !== "EndOfJob" || printedSteps <= 0 || !this.sdk?.isConnected?.()) {
        return { attempted: false, ok: true };
      }
      try {
        const cutOk = Boolean(await this.sdk.cut());
        return { attempted: true, ok: cutOk };
      } catch {
        return { attempted: true, ok: false };
      }
    };

    try {
      const totalSteps = printSteps.length;

      // Save-tape batch modes ("Never" / "EndOfJob"): use native BradySdk.printBitmaps()
      // so the M211 chains labels tightly with zero extra leader/tail waste between labels.
      const useNativeChainBatch =
        (cutKey === "Never" || cutKey === "EndOfJob") && totalSteps > 1;

      if (useNativeChainBatch) {
        const chainImages = printSteps.map((s) => s.img);
        this.sdk.setCopies(1);
        this.sdk.setCollate(false);
        this.sdk.setCutOption(cutCode);
        this._setFeedback(
          `Chain-printing ${totalSteps} labels (${cutKey === "Never" ? "no tail feed" : "cut once at end"})…`,
          "info"
        );
        this._reportTelemetry(this.getSnapshot(), {
          event: "printBitmapsChain",
          count: totalSteps,
          imgWidth: chainImages[0]?.naturalWidth || chainImages[0]?.width || 0,
          imgHeight: chainImages[0]?.naturalHeight || chainImages[0]?.height || 0,
          xOffset,
          yOffset,
          cutKey,
        });
        const ok = await this.sdk.printBitmaps(chainImages, xOffset, yOffset);
        if (!ok && !this.sdk.isConnected()) {
          this._markConnectionLost();
          return { ok: false, printedCount: 0, totalSteps, copies, completedItemIndices: [], reason: "connection-lost" };
        }
        if (ok) {
          for (const step of printSteps) {
            itemPrintedCounts.set(step.itemIndex, (itemPrintedCounts.get(step.itemIndex) || 0) + 1);
          }
          printedSteps = totalSteps;
        }
        this._setFeedback(
          ok
            ? `Printed ${totalSteps} labels in tape-saving chain mode.`
            : "Chain print job failed. Check printer status and cartridge.",
          ok ? "success" : "error"
        );
        return {
          ok: Boolean(ok),
          printedCount: printedSteps,
          totalSteps,
          copies,
          completedItemIndices: getCompletedItemIndices(),
          reason: ok ? undefined : "printer-error",
        };
      }

      // For "EndOfLabel" multi-label jobs, send native printBitmaps() in 2-label chunks
      // (1 cable pair per call) so M211 cuts cleanly between every label with minimum job
      // leader waste while still allowing Stop Print and Low-Tape Stop between pairs.
      const stepCutCode =
        cutKey === "EndOfJob" ? CUT_OPTIONS.Never : cutCode;
      const chunkSize = cutKey === "EndOfLabel" && totalSteps >= 2 ? 2 : 1;

      this.sdk.setCopies(1);
      this.sdk.setCollate(false);
      this.sdk.setCutOption(stepCutCode);

      for (let stepIdx = 0; stepIdx < totalSteps; stepIdx += chunkSize) {
        if (this.cancelRequested) {
          const cutRes = await finalizeEndOfJobCut();
          const cutNote = cutRes.attempted && !cutRes.ok ? " (Warning: final tape cut failed)" : "";
          this._setFeedback(
            `Print stopped by user after ${printedSteps} of ${totalSteps} label${totalSteps === 1 ? "" : "s"}${cutNote}.`,
            "warning"
          );
          return {
            ok: false,
            printedCount: printedSteps,
            totalSteps,
            copies,
            completedItemIndices: getCompletedItemIndices(),
            cutFailed: cutRes.attempted && !cutRes.ok,
            reason: "canceled",
          };
        }

        if (!this.sdk.isConnected()) {
          this._markConnectionLost();
          return {
            ok: false,
            printedCount: printedSteps,
            totalSteps,
            copies,
            completedItemIndices: getCompletedItemIndices(),
            reason: "connection-lost",
          };
        }

        const chunk = printSteps.slice(stepIdx, stepIdx + chunkSize);
        if (checkBeforeEach) {
          const guard = checkBeforeEach(this.getSnapshot(), chunk[0].itemIndex, totalSteps, stepIdx);
          if (guard?.stop) {
            const cutRes = await finalizeEndOfJobCut();
            const cutNote = cutRes.attempted && !cutRes.ok ? " (Final tape cut also failed.)" : "";
            this._setFeedback(`${guard.message}${cutNote}`, "error");
            return {
              ok: false,
              printedCount: printedSteps,
              totalSteps,
              copies,
              completedItemIndices: getCompletedItemIndices(),
              cutFailed: cutRes.attempted && !cutRes.ok,
              reason: guard.reason || "low-tape",
            };
          }
        }

        const chunkEnd = Math.min(totalSteps, stepIdx + chunk.length);
        this._setFeedback(
          chunk.length > 1
            ? `Printing labels ${stepIdx + 1}–${chunkEnd} of ${totalSteps}…`
            : `Printing label ${stepIdx + 1} of ${totalSteps}…`,
          "info"
        );

        this._reportTelemetry(this.getSnapshot(), {
          event: chunk.length > 1 ? "printBitmapsPair" : "printBitmap",
          count: chunk.length,
          imgWidth: chunk[0].img?.naturalWidth || chunk[0].img?.width || 0,
          imgHeight: chunk[0].img?.naturalHeight || chunk[0].img?.height || 0,
          xOffset,
          yOffset,
          cutKey,
        });
        const ok =
          chunk.length > 1
            ? await this.sdk.printBitmaps(chunk.map((c) => c.img), xOffset, yOffset)
            : await this.sdk.printBitmap(chunk[0].img, xOffset, yOffset);
        if (!ok) {
          if (!this.sdk.isConnected()) {
            this._markConnectionLost();
            return {
              ok: false,
              printedCount: printedSteps,
              totalSteps,
              copies,
              completedItemIndices: getCompletedItemIndices(),
              reason: "connection-lost",
            };
          }
          const cutRes = await finalizeEndOfJobCut();
          const cutNote = cutRes.attempted && !cutRes.ok ? " Final cut also failed." : "";
          this._setFeedback(
            `Print stopped at label ${stepIdx + 1} of ${totalSteps}. Check printer status and cartridge.${cutNote}`,
            "error"
          );
          return {
            ok: false,
            printedCount: printedSteps,
            totalSteps,
            copies,
            completedItemIndices: getCompletedItemIndices(),
            cutFailed: cutRes.attempted && !cutRes.ok,
            reason: "printer-error",
          };
        }

        for (const step of chunk) {
          printedSteps++;
          itemPrintedCounts.set(
            step.itemIndex,
            (itemPrintedCounts.get(step.itemIndex) || 0) + 1
          );
        }
      }

      const cutRes = await finalizeEndOfJobCut();
      if (cutRes.attempted && !cutRes.ok) {
        this._setFeedback(
          `Printed ${printedSteps} label${printedSteps === 1 ? "" : "s"}, but the final EndOfJob tape cut failed. Click Cut manually.`,
          "warning"
        );
        return {
          ok: false,
          printedCount: printedSteps,
          totalSteps,
          copies,
          completedItemIndices: getCompletedItemIndices(),
          cutFailed: true,
          reason: "cut-failed",
        };
      }

      this._setFeedback(
        `Printed ${printedSteps} label${printedSteps === 1 ? "" : "s"} successfully.`,
        "success"
      );
      return {
        ok: true,
        printedCount: printedSteps,
        totalSteps,
        copies,
        completedItemIndices: getCompletedItemIndices(),
      };
    } catch (err) {
      if (!this.sdk?.isConnected()) {
        this._markConnectionLost();
        return {
          ok: false,
          printedCount: printedSteps,
          totalSteps: printSteps.length,
          copies,
          completedItemIndices: getCompletedItemIndices(),
          reason: "connection-lost",
        };
      }
      this._setFeedback(`Print error: ${err?.message || err}`, "error");
      return {
        ok: false,
        printedCount: printedSteps,
        totalSteps: printSteps.length,
        copies,
        completedItemIndices: getCompletedItemIndices(),
        reason: "exception",
      };
    } finally {
      this.busy = false;
      this.printing = false;
      this.cancelRequested = false;
      this.onChange(this.getSnapshot(), ["busy", "printing"]);
    }
  }
}
