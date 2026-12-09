// Procedural Web Audio synthesizer: rain/alley DSP ambience, footsteps, fight/chase foley, delivery chimes, thunder, and generative chiptune/FM BGM.

export class AudioEngine {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerSubsystem("audio", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const handset = this.context.device.handset;
    const tier = this.context.device.tier;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    if (!this.context.config || !this.context.config.audio || !this.context.config.audio.audio) {
      throw new Error("AudioEngine requires CityContext.config.audio.audio (data/audio/audio.json)");
    }
    const audioCfg = this.context.config.audio.audio;
    const dspCfg = audioCfg.dspGraph;
    const bgmCfg = audioCfg.bgm;
    const ambCfg = audioCfg.ambientIntervals;
    const sfxCfg = audioCfg.sfxPatches;
    let AUDIO_STORE_SFX, AUDIO_STORE_BGM, rainSound, bgmState, BGM_CHORDS, BGM_BASS, BGM_MELODY, rainSndBox;
    let bgmSndBox;


function readAudioPref(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    if (v === "0") return false;
    if (v === "1") return true;
  } catch (err) {}
  return fallback;
}

function saveAudioPref(key, on) {
  try { localStorage.setItem(key, on ? "1" : "0"); } catch (err) {}
}

function audioAnyOn() {
  return !!(rainSound.on || bgmState.on);
}

function audioPausedNow() {
  if (!rainSound.on || document.hidden) return true;
  if (typeof __bus.runPaused === "function" && __bus.runPaused()) return true;
  if (typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet) return true;
  return false;
}

function disarmRainSound() {
  if (!rainSound.armed) return;
  rainSound.armed = false;
  removeEventListener("pointerup", armRainSound, true);
  removeEventListener("click", armRainSound, true);
  removeEventListener("keydown", armRainSound, true);
}

function resumeRainSound() {
  const ctx = rainSound.ctx;
  if (!ctx || !audioAnyOn() || document.hidden) return;
  if (ctx.state === "running") {
    if (rainSound.startGraph) rainSound.startGraph();
    disarmRainSound();
    return;
  }
  if (ctx.state === "suspended") {
    const p = ctx.resume();
    if (p && p.then) p.then(function () {
      if (rainSound.startGraph) rainSound.startGraph();
      if (ctx.state === "running") disarmRainSound();
    }).catch(function () {});
  }
}

function ensureRainSound() {
  if (rainSound.ctx) {
    resumeRainSound();
    return true;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  let ctx;
  try { ctx = new AC(); }
  catch (err) { return false; }
  rainSound.ctx = ctx;
  const rDsp = dspCfg.rain;
  const cDsp = dspCfg.city;
  const nDsp = dspCfg.night;
  const bDsp = dspCfg.bgmFilter;
  const n = ctx.sampleRate * 2;
  const bed = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = bed.getChannelData(ch);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = bed;
  src.loop = true;
  const washHp = ctx.createBiquadFilter();
  washHp.type = "highpass";
  washHp.frequency.value = rDsp.washHpHz;
  const washLp = ctx.createBiquadFilter();
  washLp.type = "lowpass";
  washLp.frequency.value = rDsp.washLpHz;
  const washGain = ctx.createGain();
  washGain.gain.value = rDsp.washGain;
  const bodyLp = ctx.createBiquadFilter();
  bodyLp.type = "lowpass";
  bodyLp.frequency.value = rDsp.bodyLpHz;
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = rDsp.bodyGain;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rDsp.lfoHz;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = rDsp.lfoDepth;
  lfo.connect(lfoGain);
  lfoGain.connect(washGain.gain);
  const master = ctx.createGain();
  master.gain.value = 0;
  const mix = ctx.createGain();
  mix.gain.value = 1;
  src.connect(washHp);
  washHp.connect(washLp);
  washLp.connect(washGain);
  washGain.connect(master);
  src.connect(bodyLp);
  bodyLp.connect(bodyGain);
  bodyGain.connect(master);
  master.connect(mix);
  rainSound.mix = mix;
  rainSound.linked = true;
  const citySrc = ctx.createBufferSource();
  citySrc.buffer = bed;
  citySrc.loop = true;
  const rumbleLp = ctx.createBiquadFilter();
  rumbleLp.type = "lowpass";
  rumbleLp.frequency.value = cDsp.rumbleLpHz;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = cDsp.rumbleGain;
  const rumbleLfo = ctx.createOscillator();
  rumbleLfo.frequency.value = cDsp.rumbleLfoHz;
  const rumbleLfoGain = ctx.createGain();
  rumbleLfoGain.gain.value = cDsp.rumbleLfoDepth;
  rumbleLfo.connect(rumbleLfoGain);
  rumbleLfoGain.connect(rumbleGain.gain);
  const murmurBp = ctx.createBiquadFilter();
  murmurBp.type = "bandpass";
  murmurBp.frequency.value = cDsp.murmurBpHz;
  murmurBp.Q.value = cDsp.murmurBpQ;
  const murmurGain = ctx.createGain();
  murmurGain.gain.value = cDsp.murmurGain;
  const murmurLfo = ctx.createOscillator();
  murmurLfo.frequency.value = cDsp.murmurLfoHz;
  const murmurLfoGain = ctx.createGain();
  murmurLfoGain.gain.value = cDsp.murmurLfoDepth;
  murmurLfo.connect(murmurLfoGain);
  murmurLfoGain.connect(murmurGain.gain);
  const murmurSweep = ctx.createOscillator();
  murmurSweep.frequency.value = cDsp.murmurSweepHz;
  const murmurSweepGain = ctx.createGain();
  murmurSweepGain.gain.value = cDsp.murmurSweepDepth;
  murmurSweep.connect(murmurSweepGain);
  murmurSweepGain.connect(murmurBp.frequency);
  const cityGain = ctx.createGain();
  cityGain.gain.value = 0;
  const cityComp = ctx.createDynamicsCompressor();
  cityComp.threshold.value = cDsp.compressor.threshold;
  cityComp.knee.value = cDsp.compressor.knee;
  cityComp.ratio.value = cDsp.compressor.ratio;
  cityComp.attack.value = cDsp.compressor.attack;
  cityComp.release.value = cDsp.compressor.release;
  citySrc.connect(rumbleLp);
  rumbleLp.connect(rumbleGain);
  rumbleGain.connect(cityGain);
  citySrc.connect(murmurBp);
  murmurBp.connect(murmurGain);
  murmurGain.connect(cityGain);
  cityGain.connect(cityComp);
  cityComp.connect(mix);
  rainSound.cityComp = cityComp;
  rainSound.cityLinked = true;
  // Night is a different room. A low wash and a fluorescent hum, not the
  // daytime rumble turned down.
  const nightSrc = ctx.createBufferSource();
  nightSrc.buffer = bed;
  nightSrc.loop = true;
  const nightLp = ctx.createBiquadFilter();
  nightLp.type = "lowpass";
  nightLp.frequency.value = nDsp.lpHz;
  const nightGain = ctx.createGain();
  nightGain.gain.value = nDsp.gain;
  const hum = ctx.createOscillator();
  hum.type = "sine";
  hum.frequency.value = nDsp.hum1Hz;
  const hum2 = ctx.createOscillator();
  hum2.type = "sine";
  hum2.frequency.value = nDsp.hum2Hz;
  const humGain = ctx.createGain();
  humGain.gain.value = nDsp.humGain;
  const nightBus = ctx.createGain();
  nightBus.gain.value = 0;
  nightSrc.connect(nightLp);
  nightLp.connect(nightGain);
  nightGain.connect(nightBus);
  hum.connect(humGain);
  hum2.connect(humGain);
  humGain.connect(nightBus);
  nightBus.connect(mix);
  rainSound.nightLinked = true;
  rainSound.nightBus = nightBus;
  rainSound.nightSrc = nightSrc;
  rainSound.hum = hum;
  rainSound.hum2 = hum2;
  if (rainSound.on) {
    mix.connect(ctx.destination);
    rainSound.mixLinked = true;
  } else {
    rainSound.mixLinked = false;
  }
  const dn = Math.floor(ctx.sampleRate * 0.08);
  const drop = ctx.createBuffer(1, dn, ctx.sampleRate);
  const dd = drop.getChannelData(0);
  for (let i = 0; i < dn; i++) {
    const t = i / dn;
    dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6);
  }
  // Pre-baked shared white & brown noise buffers eliminate main-thread buffer allocation hitches during thunder/SFX.
  const wn = ctx.sampleRate * 4;
  const whiteBuf = ctx.createBuffer(1, wn, ctx.sampleRate);
  const brownBuf = ctx.createBuffer(1, wn, ctx.sampleRate);
  const wd = whiteBuf.getChannelData(0);
  const bd = brownBuf.getChannelData(0);
  let brAcc = 0;
  for (let i = 0; i < wn; i++) {
    const wv = Math.random() * 2 - 1;
    wd[i] = wv;
    brAcc = brAcc * 0.98 + wv * 0.02;
    bd[i] = Math.max(-1, Math.min(1, brAcc * 3.4));
  }
  const sfxGain = ctx.createGain();
  sfxGain.gain.value = dspCfg.sfxMasterGain;
  sfxGain.connect(ctx.destination);
  rainSound.sfxGain = sfxGain;
  const bgmLp = ctx.createBiquadFilter();
  bgmLp.type = "lowpass";
  bgmLp.frequency.value = bDsp.initLpHz;
  bgmLp.Q.value = bDsp.initQ;
  const bgmBus = ctx.createGain();
  bgmBus.gain.value = 0;
  bgmLp.connect(bgmBus);
  bgmBus.connect(ctx.destination);
  bgmState.lp = bgmLp;
  bgmState.bus = bgmBus;
  rainSound.master = master;
  rainSound.washGain = washGain;
  rainSound.bodyGain = bodyGain;
  rainSound.dropBuf = drop;
  rainSound.whiteBuf = whiteBuf;
  rainSound.brownBuf = brownBuf;
  rainSound.cityGain = cityGain;
  rainSound.rumbleGain = rumbleGain;
  rainSound.murmurGain = murmurGain;
  rainSound.startGraph = function () {
    if (!rainSound.on || rainSound.graphStarted || ctx.state !== "running") return;
    if (!rainSound.mixLinked && rainSound.mix) {
      rainSound.mix.connect(ctx.destination);
      rainSound.mixLinked = true;
    }
    rainSound.graphStarted = true;
    src.start();
    lfo.start();
    citySrc.start();
    rumbleLfo.start();
    murmurLfo.start();
    murmurSweep.start();
    nightSrc.start();
    hum.start();
    hum2.start();
  };
  if (ctx.state === "running") rainSound.startGraph();
  else {
    const resumed = ctx.resume();
    if (resumed && resumed.then) resumed.then(function () { rainSound.startGraph(); }).catch(function () {});
  }
  return true;
}

function ambientVoiceCap() {
  return (handset || tier === 0) ? audioCfg.voiceCaps.lowTier : audioCfg.voiceCaps.highTier;
}

function dropRain() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running") return;
  if ((rainSound.voices || 0) >= ambientVoiceCap()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.dropBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  const zinc = Math.random() < 0.72;
  bp.frequency.value = zinc ? 1800 + Math.random() * 3400 : 520 + Math.random() * 700;
  bp.Q.value = zinc ? 1.4 + Math.random() * 2.4 : 0.7;
  const g = ctx.createGain();
  const peak = (zinc ? 0.16 : 0.1) + Math.random() * 0.14;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (zinc ? 0.045 : 0.09));
  src.connect(bp);
  bp.connect(g);
  g.connect(rainSound.master);
  src.start(t);
  src.stop(t + 0.12);
  src.onended = cityDone([src, bp, g]);
}

