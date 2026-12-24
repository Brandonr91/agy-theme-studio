import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { buildZipBlob } from '../src/zip.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PLUGIN_NAME = 'agy-theme-studio';
const OUT_DIR = path.join(ROOT, 'release', PLUGIN_NAME);
const ZIP_PATH = path.join(ROOT, 'release', `${PLUGIN_NAME}.zip`);
const DETERMINISTIC_ZIP_DATE = new Date(2026, 0, 1, 0, 0, 0);

const htmlSrc = path.join(ROOT, 'dist', 'index.html');
if (!fs.existsSync(htmlSrc)) {
  throw new Error('dist/index.html missing. Run npm run build first.');
}

// Reset output bundle cleanly
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT_DIR, 'server'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'dist'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'assets'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'skills', 'theme-studio'), { recursive: true });

// 1. Bundle standalone zero-node_modules MCP server (minified for lean distribution)
const bundledServerOut = path.join(OUT_DIR, 'server', 'server.mjs');
await esbuild.build({
  entryPoints: [path.join(ROOT, 'server', 'index.mjs')],
  bundle: true,
  minify: true,
  platform: 'node',
  target: 'node18',
  format: 'esm',
  outfile: bundledServerOut,
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);"
  }
});
// Keep root server/server.mjs in sync so direct `agy plugin install <github-repo>` works with zero build step
fs.copyFileSync(bundledServerOut, path.join(ROOT, 'server', 'server.mjs'));

// 2. Copy single-file UI, manifest, mcp_config, logo, docs, and bundled skill
const copyPairs = [
  ['dist/index.html', 'dist/index.html'],
  ['plugin.json', 'plugin.json'],
  ['mcp_config.json', 'mcp_config.json'],
  ['assets/logo.svg', 'assets/logo.svg'],
  ['skills/theme-studio/SKILL.md', 'skills/theme-studio/SKILL.md'],
  ['README.md', 'README.md'],
  ['LICENSE', 'LICENSE']
];

for (const [srcRel, destRel] of copyPairs) {
  const from = path.join(ROOT, srcRel);
  if (!fs.existsSync(from)) throw new Error(`Required release file missing: ${srcRel}`);
  fs.copyFileSync(from, path.join(OUT_DIR, destRel));
}

// 3. Build deterministic DEFLATE-compressed distributable ZIP
function collectFilesSorted(dir, prefix = PLUGIN_NAME) {
  const entries = [];
  const list = fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const ent of list) {
    const full = path.join(dir, ent.name);
    const rel = `${prefix}/${ent.name}`;
    if (ent.isDirectory()) {
      entries.push(...collectFilesSorted(full, rel));
    } else {
      const raw = new Uint8Array(fs.readFileSync(full));
      const deflated = new Uint8Array(zlib.deflateRawSync(raw, { level: 9 }));
      if (deflated.length < raw.length) {
        entries.push({ path: rel, data: raw, compressedData: deflated, method: 8 });
      } else {
        entries.push({ path: rel, data: raw, method: 0 });
      }
    }
  }
  return entries;
}

const files = collectFilesSorted(OUT_DIR);
const zipBlob = buildZipBlob(files, DETERMINISTIC_ZIP_DATE);
const zipBuf = Buffer.from(await zipBlob.arrayBuffer());
fs.writeFileSync(ZIP_PATH, zipBuf);

const serverSize = fs.statSync(path.join(OUT_DIR, 'server', 'server.mjs')).size;
const htmlSize = fs.statSync(path.join(OUT_DIR, 'dist', 'index.html')).size;
console.log(`PACKAGED_PLUGIN_OK: ${OUT_DIR}`);
console.log(`  server/server.mjs : ${(serverSize / 1024).toFixed(1)} KiB (standalone minified, zero node_modules)`);
console.log(`  dist/index.html   : ${(htmlSize / 1024).toFixed(1)} KiB (single-file, zero external CDN)`);
console.log(`  release zip       : ${ZIP_PATH} (${(zipBuf.length / 1024).toFixed(1)} KiB DEFLATE, ${files.length} files)`);
