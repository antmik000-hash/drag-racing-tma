(() => {
  'use strict';
  const ND = window.ND;
  const {
    $, cv, m, hs, hsl, fmt$, S, save, st, stats, lvl, RT, say, ui,
    getTimeOfDay, wearTires, tireCost, startRace, streetBasePrize,
    clanDriftMult, clanCashMult, enterGarage, start
  } = ND;
  const { COL, LC, CARS, DIST, DEC_NAMES, TOD_NAMES, trackElevation, trackGripAt } = window.NDData;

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

  // ===== ОТРИСОВКА ГОСНОМЕРА =====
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

    ctx.fillStyle = s === 2 ? '#b9a8ff' : (s === 4 ? '#fff' : '#111');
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

  // ===== ПРОЦЕДУРНЫЙ АСФАЛЬТ =====
  let aspPatDay = null, aspPatNight = null;
  function makeAsphaltTile(dark) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = dark ? '#1a1d2b' : '#2f3545';
    x.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 650; i++) {
      const px = Math.floor(hs(i * 3.7) * 128), py = Math.floor(hs(i * 9.3) * 64);
      const bright = hs(i * 5.1) > .5;
      x.fillStyle = bright
        ? (dark ? 'rgba(195,185,245,.045)' : 'rgba(255,255,255,.07)')
        : (dark ? 'rgba(6,8,16,.24)' : 'rgba(0,0,0,.15)');
      x.fillRect(px, py, 1 + (i % 2), 1);
    }
    x.fillStyle = dark ? 'rgba(0,0,0,.14)' : 'rgba(0,0,0,.08)';
    x.fillRect(0, 14, 128, 12); x.fillRect(0, 42, 128, 12);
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
  let garDrag = { on: false, id: -1, x0: 0, yaw0: 0 };

  function clearSpr() { for (const k in SPR) delete SPR[k]; }
  function rawImg(i) {
    let im = RAWI[i];
    if (!im) {
      im = RAWI[i] = new Image();
      im.onload = () => { im.ok = 1; };
      im.src = 'cars/car_' + String(i + 1).padStart(2, '0') + '.webp';
    }
    return im;
  }

  // ===== ТОЧНАЯ ГЕОМЕТРИЯ КОЛЁС (измерена по исходным картинкам, 39 авто) =====
  // flip=1: спрайт смотрит влево, при загрузке отражается так, чтобы перед был справа.
  // rx/fx — центр заднего/переднего колеса как доля ширины кузова; rr/fr — радиус шины / ширина кузова.
  const CAR_GEO = {"Nissei Skyrunner R-34":{"flip":0,"rx":0.2073,"fx":0.7984,"rr":0.0741,"fr":0.0741},"Toyoda Supreme MK-4":{"flip":0,"rx":0.2166,"fx":0.7969,"rr":0.0721,"fr":0.0728},"Hondo NX-Racer":{"flip":1,"rx":0.2068,"fx":0.7898,"rr":0.0716,"fr":0.0716},"Mazdo RZ-7 Rotary":{"flip":1,"rx":0.2166,"fx":0.8067,"rr":0.0763,"fr":0.0763},"Bayern M3 Coupe GT":{"flip":1,"rx":0.2118,"fx":0.8358,"rr":0.0761,"fr":0.0761},"Ferrara F-40 Corsa":{"flip":0,"rx":0.1943,"fx":0.7644,"rr":0.0762,"fr":0.0762},"Subaro Imprezo WRX":{"flip":0,"rx":0.2056,"fx":0.8013,"rr":0.0729,"fr":0.0718},"Mitsubi Lancer Evo":{"flip":1,"rx":0.203,"fx":0.791,"rr":0.0726,"fr":0.0743},"Porsha 930 Turbo":{"flip":0,"rx":0.2447,"fx":0.7875,"rr":0.0745,"fr":0.0745},"Lamborgin Countax":{"flip":0,"rx":0.1858,"fx":0.78,"rr":0.0721,"fr":0.072},"Chevrolette Camara SS":{"flip":0,"rx":0.2063,"fx":0.8215,"rr":0.0785,"fr":0.0779},"Dodgey Challenger R/T":{"flip":0,"rx":0.2155,"fx":0.8098,"rr":0.0749,"fr":0.0737},"Fordd Mustang Fastback":{"flip":1,"rx":0.2213,"fx":0.8146,"rr":0.0676,"fr":0.066},"Audy Quattro S1":{"flip":1,"rx":0.2309,"fx":0.7795,"rr":0.0748,"fr":0.0755},"Bugati Veyran 16.4":{"flip":0,"rx":0.1688,"fx":0.7901,"rr":0.0821,"fr":0.0801},"Datsin 240Z Fairlady":{"flip":0,"rx":0.2164,"fx":0.8068,"rr":0.0785,"fr":0.0757},"Volkswagon Golf GTI":{"flip":1,"rx":0.175,"fx":0.8019,"rr":0.073,"fr":0.0737},"Mini Cooperr S":{"flip":0,"rx":0.1446,"fx":0.8282,"rr":0.0771,"fr":0.0731},"Jeepa Wrangler 4x4":{"flip":0,"rx":0.2089,"fx":0.8401,"rr":0.0935,"fr":0.0935},"Hondo Civik Type-R":{"flip":1,"rx":0.1621,"fx":0.7948,"rr":0.078,"fr":0.0779},"Chevrolette Corvete C7":{"flip":1,"rx":0.1921,"fx":0.8031,"rr":0.08,"fr":0.0788},"Fordd GT-40 Le Mans":{"flip":0,"rx":0.1842,"fx":0.7681,"rr":0.0797,"fr":0.0792},"Audy R8 V10":{"flip":0,"rx":0.1683,"fx":0.785,"rr":0.0779,"fr":0.0792},"Mercedez AMG GT":{"flip":1,"rx":0.2161,"fx":0.8031,"rr":0.078,"fr":0.0769},"Paganni Zonta R":{"flip":1,"rx":0.1718,"fx":0.7811,"rr":0.0802,"fr":0.0772},"Lara 2101 Classic":{"flip":0,"rx":0.2447,"fx":0.8459,"rr":0.0751,"fr":0.0739},"Lara 2112 Hatch":{"flip":0,"rx":0.1851,"fx":0.8065,"rr":0.076,"fr":0.0754},"Lara Niva 4x4":{"flip":0,"rx":0.2082,"fx":0.8208,"rr":0.0967,"fr":0.0967},"Toyoda Sprinter 86":{"flip":0,"rx":0.229,"fx":0.8069,"rr":0.0707,"fr":0.0719},"Nissei Silvana S-15":{"flip":0,"rx":0.2108,"fx":0.7995,"rr":0.0759,"fr":0.0753},"Nissei Fairlady 350":{"flip":1,"rx":0.1895,"fx":0.82,"rr":0.0781,"fr":0.0781},"Mazdo Roadster MX":{"flip":0,"rx":0.2074,"fx":0.8079,"rr":0.0784,"fr":0.0784},"Hondo S-2K":{"flip":1,"rx":0.2065,"fx":0.8113,"rr":0.0799,"fr":0.0804},"Bayern M5 Sedan":{"flip":1,"rx":0.2076,"fx":0.8204,"rr":0.0684,"fr":0.072},"Mercedez 190 Sport":{"flip":1,"rx":0.2288,"fx":0.8423,"rr":0.0724,"fr":0.0731},"Lexor LF-X":{"flip":1,"rx":0.2003,"fx":0.7994,"rr":0.0781,"fr":0.0794},"Dodgey Viper GTS":{"flip":0,"rx":0.2232,"fx":0.8075,"rr":0.0776,"fr":0.0776},"Pontiak Firebolt TA":{"flip":0,"rx":0.2269,"fx":0.8078,"rr":0.073,"fr":0.0736},"McLaran F-1 GTR":{"flip":0,"rx":0.1373,"fx":0.7812,"rr":0.0767,"fr":0.0767}};

  // ===== АНАЛИЗ КОЛЁС И КОНТУРА (0.00px БИЕНИЯ НА ВСЕХ 40 АВТО) =====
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
          topY[x] = y; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; break;
        }
      }
      for (let y = h - 1; y >= 0; y--) {
        if (d[(y * w + x) * 4 + 3] > 220) {
          botY[x] = y; if (y > maxY) maxY = y; break;
        }
      }
    }
    if (maxX <= minX) { minX = 12; maxX = w - 12; minY = 12; maxY = h - 12; }
    const bw = maxX - minX, bh = maxY - minY;

    const midBots = [];
    for (let x = Math.round(minX + bw * .38); x <= Math.round(minX + bw * .62); x++) if (botY[x] > 0) midBots.push(botY[x]);
    midBots.sort((a, b) => a - b);
    const sillY = midBots.length ? midBots[midBots.length >> 1] : maxY - bh * .1;

    const findWheel = (fA, fB, fPref) => {
      const x0 = Math.max(0, Math.floor(minX + bw * fA)), x1 = Math.min(w - 1, Math.ceil(minX + bw * fB));
      let locMaxY = 0;
      for (let x = x0; x <= x1; x++) if (botY[x] > locMaxY) locMaxY = botY[x];
      if (!locMaxY) locMaxY = maxY;

      const dropTotal = Math.max(4, locMaxY - sillY);
      const cxList = [], rList = [];
      [locMaxY - 2, locMaxY - Math.max(3, Math.round(dropTotal * .3)), locMaxY - Math.max(4, Math.round(dropTotal * .55)), locMaxY - Math.max(5, Math.round(dropTotal * .78))].forEach(lvlY => {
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
          const cx = (bestL + bestR) * .5, halfW = (bestR - bestL) * .5, hSlice = Math.max(1.5, locMaxY - lvlY);
          cxList.push(cx);
          const rEst = (halfW * halfW + hSlice * hSlice) / (2 * hSlice);
          if (rEst > bw * .055 && rEst < bw * .112) rList.push(rEst);
        }
      });

      cxList.sort((a, b) => a - b); rList.sort((a, b) => a - b);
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
      if (wSum > 6) { const comX = sxSum / wSum; if (Math.abs(comX - cx) < r * .28) cx = cx * .35 + comX * .65; }
      return { cx, groundY: locMaxY, r, stockTone: lumCnt ? Math.max(.26, Math.min(.78, lumSum / lumCnt)) : .52 };
    };

    const rw = findWheel(.08, .38, .205), fw = findWheel(.62, .92, .795);
    let wr = Math.max(10, Math.min(bh * .242, (rw.r + fw.r) * .5));
    let groundY = Math.max(rw.groundY, fw.groundY);
    let wx1 = Math.max(minX + bw * .11, Math.min(minX + bw * .34, rw.cx));
    let wx2 = Math.max(minX + bw * .66, Math.min(minX + bw * .89, fw.cx));
    // Если для машины есть измеренная геометрия — она точнее эвристики по силуэту.
    const G = CARS[carIdx] && CAR_GEO[CARS[carIdx].n];
    if (G) {
      wx1 = minX + bw * G.rx; wx2 = minX + bw * G.fx;
      wr = bw * (G.rr + G.fr) * .5;
      const gb = Math.max(botY[Math.round(wx1)] || 0, botY[Math.round(wx2)] || 0);
      if (gb > 0) groundY = gb;
    }
    const wy = groundY - wr;
    const stockTone = (rw.stockTone + fw.stockTone) * .5;

    let roofL = minX + bw * .32, roofR = minX + bw * .62;
    const roofTol = minY + bh * .075;
    for (let x = minX; x <= maxX; x++) if (topY[x] >= 0 && topY[x] <= roofTol) { roofL = x; break; }
    for (let x = maxX; x >= minX; x--) if (topY[x] >= 0 && topY[x] <= roofTol) { roofR = x; break; }

    const rx = Math.min(w - 1, Math.round(minX + bw * .045)), rearTopY = topY[rx] > 0 ? topY[rx] : minY + bh * .42;
    const nx = Math.max(0, Math.round(maxX - bw * .03)), noseY = topY[nx] > 0 ? topY[nx] + bh * .1 : minY + bh * .58;
    const avgBot = (xa, xb, fb) => {
      let s = 0, c = 0;
      for (let x = Math.max(0, Math.round(xa)); x <= Math.min(w - 1, Math.round(xb)); x++) if (botY[x] > 0) { s += botY[x]; c++; }
      return c ? s / c : fb;
    };
    const res = {
      minX, maxX, minY, maxY: groundY, bw, bh, wx1, wx2, wy, wr, stockTone,
      roofL, roofR, rearTopY, noseY, sillY,
      frontBotY: avgBot(wx2 + wr * 1.05, maxX - bw * .02, sillY),
      rearBotY: avgBot(minX + bw * .02, wx1 - wr * 1.05, sillY),
      topY, botY
    };
    GEO[carIdx] = res;
    return res;
  }

  // ===== ВИНИЛЫ, ДИСКИ И ЭКСТЕРЬЕР =====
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
    const pal = [stockPal, ['#edf2f9', '#8a94a6'], ['#dae1eb', '#757e8f'], ['#f5c852', '#946c12'], ['#ffffff', '#94aec9'], ['#2a303d', '#12151c']][style] || stockPal;

    const rimG = x.createLinearGradient(cx - rr, cy - rr, cx + rr, cy + rr);
    rimG.addColorStop(0, pal[0]); rimG.addColorStop(1, pal[1]);
    x.strokeStyle = rimG; x.lineWidth = Math.max(2, rr * .135);
    x.beginPath(); x.arc(cx, cy, rr * .83, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1;
    x.beginPath(); x.arc(cx, cy, rr * .75, 0, 7); x.stroke();

    x.strokeStyle = rimG; x.lineCap = 'round';
    if (style === 0) {
      x.lineWidth = Math.max(1.8, rr * .115);
      for (let k = 0; k < 7; k++) { const a = k * Math.PI * 2 / 7; x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .22, cy + Math.sin(a) * rr * .22); x.lineTo(cx + Math.cos(a) * rr * .79, cy + Math.sin(a) * rr * .79); x.stroke(); }
    } else if (style === 1 || style === 3) {
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 2 / 5;
        x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = Math.max(3.4, rr * .22);
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .2, cy + Math.sin(a) * rr * .2); x.lineTo(cx + Math.cos(a) * rr * .78, cy + Math.sin(a) * rr * .78); x.stroke();
        x.strokeStyle = rimG; x.lineWidth = Math.max(2.2, rr * .16);
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .2, cy + Math.sin(a) * rr * .2); x.lineTo(cx + Math.cos(a) * rr * .78, cy + Math.sin(a) * rr * .78); x.stroke();
      }
    } else if (style === 2) {
      x.lineWidth = Math.max(1.3, rr * .085);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .24, cy + Math.sin(a) * rr * .24); x.lineTo(cx + Math.cos(a - .19) * rr * .78, cy + Math.sin(a - .19) * rr * .78);
        x.moveTo(cx + Math.cos(a) * rr * .24, cy + Math.sin(a) * rr * .24); x.lineTo(cx + Math.cos(a + .19) * rr * .78, cy + Math.sin(a + .19) * rr * .78); x.stroke();
      }
    } else if (style === 4) {
      x.lineWidth = Math.max(1.7, rr * .1);
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3;
        x.beginPath(); x.moveTo(cx + Math.cos(a - .09) * rr * .24, cy + Math.sin(a - .09) * rr * .24); x.lineTo(cx + Math.cos(a - .06) * rr * .78, cy + Math.sin(a - .06) * rr * .78);
        x.moveTo(cx + Math.cos(a + .09) * rr * .24, cy + Math.sin(a + .09) * rr * .24); x.lineTo(cx + Math.cos(a + .06) * rr * .78, cy + Math.sin(a + .06) * rr * .78); x.stroke();
      }
    } else {
      const ag = x.createRadialGradient(cx, cy, rr * .12, cx, cy, rr * .78);
      ag.addColorStop(0, '#2c3340'); ag.addColorStop(1, '#12161e');
      x.fillStyle = ag; x.beginPath(); x.arc(cx, cy, rr * .76, 0, 7); x.fill();
      x.strokeStyle = '#6f798c'; x.lineWidth = Math.max(1.2, rr * .065);
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * .42, cy + Math.sin(a) * rr * .42); x.lineTo(cx + Math.cos(a + .22) * rr * .72, cy + Math.sin(a + .22) * rr * .72); x.stroke(); }
      x.strokeStyle = '#b9a8ff'; x.lineWidth = 1.3; x.beginPath(); x.arc(cx, cy, rr * .36, 0, 7); x.stroke();
    }

    x.fillStyle = '#181d26'; x.beginPath(); x.arc(cx, cy, rr * .25, 0, 7); x.fill();
    x.fillStyle = '#e2e8f0';
    for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; x.beginPath(); x.arc(cx + Math.cos(a) * rr * .145, cy + Math.sin(a) * rr * .145, Math.max(1, rr * .04), 0, 7); x.fill(); }
    x.fillStyle = style === 0 ? '#9aa4b4' : '#b9a8ff'; x.beginPath(); x.arc(cx, cy, rr * .072, 0, 7); x.fill();
    return c;
  }

  function drawHDExterior(x, M, ext, carType) {
    const { minX, maxX, minY, bw, bh, wx1, wx2, wr, roofL, roofR, rearTopY, noseY, sillY, frontBotY, rearBotY, topY } = M;
    const isHatchOrSuv = carType === 'h' || carType === 'u';

    if (ext.kit > 0) {
      const fh = Math.max(3, bh * .04), sy = sillY - 1, fy = frontBotY - 1, ry = rearBotY - 1;
      const carb = x.createLinearGradient(0, sy - 2, 0, sy + fh + 2);
      carb.addColorStop(0, '#363e4f'); carb.addColorStop(.5, '#191e27'); carb.addColorStop(1, '#0b0e13');
      const fStart = wx2 + wr * 1.04, fExt = ext.kit >= 2 ? bw * .032 : bw * .015;
      if (maxX + fExt > fStart + 4) {
        x.fillStyle = carb; x.beginPath(); x.moveTo(fStart, fy); x.lineTo(maxX + fExt, fy + (ext.kit >= 2 ? 1 : 0)); x.lineTo(maxX + fExt - 2, fy + fh); x.lineTo(fStart + 1, fy + fh); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(fStart + 1, fy, maxX + fExt - fStart - 2, 1);
      }
      const sX1 = wx1 + wr * 1.08, sX2 = wx2 - wr * 1.08;
      if (sX2 > sX1 + 10) {
        x.fillStyle = carb; x.beginPath(); x.moveTo(sX1, sy); x.lineTo(sX2, sy); x.lineTo(sX2 - 2, sy + fh); x.lineTo(sX1 + 2, sy + fh); x.closePath(); x.fill();
      }
      const rEnd = wx1 - wr * 1.06;
      if (rEnd > minX + 4) {
        x.fillStyle = carb; x.beginPath(); x.moveTo(minX - bw * .01, ry - 1); x.lineTo(rEnd, ry); x.lineTo(rEnd - 1, ry + fh); x.lineTo(minX, ry + fh - 1); x.closePath(); x.fill();
      }
      if (ext.kit >= 2) {
        x.strokeStyle = '#d4dce8'; x.lineWidth = 1.3;
        x.beginPath(); x.moveTo(maxX + fExt * .5, fy + 1); x.lineTo(maxX - bw * .018, fy - bh * .07); x.stroke();
      }
      if (ext.kit === 3) {
        x.fillStyle = '#b9a8ff';
        if (maxX + fExt > fStart + 4) x.fillRect(fStart + 1, fy + fh - 1.5, maxX + fExt - fStart - 3, 1.5);
        if (sX2 > sX1 + 10) x.fillRect(sX1 + 2, sy + fh - 1.5, sX2 - sX1 - 4, 1.5);
      }
    }
    if (ext.sp > 0) {
      const anchorX = isHatchOrSuv ? roofL + bw * .02 : minX + bw * .045;
      const anchorY = isHatchOrSuv ? (topY[Math.round(anchorX)] || minY + 6) : rearTopY;
      const wg = (yTop, yBot) => { const g1 = x.createLinearGradient(0, yTop, 0, yBot); g1.addColorStop(0, '#4c566a'); g1.addColorStop(1, '#0c0f14'); return g1; };
      if (ext.sp === 1) {
        x.fillStyle = wg(anchorY - 7, anchorY + 2);
        x.beginPath(); x.moveTo(anchorX - bw * .036, anchorY - bh * .046); x.quadraticCurveTo(anchorX + bw * .02, anchorY - bh * .02, anchorX + bw * .072, anchorY + 1); x.lineTo(anchorX + bw * .068, anchorY + 4); x.lineTo(anchorX - bw * .026, anchorY + 1); x.closePath(); x.fill();
      } else if (ext.sp === 2) {
        x.fillStyle = '#171b24'; x.fillRect(anchorX + bw * .005, anchorY - bh * .1, bw * .02, bh * .11);
        x.fillStyle = wg(anchorY - bh * .135, anchorY - bh * .075);
        x.beginPath(); x.moveTo(anchorX - bw * .046, anchorY - bh * .13); x.lineTo(anchorX + bw * .08, anchorY - bh * .095); x.lineTo(anchorX + bw * .074, anchorY - bh * .07); x.lineTo(anchorX - bw * .052, anchorY - bh * .095); x.closePath(); x.fill();
      } else if (ext.sp === 3) {
        x.strokeStyle = '#9aa4b6'; x.lineWidth = Math.max(2, bw * .01);
        x.beginPath(); x.moveTo(anchorX + bw * .022, anchorY + 2); x.lineTo(anchorX + bw * .002, anchorY - bh * .2); x.stroke();
        x.fillStyle = wg(anchorY - bh * .235, anchorY - bh * .165);
        x.beginPath(); x.moveTo(anchorX - bw * .06, anchorY - bh * .23); x.lineTo(anchorX + bw * .085, anchorY - bh * .18); x.lineTo(anchorX + bw * .08, anchorY - bh * .158); x.lineTo(anchorX - bw * .066, anchorY - bh * .19); x.closePath(); x.fill();
        x.fillStyle = '#141821'; x.strokeStyle = '#b9a8ff'; x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(anchorX - bw * .07, anchorY - bh * .25); x.lineTo(anchorX - bw * .018, anchorY - bh * .232); x.lineTo(anchorX - bw * .028, anchorY - bh * .142); x.lineTo(anchorX - bw * .075, anchorY - bh * .162); x.closePath(); x.fill(); x.stroke();
      } else if (ext.sp === 4) {
        x.fillStyle = wg(anchorY - bh * .075, anchorY);
        x.beginPath(); x.moveTo(anchorX - bw * .088, anchorY - bh * .062); x.lineTo(anchorX + bw * .058, anchorY - bh * .005); x.lineTo(anchorX + bw * .054, anchorY + bh * .02); x.lineTo(anchorX - bw * .092, anchorY - bh * .028); x.closePath(); x.fill();
        const px = minX - bw * .046, py = rearBotY - bh * .185;
        x.fillStyle = '#1b202b'; x.fillRect(px, py, bw * .05, bh * .095);
        x.strokeStyle = '#d99a38'; x.lineWidth = 1.3; x.strokeRect(px, py, bw * .05, bh * .095);
      }
    }
    if (ext.hood === 2) {
      const hx0 = Math.round(roofR + bw * .09), hx1 = Math.round(maxX - bw * .08);
      if (hx1 > hx0 + 14) for (let k = 0; k < 3; k++) {
        const vx = Math.round(hx0 + (hx1 - hx0) * (.2 + k * .25)), vy = (topY[vx] > 0 ? topY[vx] : minY + bh * .42) + 4;
        x.fillStyle = '#0c0f14'; x.fillRect(vx, vy, bw * .028, 4);
      }
    } else if (ext.hood === 3) {
      if (carType === 'u') {
        x.strokeStyle = '#252c38'; x.lineWidth = 2; x.strokeRect(roofL + 4, minY - 7, Math.max(20, roofR - roofL - 8), 5);
        x.fillStyle = '#fff3c4'; x.fillRect(roofR - 4, minY - 8, 5, 4);
      } else {
        const hx = Math.round(roofR + (maxX - roofR) * .36), hy = (topY[hx] > 0 ? topY[hx] : minY + bh * .4) + 2;
        const hw = bw * .082, hh = bh * .1;
        const bg = x.createLinearGradient(hx, hy - hh, hx, hy); bg.addColorStop(0, '#fff'); bg.addColorStop(.5, '#99a3b5'); bg.addColorStop(1, '#2a303d');
        x.fillStyle = bg; rrect(x, hx, hy - hh, hw, hh, 3); x.fill();
        x.fillStyle = '#9e2834'; x.beginPath(); x.ellipse(hx + hw * .88, hy - hh * .5, hw * .14, hh * .32, 0, 0, 7); x.fill();
      }
    }
    if (ext.exh > 0) {
      const ex = minX - bw * .03, ey = rearBotY - bh * .085, ew = bw * .046, eh = ext.exh === 2 ? bh * .076 : bh * .046;
      const eg = x.createLinearGradient(ex, ey, ex + ew, ey);
      if (ext.exh === 1) { eg.addColorStop(0, '#4692cc'); eg.addColorStop(.45, '#b9a8ff'); eg.addColorStop(1, '#cfd6e0'); }
      else if (ext.exh === 3) { eg.addColorStop(0, '#d99a38'); eg.addColorStop(1, '#586273'); }
      else { eg.addColorStop(0, '#f4f7fc'); eg.addColorStop(1, '#323a48'); }
      x.fillStyle = eg; x.fillRect(ex, ey, ew, eh);
    }
    if (ext.hl > 0) {
      const hc = ['', '#9be2ff', '#ffe055', '#d93848'][ext.hl];
      const fx = maxX - bw * .03, fy = noseY, fr = bw * .04;
      const hg = x.createRadialGradient(fx, fy, 1, fx, fy, fr);
      hg.addColorStop(0, hc); hg.addColorStop(.55, hc); hg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = hg; x.beginPath(); x.arc(fx, fy, fr, 0, 7); x.fill();
    }
  }

  function sprite(i, ci, extObj, isPlayer) {
    const im = rawImg(i); if (!im.ok) return null;
    const lv = isPlayer ? (S.liv[i] || {}) : {};
    const ext = extObj || { rim: 0, sp: 0, tint: 0, hl: 0, kit: 0, exh: 0, hood: 0, low: 0, neo: 0 };
    const k = i + '_' + ci + '_' + (isPlayer ? JSON.stringify(lv) : '') + '_' + JSON.stringify(ext);
    if (SPR[k]) return SPR[k];
    if (Object.keys(SPR).length > 55) for (const q in SPR) delete SPR[q];

    const cw = 480, ch = Math.max(40, Math.round(cw * im.naturalHeight / im.naturalWidth)), pad = Math.round(cw * .1);
    const cn = document.createElement('canvas'); cn.width = cw + pad * 2; cn.height = ch + pad * 2;
    const x = cn.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    const GG = CAR_GEO[CARS[i].n];
    if (GG && GG.flip) { x.save(); x.translate(cn.width, 0); x.scale(-1, 1); x.drawImage(im, pad, pad, cw, ch); x.restore(); }
    else x.drawImage(im, pad, pad, cw, ch);

    const M = analyzeSprite(cn, i);
    const imgD = x.getImageData(0, 0, cn.width, cn.height), a = imgD.data;
    const c = COL[ci % COL.length], th = c[0] / 360, ts = c[1] / 100, tl = c[2] / 100, neu = c[1] < 12;
    const cw2 = cn.width, ch2 = cn.height, origLum = new Float32Array(cw2 * ch2);

    for (let y = 0; y < ch2; y++) for (let px = 0; px < cw2; px++) {
      const idx = y * cw2 + px, p4 = idx * 4; if (a[p4 + 3] < 16) continue;
      const r = a[p4] / 255, g2 = a[p4 + 1] / 255, b = a[p4 + 2] / 255;
      const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) * .5, dd = mx - mn;
      origLum[idx] = l;
      if (dd >= .1) {
        const s = dd / (1 - Math.abs(2 * l - 1));
        let h;
        if (mx === r) h = ((g2 - b) / dd + 6) % 6; else if (mx === g2) h = (b - r) / dd + 2; else h = (r - g2) / dd + 4;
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
      const lowDrop = ((c.ext?.low || 0) * .0075 + (c.susLv || 0) * .0012 + (c.rideH || 0) * .003) * w;
      const bouncePx = (c.bounce || 0) * (w / 240), pitch = c.pitch || 0;
      const yawScale = c.yaw != null ? Math.cos(c.yaw) : 1;
      const absYaw = Math.max(.14, Math.abs(yawScale)), dir = yawScale >= 0 ? 1 : -1;

      m.save();
      // Интерактивное вращение машины в гараже вокруг оси по центру платформы
      if (c.yaw != null && Math.abs(c.yaw) > .01) {
        const cx = baseX + w * .5;
        m.translate(cx, gy); m.scale(dir * absYaw, 1); m.translate(-cx, -gy);
      }

      const neoCols = ['', 'rgba(168,85,247,.48)', 'rgba(70,180,245,.45)', 'rgba(210,48,68,.45)', 'rgba(240,175,55,.45)', 'rgba(55,195,115,.45)'];
      if (c.ext?.neo) {
        const ng = m.createRadialGradient(baseX + w * .5, gy + 1, w * .08, baseX + w * .5, gy + 1, w * .52);
        ng.addColorStop(0, neoCols[c.ext.neo]); ng.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = ng; m.beginPath(); m.ellipse(baseX + w * .5, gy + 2, w * .52, Math.max(6, w * .065), 0, 0, 7); m.fill();
      }
      const sh = m.createRadialGradient(baseX + w * .5, gy + 1, w * .12, baseX + w * .5, gy + 1, w * .49);
      sh.addColorStop(0, 'rgba(0,0,0,.8)'); sh.addColorStop(.7, 'rgba(0,0,0,.38)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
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
        m.fillStyle = gr; m.beginPath(); m.moveTo(hx, hy - 3); m.lineTo(hx + w * .68, hy - w * .085); m.lineTo(hx + w * .68, hy + w * .065); m.lineTo(hx, hy + 4); m.closePath(); m.fill();
      }
      if (c.chute && c.v > 3) {
        const tx = ox + sp.M.minX * sc, ty = oy + (sp.M.rearBotY - sp.M.bh * .14) * sc, chL = w * .42;
        m.strokeStyle = '#cfd6e0'; m.lineWidth = 1.2;
        m.beginPath(); m.moveTo(tx, ty); m.lineTo(tx - chL, ty - w * .06); m.moveTo(tx, ty); m.lineTo(tx - chL, ty + w * .06); m.stroke();
        m.fillStyle = '#b9a8ff'; m.beginPath(); m.arc(tx - chL, ty, w * .075, Math.PI * .5, Math.PI * 1.5); m.fill();
      }
      if (c.flame) {
        const fx = ox + sp.M.minX * sc - 2, fy = oy + (sp.M.rearBotY - sp.M.bh * .08) * sc, fl = w * (.06 + Math.random() * .09);
        const fg = m.createLinearGradient(fx, fy, fx - fl, fy);
        fg.addColorStop(0, '#fff'); fg.addColorStop(.4, c.nit ? '#5cc8ff' : '#ff9a33'); fg.addColorStop(1, 'rgba(255,80,0,0)');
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
        m.save(); m.translate(cx, cy); m.rotate(spin); m.imageSmoothingEnabled = true;
        m.drawImage(sp.rim, -wDraw * .5, -wDraw * .5, wDraw, wDraw);
        if (fastBlur) { m.strokeStyle = 'rgba(255,255,255,.22)'; m.lineWidth = Math.max(1.2, wDraw * .08); m.beginPath(); m.arc(0, 0, wDraw * .32, 0, 7); m.stroke(); }
        m.restore();
        if ((c.brkLv || 0) > 0) {
          m.save(); m.translate(cx, cy); m.fillStyle = c.brkLv >= 4 ? '#f0c44d' : '#a82632';
          rrect(m, -wDraw * .34, -wDraw * .16, wDraw * .14, wDraw * .32, 2); m.fill(); m.restore();
        }
      };
      drawW(sp.M.wx1); drawW(sp.M.wx2);
      m.restore();
      m.restore();
    });
    CQ.length = 0;
  }

  // ===== ГАРАЖ ПО РЕФЕРЕНСУ (ФИОЛЕТОВЫЙ НЕОН GARAGE, ПОЛКИ, КРАСНАЯ ТУМБА, ПОДИУМ) =====
  function buildWorkshopCanvas(w, h, isDyno) {
    const oc = document.createElement('canvas'); oc.width = Math.round(w * 2); oc.height = Math.round(h * 2);
    const x = oc.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0);
    const flY = h * .76;

    const wallG = x.createLinearGradient(0, 0, 0, flY);
    wallG.addColorStop(0, '#0c0f1a'); wallG.addColorStop(.55, '#191f33'); wallG.addColorStop(1, '#121626');
    x.fillStyle = wallG; x.fillRect(0, 0, w, flY);

    // Кирпич и бетонные швы
    x.strokeStyle = 'rgba(185,168,255,.045)'; x.lineWidth = 1;
    for (let r = 0; r < 14; r++) {
      const y = h * .1 + r * (flY - h * .1) / 14;
      x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke();
      const off = (r & 1) ? 14 : 0;
      for (let px = off; px < w; px += 28) { x.beginPath(); x.moveTo(px, y); x.lineTo(px, y + 10); x.stroke(); }
    }
    // Потолочные балки
    x.fillStyle = '#0d101b'; x.fillRect(0, 0, w, h * .095);
    x.strokeStyle = '#282f4a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, h * .095); x.lineTo(w, h * .095); x.stroke();

    if (!isDyno) {
      // Центральный стеллаж и синий верстак с инструментами
      x.fillStyle = '#151a2b'; x.fillRect(w * .17, h * .34, w * .2, flY - h * .34);
      x.strokeStyle = '#2d3552'; x.strokeRect(w * .17, h * .34, w * .2, flY - h * .34);
      for (let s = 0; s < 3; s++) {
        const sy = h * (.42 + s * .1);
        x.fillStyle = '#28314d'; x.fillRect(w * .175, sy, w * .19, 3);
        x.fillStyle = s % 2 ? '#4692cc' : '#8c6cf0'; x.fillRect(w * .19 + s * 10, sy - 9, 10, 9);
        x.fillStyle = '#9e2834'; x.fillRect(w * .26, sy - 7, 12, 7);
      }
      // Большой синий верстак и перфопанель справа (как на 3670.png)
      x.fillStyle = '#1a2238'; x.fillRect(w * .45, h * .44, w * .38, flY - h * .44);
      x.strokeStyle = '#36446b'; x.strokeRect(w * .45, h * .44, w * .38, flY - h * .44);
      x.fillStyle = '#253559'; x.fillRect(w * .45, h * .55, w * .38, flY - h * .55);
      // Ключи на стене
      x.strokeStyle = '#aeb9d1'; x.lineWidth = 1.6;
      for (let k = 0; k < 6; k++) {
        const tx = w * (.48 + k * .032);
        x.beginPath(); x.moveTo(tx, h * .46); x.lineTo(tx, h * (.51 + (k % 2) * .02)); x.stroke();
      }
      // Красная тумба инструментов справа
      const cg = x.createLinearGradient(w * .85, 0, w * .97, 0);
      cg.addColorStop(0, '#9e2834'); cg.addColorStop(1, '#5e151d');
      x.fillStyle = cg; x.fillRect(w * .85, h * .48, w * .12, flY - h * .48);
      for (let k = 0; k < 5; k++) {
        const dy2 = h * (.5 + k * .05);
        x.strokeStyle = '#2d080c'; x.strokeRect(w * .856, dy2, w * .108, h * .04);
        x.fillStyle = '#dce2f0'; x.fillRect(w * .88, dy2 + 2, w * .06, 2);
      }
      // Неоновая вывеска GARAGE (фиолетово-сиреневая как на референсе!)
      const nx = w * .52, ny = h * .18, nw = w * .26, nh = h * .14;
      const ng = x.createRadialGradient(nx + nw * .5, ny + nh * .5, 4, nx + nw * .5, ny + nh * .5, nw * .9);
      ng.addColorStop(0, 'rgba(180,120,255,.32)'); ng.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = ng; x.fillRect(nx - 30, ny - 20, nw + 60, nh + 50);
      x.fillStyle = '#130e24'; rrect(x, nx, ny, nw, nh, 5); x.fill();
      x.strokeStyle = '#c084fc'; x.lineWidth = 2; x.stroke();
      x.fillStyle = '#f0abfc'; x.font = `700 ${Math.max(10, Math.round(w * .036))}px "JetBrains Mono",monospace`;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GARAGE', nx + nw * .5, ny + nh * .54);
    } else {
      for (let py = h * .13; py < flY - 12; py += 16) for (let px = w * .04; px < w * .96; px += 22) {
        x.fillStyle = ((px + py) & 1) ? '#15192b' : '#1b2036'; x.fillRect(px, py, 18, 13);
      }
      x.fillStyle = '#222840'; x.fillRect(w * .84, h * .46, w * .12, flY - h * .46);
      x.strokeStyle = '#b9a8ff'; x.lineWidth = 1.5; x.strokeRect(w * .84, h * .46, w * .12, flY - h * .46);
    }

    // Потолочные неоновые лампы
    [w * .35, w * .68].forEach(lx => {
      const cone = x.createRadialGradient(lx, h * .09, 4, lx, h * .52, w * .38);
      cone.addColorStop(0, isDyno ? 'rgba(155,215,255,.18)' : 'rgba(205,190,255,.17)');
      cone.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = cone; x.fillRect(0, h * .08, w, h * .8);
      x.fillStyle = '#e9e4ff'; x.fillRect(lx - w * .07, h * .085, w * .14, 3);
    });

    // Полированный пол мастерской + круг поворотного подиума
    const fl = x.createLinearGradient(0, flY, 0, h);
    fl.addColorStop(0, '#1a1f30'); fl.addColorStop(.5, '#121624'); fl.addColorStop(1, '#0a0c14');
    x.fillStyle = fl; x.fillRect(0, flY, w, h - flY);
    x.strokeStyle = 'rgba(185,168,255,.16)'; x.lineWidth = 1.5;
    x.beginPath(); x.ellipse(w * .5, h * .835, w * .38, h * .08, 0, 0, 7); x.stroke();
    return oc;
  }

  function drawGarageOrDyno(w, h, isDyno) {
    const key = Math.round(w) + '_' + Math.round(h) + '_' + (isDyno ? 1 : 0);
    if (bgKey !== key || !bgCache) { bgCache = buildWorkshopCanvas(w, h, isDyno); bgKey = key; }
    m.drawImage(bgCache, 0, 0, w, h);

    if (isDyno) {
      const dy = RT.dy, ry = h * .815;
      m.fillStyle = '#080a0f'; m.fillRect(w * .19, ry - 4, w * .62, 14);
      m.strokeStyle = '#384060'; m.strokeRect(w * .19, ry - 4, w * .62, 14);
      [w * .33, w * .67].forEach(rx => {
        const rg = m.createLinearGradient(0, ry - 2, 0, ry + 8);
        rg.addColorStop(0, '#9aa6ba'); rg.addColorStop(.5, '#495366'); rg.addColorStop(1, '#1c212b');
        m.fillStyle = rg; m.fillRect(rx - w * .065, ry - 2, w * .13, 10);
        m.fillStyle = 'rgba(255,255,255,.3)';
        const off = ((dy.spin * 9) % 10 + 10) % 10;
        for (let k = -3; k <= 3; k++) m.fillRect(rx + k * 9 + (off - 5) * .6, ry - 1, 2.5, 8);
      });
      m.strokeStyle = '#b9a8ff'; m.lineWidth = 2;
      m.beginPath(); m.moveTo(w * .15, h * .84); m.lineTo(w * .26, h * .74); m.moveTo(w * .85, h * .84); m.lineTo(w * .74, h * .74); m.stroke();
      const fx = w * .9, fy = h * .61, fr = h * .095;
      m.fillStyle = '#0b0e14'; m.beginPath(); m.arc(fx, fy, fr, 0, 7); m.fill();
      m.strokeStyle = '#4ea3e0'; m.lineWidth = 2.2;
      for (let k = 0; k < 5; k++) {
        const a = RT.T * (dy.run ? 28 : 4) + k * Math.PI * 2 / 5;
        m.beginPath(); m.moveTo(fx, fy); m.lineTo(fx + Math.cos(a) * fr * .9, fy + Math.sin(a) * fr * .9); m.stroke();
      }
      m.fillStyle = '#0a0e18'; m.fillRect(w * .04, h * .18, w * .21, h * .22);
      m.strokeStyle = '#4c4673'; m.lineWidth = 1.5; m.strokeRect(w * .04, h * .18, w * .21, h * .22);
      m.fillStyle = '#4ec27d'; m.font = `700 ${Math.max(8, Math.round(w * .018))}px "JetBrains Mono",monospace`;
      m.textAlign = 'left'; m.fillText('DYNOJET PRO', w * .052, h * .245);
      m.fillStyle = '#b9a8ff'; m.fillText(`RPM  ${Math.round(dy.rpm)}`, w * .052, h * .31);
      m.fillStyle = '#4ea3e0'; m.fillText(`BST  +${dy.boost.toFixed(2)}b`, w * .052, h * .37);
    }
  }

  // ===== ТРАССЫ ДРАГ-ЗАЕЗДОВ С РЕЛЬЕФОМ (КОЧКИ, ВОЛНЫ, РАЗНОЕ ПОКРЫТИЕ) =====
  const SKY_TOD = {
    1: ['#2e6eb8', '#68a9e3', '#cbe5fa'],
    2: ['#1e1638', '#99434e', '#f0a657'],
    3: ['#1b2242', '#5b5b8c', '#eba999'],
    4: ['#090b18', '#151933', '#2a244a']
  };

  function drawSakura(x, yb, hScale) {
    m.strokeStyle = '#2d1c2e'; m.lineWidth = 3;
    m.beginPath(); m.moveTo(x, yb); m.lineTo(x + 2, yb - hScale * .75); m.stroke();
    m.fillStyle = '#e879c6';
    m.beginPath(); m.arc(x + 2, yb - hScale * .85, hScale * .38, 0, 7); m.arc(x - 7, yb - hScale * .72, hScale * .28, 0, 7); m.arc(x + 11, yb - hScale * .72, hScale * .28, 0, 7); m.fill();
    m.fillStyle = '#fbcfe8'; m.beginPath(); m.arc(x + 4, yb - hScale * .92, hScale * .18, 0, 7); m.fill();
  }

  function drawRaceBG(w, h, camM, dk, tod, wet, meV) {
    const D = DIST[dk] || DIST[0], biome = D.biome, isNight = tod === 4, isDay = tod === 1;
    const roadTop = h * .59, roadBot = h * .905, ppm = w / 18.5;
    const toX = xm => w * .52 + (xm - camM) * ppm;
    const skyPal = SKY_TOD[tod] || SKY_TOD[4];

    // 1. Небо
    const skyG = m.createLinearGradient(0, 0, 0, roadTop);
    skyG.addColorStop(0, skyPal[0]); skyG.addColorStop(.58, skyPal[1]); skyG.addColorStop(1, skyPal[2]);
    m.fillStyle = skyG; m.fillRect(0, 0, w, roadTop);

    if (isNight) {
      m.fillStyle = 'rgba(235,230,255,.72)';
      for (let k = 0; k < 36; k++) if (hs(k + RT.T * .4) > .3) m.fillRect(hs(k) * w, hs(k + 9) * h * .34, 1.5, 1.5);
    }
    const sx = w * .78, sy = h * (tod === 2 ? .40 : .19), sr = h * (tod === 2 ? .11 : .07);
    const sg = m.createRadialGradient(sx, sy, sr * .2, sx, sy, sr * 3);
    sg.addColorStop(0, isNight ? 'rgba(205,185,255,.32)' : 'rgba(255,230,175,.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = sg; m.beginPath(); m.arc(sx, sy, sr * 3, 0, 7); m.fill();
    m.fillStyle = isNight ? '#ede4ff' : '#fff4d4'; m.beginPath(); m.arc(sx, sy, sr, 0, 7); m.fill();

    // 2. Фон биома
    const sil1 = isDay ? '#4c6582' : '#1b1d36', sil2 = isDay ? '#2e4157' : '#111326';
    const drawCityLayer = (sp, yb, mh, xh, col, win, sd) => {
      const step = w * .068, off = camM * sp, i0 = Math.floor(off / step) - 1;
      for (let i = i0; i < i0 + w / step + 3; i++) {
        const x = i * step - off, hh = (mh + hs(i + sd) * (xh - mh)) * h, bw = step * (.72 + hs(i * 3 + sd) * .24);
        m.fillStyle = col; m.fillRect(x, yb - hh, bw, hh);
        if (win) {
          m.fillStyle = biome === 'drift' ? 'rgba(232,121,249,.5)' : 'rgba(240,210,130,.52)';
          for (let wy = yb - hh + 6; wy < yb - 6; wy += 9) for (let wx = x + 3; wx < x + bw - 4; wx += 6)
            if (hs(i * 71 + wy + wx * 5 + sd) > .64) m.fillRect(wx, wy, 2.5, 3.5);
        }
      }
    };
    drawCityLayer(4.5, roadTop, .13, .30, sil1, 0, 1);
    drawCityLayer(12, roadTop, .10, .24, sil2, 1, 7);

    // Характерные объекты биома вдоль обочины
    const scStep = w * .24, scOff = camM * 22, s0 = Math.floor(scOff / scStep) - 1;
    for (let i = s0; i < s0 + w / scStep + 3; i++) {
      const x = i * scStep - scOff, r = hs(i * 3.7 + dk);
      if (biome === 'drift') drawSakura(x + 18, roadTop, 30 + r * 12);
      else if (biome === 'docks') { m.fillStyle = ['#6e2b33', '#274a6e', '#595826'][Math.floor(r * 3)]; m.fillRect(x, roadTop - 22, w * .12, 22); }
      else if (biome === 'ind') { m.fillStyle = '#181824'; m.fillRect(x + 8, roadTop - 42, 9, 42); m.fillStyle = 'rgba(200,190,210,.2)'; m.beginPath(); m.arc(x + 14, roadTop - 50, 9, 0, 7); m.fill(); }
      else if (biome === 'airport') { m.fillStyle = sil2; m.beginPath(); m.arc(x + 36, roadTop, 30, Math.PI, 0); m.fill(); }
      else if (biome === 'arena') { m.fillStyle = '#1c1f33'; m.fillRect(x, roadTop - 24, w * .2, 24); m.fillStyle = '#f0c44d'; m.fillRect(x + 6, roadTop - 28, 12, 3); }
    }

    // 3. РЕЛЬЕФНАЯ ВОЛНИСТАЯ ДОРОГА С КОЧКАМИ И ЗОНАМИ ПОКРЫТИЯ!
    const segPx = 10;
    const elevPx = xm => -trackElevation(dk, xm).y * 1.15;

    // Отбойник повторяет рельеф трассы
    for (let px = 0; px < w; px += segPx) {
      const xm = camM + (px - w * .52) / ppm;
      const dy = elevPx(xm);
      const bIdx = Math.floor(xm / 1.4);
      m.fillStyle = ((bIdx & 1) === 0) ? '#b83545' : '#dce1eb';
      m.fillRect(px, roadTop - 7 + dy, segPx + 1, 7);
    }

    // Полотно дороги с текстурой и смещением по кочкам
    m.save();
    m.beginPath();
    m.moveTo(0, roadBot);
    for (let px = 0; px <= w + segPx; px += segPx) {
      const xm = camM + (px - w * .52) / ppm;
      m.lineTo(px, roadTop + elevPx(xm));
    }
    m.lineTo(w, roadBot); m.closePath(); m.clip();

    m.save();
    m.translate(-(camM * ppm) % 128, roadTop - 16);
    m.fillStyle = getAsphaltPattern(isNight || wet);
    m.fillRect(-128, 0, w + 256, roadBot - roadTop + 40);
    m.restore();

    // Визуализация зон сцепления (лужи, гравий, латаный асфальт, клейкий стрип)
    for (const [za, zb, zType] of D.zones) {
      const x1 = Math.max(0, toX(za)), x2 = Math.min(w, toX(zb));
      if (x2 <= x1) continue;
      if (zType === 'puddle') { m.fillStyle = 'rgba(78,163,224,.24)'; m.fillRect(x1, roadTop - 10, x2 - x1, roadBot - roadTop + 20); }
      else if (zType === 'gravel') { m.fillStyle = 'rgba(138,118,92,.28)'; m.fillRect(x1, roadTop - 10, x2 - x1, roadBot - roadTop + 20); }
      else if (zType === 'patched') { m.fillStyle = 'rgba(10,12,20,.26)'; m.fillRect(x1, roadTop - 10, x2 - x1, roadBot - roadTop + 20); }
      else if (zType === 'dragstrip' || zType === 'rubber') { m.fillStyle = 'rgba(140,108,240,.12)'; m.fillRect(x1, roadTop - 10, x2 - x1, roadBot - roadTop + 20); }
    }

    // Разметка полос по рельефу
    m.strokeStyle = 'rgba(240,196,82,.62)'; m.lineWidth = 2; m.setLineDash([w * .065, w * .06]);
    m.lineDashOffset = camM * ppm;
    m.beginPath();
    for (let px = 0; px <= w + segPx; px += segPx) {
      const xm = camM + (px - w * .52) / ppm;
      const py = (roadTop + roadBot) * .5 + elevPx(xm) * .7;
      px === 0 ? m.moveTo(px, py) : m.lineTo(px, py);
    }
    m.stroke(); m.setLineDash([]);

    // Предупреждающие полосы на крупных кочках
    for (const [bx, bw2, bh2] of D.bumps) {
      if (bh2 < 5) continue;
      const bpx = toX(bx);
      if (bpx > -30 && bpx < w + 30) {
        m.fillStyle = 'rgba(240,196,82,.26)';
        m.fillRect(bpx - 4, roadTop - 8, 8, roadBot - roadTop + 16);
      }
    }

    // Отметки дистанции и финиш
    m.fillStyle = 'rgba(255,255,255,.22)'; m.font = `700 ${Math.max(8, Math.round(h * .04))}px "JetBrains Mono",monospace`;
    for (let mk = 50; mk < RT.R.D; mk += 50) {
      const sxm = toX(mk);
      if (sxm > -20 && sxm < w + 20) { m.fillRect(sxm, roadTop - 12, 2, roadBot - roadTop + 24); m.fillText(mk + 'м', sxm + 4, roadTop + 14); }
    }
    const sx0 = toX(0), fx = toX(RT.R.D);
    if (sx0 > -10 && sx0 < w + 10) { m.fillStyle = '#fff'; m.fillRect(sx0, roadTop - 12, 3, roadBot - roadTop + 24); }
    if (fx > -30 && fx < w + 30) {
      const sq = Math.max(5, (roadBot - roadTop) / 10);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 2; c++) { m.fillStyle = (r + c) & 1 ? '#111' : '#fff'; m.fillRect(fx + c * sq, roadTop - 6 + r * sq, sq, sq); }
    }
    m.restore();

    if (Math.abs(meV) > 15) {
      const sl = Math.min(w * .16, w * .025 + Math.abs(meV) * 1.15);
      m.fillStyle = 'rgba(255,255,255,.075)';
      for (let k = 0; k < 18; k++) {
        const lx = (((hs(k * 7) * w - camM * ppm * 1.45) % w) + w) % w;
        const ly = roadTop + 6 + hs(k * 13) * (roadBot - roadTop - 10);
        m.fillRect(lx, ly, sl, 1.5);
      }
    }

    m.fillStyle = '#090b12'; m.fillRect(0, roadBot, w, h - roadBot);
    m.fillStyle = '#282f47'; m.fillRect(0, roadBot, w, 1);
    return { toX, ppm, elevPx };
  }

  // ===== СТАРТОВЫЙ ОНЛАЙН VS-БАННЕР (НОМЕРА, НИКИ, КЛАН-ТЕГИ, ELO) =====
  function drawOnlineVsBanner(w, h, R) {
    const alpha = R.t < 2.1 ? Math.min(1, R.t * 4) : Math.max(0, 1 - (R.t - 2.1) * 1.8);
    if (alpha <= .02) return;
    const bw = Math.min(w - 20, 350), bh = 74, bx = (w - bw) * .5, by = h * .24;
    m.save(); m.globalAlpha = alpha;
    m.fillStyle = 'rgba(13,16,28,.94)'; rrect(m, bx, by, bw, bh, 8); m.fill();
    m.strokeStyle = '#6e5ca8'; m.lineWidth = 1.5; m.stroke();

    const drawSide = (sx, alignRight, nick, clan, clanCol, elo, carN, plate) => {
      const tx = alignRight ? sx - 8 : sx + 8;
      m.textAlign = alignRight ? 'right' : 'left';
      let nickX = tx;
      if (clan) {
        const tag = `[${clan}]`; m.font = '700 9px "JetBrains Mono",monospace';
        const tw = m.measureText(tag).width + 8, bx2 = alignRight ? tx - tw : tx;
        m.fillStyle = clanCol || '#524585'; rrect(m, bx2, by + 9, tw, 14, 3); m.fill();
        m.fillStyle = '#fff'; m.textAlign = 'center'; m.fillText(tag, bx2 + tw * .5, by + 19);
        m.textAlign = alignRight ? 'right' : 'left';
        nickX = alignRight ? bx2 - 4 : bx2 + tw + 4;
      }
      m.fillStyle = '#fff'; m.font = '700 10px "Inter",sans-serif'; m.fillText(String(nick || 'RACER').slice(0, 12), nickX, by + 19);
      m.fillStyle = '#9aa3bd'; m.font = '600 8.5px "JetBrains Mono",monospace'; m.fillText(`ELO ${elo || 1000} · ${carN.slice(0, 14)}`, tx, by + 33);
      drawPlateCanvas(m, alignRight ? sx - 82 : sx + 8, by + 42, plate, .76);
    };
    drawSide(bx, false, R.myNick, R.myClan, R.myClanCol, S.elo, CARS[S.cur].n, R.myPlate);
    drawSide(bx + bw, true, R.nm, R.oppClan, R.oppClanCol, R.oppElo, CARS[R.ci].n, R.oppPlate);

    m.fillStyle = '#6d4fc2'; m.beginPath(); m.arc(w * .5, by + bh * .5, 13, 0, 7); m.fill();
    m.strokeStyle = '#b9a8ff'; m.lineWidth = 1.5; m.stroke();
    m.fillStyle = '#fff'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center'; m.fillText('VS', w * .5, by + bh * .5 + 3.5);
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
      const q = st(S.cur);
      const gw = Math.min(w * .74, h * 1.48) * CARS[S.cur].len / 4.5;
      CQ.push({
        i: S.cur, r: w / 2 + gw / 2, gy: h * .82, w: gw,
        col: q.c, refl: !isDyno, isPlayer: true, isDay: false,
        yaw: isDyno ? 0 : (RT.garYaw || 0), rideH: q.rideH || 0,
        spin: isDyno ? dy.spin : RT.T * .35, pitch: isDyno ? dy.pitch : 0,
        bounce: isDyno && dy.run ? Math.sin(RT.T * 42) * .7 : Math.sin(RT.T * 2) * .22,
        ext: q.ext, brkLv: q.u[5], susLv: q.u[7], hlOn: 1, flame: isDyno && dy.flame > 0
      });
      drawCars();

      m.fillStyle = 'rgba(13,16,28,.82)'; rrect(m, 10, 10, Math.min(w - 122, 235), 24, 6); m.fill();
      m.fillStyle = '#fff'; m.font = '700 11px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(CARS[S.cur].n, 17, 25);
      drawPlateCanvas(m, w - 106, 11, q.plate, 1);

      if (!isDyno) {
        m.fillStyle = 'rgba(185,168,255,.55)'; m.font = '600 9px "Inter",sans-serif'; m.textAlign = 'center';
        m.fillText('◀ свайп для вращения авто ▶', w * .5, h - 7);
      }
    } else if (RT.R) {
      const R = RT.R, me = R.me, ai = R.ai, spdR = Math.min(1, Math.abs(me.v) / 95);
      const shk = R.ph === 'go' && spdR > .35 ? (Math.random() - .5) * (spdR * 1.8 + (me.nit ? 2.0 : 0)) : 0;
      const focusM = R.pf ? Math.max(me.x, ai.x) + .6 : (me.x + spdR * 1.6);
      const isDay = R.tod === 1;

      m.save();
      if (R.zoom > 1.01) {
        const pivX = w * .56, pivY = h * .78;
        m.translate(pivX, pivY); m.scale(R.zoom, R.zoom); m.translate(-pivX, -pivY);
      }
      m.translate(0, shk);
      const { toX, ppm, elevPx } = drawRaceBG(w, h, focusM, R.dk, R.tod, R.wet, me.v);
      const myCarW = CARS[S.cur].len * ppm * 1.02;
      const meElev = elevPx(me.x), aiElev = elevPx(ai.x);
      const meSlope = -trackElevation(R.dk, me.x).slope * .03;
      const aiSlope = -trackElevation(R.dk, ai.x).slope * .03;

      if (!R.ta) {
        CQ.push({
          i: R.ci, r: toX(ai.x), gy: h * .745 + aiElev * .65, w: CARS[R.ci].len * ppm * .93,
          col: R.oppCol != null ? R.oppCol : (R.ci + 3) % COL.length, ext: R.oppExt || undefined,
          isPlayer: false, isDay, spin: ai.spin, pitch: ai.pitch + aiSlope, bounce: ai.bounce,
          brkOn: ai.brkOn, nit: ai.nit, v: ai.v, hlOn: 1
        });
      }
      CQ.push({
        i: S.cur, r: toX(me.x), gy: h * .882 + meElev * .85, w: myCarW,
        col: st(S.cur).c, isPlayer: true, isDay, rideH: st(S.cur).rideH || 0,
        spin: me.spin, pitch: me.pitch + meSlope, bounce: me.bounce,
        ext: st(S.cur).ext, brkLv: st(S.cur).u[5], susLv: st(S.cur).u[7],
        brkOn: me.brkOn, rev: me.gear === -1, nit: me.nit, v: me.v, hlOn: 1,
        chute: me.chute, flame: me.nit || me.sf > .14
      });
      drawCars();

      RT.PARTS.forEach(p => {
        m.globalAlpha = Math.max(0, p.l / p.ml); m.fillStyle = p.col;
        const px = toX(p.x) - (p.sz < 5 ? myCarW * .5 : myCarW * .62);
        m.beginPath(); m.arc(px, h * .855 + p.y + meElev * .8, p.sz, 0, 7); m.fill();
      });
      m.globalAlpha = 1;

      if (R.wet) {
        m.fillStyle = 'rgba(10,14,28,.22)'; m.fillRect(0, 0, w, h * .905);
        m.strokeStyle = 'rgba(185,220,250,.48)'; m.lineWidth = 1;
        for (let k = 0; k < 68; k++) {
          const rx = (hs(k) * w + RT.T * 90 + me.v * 4) % w, ry = (hs(k + 5) * h * .9 + RT.T * 460) % (h * .9);
          m.beginPath(); m.moveTo(rx, ry); m.lineTo(rx - 4, ry + 11); m.stroke();
        }
      }
      m.restore();

      if (R.pf) {
        m.fillStyle = '#000'; m.fillRect(0, 0, w, h * .1); m.fillRect(0, h * .9, w, h * .1);
        m.fillStyle = '#b9a8ff'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText('● ФОТОФИНИШ · SLOW-MO', w / 2, h * .068);
      } else {
        m.fillStyle = 'rgba(12,15,26,.84)'; rrect(m, 8, 7, w - 16, 36, 6); m.fill();
        const sg = R.t, L = [sg > 1, sg > 1.5, sg > 2, sg > 2.6];
        ['#f5a623', '#f5a623', '#f5a623', '#37a866'].forEach((c, k) => {
          m.fillStyle = L[k] ? c : '#242b38'; m.beginPath(); m.arc(20 + k * 14, 18, 4.5, 0, 7); m.fill();
        });
        m.fillStyle = R.online ? '#b9a8ff' : '#dce1f0';
        m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'left';
        const clanPre = R.oppClan ? `[${R.oppClan}] ` : '';
        m.fillText(R.ta ? 'TIME ATTACK · ' + DIST[R.dk].n : clanPre + R.nm + ' · ' + CARS[R.ci].n, 76, 22);
        if (R.oppPlate && R.oppPlate.style) drawPlateCanvas(m, w - 84, 10, R.oppPlate, .74);

        m.fillStyle = '#232942'; m.fillRect(14, 32, w - 28, 4);
        m.fillStyle = '#b9a8ff'; m.fillRect(14, 32, (w - 28) * Math.max(0, Math.min(1, me.x / R.D)), 4);
        if (!R.ta) { m.fillStyle = '#e05252'; m.fillRect(14 + (w - 28) * Math.max(0, Math.min(1, ai.x / R.D)) - 1, 30, 2, 8); }

        const zone = trackGripAt(R.dk, me.x);
        const surfLab = { asphalt: 'АСФАЛЬТ', patched: 'ЛАТКИ', puddle: 'ЛУЖА!', gravel: 'ГРАВИЙ!', concrete: 'ПЛИТЫ', rubber: 'ТРЕК', dragstrip: 'СТРИП', wave: 'ВОЛНЫ' }[zone.type] || '';
        m.fillStyle = '#fff'; m.font = '700 10.5px "JetBrains Mono",monospace'; m.textAlign = 'left';
        const leftTxt = R.ph === 'finish'
          ? (me.v > 1 ? `ТОРМОЖЕНИЕ · ${Math.round(me.v * 3.6)} км/ч` : 'ФИНИШ · ОСТАНОВКА')
          : `${(R.myT || R.clock).toFixed(2)}c · ${Math.min(R.D, Math.max(0, Math.round(me.x)))}/${R.D}м · ${surfLab}`;
        m.fillText(leftTxt, 12, h - 5);
        m.textAlign = 'right';
        if (R.ta) { m.fillStyle = '#5cb8ff'; m.fillText(R.pb ? 'PB ' + R.pb.toFixed(2) + 'c' : '—', w - 12, h - 5); }
        else { const df = me.x - ai.x; m.fillStyle = df >= 0 ? '#4ec27d' : '#e05252'; m.fillText((df >= 0 ? '+' : '') + df.toFixed(1) + ' м', w - 12, h - 5); }

        if (R.online && R.t < 2.75) drawOnlineVsBanner(w, h, R);
      }
      if (RT.toastT > 0) {
        m.textAlign = 'center'; m.font = '700 15px "JetBrains Mono",monospace';
        m.fillStyle = '#090b12'; m.fillText(RT.toast, w / 2 + 1.5, h * .44 + 1.5);
        m.fillStyle = '#fff'; m.fillText(RT.toast, w / 2, h * .44);
      }
    }
    if (RT.mode === 'city' || RT.mode === 'wash') cityHud(w, h);
    if (RT.mode === 'race' && RT.R && RT.R.ph !== 'finish') gauges();
    else if (RT.mode === 'garage' && RT.tab === 4) dynoChart();
    $('#cash').textContent = fmt$(S.cash, S.cash >= 1e6);
    const onl = window.NDOnline?.state?.totalOnline || 1;
    $('#tro').textContent = `LV${lvl()} · ●${onl}`;
  }

  // ===== ПРИБОРКА И ДИНО-ГРАФИК =====
  function cvs(id) {
    const c = $(id); if (!c) return null;
    const w = c.clientWidth, h = c.clientHeight, dp = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dp) || c.height !== Math.round(h * dp)) { c.width = Math.round(w * dp); c.height = Math.round(h * dp); }
    const x = c.getContext('2d'); x.setTransform(dp, 0, 0, dp, 0, 0); x.clearRect(0, 0, w, h);
    return { x, w, h };
  }
  function gauges() {
    const k = cvs('#gg'); if (!k || !RT.R) return;
    const { x, w, h } = k, me = RT.R.me, r = Math.min(h * .46, w * .21);
    const mx = Math.ceil(me.max / 1000) * 1000, gz = .86 - .012 * me.clt;
    const dial = (cx, cy, val, max, step, lab, red, fmt) => {
      x.lineWidth = 4; x.strokeStyle = '#242942';
      x.beginPath(); x.arc(cx, cy, r, .75 * Math.PI, 2.25 * Math.PI); x.stroke();
      if (red) {
        x.strokeStyle = '#37a866'; x.beginPath(); x.arc(cx, cy, r, (.75 + 1.5 * red * gz / .93) * Math.PI, (.75 + 1.5 * red) * Math.PI); x.stroke();
        x.strokeStyle = '#c94242'; x.beginPath(); x.arc(cx, cy, r, (.75 + 1.5 * red) * Math.PI, 2.25 * Math.PI); x.stroke();
      }
      x.fillStyle = '#9aa3bd'; x.font = '700 8px "JetBrains Mono",monospace'; x.textAlign = 'center';
      for (let v = 0; v <= max; v += step) {
        const a = (.75 + 1.5 * v / max) * Math.PI;
        x.strokeStyle = '#626c8a'; x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke();
        x.fillText(fmt(v), cx + Math.cos(a) * (r - 15), cy + Math.sin(a) * (r - 15) + 3);
      }
      const a = (.75 + 1.5 * Math.min(1.03, Math.abs(val) / max)) * Math.PI;
      x.strokeStyle = '#b9a8ff'; x.lineWidth = 2.6;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); x.stroke();
      x.fillStyle = '#b9a8ff'; x.beginPath(); x.arc(cx, cy, 3.5, 0, 7); x.fill();
      x.fillStyle = '#8b95b0'; x.font = '700 9px "JetBrains Mono",monospace'; x.fillText(lab, cx, cy + r * .66);
    };
    dial(w * .22, h * .53, me.rpm, mx, 1000, 'RPM x1000', me.max * .93 / mx, v => v / 1000);
    dial(w * .78, h * .53, Math.abs(me.v) * 3.6, 420, 100, 'KM/H', 0, v => v);

    const q = me.rpm / me.max;
    x.fillStyle = q > gz && q < .985 ? '#37a866' : q >= .985 ? '#c94242' : '#242942';
    x.beginPath(); x.arc(w * .5, 16, 6.5, 0, 7); x.fill();
    const gTxt = me.gear === -1 ? 'R' : (me.gear || 'N');
    x.fillStyle = me.sf > 0 ? '#fff' : (me.gear === -1 ? '#c94242' : '#b9a8ff');
    x.font = `700 ${me.sf > 0 ? 34 : 30}px "JetBrains Mono",monospace`; x.textAlign = 'center';
    x.fillText(gTxt, w * .5, h * .55 + 5);
    x.fillStyle = '#8b95b0'; x.font = '700 8px "JetBrains Mono",monospace'; x.fillText(`КПП ${me.maxG} MT`, w * .5, h * .55 + 21);
    x.fillStyle = '#242942'; x.fillRect(w * .5 - 38, h - 15, 76, 7);
    x.fillStyle = '#4ea3e0'; x.fillRect(w * .5 - 38, h - 15, 76 * (me.infNit ? 1 : Math.min(1, me.nt / me.nt0)), 7);
  }
  function dynoChart() {
    const k = cvs('#dy'); if (!k) return;
    const { x, w, h } = k, s = stats(S.cur), mx = CARS[S.cur].rpmMax || 7800, dy = RT.dy;
    const hp = r => s.hp * Math.max(.14, 1 - 2.1 * (r - .85) ** 2);
    const tq = r => hp(r) * 7127 / (r * mx), X = r => 28 + (r - .14) / .86 * (w - 40);
    let pkT = 0; for (let r = .14; r <= 1; r += .01) pkT = Math.max(pkT, tq(r));
    x.strokeStyle = '#21263d'; x.lineWidth = 1;
    for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(28, h * i / 5); x.lineTo(w - 12, h * i / 5); x.stroke(); }
    for (let i = 0; i <= 4; i++) { const gx = 28 + (w - 40) * i / 4; x.beginPath(); x.moveTo(gx, 18); x.lineTo(gx, h - 16); x.stroke(); }
    const curR = .14 + .86 * dy.p;
    const line = (f, mxv, col) => {
      x.strokeStyle = col; x.lineWidth = 2.4; x.beginPath();
      for (let r = .14; r <= curR; r += .01) { const px = X(r), py = h - 18 - f(r) / mxv * (h - 40); r < .145 ? x.moveTo(px, py) : x.lineTo(px, py); }
      x.stroke();
    };
    line(hp, s.hp * 1.08, '#b9a8ff'); line(tq, pkT * 1.08, '#4ea3e0');
    const cx = X(curR); x.strokeStyle = 'rgba(255,255,255,.32)'; x.beginPath(); x.moveTo(cx, 18); x.lineTo(cx, h - 16); x.stroke();
    x.font = '700 10px "JetBrains Mono",monospace';
    x.fillStyle = '#b9a8ff'; x.textAlign = 'left'; x.fillText(`HP: ${Math.round(hp(curR))} (Пик ${s.hp})`, 10, 13);
    x.fillStyle = '#4ea3e0'; x.textAlign = 'right'; x.fillText(`Н·м: ${Math.round(tq(curR))} (Пик ${Math.round(pkT)})`, w - 10, 13);
    x.fillStyle = '#8b95b0'; x.textAlign = 'center'; x.fillText(`${Math.round(curR * mx)} RPM · ${CARS[S.cur].eng.toUpperCase()} · ${CARS[S.cur].g} MT`, w / 2, h - 4);
  }

  // ===== 3 РЕЖИМА ЖИВОГО ГОРОДА ПО РЕФЕРЕНСУ: GRID (ЦЕНТР/ПОРТ/АЭРО), DRIFT ARENA (САКУРА), HIGHWAY (4 ПОЛОСЫ) =====
  const TS = 28, BLK = 14, RW = 3, md = (a, n) => ((a % n) + n) % n;
  const JN = { delivery: 'ДОСТАВКА', taxi: 'ТАКСИ', sprint: 'СПРИНТ', drift: 'ДРИФТ', chase: 'ПОГОНЯ' };
  const curCityDk = () => (RT.cityLoc != null ? RT.cityLoc : 0);

  function blockType(bx, by) {
    // Знаковый стартовый перекрёсток Центра точно как на 3670.png!
    if (bx === 3 && by === 2) return 'garage_hub';
    if (bx === 3 && by === 3) return 'gas';
    if (bx === 2 && by === 3) return 'drift_club';
    if (bx === 2 && by === 2) return 'res';
    const h = hs(bx * 7.3 + by * 13.9);
    if (h < .16) return 'parking';
    if (h < .28) return 'gas';
    if (h < .42) return 'park';
    if (h < .54) return 'plaza';
    if (h < .68) return 'ind';
    if (h < .82) return 'heli';
    return 'res';
  }
  const hasRadar = (bx, by) => !(bx === 3 && by === 3) && hs(bx * 19.1 + by * 29.7) > .78;

  function solidGrid(x, y) {
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS), ux = md(tx, BLK), uy = md(ty, BLK);
    if (ux < RW || uy < RW || ux === RW || ux === BLK - 1 || uy === RW || uy === BLK - 1) return false;
    const bt = blockType(Math.floor(tx / BLK), Math.floor(ty / BLK));
    if (bt === 'parking') return false;
    if (bt === 'gas' || bt === 'garage_hub' || bt === 'drift_club') return ux >= 7 && ux <= 10 && uy >= 6 && uy <= 10;
    if (bt === 'plaza') return ux >= 7 && ux <= 9 && uy >= 7 && uy <= 9;
    if (bt === 'park') return ux >= 6 && ux <= 10 && uy >= 6 && uy <= 10;
    if (bt === 'ind') return uy !== 8 && ux !== 8;
    return true;
  }

  const np = n => n.v ? [n.fix, n.pos] : [n.pos, n.fix];
  function npcGrid(init) {
    const v = Math.random() < .5, d = Math.random() < .5 ? 1 : -1, c = RT.C;
    const i = Math.round((v ? c.x : c.y) / (BLK * TS)) + Math.floor(Math.random() * 3) - 1;
    const al = v ? c.y : c.x, off = init ? Math.random() * 750 - 375 : (Math.random() < .5 ? 1 : -1) * (460 + Math.random() * 90);
    const sp = 55 + Math.random() * 40;
    return { v, d, fix: i * BLK * TS + (v ? (d > 0 ? 22 : 62) : (d > 0 ? 62 : 22)), pos: al + off, sp, b: sp, c: Math.floor(Math.random() * COL.length), p: CARS[Math.floor(Math.random() * CARS.length)].p };
  }

  let pitCD = 0, radCD = 0, radFlash = 0, hwyCars = [], tandemAng = 0;

  function setupScene(dk) {
    RT.cityLoc = dk;
    const D = DIST[dk] || DIST[0];
    RT.cityScene = D.id === 'drift' ? 'drift_arena' : (D.id === 'highway' ? 'highway' : 'grid');
    const s = stats(S.cur), mv = Math.min(290, 145 + s.hp / s.w * 180);
    RT.C = {
      x: 0, y: 0, a: -Math.PI / 2, av: 0, vx: 0, vy: 0, vf: 0, vl: 0,
      mv, ac: mv * 1.25, brk: s.brk, sus: s.sus, n2: s.n2o ? 1 : 0,
      nit: false, brake: false, drf: false, gasB: false, lt: false, rt: false,
      rpm: 1200, skid: [], smoke: [], dPts: 0, dMul: 1, dTim: 0, dAng: 0
    };
    if (RT.cityScene === 'grid') {
      const [sx, sy] = D.spawn || [3, 3];
      RT.C.x = sx * BLK * TS + 42; RT.C.y = sy * BLK * TS + 68; RT.C.a = -Math.PI / 2;
      RT.N = []; for (let k = 0; k < 9; k++) RT.N.push(npcGrid(true));
    } else if (RT.cityScene === 'drift_arena') {
      RT.C.x = 0; RT.C.y = 175; RT.C.a = 0;
      RT.N = [];
    } else {
      RT.C.x = 24; RT.C.y = 0; RT.C.a = -Math.PI / 2;
      hwyCars = [];
      const lanes = [-108, -38, 38, 108];
      for (let k = 0; k < 11; k++) {
        const ln = lanes[k % 4], isTruck = k % 5 === 0;
        hwyCars.push({ x: ln, y: -150 - k * 155, sp: isTruck ? 75 : (95 + Math.random() * 55), truck: isTruck, passed: false, c: Math.floor(Math.random() * COL.length), p: CARS[k % CARS.length].p });
      }
    }
    RT.cam = { x: RT.C.x - innerWidth / 2, y: RT.C.y - innerHeight / 2 };
    RT.zoom = RT.zb; RT.COP = null; RT.nearSpot = null;
    window.NDOnline?.pushPresence(dk, 'city');
  }

  function enterCity(dk) {
    if (!S.o[S.cur]) return;
    document.body.classList.add('city');
    document.body.classList.toggle('btnctl', S.set.ctl === 'btn');
    RT.mode = 'city';
    setupScene(dk != null ? dk : (RT.cityLoc || 0));
    window.NDAudio?.init();
    say(DIST[RT.cityLoc].full.toUpperCase(), 1.8);
    ui();
  }
  function teleportToLoc(dk) {
    if (RT.mode !== 'city') enterCity(dk);
    else { setupScene(dk); say('ПЕРЕХОД: ' + DIST[dk].full.toUpperCase(), 1.6); }
  }
  function exitCity() {
    document.body.classList.remove('city');
    RT.mode = 'garage'; RT.C = null; RT.J = null; RT.COP = null; RT.nearSpot = null;
    window.NDAudio?.updateEngine({ on: false });
    window.NDOnline?.pushPresence(RT.cityLoc || 0, 'garage');
    save(); ui();
  }

  function startCityJob(ord) {
    if (!ord) return;
    if (ord.kind === 'street' || ord.kind === 'ta' || ord.kind === 'clan') {
      document.body.classList.remove('city');
      const dk = ord.dk || 0, s = stats(S.cur);
      if (ord.kind === 'ta') {
        startRace(false, { ta: 1, fromCity: 1, name: ord.title, car: 0, hp: 100, prize: ord.pay, dist: DIST[dk].dist, wet: DIST[dk].wet, dk });
      } else {
        const ci = Math.floor(Math.random() * CARS.length);
        startRace(false, {
          fromCity: 1, clanOrder: ord.kind === 'clan', name: ord.title, car: ci,
          hp: Math.max(72, Math.round((s.pi * (.91 + Math.random() * .11) * CARS[ci].w) / 1000)),
          prize: ord.pay, dist: DIST[dk].dist, wet: DIST[dk].wet, dk
        });
      }
      return;
    }
    // Городские заказы (доставка, дрифт-арена, погоня)
    const targetDk = ord.kind === 'drift' ? 1 : (ord.dk || 0);
    enterCity(targetDk);
    const c = RT.C;
    RT.J = { k: ord.kind, title: ord.title, pay: ord.pay, ph: 0, int: 100, sc: 0, cb: 0, t: ord.kind === 'drift' ? 45 : (ord.kind === 'chase' ? 35 : 44), tx: 1e9, ty: 1e9 };
    if (ord.kind === 'delivery') {
      const an = Math.random() * 7, d = 520 + Math.random() * 480;
      RT.J.tx = Math.round((c.x + Math.cos(an) * d - 42) / (BLK * TS)) * BLK * TS + 42;
      RT.J.ty = Math.round((c.y + Math.sin(an) * d - 42) / (BLK * TS)) * BLK * TS + 42;
      say('ДОСТАВКА: ЕДЬ К ЗЕЛЁНОЙ МЕТКЕ!', 2.0);
    } else if (ord.kind === 'drift') {
      say('ДРИФТ-АРЕНА: НАБЕРИ ОЧКИ ЗА 45 СЕК!', 2.2);
    } else if (ord.kind === 'chase') {
      RT.COP = { x: c.x, y: c.y + 190, a: -Math.PI / 2, caught: 0 };
      say('ПОГОНЯ: УЙДИ ОТ ПОЛИЦИИ НА 35 СЕК!', 2.2);
    }
  }

  function endJob(ok, pay) {
    pay = Math.round(pay * clanCashMult());
    if (ok) { S.cash += pay; S.jobs++; S.rep += 10; save(); window.NDAudio?.beep(880, .18); }
    else window.NDAudio?.beep(200, .3, 'sawtooth');
    say(ok ? 'ЗАКАЗ ВЫПОЛНЕН +' + fmt$(pay) : 'ЗАКАЗ ПРОВАЛЕН', 2.2);
    RT.J = null; RT.COP = null;
  }

  function hitCity(v) {
    const c = RT.C, J = RT.J;
    if (v > 45) window.NDAudio?.bumpThump(.7);
    if (c && c.dPts > 120) { c.dPts = 0; c.dMul = 1; c.dTim = 0; say('ДРИФТ СБИТ!', 1); }
    if (J && J.k === 'delivery') J.int = Math.max(20, J.int - v * .12);
    if (J && J.k === 'drift') J.cb = 0;
  }

  function cityStep(dt) {
    const c = RT.C, jy = RT.jy, K = RT.K; if (!c) return;
    pitCD = Math.max(0, pitCD - dt); radCD = Math.max(0, radCD - dt); radFlash = Math.max(0, radFlash - dt * 2.5);
    const dk = curCityDk(), wet = DIST[dk].wet, tire = st(S.cur).tire;
    const sp = Math.hypot(c.vx, c.vy);
    const drf = !!(c.drf || K.ShiftLeft || K.KeyC);
    const nit = (c.nit || K.KeyN) && c.n2 > 0;
    const isBtn = S.set.ctl === 'btn';

    let th = 0, rev = false, steer = 0;
    if (isBtn) {
      steer = (c.rt || K.KeyD || K.ArrowRight ? 1 : 0) - (c.lt || K.KeyA || K.ArrowLeft ? 1 : 0);
      th = (c.gasB || K.KeyW || K.ArrowUp) ? 1 : 0;
      rev = !!(c.brake || K.KeyS || K.ArrowDown || K.Space);
      const spdFactor = Math.min(1, sp / 26);
      const steerRate = (drf ? 4.0 : 3.0) + c.sus * .14;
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

    if (rev) {
      if (vf > 12) vf -= Math.min(vf, c.ac * 2.3 * c.brk * dt);
      else vf = Math.max(-75, vf - c.ac * .75 * dt);
    } else if (th > 0) {
      vf += th * c.ac * (nit ? 1.85 : (drf ? 1.08 : 1)) * dt;
    }

    if (drf && sp > 30) {
      vl += steer * Math.min(155, sp) * 1.38 * dt;
      vl *= Math.exp(-(wet ? 1.4 : 2.1) * dt);
      vl = Math.max(-150, Math.min(150, vl));
      vf *= Math.exp(-.24 * dt);
    } else {
      const tireM = tire < 30 ? .62 : 1;
      const latGrip = ((wet ? 4.4 : 7.8) + c.sus * .45) * tireM;
      vl *= Math.exp(-latGrip * dt);
      vf *= Math.exp(-(th ? .32 : 1.15) * dt);
    }
    vf = Math.min(vf, c.mv * (nit ? 1.38 : 1));
    c.vf = vf; c.vx = fx * vf - fy * vl; c.vy = fy * vf + fx * vl; c.vl = vl;

    const slipAng = sp > 34 ? Math.atan2(Math.abs(vl), Math.max(18, Math.abs(vf))) * 180 / Math.PI : 0;
    c.dAng = slipAng;
    const isSliding = sp > 40 && slipAng > 13 && slipAng < 78;

    const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
    RT.nearSpot = null;

    if (RT.cityScene === 'drift_arena') {
      // Коллизии с овалом Дрифт-арены (внешний 360x240, внутренний 128x76)
      const outN = Math.hypot(nx / 352, ny / 232), inN = Math.hypot(nx / 132, ny / 78);
      if (outN > 1 || inN < 1) { hitCity(sp); c.vx *= -.35; c.vy *= -.35; }
      else { c.x = nx; c.y = ny; }
      tandemAng += dt * .52;
    } else if (RT.cityScene === 'highway') {
      // 4-полосное шоссе: отбойники на x = ±145
      if (Math.abs(nx) > 138) { hitCity(sp * .5); c.vx *= -.4; c.x = Math.sign(nx) * 136; c.y = ny; }
      else { c.x = nx; c.y = ny; }
      // Движение трафика и бонусы за близкий обгон
      hwyCars.forEach(tc => {
        tc.y -= tc.sp * dt;
        if (tc.y > c.y + 420) { tc.y = c.y - 950 - Math.random() * 250; tc.passed = false; }
        if (tc.y < c.y - 1250) { tc.y = c.y + 320 + Math.random() * 140; tc.passed = false; }
        const dx = Math.abs(c.x - tc.x), dy = Math.abs(c.y - tc.y);
        if (dx < 22 && dy < (tc.truck ? 38 : 26)) {
          hitCity(sp); c.vx *= -.4; c.vy *= .35;
        } else if (!tc.passed && dy < 32 && dx < 46 && sp > 125) {
          tc.passed = true;
          const bon = Math.round(180 * clanCashMult());
          S.cash += bon; save(); window.NDAudio?.beep(920, .06);
          say(`БЛИЗКИЙ ОБГОН +${fmt$(bon)}`, 1.2);
        }
      });
    } else {
      // Обычная сетка города + интерактивные вывески GARAGE / GAS / DRIFT CLUB
      if (solidGrid(nx + fx * 14, ny + fy * 14) || solidGrid(nx, ny)) {
        hitCity(sp); c.vx *= -.32; c.vy *= -.32;
      } else { c.x = nx; c.y = ny; }

      const bx = Math.floor(c.x / (BLK * TS)), by = Math.floor(c.y / (BLK * TS));
      // Проверяем близость к вывескам стартового Центра
      const gx = 3 * BLK * TS + 7 * TS, gy = 2 * BLK * TS + 12.5 * TS;
      const sxGas = 3 * BLK * TS + 7 * TS, syGas = 3 * BLK * TS + 4.5 * TS;
      const dxClub = 2 * BLK * TS + 11.5 * TS, dyClub = 3 * BLK * TS + 4.5 * TS;
      if (Math.hypot(c.x - gx, c.y - gy) < 76) RT.nearSpot = { id: 'garage', label: 'ВОЙТИ В GARAGE' };
      else if (Math.hypot(c.x - sxGas, c.y - syGas) < 76 || (blockType(bx, by) === 'gas' && Math.hypot(c.x - (bx * BLK * TS + 7 * TS), c.y - (by * BLK * TS + 7 * TS)) < 75)) {
        RT.nearSpot = { id: 'gas', label: 'АЗС: ШИНЫ + N2O' };
      } else if (Math.hypot(c.x - dxClub, c.y - dyClub) < 76) {
        RT.nearSpot = { id: 'drift_club', label: 'В ДРИФТ-КЛУБ (АРЕНА)' };
      }

      if (hasRadar(bx, by) && radCD <= 0) {
        const rx = bx * BLK * TS + 42, ry = by * BLK * TS + 42, kmh = Math.round(sp * .9);
        if (Math.hypot(c.x - rx, c.y - ry) < 38 && kmh >= 145) {
          radCD = 6; radFlash = 1;
          const bon = Math.round((kmh - 130) * 9 * clanCashMult());
          S.cash += bon; save(); window.NDAudio?.beep(980, .1);
          say(`РАДАР ${kmh} КМ/Ч · +${fmt$(bon)}`, 2.0);
        }
      }

      RT.N.forEach((n, k) => {
        n.pos += n.d * n.sp * dt; n.sp = Math.min(n.b, n.sp + 30 * dt);
        const [wx, wy] = np(n), al = n.v ? c.y : c.x;
        if (Math.abs(n.pos - al) > 620) RT.N[k] = npcGrid(false);
        else if (Math.hypot(wx - c.x, wy - c.y) < 26) { hitCity(sp); c.vx *= .5; c.vy *= .5; n.sp = 8; c.x += (c.x - wx) * .2; c.y += (c.y - wy) * .2; }
      });
    }

    // Двойные следы дрифта, густой дым и очки заноса
    if (isSliding) {
      wearTires(S.cur, dt * .65);
      const rx = c.x - fx * 11, ry = c.y - fy * 11, sxL = -fy * 6, syL = fx * 6;
      c.skid.push({ x1: rx + sxL, y1: ry + syL, x2: rx - sxL, y2: ry - syL });
      if (c.skid.length > 160) c.skid.shift();
      c.smoke.push({ x: rx + (Math.random() > .5 ? sxL : -sxL), y: ry + (Math.random() > .5 ? syL : -syL), l: .65, r: 6 + Math.random() * 5 });
      if (c.smoke.length > 75) c.smoke.shift();
      c.dTim = 1.65;
      c.dMul = Math.min(5, (c.dMul || 1) + dt * .5);
      c.dPts = (c.dPts || 0) + (slipAng * 2.1 + sp * .35) * dt * c.dMul * clanDriftMult();
    } else if (c.dTim > 0) {
      c.dTim -= dt;
      if (c.dTim <= 0 && c.dPts >= 120) {
        const cash = Math.min(2200, Math.round(c.dPts * .18));
        S.cash += cash; save(); window.NDAudio?.beep(820, .09);
        say(`ДРИФТ ${Math.round(c.dPts)} · +${fmt$(cash)}`, 1.7);
        c.dPts = 0; c.dMul = 1;
      } else if (c.dTim <= 0) { c.dPts = 0; c.dMul = 1; }
    }
    c.smoke.forEach(s => { s.l -= dt; s.r += dt * 13; });
    c.smoke = c.smoke.filter(s => s.l > 0);
    c.rpm = 1200 + Math.min(1, Math.abs(vf) / c.mv) * 5600 + (isSliding ? 900 : 0);

    // Звук мотора и визг шин в городе
    window.NDAudio?.updateEngine({
      on: true, type: CARS[S.cur].eng, maxRpm: CARS[S.cur].rpmMax,
      rpm: c.rpm, throttle: th > .1 || nit, hasTurbo: CARS[S.cur].tb || st(S.cur).u[1] > 0,
      slip: isSliding ? Math.min(1, slipAng / 45) : 0, wet, nit
    });

    // Полиция в погоне
    if (RT.COP) {
      const cop = RT.COP, distC = Math.hypot(c.x - cop.x, c.y - cop.y);
      const ang = Math.atan2(c.y - cop.y, c.x - cop.x);
      let da = ang - cop.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      cop.a += Math.max(-3.2 * dt, Math.min(3.2 * dt, da));
      const cSpd = Math.min(c.mv * .94, 175 + distC * .12);
      cop.x += Math.cos(cop.a) * cSpd * dt; cop.y += Math.sin(cop.a) * cSpd * dt;
      if (distC < 26) {
        cop.caught += dt;
        if (cop.caught > 1.2) { const fine = Math.min(S.cash, 600); S.cash -= fine; save(); endJob(false, 0); say(`ШТРАФ -${fmt$(fine)}`, 2.2); }
      } else cop.caught = Math.max(0, cop.caught - dt);
    }

    // Активный заказ
    if (RT.J) {
      const J = RT.J; J.t -= dt;
      if (J.k === 'delivery' && Math.hypot(c.x - J.tx, c.y - J.ty) < 46) endJob(true, Math.round(J.pay * J.int / 100));
      else if (J.k === 'drift') {
        if (isSliding) { J.cb = Math.min(8, J.cb + dt * .55); J.sc += (slipAng * 2.2 + sp * .4) * dt * (1 + J.cb * .5) * clanDriftMult(); }
        else J.cb = Math.max(0, J.cb - dt * .9);
        if (J.t <= 0) endJob(true, Math.max(J.pay, Math.round(J.sc * .32)));
      } else if (J.k === 'chase' && J.t <= 0) endJob(true, J.pay);
      else if (J.t <= 0 && J.k !== 'drift' && J.k !== 'chase') endJob(false, 0);
    }

    const zt = RT.zb * (sp > 155 ? .84 : 1); RT.zoom += (zt - RT.zoom) * Math.min(1, dt * 3);
    const camLeadX = RT.cityScene === 'highway' ? 0 : c.vx * .28;
    const camLeadY = RT.cityScene === 'highway' ? -90 : c.vy * .28;
    RT.cam.x += (c.x + camLeadX - cv.clientWidth / (2 * RT.zoom) - RT.cam.x) * Math.min(1, dt * 7);
    RT.cam.y += (c.y + camLeadY - cv.clientHeight / (2 * RT.zoom) - RT.cam.y) * Math.min(1, dt * 7);

    // Обновление кнопки взаимодействия с вывеской
    const actBtn = $('#bSpot');
    if (actBtn) {
      if (RT.nearSpot) { actBtn.textContent = RT.nearSpot.label; actBtn.classList.remove('hidden'); }
      else actBtn.classList.add('hidden');
    }
  }

  function triggerNearSpot() {
    if (!RT.nearSpot) return;
    const id = RT.nearSpot.id;
    if (id === 'garage') { exitCity(); enterGarage?.(); }
    else if (id === 'drift_club') { teleportToLoc(1); }
    else if (id === 'gas') {
      const c = RT.C, q = st(S.cur), fee = Math.round(tireCost(S.cur) * .8);
      if (c) c.n2 = 1;
      if (q.tire < 98 && S.cash >= fee) { S.cash -= fee; q.tire = 100; save(); window.NDAudio?.beep(860, .12); say(`АЗС: ШИНЫ 100% + N2O (-${fmt$(fee)})`, 2); }
      else { window.NDAudio?.beep(760, .1); say('АЗС: ЗАКИСЬ АЗОТА 100%!', 1.6); }
    }
  }

  function carTop(x, y, a, L, Wd, col, p, sp, f) {
    const [Lp, n, h, A, B, r, D, E, t] = p, u = v => L / 2 - v / Lp * L;
    m.save(); m.translate(x, y); m.rotate(a);
    if (f && f.hl) { m.globalAlpha = f.isDay ? .06 : .2; m.fillStyle = f.hlc || '#ffe9a8'; m.beginPath(); m.moveTo(L / 2, -Wd * .3); m.lineTo(L / 2 + L * 2.2, -Wd * 1.3); m.lineTo(L / 2 + L * 2.2, Wd * 1.3); m.lineTo(L / 2, Wd * .3); m.fill(); m.globalAlpha = 1; }
    m.fillStyle = 'rgba(0,0,0,.45)'; rrect(m, -L / 2 + 2, -Wd / 2 + 3, L, Wd, 3); m.fill();
    if (f && f.ni) { m.fillStyle = '#5cc8ff'; m.fillRect(-L / 2 - L * .35, -Wd * .18, L * .35, Wd * .36); }
    if (f?.truck) {
      m.fillStyle = '#cbd5e1'; rrect(m, -L * .5, -Wd * .55, L * .72, Wd * 1.1, 2); m.fill();
      m.fillStyle = '#475569'; rrect(m, L * .24, -Wd * .48, L * .26, Wd * .96, 2); m.fill();
    } else {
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
    }
    if (sp) { m.fillStyle = '#0d0f14'; m.fillRect(-L / 2 - 2, -Wd / 2, sp >= 2 ? 4 : 2, Wd); }
    m.fillStyle = f?.hlc || '#ffe9a8'; m.fillRect(L / 2 - 3, -Wd * .4, 3, Wd * .22); m.fillRect(L / 2 - 3, Wd * .18, 3, Wd * .22);
    m.fillStyle = f && f.br ? '#ff4545' : '#8c1f1f'; m.fillRect(-L / 2, -Wd * .42, 2.5, Wd * .84);
    m.restore();
  }

  // ===== ОТРИСОВКА КВАРТАЛОВ ГОРОДА (ЗНАКОВЫЕ ВЫВЕСКИ GARAGE, GAS, DRIFT CLUB КАК НА 3670.PNG) =====
  function drawBlockInterior(bx, by, z, cam, ct, isDay) {
    const bt = blockType(bx, by);
    const ox = ((bx * BLK + 4) * TS - cam.x) * z, oy = ((by * BLK + 4) * TS - cam.y) * z;
    const sz = 9 * TS * z, t = TS * z, h = hs(bx * 3.1 + by * 7.7);

    if (bt === 'garage_hub') {
      m.fillStyle = '#1d2236'; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = '#252c4a'; m.fillRect(ox + t * .6, oy + t * 2.2, sz - t * 1.2, sz - t * 3);
      m.strokeStyle = '#60a5fa'; m.lineWidth = 2.5; m.strokeRect(ox + t * .6, oy + t * 2.2, sz - t * 1.2, sz - t * 3);
      m.fillStyle = 'rgba(96,165,250,.18)'; m.fillRect(ox + t * .6, oy + sz - t * 2.6, sz - t * 1.2, t * 2);
      m.fillStyle = '#93c5fd'; m.font = `700 ${Math.max(10, Math.round(18 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('GARAGE', ox + sz * .5, oy + sz * .62);
    } else if (bt === 'gas') {
      m.fillStyle = '#1e2030'; m.fillRect(ox, oy, sz, sz);
      // Парковка у АЗС
      m.strokeStyle = 'rgba(255,255,255,.25)'; m.lineWidth = 1;
      for (let k = 1; k <= 4; k++) { m.beginPath(); m.moveTo(ox + k * t * 1.4, oy + sz - t * 2); m.lineTo(ox + k * t * 1.4, oy + sz - t * .3); m.stroke(); }
      // Неоновый розовый навес GAS (как на 3670.png)
      m.fillStyle = '#2a1836'; m.fillRect(ox + t * 1.4, oy + t * 1.6, sz - t * 2.8, t * 3.2);
      m.strokeStyle = '#f472b6'; m.lineWidth = 2.5; m.strokeRect(ox + t * 1.4, oy + t * 1.6, sz - t * 2.8, t * 3.2);
      m.fillStyle = '#fbcfe8'; m.font = `700 ${Math.max(10, Math.round(18 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('GAS', ox + sz * .5, oy + t * 3.4);
    } else if (bt === 'drift_club') {
      m.fillStyle = '#1a152e'; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = '#291a4a'; m.fillRect(ox + t * .6, oy + t * .8, sz - t * 1.2, sz - t * 1.8);
      m.strokeStyle = '#c084fc'; m.lineWidth = 2.5; m.strokeRect(ox + t * .6, oy + t * .8, sz - t * 1.2, sz - t * 1.8);
      m.fillStyle = '#e879f9'; m.font = `700 ${Math.max(9, Math.round(14 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('DRIFT CLUB', ox + sz * .5, oy + sz * .44);
      m.fillStyle = 'rgba(232,121,249,.45)'; m.font = `600 ${Math.max(7, Math.round(9 * z))}px "Inter",sans-serif`;
      m.fillText('САКУРА АРЕНА ▸', ox + sz * .5, oy + sz * .66);
    } else if (bt === 'parking') {
      m.fillStyle = isDay ? '#2e343e' : '#1b202e'; m.fillRect(ox, oy, sz, sz);
      m.strokeStyle = 'rgba(235,240,248,.3)'; m.lineWidth = 1.2;
      for (let k = 1; k < 8; k++) { m.beginPath(); m.moveTo(ox + k * t, oy + t * .4); m.lineTo(ox + k * t, oy + t * 2); m.moveTo(ox + k * t, oy + sz - t * 2); m.lineTo(ox + k * t, oy + sz - t * .4); m.stroke(); }
      m.fillStyle = 'rgba(185,168,255,.45)'; m.font = `700 ${Math.max(8, Math.round(11 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('DRIFT LOT', ox + sz * .5, oy + sz * .52);
    } else if (bt === 'park') {
      m.fillStyle = isDay ? '#2e633c' : '#182b24'; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = isDay ? '#2d7ab8' : '#153452'; m.beginPath(); m.ellipse(ox + sz * .5, oy + sz * .5, t * 2.2, t * 1.6, 0, 0, 7); m.fill();
      [[1.3, 1.3], [7.6, 1.4], [1.4, 7.5], [7.5, 7.4]].forEach(([tx, ty], idx) => {
        m.fillStyle = idx % 2 ? '#e879c6' : (isDay ? '#3f8a52' : '#245236');
        m.beginPath(); m.arc(ox + tx * t, oy + ty * t, t * .72, 0, 7); m.fill();
      });
    } else if (bt === 'plaza') {
      m.fillStyle = isDay ? '#6d7380' : '#272c40'; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = '#2563eb'; m.beginPath(); m.arc(ox + sz * .5, oy + sz * .5, t * 1.4, 0, 7); m.fill();
      m.strokeStyle = '#b9a8ff'; m.lineWidth = 2; m.stroke();
    } else if (bt === 'ind') {
      m.fillStyle = '#1b1d29'; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = '#47393b'; m.fillRect(ox + t * .2, oy + t * .2, t * 3.6, t * 3.6);
      m.fillStyle = '#334257'; m.fillRect(ox + t * 5.2, oy + t * .2, t * 3.6, t * 3.6);
      m.fillStyle = '#3c4745'; m.fillRect(ox + t * .2, oy + t * 5.2, t * 3.6, t * 3.6);
      ['#8c3830', '#2d5780', '#7a7230'].forEach((cc, idx) => { m.fillStyle = cc; m.fillRect(ox + t * 5.4, oy + t * (5.4 + idx * 1.1), t * 3.1, t * .82); });
    } else if (bt === 'heli') {
      m.fillStyle = ct.bldg[Math.floor(h * ct.bldg.length)]; m.fillRect(ox, oy, sz, sz);
      m.fillStyle = '#161f33'; m.fillRect(ox + t * .7, oy + t * .7, sz - t * 1.4, sz - t * 1.4);
      m.strokeStyle = '#b9a8ff'; m.lineWidth = 2; m.beginPath(); m.arc(ox + sz * .5, oy + sz * .5, t * 2.1, 0, 7); m.stroke();
      m.fillStyle = '#b9a8ff'; m.font = `700 ${Math.max(10, Math.round(22 * z))}px "JetBrains Mono",monospace`; m.textAlign = 'center'; m.fillText('H', ox + sz * .5, oy + sz * .5 + 7 * z);
    } else {
      m.fillStyle = '#1b1f30'; m.fillRect(ox, oy, sz, sz);
      const b1 = ct.bldg[Math.floor(h * ct.bldg.length)], b2 = ct.bldg[(Math.floor(h * ct.bldg.length) + 1) % ct.bldg.length];
      m.fillStyle = b1; m.fillRect(ox + t * .2, oy + t * .2, t * 4.2, t * 8.6);
      m.fillStyle = b2; m.fillRect(ox + t * 4.8, oy + t * .2, t * 4.0, t * 4.2);
      m.fillStyle = b1; m.fillRect(ox + t * 4.8, oy + t * 4.8, t * 4.0, t * 4.0);
      m.fillStyle = 'rgba(240,210,130,.35)'; m.fillRect(ox + t * .8, oy + t * 1.2, t * 1.2, t * .7); m.fillRect(ox + t * 5.6, oy + t * 1.2, t * 1.2, t * .7);
    }
  }

  // ===== ОТРИСОВКА 3 СЦЕН ГОРОДА (GRID, DRIFT ARENA САКУРА, 4-ПОЛОСНОЕ ШОССЕ) =====
  function cityDraw(w, h) {
    const c = RT.C; if (!c) return;
    const z = RT.zoom, cam = RT.cam, dk = curCityDk(), D = DIST[dk], ct = D.ct;
    const tod = getTimeOfDay(dk, true), isDay = tod === 1;
    const P2 = (x, y) => [(x - cam.x) * z, (y - cam.y) * z];

    if (RT.cityScene === 'drift_arena') {
      // ДРИФТ-АРЕНА САКУРА (как на среднем левом скрине референса 3670.png!)
      m.fillStyle = '#131121'; m.fillRect(0, 0, w, h);
      const [cx, cy] = P2(0, 0);
      // Внешнее кольцо трибун и стена с надписью DRIFT
      m.fillStyle = '#1e1b33'; m.beginPath(); m.ellipse(cx, cy, 420 * z, 295 * z, 0, 0, 7); m.fill();
      // Полотно трека
      m.fillStyle = '#252738'; m.beginPath(); m.ellipse(cx, cy, 360 * z, 240 * z, 0, 0, 7); m.fill();
      // Следы резины по кольцу
      m.strokeStyle = 'rgba(10,12,20,.45)'; m.lineWidth = 18 * z;
      m.beginPath(); m.ellipse(cx, cy, 248 * z, 158 * z, 0, 0, 7); m.stroke();
      // Красно-белые поребрики (внешний и внутренний)
      m.setLineDash([16 * z, 16 * z]);
      m.strokeStyle = '#c94242'; m.lineWidth = 8 * z;
      m.beginPath(); m.ellipse(cx, cy, 360 * z, 240 * z, 0, 0, 7); m.stroke();
      m.beginPath(); m.ellipse(cx, cy, 128 * z, 76 * z, 0, 0, 7); m.stroke();
      m.lineDashOffset = 16 * z; m.strokeStyle = '#eef2f7';
      m.beginPath(); m.ellipse(cx, cy, 360 * z, 240 * z, 0, 0, 7); m.stroke();
      m.beginPath(); m.ellipse(cx, cy, 128 * z, 76 * z, 0, 0, 7); m.stroke();
      m.setLineDash([]);
      // Центральный газон и сакуры вокруг арены
      m.fillStyle = '#1d292a'; m.beginPath(); m.ellipse(cx, cy, 122 * z, 70 * z, 0, 0, 7); m.fill();
      m.fillStyle = '#c084fc'; m.font = `700 ${Math.max(12, Math.round(28 * z))}px "JetBrains Mono",monospace`;
      m.textAlign = 'center'; m.fillText('DRIFT', cx, cy + 9 * z);
      for (let k = 0; k < 14; k++) {
        const a = k * Math.PI * 2 / 14;
        const [sx, sy] = P2(Math.cos(a) * 405, Math.sin(a) * 278);
        m.fillStyle = '#e879c6'; m.beginPath(); m.arc(sx, sy, 22 * z, 0, 7); m.fill();
        m.fillStyle = '#fbcfe8'; m.beginPath(); m.arc(sx - 5 * z, sy - 4 * z, 10 * z, 0, 7); m.fill();
      }
      // Тандем-бот, который дрифтит боком по кольцу!
      const bx = Math.cos(tandemAng) * 245, by = Math.sin(tandemAng) * 155;
      const ba = Math.atan2(Math.cos(tandemAng) * 155, -Math.sin(tandemAng) * 245) + .45;
      const [bp, bq] = P2(bx, by);
      m.fillStyle = 'rgba(225,230,245,.28)'; m.beginPath(); m.arc(bp - Math.cos(ba) * 18 * z, bq - Math.sin(ba) * 18 * z, 12 * z, 0, 7); m.fill();
      carTop(bp, bq, ba, 44 * z, 20 * z, COL[7], CARS[0].p, 2, { hl: 1, isDay: false });
    } else if (RT.cityScene === 'highway') {
      // 4-ПОЛОСНОЕ НОЧНОЕ ШОССЕ С УКАЗАТЕЛЯМИ (как на среднем правом скрине 3670.png!)
      m.fillStyle = '#101824'; m.fillRect(0, 0, w, h);
      const [lx] = P2(-150, 0), roadW = 300 * z;
      m.fillStyle = '#1f2334'; m.fillRect(lx, 0, roadW, h);
      // Обочины и лес
      m.fillStyle = '#12221c'; m.fillRect(0, 0, lx, h); m.fillRect(lx + roadW, 0, w - (lx + roadW), h);
      m.fillStyle = '#e4e8f0'; m.fillRect(lx + 3, 0, 2, h); m.fillRect(lx + roadW - 5, 0, 2, h);
      // 4 полосы разметки
      m.strokeStyle = 'rgba(240,210,120,.55)'; m.lineWidth = 2; m.setLineDash([22 * z, 24 * z]);
      m.lineDashOffset = cam.y * z;
      [-74, 0, 74].forEach(ox => { const [px] = P2(ox, 0); m.beginPath(); m.moveTo(px, 0); m.lineTo(px, h); m.stroke(); });
      m.setLineDash([]);
      // Деревья и фонари вдоль шоссе
      const yStart = Math.floor(cam.y / 140) * 140;
      for (let wy = yStart - 140; wy < cam.y + h / z + 200; wy += 140) {
        const [, sy] = P2(0, wy);
        m.fillStyle = '#1e3b2e';
        m.beginPath(); m.arc(lx - 26 * z, sy, 18 * z, 0, 7); m.arc(lx + roadW + 26 * z, sy, 18 * z, 0, 7); m.fill();
        m.fillStyle = '#ffe9a8';
        m.beginPath(); m.arc(lx - 4 * z, sy, 3 * z, 0, 7); m.arc(lx + roadW + 4 * z, sy, 3 * z, 0, 7); m.fill();
      }
      // Трафик шоссе
      hwyCars.forEach(tc => {
        const [tx, ty] = P2(tc.x, tc.y);
        if (ty > -80 && ty < h + 80) carTop(tx, ty, -Math.PI / 2, (tc.truck ? 68 : 44) * z, (tc.truck ? 24 : 20) * z, COL[tc.c], tc.p, 0, { hl: 1, truck: tc.truck });
      });
      // Верхние зелёные дорожные знаки (Центр ↑ | Аэропорт ✈ | Порт →)
      const gStart = Math.floor(cam.y / 720) * 720;
      for (let gy = gStart; gy < cam.y + h / z + 200; gy += 720) {
        const [, sy] = P2(0, gy);
        m.fillStyle = '#384152'; m.fillRect(lx - 12 * z, sy - 4, roadW + 24 * z, 6);
        [['Центр ↑', -100], ['Аэропорт ✈', 0], ['Порт →', 100]].forEach(([lb, ox]) => {
          const [sx2] = P2(ox, 0);
          m.fillStyle = '#14533c'; rrect(m, sx2 - 44 * z, sy - 14 * z, 88 * z, 22 * z, 4); m.fill();
          m.strokeStyle = '#cbd5e1'; m.lineWidth = 1.2; m.stroke();
          m.fillStyle = '#fff'; m.font = `700 ${Math.max(8, Math.round(9.5 * z))}px "Inter",sans-serif`;
          m.textAlign = 'center'; m.fillText(lb, sx2, sy + 1 * z);
        });
      }
    } else {
      // ГОРОДСКАЯ СЕТКА С ВЫВЕСКАМИ GARAGE, GAS, DRIFT CLUB
      const x0 = Math.floor(cam.x / TS), x1 = Math.floor((cam.x + w / z) / TS);
      const y0 = Math.floor(cam.y / TS), y1 = Math.floor((cam.y + h / z) / TS), s = Math.ceil(TS * z) + 1;
      m.fillStyle = isDay ? '#222833' : '#101220'; m.fillRect(0, 0, w, h);

      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const ux = md(tx, BLK), uy = md(ty, BLK), sx = Math.floor((tx * TS - cam.x) * z), sy = Math.floor((ty * TS - cam.y) * z), rx = ux < RW, ry = uy < RW;
        if (rx || ry) {
          m.fillStyle = isDay ? '#353c47' : ct.road; m.fillRect(sx, sy, s, s);
          if (rx && !ry && (uy === RW || uy === BLK - 1)) {
            m.fillStyle = 'rgba(235,240,248,.48)'; for (let z2 = 2; z2 < s - 2; z2 += 5) m.fillRect(sx + z2, sy + 2, 2.5, s - 4);
          } else if (ry && !rx && (ux === RW || ux === BLK - 1)) {
            m.fillStyle = 'rgba(235,240,248,.48)'; for (let z2 = 2; z2 < s - 2; z2 += 5) m.fillRect(sx + 2, sy + z2, s - 4, 2.5);
          }
          m.fillStyle = '#c9a64c';
          if (rx && !ry && ux === 1 && !(ty & 1)) m.fillRect(sx + (s >> 1) - 1, sy, 2, s);
          if (ry && !rx && uy === 1 && !(tx & 1)) m.fillRect(sx, sy + (s >> 1) - 1, s, 2);
        } else if (ux === RW || ux === BLK - 1 || uy === RW || uy === BLK - 1) {
          m.fillStyle = isDay ? '#6d7582' : '#31374d'; m.fillRect(sx, sy, s, s);
          if (!isDay && (ux === RW || ux === BLK - 1) && (uy === RW || uy === BLK - 1)) {
            m.fillStyle = ct.lamp; m.beginPath(); m.arc(sx + s / 2, sy + s / 2, 2, 0, 7); m.fill();
            m.globalAlpha = .13; m.beginPath(); m.arc(sx + s / 2, sy + s / 2, 20 * z, 0, 7); m.fill(); m.globalAlpha = 1;
          }
        }
      }

      const bx0 = Math.floor(x0 / BLK), bx1 = Math.floor(x1 / BLK), by0 = Math.floor(y0 / BLK), by1 = Math.floor(y1 / BLK);
      for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
        drawBlockInterior(bx, by, z, cam, ct, isDay);
        if (hasRadar(bx, by)) {
          const [px, py] = P2(bx * BLK * TS + 42, by * BLK * TS + 42);
          m.strokeStyle = '#5cb8ff'; m.lineWidth = 2; m.beginPath(); m.arc(px, py, 16 * z, 0, 7); m.stroke();
          m.fillStyle = '#fff'; m.font = `700 ${Math.max(7, Math.round(8 * z))}px "JetBrains Mono",monospace`; m.textAlign = 'center'; m.fillText('CAM', px, py + 3);
        }
      }
      RT.N.forEach(n => { const [wx, wy] = np(n), [p, q] = P2(wx, wy); if (p > -60 && p < w + 60 && q > -60 && q < h + 60) carTop(p, q, n.v ? (n.d > 0 ? Math.PI / 2 : -Math.PI / 2) : (n.d > 0 ? 0 : Math.PI), 44 * z, 20 * z, COL[n.c], n.p, 0, { hl: 1, isDay }); });
    }

    // Двойные следы дрифта и густой белый дым
    m.fillStyle = 'rgba(6,8,14,.46)';
    c.skid.forEach(k => { const [p1, q1] = P2(k.x1, k.y1), [p2, q2] = P2(k.x2, k.y2); m.fillRect(p1, q1, 3.2 * z, 3.2 * z); m.fillRect(p2, q2, 3.2 * z, 3.2 * z); });
    c.smoke.forEach(sm => { const [p, q] = P2(sm.x, sm.y); m.globalAlpha = Math.max(0, sm.l * .72); m.fillStyle = '#e2e8f5'; m.beginPath(); m.arc(p, q, sm.r * z, 0, 7); m.fill(); });
    m.globalAlpha = 1;

    // Метка доставки
    if (RT.J && RT.J.tx < 1e8) {
      const [p, q] = P2(RT.J.tx, RT.J.ty), pu = 1 + Math.sin(RT.T * 6) * .22;
      m.strokeStyle = '#4ec27d'; m.lineWidth = 2.5; m.beginPath(); m.arc(p, q, 26 * z * pu, 0, 7); m.stroke();
      m.fillStyle = 'rgba(78,194,125,.22)'; m.beginPath(); m.arc(p, q, 26 * z, 0, 7); m.fill();
      if (p < 10 || p > w - 10 || q < 54 || q > h - 10) {
        const an = Math.atan2(RT.J.ty - c.y, RT.J.tx - c.x); m.save(); m.translate(Math.max(18, Math.min(w - 18, p)), Math.max(66, Math.min(h - 18, q))); m.rotate(an);
        m.fillStyle = '#4ec27d'; m.beginPath(); m.moveTo(11, 0); m.lineTo(-6, -8); m.lineTo(-6, 8); m.fill(); m.restore();
      }
    }

    if (RT.COP) { const [cp, cq] = P2(RT.COP.x, RT.COP.y); carTop(cp, cq, RT.COP.a, 46 * z, 21 * z, COL[0], CARS[33].p, 0, { hl: 1, cop: 1, isDay }); }
    const [p0, q0] = P2(c.x, c.y), nit = (c.nit || RT.K.KeyN) && c.n2 > 0, hlc = ['#ffe9a8', '#9be2ff', '#ffe055', '#d93848'][st(S.cur).ext.hl || 0];
    carTop(p0, q0, c.a, CARS[S.cur].len * 9.5 * z, 20 * z, COL[st(S.cur).c % COL.length], CARS[S.cur].p, st(S.cur).ext.sp, { hl: 1, hlc, br: c.brake || RT.K.Space, ni: nit, isDay });

    if (D.wet && RT.cityScene === 'grid') {
      m.strokeStyle = 'rgba(155,205,245,.4)'; m.lineWidth = 1;
      for (let k = 0; k < 65; k++) { const rx = (hs(k * 3) * w + RT.T * 70) % w, ry = (hs(k * 9) * h + RT.T * 420) % h; m.beginPath(); m.moveTo(rx, ry); m.lineTo(rx - 3, ry + 10); m.stroke(); }
    }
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
    m.fillStyle = '#121524'; m.fillRect(0, 0, w, h); const L = Math.min(h * .55, w * .78);
    carTop(w / 2, h / 2, -Math.PI / 2, L, L * .46, COL[RT.WS.col % COL.length], CARS[RT.WS.ci].p, RT.WS.own ? st(RT.WS.ci).ext.sp : 0, { hl: 0 });
    RT.WS.spots.forEach(s => { m.fillStyle = `rgba(96,66,38,${.28 + .2 * s.a})`; m.beginPath(); m.arc(s.x * w, s.y * h, 14, 0, 7); m.fill(); });
  }
  function wipe(e) {
    const WS = RT.WS; if (!WS) return;
    const r = cv.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width, ly = (e.clientY - r.top) / r.height;
    WS.spots = WS.spots.filter(s => { if (Math.hypot(s.x - lx, s.y - ly) < .08) { s.a -= .6; return s.a > 0; } return true; });
    if (!WS.spots.length) {
      const pay = WS.own ? 0 : 420 + Math.round(Math.random() * 240);
      S.cash += pay; if (WS.own) S.shine = 3; save();
      say(WS.own ? 'БЛЕСК: +10% К ПРИЗАМ ×3' : 'ГОТОВО +' + fmt$(pay), 2.0); RT.WS = null; RT.mode = 'city';
    }
  }

  function cityHud(w, h) {
    m.textAlign = 'left'; m.font = '700 11px "JetBrains Mono",monospace';
    if (RT.mode === 'wash') { m.fillStyle = '#e4e8ef'; m.fillText('ТРИ ГРЯЗЬ ПАЛЬЦЕМ · ' + (RT.WS ? Math.round(100 * (1 - RT.WS.spots.length / RT.WS.n)) : 100) + '%', 12, 62); }
    else {
      const c = RT.C, jy = RT.jy, J = RT.J, dk = curCityDk();
      const inLoc = window.NDOnline?.state?.byLoc?.[dk] || 1;
      m.fillStyle = '#eef2f7'; m.fillText(`${DIST[dk].n} · в локации ${inLoc}`, 12, 56);

      if (S.set.ctl === 'joy' && jy.on) {
        const R2 = 48 * S.set.js; m.globalAlpha = S.set.al; m.strokeStyle = '#b9a8ff'; m.lineWidth = 2;
        m.beginPath(); m.arc(jy.x0, jy.y0, R2, 0, 7); m.stroke(); m.fillStyle = '#b9a8ff';
        m.beginPath(); m.arc(jy.x0 + jy.x * R2, jy.y0 + jy.y * R2, 16, 0, 7); m.fill(); m.globalAlpha = 1;
      }

      if (c.dPts > 15) {
        m.save(); m.textAlign = 'center';
        m.fillStyle = 'rgba(16,18,32,.86)'; rrect(m, w * .5 - 92, 64, 184, 34, 7); m.fill();
        m.strokeStyle = '#b9a8ff'; m.lineWidth = 1.5; m.stroke();
        m.fillStyle = '#e879f9'; m.font = '700 12px "JetBrains Mono",monospace';
        m.fillText(`DRIFT ${Math.round(c.dPts)}  ×${c.dMul.toFixed(1)}`, w * .5, 79);
        m.fillStyle = '#9aa3bd'; m.font = '600 9px "JetBrains Mono",monospace';
        m.fillText(`УГОЛ ${Math.round(c.dAng)}°`, w * .5, 92);
        m.restore();
      }

      const sp = Math.hypot(c.vx, c.vy), tire = Math.round(st(S.cur).tire);
      const yHud = S.set.ctl === 'btn' ? h - 102 : h - 34;
      m.fillStyle = '#b9a8ff'; m.font = '700 14px "JetBrains Mono",monospace'; m.fillText(`${Math.round(sp * .9)} км/ч`, 14, yHud);
      m.fillStyle = tire < 30 ? '#e05252' : '#cfd6e0'; m.font = '700 9px "JetBrains Mono",monospace'; m.fillText(`ШИНЫ ${tire}%`, 14, yHud + 12);
      m.fillStyle = '#242942'; m.fillRect(14, yHud + 17, 92, 5); m.fillStyle = '#4ea3e0'; m.fillRect(14, yHud + 17, 92 * c.n2, 5);

      if (J) {
        let t = (JN[J.k] || 'ЗАКАЗ') + ' · ' + Math.max(0, Math.ceil(J.t)) + 'c';
        if (J.k === 'drift') t += ' · ' + Math.round(J.sc);
        m.fillStyle = J.k === 'chase' ? '#ff6b6b' : '#b9a8ff'; m.font = '700 11px "JetBrains Mono",monospace'; m.fillText(t, 12, 74);
      }
    }
    if (RT.toastT > 0) {
      m.textAlign = 'center'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillStyle = '#090b12'; m.fillText(RT.toast, w / 2 + 1, h * .32 + 1);
      m.fillStyle = '#fff'; m.fillText(RT.toast, w / 2, h * .32);
    }
  }

  // ===== ОБРАБОТЧИКИ КАСАНИЙ НА CANVAS (ВРАЩЕНИЕ В ГАРАЖЕ + ДЖОЙСТИК + МОЙКА) =====
  const bindCityBtn = (el, prop) => {
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} window.NDAudio?.init(); if (RT.C) RT.C[prop] = true; el.classList.add('pressed'); });
    const up = () => { if (RT.C) RT.C[prop] = false; el.classList.remove('pressed'); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, up));
  };
  bindCityBtn($('#bB'), 'brake'); bindCityBtn($('#bN'), 'nit'); bindCityBtn($('#bDr'), 'drf');
  bindCityBtn($('#bG'), 'gasB'); bindCityBtn($('#bLt'), 'lt'); bindCityBtn($('#bRt'), 'rt');
  $('#bSpot')?.addEventListener('click', triggerNearSpot);

  cv.addEventListener('pointerdown', e => {
    window.NDAudio?.init();
    if (RT.mode === 'garage' && RT.tab !== 4) {
      garDrag = { on: true, id: e.pointerId, x0: e.clientX, yaw0: RT.garYaw || 0 };
      try { cv.setPointerCapture(e.pointerId); } catch {}
    } else if (RT.mode === 'city' && S.set.ctl === 'joy' && RT.jy.id < 0 && (e.clientX < innerWidth / 2) !== !!S.set.flip) {
      RT.jy = { on: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 };
      try { cv.setPointerCapture(e.pointerId); } catch {}
    } else if (RT.mode === 'wash') wipe(e);
  });
  cv.addEventListener('pointermove', e => {
    if (garDrag.on && e.pointerId === garDrag.id) {
      RT.garYaw = garDrag.yaw0 + (e.clientX - garDrag.x0) * .014;
    } else if (RT.mode === 'city' && S.set.ctl === 'joy' && e.pointerId === RT.jy.id) {
      const R2 = 48 * S.set.js, dx = e.clientX - RT.jy.x0, dy2 = e.clientY - RT.jy.y0, l = Math.hypot(dx, dy2) || 1, q = Math.min(1, l / R2);
      RT.jy.x = dx / l * q; RT.jy.y = dy2 / l * q;
    } else if (RT.mode === 'wash' && e.buttons) wipe(e);
  });
  ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, e => {
    if (e.pointerId === garDrag.id) garDrag.on = false;
    if (e.pointerId === RT.jy.id) RT.jy = { on: false, id: -1, x0: 0, y0: 0, x: 0, y: 0 };
  }));

  window.NDR = { draw, cityStep, clearSpr, enterCity, exitCity, teleportToLoc, startCityJob, startWash, triggerNearSpot, drawPlateCanvas };
  start();
})();
