(() => {
  'use strict';

  // Геометрия трассы на крыше (масштаб 1 ед = 1 px мировых координат, центр 0,0)
  const DECK_W = 1440, DECK_H = 1040;
  const TRACK_HALF_W = 92;

  // Опорные точки замкнутого трека (верхняя дуга -> правый спуск -> нижняя дуга -> средняя петля -> левая шпилька)
  const RAW_WAYPOINTS = [
    [-460, -340], [-220, -395], [60, -355], [320, -310],
    [495, -165], [535, 95], [440, 295], [220, 325],
    [70, 155], [140, -55], [25, -150], [-125, -50],
    [-85, 225], [-210, 385], [-435, 340], [-495, 130],
    [-345, 25], [-420, -145], [-515, -245]
  ];

  // Строим плавный замкнутый сплайн (Catmull-Rom) для ровных дуг и поребриков
  const TRACK_PTS = [];
  function buildSpline() {
    const N = RAW_WAYPOINTS.length;
    const sub = 10;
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
    // Вычисляем нормали и клиппинг-зоны
    for (let i = 0; i < TRACK_PTS.length; i++) {
      const prev = TRACK_PTS[(i - 1 + TRACK_PTS.length) % TRACK_PTS.length];
      const next = TRACK_PTS[(i + 1) % TRACK_PTS.length];
      const dx = next.x - prev.x, dy = next.y - prev.y, l = Math.hypot(dx, dy) || 1;
      TRACK_PTS[i].nx = -dy / l;
      TRACK_PTS[i].ny = dx / l;
    }
  }
  buildSpline();

  // Клиппинг-зоны (бонус ×2 при прохождении в заносе)
  const CLIP_ZONES = [
    { x: -390, y: -365, r: 58 },
    { x: 490,  y: 120,  r: 62 },
    { x: 55,   y: -145, r: 54 },
    { x: -250, y: 375,  r: 60 }
  ];

  // Площадка для кругового дрифта (бубликов) на левой пристройке как на референсе
  const DONUT_PAD = { x: -855, y: 240, r: 105 };

  let D = null;        // состояние дрифт-сессии
  let trackBg = null;  // предрендеренная 2.5D карта крыши для 60 FPS

  function buildTrackCanvas() {
    if (trackBg) return trackBg;
    const W = 2200, H = 1360;
    const ox = W * 0.54, oy = H * 0.5;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');

    // Окружение вокруг парковки (асфальт улицы + зелёные зоны)
    x.fillStyle = '#171c24';
    x.fillRect(0, 0, W, H);
    // Диагональная дорога справа снизу
    x.save();
    x.translate(ox + 680, oy + 420); x.rotate(-0.98);
    x.fillStyle = '#242934'; x.fillRect(-520, -56, 1040, 112);
    x.strokeStyle = 'rgba(235,238,245,.55)'; x.lineWidth = 3; x.setLineDash([24, 24]);
    x.beginPath(); x.moveTo(-520, 0); x.lineTo(520, 0); x.stroke(); x.setLineDash([]);
    x.restore();

    // Левая крыша-пристройка с парковкой и кольцом для бубликов
    const lpX = ox - 1030, lpY = oy - 360, lpW = 310, lpH = 820;
    x.fillStyle = '#0d1016'; x.fillRect(lpX + 12, lpY + 16, lpW, lpH);
    x.fillStyle = '#3b414d'; x.fillRect(lpX, lpY, lpW, lpH);
    x.strokeStyle = '#5c6475'; x.lineWidth = 5; x.strokeRect(lpX, lpY, lpW, lpH);
    // Парковочная разметка слева
    x.strokeStyle = 'rgba(230,234,242,.35)'; x.lineWidth = 2;
    for (let y = lpY + 260; y < lpY + 760; y += 34) {
      x.beginPath(); x.moveTo(lpX + 12, y); x.lineTo(lpX + 68, y); x.stroke();
      x.beginPath(); x.moveTo(lpX + lpW - 68, y); x.lineTo(lpX + lpW - 12, y); x.stroke();
    }
    // Кольцо для бубликов с красно-белым поребриком
    const dx0 = ox + DONUT_PAD.x, dy0 = oy + DONUT_PAD.y;
    for (let k = 0; k < 24; k++) {
      const a1 = (k / 24) * Math.PI * 2, a2 = ((k + 1) / 24) * Math.PI * 2;
      x.strokeStyle = k & 1 ? '#e8ecf4' : '#b82838'; x.lineWidth = 9;
      x.beginPath(); x.arc(dx0, dy0, 74, a1, a2); x.stroke();
    }

    // Спиральный въезд справа
    const spX = ox + 810, spY = oy - 220;
    x.fillStyle = '#141820'; x.beginPath(); x.arc(spX, spY, 128, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#2d3340'; x.beginPath(); x.arc(spX, spY, 118, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#181d27'; x.beginPath(); x.arc(spX, spY, 44, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#e8ecf4'; x.lineWidth = 3; x.setLineDash([12, 10]);
    x.beginPath(); x.arc(spX, spY, 82, 0.2, Math.PI * 1.75); x.stroke(); x.setLineDash([]);

    // Главная 2.5D крыша-площадка (бетон + тёмный парапет по периметру)
    const dkX = ox - DECK_W * 0.5, dkY = oy - DECK_H * 0.5;
    x.fillStyle = '#090b10'; x.fillRect(dkX + 18, dkY + 22, DECK_W, DECK_H);
    x.fillStyle = '#5a606c'; x.fillRect(dkX, dkY, DECK_W, DECK_H);
    // Текстура бетона
    x.fillStyle = 'rgba(0,0,0,.05)';
    for (let i = 0; i < 900; i++) {
      const rx = dkX + ((Math.sin(i * 12.989) * 43758.5) % 1 + 1) % 1 * DECK_W;
      const ry = dkY + ((Math.sin(i * 78.233) * 19341.2) % 1 + 1) % 1 * DECK_H;
      x.fillRect(rx, ry, 3, 2);
    }

    // Мост-въезд с левой крыши на главную площадку
    x.fillStyle = '#272c36';
    x.fillRect(dkX - 65, oy + 20, 290, 120);
    x.strokeStyle = '#d99a38'; x.lineWidth = 3;
    x.strokeRect(dkX - 60, oy + 24, 48, 112);

    // Штрихованные островки безопасности внутри петель
    x.save();
    x.strokeStyle = 'rgba(235,238,245,.32)'; x.lineWidth = 3;
    const drawHatch = (cx, cy, rw, rh) => {
      x.save(); x.beginPath(); x.ellipse(ox + cx, oy + cy, rw, rh, 0.3, 0, Math.PI * 2); x.clip();
      x.fillStyle = '#2d323e'; x.fillRect(ox + cx - rw, oy + cy - rh, rw * 2, rh * 2);
      for (let d = -rw * 2; d < rw * 2; d += 14) {
        x.beginPath(); x.moveTo(ox + cx + d, oy + cy - rh); x.lineTo(ox + cx + d + 60, oy + cy + rh); x.stroke();
      }
      x.restore();
    };
    drawHatch(-65, 95, 76, 118);
    drawHatch(225, 110, 95, 130);
    x.restore();

    // Чёрный асфальт самой трассы
    const tracePath = () => {
      x.beginPath();
      TRACK_PTS.forEach((p, idx) => idx ? x.lineTo(ox + p.x, oy + p.y) : x.moveTo(ox + p.x, oy + p.y));
      x.closePath();
    };
    x.lineJoin = 'round'; x.lineCap = 'round';
    // Внешняя подложка поребрика
    tracePath(); x.strokeStyle = '#181c24'; x.lineWidth = TRACK_HALF_W * 2 + 24; x.stroke();
    // Полотно трассы
    tracePath(); x.strokeStyle = '#262b35'; x.lineWidth = TRACK_HALF_W * 2; x.stroke();
    // Тёмные следы резины на апексах
    tracePath(); x.strokeStyle = 'rgba(8,10,15,.48)'; x.lineWidth = TRACK_HALF_W * 1.1; x.stroke();
    // Белые боковые линии
    tracePath(); x.strokeStyle = 'rgba(238,242,250,.5)'; x.lineWidth = 3; x.setLineDash([18, 22]); x.stroke(); x.setLineDash([]);

    // Красно-белые гоночные поребрики по обеим сторонам трека
    for (let i = 0; i < TRACK_PTS.length; i++) {
      const a = TRACK_PTS[i], b = TRACK_PTS[(i + 1) % TRACK_PTS.length];
      const col = (Math.floor(i / 2) & 1) ? '#e8ecf4' : '#b82838';
      x.strokeStyle = col; x.lineWidth = 10;
      [-1, 1].forEach(side => {
        const off = side * (TRACK_HALF_W + 4);
        x.beginPath();
        x.moveTo(ox + a.x + a.nx * off, oy + a.y + a.ny * off);
        x.lineTo(ox + b.x + b.nx * off, oy + b.y + b.ny * off);
        x.stroke();
      });
    }

    // Клиппинг-зоны (разметка жёлтыми дугами)
    CLIP_ZONES.forEach(cz => {
      x.strokeStyle = 'rgba(217,154,56,.75)'; x.lineWidth = 3; x.setLineDash([10, 8]);
      x.beginPath(); x.arc(ox + cz.x, oy + cz.y, cz.r, 0, Math.PI * 2); x.stroke();
      x.setLineDash([]);
    });

    // Бетонные отбойники и парапет крыши (2.5D-объём)
    x.strokeStyle = '#252b38'; x.lineWidth = 14; x.strokeRect(dkX, dkY, DECK_W, DECK_H);
    x.strokeStyle = '#798396'; x.lineWidth = 3; x.strokeRect(dkX + 6, dkY + 6, DECK_W - 12, DECK_H - 12);

    // Старт/финишная шашка на верхней прямой
    const sfX = ox - 220, sfY = oy - 395;
    for (let r = -5; r <= 5; r++) {
      for (let col = 0; col < 2; col++) {
        x.fillStyle = (r + col) & 1 ? '#111' : '#f2f5fa';
        x.fillRect(sfX + col * 10, sfY + r * 14, 10, 14);
      }
    }

    trackBg = { canvas: c, ox, oy };
    return trackBg;
  }

  function enter(opts = {}) {
    const ND = window.ND; if (!ND || !ND.S.o[ND.S.cur]) return;
    const s = ND.stats(ND.S.cur);
    const maxV = Math.min(310, 175 + (s.hp / s.w) * 165);

    D = {
      x: -240, y: -395, a: 0, vx: 0, vy: 0, vf: 0, vl: 0, av: 0,
      steerAng: 0, wheelSpin: 0,
      maxV, acc: maxV * 1.38, sus: s.sus, brk: s.brk, n2: s.n2o ? 1 : 0,
      lt: false, rt: false, gas: false, brkOn: false, hb: false, nit: false,
      score: 0, curChain: 0, mult: 1.0, chainTimer: 0, bestChain: 0,
      angleDeg: 0, tandemBonus: false,
      timeLeft: opts.timed ? 90 : 0,
      skids: [], smoke: [],
      camX: -240, camY: -395, zoom: 0.72
    };

    ND.RT.mode = 'drift';
    ND.RT.garOpen = false;
    document.body.classList.add('drift');
    document.body.classList.remove('mapmode', 'sheet-open', 'gar-open', 'inrace', 'city', 'poi-open');
    window.NDMap?.setActive(false);
    window.NDAudio?.init();
    window.NDOnline?.pushPresence(0, 'drift');
    ND.say(window.NDOnline?.state?.room ? 'ТАНДЕМ-ДРИФТ С ДРУЗЬЯМИ!' : 'ДРИФТ-АРЕНА НА КРЫШЕ!', 2.0);
    ND.ui();
  }

  function exit(payCash = true) {
    const ND = window.ND; if (!ND) return;
    if (D && payCash) {
      D.score += Math.round(D.curChain * D.mult);
      const reward = Math.round(D.score * 0.14 * (ND.clanCashMult?.() || 1));
      if (reward > 0) {
        ND.S.cash += reward;
        ND.S.xp += Math.min(220, Math.round(D.score / 250));
        ND.S.rep += Math.min(25, Math.floor(D.score / 3000));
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

    // Плавная, цепкая дрифт-физика для телефона (машина легко встаёт в угол и держит дугу)
    const steerRate = hb ? 4.3 : (gas ? 3.55 : 2.95);
    const spdK = sp > 10 ? (0.45 + 0.55 * Math.min(1, sp / 60)) : 0;
    const tgtAv = steer * steerRate * spdK * (vf < -6 ? -1 : 1);
    D.av += (tgtAv - D.av) * Math.min(1, dt * (hb ? 10.5 : 14));
    D.a += D.av * dt;

    const nfx = Math.cos(D.a), nfy = Math.sin(D.a);
    // Пересчитываем вектор скорости в новой оси кузова -> естественный занос!
    vf = D.vx * nfx + D.vy * nfy;
    vl = -D.vx * nfy + D.vy * nfx;

    if (nit) D.n2 = Math.max(0, D.n2 - dt * 0.28);
    if (gas) vf += D.acc * (nit ? 1.55 : (hb ? 0.92 : 1.0)) * dt;
    if (brk) {
      if (vf > 12) vf -= Math.min(vf, D.acc * 2.1 * D.brk * dt);
      else vf = Math.max(-70, vf - D.acc * 0.7 * dt);
    }

    // Боковое скольжение: на ручнике или полном газу в повороте корму несёт шире
    if (hb && sp > 24) {
      vl += steer * Math.min(175, sp) * 1.45 * dt;
      vl *= Math.exp(-1.15 * dt);
      vf *= Math.exp(-0.35 * dt);
    } else if (gas && Math.abs(steer) > 0.1 && sp > 42) {
      vl += steer * Math.min(130, sp) * 0.72 * dt;
      vl *= Math.exp(-1.85 * dt);
      vf *= Math.exp(-0.22 * dt);
    } else {
      vl *= Math.exp(-5.4 * dt);
      vf *= Math.exp(-(gas ? 0.28 : 1.25) * dt);
    }

    vf = Math.min(vf, D.maxV * (nit ? 1.32 : 1));
    vl = Math.max(-190, Math.min(190, vl));
    D.vf = vf; D.vl = vl;
    D.vx = nfx * vf - nfy * vl;
    D.vy = nfy * vf + nfx * vl;

    // Контр-руление передних колёс визуально
    const tgtSteer = Math.max(-0.6, Math.min(0.6, steer * 0.48 - Math.sign(vl) * Math.min(0.32, Math.abs(vl) / 280)));
    D.steerAng += (tgtSteer - D.steerAng) * Math.min(1, dt * 15);
    D.wheelSpin += vf * dt * 0.28;

    let nx = D.x + D.vx * dt;
    let ny = D.y + D.vy * dt;

    // Границы крыши (с учётом левой площадки бубликов)
    const inLeftWing = nx < -DECK_W * 0.5 && ny > -340 && ny < 460;
    const minX = inLeftWing ? -1010 : -DECK_W * 0.5 + 22;
    const maxX = DECK_W * 0.5 - 22;
    const minY = -DECK_H * 0.5 + 22;
    const maxY = DECK_H * 0.5 - 22;

    let hitWall = false;
    if (nx < minX && !(ny > 20 && ny < 140)) { nx = minX; D.vx *= -0.35; hitWall = true; }
    if (nx > maxX) { nx = maxX; D.vx *= -0.35; hitWall = true; }
    if (ny < minY) { ny = minY; D.vy *= -0.35; hitWall = true; }
    if (ny > maxY) { ny = maxY; D.vy *= -0.35; hitWall = true; }

    D.x = nx; D.y = ny;

    if (hitWall && sp > 75) {
      window.NDAudio?.bumpThump(0.75);
      if (D.curChain > 200) {
        ND.say('УДАР В СТЕНУ! КОМБО СБРОШЕНО', 1.1);
        D.curChain = 0; D.mult = 1.0; D.chainTimer = 0;
      }
    }

    // Угол заноса и очки дрифта
    const slipAng = sp > 36 ? Math.atan2(Math.abs(vl), Math.max(20, Math.abs(vf))) * 180 / Math.PI : 0;
    D.angleDeg = Math.round(slipAng);
    const drifting = sp > 42 && slipAng >= 13 && slipAng <= 82;

    // Тандем-бонус если рядом едет друг в заносе
    const peers = window.NDOnline?.sampleRoomPeers?.() || [];
    D.tandemBonus = peers.some(p => Math.hypot(p.x - D.x, p.y - D.y) < 165);
    const inClip = CLIP_ZONES.some(cz => Math.hypot(cz.x - D.x, cz.y - D.y) < cz.r + 16);

    if (drifting) {
      const rate = (sp * 0.42 + slipAng * 2.4) * (inClip ? 1.8 : 1.0) * (D.tandemBonus ? 2.0 : 1.0);
      D.curChain += rate * dt;
      D.mult = Math.min(5.0, +(D.mult + dt * (D.tandemBonus ? 0.55 : 0.28)).toFixed(2));
      D.chainTimer = 1.85;

      const rx = D.x - nfx * 13, ry = D.y - nfy * 13, sxL = -nfy * 7, syL = nfx * 7;
      D.skids.push({ x1: rx + sxL, y1: ry + syL, x2: rx - sxL, y2: ry - syL });
      if (D.skids.length > 220) D.skids.shift();
      D.smoke.push({ x: rx + (Math.random() > 0.5 ? sxL : -sxL), y: ry + (Math.random() > 0.5 ? syL : -syL), l: 0.72, ml: 0.72, r: 10 + Math.random() * 6 });
      if (D.smoke.length > 75) D.smoke.shift();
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

    D.smoke.forEach(s => { s.l -= dt; s.r += dt * 22; });
    D.smoke = D.smoke.filter(s => s.l > 0);

    // Плавная камера с упреждением
    const tgtZ = sp > 180 ? 0.62 : 0.74;
    D.zoom += (tgtZ - D.zoom) * Math.min(1, dt * 3);
    D.camX += (D.x + D.vx * 0.28 - D.camX) * Math.min(1, dt * 6.5);
    D.camY += (D.y + D.vy * 0.28 - D.camY) * Math.min(1, dt * 6.5);

    const curCar = window.NDData?.CARS?.[ND.S.cur] || {};
    window.NDAudio?.updateEngine({
      on: true, type: curCar.eng || 'i6', maxRpm: curCar.rpmMax || 8000,
      rpm: 1400 + Math.min(1, sp / D.maxV) * 5600 + (drifting ? 1100 : 0),
      speed: sp * 0.28, throttle: gas > 0 || nit,
      hasTurbo: curCar.tb || ND.st(ND.S.cur).u[1] > 0,
      slip: drifting ? Math.min(1, slipAng / 48) : 0, wet: 0, nit
    });

    // Отправка состояния в кооп-комнату (20 Гц)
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
    const bg = buildTrackCanvas();
    const z = D.zoom;
    const toScr = (wx, wy) => [w * 0.5 + (wx - D.camX) * z, h * 0.5 + (wy - D.camY) * z];

    m.fillStyle = '#11151d';
    m.fillRect(0, 0, w, h);

    m.save();
    m.translate(w * 0.5 - D.camX * z, h * 0.5 - D.camY * z);
    m.scale(z, z);
    m.drawImage(bg.canvas, -bg.ox, -bg.oy);

    // Следы резины
    m.fillStyle = 'rgba(6,8,12,.52)';
    for (const sk of D.skids) {
      m.fillRect(sk.x1 - 2.5, sk.y1 - 2.5, 5, 5);
      m.fillRect(sk.x2 - 2.5, sk.y2 - 2.5, 5, 5);
    }

    // Дым
    for (const sm of D.smoke) {
      const al = Math.max(0, (sm.l / sm.ml) * 0.45);
      m.fillStyle = `rgba(225,232,245,${al})`;
      m.beginPath(); m.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); m.fill();
    }
    m.restore();

    // Рисуем друзей (тандем) и свою машину
    const { COL = [], CARS = [] } = window.NDData || {};
    const peers = window.NDOnline?.sampleRoomPeers?.() || [];

    const drawTopCar = (wx, wy, ang, carIdx, colIdx, ext, steer, wSpin, flags, label) => {
      const [sx, sy] = toScr(wx, wy);
      const car = CARS[carIdx] || CARS[0];
      const L = (car.bike ? 3.2 : car.len) * 10.6 * z;
      const Wd = (car.bike ? 11 : 22) * z;
      if (window.NDR?.drawTopCar) {
        window.NDR.drawTopCar(sx, sy, ang, L, Wd, COL[colIdx % COL.length], car.p, ext?.sp || 0, {
          hl: 1, br: flags.brk, ni: flags.nit, steer, wSpin, rimIdx: ext?.rim || 0, isBike: !!car.bike
        });
      } else {
        m.save(); m.translate(sx, sy); m.rotate(ang);
        m.fillStyle = ND.hsl(COL[colIdx % COL.length], 0);
        m.fillRect(-L * 0.5, -Wd * 0.5, L, Wd);
        m.restore();
      }
      if (label) {
        m.fillStyle = 'rgba(10,12,18,.82)';
        m.fillRect(sx - 34, sy - 28, 68, 14);
        m.fillStyle = '#fff'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText(label.slice(0, 11), sx, sy - 18);
      }
    };

    for (const p of peers) {
      drawTopCar(p.x, p.y, p.a || 0, p.car || 0, p.col || 1, p.ext, p.steer || 0, ND.RT.T * 6, { brk: p.brk, nit: p.nit }, p.nick);
    }

    const q = ND.st(ND.S.cur);
    drawTopCar(D.x, D.y, D.a, ND.S.cur, q.c, q.ext, D.steerAng, D.wheelSpin, { brk: D.brkOn, nit: D.nit && D.n2 > 0 }, '');

    // HUD Дрифта сверху
    const tot = Math.round(D.score);
    m.fillStyle = 'rgba(10,12,18,.86)';
    m.fillRect(10, 52, 168, 56);
    m.strokeStyle = D.tandemBonus ? '#3fb977' : '#364059'; m.lineWidth = 1.4;
    m.strokeRect(10, 52, 168, 56);
    m.fillStyle = '#8b95a8'; m.font = '700 9px "JetBrains Mono",monospace'; m.textAlign = 'left';
    m.fillText(D.tandemBonus ? 'ТАНДЕМ ×2 · ОЧКИ' : 'ДРИФТ ОЧКИ', 18, 66);
    m.fillStyle = '#fff'; m.font = '700 17px "JetBrains Mono",monospace';
    m.fillText(tot.toLocaleString('en-US'), 18, 86);
    m.fillStyle = '#d99a38'; m.font = '700 10px "JetBrains Mono",monospace';
    m.fillText(`УГОЛ ${D.angleDeg}° · ${Math.round(Math.hypot(D.vx, D.vy) * 0.9)} КМ/Ч`, 18, 102);

    // Активное комбо по центру сверху
    if (D.curChain > 15) {
      m.textAlign = 'center';
      m.fillStyle = D.tandemBonus ? '#3fb977' : '#e8ba4a';
      m.font = '700 22px "JetBrains Mono",monospace';
      m.fillText(`+${Math.round(D.curChain).toLocaleString('en-US')} ×${D.mult.toFixed(1)}`, w * 0.5, 86);
    }

    // Таблица очков друзей справа сверху (если в кооп-комнате)
    const rm = window.NDOnline?.state?.room;
    if (rm && rm.kind === 'drift') {
      const list = [...(rm.members || [])].sort((a, b) => (b.score || 0) - (a.score || 0));
      m.fillStyle = 'rgba(10,12,18,.86)';
      m.fillRect(w - 148, 52, 138, 22 + list.length * 16);
      m.fillStyle = '#d99a38'; m.font = '700 9px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(`КОМНАТА ${rm.code}${rm.active ? ' · ' + rm.timeLeft + 'с' : ''}`, w - 142, 66);
      list.forEach((mem, k) => {
        m.fillStyle = mem.id === window.NDOnline.state.myId ? '#6ee0a0' : '#dce2ed';
        m.fillText(`${k + 1}. ${String(mem.nick).slice(0, 8)} ${mem.score || 0}`, w - 142, 82 + k * 16);
      });
    }

    if (ND.RT.toastT > 0) {
      m.textAlign = 'center'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillStyle = '#090b10'; m.fillText(ND.RT.toast, w * 0.5 + 1, h * 0.28 + 1);
      m.fillStyle = '#fff'; m.fillText(ND.RT.toast, w * 0.5, h * 0.28);
    }
  }

  window.NDDrift = { enter, exit, step, draw, setBtn, isActive: () => !!D };
})();
