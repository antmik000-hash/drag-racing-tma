(() => {
  'use strict';

  // Масштаб арены в 5 раз больше (7200 x 5200 мировых единиц)
  const WORLD_W = 7200, WORLD_H = 5200;
  const TRACK_HALF_W = 245;

  // Большая скоростная дрифт-трасса (широкие дуги + шпильки + S-связка)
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
    }
  }
  buildSpline();

  // Клиппинг-зоны (бонус ×2)
  const CLIP_ZONES = [
    { x: -1950, y: -1780, r: 150 },
    { x: 2480,  y: 520,   r: 160 },
    { x: 180,   y: -740,  r: 145 },
    { x: -1250, y: 1860,  r: 160 },
    { x: -2420, y: 650,   r: 150 }
  ];

  // 2.5D окружение (контейнеры, трибуны, мачты освещения) вдоль трассы
  const PROPS = [
    { x: -1200, y: -2420, w: 340, h: 110, col: '#7d2630', label: 'DRIFT ARENA' },
    { x: 550,   y: -2320, w: 280, h: 100, col: '#2c4a6e', label: 'PORT DOCK' },
    { x: 3080,  y: -200,  w: 120, h: 380, col: '#5c4928', label: 'VIP STAND' },
    { x: -3040, y: -150,  w: 130, h: 340, col: '#2b4d3e', label: 'PADDOCK' },
    { x: -380,  y: 420,   w: 220, h: 110, col: '#6e2e36', label: '' },
    { x: 1320,  y: 620,   w: 240, h: 120, col: '#29405c', label: '' },
    { x: -1450, y: -620,  w: 230, h: 110, col: '#4a3d2b', label: '' }
  ];

  let D = null;

  // Поиск ближайшей точки на сплайне трассы для коллизий с физическими бортиками
  function closestTrackPoint(px, py) {
    let bestD2 = Infinity, bestIdx = 0;
    for (let i = 0; i < TRACK_PTS.length; i += 2) {
      const dx = px - TRACK_PTS[i].x, dy = py - TRACK_PTS[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
    }
    // Уточняем по соседним точкам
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
    const maxV = Math.min(420, 220 + (s.hp / s.w) * 210);

    D = {
      x: -1100, y: -1920, a: 0.08, vx: 0, vy: 0, vf: 0, vl: 0, av: 0,
      steerAng: 0, wheelSpin: 0,
      maxV, acc: maxV * 1.42, sus: s.sus, brk: s.brk, n2: s.n2o ? 1 : 0,
      lt: false, rt: false, gas: false, brkOn: false, hb: false, nit: false,
      score: 0, curChain: 0, mult: 1.0, chainTimer: 0, bestChain: 0,
      angleDeg: 0, tandemBonus: false,
      timeLeft: opts.timed ? 90 : 0,
      skids: [], smoke: [], sparks: [],
      camX: -1100, camY: -1920, zoom: 0.56
    };

    ND.RT.mode = 'drift';
    ND.RT.garOpen = false;
    document.body.classList.add('drift');
    document.body.classList.remove('mapmode', 'sheet-open', 'gar-open', 'inrace', 'city', 'poi-open');
    window.NDMap?.setActive(false);
    window.NDAudio?.init();
    window.NDOnline?.pushPresence(0, 'drift');
    ND.say(window.NDOnline?.state?.room ? 'ТАНДЕМ-ДРИФТ С ДРУЗЬЯМИ!' : 'БОЛЬШАЯ 2.5D ДРИФТ-АРЕНА!', 2.0);
    ND.ui();
  }

  function exit(payCash = true) {
    const ND = window.ND; if (!ND) return;
    if (D && payCash) {
      D.score += Math.round(D.curChain * D.mult);
      const reward = Math.round(D.score * 0.16 * (ND.clanCashMult?.() || 1));
      if (reward > 0) {
        ND.S.cash += reward;
        ND.S.xp += Math.min(260, Math.round(D.score / 220));
        ND.S.rep += Math.min(30, Math.floor(D.score / 2800));
        ND.save();
        ND.say(`ДРИФТ ЗАВЕРШЁН · +${ND.fmt$(reward)}`, 2.2);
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
  }

  function setBtn(prop, on) {
    if (!D) return;
    D[prop] = !!on;
  }

  function spawnWallSparks(wx, wy, count = 12) {
    if (!D) return;
    for (let k = 0; k < count; k++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      D.sparks.push({ x: wx, y: wy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, l: 0.35 + Math.random() * 0.25, ml: 0.6 });
    }
    if (D.sparks.length > 70) D.sparks.splice(0, D.sparks.length - 70);
  }

  function step(dt) {
    const ND = window.ND; if (!D || !ND) return;
    const K = ND.RT.K || {};
    const steer = (D.rt || K.KeyD || K.ArrowRight ? 1 : 0) - (D.lt || K.KeyA || K.ArrowLeft ? 1 : 0);
    const gas = (D.gas || K.KeyW || K.ArrowUp) ? 1 : 0;
    const brk = !!(D.brkOn || K.KeyS || K.ArrowDown);
    const hb = !!(D.hb || K.Space || K.ShiftLeft);
    const nit = (D.nit || K.KeyN) && D.n2 > 0;

    const fx = Math.cos(D.a), fy = Math.sin(D.a);
    let vf = D.vx * fx + D.vy * fy;
    let vl = -D.vx * fy + D.vy * fx;
    const sp = Math.hypot(vf, vl);

    // Плавный поворот: машина сама легко встаёт в контролируемый занос без ручника
    const steerRate = hb ? 4.4 : (gas ? 3.75 : 3.15);
    const spdK = sp > 10 ? (0.48 + 0.52 * Math.min(1, sp / 65)) : 0;
    const tgtAv = steer * steerRate * spdK * (vf < -6 ? -1 : 1);
    D.av += (tgtAv - D.av) * Math.min(1, dt * (hb ? 10 : 13));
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

    // АВТО-СКОЛЬЖЕНИЕ: при повороте на скорости корма сама уходит в плавный занос без ручника!
    if (hb && sp > 24) {
      vl += steer * Math.min(220, sp) * 1.65 * dt;
      vl *= Math.exp(-1.05 * dt);
      vf *= Math.exp(-0.32 * dt);
    } else if (Math.abs(steer) > 0.05 && sp > 36) {
      vl += steer * Math.min(195, sp) * (gas ? 1.18 : 0.85) * dt;
      vl *= Math.exp(-1.42 * dt);
      vf *= Math.exp(-0.20 * dt);
    } else {
      // Мягкая стабилизация на прямой
      vl *= Math.exp(-3.1 * dt);
      vf *= Math.exp(-(gas ? 0.24 : 1.15) * dt);
    }

    vf = Math.min(vf, D.maxV * (nit ? 1.32 : 1));
    vl = Math.max(-240, Math.min(240, vl));
    D.vf = vf; D.vl = vl;
    D.vx = nfx * vf - nfy * vl;
    D.vy = nfy * vf + nfx * vl;

    const tgtSteer = Math.max(-0.62, Math.min(0.62, steer * 0.48 - Math.sign(vl) * Math.min(0.36, Math.abs(vl) / 260)));
    D.steerAng += (tgtSteer - D.steerAng) * Math.min(1, dt * 15);
    D.wheelSpin += vf * dt * 0.28;

    D.x += D.vx * dt;
    D.y += D.vy * dt;

    // ФИЗИЧЕСКИЕ БОРТИКИ ВДОЛЬ ВСЕЙ ТРАССЫ (реальный удар, искры и отскок)
    const cl = closestTrackPoint(D.x, D.y);
    const maxOffset = TRACK_HALF_W - 18;
    if (cl.dist > maxOffset) {
      const nx = cl.dx / (cl.dist || 1);
      const ny = cl.dy / (cl.dist || 1);
      D.x = cl.pt.x + nx * maxOffset;
      D.y = cl.pt.y + ny * maxOffset;

      const vn = D.vx * nx + D.vy * ny;
      if (vn > 0) {
        D.vx -= 1.55 * vn * nx;
        D.vy -= 1.55 * vn * ny;
        D.vx *= 0.78; D.vy *= 0.78;
        if (vn > 45) {
          spawnWallSparks(D.x + nx * 14, D.y + ny * 14, 14);
          window.NDAudio?.bumpThump(Math.min(1, vn / 140));
          try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('medium'); } catch {}
          if (D.curChain > 250) {
            ND.say('УДАР В БОРТ! КОМБО СБРОШЕНО', 1.1);
            D.curChain = 0; D.mult = 1.0; D.chainTimer = 0;
          }
        }
      }
    }

    const slipAng = sp > 36 ? Math.atan2(Math.abs(vl), Math.max(20, Math.abs(vf))) * 180 / Math.PI : 0;
    D.angleDeg = Math.round(slipAng);
    const drifting = sp > 42 && slipAng >= 12 && slipAng <= 84;

    const peers = window.NDOnline?.sampleRoomPeers?.() || [];
    D.tandemBonus = peers.some(p => Math.hypot(p.x - D.x, p.y - D.y) < 220);
    const inClip = CLIP_ZONES.some(cz => Math.hypot(cz.x - D.x, cz.y - D.y) < cz.r + 22);

    if (drifting) {
      const rate = (sp * 0.42 + slipAng * 2.6) * (inClip ? 1.85 : 1.0) * (D.tandemBonus ? 2.0 : 1.0);
      D.curChain += rate * dt;
      D.mult = Math.min(5.0, +(D.mult + dt * (D.tandemBonus ? 0.55 : 0.28)).toFixed(2));
      D.chainTimer = 1.9;

      const rx = D.x - nfx * 15, ry = D.y - nfy * 15, sxL = -nfy * 8, syL = nfx * 8;
      D.skids.push({ x1: rx + sxL, y1: ry + syL, x2: rx - sxL, y2: ry - syL });
      if (D.skids.length > 260) D.skids.shift();
      D.smoke.push({ x: rx + (Math.random() > 0.5 ? sxL : -sxL), y: ry + (Math.random() > 0.5 ? syL : -syL), l: 0.72, ml: 0.72, r: 12 + Math.random() * 8 });
      if (D.smoke.length > 80) D.smoke.shift();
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

    D.smoke.forEach(s => { s.l -= dt; s.r += dt * 26; });
    D.smoke = D.smoke.filter(s => s.l > 0);
    D.sparks.forEach(s => { s.l -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92; });
    D.sparks = D.sparks.filter(s => s.l > 0);

    const tgtZ = sp > 240 ? 0.46 : 0.58;
    D.zoom += (tgtZ - D.zoom) * Math.min(1, dt * 3);
    D.camX += (D.x + D.vx * 0.30 - D.camX) * Math.min(1, dt * 6.5);
    D.camY += (D.y + D.vy * 0.30 - D.camY) * Math.min(1, dt * 6.5);

    const curCar = window.NDData?.CARS?.[ND.S.cur] || {};
    window.NDAudio?.updateEngine({
      on: true, type: curCar.eng || 'i6', maxRpm: curCar.rpmMax || 8000,
      rpm: 1400 + Math.min(1, sp / D.maxV) * 5600 + (drifting ? 1100 : 0),
      speed: sp * 0.28, throttle: gas > 0 || nit,
      hasTurbo: curCar.tb || ND.st(ND.S.cur).u[1] > 0,
      slip: drifting ? Math.min(1, slipAng / 48) : 0, wet: 0, nit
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

  function draw(m, w, h) {
    const ND = window.ND; if (!D || !ND) return;
    const z = D.zoom;
    const toScr = (wx, wy) => [w * 0.5 + (wx - D.camX) * z, h * 0.5 + (wy - D.camY) * z];

    // Тёмная бетонная основа порта
    m.fillStyle = '#12161f';
    m.fillRect(0, 0, w, h);

    m.save();
    m.translate(w * 0.5 - D.camX * z, h * 0.5 - D.camY * z);
    m.scale(z, z);

    // Сетка бетонных плит портовой площадки
    m.strokeStyle = 'rgba(255,255,255,.035)';
    m.lineWidth = 3;
    const gx0 = Math.floor((D.camX - w / z) / 240) * 240;
    const gx1 = D.camX + w / z;
    const gy0 = Math.floor((D.camY - h / z) / 240) * 240;
    const gy1 = D.camY + h / z;
    m.beginPath();
    for (let x = gx0; x <= gx1; x += 240) { m.moveTo(x, gy0); m.lineTo(x, gy1); }
    for (let y = gy0; y <= gy1; y += 240) { m.moveTo(gx0, y); m.lineTo(gx1, y); }
    m.stroke();

    // Полотно трассы (внешний бетонный борт + асфальт + следы резины)
    const trace = () => {
      m.beginPath();
      TRACK_PTS.forEach((p, idx) => idx ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y));
      m.closePath();
    };
    m.lineJoin = 'round'; m.lineCap = 'round';
    // Тень бортиков
    trace(); m.strokeStyle = '#080a0f'; m.lineWidth = TRACK_HALF_W * 2 + 54; m.stroke();
    // Физические бетонные отбойники
    trace(); m.strokeStyle = '#4e5668'; m.lineWidth = TRACK_HALF_W * 2 + 34; m.stroke();
    // Асфальт трассы
    trace(); m.strokeStyle = '#242934'; m.lineWidth = TRACK_HALF_W * 2; m.stroke();
    // Накатанная тёмная траектория
    trace(); m.strokeStyle = 'rgba(9,11,16,.48)'; m.lineWidth = TRACK_HALF_W * 1.15; m.stroke();
    // Осевая пунктирная линия
    trace(); m.strokeStyle = 'rgba(232,186,74,.38)'; m.lineWidth = 4; m.setLineDash([36, 44]); m.stroke(); m.setLineDash([]);

    // Красно-белые поребрики на краях бортиков
    for (let i = 0; i < TRACK_PTS.length; i++) {
      const a = TRACK_PTS[i], b = TRACK_PTS[(i + 1) % TRACK_PTS.length];
      m.strokeStyle = (Math.floor(i / 2) & 1) ? '#e8ecf4' : '#b82838';
      m.lineWidth = 14;
      [-1, 1].forEach(side => {
        const off = side * (TRACK_HALF_W + 6);
        m.beginPath();
        m.moveTo(a.x + a.nx * off, a.y + a.ny * off);
        m.lineTo(b.x + b.nx * off, b.y + b.ny * off);
        m.stroke();
      });
    }

    // Клиппинг-зоны
    CLIP_ZONES.forEach(cz => {
      m.strokeStyle = 'rgba(217,154,56,.78)'; m.lineWidth = 5; m.setLineDash([16, 12]);
      m.beginPath(); m.arc(cz.x, cz.y, cz.r, 0, Math.PI * 2); m.stroke();
      m.setLineDash([]);
      m.fillStyle = 'rgba(217,154,56,.10)'; m.beginPath(); m.arc(cz.x, cz.y, cz.r, 0, Math.PI * 2); m.fill();
    });

    // Старт/финишная линия
    for (let r = -7; r <= 7; r++) {
      for (let col = 0; col < 2; col++) {
        m.fillStyle = (r + col) & 1 ? '#111' : '#f2f5fa';
        m.fillRect(-1100 + col * 18, -1920 + r * 28, 18, 28);
      }
    }

    // Следы резины
    m.fillStyle = 'rgba(5,7,11,.55)';
    for (const sk of D.skids) {
      m.fillRect(sk.x1 - 3.5, sk.y1 - 3.5, 7, 7);
      m.fillRect(sk.x2 - 3.5, sk.y2 - 3.5, 7, 7);
    }

    // Дым
    for (const sm of D.smoke) {
      const al = Math.max(0, (sm.l / sm.ml) * 0.45);
      m.fillStyle = `rgba(225,232,245,${al})`;
      m.beginPath(); m.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); m.fill();
    }

    // Искры от удара о бортик
    for (const spk of D.sparks) {
      m.fillStyle = spk.l > 0.3 ? '#ffe066' : '#ff7b29';
      m.fillRect(spk.x - 3, spk.y - 3, 6, 6);
    }

    // 2.5D-объекты окружения (контейнеры, трибуны)
    for (const pr of PROPS) {
      m.fillStyle = 'rgba(4,6,10,.55)'; m.fillRect(pr.x + 18, pr.y + 22, pr.w, pr.h);
      m.fillStyle = pr.col; m.fillRect(pr.x, pr.y, pr.w, pr.h);
      m.strokeStyle = 'rgba(255,255,255,.22)'; m.lineWidth = 4; m.strokeRect(pr.x, pr.y, pr.w, pr.h);
      if (pr.label) {
        m.fillStyle = '#fff'; m.font = '700 28px "JetBrains Mono",monospace'; m.textAlign = 'center'; m.textBaseline = 'middle';
        m.fillText(pr.label, pr.x + pr.w * 0.5, pr.y + pr.h * 0.5);
      }
    }
    m.restore();

    // Машины (друзья в тандеме + игрок)
    const { COL = [], CARS = [] } = window.NDData || {};
    const peers = window.NDOnline?.sampleRoomPeers?.() || [];

    const drawTopCar = (wx, wy, ang, carIdx, colIdx, ext, steer, wSpin, flags, label) => {
      const [sx, sy] = toScr(wx, wy);
      const car = CARS[carIdx] || CARS[0];
      const L = (car.bike ? 3.2 : car.len) * 12.2 * z;
      const Wd = (car.bike ? 12 : 25) * z;
      if (window.NDR?.drawTopCar) {
        window.NDR.drawTopCar(sx, sy, ang, L, Wd, COL[colIdx % COL.length], car.p, ext?.sp || 0, {
          hl: 1, br: flags.brk, ni: flags.nit, steer, wSpin, rimIdx: ext?.rim || 0, isBike: !!car.bike
        });
      }
      if (label) {
        m.fillStyle = 'rgba(10,12,18,.84)'; m.fillRect(sx - 36, sy - 30, 72, 14);
        m.fillStyle = '#fff'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText(label.slice(0, 11), sx, sy - 20);
      }
    };

    for (const p of peers) {
      drawTopCar(p.x, p.y, p.a || 0, p.car || 0, p.col || 1, p.ext, p.steer || 0, ND.RT.T * 6, { brk: p.brk, nit: p.nit }, p.nick);
    }

    const q = ND.st(ND.S.cur);
    drawTopCar(D.x, D.y, D.a, ND.S.cur, q.c, q.ext, D.steerAng, D.wheelSpin, { brk: D.brkOn, nit: D.nit && D.n2 > 0 }, '');

    // HUD Дрифта
    const tot = Math.round(D.score);
    m.fillStyle = 'rgba(10,12,18,.86)'; m.fillRect(10, 52, 174, 56);
    m.strokeStyle = D.tandemBonus ? '#3fb977' : '#364059'; m.lineWidth = 1.4; m.strokeRect(10, 52, 174, 56);
    m.fillStyle = '#8b95a8'; m.font = '700 9px "JetBrains Mono",monospace'; m.textAlign = 'left';
    m.fillText(D.tandemBonus ? 'ТАНДЕМ ×2 · ОЧКИ' : 'ДРИФТ ОЧКИ', 18, 66);
    m.fillStyle = '#fff'; m.font = '700 17px "JetBrains Mono",monospace';
    m.fillText(tot.toLocaleString('en-US'), 18, 86);
    m.fillStyle = '#d99a38'; m.font = '700 10px "JetBrains Mono",monospace';
    m.fillText(`УГОЛ ${D.angleDeg}° · ${Math.round(Math.hypot(D.vx, D.vy) * 0.8)} КМ/Ч`, 18, 102);

    if (D.curChain > 15) {
      m.textAlign = 'center';
      m.fillStyle = D.tandemBonus ? '#3fb977' : '#e8ba4a';
      m.font = '700 22px "JetBrains Mono",monospace';
      m.fillText(`+${Math.round(D.curChain).toLocaleString('en-US')} ×${D.mult.toFixed(1)}`, w * 0.5, 86);
    }

    // Мини-карта дрифт-трассы справа снизу над педалями
    const mmW = 104, mmH = 76, mmX = w - mmW - 10, mmY = 52;
    m.fillStyle = 'rgba(10,12,18,.84)'; m.fillRect(mmX, mmY, mmW, mmH);
    m.strokeStyle = '#364059'; m.lineWidth = 1.2; m.strokeRect(mmX, mmY, mmW, mmH);
    const msx = mmW / WORLD_W, msy = mmH / WORLD_H;
    m.strokeStyle = '#5c667d'; m.lineWidth = 2; m.beginPath();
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
    m.arc(mmX + (D.x + WORLD_W * 0.5) * msx, mmY + (D.y + WORLD_H * 0.5) * msy, 3, 0, Math.PI * 2); m.fill();

    if (ND.RT.toastT > 0) {
      m.textAlign = 'center'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillStyle = '#090b10'; m.fillText(ND.RT.toast, w * 0.5 + 1, h * 0.28 + 1);
      m.fillStyle = '#fff'; m.fillText(ND.RT.toast, w * 0.5, h * 0.28);
    }
  }

  window.NDDrift = { enter, exit, step, draw, setBtn, isActive: () => !!D };
})();
