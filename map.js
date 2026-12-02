(() => {
  'use strict';

  const W = 1024, H = 720;
  const K = W / 1800, KY = H / 1240;

  let canvas = null, ctx = null, baseCanvas = null;
  let hooks = {};
  let active = true, lowQuality = false, rafId = 0, lastT = performance.now(), animT = 0, forceDraw = true;

  const cam = { x: W * 0.49, y: H * 0.49, z: 0.96 };
  const tgt = { x: W * 0.49, y: H * 0.49, z: 0.96 };
  const vel = { x: 0, y: 0 };

  let pois = [], selectedId = null, activeFilter = 'all';
  const pointers = new Map();
  let dragMoved = 0, prevPinchDist = 0, prevPinchMid = null;
  const traffic = [], landmarks = [], dynTrees = [], clouds = [];

  function hs(n) { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); }
  function rrect(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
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

  // ===== ИЗВИЛИСТЫЕ ДОРОГИ, ПОВОРОТЫ, СЕРПАНТИНЫ И РАЗВЯЗКИ =====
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
    { x: 882 * K, y: 608 * KY, r: 24 },
    { x: 414 * K, y: 422 * KY, r: 16 },
    { x: 1185 * K, y: 635 * KY, r: 15 },
    { x: 864 * K, y: 198 * KY, r: 15 },
    { x: 360 * K, y: 945 * KY, r: 14 }
  ];

  function initTrafficAndClouds() {
    traffic.length = 0;
    for (let i = 0; i < 30; i++) {
      const roadIdx = i % ROADS.length, road = ROADS[roadIdx];
      traffic.push({
        roadIdx, t: Math.random() * Math.max(1, road.curve.length - 1),
        dir: i % 2 === 0 ? 1 : -1,
        spd: (road.type === 'hwy' ? 1.9 : 1.3) * (0.75 + Math.random() * 0.5)
      });
    }
    clouds.length = 0;
    for (let i = 0; i < 7; i++) {
      clouds.push({
        x: hs(i * 5.3) * W, y: hs(i * 9.7) * H,
        rx: 55 + hs(i * 3.1) * 75, ry: 22 + hs(i * 7.1) * 28,
        vx: 3.5 + hs(i * 2.3) * 4.5
      });
    }
  }

  // ===== 2.5D-ЗДАНИЕ С ОБЪЁМОМ, ТЕНЬЮ, ОКНАМИ И ДЕТАЛЯМИ КРЫШИ =====
  function draw25DBuilding(c, x, y, w, h, wallCol, roofCol, dx, dy, seed, withWin, kind = 'std') {
    const rx = x + dx, ry = y + dy;
    // Падающая тень на землю
    c.fillStyle = 'rgba(3,5,10,0.48)';
    c.beginPath();
    c.moveTo(x + 3, y + h); c.lineTo(x + w + 5, y + h + 5);
    c.lineTo(x + w + 5, y + 4); c.lineTo(x + w, y); c.lineTo(x, y + h);
    c.closePath(); c.fill();

    const drawWall = (x1, y1, x2, y2, x3, y3, x4, y4, shade) => {
      c.fillStyle = shade;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill();
      if (!withWin) return;
      c.fillStyle = kind === 'glass' ? '#9fd2ff' : '#ffe0a3';
      const rows = kind === 'glass' ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const vr = (r + 0.5) / rows;
        for (let cl = 0; cl < 3; cl++) {
          if (hs(seed * 13 + r * 7 + cl * 5) < 0.42) continue;
          const vc = (cl + 0.5) / 3;
          const wx = (x1 + (x2 - x1) * vc) * (1 - vr) + (x4 + (x3 - x4) * vc) * vr;
          const wy = (y1 + (y2 - y1) * vc) * (1 - vr) + (y4 + (y3 - y4) * vc) * vr;
          c.fillRect(wx - 1.1, wy - 0.9, 2.2, 1.8);
        }
      }
    };

    if (dy < 0) drawWall(x, y + h, x + w, y + h, rx + w, ry + h, rx, ry + h, wallCol[0]);
    if (dy > 0) drawWall(x, y, x + w, y, rx + w, ry, rx, ry, wallCol[1]);
    if (dx < 0) drawWall(x + w, y, x + w, y + h, rx + w, ry + h, rx + w, ry, wallCol[1]);
    if (dx > 0) drawWall(x, y, x, y + h, rx, ry + h, rx, ry, wallCol[0]);

    c.fillStyle = roofCol; c.fillRect(rx, ry, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 0.8; c.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1);
    if (w > 14 && h > 12) {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(rx + 2, ry + 2, w - 4, h - 4);
      if (kind === 'villa') {
        // Голубой бассейн рядом с элитной виллой
        c.fillStyle = '#38a3d9'; c.fillRect(x + w + 2, y + 2, 7, Math.max(5, h - 4));
      } else {
        c.fillStyle = '#434d63'; c.fillRect(rx + 4, ry + 4, Math.min(7, w * 0.28), Math.min(5, h * 0.25));
      }
    }
  }

  // ===== 2.5D-ДЕРЕВЬЯ (ХВОЯ, САКУРА, ПАЛЬМА, ПАРКОВЫЙ ДУБ) С ТЕНЬЮ И ОБЪЁМОМ =====
  function draw25DTree(c, x, y, r, type, dx, dy) {
    // Тень на земле
    c.fillStyle = 'rgba(3,5,10,0.42)';
    c.beginPath(); c.ellipse(x + 3, y + 3, r * 1.05, r * 0.8, 0, 0, Math.PI * 2); c.fill();

    // Ствол
    const tx = x + dx, ty = y + dy;
    c.strokeStyle = type === 'palm' ? '#6e5842' : '#4a3528';
    c.lineWidth = Math.max(1.4, r * 0.3);
    c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke();

    if (type === 'sakura') {
      c.fillStyle = '#9c437e'; c.beginPath(); c.arc(tx, ty, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#df7ec0'; c.beginPath(); c.arc(tx - r * 0.22, ty - r * 0.22, r * 0.72, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f7bde5'; c.beginPath(); c.arc(tx - r * 0.3, ty - r * 0.3, r * 0.32, 0, Math.PI * 2); c.fill();
    } else if (type === 'pine') {
      c.fillStyle = '#183b29'; c.beginPath(); c.arc(x + dx * 0.55, y + dy * 0.55, r * 1.05, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#255c3e'; c.beginPath(); c.arc(tx, ty, r * 0.76, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3b8259'; c.beginPath(); c.arc(tx + dx * 0.2, ty + dy * 0.2, r * 0.42, 0, Math.PI * 2); c.fill();
    } else if (type === 'palm') {
      c.strokeStyle = '#2c6b42'; c.lineWidth = Math.max(1.5, r * 0.26); c.lineCap = 'round';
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

  // ===== ПОСТРОЕНИЕ 2.5D БАЗЫ КАРТЫ (9 УНИКАЛЬНЫХ ЛОКАЦИЙ + БОРДЮРЫ + ДЕРЕВЬЯ) =====
  function buildBaseMap() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { alpha: false });
    const DIST = window.NDData?.DIST || [];

    // 1. Глубокий ночной океан и линии глубин
    x.fillStyle = '#060a13'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(84,138,194,0.12)'; x.lineWidth = 1.2;
    for (let r = 1; r <= 4; r++) {
      x.beginPath();
      x.moveTo(0, H - 82 + r * 16);
      x.quadraticCurveTo(W * 0.48, H - 24 + r * 14, W - 18, H * 0.24 + r * 14);
      x.stroke();
    }

    // 2. 2.5D-береговая линия полуострова (подводный край + каменная набережная с высотой)
    const landPath = (ox, oy) => {
      x.beginPath();
      x.moveTo(ox, oy); x.lineTo(W - 88 + ox, oy);
      x.bezierCurveTo(W - 44 + ox, 82 + oy, W - 68 + ox, 190 + oy, W - 98 + ox, 272 + oy);
      x.bezierCurveTo(W - 60 + ox, 360 + oy, W - 90 + ox, 455 + oy, W - 164 + ox, 535 + oy);
      x.bezierCurveTo(W * 0.74 + ox, H * 0.92 + oy, W * 0.60 + ox, H * 0.96 + oy, W * 0.48 + ox, H * 0.95 + oy);
      x.bezierCurveTo(W * 0.35 + ox, H * 0.94 + oy, W * 0.28 + ox, H * 0.89 + oy, W * 0.20 + ox, H * 0.90 + oy);
      x.bezierCurveTo(W * 0.11 + ox, H * 0.91 + oy, W * 0.05 + ox, H * 0.83 + oy, 28 + ox, H * 0.72 + oy);
      x.bezierCurveTo(8 + ox, H * 0.62 + oy, 20 + ox, H * 0.46 + oy, ox, H * 0.38 + oy);
      x.closePath();
    };
    landPath(0, 7); x.fillStyle = '#090d17'; x.fill(); // Тень берега в воде
    landPath(0, 3); x.fillStyle = '#243045'; x.fill(); // Каменная стенка набережной (2.5D высота)
    landPath(0, 0); x.fillStyle = '#141925'; x.fill(); // Основная поверхность суши
    x.strokeStyle = 'rgba(120,174,228,0.34)'; x.lineWidth = 2; x.stroke();

    // Рельефные ступени гор в Загороде (северо-запад)
    for (let k = 4; k >= 1; k--) {
      x.fillStyle = k % 2 ? 'rgba(34,62,48,0.24)' : 'rgba(26,48,38,0.28)';
      x.beginPath(); x.ellipse(120, 110, 36 * k, 23 * k, -0.32, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(72,188,124,0.18)'; x.lineWidth = 1; x.stroke();
    }

    // Цветовая атмосфера 9 районов
    DIST.forEach(d => {
      const dx = d.mapX * W, dy = d.mapY * H, rad = d.id === 'center' ? 132 : 98;
      x.fillStyle = d.col + '16'; x.beginPath(); x.arc(dx, dy, rad, 0, Math.PI * 2); x.fill();
      x.fillStyle = d.col + '1e'; x.beginPath(); x.arc(dx, dy, rad * 0.56, 0, Math.PI * 2); x.fill();
    });

    // === УНИКАЛЬНЫЕ ЗОНЫ КАЖДОГО ИЗ 9 РАЙОНОВ ===
    // 1. Дрифт-зона Сакура: овальный трек с красно-белыми поребриками и следами шин
    x.save(); x.translate(414 * K, 422 * KY); x.rotate(-0.2);
    x.fillStyle = '#1d1c2e'; x.beginPath(); x.ellipse(-20, -14, 48, 28, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#2c3142'; x.lineWidth = 10; x.beginPath(); x.ellipse(-20, -14, 38, 21, 0, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(155,114,242,0.55)'; x.lineWidth = 1.5; x.setLineDash([4, 4]);
    x.beginPath(); x.ellipse(-20, -14, 43, 25, 0, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
    x.restore();

    // 2. Аэропорт: широкая ВПП 09L/27R с рулёжкой и ангарами
    x.save(); x.translate(1465 * K, 275 * KY); x.rotate(-0.32);
    x.fillStyle = '#0c0f16'; x.fillRect(-86, -15, 172, 32);
    x.fillStyle = '#252c3b'; x.fillRect(-84, -14, 168, 28);
    x.strokeStyle = '#53607a'; x.lineWidth = 1.2; x.strokeRect(-84, -14, 168, 28);
    x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 1.3; x.lineCap = 'butt'; x.setLineDash([8, 7]);
    x.beginPath(); x.moveTo(-72, 0); x.lineTo(72, 0); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#3d475e'; rrect(x, -44, -34, 34, 15, 4); x.fill(); rrect(x, 6, -34, 38, 15, 4); x.fill();
    x.restore();

    // 3. Порт: 5 бетонных причалов, краны и 2.5D-контейнеры
    for (let k = 0; k < 5; k++) {
      const px = (210 + k * 46) * K, py = (955 + (k % 2) * 14) * KY;
      x.fillStyle = '#0a0e18'; x.fillRect(px + 2, py + 3, 16, 40);
      x.fillStyle = '#2c364a'; x.fillRect(px, py, 16, 38);
      draw25DBuilding(x, px + 3, py + 5, 10, 11, k % 2 ? ['#8a2e38', '#5e1d25'] : ['#295a8a', '#1b3e61'], k % 2 ? '#a83c48' : '#3a75ad', -1.8, -3, k + 5, false);
      draw25DBuilding(x, px + 3, py + 19, 10, 10, ['#b88324', '#7d5614'], '#d49d35', -1.8, -3, k + 9, false);
    }

    // 4. Элитный район: пристань с белыми яхтами в заливе
    for (let k = 0; k < 3; k++) {
      const yx = W - 64 + (k % 2) * 14, yy = 345 + k * 24;
      x.fillStyle = '#2d394f'; x.fillRect(yx - 16, yy + 3, 18, 3);
      x.fillStyle = '#eef4fc';
      x.beginPath(); x.moveTo(yx + 12, yy + 4); x.lineTo(yx, yy); x.lineTo(yx - 3, yy + 4); x.lineTo(yx, yy + 8); x.closePath(); x.fill();
    }

    // 5. Подпольная Драг-Арена: стрип с трибунами и прожекторами
    x.save(); x.translate(882 * K, 1055 * KY);
    x.fillStyle = '#2b1a24'; rrect(x, -64, -18, 128, 36, 6); x.fill();
    x.strokeStyle = 'rgba(201,52,70,0.75)'; x.lineWidth = 1.6; x.stroke();
    x.fillStyle = '#141720'; x.fillRect(-54, -7, 108, 14);
    x.strokeStyle = '#e8ba4a'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(-50, 0); x.lineTo(50, 0); x.stroke();
    x.restore();

    // 6. Промзона: цилиндрические резервуары
    for (let k = 0; k < 3; k++) {
      const tx = 435 + k * 20, ty = 92 + (k % 2) * 8;
      x.fillStyle = 'rgba(0,0,0,0.45)'; x.beginPath(); x.arc(tx + 2, ty + 3, 7, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#4c5261'; x.beginPath(); x.arc(tx, ty, 6.5, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#6c7487'; x.beginPath(); x.arc(tx - 1.5, ty - 2, 5.5, 0, Math.PI * 2); x.fill();
    }

    // ===== ДОРОГИ С ОБЪЁМНОЙ ВЫСОТОЙ БОРДЮРОВ (4 ПРОХОДА) =====
    const strokeCurve = (curve, oy = 0) => {
      if (curve.length < 2) return;
      x.beginPath(); curve.forEach(([px, py], idx) => (idx === 0 ? x.moveTo(px, py + oy) : x.lineTo(px, py + oy))); x.stroke();
    };
    x.lineCap = 'round'; x.lineJoin = 'round';
    // 1. Тень эстакады / обочины
    ROADS.forEach(r => { x.strokeStyle = '#06080e'; x.lineWidth = r.type === 'hwy' ? 16 : (r.type === 'main' ? 12 : (r.type === 'serp' ? 10.5 : 7.5)); strokeCurve(r.curve, 2); });
    // 2. Приподнятый бетонный бордюр (светлый верхний край со смещением -1px!)
    ROADS.forEach(r => { x.strokeStyle = r.type === 'serp' ? '#49545c' : '#4a546b'; x.lineWidth = r.type === 'hwy' ? 14 : (r.type === 'main' ? 10 : (r.type === 'serp' ? 8.8 : 6)); strokeCurve(r.curve, -1); });
    // 3. Внутренний уступ бордюра
    ROADS.forEach(r => { x.strokeStyle = '#141824'; x.lineWidth = r.type === 'hwy' ? 11.4 : (r.type === 'main' ? 7.8 : (r.type === 'serp' ? 6.8 : 4.6)); strokeCurve(r.curve, 0); });
    // 4. Полотно асфальта
    ROADS.forEach(r => { x.strokeStyle = r.type === 'hwy' ? '#2c3448' : (r.type === 'main' ? '#242b3c' : (r.type === 'serp' ? '#2a333d' : '#1d2330')); x.lineWidth = r.type === 'hwy' ? 10 : (r.type === 'main' ? 6.6 : (r.type === 'serp' ? 5.6 : 3.6)); strokeCurve(r.curve, 0); });

    // 5. Пунктирная разметка (lineCap = 'butt' — безопасно для Skia)
    x.lineCap = 'butt';
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      x.strokeStyle = r.type === 'hwy' ? 'rgba(232,186,74,0.58)' : 'rgba(222,230,245,0.3)';
      x.lineWidth = r.type === 'hwy' ? 1.3 : 0.95; x.setLineDash([7, 6]); strokeCurve(r.curve, 0);
    });
    x.setLineDash([]);

    // Тёплый свет уличных фонарей вдоль поворотов
    x.fillStyle = 'rgba(255,212,132,0.14)';
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      for (let i = 4; i < r.curve.length - 4; i += 8) {
        const [lx, ly] = r.curve[i];
        x.beginPath(); x.arc(lx, ly, 8, 0, Math.PI * 2); x.fill();
      }
    });

    // Кольцевые развязки с бордюром
    ROUNDABOUTS.forEach(rb => {
      x.fillStyle = '#070a10'; x.beginPath(); x.arc(rb.x, rb.y + 2, rb.r + 3, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#4a546b'; x.beginPath(); x.arc(rb.x, rb.y - 1, rb.r + 2, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#2c3448'; x.beginPath(); x.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#171d2b'; x.beginPath(); x.arc(rb.x, rb.y, rb.r - 8, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#53607a'; x.lineWidth = 1.2; x.stroke();
    });

    // ===== СТАТИЧЕСКИЕ 2.5D-КВАРТАЛЫ И 2.5D-ДЕРЕВЬЯ ПО БИОМАМ =====
    const wallBrick = ['#6e3b34', '#4d2824'], wallSlate = ['#384357', '#262e3d'];
    const wallWarm = ['#6b4c3a', '#4a3427'], wallGlass = ['#2e4766', '#1e3047'], wallVilla = ['#b8b2a6', '#8a8378'];
    const placeCluster = (cx, cy, count, minR, maxR, palList, seed, kind = 'std') => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + hs(i * 4.7 + seed) * 0.45;
        const r = minR + hs(i * 9.3 + seed) * (maxR - minR);
        const bx = cx * K + Math.cos(a) * r * K, by = cy * KY + Math.sin(a) * r * KY * 0.82;
        const bw = 11 + Math.floor(hs(i * 5.1 + seed) * 15), bh = 9 + Math.floor(hs(i * 8.3 + seed) * 12);
        const wPal = palList[i % palList.length];
        const roofC = kind === 'villa' ? '#7a3c36' : (wPal === wallBrick ? '#33282b' : '#252c3b');
        draw25DBuilding(x, bx - bw * 0.5, by - bh * 0.5, bw, bh, wPal, roofC, -3.0, -5.0, i + seed * 31, true, kind);
      }
    };
    placeCluster(882, 560, 18, 76, 215, [wallSlate, wallBrick, wallGlass], 1, 'glass');
    placeCluster(864, 198, 11, 58, 148, [wallWarm, wallSlate], 7, 'std');
    placeCluster(1332, 900, 11, 58, 138, [wallBrick, wallSlate], 13, 'std');
    placeCluster(1485, 620, 9, 58, 128, [wallVilla, wallGlass], 19, 'villa');
    placeCluster(360, 935, 9, 58, 128, [wallBrick, wallWarm], 25, 'std');

    // Статические 2.5D-деревья по районам (сосны в горах, сакуры в дрифте, пальмы в элитном, дубы в центре)
    const plantForest = (cx, cy, count, minR, maxR, type, seed) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + hs(i * 6.1 + seed) * 0.6;
        const dist = minR + hs(i * 8.7 + seed) * (maxR - minR);
        const tx = cx * K + Math.cos(a) * dist * K, ty = cy * KY + Math.sin(a) * dist * KY * 0.82;
        const rad = 4.2 + hs(i * 3.3 + seed) * 2.8;
        draw25DTree(x, tx, ty, rad, type, -2.2, -4.2);
      }
    };
    plantForest(230, 195, 22, 42, 165, 'pine', 41);
    plantForest(400, 410, 14, 52, 115, 'sakura', 52);
    plantForest(1485, 590, 12, 46, 135, 'palm', 63);
    plantForest(760, 620, 8, 25, 75, 'oak', 74);

    // Динамические 2.5D-небоскрёбы и деревья переднего плана (меняют наклон при движении камеры!)
    landmarks.length = 0;
    [
      { x: 862, y: 588, w: 40, h: 40, hMul: 0.13, wall: wallGlass, roof: '#273147', kind: 'glass', beacon: true },
      { x: 755, y: 472, w: 42, h: 34, hMul: 0.10, wall: wallSlate, roof: '#222938', kind: 'std' },
      { x: 965, y: 470, w: 38, h: 42, hMul: 0.11, wall: wallBrick, roof: '#362629', kind: 'std' },
      { x: 680, y: 745, w: 50, h: 34, hMul: 0.10, wall: wallBrick, roof: '#3d2828', kind: 'std' },
      { x: 1410, y: 200, w: 28, h: 28, hMul: 0.12, wall: wallGlass, roof: '#2c3d57', kind: 'glass', beacon: true },
      { x: 1425, y: 538, w: 42, h: 36, hMul: 0.12, wall: wallVilla, roof: '#7a3c36', kind: 'villa', beacon: true },
      { x: 830, y: 120, w: 46, h: 30, hMul: 0.09, wall: wallWarm, roof: '#382f2b', kind: 'std' }
    ].forEach((lm, idx) => landmarks.push({
      x: lm.x * K, y: lm.y * KY, w: lm.w * K, h: lm.h * KY,
      hMul: lm.hMul, wall: lm.wall, roof: lm.roof, kind: lm.kind, beacon: lm.beacon, seed: 100 + idx * 17
    }));

    dynTrees.length = 0;
    [
      { x: 170, y: 150, r: 7.5, type: 'pine' }, { x: 285, y: 245, r: 7, type: 'pine' },
      { x: 350, y: 385, r: 7.2, type: 'sakura' }, { x: 458, y: 448, r: 6.8, type: 'sakura' },
      { x: 1530, y: 545, r: 7.5, type: 'palm' }, { x: 1440, y: 670, r: 7, type: 'palm' }
    ].forEach(dt => dynTrees.push({ x: dt.x * K, y: dt.y * KY, r: dt.r, type: dt.type }));

    return c;
  }

  // ===== ГЕНЕРАЦИЯ ТОЧЕК ИНТЕРЕСА (POI) =====
  function refreshPOIs() {
    const S = hooks.getState?.();
    const { DIST, BOSSES, ORDER_POOL, STORY_EPISODES } = window.NDData || {};
    if (!S || !DIST || !BOSSES) return;
    const list = [], defeated = S.bossDef || {};

    list.push({ id: 'poi_garage', kind: 'garage', cat: 'place', x: 785 * K, y: 555 * KY, col: '#d99a38', title: 'Главный Гараж', sub: 'Тюнинг, КПП, подвеска и наклейки', dk: 0 });
    list.push({ id: 'poi_shop', kind: 'shop', cat: 'place', x: 985 * K, y: 555 * KY, col: '#52a5e0', title: 'Автосалон и Кейсы', sub: 'Машины и кейсы', dk: 0 });
    list.push({ id: 'poi_drift', kind: 'drift', cat: 'race', x: 345 * K, y: 365 * KY, col: '#8c5ad9', title: 'Дрифт-арена Сакура', sub: 'Свободный дрифт', dk: 1, locked: S.rep < DIST[1].rep, reqRep: DIST[1].rep });
    list.push({ id: 'poi_online', kind: 'online', cat: 'race', x: 1225 * K, y: 830 * KY, col: '#3fb977', title: 'Онлайн-лига', sub: 'Автоподбор соперников по уровню', dk: 4 });

    const curEpIdx = S.storyEp || 0;
    if (STORY_EPISODES && curEpIdx < STORY_EPISODES.length) {
      const ep = STORY_EPISODES[curEpIdx], ed = DIST[ep.race.dk] || DIST[0];
      list.push({
        id: 'poi_story', kind: 'story', cat: 'boss',
        x: ed.mapX * W + 56, y: ed.mapY * H - 40, col: '#e8ba4a',
        title: 'СЮЖЕТ: ' + ep.title, sub: `Награда $${ep.pay.toLocaleString('en-US')} · ${ed.n}`,
        dk: ep.race.dk, storyEp: ep, isNext: true, locked: S.rep < ep.reqRep, reqRep: ep.reqRep
      });
    }

    DIST.forEach((d, k) => {
      list.push({
        id: 'poi_race_' + k, kind: 'race', cat: 'race',
        x: d.mapX * W + (k === 0 ? 60 : 44), y: d.mapY * H + (k === 0 ? 44 : 34),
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
        x: d.mapX * W - 54, y: d.mapY * H - 38, col: isNext ? '#c93446' : '#9e2634',
        title: `#${b.rank} ${b.name} «${b.nick}»`, sub: `${b.challenge} · ${b.hp} л.с. · $${b.prize.toLocaleString('en-US')}`,
        dk: b.distIdx, boss: b, isNext, locked: S.rep < b.repReq, reqRep: b.repReq
      });
    });

    [ORDER_POOL[0], ORDER_POOL[2], ORDER_POOL[5], ORDER_POOL[8]].forEach((ord, idx) => {
      if (!ord) return;
      const d = DIST[ord.dk] || DIST[0];
      list.push({
        id: 'poi_ord_' + ord.id, kind: 'order', cat: 'order',
        x: d.mapX * W - 54, y: d.mapY * H + 38 + (idx % 2) * 8,
        col: '#d99a38', title: ord.title, sub: `${ord.route} · $${ord.pay.toLocaleString('en-US')}`,
        dk: ord.dk, order: ord, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    for (let iter = 0; iter < 5; iter++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 48) {
            const push = (48 - dist) * 0.5;
            a.x -= (dx / dist) * push; a.y -= (dy / dist) * push;
            b.x += (dx / dist) * push; b.y += (dy / dist) * push;
          }
        }
        DIST.forEach(d => {
          const lx = d.mapX * W, ly = d.mapY * H + 15, dx = list[i].x - lx, dy = list[i].y - ly, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 38) { const push = (38 - dist) * 0.55; list[i].x += (dx / dist) * push; list[i].y += (dy / dist) * push; }
        });
        list[i].x = Math.max(52, Math.min(W - 52, list[i].x));
        list[i].y = Math.max(48, Math.min(H - 48, list[i].y));
      }
    }
    pois = list;
    forceDraw = true;
  }

  // Вычисление координат живых игроков на карте
  function getOnlineMapPlayers() {
    const onl = hooks.getOnline?.();
    const DIST = window.NDData?.DIST || [];
    if (!onl || !Array.isArray(onl.players) || !DIST.length) return [];
    const out = [];
    onl.players.forEach((p, idx) => {
      const d = DIST[p.loc || 0] || DIST[0];
      const isMe = p.id === onl.myId;
      const ang = (idx * 2.399) + (p.loc || 0);
      const rad = isMe ? 0 : (22 + (idx % 3) * 11);
      const wx = Number.isFinite(p.mx) ? p.mx * W : (d.mapX * W + Math.cos(ang) * rad);
      const wy = Number.isFinite(p.my) ? p.my * H : (d.mapY * H - 10 + Math.sin(ang) * rad);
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
    else if (kind === 'drift') { c.beginPath(); c.moveTo(-7, 6); c.bezierCurveTo(-7, -5, 7, 5, 7, -6); c.stroke(); }
    else if (kind === 'order') { c.strokeRect(-7, -3, 14, 10); c.beginPath(); c.moveTo(-3, -3); c.lineTo(-3, -6); c.lineTo(3, -6); c.lineTo(3, -3); c.stroke(); }
    else if (kind === 'online') { c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.stroke(); c.beginPath(); c.moveTo(-6.5, 0); c.lineTo(6.5, 0); c.moveTo(0, -6.5); c.lineTo(0, 6.5); c.stroke(); }
    c.restore();
  }

  function getMinZoom() {
    if (!canvas) return 0.65;
    const vw = canvas.clientWidth || 360, vh = canvas.clientHeight || 640;
    const z = Math.max(vw / W, vh / H) * 0.92;
    return Number.isFinite(z) ? Math.max(0.58, Math.min(1.35, z)) : 0.78;
  }

  function sanitizeCamera() {
    const mz = getMinZoom();
    if (!Number.isFinite(tgt.z) || tgt.z <= 0) tgt.z = Math.max(mz, 0.96);
    if (!Number.isFinite(tgt.x)) tgt.x = W * 0.49;
    if (!Number.isFinite(tgt.y)) tgt.y = H * 0.49;
    tgt.z = Math.max(mz, Math.min(2.7, tgt.z));
    tgt.x = Math.max(70, Math.min(W - 70, tgt.x));
    tgt.y = Math.max(55, Math.min(H - 55, tgt.y));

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
      const dpr = Math.min(window.devicePixelRatio || 1, lowQuality ? 1.0 : 1.25);
      const tw = Math.round(vw * dpr), th = Math.round(vh * dpr);
      if (canvas.width !== tw || canvas.height !== th) { canvas.width = tw; canvas.height = th; forceDraw = true; }

      const rawMs = now - lastT;
      const moving = pointers.size > 0 || Math.abs(tgt.x - cam.x) > 0.4 || Math.abs(tgt.y - cam.y) > 0.4 || Math.abs(tgt.z - cam.z) > 0.004;
      if (!forceDraw && !moving && rawMs < (lowQuality ? 50 : 32)) return;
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

      // Слой 1: Основная 2.5D-карта + ночной трафик + динамические 2.5D-башни и деревья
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
        ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, 1.8, 0, Math.PI * 2); ctx.fill();
      }

      if (!lowQuality) {
        for (const lm of landmarks) {
          const bCx = lm.x + lm.w * 0.5, bCy = lm.y + lm.h * 0.5;
          const dx = Math.max(-18, Math.min(18, (bCx - cam.x) * lm.hMul));
          const dy = Math.max(-18, Math.min(18, (bCy - cam.y) * lm.hMul - 5));
          draw25DBuilding(ctx, lm.x, lm.y, lm.w, lm.h, lm.wall, lm.roof, dx, dy, lm.seed, false, lm.kind);
          if (lm.beacon && Math.sin(animT * 3.5 + lm.seed) > 0.25) {
            ctx.fillStyle = '#e04250'; ctx.beginPath(); ctx.arc(lm.x + dx + lm.w * 0.5, lm.y + dy + lm.h * 0.5, 1.8, 0, 7); ctx.fill();
          }
        }
        for (const dt2 of dynTrees) {
          const dx = Math.max(-10, Math.min(10, (dt2.x - cam.x) * 0.055));
          const dy = Math.max(-10, Math.min(10, (dt2.y - cam.y) * 0.055 - 3));
          draw25DTree(ctx, dt2.x, dt2.y, dt2.r, dt2.type, dx, dy);
        }
      }
      ctx.restore();

      // Слой 2: Верхний параллакс-слой (ночная дымка / лёгкие облака 1.15x)
      if (!lowQuality) {
        ctx.save();
        ctx.fillStyle = 'rgba(130,162,210,0.032)';
        for (const cl of clouds) {
          cl.x = (cl.x + cl.vx * dt) % (W + 180);
          const px = (cl.x - 90 - cam.x) * cam.z * 1.15 + vw * 0.5;
          const py = (cl.y - cam.y) * cam.z * 1.15 + vh * 0.5;
          ctx.beginPath(); ctx.ellipse(px, py, cl.rx * cam.z, cl.ry * cam.z, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // Слой 3: Таблички 9 районов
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

      // Слой 4: Живые игроки в онлайне прямо на карте!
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
          // Другой живой игрок — кликабельный маркер с ником и уровнем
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

      // Слой 5: Точки интереса (POI)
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

    // 1. Сначала проверяем нажатие на живого онлайн-игрока
    const livePlayers = getOnlineMapPlayers();
    for (const pl of livePlayers) {
      if (pl.isMe) continue;
      const [px, py] = worldToScreen(pl.wx, pl.wy, vw, vh);
      if (Math.hypot(sx - px, sy - py) < 28) {
        selectedId = null;
        hooks.onSelectPlayer?.(pl);
        return;
      }
    }

    // 2. Затем проверяем точки интереса (POI)
    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    let hitPoi = null, bestD = 36;
    for (const p of visiblePois) {
      const [px, py] = worldToScreen(p.x, p.y, vw, vh), d = Math.hypot(sx - px, sy - py);
      if (d < bestD) { bestD = d; hitPoi = p; }
    }
    if (hitPoi) { selectedId = hitPoi.id; tgt.x = hitPoi.x; tgt.y = hitPoi.y + 34 / tgt.z; tgt.z = Math.max(tgt.z, 1.35); sanitizeCamera(); forceDraw = true; hooks.onSelectPOI?.(hitPoi); return; }

    // 3. Проверка нажатия на район
    const DIST = window.NDData?.DIST || [];
    for (let k = 0; k < DIST.length; k++) {
      const d = DIST[k], [px, py] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      if (Math.hypot(sx - px, sy - (py + 22)) < 48) { selectedId = null; focusDistrict(k, 1.4); hooks.onSelectDistrict?.(k, d); return; }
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

  function focusDistrict(dk, z = 1.4) { const d = window.NDData?.DIST?.[dk]; if (!d) return; tgt.x = d.mapX * W; tgt.y = d.mapY * H; tgt.z = z; sanitizeCamera(); forceDraw = true; }
  function focusPOI(id, z = 1.5) { const p = pois.find(x => x.id === id); if (!p) return; selectedId = p.id; tgt.x = p.x; tgt.y = p.y + 30 / z; tgt.z = z; sanitizeCamera(); forceDraw = true; }
  function zoomBy(factor) { tgt.z *= factor; sanitizeCamera(); forceDraw = true; }
  function resetView() { tgt.x = W * 0.49; tgt.y = H * 0.49; tgt.z = Math.max(getMinZoom(), 0.96); vel.x = vel.y = 0; sanitizeCamera(); forceDraw = true; }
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
    initTrafficAndClouds(); refreshPOIs(); bindEvents();
    resetView(); cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z;
    setActive(true);
  }

  window.NDMap = { init, setActive, setLowQuality, refreshPOIs, focusDistrict, focusPOI, zoomBy, resetView, setFilter, clearSelection };
})();
