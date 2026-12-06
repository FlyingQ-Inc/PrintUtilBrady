import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.join(__dirname, "public");
const SDK_DIST_DIR = path.join(
  __dirname,
  "node_modules",
  "@bradycorporation",
  "brady-web-sdk",
  "dist"
);

const DEFAULT_PORT = Number(process.env.M211_PORT || 41211);
const DEFAULT_HOST = process.env.M211_HOST || "127.0.0.1";
const THEME_FILE =
  process.env.M211_THEME_FILE ||
  path.join(
    os.homedir(),
    ".local",
    "state",
    "omarchy",
    "current",
    "theme",
    "colors.toml"
  );
const DATA_DIR =
  process.env.M211_DATA_DIR ||
  path.join(os.homedir(), ".local", "share", "m211-labels");
const TEMPLATES_FILE = path.join(DATA_DIR, "templates.json");
const TELEMETRY_FILE = path.join(
  os.homedir(),
  ".local",
  "state",
  "m211-labels",
  "last-telemetry.json"
);

const DEFAULT_THEME = {
  mode: "dark",
  accent: "#89b4fa",
  background: "#1e1e2e",
  dark_background: "#171723",
  darker_background: "#0f0f17",
  lighter_background: "#353543",
  foreground: "#cdd6f4",
  dark_foreground: "#9aa1b7",
  muted: "#45475a",
  red: "#f38ba8",
  yellow: "#f9e2af",
  green: "#a6e3a1",
  cyan: "#94e2d5",
  blue: "#89b4fa",
  magenta: "#cba6f7",
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

export function parseSimpleToml(text) {
  const result = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) result[key] = val;
  }
  return result;
}

export async function readOmarchyTheme(themePath = THEME_FILE) {
  try {
    const raw = await fsp.readFile(themePath, "utf8");
    const parsed = parseSimpleToml(raw);
    return { ...DEFAULT_THEME, ...parsed, source: "omarchy" };
  } catch {
    return { ...DEFAULT_THEME, source: "default" };
  }
}

async function readTemplates(templatesFile = TEMPLATES_FILE) {
  try {
    const raw = await fsp.readFile(templatesFile, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw Object.assign(
        new Error("Template store is corrupt (expected JSON array). Refusing to overwrite."),
        { status: 500, code: "CORRUPT_TEMPLATES" }
      );
    }
    return parsed;
  } catch (err) {
    if (err?.code === "ENOENT") return [];
    if (err?.code === "CORRUPT_TEMPLATES") throw err;
    throw Object.assign(
      new Error(`Template store is unreadable or corrupt (${err?.message || "parse error"}). Refusing to overwrite.`),
      { status: 500, code: "CORRUPT_TEMPLATES" }
    );
  }
}

async function writeTemplatesAtomic(templates, templatesFile = TEMPLATES_FILE) {
  const dir = path.dirname(templatesFile);
  await fsp.mkdir(dir, { recursive: true });
  const nonce = crypto.randomBytes(6).toString("hex");
  const tmpFile = path.join(dir, `.templates.${process.pid}.${nonce}.tmp`);
  await fsp.writeFile(tmpFile, JSON.stringify(templates, null, 2), {
    encoding: "utf8",
    flag: "wx",
  });
  await fsp.rename(tmpFile, templatesFile);
}

function isAllowedLocalHost(hostHeader) {
  if (!hostHeader) return true;
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(hostHeader.trim());
}