function cityPan(ctx, node, where) {
  if (!ctx.createStereoPanner) {
    node.connect(where);
    return null;
  }
  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.random() * 1.5 - 0.75;
  node.connect(pan);
  pan.connect(where);
  return pan;
}

function cityDone(nodes, ambient) {
  const countAmbient = ambient !== false;
  if (countAmbient) rainSound.voices = (rainSound.voices || 0) + 1;
  let done = false;
  return function () {
    if (!done) {
      done = true;
      if (countAmbient) rainSound.voices = Math.max(0, (rainSound.voices || 1) - 1);
    }
    for (let i = 0; i < nodes.length; i++) {
      try { nodes[i].disconnect(); } catch (err) {}
    }
  };
}

function cityHorn() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.cityGain) return;
  const t = ctx.currentTime;
  const twin = Math.random() < 0.7;
  const f1 = 390 + Math.random() * 70;
  const o1 = ctx.createOscillator();
  o1.type = "sawtooth";
  o1.frequency.value = f1;
  const o2 = ctx.createOscillator();
  o2.type = "sawtooth";
  o2.frequency.value = twin ? f1 * (1.22 + Math.random() * 0.08) : f1 * 1.01;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1600;
  const g = ctx.createGain();
  const peak = 0.16 + Math.random() * 0.06;
  const blasts = Math.random() < 0.55 ? 2 : 1;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.018);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  if (blasts === 2) {
    g.gain.setValueAtTime(0.0001, t + 0.19);
    g.gain.exponentialRampToValueAtTime(peak * 0.85, t + 0.23);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  }
  o1.connect(lp);
  o2.connect(lp);
  const pan = cityPan(ctx, g, rainSound.cityGain);
  lp.connect(g);
  const stop = t + (blasts === 2 ? 0.5 : 0.2);
  o1.start(t);
  o2.start(t);
  o1.stop(stop);
  o2.stop(stop);
  o1.onended = cityDone([o1, o2, lp, g, pan].filter(Boolean));
}

function cityVoice() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.cityGain || !rainSound.whiteBuf) return;
  const dur = 0.18 + Math.random() * 0.4;
  const syll = 2 + Math.floor(Math.random() * 3);
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.whiteBuf;
  src.loop = true;
  const hi = ctx.createBiquadFilter();
  hi.type = "bandpass";
  hi.frequency.value = 900 + Math.random() * 1100;
  hi.Q.value = 2.4 + Math.random() * 2.2;
  const lo = ctx.createBiquadFilter();
  lo.type = "bandpass";
  lo.frequency.value = 280 + Math.random() * 260;
  lo.Q.value = 1.1;
  const g = ctx.createGain();
  const peak = 0.11 + Math.random() * 0.07;
  const step = dur / syll;
  g.gain.setValueAtTime(0.0001, t);
  for (let s = 0; s < syll; s++) {
    const t0 = t + s * step;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + step * 0.42);
    g.gain.linearRampToValueAtTime(0.0001, t0 + step * 0.94);
  }
  src.connect(hi);
  src.connect(lo);
  hi.connect(g);
  lo.connect(g);
  const pan = cityPan(ctx, g, rainSound.cityGain);
  src.start(t, Math.random() * 3.0, dur + 0.02);
  src.onended = cityDone([src, hi, lo, g, pan].filter(Boolean));
}

function cityPass() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.cityGain) return;
  const t = ctx.currentTime;
  const dir = Math.random() < 0.5 ? -1 : 1;
  const o = ctx.createOscillator();
  o.type = "sawtooth";
  const f0 = 68 + Math.random() * 36;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.linearRampToValueAtTime(f0 * 1.4, t + 0.7);
  o.frequency.linearRampToValueAtTime(f0 * 0.82, t + 1.7);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 260;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2, t + 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.75);
  o.connect(lp);
  lp.connect(g);
  let pan = null;
  if (ctx.createStereoPanner) {
    pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-dir * 0.8, t);
    pan.pan.linearRampToValueAtTime(dir * 0.8, t + 1.7);
    g.connect(pan);
    pan.connect(rainSound.cityGain);
  } else g.connect(rainSound.cityGain);
  o.start(t);
  o.stop(t + 1.85);
  o.onended = cityDone([o, lp, g, pan].filter(Boolean));
}

function hornGap(night) {
  const rep = ambCfg.repeat;
  const day = rep.hornDay[0] + Math.random() * rep.hornDay[1];
  const nite = rep.hornNight[0] + Math.random() * rep.hornNight[1];
  return day + (nite - day) * night;
}

function voiceGap(night, wet, low) {
  const rep = ambCfg.repeat;
  const span = low ? rep.voiceLow : rep.voiceHigh;
  const day = span[0] + Math.random() * span[1];
  return day * (1 + night * rep.voiceNightScale) * (1 + wet * rep.voiceWetScale);
}

function passGap(night) {
  const rep = ambCfg.repeat;
  return (rep.passDay[0] + Math.random() * rep.passDay[1]) * (1 + night * rep.passNightScale);
}

function dayBell() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.cityGain) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(1480 + Math.random() * 120, t);
  o.frequency.exponentialRampToValueAtTime(980, t + 0.22);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g);
  const pan = cityPan(ctx, g, rainSound.cityGain);
  o.start(t);
  o.stop(t + 0.32);
  o.onended = cityDone([o, g, pan].filter(Boolean));
}

function dayRadio() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.cityGain || !rainSound.whiteBuf) return;
  const dur = 1.4 + Math.random() * 1.6;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.whiteBuf;
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1600 + Math.random() * 800;
  bp.Q.value = 0.8;
  const am = ctx.createGain();
  am.gain.value = 0.45;
  const mod = ctx.createOscillator();
  mod.frequency.value = 4.5 + Math.random() * 3.5;
  const modG = ctx.createGain();
  modG.gain.value = 0.25;
  mod.connect(modG);
  modG.connect(am.gain);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp);
  bp.connect(am);
  am.connect(g);
  const pan = cityPan(ctx, g, rainSound.cityGain);
  mod.start(t);
  mod.stop(t + dur + 0.02);
  src.start(t, Math.random() * 2.0, dur + 0.02);
  src.onended = cityDone([src, mod, modG, bp, am, g, pan].filter(Boolean));
}

function nightClack() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.nightBus || !rainSound.dropBuf) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.dropBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2200 + Math.random() * 1400;
  bp.Q.value = 4;
  const g = ctx.createGain();
  const peak = 0.16 + Math.random() * 0.08;
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  src.connect(bp);
  bp.connect(g);
  const pan = cityPan(ctx, g, rainSound.nightBus);
  src.start(t, 0, 0.05);
  src.onended = cityDone([src, bp, g, pan].filter(Boolean));
}

