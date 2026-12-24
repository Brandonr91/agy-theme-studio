export const TOKEN_META = {
  background:        { cat: 'surfaces', label: 'Background',   alpha: false, section: 'seeds' },
  sidebar:           { cat: 'surfaces', label: 'Sidebar',      alpha: true,  section: 'seeds' },
  card:              { cat: 'surfaces', label: 'Card',         alpha: true,  section: 'seeds' },
  primary:           { cat: 'surfaces', label: 'Primary',      alpha: false, section: 'seeds' },
  border:            { cat: 'surfaces', label: 'Border',       alpha: true,  section: 'seeds' },
  cardBorder:        { cat: 'surfaces', label: 'Card Border',  alpha: true,  section: 'seeds' },
  homeGlow:          { cat: 'surfaces', label: 'Home Glow',    alpha: true,  section: 'seeds' },
  wpAccentA:         { cat: 'surfaces', label: 'Accent A',     alpha: true,  section: 'wallpaper' },
  wpAccentB:         { cat: 'surfaces', label: 'Accent B',     alpha: true,  section: 'wallpaper' },

  foreground:        { cat: 'text',     label: 'Body Text',    alpha: false, section: 'seeds' },
  primaryForeground: { cat: 'text',     label: 'Button Text',  alpha: false, section: 'seeds' },
  codeForeground:    { cat: 'text',     label: 'Code Text',    alpha: false, section: 'seeds' },
  link:              { cat: 'text',     label: 'Link',         alpha: true,  section: 'seeds' },
  success:           { cat: 'text',     label: 'Success',      alpha: true,  section: 'seeds' },
  warning:           { cat: 'text',     label: 'Warning',      alpha: true,  section: 'seeds' },
  error:             { cat: 'text',     label: 'Error',        alpha: true,  section: 'seeds' },

  comment:           { cat: 'syntax',   label: 'Comment',      alpha: false, section: 'syntax' },
  keyword:           { cat: 'syntax',   label: 'Keyword',      alpha: false, section: 'syntax' },
  function:          { cat: 'syntax',   label: 'Function',     alpha: false, section: 'syntax' },
  string:            { cat: 'syntax',   label: 'String',       alpha: false, section: 'syntax' },
  number:            { cat: 'syntax',   label: 'Number',       alpha: false, section: 'syntax' },
  constant:          { cat: 'syntax',   label: 'Constant',     alpha: false, section: 'syntax' },
  variable:          { cat: 'syntax',   label: 'Variable',     alpha: false, section: 'syntax' },
  punctuation:       { cat: 'syntax',   label: 'Punctuation',  alpha: false, section: 'syntax' },
  operator:          { cat: 'syntax',   label: 'Operator',     alpha: false, section: 'syntax' },
  property:          { cat: 'syntax',   label: 'Property',     alpha: false, section: 'syntax' },
  className:         { cat: 'syntax',   label: 'Class Name',   alpha: false, section: 'syntax' },
  tag:               { cat: 'syntax',   label: 'Tag',          alpha: false, section: 'syntax' },
  attrName:          { cat: 'syntax',   label: 'Attr Name',    alpha: false, section: 'syntax' },
  attrValue:         { cat: 'syntax',   label: 'Attr Value',   alpha: false, section: 'syntax' },
  builtin:           { cat: 'syntax',   label: 'Builtin',      alpha: false, section: 'syntax' },
  regex:             { cat: 'syntax',   label: 'Regex',        alpha: false, section: 'syntax' },
  inserted:          { cat: 'syntax',   label: 'Inserted',     alpha: false, section: 'syntax' },
  deleted:           { cat: 'syntax',   label: 'Deleted',      alpha: false, section: 'syntax' }
};

