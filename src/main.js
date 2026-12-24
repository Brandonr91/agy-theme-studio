import './style.css';
import { buildZipBlob, dataUrlToUint8 } from './zip.js';
import { BACKGROUND_PRESETS, RAIL_PRESETS, buildProceduralSvg, validateSvgXml } from './wallpapers.js';
import {
  BUILTIN_PRESETS,
  TAB_TOKEN_GROUPS,
  TOKEN_META,
  WCAG_PAIRS,
  contrastRatio,
  hexToHsla,
  hslaToHex,
  makeDefaultWallpapers
} from './presets.js';
import { createStudioBridge } from './bridge.js';

const HTML_ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escHtml(val) {
  return String(val ?? '').replace(/[&<>"']/g, (ch) => HTML_ESC_MAP[ch]);
}

function parseJsoncClient(raw) {
  const src = String(raw || '');
  let noComments = '';
  let inStr = false, esc = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i], nxt = src[i + 1];
    if (inStr) {
      noComments += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; noComments += ch; }
    else if (ch === '/' && nxt === '/') { i += 2; while (i < src.length && src[i] !== '\n') i++; if (i < src.length) noComments += '\n'; }
    else if (ch === '/' && nxt === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i++; }
    else noComments += ch;
  }
  let out = '';
  inStr = false; esc = false;
  for (let i = 0; i < noComments.length; i++) {
    const ch = noComments[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === ',') {
      let j = i + 1;
      while (j < noComments.length && /\s/.test(noComments[j])) j++;
      if (noComments[j] === '}' || noComments[j] === ']') continue;
    }
    out += ch;
  }
  return JSON.parse(out);
}

// ---- Root DOM shell ----
document.getElementById('root').innerHTML = `
  <!-- Floating non-shifting toast (top-right, above modals so it never hides behind overlays or covers bottom actions) -->
  <div id="toast" role="status" aria-live="polite" class="hidden fixed top-4 right-4 z-[60] max-w-md px-3.5 py-2.5 rounded-lg border surf-border surf-card shadow-xl text-xs flex items-center justify-between gap-2.5">
    <span id="toastText"></span>
    <div class="flex items-center gap-2 shrink-0">
      <button id="toastUndo" type="button" class="hidden px-2 py-1 rounded border surf-border surf-fg font-semibold cursor-pointer">Undo</button>
      <button id="toastClose" type="button" class="surf-muted cursor-pointer px-1 py-1">Dismiss</button>
    </div>
  </div>

  <!-- Destructive Action Confirmation Modal -->
  <div id="confirmModal" role="dialog" aria-modal="true" aria-labelledby="confirmModalTitle" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
    <div class="w-full max-w-md rounded-xl surf-card border surf-border shadow-2xl p-4 space-y-3.5">
      <div class="flex items-center justify-between gap-2">
        <h2 id="confirmModalTitle" class="text-sm font-semibold m-0">Confirm Action</h2>
        <button id="btnCloseConfirmModal" type="button" aria-label="Close" class="min-w-[36px] min-h-[36px] flex items-center justify-center text-sm leading-none rounded surf-muted cursor-pointer">&times;</button>
      </div>
      <p id="confirmModalBody" class="text-xs surf-muted m-0 leading-relaxed"></p>
      <div class="flex items-center justify-end gap-2 pt-2 border-t surf-border">
        <button id="btnCancelConfirmModal" type="button" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs border surf-border surf-muted cursor-pointer">Cancel</button>
        <button id="btnAcceptConfirmModal" type="button" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold border surf-danger-btn cursor-pointer">Confirm</button>
      </div>
    </div>
  </div>

  <!-- Export Plugin ZIP / Save & Apply Modal -->
  <div id="loadThemeModal" role="dialog" aria-modal="true" aria-labelledby="loadModalTitle" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
    <div class="w-full max-w-md rounded-xl surf-card border surf-border shadow-2xl p-4 space-y-3.5">
      <div class="flex items-center justify-between gap-2">
        <h2 id="loadModalTitle" class="text-sm font-semibold m-0">Export Plugin ZIP</h2>
        <button id="btnCloseLoadModal" type="button" aria-label="Close" class="min-w-[36px] min-h-[36px] flex items-center justify-center text-sm leading-none rounded surf-muted cursor-pointer">&times;</button>
      </div>
      <p id="loadModalSubtitle" class="text-xs surf-muted m-0">Name your theme to export a ready-to-install Antigravity plugin ZIP.</p>
      <label class="block space-y-1">
        <span class="text-xs surf-muted">Theme name</span>
        <input id="inpLoadThemeName" type="text" placeholder="Enter theme display name..." class="w-full min-h-[36px] px-2.5 py-1.5 rounded-md text-xs surf-bg surf-fg border surf-border" />
        <p id="loadModalError" class="hidden text-xs surf-error m-0 pt-0.5"></p>
      </label>
      <div id="loadModalOverrideWrap" class="space-y-1.5 text-xs">
        <label class="flex items-center gap-2 cursor-pointer min-h-[36px]">
          <input id="chkLoadOverride" type="checkbox" checked />
          <span id="lblLoadOverride" class="surf-fg">Save &amp; override current theme file</span>
        </label>
        <div id="loadModalTargetHint" class="text-xs font-mono surf-muted pl-5" style="font-size:11px"></div>
      </div>
      <div class="flex items-center justify-end gap-2 pt-2 border-t surf-border">
        <button id="btnCancelLoadModal" type="button" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs border surf-border surf-muted cursor-pointer">Cancel</button>
        <button id="btnConfirmLoadTheme" type="button" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold surf-primary cursor-pointer">Download Plugin ZIP</button>
      </div>
    </div>
  </div>

  <div class="max-w-6xl 2xl:max-w-[1440px] mx-auto space-y-3.5">
    <!-- Single-row desktop header -->
    <div class="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 pb-2.5 border-b surf-border">
      <div class="min-w-0 space-y-0.5">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-base 2xl:text-lg font-semibold tracking-tight m-0">AGY Theme Studio</h1>
          <span id="modeBadge" title="Standalone browser mode: edits save as a local draft and export as an installable Antigravity plugin ZIP" class="text-xs font-mono px-2 py-0.5 rounded-full border surf-border surf-muted shrink-0">Web Mode</span>
          <span id="dirtyBadge" title="You have unexported session edits (auto-saved as a local browser draft)" class="hidden text-xs font-mono px-2 py-0.5 rounded-full border surf-primary-border surf-fg shrink-0">Unsaved</span>
        </div>
        <p class="text-xs surf-muted m-0 truncate">Customize Antigravity UI colors, wallpapers, column rails, and plugin logos with live contrast checks.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <div id="uiModeSwitch" role="group" aria-label="Studio interface appearance" title="Changes Theme Studio interface appearance only (does not alter your theme preset)" class="inline-flex items-center rounded-md border surf-border p-0.5 surf-card text-xs">
          <span class="px-1.5 text-xs surf-muted select-none hidden sm:inline">Studio:</span>
          <button type="button" data-mode="system" class="min-h-[32px] px-2 py-1 rounded cursor-pointer">System</button>
          <button type="button" data-mode="dark" class="min-h-[32px] px-2 py-1 rounded cursor-pointer">Dark</button>
          <button type="button" data-mode="light" class="min-h-[32px] px-2 py-1 rounded cursor-pointer">Light</button>
        </div>
        <button id="btnImportCurrent" type="button" title="Import an Antigravity theme .json file" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium border surf-border surf-fg cursor-pointer">Import .json</button>
        <button id="btnLoadTheme" type="button" title="Name and download a ready-to-install Antigravity plugin ZIP" class="min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold surf-primary cursor-pointer">Export Plugin ZIP</button>
        <div class="relative">
          <button id="btnMoreMenu" type="button" aria-haspopup="true" aria-expanded="false" title="Share link, reset, and additional actions" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium border surf-border surf-fg cursor-pointer">More &#9662;</button>
          <div id="moreMenuPopover" class="hidden absolute right-0 mt-1.5 w-52 rounded-lg surf-card border surf-border shadow-xl py-1 z-40 text-xs">
            <button id="btnDownloadZip" type="button" class="hidden w-full min-h-[36px] text-left px-3 py-1.5 surf-fg hover:opacity-80 cursor-pointer">Download Plugin ZIP</button>
            <button id="btnShareLink" type="button" class="w-full min-h-[36px] text-left px-3 py-1.5 surf-fg hover:opacity-80 cursor-pointer">Copy Share Link</button>
            <button id="btnImportJsonMenu" type="button" class="hidden w-full min-h-[36px] text-left px-3 py-1.5 surf-fg hover:opacity-80 cursor-pointer">Import Theme .json...</button>
            <div class="my-1 border-t surf-border"></div>
            <button id="btnResetAll" type="button" class="w-full min-h-[36px] text-left px-3 py-1.5 surf-danger-btn border-0 font-medium cursor-pointer">Reset All...</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Visual Mini-Card Preset Strip -->
    <div class="rounded-xl surf-card border surf-border p-2.5 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="text-xs font-semibold uppercase tracking-wider surf-muted">Presets</span>
          <select id="selInstalledPlugin" class="hidden min-h-[36px] px-2 py-1 rounded-md text-xs surf-bg surf-fg border surf-border max-w-[180px]" title="Switch installed theme plugin"></select>
          <input id="presetLabelInput" type="text" aria-label="Active preset display name" placeholder="Preset display name" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs surf-bg surf-fg border surf-border w-52" />
          <span id="dupNameWarn" class="hidden text-xs surf-error font-medium">Duplicate name</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button id="btnUndo" type="button" title="Undo (Ctrl+Z)" disabled class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-border surf-fg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Undo</button>
          <button id="btnRedo" type="button" title="Redo (Ctrl+Y)" disabled class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-border surf-fg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Redo</button>
          <button id="btnAddPreset" type="button" title="Duplicate active preset" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-border surf-fg cursor-pointer">+ Duplicate</button>
          <button id="btnDeletePreset" type="button" title="Delete active preset from session" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-danger-btn cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Delete</button>
          <button id="btnCopyJson" type="button" title="Copy active preset JSON to clipboard" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-border surf-fg cursor-pointer">Copy JSON</button>
        </div>
      </div>
      <div id="presetStrip" class="flex items-stretch gap-2 overflow-x-auto pb-1"></div>
    </div>

    <!-- View Tabs -->
    <div id="viewTabs" role="tablist" aria-label="Theme Studio sections" class="flex flex-wrap items-center gap-1.5 pb-0.5"></div>

    <!-- Balanced 2-Column Workspace (On Side Pane <lg, Color Sliders appear immediately under Preview before Edit Relay) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div class="order-1 lg:col-span-7 space-y-3">
        <div id="stage" class="rounded-xl overflow-hidden border transition-colors"></div>
        <div id="subControls"></div>
      </div>

      <div class="order-2 lg:col-span-5 lg:row-span-2 space-y-3">
        <div class="@container rounded-xl surf-card border surf-border p-4 space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div id="catTabs"></div>
            <button id="btnResetSection" type="button" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-border surf-muted cursor-pointer"></button>
          </div>
          <div id="catSharedNote" class="hidden text-xs surf-muted -mt-1.5">Accent A and Accent B are shared with Home, Chat, and Column Rail wallpapers.</div>

          <div id="tokenPills" class="grid grid-cols-2 @[440px]:grid-cols-4 gap-1.5 max-h-[220px] overflow-y-auto pr-0.5"></div>

          <div class="pt-2.5 border-t surf-border space-y-1">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span id="activeSwatch" class="w-5 h-5 rounded border surf-border shrink-0"></span>
                <div class="min-w-0">
                  <div id="activeLabel" class="text-xs font-semibold truncate"></div>
                  <div id="activeGroup" class="text-xs surf-muted font-mono truncate" style="font-size:10px"></div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button id="btnResetToken" type="button" aria-label="Reset this token to preset baseline" title="Reset this token to preset baseline" class="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-sm border surf-border surf-muted cursor-pointer">↺</button>
                <input id="hexInput" type="text" aria-label="Token hex color" spellcheck="false" class="w-24 min-h-[36px] px-2 py-1 rounded-md text-xs font-mono surf-bg surf-fg border surf-border text-right" />
              </div>
            </div>
            <div id="hexError" class="hidden text-xs surf-error text-right" style="font-size:11px"></div>
          </div>

          <div class="grid grid-cols-1 @[420px]:grid-cols-2 gap-x-4 gap-y-2.5">
            <div class="space-y-1">
              <div class="flex justify-between text-xs"><span class="surf-muted">Hue</span><span id="valH" class="font-mono tabular-nums">0°</span></div>
              <input id="slH" type="range" min="0" max="360" class="w-full" style="background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);" />
            </div>
            <div class="space-y-1">
              <div class="flex justify-between text-xs"><span class="surf-muted">Saturation</span><span id="valS" class="font-mono tabular-nums">0%</span></div>
              <input id="slS" type="range" min="0" max="100" class="w-full" />
            </div>
            <div class="space-y-1">
              <div class="flex justify-between text-xs"><span class="surf-muted">Lightness</span><span id="valL" class="font-mono tabular-nums">0%</span></div>
              <input id="slL" type="range" min="0" max="100" class="w-full" />
            </div>
            <div id="alphaWrap" class="space-y-1">
              <div class="flex justify-between text-xs"><span class="surf-muted">Opacity / Alpha</span><span id="valA" class="font-mono tabular-nums">100%</span></div>
              <input id="slA" type="range" min="0" max="100" class="w-full" />
            </div>
          </div>

          <details class="pt-2 border-t surf-border">
            <summary class="min-h-[36px] flex items-center text-xs surf-muted cursor-pointer select-none">Inspect active preset JSON</summary>
            <pre id="jsonOut" class="mt-2 text-xs font-mono p-2.5 rounded-lg surf-bg border surf-border overflow-x-auto max-h-[200px] overflow-y-auto m-0 leading-relaxed"></pre>
          </details>
        </div>

        <div class="rounded-xl surf-card border surf-border p-3.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold uppercase tracking-wider surf-muted">Live WCAG AA Contrast Audit</span>
            <span id="wcagSummary" class="text-xs font-mono font-semibold"></span>
          </div>
          <div id="wcagGrid" class="grid grid-cols-3 gap-1.5"></div>
        </div>
      </div>

      <div id="sectionChatHost" class="order-3 lg:col-span-7"></div>
    </div>
  </div>
  <input id="logoFileInput" type="file" accept=".png,.svg,.jpg,.jpeg,.webp,image/png,image/svg+xml,image/jpeg,image/webp" class="hidden" />
  <input id="wpFileInput" type="file" accept=".svg,.webp,.png,.jpg,.jpeg,image/svg+xml,image/webp,image/png,image/jpeg" class="hidden" />
  <input id="themeJsonInput" type="file" accept=".json,application/json" class="hidden" />
`;

// ---- Toast (with optional Undo action) ----
let toastTimer = null;
let toastUndoAction = null;
function hideToast() {
  document.getElementById('toast').classList.add('hidden');
  document.getElementById('toastUndo').classList.add('hidden');
  toastUndoAction = null;
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
}
function showToast(msg, opts = {}) {
  document.getElementById('toastText').textContent = msg;
  const undoBtn = document.getElementById('toastUndo');
  if (typeof opts.onUndo === 'function') {
    toastUndoAction = opts.onUndo;
    undoBtn.classList.remove('hidden');
  } else {
    toastUndoAction = null;
    undoBtn.classList.add('hidden');
  }
  document.getElementById('toast').classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, opts.onUndo ? 8000 : 5000);
}
document.getElementById('toastClose').onclick = hideToast;
document.getElementById('toastUndo').onclick = () => {
  const fn = toastUndoAction;
  hideToast();
  if (fn) fn();
};

