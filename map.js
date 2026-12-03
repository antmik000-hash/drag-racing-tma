(() => {
  'use strict';

  const W = 1480, H = 1040;
  const K = W / 1800, KY = H / 1240;

  let canvas = null, ctx = null, baseCanvas = null;
  let hooks = {};
  let active = true, lowQuality = false, rafId = 0, lastT = performance.now(), animT = 0, forceDraw = true;

  const cam = { x: W * 0.49, y: H * 0.49, z: 0.72 };
  const tgt = { x: W * 0.49, y: H * 0.49, z: 0.72 };
  const vel = { x: 0, y: 0 };

  let pois = [], selectedId = null, activeFilter = 'all';
  const pointers = new Map();
  let dragMoved = 0, prevPinchDist = 0, prevPinchMid = null;
  const traffic = [], landmarks = [], dynTrees = [], fogWisps = [], edgeClouds = [];

  function hs(n) { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); }
  function rrect(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    c.beginPath(); c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr); c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr); c.arcTo(x, y, x + w, y, rr); c.closePath();
  }

  function sampleSpline(pts, segs = 10) {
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

  const ROADS_RAW = [
    { type: 'hwy', pts: [[180, 965], [305, 925], [445, 985], [620, 1065], [765, 1025], [882, 1055], [1035, 1030], [1185, 955], [1345, 900], [1470, 775], [1515, 625], [1455, 480], [1500, 355], [1440, 275]] },
    { type: 'hwy', pts: [[320, 290], [450, 180], [620, 215], [750, 160], [864, 235], [1040, 175], [1220, 230], [1345, 200], [1440, 275]] },
    { type: 'hwy', pts: [[864, 235], [820, 345], [918, 445], [882, 620], [830, 755], [925, 895], [882, 1055]] },
    { type: 'main', pts: [[585, 440], [720, 360], [895, 385], [1085, 415], [1195, 535], [1165, 685], [1045, 830], [835, 805], [665, 840], [560, 695], [610, 550], [585, 440]] },
    { type: 'main', pts: [[480, 490], [585, 515], [725, 495], [810, 575], [882, 620], [1025, 585], [1185, 645], [1340, 595], [1480, 620]] },
    { type: 'serp', pts: [[320, 290], [210, 325], [375, 360], [235, 405], [405, 440], [285, 475], [480, 490]] },
    { type: 'main', pts: [[480, 490], [340, 565], [415, 665], [295, 755], [375, 845], [320, 910], [380, 945]] },
    { type: 'main', pts: [[882, 620], [995, 705], [1085, 690], [1195, 795], [1265, 875], [1332, 915]] },
    { type: 'main', pts: [[882, 620], [1015, 505], [1135, 485], [1225, 380], [1345, 345], [1440, 275]] },
    { type: 'alley', pts: [[480, 490], [565, 365], [685, 355], [765, 275], [864, 235]] },
    { type: 'alley', pts: [[380, 945], [515, 870], [625, 900], [740, 765], [882, 620]] }
  ];
  const ROADS = ROADS_RAW.map(r => ({ ...r, curve: sampleSpline(r.pts, r.type === 'serp' ? 11 : 8) }));

  const ROUNDABOUTS = [
    { x: 882 * K, y: 620 * KY, r: 34 },
    { x: 480 * K, y: 490 * KY, r: 23 },
    { x: 1185 * K, y: 645 * KY, r: 21 },
    { x: 864 * K, y: 235 * KY, r: 21 },
    { x: 380 * K, y: 945 * KY, r: 20 }
  ];

  function initTrafficAndFog() {
    traffic.length = 0;
    for (let i = 0; i < 34; i++) {
      const roadIdx = i % ROADS.length, road = ROADS[roadIdx];
      traffic.push({
        roadIdx, t: Math.random() * Math.max(1, road.curve.length - 1),
        dir: i % 2 === 0 ? 1 : -1,
        spd: (road.type === 'hwy' ? 2.2 : 1.5) * (0.75 + Math.random() * 0.5)
      });
    }
    fogWisps.length = 0;
    for (let i = 0; i < 32; i++) {
      fogWisps.push({
        ang: (i / 32) * Math.PI * 2,
        radMul: 0.40 + hs(i * 3.7) * 0.72,
        sz: 68 + hs(i * 7.1) * 64,
        spd: (i % 2 === 0 ? 1 : -1) * (0.12 + hs(i * 5.3) * 0.14),
        phase: hs(i * 11.3) * 6.28
      });
    }

    // Облака мягкого тумана, охватывающие весь периметр глобальной карты
    edgeClouds.length = 0;
    const perimCnt = 44;
    for (let i = 0; i < perimCnt; i++) {
      const t = i / perimCnt;
      let bx, by;
      if (t < 0.25) { bx = (t / 0.25) * W; by = 24 + hs(i * 4.1) * 58; }
      else if (t < 0.50) { bx = W - 26 - hs(i * 5.3) * 70; by = ((t - 0.25) / 0.25) * H; }
      else if (t < 0.75) { bx = (1 - (t - 0.50) / 0.25) * W; by = H - 24 - hs(i * 6.7) * 68; }
      else { bx = 24 + hs(i * 7.9) * 66; by = (1 - (t - 0.75) / 0.25) * H; }
      edgeClouds.push({
        bx, by,
        r: 135 + hs(i * 9.1) * 115,
        ampX: 16 + hs(i * 3.3) * 26,
        ampY: 12 + hs(i * 8.2) * 22,
        spd: 0.16 + hs(i * 2.7) * 0.18,
        phase: hs(i * 13.7) * 6.28,
        cool: i % 3 === 0
      });
    }
  }

  function isDistrictUnlocked(d, S) {
    if (!d) return true;
    const ep = S?.storyEp || 0;
    return ep >= (d.unlockEp || 0);
  }

  function draw25DBuilding(c, x, y, w, h, wallCol, roofCol, dx, dy, seed, withWin, kind = 'std') {
    const rx = x + dx, ry = y + dy;
    c.fillStyle = 'rgba(3,5,10,0.46)';
    c.beginPath();
    c.moveTo(x + 4, y + h); c.lineTo(x + w + 7, y + h + 7);
    c.lineTo(x + w + 7, y + 5); c.lineTo(x + w, y); c.lineTo(x, y + h);
    c.closePath(); c.fill();

    const drawWall = (x1, y1, x2, y2, x3, y3, x4, y4, shade) => {
      c.fillStyle = shade;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill();
      if (!withWin) return;
      c.fillStyle = kind === 'glass' ? '#9fd2ff' : '#ffe0a3';
      const rows = kind === 'glass' ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const vr = (r + 0.5) / rows;
        for (let cl = 0; cl < 4; cl++) {
          if (hs(seed * 13 + r * 7 + cl * 5) < 0.42) continue;
          const vc = (cl + 0.5) / 4;
          const wx = (x1 + (x2 - x1) * vc) * (1 - vr) + (x4 + (x3 - x4) * vc) * vr;
          const wy = (y1 + (y2 - y1) * vc) * (1 - vr) + (y4 + (y3 - y4) * vc) * vr;
          c.fillRect(wx - 1.5, wy - 1.2, 3, 2.2);
        }
      }
    };

    if (dy < 0) drawWall(x, y + h, x + w, y + h, rx + w, ry + h, rx, ry + h, wallCol[0]);
    if (dy > 0) drawWall(x, y, x + w, y, rx + w, ry, rx, ry, wallCol[1]);
    if (dx < 0) drawWall(x + w, y, x + w, y + h, rx + w, ry + h, rx + w, ry, wallCol[1]);
    if (dx > 0) drawWall(x, y, x, y + h, rx, ry + h, rx, ry, wallCol[0]);

    c.fillStyle = roofCol; c.fillRect(rx, ry, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 1; c.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1);
    if (w > 20 && h > 16) {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(rx + 3, ry + 3, w - 6, h - 6);
      if (kind === 'villa') { c.fillStyle = '#38a3d9'; c.fillRect(x + w + 3, y + 3, 10, Math.max(7, h - 6)); }
      else { c.fillStyle = '#434d63'; c.fillRect(rx + 6, ry + 6, Math.min(10, w * 0.28), Math.min(7, h * 0.25)); }
    }
  }

  function draw25DTree(c, x, y, r, type, dx, dy) {
    c.fillStyle = 'rgba(3,5,10,0.42)';
    c.beginPath(); c.ellipse(x + 4, y + 4, r * 1.05, r * 0.8, 0, 0, Math.PI * 2); c.fill();

    const tx = x + dx, ty = y + dy;
    c.strokeStyle = type === 'palm' ? '#6e5842' : '#4a3528';
    c.lineWidth = Math.max(1.8, r * 0.3);
    c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke();

    if (type === 'pine') {
      c.fillStyle = '#183b29'; c.beginPath(); c.arc(x + dx * 0.55, y + dy * 0.55, r * 1.05, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#255c3e'; c.beginPath(); c.arc(tx, ty, r * 0.76, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3b8259'; c.beginPath(); c.arc(tx + dx * 0.2, ty + dy * 0.2, r * 0.42, 0, Math.PI * 2); c.fill();
    } else if (type === 'palm') {
      c.strokeStyle = '#2c6b42'; c.lineWidth = Math.max(2, r * 0.26); c.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 2 / 5 + 0.3;
        c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + Math.cos(a) * r * 1.25, ty + Math.sin(a) * r * 1.25); c.stroke();
      }
      c.fillStyle = '#489962'; c.beginPath(); c.arc(tx, ty, r * 0.32, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = '#1c4230'; c.beginPath(); c.arc(tx, ty, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2d6346'; c.beginPath(); c.arc(tx - r * 0.2, ty - r * 0.2, r * 0.68, 0, Math.PI * 2); c.fill();
    }
  }

  function buildBaseMap() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { alpha: false });
    const DIST = window.NDData?.DIST || [];

    x.fillStyle = '#060a13'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(84,138,194,0.12)'; x.lineWidth = 1.5;
    for (let r = 1; r <= 4; r++) {
      x.beginPath();
      x.moveTo(0, H - 120 + r * 24);
      x.quadraticCurveTo(W * 0.48, H - 35 + r * 20, W - 24, H * 0.24 + r * 20);
      x.stroke();
    }

    const landPath = (ox, oy) => {
      x.beginPath();
      x.moveTo(ox, oy); x.lineTo(W - 128 + ox, oy);
      x.bezierCurveTo(W - 64 + ox, 118 + oy, W - 98 + ox, 275 + oy, W - 142 + ox, 392 + oy);
      x.bezierCurveTo(W - 86 + ox, 520 + oy, W - 130 + ox, 656 + oy, W - 238 + ox, 772 + oy);
      x.bezierCurveTo(W * 0.74 + ox, H * 0.92 + oy, W * 0.60 + ox, H * 0.96 + oy, W * 0.48 + ox, H * 0.95 + oy);
      x.bezierCurveTo(W * 0.35 + ox, H * 0.94 + oy, W * 0.28 + ox, H * 0.89 + oy, W * 0.20 + ox, H * 0.90 + oy);
      x.bezierCurveTo(W * 0.11 + ox, H * 0.91 + oy, W * 0.05 + ox, H * 0.83 + oy, 40 + ox, H * 0.72 + oy);
      x.bezierCurveTo(12 + ox, H * 0.62 + oy, 28 + ox, H * 0.46 + oy, ox, H * 0.38 + oy);
      x.closePath();
    };
    landPath(0, 10); x.fillStyle = '#090d17'; x.fill();
    landPath(0, 4); x.fillStyle = '#243045'; x.fill();
    landPath(0, 0); x.fillStyle = '#141925'; x.fill();
    x.strokeStyle = 'rgba(120,174,228,0.34)'; x.lineWidth = 2.6; x.stroke();

    for (let k = 4; k >= 1; k--) {
      x.fillStyle = k % 2 ? 'rgba(34,62,48,0.24)' : 'rgba(26,48,38,0.28)';
      x.beginPath(); x.ellipse(260, 245, 58 * k, 36 * k, -0.32, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(72,188,124,0.18)'; x.lineWidth = 1.2; x.stroke();
    }

    DIST.forEach(d => {
      const dx = d.mapX * W, dy = d.mapY * H, rad = d.id === 'center' ? 195 : 150;
      x.fillStyle = d.col + '16'; x.beginPath(); x.arc(dx, dy, rad, 0, Math.PI * 2); x.fill();
      x.fillStyle = d.col + '1e'; x.beginPath(); x.arc(dx, dy, rad * 0.56, 0, Math.PI * 2); x.fill();
    });

    // Аэропорт
    x.save(); x.translate(1465 * K, 275 * KY); x.rotate(-0.32);
    x.fillStyle = '#0c0f16'; x.fillRect(-124, -22, 248, 46);
    x.fillStyle = '#252c3b'; x.fillRect(-120, -20, 240, 40);
    x.strokeStyle = '#53607a'; x.lineWidth = 1.6; x.strokeRect(-120, -20, 240, 40);
    x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 1.6; x.setLineDash([12, 10]);
    x.beginPath(); x.moveTo(-104, 0); x.lineTo(104, 0); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#3d475e'; rrect(x, -64, -48, 48, 22, 5); x.fill(); rrect(x, 8, -48, 54, 22, 5); x.fill();
    x.restore();

    // Порт
    for (let k = 0; k < 5; k++) {
      const px = (210 + k * 46) * K, py = (955 + (k % 2) * 14) * KY;
      x.fillStyle = '#0a0e18'; x.fillRect(px + 3, py + 4, 22, 56);
      x.fillStyle = '#2c364a'; x.fillRect(px, py, 22, 54);
      draw25DBuilding(x, px + 4, py + 7, 14, 15, k % 2 ? ['#8a2e38', '#5e1d25'] : ['#295a8a', '#1b3e61'], k % 2 ? '#a83c48' : '#3a75ad', -2.5, -4, k + 5, false);
      draw25DBuilding(x, px + 4, py + 27, 14, 14, ['#b88324', '#7d5614'], '#d49d35', -2.5, -4, k + 9, false);
    }

    // Яхты у побережья
    for (let k = 0; k < 3; k++) {
      const yx = W - 92 + (k % 2) * 20, yy = 495 + k * 34;
      x.fillStyle = '#2d394f'; x.fillRect(yx - 22, yy + 4, 25, 4);
      x.fillStyle = '#eef4fc';
      x.beginPath(); x.moveTo(yx + 16, yy + 5); x.lineTo(yx, yy); x.lineTo(yx - 4, yy + 5); x.lineTo(yx, yy + 11); x.closePath(); x.fill();
    }

    // Подпольная Арена
    x.save(); x.translate(882 * K, 1055 * KY);
    x.fillStyle = '#2b1a24'; rrect(x, -92, -26, 184, 52, 8); x.fill();
    x.strokeStyle = 'rgba(201,52,70,0.75)'; x.lineWidth = 2.2; x.stroke();
    x.fillStyle = '#141720'; x.fillRect(-78, -10, 156, 20);
    x.strokeStyle = '#e8ba4a'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(-72, 0); x.lineTo(72, 0); x.stroke();
    x.restore();

    const strokeCurve = (curve, oy = 0) => {
      if (curve.length < 2) return;
      x.beginPath(); curve.forEach(([px, py], idx) => (idx === 0 ? x.moveTo(px, py + oy) : x.lineTo(px, py + oy))); x.stroke();
    };
    x.lineCap = 'round'; x.lineJoin = 'round';
    ROADS.forEach(r => { x.strokeStyle = '#06080e'; x.lineWidth = r.type === 'hwy' ? 22 : (r.type === 'main' ? 17 : (r.type === 'serp' ? 15 : 11)); strokeCurve(r.curve, 3); });
    ROADS.forEach(r => { x.strokeStyle = r.type === 'serp' ? '#49545c' : '#4a546b'; x.lineWidth = r.type === 'hwy' ? 19.5 : (r.type === 'main' ? 14 : (r.type === 'serp' ? 12.5 : 8.8)); strokeCurve(r.curve, -1.5); });
    ROADS.forEach(r => { x.strokeStyle = '#141824'; x.lineWidth = r.type === 'hwy' ? 16 : (r.type === 'main' ? 11 : (r.type === 'serp' ? 9.6 : 6.6)); strokeCurve(r.curve, 0); });
    ROADS.forEach(r => { x.strokeStyle = r.type === 'hwy' ? '#2c3448' : (r.type === 'main' ? '#242b3c' : (r.type === 'serp' ? '#2a333d' : '#1d2330')); x.lineWidth = r.type === 'hwy' ? 14 : (r.type === 'main' ? 9.2 : (r.type === 'serp' ? 8 : 5)); strokeCurve(r.curve, 0); });

    x.lineCap = 'butt';
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      x.strokeStyle = r.type === 'hwy' ? 'rgba(232,186,74,0.58)' : 'rgba(222,230,245,0.3)';
      x.lineWidth = r.type === 'hwy' ? 1.8 : 1.3; x.setLineDash([10, 9]); strokeCurve(r.curve, 0);
    });
    x.setLineDash([]);

    ROUNDABOUTS.forEach(rb => {
      x.fillStyle = '#070a10'; x.beginPath(); x.arc(rb.x, rb.y + 3, rb.r + 4, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#4a546b'; x.beginPath(); x.arc(rb.x, rb.y - 1.5, rb.r + 2.5, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#2c3448'; x.beginPath(); x.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#171d2b'; x.beginPath(); x.arc(rb.x, rb.y, rb.r - 11, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#53607a'; x.lineWidth = 1.6; x.stroke();
    });

    const wallBrick = ['#6e3b34', '#4d2824'], wallSlate = ['#384357', '#262e3d'];
    const wallWarm = ['#6b4c3a', '#4a3427'], wallGlass = ['#2e4766', '#1e3047'], wallVilla = ['#b8b2a6', '#8a8378'];
    const placeCluster = (cx, cy, count, minR, maxR, palList, seed, kind = 'std') => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + hs(i * 4.7 + seed) * 0.45;
        const r = minR + hs(i * 9.3 + seed) * (maxR - minR);
        const bx = cx * K + Math.cos(a) * r * K, by = cy * KY + Math.sin(a) * r * KY * 0.82;
        const bw = 16 + Math.floor(hs(i * 5.1 + seed) * 22), bh = 13 + Math.floor(hs(i * 8.3 + seed) * 18);
        const wPal = palList[i % palList.length];
        const roofC = kind === 'villa' ? '#7a3c36' : (wPal === wallBrick ? '#33282b' : '#252c3b');
        draw25DBuilding(x, bx - bw * 0.5, by - bh * 0.5, bw, bh, wPal, roofC, -4.5, -7.5, i + seed * 31, true, kind);
      }
    };
    placeCluster(882, 580, 22, 76, 225, [wallSlate, wallBrick, wallGlass], 1, 'glass');
    placeCluster(864, 235, 12, 58, 148, [wallWarm, wallSlate], 7, 'std');
    placeCluster(1332, 900, 12, 58, 138, [wallBrick, wallSlate], 13, 'std');
    placeCluster(1485, 620, 10, 58, 128, [wallVilla, wallGlass], 19, 'villa');
    placeCluster(380, 935, 10, 58, 128, [wallBrick, wallWarm], 25, 'std');

    const plantForest = (cx, cy, count, minR, maxR, type, seed) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + hs(i * 6.1 + seed) * 0.6;
        const dist = minR + hs(i * 8.7 + seed) * (maxR - minR);
        const tx = cx * K + Math.cos(a) * dist * K, ty = cy * KY + Math.sin(a) * dist * KY * 0.82;
        const rad = 6 + hs(i * 3.3 + seed) * 4;
        draw25DTree(x, tx, ty, rad, type, -3.2, -6);
      }
    };
    plantForest(310, 290, 24, 42, 165, 'pine', 41);
    plantForest(1485, 590, 12, 46, 135, 'palm', 63);
    plantForest(760, 620, 8, 25, 75, 'oak', 74);

    landmarks.length = 0;
    [
      { x: 862, y: 598, w: 40, h: 40, hMul: 0.13, wall: wallGlass, roof: '#273147', kind: 'glass', beacon: true },
      { x: 755, y: 482, w: 42, h: 34, hMul: 0.10, wall: wallSlate, roof: '#222938', kind: 'std' },
      { x: 965, y: 480, w: 38, h: 42, hMul: 0.11, wall: wallBrick, roof: '#362629', kind: 'std' },
      { x: 680, y: 745, w: 50, h: 34, hMul: 0.10, wall: wallBrick, roof: '#3d2828', kind: 'std' },
      { x: 1410, y: 200, w: 28, h: 28, hMul: 0.12, wall: wallGlass, roof: '#2c3d57', kind: 'glass', beacon: true },
      { x: 1425, y: 538, w: 42, h: 36, hMul: 0.12, wall: wallVilla, roof: '#7a3c36', kind: 'villa', beacon: true },
      { x: 830, y: 150, w: 46, h: 30, hMul: 0.09, wall: wallWarm, roof: '#382f2b', kind: 'std' }
    ].forEach((lm, idx) => landmarks.push({
      x: lm.x * K, y: lm.y * KY, w: lm.w * K, h: lm.h * KY,
      hMul: lm.hMul, wall: lm.wall, roof: lm.roof, kind: lm.kind, beacon: lm.beacon, seed: 100 + idx * 17
    }));

    dynTrees.length = 0;
    [
      { x: 250, y: 240, r: 11, type: 'pine' }, { x: 365, y: 335, r: 10, type: 'pine' },
      { x: 1530, y: 545, r: 11, type: 'palm' }, { x: 1440, y: 670, r: 10, type: 'palm' }
    ].forEach(dt => dynTrees.push({ x: dt.x * K, y: dt.y * KY, r: dt.r, type: dt.type }));

    return c;
  }

  // ===== МЯГКИЙ АТМОСФЕРНЫЙ ТУМАН ПО ВСЕЙ ГРАНИЦЕ КАРТЫ (БЕЗ РЕЗКИХ ОБРЫВОВ) =====
  function drawBorderFogWorld(c) {
    const pad = 210;
    const edgeCol = '#060a13';

    // 4 плавных градиента вдоль краёв мира
    const gTop = c.createLinearGradient(0, -40, 0, pad);
    gTop.addColorStop(0, edgeCol);
    gTop.addColorStop(0.45, 'rgba(6, 10, 19, 0.88)');
    gTop.addColorStop(0.78, 'rgba(13, 21, 38, 0.36)');
    gTop.addColorStop(1, 'rgba(13, 21, 38, 0)');
    c.fillStyle = gTop;
    c.fillRect(-260, -260, W + 520, pad + 260);

    const gBot = c.createLinearGradient(0, H + 40, 0, H - pad);
    gBot.addColorStop(0, edgeCol);
    gBot.addColorStop(0.45, 'rgba(6, 10, 19, 0.88)');
    gBot.addColorStop(0.78, 'rgba(13, 21, 38, 0.36)');
    gBot.addColorStop(1, 'rgba(13, 21, 38, 0)');
    c.fillStyle = gBot;
    c.fillRect(-260, H - pad, W + 520, pad + 260);

    const gLeft = c.createLinearGradient(-40, 0, pad, 0);
    gLeft.addColorStop(0, edgeCol);
    gLeft.addColorStop(0.45, 'rgba(6, 10, 19, 0.88)');
    gLeft.addColorStop(0.78, 'rgba(13, 21, 38, 0.36)');
    gLeft.addColorStop(1, 'rgba(13, 21, 38, 0)');
    c.fillStyle = gLeft;
    c.fillRect(-260, -260, pad + 260, H + 520);

    const gRight = c.createLinearGradient(W + 40, 0, W - pad, 0);
    gRight.addColorStop(0, edgeCol);
    gRight.addColorStop(0.45, 'rgba(6, 10, 19, 0.88)');
    gRight.addColorStop(0.78, 'rgba(13, 21, 38, 0.36)');
    gRight.addColorStop(1, 'rgba(13, 21, 38, 0)');
    c.fillStyle = gRight;
    c.fillRect(W - pad, -260, pad + 260, H + 520);

    // Плывущие клубы тумана по периметру
    if (!lowQuality) {
      for (const cl of edgeClouds) {
        const cx = cl.bx + Math.sin(animT * cl.spd + cl.phase) * cl.ampX;
        const cy = cl.by + Math.cos(animT * cl.spd * 0.85 + cl.phase) * cl.ampY;
        const g = c.createRadialGradient(cx, cy, cl.r * 0.12, cx, cy, cl.r);
        if (cl.cool) {
          g.addColorStop(0, 'rgba(34, 52, 82, 0.36)');
          g.addColorStop(0.55, 'rgba(14, 22, 38, 0.22)');
          g.addColorStop(1, 'rgba(6, 10, 19, 0)');
        } else {
          g.addColorStop(0, 'rgba(18, 28, 48, 0.56)');
          g.addColorStop(0.6, 'rgba(9, 14, 26, 0.28)');
          g.addColorStop(1, 'rgba(6, 10, 19, 0)');
        }
        c.fillStyle = g;
        c.beginPath(); c.arc(cx, cy, cl.r, 0, Math.PI * 2); c.fill();
      }
    }
  }

  function drawScreenAtmosphere(c, vw, vh) {
    const rOut = Math.max(vw, vh) * 0.78;
    const vg = c.createRadialGradient(vw * 0.5, vh * 0.5, rOut * 0.45, vw * 0.5, vh * 0.5, rOut);
    vg.addColorStop(0, 'rgba(6, 10, 19, 0)');
    vg.addColorStop(0.75, 'rgba(6, 10, 19, 0.24)');
    vg.addColorStop(1, 'rgba(5, 8, 16, 0.76)');
    c.fillStyle = vg;
    c.fillRect(0, 0, vw, vh);
  }

  // ===== КРАСИВЫЙ ТУМАН ВОЙНЫ НАД НЕОТКРЫТЫМИ ПО СЮЖЕТУ РАЙОНАМИ =====
  function drawFogOfWar(c, S, DIST, vw, vh) {
    if (!DIST || !DIST.length) return;
    c.save();
    DIST.forEach((d, k) => {
      if (isDistrictUnlocked(d, S)) return;
      const [sx, sy] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      const baseR = (k === 7 ? 255 : 235) * cam.z;
      if (sx + baseR < -100 || sx - baseR > vw + 100 || sy + baseR < -100 || sy - baseR > vh + 100) return;

      const g = c.createRadialGradient(sx, sy, baseR * 0.12, sx, sy, baseR);
      g.addColorStop(0, 'rgba(8, 12, 22, 0.96)');
      g.addColorStop(0.55, 'rgba(13, 20, 36, 0.90)');
      g.addColorStop(0.82, 'rgba(22, 34, 58, 0.52)');
      g.addColorStop(1, 'rgba(22, 34, 58, 0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(sx, sy, baseR, 0, Math.PI * 2); c.fill();

      if (!lowQuality) {
        for (let i = 0; i < 14; i++) {
          const fw = fogWisps[(i + k * 5) % fogWisps.length];
          const a = fw.ang + animT * fw.spd;
          const dist = baseR * (0.30 + 0.38 * Math.sin(animT * 0.36 + fw.phase));
          const wx = sx + Math.cos(a) * dist;
          const wy = sy + Math.sin(a) * dist * 0.85;
          const wr = fw.sz * cam.z * (0.85 + 0.18 * Math.cos(animT * 0.65 + fw.phase));
          const wg = c.createRadialGradient(wx, wy, wr * 0.08, wx, wy, wr);
          wg.addColorStop(0, 'rgba(62, 86, 126, 0.32)');
          wg.addColorStop(0.60, 'rgba(24, 36, 58, 0.18)');
          wg.addColorStop(1, 'rgba(24, 36, 58, 0)');
          c.fillStyle = wg;
          c.beginPath(); c.arc(wx, wy, wr, 0, Math.PI * 2); c.fill();
        }
      }

      const lbl = `ТУМАН · МИССИЯ ${d.unlockEp + 1}`;
      c.font = '700 9.5px "JetBrains Mono",monospace';
      const tw = c.measureText(lbl).width + 24;
      c.fillStyle = 'rgba(10, 14, 24, 0.92)';
      rrect(c, sx - tw * 0.5, sy - 12, tw, 24, 6); c.fill();
      c.strokeStyle = '#52658a'; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = '#c4d0e6'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(lbl, sx, sy + 1);
    });
    c.restore();
  }

  function refreshPOIs() {
    const S = hooks.getState?.();
    const { DIST, BOSSES, ORDER_POOL, STORY_EPISODES, CARS } = window.NDData || {};
    if (!S || !DIST || !BOSSES) return;
    const list = [], defeated = S.bossDef || {};
    const carCount = (CARS || []).filter(c => !c.bike).length || 91;

    list.push({ id: 'poi_garage', kind: 'garage', cat: 'place', x: 785 * K, y: 565 * KY, col: '#d99a38', title: 'Главный Гараж', sub: 'Тюнинг, диски, винилы, КПП и наклейки', dk: 0 });
    list.push({ id: 'poi_shop', kind: 'shop', cat: 'place', x: 985 * K, y: 565 * KY, col: '#52a5e0', title: 'Автосалон и Порт', sub: `${carCount} авто · Контейнеры и кейсы`, dk: 0 });
    list.push({ id: 'poi_online', kind: 'online', cat: 'race', x: 1225 * K, y: 830 * KY, col: '#3fb977', title: 'Онлайн-лига', sub: 'Автоподбор соперников и комнаты', dk: 3 });

    const curEpIdx = S.storyEp || 0;
    if (STORY_EPISODES && curEpIdx < STORY_EPISODES.length) {
      const ep = STORY_EPISODES[curEpIdx], ed = DIST[ep.race.dk] || DIST[0];
      list.push({
        id: 'poi_story', kind: 'story', cat: 'boss',
        x: ed.mapX * W + 64, y: ed.mapY * H - 46, col: '#e8ba4a',
        title: 'СЮЖЕТ: ' + ep.title, sub: `Награда $${ep.pay.toLocaleString('en-US')} · ${ed.n}`,
        dk: ep.race.dk, storyEp: ep, isNext: true, locked: S.rep < ep.reqRep, reqRep: ep.reqRep
      });
    }

    DIST.forEach((d, k) => {
      if (!isDistrictUnlocked(d, S)) return;
      list.push({
        id: 'poi_race_' + k, kind: 'race', cat: 'race',
        x: d.mapX * W + (k === 0 ? 74 : 54), y: d.mapY * H + (k === 0 ? 54 : 42),
        col: d.col, title: d.full, sub: `${d.dist}м · ×${d.payMul} доход · ${d.surface}`,
        dk: k, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    const nextGlobalBoss = BOSSES.find(b => !defeated[b.id]);
    const shownPerDist = {};
    BOSSES.forEach(b => {
      if (defeated[b.id] || shownPerDist[b.distIdx]) return;
      const d = DIST[b.distIdx];
      if (!isDistrictUnlocked(d, S)) return;
      shownPerDist[b.distIdx] = true;
      const isNext = nextGlobalBoss && nextGlobalBoss.id === b.id;
      list.push({
        id: 'poi_boss_' + b.rank, kind: 'boss', cat: 'boss',
        x: d.mapX * W - 66, y: d.mapY * H - 46, col: isNext ? '#c93446' : '#9e2634',
        title: `#${b.rank} ${b.name} «${b.nick}»`, sub: `${b.challenge} · ${b.hp} л.с. · $${b.prize.toLocaleString('en-US')}`,
        dk: b.distIdx, boss: b, isNext, locked: S.rep < b.repReq, reqRep: b.repReq
      });
    });

    [ORDER_POOL[0], ORDER_POOL[2], ORDER_POOL[4], ORDER_POOL[7]].forEach((ord, idx) => {
      if (!ord) return;
      const d = DIST[ord.dk] || DIST[0];
      if (!isDistrictUnlocked(d, S)) return;
      list.push({
        id: 'poi_ord_' + ord.id, kind: 'order', cat: 'order',
        x: d.mapX * W - 66, y: d.mapY * H + 46 + (idx % 2) * 10,
        col: '#d99a38', title: ord.title, sub: `${ord.route} · $${ord.pay.toLocaleString('en-US')}`,
        dk: ord.dk, order: ord, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    for (let iter = 0; iter < 5; iter++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 56) {
            const push = (56 - dist) * 0.5;
            a.x -= (dx / dist) * push; a.y -= (dy / dist) * push;
            b.x += (dx / dist) * push; b.y += (dy / dist) * push;
          }
        }
        DIST.forEach(d => {
          const lx = d.mapX * W, ly = d.mapY * H + 18, dx = list[i].x - lx, dy = list[i].y - ly, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 44) { const push = (44 - dist) * 0.55; list[i].x += (dx / dist) * push; list[i].y += (dy / dist) * push; }
        });
        list[i].x = Math.max(96, Math.min(W - 96, list[i].x));
        list[i].y = Math.max(82, Math.min(H - 82, list[i].y));
      }
    }
    pois = list;
    forceDraw = true;
  }

  function getOnlineMapPlayers() {
    const onl = hooks.getOnline?.();
    const DIST = window.NDData?.DIST || [];
    if (!onl || !Array.isArray(onl.players) || !DIST.length) return [];
    const out = [];
    onl.players.forEach((p, idx) => {
      const d = DIST[p.loc || 0] || DIST[0];
      const isMe = p.id === onl.myId;
      const ang = (idx * 2.399) + (p.loc || 0);
      const rad = isMe ? 0 : (28 + (idx % 3) * 14);
      const wx = Number.isFinite(p.mx) ? p.mx * W : (d.mapX * W + Math.cos(ang) * rad);
      const wy = Number.isFinite(p.my) ? p.my * H : (d.mapY * H - 12 + Math.sin(ang) * rad);
      out.push({ ...p, wx, wy, isMe });
    });
    return out;
  }

  function drawPinIcon(c, kind, x, y, sc, col) {
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
    if (kind === 'garage') { c.beginPath(); c.moveTo(-7, 1); c.lineTo(0, -6); c.lineTo(7, 1); c.lineTo(7, 7); c.lineTo(-7, 7); c.closePath(); c.stroke(); c.fillRect(-3, 2, 6, 5); }
    else if (kind === 'shop') { c.beginPath(); c.moveTo(-8, 2); c.lineTo(-5, -4); c.lineTo(5, -4); c.lineTo(8, 2); c.lineTo(8, 6); c.lineTo(-8, 6); c.closePath(); c.stroke(); c.beginPath(); c.arc(-4.5, 6, 2, 0, 7); c.arc(4.5, 6, 2, 0, 7); c.fill(); }
    else if (kind === 'boss') { c.beginPath(); c.moveTo(-7, 5); c.lineTo(-8, -4); c.lineTo(-3, 0); c.lineTo(0, -6); c.lineTo(3, 0); c.lineTo(8, -4); c.lineTo(7, 5); c.closePath(); c.fill(); }
    else if (kind === 'story') { c.beginPath(); for (let k = 0; k < 5; k++) { const a1 = -Math.PI / 2 + k * Math.PI * 2 / 5, a2 = a1 + Math.PI / 5; c[k ? 'lineTo' : 'moveTo'](Math.cos(a1) * 7.5, Math.sin(a1) * 7.5); c.lineTo(Math.cos(a2) * 3.4, Math.sin(a2) * 3.4); } c.closePath(); c.fill(); }
    else if (kind === 'race') { c.beginPath(); c.moveTo(-5, 7); c.lineTo(-5, -6); c.lineTo(6, -6); c.lineTo(3, -2); c.lineTo(6, 2); c.lineTo(-5, 2); c.stroke(); }
    else if (kind === 'order') { c.strokeRect(-7, -3, 14, 10); c.beginPath(); c.moveTo(-3, -3); c.lineTo(-3, -6); c.lineTo(3, -6); c.lineTo(3, -3); c.stroke(); }
    else if (kind === 'online') { c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.stroke(); c.beginPath(); c.moveTo(-6.5, 0); c.lineTo(6.5, 0); c.moveTo(0, -6.5); c.lineTo(0, 6.5); c.stroke(); }
    c.restore();
  }

  function getMinZoom() {
    if (!canvas) return 0.55;
    const vw = canvas.clientWidth || 360, vh = canvas.clientHeight || 640;
    const z = Math.max(vw / W, vh / H) * 0.94;
    return Number.isFinite(z) ? Math.max(0.48, Math.min(1.15, z)) : 0.70;
  }

  function sanitizeCamera() {
    const mz = getMinZoom();
    if (!Number.isFinite(tgt.z) || tgt.z <= 0) tgt.z = Math.max(mz, 0.74);
    if (!Number.isFinite(tgt.x)) tgt.x = W * 0.49;
    if (!Number.isFinite(tgt.y)) tgt.y = H * 0.49;
    tgt.z = Math.max(mz, Math.min(2.6, tgt.z));
    tgt.x = Math.max(145, Math.min(W - 145, tgt.x));
    tgt.y = Math.max(115, Math.min(H - 115, tgt.y));

    if (!Number.isFinite(cam.z) || cam.z <= 0) cam.z = tgt.z;
    if (!Number.isFinite(cam.x)) cam.x = tgt.x;
    if (!Number.isFinite(cam.y)) cam.y = tgt.y;
    if (!Number.isFinite(vel.x)) vel.x = 0;
    if (!Number.isFinite(vel.y)) vel.y = 0;
    vel.x = Math.max(-1100, Math.min(1100, vel.x));
    vel.y = Math.max(-1100, Math.min(1100, vel.y));
  }

  function worldToScreen(wx, wy, vw, vh) { return [(wx - cam.x) * cam.z + vw * 0.5, (wy - cam.y) * cam.z + vh * 0.5]; }

  function render(now) {
    if (!active) { rafId = 0; return; }
    rafId = requestAnimationFrame(render);
    if (!canvas || !ctx) return;

    try {
      const vw = canvas.clientWidth, vh = canvas.clientHeight;
      if (!vw || !vh) return;
      const dpr = Math.min(window.devicePixelRatio || 1, lowQuality ? 1.25 : 2.5);
      const tw = Math.round(vw * dpr), th = Math.round(vh * dpr);
      if (canvas.width !== tw || canvas.height !== th) { canvas.width = tw; canvas.height = th; forceDraw = true; }

      const rawMs = now - lastT;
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
      ctx.fillStyle = '#060a13'; ctx.fillRect(0, 0, vw, vh);

      if (!baseCanvas || baseCanvas.width === 0) baseCanvas = buildBaseMap();

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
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
        ctx.fillStyle = tr.dir > 0 ? 'rgba(255,228,165,0.9)' : 'rgba(220,58,70,0.84)';
        ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, 2.3, 0, Math.PI * 2); ctx.fill();
      }

      if (!lowQuality) {
        for (const lm of landmarks) {
          const bCx = lm.x + lm.w * 0.5, bCy = lm.y + lm.h * 0.5;
          const dx = Math.max(-24, Math.min(24, (bCx - cam.x) * lm.hMul));
          const dy = Math.max(-24, Math.min(24, (bCy - cam.y) * lm.hMul - 6));
          draw25DBuilding(ctx, lm.x, lm.y, lm.w, lm.h, lm.wall, lm.roof, dx, dy, lm.seed, false, lm.kind);
          if (lm.beacon && Math.sin(animT * 3.5 + lm.seed) > 0.25) {
            ctx.fillStyle = '#e04250'; ctx.beginPath(); ctx.arc(lm.x + dx + lm.w * 0.5, lm.y + dy + lm.h * 0.5, 2.2, 0, 7); ctx.fill();
          }
        }
        for (const dt2 of dynTrees) {
          const dx = Math.max(-14, Math.min(14, (dt2.x - cam.x) * 0.055));
          const dy = Math.max(-14, Math.min(14, (dt2.y - cam.y) * 0.055 - 4));
          draw25DTree(ctx, dt2.x, dt2.y, dt2.r, dt2.type, dx, dy);
        }
      }

      // Мягкий затуманенный периметр мира (полностью скрывает жёсткие границы карты)
      drawBorderFogWorld(ctx);
      ctx.restore();

      // Лёгкая атмосферная дымка по краям экрана
      drawScreenAtmosphere(ctx, vw, vh);

      const S = hooks.getState?.() || { rep: 0, storyEp: 0 };
      const byLoc = hooks.getOnline?.()?.byLoc || {};
      const DIST = window.NDData?.DIST || [];

      DIST.forEach((d, k) => {
        if (!isDistrictUnlocked(d, S)) return;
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

      const livePlayers = getOnlineMapPlayers();
      livePlayers.forEach(pl => {
        const [sx, sy] = worldToScreen(pl.wx, pl.wy, vw, vh);
        if (sx < -60 || sx > vw + 60 || sy < -40 || sy > vh + 40) return;
        ctx.save();
        if (pl.isMe) {
          const pulse = (animT * 1.5) % 1;
          ctx.strokeStyle = '#6ee0a0'; ctx.globalAlpha = (1 - pulse) * 0.7; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(sx, sy, 6 + pulse * 12, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#3fb977'; ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(14,18,28,0.94)';
          const tag = (pl.clan ? `[${pl.clan}] ` : '') + String(pl.nick || 'Игрок').slice(0, 10);
          ctx.font = '700 8.5px "JetBrains Mono",monospace';
          const nw = ctx.measureText(tag).width + 16;
          rrect(ctx, sx - nw * 0.5, sy - 22, nw, 15, 4); ctx.fill();
          ctx.strokeStyle = '#52a5e0'; ctx.lineWidth = 1.1; ctx.stroke();
          ctx.fillStyle = '#3fb977'; ctx.beginPath(); ctx.arc(sx - nw * 0.5 + 6, sy - 14.5, 2.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#eef2fa'; ctx.textAlign = 'left'; ctx.fillText(tag, sx - nw * 0.5 + 11, sy - 11.5);

          ctx.fillStyle = '#52a5e0'; ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
        }
        ctx.restore();
      });

      drawFogOfWar(ctx, S, DIST, vw, vh);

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

    const livePlayers = getOnlineMapPlayers();
    for (const pl of livePlayers) {
      if (pl.isMe) continue;
      const [px, py] = worldToScreen(pl.wx, pl.wy, vw, vh);
      if (Math.hypot(sx - px, sy - py) < 28) { selectedId = null; hooks.onSelectPlayer?.(pl); return; }
    }

    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    let hitPoi = null, bestD = 36;
    for (const p of visiblePois) {
      const [px, py] = worldToScreen(p.x, p.y, vw, vh), d = Math.hypot(sx - px, sy - py);
      if (d < bestD) { bestD = d; hitPoi = p; }
    }
    if (hitPoi) { selectedId = hitPoi.id; tgt.x = hitPoi.x; tgt.y = hitPoi.y + 34 / tgt.z; tgt.z = Math.max(tgt.z, 1.15); sanitizeCamera(); forceDraw = true; hooks.onSelectPOI?.(hitPoi); return; }

    const DIST = window.NDData?.DIST || [];
    for (let k = 0; k < DIST.length; k++) {
      const d = DIST[k], [px, py] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      if (Math.hypot(sx - px, sy - (py + 12)) < 54) {
        selectedId = null; focusDistrict(k, 1.2); hooks.onSelectDistrict?.(k, d); return;
      }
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
      const safeZ = Math.max(0.4, cam.z || 1);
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

  function focusDistrict(dk, z = 1.2) { const d = window.NDData?.DIST?.[dk]; if (!d) return; tgt.x = d.mapX * W; tgt.y = d.mapY * H; tgt.z = z; sanitizeCamera(); forceDraw = true; }
  function focusPOI(id, z = 1.3) { const p = pois.find(x => x.id === id); if (!p) return; selectedId = p.id; tgt.x = p.x; tgt.y = p.y + 30 / z; tgt.z = z; sanitizeCamera(); forceDraw = true; }
  function zoomBy(factor) { tgt.z *= factor; sanitizeCamera(); forceDraw = true; }
  function resetView() { tgt.x = W * 0.49; tgt.y = H * 0.49; tgt.z = Math.max(getMinZoom(), 0.74); vel.x = vel.y = 0; sanitizeCamera(); forceDraw = true; }
  function setFilter(f) { activeFilter = f || 'all'; forceDraw = true; }
  function setLowQuality(v) { lowQuality = !!v; forceDraw = true; }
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
    initTrafficAndFog(); refreshPOIs(); bindEvents();
    resetView(); cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z;
    setActive(true);
  }

  window.NDMap = { init, setActive, setLowQuality, refreshPOIs, focusDistrict, focusPOI, zoomBy, resetView, setFilter, clearSelection, isDistrictUnlocked };
})();
