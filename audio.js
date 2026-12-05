(() => {
  'use strict';

  const MAX_VOICES = 10;          // Жёсткий лимит одновременных одноразовых звуков
  const MIN_SAME_GAP_MS = 28;     // Анти-спам одинаковых звуков в один кадр

  const ST = {
    ctx: null,
    masterGain: null,
    compressor: null,
    sfxBus: null,
    engBus: null,
    muted: false,
    volume: 0.78,
    unlocked: false,
    buffersReady: false,
    buffers: {},          // Предзагруженные / декодированные AudioBuffer'ы
    voices: [],           // Активный пул одноразовых источников
    lastFireAt: {},       // Анти-спам по ключу звука

    // Непрерывный движок автомобиля (без щелчков и разрывов)
    eng: {
      built: false,
      active: false,
      oscMain: null,
      oscHarm: null,
      oscSub: null,
      engFilter: null,
      engGain: null,
      turboOsc: null,
      turboFilter: null,
      turboGain: null,
      slipSrc: null,
      slipFilter: null,
      slipGain: null,
      nitSrc: null,
      nitFilter: null,
      nitGain: null,
      sirenOsc: null,
      sirenGain: null,
      sirenOn: false,
      lastRpm: 900,
      lastThrottle: false
    }
  };

  function getSaveMute() {
    try {
      const s = window.ND?.S?.set;
      if (s && s.snd === false) return true;
    } catch {}
    return ST.muted;
  }

  function applyMasterGain(instant = false) {
    if (!ST.ctx || !ST.masterGain) return;
    const muted = getSaveMute() || document.hidden;
    const target = muted ? 0.0001 : Math.max(0.0001, Math.min(0.95, ST.volume));
    const t = ST.ctx.currentTime;
    try {
      ST.masterGain.gain.cancelScheduledValues(t);
      if (instant) ST.masterGain.gain.setValueAtTime(target, t);
      else ST.masterGain.gain.setTargetAtTime(target, t, 0.025);
    } catch {}
  }

  // =========================================================================
  // 1. ПРЕДЗАГРУЗКА И ГЕНЕРАЦИЯ / ДЕКОДИРОВАНИЕ АУДИОБУФЕРОВ (ОДИН РАЗ)
  // =========================================================================
  function buildPreloadedBuffers(ctx) {
    if (ST.buffersReady || !ctx) return;
    ST.buffersReady = true;
    const sr = ctx.sampleRate || 44100;

    // 1. Зацикленный розовый/белый шум (2.0с) для шин, мокрого асфальта и N2O
    const noiseLen = Math.floor(sr * 2.0);
    const noiseBuf = ctx.createBuffer(1, noiseLen, sr);
    const nd = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      // Плавная сшивка концов, чтобы цикл не щёлкал на границе буфера
      const fade = i < 256 ? i / 256 : (i > noiseLen - 256 ? (noiseLen - i) / 256 : 1);
      nd[i] = Math.max(-0.9, Math.min(0.9, (b0 + b1 + b2 + w * 0.18) * 0.55)) * fade;
    }
    ST.buffers.noiseLoop = noiseBuf;

    // 2. Буфер глухого удара кузова / подвески (bumpThump) — 0.24с
    const thLen = Math.floor(sr * 0.24);
    const thBuf = ctx.createBuffer(1, thLen, sr);
    const td = thBuf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < thLen; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 21) * Math.min(1, i / 140);
      const freq = 115 * Math.exp(-t * 14) + 36;
      phase += (2 * Math.PI * freq) / sr;
      const grit = (Math.random() * 2 - 1) * Math.exp(-t * 35) * 0.28;
      td[i] = Math.tanh((Math.sin(phase) * 0.85 + grit) * env * 1.4);
    }
    ST.buffers.thump = thBuf;

    // 3. Буфер прокола / передува (blowout) — 0.42с
    const blLen = Math.floor(sr * 0.42);
    const blBuf = ctx.createBuffer(1, blLen, sr);
    const bd = blBuf.getChannelData(0);
    let p2 = 0;
    for (let i = 0; i < blLen; i++) {
      const t = i / sr;
      const pop = Math.exp(-t * 28) * Math.min(1, i / 80);
      const hiss = Math.exp(-t * 6.5) * Math.min(1, i / 300);
      p2 += (2 * Math.PI * (180 * Math.exp(-t * 12) + 42)) / sr;
      bd[i] = Math.tanh((Math.sin(p2) * pop * 0.9 + (Math.random() * 2 - 1) * hiss * 0.55) * 1.15);
    }
    ST.buffers.blowout = blBuf;

    // 4. Буфер приземления после трамплина (jumpLand) — 0.28с
    const jlLen = Math.floor(sr * 0.28);
    const jlBuf = ctx.createBuffer(1, jlLen, sr);
    const jd = jlBuf.getChannelData(0);
    let p3 = 0;
    for (let i = 0; i < jlLen; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 14) * Math.min(1, i / 180);
      p3 += (2 * Math.PI * (92 * Math.exp(-t * 10) + 30)) / sr;
      jd[i] = Math.tanh((Math.sin(p3) * 0.9 + (Math.random() * 2 - 1) * Math.exp(-t * 26) * 0.22) * env * 1.25);
    }
    ST.buffers.jumpLand = jlBuf;

    // 5. Буфер стравливания турбины (BOV / turbo flutter) — 0.30с
    const bvLen = Math.floor(sr * 0.30);
    const bvBuf = ctx.createBuffer(1, bvLen, sr);
    const bvd = bvBuf.getChannelData(0);
    for (let i = 0; i < bvLen; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 9.5) * Math.min(1, i / 220);
      const flutter = 0.55 + 0.45 * Math.sin(2 * Math.PI * 19 * t);
      bvd[i] = (Math.random() * 2 - 1) * env * flutter * 0.52;
    }
    ST.buffers.bov = bvBuf;

    // 6. Буфер щелчка переключения КПП (shift) — 0.085с
    const shLen = Math.floor(sr * 0.085);
    const shBuf = ctx.createBuffer(1, shLen, sr);
    const sd = shBuf.getChannelData(0);
    for (let i = 0; i < shLen; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 48) * Math.min(1, i / 45);
      sd[i] = (Math.sin(2 * Math.PI * 420 * t) * 0.55 + (Math.random() * 2 - 1) * 0.32) * env;
    }
    ST.buffers.shift = shBuf;
  }

  // Опциональная асинхронная предзагрузка и декодирование внешних аудиофайлов (decodeAudioData)
  async function preloadUrl(name, url) {
    if (!ST.ctx || !url) return false;
    try {
      const res = await fetch(url);
      if (!res.ok) return false;
      const arr = await res.arrayBuffer();
      const decoded = await ST.ctx.decodeAudioData(arr);
      ST.buffers[name] = decoded;
      return true;
    } catch {
      return false;
    }
  }

  // =========================================================================
  // 2. ПУЛ ИСТОЧНИКОВ И ЛИМИТ ОДНОВРЕМЕННЫХ ЗВУКОВ (БЕЗ ЩЕЛЧКОВ И ПЕРЕГРУЗА)
  // =========================================================================
  function pruneVoices() {
    const now = ST.ctx ? ST.ctx.currentTime : 0;
    ST.voices = ST.voices.filter(v => v && v.endAt > now);
  }

  function allocateVoiceSlot(priority = 1) {
    if (!ST.ctx) return false;
    pruneVoices();
    if (ST.voices.length < MAX_VOICES) return true;

    // Ищем самый старый низкоприоритетный голос для мягкого освобождения
    let victimIdx = -1;
    for (let i = 0; i < ST.voices.length; i++) {
      if (ST.voices[i].priority <= priority) { victimIdx = i; break; }
    }
    if (victimIdx < 0) victimIdx = 0;

    const v = ST.voices.splice(victimIdx, 1)[0];
    if (v) {
      const t = ST.ctx.currentTime;
      try {
        v.gain.gain.cancelScheduledValues(t);
        v.gain.gain.setTargetAtTime(0.0001, t, 0.008);
        v.src.stop(t + 0.035);
      } catch {}
    }
    return true;
  }

  function registerVoice(src, gain, durSec, priority = 1) {
    if (!ST.ctx) return;
    const endAt = ST.ctx.currentTime + durSec + 0.05;
    const entry = { src, gain, endAt, priority };
    ST.voices.push(entry);
    src.onended = () => {
      try { src.disconnect(); gain.disconnect(); } catch {}
      const idx = ST.voices.indexOf(entry);
      if (idx >= 0) ST.voices.splice(idx, 1);
    };
  }

  function canFireKey(key, gapMs = MIN_SAME_GAP_MS) {
    const now = performance.now();
    const prev = ST.lastFireAt[key] || 0;
    if (now - prev < gapMs) return false;
    ST.lastFireAt[key] = now;
    return true;
  }

  function playBuffer(key, { vol = 0.4, rate = 1.0, filterHz = 0, filterType = 'lowpass', priority = 1, gapMs = MIN_SAME_GAP_MS } = {}) {
    if (!ST.unlocked || !ST.ctx || ST.ctx.state !== 'running' || getSaveMute()) return;
    const buf = ST.buffers[key];
    if (!buf || !canFireKey('buf_' + key, gapMs)) return;
    if (!allocateVoiceSlot(priority)) return;

    const ctx = ST.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(Math.max(0.4, Math.min(2.2, rate)), t);

    const g = ctx.createGain();
    const safeVol = Math.max(0.001, Math.min(0.65, vol));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(safeVol, t + 0.006);

    if (filterHz > 0) {
      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(filterHz, t);
      src.connect(flt);
      flt.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(ST.sfxBus);

    const dur = buf.duration / Math.max(0.4, rate);
    registerVoice(src, g, dur, priority);
    try { src.start(t); } catch {}
  }

  // =========================================================================
  // 3. НЕПРЕРЫВНЫЙ ДВИГАТЕЛЬ + ТУРБО + ШИНЫ + N2O (ZERO-CLICK RAMPING)
  // =========================================================================
  function ensureEngineGraph() {
    if (ST.eng.built || !ST.ctx || !ST.buffers.noiseLoop) return;
    const ctx = ST.ctx;
    const t = ctx.currentTime;
    const e = ST.eng;

    // 1. Основной двигатель: 3 мягких генератора (фундаментал + гармоника + саб-бас) -> LPF -> Gain
    const oscMain = ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(55, t);

    const oscHarm = ctx.createOscillator();
    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(110, t);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(28, t);

    const mainMix = ctx.createGain(); mainMix.gain.setValueAtTime(0.32, t);
    const harmMix = ctx.createGain(); harmMix.gain.setValueAtTime(0.24, t);
    const subMix  = ctx.createGain(); subMix.gain.setValueAtTime(0.42, t);

    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.setValueAtTime(260, t);
    engFilter.Q.setValueAtTime(0.9, t);

    const engGain = ctx.createGain();
    engGain.gain.setValueAtTime(0.0001, t);

    oscMain.connect(mainMix); mainMix.connect(engFilter);
    oscHarm.connect(harmMix); harmMix.connect(engFilter);
    oscSub.connect(subMix);   subMix.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(ST.engBus);

    oscMain.start(t);
    oscHarm.start(t);
    oscSub.start(t);

    // 2. Свист турбины (синус через Bandpass)
    const turboOsc = ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.setValueAtTime(1400, t);
    const turboGain = ctx.createGain();
    turboGain.gain.setValueAtTime(0.0001, t);
    turboOsc.connect(turboGain);
    turboGain.connect(ST.engBus);
    turboOsc.start(t);

    // 3. Визг/шум шин при буксе и дрифте (из предрендеренного буфера шума)
    const slipSrc = ctx.createBufferSource();
    slipSrc.buffer = ST.buffers.noiseLoop;
    slipSrc.loop = true;
    const slipFilter = ctx.createBiquadFilter();
    slipFilter.type = 'bandpass';
    slipFilter.frequency.setValueAtTime(1350, t);
    slipFilter.Q.setValueAtTime(3.2, t);
    const slipGain = ctx.createGain();
    slipGain.gain.setValueAtTime(0.0001, t);
    slipSrc.connect(slipFilter);
    slipFilter.connect(slipGain);
    slipGain.connect(ST.engBus);
    slipSrc.start(t);

    // 4. Поток N2O (шипение)
    const nitSrc = ctx.createBufferSource();
    nitSrc.buffer = ST.buffers.noiseLoop;
    nitSrc.loop = true;
    const nitFilter = ctx.createBiquadFilter();
    nitFilter.type = 'highpass';
    nitFilter.frequency.setValueAtTime(2400, t);
    const nitGain = ctx.createGain();
    nitGain.gain.setValueAtTime(0.0001, t);
    nitSrc.connect(nitFilter);
    nitFilter.connect(nitGain);
    nitGain.connect(ST.engBus);
    nitSrc.start(t);

    e.oscMain = oscMain; e.oscHarm = oscHarm; e.oscSub = oscSub;
    e.engFilter = engFilter; e.engGain = engGain;
    e.turboOsc = turboOsc; e.turboGain = turboGain;
    e.slipSrc = slipSrc; e.slipFilter = slipFilter; e.slipGain = slipGain;
    e.nitSrc = nitSrc; e.nitFilter = nitFilter; e.nitGain = nitGain;
    e.built = true;
  }

  function updateEngine(p) {
    if (!ST.unlocked || !ST.ctx || ST.ctx.state !== 'running') return;
    if (!p || !p.on || getSaveMute() || document.hidden) {
      stopEngine();
      return;
    }
    ensureEngineGraph();
    const e = ST.eng;
    if (!e.built) return;

    const t = ST.ctx.currentTime;
    const maxRpm = Math.max(4500, Number(p.maxRpm) || 7500);
    const nowMs = performance.now();
    if (ST._lastEng && nowMs - ST._lastEng < 45) return; // защита от накопления automation-событий (треск)
    ST._lastEng = nowMs;
    const rpm = Math.max(700, Math.min(maxRpm * 1.06, Number(p.rpm) || 950));
    const rpmN = Math.max(0, Math.min(1.05, rpm / maxRpm));
    const throttle = !!p.throttle;
    const nit = !!p.nit;
    const slip = Math.max(0, Math.min(1, Number(p.slip) || 0));
    const wet = !!p.wet;

    // Тембр по типу двигателя (i4 / v6 / v8 / v10 / v12 / rotary / ev)
    const engType = String(p.type || 'i4').toLowerCase();
    const pitchMul = engType === 'v12' ? 1.38
      : engType === 'v10' ? 1.28
      : engType === 'rotary' ? 1.52
      : engType === 'v8' ? 0.82
      : engType === 'v6' ? 1.08
      : engType === 'ev' ? 2.15 : 0.96;

    const baseHz = Math.max(26, Math.min(520, (rpm / 60) * 0.95 * pitchMul));
    const harmRatio = engType === 'v8' ? 1.5 : (engType === 'v12' ? 2.0 : 1.75);

    e.oscMain.frequency.setTargetAtTime(baseHz, t, 0.032);
    e.oscHarm.frequency.setTargetAtTime(baseHz * harmRatio, t, 0.032);
    e.oscSub.frequency.setTargetAtTime(Math.max(22, baseHz * 0.5), t, 0.035);

    // Фильтр открывается под газом и на высоких оборотах — мягкий живой рёв без песка
    const cutHz = Math.min(2600, (throttle ? 420 : 210) + rpmN * (throttle ? 1650 : 620) + (nit ? 420 : 0));
    e.engFilter.frequency.setTargetAtTime(cutHz, t, 0.045);

    const engVol = (throttle ? 0.14 : 0.065) + rpmN * (throttle ? 0.12 : 0.045);
    e.engGain.gain.setTargetAtTime(Math.min(0.28, engVol), t, 0.05);

    // Турбина + автоматический BOV при резком сбросе газа с высоких оборотов
    if (p.hasTurbo) {
      const tbFreq = 1250 + rpmN * 2700 + (nit ? 650 : 0);
      const tbVol = throttle && rpmN > 0.42 ? Math.min(0.055, (rpmN - 0.42) * 0.095) : 0.0001;
      e.turboOsc.frequency.setTargetAtTime(tbFreq, t, 0.06);
      e.turboGain.gain.setTargetAtTime(tbVol, t, 0.06);
      if (e.lastThrottle && !throttle && e.lastRpm > maxRpm * 0.68) {
        playBuffer('bov', { vol: 0.20, rate: 1.0 + rpmN * 0.18, filterHz: 2800, filterType: 'bandpass', priority: 1, gapMs: 260 });
      }
    } else {
      e.turboGain.gain.setTargetAtTime(0.0001, t, 0.05);
    }

    // Шины (визг на сухом асфальте / мягкий плеск на мокром)
    const slipVol = slip > 0.08 && !p.airborne ? Math.min(0.14, slip * (wet ? 0.10 : 0.13)) : 0.0001;
    e.slipFilter.frequency.setTargetAtTime(wet ? 680 : (1280 + slip * 480), t, 0.05);
    e.slipFilter.Q.setTargetAtTime(wet ? 1.2 : 3.8, t, 0.05);
    e.slipGain.gain.setTargetAtTime(slipVol, t, 0.045);

    // N2O шипение
    e.nitGain.gain.setTargetAtTime(nit ? 0.095 : 0.0001, t, 0.04);

    e.active = true;
    e.lastRpm = rpm;
    e.lastThrottle = throttle;
  }

  function stopEngine() {
    if (!ST.eng.built || !ST.ctx) return;
    const t = ST.ctx.currentTime;
    const e = ST.eng;
    e.engGain.gain.setTargetAtTime(0.0001, t, 0.06);
    e.turboGain.gain.setTargetAtTime(0.0001, t, 0.05);
    e.slipGain.gain.setTargetAtTime(0.0001, t, 0.05);
    e.nitGain.gain.setTargetAtTime(0.0001, t, 0.05);
    e.active = false;
  }

  // =========================================================================
  // 4. ПУБЛИЧНЫЕ SFX МЕТОДЫ (С ПУЛОМ ГОЛОСОВ И АНТИ-КЛИППИНГ ОГИБАЮЩИМИ)
  // =========================================================================
  function beep(freq = 640, dur = 0.07, wave = 'triangle', vol = 0.07) {
    if (!ST.unlocked || !ST.ctx || ST.ctx.state !== 'running' || getSaveMute()) return;
    const f = Math.max(70, Math.min(3400, Number(freq) || 640));
    const d = Math.max(0.02, Math.min(0.45, Number(dur) || 0.07));
    const safeVol = Math.max(0.005, Math.min(0.22, Number(vol) || 0.07));
    if (!canFireKey('beep_' + Math.round(f / 40), 26)) return;
    if (!allocateVoiceSlot(1)) return;

    const ctx = ST.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = ['sine', 'triangle', 'sawtooth', 'square'].includes(wave) ? wave : 'triangle';
    osc.frequency.setValueAtTime(f, t);

    // Мягкий LPF срезает резкие гармоники у sawtooth/square, чтобы не было треска на динамике телефона
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(Math.min(4800, f * 3.4), t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(safeVol, t + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);

    osc.connect(flt);
    flt.connect(g);
    g.connect(ST.sfxBus);

    registerVoice(osc, g, d, 1);
    try {
      osc.start(t);
      osc.stop(t + d + 0.02);
    } catch {}
  }

  function bumpThump(intensity = 0.7) {
    const k = Math.max(0.15, Math.min(1, Number(intensity) || 0.7));
    playBuffer('thump', { vol: 0.24 + k * 0.28, rate: 0.85 + k * 0.25, priority: 2, gapMs: 75 });
  }

  function blowout() {
    playBuffer('blowout', { vol: 0.45, rate: 1.0, priority: 3, gapMs: 140 });
  }

  function jumpLand(intensity = 0.7) {
    const k = Math.max(0.2, Math.min(1, Number(intensity) || 0.7));
    playBuffer('jumpLand', { vol: 0.22 + k * 0.28, rate: 0.9 + k * 0.2, priority: 2, gapMs: 110 });
  }

  function shift(perfect = false) {
    playBuffer('shift', { vol: perfect ? 0.30 : 0.22, rate: perfect ? 1.18 : 0.96, priority: 2, gapMs: 70 });
    if (perfect) beep(760, 0.055, 'triangle', 0.06);
  }

  function bov() {
    playBuffer('bov', { vol: 0.24, rate: 1.05, filterHz: 2600, filterType: 'bandpass', priority: 1, gapMs: 180 });
  }

  function countdown(isGo = false) {
    beep(isGo ? 880 : 440, isGo ? 0.18 : 0.09, 'triangle', isGo ? 0.11 : 0.08);
  }

  function win() {
    beep(523, 0.09, 'triangle', 0.09);
    setTimeout(() => beep(659, 0.09, 'triangle', 0.09), 95);
    setTimeout(() => beep(784, 0.18, 'triangle', 0.10), 195);
  }

  function lose() {
    beep(310, 0.14, 'triangle', 0.08);
    setTimeout(() => beep(230, 0.22, 'triangle', 0.08), 140);
  }

  function click() {
    beep(580, 0.032, 'sine', 0.045);
  }

  function cash() {
    beep(740, 0.06, 'triangle', 0.075);
    setTimeout(() => beep(1040, 0.11, 'triangle', 0.08), 70);
  }

  // =========================================================================
  // 5. ИНИЦИАЛИЗАЦИЯ СТРОГО ПОСЛЕ ЖЕСТА ПОЛЬЗОВАТЕЛЯ + COMPRESSOR CHAIN
  // =========================================================================
  function init() {
    if (ST.ctx) {
      if (ST.ctx.state === 'suspended' && !document.hidden) {
        ST.ctx.resume().then(() => { ST.unlocked = true; applyMasterGain(false); }).catch(() => {});
      } else if (ST.ctx.state === 'running') {
        ST.unlocked = true;
        applyMasterGain(false);
      }
      return true;
    }

    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    try {
      const ctx = new AC({ latencyHint: 'interactive' });
      ST.ctx = ctx;

      // Цепочка мастеринга: [engBus, sfxBus] -> DynamicsCompressor -> masterGain -> destination
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

      const engBus = ctx.createGain();
      engBus.gain.setValueAtTime(0.86, ctx.currentTime);

      const sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(0.92, ctx.currentTime);

      engBus.connect(compressor);
      sfxBus.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      ST.compressor = compressor;
      ST.masterGain = masterGain;
      ST.engBus = engBus;
      ST.sfxBus = sfxBus;

      buildPreloadedBuffers(ctx);

      if (ctx.state === 'suspended') {
        ctx.resume().then(() => { ST.unlocked = true; applyMasterGain(false); }).catch(() => {});
      } else {
        ST.unlocked = true;
        applyMasterGain(false);
      }
      return true;
    } catch {
      return false;
    }
  }

  // Авторазблокировка строго по первому реальному жесту пользователя
  const gestureUnlock = () => {
    init();
    if (ST.unlocked) {
      window.removeEventListener('pointerdown', gestureUnlock, true);
      window.removeEventListener('touchstart', gestureUnlock, true);
      window.removeEventListener('keydown', gestureUnlock, true);
    }
  };
  window.addEventListener('pointerdown', gestureUnlock, { capture: true, passive: true });
  window.addEventListener('touchstart', gestureUnlock, { capture: true, passive: true });
  window.addEventListener('keydown', gestureUnlock, { capture: true, passive: true });

  // Пауза при сворачивании Telegram Mini App (исключает гул и разрывы при возврате)
  document.addEventListener('visibilitychange', () => {
    if (!ST.ctx) return;
    if (document.hidden) {
      stopEngine();
      applyMasterGain(true);
      try { ST.ctx.suspend(); } catch {}
    } else if (ST.unlocked) {
      ST.ctx.resume().then(() => applyMasterGain(false)).catch(() => {});
    }
  });

  window.NDAudio = {
    init,
    preloadUrl,
    updateEngine,
    stopEngine,
    beep,
    bumpThump,
    blowout,
    jumpLand,
    shift,
    gearShift: shift,
    bov,
    turboFlutter: bov,
    countdown,
    win,
    lose,
    click,
    cash,
    siren: () => {},
    setMuted: v => { ST.muted = !!v; applyMasterGain(false); if (ST.muted) stopEngine(); },
    isMuted: () => getSaveMute(),
    setVolume: v => { ST.volume = Math.max(0, Math.min(1, Number(v) || 0.78)); applyMasterGain(false); },
    getStats: () => ({
      unlocked: ST.unlocked,
      state: ST.ctx?.state || 'idle',
      activeVoices: ST.voices.length,
      maxVoices: MAX_VOICES,
      buffers: Object.keys(ST.buffers).length
    })
  };
})();
