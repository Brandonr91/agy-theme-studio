import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema
} from '@modelcontextprotocol/sdk/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_URI = 'ui://theme-studio/app.html';
const PLUGINS_ROOT = process.env.THEME_STUDIO_PLUGINS_ROOT || path.join(os.homedir(), '.gemini', 'config', 'plugins');
const BACKUP_ROOT = process.env.THEME_STUDIO_BACKUP_ROOT || path.join(os.tmpdir(), 'agy-theme-studio-backups');

const WIN_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const ALLOWED_ASSET_EXTS = new Set(['svg', 'png', 'jpg', 'jpeg', 'webp']);
const MAX_SVG_BYTES = 524288;       // 512 KiB
const MAX_RASTER_BYTES = 4194304;   // 4 MiB
const MAX_THEME_JSON_BYTES = 65536; // 64 KiB
let backupSeq = 0;
let tmpSeq = 0;

function getHtmlPath() {
  return process.env.THEME_STUDIO_HTML || path.join(__dirname, '..', 'dist', 'index.html');
}

function safeSegment(name) {
  const clean = String(name || '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/^[.\s-]+/, '')
    .replace(/[.\s]+$/g, '');
  if (!clean || clean.length > 96 || WIN_RESERVED_RE.test(clean)) {
    return '';
  }
  return clean;
}

function assertNoSymlinkChain(rootDir, targetPath) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Path traversal blocked.');
  }
  let realRoot = resolvedRoot;
  if (fs.existsSync(resolvedRoot)) {
    if (fs.lstatSync(resolvedRoot).isSymbolicLink()) {
      throw new Error('Symlinked plugins root blocked.');
    }
    realRoot = fs.realpathSync(resolvedRoot);
  }
  let cur = resolvedRoot;
  for (const part of rel.split(path.sep)) {
    if (!part || part === '.') continue;
    cur = path.join(cur, part);
    if (fs.existsSync(cur)) {
      if (fs.lstatSync(cur).isSymbolicLink()) {
        throw new Error('Symlink or junction target blocked.');
      }
      const realCur = fs.realpathSync(cur);
      if (realCur !== realRoot && !realCur.startsWith(realRoot + path.sep)) {
        throw new Error('Resolved path escaped plugins root.');
      }
    }
  }
}

function resolvePluginDir(dirName) {
  const clean = safeSegment(dirName);
  if (!clean) throw new Error('Invalid or reserved plugin directory name.');
  const full = path.resolve(PLUGINS_ROOT, clean);
  if (!full.startsWith(path.resolve(PLUGINS_ROOT) + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  assertNoSymlinkChain(PLUGINS_ROOT, full);
  return { dirName: clean, fullPath: full };
}

function parseJsonc(raw) {
  const src = String(raw || '');
  let noComments = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const nxt = src[i + 1];
    if (inStr) {
      noComments += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      noComments += ch;
    } else if (ch === '/' && nxt === '/') {
      i += 2;
      while (i < src.length && src[i] !== '\n') i++;
      if (i < src.length) noComments += '\n';
    } else if (ch === '/' && nxt === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i++;
    } else {
      noComments += ch;
    }
  }
  // Strip trailing commas outside strings
  let out = '';
  inStr = false;
  esc = false;
  for (let i = 0; i < noComments.length; i++) {
    const ch = noComments[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < noComments.length && /\s/.test(noComments[j])) j++;
      if (noComments[j] === '}' || noComments[j] === ']') continue;
    }
    out += ch;
  }
  return JSON.parse(out);
}

