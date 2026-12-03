(() => {
  'use strict';

  const D = window.NDData;
  if (!D || D._expLoaded) return;
  D._expLoaded = true;

  // =========================================================================
  // 0. БЕЗЛИМИТНЫЙ ГАРАЖ (УБИРАЕМ ОГРАНИЧЕНИЕ СЛОТОВ)
  // =========================================================================
  D.GARAGE_SLOT_BASE = 999;
  D.GARAGE_SLOT_MAX = 999;
  D.calcSlotCost = () => 0;

  // =========================================================================
  // 1. NISSAN 350Z + 3 НОВЫЕ МАШИНЫ (GT-R, FERRARI 812, ROLLS-ROYCE PHANTOM VIII)
  // =========================================================================
  const NEW_CARS = [
    {
      id: 'nissan_350z',
      n: 'Nissan 350Z',
      hp: 306, w: 1465, pr: 245000, len: 4.31, t: 'a', g: 6,
      eng: 'v6', rpmMax: 7500, tb: false, drive: 'rwd', cls: 'B',
      cat: 'JDM',
      desc: 'Классическое заднеприводное купе Z33 — идеальный баланс под дрифт и уличный драг.',
      matchRe: /350\s*z|z33|fairlady|ниссан\s*350/i,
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
      // Если 350Z уже есть в основном каталоге — сохраняем его родную картинку src, но ставим точный wheelFix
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

  const origCalcHp = D.calcRealisticHp;
  D.calcRealisticHp = (baseHp, u, swapId = 0, cls = 'D', turboHp = 100) => {
    const isPhantom = baseHp >= 3000;
    if (!isPhantom && typeof origCalcHp === 'function') {
      return origCalcHp(baseHp, u, swapId, cls, turboHp);
    }
    const sw = (D.ENGINE_SWAPS || [])[swapId] || { addHp: 0 };
    const lvEng = u?.[0] || 0;
    const lvTrb = u?.[1] || 0;
    const tbHealth = Math.max(0.65, Math.min(1, (turboHp ?? 100) / 100));
    const raw = (baseHp + (sw.addHp || 0)) * (1 + 0.032 * lvEng + 0.036 * lvTrb * tbHealth);
    const cap = isPhantom ? 5600 : Math.max(Math.round(baseHp * 1.48), (D.CLASS_HP_CAP?.[cls] || 650));
    return Math.round(Math.min(cap, raw));
  };

  // =========================================================================
  // 2. ФИКС ПОСАДКИ ДИСКОВ (СРАБАТЫВАЕТ ПО ИМЕНИ, ФАЙЛУ ИЛИ ПОЛЮ wheelFix)
  // =========================================================================
  const WHEEL_FIX_PATTERNS = [
    { re: /350\s*z|z33|fairlady|ниссан\s*350/i, fix: { rx: 0.205, fx: 0.798, cy: 0.745, r: 0.081, lockAxle: true } },
    { re: /gt-?r\s*r?35/i,                     fix: { rx: 0.196, fx: 0.817, cy: 0.755, r: 0.078, lockAxle: true } },
    { re: /812\s*superfast/i,                  fix: { rx: 0.201, fx: 0.801, cy: 0.760, r: 0.080, lockAxle: true } },
    { re: /phantom\s*viii/i,                   fix: { rx: 0.207, fx: 0.858, cy: 0.750, r: 0.071, lockAxle: true } }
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

  // =========================================================================
  // 3. РАСШИРЕНИЕ ДО 12 РАЙОНОВ (ПОД НОВУЮ КАРТУ map.js)
  // =========================================================================
  if (!Array.isArray(D.DIST)) D.DIST = [];
  const EXTRA_DIST = [
    {
      id: 'embank', n: 'Набережная', full: 'Южная Набережная',
      d: 'Широкая прибрежная дуга, влажный асфальт и ночные сходки под мостом.',
      rep: 220, unlockEp: 5, payMul: 2.35, surface: 'влажный асфальт',
      snow: false, dist: 402, wet: 1, tod: 4, col: '#5196c9'
    },
    {
      id: 'factory', n: 'Старый Завод', full: 'Металлургический Завод',
      d: 'Разбитые бетонные плиты, кочки и заброшенные цеха для нелегальных стартов.',
      rep: 310, unlockEp: 7, payMul: 2.65, surface: 'бетон/кочки',
      snow: false, dist: 804, wet: 0, tod: 3, col: '#b86839'
    },
    {
      id: 'hills', n: 'Элитный Холм', full: 'Северные Холмы',
      d: 'Закрытые особняки, идеальный асфальт и заезды элитных суперкаров.',
      rep: 420, unlockEp: 10, payMul: 3.10, surface: 'идеальный асфальт',
      snow: false, dist: 402, wet: 0, tod: 2, col: '#946bc4'
    },
    {
      id: 'island', n: 'Остров Синд.', full: 'Остров Синдиката',
      d: 'Укреплённый остров за восточным мостом. Максимальные ставки и элитные конвои.',
      rep: 560, unlockEp: 12, payMul: 4.00, surface: 'клейкий стрип',
      snow: false, dist: 804, wet: 0, tod: 4, col: '#b82538'
    }
  ];

  EXTRA_DIST.forEach((ed, idx) => {
    const targetIdx = 8 + idx;
    if (!D.DIST[targetIdx]) D.DIST[targetIdx] = ed;
  });

  // =========================================================================
  // 4. ДАННЫЕ ДЛЯ ВСЕХ 30 НОВЫХ МЕХАНИК (D.EXP)
  // =========================================================================
  D.EXP = {
    // (1) Режим «Заказ клиента» в мастерской
    CLIENT_ORDERS: [
      { id: 'co_drift_dark', client: 'Артём «Боком»', car: 'Nissan 350Z', task: 'Собрать под дрифт: жёсткая подвеска (8+), резина ур.3+, тёмный окрас.', req: { stiffMin: 8, tireLv: 3, dark: true }, pay: 28000, rep: 18 },
      { id: 'co_sleeper',    client: 'Виктор из Промзоны', car: 'Lara 2109', task: 'Скрытный стрит-билд: мотор ур.5+, без спойлера, сток диски.', req: { engLv: 5, noWing: true, stockRim: true }, pay: 36000, rep: 24 },
      { id: 'co_drag_launch',client: 'Макс «Стрип»', car: 'Nissan GT-R R35', task: 'Драг-настройка: главная пара 4.10+, сцепление ур.4+, закись N2O.', req: { fdMin: 4.1, cltLv: 4, n2oLv: 1 }, pay: 62000, rep: 32 },
      { id: 'co_vip_clean',  client: 'Инвестор Сити', car: 'Ferrari 812 Superfast', task: 'Шоу-кар: новый винил, 100% шины и турбина, блатной номер.', req: { vinyl: true, fullMaint: true }, pay: 95000, rep: 45 }
    ],

    // (2) Нелегальные сходки и ночные споты
    MEETUPS: [
      { id: 'mt_embank', name: 'Сходка под Портовым мостом', dk: 8, hours: [20, 21, 22, 23, 0, 1, 2, 3], minPi: 180, pot: 45000, reward: 'Редкий стикер + $45K', desc: 'Уличная дуэль на банк и проверка слиперов.' },
      { id: 'mt_air',    name: 'Ночная Взлётка 804м',        dk: 7, hours: [0, 1, 2, 3, 4, 5, 18, 19], minPi: 420, pot: 140000, reward: 'Серийная деталь + $140K', desc: 'Без ограничений класса. Заезд на максимальную скорость.' },
      { id: 'mt_island', name: 'Закрытый клуб Синдиката',     dk: 11, hours: [21, 22, 23, 0, 1, 2],      minPi: 750, pot: 380000, reward: 'Трофейный номер + $380K', desc: 'Элитная сходка с риском облавы.' }
    ],

    // (3) Скрытность и остывание розыска
    STEALTH_CFG: {
      engineOffCoolMul: 2.6,      // В 2.6 раза быстрее спадают звёзды при заглушенном моторе
      shadowZoneCoolMul: 3.2,     // В зонах тени (гаражи, переулки, промзона)
      nitroDetectBonus: 180,      // +180м к дальности обнаружения при N2O
      highRpmDetectBonus: 95,     // +95м при высоких оборотах
      sleeperDetectMul: 0.72      // Слипер-выпуск снижает радиус палева на 28%
    },

    // (4) Динамические дорожные ловушки и погода
    WEATHER_TRAPS: [
      { id: 'w_clear',  name: 'Сухой ночной асфальт', gripMul: 1.00, vis: 1.00, bonusMul: 1.00 },
      { id: 'w_rain',   name: 'Внезапный ливень',      gripMul: 0.80, vis: 0.82, bonusMul: 1.30 },
      { id: 'w_ice',    name: 'Гололёд на мостах',     gripMul: 0.68, vis: 0.90, bonusMul: 1.45 },
      { id: 'w_fog',    name: 'Густой туман с реки',   gripMul: 0.94, vis: 0.65, bonusMul: 1.25 },
      { id: 'w_roadwk', name: 'Перекрытие / авария',   gripMul: 0.92, vis: 0.95, bonusMul: 1.20 }
    ],

    // (5) Короткие дуэли на светофоре в городе
    STREET_DUEL_CFG: { dist: 280, minBet: 2500, maxBet: 75000, cooldownSec: 25 },

    // (6) Сезонный Чёрный Список / Контракты районов
    SEASON_CONTRACTS: [
      { id: 'sc_0', dk: 0,  title: 'Хозяин Центра',     goals: { drag: 3, jobs: 2, drift: 8000 },   prize: 65000,  rewardTag: 'Скидка 15% на свапы' },
      { id: 'sc_1', dk: 1,  title: 'Железо Промзоны',   goals: { drag: 4, jobs: 3, drift: 12000 },  prize: 110000, rewardTag: 'Деталь со свалки' },
      { id: 'sc_3', dk: 3,  title: 'Контрабандист Доков',goals: { drag: 5, jobs: 3, drift: 18000 }, prize: 220000, rewardTag: 'Контейнер Порта' },
      { id: 'sc_11',dk: 11, title: 'Тень Синдиката',    goals: { drag: 6, jobs: 4, drift: 25000 },  prize: 650000, rewardTag: 'Эксклюзивный винил' }
    ],

    // (7) Аукцион / обмен с друзьями
    MARKET_CFG: { feePct: 0.05, maxActiveLots: 5, minPrice: 1000 },

    // (8) Телеметрия заезда
    TELEMETRY_CFG: { idealLaunchLow: 0.44, idealLaunchHigh: 0.76, idealShiftLow: 0.84, idealShiftHigh: 0.97 },

    // (9) Ставки на чужие заезды
    BETTING_CFG: { minBet: 1000, maxBet: 5000000, windowSec: 10, houseEdge: 0.04 },

    // (10) Нелегальный «Угон и Перегон» с горячим таймером
    HEIST_TARGETS: [
      { id: 'h_gtr',     name: 'Заказной Nissan GT-R',      dkFrom: 6, dkTo: 3, time: 75, jammerPulse: 15, pay: 95000,  partDrop: true },
      { id: 'h_ferrari', name: 'Контрабандная Ferrari 812', dkFrom: 10, dkTo: 1, time: 70, jammerPulse: 14, pay: 185000, partDrop: true },
      { id: 'h_phantom', name: 'Бронированный Phantom VIP', dkFrom: 11, dkTo: 7, time: 85, jammerPulse: 12, pay: 420000, partDrop: true }
    ],

    // (11) Король Улицы
    KING_CFG: { taxRate: 0.08, offlineGhostBonus: 0.04, claimMinWinStreak: 1 },

    // (12) Битва за Территории между Кланами
    CLAN_WAR_CFG: { durationMin: 60, portTaxPct: 0.05, freeRepair: true, ptsDrag: 25, ptsDrift: 15, ptsEscape: 40 },

    // (13) Свалка и сборка «Корча с нуля» (Project Car)
    PROJECT_CARS: [
      {
        id: 'proj_silvia', name: 'Project S15 Rust-Spec', baseCost: 18000, rewardCarMatch: /silvia|s15|240sx/i,
        fallbackHp: 640, fallbackCls: 'A',
        partsNeeded: ['Голый блок цилиндров', 'Кованая поршневая', 'КПП Getrag 6MT', 'Винтовая подвеска', 'Турбокит Garrett', 'Каркас и стёкла'],
        partCost: 22000, bonusDesc: '+10% к очкам дрифта и уникальный ржавый обвес.'
      },
      {
        id: 'proj_skyline', name: 'Project R34 Junkyard GT', baseCost: 65000, rewardCarMatch: /skyline|r34|gt-?r/i,
        fallbackHp: 1180, fallbackCls: 'S',
        partsNeeded: ['Блок RB26DETT', 'Твин-турбо коллектор', 'Секвентальная КПП', 'Слики Drag-Pro', 'Топливная рейка', 'Карбоновый капот'],
        partCost: 58000, bonusDesc: '+8% к разгону 0-100 и именной шильдик Project.'
      }
    ],

    // (14) Динамический Овербуст в драге
    OVERBOOST_CFG: {
      powerMul: 1.24,             // +24% тяги при зажатом Овербусте
      heatRate: 0.48,             // Скорость нагрева (0..1 за ~2.1с)
      coolRate: 0.34,             // Скорость остывания
      dangerThreshold: 0.80,      // Красная зона
      blowThreshold: 1.00,        // Взрыв мотора/турбины
      blowSpeedCut: 0.62,         // Потеря скорости при взрыве
      blowTurboDmg: 45            // Урон турбине при взрыве
    },

    // (15) Стрит-турниры на выбывание
    TOURNAMENTS: [
      { id: 'trn_4_low',  name: 'Ночной Кубок (4 игрока)',    size: 4, buyIn: 15000,   clsMax: 'B', potMul: 3.6 },
      { id: 'trn_4_pro',  name: 'Про-Сетка (4 игрока)',       size: 4, buyIn: 120000,  clsMax: 'S', potMul: 3.7 },
      { id: 'trn_8_king', name: 'Гран-При Города (8 игроков)',size: 8, buyIn: 500000,  clsMax: 'X', potMul: 7.4 }
    ],

    // (16) Охота за головами (Bounty)
    BOUNTY_CFG: { minStreak: 5, minStars: 4, baseBounty: 35000, maxBounty: 350000, surviveSec: 600, incomeBonus: 1.40 },

    // (17) Нелегальный Ломбард / Заклад тачки
    PAWN_CFG: { loanRatio: 0.60, interestRatio: 0.15, durationHours: 24 },

    // (18) Мета-настройка КПП и подвески под покрытие
    SURFACE_META: {
      'асфальт':           { idealStiff: [6, 9], idealFd: [3.6, 4.1], bonus: 1.05, hint: 'Жёсткая подвеска 6–9 и средняя пара 3.6–4.1' },
      'клейкий стрип':     { idealStiff: [8, 10], idealFd: [3.9, 4.5], bonus: 1.08, hint: 'Максимальная жёсткость 8–10 и короткая пара 3.9–4.5' },
      'влажный асфальт':   { idealStiff: [3, 6], idealFd: [3.1, 3.6], bonus: 1.07, hint: 'Мягче подвеска 3–6 и длинная пара 3.1–3.6 против букса' },
      'бетон/лужи':        { idealStiff: [3, 6], idealFd: [3.1, 3.6], bonus: 1.07, hint: 'Мягкая подвеска 3–6 + длинная пара' },
      'бетон/кочки':       { idealStiff: [2, 5], idealFd: [3.4, 3.9], bonus: 1.08, hint: 'Мягкие амортизаторы 2–5 гасят удары на кочках' },
      'снег/лёд':          { idealStiff: [1, 4], idealFd: [2.9, 3.4], bonus: 1.10, hint: 'Мягкая подвеска 1–4 и длинные передачи 2.9–3.4' },
      'идеальный асфальт': { idealStiff: [7, 10], idealFd: [3.7, 4.3], bonus: 1.06, hint: 'Жёсткая подвеска 7–10 под высокий зацеп' }
    },

    // (19) Чёрный рынок редких деталей с серийными номерами
    SERIAL_PARTS: [
      { id: 'sp_garrett', name: 'Турбина Garrett-X',     u: 1, maxEdition: 10, bonusPct: 4, pr: 240000, col: '#e8ba4a' },
      { id: 'sp_2jz',     name: 'Кованый блок 2JZ-Pro',  u: 0, maxEdition: 5,  bonusPct: 5, pr: 480000, col: '#e05252' },
      { id: 'sp_slicks',  name: 'Слики Hoosier Drag-S',  u: 2, maxEdition: 12, bonusPct: 4, pr: 190000, col: '#b08ef7' },
      { id: 'sp_seq',     name: 'Секвентальная КПП Hol', u: 6, maxEdition: 8,  bonusPct: 4, pr: 320000, col: '#4aa3f0' }
    ],

    // (20) VIP-эскорт с засадами
    VIP_ESCORTS: [
      { id: 'vip_witness', title: 'Свидетель из Центра',     dk: 0, districts: 3, armor: 100, ambushes: 2, pay: 58000,  maxMul: 3.0 },
      { id: 'vip_banker',  title: 'Банкир Бизнес-Сити',      dk: 6, districts: 3, armor: 100, ambushes: 3, pay: 115000, maxMul: 3.0 },
      { id: 'vip_boss',    title: 'Советник Синдиката (VIP)',dk: 11,districts: 4, armor: 120, ambushes: 4, pay: 260000, maxMul: 3.0 }
    ],

    // (21) Командный Эстафетный Драг 2v2 / 3v3
    RELAY_CFG: { modes: [2, 3], reactionBonusMax: 0.18, prizeMul: 2.2 },

    // (23) Подпольный «Тюнинг на доверии» (Рулетка)
    TRUST_TUNE: { cost: 45000, successChance: 0.65, bonusHpMul: 1.06, failHpMul: 0.80, rebuildCost: 65000 },

    // (24) Нелегальный Стрим-рейсинг / Подстава с наводкой
    STREAM_RACE_CFG: { minPot: 20000, maxRacers: 4, baseRaidChance: 0.30, fineRatio: 0.25 },

    // (25) Трофейные номера и шильдики
    TROPHY_PLATES_CFG: { minWagerToSteal: 25000, maxShelf: 24 },

    // (26) Ночные Караваны Синдиката
    CONVOY_CFG: { intervalHours: 2, truckHp: 100, escorts: 2, cashLoot: 140000, caseId: 2 },

    // (27) Дрифт-баттл бампер в бампер
    DRIFT_BATTLE_CFG: { roundSec: 45, proximityDist: 6.5, maxProxMul: 4.0 },

    // (28) «Судная ночь» раз в 4 часа (первые 20 минут часа)
    PURGE_CFG: { everyHours: 4, durationMin: 20, lootBoxes: 8, pvpRamDropRatio: 0.35 },

    // (29) Тюнинг под прикрытием (Слиперы)
    SLEEPER_MODS: [
      { id: 'slp_rust',    name: 'Ржавые штампы и облезлый лак', hidePct: 15, pr: 28000 },
      { id: 'slp_quiet',   name: 'Тихий выпуск + шильдик 1.3L',  hidePct: 25, pr: 52000 },
      { id: 'slp_ghost',   name: 'Полный Слипер-пакет (Волк)',   hidePct: 35, pr: 95000 }
    ],

    // (30) Контракт на диверсию (1 раз в час)
    SABOTAGE_OPS: [
      { id: 'sab_fuel',  name: 'Разбавить топливо',      cost: 35000, desc: 'Двигатель соперника теряет 7% тяги на верхах в следующем заезде.' },
      { id: 'sab_tire',  name: 'Приспустить заднее колесо', cost: 42000, desc: 'Увеличивает пробуксовку на старте в следующем заезде.' },
      { id: 'sab_cops',  name: 'Слить координаты копам', cost: 55000, desc: 'При выезде в город соперник сразу получает 3 звезды розыска.' }
    ],

    // (31) Стартовые записи для Живой Доски позора и легенд
    LEGEND_BOARD_SEED: [
      { ts: Date.now() - 3600000, dk: 0,  type: 'record', text: 'Рекорд 402м в Центре: 8.642с (Nissan GT-R R35)' },
      { ts: Date.now() - 2400000, dk: 3,  type: 'pink',   text: 'В Порту открыт сезон ставок на Pink Slips и контейнеры' },
      { ts: Date.now() - 1200000, dk: 11, type: 'king',   text: 'Остров Синдиката ждёт первого Короля Улицы!' }
    ]
  };
})();