function nightCricket() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.nightBus) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.value = 3800 + Math.random() * 600;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  const chirps = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < chirps; i++) {
    const at = t + i * 0.09;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.03, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  }
  o.connect(g);
  const pan = cityPan(ctx, g, rainSound.nightBus);
  o.start(t);
  o.stop(t + chirps * 0.09 + 0.04);
  o.onended = cityDone([o, g, pan].filter(Boolean));
}

function nightDrip() {
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.nightBus || !rainSound.dropBuf) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.dropBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 900 + Math.random() * 1600;
  bp.Q.value = 2.2;
  const g = ctx.createGain();
  g.gain.value = 0.08 + Math.random() * 0.05;
  src.connect(bp);
  bp.connect(g);
  const pan = cityPan(ctx, g, rainSound.nightBus);
  src.start(t);
  src.stop(t + 0.1);
  src.onended = cityDone([src, bp, g, pan].filter(Boolean));
}

function fightPunch(att) {
  if (audioPausedNow()) return;
  const ctx = rainSound.ctx;
  const bus = rainSound.sfxGain || rainSound.cityGain;
  if (!ctx || ctx.state !== "running" || !bus || !rainSound.dropBuf) return;
  const k = att == null ? 1 : att;
  const t = ctx.currentTime;
  // Noise slap + low body thud
  const src = ctx.createBufferSource();
  src.buffer = rainSound.dropBuf;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 340 + Math.random() * 180;
  const g = ctx.createGain();
  g.gain.setValueAtTime((0.22 + Math.random() * 0.08) * k, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.095);
  src.connect(lp);
  lp.connect(g);
  const pan = cityPan(ctx, g, bus);
  src.start(t, 0, 0.10);
  src.onended = cityDone([src, lp, g, pan].filter(Boolean));
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(135 + Math.random() * 35, t);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.085);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.16 * k, t);
  og.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
  o.connect(og);
  const pan2 = cityPan(ctx, og, bus);
  o.start(t);
  o.stop(t + 0.10);
  o.onended = cityDone([o, og, pan2].filter(Boolean));
}

function fightGrunt(att) {
  if (audioPausedNow()) return;
  const ctx = rainSound.ctx;
  const bus = rainSound.sfxGain || rainSound.cityGain;
  if (!ctx || ctx.state !== "running" || !bus) return;
  const k = att == null ? 1 : att;
  const t = ctx.currentTime;
  const dur = 0.12 + Math.random() * 0.08;
  const o = ctx.createOscillator();
  o.type = "sawtooth";
  const f = 125 + Math.random() * 65;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.72, t + dur);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 260 + Math.random() * 160;
  bp.Q.value = 1.6;
  const g = ctx.createGain();
  const peak = (0.09 + Math.random() * 0.04) * k;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.025);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(bp);
  bp.connect(g);
  const pan = cityPan(ctx, g, bus);
  o.start(t);
  o.stop(t + dur + 0.015);
  o.onended = cityDone([o, bp, g, pan].filter(Boolean));
}

function fightWhoosh(att) {
  if (audioPausedNow()) return;
  const ctx = rainSound.ctx;
  const bus = rainSound.sfxGain || rainSound.cityGain;
  if (!ctx || ctx.state !== "running" || !bus || !rainSound.whiteBuf) return;
  const k = att == null ? 1 : att;
  const t = ctx.currentTime;
  const dur = 0.11 + Math.random() * 0.05;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.whiteBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(480 + Math.random() * 180, t);
  bp.frequency.exponentialRampToValueAtTime(1650 + Math.random() * 450, t + dur * 0.65);
  bp.frequency.exponentialRampToValueAtTime(360, t + dur);
  bp.Q.value = 1.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.11 * k, t + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp);
  bp.connect(g);
  const pan = cityPan(ctx, g, bus);
  src.start(t, Math.random() * 1.5, dur + 0.02);
  src.onended = cityDone([src, bp, g, pan].filter(Boolean));
}

function fightClatter(att) {
  if (audioPausedNow()) return;
  const ctx = rainSound.ctx;
  const bus = rainSound.sfxGain || rainSound.cityGain;
  if (!ctx || ctx.state !== "running" || !bus || !rainSound.whiteBuf) return;
  const k = att == null ? 1 : att;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.whiteBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1400 + Math.random() * 900;
  bp.Q.value = 3.2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.14 * k, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  src.connect(bp);
  bp.connect(g);
  const pan = cityPan(ctx, g, bus);
  src.start(t, Math.random() * 2.0, 0.18);
  src.onended = cityDone([src, bp, g, pan].filter(Boolean));
  const o = ctx.createOscillator();
  o.type = "triangle";
  const f = 520 + Math.random() * 340;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.86, t + 0.14);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.07 * k, t);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  o.connect(og);
  const pan2 = cityPan(ctx, og, bus);
  o.start(t);
  o.stop(t + 0.16);
  o.onended = cityDone([o, og, pan2].filter(Boolean));
}

function chaseShout(att, urgent) {
  if (audioPausedNow()) return;
  const ctx = rainSound.ctx;
  const bus = rainSound.sfxGain || rainSound.cityGain;
  if (!ctx || ctx.state !== "running" || !bus) return;
  const k = att == null ? 1 : att;
  const t = ctx.currentTime;
  const dur = urgent ? 0.24 + Math.random() * 0.09 : 0.17 + Math.random() * 0.08;
  const o = ctx.createOscillator();
  o.type = "sawtooth";
  const f = urgent ? 195 + Math.random() * 75 : 155 + Math.random() * 60;
  o.frequency.setValueAtTime(f * 0.92, t);
  o.frequency.exponentialRampToValueAtTime(f * 1.18, t + dur * 0.35);
  o.frequency.exponentialRampToValueAtTime(f * 0.78, t + dur);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(620 + Math.random() * 240, t);
  bp.frequency.exponentialRampToValueAtTime(420, t + dur);
  bp.Q.value = 2.4;
  const g = ctx.createGain();
  const peak = (urgent ? 0.12 : 0.085) * k;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.022);
  g.gain.exponentialRampToValueAtTime(peak * 0.65, t + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(bp);
  bp.connect(g);
  const pan = cityPan(ctx, g, bus);
  o.start(t);
  o.stop(t + dur + 0.02);
  o.onended = cityDone([o, bp, g, pan].filter(Boolean));
}

function chaseFootstep(att, wet) {
  if (audioPausedNow()) return;
  const ctx = rainSound.ctx;
  const bus = rainSound.sfxGain || rainSound.cityGain;
  if (!ctx || ctx.state !== "running" || !bus || !rainSound.dropBuf) return;
  const k = att == null ? 1 : att;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.dropBuf;
  const flt = ctx.createBiquadFilter();
  flt.type = wet ? "bandpass" : "lowpass";
  flt.frequency.value = wet ? 1150 + Math.random() * 650 : 380 + Math.random() * 140;
  if (wet) flt.Q.value = 1.1;
  const g = ctx.createGain();
  const peak = (wet ? 0.14 : 0.12) * k;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (wet ? 0.075 : 0.055));
  src.connect(flt);
  flt.connect(g);
  const pan = cityPan(ctx, g, bus);
  src.start(t, 0, 0.085);
  src.onended = cityDone([src, flt, g, pan].filter(Boolean));
}

