(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const tg = window.Telegram?.WebApp;
  try {
    tg?.ready();
    tg?.expand();
    tg?.disableVerticalSwipes?.();
    tg?.setHeaderColor?.('#0e1118');
    tg?.setBackgroundColor?.('#090b10');
  } catch {}

  const cv = $('#c');
  const m = cv ? cv.getContext('2d') : null;
  const hs = n => { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); };
  const hsl = (c, d) => `hsl(${c[0]} ${c[1]}% ${Math.max(4, Math.min(96, c[2] + d))}%)`;

  function fmt$(n, short = false) {
    n = Math.round(n || 0);
    if (short && Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (short && Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M';
    if (short && Math.abs(n) >= 1e5) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n.toLocaleString('en-US');
  }

  const DATA = window.NDData || {};
  const {
    COL = [[352, 68, 36]], LC = ['#e8ecf4'], CLAN_COLS = ['#9e2634'], GEAR_SETS = { 5: [0, 3.58, 2.18, 1.48, 1.08, 0.84] },
    CARS = [], STARTER_CARS = [25, 26, 27], ORD = [], CLN = {}, CC = [], DIST = [],
    UP_MAX_LV = [12, 12, 10, 8, 8, 8, 8, 10],
    CLASS_HP_CAP = { D: 420, C: 580, B: 820, A: 1150, S: 1650, X: 2800 },
    ENGINE_SWAPS = [{ id: 0, name: 'Штатный блок', addHp: 0, addRpm: 0, eng: null, pr: 0, minCls: 'D', desc: '' }],
    canUseSwap = () => true,
    calcRealisticHp = (base, u) => Math.round(base * (1 + 0.042 * (u?.[0] || 0) + 0.048 * (u?.[1] || 0))),
    calcUpgradeCost = (uIdx, lv) => Math.round(4800 * Math.pow(1.48, lv)),
    GARAGE_SLOT_BASE = 3, GARAGE_SLOT_MAX = 25, calcSlotCost = () => 18000,
    GARAGE_THEMES = [], FUEL_CFG = { max: 100, dragCost: 7.5, refuelBase: 280 },
    TURBO_CFG = { max: 100, dragWear: 4.5, n2oExtraWear: 2.5, repairBase: 950 },
    AVATARS = [], MINI_EVENTS = [], BLACK_CARGO = [], ILLEGAL_RACES = [],
    trackElevation = () => ({ y: 0, slope: 0 }), trackGripAt = () => ({ type: 'asphalt', grip: 1 }),
    BOSSES = [], MAX_CHAR = { id: 'max', rank: 99, name: 'Макс', nick: 'Наставник', bio: '' },
    STORY_ACTS = [], STORY_EPISODES = [], STORY_ENDINGS = {},
    ORDER_POOL = [], CLAN_ACH = [], UP = [], RAR = [], CASES = [], EXT_OPTS = [], PLATE_STYLES = [], TOD_NAMES = []
  } = DATA;

  const FB_CAR = { n: 'Lara 2101', hp: 110, w: 950, pr: 8500, len: 4.1, t: 'd', g: 4, eng: 'i4', rpmMax: 6600, tb: false, drive: 'rwd', cls: 'D', desc: '' };
  const carAt = i => CARS[i] || CARS[0] || FB_CAR;
  const carSrc = i => (CARS[i]?.src) || ('cars/car_' + String(i + 1).padStart(2, '0') + '.webp');
  const clampCar = i => Math.max(0, Math.min(Math.max(0, CARS.length - 1), i || 0));
  const partBuyPrice = (u, tier) => Math.round((RAR[tier]?.[4] || 4200) * (UP[u]?.[1] || 1));
  const getOnlineState = () => window.NDOnline?.state || { connected: false, totalOnline: 1, ping: 0, players: [], byLoc: {}, serverClans: [], friends: [], friendRequests: [], openRooms: [], clanChat: [], matchmaking: {}, leaderboard: { byWealth: [], byHp: [] } };

  // ===== ГЕНЕРАТОР АВАТАРОК (16 ВЕКТОРНЫХ ЭМБЛЕМ) =====
  function avatarSvg(id) {
    const av = AVATARS.find(a => a.id === id) || AVATARS[0] || { bg: '#1c2436', fg: '#e8ecf4', acc: '#c93446', shape: 'helmet' };
    const fg = av.fg, ac = av.acc;
    let body = '';
    switch (av.shape) {
      case 'helmet':
        body = `<path d="M8 21a9 9 0 0 1 16-4v4H8z" fill="${fg}"/><path d="M15 13h8v4h-7z" fill="#101522"/><path d="M9 12a8 8 0 0 1 11-4" stroke="${ac}" stroke-width="2" fill="none"/>`; break;
      case 'turbo':
        body = `<circle cx="15" cy="17" r="7" stroke="${fg}" stroke-width="2.5" fill="none"/><circle cx="15" cy="17" r="2.6" fill="${ac}"/><path d="M15 10h10v4h-4" fill="${fg}"/>`; break;
      case 'piston':
        body = `<rect x="9" y="7" width="14" height="9" rx="2" fill="${fg}"/><path d="M11 10h10M11 13h10" stroke="#101522" stroke-width="1.4"/><path d="M16 16v9M13 25h6" stroke="${ac}" stroke-width="2.6" stroke-linecap="round"/>`; break;
      case 'wheel':
        body = `<circle cx="16" cy="16" r="9" stroke="${fg}" stroke-width="2.6" fill="none"/><circle cx="16" cy="16" r="2.6" fill="${ac}"/><path d="M16 7v6m0 6v6M7 16h6m6 0h6" stroke="${fg}" stroke-width="2"/>`; break;
      case 'crown':
        body = `<path d="M6 22l2-11 5 4 3-7 3 7 5-4 2 11z" fill="${fg}"/><rect x="7" y="23" width="18" height="2.6" rx="1" fill="${ac}"/>`; break;
      case 'flame':
        body = `<path d="M16 5c4 5 7 8 7 13a7 7 0 1 1-14 0c0-3 2-6 4-8 0 2 1 3 2 3-1-3 0-6 1-8z" fill="${fg}"/><circle cx="16" cy="20" r="3" fill="${ac}"/>`; break;
      case 'skull':
        body = `<circle cx="16" cy="14" r="7" fill="${fg}"/><rect x="12" y="19" width="8" height="5" rx="1.5" fill="${fg}"/><circle cx="13.5" cy="14" r="2" fill="#10141f"/><circle cx="18.5" cy="14" r="2" fill="#10141f"/><path d="M15 18h2" stroke="${ac}" stroke-width="2"/>`; break;
      case 'kanji':
        body = `<circle cx="16" cy="16" r="10" fill="${ac}" opacity=".25"/><text x="16" y="21" text-anchor="middle" font-size="15" font-weight="800" fill="${fg}">速</text>`; break;
      case 'wolf':
        body = `<path d="M8 23l2-13 5 4h2l5-4 2 13-8 4z" fill="${fg}"/><circle cx="13" cy="16" r="1.5" fill="${ac}"/><circle cx="19" cy="16" r="1.5" fill="${ac}"/>`; break;
      case 'bolt':
        body = `<path d="M18 5L9 17h6l-2 10 10-13h-6z" fill="${fg}" stroke="${ac}" stroke-width="1"/>`; break;
      case 'flag':
        body = `<path d="M9 25V7h14v10H9" stroke="${fg}" stroke-width="2" fill="none"/><rect x="10" y="8" width="4" height="4" fill="${fg}"/><rect x="18" y="8" width="4" height="4" fill="${fg}"/><rect x="14" y="12" width="4" height="4" fill="${ac}"/>`; break;
      case 'star':
        body = `<path d="M16 5l3.2 6.8 7.4.9-5.5 5.1 1.4 7.3L16 21.6 9.5 25.1l1.4-7.3-5.5-5.1 7.4-.9z" fill="${fg}" stroke="${ac}" stroke-width="1.2"/>`; break;
      case 'v12':
        body = `<text x="16" y="19" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="11" font-weight="800" fill="${fg}">V12</text><rect x="7" y="22" width="18" height="2.4" rx="1" fill="${ac}"/>`; break;
      case 'drift':
        body = `<path d="M6 22c5-2 7-10 13-11 3-.5 5 1 7 3" stroke="${ac}" stroke-width="2.6" fill="none" stroke-linecap="round"/><rect x="10" y="13" width="12" height="6" rx="2" transform="rotate(-24 16 16)" fill="${fg}"/>`; break;
      case 'ghost':
        body = `<path d="M9 24V14a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2z" fill="${fg}"/><circle cx="13.5" cy="14" r="1.6" fill="#101522"/><circle cx="18.5" cy="14" r="1.6" fill="#101522"/>`; break;
      default:
        body = `<path d="M16 6l9 8-9 12-9-12z" fill="${fg}" stroke="${ac}" stroke-width="1.5"/>`; break;
    }
    return `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" fill="${av.bg}"/>${body}</svg>`;
  }

  function safeBossPortrait(b) {
    try {
      if (window.NDBossArt) {
        const src = window.NDBossArt.portraitDataUrl(b);
        if (src) return `<img src="${src}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated">`;
      }
    } catch {}
    const col = b.outfit || '#9e2634', skin = b.skin || '#dfa886';
    return `<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#141824"/><path d="M6 40c2-10 7-13 14-13s12 3 14 13z" fill="${col}"/><circle cx="20" cy="17" r="7.5" fill="${skin}"/><rect x="13" y="8" width="14" height="5" fill="#232838"/></svg>`;
  }

  function safeBossFullBody(b) {
    try {
      if (window.NDBossArt) {
        const src = window.NDBossArt.fullBodyDataUrl(b);
        if (src) return `<img src="${src}" class="boss-sprite">`;
      }
    } catch {}
    const col = b.outfit || '#9e2634', skin = b.skin || '#dfa886';
    return `<svg viewBox="0 0 52 88" class="boss-sprite"><rect x="17" y="49" width="7" height="30" fill="#3b4457"/><rect x="28" y="49" width="7" height="30" fill="#3b4457"/><rect x="16" y="26" width="20" height="24" rx="3" fill="${col}"/><circle cx="26" cy="18" r="7" fill="${skin}"/><rect x="19" y="9" width="14" height="5" fill="#232838"/></svg>`;
  }

  const PART_SVG = [
    '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="12" height="9" rx="2"/><path d="M9 13v4m6-4v4M8 20h8M12 13v7"/></svg>',
    '<svg viewBox="0 0 24 24"><circle cx="11" cy="13" r="6"/><circle cx="11" cy="13" r="2"/><path d="M11 7h8v4h-3"/></svg>',
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5m0 6v5M4 12h5m6 0h5"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M4 16l4-8h8l4 8z"/><path d="M7 16v3m10-3v3M9 12h6"/></svg>',
    '<svg viewBox="0 0 24 24"><rect x="8" y="6" width="8" height="14" rx="3"/><path d="M10 6V3h4v3M12 10v6"/></svg>',
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M16 5a9 9 0 0 1 3 7" stroke-width="3"/></svg>',
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 4v4m0 8v4M4 12h4m8 0h4"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M9 3h6M12 3v3m-4 2l8 2-8 2 8 2-8 2 8 2M12 18v3m-3 0h6"/></svg>'
  ];

  const PLATE_LETS = 'АВЕКМНОРСТУХ';
  const isVipPlate = t => /^(777|001|007|666|888|999)$/.test(t.replace(/\D/g, '')) || /(АМР|ВОР|ЕКХ|ООО|ХХХ|ААА|МММ|ККК)/.test(t);
  function genPlate(seed) {
    const L = n => PLATE_LETS[Math.floor(hs(seed + n) * PLATE_LETS.length)];
    const num = String(100 + Math.floor(hs(seed * 3.7) * 899));
    const reg = ['77', '99', '777', '97', '50', '78', '23', '16', '66', '95'][Math.floor(hs(seed * 7.1) * 10)];
    return { txt: L(1) + num + L(2) + L(3), reg, style: 1, own: { 0: 1, 1: 1 } };
  }
  function plateHtml(pl) {
    if (!pl || !pl.style) return '<span class="badge">БЕЗ НОМЕРА</span>';
    if (pl.style === 5) return `<div class="plate st5"><div class="eu">EU</div><div class="pm">${pl.txt}</div><div class="pr">${pl.reg}</div></div>`;
    return `<div class="plate st${pl.style}"><div class="pm">${pl.txt}</div><div class="pr"><span>${pl.reg}</span>${pl.style === 1 ? '<div class="flag-ru"></div>' : ''}</div></div>`;
  }

  const getSpeaker = rank => rank === 99 ? MAX_CHAR : (BOSSES.find(b => b.rank === rank) || MAX_CHAR);
  const COL_PRICE = 1400;
  const RIM_PRICE = 3200;
  const reqLvl = c => c.pr <= 15000 ? 1 : Math.min(25, Math.max(1, Math.floor(Math.log10(c.pr / 3200) * 3.8)));
  const LEAGUE = elo => elo < 1150 ? ['БРОНЗА', '#cd7f32'] : elo < 1350 ? ['СЕРЕБРО', '#cfd6e0'] : elo < 1600 ? ['ЗОЛОТО', '#e8ba4a'] : elo < 1900 ? ['ПЛАТИНА', '#5cb8ff'] : elo < 2250 ? ['АЛМАЗ', '#b08ef7'] : ['ЛЕГЕНДА', '#e05252'];
  const MIS = [
    ['Выиграй 3 заезда', 'w', 3, 4500],
    ['Победи 3 боссов', 'bw', 3, 14000],
    ['Купи 2 машины', 'b', 2, 12000],
    ['Сделай 6 улучшений', 'u', 6, 16000],
    ['Выполни 5 заказов', 'jobs', 5, 11000],
    ['Выиграй 3 онлайн-заезда', 'ow', 3, 22000]
  ];
  const MODE_LABEL = { free: 'Свободная езда', tag: 'Догонялки', knockout: 'Вышибалы', cops: 'Побег от копов', tandem: 'Тандем-дрифт' };

  function getActiveEvent() {
    if (!MINI_EVENTS.length) return { id: 'none', name: 'ОБЫЧНЫЙ РЕЖИМ', desc: '', cashMul: 1, repMul: 1, fuelDisc: 1, col: '#d99a38', timeLeftStr: '2ч' };
    const slot = Math.floor(Date.now() / (2 * 3600 * 1000));
    const idx = slot % MINI_EVENTS.length;
    const remMs = ((slot + 1) * 2 * 3600 * 1000) - Date.now();
    const mins = Math.max(1, Math.floor(remMs / 60000));
    const h = Math.floor(mins / 60), mm = mins % 60;
    return { ...MINI_EVENTS[idx], timeLeftStr: `${h}ч ${String(mm).padStart(2, '0')}м` };
  }

  const KEY = 'night_drag_v5';
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch {}
  S = Object.assign({
    cash: 0, tro: 0, cur: 25, starterPick: 25, showcaseCar: null, winterMode: 0,
    garSlots: GARAGE_SLOT_BASE, garageTheme: 'box', ownThemes: { box: 1 },
    avatar: 'av_helmet', ownAvatars: { av_helmet: 1, av_turbo: 1, av_piston: 1, av_wheel: 1 },
    rematch: null,
    boss: 0, bossDef: {}, storyEp: 0, align: 0, streak: 0,
    o: {}, st: {}, w: 0, r: 0, b: 0, u: 0, bw: 0, ow: 0, qc: {}, best: {},
    opt: { d: 402, wet: 0, tod: 0, stake: 1 }, day: '', lb: 0, jobs: 0, shine: 0,
    xp: 0, rep: 0, elo: 1000, rv: {}, ta: {}, taw: 0, cityTod: 0, cf: 'ALL',
    inv: [], cases: [0, 0, 0, 0, 0], co: 0, intro: 0, adm: 0,
    clan: null, clanAch: {}, ownStickers: {}, stickerPresets: [null, null, null], claimedGifts: {}, giftLog: [],
    nick: (tg?.initDataUnsafe?.user?.username ? '@' + tg.initDataUnsafe.user.username : (tg?.initDataUnsafe?.user?.first_name || 'RACER')),
    set: {}
  }, S || {});
  S.opt = Object.assign({ d: 402, wet: 0, tod: 0, stake: 1 }, S.opt || {});
  S.set = Object.assign({ js: 1, al: 0.86, flip: 0, snd: 1, vol: 0.65, vib: 1, ctl: 'btn', lowQ: 0 }, S.set);
  if (S.storyEp == null) S.storyEp = S.intro ? 1 : 0;
  if (!S.bossDef) S.bossDef = {};
  if (!S.ownStickers) S.ownStickers = {};
  if (!S.ownThemes) S.ownThemes = { box: 1 };
  if (!S.garageTheme) S.garageTheme = 'box';
  if (!S.ownAvatars) S.ownAvatars = { av_helmet: 1, av_turbo: 1, av_piston: 1, av_wheel: 1 };
  if (!S.avatar) S.avatar = 'av_helmet';
  if (!S.clanAch) S.clanAch = {};
  if (!Array.isArray(S.inv)) S.inv = [];
  if (!Array.isArray(S.cases)) S.cases = [0, 0, 0, 0, 0];
  while (S.cases.length < 5) S.cases.push(0);
  if (!S.claimedGifts) S.claimedGifts = {};
  if (S.cf === 'MOTO') S.cf = 'ALL';

  let motoRefund = 0;
  Object.keys(S.o).forEach(k => {
    const idx = Number(k);
    if (S.o[k] && (!CARS[idx] || CARS[idx].bike)) {
      delete S.o[k];
      delete S.st[k];
      motoRefund += 350000;
    }
  });
  if (motoRefund > 0) S.cash += motoRefund;
  const initOwned = Object.keys(S.o).map(Number).filter(k => S.o[k] && CARS[k]);
  S.garSlots = Math.max(S.garSlots || GARAGE_SLOT_BASE, Math.min(GARAGE_SLOT_MAX, Math.max(GARAGE_SLOT_BASE, initOwned.length)));
  if (!CARS[S.cur] || !S.o[S.cur]) S.cur = initOwned[0] ?? clampCar(25);

  const ownedCars = () => Object.keys(S.o).map(Number).filter(k => S.o[k] && CARS[k]);
  function syncGarageCar() {
    const mine = ownedCars();
    if (mine.length && !S.o[S.cur]) S.cur = mine[0];
    if (S.showcaseCar != null && !S.o[S.showcaseCar]) S.showcaseCar = null;
    if (mine.length > S.garSlots) S.garSlots = Math.min(GARAGE_SLOT_MAX, mine.length);
  }

  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
    window.NDOnline?.saveCloud?.(S);
  };

  // Фракция из сюжета (глава 6): влияет на выплаты, потолок розыска и скорость его спада
  const factionMods = () => {
    const f = S.exp?.story?.faction || '';
    if (f === 'clan') return { cash: 1.10, wantedCap: 5, decay: 1.35 };
    if (f === 'police') return { cash: 0.95, wantedCap: 3, decay: 0.65 };
    if (f === 'solo') return { cash: 1.05, wantedCap: 5, decay: 1 };
    return { cash: 1, wantedCap: 5, decay: 1 };
  };
  window.NDFaction = { mods: factionMods, id: () => S.exp?.story?.faction || '' };
  const clanCashMult = () => (S.clan ? 1 + (S.clan.lvl || 1) * 0.05 : 1) * factionMods().cash;
  const clanTireSave = () => S.clan ? Math.max(0.7, 1 - (S.clan.lvl || 1) * 0.04) : 1;
  const streakMult = () => 1 + Math.min(8, S.streak || 0) * 0.12;

  const st = i => {
    const c = carAt(i), defGr = GEAR_SETS[c.g] || GEAR_SETS[5] || [0, 3.58, 2.18, 1.48, 1.08, 0.84];
    const q = S.st[i] = S.st[i] || {
      c: i % COL.length, u: [0, 0, 0, 0, 0, 0, 0, 0], swap: 0, ownSwaps: { 0: 1 },
      fd: c.g <= 4 ? 4.1 : (c.g >= 7 ? 3.45 : 3.85),
      gr: defGr.slice(1), tire: 100, fuel: 100, turboHp: 100, rideH: 0, suspStiff: 5,
      stickers: [], vinyl: { id: 'none', c1: '', c2: '', op: 0.92 }, ownVinyls: { none: 1 }
    };
    if (!q.fd) q.fd = 3.85;
    if (!Array.isArray(q.gr) || q.gr.length !== c.g) q.gr = defGr.slice(1);
    if (q.tire == null) q.tire = 100;
    if (q.fuel == null) q.fuel = 100;
    if (q.turboHp == null) q.turboHp = 100;
    if (q.rideH == null) q.rideH = 0;
    if (q.suspStiff == null) q.suspStiff = 5;
    if (q.swap == null) q.swap = 0;
    if (!q.ownSwaps) q.ownSwaps = { 0: 1 };
    if (q.swap > 0 && !canUseSwap(c, ENGINE_SWAPS[q.swap])) q.swap = 0;
    if (!Array.isArray(q.stickers)) q.stickers = [];
    if (!q.vinyl) q.vinyl = { id: 'none', c1: '', c2: '', op: 0.92 };
    if (!q.ownVinyls) q.ownVinyls = { none: 1 };
    if (!Array.isArray(q.u)) q.u = [0, 0, 0, 0, 0, 0, 0, 0];
    while (q.u.length < 8) q.u.push(0);
    for (let k = 0; k < 8; k++) q.u[k] = Math.max(0, Math.min(UP_MAX_LV[k] || 10, q.u[k] || 0));

    q.ext = Object.assign({ sp: 0, tint: 0, hl: 0, kit: 0, exh: 0, hood: 0, low: 0, neo: 0, rim: 0 }, q.ext || {});
    if (!q.ownExt) q.ownExt = {};
    if (!q.ownCol) { q.ownCol = {}; q.ownCol[q.c] = 1; q.ownCol[i % COL.length] = 1; }
    if (!q.plate) q.plate = genPlate(i * 17 + 3);
    if (!q.plate.own) q.plate.own = { 0: 1, 1: 1 };
    if (!Array.isArray(q.presets)) q.presets = [null, null, null];
    return q;
  };

  const tireCost = i => {
    const disc = S.garageTheme === 'loft' ? 0.90 : 1.0;
    return Math.round((160 + carAt(i).hp * 1.15 + st(i).u[2] * 95) * disc);
  };
  const refuelCost = i => {
    const q = st(i), need = Math.max(0, 100 - (q.fuel ?? 100));
    if (need <= 0.5) return 0;
    const thDisc = S.garageTheme === 'club' ? 0.85 : 1.0;
    const evDisc = getActiveEvent().fuelDisc || 1.0;
    return Math.max(40, Math.round(need * (FUEL_CFG.refuelBase / 100) * (1 + (carAt(i).hp || 100) / 800) * thDisc * evDisc));
  };
  const turboRepairCost = i => {
    const q = st(i), dmg = Math.max(0, 100 - (q.turboHp ?? 100));
    if (dmg <= 0.5) return 0;
    const evDisc = getActiveEvent().fuelDisc || 1.0;
    return Math.max(120, Math.round(dmg * (TURBO_CFG.repairBase / 100) * (1 + q.u[1] * 0.25) * evDisc));
  };
  function tireGripMult(t) { return t >= 60 ? 1 : (t >= 30 ? 0.88 + (t - 30) / 30 * 0.12 : 0.64 + (t / 30) * 0.24); }
  function wearTires(i, amount) { const q = st(i), f = Math.max(0.45, 1 - q.u[2] * 0.045) * clanTireSave(); q.tire = Math.max(0, +(q.tire - amount * f).toFixed(1)); }
  function wearTurbo(i, amount) {
    const c = carAt(i), q = st(i);
    if (!c.tb && !q.u[1]) return;
    const thSave = S.garageTheme === 'bunker' ? 0.80 : 1.0;
    q.turboHp = Math.max(0, +((q.turboHp ?? 100) - amount * thSave).toFixed(1));
  }

  const stats = i => {
    const c = carAt(i), q = st(i), u = q.u, tm = tireGripMult(q.tire);
    const sw = ENGINE_SWAPS[q.swap || 0] || ENGINE_SWAPS[0];
    const hp = calcRealisticHp(c.hp, u, q.swap || 0, c.cls, q.turboHp ?? 100);
    const w = Math.max(620, c.w - 35 * u[3]);
    const grip = (1 + 0.07 * u[2] + 0.035 * u[7]) * tm;
    const pi = Math.round((hp / w) * 1000 * (0.85 + grip * 0.15));
    const rpmMax = (c.rpmMax || 7800) + (sw.addRpm || 0);
    const eng = sw.eng || c.eng;
    const spdBar = Math.min(100, Math.round((Math.log10(Math.max(10, hp / w * 1000)) * 34) + (c.g - 4) * 5));
    const accBar = Math.min(100, Math.round((Math.log10(Math.max(10, hp / w * 1200)) * 35) + grip * 7));
    const hndBar = Math.min(100, Math.round(35 + u[2] * 3.2 + u[7] * 3.2 + u[5] * 2.2 + q.suspStiff * 1.4));
    return { hp, w, grip, pi, rpmMax, eng, tire: q.tire, fuel: q.fuel, turboHp: q.turboHp, n2o: u[4], brk: 1 + 0.14 * u[5], clt: u[6], sus: u[7], suspStiff: q.suspStiff, gears: c.g, drive: c.drive, spdBar, accBar, hndBar };
  };

  function calcNetWorth() {
    let total = Math.max(0, Math.round(S.cash || 0));
    for (const ci of ownedCars()) {
      total += CARS[ci]?.pr || 0;
      const q = S.st[ci];
      if (q) {
        if (q.swap && ENGINE_SWAPS[q.swap]) total += Math.round(ENGINE_SWAPS[q.swap].pr * 0.7);
        total += (q.u || []).reduce((a, b) => a + (b || 0), 0) * 6500;
      }
    }
    for (const p of S.inv || []) total += p.sell || 0;
    return Math.round(total);
  }

  function calcBestCarMeta() {
    const mine = ownedCars();
    let maxHp = 0, topIdx = S.cur;
    for (const ci of mine) { const hp = stats(ci).hp; if (hp > maxHp) { maxHp = hp; topIdx = ci; } }
    const showIdx = (S.showcaseCar != null && S.o[S.showcaseCar]) ? S.showcaseCar : topIdx;
    const showHp = stats(showIdx).hp;
    return {
      netWorth: calcNetWorth(), maxHp: Math.max(maxHp, showHp),
      bestCar: showIdx, bestCarHp: showHp, bestCarCol: st(showIdx).c || 0, carsCount: Math.max(1, mine.length)
    };
  }

  function streetBasePrize(dk) {
    const curS = stats(S.cur);
    const bestDk = dk != null ? dk : DIST.reduce((acc, d, k) => (S.rep >= d.rep && (S.storyEp || 0) >= (d.unlockEp || 0) ? k : acc), 0);
    const mul = DIST[bestDk]?.payMul || 1;
    const ev = getActiveEvent();
    const base = (1800 + curS.hp * 12 + Math.pow(Math.min(2800, curS.hp), 1.30) * 1.05 + S.tro * 10) * mul;
    return Math.round(base * clanCashMult() * streakMult() * (ev.id === 'ev_street' ? ev.cashMul : 1));
  }

  const PR = v => Math.round(v * (S.opt.d == 804 ? 1.45 : 1) * (S.opt.wet ? 1.35 : 1) * (S.opt.stake == 2 ? 2 : 1));
  const lvl = () => Math.floor(Math.sqrt(S.xp / 75)) + 1;
  const today = () => new Date().toDateString();
  function getTimeOfDay(dk, isCity = false) { const p = isCity ? S.cityTod : S.opt.tod; return p > 0 ? p : (DIST[dk]?.tod || 4); }

  function pickFairCar(targetPi) {
    if (!CARS.length) return 0;
    const sorted = CARS.map((c, i) => ({ i, diff: Math.abs((c.hp / c.w) * 1000 - targetPi) })).sort((a, b) => a.diff - b.diff);
    const top = sorted.slice(0, Math.min(5, sorted.length));
    return top[Math.floor(Math.random() * top.length)].i;
  }

  function selectActiveCar(idx) {
    const ci = clampCar(idx);
    if (!S.o[ci]) return false;
    S.cur = ci;
    save();
    window.NDR?.clearSpr?.();
    window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode);
    return true;
  }

  const RT = {
    mode: 'map', sheet: 'map', garOpen: false, garTab: 0, wsTab: 0, partCat: 0, styleSub: 0, shopSub: 0, ordSub: 0, clanSub: 0, onlSub: 0, lbMode: 'wealth',
    bossTab: 1, bossFilter: 'all', stkCat: 'logo', stkSel: -1, clanSearch: '',
    R: null, T: 0, res: null, toast: '', toastT: 0, storyDlg: null, chalModal: null,
    dy: { run: false, p: 1, rpm: 1100, spin: 0, pitch: 0, flame: 0, boost: 0 },
    PARTS: [], MARKS: [], cityLoc: 0, cityScene: 'open', C: null, J: null, N: [], COP: null, COPS: [], PEDS: [], WS: null, nearSpot: null,
    cam: { x: 0, y: 0 }, zoom: 0.9, zb: 0.9, jy: { on: false, id: -1, x0: 0, y0: 0, x: 0, y: 0 }, K: {}
  };

  function addPart(x, y, vx, vy, life, col, sz, kind = 'dot', grow = 0) {
    if (RT.PARTS.length > 165) RT.PARTS.shift();
    RT.PARTS.push({ x, y, vx, vy, l: life, ml: life, col, sz, kind, grow, alpha: 0.85, laneY: 0 });
  }
  function stepParts(dt) {
    for (let i = RT.PARTS.length - 1; i >= 0; i--) {
      const p = RT.PARTS[i]; p.l -= dt;
      if (p.g) p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.grow) p.sz += p.grow * dt;
      if (p.l <= 0) RT.PARTS.splice(i, 1);
    }
  }
  function say(t, d) { RT.toast = t; RT.toastT = d || 1.1; }
  function buzz(t) { if (!S.set.vib) return; try { tg?.HapticFeedback?.impactOccurred(t || 'light'); } catch {} }

  function applyGraphicsMode() {
    const low = !!S.set.lowQ;
    window.NDMap?.setLowQuality?.(low);
    window.NDR?.setLowQuality?.(low);
    window.NDShaders?.setEnabled?.(!low, cv);
  }

  // ===== ФИЗИКА ДРАГ-ЗАЕЗДА =====
  const mkO = (carIdx, hp, w, grip, n2o, max, gr, fd, brk = 1, clt = 0, sus = 0, stiffSet = 5) => ({
    carIdx, drive: carAt(carIdx).drive || 'rwd', hp, w, grip, max, n2o, gr: [0, ...gr], maxG: gr.length, fd, brk, clt, sus, stiffSet,
    nt0: n2o ? 1.2 + 0.55 * n2o : 1, nt: n2o ? 1.2 + 0.55 * n2o : 0,
    x: 0, v: 0, z: 0, vz: 0, rpm: 1000, gear: 1, lock: 0, gas: false, brkOn: false, nit: false, usedN2o: false,
    slip: 0, slipLevel: 0, bog: 0, bumpSlip: 0, prevSlope: 0, bumpCD: 0,
    punctured: false, hitHaz: {},
    launch: 0, spin: 0, pitch: 0, pv: 0, squat: 0, sv: 0, bounce: 0, bv: 0, sf: 0, infNit: false, chute: 0
  });

  function phys(o, dt, dk, wind = 0, isMe = false) {
    o.sf = Math.max(0, (o.sf || 0) - dt); o.lock = Math.max(0, o.lock - dt);
    o.slip = Math.max(0, o.slip - dt); o.bog = Math.max(0, o.bog - dt);
    o.bumpSlip = Math.max(0, o.bumpSlip - dt); o.bumpCD = Math.max(0, o.bumpCD - dt);

    const oldV = o.v, isRev = o.gear === -1, gRat = isRev ? 3.2 : (o.gr[o.gear] || 0);
    const airborne = o.z > 0.03;
    const disengaged = o.gear === 0 || airborne;
    const er = Math.abs(o.v) / 2 * 60 * gRat * o.fd;

    let tr;
    if (disengaged) tr = o.gas ? o.max : 1050;
    else tr = o.gas ? Math.max(er, Math.abs(o.v) < 15 ? o.launch : 0, 2200) : Math.max(er, 1000);
    o.rpm += (tr - o.rpm) * Math.min(1, dt * 10);

    const damp = 1 + Math.min(12, o.sus) * 0.12 + (o.stiffSet || 5) * 0.05;
    if (o.z > 0 || o.vz > 0) {
      o.vz -= 21.5 * dt; o.z += o.vz * dt;
      if (o.z <= 0) {
        const imp = Math.abs(o.vz); o.z = 0; o.vz = 0;
        o.bv -= Math.min(20, imp * 2.5); o.pv += Math.min(0.32, imp * 0.035);
        o.squat = Math.min(5, o.squat + imp * 0.6); o.bumpSlip = Math.max(o.bumpSlip, Math.min(0.42, imp * 0.045));
        if (imp > 2.2) {
          window.NDR?.spawnHazardSparks?.(o.x, isMe, isMe ? 18 : 8);
          if (isMe) {
            window.NDAudio?.jumpLand?.(Math.min(1, imp / 8.5)); buzz('heavy');
            if (imp > 6.8 && o.sus < 2) { o.v *= 0.94; say('ЖЁСТКАЯ ПОСАДКА!', 1.0); }
          }
        }
      }
    }

    if (RT.R && RT.R.ph === 'go' && window.NDR?.getTrackHazards) {
      for (const hz of window.NDR.getTrackHazards(dk, RT.R.D)) {
        const hid = hz.type + '_' + hz.x;
        if (o.hitHaz[hid]) continue;
        if (Math.abs(o.x - hz.x) < hz.w * 0.45) {
          o.hitHaz[hid] = 1;
          if (hz.type === 'ramp') {
            if (o.v > 13 && o.z <= 0.06) {
              o.vz = Math.min(9.4, (o.v * 0.145) * (hz.h || 1)); o.pv -= 0.55;
              if (isMe) { say('ПОЛЁТ С ТРАМПЛИНА!', 1.2); buzz('medium'); window.NDAudio?.bumpThump?.(0.7); }
            }
          } else if (hz.type === 'spikes' && o.z < 0.28) {
            if (isMe) {
              if (!o.gas || o.brkOn || o.v < 22) {
                wearTires(S.cur, 3.5); o.v *= 0.97; say('ШИПЫ ПРОЙДЕНЫ АККУРАТНО!', 1.1); window.NDAudio?.bumpThump?.(0.5);
              } else {
                o.punctured = true; o.v *= 0.86; o.pv += 0.22; wearTires(S.cur, 18);
                window.NDAudio?.blowout?.(); window.NDR?.spawnHazardSparks?.(o.x, true, 22);
                buzz('heavy'); say('ПРОКОЛ КОЛЕСА!', 1.9);
              }
            } else if (Math.random() < 0.16) { o.v *= 0.91; window.NDR?.spawnHazardSparks?.(o.x, false, 8); }
          } else if (hz.type === 'pothole' && o.z < 0.22) {
            o.bv -= 16; o.pv += 0.22; o.bumpSlip = 0.35;
            window.NDR?.spawnHazardSparks?.(o.x, isMe, 10);
            if (isMe) {
              window.NDAudio?.bumpThump?.(1.0); buzz('medium');
              if (o.gas && o.v > 46 && o.sus < 2 && st(S.cur).tire < 42 && !o.punctured) {
                o.punctured = true; o.v *= 0.88; window.NDAudio?.blowout?.(); say('ПРОБИЛ КОЛЕСО В ЯМЕ!', 1.8);
              } else { o.v *= 0.95; say('УДАР В ЯМУ!', 0.9); }
            }
          }
        }
      }
    }

    const elev = trackElevation(dk, o.x), zone = trackGripAt(dk, o.x);
    const dSlope = Math.abs(elev.slope - (o.prevSlope || 0)); o.prevSlope = elev.slope;
    if (!airborne && o.v > 18 && dSlope > 0.18 && o.bumpCD <= 0) {
      const shock = Math.min(1.6, dSlope * o.v * 0.045 / damp);
      o.bv -= shock * 16; o.pv += (Math.random() - 0.5) * shock * 0.12;
      o.bumpSlip = Math.max(o.bumpSlip, Math.min(0.35, shock * 0.26)); o.bumpCD = 0.26;
      if (isMe) { window.NDAudio?.bumpThump?.(shock * 0.7); if (shock > 0.5) buzz('light'); }
    }

    const vAir = Math.max(0, o.v - wind);
    let a = -0.39 * vAir * Math.abs(vAir) / o.w - (airborne ? 0 : (o.v ? Math.sign(o.v) * (o.punctured ? 0.95 : 0.18) : 0)) - (airborne ? 0 : elev.slope * 0.45);
    if (o.brkOn && !airborne) { const bf = (14.5 + (o.chute ? 9 : 0)) * o.brk * (o.punctured ? 0.75 : 1); if (Math.abs(o.v) < bf * dt) o.v = 0; else a -= Math.sign(o.v) * bf; }
    if (o.nit && (o.nt > 0 || o.infNit)) { o.usedN2o = true; if (!o.infNit) o.nt -= dt; if (o.nt <= 0 && !o.infNit) o.nit = false; }

    let curSlip = 0;
    if (o.gas && !o.lock && !disengaged) {
      if (o.rpm >= o.max) o.rpm = o.max - Math.random() * 180;
      const r = o.rpm / o.max; let pc = Math.min(1, 0.42 + r * 0.86); if (r > 0.93) pc *= 0.9; if (er > o.max) pc = 0.12; if (o.bog > 0) pc *= 0.72;
      const driveGrip = o.drive === 'awd' ? 1.18 : (o.drive === 'fwd' ? 0.93 : 1.0);
      const flatMult = o.punctured ? 0.68 : 1.0;
      const P = o.hp * 745.7 * 0.84 * pc * (o.nit ? 1.38 : 1);
      const F_drive = P / Math.max(Math.abs(o.v), 2.2);
      const F_maxGrip = o.w * 7.8 * o.grip * zone.grip * driveGrip * flatMult * (o.bumpSlip > 0 ? 0.82 : 1);
      if (!isRev && (F_drive > F_maxGrip * 0.95 || o.slip > 0)) {
        const excess = Math.max(0, (F_drive - F_maxGrip * 0.9) / Math.max(1, F_maxGrip));
        curSlip = Math.min(1, Math.max(o.slip > 0 ? 0.82 : 0, excess * 0.85));
        if (o.v > 34) curSlip *= Math.max(0, 1 - (o.v - 34) / 26);
      }
      const F_eff = Math.min(F_drive, F_maxGrip * (1 - curSlip * 0.24)), fAcc = F_eff / o.w;
      if (isRev) { if (o.v > -16) a -= fAcc * 0.55; } else a += fAcc;
    }

    o.slipLevel += (curSlip - o.slipLevel) * Math.min(1, dt * 10);
    if (!airborne && o.slipLevel > 0.12 && !isRev) {
      window.NDR?.spawnLaunchSmoke?.(o.carIdx, o.x, o.v, o.slipLevel, zone.type, isMe);
      if (isMe && RT.R) RT.R.wear += dt * o.slipLevel * 1.2;
    }
    if (!airborne && o.punctured && o.v > 10 && Math.random() < 0.28) window.NDR?.spawnHazardSparks?.(o.x, isMe, 2);

    o.v += a * dt; if (!isRev && o.v < 0 && !o.gas) o.v = 0; if (isRev && o.v < -16) o.v = -16;
    o.x = Math.max(-18, o.x + o.v * dt);
    const wSpd = (o.slipLevel > 0.18 && o.gas && !disengaged) ? Math.max(o.v, 26 + o.slipLevel * 24) : o.v;
    o.spin += wSpd * dt * 2.05;

    const acc = (o.v - oldV) / Math.max(dt, 0.007);
    const driveLift = o.drive === 'rwd' ? 1.48 : (o.drive === 'awd' ? 0.96 : 0.52);
    const stiffFactor = 0.72 + (o.stiffSet || 5) * 0.055 + Math.min(12, o.sus) * 0.04;
    const launchBoost = (o.v < 25 && o.gas && o.gear === 1) ? (1.48 - o.v / 34) : 1.0;

    const tgtPitch = airborne
      ? Math.max(-0.15, Math.min(0.11, -o.vz * 0.018))
      : Math.max(-0.088, Math.min(0.046, -acc * 0.0041 * driveLift * launchBoost / stiffFactor));
    o.pv += (tgtPitch - o.pitch) * (airborne ? 12 : 32) * damp * dt; o.pv *= Math.exp(-(airborne ? 3.5 : 6.2) * damp * dt); o.pitch += o.pv * dt;

    const tgtSquat = airborne ? 0 : Math.max(-0.8, Math.min(5.0, acc * 0.24 * driveLift * launchBoost / stiffFactor));
    o.sv += (tgtSquat - o.squat) * 30 * damp * dt; o.sv *= Math.exp(-6.6 * damp * dt); o.squat += o.sv * dt;

    const tgtB = airborne ? 0 : Math.max(-2.2, Math.min(2.4, acc * 0.028 / damp));
    o.bv += (tgtB - o.bounce) * 36 * dt; o.bv *= Math.exp(-7.6 * dt); o.bounce += o.bv * dt;
  }

  function shiftUp(o, me) {
    if (o.gear >= o.maxG) return;
    if (o.gear < 1) { o.gear++; o.sf = 0.15; if (me) { window.NDAudio?.beep?.(540, 0.05); buzz(); say(o.gear === 0 ? 'НЕЙТРАЛЬ N' : '1-Я ПЕРЕДАЧА', 0.5); } return; }
    const r = o.rpm / o.max, gz = Math.max(0.76, 0.86 - 0.01 * Math.min(10, o.clt)), perf = r > gz && r < 0.985;
    o.gear++; o.sf = 0.28; o.pv -= 0.34; o.sv += 2.4;
    if (me) {
      window.NDAudio?.shift?.(perf, carAt(S.cur).tb || st(S.cur).u[1] > 0); buzz();
      if (perf) { o.lock = Math.max(0.02, 0.06 - 0.006 * Math.min(8, o.clt)); o.v += 1.2 + 0.2 * Math.min(10, o.clt); RT.R.perf++; say('ИДЕАЛЬНО!'); }
      else { o.lock = Math.max(0.07, 0.16 - 0.01 * Math.min(8, o.clt)); say(r <= gz ? 'РАНО' : 'ПОЗДНО'); }
    } else { o.lock = perf ? 0.05 : 0.12; if (perf) o.v += 1.0; }
  }

  function shiftDown(o, me) {
    if (o.gear <= -1) return;
    o.gear--; o.lock = 0.08; o.sf = 0.2; o.pv += 0.15;
    if (me) {
      window.NDAudio?.beep?.(260, 0.05); window.NDAudio?.backfire?.(false); buzz();
      if (o.gear === 0) say('НЕЙТРАЛЬ N', 0.6);
      if (o.gear === -1) say('ЗАДНЯЯ R', 0.7);
    }
  }

  const SHEET_TITLES = {
    bosses: 'ЧЁРНЫЙ СПИСОК И СЮЖЕТ', garage: 'МОЙ ГАРАЖ', workshop: 'АВТОМАСТЕРСКАЯ',
    orders: 'ЗАКАЗЫ, ГРУЗ И НЕЛЕГАЛКИ', shop: 'АВТОСАЛОН И ПОРТ', clan: 'КЛАНЫ ИГРОКОВ',
    online: 'ОНЛАЙН, ТОП И ДРУЗЬЯ', profile: 'ПРОФИЛЬ И АВАТАРКА', settings: 'НАСТРОЙКИ И ГРАФИКА'
  };

  function openSheet(name) {
    if (RT.mode === 'city') window.NDR?.exitCity?.();
    if (RT.mode === 'drift') window.NDDrift?.exit?.(false);
    if (name === 'garage' || name === 'workshop') syncGarageCar();
    if (name === 'online') { window.NDOnline?.requestRoomList?.(); window.NDOnline?.requestLeaderboard?.(); }
    RT.mode = 'map'; RT.sheet = name || 'map';
    RT.garOpen = (RT.sheet === 'garage' || RT.sheet === 'workshop');
    RT.garTab = (RT.sheet === 'workshop' && RT.wsTab === 4) ? 4 : 0;
    document.body.classList.add('mapmode'); document.body.classList.remove('inrace', 'city', 'drift', 'poi-open');
    document.body.classList.toggle('sheet-open', RT.sheet !== 'map');
    document.body.classList.toggle('gar-open', RT.garOpen);
    if (RT.sheet !== 'map') { $('#poiCard')?.classList.add('hidden'); window.NDMap?.clearSelection?.(); }
    if (!RT.garOpen) window.NDShaders?.hide?.(cv);
    window.NDMap?.setActive?.(RT.sheet === 'map');
    if (RT.sheet === 'map') window.NDMap?.refreshPOIs?.();
    ui();
  }
  function enterGarage() { openSheet('garage'); }

  function renderGlobalAlert() {
    const el = $('#alertPop'), ost = getOnlineState();
    if (!el) return;

    if (ost.incomingChallenge) {
      const { ch, from } = ost.incomingChallenge;
      const fCar = carAt(clampCar(from.car));
      const isCarWager = ch.wagerType === 'car';
      const canAccept = isCarWager ? (ownedCars().length >= 1) : (S.cash >= (ch.wagerAmt || 0));
      el.classList.remove('hidden');
      el.innerHTML = `<div class="card" style="border-color:${isCarWager ? 'var(--acc)' : 'var(--crim2)'}">
        <div class="row"><h2>ВАМ ПРЕДЛОЖИЛИ ГОНКУ!</h2><span class="badge r3">${ch.dist || 402}м</span></div>
        <div class="stat-grid">
          <div class="stat-box"><span class="m">СОПЕРНИК</span><b>${from.nick}</b></div>
          <div class="stat-box"><span class="m">РЕЙТИНГ</span><b>LV${from.lvl || 1} · ${from.elo || 1000}</b></div>
          <div class="stat-box"><span class="m">МАШИНА</span><b>${fCar.n.slice(0, 14)}</b></div>
          <div class="stat-box"><span class="m">МОЩНОСТЬ</span><b>${from.hp || 100} л.с.</b></div>
        </div>
        <div class="story-box mono" style="text-align:center;border-color:${isCarWager ? 'var(--acc)' : 'var(--grn)'}">
          ${isCarWager
            ? `<b style="color:var(--acc)">СТАВКА: НА МАШИНЫ (PINK SLIPS)</b><br><span class="m">Твоя машина: ${carAt(S.cur).n}</span>`
            : `СТАВКА: <b style="color:#6ee0a0">${ch.wagerAmt > 0 ? fmt$(ch.wagerAmt, ch.wagerAmt >= 1e6) : 'НА РЕЙТИНГ (БЕСПЛАТНО)'}</b>`}
        </div>
        ${!canAccept ? '<div class="m mono" style="color:#e05252;text-align:center">Недостаточно средств для этой ставки!</div>' : ''}
        <div class="grid2">
          <button class="b crim" data-al="ch_no" data-cid="${ch.id}">ОТКЛОНИТЬ</button>
          <button class="b go" data-al="ch_ok" data-cid="${ch.id}" ${canAccept ? '' : 'disabled'}>ПРИНЯТЬ ▸</button>
        </div>
      </div>`;
      return;
    }

    if (ost.incomingRoomInv) {
      const inv = ost.incomingRoomInv;
      el.classList.remove('hidden');
      el.innerHTML = `<div class="card" style="border-color:var(--blu)">
        <div class="row"><h2>ПРИГЛАШЕНИЕ ОТ ДРУГА</h2><span class="badge">${inv.code}</span></div>
        <div class="m"><b style="color:#fff">${inv.from?.nick || 'Игрок'}</b> зовёт тебя в комнату: <b style="color:var(--acc)">${inv.kind === 'drift' ? 'СОВМЕСТНЫЙ ДРИФТ' : ('ГОРОД · ' + (MODE_LABEL[inv.mode] || 'Свободная езда'))}</b></div>
        <div class="grid2">
          <button class="b" data-al="rm_no">ПОЗЖЕ</button>
          <button class="b go" data-al="rm_ok" data-code="${inv.code}">ВОЙТИ В КОМНАТУ ▸</button>
        </div>
      </div>`;
      return;
    }
    el.classList.add('hidden');
  }

  function openChallengeModal(targetId, targetNick, dk = 0) {
    if (!S.o[S.cur]) { say('СНАЧАЛА ВЫБЕРИ МАШИНУ', 1.2); return; }
    window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode);
    RT.chalModal = { targetId, targetNick: targetNick || 'Игрок', dk, dist: S.opt.d || 402, wagerType: 'cash', wagerAmt: 5000 };
    renderChallengeModal();
  }

  function renderChallengeModal() {
    const cm = RT.chalModal, el = $('#dlg'); if (!cm || !el) return;
    el.classList.remove('hidden');
    const isCar = cm.wagerType === 'car', curCar = carAt(S.cur);
    el.innerHTML = `<div class="card" style="border-color:${isCar ? 'var(--acc)' : 'var(--crim2)'}">
      <div class="row"><h2>ВЫЗОВ: ${cm.targetNick}</h2><span class="badge">LIVE 1v1</span></div>
      <div class="pills">
        <button class="b ${cm.dist === 402 ? 'on' : ''}" data-cm="d" data-v="402">402 м</button>
        <button class="b ${cm.dist === 804 ? 'on' : ''}" data-cm="d" data-v="804">804 м</button>
      </div>
      <div class="pills">
        <button class="b ${!isCar ? 'on' : ''}" data-cm="wt" data-v="cash">НА ДЕНЬГИ ($)</button>
        <button class="b ${isCar ? 'on' : ''}" data-cm="wt" data-v="car">НА МАШИНУ (PINK SLIPS)</button>
      </div>
      ${isCar
        ? `<div class="story-box" style="border-color:var(--acc)">Ставится твоя машина: <b style="color:#fff">${curCar.n}</b> (${stats(S.cur).hp} л.с.). Победитель забирает машину проигравшего!</div>`
        : `<div class="m mono">Сумма ставки (у тебя ${fmt$(S.cash, S.cash >= 1e6)}):</div>
           <input class="text-input" id="cm-amt" type="number" min="0" value="${cm.wagerAmt}">
           <div class="grid4">
             <button class="b" style="padding:5px 2px;font-size:9.5px" data-cm="amt" data-v="0">БЕЗ $</button>
             <button class="b" style="padding:5px 2px;font-size:9.5px" data-cm="amt" data-v="5000">$5K</button>
             <button class="b" style="padding:5px 2px;font-size:9.5px" data-cm="amt" data-v="25000">$25K</button>
             <button class="b" style="padding:5px 2px;font-size:9.5px" data-cm="amt" data-v="100000">$100K</button>
           </div>`}
      <div class="grid2"><button class="b" data-dl="close">ОТМЕНА</button><button class="b crim" data-cm="send">ОТПРАВИТЬ ВЫЗОВ ▸</button></div>
    </div>`;
  }

  function updateCityRoomBar() {
    const bar = $('#cityRoomBar'); if (!bar) return;
    const ost = getOnlineState(), rm = ost.room;
    if (RT.mode !== 'city' || !rm || rm.kind !== 'city') { bar.classList.add('hidden'); return; }
    const isHost = rm.host === ost.myId;
    bar.classList.remove('hidden');
    if (isHost) {
      bar.innerHTML = `<button class="b ${rm.mode === 'free' ? 'on' : ''}" style="padding:4px 7px;font-size:9px" data-rm="mode" data-v="free">СВОБ.</button>
        <button class="b ${rm.mode === 'tag' ? 'on' : ''}" style="padding:4px 7px;font-size:9px" data-rm="mode" data-v="tag">ДОГОНЯЛКИ</button>
        <button class="b ${rm.mode === 'knockout' ? 'on' : ''}" style="padding:4px 7px;font-size:9px" data-rm="mode" data-v="knockout">ВЫШИБАЛЫ</button>
        <button class="b ${rm.mode === 'cops' ? 'on' : ''}" style="padding:4px 7px;font-size:9px" data-rm="mode" data-v="cops">КОПЫ</button>
        ${rm.mode !== 'free' && !rm.active ? '<button class="b go" style="padding:4px 9px;font-size:9px" data-rm="start">СТАРТ ▸</button>' : ''}`;
    } else {
      bar.innerHTML = `<span class="badge">КОМНАТА ${rm.code} · ${MODE_LABEL[rm.mode] || 'Город'}</span>`;
    }
  }

  function openCoopQuickModal(kind) {
    const ost = getOnlineState(), rm = ost.room, el = $('#dlg'); if (!el) return;
    el.classList.remove('hidden');
    const onlineFriends = (ost.friends || []).filter(f => f.online);
    el.innerHTML = `<div class="card" style="border-color:var(--blu)">
      <div class="row"><h2>${kind === 'drift' ? 'КОМНАТА ДРИФТА' : 'КОМНАТА ГОРОДА'}</h2><span class="badge">${rm ? rm.code + ' (' + rm.members.length + '/4)' : 'СОЛО'}</span></div>
      ${rm ? `<div class="m">Код комнаты: <b class="mono" style="color:var(--acc);font-size:13px">${rm.code}</b> · Игроков: ${rm.members.length}/4</div>
        ${rm.host === ost.myId ? `<button class="b go" data-rm="start">ЗАПУСТИТЬ РАУНД (${MODE_LABEL[rm.mode] || 'ТАНДЕМ'}) ▸</button>` : '<div class="m">Ждём старта от хоста...</div>'}
        <div class="m" style="margin-top:4px">Пригласить друзей онлайн:</div>
        ${onlineFriends.length ? onlineFriends.map(f => `<div class="row"><span class="m mono"><span class="dot-on"></span> ${f.nick}</span><button class="b on" style="padding:4px 8px;font-size:9.5px" data-rm="inv" data-v="${f.id}">ПОЗВАТЬ</button></div>`).join('') : '<div class="m">Передай друзьям код <b class="mono">' + rm.code + '</b>!</div>'}
        <button class="b crim" data-rm="leave">ВЫЙТИ ИЗ КОМНАТЫ</button>`
      : `<div class="m">Создай комнату до 4 друзей!</div>
        <button class="b go" data-rm="create" data-k="${kind}">СОЗДАТЬ КОМНАТУ (${kind === 'drift' ? 'ДРИФТ' : 'ГОРОД'})</button>
        <div class="row"><input class="text-input" id="rm-code-q" maxlength="4" placeholder="Код комнаты (ABCD)"><button class="b on" data-rm="joinq">ВОЙТИ</button></div>`}
      <button class="b" data-dl="close">ЗАКРЫТЬ</button>
    </div>`;
  }

  function rpgDialogHTML(charObj, titleTag, quote, subText, hasNextTri) {
    return `<div class="rpg-stage">
      <div class="rpg-char">${safeBossFullBody(charObj)}</div>
      <div class="rpg-bubble-wrap">
        <div class="rpg-tail"></div>
        <div class="rpg-bubble">
          <div class="rpg-bhead"><span>${charObj.name} «${charObj.nick}»</span>${titleTag ? `<span class="badge" style="font-size:8px;padding:1px 4px">${titleTag}</span>` : ''}</div>
          <div class="rpg-bbody">«${quote}»${subText ? `<div class="sub">${subText}</div>` : ''}${hasNextTri ? '<div class="rpg-next-tri"></div>' : ''}</div>
        </div>
      </div>
    </div>`;
  }

  function openBossModal(bossId) {
    const b = BOSSES.find(x => x.id === bossId), el = $('#dlg'); if (!b || !el) return;
    const ci = clampCar(b.car), done = !!S.bossDef[b.id], locked = S.rep < b.repReq, d = DIST[b.distIdx] || DIST[0] || { n: 'Центр', col: '#b83242' };
    el.classList.remove('hidden');
    el.innerHTML = `<div class="card" style="border-color:${d.col}">
      ${rpgDialogHTML(b, '#' + b.rank, b.lines[1], b.bio, false)}
      <div class="stat-grid">
        <div class="stat-box"><span class="m">АВТО</span><b>${carAt(ci).n.slice(0, 15)}</b></div>
        <div class="stat-box"><span class="m">МОЩНОСТЬ</span><b>${b.hp} л.с.</b></div>
        <div class="stat-box"><span class="m">РАЙОН</span><b>${d.n}</b></div>
        <div class="stat-box"><span class="m">НАГРАДА</span><b style="color:#6ee0a0">${fmt$(b.prize)}</b></div>
      </div>
      <div class="grid2">
        <button class="b" data-bdlg="loc" data-dk="${b.distIdx}">НА КАРТЕ</button>
        <button class="b crim" data-bdlg="fight" data-bid="${b.id}" ${locked || !S.o[S.cur] ? 'disabled' : ''}>${locked ? 'НУЖНО <i class="si star"></i>' + b.repReq : (done ? 'РЕВАНШ' : 'ВЫЗОВ НА ДУЭЛЬ ▸')}</button>
      </div>
      <button class="b" data-dl="close">ЗАКРЫТЬ</button>
    </div>`;
  }

  function openStoryEpisode(epIdx) {
    const ep = STORY_EPISODES[epIdx]; if (!ep) return;
    RT.storyDlg = { epIdx, phase: 'scene', si: 0, won: false, choice: null };
    renderStoryDialog();
  }

  function renderStoryDialog() {
    const stg = RT.storyDlg, el = $('#dlg'); if (!stg || !el) return;
    const ep = STORY_EPISODES[stg.epIdx]; if (!ep) return;
    el.classList.remove('hidden');
    const actObj = STORY_ACTS.find(a => a.id === ep.act);
    const kindLab = { drag: 'ДРАГ-ДУЭЛЬ', delivery: 'ДОСТАВКА ПО GPS', checkpoints: 'ЧЕКПОИНТЫ', chase: 'УХОД ОТ ПОГОНИ', time_attack: 'ЗАЕЗД НА ВРЕМЯ', drift: 'ДРИФТ-ЗАЧЁТ', speedtrap: 'РАДАР СКОРОСТИ' }[ep.kind] || 'ЗАЕЗД';

    if (stg.phase === 'scene') {
      const [spRank, quote] = ep.scenes[stg.si];
      const sp = getSpeaker(spRank), isLast = stg.si >= ep.scenes.length - 1;
      const sub = `${actObj?.title || ''} · ${ep.title} (${stg.si + 1}/${ep.scenes.length})`;

      let starterHtml = '';
      if (isLast && ep.id === 0) {
        const curPick = S.starterPick || 25;
        starterHtml = `<div class="m mono" style="color:var(--acc);margin-top:2px">ВЫБЕРИ СТАРТОВУЮ МАШИНУ ИЗ БОКСА:</div>
        <div class="grid3">${STARTER_CARS.map(ci => {
          const sc = carAt(ci), on = curPick === ci;
          return `<div class="starter-card ${on ? 'on' : ''}" data-sdlg="stcar" data-v="${ci}">
            <img src="${carSrc(ci)}" alt="">
            <div style="font-size:9px;font-weight:700;color:#fff">${sc.n.replace('Lara ', '')}</div>
            <div class="mono" style="font-size:8px;color:${on ? 'var(--acc)' : '#8b95a8'}">${sc.hp}л.с. · ${sc.drive.toUpperCase()}</div>
          </div>`;
        }).join('')}</div>`;
      }

      el.innerHTML = `<div class="card" style="border-color:var(--acc)">
        ${rpgDialogHTML(sp, 'ЭП. ' + (ep.id + 1) + '/' + STORY_EPISODES.length, quote, sub, !isLast)}
        <div class="stat-grid">
          <div class="stat-box"><span class="m">ЗАДАНИЕ</span><b>${kindLab}</b></div>
          <div class="stat-box"><span class="m">НАГРАДА</span><b style="color:#6ee0a0">${fmt$(ep.pay)}</b></div>
        </div>
        ${starterHtml}
        ${isLast
          ? `${ep.choices.map((ch, k) => `<button class="b ${k ? 'on' : 'crim'}" data-sdlg="pick" data-v="${k}">${ch.label}</button>`).join('')}
            ${ep.id > 0 || S.intro ? '<button class="b" data-sdlg="close">ПОЗЖЕ</button>' : ''}`
          : `<div class="row">${ep.id > 0 || S.intro ? '<button class="b" data-sdlg="close">ОТМЕНА</button>' : ''}<button class="b on" style="flex:1" data-sdlg="next">ДАЛЬШЕ ▸</button></div>`}
      </div>`;
    } else {
      const win = stg.won, isFinale = win && ep.id === STORY_EPISODES.length - 1;
      const endObj = isFinale ? (S.align >= 0 ? STORY_ENDINGS.honor : STORY_ENDINGS.syndicate) : null;
      const sp = getSpeaker(endObj ? endObj.speaker : (win ? ep.speaker : 99));
      const tag = endObj ? (S.align >= 0 ? 'ЧЕСТЬ' : 'СИНДИКАТ') : (win ? 'ПРОЙДЕНО' : 'РЕВАНШ');
      const txt = endObj ? endObj.text : (win ? ep.winMsg : (ep.id === 0 ? 'Машина и стартовые деньги твои! Зайди в Автомастерскую, подбери тюнинг и возьми реванш.' : 'Задание не пройдено! Заезжай в Автомастерскую, проверь турбину/КПП и возвращайся.'));
      el.innerHTML = `<div class="card" style="border-color:${win ? '#3fb977' : '#c94552'}">
        ${endObj ? `<h2 style="text-align:center;color:var(--acc)">${endObj.title}</h2>` : ''}
        ${rpgDialogHTML(sp, tag, txt, win ? `+${fmt$(stg.paid || ep.pay)} · +<i class="si star"></i>${ep.rep} реп` : 'Автомастерская открыта для доработки', false)}
        <button class="b ${win ? 'go' : 'on'}" data-sdlg="done">${ep.id === 0 ? 'ОТКРЫТЬ КАРТУ' : 'ПРОДОЛЖИТЬ ▸'}</button>
      </div>`;
    }
  }

  function onCityStoryComplete(epIdx, win, paid) {
    RT.storyDlg = { epIdx, phase: 'post', si: 0, won: !!win, paid: paid || 0 };
    renderStoryDialog();
  }

  function showPOICard(p) {
    const el = $('#poiCard'); if (!el) return;
    if (!p) { el.classList.add('hidden'); document.body.classList.remove('poi-open'); return; }
    document.body.classList.add('poi-open'); el.classList.remove('hidden');
    let btnHtml = '';
    if (p.kind === 'garage') btnHtml = '<div class="grid2"><button class="b on" data-poi="garage">МОЙ ГАРАЖ</button><button class="b crim" data-poi="workshop">МАСТЕРСКАЯ</button></div>';
    else if (p.kind === 'shop') btnHtml = '<div class="grid2"><button class="b blu" data-poi="shop">АВТОСАЛОН</button><button class="b on" data-poi="port">КОНТЕЙНЕРЫ</button></div>';
    else if (p.kind === 'online') btnHtml = '<button class="b go" data-poi="online">ОНЛАЙН И ТОП</button>';
    else if (p.kind === 'story' && p.storyEp) btnHtml = `<button class="b on" data-poi="story" data-ep="${p.storyEp.id}" ${p.locked ? 'disabled' : ''}>${p.locked ? 'НУЖНО <i class="si star"></i>' + p.reqRep : 'НАЧАТЬ СЮЖЕТ ▸'}</button>`;
    else if (p.kind === 'boss' && p.boss) btnHtml = `<button class="b crim" data-poi="boss" data-bid="${p.boss.id}">ПОГОВОРИТЬ И ВЫЗВАТЬ ▸</button>`;
    else if (p.kind === 'order' && p.order) btnHtml = `<button class="b go" data-poi="order" data-oid="${p.order.id}" ${p.locked || !S.o[S.cur] ? 'disabled' : ''}>ПРИНЯТЬ ЗАКАЗ</button>`;
    else btnHtml = `<div class="grid2"><button class="b crim" data-poi="race" data-dk="${p.dk}" ${p.locked || !S.o[S.cur] ? 'disabled' : ''}>ДРАГ (${fmt$(streetBasePrize(p.dk), true)})</button><button class="b on" data-poi="city" data-dk="${p.dk}" ${p.locked || !S.o[S.cur] ? 'disabled' : ''}>В ГОРОД</button></div>`;

    el.innerHTML = `<div class="card" style="border-color:${p.col};background:#121622">
      <div class="row"><div><h2>${p.title}</h2><div class="m">${p.sub}</div></div><button class="b" style="padding:4px 8px" data-poi="close"><i class="si x"></i></button></div>
      ${p.locked ? `<div class="m mono" style="color:var(--acc)">Требуется репутация: <i class="si star"></i>${p.reqRep} (у тебя <i class="si star"></i>${S.rep})</div>` : ''}
      ${btnHtml}
    </div>`;
  }

  function showDistrictCard(dk, d) {
    const el = $('#poiCard'); if (!el) return;
    document.body.classList.add('poi-open'); el.classList.remove('hidden');
    const fogLocked = !window.NDMap?.isDistrictUnlocked?.(d, S);
    const open = !fogLocked && S.rep >= d.rep, inLoc = getOnlineState().byLoc?.[dk] || 0;
    const hzCnt = (window.NDR?.getTrackHazards?.(dk, d.dist) || []).length;
    el.innerHTML = `<div class="card" style="border-color:${fogLocked ? '#475573' : d.col};background:#121622">
      <div class="row"><div><h2>${fogLocked ? 'РАЙОН В ТУМАНЕ' : d.full}</h2><div class="m">${fogLocked ? `Пройди сюжет до миссии ${(d.unlockEp || 0) + 1}, чтобы рассеять туман` : `×${d.payMul} доход · ${d.surface}${d.snow ? ' · СНЕГ' : ''}${hzCnt ? ` · ! ${hzCnt} опасн.` : ''} · ● ${inLoc}`}</div></div><button class="b" style="padding:4px 8px" data-poi="close"><i class="si x"></i></button></div>
      <div class="m">${fogLocked ? 'Эта территория откроется по ходу сюжетной кампании.' : d.d}</div>
      <div class="grid2">
        <button class="b crim" data-poi="race" data-dk="${dk}" ${open && S.o[S.cur] ? '' : 'disabled'}>${fogLocked ? 'В ТУМАНЕ' : (open ? 'ДРАГ · ' + fmt$(streetBasePrize(dk), true) : 'РЕП <i class="si star"></i>' + d.rep)}</button>
        <button class="b on" data-poi="city" data-dk="${dk}" ${open && S.o[S.cur] ? '' : 'disabled'}>ЕЗДА ПО ГОРОДУ</button>
      </div>
      ${d.id === 'port' ? '<button class="b go" data-poi="port">ОТКРЫТЬ АУКЦИОН КОНТЕЙНЕРОВ ▸</button>' : ''}
    </div>`;
  }

  function showPlayerCard(pl) {
    const el = $('#poiCard'); if (!el) return;
    document.body.classList.add('poi-open'); el.classList.remove('hidden');
    const carN = carAt(clampCar(pl.car)).n, locN = (DIST[pl.loc || 0] || DIST[0] || { n: 'Центр' }).n;
    const bestN = carAt(clampCar(pl.bestCar ?? pl.car)).n;
    el.innerHTML = `<div class="card" style="border-color:var(--blu);background:#121622">
      <div class="row">
        <div class="row" style="gap:8px"><div class="ava-badge sm">${avatarSvg(pl.avatar)}</div><div><h2>${pl.clan ? `<span class="ctag" style="background:${pl.clanCol || '#2d6ea3'}">[${pl.clan}]</span> ` : ''}${pl.nick}</h2><div class="m mono">LV${pl.lvl || 1} · ELO ${pl.elo || 1000} · ${locN}</div></div></div>
        <button class="b" style="padding:4px 8px" data-poi="close"><i class="si x"></i></button>
      </div>
      <div class="m mono">Сейчас: <b style="color:#fff">${carN}</b> (${pl.hp || 100} л.с.)</div>
      <div class="m mono">Лучшая: <b style="color:var(--acc)">${bestN}</b> (${pl.bestCarHp || pl.hp || 100} л.с.) · Имущ.: ${fmt$(pl.netWorth || 0, true)}</div>
      <div class="grid2">
        <button class="b crim" data-poi="chal" data-pid="${pl.id}" data-pnick="${pl.nick}" data-dk="${pl.loc || 0}" ${S.o[S.cur] ? '' : 'disabled'}>ВЫЗОВ 1v1 ▸</button>
        <button class="b blu" data-poi="addfr" data-pnick="${pl.nick}">+ В ДРУЗЬЯ</button>
      </div>
    </div>`;
  }

  const ADMIN_CODE = '24TOXA24';
  let admTab = 0, lastGiftCode = '';
  function openAdminPanel() {
    const ost = getOnlineState(), el = $('#dlg'); if (!el) return;
    el.classList.remove('hidden');
    el.innerHTML = `<div class="card" style="border-color:var(--acc)">
      <div class="row"><h2>АДМИН-ПАНЕЛЬ</h2><span class="badge r3">24TOXA24</span></div>
      <div class="pills"><button class="b ${admTab === 0 ? 'on' : ''}" data-adm="t0">СЕБЕ</button><button class="b ${admTab === 1 ? 'on' : ''}" data-adm="t1">ВЫДАТЬ ИГРОКУ</button></div>
      ${admTab === 0
        ? `<div class="m mono">Баланс: <b style="color:#6ee0a0">${fmt$(S.cash)}</b> · LV${lvl()} · <i class="si star"></i>${S.rep}</div>
          <div class="row"><input class="text-input" id="adm-val" type="number" value="1000000"><button class="b go" data-adm="addc">+ ВЫДАТЬ $</button></div>
          <div class="grid2">
            <button class="b on" data-adm="c100k">+$100K</button><button class="b on" data-adm="c1m">+$1M</button>
            <button class="b on" data-adm="c10m">+$10M</button><button class="b on" data-adm="c1b">+$1.2B</button>
            <button class="b blu" data-adm="xp">+2000 XP</button><button class="b blu" data-adm="rep">+200 РЕП/ELO</button>
            <button class="b" data-adm="cases">+3 ВСЕХ КЕЙСА</button><button class="b go" data-adm="maxcar">МАКС ТЮНИНГ АВТО</button>
            <button class="b" data-adm="allcars">ОТКРЫТЬ ВСЕ (${CARS.length})</button><button class="b" data-adm="fogall">СНЯТЬ ВЕСЬ ТУМАН</button>
          </div>`
        : `<div class="m">Отправь подарок по сети (${ost.connected ? 'Сервер Online' : 'Локально'}) или создай код GFT-...</div>
          <input class="text-input" id="gf-to" placeholder="Ник игрока (@name) или пусто">
          <select class="text-input" id="gf-type">
            <option value="cash">Деньги ($)</option><option value="car">Авто (1–${CARS.length})</option>
            <option value="case">Кейс (0-Ул, 1-Турбо, 2-Про, 3-Авто, 4-Гипер)</option>
            <option value="xp">Опыт XP и Репутация</option><option value="vip">VIP-номер А777АА 777</option>
          </select>
          <input class="text-input" id="gf-val" type="number" value="50000">
          <div class="grid2"><button class="b go" data-adm="mkcode">СОЗДАТЬ КОД</button><button class="b blu" data-adm="sendlive">ВЫДАТЬ В СЕТЬ</button></div>
          ${lastGiftCode ? `<div class="story-box mono" style="font-size:9px;word-break:break-all;user-select:text;-webkit-user-select:text">${lastGiftCode}</div><button class="b on" data-adm="copyg">СКОПИРОВАТЬ КОД</button>` : ''}`}
      <button class="b crim" data-adm="close">ЗАКРЫТЬ</button>
    </div>`;
  }

  function applyGiftPayload(g, fromNet = false) {
    if (!g || !g.id) return false;
    if (S.claimedGifts[g.id]) { say('ПОДАРОК УЖЕ ПОЛУЧЕН', 1.3); return false; }
    if (g.to && g.to.toLowerCase() !== S.nick.toLowerCase() && g.to.toLowerCase() !== S.nick.replace(/^@/, '').toLowerCase()) { say('ПОДАРОК ДЛЯ ' + g.to, 1.6); return false; }
    S.claimedGifts[g.id] = 1; let desc = '';
    if (g.t === 'cash') { S.cash += g.v; desc = fmt$(g.v); }
    else if (g.t === 'car') { const ci = clampCar(g.v); S.o[ci] = 1; S.b++; syncGarageCar(); selectActiveCar(ci); desc = carAt(ci).n; }
    else if (g.t === 'case') { const cid = Math.max(0, Math.min(4, g.v)); S.cases[cid] = (S.cases[cid] || 0) + 1; desc = CASES[cid]?.n || 'Кейс'; }
    else if (g.t === 'xp') { S.xp += g.v; S.rep += Math.round(g.v / 5); desc = `+${g.v} XP`; }
    else if (g.t === 'vip') { const pl = st(S.cur).plate; pl.txt = 'А777АА'; pl.reg = '777'; pl.style = 3; pl.own = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }; desc = 'VIP-номер 777'; }
    save(); window.NDAudio?.beep?.(920, 0.18, 'triangle', 0.08); buzz('heavy');
    say((fromNet ? 'ПОДАРОК ОТ АДМИНА: ' : 'ПОЛУЧЕНО: ') + desc, 2.5); ui(); return true;
  }

  function makePartItem(u, tier) { return { kind: 'part', id: Date.now() + Math.random(), u, tier, name: UP[u][3][tier], sell: RAR[tier][3] }; }
  function rollPart(tier) { return makePartItem(Math.floor(Math.random() * UP.length), tier); }
  function rollCarByTier(tier, hyper) {
    if (hyper) {
      const tierRanges = [[4600000, 24000000], [24000001, 72000000], [72000001, 220000000], [220000001, 1500000000]];
      const [loP, hiP] = tierRanges[tier] || tierRanges[0];
      let pool = CARS.map((c, i) => i).filter(i => CARS[i].pr >= loP && CARS[i].pr <= hiP);
      if (!pool.length) pool = CARS.map((c, i) => i).filter(i => CARS[i].pr >= 4600000);
      const ci = pool[Math.floor(Math.random() * pool.length)] || 0;
      return { kind: 'car', ci, tier, name: carAt(ci).n, pr: carAt(ci).pr };
    }
    const ranges = [[0, 65000], [65001, 450000], [450001, 12000000], [12000001, 1500000000]];
    const [loP, hiP] = ranges[tier] || ranges[0];
    let pool = CARS.map((c, i) => i).filter(i => CARS[i].pr > 0 && CARS[i].pr >= loP && CARS[i].pr <= hiP);
    if (!pool.length) pool = CARS.map((c, i) => i).filter(i => CARS[i].pr > 0);
    const weighted = [];
    pool.forEach(idx => { const w = CARS[idx].pr >= 200000000 ? 1 : 5; for (let k = 0; k < w; k++) weighted.push(idx); });
    const ci = weighted[Math.floor(Math.random() * weighted.length)] || 0;
    return { kind: 'car', ci, tier, name: carAt(ci).n, pr: carAt(ci).pr };
  }
  function rollCaseItem(cid) {
    const cs = CASES[cid], w = cs.w; let r = Math.random() * 100, tier = 0;
    for (let k = 0; k < 4; k++) { r -= w[k]; if (r <= 0) { tier = k; break; } }
    return cs.type === 'car' ? rollCarByTier(tier, cid === 4) : rollPart(tier);
  }

  let openingCase = false;
  function openCase(cid, free) {
    if (openingCase) return; const cs = CASES[cid]; if (!cs) return;
    if (free) { if ((S.cases[cid] || 0) <= 0) return; S.cases[cid]--; }
    else { if (S.cash < cs.pr) return; S.cash -= cs.pr; }
    S.co = (S.co || 0) + 1;

    const winIdx = 30, winItem = rollCaseItem(cid); let dupPay = 0, isNewCar = false;
    if (winItem.kind === 'car') {
      if (S.o[winItem.ci]) { dupPay = Math.round(winItem.pr * 0.45); S.cash += dupPay; S.rep += 20; }
      else { S.o[winItem.ci] = 1; S.b++; syncGarageCar(); isNewCar = true; }
    } else S.inv.push(winItem);
    save(); openingCase = true; window.NDAudio?.init?.();

    const items = []; for (let k = 0; k < 38; k++) items.push(k === winIdx ? winItem : rollCaseItem(cid));
    const el = $('#dlg'); if (!el) { openingCase = false; return; }
    el.classList.remove('hidden');
    el.innerHTML = `<div class="card" id="rl-card" style="border-color:var(--acc);transition:border-color .35s,box-shadow .35s">
      <div class="row"><h2>${cs.n}</h2><span class="badge">${cs.type === 'car' ? 'АВТО' : 'ДЕТАЛИ'}</span></div>
      <div class="rl-wrap" id="rl-wrap">
        <div class="rl-ptr"></div>
        <div class="rl-track" id="rlt">${items.map((it, k) => {
          const col = RAR[it.tier][1];
          const ico = it.kind === 'car' ? `<img src="${carSrc(it.ci)}">` : PART_SVG[it.u];
          return `<div class="rl-item" id="rli-${k}" style="color:${col}"><div class="rl-rar">${RAR[it.tier][0]}</div><div class="rl-icon">${ico}</div><div class="rl-name">${it.name}</div></div>`;
        }).join('')}</div>
      </div>
      <div id="rl-res" class="m mono" style="text-align:center">Открываем кейс...</div>
      <div class="grid2 hidden" id="rl-btns"></div>
    </div>`;

    const tr = $('#rlt'), stepW = 116, wrapW = tr.parentElement.clientWidth || 340;
    const targetX = 8 + winIdx * stepW + 54 - wrapW / 2 + (Math.random() - 0.5) * 44, t0 = performance.now();
    let lastTk = -1;
    const anim = now => {
      const p = Math.min(1, (now - t0) / 3600), ease = 1 - Math.pow(1 - p, 4.2), cx = targetX * ease;
      tr.style.transform = `translateX(${-cx}px)`;
      const tk = Math.floor((cx + wrapW / 2) / stepW);
      if (tk > lastTk) { lastTk = tk; window.NDAudio?.beep?.(440 + Math.min(36, tk) * 11, 0.025, 'triangle', 0.035); buzz(); }
      if (p < 1) requestAnimationFrame(anim);
      else {
        openingCase = false;
        window.NDAudio?.beep?.(winItem.tier >= 2 ? 980 : 840, 0.24, 'triangle', 0.09); buzz('heavy');
        const col = RAR[winItem.tier][1];
        $('#rli-' + winIdx)?.classList.add('win');
        const rCard = $('#rl-card');
        if (rCard) { rCard.style.borderColor = col; rCard.style.boxShadow = `0 0 32px ${col}55, 0 12px 32px rgba(0,0,0,.75)`; }
        const rWrap = $('#rl-wrap'); if (rWrap) rWrap.style.borderColor = col;

        if (winItem.kind === 'car') {
          $('#rl-res').innerHTML = isNewCar ? `НОВАЯ МАШИНА: <b style="color:${col}">${winItem.name}</b>` : `ДУБЛИКАТ: <b style="color:${col}">${winItem.name}</b> (+${fmt$(dupPay, dupPay >= 1e6)})`;
          $('#rl-btns').innerHTML = isNewCar ? '<button class="b" id="rl-ok">ЗАКРЫТЬ</button><button class="b go" id="rl-equip">В ГАРАЖ</button>' : '<button class="b go" style="grid-column:span 2" id="rl-ok">ЗАБРАТЬ</button>';
        } else {
          $('#rl-res').innerHTML = `ВЫПАЛА ДЕТАЛЬ: <b style="color:${col}">${winItem.name}</b> (${UP[winItem.u][0]})`;
          $('#rl-btns').innerHTML = `<button class="b" id="rl-sell">ПРОДАТЬ ${fmt$(winItem.sell)}</button><button class="b go" id="rl-ok">НА СКЛАД</button>`;
        }
        $('#rl-btns').classList.remove('hidden');
        $('#rl-ok')?.addEventListener('click', () => { el.classList.add('hidden'); ui(); });
        $('#rl-equip')?.addEventListener('click', () => { selectActiveCar(winItem.ci); el.classList.add('hidden'); openSheet('garage'); });
        $('#rl-sell')?.addEventListener('click', () => { const ix = S.inv.findIndex(x => x.id === winItem.id); if (ix >= 0) { S.cash += S.inv[ix].sell; S.inv.splice(ix, 1); save(); } el.classList.add('hidden'); ui(); });
      }
    };
    requestAnimationFrame(anim);
  }
