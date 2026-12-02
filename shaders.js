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

  // Чёткий GLSL-шейдер БЕЗ мыла, БЕЗ bloom-размытия и БЕЗ резких границ света
  const FS_SRC = `
    precision mediump float;
    varying vec2 v_uv;

    uniform sampler2D u_tex;
    uniform vec2 u_res;
    uniform float u_time;
    uniform float u_speed;
    uniform float u_wet;
    uniform float u_nit;
    uniform float u_night;
    uniform float u_mode;
    uniform vec2 u_car;
    uniform vec3 u_hl;
    uniform vec3 u_neo;
    uniform float u_lampPhase;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 uv = v_uv;
      vec3 col = texture2D(u_tex, uv).rgb;
      vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
      vec2 dCar = (uv - u_car) * aspect;

      // 1. Мягкий неон под днищем (без засвета кузова)
      float neoLen = length(vec2(dCar.x * 0.58, (dCar.y - 0.045) * 3.0));
      col += u_neo * exp(-neoLen * 8.5) * (0.22 + u_night * 0.18);

      // 2. Плавный конус фар (smoothstep полностью убирает вертикальную стену!)
      if (u_mode < 1.5) {
        vec2 hlOrig = u_car + vec2(0.11, -0.01);
        vec2 dHl = (uv - hlOrig) * aspect;
        float fwd = smoothstep(-0.02, 0.08, dHl.x);
        float cone = smoothstep(0.18 + max(0.0, dHl.x) * 0.36, 0.0, abs(dHl.y - max(0.0, dHl.x) * 0.04));
        float fall = exp(-max(0.0, dHl.x) * 3.2);
        col += u_hl * fwd * cone * fall * (0.14 + u_night * 0.16);
      }

      // 3. Лёгкое синее свечение по краям при N2O
      if (u_nit > 0.01) {
        float edge = smoothstep(0.35, 0.92, length(uv - vec2(0.5)));
        col += vec3(0.16, 0.54, 1.0) * edge * u_nit * 0.18;
      }

      // 4. Плавный дождь (только тонкие капли, без замыливания фона)
      if (u_wet > 0.05 && u_mode > 0.5) {
        vec2 rUv = uv * vec2(34.0, 7.5);
        rUv.x += uv.y * 5.0 + u_speed * 2.0;
        rUv.y -= u_time * 9.5;
        vec2 id = floor(rUv);
        vec2 f = fract(rUv);
        float rnd = hash21(id);
        float streak = smoothstep(0.07, 0.0, abs(f.x - rnd)) * smoothstep(0.0, 0.4, f.y) * smoothstep(1.0, 0.45, f.y);
        float vis = step(0.65, hash21(id + 17.3));
        col += vec3(0.68, 0.84, 1.0) * streak * vis * u_wet * 0.20;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  let fxCanvas = null, gl = null, prog = null, tex = null, vbo = null;
  let locs = {}, supported = false, enabled = true, contextLost = false;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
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
      gl.attachShader(prog, vs); gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

      ['u_tex', 'u_res', 'u_time', 'u_speed', 'u_wet', 'u_nit', 'u_night', 'u_mode', 'u_car', 'u_hl', 'u_neo', 'u_lampPhase']
        .forEach(n => { locs[n] = gl.getUniformLocation(prog, n); });
      locs.a_pos = gl.getAttribLocation(prog, 'a_pos');

      fxCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); contextLost = true; syncVisibility(false); });
      fxCanvas.addEventListener('webglcontextrestored', () => { contextLost = false; init(fxCanvas); });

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

  function setEnabled(v, srcCanvas) { enabled = !!v; if (!enabled) syncVisibility(false, srcCanvas); }
  function hide(srcCanvas) { syncVisibility(false, srcCanvas); }

  function render(srcCanvas, u) {
    if (!supported || !enabled || contextLost || !fxCanvas || !gl || !srcCanvas || srcCanvas.width < 4 || srcCanvas.height < 4) {
      syncVisibility(false, srcCanvas);
      return false;
    }
    syncVisibility(true, srcCanvas);
    const w = srcCanvas.width, h = srcCanvas.height;
    if (fxCanvas.width !== w || fxCanvas.height !== h) { fxCanvas.width = w; fxCanvas.height = h; }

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
      const hl = u.hl || [1.0, 0.93, 0.75], neo = u.neo || [0, 0, 0];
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