export const TAB_TOKEN_GROUPS = {
  workspace: [
    { id: 'text',   label: 'Text & Status', tokens: ['foreground','primaryForeground','codeForeground','link','success','warning','error'] },
    { id: 'syntax', label: 'Syntax (18)',   tokens: ['comment','keyword','function','string','number','constant','variable','punctuation','operator','property','className','tag','attrName','attrValue','builtin','regex','inserted','deleted'] }
  ],
  surfaces:   [{ id: 'surfaces',   label: 'Surfaces & Borders',     tokens: ['background','sidebar','card','primary','border','cardBorder'] }],
  home:       [{ id: 'home',       label: 'Home Glow & Wallpaper',  tokens: ['homeGlow','wpAccentA','wpAccentB','background'] }],
  chat:       [{ id: 'chat',       label: 'Chat Wallpaper',         tokens: ['wpAccentA','wpAccentB','background','card'] }],
  chatColumn: [{ id: 'chatColumn', label: 'Column Rails',           tokens: ['wpAccentA','wpAccentB','cardBorder','background'] }],
  logo:       [{ id: 'logo',       label: 'Logo Badge Colors',      tokens: ['wpAccentA','wpAccentB','primary','background'] }]
};

export function makeDefaultWallpapers() {
  return {
    home:       { generator: 'none', opacity: 100, scale: 96, animate: true, customSvg: null, customDataUrl: null, customExt: null, customName: '' },
    chat:       { generator: 'none', opacity: 60,  scale: 96, animate: true, customSvg: null, customDataUrl: null, customExt: null, customName: '' },
    chatColumn: { generator: 'none', opacity: 80,  scale: 96, animate: true, customSvg: null, customDataUrl: null, customExt: null, customName: '' }
  };
}

