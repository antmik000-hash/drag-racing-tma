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
  const { COL, CARS, DIST, trackElevation, trackGripAt } = DATA;

  let lowQuality = !!S.set?.lowQ;
  const getMaxDpr = () => (lowQuality ? 1.5 : 3.0);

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

  // ===== НАРЕЗКА 15 АВТО-КОЛЁС (pack1.png) И 2 МОТО-КОЛЁС (moto.png) =====
  const PACK_SRC = 'tuning/wheels/pack1.png';
  const MOTO_SRC = 'tuning/wheels/moto.png';
  const PACK_COLS = 5, PACK_ROWS = 3, PACK_COUNT = 15;
  const MOTO_COUNT = 2;

  const WHEEL_NAMES = [
    '5-Лучевой Сток', '6-Лучевой Спорт', 'Твин-5 Спиц', 'Модульный 5', 'Тонкие 10 Спиц',
    '12-Спицевый Турбо', '14-Лучевой GT', 'Вихрь 5 Лопастей', 'Турбина 6 Лопастей', 'Тонкая Сетка',
    'Глубокий Диск 5', 'Острая Звезда 8', '3-Спицевый Спорт', '16-Спицевый Ралли', 'Радиальный 16'
  ];
  const MOTO_WHEEL_NAMES = ['Кросс / Эндуро', 'Спортбайк 6 Спиц'];

  let packImg = null, packLoaded = false;
  let motoImg = null, motoLoaded = false;
  const CUT_WHEELS = [], WHEEL_THUMBS = [];
  const CUT_MOTO_WHEELS = [], MOTO_THUMBS = [];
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
    if (!motoImg) {
      motoImg = new Image();
      motoImg.onload = () => {
        if (sliceSheet(motoImg, 2, 1, CUT_MOTO_WHEELS, MOTO_THUMBS)) {
          motoLoaded = true; clearSpr(); try { ui(); } catch {}
        }
      };
      motoImg.src = MOTO_SRC;
    }
  }

  function getWheelThumb(idx, isBike = false) {
    ensureWheelPack();
    return isBike ? (MOTO_THUMBS[idx] || '') : (WHEEL_THUMBS[idx] || '');
  }

  function getFallbackWheel(carIdx, stockTone, isBike = false) {
    const k = (isBike ? 'b_' : 'c_') + (carIdx % 3) + '_' + Math.round((stockTone || 0.5) * 10);
    if (FALLBACK_WHEELS[k]) return FALLBACK_WHEELS[k];
    const sz = 112, cx = 56, cy = 56, r = 50;
    const c = document.createElement('canvas'); c.width = c.height = sz;
    const x = c.getContext('2d');
    // Покрышка с профилем
    x.fillStyle = '#12151d'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#252b38'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r - 4, 0, Math.PI * 2); x.stroke();
    // Полость диска
    x.fillStyle = '#07090d'; x.beginPath(); x.arc(cx, cy, r * (isBike ? 0.76 : 0.72), 0, Math.PI * 2); x.fill();
    // Тормозной диск с перфорацией для байка
    if (isBike) {
      x.strokeStyle = '#7c879c'; x.lineWidth = 5;
      x.beginPath(); x.arc(cx, cy, r * 0.56, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#d99a38'; x.beginPath(); x.arc(cx, cy, r * 0.34, 0, Math.PI * 2); x.fill();
    }
    // Обод и спицы
    const hi = Math.round(165 + (stockTone || 0.5) * 80), lo = Math.round(80 + (stockTone || 0.5) * 60);
    const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, `rgb(${hi},${hi + 4},${hi + 10})`); g.addColorStop(1, `rgb(${lo},${lo + 4},${lo + 10})`);
    x.strokeStyle = isBike ? '#d6deec' : g;
    x.lineWidth = isBike ? 4 : 5;
    x.beginPath(); x.arc(cx, cy, r * (isBike ? 0.74 : 0.65), 0, Math.PI * 2); x.stroke();
    if (isBike) {
      x.strokeStyle = '#c94552'; x.lineWidth = 2.2;
      x.beginPath(); x.arc(cx, cy, r * 0.78, 0, Math.PI * 2); x.stroke();
    }
    x.lineCap = 'round'; x.lineWidth = isBike ? 4.2 : 5.5;
    x.strokeStyle = g;
    const spN = isBike ? 6 : (5 + (carIdx % 3));
    for (let j = 0; j < spN; j++) {
      const a = j * Math.PI * 2 / spN;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.16, cy + Math.sin(a) * r * 0.16);
      x.lineTo(cx + Math.cos(a) * r * (isBike ? 0.72 : 0.64), cy + Math.sin(a) * r * (isBike ? 0.72 : 0.64)); x.stroke();
    }
    x.fillStyle = '#1b202b'; x.beginPath(); x.arc(cx, cy, r * 0.2, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#d99a38'; x.beginPath(); x.arc(cx, cy, r * 0.08, 0, Math.PI * 2); x.fill();
    FALLBACK_WHEELS[k] = c;
    return c;
  }

  function getWheelSprite(wheelIdx, stockTone, carIdx, isBike = false) {
    ensureWheelPack();
    if (isBike) {
      const mIdx = Math.max(0, Math.min(MOTO_COUNT - 1, wheelIdx || 0));
      if (motoLoaded && CUT_MOTO_WHEELS[mIdx]) return CUT_MOTO_WHEELS[mIdx];
      return getFallbackWheel(carIdx || 0, stockTone, true);
    }
    const idx = Math.max(0, Math.min(PACK_COUNT - 1, wheelIdx || 0));
    if (packLoaded && CUT_WHEELS[idx]) return CUT_WHEELS[idx];
    return getFallbackWheel(carIdx || 0, stockTone, false);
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
  }

  // ===== УДАЛЕНИЕ БЕЛОГО ФОНА И ТОЧНЫЙ АНАЛИЗ АРОК КОЛЁС =====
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
        return mn > 220 && (mx - mn) < 32;
      };

      const pushIf = idx => {
        if (idx < 0 || idx >= total || visited[idx]) return;
        if (isBgLight(idx * 4)) { visited[idx] = 1; q[tail++] = idx; }
      };

      for (let x = 0; x < w; x++) { pushIf(x); pushIf((h - 1) * w + x); }
      for (let y = 0; y < h; y++) { pushIf(y * w); pushIf(y * w + (w - 1)); }

      while (head < tail) {
        const idx = q[head++];
        const x = idx % w, y = (idx - x) / w;
        if (x > 0) pushIf(idx - 1);
        if (x < w - 1) pushIf(idx + 1);
        if (y > 0) pushIf(idx - w);
        if (y < h - 1) pushIf(idx + w);
      }

      for (let idx = 0; idx < total; idx++) {
        if (visited[idx]) {
          d[idx * 4 + 3] = 0;
        } else {
          const x = idx % w, y = (idx - x) / w;
          const nearBg = (x > 0 && visited[idx - 1]) || (x < w - 1 && visited[idx + 1]) || (y > 0 && visited[idx - w]) || (y < h - 1 && visited[idx + w]);
          if (nearBg) {
            const p4 = idx * 4;
            const mn = Math.min(d[p4], d[p4 + 1], d[p4 + 2]);
            if (mn > 202) d[p4 + 3] = Math.max(0, Math.min(255, Math.round((255 - mn) * 4.8)));
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    } catch {}
  }

  const CQ = [], RAWI = {}, SPR = {}, SPR_KEYS = [], GEO = {};
  let bgCache = null, bgKey = '';
  let garDrag = { on: false, id: -1, x0: 0, yaw0: 0 };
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

  function analyzeSprite(cn, carIdx) {
    if (GEO[carIdx]) return GEO[carIdx];
    const w = cn.width, h = cn.height;
    const isBike = !!CARS[carIdx]?.bike;
    let d;
    try { d = cn.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; }
    catch {
      const fb = {
        minX: w * 0.08, maxX: w * 0.92, minY: h * 0.12, maxY: h * 0.88,
        bw: w * 0.84, bh: h * 0.76, wx1: w * 0.24, wx2: w * 0.76, wy: h * 0.72, wr: h * 0.17,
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
        if (d[(y * w + x) * 4 + 3] > 180) { topY[x] = y; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; break; }
      }
      for (let y = h - 1; y >= 0; y--) {
        if (d[(y * w + x) * 4 + 3] > 180) { botY[x] = y; if (y > maxY) maxY = y; break; }
      }
    }
    if (maxX <= minX) { minX = 10; maxX = w - 10; minY = 10; maxY = h - 10; }
    const bw = maxX - minX, bh = maxY - minY;

    const midBots = [];
    for (let x = Math.round(minX + bw * 0.40); x <= Math.round(minX + bw * 0.60); x++) if (botY[x] > 0) midBots.push(botY[x]);
    midBots.sort((a, b) => a - b);
    const sillY = midBots.length ? midBots[midBots.length >> 1] : maxY - bh * 0.12;

    const findWheel = (fA, fB, fPref) => {
      const x0 = Math.max(0, Math.floor(minX + bw * fA)), x1 = Math.min(w - 1, Math.ceil(minX + bw * fB));
      let locMaxY = 0;
      for (let x = x0; x <= x1; x++) if (botY[x] > locMaxY) locMaxY = botY[x];
      if (!locMaxY) locMaxY = maxY;

      const dropTotal = Math.max(4, locMaxY - sillY);
      const cxList = [], rList = [];
      [locMaxY - 2, locMaxY - Math.max(3, Math.round(dropTotal * 0.35)), locMaxY - Math.max(4, Math.round(dropTotal * 0.6))].forEach(lvlY => {
        let bestL = -1, bestR = -1, curL = -1;
        for (let x = x0; x <= x1; x++) {
          const hit = botY[x] >= lvlY;
          if (hit && curL < 0) curL = x;
          if ((!hit || x === x1) && curL >= 0) {
            const rr = hit ? x : x - 1;
            if (rr - curL > bestR - bestL) { bestL = curL; bestR = rr; }
            curL = -1;
          }
        }
        if (bestR > bestL + 3) {
          const cx = (bestL + bestR) * 0.5, halfW = (bestR - bestL) * 0.5, hSlice = Math.max(1.5, locMaxY - lvlY);
          cxList.push(cx);
          const rEst = (halfW * halfW + hSlice * hSlice) / (2 * hSlice);
          const rLo = isBike ? bw * 0.11 : bw * 0.064;
          const rHi = isBike ? bw * 0.20 : bw * 0.104;
          if (rEst > rLo && rEst < rHi) rList.push(rEst);
        }
      });

      cxList.sort((a, b) => a - b); rList.sort((a, b) => a - b);
      const cx = cxList.length ? cxList[cxList.length >> 1] : (minX + bw * fPref);
      const rMin = isBike ? Math.max(bw * 0.135, bh * 0.21) : Math.max(bw * 0.070, bh * 0.170);
      const rMax = isBike ? Math.min(bw * 0.185, bh * 0.29) : Math.min(bw * 0.090, bh * 0.235);
      let r = rList.length ? rList[rList.length >> 1] : (rMin + rMax) * 0.5;
      r = Math.max(rMin, Math.min(rMax, r));
      return { cx, groundY: locMaxY, r };
    };

    const rw = findWheel(isBike ? 0.08 : 0.12, isBike ? 0.36 : 0.36, isBike ? 0.21 : 0.23);
    const fw = findWheel(isBike ? 0.64 : 0.64, isBike ? 0.92 : 0.88, isBike ? 0.79 : 0.76);
    const wr = Math.max(10, Math.min(bh * (isBike ? 0.29 : 0.235), (rw.r + fw.r) * 0.5));
    const groundY = Math.max(rw.groundY, fw.groundY), wy = groundY - wr;
    const wx1 = Math.max(minX + bw * (isBike ? 0.12 : 0.13), Math.min(minX + bw * 0.35, rw.cx));
    const wx2 = Math.max(minX + bw * 0.65, Math.min(minX + bw * (isBike ? 0.88 : 0.87), fw.cx));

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
    if (carType === 'b') return;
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

  function sprite(i, ci, extObj, isPlayer, customStickers) {
    const im = rawImg(i); if (!im.ok) return null;
    const isBike = !!CARS[i]?.bike;
    const stickers = customStickers || (isPlayer ? (st(i).stickers || []) : []);
    const ext = extObj || { sp: 0, tint: 0, hl: 0, kit: 0, exh: 0, hood: 0, low: 0, neo: 0, rim: 0 };
    const k = i + '_' + ci + '_' + JSON.stringify(ext) + '_' + (stickers.length ? JSON.stringify(stickers) : '0');
    if (SPR[k]) return SPR[k];
    if (SPR_KEYS.length >= 16) { const old = SPR_KEYS.shift(); delete SPR[old]; }

    const cw = 512, ch = Math.max(48, Math.round(cw * im.naturalHeight / im.naturalWidth)), pad = Math.round(cw * 0.1);
    const cn = document.createElement('canvas'); cn.width = cw + pad * 2; cn.height = ch + pad * 2;
    const x = cn.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(im, pad, pad, cw, ch);

    stripWhiteBg(x, cn.width, cn.height);

    const M = analyzeSprite(cn, i);
    try {
      const imgD = x.getImageData(0, 0, cn.width, cn.height), a = imgD.data;
      const c = COL[ci % COL.length], th = c[0] / 360, ts = c[1] / 100, tl = c[2] / 100, neu = c[1] < 12;
      const cw2 = cn.width, ch2 = cn.height, needLum = stickers.length > 0 && !isBike;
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
        if (!isBike) {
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
      }

      if (stickers.length && !isBike && window.NDStickers && origLum) {
        const vcn = document.createElement('canvas'); vcn.width = cw2; vcn.height = ch2;
        window.NDStickers.renderLayers(vcn.getContext('2d'), M, stickers);
        const vd = vcn.getContext('2d').getImageData(0, 0, cw2, ch2).data, wr2 = (M.wr * 1.12) ** 2;
        for (let y = 0; y < ch2; y++) for (let px = 0; px < cw2; px++) {
          const idx = y * cw2 + px, p4 = idx * 4;
          if (vd[p4 + 3] < 24 || a[p4 + 3] < 160) continue;
          if ((px - M.wx1) ** 2 + (y - M.wy) ** 2 < wr2 || (px - M.wx2) ** 2 + (y - M.wy) ** 2 < wr2) continue;
          if (y < M.minY + M.bh * 0.44 && origLum[idx] < 0.3) continue;
          const sh = Math.min(1.22, 0.48 + origLum[idx] * 1.25), al = (vd[p4 + 3] / 255) * 0.94;
          a[p4] = a[p4] * (1 - al) + Math.min(255, vd[p4] * sh) * al;
          a[p4 + 1] = a[p4 + 1] * (1 - al) + Math.min(255, vd[p4 + 1] * sh) * al;
          a[p4 + 2] = a[p4 + 2] * (1 - al) + Math.min(255, vd[p4 + 2] * sh) * al;
        }
      }
      x.putImageData(imgD, 0, 0);
    } catch {}

    // Для авто — тёмные арки; для байков — вырезаем статичные колёса из спрайта, чтобы живые крутящиеся колёса всегда были видны
    x.save();
    if (isBike) {
      x.globalCompositeOperation = 'destination-out';
      [M.wx1, M.wx2].forEach(wx => {
        x.beginPath(); x.arc(wx, M.wy, M.wr * 0.96, 0, Math.PI * 2); x.fill();
      });
    } else {
      x.globalCompositeOperation = 'source-atop';
      [M.wx1, M.wx2].forEach(wx => {
        x.fillStyle = '#07090d';
        x.beginPath(); x.arc(wx, M.wy, M.wr * 1.02, 0, Math.PI * 2); x.fill();
      });
    }
    x.restore();

    drawHDExterior(x, M, ext, CARS[i]?.t || 'c');
    SPR[k] = { body: cn, M, pad, cw, ch, isBike };
    SPR_KEYS.push(k);
    return SPR[k];
  }

  const NEO_COLS = [null, '#4da6ff', '#d94c5b', '#a86bf5', '#42d68a', '#f2bd49'];

  // ===== ПЕРЕДЕЛАННЫЙ МОТОЦИКЛ: ЖИВЫЕ КОЛЁСА, ПОДВЕСКА (ВИЛКА + ПРУЖИНА), СТАНТ/ВИЛЛИ И ДЕТАЛЬНЫЙ ПИЛОТ =====
  function drawMotoRiderAndWheels(c, sp, ox, oy, sc, w, spin, pitch) {
    const wRadius = Math.max(12, sp.M.wr * sc * 1.02);
    const wDiam = wRadius * 2;
    const rwX = ox + sp.M.wx1 * sc;
    const fwX = ox + sp.M.wx2 * sc;
    const wheelY = oy + sp.M.wy * sc;
    const forkComp = Math.max(-0.4, Math.min(1.0, c.forkComp || 0));
    const suspShift = forkComp * wRadius * 0.24;
    const wheelImg = getWheelSprite(c.ext?.mrim ?? 1, 0.55, c.i, true);

    const drawBikeWheel = (cx, cy) => {
      m.save();
      m.translate(cx, cy);
      // Тень шины
      m.fillStyle = '#0b0e14';
      m.beginPath(); m.arc(0, 0, wRadius, 0, Math.PI * 2); m.fill();
      // Вращающееся колесо
      m.save();
      m.rotate(spin);
      m.imageSmoothingEnabled = true;
      m.imageSmoothingQuality = 'high';
      m.drawImage(wheelImg, -wRadius, -wRadius, wDiam, wDiam);
      // Чёткие спицы + тормозной ротор поверх для видимого вращения на любой скорости
      m.strokeStyle = 'rgba(220,230,245,0.68)';
      m.lineWidth = Math.max(1.4, wRadius * 0.085);
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        m.beginPath();
        m.moveTo(Math.cos(ang) * wRadius * 0.16, Math.sin(ang) * wRadius * 0.16);
        m.lineTo(Math.cos(ang) * wRadius * 0.72, Math.sin(ang) * wRadius * 0.72);
        m.stroke();
      }
      m.strokeStyle = 'rgba(217,154,56,0.85)';
      m.lineWidth = Math.max(1.2, wRadius * 0.07);
      m.beginPath(); m.arc(0, 0, wRadius * 0.44, 0, Math.PI * 2); m.stroke();
      m.restore();
      // Неподвижный тормозной суппорт и ось
      m.fillStyle = '#c94552';
      rrect(m, -wRadius * 0.52, -wRadius * 0.22, wRadius * 0.22, wRadius * 0.42, 2); m.fill();
      m.fillStyle = '#cfd6e6';
      m.beginPath(); m.arc(0, 0, wRadius * 0.14, 0, Math.PI * 2); m.fill();
      m.restore();
    };

    // Плавный стант/вилли вокруг точки контакта заднего колеса
    const wheelieAng = -(Math.max(-0.07, Math.min(0.46, (c.wheelie || 0) - Math.min(0, pitch) * 0.9)));

    // 1. Заднее колесо стоит на земле
    drawBikeWheel(rwX, wheelY);

    // 2. Поворот рамы, передней вилки, переднего колеса и пилота вокруг задней оси
    m.save();
    m.translate(rwX, wheelY);
    m.rotate(wheelieAng);
    m.translate(-rwX, -wheelY);

    // Задний маятник + видимый пружинный моноамортизатор (сжимается при старте и посадке)
    const swingTopX = rwX + (fwX - rwX) * 0.34;
    const swingTopY = wheelY - wRadius * 0.82 + suspShift * 0.6;
    m.strokeStyle = '#5c667a'; m.lineWidth = Math.max(2.6, wRadius * 0.18); m.lineCap = 'round';
    m.beginPath(); m.moveTo(rwX, wheelY); m.lineTo(swingTopX, wheelY - wRadius * 0.12); m.stroke();

    // Пружина заднего амортизатора (золотой шток + красные витки)
    const shX1 = rwX + (fwX - rwX) * 0.19, shY1 = wheelY - wRadius * 0.18;
    const shX2 = swingTopX - wRadius * 0.1, shY2 = swingTopY;
    m.strokeStyle = '#d99a38'; m.lineWidth = Math.max(1.8, wRadius * 0.1);
    m.beginPath(); m.moveTo(shX1, shY1); m.lineTo(shX2, shY2); m.stroke();
    m.strokeStyle = '#c94552'; m.lineWidth = Math.max(1.5, wRadius * 0.08);
    m.beginPath();
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const sx = shX1 + (shX2 - shX1) * t + ((k & 1) ? -3.2 : 3.2);
      const sy = shY1 + (shY2 - shY1) * t;
      k === 0 ? m.moveTo(sx, sy) : m.lineTo(sx, sy);
    }
    m.stroke();

    // Переднее колесо (ход подвески по вертикали)
    const fwY = wheelY - suspShift * 0.45;
    drawBikeWheel(fwX, fwY);

    // Передняя телескопическая перевёрнутая вилка (золотой стакан + хром-перо)
    const steerTopX = fwX - (fwX - rwX) * 0.22;
    const steerTopY = wheelY - wRadius * 1.48 + suspShift;
    m.strokeStyle = '#d8e0ef'; m.lineWidth = Math.max(2.4, wRadius * 0.15);
    m.beginPath(); m.moveTo(fwX, fwY); m.lineTo(steerTopX, steerTopY); m.stroke();
    m.strokeStyle = '#d99a38'; m.lineWidth = Math.max(3.2, wRadius * 0.21);
    m.beginPath();
    m.moveTo(steerTopX, steerTopY);
    m.lineTo(steerTopX + (fwX - steerTopX) * 0.56, steerTopY + (fwY - steerTopY) * 0.56);
    m.stroke();

    // Кузов мотоцикла (сжатие подвески опускает раму относительно колёс)
    m.imageSmoothingEnabled = true;
    m.imageSmoothingQuality = 'high';
    m.drawImage(sp.body, ox, oy + suspShift * 0.65, sp.body.width * sc, sp.body.height * sc);

    // Детальный пилот в гоночной экипировке
    const seatX = rwX + (fwX - rwX) * 0.36;
    const seatY = wheelY - wRadius * 1.06 + suspShift * 0.65;
    const handleX = steerTopX - wRadius * 0.06;
    const handleY = steerTopY + wRadius * 0.06;
    const pegX = rwX + (fwX - rwX) * 0.38;
    const pegY = wheelY - wRadius * 0.22 + suspShift * 0.5;
    const tuck = Math.min(0.42, (c.v || 0) * 0.0045) - Math.max(0, -wheelieAng) * 0.55;

    const hipX = seatX, hipY = seatY - wRadius * 0.12;
    const kneeX = hipX + wRadius * 0.52, kneeY = hipY + wRadius * 0.34;
    const shldX = hipX + Math.cos(-0.62 + tuck) * wRadius * 0.92;
    const shldY = hipY + Math.sin(-0.62 + tuck) * wRadius * 0.92;
    const elbowX = (shldX + handleX) * 0.5 - wRadius * 0.08;
    const elbowY = (shldY + handleY) * 0.5 + wRadius * 0.18;
    const headX = shldX + Math.cos(-0.48 + tuck) * wRadius * 0.42;
    const headY = shldY + Math.sin(-0.48 + tuck) * wRadius * 0.42;

    // Бедро + колено + голень в бронештанах
    m.lineCap = 'round'; m.lineJoin = 'round';
    m.strokeStyle = '#181c26'; m.lineWidth = Math.max(4.5, wRadius * 0.30);
    m.beginPath(); m.moveTo(hipX, hipY); m.lineTo(kneeX, kneeY); m.lineTo(pegX, pegY); m.stroke();
    // Слайдер на колене
    m.fillStyle = '#d99a38';
    m.beginPath(); m.arc(kneeX + 1, kneeY, Math.max(2, wRadius * 0.12), 0, Math.PI * 2); m.fill();
    // Мотобот на подножке
    m.fillStyle = '#0f1219';
    m.beginPath(); m.ellipse(pegX + wRadius * 0.12, pegY + 2, wRadius * 0.24, wRadius * 0.11, 0.18, 0, Math.PI * 2); m.fill();
    m.fillStyle = '#c94552'; m.fillRect(pegX - 2, pegY - 1, wRadius * 0.14, 2.5);

    // Торс в кожаной гоночной куртке с горбом аэродинамики и полосой
    const suitCol = hsl(COL[(c.col || 0) % COL.length], 4);
    m.strokeStyle = '#12151e'; m.lineWidth = Math.max(7.5, wRadius * 0.50);
    m.beginPath(); m.moveTo(hipX, hipY); m.lineTo(shldX, shldY); m.stroke();
    m.strokeStyle = suitCol; m.lineWidth = Math.max(5.5, wRadius * 0.38);
    m.beginPath(); m.moveTo(hipX, hipY); m.lineTo(shldX, shldY); m.stroke();
    // Аэро-горб на спине
    m.fillStyle = '#e8ecf4';
    m.beginPath();
    m.ellipse((hipX + shldX) * 0.5 - wRadius * 0.12, (hipY + shldY) * 0.5 - wRadius * 0.16, wRadius * 0.28, wRadius * 0.11, -0.58 + tuck, 0, Math.PI * 2);
    m.fill();

    // Рука с налокотником и перчаткой на руле
    m.strokeStyle = '#1b202d'; m.lineWidth = Math.max(4.0, wRadius * 0.24);
    m.beginPath(); m.moveTo(shldX, shldY); m.lineTo(elbowX, elbowY); m.lineTo(handleX, handleY); m.stroke();
    m.strokeStyle = suitCol; m.lineWidth = Math.max(2.6, wRadius * 0.16);
    m.beginPath(); m.moveTo(shldX, shldY); m.lineTo(elbowX, elbowY); m.stroke();
    m.fillStyle = '#252c3b'; m.beginPath(); m.arc(handleX, handleY, Math.max(2.4, wRadius * 0.13), 0, Math.PI * 2); m.fill();

    // Спорт-шлем (интеграл) с тёмным визором, полосой и бликом
    const hRad = Math.max(5.5, wRadius * 0.34);
    m.save();
    m.translate(headX, headY);
    m.rotate(-0.18 + tuck * 0.7);
    m.fillStyle = '#eef2fa';
    m.beginPath(); m.ellipse(0, 0, hRad * 1.12, hRad * 0.96, 0, 0, Math.PI * 2); m.fill();
    // Красная графика шлема
    m.strokeStyle = '#b83242'; m.lineWidth = Math.max(1.8, hRad * 0.22);
    m.beginPath(); m.arc(0, 0, hRad * 0.85, Math.PI * 0.95, Math.PI * 1.75); m.stroke();
    // Тёмный тонированный визор
    m.fillStyle = '#0e1422';
    m.beginPath();
    m.moveTo(hRad * 0.12, -hRad * 0.42);
    m.lineTo(hRad * 1.04, -hRad * 0.18);
    m.lineTo(hRad * 0.94, hRad * 0.30);
    m.lineTo(hRad * 0.14, hRad * 0.18);
    m.closePath(); m.fill();
    // Блик на визоре
    m.strokeStyle = 'rgba(130,210,255,0.75)'; m.lineWidth = 1.4;
    m.beginPath(); m.moveTo(hRad * 0.28, -hRad * 0.22); m.lineTo(hRad * 0.84, -hRad * 0.08); m.stroke();
    m.restore();

    m.restore();
  }

  function drawCars() {
    CQ.forEach(c => {
      const sp = sprite(c.i, c.col, c.ext, c.isPlayer, c.stickers);
      const baseX = c.r - c.w, w = c.w, gy = c.gy;
      if (!sp) { m.fillStyle = 'rgba(255,255,255,.08)'; m.fillRect(baseX, gy - w * 0.24, w, w * 0.24); return; }

      const sc = w / sp.cw, fullW = sp.body.width * sc, fullH = sp.body.height * sc;
      const airPx = Math.max(0, (c.z || 0) * (w / 4.4));
      const flatDrop = c.punctured ? (w * 0.016 + Math.sin(RT.T * 48) * 1.2) : 0;
      const ox = baseX - sp.pad * sc, oy = gy - (sp.M.wy + sp.M.wr) * sc - airPx + flatDrop;
      const lowDrop = sp.isBike ? 0 : (((c.ext?.low || 0) * 0.0075 + Math.min(8, c.susLv || 0) * 0.001 + (c.rideH || 0) * 0.003) * w);
      const squatPx = (c.squat || 0) * (w / 180), bouncePx = (c.bounce || 0) * (w / 240);
      const pitch = (c.pitch || 0) + (c.punctured ? 0.022 : 0);
      const yawScale = c.yaw != null ? Math.cos(c.yaw) : 1;
      const absYaw = Math.max(0.14, Math.abs(yawScale)), dir = yawScale >= 0 ? 1 : -1;

      m.save();
      if (c.yaw != null && Math.abs(c.yaw) > 0.01) {
        const cx = baseX + w * 0.5; m.translate(cx, gy); m.scale(dir * absYaw, 1); m.translate(-cx, -gy);
      }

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
        const hlCol = ['rgba(255,238,185,.24)', 'rgba(145,225,255,.28)', 'rgba(255,225,75,.27)', 'rgba(220,55,70,.28)'][c.ext?.hl || 0];
        const gr = m.createLinearGradient(hx, hy, hx + w * 0.76, hy); gr.addColorStop(0, hlCol); gr.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = gr; m.beginPath(); m.moveTo(hx, hy - 3); m.lineTo(hx + w * 0.76, hy - w * 0.095); m.lineTo(hx + w * 0.76, hy + w * 0.08); m.lineTo(hx, hy + 4); m.closePath(); m.fill();
        m.restore();
      }

      if (c.chute && c.v > 3 && !sp.isBike) {
        const tx = ox + sp.M.minX * sc, ty = oy + (sp.M.rearBotY - sp.M.bh * 0.14) * sc, chL = w * 0.42;
        m.strokeStyle = '#cfd6e0'; m.lineWidth = 1.2;
        m.beginPath(); m.moveTo(tx, ty); m.lineTo(tx - chL, ty - w * 0.06); m.moveTo(tx, ty); m.lineTo(tx - chL, ty + w * 0.06); m.stroke();
        m.fillStyle = '#9e2634'; m.beginPath(); m.arc(tx - chL, ty, w * 0.075, Math.PI * 0.5, Math.PI * 1.5); m.fill();
      }

      m.save();
      if (sp.isBike) {
        m.translate(0, bouncePx * 0.5);
        if (c.flame) {
          const fx = ox + sp.M.minX * sc - 2, fy = oy + (sp.M.rearBotY - sp.M.bh * 0.12) * sc, fl = w * (0.08 + Math.random() * 0.12);
          const fg = m.createLinearGradient(fx, fy, fx - fl, fy); fg.addColorStop(0, '#fff'); fg.addColorStop(0.4, c.nit ? '#5cc8ff' : '#ff9a33'); fg.addColorStop(1, 'rgba(255,80,0,0)');
          m.fillStyle = fg; m.beginPath(); m.moveTo(fx, fy - 3.4); m.lineTo(fx - fl, fy); m.lineTo(fx, fy + 3.4); m.closePath(); m.fill();
        }
        drawMotoRiderAndWheels(c, sp, ox, oy, sc, w, c.spin || 0, pitch);
      } else {
        m.translate(pivX, pivY + lowDrop + squatPx + bouncePx);
        m.rotate(pitch);
        m.translate(-pivX, -pivY);

        if (c.flame) {
          const fx = ox + sp.M.minX * sc - 2, fy = oy + (sp.M.rearBotY - sp.M.bh * 0.08) * sc, fl = w * (0.08 + Math.random() * 0.12);
          const fg = m.createLinearGradient(fx, fy, fx - fl, fy); fg.addColorStop(0, '#fff'); fg.addColorStop(0.4, c.nit ? '#5cc8ff' : '#ff9a33'); fg.addColorStop(1, 'rgba(255,80,0,0)');
          m.fillStyle = fg; m.beginPath(); m.moveTo(fx, fy - 3.8); m.lineTo(fx - fl, fy); m.lineTo(fx, fy + 3.8); m.closePath(); m.fill();
        }

        const rimIdx = c.ext?.rim || 0;
        const wheelImg = getWheelSprite(rimIdx, sp.M.stockTone, c.i, false);
        const wRadius = sp.M.wr * sc * 1.04;
        const wDiam = wRadius * 2;
        const spin = c.spin || 0;
        const drive = CARS[c.i]?.drive || 'rwd';
        const loadSquish = Math.min(0.055, Math.max(0, squatPx * 0.014));

        const drawWheelUnit = (wx, isRear) => {
          const cx = ox + wx * sc;
          const cy = oy + sp.M.wy * sc;
          const isDriven = (drive === 'awd') || (drive === 'rwd' && isRear) || (drive === 'fwd' && !isRear);
          const isFlat = c.punctured && !isRear;
          const syScale = isFlat ? 0.84 : (isDriven ? (1 - loadSquish) : 1);
          const sxScale = isFlat ? 1.06 : 1;

          m.save();
          m.translate(cx, cy + (1 - syScale) * wRadius * 0.65);
          m.scale(sxScale, syScale);

          if ((c.brkLv || 0) > 0) {
            m.fillStyle = c.brkLv >= 4 ? '#d99a38' : '#b82838';
            rrect(m, -wRadius * 0.45, -wRadius * 0.2, wRadius * 0.16, wRadius * 0.4, 2);
            m.fill();
          }

          m.save();
          m.rotate(spin);
          m.imageSmoothingEnabled = true;
          m.imageSmoothingQuality = 'high';
          m.drawImage(wheelImg, -wRadius, -wRadius, wDiam, wDiam);
          m.restore();
          m.restore();
        };

        drawWheelUnit(sp.M.wx1, true);
        drawWheelUnit(sp.M.wx2, false);

        m.imageSmoothingEnabled = true;
        m.imageSmoothingQuality = 'high';
        m.drawImage(sp.body, ox, oy, fullW, fullH);

        if (c.brkOn || c.rev) {
          const tx = ox + sp.M.minX * sc, ty = oy + (sp.M.rearTopY + sp.M.bh * 0.16) * sc;
          const glow = m.createRadialGradient(tx, ty + 2, 1, tx, ty + 2, w * 0.06);
          glow.addColorStop(0, c.rev ? 'rgba(255,255,255,.95)' : 'rgba(240,35,45,.95)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = glow; m.beginPath(); m.arc(tx, ty + 2, w * 0.06, 0, 7); m.fill();
        }

        drawWheelUnit(sp.M.wx1, true);
        drawWheelUnit(sp.M.wx2, false);
      }

      m.restore();
      m.restore();
    });
    CQ.length = 0;
  }
