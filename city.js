(() => {
  'use strict';

  const WORLD_HALF_X = 3000, WORLD_HALF_Y = 2500;
  const CELL = 240;

  const JN = {
    delivery: 'ДОСТАВКА',
    black_cargo: 'ЧЁРНЫЙ ГРУЗ',
    checkpoints: 'ЧЕКПОИНТЫ',
    chase: 'ПОГОНЯ',
    speedtrap: 'РАДАР'
  };
  const MODE_NAMES = {
    free: 'СВОБОДНАЯ ЕЗДА',
    tag: 'ДОГОНЯЛКИ',
    knockout: 'ВЫШИБАЛЫ',
    cops: 'ПОБЕГ ОТ КОПОВ'
  };

  function hHash(n) {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  }

  // ===== 1. ГРАФ ЖИВОГО ГОРОДА (ПЛАВНЫЕ ДОРОГИ-СПЛАЙНЫ, НЕ СЕТКА) =====
  // 8 центров районов (id 0..7 совпадают с DIST) + 12 органических развязок
  const NODES = [
    { id: 0,  x: 0,     y: 0,     dk: 0, light: true },   // Центр
    { id: 1,  x: -80,   y: -1160, dk: 1, light: true },   // Промзона
    { id: 2,  x: -1580, y: -1080, dk: 2, light: false },  // Загород (Перевал)
    { id: 3,  x: 1120,  y: 940,   dk: 3, light: true },   // Стрит-район
    { id: 4,  x: -1460, y: 1060,  dk: 4, light: true },   // Порт
    { id: 5,  x: 1460,  y: -1120, dk: 5, light: false },  // Аэропорт
    { id: 6,  x: 1620,  y: 40,    dk: 6, light: true },   // Элитный
    { id: 7,  x: 20,    y: 1260,  dk: 7, light: true },   // Подполье

    { id: 8,  x: -760,  y: -420,  dk: 0, light: true },   // Западный бульвар
    { id: 9,  x: 780,   y: -440,  dk: 0, light: true },   // Северо-восточная дуга
    { id: 10, x: 740,   y: 460,   dk: 0, light: true },   // Юго-восточный проспект
    { id: 11, x: -720,  y: 480,   dk: 0, light: true },   // Юго-западный проспект
    { id: 12, x: -940,  y: -1360, dk: 1, light: false },  // Северный перевал
    { id: 13, x: 720,   y: -1380, dk: 5, light: false },  // Трасса к ВПП
    { id: 14, x: -1780, y: -120,  dk: 2, light: false },  // Горный серпантин
    { id: 15, x: -820,  y: 1280,  dk: 4, light: false },  // Портовая эстакада
    { id: 16, x: 1740,  y: -580,  dk: 6, light: false },  // Береговая дуга север
    { id: 17, x: 1700,  y: 640,   dk: 6, light: false },  // Береговая дуга юг
    { id: 18, x: 260,   y: -640,  dk: 0, light: true },   // Деловая площадь
    { id: 19, x: -240,  y: 660,   dk: 7, light: true }    // Южный въезд
  ];

  // Плавные кривые дороги с промежуточными контрольными точками (никаких 90° сеток)
  const RAW_EDGES = [
    // Центральное плавное кольцо
    { a: 8,  b: 18, type: 'main', ctrl: [[-480, -680], [-110, -720]] },
    { a: 18, b: 9,  type: 'main', ctrl: [[540, -660]] },
    { a: 9,  b: 10, type: 'main', ctrl: [[960, 20]] },
    { a: 10, b: 19, type: 'main', ctrl: [[280, 680]] },
    { a: 19, b: 11, type: 'main', ctrl: [[-520, 660]] },
    { a: 11, b: 8,  type: 'main', ctrl: [[-940, 40]] },

    // Лучи из самого Центра (0) с мягкими изгибами
    { a: 0,  b: 18, type: 'hwy',  ctrl: [[140, -320]] },
    { a: 0,  b: 10, type: 'main', ctrl: [[390, 180]] },
    { a: 0,  b: 19, type: 'hwy',  ctrl: [[-130, 340]] },
    { a: 0,  b: 8,  type: 'main', ctrl: [[-390, -170]] },
    { a: 0,  b: 9,  type: 'main', ctrl: [[410, -250]] },

    // Север: Промзона — Перевал — Аэропорт
    { a: 18, b: 1,  type: 'hwy',  ctrl: [[120, -920]] },
    { a: 1,  b: 12, type: 'main', ctrl: [[-520, -1380]] },
    { a: 12, b: 2,  type: 'serp', ctrl: [[-1290, -1420], [-1460, -1180]] },
    { a: 1,  b: 13, type: 'hwy',  ctrl: [[320, -1440]] },
    { a: 13, b: 5,  type: 'hwy',  ctrl: [[1120, -1340]] },
    { a: 9,  b: 5,  type: 'main', ctrl: [[1180, -760]] },

    // Западный горный серпантин и спуск в Порт
    { a: 2,  b: 14, type: 'serp', ctrl: [[-1920, -740], [-1520, -480], [-1920, -280]] },
    { a: 14, b: 8,  type: 'main', ctrl: [[-1320, -290]] },
    { a: 14, b: 4,  type: 'main', ctrl: [[-1880, 480], [-1640, 820]] },
    { a: 11, b: 4,  type: 'main', ctrl: [[-1140, 720]] },

    // Юг: Порт — Подполье — Стрит-район
    { a: 4,  b: 15, type: 'hwy',  ctrl: [[-1180, 1260]] },
    { a: 15, b: 7,  type: 'hwy',  ctrl: [[-380, 1380]] },
    { a: 19, b: 7,  type: 'main', ctrl: [[-110, 980]] },
    { a: 7,  b: 3,  type: 'hwy',  ctrl: [[620, 1320]] },
    { a: 10, b: 3,  type: 'main', ctrl: [[960, 720]] },

    // Восток: Побережье, Аэропорт, Элитный, Стрит-район
    { a: 5,  b: 16, type: 'hwy',  ctrl: [[1760, -920]] },
    { a: 16, b: 6,  type: 'hwy',  ctrl: [[1860, -260]] },
    { a: 9,  b: 6,  type: 'main', ctrl: [[1240, -180]] },
    { a: 6,  b: 17, type: 'hwy',  ctrl: [[1860, 360]] },
    { a: 17, b: 3,  type: 'hwy',  ctrl: [[1480, 920]] },
    { a: 10, b: 6,  type: 'main', ctrl: [[1240, 280]] }
  ];

  // Чуть расширенные дороги для комфортных поворотов и обгонов
  const ROAD_HW = { hwy: 102, main: 86, serp: 78 };

  const EDGES = [];
  const ADJ = Array.from({ length: NODES.length }, () => []);
  const ROAD_SEGS = []; // Для быстрого поиска расстояния до дороги
  const SEG_GRID = new Map();

  function segKey(gx, gy) { return gx + ',' + gy; }

  function sampleEdgeSpline(rawPts, sub = 14) {
    const out = [];
    for (let i = 0; i < rawPts.length - 1; i++) {
      const p0 = rawPts[Math.max(0, i - 1)];
      const p1 = rawPts[i];
      const p2 = rawPts[i + 1];
      const p3 = rawPts[Math.min(rawPts.length - 1, i + 2)];
      for (let s = 0; s < sub; s++) {
        const t = s / sub, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        out.push({ x, y });
      }
    }
    const last = rawPts[rawPts.length - 1];
    out.push({ x: last[0], y: last[1] });
    return out;
  }

  function buildRoadNetwork() {
    EDGES.length = 0;
    ROAD_SEGS.length = 0;
    SEG_GRID.clear();

    RAW_EDGES.forEach((re, idx) => {
      const na = NODES[re.a], nb = NODES[re.b];
      const rawPts = [[na.x, na.y], ...(re.ctrl || []), [nb.x, nb.y]];
      const pts = sampleEdgeSpline(rawPts, re.type === 'serp' ? 16 : 12);
      const hw = ROAD_HW[re.type] || 86;
      let len = 0;
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        cum.push(len);
      }
      const edge = { id: idx, a: re.a, b: re.b, type: re.type, hw, pts, cum, len };
      EDGES.push(edge);
      ADJ[re.a].push({ to: re.b, edgeId: idx, rev: false, len });
      ADJ[re.b].push({ to: re.a, edgeId: idx, rev: true, len });

      for (let i = 0; i < pts.length - 1; i++) {
        const p1 = pts[i], p2 = pts[i + 1];
        const seg = { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, hw, edgeId: idx };
        ROAD_SEGS.push(seg);
        const minGx = Math.floor((Math.min(p1.x, p2.x) - hw - 180) / CELL);
        const maxGx = Math.floor((Math.max(p1.x, p2.x) + hw + 180) / CELL);
        const minGy = Math.floor((Math.min(p1.y, p2.y) - hw - 180) / CELL);
        const maxGy = Math.floor((Math.max(p1.y, p2.y) + hw + 180) / CELL);
        for (let gy = minGy; gy <= maxGy; gy++) {
          for (let gx = minGx; gx <= maxGx; gx++) {
            const k = segKey(gx, gy);
            if (!SEG_GRID.has(k)) SEG_GRID.set(k, []);
            SEG_GRID.get(k).push(seg);
          }
        }
      }
    });
  }

  function pointToSegDist(px, py, s) {
    const vx = s.x2 - s.x1, vy = s.y2 - s.y1;
    const l2 = vx * vx + vy * vy || 1;
    let t = ((px - s.x1) * vx + (py - s.y1) * vy) / l2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + vx * t, cy = s.y1 + vy * t;
    return Math.hypot(px - cx, py - cy);
  }

  function roadClearance(px, py) {
    let best = 999;
    const list = SEG_GRID.get(segKey(Math.floor(px / CELL), Math.floor(py / CELL)));
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const d = pointToSegDist(px, py, s) - s.hw;
        if (d < best) best = d;
      }
    }
    for (let i = 0; i < NODES.length; i++) {
      const d = Math.hypot(px - NODES[i].x, py - NODES[i].y) - 114;
      if (d < best) best = d;
    }
    return best;
  }

  function edgePointAt(edge, distAlong) {
    const d = Math.max(0, Math.min(edge.len, distAlong));
    let lo = 0, hi = edge.cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (edge.cum[mid] <= d) lo = mid; else hi = mid;
    }
    const segLen = Math.max(0.001, edge.cum[hi] - edge.cum[lo]);
    const f = (d - edge.cum[lo]) / segLen;
    const p1 = edge.pts[lo], p2 = edge.pts[hi];
    const x = p1.x + (p2.x - p1.x) * f;
    const y = p1.y + (p2.y - p1.y) * f;
    const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    return { x, y, ang, nx: -Math.sin(ang), ny: Math.cos(ang) };
  }

  // ===== 2. ПОСТРОЕНИЕ ДЕКОРА, РАЙОНОВ, ТРАМПЛИНОВ, КОЧЕК И СПЕЦ-ХАБОВ =====
  const BUILDINGS = [];
  const SHOPS = [];
  const TREES = [];
  const BUSHES = [];
  const SNOWDRIFTS = [];
  const SNOWMEN = [];
  const LAMPS = [];
  const JUMPS = [];
  const BUMPS = [];
  const SPECIAL_SPOTS = [];
  const SPEED_CAMS = [];
  const BLD_GRID = new Map();

  function addSolidBuilding(b) {
    BUILDINGS.push(b);
    const minGx = Math.floor((b.x - 20) / CELL);
    const maxGx = Math.floor((b.x + b.w + 20) / CELL);
    const minGy = Math.floor((b.y - 20) / CELL);
    const maxGy = Math.floor((b.y + b.h + 20) / CELL);
    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const k = segKey(gx, gy);
        if (!BLD_GRID.has(k)) BLD_GRID.set(k, []);
        BLD_GRID.get(k).push(b);
      }
    }
  }

  function districtOfPos(x, y) {
    let bestDk = 0, bestD2 = Infinity;
    for (let dk = 0; dk < 8; dk++) {
      const n = NODES[dk];
      const d2 = (x - n.x) ** 2 + (y - n.y) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestDk = dk; }
    }
    return bestDk;
  }

  function buildCityWorld() {
    buildRoadNetwork();
    BUILDINGS.length = 0; SHOPS.length = 0; TREES.length = 0; BUSHES.length = 0;
    SNOWDRIFTS.length = 0; SNOWMEN.length = 0; LAMPS.length = 0;
    JUMPS.length = 0; BUMPS.length = 0; SPECIAL_SPOTS.length = 0;
    BLD_GRID.clear();

    // 1. Главный Гараж, 3 отдельные МАСТЕРСКИЕ (тюнинг + перекраска/сброс хвоста) и 4 АЗС вне дорог
    SPECIAL_SPOTS.push({ id: 'garage',        label: 'ДОМ И ГАРАЖ (СМЕНА АВТО)',       x: 399,  y: -32,   r: 94, col: '#3fb977', tag: 'HOME / GARAGE' });
    SPECIAL_SPOTS.push({ id: 'city_workshop', label: 'ГОРОДСКАЯ МАСТЕРСКАЯ (ТЮНИНГ)', x: 269,  y: -1101, r: 96, col: '#d99a38', tag: 'WORKSHOP' });
    SPECIAL_SPOTS.push({ id: 'underground',   label: 'ПОДПОЛЬНАЯ МАСТЕРСКАЯ И СВАЛКА', x: -416, y: -440,  r: 96, col: '#b83242', tag: 'UNDERGROUND' });
    SPECIAL_SPOTS.push({ id: 'underground',   label: 'ПОДПОЛЬНАЯ МАСТЕРСКАЯ И СВАЛКА', x: 206,  y: 1059,  r: 96, col: '#b83242', tag: 'UNDERGROUND' });
    SPECIAL_SPOTS.push({ id: 'gas',      label: 'АЗС: ТОПЛИВО + ШИНЫ + ТУРБО',  x: -293, y: 206,   r: 92, col: '#38bdf8', tag: 'GAS / PIT' });
    SPECIAL_SPOTS.push({ id: 'gas',      label: 'АЗС: ТОПЛИВО + ШИНЫ + ТУРБО',  x: -261, y: -1055, r: 92, col: '#38bdf8', tag: 'GAS / PIT' });
    SPECIAL_SPOTS.push({ id: 'gas',      label: 'АЗС: ТОПЛИВО + ШИНЫ + ТУРБО',  x: 1191, y: 1137,  r: 92, col: '#38bdf8', tag: 'GAS / PIT' });
    SPECIAL_SPOTS.push({ id: 'gas',      label: 'АЗС: ТОПЛИВО + ШИНЫ + ТУРБО',  x: 1578, y: -196,  r: 92, col: '#38bdf8', tag: 'GAS / PIT' });

    // Стационарные камеры-радары скорости на быстрых магистралях
    SPEED_CAMS.length = 0;
    [6, 8, 14, 21, 24, 29].forEach((eid, idx) => {
      const e = EDGES[eid]; if (!e) return;
      const pt = edgePointAt(e, e.len * 0.56);
      SPEED_CAMS.push({ id: idx, x: pt.x, y: pt.y, ang: pt.ang, w: e.hw * 1.8, best: 0, cd: 0, flash: 0 });
    });

    // 2. Трамплины (подлёты) и кочки прямо на дорогах
    const jumpEdges = [6, 11, 14, 17, 21, 24, 26, 29];
    jumpEdges.forEach((eid, k) => {
      const e = EDGES[eid]; if (!e) return;
      const pt = edgePointAt(e, e.len * (0.42 + (k % 3) * 0.1));
      JUMPS.push({ x: pt.x, y: pt.y, ang: pt.ang, w: e.hw * 0.72, len: 52, boost: 1.0 + (k % 2) * 0.2 });
    });

    const bumpEdges = [0, 3, 5, 12, 13, 18, 22, 27, 30];
    bumpEdges.forEach((eid, k) => {
      const e = EDGES[eid]; if (!e) return;
      const pt = edgePointAt(e, e.len * (0.32 + (k % 3) * 0.18));
      BUMPS.push({ x: pt.x, y: pt.y, ang: pt.ang, w: e.hw * 1.45, len: 24 });
    });

    const shopNames = ['24/7 SHOP', 'COFFEE', 'TIRE PRO', 'AUTO PARTS', 'STREET CAFE', 'DONUTS', 'TURBO LAB', 'BURGER'];
    const shopCols = ['#9e2634', '#2d6ea3', '#b87f1c', '#2e7d52', '#6c42b0', '#b84b2c'];
    const occupied = [];
    const canPlaceRect = (x, y, w, h, padRoad = 58) => {
      const pts = [
        [x + w * 0.5, y + h * 0.5],
        [x - 8, y - 8], [x + w + 8, y - 8], [x - 8, y + h + 8], [x + w + 8, y + h + 8],
        [x + w * 0.5, y - 8], [x + w * 0.5, y + h + 8],
        [x - 8, y + h * 0.5], [x + w + 8, y + h * 0.5]
      ];
      for (const [px, py] of pts) {
        if (Math.abs(px) > WORLD_HALF_X - 80 || Math.abs(py) > WORLD_HALF_Y - 80) return false;
        if (roadClearance(px, py) < padRoad) return false;
      }
      for (const sp of SPECIAL_SPOTS) {
        if (Math.hypot(x + w * 0.5 - sp.x, y + h * 0.5 - sp.y) < 155) return false;
      }
      for (const o of occupied) {
        if (x < o.x + o.w + 22 && x + w + 22 > o.x && y < o.y + o.h + 22 && y + h + 22 > o.y) return false;
      }
      // Дополнительная проверка всех сегментов дорог рядом с прямоугольником здания
      const padBox = padRoad;
      const list = SEG_GRID.get(segKey(Math.floor((x + w * 0.5) / CELL), Math.floor((y + h * 0.5) / CELL))) || ROAD_SEGS;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const midX = (s.x1 + s.x2) * 0.5, midY = (s.y1 + s.y2) * 0.5;
        if (midX > x - s.hw - padBox - 40 && midX < x + w + s.hw + padBox + 40 &&
            midY > y - s.hw - padBox - 40 && midY < y + h + s.hw + padBox + 40) {
          if (pointToSegDist(x + w * 0.5, y + h * 0.5, s) < s.hw + Math.max(w, h) * 0.62 + padBox) return false;
        }
      }
      return true;
    };

    // 3. Декор вдоль всех дорог: фонари, сугробы, магазинчики, деревья, кусты, снеговики
    EDGES.forEach((e, eIdx) => {
      const step = 135;
      for (let d = 95; d < e.len - 95; d += step) {
        const p = edgePointAt(e, d);
        for (const side of [-1, 1]) {
          const seed = eIdx * 97 + Math.round(d) * 13 + (side > 0 ? 7 : 31);
          const r = hHash(seed);

          // Уличный фонарь у самого края дороги
          if (Math.round(d / step) % 2 === (side > 0 ? 0 : 1)) {
            const lx = p.x + p.nx * side * (e.hw + 14);
            const ly = p.y + p.ny * side * (e.hw + 14);
            if (roadClearance(lx, ly) >= 6) {
              LAMPS.push({ x: lx, y: ly, dk: districtOfPos(lx, ly) });
            }
          }

          // Сугробы строго за обочиной (не вылезают на проезжую часть)
          const sRx = 16 + r * 12, sRy = 9 + hHash(seed + 2) * 6;
          const sx = p.x + p.nx * side * (e.hw + 38 + sRx);
          const sy = p.y + p.ny * side * (e.hw + 38 + sRy);
          if (roadClearance(sx, sy) >= sRx + 14) {
            SNOWDRIFTS.push({ x: sx, y: sy, rx: sRx, ry: sRy, ang: p.ang });
          }

          // Вторая полоса от дороги: магазинчики, деревья, снеговики, кусты
          const off = e.hw + 76 + hHash(seed + 5) * 44;
          const ox = p.x + p.nx * side * off;
          const oy = p.y + p.ny * side * off;
          if (roadClearance(ox, oy) < 42) continue;

          if (r < 0.22) {
            const sw = 76 + Math.floor(hHash(seed + 11) * 38);
            const sh = 54 + Math.floor(hHash(seed + 13) * 28);
            const rx = ox - sw * 0.5, ry = oy - sh * 0.5;
            if (canPlaceRect(rx, ry, sw, sh, 28)) {
              const b = {
                x: rx, y: ry, w: sw, h: sh, hk: 0.14,
                style: 'shop',
                col: shopCols[Math.floor(hHash(seed + 17) * shopCols.length)],
                sign: shopNames[Math.floor(hHash(seed + 19) * shopNames.length)],
                sc: '#e8ba4a',
                seed
              };
              addSolidBuilding(b);
              SHOPS.push(b);
              occupied.push(b);
            }
          } else if (r < 0.62) {
            const dk = districtOfPos(ox, oy);
            TREES.push({
              x: ox, y: oy,
              r: 17 + hHash(seed + 9) * 14,
              kind: dk === 6 ? 'palm' : (dk === 2 || dk === 3 || dk === 5 ? 'pine' : 'oak'),
              dark: hHash(seed + 4) > 0.5
            });
          } else if (r < 0.84) {
            BUSHES.push({ x: ox, y: oy, r: 10 + hHash(seed + 8) * 9 });
          } else {
            SNOWMEN.push({ x: ox, y: oy, sc: 0.85 + hHash(seed + 15) * 0.35 });
          }
        }
      }
    });

    // 4. Городские кварталы (2.5D-здания и парковые деревья в пространствах между дорогами)
    for (let gy = -WORLD_HALF_Y + 180; gy <= WORLD_HALF_Y - 180; gy += 195) {
      for (let gx = -WORLD_HALF_X + 180; gx <= WORLD_HALF_X - 180; gx += 195) {
        const seed = gx * 3.1 + gy * 7.7;
        const jx = gx + (hHash(seed) - 0.5) * 60;
        const jy = gy + (hHash(seed + 5) - 0.5) * 60;
        const dk = districtOfPos(jx, jy);

        // В лесных/загородных зонах больше деревьев и снеговиков
        if (dk === 2 && hHash(seed + 9) < 0.65) {
          if (roadClearance(jx, jy) > 36) {
            TREES.push({ x: jx, y: jy, r: 22 + hHash(seed + 3) * 18, kind: 'pine', dark: hHash(seed + 1) > 0.5 });
            if (hHash(seed + 14) > 0.72) SNOWMEN.push({ x: jx + 34, y: jy + 22, sc: 0.95 });
          }
          continue;
        }

        const bw = 96 + Math.floor(hHash(seed + 2) * 86);
        const bh = 78 + Math.floor(hHash(seed + 4) * 76);
        const rx = jx - bw * 0.5, ry = jy - bh * 0.5;
        if (!canPlaceRect(rx, ry, bw, bh, 32)) {
          if (roadClearance(jx, jy) > 32 && hHash(seed + 12) < 0.55) {
            TREES.push({ x: jx, y: jy, r: 18 + hHash(seed + 6) * 12, kind: dk === 6 ? 'palm' : 'pine', dark: true });
          }
          continue;
        }

        const stylesByDk = [
          ['slate', 'glass', 'brick'],
          ['brick', 'slate'],
          ['wood', 'brick'],
          ['slate', 'china', 'brick'],
          ['port', 'slate'],
          ['slate', 'glass'],
          ['villa', 'glass'],
          ['china', 'brick']
        ];
        const stPool = stylesByDk[dk] || ['slate'];
        const style = stPool[Math.floor(hHash(seed + 7) * stPool.length)];
        const signs = ['', '', '', 'CLUB', 'BAR', 'MOTEL', 'BANK', 'TOWER'];
        const b = {
          x: rx, y: ry, w: bw, h: bh,
          hk: dk === 0 ? (0.20 + hHash(seed + 8) * 0.08) : (0.14 + hHash(seed + 8) * 0.07),
          style,
          sign: dk === 0 || dk === 7 ? signs[Math.floor(hHash(seed + 11) * signs.length)] : '',
          sc: dk === 7 ? '#c93446' : '#e8ba4a',
          seed
        };
        addSolidBuilding(b);
        occupied.push(b);
      }
    }
  }
  buildCityWorld();

  // ===== 3. КОЛЛИЗИИ И ПРОВЕРКА ПРЯМОЙ ВИДИМОСТИ =====
  function solidAt(x, y, rad = 11) {
    if (Math.abs(x) > WORLD_HALF_X - 40 || Math.abs(y) > WORLD_HALF_Y - 40) return true;
    const list = BLD_GRID.get(segKey(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (x + rad > b.x && x - rad < b.x + b.w && y + rad > b.y && y - rad < b.y + b.h) return true;
    }
    return false;
  }

  function hasLineOfSight(x1, y1, x2, y2) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(4, Math.ceil(dist / 36));
    for (let s = 1; s < steps; s++) {
      const f = s / steps;
      if (solidAt(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, 4)) return false;
    }
    return true;
  }

  function pushOutOfWalls(ent, rad = 11) {
    if (!solidAt(ent.x, ent.y, rad)) return false;
    for (let step = 10; step <= 140; step += 10) {
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const tx = ent.x + Math.cos(ang) * step, ty = ent.y + Math.sin(ang) * step;
        if (!solidAt(tx, ty, rad)) { ent.x = tx; ent.y = ty; return true; }
      }
    }
    ent.x = 0; ent.y = 0;
    return true;
  }

  function moveCarSmoothly(ent, nx, ny, rad = 11) {
    let hit = false;
    if (!solidAt(nx, ent.y, rad)) ent.x = nx;
    else { ent.vx *= -0.24; hit = true; }
    if (!solidAt(ent.x, ny, rad)) ent.y = ny;
    else { ent.vy *= -0.24; hit = true; }
    if (solidAt(ent.x, ent.y, rad)) pushOutOfWalls(ent, rad);
    return hit;
  }

  // ===== 4. GPS ПО КРИВЫМ ДОРОГАМ (АЛГОРИТМ ДЕЙКСТРЫ) =====
  function nearestNode(x, y) {
    let best = 0, bestD2 = Infinity;
    for (let i = 0; i < NODES.length; i++) {
      const d2 = (x - NODES[i].x) ** 2 + (y - NODES[i].y) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return best;
  }

  function buildGpsRoute(c, tx, ty) {
    if (!c || !Number.isFinite(tx) || !Number.isFinite(ty) || Math.abs(tx) > 1e7) return [];
    const sNode = nearestNode(c.x, c.y);
    const eNode = nearestNode(tx, ty);
    if (sNode === eNode) return [{ x: c.x, y: c.y }, { x: tx, y: ty }];

    const n = NODES.length;
    const dist = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(null);
    const used = new Array(n).fill(false);
    dist[sNode] = 0;

    for (let iter = 0; iter < n; iter++) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n; i++) if (!used[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === eNode) break;
      used[u] = true;
      for (const adj of ADJ[u]) {
        const nd = dist[u] + adj.len;
        if (nd < dist[adj.to]) { dist[adj.to] = nd; prev[adj.to] = { from: u, edgeId: adj.edgeId, rev: adj.rev }; }
      }
    }

    const chain = [];
    let cur = eNode;
    while (cur !== sNode && prev[cur]) {
      chain.push(prev[cur]);
      cur = prev[cur].from;
    }
    chain.reverse();

    const pts = [{ x: c.x, y: c.y }];
    for (const step of chain) {
      const e = EDGES[step.edgeId];
      if (!step.rev) {
        for (let i = 0; i < e.pts.length; i += 2) pts.push({ x: e.pts[i].x, y: e.pts[i].y });
      } else {
        for (let i = e.pts.length - 1; i >= 0; i -= 2) pts.push({ x: e.pts[i].x, y: e.pts[i].y });
      }
    }
    pts.push({ x: tx, y: ty });
    return pts;
  }

  // ===== 5. СОСТОЯНИЕ ГОРОДА, ЗЛЫЕ КОПЫ, ШИПЫ, КОМБО, РАДАРЫ И УНИКАЛЬНЫЕ ОПЕРАЦИИ =====
  let wantedStars = 0, wantedDecay = 0, koOutCD = 0, koHitCD = 0, bumpCD = 0, jumpCD = 0;
  let spikeSpawnCD = 10, camFlashAlpha = 0;
  const tracers = [];
  const SPIKES = [];         // Полицейские блокпосты с лентой шипов
  const ROAM_RACERS = [];    // Живые уличные гонщики в потоке
  let SPEC_OP = null;        // Уникальные спецоперации: heist | convoy | vip | purge | sprint
  let COMBO = { mult: 1, hotCash: 0, timer: 0, streak: 0, lastLabel: '', labelT: 0 };
  let gpsManual = null;      // Ручной GPS (например, к ближайшей Мастерской)

  const citySnowflakes = Array.from({ length: 62 }, () => ({
    x: Math.random(), y: Math.random(), r: 1.3 + Math.random() * 2.2, sp: 0.22 + Math.random() * 0.42
  }));

  const PED_JACKETS = ['#b83242', '#35669c', '#3d7d57', '#c78c2e', '#6f4ca8', '#485468', '#c95b34', '#d4dce8'];
  const PED_HAIRS = ['#1a1b22', '#4a3022', '#c99338', '#8c3a2b', '#cfd6e0'];

  function addComboPoints(cashAdd, label) {
    COMBO.streak++;
    COMBO.mult = Math.min(5, 1 + Math.floor(COMBO.streak / 3));
    COMBO.hotCash += Math.round(cashAdd);
    COMBO.timer = 6.5;
    if (label) { COMBO.lastLabel = label; COMBO.labelT = 1.6; }
  }

  function bankHotCombo(reason) {
    const ND = window.ND;
    if (!ND || COMBO.hotCash <= 0) return 0;
    const total = Math.round(COMBO.hotCash * COMBO.mult);
    ND.S.cash += total;
    ND.S.rep += Math.max(2, Math.floor(COMBO.streak / 2));
    ND.save();
    COMBO.hotCash = 0; COMBO.mult = 1; COMBO.streak = 0; COMBO.timer = 0;
    window.NDAudio?.beep?.(920, 0.14, 'triangle', 0.08);
    if (reason) ND.say(`${reason}: +${ND.fmt$(total)} В КАРМАН!`, 2.0);
    return total;
  }

  function loseHotCombo(reason) {
    const ND = window.ND;
    if (COMBO.hotCash <= 0) return;
    const lost = Math.round(COMBO.hotCash * COMBO.mult);
    COMBO.hotCash = 0; COMBO.mult = 1; COMBO.streak = 0; COMBO.timer = 0;
    if (ND && reason && lost >= 1500) ND.say(`${reason} (-${ND.fmt$(lost)} КОМБО)`, 1.6);
  }

  function getTrafficSignal() {
    const T = window.ND?.RT?.T || 0;
    const cyc = T % 14;
    if (cyc < 5.5) return { ns: 'green', ew: 'red' };
    if (cyc < 7.0) return { ns: 'yellow', ew: 'red' };
    if (cyc < 12.5) return { ns: 'red', ew: 'green' };
    return { ns: 'red', ew: 'yellow' };
  }

  function isCitySnow(dk) {
    const ND = window.ND, DIST = window.NDData?.DIST || [];
    return !!(DIST[dk]?.snow || ND?.S?.winterMode);
  }

  function spawnRoadNpc(nearX, nearY) {
    const { COL = [], CARS = [] } = window.NDData || {};
    let bestEdge = Math.floor(Math.random() * EDGES.length);
    for (let tries = 0; tries < 8; tries++) {
      const idx = Math.floor(Math.random() * EDGES.length);
      const mid = edgePointAt(EDGES[idx], EDGES[idx].len * 0.5);
      const d = Math.hypot(mid.x - nearX, mid.y - nearY);
      if (d > 240 && d < 1450) { bestEdge = idx; break; }
    }
    const e = EDGES[bestEdge];
    const dir = Math.random() < 0.5 ? 1 : -1;
    const distAlong = Math.random() * e.len;
    const baseSpd = 68 + Math.random() * 48;
    const pt = edgePointAt(e, distAlong);
    const lane = e.hw * 0.44 * dir;
    return {
      edgeId: bestEdge, d: distAlong, dir,
      x: pt.x + pt.nx * lane, y: pt.y + pt.ny * lane,
      ang: dir > 0 ? pt.ang : pt.ang + Math.PI,
      sp: baseSpd, b: baseSpd, nmCD: 0,
      c: Math.floor(Math.random() * Math.max(1, COL.length)),
      p: CARS[Math.floor(Math.random() * Math.min(40, Math.max(1, CARS.length)))]?.p
    };
  }

  function spawnRoamRacer(nearX, nearY) {
    const { COL = [], CARS = [] } = window.NDData || {};
    const names = ['APEX_KID', 'TURBO_V', 'KIRA_GT', 'MIDNIGHT', 'DRIFT_X', 'RAZOR_99'];
    const idx = Math.floor(Math.random() * EDGES.length);
    const e = EDGES[idx];
    const dir = Math.random() < 0.5 ? 1 : -1;
    const d = e.len * (0.2 + Math.random() * 0.6);
    const pt = edgePointAt(e, d);
    return {
      nick: names[Math.floor(Math.random() * names.length)],
      edgeId: idx, d, dir, sp: 138 + Math.random() * 45,
      x: pt.x, y: pt.y, ang: dir > 0 ? pt.ang : pt.ang + Math.PI,
      c: Math.floor(Math.random() * Math.max(1, COL.length)),
      p: CARS[Math.floor(Math.random() * Math.max(1, CARS.length))]?.p
    };
  }

  function spawnRoadPed(nearX, nearY) {
    let bestEdge = Math.floor(Math.random() * EDGES.length);
    for (let tries = 0; tries < 8; tries++) {
      const idx = Math.floor(Math.random() * EDGES.length);
      const mid = edgePointAt(EDGES[idx], EDGES[idx].len * 0.5);
      if (Math.hypot(mid.x - nearX, mid.y - nearY) < 1200) { bestEdge = idx; break; }
    }
    const e = EDGES[bestEdge];
    const side = Math.random() < 0.5 ? 1 : -1;
    const d = Math.random() * e.len;
    const p = edgePointAt(e, d);
    const off = (e.hw + 14) * side;
    return {
      edgeId: bestEdge, d, side,
      dir: Math.random() < 0.5 ? 1 : -1,
      spd: 18 + Math.random() * 14,
      x: p.x + p.nx * off, y: p.y + p.ny * off,
      vx: 0, vy: 0, ang: p.ang, phase: Math.random() * 6.28,
      state: 'walk', hitT: 0,
      jacket: PED_JACKETS[Math.floor(Math.random() * PED_JACKETS.length)],
      hair: PED_HAIRS[Math.floor(Math.random() * PED_HAIRS.length)]
    };
  }

  function spawnCopUnit(c, roleIdx, patrolOnly = false, spawnAhead = false) {
    const roles = ['intercept', 'flank', 'pursuit', 'swat'];
    let bestEdge = Math.floor(Math.random() * EDGES.length);
    let bestScore = Infinity;
    const headX = Math.cos(c.a), headY = Math.sin(c.a);
    for (let i = 0; i < EDGES.length; i++) {
      const mid = edgePointAt(EDGES[i], EDGES[i].len * 0.5);
      const dx = mid.x - c.x, dy = mid.y - c.y;
      const d = Math.hypot(dx, dy);
      if (spawnAhead) {
        const dot = (dx * headX + dy * headY) / (d || 1);
        const sc = Math.abs(d - 460) - dot * 260;
        if (d > 240 && sc < bestScore) { bestScore = sc; bestEdge = i; }
      } else {
        const targetD = patrolOnly ? 520 : (280 + roleIdx * 95);
        if (Math.abs(d - targetD) < bestScore) { bestScore = Math.abs(d - targetD); bestEdge = i; }
      }
    }
    const e = EDGES[bestEdge];
    const dAlong = e.len * (0.25 + Math.random() * 0.5);
    const pt = edgePointAt(e, dAlong);
    const isSwat = !patrolOnly && (roleIdx >= 2 || wantedStars >= 4);
    return {
      x: pt.x, y: pt.y, a: pt.ang, vx: 0, vy: 0, spd: patrolOnly ? 80 : 165,
      edgeId: bestEdge, dAlong, pDir: Math.random() < 0.5 ? 1 : -1,
      role: roles[roleIdx % roles.length],
      swat: isSwat,
      flankSide: roleIdx % 2 === 0 ? 1 : -1,
      caught: 0, shootCD: 1.1 + roleIdx * 0.35, stuckT: 0,
      patrol: patrolOnly
    };
  }

  function spawnPoliceSpikeRoadblock(c) {
    if (!c) return;
    const headX = Math.cos(c.a), headY = Math.sin(c.a);
    let bestPt = null, bestSc = Infinity;
    for (const e of EDGES) {
      for (const f of [0.3, 0.5, 0.7]) {
        const pt = edgePointAt(e, e.len * f);
        const dx = pt.x - c.x, dy = pt.y - c.y, d = Math.hypot(dx, dy);
        if (d < 290 || d > 680) continue;
        const dot = (dx * headX + dy * headY) / d;
        if (dot < 0.35) continue;
        const sc = Math.abs(d - 450) - dot * 180;
        if (sc < bestSc) { bestSc = sc; bestPt = { x: pt.x, y: pt.y, ang: pt.ang, w: e.hw * 1.15 }; }
      }
    }
    if (!bestPt) return;
    if (SPIKES.length >= 2) SPIKES.shift();
    SPIKES.push({ ...bestPt, life: 24, triggered: false });
    window.ND?.say('! ВПЕРЕДИ БЛОКПОСТ И ШИПЫ — ОБЪЕЗЖАЙ ПО КРАЮ!', 2.0);
    window.NDAudio?.beep?.(820, 0.14, 'sawtooth', 0.06);
  }

  function addWanted(starsDelta, reason) {
    const ND = window.ND; if (!ND) return;
    if (SPEC_OP?.type === 'purge') return;
    const prev = wantedStars;
    const fm = window.NDFaction?.mods?.() || { wantedCap: 5, decay: 1 };
    wantedStars = Math.min(fm.wantedCap, wantedStars + starsDelta);
    wantedDecay = (20 + wantedStars * 4) * fm.decay;
    const RT = ND.RT;
    RT.COPS.forEach(cp => { cp.patrol = false; });
    const targetCops = wantedStars >= 4 ? 4 : (wantedStars >= 2 ? 3 : 2);
    while (RT.COPS.length < targetCops && RT.C) {
      RT.COPS.push(spawnCopUnit(RT.C, RT.COPS.length, false, true));
    }
    RT.COP = RT.COPS[0] || null;
    if (reason) ND.say(`${reason} (розыск ${wantedStars}/5)`, 1.9);
    if (wantedStars > prev) window.NDAudio?.beep(620, 0.14, 'sawtooth', 0.06);
  }

  // ===== ЗЛЫЕ, УМНЫЕ И БЫСТРЫЕ КОПЫ (РЕАЛЬНО МОГУТ ПОЙМАТЬ И ЗАЖАТЬ В КОРОБОЧКУ) =====
  function stepCopAI(cop, c, dt, playerSp, rm, closeCopCount) {
    const ND = window.ND;
    const RT = ND.RT;

    const chaseForced = RT.J?.k === 'chase' || RT.J?.k === 'black_cargo' || (SPEC_OP?.type === 'heist' && SPEC_OP.phase === 'escape');
    if (wantedStars === 0 && !chaseForced) {
      cop.patrol = true;
      const e = EDGES[cop.edgeId] || EDGES[0];
      cop.dAlong += cop.pDir * 82 * dt;
      if (cop.dAlong >= e.len || cop.dAlong <= 0) {
        const atNode = cop.dAlong >= e.len ? e.b : e.a;
        const choices = ADJ[atNode];
        const pick = choices[Math.floor(Math.random() * choices.length)];
        cop.edgeId = pick.edgeId;
        const ne = EDGES[cop.edgeId];
        cop.pDir = pick.rev ? -1 : 1;
        cop.dAlong = pick.rev ? ne.len - 5 : 5;
      }
      const pt = edgePointAt(EDGES[cop.edgeId], cop.dAlong);
      const lane = EDGES[cop.edgeId].hw * 0.42 * cop.pDir;
      cop.x = pt.x + pt.nx * lane;
      cop.y = pt.y + pt.ny * lane;
      cop.a = cop.pDir > 0 ? pt.ang : pt.ang + Math.PI;
      cop.caught = 0;
      return false;
    }

    cop.patrol = false;
    const distC = Math.hypot(c.x - cop.x, c.y - cop.y);
    const pHead = Math.atan2(c.vy || Math.sin(c.a), c.vx || Math.cos(c.a));
    let tgtX = c.x, tgtY = c.y;

    if (cop.role === 'intercept' || cop.swat) {
      const lead = Math.min(1.45, distC / 170);
      tgtX = c.x + c.vx * lead + Math.cos(pHead + cop.flankSide * 0.85) * 26;
      tgtY = c.y + c.vy * lead + Math.sin(pHead + cop.flankSide * 0.85) * 26;
    } else if (cop.role === 'flank') {
      tgtX = c.x + Math.cos(pHead) * 32 + Math.cos(pHead + cop.flankSide * 1.4) * 52;
      tgtY = c.y + Math.sin(pHead) * 32 + Math.sin(pHead + cop.flankSide * 1.4) * 52;
    } else {
      tgtX = c.x - Math.cos(pHead) * 24;
      tgtY = c.y - Math.sin(pHead) * 24;
    }

    if (distC > 240 && !hasLineOfSight(cop.x, cop.y, c.x, c.y)) {
      const gps = buildGpsRoute(cop, c.x, c.y);
      if (gps.length > 2) {
        const wp = gps[Math.min(3, gps.length - 1)];
        tgtX = wp.x; tgtY = wp.y;
      }
    }

    const desiredAng = Math.atan2(tgtY - cop.y, tgtX - cop.x);
    let bestAng = desiredAng, bestScore = -1e9;
    const rayAngles = [0, -0.4, 0.4, -0.85, 0.85, -1.35, 1.35];
    for (const off of rayAngles) {
      const ang = desiredAng + off;
      let clearD = 128;
      for (let d = 24; d <= 128; d += 24) {
        if (solidAt(cop.x + Math.cos(ang) * d, cop.y + Math.sin(ang) * d, 11)) { clearD = d - 24; break; }
      }
      const sc = clearD * 1.4 + Math.cos(off) * 75 + (roadClearance(cop.x + Math.cos(ang) * 48, cop.y + Math.sin(ang) * 48) < 14 ? 26 : 0);
      if (sc > bestScore) { bestScore = sc; bestAng = ang; }
    }

    let da = bestAng - cop.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const turnRate = cop.swat ? 4.2 : 3.7;
    cop.a += Math.max(-turnRate * dt, Math.min(turnRate * dt, da));

    // Динамическая скорость перехвата под класс авто игрока + догон на прямой (уходить надо манёврами!)
    const hardTurnPenalty = Math.max(0.62, 1 - Math.abs(da) * 0.42);
    const rubberBoost = distC > 260 ? 1.14 : 1.0;
    const swatBonus = cop.swat ? 1.08 : 1.0;
    const baseCap = Math.max(210, (c.mv || 220) * (0.91 + wantedStars * 0.048));
    const maxCopSpd = Math.min(430, baseCap * swatBonus * rubberBoost) * hardTurnPenalty;
    const tgtSpd = distC < 44 ? Math.min(maxCopSpd, Math.max(95, playerSp + 26)) : maxCopSpd;
    cop.spd = (cop.spd || 110) + (tgtSpd - (cop.spd || 110)) * Math.min(1, dt * 4.2);

    cop.vx = Math.cos(cop.a) * cop.spd;
    cop.vy = Math.sin(cop.a) * cop.spd;

    const hitWall = moveCarSmoothly(cop, cop.x + cop.vx * dt, cop.y + cop.vy * dt, 10);
    if (hitWall) {
      cop.spd *= 0.62;
      cop.stuckT = (cop.stuckT || 0) + dt;
      cop.flankSide = -cop.flankSide;
      if (cop.stuckT > 0.9) {
        cop.a += Math.PI * 0.65 * cop.flankSide;
        pushOutOfWalls(cop, 10);
        cop.stuckT = 0;
      }
    } else {
      cop.stuckT = 0;
    }

    // Перегруппировка спереди по ходу движения игрока, если коп сильно отстал при 2+ звёздах
    if (distC > 840 && (wantedStars >= 2 || chaseForced)) {
      const re = spawnCopUnit(c, cop.swat ? 3 : 0, false, true);
      cop.x = re.x; cop.y = re.y; cop.a = re.a; cop.spd = Math.max(150, playerSp * 0.85);
    }

    // Жёсткий PIT-манёвр: реально бьёт в борт, замедляет и закручивает корму!
    if (distC < 29 && c.z < 0.7) {
      const nx = (c.x - cop.x) / (distC || 1), ny = (c.y - cop.y) / (distC || 1);
      c.vx = c.vx * 0.82 + nx * 64;
      c.vy = c.vy * 0.82 + ny * 64;
      c.av = (c.av || 0) + cop.flankSide * 3.4;
      cop.x -= nx * 7; cop.y -= ny * 7;
      window.NDAudio?.bumpThump(0.75);
      if (SPEC_OP?.type === 'heist' && SPEC_OP.phase === 'escape') SPEC_OP.int = Math.max(15, SPEC_OP.int - 4);
    }

    // Стрельба по колёсам при 3+ звёздах
    cop.shootCD = (cop.shootCD ?? 1.3) - dt;
    if ((wantedStars >= 3 || chaseForced) && distC > 52 && distC < 320 && cop.shootCD <= 0 && hasLineOfSight(cop.x, cop.y, c.x, c.y)) {
      cop.shootCD = (cop.swat ? 1.15 : 1.5) + Math.random() * 0.5;
      const aimShot = Math.atan2(c.y - cop.y, c.x - cop.x) + (Math.random() - 0.5) * 0.14;
      const hitDist = Math.min(distC, 310);
      const hx = cop.x + Math.cos(aimShot) * hitDist, hy = cop.y + Math.sin(aimShot) * hitDist;
      tracers.push({ x1: cop.x, y1: cop.y, x2: hx, y2: hy, l: 0.15, col: '#ffd452' });
      if (Math.hypot(hx - c.x, hy - c.y) < 24) {
        c.vx *= 0.89; c.vy *= 0.89;
        window.NDAudio?.bumpThump(0.45);
        if (RT.J && (RT.J.k === 'delivery' || RT.J.k === 'black_cargo')) RT.J.int = Math.max(20, RT.J.int - 4);
        if (SPEC_OP?.type === 'heist') SPEC_OP.int = Math.max(15, SPEC_OP.int - 3);
        if (Math.random() < 0.28 && !(c.flatT > 0)) {
          c.flatT = 4.5;
          ND.say('КОПЫ ПРОСТРЕЛИЛИ КОЛЕСО! (4.5С)', 1.6);
        }
      }
    }

    // Реальный арест: широкая зона + ускорение x2.2 при зажатии в коробочку 2+ экипажами
    const arrestSpdCap = (c.flatT > 0 ? 84 : 62) + (closeCopCount >= 2 ? 22 : 0);
    if (distC < 48 && playerSp < arrestSpdCap) {
      const boxMul = closeCopCount >= 2 ? 2.2 : 1.15;
      cop.caught = Math.min(2.0, cop.caught + dt * boxMul);
    } else {
      cop.caught = Math.max(0, cop.caught - dt * 0.65);
    }

    if (cop.caught >= 1.65) {
      if (rm && rm.kind === 'city' && rm.mode === 'cops' && rm.active) {
        window.NDOnline.sendRoomEvent('busted');
        wantedStars = 0; SPIKES.length = 0;
        RT.COPS.forEach(cp => { cp.patrol = true; cp.caught = 0; });
      } else {
        const fine = Math.min(ND.S.cash, 2200 * Math.max(1, wantedStars));
        ND.S.cash -= fine; ND.save();
        loseHotCombo('АРЕСТ');
        if (RT.J) endJob(false, 0);
        if (SPEC_OP) finishSpecialOp(false, 'ТЕБЯ ПОВЯЗАЛИ КОПЫ!');
        wantedStars = 0; SPIKES.length = 0; c.flatT = 0;
        RT.COPS.forEach(cp => { cp.patrol = true; cp.caught = 0; });
        ND.say(`АРЕСТ! ШТРАФ -${ND.fmt$(fine)}`, 2.6);
      }
      return true;
    }
    return false;
  }

  // ===== 5B. 5 УНИКАЛЬНЫХ ФИЗИЧЕСКИХ СПЕЦОПЕРАЦИЙ В ГОРОДЕ =====
  function finishSpecialOp(ok, msg, pay = 0, rep = 0, bonusCase = -1) {
    const ND = window.ND;
    SPEC_OP = null;
    if (!ND) return;
    if (ok) {
      const finalPay = Math.round(pay * (ND.clanCashMult?.() || 1));
      ND.S.cash += finalPay;
      ND.S.rep += rep;
      ND.S.jobs = (ND.S.jobs || 0) + 1;
      if (bonusCase >= 0 && ND.S.cases) ND.S.cases[bonusCase] = (ND.S.cases[bonusCase] || 0) + 1;
      ND.save();
      window.NDAudio?.beep?.(940, 0.22, 'triangle', 0.1);
      ND.say(msg || `ОПЕРАЦИЯ ВЫПОЛНЕНА +${ND.fmt$(finalPay)}`, 2.6);
    } else {
      window.NDAudio?.beep?.(190, 0.28, 'sawtooth', 0.09);
      ND.say(msg || 'ОПЕРАЦИЯ ПРОВАЛЕНА', 2.2);
    }
    wantedStars = 0; SPIKES.length = 0;
    ND.RT.COPS.forEach(cp => { cp.patrol = true; cp.caught = 0; });
  }

  function startSpecialOp(type, opts = {}) {
    const ND = window.ND; if (!ND) return;
    if (ND.RT.mode !== 'city') enter(opts.dk ?? ND.RT.cityLoc ?? 0);
    const c = ND.RT.C; if (!c) return;
    ND.RT.J = null;
    gpsManual = null;
    const { COL = [], CARS = [] } = window.NDData || {};

    if (type === 'heist') {
      const targets = window.NDData?.EXP?.HEIST_TARGETS || [
        { name: 'Заказной Nissei GT-R', pay: 115000, time: 80, jammerPulse: 14 },
        { name: 'Контрабандная Ferrano 812', pay: 195000, time: 78, jammerPulse: 13 },
        { name: 'Бронированный Phantom VIP', pay: 380000, time: 85, jammerPulse: 12 }
      ];
      const t = targets[Math.floor(Math.random() * targets.length)];
      const pick = pickNextRoadTarget(c, 800, 1700);
      const drop = pickNextRoadTarget({ x: pick.tx, y: pick.ty }, 1100, 2200);
      SPEC_OP = {
        type: 'heist', title: `УГОН: ${t.name}`, phase: 'approach',
        carX: pick.tx, carY: pick.ty, dropX: drop.tx, dropY: drop.ty,
        hack: 0, int: 100, timeLeft: t.time || 80,
        jammerT: t.jammerPulse || 14, jammerPeriod: t.jammerPulse || 14,
        pay: t.pay || 120000
      };
      ND.say('ФАЗА 1: ДОЕДЬ ПО GPS ДО ЗАКАЗНОЙ ТАЧКИ И ВЗЛОМАЙ ЗАМОК!', 2.5);
    } else if (type === 'convoy') {
      const eIdx = Math.floor(Math.random() * EDGES.length);
      const e = EDGES[eIdx];
      const pt = edgePointAt(e, e.len * 0.5);
      SPEC_OP = {
        type: 'convoy', title: 'КАРАВАН СИНДИКАТА', phase: 'hunt',
        truck: { edgeId: eIdx, d: e.len * 0.5, dir: 1, x: pt.x, y: pt.y, a: pt.ang, sp: 112, hp: 100, ramCD: 0 },
        escorts: [
          { x: pt.x + 55, y: pt.y + 30, a: pt.ang, vx: 0, vy: 0, spd: 120, hp: 100, shootCD: 1.5, side: 1 },
          { x: pt.x - 55, y: pt.y - 30, a: pt.ang, vx: 0, vy: 0, spd: 120, hp: 100, shootCD: 2.1, side: -1 }
        ],
        lootX: 0, lootY: 0, dropX: 399, dropY: -32,
        myArmor: 100, timeLeft: 125, pay: 165000
      };
      ND.say('ДОГОНИ БРОНЕВИК ПО GPS И РАЗБЕЙ ЕГО ТАРАНОМ!', 2.6);
    } else if (type === 'vip') {
      const wp1 = pickNextRoadTarget(c, 850, 1550);
      const wp2 = pickNextRoadTarget({ x: wp1.tx, y: wp1.ty }, 900, 1800);
      SPEC_OP = {
        type: 'vip', title: 'VIP-ЭСКОРТ С ЗАСАДАМИ',
        wps: [{ x: wp1.tx, y: wp1.ty }, { x: wp2.tx, y: wp2.ty }],
        wpIdx: 0, armor: 100, timeLeft: 105, pay: 92000,
        ambushCD: 9, enemies: []
      };
      ND.say('ВЕЗИ VIP ПО GPS! УХОДИ ОТ ЗАСАД СИНДИКАТА (ДО ×3 КУША)!', 2.5);
    } else if (type === 'purge') {
      wantedStars = 0; SPIKES.length = 0;
      ND.RT.COPS.forEach(cp => { cp.patrol = true; cp.caught = 0; });
      const shuffled = [...NODES].sort(() => Math.random() - 0.5).slice(0, 6);
      const crates = shuffled.map((n, i) => ({ id: i, x: n.x, y: n.y, taken: false }));
      const rivals = [0, 1, 2].map(k => {
        const rn = NODES[(k * 5 + 3) % NODES.length];
        return {
          nick: ['VORTEX', 'SHARK', 'VIPER'][k],
          x: rn.x, y: rn.y, a: 0, vx: 0, vy: 0, spd: 145, score: 0,
          col: COL[(k * 3 + 1) % COL.length], p: CARS[(k * 11 + 5) % CARS.length]?.p
        };
      });
      SPEC_OP = {
        type: 'purge', title: 'СУДНАЯ НОЧЬ · ГОНКА ЗА ЯЩИКАМИ',
        crates, rivals, myScore: 0, goal: 4, timeLeft: 95, payPerCrate: 32000
      };
      ND.say('СУДНАЯ НОЧЬ: КОПОВ НЕТ! ЗАБЕРИ 4 ЯЩИКА БЫСТРЕЕ 3 СОПЕРНИКОВ!', 2.6);
    } else if (type === 'sprint') {
      const cps = [];
      let prev = { x: c.x, y: c.y };
      for (let k = 0; k < 4; k++) {
        const nxt = pickNextRoadTarget(prev, 620, 1180);
        cps.push({ x: nxt.tx, y: nxt.ty });
        prev = { x: nxt.tx, y: nxt.ty };
      }
      const rCar = CARS[Math.floor(Math.random() * CARS.length)];
      const rivalSpd = Math.min(350, Math.max(175, (c.mv || 220) * 0.96));
      SPEC_OP = {
        type: 'sprint', title: `СПРИНТ vs ${opts.nick || 'STREET_PRO'}`,
        cps, myCp: 0, aiCp: 0, timeLeft: 95,
        pay: Math.max(35000, Math.round((ND.streetBasePrize?.(ND.RT.cityLoc || 0) || 18000) * 2.4)),
        rival: {
          nick: opts.nick || 'STREET_PRO',
          x: c.x - Math.sin(c.a) * 28, y: c.y + Math.cos(c.a) * 28,
          a: c.a, vx: 0, vy: 0, spd: 90, maxSpd: rivalSpd,
          col: COL[Math.floor(Math.random() * COL.length)], p: rCar?.p
        }
      };
      ND.say(`ГОНКА ПО ГОРОДУ! ПРОЙДИ 4 ЧЕКПОИНТА БЫСТРЕЕ ${SPEC_OP.rival.nick}!`, 2.4);
    }
  }

  function stepEnemyCarAI(en, tgtX, tgtY, maxSpd, dt) {
    let tx = tgtX, ty = tgtY;
    const dist = Math.hypot(tx - en.x, ty - en.y);
    if (dist > 260 && !hasLineOfSight(en.x, en.y, tx, ty)) {
      const gps = buildGpsRoute(en, tx, ty);
      if (gps.length > 2) { tx = gps[Math.min(3, gps.length - 1)].x; ty = gps[Math.min(3, gps.length - 1)].y; }
    }
    const desired = Math.atan2(ty - en.y, tx - en.x);
    let bestAng = desired, bestSc = -1e9;
    for (const off of [0, -0.45, 0.45, -1.0, 1.0]) {
      const ang = desired + off;
      let clr = 110;
      for (let d = 22; d <= 110; d += 22) {
        if (solidAt(en.x + Math.cos(ang) * d, en.y + Math.sin(ang) * d, 10)) { clr = d - 22; break; }
      }
      const sc = clr * 1.3 + Math.cos(off) * 70;
      if (sc > bestSc) { bestSc = sc; bestAng = ang; }
    }
    let da = Math.atan2(Math.sin(bestAng - en.a), Math.cos(bestAng - en.a));
    en.a += Math.max(-3.9 * dt, Math.min(3.9 * dt, da));
    const pen = Math.max(0.62, 1 - Math.abs(da) * 0.42);
    en.spd = (en.spd || 90) + (maxSpd * pen - (en.spd || 90)) * Math.min(1, dt * 3.6);
    en.vx = Math.cos(en.a) * en.spd;
    en.vy = Math.sin(en.a) * en.spd;
    moveCarSmoothly(en, en.x + en.vx * dt, en.y + en.vy * dt, 10);
  }

  function stepSpecialOp(c, sp, dt) {
    if (!SPEC_OP || !c) return;
    const ND = window.ND;
    SPEC_OP.timeLeft -= dt;

    if (SPEC_OP.type === 'heist') {
      if (SPEC_OP.phase === 'approach') {
        if (Math.hypot(c.x - SPEC_OP.carX, c.y - SPEC_OP.carY) < 68) {
          SPEC_OP.hack += dt * 30;
          if (Math.random() < 0.25) window.NDAudio?.beep?.(600 + SPEC_OP.hack * 4, 0.04, 'square', 0.04);
          if (SPEC_OP.hack >= 100) {
            SPEC_OP.phase = 'escape';
            addWanted(3, 'ВЗЛОМ УДАЛСЯ! СИГНАЛИЗАЦИЯ + ОБЛАВА');
            spawnPoliceSpikeRoadblock(c);
          }
        } else {
          SPEC_OP.hack = Math.max(0, SPEC_OP.hack - dt * 15);
        }
      } else if (SPEC_OP.phase === 'escape') {
        SPEC_OP.jammerT -= dt;
        if (SPEC_OP.jammerT <= 0) {
          SPEC_OP.jammerT = SPEC_OP.jammerPeriod;
          spawnPoliceSpikeRoadblock(c);
          addWanted(1, 'СБОЙ ГЛУШИЛКИ! КОПЫ ВИДЯТ МАЯЧОК');
        }
        if (Math.hypot(c.x - SPEC_OP.dropX, c.y - SPEC_OP.dropY) < 78) {
          const reward = Math.round(SPEC_OP.pay * (0.4 + 0.6 * (SPEC_OP.int / 100)));
          finishSpecialOp(true, `УГОН СДАН (${Math.round(SPEC_OP.int)}%)! +${ND.fmt$(reward)}`, reward, 38, 1);
          return;
        }
      }
      if (SPEC_OP.timeLeft <= 0) finishSpecialOp(false, 'ВРЕМЯ УГОНА ВЫШЛО!');
    }

    else if (SPEC_OP.type === 'convoy') {
      if (SPEC_OP.phase === 'hunt') {
        const tr = SPEC_OP.truck;
        const e = EDGES[tr.edgeId] || EDGES[0];
        tr.d += tr.dir * tr.sp * dt;
        if (tr.d >= e.len || tr.d <= 0) {
          const atNode = tr.d >= e.len ? e.b : e.a;
          const pick = ADJ[atNode][Math.floor(Math.random() * ADJ[atNode].length)];
          tr.edgeId = pick.edgeId;
          const ne = EDGES[tr.edgeId];
          tr.dir = pick.rev ? -1 : 1;
          tr.d = pick.rev ? ne.len - 6 : 6;
        }
        const pt = edgePointAt(EDGES[tr.edgeId], tr.d);
        tr.x = pt.x; tr.y = pt.y; tr.a = tr.dir > 0 ? pt.ang : pt.ang + Math.PI;
        tr.ramCD = Math.max(0, tr.ramCD - dt);

        // Физический таран грузовика Синдиката
        if (Math.hypot(c.x - tr.x, c.y - tr.y) < 48 && tr.ramCD <= 0 && sp > 68) {
          const dmg = Math.min(28, Math.round(14 + sp * 0.08));
          tr.hp = Math.max(0, tr.hp - dmg);
          tr.ramCD = 0.9;
          tr.sp = Math.max(55, tr.sp - 10);
          c.vx *= 0.68; c.vy *= 0.68;
          window.NDAudio?.bumpThump?.(0.95);
          for (let k = 0; k < 14; k++) {
            const a2 = Math.random() * 6.28;
            c.sparks.push({ x: tr.x, y: tr.y, vx: Math.cos(a2) * 110, vy: Math.sin(a2) * 110, l: 0.4 });
          }
          ND.say(`ТАРАН БРОНЕВИКА -${dmg}% (ОСТ. ${Math.round(tr.hp)}%)`, 1.2);
          if (tr.hp <= 0) {
            SPEC_OP.phase = 'pickup';
            SPEC_OP.lootX = tr.x; SPEC_OP.lootY = tr.y;
            window.NDAudio?.blowout?.();
            ND.say('БРОНЕВИК ВСКРЫТ! ПОДБЕРИ КОНТЕЙНЕР И ВЕЗИ В ГАРАЖ!', 2.4);
          }
        }
      } else if (SPEC_OP.phase === 'pickup') {
        if (Math.hypot(c.x - SPEC_OP.lootX, c.y - SPEC_OP.lootY) < 62) {
          SPEC_OP.phase = 'deliver';
          addWanted(2, 'ЛУТ В БАГАЖНИКЕ! ВЕЗИ В ГАРАЖ!');
        }
      } else if (SPEC_OP.phase === 'deliver') {
        if (Math.hypot(c.x - SPEC_OP.dropX, c.y - SPEC_OP.dropY) < 95) {
          finishSpecialOp(true, `КОНТЕЙНЕР КАРАВАНА ДОСТАВЛЕН! +${ND.fmt$(SPEC_OP.pay)} И ПРО-КЕЙС!`, SPEC_OP.pay, 50, 2);
          return;
        }
      }

      // Охрана конвоя атакует игрока
      for (const esc of SPEC_OP.escorts) {
        stepEnemyCarAI(esc, c.x, c.y, Math.max(175, c.mv * 0.88), dt);
        const d = Math.hypot(c.x - esc.x, c.y - esc.y);
        if (d < 28) {
          const nx = (c.x - esc.x) / (d || 1), ny = (c.y - esc.y) / (d || 1);
          c.vx += nx * 48; c.vy += ny * 48;
          SPEC_OP.myArmor = Math.max(0, SPEC_OP.myArmor - 6);
          window.NDAudio?.bumpThump?.(0.7);
        }
        esc.shootCD -= dt;
        if (d < 270 && esc.shootCD <= 0 && hasLineOfSight(esc.x, esc.y, c.x, c.y)) {
          esc.shootCD = 1.6;
          tracers.push({ x1: esc.x, y1: esc.y, x2: c.x, y2: c.y, l: 0.14, col: '#ff5268' });
          SPEC_OP.myArmor = Math.max(0, SPEC_OP.myArmor - 5);
        }
      }
      if (SPEC_OP.myArmor <= 0) finishSpecialOp(false, 'ОХРАНА СИНДИКАТА УНИЧТОЖИЛА ТВОЮ МАШИНУ!');
      else if (SPEC_OP.timeLeft <= 0) finishSpecialOp(false, 'КАРАВАН УШЁЛ ИЗ ГОРОДА!');
    }

    else if (SPEC_OP.type === 'vip') {
      const wp = SPEC_OP.wps[SPEC_OP.wpIdx];
      SPEC_OP.ambushCD -= dt;
      if (SPEC_OP.ambushCD <= 0 && SPEC_OP.enemies.length < 3) {
        SPEC_OP.ambushCD = 15;
        const spC = spawnCopUnit(c, 0, false, true);
        SPEC_OP.enemies.push({ x: spC.x, y: spC.y, a: spC.a, vx: 0, vy: 0, spd: 140, shootCD: 1.3 });
        ND.say('! ЗАСАДА СИНДИКАТА НА МАРШРУТЕ!', 1.6);
      }
      for (const en of SPEC_OP.enemies) {
        stepEnemyCarAI(en, c.x, c.y, Math.max(185, c.mv * 0.92), dt);
        const d = Math.hypot(c.x - en.x, c.y - en.y);
        if (d < 29) {
          const nx = (c.x - en.x) / (d || 1), ny = (c.y - en.y) / (d || 1);
          c.vx += nx * 52; c.vy += ny * 52;
          SPEC_OP.armor = Math.max(0, SPEC_OP.armor - 8);
          window.NDAudio?.bumpThump?.(0.75);
        }
        en.shootCD -= dt;
        if (d < 260 && en.shootCD <= 0 && hasLineOfSight(en.x, en.y, c.x, c.y)) {
          en.shootCD = 1.55;
          tracers.push({ x1: en.x, y1: en.y, x2: c.x, y2: c.y, l: 0.14, col: '#c084fc' });
          SPEC_OP.armor = Math.max(0, SPEC_OP.armor - 6);
        }
      }
      if (wp && Math.hypot(c.x - wp.x, c.y - wp.y) < 76) {
        SPEC_OP.wpIdx++;
        window.NDAudio?.beep?.(860, 0.12);
        if (SPEC_OP.wpIdx >= SPEC_OP.wps.length) {
          const mul = 1 + (SPEC_OP.armor / 100) * 2;
          const reward = Math.round(SPEC_OP.pay * mul);
          finishSpecialOp(true, `VIP ДОСТАВЛЕН (×${mul.toFixed(1)})! +${ND.fmt$(reward)}`, reward, 34);
          return;
        }
        ND.say('ТОЧКА 1 ПРОЙДЕНА — ГОНИ К ТОЧКЕ ЭВАКУАЦИИ!', 1.8);
      }
      if (SPEC_OP.armor <= 0) finishSpecialOp(false, 'VIP-МАШИНА ПОДБИТА В ЗАСАДЕ!');
      else if (SPEC_OP.timeLeft <= 0) finishSpecialOp(false, 'ВРЕМЯ VIP-ЭСКОРТА ВЫШЛО!');
    }

    else if (SPEC_OP.type === 'purge') {
      wantedStars = 0;
      const openCrates = SPEC_OP.crates.filter(cr => !cr.taken);
      for (const cr of openCrates) {
        if (Math.hypot(c.x - cr.x, c.y - cr.y) < 62) {
          cr.taken = true;
          SPEC_OP.myScore++;
          window.NDAudio?.beep?.(920, 0.14);
          ND.say(`ЯЩИК СОБРАН (${SPEC_OP.myScore}/${SPEC_OP.goal})!`, 1.5);
          if (SPEC_OP.myScore >= SPEC_OP.goal) {
            finishSpecialOp(true, `СУДНАЯ НОЧЬ: ПОБЕДА! +${ND.fmt$(SPEC_OP.myScore * SPEC_OP.payPerCrate + 50000)}`, SPEC_OP.myScore * SPEC_OP.payPerCrate + 50000, 48, 1);
            return;
          }
        }
      }
      for (const rv of SPEC_OP.rivals) {
        const rem = SPEC_OP.crates.filter(cr => !cr.taken);
        if (!rem.length) break;
        rem.sort((a, b) => Math.hypot(a.x - rv.x, a.y - rv.y) - Math.hypot(b.x - rv.x, b.y - rv.y));
        const tgt = rem[0];
        stepEnemyCarAI(rv, tgt.x, tgt.y, Math.max(175, c.mv * 0.86), dt);
        if (Math.hypot(rv.x - tgt.x, rv.y - tgt.y) < 50) {
          tgt.taken = true; rv.score++;
          ND.say(`${rv.nick} ЗАБРАЛ ЯЩИК! ТАРАНЬ ЕГО!`, 1.4);
        }
        // Таран соперника выбивает у него кэш
        if (Math.hypot(c.x - rv.x, c.y - rv.y) < 32 && sp > 85) {
          addComboPoints(6500, `ВЫБИЛ ЛУТ У ${rv.nick}!`);
          rv.vx *= -0.5; rv.vy *= -0.5;
          window.NDAudio?.bumpThump?.(0.85);
        }
      }
      if (SPEC_OP.crates.every(cr => cr.taken) || SPEC_OP.timeLeft <= 0) {
        const bestAi = Math.max(...SPEC_OP.rivals.map(r => r.score), 0);
        if (SPEC_OP.myScore >= bestAi && SPEC_OP.myScore > 0) {
          finishSpecialOp(true, `СУДНАЯ НОЧЬ ЗАВЕРШЕНА (${SPEC_OP.myScore} ящ.)!`, SPEC_OP.myScore * SPEC_OP.payPerCrate, 35);
        } else {
          finishSpecialOp(false, 'СОПЕРНИКИ СОБРАЛИ БОЛЬШЕ КОНТРАБАНДЫ!');
        }
      }
    }

    else if (SPEC_OP.type === 'sprint') {
      const myTgt = SPEC_OP.cps[SPEC_OP.myCp];
      const rv = SPEC_OP.rival;
      const aiTgt = SPEC_OP.cps[SPEC_OP.aiCp];
      if (aiTgt) {
        stepEnemyCarAI(rv, aiTgt.x, aiTgt.y, rv.maxSpd, dt);
        if (Math.hypot(rv.x - aiTgt.x, rv.y - aiTgt.y) < 76) {
          SPEC_OP.aiCp++;
          if (SPEC_OP.aiCp >= SPEC_OP.cps.length) {
            finishSpecialOp(false, `${rv.nick} ПРИШЁЛ К ФИНИШУ ПЕРВЫМ!`);
            return;
          }
        }
      }
      if (myTgt && Math.hypot(c.x - myTgt.x, c.y - myTgt.y) < 78) {
        SPEC_OP.myCp++;
        window.NDAudio?.beep?.(880, 0.12);
        if (SPEC_OP.myCp >= SPEC_OP.cps.length) {
          finishSpecialOp(true, `ПОБЕДА В УЛИЧНОМ СПРИНТЕ! +${ND.fmt$(SPEC_OP.pay)}`, SPEC_OP.pay, 30);
          return;
        }
        ND.say(`ЧЕКПОИНТ ${SPEC_OP.myCp}/${SPEC_OP.cps.length}!`, 1.0);
      }
      if (SPEC_OP.timeLeft <= 0) finishSpecialOp(false, 'ВРЕМЯ СПРИНТА ВЫШЛО!');
    }
  }

  function getActiveGpsTarget(c) {
    const RT = window.ND?.RT;
    if (SPEC_OP) {
      if (SPEC_OP.type === 'heist') return SPEC_OP.phase === 'approach' ? { x: SPEC_OP.carX, y: SPEC_OP.carY, col: '#f59e0b' } : { x: SPEC_OP.dropX, y: SPEC_OP.dropY, col: '#38e89b' };
      if (SPEC_OP.type === 'convoy') {
        if (SPEC_OP.phase === 'hunt') return { x: SPEC_OP.truck.x, y: SPEC_OP.truck.y, col: '#ff5268' };
        if (SPEC_OP.phase === 'pickup') return { x: SPEC_OP.lootX, y: SPEC_OP.lootY, col: '#f59e0b' };
        return { x: SPEC_OP.dropX, y: SPEC_OP.dropY, col: '#38e89b' };
      }
      if (SPEC_OP.type === 'vip') {
        const wp = SPEC_OP.wps[SPEC_OP.wpIdx];
        return wp ? { x: wp.x, y: wp.y, col: '#a855f7' } : null;
      }
      if (SPEC_OP.type === 'purge') {
        const rem = SPEC_OP.crates.filter(cr => !cr.taken);
        if (!rem.length) return null;
        rem.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
        return { x: rem[0].x, y: rem[0].y, col: '#f59e0b' };
      }
      if (SPEC_OP.type === 'sprint') {
        const cp = SPEC_OP.cps[SPEC_OP.myCp];
        return cp ? { x: cp.x, y: cp.y, col: '#38e89b' } : null;
      }
    }
    if (RT?.J && RT.J.tx < 1e7) return { x: RT.J.tx, y: RT.J.ty, col: RT.J.k === 'black_cargo' ? '#e8ba4a' : '#38e89b' };
    if (gpsManual) return { x: gpsManual.x, y: gpsManual.y, col: '#f59e0b' };
    return null;
  }

  function setGpsToNearest(spotId) {
    const c = window.ND?.RT?.C;
    if (!c) return;
    const spots = SPECIAL_SPOTS.filter(s => s.id === spotId);
    if (!spots.length) return;
    spots.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    gpsManual = { x: spots[0].x, y: spots[0].y, tag: spots[0].tag };
    window.ND?.say(`GPS ПРОЛОЖЕН: ${spots[0].tag}`, 1.6);
  }

  // ===== 6. ВХОД, МИССИИ И ШАГ СИМУЛЯЦИИ ГОРОДА =====
  function districtCenter(dk) {
    const n = NODES[dk] || NODES[0];
    return { x: n.x, y: n.y };
  }

  function setupScene(dk) {
    const ND = window.ND; if (!ND) return;
    const RT = ND.RT, S = ND.S;
    RT.cityLoc = dk || 0;
    RT.cityScene = 'open';
    const s = ND.stats(S.cur);
    const mv = Math.min(340, 155 + Math.min(1800, s.hp) / s.w * 175);
    const spawn = districtCenter(RT.cityLoc);
    const inCoop = window.NDOnline?.state?.room?.kind === 'city';

    RT.C = {
      x: spawn.x + (inCoop ? (Math.random() - 0.5) * 44 : 0),
      y: spawn.y + (inCoop ? (Math.random() - 0.5) * 44 : 0),
      z: 0, vz: 0,
      a: -Math.PI / 2, av: 0, vx: 0, vy: 0, vf: 0, vl: 0,
      steerAng: 0, wheelSpin: 0,
      mv, ac: mv * 1.32, brk: s.brk, sus: Math.min(12, s.sus), n2: s.n2o ? 1 : 0,
      nit: false, brake: false, drf: false, gasB: false, lt: false, rt: false,
      rpm: 1200, skid: [], smoke: [], sparks: []
    };
    pushOutOfWalls(RT.C, 11);

    wantedStars = 0; wantedDecay = 0; tracers.length = 0; SPIKES.length = 0; SPEC_OP = null; gpsManual = null;
    COMBO = { mult: 1, hotCash: 0, timer: 0, streak: 0, lastLabel: '', labelT: 0 };
    ROAM_RACERS.length = 0; ROAM_RACERS.push(spawnRoamRacer(RT.C.x, RT.C.y), spawnRoamRacer(RT.C.x, RT.C.y));
    RT.C.flatT = 0;
    // 2 дежурных патруля спокойно ездят по городу (видят нарушения рядом с собой)
    RT.COPS = [spawnCopUnit(RT.C, 0, true), spawnCopUnit(RT.C, 1, true)];
    RT.COP = RT.COPS[0];

    const lowQ = window.NDR?.isLowQuality?.();
    RT.N = [];
    for (let k = 0; k < (inCoop ? 6 : 10); k++) RT.N.push(spawnRoadNpc(RT.C.x, RT.C.y));
    RT.PEDS = [];
    for (let k = 0; k < (lowQ ? 10 : 18); k++) RT.PEDS.push(spawnRoadPed(RT.C.x, RT.C.y));

    RT.cam = { x: RT.C.x - innerWidth / 2, y: RT.C.y - innerHeight / 2 };
    RT.zoom = RT.zb;
    RT.nearSpot = null;
    window.NDOnline?.pushPresence(RT.cityLoc, 'city');
  }

  function enter(dk) {
    const ND = window.ND; if (!ND || !ND.S.o[ND.S.cur]) return;
    const RT = ND.RT, S = ND.S, DIST = window.NDData?.DIST || [];
    window.NDR?.dropBgCache?.();
    document.body.classList.add('city');
    document.body.classList.remove('mapmode', 'sheet-open', 'gar-open', 'drift');
    document.body.classList.toggle('btnctl', S.set.ctl === 'btn');
    window.NDMap?.setActive(false);
    RT.garOpen = false;
    RT.mode = 'city';
    setupScene(dk != null ? dk : (RT.cityLoc || 0));
    window.NDAudio?.init();
    const rm = window.NDOnline?.state?.room;
    ND.say(rm && rm.kind === 'city' ? `КОМНАТА ${rm.code} · ${DIST[RT.cityLoc]?.n?.toUpperCase() || 'ГОРОД'}` : (DIST[RT.cityLoc]?.full?.toUpperCase() || 'ГОРОД'), 1.8);
    ND.ui();
  }

  function teleport(dk) {
    const ND = window.ND; if (!ND) return;
    if (ND.RT.mode !== 'city') enter(dk);
    else { setupScene(dk); ND.say('РАЙОН: ' + (window.NDData?.DIST?.[dk]?.full?.toUpperCase() || ''), 1.6); }
  }

  function exit() {
    const ND = window.ND; if (!ND) return;
    const RT = ND.RT;
    document.body.classList.remove('city');
    if (COMBO.hotCash > 0) bankHotCombo();
    RT.mode = 'map'; RT.C = null; RT.J = null; RT.COP = null; RT.COPS = []; RT.PEDS = []; RT.nearSpot = null; wantedStars = 0; SPIKES.length = 0; SPEC_OP = null; gpsManual = null;
    if (window.NDOnline?.state?.room?.kind === 'city') window.NDOnline.leaveRoom();
    window.NDAudio?.updateEngine({ on: false });
    window.NDShaders?.hide(ND.cv);
    window.NDMap?.setActive(true);
    window.NDOnline?.pushPresence(RT.cityLoc || 0, 'map');
    ND.save(); ND.ui();
  }

  function pickNextRoadTarget(c, minD = 750, maxD = 1850) {
    const cands = NODES.filter(n => {
      const d = Math.hypot(n.x - c.x, n.y - c.y);
      return d >= minD && d <= maxD;
    });
    const pick = cands.length ? cands[Math.floor(Math.random() * cands.length)] : NODES[Math.floor(Math.random() * NODES.length)];
    return { tx: pick.x, ty: pick.y };
  }

  function startJob(ord) {
    const ND = window.ND; if (!ND || !ord) return;
    const { CARS = [], DIST = [] } = window.NDData || {};
    if (ord.kind === 'street' || ord.kind === 'ta' || ord.kind === 'clan') {
      const dk = ord.dk || 0, s = ND.stats(ND.S.cur);
      if (ord.kind === 'ta') ND.startRace(null, { ta: 1, name: ord.title, car: 0, hp: 100, prize: ord.pay, dist: DIST[dk].dist, wet: DIST[dk].wet, dk });
      else {
        const ci = Math.floor(Math.random() * CARS.length);
        ND.startRace(null, { clanOrder: ord.kind === 'clan', name: ord.title, car: ci, hp: Math.max(72, Math.round((s.pi * (0.91 + Math.random() * 0.11) * CARS[ci].w) / 1000)), prize: ord.pay, dist: DIST[dk].dist, wet: DIST[dk].wet, dk });
      }
      return;
    }

    enter(ord.dk || 0);
    const RT = ND.RT, c = RT.C;
    RT.J = {
      k: ord.kind, title: ord.title, pay: ord.pay, storyEp: ord.storyEp ?? null,
      int: 100, cpLeft: ord.checkpoints || 6, targetSpeed: ord.targetSpeed || 165, peakSpeed: 0,
      t: ord.cityTime || ord.time || (ord.kind === 'chase' ? 35 : 68),
      tx: 1e9, ty: 1e9
    };

    if (ord.kind === 'delivery' || ord.kind === 'black_cargo') {
      const tgt = pickNextRoadTarget(c, 950, 2100);
      RT.J.tx = tgt.tx; RT.J.ty = tgt.ty;
      if (ord.kind === 'black_cargo') {
        addWanted(ord.stars || 2, 'ЧЁРНЫЙ ГРУЗ! ПОЛИЦИЯ НА ХВОСТЕ');
      } else {
        ND.say('ДОСТАВКА: ЕДЬ ПО ЗЕЛЁНОЙ ЛИНИИ GPS!', 2.2);
      }
    } else if (ord.kind === 'checkpoints') {
      const tgt = pickNextRoadTarget(c, 550, 1300);
      RT.J.tx = tgt.tx; RT.J.ty = tgt.ty;
      ND.say(`ЧЕКПОИНТЫ: ОСТАЛОСЬ ${RT.J.cpLeft}! ЕДЬ ПО GPS!`, 2.2);
    } else if (ord.kind === 'speedtrap') {
      const tgt = pickNextRoadTarget(c, 650, 1500);
      RT.J.tx = tgt.tx; RT.J.ty = tgt.ty;
      ND.say(`РАДАР: РАЗГОНИСЬ ДО ${RT.J.targetSpeed} КМ/Ч!`, 2.2);
    } else if (ord.kind === 'chase') {
      wantedStars = 3;
      RT.COPS = [spawnCopUnit(c, 0, false), spawnCopUnit(c, 1, false), spawnCopUnit(c, 2, false)];
      RT.COP = RT.COPS[0];
      ND.say('ОБЛАВА! УХОДИ ОТ 3 ЭКИПАЖЕЙ ПОЛИЦИИ!', 2.2);
    }
  }

  function endJob(ok, pay) {
    const ND = window.ND; if (!ND) return;
    const S = ND.S, RT = ND.RT;
    pay = Math.round(pay * (ND.clanCashMult?.() || 1));
    const stEp = RT.J?.storyEp;
    if (ok) {
      S.cash += pay; S.jobs++; S.rep += (RT.J?.k === 'black_cargo' ? 22 : 12);
      if (stEp != null && window.NDData?.STORY_EPISODES?.[stEp]) {
        const ep = window.NDData.STORY_EPISODES[stEp];
        S.rep += ep.rep;
        if ((S.storyEp || 0) <= ep.id) { S.storyEp = ep.id + 1; S.cases[ep.caseId] = (S.cases[ep.caseId] || 0) + 1; }
      }
      ND.save(); window.NDAudio?.beep(880, 0.18);
    } else {
      window.NDAudio?.beep(200, 0.3, 'sawtooth');
    }
    ND.say(ok ? 'МИССИЯ ВЫПОЛНЕНА +' + ND.fmt$(pay) : 'МИССИЯ ПРОВАЛЕНА', 2.2);
    RT.J = null; wantedStars = 0;
    RT.COPS.forEach(cp => { cp.patrol = true; cp.caught = 0; });
    if (stEp != null) {
      setTimeout(() => { exit(); ND.onCityStoryComplete?.(stEp, ok, pay); }, 950);
    }
  }

  function hitCity(v) {
    const J = window.ND?.RT?.J;
    if (v > 45) window.NDAudio?.bumpThump(0.7);
    if (v > 145) loseHotCombo('ЖЁСТКИЙ УДАР');
    if (J && (J.k === 'delivery' || J.k === 'black_cargo')) J.int = Math.max(20, J.int - v * 0.12);
  }

  function step(dt) {
    if (window.__ND_UG_OPEN) return;
    const ND = window.ND; if (!ND) return;
    const RT = ND.RT, S = ND.S, c = RT.C; if (!c) return;
    const jy = RT.jy, K = RT.K;
    const { CARS = [], DIST = [], FUEL_CFG } = window.NDData || {};
    const curDk = districtOfPos(c.x, c.y);
    RT.cityLoc = curDk;
    const wet = DIST[curDk]?.wet, snow = isCitySnow(curDk);
    const q = ND.st(S.cur);
    const tire = q.tire ?? 100;
    const hasFuel = q.fuel == null ? true : q.fuel > 0;
    const sp = Math.hypot(c.vx, c.vy), drf = !!(c.drf || K.ShiftLeft || K.KeyC), nit = (c.nit || K.KeyN) && c.n2 > 0;
    const isBtn = S.set.ctl === 'btn';

    koOutCD = Math.max(0, koOutCD - dt);
    koHitCD = Math.max(0, koHitCD - dt);
    bumpCD = Math.max(0, bumpCD - dt);
    jumpCD = Math.max(0, jumpCD - dt);

    let th = 0, rev = false, steer = 0;
    if (isBtn) {
      steer = (c.rt || K.KeyD || K.ArrowRight ? 1 : 0) - (c.lt || K.KeyA || K.ArrowLeft ? 1 : 0);
      th = (c.gasB || K.KeyW || K.ArrowUp) ? 1 : 0;
      rev = !!(c.brake || K.KeyS || K.ArrowDown || K.Space);
      const spdFactor = Math.min(1, sp / 20), steerRate = (drf ? 4.3 : 3.45) + c.sus * 0.12;
      const targetAv = steer * steerRate * (sp > 4 ? (0.45 + 0.55 * spdFactor) : 0) * (c.vf < -5 ? -1 : 1);
      c.av = (c.av || 0) + (targetAv - (c.av || 0)) * Math.min(1, dt * (drf ? 9.5 : 16));
      c.a += c.av * dt;
    } else {
      let jx = 0, jv = 0;
      if (jy.on) { jx = jy.x; jv = jy.y; }
      else {
        jx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
        jv = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0);
        const l = Math.hypot(jx, jv); if (l) { jx /= l; jv /= l; }
      }
      const mag = Math.min(1, Math.hypot(jx, jv));
      if (mag > 0.14) {
        let da = Math.atan2(jv, jx) - c.a; da = Math.atan2(Math.sin(da), Math.cos(da));
        steer = Math.max(-1, Math.min(1, da * 1.9));
        const tr = ((drf ? 4.4 : 3.45) + c.sus * 0.12 + 2.6 / (1 + sp / 75)) * dt;
        c.a += Math.max(-tr, Math.min(tr, da));
      }
      th = mag > 0.14 ? Math.min(1, (mag - 0.14) / 0.62) : 0;
      rev = !!(c.brake || K.Space);
    }

    // Расход бензина при езде по городу (если пустой бак — машина еле ползёт до АЗС)
    if (q.fuel != null && (th > 0.1 || nit)) {
      const burn = (FUEL_CFG?.cityPerSec || 0.42) * (nit ? 1.5 : 1) * dt;
      q.fuel = Math.max(0, +(q.fuel - burn).toFixed(2));
    }
    if (c.flatT > 0) {
      c.flatT = Math.max(0, c.flatT - dt);
      if (sp > 30 && Math.random() < 0.45) c.sparks.push({ x: c.x, y: c.y, vx: -c.vx * 0.3 + (Math.random() - 0.5) * 40, vy: -c.vy * 0.3 + (Math.random() - 0.5) * 40, l: 0.25 });
    }
    const fuelMul = (hasFuel ? 1.0 : 0.34) * (c.flatT > 0 ? 0.62 : 1.0);

    const tgtSteer = Math.max(-0.55, Math.min(0.55, steer * 0.50 + (drf ? -Math.sign(c.vl || 0) * 0.14 : 0)));
    c.steerAng = (c.steerAng || 0) + (tgtSteer - (c.steerAng || 0)) * Math.min(1, dt * 16);
    c.wheelSpin = (c.wheelSpin || 0) + (c.vf || 0) * dt * 0.25;

    // Вертикальная физика подлётов с трамплинов
    if (c.z > 0 || c.vz > 0) {
      c.vz -= 18 * dt;
      c.z += c.vz * dt;
      if (c.z <= 0) {
        const imp = Math.abs(c.vz);
        c.z = 0; c.vz = 0;
        if (imp > 2.2) {
          window.NDAudio?.jumpLand?.(Math.min(1, imp / 8));
          for (let k = 0; k < 10; k++) {
            const a2 = Math.random() * 6.28, s2 = 30 + Math.random() * 90;
            c.sparks.push({ x: c.x, y: c.y, vx: Math.cos(a2) * s2, vy: Math.sin(a2) * s2, l: 0.35 });
          }
        }
      }
    }

    const fx = Math.cos(c.a), fy = Math.sin(c.a);
    let vf = c.vx * fx + c.vy * fy, vl = -c.vx * fy + c.vy * fx;
    if (nit) c.n2 = Math.max(0, c.n2 - dt * 0.28);
    if (rev) {
      if (vf > 12) vf -= Math.min(vf, c.ac * 2.4 * c.brk * dt);
      else vf = Math.max(-75, vf - c.ac * 0.78 * dt);
    } else if (th > 0) {
      vf += th * c.ac * fuelMul * (nit ? 1.85 : (drf ? 1.06 : 1)) * dt;
    }

    const offRoad = roadClearance(c.x, c.y) > 14;
    if (drf && sp > 28 && c.z <= 0.05) {
      vl += steer * Math.min(155, sp) * 1.38 * dt;
      vl *= Math.exp(-(wet || snow ? 1.25 : 2.0) * dt);
      vl = Math.max(-155, Math.min(155, vl)); vf *= Math.exp(-0.24 * dt);
    } else {
      const tireM = tire < 30 ? 0.62 : 1, latGrip = ((wet || snow || offRoad ? 4.2 : 8.4) + c.sus * 0.35) * tireM;
      vl *= Math.exp(-latGrip * dt);
      vf *= Math.exp(-(th ? (offRoad ? 0.52 : 0.30) : 1.15) * dt);
    }
    vf = Math.min(vf, c.mv * fuelMul * (nit ? 1.38 : 1));
    c.vf = vf; c.vx = fx * vf - fy * vl; c.vy = fy * vf + fx * vl; c.vl = vl;

    const slipAng = sp > 34 ? Math.atan2(Math.abs(vl), Math.max(18, Math.abs(vf))) * 180 / Math.PI : 0;
    const isSliding = c.z <= 0.05 && sp > 40 && slipAng > 13 && slipAng < 78;

    // Движение со скольжением вдоль стен
    if (moveCarSmoothly(c, c.x + c.vx * dt, c.y + c.vy * dt, 11)) hitCity(sp * 0.65);

    // Проверка трамплинов (подлёты) и кочек на дороге
    if (c.z <= 0.05 && jumpCD <= 0 && sp > 95) {
      for (const jm of JUMPS) {
        if (Math.hypot(c.x - jm.x, c.y - jm.y) < 36) {
          c.vz = Math.min(7.8, (sp / 38) * jm.boost);
          jumpCD = 1.6;
          window.NDAudio?.bumpThump(0.75);
          ND.say('ПОДЛЁТ!', 0.9);
          break;
        }
      }
    }
    if (c.z <= 0.05 && bumpCD <= 0 && sp > 70) {
      for (const bm of BUMPS) {
        if (Math.hypot(c.x - bm.x, c.y - bm.y) < 28) {
          c.vz = 1.6;
          bumpCD = 0.9;
          window.NDAudio?.bumpThump(0.55);
          break;
        }
      }
    }

    // Проверка хабов (Гараж и АЗС)
    RT.nearSpot = null;
    for (const spSpot of SPECIAL_SPOTS) {
      if (Math.hypot(c.x - spSpot.x, c.y - spSpot.y) < spSpot.r + 18) {
        RT.nearSpot = spSpot;
        break;
      }
    }

    // NPC-трафик плавно едет по сплайнам и тормозит на перекрёстках при красном
    const sig = getTrafficSignal();
    RT.N.forEach((n, k) => {
      const e = EDGES[n.edgeId] || EDGES[0];
      const nearEnd = (n.dir > 0 && e.len - n.d < 70) || (n.dir < 0 && n.d < 70);
      const endNode = NODES[n.dir > 0 ? e.b : e.a];
      const stopLight = nearEnd && endNode?.light && sig.ns === 'red';
      if (stopLight) n.sp = Math.max(0, n.sp - 140 * dt);
      else n.sp = Math.min(n.b, n.sp + 48 * dt);

      n.d += n.dir * n.sp * dt;
      if (n.d >= e.len || n.d <= 0) {
        const atNode = n.d >= e.len ? e.b : e.a;
        const choices = ADJ[atNode];
        const pick = choices[Math.floor(Math.random() * choices.length)];
        n.edgeId = pick.edgeId;
        const ne = EDGES[n.edgeId];
        n.dir = pick.rev ? -1 : 1;
        n.d = pick.rev ? ne.len - 4 : 4;
      }
      const ne = EDGES[n.edgeId];
      const pt = edgePointAt(ne, n.d);
      const lane = ne.hw * 0.44 * n.dir;
      n.x = pt.x + pt.nx * lane;
      n.y = pt.y + pt.ny * lane;
      n.ang = n.dir > 0 ? pt.ang : pt.ang + Math.PI;

      if (Math.hypot(n.x - c.x, n.y - c.y) > 1650) {
        RT.N[k] = spawnRoadNpc(c.x, c.y);
      } else if (c.z < 0.8 && Math.hypot(n.x - c.x, n.y - c.y) < 27) {
        hitCity(sp); c.vx *= 0.55; c.vy *= 0.55; n.sp = 8;
        moveCarSmoothly(c, c.x + (c.x - n.x) * 0.25, c.y + (c.y - n.y) * 0.25, 11);
      }
    });

    // Пешеходы на обочинах: звезда даётся ТОЛЬКО если рядом есть коп и он вас видит!
    for (let k = 0; k < RT.PEDS.length; k++) {
      const pd = RT.PEDS[k];
      if (Math.hypot(pd.x - c.x, pd.y - c.y) > 1350) { RT.PEDS[k] = spawnRoadPed(c.x, c.y); continue; }
      if (pd.state === 'hit') {
        pd.hitT -= dt;
        pd.x += pd.vx * dt; pd.y += pd.vy * dt;
        pd.vx *= 0.90; pd.vy *= 0.90;
        if (pd.hitT <= 0) RT.PEDS[k] = spawnRoadPed(c.x, c.y);
        continue;
      }
      pd.phase += dt * 7.2;
      const e = EDGES[pd.edgeId] || EDGES[0];
      pd.d += pd.dir * pd.spd * dt;
      if (pd.d >= e.len - 20 || pd.d <= 20) pd.dir = -pd.dir;
      const pt = edgePointAt(e, pd.d);
      const off = (e.hw + 14) * pd.side;
      pd.x = pt.x + pt.nx * off;
      pd.y = pt.y + pt.ny * off;
      pd.ang = pd.dir > 0 ? pt.ang : pt.ang + Math.PI;

      if (c.z < 0.6 && Math.hypot(pd.x - c.x, pd.y - c.y) < 18 && sp > 18) {
        pd.state = 'hit'; pd.hitT = 2.2;
        pd.vx = c.vx * 0.72 + (Math.random() - 0.5) * 35;
        pd.vy = c.vy * 0.72 + (Math.random() - 0.5) * 35;
        window.NDAudio?.bumpThump(0.75);
        try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('heavy'); } catch {}

        // Главная проверка: видел ли это полицейский патруль?
        const seenByCop = RT.COPS.some(cp =>
          Math.hypot(cp.x - c.x, cp.y - c.y) < 420 && hasLineOfSight(cp.x, cp.y, c.x, c.y)
        );
        if (seenByCop) {
          addWanted(1, 'КОП ЗАМЕТИЛ НАЕЗД! ПОГОНЯ');
        } else {
          ND.say('СБИТ ПЕШЕХОД (КОПОВ РЯДОМ НЕТ)', 1.2);
        }
      }
    }

    // Онлайн-комната города
    const ost = window.NDOnline?.state, rm = ost?.room;
    if (rm && rm.kind === 'city') {
      window.NDOnline.sendPeerState({
        x: Math.round(c.x), y: Math.round(c.y), a: +c.a.toFixed(3),
        vx: Math.round(c.vx), vy: Math.round(c.vy),
        steer: +c.steerAng.toFixed(2), drf: isSliding ? 1 : 0, nit: nit ? 1 : 0, brk: rev ? 1 : 0
      });
      const peers = window.NDOnline.sampleRoomPeers();
      if (rm.active) {
        if (rm.mode === 'tag' && rm.itId === ost.myId) {
          for (const p of peers) {
            if (Math.hypot(p.x - c.x, p.y - c.y) < 34) {
              window.NDOnline.sendRoomEvent('tag', { targetId: p.id });
              window.NDAudio?.beep(860, 0.1);
              break;
            }
          }
        } else if (rm.mode === 'knockout') {
          const zc = districtCenter(curDk);
          if (Math.hypot(c.x - zc.x, c.y - zc.y) > (rm.zoneR || 880) && koOutCD <= 0) {
            koOutCD = 0.7; window.NDOnline.sendRoomEvent('ko_out'); ND.say('ВЕРНИСЬ В ЗОНУ!', 0.7);
          }
          for (const p of peers) {
            if (p.alive === false) continue;
            if (Math.hypot(p.x - c.x, p.y - c.y) < 34 && koHitCD <= 0) {
              koHitCD = 0.55;
              const dmg = Math.max(8, Math.min(28, Math.round(sp * 0.12)));
              window.NDOnline.sendRoomEvent('ko_hit', { targetId: p.id, dmg });
              window.NDAudio?.bumpThump(0.85);
              c.vx *= -0.35; c.vy *= -0.35;
              ND.say(`ТАРАН -${dmg} HP!`, 0.9);
            }
          }
        } else if (rm.mode === 'cops' && wantedStars === 0) {
          addWanted(2, 'РЕЖИМ: ПОБЕГ ОТ КОПОВ');
        }
      }
    }

    // Дым, следы шин и искры
    const lowQ = window.NDR?.isLowQuality?.();
    if (isSliding) {
      ND.wearTires(S.cur, dt * 0.52);
      const rx = c.x - fx * 11, ry = c.y - fy * 11, sxL = -fy * 6, syL = fx * 6;
      c.skid.push({ x1: rx + sxL, y1: ry + syL, x2: rx - sxL, y2: ry - syL });
      if (c.skid.length > 110) c.skid.shift();
      if (!lowQ || Math.random() < 0.5) {
        c.smoke.push({ x: rx + (Math.random() > 0.5 ? sxL : -sxL), y: ry + (Math.random() > 0.5 ? syL : -syL), l: 0.65, ml: 0.65, r: 10 + Math.random() * 5, puff: Math.floor(Math.random() * 4), rot: Math.random() * 6 });
        if (c.smoke.length > (lowQ ? 26 : 52)) c.smoke.shift();
      }
    }
    c.smoke.forEach(s => { s.l -= dt; s.r += dt * 18; s.rot += dt * 1.4; });
    c.smoke = c.smoke.filter(s => s.l > 0);
    c.sparks.forEach(s => { s.l -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.9; s.vy *= 0.9; });
    c.sparks = c.sparks.filter(s => s.l > 0);
    c.rpm = 1200 + Math.min(1, Math.abs(vf) / c.mv) * 5600 + (isSliding ? 900 : 0);

    if (snow) {
      citySnowflakes.forEach(f => { f.y = (f.y + f.sp * dt) % 1; f.x = (f.x + 0.07 * dt) % 1; });
    }

    window.NDAudio?.updateEngine({
      on: true, type: ND.stats(S.cur).eng || CARS[S.cur].eng, maxRpm: ND.stats(S.cur).rpmMax || CARS[S.cur].rpmMax,
      rpm: c.rpm, speed: sp * 0.25, throttle: (th > 0.1 || nit) && hasFuel,
      hasTurbo: CARS[S.cur].tb || q.u[1] > 0,
      slip: isSliding ? Math.min(1, slipAng / 45) : 0, wet: wet || snow, nit, airborne: c.z > 0.1
    });

    // Стрит-комбо (Near-miss + дрифт + подлёты + радары)
    if (COMBO.labelT > 0) COMBO.labelT -= dt;
    if (camFlashAlpha > 0) camFlashAlpha = Math.max(0, camFlashAlpha - dt * 2.4);
    if (COMBO.timer > 0) {
      COMBO.timer -= dt;
      if (COMBO.timer <= 0 && COMBO.hotCash > 0) bankHotCombo('СТРИТ-КОМБО');
    }
    if (isSliding && sp > 75) {
      COMBO.hotCash += 420 * dt;
      COMBO.timer = Math.max(COMBO.timer, 3.5);
    }

    // Проверка Near-Miss мимо трафика на скорости 105+ км/ч
    const curKmhNow = Math.round(sp * 0.9);
    for (const n of RT.N) {
      if (n.nmCD > 0) { n.nmCD -= dt; continue; }
      const dNpc = Math.hypot(n.x - c.x, n.y - c.y);
      if (dNpc >= 26 && dNpc < 52 && curKmhNow >= 105) {
        n.nmCD = 3.5;
        addComboPoints(1400, `ПРОСКОЧИЛ! ×${Math.min(5, 1 + Math.floor((COMBO.streak + 1) / 3))}`);
        window.NDAudio?.beep?.(780, 0.05, 'triangle', 0.05);
      }
    }

    // Стационарные камеры-радары скорости
    for (const sc of SPEED_CAMS) {
      if (sc.cd > 0) sc.cd -= dt;
      if (sc.flash > 0) sc.flash = Math.max(0, sc.flash - dt * 2.5);
      if (sc.cd <= 0 && Math.hypot(c.x - sc.x, c.y - sc.y) < 58 && curKmhNow >= 135) {
        sc.cd = 12; sc.flash = 1; camFlashAlpha = 0.55;
        const prize = curKmhNow >= 220 ? 9500 : (curKmhNow >= 175 ? 5200 : 2600);
        const recTxt = curKmhNow > sc.best ? ' (РЕКОРД!)' : '';
        if (curKmhNow > sc.best) sc.best = curKmhNow;
        addComboPoints(prize, `РАДАР ${curKmhNow} КМ/Ч${recTxt}`);
        window.NDAudio?.beep?.(1080, 0.08, 'triangle', 0.07);
        if (curKmhNow >= 210 && Math.random() < 0.42 && wantedStars < 3) addWanted(1, 'РАДАР СЛИЛ ПРЕВЫШЕНИЕ КОПАМ');
      }
    }

    // Блуждающие уличные гонщики (можно вызвать на живой спринт прямо в городе!)
    for (let k = 0; k < ROAM_RACERS.length; k++) {
      const rr = ROAM_RACERS[k];
      const e = EDGES[rr.edgeId] || EDGES[0];
      rr.d += rr.dir * rr.sp * dt;
      if (rr.d >= e.len || rr.d <= 0) {
        const atNode = rr.d >= e.len ? e.b : e.a;
        const pick = ADJ[atNode][Math.floor(Math.random() * ADJ[atNode].length)];
        rr.edgeId = pick.edgeId;
        const ne = EDGES[rr.edgeId];
        rr.dir = pick.rev ? -1 : 1;
        rr.d = pick.rev ? ne.len - 5 : 5;
      }
      const pt = edgePointAt(EDGES[rr.edgeId], rr.d);
      rr.x = pt.x; rr.y = pt.y; rr.ang = rr.dir > 0 ? pt.ang : pt.ang + Math.PI;
      if (!RT.nearSpot && !SPEC_OP && !RT.J && Math.hypot(rr.x - c.x, rr.y - c.y) < 110) {
        RT.nearSpot = { id: 'roam_duel', label: `ВЫЗВАТЬ ${rr.nick} НА СПРИНТ`, nick: rr.nick };
      }
    }

    // Узнаваемость машины ("Слух" / ориентировка): копы быстрее палят известную тачку и чаще ставят шипы!
    const curNotoriety = window.NDData?.getCarNotoriety?.(S, S.cur) || 0;
    if (wantedStars === 0 && curNotoriety >= 60 && SPEC_OP?.type !== 'purge' && curKmhNow > 70) {
      const spotRange = 240 + curNotoriety * 2.6;
      const spotted = RT.COPS.some(cp => cp.patrol && Math.hypot(cp.x - c.x, cp.y - c.y) < spotRange && hasLineOfSight(cp.x, cp.y, c.x, c.y));
      if (spotted) {
        addWanted(1, `КОПЫ УЗНАЛИ ТАЧКУ ПО ОРИЕНТИРОВКЕ (${curNotoriety}%)!`);
      }
    }

    // Полицейские блокпосты с шипами на 2+ звёздах (при высоком слухе — чаще!)
    if (wantedStars >= 2 && SPEC_OP?.type !== 'purge') {
      spikeSpawnCD -= dt * (curNotoriety >= 60 ? 1.35 : 1.0);
      if (spikeSpawnCD <= 0) {
        spikeSpawnCD = Math.max(10, 22 - wantedStars * 2 - (curNotoriety >= 60 ? 3 : 0));
        spawnPoliceSpikeRoadblock(c);
      }
    }
    for (let i = SPIKES.length - 1; i >= 0; i--) {
      const spk = SPIKES[i];
      spk.life -= dt;
      if (!spk.triggered && c.z < 0.4 && Math.hypot(c.x - spk.x, c.y - spk.y) < 42) {
        spk.triggered = true;
        c.flatT = 7.5;
        c.vx *= 0.58; c.vy *= 0.58;
        ND.wearTires(S.cur, 20);
        window.NDAudio?.blowout?.();
        ND.say('НАЛЕТЕЛ НА ШИПЫ! ШИНЫ ПРОБИТЫ НА 7.5С!', 2.2);
      }
      if (spk.life <= 0) SPIKES.splice(i, 1);
    }

    // Сброс ручного GPS при прибытии
    if (gpsManual && Math.hypot(c.x - gpsManual.x, c.y - gpsManual.y) < 100) gpsManual = null;

    // Шаг активной спецоперации
    stepSpecialOp(c, sp, dt);

    // Обновление патрулей полиции
    if (RT.COPS.length) {
      let minCopDist = Infinity;
      const closeCopCount = RT.COPS.filter(cp => !cp.patrol && Math.hypot(c.x - cp.x, c.y - cp.y) < 68).length;
      for (const cop of RT.COPS) {
        const busted = stepCopAI(cop, c, dt, sp, rm, closeCopCount);
        if (busted) break;
        if (!cop.patrol) minCopDist = Math.min(minCopDist, Math.hypot(c.x - cop.x, c.y - cop.y));
      }
      RT.COP = RT.COPS[0] || null;
      if (wantedStars > 0 && RT.J?.k !== 'chase' && RT.J?.k !== 'black_cargo' && minCopDist > 450) {
        wantedDecay -= dt;
        if (wantedDecay <= 0) {
          wantedStars = 0;
          RT.COPS.forEach(cp => { cp.patrol = true; cp.caught = 0; });
          const newNoto = window.NDData?.addCarNotoriety?.(S, S.cur, 12) || 0;
          ND.save?.();
          ND.say(`ТЫ СКРЫЛСЯ ОТ ПОЛИЦИИ! (СЛУХ ${newNoto}%)`, 2.0);
        }
      }
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].l -= dt;
      if (tracers[i].l <= 0) tracers.splice(i, 1);
    }

    // Прогресс миссий в городе
    if (RT.J) {
      const J = RT.J; J.t -= dt;
      const curKmh = Math.round(sp * 0.9);
      if ((J.k === 'delivery' || J.k === 'black_cargo') && Math.hypot(c.x - J.tx, c.y - J.ty) < 68) {
        endJob(true, Math.round(J.pay * J.int / 100));
      } else if (J.k === 'checkpoints') {
        if (Math.hypot(c.x - J.tx, c.y - J.ty) < 68) {
          J.cpLeft--;
          window.NDAudio?.beep(860, 0.08);
          if (J.cpLeft <= 0) endJob(true, J.pay);
          else {
            const nxt = pickNextRoadTarget(c, 500, 1250);
            J.tx = nxt.tx; J.ty = nxt.ty;
            ND.say(`ТОЧКА ВЗЯТА! ОСТАЛОСЬ ${J.cpLeft}`, 1.1);
          }
        }
        if (J.t <= 0) endJob(false, 0);
      } else if (J.k === 'speedtrap') {
        J.peakSpeed = Math.max(J.peakSpeed || 0, curKmh);
        if (curKmh >= (J.targetSpeed || 160)) endJob(true, J.pay);
        else if (J.t <= 0) endJob(false, 0);
      } else if (J.k === 'chase' && J.t <= 0) endJob(true, J.pay);
      else if (J.t <= 0 && J.k !== 'chase') endJob(false, 0);
    }

    const zt = RT.zb * (sp > 165 ? 0.84 : 1);
    RT.zoom += (zt - RT.zoom) * Math.min(1, dt * 3);
    RT.cam.x += (c.x + c.vx * 0.24 - ND.cv.clientWidth / (2 * RT.zoom) - RT.cam.x) * Math.min(1, dt * 7);
    RT.cam.y += (c.y + c.vy * 0.24 - ND.cv.clientHeight / (2 * RT.zoom) - RT.cam.y) * Math.min(1, dt * 7);

    const actBtn = ND.$('#bSpot');
    if (actBtn) {
      if (RT.nearSpot) { actBtn.textContent = RT.nearSpot.label; actBtn.classList.remove('hidden'); }
      else actBtn.classList.add('hidden');
    }
  }

  function triggerNearSpot() {
    const ND = window.ND; if (!ND) return;
    const RT = ND.RT, S = ND.S;
    if (!RT.nearSpot) return;
    if (RT.nearSpot.id === 'roam_duel') {
      startSpecialOp('sprint', { nick: RT.nearSpot.nick });
      return;
    }
    if (RT.nearSpot.id === 'underground') {
      bankHotCombo('ПОДПОЛЬНАЯ МАСТЕРСКАЯ');
      if (wantedStars > 0) {
        const minCopD = RT.COPS.reduce((a, cp) => cp.patrol ? a : Math.min(a, Math.hypot(RT.C.x - cp.x, RT.C.y - cp.y)), 9999);
        if (minCopD < 155) {
          ND.say('КОПЫ ПРЯМО НА ХВОСТЕ — ОТОРВИСЬ, ЧТОБЫ ЗАЕХАТЬ В ПОДПОЛЬЕ!', 1.8);
          return;
        }
        const fee = wantedStars * 1500;
        if (S.cash >= fee) {
          S.cash -= fee;
          const q = ND.st(S.cur);
          q.c = ((q.c || 0) + 1) % Math.max(1, (window.NDData?.COL?.length || 10));
          q.tire = 100;
          window.NDData?.resetCarNotoriety?.(S, S.cur);
          if (RT.C) RT.C.flatT = 0;
          wantedStars = 0; SPIKES.length = 0;
          RT.COPS.forEach(cp => { cp.patrol = true; cp.caught = 0; });
          ND.save();
          window.NDAudio?.beep?.(920, 0.2, 'triangle', 0.09);
          ND.say(`ПЕРЕКРАСКА В ПОДПОЛЬЕ (-${ND.fmt$(fee)})! ОРИЕНТИРОВКА СБРОШЕНА!`, 2.4);
        } else {
          ND.say(`НУЖНО ${ND.fmt$(fee)} НА ПЕРЕКРАСКУ`, 1.4);
        }
        return;
      }
      if (window.NDHub?.openUnderground) {
        window.NDHub.openUnderground('scrap');
      } else {
        exit();
        ND.enterGarage?.();
      }
      return;
    }
    if (RT.nearSpot.id === 'garage') {
      bankHotCombo('ДОМ И ГАРАЖ');
      if (ND.S?.exp?.home) { ND.S.exp.home.atHome = true; ND.S.exp.home.atWorkshop = false; }
      exit();
      ND.enterGarage?.();
    } else if (RT.nearSpot.id === 'city_workshop') {
      bankHotCombo('ГОРОДСКАЯ МАСТЕРСКАЯ');
      if (RT.C) RT.C.flatT = 0;
      if (ND.S?.exp?.home) { ND.S.exp.home.atHome = false; ND.S.exp.home.atWorkshop = true; ND.S.exp.home.mapDk = 1; }
      exit();
      ND.enterGarage?.();
      setTimeout(() => {
        if (ND.RT) ND.RT.sheet = 'workshop';
        document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
        ND.ui?.();
      }, 70);
    } else if (RT.nearSpot.id === 'gas') {
      bankHotCombo('ПИТ-СТОП');
      if (RT.C) RT.C.flatT = 0;
      const c = RT.C, q = ND.st(S.cur);
      if (c) c.n2 = 1;
      const fuelNeed = q.fuel != null ? Math.max(0, 100 - q.fuel) : 0;
      const fuelCost = Math.round(fuelNeed * 3.5);
      const tFee = q.tire < 98 ? Math.round(ND.tireCost(S.cur) * 0.8) : 0;
      const total = fuelCost + tFee;
      if (total > 0 && S.cash >= total) {
        S.cash -= total;
        if (q.fuel != null) q.fuel = 100;
        q.tire = 100;
        ND.save();
        window.NDAudio?.beep(860, 0.12);
        ND.say(`АЗС: БАК 100% + ШИНЫ 100% + N2O (-${ND.fmt$(total)})`, 2.0);
      } else {
        if (q.fuel != null && S.cash >= fuelCost) { S.cash -= fuelCost; q.fuel = 100; ND.save(); }
        window.NDAudio?.beep(760, 0.1);
        ND.say('АЗС: ТОПЛИВО И N2O ЗАПРАВЛЕНЫ!', 1.6);
      }
    }
  }

  // ===== 7. ОТРИСОВКА ЖИВОГО ГОРОДА, ДЕКОРА И МИНИКАРТЫ =====
    // Кроны деревьев сверху: неровный силуэт, три слоя света, листва, тень от ствола
  function drawTreeTop(m, tx, ty, rad, tr, snow, lowQ) {
    const seed = Math.abs(Math.sin(tr.x * 12.9898 + tr.y * 78.233) * 43758.5453) % 1;
    const rnd = k => Math.abs(Math.sin(seed * 1000 + k * 91.7) * 10000) % 1;
    // тень на земле
    m.fillStyle = 'rgba(0,0,0,.36)';
    m.beginPath();
    for (let k = 0; k <= 12; k++) {
      const a = k / 12 * Math.PI * 2, rr = rad * (0.92 + rnd(k) * 0.16);
      const px = tx + 5 * (rad / 20) + Math.cos(a) * rr, py = ty + 6 * (rad / 20) + Math.sin(a) * rr * 0.92;
      k ? m.lineTo(px, py) : m.moveTo(px, py);
    }
    m.closePath(); m.fill();
    if (tr.kind === 'palm') {
      m.lineCap = 'round';
      const n = 8;
      for (let k = 0; k < n; k++) {
        const a = k * Math.PI * 2 / n + seed * 2, len = rad * (1.05 + rnd(k) * 0.2);
        const cx = tx + Math.cos(a + 0.35) * len * 0.62, cy = ty + Math.sin(a + 0.35) * len * 0.62;
        const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len;
        m.strokeStyle = k % 2 ? '#2d6e44' : '#357f50'; m.lineWidth = Math.max(2.2, rad * 0.30);
        m.beginPath(); m.moveTo(tx, ty); m.quadraticCurveTo(cx, cy, ex, ey); m.stroke();
        m.strokeStyle = 'rgba(180,230,190,.35)'; m.lineWidth = Math.max(0.8, rad * 0.06);
        m.beginPath(); m.moveTo(tx, ty); m.quadraticCurveTo(cx, cy, ex, ey); m.stroke();
      }
      m.fillStyle = '#5a3f26'; m.beginPath(); m.moveTo(tx - rad * 0.16, ty); m.lineTo(tx, ty - rad * 0.2); m.lineTo(tx + rad * 0.16, ty); m.lineTo(tx, ty + rad * 0.2); m.closePath(); m.fill();
      return;
    }
    const dark = snow ? '#2e4a52' : (tr.dark ? '#112c1e' : '#1a4229');
    const mid = snow ? '#47686f' : (tr.dark ? '#163826' : '#235a39');
    const lit = snow ? 'rgba(232,244,255,.82)' : (tr.dark ? '#25573a' : '#3a8156');
    const lobe = (cx, cy, r, col, lobes) => {
      m.fillStyle = col; m.beginPath();
      const n = lobes || 9;
      for (let k = 0; k <= n * 2; k++) {
        const a = k / (n * 2) * Math.PI * 2, rr = r * (k % 2 ? 0.82 : 1.0) * (0.92 + rnd(k + 3) * 0.14);
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
        k ? m.lineTo(px, py) : m.moveTo(px, py);
      }
      m.closePath(); m.fill();
    };
    lobe(tx, ty, rad, dark, 10);
    lobe(tx - rad * 0.10, ty - rad * 0.10, rad * 0.78, mid, 9);
    lobe(tx - rad * 0.24, ty - rad * 0.26, rad * 0.46, lit, 7);
    if (!lowQ) {
      m.fillStyle = 'rgba(0,0,0,.18)';
      for (let k = 0; k < 6; k++) { const a = rnd(k + 20) * 6.28, d = rad * (0.3 + rnd(k + 30) * 0.5); m.beginPath(); m.arc(tx + Math.cos(a) * d, ty + Math.sin(a) * d, rad * 0.07, 0, 7); m.fill(); }
    }
  }

  function draw25DBuilding(m, b, P2, z, w, h, snow, lowQ) {
    const [x, y] = P2(b.x, b.y);
    const bw = b.w * z, bh = b.h * z;
    if (x > w + 90 || x + bw < -90 || y > h + 90 || y + bh < -90) return;

    const rrect = window.NDR.rrect;
    const cx = x + bw * 0.5, cy = y + bh * 0.5;
    const dx = lowQ ? -6 : Math.max(-58, Math.min(58, (cx - w * 0.5) * b.hk));
    const dy = lowQ ? -9 : Math.max(-58, Math.min(58, (cy - h * 0.5) * b.hk));
    const rx = x + dx, ry = y + dy;

    m.fillStyle = 'rgba(4,6,12,0.44)'; m.fillRect(x + 5, y + 7, bw + 5, bh + 5);
    const pal = {
      brick: { w1: '#7a4035', w2: '#572b23', roof: '#342c30', trim: '#8f5946' },
      china: { w1: '#6e3630', w2: '#4d2420', roof: '#21354a', trim: '#c9a64c' },
      slate: { w1: '#384154', w2: '#272f3d', roof: '#232936', trim: '#525e75' },
      glass: { w1: '#2e4a6b', w2: '#1f334d', roof: '#1e2c42', trim: '#6393c4' },
      wood:  { w1: '#6b4c38', w2: '#4c3527', roof: '#3b2c25', trim: '#8f694e' },
      port:  { w1: '#2b557a', w2: '#1d3c57', roof: '#213d57', trim: '#d99a38' },
      villa: { w1: '#b8b2a6', w2: '#8a8378', roof: '#7a3c36', trim: '#d9d3c7' },
      shop:  { w1: b.col || '#7a333d', w2: '#242938', roof: '#202636', trim: '#e8ba4a' }
    }[b.style] || { w1: '#4a3c3a', w2: '#332826', roof: '#2a272d', trim: '#66544e' };

    const drawFacade = (p1, p2, p3, p4, col) => {
      m.fillStyle = col;
      m.beginPath(); m.moveTo(p1[0], p1[1]); m.lineTo(p2[0], p2[1]); m.lineTo(p3[0], p3[1]); m.lineTo(p4[0], p4[1]); m.closePath(); m.fill();
      if (lowQ) return;
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const cols = Math.max(2, Math.min(5, Math.floor(len / 24))), rows = b.style === 'shop' ? 1 : (b.hk > 0.21 ? 4 : 2);
      for (let r = 0; r < rows; r++) {
        const vr = (r + 0.52) / rows;
        for (let cl = 0; cl < cols; cl++) {
          const vc = (cl + 0.5) / cols;
          const wx = (p1[0] + (p2[0] - p1[0]) * vc) * (1 - vr) + (p4[0] + (p3[0] - p4[0]) * vc) * vr;
          const wy = (p1[1] + (p2[1] - p1[1]) * vc) * (1 - vr) + (p4[1] + (p3[1] - p4[1]) * vc) * vr;
          const lit = b.style === 'shop' || hHash(b.seed * 17 + r * 11 + cl * 5) > 0.40;
          m.fillStyle = lit ? (b.style === 'glass' ? '#9fd2ff' : '#ffe3a8') : '#141824';
          m.fillRect(wx - 3.2, wy - 2.4, 6.4, 5);
        }
      }
    };

    const bTL = [x, y], bTR = [x + bw, y], bBR = [x + bw, y + bh], bBL = [x, y + bh];
    const tTL = [rx, ry], tTR = [rx + bw, ry], tBR = [rx + bw, ry + bh], tBL = [rx, ry + bh];
    if (dy < 0) drawFacade(bBL, bBR, tBR, tBL, pal.w1);
    if (dy > 0) drawFacade(bTL, bTR, tTR, tTL, pal.w2);
    if (dx < 0) drawFacade(bTR, bBR, tBR, tTR, pal.w2);
    if (dx > 0) drawFacade(bTL, bBL, tBL, tTL, pal.w1);

    m.fillStyle = snow ? '#4c5c70' : pal.roof; m.fillRect(rx, ry, bw, bh);
    if (snow) {
      m.fillStyle = 'rgba(232,244,255,.32)';
      m.fillRect(rx + 4, ry + 4, bw - 8, bh - 8);
    }
    if (b.style === 'shop') {
      // Полосатый козырёк магазинчика
      const stW = Math.max(5, 8 * z);
      for (let sx = rx; sx < rx + bw; sx += stW) {
        m.fillStyle = (Math.floor((sx - rx) / stW) & 1) ? '#eef2fa' : (b.col || '#b83242');
        m.fillRect(sx, ry + bh - 6 * z, Math.min(stW, rx + bw - sx), 6 * z);
      }
    }
    m.strokeStyle = pal.trim; m.lineWidth = 1.6; m.strokeRect(rx + 1, ry + 1, bw - 2, bh - 2);
    if (!lowQ && bw > 30 && bh > 28) {
      // Крыша: градиент освещения, парапет с бликом, оборудование с тенями
      const rgd = m.createLinearGradient(rx, ry, rx + bw, ry + bh);
      rgd.addColorStop(0, 'rgba(255,255,255,0.07)'); rgd.addColorStop(1, 'rgba(0,0,0,0.26)');
      m.fillStyle = rgd; m.fillRect(rx, ry, bw, bh);
      m.fillStyle = 'rgba(0,0,0,0.30)'; m.fillRect(rx + 3, ry + 3, bw - 6, bh - 6);
      m.fillStyle = snow ? 'rgba(76,92,112,1)' : pal.roof; m.fillRect(rx + 5, ry + 5, bw - 10, bh - 10);
      m.fillStyle = 'rgba(255,255,255,0.14)'; m.fillRect(rx + 1, ry + 1, bw - 2, 2); m.fillRect(rx + 1, ry + 1, 2, bh - 2);
      m.fillStyle = 'rgba(0,0,0,0.35)'; m.fillRect(rx + 1, ry + bh - 3, bw - 2, 2); m.fillRect(rx + bw - 3, ry + 1, 2, bh - 2);
      const hs = b.seed || 1, rr = k => hHash(hs * 31 + k * 7);
      const unit = (ux, uy, uw, uh, kind) => {
        m.fillStyle = 'rgba(0,0,0,0.38)'; m.fillRect(ux + 2, uy + 2.5, uw, uh);
        m.fillStyle = kind === 'tank' ? '#6d7787' : '#8b95a8'; m.fillRect(ux, uy, uw, uh);
        m.fillStyle = 'rgba(255,255,255,0.22)'; m.fillRect(ux, uy, uw, 1.4);
        m.fillStyle = 'rgba(0,0,0,0.25)'; m.fillRect(ux, uy + uh - 1.4, uw, 1.4);
        if (kind === 'fan') {
          m.strokeStyle = 'rgba(20,24,34,0.7)'; m.lineWidth = 0.8;
          m.beginPath(); m.moveTo(ux + 2, uy + uh * 0.5); m.lineTo(ux + uw - 2, uy + uh * 0.5); m.moveTo(ux + uw * 0.5, uy + 2); m.lineTo(ux + uw * 0.5, uy + uh - 2);
          m.moveTo(ux + 3, uy + 3); m.lineTo(ux + uw - 3, uy + uh - 3); m.moveTo(ux + uw - 3, uy + 3); m.lineTo(ux + 3, uy + uh - 3); m.stroke();
        }
      };
      const iw = bw - 20, ih = bh - 20;
      if (iw > 14 && ih > 12) {
        unit(rx + 10, ry + 10, Math.min(18, iw * 0.34), Math.min(12, ih * 0.28), 'fan');
        if (bw > 64) unit(rx + bw - 28, ry + bh - 24, 16, 12, 'box');
        if (bw > 90 && bh > 70) unit(rx + bw * (0.35 + rr(2) * 0.2), ry + bh * 0.45, 14, 14, 'fan');
        if (b.hk > 0.2 && bw > 50) { m.fillStyle = 'rgba(160,200,235,0.22)'; m.fillRect(rx + bw * 0.4, ry + 10, Math.min(22, bw * 0.3), Math.min(14, bh * 0.2)); }
        // трубы
        m.strokeStyle = 'rgba(150,160,178,0.5)'; m.lineWidth = 1.2;
        m.beginPath(); m.moveTo(rx + 12 + Math.min(18, iw * 0.34), ry + 16); m.lineTo(rx + bw * 0.55, ry + 16); m.lineTo(rx + bw * 0.55, ry + bh * 0.4); m.stroke();
      }
    }

    if (b.sign) {
      const gx = rx + bw * 0.5, gy = ry + bh * 0.5;
      m.fillStyle = '#12151e';
      const sw = Math.min(bw - 6, b.sign.length * 6.8 + 12);
      rrect(m, gx - sw * 0.5, gy - 9, sw, 18, 4); m.fill();
      m.strokeStyle = b.sc || pal.trim; m.lineWidth = 1.4; m.stroke();
      m.fillStyle = '#fff'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'center'; m.textBaseline = 'middle';
      m.fillText(b.sign, gx, gy + 0.5);
    }
  }

  function drawSnowman(m, x, y, sc, z) {
    m.save(); m.translate(x, y); m.scale(sc * z, sc * z);
    m.fillStyle = 'rgba(0,0,0,.35)'; m.beginPath(); m.ellipse(4, 5, 13, 10, 0, 0, Math.PI * 2); m.fill();
    m.fillStyle = '#dde9f8'; m.beginPath(); m.arc(0, 0, 11.5, 0, Math.PI * 2); m.fill();
    m.fillStyle = '#eef5ff'; m.beginPath(); m.arc(-1.5, -5, 7.8, 0, Math.PI * 2); m.fill();
    m.strokeStyle = '#c93446'; m.lineWidth = 2.6; m.beginPath(); m.arc(-1.5, -5, 7, 0.2, 2.5); m.stroke();
    m.fillStyle = '#ff7b29'; m.beginPath(); m.moveTo(-1, -6); m.lineTo(8, -9); m.lineTo(1, -2.5); m.closePath(); m.fill();
    m.fillStyle = '#181c26'; m.beginPath(); m.arc(-4, -7.5, 1.3, 0, Math.PI * 2); m.arc(-0.5, -9, 1.3, 0, Math.PI * 2); m.fill();
    m.restore();
  }

  function drawMinimap(m, w, c, gpsPts, peers) {
    const ND = window.ND, RT = ND.RT, rrect = window.NDR.rrect;
    const rSize = 98, rX = w - rSize - 10, rY = 52;
    m.save();
    m.fillStyle = 'rgba(8, 12, 19, 0.90)';
    rrect(m, rX, rY, rSize, rSize, 10); m.fill();
    m.strokeStyle = wantedStars > 0 ? ((Math.floor(RT.T * 8) & 1) ? '#e05252' : '#4da6ff') : '#3c4763';
    m.lineWidth = 1.6; m.stroke();

    m.beginPath(); rrect(m, rX + 2, rY + 2, rSize - 4, rSize - 4, 8); m.clip();
    const rScale = 0.036, rCx = rX + rSize * 0.5, rCy = rY + rSize * 0.5;
    const toR = (wx, wy) => [rCx + (wx - c.x) * rScale, rCy + (wy - c.y) * rScale];

    // Рисуем настоящие кривые дороги на миникарте
    m.strokeStyle = '#2d374d'; m.lineCap = 'round'; m.lineJoin = 'round';
    for (const e of EDGES) {
      m.lineWidth = Math.max(2.2, e.hw * 2 * rScale);
      m.beginPath();
      e.pts.forEach((p, idx) => { const [rx, ry] = toR(p.x, p.y); idx ? m.lineTo(rx, ry) : m.moveTo(rx, ry); });
      m.stroke();
    }

    // Спец-точки (Гараж и АЗС)
    for (const sp of SPECIAL_SPOTS) {
      const [rx, ry] = toR(sp.x, sp.y);
      m.fillStyle = sp.col; m.beginPath(); m.arc(rx, ry, 2.8, 0, Math.PI * 2); m.fill();
    }

    // GPS-линия
    if (gpsPts.length > 1) {
      m.strokeStyle = '#38e89b'; m.lineWidth = 2.4;
      m.beginPath();
      gpsPts.forEach((pt, idx) => { const [rx, ry] = toR(pt.x, pt.y); idx ? m.lineTo(rx, ry) : m.moveTo(rx, ry); });
      m.stroke();
    }

    // Блуждающие гонщики, шипы и цель на миникарте
    for (const rr of ROAM_RACERS) {
      const [rx, ry] = toR(rr.x, rr.y);
      m.fillStyle = '#f59e0b'; m.beginPath(); m.arc(rx, ry, 2.6, 0, Math.PI * 2); m.fill();
    }
    for (const spk of SPIKES) {
      const [rx, ry] = toR(spk.x, spk.y);
      m.fillStyle = '#ff3b4a'; m.fillRect(rx - 3, ry - 3, 6, 6);
    }
    if (SPEC_OP?.type === 'purge') {
      for (const cr of SPEC_OP.crates) {
        if (cr.taken) continue;
        const [rx, ry] = toR(cr.x, cr.y);
        m.fillStyle = '#f59e0b'; m.fillRect(Math.max(rX + 5, Math.min(rX + rSize - 5, rx)) - 2.5, Math.max(rY + 5, Math.min(rY + rSize - 5, ry)) - 2.5, 5, 5);
      }
    }
    const mmGps = getActiveGpsTarget(c);
    if (mmGps) {
      const [rx, ry] = toR(mmGps.x, mmGps.y);
      m.fillStyle = mmGps.col || '#38e89b';
      m.beginPath(); m.arc(Math.max(rX + 6, Math.min(rX + rSize - 6, rx)), Math.max(rY + 6, Math.min(rY + rSize - 6, ry)), 4, 0, Math.PI * 2); m.fill();
    }

    // Друзья
    for (const pr of peers) {
      const [rx, ry] = toR(pr.x, pr.y);
      m.fillStyle = '#52a5e0'; m.beginPath();
      m.arc(Math.max(rX + 5, Math.min(rX + rSize - 5, rx)), Math.max(rY + 5, Math.min(rY + rSize - 5, ry)), 3, 0, Math.PI * 2); m.fill();
    }

    // Патрули полиции
    for (const cop of RT.COPS) {
      const [rx, ry] = toR(cop.x, cop.y);
      m.fillStyle = cop.patrol ? '#6c8ab8' : ((Math.floor(RT.T * 10) & 1) ? '#ff3b4a' : '#4da6ff');
      m.beginPath(); m.arc(Math.max(rX + 5, Math.min(rX + rSize - 5, rx)), Math.max(rY + 5, Math.min(rY + rSize - 5, ry)), cop.patrol ? 2.4 : 3.2, 0, Math.PI * 2); m.fill();
    }

    // Игрок
    m.save(); m.translate(rCx, rCy); m.rotate(c.a);
    m.fillStyle = '#fff';
    m.beginPath(); m.moveTo(5.5, 0); m.lineTo(-4, -3.6); m.lineTo(-2.5, 0); m.lineTo(-4, 3.6); m.closePath(); m.fill();
    m.restore();
    m.restore();
  }

  // Кэш-спрайты света фонарей и виньетки (вместо createRadialGradient каждый кадр!)
  let _lampWarmCv = null, _lampSnowCv = null, _vigCv = null, _vigKey = '';
  function getLampGlowSprite(isSnow) {
    if (isSnow && _lampSnowCv) return _lampSnowCv;
    if (!isSnow && _lampWarmCv) return _lampWarmCv;
    const cn = document.createElement('canvas'); cn.width = cn.height = 128;
    const x = cn.getContext('2d');
    const lg = x.createRadialGradient(64, 64, 2, 64, 64, 60);
    lg.addColorStop(0, isSnow ? 'rgba(205,232,255,.22)' : 'rgba(255,215,130,.20)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(64, 64, 2.2, 0, Math.PI * 2); x.fill();
    if (isSnow) _lampSnowCv = cn; else _lampWarmCv = cn;
    return cn;
  }
  function getCityVignette(w, h) {
    const key = `${w}|${h}`;
    if (_vigCv && _vigKey === key) return _vigCv;
    const cn = _vigCv || document.createElement('canvas');
    cn.width = Math.max(2, Math.round(w * 0.5));
    cn.height = Math.max(2, Math.round(h * 0.5));
    const vx = cn.getContext('2d'), cw = cn.width, ch = cn.height;
    const vig = vx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.36, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(5,8,14,0.34)');
    vx.fillStyle = vig; vx.fillRect(0, 0, cw, ch);
    _vigCv = cn; _vigKey = key;
    return cn;
  }

  function draw(m, w, h) {
    const ND = window.ND; if (!ND) return;
    const RT = ND.RT, S = ND.S, c = RT.C; if (!c) return;
    const { COL = [], CARS = [], DIST = [] } = window.NDData || {};
    const rrect = window.NDR.rrect;
    const lowQ = window.NDR.isLowQuality();
    const z = RT.zoom, cam = RT.cam, dk = RT.cityLoc || 0, D = DIST[dk] || DIST[0];
    const tod = ND.getTimeOfDay(dk, true), isDay = tod === 1, snow = isCitySnow(dk);
    const P2 = (x, y) => [(x - cam.x) * z, (y - cam.y) * z];
    const q = ND.st(S.cur);
    const rm = window.NDOnline?.state?.room;
    const peers = (rm && rm.kind === 'city') ? window.NDOnline.sampleRoomPeers() : [];
    const sig = getTrafficSignal();

    // 1. Земля/газон/снег города
    m.fillStyle = snow ? '#2b394c' : '#131d19';
    m.fillRect(0, 0, w, h);

    // 2. Плавные кривые дороги на сплайнах с отсечением невидимых сегментов (frustum culling)
    const padW = 240 / Math.max(0.25, z);
    const vMinX = cam.x - padW, vMaxX = cam.x + w / Math.max(0.25, z) + padW;
    const vMinY = cam.y - padW, vMaxY = cam.y + h / Math.max(0.25, z) + padW;
    const visEdges = [];
    for (const e of EDGES) {
      if (e._bbx0 === undefined) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const p of e.pts) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
        e._bbx0 = x0; e._bby0 = y0; e._bbx1 = x1; e._bby1 = y1;
      }
      if (e._bbx1 < vMinX || e._bbx0 > vMaxX || e._bby1 < vMinY || e._bby0 > vMaxY) continue;
      visEdges.push(e);
    }

    m.save();
    m.lineCap = 'round'; m.lineJoin = 'round';
    const traceEdge = e => {
      m.beginPath();
      for (let i = 0; i < e.pts.length; i++) {
        const [px, py] = P2(e.pts[i].x, e.pts[i].y);
        i ? m.lineTo(px, py) : m.moveTo(px, py);
      }
    };
    // Бордюр / тротуар вдоль видимых дорог
    m.strokeStyle = snow ? '#6f849c' : '#3a4252';
    for (const e of visEdges) {
      traceEdge(e);
      m.lineWidth = (e.hw * 2 + 34) * z;
      m.stroke();
    }
    // Полотно асфальта
    m.strokeStyle = snow ? '#2a3342' : '#1e2330';
    for (const e of visEdges) {
      traceEdge(e);
      m.lineWidth = e.hw * 2 * z;
      m.stroke();
    }
    // Площади перекрёстков (без колец-ловушек!)
    m.fillStyle = snow ? '#2a3342' : '#1e2330';
    for (const nd of NODES) {
      const [nx, ny] = P2(nd.x, nd.y);
      if (nx < -200 || nx > w + 200 || ny < -200 || ny > h + 200) continue;
      m.beginPath(); m.arc(nx, ny, 108 * z, 0, Math.PI * 2); m.fill();
    }
    // Пунктирная осевая разметка
    m.setLineDash([16 * z, 16 * z]);
    m.lineWidth = Math.max(1.4, 2.2 * z);
    for (const e of visEdges) {
      traceEdge(e);
      m.strokeStyle = e.type === 'hwy' ? 'rgba(232,186,74,0.62)' : 'rgba(220,228,244,0.34)';
      m.stroke();
    }
    m.setLineDash([]);
    m.restore();

    // 3. Трамплины (подлёты) и кочки на дорогах
    for (const jm of JUMPS) {
      const [jx, jy] = P2(jm.x, jm.y);
      if (jx < -80 || jx > w + 80 || jy < -80 || jy > h + 80) continue;
      m.save(); m.translate(jx, jy); m.rotate(jm.ang);
      const rw = jm.len * z, rh = jm.w * z;
      m.fillStyle = '#333b4d'; m.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
      m.fillStyle = '#e8ba4a';
      for (let k = -1; k <= 1; k++) {
        m.beginPath();
        m.moveTo(rw * 0.05, k * rh * 0.28 - 6 * z);
        m.lineTo(rw * 0.38, k * rh * 0.28);
        m.lineTo(rw * 0.05, k * rh * 0.28 + 6 * z);
        m.closePath(); m.fill();
      }
      m.strokeStyle = '#11151f'; m.lineWidth = 2; m.strokeRect(-rw * 0.5, -rh * 0.5, rw, rh);
      m.restore();
    }
    for (const bm of BUMPS) {
      const [bx, by] = P2(bm.x, bm.y);
      if (bx < -80 || bx > w + 80 || by < -80 || by > h + 80) continue;
      m.save(); m.translate(bx, by); m.rotate(bm.ang);
      const bw = bm.len * z, bh = bm.w * z;
      for (let k = -1; k <= 1; k++) {
        m.fillStyle = k === 0 ? '#e8ba4a' : '#121620';
        m.fillRect(k * (bw * 0.28) - 2.5 * z, -bh * 0.5, 5 * z, bh);
      }
      m.restore();
    }

    // 4. Реалистичные 2.5D здания Гаража и АЗС вместо кружков
    for (const sp of SPECIAL_SPOTS) {
      const [sx, sy] = P2(sp.x, sp.y);
      if (sx < -180 || sx > w + 180 || sy < -180 || sy > h + 180) continue;
      m.save();
      if (sp.id === 'garage') {
        const bw = 112 * z, bh = 74 * z;
        // Бетонная площадка въезда и разметка парковки
        m.fillStyle = '#181d27'; rrect(m, sx - bw * 0.62, sy - bh * 0.65, bw * 1.24, bh * 1.38, 6 * z); m.fill();
        m.strokeStyle = 'rgba(201,52,70,0.55)'; m.lineWidth = 1.5; m.strokeRect(sx - bw * 0.56, sy + bh * 0.08, bw * 1.12, bh * 0.54);
        // Тёплый свет из ворот гаража
        const glow = m.createLinearGradient(sx, sy + bh * 0.05, sx, sy + bh * 0.62);
        glow.addColorStop(0, 'rgba(235, 175, 70, 0.42)'); glow.addColorStop(1, 'rgba(235, 175, 70, 0)');
        m.fillStyle = glow; m.fillRect(sx - bw * 0.34, sy + bh * 0.06, bw * 0.68, bh * 0.52);
        // Тень и 2.5D корпус бокса
        m.fillStyle = 'rgba(0,0,0,0.5)'; m.fillRect(sx - bw * 0.5 + 5 * z, sy - bh * 0.62 + 6 * z, bw, bh * 0.72);
        m.fillStyle = '#252c3b'; m.fillRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.72);
        m.fillStyle = '#323c50'; m.fillRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.32);
        m.fillStyle = '#c93446'; m.fillRect(sx - bw * 0.5, sy - bh * 0.30, bw, 4 * z);
        m.strokeStyle = '#4e5b78'; m.lineWidth = 1.5; m.strokeRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.72);
        // Вывеска GARAGE
        m.fillStyle = '#0d1018'; rrect(m, sx - 36 * z, sy - bh * 0.48, 72 * z, 18 * z, 4); m.fill();
        m.strokeStyle = '#c93446'; m.lineWidth = 1.4; m.stroke();
        m.fillStyle = '#fff'; m.font = `700 ${Math.max(8, Math.round(9.5 * z))}px "JetBrains Mono",monospace`;
        m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText('GARAGE', sx, sy - bh * 0.48 + 9.5 * z);
      } else if (sp.id === 'city_workshop') {
        const bw = 122 * z, bh = 78 * z;
        m.fillStyle = '#181c26'; rrect(m, sx - bw * 0.64, sy - bh * 0.65, bw * 1.28, bh * 1.40, 6 * z); m.fill();
        m.strokeStyle = 'rgba(217, 154, 56, 0.72)'; m.lineWidth = 1.6; m.strokeRect(sx - bw * 0.58, sy + bh * 0.08, bw * 1.16, bh * 0.56);
        const glow = m.createLinearGradient(sx, sy + bh * 0.04, sx, sy + bh * 0.64);
        glow.addColorStop(0, 'rgba(217, 154, 56, 0.44)'); glow.addColorStop(1, 'rgba(217, 154, 56, 0)');
        m.fillStyle = glow; m.fillRect(sx - bw * 0.38, sy + bh * 0.06, bw * 0.76, bh * 0.54);
        m.fillStyle = 'rgba(0,0,0,0.5)'; m.fillRect(sx - bw * 0.5 + 5 * z, sy - bh * 0.62 + 6 * z, bw, bh * 0.74);
        m.fillStyle = '#242b3a'; m.fillRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.74);
        m.fillStyle = '#333d52'; m.fillRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.34);
        m.fillStyle = '#d99a38'; m.fillRect(sx - bw * 0.5, sy - bh * 0.28, bw, 4.5 * z);
        m.strokeStyle = '#5c6a85'; m.lineWidth = 1.5; m.strokeRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.74);
        m.fillStyle = '#0d1018'; rrect(m, sx - 44 * z, sy - bh * 0.48, 88 * z, 18 * z, 4); m.fill();
        m.strokeStyle = '#d99a38'; m.lineWidth = 1.5; m.stroke();
        m.fillStyle = '#f5d896'; m.font = `700 ${Math.max(8, Math.round(9.0 * z))}px "JetBrains Mono",monospace`;
        m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText('WORKSHOP', sx, sy - bh * 0.48 + 9.5 * z);
      } else if (sp.id === 'underground') {
        const bw = 122 * z, bh = 78 * z;
        // Асфальтовая площадка с жёлто-чёрной разметкой
        m.fillStyle = '#181c24'; rrect(m, sx - bw * 0.64, sy - bh * 0.65, bw * 1.28, bh * 1.40, 6 * z); m.fill();
        m.strokeStyle = 'rgba(225, 29, 72, 0.72)'; m.lineWidth = 1.6; m.strokeRect(sx - bw * 0.58, sy + bh * 0.08, bw * 1.16, bh * 0.56);
        // Оранжевый свет из открытого тюнинг-бокса
        const glow = m.createLinearGradient(sx, sy + bh * 0.04, sx, sy + bh * 0.64);
        glow.addColorStop(0, 'rgba(225, 29, 72, 0.48)'); glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        m.fillStyle = glow; m.fillRect(sx - bw * 0.38, sy + bh * 0.06, bw * 0.76, bh * 0.54);
        // 2.5D ангар мастерской
        m.fillStyle = 'rgba(0,0,0,0.52)'; m.fillRect(sx - bw * 0.5 + 5 * z, sy - bh * 0.62 + 6 * z, bw, bh * 0.74);
        m.fillStyle = '#242936'; m.fillRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.74);
        m.fillStyle = '#333b4d'; m.fillRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.34);
        m.fillStyle = '#f59e0b'; m.fillRect(sx - bw * 0.5, sy - bh * 0.28, bw, 4.5 * z);
        m.strokeStyle = '#64748b'; m.lineWidth = 1.5; m.strokeRect(sx - bw * 0.5, sy - bh * 0.62, bw, bh * 0.74);
        // Вывеска WORKSHOP
        m.fillStyle = '#0d1018'; rrect(m, sx - 44 * z, sy - bh * 0.48, 88 * z, 18 * z, 4); m.fill();
        m.strokeStyle = '#f59e0b'; m.lineWidth = 1.5; m.stroke();
        m.fillStyle = '#fde68a'; m.font = `700 ${Math.max(8, Math.round(9.2 * z))}px "JetBrains Mono",monospace`;
        m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText('ПОДПОЛЬЕ', sx, sy - bh * 0.48 + 9.5 * z);
      } else {
        const bw = 116 * z, bh = 72 * z;
        // Площадка АЗС с колонками
        m.fillStyle = '#171c26'; rrect(m, sx - bw * 0.62, sy - bh * 0.58, bw * 1.24, bh * 1.24, 6 * z); m.fill();
        m.strokeStyle = 'rgba(217,154,56,0.45)'; m.lineWidth = 1.4; m.strokeRect(sx - bw * 0.54, sy - bh * 0.48, bw * 1.08, bh * 1.04);
        // Островки колонок
        m.fillStyle = '#cfd6e4';
        m.fillRect(sx - 28 * z, sy + 12 * z, 14 * z, 7 * z);
        m.fillRect(sx + 14 * z, sy + 12 * z, 14 * z, 7 * z);
        // 2.5D навес АЗС
        m.fillStyle = 'rgba(0,0,0,0.48)'; m.fillRect(sx - bw * 0.5 + 5 * z, sy - bh * 0.52 + 6 * z, bw, bh * 0.58);
        m.fillStyle = '#232a38'; m.fillRect(sx - bw * 0.5, sy - bh * 0.52, bw, bh * 0.58);
        m.fillStyle = '#d99a38'; m.fillRect(sx - bw * 0.5, sy - bh * 0.52, bw, 5 * z);
        m.fillStyle = '#c93446'; m.fillRect(sx - bw * 0.5, sy - bh * 0.52 + 5 * z, bw, 3 * z);
        m.strokeStyle = '#4c5770'; m.lineWidth = 1.4; m.strokeRect(sx - bw * 0.5, sy - bh * 0.52, bw, bh * 0.58);
        // Вывеска GAS / PIT
        m.fillStyle = '#0d1018'; rrect(m, sx - 38 * z, sy - bh * 0.30, 76 * z, 18 * z, 4); m.fill();
        m.strokeStyle = '#d99a38'; m.lineWidth = 1.4; m.stroke();
        m.fillStyle = '#fff'; m.font = `700 ${Math.max(8, Math.round(9.2 * z))}px "JetBrains Mono",monospace`;
        m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText('GAS / PIT', sx, sy - bh * 0.30 + 9.5 * z);
      }
      m.restore();
    }

    // 5. Светофоры (декоративные + для NPC, штрафов игроку нет!)
    for (const nd of NODES) {
      if (!nd.light) continue;
      const [nx, ny] = P2(nd.x, nd.y);
      if (nx < -90 || nx > w + 90 || ny < -90 || ny > h + 90) continue;
      const col = sig.ns === 'green' ? '#38e880' : (sig.ns === 'yellow' ? '#f0c44d' : '#ff3d4d');
      const lx = nx + 98 * z, ly = ny + 98 * z;
      m.fillStyle = '#181d29'; m.fillRect(lx - 4 * z, ly - 4 * z, 8 * z, 8 * z);
      m.fillStyle = col; m.beginPath(); m.arc(lx, ly, 3 * z, 0, Math.PI * 2); m.fill();
    }

    // 6. Сугробы у обочин, кусты, снеговики и фонари
    for (const sd of SNOWDRIFTS) {
      const [sx, sy] = P2(sd.x, sd.y);
      if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;
      m.save(); m.translate(sx, sy); m.rotate(sd.ang);
      m.fillStyle = snow ? 'rgba(218,234,252,.78)' : 'rgba(26,64,42,.55)';
      m.beginPath(); m.ellipse(0, 0, sd.rx * z, sd.ry * z, 0, 0, Math.PI * 2); m.fill();
      if (snow) {
        m.fillStyle = 'rgba(244,250,255,.85)';
        m.beginPath(); m.ellipse(-sd.rx * 0.14 * z, -sd.ry * 0.2 * z, sd.rx * 0.55 * z, sd.ry * 0.45 * z, 0, 0, Math.PI * 2); m.fill();
      }
      m.restore();
    }

    for (const bs of BUSHES) {
      const [bx, by] = P2(bs.x, bs.y);
      if (bx < -40 || bx > w + 40 || by < -40 || by > h + 40) continue;
      m.fillStyle = snow ? '#3d5a64' : '#205236';
      m.beginPath(); m.arc(bx, by, bs.r * z, 0, Math.PI * 2); m.fill();
      m.fillStyle = snow ? 'rgba(232,244,255,.72)' : '#2f704a';
      m.beginPath(); m.arc(bx - 2 * z, by - 2 * z, bs.r * 0.56 * z, 0, Math.PI * 2); m.fill();
    }

    for (const sm of SNOWMEN) {
      const [sx, sy] = P2(sm.x, sm.y);
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
      // Реалистичные бетонные блоки и уличные ящики вместо пластилиновых снеговиков
      m.save(); m.translate(sx, sy);
      m.fillStyle = 'rgba(0,0,0,0.42)'; m.fillRect(-10 * z + 2, -5 * z + 3, 20 * z, 10 * z);
      m.fillStyle = '#394152'; m.fillRect(-10 * z, -5 * z, 20 * z, 10 * z);
      m.fillStyle = '#d99a38'; m.fillRect(-10 * z, -5 * z, 5 * z, 3 * z); m.fillRect(5 * z, -5 * z, 5 * z, 3 * z);
      m.strokeStyle = '#1b202b'; m.lineWidth = 1; m.strokeRect(-10 * z, -5 * z, 20 * z, 10 * z);
      m.restore();
    }

    if (!isDay && !lowQ) {
      const lSp = getLampGlowSprite(snow);
      const lRad = 58 * z, lDiam = lRad * 2;
      for (const lp of LAMPS) {
        const [lx, ly] = P2(lp.x, lp.y);
        if (lx < -70 || lx > w + 70 || ly < -70 || ly > h + 70) continue;
        m.drawImage(lSp, lx - lRad, ly - lRad, lDiam, lDiam);
      }
    }

    // 6B. Камеры-радары скорости и Полицейские ленты шипов на асфальте
    for (const sc of SPEED_CAMS) {
      const [sx, sy] = P2(sc.x, sc.y);
      if (sx < -100 || sx > w + 100 || sy < -100 || sy > h + 100) continue;
      m.save(); m.translate(sx, sy); m.rotate(sc.ang);
      m.strokeStyle = sc.flash > 0 ? '#ffffff' : 'rgba(56, 189, 248, 0.65)';
      m.lineWidth = 2.5 * z;
      m.setLineDash([7 * z, 5 * z]);
      m.beginPath(); m.moveTo(0, -sc.w * 0.5 * z); m.lineTo(0, sc.w * 0.5 * z); m.stroke();
      m.setLineDash([]);
      m.fillStyle = '#0f172a'; m.fillRect(-7 * z, -sc.w * 0.5 * z - 12 * z, 14 * z, 10 * z);
      m.fillStyle = sc.flash > 0 ? '#fff' : '#38bdf8'; m.beginPath(); m.arc(0, -sc.w * 0.5 * z - 7 * z, 3.5 * z, 0, Math.PI * 2); m.fill();
      m.restore();
    }

    for (const spk of SPIKES) {
      const [sx, sy] = P2(spk.x, spk.y);
      if (sx < -100 || sx > w + 100 || sy < -100 || sy > h + 100) continue;
      m.save(); m.translate(sx, sy); m.rotate(spk.ang);
      const sw = spk.w * z;
      m.fillStyle = 'rgba(220, 38, 38, 0.35)'; m.fillRect(-10 * z, -sw * 0.5, 20 * z, sw);
      m.fillStyle = '#e2e8f0';
      for (let yy = -sw * 0.44; yy <= sw * 0.44; yy += 11 * z) {
        m.beginPath(); m.moveTo(-6 * z, yy); m.lineTo(0, yy - 4 * z); m.lineTo(6 * z, yy); m.lineTo(0, yy + 4 * z); m.closePath(); m.fill();
      }
      m.restore();
    }

    // 7. GPS-маршрут по дорогам (для всех заданий, спецопераций и Мастерской)
    let gpsPts = [];
    const activeGps = getActiveGpsTarget(c);
    if (activeGps) {
      gpsPts = buildGpsRoute(c, activeGps.x, activeGps.y);
      if (gpsPts.length > 1) {
        m.save(); m.lineCap = 'round'; m.lineJoin = 'round';
        m.strokeStyle = 'rgba(10, 24, 38, 0.88)'; m.lineWidth = Math.max(6, 10 * z);
        m.beginPath();
        gpsPts.forEach((pt, idx) => { const [gx, gy] = P2(pt.x, pt.y); idx ? m.lineTo(gx, gy) : m.moveTo(gx, gy); });
        m.stroke();
        m.strokeStyle = activeGps.col || '#38e89b';
        m.lineWidth = Math.max(3.5, 5.5 * z);
        m.setLineDash([18 * z, 8 * z]); m.lineDashOffset = -RT.T * 58;
        m.beginPath();
        gpsPts.forEach((pt, idx) => { const [gx, gy] = P2(pt.x, pt.y); idx ? m.lineTo(gx, gy) : m.moveTo(gx, gy); });
        m.stroke(); m.setLineDash([]); m.restore();
      }
    }

    // 8. Следы резины, дым, искры
    m.fillStyle = snow ? 'rgba(18,24,34,.35)' : 'rgba(6,8,14,.46)';
    c.skid.forEach(k => { const [p1, q1] = P2(k.x1, k.y1), [p2, q2] = P2(k.x2, k.y2); m.fillRect(p1, q1, 3.2 * z, 3.2 * z); m.fillRect(p2, q2, 3.2 * z, 3.2 * z); });
    const puffs = window.NDR.SMOKE_PUFFS || [];
    c.smoke.forEach(sm => {
      const [p, q2] = P2(sm.x, sm.y), img = puffs[(sm.puff || 0) % puffs.length], rad = sm.r * z * 1.4;
      if (!img) return;
      m.save(); m.globalAlpha = Math.max(0, (sm.l / (sm.ml || 0.65)) * 0.78); m.translate(p, q2); m.rotate(sm.rot || 0);
      m.drawImage(img, -rad, -rad, rad * 2, rad * 2); m.restore();
    });
    for (const spk of c.sparks) {
      const [sx, sy] = P2(spk.x, spk.y);
      m.fillStyle = '#ffd666'; m.fillRect(sx - 2, sy - 2, 4, 4);
    }

    // 9. Пешеходы
    for (const pd of RT.PEDS) {
      const [px, py] = P2(pd.x, pd.y);
      if (px < -30 || px > w + 30 || py < -30 || py > h + 30) continue;
      const swing = pd.state === 'walk' ? Math.sin(pd.phase) * 3.0 * z : 0;
      m.save(); m.translate(px, py); m.rotate(pd.ang || 0);
      if (pd.state === 'hit') m.globalAlpha = Math.max(0.2, pd.hitT / 2.2);
      m.fillStyle = 'rgba(0,0,0,.42)'; m.beginPath(); m.ellipse(1, 2, 5.2 * z, 4.2 * z, 0, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#1d222e';
      m.fillRect(-2 * z + swing, -4.2 * z, 3.8 * z, 2.3 * z);
      m.fillRect(-2 * z - swing, 1.9 * z, 3.8 * z, 2.3 * z);
      m.fillStyle = pd.jacket; rrect(m, -3.5 * z, -5.2 * z, 7 * z, 10.4 * z, 3 * z); m.fill();
      m.fillStyle = pd.hair; m.beginPath(); m.arc(1 * z, 0, 3.4 * z, 0, Math.PI * 2); m.fill();
      m.restore();
    }

    // 10. NPC-трафик, копы, друзья и машина игрока
    const drawTopCar = window.NDR.drawTopCar;
    const NEO_COLS = window.NDR.NEO_COLS || [];
    for (const n of RT.N) {
      const [p, q2] = P2(n.x, n.y);
      if (p > -70 && p < w + 70 && q2 > -70 && q2 < h + 70) {
        drawTopCar(p, q2, n.ang, 44 * z, 20 * z, COL[n.c % COL.length], n.p, 0, { hl: 1, br: n.sp < 12, isDay });
      }
    }
    for (const cop of RT.COPS) {
      const [cp, cq] = P2(cop.x, cop.y);
      if (cp > -80 && cp < w + 80 && cq > -80 && cq < h + 80) {
        drawTopCar(cp, cq, cop.a, 46 * z, 21 * z, COL[0], CARS[Math.min(33, CARS.length - 1)]?.p, 0, { hl: 1, cop: !cop.patrol, isDay });
        if (cop.patrol) {
          m.fillStyle = '#3a75ad'; m.fillRect(cp - 2, cq - 2, 4, 4);
        }
      }
    }
    for (const tr of tracers) {
      const [x1, y1] = P2(tr.x1, tr.y1), [x2, y2] = P2(tr.x2, tr.y2);
      m.strokeStyle = tr.col || '#ffd452'; m.lineWidth = 2.4;
      m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
    }

    // Блуждающие уличные гонщики
    for (const rr of ROAM_RACERS) {
      const [rx, ry] = P2(rr.x, rr.y);
      if (rx < -80 || rx > w + 80 || ry < -80 || ry > h + 80) continue;
      drawTopCar(rx, ry, rr.ang, 46 * z, 21 * z, COL[rr.c % COL.length], rr.p, 2, { hl: 1, neoCol: '#f59e0b', isDay });
      m.fillStyle = 'rgba(10,12,18,.84)'; rrect(m, rx - 34, ry - 30, 68, 13, 3); m.fill();
      m.fillStyle = '#fde68a'; m.font = '700 8px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText(rr.nick, rx, ry - 21);
    }

    // Сущности активной спецоперации (Угон, Караван, VIP-засады, Судная ночь, Спринт)
    if (SPEC_OP) {
      if (SPEC_OP.type === 'heist' && SPEC_OP.phase === 'approach') {
        const [hx, hy] = P2(SPEC_OP.carX, SPEC_OP.carY);
        if (hx > -100 && hx < w + 100 && hy > -100 && hy < h + 100) {
          drawTopCar(hx, hy, 0, 50 * z, 22 * z, COL[2], CARS[0]?.p, 3, { hl: 1, neoCol: '#f59e0b', isDay });
          m.strokeStyle = '#f59e0b'; m.lineWidth = 2.5;
          m.beginPath(); m.arc(hx, hy, 44 * z, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (SPEC_OP.hack / 100)); m.stroke();
        }
      } else if (SPEC_OP.type === 'convoy') {
        if (SPEC_OP.phase === 'hunt') {
          const [tx, ty] = P2(SPEC_OP.truck.x, SPEC_OP.truck.y);
          if (tx > -120 && tx < w + 120 && ty > -120 && ty < h + 120) {
            drawTopCar(tx, ty, SPEC_OP.truck.a, 78 * z, 30 * z, COL[8], null, 0, { truck: true, hl: 1, isDay });
            m.fillStyle = '#111827'; m.fillRect(tx - 26, ty - 34, 52, 6);
            m.fillStyle = '#ef4444'; m.fillRect(tx - 26, ty - 34, 52 * (SPEC_OP.truck.hp / 100), 6);
          }
        } else if (SPEC_OP.phase === 'pickup') {
          const [lx, ly] = P2(SPEC_OP.lootX, SPEC_OP.lootY);
          m.fillStyle = '#f59e0b'; m.fillRect(lx - 11 * z, ly - 11 * z, 22 * z, 22 * z);
          m.strokeStyle = '#fff'; m.lineWidth = 2; m.strokeRect(lx - 11 * z, ly - 11 * z, 22 * z, 22 * z);
        }
        for (const esc of SPEC_OP.escorts) {
          const [ex, ey] = P2(esc.x, esc.y);
          if (ex > -80 && ex < w + 80 && ey > -80 && ey < h + 80) {
            drawTopCar(ex, ey, esc.a, 46 * z, 21 * z, COL[8], CARS[0]?.p, 1, { hl: 1, hlc: '#ff4a5a', neoCol: '#ef4444', isDay });
          }
        }
      } else if (SPEC_OP.type === 'vip') {
        for (const en of SPEC_OP.enemies) {
          const [ex, ey] = P2(en.x, en.y);
          if (ex > -80 && ex < w + 80 && ey > -80 && ey < h + 80) {
            drawTopCar(ex, ey, en.a, 46 * z, 21 * z, COL[4], CARS[0]?.p, 2, { hl: 1, hlc: '#c084fc', neoCol: '#a855f7', isDay });
          }
        }
      } else if (SPEC_OP.type === 'purge') {
        for (const cr of SPEC_OP.crates) {
          if (cr.taken) continue;
          const [cx2, cy2] = P2(cr.x, cr.y);
          if (cx2 < -60 || cx2 > w + 60 || cy2 < -60 || cy2 > h + 60) continue;
          m.fillStyle = 'rgba(245,158,11,0.28)'; m.beginPath(); m.arc(cx2, cy2, 26 * z, 0, Math.PI * 2); m.fill();
          m.fillStyle = '#f59e0b'; m.fillRect(cx2 - 9 * z, cy2 - 9 * z, 18 * z, 18 * z);
          m.strokeStyle = '#fff'; m.lineWidth = 1.5; m.strokeRect(cx2 - 9 * z, cy2 - 9 * z, 18 * z, 18 * z);
        }
        for (const rv of SPEC_OP.rivals) {
          const [rx, ry] = P2(rv.x, rv.y);
          if (rx > -80 && rx < w + 80 && ry > -80 && ry < h + 80) {
            drawTopCar(rx, ry, rv.a, 46 * z, 21 * z, rv.col, rv.p, 2, { hl: 1, neoCol: '#ff3b4a', isDay });
          }
        }
      } else if (SPEC_OP.type === 'sprint') {
        const rv = SPEC_OP.rival;
        const [rx, ry] = P2(rv.x, rv.y);
        if (rx > -80 && rx < w + 80 && ry > -80 && ry < h + 80) {
          drawTopCar(rx, ry, rv.a, 48 * z, 21 * z, rv.col, rv.p, 3, { hl: 1, neoCol: '#38e89b', isDay });
          m.fillStyle = 'rgba(10,12,18,.84)'; rrect(m, rx - 34, ry - 30, 68, 13, 3); m.fill();
          m.fillStyle = '#6ee0a0'; m.font = '700 8px "JetBrains Mono",monospace'; m.textAlign = 'center';
          m.fillText(rv.nick, rx, ry - 21);
        }
      }
    }

    const peerLabels = [];
    for (const pr of peers) {
      const [px, py] = P2(pr.x, pr.y);
      if (px < -80 || px > w + 80 || py < -80 || py > h + 80) continue;
      const pCar = CARS[pr.car] || CARS[0];
      m.save();
      if (pr.alive === false) m.globalAlpha = 0.35;
      drawTopCar(px, py, pr.a || 0, (pCar.len || 4.4) * 9.8 * z, 21 * z, COL[(pr.col || 1) % COL.length], pCar.p, pr.ext?.sp || 0, {
        hl: 1, br: pr.brk, ni: pr.nit, isDay, steer: pr.steer || 0, neoCol: NEO_COLS[pr.ext?.neo || 0]
      });
      m.restore();
      peerLabels.push({ x: px, y: py, pr });
    }

    const [p0, q0] = P2(c.x, c.y);
    const nit = (c.nit || RT.K.KeyN) && c.n2 > 0;
    const hlc = ['#ffe9a8', '#9be2ff', '#ffe055', '#d93848'][q.ext.hl || 0];
    drawTopCar(p0, q0, c.a, (CARS[S.cur].len || 4.4) * 9.8 * z, 21 * z, COL[q.c % COL.length], CARS[S.cur].p, q.ext.sp, {
      hl: 1, hlc, br: c.brake || RT.K.Space, ni: nit, isDay, steer: c.steerAng, neoCol: NEO_COLS[q.ext.neo || 0], z: c.z || 0
    });

    // 11. 2.5D-здания и многослойные деревья поверх
    for (const b of BUILDINGS) draw25DBuilding(m, b, P2, z, w, h, snow, lowQ);

    for (const tr of TREES) {
      const [tx, ty] = P2(tr.x, tr.y);
      if (tx < -60 || tx > w + 60 || ty < -60 || ty > h + 60) continue;
      drawTreeTop(m, tx, ty, tr.r * z, tr, snow, lowQ);
    }

    // Никнеймы друзей
    for (const pl of peerLabels) {
      m.fillStyle = 'rgba(10,12,18,.84)'; rrect(m, pl.x - 38, pl.y - 34, 76, 15, 4); m.fill();
      m.fillStyle = '#fff'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText(String(pl.pr.nick || 'ИГРОК').slice(0, 10), pl.x, pl.y - 24);
    }

    // Пульсирующий маркер цели (для заданий, спецопераций и GPS в Мастерскую)
    if (activeGps) {
      const [p, q2] = P2(activeGps.x, activeGps.y), pu = 1 + Math.sin(RT.T * 6) * 0.22;
      const col = activeGps.col || '#38e89b';
      if (p > -40 && p < w + 40 && q2 > -40 && q2 < h + 40) {
        m.strokeStyle = col; m.lineWidth = 3; m.beginPath(); m.arc(p, q2, 30 * z * pu, 0, Math.PI * 2); m.stroke();
        m.fillStyle = col + '38'; m.beginPath(); m.arc(p, q2, 30 * z, 0, Math.PI * 2); m.fill();
      } else {
        const ang = Math.atan2(activeGps.y - c.y, activeGps.x - c.x);
        const bx = Math.max(26, Math.min(w - 26, w * 0.5 + Math.cos(ang) * (w * 0.42)));
        const by = Math.max(76, Math.min(h - 36, h * 0.5 + Math.sin(ang) * (h * 0.36)));
        const distM = Math.max(1, Math.round(Math.hypot(activeGps.x - c.x, activeGps.y - c.y) / 10));
        m.save(); m.translate(bx, by); m.rotate(ang);
        m.fillStyle = col; m.beginPath(); m.moveTo(12, 0); m.lineTo(-7, -8); m.lineTo(-7, 8); m.closePath(); m.fill();
        m.restore();
        m.fillStyle = 'rgba(9,12,18,.88)'; rrect(m, bx - 28, by + 11, 56, 14, 3); m.fill();
        m.fillStyle = col; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
        m.fillText(`${distM}м`, bx, by + 21);
      }
    }

    // Падающий снег / дождь (батчинг для стабильных 60 FPS)
    if (snow) {
      m.fillStyle = 'rgba(235,245,255,.78)';
      const step = lowQ ? 2 : 1;
      for (let i = 0; i < citySnowflakes.length; i += step) {
        const f = citySnowflakes[i], sz = f.r * 1.9;
        m.fillRect(f.x * w, f.y * h, sz, sz);
      }
    } else if (D.wet) {
      m.strokeStyle = 'rgba(155,205,245,.34)'; m.lineWidth = 1;
      m.beginPath();
      for (let k = 0; k < 26; k++) {
        const rx = (hHash(k * 3) * w + RT.T * 70) % w, ry = (hHash(k * 9) * h + RT.T * 420) % h;
        m.moveTo(rx, ry); m.lineTo(rx - 3, ry + 10);
      }
      m.stroke();
    }

    if (!lowQ) {
      m.drawImage(getCityVignette(w, h), 0, 0, w, h);
    }
    drawMinimap(m, w, c, gpsPts, peers);
  }

  function hud(m, w, h) {
    const ND = window.ND; if (!ND) return;
    const RT = ND.RT, S = ND.S, DIST = window.NDData?.DIST || [], rrect = window.NDR.rrect;
    m.textAlign = 'left'; m.font = '700 11px "JetBrains Mono",monospace';
    if (RT.mode === 'wash') {
      m.fillStyle = '#e4e8ef';
      m.fillText('ТРИ ГРЯЗЬ ПАЛЬЦЕМ · ' + (RT.WS ? Math.round(100 * (1 - RT.WS.spots.length / RT.WS.n)) : 100) + '%', 12, 62);
      return;
    }
    const c = RT.C, jy = RT.jy, J = RT.J, dk = RT.cityLoc || 0;
    const rm = window.NDOnline?.state?.room;
    m.fillStyle = '#eef2f7';
    m.fillText((DIST[dk]?.full || 'ГОРОД') + (isCitySnow(dk) ? ' · СНЕГ' : ''), 72, 56);

    if (wantedStars > 0) {
      const flash = (Math.floor(RT.T * 6) & 1);
      m.fillStyle = flash ? '#ff4a5a' : '#e8ba4a';
      m.font = '700 13px "JetBrains Mono",monospace';
      for (let si = 0; si < 5; si++) {
        const sx = 72 + si * 15 + 6, sy = 66; m.beginPath();
        for (let k = 0; k < 10; k++) { const r = k % 2 ? 3 : 7, a = -Math.PI / 2 + k * Math.PI / 5; m[k ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * r, sy + Math.sin(a) * r); }
        m.closePath(); m.globalAlpha = si < wantedStars ? 1 : 0.28; m.fill();
      }
      m.globalAlpha = 1;
    }

    if (S.set.ctl === 'joy' && jy.on) {
      const R2 = 48 * S.set.js; m.globalAlpha = S.set.al; m.strokeStyle = '#d99a38'; m.lineWidth = 2;
      m.beginPath(); m.arc(jy.x0, jy.y0, R2, 0, 7); m.stroke(); m.fillStyle = '#d99a38';
      m.beginPath(); m.arc(jy.x0 + jy.x * R2, jy.y0 + jy.y * R2, 16, 0, 7); m.fill(); m.globalAlpha = 1;
    }

    const sp = Math.hypot(c.vx, c.vy), q = ND.st(S.cur);
    const tire = Math.round(q.tire ?? 100), fuel = Math.round(q.fuel ?? 100);
    const yHud = S.set.ctl === 'btn' ? h - 122 : h - 42;
    m.fillStyle = '#d99a38'; m.font = '700 14px "JetBrains Mono",monospace'; m.fillText(`${Math.round(sp * 0.9)} км/ч`, 14, yHud);
    m.fillStyle = fuel < 20 ? '#e05252' : '#cfd6e0'; m.font = '700 9px "JetBrains Mono",monospace';
    const hudNoto = window.NDData?.getCarNotoriety?.(S, S.cur) || 0;
    m.fillText(`БАК ${fuel}% · ШИНЫ ${tire}%${hudNoto >= 20 ? ` · СЛУХ ${hudNoto}%` : ''}`, 14, yHud + 12);
    m.fillStyle = '#232838'; m.fillRect(14, yHud + 17, 92, 5); m.fillStyle = '#52a5e0'; m.fillRect(14, yHud + 17, 92 * c.n2, 5);

    const maxArrest = RT.COPS.reduce((acc, cp) => Math.max(acc, cp.caught || 0), 0);
    if (maxArrest > 0.05) {
      const pArrest = Math.min(1, maxArrest / 1.7);
      m.fillStyle = 'rgba(158,38,52,.92)'; rrect(m, w * 0.5 - 78, 50, 156, 20, 5); m.fill();
      m.fillStyle = '#fff'; m.font = '700 9.5px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText(`АРЕСТ ${Math.round(pArrest * 100)}% — ГАЗУЙ!`, w * 0.5, 63);
    }

    if (rm && rm.kind === 'city') {
      const list = rm.members || [], boxW = 144, boxH = 24 + list.length * 14;
      m.fillStyle = 'rgba(10,12,18,.84)'; rrect(m, 72, 78, boxW, boxH, 7); m.fill();
      m.fillStyle = '#d99a38'; m.font = '700 8.5px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(`${rm.code} · ${MODE_NAMES[rm.mode] || 'ГОРОД'}${rm.active ? ' ' + rm.timeLeft + 'с' : ''}`.slice(0, 21), 78, 91);
      list.forEach((mem, k) => {
        const isMe = mem.id === window.NDOnline.state.myId;
        m.fillStyle = mem.alive === false ? '#6b7280' : (isMe ? '#6ee0a0' : '#dce2ed');
        m.fillText(String(mem.nick || 'ИГРОК').slice(0, 10), 78, 106 + k * 14);
      });
    }

    if (J) {
      let t = (JN[J.k] || 'ЗАКАЗ') + ' · ' + Math.max(0, Math.ceil(J.t)) + 'c';
      if (J.k === 'checkpoints') t += ` · ТОЧКИ ${J.cpLeft}`;
      else if (J.k === 'speedtrap') t += ` · ЦЕЛЬ ${J.targetSpeed} КМ/Ч`;
      else if (J.k === 'delivery' || J.k === 'black_cargo') t += ` · ГРУЗ ${Math.round(J.int)}%`;
      m.fillStyle = J.k === 'chase' || J.k === 'black_cargo' ? '#ff6b6b' : '#38e89b';
      m.font = '700 10.5px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(t, 72, wantedStars > 0 ? 86 : 72);
    }
    if (camFlashAlpha > 0.02) {
      m.fillStyle = `rgba(255,255,255,${camFlashAlpha * 0.45})`;
      m.fillRect(0, 0, w, h);
    }
    if (COMBO.hotCash > 0) {
      const bw = 152, bx = w * 0.5 - bw * 0.5, by = 74;
      m.fillStyle = 'rgba(14, 18, 28, 0.88)'; rrect(m, bx, by, bw, 28, 6); m.fill();
      m.strokeStyle = '#f59e0b'; m.lineWidth = 1.4; m.stroke();
      m.fillStyle = '#fde68a'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText(`КОМБО ×${COMBO.mult} · ${ND.fmt$(Math.round(COMBO.hotCash * COMBO.mult))}`, w * 0.5, by + 13);
      m.fillStyle = '#273045'; m.fillRect(bx + 8, by + 20, bw - 16, 3.5);
      m.fillStyle = '#f59e0b'; m.fillRect(bx + 8, by + 20, (bw - 16) * Math.max(0, Math.min(1, COMBO.timer / 6.5)), 3.5);
    }
    if (COMBO.labelT > 0 && COMBO.lastLabel) {
      m.textAlign = 'center'; m.font = '700 12px "JetBrains Mono",monospace';
      m.fillStyle = '#fde68a'; m.fillText(COMBO.lastLabel, w * 0.5, 118);
    }
    if (c.flatT > 0) {
      m.fillStyle = 'rgba(185, 28, 28, 0.92)'; rrect(m, w * 0.5 - 88, 124, 176, 18, 4); m.fill();
      m.fillStyle = '#fff'; m.font = '700 9px "JetBrains Mono",monospace'; m.textAlign = 'center';
      m.fillText(`ШИНЫ ПРОБИТЫ! (${c.flatT.toFixed(1)}с)`, w * 0.5, 136);
    }
    if (SPEC_OP) {
      let info = '';
      if (SPEC_OP.type === 'heist') info = SPEC_OP.phase === 'approach' ? `ВЗЛОМ ${Math.round(SPEC_OP.hack)}% · ${Math.ceil(SPEC_OP.timeLeft)}с` : `ГЛУШИЛКА ${Math.ceil(SPEC_OP.jammerT)}с · КУЗОВ ${Math.round(SPEC_OP.int)}%`;
      else if (SPEC_OP.type === 'convoy') info = SPEC_OP.phase === 'hunt' ? `БРОНЕВИК ${Math.round(SPEC_OP.truck.hp)}% · ТВОЯ БРОНЯ ${Math.round(SPEC_OP.myArmor)}%` : (SPEC_OP.phase === 'pickup' ? 'ПОДБЕРИ КОНТЕЙНЕР!' : 'ВЕЗИ ЛУТ В ГАРАЖ!');
      else if (SPEC_OP.type === 'vip') info = `БРОНЯ ${Math.round(SPEC_OP.armor)}% (×${(1 + (SPEC_OP.armor / 100) * 2).toFixed(1)}) · ТОЧКА ${SPEC_OP.wpIdx + 1}/2`;
      else if (SPEC_OP.type === 'purge') info = `ЯЩИКИ ${SPEC_OP.myScore}/${SPEC_OP.goal} · ${Math.ceil(SPEC_OP.timeLeft)}с`;
      else if (SPEC_OP.type === 'sprint') {
        const myP = SPEC_OP.myCp, aiP = SPEC_OP.aiCp;
        const pos = myP > aiP ? '1/2' : (myP < aiP ? '2/2' : (Math.hypot(c.x - SPEC_OP.cps[myP].x, c.y - SPEC_OP.cps[myP].y) <= Math.hypot(SPEC_OP.rival.x - SPEC_OP.cps[aiP].x, SPEC_OP.rival.y - SPEC_OP.cps[aiP].y) ? '1/2' : '2/2'));
        info = `МЕСТО ${pos} · КТ ${myP + 1}/${SPEC_OP.cps.length} · ${Math.ceil(SPEC_OP.timeLeft)}с`;
      }
      m.fillStyle = '#fde68a'; m.font = '700 10px "JetBrains Mono",monospace'; m.textAlign = 'left';
      m.fillText(`${SPEC_OP.title} · ${info}`, 72, wantedStars > 0 ? 86 : 72);
    }
    if (RT.toastT > 0) {
      m.textAlign = 'center'; m.font = '700 14px "JetBrains Mono",monospace';
      m.fillStyle = '#090b10'; m.fillText(RT.toast, w / 2 + 1, h * 0.32 + 1);
      m.fillStyle = '#fff'; m.fillText(RT.toast, w / 2, h * 0.32);
    }
  }

  // ===== МОЙКА АВТО =====
  function startWash(own) {
    const ND = window.ND; if (!ND || !ND.RT.C) return;
    const { COL = [], CARS = [] } = window.NDData || {};
    ND.RT.J = null; wantedStars = 0;
    const i = own ? ND.S.cur : Math.floor(Math.random() * Math.min(40, CARS.length));
    ND.RT.WS = { own, ci: i, col: own ? ND.st(i).c : Math.floor(Math.random() * COL.length), spots: [] };
    for (let k = 0; k < 36; k++) ND.RT.WS.spots.push({ x: 0.5 + (Math.random() - 0.5) * 0.45, y: 0.5 + (Math.random() - 0.5) * 0.45, a: 3 });
    ND.RT.WS.n = ND.RT.WS.spots.length;
    ND.RT.mode = 'wash';
  }
  function washDraw(m, w, h) {
    const ND = window.ND, WS = ND?.RT?.WS; if (!WS) return;
    const { COL = [], CARS = [] } = window.NDData || {};
    m.fillStyle = '#12151e'; m.fillRect(0, 0, w, h);
    const L = Math.min(h * 0.55, w * 0.78);
    window.NDR.drawTopCar(w / 2, h / 2, -Math.PI / 2, L, L * 0.46, COL[WS.col % COL.length], CARS[WS.ci]?.p, WS.own ? ND.st(WS.ci).ext.sp : 0, { hl: 0 });
    WS.spots.forEach(s => { m.fillStyle = `rgba(96,66,38,${0.28 + 0.2 * s.a})`; m.beginPath(); m.arc(s.x * w, s.y * h, 14, 0, 7); m.fill(); });
  }
  function wipe(e) {
    const ND = window.ND, WS = ND?.RT?.WS; if (!WS) return;
    const r = ND.cv.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width, ly = (e.clientY - r.top) / r.height;
    WS.spots = WS.spots.filter(s => { if (Math.hypot(s.x - lx, s.y - ly) < 0.08) { s.a -= 0.6; return s.a > 0; } return true; });
    if (!WS.spots.length) {
      const pay = WS.own ? 0 : 950 + Math.round(Math.random() * 450);
      ND.S.cash += pay; if (WS.own) ND.S.shine = 3; ND.save();
      ND.say(WS.own ? 'БЛЕСК: +10% К ПРИЗАМ ×3' : 'ГОТОВО +' + ND.fmt$(pay), 2.0);
      ND.RT.WS = null; ND.RT.mode = 'city';
    }
  }

  const releaseCityControls = () => {
    const c = window.ND?.RT?.C;
    if (c) { c.gasB = false; c.brake = false; c.lt = false; c.rt = false; c.drf = false; c.nit = false; }
  };
  window.addEventListener('blur', releaseCityControls);
  window.addEventListener('touchcancel', releaseCityControls, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseCityControls(); });

  window.NDCity = { enter, exit, teleport, step, draw, hud, startJob, startSpecialOp, setGpsToNearest, triggerNearSpot, startWash, washDraw, wipe, getWanted: () => wantedStars, setWanted: v => { wantedStars = v; } };
})();
