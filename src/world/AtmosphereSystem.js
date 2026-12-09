// Sky dome shader, diurnal sun/moon clock, weather state machine, fog reach, rain/splash/drip particles, chimney smoke, and Kai Tak airliner.

import { SITE_W, SITE_D, SHEAR, SHEAR_K } from "../config/CityConstants.js";
export class AtmosphereSystem {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerWorld("atmosphere", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const glInfo = { name: this.context.device.gpuName, tier: this.context.device.initialTier };
    const pace = this.context.pace;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    const controls = this.context.renderEngine.controls;
    const flushGlass = (mutations) => this.context.crtGlass.flush(mutations);
    let vfx, puff, smokes, rainN, rainSeed, rainUniforms, LAMP_LIT, rainBase;
    let rainGeo, rain, splashN, splashSeed, splashGeo, splash, drips, dripOpacity;
    let dripTime, dripColor, dripBaseGeo, dripInstGeo, dripMesh, TOD_HOLD, OPEN_CLOCK, weather;
    let WX_NAMES, WX_FADE, WX_FADE_USER, wxNow, wxFrom, wxGoal, wxLeft, wxBlend;
    let wxT0, wxT1, darkness, night, WX, WX_COL, skyCol, fogCol;
    let sky, mixA, mixB, wxTmp, wxAcc, PHASES, phaseTmp, TOD_BANDS;
    let WHEN_LABELS, sunAim, sunLit, sunHorizonFade, shadowRight, shadowUp, shadowWorldUp, shadowSnapped;
    let walkShadow, todLock, wxLock, storm, airliner, jetAudio, airlinerState;


function u01(i, salt) {
  let x = Math.imul(i + salt * 17 + 1, 374761393);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

// Rain screen, after the night street at rainy-711: short camera-facing
// ribbons, not GL lines. A line a few metres long reads as a pencil stroke.
// These are a few tens of centimetres, brighter on the centre and at the
// head, and they stay a hairline as they recede. The falling volume follows
// the camera because the city is larger than one alley. The rings on the
// ground do not: each one is a fixed place in the street, and the field
// only recycles a ring once it has left the box.
// The draw only instances the first 1600, 2800 or 4000 of these, by GPU
// tier. The rest of the old buffer was uploaded and never shown. The seeds
// for every index that is drawn stay the same, so the streaks do too.
function dropCap(t, soft, mid, full) {
  return t <= 0 ? soft : t === 1 ? mid : full;
}

function deviceClock() {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  return ((hour + 1e-4) % 24) / 24;
}

function wxAdvance(now) {
  let u = 1;
  if (wxT1 > wxT0) u = Math.min(1, Math.max(0, (now - wxT0) / (wxT1 - wxT0)));
  const s = u * u * (3 - 2 * u);
  for (let i = 0; i < WX_NAMES.length; i++) {
    const n = WX_NAMES[i];
    wxNow[n] = wxFrom[n] + (wxGoal[n] - wxFrom[n]) * s;
  }
  wxBlend = s;
  return s;
}

function wxLead() {
  let best = weather, w = -1;
  for (let i = 0; i < WX_NAMES.length; i++) {
    const n = WX_NAMES[i];
    if (wxNow[n] > w) { w = wxNow[n]; best = n; }
  }
  return best;
}

// Lamps follow how far the sun is down. Twilight covers the late afternoon
// and the early evening, so day does not snap into night.
function darknessOf(clock) {
  const elev = Math.cos((clock - 0.5) * Math.PI * 2);
  return 1 - THREE.MathUtils.smoothstep(elev, -0.45, 0.58);
}

// The dome drops from half past seven and stays down until half past four.
// Lamps still follow darknessOf. This only deepens the sky.
function nightBowlOf(clock) {
  const hour = ((clock % 1) + 1) % 1 * 24;
  if (hour >= 12) return THREE.MathUtils.smoothstep(hour, 19.5, 20);
  return 1 - THREE.MathUtils.smoothstep(hour, 4, 4.5);
}

function skyPhase(clock, out) {
  const elev = Math.cos((clock - 0.5) * Math.PI * 2);
  let day = THREE.MathUtils.smoothstep(elev, -0.02, 0.55);
  let night = THREE.MathUtils.smoothstep(-elev, -0.05, 0.5);
  let set = Math.max(0, 1 - day - night);
  const sum = day + set + night || 1;
  if (!out) out = skyPhase.box || (skyPhase.box = { day: 1, sunset: 0, night: 0 });
  out.day = day / sum;
  out.sunset = set / sum;
  out.night = night / sum;
  return out;
}

function lightAmount() {
  let lit = darkness;
  // Overcast brings a few tubes and windows on. It does not turn the afternoon into night.
  const rain = wxNow.rain, market = wxNow.market;
  if (rain > 0) lit = Math.max(lit, rain * (0.2 + darkness * 0.25));
  if (market > 0) lit = Math.max(lit, market * 0.88);
  return lit;
}

function visualSunDir(clock, target) {
  const az = (clock - 0.25) * Math.PI * 2;
  const elev = Math.cos((clock - 0.5) * Math.PI * 2);
  const y = Math.max(elev, -0.2) * 0.78 + 0.03;
  target.set(Math.cos(az), y, Math.sin(az)).normalize();
}

function mixHex(a, b, k, out) {
  mixA.set(a);
  mixB.set(b);
  return out.copy(mixA).lerp(mixB, k);
}

function wxMixNum(phase, key) {
  let v = 0;
  for (let i = 0; i < WX_NAMES.length; i++) v += WX[WX_NAMES[i]][phase][key] * wxNow[WX_NAMES[i]];
  return v;
}

function wxMixCol(phase, key, out) {
  out.setRGB(0, 0, 0);
  for (let i = 0; i < WX_NAMES.length; i++) {
    const w = wxNow[WX_NAMES[i]];
    if (w <= 0) continue;
    wxTmp.copy(WX[WX_NAMES[i]][phase].cols[key]).multiplyScalar(w);
    out.add(wxTmp);
  }
  return out;
}

function phaseMixNum(weights, key) {
  let v = 0;
  for (let i = 0; i < PHASES.length; i++) {
    const p = PHASES[i];
    v += wxMixNum(p, key) * weights[p];
  }
  return v;
}

function phaseMixCol(weights, key, out) {
  out.setRGB(0, 0, 0);
  for (let i = 0; i < PHASES.length; i++) {
    const p = PHASES[i];
    const w = weights[p];
    if (w <= 0) continue;
    wxMixCol(p, key, phaseTmp);
    phaseTmp.multiplyScalar(w);
    out.add(phaseTmp);
  }
  return out;
}

function paintSky() {
  const dark = darkness;
  const wet = wxNow.rain;
  if (!paintSky.phase) paintSky.phase = { day: 1, sunset: 0, night: 0 };
  const ph = skyPhase(stepSky.clock, paintSky.phase);
  const q = paintSky.q || (paintSky.q = new Int16Array(9));
  const n0 = (dark * 1000 + 0.5) | 0;
  const n1 = (wet * 1000 + 0.5) | 0;
  const n2 = (wxNow.haze * 1000 + 0.5) | 0;
  const n3 = (wxNow.market * 1000 + 0.5) | 0;
  const n4 = (wxNow.clear * 1000 + 0.5) | 0;
  const n5 = (ph.day * 1000 + 0.5) | 0;
  const n6 = (ph.sunset * 1000 + 0.5) | 0;
  const n7 = (ph.night * 1000 + 0.5) | 0;
  const n8 = (sunHorizonFade * 1000 + 0.5) | 0;
  if (paintSky.ready && q[0] === n0 && q[1] === n1 && q[2] === n2 && q[3] === n3 && q[4] === n4 && q[5] === n5 && q[6] === n6 && q[7] === n7 && q[8] === n8) return;
  q[0] = n0; q[1] = n1; q[2] = n2; q[3] = n3; q[4] = n4; q[5] = n5; q[6] = n6; q[7] = n7; q[8] = n8;
  paintSky.ready = 1;
  paintSky.stamp = 1;
  phaseMixCol(ph, "sky", skyCol);
  scene.background.copy(skyCol);
  // Night fog stays with the sky. A market night borrows a little stall light.
  // Signs and windows light themselves; they do not wash the whole street.
  phaseMixCol(ph, "fillColor", wxAcc);
  fogCol.copy(skyCol).lerp(wxAcc, (ph.night + ph.sunset * 0.35) * (0.015 + wxNow.market * 0.2));
  scene.fog.color.copy(fogCol);
  const su = sky.material.uniforms;
  su.uHaze.value = wxNow.haze;
  su.uRain.value = wet;
  su.uMarket.value = wxNow.market;
  su.uFog.value.copy(fogCol);
  __bus.sun.intensity = phaseMixNum(ph, "sun") * sunHorizonFade;
  phaseMixCol(ph, "sunColor", __bus.sun.color);
  paintSky.baseExp = phaseMixNum(ph, "exp");
  renderer.toneMappingExposure = paintSky.baseExp;
  if (__bus.hemi) {
    __bus.hemi.intensity = phaseMixNum(ph, "hemi");
    phaseMixCol(ph, "hemiSky", __bus.hemi.color);
    phaseMixCol(ph, "hemiGround", __bus.hemi.groundColor);
  }
  __bus.fill.intensity = phaseMixNum(ph, "fill");
  phaseMixCol(ph, "fillColor", __bus.fill.color);
  __bus.uWet.value = wet;
  __bus.uWetNight.value = wet * (ph.night + ph.sunset * 0.25);
  __bus.uRoadNight.value = ph.night;
  // Day sheen is the silver overcast. Night sheen is a cool lamp silver.
  // A market night is the one that borrows the warm stall fill.
  if (!paintSky.sheen) paintSky.sheen = new THREE.Color(0xb7c3cc);
  __bus.uWetCol.value.copy(fogCol).lerp(__bus.fill.color, wet * (0.05 + dark * (0.1 + wxNow.market * 0.5)));
  __bus.uWetCol.value.lerp(paintSky.sheen, wet * ((1 - dark) * 0.58 + dark * (1 - wxNow.market) * 0.4));
  if (!paintSky.cDay) {
    paintSky.cDay = new THREE.Color();
    paintSky.cSet = new THREE.Color();
    paintSky.cNit = new THREE.Color();
    paintSky.cWet = new THREE.Color();
  }
  paintSky.cWet.setHex(0x424a52);
  paintSky.cDay.setHex(0x9a9084).lerp(paintSky.cWet, wet);
  paintSky.cWet.setHex(0x3a3030);
  paintSky.cSet.setHex(0x8a5040).lerp(paintSky.cWet, wet * 0.45);
  paintSky.cWet.setHex(0x1a2228);
  paintSky.cNit.setHex(0x4e585e).lerp(paintSky.cWet, wet);
  __bus.ground.material.color.copy(paintSky.cDay).multiplyScalar(ph.day);
  wxAcc.copy(paintSky.cSet).multiplyScalar(ph.sunset);
  __bus.ground.material.color.add(wxAcc);
  wxAcc.copy(paintSky.cNit).multiplyScalar(ph.night);
  __bus.ground.material.color.add(wxAcc);
  __bus.ground.material.roughness = 1 + ((0.2 - dark * 0.06) - 1) * wet;
  __bus.ground.material.metalness = (0.08 + dark * 0.06) * wet;
  const roadWet = scene.userData.roadWet;
  if (roadWet) {
    // Night rain stays on the worn grey. A mirror-smooth roughness lets the
    // sodium specular replace that grey.
    const wetRough = 0.14 + dark * 0.3;
    roadWet.asphalt.roughness = 0.94 + (wetRough - 0.94) * wet;
    roadWet.asphalt.metalness = 0.02 + ((0.1 + dark * 0.04) - 0.02) * wet;
    roadWet.asphalt.color.setHex(0xffffff);
    roadWet.kerb.roughness = 0.84 + ((0.18 - dark * 0.05) - 0.84) * wet;
    roadWet.kerb.metalness = (0.06 + dark * 0.04) * wet;
    if (roadWet.walkway) {
      roadWet.walkway.roughness = 0.92 + ((0.20 - dark * 0.05) - 0.92) * wet;
      roadWet.walkway.metalness = 0.01 + (0.05 + dark * 0.04) * wet;
    }
  }
  // Pale streaks vanish on a bright overcast. Day rain is slate.
  // Night rain is a dim blue-grey; the alley lamps tint each streak.
  const veil = Math.min(1, wet);
  rain.visible = veil > 0.02;
  splash.visible = rain.visible && (__bus.walkMode || camera.position.y <= 28);
  paintSky.baseRainOp = (0.86 - dark * 0.22) * veil;
  rainUniforms.uOpacity.value = paintSky.baseRainOp;
  mixHex(0x101820, 0x4e5e70, dark, rainUniforms.uColor.value);
  if (!paintSky.baseRainCol) paintSky.baseRainCol = new THREE.Color();
  paintSky.baseRainCol.copy(rainUniforms.uColor.value);
  mixHex(0xaeb8c0, 0x8e9cac, dark, rainUniforms.uSplashCol.value);
  rainUniforms.uSplash.value = (0.7 + dark * 0.15) * veil;
  rainUniforms.uNight.value = dark;
  __bus.applyShopGlow();
  applyFogReach();
  if (typeof __bus.applyStormFlash === "function" && typeof storm !== "undefined" && storm.k > 0.004) {
    __bus.applyStormFlash(storm.k);
  }
}

function applyFogReach() {
  const dark = darkness;
  const ph = paintSky.phase || skyPhase(stepSky.clock);
  let near = phaseMixNum(ph, "near");
  let far = phaseMixNum(ph, "far");
  const rain = wxNow.rain;
  if (rain > 0) {
    const street = 1 - THREE.MathUtils.smoothstep(camera.position.y, 18, 96);
    near *= 1 - street * (0.24 + dark * 0.12) * rain;
    far *= 1 - street * (0.18 + dark * 0.1) * rain;
  }
  // Slight atmospheric pull at street level for all weather.
  const eye = 1 - THREE.MathUtils.smoothstep(camera.position.y, 12, 60);
  near *= 1 - eye * 0.04;
  far *= 1 - eye * 0.03;
  // On the street the weather fog sits past the far side of the fort, so it
  // never hid a building. Pull it in with the clip once the eye is down in
  // the lanes. The aerial view keeps the long view.
  let clip = 8000;
  if (__bus.walkMode) {
    const eye = 1 - THREE.MathUtils.smoothstep(camera.position.y, 18, 70);
    if (eye > 0) {
      near = near + (Math.min(near, 42) - near) * eye;
      far = far + (Math.min(far, 115) - far) * eye;
      clip = 8000 + (150 - 8000) * eye;
    }
  } else {
    // Telephoto isometric aerial camera sits further back; scale aerial fog with distance so clarity matches the 42 deg view.
    const airDist = camera.position.distanceTo(controls.target);
    if (airDist > 225) {
      const airScale = airDist / 225;
      near *= airScale;
      far *= airScale;
    }
  }
  scene.fog.near = near;
  scene.fog.far = Math.max(far, near + 36);
  if (Math.abs(camera.far - clip) > 0.5) {
    camera.far = clip;
    camera.updateProjectionMatrix();
  }
}

function rollWeather(dark) {
  // Clear, cloudy, rain. After dark the same three remain, and rain is drawn more often.
  const night = dark > 0.45;
  const bag = night
    ? ["haze", "haze", "clear", "rain", "rain", "rain", "rain"]
    : ["clear", "clear", "haze", "haze", "haze", "rain", "rain"];
  return bag[(Math.random() * bag.length) | 0];
}

function todMix(clock) {
  const hour = ((clock % 1) + 1) % 1 * 24;
  for (let i = 0; i < TOD_BANDS.length; i++) {
    const band = TOD_BANDS[i];
    const next = TOD_BANDS[(i + 1) % TOD_BANDS.length];
    const end = next.h <= band.h ? next.h + 24 : next.h;
    const hh = hour < band.h ? hour + 24 : hour;
    if (hh < band.h || hh >= end) continue;
    const dist = end - hh;
    if (dist < 0.35 && band.key !== next.key) {
      const k = 1 - dist / 0.35;
      return { a: band.key, b: next.key, t: k * k * (3 - 2 * k), hour: hour };
    }
    return { a: band.key, b: band.key, t: 0, hour: hour };
  }
  return { a: "deepNight", b: "deepNight", t: 0, hour: hour };
}

function whenBandLabel(bandKey, language) {
  const pack = WHEN_LABELS[language] || WHEN_LABELS.zh;
  return pack[bandKey] || WHEN_LABELS.zh[bandKey] || "";
}

function whenLabel(hour, language) {
  const h = ((hour % 24) + 24) % 24;
  const mix = todMix(h / 24);
  return whenBandLabel(mix.a, language);
}

function wxKey(name) {
  return { haze: "wxHaze", rain: "wxRain", clear: "wxClear" }[name] || "wxHaze";
}

function paintClock(force) {
  const els = paintClock.els || (paintClock.els = {
    todA: document.getElementById("wx-tod-a"),
    hourA: document.getElementById("wx-hour-a"),
    hourB: document.getElementById("wx-hour-b"),
    skyA: document.getElementById("wx-sky-a"),
    skyB: document.getElementById("wx-sky-b")
  });
  const todA = els.todA, hourA = els.hourA, hourB = els.hourB, skyA = els.skyA, skyB = els.skyB;
  if (!todA || !hourA || !paintClock.ready) return;
  const mix = todMix(stepSky.clock);
  const b0 = mix.a;
  const b1 = mix.b;
  const hs = mix.t;
  const fading = wxLeft !== weather;
  const key = paintClock.key || (paintClock.key = { lang: "", b0: "", b1: "", left: "", weather: "" });
  if (force || key.lang !== __bus.lang || key.b0 !== b0 || key.b1 !== b1 || key.left !== wxLeft || key.weather !== weather) {
    key.lang = __bus.lang;
    key.b0 = b0;
    key.b1 = b1;
    key.left = wxLeft;
    key.weather = weather;
    hourA.textContent = whenBandLabel(b0, __bus.lang);
    hourB.textContent = whenBandLabel(b1, __bus.lang);
    skyA.textContent = __bus.t(wxKey(wxLeft));
    skyB.textContent = __bus.t(wxKey(fading ? weather : wxLeft));
    if (typeof __bus.fitPurseRoom === "function") __bus.fitPurseRoom();
  }
  const ws = fading ? wxBlend : 0;
  setGlowFade(hourA, 1 - hs);
  setGlowFade(hourB, hs);
  setGlowFade(skyA, 1 - ws);
  setGlowFade(skyB, ws);
}

// A caption at opacity 0 still paints its neon shadow on some GPUs, and that
// bloom stays on the tube after the words have moved on.
function setGlowFade(el, amount) {
  if (!el) return;
  let q;
  if (!(amount > 0.004)) q = 0;
  else if (amount > 0.996) q = 1001;
  else q = (amount * 1000 + 0.5) | 0;
  if (el._glowQ === q) return;
  el._glowQ = q;
  const shown = q !== 0;
  const next = q === 0 ? "0" : q === 1001 ? "1" : (q / 1000).toFixed(3);
  if (el.style.opacity !== next) el.style.opacity = next;
  const vis = shown ? "" : "hidden";
  if (el.style.visibility !== vis) {
    el.style.visibility = vis;
    if (typeof flushGlass === "function") flushGlass();
  }
}

function snapShadowTarget(tx, ty, tz, halfW, halfH) {
  const mapW = __bus.sun.shadow.mapSize.x || 1024;
  const mapH = __bus.sun.shadow.mapSize.y || 1024;
  shadowRight.crossVectors(shadowWorldUp, sunLit);
  if (shadowRight.lengthSq() < 1e-5) shadowRight.set(1, 0, 0);
  else shadowRight.normalize();
  shadowUp.crossVectors(sunLit, shadowRight).normalize();
  const texW = (halfW * 2) / mapW;
  const texH = (halfH * 2) / mapH;
  shadowSnapped.set(tx, ty, tz);
  const u = shadowSnapped.dot(shadowRight);
  const v = shadowSnapped.dot(shadowUp);
  const du = Math.round(u / texW) * texW - u;
  const dv = Math.round(v / texH) * texH - v;
  shadowSnapped.addScaledVector(shadowRight, du).addScaledVector(shadowUp, dv);
  return shadowSnapped;
}

function syncSunShadowBake() {
  if (sunHorizonFade < 0.02 || (paintSky.ready && __bus.sun.intensity < 0.02)) return;
  if (!placeSun.last) placeSun.last = new THREE.Vector3(1, 0, 0);
  // Keep ~0.36 deg cadence in wide aerial/roof views; relax slightly in tight alleys (~0.57 deg) or 512px Tier-0 (~0.72 deg).
  const stepSq = pace.tier === 0 ? 0.00016 : ((__bus.walkMode && !__bus.roofStay) ? 0.00010 : 0.00004);
  if (placeSun.last.distanceToSquared(sunLit) > stepSq) {
    __bus.shadowWarm = Math.max(__bus.shadowWarm, 1);
    placeSun.last.copy(sunLit);
  }
}

function placeSun(clock) {
  visualSunDir(clock, sunAim);
  // Smoothly fade direct key light to zero across the horizon handoff so
  // the sun-to-moon direction swap never snaps shadows across the city.
  sunHorizonFade = THREE.MathUtils.smoothstep(Math.abs(sunAim.y - 0.05), 0.006, 0.09);
  if (sunAim.y < 0.05) sunLit.set(-sunAim.x, 0.42, -sunAim.z).normalize();
  else sunLit.set(sunAim.x, Math.max(sunAim.y, 0.2), sunAim.z).normalize();
  if (!placeSun.inStepSky) syncSunShadowBake();
  const dist = walkShadow.halfW < 100 ? 185 : 210;
  __bus.sun.position.copy(__bus.sun.target.position).addScaledVector(sunLit, dist);
  __bus.fill.position.set(__bus.sun.target.position.x - sunLit.x * 80, 36, __bus.sun.target.position.z - sunLit.z * 80);
}

function syncWalkShadow(dt) {
  if (__bus.sun.intensity < 0.02) return;
  const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
  const k = 1 - Math.exp(-step * 4.5);
  const wantTight = !!__bus.walkMode && !__bus.roofStay;
  const goalW = wantTight ? 54 : 210;
  const goalH = wantTight ? 54 : 170;
  const goalX = wantTight ? (__bus.walkX - SHEAR_K * __bus.walkZ) : (SITE_W / 2 + SHEAR * 0.5);
  const goalY = wantTight ? 6 : 12;
  const goalZ = wantTight ? __bus.walkZ : (SITE_D / 2);
  walkShadow.halfW += (goalW - walkShadow.halfW) * k;
  walkShadow.halfH += (goalH - walkShadow.halfH) * k;
  walkShadow.cx += (goalX - walkShadow.cx) * k;
  walkShadow.cy += (goalY - walkShadow.cy) * k;
  walkShadow.cz += (goalZ - walkShadow.cz) * k;
  const movedPos = Math.hypot(walkShadow.cx - walkShadow.lastX, walkShadow.cz - walkShadow.lastZ);
  const movedFrustum = Math.abs(walkShadow.halfW - walkShadow.lastW);
  if (movedPos < 6.0 && movedFrustum < 2.5) return;
  walkShadow.lastX = walkShadow.cx;
  walkShadow.lastZ = walkShadow.cz;
  walkShadow.lastW = walkShadow.halfW;
  const snapped = snapShadowTarget(walkShadow.cx, walkShadow.cy, walkShadow.cz, walkShadow.halfW, walkShadow.halfH);
  __bus.sun.target.position.copy(snapped);
  __bus.sun.shadow.camera.left = -walkShadow.halfW;
  __bus.sun.shadow.camera.right = walkShadow.halfW;
  __bus.sun.shadow.camera.top = walkShadow.halfH;
  __bus.sun.shadow.camera.bottom = -walkShadow.halfH;
  __bus.sun.shadow.camera.updateProjectionMatrix();
  const dist = walkShadow.halfW < 100 ? 185 : 210;
  __bus.sun.position.copy(__bus.sun.target.position).addScaledVector(sunLit, dist);
  __bus.shadowWarm = Math.max(__bus.shadowWarm, 1);
}

// Storefront, alley lamp, and apartment window lighting is gathered dynamically
// into bodyLight (uBodyPos/uBodyCol/uBodyReach) inside fillBodyLights(now, dt).
function stepSky(now) {
  let clock;
  const glide = stepSky.glide;
  if (glide) {
    const u = glide.t1 <= glide.t0 ? 1 : Math.min(1, Math.max(0, (now - glide.t0) / (glide.t1 - glide.t0)));
    const s = u * u * (3 - 2 * u);
    clock = glide.from + glide.span * s;
    clock = ((clock % 1) + 1) % 1;
    if (u >= 1) {
      const thenWalk = glide.thenWalk;
      stepSky.glide = null;
      if (glide.play) {
        stepSky.hold = null;
        stepSky.origin = glide.to;
        stepSky.t0 = now;
        if (glide.day) stepSky.day = glide.day;
        clock = glide.to;
      } else {
        stepSky.hold = glide.to;
        clock = glide.to;
      }
      // The start picture stays put until eight in the morning has arrived.
      if (thenWalk && !__bus.walkMode) {
        __bus.run.t0 = now;
        __bus.run.survivedAt = now;
        __bus.setWalk(true);
      }
    }
  } else if (typeof stepSky.hold === "number") clock = ((stepSky.hold % 1) + 1) % 1;
  else {
    if (stepSky.t0 == null) stepSky.t0 = now;
    clock = stepSky.origin + (now - stepSky.t0) / stepSky.day;
    clock = ((clock % 1) + 1) % 1;
  }
  stepSky.clock = clock;
  darkness = darknessOf(clock);
  night = darkness > 0.55;
  wxAdvance(now);
  if (stepSky.until == null) stepSky.until = now + 36 + Math.random() * 28;
  else if (!wxLock && (now >= stepSky.until || (weather === "market" && darkness < 0.62))) {
    let next = rollWeather(darkness);
    if (next === weather) next = rollWeather(darkness);
    if (next !== weather) setWeather(next);
    stepSky.until = now + 36 + Math.random() * 48;
  }
  placeSun.inStepSky = true;
  placeSun(clock);
  placeSun.inStepSky = false;
  paintSky();
  syncSunShadowBake();
  applyFogReach();
  paintClock(false);
  stepSky.darkness = darkness;
  stepSky.lit = lightAmount();
  stepSky.weather = weather;
  stepSky.sunI = __bus.sun.intensity;
  stepSky.sunX = __bus.sun.position.x;
  stepSky.sunY = __bus.sun.position.y;
  stepSky.sunZ = __bus.sun.position.z;
  stepSky.rain = wxNow.rain;
}

function markAir(id, name) {
  const seg = document.getElementById(id);
  if (!seg) return;
  seg.querySelectorAll("button").forEach(b => {
    const key = id === "tod-seg" ? b.dataset.tod : b.dataset.wx;
    const on = key === name;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function todForward(from, to) {
  let d = to - from;
  d = d - Math.floor(d);
  if (d < 0.0001) d = 0;
  return d;
}

// The shorter turn of the dial, so a start screen just after 8:00 does not
// replay the whole day on the way back to morning.
function todShort(from, to) {
  let d = to - from;
  d = d - Math.floor(d);
  if (d > 0.5) d -= 1;
  if (Math.abs(d) < 0.0001) d = 0;
  return d;
}

function setTod(name) {
  if (__bus.run && __bus.run.day) return;
  if (name === "auto") {
    const heldByUs = todLock != null || stepSky.glide;
    todLock = null;
    markAir("tod-seg", "auto");
    if (heldByUs) {
      stepSky.origin = stepSky.clock;
      stepSky.t0 = performance.now() * 0.001;
      stepSky.hold = null;
      stepSky.glide = null;
    }
  } else if (TOD_HOLD[name] != null) {
    todLock = name;
    markAir("tod-seg", name);
    const now = performance.now() * 0.001;
    const from = stepSky.clock;
    const to = TOD_HOLD[name];
    const span = todForward(from, to);
    const paused = (typeof __bus.runPaused === "function" && __bus.runPaused()) || (typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet);
    if (span < 0.004 || paused) {
      stepSky.glide = null;
      stepSky.hold = to;
      stepSky.clock = to;
      darkness = darknessOf(to);
      night = darkness > 0.55;
      placeSun(to);
    } else {
      // A full turn of the day takes about half a minute. Shorter hops keep a floor
      // so day into sunset is still a fade, and the clock always moves forward.
      stepSky.hold = null;
      stepSky.glide = { from: from, to: to, span: span, t0: now, t1: now + Math.max(6, span * 32) };
    }
    __bus.shadowWarm = Math.max(__bus.shadowWarm, 2);
  } else return;
  paintSky.ready = 0;
  paintSky();
}

function shiftAtmosphereClocks(delta) {
  if (!(delta > 0)) return;
  if (stepSky.t0 != null) stepSky.t0 += delta;
  if (stepSky.until != null) stepSky.until += delta;
  if (stepSky.glide) {
    stepSky.glide.t0 += delta;
    stepSky.glide.t1 += delta;
  }
  if (wxT1 > wxT0) {
    wxT0 += delta;
    wxT1 += delta;
  }
  if (storm.armed) storm.next += delta;
  if (storm.t0 > -10) storm.t0 += delta;
}

function rollStorm(now) {
  storm.on = Math.random() < 0.5;
  storm.rolled = true;
  storm.armed = false;
  storm.t0 = -20;
  storm.next = now + 4 + Math.random() * 8;
}

function setWeather(name, user) {
  if (name === "auto") {
    wxLock = false;
    markAir("wx-seg", "auto");
    return;
  }
  if (!WX[name]) return;
  if (user) {
    wxLock = true;
    markAir("wx-seg", name);
  }
  const now = performance.now() * 0.001;
  if (name === weather && wxGoal[name] === 1 && wxFrom[name] > 0.999 && paintSky.ready) return;
  const prevSky = weather;
  wxAdvance(now);
  wxLeft = wxLead();
  for (let i = 0; i < WX_NAMES.length; i++) {
    const n = WX_NAMES[i];
    wxFrom[n] = wxNow[n];
    wxGoal[n] = n === name ? 1 : 0;
  }
  weather = name;
  if (name === "rain" && (prevSky !== "rain" || !storm.rolled)) rollStorm(now);
  wxT0 = now;
  const remain = 1 - wxFrom[name];
  const paused = (typeof __bus.runPaused === "function" && __bus.runPaused()) || (typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet);
  const full = user ? WX_FADE_USER : WX_FADE;
  wxT1 = (user && paused) ? now : (now + (remain < 0.015 ? 0 : full * Math.max(0.4, remain)));
  wxAdvance(now);
  paintSky.ready = 0;
  __bus.applyShopGlow.at = null;
  paintSky();
  paintClock(true);
}

function bindAirControls() {
  const tod = document.getElementById("tod-seg");
  const wx = document.getElementById("wx-seg");
  if (tod) tod.querySelectorAll("button").forEach(b => {
    b.addEventListener("click", () => setTod(b.dataset.tod));
  });
  if (wx) wx.querySelectorAll("button").forEach(b => {
    b.addEventListener("click", () => setWeather(b.dataset.wx, true));
  });
}

function openOnDevice() {
  const name = rollWeather(darkness);
  weather = name;
  for (let i = 0; i < WX_NAMES.length; i++) {
    const n = WX_NAMES[i];
    const v = n === name ? 1 : 0;
    wxNow[n] = v;
    wxFrom[n] = v;
    wxGoal[n] = v;
  }
  wxLeft = name;
  wxBlend = 1;
  setWeather(name);
}

function stepAirlinerAudio(visible, x, y, z) {
  if (!__bus.rainSound || !__bus.rainSound.ctx || __bus.rainSound.ctx.state !== "running") return;
  const ctx = __bus.rainSound.ctx;
  const muted = !__bus.rainSound.on || __bus.audioPausedNow() || !visible;
  if (!jetAudio.ready) {
    if (muted) return;
    try {
      const n = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        data[i] = last * 2.8;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 320;
      lp.Q.value = 0.7;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      jetAudio.lp = lp;
      jetAudio.gain = gain;
      jetAudio.ready = true;
    } catch (err) {
      return;
    }
  }
  const now = ctx.currentTime;
  if (muted) {
    jetAudio.gain.gain.setTargetAtTime(0, now, 0.18);
    return;
  }
  const dx = x - camera.position.x;
  const dy = y - camera.position.y;
  const dz = z - camera.position.z;
  const dist = Math.hypot(dx, dy, dz);
  const prox = Math.max(0, 1 - dist / 340);
  const roofBoost = __bus.roofStay ? 1.25 : 0.85;
  const targetVol = prox * prox * 0.18 * roofBoost;
  // Subtle Doppler shift: brighter approaching (dx < 0), deeper receding (dx > 0).
  const approach = Math.max(-1, Math.min(1, -dx / Math.max(60, dist)));
  const cutoff = 210 + prox * 420 + approach * 95;
  jetAudio.gain.gain.setTargetAtTime(targetVol, now, 0.12);
  jetAudio.lp.frequency.setTargetAtTime(Math.max(120, cutoff), now, 0.12);
}

function nextAirlinerGap() {
  return 26 + Math.random() * 16;
}

function cueAirlinerPass(delaySec) {
  airlinerState.phase = "wait";
  airlinerState.t = 0;
  airlinerState.gap = Math.max(0, delaySec == null ? 3.5 : delaySec);
  airliner.visible = false;
  stepAirlinerAudio(false, 0, 0, 0);
}

function stepAirliner(now) {
  const x0 = -180, x1 = 400, speed = 42;
  const span = x1 - x0;
  const flight = span / speed;
  // Frame time, not the page clock. The first draw of this model can stall
  // for several seconds, and that jump was skipping the opening pass.
  if (airlinerState.prev == null) airlinerState.prev = now;
  const dt = Math.min(0.05, Math.max(0, now - airlinerState.prev));
  airlinerState.prev = now;
  airlinerState.t += dt;
  if (airlinerState.phase === "wait") {
    if (airlinerState.t >= airlinerState.gap) {
      airlinerState.phase = "fly";
      airlinerState.t -= airlinerState.gap;
    } else {
      airliner.visible = false;
      stepAirlinerAudio(false, 0, 0, 0);
      return;
    }
  }
  if (airlinerState.t >= flight) {
    airlinerState.phase = "wait";
    airlinerState.t = 0;
    airlinerState.gap = nextAirlinerGap();
    airliner.visible = false;
    stepAirlinerAudio(false, 0, 0, 0);
    return;
  }
  airliner.visible = true;
  const u = airlinerState.t * speed;
  const t = u / span;
  const x = x0 + u;
  const y = 58 - t * 12;
  const z = 96 + t * 18;
  airliner.position.set(x, y, z);
  airliner.rotation.order = "YXZ";
  // Kai Tak Runway 13 rolling out of its right-hand bank toward level wings.
  const bankOut = 1 - THREE.MathUtils.smoothstep(t, 0.08, 0.82);
  const roll = -0.22 * bankOut + Math.sin(now * 0.47) * 0.012;
  airliner.rotation.set(roll, -Math.atan2(18, span), 0.048);
  const flash = Math.sin(now * 7.2) > 0.55;
  const beacons = airliner.userData.beacons;
  for (let i = 0; i < beacons.length; i++) beacons[i].visible = flash;
  const strobe = Math.sin(now * 14) > 0.78;
  const strobes = airliner.userData.strobes;
  for (let i = 0; i < strobes.length; i++) strobes[i].visible = strobe;
  const lit = lightAmount();
  airliner.userData.cabin.emissiveIntensity = 0.06 + lit * 0.95;
  if (airliner.userData.landing) {
    airliner.userData.landing.emissiveIntensity = 0.65 + Math.max(lit, wxNow.rain * 0.7) * 1.45;
  }
  stepAirlinerAudio(true, x, y, z);
}

    this.context.expose({
      visualSunDir: { get: () => visualSunDir, enumerable: true, configurable: true },
      applyFogReach: { get: () => applyFogReach, enumerable: true, configurable: true },
      paintClock: { get: () => paintClock, enumerable: true, configurable: true },
      placeSun: { get: () => placeSun, enumerable: true, configurable: true },
      syncSunShadowBake: { get: () => syncSunShadowBake, enumerable: true, configurable: true },
      syncWalkShadow: { get: () => syncWalkShadow, enumerable: true, configurable: true },
      stepSky: { get: () => stepSky, enumerable: true, configurable: true },
      setTod: { get: () => setTod, enumerable: true, configurable: true },
      setWeather: { get: () => setWeather, enumerable: true, configurable: true },
      shiftAtmosphereClocks: { get: () => shiftAtmosphereClocks, enumerable: true, configurable: true },
      rollStorm: { get: () => rollStorm, enumerable: true, configurable: true },
      cueAirlinerPass: { get: () => cueAirlinerPass, enumerable: true, configurable: true },
      stepAirliner: { get: () => stepAirliner, enumerable: true, configurable: true },
      vfx: { get: () => vfx, set: (v) => { vfx = v; }, enumerable: true, configurable: true },
      sky: { get: () => sky, set: (v) => { sky = v; }, enumerable: true, configurable: true },
      rain: { get: () => rain, set: (v) => { rain = v; }, enumerable: true, configurable: true },
      rainGeo: { get: () => rainGeo, set: (v) => { rainGeo = v; }, enumerable: true, configurable: true },
      rainN: { get: () => rainN, set: (v) => { rainN = v; }, enumerable: true, configurable: true },
      splash: { get: () => splash, set: (v) => { splash = v; }, enumerable: true, configurable: true },
      splashGeo: { get: () => splashGeo, set: (v) => { splashGeo = v; }, enumerable: true, configurable: true },
      splashN: { get: () => splashN, set: (v) => { splashN = v; }, enumerable: true, configurable: true },
      smokes: { get: () => smokes, set: (v) => { smokes = v; }, enumerable: true, configurable: true },
      dripMesh: { get: () => dripMesh, set: (v) => { dripMesh = v; }, enumerable: true, configurable: true },
      weather: { get: () => weather, set: (v) => { weather = v; }, enumerable: true, configurable: true },
      wxNow: { get: () => wxNow, set: (v) => { wxNow = v; }, enumerable: true, configurable: true },
      wxGoal: { get: () => wxGoal, set: (v) => { wxGoal = v; }, enumerable: true, configurable: true },
      darkness: { get: () => darkness, set: (v) => { darkness = v; }, enumerable: true, configurable: true },
      night: { get: () => night, set: (v) => { night = v; }, enumerable: true, configurable: true },
      todLock: { get: () => todLock, set: (v) => { todLock = v; }, enumerable: true, configurable: true },
      wxLock: { get: () => wxLock, set: (v) => { wxLock = v; }, enumerable: true, configurable: true },
      storm: { get: () => storm, set: (v) => { storm = v; }, enumerable: true, configurable: true },
      airliner: { get: () => airliner, set: (v) => { airliner = v; }, enumerable: true, configurable: true },
      airlinerState: { get: () => airlinerState, set: (v) => { airlinerState = v; }, enumerable: true, configurable: true },
      u01: { get: () => u01, enumerable: true, configurable: true },
      rainUniforms: { get: () => rainUniforms, set: (v) => { rainUniforms = v; }, enumerable: true, configurable: true },
      drips: { get: () => drips, set: (v) => { drips = v; }, enumerable: true, configurable: true },
      dripOpacity: { get: () => dripOpacity, set: (v) => { dripOpacity = v; }, enumerable: true, configurable: true },
      dripTime: { get: () => dripTime, set: (v) => { dripTime = v; }, enumerable: true, configurable: true },
      OPEN_CLOCK: { get: () => OPEN_CLOCK, set: (v) => { OPEN_CLOCK = v; }, enumerable: true, configurable: true },
      wxT1: { get: () => wxT1, set: (v) => { wxT1 = v; }, enumerable: true, configurable: true },
      wxLead: { get: () => wxLead, enumerable: true, configurable: true },
      darknessOf: { get: () => darknessOf, enumerable: true, configurable: true },
      nightBowlOf: { get: () => nightBowlOf, enumerable: true, configurable: true },
      lightAmount: { get: () => lightAmount, enumerable: true, configurable: true },
      skyCol: { get: () => skyCol, set: (v) => { skyCol = v; }, enumerable: true, configurable: true },
      fogCol: { get: () => fogCol, set: (v) => { fogCol = v; }, enumerable: true, configurable: true },
      paintSky: { get: () => paintSky, enumerable: true, configurable: true },
      WHEN_LABELS: { get: () => WHEN_LABELS, set: (v) => { WHEN_LABELS = v; }, enumerable: true, configurable: true },
      markAir: { get: () => markAir, enumerable: true, configurable: true }
    });
    this._api = {
      visualSunDir,
      applyFogReach,
      paintClock,
      placeSun,
      syncSunShadowBake,
      syncWalkShadow,
      stepSky,
      setTod,
      setWeather,
      shiftAtmosphereClocks,
      rollStorm,
      cueAirlinerPass,
      stepAirliner
    };
    Object.defineProperties(this, {
      vfx: { get: () => vfx, set: (v) => { vfx = v; }, enumerable: true, configurable: true },
      sky: { get: () => sky, set: (v) => { sky = v; }, enumerable: true, configurable: true },
      rain: { get: () => rain, set: (v) => { rain = v; }, enumerable: true, configurable: true },
      rainGeo: { get: () => rainGeo, set: (v) => { rainGeo = v; }, enumerable: true, configurable: true },
      rainN: { get: () => rainN, set: (v) => { rainN = v; }, enumerable: true, configurable: true },
      splash: { get: () => splash, set: (v) => { splash = v; }, enumerable: true, configurable: true },
      splashGeo: { get: () => splashGeo, set: (v) => { splashGeo = v; }, enumerable: true, configurable: true },
      splashN: { get: () => splashN, set: (v) => { splashN = v; }, enumerable: true, configurable: true },
      smokes: { get: () => smokes, set: (v) => { smokes = v; }, enumerable: true, configurable: true },
      dripMesh: { get: () => dripMesh, set: (v) => { dripMesh = v; }, enumerable: true, configurable: true },
      weather: { get: () => weather, set: (v) => { weather = v; }, enumerable: true, configurable: true },
      wxNow: { get: () => wxNow, set: (v) => { wxNow = v; }, enumerable: true, configurable: true },
      wxGoal: { get: () => wxGoal, set: (v) => { wxGoal = v; }, enumerable: true, configurable: true },
      darkness: { get: () => darkness, set: (v) => { darkness = v; }, enumerable: true, configurable: true },
      night: { get: () => night, set: (v) => { night = v; }, enumerable: true, configurable: true },
      todLock: { get: () => todLock, set: (v) => { todLock = v; }, enumerable: true, configurable: true },
      wxLock: { get: () => wxLock, set: (v) => { wxLock = v; }, enumerable: true, configurable: true },
      storm: { get: () => storm, set: (v) => { storm = v; }, enumerable: true, configurable: true },
      airliner: { get: () => airliner, set: (v) => { airliner = v; }, enumerable: true, configurable: true },
      airlinerState: { get: () => airlinerState, set: (v) => { airlinerState = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {

vfx = new THREE.Group();
scene.add(vfx);
puff = __bus.puffTexture();
smokes = [];
[[138.75, 46], [138.75, 62], [138.75, 70], [57.75, 80], [57.75, 88], [180.75, 68], [9.75, 44]].forEach(([x, z], i) => {
  const mat = new THREE.SpriteMaterial({
    map: puff, color: i % 2 ? 0xc9b8a4 : 0x9aa7b0, transparent: true, opacity: 0.28, depthWrite: false
  });
  const s = new THREE.Sprite(mat);
  s.position.set(x, 4 + i, z);
  s.scale.set(7, 7, 1);
  s.userData = { base: 3 + (i % 4), speed: 0.35 + i * 0.04, x, z, live: 1 };
  vfx.add(s);
  smokes.push(s);
});
rainN = dropCap(glInfo.tier, 1600, 2800, 4000);
rainSeed = new Float32Array(rainN * 4);
for (let i = 0; i < rainN; i++) {
  rainSeed[i * 4] = u01(i, 1);
  rainSeed[i * 4 + 1] = u01(i, 2);
  rainSeed[i * 4 + 2] = u01(i, 3);
  rainSeed[i * 4 + 3] = u01(i, 4);
}
rainUniforms = {
  uTime: { value: 0 },
  uSpanX: { value: 22 },
  uSpanZ: { value: 16 },
  uReach: { value: 12 },
  uBot: { value: 0.28 },
  uFall: { value: 12.5 },
  uDrift: { value: 1.6 },
  uLean: { value: 0.07 },
  uLen: { value: 1 },
  uColor: { value: new THREE.Color(0x101820) },
  uSplashCol: { value: new THREE.Color(0xaeb8c0) },
  uOpacity: { value: 0 },
  uSplash: { value: 0 },
  uSplashBox: { value: new THREE.Vector4(-1e4, -1e4, 1e4, 1e4) },
  uNight: { value: 0 },
  uLampPos: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()) },
  uLampCol: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Color(0xd7f0e4)) }
};
// Night streaks and rings take their colour from the six alley fittings,
// plus a warm shop spill just under each tube. Open air stays blue-grey.
LAMP_LIT = [
  "uniform vec3 uLampPos[6];",
  "uniform vec3 uLampCol[6];",
  "uniform float uNight;",
  "vec3 lampLit(vec3 p) {",
  "  vec3 c = vec3(0.60, 0.68, 0.82);",
  "  for (int i = 0; i < 6; i++) {",
  "    vec3 lc = uLampCol[i];",
  "    if (lc.r + lc.g + lc.b < 0.002) continue;",
  "    vec3 d = uLampPos[i] - p;",
  "    c += lc * (9.5 / (dot(d, d) + 5.5));",
  "  }",
  "  return min(c, vec3(1.85));",
  "}",
  ""
].join("\n");
rainBase = new THREE.PlaneBufferGeometry(1, 1);
rainGeo = new THREE.InstancedBufferGeometry();
rainGeo.index = rainBase.index;
rainGeo.setAttribute("position", rainBase.attributes.position);
rainGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(rainSeed, 4));
rain = new THREE.Mesh(rainGeo, new THREE.ShaderMaterial({
  uniforms: rainUniforms,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  side: THREE.DoubleSide,
  toneMapped: false,
  fog: false,
  vertexShader: [
    "attribute vec4 aSeed;",
    "varying vec2 vC;",
    "varying float vFade;",
    "varying vec3 vLit;",
    "uniform float uTime, uSpanX, uSpanZ, uReach, uBot, uFall, uDrift, uLean, uLen;",
    LAMP_LIT,
    "void main() {",
    "  float sp = uFall * (0.82 + aSeed.w * 0.36);",
    "  float yOff = mod(aSeed.z * uReach - uTime * sp, uReach);",
    "  vec3 local = vec3(",
    "    mod(aSeed.x * uSpanX + uTime * uDrift, uSpanX) - uSpanX * 0.5,",
    "    uBot - cameraPosition.y + yOff,",
    "    mod(aSeed.y * uSpanZ, uSpanZ) - uSpanZ * 0.5",
    "  );",
    "  vec3 worldP = (modelMatrix * vec4(local, 1.0)).xyz;",
    "  " + __bus.lotKeepGlsl("worldP.xz"),
    "  vLit = vec3(1.0);",
    "  if (uNight > 0.001) vLit = mix(vec3(1.0), lampLit(worldP), uNight);",
    "  vec3 down = normalize(vec3(uLean, -1.0, 0.0));",
    "  vec3 toC = cameraPosition - worldP;",
    "  float dc = length(toC);",
    "  vec3 rt = cross(down, toC / max(dc, 0.001));",
    "  float rtL = length(rt);",
    "  rt = rtL < 0.001 ? vec3(1.0, 0.0, 0.0) : rt / rtL;",
    "  float len = (0.18 + aSeed.w * 0.28) * uLen;",
    "  len = min(len, max(0.06, dc * 0.04));",
    "  float w = max(0.0072, dc * 0.00085);",
    "  vFade = smoothstep(0.28, 0.9, dc) * min(1.0, 0.011 / w) * smoothstep(0.0, 0.4, yOff) * lotKeep;",
    "  vec3 q = worldP + rt * position.x * w * 2.0 - down * (position.y + 0.5) * len;",
    "  vC = vec2(position.x * 2.0, position.y + 0.5);",
    "  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);",
    "}"
  ].join("\n"),
  fragmentShader: [
    "varying vec2 vC;",
    "varying float vFade;",
    "varying vec3 vLit;",
    "uniform vec3 uColor;",
    "uniform float uOpacity;",
    "void main() {",
    "  float x = 1.0 - abs(vC.x);",
    "  float a = x * x * (1.0 - vC.y * 0.72) * vFade * uOpacity;",
    "  if (a < 0.012) discard;",
    "  gl_FragColor = vec4(uColor * vLit * (0.72 + 0.28 * (1.0 - vC.y)), a);",
    "  #include <encodings_fragment>",
    "}"
  ].join("\n")
}));
rain.frustumCulled = false;
rain.renderOrder = 3;
rain.visible = false;
vfx.add(rain);
splashN = dropCap(glInfo.tier, 420, 800, 1200);
splashSeed = new Float32Array(splashN * 4);
for (let i = 0; i < splashN; i++) {
  splashSeed[i * 4] = u01(i, 5);
  splashSeed[i * 4 + 1] = u01(i, 6);
  splashSeed[i * 4 + 2] = u01(i, 7);
  splashSeed[i * 4 + 3] = u01(i, 8);
}
splashGeo = new THREE.InstancedBufferGeometry();
splashGeo.index = rainBase.index;
splashGeo.setAttribute("position", rainBase.attributes.position);
splashGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(splashSeed, 4));
splash = new THREE.Mesh(splashGeo, new THREE.ShaderMaterial({
  uniforms: rainUniforms,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
  fog: false,
  vertexShader: [
    "attribute vec4 aSeed;",
    "varying vec2 vC;",
    "varying float vT;",
    "varying float vFade;",
    "varying vec3 vLit;",
    "uniform float uTime, uSpanX, uSpanZ, uBot;",
    "uniform vec4 uSplashBox;",
    LAMP_LIT,
    "void main() {",
    "  vT = fract(uTime * 1.7 + aSeed.z);",
    "  vec2 span = vec2(uSpanX, uSpanZ);",
    "  vec2 halfS = span * 0.5;",
    "  vec2 world0 = vec2(aSeed.x, aSeed.y) * span;",
    "  vec2 rel = mod(world0 - cameraPosition.xz + halfS, span) - halfS;",
    "  vec3 p = vec3(cameraPosition.x + rel.x, uBot + 0.02, cameraPosition.z + rel.y);",
    "  " + __bus.lotKeepGlsl("p.xz"),
    "  float inBox = smoothstep(uSplashBox.x, uSplashBox.x + 0.35, p.x) * (1.0 - smoothstep(uSplashBox.z - 0.35, uSplashBox.z, p.x))",
    "              * smoothstep(uSplashBox.y, uSplashBox.y + 0.35, p.z) * (1.0 - smoothstep(uSplashBox.w - 0.35, uSplashBox.w, p.z));",
    "  vLit = vec3(1.0);",
    "  if (uNight > 0.001) vLit = mix(vec3(1.0), lampLit(p), uNight);",
    "  float s = (0.032 + vT * 0.085) * (0.6 + aSeed.w * 0.4);",
    "  vec3 toC = cameraPosition - p;",
    "  float dc = length(toC);",
    "  vec3 toCn = toC / max(dc, 0.001);",
    "  vec3 rt = cross(vec3(0.0, 1.0, 0.0), toCn);",
    "  float rtL = length(rt);",
    "  rt = rtL < 0.001 ? vec3(1.0, 0.0, 0.0) : rt / rtL;",
    "  vec3 upv = cross(toCn, rt);",
    "  vec3 groundFwd = cross(rt, vec3(0.0, 1.0, 0.0));",
    "  vec3 axis = normalize(mix(groundFwd, upv, 0.62));",
    "  vC = position.xy * 2.0;",
    "  vec3 q = p + rt * vC.x * s + axis * (vC.y * s * 0.72 + s * 0.22);",
    "  float edge = (1.0 - smoothstep(halfS.x * 0.82, halfS.x, abs(rel.x))) * (1.0 - smoothstep(halfS.y * 0.82, halfS.y, abs(rel.y)));",
    "  vFade = edge * smoothstep(0.35, 1.15, dc) * lotKeep * inBox;",
    "  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);",
    "}"
  ].join("\n"),
  fragmentShader: [
    "varying vec2 vC;",
    "varying float vT;",
    "varying float vFade;",
    "varying vec3 vLit;",
    "uniform vec3 uSplashCol;",
    "uniform float uSplash;",
    "uniform float uNight;",
    "void main() {",
    "  float r = length(vC);",
    "  if (r > 1.0) discard;",
    "  float ring = smoothstep(0.45, 0.82, r) * smoothstep(1.0, 0.82, r);",
    "  float core = (1.0 - smoothstep(0.0, 0.35, r)) * 0.5;",
    "  float a = (ring + core) * (1.0 - vT) * (1.0 - vT) * vFade * uSplash;",
    "  if (a < 0.015) discard;",
    "  float gain = mix(0.34, 0.13, uNight);",
    "  gl_FragColor = vec4(uSplashCol * min(vLit, vec3(1.2)) * a * gain, 1.0);",
    "  #include <encodings_fragment>",
    "}"
  ].join("\n")
}));
splash.frustumCulled = false;
splash.renderOrder = 4;
splash.visible = false;
vfx.add(splash);
      },
      // Stage 1
      () => {
drips = [];
// Eave water, sized like the hanging drips at rainy-711: a bead about
// 2cm by 8mm, and a falling streak that stays under a centimetre wide.
// Batched into one instanced draw call with GPU kinematics and frustum culling.
dripOpacity = { value: 0 };
dripTime = { value: 0 };
dripColor = { value: new THREE.Color(0x7d909c) };
dripBaseGeo = new THREE.PlaneBufferGeometry(1, 1);
dripInstGeo = new THREE.InstancedBufferGeometry();
dripInstGeo.index = dripBaseGeo.index;
dripInstGeo.setAttribute("position", dripBaseGeo.attributes.position);
(function buildDripField() {
  const clusters = [[138.75, 50], [138.75, 66], [104.25, 101], [57.75, 86], [180.75, 74]];
  const arr = new Float32Array(clusters.length * 5 * 4);
  let n = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  // Seat each eave drip cluster against an actual adjacent building facade/canopy lip instead of mid-alley air.
  for (let c = 0; c < clusters.length; c++) {
    const x = clusters[c][0], z = clusters[c][1];
    const wallSeat = __bus.mountFitting(x, 6.9, z);
    const bx = wallSeat ? (wallSeat.x + (wallSeat.x - wallSeat.bx) * 4.5) : x;
    const bz = wallSeat ? (wallSeat.z + (wallSeat.z - wallSeat.bz) * 4.5) : z;
    const by = wallSeat ? wallSeat.y : 6.9;
    const alongZ = wallSeat ? wallSeat.alongZ : false;
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * 0.18;
      const dx = alongZ ? bx : bx + off;
      const dz = alongZ ? bz + off : bz;
      const az = __bus.anchorNear(dx, dz);
      const sqZ = az == null ? dz : az;
      const lx = dx + SHEAR_K * (sqZ - dz);
      const o = n * 4;
      arr[o] = lx;
      arr[o + 1] = by;
      arr[o + 2] = dz;
      arr[o + 3] = i * 0.46;
      n++;
      if (lx < minX) minX = lx;
      if (lx > maxX) maxX = lx;
      if (by - 0.8 < minY) minY = by - 0.8;
      if (by > maxY) maxY = by;
      if (dz < minZ) minZ = dz;
      if (dz > maxZ) maxZ = dz;
    }
  }
  dripInstGeo.setAttribute("aDrip", new THREE.InstancedBufferAttribute(arr, 4));
  dripInstGeo.instanceCount = n;
  const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
  let maxR2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = arr[i * 4] - cx, dy = arr[i * 4 + 1] - cy, dz = arr[i * 4 + 2] - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > maxR2) maxR2 = d2;
  }
  dripInstGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(maxR2) + 1.5);
})();
dripMesh = new THREE.Mesh(dripInstGeo, new THREE.ShaderMaterial({
  uniforms: {
    uDripTime: dripTime,
    uOpacity: dripOpacity,
    uColor: dripColor,
    uNight: rainUniforms.uNight,
    uLampPos: rainUniforms.uLampPos,
    uLampCol: rainUniforms.uLampCol
  },
  transparent: true,
  depthWrite: false,
  depthTest: true,
  side: THREE.DoubleSide,
  toneMapped: false,
  fog: false,
  vertexShader: [
    "attribute vec4 aDrip;",
    "varying vec2 vC;",
    "varying vec3 vLit;",
    "varying float vBead;",
    "varying float vFade;",
    "uniform float uDripTime;",
    LAMP_LIT,
    "void main() {",
    "  float u = mod(uDripTime + aDrip.w, 2.05) / 2.05;",
    "  float w, h, fade, bead;",
    "  vec3 localP;",
    "  if (u < 0.56) {",
    "    float f = u / 0.56;",
    "    float accel = f * f;",
    "    float drop = accel * 0.62;",
    "    h = 0.02 + accel * 0.07;",
    "    w = 0.0048;",
    "    fade = f > 0.88 ? (1.0 - (f - 0.88) / 0.12) : 1.0;",
    "    bead = 0.0;",
    "    localP = vec3(aDrip.x + accel * 0.012, aDrip.y - drop - h * 0.5, aDrip.z);",
    "  } else {",
    "    float k = (u - 0.56) / 0.44;",
    "    float swell = 0.78 + 0.22 * sin(k * 1.5707963);",
    "    h = 0.024 * swell;",
    "    w = 0.008 * swell;",
    "    fade = 1.0;",
    "    bead = 1.0;",
    "    localP = vec3(aDrip.x, aDrip.y - h * 0.5, aDrip.z);",
    "  }",
    "  vec3 center = (modelMatrix * vec4(localP, 1.0)).xyz;",
    "  vec3 toC = cameraPosition - center;",
    "  vec3 rt = cross(vec3(0.0, 1.0, 0.0), toC);",
    "  float rtL = length(rt);",
    "  rt = rtL < 0.001 ? vec3(1.0, 0.0, 0.0) : rt / rtL;",
    "  vec3 q = center + rt * position.x * w + vec3(0.0, position.y * h, 0.0);",
    "  vC = position.xy;",
    "  vBead = bead;",
    "  vFade = fade;",
    "  vLit = vec3(1.0);",
    "  if (uNight > 0.001) vLit = mix(vec3(1.0), lampLit(center), uNight);",
    "  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);",
    "}"
  ].join("\n"),
  fragmentShader: [
    "varying vec2 vC;",
    "varying vec3 vLit;",
    "varying float vBead;",
    "varying float vFade;",
    "uniform float uOpacity;",
    "uniform vec3 uColor;",
    "void main() {",
    "  vec2 p = vC * 2.0;",
    "  float x = 1.0 - abs(p.x);",
    "  float down = clamp(0.5 - vC.y, 0.0, 1.0);",
    "  float streak = x * x * (0.22 + 0.78 * down);",
    "  float head = smoothstep(0.42, 0.0, vC.y + 0.5) * x;",
    "  streak = max(streak, head * 0.85);",
    "  float py = p.y + 0.1;",
    "  float pinch = mix(1.0, 0.62, smoothstep(-0.1, 0.85, py));",
    "  float body = length(vec2(p.x / pinch, py * 0.82));",
    "  float bead = smoothstep(1.02, 0.22, body);",
    "  float a = mix(streak * 0.45, bead * 0.72, vBead) * vFade * uOpacity;",
    "  if (a < 0.015) discard;",
    "  vec3 col = uColor * vLit;",
    "  float spec = smoothstep(0.16, 0.0, length(p - vec2(-0.16, 0.24)));",
    "  col = mix(col, vec3(0.92, 0.96, 1.0), spec * mix(0.55, 0.95, vBead));",
    "  gl_FragColor = vec4(col, min(a, 0.3));",
    "  #include <encodings_fragment>",
    "}"
  ].join("\n")
}));
dripMesh.userData = { keepShear: true, live: 1 };
dripMesh.renderOrder = 4;
dripMesh.frustumCulled = true;
dripMesh.visible = false;
vfx.add(dripMesh);
drips.push(dripMesh);
      },
      // Stage 2
      () => {
// The street opens on the clock of the device that loaded it. A hair is added
// so the fraction does not fall back across the hour label. The day and the
// sky still move on their own after that.
TOD_HOLD = { day: 0.54, sunset: 0.735, night: 0.90 };
OPEN_CLOCK = deviceClock();
weather = "rain";
// Weights ease from one sky to the next. A shower takes about half a minute
// on its own, and a chosen sky a little less, so the street does not jump.
WX_NAMES = ["clear", "haze", "rain", "market"];
WX_FADE = 34;
WX_FADE_USER = 12;
wxNow = { clear: 0, haze: 0, rain: 1, market: 0 };
wxFrom = { clear: 0, haze: 0, rain: 1, market: 0 };
wxGoal = { clear: 0, haze: 0, rain: 1, market: 0 };
wxLeft = "rain";
wxBlend = 1;
wxT0 = 0;
wxT1 = 0;
darkness = darknessOf(OPEN_CLOCK);
night = darkness > 0.55;
WX = {
  clear: {
    day:    { near: 360, far: 1200, sky: 0xc4d0d8, sun: 1.18, sunColor: 0xffe8c2, exp: 1.04, hemi: 0.58, hemiSky: 0xcad8e4, hemiGround: 0x3c3228, fill: 0.24, fillColor: 0x9eb8cc, ground: 0x221e1a },
    sunset: { near: 210, far: 920,  sky: 0xd8764c, sun: 1.06, sunColor: 0xff9248, exp: 1.08, hemi: 0.48, hemiSky: 0xe49870, hemiGround: 0x4c281c, fill: 0.30, fillColor: 0x7a8cb8, ground: 0x2e1e18 },
    night:  { near: 130, far: 760,  sky: 0x050912, sun: 0.14, sunColor: 0x88a8cc, exp: 0.96, hemi: 0.48, hemiSky: 0x304a66, hemiGround: 0x5c3622, fill: 0.22, fillColor: 0x7494b0, ground: 0x12161e }
  },
  haze: {
    day:    { near: 170, far: 820,  sky: 0x8e9ca6, sun: 0.68, sunColor: 0xe8e2d4, exp: 0.94, hemi: 0.48, hemiSky: 0xb6c4cc, hemiGround: 0x2e322e, fill: 0.20, fillColor: 0x9eb0bc, ground: 0x181a1c },
    sunset: { near: 145, far: 740,  sky: 0xb86e44, sun: 0.62, sunColor: 0xf08854, exp: 1.00, hemi: 0.42, hemiSky: 0xc8845c, hemiGround: 0x44281e, fill: 0.24, fillColor: 0x8890a8, ground: 0x261c16 },
    night:  { near: 110, far: 640,  sky: 0x070c14, sun: 0.12, sunColor: 0x88a2be, exp: 0.94, hemi: 0.46, hemiSky: 0x2c4256, hemiGround: 0x4c3222, fill: 0.20, fillColor: 0x728ca4, ground: 0x10141a }
  },
  rain: {
    day:    { near: 58,  far: 320,  sky: 0x788692, sun: 0.42, sunColor: 0xc2d0dc, exp: 0.96, hemi: 0.48, hemiSky: 0x92a4b0, hemiGround: 0x22201c, fill: 0.20, fillColor: 0x90a6b4, ground: 0x141414 },
    sunset: { near: 64,  far: 420,  sky: 0x524242, sun: 0.30, sunColor: 0xd09278, exp: 0.94, hemi: 0.40, hemiSky: 0x8a7878, hemiGround: 0x2c1e18, fill: 0.18, fillColor: 0x7c8ea0, ground: 0x1a1414 },
    night:  { near: 56,  far: 520,  sky: 0x04070e, sun: 0.08, sunColor: 0x7894b0, exp: 0.90, hemi: 0.42, hemiSky: 0x22384c, hemiGround: 0x382418, fill: 0.16, fillColor: 0x627c94, ground: 0x0e1014 }
  },
  market: {
    day:    { near: 82,  far: 440,  sky: 0x20141c, sun: 0.12, sunColor: 0xffb884, exp: 0.94, hemi: 0.30, hemiSky: 0x5e3428, hemiGround: 0x26140c, fill: 0.08, fillColor: 0xc87e4c, ground: 0x16100c },
    sunset: { near: 86,  far: 480,  sky: 0x361c16, sun: 0.24, sunColor: 0xff9258, exp: 1.02, hemi: 0.44, hemiSky: 0x824434, hemiGround: 0x642a18, fill: 0.26, fillColor: 0xff9c64, ground: 0x18100c },
    night:  { near: 88,  far: 500,  sky: 0x140d14, sun: 0.14, sunColor: 0xffa068, exp: 1.06, hemi: 0.54, hemiSky: 0x603830, hemiGround: 0x8a3a22, fill: 0.34, fillColor: 0xff8c48, ground: 0x120c0a }
  }
};
WX_COL = ["sky", "sunColor", "hemiSky", "hemiGround", "fillColor", "ground"];
Object.keys(WX).forEach(name => {
  ["day", "sunset", "night"].forEach(phase => {
    const src = WX[name][phase];
    src.cols = {};
    WX_COL.forEach(key => { src.cols[key] = new THREE.Color(src[key]); });
  });
});
skyCol = new THREE.Color();
fogCol = new THREE.Color();
sky = new THREE.Mesh(
  new THREE.SphereGeometry(1, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uClock: { value: OPEN_CLOCK },
      uDark: { value: darkness },
      uBowl: { value: nightBowlOf(OPEN_CLOCK) },
      uHaze: { value: 0 },
      uRain: { value: 1 },
      uMarket: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uBoltAz: { value: 0 },
      uBoltSeed: { value: 1 },
      uSunDir: { value: new THREE.Vector3(0.2, 0.55, 0.8).normalize() },
      uFog: { value: new THREE.Color(0x8b9094) },
      // Clip-to-world, so the sun and moon are discs instead of one sky facet.
      uInvVP: { value: new THREE.Matrix4() },
      uView: { value: new THREE.Vector2(1, 1) }
    },
    vertexShader: [
      "varying vec3 vDir;",
      "void main() {",
      "  vDir = position;",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}"
    ].join("\n"),
    fragmentShader: [
      "varying vec3 vDir;",
      "uniform float uClock;",
      "uniform float uDark;",
      "uniform float uBowl;",
      "uniform float uHaze;",
      "uniform float uRain;",
      "uniform float uMarket;",
      "uniform float uTime;",
      "uniform float uFlash;",
      "uniform float uBoltAz;",
      "uniform float uBoltSeed;",
      "uniform vec3 uSunDir;",
      "uniform vec3 uFog;",
      "uniform mat4 uInvVP;",
      "uniform vec2 uView;",
    "float hash(vec2 p) {",
    "  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);",
    "}",
    "float cloudBand(float az, float up) {",
    "  vec2 cuv = vec2(az * 3.4 + uTime * 0.02, up * 9.0);",
    "  cuv.x += sin(up * 16.0 + uTime * 0.012) * 0.4;",
    "  return sin(cuv.x) * 0.62 + sin(cuv.x * 2.05 + cuv.y * 1.3) * 0.38;",
    "}",
      "void main() {",
      "  vec2 ndc = gl_FragCoord.xy / uView * 2.0 - 1.0;",
      "  vec4 skyWorld = uInvVP * vec4(ndc, 1.0, 1.0);",
      "  vec3 dir = normalize(skyWorld.xyz / skyWorld.w - cameraPosition);",
      "  dir = mix(dir, normalize(vDir), step(uView.x * uView.y, 1.0));",
      "  float up = clamp(dir.y, 0.0, 1.0);",
      "  float dawn = smoothstep(0.167, 0.28, uClock) * (1.0 - smoothstep(0.32, 0.46, uClock));",
      "  float dusk = smoothstep(0.64, 0.72, uClock) * (1.0 - smoothstep(0.76, 0.833, uClock));",
      "  float afternoon = smoothstep(0.52, 0.66, uClock) * (1.0 - smoothstep(0.70, 0.80, uClock));",
      "  vec3 zenith = mix(vec3(0.20, 0.40, 0.66), vec3(0.012, 0.018, 0.042), uDark);",
      "  vec3 horiz = mix(vec3(0.78, 0.84, 0.90), vec3(0.028, 0.034, 0.052), uDark);",
      "  float dry = (1.0 - uRain) * (1.0 - uHaze * 0.35);",
      "  zenith = mix(zenith, vec3(0.25, 0.34, 0.52), dawn * dry);",
      "  horiz = mix(horiz, vec3(0.95, 0.52, 0.28), dawn * dry);",
      "  zenith = mix(zenith, vec3(0.16, 0.16, 0.32), dusk * dry);",
      "  horiz = mix(horiz, vec3(0.82, 0.34, 0.16), dusk * dry);",
      "  horiz = mix(horiz, vec3(0.86, 0.70, 0.50), afternoon * (1.0 - uRain) * (1.0 - uHaze) * 0.45);",
      "  zenith = mix(zenith, mix(vec3(0.42, 0.50, 0.58), vec3(0.020, 0.028, 0.040), uDark), uHaze);",
      "  horiz = mix(horiz, mix(vec3(0.62, 0.68, 0.74), vec3(0.040, 0.048, 0.058), uDark), uHaze);",
      "  vec3 rainZ = mix(vec3(0.13, 0.16, 0.20), vec3(0.012, 0.016, 0.03), uDark);",
      "  vec3 rainH = mix(vec3(0.34, 0.38, 0.42), vec3(0.018, 0.024, 0.040), uDark);",
      "  zenith = mix(zenith, rainZ, uRain);",
      "  horiz = mix(horiz, rainH, uRain);",
      "  horiz = mix(horiz, vec3(0.62, 0.24, 0.10), uMarket);",
      "  zenith = mix(zenith, vec3(0.03, 0.015, 0.035), uMarket);",
      "  zenith = mix(zenith, zenith * vec3(0.34, 0.32, 0.40), uBowl);",
      "  horiz = mix(horiz, horiz * vec3(0.55, 0.52, 0.60), uBowl);",
      "  float reach = mix(0.08, 0.42, clamp(uHaze * 0.9 + uRain * 0.35, 0.0, 1.0));",
      "  reach = mix(reach, 0.2, uRain * (1.0 - uDark));",
      "  vec3 col = mix(horiz, zenith, smoothstep(0.0, reach, up));",
      "  vec3 sunDir = normalize(uSunDir);",
      "  float overcast = pow(max(dot(dir, sunDir), 0.0), 7.0) * smoothstep(0.04, 0.42, up) * (1.0 - uDark) * uRain;",
      "  col += vec3(0.78, 0.84, 0.90) * overcast * 0.7;",
      "  float streetGlow = pow(1.0 - up, 7.0) * uDark * uMarket;",
      "  col += vec3(0.50, 0.20, 0.07) * streetGlow * 0.04;",
      "  float sunDot = dot(dir, sunDir);",
      "  float sunVis = smoothstep(-0.02, 0.16, sunDir.y) * (1.0 - uRain) * (1.0 - uMarket * 0.8);",
      "  vec3 sunCol = mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.48, 0.18), smoothstep(0.45, 0.02, sunDir.y));",
      "  sunCol = mix(sunCol, vec3(0.92, 0.94, 0.96), uHaze);",
      "  float halo = pow(max(sunDot, 0.0), mix(14.0, 4.0, uHaze)) * sunVis;",
      "  col += sunCol * halo * mix(0.5, 0.18, uHaze);",
      "  col += sunCol * pow(max(sunDot, 0.0), 1.6) * 0.05 * sunVis * (1.0 - uHaze * 0.65);",
      "  col = mix(col, sunCol, smoothstep(0.9972, 0.9992, sunDot) * sunVis * mix(0.92, 0.4, uHaze));",
      "  float cloudAmt = (1.0 - smoothstep(0.25, 0.8, uDark)) * (1.0 - uMarket) * mix(0.22, 0.94, uHaze) * (1.0 - uRain * mix(0.12, 0.4, uDark));",
    "  float azim = atan(dir.x, dir.z);",
    "  float bands = cloudBand(azim, up);",
    "  float seam = smoothstep(2.6, 3.14159265, abs(azim));",
    "  bands = mix(bands, cloudBand(azim > 0.0 ? azim - 6.2831853 : azim + 6.2831853, up), seam * 0.5);",
      "  float cloud = smoothstep(0.34, 0.7, bands * 0.5 + 0.5);",
      "  cloud = mix(cloud, smoothstep(0.16, 0.52, bands * 0.5 + 0.5), uHaze);",
      "  cloud = mix(cloud, smoothstep(0.5, 0.78, bands * 0.5 + 0.5), uRain * (1.0 - uDark));",
      "  vec3 cloudCol = mix(vec3(0.58, 0.66, 0.76), vec3(0.97, 0.97, 0.98), smoothstep(0.4, 0.82, bands * 0.5 + 0.5));",
      "  cloudCol = mix(cloudCol, sunCol, clamp(halo, 0.0, 1.0) * 0.3);",
      "  cloudCol = mix(cloudCol, mix(vec3(0.48, 0.53, 0.58), vec3(0.36, 0.40, 0.44), uDark), uRain);",
      "  cloudCol = mix(cloudCol, vec3(0.62, 0.66, 0.70), uHaze);",
      "  col = mix(col, cloudCol, cloud * cloudAmt);",
      "  float nightSky = smoothstep(0.38, 0.72, uDark) * (1.0 - smoothstep(0.15, 0.55, uRain));",
      "  if (nightSky > 0.004) {",
      "    float starMask = (1.0 - uMarket * 0.65) * (1.0 - uHaze * 0.75) * smoothstep(0.02, 0.1, up) * nightSky;",
      "    vec2 starGrid = dir.xz * 34.0 + vec2(dir.y, dir.x) * 18.0;",
      "    vec2 cell = floor(starGrid);",
      "    vec2 starF = fract(starGrid) - 0.5;",
      "    float star = step(0.997, hash(cell)) * starMask;",
      "    float starPoint = smoothstep(0.07, 0.0, length(starF));",
      "    col += star * starPoint * (0.55 + 0.7 * hash(cell + 2.0));",
      "    vec3 moonDir = normalize(vec3(-sunDir.x, 0.28, -sunDir.z));",
      "    float moonVis = smoothstep(0.1, -0.05, sunDir.y) * (1.0 - uMarket) * (1.0 - uHaze * 0.55) * nightSky;",
      "    col = mix(col, vec3(0.78, 0.82, 0.88), smoothstep(0.9984, 0.9995, dot(dir, moonDir)) * moonVis);",
      "  }",
      "  float az = atan(dir.x, dir.z);",
      "  float daz = abs(az - uBoltAz);",
      "  daz = min(daz, 6.2831853 - daz);",
      "  float band = floor(up * 26.0);",
      "  float jag = (hash(vec2(band, uBoltSeed)) - 0.5) * 0.15;",
      "  jag = mix(jag, (hash(vec2(band + 1.0, uBoltSeed)) - 0.5) * 0.15, fract(up * 26.0));",
      "  float fork = step(0.42, up) * step(up, 0.78) * (hash(vec2(uBoltSeed, 3.0)) - 0.35) * 0.22;",
      "  float line = min(abs(daz - jag), abs(daz - jag - fork));",
      "  float span = smoothstep(0.06, 0.2, up) * smoothstep(0.97, 0.58, up);",
      "  float bolt = (smoothstep(0.018, 0.0, line) + smoothstep(0.08, 0.0, line) * 0.4) * span;",
      "  float sheet = exp(-daz * daz * 8.0) * smoothstep(0.0, 0.22, up);",
      "  col = mix(col, vec3(0.80, 0.86, 0.98), clamp(uFlash * (0.28 + sheet * 0.7), 0.0, 0.88));",
      "  col += vec3(0.86, 0.92, 1.0) * uFlash * bolt;",
      "  float hem = smoothstep(0.0, mix(0.02, 0.08, max(uHaze, uRain)), up);",
      "  col = mix(uFog, col, hem);",
      "  gl_FragColor = vec4(col, 1.0);",
      "  #include <tonemapping_fragment>",
      "  #include <encodings_fragment>",
      "}"
    ].join("\n")
  })
);
sky.scale.setScalar(2200);
sky.frustumCulled = false;
sky.layers.set(2);
sky.renderOrder = -1;
sky.name = "sky";
scene.add(sky);
mixA = new THREE.Color();
mixB = new THREE.Color();
wxTmp = new THREE.Color();
wxAcc = new THREE.Color();
PHASES = ["day", "sunset", "night"];
phaseTmp = new THREE.Color();
TOD_BANDS = [
  { h: 0, key: "deepNight" },
  { h: 4.5, key: "earlyMorning" },
  { h: 7, key: "morning" },
  { h: 11, key: "noon" },
  { h: 13.5, key: "afternoon" },
  { h: 17, key: "dusk" },
  { h: 18.5, key: "evening" },
  { h: 20, key: "night" },
  { h: 23.5, key: "deepNight" }
];
WHEN_LABELS = {
  zh: {
    earlyMorning: "天光",
    morning: "朝早",
    noon: "中午",
    afternoon: "下晝",
    dusk: "黃昏",
    evening: "挨晚",
    night: "夜晚",
    deepNight: "半夜"
  },
  en: {
    earlyMorning: "Early Morning",
    morning: "Morning",
    noon: "Noon",
    afternoon: "Afternoon",
    dusk: "Dusk",
    evening: "Evening",
    night: "Night",
    deepNight: "Late Night"
  },
  ja: {
    earlyMorning: "早朝",
    morning: "朝",
    noon: "昼",
    afternoon: "午後",
    dusk: "黄昏",
    evening: "夕方",
    night: "夜",
    deepNight: "深夜"
  }
};
sunAim = new THREE.Vector3();
sunLit = new THREE.Vector3();
sunHorizonFade = 1;
shadowRight = new THREE.Vector3();
shadowUp = new THREE.Vector3();
shadowWorldUp = new THREE.Vector3(0, 1, 0);
shadowSnapped = new THREE.Vector3();
walkShadow = {
  cx: SITE_W / 2 + SHEAR * 0.5, cy: 12, cz: SITE_D / 2,
  halfW: 210, halfH: 170,
  lastX: SITE_W / 2, lastZ: SITE_D / 2, lastW: 210
};
stepSky.origin = OPEN_CLOCK;
// Midnight to midnight, in real seconds.
stepSky.day = 120;
stepSky.clock = OPEN_CLOCK;
todLock = null;
wxLock = false;
// Half the showers carry a storm. A dry spell, and the next rain, roll again.
storm = { on: false, rolled: false, armed: false, next: 0, t0: -20, far: true, az: 0, seed: 1, k: 0, exp: null, lit: false };
paintClock.ready = true;
openOnDevice();
bindAirControls();
      },
      // Stage 3
      () => {

// A short-hump 1980s widebody on the eastbound Kai Tak pass. It is a child of
// the scene, not of city: the city matrix shears the lot, and this track is
// straight in world space. userData.live keeps a later static pack off it.
airliner = (function buildWidebody() {
  const paintMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.47, metalness: 0.08, side: THREE.DoubleSide
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xc5cbcf, roughness: 0.34, metalness: 0.64, side: THREE.DoubleSide
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x16171a, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x14181e, roughness: 0.16, metalness: 0.48, side: THREE.DoubleSide
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x3a342c, emissive: 0xffd7ad, emissiveIntensity: 0.08,
    roughness: 0.42, metalness: 0.08, side: THREE.DoubleSide
  });
  paintMat.userData.streetGrade = metalMat.userData.streetGrade = rubberMat.userData.streetGrade = "ride";
  glassMat.userData.streetGrade = cabinMat.userData.streetGrade = "glass";
  function Builder() { this.p = []; this.c = []; this.i = []; }
  Builder.prototype.v = function (x, y, z, col) {
    const n = this.p.length / 3;
    this.p.push(x, y, z);
    this.c.push(col[0], col[1], col[2]);
    return n;
  };
  Builder.prototype.tri = function (a, b, c) { this.i.push(a, b, c); };
  Builder.prototype.mesh = function (mat, colored) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    if (colored) g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(new THREE.Uint32BufferAttribute(this.i, 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  };
  const paint = new Builder();
  const metal = new Builder();
  const rubber = new Builder();
  const glass = new Builder();
  const cabin = new Builder();
  const WHITE = [0.94, 0.92, 0.87];
  const BELLY = [0.70, 0.73, 0.75];
  const GREEN = [0.075, 0.26, 0.175];
  const GOLD = [0.79, 0.62, 0.30];
  const WTOP = [0.78, 0.80, 0.83];
  const WBOT = [0.62, 0.65, 0.68];
  const METAL = [0.68, 0.71, 0.74];
  const INLET = [0.16, 0.18, 0.20];
  const EXH = [0.42, 0.36, 0.32];
  const DARK = [0.10, 0.11, 0.12];
  const GAP = [0.18, 0.19, 0.20];
  const NOSE = 33.8, TAIL = -36.4, FLEN = NOSE - TAIL;
  function keys(pairs, s) {
    if (s <= pairs[0][0]) return pairs[0][1];
    for (let k = 1; k < pairs.length; k++) {
      if (s <= pairs[k][0]) {
        const a = pairs[k - 1], b = pairs[k];
        let t = (s - a[0]) / (b[0] - a[0]);
        t = t * t * (3 - 2 * t);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return pairs[pairs.length - 1][1];
  }
  const RAD = [[0, 0.015], [0.01, 0.38], [0.028, 1.12], [0.05, 1.95], [0.085, 2.72], [0.13, 3.15], [0.19, 3.26], [0.8, 3.26], [0.9, 2.28], [0.962, 0.82], [1, 0.02]];
  const HUMP = [[0, 0], [0.048, 0], [0.072, 0.42], [0.105, 1.32], [0.145, 1.66], [0.30, 1.62], [0.332, 0.78], [0.368, 0.08], [0.40, 0], [1, 0]];
  function section(x, th) {
    const s = (NOSE - x) / FLEN;
    const ry = keys(RAD, s);
    const rz = ry * 1.012;
    const hump = keys(HUMP, s);
    const c = Math.cos(th), sn = Math.sin(th);
    let y = ry * c;
    if (c > 0) y += hump * Math.pow(c, 0.5);
    return { x: x, y: y, z: rz * sn, s: s, ry: ry, hump: hump };
  }
  const NS = 96, NR = 56;
  const fuse = [];
  for (let i = 0; i < NS; i++) {
    const u = i / (NS - 1);
    const s = u < 0.5 ? 0.5 * Math.pow(u * 2, 0.75) : 1 - 0.5 * Math.pow((1 - u) * 2, 0.58);
    const x = NOSE - s * FLEN;
    const ring = [];
    for (let j = 0; j < NR; j++) ring.push(section(x, (j / NR) * Math.PI * 2));
    fuse.push(ring);
  }
  function fuseColor(th, s, i) {
    const h = (Math.cos(th) + 1) * 0.5;
    let col = WHITE;
    if (h < 0.40) col = BELLY;
    else if (h < 0.48) {
      const t = (h - 0.40) / 0.08;
      col = [
        BELLY[0] + (WHITE[0] - BELLY[0]) * t,
        BELLY[1] + (WHITE[1] - BELLY[1]) * t,
        BELLY[2] + (WHITE[2] - BELLY[2]) * t
      ];
    }
    if (s < 0.032) {
      const t = 1 - s / 0.032;
      col = [col[0] * (1 - t) + 0.78 * t, col[1] * (1 - t) + 0.80 * t, col[2] * (1 - t) + 0.82 * t];
    }
    if (Math.cos(th) < -0.82) col = [col[0] * 0.92, col[1] * 0.92, col[2] * 0.92];
    return col;
  }
  const fidx = [];
  for (let i = 0; i < NS; i++) {
    const row = [];
    const s = fuse[i][0].s;
    for (let j = 0; j < NR; j++) {
      const q = fuse[i][j];
      row.push(paint.v(q.x, q.y, q.z, fuseColor((j / NR) * Math.PI * 2, s, i)));
    }
    fidx.push(row);
  }
  for (let i = 0; i < NS - 1; i++) {
    for (let j = 0; j < NR; j++) {
      const j2 = (j + 1) % NR;
      const a = fidx[i][j], b = fidx[i][j2], c = fidx[i + 1][j], d = fidx[i + 1][j2];
      paint.tri(a, b, d);
      paint.tri(a, d, c);
    }
  }
  function ribbon(th, halfW, s0, s1, col) {
    const STEPS = 56;
    const rowA = [], rowB = [];
    for (let i = 0; i <= STEPS; i++) {
      const s = s0 + (s1 - s0) * (i / STEPS);
      const x = NOSE - s * FLEN;
      const a = section(x, th);
      const radial = Math.max(0.45, Math.hypot(a.y, a.z));
      const dth = halfW / radial;
      const p0 = section(x, th - dth);
      const p1 = section(x, th + dth);
      const ahead = section(x + 0.4, th);
      const tx = ahead.x - a.x, ty = ahead.y - a.y, tz = ahead.z - a.z;
      const vx = p1.x - p0.x, vy = p1.y - p0.y, vz = p1.z - p0.z;
      let nx = ty * vz - tz * vy, ny = tz * vx - tx * vz, nz = tx * vy - ty * vx;
      if (ny * a.y + nz * a.z < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const nl = Math.hypot(nx, ny, nz) || 1;
      const lift = 0.05;
      nx = nx / nl * lift; ny = ny / nl * lift; nz = nz / nl * lift;
      rowA.push(paint.v(p0.x + nx, p0.y + ny, p0.z + nz, col));
      rowB.push(paint.v(p1.x + nx, p1.y + ny, p1.z + nz, col));
    }
    for (let i = 0; i < STEPS; i++) {
      paint.tri(rowA[i], rowB[i], rowB[i + 1]);
      paint.tri(rowA[i], rowB[i + 1], rowA[i + 1]);
    }
  }
  [-1, 1].forEach(side => {
    ribbon(side * 1.22, 0.50, 0.095, 0.345, GREEN);
    ribbon(side * 1.22, 0.50, 0.595, 0.915, GREEN);
    ribbon(side * 1.055, 0.05, 0.095, 0.345, GOLD);
    ribbon(side * 1.055, 0.05, 0.595, 0.915, GOLD);
  });
  function addPane(target, x, th, halfLen, halfArc, col) {
    const c0 = section(x, th);
    const cx = section(x + 0.45, th);
    const ct = section(x, th + (th < 0 ? -0.12 : 0.12));
    let ux = cx.x - c0.x, uy = cx.y - c0.y, uz = cx.z - c0.z;
    let vx = ct.x - c0.x, vy = ct.y - c0.y, vz = ct.z - c0.z;
    const ul = Math.hypot(ux, uy, uz) || 1;
    const vl = Math.hypot(vx, vy, vz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    vx /= vl; vy /= vl; vz /= vl;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (ny * c0.y + nz * c0.z < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const px = c0.x + nx * 0.045, py = c0.y + ny * 0.045, pz = c0.z + nz * 0.045;
    const a = target.v(px - ux * halfLen - vx * halfArc, py - uy * halfLen - vy * halfArc, pz - uz * halfLen - vz * halfArc, col);
    const b = target.v(px + ux * halfLen - vx * halfArc, py + uy * halfLen - vy * halfArc, pz + uz * halfLen - vz * halfArc, col);
    const d = target.v(px + ux * halfLen + vx * halfArc, py + uy * halfLen + vy * halfArc, pz + uz * halfLen + vz * halfArc, col);
    const e = target.v(px - ux * halfLen + vx * halfArc, py - uy * halfLen + vy * halfArc, pz - uz * halfLen + vz * halfArc, col);
    target.tri(a, b, d);
    target.tri(a, d, e);
  }
  for (let s = 0.115; s <= 0.86; s += 0.0165) {
    const x = NOSE - s * FLEN;
    [-1, 1].forEach(side => {
      const lit = ((Math.round(s * 380) + (side > 0 ? 3 : 0)) % 5) < 2;
      addPane(lit ? cabin : glass, x, side * 0.90, 0.30, 0.30, DARK);
    });
  }
  for (let s = 0.125; s <= 0.295; s += 0.0185) {
    const x = NOSE - s * FLEN;
    [-1, 1].forEach(side => {
      const lit = ((Math.round(s * 260) + 1) % 4) < 2;
      addPane(lit ? cabin : glass, x, side * 0.46, 0.24, 0.20, DARK);
    });
  }
  [-1, 1].forEach(side => {
    [0.155, 0.255, 0.50, 0.72].forEach(s => {
      addPane(glass, NOSE - s * FLEN, side * 0.86, 0.38, 0.46, DARK);
    });
  });
  addPane(glass, NOSE - 0.20 * FLEN, 0.40, 0.38, 0.62, DARK);
  [-0.62, -0.22, 0.22, 0.62].forEach(th => {
    addPane(glass, NOSE - 0.058 * FLEN, th, 0.62, 0.34, DARK);
  });
  [-0.30, 0.30].forEach(th => {
    addPane(glass, NOSE - 0.046 * FLEN, th, 0.20, 0.13, DARK);
  });
  function spindle(target, x0, y0, z0, x1, y1, z1, radAt, steps, seg, col) {
    const ax = x1 - x0, ay = y1 - y0, az = z1 - z0;
    const len = Math.hypot(ax, ay, az) || 1;
    const dx = ax / len, dy = ay / len, dz = az / len;
    let wx = 0, wy = 1, wz = 0;
    if (Math.abs(dy) > 0.85) { wx = 1; wy = 0; wz = 0; }
    let px = dy * wz - dz * wy, py = dz * wx - dx * wz, pz = dx * wy - dy * wx;
    let pl = Math.hypot(px, py, pz) || 1;
    px /= pl; py /= pl; pz /= pl;
    let qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px;
    const ql = Math.hypot(qx, qy, qz) || 1;
    qx /= ql; qy /= ql; qz /= ql;
    const rings = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = radAt(t);
      const x = x0 + ax * t, y = y0 + ay * t, z = z0 + az * t;
      const ring = [];
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const c = Math.cos(a), sn = Math.sin(a);
        ring.push(target.v(
          x + (px * c + qx * sn) * r,
          y + (py * c + qy * sn) * r,
          z + (pz * c + qz * sn) * r,
          col
        ));
      }
      rings.push(ring);
    }
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < seg; k++) {
        const k2 = (k + 1) % seg;
        target.tri(rings[i][k], rings[i][k2], rings[i + 1][k2]);
        target.tri(rings[i][k], rings[i + 1][k2], rings[i + 1][k]);
      }
    }
    function cap(ring, x, y, z, flip) {
      const c = target.v(x, y, z, col);
      for (let k = 0; k < seg; k++) {
        const k2 = (k + 1) % seg;
        if (flip) target.tri(c, ring[k2], ring[k]);
        else target.tri(c, ring[k], ring[k2]);
      }
    }
    cap(rings[0], x0, y0, z0, true);
    cap(rings[steps], x1, y1, z1, false);
  }
  function cyl(target, x0, y0, z0, x1, y1, z1, r0, r1, seg, col) {
    spindle(target, x0, y0, z0, x1, y1, z1, t => r0 + (r1 - r0) * t, 1, seg, col);
  }
  const SPAN = 27.6;
  const SWEEP = Math.tan(37.5 * Math.PI / 180);
  const DIH = Math.tan(7 * Math.PI / 180);
  function wingFrame(side, spanT, chordT) {
    const d = spanT * SPAN;
    const chord = 15.2 + (3.42 - 15.2) * spanT;
    const xLE = 7.6 - d * SWEEP;
    const c = Math.max(chordT, 0.0006);
    const x = xLE - c * chord;
    const z = side * (2.15 + d);
    const baseY = -0.42 + d * DIH;
    const thick = 0.132 * (1 - 0.34 * spanT);
    const poly = 0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1015 * c * c * c * c;
    const yt = (thick / 0.2) * poly * chord;
    const cam = 0.02 * Math.sin(Math.PI * Math.min(c, 1)) * chord;
    return { x: x, y: baseY + cam, z: z, yt: yt, xLE: xLE, chord: chord, d: d, baseY: baseY };
  }
  function bendFlap(frame, spanT, chordT, x, y) {
    const hingeC = 0.70;
    if (spanT < 0.64 && chordT > hingeC) {
      const h = wingFrame(frame.side, spanT, hingeC);
      const ang = 24 * Math.PI / 180;
      const co = Math.cos(ang), sn = Math.sin(ang);
      const dx = x - h.x, dy = y - h.y;
      return { x: h.x + dx * co - dy * sn, y: h.y + dx * sn + dy * co };
    }
    if (spanT > 0.06 && spanT < 0.74 && chordT < 0.13) {
      const h = wingFrame(frame.side, spanT, 0.13);
      const ang = -16 * Math.PI / 180;
      const co = Math.cos(ang), sn = Math.sin(ang);
      const dx = x - h.x, dy = y - h.y;
      return { x: h.x + dx * co - dy * sn, y: h.y + dx * sn + dy * co };
    }
    return { x: x, y: y };
  }
  function wingColor(spanT, chordT, top) {
    let col = top ? WTOP : WBOT;
    if (chordT < 0.045) col = [0.55, 0.58, 0.62];
    if (Math.abs(chordT - 0.70) < 0.012 || Math.abs(chordT - 0.13) < 0.01) col = GAP;
    if (spanT > 0.74 && Math.abs(chordT - 0.78) < 0.012) col = GAP;
    return col;
  }
  const chordRows = [];
  for (let j = 0; j <= 8; j++) chordRows.push(Math.pow(j / 8, 1.45) * 0.13);
  for (let j = 1; j <= 12; j++) chordRows.push(0.13 + (0.70 - 0.13) * (j / 12));
  for (let j = 1; j <= 8; j++) chordRows.push(0.70 + 0.30 * (j / 8));
  [-1, 1].forEach(side => {
    const NI = 30;
    const grid = [];
    for (let i = 0; i <= NI; i++) {
      const spanT = i / NI;
      const row = [];
      for (let j = 0; j < chordRows.length; j++) {
        const chordT = chordRows[j];
        const f = wingFrame(side, spanT, chordT);
        f.side = side;
        const pair = [];
        [1, -1].forEach(surf => {
          let x = f.x, y = f.y + surf * f.yt;
          const b = bendFlap(f, spanT, chordT, x, y);
          pair.push(paint.v(b.x, b.y, f.z, wingColor(spanT, chordT, surf > 0)));
        });
        row.push(pair);
      }
      grid.push(row);
    }
    for (let i = 0; i < NI; i++) {
      for (let j = 0; j < chordRows.length - 1; j++) {
        [0, 1].forEach(s => {
          const a = grid[i][j][s], b = grid[i][j + 1][s], c = grid[i + 1][j][s], d = grid[i + 1][j + 1][s];
          if (s === 0) { paint.tri(a, d, b); paint.tri(a, c, d); }
          else { paint.tri(a, b, d); paint.tri(a, d, c); }
        });
      }
    }
    const tip = grid[NI];
    for (let j = 0; j < chordRows.length - 1; j++) {
      paint.tri(tip[j][0], tip[j][1], tip[j + 1][1]);
      paint.tri(tip[j][0], tip[j + 1][1], tip[j + 1][0]);
    }
  });
  function canoe(side, spanT) {
    const h = wingFrame(side, spanT, 0.62);
    h.side = side;
    const te = wingFrame(side, spanT, 1);
    const start = { x: h.x, y: h.y - h.yt - 0.08, z: h.z };
    let ex = te.x, ey = te.y - te.yt;
    const bent = bendFlap(h, spanT, 1, ex, ey);
    const end = { x: bent.x - 0.9, y: bent.y - 0.12, z: h.z };
    const scale = 0.46 * (1 - spanT * 0.4);
    spindle(paint, start.x, start.y, start.z, end.x, end.y, end.z, t => {
      return Math.sin(Math.PI * Math.pow(t, 0.72)) * scale * (1 - t * 0.25);
    }, 14, 12, spanT % 0.2 < 0.1 ? WBOT : [0.58, 0.60, 0.63]);
  }
  [-1, 1].forEach(side => {
    [0.16, 0.30, 0.44, 0.56].forEach(spanT => canoe(side, spanT));
  });
  function nacelle(cx, cy, cz) {
    const len = 6.85, steps = 30, seg = 24;
    const rings = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = cx + len * 0.52 - t * len;
      let r = 1.15;
      if (t < 0.05) r = 1.12 + 0.30 * (t / 0.05);
      else if (t < 0.11) r = 1.42 - 0.26 * ((t - 0.05) / 0.06);
      else if (t < 0.74) r = 1.16 - 0.05 * ((t - 0.11) / 0.63);
      else if (t < 0.86) r = 1.11 + 0.10 * ((t - 0.74) / 0.12);
      else r = 1.21 - 0.34 * ((t - 0.86) / 0.14);
      let col = WHITE;
      if (t < 0.07) col = INLET;
      else if (t > 0.86) col = EXH;
      else if (t > 0.76) col = METAL;
      const ring = [];
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        ring.push(paint.v(x, cy + Math.cos(a) * r, cz + Math.sin(a) * r, col));
      }
      rings.push(ring);
    }
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < seg; k++) {
        const k2 = (k + 1) % seg;
        paint.tri(rings[i][k], rings[i][k2], rings[i + 1][k2]);
        paint.tri(rings[i][k], rings[i + 1][k2], rings[i + 1][k]);
      }
    }
    const fx = cx + len * 0.52 - 0.105 * len;
    const fc = glass.v(fx, cy, cz, DARK);
    const fan = [];
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      fan.push(glass.v(fx, cy + Math.cos(a) * 0.98, cz + Math.sin(a) * 0.98, DARK));
    }
    for (let k = 0; k < seg; k++) glass.tri(fc, fan[k], fan[(k + 1) % seg]);
    cyl(metal, fx - 0.02, cy, cz, fx - 0.95, cy, cz, 0.20, 0.015, 12, METAL);
  }
  function pylon(side, spanT) {
    const top = wingFrame(side, spanT, 0.32);
    const cy = top.y - top.yt - 2.55;
    const cx = top.x - 0.35;
    const cz = top.z;
    nacelle(cx, cy, cz);
    const yb = cy + 1.28;
    const yt = top.y - top.yt + 0.02;
    const xfT = top.x + 0.15, xbT = top.x - 2.8;
    const xfB = cx + 1.85, xbB = cx - 1.55;
    const t = 0.11 * side;
    function corner(x, y, z) { return paint.v(x, y, z, WHITE); }
    [-1, 1].forEach(s => {
      const z0 = cz + t * s;
      const a = corner(xfT, yt, z0), b = corner(xbT, yt, z0), c = corner(xbB, yb, z0), d = corner(xfB, yb, z0);
      if (s > 0) { paint.tri(a, b, c); paint.tri(a, c, d); }
      else { paint.tri(a, c, b); paint.tri(a, d, c); }
    });
    const zL = cz - Math.abs(t), zR = cz + Math.abs(t);
    const pairs = [[xfT, yt, xbT, yt], [xbT, yt, xbB, yb], [xbB, yb, xfB, yb], [xfB, yb, xfT, yt]];
    pairs.forEach(q => {
      const a = corner(q[0], q[1], zL), b = corner(q[2], q[3], zL);
      const c = corner(q[2], q[3], zR), d = corner(q[0], q[1], zR);
      paint.tri(a, d, c);
      paint.tri(a, c, b);
    });
  }
  [-1, 1].forEach(side => {
    pylon(side, 0.34);
    pylon(side, 0.62);
  });
  (function fairing() {
    const nu = 36, nv = 18;
    const cx = -1.6, cy = -2.55, cz = 0, rx = 13.2, ry = 1.15, rz = 3.55;
    const rows = [];
    for (let i = 0; i <= nv; i++) {
      const phi = (i / nv) * Math.PI;
      const row = [];
      for (let j = 0; j < nu; j++) {
        const th = (j / nu) * Math.PI * 2;
        const sr = Math.sin(phi);
        row.push(paint.v(
          cx + Math.cos(th) * sr * rx,
          cy + Math.cos(phi) * ry,
          cz + Math.sin(th) * sr * rz,
          BELLY
        ));
      }
      rows.push(row);
    }
    for (let i = 0; i < nv; i++) {
      for (let j = 0; j < nu; j++) {
        const j2 = (j + 1) % nu;
        paint.tri(rows[i][j], rows[i][j2], rows[i + 1][j2]);
        paint.tri(rows[i][j], rows[i + 1][j2], rows[i + 1][j]);
      }
    }
  })();
  function tailSurface(origin, spanVec, chordVec, thickAxis, tipScale, rowsS, rowsC, colorAt, dropTE) {
    const grid = [];
    for (let i = 0; i <= rowsS; i++) {
      const st = i / rowsS;
      const taper = 1 - st * (1 - tipScale);
      const row = [];
      for (let j = 0; j <= rowsC; j++) {
        const ct = Math.pow(j / rowsC, 1.2);
        const pair = [];
        const bx = origin[0] + spanVec[0] * st + chordVec[0] * ct * taper;
        const by = origin[1] + spanVec[1] * st + chordVec[1] * ct * taper;
        const bz = origin[2] + spanVec[2] * st + chordVec[2] * ct * taper;
        const chordLen = Math.hypot(chordVec[0], chordVec[1], chordVec[2]) * taper;
        const c = Math.max(ct, 0.001);
        const poly = 0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1015 * c * c * c * c;
        const yt = (0.10 / 0.2) * poly * chordLen;
        [1, -1].forEach(surf => {
          let x = bx + thickAxis[0] * surf * yt;
          let y = by + thickAxis[1] * surf * yt;
          let z = bz + thickAxis[2] * surf * yt;
          if (dropTE && ct > 0.72) {
            const hx = origin[0] + spanVec[0] * st + chordVec[0] * 0.72 * taper;
            const hy = origin[1] + spanVec[1] * st + chordVec[1] * 0.72 * taper;
            const ang = dropTE;
            const co = Math.cos(ang), sn = Math.sin(ang);
            const dx = x - hx, dy = y - hy;
            x = hx + dx * co - dy * sn;
            y = hy + dx * sn + dy * co;
          }
          pair.push(paint.v(x, y, z, colorAt(st, ct)));
        });
        row.push(pair);
      }
      grid.push(row);
    }
    for (let i = 0; i < rowsS; i++) {
      for (let j = 0; j < rowsC; j++) {
        [0, 1].forEach(s => {
          const a = grid[i][j][s], b = grid[i][j + 1][s], c = grid[i + 1][j][s], d = grid[i + 1][j + 1][s];
          if (s === 0) { paint.tri(a, b, d); paint.tri(a, d, c); }
          else { paint.tri(a, d, b); paint.tri(a, c, d); }
        });
      }
    }
  }
  tailSurface(
    [-23.4, 1.05, 0],
    [-9.2, 12.6, 0],
    [-11.6, 0, 0],
    [0, 0, 1],
    0.34,
    18, 14,
    (st, ct) => (st > 0.60 ? GREEN : st > 0.52 ? GOLD : (Math.abs(ct - 0.72) < 0.025 ? GAP : WHITE)),
    0
  );
  [-1, 1].forEach(side => {
    tailSurface(
      [-28.6, 1.7, side * 0.35],
      [-4.2, 1.05, side * 10.4],
      [-6.8, 0, 0],
      [0, 1, 0],
      0.36,
      14, 12,
      (st, ct) => (Math.abs(ct - 0.72) < 0.025 ? GAP : WHITE),
      0.07
    );
  });
  (function dorsal() {
    const n = 18;
    const rowL = [], rowR = [], rowT = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = -15.5 + (-23.4 - -15.5) * t;
      const crown = section(x, 0);
      const yb = Math.max(0.4, crown.y - 0.15);
      const yt = yb + (0.15 + 1.55 * Math.pow(t, 1.35));
      rowL.push(paint.v(x, yb, -0.08, WHITE));
      rowR.push(paint.v(x, yb, 0.08, WHITE));
      rowT.push(paint.v(x - 0.15, yt, 0, WHITE));
    }
    for (let i = 0; i < n; i++) {
      paint.tri(rowL[i], rowT[i], rowT[i + 1]);
      paint.tri(rowL[i], rowT[i + 1], rowL[i + 1]);
      paint.tri(rowR[i], rowT[i + 1], rowT[i]);
      paint.tri(rowR[i], rowR[i + 1], rowT[i + 1]);
      paint.tri(rowL[i], rowL[i + 1], rowR[i + 1]);
      paint.tri(rowL[i], rowR[i + 1], rowR[i]);
    }
  })();
  function wheel(x, y, z, radius, width) {
    cyl(rubber, x, y, z - width, x, y, z + width, radius, radius, 18, DARK);
    cyl(metal, x, y, z - width * 1.15, x, y, z + width * 1.15, radius * 0.42, radius * 0.42, 12, METAL);
  }
  function bogie(x, z, yWheel, radius) {
    const tilt = 0.26;
    [-0.82, 0.82].forEach(dx => {
      const wy = yWheel + (dx > 0 ? tilt : -0.08);
      wheel(x + dx, wy, z - 0.58, radius, 0.20);
      wheel(x + dx, wy, z + 0.58, radius, 0.20);
      cyl(metal, x + dx, wy, z - 0.95, x + dx, wy, z + 0.95, 0.07, 0.07, 8, METAL);
    });
    cyl(metal, x - 0.82, yWheel - 0.08, z, x + 0.82, yWheel + tilt, z, 0.16, 0.16, 8, METAL);
    cyl(metal, x, yWheel + 0.35, z, x, -0.2, z, 0.20, 0.16, 10, METAL);
    cyl(metal, x + 0.15, yWheel + 0.2, z, x + 1.4, -0.7, z, 0.08, 0.07, 6, METAL);
    [-1, 1].forEach(s => {
      const oz = z + s * 0.42;
      const swing = s * 0.28;
      const a = paint.v(x - 0.42, -1.15, oz, WHITE);
      const b = paint.v(x + 0.42, -1.15, oz, WHITE);
      const c = paint.v(x + 0.36, -2.55, oz + swing, WHITE);
      const d = paint.v(x - 0.36, -2.55, oz + swing, WHITE);
      paint.tri(a, b, c);
      paint.tri(a, c, d);
    });
  }
  bogie(-0.4, 7.4, -6.05, 0.62);
  bogie(-0.4, -7.4, -6.05, 0.62);
  bogie(-4.6, 2.55, -6.05, 0.58);
  bogie(-4.6, -2.55, -6.05, 0.58);
  (function noseGear() {
    const x = 21.4, y = -5.95;
    wheel(x, y, -0.38, 0.48, 0.16);
    wheel(x, y, 0.38, 0.48, 0.16);
    cyl(metal, x, y, -0.7, x, y, 0.7, 0.06, 0.06, 8, METAL);
    cyl(metal, x, y + 0.15, 0, x, -2.7, 0, 0.14, 0.11, 10, METAL);
    cyl(metal, x - 0.05, y + 0.25, 0, x - 1.7, -2.35, 0, 0.07, 0.06, 6, METAL);
    [-1, 1].forEach(s => {
      const oz = s * 0.28;
      const swing = s * 0.22;
      const a = paint.v(x - 0.38, -2.85, oz, WHITE);
      const b = paint.v(x + 0.32, -2.85, oz, WHITE);
      const c = paint.v(x + 0.26, -4.15, oz + swing, WHITE);
      const d = paint.v(x - 0.32, -4.15, oz + swing, WHITE);
      paint.tri(a, b, c);
      paint.tri(a, c, d);
    });
  })();
  const aerial = section(5.5, 0);
  cyl(metal, aerial.x, aerial.y + 0.02, 0, aerial.x + 0.35, aerial.y + 0.85, 0.05, 0.045, 0.02, 7, METAL);
  const pitotL = section(NOSE - 0.11 * FLEN, 1.15);
  const pitotR = section(NOSE - 0.11 * FLEN, -1.15);
  cyl(metal, pitotL.x, pitotL.y, pitotL.z, pitotL.x + 0.85, pitotL.y - 0.05, pitotL.z + 0.15, 0.035, 0.02, 6, METAL);
  cyl(metal, pitotR.x, pitotR.y, pitotR.z, pitotR.x + 0.85, pitotR.y - 0.05, pitotR.z - 0.15, 0.035, 0.02, 6, METAL);

  const root = new THREE.Group();
  root.name = "airliner";
  root.userData.live = 1;
  [paint.mesh(paintMat, true), metal.mesh(metalMat, false), rubber.mesh(rubberMat, false), glass.mesh(glassMat, false), cabin.mesh(cabinMat, false)].forEach(m => {
    m.layers.enable(2);
    root.add(m);
  });

  // Batch all 9 exterior aircraft lights into 4 merged meshes (cutting 5 draw calls).
  function sphereAt(x, y, z, r) {
    const g = new THREE.SphereGeometry(r || 0.16, 10, 8);
    g.translate(x, y, z);
    return g;
  }
  function paintGeoColor(g, hex) {
    const c = new THREE.Color(hex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    return g;
  }
  function mergeColoredGeos(geos) {
    const merged = __bus.mergeGeos(geos);
    let vCount = 0;
    geos.forEach(g => { vCount += g.attributes.position.count; });
    const col = new Float32Array(vCount * 3);
    let off = 0;
    geos.forEach(g => {
      col.set(g.attributes.color.array, off * 3);
      off += g.attributes.position.count;
    });
    merged.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return merged;
  }

  // 1. Twin red anti-collision beacons (crown + belly) -> 1 mesh
  const crown = section(2.2, 0);
  const belly = section(-1.5, Math.PI);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const beaconMesh = new THREE.Mesh(
    __bus.mergeGeos([sphereAt(crown.x, crown.y + 0.16, 0, 0.19), sphereAt(belly.x, belly.y - 0.16, 0, 0.17)]),
    beaconMat
  );
  root.add(beaconMesh);

  // 2. Wingtip navigation lights (aviation standard: port/-Z = red, starboard/+Z = green) + tail white -> 1 mesh
  const tipStarboard = wingFrame(1, 1, 0.15);
  const tipPort = wingFrame(-1, 1, 0.15);
  const navGeo = mergeColoredGeos([
    paintGeoColor(sphereAt(tipPort.x, tipPort.y, tipPort.z, 0.15), 0xff2d2d),
    paintGeoColor(sphereAt(tipStarboard.x, tipStarboard.y, tipStarboard.z, 0.15), 0x3dff6a),
    paintGeoColor(sphereAt(TAIL + 0.05, 0.35, 0, 0.13), 0xfff4e0)
  ]);
  const navMesh = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));
  root.add(navMesh);

  // 3. Twin white wingtip strobes -> 1 mesh
  const strobeMesh = new THREE.Mesh(
    __bus.mergeGeos([
      sphereAt(tipPort.x + 0.15, tipPort.y, tipPort.z, 0.12),
      sphereAt(tipStarboard.x + 0.15, tipStarboard.y, tipStarboard.z, 0.12)
    ]),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  root.add(strobeMesh);

  // 4. Twin wing-root landing lights (brightening at dusk/night/rain) -> 1 mesh
  const landGeos = [];
  [-1, 1].forEach(side => {
    const le = wingFrame(side, 0.18, 0.02);
    const g = new THREE.BoxGeometry(0.38, 0.24, 0.58);
    g.translate(le.x + 0.15, le.y - 0.25, le.z);
    landGeos.push(g);
  });
  const landingMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d8, emissive: 0xffe4b4, emissiveIntensity: 0.9, roughness: 0.25
  });
  const landingMesh = new THREE.Mesh(__bus.mergeGeos(landGeos), landingMat);
  root.add(landingMesh);

  root.userData.beacons = [beaconMesh];
  root.userData.strobes = [strobeMesh];
  root.userData.cabin = cabinMat;
  root.userData.landing = landingMat;
  root.traverse(obj => {
    if (obj.isMesh && obj.geometry) obj.geometry.computeBoundingSphere();
    obj.frustumCulled = true;
    obj.castShadow = false;
  });
  return root;
})();
scene.add(airliner);
jetAudio = { ready: false, gain: null, lp: null, whine: null, whineGain: null };
airlinerState = {
  phase: "fly",
  t: 268 / 42,
  gap: 34,
  prev: null
};
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  visualSunDir(...args) {
    if (!this._initialized) this.init();
    return this._api.visualSunDir(...args);
  }

  applyFogReach(...args) {
    if (!this._initialized) this.init();
    return this._api.applyFogReach(...args);
  }

  paintClock(...args) {
    if (!this._initialized) this.init();
    return this._api.paintClock(...args);
  }

  placeSun(...args) {
    if (!this._initialized) this.init();
    return this._api.placeSun(...args);
  }

  syncSunShadowBake(...args) {
    if (!this._initialized) this.init();
    return this._api.syncSunShadowBake(...args);
  }

  syncWalkShadow(...args) {
    if (!this._initialized) this.init();
    return this._api.syncWalkShadow(...args);
  }

  stepSky(...args) {
    if (!this._initialized) this.init();
    return this._api.stepSky(...args);
  }

  setTod(...args) {
    if (!this._initialized) this.init();
    return this._api.setTod(...args);
  }

  setWeather(...args) {
    if (!this._initialized) this.init();
    return this._api.setWeather(...args);
  }

  shiftAtmosphereClocks(...args) {
    if (!this._initialized) this.init();
    return this._api.shiftAtmosphereClocks(...args);
  }

  rollStorm(...args) {
    if (!this._initialized) this.init();
    return this._api.rollStorm(...args);
  }

  cueAirlinerPass(...args) {
    if (!this._initialized) this.init();
    return this._api.cueAirlinerPass(...args);
  }

  stepAirliner(...args) {
    if (!this._initialized) this.init();
    return this._api.stepAirliner(...args);
  }
}