// === КОНЕЦ ЧАСТИ 1 (вставляй Часть 2 прямо со следующей строки) ===
 // ===== ЗАПУСК И ФИНИШ ЗАЕЗДА (ТОПЛИВО, ИЗНОС ТУРБИНЫ, РЕВАНШИ, НЕЛЕГАЛКИ) =====
  function startRace(bossObj, rv) {
    if (!S.o[S.cur] && !(rv && rv.intro)) return;
    const activeCarIdx = (rv && rv.myCar != null && S.o[clampCar(rv.myCar)]) ? clampCar(rv.myCar) : S.cur;
    const q = st(activeCarIdx);

    if (!(rv && rv.intro) && (q.fuel ?? 100) < 5) {
      say('ПУСТОЙ БАК! ЗАПРАВЬ МАШИНУ В ГАРАЖЕ', 2.0);
      openSheet('garage');
      return;
    }

    if (RT.mode === 'city') window.NDR?.exitCity?.();
    if (RT.mode === 'drift') window.NDDrift?.exit?.(false);
    S.cur = activeCarIdx;
    if (!(rv && rv.intro)) {
      q.fuel = Math.max(0, +((q.fuel ?? 100) - (FUEL_CFG.dragCost || 7.5)).toFixed(1));
      save();
    }

    const s = stats(activeCarIdx), mx = s.rpmMax || 7800;
    let dk = rv?.dk ?? DIST.reduce((acc, d, k) => (S.rep >= d.rep && (S.storyEp || 0) >= (d.unlockEp || 0) ? k : acc), 0);
    let ci = 0, oh = 100, ow = 1200, pr = streetBasePrize(dk), nm = 'Уличный гонщик', oppCol = null, dist = rv?.dist ?? S.opt.d, wetR = rv?.wet ?? S.opt.wet;
    if (bossObj) {
      ci = clampCar(bossObj.car); oh = bossObj.hp; ow = carAt(ci).w; pr = S.bossDef[bossObj.id] ? Math.round(bossObj.prize * 0.45) : bossObj.prize;
      nm = `#${bossObj.rank} ${bossObj.name} «${bossObj.nick}»`; oppCol = bossObj.col; dk = bossObj.distIdx; dist = bossObj.dist; wetR = bossObj.wet;
    } else if (rv) {
      ci = clampCar(rv.car); oh = rv.hp; ow = carAt(ci).w; pr = rv.prize || pr; nm = rv.name; oppCol = rv.oppCol;
    } else {
      const f = 0.90 + Math.random() * 0.12; ci = pickFairCar(s.pi * f); ow = carAt(ci).w; oh = Math.max(66, Math.round((s.pi * f * ow) / 1000));
    }
    const aiCar = carAt(ci);
    const aiGears = (GEAR_SETS[aiCar.g] || GEAR_SETS[5] || [0, 3.58, 2.18, 1.48, 1.08, 0.84]).slice(1);
    const me = mkO(activeCarIdx, s.hp, s.w, s.grip, s.n2o, mx, q.gr, q.fd, s.brk, s.clt, s.sus, q.suspStiff);
    const ai = mkO(ci, oh, ow, bossObj ? 1.06 : (0.99 + Math.min(0.1, s.hp / 2000)), 0, aiCar.rpmMax || 7800, aiGears, aiCar.g >= 7 ? 3.45 : 3.85, 1, 1, 1, 5);
    const snowR = !!(DIST[dk]?.snow || S.winterMode);
    if (wetR) { me.grip *= 0.82; ai.grip *= 0.82; }
    else if (snowR) { me.grip *= 0.86; ai.grip *= 0.86; }

    RT.R = {
      me, ai, ci, boss: bossObj || null, rv: rv || null, dk, tod: getTimeOfDay(dk, false), wind: Math.round((Math.random() - 0.5) * 6),
      nm, pr, D: dist, wet: wetR, snow: snowR, ph: 'stage', t: 0, clock: 0, aiReact: bossObj ? (0.12 + bossObj.rank * 0.003) : (0.18 + Math.random() * 0.13),
      ta: !!(rv && rv.ta), pb: rv && rv.ta ? (S.ta[dk]?.t || 0) : 0, online: !!(rv && rv.online), live: !!(rv && rv.live),
      illegal: rv?.illegal || null, isRematch: !!rv?.isRematch,
      startAt: rv?.startAt || 0, wagerType: rv?.wagerType || 'cash', wagerAmt: rv?.wagerAmt || 0, wagerSettled: false,
      oppCol, oppExt: rv?.oppExt, oppPlate: rv?.oppPlate, oppElo: rv?.elo, oppClan: rv?.clan || '', oppClanCol: rv?.clanCol || '#465066',
      myNick: S.nick, myClan: S.clan?.tag || '', myClanCol: S.clan?.col || '#465066', myPlate: q.plate,
      myT: 0, aiT: 0, t100: 0, trap: 0, perf: 0, startTxt: '—', zoom: 1, pf: false, finT: 0, wear: 0
    };
    RT.PARTS.length = 0; RT.MARKS.length = 0; RT.garOpen = false; RT.mode = 'race'; RT.res = null;
    document.body.classList.remove('mapmode', 'sheet-open', 'gar-open', 'city', 'drift', 'poi-open');
    document.body.classList.add('inrace');
    $('#poiCard')?.classList.add('hidden'); $('#dlg')?.classList.add('hidden'); $('#alertPop')?.classList.add('hidden');
    window.NDMap?.setActive?.(false);
    window.NDAudio?.init?.(); window.NDAudio?.setEngineType?.(s.eng || carAt(activeCarIdx).eng);
    window.NDOnline?.pushPresence?.(dk, 'race');
    ui();
  }

  function startQuickOnline(opts) {
    if (!S.o[S.cur]) return;
    if ((st(S.cur).fuel ?? 100) < 5) { say('ПУСТОЙ БАК! ЗАПРАВЬСЯ В ГАРАЖЕ', 1.8); openSheet('garage'); return; }
    const el = $('#dlg'); if (!el) return;
    el.classList.remove('hidden');
    el.innerHTML = `<div class="card" style="border-color:var(--blu)"><div class="row"><h2>ПОДБОР СОПЕРНИКА</h2><span class="dot-on"></span></div><div class="m mono">Подбор по LV${lvl()} · PI ${stats(S.cur).pi} · ELO ${S.elo}...</div><div class="tbar"><div id="ms-bar" style="width:18%;background:var(--acc)"></div></div><button class="b" id="ms-cancel">ОТМЕНА</button></div>`;
    let cancelled = false;
    const btnC = $('#ms-cancel'); if (btnC) btnC.onclick = () => { cancelled = true; el.classList.add('hidden'); };
    setTimeout(() => { const b = $('#ms-bar'); if (b) b.style.width = '74%'; }, 320);
    setTimeout(() => { const b = $('#ms-bar'); if (b) b.style.width = '100%'; }, 760);
    setTimeout(() => {
      if (cancelled) return; el.classList.add('hidden');
      const s = stats(S.cur), f = 0.92 + Math.random() * 0.11, ci = pickFairCar(s.pi * f);
      const oppPl = genPlate(Math.random() * 999); oppPl.style = [1, 1, 2, 3, 4, 5][Math.floor(Math.random() * 6)];
      const dk = DIST.reduce((acc, d, k) => (S.rep >= d.rep && (S.storyEp || 0) >= (d.unlockEp || 0) ? k : acc), 0);
      startRace(null, {
        online: 1, name: 'PILOT_' + (100 + Math.floor(Math.random() * 899)), elo: S.elo + Math.round((Math.random() - 0.5) * 90), car: ci,
        hp: Math.max(68, Math.round((s.pi * f * carAt(ci).w) / 1000)),
        oppCol: Math.floor(Math.random() * COL.length), oppPlate: oppPl,
        prize: Math.round(streetBasePrize(dk) * 1.65), dist: opts?.dist || S.opt.d, wet: DIST[dk]?.wet || 0, dk
      });
    }, 960);
  }

  function resolveFinish() {
    const R = RT.R, me = R.me, ai = R.ai;
    const my = R.myT || R.clock, op = R.ta ? 0 : (R.aiT || (R.clock + (R.D - ai.x) / Math.max(ai.v, 20)));
    let win = R.ta ? true : (my <= op), pr = 0, medal = '', dropTxt = '', eloDelta = 0, bossQuote = '', policeRaid = null;

    if (!(R.rv && R.rv.intro)) {
      wearTires(S.cur, (R.D === 804 ? 9 : 5.5) + R.wear);
      wearTurbo(S.cur, (TURBO_CFG.dragWear || 4.5) + (me.usedN2o ? (TURBO_CFG.n2oExtraWear || 2.5) : 0));
    }
    S.r++;

    if (R.live) {
      window.NDOnline?.submitRaceFinish?.({ time: my });
      RT.res = { win, pr: 0, my, op, ta: false, medal: '', online: true, live: true, eloDelta: 0, wagerTxt: 'Ожидание финиша соперника...', storyEp: null, bossQuote: '', trap: R.trap || Math.round(me.v * 3.6), t100: R.t100, perf: R.perf, startTxt: R.startTxt, dropTxt: '', tireLeft: Math.round(st(S.cur).tire), turboLeft: Math.round(st(S.cur).turboHp ?? 100) };
      me.gas = false; me.nit = false; me.brkOn = true;
      if (st(S.cur).ext.sp === 4 && me.v > 25) me.chute = 1;
      R.ph = 'finish'; R.finT = 0;
      save(); ui(); return;
    }

    const ev = getActiveEvent();

    if (R.rv && R.rv.storyEp != null) {
      const ep = STORY_EPISODES[R.rv.storyEp];
      if (win && ep) {
        S.w++; S.streak = (S.streak || 0) + 1;
        pr = Math.round(R.pr * (S.shine > 0 ? 1.1 : 1)); if (S.shine > 0) S.shine--;
        S.cash += pr; S.tro += 16; S.rep += Math.round(ep.rep * (ev.repMul || 1));
        if (ep.race?.bossRank) { const b = BOSSES.find(x => x.rank === ep.race.bossRank); if (b && !S.bossDef[b.id]) { S.bossDef[b.id] = 1; S.bw++; } }
        if ((S.storyEp || 0) <= ep.id) { S.storyEp = ep.id + 1; S.cases[ep.caseId] = (S.cases[ep.caseId] || 0) + 1; dropTxt = CASES[ep.caseId]?.n || 'Кейс'; }
      } else { S.streak = 0; if (ep && ep.id === 0) pr = ep.pay; }
    } else if (R.ta) {
      const rec = S.ta[R.dk] || { t: 999, m: 0 }; const tgts = (DIST[R.dk]?.dist || 402) === 804 ? [24.5, 20.5, 17.2] : [15.2, 12.8, 10.8];
      let mi = 0; if (my <= tgts[2]) mi = 3; else if (my <= tgts[1]) mi = 2; else if (my <= tgts[0]) mi = 1;
      medal = ['БЕЗ МЕДАЛИ', 'БРОНЗА', 'СЕРЕБРО', 'ЗОЛОТО'][mi]; win = mi > 0;
      pr = Math.round([1200, 7500, 21000, 55000][mi] * (DIST[R.dk]?.payMul || 1) * clanCashMult()); S.cash += pr;
      if (my < rec.t) rec.t = my; if (mi > rec.m) { S.rep += mi * 10; rec.m = mi; } S.ta[R.dk] = rec;
      if (win) { S.w++; S.taw = (S.taw || 0) + 1; S.streak = (S.streak || 0) + 1; } else S.streak = 0;
    } else if (win) {
      S.w++; S.streak = (S.streak || 0) + 1;
      if (R.isRematch) S.rematch = null;
      if (R.boss) {
        const first = !S.bossDef[R.boss.id]; S.bossDef[R.boss.id] = 1; bossQuote = R.boss.winLine;
        if (first) { S.bw++; S.rep += R.boss.repGain; if (R.boss.rank % 5 === 0) { S.cases[1]++; dropTxt = 'Турбо кейс'; } } else S.rep += 8;
      } else if (R.illegal) {
        S.rep += Math.round(24 * (ev.repMul || 1));
        if (Math.random() < (R.illegal.policeChance || 0.35)) policeRaid = R.illegal;
      } else {
        S.rep += Math.round(5 * (ev.repMul || 1));
      }
      if (R.online) { S.ow = (S.ow || 0) + 1; eloDelta = 22 + Math.round(Math.random() * 8); S.elo += eloDelta; }
      const bk = S.cur + '_' + R.D; if (!S.best[bk] || my < S.best[bk]) S.best[bk] = my;
      pr = Math.round(R.pr * (S.shine > 0 ? 1.1 : 1)); if (S.shine > 0) S.shine--;
      S.cash += pr; S.tro += 10;
      if (R.rv?.clanOrder && S.clan) { S.clan.rep = (S.clan.rep || 0) + 25; S.clan.bank = (S.clan.bank || 0) + 5000; dropTxt = '+25 реп клану'; }
      if (!dropTxt && Math.random() < 0.40) {
        if (Math.random() < 0.20) { S.cases[0]++; dropTxt = 'Уличный кейс деталей'; }
        else if (UP.length) { const pt = rollPart(Math.random() < 0.22 ? 1 : 0); S.inv.push(pt); dropTxt = pt.name; }
      }
    } else {
      S.streak = 0; S.tro = Math.max(0, S.tro - 6);
      if (R.boss) bossQuote = R.boss.loseLine;
      if (R.online) { eloDelta = -14; S.elo = Math.max(800, S.elo + eloDelta); }
      if (!R.ta && !R.online) {
        S.rematch = {
          name: R.nm, car: R.ci, hp: ai.hp, dk: R.dk, dist: R.D, wet: R.wet,
          prize: Math.round(R.pr * 1.35), oppCol: R.oppCol, bossId: R.boss?.id || null
        };
      }
    }
    S.xp += win ? 44 : 12;
    if (win && S.clan) S.clan.rep = (S.clan.rep || 0) + 5;
    window.NDAudio?.beep?.(win ? 880 : 180, win ? 0.2 : 0.35, win ? 'triangle' : 'sawtooth');
    save(); window.NDMap?.refreshPOIs?.();
    me.gas = false; me.nit = false; me.brkOn = true; ai.gas = false; ai.brkOn = true;
    if (st(S.cur).ext.sp === 4 && me.v > 25) me.chute = 1;
    RT.res = {
      win, pr, my, op, ta: R.ta, medal, online: R.online, eloDelta, policeRaid,
      canRematch: !win && !R.ta && !R.online && R.rv?.storyEp == null && !!S.rematch,
      storyEp: R.rv?.storyEp ?? null, bossQuote, trap: R.trap || Math.round(me.v * 3.6),
      t100: R.t100, perf: R.perf, startTxt: R.startTxt, dropTxt,
      tireLeft: Math.round(st(S.cur).tire), turboLeft: Math.round(st(S.cur).turboHp ?? 100)
    };
    R.ph = 'finish'; R.finT = 0; ui();
  }

  let last = performance.now(), lastIdleTick = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    if (RT.mode === 'map' && !RT.garOpen) {
      if (now - lastIdleTick < 240) return;
      lastIdleTick = now; last = now; window.NDR?.draw?.(); return;
    }

    const rawDt = Math.min((now - last) / 1000, 0.05); last = now; RT.T += rawDt; RT.toastT -= rawDt;
    const dy = RT.dy, R = RT.R;

    if (RT.mode === 'drift') {
      window.NDDrift?.step?.(rawDt);
    } else if (RT.garOpen && RT.garTab === 4) {
      const sNow = stats(S.cur), mx = sNow.rpmMax || 7800;
      if (dy.run) {
        dy.p = Math.min(1, dy.p + rawDt * 0.26); dy.rpm = 1200 + dy.p * (mx - 1200);
        dy.boost = Math.max(0, (dy.p - 0.18) * (1.1 + st(S.cur).u[1] * 0.15));
        dy.spin += rawDt * (14 + dy.p * 70); dy.pitch = -0.026 * Math.sin(dy.p * Math.PI);
        if (dy.p > 0.95 && dy.flame <= 0) { dy.flame = 0.3; window.NDAudio?.backfire?.(true); }
        if (dy.p >= 1) dy.run = false;
        window.NDAudio?.updateEngine?.({ on: true, type: sNow.eng, maxRpm: mx, rpm: dy.rpm, speed: dy.p * 55, throttle: true, hasTurbo: carAt(S.cur).tb || st(S.cur).u[1] > 0 });
      } else {
        dy.rpm += (1100 - dy.rpm) * Math.min(1, rawDt * 4); dy.boost *= 0.9; dy.spin += rawDt * Math.max(0, (dy.rpm - 1150) / 120); dy.pitch *= 0.9; dy.flame = Math.max(0, dy.flame - rawDt);
        window.NDAudio?.updateEngine?.({ on: false });
      }
    } else if (R && RT.mode === 'race') {
      const me = R.me, ai = R.ai;
      let tScale = 1, zTgt = 1;
      if (R.ph === 'go' && !R.ta) {
        const lead = Math.max(me.x, ai.x), rem = R.D - lead, gap = Math.abs(me.x - ai.x);
        if (rem < 24 && rem > -4 && gap < 12) { tScale = 0.22; zTgt = 1.72; R.pf = true; } else R.pf = false;
      } else R.pf = false;
      R.zoom += (zTgt - R.zoom) * Math.min(1, rawDt * 6);
      const dt = rawDt * tScale; stepParts(dt);

      if (R.live && R.startAt && R.ph === 'stage' && window.NDOnline?.serverNow) {
        const untilGo = (R.startAt - window.NDOnline.serverNow()) / 1000;
        R.t = Math.max(0, 2.6 - untilGo);
      } else R.t += dt;

      if (R.ph === 'stage') {
        me.rpm += ((me.gas ? 9000 : -5000)) * dt; me.rpm = Math.max(1000, Math.min(me.max, me.rpm));
        if (me.gas && me.rpm > me.max * 0.52) {
          me.spin += dt * 28; me.pitch = -0.022; me.squat = 1.4; me.slipLevel = 0.65; R.wear += dt * 1.1;
          window.NDR?.spawnLaunchSmoke?.(S.cur, me.x, 4, 0.58, trackGripAt(R.dk, 0).type, true);
        } else { me.pitch *= 0.85; me.squat *= 0.85; me.slipLevel *= 0.8; }
        R.bp = R.bp || 0; for (const bt of [1, 1.5, 2]) if (R.t > bt && R.bp < bt) { R.bp = bt; window.NDAudio?.beep?.(440, 0.12); }
        if (R.t >= 2.6) {
          window.NDAudio?.beep?.(880, 0.32); buzz('heavy'); R.ph = 'go'; me.launch = me.rpm;
          const r = me.rpm / me.max, tirePen = st(S.cur).tire < 30 ? -0.08 : 0, slLim = 0.78 + 0.015 * Math.min(10, me.clt) + 0.015 * Math.min(10, me.sus) + tirePen;
          if (r > slLim) { me.slip = Math.max(0.55, 1.25 - 0.08 * Math.min(8, me.sus)); me.pv -= 0.35; me.sv += 4.5; R.wear += 3.0; R.startTxt = 'ПРОБУКСОВКА'; say('МОЩНЫЙ БУКС!'); }
          else if (r < 0.42) { me.bog = 1; R.startTxt = 'СЛАБЫЙ'; say('СЛАБЫЙ СТАРТ'); }
          else { R.startTxt = 'ИДЕАЛЬНЫЙ'; say('ИДЕАЛЬНЫЙ СТАРТ!'); me.v += 2.5 + 0.25 * Math.min(10, me.clt); me.pv -= 0.58; me.sv += 6.2; window.NDR?.spawnLaunchSmoke?.(S.cur, me.x, 6, 0.95, trackGripAt(R.dk, 0).type, true); }
          ai.launch = ai.max * 0.64;
        }
      } else if (R.ph === 'go') {
        R.clock += dt;
        if (R.live) {
          const snap = window.NDOnline?.sampleRaceOpp?.();
          if (snap) {
            const blend = Math.min(1, rawDt * 18);
            ai.x += (snap.x - ai.x) * blend; ai.v += (snap.v - ai.v) * blend; ai.rpm += ((snap.rpm || 1200) - ai.rpm) * blend;
            ai.gear = snap.g || 1; ai.nit = !!snap.n; ai.brkOn = !!snap.b;
            ai.pitch += ((snap.pt || 0) - ai.pitch) * blend; ai.bounce += ((snap.bn || 0) - ai.bounce) * blend;
            if (snap.fin && !R.aiT) R.aiT = snap.fin;
          } else ai.x += ai.v * dt;
          ai.spin += ai.v * dt * 2.05;
        } else if (!R.ta) {
          ai.gas = R.clock > R.aiReact;
          if (ai.rpm > ai.max * 0.93 && ai.gear < ai.maxG) shiftUp(ai, false);
          phys(ai, dt, R.dk, R.wind, false);
        }
        phys(me, dt, R.dk, R.wind, true);
        if (R.live) window.NDOnline?.sendRaceState?.({ x: +me.x.toFixed(2), v: +me.v.toFixed(2), rpm: Math.round(me.rpm), g: me.gear, n: me.nit ? 1 : 0, b: me.brkOn ? 1 : 0, pt: +me.pitch.toFixed(3), bn: +me.bounce.toFixed(2), fin: R.myT });
        if (!R.t100 && me.v * 3.6 >= 100) R.t100 = R.clock;
        if ((me.nit || me.sf > 0.14 || (me.gas && me.rpm > me.max * 0.96)) && Math.random() < 0.85) addPart(me.x - (carAt(S.cur).len || 4.4) * 0.96, -3, -30, (Math.random() - 0.5) * 14, 0.16, me.nit ? '#6cf' : '#ff9a33', 4.2, 'dot', 0);
        if (me.x >= R.D && !R.myT) { R.myT = R.clock; R.trap = Math.round(me.v * 3.6); if (R.live) window.NDOnline?.sendRaceState?.({ x: R.D, v: me.v, rpm: me.rpm, g: me.gear, n: 0, b: 1, pt: 0, bn: 0, fin: R.myT }, true); }
        if (!R.ta && !R.live && ai.x >= R.D && !R.aiT) R.aiT = R.clock;
        if (R.ta || R.live) { if (R.myT) resolveFinish(); } else if (R.myT && (R.aiT || !R.pf || me.x >= R.D + 10)) resolveFinish();
      } else if (R.ph === 'finish') {
        R.finT += rawDt; me.gas = false; me.brkOn = me.v > 0.3; ai.gas = false; ai.brkOn = ai.v > 0.3;
        phys(me, rawDt, R.dk, 0, true); if (!R.ta && !R.live) phys(ai, rawDt, R.dk, 0, false);
        if (R.live) {
          const snap = window.NDOnline?.sampleRaceOpp?.();
          if (snap) { ai.x += (snap.x - ai.x) * Math.min(1, rawDt * 12); ai.v = snap.v || 0; ai.spin += ai.v * rawDt * 2.05; }
        }
      }
      window.NDAudio?.updateEngine?.({
        on: R.ph !== 'finish' || me.v > 5, type: stats(S.cur).eng, maxRpm: me.max, rpm: me.rpm, speed: me.v,
        throttle: me.gas, hasTurbo: carAt(S.cur).tb || st(S.cur).u[1] > 0,
        slip: Math.max(me.slipLevel || 0, (me.brkOn && me.v > 14) ? 0.5 : 0), wet: R.wet, nit: me.nit,
        airborne: me.z > 0.05, punctured: me.punctured
      });
    } else if (RT.mode === 'city') { stepParts(rawDt); window.NDR?.cityStep?.(rawDt); }
    else { stepParts(rawDt); window.NDAudio?.updateEngine?.({ on: false }); }

    window.NDR?.draw?.();
  }

  function ui() {
    syncGarageCar();
    S.cars = ownedCars().length; S.lvl = lvl();
    const navKey = RT.sheet === 'workshop' ? 'garage' : RT.sheet;
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.sh === navKey));
    const topAva = $('#topAva');
    if (topAva) topAva.innerHTML = avatarSvg(S.avatar);
    updateCityRoomBar();
    renderGlobalAlert();

    const qSt = $('#qStory');
    if (qSt) { const epN = S.storyEp || 0; qSt.textContent = epN < STORY_EPISODES.length ? `СЮЖЕТ ${epN + 1}` : 'БОССЫ'; }

    if (RT.mode === 'race') {
      const res = RT.res, R = RT.R, rp = $('#racePanel');
      if (!rp) return;
      if (res) {
        const gapStr = res.ta ? `Медаль: ${res.medal}` : `Отрыв: ${res.my <= res.op ? '-' : '+'}${Math.abs(res.my - res.op).toFixed(3)}с`;
        const raidHtml = res.policeRaid
          ? `<div class="rematch-box"><div class="m mono" style="color:#ff6b6b">! ПОЛИЦИЯ НАКРЫЛА НЕЛЕГАЛЬНЫЙ СТАРТ!</div>
             <div class="grid2"><button class="b crim" data-a="raidescape">УЙТИ В ГОРОД (+35% $)</button><button class="b" data-a="raidbribe">ОТКУПИТЬСЯ (-${fmt$(Math.round(res.pr * 0.15))})</button></div></div>`
          : '';
        rp.innerHTML = `<div class="card"><div class="row"><h2 style="font-size:15px;color:${res.win ? '#3fb977' : '#e05252'}">${res.ta ? res.medal : (res.win ? 'ПОБЕДА В ЗАЕЗДЕ' : 'ПОРАЖЕНИЕ')}</h2><span class="badge mono">${res.pr ? '+' + fmt$(res.pr, res.pr >= 1e6) : (res.eloDelta ? (res.eloDelta > 0 ? '+' : '') + res.eloDelta + ' ELO' : '$0')}</span></div>
        ${res.wagerTxt ? `<div class="story-box mono" style="padding:8px;border-color:var(--acc);color:var(--acc)">${res.wagerTxt}</div>` : ''}
        ${res.bossQuote ? `<div class="story-box" style="padding:8px">«${res.bossQuote}»</div>` : ''}
        ${raidHtml}
        <div class="stat-grid">
          <div class="stat-box"><span class="m">ТВОЁ ВРЕМЯ</span><b>${res.my.toFixed(3)}c</b></div>
          <div class="stat-box"><span class="m">${res.ta ? 'РЕКОРД' : 'СОПЕРНИК'}</span><b>${res.ta ? (S.ta[R.dk]?.t || res.my).toFixed(3) + 'c' : (res.op < 900 ? res.op.toFixed(3) + 'c' : 'ЖДЁМ...')}</b></div>
          <div class="stat-box"><span class="m">0–100 КМ/Ч</span><b>${res.t100 ? res.t100.toFixed(2) + 'c' : '—'}</b></div>
          <div class="stat-box"><span class="m">ФИНИШ</span><b>${res.trap} км/ч</b></div>
          <div class="stat-box"><span class="m">ШИНЫ</span><b style="color:${res.tireLeft < 30 ? '#e05252' : '#3fb977'}">${res.tireLeft}%</b></div>
          <div class="stat-box"><span class="m">ТУРБИНА</span><b style="color:${res.turboLeft < 35 ? '#e05252' : '#52a5e0'}">${res.turboLeft}%</b></div>
        </div>
        <div class="m mono">${gapStr}${res.dropTxt ? ` · <b style="color:var(--acc)">ДРОП: ${res.dropTxt}</b>` : ''}</div>
        ${res.storyEp != null ? '<button class="b go" data-a="storypost">ПРОДОЛЖИТЬ СЮЖЕТ ▸</button>'
          : (res.canRematch
            ? `<div class="grid2"><button class="b" data-a="exit">НА КАРТУ</button><button class="b on" data-a="dorematch">РЕВАНШ (+35% $) ▸</button></div>`
            : `<div class="grid2"><button class="b" data-a="exit">НА КАРТУ</button><button class="b crim" data-a="again">${R.online ? 'В ОНЛАЙН' : 'ЕЩЁ РАЗ'}</button></div>`)}</div>`;
      } else {
        rp.innerHTML = `<div class="race-bar">
          <canvas id="gg" style="width:100%;height:132px;flex-shrink:0;background:#0c0f16;border:2px solid var(--line);border-radius:10px"></canvas>
          <div class="ctl3">
            <button class="b ped brake" data-h="brake">ТОРМОЗ</button>
            <div class="mid">
              <button class="b on" data-h="up">▲</button>
              <button class="b blu" data-h="n2o" style="font-size:12px">N2O</button>
              <button class="b" data-h="down">▼</button>
            </div>
            <button class="b ped gas" data-h="gas">ГАЗ</button>
          </div>
        </div>`;
      }
      return;
    }

    if (RT.sheet === 'map' || RT.mode === 'city' || RT.mode === 'drift') return;
    const shTitle = $('#sheetTitle'), body = $('#sheetBody');
    if (shTitle) shTitle.textContent = SHEET_TITLES[RT.sheet] || 'МЕНЮ';
    if (!body) return;

    const ost = getOnlineState();
    const mine = ownedCars(), i = S.cur, c = carAt(i), s = stats(i), q = st(i), own = !!S.o[i];
    const tCol = q.tire > 55 ? '#3fb977' : (q.tire > 25 ? '#d99a38' : '#c94552'), tFee = tireCost(i);
    const fCol = (q.fuel ?? 100) > 35 ? '#3fb977' : ((q.fuel ?? 100) > 15 ? '#d99a38' : '#c94552'), fFee = refuelCost(i);
    const tbCol = (q.turboHp ?? 100) > 55 ? '#52a5e0' : ((q.turboHp ?? 100) > 25 ? '#d99a38' : '#c94552'), tbFee = turboRepairCost(i);
    const hasTurbo = !!(c.tb || q.u[1] > 0);
    const pathTxt = S.align > 1 ? 'ПУТЬ ЧЕСТИ' : (S.align < -1 ? 'ПУТЬ СИНДИКАТА' : 'НЕЙТРАЛЬНЫЙ ПУТЬ');
    const ev = getActiveEvent();
    let h = '';

    if (RT.sheet === 'bosses') {
      const epDone = S.storyEp || 0, defCnt = Object.keys(S.bossDef).filter(k => S.bossDef[k]).length;
      h += `<div class="pills"><button class="b ${RT.bossTab === 1 ? 'on' : ''}" data-a="btab" data-v="1">30 БОССОВ (${defCnt}/${BOSSES.length})</button><button class="b ${RT.bossTab === 0 ? 'on' : ''}" data-a="btab" data-v="0">СЮЖЕТ (${epDone}/${STORY_EPISODES.length})</button></div>`;
      if (RT.bossTab === 1) {
        const nextB = BOSSES.find(b => !S.bossDef[b.id]);
        h += `<div class="card"><div class="row"><div><h2>ЧЁРНЫЙ СПИСОК</h2><div class="m">Побеждено: <b>${defCnt}/${BOSSES.length}</b> · Репутация: <b style="color:var(--acc)"><i class="si star"></i>${S.rep}</b></div></div><span class="badge r3">${Math.round(defCnt / Math.max(1, BOSSES.length) * 100)}%</span></div>
        <div class="pills">${[['all', 'ВСЕ 30'], ['avail', 'ДОСТУПНЫЕ'], ['done', 'ПОБЕЖДЁННЫЕ']].map(([k, lb]) => `<button class="b ${RT.bossFilter === k ? 'on' : ''}" data-a="bfilt" data-v="${k}">${lb}</button>`).join('')}</div></div>`;
        const list = BOSSES.filter(b => RT.bossFilter === 'avail' ? (!S.bossDef[b.id] && S.rep >= b.repReq) : (RT.bossFilter === 'done' ? !!S.bossDef[b.id] : true));
        h += list.map(b => {
          const ci = clampCar(b.car), done = !!S.bossDef[b.id], locked = S.rep < b.repReq, isNext = nextB && nextB.id === b.id;
          return `<div class="boss-card ${isNext ? 'next' : ''} ${done ? 'done' : ''} ${locked ? 'locked' : ''}" data-a="openboss" data-v="${b.id}">
            <div class="boss-ava">${safeBossPortrait(b)}<span class="boss-rank">#${b.rank}</span></div>
            <div style="flex:1;min-width:0"><div class="row"><b>${b.name} «${b.nick}»</b><span class="badge">${done ? 'ПОБЕЖДЁН <i class="si ok"></i>' : (locked ? '<i class="si star"></i>' + b.repReq : fmt$(b.prize, true))}</span></div><div class="m mono">${carAt(ci).n} · ${b.hp} л.с. · ${(DIST[b.distIdx] || DIST[0] || { n: '' }).n}</div><div class="m" style="font-size:10px">${b.challenge} · ${b.style}</div></div>
          </div>`;
        }).join('') || '<div class="card"><div class="m">Нет боссов по фильтру.</div></div>';
      } else {
        const curEp = STORY_EPISODES[Math.min(epDone, Math.max(0, STORY_EPISODES.length - 1))];
        const doneAll = !curEp || epDone >= STORY_EPISODES.length, openCur = !doneAll && S.rep >= curEp.reqRep && (own || curEp.id === 0);
        h += `<div class="card" style="border-color:var(--acc)"><div class="row"><h2>${doneAll ? 'КАМПАНИЯ ПРОЙДЕНА!' : curEp.title}</h2><span class="badge r3">${pathTxt}</span></div>
          <div class="tbar"><div style="width:${Math.max(3, epDone / Math.max(1, STORY_EPISODES.length) * 100)}%;background:var(--acc)"></div></div>
          ${doneAll ? `<div class="m">Все ${STORY_ACTS.length} глав и ${STORY_EPISODES.length} миссий пройдены.</div>`
            : `<div class="m">Награда: <b style="color:#6ee0a0">${fmt$(curEp.pay)}</b> + кейс · ${S.rep >= curEp.reqRep ? 'Готов к выезду' : 'Нужно <i class="si star"></i>' + curEp.reqRep}</div>
            <button class="b ${openCur ? 'crim' : 'on'}" data-a="openep" data-v="${curEp.id}" ${openCur ? '' : 'disabled'}>${openCur ? 'ПРОДОЛЖИТЬ СЮЖЕТ ▸' : 'НУЖНО <i class="si star"></i>' + curEp.reqRep + ' РЕП'}</button>`}</div>`;
        STORY_ACTS.forEach(ac => {
          const eps = STORY_EPISODES.filter(e => e.act === ac.id);
          h += `<div class="card"><h2>${ac.title}</h2>` + eps.map(ep => {
            const isDone = ep.id < epDone, isCur = ep.id === epDone, locked = ep.id > epDone || S.rep < ep.reqRep;
            const sp = getSpeaker(ep.speaker);
            return `<div class="boss-card ${isCur ? 'next' : ''} ${isDone ? 'done' : ''} ${locked ? 'locked' : ''}" data-a="openep" data-v="${ep.id}" ${locked && !isDone ? 'style="pointer-events:none"' : ''}>
              <div class="boss-ava">${safeBossPortrait(sp)}</div>
              <div style="flex:1;min-width:0"><div class="row"><b>${ep.title}</b><span class="badge">${isDone ? '<i class="si ok"></i>' : fmt$(ep.pay, true)}</span></div><div class="m mono">${(DIST[ep.race.dk] || DIST[0] || { n: '' }).n} · <i class="si star"></i>${ep.reqRep}</div></div>
            </div>`;
          }).join('') + '</div>';
        });
      }
    }

    if (RT.sheet === 'garage') {
      if (!mine.length) {
        h += '<div class="card"><h2>ГАРАЖ ПУСТ</h2><div class="m">Загляни в Автосалон или начни сюжет.</div><button class="b go" data-a="goshop">ОТКРЫТЬ АВТОСАЛОН</button></div>';
      } else {
        const canSell = mine.length > 1 && c.pr > 0;
        const sw = ENGINE_SWAPS[q.swap || 0] || ENGINE_SWAPS[0];
        const hpCap = Math.max(Math.round(c.hp * 1.48), CLASS_HP_CAP[c.cls] || 650);
        const slotCost = calcSlotCost(S.garSlots);
        const emptySlots = Math.max(0, (S.garSlots || GARAGE_SLOT_BASE) - mine.length);

        h += `<div class="gar-hero">
          <div class="row">
            <div><h2>${c.n}</h2><div class="m mono">Класс <b style="color:#fff">${c.cls}</b> · Лимит ${hpCap} л.с. · PI <b style="color:var(--acc)">${s.pi}</b></div></div>
            ${plateHtml(q.plate)}
          </div>
          <div class="gar-specs">
            <div class="gar-spec"><span>МОЩНОСТЬ</span><b>${s.hp} л.с.</b></div>
            <div class="gar-spec"><span>МАССА</span><b>${s.w} кг</b></div>
            <div class="gar-spec"><span>ПРИВОД</span><b>${c.drive.toUpperCase()}</b></div>
            <div class="gar-spec"><span>КПП</span><b>${c.g} MT</b></div>
          </div>
          <div class="stat-bars">
            <div><div class="sb-lbl"><span>Скорость</span><b>${s.spdBar}</b></div><div class="tbar"><div style="width:${s.spdBar}%;background:var(--acc)"></div></div></div>
            <div><div class="sb-lbl"><span>Ускорение</span><b>${s.accBar}</b></div><div class="tbar"><div style="width:${s.accBar}%;background:var(--crim2)"></div></div></div>
            <div><div class="sb-lbl"><span>Управление</span><b>${s.hndBar}</b></div><div class="tbar"><div style="width:${s.hndBar}%;background:#3fb977"></div></div></div>
          </div>

          <div class="maint-box">
            <div class="maint-row">
              <span class="mlbl">БАК ${Math.round(q.fuel ?? 100)}%</span>
              <div class="tbar"><div style="width:${q.fuel ?? 100}%;background:${fCol}"></div></div>
              <button class="b ${(q.fuel ?? 100) < 35 ? 'on' : ''}" style="padding:4px 8px;font-size:9.5px" data-a="refuel" ${(q.fuel ?? 100) >= 99 || S.cash < fFee ? 'disabled' : ''}>${(q.fuel ?? 100) >= 99 ? 'ПОЛНЫЙ' : 'ЗАПРАВИТЬ ' + fmt$(fFee)}</button>
            </div>
            <div class="maint-row">
              <span class="mlbl">ШИНЫ ${Math.round(q.tire)}%</span>
              <div class="tbar"><div style="width:${q.tire}%;background:${tCol}"></div></div>
              <button class="b ${q.tire < 45 ? 'on' : ''}" style="padding:4px 8px;font-size:9.5px" data-a="fixtire" ${q.tire >= 99 || S.cash < tFee ? 'disabled' : ''}>${q.tire >= 99 ? '100%' : 'СМЕНА ' + fmt$(tFee)}</button>
            </div>
            ${hasTurbo ? `<div class="maint-row">
              <span class="mlbl">ТУРБО ${Math.round(q.turboHp ?? 100)}%</span>
              <div class="tbar"><div style="width:${q.turboHp ?? 100}%;background:${tbCol}"></div></div>
              <button class="b ${(q.turboHp ?? 100) < 55 ? 'on' : ''}" style="padding:4px 8px;font-size:9.5px" data-a="fixturbo" ${(q.turboHp ?? 100) >= 99 || S.cash < tbFee ? 'disabled' : ''}>${(q.turboHp ?? 100) >= 99 ? 'ОК' : 'РЕМОНТ ' + fmt$(tbFee)}</button>
            </div>` : ''}
          </div>
        </div>

        <div class="gar-actions">
          <button class="gar-tile ws" data-a="openws" data-v="0">
            <b>АВТОМАСТЕРСКАЯ И СТАЙЛИНГ ▸</b>
            <span>Тюнинг узлов, свапы (${sw.name.split(' ')[0]}), винилы, 15 дисков и КПП</span>
          </button>
          <button class="gar-tile" data-a="race"><b>БЫСТРЫЙ ДРАГ</b><span>На старт (-${FUEL_CFG.dragCost}% бака)</span></button>
          <button class="gar-tile" data-a="godrift"><b>2.5D ДРИФТ-АРЕНА</b><span>Узкий тех-трек + декор</span></button>
          <button class="gar-tile" data-a="openws" data-v="3"><b>ВИНИЛЫ И НАКЛЕЙКИ</b><span>Уникальные ливреи на каждое авто</span></button>
          <button class="gar-tile" data-a="openws" data-v="1"><b>СВАП И ДЕТАЛИ (${S.inv.length})</b><span>Свап моторов и склад деталей</span></button>
        </div>

        <div class="card">
          <div class="row">
            <h2>СЛОТЫ ГАРАЖА (${Math.min(mine.length, S.garSlots)}/${S.garSlots}${mine.length > S.garSlots ? ' · резерв +' + (mine.length - S.garSlots) : ''})</h2>
            ${S.garSlots < GARAGE_SLOT_MAX
              ? `<button class="b on" style="padding:4px 8px;font-size:9.5px" data-a="buyslot" ${S.cash < slotCost ? 'disabled' : ''}>+1 СЛОТ · ${fmt$(slotCost, slotCost >= 1e5)}</button>`
              : '<span class="badge r3">МАКС СЛОТОВ</span>'}
          </div>
          <div class="gar-dock">
            ${mine.map(idx => {
              const mc = carAt(idx), ms = stats(idx);
              return `<div class="gar-car-slot ${idx === i ? 'on' : ''}" data-a="pickown" data-v="${idx}">
                <img src="${carSrc(idx)}" alt="">
                <div class="gn">${mc.n}</div>
                <div class="gp">${ms.hp} л.с. · ${mc.cls}</div>
              </div>`;
            }).join('')}
            ${Array.from({ length: Math.min(3, emptySlots) }, () => `<div class="gar-car-slot empty" data-a="goshop"><b style="font-size:16px">+</b><span style="font-size:9px">СВОБОДНЫЙ СЛОТ</span></div>`).join('')}
          </div>
          ${canSell ? `<button class="b" data-a="sell">ПРОДАТЬ ТЕКУЩУЮ · ${fmt$(c.pr * 0.50, true)}</button>` : ''}
        </div>

        <div class="card">
          <h2>АТМОСФЕРА ГАРАЖА</h2>
          ${GARAGE_THEMES.map(th => {
            const has = !!S.ownThemes[th.id], actv = S.garageTheme === th.id;
            return `<div class="theme-card ${actv ? 'on' : ''}" style="--tc:${th.acc}">
              <div style="flex:1;min-width:0"><b style="color:#fff;font-size:11px">${th.name}</b><div class="m" style="font-size:9.5px">${th.bonus}</div></div>
              <button class="b ${actv ? 'on' : (has ? 'blu' : 'go')}" style="padding:5px 9px;font-size:9.5px" data-a="settheme" data-v="${th.id}" ${actv || (!has && S.cash < th.pr) ? 'disabled' : ''}>${actv ? 'АКТИВНА' : (has ? 'ВЫБРАТЬ' : fmt$(th.pr, th.pr >= 1e5))}</button>
            </div>`;
          }).join('')}
        </div>`;
      }
    }

    if (RT.sheet === 'workshop') {
      if (!mine.length) {
        h += '<div class="card"><h2>НЕТ МАШИНЫ</h2><button class="b go" data-a="goshop">В АВТОСАЛОН</button></div>';
      } else {
        const wt = RT.wsTab;
        const hpCap = Math.max(Math.round(c.hp * 1.48), CLASS_HP_CAP[c.cls] || 650);
        h += `<div class="row">
          <button class="b" style="padding:5px 9px;font-size:10px" data-a="gogar">◀ В ГАРАЖ</button>
          <div class="mono" style="font-size:10.5px;color:#fff"><b>${c.n}</b> · <span style="color:var(--acc)">${s.hp}/${hpCap} л.с.</span></div>
        </div>
        <div class="tabs">${[['ТЮНИНГ', 0], ['СВАП/ДЕТАЛИ', 1], ['КПП/ПОДВ', 2], ['СТАЙЛИНГ', 3], ['ДИНО', 4]].map(([lb, v]) => `<button class="b ${wt === v ? 'on' : ''}" data-a="wstab" data-v="${v}">${lb}</button>`).join('')}</div>`;

        if (wt === 0) {
          h += `<div class="card" style="border-color:var(--acc)"><div class="row"><div><b>Реалистичный тюнинг (${c.cls}-класс)</b><div class="m">Предел кузова: <b style="color:var(--acc)">${hpCap} л.с.</b> · Для большей мощности бери авто классом выше.</div></div><span class="badge mono">${s.hp} л.с.</span></div></div>` +
          UP.map((u, k) => {
            const l = q.u[k] || 0, mx = UP_MAX_LV[k] || 10;
            const matching = S.inv.filter(p => p.u === k).sort((a, b) => b.tier - a.tier);
            const bestPart = matching[0];
            const upFee = calcUpgradeCost(k, l, c.pr);
            const pct = Math.min(100, Math.round((l / mx) * 100));
            return `<div class="card"><div class="row"><div><b>${u[0]}</b> <span class="m">${u[2]}</span></div><span class="badge mono" style="color:var(--acc)">УР. ${l}/${mx}</span></div>
            <div class="tbar"><div style="width:${pct}%;background:${k <= 1 ? 'var(--crim2)' : 'var(--acc)'}"></div></div>
            ${l >= mx ? '<div class="badge" style="text-align:center">МАКСИМАЛЬНЫЙ УРОВЕНЬ</div>'
              : `<div class="row">
                  <button class="b go" style="flex:1" data-a="upgnode" data-v="${k}" ${S.cash < upFee ? 'disabled' : ''}>+1 УРОВЕНЬ · ${fmt$(upFee, upFee >= 1e5)}</button>
                  ${bestPart ? `<button class="b on" style="padding:8px 8px;font-size:9.5px" data-a="usep" data-v="${bestPart.id}">СО СКЛАДА (+${RAR[bestPart.tier][2]})</button>` : ''}
                </div>`}</div>`;
          }).join('');
        } else if (wt === 1) {
          const cat = RT.partCat || 0, curNodeLv = q.u[cat] || 0, maxLv = UP_MAX_LV[cat] || 10;
          h += `<div class="card" style="border-color:var(--crim2)">
            <div class="row"><h2>СВАП ДВИГАТЕЛЯ</h2><span class="badge mono">${c.cls} КЛАСС</span></div>
            ${ENGINE_SWAPS.map(sw => {
              const has = !!q.ownSwaps[sw.id], actv = (q.swap || 0) === sw.id, allowed = canUseSwap(c, sw);
              return `<div class="swap-card ${actv ? 'on' : ''}">
                <div style="flex:1;min-width:0">
                  <b style="color:#fff;font-size:11px">${sw.name}</b>
                  <div class="m mono" style="font-size:9.5px;color:${allowed ? (actv ? 'var(--acc)' : '#9aa4b8') : '#e05252'}">+${sw.addHp} л.с. · +${sw.addRpm} RPM${allowed ? '' : ' · Нужен класс ' + sw.minCls + '+'}</div>
                </div>
                <button class="b ${actv ? 'on' : (has ? 'blu' : 'go')}" style="padding:5px 9px;font-size:9.5px" data-a="buyswap" data-v="${sw.id}" ${actv || !allowed || (!has && S.cash < sw.pr) ? 'disabled' : ''}>${actv ? 'СТОИТ' : (!allowed ? 'КЛАСС ' + sw.minCls : (has ? 'ПОСТАВИТЬ' : fmt$(sw.pr, sw.pr >= 1e6)))}</button>
              </div>`;
            }).join('')}
          </div>
          <div class="card">
            <div class="row"><h2>МАГАЗИН ДЕТАЛЕЙ</h2><span class="badge mono">СКЛАД: ${S.inv.length}</span></div>
            <div class="pills" style="flex-wrap:wrap">${UP.map((u, k) => `<button class="b ${cat === k ? 'on' : ''}" style="flex:0 1 auto;padding:5px 7px" data-a="pcat" data-v="${k}">${u[0]}</button>`).join('')}</div>
            <div class="row"><h2>${UP[cat]?.[0] || ''}</h2><span class="badge mono">УР. ${curNodeLv}/${maxLv}</span></div>
            ${[0, 1, 2, 3].map(tr => {
              const pName = UP[cat]?.[3]?.[tr] || 'Деталь', rCol = RAR[tr]?.[1] || '#fff', boost = RAR[tr]?.[2] || 1, pr = partBuyPrice(cat, tr);
              const inBag = S.inv.filter(p => p.u === cat && p.tier === tr);
              return `<div class="part-card" style="color:${rCol}">
                <div class="part-ico">${PART_SVG[cat] || ''}</div>
                <div style="flex:1;min-width:0">
                  <div class="row"><b style="color:#fff;font-size:11.5px">${pName}</b><span class="badge r${tr}">${RAR[tr]?.[0] || ''}</span></div>
                  <div class="m mono">+${boost} ур. узла · на складе: <b style="color:#fff">${inBag.length}</b></div>
                </div>
                <div style="display:flex;flex-direction:column;gap:4px">
                  <button class="b go" style="padding:5px 9px;font-size:10px" data-a="buypart" data-u="${cat}" data-t="${tr}" ${S.cash < pr ? 'disabled' : ''}>${fmt$(pr, pr >= 100000)}</button>
                  ${inBag.length && curNodeLv < maxLv ? `<button class="b on" style="padding:4px 8px;font-size:9px" data-a="usep" data-v="${inBag[0].id}">ПОСТАВИТЬ</button>` : ''}
                </div>
              </div>`;
            }).join('')}
          </div>`;
        } else if (wt === 2) {
          h += `<div class="card"><div class="row"><h2>КПП · ${c.g} передач</h2><button class="b" style="padding:5px 8px;font-size:10px" data-a="kppreset">СБРОС</button></div>
          <div class="row"><span class="m">Главная пара</span><b class="mono">${q.fd.toFixed(2)}</b></div>
          <input type="range" id="fd" min="2.8" max="4.8" step="0.05" value="${q.fd}" style="width:100%;accent-color:#d99a38">
          ${q.gr.map((gv, gi) => `<div class="row"><span class="m mono">${gi + 1}-я передача</span><input type="range" data-gi="${gi}" min="0.55" max="4.3" step="0.04" value="${gv}" style="flex:1;accent-color:#d99a38"><b class="mono" style="width:38px;text-align:right">${gv.toFixed(2)}</b></div>`).join('')}</div>
          <div class="card"><h2>НАСТРОЙКА ПОДВЕСКИ</h2>
          <div class="row"><span class="m">Высота клиренса</span><b class="mono" id="rideh-v">${q.rideH > 0 ? '-' : (q.rideH < 0 ? '+' : '')}${Math.abs(q.rideH) * 5} мм</b></div>
          <input type="range" id="rideh" min="-3" max="5" step="1" value="${q.rideH}" style="width:100%;accent-color:#d99a38">
          <div class="row"><span class="m">Жёсткость амортизаторов</span><b class="mono" id="stiff-v">${q.suspStiff}/10</b></div>
          <input type="range" id="stiff" min="1" max="10" step="1" value="${q.suspStiff}" style="width:100%;accent-color:#d99a38"></div>
          <div class="card"><h2>КОНФИГУРАЦИИ (3 СЛОТА)</h2>${[0, 1, 2].map(sl => { const pv = q.presets[sl]; return `<div class="row"><span class="m">Сет #${sl + 1}: ${pv ? `FD ${pv.fd.toFixed(2)} · Жёстк. ${pv.suspStiff}` : 'пусто'}</span><div class="row"><button class="b" style="padding:5px 8px;font-size:10px" data-a="psave" data-v="${sl}">СОХР</button><button class="b ${pv ? 'on' : ''}" style="padding:5px 8px;font-size:10px" data-a="pload" data-v="${sl}" ${pv ? '' : 'disabled'}>ЗАГР</button></div></div>`; }).join('')}</div>`;
        } else if (wt === 3) {
          const ss = RT.styleSub;
          h += `<div class="pills">${[['КУЗОВ/ДИСКИ', 0], ['ВИНИЛЫ', 3], ['НАКЛЕЙКИ', 1], ['НОМЕРА', 2]].map(([lb, v]) => `<button class="b ${ss === v ? 'on' : ''}" data-a="ssub" data-v="${v}">${lb}</button>`).join('')}</div>`;
          if (ss === 0) {
            const curRim = q.ext.rim || 0, wNames = window.NDR?.WHEEL_NAMES || [];
            h += `<div class="card"><div class="row"><span class="m">ДИСКИ И КОЛЁСА (СТОК + 15)</span><span class="badge mono">${fmt$(RIM_PRICE)}</span></div>
              <div class="grid3">${Array.from({ length: 16 }, (_, k) => {
                const has = k === 0 || !!q.ownExt['rim_' + k], actv = curRim === k, th = window.NDR?.getWheelThumb?.(k) || '';
                return `<div class="rim-tile ${actv ? 'on' : ''}" data-a="rimsel" data-v="${k}">${k === 0 ? `<div class="mono" style="width:46px;height:46px;line-height:46px;border-radius:50%;background:#1b202e;color:var(--acc);font-size:10px">СТОК</div>` : (th ? `<img src="${th}" alt="">` : `<div class="mono" style="width:46px;height:46px;line-height:46px;border-radius:50%;background:#1b202e;color:#fff">#${k}</div>`)}<div style="font-size:9px;font-weight:700;color:#fff">${wNames[k] || ('Диск ' + k)}</div><div class="mono" style="font-size:8px;color:${actv ? 'var(--acc)' : (has ? '#6ee0a0' : '#aeb7cc')}">${actv ? 'СТОИТ' : (has ? 'КУПЛЕНО' : fmt$(RIM_PRICE))}</div></div>`;
              }).join('')}</div></div>
              <div class="card"><div class="row"><span class="m">ЦВЕТ ПОКРАСКИ</span><span class="badge mono">${fmt$(COL_PRICE)}</span></div><div class="row" style="justify-content:flex-start;flex-wrap:wrap">${COL.map((cc, k) => `<button class="sw ${q.c === k ? 'on' : ''} ${q.ownCol[k] ? '' : 'locked'}" style="background:${hsl(cc, 0)}" data-a="sty" data-f="c" data-v="${k}"></button>`).join('')}</div></div>` +
              EXT_OPTS.map(([f, nm, arr, prs]) => `<div class="card"><div class="m">${nm}</div><div class="grid3">${arr.map((t, k) => { const key = f + '_' + k, has = k === 0 || !!q.ownExt[key], actv = (q.ext[f] || 0) === k, pr = prs[k]; return `<button class="b ext-btn ${actv ? 'on' : ''}" data-a="ext" data-f="${f}" data-v="${k}"><span>${t}</span><span class="ext-pr">${actv ? 'СТОИТ' : (has ? 'КУПЛЕНО' : fmt$(pr))}</span></button>`; }).join('')}</div></div>`).join('');
          } else if (ss === 3) {
            const stkApi = window.NDStickers, vList = stkApi?.VINYLS || [], curV = q.vinyl || { id: 'none', c1: '', c2: '' };
            h += `<div class="card"><h2>ПОЛНОКУЗОВНЫЕ ВИНИЛЫ</h2>
              <div class="m">У каждой машины есть свой фирменный винил + 14 стильных ливрей с настройкой цветов.</div>
              ${curV.id !== 'none' ? `<div style="border-top:1px solid var(--line);padding-top:7px;display:flex;flex-direction:column;gap:5px">
                <div class="m mono">Основной цвет винила:</div>
                <div class="row" style="justify-content:flex-start;flex-wrap:wrap">${LC.map(cc => `<button class="sw ${curV.c1 === cc ? 'on' : ''}" style="background:${cc};width:24px;height:24px" data-a="vncol" data-f="c1" data-v="${cc}"></button>`).join('')}</div>
                <div class="m mono">Акцентный цвет винила:</div>
                <div class="row" style="justify-content:flex-start;flex-wrap:wrap">${LC.map(cc => `<button class="sw ${curV.c2 === cc ? 'on' : ''}" style="background:${cc};width:24px;height:24px" data-a="vncol" data-f="c2" data-v="${cc}"></button>`).join('')}</div>
              </div>` : ''}
              <div class="grid2">${vList.map(v => {
                const has = v.id === 'none' || !!q.ownVinyls[v.id], actv = curV.id === v.id;
                const prev = stkApi?.vinylPreviewDataUrl?.(v.id, i) || '';
                return `<div class="vinyl-tile ${actv ? 'on' : ''}" data-a="vnsel" data-v="${v.id}">
                  ${prev ? `<img src="${prev}" alt="">` : ''}
                  <div style="font-size:10px;font-weight:700;color:#fff">${v.name}</div>
                  <div class="mono" style="font-size:8.5px;color:${actv ? 'var(--acc)' : (has ? '#6ee0a0' : '#aeb7cc')}">${actv ? 'СТОИТ' : (has ? 'КУПЛЕНО' : fmt$(v.pr))}</div>
                </div>`;
              }).join('')}</div>
            </div>`;
          } else if (ss === 1) {
            const stkApi = window.NDStickers;
            if (!stkApi) h += '<div class="card"><div class="m">Модуль наклеек не загрузился.</div></div>';
            else {
              const layers = q.stickers, selIdx = RT.stkSel >= layers.length ? layers.length - 1 : RT.stkSel; RT.stkSel = selIdx;
              const sel = selIdx >= 0 ? layers[selIdx] : null;
              h += `<div class="card"><div class="row"><h2>СЛОИ НА КУЗОВЕ (${layers.length}/10)</h2>${layers.length ? '<button class="b crim" style="padding:4px 8px;font-size:9px" data-a="stkclear">ОЧИСТИТЬ</button>' : ''}</div>
              <div style="display:flex;gap:4px;overflow-x:auto;padding-bottom:2px">${layers.length ? layers.map((ly, idx) => { const it = stkApi.BY_ID[ly.id]; return `<button class="layer-chip ${idx === selIdx ? 'on' : ''}" data-a="stksel" data-v="${idx}">#${idx + 1} ${it?.name || ly.id}</button>`; }).join('') : '<span class="m">Выбери любую из 44 наклеек ниже.</span>'}</div>
              ${sel ? `<div style="border-top:1px solid var(--line);padding-top:7px;display:flex;flex-direction:column;gap:5px">
                <div class="row"><span class="m mono">X</span><input type="range" data-sk="x" min="0.06" max="0.94" step="0.01" value="${sel.x}" style="flex:1;accent-color:#d99a38"><span class="m mono">Y</span><input type="range" data-sk="y" min="0.20" max="0.86" step="0.01" value="${sel.y}" style="flex:1;accent-color:#d99a38"></div>
                <div class="row"><span class="m mono">РАЗМ</span><input type="range" data-sk="sc" min="0.3" max="2.4" step="0.05" value="${sel.sc}" style="flex:1;accent-color:#d99a38"><span class="m mono">УГОЛ</span><input type="range" data-sk="rot" min="-180" max="180" step="3" value="${sel.rot || 0}" style="flex:1;accent-color:#d99a38"></div>
                <div class="row"><span class="m mono">ПРОЗР</span><input type="range" data-sk="op" min="0.2" max="1" step="0.05" value="${sel.op ?? 0.95}" style="flex:1;accent-color:#d99a38"></div>
                <div class="row" style="justify-content:flex-start;flex-wrap:wrap">${LC.map(cc => `<button class="sw ${sel.col === cc ? 'on' : ''}" style="background:${cc};width:24px;height:24px" data-a="stkcol" data-v="${cc}"></button>`).join('')}</div>
                <div class="grid4"><button class="b ${sel.fx ? 'on' : ''}" style="padding:6px 3px;font-size:9px" data-a="stkfx">ОТР. X</button><button class="b ${sel.fy ? 'on' : ''}" style="padding:6px 3px;font-size:9px" data-a="stkfy">ОТР. Y</button><button class="b" style="padding:6px 3px;font-size:9px" data-a="stkdup">КОПИЯ</button><button class="b crim" style="padding:6px 3px;font-size:9px" data-a="stkdel">УДАЛИТЬ</button></div>
              </div>` : ''}</div>
              <div class="card"><h2>КАТАЛОГ НАКЛЕЕК (${stkApi.ITEMS.length})</h2>
              <div class="pills" style="flex-wrap:wrap">${stkApi.CATS.map(([cid, cn]) => `<button class="b ${RT.stkCat === cid ? 'on' : ''}" style="flex:0 1 auto;padding:5px 7px" data-a="stkcat" data-v="${cid}">${cn}</button>`).join('')}</div>
              <div class="grid3">${stkApi.ITEMS.filter(it => it.cat === RT.stkCat).map(it => { const has = !!S.ownStickers[it.id]; return `<div class="stk-tile" data-a="stkadd" data-v="${it.id}"><img src="${stkApi.previewDataUrl(it.id)}"><div style="font-size:9.5px;font-weight:700;color:#fff">${it.name}</div><div class="mono" style="font-size:8.5px;color:${has ? '#6ee0a0' : 'var(--acc)'}">${has ? 'ДОБАВИТЬ' : fmt$(it.pr)}</div></div>`; }).join('')}</div></div>`;
            }
          } else {
            const pl = q.plate;
            h += `<div class="card"><div class="row"><h2>ГОСНОМЕР</h2>${plateHtml(pl)}</div>
            <div class="grid2">${PLATE_STYLES.map(([nm, pr], k) => { const has = !!pl.own[k], actv = pl.style === k; return `<button class="b ext-btn ${actv ? 'on' : ''}" data-a="plst" data-v="${k}"><span>${nm}</span><span class="ext-pr">${actv ? 'СТОИТ' : (has ? 'КУПЛЕНО' : fmt$(pr))}</span></button>`; }).join('')}</div>
            <div class="m">Свой номер: $4,500 · Блат (777/001/АМР/ВОР): $45,000</div>
            <div class="row"><input class="text-input" id="pl-txt" maxlength="6" value="${pl.txt}" placeholder="А777АА" style="flex:1"><input class="text-input" id="pl-reg" maxlength="3" value="${pl.reg}" placeholder="77" style="width:68px"></div>
            <div class="grid2"><button class="b" data-a="plrand">СЛУЧАЙНЫЙ ($600)</button><button class="b go" data-a="plbuy">ОФОРМИТЬ</button></div></div>`;
          }
        } else if (wt === 4) {
          h += `<canvas id="dy" style="width:100%;height:136px;flex-shrink:0;background:#0c0f16;border:1px solid var(--line);border-radius:8px"></canvas><button class="b on" data-a="dyno">${RT.dy.run ? 'ИДЁТ ЗАМЕР...' : 'ЗАМЕР НА ДИНОСТЕНДЕ'}</button>`;
        }
      }
    }

    if (RT.sheet === 'orders') {
      h += `<div class="event-banner" style="--evc:${ev.col}">
        <div class="row"><b style="color:${ev.col};font-size:11.5px"><i class="si star"></i> МИНИ-ИВЕНТ: ${ev.name}</b><span class="badge mono">${ev.timeLeftStr || '2ч'}</span></div>
        <div class="m" style="color:#d6dce8">${ev.desc}</div>
      </div>`;

      if (S.rematch) {
        h += `<div class="rematch-box">
          <div class="row"><b style="color:#fff">ДОСТУПЕН РЕВАНШ (+35% $)</b><span class="badge r3">${fmt$(S.rematch.prize, S.rematch.prize >= 1e6)}</span></div>
          <div class="m mono">${S.rematch.name} · ${carAt(clampCar(S.rematch.car)).n} (${S.rematch.hp} л.с.)</div>
          <button class="b on" data-a="dorematch" ${own ? '' : 'disabled'}>ВЗЯТЬ РЕВАНШ ▸</button>
        </div>`;
      }

      h += `<div class="pills">${[['ЗАКАЗЫ', 0], ['ЧЁРНЫЙ ГРУЗ', 1], ['НЕЛЕГАЛКИ', 2]].map(([lb, v]) => `<button class="b ${RT.ordSub === v ? 'on' : ''}" data-a="ordsub" data-v="${v}">${lb}</button>`).join('')}</div>`;

      if (RT.ordSub === 0) {
        h += `<div class="card"><div class="row"><h2>БЫСТРЫЙ ВЫЕЗД</h2><span class="badge mono">${fmt$(PR(streetBasePrize()), true)}${S.streak > 0 ? ` · ×${streakMult().toFixed(2)}` : ''}</span></div>
        <div class="pills">${[['d', 402, '402 м', S.opt.d == 402], ['d', 804, '804 м', S.opt.d == 804], ['wet', S.opt.wet ? 0 : 1, 'Дождь', S.opt.wet], ['tod', (S.opt.tod + 1) % 5, 'Свет: ' + (TOD_NAMES[S.opt.tod] || 'АВТО'), S.opt.tod > 0]].map(o => `<button class="b ${o[3] ? 'on' : ''}" data-a="opt" data-f="${o[0]}" data-v="${o[1]}">${o[2]}</button>`).join('')}</div>
        <div class="grid3"><button class="b crim" data-a="race" ${own ? '' : 'disabled'}>ДРАГ</button><button class="b on" data-a="gocity" ${own ? '' : 'disabled'}>ГОРОД</button><button class="b blu" data-a="godrift" ${own ? '' : 'disabled'}>ДРИФТ</button></div></div>` +
        ORDER_POOL.map(o => {
          const dObj = DIST[o.dk] || DIST[0], unlocked = window.NDMap?.isDistrictUnlocked ? window.NDMap.isDistrictUnlocked(dObj, S) : true;
          const ok = own && unlocked && s.pi >= o.reqPi && (o.kind !== 'clan' || S.clan);
          return `<div class="card"><div class="row"><div><b>${o.title}</b> <span class="badge">${o.diff}</span><div class="m">${o.route} · ${o.km}${o.reqPi ? ` · PI ${o.reqPi}+` : ''}</div></div><b class="mono" style="color:#6ee0a0">${fmt$(o.pay, o.pay >= 1e6)}</b></div>
          <div class="m">${o.desc}</div>
          <button class="b go" data-a="acceptord" data-v="${o.id}" ${ok ? '' : 'disabled'}>${!unlocked ? 'РАЙОН В ТУМАНЕ' : (ok ? 'ПРИНЯТЬ КОНТРАКТ' : 'НУЖЕН PI ' + o.reqPi + (o.kind === 'clan' ? ' И КЛАН' : ''))}</button></div>`;
        }).join('');
      } else if (RT.ordSub === 1) {
        h += `<div class="card"><div class="m">Высокорисковая контрабанда по кривым дорогам города: сразу дают звёзды розыска, но платят в разы больше.</div></div>` +
        BLACK_CARGO.map(bc => {
          const pay = Math.round(bc.pay * (ev.id === 'ev_cargo' ? ev.cashMul : 1));
          const ok = own && s.pi >= bc.reqPi;
          return `<div class="card risk-card">
            <div class="row"><div><h2>${bc.title}</h2><div class="m mono">${(DIST[bc.dk] || DIST[0] || { n: '' }).n} · ${'<i class="si star"></i>'.repeat(bc.stars)} · ${bc.time}с · PI ${bc.reqPi}+</div></div><b class="mono" style="color:#6ee0a0">${fmt$(pay, pay >= 1e6)}</b></div>
            <div class="m">${bc.desc}</div>
            <button class="b on" data-a="startbc" data-v="${bc.id}" ${ok ? '' : 'disabled'}>${ok ? 'ВЗЯТЬ ЧЁРНЫЙ ГРУЗ ▸' : 'НУЖЕН PI ' + bc.reqPi}</button>
          </div>`;
        }).join('');
      } else {
        h += `<div class="card"><div class="m">Нелегальные заезды на крупный взнос. При победе — жирный куш, но после финиша возможна облава полиции!</div></div>` +
        ILLEGAL_RACES.map(il => {
          const pay = Math.round(il.prize * (ev.id === 'ev_street' ? ev.cashMul : 1));
          const ok = own && s.pi >= il.reqPi && S.cash >= il.buyIn;
          return `<div class="card illegal-card">
            <div class="row"><div><h2>${il.title}</h2><div class="m mono">${il.dist}м · Взнос ${fmt$(il.buyIn, true)} · Риск облавы ${Math.round(il.policeChance * 100)}%</div></div><b class="mono" style="color:#6ee0a0">${fmt$(pay, pay >= 1e6)}</b></div>
            <div class="m">${il.desc}</div>
            <button class="b crim" data-a="startil" data-v="${il.id}" ${ok ? '' : 'disabled'}>${s.pi < il.reqPi ? 'НУЖЕН PI ' + il.reqPi : (S.cash < il.buyIn ? 'НУЖЕН ВЗНОС ' + fmt$(il.buyIn, true) : 'ВЫЙТИ НА НЕЛЕГАЛКУ ▸')}</button>
          </div>`;
        }).join('');
      }
    }

    if (RT.sheet === 'shop') {
      h += `<div class="pills">${[['САЛОН', 0], ['ПОРТ (АУКЦИОН)', 3], ['КЕЙСЫ', 1], ['СКЛАД (' + S.inv.length + ')', 2]].map(([lb, v]) => `<button class="b ${RT.shopSub === v ? 'on' : ''}" data-a="shsub" data-v="${v}">${lb}</button>`).join('')}</div>`;
      if (RT.shopSub === 0) {
        const f = S.cf || 'ALL', freeSlots = Math.max(0, (S.garSlots || GARAGE_SLOT_BASE) - mine.length);
        h += `<div class="card" style="padding:8px"><div class="row"><span class="m mono">СВОБОДНО СЛОТОВ В ГАРАЖЕ: <b style="color:${freeSlots ? '#6ee0a0' : '#e05252'}">${freeSlots}</b> (${Math.min(mine.length, S.garSlots)}/${S.garSlots})</span><button class="b on" style="padding:4px 8px;font-size:9px" data-a="buyslot" ${S.garSlots >= GARAGE_SLOT_MAX || S.cash < calcSlotCost(S.garSlots) ? 'disabled' : ''}>+1 СЛОТ · ${fmt$(calcSlotCost(S.garSlots), true)}</button></div></div>
        <div class="pills" style="flex-wrap:wrap">${['ALL', 'JDM', 'MUS', 'EU', 'CLS', 'MOD', 'SUP'].map(cc => `<button class="b ${f === cc ? 'on' : ''}" data-a="cf" data-v="${cc}">${cc === 'ALL' ? 'ВСЕ' : CLN[cc]}</button>`).join('')}</div>` +
        ORD.filter(ii => f === 'ALL' || CC[ii] === f).map(ii => {
          const cc = carAt(ii), n = reqLvl(cc), ok = !!S.o[ii], hasSlot = freeSlots > 0, can = S.cash >= cc.pr && S.lvl >= n && hasSlot;
          return `<div class="card"><div class="row"><img loading="lazy" src="${carSrc(ii)}" style="width:108px;height:58px;object-fit:contain;border-radius:6px;background:#10141e;border:1px solid var(--line)"><div style="flex:1;margin-left:8px"><div class="row"><h2>${cc.n}</h2><span class="badge">${cc.cls}</span></div><div class="m mono">${cc.hp} л.с. · ${cc.w} кг · ${cc.drive.toUpperCase()} · ${cc.g} MT</div><div class="m" style="font-size:10px">${cc.desc}</div></div></div><button class="b ${ok ? 'on' : 'go'}" data-a="shopbuy" data-v="${ii}" ${ok || can ? '' : 'disabled'}>${ok ? 'В ГАРАЖЕ · ОТКРЫТЬ' : (!hasSlot ? 'НЕТ СЛОТА В ГАРАЖЕ' : (S.lvl < n ? 'ОТКРОЕТСЯ НА LV' + n : 'КУПИТЬ · ' + fmt$(cc.pr, cc.pr >= 1e8)))}</button></div>`;
        }).join('');
      } else if (RT.shopSub === 3) {
        h += window.NDContainers ? window.NDContainers.renderTabHtml() : '<div class="card"><div class="m">Модуль контейнеров не загружен.</div></div>';
      } else if (RT.shopSub === 1) {
        h += CASES.map(cs => { const free = S.cases[cs.id] || 0; return `<div class="card"><div class="row"><h2>${cs.n}</h2><span class="badge mono">${free ? 'БЕСПЛАТНО: ' + free : fmt$(cs.pr, cs.pr >= 1e6)}</span></div><div class="m">${cs.d}</div><div class="row">${free ? `<button class="b go" style="flex:1" data-a="copenf" data-v="${cs.id}">ОТКРЫТЬ (${free})</button>` : ''}<button class="b on" style="flex:1" data-a="copen" data-v="${cs.id}" ${S.cash < cs.pr ? 'disabled' : ''}>КУПИТЬ · ${fmt$(cs.pr, cs.pr >= 1e6)}</button></div></div>`; }).join('');
      } else {
        const craftBtns = [0, 1, 2].map(tr => {
          const cnt = S.inv.filter(p => p.tier === tr).length;
          return `<button class="b ${cnt >= 3 ? 'on' : ''}" data-a="craft" data-v="${tr}" ${cnt >= 3 ? '' : 'disabled'}>3× ${RAR[tr][0]} → ${RAR[tr + 1][0]} (${cnt}/3)</button>`;
        }).join('');
        h += `<div class="card" style="border-color:var(--pur)"><h2>ВЕРСТАК: ОБЪЕДИНЕНИЕ ДЕТАЛЕЙ (3 → 1)</h2>${craftBtns}</div>` +
          (S.inv.length ? S.inv.map(p => `<div class="card"><div class="row"><div><b class="r${p.tier}">${p.name}</b> <span class="badge r${p.tier}">${RAR[p.tier][0]}</span><div class="m">${UP[p.u][0]} · +${RAR[p.tier][2]} ур.</div></div><button class="b" data-a="sellp" data-v="${p.id}">ПРОДАТЬ ${fmt$(p.sell)}</button></div></div>`).join('') : '<div class="card"><div class="m">Склад пуст.</div></div>');
      }
    }

    if (RT.sheet === 'clan') {
      const srvClans = ost.serverClans || [];
      if (S.clan) {
        const cl = S.clan, upFee = (cl.lvl || 1) * 25000, chat = ost.clanChat || [];
        h += `<div class="card" style="border-color:${cl.col}"><div class="row"><div class="row"><span class="ctag" style="background:${cl.col}">[${cl.tag}]</span><h2>${cl.name}</h2></div><span class="badge mono">LVL ${cl.lvl}</span></div>
        <div class="stat-grid"><div class="stat-box"><span class="m">ПРИЗЫ</span><b style="color:#6ee0a0">+${cl.lvl * 5}%</b></div><div class="stat-box"><span class="m">ШИНЫ</span><b style="color:#5cb8ff">-${cl.lvl * 4}% износ</b></div><div class="stat-box"><span class="m">РЕПУТАЦИЯ</span><b style="color:var(--acc)"><i class="si star"></i>${cl.rep || 0}</b></div><div class="stat-box"><span class="m">КАЗНА</span><b>${fmt$(cl.bank)}</b></div></div>
        <div class="pills">${[['СОСТАВ', 0], ['ЧАТ', 1], ['ДОСТИЖЕНИЯ', 2], ['ТОП', 3]].map(([lb, v]) => `<button class="b ${RT.clanSub === v ? 'on' : ''}" data-a="clsub" data-v="${v}">${lb}</button>`).join('')}</div></div>`;
        if (RT.clanSub === 0) {
          h += `<div class="card"><div class="grid2"><button class="b go" data-a="cldon" ${S.cash < 2500 ? 'disabled' : ''}>В КАЗНУ $2,500</button><button class="b on" data-a="clup" ${cl.lvl >= 5 || cl.bank < upFee ? 'disabled' : ''}>${cl.lvl >= 5 ? 'МАКС УР.' : 'АП ' + fmt$(upFee, true)}</button></div>
          <div class="row m mono" style="color:var(--acc)"><span><span class="dot-on"></span> ${S.nick} (${cl.myRole === 'leader' ? 'Лидер' : 'Боец'})</span><span>LV${lvl()} · ${S.elo}</span></div>
          ${(cl.members || []).map(mb => `<div class="row m mono"><span><span class="${mb.on ? 'dot-on' : 'dot-off'}"></span> ${mb.n || mb.nick}</span><span>LV${mb.lv || mb.lvl || 1}</span></div>`).join('')}
          <button class="b crim" data-a="clleave">ПОКИНУТЬ КЛАН</button></div>`;
        } else if (RT.clanSub === 1) {
          h += `<div class="card"><h2>КЛАНОВЫЙ ЧАТ [${cl.tag}]</h2><div class="chat-box">${chat.length ? chat.map(c2 => `<div class="chat-msg"><b>${c2.nick}:</b> ${c2.txt}</div>`).join('') : '<div class="m">Напиши сообщение...</div>'}</div><div class="row"><input class="text-input" id="cl-msg" maxlength="120" placeholder="Сообщение..."><button class="b on" data-a="clsend">▸</button></div></div>`;
        } else if (RT.clanSub === 2) {
          h += `<div class="card"><h2>КЛАНОВЫЕ ДОСТИЖЕНИЯ</h2>${CLAN_ACH.map((a2, k) => { const curV = a2[2] === 'clvl' ? cl.lvl : (S[a2[2]] || 0), ok = curV >= a2[3] && !S.clanAch[k]; return `<div class="row"><span class="m"><b style="color:#fff">${a2[0]}</b><br>${a2[1]} (${Math.min(curV, a2[3])}/${a2[3]})</span><button class="b ${ok ? 'go' : ''}" style="padding:5px 8px;font-size:10px" data-a="clach" data-v="${k}" ${ok ? '' : 'disabled'}>${S.clanAch[k] ? '<i class="si ok"></i>' : fmt$(a2[4])}</button></div>`; }).join('')}</div>`;
        } else {
          const ranked = [...srvClans].sort((a, b) => (b.rep || 0) - (a.rep || 0));
          h += `<div class="card"><h2>РЕЙТИНГ КЛАНОВ</h2>${ranked.length ? ranked.map((rc, idx) => `<div class="row m mono" style="${rc.tag === cl.tag ? 'color:var(--acc)' : ''}"><span>#${idx + 1} [${rc.tag}] ${rc.name}</span><span>LVL ${rc.lvl} · <i class="si star"></i>${rc.rep || 0}</span></div>`).join('') : '<div class="m">Твой клан — первый в списке!</div>'}</div>`;
        }
      } else {
        const qS = (RT.clanSearch || '').toUpperCase(), filt = srvClans.filter(pc => !qS || pc.tag.includes(qS) || pc.name.toUpperCase().includes(qS));
        h += `<div class="card" style="border-color:var(--acc)"><h2>СОЗДАТЬ КЛАН ($5,000)</h2>
        <div class="row"><input class="text-input" id="cl-tag" maxlength="4" placeholder="ТЕГ (APEX)" style="width:105px"><input class="text-input" id="cl-name" maxlength="18" placeholder="Название клана" style="flex:1"></div>
        <div class="row" style="justify-content:flex-start">${CLAN_COLS.map((cc, k) => `<button class="sw ${(RT.clCol || 0) === k ? 'on' : ''}" style="background:${cc}" data-a="clcol" data-v="${k}"></button>`).join('')}</div>
        <button class="b go" data-a="clcreate" ${S.cash < 5000 ? 'disabled' : ''}>СОЗДАТЬ · $5,000</button></div>
        <div class="card"><h2>КЛАНЫ ИГРОКОВ (${srvClans.length})</h2><input class="text-input" id="cl-search" value="${RT.clanSearch || ''}" placeholder="Поиск по тегу или названию...">
        ${filt.length ? filt.map(pc => `<div class="row"><div class="row"><span class="ctag" style="background:${pc.col}">[${pc.tag}]</span><div><b>${pc.name}</b><div class="m">LVL ${pc.lvl} · Участников: ${(pc.members || []).length || 1}</div></div></div><button class="b on" style="padding:6px 10px" data-a="cljoin" data-v="${pc.tag}">ВСТУПИТЬ</button></div>`).join('') : '<div class="m">Пока нет кланов — создай первый!</div>'}</div>`;
      }
    }

    if (RT.sheet === 'online') {
      const [lgN, lgC] = LEAGUE(S.elo), mm = ost.matchmaking || {}, reqCnt = (ost.friendRequests || []).length;
      const pCol = ost.ping < 95 ? '#3fb977' : (ost.ping < 190 ? '#d99a38' : '#e05252');
      h += `<div class="pills">
        <button class="b ${RT.onlSub === 0 ? 'on' : ''}" data-a="onlsub" data-v="0">ЛИГА</button>
        <button class="b ${RT.onlSub === 3 ? 'on' : ''}" data-a="onlsub" data-v="3">ТОП</button>
        <button class="b ${RT.onlSub === 1 ? 'on' : ''}" data-a="onlsub" data-v="1">ДРУЗЬЯ${reqCnt ? ' (' + reqCnt + ')' : ''}</button>
        <button class="b ${RT.onlSub === 2 ? 'on' : ''}" data-a="onlsub" data-v="2">КОМНАТЫ</button>
      </div>`;

      if (RT.onlSub === 0) {
        h += `<div class="card" style="border-color:${lgC}">
          <div class="row"><h2>ЛИГА · <span style="color:${lgC}">${lgN}</span></h2><span class="badge mono" style="color:${pCol}">● ${ost.totalOnline} · ${ost.connected ? (ost.ping || 1) + 'ms' : 'OFF'}</span></div>
          <div class="m">Сервер: <b class="mono" style="color:${ost.connected ? '#6ee0a0' : 'var(--acc)'}">${ost.connected ? 'LIVE' : 'ПОДКЛЮЧЕНИЕ...'}</b> · ELO ${S.elo}</div>
          <div class="pills">${[['d', 402, '402 м', S.opt.d == 402], ['d', 804, '804 м', S.opt.d == 804]].map(o => `<button class="b ${o[3] ? 'on' : ''}" data-a="opt" data-f="${o[0]}" data-v="${o[1]}">${o[2]}</button>`).join('')}</div>
          ${mm.active ? `<div class="m mono" style="color:var(--acc)">${mm.status}</div><button class="b" data-a="mmcancel">ОТМЕНИТЬ ПОИСК</button>` : `<button class="b crim" data-a="mmfind" ${own ? '' : 'disabled'}>АВТОПОДБОР СОПЕРНИКА ▸</button>`}
        </div>
        <div class="card"><h2>ИГРОКИ В СЕТИ (${(ost.players || []).length})</h2>
          ${(ost.players || []).map(p => `<div class="row m mono">
            <div class="row" style="gap:7px;min-width:0"><div class="ava-badge sm">${avatarSvg(p.avatar)}</div><span style="min-width:0"><span class="dot-on"></span> ${p.clan ? `[${p.clan}] ` : ''}<b style="color:#fff">${p.nick}</b>${p.id === ost.myId ? ' (ТЫ)' : ''}<br>LV${p.lvl || 1} · ${carAt(clampCar(p.car)).n.slice(0, 14)} (${p.hp || 100} л.с.)</span></div>
            ${p.id !== ost.myId ? `<div class="row" style="gap:4px"><button class="b blu" style="padding:5px 7px;font-size:9px" data-a="fraddq" data-v="${p.nick}">+ДРУГ</button><button class="b crim" style="padding:5px 8px;font-size:9.5px" data-a="chal" data-v="${p.id}" data-n="${p.nick}">ВЫЗОВ</button></div>` : ''}
          </div>`).join('')}
        </div>`;
      } else if (RT.onlSub === 3) {
        const myMeta = calcBestCarMeta(), lb = ost.leaderboard || { byWealth: [], byHp: [] }, isHp = RT.lbMode === 'hp';
        let rows = isHp ? [...(lb.byHp || [])] : [...(lb.byWealth || [])];
        if (!rows.length) {
          rows = [{ id: ost.myId, nick: S.nick, avatar: S.avatar, lvl: lvl(), clan: S.clan?.tag || '', netWorth: myMeta.netWorth, maxHp: myMeta.maxHp, bestCar: myMeta.bestCar, bestCarHp: myMeta.bestCarHp, carsCount: myMeta.carsCount, online: true, isMe: true }];
        }
        h += `<div class="card" style="border-color:var(--acc)">
          <div class="row"><h2>ТОП ИГРОКОВ</h2><button class="b" style="padding:4px 8px;font-size:9.5px" data-a="lbref">ОБНОВИТЬ</button></div>
          <div class="pills"><button class="b ${!isHp ? 'on' : ''}" data-a="lbmode" data-v="wealth">ПО ИМУЩЕСТВУ ($)</button><button class="b ${isHp ? 'on' : ''}" data-a="lbmode" data-v="hp">ПО МОЩНОСТИ (Л.С.)</button></div>
          <div class="stat-grid"><div class="stat-box"><span class="m">ТВОЁ ИМУЩ.</span><b style="color:#6ee0a0">${fmt$(myMeta.netWorth, true)}</b></div><div class="stat-box"><span class="m">ТВОЙ РЕКОРД</span><b style="color:var(--acc)">${myMeta.maxHp} л.с.</b></div></div>
        </div>
        <div class="card" style="gap:6px">${rows.map((r, idx) => {
          const isMe = r.isMe || (ost.myId && r.id === ost.myId) || r.nick === S.nick;
          const bCar = carAt(clampCar(r.bestCar));
          const rkCls = idx === 0 ? 'r1' : (idx === 1 ? 'r2' : (idx === 2 ? 'r3' : ''));
          return `<div class="lb-row ${isMe ? 'me' : ''}">
            <div class="lb-rank ${rkCls}">#${idx + 1}</div>
            <div class="ava-badge sm">${avatarSvg(r.avatar)}</div>
            <img class="lb-car-img" src="${carSrc(clampCar(r.bestCar))}" alt="">
            <div style="flex:1;min-width:0">
              <div class="row"><b style="color:#fff;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${r.online ? '<span class="dot-on"></span> ' : ''}${r.clan ? `[${r.clan}] ` : ''}${r.nick}</b><span class="mono" style="font-size:10.5px;font-weight:700;color:${isHp ? 'var(--acc)' : '#6ee0a0'}">${isHp ? (r.maxHp || 0) + ' л.с.' : fmt$(r.netWorth || 0, true)}</span></div>
              <div class="m mono" style="font-size:9.5px">${bCar.n.slice(0, 16)} (${r.bestCarHp || r.maxHp || 100} л.с.)</div>
            </div>
          </div>`;
        }).join('')}</div>`;
      } else if (RT.onlSub === 1) {
        h += `<div class="card"><h2>ДОБАВИТЬ В ДРУЗЬЯ</h2><div class="row"><input class="text-input" id="fr-in" placeholder="Ник игрока (@username или имя)"><button class="b go" data-a="fradd">ДОБАВИТЬ</button></div></div>`;
        if (reqCnt) {
          h += `<div class="card" style="border-color:var(--acc)"><h2>ВХОДЯЩИЕ ЗАЯВКИ (${reqCnt})</h2>${ost.friendRequests.map(r => `<div class="row"><span class="m mono"><b style="color:#fff">${r.nick}</b> · LV${r.lvl || 1}</span><div class="row"><button class="b go" style="padding:5px 8px;font-size:9.5px" data-a="frok" data-v="${r.ukey}"><i class="si ok"></i></button><button class="b crim" style="padding:5px 8px;font-size:9.5px" data-a="frno" data-v="${r.ukey}"><i class="si x"></i></button></div></div>`).join('')}</div>`;
        }
        h += `<div class="card"><h2>МОИ ДРУЗЬЯ (${(ost.friends || []).length})</h2>
          ${(ost.friends || []).length ? ost.friends.map(f => `<div class="row m mono">
            <span><span class="${f.online ? 'dot-on' : 'dot-off'}"></span> <b style="color:#fff">${f.nick}</b> · LV${f.lvl || 1}<br>${f.online ? (f.roomCode ? 'В комнате ' + f.roomCode : 'В сети') : 'Не в сети'}</span>
            <div class="row" style="gap:4px">
              ${f.online ? `<button class="b crim" style="padding:5px 7px;font-size:9px" data-a="chal" data-v="${f.id}" data-n="${f.nick}">1v1</button>` : ''}
              ${f.online && ost.room ? `<button class="b on" style="padding:5px 7px;font-size:9px" data-a="rminv" data-v="${f.id}">ЗВАТЬ</button>` : ''}
              ${f.online && f.roomCode && !ost.room ? `<button class="b go" style="padding:5px 7px;font-size:9px" data-a="rmjoin" data-v="${f.roomCode}">ВОЙТИ</button>` : ''}
              <button class="b" style="padding:5px 6px;font-size:9px" data-a="frdel" data-v="${f.ukey}"><i class="si x"></i></button>
            </div>
          </div>`).join('') : '<div class="m">Список друзей пуст.</div>'}
        </div>`;
      } else {
        const rm = ost.room;
        if (rm) {
          const isHost = rm.host === ost.myId;
          h += `<div class="card" style="border-color:var(--blu)">
            <div class="row"><h2>КОМНАТА ${rm.code} · ${rm.kind === 'drift' ? '2.5D ДРИФТ' : 'ГОРОД'}</h2><span class="badge mono">${rm.members.length}/4</span></div>
            <div class="m">Режим: <b style="color:var(--acc)">${MODE_LABEL[rm.mode] || rm.mode}</b></div>
            ${rm.kind === 'city' && isHost ? `<div class="pills">${[['free', 'Своб.'], ['tag', 'Догонялки'], ['knockout', 'Вышибалы'], ['cops', 'Копы']].map(([mk, ml]) => `<button class="b ${rm.mode === mk ? 'on' : ''}" data-a="rmmode" data-v="${mk}">${ml}</button>`).join('')}</div>` : ''}
            ${rm.members.map(mb => `<div class="row m mono"><span><span class="dot-on"></span> <b style="color:#fff">${mb.nick}</b>${mb.id === rm.host ? ' <i class="si star"></i>ХОСТ' : ''}</span><span>${carAt(clampCar(mb.car)).n.slice(0, 14)}</span></div>`).join('')}
            <div class="grid2"><button class="b go" data-a="rmenter">ВЫЕХАТЬ ВМЕСТЕ ▸</button><button class="b crim" data-a="rmleave">ВЫЙТИ</button></div>
          </div>`;
        } else {
          h += `<div class="card" style="border-color:var(--acc)"><h2>СОЗДАТЬ КОМНАТУ (ДО 4 ДРУЗЕЙ)</h2>
            <div class="grid2"><button class="b on" data-a="rmnew" data-k="city" ${own ? '' : 'disabled'}>ГОРОД (ДО 4) ▸</button><button class="b blu" data-a="rmnew" data-k="drift" ${own ? '' : 'disabled'}>ДРИФТ (ДО 4) ▸</button></div>
            <div class="row"><input class="text-input" id="rm-code-in" maxlength="4" placeholder="Код комнаты (ABCD)"><button class="b go" data-a="rmjoinin">ВОЙТИ ПО КОДУ</button></div>
          </div>
          <div class="card"><h2>ОТКРЫТЫЕ КОМНАТЫ (${(ost.openRooms || []).length})</h2>
            ${(ost.openRooms || []).length ? ost.openRooms.map(r => `<div class="row m mono"><span><b style="color:#fff">${r.code}</b> · ${r.kind === 'drift' ? 'ДРИФТ' : 'ГОРОД'} (${r.members.length}/4)</span><button class="b go" style="padding:5px 9px;font-size:9.5px" data-a="rmjoin" data-v="${r.code}">ВОЙТИ</button></div>`).join('') : '<div class="m">Нет открытых комнат.</div>'}
          </div>`;
        }
      }
    }

    if (RT.sheet === 'profile') {
      const L = lvl(), a = 75 * (L - 1) ** 2, b = 75 * L * L, [lgN, lgC] = LEAGUE(S.elo), dn = today(), defCnt = Object.keys(S.bossDef).filter(k => S.bossDef[k]).length;
      const myMeta = calcBestCarMeta(), showCar = carAt(myMeta.bestCar), showSt = stats(myMeta.bestCar);
      h += `<div class="card"><div class="row">
        <div class="row" style="gap:9px"><div class="ava-badge">${avatarSvg(S.avatar)}</div><div><h2>${S.clan ? `<span class="ctag" style="background:${S.clan.col}">[${S.clan.tag}]</span> ` : ''}${S.nick}</h2><div class="m mono">LV${L} · XP ${S.xp}/${b} · <i class="si star"></i>${S.rep}</div></div></div>
        <span class="badge mono" style="color:${lgC}">${lgN} ${S.elo}</span>
      </div>
      <div class="tbar"><div style="width:${Math.max(2, 100 * (S.xp - a) / (b - a))}%;background:var(--acc)"></div></div>
      <div class="stat-grid"><div class="stat-box"><span class="m">ИМУЩЕСТВО</span><b style="color:#6ee0a0">${fmt$(myMeta.netWorth, true)}</b></div><div class="stat-box"><span class="m">МАКС. СИЛ</span><b style="color:var(--acc)">${myMeta.maxHp} л.с.</b></div></div>
      <div class="m mono">Сюжет ${S.storyEp || 0}/${STORY_EPISODES.length} · Боссы ${defCnt}/${BOSSES.length} · Авто ${S.cars}/${CARS.length}</div></div>

      <div class="card">
        <h2>АВАТАРКА ПИЛОТА (${AVATARS.length})</h2>
        <div class="ava-grid">${AVATARS.map(av => {
          const has = av.pr === 0 || !!S.ownAvatars[av.id], actv = S.avatar === av.id;
          return `<div class="ava-tile ${actv ? 'on' : ''}" data-a="setava" data-v="${av.id}">
            <div class="ava-badge sm">${avatarSvg(av.id)}</div>
            <div class="an">${av.name}</div>
            <div class="mono" style="font-size:8px;color:${actv ? 'var(--acc)' : (has ? '#6ee0a0' : '#aeb7cc')}">${actv ? 'СТОИТ' : (has ? 'ВЫБРАТЬ' : fmt$(av.pr, true))}</div>
          </div>`;
        }).join('')}</div>
      </div>

      <div class="card" style="border-color:var(--acc)">
        <div class="row"><h2>ЛУЧШАЯ МАШИНА ПРОФИЛЯ</h2><span class="badge mono">${showSt.hp} л.с.</span></div>
        <div class="showcase-box">
          <img src="${carSrc(myMeta.bestCar)}" alt="">
          <div style="flex:1;min-width:0"><b style="color:#fff;font-size:12.5px">${showCar.n}</b><div class="m mono">Класс ${showCar.cls} · ${showSt.hp} л.с. · PI ${showSt.pi}</div></div>
        </div>
        ${mine.length > 1 ? `<div class="gar-dock">${mine.map(idx => {
          const mc = carAt(idx), ms = stats(idx), actShow = idx === myMeta.bestCar;
          return `<div class="gar-car-slot ${actShow ? 'on' : ''}" data-a="setshow" data-v="${idx}"><img src="${carSrc(idx)}" alt=""><div class="gn">${mc.n}</div><div class="gp">${ms.hp} л.с.${actShow ? ' <i class="si star"></i>' : ''}</div></div>`;
        }).join('')}</div>` : ''}
      </div>

      <div class="card"><h2>ПОДАРОК ИЛИ КОД ДОСТУПА</h2><div class="row"><input class="text-input" id="code-in" placeholder="Код GFT-... или код доступа"><button class="b on" data-a="code">ВВОД</button></div>${S.adm ? '<button class="b crim" data-a="admopen">АДМИН-ПАНЕЛЬ</button>' : ''}</div>
      <div class="card"><div class="row"><div><h2>БОНУС ДНЯ</h2><div class="m">${S.lb && S.day === dn ? 'Получено: ' + fmt$(S.lb) : 'Раз в сутки (растёт с уровнем)'}</div></div><button class="b go" data-a="daily" ${S.day === dn ? 'disabled' : ''}>${S.day === dn ? 'ЗАВТРА' : 'ЗАБРАТЬ'}</button></div></div>
      <div class="card"><h2>ЗАДАНИЯ</h2>${MIS.map((x, k) => { const v = Math.min(S[x[1]] || 0, x[2]), ok = v >= x[2] && !S.qc[k]; return `<div class="row"><span class="m">${x[0]} (${v}/${x[2]})</span><button class="b ${ok ? 'go' : ''}" style="padding:5px 8px;font-size:10px" data-a="claim" data-v="${k}" ${ok ? '' : 'disabled'}>${S.qc[k] ? '<i class="si ok"></i>' : fmt$(x[3])}</button></div>`; }).join('')}</div>`;
    }

    if (RT.sheet === 'settings') {
      const hasGl = window.NDShaders?.isSupported?.();
      h += `<div class="card"><h2>ГРАФИКА И ПОГОДА</h2>
      <div class="m">Свет фар, неон и эффекты (${hasGl ? 'WebGL' : '2D'}).</div>
      <div class="pills"><button class="b ${!S.set.lowQ ? 'on' : ''}" data-a="setlowq" data-v="0">ЧЁТКИЙ HD (60 FPS)</button><button class="b ${S.set.lowQ ? 'on' : ''}" data-a="setlowq" data-v="1">УПРОЩЁННАЯ</button></div>
      <div class="row"><span>Зимний снег во всём городе и дрифте</span><button class="b ${S.winterMode ? 'blu' : ''}" data-a="togwinter">${S.winterMode ? 'СНЕГ ВКЛ' : 'ПО РАЙОНАМ'}</button></div></div>
      <div class="card"><h2>УПРАВЛЕНИЕ В ГОРОДЕ</h2>
      <div class="pills"><button class="b ${S.set.ctl === 'btn' ? 'on' : ''}" data-a="setctl" data-v="btn">КНОПКИ ◀ ▶ + ПЕДАЛИ</button><button class="b ${S.set.ctl === 'joy' ? 'on' : ''}" data-a="setctl" data-v="joy">ДЖОЙСТИК</button></div>
      <div class="row"><span>Прозрачность кнопок</span><b class="mono">${S.set.al.toFixed(1)}</b></div><input type="range" id="sa" min=".35" max=".95" step=".05" value="${S.set.al}" style="width:100%;accent-color:#d99a38">
      <button class="b ${S.set.flip ? 'on' : ''}" data-a="flip">ЛЕВША (поменять стороны)</button></div>
      <div class="card"><h2>ЗВУК И ВИБРАЦИЯ</h2>
      <div class="row"><span>Звук моторов и шин</span><button class="b ${S.set.snd ? 'on' : ''}" data-a="set" data-f="snd" data-v="${S.set.snd ? 0 : 1}">${S.set.snd ? 'ВКЛ' : 'ВЫКЛ'}</button></div>
      <div class="row"><span>Громкость</span><b class="mono">${S.set.vol.toFixed(1)}</b></div><input type="range" id="sv" min="0" max="1" step=".1" value="${S.set.vol}" style="width:100%;accent-color:#d99a38">
      <div class="row"><span>Вибрация</span><button class="b ${S.set.vib ? 'on' : ''}" data-a="set" data-f="vib" data-v="${S.set.vib ? 0 : 1}">${S.set.vib ? 'ВКЛ' : 'ВЫКЛ'}</button></div></div>
      <div class="card"><h2>СЕРВЕР ОНЛАЙН (WS)</h2>
      <div class="row"><input class="text-input" id="ws-url" value="${window.NDOnline?.getServerUrl?.() || ''}" placeholder="wss://..."><button class="b on" data-a="savews">ПОДКЛ.</button></div></div>
      <div class="card"><button class="b crim" data-a="reset">СБРОС ПРОГРЕССА</button></div>`;
    }

    body.innerHTML = h;
  }
// === КОНЕЦ ЧАСТИ 2 (вставляй Часть 3 прямо со следующей строки) ===
 const act = {
    btab: e => { RT.bossTab = +e.dataset.v; },
    bfilt: e => { RT.bossFilter = e.dataset.v; },
    openboss: e => openBossModal(e.dataset.v),
    openep: e => openStoryEpisode(+e.dataset.v),
    openws: e => { RT.wsTab = +e.dataset.v || 0; openSheet('workshop'); },
    wstab: e => { RT.wsTab = +e.dataset.v; RT.garTab = RT.wsTab === 4 ? 4 : 0; },
    pcat: e => { RT.partCat = +e.dataset.v; },
    ordsub: e => { RT.ordSub = +e.dataset.v; },
    upgnode: e => {
      const k = +e.dataset.v, q = st(S.cur), c = carAt(S.cur);
      const lv = q.u[k] || 0, mx = UP_MAX_LV[k] || 10;
      if (lv >= mx) return;
      const fee = calcUpgradeCost(k, lv, c.pr);
      if (S.cash < fee) { say('НУЖНО ' + fmt$(fee, true), 1.1); return; }
      S.cash -= fee; q.u[k] = lv + 1; S.u++;
      window.NDAudio?.beep?.(860, 0.08); buzz();
      window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode);
      say(`${(UP[k]?.[0] || 'УЗЕЛ').toUpperCase()} УР. ${q.u[k]} · ${stats(S.cur).hp} Л.С.!`, 1.2);
    },
    buyswap: e => {
      const sid = +e.dataset.v, sw = ENGINE_SWAPS[sid], q = st(S.cur), c = carAt(S.cur);
      if (!sw || !canUseSwap(c, sw)) { say('ДЛЯ ЭТОГО КУЗОВА НЕДОСТУПНО', 1.2); return; }
      if (!q.ownSwaps[sid]) {
        if (S.cash < sw.pr) { say('НУЖНО ' + fmt$(sw.pr, true), 1.2); return; }
        S.cash -= sw.pr; q.ownSwaps[sid] = 1;
      }
      q.swap = sid; S.u++;
      window.NDAudio?.beep?.(940, 0.14); buzz('medium');
      window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode);
      say(`СВАП: ${sw.name} (${stats(S.cur).hp} Л.С.)!`, 1.5);
    },
    buypart: e => {
      const u = +e.dataset.u, tr = +e.dataset.t, pr = partBuyPrice(u, tr);
      if (S.cash < pr) { say('НУЖНО ' + fmt$(pr), 1.1); return; }
      S.cash -= pr; const pt = makePartItem(u, tr); S.inv.push(pt);
      window.NDAudio?.beep?.(760, 0.09); buzz(); say('КУПЛЕНО: ' + pt.name, 1.3);
    },
    buyslot: () => {
      if (S.garSlots >= GARAGE_SLOT_MAX) return;
      const cost = calcSlotCost(S.garSlots);
      if (S.cash < cost) { say('НУЖНО ' + fmt$(cost, true), 1.2); return; }
      S.cash -= cost; S.garSlots++;
      window.NDAudio?.beep?.(880, 0.12); buzz('medium');
      say(`НОВЫЙ СЛОТ ГАРАЖА! ВСЕГО: ${S.garSlots}`, 1.5);
    },
    settheme: e => {
      const tid = e.dataset.v, th = GARAGE_THEMES.find(t => t.id === tid); if (!th) return;
      if (!S.ownThemes[tid]) {
        if (S.cash < th.pr) { say('НУЖНО ' + fmt$(th.pr, true), 1.2); return; }
        S.cash -= th.pr; S.ownThemes[tid] = 1;
      }
      S.garageTheme = tid;
      window.NDR?.dropBgCache?.();
      window.NDAudio?.beep?.(840, 0.1); say('АТМОСФЕРА: ' + th.name.toUpperCase(), 1.4);
    },
    setava: e => {
      const id = e.dataset.v, av = AVATARS.find(a => a.id === id); if (!av) return;
      if (av.pr > 0 && !S.ownAvatars[id]) {
        if (S.cash < av.pr) { say('НУЖНО ' + fmt$(av.pr, true), 1.2); return; }
        S.cash -= av.pr; S.ownAvatars[id] = 1;
      }
      S.avatar = id;
      window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode);
      window.NDAudio?.beep?.(820, 0.08); say('АВАТАРКА ОБНОВЛЕНА!', 1.2);
    },
    refuel: () => {
      const fee = refuelCost(S.cur);
      if (fee <= 0 || S.cash < fee) { say('НУЖНО ' + fmt$(fee), 1.1); return; }
      S.cash -= fee; st(S.cur).fuel = 100;
      window.NDAudio?.beep?.(760, 0.09); say('ПОЛНЫЙ БАК 100%!', 1.2);
    },
    fixturbo: () => {
      const fee = turboRepairCost(S.cur);
      if (fee <= 0 || S.cash < fee) { say('НУЖНО ' + fmt$(fee), 1.1); return; }
      S.cash -= fee; st(S.cur).turboHp = 100;
      window.NDAudio?.beep?.(860, 0.1); say('ТУРБИНА ОБСЛУЖЕНА 100%!', 1.2);
    },
    fixtire: () => { const i = S.cur, q = st(i), fee = tireCost(i); if (S.o[i] && q.tire < 99 && S.cash >= fee) { S.cash -= fee; q.tire = 100; window.NDAudio?.beep?.(780, 0.1); say('НОВАЯ РЕЗИНА 100%!', 1.1); } },
    startbc: e => {
      const bc = BLACK_CARGO.find(x => x.id === e.dataset.v); if (!bc) return;
      const ev = getActiveEvent(), pay = Math.round(bc.pay * (ev.id === 'ev_cargo' ? ev.cashMul : 1));
      window.NDR?.startCityJob?.({ kind: 'black_cargo', title: bc.title, pay, dk: bc.dk, time: bc.time, stars: bc.stars });
    },
    startil: e => {
      const il = ILLEGAL_RACES.find(x => x.id === e.dataset.v); if (!il) return;
      if (S.cash < il.buyIn) { say('НУЖЕН ВЗНОС ' + fmt$(il.buyIn, true), 1.2); return; }
      if ((st(S.cur).fuel ?? 100) < 5) { say('ПУСТОЙ БАК! ЗАПРАВЬСЯ В ГАРАЖЕ', 1.6); openSheet('garage'); return; }
      S.cash -= il.buyIn; save();
      const s = stats(S.cur), ci = pickFairCar(s.pi * il.hpMul), ev = getActiveEvent();
      const prize = Math.round(il.prize * (ev.id === 'ev_street' ? ev.cashMul : 1) * clanCashMult());
      startRace(null, {
        illegal: il, name: il.title, car: ci,
        hp: Math.max(85, Math.round((s.pi * il.hpMul * carAt(ci).w) / 1000)),
        prize, dist: il.dist, wet: DIST[il.dk]?.wet || 0, dk: il.dk
      });
    },
    raidescape: () => {
      const il = RT.res?.policeRaid; if (!il) return;
      const bon = Math.round((RT.res.pr || il.prize) * 0.35);
      RT.R = null; RT.res = null;
      window.NDR?.startCityJob?.({ kind: 'chase', title: 'Побег после нелегалки', pay: bon, dk: il.dk || 0, cityTime: 34 });
    },
    raidbribe: () => {
      const fee = Math.round((RT.res?.pr || 10000) * 0.15);
      S.cash = Math.max(0, S.cash - fee);
      if (RT.res) RT.res.policeRaid = null;
      say(`ОТКУПИЛСЯ ОТ ОБЛАВЫ (-${fmt$(fee)})`, 1.6);
    },
    dorematch: () => {
      const rm = S.rematch; if (!rm || !S.o[S.cur]) return;
      if (rm.bossId) {
        const b = BOSSES.find(x => x.id === rm.bossId);
        if (b) { startRace({ ...b, prize: rm.prize }, { isRematch: true }); return; }
      }
      startRace(null, { name: 'РЕВАНШ: ' + rm.name, car: rm.car, hp: rm.hp, dk: rm.dk, dist: rm.dist, wet: rm.wet, prize: rm.prize, oppCol: rm.oppCol, isRematch: true });
    },
    gogar: () => openSheet('garage'),
    ssub: e => { RT.styleSub = +e.dataset.v; },
    shsub: e => { RT.shopSub = +e.dataset.v; },
    clsub: e => { RT.clanSub = +e.dataset.v; },
    onlsub: e => { RT.onlSub = +e.dataset.v; if (RT.onlSub === 2) window.NDOnline?.requestRoomList?.(); if (RT.onlSub === 3) window.NDOnline?.requestLeaderboard?.(); },
    lbmode: e => { RT.lbMode = e.dataset.v; },
    lbref: () => { window.NDOnline?.requestLeaderboard?.(); say('ТОП ОБНОВЛЁН', 1.0); },
    setshow: e => { const idx = +e.dataset.v; if (!S.o[idx]) return; S.showcaseCar = idx; window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode); window.NDAudio?.beep?.(840, 0.08); say('ВЫСТАВЛЕНО В ПРОФИЛЬ: ' + carAt(idx).n, 1.4); },
    togwinter: () => { S.winterMode = S.winterMode ? 0 : 1; say(S.winterMode ? 'ЗИМНИЙ СНЕГ ВКЛЮЧЁН ВЕЗДЕ!' : 'СНЕГ ТОЛЬКО В ЗИМНИХ РАЙОНАХ', 1.5); },
    gocity: () => window.NDR?.enterCity?.(RT.cityLoc || 0),
    godrift: () => window.NDDrift?.enter?.({ snow: !!S.winterMode }),
    goshop: () => { RT.shopSub = 0; openSheet('shop'); },
    pickown: e => { const idx = +e.dataset.v; if (S.o[idx]) { selectActiveCar(idx); RT.stkSel = -1; } },
    usep: e => {
      const id = +e.dataset.v, idx = S.inv.findIndex(p => p.id === id); if (idx < 0) return;
      const p = S.inv[idx], u = st(S.cur).u, mx = UP_MAX_LV[p.u] || 10;
      if ((u[p.u] || 0) >= mx) { say('МАКСИМУМ УЗЛА', 1.0); return; }
      u[p.u] = Math.min(mx, (u[p.u] || 0) + (RAR[p.tier]?.[2] || 1)); S.inv.splice(idx, 1); S.u++;
      window.NDAudio?.beep?.(880, 0.12); buzz('medium'); window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode);
      say(`УСТАНОВЛЕНО: ${p.name} (${stats(S.cur).hp} Л.С.)`, 1.2);
    },
    sellp: e => { const id = +e.dataset.v, idx = S.inv.findIndex(p => p.id === id); if (idx < 0) return; S.cash += S.inv[idx].sell; S.inv.splice(idx, 1); },
    craft: e => {
      const tr = +e.dataset.v; if (tr >= 3) return;
      const idxs = []; S.inv.forEach((p, k) => { if (p.tier === tr && idxs.length < 3) idxs.push(k); });
      if (idxs.length < 3) return;
      idxs.reverse().forEach(k => S.inv.splice(k, 1));
      const np = rollPart(tr + 1); S.inv.push(np);
      window.NDAudio?.beep?.(940, 0.15); buzz('medium'); say('СКРАФЧЕНО: ' + np.name, 1.5);
    },
    copen: e => openCase(+e.dataset.v, false),
    copenf: e => openCase(+e.dataset.v, true),
    kppreset: () => { const c = carAt(S.cur), q = st(S.cur); q.gr = (GEAR_SETS[c.g] || GEAR_SETS[5] || [0, 3.58, 2.18, 1.48, 1.08, 0.84]).slice(1); q.fd = c.g <= 4 ? 4.1 : (c.g >= 7 ? 3.45 : 3.85); say('КПП СБРОШЕНА', 0.8); },
    psave: e => { const sl = +e.dataset.v, q = st(S.cur); q.presets[sl] = { fd: q.fd, gr: [...q.gr], rideH: q.rideH, suspStiff: q.suspStiff }; say('СЕТ #' + (sl + 1) + ' СОХРАНЁН', 1); },
    pload: e => { const sl = +e.dataset.v, q = st(S.cur), pv = q.presets[sl]; if (!pv) return; q.fd = pv.fd; q.gr = [...pv.gr]; q.rideH = pv.rideH; q.suspStiff = pv.suspStiff; say('СЕТ #' + (sl + 1) + ' ЗАГРУЖЕН', 1); },
    rimsel: e => { if (!S.o[S.cur]) return; const q = st(S.cur), v = +e.dataset.v, key = 'rim_' + v; if (v > 0 && !q.ownExt[key]) { if (S.cash < RIM_PRICE) { say('НУЖНО ' + fmt$(RIM_PRICE), 1); return; } S.cash -= RIM_PRICE; q.ownExt[key] = 1; } q.ext.rim = v; window.NDR?.clearSpr?.(); },
    sty: e => { if (!S.o[S.cur]) return; const q = st(S.cur), v = +e.dataset.v; if (!q.ownCol[v]) { if (S.cash < COL_PRICE) { say('НУЖНО ' + fmt$(COL_PRICE), 1); return; } S.cash -= COL_PRICE; q.ownCol[v] = 1; } q.c = v; window.NDR?.clearSpr?.(); },
    ext: e => { if (!S.o[S.cur]) return; const q = st(S.cur), f = e.dataset.f, v = +e.dataset.v, key = f + '_' + v, def = EXT_OPTS.find(x => x[0] === f), pr = def ? def[3][v] : 0; if (v > 0 && !q.ownExt[key]) { if (S.cash < pr) { say('НУЖНО ' + fmt$(pr), 1); return; } S.cash -= pr; q.ownExt[key] = 1; } q.ext[f] = v; window.NDR?.clearSpr?.(); },
    vnsel: e => {
      if (!S.o[S.cur]) return;
      const q = st(S.cur), id = e.dataset.v, api = window.NDStickers;
      const v = api?.VINYL_BY_ID?.[id]; if (!v) return;
      if (id !== 'none' && !q.ownVinyls[id]) {
        if (S.cash < v.pr) { say('НУЖНО ' + fmt$(v.pr), 1.1); return; }
        S.cash -= v.pr; q.ownVinyls[id] = 1;
      }
      const sig = id === 'vn_sig' ? api.getCarSignatureMeta?.(S.cur) : null;
      q.vinyl = { id, c1: sig ? sig.def1 : v.c1, c2: sig ? sig.def2 : v.c2, op: 0.92 };
      window.NDR?.clearSpr?.();
      say(id === 'none' ? 'ВИНИЛ СНЯТ' : 'ВИНИЛ: ' + v.name.toUpperCase(), 1.1);
    },
    vncol: e => {
      if (!S.o[S.cur]) return;
      const q = st(S.cur);
      if (!q.vinyl || q.vinyl.id === 'none') return;
      q.vinyl[e.dataset.f] = e.dataset.v;
      window.NDR?.clearSpr?.();
    },
    plst: e => { if (!S.o[S.cur]) return; const pl = st(S.cur).plate, v = +e.dataset.v, pr = PLATE_STYLES[v]?.[1] || 0; if (!pl.own[v]) { if (S.cash < pr) { say('НУЖНО ' + fmt$(pr), 1); return; } S.cash -= pr; pl.own[v] = 1; } pl.style = v; },
    plrand: () => { if (!S.o[S.cur] || S.cash < 600) { say('НУЖНО $600', 1); return; } S.cash -= 600; const pl = st(S.cur).plate, np = genPlate(Math.random() * 9999); pl.txt = np.txt; pl.reg = np.reg; if (!pl.style) pl.style = 1; },
    plbuy: () => { if (!S.o[S.cur]) return; const txt = ($('#pl-txt')?.value || '').toUpperCase().replace(/[^A-ZА-Я0-9]/g, '').slice(0, 6), reg = ($('#pl-reg')?.value || '77').replace(/\D/g, '').slice(0, 3) || '77'; if (txt.length < 3) return; const fee = isVipPlate(txt) ? 45000 : 4500; if (S.cash < fee) { say('НУЖНО ' + fmt$(fee), 1.2); return; } S.cash -= fee; const pl = st(S.cur).plate; pl.txt = txt; pl.reg = reg; if (!pl.style) pl.style = 1; say('НОМЕР ОФОРМЛЕН!', 1.2); },
    stkcat: e => { RT.stkCat = e.dataset.v; },
    stksel: e => { RT.stkSel = +e.dataset.v; },
    stkadd: e => {
      if (!S.o[S.cur]) return;
      const id = e.dataset.v, it = window.NDStickers?.BY_ID?.[id]; if (!it) return;
      const q = st(S.cur); if (q.stickers.length >= 10) { say('МАКС 10 СЛОЁВ', 1); return; }
      if (!S.ownStickers[id]) { if (S.cash < it.pr) { say('НУЖНО ' + fmt$(it.pr), 1); return; } S.cash -= it.pr; S.ownStickers[id] = 1; }
      q.stickers.push({ id, x: 0.5, y: 0.56, sc: 1.0, rot: 0, fx: 0, fy: 0, col: it.col, op: 0.95 }); RT.stkSel = q.stickers.length - 1; window.NDR?.clearSpr?.();
    },
    stkcol: e => { const ly = st(S.cur).stickers[RT.stkSel]; if (!ly) return; ly.col = e.dataset.v; window.NDR?.clearSpr?.(); },
    stkfx: () => { const ly = st(S.cur).stickers[RT.stkSel]; if (!ly) return; ly.fx = ly.fx ? 0 : 1; window.NDR?.clearSpr?.(); },
    stkfy: () => { const ly = st(S.cur).stickers[RT.stkSel]; if (!ly) return; ly.fy = ly.fy ? 0 : 1; window.NDR?.clearSpr?.(); },
    stkdup: () => { const q = st(S.cur), ly = q.stickers[RT.stkSel]; if (!ly || q.stickers.length >= 10) return; q.stickers.push({ ...ly, x: Math.min(0.9, ly.x + 0.06) }); RT.stkSel = q.stickers.length - 1; window.NDR?.clearSpr?.(); },
    stkdel: () => { const q = st(S.cur); if (RT.stkSel < 0) return; q.stickers.splice(RT.stkSel, 1); RT.stkSel = Math.min(RT.stkSel, q.stickers.length - 1); window.NDR?.clearSpr?.(); },
    stkclear: () => { st(S.cur).stickers = []; RT.stkSel = -1; window.NDR?.clearSpr?.(); },
    clcol: e => { RT.clCol = +e.dataset.v; },
    clcreate: () => { if (S.cash < 5000) return; const tag = ($('#cl-tag')?.value || '').toUpperCase().replace(/[^A-ZА-Я0-9]/g, '').slice(0, 4), name = ($('#cl-name')?.value || '').trim().slice(0, 18); if (tag.length < 2 || name.length < 3) return; S.cash -= 5000; const col = CLAN_COLS[RT.clCol || 0] || '#9e2634'; S.clan = { tag, name, col, lvl: 1, bank: 0, rep: 0, myRole: 'leader', members: [], requests: [] }; window.NDOnline?.clanAction?.('create', { tag, name, col, open: true }); say(`КЛАН [${tag}] СОЗДАН!`, 1.4); },
    cljoin: e => { const tag = e.dataset.v, all = getOnlineState().serverClans || [], pc = all.find(x => x.tag === tag); if (!pc) return; window.NDOnline?.clanAction?.('join', { tag }); S.clan = { ...pc, myRole: 'member', members: [...(pc.members || [])], requests: [] }; say(`ТЫ В КЛАНЕ [${tag}]!`, 1.3); },
    cldon: () => { if (!S.clan || S.cash < 2500) return; S.cash -= 2500; S.clan.bank += 2500; S.rep += 8; window.NDOnline?.clanAction?.('donate', { amt: 2500 }); },
    clup: () => { if (!S.clan || S.clan.lvl >= 5) return; const fee = S.clan.lvl * 25000; if (S.clan.bank < fee) return; S.clan.bank -= fee; S.clan.lvl++; },
    clsend: () => { const inp = $('#cl-msg'), txt = (inp?.value || '').trim(); if (!txt) return; window.NDOnline?.sendClanChat?.(txt); inp.value = ''; },
    clach: e => { const k = +e.dataset.v, a2 = CLAN_ACH[k]; if (!a2 || S.clanAch[k]) return; S.clanAch[k] = 1; S.cash += a2[4]; },
    clleave: () => { if (confirm('Покинуть клан?')) { S.clan = null; window.NDOnline?.clanAction?.('leave'); } },
    mmfind: () => { window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode); window.NDOnline?.joinMatchmaking?.({ dist: S.opt.d, wet: S.opt.wet }); },
    mmcancel: () => window.NDOnline?.leaveMatchmaking?.(),
    chal: e => openChallengeModal(e.dataset.v, e.dataset.n || 'Игрок', RT.cityLoc || 0),
    fradd: () => { const q = ($('#fr-in')?.value || '').trim(); if (q) window.NDOnline?.addFriend?.(q); },
    fraddq: e => window.NDOnline?.addFriend?.(e.dataset.v),
    frok: e => window.NDOnline?.respondFriend?.(e.dataset.v, true),
    frno: e => window.NDOnline?.respondFriend?.(e.dataset.v, false),
    frdel: e => window.NDOnline?.removeFriend?.(e.dataset.v),
    rmnew: e => window.NDOnline?.createRoom?.(e.dataset.k, e.dataset.k === 'drift' ? 'tandem' : 'free', RT.cityLoc || 0),
    rmjoin: e => window.NDOnline?.joinRoom?.(e.dataset.v),
    rmjoinin: () => { const code = ($('#rm-code-in')?.value || '').trim(); if (code) window.NDOnline?.joinRoom?.(code); },
    rmmode: e => window.NDOnline?.setRoomMode?.(e.dataset.v),
    rminv: e => window.NDOnline?.inviteToRoom?.(e.dataset.v),
    rmleave: () => window.NDOnline?.leaveRoom?.(),
    rmenter: () => {
      const rm = getOnlineState().room; if (!rm) return;
      if (rm.kind === 'drift') window.NDDrift?.enter?.({ snow: !!S.winterMode });
      else window.NDR?.enterCity?.(rm.dk || 0);
    },
    acceptord: e => {
      const o = ORDER_POOL.find(x => x.id === e.dataset.v); if (!o) return;
      if (o.kind === 'drift') window.NDDrift?.enter?.({ targetScore: o.targetScore || 12000, timeLimit: o.timeLimit || 80, pay: o.pay, snow: o.snow ?? !!S.winterMode });
      else window.NDR?.startCityJob?.(o);
    },
    race: () => startRace(null, null),
    again: () => { const R = RT.R; if (!R) return; if (R.online) { openSheet('online'); return; } startRace(R.boss, R.rv); },
    storypost: () => { const epIdx = RT.res?.storyEp; RT.storyDlg = { epIdx, phase: 'post', si: 0, won: !!RT.res?.win, paid: RT.res?.pr }; openSheet('map'); renderStoryDialog(); },
    cf: e => { S.cf = e.dataset.v; },
    set: e => { S.set[e.dataset.f] = +e.dataset.v; window.NDAudio?.setConfig?.(S.set.snd, S.set.vol); },
    setctl: e => { S.set.ctl = e.dataset.v; },
    setlowq: e => { S.set.lowQ = +e.dataset.v; applyGraphicsMode(); say(S.set.lowQ ? 'УПРОЩЁННАЯ ГРАФИКА' : 'ЧЁТКИЙ HD ВКЛ', 1.3); },
    shopbuy: e => {
      const ii = +e.dataset.v, cc = carAt(ii);
      if (S.o[ii]) { selectActiveCar(ii); openSheet('garage'); return; }
      if (ownedCars().length >= (S.garSlots || GARAGE_SLOT_BASE)) { say('НЕТ СВОБОДНОГО СЛОТА В ГАРАЖЕ!', 1.6); return; }
      if (S.cash >= cc.pr && lvl() >= reqLvl(cc)) { S.cash -= cc.pr; S.o[ii] = 1; S.b++; selectActiveCar(ii); openSheet('garage'); }
    },
    flip: () => { S.set.flip = S.set.flip ? 0 : 1; document.body.classList.toggle('flip', !!S.set.flip); },
    opt: e => { S.opt[e.dataset.f] = +e.dataset.v; },
    dyno: () => { RT.dy.run = true; RT.dy.p = 0; RT.dy.flame = 0; window.NDAudio?.init?.(); },
    sell: () => {
      const i = S.cur, mine = ownedCars();
      if (mine.length > 1 && S.o[i] && carAt(i).pr > 0) {
        S.cash += Math.round(carAt(i).pr * 0.50); delete S.o[i]; delete S.st[i];
        selectActiveCar(ownedCars()[0]);
      }
    },
    daily: () => { const dn = today(); if (S.day !== dn) { S.day = dn; const base = [4500, 8000, 14000, 24000, 45000][Math.floor(Math.random() * 5)]; S.lb = base * Math.max(1, Math.floor(lvl() / 2)); S.cash += S.lb; } },
    claim: e => { const k = +e.dataset.v, x = MIS[k]; if (x && (S[x[1]] || 0) >= x[2] && !S.qc[k]) { S.qc[k] = 1; S.cash += x[3]; } },
    exit: () => { if (RT.R?.live) window.NDOnline?.leaveRace?.(); RT.R = null; RT.res = null; openSheet('map'); },
    savews: () => { window.NDOnline?.setServerUrl?.($('#ws-url')?.value || ''); say('СЕРВЕР СОХРАНЁН', 1.3); },
    code: () => {
      const raw = ($('#code-in')?.value || '').trim(), up = raw.toUpperCase();
      if (up === ADMIN_CODE) { S.adm = 1; save(); openAdminPanel(); return; }
      if (raw.startsWith('GFT-')) { const g = window.NDOnline?.decodeGift?.(raw); if (g) applyGiftPayload(g, false); else say('НЕВЕРНЫЙ КОД', 1.3); return; }
      say('НЕВЕРНЫЙ КОД', 1.2);
    },
    admopen: () => openAdminPanel(),
    reset: () => { if (confirm('Сбросить прогресс и начать с нуля?')) { localStorage.removeItem(KEY); location.reload(); } }
  };

  const onPanelClick = e => {
    const cntBtn = e.target.closest('[data-cnt]');
    if (cntBtn) { window.NDAudio?.init?.(); window.NDContainers?.handleClick?.(cntBtn); return; }
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    window.NDAudio?.init?.(); act[b.dataset.a]?.(b); save(); ui();
  };
  $('#sheetBody')?.addEventListener('click', onPanelClick);
  $('#racePanel')?.addEventListener('click', onPanelClick);

  $('#cityRoomBar')?.addEventListener('click', e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    if (b.dataset.rm === 'mode') window.NDOnline?.setRoomMode?.(b.dataset.v);
    else if (b.dataset.rm === 'start') window.NDOnline?.startRoomRound?.();
  });

  $('#alertPop')?.addEventListener('click', e => {
    const b = e.target.closest('[data-al]'); if (!b || b.disabled) return;
    window.NDAudio?.init?.();
    const k = b.dataset.al;
    if (k === 'ch_ok') window.NDOnline?.respondChallenge?.(b.dataset.cid, true);
    else if (k === 'ch_no') window.NDOnline?.respondChallenge?.(b.dataset.cid, false);
    else if (k === 'rm_ok') { if (window.NDOnline?.state) window.NDOnline.state.incomingRoomInv = null; window.NDOnline?.joinRoom?.(b.dataset.code); }
    else if (k === 'rm_no') { if (window.NDOnline?.state) window.NDOnline.state.incomingRoomInv = null; }
    renderGlobalAlert();
  });

  $('#sheetBody')?.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'fd') { st(S.cur).fd = +t.value; save(); if (t.previousElementSibling?.lastChild) t.previousElementSibling.lastChild.textContent = (+t.value).toFixed(2); }
    if (t.dataset.gi != null) { st(S.cur).gr[+t.dataset.gi] = +t.value; if (t.nextElementSibling) t.nextElementSibling.textContent = (+t.value).toFixed(2); save(); }
    if (t.id === 'rideh') { const v = +t.value; st(S.cur).rideH = v; const el = $('#rideh-v'); if (el) el.textContent = (v > 0 ? '-' : (v < 0 ? '+' : '')) + Math.abs(v) * 5 + ' мм'; save(); }
    if (t.id === 'stiff') { const v = +t.value; st(S.cur).suspStiff = v; const el = $('#stiff-v'); if (el) el.textContent = v + '/10'; save(); }
    if (t.dataset.sk) { const ly = st(S.cur).stickers[RT.stkSel]; if (ly) { ly[t.dataset.sk] = +t.value; window.NDR?.clearSpr?.(); save(); } }
    if (t.id === 'sv') { S.set.vol = +t.value; window.NDAudio?.setConfig?.(S.set.snd, S.set.vol); if (t.previousElementSibling?.lastChild) t.previousElementSibling.lastChild.textContent = S.set.vol.toFixed(1); save(); }
    if (t.id === 'sa') { S.set.al = +t.value; document.documentElement.style.setProperty('--al', S.set.al); if (t.previousElementSibling?.lastChild) t.previousElementSibling.lastChild.textContent = S.set.al.toFixed(1); save(); }
    if (t.id === 'cl-search') { RT.clanSearch = t.value; ui(); }
  });

  $('#poiCard')?.addEventListener('click', e => {
    const b = e.target.closest('[data-poi]'); if (!b || b.disabled) return;
    const k = b.dataset.poi; window.NDAudio?.init?.(); $('#poiCard')?.classList.add('hidden'); document.body.classList.remove('poi-open');
    if (k === 'close') { window.NDMap?.clearSelection?.(); return; }
    if (k === 'garage') openSheet('garage');
    else if (k === 'workshop') { RT.wsTab = 0; openSheet('workshop'); }
    else if (k === 'shop') { RT.shopSub = 0; openSheet('shop'); }
    else if (k === 'port') { RT.shopSub = 3; openSheet('shop'); }
    else if (k === 'online') openSheet('online');
    else if (k === 'story') openStoryEpisode(+b.dataset.ep);
    else if (k === 'boss') openBossModal(b.dataset.bid);
    else if (k === 'chal') openChallengeModal(b.dataset.pid, b.dataset.pnick || 'Игрок', +b.dataset.dk || 0);
    else if (k === 'addfr') window.NDOnline?.addFriend?.(b.dataset.pnick || '');
    else if (k === 'order') {
      const o = ORDER_POOL.find(x => x.id === b.dataset.oid);
      if (o?.kind === 'drift') window.NDDrift?.enter?.({ targetScore: o.targetScore || 12000, timeLimit: o.timeLimit || 80, pay: o.pay, snow: o.snow ?? !!S.winterMode });
      else if (o) window.NDR?.startCityJob?.(o);
    }
    else if (k === 'city') window.NDR?.enterCity?.(+b.dataset.dk);
    else if (k === 'race') { const dk = +b.dataset.dk, d = DIST[dk] || DIST[0] || { n: 'Центр', dist: 402, wet: 0 }, s = stats(S.cur), f = 0.9 + Math.random() * 0.11, ci = pickFairCar(s.pi * f); startRace(null, { name: 'Заезд · ' + d.n, car: ci, hp: Math.max(68, Math.round((s.pi * f * carAt(ci).w) / 1000)), prize: streetBasePrize(dk), dist: d.dist, wet: d.wet, dk }); }
  });

  $('#dlg')?.addEventListener('click', e => {
    const el = $('#dlg'); if (!el) return;
    const cntBtn = e.target.closest('[data-cnt]');
    if (cntBtn) { window.NDAudio?.init?.(); window.NDContainers?.handleClick?.(cntBtn); return; }

    const rmBtn = e.target.closest('[data-rm]');
    if (rmBtn) {
      const k = rmBtn.dataset.rm;
      if (k === 'start') { window.NDOnline?.startRoomRound?.(); el.classList.add('hidden'); }
      else if (k === 'inv') window.NDOnline?.inviteToRoom?.(rmBtn.dataset.v);
      else if (k === 'leave') { window.NDOnline?.leaveRoom?.(); el.classList.add('hidden'); updateCityRoomBar(); }
      else if (k === 'create') { window.NDOnline?.createRoom?.(rmBtn.dataset.k, rmBtn.dataset.k === 'drift' ? 'tandem' : 'free', RT.cityLoc || 0); el.classList.add('hidden'); }
      else if (k === 'joinq') { const code = ($('#rm-code-q')?.value || '').trim(); if (code) { window.NDOnline?.joinRoom?.(code); el.classList.add('hidden'); } }
      return;
    }

    const cmBtn = e.target.closest('[data-cm]');
    if (cmBtn && RT.chalModal) {
      const k = cmBtn.dataset.cm;
      if (k === 'd') { RT.chalModal.dist = +cmBtn.dataset.v; renderChallengeModal(); }
      else if (k === 'wt') { RT.chalModal.wagerType = cmBtn.dataset.v; renderChallengeModal(); }
      else if (k === 'amt') { RT.chalModal.wagerAmt = +cmBtn.dataset.v; renderChallengeModal(); }
      else if (k === 'send') {
        const amtEl = $('#cm-amt');
        if (amtEl && RT.chalModal.wagerType === 'cash') RT.chalModal.wagerAmt = Math.max(0, Math.round(Number(amtEl.value) || 0));
        if (RT.chalModal.wagerType === 'cash' && S.cash < RT.chalModal.wagerAmt) { say('НЕ ХВАТАЕТ ДЕНЕГ НА СТАВКУ', 1.4); return; }
        window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode);
        window.NDOnline?.challengePlayer?.(RT.chalModal.targetId, {
          dk: RT.chalModal.dk, dist: RT.chalModal.dist, wet: S.opt.wet,
          wagerType: RT.chalModal.wagerType, wagerAmt: RT.chalModal.wagerAmt
        });
        RT.chalModal = null; el.classList.add('hidden');
      }
      return;
    }

    if (e.target.closest('[data-dl="close"]')) { el.classList.add('hidden'); RT.chalModal = null; return; }
    const sd = e.target.closest('[data-sdlg]');
    if (sd && RT.storyDlg) {
      const a = sd.dataset.sdlg, ep = STORY_EPISODES[RT.storyDlg.epIdx]; window.NDAudio?.beep?.(540, 0.03);
      if (!ep) { el.classList.add('hidden'); RT.storyDlg = null; return; }
      if (a === 'stcar') { S.starterPick = +sd.dataset.v; selectActiveCar(S.starterPick); renderStoryDialog(); }
      else if (a === 'next') { RT.storyDlg.si++; renderStoryDialog(); }
      else if (a === 'close') { el.classList.add('hidden'); RT.storyDlg = null; }
      else if (a === 'pick') {
        const ch = ep.choices[+sd.dataset.v];
        if (ch.fee && S.cash < ch.fee) { say('НУЖНО ' + fmt$(ch.fee), 1.2); return; }
        if (ch.fee) S.cash -= ch.fee;
        if (ch.align) S.align = (S.align || 0) + ch.align;
        if (ep.id === 0) { const pick = S.starterPick || 25; S.o[pick] = 1; selectActiveCar(pick); }
        save(); el.classList.add('hidden');
        const payAmt = Math.round(ep.pay * (ch.payMul || 1));
        if (ep.kind === 'drift') {
          window.NDDrift?.enter?.({
            storyEp: ep.id, targetScore: ep.race.targetScore || 10000,
            timeLimit: ep.race.timeLimit || 80, pay: payAmt,
            snow: ep.race.snow != null ? !!ep.race.snow : !!S.winterMode
          });
        } else if (ep.kind === 'delivery' || ep.kind === 'checkpoints' || ep.kind === 'chase' || ep.kind === 'speedtrap') {
          window.NDR?.startCityJob?.({
            kind: ep.kind, title: ep.title, pay: payAmt,
            dk: ep.race.dk, checkpoints: ep.race.checkpoints, targetSpeed: ep.race.targetSpeed,
            cityTime: ep.race.cityTime, storyEp: ep.id
          });
        } else {
          startRace(null, { ...ep.race, intro: ep.id === 0 ? 1 : 0, storyEp: ep.id, hp: Math.round(ep.race.hp * (ch.hpMul || 1)), prize: payAmt });
        }
      } else if (a === 'done') {
        el.classList.add('hidden');
        if (ep.id === 0) {
          const pick = S.starterPick || 25; S.o[pick] = 1; selectActiveCar(pick); S.cash = Math.max(S.cash, 2600);
          if (!S.intro) { S.cases[0] = (S.cases[0] || 0) + 1; S.intro = 1; S.storyEp = Math.max(S.storyEp || 0, 1); }
          save(); window.NDMap?.refreshPOIs?.();
        }
        RT.storyDlg = null; openSheet('map');
      }
      return;
    }
    const bd = e.target.closest('[data-bdlg]');
    if (bd && !bd.disabled) {
      el.classList.add('hidden');
      if (bd.dataset.bdlg === 'loc') { openSheet('map'); window.NDMap?.focusDistrict?.(+bd.dataset.dk, 1.2); }
      else { const bObj = BOSSES.find(x => x.id === bd.dataset.bid); if (bObj) startRace(bObj, null); }
      return;
    }
    const ab = e.target.closest('[data-adm]');
    if (ab) {
      const k = ab.dataset.adm; window.NDAudio?.beep?.(720, 0.04);
      if (k === 'close') { el.classList.add('hidden'); ui(); return; }
      if (k === 't0' || k === 't1') { admTab = k === 't1' ? 1 : 0; openAdminPanel(); return; }
      if (k === 'mkcode' || k === 'sendlive') {
        const to = ($('#gf-to')?.value || '').trim(), t = $('#gf-type')?.value || 'cash';
        let v = parseInt($('#gf-val')?.value || 0, 10) || 0;
        if (t === 'car') v = clampCar(v - 1);
        if (t === 'case') v = Math.max(0, Math.min(4, v));
        const g = { id: 'g' + Date.now().toString(36) + Math.floor(Math.random() * 99), to, t, v };
        if (k === 'sendlive') { const via = window.NDOnline?.sendAdminGift?.(to, g); if (via === 'code' || !via) { lastGiftCode = window.NDOnline?.encodeGift?.(g) || ''; say('ОФФЛАЙН — СОЗДАН КОД', 1.4); } else say('ОТПРАВЛЕНО В СЕТЬ!', 1.4); }
        else { lastGiftCode = window.NDOnline?.encodeGift?.(g) || ''; say('КОД СОЗДАН!', 1.2); }
        openAdminPanel(); return;
      }
      if (k === 'copyg' && lastGiftCode) { try { navigator.clipboard.writeText(lastGiftCode); say('СКОПИРОВАНО!', 1.2); } catch {} return; }
      if (k === 'addc') S.cash += Math.max(0, parseInt($('#adm-val')?.value || 0, 10) || 0);
      if (k === 'c100k') S.cash += 100000; if (k === 'c1m') S.cash += 1000000; if (k === 'c10m') S.cash += 10000000; if (k === 'c1b') S.cash += 1200000000;
      if (k === 'xp') S.xp += 2000; if (k === 'rep') { S.rep += 200; S.elo += 200; }
      if (k === 'cases') { for (let i = 0; i < 5; i++) S.cases[i] = (S.cases[i] || 0) + 3; }
      if (k === 'maxcar') {
        const q = st(S.cur), c = carAt(S.cur);
        q.u = [...UP_MAX_LV];
        let bestSw = 0;
        ENGINE_SWAPS.forEach(sw => { if (canUseSwap(c, sw)) { q.ownSwaps[sw.id] = 1; bestSw = sw.id; } });
        q.swap = bestSw; q.tire = 100; q.fuel = 100; q.turboHp = 100; S.o[S.cur] = 1;
      }
      if (k === 'allcars') { for (let i = 0; i < CARS.length; i++) S.o[i] = 1; S.garSlots = Math.max(S.garSlots, CARS.length); }
      if (k === 'fogall') { S.storyEp = STORY_EPISODES.length; S.rep = Math.max(S.rep, 660); say('ВЕСЬ ТУМАН РАССЕЯН!', 1.4); }
      save(); window.NDOnline?.pushPresence?.(RT.cityLoc || 0, RT.mode); window.NDMap?.refreshPOIs?.(); openAdminPanel(); ui();
    }
  });

  const onClick = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('click', fn); };
  $('#nav')?.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    window.NDAudio?.init?.(); window.NDAudio?.beep?.(520, 0.025);
    const sh = b.dataset.sh;
    const isSame = (sh === RT.sheet) || (sh === 'garage' && RT.sheet === 'workshop');
    openSheet(isSame && sh !== 'map' ? 'map' : sh);
  });
  onClick('#sheetClose', () => openSheet('map'));
  onClick('#topProf', () => openSheet('profile'));
  onClick('#topCash', () => openSheet('shop'));
  onClick('#btnOnlTop', () => openSheet('online'));
  onClick('#btnSetTop', () => openSheet('settings'));
  onClick('#qStory', () => {
    window.NDAudio?.init?.();
    const epN = S.storyEp || 0;
    if (epN < STORY_EPISODES.length) {
      const ep = STORY_EPISODES[epN];
      if (S.rep >= ep.reqRep) openStoryEpisode(epN);
      else { RT.bossTab = 0; openSheet('bosses'); say('НУЖНА РЕПУТАЦИЯ: ' + ep.reqRep, 1.3); }
    } else { RT.bossTab = 1; openSheet('bosses'); }
  });
  onClick('#qRace', () => { window.NDAudio?.init?.(); if (S.o[S.cur]) startRace(null, null); else openStoryEpisode(0); });
  onClick('#qCity', () => { window.NDAudio?.init?.(); if (S.o[S.cur]) window.NDR?.enterCity?.(RT.cityLoc || 0); else openStoryEpisode(0); });
  onClick('#qDrift', () => { window.NDAudio?.init?.(); if (S.o[S.cur]) window.NDDrift?.enter?.({ snow: !!S.winterMode }); else openStoryEpisode(0); });

  $('#mapFilters')?.addEventListener('click', e => {
    const b = e.target.closest('[data-mf]'); if (!b) return;
    document.querySelectorAll('#mapFilters .fbtn').forEach(x => x.classList.toggle('on', x === b));
    window.NDMap?.setFilter?.(b.dataset.mf);
  });
  onClick('#zIn', () => window.NDMap?.zoomBy?.(1.22));
  onClick('#zOut', () => window.NDMap?.zoomBy?.(0.82));
  onClick('#zHome', () => window.NDMap?.resetView?.());

  onClick('#bMapRet', () => window.NDR?.exitCity?.());
  onClick('#bX', () => window.NDR?.exitCity?.());
  onClick('#bOrdCity', () => { window.NDR?.exitCity?.(); openSheet('orders'); });
  onClick('#bGarCity', () => { window.NDR?.exitCity?.(); openSheet('garage'); });
  onClick('#bRoomCity', () => openCoopQuickModal('city'));
  onClick('#bSnw', () => { S.winterMode = S.winterMode ? 0 : 1; save(); say(S.winterMode ? 'СНЕГ В ГОРОДЕ ВКЛ' : 'СНЕГ ВЫКЛ', 1.3); });
  onClick('#bT', () => { S.cityTod = ((S.cityTod || 0) + 1) % 5; save(); say('СВЕТ: ' + (TOD_NAMES[S.cityTod] || 'АВТО'), 1.3); });
  onClick('#bCtl', () => { S.set.ctl = S.set.ctl === 'btn' ? 'joy' : 'btn'; document.body.classList.toggle('btnctl', S.set.ctl === 'btn'); save(); say(S.set.ctl === 'btn' ? 'КРУПНЫЕ КНОПКИ ◀ ▶ + ПЕДАЛИ' : 'ДЖОЙСТИК', 1.4); });

  const bindDriftBtn = (id, prop) => {
    const el = $(id); if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} window.NDAudio?.init?.(); window.NDDrift?.setBtn?.(prop, true); el.classList.add('pressed'); });
    const up = () => { window.NDDrift?.setBtn?.(prop, false); el.classList.remove('pressed'); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, up));
  };
  bindDriftBtn('#dLt', 'lt'); bindDriftBtn('#dRt', 'rt');
  bindDriftBtn('#dG', 'gas'); bindDriftBtn('#dB', 'brkOn');
  bindDriftBtn('#dHb', 'hb'); bindDriftBtn('#dN', 'nit');
  onClick('#dExit', () => window.NDDrift?.exit?.(true));
  onClick('#dSnw', () => window.NDDrift?.toggleSnow?.());
  onClick('#dRoom', () => openCoopQuickModal('drift'));

  const hold = (k, on) => {
    const R = RT.R; if (!R || R.ph === 'finish') return; window.NDAudio?.init?.();
    if (k === 'gas') R.me.gas = on;
    if (k === 'brake') R.me.brkOn = on;
    if (on && k === 'up') shiftUp(R.me, true);
    if (on && k === 'down') shiftDown(R.me, true);
    if (on && k === 'n2o' && (R.me.nt > 0 || R.me.infNit) && R.ph === 'go') R.me.nit = !R.me.nit;
  };
  const PT = new Map();
  function relAll() {
    PT.forEach(v => v.el.classList.remove('pressed')); PT.clear();
    if (RT.R) { RT.R.me.gas = false; RT.R.me.brkOn = false; }
    if (RT.C) { RT.C.brake = false; RT.C.nit = false; RT.C.drf = false; RT.C.gasB = false; RT.C.lt = false; RT.C.rt = false; }
    ['lt', 'rt', 'gas', 'brkOn', 'hb', 'nit'].forEach(p => window.NDDrift?.setBtn?.(p, false));
  }
  $('#racePanel')?.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-h]'); if (!b) return;
    e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {}
    PT.set(e.pointerId, { k: b.dataset.h, el: b }); b.classList.add('pressed');
    hold(b.dataset.h, true); if (b.dataset.h === 'gas') buzz();
  });
  const ptUp = e => {
    const v = PT.get(e.pointerId); if (!v) return;
    PT.delete(e.pointerId); v.el.classList.remove('pressed');
    if (![...PT.values()].some(x => x.k === v.k)) hold(v.k, false);
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => $('#racePanel')?.addEventListener(t, ptUp));
  addEventListener('blur', relAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) relAll(); });
  ['gesturestart', 'contextmenu'].forEach(t => document.addEventListener(t, e => { if (RT.R || RT.mode === 'city' || RT.mode === 'drift') e.preventDefault(); }));
  addEventListener('keydown', e => {
    RT.K[e.code] = 1; if (e.repeat) return;
    if (e.code === 'Space') hold('gas', true);
    if (e.code === 'KeyB') hold('brake', true);
    if (e.code === 'ArrowUp' || e.code === 'ShiftLeft') hold('up', true);
    if (e.code === 'KeyN') hold('n2o', true);
    if (e.code === 'ArrowDown') hold('down', true);
  });
  addEventListener('keyup', e => {
    RT.K[e.code] = 0;
    if (e.code === 'Space') hold('gas', false);
    if (e.code === 'KeyB') hold('brake', false);
  });

  try {
    window.NDOnline?.init?.({
      getProfile: () => {
        const i = S.cur, s = stats(i), q = st(i), meta = calcBestCarMeta();
        return {
          nick: S.nick, avatar: S.avatar, lvl: lvl(), elo: S.elo, car: i, hp: s.hp, w: s.w, col: q.c, ext: q.ext, plate: q.plate,
          clan: S.clan?.tag || '', clanCol: S.clan?.col || '#465066', loc: RT.cityLoc || 0, status: RT.mode,
          ...meta
        };
      },
      getRaceOpts: () => ({ dk: RT.cityLoc || 0, dist: S.opt.d, wet: S.opt.wet }),
      onUpdate: () => { updateCityRoomBar(); if (RT.sheet === 'online' || RT.sheet === 'clan') ui(); },
      onLeaderboard: () => { if (RT.sheet === 'online' && RT.onlSub === 3) ui(); },
      onFriendsUpdate: () => { if (RT.sheet === 'online') ui(); },
      onCloudLoad: cloud => {
        if (!cloud || typeof cloud !== 'object') return;
        const cloudMore = (cloud.xp || 0) > (S.xp || 0) || (cloud.r || 0) > (S.r || 0) || Object.keys(cloud.o || {}).length > Object.keys(S.o || {}).length;
        if (cloudMore) {
          Object.assign(S, cloud);
          syncGarageCar();
          try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
          window.NDMap?.refreshPOIs?.();
          say('ПРОГРЕСС ЗАГРУЖЕН ИЗ ОБЛАКА', 1.6); ui();
        }
      },
      onLocalQuickMatch: opts => startQuickOnline(opts),
      onClanChat: () => { if (RT.sheet === 'clan' && RT.clanSub === 1) ui(); },
      onClanJoined: cl => { S.clan = { ...cl, myRole: cl.leader === getOnlineState().myId ? 'leader' : 'member' }; save(); say(`ТЫ В КЛАНЕ [${cl.tag}]!`, 1.5); ui(); },
      onChallenge: () => { window.NDAudio?.beep?.(880, 0.14, 'triangle', 0.08); buzz('heavy'); renderGlobalAlert(); },
      onRoomInvite: () => { window.NDAudio?.beep?.(760, 0.12, 'triangle', 0.07); buzz('medium'); renderGlobalAlert(); },
      onRoomJoined: rm => {
        say(`КОМНАТА ${rm.code} ОТКРЫТА!`, 1.5);
        if (rm.kind === 'drift' && RT.mode !== 'drift') window.NDDrift?.enter?.({ snow: !!S.winterMode });
        else if (rm.kind === 'city' && RT.mode !== 'city') window.NDR?.enterCity?.(rm.dk || 0);
        else updateCityRoomBar();
      },
      onRoomUpdate: () => { updateCityRoomBar(); if (RT.sheet === 'online') ui(); },
      onRoomStart: rm => { window.NDAudio?.beep?.(880, 0.18); buzz('heavy'); say(`СТАРТ РЕЖИМА: ${(MODE_LABEL[rm.mode] || rm.mode).toUpperCase()}!`, 2.0); updateCityRoomBar(); },
      onRoomEnd: res => {
        window.NDAudio?.beep?.(920, 0.22);
        const isMeWin = res.winnerId === getOnlineState().myId || res.winnerId === 'SQUAD';
        if (isMeWin) { S.cash += 8500; S.rep += 15; save(); }
        say(`ИТОГ: ${res.winnerNick}${isMeWin ? ' (+$8,500)' : ''}`, 2.6);
        updateCityRoomBar();
      },
      onRaceStart: msg => {
        $('#dlg')?.classList.add('hidden');
        $('#alertPop')?.classList.add('hidden');
        const opp = msg.opp || {};
        const myCarIdx = (msg.myCar != null && S.o[clampCar(msg.myCar)]) ? clampCar(msg.myCar) : S.cur;
        startRace(null, {
          online: 1, live: 1, startAt: msg.startAt || 0, myCar: myCarIdx,
          wagerType: msg.wagerType || 'cash', wagerAmt: msg.wagerAmt || 0,
          name: opp.nick || 'Игрок', clan: opp.clan || '', clanCol: opp.clanCol || '#465066', elo: opp.elo || 1000,
          car: opp.car ?? 25, hp: opp.hp || 100, oppCol: opp.col ?? 1, oppExt: opp.ext, oppPlate: opp.plate,
          prize: Math.round(streetBasePrize(msg.dk || 0) * 1.5),
          dist: msg.dist || 402, wet: msg.wet ? 1 : 0, dk: msg.dk || 0
        });
      },
      onServerRaceResult: res => {
        const R = RT.R;
        if (!R || !R.live || R.wagerSettled) return;
        R.wagerSettled = true;
        const win = !!res.win;
        let wagerTxt = '', pr = 0;

        if (win) {
          S.w++; S.ow = (S.ow || 0) + 1; S.streak = (S.streak || 0) + 1;
          S.elo += 24; S.rep += 12; S.xp += 55; pr = R.pr;
          if (res.wagerType === 'car' && res.wonCar >= 0 && CARS[res.wonCar]) {
            if (S.o[res.wonCar]) {
              const comp = Math.round(CARS[res.wonCar].pr * 0.50);
              S.cash += comp;
              wagerTxt = `ВЫИГРАЛ МАШИНУ (ДУБЛИКАТ): +${fmt$(comp, comp >= 1e6)}`;
            } else {
              S.o[res.wonCar] = 1; S.b++; syncGarageCar();
              wagerTxt = `ВЫИГРАЛ МАШИНУ СОПЕРНИКА: ${CARS[res.wonCar].n}!`;
            }
          } else if (res.wagerAmt > 0) {
            S.cash += res.wagerAmt;
            wagerTxt = `ВЫИГРАЛ СТАВКУ: +${fmt$(res.wagerAmt, res.wagerAmt >= 1e6)}`;
          }
          S.cash += pr;
        } else {
          S.streak = 0; S.elo = Math.max(800, S.elo - 16); S.xp += 15;
          if (res.wagerType === 'car' && res.lostCar >= 0 && S.o[res.lostCar]) {
            const lostName = CARS[res.lostCar]?.n || 'Авто';
            delete S.o[res.lostCar]; delete S.st[res.lostCar];
            if (!ownedCars().length) { S.o[25] = 1; selectActiveCar(25); }
            else selectActiveCar(ownedCars()[0]);
            wagerTxt = `ПРОИГРАЛ МАШИНУ: ${lostName} ПЕРЕШЛА СОПЕРНИКУ`;
          } else if (res.wagerAmt > 0) {
            S.cash = Math.max(0, S.cash - res.wagerAmt);
            wagerTxt = `ПРОИГРАЛ СТАВКУ: -${fmt$(res.wagerAmt, res.wagerAmt >= 1e6)}`;
          }
        }

        save();
        window.NDAudio?.beep?.(win ? 880 : 190, win ? 0.22 : 0.35, win ? 'triangle' : 'sawtooth');
        RT.res = Object.assign(RT.res || {
          my: res.myTime || R.clock, trap: R.trap || Math.round(R.me.v * 3.6),
          t100: R.t100, perf: R.perf, startTxt: R.startTxt,
          tireLeft: Math.round(st(S.cur).tire), turboLeft: Math.round(st(S.cur).turboHp ?? 100)
        }, {
          win, pr, op: res.oppTime < 900 ? res.oppTime : (RT.res?.op || 0),
          eloDelta: win ? 24 : -16, wagerTxt: wagerTxt || (res.forfeit ? 'СОПЕРНИК ВЫШЕЛ ИЗ ЗАЕЗДА' : '')
        });
        R.ph = 'finish';
        ui();
      },
      onGift: (g, fromNet) => applyGiftPayload(g, fromNet),
      onToast: (msg, d) => say(msg, d)
    });
  } catch {}

  document.documentElement.style.setProperty('--al', S.set.al);
  document.body.classList.toggle('flip', !!S.set.flip);
  document.body.classList.toggle('btnctl', S.set.ctl === 'btn');
  window.NDAudio?.setConfig?.(S.set.snd, S.set.vol);

  window.ND = {
    $, cv, m, hs, hsl, fmt$, S, save, st, stats, lvl, RT, addPart, say, ui,
    getTimeOfDay, wearTires, tireCost, refuelCost, turboRepairCost, startRace,
    streetBasePrize, clanCashMult, enterGarage, onCityStoryComplete, avatarSvg, getActiveEvent,
    start: () => {
      window.NDShaders?.init?.($('#fxCv'));
      applyGraphicsMode();
      try {
        window.NDMap?.init?.($('#mapCv'), {
          getState: () => S,
          getOnline: () => getOnlineState(),
          onSelectPOI: p => showPOICard(p),
          onSelectDistrict: (dk, d) => showDistrictCard(dk, d),
          onSelectPlayer: pl => showPlayerCard(pl),
          onTapEmpty: () => { $('#poiCard')?.classList.add('hidden'); document.body.classList.remove('poi-open'); }
        });
      } catch {}
      openSheet('map');
      if (motoRefund > 0) { save(); say('МОТО УДАЛЕНЫ · КОМПЕНСАЦИЯ +' + fmt$(motoRefund, true), 3.0); }
      if (!S.intro && STORY_EPISODES.length) setTimeout(() => openStoryEpisode(0), 180);
      requestAnimationFrame(frame);
    }
  };
})();