export const BUILTIN_PRESETS = [
  {
    id: 'agy-tokyonight-oled',
    label: 'AGY · Tokyonight OLED',
    colors: {
      background:'#000000', sidebar:'#07050a', card:'#0d0c12', primary:'#beb1d3', border:'#252031', cardBorder:'#38304b', homeGlow:'#00000000', wpAccentA:'#c5aefc', wpAccentB:'#8eb2e6',
      foreground:'#d8daf3', primaryForeground:'#0b0910', codeForeground:'#8eb2e6', link:'#c5aefc', success:'#b1d084', warning:'#e5b670', error:'#f7768e',
      comment:'#777c92', keyword:'#c5aefc', function:'#8eb2e6', string:'#b1d084', number:'#e5b670', constant:'#e5b670', variable:'#d8daf3', punctuation:'#a9b1d6', operator:'#89ddff', property:'#7dcfff', className:'#e5b670', tag:'#f7768e', attrName:'#c5aefc', attrValue:'#b1d084', builtin:'#7dcfff', regex:'#7dcfff', inserted:'#b1d084', deleted:'#f7768e'
    }
  },
  {
    id: 'oled-monochrome-lilac',
    label: 'OLED · Monochrome Lilac',
    colors: {
      background:'#000000', sidebar:'#050505', card:'#0a0a0a', primary:'#e5d9f8', border:'#d8eeff22', cardBorder:'#d8eeff30', homeGlow:'#00000000', wpAccentA:'#c9a8ff', wpAccentB:'#7dcfff',
      foreground:'#e5d9f8', primaryForeground:'#000000', codeForeground:'#7dcfff', link:'#7aa2f7', success:'#9ece6a', warning:'#e0af68', error:'#f7768e',
      comment:'#565f89', keyword:'#bb9af7', function:'#7aa2f7', string:'#9ece6a', number:'#e0af68', constant:'#e0af68', variable:'#e5d9f8', punctuation:'#a9b1d6', operator:'#7dcfff', property:'#7dcfff', className:'#e0af68', tag:'#f7768e', attrName:'#bb9af7', attrValue:'#9ece6a', builtin:'#7dcfff', regex:'#7dcfff', inserted:'#9ece6a', deleted:'#f7768e'
    }
  },
  {
    id: 'oled-arctic-jade',
    label: 'OLED · Arctic Jade Prime',
    colors: {
      background:'#000000', sidebar:'#040908', card:'#0b1210', primary:'#f7f9fc', border:'#162b24', cardBorder:'#1f3d33', homeGlow:'#00000000', wpAccentA:'#8cdbc0', wpAccentB:'#bfb2d4',
      foreground:'#f7f9fc', primaryForeground:'#000000', codeForeground:'#8cdbc0', link:'#bfb2d4', success:'#8cdbc0', warning:'#d9b89c', error:'#d995a3',
      comment:'#6f7e8f', keyword:'#bfb2d4', function:'#d9b89c', string:'#8cdbc0', number:'#ded8ad', constant:'#ded8ad', variable:'#f7f9fc', punctuation:'#f7f9fc', operator:'#d9b89c', property:'#9cc5d1', className:'#ded8ad', tag:'#d995a3', attrName:'#bfb2d4', attrValue:'#8cdbc0', builtin:'#9cc5d1', regex:'#9cc5d1', inserted:'#8cdbc0', deleted:'#d995a3'
    }
  },
  {
    id: 'oled-smoky-quartz',
    label: 'OLED · Smoky Quartz Nocturne',
    colors: {
      background:'#000000', sidebar:'#07060a', card:'#0f0d14', primary:'#f5f3fa', border:'#241f33', cardBorder:'#342d4a', homeGlow:'#00000000', wpAccentA:'#bfb2d4', wpAccentB:'#8cdbc0',
      foreground:'#f5f3fa', primaryForeground:'#000000', codeForeground:'#8cdbc0', link:'#d1c4e9', success:'#8cdbc0', warning:'#e2c2a2', error:'#e09aa8',
      comment:'#7c7691', keyword:'#d1c4e9', function:'#9cc5d1', string:'#8cdbc0', number:'#e2c2a2', constant:'#e2c2a2', variable:'#f5f3fa', punctuation:'#bfb2d4', operator:'#d1c4e9', property:'#9cc5d1', className:'#ded8ad', tag:'#e09aa8', attrName:'#d1c4e9', attrValue:'#8cdbc0', builtin:'#9cc5d1', regex:'#9cc5d1', inserted:'#8cdbc0', deleted:'#e09aa8'
    }
  },
  {
    id: 'oled-deep-glacier',
    label: 'OLED · Deep Glacier Mineral',
    colors: {
      background:'#000000', sidebar:'#04080c', card:'#0a1118', primary:'#f0f7fc', border:'#182a38', cardBorder:'#233c4f', homeGlow:'#00000000', wpAccentA:'#88d4e8', wpAccentB:'#9ce6cb',
      foreground:'#f0f7fc', primaryForeground:'#000000', codeForeground:'#88d4e8', link:'#a6dcff', success:'#9ce6cb', warning:'#e6c79c', error:'#e896a4',
      comment:'#6f8599', keyword:'#a6dcff', function:'#9ce6cb', string:'#9ce6cb', number:'#e6c79c', constant:'#e6c79c', variable:'#f0f7fc', punctuation:'#9ab5c9', operator:'#88d4e8', property:'#a6dcff', className:'#e6c79c', tag:'#e896a4', attrName:'#a6dcff', attrValue:'#9ce6cb', builtin:'#88d4e8', regex:'#88d4e8', inserted:'#9ce6cb', deleted:'#e896a4'
    }
  },
  {
    id: 'oled-crystalline-frost',
    label: 'OLED · Crystalline Frost',
    colors: {
      background:'#000000', sidebar:'#06080b', card:'#0d1117', primary:'#ffffff', border:'#242d3a', cardBorder:'#344254', homeGlow:'#00000000', wpAccentA:'#c2e9fb', wpAccentB:'#d5c8f7',
      foreground:'#ffffff', primaryForeground:'#000000', codeForeground:'#9ef5d8', link:'#c2e9fb', success:'#9ef5d8', warning:'#f5deb3', error:'#ffa6b8',
      comment:'#8293a6', keyword:'#d5c8f7', function:'#c2e9fb', string:'#9ef5d8', number:'#f5deb3', constant:'#f5deb3', variable:'#ffffff', punctuation:'#b8c7d9', operator:'#c2e9fb', property:'#9ef5d8', className:'#f5deb3', tag:'#ffa6b8', attrName:'#d5c8f7', attrValue:'#9ef5d8', builtin:'#c2e9fb', regex:'#c2e9fb', inserted:'#9ef5d8', deleted:'#ffa6b8'
    }
  }
];