function playRunSfx(kind, opt) {
  const allowPaused = (kind === "ui" || kind === "shiftEnd" || kind === "shiftStart");
  if (allowPaused ? (!rainSound.on || document.hidden) : audioPausedNow()) return;
  if (!rainSound.ctx) ensureRainSound();
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.sfxGain) return;
  const out = (kind === "ui" || kind === "shiftEnd") ? ctx.destination : rainSound.sfxGain;
  const t = ctx.currentTime;
  function tone(type, f0, f1, delay, dur, peak, lpFreq) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t + delay);
    if (f1 != null && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + delay);
    g.gain.exponentialRampToValueAtTime(peak, t + delay + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
    const nodes = [o, g];
    if (lpFreq) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lpFreq;
      o.connect(lp);
      lp.connect(g);
      nodes.push(lp);
    } else {
      o.connect(g);
    }
    g.connect(out);
    o.start(t + delay);
    o.stop(t + delay + dur + 0.015);
    o.onended = cityDone(nodes, false);
  }
  function noise(buf, filterType, f0, f1, q, delay, dur, peak) {
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(f0, t + delay);
    if (f1 != null && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + delay + dur);
    if (q != null) flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + delay);
    g.gain.exponentialRampToValueAtTime(peak, t + delay + Math.min(0.008, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(out);
    src.start(t + delay, 0, dur + 0.02);
    src.onended = cityDone([src, flt, g], false);
  }
  function playPatch(patch) {
    if (!patch) return;
    const tones = patch.tones || [];
    for (let i = 0; i < tones.length; i++) {
      const n = tones[i];
      tone(n.wave, n.f0, n.f1, n.delay, n.dur, n.peak, n.lp);
    }
    const noises = patch.noises || [];
    for (let i = 0; i < noises.length; i++) {
      const n = noises[i];
      const buf = n.buf === "white" ? rainSound.whiteBuf : rainSound.dropBuf;
      noise(buf, n.filter, n.f0, n.f1, n.q, n.delay, n.dur, n.peak);
    }
  }
  if (kind === "pickup") {
    playPatch(opt === "lift" ? sfxCfg.pickup.lift : sfxCfg.pickup.normal);
  } else if (kind === "deliver") {
    playPatch(sfxCfg.deliver);
  } else if (kind === "bump") {
    const bp = sfxCfg.bump;
    const isObj = !!(opt && typeof opt === "object");
    const mode = isObj ? opt.mode : opt;
    const dropped = isObj ? !!opt.dropped : (opt === "break" || opt === "spill");
    const isHit = isObj ? !!opt.hit : (opt === "hit");
    const wetDrop = isObj ? !!opt.wet : (__bus.wxNow.rain > 0.15);
    const onRoof = isObj ? !!opt.roof : !!__bus.roofStay;
    // Initial shoulder/body collision thud
    playPatch(bp.thud);
    if (dropped) {
      // Delayed ground impact (d0) + secondary box bounce/settle (d1)
      const d0 = bp.dropImpactDelay;
      const d1 = bp.dropBounceDelay;
      tone("sine", onRoof ? 116 : 132, onRoof ? 42 : 48, d0, 0.10, 0.22);
      noise(rainSound.dropBuf, "bandpass", onRoof ? 680 : 820, 290, 1.1, d0, 0.09, 0.19);
      tone("triangle", 168, 78, d1, 0.065, 0.11, 560);
      noise(rainSound.dropBuf, "bandpass", 960, 440, 1.3, d1, 0.06, 0.11);
      if (wetDrop) {
        // Puddle splash + rain spray on wet ground impact
        noise(rainSound.dropBuf, "bandpass", 1480, 560, 1.1, d0 + 0.005, 0.14, 0.15);
        noise(rainSound.whiteBuf, "highpass", 2500, 1300, 0.85, d0 + 0.01, 0.11, 0.075);
      }
      if (mode === "break") playPatch(bp.dropBreak);
      else if (mode === "spill") playPatch(bp.dropSpill);
    } else if (isHit) {
      // Soft-bump near-drop warning: ceramic/glass rattle for fragile, container slosh for spillable
      if (mode === "break") playPatch(bp.hitBreak);
      else if (mode === "spill") playPatch(bp.hitSpill);
      else playPatch(bp.hitKeep);
    }
  } else if (kind === "fail") {
    playPatch(sfxCfg.fail);
  } else if (kind === "tick") {
    const tk = sfxCfg.tick;
    const late = !!opt;
    const f = late ? (Math.ceil(__bus.run.shift) % 2 === 0 ? tk.lateEvenHz : tk.lateOddHz) : tk.normalHz;
    tone(late ? "triangle" : "sine", f, f * tk.endFreqRatio, 0, late ? tk.lateDur : tk.normalDur, late ? tk.latePeak : tk.normalPeak);
  } else if (kind === "step") {
    const st = sfxCfg.step;
    const surface = (opt && opt.surface) || "dry";
    const fast = !!(opt && opt.fast);
    const k = (fast ? st.fastGain : st.slowGain) * (0.9 + Math.random() * 0.2);
    if (surface === "plank") {
      const p = st.plank;
      tone("triangle", p.toneBaseHz + Math.random() * p.toneRandHz, p.toneEndHz, 0, p.toneDur, p.tonePeak * k, p.toneLp);
      noise(rainSound.dropBuf, "bandpass", p.noiseBaseHz + Math.random() * p.noiseRandHz, p.noiseEndHz, p.noiseQ, 0, p.noiseDur, p.noisePeak * k);
    } else if (surface === "wet") {
      const w = st.wet;
      tone("sine", w.toneBaseHz + Math.random() * w.toneRandHz, w.toneEndHz, 0, w.toneDur, w.tonePeak * k);
      noise(rainSound.dropBuf, "bandpass", w.noiseBaseHz + Math.random() * w.noiseRandHz, w.noiseEndHz, w.noiseQ, 0, w.noiseDur, w.noisePeak * k);
      noise(rainSound.whiteBuf, "highpass", w.sprayBaseHz + Math.random() * w.sprayRandHz, w.sprayEndHz, w.sprayQ, w.sprayDelay, w.sprayDur, w.sprayPeak * k);
    } else if (surface === "roof") {
      const r = st.roof;
      tone("sine", r.toneBaseHz + Math.random() * r.toneRandHz, r.toneEndHz, 0, r.toneDur, r.tonePeak * k);
      noise(rainSound.dropBuf, "bandpass", r.noiseBaseHz + Math.random() * r.noiseRandHz, r.noiseEndHz, r.noiseQ, 0, r.noiseDur, r.noisePeak * k);
      noise(rainSound.whiteBuf, "bandpass", r.gritBaseHz + Math.random() * r.gritRandHz, r.gritEndHz, r.gritQ, 0, r.gritDur, r.gritPeak * k);
    } else {
      const d = st.dry;
      tone("sine", d.toneBaseHz + Math.random() * d.toneRandHz, d.toneEndHz, 0, d.toneDur, d.tonePeak * k);
      noise(rainSound.dropBuf, "lowpass", d.noiseBaseHz + Math.random() * d.noiseRandHz, d.noiseEndHz, d.noiseQ, 0, d.noiseDur, d.noisePeak * k);
    }
  } else if (kind === "stair") {
    const sr = sfxCfg.stair;
    const up = opt !== "down";
    // Iron gate latch click + 3 quick concrete stair steps
    tone("triangle", up ? sr.latchUpF0 : sr.latchDownF0, up ? sr.latchUpF1 : sr.latchDownF1, 0, sr.latchDur, sr.latchPeak);
    noise(rainSound.whiteBuf, "bandpass", 2100, 1200, 2.6, 0, 0.04, 0.055);
    for (let i = 0; i < sr.steps; i++) {
      const d = sr.stepStartDelay + i * sr.stepInterval;
      const f = up ? (sr.upBaseHz + i * sr.stepPitchDelta) : (sr.downBaseHz - i * sr.stepPitchDelta);
      tone("sine", f, f * 0.55, d, 0.05, 0.07);
      noise(rainSound.dropBuf, "lowpass", 420 + i * 40, 200, 0.9, d, 0.048, 0.08);
    }
  } else if (kind === "plank") {
    const pk = sfxCfg.plank;
    // Wooden rooftop plank creak + hollow settle
    tone("sawtooth", pk.creakBaseHz + Math.random() * pk.creakRandHz, pk.creakEndHz, 0, pk.creakDur, pk.creakPeak, pk.creakLp);
    playPatch({ tones: pk.settleTones, noises: pk.settleNoises });
  } else if (kind === "shiftStart") {
    playPatch(sfxCfg.shiftStart);
  } else if (kind === "shiftEnd") {
    playPatch((opt || 0) > 0 ? sfxCfg.shiftEnd.good : sfxCfg.shiftEnd.empty);
  } else if (kind === "offer") {
    playPatch(sfxCfg.offer);
  } else if (kind === "ui") {
    playPatch(opt === "back" ? sfxCfg.ui.back : sfxCfg.ui.click);
  }
}

