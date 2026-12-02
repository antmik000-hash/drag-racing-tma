(() => {
  'use strict';

  const W = 1120, H = 780;
  const K = W / 1800, KY = H / 1240;

  let canvas = null, ctx = null, baseCanvas = null;
  let hooks = {};
  let active = true, rafId = 0, lastT = performance.now(), animT = 0;

  const cam = { x: W * 0.49, y: H * 0.49, z: 0.95 };
  const tgt = { x: W * 0.49, y: H * 0.49, z: 0.95 };
  const vel = { x: 0, y: 0 };

  let pois = [], selectedId = null, activeFilter = 'all';
  const pointers = new Map();
  let dragMoved = 0, prevPinchDist = 0, prevPinchMid = null;
  const traffic = [];
  const landmarks = [];

  function hs(n) { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); }
  function rrect(c, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath(); c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr); c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr); c.arcTo(x, y, x + w, y, rr); c.closePath();
  }

  function sampleSpline(pts, segs = 10) {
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

  const ROADS_RAW = [
    { type: 'hwy', pts: [[180, 975], [375, 965], [635, 1055], [882, 1066], [1165, 985], [1370, 880], [1510, 665], [1500, 445], [1445, 275]] },
    { type: 'hwy', pts: [[235, 200], [505, 168], [864, 198], [1165, 192], [1445, 275]] },
    { type: 'hwy', pts: [[864, 198], [872, 395], [882, 608], [886, 840], [882, 1066]] },
    { type: 'main', pts: [[615, 420], [882, 360], [1145, 435], [1185, 635], [1075, 815], [710, 815], [585, 625], [615, 420]] },
    { type: 'main', pts: [[414, 422], [645, 520], [882, 608], [1185, 635], [1494, 620]] },
    { type: 'serp', pts: [[235, 200], [155, 255], [305, 295], [190, 355], [330, 385], [414, 422]] },
    { type: 'main', pts: [[414, 422], [335, 595], [295, 780], [360, 955]] },
    { type: 'main', pts: [[882, 608], [1095, 745], [1332, 918]] },
    { type: 'main', pts: [[882, 608], [1115, 465], [1300, 355], [1445, 275]] },
    { type: 'alley', pts: [[414, 422], [615, 315], [864, 198]] },
    { type: 'alley', pts: [[360, 955], [615, 845], [882, 608]] },
    { type: 'alley', pts: [[635, 1055], [725, 920], [886, 840]] },
    { type: 'alley', pts: [[1332, 918], [1445, 770], [1494, 620]] },
    { type: 'alley', pts: [[864, 198], [1035, 315], [1145, 435]] }
  ];
  const ROADS = ROADS_RAW.map(r => ({ ...r, curve: sampleSpline(r.pts, r.type === 'serp' ? 12 : 9) }));
  const ROUNDABOUTS = [
    { x: 882 * K, y: 608 * KY, r: 26 },
    { x: 414 * K, y: 422 * KY, r: 17 },
    { x: 1185 * K, y: 635 * KY, r: 15 },
    { x: 864 * K, y: 198 * KY, r: 15 }
  ];

  function initTraffic() {
    traffic.length = 0;
    for (let i = 0; i < 34; i++) {
      const roadIdx = i % ROADS.length, road = ROADS[roadIdx];
      traffic.push({
        roadIdx, t: Math.random() * (road.curve.length - 1),
        dir: i % 2 === 0 ? 1 : -1,
        spd: (road.type === 'hwy' ? 2.2 : 1.4) * (0.75 + Math.random() * 0.5)
      });
    }
  }

  function draw25DBuilding(c, x, y, w, h, floors, wallCol, roofCol, dx, dy, seed, withWin = true) {
    const rx = x + dx, ry = y + dy;
    c.fillStyle = 'rgba(4,6,12,0.46)';
    c.fillRect(x + 3, y + 4, w + 4, h + 4);

    const drawWall = (p1, p2, p3, p4, shade) => {
      c.fillStyle = shade;
      c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.lineTo(p3[0], p3[1]); c.lineTo(p4[0], p4[1]); c.closePath(); c.fill();
      if (!withWin) return;
      const cols = Math.max(2, Math.min(5, Math.floor(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 7)));
      const rows = Math.max(2, Math.min(4, floors));
      for (let r = 0; r < rows; r++) {
        const vr = (r + 0.5) / rows;
        for (let cl = 0; cl < cols; cl++) {
          const vc = (cl + 0.5) / cols;
          const on = hs(seed * 19 + r * 11 + cl * 7) < 0.48;
          if (!on) continue;
          const wx = (p1[0] + (p2[0] - p1[0]) * vc) * (1 - vr) + (p4[0] + (p3[0] - p4[0]) * vc) * vr;
          const wy = (p1[1] + (p2[1] - p1[1]) * vc) * (1 - vr) + (p4[1] + (p3[1] - p4[1]) * vc) * vr;
          c.fillStyle = '#ffe2a6';
          c.fillRect(wx - 1.2, wy - 1, 2.4, 2);
        }
      }
    };

    const bTL = [x, y], bTR = [x + w, y], bBR = [x + w, y + h], bBL = [x, y + h];
    const tTL = [rx, ry], tTR = [rx + w, ry], tBR = [rx + w, ry + h], tBL = [rx, ry + h];
    if (dy < 0) drawWall(bBL, bBR, tBR, tBL, wallCol[0]);
    if (dy > 0) drawWall(bTL, bTR, tTR, tTL, wallCol[1]);
    if (dx < 0) drawWall(bTR, bBR, tBR, tTR, wallCol[1]);
    if (dx > 0) drawWall(bTL, bBL, tBL, tTL, wallCol[0]);

    c.fillStyle = roofCol; c.fillRect(rx, ry, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 0.8; c.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1);
    if (w > 13 && h > 11) {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(rx + 2, ry + 2, w - 4, h - 4);
      c.fillStyle = '#3a4354'; c.fillRect(rx + 4, ry + 4, Math.min(6, w * 0.25), Math.min(5, h * 0.25));
    }
  }

  function buildBaseMap() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const DIST = window.NDData?.DIST || [];

    x.fillStyle = '#070a12'; x.fillRect(0, 0, W, H);

    x.save();
    x.beginPath();
    x.moveTo(0, 0); x.lineTo(W - 102, 0);
    x.bezierCurveTo(W - 52, 88, W - 78, 205, W - 112, 295);
    x.bezierCurveTo(W - 68, 390, W - 102, 490, W - 184, 578);
    x.bezierCurveTo(815, 666, 678, 714, 532, 708);
    x.bezierCurveTo(392, 700, 320, 658, 227, 666);
    x.bezierCurveTo(130, 674, 59, 612, 31, 528);
    x.bezierCurveTo(9, 456, 22, 340, 0, 276);
    x.closePath();

    const landG = x.createRadialGradient(W * 0.49, H * 0.48, 80, W * 0.49, H * 0.48, 700);
    landG.addColorStop(0, '#181d28'); landG.addColorStop(0.55, '#131722'); landG.addColorStop(1, '#0d1018');
    x.fillStyle = landG; x.fill();
    x.strokeStyle = 'rgba(98,152,206,0.3)'; x.lineWidth = 3; x.stroke();
    x.clip();

    // Подсветка 9 районов
    DIST.forEach(d => {
      const dx = d.mapX * W, dy = d.mapY * H, rad = d.id === 'center' ? 170 : 135;
      const g = x.createRadialGradient(dx, dy, 12, dx, dy, rad);
      g.addColorStop(0, d.col + '32'); g.addColorStop(0.6, d.col + '10'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(dx, dy, rad, 0, Math.PI * 2); x.fill();
    });

    // Спецобъекты: Дрифт-кольцо, ВПП, Порт, Арена
    x.save(); x.translate(414 * K, 422 * KY); x.rotate(-0.2);
    x.strokeStyle = 'rgba(155,114,242,0.44)'; x.lineWidth = 10;
    x.beginPath(); x.ellipse(-24, -16, 44, 24, 0, 0, Math.PI * 2); x.stroke();
    x.restore();

    x.save(); x.translate(1465 * K, 275 * KY); x.rotate(-0.32);
    x.fillStyle = '#1e2533'; x.fillRect(-95, -16, 190, 32);
    x.strokeStyle = 'rgba(255,255,255,0.45)'; x.setLineDash([10, 8]);
    x.beginPath(); x.moveTo(-80, 0); x.lineTo(80, 0); x.stroke(); x.setLineDash([]);
    x.restore();

    for (let k = 0; k < 5; k++) {
      const px = (220 + k * 46) * K, py = (970 + (k % 2) * 16) * KY;
      x.fillStyle = '#1c2536'; x.fillRect(px, py, 18, 45);
      x.fillStyle = k % 2 ? '#783038' : '#2a4f75'; x.fillRect(px + 3, py + 7, 12, 9);
    }

    x.save(); x.translate(882 * K, 1066 * KY);
    x.fillStyle = '#261a24'; rrect(x, -68, -18, 136, 36, 6); x.fill();
    x.strokeStyle = 'rgba(184,40,56,0.62)'; x.lineWidth = 1.6; x.stroke();
    x.restore();

    // Дороги
    const strokeCurve = curve => {
      x.beginPath(); curve.forEach(([px, py], idx) => (idx === 0 ? x.moveTo(px, py) : x.lineTo(px, py))); x.stroke();
    };
    x.lineCap = 'round'; x.lineJoin = 'round';
    ROADS.forEach(r => { x.strokeStyle = '#080b12'; x.lineWidth = r.type === 'hwy' ? 15 : (r.type === 'main' ? 10 : 7); strokeCurve(r.curve); });
    ROADS.forEach(r => { x.strokeStyle = r.type === 'hwy' ? '#2c3447' : (r.type === 'main' ? '#242b3b' : '#1c222e'); x.lineWidth = r.type === 'hwy' ? 11.5 : (r.type === 'main' ? 7.5 : 4.5); strokeCurve(r.curve); });
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      x.strokeStyle = r.type === 'hwy' ? 'rgba(232,186,74,0.5)' : 'rgba(220,228,244,0.24)';
      x.lineWidth = r.type === 'hwy' ? 1.3 : 1; x.setLineDash([8, 7]); strokeCurve(r.curve);
    });
    x.setLineDash([]);

    ROUNDABOUTS.forEach(rb => {
      x.fillStyle = '#090c14'; x.beginPath(); x.arc(rb.x, rb.y, rb.r + 3, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#2c3447'; x.beginPath(); x.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#141926'; x.beginPath(); x.arc(rb.x, rb.y, rb.r - 9, 0, Math.PI * 2); x.fill();
    });

    // Статические 2.5D-кварталы
    const wallBrick = ['#6e3b34', '#4d2824'], wallSlate = ['#384357', '#262e3d'];
    const wallWarm = ['#6b4c3a', '#4a3427'], wallGlass = ['#2e4766', '#1e3047'];
    const placeCluster = (cx, cy, count, minR, maxR, palList, seed) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + hs(i * 4.7 + seed) * 0.45;
        const r = minR + hs(i * 9.3 + seed) * (maxR - minR);
        const bx = cx * K + Math.cos(a) * r * K, by = cy * KY + Math.sin(a) * r * KY * 0.82;
        const bw = 13 + Math.floor(hs(i * 5.1 + seed) * 17), bh = 11 + Math.floor(hs(i * 8.3 + seed) * 14);
        const fl = 2 + Math.floor(hs(i * 2.9 + seed) * 3), wPal = palList[i % palList.length];
        draw25DBuilding(x, bx - bw * 0.5, by - bh * 0.5, bw, bh, fl, wPal, wPal === wallBrick ? '#33282b' : '#252c3b', -fl * 1.1, -fl * 1.8, i + seed * 31, true);
      }
    };
    placeCluster(882, 560, 26, 70, 220, [wallSlate, wallBrick, wallGlass], 1);
    placeCluster(864, 198, 16, 55, 155, [wallWarm, wallSlate], 7);
    placeCluster(1332, 918, 14, 55, 140, [wallBrick, wallSlate, wallGlass], 13);
    placeCluster(1494, 620, 14, 55, 130, [wallGlass, wallWarm], 19);
    placeCluster(360, 955, 12, 58, 130, [wallBrick, wallWarm], 25);

    landmarks.length = 0;
    [
      { x: 862, y: 588, w: 40, h: 40, floors: 5, hMul: 0.13, wall: wallGlass, roof: '#273147', beacon: true },
      { x: 750, y: 470, w: 42, h: 34, floors: 4, hMul: 0.10, wall: wallSlate, roof: '#222938' },
      { x: 965, y: 468, w: 38, h: 44, floors: 4, hMul: 0.11, wall: wallBrick, roof: '#362629' },
      { x: 675, y: 745, w: 54, h: 34, floors: 4, hMul: 0.10, wall: wallBrick, roof: '#3d2828' },
      { x: 985, y: 695, w: 46, h: 36, floors: 4, hMul: 0.10, wall: wallGlass, roof: '#243045' },
      { x: 1410, y: 195, w: 28, h: 28, floors: 5, hMul: 0.12, wall: wallGlass, roof: '#2c3d57', beacon: true },
      { x: 1425, y: 535, w: 44, h: 38, floors: 5, hMul: 0.12, wall: wallGlass, roof: '#27364f', beacon: true },
      { x: 265, y: 845, w: 50, h: 36, floors: 3, hMul: 0.08, wall: wallBrick, roof: '#3b2626' }
    ].forEach((lm, idx) => landmarks.push({
      x: lm.x * K, y: lm.y * KY, w: lm.w * K, h: lm.h * KY,
      floors: lm.floors, hMul: lm.hMul, wall: lm.wall, roof: lm.roof, beacon: lm.beacon, seed: 100 + idx * 17
    }));

    x.restore();
    return c;
  }

  function refreshPOIs() {
    const S = hooks.getState?.();
    const { DIST, BOSSES, ORDER_POOL, STORY_EPISODES } = window.NDData || {};
    if (!S || !DIST || !BOSSES) return;
    const list = [], defeated = S.bossDef || {};

    list.push({ id: 'poi_garage', kind: 'garage', cat: 'place', x: 785 * K, y: 555 * KY, col: '#d99a38', title: 'Главный Гараж', sub: 'Тюнинг, КПП, подвеска и наклейки', dk: 0 });
    list.push({ id: 'poi_shop', kind: 'shop', cat: 'place', x: 985 * K, y: 555 * KY, col: '#52a5e0', title: 'Автосалон и Кейсы', sub: '40 машин и кейсы', dk: 0 });
    list.push({ id: 'poi_drift', kind: 'drift', cat: 'race', x: 345 * K, y: 365 * KY, col: '#8c5ad9', title: 'Дрифт-арена Сакура', sub: 'Свободный дрифт', dk: 1, locked: S.rep < DIST[1].rep, reqRep: DIST[1].rep });
    list.push({ id: 'poi_online', kind: 'online', cat: 'race', x: 1225 * K, y: 830 * KY, col: '#3fb977', title: 'Онлайн-лига и P2P', sub: 'Рейтинг ELO и комнаты', dk: 4 });

    const curEpIdx = S.storyEp || 0;
    if (STORY_EPISODES && curEpIdx < STORY_EPISODES.length) {
      const ep = STORY_EPISODES[curEpIdx], ed = DIST[ep.race.dk] || DIST[0];
      list.push({
        id: 'poi_story', kind: 'story', cat: 'boss',
        x: ed.mapX * W + 62, y: ed.mapY * H - 46, col: '#e8ba4a',
        title: 'СЮЖЕТ: ' + ep.title, sub: `Награда $${ep.pay.toLocaleString('en-US')} · ${ed.n}`,
        dk: ep.race.dk, storyEp: ep, isNext: true, locked: S.rep < ep.reqRep, reqRep: ep.reqRep
      });
    }

    DIST.forEach((d, k) => {
      list.push({
        id: 'poi_race_' + k, kind: 'race', cat: 'race',
        x: d.mapX * W + (k === 0 ? 68 : 50), y: d.mapY * H + (k === 0 ? 52 : 38),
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
        x: d.mapX * W - 60, y: d.mapY * H - 42, col: isNext ? '#c93446' : '#9e2634',
        title: `#${b.rank} ${b.name} «${b.nick}»`, sub: `${b.challenge} · ${b.hp} л.с. · $${b.prize.toLocaleString('en-US')}`,
        dk: b.distIdx, boss: b, isNext, locked: S.rep < b.repReq, reqRep: b.repReq
      });
    });

    [ORDER_POOL[0], ORDER_POOL[2], ORDER_POOL[5], ORDER_POOL[8]].forEach((ord, idx) => {
      if (!ord) return;
      const d = DIST[ord.dk] || DIST[0];
      list.push({
        id: 'poi_ord_' + ord.id, kind: 'order', cat: 'order',
        x: d.mapX * W - 60, y: d.mapY * H + 42 + (idx % 2) * 10,
        col: '#d99a38', title: ord.title, sub: `${ord.route} · $${ord.pay.toLocaleString('en-US')}`,
        dk: ord.dk, order: ord, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    // Разнесение маркеров без слипания
    for (let iter = 0; iter < 6; iter++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 52) {
            const push = (52 - dist) * 0.5;
            a.x -= (dx / dist) * push; a.y -= (dy / dist) * push;
            b.x += (dx / dist) * push; b.y += (dy / dist) * push;
          }
        }
        DIST.forEach(d => {
          const lx = d.mapX * W, ly = d.mapY * H + 18, dx = list[i].x - lx, dy = list[i].y - ly, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 42) { const push = (42 - dist) * 0.55; list[i].x += (dx / dist) * push; list[i].y += (dy / dist) * push; }
        });
        list[i].x = Math.max(60, Math.min(W - 60, list[i].x));
        list[i].y = Math.max(55, Math.min(H - 55, list[i].y));
      }
    }
    pois = list;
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
    if (!canvas) return 0.65;
    const vw = canvas.clientWidth || 360, vh = canvas.clientHeight || 640;
    return Math.max(0.55, Math.min(1.15, Math.max(vw / W, vh / H) * 0.92));
  }
  function clampTarget() {
    tgt.z = Math.max(getMinZoom(), Math.min(2.6, tgt.z));
    tgt.x = Math.max(85, Math.min(W - 85, tgt.x));
    tgt.y = Math.max(65, Math.min(H - 65, tgt.y));
  }
  function worldToScreen(wx, wy, vw, vh) { return [(wx - cam.x) * cam.z + vw * 0.5, (wy - cam.y) * cam.z + vh * 0.5]; }
  function screenToWorld(sx, sy, vw, vh) { return [cam.x + (sx - vw * 0.5) / cam.z, cam.y + (sy - vh * 0.5) / cam.z]; }

  function render(now) {
    if (!active) { rafId = 0; return; }
    rafId = requestAnimationFrame(render);
    // ~30 FPS в покое, 60 FPS при движении — экономит батарею и не перегружает Android WebView
    const dt = Math.min(0.05, (now - lastT) / 1000);
    const moving = pointers.size > 0 || Math.abs(tgt.x - cam.x) > 0.6 || Math.abs(tgt.y - cam.y) > 0.6 || Math.abs(tgt.z - cam.z) > 0.005;
    if (!moving && now - lastT < 32) return;
    lastT = now;
    if (!canvas || !ctx) return;

    const vw = canvas.clientWidth, vh = canvas.clientHeight;
    if (!vw || !vh) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
      canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    }

    animT += dt;
    if (pointers.size === 0 && (Math.abs(vel.x) > 0.2 || Math.abs(vel.y) > 0.2)) {
      tgt.x += vel.x * dt; tgt.y += vel.y * dt;
      vel.x *= Math.exp(-6.5 * dt); vel.y *= Math.exp(-6.5 * dt);
      clampTarget();
    }
    cam.x += (tgt.x - cam.x) * Math.min(1, dt * 11);
    cam.y += (tgt.y - cam.y) * Math.min(1, dt * 11);
    cam.z += (tgt.z - cam.z) * Math.min(1, dt * 11);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070a12'; ctx.fillRect(0, 0, vw, vh);

    ctx.save();
    ctx.translate(vw * 0.5, vh * 0.5); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
    if (baseCanvas) ctx.drawImage(baseCanvas, 0, 0);

    for (const tr of traffic) {
      const curve = ROADS[tr.roadIdx].curve;
      tr.t += tr.spd * tr.dir * dt;
      if (tr.t >= curve.length - 1) { tr.t = curve.length - 1; tr.dir = -1; }
      if (tr.t <= 0) { tr.t = 0; tr.dir = 1; }
      const idx = Math.floor(tr.t), frac = tr.t - idx;
      const a = curve[idx], b = curve[Math.min(curve.length - 1, idx + 1)];
      ctx.fillStyle = tr.dir > 0 ? 'rgba(255,228,165,0.85)' : 'rgba(220,58,70,0.78)';
      ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, 1.9, 0, Math.PI * 2); ctx.fill();
    }

    for (const lm of landmarks) {
      const bCx = lm.x + lm.w * 0.5, bCy = lm.y + lm.h * 0.5;
      const dx = Math.max(-22, Math.min(22, (bCx - cam.x) * lm.hMul));
      const dy = Math.max(-22, Math.min(22, (bCy - cam.y) * lm.hMul - 5));
      draw25DBuilding(ctx, lm.x, lm.y, lm.w, lm.h, lm.floors, lm.wall, lm.roof, dx, dy, lm.seed, false);
      if (lm.beacon && Math.sin(animT * 3.5 + lm.seed) > 0.25) {
        ctx.fillStyle = '#e04250'; ctx.beginPath(); ctx.arc(lm.x + dx + lm.w * 0.5, lm.y + dy + lm.h * 0.5, 1.8, 0, 7); ctx.fill();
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
      const label = d.n.toUpperCase(), tw = ctx.measureText(label).width;
      ctx.fillStyle = locked ? 'rgba(11,14,21,0.72)' : 'rgba(12,15,22,0.92)';
      rrect(ctx, sx - tw * 0.5 - 10, sy + 14, tw + 20, 19, 5); ctx.fill();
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
  }

  function handleTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect(), sx = clientX - rect.left, sy = clientY - rect.top, vw = rect.width, vh = rect.height;
    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    let hitPoi = null, bestD = 34;
    for (const p of visiblePois) {
      const [px, py] = worldToScreen(p.x, p.y, vw, vh), d = Math.hypot(sx - px, sy - py);
      if (d < bestD) { bestD = d; hitPoi = p; }
    }
    if (hitPoi) { selectedId = hitPoi.id; tgt.x = hitPoi.x; tgt.y = hitPoi.y + 38 / tgt.z; tgt.z = Math.max(tgt.z, 1.3); clampTarget(); hooks.onSelectPOI?.(hitPoi); return; }
    const DIST = window.NDData?.DIST || [];
    for (let k = 0; k < DIST.length; k++) {
      const d = DIST[k], [px, py] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      if (Math.hypot(sx - px, sy - (py + 22)) < 48) { selectedId = null; focusDistrict(k, 1.35); hooks.onSelectDistrict?.(k, d); return; }
    }
    selectedId = null; hooks.onTapEmpty?.();
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', e => {
      if (!active) return;
      window.NDAudio?.init();
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      vel.x = vel.y = 0;
      if (pointers.size === 1) dragMoved = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        prevPinchDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        prevPinchMid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
      }
    });
    canvas.addEventListener('pointermove', e => {
      if (!active || !pointers.has(e.pointerId)) return;
      const p = pointers.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 1) {
        dragMoved += Math.hypot(dx, dy);
        if (dragMoved > 4) { tgt.x -= dx / cam.z; tgt.y -= dy / cam.z; vel.x = (-dx / cam.z) * 14; vel.y = (-dy / cam.z) * 14; clampTarget(); }
      } else if (pointers.size === 2) {
        dragMoved = 99;
        const [a, b] = [...pointers.values()], dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
        if (prevPinchDist > 0) { tgt.z *= dist / prevPinchDist; tgt.x -= (mid.x - prevPinchMid.x) / cam.z; tgt.y -= (mid.y - prevPinchMid.y) / cam.z; clampTarget(); }
        prevPinchDist = dist; prevPinchMid = mid;
      }
    });
    const onUp = e => {
      if (!pointers.has(e.pointerId)) return;
      const wasSingle = pointers.size === 1; pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = 0;
      if (active && wasSingle && dragMoved < 10) handleTap(e.clientX, e.clientY);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => canvas.addEventListener(ev, onUp));
    canvas.addEventListener('wheel', e => {
      if (!active) return; e.preventDefault();
      tgt.z *= e.deltaY < 0 ? 1.15 : 0.87; clampTarget();
    }, { passive: false });
  }

  function focusDistrict(dk, z = 1.35) { const d = window.NDData?.DIST?.[dk]; if (!d) return; tgt.x = d.mapX * W; tgt.y = d.mapY * H; tgt.z = z; clampTarget(); }
  function focusPOI(id, z = 1.45) { const p = pois.find(x => x.id === id); if (!p) return; selectedId = p.id; tgt.x = p.x; tgt.y = p.y + 34 / z; tgt.z = z; clampTarget(); }
  function zoomBy(factor) { tgt.z *= factor; clampTarget(); }
  function resetView() { tgt.x = W * 0.49; tgt.y = H * 0.49; tgt.z = Math.max(getMinZoom(), 0.92); clampTarget(); }
  function setFilter(f) { activeFilter = f || 'all'; }
  function setActive(v) {
    active = !!v;
    if (active && !rafId && canvas) { lastT = performance.now(); rafId = requestAnimationFrame(render); }
  }
  function clearSelection() { selectedId = null; }

  function init(canvasEl, h) {
    canvas = canvasEl; ctx = canvas.getContext('2d'); hooks = h || {};
    baseCanvas = buildBaseMap();
    initTraffic(); refreshPOIs(); bindEvents();
    resetView(); cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z;
    setActive(true);
  }

  window.NDMap = { init, setActive, refreshPOIs, focusDistrict, focusPOI, zoomBy, resetView, setFilter, clearSelection };
})();
