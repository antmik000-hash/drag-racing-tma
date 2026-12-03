(() => {
  'use strict';

  const WORLD_W = 7200, WORLD_H = 5200;
  const TRACK_HALF_W = 196;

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
    { x: -1950, y: -1780, r: 132 },
    { x: 2480,  y: 520,   r: 140 },
    { x: 180,   y: -740,  r: 130 },
    { x: -1250, y: 1860,  r: 140 },
    { x: -2420, y: 650,   r: 132 }
  ];

  // Плотное окружение и растительность вокруг всей трассы
  const PROPS = [];
  const TREES = [];
  const BUSHES = [];
  const SNOWDRIFTS = [];
  const SNOWMEN = [];
  const CONES = [];
  const LIGHT_TOWERS = [];
  const TIRE_STACKS = [];
  const BANNERS = [];
  const PARKED = [];

  function buildDecorations() {
    const hHash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const tooCloseToTrack = (px, py, minD) => {
      for (let i = 0; i < TRACK_PTS.length; i += 2) {
        const dx = px - TRACK_PTS[i].x, dy = py - TRACK_PTS[i].y;
        if (dx * dx + dy * dy < minD * minD) return true;
      }
      return false;
    };

    const baseBuildings = [
      { x: -1350, y: -2360, w: 420, h: 140, zH: 34, kind: 'stand', col: '#7d2630', label: 'MAIN GRANDSTAND' },
      { x: -780,  y: -2330, w: 320, h: 120, zH: 26, kind: 'pit',   col: '#263042', label: 'PIT GARAGES' },
      { x: 350,   y: -2220, w: 280, h: 110, zH: 28, kind: 'cnt',   col: '#2c4a6e', label: 'PORT DOCK 01' },
      { x: 1100,  y: -2070, w: 260, h: 105, zH: 30, kind: 'shop',  col: '#8c3528', label: 'COFFEE & TIRES' },
      { x: 2960,  y: -520,  w: 140, h: 420, zH: 36, kind: 'stand', col: '#5c4928', label: 'VIP STAND' },
      { x: 2980,  y: 320,   w: 130, h: 320, zH: 28, kind: 'cnt',   col: '#2c4a6e', label: 'DRIFT CARGO' },
      { x: 2420,  y: 1920,  w: 360, h: 130, zH: 32, kind: 'crane', col: '#a86b1c', label: 'CRANE #4' },
      { x: 840,   y: 2060,  w: 320, h: 130, zH: 26, kind: 'shop',  col: '#2c3548', label: 'DRIFT HUB 24/7' },
      { x: -3000, y: -320,  w: 140, h: 400, zH: 32, kind: 'stand', col: '#2b4d3e', label: 'PADDOCK' },
      { x: -2920, y: 520,   w: 140, h: 320, zH: 28, kind: 'cnt',   col: '#7d2630', label: 'IMPORT' },
      { x: -2100, y: 2100,  w: 380, h: 130, zH: 34, kind: 'stand', col: '#3a3454', label: 'SOUTH ARENA' }
    ];
    baseBuildings.forEach(b => PROPS.push(b));

    const cntCols = ['#7d2630', '#274c73', '#9c6821', '#285c45', '#4c386e', '#3a4457'];
    const shopLabels = ['TIRE SHOP', 'GARAGE', '24/7', 'DRIFT CAFE', 'TURBO LAB'];

    // Плотная линия декора, растительности, сугробов, конусов и снеговиков вдоль всего трека
    for (let i = 0; i < TRACK_PTS.length; i += 2) {
      const p = TRACK_PTS[i];
      for (const side of [-1, 1]) {
        const seed = i * 17 + (side > 0 ? 7 : 29);
        const r = hHash(seed);

        // Оранжевые конусы и стопки шин у самого бортика
        if (i % 6 === 0) {
          const cx = p.x + p.nx * side * (TRACK_HALF_W + 26);
          const cy = p.y + p.ny * side * (TRACK_HALF_W + 26);
          if (!tooCloseToTrack(cx, cy, TRACK_HALF_W + 16)) {
            if (i % 12 === 0) TIRE_STACKS.push({ x: cx, y: cy, red: (i % 24 === 0) });
            else CONES.push({ x: cx, y: cy });
          }
        }

        // Сугробы вдоль обочин (видны в зимнем режиме, летом — зелёные кусты/газон)
        if (i % 4 === 0) {
          const sx = p.x + p.nx * side * (TRACK_HALF_W + 46 + r * 24);
          const sy = p.y + p.ny * side * (TRACK_HALF_W + 46 + r * 24);
          if (!tooCloseToTrack(sx, sy, TRACK_HALF_W + 26)) {
            SNOWDRIFTS.push({ x: sx, y: sy, rx: 32 + r * 30, ry: 16 + hHash(seed + 2) * 14, ang: p.ang });
          }
        }

        // Башни прожекторов
        if (i % 14 === 0 && side === 1) {
          const lx = p.x + p.nx * (TRACK_HALF_W + 68);
          const ly = p.y + p.ny * (TRACK_HALF_W + 68);
          if (!tooCloseToTrack(lx, ly, TRACK_HALF_W + 42)) {
            LIGHT_TOWERS.push({ x: lx, y: ly });
          }
        }

        // Баннеры вдоль трассы
        if (i % 16 === 0 && side === -1) {
          const bx = p.x - p.nx * (TRACK_HALF_W + 38);
          const by = p.y - p.ny * (TRACK_HALF_W + 38);
          if (!tooCloseToTrack(bx, by, TRACK_HALF_W + 24)) {
            BANNERS.push({ x: bx, y: by, ang: p.ang, txt: i % 32 === 0 ? 'DRIFT STREET' : 'APEX CLUB', col: i % 32 === 0 ? '#9e2634' : '#d99a38' });
          }
        }

        // Средняя полоса: деревья, кусты, снеговики, магазинчики, контейнеры
        const off = TRACK_HALF_W + 96 + r * 145;
        const ox = p.x + p.nx * side * off;
        const oy = p.y + p.ny * side * off;
        if (tooCloseToTrack(ox, oy, TRACK_HALF_W + 64)) continue;

        if (r < 0.16 && i % 6 === 0) {
          const horiz = hHash(seed + 3) > 0.5;
          const isShop = hHash(seed + 15) > 0.55;
          PROPS.push({
            x: ox - (horiz ? 72 : 38), y: oy - (horiz ? 38 : 72),
            w: horiz ? 144 : 76, h: horiz ? 76 : 144,
            zH: 22 + Math.floor(hHash(seed + 5) * 14),
            kind: isShop ? 'shop' : 'cnt',
            col: cntCols[Math.floor(hHash(seed + 9) * cntCols.length)],
            label: isShop ? shopLabels[i % shopLabels.length] : (hHash(seed + 11) > 0.5 ? 'DRIFT' : '')
          });
        } else if (r < 0.58) {
          TREES.push({
            x: ox, y: oy,
            r: 22 + hHash(seed + 4) * 22,
            pine: hHash(seed + 6) > 0.35,
            dark: hHash(seed + 8) > 0.5
          });
        } else if (r < 0.84) {
          BUSHES.push({ x: ox, y: oy, r: 12 + hHash(seed + 12) * 13 });
        } else {
          SNOWMEN.push({ x: ox, y: oy, sc: 0.9 + hHash(seed + 14) * 0.35, ang: hHash(seed + 18) * 6.28 });
        }

        // Второй дальний пояс лесополосы, чтобы не было пустых бетонных полей
        if (i % 4 === 0) {
          const farOff = TRACK_HALF_W + 250 + hHash(seed + 21) * 260;
          const fx = p.x + p.nx * side * farOff;
          const fy = p.y + p.ny * side * farOff;
          if (!tooCloseToTrack(fx, fy, TRACK_HALF_W + 170)) {
            TREES.push({
              x: fx, y: fy,
              r: 26 + hHash(seed + 25) * 26,
              pine: hHash(seed + 27) > 0.3,
              dark: hHash(seed + 31) > 0.5
            });
          }
        }
      }
    }

    // Припаркованные машины зрителей в паддоке возле старта
    for (let k = 0; k < 6; k++) {
      PARKED.push({ x: -750 + k * 54, y: -2175, ang: Math.PI * 0.5, col: ['#9e2634', '#2d6ea3', '#d99a38', '#3fb977', '#e6eaf2', '#6f4ca8'][k] });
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
    m.fillStyle = 'rgba(3,5,10,.55)';
    m.fillRect(pr.x + 14, pr.y + 18, pr.w + 6, pr.h + 6);
    m.fillStyle = '#0d111a';
    m.fillRect(pr.x, pr.y + pr.h - 6, pr.w, 12);
    m.fillStyle = pr.col;
    m.fillRect(pr.x, pr.y - zH * 0.5, pr.w, pr.h);

    if (pr.kind === 'cnt') {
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
    } else if (pr.kind === 'shop') {
      // Полосатый козырёк и светящаяся витрина магазинчика
      m.fillStyle = '#141926';
      m.fillRect(pr.x + 8, pr.y - zH * 0.5 + 8, pr.w - 16, pr.h - 16);
      const stripeW = 14;
      for (let x = pr.x; x < pr.x + pr.w; x += stripeW) {
        m.fillStyle = (Math.floor((x - pr.x) / stripeW) & 1) ? '#eef2fa' : '#b83242';
        m.fillRect(x, pr.y - zH * 0.5 + pr.h - 12, Math.min(stripeW, pr.x + pr.w - x), 12);
      }
    } else if (pr.kind === 'stand') {
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        m.fillStyle = r % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.22)';
        if (pr.w >= pr.h) m.fillRect(pr.x + 8, pr.y - zH * 0.5 + 12 + r * (pr.h - 24) / rows, pr.w - 16, 12);
        else m.fillRect(pr.x + 12 + r * (pr.w - 24) / rows, pr.y - zH * 0.5 + 8, 12, pr.h - 16);
      }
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
      m.fillStyle = 'rgba(230,242,255,.36)';
      m.fillRect(pr.x + 4, pr.y - zH * 0.5 + 4, pr.w - 8, Math.min(24, pr.h * 0.45));
    }

    m.strokeStyle = 'rgba(255,255,255,.24)'; m.lineWidth = 3;
    m.strokeRect(pr.x, pr.y - zH * 0.5, pr.w, pr.h);

    if (pr.label) {
      m.fillStyle = '#fff'; m.font = '700 18px "JetBrains Mono",monospace';
      m.textAlign = 'center'; m.textBaseline = 'middle';
      m.fillText(pr.label, pr.x + pr.w * 0.5, pr.y - zH * 0.5 + pr.h * 0.5);
    }
  }

  function drawSnowman(m, sm) {
    m.save();
    m.translate(sm.x, sm.y);
    m.scale(sm.sc, sm.sc);
    m.fillStyle = 'rgba(0,0,0,.35)'; m.beginPath(); m.ellipse(5, 6, 16, 12, 0, 0, Math.PI * 2); m.fill();
    m.fillStyle = '#dde9f8'; m.beginPath(); m.arc(0, 0, 14, 0, Math.PI * 2); m.fill();
    m.fillStyle = '#eef5ff'; m.beginPath(); m.arc(-2, -6, 9.5, 0, Math.PI * 2); m.fill();
    // Красный шарф и морковка
    m.strokeStyle = '#c93446'; m.lineWidth = 3;
    m.beginPath(); m.arc(-2, -6, 8.5, 0.2, 2.5); m.stroke();
    m.fillStyle = '#ff7b29';
    m.beginPath(); m.moveTo(-2, -7); m.lineTo(9, -11); m.lineTo(0, -3); m.closePath(); m.fill();
    m.fillStyle = '#181c26';
    m.beginPath(); m.arc(-5, -9, 1.5, 0, Math.PI * 2); m.arc(-1, -11, 1.5, 0, Math.PI * 2); m.fill();
    m.restore();
  }

  function draw(m, w, h) {
    const ND = window.ND; if (!D || !ND) return;
    const z = D.zoom;
    const toScr = (wx, wy) => [w * 0.5 + (wx - D.camX) * z, h * 0.5 + (wy - D.camY) * z];

    // Основа: зимний снег или ночной газон/грунт с фактурой
    m.fillStyle = D.snow ? '#2c394c' : '#131d19';
    m.fillRect(0, 0, w, h);

    m.save();
    m.translate(w * 0.5 - D.camX * z, h * 0.5 - D.camY * z);
    m.scale(z, z);

    const vx0 = D.camX - (w * 0.65) / z, vx1 = D.camX + (w * 0.65) / z;
    const vy0 = D.camY - (h * 0.65) / z, vy1 = D.camY + (h * 0.65) / z;

    // Плиты/разметка площадки
    m.strokeStyle = D.snow ? 'rgba(220,235,255,.07)' : 'rgba(120,185,140,.05)';
    m.lineWidth = 3;
    const gx0 = Math.floor(vx0 / 180) * 180, gy0 = Math.floor(vy0 / 180) * 180;
    m.beginPath();
    for (let x = gx0; x <= vx1; x += 180) { m.moveTo(x, vy0); m.lineTo(x, vy1); }
    for (let y = gy0; y <= vy1; y += 180) { m.moveTo(vx0, y); m.lineTo(vx1, y); }
    m.stroke();

    // Полотно трассы (чуть уже для контроля дуги)
    const trace = () => {
      m.beginPath();
      TRACK_PTS.forEach((p, idx) => idx ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y));
      m.closePath();
    };
    m.lineJoin = 'round'; m.lineCap = 'round';
    trace(); m.strokeStyle = '#07090e'; m.lineWidth = TRACK_HALF_W * 2 + 52; m.stroke();
    trace(); m.strokeStyle = '#566075'; m.lineWidth = TRACK_HALF_W * 2 + 32; m.stroke();
    trace(); m.strokeStyle = D.snow ? '#2f3848' : '#222733'; m.lineWidth = TRACK_HALF_W * 2; m.stroke();
    trace(); m.strokeStyle = D.snow ? 'rgba(215,232,250,.15)' : 'rgba(8,10,15,.46)'; m.lineWidth = TRACK_HALF_W * 1.12; m.stroke();
    trace(); m.strokeStyle = 'rgba(232,186,74,.44)'; m.lineWidth = 4; m.setLineDash([32, 36]); m.stroke(); m.setLineDash([]);

    // Поребрики + стрелки
    for (let i = 0; i < TRACK_PTS.length; i++) {
      const a = TRACK_PTS[i], b = TRACK_PTS[(i + 1) % TRACK_PTS.length];
      if (a.x < vx0 - 300 || a.x > vx1 + 300 || a.y < vy0 - 300 || a.y > vy1 + 300) continue;
      m.strokeStyle = (Math.floor(i / 2) & 1) ? '#eef2fa' : '#b82838';
      m.lineWidth = 13;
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
        m.beginPath(); m.moveTo(-22, -20); m.lineTo(14, 0); m.lineTo(-22, 20); m.stroke();
        m.restore();
      }
    }

    // Клиппинг-зоны
    CLIP_ZONES.forEach(cz => {
      if (cz.x < vx0 - 200 || cz.x > vx1 + 200 || cz.y < vy0 - 200 || cz.y > vy1 + 200) return;
      m.strokeStyle = 'rgba(217,154,56,.85)'; m.lineWidth = 5; m.setLineDash([16, 12]);
      m.beginPath(); m.arc(cz.x, cz.y, cz.r, 0, Math.PI * 2); m.stroke();
      m.setLineDash([]);
      m.fillStyle = 'rgba(217,154,56,.12)'; m.beginPath(); m.arc(cz.x, cz.y, cz.r, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#e8ba4a'; m.font = '700 18px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText('CLIP ×2', cz.x, cz.y + 6);
    });

    // Старт/финиш
    for (let r = -6; r <= 6; r++) {
      for (let col = 0; col < 2; col++) {
        m.fillStyle = (r + col) & 1 ? '#111' : '#f2f5fa';
        m.fillRect(-1100 + col * 18, -1920 + r * 28, 18, 28);
      }
    }

    // Сугробы вдоль обочин (зимой) или островки травы (летом)
    for (const sd of SNOWDRIFTS) {
      if (sd.x < vx0 - 90 || sd.x > vx1 + 90 || sd.y < vy0 - 90 || sd.y > vy1 + 90) continue;
      m.save(); m.translate(sd.x, sd.y); m.rotate(sd.ang);
      m.fillStyle = D.snow ? 'rgba(218,234,252,.78)' : 'rgba(28,64,42,.65)';
      m.beginPath(); m.ellipse(0, 0, sd.rx, sd.ry, 0, 0, Math.PI * 2); m.fill();
      if (D.snow) {
        m.fillStyle = 'rgba(242,248,255,.85)';
        m.beginPath(); m.ellipse(-sd.rx * 0.15, -sd.ry * 0.2, sd.rx * 0.55, sd.ry * 0.48, 0, 0, Math.PI * 2); m.fill();
      }
      m.restore();
    }

    // Баннеры
    for (const bn of BANNERS) {
      if (bn.x < vx0 - 120 || bn.x > vx1 + 120 || bn.y < vy0 - 120 || bn.y > vy1 + 120) continue;
      m.save(); m.translate(bn.x, bn.y); m.rotate(bn.ang);
      m.fillStyle = '#121622'; m.fillRect(-58, -11, 116, 22);
      m.strokeStyle = bn.col; m.lineWidth = 3; m.strokeRect(-58, -11, 116, 22);
      m.fillStyle = '#eef2fa'; m.font = '700 12px "JetBrains Mono",monospace'; m.textAlign = 'center'; m.textBaseline = 'middle';
      m.fillText(bn.txt, 0, 1);
      m.restore();
    }

    // Конусы и стопки шин
    for (const cn of CONES) {
      if (cn.x < vx0 - 50 || cn.x > vx1 + 50 || cn.y < vy0 - 50 || cn.y > vy1 + 50) continue;
      m.fillStyle = '#e86820'; m.beginPath(); m.arc(cn.x, cn.y, 9, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#eef2fa'; m.beginPath(); m.arc(cn.x, cn.y, 4.5, 0, Math.PI * 2); m.fill();
    }
    for (const ts of TIRE_STACKS) {
      if (ts.x < vx0 - 80 || ts.x > vx1 + 80 || ts.y < vy0 - 80 || ts.y > vy1 + 80) continue;
      m.fillStyle = ts.red ? '#a82938' : '#1b202c';
      m.beginPath(); m.arc(ts.x, ts.y, 15, 0, Math.PI * 2); m.fill();
      m.strokeStyle = '#d8dfec'; m.lineWidth = 2.5; m.stroke();
      m.fillStyle = '#090b10'; m.beginPath(); m.arc(ts.x, ts.y, 6.5, 0, Math.PI * 2); m.fill();
    }

    // Припаркованные авто в паддоке
    for (const pk of PARKED) {
      if (pk.x < vx0 - 90 || pk.x > vx1 + 90 || pk.y < vy0 - 90 || pk.y > vy1 + 90) continue;
      m.save(); m.translate(pk.x, pk.y); m.rotate(pk.ang);
      m.fillStyle = 'rgba(0,0,0,.45)'; m.fillRect(-30, -14, 62, 30);
      m.fillStyle = pk.col; m.fillRect(-30, -14, 60, 28);
      m.fillStyle = '#151c29'; m.fillRect(-10, -11, 24, 22);
      m.restore();
    }

    // Следы резины, дым и искры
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

    // Кусты и растительность
    for (const bs of BUSHES) {
      if (bs.x < vx0 - 60 || bs.x > vx1 + 60 || bs.y < vy0 - 60 || bs.y > vy1 + 60) continue;
      m.fillStyle = 'rgba(0,0,0,.35)'; m.beginPath(); m.arc(bs.x + 5, bs.y + 5, bs.r, 0, Math.PI * 2); m.fill();
      m.fillStyle = D.snow ? '#3b5860' : '#205236';
      m.beginPath(); m.arc(bs.x, bs.y, bs.r, 0, Math.PI * 2); m.fill();
      m.fillStyle = D.snow ? 'rgba(228,242,255,.72)' : '#2e6e49';
      m.beginPath(); m.arc(bs.x - bs.r * 0.25, bs.y - bs.r * 0.25, bs.r * 0.58, 0, Math.PI * 2); m.fill();
    }

    // Снеговики (в зимнем режиме)
    if (D.snow) {
      for (const sm of SNOWMEN) {
        if (sm.x < vx0 - 60 || sm.x > vx1 + 60 || sm.y < vy0 - 60 || sm.y > vy1 + 60) continue;
        drawSnowman(m, sm);
      }
    }

    // 2.5D-объекты и многослойные деревья
    for (const pr of PROPS) {
      if (pr.x + pr.w < vx0 - 120 || pr.x > vx1 + 120 || pr.y + pr.h < vy0 - 120 || pr.y > vy1 + 120) continue;
      draw25DProp(m, pr, D.snow);
    }
    for (const tr of TREES) {
      if (tr.x < vx0 - 90 || tr.x > vx1 + 90 || tr.y < vy0 - 90 || tr.y > vy1 + 90) continue;
      m.fillStyle = 'rgba(0,0,0,.44)'; m.beginPath(); m.arc(tr.x + 9, tr.y + 11, tr.r * 1.05, 0, Math.PI * 2); m.fill();
      if (tr.pine) {
        m.fillStyle = D.snow ? '#2a464e' : (tr.dark ? '#143222' : '#1b422d');
        m.beginPath(); m.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); m.fill();
        m.fillStyle = D.snow ? '#3b616b' : '#275c3e';
        m.beginPath(); m.arc(tr.x - 3, tr.y - 4, tr.r * 0.72, 0, Math.PI * 2); m.fill();
        m.fillStyle = D.snow ? 'rgba(235,246,255,.84)' : '#397d56';
        m.beginPath(); m.arc(tr.x - 5, tr.y - 6, tr.r * 0.42, 0, Math.PI * 2); m.fill();
      } else {
        m.fillStyle = D.snow ? '#405a64' : (tr.dark ? '#1b3e2b' : '#26593c');
        m.beginPath(); m.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); m.fill();
        m.fillStyle = D.snow ? 'rgba(232,244,255,.72)' : '#34754f';
        m.beginPath(); m.arc(tr.x - tr.r * 0.22, tr.y - tr.r * 0.22, tr.r * 0.62, 0, Math.PI * 2); m.fill();
      }
    }
    for (const lt of LIGHT_TOWERS) {
      if (lt.x < vx0 - 180 || lt.x > vx1 + 180 || lt.y < vy0 - 180 || lt.y > vy1 + 180) continue;
      const g = m.createRadialGradient(lt.x, lt.y, 6, lt.x, lt.y, 185);
      g.addColorStop(0, D.snow ? 'rgba(215,236,255,.24)' : 'rgba(255,232,165,.22)');
      g.addColorStop(1, 'rgba(255,232,165,0)');
      m.fillStyle = g; m.beginPath(); m.arc(lt.x, lt.y, 185, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#384152'; m.fillRect(lt.x - 6, lt.y - 6, 12, 12);
      m.fillStyle = '#fff4c4'; m.beginPath(); m.arc(lt.x, lt.y, 4.5, 0, Math.PI * 2); m.fill();
    }
    m.restore();

    const { COL = [], CARS = [] } = window.NDData || {};
    const peers = window.NDOnline?.sampleRoomPeers?.() || [];

    const drawTopCar = (wx, wy, ang, carIdx, colIdx, ext, steer, wSpin, flags, label) => {
      const [sx, sy] = toScr(wx, wy);
      const car = CARS[carIdx] || CARS[0];
      const L = (car.len || 4.4) * 15.2 * z;
      const Wd = 31 * z;
      if (window.NDR?.drawTopCar) {
        window.NDR.drawTopCar(sx, sy, ang, L, Wd, COL[colIdx % COL.length], car.p, ext?.sp || 0, {
          hl: 1, br: flags.brk, ni: flags.nit, steer, wSpin, rimIdx: ext?.rim || 0, isBike: false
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
