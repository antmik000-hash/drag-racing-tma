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
        if (window.__ND_WS_QUEUE.length < 32) window.__ND_WS_QUEUE.push(raw);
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

  // =========================================================================
  // 1. АВТОМОБИЛИ И ТОЧНАЯ ГЕОМЕТРИЯ КОЛЁС (ВКЛЮЧАЯ 350Z И НОВИНКИ)
  // =========================================================================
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

  // =========================================================================
  // 2. ПОДПОЛЬНЫЙ ФОРСАЖ БЕЗ ЛИМИТА (+500 Л.С. МНОГОКРАТНО С ПРОГРЕССИЕЙ ЦЕНЫ)
  // =========================================================================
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

  // Прогрессивный расчёт цены этапа +500 л.с. в Подполье (без лимита, бережёт экономику)
  D.calcUgHyperCost = stageIdx => {
    const stg = Math.max(0, Math.floor(Number(stageIdx) || 0));
    const baseCash = 2400000; // 1-й этап доступен в эндгейме, дальше растёт ×1.65 + репутация
    const cash = Math.round(baseCash * Math.pow(1.65, Math.min(22, stg)));
    const rep = stg === 0 ? 45 : Math.round(45 + stg * 35);
    return { cash, rep, addHp: 500, stage: stg + 1 };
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

  // =========================================================================
  // 3. СИСТЕМА ДОМОВ, ГАРАЖА И МАСТЕРСКОЙ (ПРИВЯЗАНА К СЛОТАМ ГАРАЖА)
  // =========================================================================
  const HOMES = [
    {
      id: 'apt_1',
      name: 'Однокомнатная квартира',
      short: 'Однушка · Центр',
      dk: 0,
      cost: 0,
      baseSlots: 2,
      maxSlots: 3,
      slotUpgradeCost: 35000,
      hasBuiltInWorkshop: false,
      workshopCost: 145000,
      theme: 'box',
      roomStyle: 'apt',
      desc: 'Твоя стартовая однушка на окраине Центра. Двор на 2 машины, тюнинг — в городской мастерской.'
    },
    {
      id: 'town_street',
      name: 'Таунхаус в Стрит-районе',
      short: 'Таунхаус · Стрит',
      dk: 3,
      cost: 185000,
      baseSlots: 4,
      maxSlots: 6,
      slotUpgradeCost: 65000,
      hasBuiltInWorkshop: false,
      workshopCost: 220000,
      theme: 'loft',
      roomStyle: 'town',
      desc: 'Уютный дом с крытым тёплым боксом на 4 авто и местом под домашний подъёмник.'
    },
    {
      id: 'loft_port',
      name: 'Индустриальный лофт у Порта',
      short: 'Лофт · Порт',
      dk: 4,
      cost: 540000,
      baseSlots: 6,
      maxSlots: 10,
      slotUpgradeCost: 115000,
      hasBuiltInWorkshop: false,
      workshopCost: 340000,
      theme: 'loft',
      roomStyle: 'loft',
      desc: 'Высокие потолки, кирпич, панорамное окно на порт и просторный ангар для коллекции.'
    },
    {
      id: 'villa_coast',
      name: 'Коттедж на Побережье',
      short: 'Коттедж · Элитный',
      dk: 6,
      cost: 1850000,
      baseSlots: 10,
      maxSlots: 16,
      slotUpgradeCost: 240000,
      hasBuiltInWorkshop: false,
      workshopCost: 520000,
      theme: 'club',
      roomStyle: 'villa',
      desc: 'Светлый дом со стеклянным шоурумом и паркингом на 10 машин.'
    },
    {
      id: 'mansion_elite',
      name: 'Особняк Синдиката',
      short: 'Особняк · Элитный',
      dk: 6,
      cost: 6500000,
      baseSlots: 20,
      maxSlots: 40,
      slotUpgradeCost: 480000,
      hasBuiltInWorkshop: true,
      workshopCost: 0,
      theme: 'bunker',
      roomStyle: 'mansion',
      desc: 'Закрытая резиденция с подземным паркингом и встроенной про-мастерской с механиками.'
    }
  ];

  function getHomeById(id) {
    return HOMES.find(h => h.id === id) || HOMES[0];
  }

  function calcHomeSlots(saveObj) {
    const hm = saveObj?.exp?.home;
    const def = getHomeById(hm?.currentId || 'apt_1');
    const extra = Math.max(0, Number(hm?.extraSlots?.[def.id]) || 0);
    const ownedCars = Object.keys(saveObj?.o || {}).filter(k => saveObj.o[k]).length;
    const baseCap = Math.min(def.maxSlots, def.baseSlots + extra);
    // Старые машины игрока не пропадают; для покупки новой нужен свободный слот дома
    return Math.max(baseCap, ownedCars);
  }

  D.GARAGE_SLOT_BASE = 2;
  D.GARAGE_SLOT_MAX = 40;
  D.calcSlotCost = curSlots => {
    const hm = window.ND?.S?.exp?.home;
    const def = getHomeById(hm?.currentId || 'apt_1');
    return def.slotUpgradeCost || 45000;
  };
  D.getHomeById = getHomeById;
  D.calcHomeSlots = calcHomeSlots;

  // =========================================================================
  // 4. ЕДИНЫЙ ПАКЕТ ДАННЫХ EXP (ПРОЛОГ, ДОМА, СОПЕРНИКИ, СЮЖЕТ, БОССЫ)
  // =========================================================================
  D.EXP = {
    HOMES,
    CITY_WORKSHOP_DK: 1, // Городская мастерская в Промзоне

    PROLOGUE: {
      friendName: 'Санька',
      friendRole: 'Твой кент',
      friendAvatar: 'av_hoodie',
      introSlides: [
        { speaker: 'Ты', side: 'left', text: 'Голова гудит... Снова съёмная однушка, пустой карман и дождь за окном.' },
        { speaker: 'Санька (Кент)', side: 'right', text: 'Просыпайся, брат! Хватит киснуть в четырёх стенах. После всего, что было, можно жёстко подняться.' },
        { speaker: 'Санька (Кент)', side: 'right', text: 'Во дворе уже греется моя тачка — сегодня ночной старт в Центре. Покажешь класс на 402 метра, и подгоню тебе ключи от твоей первой машины!' }
      ],
      winDialogue: [
        { speaker: 'Санька (Кент)', side: 'right', text: 'Красавчик! Руки помнят, старт просто пушка. Уговор есть уговор — выбирай любую из трёх машин на площадке, загоняем в гараж твоей хаты!' }
      ],
      starterSpecs: [
        {
          id: 'st_classic',
          title: 'Уличная классика',
          tagline: 'Надёжный задний привод · мощный подхват со старта',
          matchRe: /vaz|2107|2105|lada|жигул|bm|e30|e36|mark|chaser/i,
          fallbackIdx: 0
        },
        {
          id: 'st_jdm',
          title: 'Городской хэтч',
          tagline: 'Лёгкий кузов · цепкий передний привод и быстрый отклик',
          matchRe: /civic|golf|2108|2109|2114|priora|integra|crx/i,
          fallbackIdx: 1
        },
        {
          id: 'st_coupe',
          title: 'Дрифт-купе',
          tagline: 'Отличный баланс шасси · высокий потенциал под турбо',
          matchRe: /silvia|240sx|350|s13|s14|miata|rx|eclipse|celica/i,
          fallbackIdx: 2
        }
      ]
    },

    DRAG_RIVALS: {
      street: [
        { name: 'Костя «Клён»', avatar: '🧢', style: 'launch', styleLabel: 'Резкий старт', pre: 'Не спи на светофоре, новичок!', win: 'Ладно, старт у тебя бодрый...', lose: 'Надо прогревать резину, брат.' },
        { name: 'Дима Сокол', avatar: '🕶️', style: 'topend', styleLabel: 'Тяга на верхах', pre: 'Посмотрим, как твоя едет после сотни.', win: 'До финиша не дотянул, зачёт.', lose: 'Моторчик слабоват на прямой!' },
        { name: 'Лера VTEC', avatar: '🎧', style: 'precision', styleLabel: 'Точные шифты', pre: 'Чистые переключения решают всё.', win: 'Чётко отщёлкал передачи!', lose: 'Перекручиваешь — теряешь время.' }
      ],
      pro: [
        { name: 'Макс «Стрип»', avatar: '🏁', style: 'launch', styleLabel: 'Мощный лаунч', pre: 'В Про-лиге ошибки не прощают.', win: 'Сильный заезд, респект.', lose: 'С таким стартом тут делать нечего.' },
        { name: 'Артём «Буст»', avatar: '🔥', style: 'topend', styleLabel: 'Поздний накат', pre: 'На второй половине трассы я тебя съем.', win: 'Удержал отрыв — красиво!', lose: 'Слышал, как турбина запела?' },
        { name: 'Кира GT', avatar: '⚡', style: 'precision', styleLabel: 'Идеальный темп', pre: 'Ни одного лишнего миллиметра букса.', win: 'Ты сегодня быстрее, признаю.', lose: 'Настрой главную пару, потом приезжай.' }
      ],
      elite: [
        { name: 'Виктор «Синдикат»', avatar: '👑', style: 'precision', styleLabel: 'Элитный расчёт', pre: 'На этом уровне решает каждая сотая.', win: 'Редкий талант. Город запомнит.', lose: 'До элиты ещё расти и расти.' },
        { name: 'Разор-99', avatar: '💀', style: 'launch', styleLabel: 'Агрессивный старт', pre: 'Уходи с полосы, пока турбина цела!', win: 'Чёрт... ты реально вывез!', lose: 'Съел со старта и не подавился.' },
        { name: 'Тень V12', avatar: '🦅', style: 'topend', styleLabel: 'Король финиша', pre: 'После 200 км/ч начинается моя трасса.', win: 'Безумный темп! Заслуженная победа.', lose: 'На финишной прямой тебе нет равных? Вряд ли.' }
      ]
    },

    STORY_CHAPTERS: [
      {
        id: 0,
        title: 'Глава 1 · Подъём со дна',
        dk: 0,
        bossId: 'boss_korshun',
        summary: 'Санька выводит тебя на ночные старты Центра. Пройди проверку связного и вызови Коршуна.',
        warmupName: 'Связной Коршуна · Жора',
        warmupPrize: 18000,
        warmupHpMul: 0.94,
        warmupRival: {
          name: 'Жора «Фара»', avatar: '🕶️', style: 'launch', styleLabel: 'Связной Центра',
          pre: 'Коршун не ездит с кем попало. Пройди сначала меня!',
          win: 'Ладно, шустрый... Коршун уже ждёт у центральной площади.',
          lose: 'С таким стартом к Коршуну даже не суйся.'
        },
        comicIntro: [
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'hype', text: 'Ну что, брат, гараж при квартире уже не пустой! Город просыпается — пора забирать своё.' },
          { who: 'player', name: 'Ты', side: 'right', mood: 'calm', text: 'Кто сейчас держит Центр? Нужно сразу выходить на серьёзные ставки.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'tense', text: 'Центр держит Коршун. Он любит рвать со старта. Сначала обойди его связного Жору — тогда он сам выйдет на линию.' }
        ],
        cutscene: {
          title: 'НОЧНОЙ ЦЕНТР · ВСТРЕЧА С КОРШУНОМ',
          caption: 'После победы над Жорой у проспекта загораются жёлтые фары. Коршун выкатывает на линию...',
          biome: 'city', accent: '#d99a38'
        },
        comicPreBoss: [
          { who: 'boss_korshun', name: 'Коршун', side: 'right', mood: 'tense', text: 'Так это ты дружок Саньки? Неплохо убрал Жору. Но мой старт тебе не переварить.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'calm', text: 'Не ведись на его панику в первые 100 метров — после середины его мотор сдувается. Дожми на финише!' }
        ],
        comicWin: [
          { who: 'boss_korshun', name: 'Коршун', side: 'right', mood: 'tense', text: 'Чёрт... удержался и съел на верхах. Забирай Кубок Центра. В Промзоне тебе так легко не будет.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'win', text: 'Вот это разнос! Центр уже шепчется о тебе. Дальше едем в Промзону — там серьёзное железо.' }
        ]
      },
      {
        id: 1,
        title: 'Глава 2 · Железо Промзоны',
        dk: 1,
        bossId: 'boss_valera',
        summary: 'В Промзоне заправляет Валера «Дизель». Санька знакомит тебя с Кирой, чтобы пробиться к боссу.',
        warmupName: 'Испытатель Промзоны · Тимур',
        warmupPrize: 36000,
        warmupHpMul: 0.98,
        warmupRival: {
          name: 'Тимур «Клапан»', avatar: '🔧', style: 'topend', styleLabel: 'Механик-тестер',
          pre: 'Покажи, как твоя тачка держит наддув на бетоне!',
          win: 'Мотор поёт чисто! Валера уже прогревает свой корч у ангара.',
          lose: 'Надо подкрутить главную пару и вернуться.'
        },
        comicIntro: [
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'calm', text: 'Знакомься, это Кира — лучший настройщик в Промзоне. Она знает слабые места Валеры.' },
          { who: 'kira', name: 'Кира (Инженер)', side: 'right', mood: 'calm', text: 'Валера ставит двойной передув в середине трассы. Пройди нашего тестера Тимура, и я покажу, как его поймать.' },
          { who: 'player', name: 'Ты', side: 'left', mood: 'hype', text: 'Договорились. Выкатывайте тестера на прямую.' }
        ],
        cutscene: {
          title: 'ПРОМЗОНА · АНГАР ДИЗЕЛЯ',
          caption: 'Из ворот старого цеха вырываются искры и рёв огромной турбины — выходит Валера «Дизель»...',
          biome: 'ind', accent: '#c93446'
        },
        comicPreBoss: [
          { who: 'boss_valera', name: 'Валера «Дизель»', side: 'right', mood: 'hype', text: 'Слышал, вы с Санькой забрали Центр? Мои турбины собирались руками, а не с витрины. Готовься к давлению!' },
          { who: 'kira', name: 'Кира (Инженер)', side: 'left', mood: 'tense', text: 'Береги свой Овербуст до 60% трассы — ответишь на его второй всплеск и пройдёшь чисто!' }
        ],
        comicWin: [
          { who: 'boss_valera', name: 'Валера «Дизель»', side: 'right', mood: 'win', text: 'Крепкий мотор и стальные нервы! Уважаю — ключ от Промзоны и доступ к моим боксам твои.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'tense', text: 'Брат... проблема. Пока мы гоняли, портовые напомнили про мой старый долг. Надо срочно ехать в Доки.' }
        ]
      },
      {
        id: 2,
        title: 'Глава 3 · Доки и Контрабанда',
        dk: 4,
        bossId: 'boss_moryak',
        summary: 'Санька влип в долг перед портовыми. На мокром бетоне Доков придётся обыграть самого Моряка.',
        warmupName: 'Бегунок Доков · Слава',
        warmupPrize: 68000,
        warmupHpMul: 1.01,
        warmupRival: {
          name: 'Слава «Причал»', avatar: '⚓', style: 'precision', styleLabel: 'Портовый бегунок',
          pre: 'На мокрых плитах новички всегда улетают в букс!',
          win: 'Ничего себе зацеп... Моряк ждёт тебя у третьего крана.',
          lose: 'Не газуй в пол на лужах — резина не держит!'
        },
        comicIntro: [
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'tense', text: 'Прости, брат, я занимал у портовых ещё до того, как мы поднялись. Моряк требует закрыть вопрос заездом.' },
          { who: 'player', name: 'Ты', side: 'right', mood: 'calm', text: 'Свои своих не бросают. Ты вытащил меня из однушки — теперь моя очередь прикрыть тебя.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'hype', text: 'В Доках льёт дождь, бетон скользкий. Убери Славу с дороги, а потом выходим на Моряка!' }
        ],
        cutscene: {
          title: 'НОЧНОЙ ПОРТ · ПРОЖЕКТОРЫ В ДОЖДЕ',
          caption: 'Ливень бьёт по контейнерам. Лучи портовых прожекторов освещают мокрую прямую Моряка...',
          biome: 'docks', accent: '#4a90d9'
        },
        comicPreBoss: [
          { who: 'boss_moryak', name: 'Моряк', side: 'right', mood: 'tense', text: 'Твой кент задолжал Докам. Выиграешь на мокром бетоне — спишу долг и отдашь ему свободу.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'tense', text: 'Не перекручивай на старте, в дождь сразу понесёт. Ровные переключения — и мы в расчёте!' }
        ],
        comicWin: [
          { who: 'boss_moryak', name: 'Моряк', side: 'right', mood: 'calm', text: 'Чисто сработано, без лишней суеты. Долг Саньки списан — держи кассу Доков.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'win', text: 'Ты просто легенда, брат! Теперь нас пригласили на закрытый Ночной Перевал — там уже высшая лига.' }
        ]
      },
      {
        id: 3,
        title: 'Глава 4 · Ночной Перевал',
        dk: 2,
        bossId: 'boss_sneg',
        summary: 'Холодный горный асфальт и элита Перевала. Пройди проверку точности против Снежного Барса.',
        warmupName: 'Страж Перевала · Илья',
        warmupPrize: 125000,
        warmupHpMul: 1.03,
        warmupRival: {
          name: 'Илья «Туман»', avatar: '❄️', style: 'precision', styleLabel: 'Горный профи',
          pre: 'Здесь один ранний шифт стоит целого корпуса.',
          win: 'Точно как по часам! Снежный Барс уже на вершине.',
          lose: 'Перевал не прощает промахов по тахометру.'
        },
        comicIntro: [
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'calm', text: 'Я подкинул свежий комплект резины. На Перевале холодный асфальт — здесь решает чистота шифтов.' },
          { who: 'kira', name: 'Кира (Инженер)', side: 'right', mood: 'calm', text: 'Снежный Барс почти не ошибается. Но каждый твой идеальный шифт здесь даст ощутимый рывок.' },
          { who: 'player', name: 'Ты', side: 'left', mood: 'hype', text: 'Значит, едем идеально. Сначала Илья, потом сам Барс.' }
        ],
        cutscene: {
          title: 'ГОРНЫЙ ПЕРЕВАЛ · ХОЛОДНЫЙ СТАРТ',
          caption: 'Снег кружит в свете ксеноновых фар. Из горного тумана выезжает белое купе Снежного Барса...',
          biome: 'mountain', accent: '#7aa7d9'
        },
        comicPreBoss: [
          { who: 'boss_sneg', name: 'Снежный Барс', side: 'right', mood: 'calm', text: 'Здесь не греют резину — здесь чувствуют сцепление кончиками пальцев. Проверим твой ритм.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'hype', text: 'Попади в зелёную зону на каждой передаче — и Перевал наш!' }
        ],
        comicWin: [
          { who: 'boss_sneg', name: 'Снежный Барс', side: 'right', mood: 'win', text: 'Безупречный ритм. Знак Перевала твой — теперь Ворон больше не сможет тебя игнорировать.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'hype', text: 'Остался один шаг до вершины. Ворон прислал вызов на 804 метра в Элитном районе!' }
        ]
      },
      {
        id: 4,
        title: 'Глава 5 · Вершина Синдиката',
        dk: 6,
        bossId: 'boss_voron',
        summary: 'Финал истории. Пройди телохранителя Ворона и сразись с главой Синдиката на дистанции 804м.',
        warmupName: 'Щит Синдиката · Марк',
        warmupPrize: 260000,
        warmupHpMul: 1.05,
        warmupRival: {
          name: 'Марк «Оникс»', avatar: '🦅', style: 'topend', styleLabel: 'Элита Синдиката',
          pre: 'До Ворона доезжают только единицы.',
          win: 'Невероятно... Проспект открыт. Ворон ждёт тебя на 804 метрах.',
          lose: 'Мощности не хватило на концовку. Загляни в Подполье!'
        },
        comicIntro: [
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'win', text: 'Помнишь то дождливое утро в однушке? Посмотри, где мы сейчас — огни Элитного района прямо перед нами!' },
          { who: 'player', name: 'Ты', side: 'right', mood: 'hype', text: 'Я говорил, что мы жёстко поднимемся. Сегодня забираем Корону Города.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'tense', text: 'Сначала убери телохранителя Марка, а против Ворона готовь длинную передачу — там 804 метра чистой скорости!' }
        ],
        cutscene: {
          title: 'ЭЛИТНЫЙ ПРОСПЕКТ · ФИНАЛ 804 МЕТРА',
          caption: 'Весь ночной город перекрыл проспект. Небоскрёбы отражаются в асфальте. Ворон выходит на финал...',
          biome: 'coast', accent: '#b83242'
        },
        comicPreBoss: [
          { who: 'boss_voron', name: 'Ворон', side: 'right', mood: 'tense', text: 'Ты прошёл путь от съёмной однушки до Элитного района. Красиво. Но на 804 метрах король здесь один.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'hype', text: 'Покажи всему городу, кто здесь настоящий номер один! Жми до самой отсечки!' }
        ],
        comicWin: [
          { who: 'boss_voron', name: 'Ворон', side: 'right', mood: 'win', text: 'Город твой. Ты реально поднялся с самого низа и сломал нашу систему. Корона по праву твоя.' },
          { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'win', text: 'МЫ СДЕЛАЛИ ЭТО, БРАТ! От однушки до вершины всего города — эту ночь здесь не забудут никогда!' }
        ]
      }
    ],

    BOSSES_EXT: [
      {
        id: 'boss_korshun', chapterId: 0, name: 'Коршун', title: 'Король Центра', dk: 0, dist: 402, wet: 0,
        carMatchRe: /350|silvia|skyline|mark|e36|bmw/i, carCol: 2, carExt: { sp: 2, tint: 2, hl: 2, kit: 2, exh: 1, hood: 1, low: 2, neo: 5, rim: 2 },
        hpMul: 1.00, mechanic: 'launch_pressure',
        mechanicName: 'Агрессивный лаунч',
        mechanicDesc: 'Мгновенно выстреливает со старта, но теряет темп после 300м.',
        tip: 'Не паникуй на первых 100м — держи идеальные шифты и прожми Овербуст на 2-й половине.',
        accent: '#d99a38', rewardCash: 65000, rewardRep: 45, rewardCase: 0, rewardPlate: { txt: 'КРШ777', reg: '77', style: 3 }, rewardTag: 'Кубок Центра',
        intro: 'Говорят, дружок Саньки решил залезть на мою улицу? Посмотрим, сколько ты продержишься.',
        onWin: 'Неплохо... Центр теперь знает твоё имя. Но в Промзоне тебя сожрут.',
        onLose: 'Возвращайся в свою однушку и покрути гайки, пацан.'
      },
      {
        id: 'boss_valera', chapterId: 1, name: 'Валера «Дизель»', title: 'Хозяин Промзоны', dk: 1, dist: 402, wet: 0,
        carMatchRe: /supra|chaser|evo|subaru|rx|gt-?r/i, carCol: 0, carExt: { sp: 3, tint: 2, hl: 3, kit: 3, exh: 2, hood: 2, low: 2, neo: 2, rim: 6 },
        hpMul: 1.03, mechanic: 'overboost_burst',
        mechanicName: 'Двойной передув',
        mechanicDesc: 'Два резких всплеска буста в середине трассы (34% и 68%).',
        tip: 'Охлаждай турбину и отвечай своим Овербустом во второй половине трассы.',
        accent: '#c93446', rewardCash: 145000, rewardRep: 75, rewardCase: 1, rewardPlate: { txt: 'ДЗЛ001', reg: '99', style: 2 }, rewardTag: 'Ключ от Промзоны',
        intro: 'Мои турбины собирались руками, а не с витрины. Покажи, на что способно твоё железо!',
        onWin: 'Уважаю! Теперь доступ в мои боксы для тебя открыт.',
        onLose: 'Железо не вывезло. Заезжай в мастерскую и собери мотор по-взрослому.'
      },
      {
        id: 'boss_moryak', chapterId: 2, name: 'Моряк', title: 'Смотрящий Порта', dk: 4, dist: 402, wet: 1,
        carMatchRe: /gt-?r|sti|evo|audi|rs|m4|m3/i, carCol: 5, carExt: { sp: 2, tint: 2, hl: 1, kit: 2, exh: 1, hood: 0, low: 1, neo: 1, rim: 4 },
        hpMul: 1.04, mechanic: 'wet_grip',
        mechanicName: 'Мокрый бетон Доков',
        mechanicDesc: 'Сильный дождь: перегазовка на старте (>87% RPM) сразу срывает колёса в букс.',
        tip: 'Стартуй плавно без красной зоны, смягчи подвеску (3–6) для лучшего зацепа.',
        accent: '#4a90d9', rewardCash: 280000, rewardRep: 110, rewardCase: 1, rewardPlate: { txt: 'МРК404', reg: '78', style: 5 }, rewardTag: 'Долг Саньки закрыт',
        intro: 'Твой кент задолжал докам. Выиграешь на мокром бетоне — спишем долг и заберёшь кассу.',
        onWin: 'Чисто сработано! Передай Саньке, что мы в расчёте.',
        onLose: 'Поплыл на лужах! Здесь нужна мягкая подвеска и холодная голова.'
      },
      {
        id: 'boss_sneg', chapterId: 3, name: 'Снежный Барс', title: 'Призрак Перевала', dk: 2, dist: 402, wet: 1,
        carMatchRe: /porsche|gt-?r|r35|812|lambo|m5/i, carCol: 7, carExt: { sp: 3, tint: 3, hl: 1, kit: 2, exh: 3, hood: 1, low: 1, neo: 1, rim: 10 },
        hpMul: 1.05, mechanic: 'cold_precision',
        mechanicName: 'Холодная точность',
        mechanicDesc: 'Босс не ошибается в переключениях, но каждый твой ИДЕАЛЬНЫЙ шифт даёт усиленный толчок.',
        tip: 'Лови зелёную зону тахометра на каждой передаче (85–96%) без перекрутов.',
        accent: '#7aa7d9', rewardCash: 520000, rewardRep: 160, rewardCase: 2, rewardPlate: { txt: 'БРС999', reg: '777', style: 1 }, rewardTag: 'Знак Перевала',
        intro: 'Здесь не греют резину — здесь чувствуют сцепление кончиками пальцев.',
        onWin: 'Ты поймал ритм дороги. Перевал признаёт тебя.',
        onLose: 'Слишком много суеты на старте. Успокой правую ногу.'
      },
      {
        id: 'boss_voron', chapterId: 4, name: 'Ворон', title: 'Глава Синдиката', dk: 6, dist: 804, wet: 0,
        carMatchRe: /812|ferrari|bugatti|mclaren|koenig|gt-?r/i, carCol: 8, carExt: { sp: 4, tint: 2, hl: 3, kit: 3, exh: 3, hood: 1, low: 3, neo: 2, rim: 12 },
        hpMul: 1.07, mechanic: 'long_804_king',
        mechanicName: 'Король длинной прямой (804м)',
        mechanicDesc: '804 метра: Ворон разгоняется особенно мощно после 400м и дожимает овербустом к финишу.',
        tip: 'Удлини главную пару под максималку и экономь Овербуст на финальные 300 метров.',
        accent: '#b83242', rewardCash: 1500000, rewardRep: 320, rewardCase: 2, rewardPlate: { txt: 'ВРН001', reg: '777', style: 3 }, rewardTag: 'Корона Города',
        intro: 'Ты прошёл путь от однушки до Элитного района. Но на 804 метрах король здесь один.',
        onWin: 'Город твой. Ты реально поднялся с самого низа и сломал систему.',
        onLose: 'Красивая история, но на вершине нет места вторым.'
      }
    ],

    CLIENT_ORDERS: [
      { id: 'co_drift_dark', client: 'Артём «Боком»', car: 'Nissan 350Z', task: 'Жёсткая подвеска (8+), шины ур.3+.', req: { stiffMin: 8, tireLv: 3 }, pay: 28000, rep: 18 },
      { id: 'co_sleeper',    client: 'Виктор из Промзоны', car: 'Слипер', task: 'Мотор ур.5+, без спойлера, сток диски.', req: { engLv: 5, noWing: true, stockRim: true }, pay: 36000, rep: 24 },
      { id: 'co_drag_launch',client: 'Макс «Стрип»', car: 'Nissan GT-R R35', task: 'Главная пара 4.10+, сцепление ур.4+, N2O.', req: { fdMin: 4.1, cltLv: 4, n2oLv: 1 }, pay: 62000, rep: 32 },
      { id: 'co_vip_clean',  client: 'Инвестор Сити', car: 'Ferrari 812', task: 'Установлен винил, шины и турбина 95%+.', req: { vinyl: true, fullMaint: true }, pay: 95000, rep: 45 }
    ],
    MEETUPS: [
      { id: 'mt_embank', name: 'Сходка у Порта',      dk: 3, minPi: 180, pot: 45000,  reward: 'Банк $45K', desc: 'Ночная дуэль на банк.' },
      { id: 'mt_air',    name: 'Ночная Взлётка 804м', dk: 7, minPi: 420, pot: 140000, reward: 'Банк $140K', desc: 'Заезд на максимальную скорость.' },
      { id: 'mt_under',  name: 'Закрытый клуб',       dk: 4, minPi: 750, pot: 380000, reward: 'Банк $380K', desc: 'Элитная сходка с риском облавы.' }
    ],
    STEALTH_CFG: { engineOffCoolMul: 2.8, shadowZoneCoolMul: 3.2 },
    WEATHER_TRAPS: [
      { id: 'w_clear',  name: 'Сухой асфальт', gripMul: 1.00, bonusMul: 1.00 },
      { id: 'w_rain',   name: 'Ливень',        gripMul: 0.82, bonusMul: 1.30 },
      { id: 'w_ice',    name: 'Гололёд',       gripMul: 0.72, bonusMul: 1.45 },
      { id: 'w_fog',    name: 'Густой туман',  gripMul: 0.94, bonusMul: 1.25 }
    ],
    STREET_DUEL_CFG: { dist: 280, minBet: 2500, maxBet: 75000, cooldownSec: 20 },
    SEASON_CONTRACTS: [
      { id: 'sc_0', dk: 0, title: 'Хозяин Центра',       goals: { drag: 3, jobs: 2 }, prize: 65000,  rewardTag: 'Скидка 15% на свапы' },
      { id: 'sc_1', dk: 1, title: 'Железо Промзоны',     goals: { drag: 4, jobs: 3 }, prize: 110000, rewardTag: 'Деталь со свалки' },
      { id: 'sc_3', dk: 3, title: 'Контрабандист Доков', goals: { drag: 5, jobs: 3 }, prize: 220000, rewardTag: 'Контейнер Порта' },
      { id: 'sc_6', dk: 6, title: 'Тень Бизнес-Сити',    goals: { drag: 6, jobs: 4 }, prize: 650000, rewardTag: 'Эксклюзивный винил' }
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
      'асфальт':         { idealStiff: [6, 9], idealFd: [3.6, 4.1], bonus: 1.05, hint: 'Подвеска 6–9, пара 3.6–4.1' },
      'клейкий стрип':   { idealStiff: [8, 10], idealFd: [3.9, 4.5], bonus: 1.08, hint: 'Подвеска 8–10, пара 3.9–4.5' },
      'влажный асфальт': { idealStiff: [3, 6], idealFd: [3.1, 3.6], bonus: 1.07, hint: 'Подвеска 3–6, пара 3.1–3.6' },
      'бетон/лужи':      { idealStiff: [3, 6], idealFd: [3.1, 3.6], bonus: 1.07, hint: 'Подвеска 3–6, длинная пара' },
      'бетон/кочки':     { idealStiff: [2, 5], idealFd: [3.4, 3.9], bonus: 1.08, hint: 'Подвеска 2–5 против кочек' },
      'снег/лёд':        { idealStiff: [1, 4], idealFd: [2.9, 3.4], bonus: 1.10, hint: 'Подвеска 1–4, пара 2.9–3.4' }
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
    UG_HYPER_UPGRADE: { baseCost: 2400000, addHp: 500, unlimited: true, name: 'Подпольный форсаж +500 л.с.' },
    MULTI_CASE_MAX: 1, // Кейсы открываются строго по одному с анимацией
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
