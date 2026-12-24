import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { BUILTIN_PRESETS, WCAG_PAIRS, contrastRatio, hexToHsla } from '../src/presets.js';
import { BACKGROUND_PRESETS, RAIL_PRESETS, buildProceduralSvg } from '../src/wallpapers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REL_DIR = path.join(ROOT, 'release', 'agy-theme-studio');
const REL_ZIP = path.join(ROOT, 'release', 'agy-theme-studio.zip');

console.log('=== 1. Release Bundle, Determinism, Compression & Manifest Audit ===');
const requiredFiles = [
  'plugin.json',
  'mcp_config.json',
  'README.md',
  'LICENSE',
  'assets/logo.svg',
  'skills/theme-studio/SKILL.md',
  'dist/index.html',
  'server/server.mjs'
];
for (const rel of requiredFiles) {
  assert.ok(fs.existsSync(path.join(REL_DIR, rel)), `Missing release file: ${rel}`);
}
assert.ok(fs.existsSync(REL_ZIP), 'Missing release zip archive');

const zipBytes1 = fs.readFileSync(REL_ZIP);
assert.ok(zipBytes1.length < 350 * 1024, `Expected DEFLATE-compressed ZIP < 350 KiB, got ${zipBytes1.length}`);
const zipSha1 = crypto.createHash('sha256').update(zipBytes1).digest('hex');

// Re-run package-plugin.mjs once to verify byte-for-byte determinism (P3-1)
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'package-plugin.mjs')], { cwd: ROOT, stdio: 'pipe' });
const zipSha2 = crypto.createHash('sha256').update(fs.readFileSync(REL_ZIP)).digest('hex');
assert.equal(zipSha1, zipSha2, 'package-plugin.mjs must produce deterministic ZIP SHA-256');

// Verify valid non-zero DOS date & DEFLATE compression via Python zipfile
execFileSync('python', [
  '-c',
  `import zipfile; z=zipfile.ZipFile(${JSON.stringify(REL_ZIP)}); infos=z.infolist(); assert len(infos)==8; assert all(i.date_time[0]>=2026 for i in infos), 'Invalid DOS year'; assert any(i.compress_type==8 for i in infos), 'Missing DEFLATE'; z.testzip()`
]);

