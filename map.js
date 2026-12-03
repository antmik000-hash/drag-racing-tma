(() => {
  'use strict';

  const WORLD_W = 2400;
  const WORLD_H = 1650;

  // 12 районов (первые 8 синхронизируются с DATA.DIST, 9–12 готовы к расширению в Блоке 2)
  const MAP_ZONES = [
    { dk: 0, id: 'center',   name: 'ЦЕНТР',        x: 1120, y: 820,  r: 235, style: 'downtown',   col: '#c93446' },
    { dk: 1, id: 'ind',      name: 'ПРОМЗОНА',     x: 610,  y: 960,  r: 245, style: 'industrial', col: '#d98a38' },
    { dk: 2, id: 'suburb',   name: 'СПАЛЬНИК',     x: 640,  y: 470,  r: 230, style: 'suburb',     col: '#4a8ec2' },
    { dk: 3, id: 'port',     name: 'ПОРТ И ДОКИ',  x: 1760, y: 1290, r: 265, style: 'port',       col: '#38998c' },
    { dk: 4, id: 'under',    name: 'ПОДПОЛЬЕ',     x: 1090, y: 1280, r: 220, style: 'oldtown',    col: '#a8324e' },
    { dk: 5, id: 'alpine',   name: 'СЕРПАНТИН',    x: 1240, y: 270,  r: 255, style: 'alpine',     col: '#6da8d6' },
    { dk: 6, id: 'city',     name: 'БИЗНЕС-СИТИ',  x: 1620, y: 690,  r: 225, style: 'financial',  col: '#d4a23b' },
    { dk: 7, id: 'airfield', name: 'АЭРОПОРТ',     x: 340,  y: 1310, r: 240, style: 'airfield',   col: '#7e8ba3' },
    { dk: 8, id: 'embank',   name: 'НАБЕРЕЖНАЯ',   x: 1470, y: 1020, r: 195, style: 'coast',      col: '#5196c9' },
    { dk: 9, id: 'factory',  name: 'СТАРЫЙ ЗАВОД', x: 320,  y: 720,  r: 210, style: 'steelworks', col: '#b86839' },
    { dk: 10, id: 'hills',   name: 'ЭЛИТНЫЙ ХОЛМ', x: 1890, y: 360,  r: 230, style: 'hills',      col: '#946bc4' },
    { dk: 11, id: 'island',  name: 'ОСТРОВ СИНД.', x: 2120, y: 980,  r: 215, style: 'fortress',   col: '#b82538' }
  ];

  // Главная река и гавань (координаты русла)
  const RIVER_PTS = [
    [-60, 1080], [260, 1070], [580, 1145], [880, 1080], [1180, 1055],
    [1460, 1130], [1690, 1090], [1900, 1185], [2180, 1340], [2480, 1460]
  ];

  // Кольцевая трасса и магистрали (реальная геометрия дорог)
  const RING_HIGHWAY = [
    [430, 560], [740, 390], [1220, 355], [1740, 430], [1920, 690],
    [1830, 1040], [1480, 1270], [990, 1340], [520, 1210], [380, 880]
  ];

  const ARTERIAL_ROADS = [
    // Запад - Восток (Центральный проспект + мост на остров)
    [[120, 810], [480, 825], [860, 820], [1160, 815], [1560, 760], [1900, 860], [2140, 960]],
    // Север - Юг (Горный серпантин -> Центр -> Подполье)
    [[1180, 90], [1340, 180], [1140, 265], [1280, 355], [1150, 580], [1120, 820], [1095, 1060], [1085, 1340], [1060, 1560]],
    // Промзона -> Аэропорт
    [[610, 960], [490, 1140], [360, 1280]],
    // Бизнес-Сити -> Порт (через набережную и мост)
    [[1620, 690], [1560, 940], [1500, 1120], [1720, 1280]],
    // Элитный холм -> Остров Синдиката (восточный мост)
    [[1880, 350], [2020, 560], [2060, 770], [2120, 970]],
    // Спальник -> Старый завод
    [[640, 470], [450, 610], [320, 720]]
  ];

  // 4 моста через реку
  const BRIDGES = [
    { x1: 520, y1: 1090, x2: 500, y2: 1185, w: 28, name: 'Западный мост' },
    { x1: 1110, y1: 1015, x2: 1095, y2: 1115, w: 34, name: 'Центральный мост' },
    { x1: 1525, y1: 1075, x2: 1495, y2: 1185, w: 30, name: 'Портовый мост' },
    { x1: 1930, y1: 860, x2: 2045, y2: 925, w: 32, name: 'Мост Синдиката' }
  ];

  // Статические здания-ориентиры (вместо кружков — полноценная архитектура)
  const LANDMARKS = [
    { id: 'lm_garage', kind: 'garage',    x: 1015, y: 780,  dk: 0, title: 'ГАРАЖ И МАСТЕРСКАЯ', sub: 'Тюнинг, свапы, заказы клиентов и стайлинг', col: '#d99a38' },
    { id: 'lm_shop',   kind: 'shop',      x: 1575, y: 660,  dk: 6, title: 'АВТОСАЛОН И ПОРТ',   sub: 'Новые авто (GT-R, 812, Phantom VIII) и кейсы', col: '#4aa3f0' },
    { id: 'lm_port',   kind: 'port',      x: 1795, y: 1275, dk: 3, title: 'ПОРТОВЫЕ КОНТЕЙНЕРЫ', sub: 'Аукцион контейнеров и редкий лут', col: '#38b5a0' },
    { id: 'lm_online', kind: 'online',    x: 1225, y: 845,  dk: 0, title: 'СТРИТ-АРЕНА ОНЛАЙН', sub: 'Дуэли 1v1, ставки зрителей, турниры и Топ', col: '#3fb977' },
    { id: 'lm_scrap',  kind: 'scrapyard', x: 540,  y: 935,  dk: 1, title: 'АВТОСВАЛКА (КОРЧ)',  sub: 'Сборка Project Car с нуля и разбор трофеев', col: '#c97836' },
    { id: 'lm_pawn',   kind: 'pawnshop',  x: 1035, y: 1325, dk: 4, title: 'ПОДПОЛЬНЫЙ ЛОМБАРД', sub: 'Заклад авто, чип на доверии, диверсии и Чёрный рынок', col: '#c93446' },
    { id: 'lm_meet1',  kind: 'meetup',    x: 1470, y: 985,  dk: 8, title: 'НОЧНАЯ СХОДКА',      sub: 'Спот у набережной · дуэли на банк и слиперы', col: '#b07cf5' },
    { id: 'lm_meet2',  kind: 'meetup',    x: 345,  y: 1265, dk: 7, title: 'ВЗЛЁТНАЯ ПОЛОСА',    sub: 'Тест скорости 804м и сходка гиперкаров', col: '#5cb8ff' },
    { id: 'lm_board',  kind: 'board',     x: 1135, y: 675,  dk: 0, title: 'ДОСКА ЛЕГЕНД',       sub: 'Хроника рекордов, Pink Slips и позора районов', col: '#e8ba4a' },
    // 5 АЗС по разным районам
    { id: 'lm_gas1',   kind: 'gas',       x: 845,  y: 805,  dk: 0, title: 'АЗС «ЦЕНТРАЛЬНАЯ»',  sub: 'Топливо и экспресс-обслуживание', col: '#e05252' },
    { id: 'lm_gas2',   kind: 'gas',       x: 685,  y: 445,  dk: 2, title: 'АЗС «СЕВЕРНАЯ»',     sub: 'Топливо · выезд на серпантин', col: '#e05252' },
    { id: 'lm_gas3',   kind: 'gas',       x: 1655, y: 1190, dk: 3, title: 'АЗС «ПОРТОВАЯ»',     sub: 'Топливо и шиномонтаж у доков', col: '#e05252' },
    { id: 'lm_gas4',   kind: 'gas',       x: 420,  y: 780,  dk: 9, title: 'АЗС «ЗАВОДСКАЯ»',    sub: 'Топливо у Старого Завода', col: '#e05252' },
    { id: 'lm_gas5',   kind: 'gas',       x: 1860, y: 465,  dk: 10, title: 'АЗС «ХОЛМЫ»',       sub: 'Высокооктановое топливо 100+', col: '#e05252' }
  ];

  // Детерминированный хеш
  function h2(a, b) {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  let cv = null, ctx = null;
  let bgCv = null, bgCtx = null;
  let active = true, lowQ = false;
  let cb = {};
  let cam = { x: 1150, y: 860, z: 0.72, tx: 1150, ty: 860, tz: 0.72, vx: 0, vy: 0 };
  let filter = 'all';
  let pois = [];
  let selObj = null;
  let animT = 0;
  let rafId = 0;

  // Указатели (драг / пинч-зум)
  const ptrs = new Map();
  let dragStart = null, movedDist = 0, pinchDist0 = 0, pinchZ0 = 1;

  function getDistInfo(dk) {
    const list = window.NDData?.DIST || [];
    const base = list[dk];
    const z = MAP_ZONES[dk] || MAP_ZONES[0];
    if (base) return { ...z, ...base, dk };
    return {
      ...z,
      n: z.name,
      full: z.name,
      d: 'Новый сектор города. Скоро откроются дополнительные контракты и битвы за территорию.',
      rep: Math.max(0, (dk - 5) * 80),
      unlockEp: dk >= 8 ? Math.min(18, dk) : 0,
      payMul: +(1 + dk * 0.18).toFixed(2),
      surface: z.style === 'alpine' ? 'снег/лёд' : (z.style === 'port' ? 'бетон/лужи' : 'асфальт'),
      snow: z.style === 'alpine',
      dist: dk % 2 === 0 ? 402 : 804,
      wet: z.style === 'port' || z.style === 'coast' ? 1 : 0
    };
  }

  function isDistrictUnlocked(d, S) {
    if (!d) return true;
    const ep = S?.storyEp || 0;
    const reqEp = d.unlockEp || 0;
    return ep >= reqEp || (S?.rep || 0) >= Math.max(40, (d.rep || 0));
  }

  // Точка на замкнутой или открытой полилинии по параметру t ∈ [0..1]
  function samplePolyline(pts, t, closed = false) {
    const n = closed ? pts.length : pts.length - 1;
    const segs = [];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segs.push({ a, b, len });
      total += len;
    }
    let d = ((t % 1) + 1) % 1 * total;
    for (const s of segs) {
      if (d <= s.len || s === segs[segs.length - 1]) {
        const k = s.len > 0 ? d / s.len : 0;
        return {
          x: s.a[0] + (s.b[0] - s.a[0]) * k,
          y: s.a[1] + (s.b[1] - s.a[1]) * k,
          ang: Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0])
        };
      }
      d -= s.len;
    }
    return { x: pts[0][0], y: pts[0][1], ang: 0 };
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (!l2) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function nearAnyRoadOrWater(px, py) {
    for (let i = 0; i < RIVER_PTS.length - 1; i++) {
      if (distToSegment(px, py, RIVER_PTS[i][0], RIVER_PTS[i][1], RIVER_PTS[i + 1][0], RIVER_PTS[i + 1][1]) < 62) return true;
    }
    // Гавань порта и пролив острова
    if (px > 1860 && py > 1130) return true;
    if (px > 1955 && px < 2050 && py > 750 && py < 1200) return true;
    for (let i = 0; i < RING_HIGHWAY.length; i++) {
      const a = RING_HIGHWAY[i], b = RING_HIGHWAY[(i + 1) % RING_HIGHWAY.length];
      if (distToSegment(px, py, a[0], a[1], b[0], b[1]) < 34) return true;
    }
    for (const r of ARTERIAL_ROADS) {
      for (let i = 0; i < r.length - 1; i++) {
        if (distToSegment(px, py, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]) < 26) return true;
      }
    }
    for (const lm of LANDMARKS) {
      if (Math.hypot(px - lm.x, py - lm.y) < 58) return true;
    }
    return false;
  }

  // ===== ЗАПЕКАНИЕ РЕАЛИСТИЧНОЙ ПОДЛОЖКИ В ОФФСКРИН-КАНВАС =====
  function buildBaseMap() {
    const scale = lowQ ? 0.6 : 1.0;
    bgCv = document.createElement('canvas');
    bgCv.width = Math.round(WORLD_W * scale);
    bgCv.height = Math.round(WORLD_H * scale);
    bgCtx = bgCv.getContext('2d');
    const g = bgCtx;
    g.save();
    g.scale(scale, scale);

    // 1. Базовая земля (глубокий тёмный тактический рельеф)
    const landGrad = g.createLinearGradient(0, 0, WORLD_W, WORLD_H);
    landGrad.addColorStop(0, '#0d1119');
    landGrad.addColorStop(0.5, '#0b0e15');
    landGrad.addColorStop(1, '#090c12');
    g.fillStyle = landGrad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    // Текстурные зоны ландшафта по районам
    // Северный горный снег/скалы (Серпантин)
    const alpGrad = g.createRadialGradient(1240, 220, 40, 1240, 240, 420);
    alpGrad.addColorStop(0, 'rgba(130, 152, 180, 0.22)');
    alpGrad.addColorStop(0.55, 'rgba(72, 92, 118, 0.12)');
    alpGrad.addColorStop(1, 'rgba(11, 14, 21, 0)');
    g.fillStyle = alpGrad;
    g.fillRect(720, 0, 1080, 560);

    // Изолинии высот в горах и на Элитном холме
    g.strokeStyle = 'rgba(135, 160, 195, 0.08)';
    g.lineWidth = 1.2;
    for (let k = 1; k <= 6; k++) {
      g.beginPath();
      g.ellipse(1240, 175, 110 + k * 58, 52 + k * 28, -0.08, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.ellipse(1900, 340, 75 + k * 42, 48 + k * 26, 0.24, 0, Math.PI * 2);
      g.stroke();
    }

    // Лесопарковые массивы (Спальник, Холмы, окраины)
    const parks = [
      [350, 310, 180, 120], [870, 540, 130, 85], [1480, 420, 140, 95],
      [2070, 240, 175, 125], [820, 1450, 190, 95], [190, 1020, 140, 90]
    ];
    for (const [px, py, rx, ry] of parks) {
      g.fillStyle = '#101816';
      g.beginPath();
      g.ellipse(px, py, rx, ry, 0.2, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(52, 92, 72, 0.22)';
      g.lineWidth = 1.5;
      g.stroke();
    }

    // Бетонные плиты: Аэропорт и Промзона
    g.fillStyle = '#131720';
    g.fillRect(140, 1160, 430, 340); // Аэропорт
    g.fillStyle = '#12151d';
    g.fillRect(210, 620, 550, 440);  // Завод + Промзона

    // Взлётно-посадочная полоса (Аэропорт)
    g.save();
    g.translate(340, 1340);
    g.rotate(-0.18);
    g.fillStyle = '#1b202b';
    g.fillRect(-200, -24, 400, 48);
    g.strokeStyle = 'rgba(220, 228, 242, 0.28)';
    g.lineWidth = 2;
    g.setLineDash([16, 12]);
    g.beginPath(); g.moveTo(-185, 0); g.lineTo(185, 0); g.stroke();
    g.setLineDash([]);
    // Пороги ВПП
    g.fillStyle = 'rgba(235, 240, 250, 0.35)';
    for (let s = -16; s <= 16; s += 8) {
      g.fillRect(-194, s - 2, 14, 4);
      g.fillRect(180, s - 2, 14, 4);
    }
    // Ангары рядом с ВПП
    g.fillStyle = '#1e2432';
    g.strokeStyle = '#333d54';
    g.lineWidth = 1.5;
    for (let h = -120; h <= 80; h += 70) {
      g.fillRect(h, -76, 52, 34);
      g.strokeRect(h, -76, 52, 34);
    }
    g.restore();

    // 2. Река, гавань Порта и пролив Острова Синдиката
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // Береговая набережная (бетонный кант)
    g.strokeStyle = '#202838';
    g.lineWidth = 96;
    g.beginPath();
    RIVER_PTS.forEach((p, idx) => idx ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.stroke();

    // Водная гладь реки
    const waterGrad = g.createLinearGradient(0, 1000, WORLD_W, 1500);
    waterGrad.addColorStop(0, '#09111c');
    waterGrad.addColorStop(0.5, '#07101b');
    waterGrad.addColorStop(1, '#060c15');
    g.strokeStyle = waterGrad;
    g.lineWidth = 82;
    g.stroke();

    // Гавань Юго-Востока и пролив вокруг острова Синдиката
    g.fillStyle = '#070f1a';
    g.beginPath();
    g.moveTo(1640, 1420);
    g.lineTo(1920, 1180);
    g.lineTo(1960, 790);
    g.lineTo(2400, 740);
    g.lineTo(2400, 1650);
    g.lineTo(1640, 1650);
    g.closePath();
    g.fill();

    // Глубинные линии воды
    g.strokeStyle = 'rgba(72, 130, 185, 0.11)';
    g.lineWidth = 1.4;
    g.beginPath();
    RIVER_PTS.forEach((p, idx) => idx ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.stroke();

    // Остров Синдиката (суша в воде)
    g.fillStyle = '#121620';
    g.strokeStyle = '#2b3448';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(2025, 895);
    g.lineTo(2195, 835);
    g.lineTo(2320, 945);
    g.lineTo(2275, 1125);
    g.lineTo(2075, 1140);
    g.lineTo(2005, 1020);
    g.closePath();
    g.fill();
    g.stroke();

    // Портовые причалы и сухогруз в гавани
    g.fillStyle = '#1a202c';
    g.strokeStyle = '#2d374c';
    g.lineWidth = 2;
    for (let p = 0; p < 3; p++) {
      g.fillRect(1660 + p * 82, 1350 + p * 22, 46, 125);
      g.strokeRect(1660 + p * 82, 1350 + p * 22, 46, 125);
    }
    // Силуэт грузового судна у причала
    g.save();
    g.translate(1925, 1465);
    g.rotate(-0.32);
    g.fillStyle = '#262d3c';
    g.beginPath();
    g.moveTo(-75, -18); g.lineTo(52, -18); g.lineTo(80, 0); g.lineTo(52, 18); g.lineTo(-75, 18); g.closePath();
    g.fill();
    g.strokeStyle = '#475573'; g.lineWidth = 1.5; g.stroke();
    // Контейнеры на палубе
    const shipCols = ['#8f2c38', '#2a5882', '#9e6b27', '#2b6e55'];
    for (let cx = -55; cx <= 25; cx += 20) {
      g.fillStyle = shipCols[Math.abs(cx) % shipCols.length];
      g.fillRect(cx, -11, 16, 10);
      g.fillStyle = shipCols[(Math.abs(cx) + 1) % shipCols.length];
      g.fillRect(cx, 1, 16, 10);
    }
    g.restore();
    g.restore();

    // 3. Второстепенная уличная сетка внутри кварталов (для масштаба города)
    g.strokeStyle = '#161b26';
    g.lineWidth = 6;
    for (let x = 220; x < 2240; x += 110) {
      for (let y = 260; y < 1500; y += 110) {
        if (h2(x, y) > 0.62) continue;
        if (nearAnyRoadOrWater(x + 40, y + 40)) continue;
        g.beginPath();
        g.moveTo(x, y); g.lineTo(x + 95, y);
        g.moveTo(x, y); g.lineTo(x, y + 95);
        g.stroke();
      }
    }

    // 4. Железнодорожная ветка (Промзона -> Подполье -> Порт)
    const railPts = [[120, 910], [480, 990], [820, 1220], [1260, 1380], [1740, 1345]];
    g.save();
    g.strokeStyle = '#272f40';
    g.lineWidth = 7;
    g.beginPath();
    railPts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.stroke();
    g.strokeStyle = '#48546e';
    g.lineWidth = 2;
    g.setLineDash([4, 6]);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    // 5. Главная дорожная сеть (Артерии + Кольцевая магистраль)
    function drawRoad(pts, w, closed, isHighway) {
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // Бордюр / откос
      g.strokeStyle = '#07090e';
      g.lineWidth = w + 8;
      g.beginPath();
      pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
      if (closed) g.closePath();
      g.stroke();
      // Асфальтовое полотно
      g.strokeStyle = isHighway ? '#232936' : '#1d222e';
      g.lineWidth = w;
      g.stroke();
      // Боковые линии
      g.strokeStyle = 'rgba(215, 224, 240, 0.14)';
      g.lineWidth = w - 4;
      g.stroke();
      g.strokeStyle = isHighway ? '#202633' : '#1b202b';
      g.lineWidth = w - 7;
      g.stroke();
      // Осевая разметка
      g.strokeStyle = isHighway ? 'rgba(217, 154, 56, 0.45)' : 'rgba(210, 220, 238, 0.24)';
      g.lineWidth = isHighway ? 2.2 : 1.4;
      g.setLineDash(isHighway ? [] : [12, 12]);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    for (const r of ARTERIAL_ROADS) drawRoad(r, 18, false, false);
    drawRoad(RING_HIGHWAY, 26, true, true);

    // 6. Мосты поверх реки (с пилонами и опорами)
    for (const br of BRIDGES) {
      const ang = Math.atan2(br.y2 - br.y1, br.x2 - br.x1);
      const len = Math.hypot(br.x2 - br.x1, br.y2 - br.y1);
      g.save();
      g.translate((br.x1 + br.x2) / 2, (br.y1 + br.y2) / 2);
      g.rotate(ang);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(-len / 2 - 4, -br.w / 2 + 5, len + 8, br.w + 4);
      g.fillStyle = '#283040';
      g.fillRect(-len / 2, -br.w / 2, len, br.w);
      g.strokeStyle = '#536280';
      g.lineWidth = 2.5;
      g.strokeRect(-len / 2, -br.w / 2, len, br.w);
      // Разметка моста
      g.strokeStyle = 'rgba(217,154,56,0.55)';
      g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2, 0); g.stroke();
      // Пилоны
      g.fillStyle = '#7c8ba8';
      for (const px of [-len * 0.28, len * 0.28]) {
        g.fillRect(px - 3, -br.w / 2 - 4, 6, 6);
        g.fillRect(px - 3, br.w / 2 - 2, 6, 6);
      }
      g.restore();
    }

    // 7. Плотная 2.5D-застройка (здания, башни, цеха, контейнеры, деревья)
    const step = lowQ ? 48 : 34;
    for (let gx = 120; gx < WORLD_W - 100; gx += step) {
      for (let gy = 140; gy < WORLD_H - 100; gy += step) {
        const rnd = h2(gx, gy);
        const px = gx + (h2(gx + 7, gy) - 0.5) * 18;
        const py = gy + (h2(gx, gy + 13) - 0.5) * 18;
        if (nearAnyRoadOrWater(px, py)) continue;

        // Определяем ближайший район для стиля застройки
        let bestZ = MAP_ZONES[0], bestD = 1e9;
        for (const z of MAP_ZONES) {
          const dd = Math.hypot(px - z.x, py - z.y);
          if (dd < bestD) { bestD = dd; bestZ = z; }
        }
        if (bestD > bestZ.r * 1.45) {
          // За городом — редкие деревья
          if (rnd < 0.34) {
            g.fillStyle = bestZ.style === 'alpine' ? '#1e2c30' : '#14221b';
            g.beginPath();
            g.arc(px, py, 5 + rnd * 12, 0, Math.PI * 2);
            g.fill();
          }
          continue;
        }

        if (bestZ.style === 'airfield') continue;

        if (bestZ.style === 'alpine' || bestZ.style === 'hills') {
          if (rnd < 0.55) {
            // Хвойный лес / холмистая зелень
            g.fillStyle = bestZ.style === 'alpine' ? '#1c2b33' : '#15251d';
            g.beginPath(); g.arc(px, py, 6 + rnd * 8, 0, Math.PI * 2); g.fill();
            if (bestZ.style === 'alpine' && rnd < 0.25) {
              g.fillStyle = 'rgba(200, 220, 240, 0.22)';
              g.beginPath(); g.arc(px - 1, py - 1, 3.5, 0, Math.PI * 2); g.fill();
            }
          } else if (rnd > 0.78) {
            // Коттеджи / виллы
            drawBuilding25D(g, px, py, 16 + (rnd * 10), 12 + (rnd * 8), 5, '#252c3b', '#394359', false);
          }
          continue;
        }

        if (bestZ.style === 'port') {
          if (rnd < 0.58) {
            // Штабели морских контейнеров
            const cols = ['#7a2531', '#234c73', '#855821', '#225946', '#3a4254'];
            g.fillStyle = 'rgba(0,0,0,0.45)';
            g.fillRect(px - 10 + 3, py - 5 + 3, 22, 10);
            g.fillStyle = cols[Math.floor(rnd * 17) % cols.length];
            g.fillRect(px - 10, py - 5, 22, 10);
            g.strokeStyle = 'rgba(255,255,255,0.12)';
            g.lineWidth = 0.8;
            g.strokeRect(px - 10, py - 5, 22, 10);
          } else if (rnd > 0.78) {
            drawBuilding25D(g, px, py, 34, 18, 7, '#1e2432', '#313b52', false);
          }
          continue;
        }

        if (bestZ.style === 'industrial' || bestZ.style === 'steelworks') {
          if (rnd > 0.45) {
            const bw = 24 + h2(px, py + 3) * 24;
            const bh = 16 + h2(px + 5, py) * 18;
            drawBuilding25D(g, px, py, bw, bh, 8, '#1d222e', '#323a4d', false);
            // Трубы / силосы
            if (rnd > 0.84) {
              g.fillStyle = '#2d3547';
              g.beginPath(); g.arc(px + bw * 0.25, py, 5, 0, Math.PI * 2); g.fill();
              g.strokeStyle = '#c94552'; g.lineWidth = 1; g.stroke();
            }
          }
          continue;
        }

        if (bestZ.style === 'downtown' || bestZ.style === 'financial') {
          if (rnd > 0.26) {
            const bw = 18 + h2(px + 2, py) * 20;
            const bh = 16 + h2(px, py + 9) * 18;
            const height = bestZ.style === 'financial' ? 12 + rnd * 14 : 8 + rnd * 11;
            const roof = bestZ.style === 'financial' ? '#243045' : '#202636';
            const edge = bestZ.style === 'financial' ? '#49638c' : '#3a455e';
            drawBuilding25D(g, px, py, bw, bh, height, roof, edge, rnd > 0.72);
          }
          continue;
        }

        // Спальник / Подполье / Набережная / Остров
        if (rnd > 0.36) {
          const bw = 18 + h2(px, py + 2) * 22;
          const bh = 11 + h2(px + 4, py) * 12;
          const hgt = bestZ.style === 'fortress' ? 11 : 6 + rnd * 6;
          drawBuilding25D(g, px, py, bw, bh, hgt, '#1c212e', '#313a4f', rnd > 0.82);
        }
      }
    }

    // 8. Уличные фонари вдоль кольцевой и проспектов (тёплые точки света)
    if (!lowQ) {
      for (let i = 0; i < 64; i++) {
        const pt = samplePolyline(RING_HIGHWAY, i / 64, true);
        const nx = -Math.sin(pt.ang) * 16, ny = Math.cos(pt.ang) * 16;
        g.fillStyle = 'rgba(232, 178, 84, 0.16)';
        g.beginPath(); g.arc(pt.x + nx, pt.y + ny, 8, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255, 214, 138, 0.75)';
        g.fillRect(pt.x + nx - 1, pt.y + ny - 1, 2, 2);
      }
    }

    // 9. Названия районов на карте (вписанные в ландшафт)
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const z of MAP_ZONES) {
      g.font = '800 18px "JetBrains Mono", monospace';
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.fillText(z.name, z.x, z.y + z.r * 0.52);
    }

    g.restore();
  }

  function drawBuilding25D(g, cx, cy, w, h, extrude, roofCol, strokeCol, lit) {
    const x = cx - w / 2, y = cy - h / 2;
    // Тень на земле
    g.fillStyle = 'rgba(0,0,0,0.52)';
    g.fillRect(x + 4, y + 5, w + 2, h + 2);
    // Стена экструзии (2.5D фасад)
    g.fillStyle = '#131722';
    g.fillRect(x, y - extrude * 0.55, w, h + extrude * 0.55);
    // Крыша (смещена вверх)
    const ry = y - extrude * 0.55;
    g.fillStyle = roofCol;
    g.fillRect(x, ry, w, h);
    g.strokeStyle = strokeCol;
    g.lineWidth = 1;
    g.strokeRect(x, ry, w, h);
    // Детали на крыше (вентблоки / техэтаж)
    if (w > 22 && h > 16) {
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x + 4, ry + 4, w - 8, h - 8);
      g.fillStyle = 'rgba(130, 150, 185, 0.16)';
      g.fillRect(x + 6, ry + 5, Math.min(8, w * 0.25), Math.min(6, h * 0.25));
    }
    // Редкие тёплые огни окон / крыши
    if (lit) {
      g.fillStyle = 'rgba(235, 182, 92, 0.45)';
      g.fillRect(x + 3, y + h - 2, Math.max(3, w * 0.22), 2);
      g.fillRect(x + w - 7, y + h - 2, 4, 2);
    }
  }

  // ===== АРХИТЕКТУРНЫЕ ПОСТРОЙКИ ДЛЯ ТОЧЕК ИНТЕРЕСА (ВМЕСТО КРУЖКОВ) =====
  function drawLandmarkArchitecture(g, p, isSel, t) {
    g.save();
    g.translate(p.x, p.y);

    // Платформа/основание здания
    if (p.kind === 'garage') {
      // Асфальтовая площадка перед гаражом
      g.fillStyle = '#1b202c';
      g.fillRect(-30, -20, 60, 44);
      g.strokeStyle = '#d99a38';
      g.lineWidth = isSel ? 2.4 : 1.3;
      g.strokeRect(-30, -20, 60, 44);
      // Тёплый свет из открытых ворот
      const gr = g.createLinearGradient(0, 4, 0, 24);
      gr.addColorStop(0, 'rgba(235, 168, 56, 0.55)');
      gr.addColorStop(1, 'rgba(235, 168, 56, 0)');
      g.fillStyle = gr;
      g.fillRect(-16, 4, 32, 18);
      // Корпус гаража с двускатной крышей
      g.fillStyle = '#293142';
      g.fillRect(-26, -18, 52, 24);
      g.fillStyle = '#364157';
      g.fillRect(-26, -18, 52, 11);
      g.strokeStyle = '#d99a38';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-26, -7); g.lineTo(26, -7); g.stroke();
      // Пиктограмма гаечного ключа / бокса
      g.fillStyle = '#f0c46c';
      g.font = '800 9px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.fillText('GARAGE', 0, -9);
    } else if (p.kind === 'gas') {
      // Подъездная площадка АЗС
      g.fillStyle = '#1a1f2b';
      g.fillRect(-24, -15, 48, 30);
      // Островки колонок
      g.fillStyle = '#e8ecf4';
      g.fillRect(-14, -3, 7, 4);
      g.fillRect(7, -3, 7, 4);
      // Навес АЗС с багровой полосой
      g.fillStyle = '#252d3e';
      g.fillRect(-22, -14, 44, 18);
      g.fillStyle = '#c93446';
      g.fillRect(-22, -14, 44, 4);
      g.strokeStyle = isSel ? '#fff' : '#e05252';
      g.lineWidth = isSel ? 2 : 1.1;
      g.strokeRect(-22, -14, 44, 18);
      // Стела цены
      g.fillStyle = '#c93446';
      g.fillRect(20, 6, 6, 10);
      g.fillStyle = '#fff';
      g.font = '800 8px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.fillText('АЗС', 0, -2);
    } else if (p.kind === 'shop') {
      // Стеклянный павильон автосалона
      g.fillStyle = '#172233';
      g.fillRect(-30, -20, 60, 38);
      g.fillStyle = '#233b5c';
      g.fillRect(-26, -16, 52, 28);
      // Блики на стеклянной крыше
      g.strokeStyle = 'rgba(130, 195, 255, 0.45)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-22, 10); g.lineTo(-4, -14);
      g.moveTo(-6, 10); g.lineTo(12, -14);
      g.moveTo(10, 10); g.lineTo(24, -10);
      g.stroke();
      g.strokeStyle = isSel ? '#fff' : '#4aa3f0';
      g.lineWidth = isSel ? 2.4 : 1.4;
      g.strokeRect(-26, -16, 52, 28);
      g.fillStyle = '#bfe0ff';
      g.font = '800 8.5px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.fillText('AUTO', 0, 2);
    } else if (p.kind === 'port') {
      // Портовый терминал с контейнерами и краном
      g.fillStyle = '#1b232e';
      g.fillRect(-32, -20, 64, 40);
      g.fillStyle = '#8c2d3a'; g.fillRect(-26, -14, 18, 9);
      g.fillStyle = '#2a6085'; g.fillRect(-26, -2, 18, 9);
      g.fillStyle = '#996c28'; g.fillRect(-4, -14, 18, 9);
      g.fillStyle = '#266b58'; g.fillRect(-4, -2, 18, 9);
      // Портальный кран (балка)
      g.fillStyle = '#d99a38';
      g.fillRect(16, -18, 8, 36);
      g.fillRect(-28, 9, 54, 5);
      g.strokeStyle = isSel ? '#fff' : '#38b5a0';
      g.lineWidth = isSel ? 2.2 : 1.2;
      g.strokeRect(-32, -20, 64, 40);
    } else if (p.kind === 'scrapyard') {
      // Свалка + кран-манипулятор
      g.fillStyle = '#1e1c1a';
      g.fillRect(-28, -19, 56, 38);
      g.strokeStyle = '#c97836';
      g.setLineDash([5, 3]);
      g.lineWidth = isSel ? 2.2 : 1.3;
      g.strokeRect(-28, -19, 56, 38);
      g.setLineDash([]);
      // Ржавые кузова
      g.fillStyle = '#5e4334';
      g.fillRect(-21, -12, 14, 7);
      g.fillRect(-21, 1, 14, 7);
      g.fillStyle = '#483b36';
      g.fillRect(2, -11, 16, 8);
      // Стрела крана
      g.strokeStyle = '#d99a38';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(18, 12); g.lineTo(-2, -4); g.stroke();
    } else if (p.kind === 'pawnshop') {
      // Бункер подпольного ломбарда
      g.fillStyle = '#1c151a';
      g.fillRect(-25, -18, 50, 36);
      g.fillStyle = '#2d1c23';
      g.fillRect(-21, -14, 42, 28);
      g.strokeStyle = isSel ? '#fff' : '#c93446';
      g.lineWidth = isSel ? 2.4 : 1.5;
      g.strokeRect(-21, -14, 42, 28);
      g.fillStyle = '#e05252';
      g.font = '800 8.5px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.fillText('VAULT', 0, 2);
    } else if (p.kind === 'meetup') {
      // Ночная парковка с 4 машинами и конусами фар
      g.fillStyle = '#171a26';
      g.fillRect(-26, -18, 52, 36);
      g.strokeStyle = isSel ? '#fff' : '#b07cf5';
      g.lineWidth = isSel ? 2 : 1.2;
      g.strokeRect(-26, -18, 52, 36);
      const spots = [[-16, -9, 0.3], [16, -9, 2.8], [-16, 9, -0.3], [16, 9, -2.8]];
      for (const [sx, sy, sa] of spots) {
        g.save(); g.translate(sx, sy); g.rotate(sa);
        g.fillStyle = 'rgba(235, 215, 160, 0.24)';
        g.beginPath(); g.moveTo(5, -2); g.lineTo(19, -7); g.lineTo(19, 7); g.lineTo(5, 2); g.closePath(); g.fill();
        g.fillStyle = '#cfd6e4';
        g.fillRect(-6, -3, 12, 6);
        g.restore();
      }
    } else if (p.kind === 'online') {
      // Арена онлайн-драга (две полосы старта)
      g.fillStyle = '#162028';
      g.fillRect(-32, -16, 64, 32);
      g.strokeStyle = '#3fb977';
      g.lineWidth = isSel ? 2.4 : 1.4;
      g.strokeRect(-32, -16, 64, 32);
      g.fillStyle = '#253140';
      g.fillRect(-28, -11, 56, 9);
      g.fillRect(-28, 2, 56, 9);
      // Шашечка старта
      g.fillStyle = '#fff';
      for (let k = -11; k < 11; k += 4) g.fillRect(-16, k, 3, 2);
      // Стартовая ёлка
      const pulse = 0.55 + 0.45 * Math.sin(t * 5);
      g.fillStyle = `rgba(63, 185, 119, ${pulse})`;
      g.fillRect(-2, -13, 4, 26);
    } else if (p.kind === 'board') {
      // Щит «Доска легенд»
      g.fillStyle = '#222634';
      g.fillRect(-24, -12, 48, 18);
      g.strokeStyle = isSel ? '#fff' : '#e8ba4a';
      g.lineWidth = isSel ? 2.2 : 1.4;
      g.strokeRect(-24, -12, 48, 18);
      g.fillStyle = '#e8ba4a';
      g.font = '800 8px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.fillText('LEGENDS', 0, -1);
      g.fillStyle = '#6c778f';
      g.fillRect(-14, 6, 4, 8);
      g.fillRect(10, 6, 4, 8);
    } else {
      // Тактический угловой маркер (Сюжет / Босс / Заказ / Событие)
      const sz = isSel ? 17 : 14;
      g.fillStyle = 'rgba(10, 13, 20, 0.92)';
      g.strokeStyle = p.locked ? '#4b556b' : p.col;
      g.lineWidth = isSel ? 2.6 : 1.8;
      g.beginPath();
      g.moveTo(0, -sz); g.lineTo(sz, 0); g.lineTo(0, sz); g.lineTo(-sz, 0);
      g.closePath();
      g.fill();
      g.stroke();

      g.fillStyle = p.locked ? '#6e7a94' : '#ffffff';
      g.font = '800 10px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const glyph = p.kind === 'story' ? 'S' : (p.kind === 'boss' ? 'B' : (p.kind === 'order' ? '$' : '!'));
      g.fillText(glyph, 0, 0.5);
    }

    // Тактическая рамка выделения
    if (isSel) {
      const b = 34 + Math.sin(t * 6) * 2;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.8;
      const cLen = 8;
      g.beginPath();
      g.moveTo(-b, -b + cLen); g.lineTo(-b, -b); g.lineTo(-b + cLen, -b);
      g.moveTo(b - cLen, -b); g.lineTo(b, -b); g.lineTo(b, -b + cLen);
      g.moveTo(-b, b - cLen); g.lineTo(-b, b); g.lineTo(-b + cLen, b);
      g.moveTo(b - cLen, b); g.lineTo(b, b); g.lineTo(b, b - cLen);
      g.stroke();
    }

    // Компактная подпись при достаточном зуме или выделении
    if (cam.z >= 0.62 || isSel || p.kind === 'garage' || p.kind === 'online' || p.kind === 'story') {
      const label = p.shortLabel || p.title;
      g.font = '700 9.5px "JetBrains Mono", monospace';
      const tw = g.measureText(label).width + 10;
      const ly = (p.kind === 'story' || p.kind === 'boss' || p.kind === 'order') ? 24 : 29;
      g.fillStyle = 'rgba(9, 12, 18, 0.86)';
      g.fillRect(-tw / 2, ly - 7, tw, 14);
      g.strokeStyle = p.locked ? 'rgba(90,100,120,0.4)' : (p.col + '88');
      g.lineWidth = 1;
      g.strokeRect(-tw / 2, ly - 7, tw, 14);
      g.fillStyle = p.locked ? '#7c879e' : '#e8ecf4';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, 0, ly);
    }

    g.restore();
  }

  // ===== СБОРКА СПИСКА ТОЧЕК НА КАРТЕ =====
  function refreshPOIs() {
    const S = cb.getState ? cb.getState() : {};
    const DATA = window.NDData || {};
    const list = [];

    // 1. Постоянные архитектурные объекты
    for (const lm of LANDMARKS) {
      const d = getDistInfo(lm.dk);
      const locked = lm.kind !== 'garage' && lm.kind !== 'online' && lm.kind !== 'board' && !isDistrictUnlocked(d, S);
      list.push({ ...lm, locked, reqRep: d.rep || 0, shortLabel: lm.title.split(' ')[0] });
    }

    // 2. Текущий сюжетный эпизод
    const eps = DATA.STORY_EPISODES || [];
    const curEpIdx = S.storyEp || 0;
    if (curEpIdx < eps.length) {
      const ep = eps[curEpIdx];
      const dk = ep.race?.dk || 0;
      const z = MAP_ZONES[dk] || MAP_ZONES[0];
      list.push({
        id: 'poi_story', kind: 'story',
        x: z.x + 68, y: z.y - 54, dk,
        title: `СЮЖЕТ ${curEpIdx + 1}: ${ep.title}`,
        shortLabel: `СЮЖЕТ #${curEpIdx + 1}`,
        sub: `${z.name} · Награда ${window.ND?.fmt$ ? window.ND.fmt$(ep.pay) : ('$' + ep.pay)}`,
        col: '#ebb434',
        locked: (S.rep || 0) < (ep.reqRep || 0),
        reqRep: ep.reqRep || 0,
        storyEp: ep
      });
    }

    // 3. Ближайшие доступные боссы Чёрного Списка (до 5 на карте, чтобы не захламлять)
    const bosses = DATA.BOSSES || [];
    const activeBosses = bosses.filter(b => !(S.bossDef && S.bossDef[b.id])).slice(0, 5);
    activeBosses.forEach((b, idx) => {
      const z = MAP_ZONES[b.distIdx] || MAP_ZONES[0];
      const ang = (idx * 1.9) + 0.7;
      list.push({
        id: 'poi_boss_' + b.id, kind: 'boss',
        x: z.x + Math.cos(ang) * 78,
        y: z.y + Math.sin(ang) * 62,
        dk: b.distIdx || 0,
        title: `БОСС #${b.rank} ${b.name} «${b.nick}»`,
        shortLabel: `БОСС #${b.rank}`,
        sub: `${b.hp} л.с. · ${b.challenge || 'Дуэль'}`,
        col: '#c93446',
        locked: (S.rep || 0) < (b.repReq || 0),
        reqRep: b.repReq || 0,
        boss: b
      });
    });

    // 4. Активные заказы по районам (первые 4)
    const orders = (DATA.ORDER_POOL || []).slice(0, 4);
    orders.forEach((o, idx) => {
      const z = MAP_ZONES[o.dk] || MAP_ZONES[0];
      const ang = (idx * 2.2) - 1.1;
      list.push({
        id: 'poi_ord_' + o.id, kind: 'order',
        x: z.x + Math.cos(ang) * 92,
        y: z.y + Math.sin(ang) * 70,
        dk: o.dk || 0,
        title: o.title,
        shortLabel: 'ЗАКАЗ',
        sub: `${o.route || z.name} · ${o.diff || ''}`,
        col: '#3fb977',
        locked: !isDistrictUnlocked(getDistInfo(o.dk || 0), S),
        reqRep: 0,
        order: o
      });
    });

    pois = list;
  }

  function passesFilter(p) {
    if (filter === 'all') return true;
    if (filter === 'story') return p.kind === 'story' || p.kind === 'boss';
    if (filter === 'boss') return p.kind === 'boss';
    if (filter === 'order') return p.kind === 'order' || p.kind === 'scrapyard' || p.kind === 'pawnshop';
    if (filter === 'online') return p.kind === 'online' || p.kind === 'meetup' || p.kind === 'board';
    if (filter === 'garage') return p.kind === 'garage' || p.kind === 'shop' || p.kind === 'port' || p.kind === 'gas';
    return true;
  }

  // ===== КООРДИНАТЫ ЭКРАН <-> МИР =====
  function screenToWorld(sx, sy) {
    const r = cv.getBoundingClientRect();
    const cx = r.width / 2, cy = r.height / 2;
    return {
      x: cam.x + (sx - r.left - cx) / cam.z,
      y: cam.y + (sy - r.top - cy) / cam.z
    };
  }

  function clampCam() {
    cam.tz = Math.max(0.38, Math.min(2.2, cam.tz));
    cam.z = Math.max(0.38, Math.min(2.2, cam.z));
    cam.tx = Math.max(120, Math.min(WORLD_W - 120, cam.tx));
    cam.ty = Math.max(120, Math.min(WORLD_H - 120, cam.ty));
  }

  // ===== РЕНДЕР КАДРА КАРТЫ =====
  function render() {
    if (!active || !cv || !ctx) return;
    const dpr = Math.min(lowQ ? 1 : 2, window.devicePixelRatio || 1);
    const rw = cv.clientWidth || window.innerWidth;
    const rh = cv.clientHeight || window.innerHeight;
    if (cv.width !== Math.round(rw * dpr) || cv.height !== Math.round(rh * dpr)) {
      cv.width = Math.round(rw * dpr);
      cv.height = Math.round(rh * dpr);
    }

    // Плавная интерполяция камеры и инерция
    cam.tx += cam.vx;
    cam.ty += cam.vy;
    cam.vx *= 0.88;
    cam.vy *= 0.88;
    clampCam();
    cam.x += (cam.tx - cam.x) * 0.22;
    cam.y += (cam.ty - cam.y) * 0.22;
    cam.z += (cam.tz - cam.z) * 0.22;

    const g = ctx;
    const S = cb.getState ? cb.getState() : {};
    const ost = cb.getOnline ? cb.getOnline() : { players: [], byLoc: {} };
    const t = animT;

    g.save();
    g.scale(dpr, dpr);
    g.fillStyle = '#070a10';
    g.fillRect(0, 0, rw, rh);

    g.translate(rw / 2, rh / 2);
    g.scale(cam.z, cam.z);
    g.translate(-cam.x, -cam.y);

    // 1. Запечённая реалистичная подложка мира
    if (bgCv) g.drawImage(bgCv, 0, 0, WORLD_W, WORLD_H);

    // 2. Границы районов, туман войны, Король Улицы и Клановая война
    const warDistrict = Math.floor(Date.now() / 3600000) % MAP_ZONES.length;
    const isPurge = (new Date().getHours() % 4 === 0) && new Date().getMinutes() < 20;

    for (const z of MAP_ZONES) {
      const d = getDistInfo(z.dk);
      const unlocked = isDistrictUnlocked(d, S);
      const isWar = z.dk === warDistrict;
      const isSelDist = selObj && selObj.type === 'dist' && selObj.dk === z.dk;

      // Тактический контур сектора
      g.save();
      g.beginPath();
      g.arc(z.x, z.y, z.r, 0, Math.PI * 2);
      if (!unlocked) {
        // Реалистичный тёмный туман закрытого сектора
        const fog = g.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
        fog.addColorStop(0, 'rgba(7, 10, 16, 0.80)');
        fog.addColorStop(1, 'rgba(7, 10, 16, 0.35)');
        g.fillStyle = fog;
        g.fill();
        g.strokeStyle = 'rgba(110, 125, 155, 0.22)';
        g.setLineDash([8, 6]);
        g.lineWidth = 1.5;
        g.stroke();
        g.setLineDash([]);
      } else {
        if (isSelDist || isWar) {
          g.fillStyle = isWar ? `rgba(201, 52, 70, ${0.06 + 0.04 * Math.sin(t * 3)})` : (d.col + '18');
          g.fill();
        }
        g.strokeStyle = isSelDist ? '#ffffff' : (isWar ? 'rgba(201, 52, 70, 0.55)' : (d.col + '38'));
        g.lineWidth = isSelDist ? 2.4 : 1.3;
        g.stroke();
      }

      // Табличка района + Король Улицы / онлайн в секторе
      const inLoc = ost.byLoc?.[z.dk] || 0;
      const kingName = ost.districtKings?.[z.dk]?.nick || (S.districtKings?.[z.dk]?.nick) || '';
      const badgeY = z.y - z.r * 0.62;

      g.font = '800 11px "JetBrains Mono", monospace';
      const titleTxt = unlocked ? d.n.toUpperCase() : 'СЕКТОР В ТУМАНЕ';
      const tw = Math.max(96, g.measureText(titleTxt).width + 20);
      g.fillStyle = 'rgba(9, 12, 19, 0.86)';
      g.fillRect(z.x - tw / 2, badgeY - 11, tw, 22);
      g.strokeStyle = unlocked ? (isWar ? '#c93446' : d.col) : '#3b465e';
      g.lineWidth = 1.2;
      g.strokeRect(z.x - tw / 2, badgeY - 11, tw, 22);

      g.fillStyle = unlocked ? '#eef2fa' : '#7c879e';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(titleTxt, z.x, badgeY);

      if (unlocked && (kingName || isWar || inLoc > 0)) {
        const subTxt = isWar ? '⚔ БИТВА КЛАНОВ' : (kingName ? `👑 ${kingName}` : `● ${inLoc} в сети`);
        g.font = '700 8.5px "JetBrains Mono", monospace';
        g.fillStyle = isWar ? '#ff6b78' : (kingName ? '#ebb434' : '#6ee0a0');
        g.fillText(subTxt, z.x, badgeY + 18);
      }
      g.restore();
    }

    // 3. Живой поток на кольцевой магистрали + Караван Синдиката
    if (!lowQ) {
      for (let i = 0; i < 14; i++) {
        const pt = samplePolyline(RING_HIGHWAY, (t * 0.014 + i / 14) % 1, true);
        g.fillStyle = i % 2 === 0 ? 'rgba(255, 226, 170, 0.55)' : 'rgba(220, 68, 78, 0.55)';
        g.fillRect(pt.x - 1.5, pt.y - 1.5, 3, 3);
      }
    }

    // Караван Синдиката (броневик + 2 эскорта движутся по кольцу)
    const convPos = samplePolyline(RING_HIGHWAY, (t * 0.022) % 1, true);
    g.save();
    g.translate(convPos.x, convPos.y);
    g.rotate(convPos.ang);
    g.fillStyle = 'rgba(201, 52, 70, 0.22)';
    g.beginPath(); g.arc(0, 0, 22 + Math.sin(t * 5) * 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1b1f2a';
    g.strokeStyle = '#d99a38';
    g.lineWidth = 1.6;
    g.fillRect(-13, -5, 26, 10);
    g.strokeRect(-13, -5, 26, 10);
    // Эскорт спереди и сзади
    g.fillStyle = '#c93446';
    g.fillRect(17, -3.5, 9, 7);
    g.fillRect(-26, -3.5, 9, 7);
    g.restore();
    if (cam.z >= 0.65) {
      g.font = '800 8.5px "JetBrains Mono", monospace';
      g.fillStyle = '#ebb434';
      g.textAlign = 'center';
      g.fillText('КАРАВАН СИНДИКАТА', convPos.x, convPos.y - 17);
    }

    // 4. GPS-линия маршрута от Гаража к выбранной точке
    if (selObj && selObj.x != null && selObj.y != null) {
      const gar = LANDMARKS[0];
      g.save();
      g.strokeStyle = 'rgba(217, 154, 56, 0.72)';
      g.lineWidth = 3;
      g.setLineDash([10, 7]);
      g.lineDashOffset = -t * 36;
      g.beginPath();
      g.moveTo(gar.x, gar.y);
      g.lineTo(selObj.x, selObj.y);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    // 5. Архитектурные POI (здания и маркеры)
    for (const p of pois) {
      if (!passesFilter(p)) continue;
      const isSel = selObj && selObj.type === 'poi' && selObj.id === p.id;
      drawLandmarkArchitecture(g, p, isSel, t);
    }

    // 6. Живые игроки в онлайне (с поддержкой «Охоты за головами»)
    const players = ost.players || [];
    players.forEach((pl, idx) => {
      const z = MAP_ZONES[pl.loc || 0] || MAP_ZONES[0];
      const ang = (idx * 2.399) + 0.4;
      const px = Number.isFinite(pl.mx) ? pl.mx : (z.x + Math.cos(ang) * (46 + (idx % 3) * 24));
      const py = Number.isFinite(pl.my) ? pl.my : (z.y + Math.sin(ang) * (36 + (idx % 3) * 20));
      pl._mapX = px;
      pl._mapY = py;

      const isMe = pl.id === ost.myId;
      const hasBounty = !!(pl.bounty && pl.bounty > 0);
      const isSelP = selObj && selObj.type === 'player' && selObj.id === pl.id;

      g.save();
      g.translate(px, py);

      if (hasBounty) {
        const pr = 16 + Math.sin(t * 7) * 4;
        g.strokeStyle = 'rgba(224, 62, 74, 0.85)';
        g.lineWidth = 2;
        g.beginPath(); g.arc(0, 0, pr, 0, Math.PI * 2); g.stroke();
      }

      // Мини-метка машины игрока
      g.fillStyle = isMe ? '#d99a38' : (hasBounty ? '#e03e4a' : '#4aa3f0');
      g.strokeStyle = isSelP ? '#ffffff' : '#0b0e14';
      g.lineWidth = isSelP ? 2.5 : 1.6;
      g.beginPath();
      g.moveTo(0, -10); g.lineTo(8, 7); g.lineTo(0, 3); g.lineTo(-8, 7);
      g.closePath();
      g.fill();
      g.stroke();

      if (cam.z >= 0.72 || isMe || hasBounty || isSelP) {
        const tag = (hasBounty ? '☠ ' : '') + (pl.nick || 'RACER');
        g.font = '700 9px "JetBrains Mono", monospace';
        const tw = g.measureText(tag).width + 8;
        g.fillStyle = 'rgba(8, 11, 18, 0.86)';
        g.fillRect(-tw / 2, 10, tw, 13);
        g.fillStyle = isMe ? '#ebb434' : (hasBounty ? '#ff6b78' : '#d6e6ff');
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(tag, 0, 16.5);
      }
      g.restore();
    });

    g.restore();

    // 7. Атмосферная виньетка + баннер «Судной ночи» поверх экрана
    g.save();
    g.scale(dpr, dpr);
    const vig = g.createRadialGradient(rw / 2, rh / 2, Math.min(rw, rh) * 0.35, rw / 2, rh / 2, Math.max(rw, rh) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, isPurge ? 'rgba(90, 12, 20, 0.42)' : 'rgba(4, 6, 10, 0.55)');
    g.fillStyle = vig;
    g.fillRect(0, 0, rw, rh);
    g.restore();
  }

  function tick() {
    rafId = requestAnimationFrame(tick);
    if (!active || document.hidden) return;
    animT += 0.016;
    render();
  }

  // ===== ОБРАБОТКА НАЖАТИЙ ПО КАРТЕ =====
  function handleTap(sx, sy) {
    const w = screenToWorld(sx, sy);
    const ost = cb.getOnline ? cb.getOnline() : { players: [] };
    const hitR = 32 / Math.max(0.55, cam.z);

    // 1. Сначала проверяем онлайн-игроков
    for (const pl of ost.players || []) {
      if (pl.id === ost.myId) continue;
      if (Math.hypot(w.x - (pl._mapX || 0), w.y - (pl._mapY || 0)) < hitR * 0.85) {
        selObj = { type: 'player', id: pl.id, x: pl._mapX, y: pl._mapY };
        cb.onSelectPlayer?.(pl);
        return;
      }
    }

    // 2. Затем архитектурные POI
    let bestP = null, bestD = hitR * 1.15;
    for (const p of pois) {
      if (!passesFilter(p)) continue;
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < bestD) { bestD = d; bestP = p; }
    }
    if (bestP) {
      selObj = { type: 'poi', id: bestP.id, x: bestP.x, y: bestP.y };
      cam.tx = bestP.x;
      cam.ty = bestP.y;
      cb.onSelectPOI?.(bestP);
      return;
    }

    // 3. Затем районы
    let bestZ = null, bestZD = 1e9;
    for (const z of MAP_ZONES) {
      const d = Math.hypot(w.x - z.x, w.y - z.y);
      if (d < z.r && d < bestZD) { bestZD = d; bestZ = z; }
    }
    if (bestZ) {
      selObj = { type: 'dist', dk: bestZ.dk, x: bestZ.x, y: bestZ.y };
      cam.tx = bestZ.x;
      cam.ty = bestZ.y;
      cb.onSelectDistrict?.(bestZ.dk, getDistInfo(bestZ.dk));
      return;
    }

    selObj = null;
    cb.onTapEmpty?.();
  }

  function bindEvents() {
    cv.addEventListener('pointerdown', e => {
      if (!active) return;
      cv.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        dragStart = { x: e.clientX, y: e.clientY, cx: cam.tx, cy: cam.ty };
        movedDist = 0;
        cam.vx = 0; cam.vy = 0;
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinchDist0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        pinchZ0 = cam.tz;
        dragStart = null;
      }
    });

    cv.addEventListener('pointermove', e => {
      if (!active || !ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId);
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (ptrs.size === 1 && dragStart) {
        movedDist += Math.hypot(dx, dy);
        cam.tx -= dx / cam.z;
        cam.ty -= dy / cam.z;
        cam.vx = (-dx / cam.z) * 0.45;
        cam.vy = (-dy / cam.z) * 0.45;
        clampCam();
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        cam.tz = pinchZ0 * (d / pinchDist0);
        clampCam();
      }
    });

    const onUp = e => {
      if (!ptrs.has(e.pointerId)) return;
      const wasSingle = ptrs.size === 1;
      ptrs.delete(e.pointerId);
      if (wasSingle && movedDist < 10 && active) handleTap(e.clientX, e.clientY);
      if (ptrs.size === 0) dragStart = null;
    };
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);

    cv.addEventListener('wheel', e => {
      if (!active) return;
      e.preventDefault();
      cam.tz *= e.deltaY < 0 ? 1.14 : 0.88;
      clampCam();
    }, { passive: false });
  }

  window.NDMap = {
    WORLD_W,
    WORLD_H,
    MAP_ZONES,
    LANDMARKS,
    isDistrictUnlocked,
    init(canvas, callbacks) {
      cv = canvas;
      if (!cv) return;
      ctx = cv.getContext('2d');
      cb = callbacks || {};
      buildBaseMap();
      refreshPOIs();
      bindEvents();
      if (!rafId) rafId = requestAnimationFrame(tick);
    },
    setActive(on) {
      active = !!on;
      if (active) render();
    },
    setLowQuality(low) {
      const next = !!low;
      if (next !== lowQ) {
        lowQ = next;
        if (cv) buildBaseMap();
      }
    },
    setFilter(f) {
      filter = f || 'all';
    },
    refreshPOIs,
    clearSelection() {
      selObj = null;
    },
    zoomBy(f) {
      cam.tz *= f;
      clampCam();
    },
    resetView() {
      cam.tx = 1150; cam.ty = 860; cam.tz = 0.72;
      selObj = null;
    },
    focusDistrict(dk, z = 1.05) {
      const zone = MAP_ZONES[dk] || MAP_ZONES[0];
      cam.tx = zone.x;
      cam.ty = zone.y;
      cam.tz = z;
      selObj = { type: 'dist', dk: zone.dk, x: zone.x, y: zone.y };
      clampCam();
    }
  };
})();
