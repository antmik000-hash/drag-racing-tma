(() => {
  'use strict';

  // Компактная, насыщенная 2.5D карта (всё рядом — 4–10 сек езды между районами, никакой пустоты!)
  const WORLD = { minX: -480, maxX: 980, minY: -380, maxY: 420 };

  // Дорожная сеть (горизонтальные и вертикальные магистрали)
  const ROADS = [
    // Горизонтальные проспекты
    { x: -420, y: 0,    w: 1340, h: 48, main: true,  name: 'Главный проспект' },
    { x: -420, y: -190, w: 560,  h: 40, main: true,  name: 'Промышленный пр.' },
    { x: -420, y: 200,  w: 560,  h: 40, main: true,  name: 'Портовая набережная' },
    // Улицы «Района домов» (сразу за Центральным мостом справа, x > 140)
    { x: 140,  y: -240, w: 780,  h: 32, main: false },
    { x: 140,  y: -120, w: 780,  h: 32, main: false },
    { x: 140,  y: 120,  w: 780,  h: 32, main: false },
    { x: 140,  y: 240,  w: 780,  h: 32, main: false },
    // Вертикальные магистрали
    { x: -340, y: -260, w: 42,   h: 530, main: true },
    { x: -110, y: -260, w: 46,   h: 530, main: true },
    { x: 110,  y: -280, w: 46,   h: 580, main: true },
    { x: 520,  y: -280, w: 40,   h: 580, main: false }
  ];

  // Парки и зелёные зоны
  const PARKS = [
    { x: -290, y: 40,   w: 135, h: 115, label: 'Сквер Центра' },
    { x: 175,  y: -48,  w: 320, h: 96,  label: 'Парковый бульвар' },
    { x: 575,  y: -48,  w: 310, h: 96,  label: 'Аллея Особняков' }
  ];

  // Городские 2.5D-кварталы (плотная застройка Центра, Промзоны и Порта)
  const CITY_BUILDINGS = [
    // Центр (вокруг старта)
    { x: -290, y: -145, w: 120, h: 95,  zH: 38, wall: '#202b40', roof: '#161e2e', win: '#ffd285' },
    { x: -60,  y: -145, w: 125, h: 95,  zH: 46, wall: '#262b42', roof: '#1a1e30', win: '#88c5ff' },
    { x: -60,  y: 48,   w: 125, h: 105, zH: 34, wall: '#232f44', roof: '#172030', win: '#ffd285' },
    // Промзона (север)
    { x: -290, y: -310, w: 145, h: 85,  zH: 26, wall: '#2a2630', roof: '#1e1b24', win: '#f5b963' },
    { x: -60,  y: -310, w: 130, h: 85,  zH: 30, wall: '#282a36', roof: '#1c1e28', win: '#f5b963' },
    { x: -435, y: -145, w: 72,  h: 110, zH: 24, wall: '#2a252e', roof: '#1c1820', win: '#ffd285' },
    // Порт (юг)
    { x: -290, y: 255,  w: 135, h: 82,  zH: 24, wall: '#1f2e3d', roof: '#15202b', win: '#7bc2ff' },
    { x: -60,  y: 255,  w: 130, h: 82,  zH: 28, wall: '#243140', roof: '#18222e', win: '#ffd285' },
    { x: -435, y: 55,   w: 72,  h: 120, zH: 32, wall: '#212b3d', roof: '#151c29', win: '#88c5ff' }
  ];

  // Подписи районов на карте
  const DISTRICT_LABELS = [
    { name: 'ЦЕНТР',        x: -110, y: 24,   col: 'rgba(229,164,67,0.34)' },
    { name: 'ПРОМЗОНА',     x: -220, y: -215, col: 'rgba(229,164,67,0.34)' },
    { name: 'ПОРТ',         x: -220, y: 224,  col: 'rgba(77,163,255,0.34)' },
    { name: 'РАЙОН ДОМОВ',  x: 420,  y: 24,   col: 'rgba(60,196,124,0.38)' }
  ];

  const ST = {
    mounted: false,
    visible: false,
    container: null,
    canvas: null,
    ctx: null,
    raf: 0,
    lastT: 0,

    // Автомобиль игрока (спавнится рядом с домом в Центре, на освещённом проспекте!)
    car: {
      x: -145, y: 24, yaw: 0,
      vx: 0, vy: 0, speed: 0,
      maxSpeed: 215,
      trail: []
    },
    cam: { x: -145, y: 24, zoom: 1.0 },
    drag: { active: false, pid: -1, sx: 0, sy: 0, worldX: 0, worldY: 0 },

    plots: [],
    worldMarkers: [],
    homeMarkerObj: null,
    activeBuyPlot: null,
    buyCardEl: null,
    markerTriggerCD: 0,

    hudSpeedEl: null,
    hudZoneEl: null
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
  // 1. СТИЛИ 2.5D КАРТЫ (0 КНОПОК, 0 ПАНЕЛЕЙ, 0 ЭМОДЗИ)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndWorldMapCss')) return;
    const st = document.createElement('style');
    st.id = 'ndWorldMapCss';
    st.textContent = `
      .nd-wmap{
        position:fixed;inset:0;z-index:44;background:#0a111f;
        overflow:hidden;touch-action:none;user-select:none;
      }
      .nd-wmap.hidden{display:none!important}
      .nd-wmap canvas{width:100%;height:100%;display:block;touch-action:none}

      /* Неинтерактивные индикаторы (pointer-events: none, кнопок нет) */
      .nd-wmap-hud{
        position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom, 0px));z-index:46;
        pointer-events:none;display:flex;flex-direction:column;gap:3px;
      }
      .nd-wmap-spd{
        font:700 20px/1 "JetBrains Mono",monospace;color:#f2f5fc;
        text-shadow:0 2px 10px rgba(0,0,0,.85);
      }
      .nd-wmap-zone{
        font:600 14px/1.2 "Inter",-apple-system,sans-serif;color:#f5d593;
        text-shadow:0 2px 8px rgba(0,0,0,.85);
      }
      .nd-wmap-tip{
        position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top, 0px));
        transform:translateX(-50%);z-index:46;pointer-events:none;
        padding:6px 12px;border-radius:10px;
        background:rgba(11,16,28,.76);border:1px solid rgba(255,255,255,.10);
        color:#c8d4e8;font:500 13px/1.2 "Inter",-apple-system,sans-serif;
        white-space:nowrap;transition:opacity .4s ease;
      }
      .nd-wmap-tip.fade{opacity:0}

      /* Мировая карточка покупки дома в «Районе домов» */
      .nd-plot-anchor{
        position:fixed;left:0;top:0;z-index:54;
        transform:translate(-50%,-100%);
        pointer-events:auto;will-change:transform,opacity;
        transition:opacity .18s ease;
      }
      .nd-plot-anchor.is-hidden{opacity:0;pointer-events:none}
      .nd-plot-card{
        width:254px;padding:13px;border-radius:14px;
        background:rgba(12,16,26,.95);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
        border:1px solid rgba(229,164,67,.58);
        box-shadow:0 16px 38px rgba(0,0,0,.76);
        display:flex;flex-direction:column;gap:8px;
        color:#f0f3fa;font:400 14px/1.35 "Inter",-apple-system,sans-serif;
      }
      .nd-plot-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .nd-plot-top b{font-size:15px;color:#fff}
      .nd-plot-tag{
        padding:3px 8px;border-radius:7px;font:600 12px/1.1 "JetBrains Mono",monospace;
        background:rgba(229,164,67,.16);border:1px solid rgba(229,164,67,.46);color:#f5d288;
      }
      .nd-plot-meta{font-size:14px;color:#a0acc4}
      .nd-plot-price{font:700 16px/1.1 "JetBrains Mono",monospace;color:#f5d288}
      .nd-plot-buy{
        min-height:44px;padding:10px 12px;border-radius:11px;
        border:1px solid #f2be6b;background:#e5a443;color:#140e05;
        font:700 14px/1.1 "Inter",-apple-system,sans-serif;cursor:pointer;
      }
      .nd-plot-buy:active{transform:scale(.97);background:#cf9033}
      .nd-plot-lock{
        padding:8px 10px;border-radius:9px;background:rgba(148,160,184,.10);
        border:1px solid #2b354b;color:#b2bdd2;font-size:13px;
      }
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // 2. ПЛАНИРОВКА 160 УЧАСТКОВ «РАЙОНА ДОМОВ» И МАРКЕРОВ
  // =========================================================================
  function computePlotCoords(plotDef) {
    // 16 колонок × 10 рядов компактно вдоль улиц «Района домов» (x: 185..920, y: -305..305)
    const col = plotDef.gx;
    const row = plotDef.gy;
    const gapX = col >= 8 ? 38 : 0;
    const rowYMap = [-295, -182, -162, -94, -74, 74, 94, 162, 182, 295];
    const x = 192 + col * 44 + gapX;
    const y = rowYMap[row] ?? (-260 + row * 58);
    const facingY = (row % 2 === 0) ? 1 : -1;
    return { x, y, facingY, driveX: x, driveY: y + facingY * 22 };
  }

  function initPlotsAndMarkers() {
    const plotDefs = getExp().DISTRICT_PLOTS || [];
    ST.plots = plotDefs.map(def => ({ def, ...computePlotCoords(def) }));

    const homePos = getActiveHomeWorldPos();
    const curBoss = window.NDStory?.getCurrentBoss?.() || (getExp().BOSSES_EXT || [])[0] || { name: 'Коршун', chapterId: 0, dist: 402 };
    ST.worldMarkers = [
      { id: 'home',     title: 'МОЙ ДОМ',                                     sub: 'Заехать домой',                                            x: homePos.x, y: homePos.y, col: '#3cc47c', r: 22 },
      { id: 'boss',     title: `БОСС: ${String(curBoss.name).toUpperCase()}`, sub: `Глава ${(curBoss.chapterId || 0) + 1} · ${curBoss.dist || 402} м`, x: -110, y: -86, col: '#d13b4c', r: 24 },
      { id: 'race',     title: 'НОЧНОЙ ЗАЕЗД',                                sub: 'Драг 402 м',                                               x: -110, y: 120, col: '#e5a443', r: 24 },
      { id: 'order',    title: 'ЗАКАЗ ГОРОДА',                                sub: 'Спецоперация',                                             x: -245, y: 220, col: '#4da3ff', r: 24 },
      { id: 'workshop', title: 'МАСТЕРСКАЯ',                                  sub: 'Промзона · Тюнинг',                                        x: -245, y: -170, col: '#e5a443', r: 24 }
    ];
    ST.homeMarkerObj = ST.worldMarkers[0];
  }

  function getActiveHomeWorldPos() {
    const hs = window.NDPhone?.getHomeState?.();
    const curId = hs?.hm?.currentId || 'apt_1';
    const found = ST.plots.find(p => p.def.id === curId);
    if (found) return { x: found.driveX, y: found.driveY, plot: found };
    return { x: -205, y: 24, plot: null };
  }

  function refreshHomeMarkerPosition() {
    if (!ST.homeMarkerObj) return;
    const pos = getActiveHomeWorldPos();
    ST.homeMarkerObj.x = pos.x;
    ST.homeMarkerObj.y = pos.y;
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
  // 3. DOM И УПРАВЛЕНИЕ ПАЛЬЦЕМ (0 КНОПОК НА КАРТЕ)
  // =========================================================================
  function ensureDom() {
    if (ST.container) return;
    injectStyles();
    const el = document.createElement('div');
    el.id = 'ndWorldMap';
    el.className = 'nd-wmap hidden';
    el.innerHTML = `
      <canvas id="ndWorldMapCv"></canvas>
      <div class="nd-wmap-tip" id="ndWmTip">Ведите пальцем по карте, чтобы ехать · Ориентиры по краям</div>
      <div class="nd-wmap-hud">
        <div class="nd-wmap-spd" id="ndWmSpd">0 км/ч</div>
        <div class="nd-wmap-zone" id="ndWmZone">Центр</div>
      </div>
      <div class="nd-plot-anchor is-hidden" id="ndPlotAnchor"></div>`;
    document.body.appendChild(el);

    ST.container = el;
    ST.canvas = el.querySelector('#ndWorldMapCv');
    ST.ctx = ST.canvas.getContext('2d');
    ST.hudSpeedEl = el.querySelector('#ndWmSpd');
    ST.hudZoneEl = el.querySelector('#ndWmZone');
    ST.buyCardEl = el.querySelector('#ndPlotAnchor');

    ST.buyCardEl.addEventListener('click', e => {
      const b = e.target.closest('[data-buyplot]');
      if (!b || b.disabled) return;
      e.stopPropagation();
      window.NDAudio?.init?.();
      confirmBuyPlot(b.dataset.buyplot);
    });

    bindFingerDriving(el);
    ST.mounted = true;
  }

  // 2.5D проекция мир <-> экран (слегка сжатый Y для объёмного изометричного наклона!)
  const TILT_Y = 0.78;
  function getScale() {
    return Math.max(0.88, Math.min(1.35, Math.min(window.innerWidth, window.innerHeight) / 370)) * ST.cam.zoom;
  }
  function worldToScreen(wx, wy, zH = 0) {
    const sc = getScale();
    return {
      x: window.innerWidth * 0.5 + (wx - ST.cam.x) * sc,
      y: window.innerHeight * 0.54 + (wy - ST.cam.y) * sc * TILT_Y - zH * sc
    };
  }
  function screenToWorld(sx, sy) {
    const sc = getScale();
    return {
      x: ST.cam.x + (sx - window.innerWidth * 0.5) / sc,
      y: ST.cam.y + (sy - window.innerHeight * 0.54) / (sc * TILT_Y)
    };
  }

  function bindFingerDriving(el) {
    const fadeTip = () => document.getElementById('ndWmTip')?.classList.add('fade');

    el.addEventListener('pointerdown', e => {
      if (!ST.visible) return;
      if (e.target.closest('.nd-plot-anchor')) return;
      window.NDAudio?.init?.();
      fadeTip();
      ST.drag.active = true;
      ST.drag.pid = e.pointerId;
      ST.drag.sx = e.clientX;
      ST.drag.sy = e.clientY;
      try { el.setPointerCapture(e.pointerId); } catch {}
      const pt = screenToWorld(e.clientX, e.clientY);
      ST.drag.worldX = pt.x;
      ST.drag.worldY = pt.y;
    });

    el.addEventListener('pointermove', e => {
      if (!ST.drag.active || e.pointerId !== ST.drag.pid) return;
      ST.drag.sx = e.clientX;
      ST.drag.sy = e.clientY;
      const pt = screenToWorld(e.clientX, e.clientY);
      ST.drag.worldX = pt.x;
      ST.drag.worldY = pt.y;
    });

    const end = e => {
      if (!ST.drag.active || e.pointerId !== ST.drag.pid) return;
      ST.drag.active = false;
      ST.drag.pid = -1;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // =========================================================================
  // 4. ПОКУПКА ДОМА И СРАБАТЫВАНИЕ МАРКЕРОВ
  // =========================================================================
  function renderBuyCard(plot) {
    if (!ST.buyCardEl) return;
    if (!plot) {
      ST.buyCardEl.classList.add('is-hidden');
      ST.activeBuyPlot = null;
      return;
    }
    const ND = getND();
    const cash = ND?.S?.cash || 0;
    const def = plot.def;
    const canBuy = cash >= def.cost;

    if (ST.activeBuyPlot !== plot) {
      ST.activeBuyPlot = plot;
      ST.buyCardEl.innerHTML = `
        <div class="nd-plot-card">
          <div class="nd-plot-top">
            <b>Участок №${def.plotNo}</b>
            <span class="nd-plot-tag">${escHtml(def.clsLabel)}</span>
          </div>
          <div class="nd-plot-meta">${escHtml(def.street || 'Район домов')} · Гараж: ${def.baseSlots} мест (до ${def.maxSlots})</div>
          <div class="nd-plot-price">${fmtCash(def.cost)}</div>
          ${canBuy
            ? `<button class="nd-plot-buy" data-buyplot="${escHtml(def.id)}">Купить дом</button>`
            : `<div class="nd-plot-lock">Недостаточно средств (нужно ${fmtCash(def.cost)})</div>`}
        </div>`;
    }
    ST.buyCardEl.classList.remove('is-hidden');
    const sp = worldToScreen(plot.x, plot.y, 26);
    const cx = Math.max(134, Math.min(window.innerWidth - 134, sp.x));
    const cy = Math.max(185, Math.min(window.innerHeight - 84, sp.y - 8));
    ST.buyCardEl.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px) translate(-50%, -100%)`;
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

    renderBuyCard(null);
    window.NDAudio?.cash?.();
    ND.say(`Куплен ${plot.def.name}. Сделайте его основным в приложении «Дом».`, 2.6);
  }

  function triggerWorldMarker(marker) {
    const ND = getND(); if (!ND) return;
    ST.markerTriggerCD = 2.6;
    ST.drag.active = false;
    ST.car.vx *= 0.1; ST.car.vy *= 0.1;

    if (marker.id === 'home') {
      hide();
      window.NDPhone?.setAtHome?.(true);
      return;
    }
    if (marker.id === 'workshop') {
      hide();
      const hs = window.NDPhone?.getHomeState?.();
      if (hs?.hm) { hs.hm.atHome = false; hs.hm.atWorkshop = true; ND.save(); }
      ND.enterGarage?.();
      setTimeout(() => {
        if (ND.RT) ND.RT.sheet = 'workshop';
        document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
        ND.ui?.();
      }, 80);
      return;
    }
    if (marker.id === 'boss') {
      hide();
      const boss = window.NDStory?.getCurrentBoss?.() || (getExp().BOSSES_EXT || [])[0];
      if (boss && window.NDStory?.openBossIntro) {
        window.NDStory.openBossIntro(boss.id, () => show(false));
      } else if (boss) {
        window.NDExpCore?.setActiveBoss?.(boss);
        const s = ND.stats(ND.S.cur);
        ND.startRace(null, { boss: 1, name: boss.name, car: Math.min((window.NDData?.CARS?.length || 1) - 1, 6), hp: Math.max(105, Math.round(s.hp * (boss.hpMul || 0.93))), prize: boss.rewardCash, dist: boss.dist || 402, wet: boss.wet || 0, dk: boss.dk || 0 });
      }
      return;
    }
    if (marker.id === 'race') {
      hide();
      const s = ND.stats(ND.S.cur);
      const pi = Number(s?.pi) || 110;
      const tier = pi >= 420 ? 'elite' : (pi >= 210 ? 'pro' : 'street');
      const pool = getExp().DRAG_RIVALS?.[tier] || getExp().DRAG_RIVALS?.street || [];
      const rv = pool.length ? pool[Math.floor(Math.random() * pool.length)] : { name: 'Уличный гонщик' };
      window.NDExpCore?.setActiveRival?.({ ...rv, tier });
      const hpMul = tier === 'elite' ? 0.99 : (tier === 'pro' ? 0.96 : 0.93);
      const prizeMul = tier === 'elite' ? 3.2 : (tier === 'pro' ? 1.8 : 1.0);
      ND.startRace(null, { name: rv.name, car: Math.min((window.NDData?.CARS?.length || 1) - 1, tier === 'elite' ? 9 : (tier === 'pro' ? 5 : 2)), hp: Math.max(95, Math.round(s.hp * hpMul)), prize: Math.round((ND.streetBasePrize?.(0) || 12000) * prizeMul), dist: 402, wet: 0, dk: 0 });
      return;
    }
    if (marker.id === 'order') {
      hide();
      window.NDExpCore?.startCityOperation?.('sprint');
    }
  }

  // =========================================================================
  // 5. СИМУЛЯЦИЯ И ЧЁТКИЙ 2.5D РЕНДЕР (ОБЪЁМНЫЕ ЗДАНИЯ, ДОРОГИ, МАЯКИ, РАДАР)
  // =========================================================================
  function getZoneName(x, y) {
    if (x > 135) return 'Район домов';
    if (y < -125) return 'Промзона';
    if (y > 145) return 'Порт';
    return 'Центр';
  }

  function updateSimulation(dt) {
    const c = ST.car;
    if (ST.markerTriggerCD > 0) ST.markerTriggerCD = Math.max(0, ST.markerTriggerCD - dt);

    if (ST.drag.active) {
      // Пересчитываем мировую точку под текущим положением пальца, чтобы можно было просто держать палец в стороне!
      const pt = screenToWorld(ST.drag.sx, ST.drag.sy);
      ST.drag.worldX = pt.x;
      ST.drag.worldY = pt.y;
      const dx = pt.x - c.x, dy = pt.y - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) {
        const wantYaw = Math.atan2(dy, dx);
        let dYaw = wantYaw - c.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        c.yaw += Math.max(-5.2 * dt, Math.min(5.2 * dt, dYaw));

        const accel = Math.min(1, dist / 95) * 340;
        c.vx += Math.cos(c.yaw) * accel * dt;
        c.vy += Math.sin(c.yaw) * accel * dt;
      }
    }

    const damp = Math.exp(-(ST.drag.active ? 1.5 : 3.6) * dt);
    c.vx *= damp; c.vy *= damp;
    const spd = Math.hypot(c.vx, c.vy);
    if (spd > c.maxSpeed) { const k = c.maxSpeed / spd; c.vx *= k; c.vy *= k; }
    c.speed = Math.hypot(c.vx, c.vy);

    c.x = Math.max(WORLD.minX, Math.min(WORLD.maxX, c.x + c.vx * dt));
    c.y = Math.max(WORLD.minY, Math.min(WORLD.maxY, c.y + c.vy * dt));

    // Плавная 2.5D камера с упреждением и лёгким отдалением на скорости
    const leadX = c.vx * 0.28, leadY = c.vy * 0.28;
    ST.cam.x += (c.x + leadX - ST.cam.x) * Math.min(1, dt * 6.0);
    ST.cam.y += (c.y + leadY - ST.cam.y) * Math.min(1, dt * 6.0);
    const wantZoom = 1.0 - Math.min(0.16, (c.speed / c.maxSpeed) * 0.16);
    ST.cam.zoom += (wantZoom - ST.cam.zoom) * Math.min(1, dt * 3.0);

    // Поиск ближайшего свободного участка в «Районе домов» для карточки покупки
    let nearPlot = null, bestD = 32;
    for (const pl of ST.plots) {
      const dd = Math.hypot(pl.driveX - c.x, pl.driveY - c.y);
      if (dd < bestD) {
        const own = getPlotOwnership(pl.def);
        if (own.state === 'free') { bestD = dd; nearPlot = pl; }
      }
    }
    renderBuyCard(nearPlot);

    // Срабатывание мировых маркеров
    for (const mk of ST.worldMarkers) {
      if (ST.markerTriggerCD <= 0 && Math.hypot(mk.x - c.x, mk.y - c.y) < mk.r) {
        triggerWorldMarker(mk);
        return;
      }
    }

    if (ST.hudSpeedEl) ST.hudSpeedEl.textContent = `${Math.round(c.speed * 0.85)} км/ч`;
    if (ST.hudZoneEl) ST.hudZoneEl.textContent = getZoneName(c.x, c.y);
  }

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

  // Рисует объёмное 2.5D-здание (тень + передняя стена с окнами + крыша со смещением вверх!)
  function draw25DBlock(g, x, y, w, h, zH, wallCol, roofCol, winCol, lit = true, borderCol = '') {
    const sc = getScale();
    const p0 = worldToScreen(x, y, 0);
    const sw = w * sc, sh = h * sc * TILT_Y, sH = zH * sc;
    if (p0.x + sw < -80 || p0.x > window.innerWidth + 80 || p0.y + sh < -80 || p0.y - sH > window.innerHeight + 80) return;

    // 1. Падающая тень на землю
    g.fillStyle = 'rgba(3,6,12,0.52)';
    g.fillRect(p0.x + 8 * sc, p0.y + 6 * sc, sw, sh);

    // 2. Передний фасад (высота sH)
    g.fillStyle = wallCol;
    g.fillRect(p0.x, p0.y + sh - sH, sw, sH);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(p0.x, p0.y + sh - 3, sw, 3);

    // 3. Окна на фасаде
    const cols = Math.max(2, Math.floor(sw / 14));
    const rows = Math.max(1, Math.floor(sH / 12));
    const padX = sw / (cols + 0.6);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = p0.x + 5 + c * padX;
        const wy = p0.y + sh - sH + 5 + r * 10;
        if (wy + 5 > p0.y + sh - 3) continue;
        const isOn = lit && (((r * 3 + c * 5 + Math.round(x)) & 3) !== 0);
        g.fillStyle = isOn ? winCol : 'rgba(10,14,24,0.75)';
        g.fillRect(wx, wy, Math.min(7, padX * 0.55), 5.5);
      }
    }

    // 4. Крыша со смещением вверх на sH (настоящий 2.5D объём!)
    g.fillStyle = roofCol;
    g.fillRect(p0.x, p0.y - sH, sw, sh);
    g.strokeStyle = borderCol || 'rgba(180,205,245,0.16)';
    g.lineWidth = borderCol ? 1.8 : 1.1;
    g.strokeRect(p0.x, p0.y - sH, sw, sh);
    // Внутренний парапет крыши
    if (sw > 24 && sh > 18) {
      g.strokeStyle = 'rgba(255,255,255,0.06)';
      g.lineWidth = 1;
      g.strokeRect(p0.x + 4, p0.y - sH + 4, sw - 8, sh - 8);
    }
  }

  function drawWorld() {
    const cv = ST.canvas, g = ST.ctx;
    if (!cv || !g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    const tw = Math.round(W * dpr), th = Math.round(H * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sc = getScale();
    const now = performance.now() * 0.001;

    // 1. Ночная освещённая подложка города (никакой глухой чёрной тьмы!)
    g.fillStyle = '#0e1726';
    g.fillRect(0, 0, W, H);

    // Мягкая координатная сетка кварталов для ощущения движения
    g.strokeStyle = 'rgba(120,155,210,0.05)';
    g.lineWidth = 1;
    const gridStep = 60;
    const gx0 = Math.floor((ST.cam.x - W / sc) / gridStep) * gridStep;
    const gx1 = ST.cam.x + W / sc;
    const gy0 = Math.floor((ST.cam.y - H / (sc * TILT_Y)) / gridStep) * gridStep;
    const gy1 = ST.cam.y + H / (sc * TILT_Y);
    g.beginPath();
    for (let x = gx0; x <= gx1; x += gridStep) { const p = worldToScreen(x, 0); g.moveTo(p.x, 0); g.lineTo(p.x, H); }
    for (let y = gy0; y <= gy1; y += gridStep) { const p = worldToScreen(0, y); g.moveTo(0, p.y); g.lineTo(W, p.y); }
    g.stroke();

    // 2. Парки и аллеи
    for (const pk of PARKS) {
      const p = worldToScreen(pk.x, pk.y);
      const pw = pk.w * sc, ph = pk.h * sc * TILT_Y;
      g.fillStyle = '#152e24';
      rrect(g, p.x, p.y, pw, ph, 10); g.fill();
      g.strokeStyle = 'rgba(60,196,124,0.28)'; g.lineWidth = 1.4; g.stroke();
      // Дорожка сквозь парк
      g.fillStyle = '#243042';
      g.fillRect(p.x, p.y + ph * 0.44, pw, ph * 0.12);
      // Деревья по краям парка
      for (let tx = pk.x + 18; tx < pk.x + pk.w - 14; tx += 36) {
        [pk.y + 16, pk.y + pk.h - 16].forEach(ty => {
          const tp = worldToScreen(tx, ty);
          g.fillStyle = 'rgba(0,0,0,0.35)';
          g.beginPath(); g.ellipse(tp.x + 3, tp.y + 3, 9 * sc, 6 * sc, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#205239';
          g.beginPath(); g.arc(tp.x, tp.y - 3 * sc, 8.5 * sc, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#2e7250';
          g.beginPath(); g.arc(tp.x - 2 * sc, tp.y - 5 * sc, 5 * sc, 0, Math.PI * 2); g.fill();
        });
      }
    }

    // 3. Дороги, тротуары и разметка
    for (const rd of ROADS) {
      const p = worldToScreen(rd.x, rd.y);
      const rw = rd.w * sc, rh = rd.h * sc * TILT_Y;
      // Тротуар
      g.fillStyle = '#263145';
      g.fillRect(p.x - 4, p.y - 4, rw + 8, rh + 8);
      // Полотно асфальта
      g.fillStyle = '#182030';
      g.fillRect(p.x, p.y, rw, rh);
      // Разметка
      g.strokeStyle = rd.main ? 'rgba(229,164,67,0.72)' : 'rgba(180,200,230,0.28)';
      g.lineWidth = rd.main ? 2.0 : 1.2;
      g.setLineDash([12 * sc, 10 * sc]);
      g.beginPath();
      if (rd.w > rd.h) { g.moveTo(p.x, p.y + rh * 0.5); g.lineTo(p.x + rw, p.y + rh * 0.5); }
      else { g.moveTo(p.x + rw * 0.5, p.y); g.lineTo(p.x + rw * 0.5, p.y + rh); }
      g.stroke();
      g.setLineDash([]);
    }

    // Крупные картографические подписи районов
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const dl of DISTRICT_LABELS) {
      const p = worldToScreen(dl.x, dl.y);
      g.fillStyle = dl.col;
      g.font = `800 ${Math.round(22 * sc)}px "JetBrains Mono",monospace`;
      g.fillText(dl.name, p.x, p.y);
    }

    // 4. Видимые 2.5D участки «Района домов» (сортировка по Y для правильного перекрытия!)
    const drawList = [];
    for (const b of CITY_BUILDINGS) {
      drawList.push({ sortY: b.y + b.h, kind: 'city', b });
    }
    for (const pl of ST.plots) {
      const p = worldToScreen(pl.x, pl.y);
      if (p.x < -140 || p.x > W + 140 || p.y < -140 || p.y > H + 140) continue;
      drawList.push({ sortY: pl.y + 16, kind: 'plot', pl });
    }
    drawList.push({ sortY: ST.car.y, kind: 'car' });
    drawList.sort((a, b) => a.sortY - b.sortY);

    for (const item of drawList) {
      if (item.kind === 'city') {
        const b = item.b;
        draw25DBlock(g, b.x, b.y, b.w, b.h, b.zH, b.wall, b.roof, b.win, true);
      } else if (item.kind === 'plot') {
        const pl = item.pl;
        const own = getPlotOwnership(pl.def);
        const bw = pl.def.cls === 'mansion' ? 34 : (pl.def.cls === 'house' ? 30 : 26);
        const bh = 26;
        const bz = pl.def.cls === 'mansion' ? 22 : (pl.def.cls === 'house' ? 18 : 26);
        const wallCol = own.state === 'mine' ? '#254a3a' : (own.state === 'owned' ? '#25334d' : '#262d3d');
        const roofCol = pl.def.cls === 'mansion' ? '#263a52' : (pl.def.cls === 'house' ? '#5e313c' : '#1d2536');
        const borderCol = own.state === 'mine' ? '#3cc47c' : (own.state === 'owned' ? (own.ownerClanCol || '#4da3ff') : 'rgba(229,164,67,0.55)');

        // Подъезд к дому
        const dp = worldToScreen(pl.driveX, pl.driveY);
        g.strokeStyle = own.state === 'mine' ? 'rgba(60,196,124,0.7)' : 'rgba(229,164,67,0.35)';
        g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(dp.x, dp.y, 7 * sc, 5 * sc, 0, 0, Math.PI * 2); g.stroke();

        // 2.5D-здание дома
        draw25DBlock(g, pl.x - bw * 0.5, pl.y - bh * 0.5, bw, bh, bz, wallCol, roofCol, '#ffd285', own.state !== 'free', borderCol);

        // Чёткая табличка над домом (Свободный + цена / Ник владельца + клан / Мой дом)
        const sp = worldToScreen(pl.x, pl.y, bz + 8);
        const lbl = own.state === 'free'
          ? `№${pl.def.plotNo} · ${fmtCash(pl.def.cost)}`
          : `№${pl.def.plotNo} · ${own.ownerClan ? '[' + own.ownerClan + '] ' : ''}${own.ownerNick}`;
        g.font = '700 10.5px "Inter",sans-serif';
        const tw2 = Math.min(132, g.measureText(lbl).width + 14);
        g.fillStyle = 'rgba(10,14,22,0.90)';
        rrect(g, sp.x - tw2 * 0.5, sp.y - 16, tw2, 18, 5); g.fill();
        g.strokeStyle = borderCol; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = own.state === 'mine' ? '#8ff0ba' : (own.state === 'free' ? '#f5d593' : '#d6e6ff');
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(lbl.slice(0, 20), sp.x, sp.y - 7);
      } else {
        drawPlayerCar25D(g, sc);
      }
    }

    // 5. Световые столбы мировых маркеров (Мой дом, Босс, Ночной заезд, Заказ, Мастерская)
    for (const mk of ST.worldMarkers) {
      const p = worldToScreen(mk.x, mk.y);
      if (p.x < -120 || p.x > W + 120 || p.y < -120 || p.y > H + 120) continue;
      const pulse = 1 + Math.sin(now * 3.4) * 0.13;

      // Кольцо въезда на дороге
      g.strokeStyle = mk.col; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(p.x, p.y, mk.r * sc * pulse, mk.r * sc * TILT_Y * pulse, 0, 0, Math.PI * 2); g.stroke();

      // Световой столб вверх
      const pilH = 68 * sc;
      const pg = g.createLinearGradient(p.x, p.y - pilH, p.x, p.y);
      pg.addColorStop(0, mk.col + '00'); pg.addColorStop(1, mk.col + 'bb');
      g.fillStyle = pg;
      g.fillRect(p.x - 5 * sc, p.y - pilH, 10 * sc, pilH);

      // Вывеска маркера
      g.font = '700 11px "JetBrains Mono",monospace';
      const bw2 = Math.max(106, g.measureText(mk.title).width + 20);
      const bx = p.x - bw2 * 0.5, by = p.y - pilH - 34;
      g.fillStyle = 'rgba(10,14,24,0.94)';
      rrect(g, bx, by, bw2, 34, 8); g.fill();
      g.strokeStyle = mk.col; g.lineWidth = 1.6; g.stroke();
      g.fillStyle = '#f5f7fc'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(mk.title, p.x, by + 12);
      g.fillStyle = mk.col; g.font = '500 10px "Inter",sans-serif';
      g.fillText(mk.sub, p.x, by + 25);
    }

    // 6. КРАЕВЫЕ ОРИЕНТИРЫ (EDGE BEACONS) ДЛЯ ВСЕХ ОБЪЕКТОВ ВНЕ ЭКРАНА — ЧТОБЫ НИЧЕГО НЕ ТЕРЯТЬ!
    drawEdgeBeacons(g, W, H);

    // 7. НЕИНТЕРАКТИВНЫЙ МИНИ-РАДАР В ПРАВОМ ВЕРХНЕМ УГЛУ (ВСЯ КАРТА НА ЛАДОНИ, 0 КНОПОК!)
    drawMiniRadar(g, W);
  }

  function drawPlayerCar25D(g, sc) {
    const c = ST.car;
    const p = worldToScreen(c.x, c.y);
    const colArr = window.NDData?.COL?.[window.ND?.st?.(window.ND?.S?.cur || 0)?.c || 0] || [352, 74, 48];
    const bodyCol = `hsl(${colArr[0]},${colArr[1]}%,${colArr[2]}%)`;
    const roofCol = `hsl(${colArr[0]},${colArr[1]}%,${Math.max(18, colArr[2] - 12)}%)`;

    // Мягкий луч цели под пальцем (только пока палец на экране)
    if (ST.drag.active) {
      const tp = worldToScreen(ST.drag.worldX, ST.drag.worldY);
      g.strokeStyle = 'rgba(229,164,67,0.34)';
      g.lineWidth = 1.6;
      g.setLineDash([5, 5]);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(tp.x, tp.y); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = '#e5a443';
      g.beginPath(); g.ellipse(tp.x, tp.y, 12, 9, 0, 0, Math.PI * 2); g.stroke();
    }

    g.save();
    g.translate(p.x, p.y);
    g.rotate(c.yaw);

    // Мягкий рассеянный свет фар (без жёстких треугольников)
    const hlG = g.createRadialGradient(14 * sc, 0, 2, 48 * sc, 0, 56 * sc);
    hlG.addColorStop(0, 'rgba(255,242,202,0.40)');
    hlG.addColorStop(0.45, 'rgba(255,232,175,0.14)');
    hlG.addColorStop(1, 'rgba(255,232,175,0)');
    g.fillStyle = hlG;
    g.beginPath(); g.ellipse(46 * sc, 0, 44 * sc, 18 * sc, 0, 0, Math.PI * 2); g.fill();

    // Тень + мягкий неон днища
    const neoG = g.createRadialGradient(0, 0, 4, 0, 0, 22 * sc);
    neoG.addColorStop(0, 'rgba(77,163,255,0.32)'); neoG.addColorStop(1, 'rgba(77,163,255,0)');
    g.fillStyle = neoG; g.beginPath(); g.arc(0, 0, 22 * sc, 0, Math.PI * 2); g.fill();

    const L = 30 * sc, Wd = 15 * sc;
    g.fillStyle = 'rgba(0,0,0,0.55)';
    rrect(g, -L * 0.5 + 3, -Wd * 0.5 + 3, L, Wd, 4 * sc); g.fill();

    // Кузов 2.5D
    g.fillStyle = bodyCol;
    rrect(g, -L * 0.5, -Wd * 0.5, L, Wd, 4.5 * sc); g.fill();
    // Лобовое и заднее стекло
    g.fillStyle = '#0e172a';
    rrect(g, -L * 0.24, -Wd * 0.38, L * 0.54, Wd * 0.76, 2.5 * sc); g.fill();
    // Крыша
    g.fillStyle = roofCol;
    rrect(g, -L * 0.14, -Wd * 0.34, L * 0.28, Wd * 0.68, 2 * sc); g.fill();
    // Фары и стопы
    g.fillStyle = '#fff5cf';
    g.fillRect(L * 0.43, -Wd * 0.40, 3 * sc, 3.6 * sc);
    g.fillRect(L * 0.43,  Wd * 0.16, 3 * sc, 3.6 * sc);
    g.fillStyle = '#e63344';
    g.fillRect(-L * 0.51, -Wd * 0.40, 2.5 * sc, 3.8 * sc);
    g.fillRect(-L * 0.51,  Wd * 0.15, 2.5 * sc, 3.8 * sc);

    g.restore();
  }

  function drawEdgeBeacons(g, W, H) {
    const padX = 56, padY = 66;
    const targets = [
      ...ST.worldMarkers.map(m => ({ title: m.id === 'home' ? 'ДОМ' : (m.id === 'boss' ? 'БОСС' : (m.id === 'workshop' ? 'МАСТЕРСКАЯ' : (m.id === 'race' ? 'ЗАЕЗД' : 'ЗАКАЗ'))), x: m.x, y: m.y, col: m.col })),
      { title: 'РАЙОН ДОМОВ', x: 260, y: 0, col: '#3cc47c' }
    ];

    for (const tg of targets) {
      const sp = worldToScreen(tg.x, tg.y);
      if (sp.x >= 32 && sp.x <= W - 32 && sp.y >= 38 && sp.y <= H - 38) continue;

      const cx = W * 0.5, cy = H * 0.52;
      const dx = sp.x - cx, dy = sp.y - cy;
      const ang = Math.atan2(dy, dx);
      const maxX = W * 0.5 - padX, maxY = H * 0.5 - padY;
      const tScale = Math.min(Math.abs(maxX / (Math.cos(ang) || 1e-4)), Math.abs(maxY / (Math.sin(ang) || 1e-4)));
      const bx = Math.max(58, Math.min(W - 58, cx + Math.cos(ang) * tScale));
      const by = Math.max(56, Math.min(H - 68, cy + Math.sin(ang) * tScale));
      const distM = Math.round(Math.hypot(tg.x - ST.car.x, tg.y - ST.car.y));

      // Ненавязчивая метка направления по краю экрана (pointer-events: none)
      const label = `${tg.title} · ${distM}м`;
      g.font = '700 10px "JetBrains Mono",monospace';
      const lw = g.measureText(label).width + 16;
      g.fillStyle = 'rgba(10,15,25,0.86)';
      rrect(g, bx - lw * 0.5, by - 11, lw, 22, 7); g.fill();
      g.strokeStyle = tg.col; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = '#eef4ff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, bx, by);
    }
  }

  function drawMiniRadar(g, W) {
    const rw = 128, rh = 82;
    const rx = W - rw - 14, ry = 50;
    const mapX = wx => rx + ((wx - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * rw;
    const mapY = wy => ry + ((wy - WORLD.minY) / (WORLD.maxY - WORLD.minY)) * rh;

    g.save();
    g.fillStyle = 'rgba(9,13,22,0.86)';
    rrect(g, rx, ry, rw, rh, 10); g.fill();
    g.strokeStyle = 'rgba(140,170,220,0.28)'; g.lineWidth = 1.2; g.stroke();
    g.clip();

    // Дороги на радаре
    g.fillStyle = 'rgba(155,180,220,0.28)';
    for (const rd of ROADS) {
      g.fillRect(mapX(rd.x), mapY(rd.y), Math.max(1.5, (rd.w / (WORLD.maxX - WORLD.minX)) * rw), Math.max(1.5, (rd.h / (WORLD.maxY - WORLD.minY)) * rh));
    }

    // Зона Района домов справа
    g.fillStyle = 'rgba(60,196,124,0.14)';
    g.fillRect(mapX(155), mapY(-310), mapX(950) - mapX(155), mapY(310) - mapY(-310));

    // Маркеры на радаре
    for (const mk of ST.worldMarkers) {
      g.fillStyle = mk.col;
      g.beginPath(); g.arc(mapX(mk.x), mapY(mk.y), 3.4, 0, Math.PI * 2); g.fill();
    }

    // Игрок на радаре
    const px = mapX(ST.car.x), py = mapY(ST.car.y);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(px, py, 3.2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#e5a443'; g.lineWidth = 1.4; g.stroke();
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
  // 6. ПОКАЗ / СКРЫТИЕ И СИНХРОНИЗАЦИЯ
  // =========================================================================
  function show(spawnAtHome = true) {
    ensureDom();
    initPlotsAndMarkers();
    ST.visible = true;
    ST.markerTriggerCD = 1.8;
    ST.container.classList.remove('hidden');
    window.NDMap?.setActive?.(false);
    window.NDWsSend?.({ t: 'houses_req' });

    if (spawnAtHome) {
      const hp = getActiveHomeWorldPos();
      ST.car.x = hp.x + 36;
      ST.car.y = hp.y;
      ST.car.vx = 0; ST.car.vy = 0; ST.car.yaw = 0;
      ST.cam.x = ST.car.x; ST.cam.y = ST.car.y;
    }
    refreshHomeMarkerPosition();
    startLoop();
  }

  function hide() {
    ST.visible = false;
    ST.drag.active = false;
    if (ST.raf) { cancelAnimationFrame(ST.raf); ST.raf = 0; }
    renderBuyCard(null);
    ST.container?.classList.add('hidden');
  }

  function syncWithGameMode() {
    const ND = getND(); if (!ND) return;
    const cl = document.body.classList;
    const busy = cl.contains('inrace') || cl.contains('city') || cl.contains('drift') || cl.contains('gar-open') || cl.contains('sheet-open') || window.NDDoorFlow?.isRunning?.() || window.NDPhone?.isOpen?.();
    const hs = window.NDPhone?.getHomeState?.();
    const shouldShow = !busy && !hs?.hm?.atHome && ND.RT?.mode === 'map';
    if (shouldShow && !ST.visible) show(false);
    else if (!shouldShow && ST.visible) hide();
  }

  function install() {
    if (!window.ND || !window.NDPhone) { setTimeout(install, 140); return; }
    if (window.NDWorldMap?._installed) return;

    ensureDom();
    initPlotsAndMarkers();
    new MutationObserver(syncWithGameMode).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    window.NDWsOn?.(msg => {
      if (!msg) return;
      if (msg.t === 'house_buy_err' && msg.reason) getND()?.say?.(msg.reason, 2.2);
    });

    setTimeout(syncWithGameMode, 160);

    window.NDWorldMap = {
      _installed: true,
      show,
      hide,
      isVisible: () => ST.visible,
      refreshHomeMarkerPosition,
      refreshBossMarker: () => initPlotsAndMarkers(),
      teleportToHousingDistrict: () => { ST.car.x = 240; ST.car.y = 0; ST.car.vx = 0; ST.car.vy = 0; }
    };
  }

  install();
})();