// ===== ШОУРУМ-ГАРАЖ, ОТДЕЛЬНАЯ АВТОМАСТЕРСКАЯ И ДИНОСТЕНД =====
  function buildStageCanvas(w, h, mode) {
    const sc = lowQuality ? 1.5 : 2.5, oc = document.createElement('canvas');
    oc.width = Math.round(w * sc); oc.height = Math.round(h * sc);
    const x = oc.getContext('2d'); x.setTransform(sc, 0, 0, sc, 0, 0);
    const flY = h * 0.74;

    const wallG = x.createLinearGradient(0, 0, 0, flY);
    if (mode === 'garage') {
      wallG.addColorStop(0, '#090b11'); wallG.addColorStop(0.55, '#131722'); wallG.addColorStop(1, '#0e1119');
    } else if (mode === 'workshop') {
      wallG.addColorStop(0, '#0b0c12'); wallG.addColorStop(0.55, '#171923'); wallG.addColorStop(1, '#11131b');
    } else {
      wallG.addColorStop(0, '#080a10'); wallG.addColorStop(0.6, '#121621'); wallG.addColorStop(1, '#0d1018');
    }
    x.fillStyle = wallG; x.fillRect(0, 0, w, flY);

    x.strokeStyle = 'rgba(255,255,255,.035)'; x.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const px = (w / 8) * i;
      x.beginPath(); x.moveTo(px, h * 0.08); x.lineTo(px, flY); x.stroke();
    }
    x.fillStyle = '#0a0c12'; x.fillRect(0, 0, w, h * 0.085);

    const lampCol = mode === 'workshop' ? 'rgba(217,154,56,.15)' : 'rgba(220,230,248,.13)';
    const beam = x.createRadialGradient(w * 0.5, h * 0.09, 6, w * 0.5, h * 0.45, w * 0.48);
    beam.addColorStop(0, lampCol); beam.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = beam; x.fillRect(0, h * 0.08, w, flY - h * 0.08);
    x.fillStyle = mode === 'workshop' ? '#e0b05c' : '#dce4f2';
    rrect(x, w * 0.34, h * 0.082, w * 0.32, 3, 2); x.fill();

    if (mode === 'garage') {
      const gx = w * 0.20, gw = w * 0.60, gy = h * 0.16, gh = flY - gy;
      x.fillStyle = '#0d1017'; x.fillRect(gx, gy, gw, gh);
      x.strokeStyle = '#232a3b'; x.lineWidth = 1.5; x.strokeRect(gx, gy, gw, gh);
      x.strokeStyle = 'rgba(255,255,255,.025)'; x.lineWidth = 1;
      for (let r = gy + 12; r < flY; r += 12) { x.beginPath(); x.moveTo(gx, r); x.lineTo(gx + gw, r); x.stroke(); }

      const nx = w * 0.39, ny = h * 0.19, nw = w * 0.22, nh = h * 0.12;
      x.fillStyle = '#110d12'; rrect(x, nx, ny, nw, nh, 5); x.fill();
      x.strokeStyle = '#9e2634'; x.lineWidth = 1.6; x.stroke();
      x.fillStyle = '#eef2fa'; x.font = `700 ${Math.max(10, Math.round(w * 0.032))}px "JetBrains Mono",monospace`;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GARAGE', nx + nw * 0.5, ny + nh * 0.54);
    } else if (mode === 'workshop') {
      x.fillStyle = '#131722'; x.fillRect(w * 0.04, h * 0.26, w * 0.16, flY - h * 0.26);
      x.strokeStyle = '#2a3245'; x.lineWidth = 1.5; x.strokeRect(w * 0.04, h * 0.26, w * 0.16, flY - h * 0.26);
      for (let s = 1; s <= 3; s++) {
        const sy = h * 0.26 + s * ((flY - h * 0.26) / 4);
        x.beginPath(); x.moveTo(w * 0.04, sy); x.lineTo(w * 0.20, sy); x.stroke();
      }

      const cg = x.createLinearGradient(w * 0.81, 0, w * 0.96, 0);
      cg.addColorStop(0, '#7d1e29'); cg.addColorStop(1, '#4a1018');
      x.fillStyle = cg; rrect(x, w * 0.81, h * 0.46, w * 0.15, flY - h * 0.46, 3); x.fill();
      x.strokeStyle = '#222633'; x.lineWidth = 1;
      for (let d = 1; d <= 4; d++) {
        const dy = h * 0.46 + d * ((flY - h * 0.46) / 5);
        x.beginPath(); x.moveTo(w * 0.82, dy); x.lineTo(w * 0.95, dy); x.stroke();
      }

      const nx = w * 0.35, ny = h * 0.18, nw = w * 0.30, nh = h * 0.12;
      x.fillStyle = '#15120e'; rrect(x, nx, ny, nw, nh, 5); x.fill();
      x.strokeStyle = '#d99a38'; x.lineWidth = 1.6; x.stroke();
      x.fillStyle = '#f2d08a'; x.font = `700 ${Math.max(10, Math.round(w * 0.030))}px "JetBrains Mono",monospace`;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('WORKSHOP', nx + nw * 0.5, ny + nh * 0.54);
    } else {
      x.fillStyle = '#1d2331'; x.fillRect(w * 0.84, h * 0.46, w * 0.12, flY - h * 0.46);
      x.strokeStyle = '#d99a38'; x.lineWidth = 1.5; x.strokeRect(w * 0.84, h * 0.46, w * 0.12, flY - h * 0.46);
    }

    const fl = x.createLinearGradient(0, flY, 0, h);
    fl.addColorStop(0, '#181d28'); fl.addColorStop(0.45, '#11151e'); fl.addColorStop(1, '#090b10');
    x.fillStyle = fl; x.fillRect(0, flY, w, h - flY);
    x.fillStyle = '#272f42'; x.fillRect(0, flY, w, 1.5);

    if (mode === 'workshop') {
      x.fillStyle = '#0d1017'; rrect(x, w * 0.18, h * 0.815, w * 0.64, h * 0.05, 4); x.fill();
      x.strokeStyle = 'rgba(217,154,56,.45)'; x.lineWidth = 1.4; x.stroke();
    } else {
      x.strokeStyle = mode === 'garage' ? 'rgba(158,38,52,.36)' : 'rgba(217,154,56,.32)';
      x.lineWidth = 1.6;
      x.beginPath(); x.ellipse(w * 0.5, h * 0.835, w * 0.39, h * 0.08, 0, 0, 7); x.stroke();
    }
    return oc;
  }

  function drawGarageOrDyno(w, h, mode) {
    const key = Math.round(w) + '_' + Math.round(h) + '_' + mode + '_' + (lowQuality ? 1 : 0);
    if (bgKey !== key || !bgCache) { bgCache = buildStageCanvas(w, h, mode); bgKey = key; }
    m.drawImage(bgCache, 0, 0, w, h);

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

  // ===== 2.5D ДРАГ-ТРАССА (ПОДДЕРЖКА СНЕГА, ЛЬДА И СНЕГОПАДА) =====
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
      const tTxt = `LV${lvl()} · ★${S.rep} · ●${onl}${pingStr}`;
      if (tTxt !== lastTroTxt) { lastTroTxt = tTxt; const el = $('#tro'); if (el) el.textContent = tTxt; }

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
        cityDraw(w, h);
        const c = RT.C, dk = curCityDk(), q = st(S.cur);
        const sp = c ? Math.hypot(c.vx, c.vy) : 0;
        shU = {
          time: RT.T, speed: Math.min(1, sp / 240), wet: DIST[dk]?.wet ? 1 : 0,
          nit: (c && (c.nit || RT.K.KeyN) && c.n2 > 0) ? 1 : 0,
          night: getTimeOfDay(dk, true) === 1 ? 0.1 : 0.9, mode: 2,
          carX: 0.5, carY: 0.5, hl: HL_RGB[q.ext.hl || 0], neo: NEO_RGB[q.ext.neo || 0], lampPhase: 0
        };
      } else if (RT.mode === 'wash') {
        washDraw(w, h);
      } else if (RT.mode === 'garage' || RT.garOpen) {
        const isDyno = RT.garTab === 4, dy = RT.dy;
        const stageMode = isDyno ? 'dyno' : (RT.sheet === 'workshop' ? 'workshop' : 'garage');
        drawGarageOrDyno(w, h, stageMode);
        const q = st(S.cur);
        const isBike = !!CARS[S.cur].bike;
        const baseLen = isBike ? 3.25 : CARS[S.cur].len;
        const gw = Math.min(w * 0.74, h * 1.48) * baseLen / 4.5;

        CQ.push({
          i: S.cur, r: w / 2 + gw / 2, gy: h * 0.82, w: gw, col: q.c, refl: !isDyno, isPlayer: true, isDay: false,
          yaw: isDyno ? 0 : (RT.garYaw || 0), rideH: q.rideH || 0,
          spin: isDyno ? dy.spin : RT.T * 0.45, pitch: isDyno ? dy.pitch : 0,
          wheelie: isDyno && dy.run && isBike ? 0.14 * Math.sin(dy.p * Math.PI) : 0,
          forkComp: isDyno && dy.run && isBike ? 0.22 : 0,
          bounce: isDyno && dy.run ? Math.sin(RT.T * 42) * 0.7 : Math.sin(RT.T * 2) * 0.22,
          ext: q.ext, brkLv: q.u[5], susLv: q.u[7], hlOn: 1, flame: isDyno && dy.flame > 0
        });
        drawCars();

        m.fillStyle = 'rgba(11,14,20,.84)'; rrect(m, 10, 10, Math.min(w - 122, 235), 24, 6); m.fill();
        m.fillStyle = '#fff'; m.font = '700 11px "JetBrains Mono",monospace'; m.textAlign = 'left'; m.fillText(CARS[S.cur].n, 17, 25);
        if (!isBike) drawPlateCanvas(m, w - 106, 11, q.plate, 1);
        if (!isDyno) {
          m.fillStyle = 'rgba(216,222,235,.55)'; m.font = '600 9px "Inter",sans-serif'; m.textAlign = 'center';
          m.fillText('◀ свайп для вращения ▶', w * 0.5, h - 7);
        }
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
        const myLen = CARS[S.cur].bike ? 2.95 : CARS[S.cur].len;
        const aiLen = CARS[R.ci].bike ? 2.95 : CARS[R.ci].len;
        const myCarW = myLen * ppm * 1.02, meElev = elevPx(me.x), aiElev = elevPx(ai.x);
        const meSlope = -trackElevation(R.dk, me.x).slope * 0.03, aiSlope = -trackElevation(R.dk, ai.x).slope * 0.03;

        if (!R.ta) {
          CQ.push({
            i: R.ci, r: toX(ai.x), gy: h * 0.728 + aiElev * 0.65, w: aiLen * ppm * 0.93,
            col: R.oppCol != null ? R.oppCol : (R.ci + 3) % COL.length, ext: R.oppExt || undefined,
            isPlayer: false, isDay, wetRefl: R.wet || !isDay, z: ai.z || 0, spin: ai.spin, pitch: ai.pitch + aiSlope,
            wheelie: ai.wheelie || 0, forkComp: ai.forkComp || 0,
            squat: ai.squat || 0, bounce: ai.bounce,
            brkOn: ai.brkOn, nit: ai.nit, slipOn: (ai.slipLevel || 0) > 0.2, v: ai.v, hlOn: 1
          });
        }
        CQ.push({
          i: S.cur, r: toX(me.x), gy: h * 0.882 + meElev * 0.85, w: myCarW, col: st(S.cur).c, isPlayer: true, isDay,
          wetRefl: R.wet || !isDay, rideH: st(S.cur).rideH || 0, z: me.z || 0, punctured: !!me.punctured,
          spin: me.spin, pitch: me.pitch + meSlope, wheelie: me.wheelie || 0, forkComp: me.forkComp || 0,
          squat: me.squat || 0, bounce: me.bounce,
          ext: st(S.cur).ext, brkLv: st(S.cur).u[5], susLv: st(S.cur).u[7],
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

        // Падающий снег на зимних драг-локациях
        if (R.snow) {
          m.fillStyle = 'rgba(235,246,255,.82)';
          const flCnt = lowQuality ? 26 : 54;
          for (let k = 0; k < flCnt; k++) {
            const fx = (((hs(k * 7.3) * w - RT.T * (38 + me.v * 3.8)) % w) + w) % w;
            const fy = ((hs(k * 13.7) * h + RT.T * (65 + (k % 4) * 18)) % (h * 0.905));
            m.beginPath(); m.arc(fx, fy, 1.3 + (k % 3) * 0.7, 0, Math.PI * 2); m.fill();
          }
        } else if (R.wet && (lowQuality || !window.NDShaders?.isEnabled())) {
          m.fillStyle = 'rgba(10,14,24,.22)'; m.fillRect(0, 0, w, h * 0.905); m.strokeStyle = 'rgba(185,220,250,.45)'; m.lineWidth = 1;
          for (let k = 0; k < 38; k++) { const rx = (hs(k) * w + RT.T * 90 + me.v * 4) % w, ry = (hs(k + 5) * h * 0.9 + RT.T * 460) % (h * 0.9); m.beginPath(); m.moveTo(rx, ry); m.lineTo(rx - 4, ry + 11); m.stroke(); }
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
          if (R.oppPlate && R.oppPlate.style && !CARS[R.ci].bike) drawPlateCanvas(m, w - 84, 10, R.oppPlate, 0.74);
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

        const q = st(S.cur);
        shU = {
          time: RT.T, speed: spdR, wet: R.wet ? 1 : 0, nit: me.nit ? 1 : 0,
          night: isDay ? 0.08 : (R.tod === 4 ? 1.0 : 0.65), mode: 1,
          carX: Math.max(0.1, Math.min(0.9, (toX(me.x) - myCarW * 0.5) / w)),
          carY: 0.78, hl: HL_RGB[q.ext.hl || 0], neo: NEO_RGB[q.ext.neo || 0],
          lampPhase: me.x * 0.065
        };
      }

      if (RT.mode === 'city' || RT.mode === 'wash') cityHud(w, h);

      if (shU && !lowQuality && window.NDShaders?.isEnabled()) {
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
  function gauges() {
    const k = cvs('#gg'); if (!k || !RT.R) return;
    const { x, w, h } = k, me = RT.R.me, r = Math.min(h * 0.45, w * 0.20), mx = Math.ceil(me.max / 1000) * 1000, gz = Math.max(0.76, 0.86 - 0.01 * Math.min(10, me.clt));
    const stepRpm = mx > 10000 ? 2000 : 1000;
    const dial = (cx, cy, val, max, step, lab, red, fmt) => {
      x.lineWidth = 4; x.strokeStyle = '#232838'; x.beginPath(); x.arc(cx, cy, r, 0.75 * Math.PI, 2.25 * Math.PI); x.stroke();
      if (red) {
        x.strokeStyle = '#3fb977'; x.beginPath(); x.arc(cx, cy, r, (0.75 + 1.5 * red * gz / 0.93) * Math.PI, (0.75 + 1.5 * red) * Math.PI); x.stroke();
        x.strokeStyle = '#9e2634'; x.beginPath(); x.arc(cx, cy, r, (0.75 + 1.5 * red) * Math.PI, 2.25 * Math.PI); x.stroke();
      }
      x.fillStyle = '#8b95a8'; x.font = '700 8px "JetBrains Mono",monospace'; x.textAlign = 'center';
      for (let v = 0; v <= max; v += step) {
        const a = (0.75 + 1.5 * v / max) * Math.PI; x.strokeStyle = '#5c667d'; x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke();
        x.fillText(fmt(v), cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14) + 3);
      }
      const a = (0.75 + 1.5 * Math.min(1.03, Math.abs(val) / max)) * Math.PI;
      x.strokeStyle = '#d99a38'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); x.stroke();
      x.fillStyle = '#d99a38'; x.beginPath(); x.arc(cx, cy, 3.5, 0, 7); x.fill();
      x.fillStyle = '#8b95a8'; x.font = '700 8.5px "JetBrains Mono",monospace'; x.fillText(lab, cx, cy + r * 0.68);
    };
    dial(w * 0.21, h * 0.53, me.rpm, mx, stepRpm, 'RPM x1000', me.max * 0.93 / mx, v => v / 1000);
    dial(w * 0.79, h * 0.53, Math.abs(me.v) * 3.6, 500, 100, 'KM/H', 0, v => v);
    const q = me.rpm / me.max;
    x.fillStyle = q > gz && q < 0.985 ? '#3fb977' : q >= 0.985 ? '#c94552' : '#232838'; x.beginPath(); x.arc(w * 0.5, 14, 6, 0, 7); x.fill();
    const gTxt = me.gear === -1 ? 'R' : (me.gear || 'N');
    x.fillStyle = me.sf > 0 ? '#fff' : (me.gear === -1 ? '#c94552' : '#d99a38');
    x.font = `700 ${me.sf > 0 ? 34 : 30}px "JetBrains Mono",monospace`; x.textAlign = 'center'; x.fillText(gTxt, w * 0.5, h * 0.54 + 5);
    if ((me.wheelie || 0) > 0.14) { x.fillStyle = '#d99a38'; x.font = '700 8px "JetBrains Mono",monospace'; x.fillText('ВИЛЛИ!', w * 0.5, h * 0.54 + 21); }
    else if ((me.z || 0) > 0.15) { x.fillStyle = '#52a5e0'; x.font = '700 8px "JetBrains Mono",monospace'; x.fillText('ПОЛЁТ!', w * 0.5, h * 0.54 + 21); }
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
    // ===== ГОРОД: БЕЗ ЗАСТРЕВАНИЙ, GTA-5 GPS, МИНИКАРТА, NPC-ПЕШЕХОДЫ, СВЕТОФОРЫ, ДЕКОР, СНЕГ И УМНЫЕ КОПЫ =====
  const TS = 36, BLK = 16, RW = 4, BLK_PX = TS * BLK;
  const md = (a, n) => ((a % n) + n) % n;
  const JN = { delivery: 'ДОСТАВКА', checkpoints: 'ЧЕКПОИНТЫ', chase: 'ПОГОНЯ', speedtrap: 'РАДАР' };
  const MODE_NAMES = { free: 'СВОБОДНАЯ ЕЗДА', tag: 'ДОГОНЯЛКИ', knockout: 'ВЫШИБАЛЫ', cops: 'ПОБЕГ ОТ КОПОВ' };
  const curCityDk = () => (RT.cityLoc != null ? RT.cityLoc : 0);
  const isCitySnow = dk => !!(DIST[dk]?.snow || S.winterMode);

  let koOutCD = 0, koHitCD = 0;
  let wantedStars = 0, wantedDecay = 0, redLightCD = 0;
  const tracers = [];
  const citySnowflakes = Array.from({ length: 58 }, () => ({ x: Math.random(), y: Math.random(), r: 1.3 + Math.random() * 2.1, sp: 0.22 + Math.random() * 0.42 }));

  // Цикл светофоров: 0 = N-S зелёный / E-W красный, 1 = жёлтый, 2 = E-W зелёный / N-S красный, 3 = жёлтый
  function getTrafficSignal() {
    const cyc = RT.T % 14;
    if (cyc < 5.5) return { ns: 'green', ew: 'red' };
    if (cyc < 7.0) return { ns: 'yellow', ew: 'red' };
    if (cyc < 12.5) return { ns: 'red', ew: 'green' };
    return { ns: 'red', ew: 'yellow' };
  }

  // Прокладка GPS-маршрута по улицам (как в GTA 5)
  function buildGpsRoute(c, tx, ty) {
    if (!c || !Number.isFinite(tx) || !Number.isFinite(ty) || Math.abs(tx) > 1e7) return [];
    const roadMid = RW * TS * 0.5;
    const bx0 = Math.round((c.x - roadMid) / BLK_PX);
    const by0 = Math.round((c.y - roadMid) / BLK_PX);
    const bx1 = Math.round((tx - roadMid) / BLK_PX);
    const by1 = Math.round((ty - roadMid) / BLK_PX);

    const maxSteps = 12;
    const clampedBx1 = Math.max(bx0 - maxSteps, Math.min(bx0 + maxSteps, bx1));
    const clampedBy1 = Math.max(by0 - maxSteps, Math.min(by0 + maxSteps, by1));

    const startKey = bx0 + ',' + by0;
    const queue = [{ bx: bx0, by: by0, path: [{ bx: bx0, by: by0 }] }];
    const seen = new Set([startKey]);
    let bestPath = queue[0].path;
    let bestDist = Math.hypot(bx1 - bx0, by1 - by0);

    while (queue.length && queue.length < 320) {
      const cur = queue.shift();
      const dGoal = Math.hypot(bx1 - cur.bx, by1 - cur.by);
      if (dGoal < bestDist) { bestDist = dGoal; bestPath = cur.path; }
      if (cur.bx === clampedBx1 && cur.by === clampedBy1) { bestPath = cur.path; break; }
      if (cur.path.length > maxSteps * 2) continue;

      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nbx = cur.bx + dx, nby = cur.by + dy, nk = nbx + ',' + nby;
        if (seen.has(nk)) continue;
        seen.add(nk);
        queue.push({ bx: nbx, by: nby, path: [...cur.path, { bx: nbx, by: nby }] });
      }
    }

    const pts = [{ x: c.x, y: c.y }];
    // Привязка к ближайшей точке перекрёстка / проспекта
    const startNodeX = bx0 * BLK_PX + roadMid;
    const startNodeY = by0 * BLK_PX + roadMid;
    if (bestPath.length > 1) {
      const n1 = bestPath[1];
      if (n1.bx !== bx0) pts.push({ x: c.x, y: startNodeY });
      else pts.push({ x: startNodeX, y: c.y });
    }
    for (let i = 1; i < bestPath.length; i++) {
      const nd = bestPath[i];
      pts.push({ x: nd.bx * BLK_PX + roadMid, y: nd.by * BLK_PX + roadMid });
    }
    pts.push({ x: tx, y: ty });
    return pts;
  }

  function blockType(bx, by) {
    if (bx === 0 && by === 0) return 'roundabout';
    if (bx === 1 && by === 0) return 'garage_hub';
    if (bx === 0 && by === 1) return 'gas';
    const h = hs(bx * 7.3 + by * 13.9);
    if (h < 0.22) return 'roundabout';
    if (h < 0.42) return 'scurve';
    if (h < 0.58) return 'chicane';
    if (h < 0.72) return 'park';
    if (h < 0.86) return 'tower';
    return 'chinatown';
  }

  function solidGrid(x, y) {
    const bx = Math.floor(x / BLK_PX), by = Math.floor(y / BLK_PX);
    const lx = md(x, BLK_PX), ly = md(y, BLK_PX);
    const roadW = RW * TS;
    const bt = blockType(bx, by);

    if (bt === 'roundabout') {
      const rCx = roadW * 0.5, rCy = roadW * 0.5;
      const dRing = Math.hypot(lx - rCx, ly - rCy);
      if (dRing < TS * 0.90) return true;
      if (dRing < TS * 2.55) return false;
    }

    if (lx < roadW || ly < roadW) return false;

    const sx = lx - roadW, sy = ly - roadW, sw = BLK_PX - roadW, sh = BLK_PX - roadW;
    // Тротуар проезжаемый по краям (0.85 * TS), чтобы машина не застревала у бордюров
    if (sx < TS * 0.82 || sy < TS * 0.82 || sx > sw - TS * 0.82 || sy > sh - TS * 0.82) return false;

    if (bt === 'scurve') {
      if (sy > sh * 0.20 && sy < sh * 0.44 && sx < sw * 0.70) return false;
      if (sx > sw * 0.46 && sx < sw * 0.70 && sy >= sh * 0.20 && sy <= sh * 0.80) return false;
      if (sy > sh * 0.56 && sy < sh * 0.80 && sx > sw * 0.46) return false;
    } else if (bt === 'chicane') {
      if (sx > sw * 0.36 && sx < sw * 0.62 && sy < sh * 0.66) return false;
      if (sy > sh * 0.42 && sy < sh * 0.66 && sx >= sw * 0.36) return false;
    } else if (bt === 'gas' || bt === 'garage_hub') {
      if (sy < sh * 0.48) return false;
    }
    return true;
  }

  // Проверка круглого хитбокса машины и защита от застревания в стенах
  function carCollidesAt(x, y, rad = 11) {
    return solidGrid(x, y) || solidGrid(x + rad, y) || solidGrid(x - rad, y) || solidGrid(x, y + rad) || solidGrid(x, y - rad);
  }

  function pushOutOfWalls(ent, rad = 11) {
    if (!carCollidesAt(ent.x, ent.y, rad)) return false;
    for (let step = 8; step <= 96; step += 8) {
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const tx = ent.x + Math.cos(ang) * step, ty = ent.y + Math.sin(ang) * step;
        if (!carCollidesAt(tx, ty, rad)) { ent.x = tx; ent.y = ty; return true; }
      }
    }
    // Аварийный возврат на центр ближайшей дороги
    const roadMid = RW * TS * 0.5;
    ent.x = Math.round((ent.x - roadMid) / BLK_PX) * BLK_PX + roadMid;
    ent.y = Math.round((ent.y - roadMid) / BLK_PX) * BLK_PX + roadMid;
    return true;
  }

  function moveCarSmoothly(ent, nx, ny, rad = 11) {
    let hit = false;
    if (!carCollidesAt(nx, ent.y, rad)) ent.x = nx;
    else { ent.vx *= -0.22; hit = true; }
    if (!carCollidesAt(ent.x, ny, rad)) ent.y = ny;
    else { ent.vy *= -0.22; hit = true; }
    if (carCollidesAt(ent.x, ent.y, rad)) pushOutOfWalls(ent, rad);
    return hit;
  }

  const np = n => n.v ? [n.fix, n.pos] : [n.pos, n.fix];
  function npcGrid(init) {
    const v = Math.random() < 0.5, d = Math.random() < 0.5 ? 1 : -1, c = RT.C;
    const i = Math.round((v ? c.x : c.y) / BLK_PX) + Math.floor(Math.random() * 3) - 1;
    const al = v ? c.y : c.x, off = init ? Math.random() * 820 - 410 : (Math.random() < 0.5 ? 1 : -1) * (520 + Math.random() * 110);
    const sp = 56 + Math.random() * 42;
    return { v, d, fix: i * BLK_PX + (v ? (d > 0 ? 34 : 108) : (d > 0 ? 108 : 34)), pos: al + off, sp, b: sp, c: Math.floor(Math.random() * COL.length), p: CARS[Math.floor(Math.random() * Math.min(40, CARS.length))].p };
  }

  // ===== NPC-ПЕШЕХОДЫ НА ТРОТУАРАХ И ПЕРЕХОДАХ =====
  const PED_JACKETS = ['#b83242', '#35669c', '#3d7d57', '#c78c2e', '#6f4ca8', '#485468', '#c95b34', '#d4dce8'];
  const PED_HAIRS = ['#1a1b22', '#4a3022', '#c99338', '#8c3a2b', '#cfd6e0'];

  function spawnPed(c, init = false) {
    const bx = Math.floor((c.x + (Math.random() - 0.5) * 900) / BLK_PX);
    const by = Math.floor((c.y + (Math.random() - 0.5) * 900) / BLK_PX);
    const roadW = RW * TS;
    const alongX = Math.random() < 0.5;
    const side = Math.random() < 0.5 ? 0 : 1;
    let x, y, vx, vy;
    const spd = 18 + Math.random() * 14;
    if (alongX) {
      x = bx * BLK_PX + roadW + Math.random() * (BLK_PX - roadW);
      y = by * BLK_PX + (side ? (roadW + 14) : (BLK_PX - 14));
      vx = (Math.random() < 0.5 ? 1 : -1) * spd; vy = 0;
    } else {
      x = bx * BLK_PX + (side ? (roadW + 14) : (BLK_PX - 14));
      y = by * BLK_PX + roadW + Math.random() * (BLK_PX - roadW);
      vx = 0; vy = (Math.random() < 0.5 ? 1 : -1) * spd;
    }
    if (!init && Math.hypot(x - c.x, y - c.y) < 260) { x += 360; y += 260; }
    return {
      x, y, vx, vy, phase: Math.random() * 6.28,
      state: 'walk', hitT: 0,
      jacket: PED_JACKETS[Math.floor(Math.random() * PED_JACKETS.length)],
      hair: PED_HAIRS[Math.floor(Math.random() * PED_HAIRS.length)]
    };
  }

  function cityZoneCenter(dk) {
    const D = DIST[dk] || DIST[0];
    const [sx, sy] = D.spawn || [0, 0];
    return { x: sx * BLK_PX + RW * TS * 0.5 + 58, y: sy * BLK_PX + RW * TS * 0.5 };
  }

  // ===== УМНАЯ ПОЛИЦИЯ (ДО 3 ЭКИПАЖЕЙ: ПЕРЕХВАТЧИК, ПРЕСЛЕДОВАТЕЛЬ, ФЛАНГОВЫЙ СТРЕЛОК) =====
  function spawnCopUnit(c, roleIdx) {
    const roadMid = RW * TS * 0.5;
    const ang = c.a + (roleIdx === 0 ? 0.35 : (roleIdx === 1 ? -0.95 : 2.8));
    const dist = 250 + roleIdx * 95;
    const cx = Math.round((c.x + Math.cos(ang) * dist - roadMid) / BLK_PX) * BLK_PX + roadMid;
    const cy = Math.round((c.y + Math.sin(ang) * dist - roadMid) / BLK_PX) * BLK_PX + roadMid;
    const roles = ['intercept', 'flank', 'pursuit'];
    return {
      x: cx, y: cy, a: Math.atan2(c.y - cy, c.x - cx), vx: 0, vy: 0,
      role: roles[roleIdx % roles.length],
      flankSide: roleIdx % 2 === 0 ? 1 : -1,
      caught: 0, shootCD: 1.0 + roleIdx * 0.5, stuckT: 0
    };
  }

  function addWanted(starsDelta, reason) {
    const prev = wantedStars;
    wantedStars = Math.min(5, wantedStars + starsDelta);
    wantedDecay = 18;
    const targetCops = wantedStars >= 3 ? 3 : (wantedStars >= 2 ? 2 : 1);
    while (RT.COPS.length < targetCops && RT.C) {
      RT.COPS.push(spawnCopUnit(RT.C, RT.COPS.length));
    }
    RT.COP = RT.COPS[0] || null;
    if (reason) say(`${reason} (${'★'.repeat(wantedStars)})`, 1.8);
    if (wantedStars > prev) window.NDAudio?.beep(620, 0.14, 'sawtooth', 0.06);
  }

  let hwyCars = [];
  function setupScene(dk, forceGrid = false) {
    RT.cityLoc = dk;
    const D = DIST[dk] || DIST[0];
    const inCoop = window.NDOnline?.state?.room?.kind === 'city';
    // Для миссий и коопа всегда включаем городскую сетку (фикс 14-15 миссий на Магистрали!)
    RT.cityScene = (!forceGrid && !inCoop && !RT.J && D.id === 'elite') ? 'highway' : 'grid';
    const s = stats(S.cur), mv = Math.min(340, 150 + Math.min(1800, s.hp) / s.w * 175);
    RT.C = {
      x: 0, y: 0, a: -Math.PI / 2, av: 0, vx: 0, vy: 0, vf: 0, vl: 0,
      steerAng: 0, wheelSpin: 0,
      mv, ac: mv * 1.28, brk: s.brk, sus: Math.min(12, s.sus), n2: s.n2o ? 1 : 0,
      nit: false, brake: false, drf: false, gasB: false, lt: false, rt: false,
      rpm: 1200, skid: [], smoke: []
    };
    RT.COPS = []; RT.COP = null; wantedStars = 0; wantedDecay = 0; redLightCD = 0;
    tracers.length = 0;

    if (RT.cityScene === 'grid') {
      const zc = cityZoneCenter(dk);
      RT.C.x = zc.x + (inCoop ? (Math.random() - 0.5) * 44 : 0);
      RT.C.y = zc.y + (inCoop ? (Math.random() - 0.5) * 44 : 0);
      pushOutOfWalls(RT.C, 11);
      RT.C.a = -Math.PI / 2;
      RT.N = []; for (let k = 0; k < (inCoop ? 5 : 8); k++) RT.N.push(npcGrid(true));
      RT.PEDS = []; for (let k = 0; k < (lowQuality ? 10 : 18); k++) RT.PEDS.push(spawnPed(RT.C, true));
    } else {
      RT.C.x = 24; RT.C.y = 0; RT.C.a = -Math.PI / 2;
      RT.PEDS = [];
      hwyCars = [];
      const lanes = [-108, -38, 38, 108];
      for (let k = 0; k < 10; k++) {
        const ln = lanes[k % 4], isTruck = k % 5 === 0;
        hwyCars.push({ x: ln, y: -150 - k * 155, sp: isTruck ? 75 : (95 + Math.random() * 55), truck: isTruck, passed: false, c: Math.floor(Math.random() * COL.length), p: CARS[k % Math.min(40, CARS.length)].p });
      }
    }
    RT.cam = { x: RT.C.x - innerWidth / 2, y: RT.C.y - innerHeight / 2 };
    RT.zoom = RT.zb; RT.nearSpot = null;
    window.NDOnline?.pushPresence(dk, 'city');
  }

  function enterCity(dk, forceGrid = false) {
    if (!S.o[S.cur]) return;
    dropBgCache();
    document.body.classList.add('city');
    document.body.classList.remove('mapmode', 'sheet-open', 'gar-open', 'drift');
    document.body.classList.toggle('btnctl', S.set.ctl === 'btn');
    window.NDMap?.setActive(false);
    RT.garOpen = false; RT.mode = 'city';
    setupScene(dk != null ? dk : (RT.cityLoc || 0), forceGrid);
    window.NDAudio?.init();
    const rm = window.NDOnline?.state?.room;
    say(rm && rm.kind === 'city' ? `КОМНАТА ${rm.code} · ${DIST[RT.cityLoc].n.toUpperCase()}` : DIST[RT.cityLoc].full.toUpperCase(), 1.8);
    ui();
  }
  function teleportToLoc(dk) { if (RT.mode !== 'city') enterCity(dk); else { setupScene(dk); say('РАЙОН: ' + DIST[dk].full.toUpperCase(), 1.6); } }
  function exitCity() {
    document.body.classList.remove('city');
    RT.mode = 'map'; RT.C = null; RT.J = null; RT.COP = null; RT.COPS = []; RT.PEDS = []; RT.nearSpot = null; wantedStars = 0;
    if (window.NDOnline?.state?.room?.kind === 'city') window.NDOnline.leaveRoom();
    window.NDAudio?.updateEngine({ on: false });
    window.NDShaders?.hide(cv);
    window.NDMap?.setActive(true);
    window.NDOnline?.pushPresence(RT.cityLoc || 0, 'map');
    save(); ui();
  }

  function nextCheckpointPos(c) {
    const roadMid = RW * TS * 0.5;
    const baseBx = Math.round((c.x - roadMid) / BLK_PX);
    const baseBy = Math.round((c.y - roadMid) / BLK_PX);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    const pick = dirs[Math.floor(Math.random() * dirs.length)];
    const mult = Math.random() < 0.5 ? 1 : 2;
    return {
      tx: (baseBx + pick[0] * mult) * BLK_PX + roadMid,
      ty: (baseBy + pick[1] * mult) * BLK_PX + roadMid
    };
  }

  function startCityJob(ord) {
    if (!ord) return;
    if (ord.kind === 'street' || ord.kind === 'ta' || ord.kind === 'clan') {
      const dk = ord.dk || 0, s = stats(S.cur);
      if (ord.kind === 'ta') startRace(null, { ta: 1, name: ord.title, car: 0, hp: 100, prize: ord.pay, dist: DIST[dk].dist, wet: DIST[dk].wet, dk });
      else {
        const ci = Math.floor(Math.random() * CARS.length);
        startRace(null, { clanOrder: ord.kind === 'clan', name: ord.title, car: ci, hp: Math.max(72, Math.round((s.pi * (0.91 + Math.random() * 0.11) * CARS[ci].w) / 1000)), prize: ord.pay, dist: DIST[dk].dist, wet: DIST[dk].wet, dk });
      }
      return;
    }
    const targetDk = ord.dk || 0;
    // Всегда запускаем в городской сетке (forceGrid = true), чтобы метки и GPS никогда не пропадали
    enterCity(targetDk, true);
    const c = RT.C;
    const roadMid = RW * TS * 0.5;
    RT.J = {
      k: ord.kind, title: ord.title, pay: ord.pay, storyEp: ord.storyEp ?? null,
      int: 100, cpLeft: ord.checkpoints || 6, targetSpeed: ord.targetSpeed || 165, peakSpeed: 0,
      t: ord.cityTime || (ord.kind === 'chase' ? 35 : 68),
      tx: 1e9, ty: 1e9
    };
    if (ord.kind === 'delivery') {
      const baseBx = Math.round((c.x - roadMid) / BLK_PX);
      const baseBy = Math.round((c.y - roadMid) / BLK_PX);
      const dx = (Math.random() < 0.5 ? 1 : -1) * (2 + Math.floor(Math.random() * 2));
      const dy = (Math.random() < 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 2));
      RT.J.tx = (baseBx + dx) * BLK_PX + roadMid;
      RT.J.ty = (baseBy + dy) * BLK_PX + roadMid;
      say('ДОСТАВКА: ЕДЬ ПО ЗЕЛЁНОЙ ЛИНИИ GPS!', 2.2);
    } else if (ord.kind === 'checkpoints') {
      const nxt = nextCheckpointPos(c);
      RT.J.tx = nxt.tx; RT.J.ty = nxt.ty;
      say(`ЧЕКПОИНТЫ: ОСТАЛОСЬ ${RT.J.cpLeft}! ЕДЬ ПО GPS!`, 2.2);
    } else if (ord.kind === 'speedtrap') {
      const nxt = nextCheckpointPos(c);
      RT.J.tx = nxt.tx; RT.J.ty = nxt.ty;
      say(`РАДАР: РАЗГОНИСЬ ДО ${RT.J.targetSpeed} КМ/Ч!`, 2.2);
    } else if (ord.kind === 'chase') {
      wantedStars = 3;
      RT.COPS = [spawnCopUnit(c, 0), spawnCopUnit(c, 1), spawnCopUnit(c, 2)];
      RT.COP = RT.COPS[0];
      say('ОБЛАВА! УХОДИ ОТ 3 ЭКИПАЖЕЙ ПОЛИЦИИ!', 2.2);
    }
  }

  function endJob(ok, pay) {
    pay = Math.round(pay * clanCashMult());
    const stEp = RT.J?.storyEp;
    if (ok) {
      S.cash += pay; S.jobs++; S.rep += 12;
      if (stEp != null && window.NDData?.STORY_EPISODES?.[stEp]) {
        const ep = window.NDData.STORY_EPISODES[stEp];
        S.rep += ep.rep;
        if ((S.storyEp || 0) <= ep.id) { S.storyEp = ep.id + 1; S.cases[ep.caseId] = (S.cases[ep.caseId] || 0) + 1; }
      }
      save(); window.NDAudio?.beep(880, 0.18);
    } else {
      window.NDAudio?.beep(200, 0.3, 'sawtooth');
    }
    say(ok ? 'МИССИЯ ВЫПОЛНЕНА +' + fmt$(pay) : 'МИССИЯ ПРОВАЛЕНА', 2.2);
    RT.J = null; RT.COP = null; RT.COPS = []; wantedStars = 0;
    if (stEp != null) {
      setTimeout(() => { exitCity(); window.ND?.onCityStoryComplete?.(stEp, ok, pay); }, 950);
    }
  }

  function hitCity(v) {
    const J = RT.J;
    if (v > 45) window.NDAudio?.bumpThump(0.7);
    if (J && J.k === 'delivery') J.int = Math.max(20, J.int - v * 0.12);
  }

  function stepCopAI(cop, c, dt, sp, rm) {
    const distC = Math.hypot(c.x - cop.x, c.y - cop.y);
    const pHead = Math.atan2(c.vy || Math.sin(c.a), c.vx || Math.cos(c.a));
    let tgtX = c.x, tgtY = c.y;

    if (cop.role === 'intercept') {
      // Перехватчик просчитывает упреждение и заходит наперерез впереди игрока
      const lead = Math.min(1.6, distC / 170);
      tgtX = c.x + c.vx * lead + Math.cos(pHead + cop.flankSide * 1.2) * 34;
      tgtY = c.y + c.vy * lead + Math.sin(pHead + cop.flankSide * 1.2) * 34;
    } else if (cop.role === 'flank') {
      // Фланговый экипаж держится сбоку и поджимает в «коробочку»
      tgtX = c.x + Math.cos(pHead) * 18 + Math.cos(pHead + cop.flankSide * 1.5) * 68;
      tgtY = c.y + Math.sin(pHead) * 18 + Math.sin(pHead + cop.flankSide * 1.5) * 68;
    } else {
      // Преследователь давит по пятам и закрывает путь отхода назад
      tgtX = c.x - Math.cos(pHead) * 36;
      tgtY = c.y - Math.sin(pHead) * 36;
    }

    // Лучи объезда препятствий: копы проверяют дорогу спереди, слева и справа и обруливают дома
    let aimA = Math.atan2(tgtY - cop.y, tgtX - cop.x);
    const probeD = 36;
    const frontBlocked = solidGrid(cop.x + Math.cos(aimA) * probeD, cop.y + Math.sin(aimA) * probeD);
    if (frontBlocked) {
      const leftFree = !solidGrid(cop.x + Math.cos(aimA - 0.85) * probeD, cop.y + Math.sin(aimA - 0.85) * probeD);
      const rightFree = !solidGrid(cop.x + Math.cos(aimA + 0.85) * probeD, cop.y + Math.sin(aimA + 0.85) * probeD);
      if (leftFree && !rightFree) aimA -= 1.05;
      else if (rightFree && !leftFree) aimA += 1.05;
      else aimA += cop.flankSide * 1.35;
    }

    let da = aimA - cop.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    cop.a += Math.max(-4.1 * dt, Math.min(4.1 * dt, da));

    const maxCopSpd = Math.min(255, Math.max(135, c.mv * (0.94 + wantedStars * 0.025)));
    const desiredSpd = distC > 240 ? maxCopSpd : Math.max(98, Math.min(maxCopSpd, sp * 0.96 + 34));
    cop.vx = Math.cos(cop.a) * desiredSpd;
    cop.vy = Math.sin(cop.a) * desiredSpd;

    const hitWall = moveCarSmoothly(cop, cop.x + cop.vx * dt, cop.y + cop.vy * dt, 10);
    if (hitWall) {
      cop.stuckT = (cop.stuckT || 0) + dt;
      cop.flankSide = -cop.flankSide;
      if (cop.stuckT > 1.2) { pushOutOfWalls(cop, 10); cop.stuckT = 0; }
    } else {
      cop.stuckT = 0;
    }

    // Если коп уехал слишком далеко — перебрасываем его впереди по маршруту (как в GTA 5)
    if (distC > 920 && (RT.J?.k === 'chase' || wantedStars >= 2)) {
      const re = spawnCopUnit(c, Math.floor(Math.random() * 3));
      cop.x = re.x; cop.y = re.y; cop.a = re.a;
    }

    // Столкновение с машиной игрока (PIT-манёвр / блокировка)
    if (distC < 26) {
      const nx = (c.x - cop.x) / (distC || 1), ny = (c.y - cop.y) / (distC || 1);
      c.vx += nx * 42; c.vy += ny * 42;
      cop.x -= nx * 6; cop.y -= ny * 6;
      window.NDAudio?.bumpThump(0.5);
    }

    // Стрельба полиции при 2+ звёздах или в миссии погони
    cop.shootCD = (cop.shootCD ?? 1.4) - dt;
    if ((wantedStars >= 2 || RT.J?.k === 'chase') && distC > 52 && distC < 320 && cop.shootCD <= 0) {
      cop.shootCD = 1.25 + Math.random() * 0.65;
      const aimShot = Math.atan2(c.y - cop.y, c.x - cop.x) + (Math.random() - 0.5) * 0.14;
      const hitDist = Math.min(distC, 315);
      const hx = cop.x + Math.cos(aimShot) * hitDist;
      const hy = cop.y + Math.sin(aimShot) * hitDist;
      tracers.push({ x1: cop.x, y1: cop.y, x2: hx, y2: hy, l: 0.15 });
      if (Math.hypot(hx - c.x, hy - c.y) < 22) {
        c.vx *= 0.94; c.vy *= 0.94;
        window.NDAudio?.bumpThump(0.32);
        if (RT.J && RT.J.k === 'delivery') RT.J.int = Math.max(20, RT.J.int - 3.5);
        say('КОПЫ ОТКРЫЛИ ОГОНЬ!', 0.8);
      }
    }

    // Арест при плотном зажатии на малой скорости
    if (distC < 34 && sp < 36) cop.caught = Math.min(2.0, cop.caught + dt);
    else cop.caught = Math.max(0, cop.caught - dt * 0.75);

    if (cop.caught >= 1.65) {
      if (rm && rm.kind === 'city' && rm.mode === 'cops' && rm.active) {
        window.NDOnline.sendRoomEvent('busted');
        RT.COPS = []; RT.COP = null; wantedStars = 0;
      } else {
        const fine = Math.min(S.cash, 900 + wantedStars * 500);
        S.cash -= fine; save();
        if (RT.J) endJob(false, 0);
        else { RT.COPS = []; RT.COP = null; wantedStars = 0; }
        say(`АРЕСТ! ШТРАФ -${fmt$(fine)}`, 2.4);
      }
      return true;
    }
    return false;
  }

  function cityStep(dt) {
    const c = RT.C, jy = RT.jy, K = RT.K; if (!c) return;
    const dk = curCityDk(), wet = DIST[dk].wet, snow = isCitySnow(dk), tire = st(S.cur).tire;
    const sp = Math.hypot(c.vx, c.vy), drf = !!(c.drf || K.ShiftLeft || K.KeyC), nit = (c.nit || K.KeyN) && c.n2 > 0;
    const isBtn = S.set.ctl === 'btn';
    koOutCD = Math.max(0, koOutCD - dt);
    koHitCD = Math.max(0, koHitCD - dt);
    redLightCD = Math.max(0, redLightCD - dt);

    let th = 0, rev = false, steer = 0;
    if (isBtn) {
      steer = (c.rt || K.KeyD || K.ArrowRight ? 1 : 0) - (c.lt || K.KeyA || K.ArrowLeft ? 1 : 0);
      th = (c.gasB || K.KeyW || K.ArrowUp) ? 1 : 0;
      rev = !!(c.brake || K.KeyS || K.ArrowDown || K.Space);
      const spdFactor = Math.min(1, sp / 20), steerRate = (drf ? 4.3 : 3.4) + c.sus * 0.12;
      const targetAv = steer * steerRate * (sp > 4 ? (0.45 + 0.55 * spdFactor) : 0) * (c.vf < -5 ? -1 : 1);
      c.av = (c.av || 0) + (targetAv - (c.av || 0)) * Math.min(1, dt * (drf ? 9.5 : 16));
      c.a += c.av * dt;
    } else {
      let jx = 0, jv = 0;
      if (jy.on) { jx = jy.x; jv = jy.y; }
      else { jx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0); jv = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0); const l = Math.hypot(jx, jv); if (l) { jx /= l; jv /= l; } }
      const mag = Math.min(1, Math.hypot(jx, jv));
      if (mag > 0.14) {
        let da = Math.atan2(jv, jx) - c.a; da = Math.atan2(Math.sin(da), Math.cos(da));
        steer = Math.max(-1, Math.min(1, da * 1.9));
        const tr = ((drf ? 4.4 : 3.4) + c.sus * 0.12 + 2.6 / (1 + sp / 75)) * dt;
        c.a += Math.max(-tr, Math.min(tr, da));
      }
      th = mag > 0.14 ? Math.min(1, (mag - 0.14) / 0.62) : 0;
      rev = !!(c.brake || K.Space);
    }

    const tgtSteer = Math.max(-0.55, Math.min(0.55, steer * 0.50 + (drf ? -Math.sign(c.vl || 0) * 0.14 : 0)));
    c.steerAng = (c.steerAng || 0) + (tgtSteer - (c.steerAng || 0)) * Math.min(1, dt * 16);
    c.wheelSpin = (c.wheelSpin || 0) + (c.vf || 0) * dt * 0.25;

    const fx = Math.cos(c.a), fy = Math.sin(c.a);
    let vf = c.vx * fx + c.vy * fy, vl = -c.vx * fy + c.vy * fx;
    if (nit) c.n2 = Math.max(0, c.n2 - dt * 0.28);
    if (rev) { if (vf > 12) vf -= Math.min(vf, c.ac * 2.4 * c.brk * dt); else vf = Math.max(-75, vf - c.ac * 0.78 * dt); }
    else if (th > 0) vf += th * c.ac * (nit ? 1.85 : (drf ? 1.06 : 1)) * dt;

    if (drf && sp > 28) {
      vl += steer * Math.min(155, sp) * 1.38 * dt;
      vl *= Math.exp(-(wet || snow ? 1.25 : 2.0) * dt);
      vl = Math.max(-155, Math.min(155, vl)); vf *= Math.exp(-0.24 * dt);
    } else {
      const tireM = tire < 30 ? 0.62 : 1, latGrip = ((wet || snow ? 4.2 : 8.2) + c.sus * 0.35) * tireM;
      vl *= Math.exp(-latGrip * dt); vf *= Math.exp(-(th ? 0.30 : 1.15) * dt);
    }
    vf = Math.min(vf, c.mv * (nit ? 1.38 : 1));
    c.vf = vf; c.vx = fx * vf - fy * vl; c.vy = fy * vf + fx * vl; c.vl = vl;

    const slipAng = sp > 34 ? Math.atan2(Math.abs(vl), Math.max(18, Math.abs(vf))) * 180 / Math.PI : 0;
    const isSliding = sp > 40 && slipAng > 13 && slipAng < 78;
    const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
    RT.nearSpot = null;

    const sig = getTrafficSignal();

    if (RT.cityScene === 'highway') {
      if (Math.abs(nx) > 138) { hitCity(sp * 0.5); c.vx *= -0.4; c.x = Math.sign(nx) * 136; c.y = ny; } else { c.x = nx; c.y = ny; }
      hwyCars.forEach(tc => {
        tc.y -= tc.sp * dt;
        if (tc.y > c.y + 420) { tc.y = c.y - 950 - Math.random() * 250; tc.passed = false; }
        if (tc.y < c.y - 1250) { tc.y = c.y + 320 + Math.random() * 140; tc.passed = false; }
        const dx = Math.abs(c.x - tc.x), dy = Math.abs(c.y - tc.y);
        if (dx < 22 && dy < (tc.truck ? 38 : 26)) { hitCity(sp); c.vx *= -0.4; c.vy *= 0.35; }
        else if (!tc.passed && dy < 32 && dx < 46 && sp > 125) {
          tc.passed = true; const bon = Math.round(320 * (DIST[dk].payMul || 1) * clanCashMult()); S.cash += bon; save(); window.NDAudio?.beep(920, 0.06); say(`ОБГОН +${fmt$(bon)}`, 1.1);
        }
      });
    } else {
      // Фикс застревания: раздельное скольжение по X и Y + выталкивание
      if (moveCarSmoothly(c, nx, ny, 11)) hitCity(sp * 0.65);

      const bx = Math.floor(c.x / BLK_PX), by = Math.floor(c.y / BLK_PX);
      if (Math.hypot(c.x - (1 * BLK_PX + 8 * TS), c.y - (0 * BLK_PX + 6 * TS)) < 92) RT.nearSpot = { id: 'garage', label: 'ВОЙТИ В GARAGE' };
      else if (Math.hypot(c.x - (0 * BLK_PX + 8 * TS), c.y - (1 * BLK_PX + 6 * TS)) < 92 || (blockType(bx, by) === 'gas' && Math.hypot(c.x - (bx * BLK_PX + 8 * TS), c.y - (by * BLK_PX + 6 * TS)) < 88)) RT.nearSpot = { id: 'gas', label: 'АЗС: ШИНЫ + N2O' };

      // Проверка проезда на красный сигнал светофора на высокой скорости
      const lx = md(c.x, BLK_PX), ly = md(c.y, BLK_PX), roadW = RW * TS;
      if (lx < roadW && ly < roadW && sp > 105 && redLightCD <= 0) {
        const goingVert = Math.abs(c.vy) > Math.abs(c.vx);
        const ranRed = (goingVert && sig.ns === 'red') || (!goingVert && sig.ew === 'red');
        if (ranRed && RT.COPS.length < 2) {
          redLightCD = 8;
          if (wantedStars === 0 && Math.random() < 0.45) addWanted(1, 'ПРОЕЗД НА КРАСНЫЙ! КОПЫ');
        }
      }

      // NPC-машины (останавливаются на красный сигнал светофора!)
      RT.N.forEach((n, k) => {
        const [wx, wy] = np(n);
        const nlx = md(wx, BLK_PX), nly = md(wy, BLK_PX);
        let stopForLight = false;
        if (n.v && sig.ns === 'red') {
          if (n.d > 0 && nly > BLK_PX - 38 && nly < BLK_PX - 6) stopForLight = true;
          if (n.d < 0 && nly > roadW + 6 && nly < roadW + 38) stopForLight = true;
        } else if (!n.v && sig.ew === 'red') {
          if (n.d > 0 && nlx > BLK_PX - 38 && nlx < BLK_PX - 6) stopForLight = true;
          if (n.d < 0 && nlx > roadW + 6 && nlx < roadW + 38) stopForLight = true;
        }
        if (stopForLight) n.sp = Math.max(0, n.sp - 160 * dt);
        else n.sp = Math.min(n.b, n.sp + 45 * dt);

        n.pos += n.d * n.sp * dt;
        const [wx2, wy2] = np(n), al = n.v ? c.y : c.x;
        if (Math.abs(n.pos - al) > 740) RT.N[k] = npcGrid(false);
        else if (Math.hypot(wx2 - c.x, wy2 - c.y) < 27) {
          hitCity(sp); c.vx *= 0.55; c.vy *= 0.55; n.sp = 6;
          const pushX = (c.x - wx2) * 0.25, pushY = (c.y - wy2) * 0.25;
          moveCarSmoothly(c, c.x + pushX, c.y + pushY, 11);
        }
      });

      // NPC-пешеходы: ходят по тротуарам/переходам, за сбитие — звёзды розыска и полиция!
      for (let k = 0; k < RT.PEDS.length; k++) {
        const pd = RT.PEDS[k];
        if (Math.hypot(pd.x - c.x, pd.y - c.y) > 760) { RT.PEDS[k] = spawnPed(c, false); continue; }
        if (pd.state === 'hit') {
          pd.hitT -= dt;
          pd.x += pd.vx * dt; pd.y += pd.vy * dt;
          pd.vx *= 0.90; pd.vy *= 0.90;
          if (pd.hitT <= 0) RT.PEDS[k] = spawnPed(c, false);
          continue;
        }
        pd.phase += dt * 7.5;
        const pnx = pd.x + pd.vx * dt, pny = pd.y + pd.vy * dt;
        if (solidGrid(pnx, pny)) { pd.vx = -pd.vx; pd.vy = -pd.vy; }
        else { pd.x = pnx; pd.y = pny; }

        if (Math.hypot(pd.x - c.x, pd.y - c.y) < 18 && sp > 16) {
          pd.state = 'hit'; pd.hitT = 2.2;
          pd.vx = c.vx * 0.75 + (Math.random() - 0.5) * 40;
          pd.vy = c.vy * 0.75 + (Math.random() - 0.5) * 40;
          window.NDAudio?.bumpThump(0.75);
          try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('heavy'); } catch {}
          addWanted(1, 'СБИТ ПЕШЕХОД! ПОЛИЦИЯ В ПОГОНЕ');
        }
      }
    }

    const ost = window.NDOnline?.state;
    const rm = ost?.room;
    if (rm && rm.kind === 'city') {
      window.NDOnline.sendPeerState({
        x: Math.round(c.x), y: Math.round(c.y), a: +c.a.toFixed(3),
        vx: Math.round(c.vx), vy: Math.round(c.vy),
        steer: +c.steerAng.toFixed(2), drf: isSliding ? 1 : 0, nit: nit ? 1 : 0, brk: rev ? 1 : 0
      });

      const peers = window.NDOnline.sampleRoomPeers();
      if (rm.active) {
        if (rm.mode === 'tag' && rm.itId === ost.myId) {
          for (const p of peers) {
            if (Math.hypot(p.x - c.x, p.y - c.y) < 34) {
              window.NDOnline.sendRoomEvent('tag', { targetId: p.id });
              window.NDAudio?.beep(860, 0.1);
              break;
            }
          }
        } else if (rm.mode === 'knockout') {
          const zc = cityZoneCenter(dk);
          if (Math.hypot(c.x - zc.x, c.y - zc.y) > (rm.zoneR || 880) && koOutCD <= 0) {
            koOutCD = 0.7; window.NDOnline.sendRoomEvent('ko_out'); say('ВЕРНИСЬ В ЗОНУ!', 0.7);
          }
          for (const p of peers) {
            if (p.alive === false) continue;
            if (Math.hypot(p.x - c.x, p.y - c.y) < 34 && koHitCD <= 0) {
              koHitCD = 0.55;
              const dmg = Math.max(8, Math.min(28, Math.round(sp * 0.12)));
              window.NDOnline.sendRoomEvent('ko_hit', { targetId: p.id, dmg });
              window.NDAudio?.bumpThump(0.85);
              c.vx *= -0.35; c.vy *= -0.35;
              say(`ТАРАН -${dmg} HP!`, 0.9);
            }
          }
        } else if (rm.mode === 'cops') {
          if (!RT.COPS.length) { wantedStars = 2; RT.COPS = [spawnCopUnit(c, 0), spawnCopUnit(c, 1)]; RT.COP = RT.COPS[0]; }
        }
      } else if (!RT.J && wantedStars === 0 && RT.COPS.length) {
        RT.COPS = []; RT.COP = null;
      }
    }

    if (isSliding) {
      wearTires(S.cur, dt * 0.55);
      const rx = c.x - fx * 11, ry = c.y - fy * 11, sxL = -fy * 6, syL = fx * 6;
      c.skid.push({ x1: rx + sxL, y1: ry + syL, x2: rx - sxL, y2: ry - syL }); if (c.skid.length > 110) c.skid.shift();
      if (!lowQuality || Math.random() < 0.5) {
        c.smoke.push({ x: rx + (Math.random() > 0.5 ? sxL : -sxL), y: ry + (Math.random() > 0.5 ? syL : -syL), l: 0.65, ml: 0.65, r: 10 + Math.random() * 5, puff: Math.floor(Math.random() * 4), rot: Math.random() * 6 });
        if (c.smoke.length > (lowQuality ? 26 : 52)) c.smoke.shift();
      }
    }
    c.smoke.forEach(s => { s.l -= dt; s.r += dt * 18; s.rot += dt * 1.4; }); c.smoke = c.smoke.filter(s => s.l > 0);
    c.rpm = 1200 + Math.min(1, Math.abs(vf) / c.mv) * 5600 + (isSliding ? 900 : 0);

    if (snow) {
      citySnowflakes.forEach(f => { f.y = (f.y + f.sp * dt) % 1; f.x = (f.x + 0.07 * dt) % 1; });
    }

    window.NDAudio?.updateEngine({
      on: true, type: stats(S.cur).eng || CARS[S.cur].eng, maxRpm: stats(S.cur).rpmMax || CARS[S.cur].rpmMax, rpm: c.rpm, speed: sp * 0.25,
      throttle: th > 0.1 || nit, hasTurbo: CARS[S.cur].tb || st(S.cur).u[1] > 0,
      slip: isSliding ? Math.min(1, slipAng / 45) : 0, wet: wet || snow, nit
    });

    // Обновление всех экипажей полиции
    if (RT.COPS.length) {
      let minCopDist = Infinity;
      for (const cop of RT.COPS) {
        const busted = stepCopAI(cop, c, dt, sp, rm);
        if (busted) break;
        minCopDist = Math.min(minCopDist, Math.hypot(c.x - cop.x, c.y - cop.y));
      }
      RT.COP = RT.COPS[0] || null;
      if (wantedStars > 0 && RT.J?.k !== 'chase' && minCopDist > 420) {
        wantedDecay -= dt;
        if (wantedDecay <= 0) {
          wantedStars = 0; RT.COPS = []; RT.COP = null;
          say('ТЫ СКРЫЛСЯ ОТ ПОЛИЦИИ!', 1.8);
        }
      }
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].l -= dt;
      if (tracers[i].l <= 0) tracers.splice(i, 1);
    }

    if (RT.J) {
      const J = RT.J; J.t -= dt;
      const curKmh = Math.round(sp * 0.9);
      if (J.k === 'delivery' && Math.hypot(c.x - J.tx, c.y - J.ty) < 62) endJob(true, Math.round(J.pay * J.int / 100));
      else if (J.k === 'checkpoints') {
        if (Math.hypot(c.x - J.tx, c.y - J.ty) < 62) {
          J.cpLeft--;
          window.NDAudio?.beep(860, 0.08);
          if (J.cpLeft <= 0) endJob(true, J.pay);
          else {
            const nxt = nextCheckpointPos(c);
            J.tx = nxt.tx; J.ty = nxt.ty;
            say(`ТОЧКА ВЗЯТА! ОСТАЛОСЬ ${J.cpLeft}`, 1.1);
          }
        }
        if (J.t <= 0) endJob(false, 0);
      } else if (J.k === 'speedtrap') {
        J.peakSpeed = Math.max(J.peakSpeed || 0, curKmh);
        if (curKmh >= (J.targetSpeed || 160)) endJob(true, J.pay);
        else if (J.t <= 0) endJob(false, 0);
      } else if (J.k === 'chase' && J.t <= 0) endJob(true, J.pay);
      else if (J.t <= 0 && J.k !== 'chase') endJob(false, 0);
    }

    const zt = RT.zb * (sp > 160 ? 0.85 : 1); RT.zoom += (zt - RT.zoom) * Math.min(1, dt * 3);
    const camLeadX = RT.cityScene === 'highway' ? 0 : c.vx * 0.24;
    const camLeadY = RT.cityScene === 'highway' ? -90 : c.vy * 0.24;
    RT.cam.x += (c.x + camLeadX - cv.clientWidth / (2 * RT.zoom) - RT.cam.x) * Math.min(1, dt * 7);
    RT.cam.y += (c.y + camLeadY - cv.clientHeight / (2 * RT.zoom) - RT.cam.y) * Math.min(1, dt * 7);

    const actBtn = $('#bSpot');
    if (actBtn) { if (RT.nearSpot) { actBtn.textContent = RT.nearSpot.label; actBtn.classList.remove('hidden'); } else actBtn.classList.add('hidden'); }
  }

  function triggerNearSpot() {
    if (!RT.nearSpot) return;
    if (RT.nearSpot.id === 'garage') { exitCity(); enterGarage?.(); }
    else if (RT.nearSpot.id === 'gas') {
      const c = RT.C, q = st(S.cur), fee = Math.round(tireCost(S.cur) * 0.8);
      if (c) c.n2 = 1;
      if (q.tire < 98 && S.cash >= fee) { S.cash -= fee; q.tire = 100; save(); window.NDAudio?.beep(860, 0.12); say(`АЗС: ШИНЫ 100% + N2O (-${fmt$(fee)})`, 2); }
      else { window.NDAudio?.beep(760, 0.1); say('АЗС: ЗАКИСЬ АЗОТА 100%!', 1.6); }
    }
  }

  function carTop(x, y, a, L, Wd, col, p, sp, f) {
    const [Lp, n, h, A, B, r, D, E, t] = p, u = v => L / 2 - v / Lp * L;
    m.save(); m.translate(x, y); m.rotate(a);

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

    m.fillStyle = 'rgba(0,0,0,.48)'; rrect(m, -L / 2 + 2, -Wd / 2 + 3, L, Wd, 3); m.fill();

    if (f?.isBike) {
      m.fillStyle = '#0c0e13';
      m.fillRect(-L * 0.45, -2.8, L * 0.28, 5.6);
      m.save(); m.translate(L * 0.32, 0); m.rotate(f.steer || 0); m.fillRect(-L * 0.13, -2.5, L * 0.26, 5); m.restore();
      m.fillStyle = hsl(col, 0); rrect(m, -L * 0.38, -Wd * 0.42, L * 0.76, Wd * 0.84, 4); m.fill();
      // Пилот сверху в шлеме и куртке
      m.fillStyle = '#181d28'; rrect(m, -L * 0.20, -Wd * 0.42, L * 0.30, Wd * 0.84, 3); m.fill();
      m.fillStyle = '#eef2fa'; m.beginPath(); m.arc(L * 0.04, 0, Wd * 0.34, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#111622'; m.fillRect(L * 0.08, -Wd * 0.24, Wd * 0.22, Wd * 0.48);
      m.fillStyle = f?.hlc || '#ffe9a8'; m.fillRect(L * 0.34, -2, 3, 4);
      m.fillStyle = f?.br ? '#ff4545' : '#8c1f1f'; m.fillRect(-L * 0.38, -2, 2.5, 4);
      m.restore();
      return;
    }

    if (!f?.truck) {
      const steer = f?.steer || 0;
      const spinRot = f?.wSpin || 0;
      const wL = L * 0.22, wW = Math.max(4.4, Wd * 0.24);
      const topRimImg = getWheelSprite(f?.rimIdx || 0, 0.55, 0, false);
      const drawTopWheel = (wx, wy, ang) => {
        m.save();
        m.translate(wx, wy);
        m.rotate(ang);
        m.save();
        m.scale(wL / wW, 1);
        m.rotate(spinRot);
        m.imageSmoothingEnabled = true;
        m.drawImage(topRimImg, -wW * 0.5, -wW * 0.5, wW, wW);
        m.restore();
        m.restore();
      };
      drawTopWheel(-L * 0.29, -Wd * 0.45, 0);
      drawTopWheel(-L * 0.29,  Wd * 0.45, 0);
      drawTopWheel( L * 0.30, -Wd * 0.45, steer);
      drawTopWheel( L * 0.30,  Wd * 0.45, steer);
    }

    if (f && f.ni) { m.fillStyle = '#5cc8ff'; m.fillRect(-L / 2 - L * 0.35, -Wd * 0.18, L * 0.35, Wd * 0.36); }
    if (f?.truck) {
      m.fillStyle = '#cbd5e1'; rrect(m, -L * 0.5, -Wd * 0.55, L * 0.72, Wd * 1.1, 2); m.fill();
      m.fillStyle = '#475569'; rrect(m, L * 0.24, -Wd * 0.48, L * 0.26, Wd * 0.96, 2); m.fill();
    } else {
      m.fillStyle = f?.cop ? '#141922' : hsl(col, 0); rrect(m, -L / 2, -Wd / 2, L, Wd, 3); m.fill();
      if (f?.cop) {
        m.fillStyle = '#eef2f7'; m.fillRect(-L * 0.18, -Wd * 0.48, L * 0.36, Wd * 0.96);
        const fl = Math.floor(RT.T * 10) & 1;
        m.fillStyle = fl ? '#ff2a3a' : '#2a7dff'; m.fillRect(-2, -Wd * 0.42, 4, Wd * 0.42);
        m.fillStyle = fl ? '#2a7dff' : '#ff2a3a'; m.fillRect(-2, 0, 4, Wd * 0.42);
      } else {
        m.fillStyle = hsl(col, 14); m.fillRect(u(A), -Wd * 0.38, u(5) - u(A), Wd * 0.76);
        m.fillStyle = '#141d29'; m.fillRect(u(B), -Wd * 0.4, u(A) - u(B), Wd * 0.8); m.fillRect(u(E), -Wd * 0.4, u(D) - u(E), Wd * 0.8);
        m.fillStyle = hsl(col, -4); m.fillRect(u(D), -Wd * 0.4, u(B) - u(D), Wd * 0.8);
        m.fillStyle = 'rgba(255,255,255,.14)'; m.fillRect(u(D) + 1, -Wd * 0.34, Math.max(2, (u(B) - u(D)) * 0.5), Wd * 0.22);
      }
    }
    if (sp) { m.fillStyle = '#0d0f14'; m.fillRect(-L / 2 - 2, -Wd / 2, sp >= 2 ? 4 : 2, Wd); }
    m.fillStyle = f?.hlc || '#ffe9a8'; m.fillRect(L / 2 - 3, -Wd * 0.4, 3, Wd * 0.22); m.fillRect(L / 2 - 3, Wd * 0.18, 3, Wd * 0.22);
    m.fillStyle = f && f.br ? '#ff4545' : '#8c1f1f'; m.fillRect(-L / 2, -Wd * 0.42, 2.5, Wd * 0.84);
    m.restore();
  }

  function drawCity25DBuilding(x, y, bw, bh, heightK, style, signTxt, signCol, w, h, seed, snow) {
    const cx = x + bw * 0.5, cy = y + bh * 0.5;
    const dx = lowQuality ? -6 : Math.max(-64, Math.min(64, (cx - w * 0.5) * heightK));
    const dy = lowQuality ? -10 : Math.max(-64, Math.min(64, (cy - h * 0.5) * heightK));
    const rx = x + dx, ry = y + dy;

    m.fillStyle = 'rgba(4,6,12,0.44)'; m.fillRect(x + 5, y + 7, bw + 5, bh + 5);
    const pal = {
      brick:  { w1: '#7a4035', w2: '#572b23', roof: '#342c30', trim: '#8f5946' },
      china:  { w1: '#6e3630', w2: '#4d2420', roof: '#21354a', trim: '#c9a64c' },
      slate:  { w1: '#384154', w2: '#272f3d', roof: '#232936', trim: '#525e75' },
      garage: { w1: '#2e384d', w2: '#1f2636', roof: '#1d2433', trim: '#9e2634' },
      gas:    { w1: '#382a33', w2: '#241b22', roof: '#29222b', trim: '#d99a38' }
    }[style] || { w1: '#4a3c3a', w2: '#332826', roof: '#2a272d', trim: '#66544e' };

    const drawFacade = (p1, p2, p3, p4, col) => {
      m.fillStyle = col;
      m.beginPath(); m.moveTo(p1[0], p1[1]); m.lineTo(p2[0], p2[1]); m.lineTo(p3[0], p3[1]); m.lineTo(p4[0], p4[1]); m.closePath(); m.fill();
      if (lowQuality) return;
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const cols = Math.max(2, Math.min(6, Math.floor(len / 22))), rows = style === 'gas' ? 1 : (heightK > 0.22 ? 4 : 3);
      for (let r = 0; r < rows; r++) {
        const vr = (r + 0.52) / rows;
        for (let cl = 0; cl < cols; cl++) {
          const vc = (cl + 0.5) / cols;
          const wx = (p1[0] + (p2[0] - p1[0]) * vc) * (1 - vr) + (p4[0] + (p3[0] - p4[0]) * vc) * vr;
          const wy = (p1[1] + (p2[1] - p1[1]) * vc) * (1 - vr) + (p4[1] + (p3[1] - p4[1]) * vc) * vr;
          const lit = hs(seed * 17 + r * 11 + cl * 5) > 0.38;
          m.fillStyle = lit ? (r === rows - 1 ? '#ffb85c' : '#ffe3a8') : '#141824';
          m.fillRect(wx - 3.5, wy - 2.5, 7, 5.5);
        }
      }
    };

    const bTL = [x, y], bTR = [x + bw, y], bBR = [x + bw, y + bh], bBL = [x, y + bh];
    const tTL = [rx, ry], tTR = [rx + bw, ry], tBR = [rx + bw, ry + bh], tBL = [rx, ry + bh];
    if (dy < 0) drawFacade(bBL, bBR, tBR, tBL, pal.w1);
    if (dy > 0) drawFacade(bTL, bTR, tTR, tTL, pal.w2);
    if (dx < 0) drawFacade(bTR, bBR, tBR, tTR, pal.w2);
    if (dx > 0) drawFacade(bTL, bBL, tBL, tTL, pal.w1);

    m.fillStyle = snow ? '#4c5c70' : pal.roof; m.fillRect(rx, ry, bw, bh);
    if (snow) {
      m.fillStyle = 'rgba(232,244,255,.32)';
      m.fillRect(rx + 4, ry + 4, bw - 8, bh - 8);
    }
    m.strokeStyle = pal.trim; m.lineWidth = 2; m.strokeRect(rx + 1, ry + 1, bw - 2, bh - 2);
    if (signTxt) {
      const sc = signCol || pal.trim, gx = rx + bw * 0.5, gy = ry + bh * 0.5;
      m.fillStyle = '#12151e';
      const sw = Math.min(bw - 10, signTxt.length * 8 + 14);
      rrect(m, gx - sw * 0.5, gy - 10, sw, 20, 4); m.fill();
      m.strokeStyle = sc; m.lineWidth = 1.6; m.stroke();
      m.fillStyle = '#fff'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center'; m.textBaseline = 'middle';
      m.fillText(signTxt, gx, gy + 1);
    }
  }

  function drawCitySmoke(c, P2, z, snow) {
    m.fillStyle = snow ? 'rgba(18,24,34,.35)' : 'rgba(6,8,14,.46)';
    c.skid.forEach(k => { const [p1, q1] = P2(k.x1, k.y1), [p2, q2] = P2(k.x2, k.y2); m.fillRect(p1, q1, 3.2 * z, 3.2 * z); m.fillRect(p2, q2, 3.2 * z, 3.2 * z); });
    c.smoke.forEach(sm => {
      const [p, q] = P2(sm.x, sm.y), img = SMOKE_PUFFS[(sm.puff || 0) % SMOKE_PUFFS.length], rad = sm.r * z * 1.4;
      m.save(); m.globalAlpha = Math.max(0, (sm.l / (sm.ml || 0.65)) * 0.78); m.translate(p, q); m.rotate(sm.rot || 0);
      m.drawImage(img, -rad, -rad, rad * 2, rad * 2); m.restore();
    });
  }

  // Мини-радар GTA 5 (работает и в grid, и на шоссе, рисует улицы, GPS-путь, цель, друзей, копов и направление игрока)
  function drawCityMinimap(w, c, gpsPts, peers) {
    const rSize = 94, rX = w - rSize - 10, rY = 52;
    m.save();
    m.fillStyle = 'rgba(8, 12, 19, 0.90)';
    rrect(m, rX, rY, rSize, rSize, 10); m.fill();
    m.strokeStyle = wantedStars > 0 ? ((Math.floor(RT.T * 8) & 1) ? '#e05252' : '#4da6ff') : '#3c4763';
    m.lineWidth = 1.6; m.stroke();

    m.beginPath(); rrect(m, rX + 2, rY + 2, rSize - 4, rSize - 4, 8); m.clip();
    const rScale = 0.052, rCx = rX + rSize * 0.5, rCy = rY + rSize * 0.5;
    const toR = (wx, wy) => [rCx + (wx - c.x) * rScale, rCy + (wy - c.y) * rScale];

    // Сетка улиц на миникарте
    if (RT.cityScene === 'grid') {
      const bx0 = Math.floor(c.x / BLK_PX) - 2, bx1 = bx0 + 5;
      const by0 = Math.floor(c.y / BLK_PX) - 2, by1 = by0 + 5;
      const rRoad = RW * TS * rScale, rBlk = BLK_PX * rScale;
      m.fillStyle = '#252d3f';
      for (let bx = bx0; bx <= bx1; bx++) {
        const [rx] = toR(bx * BLK_PX, 0);
        m.fillRect(rx, rY, rRoad, rSize);
      }
      for (let by = by0; by <= by1; by++) {
        const [, ry] = toR(0, by * BLK_PX);
        m.fillRect(rX, ry, rSize, rRoad);
      }
      // Кварталы
      m.fillStyle = '#141924';
      for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
        const [rx, ry] = toR(bx * BLK_PX + RW * TS, by * BLK_PX + RW * TS);
        m.fillRect(rx + 1, ry + 1, rBlk - rRoad - 2, rBlk - rRoad - 2);
      }
    } else {
      m.fillStyle = '#252d3f'; m.fillRect(rCx - 10, rY, 20, rSize);
    }

    // GPS-линия на миникарте
    if (gpsPts.length > 1) {
      m.strokeStyle = '#38e89b'; m.lineWidth = 2.4;
      m.beginPath();
      gpsPts.forEach((pt, idx) => {
        const [rx, ry] = toR(pt.x, pt.y);
        idx ? m.lineTo(rx, ry) : m.moveTo(rx, ry);
      });
      m.stroke();
    }

    // Цель задания (зажимается по краю радара, если далеко)
    if (RT.J && RT.J.tx < 1e7) {
      const [rx, ry] = toR(RT.J.tx, RT.J.ty);
      const cx = Math.max(rX + 6, Math.min(rX + rSize - 6, rx));
      const cy = Math.max(rY + 6, Math.min(rY + rSize - 6, ry));
      m.fillStyle = '#38e89b'; m.beginPath(); m.arc(cx, cy, 3.8, 0, Math.PI * 2); m.fill();
      m.strokeStyle = '#090b10'; m.lineWidth = 1; m.stroke();
    }

    // Друзья
    for (const pr of peers) {
      const [rx, ry] = toR(pr.x, pr.y);
      m.fillStyle = '#52a5e0'; m.beginPath();
      m.arc(Math.max(rX + 5, Math.min(rX + rSize - 5, rx)), Math.max(rY + 5, Math.min(rY + rSize - 5, ry)), 3, 0, Math.PI * 2); m.fill();
    }

    // Копы (мигают красно-синим)
    for (const cop of RT.COPS) {
      const [rx, ry] = toR(cop.x, cop.y);
      m.fillStyle = (Math.floor(RT.T * 10) & 1) ? '#ff3b4a' : '#4da6ff';
      m.beginPath(); m.arc(Math.max(rX + 5, Math.min(rX + rSize - 5, rx)), Math.max(rY + 5, Math.min(rY + rSize - 5, ry)), 3.2, 0, Math.PI * 2); m.fill();
    }

    // Стрелка направления игрока в центре радара
    m.save();
    m.translate(rCx, rCy);
    m.rotate(c.a);
    m.fillStyle = '#fff';
    m.beginPath(); m.moveTo(5.5, 0); m.lineTo(-4, -3.6); m.lineTo(-2.5, 0); m.lineTo(-4, 3.6); m.closePath(); m.fill();
    m.restore();
    m.restore();
  }

  function cityDraw(w, h) {
    const c = RT.C; if (!c) return;
    const z = RT.zoom, cam = RT.cam, dk = curCityDk(), D = DIST[dk] || DIST[0];
    const tod = getTimeOfDay(dk, true), isDay = tod === 1, snow = isCitySnow(dk);
    const P2 = (x, y) => [(x - cam.x) * z, (y - cam.y) * z];
    const q = st(S.cur);
    const myNeo = NEO_COLS[q.ext.neo || 0];
    const myRim = q.ext.rim || 0;
    const isBike = !!CARS[S.cur]?.bike;
    const rm = window.NDOnline?.state?.room;
    const peers = (rm && rm.kind === 'city') ? window.NDOnline.sampleRoomPeers() : [];
    const peerLabels = [];
    const sig = getTrafficSignal();
    let gpsPts = [];

    if (RT.cityScene === 'highway') {
      m.fillStyle = snow ? '#253244' : '#0e1520'; m.fillRect(0, 0, w, h);
      const [lx] = P2(-150, 0), roadW = 300 * z;
      m.fillStyle = snow ? '#2b3444' : '#1d212e'; m.fillRect(lx, 0, roadW, h);
      m.fillStyle = snow ? '#34475e' : '#11201a'; m.fillRect(0, 0, lx, h); m.fillRect(lx + roadW, 0, w - (lx + roadW), h);
      m.fillStyle = '#e4e8f0'; m.fillRect(lx + 3, 0, 2, h); m.fillRect(lx + roadW - 5, 0, 2, h);
      m.strokeStyle = 'rgba(232,186,74,.55)'; m.lineWidth = 2; m.setLineDash([22 * z, 24 * z]); m.lineDashOffset = cam.y * z;
      [-74, 0, 74].forEach(ox => { const [px] = P2(ox, 0); m.beginPath(); m.moveTo(px, 0); m.lineTo(px, h); m.stroke(); });
      m.setLineDash([]);
      hwyCars.forEach(tc => { const [tx, ty] = P2(tc.x, tc.y); if (ty > -80 && ty < h + 80) carTop(tx, ty, -Math.PI / 2, (tc.truck ? 68 : 44) * z, (tc.truck ? 24 : 20) * z, COL[tc.c], tc.p, 0, { hl: 1, truck: tc.truck, wSpin: RT.T * 5, rimIdx: tc.c % PACK_COUNT }); });
    } else {
      m.save(); m.translate(-(cam.x * z) % 144, -(cam.y * z) % 144);
      m.fillStyle = getCityAsphalt(snow); m.fillRect(-144, -144, w + 288, h + 288); m.restore();

      const bx0 = Math.floor(cam.x / BLK_PX) - 1, bx1 = Math.floor((cam.x + w / z) / BLK_PX) + 1;
      const by0 = Math.floor(cam.y / BLK_PX) - 1, by1 = Math.floor((cam.y + h / z) / BLK_PX) + 1;
      const roadW = RW * TS * z, blkSz = BLK_PX * z, sidePad = TS * 0.7 * z;
      const buildingsToDraw = [];
      const lampsToDraw = [];

      for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
        const [ox, oy] = P2(bx * BLK_PX, by * BLK_PX);
        const bt = blockType(bx, by);

        // Осевые линии
        m.strokeStyle = 'rgba(224,180,68,0.52)'; m.lineWidth = Math.max(1.5, 2 * z);
        m.setLineDash([12 * z, 12 * z]); m.beginPath();
        m.moveTo(ox + roadW * 0.5, oy + roadW); m.lineTo(ox + roadW * 0.5, oy + blkSz);
        m.moveTo(ox + roadW, oy + roadW * 0.5); m.lineTo(ox + blkSz, oy + roadW * 0.5);
        m.stroke(); m.setLineDash([]);

        // Пешеходные зебры и светофоры на перекрёстках (кроме круговых)
        if (bt !== 'roundabout') {
          m.fillStyle = 'rgba(235,240,248,.62)';
          const stp = roadW / 6;
          for (let s = 1; s < 5; s++) {
            m.fillRect(ox + s * stp, oy + roadW + 2 * z, stp * 0.55, 11 * z);
            m.fillRect(ox + roadW + 2 * z, oy + s * stp, 11 * z, stp * 0.55);
          }
          // Светофоры по углам перекрёстка
          const drawLightPole = (lx, ly, state) => {
            const col = state === 'green' ? '#38e880' : (state === 'yellow' ? '#f0c44d' : '#ff3d4d');
            m.fillStyle = '#181d29'; m.fillRect(lx - 3.5 * z, ly - 3.5 * z, 7 * z, 7 * z);
            m.fillStyle = col; m.beginPath(); m.arc(lx, ly, 2.8 * z, 0, Math.PI * 2); m.fill();
            if (!lowQuality) {
              const g = m.createRadialGradient(lx, ly, 1, lx, ly, 15 * z);
              g.addColorStop(0, col + '66'); g.addColorStop(1, 'rgba(0,0,0,0)');
              m.fillStyle = g; m.beginPath(); m.arc(lx, ly, 15 * z, 0, Math.PI * 2); m.fill();
            }
          };
          drawLightPole(ox + roadW + 5 * z, oy + roadW + 5 * z, sig.ns);
          drawLightPole(ox - 5 * z, oy + roadW + 5 * z, sig.ew);
        }

        // Тротуар квартала
        const sx = ox + roadW, sy = oy + roadW, sw = blkSz - roadW, sh = blkSz - roadW;
        m.fillStyle = snow ? '#7a8ea3' : '#4f5766'; rrect(m, sx, sy, sw, sh, 20 * z); m.fill();
        m.fillStyle = snow ? '#536478' : '#363d4a'; rrect(m, sx + 3 * z, sy + 3 * z, sw - 6 * z, sh - 6 * z, 17 * z); m.fill();

        // Уличные фонари и лавочки вдоль тротуара
        lampsToDraw.push({ x: sx + 8 * z, y: sy + 8 * z });
        lampsToDraw.push({ x: sx + sw - 8 * z, y: sy + sh * 0.5 });
        lampsToDraw.push({ x: sx + sw * 0.5, y: sy + sh - 8 * z });

        // Лавочки + декоративные деревья на тротуарах
        m.fillStyle = '#5c3c28';
        m.fillRect(sx + sw * 0.25, sy + 6 * z, 18 * z, 5 * z);
        m.fillRect(sx + sw * 0.72, sy + sh - 11 * z, 18 * z, 5 * z);
        m.fillStyle = snow ? '#406066' : '#1e4a32';
        m.beginPath(); m.arc(sx + sw * 0.14, sy + sh - 12 * z, 11 * z, 0, Math.PI * 2); m.fill();
        m.beginPath(); m.arc(sx + sw - 12 * z, sy + sh * 0.18, 10 * z, 0, Math.PI * 2); m.fill();
        if (snow) {
          m.fillStyle = 'rgba(235,245,255,.75)';
          m.beginPath(); m.arc(sx + sw * 0.14 - 2 * z, sy + sh - 14 * z, 7 * z, 0, Math.PI * 2); m.fill();
          m.beginPath(); m.arc(sx + sw - 14 * z, sy + sh * 0.18 - 2 * z, 6.5 * z, 0, Math.PI * 2); m.fill();
        }

        const inX = sx + sidePad, inY = sy + sidePad, inW = sw - sidePad * 2, inH = sh - sidePad * 2;

        if (bt === 'scurve') {
          m.fillStyle = '#1b202b';
          m.fillRect(sx, sy + sh * 0.20, sw * 0.70, sh * 0.24);
          m.fillRect(sx + sw * 0.46, sy + sh * 0.20, sw * 0.24, sh * 0.60);
          m.fillRect(sx + sw * 0.46, sy + sh * 0.56, sw * 0.54, sh * 0.24);
          m.strokeStyle = '#e8ba4a'; m.lineWidth = 1.6; m.setLineDash([8 * z, 8 * z]);
          m.beginPath();
          m.moveTo(sx, sy + sh * 0.32); m.lineTo(sx + sw * 0.58, sy + sh * 0.32);
          m.lineTo(sx + sw * 0.58, sy + sh * 0.68); m.lineTo(sx + sw, sy + sh * 0.68);
          m.stroke(); m.setLineDash([]);
          buildingsToDraw.push({ x: inX, y: inY, w: inW * 0.40, h: inH * 0.14, hk: 0.16, style: 'brick', sign: '', sc: '', seed: bx * 5 + by });
          buildingsToDraw.push({ x: sx + sw * 0.74, y: inY, w: sw * 0.20, h: inH * 0.46, hk: 0.20, style: 'slate', sign: '', sc: '', seed: bx * 9 + by });
          buildingsToDraw.push({ x: inX, y: sy + sh * 0.48, w: sw * 0.40, h: inH * 0.44, hk: 0.18, style: 'brick', sign: '', sc: '', seed: bx * 13 + by });
        } else if (bt === 'chicane') {
          m.fillStyle = '#1b202b';
          m.fillRect(sx + sw * 0.36, sy, sw * 0.26, sh * 0.66);
          m.fillRect(sx + sw * 0.36, sy + sh * 0.42, sw * 0.64, sh * 0.24);
          m.strokeStyle = '#e8ba4a'; m.lineWidth = 1.6; m.setLineDash([8 * z, 8 * z]);
          m.beginPath();
          m.moveTo(sx + sw * 0.49, sy); m.lineTo(sx + sw * 0.49, sy + sh * 0.54); m.lineTo(sx + sw, sy + sh * 0.54);
          m.stroke(); m.setLineDash([]);
          buildingsToDraw.push({ x: inX, y: inY, w: sw * 0.28, h: inH, hk: 0.21, style: 'slate', sign: '', sc: '', seed: bx * 7 + by });
          buildingsToDraw.push({ x: sx + sw * 0.66, y: inY, w: sw * 0.26, h: sh * 0.34, hk: 0.17, style: 'brick', sign: '', sc: '', seed: bx * 11 + by });
          buildingsToDraw.push({ x: sx + sw * 0.42, y: sy + sh * 0.70, w: sw * 0.50, h: sh * 0.22, hk: 0.19, style: 'china', sign: '', sc: '', seed: bx * 15 + by });
        } else if (bt === 'park') {
          m.fillStyle = snow ? '#344c54' : '#1e382a'; rrect(m, inX, inY, inW, inH, 10 * z); m.fill();
          m.fillStyle = snow ? '#6ea6cc' : '#163854'; m.beginPath(); m.ellipse(inX + inW * 0.5, inY + inH * 0.5, inW * 0.26, inH * 0.22, 0, 0, 7); m.fill();
          // Деревья в парке
          for (let t = 0; t < 4; t++) {
            const tx = inX + inW * (t % 2 ? 0.8 : 0.2), ty = inY + inH * (t < 2 ? 0.22 : 0.78);
            m.fillStyle = snow ? '#46686e' : '#26593a'; m.beginPath(); m.arc(tx, ty, 15 * z, 0, Math.PI * 2); m.fill();
            if (snow) { m.fillStyle = 'rgba(235,246,255,.78)'; m.beginPath(); m.arc(tx - 2 * z, ty - 2 * z, 9 * z, 0, Math.PI * 2); m.fill(); }
          }
        } else if (bt === 'garage_hub') {
          m.fillStyle = '#1b202b'; m.fillRect(sx, sy, sw, sh * 0.48);
          buildingsToDraw.push({ x: inX + inW * 0.1, y: sy + sh * 0.50, w: inW * 0.8, h: sh * 0.42, hk: 0.18, style: 'garage', sign: 'GARAGE', sc: '#b83242', seed: 11 });
        } else if (bt === 'gas') {
          m.fillStyle = '#1b202b'; m.fillRect(sx, sy, sw, sh * 0.48);
          buildingsToDraw.push({ x: inX + inW * 0.15, y: sy + sh * 0.50, w: inW * 0.7, h: sh * 0.40, hk: 0.12, style: 'gas', sign: 'GAS / PIT', sc: '#d99a38', seed: 22 });
        } else if (bt === 'chinatown') {
          buildingsToDraw.push({ x: inX, y: inY, w: inW * 0.47, h: inH, hk: 0.22, style: 'brick', sign: 'BAR', sc: '#e8a84a', seed: bx * 7 + by * 3 });
          buildingsToDraw.push({ x: inX + inW * 0.52, y: inY, w: inW * 0.48, h: inH * 0.92, hk: 0.24, style: 'china', sign: 'CLUB', sc: '#d9534f', seed: bx * 11 + by * 5 });
        } else {
          buildingsToDraw.push({ x: inX, y: inY, w: inW * 0.46, h: inH * 0.46, hk: 0.17, style: 'brick', sign: '', sc: '', seed: bx * 5 + by });
          buildingsToDraw.push({ x: inX + inW * 0.52, y: inY, w: inW * 0.48, h: inH, hk: 0.21, style: 'slate', sign: '', sc: '', seed: bx * 9 + by });
          buildingsToDraw.push({ x: inX, y: inY + inH * 0.52, w: inW * 0.46, h: inH * 0.48, hk: 0.16, style: 'brick', sign: '', sc: '', seed: bx * 15 + by });
        }

        if (bt === 'roundabout') {
          const rCx = ox + roadW * 0.5, rCy = oy + roadW * 0.5;
          const outerR = TS * 2.55 * z, innerR = TS * 0.90 * z;
          m.fillStyle = snow ? '#2b3444' : '#1b202b'; m.beginPath(); m.arc(rCx, rCy, outerR, 0, Math.PI * 2); m.fill();
          m.strokeStyle = 'rgba(232,186,74,0.68)'; m.lineWidth = Math.max(1.5, 2 * z);
          m.setLineDash([10 * z, 10 * z]);
          m.beginPath(); m.arc(rCx, rCy, (outerR + innerR) * 0.5, 0, Math.PI * 2); m.stroke();
          m.setLineDash([]);
          m.strokeStyle = '#d6dce6'; m.lineWidth = 2;
          m.beginPath(); m.arc(rCx, rCy, outerR, 0, Math.PI * 2); m.stroke();
          m.fillStyle = snow ? '#7a8ea3' : '#4f5766'; m.beginPath(); m.arc(rCx, rCy, innerR, 0, Math.PI * 2); m.fill();
          m.fillStyle = snow ? '#46686e' : '#1f4230'; m.beginPath(); m.arc(rCx, rCy, innerR - 4 * z, 0, Math.PI * 2); m.fill();
        }
      }

      // Свет от уличных фонарей на асфальте
      if (!isDay && !lowQuality) {
        for (const lp of lampsToDraw) {
          if (lp.x < -70 || lp.x > w + 70 || lp.y < -70 || lp.y > h + 70) continue;
          const lg = m.createRadialGradient(lp.x, lp.y, 2, lp.x, lp.y, 56 * z);
          lg.addColorStop(0, snow ? 'rgba(205,232,255,.20)' : 'rgba(255,215,130,.18)');
          lg.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = lg; m.beginPath(); m.arc(lp.x, lp.y, 56 * z, 0, Math.PI * 2); m.fill();
          m.fillStyle = '#3c4559'; m.beginPath(); m.arc(lp.x, lp.y, 2.5 * z, 0, Math.PI * 2); m.fill();
          m.fillStyle = '#ffe9a8'; m.beginPath(); m.arc(lp.x, lp.y, 1.5 * z, 0, Math.PI * 2); m.fill();
        }
      }

      // GTA-5 GPS-линия по дорогам города
      if (RT.J && RT.J.tx < 1e7) {
        gpsPts = buildGpsRoute(c, RT.J.tx, RT.J.ty);
        if (gpsPts.length > 1) {
          m.save();
          m.lineCap = 'round'; m.lineJoin = 'round';
          m.strokeStyle = 'rgba(10, 24, 38, 0.88)';
          m.lineWidth = Math.max(6, 10 * z);
          m.beginPath();
          gpsPts.forEach((pt, idx) => { const [gx, gy] = P2(pt.x, pt.y); idx ? m.lineTo(gx, gy) : m.moveTo(gx, gy); });
          m.stroke();
          m.strokeStyle = '#38e89b';
          m.lineWidth = Math.max(3.5, 5.5 * z);
          m.setLineDash([18 * z, 8 * z]);
          m.lineDashOffset = -RT.T * 58;
          m.beginPath();
          gpsPts.forEach((pt, idx) => { const [gx, gy] = P2(pt.x, pt.y); idx ? m.lineTo(gx, gy) : m.moveTo(gx, gy); });
          m.stroke();
          m.setLineDash([]);
          m.restore();
        }
      }

      drawCitySmoke(c, P2, z, snow);

      // NPC-пешеходы
      for (const pd of RT.PEDS) {
        const [px, py] = P2(pd.x, pd.y);
        if (px < -30 || px > w + 30 || py < -30 || py > h + 30) continue;
        const ang = Math.atan2(pd.vy, pd.vx);
        const swing = pd.state === 'walk' ? Math.sin(pd.phase) * 3.2 * z : 0;
        m.save();
        m.translate(px, py);
        m.rotate(ang);
        if (pd.state === 'hit') m.globalAlpha = Math.max(0.2, pd.hitT / 2.2);
        // Тень
        m.fillStyle = 'rgba(0,0,0,.45)'; m.beginPath(); m.ellipse(1, 2, 5.5 * z, 4.5 * z, 0, 0, Math.PI * 2); m.fill();
        // Ноги
        m.fillStyle = '#1d222e';
        m.fillRect(-2 * z + swing, -4.5 * z, 4 * z, 2.5 * z);
        m.fillRect(-2 * z - swing, 2 * z, 4 * z, 2.5 * z);
        // Плечи и куртка
        m.fillStyle = pd.jacket;
        rrect(m, -3.5 * z, -5.5 * z, 7 * z, 11 * z, 3 * z); m.fill();
        // Голова
        m.fillStyle = pd.hair;
        m.beginPath(); m.arc(1 * z, 0, 3.6 * z, 0, Math.PI * 2); m.fill();
        m.restore();
      }

      // NPC-машины
      RT.N.forEach(n => { const [wx, wy] = np(n), [p, q2] = P2(wx, wy); if (p > -60 && p < w + 60 && q2 > -60 && q2 < h + 60) carTop(p, q2, n.v ? (n.d > 0 ? Math.PI / 2 : -Math.PI / 2) : (n.d > 0 ? 0 : Math.PI), 44 * z, 20 * z, COL[n.c], n.p, 0, { hl: 1, br: n.sp < 12, isDay, wSpin: RT.T * (n.sp > 5 ? 3 : 0), rimIdx: n.c % PACK_COUNT }); });

      // Все экипажи полиции (до 3 машин)
      for (const cop of RT.COPS) {
        const [cp, cq] = P2(cop.x, cop.y);
        if (cp > -80 && cp < w + 80 && cq > -80 && cq < h + 80) {
          carTop(cp, cq, cop.a, 46 * z, 21 * z, COL[0], CARS[Math.min(33, CARS.length - 1)].p, 0, { hl: 1, cop: 1, isDay, wSpin: RT.T * 6, rimIdx: 2 });
        }
      }

      // Трассеры выстрелов
      for (const tr of tracers) {
        const [x1, y1] = P2(tr.x1, tr.y1), [x2, y2] = P2(tr.x2, tr.y2);
        m.strokeStyle = '#ffd452'; m.lineWidth = 2.2;
        m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
      }

      // Друзья в комнате
      for (const pr of peers) {
        const [px, py] = P2(pr.x, pr.y);
        if (px < -80 || px > w + 80 || py < -80 || py > h + 80) continue;
        const pCar = CARS[pr.car] || CARS[0];
        const pLen = (pCar.bike ? 3.2 : pCar.len) * 9.8 * z;
        const pWd = (pCar.bike ? 11 : 21) * z;
        m.save();
        if (pr.alive === false) m.globalAlpha = 0.35;
        if (rm?.active && rm.mode === 'tag' && rm.itId === pr.id) {
          m.strokeStyle = '#e05252'; m.lineWidth = 2.5;
          m.beginPath(); m.arc(px, py, 26 * z, 0, Math.PI * 2); m.stroke();
        }
        carTop(px, py, pr.a || 0, pLen, pWd, COL[(pr.col || 1) % COL.length], pCar.p, pr.ext?.sp || 0, {
          hl: 1, br: pr.brk, ni: pr.nit, isDay, steer: pr.steer || 0, wSpin: RT.T * 6,
          neoCol: NEO_COLS[pr.ext?.neo || 0], rimIdx: pr.ext?.rim || 0, isBike: !!pCar.bike
        });
        m.restore();
        peerLabels.push({ x: px, y: py, pr });
      }

      // Машина игрока
      const [p0, q0] = P2(c.x, c.y), nit = (c.nit || RT.K.KeyN) && c.n2 > 0, hlc = ['#ffe9a8', '#9be2ff', '#ffe055', '#d93848'][q.ext.hl || 0];
      const topL = (isBike ? 3.2 : CARS[S.cur].len) * 9.8 * z;
      const topW = (isBike ? 11 : 21) * z;
      if (rm?.active && rm.mode === 'tag' && rm.itId === window.NDOnline?.state?.myId) {
        m.strokeStyle = '#e05252'; m.lineWidth = 2.6;
        m.beginPath(); m.arc(p0, q0, 27 * z, 0, Math.PI * 2); m.stroke();
      }
      carTop(p0, q0, c.a, topL, topW, COL[q.c % COL.length], CARS[S.cur].p, q.ext.sp, { hl: 1, hlc, br: c.brake || RT.K.Space, ni: nit, isDay, steer: c.steerAng, wSpin: c.wheelSpin, neoCol: myNeo, rimIdx: myRim, isBike });

      // 2.5D здания
      buildingsToDraw.sort((a, b) => Math.hypot(b.x + b.w * 0.5 - w * 0.5, b.y + b.h * 0.5 - h * 0.5) - Math.hypot(a.x + a.w * 0.5 - w * 0.5, a.y + a.h * 0.5 - h * 0.5));
      for (const b of buildingsToDraw) {
        if (b.x > w + 90 || b.x + b.w < -90 || b.y > h + 90 || b.y + b.h < -90) continue;
        drawCity25DBuilding(b.x, b.y, b.w, b.h, b.hk, b.style, b.sign, b.sc, w, h, b.seed, snow);
      }

      if (rm?.active && rm.mode === 'knockout') {
        const zc = cityZoneCenter(dk);
        const [zx, zy] = P2(zc.x, zc.y);
        m.save(); m.strokeStyle = '#e05252'; m.lineWidth = 3; m.setLineDash([12, 8]);
        m.beginPath(); m.arc(zx, zy, (rm.zoneR || 880) * z, 0, Math.PI * 2); m.stroke();
        m.setLineDash([]); m.restore();
      }

      for (const pl of peerLabels) {
        const isIt = rm?.active && rm.mode === 'tag' && rm.itId === pl.pr.id;
        m.fillStyle = isIt ? 'rgba(158,38,52,.92)' : 'rgba(10,12,18,.84)';
        rrect(m, pl.x - 38, pl.y - 34, 76, 15, 4); m.fill();
        m.fillStyle = '#fff'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText((isIt ? 'ВОДА ' : '') + String(pl.pr.nick || 'ИГРОК').slice(0, 10), pl.x, pl.y - 24);
        if (rm?.active && rm.mode === 'knockout') {
          const hp = Math.max(0, Math.min(100, pl.pr.hp ?? 100));
          m.fillStyle = '#1b202e'; m.fillRect(pl.x - 24, pl.y - 17, 48, 3.5);
          m.fillStyle = hp > 45 ? '#3fb977' : '#e05252'; m.fillRect(pl.x - 24, pl.y - 17, 48 * (hp / 100), 3.5);
        }
      }

      // Маркеры друзей за экраном
      for (const pr of peers) {
        const [px, py] = P2(pr.x, pr.y);
        if (px < 16 || px > w - 16 || py < 56 || py > h - 16) {
          const ang = Math.atan2(pr.y - c.y, pr.x - c.x);
          const bx = Math.max(24, Math.min(w - 24, px)), by = Math.max(66, Math.min(h - 24, py));
          const distM = Math.max(1, Math.round(Math.hypot(pr.x - c.x, pr.y - c.y) / 10));
          m.save(); m.translate(bx, by); m.rotate(ang);
          m.fillStyle = '#52a5e0'; m.beginPath(); m.moveTo(10, 0); m.lineTo(-6, -7); m.lineTo(-6, 7); m.closePath(); m.fill();
          m.restore();
          m.fillStyle = 'rgba(10,12,18,.86)'; rrect(m, bx - 36, by + 10, 72, 13, 3); m.fill();
          m.fillStyle = '#8ad2ff'; m.font = '700 8px "JetBrains Mono",monospace'; m.textAlign = 'center';
          m.fillText(`${String(pr.nick).slice(0, 7)} ${distM}м`, bx, by + 19);
        }
      }
    }

    if (RT.cityScene !== 'grid') {
      drawCitySmoke(c, P2, z, snow);
      const [p0, q0] = P2(c.x, c.y), nit = (c.nit || RT.K.KeyN) && c.n2 > 0, hlc = ['#ffe9a8', '#9be2ff', '#ffe055', '#d93848'][q.ext.hl || 0];
      const topL = (isBike ? 3.2 : CARS[S.cur].len) * 9.8 * z;
      const topW = (isBike ? 11 : 21) * z;
      carTop(p0, q0, c.a, topL, topW, COL[q.c % COL.length], CARS[S.cur].p, q.ext.sp, { hl: 1, hlc, br: c.brake || RT.K.Space, ni: nit, isDay, steer: c.steerAng, wSpin: c.wheelSpin, neoCol: myNeo, rimIdx: myRim, isBike });
    }

    // Пульсирующий маркер цели + стрелка-указатель по краю экрана, если цель за кадром
    if (RT.J && RT.J.tx < 1e7) {
      const [p, q2] = P2(RT.J.tx, RT.J.ty), pu = 1 + Math.sin(RT.T * 6) * 0.22;
      if (p > -40 && p < w + 40 && q2 > -40 && q2 < h + 40) {
        m.strokeStyle = '#38e89b'; m.lineWidth = 3; m.beginPath(); m.arc(p, q2, 28 * z * pu, 0, Math.PI * 2); m.stroke();
        m.fillStyle = 'rgba(56,232,155,.24)'; m.beginPath(); m.arc(p, q2, 28 * z, 0, Math.PI * 2); m.fill();
      } else {
        const ang = Math.atan2(RT.J.ty - c.y, RT.J.tx - c.x);
        const bx = Math.max(26, Math.min(w - 26, w * 0.5 + Math.cos(ang) * (w * 0.42)));
        const by = Math.max(76, Math.min(h - 36, h * 0.5 + Math.sin(ang) * (h * 0.36)));
        const distM = Math.max(1, Math.round(Math.hypot(RT.J.tx - c.x, RT.J.ty - c.y) / 10));
        m.save(); m.translate(bx, by); m.rotate(ang);
        m.fillStyle = '#38e89b'; m.beginPath(); m.moveTo(12, 0); m.lineTo(-7, -8); m.lineTo(-7, 8); m.closePath(); m.fill();
        m.restore();
        m.fillStyle = 'rgba(9,12,18,.88)'; rrect(m, bx - 28, by + 11, 56, 14, 3); m.fill();
        m.fillStyle = '#38e89b'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText(`${distM}м`, bx, by + 21);
      }
    }

    // Снег или дождь поверх города
    if (snow) {
      m.fillStyle = 'rgba(235,245,255,.78)';
      for (const f of citySnowflakes) {
        m.beginPath(); m.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2); m.fill();
      }
    } else if (D.wet && RT.cityScene === 'grid' && (lowQuality || !window.NDShaders?.isEnabled())) {
      m.strokeStyle = 'rgba(155,205,245,.34)'; m.lineWidth = 1;
      for (let k = 0; k < 30; k++) { const rx = (hs(k * 3) * w + RT.T * 70) % w, ry = (hs(k * 9) * h + RT.T * 420) % h; m.beginPath(); m.moveTo(rx, ry); m.lineTo(rx - 3, ry + 10); m.stroke(); }
    }

    // Мини-радар всегда рисуется поверх всего в правом верхнем углу
    drawCityMinimap(w, c, gpsPts, peers);
  }

  function startWash(own) {
    if (!RT.C) return; RT.J = null; RT.COP = null; RT.COPS = [];
    const i = own ? S.cur : Math.floor(Math.random() * Math.min(40, CARS.length));
    RT.WS = { own, ci: i, col: own ? st(i).c : Math.floor(Math.random() * COL.length), spots: [] };
    for (let k = 0; k < 36; k++) RT.WS.spots.push({ x: 0.5 + (Math.random() - 0.5) * 0.45, y: 0.5 + (Math.random() - 0.5) * 0.45, a: 3 });
    RT.WS.n = RT.WS.spots.length; RT.mode = 'wash';
  }
  function washDraw(w, h) {
    m.fillStyle = '#12151e'; m.fillRect(0, 0, w, h); const L = Math.min(h * 0.55, w * 0.78);
    carTop(w / 2, h / 2, -Math.PI / 2, L, L * 0.46, COL[RT.WS.col % COL.length], CARS[RT.WS.ci].p, RT.WS.own ? st(RT.WS.ci).ext.sp : 0, { hl: 0, rimIdx: RT.WS.own ? (st(RT.WS.ci).ext.rim || 0) : 0 });
    RT.WS.spots.forEach(s => { m.fillStyle = `rgba(96,66,38,${0.28 + 0.2 * s.a})`; m.beginPath(); m.arc(s.x * w, s.y * h, 14, 0, 7); m.fill(); });
  }
  function wipe(e) {
    const WS = RT.WS; if (!WS) return;
    const r = cv.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width, ly = (e.clientY - r.top) / r.height;
    WS.spots = WS.spots.filter(s => { if (Math.hypot(s.x - lx, s.y - ly) < 0.08) { s.a -= 0.6; return s.a > 0; } return true; });
    if (!WS.spots.length) {
      const pay = WS.own ? 0 : 950 + Math.round(Math.random() * 450); S.cash += pay; if (WS.own) S.shine = 3; save();
      say(WS.own ? 'БЛЕСК: +10% К ПРИЗАМ ×3' : 'ГОТОВО +' + fmt$(pay), 2.0); RT.WS = null; RT.mode = 'city';
    }
  }

  function cityHud(w, h) {
    m.textAlign = 'left'; m.font = '700 11px "JetBrains Mono",monospace';
    if (RT.mode === 'wash') { m.fillStyle = '#e4e8ef'; m.fillText('ТРИ ГРЯЗЬ ПАЛЬЦЕМ · ' + (RT.WS ? Math.round(100 * (1 - RT.WS.spots.length / RT.WS.n)) : 100) + '%', 12, 62); return; }
    const c = RT.C, jy = RT.jy, J = RT.J, dk = curCityDk();
    const rm = window.NDOnline?.state?.room;
    m.fillStyle = '#eef2f7'; m.fillText(DIST[dk].full + (isCitySnow(dk) ? ' · СНЕГ' : ''), 72, 56);

    // Звёзды розыска как в GTA
    if (wantedStars > 0) {
      const flash = (Math.floor(RT.T * 6) & 1);
      m.fillStyle = flash ? '#ff4a5a' : '#e8ba4a';
      m.font = '700 13px "JetBrains Mono",monospace';
      m.fillText('★'.repeat(wantedStars) + '☆'.repeat(5 - wantedStars), 72, 72);
    }

    if (S.set.ctl === 'joy' && jy.on) {
      const R2 = 48 * S.set.js; m.globalAlpha = S.set.al; m.strokeStyle = '#d99a38'; m.lineWidth = 2;
      m.beginPath(); m.arc(jy.x0, jy.y0, R2, 0, 7); m.stroke(); m.fillStyle = '#d99a38';
      m.beginPath(); m.arc(jy.x0 + jy.x * R2, jy.y0 + jy.y * R2, 16, 0, 7); m.fill(); m.globalAlpha = 1;
    }
    const sp = Math.hypot(c.vx, c.vy), tire = Math.round(st(S.cur).tire);
    const yHud = S.set.ctl === 'btn' ? h - 116 : h - 34;
    m.fillStyle = '#d99a38'; m.font = '700 14px "JetBrains Mono",monospace'; m.fillText(`${Math.round(sp * 0.9)} км/ч`, 14, yHud);
    m.fillStyle = tire < 30 ? '#e05252' : '#cfd6e0'; m.font = '700 9px "JetBrains Mono",monospace'; m.fillText(`ШИНЫ ${tire}%`, 14, yHud + 12);
    m.fillStyle = '#232838'; m.fillRect(14, yHud + 17, 92, 5); m.fillStyle = '#52a5e0'; m.fillRect(14, yHud + 17, 92 * c.n2, 5);

    const maxArrest = RT.COPS.reduce((acc, cp) => Math.max(acc, cp.caught || 0), 0);
    if (maxArrest > 0.05) {
      const pArrest = Math.min(1, maxArrest / 1.65);
      m.fillStyle = 'rgba(158,38,52,.92)'; rrect(m, w * 0.5 - 78, 50, 156, 20, 5); m.fill();
      m.fillStyle = '#fff'; m.font = '700 9.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText(`АРЕСТ ${Math.round(pArrest * 100)}% — ГАЗУЙ!`, w * 0.5, 63);
    }

    if (rm && rm.kind === 'city') {
      const list = rm.members || [];
      const boxW = 144, boxH = 24 + list.length * 14;
      m.fillStyle = 'rgba(10,12,18,.84)'; rrect(m, 72, 78, boxW, boxH, 7); m.fill();
      m.fillStyle = '#d99a38'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(`${rm.code} · ${MODE_NAMES[rm.mode] || 'ГОРОД'}${rm.active ? ' ' + rm.timeLeft + 'с' : ''}`.slice(0, 21), 78, 91);
      list.forEach((mem, k) => {
        const isMe = mem.id === window.NDOnline.state.myId;
        const tag = rm.active && rm.mode === 'tag' && rm.itId === mem.id ? ' [ВОДА]' : (rm.active && rm.mode === 'knockout' ? ` ${mem.hp ?? 100}HP` : '');
        m.fillStyle = mem.alive === false ? '#6b7280' : (isMe ? '#6ee0a0' : '#dce2ed');
        m.fillText(String(mem.nick || 'ИГРОК').slice(0, 10) + tag, 78, 106 + k * 14);
      });
    }

    if (J) {
      let t = (JN[J.k] || 'ЗАКАЗ') + ' · ' + Math.max(0, Math.ceil(J.t)) + 'c';
      if (J.k === 'checkpoints') t += ` · ТОЧКИ ${J.cpLeft}`;
      else if (J.k === 'speedtrap') t += ` · ЦЕЛЬ ${J.targetSpeed} КМ/Ч`;
      else if (J.k === 'delivery') t += ` · ГРУЗ ${Math.round(J.int)}%`;
      m.fillStyle = J.k === 'chase' ? '#ff6b6b' : '#38e89b'; m.font = '700 10.5px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(t, 72, wantedStars > 0 ? 86 : 72);
    }
    if (RT.toastT > 0) {
      m.textAlign = 'center'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillStyle = '#090b10'; m.fillText(RT.toast, w / 2 + 1, h * 0.32 + 1);
      m.fillStyle = '#fff'; m.fillText(RT.toast, w / 2, h * 0.32);
    }
  }

  function setLowQuality(v) {
    lowQuality = !!v;
    dropBgCache();
    window.NDShaders?.setEnabled(!lowQuality, cv);
  }

  const bindCityBtn = (el, prop) => {
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} window.NDAudio?.init(); if (RT.C) RT.C[prop] = true; el.classList.add('pressed'); });
    const up = () => { if (RT.C) RT.C[prop] = false; el.classList.remove('pressed'); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, up));
  };
  bindCityBtn($('#bB'), 'brake'); bindCityBtn($('#bN'), 'nit'); bindCityBtn($('#bDr'), 'drf');
  bindCityBtn($('#bG'), 'gasB'); bindCityBtn($('#bLt'), 'lt'); bindCityBtn($('#bRt'), 'rt');
  $('#bSpot')?.addEventListener('click', triggerNearSpot);

  const stageTarget = $('#stage') || cv;
  stageTarget.addEventListener('pointerdown', e => {
    if (e.target.closest('#racePanel')) return;
    window.NDAudio?.init();
    if ((RT.mode === 'garage' || RT.garOpen) && RT.garTab !== 4) {
      garDrag = { on: true, id: e.pointerId, x0: e.clientX, yaw0: RT.garYaw || 0 };
      try { stageTarget.setPointerCapture(e.pointerId); } catch {}
    } else if (RT.mode === 'city' && S.set.ctl === 'joy' && RT.jy.id < 0 && (e.clientX < innerWidth / 2) !== !!S.set.flip) {
      RT.jy = { on: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 };
      try { stageTarget.setPointerCapture(e.pointerId); } catch {}
    } else if (RT.mode === 'wash') wipe(e);
  });
  stageTarget.addEventListener('pointermove', e => {
    if (garDrag.on && e.pointerId === garDrag.id) RT.garYaw = garDrag.yaw0 + (e.clientX - garDrag.x0) * 0.014;
    else if (RT.mode === 'city' && S.set.ctl === 'joy' && e.pointerId === RT.jy.id) {
      const R2 = 48 * S.set.js, dx = e.clientX - RT.jy.x0, dy2 = e.clientY - RT.jy.y0, l = Math.hypot(dx, dy2) || 1, q = Math.min(1, l / R2);
      RT.jy.x = dx / l * q; RT.jy.y = dy2 / l * q;
    } else if (RT.mode === 'wash' && e.buttons) wipe(e);
  });
  ['pointerup', 'pointercancel'].forEach(t => stageTarget.addEventListener(t, e => {
    if (e.pointerId === garDrag.id) garDrag.on = false;
    if (e.pointerId === RT.jy.id) RT.jy = { on: false, id: -1, x0: 0, y0: 0, x: 0, y: 0 };
  }));

  window.NDR = {
    draw, cityStep, clearSpr, enterCity, exitCity, teleportToLoc,
    startCityJob, startWash, triggerNearSpot, drawPlateCanvas, drawTopCar: carTop,
    spawnLaunchSmoke, spawnHazardSparks, getTrackHazards, setLowQuality,
    getWheelThumb, WHEEL_NAMES, MOTO_WHEEL_NAMES, PACK_COUNT, MOTO_COUNT
  };

  ensureWheelPack();
  try { start(); } catch {}
})();