export function hexToHsla(hex) {
  let c = (hex || '').replace('#', '').trim();
  if (c.length === 3) c = c.split('').map(x => x + x).join('') + 'ff';
  else if (c.length === 6) c += 'ff';
  if (c.length !== 8 || !/^[0-9a-fA-F]{8}$/.test(c)) return null;
  const r = parseInt(c.slice(0,2), 16) / 255;
  const g = parseInt(c.slice(2,4), 16) / 255;
  const b = parseInt(c.slice(4,6), 16) / 255;
  const a = Math.round((parseInt(c.slice(6,8), 16) / 255) * 100);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return {
    h: Math.round(h * 10) / 10,
    s: Math.round(s * 1000) / 10,
    l: Math.round(l * 1000) / 10,
    a
  };
}

export function hslaToRgb({ h, s, l }) {
  const s1 = s / 100, l1 = l / 100;
  const c = (1 - Math.abs(2 * l1 - 1)) * s1;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l1 - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r,g,b] = [c,x,0];
  else if (h < 120) [r,g,b] = [x,c,0];
  else if (h < 180) [r,g,b] = [0,c,x];
  else if (h < 240) [r,g,b] = [0,x,c];
  else if (h < 300) [r,g,b] = [x,0,c];
  else [r,g,b] = [c,0,x];
  return [r + m, g + m, b + m];
}

export function hslaToHex(hsla, includeAlpha) {
  const [r, g, b] = hslaToRgb(hsla);
  const toHex = n => Math.round(Math.max(0, Math.min(255, n * 255))).toString(16).padStart(2, '0');
  const base = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  if (!includeAlpha || hsla.a >= 100) return base;
  return base + Math.round((hsla.a / 100) * 255).toString(16).padStart(2, '0');
}

export function luminance(rgb) {
  const ch = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2]);
}

export function contrastRatio(colors, fgKey, bgKey) {
  const blend = (fk, bk) => {
    const fg = hslaToRgb(colors[fk]), bg = hslaToRgb(colors[bk]);
    const a = TOKEN_META[fk].alpha ? colors[fk].a / 100 : 1;
    return [fg[0]*a + bg[0]*(1-a), fg[1]*a + bg[1]*(1-a), fg[2]*a + bg[2]*(1-a)];
  };
  const bgRgb = bgKey === 'background' ? hslaToRgb(colors.background) : blend(bgKey, 'background');
  const fgRgb = blend(fgKey, bgKey);
  const l1 = luminance(fgRgb), l2 = luminance(bgRgb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export const WCAG_PAIRS = [
  { label: 'Body / Bg',   fg: 'foreground',        bg: 'background', min: 4.5 },
  { label: 'Body / Card', fg: 'foreground',        bg: 'card',       min: 4.5 },
  { label: 'Btn / Pri',   fg: 'primaryForeground', bg: 'primary',    min: 4.5 },
  { label: 'Code / Card', fg: 'codeForeground',    bg: 'card',       min: 3.0 },
  { label: 'Link / Card', fg: 'link',              bg: 'card',       min: 3.0 },
  { label: 'OK / Card',   fg: 'success',           bg: 'card',       min: 3.0 },
  { label: 'Warn / Card', fg: 'warning',           bg: 'card',       min: 3.0 },
  { label: 'Err / Card',  fg: 'error',             bg: 'card',       min: 3.0 },
  { label: 'Cmt / Card',  fg: 'comment',           bg: 'card',       min: 3.0 }
];