function stepCityBed(now, alive, wet, low) {
  const ctx = rainSound.ctx;
  if (!ctx || !rainSound.cityGain) return;
  const nightAmt = Math.max(0, Math.min(1, __bus.darkness));
  const dayAmt = 1 - nightAmt;
  const want = alive ? (0.55 * dayAmt + 0.12 * nightAmt) * (1 - wet * 0.42) : 0;
  const nightWant = alive ? 0.28 * nightAmt * (1 - wet * 0.25) : 0;
  const audioNow = ctx.currentTime;
  let dt = audioNow - (rainSound.cityT == null ? audioNow : rainSound.cityT);
  rainSound.cityT = audioNow;
  dt = Math.min(1.2, Math.max(0, dt));
  const k = 1 - Math.exp(-dt / (want > rainSound.cityLevel ? 0.55 : 0.35));
  rainSound.cityLevel += (want - rainSound.cityLevel) * k;
  if (rainSound.cityLevel < 0.0005) rainSound.cityLevel = 0;
  if (want > 0.0005) {
    rainSound.cityParkAt = 0;
    if (!rainSound.cityLinked && rainSound.cityComp) {
      rainSound.cityGain.connect(rainSound.cityComp);
      rainSound.cityLinked = true;
    }
  }
  if (rainSound.citySet == null || Math.abs(rainSound.citySet - rainSound.cityLevel) > 0.002) {
    rainSound.citySet = rainSound.cityLevel;
    rainSound.cityGain.gain.setTargetAtTime(rainSound.cityLevel, audioNow, 0.08);
  }
  if (want <= 0.0005 && rainSound.cityLinked) {
    if (!rainSound.cityParkAt) rainSound.cityParkAt = now;
    if (rainSound.cityLevel < 0.002 || now - rainSound.cityParkAt > 0.25) {
      rainSound.cityGain.gain.cancelScheduledValues(audioNow);
      rainSound.cityGain.gain.setValueAtTime(0, audioNow);
      try { rainSound.cityGain.disconnect(); } catch (err) {}
      rainSound.cityLinked = false;
      rainSound.cityParkAt = 0;
    }
  }
  if (rainSound.nightBus) {
    if (nightWant > 0.0005) {
      rainSound.nightParkAt = 0;
      if (!rainSound.nightLinked && rainSound.mix) {
        rainSound.nightBus.connect(rainSound.mix);
        rainSound.nightLinked = true;
      }
    }
    rainSound.nightLevel = (rainSound.nightLevel || 0) + (nightWant - (rainSound.nightLevel || 0)) * k;
    if (rainSound.nightLevel < 0.0005) rainSound.nightLevel = 0;
    if (rainSound.nightSet == null || Math.abs(rainSound.nightSet - rainSound.nightLevel) > 0.002) {
      rainSound.nightSet = rainSound.nightLevel;
      rainSound.nightBus.gain.setTargetAtTime(rainSound.nightLevel, audioNow, 0.08);
    }
    if (nightWant <= 0.0005 && rainSound.nightLinked) {
      if (!rainSound.nightParkAt) rainSound.nightParkAt = now;
      if (rainSound.nightLevel < 0.002 || now - rainSound.nightParkAt > 0.25) {
        rainSound.nightBus.gain.cancelScheduledValues(audioNow);
        rainSound.nightBus.gain.setValueAtTime(0, audioNow);
        try { rainSound.nightBus.disconnect(); } catch (err) {}
        rainSound.nightLinked = false;
        rainSound.nightParkAt = 0;
      }
    }
  }
  const heatTalk = __bus.walkMode && (__bus.heat.phase === "scuffle" || __bus.heat.phase === "chase") ? 0.032 : 0;
  const murmur = (low ? 0.028 : 0.016) * dayAmt * (1 - wet * 0.5) + heatTalk;
  const rumble = (low ? 0.075 : 0.13) * (0.35 + 0.65 * dayAmt);
  if (rainSound.murmurSet == null || Math.abs(rainSound.murmurSet - murmur) > 0.004) {
    rainSound.murmurSet = murmur;
    rainSound.murmurGain.gain.setTargetAtTime(murmur, audioNow, 0.6);
  }
  if (rainSound.rumbleSet == null || Math.abs(rainSound.rumbleSet - rumble) > 0.004) {
    rainSound.rumbleSet = rumble;
    rainSound.rumbleGain.gain.setTargetAtTime(rumble, audioNow, 0.6);
  }
  if (!alive || ctx.state !== "running" || (rainSound.cityLevel < 0.02 && (rainSound.nightLevel || 0) < 0.02)) return;
  if ((rainSound.voices || 0) >= ambientVoiceCap()) return;
  const initAmb = ambCfg.initial;
  const repAmb = ambCfg.repeat;
  const thrAmb = ambCfg.thresholds;
  if (!rainSound.eventsArmed) {
    rainSound.eventsArmed = true;
    rainSound.nextHorn = now + initAmb.horn[0] + Math.random() * initAmb.horn[1];
    rainSound.nextVoice = now + initAmb.voice[0] + Math.random() * initAmb.voice[1];
    rainSound.nextPass = now + initAmb.pass[0] + Math.random() * initAmb.pass[1];
    rainSound.nextBell = now + initAmb.bell[0] + Math.random() * initAmb.bell[1];
    rainSound.nextRadio = now + initAmb.radio[0] + Math.random() * initAmb.radio[1];
    rainSound.nextClack = now + initAmb.clack[0] + Math.random() * initAmb.clack[1];
    rainSound.nextCricket = now + initAmb.cricket[0] + Math.random() * initAmb.cricket[1];
    rainSound.nextDrip = now + initAmb.drip[0] + Math.random() * initAmb.drip[1];
  }
  if (dayAmt > thrAmb.hornMinDay && now >= rainSound.nextHorn) {
    cityHorn();
    rainSound.nextHorn = now + hornGap(nightAmt);
  }
  if (dayAmt > thrAmb.voiceMinDay && now >= rainSound.nextVoice) {
    cityVoice();
    rainSound.nextVoice = now + voiceGap(nightAmt, wet, low);
  }
  if (dayAmt > thrAmb.passMinDay && now >= rainSound.nextPass) {
    cityPass();
    rainSound.nextPass = now + passGap(nightAmt);
  }
  if (dayAmt > thrAmb.bellMinDay && now >= rainSound.nextBell) {
    dayBell();
    rainSound.nextBell = now + repAmb.bell[0] + Math.random() * repAmb.bell[1];
  }
  if (dayAmt > thrAmb.radioMinDay && now >= rainSound.nextRadio) {
    dayRadio();
    rainSound.nextRadio = now + repAmb.radio[0] + Math.random() * repAmb.radio[1];
  }
  if (nightAmt > thrAmb.clackMinNight && now >= rainSound.nextClack) {
    nightClack();
    rainSound.nextClack = now + repAmb.clack[0] + Math.random() * repAmb.clack[1];
  }
  if (nightAmt > thrAmb.cricketMinNight && now >= rainSound.nextCricket) {
    nightCricket();
    rainSound.nextCricket = now + repAmb.cricket[0] + Math.random() * repAmb.cricket[1];
  }
  if (nightAmt > thrAmb.dripMinNight && wet > thrAmb.dripMinWet && now >= rainSound.nextDrip) {
    nightDrip();
    rainSound.nextDrip = now + repAmb.drip[0] + Math.random() * repAmb.drip[1];
  }
}

function writeRainGain(value, tc) {
  const ctx = rainSound.ctx;
  if (!ctx || !rainSound.master) return;
  const t = ctx.currentTime;
  const g = rainSound.master.gain;
  if (rainSound.masterSet != null && Math.abs(rainSound.masterSet - value) < 0.001 && value > 0) return;
  rainSound.masterSet = value;
  g.setTargetAtTime(value, t, tc == null ? 0.06 : tc);
}

// The shower bus is the wash, the body and the drips. Once the streaks are
// gone it is pulled off the output, so the loop cannot keep playing. The
// street bed is a different bus and stays up.
function parkRain(now) {
  rainSound.level = 0;
  rainSound.envT = now;
  writeRainGain(0, 0.04);
  if (rainSound.linked) {
    if (!rainSound.parkAt) rainSound.parkAt = now;
    if (rainSound.master.gain.value < 0.002 || now - rainSound.parkAt > 0.25) {
      const ctx = rainSound.ctx;
      if (ctx) {
        const t = ctx.currentTime;
        rainSound.master.gain.cancelScheduledValues(t);
        rainSound.master.gain.setValueAtTime(0, t);
      }
      try { rainSound.master.disconnect(); } catch (err) {}
      rainSound.linked = false;
      rainSound.parkAt = 0;
    }
  }
}

function unparkRain() {
  rainSound.parkAt = 0;
  if (!rainSound.linked && rainSound.mix) {
    rainSound.master.connect(rainSound.mix);
    rainSound.linked = true;
  }
}