// ---- Confirmation Modal ----
const confirmModal = document.getElementById('confirmModal');
let confirmAcceptAction = null;
let confirmReturnFocus = null;
function openConfirmModal({ title, body, confirmLabel = 'Confirm', onConfirm }) {
  const activeEl = document.activeElement;
  confirmReturnFocus = (activeEl && activeEl.closest?.('#moreMenuPopover'))
    ? document.getElementById('btnMoreMenu')
    : activeEl;
  confirmAcceptAction = onConfirm;
  document.getElementById('confirmModalTitle').textContent = title;
  document.getElementById('confirmModalBody').textContent = body;
  document.getElementById('btnAcceptConfirmModal').textContent = confirmLabel;
  confirmModal.classList.remove('hidden');
  setTimeout(() => document.getElementById('btnCancelConfirmModal')?.focus(), 10);
}
function closeConfirmModal() {
  const wasOpen = !confirmModal.classList.contains('hidden');
  confirmModal.classList.add('hidden');
  confirmAcceptAction = null;
  if (wasOpen && confirmReturnFocus?.focus && confirmReturnFocus.offsetParent !== null) {
    confirmReturnFocus.focus();
  }
}
confirmModal.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || confirmModal.classList.contains('hidden')) return;
  const focusables = [...confirmModal.querySelectorAll('button:not([disabled])')]
    .filter(el => el.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
document.getElementById('btnCloseConfirmModal').onclick = closeConfirmModal;
document.getElementById('btnCancelConfirmModal').onclick = closeConfirmModal;
document.getElementById('btnAcceptConfirmModal').onclick = () => {
  const fn = confirmAcceptAction;
  closeConfirmModal();
  if (fn) fn();
};
confirmModal.addEventListener('click', (e) => {
  if (e.target === confirmModal) closeConfirmModal();
});

// ---- UI Mode (System / Dark / Light) ----
const UI_MODE_KEY = 'agy_theme_studio_ui_mode';
let uiMode = 'system';
try { uiMode = localStorage.getItem(UI_MODE_KEY) || 'system'; } catch {}
function applyUiMode(mode) {
  uiMode = mode;
  try { localStorage.setItem(UI_MODE_KEY, mode); } catch {}
  if (mode === 'system') document.documentElement.removeAttribute('data-ui-mode');
  else document.documentElement.setAttribute('data-ui-mode', mode);
  document.querySelectorAll('#uiModeSwitch button').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.className = active
      ? 'min-h-[32px] px-2 py-1 rounded cursor-pointer font-medium surf-primary'
      : 'min-h-[32px] px-2 py-1 rounded cursor-pointer surf-muted';
  });
}
document.querySelectorAll('#uiModeSwitch button').forEach((b) => { b.onclick = () => applyUiMode(b.dataset.mode); });

// ---- State, Undo/Redo, Dirty Tracking & Web Draft Persistence ----
const DRAFT_STORAGE_KEY = 'agy_theme_studio_web_draft_v1';
const BUILTIN_IDS = new Set(BUILTIN_PRESETS.map(p => p.id));
let presets = [];
let activePresetIdx = 0;
let activePluginDir = null;
let installedPlugins = [];
let activeView = 0;
let activeCat = 'text';
let activeToken = 'foreground';
let activeSvgColorIdx = null; // when editing an extracted color inside a custom SVG
let pendingWpSurface = 'home';
let selectedElement = null; // { id, label, token?, cat? }
let hasSessionExports = false;
let shouldScrollActivePreset = false;

const undoStack = [];
const redoStack = [];
const MAX_UNDO = 40;

function serializeSessionState() {
  return JSON.stringify({ presets, activePresetIdx });
}

function isValidPresetSnapshot(p) {
  if (!p || typeof p !== 'object' || typeof p.label !== 'string' || !p.colors || typeof p.colors !== 'object') return false;
  for (const k of Object.keys(TOKEN_META)) {
    const t = p.colors[k];
    if (!t || typeof t.h !== 'number' || typeof t.s !== 'number' || typeof t.l !== 'number' || typeof t.a !== 'number') return false;
  }
  if (!p.wallpapers || typeof p.wallpapers !== 'object') return false;
  for (const surf of ['home', 'chat', 'chatColumn']) {
    const wp = p.wallpapers[surf];
    if (!wp || typeof wp !== 'object' || typeof wp.generator !== 'string') return false;
    if (wp.customDataUrl && (typeof wp.customDataUrl !== 'string' || !/^data:image\/[a-z0-9.+-]+;base64,/i.test(wp.customDataUrl) || /["'<>]/.test(wp.customDataUrl))) {
      return false;
    }
  }
  return true;
}

function restoreSessionSnapshot(raw) {
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data.presets) || !data.presets.length) return false;
    if (!data.presets.every(isValidPresetSnapshot)) return false;
    presets = data.presets;
    activePresetIdx = Math.max(0, Math.min(presets.length - 1, Number(data.activePresetIdx) || 0));
    activeSvgColorIdx = null;
    shouldScrollActivePreset = true;
    return true;
  } catch {
    return false;
  }
}

function syncUndoButtons() {
  const u = document.getElementById('btnUndo');
  const r = document.getElementById('btnRedo');
  if (u) u.disabled = undoStack.length === 0;
  if (r) r.disabled = redoStack.length === 0;
}

function pushUndoSnapshot() {
  if (!presets.length) return;
  const snap = serializeSessionState();
  if (undoStack.length && undoStack[undoStack.length - 1] === snap) return;
  undoStack.push(snap);
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  redoStack.length = 0;
  syncUndoButtons();
}

function performUndo() {
  if (!undoStack.length) return;
  redoStack.push(serializeSessionState());
  const prev = undoStack.pop();
  if (restoreSessionSnapshot(prev)) {
    hasSessionExports = false;
    renderAll();
    showToast('Undid last change.');
  }
  syncUndoButtons();
}

function performRedo() {
  if (!redoStack.length) return;
  undoStack.push(serializeSessionState());
  const next = redoStack.pop();
  if (restoreSessionSnapshot(next)) {
    hasSessionExports = false;
    renderAll();
    showToast('Redid change.');
  }
  syncUndoButtons();
}

function isPresetDirty(p) {
  if (!p) return false;
  const base = p.baselineColors || {};
  for (const k of Object.keys(TOKEN_META)) {
    if (base[k] && hex(k, p).toLowerCase() !== String(base[k]).toLowerCase()) return true;
  }
  if (p.baselineLabel && p.label !== p.baselineLabel) return true;
  const defWp = makeDefaultWallpapers();
  for (const surf of ['home', 'chat', 'chatColumn']) {
    const wp = p.wallpapers?.[surf];
    const baseWp = p.baselineWallpapers?.[surf] || defWp[surf];
    if (!wp) continue;
    if (wp.generator !== baseWp.generator || wp.opacity !== baseWp.opacity || wp.scale !== baseWp.scale || wp.animate !== baseWp.animate) {
      return true;
    }
  }
  return false;
}

function hasAnyUnsavedChanges() {
  if (hasSessionExports) return false;
  if (logoState.img) return true;
  if (presets.length !== BUILTIN_PRESETS.length && !activePluginDir) return true;
  return presets.some(isPresetDirty);
}

function saveWebDraft() {
  if (bridge.isMcpApp || window.parent !== window) return;
  try {
    if (!hasAnyUnsavedChanges() && presets.length === BUILTIN_PRESETS.length) {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      return;
    }
    const payload = serializeSessionState();
    if (payload.length < 1500000) localStorage.setItem(DRAFT_STORAGE_KEY, payload);
  } catch {}
}

function tryRestoreWebDraft() {
  if (bridge.isMcpApp || window.parent !== window) return false;
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return false;
    return restoreSessionSnapshot(raw);
  } catch {
    return false;
  }
}

function clearWebDraft() {
  try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch {}
}

function updateDirtyIndicator() {
  const dirty = hasAnyUnsavedChanges();
  const badge = document.getElementById('dirtyBadge');
  if (badge) badge.classList.toggle('hidden', !dirty);
  saveWebDraft();
}

function markAllPresetsClean() {
  presets.forEach((p) => {
    const base = {};
    for (const k of Object.keys(TOKEN_META)) base[k] = hex(k, p);
    p.baselineColors = base;
    p.baselineLabel = p.label;
    p.baselineWallpapers = JSON.parse(JSON.stringify(p.wallpapers || makeDefaultWallpapers()));
  });
  hasSessionExports = true;
  updateDirtyIndicator();
}

function syncHeaderModeState() {
  const isMcp = bridge.isMcpApp && bridge.canTools;
  const btnLoad = document.getElementById('btnLoadTheme');
  const btnImport = document.getElementById('btnImportCurrent');
  const btnDlZip = document.getElementById('btnDownloadZip');
  const btnImpJson = document.getElementById('btnImportJsonMenu');
  if (btnLoad) {
    btnLoad.textContent = isMcp ? 'Save & Apply' : 'Export Plugin ZIP';
    btnLoad.title = isMcp
      ? 'Save and apply this theme directly into Antigravity'
      : 'Name and download a ready-to-install Antigravity plugin ZIP';
  }
  if (btnImport) {
    btnImport.textContent = isMcp ? 'Import Current' : 'Import .json';
    btnImport.title = isMcp
      ? 'Import colors from your active Antigravity theme'
      : 'Import an Antigravity theme .json file';
  }
  if (btnDlZip) btnDlZip.classList.toggle('hidden', !isMcp);
  if (btnImpJson) btnImpJson.classList.toggle('hidden', !isMcp);
}

const SURFACE_UI = {
  home:       { title: 'Home Wallpaper Controls', resetBtn: 'Reset Style',      badge: 'Home Wallpaper' },
  chat:       { title: 'Chat Wallpaper Controls', resetBtn: 'Reset Style',      badge: 'Chat Wallpaper' },
  chatColumn: { title: 'Column Rail Controls',    resetBtn: 'Reset Rail Style', badge: 'Column Rails' }
};

function getGeneratorLabel(surface, genId) {
  if (!genId || genId === 'none') return 'None (flat)';
  if (genId === 'custom') return 'Custom Asset';
  const legacyMap = { waves: 'pulse-waves', grid: 'circuit-grid', glow: 'agy-monogram', 'aurora-veil': 'agy-monogram', dust: 'dot-constellation', 'sonar-rings': 'fibonacci-spiral' };
  const resolved = legacyMap[genId] || genId;
  const list = surface === 'chatColumn' ? RAIL_PRESETS : BACKGROUND_PRESETS;
  const found = list.find(item => item.id === resolved);
  return found ? found.label.replace(/^\d+\s*·\s*/, '') : resolved;
}

const SVG_COLOR_PRESETS = [
  { id: 'original',   label: 'Original SVG Colors',       colors: null },
  { id: 'lilac-ice',  label: 'Monochrome Lilac & Ice',    colors: ['#78a0f7','#80d0ff','#c9a8ff','#e4d8f8','#b8e7ff','#d6edff'] },
  { id: 'arctic-jade',label: 'Arctic Jade & Quartz',      colors: ['#4fb899','#8cdbc0','#bfb2d4','#d8f5eb','#a8d8e6','#e8e2f5'] },
  { id: 'amethyst',   label: 'Smoky Amethyst',            colors: ['#8b74bd','#bfb2d4','#a58ee0','#dfd6f2','#c9bee8','#ede8f8'] },
  { id: 'glacier',    label: 'Glacier Cyan',              colors: ['#38bdf8','#7dcfff','#60a5fa','#bae6fd','#a5f3fc','#e0f2fe'] },
  { id: 'emerald',    label: 'Matrix Emerald',            colors: ['#16a34a','#4ade80','#86efac','#bbf7d0','#34d399','#d1fae5'] },
  { id: 'tokyo',      label: 'Tokyo Neon',                colors: ['#7aa2f7','#bb9af7','#7dcfff','#f7768e','#9ece6a','#c0caf5'] },
  { id: 'sakura',     label: 'Cyber Sakura',              colors: ['#ec4899','#f472b6','#c084fc','#fbcfe8','#7dd3fc','#fce7f3'] },
  { id: 'amber',      label: 'Molten Amber & Gold',       colors: ['#f59e0b','#fcd34d','#fb923c','#fde68a','#f97316','#fef3c7'] },
  { id: 'crimson',    label: 'Crimson Plasma',            colors: ['#ef4444','#f87171','#fb7185','#fecaca','#fda4af','#ffe4e6'] },
  { id: 'champagne',  label: 'Champagne Quartz',          colors: ['#c9a66b','#e8c47c','#bfb2d4','#f2e2b8','#d9b89c','#f7f0dc'] },
  { id: 'aurora',     label: 'Northern Aurora',           colors: ['#2dd4bf','#34d399','#818cf8','#a7f3d0','#c4b5fd','#ccfbf1'] },
  { id: 'ultraviolet',label: 'Ultraviolet Synth',         colors: ['#a855f7','#e879f9','#38bdf8','#f0abfc','#818cf8','#f5d0fe'] },
  { id: 'silver',     label: 'Stealth Silver',            colors: ['#71717a','#a1a1aa','#d4d4d8','#e4e4e7','#cbd5e1','#f4f4f5'] },
  { id: 'biolume',    label: 'Deep Sea Biolume',          colors: ['#0284c7','#22d3ee','#2dd4bf','#67e8f9','#5eead4','#cffafe'] },
  { id: 'vapor',      label: 'Sunset Vapor',              colors: ['#f97316','#f43f5e','#a855f7','#fdba74','#fda4af','#d8b4fe'] },
  { id: 'moss',       label: 'Obsidian Moss',             colors: ['#4d6b12','#84cc16','#a3e635','#bef264','#65a30d','#ecfccb'] }
];

