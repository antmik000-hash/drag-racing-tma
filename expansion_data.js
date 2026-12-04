(() => {
  'use strict';

  const D = window.NDData;
  if (!D) return;
  D._expLoaded = true;

  // =========================================================================
  // 0. ПРОЗРАЧНЫЙ МОСТ WEBSOCKET (РАБОТАЕТ ПОВЕРХ СОЕДИНЕНИЯ online.js БЕЗ ДУБЛЕЙ)
  // =========================================================================
  if (!window.__ND_WS_HOOKED && typeof window.WebSocket === 'function') {
    window.__ND_WS_HOOKED = true;
    const OrigWS = window.WebSocket;
    const listeners = new Set();
    window.__ND_WS = null;
    window.__ND_WS_QUEUE = [];

    window.NDWsOn = fn => {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    };
    window.NDWsSend = obj => {
      try {
        const ws = window.__ND_WS;
        const raw = JSON.stringify(obj);
        if (ws && ws.readyState === 1) {
          ws.send(raw);
          return true;
        }
        if (window.__ND_WS_QUEUE.length < 24) window.__ND_WS_QUEUE.push(raw);
      } catch {}
      return false;
    };

    function WrappedWS(url, protocols) {
      const ws = protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
      if (typeof url === 'string' && (!window.ND_WS_URL || url.includes('onrender.com') || url === window.ND_WS_URL)) {
        window.__ND_WS = ws;
        ws.addEventListener('open', () => {
          while (window.__ND_WS_QUEUE.length && ws.readyState === 1) {
            try { ws.send(window.__ND_WS_QUEUE.shift()); } catch { break; }
          }
          for (const fn of listeners) { try { fn({ t: '__ws_open' }); } catch {} }
        });
        ws.addEventListener('message', ev => {
          let msg;
          try { msg = JSON.parse(ev.data); } catch { return; }
          if (!msg || !msg.t) return;
          for (const fn of listeners) { try { fn(msg); } catch {} }
        });
      }
      return ws;
    }
    WrappedWS.prototype = OrigWS.prototype;
    WrappedWS.CONNECTING = OrigWS.CONNECTING;
    WrappedWS.OPEN = OrigWS.OPEN;
    WrappedWS.CLOSING = OrigWS.CLOSING;
    WrappedWS.CLOSED = OrigWS.CLOSED;
    try { Object.setPrototypeOf(WrappedWS, OrigWS); } catch {}
    window.WebSocket = WrappedWS;
  }

  // Безлимитный гараж
  D.GARAGE_SLOT_BASE = 999;
  D.GARAGE_SLOT_MAX = 999;
  D.calcSlotCost = () => 0;

  // 3 новые машины + точная геометрия колёс для Nissan 350Z и новинок
  const NEW_CARS = [
    {
      id: 'nissan_350z',
      n: 'Nissan 350Z',
      hp: 306, w: 1465, pr: 245000, len: 4.31, t: 'a', g: 6,
      eng: 'v6', rpmMax: 7500, tb: false, drive: 'rwd', cls: 'B',
      cat: 'JDM',
      desc: 'Заднеприводное купе Z33 для дрифта и уличного драга.',
      matchRe: /350|z33|fairlady/i,
      wheelFix: { rx: 0.205, fx: 0.798, cy: 0.745, r: 0.081, lockAxle: true }
    },
    {
      id: 'nissan_gtr_r35',
      n: 'Nissan GT-R R35',
      hp: 600, w: 1740, pr: 1850000, len: 4.71, t: 's', g: 6,
      eng: 'v6', rpmMax: 7400, tb: true, drive: 'awd', cls: 'S',
      cat: 'JDM',
      desc: 'Легендарный «Годзилла» с полным приводом ATTESA и молниеносным стартом.',
      src: 'cars/custom/nissan_gtr.jpg',
      matchRe: /gt-?r\s*r?35/i,
      wheelFix: { rx: 0.196, fx: 0.817, cy: 0.755, r: 0.078, lockAxle: true }
    },
    {
      id: 'ferrari_812_sf',
      n: 'Ferrari 812 Superfast',
      hp: 800, w: 1525, pr: 6800000, len: 4.66, t: 'x', g: 7,
      eng: 'v12', rpmMax: 8900, tb: false, drive: 'rwd', cls: 'X',
      cat: 'SUP',
      desc: 'Атмосферный V12 на 8900 об/мин — итальянская пуля на длинной прямой.',
      src: 'cars/custom/ferrari_812.jpg',
      matchRe: /812\s*superfast/i,
      wheelFix: { rx: 0.201, fx: 0.801, cy: 0.760, r: 0.080, lockAxle: true }
    },
    {
      id: 'rr_phantom_viii',
      n: 'Rolls-Royce Phantom VIII',
      hp: 3400, w: 1480, pr: 5000000000, len: 5.76, t: 'x', g: 8,
      eng: 'v12', rpmMax: 9600, tb: true, drive: 'awd', cls: 'X',
      cat: 'SUP',
      isSpeedKing: true,
      hpCapOverride: 5600,
      topSpeedMul: 1.34,
      desc: 'Абсолютный король скорости за $5B. Секретный битурбо V12 и карбон-титановое шасси.',
      src: 'cars/custom/rr_phantom8.jpg',
      matchRe: /phantom\s*viii/i,
      wheelFix: { rx: 0.207, fx: 0.858, cy: 0.750, r: 0.071, lockAxle: true }
    }
  ];

  if (!Array.isArray(D.CARS)) D.CARS = [];
  if (!Array.isArray(D.ORD)) D.ORD = D.CARS.map((_, idx) => idx);
  if (!Array.isArray(D.CC)) D.CC = [];

  for (const nc of NEW_CARS) {
    const exists = D.CARS.findIndex(c => c && (
      c.id === nc.id || c.n === nc.n ||
      (nc.matchRe && (nc.matchRe.test(c.n || '') || nc.matchRe.test(c.src || '')))
    ));
    if (exists >= 0) {
      const keepSrc = D.CARS[exists].src;
      Object.assign(D.CARS[exists], nc.src ? nc : { wheelFix: nc.wheelFix });
      if (!nc.src && keepSrc) D.CARS[exists].src = keepSrc;
      if (!D.CC[exists]) D.CC[exists] = nc.cat;
    } else if (nc.src) {
      const idx = D.CARS.length;
      D.CARS.push(nc);
      D.CC[idx] = nc.cat;
      D.ORD.push(idx);
    }
  }
  D.ORD.sort((a, b) => (D.CARS[a]?.pr || 0) - (D.CARS[b]?.pr || 0));

  function resolveUgBonusHp(u) {
    if (!u) return 0;
    if (typeof u._ugBonusHp === 'number') return u._ugBonusHp;
    const stMap = window.ND?.S?.st;
    if (stMap && typeof stMap === 'object') {
      for (const k in stMap) {
        const q = stMap[k];
        if (q && q.u === u) {
          const val = Math.max(0, Number(q.ugBonusHp) || 0);
          try { Object.defineProperty(u, '_ugBonusHp', { value: val, writable: true, enumerable: false, configurable: true }); } catch {}
          return val;
        }
      }
    }
    return 0;
  }

  const origCalcHp = D.calcRealisticHp;
  D.calcRealisticHp = (baseHp, u, swapId = 0, cls = 'D', turboHp = 100) => {
    const ugAdd = resolveUgBonusHp(u);
    const isPhantom = baseHp >= 3000;
    let baseRes;
    if (!isPhantom && typeof origCalcHp === 'function') {
      baseRes = origCalcHp(baseHp, u, swapId, cls, turboHp);
    } else {
      const sw = (D.ENGINE_SWAPS || [])[swapId] || { addHp: 0 };
      const lvEng = u?.[0] || 0;
      const lvTrb = u?.[1] || 0;
      const tbHealth = Math.max(0.65, Math.min(1, (turboHp ?? 100) / 100));
      const raw = (baseHp + (sw.addHp || 0)) * (1 + 0.032 * lvEng + 0.036 * lvTrb * tbHealth);
      const cap = isPhantom ? 5600 : Math.max(Math.round(baseHp * 1.48), (D.CLASS_HP_CAP?.[cls] || 650));
      baseRes = Math.round(Math.min(cap, raw));
    }
    return Math.round(baseRes + ugAdd);
  };

  const WHEEL_FIX_PATTERNS = [
    { re: /350|z33|fairlady/i, fix: { rx: 0.205, fx: 0.798, cy: 0.745, r: 0.081, lockAxle: true } },
    { re: /gt-?r\s*r?35/i,     fix: { rx: 0.196, fx: 0.817, cy: 0.755, r: 0.078, lockAxle: true } },
    { re: /812\s*superfast/i,  fix: { rx: 0.201, fx: 0.801, cy: 0.760, r: 0.080, lockAxle: true } },
    { re: /phantom\s*viii/i,   fix: { rx: 0.207, fx: 0.858, cy: 0.750, r: 0.071, lockAxle: true } }
  ];

  D.CARS.forEach(c => {
    if (!c || c.wheelFix) return;
    const hit = WHEEL_FIX_PATTERNS.find(p => p.re.test(c.n || '') || p.re.test(c.src || ''));
    if (hit) c.wheelFix = { ...hit.fix };
  });

  D.getWheelFix = carIdx => {
    const c = D.CARS[carIdx];
    if (!c) return null;
    if (c.wheelFix) return c.wheelFix;
    const hit = WHEEL_FIX_PATTERNS.find(p => p.re.test(c.n || '') || p.re.test(c.src || ''));
    return hit ? hit.fix : null;
  };

  // Держим D.DIST совместимым с 0..7, чтобы драг и рендер трасс никогда не падали
  D.EXP = {
    CLIENT_ORDERS: [
      { id: 'co_drift_dark', client: 'Артём «Боком»', car: 'Nissan 350Z', task: 'Жёсткая подвеска (8+), шины ур.3+.', req: { stiffMin: 8, tireLv: 3 }, pay: 28000, rep: 18 },
      { id: 'co_sleeper',    client: 'Виктор из Промзоны', car: 'Слипер', task: 'Мотор ур.5+, без спойлера, сток диски.', req: { engLv: 5, noWing: true, stockRim: true }, pay: 36000, rep: 24 },
      { id: 'co_drag_launch',client: 'Макс «Стрип»', car: 'Nissan GT-R R35', task: 'Главная пара 4.10+, сцепление ур.4+, N2O.', req: { fdMin: 4.1, cltLv: 4, n2oLv: 1 }, pay: 62000, rep: 32 },
      { id: 'co_vip_clean',  client: 'Инвестор Сити', car: 'Ferrari 812', task: 'Установлен винил, шины и турбина 95%+.', req: { vinyl: true, fullMaint: true }, pay: 95000, rep: 45 }
    ],
    MEETUPS: [
      { id: 'mt_embank', name: 'Сходка у Порта',     dk: 3, minPi: 180, pot: 45000,  reward: 'Банк $45K', desc: 'Ночная дуэль на банк.' },
      { id: 'mt_air',    name: 'Ночная Взлётка 804м', dk: 7, minPi: 420, pot: 140000, reward: 'Банк $140K', desc: 'Заезд на максимальную скорость.' },
      { id: 'mt_under',  name: 'Закрытый клуб',       dk: 4, minPi: 750, pot: 380000, reward: 'Банк $380K', desc: 'Элитная сходка с риском облавы.' }
    ],
    STEALTH_CFG: { engineOffCoolMul: 2.8, shadowZoneCoolMul: 3.2 },
    WEATHER_TRAPS: [
      { id: 'w_clear',  name: 'Сухой асфальт',      gripMul: 1.00, bonusMul: 1.00 },
      { id: 'w_rain',   name: 'Ливень',             gripMul: 0.82, bonusMul: 1.30 },
      { id: 'w_ice',    name: 'Гололёд',            gripMul: 0.72, bonusMul: 1.45 },
      { id: 'w_fog',    name: 'Густой туман',       gripMul: 0.94, bonusMul: 1.25 }
    ],
    STREET_DUEL_CFG: { dist: 280, minBet: 2500, maxBet: 75000, cooldownSec: 20 },
    SEASON_CONTRACTS: [
      { id: 'sc_0', dk: 0, title: 'Хозяин Центра',      goals: { drag: 3, jobs: 2 }, prize: 65000,  rewardTag: 'Скидка 15% на свапы' },
      { id: 'sc_1', dk: 1, title: 'Железо Промзоны',    goals: { drag: 4, jobs: 3 }, prize: 110000, rewardTag: 'Деталь со свалки' },
      { id: 'sc_3', dk: 3, title: 'Контрабандист Доков',goals: { drag: 5, jobs: 3 }, prize: 220000, rewardTag: 'Контейнер Порта' },
      { id: 'sc_6', dk: 6, title: 'Тень Бизнес-Сити',   goals: { drag: 6, jobs: 4 }, prize: 650000, rewardTag: 'Эксклюзивный винил' }
    ],
    TELEMETRY_CFG: { idealShiftLow: 0.84, idealShiftHigh: 0.97 },
    HEIST_TARGETS: [
      { id: 'h_gtr',     name: 'Заказной Nissan GT-R',      dk: 3, time: 75, jammerPulse: 16, pay: 95000 },
      { id: 'h_ferrari', name: 'Контрабандная Ferrari 812', dk: 1, time: 70, jammerPulse: 15, pay: 185000 },
      { id: 'h_phantom', name: 'Бронированный Phantom VIP', dk: 6, time: 85, jammerPulse: 14, pay: 420000 }
    ],
    PROJECT_CARS: [
      {
        id: 'proj_silvia', name: 'Project S15 Rust-Spec', baseCost: 18000, rewardCarMatch: /silvia|s15|240sx|350/i,
        partsNeeded: ['Блок цилиндров', 'Кованая поршневая', 'КПП Getrag 6MT', 'Винтовая подвеска', 'Турбокит Garrett', 'Каркас и стёкла'],
        partCost: 22000, bonusDesc: 'Собери 6 узлов — машина попадёт в гараж уже заряженной.'
      },
      {
        id: 'proj_skyline', name: 'Project R34 Junkyard GT', baseCost: 65000, rewardCarMatch: /skyline|r34|gt-?r/i,
        partsNeeded: ['Блок RB26DETT', 'Твин-турбо коллектор', 'Секвентальная КПП', 'Слики Drag-Pro', 'Топливная рейка', 'Карбоновый капот'],
        partCost: 58000, bonusDesc: 'Культовый корч с нуля с топовой начинкой.'
      }
    ],
    OVERBOOST_CFG: { powerMul: 1.24, heatRate: 0.46, coolRate: 0.36, dangerThreshold: 0.80, blowThreshold: 1.00, blowSpeedCut: 0.65, blowTurboDmg: 40 },
    TOURNAMENTS: [
      { id: 'trn_4_low',  name: 'Ночной Кубок (4 игрока)',    size: 4, buyIn: 15000,  clsMax: 'B', potMul: 3.6 },
      { id: 'trn_4_pro',  name: 'Про-Сетка (4 игрока)',       size: 4, buyIn: 120000, clsMax: 'S', potMul: 3.7 },
      { id: 'trn_8_king', name: 'Гран-При Города (8 игроков)',size: 8, buyIn: 500000, clsMax: 'X', potMul: 7.4 }
    ],
    PAWN_CFG: { loanRatio: 0.60, interestRatio: 0.15, durationHours: 24 },
    SURFACE_META: {
      'асфальт':           { idealStiff: [6, 9], idealFd: [3.6, 4.1], bonus: 1.05, hint: 'Подвеска 6–9, пара 3.6–4.1' },
      'клейкий стрип':     { idealStiff: [8, 10], idealFd: [3.9, 4.5], bonus: 1.08, hint: 'Подвеска 8–10, пара 3.9–4.5' },
      'влажный асфальт':   { idealStiff: [3, 6], idealFd: [3.1, 3.6], bonus: 1.07, hint: 'Подвеска 3–6, пара 3.1–3.6' },
      'бетон/лужи':        { idealStiff: [3, 6], idealFd: [3.1, 3.6], bonus: 1.07, hint: 'Подвеска 3–6, длинная пара' },
      'бетон/кочки':       { idealStiff: [2, 5], idealFd: [3.4, 3.9], bonus: 1.08, hint: 'Подвеска 2–5 против кочек' },
      'снег/лёд':          { idealStiff: [1, 4], idealFd: [2.9, 3.4], bonus: 1.10, hint: 'Подвеска 1–4, пара 2.9–3.4' }
    },
    SERIAL_PARTS: [
      { id: 'sp_garrett', name: 'Турбина Garrett-X',     u: 1, maxEdition: 10, bonusPct: 4, pr: 240000, col: '#e8ba4a' },
      { id: 'sp_2jz',     name: 'Кованый блок 2JZ-Pro',  u: 0, maxEdition: 5,  bonusPct: 5, pr: 480000, col: '#e05252' },
      { id: 'sp_slicks',  name: 'Слики Hoosier Drag-S',  u: 2, maxEdition: 12, bonusPct: 4, pr: 190000, col: '#b08ef7' },
      { id: 'sp_seq',     name: 'Секвентальная КПП Hol', u: 6, maxEdition: 8,  bonusPct: 4, pr: 320000, col: '#4aa3f0' }
    ],
    VIP_ESCORTS: [
      { id: 'vip_witness', title: 'VIP-Эскорт: Свидетель', dk: 0, armor: 100, ambushes: 2, pay: 58000 },
      { id: 'vip_banker',  title: 'VIP-Эскорт: Банкир',    dk: 6, armor: 100, ambushes: 3, pay: 115000 }
    ],
    TRUST_TUNE: { cost: 45000, successChance: 0.65, rebuildCost: 65000 },
    UG_HYPER_UPGRADE: { cost: 4500000000, addHp: 500, name: 'Подпольный форсаж +500 л.с.' },
    MULTI_CASE_MAX: 5,
    CONVOY_CFG: { truckHp: 100, cashLoot: 140000, caseId: 2 },
    PURGE_CFG: { everyHours: 4, durationMin: 20 },
    SLEEPER_MODS: [
      { id: 'slp_rust',  name: 'Ржавые штампы и облезлый лак', hidePct: 15, pr: 28000 },
      { id: 'slp_quiet', name: 'Тихий выпуск + шильдик 1.3L',  hidePct: 25, pr: 52000 },
      { id: 'slp_ghost', name: 'Полный Слипер-пакет (Волк)',   hidePct: 35, pr: 95000 }
    ],
    SABOTAGE_OPS: [
      { id: 'sab_fuel', name: 'Топливо', cost: 35000 },
      { id: 'sab_tire', name: 'Колесо',  cost: 42000 },
      { id: 'sab_cops', name: 'Копы',    cost: 55000 }
    ],
    LEGEND_BOARD_SEED: [
      { ts: Date.now() - 3600000, dk: 0, type: 'record', text: 'Рекорд 402м в Центре: 8.642с (Nissan GT-R R35)' },
      { ts: Date.now() - 2400000, dk: 3, type: 'pink',   text: 'В Порту открыт сезон ставок и аукционов' }
    ]
  };
})();