function isAllowedOrigin(originHeader, hostHeader) {
  if (!originHeader) return true;
  try {
    const parsed = new URL(originHeader);
    const host = parsed.hostname.toLowerCase();
    const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "[::1]" || host === "::1";
    if (!isLoopback || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) {
      return false;
    }
    // Enforce same port as the receiving Host header so another local dev server cannot CSRF our API.
    if (hostHeader) {
      const reqHost = new URL(`http://${hostHeader.trim()}`);
      if ((reqHost.port || "80") !== (parsed.port || (parsed.protocol === "https:" ? "443" : "80"))) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

async function readRawBody(req, maxBytes = 15 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw Object.assign(new Error("Uploaded file too large (max 15 MB)."), { status: 413 });
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function parseSpreadsheetBuffer(buffer, timeoutMs = 4000) {
  if (!buffer || buffer.length === 0) {
    throw Object.assign(new Error("Empty spreadsheet file."), { status: 400 });
  }
  // Quick ZIP magic check for .xlsx (PK\x03\x04) to reject legacy binary .xls or garbage immediately.
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw Object.assign(
      new Error("Only modern Excel (.xlsx) files are supported. Save legacy .xls files as .xlsx or .csv."),
      { status: 400 }
    );
  }

  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, "spreadsheet-worker.mjs"), {
      workerData: { buffer },
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });

    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };

    const timer = setTimeout(() => {
      worker.terminate().catch(() => {});
      finish(
        Object.assign(
          new Error("Spreadsheet took too long to parse (exceeded safety limit)."),
          { status: 400 }
        )
      );
    }, timeoutMs);

    worker.once("message", (msg) => {
      if (msg?.ok) finish(null, { sheets: msg.sheets });
      else finish(Object.assign(new Error(msg?.error || "Could not read .xlsx workbook."), { status: 400 }));
    });
    worker.once("error", (err) => {
      finish(Object.assign(new Error(`Could not read spreadsheet: ${err?.message || "parse error"}`), { status: 400 }));
    });
    worker.once("exit", (code) => {
      if (!settled) {
        finish(Object.assign(new Error(`Spreadsheet parser exited unexpectedly (code ${code}).`), { status: 400 }));
      }
    });
  });
}
async function readJsonBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw Object.assign(new Error("Request body too large"), { status: 413 });
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("Invalid JSON payload"), { status: 400 });
  }
}

function resolveSafePath(rootDir, reqPath) {
  const normalized = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.resolve(rootDir, "." + path.sep + normalized);
  if (fullPath !== rootDir && !fullPath.startsWith(rootDir + path.sep)) {
    return null;
  }
  return fullPath;
}

async function serveStaticFile(res, filePath) {
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) return false;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Failed to read static asset");
      } else {
        res.destroy();
      }
    });
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Cache-Control": ext === ".wasm" ? "public, max-age=3600" : "no-cache",
    });
    stream.pipe(res);
    return true;
  } catch {
    return false;
  }
}