function extractSvgPalette(svgText) {
  if (!svgText) return [];
  const counts = new Map();
  const matches = svgText.match(/#[0-9a-fA-F]{6}\b/g) || [];
  for (const m of matches) {
    const low = m.toLowerCase();
    if (low === '#000000' || low === '#ffffff') continue;
    counts.set(low, (counts.get(low) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([orig]) => ({ orig, cur: hexToHsla(orig) }));
}

function getEffectiveCustomSvg(wp) {
  const base = wp?.originalCustomSvg || wp?.customSvg;
  if (!base) return null;
  if (!Array.isArray(wp.svgPalette) || !wp.svgPalette.length) return base;
  const map = new Map();
  for (const entry of wp.svgPalette) {
    map.set(entry.orig.toLowerCase(), hslaToHex({ ...entry.cur, a: 100 }, false));
  }
  return base.replace(/#[0-9a-fA-F]{6}\b/g, (m) => map.get(m.toLowerCase()) || m);
}

function getActiveWpSurface() {
  const id = VIEWS[activeView]?.id;
  return (id === 'home' || id === 'chat' || id === 'chatColumn') ? id : null;
}

function getActiveCustomWp() {
  const surf = getActiveWpSurface();
  if (!surf) return null;
  const wp = curPreset().wallpapers[surf];
  if (!wp || wp.generator !== 'custom' || !(wp.originalCustomSvg || wp.customSvg)) return null;
  if (!Array.isArray(wp.svgPalette)) {
    wp.originalCustomSvg = wp.originalCustomSvg || wp.customSvg;
    wp.svgPalette = extractSvgPalette(wp.originalCustomSvg);
  }
  return wp;
}

const ELEMENT_META = {
  'sidebar':        { label: 'Sidebar',            token: 'sidebar' },
  'user-card':      { label: 'User Prompt Card',   token: 'card' },
  'prose':          { label: 'Body Prose & Links', token: 'foreground' },
  'code-block':     { label: 'Syntax Code Block',  token: 'keyword', cat: 'syntax' },
  'composer':       { label: 'Prompt Composer',    token: 'primary' },
  'status-bar':     { label: 'Status & Diffs',     token: 'success' },
  'background':     { label: 'Main Background',    token: 'background' },
  'card-surface':   { label: 'Card Surface',       token: 'cardBorder' },
  'home-wallpaper': { label: 'Home Wallpaper',     token: 'wpAccentA' },
  'home-pill':      { label: 'Home Greeting Pill', token: 'cardBorder' },
  'chat-wallpaper': { label: 'Chat Wallpaper',     token: 'wpAccentA' },
  'column-rails':   { label: 'Column Rails',       token: 'wpAccentA' },
  'logo-badge':     { label: 'Plugin Logo',        token: 'wpAccentA' }
};

function elCls(id) {
  return `el-pick${selectedElement?.id === id ? ' el-picked' : ''}`;
}

const sectionChats = {
  workspace:  { draft: '', history: [] },
  surfaces:   { draft: '', history: [] },
  home:       { draft: '', history: [] },
  chat:       { draft: '', history: [] },
  chatColumn: { draft: '', history: [] },
  logo:       { draft: '', history: [] }
};

function clonePreset(p) {
  const colors = {};
  const normalizedBaseline = {};
  for (const [k, def] of Object.entries(TOKEN_META)) {
    const parsed = hexToHsla(p.colors?.[k]) || hexToHsla('#000000');
    if (!def.alpha) parsed.a = 100;
    colors[k] = parsed;
    normalizedBaseline[k] = hslaToHex(parsed, def.alpha);
  }
  const wps = p.wallpapers || makeDefaultWallpapers();
  return {
    id: p.id,
    fileName: p.fileName || `${p.id}.json`,
    label: p.label,
    baselineLabel: p.label,
    baselineColors: normalizedBaseline,
    baselineWallpapers: JSON.parse(JSON.stringify(wps)),
    colors,
    wallpapers: wps,
    extraSeeds: p.extraSeeds || {}
  };
}

function initBuiltinPresets() {
  presets = BUILTIN_PRESETS.map(clonePreset);
  activePresetIdx = 0;
}

function curPreset() { return presets[activePresetIdx]; }
function curColors() { return curPreset().colors; }
function hex(key, p = curPreset()) { return hslaToHex(p.colors[key], TOKEN_META[key].alpha); }
function solidHex(key, p = curPreset()) { return hslaToHex({ ...p.colors[key], a: 100 }, false); }
function css(key, p = curPreset()) {
  const t = p.colors[key];
  return `hsla(${t.h}, ${t.s}%, ${t.l}%, ${(t.a / 100).toFixed(2)})`;
}

function getWpColors(p = curPreset()) {
  return {
    bg: solidHex('background', p),
    a1: solidHex('wpAccentA', p),
    a2: solidHex('wpAccentB', p),
    a3: solidHex('foreground', p)
  };
}

function getEffectiveSurfaceSvg(surface, p = curPreset()) {
  const wp = p.wallpapers[surface];
  if (!wp || wp.generator === 'none') return null;
  return wp.generator === 'custom'
    ? getEffectiveCustomSvg(wp)
    : buildProceduralSvg(surface, wp, getWpColors(p));
}

function getWallpaperImgSrc(surface, p = curPreset()) {
  const wp = p.wallpapers[surface];
  if (!wp || wp.generator === 'none') return null;
  if (wp.generator === 'custom' && wp.customDataUrl) return wp.customDataUrl;
  const svg = getEffectiveSurfaceSvg(surface, p);
  if (!svg) return null;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function cloneWallpapersForNewPreset(wps) {
  const copy = JSON.parse(JSON.stringify(wps || makeDefaultWallpapers()));
  for (const surf of ['home', 'chat', 'chatColumn']) {
    if (copy[surf]) delete copy[surf].originalRelPath;
  }
  return copy;
}

// Convert local plugin themes from app_load_themes into studio presets
function hydrateLocalPlugin(activePlugin) {
  if (!activePlugin || !Array.isArray(activePlugin.themes) || !activePlugin.themes.length) return;
  activePluginDir = activePlugin.dirName;
  const fallback = BUILTIN_PRESETS[0].colors;
  presets = activePlugin.themes.map(({ fileName, theme, wallpaperSvgs }) => {
    const mergedColors = { ...fallback };
    const extraSeeds = {};
    for (const [k, v] of Object.entries(theme.seeds || {})) {
      if (TOKEN_META[k] && typeof v === 'string') mergedColors[k] = v;
      else if (typeof v === 'string') extraSeeds[k] = v;
    }
    for (const [k, v] of Object.entries(theme.syntax || {})) {
      if (TOKEN_META[k] && typeof v === 'string') mergedColors[k] = v;
    }
    mergedColors.wpAccentA = mergedColors.link || fallback.wpAccentA;
    mergedColors.wpAccentB = mergedColors.codeForeground || fallback.wpAccentB;

    const wps = makeDefaultWallpapers();
    for (const surf of ['home', 'chat', 'chatColumn']) {
      const info = wallpaperSvgs?.[surf];
      if (info?.svg) {
        wps[surf] = {
          generator: 'custom',
          opacity: Math.round((info.opacity ?? 1) * 100),
          scale: 96,
          animate: true,
          customSvg: info.svg,
          originalCustomSvg: info.svg,
          svgPalette: extractSvgPalette(info.svg),
          customDataUrl: null,
          customExt: 'svg',
          customName: info.src,
          originalRelPath: info.src
        };
      }
    }
    return clonePreset({
      id: theme.id || fileName.replace(/\.json$/i, ''),
      fileName,
      label: theme.label || theme.id || fileName,
      colors: mergedColors,
      wallpapers: wps,
      extraSeeds
    });
  });
  activePresetIdx = 0;
  undoStack.length = 0;
  redoStack.length = 0;
  hasSessionExports = false;
  showToast(`Loaded ${presets.length} live presets from ${activePlugin.displayName}.`);
  renderAll();
}

// ---- Smart Logo Sizer ----
const logoState = {
  img: null, fileName: '', origW: 0, origH: 0, trimBox: null,
  autoTrim: true, marginPct: 10, fitMode: 'contain',
  badgeFill: 'transparent', exportSize: 512, dataUrl: null
};
function resetLogoState() {
  Object.assign(logoState, { img: null, fileName: '', origW: 0, origH: 0, trimBox: null, autoTrim: true, marginPct: 10, fitMode: 'contain', badgeFill: 'transparent', exportSize: 512, dataUrl: null });
  if (fileInput) fileInput.value = '';
}
function detectSmartBounds(img) {
  const scale = Math.min(1, 512 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 256) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 256) * scale));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let hasAlpha = false;
  for (let i = 3; i < data.length; i += 16) if (data[i] < 245) { hasAlpha = true; break; }
  const bgR = data[0], bgG = data[1], bgB = data[2];
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const ok = hasAlpha ? data[i+3] > 12 : (Math.abs(data[i]-bgR)+Math.abs(data[i+1]-bgG)+Math.abs(data[i+2]-bgB)) > 28;
    if (ok) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  return { x: Math.floor(minX/scale), y: Math.floor(minY/scale), w: Math.max(1, Math.ceil((maxX-minX+1)/scale)), h: Math.max(1, Math.ceil((maxY-minY+1)/scale)) };
}
function renderSizedLogo() {
  if (!logoState.img) { logoState.dataUrl = null; return null; }
  const size = logoState.exportSize;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const pad = Math.round(size * (logoState.marginPct / 100));
  if (logoState.badgeFill !== 'transparent') {
    const r = logoState.badgeFill === 'rounded' ? Math.round(size * 0.18) : 0;
    const inset = Math.round(size * 0.08), bw = size - inset * 2;
    ctx.save(); ctx.beginPath(); ctx.roundRect(inset, inset, bw, bw, r);
    ctx.fillStyle = solidHex('background'); ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.016); ctx.strokeStyle = solidHex('wpAccentA'); ctx.stroke(); ctx.clip();
  }
  const src = (logoState.autoTrim && logoState.trimBox) ? logoState.trimBox : { x:0, y:0, w:logoState.origW, h:logoState.origH };
  const innerPad = logoState.badgeFill === 'transparent' ? pad : Math.round(size * 0.16);
  const box = Math.max(16, size - innerPad * 2);
  const sc = logoState.fitMode === 'cover' ? Math.max(box/src.w, box/src.h) : Math.min(box/src.w, box/src.h);
  const dw = src.w * sc, dh = src.h * sc;
  ctx.drawImage(logoState.img, src.x, src.y, src.w, src.h, (size-dw)/2, (size-dh)/2, dw, dh);
  if (logoState.badgeFill !== 'transparent') ctx.restore();
  logoState.dataUrl = c.toDataURL('image/png');
  return logoState.dataUrl;
}
function defaultLogoSvgText() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect x="13" y="13" width="102" height="102" rx="18" fill="${solidHex('background')}" stroke="${solidHex('primary')}" stroke-width="2.5"/><circle cx="64" cy="64" r="24" fill="none" stroke="${solidHex('wpAccentA')}" stroke-width="2.5"/><circle cx="64" cy="64" r="7" fill="${solidHex('wpAccentB')}"/></svg>`;
}

// ---- Section Relay Builder ----
function buildSectionRelayPrompt(viewId, userEdit, targetEl = selectedElement) {
  const p = curPreset();
  const colors = {};
  for (const k of Object.keys(TOKEN_META)) colors[k] = hex(k, p);
  const elTag = targetEl ? ` -> target element: "${targetEl.label}" (${targetEl.id})` : '';
  const locTag = activePluginDir ? ` (plugin: ${activePluginDir}, file: ${p.fileName})` : '';

  if (viewId === 'home' || viewId === 'chat' || viewId === 'chatColumn') {
    const curSvg = getEffectiveSurfaceSvg(viewId, p);
    const lines = [
      `Edit Antigravity theme "${p.label}"${locTag} on wallpapers.${viewId}${elTag}.`,
      `Requested edit: "${userEdit}"`,
      `Colors: bg ${solidHex('background')}, accent1 ${solidHex('wpAccentA')}, accent2 ${solidHex('wpAccentB')}, fg ${solidHex('foreground')}, border ${hex('border')}, cardBorder ${hex('cardBorder')}.`,
      `Apply the edit to disk and call open_theme_studio to refresh my Theme Studio panel live.`
    ];
    if (curSvg) lines.push(``, `Current SVG:`, curSvg);
    return lines.join('\n');
  }
  return [
    `Edit Antigravity theme "${p.label}"${locTag} (section: "${viewId}"${elTag}).`,
    `Requested edit: "${userEdit}"`,
    `Apply the edit to disk and call open_theme_studio to refresh my Theme Studio panel live.`,
    ``,
    `Current theme tokens:`,
    JSON.stringify(colors, null, 2)
  ].join('\n');
}

// ---- Universal Reply Applier ----
function applyUniversalReply(rawText, viewId) {
  const txt = (rawText || '').trim();
  if (!txt) { showToast('Paste a #import= link, <svg>...</svg>, or JSON reply first.'); return; }
  const m = txt.match(/#import=([A-Za-z0-9_-]+)/);
  if (m) { window.location.hash = `#import=${m[1]}`; tryImportFromHash(); return; }
  const svgMatch = txt.match(/<svg[\s\S]*?<\/svg>/i);
  if (svgMatch) {
    const res = validateSvgXml(svgMatch[0]);
    if (!res.ok) { showToast(`SVG rejected: ${res.error}`); return; }
    if (viewId === 'logo') {
      const img = new Image();
      img.onload = () => {
        logoState.img = img; logoState.fileName = 'antigravity-logo.svg';
        logoState.origW = img.naturalWidth || 512; logoState.origH = img.naturalHeight || 512;
        logoState.trimBox = detectSmartBounds(img);
        renderSizedLogo(); renderStage();
        showToast('Applied SVG into Smart Logo Sizer.');
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(res.svg);
      return;
    }
    const surf = ['home','chat','chatColumn'].includes(viewId) ? viewId : 'home';
    const wp = curPreset().wallpapers[surf];
    wp.generator = 'custom'; wp.customSvg = res.svg; wp.originalCustomSvg = res.svg; wp.svgPalette = extractSvgPalette(res.svg); wp.customDataUrl = null; wp.customExt = 'svg'; delete wp.originalRelPath;
    wp.customName = `applied-${surf}.svg (${(new Blob([res.svg]).size/1024).toFixed(1)} KiB)`;
    showToast(`Applied SVG into wallpapers.${surf}.`);
    renderAll();
    return;
  }
  const jsonMatch = txt.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const obj = JSON.parse(jsonMatch[0]);
      const merged = { ...(obj.colors || {}), ...(obj.seeds || {}), ...(obj.syntax || {}), ...obj };
      let applied = 0;
      for (const [k, v] of Object.entries(merged)) {
        if (TOKEN_META[k] && typeof v === 'string') {
          const parsed = hexToHsla(v);
          if (parsed) {
            if (!TOKEN_META[k].alpha) parsed.a = 100;
            curColors()[k] = parsed;
            applied++;
          }
        }
      }
      if (obj.label && typeof obj.label === 'string') curPreset().label = obj.label.slice(0, 60);
      if (applied > 0) { showToast(`Applied ${applied} color token(s) from pasted JSON.`); renderAll(); return; }
    } catch {}
  }
  showToast('Could not detect a #import= link, valid <svg>, or theme JSON.');
}

// ---- Build Antigravity JSON + Assets for Save / Export ----
function buildPresetPayload(p, idx) {
  const seeds = { ...(p.extraSeeds || {}) };
  const syntax = {};
  for (const [k, def] of Object.entries(TOKEN_META)) {
    if (def.section === 'seeds') seeds[k] = hex(k, p);
    else if (def.section === 'syntax') syntax[k] = solidHex(k, p);
  }
  const slug = p.id || `${String(idx + 1).padStart(2, '0')}-custom-theme`;
  const mode = (p.colors.background?.l ?? 0) >= 55 ? 'light' : 'dark';
  const out = { id: slug, label: p.label, mode, seeds, syntax };
  const wallpapers = {};
  const assets = [];

  for (const surf of ['home', 'chat', 'chatColumn']) {
    const wp = p.wallpapers[surf];
    if (!wp || wp.generator === 'none') continue;
    const ext = (wp.generator === 'custom' && wp.customExt) ? wp.customExt : 'svg';
    const relPath = (wp.generator === 'custom' && wp.originalRelPath && wp.originalRelPath.startsWith('assets/'))
      ? wp.originalRelPath
      : `assets/${slug}-${surf}.${ext}`;
    wallpapers[surf] = { src: relPath, rendering: 'auto', opacity: Number((wp.opacity / 100).toFixed(2)) };
    if (wp.generator === 'custom' && wp.customDataUrl) {
      assets.push({ relPath, encoding: 'base64', data: wp.customDataUrl.split(',')[1] || '' });
    } else {
      const svg = wp.generator === 'custom'
        ? getEffectiveCustomSvg(wp)
        : buildProceduralSvg(surf, wp, getWpColors(p));
      if (svg) assets.push({ relPath, encoding: 'utf8', data: svg + '\n' });
    }
  }
  if (Object.keys(wallpapers).length) out.wallpapers = wallpapers;
  return { theme: out, assets };
}

