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
      asphalt: { d: 'assets/home/textures/asphalt_02_diff_1k.webp',       n: 'assets/home/textures/asphalt_02_nor_gl_1k.webp',       r: 'assets/home/textures/asphalt_02_rough_1k.webp' },
      pavers:  { d: 'assets/home/textures/concrete_pavers_diff_1k.webp',  n: 'assets/home/textures/concrete_pavers_nor_gl_1k.webp',  r: 'assets/home/textures/concrete_pavers_rough_1k.webp' }
    },
    models: {
      character_player: 'assets/home/character_player.glb',
      courtyard_facade: 'assets/home/courtyard_facade.glb',
      garage_gate:      'assets/home/garage_gate.glb',
      street_lamp:      'assets/home/street_lamp.glb',
      courtyard_trees:  'assets/home/courtyard_trees.glb'
    }
  };

  const CUTOUT_CACHE = new Map();

  const ST = {
    running: false,
    mode: '', // 'map' | 'garage'
    aborted: false,
    THREE: null,
    ready: false,
    booting: false,
    ov: null,
    canvas: null,
    renderer: null,
    composer: null,
    scene: null,
    camera: null,
    clock: null,
    raf: 0,
    onFinishCb: null,
    missingAssets: [],

    // Сценические узлы двора
    skyMesh: null,
    farSkyline: null,
    nearSkyline: null,
    roadMesh: null,
    charRoot: null,
    charMixer: null,
    charClips: {},
    charCurClip: '',
    gateNode: null,
    gateGlow: null,

    // Машина игрока (прозрачный вырезанный спрайт + вращающиеся колёса + блики фар + тень + дым)
    carGroup: null,
    carBodyMesh: null,
    wheelRear: null,
    wheelFront: null,
    headlightBeam: null,
    headlightFlare: null,
    headlightSpot: null,
    tailGlow: null,
    smokePool: [],

    // Панель возврата/управления внутри гаража (минимальная, без дублирования нижнего меню)
    garageBar: null
  };

  function getND() { return window.ND; }
  function getCars() { return window.NDData?.CARS || []; }
  function carImgSrc(ci) {
    const c = getCars()[ci];
    return c?.src || ('cars/car_' + String(ci + 1).padStart(2, '0') + '.webp');
  }

  // =========================================================================
  // 1. СТИЛИ РОЛИКА ВЫЕЗДА (КНОПКА «ПРОПУСТИТЬ» ТОЛЬКО ВО ВРЕМЯ РОЛИКА) И ГАРАЖА
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndDoorFlowCss')) return;
    const st = document.createElement('style');
    st.id = 'ndDoorFlowCss';
    st.textContent = `
      .nd-exit-ov{
        position:fixed;inset:0;z-index:168;background:#05070d;
        overflow:hidden;opacity:0;pointer-events:none;
        transition:opacity .38s ease;
      }
      .nd-exit-ov.is-on{opacity:1;pointer-events:auto}
      .nd-exit-ov canvas{width:100%;height:100%;display:block}
      .nd-exit-fade{
        position:fixed;inset:0;z-index:170;background:#05070d;
        opacity:0;pointer-events:none;transition:opacity .36s ease;
      }
      .nd-exit-fade.is-black{opacity:1}

      /* Кнопка «Пропустить» появляется СТРОГО только во время ролика */
      .nd-exit-skip{
        position:fixed;right:16px;bottom:calc(20px + env(safe-area-inset-bottom, 0px));z-index:172;
        min-height:46px;padding:0 18px;border-radius:12px;
        background:rgba(12,16,26,.86);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
        border:1px solid rgba(229,164,67,.48);color:#f0f3fa;
        font:600 14px/1 "Inter",-apple-system,sans-serif;
        display:inline-flex;align-items:center;gap:8px;cursor:pointer;
        box-shadow:0 10px 26px rgba(0,0,0,.62);
      }
      .nd-exit-skip:active{transform:scale(.96);background:#1b2335}
      .nd-exit-skip.hidden{display:none!important}
      .nd-exit-skip svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}

      /* Ненавязчивая подпись этапа ролика (без эмодзи) */
      .nd-exit-sub{
        position:fixed;left:16px;right:152px;bottom:calc(22px + env(safe-area-inset-bottom, 0px));z-index:171;
        padding:10px 14px;border-radius:12px;
        background:rgba(10,14,22,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border:1px solid rgba(255,255,255,.10);color:#e2e8f5;
        font:500 14px/1.3 "Inter",-apple-system,sans-serif;
        pointer-events:none;
      }

      /* Компактная верхняя навигация внутри гаража (возврат в квартиру и выезд на карту) */
      .nd-gar-nav{
        position:fixed;left:12px;right:12px;top:calc(52px + env(safe-area-inset-top, 0px));z-index:76;
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        pointer-events:none;
      }
      .nd-gar-nav.hidden{display:none!important}
      .nd-gar-btn{
        pointer-events:auto;min-height:44px;padding:0 14px;border-radius:12px;
        background:rgba(14,18,28,.90);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border:1px solid #2b354d;color:#f0f3fa;
        font:600 14px/1 "Inter",-apple-system,sans-serif;
        display:inline-flex;align-items:center;gap:7px;cursor:pointer;
      }
      .nd-gar-btn:active{transform:scale(.96);background:#1d263a}
      .nd-gar-btn.primary{background:#e5a443;border-color:#f2be6b;color:#140e05;font-weight:700}
      .nd-gar-btn svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
      .nd-gar-cap{
        pointer-events:none;padding:6px 11px;border-radius:10px;
        background:rgba(14,18,28,.86);border:1px solid rgba(229,164,67,.42);
        color:#f5d593;font:600 13px/1 "JetBrains Mono",monospace;
      }
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // 2. ПОДГОТОВКА ПРОЗРАЧНОГО СПРАЙТА МАШИНЫ + ТОЧНЫЕ ВРАЩАЮЩИЕСЯ КОЛЁСА
  //    (Никаких белых прямоугольников вокруг машины!)
  // =========================================================================
  function prepareCarCutout(carIdx) {
    if (CUTOUT_CACHE.has(carIdx)) return Promise.resolve(CUTOUT_CACHE.get(carIdx));
    const src = carImgSrc(carIdx);
    return new Promise(resolve => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => {
        try {
          const cw = 768;
          const ch = Math.max(64, Math.round(cw * im.naturalHeight / Math.max(1, im.naturalWidth)));
          const cn = document.createElement('canvas');
          cn.width = cw; cn.height = ch;
          const ctx = cn.getContext('2d', { willReadFrequently: true });
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(im, 0, 0, cw, ch);

          // 1. BFS-очистка внешнего белого фона и белого просвета под днищем
          const img = ctx.getImageData(0, 0, cw, ch);
          const d = img.data;
          const total = cw * ch;
          const vis = new Uint8Array(total);
          const q = new Int32Array(total);
          let hd = 0, tl = 0;

          const isLightBg = p4 => {
            if (d[p4 + 3] < 14) return true;
            const r = d[p4], g = d[p4 + 1], b = d[p4 + 2];
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            return mn > 202 && (mx - mn) < 38;
          };
          const push = idx => {
            if (idx >= 0 && idx < total && !vis[idx] && isLightBg(idx * 4)) {
              vis[idx] = 1; q[tl++] = idx;
            }
          };
          const runBfs = () => {
            while (hd < tl) {
              const i = q[hd++], x = i % cw, y = (i - x) / cw;
              if (x > 0) push(i - 1);
              if (x < cw - 1) push(i + 1);
              if (y > 0) push(i - cw);
              if (y < ch - 1) push(i + cw);
            }
          };
          for (let x = 0; x < cw; x++) { push(x); push((ch - 1) * cw + x); }
          for (let y = 0; y < ch; y++) { push(y * cw); push(y * cw + cw - 1); }
          runBfs();

          // Вычисляем точный bbox кузова
          let minX = cw, maxX = 0, minY = ch, maxY = 0;
          for (let y = 0; y < ch; y++) {
            for (let x = 0; x < cw; x++) {
              const idx = y * cw + x;
              if (!vis[idx] && d[idx * 4 + 3] > 24) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX <= minX || maxY <= minY) { minX = 0; maxX = cw - 1; minY = 0; maxY = ch - 1; }
          const bw = maxX - minX, bh = maxY - minY;

          // Пробиваем замкнутый белый фон под порогами (не трогая диски колёс)
          const yUnder = minY + Math.floor(bh * 0.78);
          for (let y = yUnder; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
              const inWheel = (x >= minX + bw * 0.14 && x <= minX + bw * 0.28) || (x >= minX + bw * 0.72 && x <= minX + bw * 0.86);
              if (inWheel) continue;
              const idx = y * cw + x, p4 = idx * 4;
              if (!vis[idx] && d[p4 + 3] > 20) {
                const mn = Math.min(d[p4], d[p4 + 1], d[p4 + 2]);
                const mx = Math.max(d[p4], d[p4 + 1], d[p4 + 2]);
                if (mn > 210 && (mx - mn) < 35) push(idx);
              }
            }
          }
          runBfs();

          for (let i = 0; i < total; i++) if (vis[i]) d[i * 4 + 3] = 0;

          // Сглаживание белой кромки по краю кузова
          for (let y = 1; y < ch - 1; y++) {
            for (let x = 1; x < cw - 1; x++) {
              const idx = y * cw + x, p4 = idx * 4;
              if (d[p4 + 3] === 0) continue;
              const edge = d[(idx - 1) * 4 + 3] === 0 || d[(idx + 1) * 4 + 3] === 0 || d[(idx - cw) * 4 + 3] === 0 || d[(idx + cw) * 4 + 3] === 0;
              if (edge) {
                const mx = Math.max(d[p4], d[p4 + 1], d[p4 + 2]);
                const mn = Math.min(d[p4], d[p4 + 1], d[p4 + 2]);
                if (mn > 186 && (mx - mn) < 36) d[p4 + 3] = Math.max(0, Math.min(255, Math.round((255 - mn) * 3.0)));
              }
            }
          }
          ctx.putImageData(img, 0, 0);

          // 2. Координаты колёс (из NDData.getWheelFix или точных пропорций)
          const wf = window.NDData?.getWheelFix?.(carIdx);
          const wx1 = minX + bw * (wf ? wf.rx : 0.212);
          const wx2 = minX + bw * (wf ? wf.fx : 0.788);
          const wr  = Math.max(14, Math.min(bh * 0.27, bw * (wf ? wf.r : 0.082)));
          const wy  = maxY - wr * 1.005;

          const cutWheel = (cx, cy) => {
            const sz = 160;
            const wcn = document.createElement('canvas');
            wcn.width = wcn.height = sz;
            const wx = wcn.getContext('2d');
            wx.save();
            wx.beginPath(); wx.arc(sz / 2, sz / 2, sz * 0.485, 0, Math.PI * 2); wx.clip();
            wx.drawImage(cn, cx - wr, cy - wr, wr * 2, wr * 2, 0, 0, sz, sz);
            wx.restore();
            return wcn;
          };

          const wheelR = cutWheel(wx1, wy);
          const wheelF = cutWheel(wx2, wy);

          // Вырезаем плотно по кузову для максимальной чёткости
          const pad = 6;
          const sx0 = Math.max(0, minX - pad), sy0 = Math.max(0, minY - pad);
          const sw = Math.min(cw - sx0, bw + pad * 2), sh = Math.min(ch - sy0, bh + pad * 2);
          const bodyCn = document.createElement('canvas');
          bodyCn.width = sw; bodyCn.height = sh;
          const bctx = bodyCn.getContext('2d');
          bctx.drawImage(cn, sx0, sy0, sw, sh, 0, 0, sw, sh);

          // Затемняем родные статичные колёса внутри арок, чтобы поверх ровно крутились вырезанные
          bctx.save();
          bctx.globalCompositeOperation = 'source-atop';
          bctx.fillStyle = '#07090e';
          [wx1 - sx0, wx2 - sx0].forEach(lx => {
            bctx.beginPath(); bctx.arc(lx, wy - sy0, wr * 1.01, 0, Math.PI * 2); bctx.fill();
          });
          bctx.restore();

          const res = {
            bodyCanvas: bodyCn,
            wheelRCanvas: wheelR,
            wheelFCanvas: wheelF,
            aspect: sw / Math.max(1, sh),
            // Нормализованные координаты колёс внутри обрезанного bodyCn (от центра [-0.5..0.5])
            rxNorm: (wx1 - sx0) / sw - 0.5,
            fxNorm: (wx2 - sx0) / sw - 0.5,
            wyNorm: 0.5 - (wy - sy0) / sh,
            wrNorm: wr / sh
          };
          CUTOUT_CACHE.set(carIdx, res);
          resolve(res);
        } catch {
          resolve(null);
        }
      };
      im.onerror = () => resolve(null);
      im.src = src;
    });
  }

  // =========================================================================
  // 3. PBR-ТЕКСТУРЫ МОКРОГО НОЧНОГО АСФАЛЬТА И НЕБА ДЛЯ ДВОРА
  // =========================================================================
  function makeNormalFromHeight(THREE, cn, strength = 2.0) {
    const w = cn.width, h = cn.height;
    const src = cn.getContext('2d').getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const ox = out.getContext('2d'), oImg = ox.createImageData(w, h), od = oImg.data;
    const smp = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (smp(x + 1, y) - smp(x - 1, y)) * strength;
        const dy = (smp(x, y + 1) - smp(x, y - 1)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * w + x) * 4;
        od[i] = Math.round(((-dx / l) * 0.5 + 0.5) * 255);
        od[i + 1] = Math.round(((-dy / l) * 0.5 + 0.5) * 255);
        od[i + 2] = Math.round(((1 / l) * 0.5 + 0.5) * 255);
        od[i + 3] = 255;
      }
    }
    ox.putImageData(oImg, 0, 0);
    const t = new THREE.CanvasTexture(out);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function makeWetAsphaltPbr(THREE, sz = 512) {
    const cd = document.createElement('canvas'), ch = document.createElement('canvas'), cr = document.createElement('canvas');
    cd.width = cd.height = ch.width = ch.height = cr.width = cr.height = sz;
    const xd = cd.getContext('2d'), xh = ch.getContext('2d'), xr = cr.getContext('2d');
    xd.fillStyle = '#181c26'; xd.fillRect(0, 0, sz, sz);
    xh.fillStyle = '#808080'; xh.fillRect(0, 0, sz, sz);
    xr.fillStyle = '#b8b8b8'; xr.fillRect(0, 0, sz, sz);

    for (let i = 0; i < sz * 18; i++) {
      const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * sz;
      const py = Math.abs((Math.sin(i * 78.233) * 24634.6345) % 1) * sz;
      xd.fillStyle = i % 3 ? 'rgba(6,8,12,0.34)' : 'rgba(180,195,220,0.06)';
      xd.fillRect(px, py, 2, 2);
      xh.fillStyle = i % 2 ? 'rgba(210,210,210,0.28)' : 'rgba(40,40,40,0.28)';
      xh.fillRect(px, py, 2, 2);
    }

    // Влажные отражающие лужи (низкий roughness)
    for (let k = 0; k < 4; k++) {
      const lx = ((k * 137 + 80) % sz), ly = ((k * 193 + 90) % sz), rad = sz * (0.14 + (k % 2) * 0.06);
      const rg = xr.createRadialGradient(lx, ly, rad * 0.2, lx, ly, rad);
      rg.addColorStop(0, '#1e1e1e'); rg.addColorStop(0.7, '#454545'); rg.addColorStop(1, 'rgba(184,184,184,0)');
      xr.fillStyle = rg; xr.beginPath(); xr.arc(lx, ly, rad, 0, Math.PI * 2); xr.fill();
    }

    // Жёлтая пунктирная разметка выезда со двора
    xd.fillStyle = 'rgba(229,164,67,0.72)';
    for (let x = 16; x < sz; x += 96) xd.fillRect(x, sz * 0.56, 52, 8);

    const map = new THREE.CanvasTexture(cd);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(6, 2);
    const normalMap = makeNormalFromHeight(THREE, ch, 2.2);
    normalMap.repeat.set(6, 2);
    const roughnessMap = new THREE.CanvasTexture(cr);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(6, 2);
    return { map, normalMap, roughnessMap };
  }

  function makeCourtyardBackdropTex(THREE, isNear = false) {
    const cn = document.createElement('canvas');
    cn.width = 1024; cn.height = 512;
    const x = cn.getContext('2d');
    if (!isNear) {
      const g = x.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#050814'); g.addColorStop(0.55, '#121d38'); g.addColorStop(1, '#2a223a');
      x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
      // Лунное сияние
      const mg = x.createRadialGradient(820, 110, 12, 820, 110, 140);
      mg.addColorStop(0, 'rgba(226,236,255,0.85)'); mg.addColorStop(0.25, 'rgba(130,175,235,0.28)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = mg; x.fillRect(660, 0, 320, 260);
    }
    const cnt = isNear ? 16 : 24;
    const bw = 1024 / cnt;
    for (let i = 0; i < cnt; i++) {
      const bh = (isNear ? 140 : 190) + Math.abs(Math.sin(i * 2.7 + (isNear ? 5 : 1))) * (isNear ? 160 : 180);
      const bx = i * bw, by = 512 - bh;
      x.fillStyle = isNear ? '#0d1322' : '#0a1020';
      x.fillRect(bx + 2, by, bw - 4, bh);
      for (let wy = by + 14; wy < 492; wy += 16) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 11) {
          const h = Math.abs(Math.sin(i * 31 + wy * 17 + wx * 7));
          if (h > (isNear ? 0.68 : 0.78)) {
            x.fillStyle = h > 0.92 ? 'rgba(115,195,255,0.75)' : 'rgba(255,212,132,0.82)';
            x.fillRect(wx, wy, 5, 7);
          }
        }
      }
    }
    const tex = new THREE.CanvasTexture(cn);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeRadialGlowTex(THREE, rgbaCenter, rgbaMid) {
    const cn = document.createElement('canvas'); cn.width = cn.height = 128;
    const x = cn.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, rgbaCenter);
    g.addColorStop(0.45, rgbaMid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cn);
  }

  function makeHeadlightBeamTex(THREE) {
    const cn = document.createElement('canvas'); cn.width = 256; cn.height = 128;
    const x = cn.getContext('2d');
    const g = x.createLinearGradient(0, 64, 256, 64);
    g.addColorStop(0, 'rgba(255,244,205,0.72)');
    g.addColorStop(0.45, 'rgba(255,232,175,0.24)');
    g.addColorStop(1, 'rgba(255,232,175,0)');
    x.fillStyle = g;
    x.beginPath(); x.moveTo(0, 52); x.lineTo(256, 4); x.lineTo(256, 124); x.lineTo(0, 76); x.closePath(); x.fill();
    return new THREE.CanvasTexture(cn);
  }

  // =========================================================================
  // 4. ПОСТРОЕНИЕ 2.5D/3D СЦЕНЫ ДВОРА (THREE.JS + PBR + BLOOM + GLTF)
  // =========================================================================
  function ensureDom() {
    injectStyles();
    if (!ST.ov) {
      const ov = document.createElement('div');
      ov.id = 'ndExitOv';
      ov.className = 'nd-exit-ov';
      ov.innerHTML = `
        <canvas id="ndExitCv"></canvas>
        <div class="nd-exit-sub" id="ndExitSub">Выход из дома</div>
        <button class="nd-exit-skip hidden" id="ndExitSkip">
          <span>Пропустить</span>
          <svg viewBox="0 0 24 24"><polygon points="5,5 15,12 5,19"/><line x1="18" y1="5" x2="18" y2="19"/></svg>
        </button>`;
      document.body.appendChild(ov);
      ST.ov = ov;
      ST.canvas = ov.querySelector('#ndExitCv');
    }
    if (!document.getElementById('ndExitFade')) {
      const fd = document.createElement('div');
      fd.id = 'ndExitFade';
      fd.className = 'nd-exit-fade';
      document.body.appendChild(fd);
    }
    if (!ST.garageBar) {
      const gb = document.createElement('div');
      gb.id = 'ndGarNav';
      gb.className = 'nd-gar-nav hidden';
      gb.innerHTML = `
        <button class="nd-gar-btn" data-gact="back_home">
          <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>
          <span>В квартиру</span>
        </button>
        <div class="nd-gar-cap" id="ndGarCap">0 / 2</div>
        <button class="nd-gar-btn primary" data-gact="drive_map">
          <span>На карту</span>
          <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
        </button>`;
      gb.addEventListener('click', e => {
        const b = e.target.closest('[data-gact]');
        if (!b) return;
        window.NDAudio?.init?.();
        const act = b.dataset.gact;
        const ND = getND();
        if (act === 'back_home') {
          document.body.classList.remove('gar-open', 'sheet-open');
          if (ND?.RT) { ND.RT.garOpen = false; ND.RT.mode = 'map'; ND.RT.sheet = ''; }
          window.NDPhone?.setAtHome?.(true);
          updateGarageBar();
        } else if (act === 'drive_map') {
          document.body.classList.remove('gar-open', 'sheet-open');
          if (ND?.RT) { ND.RT.garOpen = false; ND.RT.mode = 'map'; ND.RT.sheet = ''; }
          updateGarageBar();
          trigger('map');
        }
      });
      document.body.appendChild(gb);
      ST.garageBar = gb;
    }
  }

  async function bootCourtyardThree() {
    if (ST.ready || ST.booting) return ST.ready;
    ST.booting = true;
    const q = window.NDHomeScene?.getQuality?.() || 'med';
    const isLow = q === 'low';

    const bundle = await loadThreeBundle();
    if (!bundle || !bundle.THREE) {
      ST.booting = false;
      return false;
    }
    const { THREE, GLTFLoader, DRACOLoader, RGBELoader, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = bundle;

    ST.THREE = THREE;
    ST.clock = new THREE.Clock();

    const renderer = new THREE.WebGLRenderer({ canvas: ST.canvas, antialias: !isLow, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLow ? 1.0 : 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isLow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    ST.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060913');
    scene.fog = new THREE.FogExp2('#070b16', 0.022);
    ST.scene = scene;

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const camera = new THREE.PerspectiveCamera(aspect < 0.7 ? 45 : 36, aspect, 0.1, 80);
    camera.position.set(0.3, 2.05, 8.2);
    camera.lookAt(0.3, 1.05, 0);
    ST.camera = camera;

    if (!isLow && RGBELoader) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      new RGBELoader().load(ASSETS.hdri, t => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        scene.environment = pmrem.fromEquirectangular(t).texture;
        scene.environmentIntensity = 0.5;
        t.dispose(); pmrem.dispose();
      }, undefined, () => { ST.missingAssets.push(ASSETS.hdri); pmrem.dispose(); });

      if (EffectComposer && RenderPass && UnrealBloomPass && OutputPass) {
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.42, 0.62, 0.74));
      composer.addPass(new OutputPass());
      ST.composer = composer;
      }
    }

    // Освещение ночного двора (луна, фонарь, крыльцо, свет из ворот гаража)
    scene.add(new THREE.HemisphereLight('#5c82b8', '#1b1614', 0.48));
    const moon = new THREE.DirectionalLight('#7ea8df', 1.2);
    moon.position.set(6, 12, 8);
    if (!isLow) { moon.castShadow = true; moon.shadow.mapSize.set(512, 512); }
    scene.add(moon);

    const porchLight = new THREE.PointLight('#ffbd6e', 8.5, 9, 1.6);
    porchLight.position.set(-2.9, 2.35, -1.3);
    scene.add(porchLight);

    const streetLight = new THREE.PointLight('#ffca7a', 11.0, 15, 1.5);
    streetLight.position.set(4.5, 4.4, -1.6);
    scene.add(streetLight);

    const gateGlow = new THREE.PointLight('#e5a443', 0, 9, 1.5);
    gateGlow.position.set(-0.2, 1.8, -2.4);
    scene.add(gateGlow);
    ST.gateGlow = gateGlow;

    // 2.5D Параллакс-слои ночного города за двором
    const farSky = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 18),
      new THREE.MeshBasicMaterial({ map: makeCourtyardBackdropTex(THREE, false), depthWrite: false })
    );
    farSky.position.set(0, 5.2, -16);
    scene.add(farSky);
    ST.farSkyline = farSky;

    const nearSky = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 12),
      new THREE.MeshBasicMaterial({ map: makeCourtyardBackdropTex(THREE, true), transparent: true, opacity: 0.92, depthWrite: false })
    );
    nearSky.position.set(0, 3.4, -9.5);
    scene.add(nearSky);
    ST.nearSkyline = nearSky;

    // Дорожное полотно двора с PBR-картами (albedo + normal + wet roughness)
    const texLoader = new THREE.TextureLoader();
    const asp = makeWetAsphaltPbr(THREE, isLow ? 256 : 512);
    const roadMat = new THREE.MeshStandardMaterial({
      map: asp.map, normalMap: asp.normalMap, normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: asp.roughnessMap, roughness: 0.55, metalness: 0.14
    });
    texLoader.load(ASSETS.textures.asphalt.d, t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 2); roadMat.map = t; roadMat.needsUpdate = true; }, undefined, () => ST.missingAssets.push(ASSETS.textures.asphalt.d));
    texLoader.load(ASSETS.textures.asphalt.n, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 2); roadMat.normalMap = t; roadMat.needsUpdate = true; }, undefined, () => {});
    texLoader.load(ASSETS.textures.asphalt.r, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 2); roadMat.roughnessMap = t; roadMat.needsUpdate = true; }, undefined, () => {});

    const road = new THREE.Mesh(new THREE.PlaneGeometry(44, 12), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, 1.2);
    road.receiveShadow = true;
    scene.add(road);
    ST.roadMesh = road;

    // Тротуар и бордюр вдоль дома
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(44, 0.14, 3.6),
      new THREE.MeshStandardMaterial({ color: '#262b38', roughness: 0.84, metalness: 0.04 })
    );
    curb.position.set(0, 0.07, -3.1);
    curb.receiveShadow = true;
    scene.add(curb);

    // Загрузка glTF/GLB ассетов двора (без примитивных заглушек зданий/деревьев/персонажа!)
    const gltf = GLTFLoader ? new GLTFLoader() : null;
    if (gltf && DRACOLoader) { const draco = new DRACOLoader(); draco.setDecoderPath(DRACO_CDN); gltf.setDRACOLoader(draco); }

    const loadGlb = (url, cb) => {
      if (!gltf) return;
      gltf.load(url, g => {
        g.scene.traverse(o => { if (o.isMesh) { o.castShadow = !isLow; o.receiveShadow = !isLow; } });
        cb(g);
      }, undefined, () => ST.missingAssets.push(url));
    };

    loadGlb(ASSETS.models.courtyard_facade, g => { g.scene.position.set(-3.2, 0.14, -3.2); scene.add(g.scene); });
    loadGlb(ASSETS.models.garage_gate, g => { g.scene.position.set(-0.2, 0.14, -3.1); scene.add(g.scene); ST.gateNode = g.scene; });
    loadGlb(ASSETS.models.street_lamp, g => { g.scene.position.set(4.5, 0.14, -2.0); scene.add(g.scene); });
    loadGlb(ASSETS.models.courtyard_trees, g => { g.scene.position.set(6.5, 0.14, -3.4); scene.add(g.scene); });

    // Узел персонажа для прогулки по двору
    const charRoot = new THREE.Group();
    charRoot.position.set(-2.8, 0.14, -1.6);
    scene.add(charRoot);
    ST.charRoot = charRoot;

    const shTex = makeRadialGlowTex(THREE, 'rgba(0,0,0,0.72)', 'rgba(0,0,0,0.28)');
    const cSh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    cSh.rotation.x = -Math.PI / 2; cSh.position.y = 0.01;
    charRoot.add(cSh);

    loadGlb(ASSETS.models.character_player, g => {
      charRoot.add(g.scene);
      if (g.animations?.length) {
        const mx = new THREE.AnimationMixer(g.scene);
        ST.charMixer = mx;
        g.animations.forEach(cl => {
          const n = cl.name.toLowerCase();
          if (n.includes('idle')) ST.charClips.idle = mx.clipAction(cl);
          else if (n.includes('walk') || n.includes('run')) ST.charClips.walk = mx.clipAction(cl);
          else if (n.includes('enter') || n.includes('sit')) ST.charClips.enter = mx.clipAction(cl);
        });
      }
    });

    // Группа автомобиля игрока (прозрачный вырезанный спрайт + 2 вращающихся колеса + тень + фары + выхлоп)
    const carGroup = new THREE.Group();
    carGroup.position.set(1.15, 0.02, 0.65);
    scene.add(carGroup);
    ST.carGroup = carGroup;

    // Тень под машиной
    const carShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.55),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.88, depthWrite: false })
    );
    carShadow.rotation.x = -Math.PI / 2;
    carShadow.position.set(0, 0.01, 0);
    carGroup.add(carShadow);

    // Конус бликов фар + блик оптики + SpotLight на мокрый асфальт
    const beamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.9),
      new THREE.MeshBasicMaterial({ map: makeHeadlightBeamTex(THREE), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    beamMesh.position.set(4.55, 0.62, 0.06);
    carGroup.add(beamMesh);
    ST.headlightBeam = beamMesh;

    const flareMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.85),
      new THREE.MeshBasicMaterial({ map: makeRadialGlowTex(THREE, 'rgba(255,248,220,0.95)', 'rgba(255,222,140,0.35)'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    flareMesh.position.set(1.88, 0.62, 0.09);
    carGroup.add(flareMesh);
    ST.headlightFlare = flareMesh;

    const tailMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.65, 0.5),
      new THREE.MeshBasicMaterial({ map: makeRadialGlowTex(THREE, 'rgba(255,58,72,0.92)', 'rgba(210,32,48,0.3)'), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    tailMesh.position.set(-1.92, 0.68, 0.08);
    carGroup.add(tailMesh);
    ST.tailGlow = tailMesh;

    const hlSpot = new THREE.SpotLight('#fff0c8', 0, 14, Math.PI * 0.25, 0.6, 1.3);
    hlSpot.position.set(1.8, 0.68, 0.2);
    hlSpot.target.position.set(7.5, 0.0, 0.2);
    carGroup.add(hlSpot, hlSpot.target);
    ST.headlightSpot = hlSpot;

    // Пул мягкого дыма выхлопа/шин при трогании
    const smokeTex = makeRadialGlowTex(THREE, 'rgba(210,220,235,0.42)', 'rgba(155,165,182,0.16)');
    ST.smokePool = [];
    for (let k = 0; k < 10; k++) {
      const sm = new THREE.Mesh(
        new THREE.PlaneGeometry(0.75, 0.75),
        new THREE.MeshBasicMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false })
      );
      sm.userData = { life: 0, maxLife: 0.8, vx: 0, vy: 0 };
      scene.add(sm);
      ST.smokePool.push(sm);
    }

    ST.ready = true;
    ST.booting = false;
    window.addEventListener('resize', () => {
      if (!ST.renderer || !ST.camera) return;
      const w = window.innerWidth, h = Math.max(1, window.innerHeight);
      ST.camera.aspect = w / h;
      ST.camera.fov = (w / h) < 0.7 ? 45 : 36;
      ST.camera.updateProjectionMatrix();
      ST.renderer.setSize(w, h, false);
      if (ST.composer) ST.composer.setSize(w, h);
    });
    return true;
  }

  async function mountPlayerCarCutout() {
    if (!ST.THREE || !ST.carGroup) return;
    const THREE = ST.THREE;
    const ND = getND();
    const curIdx = ND?.S?.cur || 0;
    const cut = await prepareCarCutout(curIdx);
    if (!cut) return;

    // Удаляем предыдущие меши кузова/колёс, если сменили машину
    [ST.carBodyMesh, ST.wheelRear, ST.wheelFront].forEach(m => {
      if (m) {
        ST.carGroup.remove(m);
        m.geometry?.dispose?.();
        m.material?.map?.dispose?.();
        m.material?.dispose?.();
      }
    });

    const carW = 4.15;
    const carH = carW / Math.max(1.4, cut.aspect);
    const bodyTex = new THREE.CanvasTexture(cut.bodyCanvas);
    bodyTex.colorSpace = THREE.SRGBColorSpace;
    bodyTex.anisotropy = 4;

    const bodyMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(carW, carH),
      new THREE.MeshStandardMaterial({
        map: bodyTex, transparent: true, alphaTest: 0.04,
        roughness: 0.32, metalness: 0.25, envMapIntensity: 0.9
      })
    );
    bodyMesh.position.set(0, carH * 0.5, 0);
    ST.carGroup.add(bodyMesh);
    ST.carBodyMesh = bodyMesh;

    const makeWheelMesh = (wCanvas, xNorm) => {
      const wTex = new THREE.CanvasTexture(wCanvas);
      wTex.colorSpace = THREE.SRGBColorSpace;
      const wDiam = cut.wrNorm * carH * 2.02;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(wDiam, wDiam),
        new THREE.MeshStandardMaterial({ map: wTex, transparent: true, alphaTest: 0.05, roughness: 0.45, metalness: 0.35 })
      );
      mesh.position.set(xNorm * carW, carH * 0.5 + cut.wyNorm * carH, 0.035);
      ST.carGroup.add(mesh);
      return mesh;
    };

    ST.wheelRear  = makeWheelMesh(cut.wheelRCanvas, cut.rxNorm);
    ST.wheelFront = makeWheelMesh(cut.wheelFCanvas, cut.fxNorm);
  }

  function playCharClip(name) {
    if (!ST.charMixer || !ST.charClips[name] || ST.charCurClip === name) return;
    const prev = ST.charClips[ST.charCurClip];
    const next = ST.charClips[name];
    next.reset().fadeIn(0.18).play();
    if (prev) prev.fadeOut(0.18);
    ST.charCurClip = name;
  }

  // =========================================================================
  // 5. РЕЖИССУРА ВЫХОДА: «ГАРАЖ» (2.5с) И «ГЛОБАЛЬНАЯ КАРТА» (5.2с)
  // =========================================================================
  function setFadeBlack(v) {
    document.getElementById('ndExitFade')?.classList.toggle('is-black', !!v);
  }

  function finishTransition(choice) {
    if (ST.aborted && !ST.running) return;
    ST.running = false;
    if (ST.raf) { cancelAnimationFrame(ST.raf); ST.raf = 0; }
    ST.ov?.classList.remove('is-on');
    document.getElementById('ndExitSkip')?.classList.add('hidden');
    setFadeBlack(false);

    const ND = getND();
    window.NDHomeScene?.hide?.();

    if (choice === 'garage') {
      ND?.enterGarage?.();
      setTimeout(updateGarageBar, 80);
    } else {
      window.NDPhone?.setAtHome?.(false);
      if (ND?.RT) { ND.RT.garOpen = false; ND.RT.mode = 'map'; }
      if (window.NDWorldMap?.show) window.NDWorldMap.show(true);
      else window.NDMap?.setActive?.(true);
    }

    if (typeof ST.onFinishCb === 'function') {
      const cb = ST.onFinishCb;
      ST.onFinishCb = null;
      cb();
    }
  }

  async function trigger(choice, onDone) {
    if (ST.running) return;
    ensureDom();
    ST.running = true;
    ST.aborted = false;
    ST.mode = choice === 'garage' ? 'garage' : 'map';
    ST.onFinishCb = onDone || null;

    const skipBtn = document.getElementById('ndExitSkip');
    const subEl = document.getElementById('ndExitSub');
    if (skipBtn) {
      skipBtn.classList.remove('hidden');
      skipBtn.onclick = () => {
        ST.aborted = true;
        finishTransition(ST.mode);
      };
    }

    // ФАЗА 1 (0.0 – 1.1с): Дверь открывается в квартире, персонаж проходит в проём
    if (subEl) subEl.textContent = ST.mode === 'garage' ? 'Выходим во двор к гаражу...' : 'Выходим за дверь во двор...';
    window.NDHomeScene?.setDoorOpen?.(1);
    window.NDHomeScene?.walkToDoorway?.(950);

    // Параллельно поднимаем Three.js сцену двора и готовим вырезанный спрайт машины
    const bootP = bootCourtyardThree().then(ok => ok ? mountPlayerCarCutout() : null);

    await new Promise(r => setTimeout(r, 950));
    if (ST.aborted) return;

    setFadeBlack(true);
    await new Promise(r => setTimeout(r, 260));
    if (ST.aborted) return;

    await bootP;
    if (ST.aborted || !ST.ready) {
      finishTransition(ST.mode);
      return;
    }

    // Показываем сцену двора
    window.NDHomeScene?.hide?.();
    ST.ov.classList.add('is-on');
    setFadeBlack(false);

    // Сброс позиций во дворе
    ST.charRoot.visible = true;
    ST.charRoot.position.set(-2.95, 0.14, -1.75);
    ST.charRoot.rotation.y = 0.65;
    ST.carGroup.position.set(1.25, 0.02, 0.65);
    if (ST.carBodyMesh) ST.carBodyMesh.position.y = (ST.carBodyMesh.geometry.parameters.height || 1.6) * 0.5;
    if (ST.wheelRear) ST.wheelRear.rotation.z = 0;
    if (ST.wheelFront) ST.wheelFront.rotation.z = 0;
    if (ST.headlightBeam) ST.headlightBeam.material.opacity = 0;
    if (ST.headlightFlare) ST.headlightFlare.material.opacity = 0;
    if (ST.headlightSpot) ST.headlightSpot.intensity = 0;
    if (ST.gateNode) ST.gateNode.position.y = 0.14;
    if (ST.gateGlow) ST.gateGlow.intensity = 0;
    ST.farSkyline.position.x = 0;
    ST.nearSkyline.position.x = 0;
    ST.smokePool.forEach(s => { s.userData.life = 0; s.material.opacity = 0; });

    const totalDur = ST.mode === 'garage' ? 1.65 : 4.15; // Вместе с 1.15с в квартире = 2.8с (Гараж) / 5.3с (Карта)
    const tStart = performance.now();
    let ignited = false;
    let smokeEmitCD = 0;
    ST.clock.start();

    const animate = now => {
      if (ST.aborted || !ST.running) return;
      ST.raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, ST.clock.getDelta());
      const elapsed = (now - tStart) / 1000;

      if (ST.charMixer) ST.charMixer.update(dt);

      if (ST.mode === 'garage') {
        // ПРОХОД В ГАРАЖ: персонаж идёт по двору к гаражу, ворота поднимаются, тёплый свет бокса
        const p = Math.min(1, elapsed / totalDur);
        playCharClip('walk');
        ST.charRoot.position.x = -2.95 + p * 2.65;
        ST.charRoot.position.z = -1.75 - p * 0.95;
        ST.charRoot.rotation.y = 1.15;
        if (ST.gateNode) ST.gateNode.position.y = 0.14 + Math.min(1, p * 1.4) * 2.1;
        if (ST.gateGlow) ST.gateGlow.intensity = Math.min(1, p * 1.6) * 12;
        ST.camera.position.set(-1.0 + p * 0.7, 2.05 - p * 0.2, 7.6 - p * 2.4);
        ST.camera.lookAt(-0.3, 1.15, -2.6);

        if (p > 0.82) setFadeBlack(true);
        if (p >= 1) { finishTransition('garage'); return; }
      } else {
        // ВЫЕЗД НА ГЛОБАЛЬНУЮ КАРТУ (4.15с во дворе + 1.15с у двери = 5.3с)
        if (elapsed < 1.55) {
          // 1. Персонаж спускается во двор и подходит к водительской двери машины
          const f = elapsed / 1.55;
          if (subEl) subEl.textContent = 'Спускаемся во двор к машине...';
          playCharClip('walk');
          ST.charRoot.position.x = -2.95 + f * 3.85;
          ST.charRoot.position.z = -1.75 + f * 2.15;
          ST.charRoot.rotation.y = 0.85;
          ST.camera.position.set(0.2 + f * 0.4, 2.15, 8.2 - f * 0.7);
          ST.camera.lookAt(0.5 + f * 0.5, 0.95, 0.2);
        } else if (elapsed < 2.35) {
          // 2. Посадка в машину, запуск двигателя, включение фар и бликов
          const f = (elapsed - 1.55) / 0.80;
          if (subEl) subEl.textContent = 'Запускаем двигатель...';
          if (f < 0.45) {
            playCharClip('enter');
          } else {
            ST.charRoot.visible = false;
            if (!ignited) {
              ignited = true;
              window.NDAudio?.beep?.(155, 0.20, 'sawtooth', 0.05);
            }
            const lf = Math.min(1, (f - 0.45) / 0.45);
            if (ST.headlightBeam) ST.headlightBeam.material.opacity = lf * 0.85;
            if (ST.headlightFlare) ST.headlightFlare.material.opacity = lf * 0.95;
            if (ST.headlightSpot) ST.headlightSpot.intensity = lf * 16;
            if (ST.carBodyMesh) {
              const baseH = (ST.carBodyMesh.geometry.parameters.height || 1.6) * 0.5;
              ST.carBodyMesh.position.y = baseH - Math.sin(lf * Math.PI) * 0.045;
            }
          }
          ST.camera.position.set(0.6 + f * 0.3, 2.15 - f * 0.12, 7.5 - f * 0.4);
          ST.camera.lookAt(1.2, 0.88, 0.5);
        } else {
          // 3. Разгон и выезд со двора с вращением колёс, дымом и переходом камеры к карте
          const f = Math.min(1, (elapsed - 2.35) / (totalDur - 2.35));
          if (subEl) subEl.textContent = 'Выезжаем на глобальную карту...';
          ST.charRoot.visible = false;
          if (ST.tailGlow) ST.tailGlow.material.opacity = 0.35;

          const speed = f * f * 15.5; // плавный разгон
          ST.carGroup.position.x += speed * dt;

          // Реальное вращение колёс пропорционально пройденному пути (w = ds / R)
          const dSpin = (speed * dt) / 0.36;
          if (ST.wheelRear) ST.wheelRear.rotation.z -= dSpin;
          if (ST.wheelFront) ST.wheelFront.rotation.z -= dSpin;

          // Параллакс задников и мокрого асфальта
          ST.farSkyline.position.x = -f * 1.4;
          ST.nearSkyline.position.x = -f * 3.8;

          // Лёгкий дым из выхлопа и от шин
          smokeEmitCD -= dt;
          if (smokeEmitCD <= 0 && f < 0.82) {
            smokeEmitCD = 0.09;
            const slot = ST.smokePool.find(s => s.userData.life <= 0);
            if (slot) {
              slot.userData.life = 0.72;
              slot.userData.maxLife = 0.72;
              slot.userData.vx = -1.6 - Math.random() * 1.2;
              slot.userData.vy = 0.55 + Math.random() * 0.45;
              slot.position.set(ST.carGroup.position.x - 1.95, 0.24, 0.62);
              slot.scale.set(0.55, 0.55, 1);
            }
          }

          // Плавный взлёт камеры вверх для перехода на вид глобальной карты
          const lift = Math.max(0, (f - 0.55) / 0.45);
          ST.camera.position.set(
            0.9 + Math.min(3.5, ST.carGroup.position.x * 0.35),
            2.03 + lift * lift * 4.8,
            7.1 - lift * 1.2
          );
          ST.camera.lookAt(ST.carGroup.position.x * 0.6 + 1.0, 0.88 - lift * 0.4, 0.4);

          if (f > 0.80) setFadeBlack(true);
          if (f >= 1) { finishTransition('map'); return; }
        }
      }

      // Обновляем частицы дыма
      for (const sm of ST.smokePool) {
        if (sm.userData.life > 0) {
          sm.userData.life -= dt;
          const r = Math.max(0, sm.userData.life / sm.userData.maxLife);
          sm.position.x += sm.userData.vx * dt;
          sm.position.y += sm.userData.vy * dt;
          const sc = 0.55 + (1 - r) * 1.45;
          sm.scale.set(sc, sc, 1);
          sm.material.opacity = r * 0.48;
        }
      }

      if (ST.composer) ST.composer.render();
      else ST.renderer.render(ST.scene, ST.camera);
    };

    ST.raf = requestAnimationFrame(animate);
  }

  // =========================================================================
  // 6. ЧИСТАЯ НАВИГАЦИЯ ВНУТРИ ГАРАЖА (ТОЧНЫЙ СЧЁТЧИК, ВОЗВРАТ В КВАРТИРУ)
  // =========================================================================
  function updateGarageBar() {
    ensureDom();
    if (!ST.garageBar) return;
    const cl = document.body.classList;
    const inGar = cl.contains('gar-open') && !cl.contains('inrace') && !cl.contains('city') && !cl.contains('drift') && !ST.running;
    ST.garageBar.classList.toggle('hidden', !inGar);
    if (inGar) {
      const hs = window.NDPhone?.getHomeState?.();
      const capEl = document.getElementById('ndGarCap');
      if (capEl && hs) {
        capEl.textContent = `Гараж: ${hs.parked.length} / ${hs.capacity}`;
      }
    }
  }

  function install() {
    if (!window.ND) { setTimeout(install, 140); return; }
    if (window.NDDoorFlow?._installed) return;

    ensureDom();
    new MutationObserver(updateGarageBar).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    updateGarageBar();

    window.NDDoorFlow = {
      _installed: true,
      trigger,
      isRunning: () => ST.running,
      prepareCarCutout,
      getMissingAssets: () => [...new Set(ST.missingAssets)],
      ASSETS
    };
  }

  install();
})();
