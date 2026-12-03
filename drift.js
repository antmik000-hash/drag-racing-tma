(() => {
  'use strict';

  const WORLD_W = 7200, WORLD_H = 5200;
  const TRACK_HALF_W = 240;

  const RAW_WAYPOINTS = [
    [-2200, -1650], [-950, -1950], [450, -1720], [1750, -1500],
    [2580, -780], [2680, 480], [2180, 1480], [1080, 1650],
    [320, 820], [720, -260], [120, -760], [-650, -240],
    [-420, 1120], [-1080, 1920], [-2220, 1680], [-2540, 620],
    [-1760, 110], [-2120, -720], [-2580, -1220]
  ];

  const TRACK_PTS = [];
  function buildSpline() {
    const N = RAW_WAYPOINTS.length;
    const sub = 14;
    for (let i = 0; i < N; i++) {
      const p0 = RAW_WAYPOINTS[(i - 1 + N) % N];
      const p1 = RAW_WAYPOINTS[i];
      const p2 = RAW_WAYPOINTS[(i + 1) % N];
      const p3 = RAW_WAYPOINTS[(i + 2) % N];
      for (let s = 0; s < sub; s++) {
        const t = s / sub, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        TRACK_PTS.push({ x, y });
      }
    }
    for (let i = 0; i < TRACK_PTS.length; i++) {
      const prev = TRACK_PTS[(i - 1 + TRACK_PTS.length) % TRACK_PTS.length];
      const next = TRACK_PTS[(i + 1) % TRACK_PTS.length];
      const dx = next.x - prev.x, dy = next.y - prev.y, l = Math.hypot(dx, dy) || 1;
      TRACK_PTS[i].nx = -dy / l;
      TRACK_PTS[i].ny = dx / l;
      TRACK_PTS[i].ang = Math.atan2(dy, dx);
    }
  }
  buildSpline();

  const CLIP_ZONES = [
    { x: -1950, y: -1780, r: 150 },
    { x: 2480,  y: 520,   r: 160 },
    { x: 180,   y: -740,  r: 145 },
    { x: -1250, y: 1860,  r: 160 },
    { x: -2420, y: 650,   r: 150 }
  ];

  // Богатые 2.5D декорации вдоль всего трека
  const PROPS = [];
  const TREES = [];
  const LIGHT_TOWERS = [];
  const TIRE_STACKS = [];

  function buildDecorations() {
    const baseBuildings = [
      { x: -1350, y: -2420, w: 420, h: 140, zH: 34, kind: 'stand', col: '#7d2630', label: 'MAIN GRANDSTAND' },
      { x: -780,  y: -2390, w: 320, h: 120, zH: 26, kind: 'pit',   col: '#263042', label: 'PIT GARAGES' },
      { x: 350,   y: -2290, w: 280, h: 110, zH: 28, kind: 'cnt',   col: '#2c4a6e', label: 'PORT DOCK 01' },
      { x: 1100,  y: -2140, w: 260, h: 105, zH: 30, kind: 'cnt',   col: '#8c3528', label: 'CARGO' },
      { x: 3020,  y: -520,  w: 140, h: 420, zH: 36, kind: 'stand', col: '#5c4928', label: 'VIP STAND' },
      { x: 3040,  y: 320,   w: 130, h: 320, zH: 28, kind: 'cnt',   col: '#2c4a6e', label: 'MAERSK' },
      { x: 2450,  y: 1960,  w: 360, h: 130, zH: 32, kind: 'crane', col: '#a86b1c', label: 'CRANE #4' },
      { x: 840,   y: 2120,  w: 320, h: 130, zH: 26, kind: 'pit',   col: '#2c3548', label: 'DRIFT HUB' },
      { x: -3060, y: -320,  w: 140, h: 400, zH: 32, kind: 'stand', col: '#2b4d3e', label: 'PADDOCK' },
      { x: -2980, y: 520,   w: 140, h: 320, zH: 28, kind: 'cnt',   col: '#7d2630', label: 'IMPORT' },
      { x: -2100, y: 2150,  w: 380, h: 130, zH: 34, kind: 'stand', col: '#3a3454', label: 'SOUTH ARENA' }
    ];
    baseBuildings.forEach(b => PROPS.push(b));

    // Авто-генерация плотного декора вдоль обеих сторон трассы
    const hHash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const tooCloseToTrack = (px, py, minD) => {
      for (let i = 0; i < TRACK_PTS.length; i += 3) {
        const dx = px - TRACK_PTS[i].x, dy = py - TRACK_PTS[i].y;
        if (dx * dx + dy * dy < minD * minD) return true;
      }
      return false;
    };

    const cntCols = ['#7d2630', '#274c73', '#9c6821', '#285c45', '#4c386e', '#3a4457'];
    for (let i = 0; i < TRACK_PTS.length; i += 6) {
      const p = TRACK_PTS[i];
      for (const side of [-1, 1]) {
        const seed = i * 13 + (side > 0 ? 7 : 19);
        const r = hHash(seed);

        // Стопки покрышек вдоль поворотов
        if (i % 12 === 0) {
          const tx = p.x + p.nx * side * (TRACK_HALF_W + 30);
          const ty = p.y + p.ny * side * (TRACK_HALF_W + 30);
          if (!tooCloseToTrack(tx, ty, TRACK_HALF_W + 18)) {
            TIRE_STACKS.push({ x: tx, y: ty, red: (i % 24 === 0) });
          }
        }

        // Башни прожекторов
        if (i % 18 === 0 && side === 1) {
          const lx = p.x + p.nx * (TRACK_HALF_W + 78);
          const ly = p.y + p.ny * (TRACK_HALF_W + 78);
          if (!tooCloseToTrack(lx, ly, TRACK_HALF_W + 46)) {
            LIGHT_TOWERS.push({ x: lx, y: ly });
          }
        }

        // Контейнеры / гаражи / бочки
        const off = TRACK_HALF_W + 140 + r * 140;
        const ox = p.x + p.nx * side * off;
        const oy = p.y + p.ny * side * off;
        if (tooCloseToTrack(ox, oy, TRACK_HALF_W + 95)) continue;

        if (r < 0.44) {
          const horiz = hHash(seed + 3) > 0.5;
          PROPS.push({
            x: ox - (horiz ? 85 : 36), y: oy - (horiz ? 36 : 85),
            w: horiz ? 170 : 72, h: horiz ? 72 : 170,
            zH: 22 + Math.floor(hHash(seed + 5) * 16),
            kind: 'cnt',
            col: cntCols[Math.floor(hHash(seed + 9) * cntCols.length)],
            label: hHash(seed + 11) > 0.65 ? 'DRIFT' : ''
          });
        } else if (r < 0.80) {
          TREES.push({ x: ox, y: oy, r: 28 + hHash(seed + 4) * 20, dark: hHash(seed + 8) > 0.5 });
        }
      }
    }
  }
  buildDecorations();

  let D = null;

  function closestTrackPoint(px, py) {
    let bestD2 = Infinity, bestIdx = 0;
    for (let i = 0; i < TRACK_PTS.length; i += 2) {
      const dx = px - TRACK_PTS[i].x, dy = py - TRACK_PTS[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
    }
    const N = TRACK_PTS.length;
    for (let o = -2; o <= 2; o++) {
      const idx = (bestIdx + o + N) % N;
      const dx = px - TRACK_PTS[idx].x, dy = py - TRACK_PTS[idx].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = idx; }
    }
    const pt = TRACK_PTS[bestIdx];
    const dist = Math.sqrt(bestD2);
    return { pt, dist, dx: px - pt.x, dy: py - pt.y };
  }

  function enter(opts = {}) {
    const ND = window.ND; if (!ND || !ND.S.o[ND.S.cur]) return;
    const s = ND.stats(ND.S.cur);
    const maxV = Math.min(430, 225 + (s.hp / s.w) * 185);
    const isSnow = opts.snow != null ? !!opts.snow : !!ND.S.winterMode;

    D = {
      x: -1100, y: -1920, a: 0.08, vx: 0, vy: 0, vf: 0, vl: 0, av: 0,
      steerAng: 0, wheelSpin: 0,
      maxV, acc: maxV * 1.45, sus: s.sus, brk: s.brk, n2: s.n2o ? 1 : 0,
      lt: false, rt: false, gas: false, brkOn: false, hb: false, nit: false,
      score: 0, curChain: 0, mult: 1.0, chainTimer: 0, bestChain: 0,
      angleDeg: 0, tandemBonus: false, snow: isSnow,
      storyEp: opts.storyEp ?? null,
      targetScore: opts.targetScore || 0,
      storyPay: opts.pay || 0,
      timeLeft: opts.timeLimit || (opts.timed ? 90 : 0),
      skids: [], smoke: [], sparks: [],
      snowflakes: Array.from({ length: 55 }, () => ({ x: Math.random(), y: Math.random(), r: 1.4 + Math.random() * 2.2, sp: 0.25 + Math.random() * 0.45 })),
      camX: -1100, camY: -1920, zoom: 0.96
    };

    ND.RT.mode = 'drift';
    ND.RT.garOpen = false;
    document.body.classList.add('drift');
    document.body.classList.remove('mapmode', 'sheet-open', 'gar-open', 'inrace', 'city', 'poi-open');
    window.NDMap?.setActive(false);
    window.NDAudio?.init();
    window.NDOnline?.pushPresence(0, 'drift');
    if (D.targetScore) ND.say(`СЮЖЕТНЫЙ ДРИФТ: НАБЕРИ ${D.targetScore.toLocaleString('en-US')} ОЧКОВ!`, 2.4);
    else ND.say(window.NDOnline?.state?.room ? 'ТАНДЕМ-ДРИФТ С ДРУЗЬЯМИ!' : (D.snow ? 'ЗИМНЯЯ 2.5D ДРИФТ-АРЕНА!' : '2.5D ДРИФТ-АРЕНА!'), 2.0);
    ND.ui();
  }

  function exit(payCash = true) {
    const ND = window.ND; if (!ND) return;
    const stEp = D?.storyEp;
    let stWin = false, stPay = 0;

    if (D && payCash) {
      D.score += Math.round(D.curChain * D.mult);
      if (stEp != null && D.targetScore > 0) {
        stWin = D.score >= D.targetScore;
        stPay = stWin ? D.storyPay : 0;
        if (stWin) {
          ND.S.cash += stPay;
          ND.S.xp += 120;
          const ep = window.NDData?.STORY_EPISODES?.[stEp];
          if (ep) {
            ND.S.rep += ep.rep;
            if ((ND.S.storyEp || 0) <= ep.id) { ND.S.storyEp = ep.id + 1; ND.S.cases[ep.caseId] = (ND.S.cases[ep.caseId] || 0) + 1; }
          }
          ND.save();
        }
      } else {
        const reward = Math.round(D.score * 0.16 * (ND.clanCashMult?.() || 1));
        if (reward > 0) {
          ND.S.cash += reward;
          ND.S.xp += Math.min(260, Math.round(D.score / 220));
          ND.S.rep += Math.min(30, Math.floor(D.score / 2800));
          ND.save();
          ND.say(`ДРИФТ ЗАВЕРШЁН · +${ND.fmt$(reward)}`, 2.2);
        }
      }
    }
    D = null;
    document.body.classList.remove('drift');
    window.NDAudio?.updateEngine({ on: false });
    window.NDShaders?.hide(ND.cv);
    if (window.NDOnline?.state?.room?.kind === 'drift') window.NDOnline.leaveRoom();
    ND.RT.mode = 'map';
    window.NDMap?.setActive(true);
    window.NDOnline?.pushPresence(0, 'map');
    ND.ui();
    if (stEp != null && payCash) {
      ND.onCityStoryComplete?.(stEp, stWin, stPay);
    }
  }

  function toggleSnow() {
    if (!D) return;
    D.snow = !D.snow;
    window.ND?.say(D.snow ? 'СНЕГ НА ДРИФТ-АРЕНЕ ВКЛ' : 'СУХОЙ АСФАЛЬТ ВКЛ', 1.4);
  }

  function setBtn(prop, on) {
    if (!D) return;
    D[prop] = !!on;
  }

  function spawnWallSparks(wx, wy, count = 14) {
    if (!D) return;
    for (let k = 0; k < count; k++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 150;
      D.sparks.push({ x: wx, y: wy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, l: 0.35 + Math.random() * 0.25, ml: 0.6 });
    }
    if (D.sparks.length > 75) D.sparks.splice(0, D.sparks.length - 75);
  }

  function step(dt) {
    const ND = window.ND; if (!D || !ND) return;
    const K = ND.RT.K || {};
    const steer = (D.rt || K.KeyD || K.ArrowRight ? 1 : 0) - (D.lt || K.KeyA || K.ArrowLeft ? 1 : 0);
    const gas = (D.gas || K.KeyW || K.ArrowUp) ? 1 : 0;
    const brk = !!(D.brkOn || K.KeyS || K.ArrowDown);
    const hb = !!(D.hb || K.Space || K.ShiftLeft);
    const nit = (D.nit || K.KeyN) && D.n2 > 0;

    if (D.timeLeft > 0) {
      D.timeLeft -= dt;
      if (D.timeLeft <= 0) { exit(true); return; }
    }

    const fx = Math.cos(D.a), fy = Math.sin(D.a);
    let vf = D.vx * fx + D.vy * fy;
    let vl = -D.vx * fy + D.vy * fx;
    const sp = Math.hypot(vf, vl);

    const snowSlip = D.snow ? 0.78 : 1.0;
    const steerRate = hb ? 4.4 : (gas ? 3.8 : 3.2);
    const spdK = sp > 10 ? (0.48 + 0.52 * Math.min(1, sp / 65)) : 0;
    const tgtAv = steer * steerRate * spdK * (vf < -6 ? -1 : 1);
    D.av += (tgtAv - D.av) * Math.min(1, dt * (hb ? 9.5 : 13));
    D.a += D.av * dt;

    const nfx = Math.cos(D.a), nfy = Math.sin(D.a);
    vf = D.vx * nfx + D.vy * nfy;
    vl = -D.vx * nfy + D.vy * nfx;

    if (nit) D.n2 = Math.max(0, D.n2 - dt * 0.28);
    if (gas) vf += D.acc * (nit ? 1.55 : (hb ? 0.90 : 1.0)) * dt;
    if (brk) {
      if (vf > 12) vf -= Math.min(vf, D.acc * 2.1 * D.brk * dt);
      else vf = Math.max(-85, vf - D.acc * 0.7 * dt);
    }

    // Авто-скольжение без зажимания ручника (на снегу скользит ещё плавнее)
    if (hb && sp > 24) {
      vl += steer * Math.min(220, sp) * 1.65 * dt;
      vl *= Math.exp(-1.0 * snowSlip * dt);
      vf *= Math.exp(-0.30 * dt);
    } else if (Math.abs(steer) > 0.05 && sp > 34) {
      vl += steer * Math.min(198, sp) * (gas ? 1.24 : 0.88) * dt;
      vl *= Math.exp(-1.35 * snowSlip * dt);
      vf *= Math.exp(-0.18 * dt);
    } else {
      vl *= Math.exp(-2.9 * snowSlip * dt);
      vf *= Math.exp(-(gas ? 0.22 : 1.12) * dt);
    }

    vf = Math.min(vf, D.maxV * (nit ? 1.32 : 1));
    vl = Math.max(-245, Math.min(245, vl));
    D.vf = vf; D.vl = vl;
    D.vx = nfx * vf - nfy * vl;
    D.vy = nfy * vf + nfx * vl;

    const tgtSteer = Math.max(-0.62, Math.min(0.62, steer * 0.48 - Math.sign(vl) * Math.min(0.36, Math.abs(vl) / 260)));
    D.steerAng += (tgtSteer - D.steerAng) * Math.min(1, dt * 15);
    D.wheelSpin += vf * dt * 0.30;

    D.x += D.vx * dt;
    D.y += D.vy * dt;

    // Физические бортики
    const cl = closestTrackPoint(D.x, D.y);
    const maxOffset = TRACK_HALF_W - 22;
    if (cl.dist > maxOffset) {
      const nx = cl.dx / (cl.dist || 1);
      const ny = cl.dy / (cl.dist || 1);
      D.x = cl.pt.x + nx * maxOffset;
      D.y = cl.pt.y + ny * maxOffset;

      const vn = D.vx * nx + D.vy * ny;
      if (vn > 0) {
        D.vx -= 1.52 * vn * nx;
        D.vy -= 1.52 * vn * ny;
        D.vx *= 0.78; D.vy *= 0.78;
        if (vn > 44) {
          spawnWallSparks(D.x + nx * 16, D.y + ny * 16, 16);
          window.NDAudio?.bumpThump(Math.min(1, vn / 135));
          try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('medium'); } catch {}
          if (D.curChain > 250) {
            ND.say('УДАР В БОРТ! КОМБО СБРОШЕНО', 1.1);
            D.curChain = 0; D.mult = 1.0; D.chainTimer = 0;
          }
        }
      }
    }

    const slipAng = sp > 34 ? Math.atan2(Math.abs(vl), Math.max(20, Math.abs(vf))) * 180 / Math.PI : 0;
    D.angleDeg = Math.round(slipAng);
    const drifting = sp > 40 && slipAng >= 11 && slipAng <= 84;

    const peers = window.NDOnline?.sampleRoomPeers?.() || [];
    D.tandemBonus = peers.some(p => Math.hypot(p.x - D.x, p.y - D.y) < 220);
    const inClip = CLIP_ZONES.some(cz => Math.hypot(cz.x - D.x, cz.y - D.y) < cz.r + 22);

    if (drifting) {
      const rate = (sp * 0.44 + slipAng * 2.8) * (inClip ? 1.85 : 1.0) * (D.tandemBonus ? 2.0 : 1.0);
      D.curChain += rate * dt;
      D.mult = Math.min(5.0, +(D.mult + dt * (D.tandemBonus ? 0.55 : 0.30)).toFixed(2));
      D.chainTimer = 1.9;

      const rx = D.x - nfx * 18, ry = D.y - nfy * 18, sxL = -nfy * 9, syL = nfx * 9;
      D.skids.push({ x1: rx + sxL, y1: ry + syL, x2: rx - sxL, y2: ry - syL });
      if (D.skids.length > 260) D.skids.shift();
      D.smoke.push({ x: rx + (Math.random() > 0.5 ? sxL : -sxL), y: ry + (Math.random() > 0.5 ? syL : -syL), l: 0.72, ml: 0.72, r: 12 + Math.random() * 9 });
      if (D.smoke.length > 85) D.smoke.shift();
    } else if (D.curChain > 0) {
      D.chainTimer -= dt;
      if (D.chainTimer <= 0) {
        const gained = Math.round(D.curChain * D.mult);
        D.score += gained;
        if (gained > D.bestChain) D.bestChain = gained;
        D.curChain = 0; D.mult = 1.0;
        window.NDAudio?.beep(860, 0.08, 'triangle', 0.05);
        ND.say(`+${gained.toLocaleString('en-US')} PTS`, 0.9);
      }
    }

    if (D.storyEp != null && D.targetScore > 0 && (D.score + D.curChain * D.mult) >= D.targetScore) {
      exit(true);
      return;
    }

    D.smoke.forEach(s => { s.l -= dt; s.r += dt * 26; });
    D.smoke = D.smoke.filter(s => s.l > 0);
    D.sparks.forEach(s => { s.l -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92; });
    D.sparks = D.sparks.filter(s => s.l > 0);
    if (D.snow) {
      D.snowflakes.forEach(f => {
        f.y = (f.y + f.sp * dt) % 1;
        f.x = (f.x + 0.08 * dt) % 1;
      });
    }

    // КРУПНАЯ МАШИНА: приближённая кинематографичная камера (0.86..1.04 вместо 0.46)
    const tgtZ = sp > 240 ? 0.84 : 1.02;
    D.zoom += (tgtZ - D.zoom) * Math.min(1, dt * 3.2);
    D.camX += (D.x + D.vx * 0.24 - D.camX) * Math.min(1, dt * 7);
    D.camY += (D.y + D.vy * 0.24 - D.camY) * Math.min(1, dt * 7);

    const curCar = window.NDData?.CARS?.[ND.S.cur] || {};
    window.NDAudio?.updateEngine({
      on: true, type: curCar.eng || 'i6', maxRpm: curCar.rpmMax || 8000,
      rpm: 1400 + Math.min(1, sp / D.maxV) * 5600 + (drifting ? 1100 : 0),
      speed: sp * 0.28, throttle: gas > 0 || nit,
      hasTurbo: curCar.tb || ND.st(ND.S.cur).u[1] > 0,
      slip: drifting ? Math.min(1, slipAng / 48) : 0, wet: D.snow ? 1 : 0, nit
    });

    if (window.NDOnline?.state?.room?.kind === 'drift') {
      window.NDOnline.sendPeerState({
        x: Math.round(D.x), y: Math.round(D.y), a: +D.a.toFixed(3),
        vx: Math.round(D.vx), vy: Math.round(D.vy),
        steer: +D.steerAng.toFixed(2), drf: drifting ? 1 : 0, nit: nit ? 1 : 0, brk: brk ? 1 : 0,
        score: Math.round(D.score + D.curChain * D.mult)
      });
    }
  }

  function draw25DProp(m, pr, snow) {
    const zH = pr.zH || 24;
    // Тень
    m.fillStyle = 'rgba(3,5,10,.55)';
    m.fillRect(pr.x + 14, pr.y + 18, pr.w + 6, pr.h + 6);

    // Боковая грань (2.5D-объём)
    m.fillStyle = '#0d111a';
    m.fillRect(pr.x, pr.y + pr.h - 6, pr.w, 12);

    // Верхняя/фасадная плоскость
    m.fillStyle = pr.col;
    m.fillRect(pr.x, pr.y - zH * 0.5, pr.w, pr.h);

    if (pr.kind === 'cnt') {
      // Гофрированные рёбра морского контейнера
      m.strokeStyle = 'rgba(0,0,0,.32)'; m.lineWidth = 4;
      const horiz = pr.w >= pr.h;
      if (horiz) {
        for (let x = pr.x + 14; x < pr.x + pr.w - 10; x += 18) {
          m.beginPath(); m.moveTo(x, pr.y - zH * 0.5 + 3); m.lineTo(x, pr.y - zH * 0.5 + pr.h - 3); m.stroke();
        }
      } else {
        for (let y = pr.y - zH * 0.5 + 14; y < pr.y - zH * 0.5 + pr.h - 10; y += 18) {
          m.beginPath(); m.moveTo(pr.x + 3, y); m.lineTo(pr.x + pr.w - 3, y); m.stroke();
        }
      }
    } else if (pr.kind === 'stand') {
      // Трибуна со зрителями
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        m.fillStyle = r % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.22)';
        if (pr.w >= pr.h) m.fillRect(pr.x + 8, pr.y - zH * 0.5 + 12 + r * (pr.h - 24) / rows, pr.w - 16, 12);
        else m.fillRect(pr.x + 12 + r * (pr.w - 24) / rows, pr.y - zH * 0.5 + 8, 12, pr.h - 16);
      }
      // Огоньки/люди на трибунах
      for (let k = 0; k < 22; k++) {
        m.fillStyle = ['#e8ba4a', '#e6eaf2', '#c94552', '#52a5e0'][k % 4];
        const px = pr.x + 14 + ((k * 47) % Math.max(20, pr.w - 28));
        const py = pr.y - zH * 0.5 + 14 + ((k * 31) % Math.max(20, pr.h - 28));
        m.fillRect(px, py, 5, 5);
      }
    } else if (pr.kind === 'crane') {
      m.strokeStyle = '#e8ba4a'; m.lineWidth = 6;
      m.strokeRect(pr.x + 6, pr.y - zH * 0.5 + 6, pr.w - 12, pr.h - 12);
      m.beginPath();
      m.moveTo(pr.x + 6, pr.y - zH * 0.5 + 6); m.lineTo(pr.x + pr.w - 6, pr.y - zH * 0.5 + pr.h - 6);
      m.moveTo(pr.x + pr.w - 6, pr.y - zH * 0.5 + 6); m.lineTo(pr.x + 6, pr.y - zH * 0.5 + pr.h - 6);
      m.stroke();
    }

    if (snow) {
      m.fillStyle = 'rgba(225,238,255,.32)';
      m.fillRect(pr.x + 4, pr.y - zH * 0.5 + 4, pr.w - 8, Math.min(24, pr.h * 0.45));
    }

    m.strokeStyle = 'rgba(255,255,255,.24)'; m.lineWidth = 3;
    m.strokeRect(pr.x, pr.y - zH * 0.5, pr.w, pr.h);

    if (pr.label) {
      m.fillStyle = '#fff'; m.font = '700 20px "JetBrains Mono",monospace';
      m.textAlign = 'center'; m.textBaseline = 'middle';
      m.fillText(pr.label, pr.x + pr.w * 0.5, pr.y - zH * 0.5 + pr.h * 0.5);
    }
  }

  function draw(m, w, h) {
    const ND = window.ND; if (!D || !ND) return;
    const z = D.zoom;
    const toScr = (wx, wy) => [w * 0.5 + (wx - D.camX) * z, h * 0.5 + (wy - D.camY) * z];

    // Основа площадки (зимний снег или тёмный индустриальный бетон)
    m.fillStyle = D.snow ? '#2a3444' : '#12161f';
    m.fillRect(0, 0, w, h);

    m.save();
    m.translate(w * 0.5 - D.camX * z, h * 0.5 - D.camY * z);
    m.scale(z, z);

    // Плиты площадки
    m.strokeStyle = D.snow ? 'rgba(220,235,255,.08)' : 'rgba(255,255,255,.04)';
    m.lineWidth = 3;
    const vx0 = D.camX - (w * 0.65) / z, vx1 = D.camX + (w * 0.65) / z;
    const vy0 = D.camY - (h * 0.65) / z, vy1 = D.camY + (h * 0.65) / z;
    const gx0 = Math.floor(vx0 / 180) * 180, gy0 = Math.floor(vy0 / 180) * 180;
    m.beginPath();
    for (let x = gx0; x <= vx1; x += 180) { m.moveTo(x, vy0); m.lineTo(x, vy1); }
    for (let y = gy0; y <= vy1; y += 180) { m.moveTo(vx0, y); m.lineTo(vx1, y); }
    m.stroke();

    // Полотно трассы
    const trace = () => {
      m.beginPath();
      TRACK_PTS.forEach((p, idx) => idx ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y));
      m.closePath();
    };
    m.lineJoin = 'round'; m.lineCap = 'round';
    trace(); m.strokeStyle = '#07090e'; m.lineWidth = TRACK_HALF_W * 2 + 56; m.stroke();
    trace(); m.strokeStyle = '#566075'; m.lineWidth = TRACK_HALF_W * 2 + 34; m.stroke();
    trace(); m.strokeStyle = D.snow ? '#2f3848' : '#232834'; m.lineWidth = TRACK_HALF_W * 2; m.stroke();
    trace(); m.strokeStyle = D.snow ? 'rgba(215,232,250,.14)' : 'rgba(8,10,15,.46)'; m.lineWidth = TRACK_HALF_W * 1.15; m.stroke();
    trace(); m.strokeStyle = 'rgba(232,186,74,.42)'; m.lineWidth = 4; m.setLineDash([34, 40]); m.stroke(); m.setLineDash([]);

    // Поребрики + стрелки направления
    for (let i = 0; i < TRACK_PTS.length; i++) {
      const a = TRACK_PTS[i], b = TRACK_PTS[(i + 1) % TRACK_PTS.length];
      if (a.x < vx0 - 300 || a.x > vx1 + 300 || a.y < vy0 - 300 || a.y > vy1 + 300) continue;
      m.strokeStyle = (Math.floor(i / 2) & 1) ? '#eef2fa' : '#b82838';
      m.lineWidth = 14;
      [-1, 1].forEach(side => {
        const off = side * (TRACK_HALF_W + 6);
        m.beginPath();
        m.moveTo(a.x + a.nx * off, a.y + a.ny * off);
        m.lineTo(b.x + b.nx * off, b.y + b.ny * off);
        m.stroke();
      });
      if (i % 14 === 0) {
        m.save(); m.translate(a.x, a.y); m.rotate(a.ang);
        m.strokeStyle = 'rgba(255,255,255,.16)'; m.lineWidth = 6;
        m.beginPath(); m.moveTo(-24, -22); m.lineTo(14, 0); m.lineTo(-24, 22); m.stroke();
        m.restore();
      }
    }

    // Клиппинг-зоны
    CLIP_ZONES.forEach(cz => {
      if (cz.x < vx0 - 220 || cz.x > vx1 + 220 || cz.y < vy0 - 220 || cz.y > vy1 + 220) return;
      m.strokeStyle = 'rgba(217,154,56,.82)'; m.lineWidth = 5; m.setLineDash([16, 12]);
      m.beginPath(); m.arc(cz.x, cz.y, cz.r, 0, Math.PI * 2); m.stroke();
      m.setLineDash([]);
      m.fillStyle = 'rgba(217,154,56,.12)'; m.beginPath(); m.arc(cz.x, cz.y, cz.r, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#e8ba4a'; m.font = '700 18px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText('CLIP ×2', cz.x, cz.y + 6);
    });

    // Старт/финиш
    for (let r = -7; r <= 7; r++) {
      for (let col = 0; col < 2; col++) {
        m.fillStyle = (r + col) & 1 ? '#111' : '#f2f5fa';
        m.fillRect(-1100 + col * 18, -1920 + r * 28, 18, 28);
      }
    }

    // Стопки шин вдоль бортиков
    for (const ts of TIRE_STACKS) {
      if (ts.x < vx0 - 80 || ts.x > vx1 + 80 || ts.y < vy0 - 80 || ts.y > vy1 + 80) continue;
      m.fillStyle = ts.red ? '#a82938' : '#1b202c';
      m.beginPath(); m.arc(ts.x, ts.y, 16, 0, Math.PI * 2); m.fill();
      m.strokeStyle = '#d8dfec'; m.lineWidth = 2.5; m.stroke();
      m.fillStyle = '#090b10'; m.beginPath(); m.arc(ts.x, ts.y, 7, 0, Math.PI * 2); m.fill();
    }

    // Следы резины и дым/снежная пыль
    m.fillStyle = D.snow ? 'rgba(18,24,34,.40)' : 'rgba(5,7,11,.56)';
    for (const sk of D.skids) {
      m.fillRect(sk.x1 - 4, sk.y1 - 4, 8, 8);
      m.fillRect(sk.x2 - 4, sk.y2 - 4, 8, 8);
    }
    for (const sm of D.smoke) {
      const al = Math.max(0, (sm.l / sm.ml) * 0.48);
      m.fillStyle = D.snow ? `rgba(235,245,255,${al})` : `rgba(225,232,245,${al})`;
      m.beginPath(); m.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); m.fill();
    }
    for (const spk of D.sparks) {
      m.fillStyle = spk.l > 0.3 ? '#ffe066' : '#ff7b29';
      m.fillRect(spk.x - 3.5, spk.y - 3.5, 7, 7);
    }

    // 2.5D-объекты, деревья и прожекторы
    for (const pr of PROPS) {
      if (pr.x + pr.w < vx0 - 100 || pr.x > vx1 + 100 || pr.y + pr.h < vy0 - 100 || pr.y > vy1 + 100) continue;
      draw25DProp(m, pr, D.snow);
    }
    for (const tr of TREES) {
      if (tr.x < vx0 - 80 || tr.x > vx1 + 80 || tr.y < vy0 - 80 || tr.y > vy1 + 80) continue;
      m.fillStyle = 'rgba(0,0,0,.42)'; m.beginPath(); m.arc(tr.x + 8, tr.y + 10, tr.r, 0, Math.PI * 2); m.fill();
      m.fillStyle = D.snow ? (tr.dark ? '#385258' : '#4a686e') : (tr.dark ? '#183828' : '#234f36');
      m.beginPath(); m.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); m.fill();
      if (D.snow) {
        m.fillStyle = 'rgba(232,244,255,.72)';
        m.beginPath(); m.arc(tr.x - tr.r * 0.18, tr.y - tr.r * 0.18, tr.r * 0.65, 0, Math.PI * 2); m.fill();
      }
    }
    for (const lt of LIGHT_TOWERS) {
      if (lt.x < vx0 - 180 || lt.x > vx1 + 180 || lt.y < vy0 - 180 || lt.y > vy1 + 180) continue;
      const g = m.createRadialGradient(lt.x, lt.y, 6, lt.x, lt.y, 175);
      g.addColorStop(0, 'rgba(255,232,165,.22)'); g.addColorStop(1, 'rgba(255,232,165,0)');
      m.fillStyle = g; m.beginPath(); m.arc(lt.x, lt.y, 175, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#384152'; m.fillRect(lt.x - 6, lt.y - 6, 12, 12);
      m.fillStyle = '#fff4c4'; m.beginPath(); m.arc(lt.x, lt.y, 4.5, 0, Math.PI * 2); m.fill();
    }
    m.restore();

    // Крупные машины (друзья + игрок)
    const { COL = [], CARS = [] } = window.NDData || {};
    const peers = window.NDOnline?.sampleRoomPeers?.() || [];

    const drawTopCar = (wx, wy, ang, carIdx, colIdx, ext, steer, wSpin, flags, label) => {
      const [sx, sy] = toScr(wx, wy);
      const car = CARS[carIdx] || CARS[0];
      const L = (car.bike ? 3.5 : car.len) * 15.2 * z;
      const Wd = (car.bike ? 15 : 31) * z;
      if (window.NDR?.drawTopCar) {
        window.NDR.drawTopCar(sx, sy, ang, L, Wd, COL[colIdx % COL.length], car.p, ext?.sp || 0, {
          hl: 1, br: flags.brk, ni: flags.nit, steer, wSpin, rimIdx: ext?.rim || 0, isBike: !!car.bike
        });
      }
      if (label) {
        m.fillStyle = 'rgba(10,12,18,.84)'; m.fillRect(sx - 38, sy - 38, 76, 15);
        m.fillStyle = '#fff'; m.font = '700 9px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText(label.slice(0, 11), sx, sy - 27);
      }
    };

    for (const p of peers) {
      drawTopCar(p.x, p.y, p.a || 0, p.car || 0, p.col || 1, p.ext, p.steer || 0, ND.RT.T * 6, { brk: p.brk, nit: p.nit }, p.nick);
    }

    const q = ND.st(ND.S.cur);
    drawTopCar(D.x, D.y, D.a, ND.S.cur, q.c, q.ext, D.steerAng, D.wheelSpin, { brk: D.brkOn, nit: D.nit && D.n2 > 0 }, '');

    // Падающий снег поверх кадра в зимнем режиме
    if (D.snow) {
      m.fillStyle = 'rgba(235,244,255,.78)';
      for (const f of D.snowflakes) {
        m.beginPath(); m.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2); m.fill();
      }
    }

    // HUD Дрифта
    const tot = Math.round(D.score);
    m.fillStyle = 'rgba(10,12,18,.86)'; m.fillRect(10, 52, 184, 62);
    m.strokeStyle = D.tandemBonus ? '#3fb977' : '#364059'; m.lineWidth = 1.4; m.strokeRect(10, 52, 184, 62);
    m.fillStyle = '#8b95a8'; m.font = '700 9px "JetBrains Mono",monospace'; m.textAlign = 'left';
    const topLabel = D.targetScore ? `ЦЕЛЬ: ${D.targetScore.toLocaleString('en-US')}` : (D.tandemBonus ? 'ТАНДЕМ ×2 · ОЧКИ' : 'ДРИФТ ОЧКИ');
    m.fillText(topLabel + (D.timeLeft > 0 ? ` · ${Math.ceil(D.timeLeft)}с` : ''), 18, 66);
    m.fillStyle = '#fff'; m.font = '700 18px "JetBrains Mono",monospace';
    m.fillText(tot.toLocaleString('en-US'), 18, 88);
    m.fillStyle = '#d99a38'; m.font = '700 10px "JetBrains Mono",monospace';
    m.fillText(`УГОЛ ${D.angleDeg}° · ${Math.round(Math.hypot(D.vx, D.vy) * 0.8)} КМ/Ч`, 18, 106);

    if (D.curChain > 15) {
      m.textAlign = 'center';
      m.fillStyle = D.tandemBonus ? '#3fb977' : '#e8ba4a';
      m.font = '700 22px "JetBrains Mono",monospace';
      m.fillText(`+${Math.round(D.curChain).toLocaleString('en-US')} ×${D.mult.toFixed(1)}`, w * 0.5, 92);
    }

    // Мини-карта
    const mmW = 104, mmH = 76, mmX = w - mmW - 10, mmY = 52;
    m.fillStyle = 'rgba(10,12,18,.86)'; m.fillRect(mmX, mmY, mmW, mmH);
    m.strokeStyle = '#364059'; m.lineWidth = 1.2; m.strokeRect(mmX, mmY, mmW, mmH);
    const msx = mmW / WORLD_W, msy = mmH / WORLD_H;
    m.strokeStyle = '#5c667d'; m.lineWidth = 2.2; m.beginPath();
    TRACK_PTS.forEach((p, idx) => {
      const rx = mmX + (p.x + WORLD_W * 0.5) * msx, ry = mmY + (p.y + WORLD_H * 0.5) * msy;
      idx ? m.lineTo(rx, ry) : m.moveTo(rx, ry);
    });
    m.closePath(); m.stroke();
    for (const p of peers) {
      m.fillStyle = '#52a5e0'; m.beginPath();
      m.arc(mmX + (p.x + WORLD_W * 0.5) * msx, mmY + (p.y + WORLD_H * 0.5) * msy, 2.5, 0, Math.PI * 2); m.fill();
    }
    m.fillStyle = '#3fb977'; m.beginPath();
    m.arc(mmX + (D.x + WORLD_W * 0.5) * msx, mmY + (D.y + WORLD_H * 0.5) * msy, 3.2, 0, Math.PI * 2); m.fill();

    if (ND.RT.toastT > 0) {
      m.textAlign = 'center'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillStyle = '#090b10'; m.fillText(ND.RT.toast, w * 0.5 + 1, h * 0.28 + 1);
      m.fillStyle = '#fff'; m.fillText(ND.RT.toast, w * 0.5, h * 0.28);
    }
  }

  window.NDDrift = { enter, exit, step, draw, setBtn, toggleSnow, isActive: () => !!D };
})();