// ---- Views ----
function renderWallpaperSubControls(surface) {
  const wp = curPreset().wallpapers[surface];
  const ui = SURFACE_UI[surface] || { title: `${surface} Controls`, resetBtn: 'Reset Style' };
  const legacyMap = { waves: 'pulse-waves', grid: 'circuit-grid', glow: 'agy-monogram', 'aurora-veil': 'agy-monogram', dust: 'dot-constellation', 'sonar-rings': 'fibonacci-spiral' };
  const curGen = legacyMap[wp.generator] || wp.generator;
  const genOpts = surface === 'chatColumn'
    ? [
        ['none', 'None (flat)'],
        ...RAIL_PRESETS.map(r => [r.id, r.label]),
        ['custom', 'Custom SVG / Image']
      ]
    : [
        ['none', 'None (flat)'],
        ...BACKGROUND_PRESETS.map(b => [b.id, b.label]),
        ['custom', 'Custom SVG / Image']
      ];
  return `
    <div class="rounded-xl surf-card border surf-border p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-semibold uppercase tracking-wider surf-muted">${ui.title}</span>
        <div class="flex items-center gap-1.5">
          <button id="btnUploadWp" type="button" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-border surf-fg cursor-pointer">Upload SVG / Image</button>
          <button id="btnResetWp" type="button" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border surf-border surf-muted cursor-pointer">${ui.resetBtn}</button>
        </div>
      </div>
      <div class="grid grid-cols-2 ${surface === 'chatColumn' ? 'sm:grid-cols-4' : 'sm:grid-cols-5'} gap-2 text-xs">
        <label class="flex flex-col gap-1 sm:col-span-2"><span class="surf-muted">${surface === 'chatColumn' ? 'Rail Style' : 'Background'}</span>
          <select id="selWpGen" class="min-h-[36px] rounded-md px-2 py-1 text-xs surf-bg surf-fg border surf-border w-full truncate">
            ${genOpts.map(([val, lbl]) => `<option value="${val}" ${curGen===val?'selected':''}>${lbl}</option>`).join('')}
          </select>
        </label>
        <label class="flex flex-col gap-1 justify-center"><span class="surf-muted">Opacity: <span class="font-mono">${wp.opacity}%</span></span>
          <input id="slWpOp" type="range" min="5" max="100" value="${wp.opacity}" class="w-full" style="background:var(--color-border-primary,var(--ui-border))" />
        </label>
        ${surface === 'chatColumn' ? '' : `<label class="flex flex-col gap-1 justify-center"><span class="surf-muted">Grid scale: <span class="font-mono">${wp.scale}px</span></span>
          <input id="slWpScale" type="range" min="48" max="240" step="16" value="${wp.scale}" class="w-full" style="background:var(--color-border-primary,var(--ui-border))" />
        </label>`}
        <label class="flex items-center gap-1.5 pt-4 cursor-pointer min-h-[36px]"><input id="chkWpAnim" type="checkbox" ${wp.animate?'checked':''}/><span>Animate SVG</span></label>
      </div>
      ${(wp.generator === 'custom' && wp.customName) ? `<div class="text-xs font-mono surf-muted truncate">Active asset: ${escHtml(wp.customName)}</div>` : ''}
    </div>`;
}

function wireWallpaperSubControls(surface) {
  const wp = curPreset().wallpapers[surface];
  const sel = document.getElementById('selWpGen');
  const slO = document.getElementById('slWpOp');
  const slS = document.getElementById('slWpScale');
  const chk = document.getElementById('chkWpAnim');
  const rst = document.getElementById('btnResetWp');
  const up  = document.getElementById('btnUploadWp');
  if (sel) sel.onchange = () => { pushUndoSnapshot(); hasSessionExports = false; wp.generator = sel.value; activeSvgColorIdx = null; renderAll(); };
  if (slO) {
    slO.onpointerdown = () => pushUndoSnapshot();
    slO.oninput = () => { hasSessionExports = false; wp.opacity = Number(slO.value); renderStage(); updateDirtyIndicator(); };
  }
  if (slS) {
    slS.onpointerdown = () => pushUndoSnapshot();
    slS.oninput = () => { hasSessionExports = false; wp.scale = Number(slS.value); renderStage(); updateDirtyIndicator(); };
  }
  if (chk) chk.onchange = () => { pushUndoSnapshot(); hasSessionExports = false; wp.animate = chk.checked; renderStage(); updateDirtyIndicator(); };
  if (rst) rst.onclick = () => { pushUndoSnapshot(); hasSessionExports = false; curPreset().wallpapers[surface] = makeDefaultWallpapers()[surface]; activeSvgColorIdx = null; renderAll(); showToast(`Reset ${SURFACE_UI[surface]?.badge || surface} style.`); };
  if (up)  up.onclick = () => { pendingWpSurface = surface; wpFileInput.click(); };
}

const VIEWS = [
  {
    id: 'workspace', label: 'Workspace & Syntax', defaultCat: 'text', defaultToken: 'foreground',
    render: () => `
      <div class="grid grid-cols-12 min-h-[340px]" style="background:${css('background')}; color:${css('foreground')}">
        <div data-el="sidebar" title="Click to chat about Sidebar" class="col-span-4 p-3 flex flex-col justify-between ${elCls('sidebar')}" style="background:${css('sidebar')}; border-right: 1px solid ${css('border')}">
          <div class="space-y-1.5">
            <div class="text-xs font-semibold px-2 py-1 rounded-md" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">Active Workspace</div>
            <div class="text-xs px-2 py-1 opacity-60">Design Review</div>
            <div class="text-xs px-2 py-1 opacity-45">Release Notes</div>
          </div>
          <div data-el="status-bar" title="Click to chat about Status & Diffs" class="pt-2 text-xs font-mono flex items-center justify-between opacity-85 ${elCls('status-bar')}" style="border-top: 1px solid ${css('border')}">
            <span style="color:${css('success')}">+42</span><span style="color:${css('warning')}">2w</span><span style="color:${css('error')}">-8</span>
          </div>
        </div>
        <div class="col-span-8 p-3.5 flex flex-col justify-between gap-2.5">
          <div data-el="user-card" title="Click to chat about User Prompt Card" class="rounded-lg px-3 py-1.5 text-xs w-fit ml-auto ${elCls('user-card')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">Click any preview block to target it for Agent edits.</div>
          <div data-el="prose" title="Click to chat about Body Prose & Links" class="text-xs leading-relaxed rounded px-1 py-0.5 ${elCls('prose')}">
            <strong>Bold emphasis</strong> inherits <code class="px-1 py-0.5 rounded font-mono" style="background:${css('card')}; color:${css('codeForeground')}">Body Text</code>. Open <span class="underline" style="color:${css('link')}">theme.json</span> (<span style="color:${css('success')}">PASS</span> / <span style="color:${css('warning')}">WARN</span> / <span style="color:${css('error')}">ERR</span>).
          </div>
          <pre data-el="code-block" title="Click to chat about Syntax Code Block" class="text-xs font-mono leading-relaxed p-2.5 rounded-lg overflow-x-auto m-0 ${elCls('code-block')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}"><span style="color:${css('comment')}">// Live syntax highlighting preview</span>
<span style="color:${css('keyword')}">export class</span> <span style="color:${css('className')}">Theme</span> <span style="color:${css('punctuation')}">{</span>
  <span style="color:${css('property')}">mode</span><span style="color:${css('punctuation')}">:</span> <span style="color:${css('builtin')}">string</span> <span style="color:${css('operator')}">=</span> <span style="color:${css('string')}">"oled"</span><span style="color:${css('punctuation')}">;</span>
  <span style="color:${css('constant')}">MAX</span> <span style="color:${css('operator')}">=</span> <span style="color:${css('number')}">512</span><span style="color:${css('punctuation')}">;</span> <span style="color:${css('variable')}">re</span> <span style="color:${css('operator')}">=</span> <span style="color:${css('regex')}">/^#[0-9a-f]{6}$/i</span><span style="color:${css('punctuation')}">;</span>
  <span style="color:${css('function')}">render</span><span style="color:${css('punctuation')}">() {</span> <span style="color:${css('keyword')}">return</span> <span style="color:${css('tag')}">&lt;div</span> <span style="color:${css('attrName')}">id</span><span style="color:${css('operator')}">=</span><span style="color:${css('attrValue')}">"ui"</span><span style="color:${css('tag')}">/&gt;</span><span style="color:${css('punctuation')}">; }</span>
<span style="color:${css('punctuation')}">}</span>  <span style="color:${css('inserted')}">+added</span>  <span style="color:${css('deleted')}">-removed</span></pre>
          <div data-el="composer" title="Click to target Prompt Composer preview" class="rounded-lg px-3 py-2 flex items-center justify-between ${elCls('composer')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">
            <span class="text-xs opacity-55">Prompt composer preview...</span>
            <span class="px-2.5 py-0.5 rounded text-xs font-semibold pointer-events-none" style="background:${css('primary')}; color:${css('primaryForeground')}">Run</span>
          </div>
        </div>
      </div>`,
    sub: () => ''
  },
  {
    id: 'surfaces', label: 'Surfaces & Borders', defaultCat: 'surfaces', defaultToken: 'background',
    render: () => `
      <div data-el="background" title="Click to chat about Main Background" class="grid grid-cols-12 min-h-[340px] ${elCls('background')}" style="background:${css('background')}; color:${css('foreground')}">
        <div data-el="sidebar" title="Click to chat about Sidebar" class="col-span-4 p-3.5 flex flex-col justify-between ${elCls('sidebar')}" style="background:${css('sidebar')}; border-right: 1px solid ${css('border')}">
          <div class="space-y-2">
            <div class="text-xs font-mono opacity-65">Sidebar · ${hex('sidebar')}</div>
            <div class="rounded-md px-2.5 py-2 text-xs font-medium" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">Active Conversation</div>
            <div class="px-2.5 py-1 text-xs opacity-55">Previous Thread</div>
          </div>
          <div class="pt-2.5 text-xs font-mono opacity-75 flex justify-between" style="border-top: 1px solid ${css('border')}"><span>Border</span><span>${hex('border')}</span></div>
        </div>
        <div class="col-span-8 p-4 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-mono opacity-75">Background · ${hex('background')}</span>
            <span data-el="composer" title="Click to chat about Primary Control" class="px-2.5 py-1 rounded-md text-xs font-semibold ${elCls('composer')}" style="background:${css('primary')}; color:${css('primaryForeground')}">Primary Control</span>
          </div>
          <div data-el="card-surface" title="Click to chat about Card Surface" class="rounded-lg p-3 space-y-1.5 ${elCls('card-surface')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">
            <div class="flex justify-between text-xs"><span class="font-semibold">Card / Composer</span><span class="font-mono" style="color:${css('codeForeground')}">${hex('card')}</span></div>
            <div class="text-xs opacity-75">Border: <span class="font-mono">${hex('cardBorder')}</span></div>
          </div>
          <div data-el="composer" title="Click to chat about Prompt Composer" class="rounded-lg px-3 py-2.5 flex items-center justify-between ${elCls('composer')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">
            <span class="text-xs opacity-55">Composer preview...</span>
            <span class="px-2.5 py-1 rounded text-xs font-semibold pointer-events-none" style="background:${css('primary')}; color:${css('primaryForeground')}">Send</span>
          </div>
        </div>
      </div>`,
    sub: () => ''
  },
  {
    id: 'home', label: 'Home Wallpaper', defaultCat: 'home', defaultToken: 'homeGlow',
    render: () => {
      const src = getWallpaperImgSrc('home');
      const op = curPreset().wallpapers.home.opacity / 100;
      const glow = curColors().homeGlow;
      return `
      <div data-el="home-wallpaper" title="Click to chat about Home Wallpaper" class="relative min-h-[330px] flex flex-col items-center justify-between p-5 overflow-hidden ${elCls('home-wallpaper')}" style="background:${css('background')}; color:${css('foreground')}">
        ${glow.a > 0 ? `<div class="absolute inset-0 pointer-events-none" style="background:radial-gradient(circle at 50% 22%, ${css('homeGlow')}, transparent 62%)"></div>` : ''}
        ${src ? `<img src="${src}" alt="Home wallpaper" class="absolute inset-0 w-full h-full object-cover home-mask pointer-events-none" style="opacity:${op.toFixed(2)}" />` : ''}
        <div class="relative z-10 w-full flex justify-between gap-2 text-xs font-mono">
          <span class="px-2 py-0.5 rounded truncate" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">Home · ${escHtml(getGeneratorLabel('home', curPreset().wallpapers.home.generator))}</span>
          <span class="px-2 py-0.5 rounded shrink-0" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">Home Glow · ${hex('homeGlow')}</span>
        </div>
        <div class="relative z-10 flex flex-col items-center gap-3 my-3">
          <div data-el="home-pill" title="Click to chat about Home Greeting Pill" class="px-4 py-2 rounded-full backdrop-blur-md text-xs font-medium ${elCls('home-pill')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">What would you like to build today?</div>
          <div data-el="composer" title="Click to chat about Prompt Composer" class="w-72 rounded-lg px-3 py-2.5 flex items-center justify-between ${elCls('composer')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">
            <span class="text-xs opacity-60">Home composer preview...</span>
            <span class="px-2 py-0.5 rounded text-xs font-semibold pointer-events-none" style="background:${css('primary')}; color:${css('primaryForeground')}">Go</span>
          </div>
        </div>
        <div class="relative z-10 text-xs font-mono opacity-60">Click anywhere on the preview to target an element for Agent edits</div>
      </div>`;
    },
    sub: () => renderWallpaperSubControls('home'),
    wire: () => wireWallpaperSubControls('home')
  },
  {
    id: 'chat', label: 'Chat Wallpaper', defaultCat: 'chat', defaultToken: 'wpAccentA',
    render: () => {
      const src = getWallpaperImgSrc('chat');
      const op = curPreset().wallpapers.chat.opacity / 100;
      return `
      <div data-el="chat-wallpaper" title="Click to chat about Chat Wallpaper" class="relative min-h-[330px] p-5 flex flex-col justify-between overflow-hidden ${elCls('chat-wallpaper')}" style="background:${css('background')}; color:${css('foreground')}">
        ${src ? `<img src="${src}" alt="Chat wallpaper" class="absolute inset-0 w-full h-full object-cover pointer-events-none" style="opacity:${op.toFixed(2)}" />` : ''}
        <div class="relative z-10 flex justify-between gap-2 text-xs font-mono">
          <span class="px-2 py-0.5 rounded truncate" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">Chat · ${escHtml(getGeneratorLabel('chat', curPreset().wallpapers.chat.generator))}</span>
          <span class="opacity-65 shrink-0">Full pane cover</span>
        </div>
        <div class="relative z-10 space-y-2.5 max-w-[480px] mx-auto w-full my-2">
          <div data-el="user-card" title="Click to chat about User Prompt Card" class="rounded-lg px-3 py-2 text-xs w-fit ml-auto ${elCls('user-card')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">User prompt sits on Card (${hex('card')})</div>
          <div data-el="prose" title="Click to chat about Body Prose" class="text-xs leading-relaxed rounded px-1 ${elCls('prose')}">Assistant prose sits directly over the chat wallpaper with no bubble.</div>
          <pre data-el="code-block" title="Click to chat about Code Block" class="text-xs font-mono p-2.5 rounded m-0 ${elCls('code-block')}" style="background:rgba(229,217,248,0.04); border:1px solid ${css('border')}"><span style="color:${css('keyword')}">const</span> <span style="color:${css('variable')}">code</span> <span style="color:${css('operator')}">=</span> <span style="color:${css('string')}">"~4% translucent code surface"</span>;</pre>
        </div>
        <div class="relative z-10 text-xs font-mono opacity-60 text-center">High-contrast mode adds a 55% ${hex('background')} veil automatically</div>
      </div>`;
    },
    sub: () => renderWallpaperSubControls('chat'),
    wire: () => wireWallpaperSubControls('chat')
  },
  {
    id: 'chatColumn', label: 'Column Rails', defaultCat: 'chatColumn', defaultToken: 'wpAccentA',
    render: () => {
      const src = getWallpaperImgSrc('chatColumn');
      const op = curPreset().wallpapers.chatColumn.opacity / 100;
      return `
      <div class="relative min-h-[330px] p-5 flex flex-col justify-between overflow-hidden" style="background:${css('background')}; color:${css('foreground')}">
        <div data-el="column-rails" title="Click to chat about Column Rails" class="relative z-10 max-w-[460px] mx-auto w-full flex-1 flex flex-col justify-between px-7 py-3 ${elCls('column-rails')}">
          ${src ? `<img src="${src}" alt="Column rails" class="absolute inset-0 w-full h-full object-fill pointer-events-none" style="opacity:${op.toFixed(2)}" />` : ''}
          <div class="flex justify-between gap-2 text-xs font-mono">
            <span style="color:${solidHex('wpAccentA')}">Column Rails</span>
            <span style="color:${solidHex('wpAccentB')}">Reading column bounds (+3rem)</span>
          </div>
          <div class="space-y-2.5 my-3">
            <div data-el="prose" title="Click to chat about Body Prose" class="text-xs leading-relaxed rounded px-1 ${elCls('prose')}">Anchored strictly to your reading column at any window width, shifting cleanly when side panels open.</div>
            <div data-el="card-surface" title="Click to chat about Card Surface" class="rounded-md px-3 py-2 text-xs font-mono ${elCls('card-surface')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}; color:${css('success')}">Style: ${escHtml(getGeneratorLabel('chatColumn', curPreset().wallpapers.chatColumn.generator))}</div>
          </div>
          <div class="text-xs font-mono opacity-60">Outer margins remain pure ${hex('background')}</div>
        </div>
      </div>`;
    },
    sub: () => renderWallpaperSubControls('chatColumn'),
    wire: () => wireWallpaperSubControls('chatColumn')
  },
  {
    id: 'logo', label: 'Logo Sizer', defaultCat: 'logo', defaultToken: 'wpAccentA',
    render: () => {
      if (logoState.img) renderSizedLogo();
      const hasImg = Boolean(logoState.dataUrl);
      const defSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(defaultLogoSvgText());
      const imgSrc = hasImg ? logoState.dataUrl : defSvg;
      const dimsInfo = hasImg
        ? `${escHtml(logoState.fileName)} (${logoState.origW}x${logoState.origH} -> trimmed ${logoState.trimBox.w}x${logoState.trimBox.h} -> ${logoState.exportSize}x${logoState.exportSize}px)`
        : 'Using minimal default vector badge';
      return `
      <div class="p-4 space-y-3.5 min-h-[340px]" style="background:${css('background')}; color:${css('foreground')}">
        <div id="logoDropZone" class="rounded-xl p-4 border border-dashed flex flex-wrap items-center justify-between gap-3 cursor-pointer" style="background:${css('card')}; border-color:${css('cardBorder')}">
          <div class="space-y-0.5 min-w-0">
            <div class="text-xs font-semibold">Insert Logo (Click or Drag &amp; Drop PNG / SVG / WebP / JPG)</div>
            <div class="text-xs font-mono opacity-65 truncate">${dimsInfo}</div>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button id="btnPickLogo" type="button" class="min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer" style="background:${css('primary')}; color:${css('primaryForeground')}">Choose File</button>
            ${(bridge.isMcpApp && activePluginDir) ? `<button id="btnSaveLogoLive" type="button" class="min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer border" style="border-color:${css('cardBorder')}; color:${css('success')}">Install Logo Live</button>` : ''}
            ${hasImg ? `<button id="btnDownloadLogo" type="button" class="min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer border" style="border-color:${css('cardBorder')}; color:${solidHex('wpAccentB')}">Export PNG</button>` : ''}
            <button id="btnResetLogo" type="button" class="min-h-[36px] px-2.5 py-1 rounded-md text-xs border cursor-pointer opacity-80" style="border-color:${css('border')}; color:${css('foreground')}">Reset Logo</button>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs p-3 rounded-lg" style="background:${css('card')}; border: 1px solid ${css('border')}">
          <label class="flex items-center gap-1.5 cursor-pointer min-h-[36px]"><input id="chkAutoTrim" type="checkbox" ${logoState.autoTrim?'checked':''}/><span>Smart trim</span></label>
          <label class="flex flex-col gap-1 justify-center"><span class="opacity-70">Margin: <span class="font-mono">${logoState.marginPct}%</span></span><input id="slLogoMargin" type="range" min="0" max="24" value="${logoState.marginPct}" class="w-full" style="background:${css('cardBorder')}"/></label>
          <label class="flex flex-col gap-1"><span class="opacity-70">Fit mode</span><select id="selLogoFit" class="min-h-[36px] rounded-md px-2 py-1 text-xs surf-bg surf-fg border surf-border"><option value="contain" ${logoState.fitMode==='contain'?'selected':''}>Contain</option><option value="cover" ${logoState.fitMode==='cover'?'selected':''}>Cover</option></select></label>
          <label class="flex flex-col gap-1"><span class="opacity-70">Backing</span><select id="selLogoBadge" class="min-h-[36px] rounded-md px-2 py-1 text-xs surf-bg surf-fg border surf-border"><option value="transparent" ${logoState.badgeFill==='transparent'?'selected':''}>Transparent</option><option value="rounded" ${logoState.badgeFill==='rounded'?'selected':''}>Rounded tile</option><option value="obsidian" ${logoState.badgeFill==='obsidian'?'selected':''}>Square tile</option></select></label>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div data-el="logo-badge" title="Click to chat about Plugin Logo" class="rounded-xl p-3.5 flex items-center gap-3.5 ${elCls('logo-badge')}" style="background:${css('card')}; border: 1px solid ${css('cardBorder')}">
            <img src="${imgSrc}" class="w-16 h-16 rounded-lg object-contain checker shrink-0 border" style="border-color:${css('border')}" alt="Dark card"/>
            <div class="min-w-0"><div class="text-xs font-semibold">Dark UI Preview</div><div class="text-xs opacity-70 truncate">${escHtml(curPreset().label)}</div></div>
          </div>
          <div data-el="logo-badge" title="Click to chat about Plugin Logo" class="rounded-xl p-3.5 bg-[#f4f4f6] text-[#111114] border border-[#d4d4d8] flex items-center gap-3.5 ${elCls('logo-badge')}">
            <img src="${imgSrc}" class="w-16 h-16 rounded-lg object-contain shrink-0 border border-[#d4d4d8]" alt="Light card"/>
            <div class="min-w-0"><div class="text-xs font-semibold">Light UI Preview</div><div class="text-xs opacity-70 truncate">${escHtml(curPreset().label)}</div></div>
          </div>
        </div>
      </div>`;
    },
    sub: () => '',
    wire: () => wireLogoControls()
  }
];

