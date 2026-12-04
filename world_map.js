(() => {
  'use strict';

  // Большой, просторный 2.5D Жилой район (стабильные 60 FPS, коллизии, 6 архитектур домов, декор)
  // Выезд на южном шоссе ведёт на старую 2D глобальную карту (map.js / window.NDMap)!
  const WORLD = { w: 2680, h: 1680 };

  // Широкие асфальтовые улицы жилого района
  const ROADS = [
    // Горизонтальные проспекты
    { x: 100,  y: 520,  w: 2480, h: 96,  main: true,  label: 'Северный проспект' },
    { x: 100,  y: 940,  w: 2480, h: 88,  main: false, label: 'Парковая улица' },
    { x: 100,  y: 1380, w: 2480, h: 112, main: true,  label: 'Выездное шоссе -> Глобальная карта' },
    // Вертикальные улицы между кварталами
    { x: 100,  y: 140,  w: 92,   h: 1352, main: false },
    { x: 890,  y: 140,  w: 104,  h: 1352, main: true  },
    { x: 1710, y: 140,  w: 104,  h: 1352, main: true  },
    { x: 2490, y: 140,  w: 92,   h: 1352, main: false }
  ];

  // Центральный парк с прудом, фонтаном, дорожками, лавочками и клумбами (центр карты: x 1020..1680, y 645..915)
  const PARK = { x: 1025, y: 642, w: 655, h: 272 };
  const POND = { x: 1215, y: 710, w: 275, h: 136 };

  // Декоративные деревья по периметру района и в парке
  const TREES = [
    [1060, 678], [1130, 676], [1180, 678], [1530, 678], [1605, 676], [1645, 725],
    [1060, 882], [1135, 882], [1535, 882], [1625, 880], [1055, 780], [1645, 805],
    [225, 165],  [510, 165],  [820, 165],  [1045, 165], [1335, 165], [1660, 165],
    [1860, 165], [2150, 165], [2445, 165], [225, 1555], [640, 1555], [1020, 1555],
    [1680, 1555],[2060, 1555],[2420, 1555]
  ];

  // Уличные фонари вдоль главных проспектов
  const LAMPS = [];
  for (let lx = 240; lx <= 2420; lx += 240) {
    LAMPS.push([lx, 514], [lx, 934], [lx, 1374]);
  }

  // Широкая Арка выезда на старую 2D глобальную карту (южный центр на Выездном шоссе)
  const EXIT_ARCH = { x: 1350, y: 1436, w: 210, h: 108 };

  const ST = {
    mounted: false,
    visible: false,
    container: null,
    canvas: null,
    ctx: null,
    raf: 0,
    lastT: 0,

    // Автомобиль игрока (управление стрелочками + клавиатура)
    car: {
      x: 340, y: 565, yaw: 0,
      speed: 0, maxSpeed: 310, maxRev: -120,
      steer: 0
    },
    ctl: { left: false, right: false, gas: false, brake: false },
    keys: {},
    cam: { x: 340, y: 565 },

    plots: [],          // { def, bx, by, bw, bh, garX, garY, garW, garH, driveX, driveY, houseDoorX, houseDoorY, colliders }
    colliders: [],      // Статические AABB-коллизии (дома, гаражи, пруд) — сквозь дома проехать НЕЛЬЗЯ!
    activePlot: null,
    nearTrigger: '',    // '' | 'home' | 'garage' | 'exit'
    cardEl: null,
    speedEl: null,
    zoneEl: null,
    actionBtnEl: null
  };

  function getND() { return window.ND; }
  function getExp() { return window.NDData?.EXP || {}; }
  function fmtCash(v) {
    const ND = getND();
    if (ND?.fmt$) return ND.fmt$(v, v >= 1e7);
    return '$' + Math.round(Number(v) || 0).toLocaleString('ru-RU');
  }
  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // =========================================================================
  // 1. СТИЛИ 2.5D ЖИЛОГО РАЙОНА И УПРАВЛЕНИЯ СТРЕЛОЧКАМИ (0 ЭМОДЗИ)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndWorldMapCss')) return;
    const st = document.createElement('style');
    st.id = 'ndWorldMapCss';
    st.textContent = `
      .nd-wmap{
        position:fixed;inset:0;z-index:48;background:#0b1320;
        overflow:hidden;touch-action:none;user-select:none;
      }
      .nd-wmap.hidden{display:none!important}
      .nd-wmap canvas{width:100%;height:100%;display:block;touch-action:none}

      /* Верхняя полоса быстрых действий в Жилом районе */
      .nd-dist-top{
        position:fixed;left:12px;right:12px;top:calc(10px + env(safe-area-inset-top, 0px));z-index:52;
        display:flex;align-items:center;justify-content:space-between;gap:8px;pointer-events:none;
      }
      .nd-dist-pill{
        pointer-events:auto;min-height:42px;padding:0 13px;border-radius:11px;
        background:rgba(12,17,28,.90);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border:1px solid #2b3650;color:#f0f3fa;
        font:600 13px/1 "Inter",-apple-system,sans-serif;
        display:inline-flex;align-items:center;gap:7px;cursor:pointer;
      }
      .nd-dist-pill:active{transform:scale(.96);background:#1b2438}
      .nd-dist-pill.primary{background:#e5a443;border-color:#f2be6b;color:#140e05;font-weight:700}
      .nd-dist-pill.green{background:#183b2a;border-color:#3cc47c;color:#cff8e2}
      .nd-dist-pill svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}

      /* Индикатор скорости и улицы */
      .nd-dist-hud{
        position:fixed;left:14px;bottom:calc(112px + env(safe-area-inset-bottom, 0px));z-index:51;
        pointer-events:none;display:flex;flex-direction:column;gap:2px;
      }
      .nd-dist-spd{font:700 18px/1 "JetBrains Mono",monospace;color:#f2f5fc;text-shadow:0 2px 8px #000}
      .nd-dist-zone{font:600 13px/1.2 "Inter",sans-serif;color:#f5d593;text-shadow:0 2px 8px #000}

      /* Стрелочки управления внизу (влево/вправо слева, тормоз/газ справа) */
      .nd-dist-ctls{
        position:fixed;left:14px;right:14px;bottom:calc(16px + env(safe-area-inset-bottom, 0px));z-index:54;
        display:flex;align-items:flex-end;justify-content:space-between;pointer-events:none;
      }
      .nd-ctl-grp{display:flex;gap:10px;pointer-events:auto}
      .nd-arrow-btn{
        width:68px;height:68px;border-radius:16px;
        background:rgba(14,20,32,.86);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border:1.5px solid rgba(155,180,220,.30);color:#f0f3fa;
        font:700 13px/1 "JetBrains Mono",monospace;
        display:grid;place-items:center;cursor:pointer;touch-action:none;
        box-shadow:0 8px 22px rgba(0,0,0,.52);
      }
      .nd-arrow-btn.on,.nd-arrow-btn:active{background:#24334f;border-color:#e5a443;transform:scale(.95)}
      .nd-arrow-btn.gas{width:76px;height:82px;background:rgba(24,62,42,.90);border-color:#3cc47c;color:#d6fae6}
      .nd-arrow-btn.gas.on{background:#236140}
      .nd-arrow-btn.brk{width:64px;height:68px;background:rgba(62,22,30,.90);border-color:#d13b4c;color:#ffd4d9}
      .nd-arrow-btn.brk.on{background:#66212e}
      .nd-arrow-btn svg{width:28px;height:28px;stroke:currentColor;fill:none;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}

      /* Контекстная кнопка взаимодействия (зайти домой / в гараж / на 2D-карту) */
      .nd-dist-act{
        position:fixed;left:50%;bottom:calc(110px + env(safe-area-inset-bottom, 0px));
        transform:translateX(-50%);z-index:55;
        min-height:46px;padding:0 18px;border-radius:13px;
        background:#e5a443;border:1.5px solid #f5cf84;color:#140e05;
        font:700 14px/1 "Inter",-apple-system,sans-serif;
        display:inline-flex;align-items:center;gap:8px;cursor:pointer;
        box-shadow:0 12px 30px rgba(0,0,0,.68);
      }
      .nd-dist-act.hidden{display:none!important}
      .nd-dist-act:active{transform:translateX(-50%) scale(.96)}

      /* Карточка дома (появляется ТОЛЬКО когда подъехал к конкретному дому — никакого спама цифр!) */
      .nd-plot-pop{
        position:fixed;left:50%;top:calc(62px + env(safe-area-inset-top, 0px));
        transform:translateX(-50%);z-index:56;width:min(330px, calc(100vw - 24px));
        padding:13px 14px;border-radius:14px;
        background:rgba(12,16,26,.95);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
        border:1.5px solid rgba(229,164,67,.58);box-shadow:0 16px 38px rgba(0,0,0,.76);
        display:flex;flex-direction:column;gap:8px;
        color:#f0f3fa;font:400 14px/1.35 "Inter",-apple-system,sans-serif;
      }
      .nd-plot-pop.hidden{display:none!important}
      .nd-plot-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .nd-plot-top b{font-size:15px;color:#fff}
      .nd-plot-tag{
        padding:3px 9px;border-radius:7px;font:700 12px/1.1 "JetBrains Mono",monospace;
        background:rgba(229,164,67,.16);border:1px solid rgba(229,164,67,.48);color:#f5d288;
      }
      .nd-plot-meta{font-size:13px;color:#a5b2c9}
      .nd-plot-price{font:700 16px/1.1 "JetBrains Mono",monospace;color:#f5d288}
      .nd-plot-btn{
        min-height:44px;padding:9px 14px;border-radius:11px;
        border:1px solid #f2be6b;background:#e5a443;color:#140e05;
        font:700 14px/1.1 "Inter",-apple-system,sans-serif;cursor:pointer;
      }
      .nd-plot-btn.good{background:#193d2b;border-color:#3cc47c;color:#cff8e2}
      .nd-plot-lock{
        padding:8px 10px;border-radius:9px;background:rgba(148,160,184,.10);
        border:1px solid #2b354b;color:#b2bdd2;font-size:13px;
      }
      .nd-wmap.is-photo .nd-dist-top,
      .nd-wmap.is-photo .nd-dist-hud,
      .nd-wmap.is-photo .nd-dist-ctls,
      .nd-wmap.is-photo .nd-plot-pop,
      .nd-wmap.is-photo .nd-dist-act{
        display:none!important;
      }
      .nd-photo-bar{
        position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom, 0px));
        transform:translateX(-50%);z-index:80;
        display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:14px;
        background:rgba(10,14,22,.88);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.16);
      }
      .nd-photo-bar.hidden{display:none!important}
      .nd-photo-bar.stealth{opacity:.14}
      .nd-photo-bar button{
        min-height:38px;padding:0 11px;border-radius:10px;border:1px solid #2b3650;
        background:#1b2336;color:#f0f3fa;font:600 12.5px/1 "Inter",-apple-system,sans-serif;cursor:pointer;
      }
      .nd-photo-bar button.ok{background:#e5a443;border-color:#f2be6b;color:#140e05;font-weight:700}
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // 2. ИНИЦИАЛИЗАЦИЯ ПРОСТОРНЫХ УЧАСТКОВ И ТВЁРДЫХ КОЛЛИЗИЙ (AABB)
  // =========================================================================
  function buildPlotsAndColliders() {
    const defs = getExp().DISTRICT_PLOTS || [];
    ST.plots = [];
    ST.colliders = [
      // Пруд в центральном парке — в воду въехать нельзя
      { x0: POND.x - 6, y0: POND.y - 6, x1: POND.x + POND.w + 6, y1: POND.y + POND.h + 6 }
    ];

    for (const def of defs) {
      const cx = def.x, cy = def.y;
      const isSouth = def.facing !== 'n';
      const yardW = def.cls === 'mansion' ? 300 : (def.cls === 'penthouse' || def.cls === 'cottage' ? 270 : 250);
      const yardH = 224;
      const yx = cx - yardW * 0.5;
      const yy = cy - yardH * 0.5;

      // Габариты основного здания и пристроенного гаража (отличаются по классу!)
      const bw = def.cls === 'mansion' ? 168 : (def.cls === 'penthouse' ? 124 : (def.cls === 'cottage' ? 136 : (def.cls === 'loft' ? 132 : 116)));
      const bh = def.cls === 'mansion' ? 104 : (def.cls === 'penthouse' ? 110 : 94);
      const bx = yx + 18;
      const by = isSouth ? (yy + 18) : (yy + yardH - bh - 18);

      // Отдельный/пристроенный гараж справа от дома
      const garW = def.cls === 'mansion' || def.cls === 'penthouse' ? 88 : 74;
      const garH = 74;
      const garX = bx + bw + 14;
      const garY = isSouth ? (yy + 24) : (yy + yardH - garH - 24);

      // Координаты въезда на дорогу перед домом и перед гаражом
      const driveY = isSouth ? (yy + yardH + 34) : (yy - 34);
      const driveX = cx;
      const garDoorX = garX + garW * 0.5;
      const garDoorY = isSouth ? (garY + garH + 26) : (garY - 26);
      const houseDoorX = bx + bw * 0.5;
      const houseDoorY = isSouth ? (by + bh + 26) : (by - 26);

      // Добавляем ТИПОВЫЕ ТВЁРДЫЕ КОЛЛИЗИИ здания и гаража — сквозь дома проехать невозможно!
      ST.colliders.push(
        { x0: bx, y0: by, x1: bx + bw, y1: by + bh },
        { x0: garX, y0: garY, x1: garX + garW, y1: garY + garH }
      );

      ST.plots.push({
        def, cx, cy, isSouth,
        yx, yy, yardW, yardH,
        bx, by, bw, bh,
        garX, garY, garW, garH,
        driveX, driveY,
        garDoorX, garDoorY,
        houseDoorX, houseDoorY
      });
    }
  }

  function getActiveHomePlot() {
    const hs = window.NDPhone?.getHomeState?.();
    const curId = hs?.hm?.currentId || 'apt_1';
    return ST.plots.find(p => p.def.id === curId) || ST.plots[0] || null;
  }

  function getPlotOwnership(plotDef) {
    const ND = getND();
    const hs = window.NDPhone?.getHomeState?.();
    const globalHouses = window.NDPhone?.getGlobalHouses?.() || {};
    const myNick = String(ND?.S?.nick || '').toLowerCase();

    if (hs?.hm?.owned?.[plotDef.id]) {
      return {
        state: 'mine',
        isMain: hs.hm.currentId === plotDef.id,
        ownerNick: ND?.S?.nick || 'Вы',
        ownerClan: ND?.S?.clan?.tag || '',
        ownerClanCol: ND?.S?.clan?.col || '#3cc47c'
      };
    }
    const srv = globalHouses[plotDef.id];
    if (srv && srv.ownerNick) {
      const isMe = myNick && srv.ownerNick.toLowerCase() === myNick;
      return {
        state: isMe ? 'mine' : 'owned',
        isMain: hs?.hm?.currentId === plotDef.id,
        ownerNick: srv.ownerNick,
        ownerClan: srv.ownerClan || '',
        ownerClanCol: srv.ownerClanCol || '#4da3ff'
      };
    }
    return { state: 'free', isMain: false, ownerNick: '', ownerClan: '', ownerClanCol: '' };
  }

  // =========================================================================
  // 3. DOM И УПРАВЛЕНИЕ СТРЕЛОЧКАМИ (ТАЧ + КЛАВИАТУРА)
  // =========================================================================
  function ensureDom() {
    if (ST.container) return;
    injectStyles();
    const el = document.createElement('div');
    el.id = 'ndWorldMap';
    el.className = 'nd-wmap hidden';
    el.innerHTML = `
      <canvas id="ndWorldMapCv"></canvas>
      <div class="nd-dist-top">
        <button class="nd-dist-pill green" data-da="home">
          <svg viewBox="0 0 24 24"><path d="M3.5 11.2L12 4l8.5 7.2"/><path d="M6 10v10h12V10"/></svg>
          <span>В квартиру</span>
        </button>
        <button class="nd-dist-pill" data-da="garage">
          <svg viewBox="0 0 24 24"><path d="M4 16v-4l2.2-5h11.6L20 12v4z"/><path d="M7 12h10"/></svg>
          <span>Гараж</span>
        </button>
        <button class="nd-dist-pill" data-da="photo">
          <span>Фото</span>
        </button>
        <button class="nd-dist-pill primary" data-da="global">
          <span>2D-Карта</span>
          <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
        </button>
      </div>
      <div class="nd-photo-bar hidden" id="ndDistPhotoBar">
        <button id="ndDpZOut">Зум −</button>
        <button id="ndDpZIn">Зум +</button>
        <button id="ndDpTilt">Ракурс</button>
        <button id="ndDpClean">Скрыть</button>
        <button class="ok" id="ndDpExit">Выход</button>
      </div>

      <div class="nd-plot-pop hidden" id="ndDistPlotPop"></div>
      <button class="nd-dist-act hidden" id="ndDistActBtn"></button>

      <div class="nd-dist-hud">
        <div class="nd-dist-spd" id="ndDistSpd">0 км/ч</div>
        <div class="nd-dist-zone" id="ndDistZone">Жилой район</div>
      </div>

      <div class="nd-dist-ctls">
        <div class="nd-ctl-grp">
          <button class="nd-arrow-btn" id="ndDLeft" aria-label="Влево"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
          <button class="nd-arrow-btn" id="ndDRight" aria-label="Вправо"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
        </div>
        <div class="nd-ctl-grp">
          <button class="nd-arrow-btn brk" id="ndDBrk">ТОРМ</button>
          <button class="nd-arrow-btn gas" id="ndDGas">ГАЗ</button>
        </div>
      </div>`;
    document.body.appendChild(el);

    ST.container = el;
    ST.canvas = el.querySelector('#ndWorldMapCv');
    ST.ctx = ST.canvas.getContext('2d');
    ST.cardEl = el.querySelector('#ndDistPlotPop');
    ST.actionBtnEl = el.querySelector('#ndDistActBtn');
    ST.speedEl = el.querySelector('#ndDistSpd');
    ST.zoneEl = el.querySelector('#ndDistZone');

    // Верхние кнопки
    el.querySelector('.nd-dist-top').addEventListener('click', e => {
      const b = e.target.closest('[data-da]');
      if (!b) return;
      window.NDAudio?.init?.();
      window.NDAudio?.click?.();
      const a = b.dataset.da;
      if (a === 'home') goInsideApartment();
      else if (a === 'garage') goInsideGarage();
      else if (a === 'photo') setPhotoMode(true);
      else if (a === 'global') goToGlobal2DMap();
    });

    // Карточка дома (купить / сделать основным)
    ST.cardEl.addEventListener('click', e => {
      const buy = e.target.closest('[data-buyplot]');
      if (buy) { window.NDAudio?.init?.(); confirmBuyPlot(buy.dataset.buyplot); return; }
      const main = e.target.closest('[data-setmain]');
      if (main) { window.NDAudio?.init?.(); setMainHome(main.dataset.setmain); }
    });

    // Контекстная кнопка действия у ворот дома / гаража / выезда
    ST.actionBtnEl.addEventListener('click', () => {
      window.NDAudio?.init?.();
      window.NDAudio?.click?.();
      if (ST.nearTrigger === 'home') goInsideApartment();
      else if (ST.nearTrigger === 'garage') goInsideGarage();
      else if (ST.nearTrigger === 'exit') goToGlobal2DMap();
    });

    // Фоторежим (зум, панорама пальцем, ракурс)
    ST.photo = { active: false, zoom: 1.0, tiltIdx: 0, panX: 0, panY: 0, drag: null };
    const pBar = el.querySelector('#ndDistPhotoBar');
    function setPhotoMode(on) {
      ST.photo.active = !!on;
      if (!on) { ST.photo.zoom = 1.0; ST.photo.tiltIdx = 0; ST.photo.panX = 0; ST.photo.panY = 0; pBar?.classList.remove('stealth'); }
      el.classList.toggle('is-photo', ST.photo.active);
      pBar?.classList.toggle('hidden', !ST.photo.active);
      releaseAllControls();
    }
    el.querySelector('#ndDpZIn').onclick = () => { ST.photo.zoom = Math.min(2.1, +(ST.photo.zoom + 0.2).toFixed(2)); };
    el.querySelector('#ndDpZOut').onclick = () => { ST.photo.zoom = Math.max(0.7, +(ST.photo.zoom - 0.2).toFixed(2)); };
    el.querySelector('#ndDpTilt').onclick = () => { ST.photo.tiltIdx = (ST.photo.tiltIdx + 1) % 3; };
    el.querySelector('#ndDpClean').onclick = () => { pBar?.classList.toggle('stealth'); };
    el.querySelector('#ndDpExit').onclick = () => setPhotoMode(false);
    ST.canvas.addEventListener('pointerdown', e => {
      if (!ST.photo.active) return;
      ST.photo.drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY };
    });
    ST.canvas.addEventListener('pointermove', e => {
      if (!ST.photo.active || !ST.photo.drag || ST.photo.drag.id !== e.pointerId) return;
      const z = ST.photo.zoom || 1;
      ST.photo.panX -= (e.clientX - ST.photo.drag.lx) / z;
      ST.photo.panY -= (e.clientY - ST.photo.drag.ly) / z;
      ST.photo.drag.lx = e.clientX; ST.photo.drag.ly = e.clientY;
    });
    const endPan = e => { if (ST.photo.drag && (!e || ST.photo.drag.id === e.pointerId)) ST.photo.drag = null; };
    ST.canvas.addEventListener('pointerup', endPan);
    ST.canvas.addEventListener('pointercancel', endPan);

    // Надёжный мультитач с трекингом по pointerId (газ никогда не залипает!)
    const heldPtrs = new Map();
    function releaseAllControls() {
      heldPtrs.clear();
      ST.ctl.left = false; ST.ctl.right = false; ST.ctl.gas = false; ST.ctl.brake = false;
      ST.keys = {};
      el.querySelectorAll('.nd-arrow-btn.on').forEach(b => b.classList.remove('on'));
    }
    const syncHeldState = () => {
      ST.ctl.left = false; ST.ctl.right = false; ST.ctl.gas = false; ST.ctl.brake = false;
      heldPtrs.forEach(({ prop }) => { ST.ctl[prop] = true; });
      el.querySelector('#ndDLeft')?.classList.toggle('on', ST.ctl.left);
      el.querySelector('#ndDRight')?.classList.toggle('on', ST.ctl.right);
      el.querySelector('#ndDGas')?.classList.toggle('on', ST.ctl.gas);
      el.querySelector('#ndDBrk')?.classList.toggle('on', ST.ctl.brake);
    };
    const bindHold = (id, prop) => {
      const b = el.querySelector('#' + id);
      if (!b) return;
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        window.NDAudio?.init?.();
        try { b.setPointerCapture(e.pointerId); } catch {}
        heldPtrs.set(e.pointerId, { prop, b });
        syncHeldState();
      }, { passive: false });
      const rel = e => {
        if (e && e.pointerId != null) heldPtrs.delete(e.pointerId);
        syncHeldState();
      };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, rel));
    };
    bindHold('ndDLeft', 'left');
    bindHold('ndDRight', 'right');
    bindHold('ndDGas', 'gas');
    bindHold('ndDBrk', 'brake');

    window.addEventListener('pointerup', e => { if (heldPtrs.delete(e.pointerId)) syncHeldState(); }, { capture: true, passive: true });
    window.addEventListener('pointercancel', e => { if (heldPtrs.delete(e.pointerId)) syncHeldState(); }, { capture: true, passive: true });
    window.addEventListener('touchend', e => { if (!e.touches || e.touches.length === 0) releaseAllControls(); }, { passive: true });
    window.addEventListener('touchcancel', releaseAllControls, { passive: true });
    window.addEventListener('blur', releaseAllControls);
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAllControls(); });

    // Поддержка клавиатуры на ПК (стрелочки и WASD)
    window.addEventListener('keydown', e => { if (ST.visible) ST.keys[e.code] = true; });
    window.addEventListener('keyup', e => { ST.keys[e.code] = false; });

    ST.mounted = true;
  }

  // =========================================================================
  // 4. ПЕРЕХОДЫ: В КВАРТИРУ / В ГАРАЖ / НА СТАРУЮ 2D ГЛОБАЛЬНУЮ КАРТУ
  // =========================================================================
  function goInsideApartment() {
    hide();
    window.NDPhone?.setLocation?.('home');
  }

  function goInsideGarage() {
    const ND = getND();
    hide();
    window.NDPhone?.setLocation?.('district');
    ND?.enterGarage?.();
  }

  function goToGlobal2DMap() {
    const ND = getND();
    hide();
    window.NDPhone?.setLocation?.('global');
    if (ND?.RT) { ND.RT.garOpen = false; ND.RT.mode = 'map'; }
    window.NDMap?.setActive?.(true);
  }

  function confirmBuyPlot(plotId) {
    const ND = getND(); if (!ND) return;
    const plot = ST.plots.find(p => p.def.id === plotId);
    if (!plot) return;
    const own = getPlotOwnership(plot.def);
    if (own.state !== 'free') return;
    if (ND.S.cash < plot.def.cost) {
      ND.say(`Недостаточно средств (нужно ${fmtCash(plot.def.cost)})`, 1.8);
      return;
    }

    ND.S.cash -= plot.def.cost;
    const hs = window.NDPhone?.getHomeState?.();
    if (hs?.hm) {
      hs.hm.owned[plot.def.id] = 1;
      hs.hm.currentId = plot.def.id; // сразу делаем купленный дом основным!
      if (plot.def.hasBuiltInWorkshop) hs.hm.workshops[plot.def.id] = 1;
    }
    ND.save();

    const ownerInfo = {
      plotId: plot.def.id,
      plotNo: plot.def.plotNo,
      cls: plot.def.cls,
      ownerNick: ND.S.nick || 'Игрок',
      ownerClan: ND.S.clan?.tag || '',
      ownerClanCol: ND.S.clan?.col || '#3cc47c',
      boughtAt: Date.now()
    };
    window.NDPhone?.claimHouseLocally?.(plot.def.id, ownerInfo);
    window.NDWsSend?.({
      t: 'house_buy',
      plotId: plot.def.id,
      cls: plot.def.cls,
      nick: ownerInfo.ownerNick,
      clan: ownerInfo.ownerClan,
      clanCol: ownerInfo.ownerClanCol
    });

    ST.activePlot = null;
    window.NDAudio?.cash?.();
    ND.say(`Куплен и выбран основным: ${plot.def.name}`, 2.4);
  }

  function setMainHome(plotId) {
    const ND = getND(); if (!ND) return;
    const hs = window.NDPhone?.getHomeState?.();
    if (!hs?.hm?.owned?.[plotId]) return;
    hs.hm.currentId = plotId;
    ND.save();
    ST.activePlot = null;
    window.NDAudio?.click?.();
    ND.say('Основной дом изменён', 1.5);
  }

  // =========================================================================
  // 5. ФИЗИКА АВТОМОБИЛЯ С ТВЁРДЫМИ КОЛЛИЗИЯМИ (НЕ ПРОЕЗЖАЕТ СКВОЗЬ ДОМА!)
  // =========================================================================
  function resolveCarCollisions(c) {
    const rad = 16;
    // Границы района
    c.x = Math.max(76, Math.min(WORLD.w - 76, c.x));
    c.y = Math.max(125, Math.min(WORLD.h - 110, c.y));

    for (const b of ST.colliders) {
      const closestX = Math.max(b.x0, Math.min(c.x, b.x1));
      const closestY = Math.max(b.y0, Math.min(c.y, b.y1));
      const dx = c.x - closestX;
      const dy = c.y - closestY;
      const d2 = dx * dx + dy * dy;
      if (d2 < rad * rad) {
        if (d2 > 0.001) {
          const d = Math.sqrt(d2);
          const push = rad - d;
          c.x += (dx / d) * push;
          c.y += (dy / d) * push;
        } else {
          // Если центр попал внутрь — выталкиваем по ближайшей стороне
          const dL = Math.abs(c.x - b.x0), dR = Math.abs(b.x1 - c.x);
          const dT = Math.abs(c.y - b.y0), dB = Math.abs(b.y1 - c.y);
          const mn = Math.min(dL, dR, dT, dB);
          if (mn === dL) c.x = b.x0 - rad;
          else if (mn === dR) c.x = b.x1 + rad;
          else if (mn === dT) c.y = b.y0 - rad;
          else c.y = b.y1 + rad;
        }
        if (Math.abs(c.speed) > 90) window.NDAudio?.bumpThump?.(0.35);
        c.speed *= 0.45;
      }
    }
  }

  function updateSimulation(dt) {
    const c = ST.car;
    const gas   = ST.ctl.gas   || ST.keys.ArrowUp    || ST.keys.KeyW;
    const brake = ST.ctl.brake || ST.keys.ArrowDown  || ST.keys.KeyS;
    const left  = ST.ctl.left  || ST.keys.ArrowLeft  || ST.keys.KeyA;
    const right = ST.ctl.right || ST.keys.ArrowRight || ST.keys.KeyD;

    // Ускорение и торможение / задний ход
    if (gas) {
      c.speed = Math.min(c.maxSpeed, c.speed + 275 * dt);
    } else if (brake) {
      if (c.speed > 12) c.speed = Math.max(0, c.speed - 420 * dt);
      else c.speed = Math.max(c.maxRev, c.speed - 190 * dt);
    } else {
      c.speed *= Math.exp(-3.2 * dt);
      if (Math.abs(c.speed) < 3) c.speed = 0;
    }

    // Поворот стрелочками (работает плавно пропорционально скорости)
    const turnInput = (right ? 1 : 0) - (left ? 1 : 0);
    if (turnInput !== 0 && Math.abs(c.speed) > 4) {
      const dir = c.speed >= 0 ? 1 : -1;
      const steerRate = 2.65 * Math.min(1, Math.abs(c.speed) / 60);
      c.yaw += turnInput * dir * steerRate * dt;
    }

    c.x += Math.cos(c.yaw) * c.speed * dt;
    c.y += Math.sin(c.yaw) * c.speed * dt;
    resolveCarCollisions(c);

    // Плавная камера с лёгким упреждением
    const leadX = Math.cos(c.yaw) * c.speed * 0.22;
    const leadY = Math.sin(c.yaw) * c.speed * 0.22;
    ST.cam.x += (c.x + leadX - ST.cam.x) * Math.min(1, dt * 6.5);
    ST.cam.y += (c.y + leadY - ST.cam.y) * Math.min(1, dt * 6.5);

    // Звук двигателя (мягкий, тихий, без треска)
    window.NDAudio?.updateEngine?.({
      on: Math.abs(c.speed) > 8 || gas,
      rpm: 950 + Math.abs(c.speed) * 14,
      maxRpm: 7200,
      throttle: gas,
      hasTurbo: false,
      slip: 0
    });

    // Обновляем HUD скорости и улицы
    if (ST.speedEl) ST.speedEl.textContent = `${Math.round(Math.abs(c.speed) * 0.42)} км/ч`;
    if (ST.zoneEl) {
      const zoneTxt = c.y > 1300 ? 'Выездное шоссе -> 2D-Карта' : (c.x > 1760 ? 'Элитный квартал (Пентхаусы и Особняки)' : (c.x > 940 ? 'Центральный парк и Лофты' : 'Жилой квартал (Эконом и Таунхаусы)'));
      ST.zoneEl.textContent = zoneTxt;
    }

    // 1. Проверка въезда в арку «НА ГЛОБАЛЬНУЮ КАРТУ (2D)»
    const dExit = Math.hypot(c.x - EXIT_ARCH.x, c.y - EXIT_ARCH.y);
    const myPlot = getActiveHomePlot();
    const dMyHome = myPlot ? Math.hypot(c.x - myPlot.houseDoorX, c.y - myPlot.houseDoorY) : 999;
    const dMyGar  = myPlot ? Math.hypot(c.x - myPlot.garDoorX, c.y - myPlot.garDoorY) : 999;

    let trig = '', trigLabel = '';
    if (dExit < 88) { trig = 'exit'; trigLabel = 'Выехать на 2D глобальную карту'; }
    else if (dMyGar < 58) { trig = 'garage'; trigLabel = 'Заехать в свой гараж'; }
    else if (dMyHome < 62) { trig = 'home'; trigLabel = 'Зайти домой в квартиру'; }

    if (trig !== ST.nearTrigger) {
      ST.nearTrigger = trig;
      if (ST.actionBtnEl) {
        ST.actionBtnEl.classList.toggle('hidden', !trig);
        if (trig) ST.actionBtnEl.textContent = trigLabel;
      }
    }

    // 2. Показываем карточку дома ТОЛЬКО когда подъехал близко к конкретному участку
    let nearPlot = null, bestD = 122;
    for (const pl of ST.plots) {
      const dd = Math.hypot(c.x - pl.driveX, c.y - pl.driveY);
      if (dd < bestD) { bestD = dd; nearPlot = pl; }
    }
    updatePlotPopup(nearPlot);
  }

  function updatePlotPopup(plot) {
    if (!ST.cardEl) return;
    if (!plot) {
      if (ST.activePlot) { ST.activePlot = null; ST.cardEl.classList.add('hidden'); }
      return;
    }
    if (ST.activePlot === plot) return;
    ST.activePlot = plot;
    const own = getPlotOwnership(plot.def);
    const ND = getND();
    const cash = ND?.S?.cash || 0;
    const def = plot.def;

    let footer = '';
    if (own.state === 'mine') {
      footer = own.isMain
        ? `<div class="nd-plot-lock" style="border-color:#3cc47c;color:#9df2c4">Ваш основной дом · Заезжайте во двор или гараж</div>`
        : `<button class="nd-plot-btn good" data-setmain="${escHtml(def.id)}">Сделать основным домом</button>`;
    } else if (own.state === 'owned') {
      footer = `<div class="nd-plot-lock">Владелец: ${own.ownerClan ? `[${escHtml(own.ownerClan)}] ` : ''}${escHtml(own.ownerNick)}</div>`;
    } else {
      footer = cash >= def.cost
        ? `<button class="nd-plot-btn" data-buyplot="${escHtml(def.id)}">Купить · ${fmtCash(def.cost)}</button>`
        : `<div class="nd-plot-lock">Недостаточно средств (нужно ${fmtCash(def.cost)})</div>`;
    }

    ST.cardEl.innerHTML = `
      <div class="nd-plot-top">
        <b>${escHtml(def.name)}</b>
        <span class="nd-plot-tag">${escHtml(def.clsLabel)}</span>
      </div>
      <div class="nd-plot-meta">${escHtml(def.desc || '')}</div>
      <div class="nd-plot-meta">Гараж: ${def.baseSlots} мест (расширение до ${def.maxSlots})${def.hasBuiltInWorkshop ? ' · Встроенная мастерская' : ''}</div>
      ${own.state === 'free' ? `<div class="nd-plot-price">${fmtCash(def.cost)}</div>` : ''}
      ${footer}`;
    ST.cardEl.classList.remove('hidden');
  }

  // =========================================================================
  // 6. РЕНДЕР 6 РАЗНЫХ 2.5D АРХИТЕКТУР ДОМОВ + ДЕКОР + ПАРК + ГАРАЖИ (60 FPS)
  // =========================================================================
  function rrect(g, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  // 2.5D проекция с фиксированным комфортным масштабом
  let TILT = 0.80;
  let _wmLampCv = null;
  function getWmLampSprite() {
    if (_wmLampCv) return _wmLampCv;
    const cn = document.createElement('canvas'); cn.width = cn.height = 96;
    const lx = cn.getContext('2d');
    const lg = lx.createRadialGradient(48, 48, 2, 48, 48, 44);
    lg.addColorStop(0, 'rgba(255,212,135,0.24)'); lg.addColorStop(1, 'rgba(255,212,135,0)');
    lx.fillStyle = lg; lx.fillRect(0, 0, 96, 96);
    _wmLampCv = cn;
    return cn;
  }
  function toScr(wx, wy, z = 0) {
    const px = ST.photo?.active ? ST.photo.panX : 0;
    const py = ST.photo?.active ? ST.photo.panY : 0;
    return {
      x: window.innerWidth * 0.5 + (wx - (ST.cam.x + px)),
      y: window.innerHeight * 0.50 + (wy - (ST.cam.y + py)) * TILT - z
    };
  }

  function drawExtrudedBox(g, x, y, w, h, zH, wallCol, roofCol, strokeCol) {
    const p = toScr(x, y, 0);
    const sh = h * TILT;
    // Падающая тень
    g.fillStyle = 'rgba(3,6,12,0.44)';
    g.fillRect(p.x + 10, p.y + 8, w, sh);
    // Передняя стена
    g.fillStyle = wallCol;
    g.fillRect(p.x, p.y + sh - zH, w, zH);
    // Крыша со смещением вверх
    g.fillStyle = roofCol;
    g.fillRect(p.x, p.y - zH, w, sh);
    if (strokeCol) {
      g.strokeStyle = strokeCol; g.lineWidth = 1.6;
      g.strokeRect(p.x, p.y - zH, w, sh);
    }
    return { rx: p.x, ry: p.y - zH, wx: p.x, wy: p.y + sh - zH, sh };
  }

  function drawHouseByClass(g, pl, own) {
    const { bx, by, bw, bh, garX, garY, garW, garH, yx, yy, yardW, yardH, isSouth, def } = pl;
    const pYard = toScr(yx, yy);
    const ySh = yardH * TILT;
    const lit = own.state !== 'free';
    const acc = own.state === 'mine' ? '#3cc47c' : (own.state === 'owned' ? (own.ownerClanCol || '#4da3ff') : '#52627d');

    // 1. Газон, плитка двора и ограда участка
    g.fillStyle = def.cls === 'mansion' || def.cls === 'cottage' ? '#173629' : '#152b22';
    rrect(g, pYard.x, pYard.y, yardW, ySh, 10); g.fill();
    g.strokeStyle = own.state === 'mine' ? '#3cc47c' : 'rgba(130,155,190,0.28)';
    g.lineWidth = own.isMain ? 2.4 : 1.3; g.stroke();

    // Подъездная дорожка к гаражу
    const pGar = toScr(garX, isSouth ? garY + garH : yy);
    g.fillStyle = '#273144';
    g.fillRect(pGar.x + 6, isSouth ? pGar.y - 4 : pYard.y, garW - 12, isSouth ? (pYard.y + ySh - pGar.y + 12) : (toScr(garX, garY).y - pYard.y));

    // 2. УНИКАЛЬНАЯ 2.5D АРХИТЕКТУРА КАЖДОГО ИЗ 6 КЛАССОВ
    if (def.cls === 'econ') {
      // ЭКОНОМ: панельный дом с окнами, балконами и подъездным козырьком
      const r = drawExtrudedBox(g, bx, by, bw, bh, 52, '#3d4554', '#272e3b', acc);
      // Панельные швы и окна с балконами
      g.fillStyle = lit ? '#ffd68c' : '#141a26';
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          g.fillRect(r.wx + 12 + col * 34, r.wy + 8 + row * 14, 18, 9);
        }
        // Балконная плита
        g.fillStyle = '#535e73';
        g.fillRect(r.wx + 10, r.wy + 17 + row * 14, 24, 3);
        g.fillStyle = lit ? '#ffd68c' : '#141a26';
      }
      // Вентиляция на плоской крыше
      g.fillStyle = '#1b202b';
      g.fillRect(r.rx + 18, r.ry + 14, 26, 16);
      g.fillRect(r.rx + bw - 38, r.ry + 28, 20, 14);
    } else if (def.cls === 'townhouse') {
      // ТАУНХАУС: тёплый кирпич + двускатная терракотовая крыша с коньком
      const r = drawExtrudedBox(g, bx, by, bw, bh, 38, '#5c3c36', '#7d3b32', acc);
      // Двускатный конёк крыши
      g.fillStyle = '#99493d';
      g.fillRect(r.rx, r.ry, bw, r.sh * 0.5);
      g.strokeStyle = '#c4715e'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(r.rx, r.ry + r.sh * 0.5); g.lineTo(r.rx + bw, r.ry + r.sh * 0.5); g.stroke();
      // Две секции окон и входное крыльцо
      g.fillStyle = lit ? '#ffe09e' : '#1b1d26';
      for (let col = 0; col < 4; col++) {
        g.fillRect(r.wx + 11 + col * 26, r.wy + 7, 15, 11);
        g.fillRect(r.wx + 11 + col * 26, r.wy + 22, 15, 11);
      }
    } else if (def.cls === 'loft') {
      // ЛОФТ: тёмный индустриальный кирпич + панорамные окна в пол + терраса на крыше
      const r = drawExtrudedBox(g, bx, by, bw, bh, 46, '#2d2833', '#232836', acc);
      // Панорамные окна
      g.fillStyle = lit ? 'rgba(130,205,255,0.78)' : '#111926';
      g.fillRect(r.wx + 10, r.wy + 8, bw - 20, 30);
      g.strokeStyle = '#191d26'; g.lineWidth = 2;
      for (let mx = r.wx + 32; mx < r.wx + bw - 14; mx += 22) {
        g.beginPath(); g.moveTo(mx, r.wy + 8); g.lineTo(mx, r.wy + 38); g.stroke();
      }
      // Деревянная терраса с креслами на крыше
      g.fillStyle = '#523b2c';
      g.fillRect(r.rx + 12, r.ry + 10, bw - 24, r.sh - 20);
      g.fillStyle = '#e5a443';
      g.fillRect(r.rx + 22, r.ry + 18, 22, 10);
    } else if (def.cls === 'cottage') {
      // КОТТЕДЖ: светлый фасад, вальмовая сине-серая крыша, зелёный сад и беседка
      const r = drawExtrudedBox(g, bx, by, bw, bh, 40, '#c8c3b8', '#334861', acc);
      // Вальмовая многоскатная крыша
      g.fillStyle = '#415c7a';
      g.beginPath(); g.moveTo(r.rx, r.ry); g.lineTo(r.rx + bw, r.ry); g.lineTo(r.rx + bw - 20, r.ry + r.sh * 0.5); g.lineTo(r.rx + 20, r.ry + r.sh * 0.5); g.closePath(); g.fill();
      g.strokeStyle = '#7395ba'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(r.rx + 20, r.ry + r.sh * 0.5); g.lineTo(r.rx + bw - 20, r.ry + r.sh * 0.5); g.stroke();
      // Большие тёплые окна
      g.fillStyle = lit ? '#ffdf96' : '#263242';
      for (let col = 0; col < 3; col++) {
        g.fillRect(r.wx + 14 + col * 38, r.wy + 10, 24, 22);
      }
    } else if (def.cls === 'penthouse') {
      // ПЕНТХАУС-БАШНЯ: высокая стеклянная башня + неоновая корона + вертолётная площадка «H»!
      const r = drawExtrudedBox(g, bx, by, bw, bh, 92, '#1c324a', '#162438', '#4da3ff');
      // Стеклянный фасад с сияющими этажами
      for (let fl = 0; fl < 6; fl++) {
        g.fillStyle = lit ? (fl % 2 === 0 ? 'rgba(130,210,255,0.72)' : 'rgba(255,214,132,0.75)') : 'rgba(30,52,78,0.65)';
        g.fillRect(r.wx + 8, r.wy + 8 + fl * 13, bw - 16, 7);
      }
      // Неоновая обводка крыши и площадка H
      g.strokeStyle = '#4da3ff'; g.lineWidth = 2.2;
      g.strokeRect(r.rx + 4, r.ry + 4, bw - 8, r.sh - 8);
      g.strokeStyle = '#e5a443'; g.lineWidth = 2;
      g.beginPath(); g.arc(r.rx + bw * 0.5, r.ry + r.sh * 0.5, 22, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#e5a443'; g.font = '800 18px "JetBrains Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('H', r.rx + bw * 0.5, r.ry + r.sh * 0.5 + 1);
    } else {
      // ОСОБНЯК СИНДИКАТА: широкая двухкрылая вилла + ПОДВЕЧЕННЫЙ БАССЕЙН во дворе + колонны!
      const poolY = isSouth ? (by + bh + 12) : (yy + 10);
      const pPool = toScr(bx + 18, poolY);
      // Бирюзовый бассейн с бликом воды
      g.fillStyle = '#1ea8cc';
      rrect(g, pPool.x, pPool.y, 114, 42, 7); g.fill();
      g.strokeStyle = '#8ef0ff'; g.lineWidth = 2; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(pPool.x + 10, pPool.y + 8, 42, 6);

      const r = drawExtrudedBox(g, bx, by, bw, bh, 56, '#dad5cc', '#273447', '#e5a443');
      // Панорамный балкон и золотые колонны
      g.fillStyle = lit ? '#ffe29c' : '#1f2b3d';
      g.fillRect(r.wx + 16, r.wy + 12, bw - 32, 34);
      g.fillStyle = '#f2ede4';
      for (let cx2 = r.wx + 14; cx2 <= r.wx + bw - 18; cx2 += 34) {
        g.fillRect(cx2, r.wy + 8, 6, 46);
      }
      // Надстройка второго уровня на крыше
      g.fillStyle = '#364861';
      g.fillRect(r.rx + 26, r.ry + 14, bw - 52, r.sh - 28);
      g.strokeStyle = '#e5a443'; g.lineWidth = 1.6;
      g.strokeRect(r.rx + 26, r.ry + 14, bw - 52, r.sh - 28);
    }

    // 3. ОТДЕЛЬНЫЙ ГАРАЖ НА УЧАСТКЕ (С ВОРОТАМИ)
    const gr = drawExtrudedBox(g, garX, garY, garW, garH, 24, '#2d3648', '#1e2533', own.isMain ? '#3cc47c' : '#4a5875');
    // Секционные ворота гаража
    g.fillStyle = own.isMain ? '#265c42' : '#414d66';
    g.fillRect(gr.wx + 10, gr.wy + 6, garW - 20, 18);
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1;
    for (let gy = gr.wy + 10; gy < gr.wy + 24; gy += 4) {
      g.beginPath(); g.moveTo(gr.wx + 10, gy); g.lineTo(gr.wx + garW - 10, gy); g.stroke();
    }

    // 4. АККУРАТНАЯ МЕТКА ТОЛЬКО ДЛЯ СВОЕГО ДОМА (никакого спама цифр на все дома!)
    if (own.isMain) {
      const mh = toScr(pl.houseDoorX, pl.houseDoorY);
      g.strokeStyle = '#3cc47c'; g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(mh.x, mh.y, 20, 14, 0, 0, Math.PI * 2); g.stroke();

      const mg = toScr(pl.garDoorX, pl.garDoorY);
      g.strokeStyle = '#e5a443'; g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(mg.x, mg.y, 20, 14, 0, 0, Math.PI * 2); g.stroke();

      // Аккуратный бейдж «МОЙ ДОМ» над крышей только своего дома
      const pTop = toScr(bx + bw * 0.5, by, 72);
      g.fillStyle = 'rgba(14,34,24,0.92)';
      rrect(g, pTop.x - 48, pTop.y - 12, 96, 22, 6); g.fill();
      g.strokeStyle = '#3cc47c'; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = '#9ef5c6'; g.font = '700 11px "JetBrains Mono",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('МОЙ ДОМ', pTop.x, pTop.y - 1);
    } else if (own.state === 'owned') {
      const pTop = toScr(bx + bw * 0.5, by, 58);
      const tag = own.ownerClan ? `[${own.ownerClan}] ${own.ownerNick}` : own.ownerNick;
      g.font = '700 10px "Inter",sans-serif';
      const tw = Math.min(130, g.measureText(tag).width + 16);
      g.fillStyle = 'rgba(12,18,30,0.88)';
      rrect(g, pTop.x - tw * 0.5, pTop.y - 10, tw, 20, 6); g.fill();
      g.strokeStyle = own.ownerClanCol || '#4da3ff'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = '#dbeaff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(tag.slice(0, 18), pTop.x, pTop.y);
    }
  }

  function drawWorld() {
    const cv = ST.canvas, g = ST.ctx;
    if (!cv || !g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = window.innerWidth, H = window.innerHeight;
    const tw = Math.round(W * dpr), th = Math.round(H * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    TILT = ST.photo?.active ? [0.80, 0.64, 0.94][ST.photo.tiltIdx || 0] : 0.80;
    const pz = ST.photo?.active ? (ST.photo.zoom || 1) : 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (pz !== 1) {
      g.translate(W * 0.5, H * 0.5);
      g.scale(pz, pz);
      g.translate(-W * 0.5, -H * 0.5);
    }

    const now = performance.now() * 0.001;

    // 1. Ночной газон и квартальная земля
    g.fillStyle = '#0f1b24';
    g.fillRect(0, 0, W, H);

    // 2. Асфальтовые улицы, тротуары и разметка
    for (const rd of ROADS) {
      const p = toScr(rd.x, rd.y);
      const rh = rd.h * TILT;
      if (p.x + rd.w < -60 || p.x > W + 60 || p.y + rh < -60 || p.y > H + 60) continue;
      // Тротуар
      g.fillStyle = '#2a354a';
      g.fillRect(p.x - 6, p.y - 6, rd.w + 12, rh + 12);
      // Асфальт
      g.fillStyle = '#1b2232';
      g.fillRect(p.x, p.y, rd.w, rh);
      // Разметка
      g.strokeStyle = rd.main ? 'rgba(229,164,67,0.72)' : 'rgba(185,205,235,0.28)';
      g.lineWidth = rd.main ? 2.2 : 1.4;
      g.setLineDash([18, 14]);
      g.beginPath();
      if (rd.w > rd.h) { g.moveTo(p.x, p.y + rh * 0.5); g.lineTo(p.x + rd.w, p.y + rh * 0.5); }
      else { g.moveTo(p.x + rd.w * 0.5, p.y); g.lineTo(p.x + rd.w * 0.5, p.y + rh); }
      g.stroke();
      g.setLineDash([]);
    }

    // 3. Центральный парк, дорожки, пруд и живой фонтан
    const pp = toScr(PARK.x, PARK.y);
    const pH = PARK.h * TILT;
    if (pp.x + PARK.w > -40 && pp.x < W + 40 && pp.y + pH > -40 && pp.y < H + 40) {
      g.fillStyle = '#163527';
      rrect(g, pp.x, pp.y, PARK.w, pH, 16); g.fill();
      g.strokeStyle = 'rgba(60,196,124,0.34)'; g.lineWidth = 2; g.stroke();

      // Прогулочные дорожки парка
      g.fillStyle = '#2d374a';
      g.fillRect(pp.x, pp.y + pH * 0.46, PARK.w, 16);
      g.fillRect(pp.x + PARK.w * 0.48, pp.y, 18, pH);

      // Пруд с переливающейся водой и фонтаном
      const pw = toScr(POND.x, POND.y);
      const pwh = POND.h * TILT;
      g.fillStyle = '#144c6e';
      rrect(g, pw.x, pw.y, POND.w, pwh, 36); g.fill();
      g.strokeStyle = '#4da3ff'; g.lineWidth = 2; g.stroke();
      // Круги фонтана в центре пруда
      const fx = pw.x + POND.w * 0.5, fy = pw.y + pwh * 0.5;
      const r1 = 10 + (now * 16) % 24;
      g.strokeStyle = 'rgba(175,230,255,0.55)'; g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(fx, fy, r1, r1 * 0.65, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#c8f2ff';
      g.beginPath(); g.arc(fx, fy, 4.5, 0, Math.PI * 2); g.fill();
    }

    // 4. Широкая Арка выезда «ШОССЕ -> ГЛОБАЛЬНАЯ КАРТА (2D)» на юге
    const pa = toScr(EXIT_ARCH.x - EXIT_ARCH.w * 0.5, EXIT_ARCH.y - EXIT_ARCH.h * 0.5);
    const ah = EXIT_ARCH.h * TILT;
    if (pa.x + EXIT_ARCH.w > -80 && pa.x < W + 80 && pa.y + ah > -80 && pa.y < H + 80) {
      const pulse = 0.65 + 0.35 * Math.sin(now * 3.5);
      g.fillStyle = `rgba(229,164,67,${(0.14 + pulse * 0.10).toFixed(2)})`;
      rrect(g, pa.x, pa.y, EXIT_ARCH.w, ah, 14); g.fill();
      g.strokeStyle = '#e5a443'; g.lineWidth = 2.4; g.stroke();
      g.fillStyle = '#f8e2b0'; g.font = '800 13px "JetBrains Mono",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ВЫЕЗД НА 2D-КАРТУ', pa.x + EXIT_ARCH.w * 0.5, pa.y + ah * 0.38);
      g.fillStyle = '#cfd8ea'; g.font = '500 11px "Inter",sans-serif';
      g.fillText('Сюжет, районы и гонки', pa.x + EXIT_ARCH.w * 0.5, pa.y + ah * 0.66);
    }

    // 5. Тёплые световые пятна уличных фонарей (кэш-спрайт)
    const lampSp = getWmLampSprite();
    for (const [lx, ly] of LAMPS) {
      const lp = toScr(lx, ly);
      if (lp.x < -70 || lp.x > W + 70 || lp.y < -70 || lp.y > H + 70) continue;
      g.drawImage(lampSp, lp.x - 48, lp.y - 48, 96, 96);
      g.fillStyle = '#ffe2a6'; g.beginPath(); g.arc(lp.x, lp.y - 18, 2.5, 0, Math.PI * 2); g.fill();
    }

    // 6. Сортировка по глубине Y: дома + деревья + машина игрока
    const drawItems = [];
    for (const pl of ST.plots) {
      const p = toScr(pl.cx, pl.cy);
      if (p.x < -220 || p.x > W + 220 || p.y < -220 || p.y > H + 220) continue;
      drawItems.push({ y: pl.by + pl.bh, kind: 'plot', pl });
    }
    for (const [tx, ty] of TREES) {
      const tp = toScr(tx, ty);
      if (tp.x < -40 || tp.x > W + 40 || tp.y < -40 || tp.y > H + 40) continue;
      drawItems.push({ y: ty, kind: 'tree', tx, ty });
    }
    // 2–3 дополнительные машины игрока припаркованы прямо во дворе его дома!
    const homePl = getActiveHomePlot();
    const ND = getND();
    if (homePl && ND?.S) {
      const sync = window.NDData?.syncParkedCars?.(ND.S) || { parked: [] };
      const extraCars = (sync.parked || []).filter(ci => ci !== ND.S.cur).slice(0, 3);
      const isNorth = homePl.def?.facing === 'n';
      const baseBayY = isNorth ? (homePl.by - 26) : (homePl.by + homePl.bh + 26);
      const bayOffsets = [
        { dx: -76, dy: 0, yaw: isNorth ? -Math.PI / 2 : Math.PI / 2 },
        { dx:  86, dy: 0, yaw: isNorth ? -Math.PI / 2 : Math.PI / 2 },
        { dx:  36, dy: isNorth ? -22 : 22, yaw: 0 }
      ];
      extraCars.forEach((ci, idx) => {
        const bay = bayOffsets[idx];
        if (!bay) return;
        const px = homePl.cx + bay.dx, py = baseBayY + bay.dy;
        drawItems.push({ y: py, kind: 'parked', ci, x: px, py, yaw: bay.yaw });
      });
    }

    drawItems.push({ y: ST.car.y, kind: 'car' });
    drawItems.sort((a, b) => a.y - b.y);

    for (const it of drawItems) {
      if (it.kind === 'plot') {
        drawHouseByClass(g, it.pl, getPlotOwnership(it.pl.def));
      } else if (it.kind === 'tree') {
        const tp = toScr(it.tx, it.ty);
        g.fillStyle = 'rgba(0,0,0,0.38)';
        g.beginPath(); g.ellipse(tp.x + 5, tp.y + 4, 15, 10, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#473325';
        g.fillRect(tp.x - 3, tp.y - 12, 6, 14);
        g.fillStyle = '#1f5439';
        g.beginPath(); g.arc(tp.x, tp.y - 18, 16, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#2d7550';
        g.beginPath(); g.arc(tp.x - 4, tp.y - 22, 10, 0, Math.PI * 2); g.fill();
      } else if (it.kind === 'parked') {
        drawParkedCar(g, it.ci, it.x, it.py, it.yaw);
      } else {
        drawCar(g);
      }
    }
  }

  function drawParkedCar(g, ci, wx, wy, yaw) {
    const p = toScr(wx, wy);
    const colIdx = window.ND?.st?.(ci)?.c || (ci % 10);
    const colArr = window.NDData?.COL?.[colIdx] || [210, 58, 46];
    const bodyCol = `hsl(${colArr[0]},${colArr[1]}%,${colArr[2]}%)`;
    const roofCol = `hsl(${colArr[0]},${colArr[1]}%,${Math.max(16, colArr[2] - 12)}%)`;
    const carN = window.NDData?.CARS?.[ci]?.n || 'Гараж';

    g.save();
    g.translate(p.x, p.y);
    g.rotate(yaw);
    // Разметка парковочного места
    g.strokeStyle = 'rgba(229,164,67,0.34)'; g.lineWidth = 1.4;
    g.strokeRect(-25, -14, 50, 28);
    // Тень + кузов припаркованной машины
    g.fillStyle = 'rgba(0,0,0,0.46)';
    rrect(g, -18 + 3, -9 + 3, 36, 18, 5); g.fill();
    g.fillStyle = bodyCol;
    rrect(g, -18, -9, 36, 18, 5); g.fill();
    g.fillStyle = '#0e172a';
    rrect(g, -9, -6.8, 20, 13.6, 2.5); g.fill();
    g.fillStyle = roofCol;
    rrect(g, -5, -5.8, 10, 11.6, 2); g.fill();
    g.fillStyle = '#ffebc2'; g.fillRect(15.5, -7, 2.5, 4); g.fillRect(15.5, 3, 2.5, 4);
    g.restore();

    if (!ST.photo?.active && Math.hypot(ST.car.x - wx, ST.car.y - wy) < 165) {
      g.fillStyle = 'rgba(10,14,22,0.82)';
      rrect(g, p.x - 44, p.y - 28, 88, 15, 4); g.fill();
      g.fillStyle = '#dbe5f7'; g.font = '600 9px "JetBrains Mono",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(carN).slice(0, 13), p.x, p.y - 20.5);
    }
  }

  function drawCar(g) {
    const c = ST.car;
    const p = toScr(c.x, c.y);
    const colArr = window.NDData?.COL?.[window.ND?.st?.(window.ND?.S?.cur || 0)?.c || 0] || [352, 74, 48];
    const bodyCol = `hsl(${colArr[0]},${colArr[1]}%,${colArr[2]}%)`;
    const roofCol = `hsl(${colArr[0]},${colArr[1]}%,${Math.max(18, colArr[2] - 12)}%)`;

    g.save();
    g.translate(p.x, p.y);
    g.rotate(c.yaw);

    // Мягкий свет фар
    const hlG = g.createRadialGradient(20, 0, 2, 66, 0, 74);
    hlG.addColorStop(0, 'rgba(255,244,205,0.44)');
    hlG.addColorStop(0.5, 'rgba(255,232,175,0.14)');
    hlG.addColorStop(1, 'rgba(255,232,175,0)');
    g.fillStyle = hlG;
    g.beginPath(); g.ellipse(62, 0, 56, 22, 0, 0, Math.PI * 2); g.fill();

    // Тень кузова
    g.fillStyle = 'rgba(0,0,0,0.52)';
    rrect(g, -20 + 4, -10 + 4, 40, 20, 6); g.fill();

    // Кузов
    g.fillStyle = bodyCol;
    rrect(g, -20, -10, 40, 20, 6); g.fill();
    g.fillStyle = '#0e172a';
    rrect(g, -10, -7.5, 22, 15, 3); g.fill();
    g.fillStyle = roofCol;
    rrect(g, -6, -6.5, 11, 13, 2); g.fill();
    g.fillStyle = '#fff5cf';
    g.fillRect(17, -8, 3.5, 4.5); g.fillRect(17, 3.5, 3.5, 4.5);
    g.fillStyle = (ST.ctl.brake || ST.keys.ArrowDown || ST.keys.KeyS) ? '#ff2a3c' : '#9c1c28';
    g.fillRect(-20.5, -8, 3, 5); g.fillRect(-20.5, 3, 3, 5);

    g.restore();
  }

  function frame(now) {
    if (!ST.visible) { ST.raf = 0; return; }
    ST.raf = requestAnimationFrame(frame);
    if (document.hidden) { ST.lastT = now; return; }
    const dt = Math.min(0.05, (now - ST.lastT) / 1000);
    ST.lastT = now;
    updateSimulation(dt);
    drawWorld();
  }

  function startLoop() {
    if (ST.raf) return;
    ST.lastT = performance.now();
    ST.raf = requestAnimationFrame(frame);
  }

  // =========================================================================
  // 7. ПОКАЗ / СКРЫТИЕ (ТОЛЬКО КОГДА ИГРОК В ЖИЛОМ РАЙОНЕ!)
  // =========================================================================
  function show(spawnAtHome = true) {
    ensureDom();
    if (!ST.plots.length) buildPlotsAndColliders();
    ST.visible = true;
    ST.container.classList.remove('hidden');
    window.NDMap?.setActive?.(false);
    window.NDWsSend?.({ t: 'houses_req' });

    if (spawnAtHome) {
      const hp = getActiveHomePlot();
      if (hp) {
        ST.car.x = hp.driveX;
        ST.car.y = hp.driveY;
        ST.car.yaw = 0;
        ST.car.speed = 0;
        ST.cam.x = ST.car.x;
        ST.cam.y = ST.car.y;
      }
    }
    startLoop();
  }

  function hide() {
    ST.visible = false;
    ST.ctl.left = ST.ctl.right = ST.ctl.gas = ST.ctl.brake = false;
    ST.activePlot = null;
    ST.nearTrigger = '';
    if (ST.raf) { cancelAnimationFrame(ST.raf); ST.raf = 0; }
    ST.cardEl?.classList.add('hidden');
    ST.actionBtnEl?.classList.add('hidden');
    ST.container?.classList.add('hidden');
    window.NDAudio?.stopEngine?.();
  }

  function syncWithGameMode() {
    const ND = getND(); if (!ND) return;
    const cl = document.body.classList;
    const busy = cl.contains('inrace') || cl.contains('city') || cl.contains('drift') || cl.contains('gar-open') || cl.contains('sheet-open') || window.NDDoorFlow?.isRunning?.() || window.NDPhone?.isOpen?.();
    const hs = window.NDPhone?.getHomeState?.();
    // Показываем 2.5D Жилой район СТРОГО когда hm.inDistrict === true (НЕ заменяем старую 2D-карту!)
    const shouldShow = !busy && !hs?.hm?.atHome && !!hs?.hm?.inDistrict && ND.RT?.mode === 'map';
    if (shouldShow && !ST.visible) show(false);
    else if (!shouldShow && ST.visible) hide();
  }

  function install() {
    if (!window.ND || !window.NDPhone) { setTimeout(install, 140); return; }
    if (window.NDWorldMap?._installed) return;

    ensureDom();
    buildPlotsAndColliders();
    new MutationObserver(syncWithGameMode).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    setTimeout(syncWithGameMode, 160);

    window.NDWorldMap = {
      _installed: true,
      show,
      hide,
      isVisible: () => ST.visible,
      refreshHomeMarkerPosition: () => {},
      refreshBossMarker: () => {},
      teleportToHousingDistrict: () => show(true)
    };
  }

  install();
})();
