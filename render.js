(() => {
  'use strict';
  const {
    $, cv, m, hs, hsl, fmt$, COL, LC, CARS, DIST, S, save, st, stats, lvl,
    RT, say, audio, beep, buzz, ui, DEC_NAMES, getTimeOfDay, wearTires,
    tireCost, startRace, TOD_NAMES, streetBasePrize, clanDriftMult, clanCashMult, start
  } = window.ND;

  // Безопасный скруглённый прямоугольник для всех версий iOS Safari
  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * .5, h * .5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ===== ОТРИСОВКА ГОСНОМЕРА НА CANVAS =====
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
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('EU', 7 * sc, h * .52);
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
    ctx.fillText(pl.txt || 'А001АА', txOff + (w - regW - txOff) * .5, h * .54);

    ctx.fillStyle = s === 2 ? '#d99a38' : (s === 4 ? '#fff' : '#111');
    ctx.font = `700 ${Math.round(8 * sc)}px "JetBrains Mono",monospace`;
    ctx.fillText(pl.reg || '77', w - regW * .5, s === 1 ? h * .36 : h * .53);

    if (s === 1) {
      const fx = w - regW + 5 * sc, fy = h * .64, fw = 14 * sc, fh = 5.4 * sc;
      ctx.fillStyle = '#fff'; ctx.fillRect(fx, fy, fw, fh / 3);
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(fx, fy + fh / 3, fw, fh / 3);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(fx, fy + fh * 2 / 3, fw, fh / 3);
    }
    ctx.restore();
  }

  // ===== ПРОЦЕДУРНАЯ ТЕКСТУРА ЗЕРНИСТОГО АСФАЛЬТА =====
  let aspPatDay = null, aspPatNight = null;
  function makeAsphaltTile(dark) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = dark ? '#161a22' : '#2d333d';
    x.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 650; i++) {
      const px = Math.floor(hs(i * 3.7) * 128), py = Math.floor(hs(i * 9.3) * 64);
      const bright = hs(i * 5.1) > .5;
      x.fillStyle = bright
        ? (dark ? 'rgba(255,255,255,.045)' : 'rgba(255,255,255,.07)')
        : (dark ? 'rgba(0,0,0,.22)' : 'rgba(0,0,0,.14)');
      x.fillRect(px, py, 1 + (i % 2), 1);
    }
    x.fillStyle = dark ? 'rgba(0,0,0,.12)' : 'rgba(0,0,0,.07)';
    x.fillRect(0, 14, 128, 12); x.fillRect(0, 42, 128, 12);
    x.strokeStyle = dark ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.11)';
    x.lineWidth = 1; x.beginPath(); x.moveTo(18, 8); x.lineTo(34, 24); x.lineTo(29, 44); x.stroke();
    return c;
  }
  function getAsphaltPattern(isNight) {
    if (isNight) {
      if (!aspPatNight) aspPatNight = m.createPattern(makeAsphaltTile(true), 'repeat');
      return aspPatNight;
    }
    if (!aspPatDay) aspPatDay = m.createPattern(makeAsphaltTile(false), 'repeat');
    return aspPatDay;
  }

  // ===== КЭШИ СПРАЙТОВ И ФОНОВ =====
  const CQ = [], RAWI = {}, SPR = {}, GEO = {};
  let bgCache = null, bgKey = '';

  function clearSpr() {
    for (const k in SPR) delete SPR[k];
  }

  function rawImg(i) {
    let im = RAWI[i];
    if (!im) {
      im = RAWI[i] = new Image();
      im.onload = () => { im.ok = 1; };
      im.src = 'cars/car_' + String(i + 1).padStart(2, '0') + '.webp';
    }
    return im;
  }

  // ===== ТОЧНЫЙ ПОИСК ЦЕНТРОВ СТУПИЦ И КОНТУРА ДЛЯ ВСЕХ 40 МАШИН =====
  function analyzeSprite(cn, carIdx) {
    if (GEO[carIdx]) return GEO[carIdx];
    const w = cn.width, h = cn.height;
    const d = cn.getContext('2d').getImageData(0, 0, w, h).data;

    let minX = w, maxX = 0, minY = h, maxY = 0;
    const topY = new Int16Array(w).fill(-1);
    const botY = new Int16Array(w).fill(-1);

    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        if (d[(y * w + x) * 4 + 3] > 220) {
          topY[x] = y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          break;
        }
      }
      for (let y = h - 1; y >= 0; y--) {
        if (d[(y * w + x) * 4 + 3] > 220) {
          botY[x] = y;
          if (y > maxY) maxY = y;
          break;
        }
      }
    }
    if (maxX <= minX) { minX = 12; maxX = w - 12; minY = 12; maxY = h - 12; }
    const bw = maxX - minX, bh = maxY - minY;

    const midBots = [];
    for (let x = Math.round(minX + bw * .38); x <= Math.round(minX + bw * .62); x++) {
      if (botY[x] > 0) midBots.push(botY[x]);
    }
    midBots.sort((a, b) => a - b);
    const sillY = midBots.length ? midBots[midBots.length >> 1] : maxY - bh * .1;

    const findWheel = (fA, fB, fPref) => {
      const x0 = Math.max(0, Math.floor(minX + bw * fA));
      const x1 = Math.min(w - 1, Math.ceil(minX + bw * fB));
      let locMaxY = 0;
      for (let x = x0; x <= x1; x++) if (botY[x] > locMaxY) locMaxY = botY[x];
      if (!locMaxY) locMaxY = maxY;

      const dropTotal = Math.max(4, locMaxY - sillY);
      const cxList = [], rList = [];
      const levels = [
        locMaxY - 2,
        locMaxY - Math.max(3, Math.round(dropTotal * .3)),
        locMaxY - Math.max(4, Math.round(dropTotal * .55)),
        locMaxY - Math.max(5, Math.round(dropTotal * .78))
      ];
      levels.forEach(lvlY => {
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
        if (bestR > bestL + 4) {
          const cx = (bestL + bestR) * .5, halfW = (bestR - bestL) * .5;
          const hSlice = Math.max(1.5, locMaxY - lvlY);
          cxList.push(cx);
          const rEst = (halfW * halfW + hSlice * hSlice) / (2 * hSlice);
          if (rEst > bw * .055 && rEst < bw * .112) rList.push(rEst);
        }
      });

      cxList.sort((a, b) => a - b);
      rList.sort((a, b) => a - b);
      let cx = cxList.length ? cxList[cxList.length >> 1] : (minX + bw * fPref);
      const rMin = Math.max(bw * .066, bh * .165), rMax = Math.min(bw * .092, bh * .242);
      let r = rList.length ? rList[rList.length >> 1] : (rMin + rMax) * .5;
      r = Math.max(rMin, Math.min(rMax, r));

      let sy = locMaxY - r, sxSum = 0, wSum = 0, lumSum = 0, lumCnt = 0;
      const scanR = Math.round(r * .68);
      for (let dy = -scanR; dy <= scanR; dy++) for (let dx = -scanR; dx <= scanR; dx++) {
        if (dx * dx + dy * dy > scanR * scanR) continue;
        const px = Math.round(cx + dx), py = Math.round(sy + dy);
        if (px < 0 || px >= w || py < 0 || py >= h) continue;
        const q = (py * w + px) * 4; if (d[q + 3] < 180) continue;
        const r0 = d[q] / 255, g0 = d[q + 1] / 255, b0 = d[q + 2] / 255;
        const mx = Math.max(r0, g0, b0), mn = Math.min(r0, g0, b0), l = (mx + mn) * .5;
        const sat = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
        if (sat < .22) {
          lumSum += l; lumCnt++;
          if (l > .22 && l < .88) { const wt = l * l; sxSum += px * wt; wSum += wt; }
        }
      }
      if (wSum > 6) {
        const comX = sxSum / wSum;
        if (Math.abs(comX - cx) < r * .28) cx = cx * .35 + comX * .65;
      }
      const stockTone = lumCnt ? Math.max(.26, Math.min(.78, lumSum / lumCnt)) : .52;
      return { cx, groundY: locMaxY, r, stockTone };
    };

    const rw = findWheel(.08, .38, .205);
    const fw = findWheel(.62, .92, .795);

    const wr = Math.max(10, Math.min(bh * .242, (rw.r + fw.r) * .5));
    const groundY = Math.max(rw.groundY, fw.groundY);
    const wy = groundY - wr;
    const wx1 = Math.max(minX + bw * .11, Math.min(minX + bw * .34, rw.cx));
    const wx2 = Math.max(minX + bw * .66, Math.min(minX + bw * .89, fw.cx));
    const stockTone = (rw.stockTone + fw.stockTone) * .5;

    let roofL = minX + bw * .32, roofR = minX + bw * .62;
    const roofTol = minY + bh * .075;
    for (let x = minX; x <= maxX; x++) if (topY[x] >= 0 && topY[x] <= roofTol) { roofL = x; break; }
    for (let x = maxX; x >= minX; x--) if (topY[x] >= 0 && topY[x] <= roofTol) { roofR = x; break; }

    const rx = Math.min(w - 1, Math.round(minX + bw * .045));
    const rearTopY = topY[rx] > 0 ? topY[rx] : minY + bh * .42;
    const nx = Math.max(0, Math.round(maxX - bw * .03));
    const noseY = topY[nx] > 0 ? topY[nx] + bh * .1 : minY + bh * .58;

    const avgBot = (xa, xb, fb) => {
      let s = 0, c = 0;
      for (let x = Math.max(0, Math.round(xa)); x <= Math.min(w - 1, Math.round(xb)); x++) {
        if (botY[x] > 0) { s += botY[x]; c++; }
      }
      return c ? s / c : fb;
    };
    const frontBotY = avgBot(wx2 + wr * 1.05, maxX - bw * .02, sillY);
    const rearBotY = avgBot(minX + bw * .02, wx1 - wr * 1.05, sillY);

    const res = {
      minX, maxX, minY, maxY: groundY, bw, bh, wx1, wx2, wy, wr, stockTone,
      roofL, roofR, rearTopY, noseY, sillY, frontBotY, rearBotY, topY, botY
    };
    GEO[carIdx] = res;
    return res;
  }

  // ===== ВИНИЛЫ НА КУЗОВ =====
  function drawVinylPattern(vctx, M, lv) {
    const { minX, minY, bw, bh } = M;
    const c1 = LC[lv.vc1 ?? lv.sc ?? 0], c2 = LC[lv.vc2 ?? 2], vn = lv.vn || 0;
    vctx.fillStyle = c1;
    if (vn === 1) {
      vctx.beginPath();
      vctx.moveTo(minX, minY + bh * .72); vctx.lineTo(minX + bw * .36, minY + bh * .46);
      vctx.lineTo(minX + bw * .32, minY + bh * .58); vctx.lineTo(minX + bw * .72, minY + bh * .38);
      vctx.lineTo(minX + bw * .66, minY + bh * .52); vctx.lineTo(minX + bw, minY + bh * .36);
      vctx.lineTo(minX + bw, minY + bh * .54); vctx.lineTo(minX + bw * .58, minY + bh * .72);
      vctx.lineTo(minX + bw * .63, minY + bh * .6); vctx.lineTo(minX + bw * .24, minY + bh * .78);
      vctx.lineTo(minX + bw * .28, minY + bh * .66); vctx.lineTo(minX, minY + bh * .84);
      vctx.closePath(); vctx.fill();
      vctx.fillStyle = c2; vctx.fillRect(minX, minY + bh * .77, bw, bh * .042);
    } else if (vn === 2) {
      const df = (ox, col, scl) => {
        vctx.fillStyle = col; vctx.beginPath();
        vctx.moveTo(minX + bw, minY + bh * .82); vctx.lineTo(minX + bw, minY + bh * .38);
        for (let k = 0; k < 4; k++) {
          const y0 = minY + bh * (.42 + k * .11), tipX = minX + bw * (.22 + ox + (k % 2) * .14);
          vctx.quadraticCurveTo(minX + bw * .68, y0 - bh * .04 * scl, tipX, y0);
          vctx.quadraticCurveTo(minX + bw * .64, y0 + bh * .05 * scl, minX + bw * (.58 + ox * .5), y0 + bh * .07);
        }
        vctx.lineTo(minX + bw, minY + bh * .85); vctx.closePath(); vctx.fill();
      };
      df(0, c1, 1); df(.16, c2, .8);
    } else if (vn === 3) {
      for (let k = 0; k < 24; k++) {
        vctx.fillStyle = k % 2 ? c1 : c2;
        const px = minX + hs(k * 3.1) * bw, py = minY + bh * .24 + hs(k * 7.3) * bh * .62;
        const rw = bw * (.08 + hs(k * 5.2) * .14), rh = bh * (.08 + hs(k * 9.1) * .16);
        vctx.beginPath(); vctx.moveTo(px - rw * .5, py); vctx.lineTo(px, py - rh * .5);
        vctx.lineTo(px + rw * .6, py - rh * .2); vctx.lineTo(px + rw * .3, py + rh * .5);
        vctx.lineTo(px - rw * .4, py + rh * .4); vctx.closePath(); vctx.fill();
      }
    } else if (vn === 4) {
      const sq = Math.max(6, Math.round(bh * .1));
      for (let r = 0; r < 7; r++) for (let col = 0; col < 14; col++)
        if (((r + col) & 1) === 0 && hs(r * 11 + col * 3) < (1 - col / 15)) {
          vctx.fillStyle = (r + col) % 4 === 0 ? c2 : c1;
          vctx.fillRect(minX + col * sq, minY + bh * .28 + r * sq, sq, sq);
        }
    } else if (vn === 5) {
      const cx = minX + bw * .3, cy = minY + bh * .58;
      for (let a = 0; a < 12; a++) {
        const a0 = a * Math.PI / 6, a1 = a0 + Math.PI / 13;
        vctx.fillStyle = a % 2 ? c1 : c2;
        vctx.beginPath(); vctx.moveTo(cx, cy);
        vctx.lineTo(cx + Math.cos(a0) * bw, cy + Math.sin(a0) * bw);
        vctx.lineTo(cx + Math.cos(a1) * bw, cy + Math.sin(a1) * bw);
        vctx.closePath(); vctx.fill();
      }
      vctx.fillStyle = c2; vctx.beginPath(); vctx.arc(cx, cy, bh * .14, 0, 7); vctx.fill();
    } else if (vn === 6) {
      vctx.fillStyle = c1; vctx.fillRect(minX + bw * .08, minY + bh * .54, bw * .84, bh * .045);
      vctx.fillStyle = c2;
      for (let k = 0; k < 6; k++) {
        const x = minX + bw * (.12 + k * .14);
        vctx.beginPath(); vctx.moveTo(x, minY + bh * .46); vctx.lineTo(x + bw * .07, minY + bh * .46);
        vctx.lineTo(x + bw * .03, minY + bh * .72); vctx.lineTo(x - bw * .04, minY + bh * .72);
        vctx.closePath(); vctx.fill();
      }
    } else if (vn === 7) {
      const sl = (x0, w0, col) => {
        vctx.fillStyle = col; vctx.beginPath();
        vctx.moveTo(minX + bw * x0, minY + bh * .9); vctx.lineTo(minX + bw * (x0 + .18), minY + bh * .2);
        vctx.lineTo(minX + bw * (x0 + .18 + w0), minY + bh * .2); vctx.lineTo(minX + bw * (x0 + w0), minY + bh * .9);
        vctx.closePath(); vctx.fill();
      };
      sl(.12, .14, c1); sl(.28, .09, c2); sl(.4, .06, c1);
    } else if (vn === 8) {
      for (let k = 0; k < 3; k++) {
        const x = minX + bw * (.52 + k * .1);
        vctx.fillStyle = k === 1 ? c2 : c1; vctx.beginPath();
        vctx.moveTo(x, minY + bh * .35); vctx.lineTo(x + bw * .04, minY + bh * .37);
        vctx.lineTo(x - bw * .08, minY + bh * .82); vctx.lineTo(x - bw * .11, minY + bh * .79);
        vctx.closePath(); vctx.fill();
      }
    } else if (vn === 9) {
      vctx.fillStyle = c1; vctx.fillRect(minX, minY + bh * .56, bw, bh * .35);
      vctx.fillStyle = c2; vctx.fillRect(minX, minY + bh * .54, bw, Math.max(3, bh * .03));
    }
    const txt = (lv.txt || '').trim() || (lv.dec ? DEC_NAMES[lv.dec] : '');
    if (txt) {
      const fsz = Math.max(11, Math.round(bh * .17));
      vctx.font = `700 ${fsz}px "JetBrains Mono",monospace`;
      vctx.textAlign = 'center'; vctx.textBaseline = 'middle';
      vctx.fillStyle = '#090b0f'; vctx.fillText(txt, minX + bw * .52 + 2, minY + bh * .62 + 2);
      vctx.fillStyle = c2; vctx.fillText(txt, minX + bw * .52, minY + bh * .62);
    }
    if (lv.n) {
      const r = Math.max(10, bh * .145), nx = minX + bw * .36, ny = minY + bh * .56;
      vctx.fillStyle = '#f4f6fa'; vctx.beginPath(); vctx.arc(nx, ny, r, 0, 7); vctx.fill();
      vctx.strokeStyle = '#111'; vctx.lineWidth = 2; vctx.stroke();
      vctx.fillStyle = '#111'; vctx.font = `700 ${Math.round(r * 1.15)}px "JetBrains Mono",monospace`;
      vctx.textAlign = 'center'; vctx.textBaseline = 'middle'; vctx.fillText(lv.n, nx, ny + 1);
    }
  }

  // ===== ИДЕАЛЬНО КОНЦЕНТРИЧНЫЙ HD-ДИСК (БЕЗ ВОСЬМЁРКИ) =====
  function buildRimCanvas(hubR, style, stockTone = .55) {
    const sz = Math.max(28, Math.ceil(hubR * 2) + 4), c = document.createElement('canvas');
    c.width = c.height = sz;
    const x = c.getContext('2d'), cx = sz / 2, cy = sz / 2, rr = hubR;

    const tireLip = x.createRadialGradient(cx, cy, rr * .8, cx, cy, rr * 1.02);
    tireLip.addColorStop(0, '#0a0c10'); tireLip.addColorStop(.82, '#14181f'); tireLip.addColorStop(1, 'rgba(16,19,26,0)');
    x.fillStyle = tireLip; x.beginPath(); x.arc(cx, cy, rr * 1.02, 0, 7); x.fill();

    x.fillStyle = '#090b10'; x.beginPath(); x.arc(cx, cy, rr * .87, 0, 7); x.fill();
    const rg = x.createRadialGradient(cx, cy, rr * .18, cx, cy, rr * .74);
    rg.addColorStop(0, '#3e4552'); rg.addColorStop(.68, '#818b9e'); rg.addColorStop(1, '#4b5362');
    x.fillStyle = rg; x.beginPath(); x.arc(cx, cy, rr * .72, 0, 7); x.fill();

    const sHi = Math.round(135 + stockTone * 105), sLo = Math.round(62 + stockTone * 72);
    const stockPal = [`rgb(${sHi},${sHi + 3},${sHi + 8})`, `rgb(${sLo},${sLo + 3},${sLo + 8})`];
    const pal = [
      stockPal, ['#edf2f9', '#8a94a6'], ['#dae1eb', '#757e8f'],
      ['#f5c852', '#946c12'], ['#ffffff', '#94aec9'], ['#2a303d', '#12151c']
    ][style] || stockPal;

    const rimG = x.createLinearGradient(cx - rr, cy - rr, cx + rr, cy + rr);
    rimG.addColorStop(0, pal[0]); rimG.addColorStop(1, pal[1]);
    x.strokeStyle = rimG; x.lineWidth = Math.max(2, rr * .135);
    x.beginPath(); x.arc(cx, cy, rr * .83, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1;
    x.beginPath(); x.arc(cx, cy, rr * .75, 0, 7); x.stroke();

    x.strokeStyle = rimG; x.lineCap = 'round';
    if (style === 0) {
      x.lineWidth = Math.max(1.8, rr * .115);
      for (let k = 0; k < 7; k++) {
        const a = k * Math.PI * 2 / 7;
        x.beginPath();
        x.moveTo(cx + Math.cos(a) * rr * .22, cy + Math.sin(a) * rr * .22);
        x.lineTo(cx + Math.cos(a) * rr * .79, cy + Math.sin(a) * rr * .79);
        x.stroke();
      }
    } else if (style === 1 || style === 3) {
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 2 / 5;
        x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = Math.max(3.4, rr * .22);
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .2, cy + Math.sin(a) * rr * .2);
        x.lineTo(cx + Math.cos(a) * rr * .78, cy + Math.sin(a) * rr * .78); x.stroke();
        x.strokeStyle = rimG; x.lineWidth = Math.max(2.2, rr * .16);
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .2, cy + Math.sin(a) * rr * .2);
        x.lineTo(cx + Math.cos(a) * rr * .78, cy + Math.sin(a) * rr * .78); x.stroke();
      }
    } else if (style === 2) {
      x.lineWidth = Math.max(1.3, rr * .085);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        x.beginPath();
        x.moveTo(cx + Math.cos(a) * rr * .24, cy + Math.sin(a) * rr * .24);
        x.lineTo(cx + Math.cos(a - .19) * rr * .78, cy + Math.sin(a - .19) * rr * .78);
        x.moveTo(cx + Math.cos(a) * rr * .24, cy + Math.sin(a) * rr * .24);
        x.lineTo(cx + Math.cos(a + .19) * rr * .78, cy + Math.sin(a + .19) * rr * .78);
        x.stroke();
      }
    } else if (style === 4) {
      x.lineWidth = Math.max(1.7, rr * .1);
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3;
        x.beginPath();
        x.moveTo(cx + Math.cos(a - .09) * rr * .24, cy + Math.sin(a - .09) * rr * .24);
        x.lineTo(cx + Math.cos(a - .06) * rr * .78, cy + Math.sin(a - .06) * rr * .78);
        x.moveTo(cx + Math.cos(a + .09) * rr * .24, cy + Math.sin(a + .09) * rr * .24);
        x.lineTo(cx + Math.cos(a + .06) * rr * .78, cy + Math.sin(a + .06) * rr * .78);
        x.stroke();
      }
    } else {
      const ag = x.createRadialGradient(cx, cy, rr * .12, cx, cy, rr * .78);
      ag.addColorStop(0, '#2c3340'); ag.addColorStop(1, '#12161e');
      x.fillStyle = ag; x.beginPath(); x.arc(cx, cy, rr * .76, 0, 7); x.fill();
      x.strokeStyle = '#6f798c'; x.lineWidth = Math.max(1.2, rr * .065);
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .42, cy + Math.sin(a) * rr * .42);
        x.lineTo(cx + Math.cos(a + .22) * rr * .72, cy + Math.sin(a + .22) * rr * .72); x.stroke();
      }
      x.strokeStyle = '#d99a38'; x.lineWidth = 1.3;
      x.beginPath(); x.arc(cx, cy, rr * .36, 0, 7); x.stroke();
    }

    x.fillStyle = '#181d26'; x.beginPath(); x.arc(cx, cy, rr * .25, 0, 7); x.fill();
    x.fillStyle = '#e2e8f0';
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5;
      x.beginPath(); x.arc(cx + Math.cos(a) * rr * .145, cy + Math.sin(a) * rr * .145, Math.max(1, rr * .04), 0, 7); x.fill();
    }
    x.fillStyle = style === 0 ? '#9aa4b4' : '#d99a38';
    x.beginPath(); x.arc(cx, cy, rr * .072, 0, 7); x.fill();
    return c;
  }

  // ===== ДЕТАЛИЗИРОВАННЫЙ ЭКСТЕРЬЕР =====
  function drawHDExterior(x, M, ext, carType) {
    const { minX, maxX, minY, bw, bh, wx1, wx2, wr, roofL, roofR, rearTopY, noseY, sillY, frontBotY, rearBotY, topY } = M;
    const isHatchOrSuv = carType === 'h' || carType === 'u';

    if (ext.kit > 0) {
      const fh = Math.max(3, bh * .04), sy = sillY - 1, fy = frontBotY - 1, ry = rearBotY - 1;
      const carb = x.createLinearGradient(0, sy - 2, 0, sy + fh + 2);
      carb.addColorStop(0, '#363e4f'); carb.addColorStop(.5, '#191e27'); carb.addColorStop(1, '#0b0e13');

      const fStart = wx2 + wr * 1.04, fExt = ext.kit >= 2 ? bw * .032 : bw * .015;
      if (maxX + fExt > fStart + 4) {
        x.fillStyle = carb; x.beginPath();
        x.moveTo(fStart, fy); x.lineTo(maxX + fExt, fy + (ext.kit >= 2 ? 1 : 0));
        x.lineTo(maxX + fExt - 2, fy + fh); x.lineTo(fStart + 1, fy + fh); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(fStart + 1, fy, maxX + fExt - fStart - 2, 1);
      }
      const sX1 = wx1 + wr * 1.08, sX2 = wx2 - wr * 1.08;
      if (sX2 > sX1 + 10) {
        x.fillStyle = carb; x.beginPath();
        x.moveTo(sX1, sy); x.lineTo(sX2, sy); x.lineTo(sX2 - 2, sy + fh); x.lineTo(sX1 + 2, sy + fh); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(sX1 + 2, sy, sX2 - sX1 - 4, 1);
      }
      const rEnd = wx1 - wr * 1.06;
      if (rEnd > minX + 4) {
        x.fillStyle = carb; x.beginPath();
        x.moveTo(minX - bw * .01, ry - 1); x.lineTo(rEnd, ry); x.lineTo(rEnd - 1, ry + fh); x.lineTo(minX, ry + fh - 1); x.closePath(); x.fill();
        if (ext.kit >= 2) { x.fillStyle = '#090b0f'; for (let k = 0; k < 3; k++) x.fillRect(minX + bw * (.006 + k * .019), ry, 2.2, fh); }
      }
      if (ext.kit >= 2) {
        x.strokeStyle = '#d4dce8'; x.lineWidth = 1.3;
        x.beginPath(); x.moveTo(maxX + fExt * .5, fy + 1); x.lineTo(maxX - bw * .018, fy - bh * .07); x.stroke();
        x.fillStyle = '#181d26'; x.beginPath();
        x.moveTo(maxX - bw * .048, fy - bh * .085); x.lineTo(maxX + bw * .006, fy - bh * .042);
        x.lineTo(maxX + bw * .004, fy - bh * .028); x.lineTo(maxX - bw * .05, fy - bh * .068); x.closePath(); x.fill();
        if (sX2 > sX1 + 14) {
          x.fillStyle = '#1a202b'; x.beginPath();
          x.moveTo(sX1, sy + fh); x.lineTo(sX1 + bw * .04, sy + fh); x.lineTo(sX1 + bw * .01, sy - bh * .05); x.closePath(); x.fill();
        }
      }
      if (ext.kit === 3) {
        x.fillStyle = '#9e2834';
        if (maxX + fExt > fStart + 4) x.fillRect(fStart + 1, fy + fh - 1.5, maxX + fExt - fStart - 3, 1.5);
        if (sX2 > sX1 + 10) x.fillRect(sX1 + 2, sy + fh - 1.5, sX2 - sX1 - 4, 1.5);
        x.fillStyle = '#d99a38'; x.fillRect(maxX + 1, fy - bh * .048, bw * .024, 3);
      }
    }

    if (ext.sp > 0) {
      const anchorX = isHatchOrSuv ? roofL + bw * .02 : minX + bw * .045;
      const anchorY = isHatchOrSuv ? (topY[Math.round(anchorX)] || minY + 6) : rearTopY;
      const wingGrad = (yTop, yBot) => {
        const g1 = x.createLinearGradient(0, yTop, 0, yBot);
        g1.addColorStop(0, '#4c566a'); g1.addColorStop(.55, '#1d222d'); g1.addColorStop(1, '#0c0f14');
        return g1;
      };
      if (ext.sp === 1) {
        x.fillStyle = wingGrad(anchorY - 7, anchorY + 2);
        x.beginPath(); x.moveTo(anchorX - bw * .036, anchorY - bh * .046);
        x.quadraticCurveTo(anchorX + bw * .02, anchorY - bh * .02, anchorX + bw * .072, anchorY + 1);
        x.lineTo(anchorX + bw * .068, anchorY + 4); x.lineTo(anchorX - bw * .026, anchorY + 1); x.closePath(); x.fill();
      } else if (ext.sp === 2) {
        x.fillStyle = '#171b24';
        x.beginPath(); x.moveTo(anchorX + bw * .01, anchorY + 2); x.lineTo(anchorX - bw * .005, anchorY - bh * .105);
        x.lineTo(anchorX + bw * .02, anchorY - bh * .095); x.lineTo(anchorX + bw * .03, anchorY + 2); x.closePath(); x.fill();
        x.fillStyle = wingGrad(anchorY - bh * .135, anchorY - bh * .075);
        x.beginPath(); x.moveTo(anchorX - bw * .046, anchorY - bh * .13); x.lineTo(anchorX + bw * .08, anchorY - bh * .095);
        x.lineTo(anchorX + bw * .074, anchorY - bh * .07); x.lineTo(anchorX - bw * .052, anchorY - bh * .095); x.closePath(); x.fill();
      } else if (ext.sp === 3) {
        x.strokeStyle = '#9aa4b6'; x.lineWidth = Math.max(2, bw * .01);
        x.beginPath(); x.moveTo(anchorX + bw * .022, anchorY + 2); x.lineTo(anchorX + bw * .002, anchorY - bh * .2); x.stroke();
        x.fillStyle = wingGrad(anchorY - bh * .235, anchorY - bh * .165);
        x.beginPath(); x.moveTo(anchorX - bw * .06, anchorY - bh * .23); x.lineTo(anchorX + bw * .085, anchorY - bh * .18);
        x.lineTo(anchorX + bw * .08, anchorY - bh * .158); x.lineTo(anchorX - bw * .066, anchorY - bh * .19); x.closePath(); x.fill();
        x.fillStyle = '#141821'; x.strokeStyle = '#9e2834'; x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(anchorX - bw * .07, anchorY - bh * .25); x.lineTo(anchorX - bw * .018, anchorY - bh * .232);
        x.lineTo(anchorX - bw * .028, anchorY - bh * .142); x.lineTo(anchorX - bw * .075, anchorY - bh * .162); x.closePath(); x.fill(); x.stroke();
      } else if (ext.sp === 4) {
        x.fillStyle = wingGrad(anchorY - bh * .075, anchorY);
        x.beginPath(); x.moveTo(anchorX - bw * .088, anchorY - bh * .062); x.lineTo(anchorX + bw * .058, anchorY - bh * .005);
        x.lineTo(anchorX + bw * .054, anchorY + bh * .02); x.lineTo(anchorX - bw * .092, anchorY - bh * .028); x.closePath(); x.fill();
        x.strokeStyle = '#bfc8d8'; x.lineWidth = 1.3;
        x.beginPath(); x.moveTo(anchorX - bw * .062, anchorY - bh * .034); x.lineTo(minX + bw * .015, anchorY + bh * .085); x.stroke();
        const px = minX - bw * .046, py = rearBotY - bh * .185;
        x.fillStyle = '#1b202b'; x.fillRect(px, py, bw * .05, bh * .095);
        x.strokeStyle = '#d99a38'; x.lineWidth = 1.3; x.strokeRect(px, py, bw * .05, bh * .095);
      }
    }

    if (ext.hood === 2) {
      const hx0 = Math.round(roofR + bw * .09), hx1 = Math.round(maxX - bw * .08);
      if (hx1 > hx0 + 14) {
        for (let k = 0; k < 3; k++) {
          const vx = Math.round(hx0 + (hx1 - hx0) * (.2 + k * .25));
          const vy = (topY[vx] > 0 ? topY[vx] : minY + bh * .42) + 4;
          x.fillStyle = '#0c0f14';
          x.beginPath(); x.moveTo(vx, vy); x.lineTo(vx + bw * .03, vy + 2); x.lineTo(vx + bw * .022, vy + 5); x.lineTo(vx - bw * .008, vy + 3); x.closePath(); x.fill();
          x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(vx, vy, bw * .024, 1);
        }
      }
    } else if (ext.hood === 3) {
      if (carType === 'u') {
        const yR = minY - 3;
        x.strokeStyle = '#252c38'; x.lineWidth = 2;
        x.strokeRect(roofL + 4, yR - 4, Math.max(20, roofR - roofL - 8), 5);
        x.fillStyle = '#fff3c4'; x.fillRect(roofR - 4, yR - 5, 5, 4);
      } else if (carType === 's') {
        const sx = (roofL + roofR) * .5, sy = topY[Math.round(sx)] || minY;
        const sg = x.createLinearGradient(0, sy - 10, 0, sy); sg.addColorStop(0, '#3e4657'); sg.addColorStop(1, '#12161f');
        x.fillStyle = sg; x.beginPath();
        x.moveTo(sx - bw * .06, sy + 1); x.quadraticCurveTo(sx, sy - bh * .1, sx + bw * .05, sy - bh * .062);
        x.lineTo(sx + bw * .05, sy + 1); x.closePath(); x.fill();
        x.fillStyle = '#090b0f'; x.fillRect(sx + bw * .035, sy - bh * .055, bw * .018, bh * .042);
      } else {
        const hx = Math.round(roofR + (maxX - roofR) * .36);
        const hy = (topY[hx] > 0 ? topY[hx] : minY + bh * .4) + 2;
        const hw = bw * .082, hh = bh * .1;
        const bg = x.createLinearGradient(hx, hy - hh, hx, hy);
        bg.addColorStop(0, '#ffffff'); bg.addColorStop(.45, '#99a3b5'); bg.addColorStop(1, '#2a303d');
        x.fillStyle = bg; rrect(x, hx, hy - hh, hw, hh, 3); x.fill();
        x.strokeStyle = '#11151d'; x.lineWidth = 1.3; x.stroke();
        x.fillStyle = '#9e2834'; x.beginPath(); x.ellipse(hx + hw * .88, hy - hh * .5, hw * .14, hh * .32, 0, 0, 7); x.fill();
      }
    }

    if (ext.exh > 0) {
      const ex = minX - bw * .03, ey = rearBotY - bh * .085, ew = bw * .046, eh = ext.exh === 2 ? bh * .076 : bh * .046;
      const eg = x.createLinearGradient(ex, ey, ex + ew, ey);
      if (ext.exh === 1) { eg.addColorStop(0, '#4692cc'); eg.addColorStop(.45, '#8b5fd9'); eg.addColorStop(1, '#cfd6e0'); }
      else if (ext.exh === 3) { eg.addColorStop(0, '#d99a38'); eg.addColorStop(1, '#586273'); }
      else { eg.addColorStop(0, '#f4f7fc'); eg.addColorStop(.55, '#8b95a6'); eg.addColorStop(1, '#323a48'); }
      x.fillStyle = eg; x.fillRect(ex, ey, ew, eh);
      x.strokeStyle = '#0b0e13'; x.lineWidth = 1; x.strokeRect(ex, ey, ew, eh);
      if (ext.exh === 2) { x.fillStyle = '#0b0e13'; x.fillRect(ex, ey + eh * .44, ew, eh * .15); }
    }

    if (ext.hl > 0) {
      const hc = ['', '#9be2ff', '#ffe055', '#d93848'][ext.hl];
      const fx = maxX - bw * .03, fy = noseY, fr = bw * .04;
      const hg = x.createRadialGradient(fx, fy, 1, fx, fy, fr);
      hg.addColorStop(0, hc); hg.addColorStop(.55, hc); hg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = hg; x.beginPath(); x.arc(fx, fy, fr, 0, 7); x.fill();
    }
  }

  // ===== СБОРКА HD-СПРАЙТА МАШИНЫ =====
  function sprite(i, ci, extObj, isPlayer) {
    const im = rawImg(i); if (!im.ok) return null;
    const lv = isPlayer ? (S.liv[i] || {}) : {};
    const ext = extObj || { rim: 0, sp: 0, tint: 0, hl: 0, kit: 0, exh: 0, hood: 0, low: 0, neo: 0 };
    const k = i + '_' + ci + '_' + (isPlayer ? JSON.stringify(lv) : '') + '_' + JSON.stringify(ext);
    if (SPR[k]) return SPR[k];
    if (Object.keys(SPR).length > 55) for (const q in SPR) delete SPR[q];

    const cw = 480, ch = Math.max(40, Math.round(cw * im.naturalHeight / im.naturalWidth));
    const pad = Math.round(cw * .1);
    const cn = document.createElement('canvas'); cn.width = cw + pad * 2; cn.height = ch + pad * 2;
    const x = cn.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(im, pad, pad, cw, ch);

    const M = analyzeSprite(cn, i);
    const imgD = x.getImageData(0, 0, cn.width, cn.height), a = imgD.data;
    const c = COL[ci], th = c[0] / 360, ts = c[1] / 100, tl = c[2] / 100, neu = c[1] < 12;
    const cw2 = cn.width, ch2 = cn.height, origLum = new Float32Array(cw2 * ch2);

    for (let y = 0; y < ch2; y++) for (let px = 0; px < cw2; px++) {
      const idx = y * cw2 + px, p4 = idx * 4; if (a[p4 + 3] < 16) continue;
      const r = a[p4] / 255, g2 = a[p4 + 1] / 255, b = a[p4 + 2] / 255;
      const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) * .5, dd = mx - mn;
      origLum[idx] = l;

      if (dd >= .1) {
        const s = dd / (1 - Math.abs(2 * l - 1));
        let h;
        if (mx === r) h = ((g2 - b) / dd + 6) % 6;
        else if (mx === g2) h = (b - r) / dd + 2;
        else h = (r - g2) / dd + 4;
        h /= 6;
        if ((h < .055 || h > .945) && s > .34 && l > .07 && l < .85) {
          let l2, s2;
          if (neu) { s2 = 0; l2 = tl > .5 ? 1 - (1 - l) * ((1 - tl) / .55) : l * (tl / .45); }
          else { s2 = Math.min(1, s * ts / .7); l2 = Math.max(.04, Math.min(.95, l + (tl - .45) * .88)); }
          const q = l2 < .5 ? l2 * (1 + s2) : l2 + s2 - l2 * s2, pp = 2 * l2 - q;
          const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < .5 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; };
          a[p4] = f(th + 1 / 3) * 255; a[p4 + 1] = f(th) * 255; a[p4 + 2] = f(th - 1 / 3) * 255;
        }
      }
      const ty = M.topY[px];
      if (ext.tint > 0 && ty > 0 && px > M.roofL - M.bw * .08 && px < M.roofR + M.bw * .1 && y > ty + M.bh * .05 && y < M.minY + M.bh * .47 && dd < .18 && l > .1 && l < .75) {
        if (ext.tint === 1) { a[p4] *= .58; a[p4 + 1] *= .62; a[p4 + 2] *= .7; }
        else if (ext.tint === 2) { a[p4] *= .18; a[p4 + 1] *= .2; a[p4 + 2] *= .26; }
        else { a[p4] = a[p4] * .3 + 42; a[p4 + 1] = a[p4 + 1] * .26 + 18; a[p4 + 2] = Math.min(255, a[p4 + 2] * .48 + 98); }
      }
      if (ext.hood === 1 && ty > 0 && px >= M.roofL && px <= M.roofR && y >= ty && y <= ty + M.bh * .075) {
        const wv = (((px >> 1) + (y >> 1)) & 1) ? 38 : 20;
        a[p4] = wv + l * 36; a[p4 + 1] = wv + l * 38; a[p4 + 2] = wv + l * 44;
      }
    }

    if (lv.vn || lv.dec || lv.txt || lv.n) {
      const vcn = document.createElement('canvas'); vcn.width = cw2; vcn.height = ch2;
      drawVinylPattern(vcn.getContext('2d'), M, lv);
      const vd = vcn.getContext('2d').getImageData(0, 0, cw2, ch2).data, wr2 = (M.wr * 1.15) ** 2;
      for (let y = 0; y < ch2; y++) for (let px = 0; px < cw2; px++) {
        const idx = y * cw2 + px, p4 = idx * 4;
        if (vd[p4 + 3] < 40 || a[p4 + 3] < 160) continue;
        if ((px - M.wx1) ** 2 + (y - M.wy) ** 2 < wr2 || (px - M.wx2) ** 2 + (y - M.wy) ** 2 < wr2) continue;
        if (y < M.minY + M.bh * .46 && origLum[idx] < .32) continue;
        const sh = Math.min(1.25, .45 + origLum[idx] * 1.3), al = (vd[p4 + 3] / 255) * .9;
        a[p4] = a[p4] * (1 - al) + Math.min(255, vd[p4] * sh) * al;
        a[p4 + 1] = a[p4 + 1] * (1 - al) + Math.min(255, vd[p4 + 1] * sh) * al;
        a[p4 + 2] = a[p4 + 2] * (1 - al) + Math.min(255, vd[p4 + 2] * sh) * al;
      }
    }
    x.putImageData(imgD, 0, 0);

    const hubR = Math.max(9, Math.round(M.wr * .72));
    const rimCanvas = buildRimCanvas(hubR, ext.rim || 0, M.stockTone);
    const wSz = rimCanvas.width;

    [M.wx1, M.wx2].forEach(wx => {
      const hg = x.createRadialGradient(wx, M.wy, hubR * .45, wx, M.wy, hubR * 1.04);
      hg.addColorStop(0, '#090b10'); hg.addColorStop(.86, '#0d1016'); hg.addColorStop(1, 'rgba(13,16,22,0)');
      x.fillStyle = hg; x.beginPath(); x.arc(wx, M.wy, hubR * 1.04, 0, 7); x.fill();
    });

    drawHDExterior(x, M, ext, CARS[i].t);
    SPR[k] = { body: cn, rim: rimCanvas, M, wSz, pad, cw, ch };
    return SPR[k];
  }

  function drawCars() {
    CQ.forEach(c => {
      const sp = sprite(c.i, c.col, c.ext, c.isPlayer);
      const baseX = c.r - c.w, w = c.w, gy = c.gy;
      if (!sp) { m.fillStyle = 'rgba(255,255,255,.08)'; m.fillRect(baseX, gy - w * .24, w, w * .24); return; }

      const sc = w / sp.cw, fullW = sp.body.width * sc, fullH = sp.body.height * sc;
      const ox = baseX - sp.pad * sc, oy = gy - (sp.M.wy + sp.M.wr) * sc;
      const lowDrop = ((c.ext?.low || 0) * .0075 + (c.susLv || 0) * .0012) * w;
      const bouncePx = (c.bounce || 0) * (w / 240);
      const pitch = c.pitch || 0;

      m.save();
      const neoCols = ['', 'rgba(217,154,56,.4)', 'rgba(70,146,204,.4)', 'rgba(158,40,52,.42)', 'rgba(139,95,217,.4)', 'rgba(55,168,102,.4)'];
      if (c.ext?.neo) {
        const ng = m.createRadialGradient(baseX + w * .5, gy + 1, w * .08, baseX + w * .5, gy + 1, w * .52);
        ng.addColorStop(0, neoCols[c.ext.neo]); ng.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = ng; m.beginPath(); m.ellipse(baseX + w * .5, gy + 2, w * .52, Math.max(6, w * .065), 0, 0, 7); m.fill();
      }
      const sh = m.createRadialGradient(baseX + w * .5, gy + 1, w * .12, baseX + w * .5, gy + 1, w * .49);
      sh.addColorStop(0, 'rgba(0,0,0,.78)'); sh.addColorStop(.7, 'rgba(0,0,0,.38)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = sh; m.beginPath(); m.ellipse(baseX + w * .5, gy + 1, w * .49, Math.max(3.5, w * .038), 0, 0, 7); m.fill();

      if (c.refl) {
        m.save(); m.globalAlpha = .16; m.translate(0, gy * 2 + 2); m.scale(1, -1);
        m.imageSmoothingEnabled = true; m.drawImage(sp.body, ox, oy + lowDrop, fullW, fullH); m.restore();
      }
      if (c.hlOn && !c.isDay) {
        const hx = ox + sp.M.maxX * sc, hy = oy + sp.M.noseY * sc + lowDrop + bouncePx;
        const hlCol = ['rgba(255,238,185,.22)', 'rgba(145,225,255,.26)', 'rgba(255,225,75,.25)', 'rgba(220,55,70,.26)'][c.ext?.hl || 0];
        const gr = m.createLinearGradient(hx, hy, hx + w * .68, hy);
        gr.addColorStop(0, hlCol); gr.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = gr; m.beginPath();
        m.moveTo(hx, hy - 3); m.lineTo(hx + w * .68, hy - w * .085); m.lineTo(hx + w * .68, hy + w * .065); m.lineTo(hx, hy + 4);
        m.closePath(); m.fill();
      }
      if (c.chute && c.v > 3) {
        const tx = ox + sp.M.minX * sc, ty = oy + (sp.M.rearBotY - sp.M.bh * .14) * sc, chL = w * .42;
        m.strokeStyle = '#cfd6e0'; m.lineWidth = 1.2;
        m.beginPath(); m.moveTo(tx, ty); m.lineTo(tx - chL, ty - w * .06); m.moveTo(tx, ty); m.lineTo(tx - chL, ty + w * .06); m.stroke();
        m.fillStyle = '#d99a38'; m.beginPath(); m.arc(tx - chL, ty, w * .075, Math.PI * .5, Math.PI * 1.5); m.fill();
        m.strokeStyle = '#111'; m.lineWidth = 1.4; m.stroke();
      }
      if (c.flame) {
        const fx = ox + sp.M.minX * sc - 2, fy = oy + (sp.M.rearBotY - sp.M.bh * .08) * sc, fl = w * (.06 + Math.random() * .09);
        const fg = m.createLinearGradient(fx, fy, fx - fl, fy);
        fg.addColorStop(0, '#fff'); fg.addColorStop(.4, c.nit ? '#5cc8ff' : '#ffaa33'); fg.addColorStop(1, 'rgba(255,80,0,0)');
        m.fillStyle = fg; m.beginPath(); m.moveTo(fx, fy - 3); m.lineTo(fx - fl, fy); m.lineTo(fx, fy + 3); m.closePath(); m.fill();
      }

      const pivX = ox + (sp.M.wx1 + sp.M.wx2) * .5 * sc, pivY = oy + sp.M.wy * sc;
      m.save();
      m.translate(pivX, pivY + lowDrop + bouncePx); m.rotate(pitch); m.translate(-pivX, -pivY);
      m.imageSmoothingEnabled = true; m.imageSmoothingQuality = 'high';
      m.drawImage(sp.body, ox, oy, fullW, fullH);

      if (c.brkOn || c.rev) {
        const tx = ox + sp.M.minX * sc, ty = oy + (sp.M.rearTopY + sp.M.bh * .16) * sc;
        const glow = m.createRadialGradient(tx, ty + 2, 1, tx, ty + 2, w * .055);
        glow.addColorStop(0, c.rev ? 'rgba(255,255,255,.95)' : 'rgba(235,35,45,.95)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = glow; m.beginPath(); m.arc(tx, ty + 2, w * .055, 0, 7); m.fill();
      }

      const wDraw = sp.wSz * sc, spin = c.spin || 0, fastBlur = Math.abs(c.v || 0) > 36;
      const drawW = wx => {
        const cx = ox + wx * sc, cy = oy + sp.M.wy * sc;
        m.save(); m.translate(cx, cy);
        m.rotate(spin); m.imageSmoothingEnabled = true;
        m.drawImage(sp.rim, -wDraw * .5, -wDraw * .5, wDraw, wDraw);
        if (fastBlur) {
          m.strokeStyle = 'rgba(255,255,255,.22)'; m.lineWidth = Math.max(1.2, wDraw * .08);
          m.beginPath(); m.arc(0, 0, wDraw * .32, 0, 7); m.stroke();
        }
        m.restore();
        if ((c.brkLv || 0) > 0) {
          m.save(); m.translate(cx, cy);
          m.fillStyle = c.brkLv >= 4 ? '#d99a38' : '#9e2834';
          rrect(m, -wDraw * .34, -wDraw * .16, wDraw * .14, wDraw * .32, 2); m.fill();
          m.restore();
        }
      };
      drawW(sp.M.wx1); drawW(sp.M.wx2);
      m.restore();
      m.restore();
    });
    CQ.length = 0;
  }

  // ===== ДЕТАЛИЗИРОВАННЫЙ ГАРАЖ-МАСТЕРСКАЯ И ДИНО-БОКС =====
  function buildWorkshopCanvas(w, h, isDyno) {
    const oc = document.createElement('canvas'); oc.width = Math.round(w * 2); oc.height = Math.round(h * 2);
    const x = oc.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0);
    const flY = h * .76;

    const wallG = x.createLinearGradient(0, 0, 0, flY);
    wallG.addColorStop(0, '#0a0d13'); wallG.addColorStop(.55, '#161d29'); wallG.addColorStop(1, '#10151e');
    x.fillStyle = wallG; x.fillRect(0, 0, w, flY);

    x.strokeStyle = 'rgba(255,255,255,.028)'; x.lineWidth = 1;
    for (let r = 0; r < 14; r++) {
      const y = h * .12 + r * (flY - h * .12) / 14;
      x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke();
      const off = (r & 1) ? 14 : 0;
      for (let px = off; px < w; px += 28) { x.beginPath(); x.moveTo(px, y); x.lineTo(px, y + 10); x.stroke(); }
    }
    x.fillStyle = '#0d1017'; x.fillRect(0, 0, w, h * .11);
    x.strokeStyle = '#242c3a'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(0, h * .11); x.lineTo(w, h * .11); x.stroke();
    for (let tx = 0; tx < w; tx += 26) {
      x.beginPath(); x.moveTo(tx, 0); x.lineTo(tx + 13, h * .11); x.lineTo(tx + 26, 0); x.stroke();
    }
    x.fillStyle = '#1a1f29'; x.fillRect(0, flY - 7, w, 7);
    x.fillStyle = 'rgba(217,154,56,.35)';
    for (let sx = 0; sx < w; sx += 18) x.fillRect(sx, flY - 5, 9, 3);

    if (!isDyno) {
      const gx = w * .21, gw = w * .58, gy = h * .15, gh = flY - gy;
      x.fillStyle = '#0c1017'; x.fillRect(gx, gy, gw, gh);
      x.strokeStyle = '#2a3344'; x.lineWidth = 2; x.strokeRect(gx, gy, gw, gh);
      for (let sy = gy + 12; sy < flY - 4; sy += 13) {
        x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(gx + 3, sy, gw - 6, 2);
        x.fillStyle = 'rgba(0,0,0,.38)'; x.fillRect(gx + 3, sy + 2, gw - 6, 2);
      }
      for (let k = 0; k < 4; k++) {
        const wx = gx + 10 + k * ((gw - 20) / 4), ww = (gw - 20) / 4 - 6;
        const wg = x.createLinearGradient(0, gy + 8, 0, gy + 8 + h * .09);
        wg.addColorStop(0, '#1e3554'); wg.addColorStop(1, '#543c44');
        x.fillStyle = wg; x.fillRect(wx, gy + 8, ww, h * .09);
        x.fillStyle = '#0d1422'; x.fillRect(wx + 4, gy + 13, ww * .35, h * .06);
        x.fillStyle = 'rgba(255,220,130,.55)'; x.fillRect(wx + 7, gy + 16, 2, 2); x.fillRect(wx + 12, gy + 20, 2, 2);
        x.strokeStyle = '#2d3748'; x.lineWidth = 1.2; x.strokeRect(wx, gy + 8, ww, h * .09);
      }
      x.fillStyle = '#d99a38'; x.font = `700 ${Math.max(8, Math.round(w * .022))}px "JetBrains Mono",monospace`;
      x.textAlign = 'center'; x.fillText('NIGHT TUNING GARAGE', w * .5, gy - 4);

      [w * .175, w * .802].forEach(px => {
        const lg = x.createLinearGradient(px, 0, px + w * .024, 0);
        lg.addColorStop(0, '#30394a'); lg.addColorStop(.5, '#1d2430'); lg.addColorStop(1, '#0e1218');
        x.fillStyle = lg; x.fillRect(px, h * .11, w * .024, flY - h * .11 + 3);
        x.fillStyle = '#d99a38'; x.fillRect(px + 1, h * .34, w * .024 - 2, h * .085);
        x.fillStyle = '#0d1016'; x.fillRect(px - 3, flY - 2, w * .024 + 6, 5);
      });

      x.fillStyle = '#171d28'; x.fillRect(w * .02, h * .24, w * .135, h * .2);
      x.strokeStyle = '#2e384b'; x.lineWidth = 1; x.strokeRect(w * .02, h * .24, w * .135, h * .2);
      x.strokeStyle = '#9aa6ba'; x.lineWidth = 1.6;
      for (let k = 0; k < 5; k++) {
        const tx = w * (.035 + k * .024);
        x.beginPath(); x.moveTo(tx, h * .27); x.lineTo(tx, h * (.35 + (k % 2) * .04)); x.stroke();
        x.beginPath(); x.arc(tx, h * .265, 2.2, 0, 7); x.stroke();
      }
      const cg = x.createLinearGradient(w * .02, 0, w * .14, 0);
      cg.addColorStop(0, '#7d1e25'); cg.addColorStop(1, '#4f1217');
      x.fillStyle = cg; x.fillRect(w * .02, h * .48, w * .125, flY - h * .48);
      x.fillStyle = '#1c212b'; x.fillRect(w * .018, h * .468, w * .13, 4);
      for (let k = 0; k < 5; k++) {
        const dy2 = h * (.5 + k * .05);
        x.strokeStyle = '#330a0d'; x.strokeRect(w * .026, dy2, w * .112, h * .042);
        x.fillStyle = '#d4dce8'; x.fillRect(w * .052, dy2 + 2, w * .06, 2);
      }

      x.fillStyle = '#1d2431'; x.fillRect(w * .855, h * .34, w * .125, flY - h * .34);
      x.strokeStyle = '#344054'; x.strokeRect(w * .855, h * .34, w * .125, flY - h * .34);
      for (let k = 0; k < 3; k++) {
        const ty = h * (.41 + k * .09);
        x.fillStyle = '#0e1117'; x.beginPath(); x.ellipse(w * .918, ty, w * .048, h * .034, 0, 0, 7); x.fill();
        x.strokeStyle = '#505b70'; x.lineWidth = 1.3; x.beginPath(); x.ellipse(w * .918, ty, w * .028, h * .018, 0, 0, 7); x.stroke();
      }
      [w * .865, w * .892].forEach((bx, idx) => {
        x.fillStyle = idx ? '#2466a8' : '#1b7a52';
        rrect(x, bx, h * .61, w * .02, flY - h * .61, 4); x.fill();
        x.fillStyle = '#cfd6e0'; x.fillRect(bx + 2, h * .595, w * .012, 4);
      });
    } else {
      for (let py = h * .14; py < flY - 12; py += 16) for (let px = w * .04; px < w * .96; px += 22) {
        x.fillStyle = ((px + py) & 1) ? '#151b26' : '#1a2230';
        x.fillRect(px, py, 18, 13);
      }
      x.strokeStyle = '#2d3544'; x.lineWidth = 7;
      x.beginPath(); x.moveTo(0, h * .3); x.quadraticCurveTo(w * .08, h * .76, w * .16, h * .73); x.stroke();
      x.strokeStyle = '#4b5669'; x.lineWidth = 1.5; x.setLineDash([4, 4]);
      x.beginPath(); x.moveTo(0, h * .3); x.quadraticCurveTo(w * .08, h * .76, w * .16, h * .73); x.stroke();
      x.setLineDash([]);
      x.fillStyle = '#222938'; x.fillRect(w * .84, h * .46, w * .12, flY - h * .46);
      x.strokeStyle = '#d99a38'; x.lineWidth = 1.5; x.strokeRect(w * .84, h * .46, w * .12, flY - h * .46);
    }

    [w * .3, w * .5, w * .7].forEach(lx => {
      const cone = x.createRadialGradient(lx, h * .09, 4, lx, h * .52, w * .34);
      cone.addColorStop(0, isDyno ? 'rgba(180,225,255,.16)' : 'rgba(255,244,220,.18)');
      cone.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = cone; x.fillRect(0, h * .08, w, h * .8);
      x.fillStyle = '#202736'; x.fillRect(lx - w * .065, h * .075, w * .13, 5);
      x.fillStyle = isDyno ? '#dcf2ff' : '#fff8e8'; x.fillRect(lx - w * .055, h * .092, w * .11, 2.5);
    });

    const fl = x.createLinearGradient(0, flY, 0, h);
    fl.addColorStop(0, '#181e28'); fl.addColorStop(.45, '#11151d'); fl.addColorStop(1, '#090b10');
    x.fillStyle = fl; x.fillRect(0, flY, w, h - flY);
    x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(0, flY); x.lineTo(w, flY); x.moveTo(0, flY + (h - flY) * .48); x.lineTo(w, flY + (h - flY) * .48); x.stroke();
    for (let k = -3; k <= 3; k++) {
      x.beginPath(); x.moveTo(w * .5 + k * w * .13, flY); x.lineTo(w * .5 + k * w * .22, h); x.stroke();
    }
    x.strokeStyle = 'rgba(217,154,56,.36)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(w * .1, h * .97); x.lineTo(w * .2, flY + 4); x.moveTo(w * .9, h * .97); x.lineTo(w * .8, flY + 4); x.stroke();
    return oc;
  }

  function drawGarageOrDyno(w, h, isDyno) {
    const key = Math.round(w) + '_' + Math.round(h) + '_' + (isDyno ? 1 : 0);
    if (bgKey !== key || !bgCache) { bgCache = buildWorkshopCanvas(w, h, isDyno); bgKey = key; }
    m.drawImage(bgCache, 0, 0, w, h);

    if (isDyno) {
      const dy = RT.dy, ry = h * .815;
      m.fillStyle = '#080a0f'; m.fillRect(w * .19, ry - 4, w * .62, 14);
      m.strokeStyle = '#333d4f'; m.strokeRect(w * .19, ry - 4, w * .62, 14);
      [w * .33, w * .67].forEach(rx => {
        const rg = m.createLinearGradient(0, ry - 2, 0, ry + 8);
        rg.addColorStop(0, '#9aa6ba'); rg.addColorStop(.5, '#495366'); rg.addColorStop(1, '#1c212b');
        m.fillStyle = rg; m.fillRect(rx - w * .065, ry - 2, w * .13, 10);
        m.fillStyle = 'rgba(255,255,255,.3)';
        const off = ((dy.spin * 9) % 10 + 10) % 10;
        for (let k = -3; k <= 3; k++) m.fillRect(rx + k * 9 + (off - 5) * .6, ry - 1, 2.5, 8);
      });
      m.strokeStyle = '#d99a38'; m.lineWidth = 2;
      m.beginPath(); m.moveTo(w * .15, h * .84); m.lineTo(w * .26, h * .74); m.moveTo(w * .85, h * .84); m.lineTo(w * .74, h * .74); m.stroke();
      const fx = w * .9, fy = h * .61, fr = h * .095;
      m.fillStyle = '#0b0e14'; m.beginPath(); m.arc(fx, fy, fr, 0, 7); m.fill();
      m.strokeStyle = '#4692cc'; m.lineWidth = 2.2;
      for (let k = 0; k < 5; k++) {
        const a = RT.T * (dy.run ? 28 : 4) + k * Math.PI * 2 / 5;
        m.beginPath(); m.moveTo(fx, fy); m.lineTo(fx + Math.cos(a) * fr * .9, fy + Math.sin(a) * fr * .9); m.stroke();
      }
      if (dy.run) {
        m.strokeStyle = 'rgba(130,210,255,.28)'; m.lineWidth = 1.2;
        for (let k = 0; k < 5; k++) {
          const ly = fy - fr * .6 + k * fr * .3, lx = w * .83 - ((RT.T * 190 + k * 25) % (w * .16));
          m.beginPath(); m.moveTo(lx, ly); m.lineTo(lx - 18, ly); m.stroke();
        }
      }
      m.fillStyle = '#0a0e16'; m.fillRect(w * .04, h * .2, w * .2, h * .22);
      m.strokeStyle = '#3a465c'; m.lineWidth = 1.5; m.strokeRect(w * .04, h * .2, w * .2, h * .22);
      m.fillStyle = '#37a866'; m.font = `700 ${Math.max(8, Math.round(w * .018))}px "JetBrains Mono",monospace`;
      m.textAlign = 'left'; m.fillText('DYNOJET PRO', w * .052, h * .265);
      m.fillStyle = '#d99a38'; m.fillText(`RPM  ${Math.round(dy.rpm)}`, w * .052, h * .33);
      m.fillStyle = '#4692cc'; m.fillText(`BST  +${dy.boost.toFixed(2)}b`, w * .052, h * .39);
    }
  }

  // ===== 7 БИОМОВ ТРАСС, 4 ВРЕМЕНИ СУТОК И ЗЕРНИСТЫЙ АСФАЛЬТ =====
  const SKY_TOD = {
    1: ['#2e6eb8', '#68a9e3', '#cbe5fa'],
    2: ['#1c1836', '#9e4742', '#f0a657'],
    3: ['#192440', '#5a6085', '#f0b695'],
    4: ['#080b12', '#121d30', '#243045']
  };

  function drawPalm(x, yb, hScale, col) {
    m.strokeStyle = col; m.lineWidth = 3;
    m.beginPath(); m.moveTo(x, yb); m.quadraticCurveTo(x + 4, yb - hScale * .5, x + 2, yb - hScale); m.stroke();
    m.fillStyle = col;
    for (let k = -2; k <= 2; k++) {
      const a = -Math.PI / 2 + k * .58;
      m.beginPath(); m.ellipse(x + 2 + Math.cos(a) * 11, yb - hScale + Math.sin(a) * 7, 11, 2.5, a, 0, 7); m.fill();
    }
  }

  function drawRaceBG(w, h, camM, dk, tod, wet, meV) {
    const D = DIST[dk], biome = D.biome, isNight = tod === 4, isDay = tod === 1;
    const roadTop = h * .60, roadBot = h * .905;
    const skyPal = SKY_TOD[tod] || SKY_TOD[4];

    const skyG = m.createLinearGradient(0, 0, 0, roadTop);
    skyG.addColorStop(0, skyPal[0]); skyG.addColorStop(.58, skyPal[1]); skyG.addColorStop(1, skyPal[2]);
    m.fillStyle = skyG; m.fillRect(0, 0, w, roadTop);

    if (isNight) {
      m.fillStyle = 'rgba(255,255,255,.68)';
      for (let k = 0; k < 36; k++) if (hs(k + RT.T * .4) > .3) m.fillRect(hs(k) * w, hs(k + 9) * h * .34, 1.5, 1.5);
    } else {
      m.fillStyle = isDay ? 'rgba(255,255,255,.32)' : 'rgba(255,220,185,.24)';
      for (let k = 0; k < 7; k++) {
        const cx = (((hs(k * 7) * w - camM * .8) % (w + 140)) + (w + 140)) % (w + 140) - 70;
        const cy = h * (.12 + hs(k * 11) * .22), cw2 = 34 + hs(k * 5) * 38;
        m.beginPath(); m.ellipse(cx, cy, cw2, 7 + (k % 3) * 3, 0, 0, 7); m.fill();
      }
    }

    const sx = w * (isDay ? .78 : .74), sy = h * (tod === 2 ? .42 : (tod === 3 ? .45 : .19));
    const sr = h * (tod === 2 ? .12 : .075);
    const sg = m.createRadialGradient(sx, sy, sr * .2, sx, sy, sr * 3);
    sg.addColorStop(0, isNight ? 'rgba(255,235,190,.3)' : (isDay ? 'rgba(255,252,220,.45)' : 'rgba(255,170,85,.5)'));
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = sg; m.beginPath(); m.arc(sx, sy, sr * 3, 0, 7); m.fill();
    m.fillStyle = isNight ? '#ffebc2' : (isDay ? '#fffbe6' : '#ffd285');
    m.beginPath(); m.arc(sx, sy, sr, 0, 7); m.fill();

    const sil1 = isDay ? '#4c6582' : (tod === 2 ? '#3b2438' : (tod === 3 ? '#2c3554' : '#101826'));
    const sil2 = isDay ? '#2e4157' : (tod === 2 ? '#211524' : (tod === 3 ? '#1a2236' : '#0a0f18'));

    if (biome === 'mountain') {
      const drawPeaks = (sp, base, amp, col, snow) => {
        const step = w * .22, off = camM * sp, i0 = Math.floor(off / step) - 1;
        m.fillStyle = col; m.beginPath(); m.moveTo(-20, base);
        for (let i = i0; i <= i0 + w / step + 3; i++) {
          const px = i * step - off, ph = (amp * (.55 + hs(i * 4.3) * .65)) * h;
          m.lineTo(px, base - ph); m.lineTo(px + step * .5, base - ph * .3);
        }
        m.lineTo(w + 40, base); m.closePath(); m.fill();
        if (snow) {
          m.fillStyle = isDay ? 'rgba(240,248,255,.7)' : 'rgba(235,215,220,.45)';
          for (let i = i0; i <= i0 + w / step + 3; i++) {
            const px = i * step - off, ph = (amp * (.55 + hs(i * 4.3) * .65)) * h;
            m.beginPath(); m.moveTo(px, base - ph); m.lineTo(px - step * .14, base - ph * .72); m.lineTo(px + step * .14, base - ph * .72); m.closePath(); m.fill();
          }
        }
      };
      drawPeaks(2.2, roadTop, .42, sil1, true);
      drawPeaks(6, roadTop, .26, sil2, false);
      const pStep = w * .08, pOff = camM * 18, p0 = Math.floor(pOff / pStep) - 1;
      m.fillStyle = isDay ? '#1f4531' : '#10241b';
      for (let i = p0; i < p0 + w / pStep + 3; i++) {
        const px = i * pStep - pOff, ph = 18 + hs(i * 9) * 18;
        m.beginPath(); m.moveTo(px, roadTop); m.lineTo(px + 7, roadTop - ph); m.lineTo(px + 14, roadTop); m.closePath(); m.fill();
      }
    } else if (biome === 'coast') {
      const seaTop = h * .44;
      const seaG = m.createLinearGradient(0, seaTop, 0, roadTop);
      seaG.addColorStop(0, isDay ? '#226ea8' : (tod === 2 ? '#592e4a' : '#0f2238'));
      seaG.addColorStop(1, isDay ? '#1b5380' : (tod === 2 ? '#291a30' : '#091421'));
      m.fillStyle = seaG; m.fillRect(0, seaTop, w, roadTop - seaTop);
      m.fillStyle = isDay ? 'rgba(255,255,255,.35)' : 'rgba(255,195,110,.4)';
      for (let k = 0; k < 10; k++) {
        const wy = seaTop + 3 + k * ((roadTop - seaTop) / 10);
        m.fillRect(sx - 18 + Math.sin(RT.T * 3 + k) * 6, wy, 36 - k * 2, 1.8);
      }
      const step = w * .18, off = camM * 20, i0 = Math.floor(off / step) - 1;
      for (let i = i0; i < i0 + w / step + 3; i++) {
        if (hs(i * 5.3) > .25) drawPalm(i * step - off, roadTop - 2, 26 + hs(i * 2) * 14, sil2);
      }
    } else if (biome === 'airport') {
      const aStep = w * .38, aOff = camM * 10, a0 = Math.floor(aOff / aStep) - 1;
      for (let i = a0; i < a0 + w / aStep + 3; i++) {
        const ax = i * aStep - aOff;
        m.fillStyle = sil1; m.beginPath(); m.arc(ax + 45, roadTop, 36, Math.PI, 0); m.fill();
        m.fillStyle = sil2; m.fillRect(ax + 12, roadTop - 16, 66, 16);
        if ((i & 1) === 0) {
          m.fillStyle = sil2; m.fillRect(ax + 105, roadTop - 44, 10, 44);
          m.fillRect(ax + 97, roadTop - 52, 26, 10);
          m.fillStyle = '#7ad4ff'; m.fillRect(ax + 99, roadTop - 50, 22, 4);
        }
      }
      const plX = ((RT.T * 26) % (w + 80)) - 40, plY = h * .24 - plX * .08;
      m.fillStyle = isDay ? '#eef4fa' : '#9aa6ba';
      m.beginPath(); m.moveTo(plX, plY); m.lineTo(plX + 18, plY - 2); m.lineTo(plX + 24, plY); m.lineTo(plX + 4, plY + 2); m.closePath(); m.fill();
    } else {
      const drawCityLayer = (sp, yb, mh, xh, col, win, sd) => {
        const step = w * .068, off = camM * sp, i0 = Math.floor(off / step) - 1;
        for (let i = i0; i < i0 + w / step + 3; i++) {
          const x = i * step - off, hh = (mh + hs(i + sd) * (xh - mh)) * h, bw = step * (.72 + hs(i * 3 + sd) * .24);
          m.fillStyle = col; m.fillRect(x, yb - hh, bw, hh);
          if (win && (!isDay || hs(i) > .7)) {
            m.fillStyle = isDay ? 'rgba(215,235,255,.35)' : 'rgba(240,202,120,.55)';
            for (let wy = yb - hh + 6; wy < yb - 6; wy += 9) for (let wx = x + 3; wx < x + bw - 4; wx += 6)
              if (hs(i * 71 + wy + wx * 5 + sd) > .62) m.fillRect(wx, wy, 2.5, 3.5);
          }
        }
      };
      drawCityLayer(4.5, roadTop - 2, .14, .32, sil1, 0, 1);
      drawCityLayer(12, roadTop, .1, .26, sil2, 1, 7);

      const scStep = w * .26, scOff = camM * 24, s0 = Math.floor(scOff / scStep) - 1;
      for (let i = s0; i < s0 + w / scStep + 3; i++) {
        const x = i * scStep - scOff, r = hs(i * 3.7 + dk);
        if (biome === 'city') {
          drawPalm(x + 12, roadTop, 24 + r * 10, isDay ? '#225236' : '#0f2218');
        } else if (biome === 'ind') {
          m.fillStyle = sil2; m.fillRect(x + 10, roadTop - 44, 9, 44);
          m.fillStyle = 'rgba(210,200,195,.22)'; m.beginPath(); m.arc(x + 16, roadTop - 52, 8, 0, 7); m.arc(x + 24, roadTop - 58, 10, 0, 7); m.fill();
        } else if (biome === 'docks') {
          m.fillStyle = ['#7a332b', '#2b4f73', '#66632a', '#295e45'][Math.floor(r * 4)];
          m.fillRect(x, roadTop - 22, w * .12, 22);
          m.strokeStyle = 'rgba(0,0,0,.35)'; m.strokeRect(x, roadTop - 22, w * .12, 22);
        } else if (biome === 'arena') {
          m.fillStyle = '#1b202b'; m.fillRect(x, roadTop - 26, w * .21, 26);
          for (let c = 0; c < 8; c++) { m.fillStyle = (c + i) % 3 ? '#3b4457' : '#d99a38'; m.fillRect(x + 4 + c * 9, roadTop - 20, 4, 3); }
          m.fillStyle = '#2d3545'; m.fillRect(x + w * .22, roadTop - 54, 3, 54);
          m.fillStyle = '#fff3c4'; m.fillRect(x + w * .21, roadTop - 56, 12, 4);
        }
      }
    }

    const ppm = w / 18.5;
    const bStep = w * .075, bOff = ((camM * ppm) % bStep + bStep) % bStep, bIdx = Math.floor(camM * ppm / bStep);
    for (let k = -1; k < w / bStep + 2; k++) {
      m.fillStyle = biome === 'airport'
        ? (((bIdx + k) & 1) ? '#d8a028' : '#252a33')
        : (((bIdx + k) & 1) ? '#9e2834' : '#dce1e8');
      m.fillRect(k * bStep - bOff, roadTop - h * .026, bStep, h * .026);
    }

    m.save();
    m.translate(-(camM * ppm) % 128, roadTop);
    m.fillStyle = getAsphaltPattern(isNight || wet);
    m.fillRect(-128, 0, w + 256, roadBot - roadTop);
    m.restore();

    const rShade = m.createLinearGradient(0, roadTop, 0, roadBot);
    rShade.addColorStop(0, wet ? 'rgba(95,140,185,.18)' : (isDay ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.18)'));
    rShade.addColorStop(.5, 'rgba(0,0,0,0)');
    rShade.addColorStop(1, 'rgba(0,0,0,.28)');
    m.fillStyle = rShade; m.fillRect(0, roadTop, w, roadBot - roadTop);

    m.fillStyle = 'rgba(240,244,250,.55)';
    m.fillRect(0, roadTop + 2, w, 1.5);
    m.fillRect(0, roadBot - 3, w, 1.5);

    m.strokeStyle = biome === 'airport' ? 'rgba(255,255,255,.7)' : 'rgba(240,196,82,.65)';
    m.lineWidth = 2; m.setLineDash([w * .065, w * .06]);
    m.lineDashOffset = camM * ppm;
    m.beginPath(); m.moveTo(0, (roadTop + roadBot) * .5); m.lineTo(w, (roadTop + roadBot) * .5); m.stroke();
    m.setLineDash([]);

    const toX = xm => w * .52 + (xm - camM) * ppm;
    const sx0 = toX(0), fx = toX(RT.R.D);
    if (sx0 > -w && sx0 < w) {
      m.fillStyle = 'rgba(8,10,14,.32)';
      m.fillRect(sx0 - 40, roadTop + (roadBot - roadTop) * .16, 120, 7);
      m.fillRect(sx0 - 40, roadTop + (roadBot - roadTop) * .68, 120, 7);
    }
    m.fillStyle = 'rgba(255,255,255,.22)'; m.font = `700 ${Math.max(8, Math.round(h * .042))}px "JetBrains Mono",monospace`;
    for (let mk = 50; mk < RT.R.D; mk += 50) {
      const sxm = toX(mk);
      if (sxm > -20 && sxm < w + 20) { m.fillRect(sxm, roadTop, 2, roadBot - roadTop); m.fillText(mk + 'м', sxm + 4, roadTop + 13); }
    }
    if (sx0 > -10 && sx0 < w + 10) { m.fillStyle = '#fff'; m.fillRect(sx0, roadTop, 3, roadBot - roadTop); }
    if (fx > -30 && fx < w + 30) {
      const sq = Math.max(5, (roadBot - roadTop) / 10);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 2; c++) {
        m.fillStyle = (r + c) & 1 ? '#111' : '#fff'; m.fillRect(fx + c * sq, roadTop + r * sq, sq, sq);
      }
      m.fillStyle = '#1b212d'; m.fillRect(fx - 2, roadTop - 36, 4, 36);
      m.fillStyle = '#d99a38'; m.fillRect(fx - 10, roadTop - 38, 22, 7);
    }

    if (Math.abs(meV) > 15) {
      const sl = Math.min(w * .16, w * .025 + Math.abs(meV) * 1.15);
      m.fillStyle = 'rgba(255,255,255,.075)';
      for (let k = 0; k < 20; k++) {
        const lx = (((hs(k * 7) * w - camM * ppm * 1.45) % w) + w) % w;
        const ly = roadTop + 4 + hs(k * 13) * (roadBot - roadTop - 8);
        m.fillRect(lx, ly, sl, 1.5);
      }
    }

    m.fillStyle = '#090c12'; m.fillRect(0, roadBot, w, h - roadBot);
    m.fillStyle = '#252d3b'; m.fillRect(0, roadBot, w, 1);
    return { toX, ppm };
  }

  // ===== СТАРТОВЫЙ ОНЛАЙН VS-БАННЕР (НОМЕРА, НИКИ, КЛАН-ТЕГИ, ELO) =====
  function drawOnlineVsBanner(w, h, R) {
    const alpha = R.t < 2.1 ? Math.min(1, R.t * 4) : Math.max(0, 1 - (R.t - 2.1) * 1.8);
    if (alpha <= .02) return;
    const bw = Math.min(w - 20, 350), bh = 74, bx = (w - bw) * .5, by = h * .24;
    m.save();
    m.globalAlpha = alpha;
    m.fillStyle = 'rgba(11,15,23,.92)'; rrect(m, bx, by, bw, bh, 8); m.fill();
    m.strokeStyle = '#384457'; m.lineWidth = 1.5; m.stroke();

    const drawSide = (sx, alignRight, nick, clan, clanCol, elo, carN, plate) => {
      const tx = alignRight ? sx - 8 : sx + 8;
      m.textAlign = alignRight ? 'right' : 'left';
      let nickX = tx;
      if (clan) {
        const tag = `[${clan}]`;
        m.font = '700 9px "JetBrains Mono",monospace';
        const tw = m.measureText(tag).width + 8;
        const bx2 = alignRight ? tx - tw : tx;
        m.fillStyle = clanCol || '#3b4659'; rrect(m, bx2, by + 9, tw, 14, 3); m.fill();
        m.fillStyle = '#fff'; m.textAlign = 'center'; m.fillText(tag, bx2 + tw * .5, by + 19);
        m.textAlign = alignRight ? 'right' : 'left';
        nickX = alignRight ? bx2 - 4 : bx2 + tw + 4;
      }
      m.fillStyle = '#fff'; m.font = '700 10px "Inter",sans-serif';
      m.fillText(String(nick || 'RACER').slice(0, 12), nickX, by + 19);
      m.fillStyle = '#8b95a6'; m.font = '600 8.5px "JetBrains Mono",monospace';
      m.fillText(`ELO ${elo || 1000} · ${carN.slice(0, 14)}`, tx, by + 33);
      const plX = alignRight ? sx - 82 : sx + 8;
      drawPlateCanvas(m, plX, by + 42, plate, .76);
    };

    drawSide(bx, false, R.myNick, R.myClan, R.myClanCol, S.elo, CARS[S.cur].n, R.myPlate);
    drawSide(bx + bw, true, R.nm, R.oppClan, R.oppClanCol, R.oppElo, CARS[R.ci].n, R.oppPlate);

    // Центр VS
    m.fillStyle = '#9e2834'; m.beginPath(); m.arc(w * .5, by + bh * .5, 13, 0, 7); m.fill();
    m.strokeStyle = '#d99a38'; m.lineWidth = 1.5; m.stroke();
    m.fillStyle = '#fff'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center';
    m.fillText('VS', w * .5, by + bh * .5 + 3.5);
    m.restore();
  }

  // ===== ГЛАВНЫЙ КАДР =====
  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    m.setTransform(dpr, 0, 0, dpr, 0, 0); m.clearRect(0, 0, w, h);

    if (RT.mode === 'city') cityDraw(w, h);
    else if (RT.mode === 'wash') washDraw(w, h);
    else if (RT.mode === 'garage') {
      const isDyno = RT.tab === 4, dy = RT.dy;
      drawGarageOrDyno(w, h, isDyno);
      const gw = Math.min(w * .74, h * 1.48) * CARS[S.cur].len / 4.5;
      const q = st(S.cur);
      CQ.push({
        i: S.cur, r: w / 2 + gw / 2, gy: h * .815, w: gw,
        col: q.c, refl: !isDyno, isPlayer: true, isDay: false,
        spin: isDyno ? dy.spin : RT.T * .35, pitch: isDyno ? dy.pitch : 0,
        bounce: isDyno && dy.run ? Math.sin(RT.T * 42) * .7 : Math.sin(RT.T * 2) * .22,
        ext: q.ext, brkLv: q.u[5], susLv: q.u[7],
        hlOn: 1, flame: isDyno && dy.flame > 0
      });
      drawCars();

      m.fillStyle = 'rgba(10,14,22,.78)'; m.fillRect(10, 10, Math.min(w - 122, 240), 22);
      m.fillStyle = '#fff'; m.font = '700 11px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(CARS[S.cur].n + (S.shine > 0 ? ' · БЛЕСК x' + S.shine : ''), 16, 25);
      drawPlateCanvas(m, w - 106, 10, q.plate, 1);

      if (S.o[S.cur] && q.tire < 60) {
        m.fillStyle = q.tire < 28 ? 'rgba(158,40,52,.9)' : 'rgba(180,120,25,.88)';
        m.fillRect(w - 94, 36, 84, 18);
        m.fillStyle = '#fff'; m.textAlign = 'center'; m.font = '700 9px "JetBrains Mono",monospace';
        m.fillText(`ШИНЫ ${Math.round(q.tire)}%`, w - 52, 48);
      }
    } else if (RT.R) {
      const R = RT.R, me = R.me, ai = R.ai, spdR = Math.min(1, Math.abs(me.v) / 95);
      const shk = R.ph === 'go' && spdR > .35 ? (Math.random() - .5) * (spdR * 2.1 + (me.nit ? 2.2 : 0)) : 0;
      const focusM = R.pf ? Math.max(me.x, ai.x) + .6 : (me.x + spdR * 1.6);
      const isDay = R.tod === 1;

      m.save();
      if (R.zoom > 1.01) {
        const pivX = w * .56, pivY = h * .78;
        m.translate(pivX, pivY); m.scale(R.zoom, R.zoom); m.translate(-pivX, -pivY);
      }
      m.translate(0, shk);
      const { toX, ppm } = drawRaceBG(w, h, focusM, R.dk, R.tod, R.wet, me.v);
      const myCarW = CARS[S.cur].len * ppm * 1.02;
      if (!R.ta) {
        CQ.push({
          i: R.ci, r: toX(ai.x), gy: h * .745, w: CARS[R.ci].len * ppm * .93,
          col: R.oppCol != null ? R.oppCol : (R.ci + 3) % COL.length,
          ext: R.oppExt || undefined, isPlayer: false, isDay,
          spin: ai.spin, pitch: ai.pitch, bounce: ai.bounce, brkOn: ai.brkOn, nit: ai.nit, v: ai.v, hlOn: 1
        });
      }
      CQ.push({
        i: S.cur, r: toX(me.x), gy: h * .882, w: myCarW,
        col: st(S.cur).c, isPlayer: true, isDay,
        spin: me.spin, pitch: me.pitch, bounce: me.bounce,
        ext: st(S.cur).ext, brkLv: st(S.cur).u[5], susLv: st(S.cur).u[7],
        brkOn: me.brkOn, rev: me.gear === -1, nit: me.nit, v: me.v, hlOn: 1,
        chute: me.chute, flame: me.nit || me.sf > .14
      });
      drawCars();

      RT.PARTS.forEach(p => {
        m.globalAlpha = Math.max(0, p.l / p.ml); m.fillStyle = p.col;
        const px = toX(p.x) - (p.sz < 5 ? myCarW * .5 : myCarW * .62);
        m.beginPath(); m.arc(px, h * .855 + p.y, p.sz, 0, 7); m.fill();
      });
      m.globalAlpha = 1;

      if (R.ph === 'go' && (Math.abs(me.v) > 25 || me.nit)) {
        const cnt = me.nit ? 28 : Math.round((Math.abs(me.v) - 23) / 3);
        for (let k = 0; k < cnt; k++) {
          const sy = hs(k * 19 + Math.floor(RT.T * 16)) * h * .9, sl = 24 + hs(k * 31) * (me.nit ? 84 : 48);
          const sx = (((hs(k * 11) * w - RT.T * (me.nit ? 980 : 580)) % w) + w) % w;
          m.fillStyle = me.nit ? 'rgba(95,205,255,.34)' : 'rgba(255,255,255,.16)';
          m.fillRect(sx, sy, sl, 1.5);
        }
      }
      if (R.wet) {
        m.fillStyle = 'rgba(8,13,22,.22)'; m.fillRect(0, 0, w, h * .905);
        m.strokeStyle = 'rgba(185,220,250,.48)'; m.lineWidth = 1;
        for (let k = 0; k < 70; k++) {
          const rx = (hs(k) * w + RT.T * 90 + me.v * 4) % w, ry = (hs(k + 5) * h * .9 + RT.T * 460) % (h * .9);
          m.beginPath(); m.moveTo(rx, ry); m.lineTo(rx - 4, ry + 11); m.stroke();
        }
      }
      m.restore();

      if (R.pf) {
        m.fillStyle = '#000'; m.fillRect(0, 0, w, h * .1); m.fillRect(0, h * .9, w, h * .1);
        m.fillStyle = '#d99a38'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText('● ФОТОФИНИШ · SLOW-MO', w / 2, h * .068);
      } else {
        m.fillStyle = 'rgba(10,13,19,.8)'; m.fillRect(8, 7, w - 16, 36);
        const sg = R.t, L = [sg > 1, sg > 1.5, sg > 2, sg > 2.6];
        ['#f5a623', '#f5a623', '#f5a623', '#37a866'].forEach((c, k) => {
          m.fillStyle = L[k] ? c : '#242b38'; m.beginPath(); m.arc(20 + k * 14, 18, 4.5, 0, 7); m.fill();
        });
        m.fillStyle = R.online ? '#7ad4ff' : '#cfd6e0';
        m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'left';
        const clanPre = R.oppClan ? `[${R.oppClan}] ` : '';
        const livePre = R.p2p ? 'LIVE · ' : '';
        const windTxt = R.wind ? ` · ${R.wind > 0 ? '→' : '←'}${Math.abs(R.wind)}м/с` : '';
        m.fillText(R.ta ? 'TIME ATTACK · ' + DIST[R.dk].n : livePre + clanPre + R.nm + ' · ' + CARS[R.ci].n + (R.online ? '' : windTxt), 76, 22);
        if (R.oppPlate && R.oppPlate.style) drawPlateCanvas(m, w - 84, 10, R.oppPlate, .74);

        m.fillStyle = '#242b38'; m.fillRect(14, 32, w - 28, 4);
        m.fillStyle = '#d99a38'; m.fillRect(14, 32, (w - 28) * Math.max(0, Math.min(1, me.x / R.D)), 4);
        if (R.ta && R.pb > 0 && R.ph === 'go') {
          m.fillStyle = '#4692cc'; m.fillRect(14 + (w - 28) * Math.min(1, R.clock / R.pb) - 1, 30, 2, 8);
        } else if (!R.ta) {
          m.fillStyle = '#c94242'; m.fillRect(14 + (w - 28) * Math.max(0, Math.min(1, ai.x / R.D)) - 1, 30, 2, 8);
        }
        m.fillStyle = '#fff'; m.font = '700 11px "JetBrains Mono",monospace'; m.textAlign = 'left';
        const leftTxt = R.ph === 'finish'
          ? (me.v > 1 ? `ТОРМОЖЕНИЕ · ${Math.round(me.v * 3.6)} км/ч` : 'ФИНИШ · ОСТАНОВКА')
          : `${(R.myT || R.clock).toFixed(2)}c · ${Math.min(R.D, Math.max(0, Math.round(me.x)))}/${R.D}м`;
        m.fillText(leftTxt, 12, h - 5);
        m.textAlign = 'right';
        if (R.ta) { m.fillStyle = '#4692cc'; m.fillText(R.pb ? 'PB ' + R.pb.toFixed(2) + 'c' : '—', w - 12, h - 5); }
        else { const df = me.x - ai.x; m.fillStyle = df >= 0 ? '#4ec27d' : '#e05252'; m.fillText((df >= 0 ? '+' : '') + df.toFixed(1) + ' м', w - 12, h - 5); }

        // Стартовый баннер VS для онлайн-заездов (номера, ники, клан-теги)
        if (R.online && R.t < 2.75) drawOnlineVsBanner(w, h, R);
      }
      if (RT.toastT > 0) {
        m.textAlign = 'center'; m.font = '700 15px "JetBrains Mono",monospace';
        m.fillStyle = '#090b0f'; m.fillText(RT.toast, w / 2 + 1.5, h * .44 + 1.5);
        m.fillStyle = '#fff'; m.fillText(RT.toast, w / 2, h * .44);
      }
    }
    if (RT.mode === 'city' || RT.mode === 'wash') cityHud(w, h);
    if (RT.mode === 'race' && RT.R && RT.R.ph !== 'finish') gauges();
    else if (RT.mode === 'garage' && RT.tab === 4) dynoChart();
    $('#cash').textContent = fmt$(S.cash, S.cash >= 1e6);
    $('#tro').textContent = (S.clan ? `[${S.clan.tag}] ` : '') + `LV${lvl()} · ${S.elo}`;
  }

  // ===== ПРИБОРКА (4..8 ПЕРЕДАЧ) И ДИНО-ГРАФИК =====
  function cvs(id) {
    const c = $(id); if (!c) return null;
    const w = c.clientWidth, h = c.clientHeight, dp = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dp) || c.height !== Math.round(h * dp)) {
      c.width = Math.round(w * dp); c.height = Math.round(h * dp);
    }
    const x = c.getContext('2d'); x.setTransform(dp, 0, 0, dp, 0, 0); x.clearRect(0, 0, w, h);
    return { x, w, h };
  }
  function gauges() {
    const k = cvs('#gg'); if (!k || !RT.R) return;
    const { x, w, h } = k, me = RT.R.me, r = Math.min(h * .46, w * .21);
    const mx = Math.ceil(me.max / 1000) * 1000, gz = .86 - .012 * me.clt;

    const dial = (cx, cy, val, max, step, lab, red, fmt) => {
      x.lineWidth = 4; x.strokeStyle = '#232a36';
      x.beginPath(); x.arc(cx, cy, r, .75 * Math.PI, 2.25 * Math.PI); x.stroke();
      if (red) {
        x.strokeStyle = '#37a866';
        x.beginPath(); x.arc(cx, cy, r, (.75 + 1.5 * red * gz / .93) * Math.PI, (.75 + 1.5 * red) * Math.PI); x.stroke();
        x.strokeStyle = '#9e2834';
        x.beginPath(); x.arc(cx, cy, r, (.75 + 1.5 * red) * Math.PI, 2.25 * Math.PI); x.stroke();
      }
      x.fillStyle = '#8b95a6'; x.font = '700 8px "JetBrains Mono",monospace'; x.textAlign = 'center';
      for (let v = 0; v <= max; v += step) {
        const a = (.75 + 1.5 * v / max) * Math.PI;
        x.strokeStyle = '#6c7689'; x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
        x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke();
        x.fillText(fmt(v), cx + Math.cos(a) * (r - 15), cy + Math.sin(a) * (r - 15) + 3);
      }
      const a = (.75 + 1.5 * Math.min(1.03, Math.abs(val) / max)) * Math.PI;
      x.strokeStyle = '#d99a38'; x.lineWidth = 2.6;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); x.stroke();
      x.fillStyle = '#d99a38'; x.beginPath(); x.arc(cx, cy, 3.5, 0, 7); x.fill();
      x.fillStyle = '#8b95a6'; x.font = '700 9px "JetBrains Mono",monospace'; x.fillText(lab, cx, cy + r * .66);
    };
    dial(w * .22, h * .53, me.rpm, mx, 1000, 'RPM x1000', me.max * .93 / mx, v => v / 1000);
    dial(w * .78, h * .53, Math.abs(me.v) * 3.6, 420, 100, 'KM/H', 0, v => v);

    const q = me.rpm / me.max;
    x.fillStyle = q > gz && q < .985 ? '#37a866' : q >= .985 ? '#9e2834' : '#232a36';
    x.beginPath(); x.arc(w * .5, 16, 6.5, 0, 7); x.fill();
    const gTxt = me.gear === -1 ? 'R' : (me.gear || 'N');
    x.fillStyle = me.sf > 0 ? '#fff' : (me.gear === -1 ? '#c94242' : '#d99a38');
    x.font = `700 ${me.sf > 0 ? 34 : 30}px "JetBrains Mono",monospace`; x.textAlign = 'center';
    x.fillText(gTxt, w * .5, h * .55 + 5);
    x.fillStyle = '#8b95a6'; x.font = '700 8px "JetBrains Mono",monospace';
    x.fillText(`КПП ${me.maxG} MT`, w * .5, h * .55 + 21);

    x.fillStyle = '#232a36'; x.fillRect(w * .5 - 38, h - 15, 76, 7);
    x.fillStyle = '#4692cc'; x.fillRect(w * .5 - 38, h - 15, 76 * (me.infNit ? 1 : Math.min(1, me.nt / me.nt0)), 7);
  }
  function dynoChart() {
    const k = cvs('#dy'); if (!k) return;
    const { x, w, h } = k, s = stats(S.cur), mx = CARS[S.cur].hp > 500 ? 8800 : 7800, dy = RT.dy;
    const hp = r => s.hp * Math.max(.14, 1 - 2.1 * (r - .85) ** 2);
    const tq = r => hp(r) * 7127 / (r * mx), X = r => 28 + (r - .14) / .86 * (w - 40);
    let pkT = 0; for (let r = .14; r <= 1; r += .01) pkT = Math.max(pkT, tq(r));
    x.strokeStyle = '#1f2633'; x.lineWidth = 1;
    for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(28, h * i / 5); x.lineTo(w - 12, h * i / 5); x.stroke(); }
    for (let i = 0; i <= 4; i++) { const gx = 28 + (w - 40) * i / 4; x.beginPath(); x.moveTo(gx, 18); x.lineTo(gx, h - 16); x.stroke(); }
    const curR = .14 + .86 * dy.p;
    const line = (f, mxv, col) => {
      x.strokeStyle = col; x.lineWidth = 2.4; x.beginPath();
      for (let r = .14; r <= curR; r += .01) {
        const px = X(r), py = h - 18 - f(r) / mxv * (h - 40);
        r < .145 ? x.moveTo(px, py) : x.lineTo(px, py);
      }
      x.stroke();
    };
    line(hp, s.hp * 1.08, '#d99a38'); line(tq, pkT * 1.08, '#4692cc');
    const cx = X(curR); x.strokeStyle = 'rgba(255,255,255,.32)'; x.beginPath(); x.moveTo(cx, 18); x.lineTo(cx, h - 16); x.stroke();
    x.font = '700 10px "JetBrains Mono",monospace';
    x.fillStyle = '#d99a38'; x.textAlign = 'left'; x.fillText(`HP: ${Math.round(hp(curR))} (Пик ${s.hp})`, 10, 13);
    x.fillStyle = '#4692cc'; x.textAlign = 'right'; x.fillText(`Н·м: ${Math.round(tq(curR))} (Пик ${Math.round(pkT)})`, w - 10, 13);
    x.fillStyle = '#8b95a5'; x.textAlign = 'center'; x.fillText(`${Math.round(curR * mx)} RPM · ${CARS[S.cur].g} MT · ~${Math.round(s.hp * .86)} WHP`, w / 2, h - 4);
  }

  // ===== РАЗНООБРАЗНЫЙ ГОРОД (7 ТИПОВ КВАРТАЛОВ + НОВАЯ ФИЗИКА ДРИФТА + КНОПКИ/ДЖОЙСТИК) =====
  const TS = 28, BLK = 14, RW = 3, md = (a, n) => ((a % n) + n) % n;
  const JN = { taxi: 'ТАКСИ', cour: 'КУРЬЕР', sprint: 'СПРИНТ', drift: 'ДРИФТ', chase: 'ПОГОНЯ' };
  const curCityDk = (x, y) => S.cityDk >= 0 ? S.cityDk : md(Math.floor(x / (BLK * TS * 3)) * 3 + Math.floor(y / (BLK * TS * 3)) * 2, 7);

  // 7 типов кварталов: парковка (дрифт-площадка!), АЗС/пит-стоп, парк с прудом, площадь с фонтаном, промзона, небоскрёб-хелипад, жилой квартал
  function blockType(bx, by) {
    const h = hs(bx * 7.3 + by * 13.9);
    if (h < .15) return 'parking';
    if (h < .27) return 'gas';
    if (h < .41) return 'park';
    if (h < .53) return 'plaza';
    if (h < .67) return 'ind';
    if (h < .81) return 'heli';
    return 'res';
  }
  const hasRadar = (bx, by) => hs(bx * 19.1 + by * 29.7) > .76;

  // Коллизия с учётом открытых парковок, площадей, АЗС и проездов!
  function solid(x, y) {
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    const ux = md(tx, BLK), uy = md(ty, BLK);
    if (ux < RW || uy < RW || ux === RW || ux === BLK - 1 || uy === RW || uy === BLK - 1) return false;
    const bt = blockType(Math.floor(tx / BLK), Math.floor(ty / BLK));
    if (bt === 'parking') return false; // Полностью открытая площадка для дрифта!
    if (bt === 'gas') return ux >= 7 && ux <= 9 && uy >= 7 && uy <= 9; // Здание АЗС в центре, вокруг проезд
    if (bt === 'plaza') return ux >= 7 && ux <= 9 && uy >= 7 && uy <= 9; // Фонтан в центре
    if (bt === 'park') return ux >= 6 && ux <= 10 && uy >= 6 && uy <= 10; // Пруд в центре парка
    if (bt === 'ind') return uy !== 8 && ux !== 8; // Сквозные проезды между складами
    return true; // Небоскрёбы и жилые здания
  }

  const np = n => n.v ? [n.fix, n.pos] : [n.pos, n.fix];
  function npc(init) {
    const v = Math.random() < .5, d = Math.random() < .5 ? 1 : -1, c = RT.C;
    const i = Math.round((v ? c.x : c.y) / (BLK * TS)) + Math.floor(Math.random() * 3) - 1;
    const al = v ? c.y : c.x, off = init ? Math.random() * 800 - 400 : (Math.random() < .5 ? 1 : -1) * (480 + Math.random() * 90);
    const sp = 55 + Math.random() * 40;
    return { v, d, fix: i * BLK * TS + (v ? (d > 0 ? 22 : 62) : (d > 0 ? 62 : 22)), pos: al + off, sp, b: sp, c: Math.floor(Math.random() * COL.length), p: CARS[Math.floor(Math.random() * CARS.length)].p };
  }

  let pitCD = 0, radCD = 0, radFlash = 0;
  function enterCity() {
    if (!S.o[S.cur]) return;
    document.body.classList.add('city');
    document.body.classList.toggle('btnctl', S.set.ctl === 'btn');
    const s = stats(S.cur), mv = Math.min(285, 140 + s.hp / s.w * 180);
    RT.C = RT.C || { x: BLK * TS * 3 + 62, y: BLK * TS * 3 + 62, a: 0, av: 0, vx: 0, vy: 0, vl: 0, skid: [], smoke: [], dPts: 0, dMul: 1, dTim: 0, dAng: 0 };
    Object.assign(RT.C, { mv, ac: mv * 1.25, brk: s.brk, sus: s.sus, n2: s.n2o ? 1 : 0, nit: false, brake: false, drf: false, gasB: false, lt: false, rt: false, rpm: 1200 });
    RT.cam = { x: RT.C.x - innerWidth / 2, y: RT.C.y - innerHeight / 2 };
    RT.zoom = RT.zb; RT.N = []; for (let k = 0; k < 9; k++) RT.N.push(npc(true));
    RT.COP = null; RT.J = null; RT.mode = 'city'; audio();
    say('ЗАЖИМАЙ ДРИФТ В ПОВОРОТАХ · УПР СВЕРХУ', 2.6);
  }
  function exitCity() {
    document.body.classList.remove('city'); RT.mode = 'garage'; RT.C = null; RT.J = null; RT.COP = null;
    $('#ord').classList.add('hidden'); save(); ui();
  }
  function sp2(ox, oy, a, b) {
    const d = a + Math.random() * (b - a), an = Math.random() * 7;
    let x = ox + Math.cos(an) * d, y = oy + Math.sin(an) * d;
    if (Math.random() < .5) x = Math.round((x - 42) / (BLK * TS)) * BLK * TS + 42;
    else y = Math.round((y - 42) / (BLK * TS)) * BLK * TS + 42;
    RT.J.tx = x; RT.J.ty = y;
  }
  function spawnCop() {
    const c = RT.C; if (!c) return;
    const an = c.a + Math.PI;
    RT.COP = { x: c.x + Math.cos(an) * 190, y: c.y + Math.sin(an) * 190, a: c.a, vx: 0, vy: 0, caught: 0 };
  }
  function startJob(k) {
    if (!RT.C) return;
    if (k === 'street') {
      document.body.classList.remove('city');
      const dk = curCityDk(RT.C.x, RT.C.y), s = stats(S.cur);
      const ci = Math.floor(Math.random() * CARS.length);
      startRace(false, {
        fromCity: 1, name: 'Уличный вызов', car: ci,
        hp: Math.round(s.hp * (.92 + Math.random() * .12)),
        prize: Math.round(streetBasePrize() * 1.25), dist: DIST[dk].dist, wet: DIST[dk].wet, dk
      });
      return;
    }
    RT.J = { k, ph: 0, r: 5, int: 100, sc: 0, cb: 0, t: 42 };
    const c = RT.C;
    if (k === 'taxi') { sp2(c.x, c.y, 400, 950); RT.J.t = Math.hypot(RT.J.tx - c.x, RT.J.ty - c.y) / 100 + 14; }
    if (k === 'cour') { sp2(c.x, c.y, 450, 1100); RT.J.t = 42; }
    if (k === 'sprint') { sp2(c.x, c.y, 380, 800); RT.J.t = 46; }
    if (k === 'drift') { RT.J.t = 60; RT.J.tx = RT.J.ty = 1e9; say('ДРИФТ 60С · ИЩИ ОТКРЫТЫЕ ПАРКОВКИ!', 2.2); }
    if (k === 'chase') { RT.J.t = 35; RT.J.tx = RT.J.ty = 1e9; spawnCop(); say('УЙДИ ОТ ПОЛИЦИИ НА 35 СЕК!', 2.2); }
  }
  function endJob(ok, pay) {
    pay = Math.round(pay * clanCashMult());
    if (ok) { S.cash += pay; S.jobs++; S.rep += 7; save(); beep(880, .18); }
    else beep(200, .3, 'sawtooth');
    say(ok ? 'ГОТОВО +' + fmt$(pay) : 'ЗАДАНИЕ ПРОВАЛЕНО', 2.2);
    RT.J = null; RT.COP = null;
  }
  function hit(v) {
    const c = RT.C, J = RT.J;
    if (c && c.dPts > 100) { c.dPts = 0; c.dMul = 1; c.dTim = 0; say('ДРИФТ СБИТ!', 1); }
    if (!J) return;
    if (J.k === 'cour') J.int = Math.max(0, J.int - v * .1);
    if (J.k === 'taxi') J.r = Math.max(1, J.r - v * .02);
    if (J.k === 'drift') J.cb = 0;
  }
  function jobStep(dt) {
    const J = RT.J, c = RT.C; if (!J) return;
    J.t -= dt; const at = Math.hypot(c.x - J.tx, c.y - J.ty) < 42;
    if (J.k === 'taxi' && at) {
      if (J.ph === 0) { J.ph = 1; sp2(c.x, c.y, 800, 1800); const d = Math.hypot(J.tx - c.x, J.ty - c.y); J.t = J.t0 = d / 95 + 14; J.base = 240 + Math.round(d * .22); say('ПАССАЖИР В МАШИНЕ'); }
      else endJob(true, Math.round(J.base * (.7 + .3 * Math.min(1, J.t / (J.t0 * .5))) * (J.r / 5)));
    } else if (J.k === 'cour' && at) { J.ph++; if (J.ph >= 3) endJob(true, Math.round(850 * J.int / 100)); else { sp2(c.x, c.y, 450, 1050); J.t += 10; say('СЛЕДУЮЩИЙ АДРЕС'); } }
    else if (J.k === 'sprint' && at) { J.ph++; if (J.ph >= 6) endJob(true, 1800 + Math.round(J.t * 45)); else { sp2(c.x, c.y, 380, 800); J.t += 6; say('КП ' + J.ph + '/6'); } }
    else if (J.k === 'drift') {
      if (c.dAng > 13 && Math.hypot(c.vx, c.vy) > 42) {
        J.cb = Math.min(8, J.cb + dt * .55);
        J.sc += (c.dAng * 2.2 + Math.abs(c.vl) * .6) * dt * (1 + J.cb * .5) * clanDriftMult();
      } else J.cb = Math.max(0, J.cb - dt * .9);
      if (J.t <= 0) endJob(true, Math.round(J.sc * .28));
    } else if (J.k === 'chase') { if (J.t <= 0) endJob(true, 2600); }
    if (RT.J && RT.J.t <= 0 && RT.J.k !== 'drift' && RT.J.k !== 'chase') endJob(false, 0);
  }

  // ===== ОБНОВЛЁННАЯ ФИЗИКА УПРАВЛЕНИЯ И ДРИФТА В ГОРОДЕ =====
  function cityStep(dt) {
    const c = RT.C, jy = RT.jy, K = RT.K; if (!c) return;
    pitCD = Math.max(0, pitCD - dt); radCD = Math.max(0, radCD - dt); radFlash = Math.max(0, radFlash - dt * 2.5);
    const dk = curCityDk(c.x, c.y), wet = DIST[dk].wet, tire = st(S.cur).tire;
    const sp = Math.hypot(c.vx, c.vy);
    const drf = !!(c.drf || K.ShiftLeft || K.KeyC);
    const nit = (c.nit || K.KeyN) && c.n2 > 0;
    const isBtn = S.set.ctl === 'btn';

    let th = 0, rev = false, steer = 0;
    if (isBtn) {
      steer = (c.rt || K.KeyD || K.ArrowRight ? 1 : 0) - (c.lt || K.KeyA || K.ArrowLeft ? 1 : 0);
      th = (c.gasB || K.KeyW || K.ArrowUp) ? 1 : 0;
      rev = !!(c.brake || K.KeyS || K.ArrowDown || K.Space);
      // Плавный поворот с угловой инерцией и поддержкой дрифта
      const spdFactor = Math.min(1, sp / 28);
      const steerRate = (drf ? 3.9 : 2.95) + c.sus * .14;
      const targetAv = steer * steerRate * (sp > 6 ? (.4 + .6 * spdFactor) : 0) * (c.vf < -5 ? -1 : 1);
      c.av = (c.av || 0) + (targetAv - (c.av || 0)) * Math.min(1, dt * (drf ? 8.5 : 14));
      c.a += c.av * dt;
    } else {
      let jx = 0, jv = 0;
      if (jy.on) { jx = jy.x; jv = jy.y; }
      else { jx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0); jv = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0); const l = Math.hypot(jx, jv); if (l) { jx /= l; jv /= l; } }
      const mag = Math.min(1, Math.hypot(jx, jv));
      if (mag > .18) {
        let da = Math.atan2(jv, jx) - c.a; da = Math.atan2(Math.sin(da), Math.cos(da));
        steer = Math.max(-1, Math.min(1, da * 1.8));
        const tr = ((drf ? 4.2 : 3.0) + c.sus * .15 + 2.4 / (1 + sp / 75)) * dt;
        c.a += Math.max(-tr, Math.min(tr, da));
      }
      th = mag > .18 ? Math.min(1, (mag - .18) / .62) : 0;
      rev = !!(c.brake || K.Space);
    }

    const fx = Math.cos(c.a), fy = Math.sin(c.a);
    let vf = c.vx * fx + c.vy * fy, vl = -c.vx * fy + c.vy * fx;
    if (nit) c.n2 = Math.max(0, c.n2 - dt * .28);

    // Физика тяги и управляемого заноса (машина сохраняет ход в дрифте и не глохнет!)
    if (rev) {
      if (vf > 12) vf -= Math.min(vf, c.ac * 2.3 * c.brk * dt);
      else vf = Math.max(-75, vf - c.ac * .75 * dt);
    } else if (th > 0) {
      vf += th * c.ac * (nit ? 1.85 : (drf ? 1.08 : 1)) * dt;
    }

    if (drf && sp > 32) {
      // Дрифт-режим: срыв задней оси + мягкая стабилизация угла
      vl += steer * Math.min(150, sp) * 1.35 * dt;
      vl *= Math.exp(-(wet ? 1.45 : 2.15) * dt);
      vl = Math.max(-145, Math.min(145, vl));
      vf *= Math.exp(-.26 * dt);
    } else {
      const tireM = tire < 30 ? .62 : 1;
      const latGrip = ((wet ? 4.4 : 7.8) + c.sus * .45) * tireM;
      vl *= Math.exp(-latGrip * dt);
      vf *= Math.exp(-(th ? .32 : 1.15) * dt);
    }
    vf = Math.min(vf, c.mv * (nit ? 1.38 : 1));
    c.vf = vf;
    c.vx = fx * vf - fy * vl; c.vy = fy * vf + fx * vl; c.vl = vl;

    // Вычисление угла дрифта и свободных очков дрифта
    const slipAng = sp > 36 ? Math.atan2(Math.abs(vl), Math.max(18, Math.abs(vf))) * 180 / Math.PI : 0;
    c.dAng = slipAng;
    const isSliding = sp > 42 && slipAng > 13 && slipAng < 78;

    const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
    if (solid(nx + fx * 14, ny + fy * 14) || solid(nx, ny)) {
      hit(Math.hypot(c.vx, c.vy)); c.vx *= -.32; c.vy *= -.32;
    } else {
      c.x = nx; c.y = ny;
    }

    if (isSliding) {
      wearTires(S.cur, dt * .7);
      // Двойные следы от левого и правого заднего колеса + густой дым
      const rx = c.x - fx * 11, ry = c.y - fy * 11, sxL = -fy * 6, syL = fx * 6;
      c.skid.push({ x1: rx + sxL, y1: ry + syL, x2: rx - sxL, y2: ry - syL });
      if (c.skid.length > 140) c.skid.shift();
      c.smoke.push({ x: rx + (Math.random() > .5 ? sxL : -sxL), y: ry + (Math.random() > .5 ? syL : -syL), l: .55, r: 5 + Math.random() * 4 });
      if (c.smoke.length > 60) c.smoke.shift();

      c.dTim = 1.65;
      c.dMul = Math.min(5, (c.dMul || 1) + dt * .48);
      c.dPts = (c.dPts || 0) + (slipAng * 1.9 + sp * .32) * dt * c.dMul * clanDriftMult();
    } else if (c.dTim > 0) {
      c.dTim -= dt;
      if (c.dTim <= 0 && c.dPts >= 120) {
        const cash = Math.min(1800, Math.round(c.dPts * .16));
        S.cash += cash; save(); beep(820, .09);
        say(`ДРИФТ ${Math.round(c.dPts)} · +${fmt$(cash)}`, 1.7);
        c.dPts = 0; c.dMul = 1;
      } else if (c.dTim <= 0) { c.dPts = 0; c.dMul = 1; }
    }
    c.smoke.forEach(s => { s.l -= dt; s.r += dt * 10; });
    c.smoke = c.smoke.filter(s => s.l > 0);
    c.rpm = 1200 + Math.min(1, Math.abs(vf) / c.mv) * 5600 + (isSliding ? 900 : 0);

    // АЗС / Пит-стоп и Радар
    const bx = Math.floor(c.x / (BLK * TS)), by = Math.floor(c.y / (BLK * TS));
    const bt = blockType(bx, by);
    if (bt === 'gas' && pitCD <= 0) {
      const px = bx * BLK * TS + 6 * TS, py = by * BLK * TS + 8 * TS;
      if (Math.hypot(c.x - px, c.y - py) < 70) {
        pitCD = 6; c.n2 = 1;
        const q = st(S.cur), fee = Math.round(tireCost(S.cur) * .8);
        if (q.tire < 95 && S.cash >= fee) { S.cash -= fee; q.tire = 100; save(); beep(820, .12); say(`АЗС ПИТ-СТОП: ШИНЫ 100% + N2O (-${fmt$(fee)})`, 2.2); }
        else { beep(740, .1); say('АЗС: БАЛЛОН N2O ЗАПРАВЛЕН!', 1.8); }
      }
    }
    if (hasRadar(bx, by) && radCD <= 0) {
      const rx = bx * BLK * TS + 42, ry = by * BLK * TS + 42, kmh = Math.round(sp * .9);
      if (Math.hypot(c.x - rx, c.y - ry) < 38 && kmh >= 145) {
        radCD = 6; radFlash = 1;
        const bon = Math.round((kmh - 130) * 9 * clanCashMult());
        S.cash += bon; save(); beep(980, .1); buzz('heavy');
        say(`РАДАР ${kmh} КМ/Ч · БОНУС +${fmt$(bon)}!`, 2.2);
        if (kmh >= 200 && !RT.COP && !RT.J) { spawnCop(); RT.J = { k: 'chase', ph: 0, t: 25, tx: 1e9, ty: 1e9 }; }
      }
    }

    if (RT.COP) {
      const cop = RT.COP, distC = Math.hypot(c.x - cop.x, c.y - cop.y);
      const ang = Math.atan2(c.y - cop.y, c.x - cop.x);
      let da = ang - cop.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      cop.a += Math.max(-3.2 * dt, Math.min(3.2 * dt, da));
      const cSpd = Math.min(c.mv * .95, 175 + distC * .12);
      cop.x += Math.cos(cop.a) * cSpd * dt; cop.y += Math.sin(cop.a) * cSpd * dt;
      if (distC < 26) {
        cop.caught += dt;
        if (cop.caught > 1.2) {
          const fine = Math.min(S.cash, 600); S.cash -= fine; save();
          endJob(false, 0); say(`ПОЛИЦИЯ ПОЙМАЛА! ШТРАФ -${fmt$(fine)}`, 2.4);
        }
      } else cop.caught = Math.max(0, cop.caught - dt);
    }

    RT.N.forEach((n, k) => {
      n.pos += n.d * n.sp * dt; n.sp = Math.min(n.b, n.sp + 30 * dt);
      const [wx, wy] = np(n), al = n.v ? c.y : c.x;
      if (Math.abs(n.pos - al) > 620) RT.N[k] = npc(false);
      else if (Math.hypot(wx - c.x, wy - c.y) < 26) { hit(Math.hypot(c.vx, c.vy)); c.vx *= .5; c.vy *= .5; n.sp = 8; c.x += (c.x - wx) * .2; c.y += (c.y - wy) * .2; }
    });
    const zt = RT.zb * (sp > 155 ? .82 : 1); RT.zoom += (zt - RT.zoom) * Math.min(1, dt * 3);
    RT.cam.x += (c.x + c.vx * .3 - cv.clientWidth / (2 * RT.zoom) - RT.cam.x) * Math.min(1, dt * 7);
    RT.cam.y += (c.y + c.vy * .3 - cv.clientHeight / (2 * RT.zoom) - RT.cam.y) * Math.min(1, dt * 7);
    jobStep(dt);
  }

  function carTop(x, y, a, L, Wd, col, p, sp, f) {
    const [Lp, n, h, A, B, r, D, E, t] = p, u = v => L / 2 - v / Lp * L;
    m.save(); m.translate(x, y); m.rotate(a);
    if (f && f.hl) { m.globalAlpha = f.isDay ? .06 : .18; m.fillStyle = f.hlc || '#ffe9a8'; m.beginPath(); m.moveTo(L / 2, -Wd * .3); m.lineTo(L / 2 + L * 2.2, -Wd * 1.3); m.lineTo(L / 2 + L * 2.2, Wd * 1.3); m.lineTo(L / 2, Wd * .3); m.fill(); m.globalAlpha = 1; }
    m.fillStyle = 'rgba(0,0,0,.42)'; rrect(m, -L / 2 + 2, -Wd / 2 + 3, L, Wd, 3); m.fill();
    if (f && f.ni) { m.fillStyle = '#5cc8ff'; m.fillRect(-L / 2 - L * .35, -Wd * .18, L * .35, Wd * .36); }
    m.fillStyle = f?.cop ? '#141922' : hsl(col, 0); rrect(m, -L / 2, -Wd / 2, L, Wd, 3); m.fill();
    if (f?.cop) {
      m.fillStyle = '#eef2f7'; m.fillRect(-L * .18, -Wd * .48, L * .36, Wd * .96);
      const fl = Math.floor(RT.T * 10) & 1;
      m.fillStyle = fl ? '#ff2a3a' : '#2a7dff'; m.fillRect(-2, -Wd * .42, 4, Wd * .42);
      m.fillStyle = fl ? '#2a7dff' : '#ff2a3a'; m.fillRect(-2, 0, 4, Wd * .42);
    } else {
      m.fillStyle = hsl(col, 12); m.fillRect(u(A), -Wd * .38, u(5) - u(A), Wd * .76);
      m.fillStyle = '#141d29'; m.fillRect(u(B), -Wd * .4, u(A) - u(B), Wd * .8); m.fillRect(u(E), -Wd * .4, u(D) - u(E), Wd * .8);
      m.fillStyle = hsl(col, -5); m.fillRect(u(D), -Wd * .4, u(B) - u(D), Wd * .8);
    }
    if (sp) { m.fillStyle = '#0d0f14'; m.fillRect(-L / 2 - 2, -Wd / 2, sp >= 2 ? 4 : 2, Wd); }
    m.fillStyle = f?.hlc || '#ffe9a8'; m.fillRect(L / 2 - 3, -Wd * .4, 3, Wd * .22); m.fillRect(L / 2 - 3, Wd * .18, 3, Wd * .22);
    m.fillStyle = f && f.br ? '#ff4545' : '#8c1f1f'; m.fillRect(-L / 2, -Wd * .42, 2.5, Wd * .84);
    m.restore();
  }

  // ===== ОТРИСОВКА РАЗНООБРАЗНЫХ КВАРТАЛОВ ГОРОДА =====
  function drawBlockInterior(bx, by, z, cam, ct, isDay) {
    const bt = blockType(bx, by);
    const ox = ((bx * BLK + 4) * TS - cam.x) * z, oy = ((by * BLK + 4) * TS - cam.y) * z;
    const sz = 9 * TS * z, t = TS * z;
    const h = hs(bx * 3.1 + by * 7.7);

    if (bt === 'parking') {
      // Открытая дрифт-парковка с разметкой и 2–3 припаркованными машинами
      m.fillStyle = isDay ? '#2e343e' : '#1b2029'; m.fillRect(ox, oy, sz, sz);
      m.strokeStyle = 'rgba(235,240,248,.32)'; m.lineWidth = Math.max(1, 1.4 * z);
      for (let k = 1; k < 8; k++) {
        m.beginPath();
        m.moveTo(ox + k * t, oy + t * .4); m.lineTo(ox + k * t, oy + t * 2.1);
        m.moveTo(ox + k * t, oy + sz - t * 2.1); m.lineTo(ox + k * t, oy + sz - t * .4);
        m.stroke();
      }
      m.strokeStyle = 'rgba(217,154,56,.35)'; m.strokeRect(ox + t * 2.6, oy + t * 3.2, t * 3.8, t * 2.6);
      m.fillStyle = 'rgba(217,154,56,.45)'; m.font = `700 ${Math.max(8, Math.round(12 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('DRIFT LOT', ox + sz * .5, oy + sz * .52);
    } else if (bt === 'gas') {
      // АЗС / Пит-стоп с навесом и колонками
      m.fillStyle = isDay ? '#303640' : '#1c212a'; m.fillRect(ox, oy, sz, sz);
      m.strokeStyle = '#37a866'; m.lineWidth = 2; m.strokeRect(ox + t * .6, oy + t * .6, sz - t * 1.2, sz - t * 1.2);
      // Навес АЗС в центре
      m.fillStyle = '#202836'; m.fillRect(ox + t * 2.6, oy + t * 2.8, t * 3.8, t * 3.4);
      m.fillStyle = '#9e2834'; m.fillRect(ox + t * 2.6, oy + t * 2.8, t * 3.8, t * .45);
      m.fillStyle = '#fff'; m.font = `700 ${Math.max(8, Math.round(10 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('PIT / GAS', ox + sz * .5, oy + sz * .52);
    } else if (bt === 'park') {
      // Зелёный парк с дорожками, прудом и деревьями
      m.fillStyle = isDay ? '#2e633c' : '#162b1e'; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = isDay ? '#888f99' : '#3a414d';
      m.fillRect(ox + sz * .44, oy, sz * .12, sz); m.fillRect(ox, oy + sz * .44, sz, sz * .12);
      // Пруд в центре
      m.fillStyle = isDay ? '#2d7ab8' : '#13324d';
      m.beginPath(); m.ellipse(ox + sz * .5, oy + sz * .5, t * 2.2, t * 1.7, 0, 0, 7); m.fill();
      m.strokeStyle = isDay ? '#73b3e3' : '#265378'; m.lineWidth = 2; m.stroke();
      // Деревья по углам
      [[1.2, 1.2], [7.6, 1.4], [1.4, 7.5], [7.5, 7.4], [2.4, 2.2], [6.8, 7.6]].forEach(([tx, ty]) => {
        m.fillStyle = isDay ? '#3f8a52' : '#214d31';
        m.beginPath(); m.arc(ox + tx * t, oy + ty * t, t * .68, 0, 7); m.fill();
      });
    } else if (bt === 'plaza') {
      // Городская площадь с плиткой и фонтаном
      m.fillStyle = isDay ? '#6d7380' : '#2b313d'; m.fillRect(ox, oy, sz, sz);
      m.strokeStyle = 'rgba(255,255,255,.07)'; m.lineWidth = 1;
      for (let k = 1; k < 9; k++) {
        m.beginPath(); m.moveTo(ox + k * t, oy); m.lineTo(ox + k * t, oy + sz);
        m.moveTo(ox, oy + k * t); m.lineTo(ox + sz, oy + k * t); m.stroke();
      }
      m.fillStyle = isDay ? '#3d8bc9' : '#1b476b';
      m.beginPath(); m.arc(ox + sz * .5, oy + sz * .5, t * 1.5, 0, 7); m.fill();
      m.strokeStyle = '#cfd6e0'; m.lineWidth = 2.5; m.stroke();
      m.fillStyle = 'rgba(255,255,255,.5)';
      m.beginPath(); m.arc(ox + sz * .5, oy + sz * .5, t * (.4 + Math.sin(RT.T * 4) * .12), 0, 7); m.fill();
    } else if (bt === 'ind') {
      // Промзона: 2 длинных склада, цветные контейнеры и сквозной проезд
      m.fillStyle = isDay ? '#3a3e45' : '#1a1d24'; m.fillRect(ox, oy, sz, sz);
      const drawWh = (wx, wy, ww, wh, col) => {
        m.fillStyle = col; m.fillRect(wx, wy, ww, wh);
        m.strokeStyle = 'rgba(0,0,0,.35)'; m.lineWidth = 1;
        for (let r = 6; r < wh; r += 8) { m.beginPath(); m.moveTo(wx, wy + r); m.lineTo(wx + ww, wy + r); m.stroke(); }
      };
      drawWh(ox + t * .2, oy + t * .2, t * 3.6, t * 3.6, '#4c3e38');
      drawWh(ox + t * 5.2, oy + t * .2, t * 3.6, t * 3.6, '#394654');
      drawWh(ox + t * .2, oy + t * 5.2, t * 3.6, t * 3.6, '#404a42');
      // Контейнеры
      ['#8c3830', '#2d5780', '#7a7230'].forEach((cc, idx) => {
        m.fillStyle = cc; m.fillRect(ox + t * 5.4, oy + t * (5.4 + idx * 1.1), t * 3.1, t * .82);
      });
    } else if (bt === 'heli') {
      // Современный небоскрёб со стеклянной крышей и вертолётной площадкой H
      const baseC = ct.bldg[Math.floor(h * ct.bldg.length)];
      m.fillStyle = 'rgba(0,0,0,.38)'; m.fillRect(ox + 5 * z, oy + 6 * z, sz, sz);
      m.fillStyle = baseC; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = isDay ? '#3c5675' : '#172333'; m.fillRect(ox + t * .7, oy + t * .7, sz - t * 1.4, sz - t * 1.4);
      m.strokeStyle = '#d99a38'; m.lineWidth = 2; m.beginPath(); m.arc(ox + sz * .5, oy + sz * .5, t * 2.2, 0, 7); m.stroke();
      m.fillStyle = '#d99a38'; m.font = `700 ${Math.max(10, Math.round(24 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('H', ox + sz * .5, oy + sz * .5 + 8 * z);
    } else {
      // Жилой/торговый квартал: несколько разноуровневых крыш, двор и кондиционеры
      m.fillStyle = isDay ? '#4c5461' : '#1d222b'; m.fillRect(ox, oy, sz, sz);
      const b1 = ct.bldg[Math.floor(h * ct.bldg.length)];
      const b2 = ct.bldg[(Math.floor(h * ct.bldg.length) + 1) % ct.bldg.length];
      m.fillStyle = b1; m.fillRect(ox + t * .2, oy + t * .2, t * 4.2, t * 8.6);
      m.fillStyle = b2; m.fillRect(ox + t * 4.8, oy + t * .2, t * 4.0, t * 4.2);
      m.fillStyle = b1; m.fillRect(ox + t * 4.8, oy + t * 4.8, t * 4.0, t * 4.0);
      // Вентиляция / световые окна на крышах
      m.fillStyle = 'rgba(255,255,255,.12)';
      m.fillRect(ox + t * 1.0, oy + t * 1.2, t * 1.2, t * 1.2);
      m.fillRect(ox + t * 1.0, oy + t * 5.6, t * 1.4, t * 1.0);
      m.fillRect(ox + t * 5.6, oy + t * 1.2, t * 1.6, t * 1.2);
      if (!isDay) {
        m.fillStyle = ct.acc; m.globalAlpha = .4;
        m.fillRect(ox + t * .2, oy + t * .2, t * 4.2, 2.5); m.globalAlpha = 1;
      }
    }
  }

  function cityDraw(w, h) {
    const c = RT.C; if (!c) return;
    const z = RT.zoom, cam = RT.cam, dk = curCityDk(c.x, c.y), D = DIST[dk], ct = D.ct;
    const tod = getTimeOfDay(dk, true), isDay = tod === 1;
    const x0 = Math.floor(cam.x / TS), x1 = Math.floor((cam.x + w / z) / TS);
    const y0 = Math.floor(cam.y / TS), y1 = Math.floor((cam.y + h / z) / TS), s = Math.ceil(TS * z) + 1;

    m.fillStyle = isDay ? '#222833' : (tod === 2 ? '#1e1924' : '#090c11');
    m.fillRect(0, 0, w, h);

    // 1. Дороги и тротуары
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const ux = md(tx, BLK), uy = md(ty, BLK), sx = Math.floor((tx * TS - cam.x) * z), sy = Math.floor((ty * TS - cam.y) * z), rx = ux < RW, ry = uy < RW;
      if (rx || ry) {
        m.fillStyle = isDay ? '#353c47' : ct.road; m.fillRect(sx, sy, s, s);
        if (rx && !ry && (uy === RW || uy === BLK - 1)) {
          m.fillStyle = 'rgba(235,240,248,.48)';
          for (let z2 = 2; z2 < s - 2; z2 += 5) m.fillRect(sx + z2, sy + 2, 2.5, s - 4);
        } else if (ry && !rx && (ux === RW || ux === BLK - 1)) {
          m.fillStyle = 'rgba(235,240,248,.48)';
          for (let z2 = 2; z2 < s - 2; z2 += 5) m.fillRect(sx + 2, sy + z2, s - 4, 2.5);
        }
        m.fillStyle = dk === 6 ? '#d99a38' : (isDay ? '#e0b84c' : '#8a7a4a');
        if (rx && !ry && ux === 1 && !(ty & 1)) m.fillRect(sx + (s >> 1) - 1, sy, 2, s);
        if (ry && !rx && uy === 1 && !(tx & 1)) m.fillRect(sx, sy + (s >> 1) - 1, s, 2);
      } else if (ux === RW || ux === BLK - 1 || uy === RW || uy === BLK - 1) {
        m.fillStyle = isDay ? '#6d7582' : (dk === 6 && ((tx + ty) & 1) ? '#8c2b2b' : '#323946');
        m.fillRect(sx, sy, s, s);
        if (!isDay && (ux === RW || ux === BLK - 1) && (uy === RW || uy === BLK - 1)) {
          m.fillStyle = ct.lamp; m.beginPath(); m.arc(sx + s / 2, sy + s / 2, 2, 0, 7); m.fill();
          m.globalAlpha = .11; m.beginPath(); m.arc(sx + s / 2, sy + s / 2, 18 * z, 0, 7); m.fill(); m.globalAlpha = 1;
        }
      }
    }

    // 2. Уникальные кварталы (парковки, парки, площади, АЗС, промзона, хелипады, жилые)
    const P2 = (x, y) => [(x - cam.x) * z, (y - cam.y) * z];
    const bx0 = Math.floor(x0 / BLK), bx1 = Math.floor(x1 / BLK), by0 = Math.floor(y0 / BLK), by1 = Math.floor(y1 / BLK);
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
      drawBlockInterior(bx, by, z, cam, ct, isDay);
      if (hasRadar(bx, by)) {
        const [px, py] = P2(bx * BLK * TS + 42, by * BLK * TS + 42);
        m.strokeStyle = '#4692cc'; m.lineWidth = 2; m.beginPath(); m.arc(px, py, 16 * z, 0, 7); m.stroke();
        m.fillStyle = 'rgba(70,146,204,.18)'; m.beginPath(); m.arc(px, py, 16 * z, 0, 7); m.fill();
        m.fillStyle = '#fff'; m.font = `700 ${Math.max(7, Math.round(8 * z))}px "JetBrains Mono",monospace`; m.textAlign = 'center';
        m.fillText('CAM', px, py + 3);
      }
    }

    // 3. Двойные следы дрифта и густой дым от колёс
    m.fillStyle = 'rgba(6,8,12,.45)';
    c.skid.forEach(k => {
      const [p1, q1] = P2(k.x1, k.y1), [p2, q2] = P2(k.x2, k.y2);
      m.fillRect(p1, q1, 3.2 * z, 3.2 * z);
      m.fillRect(p2, q2, 3.2 * z, 3.2 * z);
    });
    c.smoke.forEach(sm => {
      const [p, q] = P2(sm.x, sm.y);
      m.globalAlpha = Math.max(0, sm.l * .75);
      m.fillStyle = '#d8dee8'; m.beginPath(); m.arc(p, q, sm.r * z, 0, 7); m.fill();
    });
    m.globalAlpha = 1;

    // 4. Цель заказа, трафик, полиция и игрок
    const J = RT.J;
    if (J && J.tx < 1e8) {
      const [p, q] = P2(J.tx, J.ty), pu = 1 + Math.sin(RT.T * 6) * .22, col = J.k === 'taxi' && J.ph === 0 ? '#d99a38' : J.k === 'sprint' ? '#4692cc' : '#4ec27d';
      m.strokeStyle = col; m.lineWidth = 2.5; m.beginPath(); m.arc(p, q, 26 * z * pu, 0, 7); m.stroke();
      m.globalAlpha = .2; m.fillStyle = col; m.beginPath(); m.arc(p, q, 26 * z, 0, 7); m.fill(); m.globalAlpha = 1;
      if (p < 10 || p > w - 10 || q < 54 || q > h - 10) {
        const an = Math.atan2(J.ty - c.y, J.tx - c.x); m.save(); m.translate(Math.max(18, Math.min(w - 18, p)), Math.max(66, Math.min(h - 18, q))); m.rotate(an);
        m.fillStyle = col; m.beginPath(); m.moveTo(11, 0); m.lineTo(-6, -8); m.lineTo(-6, 8); m.fill(); m.restore();
      }
    }
    RT.N.forEach(n => { const [wx, wy] = np(n), [p, q] = P2(wx, wy); if (p > -60 && p < w + 60 && q > -60 && q < h + 60) carTop(p, q, n.v ? (n.d > 0 ? Math.PI / 2 : -Math.PI / 2) : (n.d > 0 ? 0 : Math.PI), 44 * z, 20 * z, COL[n.c], n.p, 0, { hl: 1, isDay }); });
    if (RT.COP) {
      const [cp, cq] = P2(RT.COP.x, RT.COP.y);
      carTop(cp, cq, RT.COP.a, 46 * z, 21 * z, COL[0], CARS[33].p, 0, { hl: 1, cop: 1, isDay });
    }
    const [p0, q0] = P2(c.x, c.y), nit = (c.nit || RT.K.KeyN) && c.n2 > 0, hlc = ['#ffe9a8', '#9be2ff', '#ffe055', '#d93848'][st(S.cur).ext.hl || 0];
    carTop(p0, q0, c.a, CARS[S.cur].len * 9.5 * z, 20 * z, COL[st(S.cur).c], CARS[S.cur].p, st(S.cur).ext.sp, { hl: 1, hlc, br: c.brake || RT.K.Space, ni: nit, isDay });

    if (tod === 2) { m.fillStyle = 'rgba(235,125,55,.11)'; m.fillRect(0, 0, w, h); }
    if (tod === 3) { m.fillStyle = 'rgba(130,155,215,.08)'; m.fillRect(0, 0, w, h); }
    if (D.wet) { m.strokeStyle = 'rgba(155,205,245,.4)'; m.lineWidth = 1; for (let k = 0; k < 70; k++) { const rx = (hs(k * 3) * w + RT.T * 70) % w, ry = (hs(k * 9) * h + RT.T * 420) % h; m.beginPath(); m.moveTo(rx, ry); m.lineTo(rx - 3, ry + 10); m.stroke(); } }
    if (radFlash > 0) { m.fillStyle = `rgba(255,255,255,${radFlash * .45})`; m.fillRect(0, 0, w, h); }
  }

  function startWash(own) {
    if (!RT.C) return; RT.J = null; RT.COP = null;
    const i = own ? S.cur : Math.floor(Math.random() * CARS.length);
    RT.WS = { own, ci: i, col: own ? st(i).c : Math.floor(Math.random() * COL.length), spots: [] };
    for (let k = 0; k < 36; k++) RT.WS.spots.push({ x: .5 + (Math.random() - .5) * .45, y: .5 + (Math.random() - .5) * .45, a: 3 });
    RT.WS.n = RT.WS.spots.length; RT.mode = 'wash';
  }
  function washDraw(w, h) {
    m.fillStyle = '#12161f'; m.fillRect(0, 0, w, h); const L = Math.min(h * .55, w * .78);
    carTop(w / 2, h / 2, -Math.PI / 2, L, L * .46, COL[RT.WS.col], CARS[RT.WS.ci].p, RT.WS.own ? st(RT.WS.ci).ext.sp : 0, { hl: 0 });
    RT.WS.spots.forEach(s => { m.fillStyle = `rgba(96,66,38,${.28 + .2 * s.a})`; m.beginPath(); m.arc(s.x * w, s.y * h, 14, 0, 7); m.fill(); });
  }
  function wipe(e) {
    const WS = RT.WS; if (!WS) return;
    const r = cv.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width, ly = (e.clientY - r.top) / r.height;
    WS.spots = WS.spots.filter(s => { if (Math.hypot(s.x - lx, s.y - ly) < .08) { s.a -= .6; return s.a > 0; } return true; });
    if (!WS.spots.length) {
      const pay = WS.own ? 0 : 380 + Math.round(Math.random() * 220);
      S.cash += pay; if (WS.own) S.shine = 3; save();
      say(WS.own ? 'БЛЕСК: +10% К ПРИЗАМ ×3' : 'ГОТОВО +' + fmt$(pay), 2.2); RT.WS = null; RT.mode = 'city';
    }
  }
  function cityHud(w, h) {
    m.textAlign = 'left'; m.font = '700 11px "JetBrains Mono",monospace';
    if (RT.mode === 'wash') { m.fillStyle = '#e4e8ef'; m.fillText('ТРИ ГРЯЗЬ ПАЛЬЦЕМ · ' + (RT.WS ? Math.round(100 * (1 - RT.WS.spots.length / RT.WS.n)) : 100) + '%', 12, 62); }
    else {
      const c = RT.C, jy = RT.jy, J = RT.J, dk = curCityDk(c.x, c.y), tod = getTimeOfDay(dk, true);
      m.fillStyle = '#eef2f7'; m.fillText(`${DIST[dk].n} · ${TOD_NAMES[tod]}${DIST[dk].wet ? ' · ДОЖДЬ' : ''}`, 12, 56);

      if (S.set.ctl === 'joy' && jy.on) {
        const R2 = 48 * S.set.js; m.globalAlpha = S.set.al; m.strokeStyle = '#d99a38'; m.lineWidth = 2;
        m.beginPath(); m.arc(jy.x0, jy.y0, R2, 0, 7); m.stroke(); m.fillStyle = '#d99a38';
        m.beginPath(); m.arc(jy.x0 + jy.x * R2, jy.y0 + jy.y * R2, 16, 0, 7); m.fill(); m.globalAlpha = 1;
      }

      // Живой HUD дрифта в центре сверху
      if (c.dPts > 15) {
        m.save(); m.textAlign = 'center';
        m.fillStyle = 'rgba(11,15,23,.82)'; rrect(m, w * .5 - 92, 66, 184, 34, 7); m.fill();
        m.strokeStyle = '#d99a38'; m.lineWidth = 1.5; m.stroke();
        m.fillStyle = '#d99a38'; m.font = '700 12px "JetBrains Mono",monospace';
        m.fillText(`DRIFT ${Math.round(c.dPts)}  ×${c.dMul.toFixed(1)}`, w * .5, 81);
        m.fillStyle = '#8b95a6'; m.font = '600 9px "JetBrains Mono",monospace';
        m.fillText(`УГОЛ ${Math.round(c.dAng)}°`, w * .5, 94);
        m.restore();
      }

      const sp = Math.hypot(c.vx, c.vy), tire = Math.round(st(S.cur).tire);
      const yHud = S.set.ctl === 'btn' ? h - 94 : h - 32;
      m.fillStyle = '#d99a38'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillText(`${Math.round(sp * .9)} км/ч`, 14, yHud);
      m.fillStyle = tire < 30 ? '#e05252' : '#cfd6e0'; m.font = '700 9px "JetBrains Mono",monospace';
      m.fillText(`ШИНЫ ${tire}%`, 14, yHud + 12);
      m.fillStyle = '#232a36'; m.fillRect(14, yHud + 17, 92, 5); m.fillStyle = '#4692cc'; m.fillRect(14, yHud + 17, 92 * c.n2, 5);

      if (J) {
        let t = JN[J.k] + ' · ' + Math.max(0, Math.ceil(J.t)) + 'c';
        if (J.k === 'taxi') t += J.ph ? ' · ВЕЗИ ★' + J.r.toFixed(1) : ' · ЗАБЕРИ КЛИЕНТА';
        if (J.k === 'cour') t += ' · ' + (J.ph + 1) + '/3 · ' + Math.round(J.int) + '%';
        if (J.k === 'sprint') t += ' · КП ' + (J.ph + 1) + '/6';
        if (J.k === 'drift') t += ' · ' + Math.round(J.sc) + ' x' + (1 + J.cb * .5).toFixed(1);
        if (J.k === 'chase') t += ' · УЙДИ ОТ КОПОВ!';
        m.fillStyle = J.k === 'chase' ? '#ff6b6b' : '#fff'; m.font = '700 11px "JetBrains Mono",monospace'; m.fillText(t, 12, 74);
      }
    }
    if (RT.toastT > 0) {
      m.textAlign = 'center'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillStyle = '#090b0f'; m.fillText(RT.toast, w / 2 + 1, h * .32 + 1);
      m.fillStyle = '#fff'; m.fillText(RT.toast, w / 2, h * .32);
    }
  }

  // ===== УПРАВЛЕНИЕ ГОРОДОМ (КНОПКИ И ДЖОЙСТИК) =====
  function openOrders() {
    $('#ord').innerHTML = `<div class="card"><h2>ЗАКАЗЫ И СОБЫТИЯ</h2>${[
      ['street', 'УЛИЧНЫЙ ВЫЗОВ (ДРАГ)', 'заезд на трассе района · ' + fmt$(streetBasePrize() * 1.25)],
      ['drift', 'ДРИФТ 60С', 'ищи открытые парковки · бонус клана'],
      ['chase', 'ПОГОНЯ ОТ ПОЛИЦИИ', 'удержись 35 сек от патруля · $2,600'],
      ['taxi', 'ТАКСИ', 'клиент → точка, оплата за аккуратность'],
      ['cour', 'КУРЬЕР', '3 доставки, груз боится ударов · до $850'],
      ['sprint', 'СПРИНТ', '6 контрольных точек · от $1,800'],
      ['washc', 'МОЙКА: КЛИЕНТ', '$380–600 за машину'],
      ['washo', 'МОЙКА: СВОЯ', 'блеск: +10% к призам ×3'],
      ['cancel', 'ОТМЕНИТЬ ЗАКАЗ', '']
    ].map(x => `<button class="b" data-j="${x[0]}" style="justify-content:flex-start;text-align:left;flex-direction:column;align-items:flex-start"><b>${x[1]}</b><span class="m">${x[2]}</span></button>`).join('')}<button class="b" data-j="close">ЗАКРЫТЬ</button></div>`;
    $('#ord').classList.remove('hidden');
  }
  function openDistricts() {
    $('#ord').innerHTML = `<div class="card"><h2>РАЙОНЫ ГОРОДА</h2><button class="b ${S.cityDk === -1 ? 'on' : ''}" data-dk="-1">АВТО-КАРТА (СМЕНА В ПУТИ)</button>${DIST.map((d, k) => `<button class="b ${S.cityDk === k ? 'on' : ''}" data-dk="${k}" style="justify-content:flex-start;text-align:left;flex-direction:column;align-items:flex-start"><b>${d.n} (${TOD_NAMES[d.tod]})</b><span class="m">${d.d}${d.wet ? ' · дождь' : ''}</span></button>`).join('')}<button class="b" data-j="close">ЗАКРЫТЬ</button></div>`;
    $('#ord').classList.remove('hidden');
  }
  $('#ord').addEventListener('click', e => {
    const dkB = e.target.closest('[data-dk]');
    if (dkB) { S.cityDk = +dkB.dataset.dk; save(); $('#ord').classList.add('hidden'); say(S.cityDk < 0 ? 'АВТО-КАРТА' : DIST[S.cityDk].n, 1.4); return; }
    const b = e.target.closest('[data-j]'); if (!b) return;
    const j = b.dataset.j; $('#ord').classList.add('hidden');
    if (j === 'close') return; if (j === 'cancel') { RT.J = null; RT.COP = null; return; }
    if (j === 'washc' || j === 'washo') startWash(j === 'washo'); else startJob(j);
  });
  $('#goCity').addEventListener('click', () => { audio(); enterCity(); });
  $('#bX').onclick = exitCity;
  $('#bT').onclick = () => { S.cityTod = ((S.cityTod || 0) + 1) % 5; save(); say('СВЕТ: ' + TOD_NAMES[S.cityTod], 1.3); };
  $('#bCtl').onclick = () => {
    S.set.ctl = S.set.ctl === 'btn' ? 'joy' : 'btn';
    document.body.classList.toggle('btnctl', S.set.ctl === 'btn');
    save(); say(S.set.ctl === 'btn' ? 'УПРАВЛЕНИЕ: КНОПКИ' : 'УПРАВЛЕНИЕ: ДЖОЙСТИК', 1.4);
  };
  $('#bO').onclick = () => { if (RT.mode === 'city') $('#ord').classList.contains('hidden') ? openOrders() : $('#ord').classList.add('hidden'); };
  $('#bD').onclick = () => { if (RT.mode === 'city') $('#ord').classList.contains('hidden') ? openDistricts() : $('#ord').classList.add('hidden'); };

  const bindCityBtn = (el, prop) => {
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} if (RT.C) RT.C[prop] = true; el.classList.add('pressed'); });
    const up = () => { if (RT.C) RT.C[prop] = false; el.classList.remove('pressed'); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, up));
  };
  bindCityBtn($('#bB'), 'brake');
  bindCityBtn($('#bN'), 'nit');
  bindCityBtn($('#bDr'), 'drf');
  bindCityBtn($('#bG'), 'gasB');
  bindCityBtn($('#bLt'), 'lt');
  bindCityBtn($('#bRt'), 'rt');

  cv.addEventListener('pointerdown', e => {
    if (RT.mode === 'city' && S.set.ctl === 'joy' && RT.jy.id < 0 && (e.clientX < innerWidth / 2) !== !!S.set.flip) {
      RT.jy = { on: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 };
      try { cv.setPointerCapture(e.pointerId); } catch {}
    }
    if (RT.mode === 'wash') wipe(e);
  });
  cv.addEventListener('pointermove', e => {
    if (RT.mode === 'city' && S.set.ctl === 'joy' && e.pointerId === RT.jy.id) {
      const R2 = 48 * S.set.js, dx = e.clientX - RT.jy.x0, dy2 = e.clientY - RT.jy.y0, l = Math.hypot(dx, dy2) || 1, q = Math.min(1, l / R2);
      RT.jy.x = dx / l * q; RT.jy.y = dy2 / l * q;
    }
    if (RT.mode === 'wash' && e.buttons) wipe(e);
  });
  ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, e => {
    if (e.pointerId === RT.jy.id) RT.jy = { on: false, id: -1, x0: 0, y0: 0, x: 0, y: 0 };
  }));

  window.NDR = { draw, cityStep, clearSpr, enterCity };
  start();
})();