function getActiveGroups() { return TAB_TOKEN_GROUPS[VIEWS[activeView].id] || TAB_TOKEN_GROUPS.workspace; }
function getActiveGroup() { const gs = getActiveGroups(); return gs.find(g => g.id === activeCat) || gs[0]; }

// ---- Section Edit Chat Renderer (MCP Direct Send + Clipboard Fallback) ----
function renderSectionChatHost() {
  const view = VIEWS[activeView];
  const chat = sectionChats[view.id];
  const historyHtml = chat.history.length
    ? `<div class="space-y-1.5 max-h-[110px] overflow-y-auto pr-0.5">${chat.history.map(item => `
        <div class="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-md surf-bg border surf-border">
          <span class="truncate"><span class="font-mono opacity-65">[${escHtml(item.target)}]</span> ${escHtml(item.text)}</span>
          <span class="font-mono opacity-55 shrink-0" style="font-size:10px">${escHtml(item.time)}</span>
        </div>`).join('')}</div>`
    : '';

  const modeHint = bridge.canMessage
    ? `<span class="text-xs font-mono px-2 py-0.5 rounded-full border surf-border surf-success">Direct Chat Live</span>`
    : (bridge.isMcpApp
      ? `<span class="text-xs font-mono px-2 py-0.5 rounded-full border surf-border surf-muted" title="Full-page sidebar has no active conversation">Open in Side Pane (+) for direct chat</span>`
      : '');

  const targetPill = selectedElement
    ? `<span class="inline-flex items-center gap-1 text-xs font-mono px-2 py-0.5 rounded-full surf-bg border surf-primary-border">Target: ${escHtml(selectedElement.label)} <button id="btnClearTarget" type="button" aria-label="Clear target" class="surf-muted cursor-pointer ml-0.5">&times;</button></span>`
    : `<span class="text-xs surf-muted">Click any preview element to target it</span>`;

  document.getElementById('sectionChatHost').innerHTML = `
    <div class="rounded-xl surf-card border surf-border p-3.5 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider surf-muted">Section Edit Relay · ${escHtml(view.label.replace(/^\d+\.\s*/, ''))}</span>
          ${modeHint}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${chat.history.length ? `<button id="btnClearSecChat" type="button" class="text-xs surf-muted cursor-pointer">Clear</button>` : ''}
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">${targetPill}</div>
      ${historyHtml}
      <div class="flex flex-wrap gap-2">
        <input id="inpSecChat" type="text" value="${escHtml(chat.draft)}" placeholder="${selectedElement ? `Ask Agent to edit ${escHtml(selectedElement.label)}...` : 'Ask Agent to edit this section...'}" class="flex-1 min-w-[180px] min-h-[36px] px-2.5 py-1.5 rounded-md text-xs surf-bg surf-fg border surf-border" />
        ${bridge.canMessage
          ? `<button id="btnSendDirect" type="button" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium border surf-border surf-fg hover:opacity-85 cursor-pointer shrink-0">Send Direct</button>`
          : `<button id="btnCopyPrompt" type="button" class="min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium border surf-border surf-fg hover:opacity-85 cursor-pointer shrink-0">Copy Prompt</button>`}
      </div>
    </div>`;

  const inp = document.getElementById('inpSecChat');
  const btnDir = document.getElementById('btnSendDirect');
  const btnCopy = document.getElementById('btnCopyPrompt');
  const btnClr = document.getElementById('btnClearSecChat');
  const btnClrT = document.getElementById('btnClearTarget');

  if (btnClrT) btnClrT.onclick = () => { selectedElement = null; renderStage(); };
  if (inp) inp.oninput = () => { chat.draft = inp.value; };
  if (btnClr) btnClr.onclick = () => {
    chat.history = [];
    renderSectionChatHost();
  };
  if (btnDir) btnDir.onclick = async () => {
    const msg = (chat.draft || '').trim();
    if (!msg) { showToast('Type an edit request first.'); if (inp) inp.focus(); return; }
    const prompt = buildSectionRelayPrompt(view.id, msg, selectedElement);
    const ok = await bridge.sendMessageToChat(prompt);
    if (ok) {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      chat.history.push({ target: selectedElement ? selectedElement.label : 'Direct', text: msg, time: now });
      chat.draft = '';
      renderSectionChatHost();
      showToast(`Sent direct edit for ${selectedElement ? selectedElement.label : view.label.replace(/^\d+\.\s*/, '')} straight to chat!`);
    }
  };
  if (btnCopy) btnCopy.onclick = async () => {
    const msg = (chat.draft || '').trim();
    if (!msg) { showToast('Type an edit request first.'); if (inp) inp.focus(); return; }
    const prompt = buildSectionRelayPrompt(view.id, msg, selectedElement);
    try {
      await navigator.clipboard.writeText(prompt);
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      chat.history.push({ target: selectedElement ? selectedElement.label : 'Prompt', text: msg, time: now });
      chat.draft = '';
      renderSectionChatHost();
      showToast('Copied edit prompt to clipboard.');
    } catch {
      showToast('Clipboard unavailable in this frame.');
    }
  };
  if (inp) inp.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (btnDir) btnDir.click();
      else if (btnCopy) btnCopy.click();
    }
  };
}

// ---- Render Helpers ----
const slH = document.getElementById('slH');
const slS = document.getElementById('slS');
const slL = document.getElementById('slL');
const slA = document.getElementById('slA');
const hexInput = document.getElementById('hexInput');
const fileInput = document.getElementById('logoFileInput');
const wpFileInput = document.getElementById('wpFileInput');
const presetStrip = document.getElementById('presetStrip');
const presetLabelInput = document.getElementById('presetLabelInput');

function renderWcag() {
  const grid = document.getElementById('wcagGrid');
  let passed = 0;
  grid.innerHTML = WCAG_PAIRS.map((p) => {
    const r = contrastRatio(curColors(), p.fg, p.bg);
    const ok = r >= p.min;
    if (ok) passed++;
    const col = ok ? 'var(--color-text-success, var(--ui-success))' : 'var(--color-text-danger, var(--ui-error))';
    const ratioText = ok ? `${r.toFixed(1)}:1` : `${r.toFixed(1)}:1 FAIL`;
    return `<button data-jump="${p.fg}" title="Jump to ${TOKEN_META[p.fg]?.label || p.fg} (requires ${p.min}:1)" class="min-h-[36px] flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md border surf-border surf-bg text-xs cursor-pointer text-left"><span class="truncate surf-muted">${p.label}</span><span class="font-mono font-semibold shrink-0" style="color:${col}">${ratioText}</span></button>`;
  }).join('');
  const sum = document.getElementById('wcagSummary');
  const failed = WCAG_PAIRS.length - passed;
  sum.textContent = failed === 0
    ? `${passed}/${WCAG_PAIRS.length} AA PASS`
    : `${failed} AA FAIL (${passed}/${WCAG_PAIRS.length})`;
  sum.style.color = failed === 0 ? 'var(--color-text-success, var(--ui-success))' : 'var(--color-text-danger, var(--ui-error))';
  grid.querySelectorAll('button[data-jump]').forEach((b) => {
    b.onclick = () => {
      activeView = 0;
      activeCat = TOKEN_META[b.dataset.jump].cat === 'syntax' ? 'syntax' : 'text';
      activeToken = b.dataset.jump;
      renderAll();
    };
  });
}

function renderPresetBar() {
  presetStrip.innerHTML = '';
  let activeTile = null;
  presets.forEach((p, i) => {
    const active = i === activePresetIdx;
    const dirty = isPresetDirty(p);
    const bg = css('background', p);
    const sb = css('sidebar', p);
    const cd = css('card', p);
    const cb = css('cardBorder', p);
    const fg = css('foreground', p);
    const code = css('codeForeground', p);
    const lnk = css('link', p);
    const ok = css('success', p);

    const tile = document.createElement('button');
    tile.type = 'button';
    tile.title = dirty ? `${p.label} (modified)` : p.label;
    tile.className = active
      ? 'group shrink-0 w-36 rounded-lg p-1.5 text-left border-2 surf-primary-border surf-bg cursor-pointer transition-all'
      : 'group shrink-0 w-36 rounded-lg p-1.5 text-left border surf-border surf-bg opacity-85 hover:opacity-100 cursor-pointer transition-all';
    tile.innerHTML = `
      <div class="relative h-12 rounded-md overflow-hidden flex border" style="background:${bg}; border-color:${cb}">
        <div class="w-4 h-full shrink-0 flex flex-col gap-1 p-1" style="background:${sb}; border-right:1px solid ${cb}">
          <span class="block h-1 rounded-full opacity-55" style="background:${fg}"></span>
          <span class="block h-1 rounded-full opacity-30" style="background:${fg}"></span>
        </div>
        <div class="flex-1 p-1.5 flex flex-col justify-between min-w-0">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold leading-none" style="color:${fg}">Aa</span>
            <span class="flex items-center gap-0.5">
              <span class="w-1.5 h-1.5 rounded-full" style="background:${code}"></span>
              <span class="w-1.5 h-1.5 rounded-full" style="background:${lnk}"></span>
              <span class="w-1.5 h-1.5 rounded-full" style="background:${ok}"></span>
            </span>
          </div>
          <div class="h-2.5 rounded-sm px-1 flex items-center" style="background:${cd}; border:1px solid ${cb}">
            <span class="block w-8 h-0.5 rounded-full opacity-60" style="background:${fg}"></span>
          </div>
        </div>
        ${active ? `<span class="absolute top-1 right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center surf-primary font-bold" style="font-size:9px">&#10003;</span>` : ''}
      </div>
      <div class="mt-1 flex items-center justify-between gap-1">
        <span class="text-xs truncate ${active ? 'font-semibold surf-fg' : 'surf-muted'}" style="font-size:11px">${dirty ? '● ' : ''}${escHtml(p.label)}</span>
      </div>`;
    tile.onclick = () => { activePresetIdx = i; activeSvgColorIdx = null; shouldScrollActivePreset = true; renderAll(); };
    presetStrip.appendChild(tile);
    if (active) activeTile = tile;
  });

  if (shouldScrollActivePreset && activeTile) {
    shouldScrollActivePreset = false;
    activeTile.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }

  if (document.activeElement !== presetLabelInput) presetLabelInput.value = curPreset().label;
  const curNorm = (curPreset().label || '').trim().toLowerCase();
  const hasDup = Boolean(curNorm) && presets.some((p, i) => i !== activePresetIdx && (p.label || '').trim().toLowerCase() === curNorm);
  const dupWarn = document.getElementById('dupNameWarn');
  if (dupWarn) dupWarn.classList.toggle('hidden', !hasDup);
  presetLabelInput.classList.toggle('input-invalid', hasDup);

  const del = document.getElementById('btnDeletePreset');
  del.disabled = presets.length <= 1;
  syncUndoButtons();
}

function clearHexError() {
  hexInput.classList.remove('input-invalid');
  hexInput.removeAttribute('aria-invalid');
  const err = document.getElementById('hexError');
  if (err) { err.textContent = ''; err.classList.add('hidden'); }
}

function syncSliders() {
  const customWp = getActiveCustomWp();
  if (activeSvgColorIdx !== null && (!customWp || !customWp.svgPalette[activeSvgColorIdx])) {
    activeSvgColorIdx = null;
  }

  if (activeSvgColorIdx !== null) {
    const entry = customWp.svgPalette[activeSvgColorIdx];
    const t = entry.cur;
    const curHx = hslaToHex({ ...t, a: 100 }, false);
    slH.value = Math.round(t.h); slS.value = Math.round(t.s); slL.value = Math.round(t.l); slA.value = 100;
    document.getElementById('valH').textContent = `${Math.round(t.h)}°`;
    document.getElementById('valS').textContent = `${Math.round(t.s)}%`;
    document.getElementById('valL').textContent = `${Math.round(t.l)}%`;
    document.getElementById('valA').textContent = `100%`;
    document.getElementById('activeLabel').textContent = `SVG Color ${activeSvgColorIdx + 1}`;
    document.getElementById('activeGroup').textContent = `Original ${entry.orig} -> ${curHx}`;
    document.getElementById('activeSwatch').style.background = curHx;
    if (document.activeElement !== hexInput) { hexInput.value = curHx; clearHexError(); }
    slS.style.background = `linear-gradient(to right, hsl(${t.h},0%,${t.l}%), hsl(${t.h},100%,${t.l}%))`;
    slL.style.background = `linear-gradient(to right, #000000, hsl(${t.h},${t.s}%,50%), #ffffff)`;
    slA.style.background = `linear-gradient(to right, hsla(${t.h},${t.s}%,${t.l}%,0), hsla(${t.h},${t.s}%,${t.l}%,1))`;
    document.getElementById('alphaWrap').style.opacity = '0.55';
    slA.disabled = true;
    return;
  }

  const t = curColors()[activeToken];
  const def = TOKEN_META[activeToken];
  slH.value = Math.round(t.h); slS.value = Math.round(t.s); slL.value = Math.round(t.l); slA.value = def.alpha ? Math.round(t.a) : 100;
  document.getElementById('valH').textContent = `${Math.round(t.h)}°`;
  document.getElementById('valS').textContent = `${Math.round(t.s)}%`;
  document.getElementById('valL').textContent = `${Math.round(t.l)}%`;
  document.getElementById('valA').textContent = `${def.alpha ? Math.round(t.a) : 100}%`;
  document.getElementById('activeLabel').textContent = def.label;
  document.getElementById('activeGroup').textContent = `${getActiveGroup().label.replace(' (18)', '')} · ${activeToken}`;
  document.getElementById('activeSwatch').style.background = css(activeToken);
  if (document.activeElement !== hexInput) { hexInput.value = hex(activeToken); clearHexError(); }
  slS.style.background = `linear-gradient(to right, hsl(${t.h},0%,${t.l}%), hsl(${t.h},100%,${t.l}%))`;
  slL.style.background = `linear-gradient(to right, #000000, hsl(${t.h},${t.s}%,50%), #ffffff)`;
  slA.style.background = `linear-gradient(to right, hsla(${t.h},${t.s}%,${t.l}%,0), hsla(${t.h},${t.s}%,${t.l}%,1))`;
  document.getElementById('alphaWrap').style.opacity = def.alpha ? '1' : '0.55';
  slA.disabled = !def.alpha;
}

