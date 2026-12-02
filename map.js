(() => {
  'use strict';

  const W = 900, H = 640;
  const K = W / 1800, KY = H / 1240;

  let canvas = null, ctx = null, baseCanvas = null;
  let hooks = {};
  let active = true, rafId = 0, lastT = performance.now(), animT = 0, forceDraw = true;

  const cam = { x: W * 0.49, y: H * 0.49, z: 1.05 };
  const tgt = { x: W * 0.49, y: H * 0.49, z: 1.05 };
  const vel = { x: 0, y: 0 };

  let pois = [], selectedId = null, activeFilter = 'all';
  const pointers = new Map();
  let dragMoved = 0, prevPinchDist = 0, prevPinchMid = null;
  const traffic = [], landmarks = [];

  function hs(n) { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); }
  function rrect(c, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath(); c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr); c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr); c.arcTo(x, y, x + w, y, rr); c.closePath();
  }

  function sampleSpline(pts, segs = 8) {
    if (!pts || pts.length < 2) return [];
    const scaled = pts.map(([px, py]) => [px * K, py * KY]);
    const out = [];
    for (let i = 0; i < scaled.length - 1; i++) {
      const p0 = scaled[Math.max(0, i - 1)], p1 = scaled[i];
      const p2 = scaled[i + 1], p3 = scaled[Math.min(scaled.length - 1, i + 2)];
      for (let s = 0; s < segs; s++) {
        const t = s / segs, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        out.push([x, y]);
      }
    }
    out.push(scaled[scaled.length - 1]);
    return out;
  }

  // Извилистые дороги, повороты, серпантины и развязки
  const ROADS_RAW = [
    { type: 'hwy', pts: [[180, 965], [305, 925], [445, 985], [620, 1065], [765, 1025], [882, 1055], [1035, 1030], [1185, 955], [1345, 900], [1470, 775], [1515, 625], [1455, 480], [1500, 355], [1440, 275]] },
    { type: 'hwy', pts: [[215, 195], [375, 135], [545, 210], [705, 148], [864, 198], [1040, 152], [1220, 222], [1345, 192], [1440, 275]] },
    { type: 'hwy', pts: [[864, 198], [820, 315], [918, 425], [882, 608], [830, 745], [925, 890], [882, 1055]] },
    { type: 'main', pts: [[585, 420], [720, 340], [895, 365], [1085, 395], [1195, 520], [1165, 675], [1045, 825], [835, 800], [665, 835], [560, 685], [610, 540], [585, 420]] },
    { type: 'main', pts: [[414, 422], [535, 495], [685, 465], [785, 560], [882, 608], [1025, 575], [1185, 635], [1340, 585], [1494, 620]] },
    { type: 'serp', pts: [[215, 195], [125, 235], [295, 265], [145, 310], [325, 340], [195, 385], [335, 405], [414, 422]] },
    { type: 'main', pts: [[414, 422], [310, 515], [385, 625], [255, 725], [345, 825], [285, 905], [360, 945]] },
    { type: 'main', pts: [[882, 608], [995, 695], [1085, 680], [1195, 790], [1265, 870], [1332, 910]] },
    { type: 'main', pts: [[882, 608], [1015, 490], [1135, 475], [1225, 365], [1345, 340], [1440, 275]] },
    { type: 'alley', pts: [[414, 422], [510, 310], [645, 325], [745, 235], [864, 198]] },
    { type: 'alley', pts: [[360, 945], [495, 865], [605, 895], [725, 755], [882, 608]] },
    { type: 'alley', pts: [[620, 1065], [690, 960], [790, 925], [830, 745]] },
    { type: 'alley', pts: [[1332, 910], [1395, 775], [1460, 715], [1494, 620]] },
    { type: 'alley', pts: [[864, 198], [985, 285], [1075, 270], [1145, 415]] }
  ];
  const ROADS = ROADS_RAW.map(r => ({ ...r, curve: sampleSpline(r.pts, r.type === 'serp' ? 9 : 7) }));

  const ROUNDABOUTS = [
    { x: 882 * K, y: 608 * KY, r: 21 },
    { x: 414 * K, y: 422 * KY, r: 14 },
    { x: 1185 * K, y: 635 * KY, r: 13 },
    { x: 864 * K, y: 198 * KY, r: 13 },
    { x: 360 * K, y: 945 * KY, r: 12 }
  ];

  function initTraffic() {
    traffic.length = 0;
    for (let i = 0; i < 28; i++) {
      const roadIdx = i % ROADS.length, road = ROADS[roadIdx];
      traffic.push({
        roadIdx,
        t: Math.random() * Math.max(1, road.curve.length - 1),
        dir: i % 2 === 0 ? 1 : -1,
        spd: (road.type === 'hwy' ? 1.8 : 1.2) * (0.75 + Math.random() * 0.5)
      });
    }
  }

  function draw25DBuilding(c, x, y, w, h, wallCol, roofCol, dx, dy, seed, withWin) {
    const rx = x + dx, ry = y + dy;
    c.fillStyle = 'rgba(4,6,12,0.44)';
    c.fillRect(x + 2, y + 3, w + 3, h + 3);

    const drawWall = (x1, y1, x2, y2, x3, y3, x4, y4, shade) => {
      c.fillStyle = shade;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill();
      if (!withWin) return;
      c.fillStyle = '#ffe2a6';
      for (let r = 0; r < 2; r++) {
        const vr = r === 0 ? 0.35 : 0.7;
        for (let cl = 0; cl < 3; cl++) {
          if (hs(seed * 13 + r * 7 + cl * 5) < 0.45) continue;
          const vc = (cl + 0.5) / 3;
          const wx = (x1 + (x2 - x1) * vc) * (1 - vr) + (x4 + (x3 - x4) * vc) * vr;
          const wy = (y1 + (y2 - y1) * vc) * (1 - vr) + (y4 + (y3 - y4) * vc) * vr;
          c.fillRect(wx - 1, wy - 1, 2, 1.8);
        }
      }
    };

    if (dy < 0) drawWall(x, y + h, x + w, y + h, rx + w, ry + h, rx, ry + h, wallCol[0]);
    if (dy > 0) drawWall(x, y, x + w, y, rx + w, ry, rx, ry, wallCol[1]);
    if (dx < 0) drawWall(x + w, y, x + w, y + h, rx + w, ry + h, rx + w, ry, wallCol[1]);
    if (dx > 0) drawWall(x, y, x, y + h, rx, ry + h, rx, ry, wallCol[0]);

    c.fillStyle = roofCol; c.fillRect(rx, ry, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 0.8; c.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1);
  }

  function buildBaseMap() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { alpha: false });
    const DIST = window.NDData?.DIST || [];

    // 1. Ночной океан (без clip — не грузит GPU-стенсил!)
    x.fillStyle = '#070b14'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(84,134,186,0.10)'; x.lineWidth = 1.2;
    for (let r = 1; r <= 3; r++) {
      x.beginPath();
      x.moveTo(0, H - 72 + r * 16);
      x.quadraticCurveTo(W * 0.45, H - 25 + r * 14, W - 20, H * 0.25 + r * 12);
      x.stroke();
    }

    // 2. Полуостров суши
    x.beginPath();
    x.moveTo(0, 0); x.lineTo(W - 80, 0);
    x.bezierCurveTo(W - 42, 72, W - 62, 170, W - 90, 242);
    x.bezierCurveTo(W - 55, 320, W - 82, 405, W - 148, 478);
    x.bezierCurveTo(W * 0.73, H * 0.92, W * 0.60, H * 0.96, W * 0.48, H * 0.95);
    x.bezierCurveTo(W * 0.35, H * 0.94, W * 0.28, H * 0.89, W * 0.20, H * 0.90);
    x.bezierCurveTo(W * 0.11, H * 0.91, W * 0.05, H * 0.83, 25, H * 0.72);
    x.bezierCurveTo(8, H * 0.62, 18, H * 0.46, 0, H * 0.38);
    x.closePath();
    x.fillStyle = '#141925'; x.fill();
    x.strokeStyle = 'rgba(104,162,216,0.34)'; x.lineWidth = 2.5; x.stroke();

    // Рельеф гор на северо-западе
    x.strokeStyle = 'rgba(63,185,119,0.16)'; x.lineWidth = 1;
    for (let k = 1; k <= 5; k++) { x.beginPath(); x.ellipse(108, 98, 28 * k, 18 * k, -0.35, 0, Math.PI * 2); x.stroke(); }

    // Мягкая подсветка 9 районов (простые полупрозрачные круги вместо тяжёлых градиентов)
    DIST.forEach(d => {
      const dx = d.mapX * W, dy = d.mapY * H, rad = d.id === 'center' ? 115 : 88;
      x.fillStyle = d.col + '18'; x.beginPath(); x.arc(dx, dy, rad, 0, Math.PI * 2); x.fill();
      x.fillStyle = d.col + '1e'; x.beginPath(); x.arc(dx, dy, rad * 0.55, 0, Math.PI * 2); x.fill();
    });

    // Спецобъекты: Дрифт-кольцо, ВПП, Портовые пирсы, Арена
    x.save(); x.translate(414 * K, 422 * KY); x.rotate(-0.2);
    x.strokeStyle = 'rgba(155,114,242,0.48)'; x.lineWidth = 8;
    x.beginPath(); x.ellipse(-18, -13, 35, 19, 0, 0, Math.PI * 2); x.stroke();
    x.restore();

    x.save(); x.translate(1465 * K, 275 * KY); x.rotate(-0.32);
    x.fillStyle = '#1f2636'; x.fillRect(-74, -12, 148, 24);
    x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 1.2; x.lineCap = 'butt'; x.setLineDash([7, 6]);
    x.beginPath(); x.moveTo(-64, 0); x.lineTo(64, 0); x.stroke(); x.setLineDash([]);
    x.restore();

    for (let k = 0; k < 4; k++) {
      const px = (230 + k * 48) * K, py = (965 + (k % 2) * 14) * KY;
      x.fillStyle = '#1c2536'; x.fillRect(px, py, 14, 34);
      x.fillStyle = k % 2 ? '#783038' : '#2a4f75'; x.fillRect(px + 2, py + 5, 10, 7);
    }

    x.save(); x.translate(882 * K, 1055 * KY);
    x.fillStyle = '#261a24'; rrect(x, -54, -14, 108, 28, 5); x.fill();
    x.strokeStyle = 'rgba(184,40,56,0.65)'; x.lineWidth = 1.4; x.stroke();
    x.restore();

    // Извилистые дороги (безопасная отрисовка: round только на сплошных, butt на пунктире!)
    const strokeCurve = curve => {
      if (curve.length < 2) return;
      x.beginPath(); curve.forEach(([px, py], idx) => (idx === 0 ? x.moveTo(px, py) : x.lineTo(px, py))); x.stroke();
    };
    x.lineCap = 'round'; x.lineJoin = 'round';
    ROADS.forEach(r => { x.strokeStyle = '#080b12'; x.lineWidth = r.type === 'hwy' ? 12 : (r.type === 'main' ? 8.5 : (r.type === 'serp' ? 7.5 : 5)); strokeCurve(r.curve); });
    ROADS.forEach(r => { x.strokeStyle = r.type === 'hwy' ? '#2e364a' : (r.type === 'main' ? '#252d3e' : (r.type === 'serp' ? '#2b343e' : '#1d2330')); x.lineWidth = r.type === 'hwy' ? 9 : (r.type === 'main' ? 6 : (r.type === 'serp' ? 5.2 : 3.4)); strokeCurve(r.curve); });

    // Пунктирная разметка СТРОГО с lineCap = 'butt' (не вешает Skia!)
    x.lineCap = 'butt';
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      x.strokeStyle = r.type === 'hwy' ? 'rgba(232,186,74,0.55)' : 'rgba(220,228,244,0.28)';
      x.lineWidth = r.type === 'hwy' ? 1.2 : 0.9; x.setLineDash([6, 6]); strokeCurve(r.curve);
    });
    x.setLineDash([]);

    // Лёгкие тёплые огни фонарей вдоль поворотов (без createRadialGradient)
    x.fillStyle = 'rgba(255,212,132,0.13)';
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      for (let i = 4; i < r.curve.length - 4; i += 8) {
        const [lx, ly] = r.curve[i];
        x.beginPath(); x.arc(lx, ly, 7, 0, Math.PI * 2); x.fill();
      }
    });

    ROUNDABOUTS.forEach(rb => {
      x.fillStyle = '#090c14'; x.beginPath(); x.arc(rb.x, rb.y, rb.r + 2.5, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#2e364a'; x.beginPath(); x.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#141926'; x.beginPath(); x.arc(rb.x, rb.y, rb.r - 7, 0, Math.PI * 2); x.fill();
    });

    // Статические 2.5D-кварталы
    const wallBrick = ['#6e3b34', '#4d2824'], wallSlate = ['#384357', '#262e3d'];
    const wallWarm = ['#6b4c3a', '#4a3427'], wallGlass = ['#2e4766', '#1e3047'];
    const placeCluster = (cx, cy, count, minR, maxR, palList, seed) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + hs(i * 4.7 + seed) * 0.45;
        const r = minR + hs(i * 9.3 + seed) * (maxR - minR);
        const bx = cx * K + Math.cos(a) * r * K, by = cy * KY + Math.sin(a) * r * KY * 0.82;
        const bw = 10 + Math.floor(hs(i * 5.1 + seed) * 13), bh = 9 + Math.floor(hs(i * 8.3 + seed) * 11);
        const wPal = palList[i % palList.length];
        draw25DBuilding(x, bx - bw * 0.5, by - bh * 0.5, bw, bh, wPal, wPal === wallBrick ? '#33282b' : '#252c3b', -2.8, -4.5, i + seed * 31, true);
      }
    };
    placeCluster(882, 560, 16, 75, 210, [wallSlate, wallBrick, wallGlass], 1);
    placeCluster(864, 198, 10, 56, 145, [wallWarm, wallSlate], 7);
    placeCluster(1332, 900, 10, 56, 135, [wallBrick, wallSlate], 13);
    placeCluster(1485, 620, 9, 56, 125, [wallGlass, wallWarm], 19);
    placeCluster(360, 935, 8, 56, 125, [wallBrick, wallWarm], 25);

    landmarks.length = 0;
    [
      { x: 862, y: 588, w: 38, h: 38, hMul: 0.12, wall: wallGlass, roof: '#273147', beacon: true },
      { x: 755, y: 472, w: 40, h: 32, hMul: 0.09, wall: wallSlate, roof: '#222938' },
      { x: 965, y: 470, w: 36, h: 40, hMul: 0.10, wall: wallBrick, roof: '#362629' },
      { x: 680, y: 745, w: 48, h: 32, hMul: 0.09, wall: wallBrick, roof: '#3d2828' },
      { x: 1410, y: 200, w: 26, h: 26, hMul: 0.11, wall: wallGlass, roof: '#2c3d57', beacon: true },
      { x: 1425, y: 538, w: 40, h: 34, hMul: 0.11, wall: wallGlass, roof: '#27364f', beacon: true }
    ].forEach((lm, idx) => landmarks.push({
      x: lm.x * K, y: lm.y * KY, w: lm.w * K, h: lm.h * KY,
      hMul: lm.hMul, wall: lm.wall, roof: lm.roof, beacon: lm.beacon, seed: 100 + idx * 17
    }));

    return c;
  }

  function refreshPOIs() {
    const S = hooks.getState?.();
    const { DIST, BOSSES, ORDER_POOL, STORY_EPISODES } = window.NDData || {};
    if (!S || !DIST || !BOSSES) return;
    const list = [], defeated = S.bossDef || {};

    list.push({ id: 'poi_garage', kind: 'garage', cat: 'place', x: 785 * K, y: 555 * KY, col: '#d99a38', title: 'Главный Гараж', sub: 'Тюнинг, КПП, подвеска и наклейки', dk: 0 });
    list.push({ id: 'poi_shop', kind: 'shop', cat: 'place', x: 985 * K, y: 555 * KY, col: '#52a5e0', title: 'Автосалон и Кейсы', sub: 'Машины и кейсы', dk: 0 });
    list.push({ id: 'poi_drift', kind: 'drift', cat: 'race', x: 345 * K, y: 365 * KY, col: '#8c5ad9', title: 'Дрифт-арена Сакура', sub: 'Свободный дрифт', dk: 1, locked: S.rep < DIST[1].rep, reqRep: DIST[1].rep });
    list.push({ id: 'poi_online', kind: 'online', cat: 'race', x: 1225 * K, y: 830 * KY, col: '#3fb977', title: 'Онлайн-лига и P2P', sub: 'Рейтинг ELO и комнаты', dk: 4 });

    const curEpIdx = S.storyEp || 0;
    if (STORY_EPISODES && curEpIdx < STORY_EPISODES.length) {
      const ep = STORY_EPISODES[curEpIdx], ed = DIST[ep.race.dk] || DIST[0];
      list.push({
        id: 'poi_story', kind: 'story', cat: 'boss',
        x: ed.mapX * W + 50, y: ed.mapY * H - 36, col: '#e8ba4a',
        title: 'СЮЖЕТ: ' + ep.title, sub: `Награда $${ep.pay.toLocaleString('en-US')} · ${ed.n}`,
        dk: ep.race.dk, storyEp: ep, isNext: true, locked: S.rep < ep.reqRep, reqRep: ep.reqRep
      });
    }

    DIST.forEach((d, k) => {
      list.push({
        id: 'poi_race_' + k, kind: 'race', cat: 'race',
        x: d.mapX * W + (k === 0 ? 54 : 40), y: d.mapY * H + (k === 0 ? 40 : 30),
        col: d.col, title: d.full, sub: `${d.dist}м · ×${d.payMul} доход · ${d.surface}`,
        dk: k, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    const nextGlobalBoss = BOSSES.find(b => !defeated[b.id]);
    const shownPerDist = {};
    BOSSES.forEach(b => {
      if (defeated[b.id] || shownPerDist[b.distIdx]) return;
      shownPerDist[b.distIdx] = true;
      const d = DIST[b.distIdx], isNext = nextGlobalBoss && nextGlobalBoss.id === b.id;
      list.push({
        id: 'poi_boss_' + b.rank, kind: 'boss', cat: 'boss',
        x: d.mapX * W - 48, y: d.mapY * H - 34, col: isNext ? '#c93446' : '#9e2634',
        title: `#${b.rank} ${b.name} «${b.nick}»`, sub: `${b.challenge} · ${b.hp} л.с. · $${b.prize.toLocaleString('en-US')}`,
        dk: b.distIdx, boss: b, isNext, locked: S.rep < b.repReq, reqRep: b.repReq
      });
    });

    [ORDER_POOL[0], ORDER_POOL[2], ORDER_POOL[5], ORDER_POOL[8]].forEach((ord, idx) => {
      if (!ord) return;
      const d = DIST[ord.dk] || DIST[0];
      list.push({
        id: 'poi_ord_' + ord.id, kind: 'order', cat: 'order',
        x: d.mapX * W - 48, y: d.mapY * H + 34 + (idx % 2) * 8,
        col: '#d99a38', title: ord.title, sub: `${ord.route} · $${ord.pay.toLocaleString('en-US')}`,
        dk: ord.dk, order: ord, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    for (let iter = 0; iter < 5; iter++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 44) {
            const push = (44 - dist) * 0.5;
            a.x -= (dx / dist) * push; a.y -= (dy / dist) * push;
            b.x += (dx / dist) * push; b.y += (dy / dist) * push;
          }
        }
        DIST.forEach(d => {
          const lx = d.mapX * W, ly = d.mapY * H + 14, dx = list[i].x - lx, dy = list[i].y - ly, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 34) { const push = (34 - dist) * 0.55; list[i].x += (dx / dist) * push; list[i].y += (dy / dist) * push; }
        });
        list[i].x = Math.max(48, Math.min(W - 48, list[i].x));
        list[i].y = Math.max(44, Math.min(H - 44, list[i].y));
      }
    }
    pois = list;
    forceDraw = true;
  }

  function drawPinIcon(c, kind, x, y, sc, col) {
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
    if (kind === 'garage') { c.beginPath(); c.moveTo(-7, 1); c.lineTo(0, -6); c.lineTo(7, 1); c.lineTo(7, 7); c.lineTo(-7, 7); c.closePath(); c.stroke(); c.fillRect(-3, 2, 6, 5); }
    else if (kind === 'shop') { c.beginPath(); c.moveTo(-8, 2); c.lineTo(-5, -4); c.lineTo(5, -4); c.lineTo(8, 2); c.lineTo(8, 6); c.lineTo(-8, 6); c.closePath(); c.stroke(); c.beginPath(); c.arc(-4.5, 6, 2, 0, 7); c.arc(4.5, 6, 2, 0, 7); c.fill(); }
    else if (kind === 'boss') { c.beginPath(); c.moveTo(-7, 5); c.lineTo(-8, -4); c.lineTo(-3, 0); c.lineTo(0, -6); c.lineTo(3, 0); c.lineTo(8, -4); c.lineTo(7, 5); c.closePath(); c.fill(); }
    else if (kind === 'story') { c.beginPath(); for (let k = 0; k < 5; k++) { const a1 = -Math.PI / 2 + k * Math.PI * 2 / 5, a2 = a1 + Math.PI / 5; c[k ? 'lineTo' : 'moveTo'](Math.cos(a1) * 7.5, Math.sin(a1) * 7.5); c.lineTo(Math.cos(a2) * 3.4, Math.sin(a2) * 3.4); } c.closePath(); c.fill(); }
    else if (kind === 'race') { c.beginPath(); c.moveTo(-5, 7); c.lineTo(-5, -6); c.lineTo(6, -6); c.lineTo(3, -2); c.lineTo(6, 2); c.lineTo(-5, 2); c.stroke(); }
    else if (kind === 'drift') { c.beginPath(); c.moveTo(-7, 6); c.bezierCurveTo(-7, -5, 7, 5, 7, -6); c.stroke(); }
    else if (kind === 'order') { c.strokeRect(-7, -3, 14, 10); c.beginPath(); c.moveTo(-3, -3); c.lineTo(-3, -6); c.lineTo(3, -6); c.lineTo(3, -3); c.stroke(); }
    else if (kind === 'online') { c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.stroke(); c.beginPath(); c.moveTo(-6.5, 0); c.lineTo(6.5, 0); c.moveTo(0, -6.5); c.lineTo(0, 6.5); c.stroke(); }
    c.restore();
  }

  function getMinZoom() {
    if (!canvas) return 0.72;
    const vw = canvas.clientWidth || 360, vh = canvas.clientHeight || 640;
    const z = Math.max(vw / W, vh / H) * 0.92;
    return Number.isFinite(z) ? Math.max(0.65, Math.min(1.4, z)) : 0.85;
  }

  function sanitizeCamera() {
    const mz = getMinZoom();
    if (!Number.isFinite(tgt.z) || tgt.z <= 0) tgt.z = Math.max(mz, 1.05);
    if (!Number.isFinite(tgt.x)) tgt.x = W * 0.49;
    if (!Number.isFinite(tgt.y)) tgt.y = H * 0.49;
    tgt.z = Math.max(mz, Math.min(2.8, tgt.z));
    tgt.x = Math.max(65, Math.min(W - 65, tgt.x));
    tgt.y = Math.max(50, Math.min(H - 50, tgt.y));

    if (!Number.isFinite(cam.z) || cam.z <= 0) cam.z = tgt.z;
    if (!Number.isFinite(cam.x)) cam.x = tgt.x;
    if (!Number.isFinite(cam.y)) cam.y = tgt.y;
    if (!Number.isFinite(vel.x)) vel.x = 0;
    if (!Number.isFinite(vel.y)) vel.y = 0;
    vel.x = Math.max(-900, Math.min(900, vel.x));
    vel.y = Math.max(-900, Math.min(900, vel.y));
  }

  function worldToScreen(wx, wy, vw, vh) { return [(wx - cam.x) * cam.z + vw * 0.5, (wy - cam.y) * cam.z + vh * 0.5]; }

  function render(now) {
    if (!active) { rafId = 0; return; }
    rafId = requestAnimationFrame(render);
    if (!canvas || !ctx) return;

    try {
      const vw = canvas.clientWidth, vh = canvas.clientHeight;
      if (!vw || !vh) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const tw = Math.round(vw * dpr), th = Math.round(vh * dpr);
      if (canvas.width !== tw || canvas.height !== th) { canvas.width = tw; canvas.height = th; forceDraw = true; }

      const rawMs = now - lastT;
      const moving = pointers.size > 0 || Math.abs(tgt.x - cam.x) > 0.4 || Math.abs(tgt.y - cam.y) > 0.4 || Math.abs(tgt.z - cam.z) > 0.004;
      if (!forceDraw && !moving && rawMs < 34) return;
      const dt = Math.max(0.001, Math.min(0.05, rawMs / 1000));
      lastT = now; forceDraw = false;

      sanitizeCamera();
      animT += dt;
      if (pointers.size === 0 && (Math.abs(vel.x) > 0.4 || Math.abs(vel.y) > 0.4)) {
        tgt.x += vel.x * dt; tgt.y += vel.y * dt;
        vel.x *= Math.exp(-6.5 * dt); vel.y *= Math.exp(-6.5 * dt);
        sanitizeCamera();
      }
      cam.x += (tgt.x - cam.x) * Math.min(1, dt * 11);
      cam.y += (tgt.y - cam.y) * Math.min(1, dt * 11);
      cam.z += (tgt.z - cam.z) * Math.min(1, dt * 11);
      sanitizeCamera();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#070b14'; ctx.fillRect(0, 0, vw, vh);

      if (!baseCanvas || baseCanvas.width === 0) baseCanvas = buildBaseMap();

      ctx.save();
      ctx.translate(vw * 0.5, vh * 0.5); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
      ctx.drawImage(baseCanvas, 0, 0);

      for (const tr of traffic) {
        const curve = ROADS[tr.roadIdx].curve;
        if (curve.length < 2) continue;
        tr.t += tr.spd * tr.dir * dt;
        if (tr.t >= curve.length - 1) { tr.t = curve.length - 1; tr.dir = -1; }
        if (tr.t <= 0) { tr.t = 0; tr.dir = 1; }
        const idx = Math.floor(tr.t), frac = tr.t - idx;
        const a = curve[idx], b = curve[Math.min(curve.length - 1, idx + 1)];
        ctx.fillStyle = tr.dir > 0 ? 'rgba(255,228,165,0.88)' : 'rgba(220,58,70,0.80)';
        ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, 1.7, 0, Math.PI * 2); ctx.fill();
      }

      for (const lm of landmarks) {
        const bCx = lm.x + lm.w * 0.5, bCy = lm.y + lm.h * 0.5;
        const dx = Math.max(-16, Math.min(16, (bCx - cam.x) * lm.hMul));
        const dy = Math.max(-16, Math.min(16, (bCy - cam.y) * lm.hMul - 4));
        draw25DBuilding(ctx, lm.x, lm.y, lm.w, lm.h, lm.wall, lm.roof, dx, dy, lm.seed, false);
        if (lm.beacon && Math.sin(animT * 3.5 + lm.seed) > 0.25) {
          ctx.fillStyle = '#e04250'; ctx.beginPath(); ctx.arc(lm.x + dx + lm.w * 0.5, lm.y + dy + lm.h * 0.5, 1.5, 0, 7); ctx.fill();
        }
      }
      ctx.restore();

      const S = hooks.getState?.() || { rep: 0 };
      const byLoc = hooks.getOnline?.()?.byLoc || {};
      const DIST = window.NDData?.DIST || [];

      DIST.forEach((d, k) => {
        const [sx, sy] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
        if (sx < -120 || sx > vw + 120 || sy < -60 || sy > vh + 60) return;
        const locked = S.rep < d.rep;
        ctx.save(); ctx.textAlign = 'center'; ctx.font = '700 10px "JetBrains Mono",monospace';
        const label = d.n.toUpperCase(), tw2 = ctx.measureText(label).width;
        ctx.fillStyle = locked ? 'rgba(11,14,21,0.75)' : 'rgba(12,15,22,0.92)';
        rrect(ctx, sx - tw2 * 0.5 - 10, sy + 14, tw2 + 20, 19, 5); ctx.fill();
        ctx.strokeStyle = locked ? '#2b3242' : d.col; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = locked ? '#6b758a' : '#eef2fa'; ctx.fillText(label, sx, sy + 27);
        if (byLoc[k]) { ctx.fillStyle = '#3fb977'; ctx.font = '700 8.5px "JetBrains Mono",monospace'; ctx.fillText(`● ${byLoc[k]}`, sx, sy + 42); }
        ctx.restore();
      });

      const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
      visiblePois.forEach(p => {
        const [sx, sy] = worldToScreen(p.x, p.y, vw, vh);
        if (sx < -42 || sx > vw + 42 || sy < -42 || sy > vh + 42) return;
        const isSel = p.id === selectedId, r = isSel ? 20 : (p.isNext ? 18 : 15.5);
        ctx.save();
        if (p.isNext || isSel) {
          const pulse = (animT * 1.35) % 1;
          ctx.strokeStyle = isSel ? '#fff' : p.col; ctx.globalAlpha = (1 - pulse) * 0.7; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(sx, sy, r + pulse * 17, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        }
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(sx, sy + 2, r + 1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.locked ? 'rgba(18,22,32,0.88)' : 'rgba(15,19,28,0.96)';
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = isSel ? '#fff' : (p.locked ? '#3c4559' : p.col); ctx.lineWidth = isSel ? 2.5 : 2; ctx.stroke();
        drawPinIcon(ctx, p.kind, sx, sy, isSel ? 1.0 : 0.88, p.locked ? '#626d85' : (p.kind === 'boss' || p.kind === 'story' ? '#f0c44d' : '#eef2fa'));
        if (p.kind === 'boss' && p.boss) {
          ctx.fillStyle = p.locked ? '#2a3142' : '#9e2634'; rrect(ctx, sx + 6, sy - r - 4, 24, 13, 4); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = '700 8px "JetBrains Mono",monospace'; ctx.textAlign = 'center'; ctx.fillText('#' + p.boss.rank, sx + 18, sy - r + 5);
        } else if (p.kind === 'story') {
          ctx.fillStyle = '#d99a38'; rrect(ctx, sx + 6, sy - r - 4, 34, 13, 4); ctx.fill();
          ctx.fillStyle = '#120e06'; ctx.font = '700 7.5px "JetBrains Mono",monospace'; ctx.textAlign = 'center'; ctx.fillText('СЮЖЕТ', sx + 23, sy - r + 5);
        }
        ctx.restore();
      });
    } catch {}
  }

  function handleTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect(), sx = clientX - rect.left, sy = clientY - rect.top, vw = rect.width, vh = rect.height;
    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    let hitPoi = null, bestD = 36;
    for (const p of visiblePois) {
      const [px, py] = worldToScreen(p.x, p.y, vw, vh), d = Math.hypot(sx - px, sy - py);
      if (d < bestD) { bestD = d; hitPoi = p; }
    }
    if (hitPoi) { selectedId = hitPoi.id; tgt.x = hitPoi.x; tgt.y = hitPoi.y + 34 / tgt.z; tgt.z = Math.max(tgt.z, 1.45); sanitizeCamera(); forceDraw = true; hooks.onSelectPOI?.(hitPoi); return; }
    const DIST = window.NDData?.DIST || [];
    for (let k = 0; k < DIST.length; k++) {
      const d = DIST[k], [px, py] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      if (Math.hypot(sx - px, sy - (py + 22)) < 48) { selectedId = null; focusDistrict(k, 1.5); hooks.onSelectDistrict?.(k, d); return; }
    }
    selectedId = null; forceDraw = true; hooks.onTapEmpty?.();
  }

  function syncPinch() {
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      prevPinchDist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
      prevPinchMid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
    } else { prevPinchDist = 0; prevPinchMid = null; }
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', e => {
      if (!active) return;
      window.NDAudio?.init();
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      vel.x = vel.y = 0;
      if (pointers.size === 1) dragMoved = 0;
      syncPinch();
    });
    canvas.addEventListener('pointermove', e => {
      if (!active || !pointers.has(e.pointerId)) return;
      const p = pointers.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      const safeZ = Math.max(0.5, cam.z || 1);
      if (pointers.size === 1) {
        dragMoved += Math.hypot(dx, dy);
        if (dragMoved > 4) {
          tgt.x -= dx / safeZ; tgt.y -= dy / safeZ;
          vel.x = (-dx / safeZ) * 12; vel.y = (-dy / safeZ) * 12;
          sanitizeCamera(); forceDraw = true;
        }
      } else if (pointers.size === 2) {
        dragMoved = 99;
        const [a, b] = [...pointers.values()];
        const dist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        const mid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
        if (prevPinchDist > 10 && prevPinchMid) {
          tgt.z *= Math.max(0.8, Math.min(1.25, dist / prevPinchDist));
          tgt.x -= (mid.x - prevPinchMid.x) / safeZ;
          tgt.y -= (mid.y - prevPinchMid.y) / safeZ;
          sanitizeCamera(); forceDraw = true;
        }
        prevPinchDist = dist; prevPinchMid = mid;
      }
    });
    const onUp = e => {
      if (!pointers.has(e.pointerId)) return;
      const wasSingle = pointers.size === 1;
      pointers.delete(e.pointerId); syncPinch();
      if (active && wasSingle && dragMoved < 10) handleTap(e.clientX, e.clientY);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => canvas.addEventListener(ev, onUp));
    canvas.addEventListener('wheel', e => {
      if (!active) return; e.preventDefault();
      tgt.z *= e.deltaY < 0 ? 1.15 : 0.87; sanitizeCamera(); forceDraw = true;
    }, { passive: false });
    window.addEventListener('resize', () => { forceDraw = true; sanitizeCamera(); });
  }

  function focusDistrict(dk, z = 1.5) { const d = window.NDData?.DIST?.[dk]; if (!d) return; tgt.x = d.mapX * W; tgt.y = d.mapY * H; tgt.z = z; sanitizeCamera(); forceDraw = true; }
  function focusPOI(id, z = 1.6) { const p = pois.find(x => x.id === id); if (!p) return; selectedId = p.id; tgt.x = p.x; tgt.y = p.y + 30 / z; tgt.z = z; sanitizeCamera(); forceDraw = true; }
  function zoomBy(factor) { tgt.z *= factor; sanitizeCamera(); forceDraw = true; }
  function resetView() { tgt.x = W * 0.49; tgt.y = H * 0.49; tgt.z = Math.max(getMinZoom(), 1.05); vel.x = vel.y = 0; sanitizeCamera(); forceDraw = true; }
  function setFilter(f) { activeFilter = f || 'all'; forceDraw = true; }
  function setActive(v) {
    active = !!v;
    if (active && canvas) {
      forceDraw = true; sanitizeCamera();
      if (!rafId) { lastT = performance.now(); rafId = requestAnimationFrame(render); }
    }
  }
  function clearSelection() { selectedId = null; forceDraw = true; }

  function init(canvasEl, h) {
    canvas = canvasEl; ctx = canvas.getContext('2d', { alpha: false }); hooks = h || {};
    baseCanvas = buildBaseMap();
    initTraffic(); refreshPOIs(); bindEvents();
    resetView(); cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z;
    setActive(true);
  }

  window.NDMap = { init, setActive, refreshPOIs, focusDistrict, focusPOI, zoomBy, resetView, setFilter, clearSelection };
})();
