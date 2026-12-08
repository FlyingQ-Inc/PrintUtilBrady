// Optional Omarchy theme synchronization via /api/theme and /api/theme/stream.
// PrintUtilBrady defaults to its signature Dark Earth Tones palette ("earth");
// Omarchy desktop sync is opt-in ("omarchy") and automatically disabled on static hosts.
import { isStaticHost } from "./runtime.js";

const THEME_TOKEN_VARS = [
  "--bg",
  "--bg-dark",
  "--bg-darker",
  "--bg-elevated",
  "--fg",
  "--fg-muted",
  "--border",
  "--accent",
  "--red",
  "--yellow",
  "--green",
  "--cyan",
  "--magenta",
];

let activeStop = null;

function applyThemeTokens(theme) {
  if (!theme || typeof theme !== "object") return;
  const root = document.documentElement;
  const map = {
    "--bg": theme.background,
    "--bg-dark": theme.dark_background,
    "--bg-darker": theme.darker_background,
    "--bg-elevated": theme.lighter_background,
    "--fg": theme.foreground,
    "--fg-muted": theme.dark_foreground,
    "--border": theme.muted,
    "--accent": theme.accent || theme.blue,
    "--red": theme.red,
    "--yellow": theme.yellow,
    "--green": theme.green,
    "--cyan": theme.cyan,
    "--magenta": theme.magenta,
  };
  for (const [cssVar, val] of Object.entries(map)) {
    if (typeof val === "string" && val.trim()) {
      root.style.setProperty(cssVar, val.trim());
    }
  }
}

export function clearThemeOverrides() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const cssVar of THEME_TOKEN_VARS) {
    root.style.removeProperty(cssVar);
  }
}

export function stopThemeSync() {
  if (typeof activeStop === "function") {
    activeStop();
    activeStop = null;
  }
}

export function startThemeSync() {
  stopThemeSync();
  if (isStaticHost()) {
    return () => {};
  }

  let cancelled = false;
  let es = null;
  let timer = null;

  fetch("/api/theme")
    .then((res) => (res.ok ? res.json() : null))
    .then((theme) => {
      if (!cancelled && theme) applyThemeTokens(theme);
    })
    .catch(() => {});

  if (typeof EventSource !== "undefined") {
    const connectStream = () => {
      if (cancelled) return;
      es = new EventSource("/api/theme/stream");
      es.addEventListener("theme", (event) => {
        if (cancelled) return;
        try {
          applyThemeTokens(JSON.parse(event.data));
        } catch {
          // Ignore malformed SSE payloads.
        }
      });
    };
    if (document.readyState === "complete") {
      timer = setTimeout(connectStream, 50);
    } else {
      window.addEventListener("load", () => {
        if (!cancelled) timer = setTimeout(connectStream, 50);
      }, { once: true });
    }
  }

  activeStop = () => {
    cancelled = true;
    if (timer) clearTimeout(timer);
    if (es) es.close();
  };
  return activeStop;
}

export function setThemeSyncMode(mode = "earth") {
  if (mode === "omarchy" && !isStaticHost()) {
    document.documentElement.dataset.theme = "omarchy";
    return startThemeSync();
  }
  stopThemeSync();
  clearThemeOverrides();
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = "earth";
  }
  return () => {};
}