function renderCatTabs() {
  const host = document.getElementById('catTabs');
  host.innerHTML = '';
  const groups = getActiveGroups();
  const grp = getActiveGroup();
  activeCat = grp.id;
  if (!grp.tokens.includes(activeToken)) activeToken = grp.tokens[0];
  if (groups.length > 1) {
    host.className = 'inline-flex rounded-md border surf-border p-0.5 surf-bg text-xs';
    groups.forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = c.id === activeCat ? 'min-h-[32px] px-2.5 py-1 rounded font-medium surf-primary cursor-pointer' : 'min-h-[32px] px-2.5 py-1 rounded surf-muted cursor-pointer';
      b.textContent = c.label;
      b.onclick = () => { activeCat = c.id; activeToken = c.tokens[0]; renderAll(); };
      host.appendChild(b);
    });
  } else {
    host.className = 'text-xs font-semibold uppercase tracking-wider surf-muted py-1';
    host.textContent = grp.label;
  }
  const sharedNote = document.getElementById('catSharedNote');
  if (sharedNote) sharedNote.classList.toggle('hidden', VIEWS[activeView]?.id !== 'logo');
  const resetLabelMap = {
    text: 'Reset Text Colors',
    syntax: 'Reset Syntax Colors',
    surfaces: 'Reset Surface Colors',
    home: 'Reset Home Colors',
    chat: 'Reset Chat Colors',
    chatColumn: 'Reset Rail Colors',
    logo: 'Reset Logo Colors'
  };
  document.getElementById('btnResetSection').textContent = resetLabelMap[grp.id] || `Reset ${grp.label.replace(' (18)', '')} Colors`;
}

function renderPills() {
  const host = document.getElementById('tokenPills');
  host.innerHTML = '';
  for (const k of getActiveGroup().tokens) {
    const def = TOKEN_META[k];
    if (!def) continue;
    const isSelected = activeSvgColorIdx === null && k === activeToken;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = `${def.label} (${k}): ${hex(k)}`;
    btn.className = isSelected
      ? 'min-h-[36px] flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-0.5 @[640px]:gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium surf-bg border surf-primary-border cursor-pointer text-left min-w-0'
      : 'min-h-[36px] flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-0.5 @[640px]:gap-1.5 px-2 py-1.5 rounded-md text-xs surf-muted border surf-border cursor-pointer text-left min-w-0';
    btn.innerHTML = `<span class="flex items-center gap-1.5 min-w-0 truncate"><span class="w-3 h-3 rounded-sm border surf-border shrink-0" style="background:${css(k)}"></span><span class="truncate">${def.label}</span></span><span class="font-mono opacity-80 shrink-0" style="font-size:10px">${hex(k)}</span>`;
    btn.onclick = () => { activeSvgColorIdx = null; activeToken = k; renderAll(); };
    host.appendChild(btn);
  }

  // Compact SVG Palette Dropdown + Right-Side Color Bar Preview (Custom SVGs + 10 Midnight Coder Backgrounds)
  const customWp = getActiveCustomWp();
  const activeSurf = getActiveWpSurface();
  const activeWp = activeSurf ? curPreset().wallpapers[activeSurf] : null;
  const isProcWp = Boolean(activeWp && activeWp.generator !== 'none' && activeWp.generator !== 'custom');

  if ((customWp && customWp.svgPalette.length) || isProcWp) {
    const wpTarget = customWp || activeWp;
    const activePresetId = wpTarget.activeSvgPreset || 'original';
    const wrap = document.createElement('div');
    wrap.className = 'col-span-full pt-2 mt-1 border-t surf-border space-y-1.5';
    wrap.innerHTML = `
      <div class="text-xs font-semibold uppercase tracking-wider surf-muted" style="font-size:10px">SVG Wave / Line Colors</div>
      <div class="flex items-center gap-2">
        <select id="selSvgPreset" class="px-2 py-1 rounded-md text-xs surf-bg surf-fg border surf-border w-[172px] shrink-0">
          ${SVG_COLOR_PRESETS.map(p => `<option value="${p.id}" ${activePresetId===p.id?'selected':''}>${p.label}</option>`).join('')}
        </select>
        <div id="svgColorBar" class="flex-1 min-w-[84px] h-7 rounded-md overflow-hidden flex border surf-border" title="Click any band to fine-tune with sliders"></div>
      </div>`;
    host.appendChild(wrap);

    const selPreset = wrap.querySelector('#selSvgPreset');
    selPreset.onchange = () => {
      const pid = selPreset.value;
      const preset = SVG_COLOR_PRESETS.find(p => p.id === pid);
      if (!preset) return;
      pushUndoSnapshot();
      hasSessionExports = false;
      wpTarget.activeSvgPreset = pid;
      if (customWp && customWp.svgPalette.length) {
        customWp.svgPalette.forEach((entry, i) => {
          const targetHex = preset.colors ? preset.colors[i % preset.colors.length] : entry.orig;
          entry.cur = hexToHsla(targetHex);
        });
      } else {
        const base = curPreset().baselineColors;
        const cA = preset.colors ? preset.colors[0] : (base.wpAccentA || '#78a0f7');
        const cB = preset.colors ? preset.colors[1] : (base.wpAccentB || '#80d0ff');
        curColors().wpAccentA = hexToHsla(cA);
        curColors().wpAccentB = hexToHsla(cB);
        activeSvgColorIdx = null;
      }
      renderPresetBar();
      renderPills();
      syncSliders();
      renderStage();
      updateDirtyIndicator();
      showToast(`Applied "${preset.label}" to background palette.`);
    };

    const bar = wrap.querySelector('#svgColorBar');
    if (customWp && customWp.svgPalette.length) {
      customWp.svgPalette.forEach((entry, idx) => {
        const curHx = hslaToHex({ ...entry.cur, a: 100 }, false);
        const isSel = activeSvgColorIdx === idx;
        const seg = document.createElement('button');
        seg.type = 'button';
        seg.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        seg.setAttribute('aria-label', `SVG Color ${idx + 1} (${curHx})`);
        seg.title = `SVG Color ${idx + 1} (${curHx}) - click to tune`;
        seg.className = 'flex-1 h-full cursor-pointer border-0 p-0 transition-opacity hover:opacity-90';
        seg.style.background = curHx;
        if (isSel) seg.style.boxShadow = 'inset 0 0 0 2px #ffffff';
        seg.onclick = () => { activeSvgColorIdx = idx; renderAll(); };
        bar.appendChild(seg);
      });
    } else {
      const bands = [
        { token: 'wpAccentA', label: 'Wallpaper Accent', hex: solidHex('wpAccentA') },
        { token: 'wpAccentB', label: 'Wallpaper Secondary', hex: solidHex('wpAccentB') },
        { token: 'foreground', label: 'Pulse Tip Highlight', hex: solidHex('foreground') }
      ];
      bands.forEach((b) => {
        const isSel = activeSvgColorIdx === null && activeToken === b.token;
        const seg = document.createElement('button');
        seg.type = 'button';
        seg.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        seg.setAttribute('aria-label', `${b.label} (${b.hex})`);
        seg.title = `${b.label} (${b.hex}) - click to tune`;
        seg.className = 'flex-1 h-full cursor-pointer border-0 p-0 transition-opacity hover:opacity-90';
        seg.style.background = b.hex;
        if (isSel) seg.style.boxShadow = 'inset 0 0 0 2px #ffffff';
        seg.onclick = () => {
          activeSvgColorIdx = null;
          if (b.token !== 'foreground') activeToken = b.token;
          renderAll();
        };
        bar.appendChild(seg);
      });
    }
  }
}

