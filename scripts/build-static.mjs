import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

function parseOutDir(argv) {
  const idx = argv.indexOf("--out");
  if (idx !== -1 && argv[idx + 1]) {
    return path.resolve(argv[idx + 1]);
  }
  return path.join(ROOT, "dist-static");
}

async function copyTree(srcDir, dstDir) {
  await fs.mkdir(dstDir, { recursive: true });
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const src = path.join(srcDir, entry.name);
    const dst = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      await copyTree(src, dst);
    } else if (entry.isFile()) {
      await fs.copyFile(src, dst);
    }
  }
}

async function main() {
  const outDir = parseOutDir(process.argv.slice(2));
  const publicDir = path.join(ROOT, "public");
  const sdkRoot = path.join(ROOT, "node_modules", "@bradycorporation", "brady-web-sdk");
  const sdkDist = path.join(sdkRoot, "dist");
  const xlsxRoot = path.join(ROOT, "node_modules", "read-excel-file");
  const bwipRoot = path.join(ROOT, "node_modules", "bwip-js");

  await fs.rm(outDir, { recursive: true, force: true });
  await copyTree(publicDir, outDir);

  // Mark static bundle explicitly so local static previews also run in static mode.
  const indexPath = path.join(outDir, "index.html");
  let indexHtml = await fs.readFile(indexPath, "utf8");
  if (!indexHtml.includes('name="printutilbrady-runtime"')) {
    indexHtml = indexHtml.replace(
      /(<meta\s+name="viewport"[^>]*>)/i,
      '$1\n  <meta name="printutilbrady-runtime" content="static" />'
    );
    await fs.writeFile(indexPath, indexHtml, "utf8");
  }

  // Copy Brady Web SDK runtime + WASM + license notices.
  // Strip Brady's upstream telemetry keys (analytics are disabled at runtime)
  // so static bundles never trigger GitHub/GitGuardian secret-scanning alerts.
  const sdkOut = path.join(outDir, "sdk");
  await fs.mkdir(sdkOut, { recursive: true });
  let sdkBundle = await fs.readFile(path.join(sdkDist, "bundle.js"), "utf8");
  sdkBundle = sdkBundle.replace(
    /(apiKey\s*:\s*")AIza[0-9A-Za-z_-]{20,}("(?=\s*,\s*authDomain\s*:\s*"sdk-web-prod\.firebaseapp\.com"))/g,
    '$1disabled$2'
  );
  sdkBundle = sdkBundle.replace(
    /("x-api-key"\s*:\s*")[0-9a-fA-F]{16,}(")/g,
    '$1disabled$2'
  );
  await fs.writeFile(path.join(sdkOut, "bundle.js"), sdkBundle, "utf8");
  for (const file of [
    "bundle.js.LICENSE.txt",
    "brady_printing_core_web.wasm",
    "pdf.mjs",
    "pdf.mjs.LICENSE.txt",
    "pdf.worker.min.mjs",
    "pdf.worker.min.mjs.LICENSE.txt",
  ]) {
    await fs.copyFile(path.join(sdkDist, file), path.join(sdkOut, file));
  }
  await fs.copyFile(path.join(sdkRoot, "LICENSE.md"), path.join(sdkOut, "LICENSE.md"));

  // Copy client-side .xlsx parser bundle + MIT license.
  const vendorOut = path.join(outDir, "vendor");
  await fs.mkdir(vendorOut, { recursive: true });
  await fs.copyFile(
    path.join(xlsxRoot, "bundle", "read-excel-file.min.js"),
    path.join(vendorOut, "read-excel-file.min.js")
  );
  await fs.copyFile(
    path.join(xlsxRoot, "LICENSE"),
    path.join(vendorOut, "read-excel-file.LICENSE.txt")
  );
  await fs.copyFile(
    path.join(bwipRoot, "dist", "bwip-js-min.js"),
    path.join(vendorOut, "bwip-js-min.js")
  );
  await fs.copyFile(
    path.join(bwipRoot, "LICENSE"),
    path.join(vendorOut, "bwip-js.LICENSE.txt")
  );

  console.log(`Built static PrintUtilBrady bundle -> ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
