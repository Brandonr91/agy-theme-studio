export const BACKGROUND_PRESETS = [
  { id: 'pulse-waves',       label: '01 · Synthetic Pulse Waves' },
  { id: 'circuit-grid',      label: '02 · Midnight Surge Grid' },
  { id: 'data-bus',          label: '03 · Fiber Data Bus' },
  { id: 'horizon-synth',     label: '04 · Horizon Synth Grid' },
  { id: 'fibonacci-spiral',  label: '05 · Fibonacci Golden Spiral' },
  { id: 'hex-mesh',          label: '06 · Stealth Hex Lattice' },
  { id: 'signal-bars',       label: '07 · Oscilloscope Harmonics' },
  { id: 'matrix-rain',       label: '08 · Optical Vertical Rain' },
  { id: 'agy-monogram',      label: '09 · Antigravity Monogram' },
  { id: 'dot-constellation', label: '10 · Neural Dot Matrix' }
];

export const RAIL_PRESETS = [
  { id: 'rails',             label: '01 · Classic HUD Brackets' },
  { id: 'rails-dual-pulse',  label: '02 · Dual Telemetry Pulses' },
  { id: 'rails-ruler',       label: '03 · Precision Scale Ticks' },
  { id: 'rails-fade-glow',   label: '04 · Obsidian Edge Aura' },
  { id: 'rails-circuit',     label: '05 · Edge Circuit Traces' },
  { id: 'rails-equalizer',   label: '06 · Synthetic Pulse Bars' },
  { id: 'rails-focus-frame', label: '07 · Floating Focus Frame' },
  { id: 'rails-sine-edge',   label: '08 · Harmonic Edge Waves' },
  { id: 'rails-chevron',     label: '09 · Kinetic Flow Chevrons' },
  { id: 'rails-monolith',    label: '10 · Stealth Laser Hairline' }
];

const LEGACY_MAP = {
  waves: 'pulse-waves',
  grid: 'circuit-grid',
  glow: 'agy-monogram',
  'aurora-veil': 'agy-monogram',
  dust: 'dot-constellation',
  'sonar-rings': 'fibonacci-spiral'
};