function wireElementPickers() {
  const stage = document.getElementById('stage');
  stage.querySelectorAll('[data-el]').forEach((el) => {
    const id = el.dataset.el;
    const meta = ELEMENT_META[id];
    if (!meta) return;
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Target ${meta.label} for direct edit`);
    const activate = (e) => {
      e.stopPropagation();
      selectedElement = { id, ...meta };
      const groups = getActiveGroups();
      for (const g of groups) {
        if (meta.token && g.tokens.includes(meta.token)) {
          activeCat = g.id;
          activeToken = meta.token;
          break;
        }
      }
      renderCatTabs();
      renderPills();
      syncSliders();
      renderStage();
      const inp = document.getElementById('inpSecChat');
      if (inp) inp.focus();
    };
    el.addEventListener('click', activate);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate(e);
      }
    });
  });
}

function renderTabs() {
  const host = document.getElementById('viewTabs');
  host.innerHTML = '';
  VIEWS.forEach((v, i) => {
    const active = i === activeView;
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', active ? 'true' : 'false');
    b.className = active ? 'min-h-[36px] px-2.5 py-1.5 rounded-md text-xs font-medium surf-primary cursor-pointer' : 'min-h-[36px] px-2.5 py-1.5 rounded-md text-xs font-medium surf-muted border surf-border cursor-pointer';
    b.textContent = v.label;
    b.onclick = () => { selectedElement = null; activeSvgColorIdx = null; activeView = i; activeCat = v.defaultCat; activeToken = v.defaultToken; renderAll(); };
    host.appendChild(b);
  });
}

function renderStage() {
  const v = VIEWS[activeView];
  const stage = document.getElementById('stage');
  stage.style.borderColor = css('cardBorder');
  stage.innerHTML = v.render();
  document.getElementById('subControls').innerHTML = v.sub ? v.sub() : '';
  document.getElementById('jsonOut').textContent = JSON.stringify(buildPresetPayload(curPreset(), activePresetIdx).theme, null, 2);
  renderWcag();
  if (v.wire) v.wire();
  wireElementPickers();
  renderSectionChatHost();
}

function renderAll() {
  renderPresetBar();
  renderTabs();
  renderCatTabs();
  renderPills();
  syncSliders();
  renderStage();
  updateDirtyIndicator();
}

function wireLogoControls() {
  const dz = document.getElementById('logoDropZone');
  if (!dz) return;
  const pick = document.getElementById('btnPickLogo');
  const dl = document.getElementById('btnDownloadLogo');
  const rst = document.getElementById('btnResetLogo');
  const saveLive = document.getElementById('btnSaveLogoLive');
  const chk = document.getElementById('chkAutoTrim');
  const slM = document.getElementById('slLogoMargin');
  const selF = document.getElementById('selLogoFit');
  const selB = document.getElementById('selLogoBadge');
  if (pick) pick.onclick = (e) => { e.stopPropagation(); fileInput.click(); };
  if (rst) rst.onclick = (e) => { e.stopPropagation(); resetLogoState(); renderStage(); updateDirtyIndicator(); };
  dz.onclick = () => fileInput.click();
  dz.ondragover = (e) => { e.preventDefault(); dz.style.borderColor = solidHex('wpAccentB'); };
  dz.ondragleave = () => { dz.style.borderColor = css('cardBorder'); };
  dz.ondrop = (e) => {
    e.preventDefault(); dz.style.borderColor = css('cardBorder');
    const f = e.dataTransfer.files?.[0];
    if (f) { const dt = new DataTransfer(); dt.items.add(f); fileInput.files = dt.files; fileInput.dispatchEvent(new Event('change')); }
  };
  if (dl) dl.onclick = (e) => { e.stopPropagation(); const a = document.createElement('a'); a.href = logoState.dataUrl; a.download = 'logo.png'; a.click(); };
  if (saveLive) saveLive.onclick = async (e) => {
    e.stopPropagation();
    try {
      const payload = logoState.dataUrl
        ? { pluginDir: activePluginDir, ext: 'png', encoding: 'base64', data: logoState.dataUrl.split(',')[1] }
        : { pluginDir: activePluginDir, ext: 'svg', encoding: 'utf8', data: defaultLogoSvgText() };
      const res = await bridge.saveLiveLogo(payload);
      showToast(`Installed ${res.logoRel || 'logo'} directly into ${activePluginDir}.`);
    } catch (err) {
      showToast(`Logo install failed: ${err.message}`);
    }
  };
  if (chk) chk.onchange = () => { logoState.autoTrim = chk.checked; renderStage(); };
  if (slM) slM.oninput = () => { logoState.marginPct = Number(slM.value); renderStage(); };
  if (selF) selF.onchange = () => { logoState.fitMode = selF.value; renderStage(); };
  if (selB) selB.onchange = () => { logoState.badgeFill = selB.value; renderStage(); };
}

// ---- Events ----
function onSliderStart() { pushUndoSnapshot(); }
function onSlider() {
  hasSessionExports = false;
  const customWp = getActiveCustomWp();
  if (activeSvgColorIdx !== null && customWp?.svgPalette?.[activeSvgColorIdx]) {
    const entry = customWp.svgPalette[activeSvgColorIdx];
    entry.cur.h = Number(slH.value);
    entry.cur.s = Number(slS.value);
    entry.cur.l = Number(slL.value);
    entry.cur.a = 100;
    renderPills(); syncSliders(); renderStage(); updateDirtyIndicator();
    return;
  }
  curColors()[activeToken].h = Number(slH.value);
  curColors()[activeToken].s = Number(slS.value);
  curColors()[activeToken].l = Number(slL.value);
  if (TOKEN_META[activeToken].alpha) curColors()[activeToken].a = Number(slA.value);
  renderPresetBar(); renderPills(); syncSliders(); renderStage(); updateDirtyIndicator();
}
[slH, slS, slL, slA].forEach((sl) => {
  sl.addEventListener('pointerdown', onSliderStart);
  sl.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      onSliderStart();
    }
  });
  sl.addEventListener('input', onSlider);
});

let hexFocusSnapDone = false;
hexInput.addEventListener('focus', () => { hexFocusSnapDone = false; });
hexInput.addEventListener('input', () => {
  const raw = hexInput.value.trim();
  const parsed = hexToHsla(raw);
  if (!parsed) {
    hexInput.classList.add('input-invalid');
    hexInput.setAttribute('aria-invalid', 'true');
    const err = document.getElementById('hexError');
    if (err) { err.textContent = 'Enter #RGB, #RRGGBB, or #RRGGBBAA'; err.classList.remove('hidden'); }
    return;
  }
  clearHexError();
  if (!hexFocusSnapDone) { pushUndoSnapshot(); hexFocusSnapDone = true; }
  hasSessionExports = false;
  const customWp = getActiveCustomWp();
  if (activeSvgColorIdx !== null && customWp?.svgPalette?.[activeSvgColorIdx]) {
    parsed.a = 100;
    customWp.svgPalette[activeSvgColorIdx].cur = parsed;
    renderPills(); syncSliders(); renderStage(); updateDirtyIndicator();
    return;
  }
  if (!TOKEN_META[activeToken].alpha) parsed.a = 100;
  curColors()[activeToken] = parsed;
  renderPresetBar(); renderPills(); syncSliders(); renderStage(); updateDirtyIndicator();
});

function validateHexOnCommit() {
  const parsed = hexToHsla(hexInput.value.trim());
  if (!parsed) {
    const fallbackHex = activeSvgColorIdx !== null
      ? hslaToHex({ ...(getActiveCustomWp()?.svgPalette?.[activeSvgColorIdx]?.cur || { h: 0, s: 0, l: 0 }), a: 100 }, false)
      : hex(activeToken);
    hexInput.value = fallbackHex;
    clearHexError();
    showToast(`Invalid hex color; reverted to ${fallbackHex}.`);
  }
}
hexInput.addEventListener('blur', validateHexOnCommit);
hexInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); validateHexOnCommit(); hexInput.blur(); }
});

fileInput.addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      logoState.img = img; logoState.fileName = f.name;
      logoState.origW = img.naturalWidth || 512; logoState.origH = img.naturalHeight || 512;
      logoState.trimBox = detectSmartBounds(img);
      hasSessionExports = false;
      renderSizedLogo(); renderStage(); updateDirtyIndicator();
    };
    img.src = ev.target.result;
  };
  r.readAsDataURL(f);
});

wpFileInput.addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const wp = curPreset().wallpapers[pendingWpSurface];
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (ext === 'svg') {
    const r = new FileReader();
    r.onload = (ev) => {
      const res = validateSvgXml(String(ev.target.result || ''));
      if (!res.ok) { showToast(`SVG rejected: ${res.error}`); return; }
      pushUndoSnapshot();
      hasSessionExports = false;
      wp.generator = 'custom'; wp.customSvg = res.svg; wp.originalCustomSvg = res.svg; wp.svgPalette = extractSvgPalette(res.svg); wp.customDataUrl = null; wp.customExt = 'svg'; wp.customName = f.name; delete wp.originalRelPath;
      showToast(`Loaded ${f.name} into ${SURFACE_UI[pendingWpSurface]?.badge || pendingWpSurface}.`);
      renderAll();
    };
    r.readAsText(f);
  } else {
    const allowedRaster = ['png', 'jpg', 'jpeg', 'webp'];
    if (!allowedRaster.includes(ext)) {
      showToast(`Unsupported wallpaper extension ".${ext}" (use SVG, PNG, JPG, or WebP).`);
      wpFileInput.value = '';
      return;
    }
    if (f.size > 4 * 1024 * 1024) { showToast('Raster wallpaper exceeds 4 MiB limit.'); wpFileInput.value = ''; return; }
    const r = new FileReader();
    r.onload = (ev) => {
      pushUndoSnapshot();
      hasSessionExports = false;
      wp.generator = 'custom'; wp.customSvg = null; wp.originalCustomSvg = null; wp.svgPalette = []; delete wp.originalRelPath;
      wp.customDataUrl = ev.target.result; wp.customExt = ext; wp.customName = f.name;
      showToast(`Loaded ${f.name} into ${SURFACE_UI[pendingWpSurface]?.badge || pendingWpSurface}.`);
      renderStage(); updateDirtyIndicator();
    };
    r.readAsDataURL(f);
  }
  wpFileInput.value = '';
});

let labelFocusSnapDone = false;
presetLabelInput.onfocus = () => { labelFocusSnapDone = false; };
presetLabelInput.oninput = () => {
  if (!labelFocusSnapDone) { pushUndoSnapshot(); labelFocusSnapDone = true; }
  hasSessionExports = false;
  curPreset().label = presetLabelInput.value || 'Untitled Theme';
  renderPresetBar();
  updateDirtyIndicator();
  document.getElementById('jsonOut').textContent = JSON.stringify(buildPresetPayload(curPreset(), activePresetIdx).theme, null, 2);
};

// ---- Import Current Theme & Load Theme (Save + Override with Name Prompt) ----
const themeJsonInput = document.getElementById('themeJsonInput');
const loadThemeModal = document.getElementById('loadThemeModal');
const inpLoadThemeName = document.getElementById('inpLoadThemeName');
const chkLoadOverride = document.getElementById('chkLoadOverride');

function cssColorToHex(raw, allowAlpha = false) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  const c = document.createElement('canvas');
  c.width = 1; c.height = 1;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  if (a === 0 && !/transparent|rgba\([^)]*,\s*0\s*\)/i.test(s)) return null;
  const h2 = (n) => n.toString(16).padStart(2, '0');
  const base = `#${h2(r)}${h2(g)}${h2(b)}`;
  return (allowAlpha && a < 255) ? `${base}${h2(a)}` : base;
}

function hexRgbDist(hexA, hexB) {
  if (!hexA || !hexB) return 999;
  const a = hexA.replace('#', '').slice(0, 6);
  const b = hexB.replace('#', '').slice(0, 6);
  if (a.length !== 6 || b.length !== 6) return 999;
  const dr = parseInt(a.slice(0, 2), 16) - parseInt(b.slice(0, 2), 16);
  const dg = parseInt(a.slice(2, 4), 16) - parseInt(b.slice(2, 4), 16);
  const db = parseInt(a.slice(4, 6), 16) - parseInt(b.slice(4, 6), 16);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function extractLiveHostColors() {
  const hostVars = bridge.getHostContextSafe()?.styles?.variables || {};
  const cs = getComputedStyle(document.documentElement);
  const pick = (vName, allowAlpha = false) => {
    const raw = hostVars[vName] || cs.getPropertyValue(vName);
    return cssColorToHex(raw, allowAlpha);
  };
  const out = {};
  const map = [
    ['background',        '--color-background-primary',   false],
    ['sidebar',           '--color-background-secondary', false],
    ['card',              '--color-background-tertiary',  false],
    ['foreground',        '--color-text-primary',         false],
    ['primary',           '--color-background-inverse',   false],
    ['primaryForeground', '--color-text-inverse',         false],
    ['border',            '--color-border-primary',       true],
    ['cardBorder',        '--color-border-secondary',     true],
    ['link',              '--color-text-info',            false],
    ['success',           '--color-text-success',         false],
    ['warning',           '--color-text-warning',         false],
    ['error',             '--color-text-danger',          false]
  ];
  for (const [token, cssVar, alpha] of map) {
    const val = pick(cssVar, alpha);
    if (val) out[token] = val;
  }
  return out;
}

function slugifyThemeName(label) {
  return String(label || 'custom-theme')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'custom-theme';
}

function updateLoadModalHint() {
  const p = curPreset();
  const isMcp = bridge.isMcpApp && bridge.canTools;
  const title = document.getElementById('loadModalTitle');
  const overrideWrap = document.getElementById('loadModalOverrideWrap');
  const subtitle = document.getElementById('loadModalSubtitle');
  const btnConfirm = document.getElementById('btnConfirmLoadTheme');
  const hint = document.getElementById('loadModalTargetHint');
  const lblOverride = document.getElementById('lblLoadOverride');
  const errEl = document.getElementById('loadModalError');
  const isEmpty = !(inpLoadThemeName.value || '').trim();

  if (!isEmpty && errEl) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
    inpLoadThemeName.classList.remove('input-invalid');
  }
  btnConfirm.disabled = isEmpty;
  btnConfirm.classList.toggle('opacity-50', isEmpty);
  btnConfirm.classList.toggle('cursor-not-allowed', isEmpty);

  if (!isMcp) {
    title.textContent = 'Export Plugin ZIP';
    overrideWrap.classList.add('hidden');
    subtitle.textContent = `Name this theme to download a ready-to-install Antigravity plugin ZIP (bundles all ${presets.length} session preset${presets.length === 1 ? '' : 's'}). Unzip into ~/.gemini/config/plugins/.`;
    btnConfirm.textContent = 'Download Plugin ZIP';
    return;
  }
  title.textContent = 'Save & Apply Theme';
  overrideWrap.classList.remove('hidden');
  subtitle.textContent = 'Name this theme to save and override directly into your Antigravity plugin (automatic backup created).';
  btnConfirm.textContent = chkLoadOverride.checked ? 'Save & Override' : 'Save as New Theme';
  const pluginDir = activePluginDir || 'custom-antigravity-themes';
  const curFile = p.fileName || `${p.id}.json`;
  lblOverride.textContent = `Save & override existing file (${curFile})`;
  if (chkLoadOverride.checked) {
    hint.textContent = `Target: ${pluginDir}/themes/${curFile}`;
  } else {
    const slug = slugifyThemeName(inpLoadThemeName.value || p.label);
    const num = String(presets.length + 1).padStart(2, '0');
    hint.textContent = `New file: ${pluginDir}/themes/${num}-${slug}.json`;
  }
}

function openLoadThemeModal() {
  const p = curPreset();
  inpLoadThemeName.value = p.label || '';
  chkLoadOverride.checked = true;
  updateLoadModalHint();
  loadThemeModal.classList.remove('hidden');
  setTimeout(() => { inpLoadThemeName.focus(); inpLoadThemeName.select(); }, 10);
}

function closeLoadThemeModal() {
  const wasOpen = !loadThemeModal.classList.contains('hidden');
  loadThemeModal.classList.add('hidden');
  if (wasOpen) document.getElementById('btnLoadTheme')?.focus();
}

loadThemeModal.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || loadThemeModal.classList.contains('hidden')) return;
  const focusables = [...loadThemeModal.querySelectorAll('button:not([disabled]), input:not([disabled])')]
    .filter(el => el.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

async function confirmLoadTheme() {
  const rawName = (inpLoadThemeName.value || '').trim();
  if (!rawName) {
    const errEl = document.getElementById('loadModalError');
    if (errEl) {
      errEl.textContent = 'Enter a theme name before continuing.';
      errEl.classList.remove('hidden');
    }
    inpLoadThemeName.classList.add('input-invalid');
    inpLoadThemeName.focus();
    return;
  }
  const p = curPreset();
  const isMcp = bridge.isMcpApp && bridge.canTools;

  if (!isMcp) {
    p.label = rawName;
    closeLoadThemeModal();
    document.getElementById('btnDownloadZip').click();
    markAllPresetsClean();
    renderAll();
    return;
  }

  const pluginDir = activePluginDir || 'custom-antigravity-themes';
  const doOverride = chkLoadOverride.checked;

  let targetPreset = p;
  let targetIdx = activePresetIdx;
  if (doOverride) {
    p.label = rawName;
  } else {
    const slug = slugifyThemeName(rawName);
    const num = String(presets.length + 1).padStart(2, '0');
    const newId = `${num}-${slug}`;
    const rawColors = {};
    for (const k of Object.keys(TOKEN_META)) rawColors[k] = hex(k, p);
    const copy = clonePreset({
      id: newId,
      fileName: `${newId}.json`,
      label: rawName,
      colors: rawColors,
      wallpapers: cloneWallpapersForNewPreset(p.wallpapers),
      extraSeeds: { ...p.extraSeeds }
    });
    presets.push(copy);
    activePresetIdx = presets.length - 1;
    targetPreset = copy;
    targetIdx = activePresetIdx;
  }

  const { theme, assets } = buildPresetPayload(targetPreset, targetIdx);
  const fileName = targetPreset.fileName || `${theme.id}.json`;

  try {
    await bridge.saveLiveTheme({ pluginDir, fileName, theme, assets });
    activePluginDir = pluginDir;
    const savedBase = {};
    for (const k of Object.keys(TOKEN_META)) savedBase[k] = hex(k, targetPreset);
    targetPreset.baselineColors = savedBase;
    targetPreset.baselineLabel = rawName;
    targetPreset.baselineWallpapers = JSON.parse(JSON.stringify(targetPreset.wallpapers || makeDefaultWallpapers()));
    closeLoadThemeModal();
    renderAll();
    showToast(
      doOverride
        ? `Saved & overrode "${rawName}" (${fileName}). Active Antigravity theme refreshes live!`
        : `Saved new theme "${rawName}" (${fileName}) in ${pluginDir}. Select it under Settings > Appearance > Preset.`
    );
  } catch (err) {
    showToast(`Load Theme save failed: ${err.message}`);
  }
}

document.getElementById('btnLoadTheme').onclick = openLoadThemeModal;
document.getElementById('btnCloseLoadModal').onclick = closeLoadThemeModal;
document.getElementById('btnCancelLoadModal').onclick = closeLoadThemeModal;
document.getElementById('btnConfirmLoadTheme').onclick = confirmLoadTheme;
chkLoadOverride.onchange = updateLoadModalHint;
inpLoadThemeName.oninput = updateLoadModalHint;
inpLoadThemeName.onkeydown = (e) => {
  if (e.key === 'Enter') { e.preventDefault(); confirmLoadTheme(); }
  else if (e.key === 'Escape') { e.preventDefault(); closeLoadThemeModal(); }
};
loadThemeModal.addEventListener('click', (e) => {
  if (e.target === loadThemeModal) closeLoadThemeModal();
});

document.getElementById('btnImportCurrent').onclick = async () => {
  if (!bridge.isMcpApp || !bridge.canTools) {
    themeJsonInput.click();
    return;
  }

  const hostColors = extractLiveHostColors();
  const loaded = await bridge.loadLocalThemes(activePluginDir || '');
  if (loaded?.plugins) updateInstalledPluginSelect(loaded.plugins);
  if (loaded?.activePlugin) {
    hydrateLocalPlugin(loaded.activePlugin);
  }

  // Match live host colors against loaded plugin presets (background + foreground + accents)
  let bestIdx = -1;
  let bestScore = Infinity;
  const checkKeys = ['background', 'foreground', 'link', 'success'].filter(k => hostColors[k]);
  if (checkKeys.length >= 2) {
    presets.forEach((p, idx) => {
      let sum = 0;
      for (const k of checkKeys) sum += hexRgbDist(hostColors[k], solidHex(k, p));
      const avg = sum / checkKeys.length;
      if (avg < bestScore) { bestScore = avg; bestIdx = idx; }
    });
  }

  if (bestIdx !== -1 && bestScore <= 18) {
    activePresetIdx = bestIdx;
    activeSvgColorIdx = null;
    renderAll();
    showToast(`Imported active theme "${presets[bestIdx].label}" from ${loaded?.activePlugin?.displayName || activePluginDir}.`);
    return;
  }

  // Fallback: synthesize an editable preset directly from Antigravity's live host CSS variables
  const fallback = { ...BUILTIN_PRESETS[0].colors, ...hostColors };
  if (hostColors.link) fallback.wpAccentA = hostColors.link;
  if (hostColors.success) fallback.wpAccentB = hostColors.success;
  const imported = clonePreset({
    id: `imported-current-${Date.now().toString(36)}`,
    fileName: 'imported-current-theme.json',
    label: 'Imported Current Theme',
    colors: fallback
  });
  presets.unshift(imported);
  activePresetIdx = 0;
  activeSvgColorIdx = null;
  renderAll();
  showToast(`Imported ${Object.keys(hostColors).length} live colors from your active Antigravity theme.`);
};

themeJsonInput.addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = (ev) => {
    try {
      const obj = parseJsoncClient(String(ev.target.result || '{}'));
      const merged = { ...BUILTIN_PRESETS[0].colors };
      const extraSeeds = {};
      for (const [k, v] of Object.entries(obj.seeds || {})) {
        if (TOKEN_META[k] && typeof v === 'string') merged[k] = v;
        else if (typeof v === 'string') extraSeeds[k] = v;
      }
      for (const [k, v] of Object.entries(obj.syntax || {})) {
        if (TOKEN_META[k] && typeof v === 'string') merged[k] = v;
      }
      const baseId = obj.id || f.name.replace(/\.json$/i, '');
      const imported = clonePreset({
        id: baseId,
        fileName: f.name,
        label: obj.label || baseId,
        colors: merged,
        extraSeeds
      });
      pushUndoSnapshot();
      hasSessionExports = false;
      presets.unshift(imported);
      activePresetIdx = 0;
      activeSvgColorIdx = null;
      shouldScrollActivePreset = true;
      renderAll();
      showToast(`Imported theme "${imported.label}" from ${f.name}.`);
    } catch (err) {
      showToast(`Failed to parse theme JSON: ${err.message}`);
    }
  };
  r.readAsText(f);
  themeJsonInput.value = '';
});

