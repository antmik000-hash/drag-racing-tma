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

  const QUALITY_CFG = {
    high: { dpr: 2.0, shadows: true,  shadowSize: 1024, bloom: true,  hdri: true,  texSize: 1024, lod: 0 },
    med:  { dpr: 1.5, shadows: true,  shadowSize: 512,  bloom: true,  hdri: true,  texSize: 512,  lod: 1 },
    low:  { dpr: 1.0, shadows: false, shadowSize: 0,    bloom: false, hdri: false, texSize: 512,  lod: 2 }
  };

  // Габариты стартовой однокомнатной квартиры (в метрах, Y вверх, камера смотрит по -Z)
  const ROOM = {
    w: 6.4,
    d: 4.8,
    h: 2.95,
    walkMinX: -2.65,
    walkMaxX: 2.65,
    walkMinZ: -1.75,
    walkMaxZ: 1.75,
    // Якоря объектов (для загрузки GLB, коллизий и мировых подсказок)
    bed:     { x: -2.05, z: -1.10, ry: 0,           box: { x0: -2.95, x1: -1.10, z0: -2.15, z1: -0.25 } },
    kitchen: { x: -2.15, z: 1.18,  ry: Math.PI / 2, box: { x0: -3.05, x1: -1.35, z0: 0.48,  z1: 2.05 } },
    desk:    { x: 0.35,  z: -1.68, ry: 0,           box: { x0: -0.45, x1: 1.25,  z0: -2.25, z1: -1.15 } },
    rug:     { x: 0.0,   z: 0.25,  ry: 0 },
    lamp:    { x: 0.92,  z: -1.72, y: 0.78 },
    props:   { x: 0.20,  z: -1.65, y: 0.78 },
    window:  { x: -0.65, y: 1.58,  z: -2.38, w: 2.1, h: 1.38 },
    door:    { x: 2.12,  y: 0,     z: -2.36, w: 0.96, h: 2.12, triggerDist: 1.32 }
  };

  const COLLIDERS = [ROOM.bed.box, ROOM.kitchen.box, ROOM.desk.box];

  const ASSET_PATHS = {
    hdri: 'assets/home/env/dikhololo_night_1k.hdr',
    textures: {
      wood:    { d: 'assets/home/textures/wood_floor_diff_1k.webp',   n: 'assets/home/textures/wood_floor_nor_gl_1k.webp',   r: 'assets/home/textures/wood_floor_rough_1k.webp' },
      plaster: { d: 'assets/home/textures/plaster_grey_diff_1k.webp', n: 'assets/home/textures/plaster_grey_nor_gl_1k.webp', r: 'assets/home/textures/plaster_grey_rough_1k.webp' },
      tile:    { d: 'assets/home/textures/ceramic_tile_diff_1k.webp', n: 'assets/home/textures/ceramic_tile_nor_gl_1k.webp', r: 'assets/home/textures/ceramic_tile_rough_1k.webp' }
    },
    models: {
      character_player: 'assets/home/character_player.glb',
      smartphone:       'assets/home/smartphone.glb',
      bed:              'assets/home/bed.glb',
      desk_set:         'assets/home/desk_set.glb',
      kitchen_corner:   'assets/home/kitchen_corner.glb',
      rug:              'assets/home/rug.glb',
      desk_lamp:        'assets/home/desk_lamp.glb',
      props_clutter:    'assets/home/props_clutter.glb',
      door_assembly:    'assets/home/door_assembly.glb'
    }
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
    bloomPass: null,
    scene: null,
    camera: null,
    clock: null,
    raf: 0,
    container: null,
    canvas: null,
    fbCanvas: null,
    fbCtx: null,
    missingAssets: [],
    loadedAssets: {},

    // Персонаж и управление пальцем
    player: {
      x: 0.15, z: 0.45, yaw: 0.25,
      targetX: 0.15, targetZ: 0.45,
      speed: 0, maxSpeed: 1.65,
      walking: false,
      holdingPhone: true,
      phoneFocus: 0, // 0..1 плавный зум камеры к телефону
      stepPhase: 0,
      root: null,
      mixer: null,
      clips: {},
      curClip: '',
      handBone: null,
      phoneLight: null,
      phoneNode: null
    },

    // Дверь
    door: {
      pivot: null,
      openTarget: 0,
      openVal: 0,
      hallLight: null,
      near: false,
      busy: false
    },

    // Ввод пальцем
    drag: { active: false, pid: -1, startX: 0, startY: 0, moved: false },
    floorMarker: null,
    floorMarkerAlpha: 0,

    // Мониторинг FPS (>= 30 fps)
    fpsFrames: 0,
    fpsAccum: 0,
    lowFpsStreak: 0,

    // Мировые HTML-подсказки (привязаны к 3D-координатам, не к низу экрана)
    promptPhone: null,
    promptDoor: null,
    lampLight: null,
    cityParallaxMesh: null,
    raycaster: null,
    floorPlane: null
  };

  function getND() { return window.ND; }

  // =========================================================================
  // 1. АВТООПРЕДЕЛЕНИЕ КАЧЕСТВА (LOW / MED / HIGH)
  // =========================================================================
  function detectInitialQuality() {
    if (window.ND?.S?.set?.lowQ) return 'low';
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    const dpr = window.devicePixelRatio || 1;
    let gpu = '';
    try {
      const tc = document.createElement('canvas');
      const gl = tc.getContext('webgl2') || tc.getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    } catch {}

    if (/mali-4|mali-t|adreno\s*[345]\d\d|powervr|swiftshader|llvmpipe/.test(gpu) || cores <= 2 || mem <= 2) {
      return 'low';
    }
    if (/apple\s*gpu|adreno\s*[67]\d\d|mali-g7|rtx|gtx|radeon|rx\s*\d/.test(gpu) && cores >= 6 && mem >= 4 && dpr >= 1.5) {
      return 'high';
    }
    return 'med';
  }

  // =========================================================================
  // 2. СТИЛИ СЦЕНЫ ДОМА И МИРОВЫХ ПОДСКАЗОК (БЕЗ КНОПОК ВНИЗУ И БЕЗ ЭМОДЗИ)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndHomeSceneCss')) return;
    const st = document.createElement('style');
    st.id = 'ndHomeSceneCss';
    st.textContent = `
      .nd-home-stage{
        position:fixed;inset:0;z-index:45;background:#06080e;
        overflow:hidden;touch-action:none;user-select:none;
        transition:opacity .32s ease;
      }
      .nd-home-stage.hidden{display:none!important}
      .nd-home-stage canvas{width:100%;height:100%;display:block;touch-action:none}

      /* Ненавязчивый индикатор качества / локации сверху (без кнопок) */
      .nd-home-toptag{
        position:fixed;left:16px;top:calc(12px + env(safe-area-inset-top, 0px));z-index:48;
        padding:6px 11px;border-radius:10px;
        background:rgba(10,14,22,.64);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border:1px solid rgba(255,255,255,.10);
        color:rgba(240,243,250,.86);font:500 13px/1.2 "Inter",-apple-system,sans-serif;
        pointer-events:none;
      }
      .nd-home-toptag b{color:#e5a443;font-weight:600}

      /* Мировые подсказки действий — привязаны к 3D-объектам в комнате */
      .nd-world-anchor{
        position:fixed;left:0;top:0;z-index:52;
        transform:translate(-50%,-100%);
        pointer-events:auto;will-change:transform,opacity;
        transition:opacity .22s ease;
      }
      .nd-world-anchor.is-hidden{opacity:0;pointer-events:none}

      /* Подсказка над телефоном в руке персонажа */
      .nd-world-chip{
        min-height:44px;padding:0 14px;border-radius:12px;
        border:1px solid rgba(77,163,255,.52);
        background:rgba(12,17,28,.86);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
        color:#eef4ff;font:600 14px/1 "Inter",-apple-system,sans-serif;
        display:inline-flex;align-items:center;gap:8px;cursor:pointer;
        box-shadow:0 8px 22px rgba(0,0,0,.55),0 0 18px rgba(77,163,255,.18);
      }
      .nd-world-chip:active{transform:scale(.96)}
      .nd-world-chip svg{width:18px;height:18px;stroke:#7bc2ff;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}

      /* Компактная карточка выбора у двери (строго 2 пункта: Гараж и Глобальная карта) */
      .nd-door-card{
        width:224px;padding:10px;border-radius:14px;
        background:rgba(12,16,26,.92);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
        border:1px solid rgba(229,164,67,.48);
        box-shadow:0 14px 34px rgba(0,0,0,.68);
        display:flex;flex-direction:column;gap:8px;
      }
      .nd-door-title{
        font:600 13px/1.1 "JetBrains Mono",monospace;color:#f3cf86;
        letter-spacing:.3px;padding:0 4px;
      }
      .nd-door-btn{
        min-height:44px;padding:9px 12px;border-radius:10px;
        border:1px solid #2a344c;background:#182032;color:#f0f3fa;
        font:600 14px/1.2 "Inter",-apple-system,sans-serif;
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        cursor:pointer;text-align:left;
      }
      .nd-door-btn:active{transform:scale(.97);background:#222d46}
      .nd-door-btn.primary{
        background:#e5a443;border-color:#f2be6b;color:#140e05;font-weight:700;
      }
      .nd-door-btn svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round}

      /* Подсказка управления пальцем (исчезает после первого движения) */
      .nd-walk-hint{
        position:fixed;left:50%;top:calc(54px + env(safe-area-inset-top, 0px));
        transform:translateX(-50%);z-index:48;
        padding:7px 14px;border-radius:10px;
        background:rgba(12,16,26,.72);border:1px solid rgba(255,255,255,.10);
        color:#c8d2e6;font:500 14px/1.2 "Inter",-apple-system,sans-serif;
        pointer-events:none;transition:opacity .45s ease;white-space:nowrap;
      }
      .nd-walk-hint.fade{opacity:0}
      .nd-home-photo-btn{
        position:fixed;right:12px;top:calc(52px + env(safe-area-inset-top, 0px));z-index:84;
        min-height:38px;padding:0 12px;border-radius:11px;
        background:rgba(12,17,28,.86);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border:1px solid rgba(255,255,255,.16);color:#f0f3fa;
        font:600 12.5px/1 "Inter",-apple-system,sans-serif;cursor:pointer;
      }
      .nd-home-photo-btn:active{transform:scale(.95)}
      .nd-home-stage.is-photo .nd-home-toptag,
      .nd-home-stage.is-photo .nd-walk-hint,
      .nd-home-stage.is-photo .nd-world-anchor,
      .nd-home-stage.is-photo .nd-home-photo-btn{
        opacity:0!important;pointer-events:none!important;
      }
      .nd-home-photo-bar{
        position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom, 0px));
        transform:translateX(-50%);z-index:92;
        display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:14px;
        background:rgba(10,14,22,.88);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.16);
      }
      .nd-home-photo-bar.hidden{display:none!important}
      .nd-home-photo-bar button{
        min-height:38px;padding:0 12px;border-radius:10px;border:1px solid #2c3650;
        background:#1b2336;color:#f0f3fa;font:600 12.5px/1 "Inter",-apple-system,sans-serif;cursor:pointer;
      }
      .nd-home-photo-bar button.ok{background:#e5a443;border-color:#f2be6b;color:#140e05;font-weight:700}
      .nd-home-modal{
        position:fixed;inset:0;z-index:172;background:rgba(6,8,14,.84);
        backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        display:flex;align-items:center;justify-content:center;padding:18px;
      }
      .nd-home-modal.hidden{display:none!important}
      .nd-home-mcard{
        width:100%;max-width:400px;padding:16px;border-radius:16px;
        background:#121724;border:1px solid #2b3650;color:#f0f3fa;
        font:400 14px/1.45 "Inter",-apple-system,sans-serif;
        display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 48px rgba(0,0,0,.72);
      }
      .nd-home-mcard b{font-size:16px;color:#fff}
      .nd-home-mcard .hm-note{padding:10px 12px;border-radius:10px;background:#0c101a;border:1px solid #222c42;font-size:13.5px;color:#d6def0}
      .nd-home-mcard .hm-btn{
        min-height:44px;padding:8px 12px;border-radius:11px;border:1px solid #2c3752;
        background:#1b2336;color:#f0f3fa;font:600 13.5px/1.2 "Inter",-apple-system,sans-serif;cursor:pointer;text-align:center;
      }
      .nd-home-mcard .hm-btn.primary{background:#e5a443;border-color:#f2be6b;color:#140e05;font-weight:700}
      .nd-home-mcard .hm-btn.good{background:#183a29;border-color:#3cc47c;color:#c9f7de}
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // 3. ГЕНЕРАТОР PBR-КАРТ (ALBEDO + NORMAL + ROUGHNESS) ДЛЯ АРХИТЕКТУРЫ КОМНАТЫ
  //    (Используется пока пользователь не положил Poly Haven CC0 WebP в assets/home/textures/)
  // =========================================================================
  function buildNormalMapFromHeight(THREE, heightCanvas, strength = 2.0) {
    const w = heightCanvas.width, h = heightCanvas.height;
    const hData = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const octx = out.getContext('2d');
    const oImg = octx.createImageData(w, h);
    const od = oImg.data;
    const samp = (x, y) => hData[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (samp(x + 1, y) - samp(x - 1, y)) * strength;
        const dy = (samp(x, y + 1) - samp(x, y - 1)) * strength;
        const len = Math.hypot(dx, dy, 1);
        const i = (y * w + x) * 4;
        od[i]     = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        od[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        od[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        od[i + 3] = 255;
      }
    }
    octx.putImageData(oImg, 0, 0);
    const tex = new THREE.CanvasTexture(out);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeWoodFloorPbr(THREE, size) {
    const cDiff = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas');
    cDiff.width = cDiff.height = cH.width = cH.height = cR.width = cR.height = size;
    const xd = cDiff.getContext('2d'), xh = cH.getContext('2d'), xr = cR.getContext('2d');
    const planks = 8, ph = size / planks;

    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const base = 42 + ((p * 17) % 14);
      xd.fillStyle = `rgb(${base + 18},${base + 4},${base - 6})`;
      xd.fillRect(0, y, size, ph);
      xh.fillStyle = '#c8c8c8'; xh.fillRect(0, y, size, ph);
      xr.fillStyle = `rgb(${155 + (p % 3) * 14},${155 + (p % 3) * 14},${155 + (p % 3) * 14})`;
      xr.fillRect(0, y, size, ph);

      // Текстура волокон дерева
      for (let g = 0; g < 18; g++) {
        const gy = y + (g / 18) * ph;
        xd.fillStyle = g % 2 ? 'rgba(18,10,6,0.14)' : 'rgba(145,104,70,0.08)';
        xd.fillRect(0, gy, size, 1.5);
        xh.fillStyle = g % 2 ? 'rgba(140,140,140,0.22)' : 'rgba(225,225,225,0.18)';
        xh.fillRect(0, gy, size, 1.5);
      }
      // Фаски досок и стыки
      xd.fillStyle = '#140c08'; xd.fillRect(0, y, size, 2);
      xh.fillStyle = '#202020'; xh.fillRect(0, y, size, 3);
      xr.fillStyle = '#efefef'; xr.fillRect(0, y, size, 3);
      const joint = Math.round(((p * 137) % 100) / 100 * size);
      xd.fillRect(joint, y, 2, ph);
      xh.fillRect(joint, y, 3, ph);
    }

    const map = new THREE.CanvasTexture(cDiff);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3.4, 2.8);
    const normalMap = buildNormalMapFromHeight(THREE, cH, 2.4);
    normalMap.repeat.set(3.4, 2.8);
    const roughnessMap = new THREE.CanvasTexture(cR);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(3.4, 2.8);
    return { map, normalMap, roughnessMap };
  }

  function makePlasterWallPbr(THREE, size) {
    const cDiff = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas');
    cDiff.width = cDiff.height = cH.width = cH.height = cR.width = cR.height = size;
    const xd = cDiff.getContext('2d'), xh = cH.getContext('2d'), xr = cR.getContext('2d');
    xd.fillStyle = '#242a37'; xd.fillRect(0, 0, size, size);
    xh.fillStyle = '#909090'; xh.fillRect(0, 0, size, size);
    xr.fillStyle = '#d4d4d4'; xr.fillRect(0, 0, size, size);

    // Зернистость штукатурки и лёгкие потёртости
    for (let i = 0; i < size * 7; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
      const px = Math.abs(x) * size, py = Math.abs(y) * size;
      const v = (i % 5) * 4;
      xd.fillStyle = i % 2 ? `rgba(255,255,255,${0.015 + v * 0.001})` : `rgba(8,10,16,${0.035 + v * 0.002})`;
      xd.fillRect(px, py, 3, 3);
      xh.fillStyle = i % 2 ? 'rgba(205,205,205,0.2)' : 'rgba(70,70,70,0.2)';
      xh.fillRect(px, py, 3, 3);
    }

    // Тонкие реалистичные трещины в штукатурке
    xd.strokeStyle = 'rgba(10,12,18,0.45)'; xd.lineWidth = 1.2;
    xh.strokeStyle = '#181818'; xh.lineWidth = 2;
    const drawCrack = (sx, sy, steps) => {
      xd.beginPath(); xh.beginPath();
      let cx = sx, cy = sy;
      xd.moveTo(cx, cy); xh.moveTo(cx, cy);
      for (let s = 0; s < steps; s++) {
        cx += (Math.sin(sx + s * 4.3) * 14);
        cy += 10 + Math.abs(Math.cos(sy + s * 2.7)) * 12;
        xd.lineTo(cx, cy); xh.lineTo(cx, cy);
      }
      xd.stroke(); xh.stroke();
    };
    drawCrack(size * 0.22, size * 0.16, 7);
    drawCrack(size * 0.78, size * 0.44, 6);

    const map = new THREE.CanvasTexture(cDiff);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 1);
    const normalMap = buildNormalMapFromHeight(THREE, cH, 1.8);
    normalMap.repeat.set(2, 1);
    const roughnessMap = new THREE.CanvasTexture(cR);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(2, 1);
    return { map, normalMap, roughnessMap };
  }

  function makeKitchenTilePbr(THREE, size) {
    const cDiff = document.createElement('canvas'), cH = document.createElement('canvas');
    cDiff.width = cDiff.height = cH.width = cH.height = size;
    const xd = cDiff.getContext('2d'), xh = cH.getContext('2d');
    xd.fillStyle = '#1f2633'; xd.fillRect(0, 0, size, size);
    xh.fillStyle = '#303030'; xh.fillRect(0, 0, size, size);
    const cols = 8, rows = 12, cw = size / cols, ch = size / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r & 1) ? cw * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const tx = c * cw + off, ty = r * ch;
        const tone = 42 + ((r * 7 + c * 11) & 7);
        xd.fillStyle = `rgb(${tone},${tone + 5},${tone + 12})`;
        xd.fillRect(tx + 2, ty + 2, cw - 4, ch - 4);
        xh.fillStyle = '#dcdcdc';
        xh.fillRect(tx + 2, ty + 2, cw - 4, ch - 4);
      }
    }
    const map = new THREE.CanvasTexture(cDiff);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const normalMap = buildNormalMapFromHeight(THREE, cH, 2.2);
    return { map, normalMap };
  }

  function makeNightSkylineTexture(THREE) {
    const cn = document.createElement('canvas');
    cn.width = 512; cn.height = 256;
    const x = cn.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#070b18');
    sky.addColorStop(0.55, '#14203b');
    sky.addColorStop(1, '#2c2944');
    x.fillStyle = sky; x.fillRect(0, 0, 512, 256);

    // Ночная дымка горизонта
    const glow = x.createRadialGradient(256, 220, 20, 256, 220, 260);
    glow.addColorStop(0, 'rgba(229,154,78,0.28)');
    glow.addColorStop(0.6, 'rgba(77,138,215,0.14)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = glow; x.fillRect(0, 0, 512, 256);

    // 2 слоя силуэтов ночного города + тёплые окна
    for (let layer = 0; layer < 2; layer++) {
      const cnt = layer === 0 ? 18 : 13;
      const bw = 512 / cnt;
      for (let i = 0; i < cnt; i++) {
        const bh = (layer === 0 ? 85 : 58) + Math.abs(Math.sin(i * 3.1 + layer * 7)) * (layer === 0 ? 95 : 80);
        const bx = i * bw, by = 256 - bh;
        x.fillStyle = layer === 0 ? '#0d1324' : '#080c18';
        x.fillRect(bx + 1, by, bw - 2, bh);
        for (let wy = by + 8; wy < 246; wy += 9) {
          for (let wx = bx + 4; wx < bx + bw - 5; wx += 7) {
            const h = Math.abs(Math.sin(i * 41 + wy * 13 + wx * 7));
            if (h > 0.62) {
              x.fillStyle = h > 0.9 ? 'rgba(130,200,255,0.75)' : 'rgba(255,212,135,0.82)';
              x.fillRect(wx, wy, 3, 4);
            }
          }
        }
      }
    }
    const tex = new THREE.CanvasTexture(cn);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeSoftContactShadowTex(THREE, isWarm = false) {
    const cn = document.createElement('canvas');
    cn.width = cn.height = 128;
    const x = cn.getContext('2d');
    const g = x.createRadialGradient(64, 64, 8, 64, 64, 60);
    if (isWarm) {
      g.addColorStop(0, 'rgba(229,164,67,0.28)');
      g.addColorStop(0.55, 'rgba(77,163,255,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, 'rgba(0,0,0,0.68)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.26)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cn);
  }

  function loadOptionalTexture(THREE, loader, url, isSrgb, repeatX, repeatY, onApply) {
    loader.load(
      url,
      tex => {
        if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = 4;
        onApply(tex);
      },
      undefined,
      () => { ST.missingAssets.push(url); }
    );
  }

  // =========================================================================
  // 4. ПОСТРОЕНИЕ 2.5D АРХИТЕКТУРЫ КВАРТИРЫ + ЗАГРУЗКА GLTF/GLB (БЕЗ ПРИМИТИВОВ)
  // =========================================================================
  async function bootThreeScene() {
    if (ST.booting || ST.ready) return;
    ST.booting = true;
    ST.quality = detectInitialQuality();
    const qCfg = QUALITY_CFG[ST.quality];

    const bundle = await loadThreeBundle();
    if (!bundle || !bundle.THREE) {
      ST.booting = false;
      return;
    }
    const { THREE, GLTFLoader, DRACOLoader, RGBELoader, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = bundle;

    ST.THREE = THREE;
    ST.clock = new THREE.Clock();
    ST.raycaster = new THREE.Raycaster();
    ST.floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // WebGL2 Renderer с ACES Filmic Tone Mapping и цветокоррекцией
    const renderer = new THREE.WebGLRenderer({ canvas: ST.canvas, antialias: ST.quality !== 'low', powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qCfg.dpr));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.shadowMap.enabled = qCfg.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    ST.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#06080f');
    scene.fog = new THREE.FogExp2('#070a12', 0.042);
    ST.scene = scene;

    // Фиксированная кинематографичная 2.5D камера (с мягким параллаксом за персонажем)
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const fov = aspect < 0.7 ? 56 : 42;
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 40);
    camera.position.set(0.15, 3.55, 6.25);
    camera.lookAt(0.05, 0.92, -0.65);
    ST.camera = camera;

    // HDRI окружение (Poly Haven CC0) через PMREMGenerator
    if (qCfg.hdri && RGBELoader) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const rgbe = new RGBELoader();
      rgbe.load(
        ASSET_PATHS.hdri,
        hdrTex => {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          scene.environment = pmrem.fromEquirectangular(hdrTex).texture;
          scene.environmentIntensity = 0.55;
          hdrTex.dispose();
          pmrem.dispose();
        },
        undefined,
        () => {
          ST.missingAssets.push(ASSET_PATHS.hdri);
          pmrem.dispose();
        }
      );
    }

    // Пост-обработка: Bloom на источниках света + OutputPass
    if (qCfg.bloom && EffectComposer && RenderPass && UnrealBloomPass && OutputPass) {
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.34, 0.65, 0.78);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      ST.composer = composer;
      ST.bloomPass = bloom;
    }

    // ---------- СВЕТОВАЯ СХЕМА (ТЁПЛАЯ ЛАМПА + ХОЛОДНОЕ НОЧНОЕ ОКНО + КОРИДОР) ----------
    const hemi = new THREE.HemisphereLight('#88a8d8', '#3c2e26', 1.15);
    scene.add(hemi);
    ST.hemiLight = hemi;

    // Холодный свет ночного города из окна
    const winLight = new THREE.SpotLight('#6ca8ee', 9.5, 11, Math.PI * 0.34, 0.65, 1.4);
    winLight.position.set(ROOM.window.x, ROOM.window.y + 0.15, ROOM.window.z + 0.25);
    winLight.target.position.set(ROOM.window.x + 0.4, 0, 0.9);
    if (qCfg.shadows) {
      winLight.castShadow = true;
      winLight.shadow.mapSize.set(qCfg.shadowSize, qCfg.shadowSize);
      winLight.shadow.bias = -0.0006;
    }
    scene.add(winLight, winLight.target);
    ST.winLight = winLight;

    // Тёплая настольная лампа у рабочего стола
    const lampLight = new THREE.PointLight('#ffba6b', 7.2, 7.5, 1.7);
    lampLight.position.set(ROOM.lamp.x, ROOM.lamp.y + 0.35, ROOM.lamp.z + 0.12);
    if (qCfg.shadows) {
      lampLight.castShadow = true;
      lampLight.shadow.mapSize.set(qCfg.shadowSize, qCfg.shadowSize);
      lampLight.shadow.bias = -0.0008;
    }
    scene.add(lampLight);
    ST.lampLight = lampLight;

    // Свет коридора за дверью (включается при открывании двери)
    const hallLight = new THREE.PointLight('#ffcf86', 0, 5.5, 1.6);
    hallLight.position.set(ROOM.door.x, 1.75, ROOM.door.z - 0.55);
    scene.add(hallLight);
    ST.door.hallLight = hallLight;

    // ---------- АРХИТЕКТУРНАЯ КОРОБКА КОМНАТЫ С PBR-НОРМАЛЯМИ И ДЕТАЛЯМИ ----------
    const texLoader = new THREE.TextureLoader();
    const woodFb = makeWoodFloorPbr(THREE, qCfg.texSize);
    const plasterFb = makePlasterWallPbr(THREE, qCfg.texSize);
    const tileFb = makeKitchenTilePbr(THREE, Math.min(512, qCfg.texSize));

    const floorMat = new THREE.MeshStandardMaterial({
      map: woodFb.map, normalMap: woodFb.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: woodFb.roughnessMap, roughness: 0.72, metalness: 0.04
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: plasterFb.map, normalMap: plasterFb.normalMap, normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: plasterFb.roughnessMap, roughness: 0.88, metalness: 0.02
    });
    const tileMat = new THREE.MeshStandardMaterial({
      map: tileFb.map, normalMap: tileFb.normalMap, roughness: 0.38, metalness: 0.08
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1b1615', roughness: 0.62, metalness: 0.05 });

    // Подгружаем внешние Poly Haven CC0 WebP карты, если пользователь уже добавил их в assets/home/textures/
    loadOptionalTexture(THREE, texLoader, ASSET_PATHS.textures.wood.d, true, 3.4, 2.8, t => { floorMat.map = t; floorMat.needsUpdate = true; });
    loadOptionalTexture(THREE, texLoader, ASSET_PATHS.textures.wood.n, false, 3.4, 2.8, t => { floorMat.normalMap = t; floorMat.needsUpdate = true; });
    loadOptionalTexture(THREE, texLoader, ASSET_PATHS.textures.wood.r, false, 3.4, 2.8, t => { floorMat.roughnessMap = t; floorMat.needsUpdate = true; });
    loadOptionalTexture(THREE, texLoader, ASSET_PATHS.textures.plaster.d, true, 2, 1, t => { wallMat.map = t; wallMat.needsUpdate = true; });
    loadOptionalTexture(THREE, texLoader, ASSET_PATHS.textures.plaster.n, false, 2, 1, t => { wallMat.normalMap = t; wallMat.needsUpdate = true; });
    loadOptionalTexture(THREE, texLoader, ASSET_PATHS.textures.tile.d, true, 2, 1.5, t => { tileMat.map = t; tileMat.needsUpdate = true; });

    // Пол
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Задняя стена (составная вокруг оконного и дверного проёмов)
    const addWallPatch = (w, h, x, y, z, ry = 0, mat = wallMat) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    const bz = -ROOM.d / 2;
    addWallPatch(ROOM.w, ROOM.h, 0, ROOM.h / 2, bz, 0);
    addWallPatch(ROOM.d, ROOM.h, -ROOM.w / 2, ROOM.h / 2, 0, Math.PI / 2);
    addWallPatch(ROOM.d, ROOM.h, ROOM.w / 2, ROOM.h / 2, 0, -Math.PI / 2);

    // Плиточный фартук кухонного угла на левой стене
    addWallPatch(1.65, 0.95, -ROOM.w / 2 + 0.012, 1.18, 1.25, Math.PI / 2, tileMat);

    // Плинтусы по периметру стен (архитектурная деталь)
    const addMolding = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      scene.add(m);
    };
    addMolding(ROOM.w, 0.11, 0.03, 0, 0.055, bz + 0.015);
    addMolding(0.03, 0.11, ROOM.d, -ROOM.w / 2 + 0.015, 0.055, 0);
    addMolding(0.03, 0.11, ROOM.d, ROOM.w / 2 - 0.015, 0.055, 0);
    // Потолочный карниз
    addMolding(ROOM.w, 0.08, 0.05, 0, ROOM.h - 0.04, bz + 0.025);

    // Розетки и выключатель света у двери (мелкие детали интерьера)
    const sockMat = new THREE.MeshStandardMaterial({ color: '#cfd6e4', roughness: 0.45 });
    const addOutlet = (x, y, z) => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.014), sockMat);
      plate.position.set(x, y, z);
      scene.add(plate);
    };
    addOutlet(0.95, 0.36, bz + 0.01);
    addOutlet(-1.15, 0.36, bz + 0.01);
    addOutlet(1.88, 1.18, bz + 0.01); // выключатель у двери

    // Окно с параллакс-видом на ночной город + подоконник + мягкий световой шлейф на полу
    const winBg = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM.window.w + 0.45, ROOM.window.h + 0.2),
      new THREE.MeshBasicMaterial({ map: makeNightSkylineTexture(THREE) })
    );
    winBg.position.set(ROOM.window.x, ROOM.window.y, bz + 0.016);
    scene.add(winBg);
    ST.cityParallaxMesh = winBg;

    // Рама и переплёт окна + подоконник
    const frameMat = new THREE.MeshStandardMaterial({ color: '#272f42', roughness: 0.48, metalness: 0.25 });
    const ww = ROOM.window.w, wh = ROOM.window.h, wx = ROOM.window.x, wy = ROOM.window.y;
    const addWinBar = (bw, bh, bd, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), frameMat);
      m.position.set(x, y, z);
      scene.add(m);
    };
    addWinBar(ww + 0.14, 0.07, 0.12, wx, wy + wh / 2, bz + 0.05);
    addWinBar(ww + 0.24, 0.06, 0.22, wx, wy - wh / 2, bz + 0.09); // подоконник
    addWinBar(0.07, wh, 0.10, wx - ww / 2, wy, bz + 0.04);
    addWinBar(0.07, wh, 0.10, wx + ww / 2, wy, bz + 0.04);
    addWinBar(0.045, wh, 0.06, wx, wy, bz + 0.04);
    addWinBar(ww, 0.04, 0.06, wx, wy + 0.12, bz + 0.04);

    // Световое пятно от окна на полу (мягкий лунный луч)
    const shaft = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.6),
      new THREE.MeshBasicMaterial({ map: makeSoftContactShadowTex(THREE, true), transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.set(wx + 0.15, 0.004, -0.7);
    scene.add(shaft);

    // Проём и навесная группа двери (с плавным открыванием по петле)
    const doorHole = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM.door.w, ROOM.door.h),
      new THREE.MeshBasicMaterial({ color: '#07090f' })
    );
    doorHole.position.set(ROOM.door.x, ROOM.door.h / 2, bz + 0.014);
    scene.add(doorHole);
    const doorPivot = new THREE.Group();
    doorPivot.position.set(ROOM.door.x + ROOM.door.w / 2, 0, bz + 0.03);
    scene.add(doorPivot);
    ST.door.pivot = doorPivot;

    // Мягкий индикатор цели под пальцем на полу (только во время перетаскивания)
    const markerGeo = new THREE.RingGeometry(0.14, 0.20, 32);
    const markerMat = new THREE.MeshBasicMaterial({ color: '#e5a443', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const marker = new THREE.Mesh(markerGeo, markerMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.012;
    scene.add(marker);
    ST.floorMarker = marker;

    // ---------- ЗАГРУЗЧИК GLTF/GLB + DRACO (БЕЗ ПРИМИТИВНЫХ ЗАГЛУШЕК!) ----------
    const gltfLoader = GLTFLoader ? new GLTFLoader() : null;
    if (gltfLoader && DRACOLoader) { const draco = new DRACOLoader(); draco.setDecoderPath(DRACO_CDN); gltfLoader.setDRACOLoader(draco); }

    const shadowTex = makeSoftContactShadowTex(THREE, false);
    const addBakedContactShadow = (x, z, sx, sz) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.005, z);
      scene.add(m);
      return m;
    };

    const loadGlbAsset = (key, url, onLoaded) => {
      if (!gltfLoader) return;
      gltfLoader.load(
        url,
        gltf => {
          gltf.scene.traverse(obj => {
            if (obj.isMesh) {
              obj.castShadow = qCfg.shadows;
              obj.receiveShadow = qCfg.shadows;
              if (obj.material) obj.material.envMapIntensity = 0.8;
            }
          });
          ST.loadedAssets[key] = gltf;
          onLoaded(gltf);
        },
        undefined,
        () => {
          ST.missingAssets.push(url);
        }
      );
    };

    // Контактные запечённые тени под зонами мебели (никаких примитивных кубов/кругов!)
    addBakedContactShadow(ROOM.bed.x, ROOM.bed.z, 2.0, 1.9);
    addBakedContactShadow(ROOM.desk.x, ROOM.desk.z, 1.6, 1.0);
    addBakedContactShadow(ROOM.kitchen.x, ROOM.kitchen.z, 1.7, 1.4);

    // ---------- ОБСТАНОВКА КВАРТИРЫ С PBR-ТЕКСТУРАМИ (АВТОЗАМЕНА ПРИ ЗАГРУЗКЕ .GLB) ----------
    const builtInGroups = {};
    const makeCanvasTex = (w, h, drawFn, isSrgb = true) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      drawFn(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const woodDarkMat  = new THREE.MeshStandardMaterial({ color: '#3b2b22', roughness: 0.62, metalness: 0.05 });
    const woodWarmMat  = new THREE.MeshStandardMaterial({ color: '#583f2e', roughness: 0.56, metalness: 0.04 });
    const metalMat     = new THREE.MeshStandardMaterial({ color: '#2b3242', roughness: 0.38, metalness: 0.65 });
    const brassMat     = new THREE.MeshStandardMaterial({ color: '#e0b868', roughness: 0.32, metalness: 0.85 });
    const fabricBedMat = new THREE.MeshStandardMaterial({ color: '#35486b', roughness: 0.90, metalness: 0.02 });
    const pillowMat    = new THREE.MeshStandardMaterial({ color: '#d7dce8', roughness: 0.88 });
    const kitchenMat   = new THREE.MeshStandardMaterial({ color: '#272f40', roughness: 0.52, metalness: 0.14 });
    const counterMat   = new THREE.MeshStandardMaterial({ color: '#4d5360', roughness: 0.42, metalness: 0.18 });

    const addPart = (grp, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx;
      if (ry) m.rotation.y = ry;
      if (rz) m.rotation.z = rz;
      m.castShadow = qCfg.shadows;
      m.receiveShadow = qCfg.shadows;
      grp.add(m);
      return m;
    };

    // 1. КРОВАТЬ (левый дальний угол)
    const bedGrp = new THREE.Group();
    bedGrp.position.set(ROOM.bed.x, 0, ROOM.bed.z);
    addPart(bedGrp, new THREE.BoxGeometry(1.75, 0.24, 2.05), woodDarkMat, 0, 0.16, 0);
    addPart(bedGrp, new THREE.BoxGeometry(1.78, 0.86, 0.09), woodDarkMat, 0, 0.54, -1.0); // изголовье
    addPart(bedGrp, new THREE.BoxGeometry(1.66, 0.22, 1.94), pillowMat, 0, 0.36, 0.02);   // матрас
    addPart(bedGrp, new THREE.BoxGeometry(1.70, 0.19, 1.32), fabricBedMat, 0, 0.42, 0.32); // одеяло
    addPart(bedGrp, new THREE.BoxGeometry(0.62, 0.13, 0.38), pillowMat, -0.40, 0.52, -0.68, 0.14);
    addPart(bedGrp, new THREE.BoxGeometry(0.62, 0.13, 0.38), pillowMat,  0.40, 0.52, -0.68, 0.12);
    // Прикроватная тумба
    addPart(bedGrp, new THREE.BoxGeometry(0.46, 0.52, 0.42), woodDarkMat, 1.15, 0.26, -0.78);
    scene.add(bedGrp);
    builtInGroups.bed = bedGrp;

    // 2. РАБОЧИЙ СТОЛ + НОУТБУК/МОНИТОР + СТУЛ + НАСТОЛЬНАЯ ЛАМПА + МЕЛОЧИ
    const deskGrp = new THREE.Group();
    deskGrp.position.set(ROOM.desk.x, 0, ROOM.desk.z);
    addPart(deskGrp, new THREE.BoxGeometry(1.52, 0.055, 0.72), woodWarmMat, 0, 0.76, 0);
    [[-0.68, -0.30], [0.68, -0.30], [-0.68, 0.30], [0.68, 0.30]].forEach(([lx, lz]) => {
      addPart(deskGrp, new THREE.BoxGeometry(0.05, 0.74, 0.05), metalMat, lx, 0.37, lz);
    });
    // Монитор со светящимся живым экраном (бегущая строка новостей города + телеметрия)
    addPart(deskGrp, new THREE.BoxGeometry(0.68, 0.42, 0.035), metalMat, -0.10, 1.06, -0.18);
    const monCv = document.createElement('canvas'); monCv.width = 256; monCv.height = 148;
    const monCtx = monCv.getContext('2d');
    const monTex = new THREE.CanvasTexture(monCv);
    monTex.colorSpace = THREE.SRGBColorSpace;
    const monScr = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.36),
      new THREE.MeshBasicMaterial({ map: monTex })
    );
    monScr.position.set(-0.10, 1.06, -0.16);
    deskGrp.add(monScr);

    // Доп. боковые мониторы (включаются при апгрейде стола в «Интерьере»)
    const sideMonL = new THREE.Group();
    addPart(sideMonL, new THREE.BoxGeometry(0.42, 0.34, 0.03), metalMat, 0, 0, 0);
    const sideScrL = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.29), new THREE.MeshBasicMaterial({ color: '#1b3859' }));
    sideScrL.position.set(0, 0, 0.017); sideMonL.add(sideScrL);
    sideMonL.position.set(-0.62, 1.04, -0.09); sideMonL.rotation.y = 0.38; sideMonL.visible = false;
    deskGrp.add(sideMonL);

    const sideMonR = new THREE.Group();
    addPart(sideMonR, new THREE.BoxGeometry(0.42, 0.34, 0.03), metalMat, 0, 0, 0);
    const sideScrR = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.29), new THREE.MeshBasicMaterial({ color: '#1c4234' }));
    sideScrR.position.set(0, 0, 0.017); sideMonR.add(sideScrR);
    sideMonR.position.set(0.42, 1.04, -0.09); sideMonR.rotation.y = -0.38; sideMonR.visible = false;
    deskGrp.add(sideMonR);

    // Ключи от тачки и кружка кофе на столе
    const keysGrp = new THREE.Group();
    addPart(keysGrp, new THREE.BoxGeometry(0.06, 0.012, 0.032), new THREE.MeshStandardMaterial({ color: '#181d28', roughness: 0.3 }), 0, 0, 0);
    addPart(keysGrp, new THREE.TorusGeometry(0.018, 0.004, 8, 16), brassMat, 0.042, 0, 0, Math.PI / 2);
    keysGrp.position.set(0.32, 0.795, 0.14);
    deskGrp.add(keysGrp);

    // Кофейная кружка на столе
    addPart(deskGrp, new THREE.CylinderGeometry(0.04, 0.036, 0.085, 14), pillowMat, -0.52, 0.83, 0.14);
    addPart(deskGrp, new THREE.CylinderGeometry(0.033, 0.033, 0.008, 12), new THREE.MeshStandardMaterial({ color: '#2b180e', roughness: 0.2 }), -0.52, 0.87, 0.14);

    // Записка от Саньки на столе
    addPart(deskGrp, new THREE.BoxGeometry(0.16, 0.006, 0.12), new THREE.MeshStandardMaterial({ color: '#f2e3b6', roughness: 0.85 }), 0.44, 0.792, -0.02, 0, -0.22);
    addPart(deskGrp, new THREE.BoxGeometry(0.08, 0.14, 0.04), metalMat, -0.10, 0.84, -0.18);
    addPart(deskGrp, new THREE.BoxGeometry(0.46, 0.02, 0.16), metalMat, -0.10, 0.80, 0.08); // клавиатура
    // Стул перед столом
    addPart(deskGrp, new THREE.BoxGeometry(0.46, 0.05, 0.44), woodDarkMat, -0.05, 0.46, 0.56);
    addPart(deskGrp, new THREE.BoxGeometry(0.46, 0.46, 0.05), woodDarkMat, -0.05, 0.70, 0.76);
    [[-0.20, 0.38], [0.14, 0.38], [-0.20, 0.74], [0.14, 0.74]].forEach(([cx, cz]) => {
      addPart(deskGrp, new THREE.BoxGeometry(0.04, 0.45, 0.04), metalMat, cx, 0.225, cz);
    });
    scene.add(deskGrp);
    builtInGroups.desk_set = deskGrp;

    // Настольная лампа с тёплым абажуром
    const lampGrp = new THREE.Group();
    lampGrp.position.set(ROOM.lamp.x, ROOM.lamp.y, ROOM.lamp.z);
    addPart(lampGrp, new THREE.CylinderGeometry(0.08, 0.10, 0.03, 16), brassMat, 0, 0.02, 0);
    addPart(lampGrp, new THREE.CylinderGeometry(0.015, 0.015, 0.30, 10), brassMat, 0, 0.17, 0);
    const lampShadeMat = new THREE.MeshStandardMaterial({ color: '#ffcf86', emissive: '#e59a38', emissiveIntensity: 0.75, roughness: 0.4, side: THREE.DoubleSide });
    addPart(lampGrp, new THREE.ConeGeometry(0.15, 0.19, 18, 1, true), lampShadeMat, 0, 0.34, 0);
    scene.add(lampGrp);
    builtInGroups.desk_lamp = lampGrp;

    // Живые мелочи (бутылки, кружка, коробка, постер на стене)
    const propsGrp = new THREE.Group();
    propsGrp.position.set(ROOM.props.x, ROOM.props.y, ROOM.props.z);
    const glassGreen = new THREE.MeshStandardMaterial({ color: '#2c6b48', roughness: 0.18, metalness: 0.1 });
    addPart(propsGrp, new THREE.CylinderGeometry(0.035, 0.038, 0.22, 12), glassGreen, 0.28, 0.11, 0.14);
    addPart(propsGrp, new THREE.CylinderGeometry(0.032, 0.035, 0.19, 12), glassGreen, 0.36, 0.095, 0.08);
    addPart(propsGrp, new THREE.CylinderGeometry(0.045, 0.042, 0.095, 12), pillowMat, -0.45, 0.05, 0.16); // кружка
    // Постер на задней стене правее окна
    const posterTex = makeCanvasTex(256, 320, (gx, pw, ph) => {
      gx.fillStyle = '#141926'; gx.fillRect(0, 0, pw, ph);
      const pg = gx.createLinearGradient(0, 0, pw, ph);
      pg.addColorStop(0, '#2a1829'); pg.addColorStop(1, '#10243d');
      gx.fillStyle = pg; gx.fillRect(14, 14, pw - 28, ph - 28);
      gx.fillStyle = '#e5a443'; gx.fillRect(28, ph - 78, pw - 56, 4);
      gx.fillStyle = '#f0f3fa'; gx.font = '700 26px "JetBrains Mono",monospace'; gx.textAlign = 'center';
      gx.fillText('STREET', pw / 2, ph - 46);
    });
    const posterMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.88), new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.5 }));
    posterMesh.position.set(0.82 - ROOM.props.x, 1.72 - ROOM.props.y, -ROOM.d / 2 + 0.025 - ROOM.props.z);
    propsGrp.add(posterMesh);
    scene.add(propsGrp);
    builtInGroups.props_clutter = propsGrp;

    // 3. КУХОННЫЙ УГОЛ (левый ближний край)
    const kitGrp = new THREE.Group();
    kitGrp.position.set(ROOM.kitchen.x, 0, ROOM.kitchen.z);
    addPart(kitGrp, new THREE.BoxGeometry(0.76, 0.86, 1.56), kitchenMat, -0.58, 0.43, 0);
    addPart(kitGrp, new THREE.BoxGeometry(0.80, 0.05, 1.60), counterMat, -0.58, 0.88, 0);
    addPart(kitGrp, new THREE.BoxGeometry(0.38, 0.58, 1.48), kitchenMat, -0.76, 1.82, 0); // верхние шкафы
    addPart(kitGrp, new THREE.BoxGeometry(0.46, 0.02, 0.52), metalMat, -0.56, 0.91, -0.35); // плита
    addPart(kitGrp, new THREE.BoxGeometry(0.42, 0.03, 0.44), new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.2, metalness: 0.7 }), -0.56, 0.90, 0.36); // мойка
    // Кофеварка на кухонной столешнице (интерактивная точка бафа!)
    addPart(kitGrp, new THREE.BoxGeometry(0.24, 0.32, 0.28), new THREE.MeshStandardMaterial({ color: '#1e2330', roughness: 0.35, metalness: 0.55 }), -0.54, 1.06, 0.02);
    addPart(kitGrp, new THREE.BoxGeometry(0.14, 0.04, 0.16), brassMat, -0.46, 1.18, 0.02);
    const cofLed = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.06), new THREE.MeshBasicMaterial({ color: '#3cc47c' }));
    cofLed.position.set(-0.41, 1.13, 0.02); kitGrp.add(cofLed);
    scene.add(kitGrp);
    builtInGroups.kitchen_corner = kitGrp;

    // 3B. СТЕНА ТРОФЕЕВ, КУБКОВ БОССОВ И КАРТОЧЕК АВТОПАРКА НАД КРОВАТЬЮ/СТОЛОМ
    const trophyShelfGrp = new THREE.Group();
    trophyShelfGrp.position.set(-1.35, 1.78, bz + 0.14);
    addPart(trophyShelfGrp, new THREE.BoxGeometry(1.48, 0.045, 0.24), woodDarkMat, 0, 0, 0);
    const trophyItemsGrp = new THREE.Group();
    trophyShelfGrp.add(trophyItemsGrp);
    scene.add(trophyShelfGrp);

    // Неоновая / атмосферная полоса подсветки под потолком задней стены
    const neonBarMat = new THREE.MeshBasicMaterial({ color: '#e5a443' });
    const neonBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.032, 0.025), neonBarMat);
    neonBar.position.set(0, ROOM.h - 0.11, bz + 0.04);
    scene.add(neonBar);

    // Слой дождя/тумана за окном (динамическая погода)
    const rainCv = document.createElement('canvas'); rainCv.width = 256; rainCv.height = 192;
    const rainCtx = rainCv.getContext('2d');
    const rainTex = new THREE.CanvasTexture(rainCv);
    const winWeatherMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM.window.w, ROOM.window.h),
      new THREE.MeshBasicMaterial({ map: rainTex, transparent: true, opacity: 0.55, depthWrite: false })
    );
    winWeatherMesh.position.set(ROOM.window.x, ROOM.window.y, bz + 0.035);
    scene.add(winWeatherMesh);

    // 4. КОВЁР С ТКАНЫМ УЗОРОМ В ЦЕНТРЕ
    const rugTex = makeCanvasTex(256, 256, (rx, rw, rh) => {
      rx.fillStyle = '#472531'; rx.fillRect(0, 0, rw, rh);
      rx.strokeStyle = '#8b4e60'; rx.lineWidth = 10; rx.strokeRect(18, 18, rw - 36, rh - 36);
      rx.strokeStyle = '#d4a35e'; rx.lineWidth = 3; rx.strokeRect(32, 32, rw - 64, rh - 64);
      rx.strokeStyle = 'rgba(255,255,255,0.06)'; rx.lineWidth = 2;
      for (let y = 8; y < rh; y += 8) { rx.beginPath(); rx.moveTo(0, y); rx.lineTo(rw, y); rx.stroke(); }
    });
    const rugGrp = new THREE.Group();
    const rugMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 1.75),
      new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 })
    );
    rugMesh.rotation.x = -Math.PI / 2;
    rugMesh.position.set(ROOM.rug.x, 0.008, ROOM.rug.z);
    rugMesh.receiveShadow = true;
    rugGrp.add(rugMesh);
    scene.add(rugGrp);
    builtInGroups.rug = rugGrp;

    // 5. ЯРКО ВИДИМАЯ ДВЕРЬ ВЫХОДА С НАЛИЧНИКОМ, РУЧКОЙ, ТЁПЛЫМ СВЕТИЛЬНИКОМ И ТАБЛИЧКОЙ «ВЫХОД»
    const doorFrameGrp = new THREE.Group();
    const doorTrimMat = new THREE.MeshStandardMaterial({ color: '#4a3529', roughness: 0.55 });
    const dcx = ROOM.door.x, dh = ROOM.door.h, dw = ROOM.door.w;
    addPart(doorFrameGrp, new THREE.BoxGeometry(dw + 0.18, 0.10, 0.10), doorTrimMat, dcx, dh + 0.04, bz + 0.05);
    addPart(doorFrameGrp, new THREE.BoxGeometry(0.09, dh + 0.08, 0.10), doorTrimMat, dcx - dw / 2 - 0.04, dh / 2, bz + 0.05);
    addPart(doorFrameGrp, new THREE.BoxGeometry(0.09, dh + 0.08, 0.10), doorTrimMat, dcx + dw / 2 + 0.04, dh / 2, bz + 0.05);

    // Светящаяся табличка «ВЫХОД» над дверью и коврик у порога — чтобы выход сразу бросался в глаза!
    const exitSignTex = makeCanvasTex(256, 72, (ex, ew, eh) => {
      ex.fillStyle = '#12291f'; ex.fillRect(0, 0, ew, eh);
      ex.strokeStyle = '#3cc47c'; ex.lineWidth = 5; ex.strokeRect(3, 3, ew - 6, eh - 6);
      ex.fillStyle = '#c9f8df'; ex.font = '700 34px "JetBrains Mono",monospace';
      ex.textAlign = 'center'; ex.textBaseline = 'middle';
      ex.fillText('ВЫХОД', ew / 2, eh / 2 + 2);
    });
    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.19),
      new THREE.MeshBasicMaterial({ map: exitSignTex })
    );
    exitSign.position.set(dcx, dh + 0.24, bz + 0.06);
    doorFrameGrp.add(exitSign);

    const doorLight = new THREE.PointLight('#ffd28c', 5.8, 5.2, 1.5);
    doorLight.position.set(dcx, dh + 0.18, bz + 0.45);
    doorFrameGrp.add(doorLight);

    // Коврик у двери
    const matMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 0.62),
      new THREE.MeshStandardMaterial({ color: '#2b3346', roughness: 0.92 })
    );
    matMesh.rotation.x = -Math.PI / 2;
    matMesh.position.set(dcx, 0.009, bz + 0.46);
    doorFrameGrp.add(matMesh);
    scene.add(doorFrameGrp);

    // Полотно двери внутри doorPivot (открывается плавно на петлях!)
    const doorLeafGrp = new THREE.Group();
    const doorLeafMat = new THREE.MeshStandardMaterial({ color: '#5b3f2f', roughness: 0.56, metalness: 0.08 });
    const doorPanelMat = new THREE.MeshStandardMaterial({ color: '#463024', roughness: 0.62 });
    addPart(doorLeafGrp, new THREE.BoxGeometry(dw - 0.02, dh - 0.02, 0.055), doorLeafMat, -dw / 2, dh / 2, 0);
    addPart(doorLeafGrp, new THREE.BoxGeometry(dw * 0.68, dh * 0.30, 0.07), doorPanelMat, -dw / 2, dh * 0.72, 0);
    addPart(doorLeafGrp, new THREE.BoxGeometry(dw * 0.68, dh * 0.36, 0.07), doorPanelMat, -dw / 2, dh * 0.29, 0);
    // Латунная дверная ручка и замок
    addPart(doorLeafGrp, new THREE.BoxGeometry(0.13, 0.032, 0.11), brassMat, -dw + 0.14, 1.02, 0.04);
    doorPivot.add(doorLeafGrp);
    builtInGroups.door_assembly = doorLeafGrp;

    // 6. ВСТРОЕННЫЙ 2.5D/3D ПЕРСОНАЖ С БРЕНДОВЫМ ГАРДЕРОБОМ, АКСЕССУАРАМИ, КЛЮЧАМИ И СТОЙКАМИ
    const builtInChar = new THREE.Group();
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#2d3b59', roughness: 0.72 });
    const hoodieMat = new THREE.MeshStandardMaterial({ color: '#1b2232', roughness: 0.82 });
    const jeansMat  = new THREE.MeshStandardMaterial({ color: '#1d2538', roughness: 0.85 });
    const shoeMat   = new THREE.MeshStandardMaterial({ color: '#e8edf7', roughness: 0.50 });
    const shoeSubMat= new THREE.MeshStandardMaterial({ color: '#c4ccd9', roughness: 0.55 });
    const skinMat   = new THREE.MeshStandardMaterial({ color: '#d8a684', roughness: 0.68 });
    const handMat   = new THREE.MeshStandardMaterial({ color: '#d8a684', roughness: 0.68 });
    const hairMat   = new THREE.MeshStandardMaterial({ color: '#1a1514', roughness: 0.85 });
    const headAccMat= new THREE.MeshStandardMaterial({ color: '#252d40', roughness: 0.65 });
    const headSubMat= new THREE.MeshStandardMaterial({ color: '#e5a443', roughness: 0.45 });
    const glassMat  = new THREE.MeshStandardMaterial({ color: '#111520', roughness: 0.15, metalness: 0.7 });

    const charBody = new THREE.Group();
    builtInChar.add(charBody);

    // Ноги (широкие карго/деним + кроссовки с контрастной подошвой)
    const legL = new THREE.Group(); legL.position.set(-0.11, 0.78, 0);
    const pantL = addPart(legL, new THREE.BoxGeometry(0.16, 0.72, 0.17), jeansMat, 0, -0.36, 0);
    const shoeL = addPart(legL, new THREE.BoxGeometry(0.17, 0.10, 0.27), shoeMat, 0, -0.73, 0.04);
    const soleL = addPart(legL, new THREE.BoxGeometry(0.18, 0.04, 0.285), shoeSubMat, 0, -0.77, 0.045);
    const legR = new THREE.Group(); legR.position.set(0.11, 0.78, 0);
    const pantR = addPart(legR, new THREE.BoxGeometry(0.16, 0.72, 0.17), jeansMat, 0, -0.36, 0);
    const shoeR = addPart(legR, new THREE.BoxGeometry(0.17, 0.10, 0.27), shoeMat, 0, -0.73, 0.04);
    const soleR = addPart(legR, new THREE.BoxGeometry(0.18, 0.04, 0.285), shoeSubMat, 0, -0.77, 0.045);
    charBody.add(legL, legR);

    // Торс (худи / оверсайз-лонг / пуховик Canada Goose / гоночная куртка)
    const torsoMain = addPart(charBody, new THREE.BoxGeometry(0.44, 0.56, 0.24), jacketMat, 0, 1.07, 0);
    const torsoSub  = addPart(charBody, new THREE.BoxGeometry(0.18, 0.53, 0.252), hoodieMat, 0, 1.06, 0.006);
    const pufferRibs = new THREE.Group();
    [-0.14, 0.0, 0.14].forEach(ry => addPart(pufferRibs, new THREE.BoxGeometry(0.48, 0.11, 0.28), jacketMat, 0, 1.07 + ry, 0));
    pufferRibs.visible = false;
    charBody.add(pufferRibs);
    const longHem = addPart(charBody, new THREE.BoxGeometry(0.44, 0.16, 0.23), jacketMat, 0, 0.76, 0);
    longHem.visible = false;

    // Шея, голова, волосы и сменные головные уборы / очки
    addPart(charBody, new THREE.CylinderGeometry(0.06, 0.065, 0.10, 12), skinMat, 0, 1.40, 0);
    addPart(charBody, new THREE.BoxGeometry(0.20, 0.23, 0.21), skinMat, 0, 1.54, 0.01);
    const hairMesh = addPart(charBody, new THREE.BoxGeometry(0.215, 0.10, 0.225), hairMat, 0, 1.63, -0.005);

    const capGrp = new THREE.Group();
    addPart(capGrp, new THREE.BoxGeometry(0.22, 0.09, 0.23), headAccMat, 0, 1.65, 0.0);
    addPart(capGrp, new THREE.BoxGeometry(0.21, 0.028, 0.12), headSubMat, 0, 1.61, 0.14);
    capGrp.visible = false; charBody.add(capGrp);

    const beanieGrp = new THREE.Group();
    addPart(beanieGrp, new THREE.BoxGeometry(0.22, 0.13, 0.23), headAccMat, 0, 1.66, 0);
    addPart(beanieGrp, new THREE.BoxGeometry(0.23, 0.045, 0.24), headSubMat, 0, 1.61, 0);
    beanieGrp.visible = false; charBody.add(beanieGrp);

    const maskGrp = new THREE.Group();
    addPart(maskGrp, new THREE.BoxGeometry(0.215, 0.245, 0.225), headAccMat, 0, 1.55, 0.01);
    addPart(maskGrp, new THREE.BoxGeometry(0.14, 0.055, 0.02), skinMat, 0, 1.56, 0.12);
    maskGrp.visible = false; charBody.add(maskGrp);

    const helmetGrp = new THREE.Group();
    addPart(helmetGrp, new THREE.BoxGeometry(0.26, 0.26, 0.27), headAccMat, 0, 1.56, 0.01);
    addPart(helmetGrp, new THREE.BoxGeometry(0.21, 0.085, 0.03), headSubMat, 0, 1.56, 0.145);
    helmetGrp.visible = false; charBody.add(helmetGrp);

    const glassesMesh = addPart(charBody, new THREE.BoxGeometry(0.18, 0.045, 0.04), glassMat, 0, 1.565, 0.122);
    glassesMesh.visible = false;

    // Левая рука + ключи от тачки (для стойки «Крутит ключи»)
    const armL = new THREE.Group(); armL.position.set(-0.28, 1.30, 0);
    addPart(armL, new THREE.BoxGeometry(0.12, 0.48, 0.13), jacketMat, 0, -0.22, 0);
    addPart(armL, new THREE.BoxGeometry(0.085, 0.10, 0.095), handMat, 0, -0.49, 0.01);
    const spinKeys = new THREE.Group();
    addPart(spinKeys, new THREE.TorusGeometry(0.022, 0.005, 8, 14), brassMat, 0, 0, 0);
    addPart(spinKeys, new THREE.BoxGeometry(0.024, 0.065, 0.012), metalMat, 0, -0.048, 0);
    spinKeys.position.set(0, -0.52, 0.05);
    spinKeys.visible = false;
    armL.add(spinKeys);
    charBody.add(armL);

    // Правая рука со светящимся смартфоном
    const armR = new THREE.Group(); armR.position.set(0.28, 1.30, 0);
    armR.rotation.x = -0.58;
    addPart(armR, new THREE.BoxGeometry(0.12, 0.42, 0.13), jacketMat, 0, -0.19, 0);
    addPart(armR, new THREE.BoxGeometry(0.085, 0.09, 0.095), handMat, 0, -0.42, 0.03);
    const handPhone = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.145, 0.014),
      new THREE.MeshStandardMaterial({ color: '#111622', emissive: '#6ec4ff', emissiveIntensity: 0.9, roughness: 0.2 })
    );
    handPhone.position.set(-0.02, -0.45, 0.09);
    handPhone.rotation.x = -0.35;
    Object.defineProperty(handPhone, 'visible', { get() { return false; }, set() {} });
    armR.rotation.x = -0.08;
    armR.add(handPhone);
    charBody.add(armR);

    ST.player.builtInRig = {
      root: builtInChar, body: charBody, legL, legR, armL, armR, handPhone, spinKeys,
      mats: { jacketMat, hoodieMat, jeansMat, shoeMat, shoeSubMat, skinMat, handMat, hairMat, headAccMat, headSubMat, glassMat },
      parts: { pantL, pantR, shoeL, shoeR, soleL, soleR, torsoMain, torsoSub, pufferRibs, longHem, hairMesh, capGrp, beanieGrp, maskGrp, helmetGrp, glassesMesh }
    };

    ST.customRefs = {
      woodDarkMat, woodWarmMat, fabricBedMat, lampShadeMat, neonBarMat,
      bedGrp, deskGrp, sideMonL, sideMonR, rugMesh, posterMesh, trophyItemsGrp,
      monCv, monCtx, monTex, rainCv, rainCtx, rainTex, winWeatherMesh, brassMat, metalMat,
      makeCanvasTex, addPart
    };

    // Загрузка glTF/GLB моделей мебели и мелочей
    loadGlbAsset('bed', ASSET_PATHS.models.bed, g => {
      if (builtInGroups.bed) builtInGroups.bed.visible = false;
      g.scene.position.set(ROOM.bed.x, 0, ROOM.bed.z);
      g.scene.rotation.y = ROOM.bed.ry;
      scene.add(g.scene);
    });
    loadGlbAsset('desk_set', ASSET_PATHS.models.desk_set, g => {
      if (builtInGroups.desk_set) builtInGroups.desk_set.visible = false;
      g.scene.position.set(ROOM.desk.x, 0, ROOM.desk.z);
      scene.add(g.scene);
    });
    loadGlbAsset('kitchen_corner', ASSET_PATHS.models.kitchen_corner, g => {
      if (builtInGroups.kitchen_corner) builtInGroups.kitchen_corner.visible = false;
      g.scene.position.set(ROOM.kitchen.x, 0, ROOM.kitchen.z);
      g.scene.rotation.y = ROOM.kitchen.ry;
      scene.add(g.scene);
    });
    loadGlbAsset('rug', ASSET_PATHS.models.rug, g => {
      if (builtInGroups.rug) builtInGroups.rug.visible = false;
      g.scene.position.set(ROOM.rug.x, 0.006, ROOM.rug.z);
      scene.add(g.scene);
    });
    loadGlbAsset('desk_lamp', ASSET_PATHS.models.desk_lamp, g => {
      if (builtInGroups.desk_lamp) builtInGroups.desk_lamp.visible = false;
      g.scene.position.set(ROOM.lamp.x, ROOM.lamp.y, ROOM.lamp.z);
      scene.add(g.scene);
    });
    loadGlbAsset('props_clutter', ASSET_PATHS.models.props_clutter, g => {
      if (builtInGroups.props_clutter) builtInGroups.props_clutter.visible = false;
      g.scene.position.set(ROOM.props.x, ROOM.props.y, ROOM.props.z);
      scene.add(g.scene);
    });
    loadGlbAsset('door_assembly', ASSET_PATHS.models.door_assembly, g => {
      if (builtInGroups.door_assembly) builtInGroups.door_assembly.visible = false;
      g.scene.position.set(-ROOM.door.w / 2, 0, 0);
      doorPivot.add(g.scene);
    });

    // Корневой узел персонажа + контактная тень под ногами + свет экрана телефона в руке
    const playerRoot = new THREE.Group();
    playerRoot.position.set(ST.player.x, 0, ST.player.z);
    scene.add(playerRoot);
    ST.player.root = playerRoot;
    if (ST.player.builtInRig) playerRoot.add(ST.player.builtInRig.root);

    // 2.5D-персонаж: многослойная кукла (char2d.js) вместо кубиков; при ошибке остаётся старая модель
    try {
      if (window.NDChar2D) {
        const ch = window.NDChar2D.create();
        const tex = new THREE.CanvasTexture(ch.canvas);
        if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace; else if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
        const K = 1.82 / 242;
        const spMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, depthWrite: true });
        spMat.color.set('#d9d3e6');
        const spMesh = new THREE.Mesh(new THREE.PlaneGeometry(window.NDChar2D.W * K, window.NDChar2D.H * K), spMat);
        spMesh.position.y = 119 * K; spMesh.renderOrder = 3;
        playerRoot.add(spMesh);
        ch.setOutfit(window.NDData?.getEquippedOutfit?.(getND()?.S));
        ST.player.sprite = { ch, tex, mesh: spMesh, key: '', t0: 0, rev: 0, hx: 0, hz: 1 };
        if (ST.player.builtInRig) ST.player.builtInRig.root.visible = false;
      }
    } catch (e) { ST.player.sprite = null; }

    const pShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.85),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.78, depthWrite: false })
    );
    pShadow.rotation.x = -Math.PI / 2;
    pShadow.position.y = 0.008;
    playerRoot.add(pShadow);

    // Мягкий свет от экрана телефона в руке персонажа
    const phoneGlow = new THREE.PointLight('#6ec4ff', 0, 1.9, 2); phoneGlow.visible = false;
    phoneGlow.position.set(0.22, 1.12, 0.24);
    playerRoot.add(phoneGlow);
    ST.player.phoneLight = phoneGlow;

    // Загрузка скелетной модели персонажа (Mixamo glTF/GLB) и телефона в его руке
    loadGlbAsset('character_player', ASSET_PATHS.models.character_player, gltf => {
      if (ST.player.builtInRig) ST.player.builtInRig.root.visible = false;
      const model = gltf.scene;
      playerRoot.add(model);

      // Скелетные клипы анимации: Idle, Walk, Phone, OpenDoor
      if (Array.isArray(gltf.animations) && gltf.animations.length) {
        const mixer = new THREE.AnimationMixer(model);
        ST.player.mixer = mixer;
        gltf.animations.forEach(clip => {
          const nm = clip.name.toLowerCase();
          if (nm.includes('idle')) ST.player.clips.idle = mixer.clipAction(clip);
          else if (nm.includes('walk') || nm.includes('run')) ST.player.clips.walk = mixer.clipAction(clip);
          else if (nm.includes('phone') || nm.includes('text')) ST.player.clips.phone = mixer.clipAction(clip);
          else if (nm.includes('door') || nm.includes('open')) ST.player.clips.door = mixer.clipAction(clip);
        });
        if (!ST.player.clips.idle) ST.player.clips.idle = mixer.clipAction(gltf.animations[0]);
        switchPlayerClip('idle', 0);
      }

      // Находим кость правой кисти для крепления телефона в руке
      let handBone = null;
      model.traverse(o => {
        if (o.isBone && /righthand|hand_r|hand\.r/i.test(o.name)) handBone = o;
      });
      ST.player.handBone = handBone;

      // Прикрепляем смартфон к кисти персонажа
      if (false && ST.player.phoneNode && handBone) { // телефон в руке убран
        handBone.add(ST.player.phoneNode);
        ST.player.phoneNode.position.set(0.03, 0.08, 0.02);
      }
    });

    loadGlbAsset('smartphone', ASSET_PATHS.models.smartphone, gltf => {
      const ph = gltf.scene;
      ST.player.phoneNode = ph;
      if (ST.player.handBone) {
        ST.player.handBone.add(ph);
        ph.position.set(0.03, 0.08, 0.02);
      } else {
        ph.position.set(0.22, 1.10, 0.22);
        playerRoot.add(ph);
      }
    });

    ST.ready = true;
    ST.booting = false;
    if (ST.fbCanvas) ST.fbCanvas.style.display = 'none';
    refreshCustomization();
    window.addEventListener('resize', onResize);
    if (ST.visible) startLoop();
  }

  function refreshCustomization() {
    const ND = getND();
    if (!ND?.S) return;

    // 1. Обновляем 3D-гардероб персонажа
    const rig = ST.player?.builtInRig;
    const outfit = window.NDData?.getEquippedOutfit?.(ND.S);
    if (ST.player?.sprite && outfit) { ST.player.sprite.ch.setOutfit(outfit); ST.player.sprite.rev++; }
    if (rig && outfit) {
      const { mats, parts } = rig;
      if (outfit.top?.col) mats.jacketMat.color.set(outfit.top.col);
      if (outfit.top?.sub) mats.hoodieMat.color.set(outfit.top.sub);
      parts.pufferRibs.visible = outfit.top?.kind === 'puffer';
      parts.longHem.visible = outfit.top?.kind === 'long';

      if (outfit.bottom?.col) mats.jeansMat.color.set(outfit.bottom.col);
      const isBaggy = outfit.bottom?.kind === 'denim' || outfit.bottom?.id === 'bot_rick_cargo';
      parts.pantL.scale.set(isBaggy ? 1.18 : 1, 1, isBaggy ? 1.18 : 1);
      parts.pantR.scale.set(isBaggy ? 1.18 : 1, 1, isBaggy ? 1.18 : 1);

      if (outfit.shoes?.col) mats.shoeMat.color.set(outfit.shoes.col);
      if (outfit.shoes?.sub) mats.shoeSubMat.color.set(outfit.shoes.sub);
      const isChunky = ['track', 'curb', 'b22', 'b30', 'geo'].includes(outfit.shoes?.kind);
      parts.shoeL.scale.set(isChunky ? 1.15 : 1, isChunky ? 1.25 : 1, isChunky ? 1.12 : 1);
      parts.shoeR.scale.set(isChunky ? 1.15 : 1, isChunky ? 1.25 : 1, isChunky ? 1.12 : 1);
      parts.soleL.scale.set(isChunky ? 1.18 : 1, isChunky ? 1.45 : 1, isChunky ? 1.14 : 1);
      parts.soleR.scale.set(isChunky ? 1.18 : 1, isChunky ? 1.45 : 1, isChunky ? 1.14 : 1);

      const hk = outfit.head?.kind || 'none';
      if (outfit.head?.col) mats.headAccMat.color.set(outfit.head.col);
      if (outfit.head?.sub) mats.headSubMat.color.set(outfit.head.sub);
      parts.capGrp.visible = hk === 'cap';
      parts.beanieGrp.visible = hk === 'beanie';
      parts.maskGrp.visible = hk === 'mask';
      parts.helmetGrp.visible = hk === 'helmet';
      parts.hairMesh.visible = hk === 'none';

      if (outfit.hair?.col) mats.hairMat.color.set(outfit.hair.col);
      parts.hairMesh.scale.y = outfit.hair?.kind === 'wave' ? 1.35 : (outfit.hair?.kind === 'crop' ? 1.12 : 1);

      const gk = outfit.glasses?.kind || 'none';
      parts.glassesMesh.visible = gk !== 'none' && hk !== 'helmet';
      if (outfit.glasses?.col) mats.glassMat.color.set(outfit.glasses.col);

      const gvk = outfit.gloves?.kind || 'none';
      mats.handMat.color.set(gvk === 'none' ? '#d8a684' : (outfit.gloves?.col || '#1b1d24'));

      rig.spinKeys.visible = outfit.pose?.id === 'ps_keys';
    }

    // 2. Обновляем 2.5D/3D интерьер квартиры
    const cr = ST.customRefs;
    const intr = window.NDData?.getEquippedInterior?.(ND.S);
    if (cr && intr && ST.THREE) {
      const THREE = ST.THREE;
      if (intr.bed?.col) cr.fabricBedMat.color.set(intr.bed.col);
      if (intr.bed?.frame) cr.woodDarkMat.color.set(intr.bed.frame);
      if (cr.bedGrp) cr.bedGrp.scale.set(intr.bed?.style === 'king' ? 1.08 : 1, intr.bed?.style === 'sofa' ? 0.92 : 1, 1);

      if (intr.desk?.wood) cr.woodWarmMat.color.set(intr.desk.wood);
      const mons = Number(intr.desk?.monitors) || 1;
      cr.sideMonL.visible = mons >= 2;
      cr.sideMonR.visible = mons >= 3;

      if (intr.light?.lampCol && ST.lampLight) ST.lampLight.color.set(intr.light.lampCol);
      if (intr.light?.lampCol) { cr.lampShadeMat.color.set(intr.light.lampCol); cr.lampShadeMat.emissive.set(intr.light.lampCol); }
      if (intr.light?.hemiTop && ST.hemiLight) ST.hemiLight.color.set(intr.light.hemiTop);
      if (intr.light?.accent) cr.neonBarMat.color.set(intr.light.accent);

      // Ковёр
      if (cr.rugMesh && intr.rug) {
        const nt = cr.makeCanvasTex(256, 256, (rx, rw, rh) => {
          rx.fillStyle = intr.rug.c1 || '#472531'; rx.fillRect(0, 0, rw, rh);
          rx.strokeStyle = intr.rug.c2 || '#8b4e60'; rx.lineWidth = 10; rx.strokeRect(18, 18, rw - 36, rh - 36);
          rx.strokeStyle = intr.rug.c3 || '#d4a35e'; rx.lineWidth = 3; rx.strokeRect(32, 32, rw - 64, rh - 64);
          rx.strokeStyle = 'rgba(255,255,255,0.06)'; rx.lineWidth = 2;
          for (let y = 8; y < rh; y += 8) { rx.beginPath(); rx.moveTo(0, y); rx.lineTo(rw, y); rx.stroke(); }
        });
        cr.rugMesh.material.map?.dispose?.();
        cr.rugMesh.material.map = nt;
        cr.rugMesh.material.needsUpdate = true;
      }

      // Постер на стене
      if (cr.posterMesh && intr.poster) {
        const curCar = window.NDData?.CARS?.[ND.S.cur] || { n: 'STREET', hp: 150 };
        const pt = cr.makeCanvasTex(256, 320, (gx, pw, ph) => {
          gx.fillStyle = '#121722'; gx.fillRect(0, 0, pw, ph);
          const pg = gx.createLinearGradient(0, 0, pw, ph);
          if (intr.poster.kind === 'mycar') { pg.addColorStop(0, '#172742'); pg.addColorStop(1, '#261422'); }
          else if (intr.poster.kind === 'map') { pg.addColorStop(0, '#0f2620'); pg.addColorStop(1, '#101b2e'); }
          else { pg.addColorStop(0, '#2a1829'); pg.addColorStop(1, '#10243d'); }
          gx.fillStyle = pg; gx.fillRect(14, 14, pw - 28, ph - 28);
          if (intr.poster.kind === 'map') {
            gx.strokeStyle = 'rgba(60,196,124,0.55)'; gx.lineWidth = 3;
            gx.beginPath(); gx.moveTo(32, 70); gx.lineTo(120, 125); gx.lineTo(210, 95); gx.lineTo(190, 210); gx.stroke();
            gx.fillStyle = '#e5a443';
            [[32, 70], [120, 125], [210, 95], [190, 210]].forEach(([mx, my]) => { gx.beginPath(); gx.arc(mx, my, 6, 0, Math.PI * 2); gx.fill(); });
          } else if (intr.poster.kind === 'mycar') {
            gx.fillStyle = '#e5a443'; gx.fillRect(36, 152, pw - 72, 26);
            gx.fillStyle = '#141926'; gx.beginPath(); gx.arc(76, 180, 16, 0, Math.PI * 2); gx.arc(pw - 76, 180, 16, 0, Math.PI * 2); gx.fill();
            gx.fillStyle = '#f5d593'; gx.font = '700 18px "JetBrains Mono",monospace'; gx.textAlign = 'center';
            gx.fillText(String(curCar.n || 'CAR').slice(0, 16), pw / 2, 118);
          }
          gx.fillStyle = '#e5a443'; gx.fillRect(28, ph - 78, pw - 56, 4);
          gx.fillStyle = '#f0f3fa'; gx.font = '700 22px "JetBrains Mono",monospace'; gx.textAlign = 'center';
          gx.fillText(intr.poster.kind === 'mycar' ? `${ND.stats?.(ND.S.cur)?.hp || curCar.hp} HP` : (intr.poster.kind === 'map' ? 'NIGHT MAP' : 'STREET'), pw / 2, ph - 46);
        });
        cr.posterMesh.material.map?.dispose?.();
        cr.posterMesh.material.map = pt;
        cr.posterMesh.material.needsUpdate = true;
      }

      // 3D-полка трофеев (кубки за боссов + рамки редких авто из кейсов)
      if (cr.trophyItemsGrp) {
        while (cr.trophyItemsGrp.children.length) cr.trophyItemsGrp.remove(cr.trophyItemsGrp.children[0]);
        const defeated = Object.keys(ND.S?.exp?.story?.defeatedBosses || {}).filter(k => ND.S.exp.story.defeatedBosses[k]);
        const cupCount = Math.min(5, defeated.length);
        for (let i = 0; i < cupCount; i++) {
          const cx = -0.58 + i * 0.22;
          const cupMat = i === 4 ? new THREE.MeshStandardMaterial({ color: '#ffd56b', roughness: 0.2, metalness: 0.92 }) : cr.brassMat;
          cr.addPart(cr.trophyItemsGrp, new THREE.CylinderGeometry(0.055, 0.032, 0.11, 12), cupMat, cx, 0.11, 0);
          cr.addPart(cr.trophyItemsGrp, new THREE.CylinderGeometry(0.042, 0.05, 0.03, 12), cr.metalMat, cx, 0.04, 0);
        }
        const hist = (ND.S?.exp?.caseHistory || []).slice(0, 3);
        hist.forEach((h, idx) => {
          const mx = 0.24 + idx * 0.20;
          const cardMat = new THREE.MeshStandardMaterial({ color: h.col || '#4da3ff', emissive: h.col || '#4da3ff', emissiveIntensity: 0.25, roughness: 0.4 });
          cr.addPart(cr.trophyItemsGrp, new THREE.BoxGeometry(0.14, 0.18, 0.02), cardMat, mx, 0.12, -0.04);
        });
      }
    }
  }

  let _lastMonDraw = 0, _newsTick = 0;
  function stepRoomLiveDetails(nowSec) {
    const cr = ST.customRefs;
    if (!cr || nowSec - _lastMonDraw < 0.18) return;
    _lastMonDraw = nowSec;
    _newsTick += 6;

    const ND = getND();
    const g = cr.monCtx;
    if (g && ND?.S) {
      g.fillStyle = '#0a1222'; g.fillRect(0, 0, 256, 148);
      g.fillStyle = '#152542'; g.fillRect(0, 0, 256, 26);
      g.fillStyle = '#7dd3fc'; g.font = '700 13px "JetBrains Mono",monospace'; g.textAlign = 'left';
      g.fillText('DRAG NEWS · LIVE', 10, 18);

      const car = window.NDData?.CARS?.[ND.S.cur] || { n: 'Авто' };
      const st = ND.stats?.(ND.S.cur) || { hp: 120, pi: 100 };
      const noto = window.NDData?.getCarNotoriety?.(ND.S, ND.S.cur) || 0;
      const buff = window.NDData?.getCoffeeBuff?.(ND.S);

      g.fillStyle = '#f0f4fc'; g.font = '700 14px "JetBrains Mono",monospace';
      g.fillText(String(car.n || '').slice(0, 20), 10, 52);
      g.fillStyle = '#e5a443'; g.font = '600 12px "JetBrains Mono",monospace';
      g.fillText(`${st.hp} л.с. · PI ${st.pi} · Слух ${noto}%`, 10, 74);
      g.fillStyle = buff ? '#3cc47c' : '#8e9bb5';
      g.fillText(buff ? `БАФ: ${buff.label} (${buff.racesLeft})` : 'Кофеварка на кухне готова', 10, 98);

      g.fillStyle = '#111b30'; g.fillRect(0, 118, 256, 30);
      const ticker = 'НОЧНЫЕ СТАРТЫ В ЦЕНТРЕ · НОВЫЕ ЛОТЫ У ПЕРЕКУПОВ · В ПРОМЗОНЕ ВЛАЖНЫЙ АСФАЛЬТ · САНЬКА ЖДЁТ НА СВЯЗИ · ';
      g.fillStyle = '#f5d593'; g.font = '600 12px "JetBrains Mono",monospace';
      const off = -(_newsTick % 620);
      g.fillText(ticker + ticker, off, 138);
      cr.monTex.needsUpdate = true;
    }

    const rg = cr.rainCtx;
    if (rg) {
      const mode = Math.floor(Date.now() / 120000) % 3;
      rg.clearRect(0, 0, 256, 192);
      if (mode === 0) {
        rg.strokeStyle = 'rgba(175,215,255,0.48)'; rg.lineWidth = 1.4;
        rg.beginPath();
        for (let k = 0; k < 24; k++) {
          const rx = ((k * 37 + nowSec * 18) % 256);
          const ry = ((k * 53 + nowSec * 190) % 192);
          rg.moveTo(rx, ry); rg.lineTo(rx - 4, ry + 14);
        }
        rg.stroke();
      } else if (mode === 1) {
        const fg = rg.createLinearGradient(0, 80, 0, 192);
        fg.addColorStop(0, 'rgba(165,188,215,0)');
        fg.addColorStop(1, 'rgba(165,188,215,0.38)');
        rg.fillStyle = fg; rg.fillRect(0, 80, 256, 112);
      }
      cr.rainTex.needsUpdate = true;
    }
  }

  function switchPlayerClip(name, fade = 0.22) {
    const p = ST.player;
    if (!p.mixer || !p.clips[name] || p.curClip === name) return;
    const prev = p.clips[p.curClip];
    const next = p.clips[name];
    next.reset().fadeIn(fade).play();
    if (prev) prev.fadeOut(fade);
    p.curClip = name;
  }

  // =========================================================================
  // 5. УПРАВЛЕНИЕ ПАЛЬЦЕМ (ПРОТЯЖКА ПО ЭКРАНУ + КОЛЛИЗИИ + НАЖАТИЕ НА ТЕЛЕФОН)
  // =========================================================================
  function clampWalkPoint(x, z) {
    let cx = Math.max(ROOM.walkMinX, Math.min(ROOM.walkMaxX, x));
    let cz = Math.max(ROOM.walkMinZ, Math.min(ROOM.walkMaxZ, z));
    const pad = 0.26;
    for (const b of COLLIDERS) {
      if (cx > b.x0 - pad && cx < b.x1 + pad && cz > b.z0 - pad && cz < b.z1 + pad) {
        const dL = Math.abs(cx - (b.x0 - pad));
        const dR = Math.abs((b.x1 + pad) - cx);
        const dT = Math.abs(cz - (b.z0 - pad));
        const dB = Math.abs((b.z1 + pad) - cz);
        const mn = Math.min(dL, dR, dT, dB);
        if (mn === dL) cx = b.x0 - pad;
        else if (mn === dR) cx = b.x1 + pad;
        else if (mn === dT) cz = b.z0 - pad;
        else cz = b.z1 + pad;
      }
    }
    return { x: cx, z: cz };
  }

  function screenToFloor(clientX, clientY) {
    if (ST.ready && ST.THREE && ST.camera && ST.raycaster) {
      const ndc = new ST.THREE.Vector2(
        (clientX / window.innerWidth) * 2 - 1,
        -(clientY / window.innerHeight) * 2 + 1
      );
      ST.raycaster.setFromCamera(ndc, ST.camera);
      const hit = new ST.THREE.Vector3();
      if (!ST.raycaster.ray.intersectPlane(ST.floorPlane, hit)) return null;
      return clampWalkPoint(hit.x, hit.z);
    }
    const nx = (clientX / Math.max(1, window.innerWidth) - 0.5) * 6.0;
    const ny = ((clientY / Math.max(1, window.innerHeight)) - 0.72) / 0.24;
    return clampWalkPoint(nx, Math.max(ROOM.walkMinZ, Math.min(ROOM.walkMaxZ, ny * 1.8)));
  }

  function fallbackWorldToScreen(wx, wy, wz) {
    const w = window.innerWidth, h = window.innerHeight;
    const depth = (wz - ROOM.walkMinZ) / Math.max(0.1, ROOM.walkMaxZ - ROOM.walkMinZ);
    return {
      x: w * 0.5 + (wx / 3.2) * (w * (0.36 + depth * 0.10)),
      y: h * (0.71 + depth * 0.16) - wy * (h * 0.14),
      visible: true
    };
  }

  function drawFallbackHome() {
    const cv = ST.fbCanvas, g = ST.fbCtx;
    if (!cv || !g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth, h = window.innerHeight;
    const tw = Math.round(w * dpr), th = Math.round(h * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const hs = window.NDPhone?.getHomeState?.();
    if (window.NDR?.drawHomeStage) {
      window.NDR.drawHomeStage(g, w, h, hs?.def, hs?.hasHomeWs);
    } else {
      g.fillStyle = '#0e131f'; g.fillRect(0, 0, w, h);
    }

    // Кольцо цели под пальцем на полу
    if (ST.floorMarkerAlpha > 0.02) {
      const mPos = fallbackWorldToScreen(ST.player.targetX, 0, ST.player.targetZ);
      g.strokeStyle = `rgba(229,164,67,${ST.floorMarkerAlpha.toFixed(2)})`;
      g.lineWidth = 2;
      g.beginPath(); g.ellipse(mPos.x, mPos.y, 18, 7, 0, 0, Math.PI * 2); g.stroke();
    }

    // Контактная тень позиции персонажа + свечение телефона (без примитивных фигур!)
    const pPos = fallbackWorldToScreen(ST.player.x, 0, ST.player.z);
    const shG = g.createRadialGradient(pPos.x, pPos.y, 2, pPos.x, pPos.y, 26);
    shG.addColorStop(0, 'rgba(0,0,0,0.72)'); shG.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shG; g.beginPath(); g.ellipse(pPos.x, pPos.y, 26, 9, 0, 0, Math.PI * 2); g.fill();

    const phG = g.createRadialGradient(pPos.x + 12, pPos.y - 52, 2, pPos.x + 12, pPos.y - 52, 28);
    phG.addColorStop(0, 'rgba(110,196,255,0.65)'); phG.addColorStop(1, 'rgba(110,196,255,0)');
    g.fillStyle = phG; g.beginPath(); g.arc(pPos.x + 12, pPos.y - 52, 28, 0, Math.PI * 2); g.fill();
  }

  function getHandWorldPos(outVec) {
    const p = ST.player;
    if (p.handBone && ST.THREE) {
      p.handBone.getWorldPosition(outVec);
      return outVec;
    }
    const sinY = Math.sin(p.yaw), cosY = Math.cos(p.yaw);
    outVec.set(p.x + cosY * 0.24 + sinY * 0.16, 1.14, p.z - sinY * 0.24 + cosY * 0.16);
    return outVec;
  }

  function worldToScreen(vec3) {
    if (!ST.camera || !vec3) return { x: -999, y: -999, visible: false };
    const v = vec3.clone().project(ST.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      visible: v.z >= -1 && v.z <= 1
    };
  }

  function isTapOnHandPhone(clientX, clientY) {
    if (!ST.THREE || !ST.camera) return false;
    const pos = getHandWorldPos(new ST.THREE.Vector3());
    const scr = worldToScreen(pos);
    return scr.visible && Math.hypot(clientX - scr.x, clientY - scr.y) <= 46;
  }

  function bindTouchWalkControls(stageEl) {
    const hideWalkHint = () => document.getElementById('ndWalkHint')?.classList.add('fade');

    stageEl.addEventListener('pointerdown', e => {
      if (!ST.visible || window.NDPhone?.isOpen?.() || ST.door.busy) return;
      if (e.target.closest('.nd-world-anchor')) return;
      window.NDAudio?.init?.();

      // Прямое касание телефона в руке персонажа раскрывает его на весь экран
      if (isTapOnHandPhone(e.clientX, e.clientY)) {
        openPhoneFromHand();
        return;
      }
      // Прямое касание двери (на задней стене) сразу ведёт персонажа к выходу
      if (ST.ready && ST.THREE && ST.camera) {
        const dSc = worldToScreen(new ST.THREE.Vector3(ROOM.door.x, ROOM.door.h * 0.55, ROOM.door.z));
        if (dSc.visible && Math.hypot(e.clientX - dSc.x, e.clientY - dSc.y) <= 72) {
          ST.player.targetX = ROOM.door.x;
          ST.player.targetZ = ROOM.door.z + 0.75;
          ST.floorMarkerAlpha = 0.9;
          hideWalkHint();
          return;
        }
      }

      ST.drag.active = true;
      ST.drag.pid = e.pointerId;
      ST.drag.startX = e.clientX;
      ST.drag.startY = e.clientY;
      ST.drag.moved = false;
      try { stageEl.setPointerCapture(e.pointerId); } catch {}

      const pt = screenToFloor(e.clientX, e.clientY);
      if (pt) {
        ST.player.targetX = pt.x;
        ST.player.targetZ = pt.z;
        ST.floorMarkerAlpha = 0.85;
        hideWalkHint();
      }
    });

    stageEl.addEventListener('pointermove', e => {
      if (!ST.drag.active || e.pointerId !== ST.drag.pid) return;
      if (Math.hypot(e.clientX - ST.drag.startX, e.clientY - ST.drag.startY) > 6) ST.drag.moved = true;
      const pt = screenToFloor(e.clientX, e.clientY);
      if (pt) {
        ST.player.targetX = pt.x;
        ST.player.targetZ = pt.z;
        ST.floorMarkerAlpha = 0.9;
      }
    });

    const endDrag = e => {
      if (!ST.drag.active || e.pointerId !== ST.drag.pid) return;
      ST.drag.active = false;
      ST.drag.pid = -1;
    };
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);
  }

  // =========================================================================
  // 6. ОТКРЫТИЕ ТЕЛЕФОНА ИЗ РУКИ + МИРОВАЯ КАРТОЧКА У ДВЕРИ (ГАРАЖ / КАРТА)
  // =========================================================================
  function openPhoneFromHand() {
    if (ST.door.busy) return;
    ST.player.phoneFocus = 1;
    switchPlayerClip('phone', 0.16);
    // Плавное раскрытие телефона на весь экран без руки поверх интерфейса
    setTimeout(() => {
      window.NDPhone?.open?.();
    }, 140);
  }

  function onPhoneClosed() {
    ST.player.phoneFocus = 0;
    switchPlayerClip(ST.player.walking ? 'walk' : 'idle', 0.22);
  }

  function handleDoorChoice(choice) {
    if (ST.door.busy) return;
    const ND = getND();
    ST.door.busy = true;
    ST.door.openTarget = 1;
    switchPlayerClip('door', 0.15);
    window.NDAudio?.beep?.(320, 0.08, 'triangle', 0.04);

    // Хук для Части 3 (детализированный проход в гараж и 4–6 сек выезд на карту)
    if (typeof window.NDDoorFlow?.trigger === 'function') {
      window.NDDoorFlow.trigger(choice, () => {
        ST.door.busy = false;
        ST.door.openTarget = 0;
      });
      return;
    }

    setTimeout(() => {
      ST.door.busy = false;
      ST.door.openTarget = 0;
      hide();
      if (choice === 'garage') {
        ND?.enterGarage?.();
      } else if (choice === 'district') {
        window.NDPhone?.setLocation?.('district');
      } else {
        window.NDPhone?.setLocation?.('global');
      }
    }, 780);
  }

  // =========================================================================
  // 7. DOM СЦЕНЫ И МИРОВЫХ ПОДСКАЗОК
  // =========================================================================
  function ensureDom() {
    if (ST.container) return;
    injectStyles();

    const el = document.createElement('div');
    el.id = 'ndHomeStage';
    el.className = 'nd-home-stage hidden';
    el.innerHTML = `
      <canvas id="ndHomeCv"></canvas>
      <canvas id="ndHomeFb" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none"></canvas>
      <div class="nd-home-toptag" id="ndHomeTopTag"><b>Однушка</b> · Центр, д. 1</div>
      <div class="nd-walk-hint" id="ndWalkHint">Ведите пальцем по полу к двери «ВЫХОД» или коснитесь телефона</div>

      <div class="nd-world-anchor is-hidden" id="ndWorldPhone">
        <button class="nd-world-chip" id="ndWorldPhoneBtn">
          <svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18h3"/></svg>
          <span>Телефон</span>
        </button>
      </div>

      <div class="nd-world-anchor is-hidden" id="ndWorldDoor">
        <div class="nd-door-card">
          <div class="nd-door-title">ВЫХОД ИЗ ДОМА</div>
          <button class="nd-door-btn" data-door="garage">
            <span>Гараж</span>
            <svg viewBox="0 0 24 24"><path d="M4 16v-4l2.2-5h11.6L20 12v4z"/><path d="M7 12h10"/></svg>
          </button>
          <button class="nd-door-btn" data-door="district">
            <span>Жилой район (2.5D)</span>
            <svg viewBox="0 0 24 24"><path d="M3.5 11.2L12 4l8.5 7.2"/><path d="M6 10v10h12V10"/></svg>
          </button>
          <button class="nd-door-btn primary" data-door="global">
            <span>Глобальная карта (2D)</span>
            <svg viewBox="0 0 24 24"><path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z"/></svg>
          </button>
        </div>
      </div>

      <button class="nd-home-photo-btn" id="ndHomePhotoBtn">Фоторежим</button>
      <div class="nd-home-photo-bar hidden" id="ndHomePhotoBar">
        <button id="ndHpZoomOut">Зум −</button>
        <button id="ndHpZoomIn">Зум +</button>
        <button id="ndHpAngle">Ракурс</button>
        <button class="ok" id="ndHpExit">Выход</button>
      </div>

      <div class="nd-world-anchor is-hidden" id="ndWorldCoffee">
        <button class="nd-world-chip" id="ndWorldCoffeeBtn"><span>Кофеварка · Баф</span></button>
      </div>
      <div class="nd-world-anchor is-hidden" id="ndWorldNotes">
        <button class="nd-world-chip" id="ndWorldNotesBtn"><span>Записки Саньки</span></button>
      </div>

      <div class="nd-home-modal hidden" id="ndHomeModal">
        <div class="nd-home-mcard" id="ndHomeMCard"></div>
      </div>`;
    document.body.appendChild(el);

    ST.container = el;
    ST.canvas = el.querySelector('#ndHomeCv');
    ST.fbCanvas = el.querySelector('#ndHomeFb');
    ST.fbCtx = ST.fbCanvas ? ST.fbCanvas.getContext('2d') : null;
    ST.promptPhone = el.querySelector('#ndWorldPhone');
    ST.promptDoor = el.querySelector('#ndWorldDoor');

    el.querySelector('#ndWorldPhoneBtn').onclick = e => {
      e.stopPropagation();
      window.NDAudio?.init?.();
      openPhoneFromHand();
    };
    ST.promptDoor.addEventListener('click', e => {
      const b = e.target.closest('[data-door]');
      if (!b) return;
      e.stopPropagation();
      window.NDAudio?.init?.();
      handleDoorChoice(b.dataset.door);
    });

    ST.promptCoffee = el.querySelector('#ndWorldCoffee');
    ST.promptNotes = el.querySelector('#ndWorldNotes');
    ST.homeModal = el.querySelector('#ndHomeModal');
    ST.homeMCard = el.querySelector('#ndHomeMCard');
    ST.photo = { active: false, zoom: 1.0, angleIdx: 0 };

    const closeHomeModal = () => ST.homeModal?.classList.add('hidden');
    ST.homeModal.addEventListener('click', e => { if (e.target === ST.homeModal) closeHomeModal(); });

    const openCoffeeModal = () => {
      const ND = getND(); if (!ND?.S) return;
      const curB = window.NDData?.getCoffeeBuff?.(ND.S);
      ST.homeMCard.innerHTML = `
        <b>Кофеварка и холодильник</b>
        <div class="hm-note">${curB ? `Активен баф: <b>${curB.label}</b> (осталось заездов: ${curB.racesLeft}).` : 'Выпей кофе или энергетик перед выездом, чтобы получить временный бонус на 3 заезда.'}</div>
        <button class="hm-btn primary" id="hmCofGrip">Двойной эспрессо · +5% к старту (3 заезда)</button>
        <button class="hm-btn good" id="hmCofRep">Ночной энергетик · +10% к репутации (3 заезда)</button>
        <button class="hm-btn" id="hmModalClose">Закрыть</button>`;
      ST.homeModal.classList.remove('hidden');
      ST.homeMCard.querySelector('#hmCofGrip').onclick = () => {
        window.NDData?.setCoffeeBuff?.(ND.S, 'grip'); ND.save?.();
        window.NDAudio?.beep?.(760, 0.1, 'triangle', 0.06);
        ND.say('Баф активен: +5% зацеп на старте (3 заезда)', 2.0);
        closeHomeModal();
      };
      ST.homeMCard.querySelector('#hmCofRep').onclick = () => {
        window.NDData?.setCoffeeBuff?.(ND.S, 'rep'); ND.save?.();
        window.NDAudio?.beep?.(820, 0.1, 'triangle', 0.06);
        ND.say('Баф активен: +10% к репутации (3 заезда)', 2.0);
        closeHomeModal();
      };
      ST.homeMCard.querySelector('#hmModalClose').onclick = closeHomeModal;
    };

    const openNotesModal = () => {
      const ND = getND(); if (!ND?.S) return;
      const nxt = window.NDStory?.getNextStep?.();
      const noto = window.NDData?.getCarNotoriety?.(ND.S, ND.S.cur) || 0;
      const def = window.NDData?.getCarDefect?.(ND.S, ND.S.cur);
      const carN = window.NDData?.CARS?.[ND.S.cur]?.n || 'текущая тачка';
      ST.homeMCard.innerHTML = `
        <b>Записки от Саньки и связных</b>
        <div class="hm-note"><b>Санька:</b> «${nxt?.allDone ? 'Весь город уже знает твоё имя — держи планку и собирай редкие тачки.' : `Следующая цель по сюжету: ${nxt?.step?.title || 'Ночной старт'}. Не перекручивай старт на влажных секторах.`}»</div>
        <div class="hm-note"><b>Слух по городу (${carN}):</b> ${noto}% — ${noto >= 60 ? 'копы активно ищут эту машину! Заедь в Подполье или смени цвет в Гараже, чтобы сбросить ориентировку.' : 'пока тихо, полиция не выделяет тебя в потоке.'}</div>
        ${def ? `<div class="hm-note" style="border-color:rgba(209,59,76,.5)"><b>Заметка механика:</b> ${def.revealed ? `Найден дефект — ${def.name}. Почини в Гараже.` : 'С б/у тачкой что-то нечисто — проверь её в Гараже или на первом заезде.'}</div>` : ''}
        <button class="hm-btn primary" id="hmGoStyle">Открыть Гардероб / Стиль</button>
        <button class="hm-btn" id="hmNotesClose">Закрыть</button>`;
      ST.homeModal.classList.remove('hidden');
      ST.homeMCard.querySelector('#hmGoStyle').onclick = () => { closeHomeModal(); window.NDPhone?.open?.('wardrobe'); };
      ST.homeMCard.querySelector('#hmNotesClose').onclick = closeHomeModal;
    };

    el.querySelector('#ndWorldCoffeeBtn').onclick = e => { e.stopPropagation(); window.NDAudio?.init?.(); openCoffeeModal(); };
    el.querySelector('#ndWorldNotesBtn').onclick = e => { e.stopPropagation(); window.NDAudio?.init?.(); openNotesModal(); };

    const setPhotoMode = on => {
      ST.photo.active = !!on;
      el.classList.toggle('is-photo', ST.photo.active);
      el.querySelector('#ndHomePhotoBar')?.classList.toggle('hidden', !ST.photo.active);
      const edge = document.getElementById('ndPhoneEdge');
      if (edge) edge.style.visibility = ST.photo.active ? 'hidden' : '';
    };
    el.querySelector('#ndHomePhotoBtn').onclick = e => { e.stopPropagation(); setPhotoMode(true); };
    el.querySelector('#ndHpExit').onclick = e => { e.stopPropagation(); ST.photo.zoom = 1.0; ST.photo.angleIdx = 0; setPhotoMode(false); };
    el.querySelector('#ndHpZoomIn').onclick = e => { e.stopPropagation(); ST.photo.zoom = Math.max(0.55, +(ST.photo.zoom - 0.15).toFixed(2)); };
    el.querySelector('#ndHpZoomOut').onclick = e => { e.stopPropagation(); ST.photo.zoom = Math.min(1.35, +(ST.photo.zoom + 0.15).toFixed(2)); };
    el.querySelector('#ndHpAngle').onclick = e => { e.stopPropagation(); ST.photo.angleIdx = (ST.photo.angleIdx + 1) % 3; };

    bindTouchWalkControls(el);
    ST.mounted = true;
  }

  // =========================================================================
  // 8. ОСНОВНОЙ ЦИКЛ 3D-РЕНДЕРА, ФИЗИКА ХОДЬБЫ, МИРОВЫЕ ПРОЕКЦИИ И АВТО-FPS
  // =========================================================================
  function stepQualityWatchdog(dt) {
    ST.fpsFrames++;
    ST.fpsAccum += dt;
    if (ST.fpsAccum < 2.0) return;
    const fps = ST.fpsFrames / ST.fpsAccum;
    ST.fpsFrames = 0;
    ST.fpsAccum = 0;

    if (fps < 29 && ST.quality !== 'low') {
      ST.lowFpsStreak++;
      if (ST.lowFpsStreak >= 2) {
        ST.lowFpsStreak = 0;
        const nextQ = ST.quality === 'high' ? 'med' : 'low';
        applyQuality(nextQ);
      }
    } else {
      ST.lowFpsStreak = 0;
    }
  }

  function applyQuality(tier) {
    if (!QUALITY_CFG[tier] || !ST.renderer) return;
    ST.quality = tier;
    const cfg = QUALITY_CFG[tier];
    ST.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dpr));
    ST.renderer.shadowMap.enabled = cfg.shadows;
    if (!cfg.bloom) ST.composer = null;
    onResize();
  }

  function onResize() {
    if (!ST.renderer || !ST.camera) return;
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    ST.camera.aspect = w / h;
    ST.camera.fov = (w / h) < 0.7 ? 56 : 42;
    ST.camera.updateProjectionMatrix();
    ST.renderer.setSize(w, h, false);
    if (ST.composer) ST.composer.setSize(w, h);
  }

  function updateSimulation(dt) {
    const p = ST.player;
    const dx = p.targetX - p.x;
    const dz = p.targetZ - p.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.06 && !window.NDPhone?.isOpen?.() && !ST.door.busy) {
      const wantSpeed = Math.min(p.maxSpeed, dist * 3.4);
      p.speed += (wantSpeed - p.speed) * Math.min(1, dt * 10);
      const step = Math.min(dist, p.speed * dt);
      const nx = p.x + (dx / dist) * step;
      const nz = p.z + (dz / dist) * step;
      const clamped = clampWalkPoint(nx, nz);
      p.x = clamped.x;
      p.z = clamped.z;

      const wantYaw = Math.atan2(dx, dz);
      let dYaw = wantYaw - p.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      p.yaw += dYaw * Math.min(1, dt * 11);

      p.walking = true;
      p.stepPhase += dt * (p.speed * 4.4);
      switchPlayerClip('walk', 0.18);
    } else {
      p.speed *= Math.exp(-12 * dt);
      if (p.speed < 0.04) {
        p.speed = 0;
        p.walking = false;
        if (!ST.door.busy && !window.NDPhone?.isOpen?.()) switchPlayerClip('idle', 0.22);
      }
    }

    if (p.root) {
      p.root.position.set(p.x, 0, p.z);
      p.root.rotation.y = p.yaw;
    }
    if (p.sprite) {
      try {
        const sp = p.sprite;
        sp.mesh.rotation.y = -p.yaw;
        const dx = p.x - (sp.px ?? p.x), dz = p.z - (sp.pz ?? p.z);
        sp.px = p.x; sp.pz = p.z;
        if (Math.hypot(dx, dz) > 0.0008) { sp.hx = dx; sp.hz = dz; }
        const view = Math.abs(sp.hx) > Math.abs(sp.hz) * 1.1 ? (sp.hx > 0 ? 'right' : 'left') : (sp.hz > 0 ? 'front' : 'back');
        const poseId = window.NDData?.getEquippedOutfit?.(getND()?.S)?.pose?.id || 'ps_chill';
        const nowMs = performance.now();
        const key = view + '|' + (p.walking ? Math.round((p.stepPhase || 0) * 5) : 'i') + '|' + poseId + '|' + sp.rev;
        if (key !== sp.key || (!p.walking && nowMs - sp.t0 > 90)) {
          sp.ch.draw({ view, phase: p.stepPhase || 0, walking: !!p.walking, pose: poseId, t: nowMs });
          sp.tex.needsUpdate = true; sp.key = key; sp.t0 = nowMs;
        }
      } catch (e) { p.sprite = null; if (p.builtInRig) p.builtInRig.root.visible = true; }
    }
    if (p.mixer) p.mixer.update(dt);
    if (p.builtInRig && p.builtInRig.root.visible) {
      const rig = p.builtInRig;
      if (p.walking) {
        const sw = Math.sin(p.stepPhase) * 0.55;
        rig.legL.rotation.x = sw;
        rig.legR.rotation.x = -sw;
        rig.armL.rotation.x = -sw * 0.75;
        rig.armR.rotation.x = -0.45 + sw * 0.25;
        rig.body.position.y = Math.abs(Math.cos(p.stepPhase)) * 0.045;
      } else {
        const poseId = window.NDData?.getEquippedOutfit?.(getND()?.S)?.pose?.id || 'ps_chill';
        const nowMs = performance.now();
        rig.legL.rotation.x *= 0.82;
        rig.legR.rotation.x *= 0.82;
        if (poseId === 'ps_keys') {
          rig.armL.rotation.x += (-0.65 - rig.armL.rotation.x) * Math.min(1, dt * 8);
          rig.armR.rotation.x += (-0.52 - rig.armR.rotation.x) * Math.min(1, dt * 8);
          if (rig.spinKeys) rig.spinKeys.rotation.z = nowMs * 0.009;
          rig.body.position.y = Math.sin(nowMs * 0.0028) * 0.016;
        } else if (poseId === 'ps_ready') {
          rig.armL.rotation.x += (-0.18 - rig.armL.rotation.x) * Math.min(1, dt * 8);
          rig.armR.rotation.x += (-0.42 - rig.armR.rotation.x) * Math.min(1, dt * 8);
          rig.body.position.y = Math.sin(nowMs * 0.0042) * 0.022;
        } else {
          rig.armL.rotation.x *= 0.82;
          rig.armR.rotation.x += (-0.58 - rig.armR.rotation.x) * Math.min(1, dt * 8);
          rig.body.position.y = Math.sin(nowMs * 0.0025) * 0.014;
        }
      }
    }

    // Плавное затухание кольца цели на полу
    if (ST.floorMarker) {
      ST.floorMarker.position.set(p.targetX, 0.012, p.targetZ);
      if (!ST.drag.active) ST.floorMarkerAlpha = Math.max(0, ST.floorMarkerAlpha - dt * 2.2);
      ST.floorMarker.material.opacity = ST.floorMarkerAlpha;
      const s = 0.92 + Math.sin(performance.now() * 0.008) * 0.08;
      ST.floorMarker.scale.set(s, s, 1);
    }

    // Дверь: близость, плавное открывание и свет коридора
    const dDoor = Math.hypot(p.x - ROOM.door.x, p.z - (ROOM.door.z + 0.55));
    ST.door.near = dDoor <= ROOM.door.triggerDist && !window.NDPhone?.isOpen?.();
    ST.door.openVal += (ST.door.openTarget - ST.door.openVal) * Math.min(1, dt * 5.2);
    if (ST.door.pivot) ST.door.pivot.rotation.y = -ST.door.openVal * 1.32;
    if (ST.door.hallLight) ST.door.hallLight.intensity = ST.door.openVal * 8.5;

    // Мягкий живой свет лампы + живой монитор и погода за окном
    const t = performance.now() * 0.001;
    if (ST.lampLight) ST.lampLight.intensity = 7.0 + Math.sin(t * 2.3) * 0.22;
    stepRoomLiveDetails(t);

    // Плавное 2.5D-сопровождение камеры за персонажем + фоторежим / зум к телефону
    if (ST.camera && ST.THREE) {
      const f = p.phoneFocus;
      const pz = ST.photo?.active ? ST.photo.zoom : 1.0;
      const angOff = ST.photo?.active ? [0, -1.65, 1.65][ST.photo.angleIdx || 0] : 0;
      const baseCamX = p.x * 0.34 + angOff;
      const baseCamY = (3.52 - f * 1.15) * (ST.photo?.active ? Math.max(0.55, pz * 0.82) : 1);
      const baseCamZ = (6.25 - f * 1.75) * pz;
      ST.camera.position.x += (baseCamX - ST.camera.position.x) * Math.min(1, dt * 4.5);
      ST.camera.position.y += (baseCamY - ST.camera.position.y) * Math.min(1, dt * 5.0);
      ST.camera.position.z += (baseCamZ - ST.camera.position.z) * Math.min(1, dt * 5.0);

      const lookX = ST.photo?.active ? p.x * 0.72 : p.x * (0.35 + f * 0.55);
      const lookY = ST.photo?.active ? 1.05 : (0.88 + f * 0.28);
      const lookZ = ST.photo?.active ? p.z * 0.55 : (-0.55 + f * (p.z + 0.55));
      ST.camera.lookAt(lookX, lookY, lookZ);

      if (ST.cityParallaxMesh) {
        ST.cityParallaxMesh.position.x = ROOM.window.x - ST.camera.position.x * 0.14;
      }
    }

    // Обновляем мировые координаты подсказок (над телефоном в руке и над дверью)
    if (ST.promptPhone && ST.promptDoor) {
      const phoneOpen = !!window.NDPhone?.isOpen?.();

      // Подсказка над телефоном в руке
      const showPhonePrompt = !phoneOpen && !p.walking && !ST.door.near && !ST.door.busy;
      ST.promptPhone.classList.toggle('is-hidden', !showPhonePrompt);
      if (showPhonePrompt) {
        const sc = (ST.ready && ST.THREE)
          ? worldToScreen(getHandWorldPos(new ST.THREE.Vector3()).add(new ST.THREE.Vector3(0, 0.36, 0)))
          : fallbackWorldToScreen(p.x + 0.2, 1.48, p.z);
        const clampedX = Math.max(76, Math.min(window.innerWidth - 76, sc.x));
        const clampedY = Math.max(88, Math.min(window.innerHeight - 92, sc.y));
        ST.promptPhone.style.transform = `translate(${Math.round(clampedX)}px, ${Math.round(clampedY)}px) translate(-50%, -100%)`;
      }

      // Карточка выбора «Гараж / Глобальная карта» строго над дверью в мире
      const showDoorCard = ST.door.near && !phoneOpen && !ST.door.busy;
      ST.promptDoor.classList.toggle('is-hidden', !showDoorCard);
      if (showDoorCard) {
        const sc = (ST.ready && ST.THREE)
          ? worldToScreen(new ST.THREE.Vector3(ROOM.door.x, ROOM.door.h + 0.08, ROOM.door.z + 0.1))
          : fallbackWorldToScreen(ROOM.door.x, 1.9, ROOM.door.z);
        const clampedX = Math.max(122, Math.min(window.innerWidth - 122, sc.x));
        const clampedY = Math.max(176, Math.min(window.innerHeight - 108, sc.y));
        ST.promptDoor.style.transform = `translate(${Math.round(clampedX)}px, ${Math.round(clampedY)}px) translate(-50%, -100%)`;
      }

      if (ST.promptCoffee) {
        const nearCof = !phoneOpen && !ST.door.busy && !ST.photo?.active && Math.hypot(p.x - (ROOM.kitchen.x + 0.35), p.z - ROOM.kitchen.z) < 1.35;
        ST.promptCoffee.classList.toggle('is-hidden', !nearCof);
        if (nearCof) {
          const sc = (ST.ready && ST.THREE)
            ? worldToScreen(new ST.THREE.Vector3(ROOM.kitchen.x - 0.35, 1.38, ROOM.kitchen.z))
            : fallbackWorldToScreen(ROOM.kitchen.x, 1.35, ROOM.kitchen.z);
          ST.promptCoffee.style.transform = `translate(${Math.round(Math.max(82, Math.min(window.innerWidth - 82, sc.x)))}px, ${Math.round(Math.max(86, Math.min(window.innerHeight - 92, sc.y)))}px) translate(-50%, -100%)`;
        }
      }

      if (ST.promptNotes) {
        const nearNotes = !phoneOpen && !ST.door.busy && !ST.photo?.active && !ST.door.near && Math.hypot(p.x - ROOM.desk.x, p.z - (ROOM.desk.z + 0.55)) < 1.25;
        ST.promptNotes.classList.toggle('is-hidden', !nearNotes);
        if (nearNotes) {
          const sc = (ST.ready && ST.THREE)
            ? worldToScreen(new ST.THREE.Vector3(ROOM.desk.x + 0.25, 1.22, ROOM.desk.z))
            : fallbackWorldToScreen(ROOM.desk.x, 1.22, ROOM.desk.z);
          ST.promptNotes.style.transform = `translate(${Math.round(Math.max(82, Math.min(window.innerWidth - 82, sc.x)))}px, ${Math.round(Math.max(86, Math.min(window.innerHeight - 92, sc.y)))}px) translate(-50%, -100%)`;
        }
      }
    }
  }

  let lastHomeFbT = performance.now();
  function frame(now) {
    if (!ST.visible) { ST.raf = 0; return; }
    ST.raf = requestAnimationFrame(frame);
    if (document.hidden) { lastHomeFbT = now; return; }

    const dt = ST.ready && ST.clock ? Math.min(0.05, ST.clock.getDelta()) : Math.min(0.05, (now - lastHomeFbT) / 1000);
    lastHomeFbT = now;
    if (ST.ready) {
      stepQualityWatchdog(dt);
      updateSimulation(dt);
      if (ST.composer) ST.composer.render();
      else ST.renderer.render(ST.scene, ST.camera);
    } else {
      updateSimulation(dt);
      drawFallbackHome();
    }
  }

  function startLoop() {
    if (ST.raf) return;
    lastHomeFbT = performance.now();
    if (ST.clock) ST.clock.start();
    ST.raf = requestAnimationFrame(frame);
  }

  // =========================================================================
  // 9. ПОКАЗ / СКРЫТИЕ СЦЕНЫ ДОМА И АВТО-СИНХРОНИЗАЦИЯ С NDPhone
  // =========================================================================
  function show() {
    ensureDom();
    const hs = window.NDPhone?.getHomeState?.();
    const topTag = document.getElementById('ndHomeTopTag');
    if (topTag && hs?.def) {
      topTag.innerHTML = `<b>${hs.def.clsLabel || 'Квартира'}</b> · ${hs.def.name}`;
    }
    ST.visible = true;
    ST.container.classList.remove('hidden');
    window.NDMap?.setActive?.(false);
    // Край телефона внизу экрана остаётся единственным постоянным элементом (плюс прямое касание телефона в руке)
    window.NDPhone?.setHandPhoneMounted?.(false);
    startLoop();
    bootThreeScene();
    if (ST.ready) { onResize(); refreshCustomization(); }
    setTimeout(() => window.NDStory?.maybeStartPrologue?.(), 360);
  }

  function hide() {
    ST.visible = false;
    if (ST.raf) { cancelAnimationFrame(ST.raf); ST.raf = 0; }
    ST.container?.classList.add('hidden');
  }

  function syncWithGameMode() {
    const ND = getND();
    if (!ND) return;
    const cl = document.body.classList;
    const busy = cl.contains('inrace') || cl.contains('city') || cl.contains('drift') || cl.contains('gar-open') || cl.contains('sheet-open');
    const hs = window.NDPhone?.getHomeState?.();
    const shouldShow = !busy && !!hs?.hm?.atHome && ND.RT?.mode === 'map';
    if (shouldShow && !ST.visible) show();
    else if (!shouldShow && ST.visible) hide();
  }

  function install() {
    if (!window.ND || !window.NDPhone) { setTimeout(install, 140); return; }
    if (window.NDHomeScene?._installed) return;

    ensureDom();
    new MutationObserver(syncWithGameMode).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    setTimeout(syncWithGameMode, 120);
    if (!window.NDDoorFlow && !document.querySelector('script[src*="door_exit.js"]')) {
      const sc = document.createElement('script');
      sc.src = './door_exit.js?v=43';
      document.body.appendChild(sc);
    }
    if (!window.NDWorldMap && !document.querySelector('script[src*="world_map.js"]')) {
      const sc2 = document.createElement('script');
      sc2.src = './world_map.js?v=43';
      document.body.appendChild(sc2);
    }
    if (!window.NDStory && !document.querySelector('script[src*="story_system.js"]')) {
      const sc3 = document.createElement('script');
      sc3.src = './story_system.js?v=43';
      document.body.appendChild(sc3);
    }

    window.NDHomeScene = {
      _installed: true,
      show,
      hide,
      isVisible: () => ST.visible,
      openPhoneFromHand,
      onPhoneClosed,
      refreshCustomization,
      getQuality: () => ST.quality,
      setQuality: applyQuality,
      getMissingAssets: () => [...new Set(ST.missingAssets)],
      getPlayerPos: () => ({ x: ST.player.x, z: ST.player.z, yaw: ST.player.yaw }),
      setDoorOpen: v => { ST.door.openTarget = Math.max(0, Math.min(1, Number(v) || 0)); },
      walkToDoorway: () => {
        ST.player.targetX = ROOM.door.x;
        ST.player.targetZ = ROOM.door.z + 0.15;
        ST.door.openTarget = 1;
        switchPlayerClip('walk', 0.14);
      },
      ASSETS: ASSET_PATHS
    };
  }

  install();
})();
