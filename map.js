(() => {
  'use strict';

  const W = 1600, H = 1100;

  let canvas = null, ctx = null, baseCanvas = null;
  let hooks = {};
  let active = true, rafId = 0, lastT = performance.now(), animT = 0;

  const cam = { x: W * 0.48, y: H * 0.48, z: 0.72 };
  const tgt = { x: W * 0.48, y: H * 0.48, z: 0.72 };
  const vel = { x: 0, y: 0 };

  let pois = [];
  let selectedId = null;
  let activeFilter = 'all'; // 'all' | 'boss' | 'race' | 'order' | 'place'
  const pointers = new Map();
  let dragMoved = 0, prevPinchDist = 0, prevPinchMid = null;
  const traffic = [];

  // Безопасный скруглённый прямоугольник для iOS Safari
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

  // Плавная интерполяция Catmull-Rom для изогнутых дорог и серпантинов
  function sampleSpline(pts, segs = 14) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < segs; s++) {
        const t = s / segs, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * (
          (2 * p1[0]) +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
        );
        const y = 0.5 * (
          (2 * p1[1]) +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
        );
        out.push([x, y]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // ===== ДОРОЖНАЯ СЕТЬ ГОРОДА (НЕЛИНЕЙНЫЕ МАГИСТРАЛИ, СЕРПАНТИНЫ, ПОБЕРЕЖЬЕ, КОЛЬЦА) =====
  const ROADS_RAW = [
    // Главная прибрежная магистраль (Порт -> Подполье -> Стрит-район -> Элитный -> Аэропорт)
    { type: 'hwy', pts: [[160, 880], [340, 865], [560, 935], [790, 925], [1040, 855], [1220, 770], [1345, 595], [1335, 395], [1275, 250]] },
    // Северная объездная трасса (Загород -> Промзона -> Аэропорт)
    { type: 'hwy', pts: [[210, 175], [440, 155], [735, 195], [1010, 180], [1275, 250]] },
    // Центральная скоростная ось (Промзона -> Центр -> Подполье)
    { type: 'hwy', pts: [[735, 195], [755, 355], [768, 528], [775, 725], [790, 925]] },
    // Западная дуга (Дрифт-зона -> Центр -> Элитный район)
    { type: 'main', pts: [[400, 375], [575, 455], [768, 528], [1025, 545], [1315, 550]] },
    // Горный серпантин (Загород -> Дрифт-зона)
    { type: 'serp', pts: [[210, 175], [140, 225], [270, 260], [175, 315], [305, 340], [400, 375]] },
    // Портовая магистраль (Дрифт-зона -> Порт)
    { type: 'main', pts: [[400, 375], [315, 525], [275, 685], [335, 845]] },
    // Юго-восточная диагональ (Центр -> Стрит-район)
    { type: 'main', pts: [[768, 528], [940, 645], [1150, 810]] },
    // Северо-восточный проспект (Центр -> Аэропорт)
    { type: 'main', pts: [[768, 528], [975, 415], [1155, 315], [1275, 250]] },
    // Промышленные и узкие переулки (Промзона <-> Дрифт, Центр <-> Порт, Подполье <-> Порт)
    { type: 'alley', pts: [[400, 375], [550, 285], [735, 195]] },
    { type: 'alley', pts: [[335, 845], [545, 745], [768, 528]] },
    { type: 'alley', pts: [[560, 935], [645, 815], [775, 725]] },
    { type: 'alley', pts: [[975, 415], [1065, 500], [1025, 545]] },
    { type: 'alley', pts: [[1150, 810], [1275, 675], [1315, 550]] },
    { type: 'alley', pts: [[575, 455], [640, 605], [775, 725]] },
    { type: 'alley', pts: [[735, 195], [895, 285], [975, 415]] }
  ];

  const ROADS = ROADS_RAW.map(r => ({ ...r, curve: sampleSpline(r.pts, r.type === 'serp' ? 16 : 12) }));

  // Круговые перекрёстки и развязки
  const ROUNDABOUTS = [
    { x: 768, y: 528, r: 34, label: 'ЦЕНТРАЛЬНОЕ КОЛЬЦО' },
    { x: 400, y: 375, r: 24, label: '' },
    { x: 1025, y: 545, r: 22, label: '' }
  ];

  // Инициализация живого ночного трафика на кривых дорогах
  function initTraffic() {
    traffic.length = 0;
    for (let i = 0; i < 42; i++) {
      const roadIdx = i % ROADS.length;
      const road = ROADS[roadIdx];
      traffic.push({
        roadIdx,
        t: Math.random() * (road.curve.length - 1),
        dir: i % 2 === 0 ? 1 : -1,
        spd: (road.type === 'hwy' ? 2.6 : (road.type === 'main' ? 1.8 : 1.2)) * (0.75 + Math.random() * 0.5)
      });
    }
  }

  // ===== ПРЕДВАРИТЕЛЬНАЯ ОТРИСОВКА БОГАТОЙ БАЗЫ КАРТЫ (1600×1100) =====
  function buildBaseMap() {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const DIST = window.NDData?.DIST || [];

    // 1. Глубокий ночной залив / океан
    const seaG = x.createLinearGradient(0, 0, W, H);
    seaG.addColorStop(0, '#070b13');
    seaG.addColorStop(0.55, '#09101c');
    seaG.addColorStop(1, '#060a12');
    x.fillStyle = seaG;
    x.fillRect(0, 0, W, H);

    // Изобаты (линии глубины воды)
    x.strokeStyle = 'rgba(72, 118, 168, 0.08)';
    x.lineWidth = 1.5;
    for (let r = 1; r <= 5; r++) {
      x.beginPath();
      x.moveTo(0, H - 140 + r * 26);
      x.bezierCurveTo(360, H - 220 + r * 20, 740, H - 70 + r * 18, 1160, H - 180 + r * 22);
      x.bezierCurveTo(1380, H - 240 + r * 18, W - 90, 540, W - 40 + r * 16, 120);
      x.stroke();
    }

    // 2. Суша (органический силуэт полуострова)
    x.save();
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(W - 150, 0);
    x.bezierCurveTo(W - 80, 120, W - 120, 290, W - 165, 420);
    x.bezierCurveTo(W - 105, 545, W - 150, 690, W - 260, 815);
    x.bezierCurveTo(1160, 935, 970, 995, 760, 985);
    x.bezierCurveTo(560, 975, 465, 920, 325, 930);
    x.bezierCurveTo(190, 940, 85, 860, 45, 745);
    x.bezierCurveTo(12, 645, 32, 480, 0, 390);
    x.closePath();

    const landG = x.createRadialGradient(W * 0.48, H * 0.46, 120, W * 0.48, H * 0.46, 980);
    landG.addColorStop(0, '#161b26');
    landG.addColorStop(0.55, '#11151f');
    landG.addColorStop(1, '#0c1018');
    x.fillStyle = landG;
    x.fill();

    // Подсветка береговой линии
    x.strokeStyle = 'rgba(92, 148, 204, 0.28)';
    x.lineWidth = 4;
    x.stroke();
    x.clip();

    // Тактическая тонкая координатная сетка
    x.strokeStyle = 'rgba(255, 255, 255, 0.022)';
    x.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 64) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = 0; gy < H; gy += 64) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }

    // 3. Топографические высоты в Загороде (северо-запад)
    x.strokeStyle = 'rgba(63, 185, 119, 0.14)';
    x.lineWidth = 1.4;
    for (let k = 1; k <= 6; k++) {
      x.beginPath();
      x.ellipse(175, 165, 48 * k, 32 * k, -0.35, 0, Math.PI * 2);
      x.stroke();
    }

    // 4. Подсветка территорий всех 9 районов
    DIST.forEach(d => {
      const dx = d.mapX * W, dy = d.mapY * H;
      const rad = d.id === 'center' ? 230 : 185;
      const g = x.createRadialGradient(dx, dy, 16, dx, dy, rad);
      g.addColorStop(0, d.col + '33');
      g.addColorStop(0.6, d.col + '12');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.beginPath(); x.arc(dx, dy, rad, 0, Math.PI * 2); x.fill();
    });

    // 5. Уникальные архитектурные детали районов
    // 5a. Застройка Центра и Стрит-района (кварталы разного размера)
    const drawBlocks = (cx, cy, count, spread, seed) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (Math.sin(i * 12.7 + seed) * 0.4);
        const r = 34 + (Math.abs(Math.sin(i * 5.3 + seed)) * spread);
        const bx = cx + Math.cos(a) * r, by = cy + Math.sin(a) * r * 0.8;
        const bw = 14 + (i % 4) * 7, bh = 12 + ((i * 3) % 4) * 6;
        x.save();
        x.translate(bx, by);
        x.rotate(((i % 5) - 2) * 0.16);
        x.fillStyle = i % 3 === 0 ? '#1d2434' : '#181e2c';
        x.fillRect(-bw / 2, -bh / 2, bw, bh);
        x.strokeStyle = 'rgba(255,255,255,0.06)';
        x.lineWidth = 1;
        x.strokeRect(-bw / 2, -bh / 2, bw, bh);
        x.restore();
      }
    };
    drawBlocks(768, 528, 65, 165, 1);
    drawBlocks(1152, 814, 38, 120, 4);
    drawBlocks(1312, 550, 30, 105, 8);
    drawBlocks(736, 198, 28, 110, 12);

    // 5b. Дрифт-арена Сакура (овальный трек + розовые кроны сакур)
    x.save();
    x.translate(400, 375);
    x.rotate(-0.22);
    x.strokeStyle = 'rgba(155, 114, 242, 0.38)';
    x.lineWidth = 14;
    x.beginPath(); x.ellipse(-34, -22, 62, 34, 0, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(232, 121, 198, 0.5)';
    x.lineWidth = 2;
    x.setLineDash([6, 6]);
    x.beginPath(); x.ellipse(-34, -22, 62, 34, 0, 0, Math.PI * 2); x.stroke();
    x.setLineDash([]);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      x.fillStyle = 'rgba(232, 121, 198, 0.32)';
      x.beginPath(); x.arc(-34 + Math.cos(a) * 78, -22 + Math.sin(a) * 48, 8, 0, Math.PI * 2); x.fill();
    }
    x.restore();

    // 5c. Аэропорт (взлётно-посадочная полоса 09L / 27R + ангары)
    x.save();
    x.translate(1295, 255);
    x.rotate(-0.34);
    x.fillStyle = '#1c2330';
    x.fillRect(-135, -24, 270, 48);
    x.strokeStyle = 'rgba(255,255,255,0.22)';
    x.lineWidth = 1.5;
    x.strokeRect(-135, -24, 270, 48);
    x.strokeStyle = 'rgba(255,255,255,0.5)';
    x.setLineDash([14, 12]);
    x.beginPath(); x.moveTo(-115, 0); x.lineTo(115, 0); x.stroke();
    x.setLineDash([]);
    x.fillStyle = 'rgba(255,255,255,0.45)';
    x.font = '700 9px "JetBrains Mono",monospace';
    x.textAlign = 'center';
    x.fillText('09L', -118, 3); x.fillText('27R', 118, 3);
    x.fillStyle = '#252e40';
    x.fillRect(-68, -56, 46, 22); x.fillRect(10, -56, 54, 22);
    x.restore();

    // 5d. Портовые пирсы и контейнеры (юго-запад)
    x.fillStyle = '#1b2433';
    for (let k = 0; k < 4; k++) {
      const px = 215 + k * 42, py = 865 + (k % 2) * 14;
      x.fillRect(px, py, 24, 62);
      x.fillStyle = k % 2 ? '#6e2c34' : '#284a6e';
      x.fillRect(px + 4, py + 8, 16, 12);
      x.fillRect(px + 4, py + 26, 16, 12);
      x.fillStyle = '#1b2433';
    }

    // 5e. Подпольная Драг-Арена (прямой стрип 402м с трибунами)
    x.save();
    x.translate(785, 922);
    x.fillStyle = '#241a24';
    rrect(x, -95, -24, 190, 48, 8); x.fill();
    x.strokeStyle = 'rgba(184, 40, 56, 0.55)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#141720'; x.fillRect(-84, -10, 168, 20);
    x.strokeStyle = 'rgba(232, 186, 74, 0.55)'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(-80, 0); x.lineTo(80, 0); x.stroke();
    x.restore();

    // 6. Отрисовка нелинейных дорог (3 прохода: тень -> полотно -> разметка)
    const strokeRoadPath = curve => {
      x.beginPath();
      curve.forEach(([px, py], idx) => (idx === 0 ? x.moveTo(px, py) : x.lineTo(px, py)));
      x.stroke();
    };

    x.lineCap = 'round'; x.lineJoin = 'round';
    // Подложка / бордюр
    ROADS.forEach(r => {
      x.strokeStyle = r.type === 'hwy' ? '#090c12' : '#0b0e15';
      x.lineWidth = r.type === 'hwy' ? 20 : (r.type === 'main' ? 14 : (r.type === 'serp' ? 12 : 8));
      strokeRoadPath(r.curve);
    });
    // Основной асфальт
    ROADS.forEach(r => {
      x.strokeStyle = r.type === 'hwy' ? '#272f42' : (r.type === 'main' ? '#222838' : (r.type === 'serp' ? '#262d36' : '#1a202d'));
      x.lineWidth = r.type === 'hwy' ? 15 : (r.type === 'main' ? 10 : (r.type === 'serp' ? 8.5 : 5.5));
      strokeRoadPath(r.curve);
    });
    // Осевая разметка
    ROADS.forEach(r => {
      if (r.type === 'alley') return;
      x.strokeStyle = r.type === 'hwy' ? 'rgba(217, 154, 56, 0.52)' : 'rgba(220, 228, 244, 0.24)';
      x.lineWidth = r.type === 'hwy' ? 1.8 : 1.2;
      x.setLineDash(r.type === 'hwy' ? [12, 10] : [7, 8]);
      strokeRoadPath(r.curve);
    });
    x.setLineDash([]);

    // 7. Кольцевые развязки
    ROUNDABOUTS.forEach(rb => {
      x.fillStyle = '#0a0d14';
      x.beginPath(); x.arc(rb.x, rb.y, rb.r + 4, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#272f42';
      x.beginPath(); x.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(217, 154, 56, 0.55)'; x.lineWidth = 1.5; x.setLineDash([7, 6]);
      x.beginPath(); x.arc(rb.x, rb.y, rb.r - 7, 0, Math.PI * 2); x.stroke();
      x.setLineDash([]);
      x.fillStyle = '#121722';
      x.beginPath(); x.arc(rb.x, rb.y, rb.r - 14, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(184, 50, 66, 0.5)'; x.lineWidth = 1.5; x.stroke();
    });

    x.restore(); // снятие clip суши
    return c;
  }

  // ===== ГЕНЕРАЦИЯ ТОЧЕК ИНТЕРЕСА (POI) НА КАРТЕ =====
  function refreshPOIs() {
    const S = hooks.getState?.();
    const { DIST, BOSSES, ORDER_POOL } = window.NDData || {};
    if (!S || !DIST || !BOSSES) return;

    const list = [];
    const defeated = S.bossDef || {};

    // 1. Постоянные ключевые локации (Гараж, Магазин, Дрифт-арена, Онлайн-хаб)
    list.push({
      id: 'poi_garage', kind: 'garage', cat: 'place', x: 718, y: 495, col: '#d99a38',
      title: 'Главный Гараж', sub: 'Тюнинг, КПП, подвеска и наклейки', dk: 0
    });
    list.push({
      id: 'poi_shop', kind: 'shop', cat: 'place', x: 838, y: 492, col: '#52a5e0',
      title: 'Автосалон и Кейсы', sub: '40 машин и премиум-кейсы', dk: 0
    });
    list.push({
      id: 'poi_drift', kind: 'drift', cat: 'race', x: 365, y: 352, col: '#8c5ad9',
      title: 'Дрифт-арена Сакура', sub: 'Свободный дрифт и парные заезды', dk: 1, locked: S.rep < DIST[1].rep
    });
    list.push({
      id: 'poi_online', kind: 'online', cat: 'race', x: 1095, y: 765, col: '#3fb977',
      title: 'Онлайн-лига и P2P', sub: 'Живые заезды, рейтинг ELO и комнаты', dk: 4
    });

    // 2. Главные драг-трассы в каждом районе (9 точек)
    DIST.forEach((d, k) => {
      const ox = d.id === 'center' ? 58 : (d.id === 'drift' ? 56 : 0);
      const oy = d.id === 'center' ? 58 : (d.id === 'drift' ? 42 : 0);
      list.push({
        id: 'poi_race_' + k, kind: 'race', cat: 'race',
        x: d.mapX * W + ox, y: d.mapY * H + oy, col: d.col,
        title: d.full, sub: `${d.dist}м · ${d.surface}`, dk: k,
        locked: S.rep < d.rep, reqRep: d.rep
      });
    });

    // 3. Активные боссы Чёрного Списка (показываем следующего непобеждённого в каждом районе + главного следующего босса)
    const nextGlobalBoss = BOSSES.find(b => !defeated[b.id]);
    const shownPerDist = {};
    BOSSES.forEach(b => {
      if (defeated[b.id]) return;
      if (shownPerDist[b.distIdx]) return;
      shownPerDist[b.distIdx] = true;
      const d = DIST[b.distIdx];
      const isNext = nextGlobalBoss && nextGlobalBoss.id === b.id;
      const locked = S.rep < b.repReq;
      list.push({
        id: 'poi_boss_' + b.rank, kind: 'boss', cat: 'boss',
        x: d.mapX * W - 54, y: d.mapY * H - 36,
        col: isNext ? '#c93446' : '#9e2634',
        title: `#${b.rank} ${b.name} «${b.nick}»`,
        sub: `${b.challenge} · ${b.hp} л.с.`,
        dk: b.distIdx, boss: b, isNext, locked, reqRep: b.repReq
      });
    });

    // 4. Заказы (4 ключевые точки контрактов по карте)
    [ORDER_POOL[0], ORDER_POOL[2], ORDER_POOL[5], ORDER_POOL[8]].forEach((ord, idx) => {
      if (!ord) return;
      const d = DIST[ord.dk] || DIST[0];
      list.push({
        id: 'poi_ord_' + ord.id, kind: 'order', cat: 'order',
        x: d.mapX * W + 56, y: d.mapY * H - 34 + (idx % 2) * 14,
        col: '#d99a38', title: ord.title, sub: `${ord.route} · $${ord.pay.toLocaleString('en-US')}`,
        dk: ord.dk, order: ord, locked: S.rep < d.rep
      });
    });

    pois = list;
  }

  // ===== ВЕКТОРНЫЕ ИКОНКИ МАРКЕРОВ (БЕЗ ЭМОДЗИ) =====
  function drawPinIcon(c, kind, x, y, sc, col) {
    c.save();
    c.translate(x, y);
    c.scale(sc, sc);
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
    if (kind === 'garage') {
      c.beginPath(); c.moveTo(-7, 1); c.lineTo(0, -6); c.lineTo(7, 1); c.lineTo(7, 7); c.lineTo(-7, 7); c.closePath(); c.stroke();
      c.fillRect(-3, 2, 6, 5);
    } else if (kind === 'shop') {
      c.beginPath(); c.moveTo(-8, 2); c.lineTo(-5, -4); c.lineTo(5, -4); c.lineTo(8, 2); c.lineTo(8, 6); c.lineTo(-8, 6); c.closePath(); c.stroke();
      c.beginPath(); c.arc(-4.5, 6, 2, 0, 7); c.arc(4.5, 6, 2, 0, 7); c.fill();
    } else if (kind === 'boss') {
      c.beginPath(); c.moveTo(-7, 5); c.lineTo(-8, -4); c.lineTo(-3, 0); c.lineTo(0, -6); c.lineTo(3, 0); c.lineTo(8, -4); c.lineTo(7, 5); c.closePath(); c.fill();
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

  // ===== ПРЕОБРАЗОВАНИЕ КООРДИНАТ И КАМЕРА =====
  function getMinZoom() {
    if (!canvas) return 0.45;
    const vw = canvas.clientWidth || 360, vh = canvas.clientHeight || 640;
    return Math.max(0.36, Math.min(0.8, Math.max(vw / W, vh / H) * 0.92));
  }
  function clampTarget() {
    const mz = getMinZoom();
    tgt.z = Math.max(mz, Math.min(2.2, tgt.z));
    tgt.x = Math.max(120, Math.min(W - 120, tgt.x));
    tgt.y = Math.max(90, Math.min(H - 90, tgt.y));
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
    // Инерция после свайпа
    if (pointers.size === 0 && (Math.abs(vel.x) > 0.2 || Math.abs(vel.y) > 0.2)) {
      tgt.x += vel.x * dt; tgt.y += vel.y * dt;
      vel.x *= Math.exp(-6.5 * dt); vel.y *= Math.exp(-6.5 * dt);
      clampTarget();
    }
    cam.x += (tgt.x - cam.x) * Math.min(1, dt * 11);
    cam.y += (tgt.y - cam.y) * Math.min(1, dt * 11);
    cam.z += (tgt.z - cam.z) * Math.min(1, dt * 11);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070a11';
    ctx.fillRect(0, 0, vw, vh);

    // 1. Базовая карта мира
    ctx.save();
    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);

    if (baseCanvas) ctx.drawImage(baseCanvas, 0, 0);

    // 2. Живые огни ночного трафика вдоль изогнутых дорог
    for (const tr of traffic) {
      const curve = ROADS[tr.roadIdx].curve;
      tr.t += tr.spd * tr.dir * dt;
      if (tr.t >= curve.length - 1) { tr.t = curve.length - 1; tr.dir = -1; }
      if (tr.t <= 0) { tr.t = 0; tr.dir = 1; }
      const idx = Math.floor(tr.t), frac = tr.t - idx;
      const a = curve[idx], b = curve[Math.min(curve.length - 1, idx + 1)];
      const px = a[0] + (b[0] - a[0]) * frac;
      const py = a[1] + (b[1] - a[1]) * frac;
      ctx.fillStyle = tr.dir > 0 ? 'rgba(255, 232, 175, 0.78)' : 'rgba(220, 62, 74, 0.72)';
      ctx.beginPath(); ctx.arc(px, py, 2.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 3. Подписи районов и живой онлайн в каждом районе (в экранных пикселях для идеальной чёткости)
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
      ctx.fillStyle = locked ? 'rgba(12, 15, 22, 0.65)' : 'rgba(12, 15, 22, 0.82)';
      rrect(ctx, sx - tw * 0.5 - 10, sy + 20, tw + 20, 18, 4); ctx.fill();
      ctx.strokeStyle = locked ? '#2b3242' : d.col; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = locked ? '#6c768a' : '#e6ebf5';
      ctx.fillText(label, sx, sy + 32.5);
      if (byLoc[k]) {
        ctx.fillStyle = '#3fb977';
        ctx.font = '700 8.5px "JetBrains Mono",monospace';
        ctx.fillText(`● ${byLoc[k]}`, sx, sy + 49);
      }
      ctx.restore();
    });

    // 4. Интерактивные точки интереса (POI)
    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    visiblePois.forEach(p => {
      const [sx, sy] = worldToScreen(p.x, p.y, vw, vh);
      if (sx < -40 || sx > vw + 40 || sy < -40 || sy > vh + 40) return;
      const isSel = p.id === selectedId;
      const r = isSel ? 19 : (p.isNext ? 17 : 14);

      ctx.save();
      // Пульсирующая волна у следующего босса Чёрного Списка и у выбранного маркера
      if (p.isNext || isSel) {
        const pulse = (animT * 1.4) % 1;
        ctx.strokeStyle = isSel ? '#ffffff' : p.col;
        ctx.globalAlpha = (1 - pulse) * 0.7;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, r + pulse * 18, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Шестиугольный/круглый тактический маркер в стиле NFS
      ctx.fillStyle = p.locked ? 'rgba(18, 22, 32, 0.85)' : 'rgba(14, 17, 25, 0.94)';
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isSel ? '#ffffff' : (p.locked ? '#3c4459' : p.col);
      ctx.lineWidth = isSel ? 2.5 : 2;
      ctx.stroke();

      drawPinIcon(ctx, p.kind, sx, sy, isSel ? 1.0 : 0.85, p.locked ? '#626d85' : (p.kind === 'boss' ? '#f0c44d' : '#eef2fa'));

      // Бейдж ранга для боссов (#30..#1)
      if (p.kind === 'boss' && p.boss) {
        ctx.fillStyle = p.locked ? '#2a3142' : '#9e2634';
        rrect(ctx, sx + 6, sy - r - 4, 24, 13, 3); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 8px "JetBrains Mono",monospace';
        ctx.textAlign = 'center';
        ctx.fillText('#' + p.boss.rank, sx + 18, sy - r + 5);
      }
      ctx.restore();
    });
  }

  // ===== ОБРАБОТКА КАСАНИЙ, ЗУМА И ВЫБОРА ТОЧЕК =====
  function handleTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left, sy = clientY - rect.top;
    const vw = rect.width, vh = rect.height;

    const visiblePois = activeFilter === 'all' ? pois : pois.filter(p => p.cat === activeFilter);
    let hitPoi = null, bestD = 30;
    for (const p of visiblePois) {
      const [px, py] = worldToScreen(p.x, p.y, vw, vh);
      const d = Math.hypot(sx - px, sy - py);
      if (d < bestD) { bestD = d; hitPoi = p; }
    }
    if (hitPoi) {
      selectedId = hitPoi.id;
      tgt.x = hitPoi.x; tgt.y = hitPoi.y + 45 / tgt.z;
      tgt.z = Math.max(tgt.z, 0.95);
      clampTarget();
      hooks.onSelectPOI?.(hitPoi);
      return;
    }

    // Проверка нажатия на район
    const DIST = window.NDData?.DIST || [];
    for (let k = 0; k < DIST.length; k++) {
      const d = DIST[k];
      const [px, py] = worldToScreen(d.mapX * W, d.mapY * H, vw, vh);
      if (Math.hypot(sx - px, sy - (py + 28)) < 48) {
        selectedId = null;
        focusDistrict(k, 1.05);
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
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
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
          tgt.x -= dx / cam.z;
          tgt.y -= dy / cam.z;
          vel.x = (-dx / cam.z) * 16;
          vel.y = (-dy / cam.z) * 16;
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
        prevPinchDist = dist;
        prevPinchMid = mid;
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
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      tgt.z *= factor;
      clampTarget();
      const [wx1, wy1] = [cam.x + (e.clientX - rect.left - rect.width * 0.5) / tgt.z, cam.y + (e.clientY - rect.top - rect.height * 0.5) / tgt.z];
      tgt.x += (wx0 - wx1) * 0.5;
      tgt.y += (wy0 - wy1) * 0.5;
      clampTarget();
    }, { passive: false });
  }

  function focusDistrict(dk, z = 1.05) {
    const d = window.NDData?.DIST?.[dk];
    if (!d) return;
    tgt.x = d.mapX * W; tgt.y = d.mapY * H; tgt.z = z;
    clampTarget();
  }
  function focusPOI(id, z = 1.15) {
    const p = pois.find(x => x.id === id);
    if (!p) return;
    selectedId = p.id;
    tgt.x = p.x; tgt.y = p.y + 40 / z; tgt.z = z;
    clampTarget();
  }
  function zoomBy(factor) { tgt.z *= factor; clampTarget(); }
  function resetView() { tgt.x = W * 0.48; tgt.y = H * 0.48; tgt.z = Math.max(getMinZoom(), 0.62); clampTarget(); }
  function setFilter(f) { activeFilter = f || 'all'; }
  function setActive(v) { active = !!v; }
  function clearSelection() { selectedId = null; }

  function init(canvasEl, h) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    hooks = h || {};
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