const allowedManifestKeys = new Set([
  'name', 'displayName', 'version', 'description', 'logo',
  'suggestedPrompts', 'author', 'homepage', 'repository', 'disabled'
]);
const manifest = JSON.parse(fs.readFileSync(path.join(REL_DIR, 'plugin.json'), 'utf8'));
for (const k of Object.keys(manifest)) {
  assert.ok(allowedManifestKeys.has(k), `Unknown plugin.json field: ${k}`);
}
assert.equal(manifest.name, 'agy-theme-studio');
assert.equal(manifest.displayName, 'AGY Theme Studio');
assert.ok(manifest.author, 'Marketplace requires author in plugin.json');
assert.equal(manifest.suggestedPrompts.length, 3);
assert.ok(!/^(antigravity|gemini|claude|cursor)\b/i.test(manifest.name), 'Plugin name must not lead with restricted product names');
assert.ok(!/^(antigravity|gemini|claude|cursor)\b/i.test(manifest.displayName), 'Plugin displayName must not lead with restricted product names');
assert.ok(!/(?:^|["'\s])[A-Za-z]:[/\\]|\/Users\/|\/home\//.test(JSON.stringify(manifest)), 'Local filesystem path leaked into manifest');

const mcpRaw = fs.readFileSync(path.join(REL_DIR, 'mcp_config.json'), 'utf8');
assert.ok(mcpRaw.includes('${PLUGIN_ROOT}/server/server.mjs'), 'mcp_config missing ${PLUGIN_ROOT} server path');
assert.ok(mcpRaw.includes('${PLUGIN_ROOT}/dist/index.html'), 'mcp_config missing ${PLUGIN_ROOT} html path');
assert.ok(!/[A-Za-z]:[/\\]/.test(mcpRaw), 'Absolute Windows path leaked into mcp_config.json');
const mcpCfg = JSON.parse(mcpRaw);
const serverKeys = Object.keys(mcpCfg.mcpServers || {});
assert.deepEqual(serverKeys, ['studio'], 'Server key must be concise ("studio") so mcp_<plugin>_<server>_<tool> stays <= 64 chars');

const skillText = fs.readFileSync(path.join(REL_DIR, 'skills/theme-studio/SKILL.md'), 'utf8');
const skillLines = skillText.split(/\r?\n/).length;
assert.ok(skillLines <= 200, `SKILL.md exceeds 200 lines (${skillLines})`);
assert.ok(skillText.includes('agy-theme-studio_studio'), 'SKILL.md must reference namespaced server ID agy-theme-studio_studio');

const html = fs.readFileSync(path.join(REL_DIR, 'dist/index.html'), 'utf8');
assert.ok(html.includes('<!DOCTYPE html'), 'dist/index.html missing doctype');
assert.ok(html.includes('role="dialog"'), 'dist/index.html missing dialog ARIA role');
assert.ok(html.includes('focus-visible'), 'dist/index.html missing focus-visible ring rules');
assert.ok(html.length < 10 * 1024 * 1024, 'dist/index.html exceeds 10 MiB limit');
assert.ok(!html.includes('gstatic.com') && !html.includes('cdn.jsdelivr.net') && !html.includes('unpkg.com'), 'External CDN reference found in dist/index.html');
console.log(`  PASS: deterministic DEFLATE ZIP (${(zipBytes1.length / 1024).toFixed(1)} KiB), manifest, SKILL.md, a11y markers`);

console.log('=== 2. Built-in Presets WCAG AA Contrast Audit ===');
assert.ok(BUILTIN_PRESETS.length >= 6, 'Expected at least 6 built-in presets');
for (const p of BUILTIN_PRESETS) {
  const colors = {};
  for (const [k, v] of Object.entries(p.colors)) colors[k] = hexToHsla(v);
  for (const pair of WCAG_PAIRS) {
    const r = contrastRatio(colors, pair.fg, pair.bg);
    assert.ok(r >= pair.min, `WCAG FAIL in ${p.id} (${pair.label}): ${r.toFixed(2)}:1 < ${pair.min}:1`);
  }
}
console.log(`  PASS: all ${BUILTIN_PRESETS.length} presets x ${WCAG_PAIRS.length} WCAG AA pairs`);

console.log('=== 3. All 20 SVG Generators (XML + Scale + Reduced Motion + Hex Math) ===');
assert.equal(BACKGROUND_PRESETS.length, 10, 'Expected 10 backgrounds');
assert.equal(RAIL_PRESETS.length, 10, 'Expected 10 rails');
const colors = { bg: '#000000', a1: '#c5aefc', a2: '#8eb2e6', a3: '#d8daf3' };
const svgsForXml = {};
for (const p of [...BACKGROUND_PRESETS, ...RAIL_PRESETS]) {
  const isRail = p.id.startsWith('rails');
  const surf = isRail ? 'chatColumn' : 'home';
  for (const scale of [48, 96, 160]) {
    for (const animate of [true, false]) {
      const svg = buildProceduralSvg(surf, { generator: p.id, scale, animate }, colors);
      assert.ok(svg && svg.includes('http://www.w3.org/2000/svg'), `Missing SVG xmlns in ${p.id}`);
      assert.ok(Buffer.byteLength(svg, 'utf8') < 512 * 1024, `SVG exceeds 512 KiB in ${p.id}`);
      assert.ok(!/<!DOCTYPE|<!ENTITY/i.test(svg), `Forbidden DTD in ${p.id}`);
      assert.ok(!svg.includes('&'), `Unescaped & in ${p.id}`);
      assert.ok(svg.includes('prefers-reduced-motion'), `Missing prefers-reduced-motion in ${p.id}`);
      if (isRail) {
        assert.ok(svg.includes('vector-effect="non-scaling-stroke"'), `Rail ${p.id} missing non-scaling-stroke`);
      }
      if (p.id === 'hex-mesh' && animate) {
        const r = Math.max(24, Math.round((scale * 0.42) / 2) * 2);
        const paths = [...svg.matchAll(/class="hs-tip"[^>]*d="([^"]+)"/g)].map(m => m[1]);
        assert.equal(paths.length, 5, 'hex-mesh must have 5 snakes');
        for (const d of paths) {
          const pts = d.slice(2).split(' L ').map(s => s.split(' ').map(Number));
          for (let i = 1; i < pts.length; i++) {
            const err = Math.abs(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) - r);
            assert.ok(err <= 0.2, `hex-mesh edge error ${err} at scale=${scale}`);
          }
        }
      }
      if (scale === 96 && animate) svgsForXml[p.id] = svg;
    }
  }
}
execFileSync('python', [
  '-c',
  'import sys, json, xml.etree.ElementTree as ET; d = json.load(sys.stdin); [ET.fromstring(v) for v in d.values()]; print("  PASS: strict XML parsed", len(d), "SVGs")'
], { input: JSON.stringify(svgsForXml), stdio: ['pipe', 'inherit', 'inherit'] });

console.log('=== 4. Standalone Bundled MCP Server + P0/P1 Adversarial Regression Suite ===');
const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-theme-studio-test-'));
const tmpPlugins = path.join(tmpBase, 'plugins');
const tmpBackups = path.join(tmpBase, 'backups');
const tmpCwd = path.join(tmpBase, 'empty-cwd');
fs.mkdirSync(tmpPlugins, { recursive: true });
fs.mkdirSync(tmpBackups, { recursive: true });
fs.mkdirSync(tmpCwd, { recursive: true });

try {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(REL_DIR, 'server', 'server.mjs')],
    cwd: tmpCwd,
    env: {
      ...process.env,
      THEME_STUDIO_HTML: path.join(REL_DIR, 'dist', 'index.html'),
      THEME_STUDIO_PLUGINS_ROOT: tmpPlugins,
      THEME_STUDIO_BACKUP_ROOT: tmpBackups
    }
  });
  const client = new Client({ name: 'test-suite', version: '1.0.0' }, {});
  await client.connect(transport);

  // Fresh install (empty plugins dir) & 64-char MCP tool-name budget check
  const listedTools = (await client.listTools()).tools;
  for (const t of listedTools) {
    const fullMcpToolName = `mcp_${manifest.name}_${serverKeys[0]}_${t.name}`;
    assert.ok(
      /^[a-zA-Z0-9_-]{1,64}$/.test(fullMcpToolName),
      `Tool name "${fullMcpToolName}" (${fullMcpToolName.length} chars) violates 64-char host limit`
    );
  }
  const emptyLoad = await client.callTool({ name: 'app_load_themes', arguments: {} });
  assert.equal(emptyLoad.structuredContent.plugins.length, 0);
  assert.equal(emptyLoad.structuredContent.activePlugin, null);

  // Valid save + auto-create plugin.json + SVG wallpaper
  const sampleTheme = {
    id: '01-midnight-test',
    label: 'Midnight Test',
    mode: 'dark',
    seeds: { background: '#000000', foreground: '#d8daf3', primary: '#beb1d3' },
    wallpapers: { home: { src: 'assets/01-midnight-test-home.svg', rendering: 'auto', opacity: 1 } }
  };
  const save1 = await client.callTool({
    name: 'app_save_theme',
    arguments: {
      pluginDir: 'custom-antigravity-themes',
      fileName: '01-midnight-test.json',
      theme: sampleTheme,
      assets: [{ relPath: 'assets/01-midnight-test-home.svg', encoding: 'utf8', data: svgsForXml['hex-mesh'] }]
    }
  });
  assert.ok(!save1.isError, `save1 failed: ${JSON.stringify(save1)}`);

  // Rapid consecutive override saves must create 2 distinct non-colliding backups (P1-5)
  const save2 = await client.callTool({
    name: 'app_save_theme',
    arguments: { pluginDir: 'custom-antigravity-themes', fileName: '01-midnight-test.json', theme: { ...sampleTheme, label: 'v2' } }
  });
  const save3 = await client.callTool({
    name: 'app_save_theme',
    arguments: { pluginDir: 'custom-antigravity-themes', fileName: '01-midnight-test.json', theme: { ...sampleTheme, label: 'v3' } }
  });
  assert.ok(!save2.isError && !save3.isError);
  assert.notEqual(save2.structuredContent.backups[0], save3.structuredContent.backups[0], 'Backups collided');

  // P0-1 Regression: app_save_logo traversal via args.ext must be blocked
  const p0LogoTarget = path.join(tmpPlugins, 'P0_LOGO_ESCAPE.txt');
  const p0LogoRes = await client.callTool({
    name: 'app_save_logo',
    arguments: {
      pluginDir: 'custom-antigravity-themes',
      ext: '/../../../P0_LOGO_ESCAPE.txt',
      encoding: 'utf8',
      data: 'ESCAPED'
    }
  });
  assert.equal(p0LogoRes.isError, true, 'P0-1 regression: app_save_logo traversal must be rejected');
  assert.equal(fs.existsSync(p0LogoTarget), false, 'P0-1 regression: escaped file was written');

  // P0-3 Regression: executable extensions, >512 KiB SVGs, and active XSS SVGs must be blocked
  for (const badAsset of [
    { relPath: 'assets/payload.bat', encoding: 'utf8', data: '@echo off' },
    { relPath: 'assets/sub/nested.svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg"/>' },
    { relPath: 'assets/big.svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg">' + 'A'.repeat(530000) + '</svg>' },
    { relPath: 'assets/xss1.svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' },
    { relPath: 'assets/xss2.svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>' },
    { relPath: 'assets/xss3.svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"/></svg>' },
    { relPath: 'assets/ext.svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.png"/></svg>' }
  ]) {
    const r = await client.callTool({
      name: 'app_save_theme',
      arguments: { pluginDir: 'custom-antigravity-themes', fileName: '01-midnight-test.json', theme: sampleTheme, assets: [badAsset] }
    });
    assert.equal(r.isError, true, `P0-3 regression: ${badAsset.relPath} should have been rejected`);
  }

  // P0-3 Symlink / Junction Escape Regression
  const outsideDir = path.join(tmpBase, 'outside-target');
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.writeFileSync(path.join(outsideDir, 'victim.svg'), '<svg>UNTOUCHED</svg>', 'utf8');
  let junctionCreated = false;
  try {
    fs.symlinkSync(outsideDir, path.join(tmpPlugins, 'symlinked-plugin'), 'junction');
    junctionCreated = true;
  } catch {}
  if (junctionCreated) {
    const jRes = await client.callTool({
      name: 'app_save_theme',
      arguments: { pluginDir: 'symlinked-plugin', fileName: '01-t.json', theme: sampleTheme }
    });
    assert.equal(jRes.isError, true, 'P0-3 regression: symlinked plugin dir must be rejected');
  }

  // P1-1 Regression: Failed >64 KiB theme save must NOT clobber existing assets on disk
  const origSvg = fs.readFileSync(path.join(tmpPlugins, 'custom-antigravity-themes', 'assets', '01-midnight-test-home.svg'), 'utf8');
  const hugeSave = await client.callTool({
    name: 'app_save_theme',
    arguments: {
      pluginDir: 'custom-antigravity-themes',
      fileName: '01-midnight-test.json',
      theme: { ...sampleTheme, pad: 'X'.repeat(70000) },
      assets: [{ relPath: 'assets/01-midnight-test-home.svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>' }]
    }
  });
  assert.equal(hugeSave.isError, true);
  const afterSvg = fs.readFileSync(path.join(tmpPlugins, 'custom-antigravity-themes', 'assets', '01-midnight-test-home.svg'), 'utf8');
  assert.equal(afterSvg, origSvg, 'P1-1 regression: asset was clobbered before theme JSON size validation');

  // P1-2 Regression: JSONC manifests and themes (with //, /* */, URLs, trailing commas)
  const jsoncDir = path.join(tmpPlugins, 'jsonc-theme-pack');
  fs.mkdirSync(path.join(jsoncDir, 'themes'), { recursive: true });
  fs.writeFileSync(path.join(jsoncDir, 'plugin.json'), '// Header comment\n{\n  "name": "jsonc-theme-pack",\n  "homepage": "https://example.com/docs", /* block */\n}\n', 'utf8');
  fs.writeFileSync(path.join(jsoncDir, 'themes', '01-jsonc.json'), '// JSONC theme\n{\n  "id": "01-jsonc",\n  "label": "JSONC Theme",\n  "seeds": { "background": "#000000", },\n}\n', 'utf8');
  const jsoncLoad = await client.callTool({ name: 'app_load_themes', arguments: { pluginDir: 'jsonc-theme-pack' } });
  assert.equal(jsoncLoad.structuredContent.activePlugin.themes.length, 1, 'P1-2 regression: JSONC theme not loaded');
  const jsoncLogo = await client.callTool({
    name: 'app_save_logo',
    arguments: { pluginDir: 'jsonc-theme-pack', ext: 'svg', encoding: 'utf8', data: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"/>' }
  });
  assert.ok(!jsoncLogo.isError, `P1-2 regression: JSONC plugin.json logo update failed: ${JSON.stringify(jsoncLogo)}`);

  // P1-5 Regression: Windows trailing dots stripped & DOS device names rejected
  for (const reserved of ['CON', 'NUL', 'AUX', 'PRN', 'COM1', 'LPT1']) {
    const r1 = await client.callTool({ name: 'app_save_theme', arguments: { pluginDir: reserved, fileName: '01.json', theme: sampleTheme } });
    const r2 = await client.callTool({ name: 'app_save_theme', arguments: { pluginDir: 'custom-antigravity-themes', fileName: `${reserved}.json`, theme: sampleTheme } });
    assert.equal(r1.isError, true, `Reserved dir ${reserved} must be rejected`);
    assert.equal(r2.isError, true, `Reserved file ${reserved}.json must be rejected`);
  }
  const trailSave = await client.callTool({
    name: 'app_save_theme',
    arguments: { pluginDir: 'clean-trail...', fileName: '01-ok.json', theme: sampleTheme }
  });
  assert.ok(!trailSave.isError);
  assert.ok(fs.existsSync(path.join(tmpPlugins, 'clean-trail', 'themes', '01-ok.json')), 'Trailing dots must be stripped cleanly');

  await client.close();
  console.log('  PASS: all P0-1, P0-3, P1-1, P1-2, P1-5 adversarial regressions verified');
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}

console.log('=== 5. Official agy CLI Strict Validation (when installed) ===');
const agyCandidates = [
  process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.EXE') : null,
  'agy'
].filter(Boolean);
let agyBin = null;
for (const c of agyCandidates) {
  try {
    execFileSync(c, ['--version'], { stdio: 'pipe' });
    agyBin = c;
    break;
  } catch {}
}
if (agyBin) {
  for (const target of [REL_DIR, REL_ZIP, ROOT]) {
    execFileSync(agyBin, ['plugin', 'validate', '--strict', target], { stdio: 'pipe' });
  }
  console.log('  PASS: agy plugin validate --strict passed on release dir, release zip, and repo root');
} else {
  console.log('  SKIP: agy CLI not found on PATH');
}

console.log('ALL_RELEASE_TESTS_PASSED');
