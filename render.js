(() => {
  'use strict';

  const ND = window.ND;
  const DATA = window.NDData;

  if (!ND || !DATA) {
    const errBox = document.createElement('div');
    errBox.style.cssText = 'position:fixed;inset:12px;top:64px;z-index:9999;background:#1a0d12;border:2px solid #c94552;border-radius:10px;padding:12px;color:#fff;font:600 12px/1.4 monospace;height:fit-content';
    errBox.textContent = !DATA ? 'ОШИБКА: data.js не загружен.' : 'ОШИБКА: game.js не запустился.';
    document.body.appendChild(errBox);
    return;
  }

  const {
    $, cv, m, hs, hsl, fmt$, S, save, st, stats, lvl, RT, say, ui,
    getTimeOfDay, wearTires, tireCost, startRace, streetBasePrize,
    clanCashMult, enterGarage, start
  } = ND;
  const { COL, CARS, DIST, GARAGE_THEMES = [], trackElevation, trackGripAt } = DATA;

  let lowQuality = !!S.set?.lowQ;
  const getMaxDpr = () => (lowQuality ? 1.0 : 1.5);

  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ===== НАРЕЗКА 15 АВТО-ДИСКОВ (pack1.png) + ЗАВОДСКОЙ СТОК (индекс 0) =====
  const PACK_SRC = 'tuning/wheels/pack1.png';
  const PACK_COLS = 5, PACK_ROWS = 3, PACK_COUNT = 15;

  const WHEEL_NAMES = [
    'Заводские (Сток)',
    '5-Лучевой Спорт', '6-Лучевой GT', 'Твин-5 Спиц', 'Модульный 5', 'Тонкие 10 Спиц',
    '12-Спицевый Турбо', '14-Лучевой GT', 'Вихрь 5 Лопастей', 'Турбина 6 Лопастей', 'Тонкая Сетка',
    'Глубокий Диск 5', 'Острая Звезда 8', '3-Спицевый Спорт', '16-Спицевый Ралли', 'Радиальный 16'
  ];

  let packImg = null, packLoaded = false;
  const CUT_WHEELS = [], WHEEL_THUMBS = [];
  const FALLBACK_WHEELS = {};

  function sliceSheet(imgEl, cols, rows, outArr, thumbArr) {
    if (!imgEl.naturalWidth || !imgEl.naturalHeight) return false;
    const cw = imgEl.naturalWidth / cols;
    const ch = imgEl.naturalHeight / rows;
    const outSz = 160;
    const radPx = outSz * 0.468;
    const total = cols * rows;

    for (let idx = 0; idx < total; idx++) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cn = document.createElement('canvas');
      cn.width = cn.height = outSz;
      const x = cn.getContext('2d');
      x.save();
      x.beginPath();
      x.arc(outSz * 0.5, outSz * 0.5, radPx, 0, Math.PI * 2);
      x.clip();
      x.imageSmoothingEnabled = true;
      x.imageSmoothingQuality = 'high';
      x.drawImage(imgEl, col * cw, row * ch, cw, ch, 0, 0, outSz, outSz);
      x.restore();

      x.strokeStyle = 'rgba(10,12,16,0.72)';
      x.lineWidth = 2;
      x.beginPath(); x.arc(outSz * 0.5, outSz * 0.5, radPx - 1, 0, Math.PI * 2); x.stroke();

      outArr[idx] = cn;
      try { thumbArr[idx] = cn.toDataURL('image/png'); } catch {}
    }
    return true;
  }

  function ensureWheelPack() {
    if (!packImg) {
      packImg = new Image();
      packImg.onload = () => {
        if (sliceSheet(packImg, PACK_COLS, PACK_ROWS, CUT_WHEELS, WHEEL_THUMBS)) {
          packLoaded = true; clearSpr(); try { ui(); } catch {}
        }
      };
      packImg.src = PACK_SRC;
    }
  }

  function getWheelThumb(idx) {
    ensureWheelPack();
    if (idx <= 0) return WHEEL_THUMBS[0] || '';
    return WHEEL_THUMBS[Math.min(PACK_COUNT - 1, idx - 1)] || '';
  }

  function getFallbackWheel(carIdx, stockTone) {
    const k = 'c_' + (carIdx % 3) + '_' + Math.round((stockTone || 0.5) * 10);
    if (FALLBACK_WHEELS[k]) return FALLBACK_WHEELS[k];
    const sz = 112, cx = 56, cy = 56, r = 50;
    const c = document.createElement('canvas'); c.width = c.height = sz;
    const x = c.getContext('2d');
    x.fillStyle = '#12151d'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#252b38'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r - 4, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#07090d'; x.beginPath(); x.arc(cx, cy, r * 0.72, 0, Math.PI * 2); x.fill();
    const hi = Math.round(165 + (stockTone || 0.5) * 80), lo = Math.round(80 + (stockTone || 0.5) * 60);
    const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, `rgb(${hi},${hi + 4},${hi + 10})`); g.addColorStop(1, `rgb(${lo},${lo + 4},${lo + 10})`);
    x.strokeStyle = g; x.lineWidth = 5;
    x.beginPath(); x.arc(cx, cy, r * 0.65, 0, Math.PI * 2); x.stroke();
    x.lineCap = 'round'; x.lineWidth = 5.5;
    const spN = 5 + (carIdx % 3);
    for (let j = 0; j < spN; j++) {
      const a = j * Math.PI * 2 / spN;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.16, cy + Math.sin(a) * r * 0.16);
      x.lineTo(cx + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64); x.stroke();
    }
    x.fillStyle = '#1b202b'; x.beginPath(); x.arc(cx, cy, r * 0.2, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#d99a38'; x.beginPath(); x.arc(cx, cy, r * 0.08, 0, Math.PI * 2); x.fill();
    FALLBACK_WHEELS[k] = c;
    return c;
  }

  function getWheelSprite(wheelIdx, stockTone, carIdx) {
    ensureWheelPack();
    const pIdx = Math.max(0, Math.min(PACK_COUNT - 1, (wheelIdx || 1) - 1));
    if (packLoaded && CUT_WHEELS[pIdx]) return CUT_WHEELS[pIdx];
    return getFallbackWheel(carIdx || 0, stockTone);
  }

  // ===== ОПАСНЫЕ УЧАСТКИ НА ТРАССАХ ДРАГА =====
  const HAZARD_CACHE = {};
  function getTrackHazards(dk, distM = 402) {
    const key = dk + '_' + distM;
    if (HAZARD_CACHE[key]) return HAZARD_CACHE[key];
    const D = DIST[dk] || DIST[0];
    const b = D.biome;
    const list = [];

    if (b === 'ind') {
      list.push({ type: 'ramp', x: 118, w: 12, h: 1.05, label: 'ТРАМПЛИН' });
      list.push({ type: 'spikes', x: 235, w: 11, label: 'АРМАТУРА / ШИПЫ' });
      list.push({ type: 'pothole', x: 325, w: 10, label: 'ГЛУБОКАЯ ЯМА' });
    } else if (b === 'docks') {
      list.push({ type: 'pothole', x: 132, w: 11, label: 'РАЗБИТАЯ ПЛИТА' });
      list.push({ type: 'ramp', x: 248, w: 13, h: 1.05, label: 'СТЫК МОСТА' });
      list.push({ type: 'spikes', x: 332, w: 10, label: 'ОСКОЛКИ / ГВОЗДИ' });
    } else if (b === 'mountain') {
      list.push({ type: 'ramp', x: 175, w: 15, h: 1.22, label: 'СНЕЖНЫЙ ТРАМПЛИН' });
      list.push({ type: 'pothole', x: 420, w: 13, label: 'ЛЕДЯНОЙ РАЗЛОМ' });
      if (distM >= 700) list.push({ type: 'ramp', x: 615, w: 15, h: 1.18, label: 'ПОДБРОС' });
    } else if (b === 'highway') {
      list.push({ type: 'ramp', x: 210, w: 14, h: 1.12, label: 'СТЫК ЭСТАКАДЫ' });
      list.push({ type: 'spikes', x: 470, w: 12, label: 'ОБЛОМКИ НА ПОЛОСЕ' });
      if (distM >= 700) list.push({ type: 'ramp', x: 645, w: 14, h: 1.08, label: 'ТРАМПЛИН' });
    } else if (b === 'city') {
      list.push({ type: 'pothole', x: 168, w: 10, label: 'ЛЮК / ЯМА' });
      list.push({ type: 'ramp', x: 288, w: 12, h: 0.95, label: 'НАСТИЛ / ТРАМПЛИН' });
    } else if (b === 'coast') {
      list.push({ type: 'ramp', x: 310, w: 14, h: 1.08, label: 'ВОЛНА МОСТА' });
      if (distM >= 700) list.push({ type: 'pothole', x: 580, w: 11, label: 'ТРЕЩИНА' });
    } else if (b === 'airport') {
      list.push({ type: 'ramp', x: 440, w: 15, h: 0.95, label: 'СТЫК ПЛИТ ВПП' });
    }
    const filtered = list.filter(hz => hz.x > 70 && hz.x < distM - 48);
    HAZARD_CACHE[key] = filtered;
    return filtered;
  }

  function drawPlateCanvas(ctx, x, y, pl, sc = 1) {
    if (!pl || !pl.style) return;
    const w = 96 * sc, h = 21 * sc, s = pl.style;
    ctx.save();
    ctx.translate(x, y);
    if (s === 3) {
      const gg = ctx.createLinearGradient(0, 0, w, h);
      gg.addColorStop(0, '#f5d061'); gg.addColorStop(1, '#b88318');
      ctx.fillStyle = gg;
    } else if (s === 2) ctx.fillStyle = '#12151c';
    else ctx.fillStyle = '#f3f5f8';
    rrect(ctx, 0, 0, w, h, 3 * sc); ctx.fill();

    ctx.strokeStyle = s === 2 ? '#4b5568' : (s === 3 ? '#694808' : (s === 4 ? '#166335' : '#141820'));
    ctx.lineWidth = Math.max(1, 1.5 * sc); ctx.stroke();

    const regW = 24 * sc;
    let txOff = 0;
    if (s === 5) {
      ctx.fillStyle = '#1c4da1'; ctx.fillRect(1 * sc, 1 * sc, 12 * sc, h - 2 * sc);
      ctx.fillStyle = '#ffd84a'; ctx.font = `700 ${Math.round(6.5 * sc)}px "JetBrains Mono",monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('EU', 7 * sc, h * 0.52);
      txOff = 12 * sc;
    }
    if (s === 4) {
      ctx.fillStyle = '#166335'; ctx.fillRect(w - regW, 1 * sc, regW - 1 * sc, h - 2 * sc);
    } else {
      ctx.strokeStyle = s === 2 ? '#343c4d' : 'rgba(0,0,0,.35)'; ctx.lineWidth = Math.max(1, 1.2 * sc);
      ctx.beginPath(); ctx.moveTo(w - regW, 1 * sc); ctx.lineTo(w - regW, h - 1 * sc); ctx.stroke();
    }

    ctx.fillStyle = s === 2 ? '#f2f5fa' : (s === 4 ? '#166335' : '#111');
    ctx.font = `700 ${Math.round(10.5 * sc)}px "JetBrains Mono",monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pl.txt || 'А001АА', txOff + (w - regW - txOff) * 0.5, h * 0.54);

    ctx.fillStyle = s === 2 ? '#d99a38' : (s === 4 ? '#fff' : '#111');
    ctx.font = `700 ${Math.round(8 * sc)}px "JetBrains Mono",monospace`;
    ctx.fillText(pl.reg || '77', w - regW * 0.5, s === 1 ? h * 0.36 : h * 0.53);

    if (s === 1) {
      const fx = w - regW + 5 * sc, fy = h * 0.64, fw = 14 * sc, fh = 5.4 * sc;
      ctx.fillStyle = '#fff'; ctx.fillRect(fx, fy, fw, fh / 3);
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(fx, fy + fh / 3, fw, fh / 3);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(fx, fy + fh * 2 / 3, fw, fh / 3);
    }
    ctx.restore();
  }

  // ===== АСФАЛЬТ, ЗИМНИЙ СНЕЖНЫЙ АСФАЛЬТ И ВИХРЕВОЙ ДЫМ =====
  let aspPatDay = null, aspPatNight = null, aspPatSnow = null, cityAspPat = null, citySnowPat = null;
  function makeAsphaltTile(mode, sz = 192, hSz = 128) {
    const dark = mode === 'dark', snow = mode === 'snow';
    const c = document.createElement('canvas'); c.width = sz; c.height = hSz;
    const x = c.getContext('2d');
    x.fillStyle = snow ? '#283242' : (dark ? '#181c26' : '#2f3542');
    x.fillRect(0, 0, sz, hSz);

    x.fillStyle = snow ? 'rgba(210,228,248,.12)' : (dark ? 'rgba(8,10,15,.35)' : 'rgba(18,22,30,.20)');
    x.fillRect(Math.round(sz * 0.1), Math.round(hSz * 0.14), Math.round(sz * 0.34), Math.round(hSz * 0.28));
    x.fillStyle = snow ? 'rgba(235,244,255,.16)' : (dark ? 'rgba(255,255,255,.025)' : 'rgba(255,255,255,.045)');
    x.fillRect(Math.round(sz * 0.54), Math.round(hSz * 0.56), Math.round(sz * 0.36), Math.round(hSz * 0.24));

    const cnt = Math.round(sz * hSz * 0.11);
    for (let i = 0; i < cnt; i++) {
      const px = Math.floor(hs(i * 3.7) * sz), py = Math.floor(hs(i * 9.3) * hSz);
      const r = hs(i * 5.1);
      if (snow) x.fillStyle = r > 0.58 ? 'rgba(235,245,255,.18)' : 'rgba(12,18,28,.26)';
      else if (r > 0.72) x.fillStyle = dark ? 'rgba(220,228,242,.08)' : 'rgba(255,255,255,.11)';
      else if (r > 0.36) x.fillStyle = dark ? 'rgba(130,140,160,.06)' : 'rgba(195,205,220,.08)';
      else x.fillStyle = dark ? 'rgba(3,5,8,.42)' : 'rgba(0,0,0,.24)';
      x.fillRect(px, py, (i % 3 === 0) ? 2 : 1, 1 + (i % 2));
    }

    x.fillStyle = dark ? 'rgba(0,0,0,.22)' : 'rgba(0,0,0,.11)';
    x.fillRect(0, Math.round(hSz * 0.18), sz, Math.round(hSz * 0.16));
    x.fillRect(0, Math.round(hSz * 0.64), sz, Math.round(hSz * 0.16));

    x.strokeStyle = dark ? 'rgba(4,6,10,.7)' : 'rgba(10,13,18,.48)';
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(sz * 0.16, hSz * 0.06); x.lineTo(sz * 0.24, hSz * 0.24); x.lineTo(sz * 0.20, hSz * 0.44); x.lineTo(sz * 0.29, hSz * 0.64);
    x.moveTo(sz * 0.70, hSz * 0.32); x.lineTo(sz * 0.78, hSz * 0.50); x.lineTo(sz * 0.74, hSz * 0.80);
    x.stroke();
    return c;
  }
  function getAsphaltPattern(isNight, isSnow = false) {
    if (isSnow) return aspPatSnow || (aspPatSnow = m.createPattern(makeAsphaltTile('snow', 192, 128), 'repeat'));
    if (isNight) return aspPatNight || (aspPatNight = m.createPattern(makeAsphaltTile('dark', 192, 128), 'repeat'));
    return aspPatDay || (aspPatDay = m.createPattern(makeAsphaltTile('day', 192, 128), 'repeat'));
  }
  function getCityAsphalt(isSnow = false) {
    if (isSnow) return citySnowPat || (citySnowPat = m.createPattern(makeAsphaltTile('snow', 144, 144), 'repeat'));
    return cityAspPat || (cityAspPat = m.createPattern(makeAsphaltTile('dark', 144, 144), 'repeat'));
  }

  const SMOKE_PUFFS = [];
  const DUST_PUFFS = [];
  function buildSmokeBank(targetArr, tintLight, tintDark) {
    for (let v = 0; v < 4; v++) {
      const sz = 64, c = document.createElement('canvas');
      c.width = c.height = sz;
      const x = c.getContext('2d');
      for (let k = 0; k < 9; k++) {
        const ang = (k / 9) * Math.PI * 2 + hs(v * 13 + k * 7) * 0.9;
        const dist = (k === 0) ? 0 : (6 + hs(v * 29 + k * 5) * 14);
        const cx = sz * 0.5 + Math.cos(ang) * dist, cy = sz * 0.5 + Math.sin(ang) * dist;
        const rad = 11 + hs(v * 17 + k * 11) * 12;
        const isLower = cy > sz * 0.52;
        const g = x.createRadialGradient(cx - rad * 0.15, cy - rad * 0.2, rad * 0.1, cx, cy, rad);
        const rgb = isLower ? tintDark : tintLight;
        g.addColorStop(0, `rgba(${rgb}, 0.34)`);
        g.addColorStop(0.52, `rgba(${rgb}, 0.16)`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill();
      }
      targetArr.push(c);
    }
  }
  buildSmokeBank(SMOKE_PUFFS, '236,240,248', '156,164,180');
  buildSmokeBank(DUST_PUFFS, '178,154,122', '118,98,74');

  function spawnHazardSparks(carX, isMe = true, count = 14) {
    const maxP = lowQuality ? 70 : 165;
    const cnt = lowQuality ? Math.ceil(count * 0.5) : count;
    const laneY = isMe ? 0 : -1;
    for (let k = 0; k < cnt; k++) {
      if (RT.PARTS.length > maxP) RT.PARTS.shift();
      const life = 0.22 + Math.random() * 0.28;
      RT.PARTS.push({
        x: carX - 0.8 - Math.random() * 2.2,
        y: (isMe ? 1 : -33) - Math.random() * 3,
        vx: -(12 + Math.random() * 26), vy: -(18 + Math.random() * 44), g: 165,
        l: life, ml: life,
        col: Math.random() > 0.35 ? '#ffd666' : '#ff7a29',
        sz: 1.6 + Math.random() * 1.4, kind: 'spark', laneY
      });
    }
  }

  function spawnLaunchSmoke(carIdx, carX, carV, slipLevel, zoneType, isMe = true) {
    if (slipLevel <= 0.05) return;
    if (lowQuality && Math.random() < 0.45) return;
    const drive = CARS[carIdx]?.drive || 'rwd';
    const len = CARS[carIdx]?.len || 4.3;
    const rearOff = -len * 0.78, frontOff = -len * 0.18;
    const laneY = isMe ? 0 : -1;
    const maxP = lowQuality ? 70 : 165;

    const emitAt = (offM, mult) => {
      const isWet = zoneType === 'puddle' || (RT.R && RT.R.wet);
      const isSnow = zoneType === 'snow' || zoneType === 'ice' || (RT.R && RT.R.snow);
      const isGravel = zoneType === 'gravel';
      const kind = isWet ? 'spray' : (isGravel ? 'dust' : 'smoke');
      const sz = (kind === 'smoke' ? (13 + slipLevel * 14) : (kind === 'dust' ? (12 + slipLevel * 11) : (4 + slipLevel * 4))) * mult;
      const life = kind === 'smoke' ? (0.58 + slipLevel * 0.52) : (kind === 'dust' ? 0.5 : 0.34);

      if (RT.PARTS.length > maxP) RT.PARTS.shift();
      RT.PARTS.push({
        x: carX + offM + (Math.random() - 0.5) * 0.32,
        y: (isMe ? 1 : -33) + (Math.random() - 0.5) * 3,
        vx: -(4.5 + carV * 0.38 + Math.random() * 6),
        vy: -(7 + Math.random() * (kind === 'smoke' ? 14 : 24)),
        l: life, ml: life,
        col: isSnow ? 'rgba(238,248,255,.85)' : (isWet ? 'rgba(185,222,250,.65)' : 'rgba(225,230,240,.7)'),
        sz,
        grow: kind === 'smoke' ? (24 + slipLevel * 24) : (kind === 'dust' ? 18 : 6),
        alpha: Math.min(0.88, 0.34 + slipLevel * 0.56),
        puff: Math.floor(Math.random() * 4),
        rot0: Math.random() * 6.28,
        vrot: (Math.random() > 0.5 ? 1 : -1) * (1.4 + Math.random() * 2.2),
        stretch: Math.min(1.85, 1 + carV * 0.016),
        kind, laneY
      });

      if (!isWet && !isSnow && RT.MARKS) {
        if (RT.MARKS.length > (lowQuality ? 60 : 110)) RT.MARKS.shift();
        RT.MARKS.push({ x: carX + offM, isMe, a: Math.min(0.58, 0.18 + slipLevel * 0.4), len: Math.max(0.55, carV * 0.045 + 0.45) });
      }
    };

    if (drive === 'rwd') emitAt(rearOff, 1.15);
    else if (drive === 'fwd') emitAt(frontOff, 1.0);
    else { emitAt(rearOff, 0.92); if (Math.random() < 0.7) emitAt(frontOff, 0.76); }

    // Пыль от асфальта и тёплые искры сцепления/выхлопа при жёстком старте
    if (slipLevel > 0.30 && carV < 24 && !lowQuality) {
      if (Math.random() < 0.48) {
        if (RT.PARTS.length > maxP) RT.PARTS.shift();
        const lifeD = 0.42 + Math.random() * 0.25;
        RT.PARTS.push({
          x: carX + (drive === 'fwd' ? frontOff : rearOff) - 0.15,
          y: (isMe ? 2 : -32),
          vx: -(6 + carV * 0.4 + Math.random() * 8),
          vy: -(4 + Math.random() * 10),
          l: lifeD, ml: lifeD,
          col: 'rgba(176,154,126,.65)',
          sz: 9 + slipLevel * 8, grow: 14, alpha: 0.52,
          puff: Math.floor(Math.random() * 4), rot0: Math.random() * 6.28, vrot: 1.5, stretch: 1.25,
          kind: 'dust', laneY
        });
      }
      if (Math.random() < 0.38) {
        const cntSp = slipLevel > 0.62 ? 3 : 1;
        for (let k = 0; k < cntSp; k++) {
          if (RT.PARTS.length > maxP) RT.PARTS.shift();
          const lifeS = 0.18 + Math.random() * 0.22;
          RT.PARTS.push({
            x: carX + rearOff - 0.2,
            y: (isMe ? 1 : -33) - Math.random() * 2,
            vx: -(14 + Math.random() * 22), vy: -(12 + Math.random() * 26), g: 140,
            l: lifeS, ml: lifeS,
            col: Math.random() > 0.4 ? '#f2c864' : '#e88b3a',
            sz: 1.4 + Math.random() * 1.1, kind: 'spark', laneY
          });
        }
      }
    }
  }

  // ===== УДАЛЕНИЕ БЕЛОГО ФОНА И ТОЧНЫЙ ДЕТЕКТОР КОЛЁС ПО ПЯТНУ КОНТАКТА РЕЗИНЫ =====
  function stripWhiteBg(ctx, w, h) {
    try {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const total = w * h;
      const visited = new Uint8Array(total);
      const q = new Int32Array(total);
      let head = 0, tail = 0;

      const isBgLight = p4 => {
        if (d[p4 + 3] < 12) return true;
        const r = d[p4], g = d[p4 + 1], b = d[p4 + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        return mn > 205 && (mx - mn) < 36;
      };

      const pushIf = idx => {
        if (idx < 0 || idx >= total || visited[idx]) return;
        if (isBgLight(idx * 4)) { visited[idx] = 1; q[tail++] = idx; }
      };

      const runBfs = () => {
        while (head < tail) {
          const idx = q[head++];
          const x = idx % w, y = (idx - x) / w;
          if (x > 0) pushIf(idx - 1);
          if (x < w - 1) pushIf(idx + 1);
          if (y > 0) pushIf(idx - w);
          if (y < h - 1) pushIf(idx + w);
        }
      };

      for (let x = 0; x < w; x++) { pushIf(x); pushIf((h - 1) * w + x); }
      for (let y = 0; y < h; y++) { pushIf(y * w); pushIf(y * w + (w - 1)); }
      runBfs();

      // Вычисляем реальный bbox кузова (независимо от пропорций 16:9 и padding)
      let minX = w, maxX = 0, minY = h, maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (!visited[idx] && d[idx * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX > minX && maxY > minY) {
        const bw = maxX - minX, bh = maxY - minY;
        const yUnder0 = minY + Math.floor(bh * 0.78);
        const w1L = minX + bw * 0.14, w1R = minX + bw * 0.28;
        const w2L = minX + bw * 0.72, w2R = minX + bw * 0.86;

        // Пробиваем замкнутый белый фон под днищем и бамперами (не трогая хром спиц колёс!)
        for (let y = yUnder0; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const inWheel = (x >= w1L && x <= w1R) || (x >= w2L && x <= w2R);
            if (inWheel) continue;
            const idx = y * w + x, p4 = idx * 4;
            if (!visited[idx] && d[p4 + 3] > 20) {
              const mn = Math.min(d[p4], d[p4 + 1], d[p4 + 2]);
              const mx = Math.max(d[p4], d[p4 + 1], d[p4 + 2]);
              if (mn > 212 && (mx - mn) < 34) pushIf(idx);
            }
          }
        }
        runBfs();
      }

      for (let idx = 0; idx < total; idx++) {
        if (visited[idx]) d[idx * 4 + 3] = 0;
      }

      // Срезаем горизонтальную чёрную линию-тень на полу у JPG-рендеров (высота <= 16px с воздухом сверху)
      if (maxX > minX && maxY > minY) {
        for (let x = minX; x <= maxX; x++) {
          let bot = -1;
          for (let y = maxY; y >= Math.max(minY, maxY - 18); y--) {
            if (d[(y * w + x) * 4 + 3] > 0) { bot = y; break; }
          }
          if (bot < 0 || bot < maxY - 8) continue;
          let top = bot;
          while (top > minY && d[((top - 1) * w + x) * 4 + 3] > 0) top--;
          const runH = bot - top + 1;
          if (runH <= 16) {
            let maxSat = 0, maxCol = 0;
            for (let y = top; y <= bot; y++) {
              const p4 = (y * w + x) * 4;
              const mx = Math.max(d[p4], d[p4 + 1], d[p4 + 2]);
              const mn = Math.min(d[p4], d[p4 + 1], d[p4 + 2]);
              if (mx - mn > maxSat) maxSat = mx - mn;
              if (mx > maxCol) maxCol = mx;
            }
            if (maxSat < 38 && maxCol < 225) {
              for (let y = top; y <= bot; y++) d[(y * w + x) * 4 + 3] = 0;
            }
          }
        }
      }

      // Мягко подчищаем белую кайму по контуру
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x, p4 = idx * 4;
          if (d[p4 + 3] === 0) continue;
          const nearEmpty = d[(idx - 1) * 4 + 3] === 0 || d[(idx + 1) * 4 + 3] === 0 ||
                            d[(idx - w) * 4 + 3] === 0 || d[(idx + w) * 4 + 3] === 0;
          if (nearEmpty) {
            const mx = Math.max(d[p4], d[p4 + 1], d[p4 + 2]);
            const mn = Math.min(d[p4], d[p4 + 1], d[p4 + 2]);
            if (mn > 188 && (mx - mn) < 34) {
              d[p4 + 3] = Math.max(0, Math.min(255, Math.round((255 - mn) * 3.2)));
            }
          }
        }
      }

      ctx.putImageData(img, 0, 0);
    } catch {}
  }

  const CQ = [], RAWI = {}, SPR = {}, SPR_KEYS = [], GEO = {};
  let bgCache = null, bgKey = '';
  let lastCashTxt = '', lastTroTxt = '';

  function clearSpr() {
    for (const k in SPR) delete SPR[k];
    SPR_KEYS.length = 0;
  }
  function dropBgCache() { bgCache = null; bgKey = ''; }

  function rawImg(i) {
    let im = RAWI[i];
    if (!im) {
      im = RAWI[i] = new Image();
      im.onload = () => { im.ok = 1; };
      im.src = (CARS[i]?.src) || ('cars/car_' + String(i + 1).padStart(2, '0') + '.webp');
    }
    return im;
  }

  function extractWheelPatch(srcCanvas, cx, cy, r) {
    const outSz = 128;
    const cn = document.createElement('canvas');
    cn.width = cn.height = outSz;
    const x = cn.getContext('2d');
    const rad = Math.max(10, r);
    x.save();
    x.beginPath();
    x.arc(outSz * 0.5, outSz * 0.5, outSz * 0.49, 0, Math.PI * 2);
    x.clip();
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(srcCanvas, cx - rad, cy - rad, rad * 2, rad * 2, 0, 0, outSz, outSz);
    x.restore();
    return cn;
  }

  function analyzeSprite(cn, carIdx) {
    if (GEO[carIdx]) return GEO[carIdx];
    const w = cn.width, h = cn.height;
    let d;
    try { d = cn.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; }
    catch {
      const fb = {
        minX: w * 0.08, maxX: w * 0.92, minY: h * 0.12, maxY: h * 0.88,
        bw: w * 0.84, bh: h * 0.76, wx1: w * 0.22, wx2: w * 0.78, wy: h * 0.72, wr: h * 0.18,
        stockTone: 0.52, roofL: w * 0.34, roofR: w * 0.62, rearTopY: h * 0.45, noseY: h * 0.55,
        sillY: h * 0.78, frontBotY: h * 0.78, rearBotY: h * 0.78,
        topY: new Int16Array(w).fill(Math.round(h * 0.2)), botY: new Int16Array(w).fill(Math.round(h * 0.85))
      };
      return (GEO[carIdx] = fb);
    }

    let minX = w, maxX = 0, minY = h, maxY = 0;
    const topY = new Int16Array(w).fill(-1);
    const botY = new Int16Array(w).fill(-1);

    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        if (d[(y * w + x) * 4 + 3] > 180) {
          topY[x] = y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          break;
        }
      }
      for (let y = h - 1; y >= 0; y--) {
        if (d[(y * w + x) * 4 + 3] > 180) {
          botY[x] = y;
          if (y > maxY) maxY = y;
          break;
        }
      }
    }
    if (maxX <= minX) { minX = 10; maxX = w - 10; minY = 10; maxY = h - 10; }
    const bw = maxX - minX, bh = maxY - minY;

    const midBots = [];
    for (let x = Math.round(minX + bw * 0.42); x <= Math.round(minX + bw * 0.58); x++) if (botY[x] > 0) midBots.push(botY[x]);
    midBots.sort((a, b) => a - b);
    const sillY = midBots.length ? midBots[midBots.length >> 1] : maxY - bh * 0.12;

    const isWheelTone = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      const p4 = (y * w + x) * 4;
      if (d[p4 + 3] < 160) return false;
      const r = d[p4], g = d[p4 + 1], b = d[p4 + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const sat = mx - mn;
      const lum = (r + g + b) / 3;
      // Резина, тёмная арка или серый металлик диска (но не яркая краска кузова!)
      return sat < 34 && lum < 175;
    };

    const isTireRubber = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      const p4 = (y * w + x) * 4;
      if (d[p4 + 3] < 180) return false;
      const r = d[p4], g = d[p4 + 1], b = d[p4 + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      return (mx - mn) < 32 && (r + g + b) < 285;
    };

    // Точный поиск центра и радиуса каждого колеса (не цепляет низкие пороги и сплиттеры!)
    const findWheelClean = (fA, fB, fPref) => {
      const x0 = Math.max(0, Math.floor(minX + bw * fA));
      const x1 = Math.min(w - 1, Math.ceil(minX + bw * fB));

      // 1. Находим настоящую линию земли только по пикселям резины в этой зоне
      let locMaxY = 0;
      for (let x = x0; x <= x1; x++) {
        if (botY[x] > locMaxY && isTireRubber(x, botY[x] - 1)) locMaxY = botY[x];
      }
      if (!locMaxY) {
        for (let x = x0; x <= x1; x++) if (botY[x] > locMaxY) locMaxY = botY[x];
      }
      if (!locMaxY) locMaxY = maxY;

      // 2. Ищем пятно контакта шины в самых нижних 4 пикселях (порог всегда выше!)
      let bestL = -1, bestR = -1, curL = -1;
      for (let x = x0; x <= x1; x++) {
        const isGroundTire = botY[x] >= locMaxY - 3 && isTireRubber(x, Math.max(0, botY[x] - 2));
        if (isGroundTire && curL < 0) curL = x;
        if ((!isGroundTire || x === x1) && curL >= 0) {
          const rr = isGroundTire ? x : x - 1;
          if (rr - curL > bestR - bestL) { bestL = curL; bestR = rr; }
          curL = -1;
        }
      }

      let cx = minX + bw * fPref;
      if (bestR - bestL >= 6 && bestR - bestL <= bw * 0.16) {
        cx = (bestL + bestR) * 0.5;
      } else {
        // Резервный поиск по максимуму плотности тёмных/серых пикселей колеса
        const halfWin = Math.max(12, Math.round(bw * 0.068));
        const yScanTop = Math.max(minY, Math.round(locMaxY - bh * 0.44));
        let bestScore = -1, bestX = cx;
        for (let x = x0 + halfWin; x <= x1 - halfWin; x += 2) {
          let sc = 0;
          for (let sx = x - halfWin; sx <= x + halfWin; sx += 2) {
            if (botY[sx] >= locMaxY - 4) sc += 3;
            for (let sy = yScanTop; sy <= locMaxY; sy += 2) {
              if (isWheelTone(sx, sy)) sc += 1;
            }
          }
          if (sc > bestScore) { bestScore = sc; bestX = x; }
        }
        cx = bestX;
      }

      // 3. Определяем реальный диаметр колеса: идём вверх от земли в центре cx, пока пиксели принадлежат шине/диску
      const maxSearchH = Math.round(Math.min(bh * 0.56, bw * 0.21));
      let topWheelY = locMaxY - Math.round(bh * 0.38);
      let consecPaint = 0;
      for (let dy = 8; dy <= maxSearchH; dy++) {
        const sy = locMaxY - dy;
        let wheelVotes = 0;
        for (let ox = -4; ox <= 4; ox += 2) {
          if (isWheelTone(Math.round(cx) + ox, sy)) wheelVotes++;
        }
        if (wheelVotes >= 3) {
          topWheelY = sy;
          consecPaint = 0;
        } else {
          consecPaint++;
          if (consecPaint >= 4 && dy > bh * 0.24) break;
        }
      }

      const rEst = (locMaxY - topWheelY) * 0.5;
      const rMin = Math.max(bw * 0.067, bh * 0.175);
      const rMax = Math.min(bw * 0.094, bh * 0.255);
      const r = Math.max(rMin, Math.min(rMax, rEst));

      // Уточняем центр X по горизонтальной ширине шины на высоте центра колеса (groundY - r)
      const midY = Math.round(locMaxY - r);
      let leftEdge = Math.round(cx), rightEdge = Math.round(cx);
      const maxSpan = Math.round(r * 1.18);
      while (leftEdge > Math.max(x0, cx - maxSpan) && isWheelTone(leftEdge - 1, midY)) leftEdge--;
      while (rightEdge < Math.min(x1, cx + maxSpan) && isWheelTone(rightEdge + 1, midY)) rightEdge++;
      if (rightEdge - leftEdge > r * 1.35 && rightEdge - leftEdge < r * 2.35) {
        cx = cx * 0.45 + ((leftEdge + rightEdge) * 0.5) * 0.55;
      }

      return { cx, groundY: locMaxY, r };
    };

    const rw = findWheelClean(0.11, 0.34, 0.215);
    const fw = findWheelClean(0.66, 0.89, 0.785);
    const wr = Math.max(10, Math.min(bh * 0.255, (rw.r + fw.r) * 0.5));
    const groundY = Math.max(rw.groundY, fw.groundY);
    const wy = groundY - wr;
    const wx1 = Math.max(minX + bw * 0.13, Math.min(minX + bw * 0.31, rw.cx));
    const wx2 = Math.max(minX + bw * 0.69, Math.min(minX + bw * 0.87, fw.cx));

    let roofL = minX + bw * 0.32, roofR = minX + bw * 0.62;
    const roofTol = minY + bh * 0.075;
    for (let x = minX; x <= maxX; x++) if (topY[x] >= 0 && topY[x] <= roofTol) { roofL = x; break; }
    for (let x = maxX; x >= minX; x--) if (topY[x] >= 0 && topY[x] <= roofTol) { roofR = x; break; }

    const rx = Math.min(w - 1, Math.round(minX + bw * 0.045)), rearTopY = topY[rx] > 0 ? topY[rx] : minY + bh * 0.42;
    const nx = Math.max(0, Math.round(maxX - bw * 0.03)), noseY = topY[nx] > 0 ? topY[nx] + bh * 0.1 : minY + bh * 0.58;
    const avgBot = (xa, xb, fb) => {
      let s = 0, c = 0;
      for (let x = Math.max(0, Math.round(xa)); x <= Math.min(w - 1, Math.round(xb)); x++) if (botY[x] > 0) { s += botY[x]; c++; }
      return c ? s / c : fb;
    };
    const res = {
      minX, maxX, minY, maxY: groundY, bw, bh, wx1, wx2, wy, wr, stockTone: 0.52,
      roofL, roofR, rearTopY, noseY, sillY,
      frontBotY: avgBot(wx2 + wr * 1.05, maxX - bw * 0.02, sillY),
      rearBotY: avgBot(minX + bw * 0.02, wx1 - wr * 1.05, sillY),
      topY, botY
    };
    GEO[carIdx] = res;
    return res;
  }

  function drawHDExterior(x, M, ext, carType) {
    const { minX, maxX, minY, bw, bh, wx1, wx2, wr, roofL, roofR, rearTopY, noseY, sillY, frontBotY, rearBotY, topY } = M;
    const isHatchOrSuv = carType === 'h' || carType === 'u';

    if (ext.kit > 0) {
      const fh = Math.max(2.5, bh * 0.04), sy = sillY - 1, fy = frontBotY - 1, ry = rearBotY - 1;
      const carb = x.createLinearGradient(0, sy - 2, 0, sy + fh + 2);
      carb.addColorStop(0, '#363e4f'); carb.addColorStop(0.5, '#191e27'); carb.addColorStop(1, '#0b0e13');
      const fStart = wx2 + wr * 1.04, fExt = ext.kit >= 2 ? bw * 0.032 : bw * 0.015;
      if (maxX + fExt > fStart + 4) {
        x.fillStyle = carb; x.beginPath(); x.moveTo(fStart, fy); x.lineTo(maxX + fExt, fy + (ext.kit >= 2 ? 1 : 0)); x.lineTo(maxX + fExt - 2, fy + fh); x.lineTo(fStart + 1, fy + fh); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(fStart + 1, fy, maxX + fExt - fStart - 2, 1);
      }
      const sX1 = wx1 + wr * 1.08, sX2 = wx2 - wr * 1.08;
      if (sX2 > sX1 + 8) { x.fillStyle = carb; x.beginPath(); x.moveTo(sX1, sy); x.lineTo(sX2, sy); x.lineTo(sX2 - 2, sy + fh); x.lineTo(sX1 + 2, sy + fh); x.closePath(); x.fill(); }
      const rEnd = wx1 - wr * 1.06;
      if (rEnd > minX + 4) { x.fillStyle = carb; x.beginPath(); x.moveTo(minX - bw * 0.01, ry - 1); x.lineTo(rEnd, ry); x.lineTo(rEnd - 1, ry + fh); x.lineTo(minX, ry + fh - 1); x.closePath(); x.fill(); }
      if (ext.kit >= 2) { x.strokeStyle = '#d4dce8'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(maxX + fExt * 0.5, fy + 1); x.lineTo(maxX - bw * 0.018, fy - bh * 0.07); x.stroke(); }
      if (ext.kit === 3) {
        x.fillStyle = '#b83242';
        if (maxX + fExt > fStart + 4) x.fillRect(fStart + 1, fy + fh - 1.5, maxX + fExt - fStart - 3, 1.5);
        if (sX2 > sX1 + 8) x.fillRect(sX1 + 2, sy + fh - 1.5, sX2 - sX1 - 4, 1.5);
      }
    }
    if (ext.sp > 0) {
      const anchorX = isHatchOrSuv ? roofL + bw * 0.02 : minX + bw * 0.045;
      const anchorY = isHatchOrSuv ? (topY[Math.round(anchorX)] || minY + 5) : rearTopY;
      const wg = (yTop, yBot) => { const g1 = x.createLinearGradient(0, yTop, 0, yBot); g1.addColorStop(0, '#4c566a'); g1.addColorStop(1, '#0c0f14'); return g1; };
      if (ext.sp === 1) {
        x.fillStyle = wg(anchorY - 6, anchorY + 2);
        x.beginPath(); x.moveTo(anchorX - bw * 0.036, anchorY - bh * 0.046); x.quadraticCurveTo(anchorX + bw * 0.02, anchorY - bh * 0.02, anchorX + bw * 0.072, anchorY + 1); x.lineTo(anchorX + bw * 0.068, anchorY + 3.5); x.lineTo(anchorX - bw * 0.026, anchorY + 1); x.closePath(); x.fill();
      } else if (ext.sp === 2) {
        x.fillStyle = '#171b24'; x.fillRect(anchorX + bw * 0.005, anchorY - bh * 0.1, bw * 0.02, bh * 0.11);
        x.fillStyle = wg(anchorY - bh * 0.135, anchorY - bh * 0.075);
        x.beginPath(); x.moveTo(anchorX - bw * 0.046, anchorY - bh * 0.13); x.lineTo(anchorX + bw * 0.08, anchorY - bh * 0.095); x.lineTo(anchorX + bw * 0.074, anchorY - bh * 0.07); x.lineTo(anchorX - bw * 0.052, anchorY - bh * 0.095); x.closePath(); x.fill();
      } else if (ext.sp === 3) {
        x.strokeStyle = '#9aa4b6'; x.lineWidth = Math.max(1.6, bw * 0.01);
        x.beginPath(); x.moveTo(anchorX + bw * 0.022, anchorY + 2); x.lineTo(anchorX + bw * 0.002, anchorY - bh * 0.2); x.stroke();
        x.fillStyle = wg(anchorY - bh * 0.235, anchorY - bh * 0.165);
        x.beginPath(); x.moveTo(anchorX - bw * 0.06, anchorY - bh * 0.23); x.lineTo(anchorX + bw * 0.085, anchorY - bh * 0.18); x.lineTo(anchorX + bw * 0.08, anchorY - bh * 0.158); x.lineTo(anchorX - bw * 0.066, anchorY - bh * 0.19); x.closePath(); x.fill();
        x.fillStyle = '#141821'; x.strokeStyle = '#b83242'; x.lineWidth = 1.1;
        x.beginPath(); x.moveTo(anchorX - bw * 0.07, anchorY - bh * 0.25); x.lineTo(anchorX - bw * 0.018, anchorY - bh * 0.232); x.lineTo(anchorX - bw * 0.028, anchorY - bh * 0.142); x.lineTo(anchorX - bw * 0.075, anchorY - bh * 0.162); x.closePath(); x.fill(); x.stroke();
      } else if (ext.sp === 4) {
        x.fillStyle = wg(anchorY - bh * 0.075, anchorY);
        x.beginPath(); x.moveTo(anchorX - bw * 0.088, anchorY - bh * 0.062); x.lineTo(anchorX + bw * 0.058, anchorY - bh * 0.005); x.lineTo(anchorX + bw * 0.054, anchorY + bh * 0.02); x.lineTo(anchorX - bw * 0.092, anchorY - bh * 0.028); x.closePath(); x.fill();
        const px = minX - bw * 0.046, py = rearBotY - bh * 0.185;
        x.fillStyle = '#1b202b'; x.fillRect(px, py, bw * 0.05, bh * 0.095);
        x.strokeStyle = '#d99a38'; x.lineWidth = 1.2; x.strokeRect(px, py, bw * 0.05, bh * 0.095);
      }
    }
    if (ext.hood === 2) {
      const hx0 = Math.round(roofR + bw * 0.09), hx1 = Math.round(maxX - bw * 0.08);
      if (hx1 > hx0 + 10) for (let k = 0; k < 3; k++) {
        const vx = Math.round(hx0 + (hx1 - hx0) * (0.2 + k * 0.25)), vy = (topY[vx] > 0 ? topY[vx] : minY + bh * 0.42) + 3;
        x.fillStyle = '#0c0f14'; x.fillRect(vx, vy, bw * 0.028, 3.5);
      }
    } else if (ext.hood === 3) {
      if (carType === 'u') {
        x.strokeStyle = '#252c38'; x.lineWidth = 1.8; x.strokeRect(roofL + 3, minY - 6, Math.max(16, roofR - roofL - 6), 4.5);
        x.fillStyle = '#fff3c4'; x.fillRect(roofR - 3, minY - 7, 4, 3.5);
      } else {
        const hx = Math.round(roofR + (maxX - roofR) * 0.36), hy = (topY[hx] > 0 ? topY[hx] : minY + bh * 0.4) + 2;
        const hw = bw * 0.082, hh = bh * 0.1;
        const bg = x.createLinearGradient(hx, hy - hh, hx, hy); bg.addColorStop(0, '#fff'); bg.addColorStop(0.5, '#99a3b5'); bg.addColorStop(1, '#2a303d');
        x.fillStyle = bg; rrect(x, hx, hy - hh, hw, hh, 2.5); x.fill();
        x.fillStyle = '#9e2634'; x.beginPath(); x.ellipse(hx + hw * 0.88, hy - hh * 0.5, hw * 0.14, hh * 0.32, 0, 0, 7); x.fill();
      }
    }
    if (ext.exh > 0) {
      const ex = minX - bw * 0.03, ey = rearBotY - bh * 0.085, ew = bw * 0.046, eh = ext.exh === 2 ? bh * 0.076 : bh * 0.046;
      const eg = x.createLinearGradient(ex, ey, ex + ew, ey);
      if (ext.exh === 1) { eg.addColorStop(0, '#4692cc'); eg.addColorStop(0.45, '#8c6cf0'); eg.addColorStop(1, '#cfd6e0'); }
      else if (ext.exh === 3) { eg.addColorStop(0, '#d99a38'); eg.addColorStop(1, '#586273'); }
      else { eg.addColorStop(0, '#f4f7fc'); eg.addColorStop(1, '#323a48'); }
      x.fillStyle = eg; x.fillRect(ex, ey, ew, eh);
    }
    if (ext.hl > 0) {
      const hc = ['', '#9be2ff', '#ffe055', '#d93848'][ext.hl];
      const fx = maxX - bw * 0.03, fy = noseY, fr = bw * 0.04;
      const hg = x.createRadialGradient(fx, fy, 1, fx, fy, fr);
      hg.addColorStop(0, hc); hg.addColorStop(0.55, hc); hg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = hg; x.beginPath(); x.arc(fx, fy, fr, 0, 7); x.fill();
    }
  }

  function sprite(i, ci, extObj, isPlayer, customStickers, customVinyl) {
    const im = rawImg(i); if (!im.ok) return null;
    const qPlayer = isPlayer ? st(i) : null;
    const stickers = customStickers || (qPlayer?.stickers || []);
    const vinyl = customVinyl || (qPlayer?.vinyl || null);
    const ext = extObj || { sp: 0, tint: 0, hl: 0, kit: 0, exh: 0, hood: 0, low: 0, neo: 0, rim: 0 };
    const k = i + '_' + ci + '_' + JSON.stringify(ext) + '_' + (vinyl?.id || '0') + '_' + (vinyl?.c1 || '') + '_' + (vinyl?.c2 || '') + '_' + (stickers.length ? JSON.stringify(stickers) : '0');
    if (SPR[k]) return SPR[k];
    if (SPR_KEYS.length >= 16) { const old = SPR_KEYS.shift(); delete SPR[old]; }

    const cw = lowQuality ? 560 : 768, ch = Math.max(48, Math.round(cw * im.naturalHeight / im.naturalWidth)), pad = Math.round(cw * 0.1);
    const cn = document.createElement('canvas'); cn.width = cw + pad * 2; cn.height = ch + pad * 2;
    const x = cn.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(im, pad, pad, cw, ch);

    stripWhiteBg(x, cn.width, cn.height);
    const M = analyzeSprite(cn, i);
    const _wf = window.NDData?.getWheelFix?.(i);
    if (_wf && _wf.lockAxle && !M._wfApplied) {
      const _lx = M.minX ?? pad;
      const _bw = M.bw ?? ((M.maxX != null && M.minX != null) ? (M.maxX - M.minX) : cw);
      const _by = M.maxY ?? ((M.minY != null && M.bh != null) ? (M.minY + M.bh) : (M.wy + M.wr));
      M.wx1 = _lx + _bw * _wf.rx;
      M.wx2 = _lx + _bw * _wf.fx;
      M.wr = Math.max(10, Math.min((M.bh || ch) * 0.27, _bw * _wf.r));
      // Нижний край шины точно касается линии асфальта _by без парения и проваливания
      M.wy = _by - M.wr * 1.005;
      M._wfApplied = true;
    }

    // Сохраняем родные заводские колёса спрайта, чтобы при стоке (rim=0) они идеально совпадали и крутились
    const stockWheelR = extractWheelPatch(cn, M.wx1, M.wy, M.wr * 1.01);
    const stockWheelF = extractWheelPatch(cn, M.wx2, M.wy, M.wr * 1.01);

    try {
      const imgD = x.getImageData(0, 0, cn.width, cn.height), a = imgD.data;
      const c = COL[ci % COL.length], th = c[0] / 360, ts = c[1] / 100, tl = c[2] / 100, neu = c[1] < 12;
      const cw2 = cn.width, ch2 = cn.height;
      const hasVinyl = !!(vinyl && vinyl.id && vinyl.id !== 'none');
      const needLum = hasVinyl || stickers.length > 0;
      const origLum = needLum ? new Float32Array(cw2 * ch2) : null;

      for (let y = 0; y < ch2; y++) for (let px = 0; px < cw2; px++) {
        const idx = y * cw2 + px, p4 = idx * 4; if (a[p4 + 3] < 16) continue;
        const r = a[p4] / 255, g2 = a[p4 + 1] / 255, b = a[p4 + 2] / 255;
        const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) * 0.5, dd = mx - mn;
        if (origLum) origLum[idx] = l;
        if (dd >= 0.1) {
          const s = dd / (1 - Math.abs(2 * l - 1));
          let h;
          if (mx === r) h = ((g2 - b) / dd + 6) % 6; else if (mx === g2) h = (b - r) / dd + 2; else h = (r - g2) / dd + 4;
          h /= 6;
          if ((h < 0.055 || h > 0.945) && s > 0.34 && l > 0.07 && l < 0.85) {
            let l2, s2;
            if (neu) { s2 = 0; l2 = tl > 0.5 ? 1 - (1 - l) * ((1 - tl) / 0.55) : l * (tl / 0.45); }
            else { s2 = Math.min(1, s * ts / 0.7); l2 = Math.max(0.04, Math.min(0.95, l + (tl - 0.45) * 0.88)); }
            const q = l2 < 0.5 ? l2 * (1 + s2) : l2 + s2 - l2 * s2, pp = 2 * l2 - q;
            const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; };
            a[p4] = f(th + 1 / 3) * 255; a[p4 + 1] = f(th) * 255; a[p4 + 2] = f(th - 1 / 3) * 255;
          }
        }
        const ty = M.topY[px];
        if (ext.tint > 0 && ty > 0 && px > M.roofL - M.bw * 0.08 && px < M.roofR + M.bw * 0.1 && y > ty + M.bh * 0.05 && y < M.minY + M.bh * 0.47 && dd < 0.18 && l > 0.1 && l < 0.75) {
          if (ext.tint === 1) { a[p4] *= 0.58; a[p4 + 1] *= 0.62; a[p4 + 2] *= 0.7; }
          else if (ext.tint === 2) { a[p4] *= 0.18; a[p4 + 1] *= 0.2; a[p4 + 2] *= 0.26; }
          else { a[p4] = a[p4] * 0.3 + 42; a[p4 + 1] = a[p4 + 1] * 0.26 + 18; a[p4 + 2] = Math.min(255, a[p4 + 2] * 0.48 + 98); }
        }
        if (ext.hood === 1 && ty > 0 && px >= M.roofL && px <= M.roofR && y >= ty && y <= ty + M.bh * 0.075) {
          const wv = (((px >> 1) + (y >> 1)) & 1) ? 38 : 20;
          a[p4] = wv + l * 36; a[p4 + 1] = wv + l * 38; a[p4 + 2] = wv + l * 44;
        }
      }

      // Наложение винила и наклеек строго по кузову (мимо стёкол и колёсных арок)
      if ((hasVinyl || stickers.length) && window.NDStickers && origLum) {
        const vcn = document.createElement('canvas'); vcn.width = cw2; vcn.height = ch2;
        const vctx = vcn.getContext('2d');
        if (hasVinyl && window.NDStickers.renderVinyl) window.NDStickers.renderVinyl(vctx, M, vinyl, i);
        if (stickers.length && window.NDStickers.renderLayers) window.NDStickers.renderLayers(vctx, M, stickers);
        const vd = vctx.getImageData(0, 0, cw2, ch2).data, wr2 = (M.wr * 1.12) ** 2;
        for (let y = 0; y < ch2; y++) for (let px = 0; px < cw2; px++) {
          const idx = y * cw2 + px, p4 = idx * 4;
          if (vd[p4 + 3] < 24 || a[p4 + 3] < 160) continue;
          if ((px - M.wx1) ** 2 + (y - M.wy) ** 2 < wr2 || (px - M.wx2) ** 2 + (y - M.wy) ** 2 < wr2) continue;
          if (y < M.minY + M.bh * 0.44 && origLum[idx] < 0.34) continue;
          const sh = Math.min(1.22, 0.48 + origLum[idx] * 1.25), al = (vd[p4 + 3] / 255) * 0.94;
          a[p4] = a[p4] * (1 - al) + Math.min(255, vd[p4] * sh) * al;
          a[p4 + 1] = a[p4 + 1] * (1 - al) + Math.min(255, vd[p4 + 1] * sh) * al;
          a[p4 + 2] = a[p4 + 2] * (1 - al) + Math.min(255, vd[p4 + 2] * sh) * al;
        }
      }
      x.putImageData(imgD, 0, 0);
    } catch {}

    // Если выбраны кастомные диски — аккуратно затемняем родные колёса под арками
    if ((ext.rim || 0) > 0) {
      x.save();
      x.globalCompositeOperation = 'source-atop';
      [M.wx1, M.wx2].forEach(wx => {
        x.fillStyle = '#06080d';
        x.beginPath(); x.arc(wx, M.wy, M.wr * 1.03, 0, Math.PI * 2); x.fill();
      });
      x.restore();
    }

    drawHDExterior(x, M, ext, CARS[i]?.t || 'c');
    SPR[k] = { body: cn, M, pad, cw, ch, stockWheelR, stockWheelF };
    SPR_KEYS.push(k);
    return SPR[k];
  }

  const NEO_COLS = [null, '#4da6ff', '#d94c5b', '#a86bf5', '#42d68a', '#f2bd49'];

  function drawCars() {
    CQ.forEach(c => {
      const sp = sprite(c.i, c.col, c.ext, c.isPlayer, c.stickers, c.vinyl);
      const baseX = c.r - c.w, w = c.w, gy = c.gy;
      if (!sp) { m.fillStyle = 'rgba(255,255,255,.08)'; m.fillRect(baseX, gy - w * 0.24, w, w * 0.24); return; }

      const sc = w / sp.cw, fullW = sp.body.width * sc, fullH = sp.body.height * sc;
      const airPx = Math.max(0, (c.z || 0) * (w / 4.4));
      const flatDrop = c.punctured ? (w * 0.016 + Math.sin(RT.T * 48) * 1.2) : 0;
      const ox = baseX - sp.pad * sc, oy = gy - (sp.M.wy + sp.M.wr) * sc - airPx + flatDrop;
      const lowDrop = (((c.ext?.low || 0) * 0.0075 + Math.min(8, c.susLv || 0) * 0.001 + (c.rideH || 0) * 0.003) * w);
      const squatPx = (c.squat || 0) * (w / 180), bouncePx = (c.bounce || 0) * (w / 240);
      const pitch = (c.pitch || 0) + (c.punctured ? 0.022 : 0);

      m.save();

      if ((c.refl || c.wetRefl) && !lowQuality && airPx < 6) {
        m.save(); m.globalAlpha = c.wetRefl ? 0.22 : 0.14; m.translate(0, gy * 2 + 2); m.scale(1, -0.78);
        m.imageSmoothingEnabled = true; m.drawImage(sp.body, ox, oy + lowDrop, fullW, fullH); m.restore();
      }

      const airRatio = Math.min(1, airPx / (w * 0.36));
      const liftShadow = Math.max(0, -pitch * 9) + airRatio * 1.4;
      const shW = w * (0.50 - airRatio * 0.14);
      const sh = m.createRadialGradient(baseX + w * 0.48, gy + 1.5, w * 0.08, baseX + w * 0.5, gy + 1.5, Math.max(10, shW));
      sh.addColorStop(0, `rgba(0,0,0,${Math.max(0.2, 0.86 - liftShadow * 0.28)})`);
      sh.addColorStop(0.68, `rgba(0,0,0,${Math.max(0.08, 0.38 - airRatio * 0.22)})`);
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = sh; m.beginPath(); m.ellipse(baseX + w * 0.48, gy + 1.5, Math.max(10, shW), Math.max(3, w * (0.042 - airRatio * 0.015)), 0, 0, 7); m.fill();

      const neoCol = NEO_COLS[c.ext?.neo || 0];
      if (neoCol && airPx < 14) {
        const ng = m.createRadialGradient(baseX + w * 0.5, gy + 1, 2, baseX + w * 0.5, gy + 1, w * 0.44);
        ng.addColorStop(0, neoCol + '88'); ng.addColorStop(0.55, neoCol + '30'); ng.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = ng; m.beginPath(); m.ellipse(baseX + w * 0.5, gy + 1, w * 0.44, Math.max(5, w * 0.055), 0, 0, 7); m.fill();
      }

      const pivRatio = (airPx > 2) ? 0.5 : (pitch < -0.004 ? 0.12 : 0.5);
      const pivX = ox + (sp.M.wx1 + (sp.M.wx2 - sp.M.wx1) * pivRatio) * sc, pivY = oy + sp.M.wy * sc;

      if (c.hlOn && !c.isDay) {
        m.save(); m.translate(pivX, pivY + lowDrop + squatPx + bouncePx); m.rotate(pitch); m.translate(-pivX, -pivY);
        const hx = ox + sp.M.maxX * sc, hy = oy + sp.M.noseY * sc;
        const hlIdx = c.ext?.hl || 0;
        const hlCol = ['rgba(255,236,188,.26)', 'rgba(155,215,248,.28)', 'rgba(245,215,110,.26)', 'rgba(218,78,90,.28)'][hlIdx];
        const hlMid = ['rgba(255,236,188,.09)', 'rgba(155,215,248,.09)', 'rgba(245,215,110,.09)', 'rgba(218,78,90,.09)'][hlIdx];
        const hlCore = ['rgba(255,246,216,.78)', 'rgba(205,238,255,.82)', 'rgba(255,236,155,.78)', 'rgba(255,145,155,.78)'][hlIdx];
        const gr = m.createLinearGradient(hx, hy, hx + w * 0.84, hy);
        gr.addColorStop(0, hlCol); gr.addColorStop(0.55, hlMid); gr.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = gr; m.beginPath(); m.moveTo(hx, hy - 3); m.lineTo(hx + w * 0.84, hy - w * 0.11); m.lineTo(hx + w * 0.84, hy + w * 0.095); m.lineTo(hx, hy + 4.5); m.closePath(); m.fill();
        // Мягкий блик оптики фары
        const flr = m.createRadialGradient(hx - 2, hy, 0.5, hx - 2, hy, w * 0.048);
        flr.addColorStop(0, hlCore); flr.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = flr; m.beginPath(); m.arc(hx - 2, hy, w * 0.048, 0, Math.PI * 2); m.fill();
        m.restore();
      }

      if (c.chute && c.v > 3) {
        const tx = ox + sp.M.minX * sc, ty = oy + (sp.M.rearBotY - sp.M.bh * 0.14) * sc, chL = w * 0.42;
        m.strokeStyle = '#cfd6e0'; m.lineWidth = 1.2;
        m.beginPath(); m.moveTo(tx, ty); m.lineTo(tx - chL, ty - w * 0.06); m.moveTo(tx, ty); m.lineTo(tx - chL, ty + w * 0.06); m.stroke();
        m.fillStyle = '#9e2634'; m.beginPath(); m.arc(tx - chL, ty, w * 0.075, Math.PI * 0.5, Math.PI * 1.5); m.fill();
      }

      m.save();
      m.translate(pivX, pivY + lowDrop + squatPx + bouncePx);
      m.rotate(pitch);
      m.translate(-pivX, -pivY);

      if (c.flame) {
        const fx = ox + sp.M.minX * sc - 2, fy = oy + (sp.M.rearBotY - sp.M.bh * 0.08) * sc, fl = w * (0.08 + Math.random() * 0.12);
        const fg = m.createLinearGradient(fx, fy, fx - fl, fy); fg.addColorStop(0, '#fff'); fg.addColorStop(0.4, c.nit ? '#5cc8ff' : '#ff9a33'); fg.addColorStop(1, 'rgba(255,80,0,0)');
        m.fillStyle = fg; m.beginPath(); m.moveTo(fx, fy - 3.8); m.lineTo(fx - fl, fy); m.lineTo(fx, fy + 3.8); m.closePath(); m.fill();
      }

      // 1. Рисуем кузов + мягкий металлический блик по верхней кромке
      m.imageSmoothingEnabled = true;
      m.imageSmoothingQuality = 'high';
      m.drawImage(sp.body, ox, oy, fullW, fullH);
      if (!lowQuality) {
        const sheenPhase = ((RT.T * 0.24 + (c.v || 0) * 0.015) % 1.4) - 0.2;
        const sx1 = ox + (sp.M.minX + sp.M.bw * sheenPhase) * sc;
        const sy1 = oy + sp.M.minY * sc;
        const sH = sp.M.bh * sc * 0.42;
        const sW = sp.M.bw * sc * 0.22;
        const shG = m.createLinearGradient(sx1 - sW, sy1, sx1 + sW, sy1 + sH);
        shG.addColorStop(0, 'rgba(255,255,255,0)');
        shG.addColorStop(0.5, 'rgba(255,248,236,0.09)');
        shG.addColorStop(1, 'rgba(255,255,255,0)');
        m.fillStyle = shG;
        m.fillRect(ox + sp.M.minX * sc + sp.M.bw * sc * 0.08, sy1 + 2, sp.M.bw * sc * 0.82, sH);
      }

      if (c.brkOn || c.rev) {
        const tx = ox + sp.M.minX * sc, ty = oy + (sp.M.rearTopY + sp.M.bh * 0.16) * sc;
        const glow = m.createRadialGradient(tx, ty + 2, 1, tx, ty + 2, w * 0.06);
        glow.addColorStop(0, c.rev ? 'rgba(255,255,255,.95)' : 'rgba(240,35,45,.95)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = glow; m.beginPath(); m.arc(tx, ty + 2, w * 0.06, 0, 7); m.fill();
      }

      // 2. Рисуем колёса строго ОДИН раз: при стоке (rim=0) на стоянке в гараже остаётся родной идеальный спрайт,
      // в движении крутятся вырезанные родные диски; при rim>0 — выбранные диски pack1.png ровно по центру арок
      const rimIdx = c.ext?.rim || 0;
      const spin = c.spin || 0;
      const needWheelOverlay = rimIdx > 0 || Math.abs(spin) > 0.02 || c.punctured;

      if (needWheelOverlay) {
        const wRadius = sp.M.wr * sc * 1.015;
        const wDiam = wRadius * 2;
        const drive = CARS[c.i]?.drive || 'rwd';
        const loadSquish = Math.min(0.055, Math.max(0, squatPx * 0.014));

        const drawWheelUnit = (wx, isRear) => {
          const cx = ox + wx * sc;
          const cy = oy + sp.M.wy * sc;
          const isDriven = (drive === 'awd') || (drive === 'rwd' && isRear) || (drive === 'fwd' && !isRear);
          const isFlat = c.punctured && !isRear;
          const syScale = isFlat ? 0.84 : (isDriven ? (1 - loadSquish) : 1);
          const sxScale = isFlat ? 1.06 : 1;
          const wheelImg = rimIdx > 0
            ? getWheelSprite(rimIdx, sp.M.stockTone, c.i)
            : (isRear ? sp.stockWheelR : sp.stockWheelF);

          m.save();
          m.translate(cx, cy + (1 - syScale) * wRadius * 0.65);
          m.scale(sxScale, syScale);

          // Подложка арки и тень шины для чёткой посадки колеса
          m.fillStyle = '#080a0f';
          m.beginPath(); m.arc(0, 0, wRadius * 0.99, 0, Math.PI * 2); m.fill();

          m.save();
          m.rotate(spin);
          m.imageSmoothingEnabled = true;
          m.imageSmoothingQuality = 'high';
          m.drawImage(wheelImg, -wRadius, -wRadius, wDiam, wDiam);
          m.restore();

          // Мягкий объёмный блик сверху на хроме/резине (не крутится вместе с диском!)
          const rimG = m.createLinearGradient(0, -wRadius, 0, wRadius);
          rimG.addColorStop(0, 'rgba(255,255,255,0.14)');
          rimG.addColorStop(0.45, 'rgba(255,255,255,0)');
          rimG.addColorStop(1, 'rgba(0,0,0,0.34)');
          m.fillStyle = rimG;
          m.beginPath(); m.arc(0, 0, wRadius * 0.96, 0, Math.PI * 2); m.fill();

          if ((c.brkLv || 0) > 0 && rimIdx > 0) {
            m.fillStyle = c.brkOn && (c.v || 0) > 15 ? '#ff7b3a' : (c.brkLv >= 4 ? '#d99a38' : '#b82838');
            rrect(m, -wRadius * 0.46, -wRadius * 0.20, wRadius * 0.15, wRadius * 0.38, 2);
            m.fill();
          }
          m.restore();
        };

        drawWheelUnit(sp.M.wx1, true);
        drawWheelUnit(sp.M.wx2, false);
      }

      m.restore();
      m.restore();
    });
    CQ.length = 0;
  }

  // ===== ГАРАЖ С 4 АТМОСФЕРАМИ, АВТОМАСТЕРСКАЯ И ДИНОСТЕНД =====
  function buildStageCanvas(w, h, mode, themeId = 'box') {
    const sc = lowQuality ? 1.5 : 2.5, oc = document.createElement('canvas');
    oc.width = Math.round(w * sc); oc.height = Math.round(h * sc);
    const x = oc.getContext('2d'); x.setTransform(sc, 0, 0, sc, 0, 0);
    const flY = h * 0.74;
    const th = GARAGE_THEMES.find(t => t.id === themeId) || GARAGE_THEMES[0] || {
      id: 'box', wall: ['#090b11', '#141720', '#0d1017'], floor: ['#181d28', '#11151e', '#090b10'], acc: '#9e2634', lamp: 'rgba(220,230,248,.13)'
    };

    const wallG = x.createLinearGradient(0, 0, 0, flY);
    if (mode === 'garage') {
      wallG.addColorStop(0, th.wall[0]); wallG.addColorStop(0.55, th.wall[1]); wallG.addColorStop(1, th.wall[2]);
    } else if (mode === 'workshop') {
      wallG.addColorStop(0, '#0b0c12'); wallG.addColorStop(0.55, '#171923'); wallG.addColorStop(1, '#11131b');
    } else {
      wallG.addColorStop(0, '#080a10'); wallG.addColorStop(0.6, '#121621'); wallG.addColorStop(1, '#0d1018');
    }
    x.fillStyle = wallG; x.fillRect(0, 0, w, flY);

    x.strokeStyle = 'rgba(255,255,255,.038)'; x.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const px = (w / 8) * i;
      x.beginPath(); x.moveTo(px, h * 0.08); x.lineTo(px, flY); x.stroke();
    }
    x.fillStyle = '#0a0c12'; x.fillRect(0, 0, w, h * 0.085);

    const lampCol = mode === 'workshop' ? 'rgba(217,154,56,.15)' : th.lamp;
    const beam = x.createRadialGradient(w * 0.5, h * 0.09, 6, w * 0.5, h * 0.45, w * 0.52);
    beam.addColorStop(0, lampCol); beam.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = beam; x.fillRect(0, h * 0.08, w, flY - h * 0.08);

    x.fillStyle = mode === 'workshop' ? '#e0b05c' : (themeId === 'club' ? '#9fd2ff' : (themeId === 'bunker' ? '#e05868' : '#dce4f2'));
    rrect(x, w * 0.30, h * 0.082, w * 0.40, 3, 2); x.fill();

    if (mode === 'garage') {
      if (themeId === 'loft') {
        // Тёплый лофт с арочными окнами и кирпичными колоннами
        [0.06, 0.78].forEach(fx => {
          x.fillStyle = '#1b141c'; x.fillRect(w * fx, h * 0.14, w * 0.16, flY - h * 0.14);
          x.strokeStyle = 'rgba(217,154,56,.28)'; x.lineWidth = 1.4; x.strokeRect(w * fx, h * 0.14, w * 0.16, flY - h * 0.14);
          for (let r = h * 0.20; r < flY - 8; r += 14) {
            x.fillStyle = 'rgba(240,185,95,.09)'; x.fillRect(w * fx + 4, r, w * 0.16 - 8, 8);
          }
        });
      } else if (themeId === 'club') {
        // Стрит-шоурум со светящимися горизонтальными полосами
        [0.24, 0.42, 0.60].forEach(fy => {
          x.fillStyle = 'rgba(82,165,224,.18)'; x.fillRect(w * 0.04, h * fy, w * 0.92, 2);
        });
      } else if (themeId === 'bunker') {
        // Бункер Синдиката с багровыми колоннами
        [0.10, 0.88].forEach(fx => {
          x.fillStyle = '#140b0e'; x.fillRect(w * fx, h * 0.08, w * 0.04, flY - h * 0.08);
          x.fillStyle = '#c93446'; x.fillRect(w * fx + w * 0.018, h * 0.10, 2, flY - h * 0.12);
        });
      }

      const gx = w * 0.22, gw = w * 0.56, gy = h * 0.16, gh = flY - gy;
      x.fillStyle = 'rgba(10,12,18,.68)'; x.fillRect(gx, gy, gw, gh);
      x.strokeStyle = themeId === 'box' ? '#232a3b' : th.acc + '66'; x.lineWidth = 1.5; x.strokeRect(gx, gy, gw, gh);
      x.strokeStyle = 'rgba(255,255,255,.025)'; x.lineWidth = 1;
      for (let r = gy + 12; r < flY; r += 12) { x.beginPath(); x.moveTo(gx, r); x.lineTo(gx + gw, r); x.stroke(); }

      const signMap = { box: 'GARAGE', loft: 'NIGHT LOFT', club: 'SHOWROOM', bunker: 'SYNDICATE' };
      const signTxt = signMap[themeId] || 'GARAGE';
      const nx = w * 0.36, ny = h * 0.19, nw = w * 0.28, nh = h * 0.115;
      x.fillStyle = '#0e0c12'; rrect(x, nx, ny, nw, nh, 5); x.fill();
      x.strokeStyle = th.acc; x.lineWidth = 1.6; x.stroke();
      x.fillStyle = '#eef2fa'; x.font = `700 ${Math.max(10, Math.round(w * 0.028))}px "JetBrains Mono",monospace`;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(signTxt, nx + nw * 0.5, ny + nh * 0.54);
    } else if (mode === 'workshop') {
      // Две колонны гидравлического подъёмника с предупреждающими полосами
      [w * 0.22, w * 0.755].forEach(lx => {
        x.fillStyle = '#252c3b'; x.fillRect(lx, h * 0.12, w * 0.025, flY - h * 0.12);
        x.fillStyle = '#c9882c'; x.fillRect(lx, flY - 22, w * 0.025, 7);
        x.fillStyle = '#141822'; x.fillRect(lx - 4, flY - 4, w * 0.025 + 8, 5);
      });
      // Перфорированная доска с инструментами слева + стеллаж
      x.fillStyle = '#131722'; x.fillRect(w * 0.03, h * 0.20, w * 0.16, h * 0.26);
      x.strokeStyle = '#2f384d'; x.lineWidth = 1.4; x.strokeRect(w * 0.03, h * 0.20, w * 0.16, h * 0.26);
      x.strokeStyle = '#9aa6bd'; x.lineWidth = 2;
      for (let t = 0; t < 5; t++) {
        const tx = w * 0.048 + t * (w * 0.026);
        x.beginPath(); x.moveTo(tx, h * 0.24); x.lineTo(tx, h * 0.34 + (t % 2) * 8); x.stroke();
      }
      // Бочки с маслом и стопка шин
      x.fillStyle = '#1c3a57'; rrect(x, w * 0.035, flY - 34, w * 0.055, 34, 3); x.fill();
      x.fillStyle = '#d99a38'; x.fillRect(w * 0.035, flY - 22, w * 0.055, 4);
      for (let ti = 0; ti < 3; ti++) {
        x.fillStyle = '#0e1118'; rrect(x, w * 0.10, flY - 10 - ti * 8, w * 0.08, 7, 2); x.fill();
        x.strokeStyle = '#272f42'; x.lineWidth = 1; x.stroke();
      }
      // Красный верстак-шкаф с выдвижными ящиками справа
      const cg = x.createLinearGradient(w * 0.81, 0, w * 0.96, 0);
      cg.addColorStop(0, '#7d1e29'); cg.addColorStop(1, '#4a1018');
      x.fillStyle = cg; rrect(x, w * 0.81, h * 0.45, w * 0.15, flY - h * 0.45, 3); x.fill();
      x.strokeStyle = '#cfd6e4'; x.lineWidth = 1;
      for (let d = 1; d <= 4; d++) {
        const dy = h * 0.45 + d * ((flY - h * 0.45) / 5);
        x.beginPath(); x.moveTo(w * 0.85, dy - 3); x.lineTo(w * 0.92, dy - 3); x.stroke();
      }
      // Вывеска WORKSHOP
      const nx = w * 0.35, ny = h * 0.16, nw = w * 0.30, nh = h * 0.11;
      x.fillStyle = '#15120e'; rrect(x, nx, ny, nw, nh, 5); x.fill();
      x.strokeStyle = '#d99a38'; x.lineWidth = 1.6; x.stroke();
      x.fillStyle = '#f2d08a'; x.font = `700 ${Math.max(10, Math.round(w * 0.029))}px "JetBrains Mono",monospace`;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('WORKSHOP', nx + nw * 0.5, ny + nh * 0.54);
    } else {
      x.fillStyle = '#1d2331'; x.fillRect(w * 0.84, h * 0.46, w * 0.12, flY - h * 0.46);
      x.strokeStyle = '#d99a38'; x.lineWidth = 1.5; x.strokeRect(w * 0.84, h * 0.46, w * 0.12, flY - h * 0.46);
    }

    const fl = x.createLinearGradient(0, flY, 0, h);
    fl.addColorStop(0, mode === 'garage' ? th.floor[0] : '#181d28');
    fl.addColorStop(0.45, mode === 'garage' ? th.floor[1] : '#11151e');
    fl.addColorStop(1, mode === 'garage' ? th.floor[2] : '#090b10');
    x.fillStyle = fl; x.fillRect(0, flY, w, h - flY);
    x.fillStyle = mode === 'garage' ? (th.acc + '55') : '#272f42'; x.fillRect(0, flY, w, 1.5);

    if (mode === 'workshop') {
      x.fillStyle = '#0d1017'; rrect(x, w * 0.18, h * 0.815, w * 0.64, h * 0.05, 4); x.fill();
      x.strokeStyle = 'rgba(217,154,56,.45)'; x.lineWidth = 1.4; x.stroke();
    } else {
      x.strokeStyle = mode === 'garage' ? (th.acc + '66') : 'rgba(217,154,56,.32)';
      x.lineWidth = 1.6;
      x.beginPath(); x.ellipse(w * 0.5, h * 0.835, w * 0.39, h * 0.08, 0, 0, 7); x.stroke();
    }
    // ===== Реалистичный слой: бетон, стеновые панели, светильники, глянцевый пол с отражениями, оборудование =====
    {
      let sd = 4242;
      const rnd = () => (sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296;
      const LC = { box: '222,234,255', loft: '255,200,125', club: '140,210,255', bunker: '255,115,135' }[themeId] || '222,234,255';
      const wallTop = h * 0.085;
      // бетонная фактура
      for (let i = 0, n = lowQuality ? 700 : 2600; i < n; i++) {
        const px = rnd() * w, py = wallTop + rnd() * (flY - wallTop), s2 = 0.6 + rnd() * 1.5;
        x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.08)';
        x.fillRect(px, py, s2, s2);
      }
      // панели стены: вертикальные швы с фаской
      const pw = w / 6;
      for (let i = 0; i <= 6; i++) {
        const px = i * pw, g = x.createLinearGradient(px - 2.5, 0, px + 2.5, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,.38)'); g.addColorStop(0.55, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(px - 2.5, wallTop, 5, flY - wallTop);
      }
      // цоколь и потолочная балка
      x.fillStyle = 'rgba(0,0,0,.30)'; x.fillRect(0, flY - h * 0.055, w, h * 0.055);
      x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(0, flY - h * 0.055, w, 1);
      const beam2 = x.createLinearGradient(0, 0, 0, wallTop);
      beam2.addColorStop(0, '#05060a'); beam2.addColorStop(1, '#10131b'); x.fillStyle = beam2; x.fillRect(0, 0, w, wallTop);
      x.strokeStyle = 'rgba(150,162,184,.28)'; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(0, wallTop * 0.35); x.lineTo(w, wallTop * 0.35); x.stroke();
      x.beginPath(); x.moveTo(0, wallTop * 0.7); x.lineTo(w, wallTop * 0.7); x.stroke();
      // роллета слева
      const sx0 = w * 0.02, sw0 = w * 0.115, sy0 = h * 0.22;
      const rg = x.createLinearGradient(sx0, 0, sx0 + sw0, 0);
      rg.addColorStop(0, '#151a25'); rg.addColorStop(0.5, '#222a3a'); rg.addColorStop(1, '#141924');
      x.fillStyle = rg; x.fillRect(sx0, sy0, sw0, flY - sy0 - h * 0.055);
      x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1;
      for (let yy = sy0 + 4; yy < flY - h * 0.06; yy += 5) { x.beginPath(); x.moveTo(sx0, yy); x.lineTo(sx0 + sw0, yy); x.stroke(); }
      x.strokeStyle = 'rgba(255,255,255,.08)'; x.strokeRect(sx0, sy0, sw0, flY - sy0 - h * 0.055);
      x.fillStyle = '#6a7285'; x.fillRect(sx0 + sw0 * 0.42, flY - h * 0.1, sw0 * 0.16, 3);
      // перфорированная панель с инструментами справа
      const px0 = w * 0.865, pw0 = w * 0.12, py0 = h * 0.17, ph0 = h * 0.26;
      x.fillStyle = 'rgba(20,24,34,.85)'; rrect(x, px0, py0, pw0, ph0, 3); x.fill();
      x.fillStyle = 'rgba(255,255,255,.05)';
      for (let gx = 0; gx < 7; gx++) for (let gy = 0; gy < 9; gy++) x.fillRect(px0 + 5 + gx * (pw0 - 10) / 6, py0 + 5 + gy * (ph0 - 10) / 8, 1.2, 1.2);
      x.strokeStyle = '#aab3c4'; x.lineWidth = 1.6;
      x.beginPath(); x.moveTo(px0 + pw0 * 0.2, py0 + 8); x.lineTo(px0 + pw0 * 0.2, py0 + ph0 * 0.5);
      x.moveTo(px0 + pw0 * 0.42, py0 + 8); x.lineTo(px0 + pw0 * 0.42, py0 + ph0 * 0.4); x.stroke();
      x.fillStyle = '#b8323f'; x.fillRect(px0 + pw0 * 0.58, py0 + 8, 5, ph0 * 0.46);
      x.fillStyle = '#d99a38'; x.fillRect(px0 + pw0 * 0.76, py0 + 8, 5, ph0 * 0.34);
      // светильники и конусы света
      for (const fx of [0.22, 0.5, 0.78]) {
        const cx = w * fx, cone = x.createLinearGradient(0, wallTop, 0, flY);
        cone.addColorStop(0, `rgba(${LC},.20)`); cone.addColorStop(1, `rgba(${LC},0)`);
        x.fillStyle = cone; x.beginPath(); x.moveTo(cx - w * 0.07, wallTop); x.lineTo(cx + w * 0.07, wallTop); x.lineTo(cx + w * 0.2, flY); x.lineTo(cx - w * 0.2, flY); x.closePath(); x.fill();
        const gl2 = x.createRadialGradient(cx, wallTop * 0.9, 1, cx, wallTop * 0.9, w * 0.09);
        gl2.addColorStop(0, `rgba(${LC},.55)`); gl2.addColorStop(1, `rgba(${LC},0)`); x.fillStyle = gl2; x.fillRect(cx - w * 0.1, 0, w * 0.2, wallTop * 3.2);
        x.fillStyle = '#f2f7ff'; rrect(x, cx - w * 0.07, wallTop * 0.62, w * 0.14, 3.5, 1.6); x.fill();
      }
      // пол: глянцевое покрытие, отражения ламп, швы плит
      const fh = h - flY;
      for (const fx of [0.22, 0.5, 0.78]) {
        const cx = w * fx, rf = x.createRadialGradient(cx, flY + fh * 0.30, 1, cx, flY + fh * 0.30, w * 0.2);
        rf.addColorStop(0, `rgba(${LC},.20)`); rf.addColorStop(1, `rgba(${LC},0)`);
        x.save(); x.translate(cx, flY + fh * 0.30); x.scale(1, 0.32); x.translate(-cx, -(flY + fh * 0.30));
        x.fillStyle = rf; x.fillRect(cx - w * 0.2, flY - fh * 2, w * 0.4, fh * 6); x.restore();
      }
      x.strokeStyle = 'rgba(0,0,0,.30)'; x.lineWidth = 1;
      const vx = w * 0.5, vy = flY - h * 0.22;
      for (let i = -6; i <= 6; i++) { x.beginPath(); x.moveTo(vx + i * w * 0.012, flY); x.lineTo(vx + i * w * 0.2, h); x.stroke(); }
      for (let j = 1; j <= 4; j++) { const yy = flY + fh * Math.pow(j / 4, 1.6); x.strokeStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.moveTo(0, yy); x.lineTo(w, yy); x.stroke(); }
      // предупреждающая полоса у стены
      for (let sx = 0; sx < w; sx += 14) { x.fillStyle = (sx / 14) % 2 ? 'rgba(217,170,50,.38)' : 'rgba(10,10,10,.5)'; x.beginPath(); x.moveTo(sx, flY + 2.5); x.lineTo(sx + 8, flY + 2.5); x.lineTo(sx + 6, flY + 5.5); x.lineTo(sx - 2, flY + 5.5); x.closePath(); x.fill(); }
      // затемнение в стыке стены и пола
      const ao = x.createLinearGradient(0, flY - h * 0.07, 0, flY + h * 0.03);
      ao.addColorStop(0, 'rgba(0,0,0,0)'); ao.addColorStop(0.7, 'rgba(0,0,0,.40)'); ao.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = ao; x.fillRect(0, flY - h * 0.07, w, h * 0.10);
      // виньетка
      const vg = x.createRadialGradient(w * 0.5, h * 0.55, w * 0.2, w * 0.5, h * 0.55, w * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.50)'); x.fillStyle = vg; x.fillRect(0, 0, w, h);
    }
    return oc;
  }

  function drawGarageOrDyno(w, h, mode) {
    const themeId = S.garageTheme || 'box';
    const key = Math.round(w) + '_' + Math.round(h) + '_' + mode + '_' + themeId + '_' + (lowQuality ? 1 : 0);
    if (bgKey !== key || !bgCache) { bgCache = buildStageCanvas(w, h, mode, themeId); bgKey = key; }
    m.drawImage(bgCache, 0, 0, w, h);
    const flY = h * 0.74;

    if (mode === 'workshop') {
      // Живая анимация работы механиков в мастерской
      const t = RT.T || 0;
      // 1. Механик справа у верстака крутит ключ и настраивает узел
      const mx1 = w * 0.855, my1 = flY;
      const armAng = Math.sin(t * 4.2) * 0.42;
      m.save();
      m.fillStyle = 'rgba(0,0,0,0.4)'; m.beginPath(); m.ellipse(mx1, my1 + 2, 11, 3.5, 0, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#1f293b'; m.fillRect(mx1 - 6, my1 - 36, 12, 22); // комбинезон
      m.fillStyle = '#151c29'; m.fillRect(mx1 - 5, my1 - 14, 4, 14); m.fillRect(mx1 + 1, my1 - 14, 4, 14);
      m.fillStyle = '#d6b496'; m.beginPath(); m.arc(mx1, my1 - 42, 5.5, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#b83242'; m.fillRect(mx1 - 6, my1 - 48, 12, 3.5); // кепка
      // Рука с гаечным ключом
      m.translate(mx1 - 5, my1 - 30); m.rotate(-0.4 + armAng);
      m.strokeStyle = '#303e56'; m.lineWidth = 3.5; m.beginPath(); m.moveTo(0, 0); m.lineTo(-10, 6); m.stroke();
      m.strokeStyle = '#cbd5e1'; m.lineWidth = 2; m.beginPath(); m.moveTo(-10, 6); m.lineTo(-16, 10); m.stroke();
      m.restore();

      // 2. Механик слева у инструментальной стойки — периодическая сварка с мягкими искрами
      const mx2 = w * 0.145, my2 = flY;
      const weldPulse = (t % 3.2) < 0.55;
      m.save();
      m.fillStyle = 'rgba(0,0,0,0.38)'; m.beginPath(); m.ellipse(mx2, my2 + 2, 10, 3, 0, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#243044'; m.fillRect(mx2 - 5.5, my2 - 34, 11, 20);
      m.fillStyle = '#151c29'; m.fillRect(mx2 - 4.5, my2 - 14, 4, 14); m.fillRect(mx2 + 0.5, my2 - 14, 4, 14);
      m.fillStyle = '#1a202c'; m.beginPath(); m.arc(mx2, my2 - 40, 5.8, 0, Math.PI * 2); m.fill(); // маска сварщика
      if (weldPulse) {
        const spX = mx2 + 11, spY = my2 - 22;
        const wg = m.createRadialGradient(spX, spY, 1, spX, spY, 22);
        wg.addColorStop(0, 'rgba(255,244,210,0.85)'); wg.addColorStop(0.4, 'rgba(245,165,65,0.35)'); wg.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = wg; m.beginPath(); m.arc(spX, spY, 22, 0, Math.PI * 2); m.fill();
        m.fillStyle = '#ffe082';
        for (let k = 0; k < 5; k++) {
          const ang = -1.2 + Math.random() * 2.4, d2 = 5 + Math.random() * 14;
          m.fillRect(spX + Math.cos(ang) * d2, spY + Math.sin(ang) * d2, 2, 2);
        }
      }
      m.restore();

      // 3. Диагностический экран с живым графиком на задней стене
      const dx = w * 0.785, dy = h * 0.21, dw = w * 0.16, dh = h * 0.16;
      m.fillStyle = '#0a0e16'; rrect(m, dx, dy, dw, dh, 4); m.fill();
      m.strokeStyle = '#33405a'; m.lineWidth = 1.2; m.stroke();
      m.strokeStyle = '#3fb977'; m.lineWidth = 1.4; m.beginPath();
      for (let i = 0; i <= 14; i++) {
        const px = dx + 4 + (i / 14) * (dw - 8);
        const py = dy + dh * 0.55 + Math.sin(t * 4.5 + i * 0.7) * (dh * 0.22);
        i === 0 ? m.moveTo(px, py) : m.lineTo(px, py);
      }
      m.stroke();
    } else if (mode === 'garage' && !lowQuality) {
      // Мягкие пылинки в свете лампы гаража
      const t = RT.T || 0;
      m.fillStyle = 'rgba(240,232,215,0.22)';
      for (let k = 0; k < 10; k++) {
        const px = w * 0.26 + ((hs(k * 7.1) * w * 0.48 + t * (4 + k % 3)) % (w * 0.48));
        const py = h * 0.12 + ((hs(k * 13.3) * (flY - h * 0.18) + Math.sin(t + k) * 6) % (flY - h * 0.18));
        m.beginPath(); m.arc(px, py, 1.1, 0, Math.PI * 2); m.fill();
      }
    }

    if (mode === 'dyno') {
      const dy = RT.dy, ry = h * 0.815;
      m.fillStyle = '#080a0f'; m.fillRect(w * 0.19, ry - 4, w * 0.62, 14);
      [w * 0.33, w * 0.67].forEach(rx => {
        const rg = m.createLinearGradient(0, ry - 2, 0, ry + 8); rg.addColorStop(0, '#9aa6ba'); rg.addColorStop(1, '#1c212b');
        m.fillStyle = rg; m.fillRect(rx - w * 0.065, ry - 2, w * 0.13, 10);
      });
      m.strokeStyle = '#d99a38'; m.lineWidth = 2; m.beginPath(); m.moveTo(w * 0.15, h * 0.84); m.lineTo(w * 0.26, h * 0.74); m.moveTo(w * 0.85, h * 0.84); m.lineTo(w * 0.74, h * 0.74); m.stroke();
      m.fillStyle = '#0a0d14'; m.fillRect(w * 0.04, h * 0.18, w * 0.21, h * 0.22); m.strokeStyle = '#3c4559'; m.lineWidth = 1.5; m.strokeRect(w * 0.04, h * 0.18, w * 0.21, h * 0.22);
      m.fillStyle = '#3fb977'; m.font = `700 ${Math.max(8, Math.round(w * 0.018))}px "JetBrains Mono",monospace`; m.textAlign = 'left'; m.fillText('DYNOJET PRO', w * 0.052, h * 0.245);
      m.fillStyle = '#d99a38'; m.fillText(`RPM  ${Math.round(dy.rpm)}`, w * 0.052, h * 0.31);
      m.fillStyle = '#52a5e0'; m.fillText(`BST  +${dy.boost.toFixed(2)}b`, w * 0.052, h * 0.37);
    }
  }

  // ===== 2.5D ДРАГ-ТРАССА =====
  const SKY_TOD = {
    1: ['#245ea6', '#5c9ad6', '#c6e0f7'], 2: ['#1c1429', '#8c3b43', '#e69b50'],
    3: ['#161e36', '#4c567a', '#e0a28e'], 4: ['#070912', '#111626', '#20263b']
  };

  function drawRaceBG(w, h, camM, dk, tod, wet, snow, meV) {
    const D = DIST[dk] || DIST[0], biome = D.biome, isNight = tod === 4, isDay = tod === 1;
    const roadTop = h * 0.56, roadBot = h * 0.905, ppm = w / 18.5;
    const toX = xm => w * 0.52 + (xm - camM) * ppm;
    const skyPal = snow && !isDay ? ['#0a111f', '#1c2b42', '#4c6582'] : (SKY_TOD[tod] || SKY_TOD[4]);

    const skyG = m.createLinearGradient(0, 0, 0, roadTop);
    skyG.addColorStop(0, skyPal[0]); skyG.addColorStop(0.58, skyPal[1]); skyG.addColorStop(1, skyPal[2]);
    m.fillStyle = skyG; m.fillRect(0, 0, w, roadTop);

    if (isNight && !snow) {
      m.fillStyle = 'rgba(235,235,248,.68)';
      for (let k = 0; k < 28; k++) if (hs(k + RT.T * 0.35) > 0.28) m.fillRect(hs(k) * w, hs(k + 9) * h * 0.32, 1.5, 1.5);
    }
    const sx = w * 0.78, sy = h * (tod === 2 ? 0.38 : 0.18), sr = h * (tod === 2 ? 0.11 : 0.07);
    const sg = m.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 3);
    sg.addColorStop(0, isNight ? 'rgba(225,220,245,.26)' : 'rgba(255,225,170,.42)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = sg; m.beginPath(); m.arc(sx, sy, sr * 3, 0, 7); m.fill();
    m.fillStyle = isNight ? '#eae8f5' : '#fff2cf'; m.beginPath(); m.arc(sx, sy, sr, 0, 7); m.fill();

    const sil1 = snow ? '#526a85' : (isDay ? '#476180' : '#181d2e');
    const sil2 = snow ? '#2e4157' : (isDay ? '#2c3f57' : '#101421');
    if (biome === 'mountain') {
      const drawPeaks = (sp, base, amp, col, cap) => {
        const step = w * 0.20, off = camM * sp, i0 = Math.floor(off / step) - 1;
        m.fillStyle = col; m.beginPath(); m.moveTo(-20, base);
        for (let i = i0; i <= i0 + w / step + 3; i++) {
          const px = i * step - off, ph = (amp * (0.55 + hs(i * 4.3) * 0.65)) * h;
          m.lineTo(px, base - ph); m.lineTo(px + step * 0.5, base - ph * 0.32);
        }
        m.lineTo(w + 40, base); m.closePath(); m.fill();
        if (cap && snow) {
          m.fillStyle = 'rgba(232,244,255,.78)';
          for (let i = i0; i <= i0 + w / step + 3; i++) {
            const px = i * step - off, ph = (amp * (0.55 + hs(i * 4.3) * 0.65)) * h;
            m.beginPath(); m.moveTo(px, base - ph); m.lineTo(px + step * 0.16, base - ph * 0.72); m.lineTo(px - step * 0.12, base - ph * 0.76); m.closePath(); m.fill();
          }
        }
      };
      drawPeaks(2.2, roadTop, 0.42, sil1, true); drawPeaks(6, roadTop, 0.26, sil2, false);
    } else if (biome === 'coast') {
      const seaTop = h * 0.41, seaG = m.createLinearGradient(0, seaTop, 0, roadTop);
      seaG.addColorStop(0, isDay ? '#1e6ca8' : '#3a2338'); seaG.addColorStop(1, isDay ? '#174f7d' : '#141829');
      m.fillStyle = seaG; m.fillRect(0, seaTop, w, roadTop - seaTop);
    } else {
      const drawCityLayer = (sp, yb, mh, xh, col, win, sd) => {
        const step = w * 0.072, off = camM * sp, i0 = Math.floor(off / step) - 1;
        for (let i = i0; i < i0 + w / step + 3; i++) {
          const x = i * step - off, hh = (mh + hs(i + sd) * (xh - mh)) * h, bw = step * (0.72 + hs(i * 3 + sd) * 0.24);
          m.fillStyle = col; m.fillRect(x, yb - hh, bw, hh);
          if (snow) { m.fillStyle = 'rgba(232,244,255,.65)'; m.fillRect(x, yb - hh, bw, 3); }
          m.fillStyle = 'rgba(0,0,0,.3)'; m.fillRect(x + bw - 5, yb - hh, 5, hh);
          if (win) {
            m.fillStyle = 'rgba(235,205,130,.50)';
            for (let wy = yb - hh + 6; wy < yb - 6; wy += 10) for (let wx = x + 3; wx < x + bw - 7; wx += 7)
              if (hs(i * 71 + wy + wx * 5 + sd) > 0.65) m.fillRect(wx, wy, 2.5, 3.5);
          }
        }
      };
      drawCityLayer(4.5, roadTop, 0.13, 0.30, sil1, 0, 1); drawCityLayer(12, roadTop, 0.10, 0.24, sil2, 1, 7);
    }

    const scStep = w * 0.24, scOff = camM * 22, s0 = Math.floor(scOff / scStep) - 1;
    for (let i = s0; i < s0 + w / scStep + 3; i++) {
      const x = i * scStep - scOff, r = hs(i * 3.7 + dk);
      if (biome === 'docks') { m.fillStyle = ['#6e2b33', '#274a6e', '#595826'][Math.floor(r * 3)]; m.fillRect(x, roadTop - 24, w * 0.13, 24); }
      else if (biome === 'ind') { m.fillStyle = '#181822'; m.fillRect(x + 8, roadTop - 44, 10, 44); m.fillStyle = '#d9822b'; m.fillRect(x + 8, roadTop - 36, 10, 3); }
      else if (biome === 'airport') { m.fillStyle = sil2; m.beginPath(); m.arc(x + 36, roadTop, 30, Math.PI, 0); m.fill(); }
      else if (biome === 'arena') { m.fillStyle = '#1c1f2e'; m.fillRect(x, roadTop - 26, w * 0.2, 26); m.fillStyle = '#d99a38'; m.fillRect(x + 6, roadTop - 30, 14, 3); }
      else if (biome === 'mountain' || biome === 'coast') {
        m.fillStyle = snow ? '#2a4a4e' : (biome === 'coast' ? '#2c6b42' : '#1e4a32');
        m.beginPath(); m.arc(x + 18, roadTop - 16, 14, 0, 7); m.fill();
        if (snow) { m.fillStyle = 'rgba(235,246,255,.85)'; m.beginPath(); m.arc(x + 16, roadTop - 20, 9, Math.PI, 0); m.fill(); }
      }

      if (!isDay) {
        const px = x + scStep * 0.52;
        m.fillStyle = '#2c3342'; m.fillRect(px, roadTop - 52, 2.5, 52); m.fillRect(px, roadTop - 52, 10, 2);
        const lCol = D.ct?.lamp || '#ffd98a';
        m.fillStyle = lCol; m.beginPath(); m.arc(px + 9, roadTop - 50, 2.5, 0, 7); m.fill();
        if (!lowQuality) {
          const cg = m.createLinearGradient(px + 9, roadTop - 48, px + 9, roadTop + 26);
          cg.addColorStop(0, snow ? 'rgba(210,235,255,.20)' : 'rgba(255,220,150,.16)'); cg.addColorStop(1, 'rgba(255,220,150,0)');
          m.fillStyle = cg; m.beginPath(); m.moveTo(px + 6, roadTop - 48); m.lineTo(px + 12, roadTop - 48); m.lineTo(px + 34, roadTop + 26); m.lineTo(px - 16, roadTop + 26); m.closePath(); m.fill();
        }
      }
    }

    const segPx = 10, elevPx = xm => -trackElevation(dk, xm).y * 1.35;
    for (let px = 0; px < w; px += segPx) {
      const xm = camM + (px - w * 0.52) / ppm, dy = elevPx(xm), bIdx = Math.floor(xm / 1.4);
      m.fillStyle = snow ? '#d8e8f8' : '#0d1017'; m.fillRect(px, roadTop - 11 + dy, segPx + 1, 3.5);
      m.fillStyle = ((bIdx & 1) === 0) ? (snow ? '#4692cc' : '#9e2634') : '#e8eff8'; m.fillRect(px, roadTop - 7.5 + dy, segPx + 1, 7.5);
    }

    m.save();
    m.beginPath(); m.moveTo(0, roadBot);
    for (let px = 0; px <= w + segPx; px += segPx) { const xm = camM + (px - w * 0.52) / ppm; m.lineTo(px, roadTop + elevPx(xm)); }
    m.lineTo(w, roadBot); m.closePath(); m.clip();

    m.save(); m.translate(-(camM * ppm) % 192, roadTop - 22);
    m.fillStyle = getAsphaltPattern(isNight || wet, snow); m.fillRect(-192, 0, w + 384, roadBot - roadTop + 56); m.restore();

    const roadDepth = m.createLinearGradient(0, roadTop, 0, roadBot);
    roadDepth.addColorStop(0, 'rgba(0,0,0,.36)');
    roadDepth.addColorStop(0.45, 'rgba(255,255,255,.03)');
    roadDepth.addColorStop(1, 'rgba(0,0,0,.20)');
    m.fillStyle = roadDepth; m.fillRect(0, roadTop - 16, w, roadBot - roadTop + 32);

    if (wet || snow || biome === 'coast') {
      const refG = m.createLinearGradient(0, roadTop, 0, roadBot);
      refG.addColorStop(0, snow ? 'rgba(210,235,255,.16)' : (wet ? 'rgba(92,158,218,.18)' : 'rgba(255,190,120,.08)'));
      refG.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = refG; m.fillRect(0, roadTop - 16, w, roadBot - roadTop + 32);
    }

    for (const [za, zb, zType] of D.zones) {
      const x1 = Math.max(0, toX(za)), x2 = Math.min(w, toX(zb)); if (x2 <= x1) continue;
      if (zType === 'puddle') { m.fillStyle = 'rgba(72,152,212,.26)'; m.fillRect(x1, roadTop - 16, x2 - x1, roadBot - roadTop + 32); }
      else if (zType === 'snow') { m.fillStyle = 'rgba(220,238,255,.22)'; m.fillRect(x1, roadTop - 16, x2 - x1, roadBot - roadTop + 32); }
      else if (zType === 'ice') { m.fillStyle = 'rgba(130,210,255,.26)'; m.fillRect(x1, roadTop - 16, x2 - x1, roadBot - roadTop + 32); }
      else if (zType === 'gravel') { m.fillStyle = 'rgba(138,118,92,.28)'; m.fillRect(x1, roadTop - 16, x2 - x1, roadBot - roadTop + 32); }
      else if (zType === 'patched') { m.fillStyle = 'rgba(10,12,18,.26)'; m.fillRect(x1, roadTop - 16, x2 - x1, roadBot - roadTop + 32); }
      else if (zType === 'dragstrip') { m.fillStyle = 'rgba(158,38,52,.11)'; m.fillRect(x1, roadTop - 16, x2 - x1, roadBot - roadTop + 32); }
    }

    // Динамические сектора покрытия по ходу прямой (влажный участок / стыки плит / наледь / клейкий стрип)
    const dynSecs = DATA.getDynamicSectors ? DATA.getDynamicSectors(dk, RT.R?.D || 402) : [];
    for (const sc of dynSecs) {
      const sx1 = Math.max(0, toX(sc.startM)), sx2 = Math.min(w, toX(sc.endM));
      if (sx2 <= sx1) continue;
      if (sc.type === 'wet') {
        m.fillStyle = 'rgba(56, 138, 212, 0.24)';
        m.fillRect(sx1, roadTop - 12, sx2 - sx1, roadBot - roadTop + 24);
        m.fillStyle = 'rgba(165, 220, 255, 0.16)';
        m.fillRect(sx1, roadTop + (roadBot - roadTop) * 0.44, sx2 - sx1, 8);
      } else if (sc.type === 'ice') {
        m.fillStyle = 'rgba(155, 222, 255, 0.28)';
        m.fillRect(sx1, roadTop - 12, sx2 - sx1, roadBot - roadTop + 24);
      } else if (sc.type === 'joints') {
        m.fillStyle = 'rgba(128, 108, 82, 0.18)';
        m.fillRect(sx1, roadTop - 12, sx2 - sx1, roadBot - roadTop + 24);
        m.fillStyle = 'rgba(10, 12, 18, 0.55)';
        for (let jm = Math.ceil(sc.startM / 7) * 7; jm < sc.endM; jm += 7) {
          const jx = toX(jm);
          if (jx > -6 && jx < w + 6) m.fillRect(jx, roadTop - 8, 2.5, roadBot - roadTop + 16);
        }
      } else if (sc.type === 'sticky') {
        m.fillStyle = 'rgba(18, 10, 22, 0.34)';
        m.fillRect(sx1, roadTop - 12, sx2 - sx1, roadBot - roadTop + 24);
        m.fillStyle = 'rgba(229, 164, 67, 0.28)';
        m.fillRect(sx1, roadTop + 2, sx2 - sx1, 2.5);
        m.fillRect(sx1, roadBot - 5, sx2 - sx1, 2.5);
      }
      // Линия смены покрытия и подпись на полосе
      const bx = toX(sc.startM);
      if (sc.startM > 15 && bx > -30 && bx < w + 30) {
        m.fillStyle = sc.grip < 0.94 ? 'rgba(255, 110, 125, 0.72)' : 'rgba(63, 185, 119, 0.72)';
        m.fillRect(bx, roadTop - 8, 2.5, roadBot - roadTop + 16);
        m.font = '700 8.5px "JetBrains Mono",monospace';
        m.textAlign = 'left';
        m.fillText(sc.label.toUpperCase(), bx + 5, roadBot - 10);
      }
    }

    if (RT.MARKS && RT.MARKS.length) {
      for (const mk of RT.MARKS) {
        const mx = toX(mk.x); if (mx < -40 || mx > w + 40) continue;
        const my = (mk.isMe ? h * 0.872 : h * 0.728) + elevPx(mk.x) * (mk.isMe ? 0.85 : 0.65);
        m.fillStyle = `rgba(5,7,11,${mk.a})`; m.fillRect(mx - mk.len * ppm, my - 2, mk.len * ppm, 4.5);
      }
    }

    m.strokeStyle = 'rgba(232,186,74,.65)'; m.lineWidth = 2; m.setLineDash([w * 0.065, w * 0.06]); m.lineDashOffset = camM * ppm;
    m.beginPath();
    for (let px = 0; px <= w + segPx; px += segPx) {
      const xm = camM + (px - w * 0.52) / ppm, py = (roadTop + roadBot) * 0.5 + elevPx(xm) * 0.7;
      px === 0 ? m.moveTo(px, py) : m.lineTo(px, py);
    }
    m.stroke(); m.setLineDash([]);

    const hazards = getTrackHazards(dk, RT.R.D);
    for (const hz of hazards) {
      const hx = toX(hz.x), hw = hz.w * ppm;
      if (hx + hw < -30 || hx - hw > w + 30) continue;
      const ey = elevPx(hz.x), laneMid = (roadTop + roadBot) * 0.5;

      if (hz.type === 'ramp') {
        const y0 = laneMid + 4 + ey * 0.7, y1 = roadBot - 4 + ey * 0.85;
        const gR = m.createLinearGradient(hx - hw * 0.5, y0, hx + hw * 0.5, y0);
        gR.addColorStop(0, '#2a303d'); gR.addColorStop(0.78, '#5a6375'); gR.addColorStop(1, '#14171f');
        m.fillStyle = gR;
        m.beginPath(); m.moveTo(hx - hw * 0.5, y1); m.lineTo(hx + hw * 0.5, y1 - 8); m.lineTo(hx + hw * 0.5, y0 - 8); m.lineTo(hx - hw * 0.5, y0); m.closePath(); m.fill();
        m.fillStyle = '#e8ba4a';
        for (let k = 0; k < 4; k++) { const sy = y0 - 5 + k * ((y1 - y0) / 4); m.fillRect(hx + hw * 0.38, sy, hw * 0.12, (y1 - y0) / 8); }
        m.fillStyle = 'rgba(0,0,0,.62)'; m.fillRect(hx + hw * 0.5, y0 - 8, 6, y1 - y0 + 8);
      } else if (hz.type === 'spikes') {
        const y0 = laneMid + 8 + ey * 0.75, y1 = roadBot - 6 + ey * 0.85;
        m.fillStyle = 'rgba(184,40,56,.22)'; m.fillRect(hx - hw * 0.45, y0, hw * 0.9, y1 - y0);
        for (let k = 0; k < 11; k++) {
          const sx2 = hx - hw * 0.38 + (k / 10) * hw * 0.76, sy2 = y0 + 5 + hs(k * 7.3 + hz.x) * (y1 - y0 - 10);
          m.fillStyle = k % 2 ? '#e8ecf4' : '#c94552';
          m.beginPath(); m.moveTo(sx2 - 3, sy2 + 3); m.lineTo(sx2, sy2 - 4); m.lineTo(sx2 + 3, sy2 + 3); m.closePath(); m.fill();
        }
      } else if (hz.type === 'pothole') {
        const py = h * 0.82 + ey * 0.8;
        m.fillStyle = '#090b0f'; m.beginPath(); m.ellipse(hx, py, hw * 0.38, 9, 0, 0, Math.PI * 2); m.fill();
        m.strokeStyle = '#474f5e'; m.lineWidth = 1.6; m.stroke();
        m.fillStyle = 'rgba(70,115,155,.32)'; m.beginPath(); m.ellipse(hx + 2, py + 1, hw * 0.24, 5, 0, 0, Math.PI * 2); m.fill();
      }
    }

    m.fillStyle = 'rgba(255,255,255,.24)'; m.font = `700 ${Math.max(8, Math.round(h * 0.04))}px "JetBrains Mono",monospace`;
    for (let mk = 50; mk < RT.R.D; mk += 50) {
      const sxm = toX(mk); if (sxm > -20 && sxm < w + 20) { m.fillRect(sxm, roadTop - 12, 2, roadBot - roadTop + 24); m.fillText(mk + 'м', sxm + 4, roadTop + 14); }
    }
    const sx0 = toX(0), fx = toX(RT.R.D);
    if (sx0 > -10 && sx0 < w + 10) { m.fillStyle = '#fff'; m.fillRect(sx0, roadTop - 12, 3, roadBot - roadTop + 24); }
    if (fx > -30 && fx < w + 30) {
      const sq = Math.max(5, (roadBot - roadTop) / 10);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 2; c++) { m.fillStyle = (r + c) & 1 ? '#111' : '#fff'; m.fillRect(fx + c * sq, roadTop - 6 + r * sq, sq, sq); }
    }
    m.restore();

    if (Math.abs(meV) > 15) {
      const sl = Math.min(w * 0.16, w * 0.025 + Math.abs(meV) * 1.15); m.fillStyle = 'rgba(255,255,255,.075)';
      for (let k = 0; k < 14; k++) {
        const lx = (((hs(k * 7) * w - camM * ppm * 1.45) % w) + w) % w, ly = roadTop + 6 + hs(k * 13) * (roadBot - roadTop - 10);
        m.fillRect(lx, ly, sl, 1.5);
      }
    }
    m.fillStyle = '#090b10'; m.fillRect(0, roadBot, w, h - roadBot); m.fillStyle = '#262d3d'; m.fillRect(0, roadBot, w, 1);
    return { toX, ppm, elevPx };
  }

  function drawOnlineVsBanner(w, h, R) {
    const alpha = R.t < 2.1 ? Math.min(1, R.t * 4) : Math.max(0, 1 - (R.t - 2.1) * 1.8);
    if (alpha <= 0.02) return;
    const bw = Math.min(w - 20, 350), bh = 78, bx = (w - bw) * 0.5, by = h * 0.24;
    m.save(); m.globalAlpha = alpha;
    m.fillStyle = 'rgba(13,16,24,.94)'; rrect(m, bx, by, bw, bh, 8); m.fill();
    m.strokeStyle = R.wagerType === 'car' ? '#d99a38' : '#9e2634'; m.lineWidth = 1.6; m.stroke();
    const drawSide = (sx, alignRight, nick, clan, clanCol, elo, carN, plate) => {
      const tx = alignRight ? sx - 8 : sx + 8; m.textAlign = alignRight ? 'right' : 'left';
      let nickX = tx;
      if (clan) {
        const tag = `[${clan}]`; m.font = '700 9px "JetBrains Mono",monospace';
        const tw = m.measureText(tag).width + 8, bx2 = alignRight ? tx - tw : tx;
        m.fillStyle = clanCol || '#465066'; rrect(m, bx2, by + 9, tw, 14, 3); m.fill();
        m.fillStyle = '#fff'; m.textAlign = 'center'; m.fillText(tag, bx2 + tw * 0.5, by + 19);
        m.textAlign = alignRight ? 'right' : 'left'; nickX = alignRight ? bx2 - 4 : bx2 + tw + 4;
      }
      m.fillStyle = '#fff'; m.font = '700 10px "Inter",sans-serif'; m.fillText(String(nick || 'RACER').slice(0, 12), nickX, by + 19);
      m.fillStyle = '#9aa3b5'; m.font = '600 8.5px "JetBrains Mono",monospace'; m.fillText(`ELO ${elo || 1000} · ${carN.slice(0, 14)}`, tx, by + 33);
      drawPlateCanvas(m, alignRight ? sx - 82 : sx + 8, by + 42, plate, 0.76);
    };
    drawSide(bx, false, R.myNick, R.myClan, R.myClanCol, S.elo, CARS[S.cur].n, R.myPlate);
    drawSide(bx + bw, true, R.nm, R.oppClan, R.oppClanCol, R.oppElo, CARS[R.ci].n, R.oppPlate);
    m.fillStyle = R.wagerType === 'car' ? '#b87f1c' : '#9e2634'; m.beginPath(); m.arc(w * 0.5, by + bh * 0.48, 13, 0, 7); m.fill();
    m.strokeStyle = '#e8ba4a'; m.lineWidth = 1.5; m.stroke();
    m.fillStyle = '#fff'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center'; m.fillText('VS', w * 0.5, by + bh * 0.48 + 3.5);
    if (R.wagerType === 'car' || R.wagerAmt > 0) {
      m.fillStyle = '#e8ba4a'; m.font = '700 8.5px "JetBrains Mono",monospace';
      m.fillText(R.wagerType === 'car' ? 'СТАВКА: НА МАШИНЫ (PINK SLIPS)' : `СТАВКА: ${fmt$(R.wagerAmt, true)}`, w * 0.5, by + bh - 5);
    }
    m.restore();
  }

  // ===== ВИД СВЕРХУ (ДЛЯ ГОРОДА И 2.5D ДРИФТА) =====
  function carTop(x, y, a, L, Wd, col, p, sp, f) {
    const [Lp, n, h, A, B, r, D, E] = p || [60, 11, 13, 24, 32, 20, 42, 50, 15];
    const u = v => L / 2 - v / Lp * L;
    const airSc = 1 + Math.max(0, (f?.z || 0) * 0.085);
    const shOff = 3 + Math.max(0, (f?.z || 0) * 3.5);

    m.save();
    m.translate(x, y);
    m.rotate(a);

    if (f && f.hl) { m.globalAlpha = f.isDay ? 0.06 : 0.22; m.fillStyle = f.hlc || '#ffe69e'; m.beginPath(); m.moveTo(L / 2, -Wd * 0.3); m.lineTo(L / 2 + L * 2.4, -Wd * 1.4); m.lineTo(L / 2 + L * 2.4, Wd * 1.4); m.lineTo(L / 2, Wd * 0.3); m.fill(); m.globalAlpha = 1; }
    if (f && f.neoCol) {
      m.globalAlpha = 0.28; m.fillStyle = f.neoCol;
      rrect(m, -L * 0.54, -Wd * 0.62, L * 1.08, Wd * 1.24, 6); m.fill(); m.globalAlpha = 1;
    }
    if (f && f.cop) {
      const fl = Math.floor(RT.T * 10) & 1;
      const g = m.createRadialGradient(0, 0, 2, 0, 0, L * 1.15);
      g.addColorStop(0, fl ? 'rgba(255,42,58,.32)' : 'rgba(42,125,255,.32)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = g; m.beginPath(); m.arc(0, 0, L * 1.15, 0, Math.PI * 2); m.fill();
    }

    // Тень под днищем (отдаляется при подлёте на трамплине в городе)
    m.fillStyle = 'rgba(0,0,0,.46)';
    rrect(m, -L / 2 + shOff * 0.7, -Wd / 2 + shOff, L, Wd, 3); m.fill();

    m.scale(airSc, airSc);

    if (!f?.truck) {
      const steer = f?.steer || 0;
      const wL = L * 0.22, wW = Math.max(4.0, Wd * 0.21);
      const drawTopWheel = (wx, wy, ang) => {
        m.save();
        m.translate(wx, wy);
        m.rotate(ang);
        m.fillStyle = '#0c0f15';
        rrect(m, -wL * 0.5, -wW * 0.5, wL, wW, 1.8);
        m.fill();
        m.restore();
      };
      drawTopWheel(-L * 0.29, -Wd * 0.46, 0);
      drawTopWheel(-L * 0.29,  Wd * 0.46, 0);
      drawTopWheel( L * 0.30, -Wd * 0.46, steer);
      drawTopWheel( L * 0.30,  Wd * 0.46, steer);
    }

    if (f && f.ni) { m.fillStyle = '#5cc8ff'; m.fillRect(-L / 2 - L * 0.35, -Wd * 0.18, L * 0.35, Wd * 0.36); }
    if (f?.truck) {
      m.fillStyle = '#cbd5e1'; rrect(m, -L * 0.5, -Wd * 0.55, L * 0.72, Wd * 1.1, 2); m.fill();
      m.fillStyle = '#475569'; rrect(m, L * 0.24, -Wd * 0.48, L * 0.26, Wd * 0.96, 2); m.fill();
    } else {
      const hl = L / 2, hw = Wd / 2;
      const base = f?.cop ? '#141922' : hsl(col, 0);
      // Силуэт кузова: сужение носа и кормы, арки колёс
      m.beginPath();
      m.moveTo(hl - L * 0.05, -hw * 0.6);
      m.bezierCurveTo(hl + L * 0.01, -hw * 0.5, hl + L * 0.01, hw * 0.5, hl - L * 0.05, hw * 0.6);
      m.bezierCurveTo(hl - L * 0.15, hw * 0.96, hl - L * 0.26, hw, hl - L * 0.36, hw);
      m.lineTo(-hl + L * 0.20, hw);
      m.bezierCurveTo(-hl + L * 0.07, hw, -hl, hw * 0.88, -hl, hw * 0.68);
      m.lineTo(-hl, -hw * 0.68);
      m.bezierCurveTo(-hl, -hw * 0.88, -hl + L * 0.07, -hw, -hl + L * 0.20, -hw);
      m.lineTo(hl - L * 0.36, -hw);
      m.bezierCurveTo(hl - L * 0.26, -hw, hl - L * 0.15, -hw * 0.96, hl - L * 0.05, -hw * 0.6);
      m.closePath();
      const bg = m.createLinearGradient(0, -hw, 0, hw);
      bg.addColorStop(0, f?.cop ? '#222a38' : hsl(col, 16)); bg.addColorStop(0.5, base); bg.addColorStop(1, f?.cop ? '#0b0e14' : hsl(col, -16));
      m.fillStyle = bg; m.fill();
      m.lineWidth = 0.7; m.strokeStyle = 'rgba(0,0,0,.45)'; m.stroke();
      const gl = m.createLinearGradient(0, -hw, 0, hw);
      gl.addColorStop(0, '#2b3b55'); gl.addColorStop(1, '#0d141f');
      const quad = (x1, w1, x2, w2) => { m.beginPath(); m.moveTo(x1, -w1); m.lineTo(x2, -w2); m.lineTo(x2, w2); m.lineTo(x1, w1); m.closePath(); };
      // Капот
      m.fillStyle = f?.cop ? '#1a212d' : hsl(col, 10);
      quad(u(5), hw * 0.5, u(A), hw * 0.72); m.fill();
      m.strokeStyle = 'rgba(0,0,0,.28)'; m.lineWidth = 0.6; m.beginPath(); m.moveTo(u(8), 0); m.lineTo(u(A), 0); m.stroke();
      // Лобовое стекло
      m.fillStyle = gl; quad(u(A), hw * 0.74, u(B), hw * 0.66); m.fill();
      m.fillStyle = 'rgba(255,255,255,.16)'; m.beginPath(); m.moveTo(u(A) - 0.5, -hw * 0.66); m.lineTo(u(B) + 0.5, -hw * 0.6); m.lineTo(u(B) + 0.5, -hw * 0.3); m.lineTo(u(A) - 0.5, -hw * 0.38); m.closePath(); m.fill();
      // Крыша (хорошо видна сверху)
      const rg = m.createLinearGradient(0, -hw * 0.7, 0, hw * 0.7);
      rg.addColorStop(0, f?.cop ? '#2a3344' : hsl(col, 22)); rg.addColorStop(0.55, f?.cop ? '#161c27' : hsl(col, 4)); rg.addColorStop(1, f?.cop ? '#0e121a' : hsl(col, -12));
      m.fillStyle = rg; quad(u(B), hw * 0.66, u(D), hw * 0.62); m.fill();
      m.fillStyle = 'rgba(255,255,255,.18)'; quad(u(B) - 0.3, hw * 0.6, u(D) + 0.3, hw * 0.56); m.save(); m.clip(); m.fillRect(Math.min(u(B), u(D)) - 1, -hw, Math.abs(u(B) - u(D)) + 2, hw * 0.78); m.restore();
      m.strokeStyle = 'rgba(0,0,0,.35)'; m.lineWidth = 0.5; quad(u(B), hw * 0.66, u(D), hw * 0.62); m.stroke();
      // Заднее стекло и багажник
      m.fillStyle = gl; quad(u(D), hw * 0.62, u(E), hw * 0.7); m.fill();
      m.fillStyle = f?.cop ? '#10151d' : hsl(col, -6); quad(u(E), hw * 0.7, -hl + 0.6, hw * 0.66); m.fill();
      // Стойки и зеркала
      m.strokeStyle = 'rgba(0,0,0,.4)'; m.lineWidth = 0.5;
      const mx = (u(B) + u(D)) * 0.5;
      m.beginPath(); m.moveTo(mx, -hw * 0.66); m.lineTo(mx, -hw * 0.98); m.moveTo(mx, hw * 0.66); m.lineTo(mx, hw * 0.98); m.stroke();
      m.fillStyle = f?.cop ? '#10151d' : hsl(col, -8);
      m.beginPath(); m.moveTo(u(A) + 0.5, -hw * 0.98); m.lineTo(u(A) - 1.8, -hw * 1.16); m.lineTo(u(A) - 2.4, -hw * 0.98); m.closePath(); m.fill();
      m.beginPath(); m.moveTo(u(A) + 0.5, hw * 0.98); m.lineTo(u(A) - 1.8, hw * 1.16); m.lineTo(u(A) - 2.4, hw * 0.98); m.closePath(); m.fill();
      if (f?.cop) {
        m.fillStyle = 'rgba(238,242,247,.92)'; m.beginPath(); m.moveTo(mx + 2, -hw * 0.98); m.lineTo(mx + 6, -hw * 0.98); m.lineTo(mx + 6, hw * 0.98); m.lineTo(mx + 2, hw * 0.98); m.closePath(); m.fill();
        const fl = Math.floor(RT.T * 10) & 1;
        m.fillStyle = fl ? '#ff2a3a' : '#2a7dff'; m.fillRect(mx - 3.4, -hw * 0.5, 3, hw * 0.5);
        m.fillStyle = fl ? '#2a7dff' : '#ff2a3a'; m.fillRect(mx - 3.4, 0, 3, hw * 0.5);
      }
    }
    if (sp) { m.fillStyle = '#0d0f14'; m.fillRect(-L / 2 - 2, -Wd / 2, sp >= 2 ? 4 : 2, Wd); }
    m.fillStyle = f?.hlc || '#ffe9a8';
    for (const sgn of [-1, 1]) {
      m.beginPath(); m.moveTo(L / 2 - 4.2, sgn * Wd * 0.40); m.lineTo(L / 2 - 0.6, sgn * Wd * 0.28); m.lineTo(L / 2 - 0.6, sgn * Wd * 0.14); m.lineTo(L / 2 - 3.6, sgn * Wd * 0.22); m.closePath(); m.fill();
    }
    m.fillStyle = f && f.br ? '#ff4545' : '#8c1f1f';
    for (const sgn of [-1, 1]) {
      m.beginPath(); m.moveTo(-L / 2, sgn * Wd * 0.44); m.lineTo(-L / 2 + 2.6, sgn * Wd * 0.40); m.lineTo(-L / 2 + 2.6, sgn * Wd * 0.18); m.lineTo(-L / 2, sgn * Wd * 0.22); m.closePath(); m.fill();
    }
    if (f && f.br) { m.globalAlpha = 0.35; m.fillStyle = '#ff2a2a'; m.fillRect(-L / 2 - 5, -Wd * 0.4, 5, Wd * 0.8); m.globalAlpha = 1; }
    m.restore();
  }

  const HL_RGB = [[1.0, 0.93, 0.72], [0.58, 0.88, 1.0], [1.0, 0.88, 0.32], [0.92, 0.25, 0.32]];
  const NEO_RGB = [[0, 0, 0], [0.25, 0.62, 1.0], [0.88, 0.26, 0.34], [0.66, 0.42, 0.96], [0.24, 0.82, 0.52], [0.94, 0.72, 0.24]];

  // ===== ГЛАВНЫЙ КАДР =====
  function draw() {
    try {
      ensureWheelPack();
      const cTxt = fmt$(S.cash, S.cash >= 1e6);
      if (cTxt !== lastCashTxt) { lastCashTxt = cTxt; const el = $('#cash'); if (el) el.textContent = cTxt; }
      const ost = window.NDOnline?.state;
      const onl = ost?.totalOnline || 1;
      const pingStr = (ost?.connected && ost?.ping) ? ` · ${ost.ping}ms` : '';
      const tTxt = `LV${lvl()} · REP ${S.rep} · ON ${onl}${pingStr}`;
      if (tTxt !== lastTroTxt) { lastTroTxt = tTxt; const el = $('#tro'); if (el) el.textContent = tTxt; }

      if (window.__ND_UG_OPEN) {
        window.NDShaders?.hide(cv);
        return;
      }
      if (RT.mode === 'map' && !RT.garOpen) {
        if (cv.width > 2 || cv.height > 2) { cv.width = 1; cv.height = 1; }
        window.NDShaders?.hide(cv);
        return;
      }

      const dpr = Math.min(devicePixelRatio || 1, getMaxDpr()), w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      const tw = Math.round(w * dpr), th = Math.round(h * dpr);
      if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
      m.setTransform(dpr, 0, 0, dpr, 0, 0); m.clearRect(0, 0, w, h);

      let shU = null;

      if (RT.mode === 'drift') {
        window.NDDrift?.draw(m, w, h);
        window.NDShaders?.hide(cv);
        return;
      } else if (RT.mode === 'city') {
        window.NDCity?.draw(m, w, h);
        // Отключаем тяжёлый WebGL-оверлей в городе — экономим целый GPU-проход каждый кадр!
        shU = null;
      } else if (RT.mode === 'wash') {
        window.NDCity?.washDraw(m, w, h);
      } else if (RT.mode === 'garage' || RT.garOpen) {
        // Фиксированный чистый вид сбоку — свайп-вращение машины в гараже полностью удалено!
        const isDyno = RT.garTab === 4, dy = RT.dy;
        const stageMode = isDyno ? 'dyno' : (RT.sheet === 'workshop' ? 'workshop' : 'garage');
        drawGarageOrDyno(w, h, stageMode);
        const q = st(S.cur);
        const gw = Math.min(w * 0.74, h * 1.48) * (CARS[S.cur].len || 4.4) / 4.5;

        CQ.push({
          i: S.cur, r: w / 2 + gw / 2, gy: h * 0.82, w: gw, col: q.c, refl: !isDyno, isPlayer: true, isDay: false,
          rideH: q.rideH || 0, spin: isDyno ? dy.spin : 0, pitch: isDyno ? dy.pitch : 0,
          bounce: isDyno && dy.run ? Math.sin(RT.T * 42) * 0.7 : 0,
          ext: q.ext, vinyl: q.vinyl, brkLv: q.u[5], susLv: q.u[7], hlOn: 1, flame: isDyno && dy.flame > 0
        });
        drawCars();

        m.fillStyle = 'rgba(11,14,20,.84)'; rrect(m, 10, 10, Math.min(w - 122, 235), 24, 6); m.fill();
        m.fillStyle = '#fff'; m.font = '700 11px "JetBrains Mono",monospace'; m.textAlign = 'left'; m.fillText(CARS[S.cur].n, 17, 25);
        drawPlateCanvas(m, w - 106, 11, q.plate, 1);

        if (isDyno) dynoChart();
        shU = {
          time: RT.T, speed: isDyno && dy.run ? dy.p * 0.4 : 0, wet: 0, nit: 0, night: 0.85, mode: 0,
          carX: 0.5, carY: 0.72, hl: HL_RGB[q.ext.hl || 0], neo: NEO_RGB[q.ext.neo || 0], lampPhase: 0
        };
      } else if (RT.R) {
        if (bgCache) dropBgCache();
        const R = RT.R, me = R.me, ai = R.ai, spdR = Math.min(1, Math.abs(me.v) / 95);
        const shk = R.ph === 'go' && (spdR > 0.32 || me.punctured) ? (Math.random() - 0.5) * (spdR * 1.5 + (me.nit ? 1.8 : 0) + (me.punctured ? 2.2 : 0)) : 0;
        const focusM = R.pf ? Math.max(me.x, ai.x) + 0.6 : (me.x + spdR * 1.6), isDay = R.tod === 1;

        m.save();
        if (R.zoom > 1.01) { const pivX = w * 0.56, pivY = h * 0.78; m.translate(pivX, pivY); m.scale(R.zoom, R.zoom); m.translate(-pivX, -pivY); }
        m.translate(0, shk);
        const { toX, ppm, elevPx } = drawRaceBG(w, h, focusM, R.dk, R.tod, R.wet, !!R.snow, me.v);
        const myLen = CARS[S.cur].len || 4.4;
        const aiLen = CARS[R.ci].len || 4.4;
        const myCarW = myLen * ppm * 1.02, meElev = elevPx(me.x), aiElev = elevPx(ai.x);
        const meSlope = -trackElevation(R.dk, me.x).slope * 0.03, aiSlope = -trackElevation(R.dk, ai.x).slope * 0.03;

        if (!R.ta) {
          CQ.push({
            i: R.ci, r: toX(ai.x), gy: h * 0.728 + aiElev * 0.65, w: aiLen * ppm * 0.93,
            col: R.oppCol != null ? R.oppCol : (R.ci + 3) % COL.length, ext: R.oppExt || undefined,
            isPlayer: false, isDay, wetRefl: R.wet || !isDay, z: ai.z || 0, spin: ai.spin, pitch: ai.pitch + aiSlope,
            squat: ai.squat || 0, bounce: ai.bounce,
            brkOn: ai.brkOn, nit: ai.nit, slipOn: (ai.slipLevel || 0) > 0.2, v: ai.v, hlOn: 1
          });
        }
        CQ.push({
          i: S.cur, r: toX(me.x), gy: h * 0.882 + meElev * 0.85, w: myCarW, col: st(S.cur).c, isPlayer: true, isDay,
          wetRefl: R.wet || !isDay, rideH: st(S.cur).rideH || 0, z: me.z || 0, punctured: !!me.punctured,
          spin: me.spin, pitch: me.pitch + meSlope, squat: me.squat || 0, bounce: me.bounce,
          ext: st(S.cur).ext, vinyl: st(S.cur).vinyl, brkLv: st(S.cur).u[5], susLv: st(S.cur).u[7],
          brkOn: me.brkOn, rev: me.gear === -1, nit: me.nit, slipOn: (me.slipLevel || 0) > 0.2,
          v: me.v, hlOn: 1, chute: me.chute, flame: me.nit || me.sf > 0.14
        });
        drawCars();

        for (const p of RT.PARTS) {
          const lifeR = Math.max(0, p.l / p.ml), age = p.ml - p.l;
          const px = toX(p.x);
          const py = h * 0.865 + p.y + (p.laneY === 0 ? meElev * 0.85 : aiElev * 0.65);

          if (p.kind === 'smoke' || p.kind === 'dust') {
            const bank = p.kind === 'dust' ? DUST_PUFFS : SMOKE_PUFFS;
            const img = bank[(p.puff || 0) % bank.length];
            const rad = p.sz * 1.35, fadeIn = Math.min(1, age * 9);
            m.save();
            m.globalAlpha = Math.max(0, lifeR * lifeR * fadeIn * (p.alpha || 0.72));
            m.translate(px, py); m.rotate((p.rot0 || 0) + age * (p.vrot || 1.2)); m.scale(p.stretch || 1, 1);
            m.drawImage(img, -rad, -rad, rad * 2, rad * 2);
            m.restore();
          } else if (p.kind === 'spark') {
            m.save(); m.globalAlpha = lifeR; m.strokeStyle = p.col; m.lineWidth = p.sz;
            m.beginPath(); m.moveTo(px, py); m.lineTo(px - p.vx * 0.14, py - p.vy * 0.08); m.stroke(); m.restore();
          } else {
            m.globalAlpha = lifeR * (p.alpha || 0.85); m.fillStyle = p.col; m.beginPath(); m.arc(px, py, p.sz, 0, 7); m.fill(); m.globalAlpha = 1;
          }
        }

        if (R.snow) {
          m.fillStyle = 'rgba(235,246,255,.80)';
          const flCnt = lowQuality ? 18 : 34;
          for (let k = 0; k < flCnt; k++) {
            const fx = (((hs(k * 7.3) * w - RT.T * (38 + me.v * 3.8)) % w) + w) % w;
            const fy = ((hs(k * 13.7) * h + RT.T * (65 + (k % 4) * 18)) % (h * 0.905));
            const sz = 2.2 + (k % 3) * 0.9;
            m.fillRect(fx, fy, sz, sz);
          }
        } else if (R.wet && (lowQuality || !window.NDShaders?.isEnabled())) {
          m.fillStyle = 'rgba(10,14,24,.20)'; m.fillRect(0, 0, w, h * 0.905);
          m.strokeStyle = 'rgba(185,220,250,.42)'; m.lineWidth = 1;
          m.beginPath();
          for (let k = 0; k < 28; k++) {
            const rx = (hs(k) * w + RT.T * 90 + me.v * 4) % w, ry = (hs(k + 5) * h * 0.9 + RT.T * 460) % (h * 0.9);
            m.moveTo(rx, ry); m.lineTo(rx - 4, ry + 11);
          }
          m.stroke();
        }
        m.restore();

        if (R.pf) {
          m.fillStyle = '#000'; m.fillRect(0, 0, w, h * 0.1); m.fillRect(0, h * 0.9, w, h * 0.1);
          m.fillStyle = '#d99a38'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center'; m.fillText('● ФОТОФИНИШ · SLOW-MO', w / 2, h * 0.068);
        } else {
          m.fillStyle = 'rgba(11,14,20,.84)'; rrect(m, 8, 7, w - 16, 36, 6); m.fill();
          const sg = R.t, L = [sg > 1, sg > 1.5, sg > 2, sg > 2.6];
          ['#e8ba4a', '#e8ba4a', '#e8ba4a', '#3fb977'].forEach((c, k) => { m.fillStyle = L[k] ? c : '#242b38'; m.beginPath(); m.arc(20 + k * 14, 18, 4.5, 0, 7); m.fill(); });
          m.fillStyle = R.online ? '#7ad4ff' : (R.boss ? '#f0c44d' : '#dce1f0'); m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'left';
          const clanPre = R.oppClan ? `[${R.oppClan}] ` : '';
          const pTag = R.live && ost?.ping ? ` · ${ost.ping}ms` : '';
          m.fillText((R.ta ? 'TIME ATTACK · ' + DIST[R.dk].n : clanPre + R.nm + ' · ' + CARS[R.ci].n) + pTag, 76, 22);
          if (R.oppPlate && R.oppPlate.style) drawPlateCanvas(m, w - 84, 10, R.oppPlate, 0.74);
          m.fillStyle = '#232938'; m.fillRect(14, 32, w - 28, 4); m.fillStyle = '#d99a38'; m.fillRect(14, 32, (w - 28) * Math.max(0, Math.min(1, me.x / R.D)), 4);
          if (!R.ta) { m.fillStyle = '#c94552'; m.fillRect(14 + (w - 28) * Math.max(0, Math.min(1, ai.x / R.D)) - 1, 30, 2, 8); }

          if (R.ph === 'go') {
            const nextHz = getTrackHazards(R.dk, R.D).find(hz => hz.x > me.x + 2 && hz.x - me.x < 68);
            if (nextHz) {
              const distTo = Math.max(1, Math.round(nextHz.x - me.x));
              const isSpk = nextHz.type === 'spikes' || nextHz.type === 'pothole';
              m.save();
              m.fillStyle = isSpk ? 'rgba(158,38,52,.92)' : 'rgba(184,128,24,.92)';
              rrect(m, w * 0.5 - 102, 48, 204, 20, 5); m.fill();
              m.fillStyle = '#fff'; m.font = '700 9.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
              m.fillText(`! ${nextHz.label} ЧЕРЕЗ ${distTo}м ${isSpk ? '(СБРОСЬ ГАЗ)' : ''}`, w * 0.5, 61);
              m.restore();
            } else if (me.punctured) {
              m.save();
              m.fillStyle = 'rgba(158,38,52,.92)'; rrect(m, w * 0.5 - 88, 48, 176, 20, 5); m.fill();
              m.fillStyle = '#fff'; m.font = '700 9.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
              m.fillText('КОЛЕСО ПРОБИТО! (-30% ЗАЦЕП)', w * 0.5, 61);
              m.restore();
            } else {
              const upSec = (DATA.getDynamicSectors?.(R.dk, R.D) || []).find(sc => sc.startM > me.x + 3 && sc.startM - me.x < 55 && sc.type !== 'dry');
              if (upSec) {
                const dSec = Math.max(1, Math.round(upSec.startM - me.x));
                const isSlip = upSec.grip < 0.94;
                m.save();
                m.fillStyle = isSlip ? 'rgba(32, 74, 118, .92)' : 'rgba(24, 92, 58, .92)';
                rrect(m, w * 0.5 - 106, 48, 212, 20, 5); m.fill();
                m.fillStyle = '#fff'; m.font = '700 9.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
                m.fillText(`${upSec.label.toUpperCase()} ЧЕРЕЗ ${dSec}м`, w * 0.5, 61);
                m.restore();
              }
            }
          }

          const zone = trackGripAt(R.dk, me.x);
          const surfLab = { asphalt: 'АСФАЛЬТ', patched: 'ЛАТКИ', puddle: 'ЛУЖА!', gravel: 'ГРАВИЙ!', concrete: 'ПЛИТЫ', dragstrip: 'СТРИП', wave: 'ВОЛНЫ', snow: 'СНЕГ!', ice: 'ЛЁД!' }[zone.type] || '';
          m.fillStyle = '#fff'; m.font = '700 10.5px "JetBrains Mono",monospace'; m.textAlign = 'left';
          const leftTxt = R.ph === 'finish' ? (me.v > 1 ? `ТОРМОЖЕНИЕ · ${Math.round(me.v * 3.6)} км/ч` : 'ФИНИШ · ОСТАНОВКА') : `${(R.myT || R.clock).toFixed(2)}c · ${Math.min(R.D, Math.max(0, Math.round(me.x)))}/${R.D}м · ${surfLab}`;
          m.fillText(leftTxt, 12, h - 5); m.textAlign = 'right';
          if (R.ta) { m.fillStyle = '#52a5e0'; m.fillText(R.pb ? 'PB ' + R.pb.toFixed(2) + 'c' : '—', w - 12, h - 5); }
          else { const df = me.x - ai.x; m.fillStyle = df >= 0 ? '#3fb977' : '#e05252'; m.fillText((df >= 0 ? '+' : '') + df.toFixed(1) + ' м', w - 12, h - 5); }
          if (R.online && R.t < 2.75) drawOnlineVsBanner(w, h, R);
        }
        if (RT.toastT > 0) { m.textAlign = 'center'; m.font = '700 15px "JetBrains Mono",monospace'; m.fillStyle = '#090b10'; m.fillText(RT.toast, w / 2 + 1.5, h * 0.44 + 1.5); m.fillStyle = '#fff'; m.fillText(RT.toast, w / 2, h * 0.44); }
        if (R.ph !== 'finish') gauges();

        if (R.wet && !lowQuality) {
          const q = st(S.cur);
          shU = {
            time: RT.T, speed: spdR, wet: 1, nit: 0,
            night: isDay ? 0.08 : (R.tod === 4 ? 1.0 : 0.65), mode: 1,
            carX: Math.max(0.1, Math.min(0.9, (toX(me.x) - myCarW * 0.5) / w)),
            carY: 0.78, hl: HL_RGB[q.ext.hl || 0], neo: NEO_RGB[q.ext.neo || 0],
            lampPhase: me.x * 0.065
          };
        } else {
          shU = null;
        }
      }

      if (RT.mode === 'city' || RT.mode === 'wash') window.NDCity?.hud(m, w, h);

      if (shU && window.NDShaders?.isEnabled()) {
        window.NDShaders.render(cv, shU);
      } else {
        window.NDShaders?.hide(cv);
      }
    } catch {}
  }

  function cvs(id) {
    const c = $(id); if (!c) return null;
    const w = c.clientWidth, h = c.clientHeight, dp = Math.min(devicePixelRatio || 1, getMaxDpr());
    const tw = Math.round(w * dp), th = Math.round(h * dp);
    if (c.width !== tw || c.height !== th) { c.width = tw; c.height = th; }
    const x = c.getContext('2d'); x.setTransform(dp, 0, 0, dp, 0, 0); x.clearRect(0, 0, w, h);
    return { x, w, h };
  }

  let _ggFaceCv = null, _ggFaceKey = '';
  function getGaugeFace(w, h, dp, r, mx, gz, red, stepRpm) {
    const key = `${w}|${h}|${dp}|${mx}|${gz.toFixed(3)}|${red.toFixed(3)}`;
    if (_ggFaceCv && _ggFaceKey === key) return _ggFaceCv;
    const fc = _ggFaceCv || document.createElement('canvas');
    fc.width = Math.max(1, Math.round(w * dp));
    fc.height = Math.max(1, Math.round(h * dp));
    const fx = fc.getContext('2d');
    fx.setTransform(dp, 0, 0, dp, 0, 0);
    fx.clearRect(0, 0, w, h);
    const drawStaticDial = (cx, cy, max, step, lab, rdVal, fmt) => {
      fx.lineWidth = 4; fx.strokeStyle = '#232838'; fx.beginPath(); fx.arc(cx, cy, r, 0.75 * Math.PI, 2.25 * Math.PI); fx.stroke();
      if (rdVal) {
        fx.strokeStyle = '#3fb977'; fx.beginPath(); fx.arc(cx, cy, r, (0.75 + 1.5 * rdVal * gz / 0.93) * Math.PI, (0.75 + 1.5 * rdVal) * Math.PI); fx.stroke();
        fx.strokeStyle = '#9e2634'; fx.beginPath(); fx.arc(cx, cy, r, (0.75 + 1.5 * rdVal) * Math.PI, 2.25 * Math.PI); fx.stroke();
      }
      fx.fillStyle = '#8b95a8'; fx.font = '700 8px "JetBrains Mono",monospace'; fx.textAlign = 'center';
      fx.strokeStyle = '#5c667d'; fx.lineWidth = 1.5;
      fx.beginPath();
      for (let v = 0; v <= max; v += step) {
        const a = (0.75 + 1.5 * v / max) * Math.PI;
        fx.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
        fx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        fx.fillText(fmt(v), cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14) + 3);
      }
      fx.stroke();
      fx.font = '700 8.5px "JetBrains Mono",monospace'; fx.fillText(lab, cx, cy + r * 0.68);
    };
    drawStaticDial(w * 0.21, h * 0.53, mx, stepRpm, 'RPM x1000', red, v => v / 1000);
    drawStaticDial(w * 0.79, h * 0.53, 500, 100, 'KM/H', 0, v => v);
    _ggFaceCv = fc; _ggFaceKey = key;
    return fc;
  }

  function gauges() {
    const k = cvs('#gg'); if (!k || !RT.R) return;
    const { x, w, h } = k, me = RT.R.me, r = Math.min(h * 0.45, w * 0.20), mx = Math.ceil(me.max / 1000) * 1000, gz = Math.max(0.76, 0.86 - 0.01 * Math.min(10, me.clt));
    const stepRpm = mx > 10000 ? 2000 : 1000;
    const dp = Math.min(devicePixelRatio || 1, getMaxDpr());
    const face = getGaugeFace(w, h, dp, r, mx, gz, me.max * 0.93 / mx, stepRpm);
    x.drawImage(face, 0, 0, w, h);

    const drawNeedle = (cx, cy, val, max) => {
      const a = (0.75 + 1.5 * Math.min(1.03, Math.abs(val) / max)) * Math.PI;
      x.strokeStyle = '#d99a38'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); x.stroke();
      x.fillStyle = '#d99a38'; x.beginPath(); x.arc(cx, cy, 3.5, 0, 7); x.fill();
    };
    drawNeedle(w * 0.21, h * 0.53, me.rpm, mx);
    drawNeedle(w * 0.79, h * 0.53, Math.abs(me.v) * 3.6, 500);
    const q = me.rpm / me.max;
    x.fillStyle = q > gz && q < 0.985 ? '#3fb977' : q >= 0.985 ? '#c94552' : '#232838'; x.beginPath(); x.arc(w * 0.5, 14, 6, 0, 7); x.fill();
    const gTxt = me.gear === -1 ? 'R' : (me.gear || 'N');
    x.fillStyle = me.sf > 0 ? '#fff' : (me.gear === -1 ? '#c94552' : '#d99a38');
    x.font = `700 ${me.sf > 0 ? 34 : 30}px "JetBrains Mono",monospace`; x.textAlign = 'center'; x.fillText(gTxt, w * 0.5, h * 0.54 + 5);
    if ((me.z || 0) > 0.15) { x.fillStyle = '#52a5e0'; x.font = '700 8px "JetBrains Mono",monospace'; x.fillText('ПОЛЁТ!', w * 0.5, h * 0.54 + 21); }
    else if (me.punctured) { x.fillStyle = '#e05252'; x.font = '700 8px "JetBrains Mono",monospace'; x.fillText('ПРОКОЛ!', w * 0.5, h * 0.54 + 21); }
    else if ((me.slipLevel || 0) > 0.25) { x.fillStyle = '#e8ba4a'; x.font = '700 8px "JetBrains Mono",monospace'; x.fillText('БУКС!', w * 0.5, h * 0.54 + 21); }
    else { x.fillStyle = '#8b95a8'; x.font = '700 8px "JetBrains Mono",monospace'; x.fillText(`КПП ${me.maxG} MT`, w * 0.5, h * 0.54 + 21); }
    x.fillStyle = '#232838'; x.fillRect(w * 0.5 - 38, h - 14, 76, 6); x.fillStyle = '#52a5e0'; x.fillRect(w * 0.5 - 38, h - 14, 76 * (me.infNit ? 1 : Math.min(1, me.nt / me.nt0)), 6);
  }

  function dynoChart() {
    const k = cvs('#dy'); if (!k) return;
    const { x, w, h } = k, s = stats(S.cur), mx = s.rpmMax || 7800, dy = RT.dy;
    const hp = r => s.hp * Math.max(0.14, 1 - 2.1 * (r - 0.85) ** 2), tq = r => hp(r) * 7127 / (r * mx), X = r => 28 + (r - 0.14) / 0.86 * (w - 40);
    let pkT = 0; for (let r = 0.14; r <= 1; r += 0.01) pkT = Math.max(pkT, tq(r));
    x.strokeStyle = '#1f2533'; x.lineWidth = 1;
    for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(28, h * i / 5); x.lineTo(w - 12, h * i / 5); x.stroke(); }
    const curR = 0.14 + 0.86 * dy.p;
    const line = (f, mxv, col) => {
      x.strokeStyle = col; x.lineWidth = 2.4; x.beginPath();
      for (let r = 0.14; r <= curR; r += 0.01) { const px = X(r), py = h - 18 - f(r) / mxv * (h - 40); r < 0.145 ? x.moveTo(px, py) : x.lineTo(px, py); }
      x.stroke();
    };
    line(hp, s.hp * 1.08, '#d99a38'); line(tq, pkT * 1.08, '#52a5e0');
    x.font = '700 10px "JetBrains Mono",monospace';
    x.fillStyle = '#d99a38'; x.textAlign = 'left'; x.fillText(`HP: ${Math.round(hp(curR))} (Пик ${s.hp})`, 10, 13);
    x.fillStyle = '#52a5e0'; x.textAlign = 'right'; x.fillText(`Н·м: ${Math.round(tq(curR))} (Пик ${Math.round(pkT)})`, w - 10, 13);
    x.fillStyle = '#8b95a8'; x.textAlign = 'center'; x.fillText(`${Math.round(curR * mx)} RPM · ${CARS[S.cur].drive.toUpperCase()} · ${CARS[S.cur].g} MT`, w / 2, h - 4);
  }

  function setLowQuality(v) {
    lowQuality = !!v;
    dropBgCache();
    window.NDShaders?.setQuality?.(lowQuality ? 'low' : 'med'); window.NDHomeScene?.setQuality?.(lowQuality ? 'low' : 'med');
  }

  const bindCityBtn = (el, prop) => {
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} window.NDAudio?.init(); if (RT.C) RT.C[prop] = true; el.classList.add('pressed'); });
    const up = () => { if (RT.C) RT.C[prop] = false; el.classList.remove('pressed'); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, up));
  };
  bindCityBtn($('#bB'), 'brake'); bindCityBtn($('#bN'), 'nit'); bindCityBtn($('#bDr'), 'drf');
  bindCityBtn($('#bG'), 'gasB'); bindCityBtn($('#bLt'), 'lt'); bindCityBtn($('#bRt'), 'rt');
  $('#bSpot')?.addEventListener('click', () => window.NDCity?.triggerNearSpot());

  const stageTarget = $('#stage') || cv;
  stageTarget.addEventListener('pointerdown', e => {
    if (e.target.closest('#racePanel')) return;
    window.NDAudio?.init();
    if (RT.mode === 'city' && S.set.ctl === 'joy' && RT.jy.id < 0 && (e.clientX < innerWidth / 2) !== !!S.set.flip) {
      RT.jy = { on: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 };
      try { stageTarget.setPointerCapture(e.pointerId); } catch {}
    } else if (RT.mode === 'wash') {
      window.NDCity?.wipe(e);
    }
  });
  stageTarget.addEventListener('pointermove', e => {
    if (RT.mode === 'city' && S.set.ctl === 'joy' && e.pointerId === RT.jy.id) {
      const R2 = 48 * S.set.js, dx = e.clientX - RT.jy.x0, dy2 = e.clientY - RT.jy.y0, l = Math.hypot(dx, dy2) || 1, q = Math.min(1, l / R2);
      RT.jy.x = dx / l * q; RT.jy.y = dy2 / l * q;
    } else if (RT.mode === 'wash' && e.buttons) {
      window.NDCity?.wipe(e);
    }
  });
  ['pointerup', 'pointercancel'].forEach(t => stageTarget.addEventListener(t, e => {
    if (e.pointerId === RT.jy.id) RT.jy = { on: false, id: -1, x0: 0, y0: 0, x: 0, y: 0 };
  }));

  // ===== РЕАЛИСТИЧНАЯ 2.5D КОМНАТА ДОМА (ОДНУШКА / ТАУНХАУС / ЛОФТ / КОТТЕДЖ / ОСОБНЯК) =====
  function drawHomeStage(targetCtx, w, h, homeDef, hasHomeWs) {
    if (!targetCtx || !w || !h) return;
    const x = targetCtx;
    const style = homeDef?.roomStyle || 'apt';
    const flY = h * 0.73;
    const t = RT.T || 0;

    const pal = {
      apt:     { w1: '#151923', w2: '#1f2330', fl1: '#181519', fl2: '#0c0d13', win1: '#111d34', win2: '#2c3d59', ray: 'rgba(242,196,125,0.16)', acc: '#d99a38' },
      town:    { w1: '#19161b', w2: '#272025', fl1: '#1d1717', fl2: '#0e0c10', win1: '#122138', win2: '#35455e', ray: 'rgba(240,185,112,0.18)', acc: '#d99a38' },
      loft:    { w1: '#1b1619', w2: '#2b2023', fl1: '#19161b', fl2: '#0b0c12', win1: '#101c30', win2: '#293e5c', ray: 'rgba(235,176,104,0.19)', acc: '#c98536' },
      villa:   { w1: '#131d29', w2: '#1e2d3f', fl1: '#161e2a', fl2: '#0b1018', win1: '#122844', win2: '#345880', ray: 'rgba(165,212,248,0.17)', acc: '#5ca4e6' },
      mansion: { w1: '#161018', w2: '#241824', fl1: '#141016', fl2: '#09080c', win1: '#121629', win2: '#382538', ray: 'rgba(218,98,112,0.16)', acc: '#c93446' }
    }[style] || { w1: '#151923', w2: '#1f2330', fl1: '#181519', fl2: '#0c0d13', win1: '#111d34', win2: '#2c3d59', ray: 'rgba(242,196,125,0.16)', acc: '#d99a38' };

    // Задняя стена
    const wg = x.createLinearGradient(0, 0, 0, flY);
    wg.addColorStop(0, pal.w1); wg.addColorStop(1, pal.w2);
    x.fillStyle = wg; x.fillRect(0, 0, w, flY);

    // Боковые стены в 2.5D-перспективе
    x.fillStyle = 'rgba(0,0,0,0.34)';
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w * 0.11, h * 0.10); x.lineTo(w * 0.11, flY); x.lineTo(0, h); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(w, 0); x.lineTo(w * 0.89, h * 0.10); x.lineTo(w * 0.89, flY); x.lineTo(w, h); x.closePath(); x.fill();

    // Потолок + подвесная тёплая лампа
    x.fillStyle = 'rgba(7,9,14,0.72)'; x.fillRect(0, 0, w, h * 0.09);
    x.strokeStyle = '#333b4d'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(w * 0.48, 0); x.lineTo(w * 0.48, h * 0.14); x.stroke();
    x.fillStyle = '#252b3b'; x.beginPath(); x.moveTo(w * 0.44, h * 0.16); x.lineTo(w * 0.52, h * 0.16); x.lineTo(w * 0.50, h * 0.12); x.lineTo(w * 0.46, h * 0.12); x.closePath(); x.fill();
    x.fillStyle = '#ffe5ad'; x.beginPath(); x.arc(w * 0.48, h * 0.165, 3, 0, Math.PI * 2); x.fill();

    // Окно с городским пейзажем и шторами
    const wx = w * 0.16, wy = h * 0.16, ww = w * 0.34, wh = h * 0.36;
    const sky = x.createLinearGradient(wx, wy, wx, wy + wh);
    sky.addColorStop(0, pal.win1); sky.addColorStop(1, pal.win2);
    x.fillStyle = sky; x.fillRect(wx, wy, ww, wh);
    // Ночные огни города за окном
    x.fillStyle = '#0e1524';
    for (let i = 0; i < 7; i++) {
      const bx = wx + i * (ww / 7), bh = wh * (0.28 + hs(i * 11.3) * 0.44);
      x.fillRect(bx, wy + wh - bh, ww / 7 - 1.5, bh);
      x.fillStyle = 'rgba(245,212,140,0.45)';
      x.fillRect(bx + 3, wy + wh - bh + 5, 2, 2.5);
      x.fillStyle = '#0e1524';
    }
    x.strokeStyle = '#2e374c'; x.lineWidth = 2.2; x.strokeRect(wx, wy, ww, wh);
    x.beginPath(); x.moveTo(wx + ww * 0.5, wy); x.lineTo(wx + ww * 0.5, wy + wh); x.stroke();
    // Подоконник и шторы по краям
    x.fillStyle = '#2b3242'; x.fillRect(wx - 4, wy + wh, ww + 8, 4);
    x.fillStyle = 'rgba(18,22,32,0.72)';
    x.fillRect(wx - 2, wy - 2, ww * 0.12, wh + 6);
    x.fillRect(wx + ww * 0.88 + 2, wy - 2, ww * 0.12, wh + 6);

    // Пол в перспективе с досками/плиткой
    const fg = x.createLinearGradient(0, flY, 0, h);
    fg.addColorStop(0, pal.fl1); fg.addColorStop(1, pal.fl2);
    x.fillStyle = fg; x.fillRect(0, flY, w, h - flY);
    x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(0, flY, w, 1.5);
    x.strokeStyle = 'rgba(255,255,255,0.03)'; x.lineWidth = 1;
    for (let i = 1; i <= 5; i++) {
      const lx = (w / 6) * i;
      x.beginPath(); x.moveTo(lx, flY); x.lineTo(lx + (lx - w * 0.5) * 0.35, h); x.stroke();
    }

    // Объёмный луч света из окна падает на пол
    const rayG = x.createLinearGradient(wx + ww * 0.5, wy, wx + ww * 0.8, h);
    rayG.addColorStop(0, pal.ray); rayG.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rayG;
    x.beginPath(); x.moveTo(wx, wy + wh); x.lineTo(wx + ww, wy + wh); x.lineTo(wx + ww * 1.48, h); x.lineTo(wx + ww * 0.25, h); x.closePath(); x.fill();

    // Коврик под мебелью
    x.fillStyle = style === 'apt' ? 'rgba(96,52,44,0.45)' : 'rgba(54,66,92,0.45)';
    x.beginPath(); x.moveTo(w * 0.22, flY + 8); x.lineTo(w * 0.62, flY + 8); x.lineTo(w * 0.68, h - 8); x.lineTo(w * 0.16, h - 8); x.closePath(); x.fill();

    // Мебель: кровать (в однушке) или диван + стол с ноутбуком и ключами
    if (style === 'apt') {
      // Кровать с подушками и пледом
      x.fillStyle = '#292224'; rrect(x, w * 0.13, flY - 26, w * 0.29, 26, 3); x.fill();
      x.fillStyle = '#3c455c'; rrect(x, w * 0.15, flY - 22, w * 0.26, 14, 3); x.fill();
      x.fillStyle = '#cfd6e4'; rrect(x, w * 0.145, flY - 28, w * 0.08, 9, 3); x.fill();
    } else {
      // Диван и журнальный столик
      x.fillStyle = '#252c3e'; rrect(x, w * 0.14, flY - 28, w * 0.28, 28, 5); x.fill();
      x.fillStyle = '#323c54'; rrect(x, w * 0.16, flY - 20, w * 0.24, 14, 3); x.fill();
    }
    // Письменный стол с ноутбуком и ключами от тачки
    x.fillStyle = '#2c231e'; x.fillRect(w * 0.45, flY - 20, w * 0.16, 4);
    x.fillRect(w * 0.46, flY - 16, 3, 16); x.fillRect(w * 0.59, flY - 16, 3, 16);
    x.fillStyle = '#182235'; x.fillRect(w * 0.48, flY - 30, w * 0.07, 10);
    x.fillStyle = 'rgba(120,185,255,0.65)'; x.fillRect(w * 0.485, flY - 29, w * 0.06, 7);
    // Постер с авто на стене
    x.fillStyle = '#131824'; x.fillRect(w * 0.54, h * 0.20, w * 0.11, h * 0.18);
    x.strokeStyle = pal.acc; x.lineWidth = 1.2; x.strokeRect(w * 0.54, h * 0.20, w * 0.11, h * 0.18);

    // Дверь в гараж дома справа + окошко вида на гараж
    const dx = w * 0.69, dy = h * 0.22, dw = w * 0.15, dh = flY - dy;
    x.fillStyle = '#141822'; x.fillRect(dx, dy, dw, dh);
    x.strokeStyle = pal.acc; x.lineWidth = 1.6; x.strokeRect(dx, dy, dw, dh);
    x.fillStyle = hasHomeWs ? 'rgba(63,185,119,0.22)' : 'rgba(217,154,56,0.16)';
    x.fillRect(dx + 5, dy + 6, dw - 10, dh * 0.34);
    x.fillStyle = '#e8c47a'; x.beginPath(); x.arc(dx + dw - 6, dy + dh * 0.56, 2.4, 0, Math.PI * 2); x.fill();

    // Пылинки в луче света из окна
    x.fillStyle = 'rgba(255,244,218,0.28)';
    for (let k = 0; k < 6; k++) {
      const px = wx + ww * (0.2 + hs(k * 9.1) * 0.9);
      const py = wy + wh * 0.6 + ((hs(k * 4.7) * (h - wy) + t * 5) % (h - wy - 12));
      x.beginPath(); x.arc(px, py, 1.2, 0, Math.PI * 2); x.fill();
    }

    if (hasHomeWs) {
      x.fillStyle = 'rgba(18,42,30,0.92)'; rrect(x, w - 124, 8, 116, 22, 6); x.fill();
      x.strokeStyle = '#3fb977'; x.lineWidth = 1.2; x.stroke();
      x.fillStyle = '#a7f3cc'; x.font = '700 8.8px "JetBrains Mono",monospace';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('МАСТЕРСКАЯ ДОМА', w - 66, 19);
    }
  }

  // ===== ОТДЕЛЬНАЯ ЛОКАЦИЯ: ПОДПОЛЬНАЯ МАСТЕРСКАЯ И СВАЛКА (С ОФФСКРИН-КЭШЕМ) =====
  let ugBgCache = null, ugBgKey = '';
  function buildUndergroundBg(w, h) {
    const oc = document.createElement('canvas');
    oc.width = Math.max(1, Math.round(w));
    oc.height = Math.max(1, Math.round(h));
    const x = oc.getContext('2d');
    const flY = h * 0.74;

    // 1. Тёмный бетонный бункер и ржавые гофростены
    const wg = x.createLinearGradient(0, 0, 0, flY);
    wg.addColorStop(0, '#070609');
    wg.addColorStop(0.55, '#130e13');
    wg.addColorStop(1, '#0d0b0e');
    x.fillStyle = wg;
    x.fillRect(0, 0, w, flY);

    // Вертикальные рёбра ржавого профнастила и бетонные балки
    x.strokeStyle = 'rgba(255, 165, 90, 0.045)';
    x.lineWidth = 1;
    for (let px = 14; px < w; px += 18) {
      x.beginPath(); x.moveTo(px, h * 0.08); x.lineTo(px, flY); x.stroke();
    }
    // Мощные стальные балки и потолок бункера
    x.fillStyle = '#09080c';
    x.fillRect(0, 0, w, h * 0.10);
    x.fillStyle = '#1c1518';
    x.fillRect(w * 0.05, h * 0.10, w * 0.045, flY - h * 0.10);
    x.fillRect(w * 0.905, h * 0.10, w * 0.045, flY - h * 0.10);
    // Жёлто-чёрная предупредительная полоса на балках
    x.fillStyle = '#b45309';
    x.fillRect(w * 0.05, flY - 22, w * 0.045, 8);
    x.fillRect(w * 0.905, flY - 22, w * 0.045, 8);

    // Стеллаж с ржавыми запчастями / шинами слева и кран-балка справа
    x.fillStyle = '#161215';
    x.fillRect(w * 0.11, h * 0.34, w * 0.14, flY - h * 0.34);
    x.strokeStyle = '#3b2622'; x.lineWidth = 1.4;
    x.strokeRect(w * 0.11, h * 0.34, w * 0.14, flY - h * 0.34);
    for (let s = 1; s <= 3; s++) {
      const sy = h * 0.34 + s * ((flY - h * 0.34) / 4);
      x.beginPath(); x.moveTo(w * 0.11, sy); x.lineTo(w * 0.25, sy); x.stroke();
    }
    // Стопка шин на полу слева
    for (let t = 0; t < 3; t++) {
      x.fillStyle = '#0c0e13';
      rrect(x, w * 0.12, flY - 12 - t * 9, w * 0.09, 8, 3); x.fill();
      x.strokeStyle = '#2d3342'; x.lineWidth = 1; x.stroke();
    }
    // Цепная лебёдка / гусь для свапа моторов справа
    x.strokeStyle = '#6b2c2c'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(w * 0.85, flY); x.lineTo(w * 0.85, h * 0.32); x.lineTo(w * 0.72, h * 0.26); x.stroke();
    x.strokeStyle = '#94a3b8'; x.lineWidth = 1.4;
    x.setLineDash([3, 3]);
    x.beginPath(); x.moveTo(w * 0.72, h * 0.26); x.lineTo(w * 0.72, h * 0.48); x.stroke();
    x.setLineDash([]);

    // Две подвесные лампы с тёплым янтарным и багровым светом
    const lamp1 = x.createRadialGradient(w * 0.35, h * 0.12, 4, w * 0.35, h * 0.55, w * 0.42);
    lamp1.addColorStop(0, 'rgba(245, 130, 48, 0.22)'); lamp1.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lamp1; x.fillRect(0, h * 0.08, w, flY - h * 0.08);
    const lamp2 = x.createRadialGradient(w * 0.68, h * 0.12, 4, w * 0.68, h * 0.55, w * 0.42);
    lamp2.addColorStop(0, 'rgba(201, 42, 62, 0.20)'); lamp2.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lamp2; x.fillRect(0, h * 0.08, w, flY - h * 0.08);

    x.fillStyle = '#f59e0b'; rrect(x, w * 0.29, h * 0.095, w * 0.12, 3.5, 2); x.fill();
    x.fillStyle = '#e11d48'; rrect(x, w * 0.61, h * 0.095, w * 0.12, 3.5, 2); x.fill();

    // Подпольная неоновая табличка UNDERGROUND · СВАЛКА
    const nw = Math.min(w * 0.48, 195), nh = 22, nx = (w - nw) * 0.5, ny = h * 0.16;
    x.fillStyle = '#0d090c'; rrect(x, nx, ny, nw, nh, 5); x.fill();
    x.strokeStyle = '#c93446'; x.lineWidth = 1.6; x.stroke();
    x.fillStyle = '#fde68a'; x.font = '800 9.5px "JetBrains Mono",monospace';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('UNDERGROUND · СВАЛКА', w * 0.5, ny + nh * 0.54);

    // Потрескавшийся бетонный пол с масляным отблеском
    const fg = x.createLinearGradient(0, flY, 0, h);
    fg.addColorStop(0, '#1a1518'); fg.addColorStop(0.5, '#110f14'); fg.addColorStop(1, '#08080c');
    x.fillStyle = fg; x.fillRect(0, flY, w, h - flY);
    x.fillStyle = 'rgba(201, 52, 70, 0.38)'; x.fillRect(0, flY, w, 1.5);
    // Яма / подъёмник под машиной
    x.fillStyle = '#07080c'; rrect(x, w * 0.24, flY + 8, w * 0.52, h * 0.12, 4); x.fill();
    x.strokeStyle = 'rgba(245, 158, 11, 0.45)'; x.lineWidth = 1.3; x.stroke();

    return oc;
  }

  function drawUndergroundStage(targetCtx, w, h) {
    if (!targetCtx || !w || !h) return;
    const x = targetCtx;
    const key = Math.round(w) + '_' + Math.round(h);
    if (!ugBgCache || ugBgKey !== key) {
      ugBgCache = buildUndergroundBg(w, h);
      ugBgKey = key;
    }
    x.clearRect(0, 0, w, h);
    x.drawImage(ugBgCache, 0, 0, w, h);

    // Отрисовка текущей машины игрока внутри подпольного бокса!
    const q = st(S.cur);
    const sp = sprite(S.cur, q.c, q.ext, true, q.stickers, q.vinyl);
    if (sp) {
      const gw = Math.min(w * 0.72, h * 1.52) * ((CARS[S.cur]?.len || 4.4) / 4.5);
      const gy = h * 0.84;
      const sc = gw / sp.cw, fullW = sp.body.width * sc, fullH = sp.body.height * sc;
      const ox = (w - gw) * 0.5 - sp.pad * sc, oy = gy - (sp.M.wy + sp.M.wr) * sc;
      // Тень под днищем
      const sh = x.createRadialGradient(w * 0.5, gy + 2, gw * 0.08, w * 0.5, gy + 2, gw * 0.48);
      sh.addColorStop(0, 'rgba(0,0,0,0.88)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = sh; x.beginPath(); x.ellipse(w * 0.5, gy + 2, gw * 0.48, Math.max(4, gw * 0.045), 0, 0, Math.PI * 2); x.fill();
      // Кузов
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(sp.body, ox, oy, fullW, fullH);
      // Кастомные диски, если установлены
      const rimIdx = q.ext?.rim || 0;
      if (rimIdx > 0) {
        const wImg = getWheelSprite(rimIdx, sp.M.stockTone, S.cur);
        const wr = sp.M.wr * sc * 1.015;
        [sp.M.wx1, sp.M.wx2].forEach(wx => {
          x.drawImage(wImg, ox + wx * sc - wr, oy + sp.M.wy * sc - wr, wr * 2, wr * 2);
        });
      }
    }

    // Плашка названия авто и статус чипа
    x.fillStyle = 'rgba(10,8,12,0.86)'; rrect(x, 8, 8, Math.min(w - 110, 210), 22, 5); x.fill();
    x.fillStyle = '#f8fafc'; x.font = '700 10px "JetBrains Mono",monospace'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText((CARS[S.cur]?.n || 'Авто') + (q.ugBonusHp ? ' [+' + q.ugBonusHp + ']' : '') + (q.chipped === 1 ? ' [CHIP]' : ''), 14, 19);
    drawPlateCanvas(x, w - 98, 9, q.plate, 0.92);
  }

  window.NDR = {
    draw,
    cityStep: dt => window.NDCity?.step(dt),
    clearSpr,
    dropBgCache,
    enterCity: (dk, force) => window.NDCity?.enter(dk, force),
    exitCity: () => window.NDCity?.exit(),
    teleportToLoc: dk => window.NDCity?.teleport(dk),
    startCityJob: ord => window.NDCity?.startJob(ord),
    startWash: own => window.NDCity?.startWash(own),
    triggerNearSpot: () => window.NDCity?.triggerNearSpot(),
    drawPlateCanvas,
    drawHomeStage,
    drawUndergroundStage,
    drawTopCar: carTop,
    buildStageCanvas,
    rrect,
    getCityAsphalt,
    SMOKE_PUFFS,
    NEO_COLS,
    isLowQuality: () => lowQuality,
    spawnLaunchSmoke,
    spawnHazardSparks,
    getTrackHazards,
    setLowQuality,
    getWheelThumb,
    WHEEL_NAMES,
    PACK_COUNT
  };

  ensureWheelPack();
  try { start(); } catch {}
})();
