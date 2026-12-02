(() => {
  'use strict';

  const CATS = [
    ['logo', 'ЛОГО'],
    ['racing', 'ГОНКИ'],
    ['jdm', 'JDM'],
    ['flame', 'ГРАФИКА']
  ];

  const ITEMS = [
    { id: 'st_apex',   cat: 'logo',   name: 'APEX',      pr: 600,  col: '#e8ecf4' },
    { id: 'st_turbo',  cat: 'logo',   name: 'TURBO',     pr: 800,  col: '#d99a38' },
    { id: 'st_nitro',  cat: 'logo',   name: 'N2O PRO',   pr: 900,  col: '#4692cc' },
    { id: 'st_night',  cat: 'logo',   name: 'NIGHT',     pr: 750,  col: '#b83242' },
    { id: 'st_num01',  cat: 'racing', name: 'НОМЕР 01',  pr: 500,  col: '#e8ecf4' },
    { id: 'st_num77',  cat: 'racing', name: 'НОМЕР 77',  pr: 700,  col: '#d99a38' },
    { id: 'st_stripe', cat: 'racing', name: 'ПОЛОСЫ',    pr: 850,  col: '#b83242' },
    { id: 'st_check',  cat: 'racing', name: 'ШАШКИ',     pr: 950,  col: '#e8ecf4' },
    { id: 'st_kanji',  cat: 'jdm',    name: 'ДРИФТ JP',  pr: 1100, col: '#e8ecf4' },
    { id: 'st_sun',    cat: 'jdm',    name: 'СОЛНЦЕ',    pr: 1200, col: '#b83242' },
    { id: 'st_sakura', cat: 'jdm',    name: 'САКУРА',    pr: 1150, col: '#d973b8' },
    { id: 'st_touge',  cat: 'jdm',    name: 'TOUGE',     pr: 950,  col: '#d99a38' },
    { id: 'st_flame',  cat: 'flame',  name: 'ПЛАМЯ',     pr: 1300, col: '#d96b2b' },
    { id: 'st_bolt',   cat: 'flame',  name: 'МОЛНИЯ',    pr: 1100, col: '#d99a38' },
    { id: 'st_claw',   cat: 'flame',  name: 'КОГТИ',     pr: 1400, col: '#b83242' },
    { id: 'st_star',   cat: 'flame',  name: 'ЗВЕЗДА',    pr: 900,  col: '#e8ecf4' }
  ];

  const BY_ID = {};
  ITEMS.forEach(it => { BY_ID[it.id] = it; });

  function drawVector(ctx, id, col, sz) {
    ctx.save();
    ctx.fillStyle = col || '#e8ecf4';
    ctx.strokeStyle = col || '#e8ecf4';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (id === 'st_apex' || id === 'st_turbo' || id === 'st_nitro' || id === 'st_night' || id === 'st_touge') {
      const txt = { st_apex: 'APEX', st_turbo: 'TURBO', st_nitro: 'N2O', st_night: 'NIGHT', st_touge: 'TOUGE' }[id];
      ctx.font = `italic 800 ${Math.round(sz * 0.42)}px "Inter",sans-serif`;
      ctx.fillText(txt, 0, 0);
      ctx.fillRect(-sz * 0.46, sz * 0.24, sz * 0.92, Math.max(2, sz * 0.06));
    } else if (id === 'st_num01' || id === 'st_num77') {
      ctx.lineWidth = Math.max(2, sz * 0.07);
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.42, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `800 ${Math.round(sz * 0.42)}px "JetBrains Mono",monospace`;
      ctx.fillText(id === 'st_num01' ? '01' : '77', 0, sz * 0.03);
    } else if (id === 'st_stripe') {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.55, sz * 0.16); ctx.lineTo(sz * 0.55, -sz * 0.26);
      ctx.lineTo(sz * 0.55, -sz * 0.08); ctx.lineTo(-sz * 0.55, sz * 0.34);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha *= 0.6;
      ctx.beginPath();
      ctx.moveTo(-sz * 0.55, -sz * 0.05); ctx.lineTo(sz * 0.55, -sz * 0.44);
      ctx.lineTo(sz * 0.55, -sz * 0.34); ctx.lineTo(-sz * 0.55, sz * 0.05);
      ctx.closePath(); ctx.fill();
    } else if (id === 'st_check') {
      const s = sz * 0.16;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          if ((r + c) & 1) ctx.fillRect((c - 3) * s, (r - 1.5) * s, s, s);
        }
      }
    } else if (id === 'st_kanji') {
      ctx.font = `800 ${Math.round(sz * 0.58)}px sans-serif`;
      ctx.fillText('速', 0, 2);
    } else if (id === 'st_sun') {
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.22, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * sz * 0.24, Math.sin(a) * sz * 0.24);
        ctx.lineTo(Math.cos(a - 0.14) * sz * 0.48, Math.sin(a - 0.14) * sz * 0.48);
        ctx.lineTo(Math.cos(a + 0.14) * sz * 0.48, Math.sin(a + 0.14) * sz * 0.48);
        ctx.closePath(); ctx.fill();
      }
    } else if (id === 'st_sakura') {
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 2 / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * sz * 0.22, Math.sin(a) * sz * 0.22, sz * 0.18, sz * 0.11, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'st_flame') {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.5, sz * 0.12);
      ctx.quadraticCurveTo(-sz * 0.1, -sz * 0.35, sz * 0.5, -sz * 0.05);
      ctx.quadraticCurveTo(sz * 0.05, 0, sz * 0.35, sz * 0.26);
      ctx.quadraticCurveTo(-sz * 0.1, sz * 0.08, -sz * 0.5, sz * 0.28);
      ctx.closePath(); ctx.fill();
    } else if (id === 'st_bolt') {
      ctx.beginPath();
      ctx.moveTo(sz * 0.12, -sz * 0.46); ctx.lineTo(-sz * 0.26, sz * 0.04);
      ctx.lineTo(sz * 0.02, sz * 0.04); ctx.lineTo(-sz * 0.12, sz * 0.46);
      ctx.lineTo(sz * 0.28, -sz * 0.06); ctx.lineTo(0, -sz * 0.06);
      ctx.closePath(); ctx.fill();
    } else if (id === 'st_claw') {
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(-sz * 0.38 + k * sz * 0.16, -sz * 0.36);
        ctx.quadraticCurveTo(k * sz * 0.18, 0, sz * 0.26 + k * sz * 0.14, sz * 0.38);
        ctx.lineTo(sz * 0.18 + k * sz * 0.14, sz * 0.38);
        ctx.quadraticCurveTo(-sz * 0.04 + k * sz * 0.18, 0, -sz * 0.44 + k * sz * 0.16, -sz * 0.36);
        ctx.closePath(); ctx.fill();
      }
    } else {
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a1 = -Math.PI / 2 + k * Math.PI * 2 / 5, a2 = a1 + Math.PI / 5;
        ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a1) * sz * 0.45, Math.sin(a1) * sz * 0.45);
        ctx.lineTo(Math.cos(a2) * sz * 0.2, Math.sin(a2) * sz * 0.2);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  const PREV = {};
  function previewDataUrl(id) {
    if (PREV[id]) return PREV[id];
    const it = BY_ID[id] || ITEMS[0];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.translate(32, 32);
    drawVector(x, it.id, it.col, 50);
    try { PREV[id] = c.toDataURL('image/png'); } catch { PREV[id] = ''; }
    return PREV[id];
  }

  function renderLayers(ctx, M, stickers) {
    if (!Array.isArray(stickers) || !stickers.length || !M) return;
    stickers.forEach(ly => {
      const px = M.minX + (ly.x ?? 0.5) * M.bw;
      const py = M.minY + (ly.y ?? 0.55) * M.bh;
      const sz = M.bh * 0.42 * (ly.sc || 1);
      ctx.save();
      ctx.globalAlpha = ly.op ?? 0.95;
      ctx.translate(px, py);
      ctx.rotate(((ly.rot || 0) * Math.PI) / 180);
      ctx.scale(ly.fx ? -1 : 1, ly.fy ? -1 : 1);
      drawVector(ctx, ly.id, ly.col || '#e8ecf4', sz);
      ctx.restore();
    });
  }

  window.NDStickers = { CATS, ITEMS, BY_ID, previewDataUrl, renderLayers };
})();