export function validateSvgXml(raw) {
  if (!raw || !raw.trim()) return { ok: false, error: 'Empty SVG text.' };
  if (new Blob([raw]).size > 524288) return { ok: false, error: 'SVG exceeds Antigravity 512 KiB limit.' };
  if (/<!DOCTYPE|<!ENTITY/i.test(raw)) return { ok: false, error: 'SVG contains a DTD/ENTITY block (blocked by Antigravity).' };
  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
  if (doc.querySelector('parsererror')) return { ok: false, error: 'Invalid XML syntax in SVG.' };
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg') return { ok: false, error: 'Root element must be <svg>.' };

  const forbiddenTags = new Set(['script', 'foreignobject', 'iframe', 'embed', 'object', 'applet', 'meta', 'link']);
  const allEls = [root, ...root.querySelectorAll('*')];
  for (const el of allEls) {
    const tag = (el.localName || '').toLowerCase();
    if (forbiddenTags.has(tag)) {
      return { ok: false, error: `SVG contains forbidden <${tag}> element.` };
    }
    for (const attr of el.getAttributeNames()) {
      const lowAttr = attr.toLowerCase();
      const val = (el.getAttribute(attr) || '').trim();
      if (lowAttr.startsWith('on')) {
        return { ok: false, error: `SVG contains forbidden event attribute "${attr}".` };
      }
      if (/^(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i.test(val)) {
        return { ok: false, error: 'SVG contains forbidden script URI.' };
      }
      if ((lowAttr === 'href' || lowAttr === 'xlink:href') && /^(?:https?:|\/\/)/i.test(val)) {
        return { ok: false, error: 'SVG contains forbidden external network reference.' };
      }
    }
  }

  if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return { ok: true, svg: new XMLSerializer().serializeToString(root) };
}

function cometStyles(animCss) {
  return `
    @keyframes tailSweep { 0%{stroke-dashoffset:36;opacity:0} 6%{opacity:.42} 84%{opacity:.34} 100%{stroke-dashoffset:-100;opacity:0} }
    @keyframes midSweep  { 0%{stroke-dashoffset:20;opacity:0} 6%{opacity:.78} 84%{opacity:.66} 100%{stroke-dashoffset:-116;opacity:0} }
    @keyframes tipSweep  { 0%{stroke-dashoffset:8;opacity:0}  6%{opacity:1}   84%{opacity:.92} 100%{stroke-dashoffset:-128;opacity:0} }
    .c-tail { fill:none; stroke-linecap:round; stroke-dasharray:36 160; animation:tailSweep var(--dur,9s) linear var(--del,0s) infinite; }
    .c-mid  { fill:none; stroke-linecap:round; stroke-dasharray:20 160; animation:midSweep  var(--dur,9s) linear var(--del,0s) infinite; }
    .c-tip  { fill:none; stroke-linecap:round; stroke-dasharray:8 160;  animation:tipSweep  var(--dur,9s) linear var(--del,0s) infinite; }
    @media (prefers-reduced-motion: reduce) { .c-tail, .c-mid, .c-tip, .anim, .anim2 { animation:none !important; opacity:0; } }
    ${animCss}`;
}

function cometTriplet(d, colorMain, colorMid, colorTip, dur, del, wTail = 3.6, wMid = 1.9, wTip = 1.1) {
  return `
    <path pathLength="100" class="c-tail" style="--dur:${dur}s;--del:${del}s" stroke="${colorMain}" stroke-width="${wTail}" d="${d}"/>
    <path pathLength="100" class="c-mid"  style="--dur:${dur}s;--del:${del}s" stroke="${colorMid}"  stroke-width="${wMid}"  d="${d}"/>
    <path pathLength="100" class="c-tip"  style="--dur:${dur}s;--del:${del}s" stroke="${colorTip}"  stroke-width="${wTip}"  d="${d}"/>`;
}

export function buildProceduralSvg(surface, wp, colors) {
  if (!wp || wp.generator === 'none') return null;
  if (wp.generator === 'custom') return wp.customSvg || null;

  const gen = LEGACY_MAP[wp.generator] || wp.generator;
  const { bg, a1, a2, a3 = '#e8e4ff' } = colors;
  const animCss = wp.animate ? '' : '.anim, .anim2, .c-tail, .c-mid, .c-tip { animation: none !important; }';
  const cell = Math.max(48, Math.min(240, wp.scale || 96));

  // 01. Synthetic Pulse Waves
  if (gen === 'pulse-waves') {
    const tracks = [
      { d: 'M -60 175 Q 440 70 960 190 T 1980 170',  c1: a1, c2: a2, dur: 9.5,  del: -1.2 },
      { d: 'M 1980 305 Q 1460 195 960 320 T -60 295', c1: a2, c2: a1, dur: 11.0, del: -4.8 },
      { d: 'M -60 440 Q 480 335 980 460 T 1980 430',  c1: a1, c2: a2, dur: 12.5, del: -7.5 },
      { d: 'M 1980 575 Q 1440 475 940 595 T -60 565', c1: a2, c2: a1, dur: 10.2, del: -2.9 },
      { d: 'M -60 725 Q 460 630 960 745 T 1980 715',  c1: a1, c2: a2, dur: 13.5, del: -9.1 }
    ];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="pwg" cx="50%" cy="14%" r="62%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.18"/>
      <stop offset="55%" stop-color="${a2}" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>${cometStyles(animCss)}</style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#pwg)"/>
  <g fill="none" stroke-width="1.2">
    ${tracks.map((t, i) => `<path d="${t.d}" stroke="${t.c1}" stroke-opacity="${(0.20 - i * 0.025).toFixed(3)}"/>`).join('\n    ')}
  </g>
  <g>${tracks.map(t => cometTriplet(t.d, t.c1, t.c2, a3, t.dur, t.del, 4.2, 2.0, 1.1)).join('')}</g>
</svg>`;
  }

  // 02. Midnight Surge Grid
  if (gen === 'circuit-grid') {
    const g = cell;
    const x1 = g * 2, x2 = g * 5, x3 = g * 8, x4 = g * 12, x5 = g * 15, x6 = g * 18;
    const y1 = g * 1, y2 = g * 3, y3 = g * 5, y4 = g * 7, y5 = g * 9;
    const arcs = [
      { d: `M 0 ${y1} H ${x2} V ${y2} H ${x4}`,             c1: a1, c2: a2, dur: 8.2,  del: -0.6 },
      { d: `M 1920 ${y2} H ${x5} V ${y1} H ${x3} V ${y3}`,  c1: a2, c2: a1, dur: 9.6,  del: -3.4 },
      { d: `M ${x1} 0 V ${y3} H ${x3} V ${y4} H ${x5}`,     c1: a1, c2: a2, dur: 10.4, del: -6.1 },
      { d: `M ${x6} 1080 V ${y4} H ${x4} V ${y3} H ${x2}`,  c1: a2, c2: a1, dur: 9.0,  del: -2.2 },
      { d: `M 0 ${y5} H ${x3} V ${y4} H ${x5} V ${y5} H 1920`, c1: a1, c2: a2, dur: 11.2, del: -7.8 },
      { d: `M ${x4} 0 V ${y2} H ${x6} V ${y4}`,             c1: a2, c2: a1, dur: 8.8,  del: -4.9 }
    ];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <pattern id="cgp" width="${g}" height="${g}" patternUnits="userSpaceOnUse">
      <path d="M ${g} 0 L 0 0 0 ${g}" fill="none" stroke="${a1}" stroke-opacity="0.13" stroke-width="1"/>
      <path d="M -3 0 H 3 M 0 -3 V 3" fill="none" stroke="${a2}" stroke-opacity="0.28" stroke-width="1"/>
    </pattern>
    <radialGradient id="cgm" cx="50%" cy="22%" r="64%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>${cometStyles(animCss)}</style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#cgp)"/>
  <rect width="1920" height="1080" fill="url(#cgm)"/>
  <g>${arcs.map(a => cometTriplet(a.d, a.c1, a.c2, a3, a.dur, a.del, 3.8, 1.8, 1.0)).join('')}</g>
</svg>`;
  }

  // 03. Fiber Data Bus
  if (gen === 'data-bus') {
    const lanes = [
      { d: 'M -40 150 H 420 L 470 200 H 1340 L 1390 150 H 1960',  c1: a1, c2: a2, dur: 7.4,  del: -0.8 },
      { d: 'M 1960 235 H 1420 L 1370 285 H 520 L 470 235 H -40',  c1: a2, c2: a1, dur: 8.8,  del: -3.1 },
      { d: 'M -40 385 H 640 L 690 335 H 1220 L 1270 385 H 1960',  c1: a1, c2: a2, dur: 10.2, del: -5.4 },
      { d: 'M 1960 520 H 1260 L 1210 570 H 680 L 630 520 H -40',  c1: a2, c2: a1, dur: 9.1,  del: -1.9 },
      { d: 'M -40 695 H 490 L 540 645 H 1380 L 1430 695 H 1960',  c1: a1, c2: a2, dur: 8.3,  del: -6.2 },
      { d: 'M 1960 835 H 1480 L 1430 785 H 440 L 390 835 H -40',  c1: a2, c2: a1, dur: 11.0, del: -4.3 }
    ];
    const nodes = [[420,150],[1390,150],[520,285],[1370,285],[640,385],[1270,385],[680,570],[1210,570],[540,645],[1380,645],[440,785],[1480,835]];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="dbg" cx="50%" cy="18%" r="60%">
      <stop offset="0%" stop-color="${a2}" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>${cometStyles(animCss)}</style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#dbg)"/>
  <g fill="none" stroke-width="1.15">
    ${lanes.map(l => `<path d="${l.d}" stroke="${l.c1}" stroke-opacity="0.18"/>`).join('\n    ')}
  </g>
  <g fill="${bg}" stroke="${a2}" stroke-opacity="0.42" stroke-width="1.3">
    ${nodes.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5"/>`).join('')}
  </g>
  <g>${lanes.map(l => cometTriplet(l.d, l.c1, l.c2, a3, l.dur, l.del, 3.6, 1.8, 1.0)).join('')}</g>
</svg>`;
  }

  // 04. Horizon Synth Grid
  if (gen === 'horizon-synth') {
    const meridians = [-760, -520, -320, -160, 0, 160, 320, 520, 760];
    const lats = [455, 485, 525, 578, 646, 732, 838, 968];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="hsg" cx="50%" cy="38%" r="55%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.24"/>
      <stop offset="48%" stop-color="${a2}" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="hsScan" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${a2}" stop-opacity="0"/>
      <stop offset="50%" stop-color="${a2}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${a2}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <style>
    @keyframes scanDown { 0%{transform:translateY(-80px);opacity:0} 15%{opacity:1} 85%{opacity:0.7} 100%{transform:translateY(640px);opacity:0} }
    .anim { animation: scanDown 7.5s cubic-bezier(0.4,0,0.2,1) infinite; }
    @media (prefers-reduced-motion: reduce) { .anim { animation:none; opacity:0; } }
    ${animCss}
  </style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#hsg)"/>
  <line x1="0" y1="430" x2="1920" y2="430" stroke="${a1}" stroke-opacity="0.34" stroke-width="1.2"/>
  <g stroke="${a1}" stroke-opacity="0.16" stroke-width="1">
    ${meridians.map(m => `<line x1="${960 + m * 0.22}" y1="430" x2="${960 + m * 2.15}" y2="1080"/>`).join('\n    ')}
  </g>
  <g stroke="${a2}" stroke-opacity="0.17" stroke-width="1">
    ${lats.map(y => `<line x1="0" y1="${y}" x2="1920" y2="${y}"/>`).join('\n    ')}
  </g>
  <rect class="anim" x="0" y="430" width="1920" height="72" fill="url(#hsScan)"/>
</svg>`;
  }

  // 05. Fibonacci Golden Spiral (single pure spiral rotated 90 deg right, landscaped across canvas)
  if (gen === 'fibonacci-spiral') {
    const u = 10.4;
    const fib = [89, 55, 34, 21, 13, 8, 5, 3, 2, 1].map(n => +(n * u).toFixed(1));
    // Golden rectangle: 144*u = 1497.6 wide x 89*u = 925.6 tall, centered across 1920x1080
    let x0 = 211.2, y0 = 77.2, x1 = 1708.8, y1 = 1002.8;
    const rects = [];
    const segs = [];
    for (let i = 0; i < fib.length; i++) {
      const s = fib[i];
      const dir = i % 4;
      let rx, ry, sx, sy, ex, ey;
      if (dir === 0) { // left square -> arc sweeps top-left to bottom-center
        rx = x0; ry = y0; sx = x0; sy = y0; ex = x0 + s; ey = y1; x0 += s;
      } else if (dir === 1) { // bottom-right square -> arc sweeps bottom-center to far-right
        rx = x0; ry = y1 - s; sx = x0; sy = y1; ex = x1; ey = y1 - s; y1 -= s;
      } else if (dir === 2) { // top-right square -> arc sweeps far-right over top-right
        rx = x1 - s; ry = y0; sx = x1; sy = y1; ex = x1 - s; ey = y0; x1 -= s;
      } else { // top-mid square -> arc sweeps down into inner spiral
        rx = x0; ry = y0; sx = x1; sy = y0; ex = x0; ey = y0 + s; y0 += s;
      }
      rects.push({ x: +rx.toFixed(1), y: +ry.toFixed(1), s });
      segs.push({ sx: +sx.toFixed(1), sy: +sy.toFixed(1), ex: +ex.toFixed(1), ey: +ey.toFixed(1), r: s });
    }
    const dIn = `M ${segs[0].sx} ${segs[0].sy} ` + segs.map(g => `A ${g.r} ${g.r} 0 0 0 ${g.ex} ${g.ey}`).join(' ');
    const rev = [...segs].reverse();
    const dOut = `M ${rev[0].ex} ${rev[0].ey} ` + rev.map(g => `A ${g.r} ${g.r} 0 0 1 ${g.sx} ${g.sy}`).join(' ');
    const eye = { x: segs[segs.length - 1].ex, y: segs[segs.length - 1].ey };

    const goldenAngle = 2.399963229728653;
    const spread = Math.max(14, Math.min(34, Math.round(cell * 0.22)));
    const phylloDots = [];
    for (let n = 1; n <= 48; n++) {
      const rad = spread * Math.sqrt(n);
      const ang = n * goldenAngle;
      const px = +(eye.x + Math.cos(ang) * rad).toFixed(1);
      const py = +(eye.y + Math.sin(ang) * rad).toFixed(1);
      const rDot = +(1.0 + (1 - n / 48) * 1.1).toFixed(2);
      const op = +(0.10 + (1 - n / 48) * 0.34).toFixed(2);
      phylloDots.push(`<circle cx="${px}" cy="${py}" r="${rDot}" fill="${n % 3 === 0 ? a2 : a1}" fill-opacity="${op}"/>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="fbg" cx="${Math.round(eye.x / 19.2)}%" cy="${Math.round(eye.y / 10.8)}%" r="58%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.20"/>
      <stop offset="48%" stop-color="${a2}" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>
    @keyframes fBreath { 0%,100%{opacity:0.62} 50%{opacity:1} }
    .anim { animation: fBreath 10s ease-in-out infinite; }
    ${cometStyles(animCss)}
  </style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#fbg)"/>
  <g stroke="${a1}" stroke-opacity="0.07" stroke-width="0.9">
    <line x1="0" y1="77.2" x2="1920" y2="77.2"/>
    <line x1="0" y1="1002.8" x2="1920" y2="1002.8"/>
    <line x1="0" y1="${eye.y}" x2="1920" y2="${eye.y}" stroke-dasharray="3 9"/>
    <line x1="${eye.x}" y1="0" x2="${eye.x}" y2="1080" stroke-dasharray="3 9"/>
  </g>
  <g fill="none" stroke="${a1}" stroke-opacity="0.11" stroke-width="0.9">
    ${rects.map(b => `<rect x="${b.x}" y="${b.y}" width="${b.s}" height="${b.s}"/>`).join('\n    ')}
  </g>
  <g class="anim">${phylloDots.join('')}</g>
  <path d="${dIn}" fill="none" stroke="${a1}" stroke-opacity="0.26" stroke-width="1.25"/>
  <g>
    ${cometTriplet(dIn,  a1, a2, a3, 11.5, -1.2, 3.4, 1.7, 1.0)}
    ${cometTriplet(dOut, a2, a1, a3, 14.2, -6.8, 2.8, 1.4, 0.9)}
  </g>
  <circle cx="${eye.x}" cy="${eye.y}" r="3.2" fill="${a3}" fill-opacity="0.88"/>
</svg>`;
  }

  // 06. Stealth Hex Lattice (fine hex-edge traveling light snakes)
  if (gen === 'hex-mesh') {
    const r = Math.max(24, Math.round((cell * 0.42) / 2) * 2);
    const dx = r / 2;
    const dy = Math.round(r * 0.8660254 * 10) / 10;
    const w = r * 3;
    const h = +(dy * 2).toFixed(1);

    const hexNeighbors = (hx, hy) => {
      const m = ((hx % 6) + 6) % 6;
      const isLeftFork = ((hy & 1) === 0) ? (m === 1) : (m === 4);
      return isLeftFork
        ? [[hx + 2, hy], [hx - 1, hy - 1], [hx - 1, hy + 1]]
        : [[hx - 2, hy], [hx + 1, hy - 1], [hx + 1, hy + 1]];
    };

    const walkHexSnake = (px, py, initDirIdx, turns, stepCount) => {
      const hy0 = Math.max(1, Math.round(py / dy));
      const hxRaw = Math.round(px / dx);
      const hx0 = ((hy0 & 1) === 0)
        ? Math.round((hxRaw - 1) / 6) * 6 + 1
        : Math.round((hxRaw - 4) / 6) * 6 + 4;

      const visited = new Set([`${hx0},${hy0}`]);
      const pts = [[hx0 * dx, +(hy0 * dy).toFixed(1)]];
      const firstList = hexNeighbors(hx0, hy0);
      let prev = [hx0, hy0];
      let cur = firstList[initDirIdx % firstList.length];
      visited.add(`${cur[0]},${cur[1]}`);
      pts.push([cur[0] * dx, +(cur[1] * dy).toFixed(1)]);

      for (let i = 0; i < stepCount; i++) {
        const vx = cur[0] - prev[0];
        const vy = cur[1] - prev[1];
        const cands = hexNeighbors(cur[0], cur[1]).filter(([nx, ny]) => nx !== prev[0] || ny !== prev[1]);
        // Sort deterministically: index 0 = left 60 deg turn, index 1 = right 60 deg turn
        cands.sort((A, B) => {
          const crossA = vx * (A[1] - cur[1]) - vy * (A[0] - cur[0]);
          const crossB = vx * (B[1] - cur[1]) - vy * (B[0] - cur[0]);
          return crossA - crossB;
        });
        const pref = turns[i % turns.length] === 'L' ? 0 : 1;
        const order = [cands[pref], cands[1 - pref]].filter(Boolean);
        let chosen = null;
        for (const [nx, ny] of order) {
          const x = nx * dx;
          const y = ny * dy;
          if (!visited.has(`${nx},${ny}`) && x >= -140 && x <= 2060 && y >= -120 && y <= 1200) {
            chosen = [nx, ny];
            break;
          }
        }
        if (!chosen) break;
        visited.add(`${chosen[0]},${chosen[1]}`);
        pts.push([chosen[0] * dx, +(chosen[1] * dy).toFixed(1)]);
        prev = cur;
        cur = chosen;
      }
      return 'M ' + pts.map(([x, y]) => `${x} ${y}`).join(' L ');
    };

    const steps = Math.max(18, Math.min(34, Math.round(980 / r)));
    const snakes = [
      { d: walkHexSnake(160,  180, 0, 'RLRLLRLRRLLRLR', steps), c1: a1, c2: a2, dur: 11.4, del: -1.1 },
      { d: walkHexSnake(1720, 175, 2, 'LRLLRRLRLRLLRL', steps), c1: a2, c2: a1, dur: 13.2, del: -5.6 },
      { d: walkHexSnake(240,  520, 0, 'LRRLLRLRRLRLLR', steps), c1: a1, c2: a2, dur: 12.4, del: -8.3 },
      { d: walkHexSnake(1640, 780, 1, 'RLLRLRLLRRLRLR', steps), c1: a2, c2: a1, dur: 14.2, del: -3.4 },
      { d: walkHexSnake(700,  860, 0, 'LRLRRLLRLLRRLR', steps), c1: a1, c2: a2, dur: 12.9, del: -10.1 }
    ];

    const hexSnakeSvg = (s) => `
    <path pathLength="100" class="hs-tail" style="--dur:${s.dur}s;--del:${s.del}s" stroke="${s.c1}" d="${s.d}"/>
    <path pathLength="100" class="hs-mid"  style="--dur:${s.dur}s;--del:${s.del}s" stroke="${s.c2}" d="${s.d}"/>
    <path pathLength="100" class="hs-tip"  style="--dur:${s.dur}s;--del:${s.del}s" stroke="${a3}"   d="${s.d}"/>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <pattern id="hxp" width="${w}" height="${h}" patternUnits="userSpaceOnUse">
      <path d="M ${dx} 0 L ${dx + r} 0 L ${r * 2} ${dy} L ${dx + r} ${h} L ${dx} ${h} L 0 ${dy} Z M ${r * 2} ${dy} L ${w} ${dy}" fill="none" stroke="${a1}" stroke-opacity="0.11" stroke-width="0.9"/>
    </pattern>
    <radialGradient id="hxg" cx="50%" cy="22%" r="62%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.14"/>
      <stop offset="62%" stop-color="${a2}" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>
    @keyframes hTail { 0%{stroke-dashoffset:22;opacity:0} 8%{opacity:.34} 82%{opacity:.28} 100%{stroke-dashoffset:-100;opacity:0} }
    @keyframes hMid  { 0%{stroke-dashoffset:13;opacity:0} 8%{opacity:.82} 82%{opacity:.72} 100%{stroke-dashoffset:-109;opacity:0} }
    @keyframes hTip  { 0%{stroke-dashoffset:4.5;opacity:0} 8%{opacity:1}  82%{opacity:.94} 100%{stroke-dashoffset:-117.5;opacity:0} }
    .hs-tail { fill:none; stroke-width:2.5; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:22 160; animation:hTail var(--dur,12s) linear var(--del,0s) infinite; }
    .hs-mid  { fill:none; stroke-width:1.35; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:13 160; animation:hMid var(--dur,12s) linear var(--del,0s) infinite; }
    .hs-tip  { fill:none; stroke-width:0.85; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:4.5 160; animation:hTip var(--dur,12s) linear var(--del,0s) infinite; }
    @media (prefers-reduced-motion: reduce) { .hs-tail, .hs-mid, .hs-tip { animation:none !important; opacity:0; } }
    ${wp.animate ? '' : '.hs-tail, .hs-mid, .hs-tip { animation: none !important; }'}
  </style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#hxp)"/>
  <rect width="1920" height="1080" fill="url(#hxg)"/>
  <g>${snakes.map(hexSnakeSvg).join('')}</g>
</svg>`;
  }

  // 07. Oscilloscope Harmonics
  if (gen === 'signal-bars') {
    const curves = [
      { d: 'M -40 280 C 160 150, 320 410, 520 280 S 880 150, 1080 280 S 1440 410, 1640 280 S 1840 190, 1960 280', c1: a1, c2: a2, dur: 8.0,  del: -0.9 },
      { d: 'M 1960 360 C 1760 250, 1580 470, 1380 360 S 1020 250, 820 360 S 460 470, 260 360 S 80 280, -40 360',  c1: a2, c2: a1, dur: 9.8,  del: -4.2 },
      { d: 'M -40 480 C 200 410, 360 550, 600 480 S 980 410, 1220 480 S 1600 550, 1960 480',                     c1: a1, c2: a2, dur: 11.4, del: -6.7 },
      { d: 'M 1960 620 C 1680 560, 1460 680, 1180 620 S 740 560, 460 620 S 140 670, -40 620',                    c1: a2, c2: a1, dur: 10.5, del: -2.4 }
    ];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="osg" cx="50%" cy="34%" r="58%">
      <stop offset="0%" stop-color="${a2}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>${cometStyles(animCss)}</style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#osg)"/>
  <line x1="0" y1="360" x2="1920" y2="360" stroke="${a1}" stroke-opacity="0.10" stroke-width="1" stroke-dasharray="3 9"/>
  <g fill="none" stroke-width="1.2">
    ${curves.map((c, i) => `<path d="${c.d}" stroke="${c.c1}" stroke-opacity="${(0.22 - i * 0.03).toFixed(3)}"/>`).join('\n    ')}
  </g>
  <g>${curves.map(c => cometTriplet(c.d, c.c1, c.c2, a3, c.dur, c.del, 4.0, 1.9, 1.1)).join('')}</g>
</svg>`;
  }

  // 08. Optical Vertical Rain
  if (gen === 'matrix-rain') {
    const cols = [
      { x: 140,  c1: a1, c2: a2, dur: 6.8,  del: -0.9 },
      { x: 310,  c1: a2, c2: a1, dur: 8.4,  del: -4.2 },
      { x: 490,  c1: a1, c2: a2, dur: 7.2,  del: -2.6 },
      { x: 680,  c1: a2, c2: a1, dur: 9.6,  del: -6.1 },
      { x: 870,  c1: a1, c2: a2, dur: 7.9,  del: -1.5 },
      { x: 1050, c1: a2, c2: a1, dur: 8.9,  del: -5.4 },
      { x: 1240, c1: a1, c2: a2, dur: 6.6,  del: -3.3 },
      { x: 1430, c1: a2, c2: a1, dur: 9.1,  del: -7.2 },
      { x: 1610, c1: a1, c2: a2, dur: 7.5,  del: -0.4 },
      { x: 1790, c1: a2, c2: a1, dur: 8.6,  del: -4.8 }
    ];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="mrg" cx="50%" cy="12%" r="60%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>${cometStyles(animCss)}</style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#mrg)"/>
  <g stroke="${a1}" stroke-opacity="0.09" stroke-width="1">
    ${cols.map(c => `<line x1="${c.x}" y1="0" x2="${c.x}" y2="1080"/>`).join('\n    ')}
  </g>
  <g>${cols.map(c => cometTriplet(`M ${c.x} -40 V 1120`, c.c1, c.c2, a3, c.dur, c.del, 3.0, 1.5, 0.9)).join('')}</g>
</svg>`;
  }

  // 09. Antigravity Monogram (LV-style dark embossed G / Gemini / Antigravity emblems lit by calm passing waves)
  if (gen === 'agy-monogram') {
    const sc = +(Math.max(0.55, Math.min(2.0, cell / 96))).toFixed(2);
    const tile = Math.round(188 * sc);
    const half = +(tile / 2).toFixed(1);
    const q1 = +(tile * 0.25).toFixed(1);
    const q3 = +(tile * 0.75).toFixed(1);
    const s = +(sc * 0.92).toFixed(2);

    const gPath = 'M 12 -10.5 A 15.5 15.5 0 1 0 15.5 1 L 2 1';
    const aPath = 'M -14 14 C -8 -14 -4 -17 0 -17 C 4 -17 8 -14 14 14 C 9 14 7 6 4 1 C 2 -2.5 -2 -2.5 -4 1 C -7 6 -9 14 -14 14 Z';
    const gemPath = 'M 0 -17 C 1.3 -5 5 -1.3 17 0 C 5 1.3 1.3 5 0 17 C -1.3 5 -5 1.3 -17 0 C -5 -1.3 -1.3 -5 0 -17 Z';

    const renderTileIcons = (lit) => {
      if (!lit) {
        return `
      <!-- Dim matte G (top-left) -->
      <g transform="translate(${q1},${q1}) scale(${s})">
        <path d="${gPath}" fill="none" stroke="${a1}" stroke-opacity="0.17" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <!-- Dim matte Gemini 4-point star (top-right) -->
      <g transform="translate(${q3},${q1}) scale(${s})">
        <path d="${gemPath}" fill="${a2}" fill-opacity="0.07" stroke="${a2}" stroke-opacity="0.16" stroke-width="1.3"/>
      </g>
      <!-- Dim matte Gemini 4-point star (bottom-left) -->
      <g transform="translate(${q1},${q3}) scale(${s})">
        <path d="${gemPath}" fill="${a1}" fill-opacity="0.07" stroke="${a1}" stroke-opacity="0.16" stroke-width="1.3"/>
      </g>
      <!-- Dim matte Antigravity Arch (bottom-right) -->
      <g transform="translate(${q3},${q3}) scale(${s})">
        <path d="${aPath}" fill="${a2}" fill-opacity="0.07" stroke="${a1}" stroke-opacity="0.17" stroke-width="1.4" stroke-linejoin="round"/>
      </g>
      <!-- Micro diamond center accent -->
      <circle cx="${half}" cy="${half}" r="1.4" fill="${a1}" fill-opacity="0.16"/>
      <circle cx="0" cy="0" r="1.4" fill="${a2}" fill-opacity="0.16"/>`;
      }
      return `
      <!-- Lit glowing G (top-left) -->
      <g transform="translate(${q1},${q1}) scale(${s})">
        <path d="${gPath}" fill="none" stroke="url(#lvInk)" stroke-opacity="0.34" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${gPath}" fill="none" stroke="url(#lvInk)" stroke-opacity="0.96" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${gPath}" fill="none" stroke="${a3}" stroke-opacity="0.92" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <!-- Lit glowing Gemini 4-point star (top-right) -->
      <g transform="translate(${q3},${q1}) scale(${s})">
        <path d="${gemPath}" fill="none" stroke="${a2}" stroke-opacity="0.32" stroke-width="5.2" stroke-linejoin="round"/>
        <path d="${gemPath}" fill="url(#lvInk)" fill-opacity="0.34" stroke="url(#lvInk)" stroke-opacity="0.96" stroke-width="2.0" stroke-linejoin="round"/>
        <path d="${gemPath}" fill="none" stroke="${a3}" stroke-opacity="0.88" stroke-width="0.9" stroke-linejoin="round"/>
      </g>
      <!-- Lit glowing Gemini 4-point star (bottom-left) -->
      <g transform="translate(${q1},${q3}) scale(${s})">
        <path d="${gemPath}" fill="none" stroke="${a1}" stroke-opacity="0.32" stroke-width="5.2" stroke-linejoin="round"/>
        <path d="${gemPath}" fill="url(#lvInk)" fill-opacity="0.34" stroke="url(#lvInk)" stroke-opacity="0.96" stroke-width="2.0" stroke-linejoin="round"/>
        <path d="${gemPath}" fill="none" stroke="${a3}" stroke-opacity="0.88" stroke-width="0.9" stroke-linejoin="round"/>
      </g>
      <!-- Lit glowing Antigravity Arch (bottom-right) -->
      <g transform="translate(${q3},${q3}) scale(${s})">
        <path d="${aPath}" fill="none" stroke="${a1}" stroke-opacity="0.34" stroke-width="5.4" stroke-linejoin="round"/>
        <path d="${aPath}" fill="url(#lvInk)" fill-opacity="0.30" stroke="url(#lvInk)" stroke-opacity="0.96" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="${aPath}" fill="none" stroke="${a3}" stroke-opacity="0.90" stroke-width="0.9" stroke-linejoin="round"/>
      </g>
      <!-- Lit micro starlight accents -->
      <circle cx="${half}" cy="${half}" r="2.2" fill="${a3}" fill-opacity="0.85"/>
      <circle cx="0" cy="0" r="2.2" fill="${a2}" fill-opacity="0.85"/>`;
    };

    const staticMask = wp.animate
      ? ''
      : '.lv-wave1, .lv-wave2 { animation: none !important; transform: translate3d(0,0,0) !important; opacity: 0.45; }';

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="lvInk" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${a1}"/>
      <stop offset="55%" stop-color="${a2}"/>
      <stop offset="100%" stop-color="${a3}"/>
    </linearGradient>

    <pattern id="lvmDim" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse">
      ${renderTileIcons(false)}
    </pattern>

    <pattern id="lvmLit" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse">
      ${renderTileIcons(true)}
    </pattern>

    <!-- Soft calm light-wave masks: dark emblems smoothly illuminate where white mask passes -->
    <linearGradient id="mBand" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#000000"/>
      <stop offset="28%" stop-color="#444444"/>
      <stop offset="50%" stop-color="#ffffff"/>
      <stop offset="72%" stop-color="#444444"/>
      <stop offset="100%" stop-color="#000000"/>
    </linearGradient>

    <radialGradient id="mOrb" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="42%" stop-color="#999999"/>
      <stop offset="75%" stop-color="#222222"/>
      <stop offset="100%" stop-color="#000000"/>
    </radialGradient>

    <mask id="lvWaveMask" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080">
      <rect width="1920" height="1080" fill="#000000"/>
      <g class="lv-wave1">
        <rect x="-420" y="-420" width="840" height="1960" fill="url(#mBand)" transform="rotate(-22 0 540)"/>
      </g>
      <g class="lv-wave2">
        <ellipse cx="960" cy="540" rx="520" ry="340" fill="url(#mOrb)"/>
      </g>
    </mask>

    <radialGradient id="lvAmb" cx="50%" cy="22%" r="64%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>
    @keyframes lvSweep {
      0%   { transform: translate3d(-520px, 0, 0); }
      100% { transform: translate3d(2520px, 0, 0); }
    }
    @keyframes lvDrift {
      0%   { transform: translate3d(680px, -240px, 0) scale(0.86); opacity: 0.25; }
      35%  { transform: translate3d(-120px, 90px, 0) scale(1.08); opacity: 0.85; }
      70%  { transform: translate3d(-660px, 240px, 0) scale(0.92); opacity: 0.45; }
      100% { transform: translate3d(680px, -240px, 0) scale(0.86); opacity: 0.25; }
    }
    .lv-wave1 { animation: lvSweep 11.5s linear infinite; }
    .lv-wave2 { transform-origin: 960px 540px; animation: lvDrift 15.5s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .lv-wave1, .lv-wave2 { animation: none !important; transform: translate3d(0,0,0) !important; opacity: 0.45; }
    }
    ${staticMask}
  </style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#lvAmb)"/>
  <rect width="1920" height="1080" fill="url(#lvmDim)"/>
  <rect width="1920" height="1080" fill="url(#lvmLit)" mask="url(#lvWaveMask)"/>
</svg>`;
  }

  // 10. Neural Dot Matrix
  if (gen === 'dot-constellation') {
    const step = Math.max(40, Math.min(120, Math.round(cell * 0.6)));
    const edges = [
      { d: 'M 240 220 L 540 160 L 840 280 L 1180 190 L 1540 260', c1: a1, c2: a2, dur: 9.4,  del: -1.1 },
      { d: 'M 1640 520 L 1320 440 L 980 560 L 620 450 L 280 540', c1: a2, c2: a1, dur: 10.8, del: -4.6 },
      { d: 'M 540 160 L 620 450 L 820 740 L 1220 680 L 1540 260', c1: a1, c2: a2, dur: 12.2, del: -7.5 }
    ];
    const pts = [[240,220],[540,160],[840,280],[1180,190],[1540,260],[1640,520],[1320,440],[980,560],[620,450],[280,540],[820,740],[1220,680]];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
  <defs>
    <pattern id="ndm" width="${step}" height="${step}" patternUnits="userSpaceOnUse">
      <circle cx="${Math.round(step / 2)}" cy="${Math.round(step / 2)}" r="1.2" fill="${a1}" fill-opacity="0.26"/>
    </pattern>
    <radialGradient id="ndg" cx="50%" cy="25%" r="60%">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>${cometStyles(animCss)}</style>
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect width="1920" height="1080" fill="url(#ndm)"/>
  <rect width="1920" height="1080" fill="url(#ndg)"/>
  <g fill="none" stroke="${a1}" stroke-opacity="0.16" stroke-width="1">
    ${edges.map(e => `<path d="${e.d}"/>`).join('\n    ')}
  </g>
  <g fill="${a2}" fill-opacity="0.58">
    ${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.8"/>`).join('')}
  </g>
  <g>${edges.map(e => cometTriplet(e.d, e.c1, e.c2, a3, e.dur, e.del, 3.4, 1.7, 1.0)).join('')}</g>
</svg>`;
  }

  // ---- 10 Distortion-Free Animated Column Rail Variants (non-scaling-stroke + clean vertical inset) ----
  const railComet = (d, cMain, cMid, cTip, dur, del, wT = 3.2, wM = 1.8, wP = 1.0) => `
    <path pathLength="100" vector-effect="non-scaling-stroke" class="r-tail" style="--dur:${dur}s;--del:${del}s" stroke="${cMain}" stroke-width="${wT}" d="${d}"/>
    <path pathLength="100" vector-effect="non-scaling-stroke" class="r-mid"  style="--dur:${dur}s;--del:${del}s" stroke="${cMid}"  stroke-width="${wM}" d="${d}"/>
    <path pathLength="100" vector-effect="non-scaling-stroke" class="r-tip"  style="--dur:${dur}s;--del:${del}s" stroke="${cTip}"  stroke-width="${wP}" d="${d}"/>`;

  const railStyles = `
    @keyframes rTail { 0%{stroke-dashoffset:24;opacity:0} 8%{opacity:.38} 84%{opacity:.32} 100%{stroke-dashoffset:-100;opacity:0} }
    @keyframes rMid  { 0%{stroke-dashoffset:14;opacity:0} 8%{opacity:.82} 84%{opacity:.72} 100%{stroke-dashoffset:-110;opacity:0} }
    @keyframes rTip  { 0%{stroke-dashoffset:5;opacity:0}  8%{opacity:1}   84%{opacity:.92} 100%{stroke-dashoffset:-119;opacity:0} }
    @keyframes rBreath { 0%,100%{opacity:0.42} 50%{opacity:0.95} }
    .r-tail { fill:none; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:24 160; animation:rTail var(--dur,8.5s) linear var(--del,0s) infinite; }
    .r-mid  { fill:none; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:14 160; animation:rMid  var(--dur,8.5s) linear var(--del,0s) infinite; }
    .r-tip  { fill:none; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:5 160;  animation:rTip  var(--dur,8.5s) linear var(--del,0s) infinite; }
    .r-b1   { animation: rBreath 7.5s ease-in-out infinite; }
    .r-b2   { animation: rBreath 7.5s ease-in-out -3.75s infinite; }
    @media (prefers-reduced-motion: reduce) { .r-tail, .r-mid, .r-tip, .r-b1, .r-b2 { animation:none !important; opacity:0; } }
    ${wp.animate ? '' : '.r-tail, .r-mid, .r-tip, .r-b1, .r-b2 { animation:none !important; }'}`;

  const railFadeDefs = (id = 'rfade', col = a1, peak = 0.42) => `
    <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%"   stop-color="${col}" stop-opacity="0"/>
      <stop offset="7%"   stop-color="${col}" stop-opacity="${peak}"/>
      <stop offset="93%"  stop-color="${col}" stop-opacity="${peak}"/>
      <stop offset="100%" stop-color="${col}" stop-opacity="0"/>
    </linearGradient>`;

  // 01. Classic HUD Brackets (fixed fit: non-scaling-stroke + compact brackets + vertical inset)
  if (gen === 'rails') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>${railFadeDefs('rf1', a1, 0.36)}</defs>
  <style>${railStyles}</style>
  <line x1="2" y1="14" x2="2" y2="986" vector-effect="non-scaling-stroke" stroke="url(#rf1)" stroke-width="1.25"/>
  <line x1="998" y1="14" x2="998" y2="986" vector-effect="non-scaling-stroke" stroke="url(#rf1)" stroke-width="1.25"/>
  <path vector-effect="non-scaling-stroke" d="M 2 34 V 14 H 13 M 987 14 H 998 V 34 M 2 966 V 986 H 13 M 987 986 H 998 V 966" fill="none" stroke="${a2}" stroke-opacity="0.72" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  ${railComet('M 2 18 V 982', a1, a2, a3, 8.6, -0.8, 3.0, 1.6, 1.0)}
  ${railComet('M 998 982 V 18', a2, a1, a3, 8.6, -5.1, 3.0, 1.6, 1.0)}
</svg>`;
  }

  // 02. Dual Telemetry Pulses (twin parallel optical channels on each edge)
  if (gen === 'rails-dual-pulse') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>${railFadeDefs('rf2a', a1, 0.30)}${railFadeDefs('rf2b', a2, 0.18)}</defs>
  <style>${railStyles}</style>
  <line x1="2" y1="12" x2="2" y2="988" vector-effect="non-scaling-stroke" stroke="url(#rf2a)" stroke-width="1.15"/>
  <line x1="7" y1="24" x2="7" y2="976" vector-effect="non-scaling-stroke" stroke="url(#rf2b)" stroke-width="0.9"/>
  <line x1="998" y1="12" x2="998" y2="988" vector-effect="non-scaling-stroke" stroke="url(#rf2a)" stroke-width="1.15"/>
  <line x1="993" y1="24" x2="993" y2="976" vector-effect="non-scaling-stroke" stroke="url(#rf2b)" stroke-width="0.9"/>
  ${railComet('M 2 16 V 984', a1, a2, a3, 7.6, -0.5, 2.8, 1.5, 0.9)}
  ${railComet('M 7 972 V 28', a2, a1, a3, 10.4, -4.1, 2.2, 1.2, 0.8)}
  ${railComet('M 998 984 V 16', a2, a1, a3, 7.6, -4.3, 2.8, 1.5, 0.9)}
  ${railComet('M 993 28 V 972', a1, a2, a3, 10.4, -7.8, 2.2, 1.2, 0.8)}
</svg>`;
  }

  // 03. Precision Scale Ticks (engineering Vernier edge ticks + scanning beads)
  if (gen === 'rails-ruler') {
    const ticks = [];
    for (let i = 0; i <= 24; i++) {
      const y = +(36 + i * 38.6).toFixed(1);
      const major = i % 4 === 0;
      const len = major ? 9 : 4.5;
      const op = major ? 0.42 : 0.20;
      const col = major ? a2 : a1;
      ticks.push(`<line x1="2" y1="${y}" x2="${2 + len}" y2="${y}" vector-effect="non-scaling-stroke" stroke="${col}" stroke-opacity="${op}" stroke-width="${major ? 1.2 : 0.85}"/>`);
      ticks.push(`<line x1="998" y1="${y}" x2="${998 - len}" y2="${y}" vector-effect="non-scaling-stroke" stroke="${col}" stroke-opacity="${op}" stroke-width="${major ? 1.2 : 0.85}"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>${railFadeDefs('rf3', a1, 0.28)}</defs>
  <style>${railStyles}</style>
  <line x1="2" y1="18" x2="2" y2="982" vector-effect="non-scaling-stroke" stroke="url(#rf3)" stroke-width="1"/>
  <line x1="998" y1="18" x2="998" y2="982" vector-effect="non-scaling-stroke" stroke="url(#rf3)" stroke-width="1"/>
  <g>${ticks.join('')}</g>
  ${railComet('M 2 24 V 976', a1, a2, a3, 9.2, -1.2, 3.2, 1.6, 1.0)}
  ${railComet('M 998 976 V 24', a2, a1, a3, 9.2, -5.8, 3.2, 1.6, 1.0)}
</svg>`;
  }

  // 04. Obsidian Edge Aura (soft zero-corner luminous edge ribbons)
  if (gen === 'rails-fade-glow') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>
    <linearGradient id="aurL" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${a1}" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="${a1}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="aurR" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0%" stop-color="${a2}" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="${a2}" stop-opacity="0"/>
    </linearGradient>
    ${railFadeDefs('rf4a', a1, 0.34)}
    ${railFadeDefs('rf4b', a2, 0.34)}
  </defs>
  <style>${railStyles}</style>
  <rect class="r-b1" x="0" y="60" width="16" height="880" fill="url(#aurL)"/>
  <rect class="r-b2" x="984" y="60" width="16" height="880" fill="url(#aurR)"/>
  <line x1="1.5" y1="20" x2="1.5" y2="980" vector-effect="non-scaling-stroke" stroke="url(#rf4a)" stroke-width="1.2"/>
  <line x1="998.5" y1="20" x2="998.5" y2="980" vector-effect="non-scaling-stroke" stroke="url(#rf4b)" stroke-width="1.2"/>
  ${railComet('M 1.5 30 V 970', a1, a2, a3, 11.4, -2.0, 3.6, 1.8, 1.0)}
  ${railComet('M 998.5 970 V 30', a2, a1, a3, 11.4, -7.7, 3.6, 1.8, 1.0)}
</svg>`;
  }

  // 05. Edge Circuit Traces (stepped 45-degree PCB traces hugged tight to edges)
  if (gen === 'rails-circuit') {
    const dL = 'M 2 20 V 210 L 9 230 V 420 L 2 440 V 640 L 9 660 V 830 L 2 850 V 980';
    const dR = 'M 998 980 V 790 L 991 770 V 580 L 998 560 V 360 L 991 340 V 170 L 998 150 V 20';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <style>${railStyles}</style>
  <path vector-effect="non-scaling-stroke" d="${dL}" fill="none" stroke="${a1}" stroke-opacity="0.28" stroke-width="1.15" stroke-linejoin="round"/>
  <path vector-effect="non-scaling-stroke" d="${dR}" fill="none" stroke="${a2}" stroke-opacity="0.28" stroke-width="1.15" stroke-linejoin="round"/>
  ${railComet(dL, a1, a2, a3, 9.5, -1.0, 3.0, 1.6, 1.0)}
  ${railComet(dR, a2, a1, a3, 9.5, -5.7, 3.0, 1.6, 1.0)}
</svg>`;
  }

  // 06. Synthetic Pulse Bars (segmented vertical dash tracks with breathing sweeps)
  if (gen === 'rails-equalizer') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>${railFadeDefs('rf6a', a1, 0.36)}${railFadeDefs('rf6b', a2, 0.36)}</defs>
  <style>${railStyles}</style>
  <line class="r-b1" x1="2.5" y1="22" x2="2.5" y2="978" vector-effect="non-scaling-stroke" stroke="url(#rf6a)" stroke-width="2.2" stroke-dasharray="12 10" stroke-linecap="round"/>
  <line class="r-b2" x1="997.5" y1="22" x2="997.5" y2="978" vector-effect="non-scaling-stroke" stroke="url(#rf6b)" stroke-width="2.2" stroke-dasharray="12 10" stroke-linecap="round"/>
  ${railComet('M 2.5 22 V 978', a1, a2, a3, 8.0, -0.6, 3.2, 1.8, 1.0)}
  ${railComet('M 997.5 978 V 22', a2, a1, a3, 8.0, -4.6, 3.2, 1.8, 1.0)}
</svg>`;
  }

  // 07. Floating Focus Frame (open negative-space upper, center, and lower focus brackets)
  if (gen === 'rails-focus-frame') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <style>${railStyles}</style>
  <g fill="none" stroke="${a1}" stroke-opacity="0.42" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
    <path vector-effect="non-scaling-stroke" d="M 11 18 H 2 V 210 M 989 18 H 998 V 210"/>
    <path vector-effect="non-scaling-stroke" d="M 2 415 V 585 M 998 415 V 585" stroke="${a2}" stroke-opacity="0.52"/>
    <path vector-effect="non-scaling-stroke" d="M 2 790 V 982 H 11 M 998 790 V 982 H 989"/>
  </g>
  ${railComet('M 2 20 V 210', a1, a2, a3, 6.8, -0.4, 2.8, 1.5, 0.9)}
  ${railComet('M 2 980 V 790', a2, a1, a3, 6.8, -3.8, 2.8, 1.5, 0.9)}
  ${railComet('M 998 20 V 210', a2, a1, a3, 6.8, -2.1, 2.8, 1.5, 0.9)}
  ${railComet('M 998 980 V 790', a1, a2, a3, 6.8, -5.5, 2.8, 1.5, 0.9)}
  ${railComet('M 2 415 V 585', a2, a1, a3, 5.6, -1.4, 2.6, 1.4, 0.9)}
  ${railComet('M 998 585 V 415', a1, a2, a3, 5.6, -4.2, 2.6, 1.4, 0.9)}
</svg>`;
  }

  // 08. Harmonic Edge Waves (narrow vertical sine curves hugging left and right margins)
  if (gen === 'rails-sine-edge') {
    const wL = 'M 3 20 Q 10 100 3 180 T 3 340 T 3 500 T 3 660 T 3 820 T 3 980';
    const wR = 'M 997 980 Q 990 900 997 820 T 997 660 T 997 500 T 997 340 T 997 180 T 997 20';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <style>${railStyles}</style>
  <path vector-effect="non-scaling-stroke" d="${wL}" fill="none" stroke="${a1}" stroke-opacity="0.28" stroke-width="1.15"/>
  <path vector-effect="non-scaling-stroke" d="${wR}" fill="none" stroke="${a2}" stroke-opacity="0.28" stroke-width="1.15"/>
  ${railComet(wL, a1, a2, a3, 9.8, -1.1, 3.0, 1.6, 1.0)}
  ${railComet(wR, a2, a1, a3, 9.8, -6.0, 3.0, 1.6, 1.0)}
</svg>`;
  }

  // 09. Kinetic Flow Chevrons (feathered guide rails + directional margin chevrons + comets)
  if (gen === 'rails-chevron') {
    const chevs = [];
    for (let i = 0; i < 8; i++) {
      const y = 110 + i * 110;
      chevs.push(`<path vector-effect="non-scaling-stroke" d="M 4 ${y - 6} L 8 ${y} L 4 ${y + 6}" fill="none" stroke="${a2}" stroke-opacity="0.34" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>`);
      chevs.push(`<path vector-effect="non-scaling-stroke" d="M 996 ${y - 6} L 992 ${y} L 996 ${y + 6}" fill="none" stroke="${a1}" stroke-opacity="0.34" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>${railFadeDefs('rf9', a1, 0.24)}</defs>
  <style>${railStyles}</style>
  <line x1="2" y1="20" x2="2" y2="980" vector-effect="non-scaling-stroke" stroke="url(#rf9)" stroke-width="1"/>
  <line x1="998" y1="20" x2="998" y2="980" vector-effect="non-scaling-stroke" stroke="url(#rf9)" stroke-width="1"/>
  <g class="r-b1">${chevs.join('')}</g>
  ${railComet('M 2 20 V 980', a1, a2, a3, 8.4, -0.7, 2.8, 1.5, 1.0)}
  ${railComet('M 998 980 V 20', a2, a1, a3, 8.4, -4.9, 2.8, 1.5, 1.0)}
</svg>`;
  }

  // 10. Stealth Laser Hairline (ultra-minimal OLED 0.9px hairline + single razor-fine glint)
  if (gen === 'rails-monolith') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>${railFadeDefs('rf10', a1, 0.20)}</defs>
  <style>${railStyles}</style>
  <line x1="1.5" y1="24" x2="1.5" y2="976" vector-effect="non-scaling-stroke" stroke="url(#rf10)" stroke-width="0.9"/>
  <line x1="998.5" y1="24" x2="998.5" y2="976" vector-effect="non-scaling-stroke" stroke="url(#rf10)" stroke-width="0.9"/>
  ${railComet('M 1.5 24 V 976', a1, a2, a3, 13.0, -1.5, 2.2, 1.2, 0.8)}
  ${railComet('M 998.5 24 V 976', a2, a1, a3, 13.0, -8.0, 2.2, 1.2, 0.8)}
</svg>`;
  }

  return null;
}
