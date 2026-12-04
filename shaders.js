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

  // Чистый, деликатный ночной пост-шейдер БЕЗ засветов, БЕЗ эффекта нитро и БЕЗ деления на alpha:
  // - mode 0 (Гараж/Мастерская) и mode 2 (Город сверху): только мягкая виньетка по краям.
  // - mode 1 (Драг-заезд): мягкие отражения на мокром асфальте + лёгкая виньетка.
  const FS_SRC = `
    precision mediump float;
    varying vec2 v_uv;

    uniform float u_time;
    uniform float u_speed;
    uniform float u_wet;
    uniform float u_night;
    uniform float u_mode;
    uniform vec2  u_car;
    uniform vec3  u_hl;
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
      vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);

      // 1. Мягкая кинематографичная виньетка по краям экрана
      vec2 vc = uv - vec2(0.5);
      float rad = length(vc * vec2(1.02, 1.10));
      float vig = smoothstep(0.52, 1.02, rad) * (0.22 + u_night * 0.18);

      vec3 col = vec3(0.02, 0.03, 0.06);
      float alpha = vig;

      // 2. Отражения на мокром асфальте СТРОГО только в режиме драга (u_mode ~ 1.0)
      if (u_mode > 0.5 && u_mode < 1.5 && u_wet > 0.05) {
        float roadMask = smoothstep(0.68, 0.80, uv.y) * smoothstep(0.96, 0.90, uv.y);
        if (roadMask > 0.001) {
          float ripple = noise2(vec2(uv.x * 22.0 + u_lampPhase * 2.0, uv.y * 48.0 - u_time * 1.4));
          float puddle = smoothstep(0.38, 0.78, ripple);
          float lampWave = pow(max(0.0, 0.5 + 0.5 * sin(uv.x * 16.0 + u_lampPhase * 6.2831)), 5.0);
          vec3 lampCol = mix(vec3(0.92, 0.72, 0.44), vec3(0.45, 0.72, 0.96), 0.38);

          float reflBeam = smoothstep(0.02, 0.36, uv.x - u_car.x) * smoothstep(0.46, 0.06, uv.x - u_car.x);
          vec3 wetLight = lampCol * lampWave * 0.18 + u_hl * reflBeam * 0.14;
          float wetA = clamp((lampWave * 0.14 + reflBeam * 0.10) * puddle * roadMask * u_wet, 0.0, 0.20);

          if (wetA > 0.004) {
            col = mix(col, clamp(wetLight * 2.6, 0.0, 1.0), wetA / max(0.001, alpha + wetA));
            alpha = clamp(alpha + wetA, 0.0, 0.48);
          }
        }
      }

      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.46));
    }
  `;

  const ST = {
    enabled: true,
    mode: 'auto',
    quality: 'med',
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
    ov.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;display:none';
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
      const gl = ov.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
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

            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
            ST.vbo = buf;

            const aPos = gl.getAttribLocation(prog, 'a_pos');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

            ['u_time', 'u_speed', 'u_wet', 'u_night', 'u_mode', 'u_car', 'u_hl', 'u_lampPhase', 'u_res'].forEach(n => {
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

    const night = Number(u.night) || 0.5;
    const mode = Number(u.mode) || 0;

    // Лёгкий мокрый отблеск только в драге
    if (mode === 1 && u.wet) {
      const wg = x.createLinearGradient(0, ch * 0.72, 0, ch);
      wg.addColorStop(0, 'rgba(70,130,210,0)');
      wg.addColorStop(0.55, 'rgba(95,155,235,0.09)');
      wg.addColorStop(1, 'rgba(15,25,45,0.12)');
      x.fillStyle = wg;
      x.fillRect(0, ch * 0.72, cw, ch * 0.28);
    }

    // Деликатная виньетка (без засветов и без эффекта нитро)
    const vg = x.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.40, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.76);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(4,6,12,${(0.20 + night * 0.16).toFixed(2)})`);
    x.fillStyle = vg;
    x.fillRect(0, 0, cw, ch);
  }

  function render(targetCv, u) {
    if (!ST.enabled || !targetCv || !u) { hide(targetCv); return; }
    const ov = ensureOverlayFor(targetCv);
    if (!ov) return;
    if (ov.style.display !== 'block') ov.style.display = 'block';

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
    const scale = ST.quality === 'high' ? 0.75 : 0.6;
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

    gl.uniform1f(ST.uLoc.u_time, Number(u.time) || 0);
    gl.uniform1f(ST.uLoc.u_speed, Math.max(0, Math.min(1, Number(u.speed) || 0)));
    gl.uniform1f(ST.uLoc.u_wet, Number(u.wet) ? 1.0 : 0.0);
    gl.uniform1f(ST.uLoc.u_night, Math.max(0, Math.min(1, Number(u.night) ?? 0.65)));
    gl.uniform1f(ST.uLoc.u_mode, Number(u.mode) || 0.0);
    gl.uniform2f(ST.uLoc.u_car, Number(u.carX) || 0.35, Number(u.carY) || 0.78);
    gl.uniform3f(ST.uLoc.u_hl, Number(hl[0]) || 1, Number(hl[1]) || 0.9, Number(hl[2]) || 0.7);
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
