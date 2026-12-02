(() => {
  'use strict';

  const W = 1800, H = 1240;

  let canvas = null, ctx = null, baseCanvas = null;
  let hooks = {};
  let active = true, rafId = 0, lastT = performance.now(), animT = 0;

  const cam = { x: W * 0.49, y: H * 0.49, z: 0.66 };
  const tgt = { x: W * 0.49, y: H * 0.49, z: 0.66 };
  const vel = { x: 0, y: 0 };

  let pois = [];
  let selectedId = null;
  let activeFilter = 'all'; // 'all' | 'boss' | 'race' | 'order' | 'place'
  const pointers = new Map();
  let dragMoved = 0, prevPinchDist = 0, prevPinchMid = null;
  const traffic = [];
  const landmarks = []; // Высотные 2.5D-здания с динамической перспективой от камеры

  function hs(n) { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); }

  function rrect(c, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function sampleSpline(pts, segs = 14) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i];
      const p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < segs; s++) {
        const t = s / segs, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        out.push([x, y]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // ===== НЕЛИНЕЙНЫЕ ДОРОГИ, МАГИСТРАЛИ, РАЗВЯЗКИ И СЕРПАНТИНЫ =====
  const ROADS_RAW = [
    // Южно-восточная прибрежная магистраль (Порт -> Подполье -> Стрит -> Элитный -> Аэропорт)
    { type: 'hwy', pts: [[180, 975], [375, 965], [635, 1055], [882, 1066], [1165, 985], [1370, 880], [1510, 665], [1500, 445], [1445, 275]] },
    // Северная скоростная дуга (Загород -> Промзона -> Аэропорт)
    { type: 'hwy', pts: [[235, 200], [505, 168], [864, 198], [1165, 192], [1445, 275]] },
    // Главная меридиональная магистраль (Промзона -> Центр -> Подполье)
    { type: 'hwy', pts: [[864, 198], [872, 395], [882, 608], [886, 840], [882, 1066]] },
    // Городское кольцо (объездная вокруг Центра)
    { type: 'main', pts: [[615, 420], [882, 360], [1145, 435], [1185, 635], [1075, 815], [710, 815], [585, 625], [615, 420]] },
    // Западно-восточный проспект (Дрифт -> Центр -> Элитный)
    { type: 'main', pts: [[414, 422], [645, 520], [882, 608], [1185, 635], [1494, 620]] },
    // Горный серпантин (Загород -> Дрифт-зона)
    { type: 'serp', pts: [[235, 200], [155, 255], [305, 295], [190, 355], [330, 385], [414, 422]] },
    // Портовый проспект (Дрифт -> Порт)
    { type: 'main', pts: [[414, 422], [335, 595], [295, 780], [360, 955]] },
    // Диагональ к Стрит-району
    { type: 'main', pts: [[882, 608], [1095, 745], [1332, 918]] },
    // Диагональ к Аэропорту
    { type: 'main', pts: [[882, 608], [1115, 465], [1300, 355], [1445, 275]] },
    // Промышленные переулки и связки
    { type: 'alley', pts: [[414, 422], [615, 315], [864, 198]] },
    { type: 'alley', pts: [[360, 955], [615, 845], [882, 608]] },
    { type: 'alley', pts: [[635, 1055], [725, 920], [886, 840]] },
    { type: 'alley', pts: [[1332, 918], [1445, 770], [1494, 620]] },
    { type: 'alley', pts: [[864, 198], [1035, 315], [1145, 435]] }
  ];

  const ROADS = ROADS_RAW.map(r => ({ ...r, curve: sampleSpline(r.pts, r.type === 'serp' ? 16 : 12) }));

  const ROUNDABOUTS = [
    { x: 882, y: 608, r: 42 },
    { x: 414, y: 422, r: 26 },
    { x: 1185, y: 635, r: 24 },
    { x: 864, y: 198, r: 24 }
  ];

  function initTraffic() {
    traffic.length = 0;
    for (let i = 0; i < 55; i++) {
      const roadIdx = i % ROADS.length, road = ROADS[roadIdx];
      traffic.push({
        roadIdx,
        t: Math.random() * (road.curve.length - 1),
        dir: i % 2 === 0 ? 1 : -1,
        spd: (road.type === 'hwy' ? 2.8 : (road.type === 'main' ? 1.9 : 1.25)) * (0.72 + Math.random() * 0.55)
      });
    }
  }

  // ===== ОТРИСОВКА ОБЪЁМНОГО 2.5D-ЗДАНИЯ (ФАСАДЫ + ОКНА + КРЫША + ТЕНЬ) =====
  function draw25DBuilding(c, x, y, w, h, floors, wallCol, roofCol, dx, dy, seed) {
    const rx = x + dx, ry = y + dy;

    // 1. Падающая тень на землю
    c.fillStyle = 'rgba(4, 6, 12, 0.52)';
    c.beginPath();
    c.moveTo(x + 4, y + 6);
    c.lineTo(x + w + 8, y + 6);
    c.lineTo(x + w + 8, y + h + 10);
    c.lineTo(x + 4, y + h + 10);
    c.closePath();
    c.fill();

    // Вспомогательная отрисовка стены с рядами тёплых окон
    const drawWall = (p1, p2, p3, p4, shade, litChance) => {
      c.fillStyle = shade;
      c.beginPath();
      c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]);
      c.lineTo(p3[0], p3[1]); c.lineTo(p4[0], p4[1]);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(8, 10, 16, 0.55)';
      c.lineWidth = 0.9;
      c.stroke();

      // Окна вдоль фасада
      const cols = Math.max(2, Math.min(7, Math.floor(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 9)));
      const rows = Math.max(2, Math.min(6, floors));
      for (let r = 0; r < rows; r++) {
        const vr = (r + 0.5) / rows;
        for (let cl = 0; cl < cols; cl++) {
          const vc = (cl + 0.5) / cols;
          const on = hs(seed * 19 + r * 11 + cl * 7) < litChance;
          const wx = (p1[0] + (p2[0] - p1[0]) * vc) * (1 - vr) + (p4[0] + (p3[0] - p4[0]) * vc) * vr;
          const wy = (p1[1] + (p2[1] - p1[1]) * vc) * (1 - vr) + (p4[1] + (p3[1] - p4[1]) * vc) * vr;
          c.fillStyle = on ? (hs(seed + r * 3 + cl) > 0.7 ? '#ffd285' : '#ffebb5') : 'rgba(10, 14, 24, 0.65)';
          c.fillRect(wx - 1.6, wy - 1.4, 3.2, 2.8);
        }
      }
    };

    const bTL = [x, y], bTR = [x + w, y], bBR = [x + w, y + h], bBL = [x, y + h];
    const tTL = [rx, ry], tTR = [rx + w, ry], tBR = [rx + w, ry + h], tBL = [rx, ry + h];

    // Рисуем только те грани, которые повернуты к зрителю
    if (dy < 0) drawWall(bBL, bBR, tBR, tBL, wallCol[0], 0.52); // Южный фасад
    if (dy > 0) drawWall(bTL, bTR, tTR, tTL, wallCol[1], 0.45); // Северный фасад
    if (dx < 0) drawWall(bTR, bBR, tBR, tTR, wallCol[1], 0.42); // Восточный фасад
    if (dx > 0) drawWall(bTL, bBL, tBL, tTL, wallCol[0], 0.46); // Западный фасад

    // 2. Крыша с парапетом и вентиляцией
    c.fillStyle = roofCol;
    c.fillRect(rx, ry, w, h);
    c.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    c.lineWidth = 1;
    c.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1);

    // Внутренний контур крыши + блоки кондиционеров
    if (w > 18 && h > 16) {
      c.fillStyle = 'rgba(0, 0, 0, 0.24)';
      c.fillRect(rx + 3, ry + 3, w - 6, h - 6);
      c.fillStyle = '#3c4557';
      c.fillRect(rx + 5, ry + 5, Math.min(9, w * 0.26), Math.min(7, h * 0.24));
      if (w > 28) {
        c.fillStyle = '#2b3242';
        c.fillRect(rx + w - 12, ry + h - 10, 7, 5);
      }
    }
  }

  // ===== ПРЕДВАРИТЕЛЬНАЯ БАЗА КАРТЫ (1800×1240, ВЫСОКАЯ ДЕТАЛИЗАЦИЯ) =====
  function buildBaseMap() {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const DIST = window.NDData?.DIST || [];

    // 1. Ночной залив и глубины воды
    const seaG = x.createLinearGradient(0, 0, W, H);
    seaG.addColorStop(0, '#070a12'); seaG.addColorStop(0.55, '#0a101d'); seaG.addColorStop(1, '#060910');
    x.fillStyle = seaG; x.fillRect(0, 0, W, H);

    x.strokeStyle = 'rgba(84, 134, 186, 0.08)'; x.lineWidth = 1.5;
    for (let r = 1; r <= 5; r++) {
      x.beginPath();
      x.moveTo(0, H - 150 + r * 28);
      x.bezierCurveTo(420, H - 235 + r * 20, 840, H - 75 + r * 18, 1320, H - 190 + r * 22);
      x.bezierCurveTo(1560, H - 255 + r * 18, W - 95, 600, W - 45 + r * 16, 130);
      x.stroke();
    }

    // 2. Суша (полуостров)
    x.save();
    x.beginPath();
    x.moveTo(0, 0); x.lineTo(W - 165, 0);
    x.bezierCurveTo(W - 85, 140, W - 125, 325, W - 180, 470);
    x.bezierCurveTo(W - 110, 620, W - 165, 780, W - 295, 920);
    x.bezierCurveTo(1310, 1060, 1090, 1135, 855, 1125);
    x.bezierCurveTo(630, 1112, 515, 1045, 365, 1060);
    x.bezierCurveTo(210, 1072, 95, 975, 50, 840);
    x.bezierCurveTo(14, 725, 36, 540, 0, 440);
    x.closePath();

    const landG = x.createRadialGradient(W * 0.49, H * 0.48, 140, W * 0.49, H * 0.48, 1120);
    landG.addColorStop(0, '#181d28'); landG.addColorStop(0.55, '#131722'); landG.addColorStop(1, '#0d1018');
    x.fillStyle = landG; x.fill();
    x.strokeStyle = 'rgba(98, 152, 206, 0.3)'; x.lineWidth = 4; x.stroke();
    x.clip();

    // Текстурный шум и бетонные плиты городской земли
    for (let i = 0; i < 900; i++) {
      const px = hs(i * 3.1) * W, py = hs(i * 7.9) * H;
      x.fillStyle = i % 2 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.06)';
      x.fillRect(px, py, 22 + (i % 5) * 10, 14 + (i % 4) * 8);
    }

    // Топография Загорода
    x.strokeStyle = 'rgba(63, 185, 119, 0.14)'; x.lineWidth = 1.4;
    for (let k = 1; k <= 6; k++) { x.beginPath(); x.ellipse(205, 185, 54 * k, 36 * k, -0.35, 0, Math.PI * 2); x.stroke(); }

    // Мягкая цветовая подсветка районов
    DIST.forEach(d => {
      const dx = d.mapX * W, dy = d.mapY * H, rad = d.id === 'center' ? 275 : 215;
      const g = x.createRadialGradient(dx, dy, 18, dx, dy, rad);
      g.addColorStop(0, d.col + '34'); g.addColorStop(0.58, d.col + '12'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(dx, dy, rad, 0, Math.PI * 2); x.fill();
    });

    // 3. Спецобъекты районов (Дрифт-кольцо, Аэропорт, Портовые пирсы, Драг-Арена)
    // Дрифт-арена Сакура
    x.save(); x.translate(414, 422); x.rotate(-0.2);
    x.strokeStyle = 'rgba(155, 114, 242, 0.42)'; x.lineWidth = 16;
    x.beginPath(); x.ellipse(-38, -26, 70, 38, 0, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(232, 121, 198, 0.55)'; x.lineWidth = 2; x.setLineDash([6, 6]);
    x.beginPath(); x.ellipse(-38, -26, 70, 38, 0, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
    for (let k = 0; k < 10; k++) {
      const a = k * Math.PI / 5;
      x.fillStyle = 'rgba(232, 121, 198, 0.36)';
      x.beginPath(); x.arc(-38 + Math.cos(a) * 86, -26 + Math.sin(a) * 52, 9, 0, Math.PI * 2); x.fill();
    }
    x.restore();

    // ВПП Аэропорта
    x.save(); x.translate(1465, 275); x.rotate(-0.32);
    x.fillStyle = '#1e2533'; x.fillRect(-155, -26, 310, 52);
    x.strokeStyle = 'rgba(255,255,255,0.24)'; x.lineWidth = 1.5; x.strokeRect(-155, -26, 310, 52);
    x.strokeStyle = 'rgba(255,255,255,0.52)'; x.setLineDash([16, 12]);
    x.beginPath(); x.moveTo(-132, 0); x.lineTo(132, 0); x.stroke(); x.setLineDash([]);
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.font = '700 10px "JetBrains Mono",monospace'; x.textAlign = 'center';
    x.fillText('09L', -135, 4); x.fillText('27R', 135, 4);
    x.restore();

    // Портовые причалы и контейнеры
    for (let k = 0; k < 5; k++) {
      const px = 220 + k * 46, py = 970 + (k % 2) * 16;
      x.fillStyle = '#1c2536'; x.fillRect(px, py, 28, 72);
      x.fillStyle = k % 2 ? '#783038' : '#2a4f75';
      x.fillRect(px + 5, py + 10, 18, 14); x.fillRect(px + 5, py + 30, 18, 14);
    }

    // Подпольная Драг-Арена
    x.save(); x.translate(882, 1066);
    x.fillStyle = '#261a24'; rrect(x, -110, -28, 220, 56, 8); x.fill();
    x.strokeStyle = 'rgba(184, 40, 56, 0.62)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#141720'; x.fillRect(-98, -11, 196, 22);
    x.strokeStyle = 'rgba(232, 186, 74, 0.58)'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(-92, 0); x.lineTo(92, 0); x.stroke();
    x.restore();

    // 4. Нелинейные дороги + тёплое уличное освещение вдоль трасс
    const strokeCurve = curve => {
      x.beginPath();
      curve.forEach(([px, py], idx) => (idx === 0 ? x.moveTo(px, py) : x.lineTo(px, py)));
      x.stroke();
    };
    x.lineCap = 'round'; x.lineJoin = 'round';
    ROADS.forEach(r => {
      x.strokeStyle = '#080b12';
      x.lineWidth = r.type === 'hwy' ? 24 : (r.type === 'main' ? 16 : (r.type === 'serp' ? 13 : 9));
      strokeCurve(r.curve);
    });
    ROADS.forEach(r => {
      x.strokeStyle = r.type === 'hwy' ? '#2c3447' : (r.type === 'main' ? '#242b3b' : (r.type === 'serp' ? '#272f38' : '#1c222e'));
      x.lineWidth = r.type === 'hwy' ? 18 : (r.type === 'main' ? 11.5 : (r.type === 'serp' ? 9.5 : 6));
      strokeCurve(r.curve);
    });
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      x.strokeStyle = r.type === 'hwy' ? 'rgba(232, 186, 74, 0.52)' : 'rgba(220, 228, 244, 0.26)';
      x.lineWidth = r.type === 'hwy' ? 1.8 : 1.2;
      x.setLineDash(r.type === 'hwy' ? [12, 10] : [7, 8]);
      strokeCurve(r.curve);
    });
    x.setLineDash([]);

    // Тёплые фонари вдоль главных магистралей
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      for (let i = 3; i < r.curve.length - 3; i += 6) {
        const [lx, ly] = r.curve[i];
        const lg = x.createRadialGradient(lx, ly, 1, lx, ly, 16);
        lg.addColorStop(0, 'rgba(255, 208, 128, 0.24)');
        lg.addColorStop(1, 'rgba(255, 208, 128, 0)');
        x.fillStyle = lg; x.beginPath(); x.arc(lx, ly, 16, 0, Math.PI * 2); x.fill();
      }
    });

    // Кольцевые развязки
    ROUNDABOUTS.forEach(rb => {
      x.fillStyle = '#090c14'; x.beginPath(); x.arc(rb.x, rb.y, rb.r + 5, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#2c3447'; x.beginPath(); x.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(232, 186, 74, 0.55)'; x.lineWidth = 1.5; x.setLineDash([7, 6]);
      x.beginPath(); x.arc(rb.x, rb.y, rb.r - 8, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#141926'; x.beginPath(); x.arc(rb.x, rb.y, rb.r - 16, 0, Math.PI * 2); x.fill();
    });

    // 5. ПЛОТНЫЕ 2.5D-КВАРТАЛЫ (КИРПИЧНЫЕ ДОМА, ЗАВОДЫ, ВИЛЛЫ С ОКНАМИ И ОБЪЁМОМ!)
    const wallBrick = ['#6e3b34', '#4d2824'];
    const wallSlate = ['#384357', '#262e3d'];
    const wallWarm = ['#6b4c3a', '#4a3427'];
    const wallGlass = ['#2e4766', '#1e3047'];

    const placeCluster = (cx, cy, count, minR, maxR, palList, maxFloors, seed) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + hs(i * 4.7 + seed) * 0.45;
        const r = minR + hs(i * 9.3 + seed) * (maxR - minR);
        const bx = cx + Math.cos(a) * r, by = cy + Math.sin(a) * r * 0.82;
        const bw = 20 + Math.floor(hs(i * 5.1 + seed) * 28);
        const bh = 18 + Math.floor(hs(i * 8.3 + seed) * 24);
        const fl = 2 + Math.floor(hs(i * 2.9 + seed) * maxFloors);
        const wPal = palList[i % palList.length];
        const roofC = wPal === wallBrick ? '#33282b' : (wPal === wallWarm ? '#332b28' : '#252c3b');
        draw25DBuilding(x, bx - bw * 0.5, by - bh * 0.5, bw, bh, fl, wPal, roofC, -fl * 1.4, -fl * 2.4, i + seed * 31);
      }
    };

    // Жилые и высотные кварталы вокруг Центра, Промзоны, Стрит-района, Элитного района и Порта
    placeCluster(882, 560, 34, 65, 225, [wallSlate, wallBrick, wallGlass], 4, 1);
    placeCluster(864, 198, 22, 52, 165, [wallWarm, wallSlate], 3, 7);
    placeCluster(1332, 918, 20, 52, 145, [wallBrick, wallSlate, wallGlass], 4, 13);
    placeCluster(1494, 620, 18, 52, 135, [wallGlass, wallWarm], 4, 19);
    placeCluster(360, 955, 16, 56, 135, [wallBrick, wallWarm], 3, 25);

    // Заполняем список динамических 2.5D-небоскрёбов (будут наклоняться в реальном времени от камеры!)
    landmarks.length = 0;
    [
      // Центральная высотка в кольце (как на референсе!)
      { x: 862, y: 588, w: 40, h: 40, floors: 7, hMul: 0.14, wall: wallGlass, roof: '#273147', beacon: true },
      // Башни Центра вокруг кольца
      { x: 750, y: 470, w: 42, h: 34, floors: 6, hMul: 0.11, wall: wallSlate, roof: '#222938' },
      { x: 965, y: 468, w: 38, h: 44, floors: 6, hMul: 0.12, wall: wallBrick, roof: '#362629' },
      { x: 675, y: 745, w: 56, h: 34, floors: 5, hMul: 0.10, wall: wallBrick, roof: '#3d2828' },
      { x: 985, y: 695, w: 46, h: 36, floors: 6, hMul: 0.11, wall: wallGlass, roof: '#243045' },
      // Промзона
      { x: 745, y: 120, w: 54, h: 34, floors: 4, hMul: 0.08, wall: wallWarm, roof: '#382f2b' },
      { x: 955, y: 118, w: 48, h: 32, floors: 5, hMul: 0.09, wall: wallSlate, roof: '#262d3b' },
      // Аэропорт (диспетчерская вышка с маячком)
      { x: 1410, y: 195, w: 28, h: 28, floors: 6, hMul: 0.13, wall: wallGlass, roof: '#2c3d57', beacon: true },
      // Элитные башни у залива
      { x: 1425, y: 535, w: 44, h: 38, floors: 7, hMul: 0.13, wall: wallGlass, roof: '#27364f', beacon: true },
      { x: 1380, y: 695, w: 40, h: 34, floors: 5, hMul: 0.10, wall: wallWarm, roof: '#3b302a' },
      // Портовые кирпичные склады
      { x: 265, y: 845, w: 52, h: 36, floors: 4, hMul: 0.09, wall: wallBrick, roof: '#3b2626' }
    ].forEach((lm, idx) => landmarks.push({ ...lm, seed: 100 + idx * 17 }));

    x.restore();
    return c;
  }

  // ===== ГЕНЕРАЦИЯ И РАЗНЕСЕНИЕ ТОЧЕК ИНТЕРЕСА (КНОПКИ НЕ СЛИПАЮТСЯ!) =====
  function refreshPOIs() {
    const S = hooks.getState?.();
    const { DIST, BOSSES, ORDER_POOL, STORY_EPISODES } = window.NDData || {};
    if (!S || !DIST || !BOSSES) return;

    const list = [];
    const defeated = S.bossDef || {};

    // 1. Постоянные места (просторно разнесены вокруг Центра)
    list.push({
      id: 'poi_garage', kind: 'garage', cat: 'place', x: 785, y: 555, col: '#d99a38',
      title: 'Главный Гараж', sub: 'Тюнинг, КПП, подвеска и наклейки', dk: 0
    });
    list.push({
      id: 'poi_shop', kind: 'shop', cat: 'place', x: 985, y: 555, col: '#52a5e0',
      title: 'Автосалон и Кейсы', sub: '40 машин и премиум-кейсы', dk: 0
    });
    list.push({
      id: 'poi_drift', kind: 'drift', cat: 'race', x: 345, y: 365, col: '#8c5ad9',
      title: 'Дрифт-арена Сакура', sub: 'Свободный дрифт и парные заезды', dk: 1, locked: S.rep < DIST[1].rep, reqRep: DIST[1].rep
    });
    list.push({
      id: 'poi_online', kind: 'online', cat: 'race', x: 1225, y: 830, col: '#3fb977',
      title: 'Онлайн-лига и P2P', sub: 'Живые заезды, рейтинг ELO и комнаты', dk: 4
    });

    // 2. Активный сюжетный эпизод (золотая звезда на карте!)
    const curEpIdx = S.storyEp || 0;
    if (STORY_EPISODES && curEpIdx < STORY_EPISODES.length) {
      const ep = STORY_EPISODES[curEpIdx], ed = DIST[ep.race.dk] || DIST[0];
      list.push({
        id: 'poi_story', kind: 'story', cat: 'boss',
        x: ed.mapX * W + 92, y: ed.mapY * H - 68,
        col: '#e8ba4a', title: 'СЮЖЕТ: ' + ep.title,
        sub: `Награда $${ep.pay.toLocaleString('en-US')} · ${ed.n}`,
        dk: ep.race.dk, storyEp: ep, isNext: true, locked: S.rep < ep.reqRep, reqRep: ep.reqRep
      });
    }

    // 3. Драг-трассы в районах (разнесены ниже центра района)
    DIST.forEach((d, k) => {
      list.push({
        id: 'poi_race_' + k, kind: 'race', cat: 'race',
        x: d.mapX * W + (k === 0 ? 105 : 78), y: d.mapY * H + (k === 0 ? 78 : 58),
        col: d.col, title: d.full, sub: `${d.dist}м · ×${d.payMul} доход · ${d.surface}`,
        dk: k, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    // 4. Активные боссы Чёрного Списка (по 1 следующему на район, слева-сверху от подписи)
    const nextGlobalBoss = BOSSES.find(b => !defeated[b.id]);
    const shownPerDist = {};
    BOSSES.forEach(b => {
      if (defeated[b.id] || shownPerDist[b.distIdx]) return;
      shownPerDist[b.distIdx] = true;
      const d = DIST[b.distIdx];
      const isNext = nextGlobalBoss && nextGlobalBoss.id === b.id;
      list.push({
        id: 'poi_boss_' + b.rank, kind: 'boss', cat: 'boss',
        x: d.mapX * W - 92, y: d.mapY * H - 64,
        col: isNext ? '#c93446' : '#9e2634',
        title: `#${b.rank} ${b.name} «${b.nick}»`,
        sub: `${b.challenge} · ${b.hp} л.с. · $${b.prize.toLocaleString('en-US')}`,
        dk: b.distIdx, boss: b, isNext, locked: S.rep < b.repReq, reqRep: b.repReq
      });
    });

    // 5. Ключевые заказы на карте
    [ORDER_POOL[0], ORDER_POOL[2], ORDER_POOL[5], ORDER_POOL[8]].forEach((ord, idx) => {
      if (!ord) return;
      const d = DIST[ord.dk] || DIST[0];
      list.push({
        id: 'poi_ord_' + ord.id, kind: 'order', cat: 'order',
        x: d.mapX * W - 92, y: d.mapY * H + 62 + (idx % 2) * 14,
        col: '#d99a38', title: ord.title, sub: `${ord.route} · $${ord.pay.toLocaleString('en-US')}`,
        dk: ord.dk, order: ord, locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    // Автоматическое разнесение (антиналожение маркеров — минимум 76px друг от друга!)
    for (let iter = 0; iter < 8; iter++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.1;
          const minD = 78;
          if (dist < minD) {
            const push = (minD - dist) * 0.52;
            const nx = dx / dist, ny = dy / dist;
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
          }
        }
        // Отталкиваем маркеры от табличек названий районов
        DIST.forEach(d => {
          const lx = d.mapX * W, ly = d.mapY * H + 26;
          const dx = list[i].x - lx, dy = list[i].y - ly, dist = Math.hypot(dx, dy) || 0.1;
          if (dist < 62) {
            const push = (62 - dist) * 0.6;
            list[i].x += (dx / dist) * push; list[i].y += (dy / dist) * push;
          }
        });
        list[i].x = Math.max(95, Math.min(W - 95, list[i].x));
        list[i].y = Math.max(85, Math.min(H - 85, list[i].y));
      }
    }

    pois = list;
  }

  function drawPinIcon(c, kind, x, y, sc, col) {
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
    if (kind === 'garage') {
      c.beginPath(); c.moveTo(-7, 1); c.lineTo(0, -6); c.lineTo(7, 1); c.lineTo(7, 7); c.lineTo(-7, 7); c.closePath(); c.stroke();
      c.fillRect(-3, 2, 6, 5);
    } else if (kind === 'shop') {
      c.beginPath(); c.moveTo(-8, 2); c.lineTo(-5, -4); c.lineTo(5, -4); c.lineTo(8, 2); c.lineTo(8, 6); c.lineTo(-8, 6); c.closePath(); c.stroke();
      c.beginPath(); c.arc(-4.5, 6, 2, 0, 7); c.arc(4.5, 6, 2, 0, 7); c.fill();
    } else if (kind === 'boss') {
      c.beginPath(); c.moveTo(-7, 5); c.lineTo(-8, -4); c.lineTo(-3, 0); c.lineTo(0, -6); c.lineTo(3, 0); c.lineTo(8, -4); c.lineTo(7, 5); c.closePath(); c.fill();
    } else if (kind === 'story') {
      c.beginPath();
      for (let k = 0; k < 5; k++) {
        const a1 = -Math.PI / 2 + k * Math.PI * 2 / 5, a2 = a1 + Math.PI / 5;
        c[k ? 'lineTo' : 'moveTo'](Math.cos(a1) * 7.5, Math.sin(a1) * 7.5);
        c.lineTo(Math.cos(a2) * 3.4, Math.sin(a2) * 3.4);
      }
      c.closePath(); c.fill();
    } else if (kind === 'race') {
      c.beginPath(); c.moveTo(-5, 7); c.lineTo(-5, -6); c.lineTo(6, -6); c.lineTo(3, -2); c.lineTo(6, 2); c.lineTo(-5, 2); c.stroke();
    } else if (kind === 'drift') {
      c.beginPath(); c.moveTo(-7, 6); c.bezierCurveTo(-7, -5, 7, 5, 7, -6); c.stroke();
      c.beginPath(); c.moveTo(4, -4); c.lineTo(7, -7); c.lineTo(10, -4); c.stroke();
    } else if (kind === 'order') {
      c.strokeRect(-7, -3, 14, 10);
      c.beginPath(); c.moveTo(-3, -3); c.lineTo(-3, -6); c.lineTo(3, -6); c.lineTo(3, -3); c.stroke();
    } else if (kind === 'online') {
      c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.stroke();
      c.beginPath(); c.moveTo(-6.5, 0); c.lineTo(6.5, 0); c.moveTo(0, -6.5); c.lineTo(0, 6.5); c.stroke();
    }
    c.restore();
  }

  function getMinZoom() {
    if (!canvas) return 0.42;
    const vw = canvas.clientWidth || 360, vh = canvas.clientHeight || 640;
    return Math.max(0.32, Math.min(0.75, Math.max(vw / W, vh / H) * 0.92));
  }
  function clampTarget() {
    const mz = getMinZoom();
    tgt.z = Math.max(mz, Math.min(2.2, tgt.z));
    tgt.x = Math.max(130, Math.min(W - 130, tgt.x));
    tgt.y = Math.max(100, Math.min(H - 100, tgt.y));
  }
  function worldToScreen(wx, wy, vw, vh) {
    return [(wx - cam.x) * cam.z + vw * 0.5, (wy - cam.y) * cam.z + vh * 0.5];
  }
  function screenToWorld(sx, sy, vw, vh) {
    return [cam.x + (sx - vw * 0.5) / cam.z, cam.y + (sy - vh * 0.5) / cam.z];
  }

  // ===== ГЛАВНЫЙ КАДР ГЛОБАЛЬНОЙ КАРТЫ =====
  function render(now) {
    rafId = requestAnimationFrame(render);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (!active || !canvas || !ctx) return;

    const vw = canvas.clientWidth, vh = canvas.clientHeight;
    if (!vw || !vh) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, vw, vh);

    // 1. Базовая карта мира + трафик + ЖИВЫЕ 2.5D-НЕБОСКРЁБЫ
    ctx.save();
    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);

    if (baseCanvas) ctx.drawImage(baseCanvas, 0, 0);

    // Ночной трафик вдоль дорог
    for (const tr of traffic) {
      const curve = ROADS[tr.roadIdx].curve;
      tr.t += tr.spd * tr.dir * dt;
      if (tr.t >= curve.length - 1) { tr.t = curve.length - 1; tr.dir = -1; }
      if (tr.t <= 0) { tr.t = 0; tr.dir = 1; }
      const idx = Math.floor(tr.t), frac = tr.t - idx;
      const a = curve[idx], b = curve[Math.min(curve.length - 1, idx + 1)];
      const px = a[0] + (b[0] - a[0]) * frac, py = a[1] + (b[1] - a[1]) * frac;
      ctx.fillStyle = tr.dir > 0 ? 'rgba(255, 228, 165, 0.85)' : 'rgba(220, 58, 70, 0.78)';
      ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill();
    }

    // Динамическая 2.5D-экструзия высоток от позиции камеры!
    for (const lm of landmarks) {
      const bCx = lm.x + lm.w * 0.5, bCy = lm.y + lm.h * 0.5;
      const dx = Math.max(-36, Math.min(36, (bCx - cam.x) * lm.hMul));
      const dy = Math.max(-36, Math.min(36, (bCy - cam.y) * lm.hMul - 8));
      draw25DBuilding(ctx, lm.x, lm.y, lm.w, lm.h, lm.floors, lm.wall, lm.roof, dx, dy, lm.seed);
      if (lm.beacon && Math.sin(animT * 3.5 + lm.seed) > 0.25) {
        ctx.fillStyle = '#e04250';
        ctx.beginPath(); ctx.arc(lm.x + dx + lm.w * 0.5, lm.y + dy + lm.h * 0.5, 2.4, 0, 7); ctx.fill();
      }
    }
    ctx.restore();

    // 2. Подписи районов (аккуратные тёмные таблички)
    const S = hooks.getState?.() || { rep: 0 };
    const byLoc = hooks.getOnline?.()?.byLoc || {};
    const DIST = window.NDData?.DIST || [];

    DIST.forEach((d, k) => {
      const [sx, sy] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      if (sx < -120 || sx > vw + 120 || sy < -60 || sy > vh + 60) return;
      const locked = S.rep < d.rep;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 10px "JetBrains Mono",monospace';
      const label = d.n.toUpperCase();
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = locked ? 'rgba(11, 14, 21, 0.72)' : 'rgba(12, 15, 22, 0.90)';
      rrect(ctx, sx - tw * 0.5 - 12, sy + 16, tw + 24, 20, 5); ctx.fill();
      ctx.strokeStyle = locked ? '#2b3242' : d.col; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = locked ? '#6b758a' : '#eef2fa';
      ctx.fillText(label, sx, sy + 29.5);
      if (byLoc[k]) {
        ctx.fillStyle = '#3fb977'; ctx.font = '700 8.5px "JetBrains Mono",monospace';
        ctx.fillText(`● ${byLoc[k]}`, sx, sy + 46);
      }
      ctx.restore();
    });

    // 3. Просторные маркеры POI (медальоны в стиле референса)
    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    visiblePois.forEach(p => {
      const [sx, sy] = worldToScreen(p.x, p.y, vw, vh);
      if (sx < -42 || sx > vw + 42 || sy < -42 || sy > vh + 42) return;
      const isSel = p.id === selectedId;
      const r = isSel ? 21 : (p.isNext ? 19 : 16);

      ctx.save();
      if (p.isNext || isSel) {
        const pulse = (animT * 1.35) % 1;
        ctx.strokeStyle = isSel ? '#ffffff' : p.col;
        ctx.globalAlpha = (1 - pulse) * 0.75; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, r + pulse * 19, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Внешняя тень и двойная окантовка медальона
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath(); ctx.arc(sx, sy + 2.5, r + 1.5, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = p.locked ? 'rgba(18, 22, 32, 0.88)' : 'rgba(15, 19, 28, 0.96)';
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = isSel ? '#ffffff' : (p.locked ? '#3c4559' : p.col);
      ctx.lineWidth = isSel ? 2.6 : 2.2; ctx.stroke();

      drawPinIcon(ctx, p.kind, sx, sy, isSel ? 1.05 : 0.9, p.locked ? '#626d85' : (p.kind === 'boss' || p.kind === 'story' ? '#f0c44d' : '#eef2fa'));

      if (p.kind === 'boss' && p.boss) {
        ctx.fillStyle = p.locked ? '#2a3142' : '#9e2634';
        rrect(ctx, sx + 7, sy - r - 4, 25, 14, 4); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '700 8px "JetBrains Mono",monospace'; ctx.textAlign = 'center';
        ctx.fillText('#' + p.boss.rank, sx + 19.5, sy - r + 5.5);
      } else if (p.kind === 'story') {
        ctx.fillStyle = '#d99a38';
        rrect(ctx, sx + 7, sy - r - 4, 34, 14, 4); ctx.fill();
        ctx.fillStyle = '#120e06'; ctx.font = '700 7.5px "JetBrains Mono",monospace'; ctx.textAlign = 'center';
        ctx.fillText('СЮЖЕТ', sx + 24, sy - r + 5.5);
      }
      ctx.restore();
    });
  }

  function handleTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left, sy = clientY - rect.top;
    const vw = rect.width, vh = rect.height;

    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    let hitPoi = null, bestD = 34;
    for (const p of visiblePois) {
      const [px, py] = worldToScreen(p.x, p.y, vw, vh);
      const d = Math.hypot(sx - px, sy - py);
      if (d < bestD) { bestD = d; hitPoi = p; }
    }
    if (hitPoi) {
      selectedId = hitPoi.id;
      tgt.x = hitPoi.x; tgt.y = hitPoi.y + 45 / tgt.z;
      tgt.z = Math.max(tgt.z, 0.88);
      clampTarget();
      hooks.onSelectPOI?.(hitPoi);
      return;
    }

    const DIST = window.NDData?.DIST || [];
    for (let k = 0; k < DIST.length; k++) {
      const d = DIST[k];
      const [px, py] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      if (Math.hypot(sx - px, sy - (py + 26)) < 50) {
        selectedId = null;
        focusDistrict(k, 0.96);
        hooks.onSelectDistrict?.(k, d);
        return;
      }
    }
    selectedId = null;
    hooks.onTapEmpty?.();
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
      const p = pointers.get(e.pointerId);
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 1) {
        dragMoved += Math.hypot(dx, dy);
        if (dragMoved > 4) {
          tgt.x -= dx / cam.z; tgt.y -= dy / cam.z;
          vel.x = (-dx / cam.z) * 16; vel.y = (-dy / cam.z) * 16;
          clampTarget();
        }
      } else if (pointers.size === 2) {
        dragMoved = 99;
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
        if (prevPinchDist > 0) {
          tgt.z *= dist / prevPinchDist;
          tgt.x -= (mid.x - prevPinchMid.x) / cam.z;
          tgt.y -= (mid.y - prevPinchMid.y) / cam.z;
          clampTarget();
        }
        prevPinchDist = dist; prevPinchMid = mid;
      }
    });

    const onUp = e => {
      if (!pointers.has(e.pointerId)) return;
      const wasSingle = pointers.size === 1;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = 0;
      if (active && wasSingle && dragMoved < 10) handleTap(e.clientX, e.clientY);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => canvas.addEventListener(ev, onUp));

    canvas.addEventListener('wheel', e => {
      if (!active) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const [wx0, wy0] = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
      tgt.z *= e.deltaY < 0 ? 1.15 : 0.87;
      clampTarget();
      const wx1 = cam.x + (e.clientX - rect.left - rect.width * 0.5) / tgt.z;
      const wy1 = cam.y + (e.clientY - rect.top - rect.height * 0.5) / tgt.z;
      tgt.x += (wx0 - wx1) * 0.5; tgt.y += (wy0 - wy1) * 0.5;
      clampTarget();
    }, { passive: false });
  }

  function focusDistrict(dk, z = 0.96) {
    const d = window.NDData?.DIST?.[dk]; if (!d) return;
    tgt.x = d.mapX * W; tgt.y = d.mapY * H; tgt.z = z; clampTarget();
  }
  function focusPOI(id, z = 1.08) {
    const p = pois.find(x => x.id === id); if (!p) return;
    selectedId = p.id; tgt.x = p.x; tgt.y = p.y + 40 / z; tgt.z = z; clampTarget();
  }
  function zoomBy(factor) { tgt.z *= factor; clampTarget(); }
  function resetView() { tgt.x = W * 0.49; tgt.y = H * 0.49; tgt.z = Math.max(getMinZoom(), 0.56); clampTarget(); }
  function setFilter(f) { activeFilter = f || 'all'; }
  function setActive(v) { active = !!v; }
  function clearSelection() { selectedId = null; }

  function init(canvasEl, h) {
    canvas = canvasEl; ctx = canvas.getContext('2d'); hooks = h || {};
    baseCanvas = buildBaseMap();
    initTraffic();
    refreshPOIs();
    bindEvents();
    resetView();
    cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z;
    if (!rafId) rafId = requestAnimationFrame(render);
  }

  window.NDMap = {
    init, setActive, refreshPOIs, focusDistrict, focusPOI,
    zoomBy, resetView, setFilter, clearSelection,
    getPOIs: () => pois,
    getSelected: () => pois.find(p => p.id === selectedId) || null
  };
})();
