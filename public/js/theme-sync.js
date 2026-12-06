// Live Omarchy theme synchronization via /api/theme and /api/theme/stream.
// Automatically skipped when hosted as a static web app.
import { isStaticHost } from "./runtime.js";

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

export function startThemeSync() {
  if (isStaticHost()) {
    return () => {};
  }
  fetch("/api/theme")
    .then((res) => (res.ok ? res.json() : null))
    .then((theme) => {
      if (theme) applyThemeTokens(theme);
    })
    .catch(() => {});

  if (typeof EventSource !== "undefined") {
    let es = null;
    const connectStream = () => {
      es = new EventSource("/api/theme/stream");
      es.addEventListener("theme", (event) => {
        try {
          applyThemeTokens(JSON.parse(event.data));
        } catch {
          // Ignore malformed SSE payloads.
        }
      });
    };
    if (document.readyState === "complete") {
      setTimeout(connectStream, 50);
    } else {
      window.addEventListener("load", () => setTimeout(connectStream, 50), { once: true });
    }
    return () => es?.close();
  }
  return () => {};
}
