/* NDChar2D: детализированный персонаж для 2.5D-комнаты.
   Рисуется в canvas из векторных путей (Path2D) слоями: тело -> базовая футболка -> низ -> обувь -> верх -> перчатки ->
   причёска -> головной убор -> очки. Четыре вида (front/back/left/right), ходьба, позы.
   API: const ch = NDChar2D.create(); ch.setOutfit(outfit); ch.draw({view:'front', phase:0, walking:false, pose:'ps_chill', t:ms});
        ch.canvas -> HTMLCanvasElement (160x290). Земля: y=264, центр по X: 80. */
(() => {
  'use strict';
  const W = 160, H = 290, OX = 20, OY = 12; // координаты фигуры: x 0..120, y 0..262 -> смещение на холст

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function shade(hex, k) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return hex || '#333';
    const n = parseInt(m[1], 16);
    const f = c => clamp(Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)), 0, 255);
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
  }

  // Текстура ткани: тонкий шум, накладывается внутри контура одежды
  let NOISE = null;
  function noisePattern(ctx) {
    if (!NOISE) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), id = g.createImageData(64, 64);
      let s = 1337;
      for (let i = 0; i < id.data.length; i += 4) {
        s = (s * 1664525 + 1013904223) >>> 0;
        const v = (s >>> 24) & 255;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = v > 128 ? 255 : 0;
        id.data[i + 3] = 5 + (v & 7);
      }
      g.putImageData(id, 0, 0); NOISE = c;
    }
    return ctx.createPattern(NOISE, 'repeat');
  }

  function create() {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    let OUT = {};
    let skin = '#d8a684';
    const cache = new Map();
    const P = d => { let p = cache.get(d); if (!p) { p = new Path2D(d); cache.set(d, p); } return p; };

    // ---------- примитивы рисования ----------
    function fillPath(d, col, o = {}) {
      const p = P(d);
      ctx.fillStyle = col; ctx.fill(p);
      if (o.shade !== false) { // боковое затенение
        const g = ctx.createLinearGradient(o.sx0 ?? 20, 0, o.sx1 ?? 100, 0);
        g.addColorStop(0, 'rgba(255,255,255,.14)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.36)');
        ctx.fillStyle = g; ctx.fill(p);
      }
      if (o.tex) { ctx.save(); ctx.clip(p); ctx.fillStyle = noisePattern(ctx); ctx.fillRect(-20, -20, 200, 330); ctx.restore(); }
      if (o.line) { ctx.lineWidth = 0.8; ctx.strokeStyle = o.line; ctx.stroke(p); }
    }
    function stroke(d, col, w = 0.9, dash) {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      if (dash) ctx.setLineDash(dash);
      ctx.stroke(P(d)); ctx.restore();
    }
    const stitch = (d, col = 'rgba(255,255,255,.28)') => stroke(d, col, 0.7, [2, 1.6]);
    const fold = (d, a = 0.32) => stroke(d, `rgba(0,0,0,${a})`, 0.9);
    const at = (x, y, rot, fn) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); fn(); ctx.restore(); };

    // ---------- ОБЩИЕ ДАННЫЕ ПО ОДЕЖДЕ ----------
    const cfg = () => {
      const o = OUT;
      const top = o.top || { kind: 'hoodie', col: '#2d3b59', sub: '#1b2232' };
      const bot = o.bottom || { kind: 'cargo', col: '#1d2538', sub: '#141a29' };
      const sh = o.shoes || { kind: 'af1', col: '#e8edf7', sub: '#c4ccd9' };
      return { top, bot, sh, head: o.head || { kind: 'none' }, gl: o.glasses || { kind: 'none' }, hair: o.hair || { kind: 'short', col: '#1a1514' }, gloves: o.gloves || { kind: 'none' } };
    };

    // ---------- ВИД СПЕРЕДИ / СЗАДИ ----------
    function legFront(c, side, lift, back) { // side: 0 левая (x<60), 1 правая (зеркально)
      ctx.save();
      if (side) { ctx.translate(120, 0); ctx.scale(-1, 1); }
      ctx.translate(0, -lift);
      const b = c.bot, col = b.col || '#1d2538', sub = b.sub || '#141a29', dk = shade(col, -0.3);
      const baggy = b.kind !== 'slim';
      const leg = baggy ? 'M33 128 L60 128 L60 240 L27 240 Q26 186 33 128 Z' : 'M36 128 L60 128 L59 240 L33 240 Q33 186 36 128 Z';
      fillPath(leg, col, { tex: true });
      if (b.kind === 'cargo') {
        fillPath('M28 178 L42 176 L43 200 L27 202 Z', sub, { shade: false });
        stitch('M28.8 180 L41.4 178.3 M28.4 197.5 L41.8 196');
        fillPath('M27 232 L60 232 L60 240 L27 240 Z', dk, { shade: false });
        fold('M30 150 Q40 160 36 176 M46 154 Q50 175 52 196', 0.25);
      } else if (b.kind === 'denim') {
        stroke('M34 130 Q42 150 40 176 Q36 190 34 230', 'rgba(255,255,255,.12)', 5);
        stitch('M35 138 L48 138 L50 156', 'rgba(230,194,122,.6)'); stitch('M28 232 L60 232', 'rgba(230,194,122,.5)');
        fold('M32 205 Q42 210 52 206 M31 217 Q42 222 54 218', 0.3);
      }
      if (back) stitch('M36 140 L52 140 L52 160 L36 160 Z', 'rgba(255,255,255,.2)');
      stitch('M60 130 L60 238', 'rgba(255,255,255,.16)');
      // обувь
      const s = c.sh, scol = s.col || '#e8edf7', ssub = s.sub || '#c4ccd9', kind = s.kind || 'af1';
      const chunky = ['b22', 'b30', 'curb', 'geo', 'track'].includes(kind), high = ['geo', 'b30'].includes(kind);
      const soleH = chunky ? 9 : 5, topY = high ? 222 : 236;
      const upper = `M32 ${topY} L58 ${topY} L60 ${252 - soleH + 2} L60 ${252 - soleH} L25 ${252 - soleH} Q24 ${244 - (chunky ? 2 : 0)} 32 ${topY} Z`;
      fillPath(upper, scol);
      if (kind === 'af1' || kind === 'track') fillPath('M30 244 Q42 238 56 246 L56 249 Q42 243 30 248 Z', ssub, { shade: false });
      if (kind === 'b22' || kind === 'b30') { fillPath(`M28 241 L52 237 L56 245 L30 248 Z`, ssub, { shade: false }); }
      if (kind === 'curb') fillPath('M26 238 L40 236 L42 249 L25 249 Z', ssub, { shade: false });
      if (kind === 'geo') { stroke('M34 226 L56 224 M34 232 L56 230', ssub, 1.3); }
      if (!back) stroke(`M40 ${topY + 4} l8 -1 M40 ${topY + 8} l8 -1 M40 ${topY + 12} l8 -1`, 'rgba(255,255,255,.7)', 1.2);
      fillPath(`M23 ${251 - soleH} L61 ${251 - soleH} L61 252 Q42 256 23 252 Z`, shade(ssub, 0.25), { shade: false });
      ctx.restore();
    }

    function armFront(c, side, ang, back) {
      const t = c.top, col = t.col || '#2d3b59', sub = t.sub || '#1b2232', dk = shade(col, -0.32), kind = t.kind;
      ctx.save();
      if (side) { ctx.translate(120, 0); ctx.scale(-1, 1); }
      at(36, 74, ang, () => {
        ctx.translate(-36, -74);
        // кисть
        const gl = c.gloves;
        const hand = 'M24 126 Q21 140 27 147 Q33 148 35 139 L34 128 Z';
        fillPath(hand, gl.kind && gl.kind !== 'none' ? (gl.col || '#14161d') : skin, { shade: false });
        if (gl.kind === 'carbon') stroke('M25 138 L33 138 M26 142 L32 142', gl.sub || '#666', 1);
        if (kind === 'puffer') {
          fillPath('M32 70 L22 80 Q13 112 18 146 L33 148 Q34 112 43 88 Z', col, { tex: true });
          fillPath('M16 140 L33 142 L33 148 L17 146 Z', dk, { shade: false });
          for (let y = 90; y < 146; y += 13) stroke(`M${20 - (y - 90) * 0.05} ${y} L36 ${y + 2}`, 'rgba(0,0,0,.35)', 1.1);
        } else if (kind === 'long') {
          fillPath('M33 70 L25 80 Q18 112 22 148 L35 150 Q36 112 43 88 Z', col, { tex: true }); fold('M26 100 Q32 112 27 126', 0.3);
        } else if (kind === 'jacket') {
          fillPath('M35 70 L25 80 Q18 110 22 142 L35 144 Q36 112 44 88 Z', col, { tex: true });
          fillPath('M24 84 Q19 110 22 140 L26 140 Q24 112 28 86 Z', sub, { shade: false });
          fillPath('M20 136 L35 138 L35 144 L21 142 Z', dk, { shade: false });
        } else { // hoodie
          fillPath('M33 70 L24 78 Q16 108 20 140 L34 142 Q35 110 43 86 Z', col, { tex: true });
          fillPath('M18 134 L35 136 L35 144 L19 142 Z', dk, { shade: false });
          stitch('M24 80 Q18 108 22 136'); fold('M26 100 Q30 106 26 116', 0.3);
        }
      });
      ctx.restore();
    }

    function torsoFront(c, back) {
      const t = c.top, col = t.col || '#2d3b59', sub = t.sub || '#1b2232', dk = shade(col, -0.32), lt = shade(col, 0.14), kind = t.kind;
      if (kind !== 'long') { // базовая футболка видна у горловины
        fillPath('M38 68 Q60 59 82 68 L86 84 L84 138 L36 138 L34 84 Z', '#e8ebf2');
      }
      if (kind === 'hoodie') {
        const torso = 'M33 68 Q60 57 87 68 L95 86 L91 150 L29 150 L25 86 Z';
        fillPath(torso, col, { tex: true });
        fillPath('M29 142 L91 142 L91 150 L29 150 Z', dk, { shade: false }); stitch('M30 145 L90 145');
        if (!back) {
          fillPath('M46 64 Q60 80 74 64 L77 69 Q60 88 43 69 Z', shade(col, -0.45), { shade: false });
          fillPath('M44 118 L76 118 L83 142 L37 142 Z', shade(col, -0.12), { shade: false });
          stitch('M45 120 L75 120 L81 140 M39 140 L45 120');
          stroke('M54 72 Q53 86 54 94 M66 72 Q67 86 66 94', sub, 1.3);
        } else {
          fillPath('M40 66 Q60 58 80 66 L82 92 Q60 100 38 92 Z', shade(col, -0.2), { shade: false }); // капюшон сзади
          stitch('M60 92 L60 148');
        }
        fold('M36 100 Q42 110 38 124 M82 98 Q76 112 80 124', 0.22);
      } else if (kind === 'long') {
        const torso = 'M33 68 Q60 58 87 68 L93 88 L92 160 Q76 170 60 162 Q44 170 28 160 L27 88 Z';
        fillPath(torso, col, { tex: true });
        if (!back) fillPath('M50 64 Q60 75 70 64 L72 68 Q60 80 48 68 Z', dk, { shade: false });
        fold('M34 110 Q46 120 40 140 M86 110 Q74 122 80 142 M44 150 Q60 158 76 150', 0.28);
        stitch('M28 156 Q44 166 60 158 Q76 166 92 156', 'rgba(255,255,255,.2)');
      } else if (kind === 'jacket') {
        const torso = 'M35 68 Q60 58 85 68 L91 86 L88 142 L32 142 L29 86 Z';
        fillPath(torso, col, { tex: true });
        fillPath('M32 134 L88 134 L88 142 L32 142 Z', dk, { shade: false });
        if (!back) {
          fillPath('M44 66 L60 80 L76 66 L80 72 L60 90 L40 72 Z', dk, { shade: false });
          stroke('M60 80 L60 140', sub, 1.8); stroke('M60 80 L60 140', 'rgba(0,0,0,.5)', 1, [1, 1.4]);
          fillPath('M36 98 L56 96 L56 100 L36 102 Z M84 98 L64 96 L64 100 L84 102 Z', sub, { shade: false });
          stitch('M38 120 L54 120 L54 134 M82 120 L66 120 L66 134');
        } else {
          fillPath('M44 64 Q60 60 76 64 L78 72 Q60 80 42 72 Z', dk, { shade: false });
          fillPath('M36 90 L84 90 L84 96 L36 96 Z', sub, { shade: false });
        }
      } else if (kind === 'puffer') {
        const torso = 'M32 68 Q60 56 88 68 L97 88 L93 150 Q60 158 27 150 L23 88 Z';
        fillPath(torso, col, { tex: true });
        ctx.save(); ctx.clip(P(torso));
        for (let y = 78; y < 152; y += 12) {
          stroke(`M24 ${y} Q60 ${y + 5} 96 ${y}`, 'rgba(0,0,0,.4)', 1.3);
          stroke(`M26 ${y + 3} Q60 ${y + 8} 94 ${y + 3}`, 'rgba(255,255,255,.18)', 2);
        }
        ctx.restore();
        fillPath('M42 62 Q60 72 78 62 L82 70 Q60 86 38 70 Z', dk, { shade: false });
        if (!back) stitch('M60 78 L60 148', 'rgba(255,255,255,.25)');
        fillPath('M30 144 Q60 152 90 144 L92 150 Q60 158 28 150 Z', shade(sub, -0.1), { shade: false });
      }
    }

    function bodyFront(back) {
      fillPath('M52 50 L52 64 Q60 70 68 64 L68 50 Z', shade(skin, -0.18), { shade: false });
      // уши
      fillPath('M44 33 Q43 40 46 41 Q47 36 46 31 Z M76 33 Q77 40 74 41 Q73 36 74 31 Z', shade(skin, -0.12), { shade: false });
      fillPath('M46 34 C46 21 52 15 60 15 C68 15 74 21 74 34 C74 45 68 55 60 56 C52 55 46 45 46 34 Z', skin, { shade: false });
      if (!back) {
        fillPath('M46 36 C47 47 53 55 60 56 C54 52 50 46 49 38 Z', shade(skin, -0.18), { shade: false });
        stroke('M51.5 35.5 q3.2 -1.6 6.2 0 M62.3 35.5 q3 -1.6 6.2 0', '#2a1d14', 1.5);
        stroke('M51 32 q3.5 -2 7 -.3 M62 31.7 q3.5 -1.7 7 .3', 'rgba(42,29,20,.7)', 1);
        stroke('M60 37 q-2.4 6 1.2 7', shade(skin, -0.2), 1.1); stroke('M55 48 q5 2.2 10 0', '#7a4a35', 1.2);
      }
    }

    function hairFront(c, back) {
      const h = c.hair, col = h.col || '#1a1514', k = h.kind || 'short';
      if (c.head.kind === 'cap' || c.head.kind === 'beanie' || c.head.kind === 'helmet') {
        if (back) fillPath('M45 38 Q44 22 60 20 Q76 22 75 38 Q70 46 60 48 Q50 46 45 38 Z', col, { shade: false });
        return;
      }
      if (back) { fillPath('M45 38 Q42 13 60 12 Q78 13 75 38 Q73 50 66 53 Q60 55 54 53 Q47 50 45 38 Z', col, { shade: false }); return; }
      if (k === 'crop') fillPath('M46 31 Q46 16 60 14.5 Q74 16 74 31 Q69 23 60 23 Q51 23 46 31 Z', col, { shade: false });
      else if (k === 'wave') fillPath('M45 36 Q42 14 60 13 Q78 14 75 36 Q73 24 64 22 Q58 29 50 24 Q47 28 45 36 Z', col, { shade: false });
      else fillPath('M45 34 Q43 14 60 13 Q77 14 75 34 Q72 25 66 24 Q58 20 52 24 Q47 26 45 34 Z', col, { shade: false });
    }

    function headgearFront(c, back) {
      const hd = c.head; if (!hd || hd.kind === 'none') return;
      const col = hd.col || '#252d40', sub = hd.sub || '#e5a443', dk = shade(col, -0.3);
      if (hd.kind === 'cap') {
        fillPath('M45 27 Q45 10 60 9 Q75 10 75 27 Z', col, { tex: true });
        if (!back) { fillPath('M43 26 Q62 23 84 30 L83 33.5 Q62 29 43 30.5 Z', dk, { shade: false }); stroke('M52 15 Q60 12 68 15', sub, 1.4); stitch('M48 22 Q60 18 72 22'); }
        else fillPath('M50 24 L70 24 L70 28 L50 28 Z', sub, { shade: false });
      } else if (hd.kind === 'beanie') {
        fillPath('M45 28 Q44 8 60 7 Q76 8 75 28 Z', col, { tex: true });
        fillPath('M44 24 L76 24 L76 31 L44 31 Z', sub, { shade: false });
        stroke('M47 24 L47 31 M52 24 L52 31 M57 24 L57 31 M62 24 L62 31 M67 24 L67 31 M72 24 L72 31', 'rgba(0,0,0,.22)', 0.8);
      } else if (hd.kind === 'helmet') {
        fillPath('M43 36 Q42 8 60 7 Q78 8 77 36 L74 42 L46 42 Z', col);
        if (!back) { fillPath('M46 26 Q60 22 74 26 L73 38 Q60 42 47 38 Z', sub, { shade: false }); stroke('M50 27 Q56 25 62 25', 'rgba(255,255,255,.5)', 1.2); }
      } else if (hd.kind === 'mask' && !back) {
        fillPath('M47 40 Q60 48 73 40 L72 54 Q60 62 48 54 Z', col); stitch('M48 47 Q60 54 72 47');
      }
    }

    function glassesFront(c) {
      const gl = c.gl; if (!gl || gl.kind === 'none' || c.head.kind === 'helmet') return;
      const col = gl.col || '#111520';
      ctx.save(); ctx.globalAlpha = 0.9;
      if (gl.kind === 'visor') fillPath('M46 31 Q60 28 74 31 L73 38 Q60 40 47 38 Z', col, { shade: false });
      else if (gl.kind === 'shield') fillPath('M45 31 Q60 27 75 31 L74 39 Q60 43 46 39 Z', col, { shade: false });
      else fillPath('M48 32 L59 32 Q58 39 53 40 Q48 39 48 32 Z M61 32 L72 32 Q72 39 67 40 Q62 39 61 32 Z', col, { shade: false });
      ctx.restore();
    }

    function drawFrontBack(back, st) {
      const c = cfg();
      const sw = st.walking ? Math.sin(st.phase) : 0;
      const bob = st.walking ? Math.abs(Math.cos(st.phase)) * 2.2 : Math.sin(st.t * 0.0025) * 0.9;
      ctx.save(); ctx.translate(0, -bob);
      // тело/голова сначала (сзади капюшон)
      if (c.top.kind === 'hoodie') fillPath('M40 70 Q34 44 60 40 Q86 44 80 70 Q60 76 40 70 Z', shade(c.top.col || '#2d3b59', -0.32), { shade: false });
      armFront(c, 0, st.walking ? -sw * 0.28 : 0.03, back); armFront(c, 1, st.walking ? sw * 0.28 : -0.03, back);
      bodyFront(back);
      // ноги и низ
      const lift = k => st.walking ? Math.max(0, k) * 8 : 0;
      legFront(c, 0, lift(sw), back); legFront(c, 1, lift(-sw), back);
      // пояс
      const dk = shade(c.bot.col || '#1d2538', -0.3);
      fillPath('M33 126 L87 126 L88 138 L32 138 Z', dk, { shade: false });
      if (!back) fillPath('M52 126 L68 126 L68 133 L52 133 Z', shade(c.bot.sub || '#141a29', 0.15), { shade: false });
      torsoFront(c, back);
      // руки поверх торса (ближние к камере)
      hairFront(c, back); headgearFront(c, back); if (!back) glassesFront(c);
      ctx.restore();
    }

    // ---------- ВИД СБОКУ (смотрит вправо) ----------
    function drawSide(st) {
      const c = cfg();
      const walk = st.walking, sw = walk ? Math.sin(st.phase) : 0;
      const bob = walk ? Math.abs(Math.cos(st.phase)) * 2.2 : Math.sin(st.t * 0.0025) * 0.9;
      const t = c.top, tcol = t.col || '#2d3b59', tsub = t.sub || '#1b2232', tdk = shade(tcol, -0.32), tk = t.kind;
      const bcol = c.bot.col || '#1d2538', bsub = c.bot.sub || '#141a29', bk = c.bot.kind;
      const shc = c.sh.col || '#e8edf7', shs = c.sh.sub || '#c4ccd9', shk = c.sh.kind || 'af1';
      const chunky = ['b22', 'b30', 'curb', 'geo', 'track'].includes(shk), soleH = chunky ? 9 : 5;
      const wide = bk !== 'slim' ? 13 : 10;

      const leg = (ang, far) => at(60, 130, ang, () => {
        ctx.translate(-60, -130);
        ctx.save(); if (far) ctx.globalAlpha = 1;
        const col = far ? shade(bcol, -0.22) : bcol;
        fillPath(`M${60 - wide} 128 L${60 + wide} 128 L${60 + wide + 1} 190 L${60 + wide} 240 L${60 - wide} 240 L${60 - wide - 1} 190 Z`, col, { tex: true, sx0: 40, sx1: 80 });
        if (bk === 'cargo' && !far) { fillPath(`M${60 - 4} 176 L${60 + 5} 176 L${60 + 5} 200 L${60 - 4} 200 Z`, bsub, { shade: false }); stitch(`M${60 - 3} 178 L${60 + 4} 178`); }
        fillPath(`M${60 - wide} 232 L${60 + wide} 232 L${60 + wide} 240 L${60 - wide} 240 Z`, shade(bcol, -0.25), { shade: false });
        // кроссовок в профиль
        const sc = far ? shade(shc, -0.2) : shc;
        fillPath(`M${60 - 12} 236 L${60 + 8} 236 L${60 + 12} 242 Q${60 + 26} 244 ${60 + 29} 250 L${60 + 29} ${253 - soleH + 4} L${60 - 14} ${253 - soleH + 4} Q${60 - 16} 244 ${60 - 12} 236 Z`, sc, { sx0: 40, sx1: 90 });
        if (shk === 'af1' || shk === 'track') fillPath(`M${60 - 8} 246 Q${60 + 8} 240 ${60 + 24} 247 L${60 + 24} 250 Q${60 + 8} 245 ${60 - 8} 250 Z`, shs, { shade: false });
        if (shk === 'b22' || shk === 'b30' || shk === 'curb') fillPath(`M${60 - 4} 241 L${60 + 14} 239 L${60 + 18} 247 L${60 - 4} 249 Z`, shs, { shade: false });
        fillPath(`M${60 - 15} ${253 - soleH + 3} L${60 + 30} ${253 - soleH + 3} L${60 + 30} 254 Q${60 + 8} 258 ${60 - 15} 254 Z`, shade(shs, 0.25), { shade: false });
        ctx.restore();
      });

      const arm = (ang, far) => at(60, 74, ang, () => {
        ctx.translate(-60, -74);
        const col = far ? shade(tcol, -0.22) : tcol;
        const gl = c.gloves;
        const handCol = gl.kind && gl.kind !== 'none' ? (gl.col || '#14161d') : (far ? shade(skin, -0.12) : skin);
        const sleeve = tk === 'puffer' ? 11 : (tk === 'jacket' ? 8 : 9.5);
        fillPath(`M${60 - sleeve} 68 Q60 62 ${60 + sleeve} 68 L${60 + sleeve + 1.5} 120 L${60 + sleeve + 1} 144 L${60 - sleeve - 1} 144 L${60 - sleeve - 1.5} 120 Z`, col, { tex: true, sx0: 45, sx1: 75 });
        fillPath(`M${60 - sleeve - 1.5} 136 L${60 + sleeve + 1.5} 136 L${60 + sleeve + 1.5} 146 L${60 - sleeve - 1.5} 146 Z`, tdk, { shade: false });
        if (tk === 'puffer') for (let y = 84; y < 140; y += 12) stroke(`M${60 - sleeve} ${y} L${60 + sleeve} ${y}`, 'rgba(0,0,0,.35)', 1.1);
        if (tk === 'jacket' && !far) fillPath(`M${60 - 2} 70 L${60 + 2} 70 L${60 + 2} 136 L${60 - 2} 136 Z`, tsub, { shade: false });
        fillPath(`M${60 - 7} 146 Q${60 - 8} 158 ${60 - 2} 162 Q${60 + 5} 162 ${60 + 7} 154 L${60 + 8} 146 Z`, handCol, { shade: false });
      });

      ctx.save(); ctx.translate(0, -bob);
      // дальние конечности
      const swing = walk ? sw * 0.42 : 0;
      leg(-swing, true);
      const pose = st.pose || 'ps_chill';
      let aN = walk ? -sw * 0.5 : -0.05, aF = walk ? sw * 0.5 : 0.02;
      if (!walk) { if (pose === 'ps_keys') aN = -0.9; else if (pose === 'ps_ready') { aN = -0.45; aF = -0.3; } }
      arm(aF, true);
      // капюшон/воротник сзади шеи
      if (tk === 'hoodie') fillPath('M43 66 Q36 48 48 42 L60 48 L60 70 Z', tdk, { shade: false });
      // шея и голова (профиль)
      fillPath('M54 50 L54 64 L66 64 L66 50 Z', shade(skin, -0.18), { shade: false });
      fillPath('M45 32 C45 20 52 14 60 14 C69 14 75 20 75 30 C75 33 76 35 78 38 L75.5 39.5 C75.5 41 75 43 73.5 44 C72.5 51 66 56 59 56 C51 55 45 46 45 32 Z', skin, { shade: false });
      fillPath('M52 31 Q48 33 50 40 Q55 41 57 36 Z', shade(skin, -0.12), { shade: false });
      stroke('M66 33 q2.6 -1 4.4 .6', '#2a1d14', 1.5); stroke('M65 30.2 q3 -2 6.5 0', 'rgba(42,29,20,.7)', 1);
      stroke('M69.5 47 q2 .9 4.2 0', '#7a4a35', 1.2);
      // низ
      leg(swing, false);
      fillPath(`M${60 - wide - 1} 126 L${60 + wide + 1} 126 L${60 + wide + 2} 138 L${60 - wide - 2} 138 Z`, shade(bcol, -0.3), { shade: false });
      // торс (профиль)
      const tors = {
        hoodie: 'M42 68 Q60 60 78 68 L80 88 L78 150 L42 150 L40 88 Z',
        long: 'M43 68 Q60 60 77 68 L79 90 L78 162 Q60 170 41 162 L40 90 Z',
        jacket: 'M44 68 Q60 60 76 68 L77 88 L76 142 L44 142 L43 88 Z',
        puffer: 'M41 68 Q60 58 79 68 L82 90 L80 152 Q60 158 40 152 L38 90 Z'
      }[tk] || 'M42 68 Q60 60 78 68 L80 88 L78 150 L42 150 L40 88 Z';
      fillPath(tors, tcol, { tex: true, sx0: 38, sx1: 82 });
      if (tk === 'hoodie') { fillPath('M40 142 L80 142 L80 150 L40 150 Z', tdk, { shade: false }); stitch('M41 145 L79 145'); fillPath('M46 62 Q52 56 62 56 L70 66 Q58 72 46 66 Z', tdk, { shade: false }); }
      if (tk === 'puffer') { ctx.save(); ctx.clip(P(tors)); for (let y = 78; y < 154; y += 12) { stroke(`M36 ${y} Q60 ${y + 5} 84 ${y}`, 'rgba(0,0,0,.4)', 1.3); stroke(`M38 ${y + 3} Q60 ${y + 8} 82 ${y + 3}`, 'rgba(255,255,255,.18)', 2); } ctx.restore(); fillPath('M44 62 Q60 70 76 62 L78 70 Q60 80 42 70 Z', tdk, { shade: false }); }
      if (tk === 'jacket') { fillPath('M46 64 L60 76 L74 64 L77 70 L60 82 Z', tdk, { shade: false }); fillPath('M43 134 L77 134 L77 142 L43 142 Z', tdk, { shade: false }); stroke('M75.5 80 L75.5 140', tsub, 1.6); }
      if (tk === 'long') { fold('M44 120 Q54 130 48 148 M70 120 Q64 134 68 150', 0.25); }
      // ближняя рука
      arm(aN, false);
      // причёска, головной убор, очки
      const hair = c.hair, hcol = hair.col || '#1a1514', hk = c.head.kind;
      if (hk === 'none' || hk === 'mask') {
        if (hair.kind === 'crop') fillPath('M46 36 Q43 14 60 13 Q74 13 76 27 Q69 21 61 24 Q55 27 53 36 Z', hcol, { shade: false });
        else if (hair.kind === 'wave') fillPath('M44 42 Q40 12 60 12 Q76 13 77 29 Q68 20 60 26 Q54 30 54 40 Q50 48 46 50 Z', hcol, { shade: false });
        else fillPath('M45 40 Q42 13 60 12 Q75 12 76 27 Q69 20 61 24 Q55 28 53 38 Q50 44 47 46 Z', hcol, { shade: false });
      } else fillPath('M45 38 Q44 22 56 20 L56 40 Z', hcol, { shade: false });
      const hc = c.head.col || '#252d40', hs = c.head.sub || '#e5a443';
      if (hk === 'cap') { fillPath('M44 27 Q45 10 61 9 Q76 10 77 26 Z', hc, { tex: true, sx0: 40, sx1: 80 }); fillPath('M72 25 Q86 24 91 30 L89 32.5 Q80 30 72 30 Z', shade(hc, -0.3), { shade: false }); stroke('M56 13 Q64 11 72 14', hs, 1.4); }
      else if (hk === 'beanie') { fillPath('M44 28 Q43 8 60 7 Q78 8 77 28 Z', hc, { tex: true }); fillPath('M43 24 L78 24 L78 31 L43 31 Z', hs, { shade: false }); }
      else if (hk === 'helmet') { fillPath('M42 38 Q41 8 60 7 Q80 8 79 34 L76 44 L46 44 Z', hc); fillPath('M62 24 Q74 22 79 28 L78 38 Q68 40 62 38 Z', hs, { shade: false }); }
      else if (hk === 'mask') { fillPath('M54 40 Q66 46 76 41 L74 54 Q64 60 54 54 Z', hc); }
      const gl = c.gl;
      if (gl.kind && gl.kind !== 'none' && hk !== 'helmet') {
        fillPath('M62 31 L73 31 Q73 38 68 39 Q63 38 62 31 Z', gl.col || '#111520', { shade: false });
        stroke('M62 32 L52 33', gl.col || '#111520', 1.2);
      }
      ctx.restore();
    }

    // ---------- ПУБЛИЧНЫЙ ИНТЕРФЕЙС ----------
    function draw(st = {}) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // контактная тень рисуется сценой, здесь только фигура
      ctx.save(); ctx.translate(OX, OY);
      const v = st.view || 'front';
      if (v === 'front') drawFrontBack(false, st);
      else if (v === 'back') drawFrontBack(true, st);
      else if (v === 'right') drawSide(st);
      else { ctx.translate(120, 0); ctx.scale(-1, 1); drawSide(st); }
      ctx.restore();
    }
    function setOutfit(o) { OUT = o || {}; skin = (OUT.skin) || '#d8a684'; }
    return { canvas, draw, setOutfit, W, H };
  }

  window.NDChar2D = { create, W, H, OX, OY, shade };
})();