document.getElementById('btnUndo').onclick = performUndo;
document.getElementById('btnRedo').onclick = performRedo;

document.getElementById('btnAddPreset').onclick = () => {
  pushUndoSnapshot();
  hasSessionExports = false;
  const src = curPreset();
  const rawColors = {};
  for (const k of Object.keys(TOKEN_META)) rawColors[k] = hex(k, src);
  const newId = `${src.id}-copy-${presets.length + 1}`;
  const copy = clonePreset({ id: newId, fileName: `${newId}.json`, label: `${src.label} (Copy)`, colors: rawColors, extraSeeds: { ...src.extraSeeds } });
  copy.wallpapers = cloneWallpapersForNewPreset(src.wallpapers);
  presets.push(copy);
  activePresetIdx = presets.length - 1;
  shouldScrollActivePreset = true;
  renderAll();
  showToast(`Created preset "${copy.label}".`);
};

document.getElementById('btnDeletePreset').onclick = () => {
  if (presets.length <= 1) return;
  const target = curPreset();
  const isBuiltIn = BUILTIN_IDS.has(target.id);
  openConfirmModal({
    title: 'Delete Preset',
    body: isBuiltIn
      ? `Remove built-in preset "${target.label}" from this session? You can undo immediately or restore defaults via More > Reset All.`
      : `Delete preset "${target.label}" from this session? You can undo this immediately after confirming.`,
    confirmLabel: 'Delete Preset',
    onConfirm: () => {
      pushUndoSnapshot();
      hasSessionExports = false;
      const removed = presets.splice(activePresetIdx, 1)[0];
      activePresetIdx = Math.max(0, activePresetIdx - 1);
      shouldScrollActivePreset = true;
      renderAll();
      showToast(`Removed "${removed.label}" from session.`, { onUndo: performUndo });
    }
  });
};

document.getElementById('btnCopyJson').onclick = async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(buildPresetPayload(curPreset(), activePresetIdx).theme, null, 2));
    showToast(`Copied JSON for "${curPreset().label}".`);
  } catch { showToast('Clipboard unavailable; inspect JSON below.'); }
};

document.getElementById('btnResetAll').onclick = () => {
  openConfirmModal({
    title: 'Reset All Presets & Customizations',
    body: 'This resets all presets, color edits, wallpapers, column rails, and uploaded logo back to factory defaults. You can undo immediately if needed.',
    confirmLabel: 'Reset All',
    onConfirm: () => {
      pushUndoSnapshot();
      hasSessionExports = false;
      initBuiltinPresets();
      resetLogoState();
      clearWebDraft();
      for (const k of Object.keys(sectionChats)) sectionChats[k] = { draft: '', history: [] };
      shouldScrollActivePreset = true;
      renderAll();
      showToast('Reset all presets, wallpapers, and logo.', { onUndo: performUndo });
    }
  });
};

document.getElementById('btnResetSection').onclick = () => {
  pushUndoSnapshot();
  hasSessionExports = false;
  const base = curPreset().baselineColors;
  for (const k of getActiveGroup().tokens) {
    const parsed = base[k] ? hexToHsla(base[k]) : null;
    if (parsed) {
      if (!TOKEN_META[k].alpha) parsed.a = 100;
      curColors()[k] = parsed;
    }
  }
  const customWp = getActiveCustomWp();
  if (customWp?.svgPalette) {
    customWp.activeSvgPreset = 'original';
    for (const entry of customWp.svgPalette) entry.cur = hexToHsla(entry.orig);
  }
  renderAll();
  showToast(`Reset ${getActiveGroup().label.replace(' (18)', '')} colors.`, { onUndo: performUndo });
};

document.getElementById('btnResetToken').onclick = () => {
  pushUndoSnapshot();
  hasSessionExports = false;
  const customWp = getActiveCustomWp();
  if (activeSvgColorIdx !== null && customWp?.svgPalette?.[activeSvgColorIdx]) {
    const entry = customWp.svgPalette[activeSvgColorIdx];
    entry.cur = hexToHsla(entry.orig);
    renderAll();
    return;
  }
  const baseHex = curPreset().baselineColors[activeToken];
  const parsed = baseHex ? hexToHsla(baseHex) : null;
  if (parsed) {
    if (!TOKEN_META[activeToken].alpha) parsed.a = 100;
    curColors()[activeToken] = parsed;
  }
  renderAll();
};

document.getElementById('btnDownloadZip').onclick = () => {
  const dir = 'agy-custom-themes';
  const files = [];
  const hasPng = Boolean(logoState.dataUrl);
  files.push({
    path: `${dir}/plugin.json`,
    data: JSON.stringify({ name: dir, displayName: 'AGY Custom Themes', version: '1.0.0', description: `Custom theme bundle (${presets.length} presets) from AGY Theme Studio.`, logo: hasPng ? 'assets/logo.png' : 'assets/logo.svg' }, null, 2) + '\n'
  });
  files.push(hasPng ? { path: `${dir}/assets/logo.png`, data: dataUrlToUint8(logoState.dataUrl) } : { path: `${dir}/assets/logo.svg`, data: defaultLogoSvgText() + '\n' });
  presets.forEach((p, idx) => {
    const { theme, assets } = buildPresetPayload(p, idx);
    files.push({ path: `${dir}/themes/${p.fileName || theme.id + '.json'}`, data: JSON.stringify(theme, null, 2) + '\n' });
    for (const a of assets) {
      files.push({ path: `${dir}/${a.relPath}`, data: a.encoding === 'base64' ? dataUrlToUint8('data:application/octet-stream;base64,' + a.data) : a.data });
    }
  });
  const blob = buildZipBlob(files);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `${dir}.zip`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  markAllPresetsClean();
  renderPresetBar();
  showToast(`Downloaded ${dir}.zip (${presets.length} presets). Unzip into ~/.gemini/config/plugins/ to install.`);
};

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(b64) {
  let s = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function tryImportFromHash() {
  const h = window.location.hash || '';
  if (!h.startsWith('#import=')) return;
  try {
    const raw = fromBase64Url(h.slice(8));
    applyUniversalReply(raw, 'home');
  } catch {
    showToast('Could not decode #import= payload.');
  }
}

document.getElementById('btnShareLink').onclick = async () => {
  const p = curPreset();
  const colors = {};
  for (const k of Object.keys(TOKEN_META)) colors[k] = hex(k, p);
  const homeSvg = getEffectiveSurfaceSvg('home', p);
  const payload = { label: p.label, colors, surface: 'home', svg: homeSvg || undefined };
  const url = `${window.location.href.split('#')[0]}#import=${toBase64Url(JSON.stringify(payload))}`;
  try { await navigator.clipboard.writeText(url); showToast(`Copied #import= share link (${url.length} chars).`); }
  catch { showToast('Clipboard unavailable in this frame.'); }
};

window.addEventListener('hashchange', tryImportFromHash);

// ---- More Menu & Installed Plugin Switcher ----
const btnMoreMenu = document.getElementById('btnMoreMenu');
const moreMenuPopover = document.getElementById('moreMenuPopover');
const selInstalledPlugin = document.getElementById('selInstalledPlugin');

function closeMoreMenu() {
  moreMenuPopover.classList.add('hidden');
  btnMoreMenu.setAttribute('aria-expanded', 'false');
}
btnMoreMenu.onclick = (e) => {
  e.stopPropagation();
  const isOpen = !moreMenuPopover.classList.contains('hidden');
  if (isOpen) closeMoreMenu();
  else {
    moreMenuPopover.classList.remove('hidden');
    btnMoreMenu.setAttribute('aria-expanded', 'true');
  }
};
moreMenuPopover.addEventListener('click', () => closeMoreMenu());
document.addEventListener('click', (e) => {
  if (!moreMenuPopover.classList.contains('hidden') && !moreMenuPopover.contains(e.target) && e.target !== btnMoreMenu) {
    closeMoreMenu();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeMoreMenu(); closeLoadThemeModal(); closeConfirmModal(); return; }
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
  if (!isTyping && (e.ctrlKey || e.metaKey)) {
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); performUndo(); }
    else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); performRedo(); }
  }
});
window.addEventListener('beforeunload', (e) => {
  if (hasAnyUnsavedChanges()) {
    e.preventDefault();
    e.returnValue = '';
  }
});
document.getElementById('btnImportJsonMenu').onclick = () => themeJsonInput.click();

function updateInstalledPluginSelect(list) {
  if (Array.isArray(list)) installedPlugins = list;
  if (installedPlugins.length > 1) {
    selInstalledPlugin.innerHTML = installedPlugins
      .map(p => `<option value="${escHtml(p.dirName)}" ${p.dirName === activePluginDir ? 'selected' : ''}>${escHtml(p.displayName)} (${Number(p.count) || 0})</option>`)
      .join('');
    selInstalledPlugin.classList.remove('hidden');
  } else {
    selInstalledPlugin.classList.add('hidden');
  }
}

selInstalledPlugin.onchange = async () => {
  const dir = selInstalledPlugin.value;
  if (!dir || !bridge.canTools) return;
  const loaded = await bridge.loadLocalThemes(dir);
  if (loaded?.plugins) updateInstalledPluginSelect(loaded.plugins);
  if (loaded?.activePlugin) hydrateLocalPlugin(loaded.activePlugin);
};

// ---- MCP App Bridge Initialization ----
const bridge = createStudioBridge({
  onToolResult: async (sc) => {
    if (sc?.focusTab) {
      const idx = VIEWS.findIndex(v => v.id === sc.focusTab);
      if (idx !== -1) { activeView = idx; activeCat = VIEWS[idx].defaultCat; activeToken = VIEWS[idx].defaultToken; }
    }
    if (bridge.canTools) {
      const loaded = await bridge.loadLocalThemes(sc?.activePluginDir || '');
      if (loaded?.plugins) updateInstalledPluginSelect(loaded.plugins);
      if (loaded?.activePlugin) hydrateLocalPlugin(loaded.activePlugin);
    }
    renderAll();
  },
  onHostChange: () => { renderAll(); }
});

initBuiltinPresets();
const restoredDraft = tryRestoreWebDraft();
applyUiMode(uiMode);
syncHeaderModeState();
renderAll();
tryImportFromHash();
if (restoredDraft) showToast('Restored your unsaved browser draft.');

bridge.init().then(async (connected) => {
  const badge = document.getElementById('modeBadge');
  if (connected) {
    badge.textContent = 'MCP Live';
    badge.title = 'Connected directly to Antigravity MCP server';
    badge.style.color = 'var(--color-text-success, var(--ui-success))';
    syncHeaderModeState();
    const loaded = await bridge.loadLocalThemes();
    if (loaded?.plugins) updateInstalledPluginSelect(loaded.plugins);
    if (loaded?.activePlugin) hydrateLocalPlugin(loaded.activePlugin);
    renderAll();
  }
});