function bgmPlayStep(ctx, t, step, durStep) {
  const dest = bgmState.lp;
  if (!dest) return;
  const bar = (step >> 3) & 7;
  const sub = step & 7;
  const stepDur = durStep || bgmCfg.stepDur; // ~76 BPM eighth note (scales up under 20s)
  const inst = bgmCfg.instruments;
  const chCfg = inst.chord;
  const bsCfg = inst.bass;
  const ldCfg = inst.lead;
  const drCfg = inst.drums;
  // 1. Warm electric piano chord on downbeat and gentle syncopation on step 5
  if (sub === 0 || sub === 5) {
    const chord = BGM_CHORDS[bar];
    const dur = sub === 0 ? stepDur * chCfg.downbeatDurSteps : stepDur * chCfg.syncDurSteps;
    const vol = sub === 0 ? chCfg.downbeatVol : chCfg.syncVol;
    for (let i = 0; i < chord.length; i++) {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "triangle" : "sine";
      // Subtle lofi tape detune
      o.frequency.setValueAtTime(chord[i] * (1 + (i - 1.5) * chCfg.detuneSpread), t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + chCfg.attack);
      g.gain.exponentialRampToValueAtTime(vol * 0.45, t + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + dur + 0.02);
      o.onended = cityDone([o, g], false);
    }
  }
  // 2. Warm round bass on beats 1 and 3 (steps 0 and 4)
  if (sub === 0 || sub === 4) {
    const root = BGM_BASS[bar];
    const f = sub === 4 ? root * bsCfg.fifthRatio : root;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(f, t);
    const g = ctx.createGain();
    const dur = stepDur * bsCfg.durSteps;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(sub === 0 ? bsCfg.beat1Vol : bsCfg.beat3Vol, t + bsCfg.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
    o.onended = cityDone([o, g], false);
  }
  // 3. Sparse pentatonic bell/epiano lead with soft tape echo
  const mel = BGM_MELODY[step & 63];
  if (mel > 0) {
    for (let e = 0; e < 2; e++) {
      const dt = e === 0 ? 0 : stepDur * ldCfg.echoDelaySteps;
      const peak = e === 0 ? ldCfg.dryPeak : ldCfg.echoPeak;
      const dur = e === 0 ? stepDur * ldCfg.dryDurSteps : stepDur * ldCfg.echoDurSteps;
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(mel * (e === 0 ? 1 : ldCfg.echoDetune), t + dt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(peak, t + dt + ldCfg.attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + dur);
      o.connect(g);
      g.connect(dest);
      o.start(t + dt);
      o.stop(t + dt + dur + 0.02);
      o.onended = cityDone([o, g], false);
    }
  }
  // 4. Soft lofi boom-bap percussion (kick on 0, 3; brush snare on 2, 6; swung hat)
  if (sub === 0 || sub === 3) {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(drCfg.kickStartHz, t);
    o.frequency.exponentialRampToValueAtTime(drCfg.kickEndHz, t + drCfg.kickDecay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(sub === 0 ? drCfg.kickBeat1Vol : drCfg.kickSyncVol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + 0.16);
    o.onended = cityDone([o, g], false);
  }
  if ((sub === 2 || sub === 6) && rainSound.whiteBuf) {
    const src = ctx.createBufferSource();
    src.buffer = rainSound.whiteBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = drCfg.snareBpHz;
    bp.Q.value = drCfg.snareBpQ;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(drCfg.snareVol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t, 0, 0.11);
    src.onended = cityDone([src, bp, g], false);
  }
  if (rainSound.dropBuf) {
    const swing = (sub & 1) ? stepDur * drCfg.hatSwingSteps : 0;
    const src = ctx.createBufferSource();
    src.buffer = rainSound.dropBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = drCfg.hatHpHz;
    const g = ctx.createGain();
    const peak = (sub & 1) ? drCfg.hatOffVol : drCfg.hatDownVol;
    g.gain.setValueAtTime(0.0001, t + swing);
    g.gain.exponentialRampToValueAtTime(peak, t + swing + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + swing + 0.038);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(t + swing, 0, 0.045);
    src.onended = cityDone([src, hp, g], false);
  }
}

function stepBgm(now) {
  const ctx = rainSound.ctx;
  if (!ctx || !bgmState.bus || !bgmState.lp) return;
  const bFlt = dspCfg.bgmFilter;
  const active = !!(bgmState.on && !document.hidden);
  const sheet = typeof __bus.run !== "undefined" && __bus.run.sheet;
  const want = active ? (sheet ? bFlt.sheetGain : bFlt.activeGain) : 0;
  const t = ctx.currentTime;
  if (Math.abs(bgmState.gainSet - want) > 0.004) {
    bgmState.gainSet = want;
    bgmState.bus.gain.setTargetAtTime(want, t, 0.18);
  }
  // Under 20s left on the shift timer: gently speed up tempo and brighten the filter.
  const lowTime = !!(__bus.walkMode && typeof __bus.run !== "undefined" && __bus.run.day && !sheet && __bus.run.shift > 0 && __bus.run.shift < bFlt.urgentSecs);
  const urge = lowTime ? Math.max(0, Math.min(1, (bFlt.urgentSecs - __bus.run.shift) / bFlt.urgentSecs)) : 0;
  // Slightly warmer tape filter in rain or at night; brighten smoothly during final 20s
  const warmCut = bFlt.baseLpHz - Math.max(__bus.wxNow.rain, __bus.darkness * 0.7) * bFlt.rainDarkCutHz + (lowTime ? (bFlt.urgentBoostBaseHz + bFlt.urgentBoostScaleHz * urge) : 0);
  if (bgmState.lpSet == null || Math.abs(bgmState.lpSet - warmCut) > 45) {
    bgmState.lpSet = warmCut;
    bgmState.lp.frequency.setTargetAtTime(warmCut, t, lowTime ? 0.22 : 0.5);
  }
  const qWant = lowTime ? (0.65 + 0.45 * urge) : bFlt.initQ;
  if (bgmState.qSet == null || Math.abs(bgmState.qSet - qWant) > 0.04) {
    bgmState.qSet = qWant;
    bgmState.lp.Q.setTargetAtTime(qWant, t, 0.25);
  }
  if (!active || ctx.state !== "running") {
    bgmState.nextStep = 0;
    return;
  }
  const stepDur = lowTime ? (bgmCfg.stepDur - (bgmCfg.urgentMinAccel + bgmCfg.urgentMaxAccel * urge)) : bgmCfg.stepDur;
  if (!bgmState.nextStep || bgmState.nextStep < t - 0.5) bgmState.nextStep = t + 0.06;
  let guard = 0;
  while (bgmState.nextStep < t + 0.14 && guard < 3) {
    bgmPlayStep(ctx, bgmState.nextStep, bgmState.step, stepDur);
    bgmState.step = (bgmState.step + 1) & 63;
    bgmState.nextStep += stepDur;
    guard++;
  }
}

function stepRainSound(now) {
  if (!rainSound.ctx || !rainSound.master) return;
  stepBgm(now);
  const alive = !audioPausedNow();
  if (alive) {
    if (rainSound.startGraph && !rainSound.graphStarted) rainSound.startGraph();
    if (!rainSound.mixLinked && rainSound.mix) {
      rainSound.mix.connect(rainSound.ctx.destination);
      rainSound.mixLinked = true;
    }
  }
  if (rainSound.thunderGain) {
    const tWant = alive ? 1 : 0;
    if (rainSound.thunderSet !== tWant) {
      rainSound.thunderSet = tWant;
      rainSound.thunderGain.gain.setTargetAtTime(tWant, rainSound.ctx.currentTime, 0.05);
    }
  }
  if (rainSound.sfxGain) {
    const sWant = alive ? dspCfg.sfxMasterGain : 0;
    if (rainSound.sfxSet !== sWant) {
      rainSound.sfxSet = sWant;
      rainSound.sfxGain.gain.setTargetAtTime(sWant, rainSound.ctx.currentTime, 0.04);
    }
  }
  const wet = alive ? Math.max(0, Math.min(1, __bus.wxNow.rain)) : 0;
  const onRoof = !!(__bus.walkMode && __bus.roofStay);
  const underAwning = !!(__bus.walkMode && !onRoof && typeof __bus.runUnderAwning === "function" && __bus.runUnderAwning());
  // Rooftops hear open-sky rain wash; narrow alleys emphasize low-end enclosure & zinc drips; awnings muffle high wash.
  const low = !onRoof && camera.position.y < 10;
  const shelterMode = onRoof ? 2 : (underAwning ? 1 : 0);
  const sh = dspCfg.rain.shelter;
  if (rainSound.low !== low || rainSound.shelter !== shelterMode) {
    rainSound.low = low;
    rainSound.shelter = shelterMode;
    const t = rainSound.ctx.currentTime;
    const wash = onRoof ? sh.roof.wash : (underAwning ? sh.awning.wash : (low ? sh.alley.wash : sh.air.wash));
    const body = onRoof ? sh.roof.body : (underAwning ? sh.awning.body : (low ? sh.alley.body : sh.air.body));
    rainSound.washGain.gain.setTargetAtTime(wash, t, 0.35);
    rainSound.bodyGain.gain.setTargetAtTime(body, t, 0.35);
  }
  // Cutoff raised to 0.06 so lingering transition haze never triggers rain hiss.
  if (wet <= dspCfg.rain.wetCutoff) {
    parkRain(now);
    rainSound.nextDrop = now + 0.4;
    stepCityBed(now, alive, 0, low);
    if (!alive && rainSound.mixLinked && !rainSound.linked && !rainSound.cityLinked && !rainSound.nightLinked && !(rainSound.voices > 0)) {
      try { rainSound.mix.disconnect(); } catch (err) {}
      rainSound.mixLinked = false;
    }
    return;
  }
  unparkRain();
  // Half the first mix. Horns, voices and traffic keep the other gain.
  const want = wet * (onRoof ? sh.roof.mix : (underAwning ? sh.awning.mix : (low ? sh.alley.mix : sh.air.mix)));
  let dt = now - (rainSound.envT == null ? now : rainSound.envT);
  rainSound.envT = now;
  dt = Math.min(0.05, Math.max(0, dt));
  const k = 1 - Math.exp(-dt / (want > rainSound.level ? 0.4 : 0.18));
  rainSound.level += (want - rainSound.level) * k;
  if (rainSound.level < 0.0005) rainSound.level = 0;
  writeRainGain(rainSound.level);
  if (rainSound.ctx.state !== "running") rainSound.nextDrop = now + 0.15;
  else {
    const thin = (handset || tier === 0);
    const gap = ((low ? 0.09 : 0.15) * (thin ? 1.5 : 1)) / Math.max(0.25, wet);
    const maxBurst = thin ? 2 : 3;
    let burst = 0;
    while (now + 0.001 >= rainSound.nextDrop && burst < maxBurst) {
      dropRain();
      rainSound.nextDrop += gap * (0.55 + Math.random() * 0.7);
      burst++;
    }
    if (now >= rainSound.nextDrop) rainSound.nextDrop = now + gap * 0.5;
  }
  stepCityBed(now, alive, wet, low);
}

function flashAmount(age) {
  if (age < 0 || age > 0.4) return 0;
  const main = Math.exp(-age * 14);
  const flick = age > 0.05 ? Math.exp(-(age - 0.07) * 22) * 0.7 : 0;
  return Math.min(1, Math.max(main, flick));
}

function playThunder(far) {
  if (audioPausedNow()) return;
  const ctx = rainSound.ctx;
  if (!ctx || ctx.state !== "running" || !rainSound.mix || !rainSound.brownBuf) return;
  if (!rainSound.mixLinked) {
    rainSound.mix.connect(ctx.destination);
    rainSound.mixLinked = true;
  }
  if (!rainSound.thunderGain) {
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(rainSound.mix);
    rainSound.thunderGain = bus;
    rainSound.thunderSet = 1;
  }
  const t = ctx.currentTime;
  const delay = far ? 0.85 + Math.random() * 2.3 : 0.16 + Math.random() * 0.32;
  const dur = far ? 2.4 + Math.random() * 1.1 : 1.05 + Math.random() * 0.4;
  const start = t + delay;
  const src = ctx.createBufferSource();
  src.buffer = rainSound.brownBuf;
  src.loop = true;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = far ? 32 : 48;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(far ? 220 : 1200, start);
  lp.frequency.exponentialRampToValueAtTime(far ? 55 : 160, start + dur * 0.8);
  const g = ctx.createGain();
  const peak = far ? 0.34 : 0.5;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + (far ? 0.08 : 0.012));
  g.gain.exponentialRampToValueAtTime(peak * (far ? 0.4 : 0.22), start + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(hp);
  hp.connect(lp);
  lp.connect(g);
  g.connect(rainSound.thunderGain);
  src.start(start, Math.random() * 2.0, dur + 0.05);
  src.onended = function () {
    try { src.disconnect(); hp.disconnect(); lp.disconnect(); g.disconnect(); } catch (err) {}
  };
  if (far || !rainSound.whiteBuf) return;
  const cs = ctx.createBufferSource();
  cs.buffer = rainSound.whiteBuf;
  cs.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 700 + Math.random() * 900;
  bp.Q.value = 0.6;
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.0001, start);
  cg.gain.exponentialRampToValueAtTime(0.32, start + 0.006);
  cg.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
  cs.connect(bp);
  bp.connect(cg);
  cg.connect(rainSound.thunderGain);
  cs.start(start, Math.random() * 3.0, 0.16);
  cs.onended = function () {
    try { cs.disconnect(); bp.disconnect(); cg.disconnect(); } catch (err) {}
  };
}

function applyStormFlash(k) {
  const su = __bus.sky.material.uniforms;
  const baseExp = __bus.paintSky.baseExp != null ? __bus.paintSky.baseExp : renderer.toneMappingExposure;
  const baseRainCol = __bus.paintSky.baseRainCol || __bus.rainUniforms.uColor.value;
  const baseRainOp = __bus.paintSky.baseRainOp != null ? __bus.paintSky.baseRainOp : __bus.rainUniforms.uOpacity.value;
  __bus.storm.lit = true;
  renderer.toneMappingExposure = baseExp * (1 + k * 0.42);
  scene.background.copy(__bus.skyCol).lerp(stepLightning.white, k * 0.55);
  scene.fog.color.copy(__bus.fogCol).lerp(stepLightning.white, k * 0.34);
  su.uFog.value.copy(__bus.fogCol).lerp(stepLightning.white, k * 0.4);
  __bus.rainUniforms.uColor.value.copy(baseRainCol).lerp(stepLightning.white, Math.min(1, k * 0.9));
  __bus.rainUniforms.uOpacity.value = Math.min(1, baseRainOp + k * 0.22);
}

function stepLightning(now) {
  const wet = __bus.wxNow.rain;
  const su = __bus.sky.material.uniforms;
  const paused = (typeof __bus.runPaused === "function" && __bus.runPaused()) || (typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet);
  if (wet > 0.45 && __bus.storm.on) {
    if (!__bus.storm.armed) {
      __bus.storm.armed = true;
      __bus.storm.next = now + 4 + Math.random() * 8;
    }
    if (!paused && now >= __bus.storm.next) {
      __bus.storm.t0 = now;
      __bus.storm.far = Math.random() < 0.5;
      __bus.storm.az = Math.random() * Math.PI * 2 - Math.PI;
      __bus.storm.seed = 1 + Math.floor(Math.random() * 80);
      __bus.storm.next = now + 8 + Math.random() * 14;
      playThunder(__bus.storm.far);
    }
  } else if (wet <= 0.2) __bus.storm.armed = false;
  const reach = __bus.storm.far ? 0.62 : 1;
  const k = wet > 0.02 ? flashAmount(now - __bus.storm.t0) * reach : 0;
  __bus.storm.k = k;
  su.uFlash.value = k;
  su.uBoltAz.value = __bus.storm.az;
  su.uBoltSeed.value = __bus.storm.seed;
  __bus.flashLamp.intensity = k * (0.35 + __bus.darkness * 1.5);
  if (k > 0.004) {
    applyStormFlash(k);
  } else if (__bus.storm.lit) {
    if (__bus.paintSky.baseExp != null) renderer.toneMappingExposure = __bus.paintSky.baseExp;
    scene.background.copy(__bus.skyCol);
    scene.fog.color.copy(__bus.fogCol);
    su.uFog.value.copy(__bus.fogCol);
    if (__bus.paintSky.baseRainCol) __bus.rainUniforms.uColor.value.copy(__bus.paintSky.baseRainCol);
    if (__bus.paintSky.baseRainOp != null) __bus.rainUniforms.uOpacity.value = __bus.paintSky.baseRainOp;
    __bus.storm.lit = false;
  }
}

function armRainSound(e) {
  if (!audioAnyOn()) return;
  if (e && e.isTrusted === false) return;
  if (navigator.userActivation && !navigator.userActivation.isActive && !navigator.userActivation.hasBeenActive) return;
  ensureRainSound();
  if (rainSound.ctx && rainSound.ctx.state === "running") disarmRainSound();
}

function syncAudioPower() {
  if (audioAnyOn()) {
    ensureRainSound();
    if (rainSound.ctx && rainSound.ctx.state === "running") disarmRainSound();
  } else if (rainSound.ctx && rainSound.ctx.state === "running") {
    rainSound.ctx.suspend().catch(function () {});
  }
}

    this.context.expose({
      readAudioPref: { get: () => readAudioPref, enumerable: true, configurable: true },
      saveAudioPref: { get: () => saveAudioPref, enumerable: true, configurable: true },
      audioAnyOn: { get: () => audioAnyOn, enumerable: true, configurable: true },
      audioPausedNow: { get: () => audioPausedNow, enumerable: true, configurable: true },
      disarmRainSound: { get: () => disarmRainSound, enumerable: true, configurable: true },
      resumeRainSound: { get: () => resumeRainSound, enumerable: true, configurable: true },
      ensureRainSound: { get: () => ensureRainSound, enumerable: true, configurable: true },
      ambientVoiceCap: { get: () => ambientVoiceCap, enumerable: true, configurable: true },
      dropRain: { get: () => dropRain, enumerable: true, configurable: true },
      cityHorn: { get: () => cityHorn, enumerable: true, configurable: true },
      cityVoice: { get: () => cityVoice, enumerable: true, configurable: true },
      cityPass: { get: () => cityPass, enumerable: true, configurable: true },
      dayBell: { get: () => dayBell, enumerable: true, configurable: true },
      dayRadio: { get: () => dayRadio, enumerable: true, configurable: true },
      nightClack: { get: () => nightClack, enumerable: true, configurable: true },
      nightCricket: { get: () => nightCricket, enumerable: true, configurable: true },
      nightDrip: { get: () => nightDrip, enumerable: true, configurable: true },
      fightPunch: { get: () => fightPunch, enumerable: true, configurable: true },
      fightGrunt: { get: () => fightGrunt, enumerable: true, configurable: true },
      fightWhoosh: { get: () => fightWhoosh, enumerable: true, configurable: true },
      fightClatter: { get: () => fightClatter, enumerable: true, configurable: true },
      chaseShout: { get: () => chaseShout, enumerable: true, configurable: true },
      chaseFootstep: { get: () => chaseFootstep, enumerable: true, configurable: true },
      playRunSfx: { get: () => playRunSfx, enumerable: true, configurable: true },
      stepCityBed: { get: () => stepCityBed, enumerable: true, configurable: true },
      writeRainGain: { get: () => writeRainGain, enumerable: true, configurable: true },
      parkRain: { get: () => parkRain, enumerable: true, configurable: true },
      unparkRain: { get: () => unparkRain, enumerable: true, configurable: true },
      bgmPlayStep: { get: () => bgmPlayStep, enumerable: true, configurable: true },
      stepBgm: { get: () => stepBgm, enumerable: true, configurable: true },
      stepRainSound: { get: () => stepRainSound, enumerable: true, configurable: true },
      playThunder: { get: () => playThunder, enumerable: true, configurable: true },
      applyStormFlash: { get: () => applyStormFlash, enumerable: true, configurable: true },
      stepLightning: { get: () => stepLightning, enumerable: true, configurable: true },
      armRainSound: { get: () => armRainSound, enumerable: true, configurable: true },
      syncAudioPower: { get: () => syncAudioPower, enumerable: true, configurable: true },
      AUDIO_STORE_SFX: { get: () => AUDIO_STORE_SFX, set: (v) => { AUDIO_STORE_SFX = v; }, enumerable: true, configurable: true },
      AUDIO_STORE_BGM: { get: () => AUDIO_STORE_BGM, set: (v) => { AUDIO_STORE_BGM = v; }, enumerable: true, configurable: true },
      rainSound: { get: () => rainSound, set: (v) => { rainSound = v; }, enumerable: true, configurable: true },
      bgmState: { get: () => bgmState, set: (v) => { bgmState = v; }, enumerable: true, configurable: true },
      BGM_CHORDS: { get: () => BGM_CHORDS, set: (v) => { BGM_CHORDS = v; }, enumerable: true, configurable: true },
      BGM_BASS: { get: () => BGM_BASS, set: (v) => { BGM_BASS = v; }, enumerable: true, configurable: true },
      BGM_MELODY: { get: () => BGM_MELODY, set: (v) => { BGM_MELODY = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      readAudioPref,
      saveAudioPref,
      audioAnyOn,
      audioPausedNow,
      disarmRainSound,
      resumeRainSound,
      ensureRainSound,
      ambientVoiceCap,
      dropRain,
      cityHorn,
      cityVoice,
      cityPass,
      dayBell,
      dayRadio,
      nightClack,
      nightCricket,
      nightDrip,
      fightPunch,
      fightGrunt,
      fightWhoosh,
      fightClatter,
      chaseShout,
      chaseFootstep,
      playRunSfx,
      stepCityBed,
      writeRainGain,
      parkRain,
      unparkRain,
      bgmPlayStep,
      stepBgm,
      stepRainSound,
      playThunder,
      applyStormFlash,
      stepLightning,
      armRainSound,
      syncAudioPower
    };
    Object.defineProperties(this, {
      AUDIO_STORE_SFX: { get: () => AUDIO_STORE_SFX, set: (v) => { AUDIO_STORE_SFX = v; }, enumerable: true, configurable: true },
      AUDIO_STORE_BGM: { get: () => AUDIO_STORE_BGM, set: (v) => { AUDIO_STORE_BGM = v; }, enumerable: true, configurable: true },
      rainSound: { get: () => rainSound, set: (v) => { rainSound = v; }, enumerable: true, configurable: true },
      bgmState: { get: () => bgmState, set: (v) => { bgmState = v; }, enumerable: true, configurable: true },
      BGM_CHORDS: { get: () => BGM_CHORDS, set: (v) => { BGM_CHORDS = v; }, enumerable: true, configurable: true },
      BGM_BASS: { get: () => BGM_BASS, set: (v) => { BGM_BASS = v; }, enumerable: true, configurable: true },
      BGM_MELODY: { get: () => BGM_MELODY, set: (v) => { BGM_MELODY = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
// Rain is a loop of noise, not a recording. The wash is the open shower.
// Under the cages the wash drops back and the drips on zinc come forward.
// The downtown bed is the same kind of noise: traffic low in the street,
// a murmur of voices, a horn, a voice, an engine going by. It has its own
// gain, so a dry sky does not mute it. Night brings that gain down, and a
// shower ducks it under the rain. One switch runs both.
// A browser will not start it until the first gesture, so a drag or a key does.
AUDIO_STORE_SFX = audioCfg.storageKeys.sfx;
AUDIO_STORE_BGM = audioCfg.storageKeys.bgm;
rainSound = { on: readAudioPref(AUDIO_STORE_SFX, true), ctx: null, level: 0, cityLevel: 0, nextDrop: 0, low: null, shelter: null, sfxSet: -1 };
bgmState = { on: readAudioPref(AUDIO_STORE_BGM, true), bus: null, lp: null, gainSet: -1, nextStep: 0, step: 0 };
// 1980s Hong Kong lofi / Cantopop-inspired 8-bar procedural BGM (F major / D minor pentatonic, ~76 BPM).
BGM_CHORDS = bgmCfg.chords;
BGM_BASS = bgmCfg.bass;
BGM_MELODY = bgmCfg.melody;
stepLightning.white = new THREE.Color(audioCfg.lightningFlashColor);
rainSound.armed = true;
const AudioAbortCtrl = typeof globalThis !== "undefined" ? globalThis.AbortController : undefined;
const audioAbort = typeof AudioAbortCtrl === "function" ? new AudioAbortCtrl() : null;
const audioSig = audioAbort ? { signal: audioAbort.signal } : undefined;
const audioCapSig = audioAbort ? { capture: true, signal: audioAbort.signal } : true;
addEventListener("pointerup", armRainSound, audioCapSig);
addEventListener("click", armRainSound, audioCapSig);
addEventListener("keydown", armRainSound, audioCapSig);
document.addEventListener("visibilitychange", function () {
  const ctx = rainSound.ctx;
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else if (audioAnyOn()) resumeRainSound();
}, audioSig);
this._disposeAudio = () => {
  if (audioAbort) audioAbort.abort();
  if (rainSound && rainSound.ctx && typeof rainSound.ctx.close === "function") {
    try { rainSound.ctx.close(); } catch (e) {}
    rainSound.ctx = null;
  }
};
rainSndBox = document.getElementById("rain-snd");
if (rainSndBox) {
  rainSndBox.checked = rainSound.on;
  rainSndBox.addEventListener("change", function (e) {
    rainSound.on = e.target.checked;
    saveAudioPref(AUDIO_STORE_SFX, rainSound.on);
    syncAudioPower();
  });
}
bgmSndBox = document.getElementById("bgm-snd");
if (bgmSndBox) {
  bgmSndBox.checked = bgmState.on;
  bgmSndBox.addEventListener("change", function (e) {
    bgmState.on = e.target.checked;
    saveAudioPref(AUDIO_STORE_BGM, bgmState.on);
    syncAudioPower();
  });
}
      }
    ];

    return this;
  }

  dispose() {
    if (typeof this._disposeAudio === "function") {
      this._disposeAudio();
      this._disposeAudio = null;
    }
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  readAudioPref(...args) {
    if (!this._initialized) this.init();
    return this._api.readAudioPref(...args);
  }

  saveAudioPref(...args) {
    if (!this._initialized) this.init();
    return this._api.saveAudioPref(...args);
  }

  audioAnyOn(...args) {
    if (!this._initialized) this.init();
    return this._api.audioAnyOn(...args);
  }

  audioPausedNow(...args) {
    if (!this._initialized) this.init();
    return this._api.audioPausedNow(...args);
  }

  disarmRainSound(...args) {
    if (!this._initialized) this.init();
    return this._api.disarmRainSound(...args);
  }

  resumeRainSound(...args) {
    if (!this._initialized) this.init();
    return this._api.resumeRainSound(...args);
  }

  ensureRainSound(...args) {
    if (!this._initialized) this.init();
    return this._api.ensureRainSound(...args);
  }

  ambientVoiceCap(...args) {
    if (!this._initialized) this.init();
    return this._api.ambientVoiceCap(...args);
  }

  dropRain(...args) {
    if (!this._initialized) this.init();
    return this._api.dropRain(...args);
  }

  cityHorn(...args) {
    if (!this._initialized) this.init();
    return this._api.cityHorn(...args);
  }

  cityVoice(...args) {
    if (!this._initialized) this.init();
    return this._api.cityVoice(...args);
  }

  cityPass(...args) {
    if (!this._initialized) this.init();
    return this._api.cityPass(...args);
  }

  dayBell(...args) {
    if (!this._initialized) this.init();
    return this._api.dayBell(...args);
  }

  dayRadio(...args) {
    if (!this._initialized) this.init();
    return this._api.dayRadio(...args);
  }

  nightClack(...args) {
    if (!this._initialized) this.init();
    return this._api.nightClack(...args);
  }

  nightCricket(...args) {
    if (!this._initialized) this.init();
    return this._api.nightCricket(...args);
  }

  nightDrip(...args) {
    if (!this._initialized) this.init();
    return this._api.nightDrip(...args);
  }

  fightPunch(...args) {
    if (!this._initialized) this.init();
    return this._api.fightPunch(...args);
  }

  fightGrunt(...args) {
    if (!this._initialized) this.init();
    return this._api.fightGrunt(...args);
  }

  fightWhoosh(...args) {
    if (!this._initialized) this.init();
    return this._api.fightWhoosh(...args);
  }

  fightClatter(...args) {
    if (!this._initialized) this.init();
    return this._api.fightClatter(...args);
  }

  chaseShout(...args) {
    if (!this._initialized) this.init();
    return this._api.chaseShout(...args);
  }

  chaseFootstep(...args) {
    if (!this._initialized) this.init();
    return this._api.chaseFootstep(...args);
  }

  playRunSfx(...args) {
    if (!this._initialized) this.init();
    return this._api.playRunSfx(...args);
  }

  stepCityBed(...args) {
    if (!this._initialized) this.init();
    return this._api.stepCityBed(...args);
  }

  writeRainGain(...args) {
    if (!this._initialized) this.init();
    return this._api.writeRainGain(...args);
  }

  parkRain(...args) {
    if (!this._initialized) this.init();
    return this._api.parkRain(...args);
  }

  unparkRain(...args) {
    if (!this._initialized) this.init();
    return this._api.unparkRain(...args);
  }

  bgmPlayStep(...args) {
    if (!this._initialized) this.init();
    return this._api.bgmPlayStep(...args);
  }

  stepBgm(...args) {
    if (!this._initialized) this.init();
    return this._api.stepBgm(...args);
  }

  stepRainSound(...args) {
    if (!this._initialized) this.init();
    return this._api.stepRainSound(...args);
  }

  playThunder(...args) {
    if (!this._initialized) this.init();
    return this._api.playThunder(...args);
  }

  applyStormFlash(...args) {
    if (!this._initialized) this.init();
    return this._api.applyStormFlash(...args);
  }

  stepLightning(...args) {
    if (!this._initialized) this.init();
    return this._api.stepLightning(...args);
  }

  armRainSound(...args) {
    if (!this._initialized) this.init();
    return this._api.armRainSound(...args);
  }

  syncAudioPower(...args) {
    if (!this._initialized) this.init();
    return this._api.syncAudioPower(...args);
  }
}
