(() => {
  'use strict';

  const ESM_THREE = 'https://esm.sh/three@0.164.1';
  async function loadThreeBundle() {
    let THREE = null;
    try {
      THREE = await import(ESM_THREE);
    } catch {
      try {
        THREE = await import('https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js');
      } catch {
        return null;
      }
    }
    const opt = async path => {
      try { return await import(`${ESM_THREE}/${path}`); } catch { return {}; }
    };
    const [gl, dr, rg, ec, rp, ub, op] = await Promise.all([
      opt('examples/jsm/loaders/GLTFLoader.js'),
      opt('examples/jsm/loaders/DRACOLoader.js'),
      opt('examples/jsm/loaders/RGBELoader.js'),
      opt('examples/jsm/postprocessing/EffectComposer.js'),
      opt('examples/jsm/postprocessing/RenderPass.js'),
      opt('examples/jsm/postprocessing/UnrealBloomPass.js'),
      opt('examples/jsm/postprocessing/OutputPass.js')
    ]);
    return {
      THREE,
      GLTFLoader: gl.GLTFLoader || null,
      DRACOLoader: dr.DRACOLoader || null,
      RGBELoader: rg.RGBELoader || null,
      EffectComposer: ec.EffectComposer || null,
      RenderPass: rp.RenderPass || null,
      UnrealBloomPass: ub.UnrealBloomPass || null,
      OutputPass: op.OutputPass || null
    };
  }
  const DRACO_CDN = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

  const ASSETS = {
    hdri: 'assets/home/env/dikhololo_night_1k.hdr',
    textures: {
      asphalt: { d: 'assets/home/textures/asphalt_02_diff_1k.webp', n: 'assets/home/textures/asphalt_02_nor_gl_1k.webp', r: 'assets/home/textures/asphalt_02_rough_1k.webp' },
      grass:   { d: 'assets/world/textures/park_grass_diff_1k.webp', n: 'assets/world/textures/park_grass_nor_gl_1k.webp' }
    },
    models: {
      house_apt:     'assets/world/house_apt.glb',
      house_mid:     'assets/world/house_mid.glb',
      house_mansion: 'assets/world/house_mansion.glb',
      city_block:    'assets/world/city_block.glb',
      street_tree:   'assets/world/street_tree.glb',
      street_lamp:   'assets/home/street_lamp.glb',
      player_car:    'assets/world/player_car.glb'
    }
  };

  // Координаты главных локаций и Района домов (метры, X — восток, Z — юг)
  const ZONES = {
    center:    { name: 'Центр',        x: -110, z: 40,   r: 95 },
    workshop:  { name: 'Промзона',     x: -170, z: -120, r: 85 },
    docks:     { name: 'Порт',         x: -140, z: 170,  r: 85 },
    housing:   { name: 'Район домов',  x: 160,  z: 0,    r: 220 }
  };

  const ST = {
    mounted: false,
    visible: false,
    booting: false,
    ready: false,
    quality: 'med',
    THREE: null,
    renderer: null,
    composer: null,
    scene: null,
    camera: null,
    clock: null,
    raf: 0,
    container: null,
    canvas: null,
    fbCanvas: null,
    fbCtx: null,
    usingFallback: false,
    missingAssets: [],
    templates: {},

    // Автомобиль игрока на глобальной карте (управление строго пальцем)
    car: {
      x: -60, z: 54, yaw: 0,
      vx: 0, vz: 0, speed: 0,
      maxSpeed: 36, steer: 0,
      root: null,
      spriteMesh: null,
      hlBeam: null,
      hlSpot: null,
      neonGlow: null,
      brakeGlow: null
    },
    drag: { active: false, pid: -1, worldX: 0, worldZ: 0 },
    raycaster: null,
    groundPlane: null,

    // Участки «Района домов» (до 500 домов с spatial culling / LOD)
    plots: [],          // { def, x, z, driveX, driveZ, facingZ, group, stateKey, glbAttached, signSprite, winMesh, glowRing }
    activeBuyPlot: null,
    buyCardEl: null,
    markerTriggerCD: 0,

    // Мировые маркеры (Босс, Заезд, Заказ, Мастерская, Мой дом)
    worldMarkers: [],
    homeMarkerObj: null,

    // Индикаторы (строго НЕ кликабельные, pointer-events: none)
    hudSpeedEl: null,
    hudZoneEl: null,
    hudHomeArrowEl: null,

    fpsFrames: 0,
    fpsAccum: 0,
    lowFpsStreak: 0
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
  // 1. СТИЛИ ГЛОБАЛЬНОЙ КАРТЫ (0 КНОПОК, 0 ПАНЕЛЕЙ, 0 ЭМОДЗИ)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndWorldMapCss')) return;
    const st = document.createElement('style');
    st.id = 'ndWorldMapCss';
    st.textContent = `
      .nd-wmap{
        position:fixed;inset:0;z-index:44;background:#050811;
        overflow:hidden;touch-action:none;user-select:none;
      }
      .nd-wmap.hidden{display:none!important}
      .nd-wmap canvas{width:100%;height:100%;display:block;touch-action:none}

      /* Виньетка поверх карты (запасной шейдер-слой для всех телефонов) */
      .nd-wmap-vig{
        position:fixed;inset:0;z-index:45;pointer-events:none;
        background:radial-gradient(78% 72% at 50% 50%, rgba(0,0,0,0) 56%, rgba(4,6,12,.72) 100%);
      }

      /* Ненавязчивые неинтерактивные индикаторы (pointer-events: none, кнопок нет) */
      .nd-wmap-hud{
        position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom, 0px));z-index:46;
        pointer-events:none;display:flex;flex-direction:column;gap:4px;
      }
      .nd-wmap-spd{
        font:600 18px/1 "JetBrains Mono",monospace;color:rgba(240,243,250,.88);
        text-shadow:0 2px 10px rgba(0,0,0,.78);
      }
      .nd-wmap-zone{
        font:500 14px/1.2 "Inter",-apple-system,sans-serif;color:rgba(205,216,236,.78);
        text-shadow:0 2px 8px rgba(0,0,0,.8);
      }
      .nd-wmap-home-hint{
        position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom, 0px));z-index:46;
        pointer-events:none;display:flex;align-items:center;gap:8px;
        padding:6px 11px;border-radius:10px;
        background:rgba(10,15,24,.64);border:1px solid rgba(60,196,124,.34);
        color:rgba(196,245,218,.88);font:500 13px/1 "JetBrains Mono",monospace;
      }
      .nd-wmap-home-hint.hidden{display:none!important}
      .nd-wmap-home-hint svg{width:16px;height:16px;stroke:#3cc47c;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .12s linear}

      /* Мировая карточка покупки дома — появляется в 3D-мире рядом со свободным домом */
      .nd-plot-anchor{
        position:fixed;left:0;top:0;z-index:54;
        transform:translate(-50%,-100%);
        pointer-events:auto;will-change:transform,opacity;
        transition:opacity .2s ease;
      }
      .nd-plot-anchor.is-hidden{opacity:0;pointer-events:none}
      .nd-plot-card{
        width:254px;padding:13px;border-radius:14px;
        background:rgba(12,16,26,.94);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
        border:1px solid rgba(229,164,67,.56);
        box-shadow:0 16px 38px rgba(0,0,0,.74);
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
  // 2. ПРОЦЕДУРНЫЕ PBR-ТЕКСТУРЫ ДОРОГИ, ПЛАШКИ ДОМОВ И СВЕТОВЫХ СТОЛБОВ
  // =========================================================================
  function makeNormalFromHeight(THREE, cn, strength = 2.0) {
    const w = cn.width, h = cn.height;
    const d = cn.getContext('2d').getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const ox = out.getContext('2d'), oImg = ox.createImageData(w, h), od = oImg.data;
    const s = (x, y) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (s(x + 1, y) - s(x - 1, y)) * strength;
        const dy = (s(x, y + 1) - s(x, y - 1)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * w + x) * 4;
        od[i] = Math.round(((-dx / l) * 0.5 + 0.5) * 255);
        od[i + 1] = Math.round(((-dy / l) * 0.5 + 0.5) * 255);
        od[i + 2] = Math.round(((1 / l) * 0.5 + 0.5) * 255);
        od[i + 3] = 255;
      }
    }
    ox.putImageData(oImg, 0, 0);
    const tex = new THREE.CanvasTexture(out);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeWetRoadPbr(THREE, sz = 512) {
    const cd = document.createElement('canvas'), ch = document.createElement('canvas'), cr = document.createElement('canvas');
    cd.width = cd.height = ch.width = ch.height = cr.width = cr.height = sz;
    const xd = cd.getContext('2d'), xh = ch.getContext('2d'), xr = cr.getContext('2d');
    xd.fillStyle = '#242c3d'; xd.fillRect(0, 0, sz, sz);
    xh.fillStyle = '#808080'; xh.fillRect(0, 0, sz, sz);
    xr.fillStyle = '#b6b6b6'; xr.fillRect(0, 0, sz, sz);

    for (let i = 0; i < sz * 14; i++) {
      const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * sz;
      const py = Math.abs((Math.sin(i * 78.233) * 24634.6345) % 1) * sz;
      xd.fillStyle = i % 3 ? 'rgba(6,8,12,0.3)' : 'rgba(180,198,225,0.06)';
      xd.fillRect(px, py, 2, 2);
      xh.fillStyle = i % 2 ? 'rgba(205,205,205,0.26)' : 'rgba(42,42,42,0.26)';
      xh.fillRect(px, py, 2, 2);
    }
    // Лужи для отражений фар и неонов
    for (let k = 0; k < 5; k++) {
      const lx = (k * 109 + 55) % sz, ly = (k * 173 + 75) % sz, r = sz * 0.15;
      const g = xr.createRadialGradient(lx, ly, r * 0.18, lx, ly, r);
      g.addColorStop(0, '#181818'); g.addColorStop(0.7, '#424242'); g.addColorStop(1, 'rgba(182,182,182,0)');
      xr.fillStyle = g; xr.beginPath(); xr.arc(lx, ly, r, 0, Math.PI * 2); xr.fill();
    }

    const map = new THREE.CanvasTexture(cd);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(22, 22);
    const normalMap = makeNormalFromHeight(THREE, ch, 2.0);
    normalMap.repeat.set(22, 22);
    const roughnessMap = new THREE.CanvasTexture(cr);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(22, 22);
    return { map, normalMap, roughnessMap };
  }

  function makeRadialTex(THREE, c0, c1) {
    const cn = document.createElement('canvas'); cn.width = cn.height = 128;
    const x = cn.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, c0); g.addColorStop(0.48, c1); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cn);
  }

  function makePillarGradTex(THREE, hexCol) {
    const cn = document.createElement('canvas'); cn.width = 64; cn.height = 256;
    const x = cn.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.45, hexCol + '55');
    g.addColorStop(1, hexCol + 'ee');
    x.fillStyle = g; x.fillRect(0, 0, 64, 256);
    return new THREE.CanvasTexture(cn);
  }

  // Чёткая векторная табличка дома / вывеска маркера в 3D-мире (без эмодзи)
  function makeSignTexture(THREE, line1, line2, borderCol, flagCol = '') {
    const cn = document.createElement('canvas');
    cn.width = 360; cn.height = 104;
    const x = cn.getContext('2d');
    x.clearRect(0, 0, 360, 104);

    // Подложка со скруглением
    const r = 16;
    x.fillStyle = 'rgba(11,15,24,0.92)';
    x.beginPath();
    x.moveTo(r, 4); x.lineTo(356 - r, 4); x.quadraticCurveTo(356, 4, 356, 4 + r);
    x.lineTo(356, 100 - r); x.quadraticCurveTo(356, 100, 356 - r, 100);
    x.lineTo(r, 100); x.quadraticCurveTo(4, 100, 4, 100 - r);
    x.lineTo(4, 4 + r); x.quadraticCurveTo(4, 4, r, 4); x.closePath();
    x.fill();
    x.strokeStyle = borderCol || '#e5a443';
    x.lineWidth = 3.2;
    x.stroke();

    // Полоса цвета клана слева, если дом куплен игроком с кланом
    if (flagCol) {
      x.fillStyle = flagCol;
      x.fillRect(10, 14, 10, 76);
    }

    const tx = flagCol ? 32 : 180;
    x.textAlign = flagCol ? 'left' : 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#f2f5fc';
    x.font = '700 26px "Inter",-apple-system,sans-serif';
    x.fillText(String(line1 || '').slice(0, 22), tx, line2 ? 38 : 54);
    if (line2) {
      x.fillStyle = borderCol || '#f5d288';
      x.font = '600 21px "JetBrains Mono",monospace';
      x.fillText(String(line2).slice(0, 26), tx, 72);
    }

    const tex = new THREE.CanvasTexture(cn);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Текстура машины игрока вид сверху-сбоку (использует чистый силуэт без примитивов, если player_car.glb не добавлен)
  function makeTopCarSpriteTex(THREE) {
    const cn = document.createElement('canvas');
    cn.width = 256; cn.height = 128;
    const x = cn.getContext('2d');
    const colArr = window.NDData?.COL?.[window.ND?.st?.(window.ND?.S?.cur || 0)?.c || 0] || [352, 74, 45];
    const bodyCol = `hsl(${colArr[0]},${colArr[1]}%,${colArr[2]}%)`;
    const hiCol   = `hsl(${colArr[0]},${Math.min(100, colArr[1] + 8)}%,${Math.min(80, colArr[2] + 16)}%)`;
    const dkCol   = `hsl(${colArr[0]},${colArr[1]}%,${Math.max(12, colArr[2] - 18)}%)`;

    // Обтекаемый корпус купе с лобовым, крышей, капотом, зеркалами и оптикой
    const bg = x.createLinearGradient(20, 20, 236, 108);
    bg.addColorStop(0, dkCol); bg.addColorStop(0.5, bodyCol); bg.addColorStop(1, hiCol);
    x.fillStyle = bg;
    x.beginPath();
    x.moveTo(24, 34); x.quadraticCurveTo(18, 64, 24, 94);
    x.lineTo(44, 104); x.lineTo(206, 104);
    x.quadraticCurveTo(238, 100, 242, 64);
    x.quadraticCurveTo(238, 28, 206, 24);
    x.lineTo(44, 24); x.closePath(); x.fill();

    // Зеркала
    x.fillStyle = bodyCol;
    x.fillRect(148, 16, 12, 10); x.fillRect(148, 102, 12, 10);

    // Остекление и салон
    const gl = x.createLinearGradient(76, 30, 178, 98);
    gl.addColorStop(0, '#09101d'); gl.addColorStop(0.5, '#192a46'); gl.addColorStop(1, '#080e1a');
    x.fillStyle = gl;
    x.beginPath();
    x.moveTo(64, 34); x.lineTo(176, 32); x.quadraticCurveTo(192, 64, 176, 96);
    x.lineTo(64, 94); x.quadraticCurveTo(54, 64, 64, 34); x.closePath(); x.fill();

    // Крыша с металлическим бликом
    x.fillStyle = bodyCol;
    x.fillRect(88, 38, 60, 52);
    x.fillStyle = 'rgba(255,255,255,0.16)';
    x.fillRect(92, 42, 46, 16);

    // Фары и задние фонари
    x.fillStyle = '#fff5cf';
    x.fillRect(228, 30, 11, 16); x.fillRect(228, 82, 11, 16);
    x.fillStyle = '#e63344';
    x.fillRect(20, 31, 7, 18); x.fillRect(20, 79, 7, 18);

    const tex = new THREE.CanvasTexture(cn);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // =========================================================================
  // 3. ГЕНЕРАЦИЯ «РАЙОНА ДОМОВ» (160 ПРОНУМЕРОВАННЫХ УЧАСТКОВ, УЛИЦЫ, ПАРКИ)
  // =========================================================================
  function computePlotCoords(plotDef) {
    // 16 колонок × 10 рядов участков с улицами и 2 центральными парковыми зонами
    const col = plotDef.gx;
    const row = plotDef.gy;
    const spacingX = 24;
    const spacingZ = 34;
    // Оставляем проспект по центру района (между col 7 и 8) и поперечный бульвар (между row 4 и 5)
    const parkGapX = col >= 8 ? 22 : 0;
    const parkGapZ = row >= 5 ? 24 : 0;
    const x = 36 + col * spacingX + parkGapX;
    const z = -168 + row * spacingZ + parkGapZ;
    // Чётные ряды выходят подъездом на юг (+Z), нечётные — на север (-Z) на общую улицу
    const facingZ = (row % 2 === 0) ? 1 : -1;
    return {
      x, z,
      facingZ,
      driveX: x,
      driveZ: z + facingZ * 10.5
    };
  }

  function getActiveHomeWorldPos() {
    const hs = window.NDPhone?.getHomeState?.();
    const curId = hs?.hm?.currentId || 'apt_1';
    const found = ST.plots.find(p => p.def.id === curId);
    if (found) return { x: found.driveX, z: found.driveZ, plot: found };
    return { x: -74, z: 54, plot: null };
  }

  // =========================================================================
  // 4. ПОСТРОЕНИЕ 3D-МИРА КАРТЫ (WEBGL2 + BLOOM + ШЕЙДЕРЫ + GLB + LOD)
  // =========================================================================
  function ensureDom() {
    if (ST.container) return;
    injectStyles();
    const el = document.createElement('div');
    el.id = 'ndWorldMap';
    el.className = 'nd-wmap hidden';
    el.innerHTML = `
      <canvas id="ndWorldMapCv"></canvas>
      <canvas id="ndWorldMapFb" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none"></canvas>
      <div class="nd-wmap-vig"></div>
      <div class="nd-wmap-hud">
        <div class="nd-wmap-spd" id="ndWmSpd">0 км/ч</div>
        <div class="nd-wmap-zone" id="ndWmZone">Центр</div>
      </div>
      <div class="nd-wmap-home-hint hidden" id="ndWmHomeHint">
        <svg id="ndWmHomeArr" viewBox="0 0 24 24"><path d="M12 4l6 14-6-3-6 3z"/></svg>
        <span id="ndWmHomeDist">Дом · 0 м</span>
      </div>
      <div class="nd-plot-anchor is-hidden" id="ndPlotAnchor"></div>`;
    document.body.appendChild(el);

    ST.container = el;
    ST.canvas = el.querySelector('#ndWorldMapCv');
    ST.fbCanvas = el.querySelector('#ndWorldMapFb');
    ST.fbCtx = ST.fbCanvas ? ST.fbCanvas.getContext('2d') : null;
    ST.hudSpeedEl = el.querySelector('#ndWmSpd');
    ST.hudZoneEl = el.querySelector('#ndWmZone');
    ST.hudHomeArrowEl = el.querySelector('#ndWmHomeHint');
    ST.buyCardEl = el.querySelector('#ndPlotAnchor');

    // Обработка подтверждения покупки дома в мировой карточке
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

  async function bootWorldThree() {
    if (ST.ready || ST.booting) return;
    ST.booting = true;
    ST.quality = window.NDHomeScene?.getQuality?.() || 'med';
    const isLow = ST.quality === 'low';
    const isHigh = ST.quality === 'high';

    const bundle = await loadThreeBundle();
    if (!bundle || !bundle.THREE) {
      ST.usingFallback = true;
      ST.booting = false;
      initFallbackPlotsAndMarkers();
      if (ST.visible) startLoop();
      return;
    }
    const { THREE, GLTFLoader, DRACOLoader, RGBELoader, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = bundle;

    ST.THREE = THREE;
    ST.clock = new THREE.Clock();
    ST.raycaster = new THREE.Raycaster();
    ST.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    const renderer = new THREE.WebGLRenderer({ canvas: ST.canvas, antialias: !isLow, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isHigh ? 2.0 : (isLow ? 1.0 : 1.5)));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isLow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    ST.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1322');
    scene.fog = new THREE.FogExp2('#0c1526', 0.0020);
    ST.scene = scene;

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const camera = new THREE.PerspectiveCamera(aspect < 0.7 ? 50 : 42, aspect, 0.5, 290);
    camera.position.set(ST.car.x, 38, ST.car.z + 32);
    camera.lookAt(ST.car.x, 0, ST.car.z);
    ST.camera = camera;

    if (!isLow && RGBELoader) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      new RGBELoader().load(ASSETS.hdri, t => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        scene.environment = pmrem.fromEquirectangular(t).texture;
        scene.environmentIntensity = 0.52;
        t.dispose(); pmrem.dispose();
      }, undefined, () => { ST.missingAssets.push(ASSETS.hdri); pmrem.dispose(); });

      if (EffectComposer && RenderPass && UnrealBloomPass && OutputPass) {
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.45, 0.65, 0.72));
      composer.addPass(new OutputPass());
      ST.composer = composer;
      }
    }

    // Ночное освещение карты (холодная луна + тёплая дымка)
    scene.add(new THREE.HemisphereLight('#8db4ec', '#2c3548', 1.48));
    const moon = new THREE.DirectionalLight('#bfd7f8', 1.55);
    moon.position.set(60, 110, 45);
    scene.add(moon);

    // Базовая земля и мокрый PBR-асфальт магистралей
    const texLoader = new THREE.TextureLoader();
    const wetRoad = makeWetRoadPbr(THREE, isLow ? 256 : 512);
    const roadMat = new THREE.MeshStandardMaterial({
      map: wetRoad.map, normalMap: wetRoad.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: wetRoad.roughnessMap, roughness: 0.48, metalness: 0.16
    });
    texLoader.load(ASSETS.textures.asphalt.d, t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 22); roadMat.map = t; roadMat.needsUpdate = true; }, undefined, () => ST.missingAssets.push(ASSETS.textures.asphalt.d));

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1150, 820),
      new THREE.MeshStandardMaterial({ color: '#14202b', roughness: 0.90, metalness: 0.04 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(110, -0.05, 0);
    scene.add(ground);

    // Главный проспект и магистрали, соединяющие Центр, Промзону, Порт и Район домов
    const addRoadStrip = (x, z, w, l, isYellow = true) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), roadMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.01, z);
      scene.add(m);
      if (isYellow) {
        const line = new THREE.Mesh(
          new THREE.PlaneGeometry(w > l ? w : 0.35, w > l ? 0.35 : l),
          new THREE.MeshBasicMaterial({ color: '#e5a443', transparent: true, opacity: 0.62 })
        );
        line.rotation.x = -Math.PI / 2;
        line.position.set(x, 0.025, z);
        scene.add(line);
      }
    };

    // Городские магистрали (западная часть)
    addRoadStrip(-110, 40, 260, 16);   // Главный проспект Центра -> вход в Район домов
    addRoadStrip(-110, -120, 220, 14); // Проезд Промзоны
    addRoadStrip(-110, 170, 220, 14);  // Проезд Порта
    addRoadStrip(-170, 25, 16, 330);   // Западная объездная
    addRoadStrip(-45, 25, 16, 350);    // Центральный проспект
    addRoadStrip(230, 0, 18, 390);     // Главный бульвар внутри Района домов

    // Поперечные улицы Района домов (покрывают все 10 рядов участков)
    for (let row = 0; row < 10; row += 2) {
      const parkGapZ = row >= 5 ? 24 : 0;
      const streetZ = -168 + row * 34 + parkGapZ + 17;
      addRoadStrip(235, streetZ, 430, 11, false);
    }

    // Две парковые зоны в центре «Района домов» с дорожками и мягкой подсветкой
    const parkMat = new THREE.MeshStandardMaterial({ color: '#13261d', roughness: 0.9 });
    const addPark = (px, pz, pw, pd) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), parkMat);
      p.rotation.x = -Math.PI / 2;
      p.position.set(px, 0.015, pz);
      scene.add(p);
      const path1 = new THREE.Mesh(new THREE.PlaneGeometry(pw, 3.2), new THREE.MeshStandardMaterial({ color: '#262d3c', roughness: 0.85 }));
      path1.rotation.x = -Math.PI / 2; path1.position.set(px, 0.022, pz);
      scene.add(path1);
    };
    addPark(230, -2, 420, 14); // Центральный парковый бульвар

    // ---------- 3D ГОРОДСКИЕ КВАРТАЛЫ, ФОНАРИ И УКАЗАТЕЛИ (ЧТОБЫ НЕ БЫЛО «ТЬМЫ») ----------
    const makeWindowFacadeTex = (lit = true, tone = '#253147') => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const gx = c.getContext('2d');
      gx.fillStyle = tone; gx.fillRect(0, 0, 128, 128);
      gx.fillStyle = 'rgba(0,0,0,0.22)'; gx.fillRect(0, 0, 128, 10);
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 4; col++) {
          const wx = 10 + col * 29, wy = 16 + r * 27;
          const isWarm = lit && ((r * 5 + col * 7) % 3 !== 0);
          gx.fillStyle = isWarm ? (((r + col) % 4 === 0) ? '#98ccff' : '#ffd285') : '#141c2c';
          gx.fillRect(wx, wy, 17, 17);
        }
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const cityWallMat1 = new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(true, '#243045'), roughness: 0.72 });
    const cityWallMat2 = new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(true, '#2c293d'), roughness: 0.72 });
    const cityRoofMat  = new THREE.MeshStandardMaterial({ color: '#1b2232', roughness: 0.85 });
    const lampGlowTex  = makeRadialTex(THREE, 'rgba(255,212,135,0.62)', 'rgba(229,164,67,0.16)');

    // Городские здания вдоль проспектов Центра, Промзоны и Порта
    const cityBlocks = [
      [-140, 12, 24, 16, 16], [-95, 12, 22, 22, 16], [-140, 68, 26, 18, 18],
      [-95, 68, 22, 14, 16],  [-20, 12, 20, 20, 16], [-20, 68, 20, 16, 16],
      [-140, -68, 28, 14, 22],[-95, -68, 24, 18, 18],[-140, 128, 26, 16, 18],
      [-95, 128, 22, 20, 16], [-20, -68, 20, 24, 18],[-20, 128, 22, 16, 18]
    ];
    cityBlocks.forEach(([bx, bz, bw, bh, bd], idx) => {
      const mWall = idx % 2 === 0 ? cityWallMat1 : cityWallMat2;
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), [mWall, mWall, cityRoofMat, cityRoofMat, mWall, mWall]);
      bMesh.position.set(bx, bh * 0.5, bz);
      scene.add(bMesh);
    });

    // Тёплые пятна уличных фонарей вдоль главного проспекта (от Центра до Района домов)
    const lampMat = new THREE.MeshBasicMaterial({ map: lampGlowTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let lx = -180; lx <= 380; lx += 32) {
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), lampMat);
      lp.rotation.x = -Math.PI / 2;
      lp.position.set(lx, 0.04, 31);
      scene.add(lp);
    }

    // Дорожный указатель в сторону «Района домов» прямо на главном проспекте
    const dirSign = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSignTexture(THREE, 'РАЙОН ДОМОВ →', '160 участков · Покупка', '#e5a443'), transparent: true, depthWrite: false }));
    dirSign.position.set(-18, 10.5, 40);
    dirSign.scale.set(13, 3.8, 1);
    scene.add(dirSign);

    // Материалы встроенных 3D-домов (свободных и с горящими окнами, автозамена на .GLB при наличии)
    const houseMats = {
      apt_free:     new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(false, '#2b3447'), roughness: 0.75 }),
      apt_lit:      new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(true,  '#323d54'), roughness: 0.72 }),
      house_free:   new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(false, '#363242'), roughness: 0.74 }),
      house_lit:    new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(true,  '#413b4f'), roughness: 0.70 }),
      mansion_free: new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(false, '#2b3847'), roughness: 0.65 }),
      mansion_lit:  new THREE.MeshStandardMaterial({ map: makeWindowFacadeTex(true,  '#36475c'), roughness: 0.62 }),
      roofApt:      new THREE.MeshStandardMaterial({ color: '#1f2636', roughness: 0.85 }),
      roofHouse:    new THREE.MeshStandardMaterial({ color: '#6b323d', roughness: 0.78 }),
      roofMansion:  new THREE.MeshStandardMaterial({ color: '#2b3e54', roughness: 0.52, metalness: 0.2 })
    };

    const buildProceduralHouse = (cls, facingZ) => {
      const hg = new THREE.Group();
      if (cls === 'mansion') {
        const main = new THREE.Mesh(new THREE.BoxGeometry(14.5, 6.2, 9.6), houseMats.mansion_free);
        main.position.set(0, 3.1, 0);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, 7.2), houseMats.mansion_free);
        wing.position.set(4.5, 2.1, facingZ * 1.4);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.55, 10.6), houseMats.roofMansion);
        roof.position.set(0, 6.45, 0);
        hg.add(main, wing, roof);
        hg.userData = { bodyMeshes: [main, wing], cls };
      } else if (cls === 'house') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(11.2, 5.2, 8.6), houseMats.house_free);
        body.position.set(0, 2.6, 0);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 3.2, 4), houseMats.roofHouse);
        roof.position.set(0, 6.8, 0);
        roof.rotation.y = Math.PI * 0.25;
        hg.add(body, roof);
        hg.userData = { bodyMeshes: [body], cls };
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(9.6, 7.6, 8.2), houseMats.apt_free);
        body.position.set(0, 3.8, 0);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.5, 8.8), houseMats.roofApt);
        roof.position.set(0, 7.85, 0);
        hg.add(body, roof);
        hg.userData = { bodyMeshes: [body], cls };
      }
      return hg;
    };

    // ---------- ПОСТРОЕНИЕ 160 УЧАСТКОВ «РАЙОНА ДОМОВ» С ПРОЕКЦИЕЙ СОСТОЯНИЙ ----------
    const plotDefs = getExp().DISTRICT_PLOTS || [];
    const padMat = new THREE.MeshStandardMaterial({ color: '#243044', roughness: 0.82, metalness: 0.05 });
    const driveMat = new THREE.MeshStandardMaterial({ color: '#313c52', roughness: 0.78 });
    const ringGeo = new THREE.RingGeometry(2.6, 3.3, 28);
    const winGlowTex = makeRadialTex(THREE, 'rgba(255,212,130,0.85)', 'rgba(229,164,67,0.22)');

    ST.plots = plotDefs.map(def => {
      const pos = computePlotCoords(def);
      const grp = new THREE.Group();
      grp.position.set(pos.x, 0, pos.z);
      grp.visible = false; // Spatial culling включает только участки в радиусе камеры!

      // Площадка участка и подъездная дорожка (архитектурная разметка участка)
      const lotW = def.cls === 'mansion' ? 19 : (def.cls === 'house' ? 16 : 13);
      const lotD = def.cls === 'mansion' ? 15 : 13;
      const foundation = new THREE.Mesh(new THREE.PlaneGeometry(lotW, lotD), padMat);
      foundation.rotation.x = -Math.PI / 2;
      foundation.position.y = 0.02;
      grp.add(foundation);

      const driveway = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 6.2), driveMat);
      driveway.rotation.x = -Math.PI / 2;
      driveway.position.set(0, 0.025, pos.facingZ * (lotD * 0.5 + 2.4));
      grp.add(driveway);

      // Тёплое свечение окон (включается, когда дом куплен!)
      const winMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(lotW * 0.9, lotD * 0.9),
        new THREE.MeshBasicMaterial({ map: winGlowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      winMesh.rotation.x = -Math.PI / 2;
      winMesh.position.y = 0.06;
      grp.add(winMesh);

      // Кольцо-подсветка въезда (зелёное для своего дома, янтарное для свободного при подъезде)
      const glowRing = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: '#3cc47c', transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
      );
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.set(0, 0.05, pos.facingZ * 10.2);
      grp.add(glowRing);

      // Входная табличка дома (создаётся/обновляется при попадании в радиус видимости)
      const signMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
      const signSprite = new THREE.Sprite(signMat);
      signSprite.position.set(0, 9.6, pos.facingZ * 3.8);
      signSprite.scale.set(9.5, 2.75, 1);
      grp.add(signSprite);

      const procHouse = buildProceduralHouse(def.cls, pos.facingZ);
      grp.add(procHouse);
      scene.add(grp);
      return { def, ...pos, group: grp, procHouse, stateKey: '', glbAttached: false, signSprite, winMesh, glowRing };
    });

    // ---------- МИРОВЫЕ МАРКЕРЫ (СВЕТОВЫЕ СТОЛБЫ + ВЫВЕСКИ, БЕЗ КНОПОК) ----------
    buildWorldMarkers(THREE, scene);

    // ---------- АВТОМОБИЛЬ ИГРОКА НА КАРТЕ (ФАРЫ + НЕОН + ТЕНЬ) ----------
    const carRoot = new THREE.Group();
    const startHome = getActiveHomeWorldPos();
    ST.car.x = startHome.x;
    ST.car.z = startHome.z;
    carRoot.position.set(ST.car.x, 0.05, ST.car.z);
    scene.add(carRoot);
    ST.car.root = carRoot;

    // Контактная тень под машиной
    const shTex = makeRadialTex(THREE, 'rgba(0,0,0,0.82)', 'rgba(0,0,0,0.34)');
    const carSh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.0), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    carSh.rotation.x = -Math.PI / 2; carSh.position.y = 0.02;
    carRoot.add(carSh);

    // Неоновая подсветка днища
    const neoTex = makeRadialTex(THREE, 'rgba(77,163,255,0.52)', 'rgba(77,163,255,0.12)');
    const carNeo = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 3.4), new THREE.MeshBasicMaterial({ map: neoTex, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending }));
    carNeo.rotation.x = -Math.PI / 2; carNeo.position.y = 0.03;
    carRoot.add(carNeo);
    ST.car.neonGlow = carNeo;

    // Спрайт машины вид сверху (заменяется на player_car.glb, если модель добавлена в assets/world/)
    const spriteMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 2.4),
      new THREE.MeshStandardMaterial({ map: makeTopCarSpriteTex(THREE), transparent: true, alphaTest: 0.05, roughness: 0.35, metalness: 0.35 })
    );
    spriteMesh.rotation.x = -Math.PI / 2;
    spriteMesh.position.y = 0.22;
    carRoot.add(spriteMesh);
    ST.car.spriteMesh = spriteMesh;

    // Мягкий полупрозрачный свет фар (две фары с плавным рассеиванием, без жёсткого треугольника)
    const beamCn = document.createElement('canvas'); beamCn.width = 256; beamCn.height = 128;
    const bx = beamCn.getContext('2d');
    const drawSoftBeam = cy => {
      bx.save();
      bx.translate(0, cy);
      const rg = bx.createRadialGradient(8, 0, 2, 118, 0, 128);
      rg.addColorStop(0, 'rgba(255,242,202,0.52)');
      rg.addColorStop(0.35, 'rgba(255,232,175,0.18)');
      rg.addColorStop(0.75, 'rgba(255,224,155,0.04)');
      rg.addColorStop(1, 'rgba(255,224,155,0)');
      bx.fillStyle = rg;
      bx.beginPath(); bx.ellipse(112, 0, 112, 34, 0, 0, Math.PI * 2); bx.fill();
      bx.restore();
    };
    drawSoftBeam(44);
    drawSoftBeam(84);
    const beamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 7.2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(beamCn), transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    beamMesh.rotation.x = -Math.PI / 2;
    beamMesh.position.set(10.2, 0.08, 0);
    carRoot.add(beamMesh);
    ST.car.hlBeam = beamMesh;

    if (!isLow) {
      const sp = new THREE.SpotLight('#ffebc0', 22, 26, Math.PI * 0.28, 0.65, 1.3);
      sp.position.set(2.2, 1.1, 0);
      sp.target.position.set(14, 0, 0);
      carRoot.add(sp, sp.target);
      ST.car.hlSpot = sp;
    }

    // ---------- ЗАГРУЗКА GLTF/GLB МОДЕЛЕЙ ДОМОВ, ДЕРЕВЬЕВ И АВТО (DRACO) ----------
    const gltf = GLTFLoader ? new GLTFLoader() : null;
    if (gltf && DRACOLoader) { const draco = new DRACOLoader(); draco.setDecoderPath(DRACO_CDN); gltf.setDRACOLoader(draco); }

    const loadTemplate = (key, url, onReady) => {
      if (!gltf) return;
      gltf.load(url, g => {
        g.scene.traverse(o => { if (o.isMesh) { o.castShadow = !isLow; o.receiveShadow = !isLow; } });
        ST.templates[key] = g.scene;
        onReady?.(g.scene);
      }, undefined, () => ST.missingAssets.push(url));
    };

    loadTemplate('house_apt', ASSETS.models.house_apt);
    loadTemplate('house_mid', ASSETS.models.house_mid);
    loadTemplate('house_mansion', ASSETS.models.house_mansion);
    loadTemplate('player_car', ASSETS.models.player_car, m => {
      const inst = m.clone();
      carRoot.add(inst);
      spriteMesh.visible = false;
    });
    const procTrees = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 0.9 });
    const leafMat  = new THREE.MeshStandardMaterial({ color: '#1e4a34', roughness: 0.85 });
    for (let tx = 44; tx <= 410; tx += 28) {
      [[-6.5, tx], [3.0, tx + 12]].forEach(([tz, px]) => {
        const tg = new THREE.Group(); tg.position.set(px, 0, tz);
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.8, 7), trunkMat); tr.position.y = 1.4;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.4, 7), leafMat); c1.position.y = 4.2;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.4, 7), leafMat); c2.position.y = 6.2;
        tg.add(tr, c1, c2);
        procTrees.add(tg);
      });
    }
    scene.add(procTrees);

    loadTemplate('street_tree', ASSETS.models.street_tree, treeModel => {
      procTrees.visible = false;
      for (let tx = 44; tx <= 410; tx += 28) {
        const t1 = treeModel.clone(); t1.position.set(tx, 0, -6.5); scene.add(t1);
        const t2 = treeModel.clone(); t2.position.set(tx + 12, 0, 3.0); scene.add(t2);
      }
    });

    ST.ready = true;
    ST.usingFallback = false;
    ST.booting = false;
    if (ST.fbCanvas) ST.fbCanvas.style.display = 'none';
    window.addEventListener('resize', onResize);
    if (ST.visible) startLoop();
  }

  // =========================================================================
  // 5. МИРОВЫЕ МАРКЕРЫ (СВЕТОВЫЕ СТОЛБЫ: БОСС, ЗАЕЗД, ЗАКАЗ, МАСТЕРСКАЯ, ДОМ)
  // =========================================================================
  function createLightPillarMarker(THREE, cfg) {
    const grp = new THREE.Group();
    grp.position.set(cfg.x, 0, cfg.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.2, 32),
      new THREE.MeshBasicMaterial({ color: cfg.col, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    grp.add(ring);

    // Световой столб (две скрещённые плоскости с градиентом — видно издалека!)
    const pilTex = makePillarGradTex(THREE, cfg.col);
    const pilMat = new THREE.MeshBasicMaterial({ map: pilTex, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 16), pilMat);
    p1.position.y = 8;
    const p2 = p1.clone();
    p2.rotation.y = Math.PI / 2;
    grp.add(p1, p2);

    // Вывеска маркера в 3D
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSignTexture(THREE, cfg.title, cfg.sub, cfg.col), transparent: true, depthWrite: false }));
    sign.position.set(0, 17.6, 0);
    sign.scale.set(11.5, 3.3, 1);
    grp.add(sign);

    return { ...cfg, group: grp, ring };
  }

  function buildWorldMarkers(THREE, scene) {
    ST.worldMarkers.forEach(m => scene.remove(m.group));
    ST.worldMarkers = [];

    const homePos = getActiveHomeWorldPos();
    const curBoss = window.NDStory?.getCurrentBoss?.() || (getExp().BOSSES_EXT || [])[0] || { name: 'Коршун', chapterId: 0, dist: 402 };
    const defs = [
      { id: 'home',     title: 'МОЙ ДОМ',                                      sub: 'Заехать домой',                                            x: homePos.x, z: homePos.z, col: '#3cc47c', r: 6.2 },
      { id: 'boss',     title: `БОСС: ${String(curBoss.name).toUpperCase()}`,  sub: `Глава ${(curBoss.chapterId || 0) + 1} · ${curBoss.dist || 402} м`, x: -118, z: -28, col: '#d13b4c', r: 6.8 },
      { id: 'race',     title: 'НОЧНОЙ ЗАЕЗД',                                 sub: 'Драг 402 м',                                               x: -102, z: 96,  col: '#e5a443', r: 6.8 },
      { id: 'order',    title: 'ЗАКАЗ ГОРОДА',                                 sub: 'Спецоперация',                                             x: -146, z: 168, col: '#4da3ff', r: 6.8 },
      { id: 'workshop', title: 'МАСТЕРСКАЯ',                                   sub: 'Тюнинг · Промзона',                                        x: -168, z: -120, col: '#e5a443', r: 7.0 }
    ];

    for (const d of defs) {
      const m = createLightPillarMarker(THREE, d);
      scene.add(m.group);
      ST.worldMarkers.push(m);
      if (d.id === 'home') ST.homeMarkerObj = m;
    }
  }

  function refreshHomeMarkerPosition() {
    if (!ST.homeMarkerObj) return;
    const pos = getActiveHomeWorldPos();
    ST.homeMarkerObj.x = pos.x;
    ST.homeMarkerObj.z = pos.z;
    if (ST.homeMarkerObj.group) ST.homeMarkerObj.group.position.set(pos.x, 0, pos.z);
  }

  // =========================================================================
  // 6. СОСТОЯНИЯ ДОМОВ (СВОБОДНЫЙ / КУПЛЕН + НИК И КЛАН / МОЙ ДОМ) И ПОКУПКА
  // =========================================================================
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

  function syncPlotVisual(plot) {
    const THREE = ST.THREE;
    if (!THREE) return;
    const own = getPlotOwnership(plot.def);
    const key = `${own.state}|${own.isMain}|${own.ownerNick}|${own.ownerClan}|${own.ownerClanCol}`;

    // Подключаем GLB-модель дома, как только она загружена (без примитивов!)
    if (!plot.glbAttached) {
      const tplKey = plot.def.cls === 'mansion' ? 'house_mansion' : (plot.def.cls === 'house' ? 'house_mid' : 'house_apt');
      const tpl = ST.templates[tplKey];
      if (tpl) {
        const inst = tpl.clone();
        inst.rotation.y = plot.facingZ > 0 ? 0 : Math.PI;
        plot.group.add(inst);
        if (plot.procHouse) plot.procHouse.visible = false;
        plot.glbAttached = true;
      }
    }

    if (plot.stateKey === key) return;
    plot.stateKey = key;

    // Переключаем свет в окнах 3D-здания (свободный — тёмные окна, купленный — горят окна)
    if (plot.procHouse && plot.procHouse.userData?.bodyMeshes) {
      const litKey = `${plot.def.cls}_${own.state === 'free' ? 'free' : 'lit'}`;
      const bMat = houseMats[litKey] || houseMats.house_free;
      plot.procHouse.userData.bodyMeshes.forEach(m => { m.material = bMat; });
    }

    // Обновляем свечение окон, подсветку подъезда и входную табличку
    plot.signSprite.material.map?.dispose?.();
    if (own.state === 'mine') {
      plot.winMesh.material.opacity = 0.82;
      plot.glowRing.material.color.set('#3cc47c');
      plot.glowRing.material.opacity = own.isMain ? 0.85 : 0.52;
      const lbl = own.ownerClan ? `[${own.ownerClan}] ${own.ownerNick}` : own.ownerNick;
      plot.signSprite.material.map = makeSignTexture(THREE, `№${plot.def.plotNo} · ${lbl}`, own.isMain ? 'МОЙ ОСНОВНОЙ ДОМ' : 'МОЙ ДОМ', '#3cc47c', own.ownerClanCol || '#3cc47c');
    } else if (own.state === 'owned') {
      plot.winMesh.material.opacity = 0.68;
      plot.glowRing.material.color.set(own.ownerClanCol || '#4da3ff');
      plot.glowRing.material.opacity = 0.34;
      const lbl = own.ownerClan ? `[${own.ownerClan}] ${own.ownerNick}` : own.ownerNick;
      plot.signSprite.material.map = makeSignTexture(THREE, `№${plot.def.plotNo} · ${lbl}`, plot.def.clsLabel, own.ownerClanCol || '#4da3ff', own.ownerClanCol || '#4da3ff');
    } else {
      plot.winMesh.material.opacity = 0;
      plot.glowRing.material.color.set('#e5a443');
      plot.glowRing.material.opacity = 0.24;
      plot.signSprite.material.map = makeSignTexture(THREE, `№${plot.def.plotNo} · Продаётся`, fmtCash(plot.def.cost), '#e5a443');
    }
    plot.signSprite.material.needsUpdate = true;
  }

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

    // Проецируем карточку рядом с домом в 3D-мире (не к низу экрана)
    let sx, sy;
    if (ST.ready && ST.THREE && ST.camera) {
      const anchor = new ST.THREE.Vector3(plot.x, 3.6, plot.z);
      anchor.project(ST.camera);
      sx = (anchor.x * 0.5 + 0.5) * window.innerWidth;
      sy = (-anchor.y * 0.5 + 0.5) * window.innerHeight;
    } else {
      const sc = Math.min(window.innerWidth, window.innerHeight) / 76;
      sx = window.innerWidth * 0.5 + (plot.x - ST.car.x) * sc;
      sy = window.innerHeight * 0.56 + (plot.z - ST.car.z) * sc - 26;
    }
    const cx = Math.max(134, Math.min(window.innerWidth - 134, sx));
    const cy = Math.max(185, Math.min(window.innerHeight - 86, sy));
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

    plot.stateKey = '';
    syncPlotVisual(plot);
    renderBuyCard(null);
    window.NDAudio?.beep?.(920, 0.18, 'triangle', 0.08);
    ND.say(`Куплен ${plot.def.name}. Сделайте его основным в приложении «Дом».`, 2.6);
  }

  // =========================================================================
  // 7. УПРАВЛЕНИЕ МАШИНОЙ ПАЛЬЦЕМ (БЕЗ КНОПОК И ДЖОЙСТИКОВ)
  // =========================================================================
  function projectFingerToGround(clientX, clientY) {
    if (ST.ready && ST.THREE && ST.camera && ST.raycaster) {
      const ndc = new ST.THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
      ST.raycaster.setFromCamera(ndc, ST.camera);
      const hit = new ST.THREE.Vector3();
      return ST.raycaster.ray.intersectPlane(ST.groundPlane, hit) ? hit : null;
    }
    // Точная 2.5D проекция в fallback-режиме (до загрузки WebGL)
    const scale = Math.min(window.innerWidth, window.innerHeight) / 76;
    return {
      x: ST.car.x + (clientX - window.innerWidth * 0.5) / Math.max(2.5, scale),
      z: ST.car.z + (clientY - window.innerHeight * 0.56) / Math.max(2.5, scale)
    };
  }

  function initFallbackPlotsAndMarkers() {
    if (!ST.plots.length) {
      ST.plots = (getExp().DISTRICT_PLOTS || []).map(def => ({ def, ...computePlotCoords(def), group: null, stateKey: '' }));
    }
    if (!ST.worldMarkers.length) {
      const homePos = getActiveHomeWorldPos();
      const curBoss = window.NDStory?.getCurrentBoss?.() || (getExp().BOSSES_EXT || [])[0] || { name: 'Коршун', chapterId: 0, dist: 402 };
      ST.worldMarkers = [
        { id: 'home',     title: 'МОЙ ДОМ',                                     sub: 'Заехать домой',                                            x: homePos.x, z: homePos.z, col: '#3cc47c', r: 6.2 },
        { id: 'boss',     title: `БОСС: ${String(curBoss.name).toUpperCase()}`, sub: `Глава ${(curBoss.chapterId || 0) + 1} · ${curBoss.dist || 402} м`, x: -118, z: -28, col: '#d13b4c', r: 6.8 },
        { id: 'race',     title: 'НОЧНОЙ ЗАЕЗД',                                sub: 'Драг 402 м',                                               x: -102, z: 96,  col: '#e5a443', r: 6.8 },
        { id: 'order',    title: 'ЗАКАЗ ГОРОДА',                                sub: 'Спецоперация',                                             x: -146, z: 168, col: '#4da3ff', r: 6.8 },
        { id: 'workshop', title: 'МАСТЕРСКАЯ',                                  sub: 'Тюнинг · Промзона',                                        x: -168, z: -120, col: '#e5a443', r: 7.0 }
      ];
      ST.homeMarkerObj = ST.worldMarkers[0];
    }
  }

  function drawFallbackMap() {
    const cv = ST.fbCanvas, g = ST.fbCtx;
    if (!cv || !g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth, h = window.innerHeight;
    const tw = Math.round(w * dpr), th = Math.round(h * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Ночная подложка города
    const bg = g.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, '#0f1c28'); bg.addColorStop(1, '#070b14');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);

    const sc = Math.min(w, h) / 76;
    const toSx = wx => w * 0.5 + (wx - ST.car.x) * sc;
    const toSy = wz => h * 0.56 + (wz - ST.car.z) * sc;

    // Парковый бульвар в Районе домов
    g.fillStyle = '#12271e';
    g.fillRect(toSx(20), toSy(-9), 420 * sc, 14 * sc);

    // Магистрали и улицы
    const drawRd = (x, z, rw, rl, yellow) => {
      g.fillStyle = '#19202e';
      g.fillRect(toSx(x - rw * 0.5), toSy(z - rl * 0.5), rw * sc, rl * sc);
      g.strokeStyle = '#2d3952'; g.lineWidth = 1.2;
      g.strokeRect(toSx(x - rw * 0.5), toSy(z - rl * 0.5), rw * sc, rl * sc);
      if (yellow) {
        g.strokeStyle = 'rgba(229,164,67,0.65)'; g.lineWidth = 1.6; g.setLineDash([8, 8]);
        g.beginPath();
        if (rw > rl) { g.moveTo(toSx(x - rw * 0.5), toSy(z)); g.lineTo(toSx(x + rw * 0.5), toSy(z)); }
        else { g.moveTo(toSx(x), toSy(z - rl * 0.5)); g.lineTo(toSx(x), toSy(z + rl * 0.5)); }
        g.stroke(); g.setLineDash([]);
      }
    };
    drawRd(-110, 40, 260, 16, true);
    drawRd(-110, -120, 220, 14, true);
    drawRd(-110, 170, 220, 14, true);
    drawRd(-170, 25, 16, 330, true);
    drawRd(-45, 25, 16, 350, true);
    drawRd(230, 0, 18, 390, true);
    for (let row = 0; row < 10; row += 2) {
      const streetZ = -168 + row * 34 + (row >= 5 ? 24 : 0) + 17;
      drawRd(235, streetZ, 430, 11, false);
    }

    // Участки Района домов (только видимые в экране)
    for (const pl of ST.plots) {
      const sx = toSx(pl.x), sy = toSy(pl.z);
      if (sx < -120 || sx > w + 120 || sy < -120 || sy > h + 120) continue;
      const own = getPlotOwnership(pl.def);
      const pw = (pl.def.cls === 'mansion' ? 18 : (pl.def.cls === 'house' ? 15 : 12)) * sc;
      const pd = 12 * sc;
      g.fillStyle = own.state === 'mine' ? '#173828' : (own.state === 'owned' ? '#1c263b' : '#1b202d');
      g.fillRect(sx - pw * 0.5, sy - pd * 0.5, pw, pd);
      g.strokeStyle = own.state === 'mine' ? '#3cc47c' : (own.state === 'owned' ? (own.ownerClanCol || '#4da3ff') : '#e5a443');
      g.lineWidth = 1.6;
      g.strokeRect(sx - pw * 0.5, sy - pd * 0.5, pw, pd);
      if (own.state !== 'free') {
        g.fillStyle = 'rgba(255,212,130,0.85)';
        g.fillRect(sx - pw * 0.28, sy - pd * 0.12, pw * 0.18, pd * 0.24);
        g.fillRect(sx + pw * 0.10, sy - pd * 0.12, pw * 0.18, pd * 0.24);
      }
      g.fillStyle = '#f0f3fa'; g.font = '700 10px "Inter",sans-serif'; g.textAlign = 'center';
      const lbl = own.state === 'free' ? `№${pl.def.plotNo} · ${fmtCash(pl.def.cost)}` : `№${pl.def.plotNo} · ${own.ownerClan ? '[' + own.ownerClan + '] ' : ''}${own.ownerNick}`;
      g.fillText(lbl, sx, sy - pd * 0.5 - 5);
    }

    // Световые столбы маркеров (Босс, Заезд, Заказ, Мастерская, Мой дом)
    const t = performance.now() * 0.001;
    for (const mk of ST.worldMarkers) {
      const sx = toSx(mk.x), sy = toSy(mk.z);
      if (sx < -100 || sx > w + 100 || sy < -100 || sy > h + 100) continue;
      const pulse = 1 + Math.sin(t * 3.2) * 0.14;
      g.strokeStyle = mk.col; g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(sx, sy, 3.8 * sc * pulse, 2.2 * sc * pulse, 0, 0, Math.PI * 2); g.stroke();
      const pg = g.createLinearGradient(sx, sy - 64, sx, sy);
      pg.addColorStop(0, mk.col + '00'); pg.addColorStop(1, mk.col + 'cc');
      g.fillStyle = pg; g.fillRect(sx - 4, sy - 64, 8, 64);
      g.fillStyle = 'rgba(10,14,22,0.92)'; g.fillRect(sx - 56, sy - 86, 112, 22);
      g.strokeStyle = mk.col; g.lineWidth = 1.3; g.strokeRect(sx - 56, sy - 86, 112, 22);
      g.fillStyle = '#f2f5fc'; g.font = '700 10px "JetBrains Mono",monospace'; g.textAlign = 'center';
      g.fillText(mk.title, sx, sy - 71);
    }

    // Машина игрока (фары + неон + силуэт)
    const cx = toSx(ST.car.x), cy = toSy(ST.car.z);
    g.save();
    g.translate(cx, cy);
    g.rotate(-ST.car.yaw);
    const hlG = g.createLinearGradient(12, 0, 96, 0);
    hlG.addColorStop(0, 'rgba(255,238,185,0.52)'); hlG.addColorStop(1, 'rgba(255,238,185,0)');
    g.fillStyle = hlG;
    g.beginPath(); g.moveTo(12, -7); g.lineTo(96, -32); g.lineTo(96, 32); g.lineTo(12, 7); g.closePath(); g.fill();
    const neoG = g.createRadialGradient(0, 0, 4, 0, 0, 26);
    neoG.addColorStop(0, 'rgba(77,163,255,0.45)'); neoG.addColorStop(1, 'rgba(77,163,255,0)');
    g.fillStyle = neoG; g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d13b4c';
    g.beginPath(); g.roundRect(-16, -8, 32, 16, 5); g.fill();
    g.fillStyle = '#0e172a';
    g.beginPath(); g.roundRect(-6, -6, 14, 12, 3); g.fill();
    g.fillStyle = '#fff5cf'; g.fillRect(14, -7, 3, 4); g.fillRect(14, 3, 3, 4);
    g.fillStyle = '#ff2a3d'; g.fillRect(-17, -7, 2.5, 4); g.fillRect(-17, 3, 2.5, 4);
    g.restore();
  }

  function bindFingerDriving(el) {
    el.addEventListener('pointerdown', e => {
      if (!ST.visible) return;
      if (e.target.closest('.nd-plot-anchor')) return;
      window.NDAudio?.init?.();
      ST.drag.active = true;
      ST.drag.pid = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch {}
      const pt = projectFingerToGround(e.clientX, e.clientY);
      if (pt) { ST.drag.worldX = pt.x; ST.drag.worldZ = pt.z; }
    });
    el.addEventListener('pointermove', e => {
      if (!ST.drag.active || e.pointerId !== ST.drag.pid) return;
      const pt = projectFingerToGround(e.clientX, e.clientY);
      if (pt) { ST.drag.worldX = pt.x; ST.drag.worldZ = pt.z; }
    });
    const end = e => {
      if (!ST.drag.active || e.pointerId !== ST.drag.pid) return;
      ST.drag.active = false;
      ST.drag.pid = -1;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  function triggerWorldMarker(marker) {
    const ND = getND(); if (!ND) return;
    ST.markerTriggerCD = 2.6;
    ST.drag.active = false;
    ST.car.vx *= 0.15; ST.car.vz *= 0.15;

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
  // 8. ОСНОВНОЙ ЦИКЛ КАРТЫ (ФИЗИКА АВТО, SPATIAL CULLING, ПОКУПКА ДОМОВ, FPS)
  // =========================================================================
  function getZoneName(x, z) {
    if (x > 18) return 'Район домов';
    if (z < -65) return 'Промзона';
    if (z > 110) return 'Порт';
    return 'Центр';
  }

  function updateSimulation(dt) {
    const c = ST.car;
    if (ST.markerTriggerCD > 0) ST.markerTriggerCD = Math.max(0, ST.markerTriggerCD - dt);

    if (ST.drag.active) {
      const dx = ST.drag.worldX - c.x;
      const dz = ST.drag.worldZ - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.2) {
        const wantYaw = Math.atan2(-dz, dx);
        let dYaw = wantYaw - c.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        c.yaw += Math.max(-3.8 * dt, Math.min(3.8 * dt, dYaw));

        const accel = Math.min(1, dist / 26) * 34;
        c.vx += Math.cos(c.yaw) * accel * dt;
        c.vz -= Math.sin(c.yaw) * accel * dt;
      }
    }

    // Сцепление с мокрым асфальтом и ограничение максималки
    const damp = Math.exp(-(ST.drag.active ? 1.15 : 2.8) * dt);
    c.vx *= damp;
    c.vz *= damp;
    const spd = Math.hypot(c.vx, c.vz);
    if (spd > c.maxSpeed) {
      const k = c.maxSpeed / spd;
      c.vx *= k; c.vz *= k;
    }
    c.speed = Math.hypot(c.vx, c.vz);

    c.x = Math.max(-235, Math.min(445, c.x + c.vx * dt));
    c.z = Math.max(-215, Math.min(225, c.z + c.vz * dt));

    if (c.root) {
      c.root.position.set(c.x, 0.05, c.z);
      c.root.rotation.y = c.yaw;
    }

    // Плавная камера с упреждением по скорости и 2.5D-углом
    if (ST.camera) {
      const leadX = c.vx * 0.42, leadZ = c.vz * 0.42;
      const wantY = 34 + Math.min(14, c.speed * 0.36);
      const wantZ = c.z + leadZ + 28 + Math.min(8, c.speed * 0.22);
      ST.camera.position.x += (c.x + leadX - ST.camera.position.x) * Math.min(1, dt * 5.2);
      ST.camera.position.y += (wantY - ST.camera.position.y) * Math.min(1, dt * 3.5);
      ST.camera.position.z += (wantZ - ST.camera.position.z) * Math.min(1, dt * 5.2);
      ST.camera.lookAt(c.x + leadX * 0.55, 0, c.z + leadZ * 0.55);
    }

    // Spatial culling + LOD участков «Района домов» (показываем только ближайшие ~30 из 160..500)
    const cullR = ST.quality === 'low' ? 76 : 108;
    let nearFreePlot = null, bestFreeD = 12.5;
    for (const pl of ST.plots) {
      const d = Math.hypot(pl.x - c.x, pl.z - c.z);
      const vis = d < cullR;
      if (pl.group) pl.group.visible = vis;
      if (!vis) continue;
      if (pl.group) syncPlotVisual(pl);
      const dd = Math.hypot(pl.driveX - c.x, pl.driveZ - c.z);
      if (dd < bestFreeD) {
        const own = getPlotOwnership(pl.def);
        if (own.state === 'free') { bestFreeD = dd; nearFreePlot = pl; }
      }
    }
    renderBuyCard(nearFreePlot);

    // Анимация мировых маркеров и срабатывание при заезде в маркер
    const t = performance.now() * 0.001;
    for (const mk of ST.worldMarkers) {
      const pulse = 1 + Math.sin(t * 3.2) * 0.12;
      if (mk.ring) mk.ring.scale.set(pulse, pulse, 1);
      if (ST.markerTriggerCD <= 0 && Math.hypot(mk.x - c.x, mk.z - c.z) < mk.r) {
        triggerWorldMarker(mk);
        return;
      }
    }

    // Неинтерактивные индикаторы скорости, зоны и направления к своему дому
    if (ST.hudSpeedEl) ST.hudSpeedEl.textContent = `${Math.round(c.speed * 4.2)} км/ч`;
    if (ST.hudZoneEl) ST.hudZoneEl.textContent = getZoneName(c.x, c.z);

    if (ST.hudHomeArrowEl && ST.homeMarkerObj) {
      const hx = ST.homeMarkerObj.x - c.x, hz = ST.homeMarkerObj.z - c.z;
      const hd = Math.hypot(hx, hz);
      ST.hudHomeArrowEl.classList.toggle('hidden', hd < 22);
      if (hd >= 22) {
        const angDeg = Math.atan2(hx, -hz) * (180 / Math.PI);
        const arr = document.getElementById('ndWmHomeArr');
        const dst = document.getElementById('ndWmHomeDist');
        if (arr) arr.style.transform = `rotate(${Math.round(angDeg)}deg)`;
        if (dst) dst.textContent = `Дом · ${Math.round(hd)} м`;
      }
    }
  }

  function stepFpsGuard(dt) {
    ST.fpsFrames++; ST.fpsAccum += dt;
    if (ST.fpsAccum < 2.0) return;
    const fps = ST.fpsFrames / ST.fpsAccum;
    ST.fpsFrames = 0; ST.fpsAccum = 0;
    if (fps < 29 && ST.quality !== 'low') {
      ST.lowFpsStreak++;
      if (ST.lowFpsStreak >= 2) {
        ST.lowFpsStreak = 0;
        ST.quality = 'low';
        ST.composer = null;
        if (ST.renderer) { ST.renderer.setPixelRatio(1); ST.renderer.shadowMap.enabled = false; }
      }
    } else ST.lowFpsStreak = 0;
  }

  function onResize() {
    if (!ST.renderer || !ST.camera) return;
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    ST.camera.aspect = w / h;
    ST.camera.fov = (w / h) < 0.7 ? 50 : 42;
    ST.camera.updateProjectionMatrix();
    ST.renderer.setSize(w, h, false);
    if (ST.composer) ST.composer.setSize(w, h);
  }

  let lastFbT = performance.now();
  function frame(now) {
    if (!ST.visible) { ST.raf = 0; return; }
    ST.raf = requestAnimationFrame(frame);
    if (document.hidden) { lastFbT = now; return; }
    const dt = ST.ready && ST.clock ? Math.min(0.05, ST.clock.getDelta()) : Math.min(0.05, (now - lastFbT) / 1000);
    lastFbT = now;
    if (ST.ready) {
      stepFpsGuard(dt);
      updateSimulation(dt);
      if (ST.composer) ST.composer.render();
      else ST.renderer.render(ST.scene, ST.camera);
    } else {
      updateSimulation(dt);
      drawFallbackMap();
    }
  }

  function startLoop() {
    if (ST.raf) return;
    lastFbT = performance.now();
    if (ST.clock) ST.clock.start();
    ST.raf = requestAnimationFrame(frame);
  }

  // =========================================================================
  // 9. ПОКАЗ / СКРЫТИЕ И СИНХРОНИЗАЦИЯ С РЕЖИМОМ ИГРЫ И ОНЛАЙНОМ
  // =========================================================================
  function show(spawnAtHome = true) {
    ensureDom();
    ST.visible = true;
    ST.markerTriggerCD = 1.8;
    ST.container.classList.remove('hidden');
    window.NDMap?.setActive?.(false);
    window.NDWsSend?.({ t: 'houses_req' });

    if (spawnAtHome) {
      const hp = getActiveHomeWorldPos();
      ST.car.x = hp.x + 8.5;
      ST.car.z = hp.z;
      ST.car.vx = 0; ST.car.vz = 0;
    }
    initFallbackPlotsAndMarkers();
    refreshHomeMarkerPosition();
    startLoop();
    bootWorldThree();
    if (ST.ready) onResize();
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
    new MutationObserver(syncWithGameMode).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    window.NDWsOn?.(msg => {
      if (!msg) return;
      if (msg.t === 'houses_sync') {
        ST.plots.forEach(p => { p.stateKey = ''; });
      } else if (msg.t === 'house_buy_err' && msg.reason) {
        getND()?.say?.(msg.reason, 2.2);
      }
    });

    setTimeout(syncWithGameMode, 160);

    window.NDWorldMap = {
      _installed: true,
      show,
      hide,
      isVisible: () => ST.visible,
      refreshHomeMarkerPosition,
      refreshBossMarker: () => { if (ST.THREE && ST.scene) buildWorldMarkers(ST.THREE, ST.scene); },
      getMissingAssets: () => [...new Set(ST.missingAssets)],
      teleportToHousingDistrict: () => { ST.car.x = 62; ST.car.z = -2; ST.car.vx = 0; ST.car.vz = 0; },
      ASSETS
    };
  }

  install();
})();