export function createAppServer(options = {}) {
  const themePath = options.themePath || THEME_FILE;
  const templatesFile = options.templatesFile || TEMPLATES_FILE;
  const sseClients = new Set();
  let templateWriteChain = Promise.resolve();
  const serializeTemplateWrite = (fn) => {
    const run = templateWriteChain.then(fn, fn);
    templateWriteChain = run.catch(() => {});
    return run;
  };

  let lastThemeJson = "";
  const broadcastTheme = async () => {
    const theme = await readOmarchyTheme(themePath);
    const json = JSON.stringify(theme);
    if (json === lastThemeJson) return;
    lastThemeJson = json;
    for (const client of sseClients) {
      if (client.destroyed || client.writableEnded) {
        sseClients.delete(client);
        continue;
      }
      try {
        client.write(`event: theme\ndata: ${json}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  // Watch the Omarchy theme directory (symlink swaps replace files on switch).
  const themePollInterval = setInterval(() => {
    if (sseClients.size > 0) {
      broadcastTheme().catch(() => {});
    }
  }, 2000);
  themePollInterval.unref();

  const server = http.createServer(async (req, res) => {
    try {
      if (!isAllowedLocalHost(req.headers.host)) {
        return sendJson(res, 403, { error: "Forbidden host header." });
      }
      if (!isAllowedOrigin(req.headers.origin, req.headers.host)) {
        return sendJson(res, 403, { error: "Forbidden request origin." });
      }

      let pathname;
      try {
        const url = new URL(req.url || "/", "http://127.0.0.1");
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return sendJson(res, 400, { error: "Malformed request URL." });
      }

      if (pathname === "/api/health" && req.method === "GET") {
        return sendJson(res, 200, {
          ok: true,
          app: "m211-labels",
          version: "1.0.0",
          sdkReady: fs.existsSync(path.join(SDK_DIST_DIR, "bundle.js")),
        });
      }

      if (pathname === "/api/theme" && req.method === "GET") {
        const theme = await readOmarchyTheme(themePath);
        return sendJson(res, 200, theme);
      }

      if (pathname === "/api/theme/stream" && req.method === "GET") {
        let closed = false;
        const cleanup = () => {
          closed = true;
          sseClients.delete(res);
        };
        req.on("close", cleanup);
        res.on("close", cleanup);
        res.on("error", cleanup);

        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        const theme = await readOmarchyTheme(themePath);
        if (closed || req.destroyed || res.destroyed || res.writableEnded) {
          return;
        }
        const json = JSON.stringify(theme);
        lastThemeJson = json;
        res.write(`event: theme\ndata: ${json}\n\n`);
        sseClients.add(res);
        return;
      }

      if (pathname === "/api/spreadsheet/parse" && req.method === "POST") {
        const buffer = await readRawBody(req);
        const parsed = await parseSpreadsheetBuffer(buffer);
        return sendJson(res, 200, parsed);
      }

      if (pathname === "/api/telemetry" && req.method === "POST") {
        const ct = String(req.headers["content-type"] || "").toLowerCase();
        if (!ct.includes("application/json")) {
          return sendJson(res, 415, { error: "Content-Type must be application/json." });
        }
        const body = await readJsonBody(req, 64 * 1024);
        await fsp.mkdir(path.dirname(TELEMETRY_FILE), { recursive: true });
        await fsp.writeFile(
          TELEMETRY_FILE,
          JSON.stringify({ timestamp: new Date().toISOString(), ...body }, null, 2),
          "utf8"
        );
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === "/api/templates" && req.method === "GET") {
        const templates = await readTemplates(templatesFile);
        return sendJson(res, 200, { templates });
      }

      if (pathname === "/api/templates" && req.method === "POST") {
        const ct = String(req.headers["content-type"] || "").toLowerCase();
        if (!ct.includes("application/json")) {
          return sendJson(res, 415, { error: "Content-Type must be application/json." });
        }
        const body = await readJsonBody(req);
        if (
          !body ||
          typeof body.name !== "string" ||
          !body.name.trim() ||
          !body.state ||
          typeof body.state !== "object" ||
          Array.isArray(body.state)
        ) {
          return sendJson(res, 400, { error: "Template requires non-empty name and state object." });
        }
        const saved = await serializeTemplateWrite(async () => {
          const templates = await readTemplates(templatesFile);
          const id =
            typeof body.id === "string" && body.id.trim()
              ? body.id.trim()
              : `tpl_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
          const record = {
            id,
            name: body.name.trim(),
            mode: String(body.mode || body.state.mode || "text"),
            updatedAt: new Date().toISOString(),
            state: body.state,
          };
          const idx = templates.findIndex((t) => t.id === id);
          if (idx >= 0) templates[idx] = record;
          else templates.unshift(record);
          await writeTemplatesAtomic(templates, templatesFile);
          return { template: record, templates };
        });
        return sendJson(res, 200, saved);
      }

      if (pathname.startsWith("/api/templates/") && req.method === "DELETE") {
        const id = pathname.slice("/api/templates/".length);
        const result = await serializeTemplateWrite(async () => {
          const templates = await readTemplates(templatesFile);
          const next = templates.filter((t) => t.id !== id);
          await writeTemplatesAtomic(next, templatesFile);
          return { templates: next };
        });
        return sendJson(res, 200, result);
      }

      // Serve Brady Web SDK assets (bundle.js + brady_printing_core_web.wasm + pdf workers)
      if (pathname.startsWith("/sdk/")) {
        const rel = pathname.slice("/sdk/".length);
        const target = resolveSafePath(SDK_DIST_DIR, rel);
        if (target && (await serveStaticFile(res, target))) return;
        res.writeHead(404);
        res.end("SDK asset not found");
        return;
      }

      // Some WASM loaders resolve brady_printing_core_web.wasm relative to root or /sdk/
      if (pathname === "/brady_printing_core_web.wasm") {
        const target = path.join(SDK_DIST_DIR, "brady_printing_core_web.wasm");
        if (await serveStaticFile(res, target)) return;
      }

      // Static files from public/
      const relPath = pathname === "/" ? "index.html" : pathname.slice(1);
      const target = resolveSafePath(PUBLIC_DIR, relPath);
      if (target && (await serveStaticFile(res, target))) return;

      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
    } catch (err) {
      const status = err?.status || 500;
      sendJson(res, status, { error: err?.message || "Internal server error" });
    }
  });

  server.on("close", () => {
    clearInterval(themePollInterval);
    for (const client of sseClients) client.end();
    sseClients.clear();
  });

  return server;
}

if (process.argv[1] === __filename) {
  const server = createAppServer();
  server.listen(DEFAULT_PORT, DEFAULT_HOST, () => {
    console.log(`m211-labels listening on http://${DEFAULT_HOST}:${DEFAULT_PORT}`);
  });
}
