(() => {
  'use strict';

  const VS_SRC = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // Фрагментный шейдер ночного света (NFS Heat / Forza Horizon):
  // - Конусы фар + блики оптики
  // - Отражения фонарей, фар и неона на мокром асфальте (рябь луж)
  // - Неоновое свечение днища
  // - Ускорение при N2O
  // - Мягкая кинематографичная виньетка
  const FS_SRC = `
    precision mediump float;
    varying vec2 v_uv;

    uniform float u_time;
    uniform float u_speed;
    uniform float u_wet;
    uniform float u_nit;
    uniform float u_night;
    uniform float u_mode;
    uniform vec2  u_car;
    uniform vec3  u_hl;
    uniform vec3  u_neo;
    uniform float u_lampPhase;
    uniform vec2  u_res;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash12(i);
      float b = hash12(i + vec2(1.0, 0.0));
      float c = hash12(i + vec2(0.0, 1.0));
      float d = hash12(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    void main() {
      // Переводим Y так, чтобы 0 — верх экрана, 1 — низ (как в 2D Canvas)
      vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
      float aspect = u_res.x / max(1.0, u_res.y);

      vec3 lightAdd = vec3(0.0);
      float darkAlpha = 0.0;

      // 1. Объёмный конус фар автомобиля и оптический блик
      vec2 carFront = vec2(u_car.x + 0.10, u_car.y - 0.03);
      vec2 dF = uv - carFront;
      float beamForward = smoothstep(-0.02, 0.06, dF.x) * smoothstep(0.62, 0.03, dF.x);
      float beamHalfH = 0.035 + max(0.0, dF.x) * 0.24;
      float beamShape = exp(-pow(abs(dF.y) / max(0.015, beamHalfH), 1.8));
      float hlStrength = (0.28 + u_night * 0.56) * (1.0 + u_wet * 0.25);
      lightAdd += u_hl * beamForward * beamShape * hlStrength * 0.52;

      // Ядро блика фары
      vec2 dFlare = vec2((uv.x - carFront.x) * aspect, uv.y - carFront.y);
      float flare = exp(-dot(dFlare, dFlare) * 420.0);
      lightAdd += (u_hl * 0.75 + vec3(0.25)) * flare * (0.25 + u_night * 0.55);

      // 2. Свечение неона под днищем машины
      float neoLen = dot(u_neo, vec3(0.333));
      if (neoLen > 0.02) {
        vec2 dNeo = vec2((uv.x - u_car.x) * 1.4, (uv.y - (u_car.y + 0.035)) * 6.5);
        float neoGlow = exp(-dot(dNeo, dNeo) * 8.5);
        lightAdd += u_neo * neoGlow * (0.30 + u_night * 0.52 + u_wet * 0.25);
      }

      // 3. Отражения на мокром асфальте (нижняя полоса дороги)
      float roadMask = smoothstep(0.66, 0.79, uv.y) * smoothstep(1.0, 0.93, uv.y);
      if (u_wet > 0.05 && roadMask > 0.001) {
        float ripple = noise2(vec2(uv.x * 26.0 + u_lampPhase * 2.2, uv.y * 54.0 - u_time * 1.6));
        float puddle = smoothstep(0.32, 0.76, ripple);
        // Бегущие отражения уличных фонарей по мокрому полотну
        float lampWave = pow(max(0.0, 0.5 + 0.5 * sin(uv.x * 18.0 + u_lampPhase * 6.2831)), 5.0);
        vec3 lampCol = mix(vec3(1.0, 0.74, 0.42), vec3(0.45, 0.72, 1.0), 0.35);
        lightAdd += lampCol * lampWave * puddle * roadMask * u_wet * (0.22 + u_night * 0.32);

        // Отражение света фар и неона прямо в лужах перед и под авто
        float reflBeam = smoothstep(0.0, 0.48, uv.x - u_car.x) * smoothstep(0.55, 0.05, uv.x - u_car.x);
        lightAdd += u_hl * reflBeam * puddle * roadMask * u_wet * 0.28;
        if (neoLen > 0.02) {
          float reflNeo = exp(-pow((uv.x - u_car.x) * 5.2, 2.0));
          lightAdd += u_neo * reflNeo * puddle * roadMask * u_wet * 0.34;
        }
      }

      // 4. Лёгкий туннель ускорения и холодный отсвет при N2O
      if (u_nit > 0.05) {
        vec2 c = uv - vec2(0.5);
        float edge = smoothstep(0.28, 0.78, length(c));
        float streak = 0.65 + 0.35 * sin(atan(c.y, c.x) * 24.0 + u_time * 18.0);
        lightAdd += vec3(0.22, 0.62, 1.0) * edge * streak * u_nit * 0.22;
      }

      // 5. Виньетка и лёгкая ночная глубина по краям экрана
      vec2 vc = uv - vec2(0.5);
      float rad = length(vc * vec2(1.05, 1.15));
      float vig = smoothstep(0.46, 0.96, rad);
      darkAlpha = vig * (0.34 + u_night * 0.28 + u_speed * 0.08);

      // Микро-зерно для устранения бандинга градиентов
      float grain = (hash12(uv * u_res + fract(u_time)) - 0.5) * 0.015;
      lightAdd = max(vec3(0.0), lightAdd + grain);

      // Премультиплицированный вывод: свечение + затемнение виньеткой
      float lightLuma = max(lightAdd.r, max(lightAdd.g, lightAdd.b));
      float outA = clamp(max(darkAlpha, lightLuma), 0.0, 0.88);
      vec3 outCol = lightAdd / max(0.08, outA);
      gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), outA);
    }
  `;

  const ST = {
    enabled: true,
    mode: 'auto',      // 'webgl' | 'fallback' | 'off'
    quality: 'med',    // 'high' | 'med' | 'low'
    hostCv: null,
    overlayCv: null,
    gl: null,
    ctx2d: null,
    prog: null,
    uLoc: {},
    vbo: null,
    lastFrameMs: 0,
    slowFrames: 0
  };

  function detectWeakDevice() {
    if (window.ND?.S?.set?.lowQ) return true;
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    if (cores <= 2 || mem <= 2) return true;
    try {
      const tc = document.createElement('canvas');
      const gl = tc.getContext('webgl') || tc.getContext('experimental-webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
        if (/swiftshader|llvmpipe|mali-4|mali-t|adreno\s*[34]\d\d|powervr/.test(gpu)) return true;
      }
    } catch { return true; }
    return false;
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function ensureOverlayFor(targetCv) {
    if (!targetCv || !targetCv.parentElement) return null;
    if (ST.overlayCv && ST.hostCv === targetCv && ST.overlayCv.isConnected) return ST.overlayCv;

    if (ST.overlayCv && ST.overlayCv.parentElement) ST.overlayCv.remove();

    const ov = document.createElement('canvas');
    ov.id = 'ndShaderOverlay';
    ov.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;display:none;mix-blend-mode:normal';
    const parent = targetCv.parentElement;
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    parent.appendChild(ov);

    ST.hostCv = targetCv;
    ST.overlayCv = ov;
    ST.gl = null;
    ST.ctx2d = null;
    ST.prog = null;

    const weak = detectWeakDevice() || ST.quality === 'low';
    if (!weak) {
      const gl = ov.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (gl) {
        const vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
        if (vs && fs) {
          const prog = gl.createProgram();
          gl.attachShader(prog, vs);
          gl.attachShader(prog, fs);
          gl.linkProgram(prog);
          if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            ST.gl = gl;
            ST.prog = prog;
            ST.mode = 'webgl';

            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
            ST.vbo = buf;

            const aPos = gl.getAttribLocation(prog, 'a_pos');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

            ['u_time', 'u_speed', 'u_wet', 'u_nit', 'u_night', 'u_mode', 'u_car', 'u_hl', 'u_neo', 'u_lampPhase', 'u_res'].forEach(n => {
              ST.uLoc[n] = gl.getUniformLocation(prog, n);
            });

            ov.addEventListener('webglcontextlost', e => {
              e.preventDefault();
              switchToFallback();
            });
            return ov;
          }
        }
      }
    }

    switchToFallback();
    return ov;
  }

  function switchToFallback() {
    ST.gl = null;
    ST.prog = null;
    ST.mode = 'fallback';
    if (ST.overlayCv) {
      // Пересоздаём элемент, если на нём уже был WebGL-контекст, чтобы получить чистый 2D fallback
      const parent = ST.overlayCv.parentElement;
      if (parent) {
        const fresh = document.createElement('canvas');
        fresh.id = 'ndShaderOverlay';
        fresh.style.cssText = ST.overlayCv.style.cssText;
        parent.replaceChild(fresh, ST.overlayCv);
        ST.overlayCv = fresh;
      }
      ST.ctx2d = ST.overlayCv.getContext('2d');
    }
  }

  function renderFallback2D(ov, u) {
    const x = ST.ctx2d;
    if (!x) return;
    const cw = Math.max(1, Math.round((ov.clientWidth || 360) * 0.5));
    const ch = Math.max(1, Math.round((ov.clientHeight || 360) * 0.5));
    if (ov.width !== cw || ov.height !== ch) { ov.width = cw; ov.height = ch; }
    x.clearRect(0, 0, cw, ch);

    const night = Number(u.night) || 0.6;
    const cx = (Number(u.carX) || 0.35) * cw;
    const cy = (Number(u.carY) || 0.78) * ch;
    const hl = Array.isArray(u.hl) ? u.hl : [1.0, 0.92, 0.72];
    const neo = Array.isArray(u.neo) ? u.neo : [0, 0, 0];

    // 1. Лёгкий конус фар (2D запасной вариант)
    const hr = Math.round(hl[0] * 255), hg = Math.round(hl[1] * 255), hb = Math.round(hl[2] * 255);
    const bg = x.createLinearGradient(cx + cw * 0.08, cy, cx + cw * 0.55, cy);
    bg.addColorStop(0, `rgba(${hr},${hg},${hb},${(0.18 + night * 0.24).toFixed(2)})`);
    bg.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
    x.fillStyle = bg;
    x.beginPath();
    x.moveTo(cx + cw * 0.08, cy - ch * 0.04);
    x.lineTo(cx + cw * 0.56, cy - ch * 0.14);
    x.lineTo(cx + cw * 0.56, cy + ch * 0.10);
    x.lineTo(cx + cw * 0.08, cy + ch * 0.02);
    x.closePath();
    x.fill();

    // 2. Свечение неона под машиной
    if ((neo[0] + neo[1] + neo[2]) > 0.08) {
      const nr = Math.round(neo[0] * 255), ng = Math.round(neo[1] * 255), nb = Math.round(neo[2] * 255);
      const nGrd = x.createRadialGradient(cx, cy + ch * 0.03, 2, cx, cy + ch * 0.03, cw * 0.16);
      nGrd.addColorStop(0, `rgba(${nr},${ng},${nb},0.34)`);
      nGrd.addColorStop(1, `rgba(${nr},${ng},${nb},0)`);
      x.fillStyle = nGrd;
      x.fillRect(cx - cw * 0.18, cy - ch * 0.06, cw * 0.36, ch * 0.16);
    }

    // 3. Отражение на мокром асфальте
    if (u.wet) {
      const wg = x.createLinearGradient(0, ch * 0.72, 0, ch);
      wg.addColorStop(0, 'rgba(70,130,210,0)');
      wg.addColorStop(0.5, 'rgba(95,155,235,0.14)');
      wg.addColorStop(1, 'rgba(15,25,45,0.18)');
      x.fillStyle = wg;
      x.fillRect(0, ch * 0.72, cw, ch * 0.28);
    }

    // 4. Виньетка
    const vg = x.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.34, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(4,6,12,${(0.32 + night * 0.26).toFixed(2)})`);
    x.fillStyle = vg;
    x.fillRect(0, 0, cw, ch);
  }

  function render(targetCv, u) {
    if (!ST.enabled || !targetCv || !u) { hide(targetCv); return; }
    const ov = ensureOverlayFor(targetCv);
    if (!ov) return;
    if (ov.style.display !== 'block') ov.style.display = 'block';

    // FPS watchdog: если кадры стабильно дольше 36 мс (<28 fps), переходим на лёгкий 2D fallback
    const now = performance.now();
    if (ST.lastFrameMs > 0) {
      const delta = now - ST.lastFrameMs;
      if (delta > 37 && ST.mode === 'webgl') {
        ST.slowFrames++;
        if (ST.slowFrames > 45) {
          ST.slowFrames = 0;
          switchToFallback();
        }
      } else {
        ST.slowFrames = Math.max(0, ST.slowFrames - 1);
      }
    }
    ST.lastFrameMs = now;

    if (ST.mode !== 'webgl' || !ST.gl || !ST.prog) {
      renderFallback2D(ov, u);
      return;
    }

    const gl = ST.gl;
    const scale = ST.quality === 'high' ? 0.85 : 0.65;
    const rw = Math.max(2, Math.round((ov.clientWidth || targetCv.clientWidth || 360) * scale));
    const rh = Math.max(2, Math.round((ov.clientHeight || targetCv.clientHeight || 360) * scale));
    if (ov.width !== rw || ov.height !== rh) {
      ov.width = rw;
      ov.height = rh;
      gl.viewport(0, 0, rw, rh);
    }

    gl.useProgram(ST.prog);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const hl = Array.isArray(u.hl) ? u.hl : [1.0, 0.92, 0.72];
    const neo = Array.isArray(u.neo) ? u.neo : [0.0, 0.0, 0.0];

    gl.uniform1f(ST.uLoc.u_time, Number(u.time) || 0);
    gl.uniform1f(ST.uLoc.u_speed, Math.max(0, Math.min(1, Number(u.speed) || 0)));
    gl.uniform1f(ST.uLoc.u_wet, Number(u.wet) ? 1.0 : 0.0);
    gl.uniform1f(ST.uLoc.u_nit, Number(u.nit) ? 1.0 : 0.0);
    gl.uniform1f(ST.uLoc.u_night, Math.max(0, Math.min(1, Number(u.night) ?? 0.7)));
    gl.uniform1f(ST.uLoc.u_mode, Number(u.mode) || 1.0);
    gl.uniform2f(ST.uLoc.u_car, Number(u.carX) || 0.35, Number(u.carY) || 0.78);
    gl.uniform3f(ST.uLoc.u_hl, Number(hl[0]) || 1, Number(hl[1]) || 0.9, Number(hl[2]) || 0.7);
    gl.uniform3f(ST.uLoc.u_neo, Number(neo[0]) || 0, Number(neo[1]) || 0, Number(neo[2]) || 0);
    gl.uniform1f(ST.uLoc.u_lampPhase, Number(u.lampPhase) || 0);
    gl.uniform2f(ST.uLoc.u_res, rw, rh);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function hide() {
    if (ST.overlayCv) ST.overlayCv.style.display = 'none';
  }

  function setEnabled(v, cv) {
    ST.enabled = !!v;
    if (!ST.enabled) hide(cv);
  }

  function setQuality(tier) {
    if (!['high', 'med', 'low'].includes(tier)) return;
    ST.quality = tier;
    if (tier === 'low' && ST.mode === 'webgl') switchToFallback();
  }

  window.NDShaders = {
    isEnabled: () => ST.enabled,
    setEnabled,
    setQuality,
    render,
    hide,
    getMode: () => ST.mode,
    getStats: () => ({ enabled: ST.enabled, mode: ST.mode, quality: ST.quality })
  };
})();
