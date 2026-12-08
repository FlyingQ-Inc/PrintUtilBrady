// OneDrive & saved-file cloud integration for PrintUtilBrady.
// Supports:
// 1) Zero-config local/OneDrive folder file picker via File System Access API
//    (remembers the user's OneDrive folder across sessions in IndexedDB) or standard file input.
// 2) Direct Microsoft OneDrive Picker v7/Graph integration when an optional Azure Client ID is set.
// 3) Portable PrintUtilBrady project save/open (.pub.json) for clean OneDrive round-tripping.

const ONEDRIVE_CLIENT_ID_KEY = "printutilbrady_onedrive_client_id";
const ONEDRIVE_SDK_URL = "https://js.live.net/v7.2/OneDrive.js";
let oneDriveSdkPromise = null;

export function getSavedOneDriveClientId() {
  try {
    return localStorage.getItem(ONEDRIVE_CLIENT_ID_KEY) || "";
  } catch {
    return "";
  }
}

export function saveOneDriveClientId(clientId) {
  try {
    const clean = String(clientId || "").trim();
    if (clean) localStorage.setItem(ONEDRIVE_CLIENT_ID_KEY, clean);
    else localStorage.removeItem(ONEDRIVE_CLIENT_ID_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function loadOneDrivePickerSdk() {
  if (typeof window !== "undefined" && window.OneDrive && typeof window.OneDrive.open === "function") {
    return Promise.resolve(window.OneDrive);
  }
  if (!oneDriveSdkPromise) {
    oneDriveSdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = ONEDRIVE_SDK_URL;
      script.async = true;
      script.onload = () => {
        if (window.OneDrive && typeof window.OneDrive.open === "function") {
          resolve(window.OneDrive);
        } else {
          oneDriveSdkPromise = null;
          reject(new Error("OneDrive Picker SDK loaded without global window.OneDrive."));
        }
      };
      script.onerror = () => {
        oneDriveSdkPromise = null;
        reject(new Error("Could not load Microsoft OneDrive Picker SDK (check internet connection)."));
      };
      document.head.appendChild(script);
    });
  }
  return oneDriveSdkPromise;
}

/**
 * Opens the Microsoft OneDrive cloud picker (when Client ID is configured) and
 * downloads the selected .BWS / .BWT / .pub.json / .xlsx / .csv file directly into memory.
 */
export async function pickFileFromOneDriveCloud(clientId = getSavedOneDriveClientId()) {
  const cid = String(clientId || "").trim();
  if (!cid) {
    throw new Error("NO_CLIENT_ID");
  }
  const OneDrive = await loadOneDrivePickerSdk();
  return new Promise((resolve, reject) => {
    OneDrive.open({
      clientId: cid,
      action: "download",
      multiSelect: false,
      advanced: {
        filter: ".bws,.bwt,.json,.xlsx,.csv,.txt,.xml,.pdf",
      },
      success: async (files) => {
        try {
          const item = files?.value?.[0];
          const downloadUrl = item?.["@microsoft.graph.downloadUrl"];
          if (!item || !downloadUrl) {
            reject(new Error("OneDrive did not return a downloadable file URL."));
            return;
          }
          const resp = await fetch(downloadUrl);
          if (!resp.ok) {
            reject(new Error(`OneDrive download failed (HTTP ${resp.status}).`));
            return;
          }
          const blob = await resp.blob();
          const file = new File([blob], item.name || "OneDriveFile.bws", {
            type: blob.type || "application/octet-stream",
          });
          resolve({ file, source: "onedrive-cloud", webUrl: item.webUrl || "" });
        } catch (err) {
          reject(err);
        }
      },
      cancel: () => reject(new Error("CANCELED")),
      error: (err) => reject(new Error(err?.message || "OneDrive Picker error.")),
    });
  });
}

/**
 * Opens a file using the modern File System Access API (which remembers the last
 * opened OneDrive / Express Labels folder in Chromium/Edge!) with a fallback to file input.
 */
export async function pickLocalOrSyncedFile() {
  if (typeof window !== "undefined" && typeof window.showOpenFilePicker === "function") {
    const [handle] = await window.showOpenFilePicker({
      id: "printutilbrady-onedrive",
      multiple: false,
      types: [
        {
          description: "Brady & PrintUtilBrady Files (.bws, .bwt, .pub.json, .xlsx, .csv, .pdf)",
          accept: {
            "application/octet-stream": [".bws", ".BWS", ".bwt", ".BWT"],
            "application/json": [".json", ".pub.json"],
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
            "text/csv": [".csv", ".txt"],
            "application/xml": [".xml"],
            "application/pdf": [".pdf"],
          },
        },
      ],
    });
    const file = await handle.getFile();
    return { file, handle, source: "file-picker" };
  }
  return null;
}

/**
 * Exports the current PrintUtilBrady workspace as a portable .pub.json project file
 * (uses showSaveFilePicker so users can save directly into their OneDrive folder).
 */
export async function saveProjectToFile(projectPayload, suggestedName = "PrintUtilBrady-Labels.pub.json") {
  const json = JSON.stringify(projectPayload, null, 2);
  if (typeof window !== "undefined" && typeof window.showSaveFilePicker === "function") {
    const handle = await window.showSaveFilePicker({
      id: "printutilbrady-onedrive",
      suggestedName,
      types: [
        {
          description: "PrintUtilBrady Project (.pub.json)",
          accept: { "application/json": [".pub.json", ".json"] },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(json);
    await writable.close();
    return { ok: true, method: "fs-access", name: handle.name || suggestedName };
  }

  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = suggestedName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, method: "download", name: suggestedName };
}
