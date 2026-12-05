(() => {
  'use strict';

  const D = window.NDData;
  if (!D) return;
  D._expLoaded = true;

  // =========================================================================
  // 0. ПРОЗРАЧНЫЙ МОСТ WEBSOCKET (ПОВЕРХ online.js, СИНХРОНИЗАЦИЯ ДОМОВ И КЛАНОВ)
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
        if (window.__ND_WS_QUEUE.length < 40) window.__ND_WS_QUEUE.push(raw);
      } catch {}
      return false;
    };

    function computeTruePlayerShowcase() {
      const ND = window.ND;
      const cars = window.NDData?.CARS || [];
      if (!ND?.S || !cars.length) return null;
      const S = ND.S;
      const owned = Object.keys(S.o || {}).filter(k => S.o[k]).map(Number).filter(i => i >= 0 && i < cars.length);
      if (!owned.length) owned.push(Math.max(0, Math.min(cars.length - 1, Number(S.cur) || 0)));

      let bestCi = Math.max(0, Math.min(cars.length - 1, Number(S.cur) || 0));
      let bestHp = Math.round(Number(ND.stats?.(bestCi)?.hp) || Number(cars[bestCi]?.hp) || 100);
      let carsVal = 0;

      for (const ci of owned) {
        const hp = Math.round(Number(ND.stats?.(ci)?.hp) || Number(cars[ci]?.hp) || 100);
        carsVal += Number(cars[ci]?.pr) || 0;
        if (hp > bestHp) {
          bestHp = hp;
          bestCi = ci;
        }
      }
      const bestCol = Number(ND.st?.(bestCi)?.c) || 0;
      const curCi = Math.max(0, Math.min(cars.length - 1, Number(S.cur) || 0));
      const curHp = Math.round(Number(ND.stats?.(curCi)?.hp) || Number(cars[curCi]?.hp) || 100);
      const netWorth = Math.max(0, Math.round((Number(S.cash) || 0) + carsVal));
      return { car: curCi, hp: curHp, bestCar: bestCi, bestCarHp: bestHp, maxHp: bestHp, bestCarCol: bestCol, carsCount: owned.length, netWorth };
    }

    function WrappedWS(url, protocols) {
      const ws = protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
      if (typeof url === 'string' && (!window.ND_WS_URL || url.includes('onrender.com') || url === window.ND_WS_URL)) {
        window.__ND_WS = ws;
        const origSend = ws.send.bind(ws);
        ws.send = data => {
          if (typeof data === 'string' && (data.includes('"hello"') || data.includes('"upd"'))) {
            try {
              const obj = JSON.parse(data);
              if (obj && (obj.t === 'hello' || obj.t === 'upd')) {
                const sc = computeTruePlayerShowcase();
                if (sc) Object.assign(obj, sc);
                return origSend(JSON.stringify(obj));
              }
            } catch {}
          }
          return origSend(data);
        };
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
  // 1. АВТОМОБИЛИ И ТОЧНАЯ ГЕОМЕТРИЯ КОЛЁС (БЕЗ БЕЛЫХ ПОДЛОЖЕК, ТОЧНО В АРКАХ)
  // =========================================================================
  const NEW_CARS = [
    {
      id: 'nissan_350z',
      n: 'Nissei 350Z',
      hp: 306, w: 1465, pr: 245000, len: 4.31, t: 'a', g: 6,
      eng: 'v6', rpmMax: 7500, tb: false, drive: 'rwd', cls: 'B',
      cat: 'JDM',
      desc: 'Заднеприводное купе Z33 с ровным балансом под уличный драг и дрифт.',
      matchRe: /350|z33|fairlady/i,
      wheelFix: { rx: 0.205, fx: 0.798, cy: 0.745, r: 0.081, lockAxle: true }
    },
    {
      id: 'nissan_gtr_r35',
      n: 'Nissei GT-R R35',
      hp: 600, w: 1740, pr: 1850000, len: 4.71, t: 's', g: 6,
      eng: 'v6', rpmMax: 7400, tb: true, drive: 'awd', cls: 'S',
      cat: 'JDM',
      desc: 'Полный привод ATTESA и уверенный старт на любом покрытии.',
      src: 'cars/custom/nissan_gtr.jpg',
      matchRe: /gt-?r\s*r?35/i,
      wheelFix: { rx: 0.196, fx: 0.817, cy: 0.755, r: 0.078, lockAxle: true }
    },
    {
      id: 'ferrari_812_sf',
      n: 'Ferrano 812 Superfast',
      hp: 800, w: 1525, pr: 6800000, len: 4.66, t: 'x', g: 7,
      eng: 'v12', rpmMax: 8900, tb: false, drive: 'rwd', cls: 'X',
      cat: 'SUP',
      desc: 'Атмосферный V12 на 8900 об/мин для длинной прямой и высоких скоростей.',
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
      desc: 'Флагманский битурбо V12 на карбон-титановом шасси.',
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

  D.calcUgHyperCost = stageIdx => {
    const stg = Math.max(0, Math.floor(Number(stageIdx) || 0));
    const cash = Math.round(2400000 * Math.pow(1.65, Math.min(22, stg)));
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
  // 3. СИСТЕМА ДОМОВ, РАЙОН ДОМОВ (160 ПРОНУМЕРОВАННЫХ УЧАСТКОВ) И ГАРАЖ
  // =========================================================================
  const HOME_CLASSES = {
    econ:      { id: 'econ',      label: 'Эконом',    baseSlots: 2,  maxSlots: 4,  slotUpgradeCost: 18000,  workshopCost: 85000,  theme: 'box' },
    townhouse: { id: 'townhouse', label: 'Таунхаус',  baseSlots: 5,  maxSlots: 9,  slotUpgradeCost: 48000,  workshopCost: 165000, theme: 'loft' },
    loft:      { id: 'loft',      label: 'Лофт',      baseSlots: 8,  maxSlots: 14, slotUpgradeCost: 85000,  workshopCost: 260000, theme: 'loft' },
    cottage:   { id: 'cottage',   label: 'Коттедж',   baseSlots: 12, maxSlots: 20, slotUpgradeCost: 140000, workshopCost: 360000, theme: 'club' },
    penthouse: { id: 'penthouse', label: 'Пентхаус',  baseSlots: 18, maxSlots: 30, slotUpgradeCost: 240000, workshopCost: 0,      theme: 'club',   hasBuiltInWorkshop: true },
    mansion:   { id: 'mansion',   label: 'Особняк',   baseSlots: 24, maxSlots: 40, slotUpgradeCost: 360000, workshopCost: 0,      theme: 'bunker', hasBuiltInWorkshop: true }
  };

  // 18 просторных проработанных участков 6 разных архитектур в 2.5D Жилом районе
  const DISTRICT_PLOTS = [
    // Квартал Эконом (левая сторона, ул. Тихая)
    { id: 'apt_1',    plotNo: 1,  cls: 'econ',      clsLabel: 'Эконом',   name: 'Однушка · ул. Тихая, д. 1',       short: 'Однушка · д. 1',   street: 'ул. Тихая',          dk: 0, cost: 0,        x: 340,  y: 340,  facing: 's', desc: 'Стартовая однушка с металлическим гаражом во дворе.' },
    { id: 'plot_2',   plotNo: 2,  cls: 'econ',      clsLabel: 'Эконом',   name: 'Эконом-блок · ул. Тихая, д. 2',   short: 'Эконом · д. 2',    street: 'ул. Тихая',          dk: 0, cost: 75000,    x: 680,  y: 340,  facing: 's', desc: 'Уютная панелька с расширенной парковкой на 4 авто.' },
    { id: 'plot_3',   plotNo: 3,  cls: 'econ',      clsLabel: 'Эконом',   name: 'Эконом-блок · ул. Тихая, д. 3',   short: 'Эконом · д. 3',    street: 'ул. Тихая',          dk: 0, cost: 92000,    x: 340,  y: 780,  facing: 'n', desc: 'Кирпичный дом эконом-класса рядом со сквером.' },

    // Квартал Таунхаусов (ул. Каштановая)
    { id: 'house_14', plotNo: 4,  cls: 'townhouse', clsLabel: 'Таунхаус', name: 'Таунхаус · Каштановая, д. 4',     short: 'Таунхаус · д. 4',  street: 'Каштановая аллея',   dk: 3, cost: 185000,   x: 680,  y: 780,  facing: 'n', desc: 'Кирпичный двухэтажный дом с крытым гаражом и двором.' },
    { id: 'plot_5',   plotNo: 5,  cls: 'townhouse', clsLabel: 'Таунхаус', name: 'Таунхаус · Каштановая, д. 5',     short: 'Таунхаус · д. 5',  street: 'Каштановая аллея',   dk: 3, cost: 220000,   x: 340,  y: 1180, facing: 's', desc: 'Таунхаус с зелёным газоном и тёплым боксом.' },
    { id: 'plot_6',   plotNo: 6,  cls: 'townhouse', clsLabel: 'Таунхаус', name: 'Таунхаус · Каштановая, д. 6',     short: 'Таунхаус · д. 6',  street: 'Каштановая аллея',   dk: 3, cost: 265000,   x: 680,  y: 1180, facing: 's', desc: 'Угловой таунхаус с видом на парк и пруд.' },

    // Квартал Лофтов (Индустриальный бульвар, центр-север)
    { id: 'house_42', plotNo: 7,  cls: 'loft',      clsLabel: 'Лофт',     name: 'Лофт-резиденция · уч. 7',         short: 'Лофт · уч. 7',     street: 'Бульвар Мастеров',   dk: 4, cost: 540000,   x: 1140, y: 340,  facing: 's', desc: 'Стильный лофт с панорамными окнами и террасой на крыше.' },
    { id: 'plot_8',   plotNo: 8,  cls: 'loft',      clsLabel: 'Лофт',     name: 'Лофт-ангар · уч. 8',              short: 'Лофт · уч. 8',     street: 'Бульвар Мастеров',   dk: 4, cost: 680000,   x: 1520, y: 340,  facing: 's', desc: 'Двухуровневый лофт с широким гаражом-боксом.' },
    { id: 'plot_9',   plotNo: 9,  cls: 'loft',      clsLabel: 'Лофт',     name: 'Студия-лофт · уч. 9',             short: 'Лофт · уч. 9',     street: 'Бульвар Мастеров',   dk: 4, cost: 790000,   x: 1140, y: 1180, facing: 's', desc: 'Современный лофт у центрального фонтана.' },

    // Квартал Коттеджей (Береговой проезд)
    { id: 'plot_10',  plotNo: 10, cls: 'cottage',   clsLabel: 'Коттедж',  name: 'Коттедж у пруда · уч. 10',        short: 'Коттедж · уч. 10', street: 'Береговой проезд',   dk: 6, cost: 1350000,  x: 1520, y: 1180, facing: 's', desc: 'Светлый загородный дом с эркером, садом и двойным гаражом.' },
    { id: 'mansion_108', plotNo: 11, cls: 'cottage', clsLabel: 'Коттедж', name: 'Коттедж Побережья · уч. 11',      short: 'Коттедж · уч. 11', street: 'Береговой проезд',   dk: 6, cost: 1750000,  x: 1960, y: 340,  facing: 's', desc: 'Просторный коттедж с беседкой и подсветкой двора.' },
    { id: 'plot_12',  plotNo: 12, cls: 'cottage',   clsLabel: 'Коттедж',  name: 'Загородная вилла · уч. 12',       short: 'Коттедж · уч. 12', street: 'Береговой проезд',   dk: 6, cost: 2150000,  x: 2340, y: 340,  facing: 's', desc: 'Коттедж с просторной площадкой на 12 автомобилей.' },

    // Квартал Пентхаусов (Башни Сити, правый фланг)
    { id: 'plot_13',  plotNo: 13, cls: 'penthouse', clsLabel: 'Пентхаус', name: 'Пентхаус «Аврора» · д. 13',       short: 'Пентхаус · д. 13', street: 'Проспект Высоток',   dk: 6, cost: 3400000,  x: 1960, y: 780,  facing: 'n', desc: 'Стеклянная башня с пентхаусом, крышной площадкой и мастерской.' },
    { id: 'plot_14',  plotNo: 14, cls: 'penthouse', clsLabel: 'Пентхаус', name: 'Пентхаус «Зенит» · д. 14',        short: 'Пентхаус · д. 14', street: 'Проспект Высоток',   dk: 6, cost: 4200000,  x: 2340, y: 780,  facing: 'n', desc: 'Высотный пентхаус с панорамным лифтом для авто и мастерской.' },

    // Линия Особняков (Юго-восток, элитная аллея с бассейнами)
    { id: 'plot_15',  plotNo: 15, cls: 'mansion',   clsLabel: 'Особняк',  name: 'Резиденция «Золотой Берег» · 15', short: 'Особняк · уч. 15', street: 'Аллея Особняков',    dk: 6, cost: 5800000,  x: 1960, y: 1180, facing: 's', desc: 'Элитная вилла с подсвеченным бассейном и шоурум-гаражом.' },
    { id: 'mansion_155', plotNo: 16, cls: 'mansion', clsLabel: 'Особняк', name: 'Особняк Синдиката · уч. 16',      short: 'Особняк · уч. 16', street: 'Аллея Особняков',    dk: 6, cost: 8500000,  x: 2340, y: 1180, facing: 's', desc: 'Флагманская резиденция с двумя крыльями, бассейном и про-мастерской.' }
  ].map(p => {
    const cfg = HOME_CLASSES[p.cls] || HOME_CLASSES.econ;
    return {
      ...p,
      baseSlots: cfg.baseSlots,
      maxSlots: cfg.maxSlots,
      slotUpgradeCost: cfg.slotUpgradeCost,
      workshopCost: cfg.workshopCost,
      hasBuiltInWorkshop: !!cfg.hasBuiltInWorkshop,
      theme: cfg.theme,
      roomStyle: p.cls === 'econ' ? 'apt' : (p.cls === 'townhouse' ? 'town' : (p.cls === 'loft' ? 'loft' : (p.cls === 'cottage' || p.cls === 'penthouse' ? 'villa' : 'mansion')))
    };
  });

  const HOMES = DISTRICT_PLOTS.slice(0);

  function getHomeById(id) {
    if (!id) return DISTRICT_PLOTS[0];
    const direct = DISTRICT_PLOTS.find(h => h.id === id);
    if (direct) return direct;
    // Обратная совместимость со старыми plot_N сохранениями
    const m = String(id).match(/^plot_(\d+)$/);
    if (m) {
      const idx = Math.max(0, Math.min(DISTRICT_PLOTS.length - 1, (Number(m[1]) - 1) % DISTRICT_PLOTS.length));
      return DISTRICT_PLOTS[idx];
    }
    return DISTRICT_PLOTS[0];
  }

  // Строгая ёмкость гаража дома: счётчик занятых мест НИКОГДА не превышает вместимость (нет бага 94/40!)
  function getHomeCapacity(saveObj) {
    const hm = saveObj?.exp?.home;
    const def = getHomeById(hm?.currentId || 'apt_1');
    const extra = Math.max(0, Number(hm?.extraSlots?.[def.id]) || 0);
    return Math.min(def.maxSlots, def.baseSlots + extra);
  }

  function syncParkedCars(saveObj) {
    if (!saveObj || !saveObj.o) return { parked: [], reserve: [], capacity: 2 };
    const capacity = getHomeCapacity(saveObj);
    const ownedIds = Object.keys(saveObj.o)
      .filter(k => saveObj.o[k])
      .map(k => Number(k))
      .filter(n => Number.isFinite(n) && n >= 0 && n < D.CARS.length);

    if (!saveObj.exp) saveObj.exp = {};
    if (!saveObj.exp.home) saveObj.exp.home = { currentId: 'apt_1', owned: { apt_1: 1 }, extraSlots: {}, workshops: {}, atHome: true, atWorkshop: false, mapDk: 0 };
    const hm = saveObj.exp.home;

    // Берём ранее припаркованные валидные машины, строго не больше capacity
    let parked = Array.isArray(hm.parkedCars)
      ? hm.parkedCars.map(Number).filter(id => ownedIds.includes(id))
      : [];
    parked = [...new Set(parked)];

    // Текущая выбранная машина всегда должна быть в гараже
    const curId = Number(saveObj.cur);
    if (ownedIds.includes(curId) && !parked.includes(curId)) {
      if (parked.length >= capacity) parked.pop();
      parked.unshift(curId);
    }

    // Дозаполняем свободные места гаража остальными купленными машинами до capacity
    for (const id of ownedIds) {
      if (parked.length >= capacity) break;
      if (!parked.includes(id)) parked.push(id);
    }

    // Гарантируем, что parked.length <= capacity
    if (parked.length > capacity) parked = parked.slice(0, capacity);
    hm.parkedCars = parked;

    const reserve = ownedIds.filter(id => !parked.includes(id));
    return { parked, reserve, capacity };
  }

  D.GARAGE_SLOT_BASE = 2;
  D.GARAGE_SLOT_MAX = 40;
  D.calcSlotCost = () => {
    const hm = window.ND?.S?.exp?.home;
    const def = getHomeById(hm?.currentId || 'apt_1');
    return def.slotUpgradeCost || 25000;
  };
  D.getHomeById = getHomeById;
  D.getHomeCapacity = getHomeCapacity;
  D.calcHomeSlots = getHomeCapacity;
  D.syncParkedCars = syncParkedCars;

  // =========================================================================
  // 4. ЕДИНЫЙ ПАКЕТ ДАННЫХ EXP (БЕЗ ЭМОДЗИ, КЕЙСЫ ТОЛЬКО x1 В БРАУЗЕРЕ)
  // =========================================================================
  D.EXP = {
    HOMES,
    HOME_CLASSES,
    DISTRICT_PLOTS,
    CITY_WORKSHOP_DK: 1,

    PROLOGUE: {
      friendName: 'Санька',
      friendRole: 'Друг',
      introSlides: [
        { speaker: 'Ты', side: 'left', text: 'Опять съёмная однушка, дождь за стеклом и пустой карман. Пора всё менять.' },
        { speaker: 'Санька', side: 'right', text: 'Вставай, брат. После всего, что было, можно жёстко подняться. Во дворе уже греется моя машина.' },
        { speaker: 'Санька', side: 'right', text: 'Сегодня ночной старт в Центре. Проедешь чисто на 402 метра — ключи от твоей первой машины забираем сразу после финиша.' }
      ],
      winDialogue: [
        { speaker: 'Санька', side: 'right', text: 'Сильный старт. Уговор в силе: выбирай одну из трёх машин на площадке — загоним её прямо в гараж твоей квартиры.' }
      ],
      starterSpecs: [
        {
          id: 'st_classic',
          title: 'Задний привод · Классика',
          tagline: 'Резкий подхват со старта и простой запас под турбо.',
          matchRe: /vaz|2107|2105|lada|жигул|bm|e30|e36|mark|chaser/i,
          fallbackIdx: 0
        },
        {
          id: 'st_jdm',
          title: 'Лёгкий городской хэтч',
          tagline: 'Минимальный вес и стабильный разгон без лишнего букса.',
          matchRe: /civic|golf|2108|2109|2114|priora|integra|crx/i,
          fallbackIdx: 1
        },
        {
          id: 'st_coupe',
          title: 'Уличное купе',
          tagline: 'Ровная полка момента и высокий потолок максимальной скорости.',
          matchRe: /silvia|240sx|350|s13|s14|miata|rx|eclipse|celica/i,
          fallbackIdx: 2
        }
      ]
    },

    DRAG_RIVALS: {
      street: [
        { name: 'Костя Клён', initials: 'КК', style: 'launch', styleLabel: 'Резкий старт', pre: 'Не спи на светофоре.', win: 'Старт у тебя действительно бодрый.', lose: 'Сначала прогрей резину, потом вызывай.' },
        { name: 'Дима Сокол', initials: 'ДС', style: 'topend', styleLabel: 'Тяга на верхах', pre: 'Посмотрим, как машина едет после сотни.', win: 'Удержал темп до самого финиша.', lose: 'На длинной прямой тебе не хватает тяги.' },
        { name: 'Лера VTEC', initials: 'ЛВ', style: 'precision', styleLabel: 'Точные шифты', pre: 'Чистые переключения решают заезд.', win: 'Чётко отработал коробкой.', lose: 'Перекручиваешь мотор и теряешь доли секунды.' }
      ],
      pro: [
        { name: 'Макс Стрип', initials: 'МС', style: 'launch', styleLabel: 'Мощный лаунч', pre: 'В Про-лиге ошибки не прощают.', win: 'Сильный заезд, засчитано.', lose: 'С таким стартом здесь не выиграть.' },
        { name: 'Артём Буст', initials: 'АБ', style: 'topend', styleLabel: 'Поздний накат', pre: 'На второй половине трассы я тебя достану.', win: 'Отрыв удержал грамотно.', lose: 'Наддув на верхах решил исход.' },
        { name: 'Кира GT', initials: 'КГ', style: 'precision', styleLabel: 'Ровный темп', pre: 'Ни одного лишнего метра букса.', win: 'Сегодня ты оказался быстрее.', lose: 'Подстрой главную пару и возвращайся.' }
      ],
      elite: [
        { name: 'Виктор Синдикат', initials: 'ВС', style: 'precision', styleLabel: 'Элитный расчёт', pre: 'Здесь решает каждая сотая секунды.', win: 'Редкая точность. Город запомнит.', lose: 'До элиты ещё нужно дотянуться.' },
        { name: 'Разор-99', initials: 'Р9', style: 'launch', styleLabel: 'Агрессивный старт', pre: 'Уходи с полосы, пока турбина цела.', win: 'Выдержал прессинг и вывез финиш.', lose: 'Забрал заезд прямо с линии.' },
        { name: 'Тень V12', initials: 'Т12', style: 'topend', styleLabel: 'Король финиша', pre: 'После 200 км/ч начинается моя трасса.', win: 'Безумный темп на финишной прямой.', lose: 'На высокой скорости тебе не хватило запаса.' }
      ]
    },

    // Сбалансированные боссы (Коршун честно побеждается за 1-3 попытки при рекомендуемом тюнинге!)
    BOSSES_EXT: [
      {
        id: 'boss_korshun', chapterId: 0, name: 'Коршун', title: 'Король Центра', dk: 0, dist: 402, wet: 0,
        carMatchRe: /350|silvia|skyline|mark|e36|bmw/i, carCol: 2, carExt: { sp: 2, tint: 2, hl: 2, kit: 2, exh: 1, hood: 1, low: 2, neo: 5, rim: 2 },
        hpMul: 0.74, recPi: 105, mechanic: 'launch_pressure',
        mechanicName: 'Агрессивный лаунч',
        mechanicDesc: 'Сильно уходит со старта, но теряет тягу после 260 м.',
        tip: 'Три способа победить: идеальные зелёные шифты, экономия нитро до 200 м или мягкий старт без букса.',
        accent: '#e5a443', rewardCash: 65000, rewardRep: 45, rewardCase: 0, rewardPlate: { txt: 'КРШ777', reg: '77', style: 3 }, rewardTag: 'Кубок Центра',
        intro: 'Дружок Саньки решил залезть на мою улицу? Посмотрим, выдержишь ли мой старт.',
        onWin: 'Удержался и обошёл на верхах. Центр теперь знает твоё имя.',
        onLose: 'Слишком много букса на линии. Подкрути передачи и возвращайся.'
      },
      {
        id: 'boss_valera', chapterId: 1, name: 'Валера Дизель', title: 'Хозяин Промзоны', dk: 1, dist: 402, wet: 0,
        carMatchRe: /supra|chaser|evo|subaru|rx|gt-?r/i, carCol: 0, carExt: { sp: 3, tint: 2, hl: 3, kit: 3, exh: 2, hood: 2, low: 2, neo: 2, rim: 6 },
        hpMul: 0.81, recPi: 175, mechanic: 'overboost_burst',
        mechanicName: 'Двойной передув',
        mechanicDesc: 'Два всплеска наддува в середине трассы.',
        tip: 'Сохрани Овербуст на 55-85% трассы и переключайся строго в зелёной зоне.',
        accent: '#d13b4c', rewardCash: 145000, rewardRep: 75, rewardCase: 1, rewardPlate: { txt: 'ДЗЛ001', reg: '99', style: 2 }, rewardTag: 'Ключ от Промзоны',
        intro: 'Мои турбины собирались руками, а не с витрины. Покажи своё железо.',
        onWin: 'Крепкий мотор и холодная голова. Ключ от Промзоны твой.',
        onLose: 'Не хватило давления в середине дистанции. Загляни в мастерскую.'
      },
      {
        id: 'boss_moryak', chapterId: 2, name: 'Моряк', title: 'Смотрящий Порта', dk: 4, dist: 402, wet: 1,
        carMatchRe: /gt-?r|sti|evo|audi|rs|m4|m3/i, carCol: 5, carExt: { sp: 2, tint: 2, hl: 1, kit: 2, exh: 1, hood: 0, low: 1, neo: 1, rim: 4 },
        hpMul: 0.83, recPi: 260, mechanic: 'wet_grip',
        mechanicName: 'Мокрый бетон Доков',
        mechanicDesc: 'Дождь на бетоне: перегазовка на старте срывает колёса в букс.',
        tip: 'Стартуй без красной зоны и смягчи подвеску до 3-6.',
        accent: '#4da3ff', rewardCash: 280000, rewardRep: 110, rewardCase: 1, rewardPlate: { txt: 'МРК404', reg: '78', style: 5 }, rewardTag: 'Долг закрыт',
        intro: 'Твой кент задолжал Докам. Выиграешь под дождём — мы в расчёте.',
        onWin: 'Чисто сработано. Долг Саньки закрыт, касса твоя.',
        onLose: 'Поплыл на лужах. Настрой подвеску и стартуй плавнее.'
      },
      {
        id: 'boss_sneg', chapterId: 3, name: 'Снежный Барс', title: 'Призрак Перевала', dk: 2, dist: 402, wet: 1,
        carMatchRe: /porsche|gt-?r|r35|812|lambo|m5/i, carCol: 7, carExt: { sp: 3, tint: 3, hl: 1, kit: 2, exh: 3, hood: 1, low: 1, neo: 1, rim: 10 },
        hpMul: 0.85, recPi: 360, mechanic: 'cold_precision',
        mechanicName: 'Холодная точность',
        mechanicDesc: 'Босс почти не ошибается, но каждый твой идеальный шифт даёт усиленный рывок.',
        tip: 'Попадай в зелёную зону тахометра без ранних переключений.',
        accent: '#7db4e8', rewardCash: 520000, rewardRep: 160, rewardCase: 2, rewardPlate: { txt: 'БРС999', reg: '777', style: 1 }, rewardTag: 'Знак Перевала',
        intro: 'Здесь не греют резину — здесь чувствуют сцепление на каждом метре.',
        onWin: 'Идеальный ритм. Перевал признаёт тебя.',
        onLose: 'Слишком много суеты на переключениях.'
      },
      {
        id: 'boss_voron', chapterId: 4, name: 'Ворон', title: 'Глава Синдиката', dk: 6, dist: 804, wet: 0,
        carMatchRe: /812|ferrano|ferrari|bugatti|mclaren|koenig|gt-?r/i, carCol: 8, carExt: { sp: 4, tint: 2, hl: 3, kit: 3, exh: 3, hood: 1, low: 3, neo: 2, rim: 12 },
        hpMul: 0.87, recPi: 500, mechanic: 'long_804_king',
        mechanicName: 'Король прямой 804 м',
        mechanicDesc: 'Длинная трасса 804 м: мощный дожим после 400 м и поздний буст.',
        tip: 'Удлини главную пару под максималку и держи Овербуст на финальные 300 м.',
        accent: '#d13b4c', rewardCash: 1500000, rewardRep: 320, rewardCase: 2, rewardPlate: { txt: 'ВРН001', reg: '777', style: 3 }, rewardTag: 'Корона Города',
        intro: 'Ты прошёл путь от однушки до Элитного района. Но на 804 метрах король здесь один.',
        onWin: 'Город твой. Ты поднялся с самого низа и сломал систему.',
        onLose: 'Красивая попытка, но на вершине нет места вторым.'
      }
      ,{
        id: 'boss_rogov', chapterId: 5, name: 'Капитан Рогов', title: 'Отдел «Перехват»', dk: 6, dist: 402, wet: 0,
        carMatchRe: /m5|rs|audi|m4|m3|evo/i, carCol: 1, carExt: { sp: 2, tint: 3, hl: 3, kit: 2, exh: 2, hood: 0, low: 1, neo: 0, rim: 3 },
        hpMul: 0.88, recPi: 560, mechanic: 'police_pursuit',
        mechanicName: 'Тактика преследования',
        mechanicDesc: 'Рогов держит дистанцию и дожимает на финише, если ты ошибся в середине.',
        tip: 'Не допускай ошибок на 40-70% трассы: именно там Рогов отрывается.',
        accent: '#4da3ff', rewardCash: 2200000, rewardRep: 380, rewardCase: 2, rewardPlate: { txt: 'ПРХ112', reg: '77', style: 2 }, rewardTag: 'Жетон Перехвата',
        intro: 'Корона пустует, а город не любит пустоты. Я здесь, чтобы навести порядок.',
        onWin: 'Чистый заезд. Придётся признать: ты быстрее закона.',
        onLose: 'Ошибка в середине дистанции. Закон такого не прощает.'
      },
      {
        id: 'boss_taras', chapterId: 6, name: 'Тарас Ржавый', title: 'Вожак клана «Ржавые»', dk: 1, dist: 402, wet: 0,
        carMatchRe: /supra|chaser|evo|rx|gt-?r|sti/i, carCol: 3, carExt: { sp: 3, tint: 1, hl: 2, kit: 3, exh: 3, hood: 2, low: 2, neo: 3, rim: 7 },
        hpMul: 0.89, recPi: 640, mechanic: 'clan_rush',
        mechanicName: 'Натиск клана',
        mechanicDesc: 'Тарас рвёт со старта и держит темп до 300 м, затем теряет сцепление.',
        tip: 'Пережди первые 300 м без нитро и обойди на верхних передачах.',
        accent: '#c4622d', rewardCash: 2800000, rewardRep: 420, rewardCase: 2, rewardPlate: { txt: 'РЖВ666', reg: '99', style: 4 }, rewardTag: 'Район Ржавых',
        intro: 'Промзона держится на нашем железе. Хочешь район — отними его на прямой.',
        onWin: 'Район твой. Клан признаёт силу, а не слова.',
        onLose: 'Не удержал темп. Район остаётся за Ржавыми.'
      },
      {
        id: 'boss_mika', chapterId: 7, name: 'Мика Дрифт', title: 'Королева Перевала', dk: 2, dist: 402, wet: 1,
        carMatchRe: /350|silvia|86|rx|mark|e36/i, carCol: 6, carExt: { sp: 2, tint: 2, hl: 2, kit: 3, exh: 2, hood: 1, low: 3, neo: 6, rim: 9 },
        hpMul: 0.90, recPi: 720, mechanic: 'drift_slide',
        mechanicName: 'Боковой занос',
        mechanicDesc: 'Мика теряет скорость в заносе на выходе, но выигрывает на скользком покрытии.',
        tip: 'Мягкая подвеска и плавный старт: на мокром асфальте ровный газ быстрее.',
        accent: '#d65db1', rewardCash: 3400000, rewardRep: 460, rewardCase: 2, rewardPlate: { txt: 'МКА777', reg: '78', style: 5 }, rewardTag: 'Лента Перевала',
        intro: 'Здесь не гонят в лоб. Здесь танцуют на грани сцепления.',
        onWin: 'Ты нашёл свою линию. Перевал твой.',
        onLose: 'Слишком много газа на выходе. Смягчи подвеску.'
      },
      {
        id: 'boss_arhitektor', chapterId: 8, name: 'Архитектор', title: 'Хозяин Закрытого круга', dk: 4, dist: 804, wet: 0,
        carMatchRe: /812|ferrano|ferrari|bugatti|mclaren|koenig|gt-?r/i, carCol: 9, carExt: { sp: 4, tint: 3, hl: 3, kit: 3, exh: 3, hood: 1, low: 3, neo: 4, rim: 12 },
        hpMul: 0.91, recPi: 850, mechanic: 'long_804_king',
        mechanicName: 'Идеальный расчёт',
        mechanicDesc: 'Архитектор считает трассу заранее: ровный темп и точный финишный дожим.',
        tip: 'Ты не обгонишь расчёт, но можно сломать ритм серией зелёных шифтов.',
        accent: '#e5e8f0', rewardCash: 6000000, rewardRep: 700, rewardCase: 2, rewardPlate: { txt: 'АРХ001', reg: '777', style: 1 }, rewardTag: 'Ключ Закрытого круга',
        intro: 'Я строил этот город по чертежам. Покажи, что ты — не ошибка в расчёте.',
        onWin: 'Чертёж изменён. Закрытый круг теперь твой.',
        onLose: 'В расчёте всё сходится. Пересчитай свой тюнинг.'
      }
    ],

    STORY_CHAPTERS: [
      { id: 0, title: 'Глава 1 · Подъём со дна', dk: 0, bossId: 'boss_korshun', summary: 'Санька выводит тебя на ночные старты Центра. Пройди связного Жору и вызови Коршуна.' },
      { id: 1, title: 'Глава 2 · Железо Промзоны', dk: 1, bossId: 'boss_valera', summary: 'Кира помогает разобрать тактику против двойного буста Валеры Дизеля.' },
      { id: 2, title: 'Глава 3 · Доки и Контрабанда', dk: 4, bossId: 'boss_moryak', summary: 'Санька влип в долг в Порту. Забери кассу на мокром бетоне против Моряка.' },
      { id: 3, title: 'Глава 4 · Ночной Перевал', dk: 2, bossId: 'boss_sneg', summary: 'Холодный горный асфальт и испытание идеальных шифтов против Снежного Барса.' },
      { id: 4, title: 'Глава 5 · Вершина Синдиката', dk: 6, bossId: 'boss_voron', summary: 'Финал на 804 метрах против Ворона за Корону Города.' },
      { id: 5, title: 'Глава 6 · Тень Короны', dk: 6, bossId: 'boss_rogov', summary: 'После падения Ворона город делят. Перехват, кланы и одиночки. Выбери сторону.' },
      { id: 6, title: 'Глава 7 · Война кланов', dk: 1, bossId: 'boss_taras', summary: 'Ржавые держат Промзону. Отними район заездами или заключи сделку.' },
      { id: 7, title: 'Глава 8 · Танец на Перевале', dk: 2, bossId: 'boss_mika', summary: 'Дрифт-сцена Перевала. Мокрый асфальт и боковой занос.' },
      { id: 8, title: 'Глава 9 · Закрытый круг', dk: 4, bossId: 'boss_arhitektor', summary: 'Человек, который строил систему. Финал сезона на 804 метрах.' }
    ],

    // Нелегальные задания (в Браузере -> вкладка «Нелегальное»)
    ILLEGAL_JOBS: [
      { id: 'il_heist',  op: 'heist',  title: 'Угон: заказной спорткар', riskLabel: 'Риск высокий',       riskPct: 82, payText: '$115 000 – $380 000', desc: 'Взломай замок на точке и уйди от 3-звёздочной облавы с шипами.' },
      { id: 'il_convoy', op: 'convoy', title: 'Перехват каравана Синдиката', riskLabel: 'Риск очень высокий', riskPct: 95, payText: '$165 000 + Кейс',    desc: 'Догони броневик с охраной, вскрой тараном и доставь груз.' },
      { id: 'il_vip',    op: 'vip',    title: 'Перегон и VIP-эскорт',   riskLabel: 'Риск средний',       riskPct: 58, payText: '$92 000 × 3',         desc: 'Проведи машину через две контрольные точки, отбиваясь от засад.' },
      { id: 'il_purge',  op: 'purge',  title: 'Ночная контрабанда',     riskLabel: 'Риск высокий',       riskPct: 78, payText: '$178 000',            desc: 'Забери 4 ящика контрабанды по городу быстрее трёх соперников.' },
      { id: 'il_sprint', op: 'sprint', title: 'Нелегальный стрит-спринт', riskLabel: 'Риск умеренный',    riskPct: 45, payText: '$35 000+',            desc: 'Свободный заезд через 4 точки города среди трафика.' }
    ],

    // Оригинальные кейсы берутся напрямую из window.NDData.CASES / window.NDContainers

    CLIENT_ORDERS: [
      { id: 'co_drift_dark',  client: 'Артём Боком',        car: 'Nissei 350Z',     task: 'Жёсткая подвеска (8+), шины ур. 3+.',          req: { stiffMin: 8, tireLv: 3 }, pay: 28000, rep: 18 },
      { id: 'co_sleeper',     client: 'Виктор из Промзоны', car: 'Слипер',          task: 'Мотор ур. 5+, без спойлера, сток диски.',      req: { engLv: 5, noWing: true, stockRim: true }, pay: 36000, rep: 24 },
      { id: 'co_drag_launch', client: 'Макс Стрип',         car: 'Nissei GT-R R35', task: 'Главная пара 4.10+, сцепление ур. 4+, N2O.',   req: { fdMin: 4.1, cltLv: 4, n2oLv: 1 }, pay: 62000, rep: 32 },
      { id: 'co_vip_clean',   client: 'Инвестор Сити',      car: 'Ferrano 812',     task: 'Установлен винил, шины и турбина 95%+.',       req: { vinyl: true, fullMaint: true }, pay: 95000, rep: 45 }
    ],
    MEETUPS: [
      { id: 'mt_embank', name: 'Сходка у Порта',       dk: 3, minPi: 180, pot: 45000,  reward: 'Банк $45K',  desc: 'Ночная дуэль на банк.' },
      { id: 'mt_air',    name: 'Ночная Взлётка 804 м', dk: 7, minPi: 420, pot: 140000, reward: 'Банк $140K', desc: 'Заезд на максимальную скорость.' },
      { id: 'mt_under',  name: 'Закрытый клуб',        dk: 4, minPi: 750, pot: 380000, reward: 'Банк $380K', desc: 'Элитная сходка с риском облавы.' }
    ],
    STEALTH_CFG: { engineOffCoolMul: 2.8, shadowZoneCoolMul: 3.2 },
    WEATHER_TRAPS: [
      { id: 'w_clear', name: 'Сухой асфальт', gripMul: 1.00, bonusMul: 1.00 },
      { id: 'w_rain',  name: 'Ливень',        gripMul: 0.82, bonusMul: 1.30 },
      { id: 'w_ice',   name: 'Гололёд',       gripMul: 0.72, bonusMul: 1.45 },
      { id: 'w_fog',   name: 'Густой туман',  gripMul: 0.94, bonusMul: 1.25 }
    ],
    STREET_DUEL_CFG: { dist: 280, minBet: 2500, maxBet: 75000, cooldownSec: 20 },
    SEASON_CONTRACTS: [
      { id: 'sc_0', dk: 0, title: 'Хозяин Центра',       goals: { drag: 3, jobs: 2 }, prize: 65000,  rewardTag: 'Скидка 15% на свапы' },
      { id: 'sc_1', dk: 1, title: 'Железо Промзоны',     goals: { drag: 4, jobs: 3 }, prize: 110000, rewardTag: 'Деталь со свалки' },
      { id: 'sc_3', dk: 3, title: 'Контрабандист Доков', goals: { drag: 5, jobs: 3 }, prize: 220000, rewardTag: 'Кейс Порта' },
      { id: 'sc_6', dk: 6, title: 'Тень Бизнес-Сити',    goals: { drag: 6, jobs: 4 }, prize: 650000, rewardTag: 'Эксклюзивный винил' }
    ],
    TELEMETRY_CFG: { idealShiftLow: 0.84, idealShiftHigh: 0.97 },
    HEIST_TARGETS: [
      { id: 'h_gtr',     name: 'Заказной Nissei GT-R',      dk: 3, time: 75, jammerPulse: 16, pay: 95000 },
      { id: 'h_ferrari', name: 'Контрабандная Ferrano 812', dk: 1, time: 70, jammerPulse: 15, pay: 185000 },
      { id: 'h_phantom', name: 'Бронированный Phantom VIP', dk: 6, time: 85, jammerPulse: 14, pay: 420000 }
    ],
    PROJECT_CARS: [
      {
        id: 'proj_silvia', name: 'Project S15 Rust-Spec', baseCost: 18000, rewardCarMatch: /silvia|s15|240sx|350/i,
        partsNeeded: ['Блок цилиндров', 'Кованая поршневая', 'КПП Getrag 6MT', 'Винтовая подвеска', 'Турбокит Garrett', 'Каркас и стёкла'],
        partCost: 22000, bonusDesc: 'Собери 6 узлов — машина попадёт в гараж уже настроенной.'
      },
      {
        id: 'proj_skyline', name: 'Project R34 Junkyard GT', baseCost: 65000, rewardCarMatch: /skyline|r34|gt-?r/i,
        partsNeeded: ['Блок RB26DETT', 'Твин-турбо коллектор', 'Секвентальная КПП', 'Слики Drag-Pro', 'Топливная рейка', 'Карбоновый капот'],
        partCost: 58000, bonusDesc: 'Собери редкий корч с нуля на топовых компонентах.'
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
      { id: 'sp_garrett', name: 'Турбина Garrett-X',     u: 1, maxEdition: 10, bonusPct: 4, pr: 240000, col: '#e5a443' },
      { id: 'sp_2jz',     name: 'Кованый блок 2JZ-Pro',  u: 0, maxEdition: 5,  bonusPct: 5, pr: 480000, col: '#d13b4c' },
      { id: 'sp_slicks',  name: 'Слики Hoosier Drag-S',  u: 2, maxEdition: 12, bonusPct: 4, pr: 190000, col: '#8a6fe8' },
      { id: 'sp_seq',     name: 'Секвентальная КПП Hol', u: 6, maxEdition: 8,  bonusPct: 4, pr: 320000, col: '#4da3ff' }
    ],
    TRUST_TUNE: { cost: 45000, successChance: 0.65, rebuildCost: 65000 },
    UG_HYPER_UPGRADE: { baseCost: 2400000, addHp: 500, unlimited: true, name: 'Подпольный форсаж +500 л.с.' },
    MULTI_CASE_MAX: 1,
    SLEEPER_MODS: [
      { id: 'slp_rust',  name: 'Штампы и матовый лак',      hidePct: 15, pr: 28000 },
      { id: 'slp_quiet', name: 'Тихий выпуск + шильдик 1.3', hidePct: 25, pr: 52000 },
      { id: 'slp_ghost', name: 'Полный Слипер-пакет',       hidePct: 35, pr: 95000 }
    ],

    WARDROBE_CATALOG: {
      top: [
        { id: 'top_hoodie_blk',    name: 'Базовый худи Street',        brand: 'Street',       pr: 0,      minRep: 0,   bossReq: '',             col: '#2d3b59', sub: '#1b2232', kind: 'hoodie', img: 'assets/wardrobe/hoodie_balenci.webp' },
        { id: 'top_long_ovz',      name: 'Оверсайз-лонг Raw',          brand: 'Oversize',     pr: 18000,  minRep: 0,   bossReq: '',             col: '#3b4254', sub: '#232836', kind: 'long',   img: 'assets/wardrobe/long_rick.webp' },
        { id: 'top_jacket_race',   name: 'Гоночная куртка Street Pro', brand: 'Street',       pr: 52000,  minRep: 10,  bossReq: '',             col: '#232c3d', sub: '#e5a443', kind: 'jacket', img: 'assets/wardrobe/jacket_street.webp' },
        { id: 'top_balenci_zip',   name: 'Оверсайз-зипка Balenzo',  brand: 'Balenzo',   pr: 95000,  minRep: 18,  bossReq: '',             col: '#1d2029', sub: '#363c4d', kind: 'hoodie', img: 'assets/wardrobe/hoodie_balenci.webp' },
        { id: 'top_balenci_heavy', name: 'Худи Balenzo Heavy',      brand: 'Balenzo',   pr: 135000, minRep: 30,  bossReq: 'boss_korshun', col: '#141720', sub: '#cfd6e4', kind: 'hoodie', img: 'assets/wardrobe/hoodie_balenci.webp' },
        { id: 'top_rick_long',     name: 'Лонгслив Rik Ovenz Draped', brand: 'Rik Ovenz',   pr: 180000, minRep: 45,  bossReq: '',             col: '#24222b', sub: '#464152', kind: 'long',   img: 'assets/wardrobe/long_rick.webp' },
        { id: 'top_goose_puffer',  name: 'Пуховик Kanada Gus',       brand: 'Kanada Gus', pr: 320000, minRep: 70,  bossReq: 'boss_valera',  col: '#b83242', sub: '#181c26', kind: 'puffer', img: 'assets/wardrobe/puffer_goose.webp' }
      ],
      bottom: [
        { id: 'bot_cargo_blk',     name: 'Широкие карго Street',       brand: 'Street',       pr: 0,      minRep: 0,   bossReq: '',             col: '#1d2538', sub: '#141a29', kind: 'cargo',  img: 'assets/wardrobe/pants_cargo.webp' },
        { id: 'bot_street_jog',    name: 'Уличные штаны Parachute',    brand: 'Street',       pr: 34000,  minRep: 5,   bossReq: '',             col: '#2a3140', sub: '#1c222e', kind: 'cargo',  img: 'assets/wardrobe/pants_cargo.webp' },
        { id: 'bot_balenci_denim', name: 'Baggy Denim Balenzo',     brand: 'Balenzo',   pr: 88000,  minRep: 20,  bossReq: '',             col: '#2c3d59', sub: '#1c273b', kind: 'denim',  img: 'assets/wardrobe/pants_cargo.webp' },
        { id: 'bot_rick_cargo',    name: 'Широкие карго Rik Ovenz',   brand: 'Rik Ovenz',   pr: 165000, minRep: 42,  bossReq: 'boss_korshun', col: '#17171d', sub: '#2e2d38', kind: 'cargo',  img: 'assets/wardrobe/pants_rick.webp' }
      ],
      shoes: [
        { id: 'sh_af1_white',      name: 'Форсы Naik Air Force 1',     brand: 'Naik',         pr: 0,      minRep: 0,   bossReq: '',             col: '#e8edf7', sub: '#c4ccd9', kind: 'af1',    img: 'assets/wardrobe/shoes_af1.webp' },
        { id: 'sh_lanvin_curb',    name: 'Ланвины Lanvier Curb',        brand: 'Lanvier',       pr: 110000, minRep: 20,  bossReq: '',             col: '#3a465e', sub: '#e5a443', kind: 'curb',   img: 'assets/wardrobe/shoes_lanvin.webp' },
        { id: 'sh_dior_b22',       name: 'Диоры Diora B22',             brand: 'Diora',         pr: 195000, minRep: 40,  bossReq: '',             col: '#d9dfe8', sub: '#4da3ff', kind: 'b22',    img: 'assets/wardrobe/shoes_dior.webp' },
        { id: 'sh_dior_b30',       name: 'Диоры Diora B30 Carbon',      brand: 'Diora',         pr: 235000, minRep: 55,  bossReq: 'boss_valera',  col: '#232733', sub: '#7db4e8', kind: 'b30',    img: 'assets/wardrobe/shoes_dior.webp' },
        { id: 'sh_rick_ramones',   name: 'Рик Овенсы Ramones',         brand: 'Rik Ovenz',   pr: 265000, minRep: 65,  bossReq: '',             col: '#16181f', sub: '#f2f5fc', kind: 'rick',   img: 'assets/wardrobe/shoes_rick.webp' },
        { id: 'sh_rick_geo',       name: 'Рик Овенсы Geobasket',       brand: 'Rik Ovenz',   pr: 310000, minRep: 80,  bossReq: 'boss_moryak',  col: '#1e1c24', sub: '#e6dfd3', kind: 'geo',    img: 'assets/wardrobe/shoes_rick.webp' },
        { id: 'sh_balenci_track',  name: 'Траки Balenzo Track',     brand: 'Balenzo',   pr: 355000, minRep: 95,  bossReq: '',             col: '#2b303d', sub: '#e5a443', kind: 'track',  img: 'assets/wardrobe/shoes_track.webp' }
      ],
      head: [
        { id: 'hd_none',           name: 'Без головного убора',        brand: 'База',         pr: 0,      minRep: 0,   bossReq: '',             col: '',        sub: '',        kind: 'none',   img: '' },
        { id: 'hd_cap',            name: 'Кепка Street Snap',          brand: 'Street',       pr: 24000,  minRep: 0,   bossReq: '',             col: '#252d40', sub: '#e5a443', kind: 'cap',    img: 'assets/wardrobe/hat_cap.webp' },
        { id: 'hd_beanie',         name: 'Шапка-бини Knit',            brand: 'Street',       pr: 32000,  minRep: 10,  bossReq: '',             col: '#3c4966', sub: '#252d40', kind: 'beanie', img: 'assets/wardrobe/hat_beanie.webp' },
        { id: 'hd_balaclava',      name: 'Балаклава Night Ops',        brand: 'Syndicate',    pr: 95000,  minRep: 30,  bossReq: '',             col: '#151821', sub: '#d13b4c', kind: 'mask',   img: 'assets/wardrobe/mask_balaclava.webp' },
        { id: 'hd_helmet',         name: 'Шлем Street Carbon',         brand: 'Pro',          pr: 185000, minRep: 55,  bossReq: 'boss_moryak',  col: '#1b2130', sub: '#4da3ff', kind: 'helmet', img: '' }
      ],
      glasses: [
        { id: 'gl_none',           name: 'Без очков',                  brand: 'База',         pr: 0,      minRep: 0,   bossReq: '',             col: '',        kind: 'none' },
        { id: 'gl_balenci',        name: 'Очки Balenzo Shield',     brand: 'Balenzo',   pr: 68000,  minRep: 15,  bossReq: '',             col: '#111520', kind: 'shield' },
        { id: 'gl_amber',          name: 'Ночные очки Amber',          brand: 'Street',       pr: 42000,  minRep: 0,   bossReq: '',             col: '#e5a443', kind: 'aviator' },
        { id: 'gl_cyber',          name: 'Визор Night Spec',           brand: 'Syndicate',    pr: 120000, minRep: 40,  bossReq: '',             col: '#4da3ff', kind: 'visor' }
      ],
      hair: [
        { id: 'hr_short',          name: 'Короткий фейд',              brand: 'База',         pr: 0,      minRep: 0,   col: '#1a1514', kind: 'short' },
        { id: 'hr_crop',           name: 'Текстурный кроп',            brand: 'Стиль',        pr: 12000,  minRep: 0,   col: '#261e1a', kind: 'crop' },
        { id: 'hr_wave',           name: 'Средняя укладка',            brand: 'Стиль',        pr: 16000,  minRep: 0,   col: '#171413', kind: 'wave' },
        { id: 'hr_blonde',         name: 'Пепельный блонд',            brand: 'Стиль',        pr: 22000,  minRep: 10,  col: '#d2cbb8', kind: 'crop' }
      ],
      gloves: [
        { id: 'gv_none',           name: 'Без перчаток',               brand: 'База',         pr: 0,      minRep: 0,   col: '',        kind: 'none' },
        { id: 'gv_leather',        name: 'Кожаные гоночные',           brand: 'Street',       pr: 28000,  minRep: 5,   col: '#1b1d24', kind: 'leather' },
        { id: 'gv_carbon',         name: 'Тактические карбон',         brand: 'Syndicate',    pr: 64000,  minRep: 25,  col: '#2a2229', kind: 'carbon' }
      ],
      pose: [
        { id: 'ps_chill',          name: 'На расслабоне',              desc: 'Свободная уличная стойка с телефоном.' },
        { id: 'ps_ready',          name: 'Собранный гонщик',           desc: 'Подтянутая стойка перед выездом.' },
        { id: 'ps_keys',           name: 'Крутит ключи от тачки',      desc: 'Непринуждённый перехват ключей в руке.' }
      ]
    },

    INTERIOR_CATALOG: {
      bed: [
        { id: 'bed_base',    name: 'Базовая кровать',          pr: 0,      col: '#35486b', frame: '#3b2b22', style: 'bed' },
        { id: 'bed_loft',    name: 'Широкая кровать Loft',     pr: 45000,  col: '#4a3a4f', frame: '#262129', style: 'bed' },
        { id: 'bed_lounge',  name: 'Кожаный диван-лаунж',      pr: 115000, col: '#2b2524', frame: '#181517', style: 'sofa' },
        { id: 'bed_synd',    name: 'Кинг-сайз Синдикат',       pr: 240000, col: '#5c222d', frame: '#1b1822', style: 'king' }
      ],
      desk: [
        { id: 'desk_base',   name: 'Простой стол + монитор',   pr: 0,      wood: '#583f2e', scr: '#6cb8ff', monitors: 1 },
        { id: 'desk_dual',   name: 'Игровой стол (2 экрана)',  pr: 65000,  wood: '#252936', scr: '#4da3ff', monitors: 2 },
        { id: 'desk_tele',   name: 'Стрит-станция телеметрии', pr: 175000, wood: '#1c202c', scr: '#3cc47c', monitors: 3 }
      ],
      rug: [
        { id: 'rug_base',    name: 'Классический ковёр',       pr: 0,      c1: '#472531', c2: '#8b4e60', c3: '#d4a35e' },
        { id: 'rug_slate',   name: 'Графитовый минимал',       pr: 28000,  c1: '#232938', c2: '#394359', c3: '#4da3ff' },
        { id: 'rug_street',  name: 'Ковёр Street Art',         pr: 72000,  c1: '#1d2433', c2: '#b83242', c3: '#e5a443' },
        { id: 'rug_lux',     name: 'Премиум-ковёр Gold',       pr: 155000, c1: '#262228', c2: '#544530', c3: '#f2c86b' }
      ],
      light: [
        { id: 'lt_warm',     name: 'Тёплый ламповый',          pr: 0,      lampCol: '#ffba6b', hemiTop: '#88a8d8', accent: '#e5a443' },
        { id: 'lt_night',    name: 'Приглушённый ночной',      pr: 24000,  lampCol: '#9eb8e8', hemiTop: '#5c78a8', accent: '#4da3ff' },
        { id: 'lt_cold',     name: 'Спокойный холодный',       pr: 42000,  lampCol: '#b8dcff', hemiTop: '#8cbce8', accent: '#7bc2ff' },
        { id: 'lt_amber',    name: 'Атмосферный неон-янтарь',  pr: 95000,  lampCol: '#ff9654', hemiTop: '#7c6ba8', accent: '#e5a443' }
      ],
      poster: [
        { id: 'pst_street',  name: 'Постер Street Night',      pr: 0,      kind: 'street' },
        { id: 'pst_mycar',   name: 'Постер твоей текущей тачки', pr: 48000, kind: 'mycar' },
        { id: 'pst_map',     name: 'Карта ночных маршрутов',   pr: 82000,  kind: 'map' }
      ]
    },

    DEALERS_CATALOG: [
      {
        id: 'dealer_fast', name: 'Семён «Нал»', role: 'Быстрый скупщик',
        avatar: 'assets/portraits/dealer_1.webp', initials: 'СН', accent: '#3cc47c',
        baseOfferMul: 0.74, maxOfferMul: 0.84, maxPatience: 4,
        desc: 'Берёт любую машину сразу и без лишних вопросов, но ниже рынка.'
      },
      {
        id: 'dealer_tuner', name: 'Артур «Турбо»', role: 'Ценитель тюнинга',
        avatar: 'assets/portraits/dealer_2.webp', initials: 'АТ', accent: '#e5a443',
        baseOfferMul: 0.86, maxOfferMul: 1.16, maxPatience: 3,
        desc: 'Хорошо доплачивает за прокачку мотора, турбину и стайлинг. Не любит наглый торг.'
      },
      {
        id: 'dealer_collector', name: 'Виктор «Редкий»', role: 'Коллекционер',
        avatar: 'assets/portraits/dealer_3.webp', initials: 'ВР', accent: '#8a6fe8',
        baseOfferMul: 0.92, maxOfferMul: 1.32, maxPatience: 2,
        desc: 'Охотится за спорткарами и классом A/S/X. Даёт максимум, но быстро уходит при отказе.'
      }
    ],

    USED_DEFECTS: {
      turbo_wear:   { id: 'turbo_wear',   name: 'Свистит турбина',      repairRatio: 0.14, desc: 'Потеря ~6% тяги на высоких оборотах и повышенный нагрев буста.' },
      clutch_slip:  { id: 'clutch_slip',  name: 'Уставшее сцепление',   repairRatio: 0.11, desc: 'Повышенный букс и потеря темпа на переключениях.' },
      bad_align:    { id: 'bad_align',    name: 'Сбит развал-схождение', repairRatio: 0.09, desc: 'Машину слегка тянет на кочках и влажном асфальте.' },
      engine_knock: { id: 'engine_knock', name: 'Стук в поршневой',     repairRatio: 0.18, desc: 'Снижена максимальная отдача мотора на 7% до переборки.' }
    },

    DYNAMIC_SECTORS_BY_DK: {
      0: [
        { a: 0.00, b: 0.42, type: 'dry',    label: 'Сухой асфальт',   grip: 1.00, col: '#2a3345' },
        { a: 0.42, b: 0.74, type: 'wet',    label: 'Влажный участок', grip: 0.84, col: '#274666' },
        { a: 0.74, b: 1.00, type: 'sticky', label: 'Клейкий стрип',   grip: 1.09, col: '#3a2230' }
      ],
      1: [
        { a: 0.00, b: 0.36, type: 'dry',    label: 'Прогретый бетон', grip: 1.00, col: '#2a3140' },
        { a: 0.36, b: 0.70, type: 'joints', label: 'Стыки плит',      grip: 0.87, col: '#3b352c' },
        { a: 0.70, b: 1.00, type: 'dry',    label: 'Ровный финиш',    grip: 1.03, col: '#252d3d' }
      ],
      2: [
        { a: 0.00, b: 0.35, type: 'wet',    label: 'Сырой асфальт',   grip: 0.88, col: '#284562' },
        { a: 0.35, b: 0.68, type: 'ice',    label: 'Наледь',          grip: 0.76, col: '#345d78' },
        { a: 0.68, b: 1.00, type: 'dry',    label: 'Чистая полоса',   grip: 1.02, col: '#2a3345' }
      ],
      3: [
        { a: 0.00, b: 0.45, type: 'sticky', label: 'Стрит-зацеп',     grip: 1.06, col: '#382330' },
        { a: 0.45, b: 0.78, type: 'joints', label: 'Старые латки',    grip: 0.86, col: '#3a342c' },
        { a: 0.78, b: 1.00, type: 'dry',    label: 'Ночной проспект', grip: 1.01, col: '#252d3d' }
      ],
      4: [
        { a: 0.00, b: 0.38, type: 'dry',    label: 'Бетон причала',   grip: 0.98, col: '#2a3140' },
        { a: 0.38, b: 0.76, type: 'wet',    label: 'Лужи доков',      grip: 0.80, col: '#224666' },
        { a: 0.76, b: 1.00, type: 'sticky', label: 'Прорезиненный',   grip: 1.08, col: '#36222f' }
      ]
    },

    LEGEND_BOARD_SEED: [
      { ts: Date.now() - 3600000, dk: 0, type: 'record', text: 'Рекорд 402 м в Центре: 8.642 с (Nissei GT-R R35)' },
      { ts: Date.now() - 2400000, dk: 3, type: 'pink',   text: 'В Порту открыт сезон ставок и аукционов' }
    ]
  };

  // =========================================================================
  // 5. ХЕЛПЕРЫ ГАРДЕРОБА, ИНТЕРЬЕРА, КОФЕ-БАФА, УЗНАВАЕМОСТИ, ДЕФЕКТОВ И СЕКТОРОВ
  // =========================================================================
  D.ensureWardrobe = saveObj => {
    if (!saveObj) return null;
    if (!saveObj.exp) saveObj.exp = {};
    if (!saveObj.exp.wardrobe || typeof saveObj.exp.wardrobe !== 'object') {
      saveObj.exp.wardrobe = {
        owned: {
          top_hoodie_blk: 1, bot_cargo_blk: 1, sh_af1_white: 1,
          hd_none: 1, gl_none: 1, hr_short: 1, gv_none: 1
        },
        eq: {
          top: 'top_hoodie_blk', bottom: 'bot_cargo_blk', shoes: 'sh_af1_white',
          head: 'hd_none', glasses: 'gl_none', hair: 'hr_short', gloves: 'gv_none', pose: 'ps_chill'
        }
      };
    }
    const w = saveObj.exp.wardrobe;
    if (!w.owned) w.owned = {};
    if (!w.eq) w.eq = {};
    ['top_hoodie_blk', 'bot_cargo_blk', 'sh_af1_white', 'hd_none', 'gl_none', 'hr_short', 'gv_none'].forEach(k => { w.owned[k] = 1; });
    w.eq.top = w.eq.top || 'top_hoodie_blk';
    w.eq.bottom = w.eq.bottom || 'bot_cargo_blk';
    w.eq.shoes = w.eq.shoes || 'sh_af1_white';
    w.eq.head = w.eq.head || 'hd_none';
    w.eq.glasses = w.eq.glasses || 'gl_none';
    w.eq.hair = w.eq.hair || 'hr_short';
    w.eq.gloves = w.eq.gloves || 'gv_none';
    w.eq.pose = w.eq.pose || 'ps_chill';
    return w;
  };

  D.getEquippedOutfit = saveObj => {
    const w = D.ensureWardrobe(saveObj || window.ND?.S);
    const cat = D.EXP?.WARDROBE_CATALOG || {};
    const find = (slot, id) => (cat[slot] || []).find(x => x.id === id) || (cat[slot] || [])[0] || {};
    return {
      top:     find('top', w?.eq?.top),
      bottom:  find('bottom', w?.eq?.bottom),
      shoes:   find('shoes', w?.eq?.shoes),
      head:    find('head', w?.eq?.head),
      glasses: find('glasses', w?.eq?.glasses),
      hair:    find('hair', w?.eq?.hair),
      gloves:  find('gloves', w?.eq?.gloves),
      pose:    find('pose', w?.eq?.pose)
    };
  };

  D.ensureInterior = saveObj => {
    if (!saveObj) return null;
    if (!saveObj.exp) saveObj.exp = {};
    if (!saveObj.exp.interior || typeof saveObj.exp.interior !== 'object') {
      saveObj.exp.interior = {
        owned: { bed_base: 1, desk_base: 1, rug_base: 1, lt_warm: 1, pst_street: 1 },
        eq: { bed: 'bed_base', desk: 'desk_base', rug: 'rug_base', light: 'lt_warm', poster: 'pst_street' }
      };
    }
    const intr = saveObj.exp.interior;
    if (!intr.owned) intr.owned = {};
    if (!intr.eq) intr.eq = {};
    ['bed_base', 'desk_base', 'rug_base', 'lt_warm', 'pst_street'].forEach(k => { intr.owned[k] = 1; });
    intr.eq.bed = intr.eq.bed || 'bed_base';
    intr.eq.desk = intr.eq.desk || 'desk_base';
    intr.eq.rug = intr.eq.rug || 'rug_base';
    intr.eq.light = intr.eq.light || 'lt_warm';
    intr.eq.poster = intr.eq.poster || 'pst_street';
    return intr;
  };

  D.getEquippedInterior = saveObj => {
    const intr = D.ensureInterior(saveObj || window.ND?.S);
    const cat = D.EXP?.INTERIOR_CATALOG || {};
    const find = (slot, id) => (cat[slot] || []).find(x => x.id === id) || (cat[slot] || [])[0] || {};
    return {
      bed:    find('bed', intr?.eq?.bed),
      desk:   find('desk', intr?.eq?.desk),
      rug:    find('rug', intr?.eq?.rug),
      light:  find('light', intr?.eq?.light),
      poster: find('poster', intr?.eq?.poster)
    };
  };

  // Узнаваемость ("слух" / ориентировка) машины в городе (0..100)
  D.getCarNotoriety = (saveObj, carIdx) => {
    const S = saveObj || window.ND?.S;
    return Math.max(0, Math.min(100, Math.round(Number(S?.exp?.notoriety?.[carIdx]) || 0)));
  };
  D.addCarNotoriety = (saveObj, carIdx, delta) => {
    const S = saveObj || window.ND?.S;
    if (!S) return 0;
    if (!S.exp) S.exp = {};
    if (!S.exp.notoriety) S.exp.notoriety = {};
    const next = Math.max(0, Math.min(100, Math.round((Number(S.exp.notoriety[carIdx]) || 0) + (Number(delta) || 0))));
    S.exp.notoriety[carIdx] = next;
    return next;
  };
  D.resetCarNotoriety = (saveObj, carIdx) => {
    const S = saveObj || window.ND?.S;
    if (!S?.exp?.notoriety) return 0;
    S.exp.notoriety[carIdx] = 0;
    return 0;
  };

  // Кофейный баф из квартиры (grip: +5% старт, rep: +10% репутация на 3 заезда)
  D.getCoffeeBuff = saveObj => {
    const b = (saveObj || window.ND?.S)?.exp?.coffeeBuff;
    if (!b || (Number(b.racesLeft) || 0) <= 0) return null;
    return b;
  };
  D.setCoffeeBuff = (saveObj, type) => {
    const S = saveObj || window.ND?.S;
    if (!S) return null;
    if (!S.exp) S.exp = {};
    S.exp.coffeeBuff = {
      type: type === 'rep' ? 'rep' : 'grip',
      label: type === 'rep' ? '+10% репутации' : '+5% зацеп на старте',
      racesLeft: 3,
      ts: Date.now()
    };
    return S.exp.coffeeBuff;
  };
  D.consumeCoffeeBuff = saveObj => {
    const S = saveObj || window.ND?.S;
    const b = S?.exp?.coffeeBuff;
    if (!b || (Number(b.racesLeft) || 0) <= 0) return null;
    b.racesLeft = Math.max(0, (Number(b.racesLeft) || 1) - 1);
    if (b.racesLeft <= 0) delete S.exp.coffeeBuff;
    return b;
  };

  // Скрытые дефекты б/у машин с авторынка
  D.getCarDefect = (saveObj, carIdx) => {
    const S = saveObj || window.ND?.S;
    const rec = S?.exp?.defects?.[carIdx];
    if (!rec || !rec.id) return null;
    const meta = D.EXP?.USED_DEFECTS?.[rec.id];
    return meta ? { ...meta, revealed: !!rec.revealed } : null;
  };
  D.setCarDefect = (saveObj, carIdx, defectId, revealed = false) => {
    const S = saveObj || window.ND?.S;
    if (!S) return;
    if (!S.exp) S.exp = {};
    if (!S.exp.defects) S.exp.defects = {};
    if (!defectId) delete S.exp.defects[carIdx];
    else S.exp.defects[carIdx] = { id: defectId, revealed: !!revealed };
  };
  D.revealCarDefect = (saveObj, carIdx) => {
    const S = saveObj || window.ND?.S;
    if (S?.exp?.defects?.[carIdx]) S.exp.defects[carIdx].revealed = true;
    return D.getCarDefect(S, carIdx);
  };
  D.clearCarDefect = (saveObj, carIdx) => {
    const S = saveObj || window.ND?.S;
    if (S?.exp?.defects) delete S.exp.defects[carIdx];
  };

  // Динамические сектора покрытия по ходу драг-заезда
  D.getDynamicSectors = (dk, distM = 402) => {
    const map = D.EXP?.DYNAMIC_SECTORS_BY_DK || {};
    const raw = map[(Number(dk) || 0) % 5] || map[0] || [];
    const total = Math.max(100, Number(distM) || 402);
    return raw.map(s => ({
      ...s,
      startM: Math.round(s.a * total),
      endM: Math.round(s.b * total)
    }));
  };
  D.getSectorAt = (dk, distM, xM) => {
    const secs = D.getDynamicSectors(dk, distM);
    const xm = Math.max(0, Number(xM) || 0);
    for (const s of secs) {
      if (xm >= s.startM && xm <= s.endM) return s;
    }
    return secs[secs.length - 1] || { type: 'dry', label: 'Сухой асфальт', grip: 1.0, startM: 0, endM: distM || 402 };
  };
})();
