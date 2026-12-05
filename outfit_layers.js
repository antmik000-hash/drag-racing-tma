/* Многослойная одежда персонажа (векторные пути, без примитивов-заглушек).
   Слои снизу вверх: тень → тело → базовая футболка → низ → обувь → верх → перчатки → причёска → головной убор → очки.
   API: NDOutfit.render(outfit, { crop: 'full'|'bust'|'top'|'bottom'|'shoes'|'head'|'gloves', bg: bool, skin: '#hex' })
        NDOutfit.renderItem(slot, item, baseOutfit) */
(() => {
  'use strict';
  let UID = 0;

  const CROPS = {
    full:   '0 0 120 262',
    bust:   '22 6 76 92',
    top:    '16 54 88 104',
    bottom: '16 124 88 140',
    shoes:  '14 214 92 48',
    head:   '38 6 44 56',
    gloves: '6 116 108 44'
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function shade(hex, k) { // k>0 светлее, k<0 темнее
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return hex || '#333';
    const n = parseInt(m[1], 16);
    const f = c => clamp(Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)), 0, 255);
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
  }
  const stitch = (d, col = '#ffffff', op = 0.28) =>
    `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="0.7" stroke-dasharray="2 1.6" stroke-linecap="round"/>`;
  const fold = (d, op = 0.35) => `<path d="${d}" fill="none" stroke="#000" stroke-opacity="${op}" stroke-width="0.9" stroke-linecap="round"/>`;

  // Левая сторона рисуется как есть, правая зеркалится вокруг x=60.
  const pair = inner => `<g>${inner}</g><g transform="translate(120 0) scale(-1 1)">${inner}</g>`;

  // ---------- ТЕЛО ----------
  function bodyLayer(skin, skinDk) {
    return `
      <path d="M52 50 L52 64 Q60 70 68 64 L68 50 Z" fill="${skinDk}"/>
      <path d="M44 33 Q43 40 46 41 Q47 36 46 31 Z M76 33 Q77 40 74 41 Q73 36 74 31 Z" fill="${skinDk}"/>
      <path d="M46 34 C46 21 52 15 60 15 C68 15 74 21 74 34 C74 45 68 55 60 56 C52 55 46 45 46 34 Z" fill="${skin}"/>
      <path d="M46 36 C47 47 53 55 60 56 C54 52 50 46 49 38 Z" fill="${skinDk}" opacity=".45"/>
      <path d="M51.5 35.5 q3.2 -1.6 6.2 0 M62.3 35.5 q3 -1.6 6.2 0" fill="none" stroke="#2a1d14" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M51 32 q3.5 -2 7 -.3 M62 31.7 q3.5 -1.7 7 .3" fill="none" stroke="#2a1d14" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/>
      <path d="M60 37 q-2.4 6 1.2 7" fill="none" stroke="${skinDk}" stroke-width="1.1" stroke-linecap="round"/>
      <path d="M55 48 q5 2.2 10 0" fill="none" stroke="#7a4a35" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M30 76 Q22 100 24 128 L34 130 Q35 104 42 84 Z" fill="${skin}"/>
      <path d="M90 76 Q98 100 96 128 L86 130 Q85 104 78 84 Z" fill="${skin}"/>
      <path d="M24 126 Q21 140 27 147 Q33 148 35 139 L34 128 Z" fill="${skin}"/>
      <path d="M96 126 Q99 140 93 147 Q87 148 85 139 L86 128 Z" fill="${skin}"/>`;
  }

  function hoodBack(tp) {
    if (!tp || tp.kind !== 'hoodie') return '';
    const dk = shade(tp.col || '#2d3b59', -0.32);
    return `<path d="M40 70 Q34 44 60 40 Q86 44 80 70 Q60 76 40 70 Z" fill="${dk}"/>`;
  }

  // Базовый слой: белая футболка (видна у горловины и из-под короткого верха)
  function baseTee() {
    return `
      <path d="M38 68 Q60 59 82 68 L86 84 L84 138 L36 138 L34 84 Z" fill="#e8ebf2"/>
      <path d="M50 64 Q60 74 70 64 L70 68 Q60 79 50 68 Z" fill="#cfd5e2"/>
      <path d="M38 68 Q60 59 82 68 L86 84 L84 138 L36 138 L34 84 Z" fill="url(#shd)" opacity=".5"/>`;
  }

  // ---------- НИЗ ----------
  function bottomLayer(b) {
    const col = b.col || '#1d2538', sub = b.sub || '#141a29';
    const kind = b.kind || 'cargo';
    const lt = shade(col, 0.12), dk = shade(col, -0.3);
    const baggy = kind === 'denim' || kind === 'cargo';
    const leg = baggy
      ? 'M33 128 L60 128 L60 240 L27 240 Q26 186 33 128 Z'
      : 'M36 128 L60 128 L59 240 L33 240 Q33 186 36 128 Z';
    const belt = `<path d="M33 126 L87 126 L88 138 L32 138 Z" fill="${dk}"/><path d="M52 126 L68 126 L68 133 L52 133 Z" fill="${shade(sub, 0.15)}"/>`;
    let det = '';
    if (kind === 'cargo') {
      det += `<path d="M28 178 L42 176 L43 200 L27 202 Z" fill="${sub}"/>${stitch('M28.8 180 L41.4 178.3 M28.4 197.5 L41.8 196')}
              <path d="M27 232 L60 232 L60 240 L27 240 Z" fill="${dk}"/>${fold('M30 150 Q40 160 36 176 M46 154 Q50 175 52 196', .25)}`;
    } else if (kind === 'denim') {
      det += `<path d="M34 130 Q42 150 40 176 Q36 190 34 230" fill="none" stroke="${lt}" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
              ${stitch('M35 138 L48 138 L50 156', '#e6c27a', .55)}${stitch('M28 232 L60 232', '#e6c27a', .5)}
              ${fold('M32 205 Q42 210 52 206 M31 217 Q42 222 54 218', .3)}`;
    }
    const leftLeg = `<path d="${leg}" fill="${col}"/><path d="${leg}" fill="url(#shd)" opacity=".55"/>${det}
      ${stitch('M60 130 L60 238', '#fff', .18)}`;
    return pair(leftLeg) + belt;
  }

  // ---------- ОБУВЬ ----------
  function shoeLayer(s) {
    const col = s.col || '#e8edf7', sub = s.sub || '#c4ccd9', kind = s.kind || 'af1';
    const chunky = ['b22', 'b30', 'curb', 'geo', 'track'].includes(kind);
    const high = ['geo', 'b30'].includes(kind);
    const soleH = chunky ? 9 : 5;
    const top = high ? 222 : 236;
    const upper = `M32 ${top} L58 ${top} L60 ${250 - soleH + 2} L60 ${252 - soleH} L25 ${252 - soleH} Q24 ${244 - (chunky ? 2 : 0)} 32 ${top} Z`;
    const sole = `M23 ${251 - soleH} L61 ${251 - soleH} L61 252 Q42 256 23 252 Z`;
    let det = '';
    if (kind === 'af1' || kind === 'track') det += `<path d="M30 244 Q42 238 56 246 L56 249 Q42 243 30 248 Z" fill="${sub}"/>`;
    if (kind === 'b22' || kind === 'b30') det += `<path d="M28 241 L52 237 L56 245 L30 248 Z" fill="${sub}" opacity=".9"/>${stitch('M30 243 L53 240', '#000', .3)}`;
    if (kind === 'curb') det += `<path d="M26 238 L40 236 L42 249 L25 249 Z" fill="${sub}" opacity=".85"/>${stitch('M27 242 L40 240', '#000', .3)}`;
    if (kind === 'geo') det += `<path d="M34 226 L56 224 M34 232 L56 230" stroke="${sub}" stroke-width="1.3" fill="none"/><path d="M28 247 L58 244" stroke="${sub}" stroke-width="2.4" fill="none"/>`;
    if (kind === 'rick') det += `<path d="M30 240 L56 240" stroke="${sub}" stroke-width="2" fill="none"/>`;
    const laces = `<path d="M40 ${top + 4} l8 -1 M40 ${top + 8} l8 -1 M40 ${top + 12} l8 -1" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-linecap="round"/>`;
    const left = `<path d="${upper}" fill="${col}"/><path d="${upper}" fill="url(#shd)" opacity=".5"/>${det}${laces}
      <path d="${sole}" fill="${shade(sub, 0.25)}"/><path d="M23 ${251 - soleH + 2.5} L61 ${251 - soleH + 2.5}" stroke="#000" stroke-opacity=".2" stroke-width=".8"/>`;
    return pair(left);
  }

  // ---------- ВЕРХ ----------
  function topLayer(t) {
    const col = t.col || '#2d3b59', sub = t.sub || '#1b2232', kind = t.kind || 'hoodie';
    const lt = shade(col, 0.14), dk = shade(col, -0.32);
    let out = '';
    if (kind === 'hoodie') {
      const torso = 'M33 68 Q60 57 87 68 L95 86 L91 150 L29 150 L25 86 Z';
      const sleeveL = 'M33 70 L24 78 Q16 108 20 140 L34 142 Q35 110 43 86 Z';
      out += pair(`<path d="${sleeveL}" fill="${col}"/><path d="${sleeveL}" fill="url(#shd)" opacity=".55"/>
        <path d="M18 134 L35 136 L35 144 L19 142 Z" fill="${dk}"/>${stitch('M24 80 Q18 108 22 136')}${fold('M26 100 Q30 106 26 116', .3)}`);
      out += `<path d="${torso}" fill="${col}"/><path d="${torso}" fill="url(#shd)" opacity=".5"/>
        <path d="M29 142 L91 142 L91 150 L29 150 Z" fill="${dk}"/>${stitch('M30 145 L90 145', '#fff', .2)}
        <path d="M46 64 Q60 80 74 64 L77 69 Q60 88 43 69 Z" fill="${shade(col, -0.45)}"/>
        <path d="M44 118 L76 118 L83 142 L37 142 Z" fill="${shade(col, -0.12)}"/>${stitch('M45 120 L75 120 L81 140 M39 140 L45 120')}
        <path d="M54 72 Q53 86 54 94 M66 72 Q67 86 66 94" stroke="${sub}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <path d="M53.2 94 l1.6 0 l0 3 l-1.6 0 Z M65.2 94 l1.6 0 l0 3 l-1.6 0 Z" fill="${sub}"/>
        ${fold('M36 100 Q42 110 38 124 M82 98 Q76 112 80 124', .22)}`;
    } else if (kind === 'long') {
      const torso = 'M33 68 Q60 58 87 68 L93 88 L92 160 Q76 170 60 162 Q44 170 28 160 L27 88 Z';
      const sleeveL = 'M33 70 L25 80 Q18 112 22 148 L35 150 Q36 112 43 88 Z';
      out += pair(`<path d="${sleeveL}" fill="${col}"/><path d="${sleeveL}" fill="url(#shd)" opacity=".55"/>${fold('M26 100 Q32 112 27 126 M24 130 Q30 138 25 146', .3)}`);
      out += `<path d="${torso}" fill="${col}"/><path d="${torso}" fill="url(#shd)" opacity=".5"/>
        <path d="M50 64 Q60 75 70 64 L72 68 Q60 80 48 68 Z" fill="${dk}"/>
        ${fold('M34 110 Q46 120 40 140 M86 110 Q74 122 80 142 M44 150 Q60 158 76 150', .28)}${stitch('M28 156 Q44 166 60 158 Q76 166 92 156', '#fff', .2)}`;
    } else if (kind === 'jacket') {
      const torso = 'M35 68 Q60 58 85 68 L91 86 L88 142 L32 142 L29 86 Z';
      const sleeveL = 'M35 70 L25 80 Q18 110 22 142 L35 144 Q36 112 44 88 Z';
      out += pair(`<path d="${sleeveL}" fill="${col}"/><path d="${sleeveL}" fill="url(#shd)" opacity=".55"/>
        <path d="M24 84 Q19 110 22 140 L26 140 Q24 112 28 86 Z" fill="${sub}"/><path d="M20 136 L35 138 L35 144 L21 142 Z" fill="${dk}"/>`);
      out += `<path d="${torso}" fill="${col}"/><path d="${torso}" fill="url(#shd)" opacity=".5"/>
        <path d="M32 134 L88 134 L88 142 L32 142 Z" fill="${dk}"/>
        <path d="M44 66 L60 80 L76 66 L80 72 L60 90 L40 72 Z" fill="${dk}"/><path d="M44 66 L50 62 L60 80 Z M76 66 L70 62 L60 80 Z" fill="${shade(col, -0.18)}"/>
        <path d="M60 80 L60 140" stroke="${sub}" stroke-width="1.6"/><path d="M60 80 L60 140" stroke="#000" stroke-opacity=".5" stroke-width="1" stroke-dasharray="1 1.4"/>
        <path d="M36 98 L56 96 L56 100 L36 102 Z M84 98 L64 96 L64 100 L84 102 Z" fill="${sub}" opacity=".95"/>
        ${stitch('M38 120 L54 120 L54 134 M82 120 L66 120 L66 134')}${fold('M34 104 Q40 116 36 130', .22)}`;
    } else if (kind === 'puffer') {
      const clip = `pf${UID}`;
      const torso = 'M32 68 Q60 56 88 68 L97 88 L93 150 Q60 158 27 150 L23 88 Z';
      let bands = '';
      for (let y = 78; y < 150; y += 12) {
        bands += `<path d="M24 ${y} Q60 ${y + 5} 96 ${y}" fill="none" stroke="${dk}" stroke-opacity=".7" stroke-width="1.3"/>
                  <path d="M26 ${y + 3} Q60 ${y + 8} 94 ${y + 3}" fill="none" stroke="${lt}" stroke-opacity=".28" stroke-width="2"/>`;
      }
      const sleeveL = 'M32 70 L22 80 Q13 112 18 146 L33 148 Q34 112 43 88 Z';
      out += `<defs><clipPath id="${clip}"><path d="${torso}"/><path d="${sleeveL}"/><path d="M88 70 L98 80 Q107 112 102 146 L87 148 Q86 112 77 88 Z"/></clipPath></defs>`;
      out += pair(`<path d="${sleeveL}" fill="${col}"/><path d="${sleeveL}" fill="url(#shd)" opacity=".55"/><path d="M16 140 L33 142 L33 148 L17 146 Z" fill="${dk}"/>`);
      out += `<path d="${torso}" fill="${col}"/><path d="${torso}" fill="url(#shd)" opacity=".5"/>
        <g clip-path="url(#${clip})">${bands}
          <path d="M16 90 Q16 120 20 146 M104 90 Q104 120 100 146" stroke="${dk}" stroke-opacity=".5" stroke-width="1.2" fill="none"/></g>
        <path d="M42 62 Q60 72 78 62 L82 70 Q60 86 38 70 Z" fill="${dk}"/>${stitch('M60 78 L60 148', '#fff', .25)}
        <path d="M30 144 Q60 152 90 144 L92 150 Q60 158 28 150 Z" fill="${shade(sub, -0.1)}"/>`;
    }
    return out;
  }

  // ---------- ПЕРЧАТКИ ----------
  function gloveLayer(g) {
    if (!g || g.kind === 'none' || !g.kind) return '';
    const col = g.col || '#14161d', sub = g.sub || '#555';
    const left = `<path d="M24 128 Q21 140 27 147 Q33 148 35 139 L34 130 Z" fill="${col}"/>
      <path d="M24.5 130 L34 132" stroke="${sub}" stroke-width="1.4"/>
      ${g.kind === 'carbon' ? `<path d="M25 138 L33 138 M26 142 L32 142" stroke="${sub}" stroke-width="1" stroke-linecap="round"/>` : stitch('M27 134 Q30 142 32 144', '#fff', .35)}`;
    return pair(left);
  }

  // ---------- ПРИЧЁСКА / ГОЛОВНЫЕ УБОРЫ / ОЧКИ ----------
  function hairLayer(h) {
    const col = (h && h.col) || '#1a1514', kind = (h && h.kind) || 'short';
    if (kind === 'crop') return `<path d="M46 31 Q46 16 60 14.5 Q74 16 74 31 Q69 23 60 23 Q51 23 46 31 Z" fill="${col}"/>`;
    if (kind === 'wave') return `<path d="M45 36 Q42 14 60 13 Q78 14 75 36 Q73 24 64 22 Q58 29 50 24 Q47 28 45 36 Z" fill="${col}"/><path d="M52 19 Q60 15 68 19" stroke="${shade(col, 0.3)}" stroke-opacity=".5" fill="none" stroke-width="1"/>`;
    return `<path d="M45 34 Q43 14 60 13 Q77 14 75 34 Q72 25 66 24 Q58 20 52 24 Q47 26 45 34 Z" fill="${col}"/>`;
  }
  function headLayer(hd) {
    if (!hd || !hd.kind || hd.kind === 'none') return '';
    const col = hd.col || '#252d40', sub = hd.sub || '#e5a443', dk = shade(col, -0.3);
    if (hd.kind === 'cap') return `<path d="M45 27 Q45 10 60 9 Q75 10 75 27 Z" fill="${col}"/><path d="M45 27 Q45 10 60 9 Q75 10 75 27 Z" fill="url(#shd)" opacity=".5"/>
      <path d="M43 26 Q62 23 84 30 L83 33.5 Q62 29 43 30.5 Z" fill="${dk}"/><path d="M52 15 Q60 12 68 15" stroke="${sub}" stroke-width="1.4" fill="none"/>${stitch('M48 22 Q60 18 72 22')}`;
    if (hd.kind === 'beanie') return `<path d="M45 28 Q44 8 60 7 Q76 8 75 28 Z" fill="${col}"/><path d="M44 24 L76 24 L76 31 L44 31 Z" fill="${sub}"/>
      <path d="M47 24 L47 31 M52 24 L52 31 M57 24 L57 31 M62 24 L62 31 M67 24 L67 31 M72 24 L72 31" stroke="#000" stroke-opacity=".22" stroke-width=".8"/>`;
    if (hd.kind === 'helmet') return `<path d="M43 36 Q42 8 60 7 Q78 8 77 36 L74 42 L46 42 Z" fill="${col}"/><path d="M43 36 Q42 8 60 7 Q78 8 77 36 L74 42 L46 42 Z" fill="url(#shd)" opacity=".5"/>
      <path d="M46 26 Q60 22 74 26 L73 38 Q60 42 47 38 Z" fill="${sub}" opacity=".85"/><path d="M50 27 Q56 25 62 25" stroke="#fff" stroke-opacity=".5" stroke-width="1.2" fill="none"/>`;
    if (hd.kind === 'mask') return `<path d="M47 40 Q60 48 73 40 L72 54 Q60 62 48 54 Z" fill="${col}"/><path d="M47 40 Q60 48 73 40 L72 54 Q60 62 48 54 Z" fill="url(#shd)" opacity=".5"/>${stitch('M48 47 Q60 54 72 47')}`;
    return '';
  }
  function glassesLayer(gl, hd) {
    if (!gl || !gl.kind || gl.kind === 'none' || (hd && hd.kind === 'helmet')) return '';
    const col = gl.col || '#111520';
    if (gl.kind === 'visor') return `<path d="M46 31 Q60 28 74 31 L73 38 Q60 40 47 38 Z" fill="${col}" opacity=".92"/><path d="M50 33 L58 32" stroke="#fff" stroke-opacity=".45" stroke-width="1" stroke-linecap="round"/>`;
    if (gl.kind === 'shield') return `<path d="M45 31 Q60 27 75 31 L74 39 Q60 43 46 39 Z" fill="${col}" opacity=".88"/><path d="M49 33 L60 31.5" stroke="#fff" stroke-opacity=".4" stroke-width="1" stroke-linecap="round"/>`;
    return `<path d="M48 32 L59 32 Q58 39 53 40 Q48 39 48 32 Z M61 32 L72 32 Q72 39 67 40 Q62 39 61 32 Z" fill="${col}" opacity=".9"/><path d="M59 33 Q60 31.5 61 33" stroke="${col}" stroke-width="1.2" fill="none"/>`;
  }

  function render(outfit, opts = {}) {
    const o = outfit || {}, id = ++UID;
    const crop = CROPS[opts.crop] ? opts.crop : 'full';
    const skin = opts.skin || '#d8a684', skinDk = shade(skin, -0.18);
    const tx = opts.texture === false ? '' : ` filter="url(#fab${id})"`;
    const tee = (o.top && o.top.kind === 'long') ? '' : baseTee();
    const bg = opts.bg ? `<rect x="-10" y="-10" width="140" height="290" fill="#101726"/><path d="M-10 262 L130 262 L130 280 L-10 280 Z" fill="#0a0e18"/>` : '';
    // Уникальные id, чтобы несколько SVG на экране не конфликтовали
    let layers = `
      <defs>
        <linearGradient id="shd" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/>
        </linearGradient>
        <filter id="fab${id}" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7" result="n"/>
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 -.16" result="na"/>
          <feComposite in="na" in2="SourceGraphic" operator="in" result="nt"/>
          <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="nt"/></feMerge>
        </filter>
      </defs>
      ${bg}
      <path d="M22 258 Q60 266 98 258 Q60 252 22 258 Z" fill="#000" opacity=".35"/>
      ${hoodBack(o.top)}
      ${bodyLayer(skin, skinDk)}
      ${tee}
      <g${tx}>${bottomLayer(o.bottom || {})}</g>
      ${shoeLayer(o.shoes || {})}
      <g${tx}>${topLayer(o.top || {})}</g>
      ${gloveLayer(o.gloves)}
      ${hairLayer(o.hair)}
      ${headLayer(o.head)}
      ${glassesLayer(o.glasses, o.head)}`;
    layers = layers.replace(/id="shd"/g, `id="shd${id}"`).replace(/url\(#shd\)/g, `url(#shd${id})`);
    // клип для пуховика получает уникальный номер
    layers = layers.replace(/pf\d+/g, `pf${id}`);
    return `<svg viewBox="${CROPS[crop]}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" style="display:block;width:100%;height:100%">${layers}</svg>`;
  }

  // Базовый лук для превью отдельных предметов
  const BASE = {
    top: { kind: 'hoodie', col: '#2d3b59', sub: '#1b2232' },
    bottom: { kind: 'cargo', col: '#1d2538', sub: '#141a29' },
    shoes: { kind: 'af1', col: '#e8edf7', sub: '#c4ccd9' },
    head: { kind: 'none' }, glasses: { kind: 'none' }, gloves: { kind: 'none' },
    hair: { kind: 'short', col: '#1a1514' }
  };
  const SLOT_CROP = { top: 'top', bottom: 'bottom', shoes: 'shoes', head: 'head', glasses: 'head', hair: 'head', gloves: 'gloves' };
  function renderItem(slot, item, base) {
    const o = Object.assign({}, BASE, base || {});
    o[slot] = item || BASE[slot];
    if (slot === 'top' || slot === 'bottom' || slot === 'shoes' || slot === 'gloves') o.top = slot === 'top' ? item : (o.top || BASE.top);
    return render(o, { crop: SLOT_CROP[slot] || 'full', bg: false });
  }

  window.NDOutfit = { render, renderItem, shade };
})();