function validateSafeSvgServer(svgText) {
  const s = String(svgText || '').trim();
  if (!s) throw new Error('Empty SVG payload.');
  if (Buffer.byteLength(s, 'utf8') > MAX_SVG_BYTES) {
    throw new Error('SVG asset exceeds 512 KiB limit.');
  }
  if (!/^<svg[\s>]/i.test(s)) {
    throw new Error('SVG asset must have root <svg> element.');
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) {
    throw new Error('SVG contains forbidden DTD/ENTITY declaration.');
  }
  if (/<\s*(script|foreignObject|iframe|embed|object|applet|meta|link)\b/i.test(s)) {
    throw new Error('SVG contains forbidden active element (<script>/<foreignObject>/etc.).');
  }
  if (/\bon[a-z]+\s*=/i.test(s)) {
    throw new Error('SVG contains forbidden inline event handler attribute.');
  }
  if (/(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i.test(s)) {
    throw new Error('SVG contains forbidden script URI.');
  }
  if (/\b(?:xlink:)?href\s*=\s*["']\s*(?:https?:|\/\/)/i.test(s)) {
    throw new Error('SVG contains forbidden external network reference.');
  }
  return s.endsWith('\n') ? s : s + '\n';
}

function atomicWriteFileSync(destPath, data) {
  const tmpPath = `${destPath}.tmp-${process.pid}-${++tmpSeq}`;
  try {
    if (Buffer.isBuffer(data)) fs.writeFileSync(tmpPath, data);
    else fs.writeFileSync(tmpPath, data, 'utf8');
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function backupFileIfExists(filePath, tag) {
  if (!fs.existsSync(filePath)) return null;
  fs.mkdirSync(BACKUP_ROOT, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const seq = String(++backupSeq).padStart(4, '0');
  const dest = path.join(BACKUP_ROOT, `${stamp}-${seq}-${tag}-${path.basename(filePath)}`);
  fs.copyFileSync(filePath, dest);
  return dest;
}

function discoverThemePlugins() {
  if (!fs.existsSync(PLUGINS_ROOT)) return [];
  let realRoot;
  try {
    if (fs.lstatSync(PLUGINS_ROOT).isSymbolicLink()) return [];
    realRoot = fs.realpathSync(PLUGINS_ROOT);
  } catch {
    return [];
  }

  const out = [];
  const entries = fs.readdirSync(PLUGINS_ROOT, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    const pDir = path.join(PLUGINS_ROOT, entry.name);
    try {
      assertNoSymlinkChain(realRoot, pDir);
    } catch {
      continue;
    }
    const themesDir = path.join(pDir, 'themes');
    if (!fs.existsSync(themesDir)) continue;
    try {
      if (fs.lstatSync(themesDir).isSymbolicLink() || !fs.statSync(themesDir).isDirectory()) continue;
    } catch {
      continue;
    }
    const files = fs.readdirSync(themesDir).filter(f => f.endsWith('.json')).sort();
    if (!files.length) continue;

    let displayName = entry.name;
    try {
      const mPath = path.join(pDir, 'plugin.json');
      if (fs.existsSync(mPath) && !fs.lstatSync(mPath).isSymbolicLink()) {
        const manifest = parseJsonc(fs.readFileSync(mPath, 'utf8'));
        displayName = manifest.displayName || manifest.name || entry.name;
      }
    } catch {}

    const themes = [];
    for (const file of files) {
      try {
        const tPath = path.join(themesDir, file);
        if (fs.lstatSync(tPath).isSymbolicLink()) continue;
        const raw = fs.readFileSync(tPath, 'utf8');
        const parsed = parseJsonc(raw);
        const wallpaperSvgs = {};
        for (const surf of ['home', 'chat', 'chatColumn']) {
          const src = parsed?.wallpapers?.[surf]?.src;
          if (typeof src === 'string' && src.toLowerCase().endsWith('.svg')) {
            const wpPath = path.resolve(pDir, src);
            if (wpPath.startsWith(pDir + path.sep) && fs.existsSync(wpPath)) {
              try {
                assertNoSymlinkChain(realRoot, wpPath);
                const st = fs.statSync(wpPath);
                if (st.isFile() && st.size <= MAX_SVG_BYTES) {
                  wallpaperSvgs[surf] = {
                    src,
                    opacity: parsed.wallpapers[surf].opacity ?? 1,
                    svg: fs.readFileSync(wpPath, 'utf8')
                  };
                }
              } catch {}
            }
          }
        }
        themes.push({
          fileName: file,
          theme: parsed,
          wallpaperSvgs
        });
      } catch {}
    }

    if (themes.length) {
      out.push({ dirName: entry.name, displayName, themes });
    }
  }
  return out;
}

const server = new Server(
  { name: 'agy-theme-studio', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: 'AGY Theme Studio',
      description: 'Interactive AGY Theme Studio with live HSL sliders, WCAG AA audit, 10 animated backgrounds, 10 column rails, Smart Logo Sizer, and direct Agent edit relay.',
      mimeType: 'text/html;profile=mcp-app',
      _meta: { ui: { prefersBorder: false } }
    }
  ]
}));

server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
  if (req.params.uri !== APP_URI) {
    throw new Error(`Unknown resource: ${req.params.uri}`);
  }
  const htmlPath = getHtmlPath();
  if (!fs.existsSync(htmlPath)) {
    throw new Error(`Built HTML not found at ${htmlPath}. Run npm run build first.`);
  }
  const html = fs.readFileSync(htmlPath, 'utf8');
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: html,
        _meta: { ui: { prefersBorder: false } }
      }
    ]
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'open_theme_studio',
      title: 'Theme Studio',
      description: 'Open the interactive AGY Theme Studio in the side pane (or global sidebar) to visually tune colors, syntax, wallpapers, and logos live.',
      inputSchema: {
        type: 'object',
        properties: {
          pluginDir: { type: 'string', description: 'Optional theme plugin directory name to load.' },
          focusTab: { type: 'string', description: 'Optional initial tab: workspace, surfaces, home, chat, chatColumn, or logo.' }
        }
      },
      _meta: {
        ui: { resourceUri: APP_URI },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: 'Theme Studio', hideFloatingComposer: true },
            { type: 'global', title: 'Theme Studio' }
          ]
        }
      }
    },
    {
      name: 'app_load_themes',
      title: 'Load local theme plugins',
      description: 'App-only tool: loads installed theme plugins and their JSON/SVG assets from ~/.gemini/config/plugins.',
      inputSchema: {
        type: 'object',
        properties: {
          pluginDir: { type: 'string' }
        }
      },
      _meta: { ui: { visibility: ['app'] } }
    },
    {
      name: 'app_save_theme',
      title: 'Save theme to local plugin',
      description: 'App-only tool: saves a theme JSON and optional SVG/raster wallpapers into a local theme plugin with automatic backup.',
      inputSchema: {
        type: 'object',
        required: ['pluginDir', 'fileName', 'theme'],
        properties: {
          pluginDir: { type: 'string' },
          fileName: { type: 'string' },
          theme: { type: 'object' },
          assets: {
            type: 'array',
            items: {
              type: 'object',
              required: ['relPath', 'encoding', 'data'],
              properties: {
                relPath: { type: 'string' },
                encoding: { type: 'string', enum: ['utf8', 'base64'] },
                data: { type: 'string' }
              }
            }
          }
        }
      },
      _meta: { ui: { visibility: ['app'] } }
    },
    {
      name: 'app_save_logo',
      title: 'Save sized logo to local plugin',
      description: 'App-only tool: writes a sized PNG or SVG logo into a theme plugin assets/ folder and updates plugin.json.',
      inputSchema: {
        type: 'object',
        required: ['pluginDir', 'ext', 'encoding', 'data'],
        properties: {
          pluginDir: { type: 'string' },
          ext: { type: 'string', enum: ['png', 'svg'] },
          encoding: { type: 'string', enum: ['utf8', 'base64'] },
          data: { type: 'string' }
        }
      },
      _meta: { ui: { visibility: ['app'] } }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;

  if (name === 'open_theme_studio') {
    const plugins = discoverThemePlugins();
    const preferred = args.pluginDir
      ? plugins.find(p => p.dirName === args.pluginDir)
      : (plugins[0] || null);
    return {
      content: [
        {
          type: 'text',
          text: preferred
            ? `Opened AGY Theme Studio loaded with ${preferred.displayName} (${preferred.themes.length} presets).`
            : 'Opened AGY Theme Studio with built-in starter presets.'
        }
      ],
      structuredContent: {
        focusTab: args.focusTab || 'workspace',
        activePluginDir: preferred?.dirName || null,
        plugins: plugins.map(p => ({ dirName: p.dirName, displayName: p.displayName, count: p.themes.length }))
      }
    };
  }

  if (name === 'app_load_themes') {
    const plugins = discoverThemePlugins();
    const target = args.pluginDir
      ? plugins.find(p => p.dirName === args.pluginDir)
      : (plugins[0] || null);
    return {
      content: [{ type: 'text', text: `Loaded ${target?.themes?.length || 0} themes.` }],
      structuredContent: {
        plugins: plugins.map(p => ({ dirName: p.dirName, displayName: p.displayName, count: p.themes.length })),
        activePlugin: target
      }
    };
  }

  if (name === 'app_save_theme') {
    try {
      const { dirName, fullPath } = resolvePluginDir(args.pluginDir);
      const themesDir = path.join(fullPath, 'themes');
      const assetsDir = path.join(fullPath, 'assets');

      const cleanFile = safeSegment(args.fileName);
      if (!cleanFile || !cleanFile.endsWith('.json') || cleanFile === '.json') {
        throw new Error('Theme filename must be a valid .json filename.');
      }
      const themePath = path.join(themesDir, cleanFile);
      assertNoSymlinkChain(PLUGINS_ROOT, themePath);

      if (!args.theme || typeof args.theme !== 'object' || Array.isArray(args.theme)) {
        throw new Error('Invalid theme object.');
      }
      const jsonText = JSON.stringify(args.theme, null, 2) + '\n';
      if (Buffer.byteLength(jsonText, 'utf8') > MAX_THEME_JSON_BYTES) {
        throw new Error('Theme JSON exceeds 64 KiB limit.');
      }

      // Validate and stage all assets in memory BEFORE touching disk
      const stagedAssets = [];
      if (args.assets !== undefined) {
        if (!Array.isArray(args.assets) || args.assets.length > 16) {
          throw new Error('Invalid assets list (max 16 assets).');
        }
        for (const a of args.assets) {
          const rel = String(a?.relPath || '').replace(/\\/g, '/');
          const m = rel.match(/^assets\/([^/]+)$/);
          if (!m) {
            throw new Error(`Asset path must be a flat file under assets/: ${rel}`);
          }
          const baseName = m[1];
          if (safeSegment(baseName) !== baseName) {
            throw new Error(`Invalid or reserved asset filename: ${baseName}`);
          }
          const ext = (baseName.split('.').pop() || '').toLowerCase();
          if (!ALLOWED_ASSET_EXTS.has(ext)) {
            throw new Error(`Unsupported asset extension .${ext} (allowed: svg, png, jpg, jpeg, webp).`);
          }
          const dest = path.resolve(fullPath, 'assets', baseName);
          if (!dest.startsWith(assetsDir + path.sep)) {
            throw new Error('Asset path traversal blocked.');
          }
          assertNoSymlinkChain(PLUGINS_ROOT, dest);

          if (a.encoding !== 'utf8' && a.encoding !== 'base64') {
            throw new Error(`Invalid asset encoding for ${baseName}.`);
          }
          let payload;
          if (ext === 'svg') {
            const svgStr = a.encoding === 'base64'
              ? Buffer.from(String(a.data || ''), 'base64').toString('utf8')
              : String(a.data || '');
            payload = validateSafeSvgServer(svgStr);
          } else {
            if (a.encoding !== 'base64') {
              throw new Error(`Raster asset ${baseName} must use base64 encoding.`);
            }
            const buf = Buffer.from(String(a.data || ''), 'base64');
            if (!buf.length || buf.length > MAX_RASTER_BYTES) {
              throw new Error(`Raster asset ${baseName} exceeds 4 MiB limit.`);
            }
            payload = buf;
          }
          stagedAssets.push({ dest, payload });
        }
      }

      const manifestPath = path.join(fullPath, 'plugin.json');
      assertNoSymlinkChain(PLUGINS_ROOT, manifestPath);

      // All validations passed; perform backed-up atomic writes
      fs.mkdirSync(themesDir, { recursive: true });
      fs.mkdirSync(assetsDir, { recursive: true });

      if (!fs.existsSync(manifestPath)) {
        const manifest = {
          name: dirName,
          displayName: dirName.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          version: '1.0.0',
          description: 'Custom UI themes created with AGY Theme Studio.'
        };
        atomicWriteFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      }

      const backups = [];
      for (const item of stagedAssets) {
        const ba = backupFileIfExists(item.dest, dirName);
        if (ba) backups.push(ba);
        atomicWriteFileSync(item.dest, item.payload);
      }

      const b0 = backupFileIfExists(themePath, dirName);
      if (b0) backups.push(b0);
      atomicWriteFileSync(themePath, jsonText);

      return {
        content: [{ type: 'text', text: `Saved ${cleanFile} to ${dirName}.` }],
        structuredContent: { savedPath: themePath, backups }
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: String(err?.message || err) }]
      };
    }
  }

  if (name === 'app_save_logo') {
    try {
      if (args.ext !== 'png' && args.ext !== 'svg') {
        throw new Error('Logo extension must be "png" or "svg".');
      }
      if (args.encoding !== 'utf8' && args.encoding !== 'base64') {
        throw new Error('Invalid logo encoding.');
      }

      const { dirName, fullPath } = resolvePluginDir(args.pluginDir);
      const assetsDir = path.join(fullPath, 'assets');
      const logoFile = `logo.${args.ext}`;
      const dest = path.resolve(assetsDir, logoFile);
      if (!dest.startsWith(assetsDir + path.sep)) {
        throw new Error('Logo path traversal blocked.');
      }
      assertNoSymlinkChain(PLUGINS_ROOT, dest);

      let payload;
      if (args.ext === 'svg') {
        const svgStr = args.encoding === 'base64'
          ? Buffer.from(String(args.data || ''), 'base64').toString('utf8')
          : String(args.data || '');
        payload = validateSafeSvgServer(svgStr);
      } else {
        if (args.encoding !== 'base64') {
          throw new Error('PNG logo must use base64 encoding.');
        }
        const buf = Buffer.from(String(args.data || ''), 'base64');
        if (!buf.length || buf.length > MAX_RASTER_BYTES) {
          throw new Error('PNG logo exceeds 4 MiB limit.');
        }
        payload = buf;
      }

      const manifestPath = path.join(fullPath, 'plugin.json');
      assertNoSymlinkChain(PLUGINS_ROOT, manifestPath);
      let parsedManifest = null;
      if (fs.existsSync(manifestPath)) {
        parsedManifest = parseJsonc(fs.readFileSync(manifestPath, 'utf8'));
        if (!parsedManifest || typeof parsedManifest !== 'object' || Array.isArray(parsedManifest)) {
          throw new Error('Invalid plugin.json structure.');
        }
      }

      // All validations passed; write atomically with backups
      fs.mkdirSync(assetsDir, { recursive: true });
      backupFileIfExists(dest, dirName);
      atomicWriteFileSync(dest, payload);

      if (parsedManifest) {
        backupFileIfExists(manifestPath, dirName);
        parsedManifest.logo = `assets/${logoFile}`;
        atomicWriteFileSync(manifestPath, JSON.stringify(parsedManifest, null, 2) + '\n');
      }

      return {
        content: [{ type: 'text', text: `Saved assets/${logoFile} to ${dirName}.` }],
        structuredContent: { logoPath: dest, logoRel: `assets/${logoFile}` }
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: String(err?.message || err) }]
      };
    }
  }

  return {
    isError: true,
    content: [{ type: 'text', text: `Unknown tool: ${name}` }]
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
