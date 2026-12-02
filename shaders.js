(() => {
  'use strict';

  const VS_SRC = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      v_uv.y = 1.0 - v_uv.y;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // GLSL-шейдер: освещение, свечение фар и неона, блики по кузову, motion blur, плавный дождь
  const FS_SRC = `
    precision mediump float;
    varying vec2 v_uv;

    uniform sampler2D u_tex;
    uniform vec2 u_res;
    uniform float u_time;
    uniform float u_speed;     // 0..1 нормированная скорость
    uniform float u_wet;       // 0..1 дождь / мокрый асфальт
    uniform float u_nit;       // 0..1 активный N2O
    uniform float u_night;     // 0..1 ночь / закат
    uniform float u_mode;      // 0 = гараж, 1 = 2.5D драг, 2 = 2.5D город
    uniform vec2 u_car;        // экранная позиция авто (0..1)
    uniform vec3 u_hl;         // цвет фар
    uniform vec3 u_neo;        // цвет неона / подсветки
    uniform float u_lampPhase; // фаза пролёта фонарей в драге

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 uv = v_uv;
      vec2 px = 1.0 / max(u_res, vec2(1.0));

      // 1. Размытие в движении (горизонтальное в драге, радиальное в городе на высокой скорости / N2O)
      vec3 col = texture2D(u_tex, uv).rgb;
      float blurAmt = max(0.0, (u_speed - 0.25) * 0.011) + u_nit * 0.008;
      if (blurAmt > 0.0005 && u_mode > 0.5) {
        vec2 dir = (u_mode < 1.5)
          ? vec2(blurAmt, 0.0)
          : normalize(uv - vec2(0.5)) * blurAmt * length(uv - vec2(0.5)) * 1.4;
        // В драге не замыливаем верхний HUD
        float hudMask = (u_mode < 1.5) ? smoothstep(0.14, 0.26, uv.y) : 1.0;
        dir *= hudMask;
        vec3 acc = col * 0.42;
        acc += texture2D(u_tex, clamp(uv - dir * 0.5, 0.001, 0.999)).rgb * 0.24;
        acc += texture2D(u_tex, clamp(uv - dir * 1.0, 0.001, 0.999)).rgb * 0.18;
        acc += texture2D(u_tex, clamp(uv - dir * 1.6, 0.001, 0.999)).rgb * 0.10;
        acc += texture2D(u_tex, clamp(uv + dir * 0.4, 0.001, 0.999)).rgb * 0.06;
        col = acc;
      }

      // 2. Мягкий Bloom для ярких огней (фары, стопы, неоновые вывески, искры)
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec2 bOff = px * 3.2;
      vec3 b1 = texture2D(u_tex, clamp(uv + vec2( bOff.x,  bOff.y), 0.001, 0.999)).rgb;
      vec3 b2 = texture2D(u_tex, clamp(uv + vec2(-bOff.x,  bOff.y), 0.001, 0.999)).rgb;
      vec3 b3 = texture2D(u_tex, clamp(uv + vec2( bOff.x, -bOff.y), 0.001, 0.999)).rgb;
      vec3 b4 = texture2D(u_tex, clamp(uv + vec2(-bOff.x, -bOff.y), 0.001, 0.999)).rgb;
      vec3 bloomAvg = (b1 + b2 + b3 + b4) * 0.25;
      float bLum = dot(bloomAvg, vec3(0.299, 0.587, 0.114));
      col += max(vec3(0.0), bloomAvg - vec3(0.56)) * (0.42 + u_night * 0.35);

      // 3. Освещение фар, неона и динамические блики на кузове
      vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
      vec2 dCar = (uv - u_car) * aspect;

      // Свечение неона под днищем машины
      float neoLen = length(vec2(dCar.x * 0.55, (dCar.y - 0.03) * 2.6));
      float neoGlow = exp(-neoLen * 7.2) * (0.30 + u_night * 0.26);
      col += u_neo * neoGlow;

      if (u_mode < 1.5) {
        // В гараже и 2.5D-драге: направленный конус фар вправо + бегущий блик по кузову
        vec2 hlOrig = u_car + vec2(0.11, -0.02);
        vec2 dHl = (uv - hlOrig) * aspect;
        if (dHl.x > 0.0) {
          float cone = smoothstep(0.26 + dHl.x * 0.42, 0.0, abs(dHl.y - dHl.x * 0.05));
          float fall = exp(-dHl.x * 2.6);
          col += u_hl * cone * fall * (0.24 + u_night * 0.26);
        }

        // Движущийся металлический блик по кузову от уличных фонарей / ламп гаража
        float sweep = (u_mode < 0.5) ? sin(u_time * 1.1) * 0.22 : (fract(u_lampPhase) - 0.5) * 0.75;
        float bodyMask = exp(-length(vec2(dCar.x * 1.1, dCar.y * 3.4)) * 4.5);
        float glint = exp(-abs(dCar.x - sweep) * 24.0) * bodyMask;
        col += vec3(0.95, 0.96, 1.0) * glint * (0.26 + u_wet * 0.14);

        // Отражение света пролетающих фонарей на мокром/глянцевом асфальте
        if (u_mode > 0.5 && uv.y > 0.58 && uv.y < 0.91) {
          float lampX = fract(uv.x * 2.2 + u_lampPhase);
          float pool = exp(-abs(lampX - 0.5) * 9.5) * exp(-abs(uv.y - 0.78) * 9.0);
          col += vec3(1.0, 0.84, 0.58) * pool * (0.09 + u_wet * 0.16) * (0.4 + u_night * 0.6);
        }
      }

      // Свечение выхлопа N2O (синее хроматическое сияние по краям экрана)
      if (u_nit > 0.01) {
        float edge = smoothstep(0.25, 0.85, length(uv - vec2(0.5)));
        col += vec3(0.18, 0.58, 1.0) * edge * u_nit * 0.26;
      }

      // 4. Плавный GPU-дождь со стеклянными струями
      if (u_wet > 0.05 && u_mode > 0.5) {
        vec2 rUv = uv * vec2(32.0, 7.5);
        rUv.x += uv.y * 5.2 + u_speed * 2.2;
        rUv.y -= u_time * 9.5;
        vec2 id = floor(rUv);
        vec2 f = fract(rUv);
        float rnd = hash21(id);
        float streak = smoothstep(0.08, 0.0, abs(f.x - rnd)) * smoothstep(0.0, 0.4, f.y) * smoothstep(1.0, 0.45, f.y);
        float vis = step(0.62, hash21(id + 17.3));
        col += vec3(0.66, 0.82, 0.98) * streak * vis * u_wet * 0.22;
      }

      // 5. Кинематографическая ночная виньетка и лёгкий контраст
      float vig = 1.0 - smoothstep(0.45, 1.18, length((uv - 0.5) * vec2(1.15, 1.0))) * (0.22 + u_night * 0.18);
      col *= vig;
      col = mix(col, smoothstep(0.0, 1.0, col), 0.12);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  let fxCanvas = null, gl = null, prog = null, tex = null, vbo = null;
  let locs = {};
  let supported = false;
  let enabled = true;
  let contextLost = false;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  function init(canvasEl) {
    fxCanvas = canvasEl;
    if (!fxCanvas) return false;
    try {
      gl = fxCanvas.getContext('webgl', {
        alpha: false, antialias: false, depth: false, stencil: false,
        preserveDrawingBuffer: false, powerPreference: 'high-performance'
      }) || fxCanvas.getContext('experimental-webgl');
      if (!gl) return false;

      const vs = compile(gl.VERTEX_SHADER, VS_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FS_SRC);
      if (!vs || !fs) return false;

      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      const names = ['u_tex', 'u_res', 'u_time', 'u_speed', 'u_wet', 'u_nit', 'u_night', 'u_mode', 'u_car', 'u_hl', 'u_neo', 'u_lampPhase'];
      names.forEach(n => { locs[n] = gl.getUniformLocation(prog, n); });
      locs.a_pos = gl.getAttribLocation(prog, 'a_pos');

      fxCanvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        contextLost = true;
        syncVisibility(false);
      });
      fxCanvas.addEventListener('webglcontextrestored', () => {
        contextLost = false;
        init(fxCanvas);
      });

      supported = true;
      return true;
    } catch {
      supported = false;
      return false;
    }
  }

  function syncVisibility(showWebGL, srcCanvas) {
    if (!fxCanvas) return;
    if (showWebGL && supported && enabled && !contextLost) {
      fxCanvas.style.display = 'block';
      if (srcCanvas) srcCanvas.style.opacity = '0';
    } else {
      fxCanvas.style.display = 'none';
      if (srcCanvas) srcCanvas.style.opacity = '1';
      if (fxCanvas.width > 2) { fxCanvas.width = 1; fxCanvas.height = 1; }
    }
  }

  function setEnabled(v, srcCanvas) {
    enabled = !!v;
    if (!enabled) syncVisibility(false, srcCanvas);
  }

  function hide(srcCanvas) {
    syncVisibility(false, srcCanvas);
  }

  function render(srcCanvas, u) {
    if (!supported || !enabled || contextLost || !fxCanvas || !gl || !srcCanvas || srcCanvas.width < 4 || srcCanvas.height < 4) {
      syncVisibility(false, srcCanvas);
      return false;
    }
    syncVisibility(true, srcCanvas);

    const w = srcCanvas.width, h = srcCanvas.height;
    if (fxCanvas.width !== w || fxCanvas.height !== h) {
      fxCanvas.width = w;
      fxCanvas.height = h;
    }

    try {
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(locs.a_pos);
      gl.vertexAttribPointer(locs.a_pos, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);

      gl.uniform1i(locs.u_tex, 0);
      gl.uniform2f(locs.u_res, w, h);
      gl.uniform1f(locs.u_time, u.time || 0);
      gl.uniform1f(locs.u_speed, Math.max(0, Math.min(1, u.speed || 0)));
      gl.uniform1f(locs.u_wet, u.wet ? 1 : 0);
      gl.uniform1f(locs.u_nit, u.nit ? 1 : 0);
      gl.uniform1f(locs.u_night, u.night ? 1 : 0);
      gl.uniform1f(locs.u_mode, u.mode || 0);
      gl.uniform2f(locs.u_car, u.carX ?? 0.5, u.carY ?? 0.72);
      const hl = u.hl || [1.0, 0.93, 0.75];
      const neo = u.neo || [0.0, 0.0, 0.0];
      gl.uniform3f(locs.u_hl, hl[0], hl[1], hl[2]);
      gl.uniform3f(locs.u_neo, neo[0], neo[1], neo[2]);
      gl.uniform1f(locs.u_lampPhase, u.lampPhase || 0);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    } catch {
      syncVisibility(false, srcCanvas);
      return false;
    }
  }

  window.NDShaders = {
    init, setEnabled, hide, render,
    isSupported: () => supported && !contextLost,
    isEnabled: () => enabled && supported && !contextLost
  };
})();
