// Top-level Object-Oriented application orchestrator & frame loop coordinator for Walled City Express.

import { SHEAR_K, PRNG, PRNG_SEED, applySiteConfig } from "../config/CityConstants.js";
import { ConfigLoader } from "../config/ConfigLoader.js";
import { BootManager } from "./BootManager.js";
import { CrtGlassManager } from "./CrtGlassManager.js";
import { DeviceProfile } from "./DeviceProfile.js";
import { DynamicResolutionScaler } from "./DynamicResolutionScaler.js";
import { ShaderPatcher } from "./ShaderPatcher.js";
import { RenderEngine } from "./RenderEngine.js";
import { CityContext } from "./CityContext.js";
import { TextureFactory } from "../world/TextureFactory.js";
import { LightingSystem } from "../world/LightingSystem.js";
import { ShopBuilder } from "../world/ShopBuilder.js";
import { TenementBuilder } from "../world/TenementBuilder.js";
import { RoadTrafficSystem } from "../world/RoadTrafficSystem.js";
import { AtmosphereSystem } from "../world/AtmosphereSystem.js";
import { CharacterRigFactory } from "../entities/CharacterRigFactory.js";
import { CrowdManager } from "../entities/CrowdManager.js";
import { AlleyEventsManager } from "../entities/AlleyEventsManager.js";
import { StaticBatchPacker } from "../streaming/StaticBatchPacker.js";
import { FrustumCuller } from "../streaming/FrustumCuller.js";
import { InstancedStreamManager } from "../streaming/InstancedStreamManager.js";
import { CollisionWorld } from "../gameplay/CollisionWorld.js";
import { PlayerController } from "../gameplay/PlayerController.js";
import { Pathfinder } from "../gameplay/Pathfinder.js";
import { DeliveryRunManager } from "../gameplay/DeliveryRunManager.js";
import { AudioEngine } from "../audio/AudioEngine.js";
import { LocalizationManager } from "../ui/LocalizationManager.js";
import { MinimapRenderer } from "../ui/MinimapRenderer.js";
import { HudController } from "../ui/HudController.js";

export class CityApplication {
  constructor({
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : null,
    boot = null,
    crtGlass = null,
    config = null,
    configLoader = null
  } = {}) {
    this.doc = doc;
    this.win = win;
    this.boot = boot || new BootManager(doc, win);
    this.crtGlass = crtGlass || new CrtGlassManager(doc, win);
    this.config = config;
    this.configLoader = configLoader || new ConfigLoader();
    this.context = null;
    this._unbindContext = null;
    this._loopInitialized = false;
    this._disposed = false;
    this._rafId = 0;
    this._frameTimerId = 0;
    this._stages = [];
    this._api = null;
  }

  applyConfig(config) {
    if (!config) return;
    this.config = config;
    if (config.world && config.world.site) {
      applySiteConfig(config.world.site);
    }
    if (typeof config.getBootStrings === "function") {
      this.boot.setBootStrings(config.getBootStrings());
    }
  }

  initCore(THREE, config = this.config) {
    if (config) {
      this.applyConfig(config);
    }

    const shaderPatcher = new ShaderPatcher();
    shaderPatcher.installCanvasReadbackHint();

    const device = new DeviceProfile(
      this.win ? this.win.navigator : null,
      this.win ? this.win.screen : null
    );
    device.applyDomClass(this.doc);

    const canvas = this.doc ? this.doc.getElementById("c") : null;
    const width = (this.win && this.win.innerWidth) || 1280;
    const height = (this.win && this.win.innerHeight) || 720;
    const renderEngine = new RenderEngine(THREE, {
      canvas,
      handset: device.handset,
      width,
      height,
      boot: this.boot
    });

    device.profileGpu(renderEngine.renderer);
    const pace = device.createPaceConfig(device.tier);

    const drs = new DynamicResolutionScaler(renderEngine.renderer, device.handset, this.win, this.doc);
    if (device.tier === 0) drs.syncTier(0);
    drs.fitBuffer(width, height);

    shaderPatcher.installThreeHooks(THREE, renderEngine.renderer);

    const prng = new PRNG(PRNG_SEED);

    this.context = new CityContext({
      THREE,
      boot: this.boot,
      crtGlass: this.crtGlass,
      device,
      shaderPatcher,
      renderEngine,
      drs,
      pace,
      prng,
      config: this.config
    });

    return this.context;
  }

  initSubsystems(context = this.context) {
    if (!context) return null;
    new TextureFactory(context);
    new LightingSystem(context);
    new ShopBuilder(context);
    new TenementBuilder(context);
    new RoadTrafficSystem(context);
    new AtmosphereSystem(context);
    new CharacterRigFactory(context);
    new CrowdManager(context);
    new AlleyEventsManager(context);
    new StaticBatchPacker(context);
    new FrustumCuller(context);
    new InstancedStreamManager(context);
    new CollisionWorld(context);
    new PlayerController(context);
    new Pathfinder(context);
    new DeliveryRunManager(context);
    new AudioEngine(context);
    new LocalizationManager(context);
    new MinimapRenderer(context);
    new HudController(context);
    return context;
  }

  initFrameCoordinator() {
    if (this._loopInitialized || !this.context) return this;
    this._loopInitialized = true;
    const app = this;
    const { renderEngine } = this.context;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const glInfo = { name: this.context.device.gpuName, tier: this.context.device.initialTier };
    const pace = this.context.pace;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    const controls = this.context.renderEngine.controls;
    const drs = this.context.drs.state;
    const drsSyncTier = (tier = pace.tier) => this.context.drs.syncTier(tier);
    const stepDrs = (fdt) => this.context.drs.step(fdt);
    const holdCameraAboveFloor = () => this.context.renderEngine.holdCameraAboveFloor();
    const dismissBoot = () => this.context.boot.dismissBoot();
    const smokeCfg = this.config && this.config.world && this.config.world.atmosphere && this.config.world.atmosphere.smokeVents;
    const smokeOddCol = (smokeCfg && smokeCfg.oddColor != null) ? smokeCfg.oddColor : 0xc9b8a4;
    const smokeEvenCol = (smokeCfg && smokeCfg.evenTickColor != null) ? smokeCfg.evenTickColor : 0xaeb6bc;
    const smokeRainCol = (smokeCfg && smokeCfg.rainColor != null) ? smokeCfg.rainColor : 0x8e989e;
    const smokeWarmCol = (smokeCfg && smokeCfg.warmColor != null) ? smokeCfg.warmColor : 0xc8a888;
    let glContextLost = renderEngine.contextLost;
    let shadowWarm = renderEngine.shadowWarm;
    let runtimeReady = false;
    let canvasReleasePass, canvasReleaseWalk;


function renderFrame() {
  if (glContextLost) return;
  if (!__bus.walkMode) __bus.walkTexCursor = 0;
  else if (__bus.walkTexCursor < (__bus.streamTexList ? __bus.streamTexList.length : 1e9)) __bus.stepWalkTexPrewarm(__bus.walkGlide ? 3 : 2);
  __bus.syncFxGrade();
  if (pace.tier > 0) {
    __bus.renderWetReflection();
    __bus.renderRoofReflection();
  } else {
    if (__bus.uWetReflOn) __bus.uWetReflOn.value = 0;
    if (__bus.uRoofReflOn) __bus.uRoofReflOn.value = 0;
  }
  const holdShadow = !!(pace.tier > 0 && renderer.shadowMap && renderer.shadowMap.needsUpdate && __bus.viewShadowHold.length);
  if (holdShadow) {
    for (let i = 0; i < __bus.viewShadowHold.length; i++) __bus.viewShadowHold[i].visible = true;
  }
  try {
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  } finally {
    if (holdShadow) {
      for (let i = 0; i < __bus.viewShadowHold.length; i++) __bus.viewShadowHold[i].visible = false;
      __bus.viewShadowHold.length = 0;
    }
  }
  if (canvasReleasePass < 2) {
    canvasReleasePass++;
    if (canvasReleasePass === 2) __bus.releaseCanvasSources();
  } else if (__bus.walkMode && !__bus.walkGlide && !canvasReleaseWalk && (!__bus.streamTexList || __bus.walkTexCursor >= __bus.streamTexList.length)) {
    canvasReleaseWalk = true;
    setTimeout(__bus.releaseCanvasSources, 450);
  }
}

function syncPace() {
  const t = pace.tier;
  if (document.body) document.body.classList.toggle("low-tier", t === 0);
  if (renderer.shadowMap) renderer.shadowMap.enabled = t > 0;
  pace.reflScaleHi = t === 0 ? 0.18 : t === 1 ? 0.24 : 0.28;
  pace.reflScaleLo = t === 0 ? 0.24 : t === 1 ? 0.32 : 0.38;
  pace.reflMax = t === 0 ? 300 : t === 1 ? 400 : 480;
  pace.reflMove = t === 0 ? 2 : t === 1 ? 2 : 1;
  pace.reflRest = t === 0 ? 10 : t === 1 ? 8 : 5;
  pace.roofHigh = 155;
  pace.roofScale = t === 0 ? 0.18 : t === 1 ? 0.26 : 0.34;
  pace.roofMax = t === 0 ? 240 : t === 1 ? 340 : 420;
  pace.roofMove = t === 0 ? 3 : t === 1 ? 2 : 1;
  __bus.rainGeo.instanceCount = Math.min(__bus.rainN, t === 0 ? 1600 : t === 1 ? 2800 : 4000);
  __bus.splashGeo.instanceCount = Math.min(__bus.splashN, t === 0 ? 420 : t === 1 ? 800 : 1200);
  if (pace.anisoTier !== t) {
    pace.anisoTier = t;
    const max = t === 0 ? 1 : t === 1 ? 2 : 4;
    scene.traverse(function (obj) {
      const mats = obj.material;
      if (!mats) return;
      const list = Array.isArray(mats) ? mats : [mats];
      for (let i = 0; i < list.length; i++) {
        const mat = list[i];
        const maps = [mat.map, mat.emissiveMap, mat.normalMap, mat.roughnessMap, mat.alphaMap];
        for (let m = 0; m < maps.length; m++) {
          const tex = maps[m];
          if (tex && tex.anisotropy > max) {
            tex.anisotropy = max;
            // A released canvas is already on the GPU. Uploading again would
            // read the empty stub and wipe the picture. The sampler is enough.
            if (tex.userData && tex.userData.srcReleased) __bus.applyAniso(tex);
            else tex.needsUpdate = true;
          }
        }
      }
    });
  }
  const side = t === 0 ? 512 : 1024;
  if (__bus.sun.shadow.mapSize.x !== side) {
    __bus.sun.shadow.mapSize.set(side, side);
    if (__bus.sun.shadow.map) {
      __bus.sun.shadow.map.dispose();
      __bus.sun.shadow.map = null;
    }
    shadowWarm = Math.max(shadowWarm, 1);
  }
}

function tick() {
  if (app._disposed) return;
  if (glContextLost) {
    const lostNow = performance.now() * 0.001;
    __bus.stepRainSound(lostNow);
    if (__bus.releaseCanvasSources.done) return;
    app._rafId = requestAnimationFrame(tick);
    const lostDt = tick.atmoPrev == null ? 0 : Math.max(0, lostNow - tick.atmoPrev);
    tick.atmoPrev = lostNow;
    if (lostDt > 0) __bus.shiftAtmosphereClocks(lostDt);
    __bus.stepRun(lostNow, 0);
    return;
  }
  const now = performance.now() * 0.001;
  try {
  const paused = (typeof __bus.runPaused === "function" && __bus.runPaused()) || (typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet);
  const rawAtmoDt = tick.atmoPrev == null ? 0 : Math.max(0, now - tick.atmoPrev);
  tick.atmoPrev = now;
  const simAtmoDt = paused ? 0 : Math.min(0.05, rawAtmoDt);
  if (paused) __bus.shiftAtmosphereClocks(rawAtmoDt);
  else if (rawAtmoDt > 0.25) __bus.shiftAtmosphereClocks(rawAtmoDt - simAtmoDt);
  if (tick.atmoNow == null) tick.atmoNow = now;
  else tick.atmoNow += simAtmoDt;
  const atmoNow = tick.atmoNow;
  __bus.stepSky(now);
  __bus.stepLightning(now);
  const smokeName = __bus.wxLead();
  const smokeCode = smokeName === "rain" ? 1 : smokeName === "haze" ? 2 : smokeName === "market" ? 3 : 4;
  const smokeQ = smokeCode + ((((__bus.darkness * 100) + 0.5) | 0) << 3);
  const tintSmoke = smokeQ !== tick.smoke;
  if (tintSmoke) tick.smoke = smokeQ;
  const rainK = __bus.wxNow.rain;
  const highCam = camera.position.y > 80;
  __bus.smokes.forEach((s, i) => {
    if (highCam && i % 2) return;
    const span = 9 - rainK * 3.5;
    const rise = (atmoNow * s.userData.speed + i * 0.7) % span;
    const k = rise / span;
    const warm = Math.max(__bus.darkness, __bus.wxNow.market);
    s.position.y = s.userData.base + rise * (1 - rainK * 0.3);
    s.position.x = s.userData.x + Math.sin(atmoNow * 0.31 + i) * 1.6 + k * (1.5 + rainK * 1.9);
    s.position.z = s.userData.z + Math.cos(atmoNow * 0.23 + i * 1.3) * 0.9;
    if (tintSmoke) {
      const cool = rainK > warm ? smokeRainCol : (i % 2 ? smokeOddCol : smokeEvenCol);
      if (!__bus.paintSky.cSmoke) __bus.paintSky.cSmoke = new THREE.Color(smokeWarmCol);
      s.material.color.set(cool).lerp(__bus.paintSky.cSmoke, warm);
    }
    const cap = __bus.wxNow.clear * 0.1 + rainK * 0.16 + (__bus.wxNow.haze + __bus.wxNow.market) * (0.3 + warm * 0.04);
    s.material.opacity = Math.sin(k * Math.PI) * cap;
    s.scale.setScalar((6 - __bus.wxNow.clear * 1.5) + rise * 0.5);
  });
  const lit = __bus.lightAmount();
  const lampCap = pace.tier === 0 ? 4 : 5;
  const lampIdx = tick.lampIdx || (tick.lampIdx = new Int16Array(6));
  const lampD2 = tick.lampD2 || (tick.lampD2 = new Float32Array(6));
  let lampN = 0;
  const lcx = camera.position.x, lcz = camera.position.z;
  for (let i = 0; i < __bus.lamps.length; i++) {
    const wp = __bus.lamps[i].userData.worldPos || __bus.lamps[i].position;
    const dx = wp.x - lcx, dz = wp.z - lcz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 68 * 68) continue;
    if (lampN < lampCap) {
      let pos = lampN++;
      while (pos > 0 && lampD2[pos - 1] > d2) {
        lampD2[pos] = lampD2[pos - 1];
        lampIdx[pos] = lampIdx[pos - 1];
        pos--;
      }
      lampD2[pos] = d2;
      lampIdx[pos] = i;
    } else if (d2 < lampD2[lampCap - 1]) {
      let pos = lampCap - 1;
      while (pos > 0 && lampD2[pos - 1] > d2) {
        lampD2[pos] = lampD2[pos - 1];
        lampIdx[pos] = lampIdx[pos - 1];
        pos--;
      }
      lampD2[pos] = d2;
      lampIdx[pos] = i;
    }
  }
  const lampActive = tick.lampActive || (tick.lampActive = new Uint8Array(__bus.lamps.length));
  lampActive.fill(0);
  for (let j = 0; j < lampN; j++) lampActive[lampIdx[j]] = 1;
  let maxLampI = 0;
  for (let i = 0; i < __bus.lamps.length; i++) {
    const lamp = __bus.lamps[i];
    if (!lampActive[i]) {
      lamp.intensity = 0;
      const bulb = __bus.lampBulbs[i];
      if (bulb) bulb.material.color.copy(bulb.userData.tint).multiplyScalar(0.18);
      continue;
    }
    let level = 0.05 + lit * 0.95;
    if (__bus.wxNow.rain > 0) level = Math.max(level, __bus.wxNow.rain * (0.32 + lit * 0.4));
    if (__bus.wxNow.market > 0) level = Math.max(level, __bus.wxNow.market * 0.7);
    const dip = (i === 2 && Math.sin(now * 0.85) > 0.82) ? 0.28 : 1;
    const pulse = 0.94 + Math.sin(now * (0.35 + i * 0.05)) * 0.06;
    const gain = lamp.userData.gain || 1;
    const reach = lamp.userData.reach || 22;
    const grow = lamp.userData.reachGrow == null ? 18 : lamp.userData.reachGrow;
    const on = lamp.userData.nightOnly ? Math.max(__bus.darkness, __bus.wxNow.rain * 0.85, __bus.wxNow.market * 0.45) : 1;
    const k = level * pulse * dip * (1 + __bus.darkness * 0.7) * gain * on;
    lamp.intensity = k;
    lamp.distance = reach + lit * grow + __bus.wxNow.rain * (6 + __bus.darkness * 10);
    if (k > maxLampI) maxLampI = k;
    const bulb = __bus.lampBulbs[i];
    if (bulb) bulb.material.color.copy(bulb.userData.tint).multiplyScalar(Math.min(1, k / 0.7));
  }
  if (__bus.streetLamps.bulbMat) {
    const on = Math.max(__bus.darkness, __bus.wxNow.rain * 0.85, __bus.wxNow.market * 0.45);
    __bus.uStreetOn.value = on;
    // Warm 1980s HK high-pressure sodium glow on Tung Tau Tsuen Road.
    const hot = on * (0.92 + __bus.wxNow.rain * 0.08);
    __bus.streetLamps.bulbMat.color.setRGB(0.09 + hot * 0.91, 0.08 + hot * 0.76, 0.07 + hot * 0.49);
    if (__bus.streetLamps.haloMat) __bus.streetLamps.haloMat.opacity = Math.min(0.62, on * (0.44 + __bus.wxNow.rain * 0.14));
  } else __bus.uStreetOn.value = 0;
  // Dynamic local light gathering runs after walk/camera update below.
  __bus.stepSky.lamp = maxLampI;
  if (__bus.windows) {
    // The pane shader discards every fragment until the glow clears about
    // 0.12, so the mesh stays out of the frame until a room can actually show.
    const show = lit > 0.12;
    if (__bus.windows.visible !== show) __bus.windows.visible = show;
    if (show) {
      const uni = __bus.windows.userData.winMat.uniforms;
      uni.uTime.value = now;
      uni.uLevel.value = lit;
    }
    __bus.stepSky.win = show;
  }
  const gust = 0.16 + __bus.wxNow.rain * (0.58 - 0.16) + __bus.wxNow.clear * (0.07 - 0.16);
  const flap = 1.3 + __bus.wxNow.rain * (3.2 - 1.3);
  const camX = camera.position.x, camZ = camera.position.z;
  __bus.laundry.forEach(cloth => {
    const dx = cloth.userData.x - camX, dz = cloth.position.z - camZ;
    if (dx * dx + dz * dz > 400) return;
    if (cloth.userData.hinged) {
      // Top-pivoted pole garments flap cleanly around the bamboo pole without sliding off.
      cloth.rotation.x = Math.sin(atmoNow * flap + cloth.userData.phase) * gust;
    } else {
      cloth.rotation.z = Math.sin(atmoNow * flap + cloth.userData.phase) * gust;
      cloth.position.x = cloth.userData.x + Math.sin(atmoNow * (1 + __bus.wxNow.rain * 1.1) + cloth.userData.phase) * (0.07 + __bus.wxNow.rain * 0.13);
    }
    if (!cloth.matrixAutoUpdate && Math.abs(SHEAR_K) < 1e-6) cloth.updateMatrix();
  });
  __bus.dripOpacity.value = __bus.wxNow.rain * 0.85;
  const dripLive = __bus.wxNow.rain > 0.04;
  if (__bus.dripMesh.visible !== dripLive) __bus.dripMesh.visible = dripLive;
  if (dripLive) __bus.dripTime.value += simAtmoDt;
  if (__bus.traffic.step) {
    const dt = (__bus.runPaused() || __bus.run.sheet) ? 0 : Math.min(0.05, Math.max(0, now - (__bus.traffic.t || now)));
    __bus.traffic.t = now;
    __bus.traffic.step(now, dt, lit);
  }
  __bus.stepAirliner(atmoNow);
  __bus.stepRoofKids(now);
  __bus.squareMovers();
  if (shadowWarm > 0) {
    renderer.shadowMap.needsUpdate = true;
    shadowWarm--;
  }
  tick.frame = (tick.frame || 0) + 1;
  tick.ready = (tick.ready || 0) + 1;
  const prevT = tick.prev || now;
  tick.prev = now;
  const fdt = now - prevT;
  // The first frames compile shaders on every machine. After that the
  // resolution gives way first. Shadows, rain and the mirrors step only
  // once the buffer is already at the bottom, or already back at the top.
  if (tick.ready > 12 && fdt > 0 && fdt < 8) {
    stepDrs(fdt);
    const atFloor = drs.scale <= drs.floor + 0.001;
    const atCeil = drs.scale >= drs.ceiling - 0.001;
    if (fdt > 0.045 && atFloor) { tick.hot = (tick.hot || 0) + 1; tick.cool = 0; }
    else if (fdt < 0.016 && atCeil) { tick.cool = (tick.cool || 0) + 1; tick.hot = 0; }
    else { tick.hot = 0; tick.cool = 0; }
    if (tick.hot > 4 && pace.tier > 0) {
      pace.tier--;
      syncPace();
      drsSyncTier();
      tick.hot = 0;
      tick.cool = 0;
    } else if (tick.cool > 80 && pace.tier < glInfo.tier) {
      pace.tier++;
      syncPace();
      drsSyncTier();
      tick.cool = 0;
    }
  }
  if (__bus.walkMode) controls.minDistance = __bus.VIEW_ZOOM_MIN;
  else __bus.holdViewOutside();
  controls.update();
  // OrbitControls rewrites the camera from its saved target. Walk and the place glide come after that.
  const rawWalkDt = Math.max(0, now - (__bus.stepWalk.t || now));
  const dt = Math.min(0.05, rawWalkDt);
  __bus.stepWalk.t = now;
  __bus.stepWalk.rawDt = rawWalkDt;
  if (__bus.walkMode) __bus.stepWalk(dt);
  else __bus.stepViewGlide(dt);
  // Position #roof-go before stepRun() so #run-prompt avoids fresh bounds, then draw minimap with current-frame jobs & slips.
  if (!__bus.runNav.baked) __bus.runWarmNavGrid(16);
  __bus.syncRoofButton();
  __bus.stepRun(now, dt);
  if (__bus.walkMode) __bus.miniMapDraw();
  holdCameraAboveFloor();
  if (!__bus.walkMode) __bus.holdViewOutside();
  __bus.syncPavement(now);
  __bus.syncCityFolk(now);
  __bus.stepAlleyHeat(now, dt);
  __bus.stepGangFight(now, dt);
  __bus.stepAlleySleep(now);
  __bus.syncWalkShadow(dt);
  __bus.fillBodyLights(now, dt);
  if (__bus.rain.visible) {
    const rPos = __bus.rainUniforms.uLampPos.value;
    const rCol = __bus.rainUniforms.uLampCol.value;
    let rn = 0;
    for (let i = 0; i < __bus.BODY_LIGHT_N && rn < 6; i++) {
      if (__bus.bodyLight.reach[i] > 0.01) {
        rPos[rn].copy(__bus.bodyLight.pos[i]);
        rCol[rn].copy(__bus.bodyLight.col[i]);
        rn++;
      }
    }
    for (let i = 0; i < __bus.lamps.length && rn < 6; i++) {
      if (__bus.lamps[i].intensity < 0.02) continue;
      const sc = Math.min(1.15, __bus.lamps[i].intensity * 0.45);
      rPos[rn].copy(__bus.lamps[i].position);
      rCol[rn].copy(__bus.lamps[i].color).multiplyScalar(sc);
      rn++;
    }
    while (rn < 6) {
      rPos[rn].set(0, -100, 0);
      rCol[rn].setRGB(0, 0, 0);
      rn++;
    }
  }
  __bus.syncKeepers(now);
  __bus.syncShopFronts();
  __bus.syncAlleyStreams();
  for (let ki = 0; ki < __bus.keepers.length; ki++) {
    const kf = __bus.keepers[ki];
    if (kf && kf.visible && !(kf.userData && kf.userData.doze)) __bus.stepKeeper(kf, now);
  }
  __bus.sky.position.copy(camera.position);
  __bus.stepRainSound(now);
  if (__bus.rain.visible) {
    const high = !__bus.walkMode && camera.position.y > 70;
    const onRoof = !!(__bus.walkMode && __bus.roofStay);
    const bot = onRoof
      ? __bus.roofStay.y
      : (high
        ? Math.max(8, camera.position.y - 74)
        : (__bus.walkMode ? (__bus.pourTopAt(__bus.walkX, __bus.walkZ) >= 0.24 ? 0.285 : (__bus.walkZ <= 0.10 && __bus.walkZ >= -3.24 ? __bus.NORTH_WALK_Y : (__bus.walkZ < -3.24 ? 0.085 : 0.015))) : 0.085));
    const reach = high ? Math.min(70, Math.max(18, camera.position.y - bot)) : (onRoof ? 14 : 12);
    __bus.splash.visible = __bus.walkMode || camera.position.y <= 28;
    if (onRoof && __bus.roofStay.deck) {
      const dk = __bus.roofStay.deck;
      __bus.rainUniforms.uSplashBox.value.set(dk.x + 0.25, dk.z + 0.25, dk.x + dk.w - 0.25, dk.z + dk.d - 0.25);
    } else {
      __bus.rainUniforms.uSplashBox.value.set(-1e4, -1e4, 1e4, 1e4);
    }
    __bus.rainUniforms.uTime.value = atmoNow;
    __bus.rainUniforms.uSpanX.value = high ? 100 : (onRoof ? 24 : 22);
    __bus.rainUniforms.uSpanZ.value = high ? 74 : (onRoof ? 18 : 16);
    __bus.rainUniforms.uReach.value = reach;
    __bus.rainUniforms.uBot.value = bot;
    __bus.rainUniforms.uFall.value = high ? 20 : 12.5;
    __bus.rainUniforms.uDrift.value = high ? 3.4 : 1.6;
    __bus.rainUniforms.uLean.value = high ? 0.14 : 0.07;
    __bus.rainUniforms.uLen.value = (high ? 2.5 : 1) * (1 + __bus.darkness * 0.18);
    __bus.rain.position.copy(camera.position);
    __bus.splash.position.set(0, 0, 0);
    __bus.uWetTime.value = atmoNow;
  } else {
    __bus.splash.visible = false;
  }
  const su = __bus.sky.material.uniforms;
  su.uTime.value = atmoNow;
  su.uClock.value = __bus.stepSky.clock;
  su.uDark.value = __bus.darkness;
  su.uBowl.value = __bus.nightBowlOf(__bus.stepSky.clock);
  __bus.visualSunDir(__bus.stepSky.clock, su.uSunDir.value);
  camera.updateMatrixWorld();
  su.uView.value.set(renderer.domElement.width, renderer.domElement.height);
  su.uInvVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  __bus.stepDetailChunks();
  __bus.poseStudioCast(now, dt);
  renderFrame();
  } finally {
    if (!app._disposed) {
      const frameElapsed = performance.now() * 0.001 - now;
      if (pace.tier === 0 && frameElapsed > 0.03) {
        const yieldMs = Math.max(48, Math.min(220, Math.round(frameElapsed * 1100)));
        app._frameTimerId = setTimeout(() => {
          if (!app._disposed) app._rafId = requestAnimationFrame(tick);
        }, yieldMs);
      } else {
        app._rafId = requestAnimationFrame(tick);
      }
    }
  }
}

    this.context.expose({
      renderFrame: { get: () => renderFrame, enumerable: true, configurable: true },
      syncPace: { get: () => syncPace, enumerable: true, configurable: true },
      tick: { get: () => tick, enumerable: true, configurable: true },
      glContextLost: { get: () => glContextLost, set: (v) => { glContextLost = v; }, enumerable: true, configurable: true },
      shadowWarm: { get: () => shadowWarm, set: (v) => { shadowWarm = v; }, enumerable: true, configurable: true }
    });
    this._api = { renderFrame, syncPace, tick };

    this._unbindContext = renderEngine.addContextListener({
      onLost: () => {
        glContextLost = true;
        if (runtimeReady && __bus.walkHeld) __bus.walkHeld.clear();
        if (typeof __bus.clearLookDrag === "function") __bus.clearLookDrag();
        if (typeof __bus.releaseStick === "function") __bus.releaseStick();
        if (__bus.releaseCanvasSources && __bus.releaseCanvasSources.done) {
          this.boot.fail("lost");
        }
      },
      canRestore: () => !(__bus.releaseCanvasSources && __bus.releaseCanvasSources.done),
      onRestored: () => {
        glContextLost = false;
        shadowWarm = Math.max(shadowWarm, 4);
        if (runtimeReady) {
          if (__bus.uWetReflOn) __bus.uWetReflOn.value = 0;
          if (__bus.uRoofReflOn) __bus.uRoofReflOn.value = 0;
        }
      }
    });

    this._stages = [
      // Application Frame Stage 0
      () => {
canvasReleasePass = 0;
canvasReleaseWalk = false;
      },
      // Application Frame Stage 1
      () => {
syncPace();
      },
      // Application Frame Stage 2
      () => {
        if (this.boot && typeof this.boot.refreshWatchdog === "function") {
          this.boot.refreshWatchdog(45000);
        }
        tick();
        if (this.boot && typeof this.boot.setProgress === "function") {
          this.boot.setProgress(100, { stageKey: "ready" });
        }
        if (this.win) this.win.__cityBooted = true;
        if (this.boot && typeof this.boot.clearWatchdog === "function") {
          this.boot.clearWatchdog();
        }
        requestAnimationFrame(dismissBoot);
      }
    ];

    this._markReady = () => {
      runtimeReady = true;
    };

    return this;
  }

  runStage(index) {
    if (!this._loopInitialized) this.initFrameCoordinator();
    const stage = this._stages[index];
    if (stage) stage();
  }

  syncPace() {
    if (!this._loopInitialized) this.initFrameCoordinator();
    return this._api.syncPace();
  }

  renderFrame() {
    if (!this._loopInitialized) this.initFrameCoordinator();
    return this._api.renderFrame();
  }

  tick() {
    if (!this._loopInitialized) this.initFrameCoordinator();
    return this._api.tick();
  }

  _onConfigProgress(info) {
    if (!this.boot || typeof this.boot.setProgress !== "function" || !info) return;
    if (info.phase === "manifest") {
      this.boot.setProgress(10, { stageKey: "stageManifest" });
      return;
    }
    if (info.phase === "manifest_done") {
      this.boot.setProgress(12, {
        stageKey: "stageConfig",
        params: { loaded: 0, total: info.total || 0 }
      });
      return;
    }
    if (info.phase === "file") {
      const total = Math.max(1, info.total || 1);
      const loaded = Math.min(total, info.loaded || 0);
      const pct = 12 + (loaded / total) * 20;
      this.boot.setProgress(pct, {
        stageKey: "stageConfigFile",
        params: { file: info.file || info.key || "", loaded, total }
      });
    }
  }

  _initMountedSubsystems(ctx) {
    ctx.world.textures.init();
    ctx.world.lighting.init();
    ctx.world.shops.init();
    ctx.world.tenements.init();
    ctx.world.traffic.init();
    ctx.world.atmosphere.init();
    ctx.entities.rigs.init();
    ctx.entities.crowd.init();
    ctx.entities.alleyEvents.init();
    ctx.streaming.batchPacker.init();
    ctx.streaming.culler.init();
    ctx.streaming.streams.init();
    ctx.gameplay.collision.init();
    ctx.gameplay.player.init();
    ctx.gameplay.pathfinder.init();
    ctx.gameplay.delivery.init();
    ctx.audio.init();
    ctx.ui.i18n.init();
    ctx.ui.minimap.init();
    ctx.ui.hud.init();
    if (typeof ctx.sealBusShape === "function") ctx.sealBusShape();
    this.initFrameCoordinator();
  }

  _getMountPlan(ctx) {
    return [
      {
        stageKey: "stageSiteLighting",
        startPct: 36,
        endPct: 42,
        run: () => {
          ctx.gameplay.collision.runStage(0);
          ctx.world.lighting.runStage(0);
          ctx.world.tenements.runStage(0);
          ctx.world.lighting.runStage(1);
          ctx.world.tenements.runStage(1);
          ctx.world.lighting.runStage(2);
          ctx.world.tenements.runStage(2);
        }
      },
      {
        stageKey: "stageTexturesShops",
        startPct: 42,
        endPct: 50,
        run: () => {
          ctx.world.textures.runStage(0);
          ctx.world.tenements.runStage(3);
          ctx.world.shops.runStage(0);
          ctx.world.tenements.runStage(4);
          ctx.gameplay.collision.runStage(1);
          ctx.world.textures.runStage(1);
        }
      },
      {
        stageKey: "stageTenements",
        startPct: 50,
        endPct: 65,
        run: () => {
          ctx.world.tenements.runStage(5);
        }
      },
      {
        stageKey: "stageTraffic",
        startPct: 65,
        endPct: 70,
        run: () => {
          ctx.world.traffic.runStage(0);
          ctx.world.tenements.runStage(6);
        }
      },
      {
        stageKey: "stageAtmosphere",
        startPct: 70,
        endPct: 74,
        run: () => {
          ctx.ui.hud.runStage(0);
          ctx.gameplay.player.runStage(0);
          ctx.ui.hud.runStage(1);
          ctx.gameplay.player.runStage(1);
          ctx.ui.hud.runStage(2);
          ctx.ui.i18n.runStage(0);
          ctx.gameplay.player.runStage(2);
          ctx.ui.i18n.runStage(1);
          ctx.world.atmosphere.runStage(0);
          ctx.world.tenements.runStage(7);
          ctx.world.atmosphere.runStage(1);
        }
      },
      {
        stageKey: "stageFacades",
        startPct: 74,
        endPct: 81,
        run: () => {
          ctx.world.tenements.runStage(8);
        }
      },
      {
        stageKey: "stageCrowd",
        startPct: 81,
        endPct: 86,
        run: () => {
          ctx.entities.crowd.runStage(0);
          ctx.entities.rigs.runStage(0);
          ctx.entities.crowd.runStage(1);
          ctx.entities.alleyEvents.runStage(0);
          ctx.entities.crowd.runStage(2);
          ctx.entities.rigs.runStage(1);
          ctx.entities.crowd.runStage(3);
          ctx.entities.alleyEvents.runStage(1);
          ctx.entities.crowd.runStage(4);
        }
      },
      {
        stageKey: "stageGameplay",
        startPct: 86,
        endPct: 90,
        run: () => {
          ctx.world.atmosphere.runStage(2);
          ctx.audio.runStage(0);
          ctx.ui.hud.runStage(3);
          ctx.gameplay.collision.runStage(2);
          ctx.gameplay.player.runStage(3);
          ctx.gameplay.delivery.runStage(0);
          ctx.gameplay.pathfinder.runStage(0);
          ctx.gameplay.delivery.runStage(1);
          ctx.ui.minimap.runStage(0);
          ctx.gameplay.player.runStage(4);
          ctx.ui.hud.runStage(4);
          ctx.gameplay.player.runStage(5);
          ctx.gameplay.collision.runStage(3);
          ctx.entities.crowd.runStage(5);
          ctx.gameplay.collision.runStage(4);
          ctx.world.tenements.runStage(9);
          ctx.gameplay.collision.runStage(5);
          ctx.world.tenements.runStage(10);
        }
      },
      {
        stageKey: "stageStreaming",
        startPct: 90,
        endPct: 96,
        run: () => {
          ctx.streaming.batchPacker.runStage(0);
          ctx.streaming.culler.runStage(0);
          ctx.streaming.streams.runStage(0);
          ctx.streaming.batchPacker.runStage(1);
          ctx.streaming.streams.runStage(1);
          ctx.streaming.batchPacker.runStage(2);
          ctx.world.atmosphere.runStage(3);
          ctx.entities.alleyEvents.runStage(2);
          ctx.world.lighting.runStage(3);
          ctx.world.textures.runStage(2);
          this.runStage(0);
          ctx.world.lighting.runStage(4);
          ctx.world.traffic.runStage(1);
          ctx.streaming.culler.runStage(1);
          ctx.world.lighting.runStage(5);
          this.runStage(1);
          ctx.streaming.batchPacker.runStage(3);
          ctx.streaming.streams.runStage(2);
        }
      },
      {
        stageKey: "stageShaders",
        startPct: 96,
        endPct: 100,
        run: () => {
          this.runStage(2);
        }
      }
    ];
  }

  mount(ctx = this.context) {
    if (!ctx) return;
    this._initMountedSubsystems(ctx);
    const plan = this._getMountPlan(ctx);
    for (let i = 0; i < plan.length; i++) {
      const step = plan[i];
      if (this.boot && typeof this.boot.setProgress === "function") {
        this.boot.setProgress(step.startPct, { stageKey: step.stageKey });
      }
      step.run();
      if (step.stageKey !== "stageShaders" && this.boot && typeof this.boot.setProgress === "function") {
        this.boot.setProgress(step.endPct, { stageKey: step.stageKey });
      }
    }
    this._markReady();
  }

  async mountAsync(ctx = this.context, nextFrame = null) {
    if (!ctx) return;
    this._initMountedSubsystems(ctx);
    const plan = this._getMountPlan(ctx);
    for (let i = 0; i < plan.length; i++) {
      const step = plan[i];
      if (this.boot && typeof this.boot.refreshWatchdog === "function") {
        this.boot.refreshWatchdog(45000);
      }
      if (this.boot && typeof this.boot.setProgress === "function") {
        this.boot.setProgress(step.startPct, { stageKey: step.stageKey });
      }
      if (typeof nextFrame === "function") {
        await nextFrame();
      }
      step.run();
      if (step.stageKey !== "stageShaders" && this.boot && typeof this.boot.setProgress === "function") {
        this.boot.setProgress(step.endPct, { stageKey: step.stageKey });
      }
    }
    this._markReady();
  }

  raise(nextFrame = null) {
    const THREE = this.win ? this.win.THREE : (typeof globalThis !== "undefined" ? globalThis.THREE : undefined);
    if (!THREE || !THREE.OrbitControls) {
      this.boot.fail();
      return;
    }
    if (this.boot && typeof this.boot.setProgress === "function") {
      this.boot.setProgress(34, { stageKey: "stageCore" });
    }
    const build = () => {
      const ctx = this.initCore(THREE);
      this.initSubsystems(ctx);
      if (typeof nextFrame === "function") {
        return this.mountAsync(ctx, nextFrame);
      }
      this.mount(ctx);
    };
    if (typeof nextFrame === "function") {
      return nextFrame().then(build);
    }
    return build();
  }

  start() {
    this.boot.exposeWindowFallbacks();
    this.boot.applyInitialDom();
    this.boot.startWatchdog(25000);
    this.crtGlass.watch();

    const raf = (this.win && this.win.requestAnimationFrame)
      ? this.win.requestAnimationFrame.bind(this.win)
      : (fn) => setTimeout(fn, 16);
    const nextFrame = () => new Promise((resolve) => raf(resolve));

    const configPromise = this.config
      ? Promise.resolve(this.config)
      : this.configLoader.loadAll({
        onProgress: (info) => this._onConfigProgress(info)
      });

    return Promise.all([configPromise, nextFrame()])
      .then(([cfg]) => {
        const THREE = this.win && this.win.THREE;
        if (!THREE || !THREE.OrbitControls) {
          this.boot.fail();
          return;
        }
        this.applyConfig(cfg);
        this.boot.applyInitialDom();
        if (this.boot && typeof this.boot.setProgress === "function") {
          this.boot.setProgress(32, { stageKey: "raise" });
        } else {
          this.boot.setStage("raise");
        }
        if (this.boot && typeof this.boot.refreshWatchdog === "function") {
          this.boot.refreshWatchdog(45000);
        }
        return nextFrame().then(() => {
          return this.raise(nextFrame);
        });
      })
      .catch((err) => {
        console.error(err);
        this.boot.fail();
      });
  }

  dispose() {
    this._disposed = true;
    const cancelRaf = (this.win && this.win.cancelAnimationFrame)
      ? this.win.cancelAnimationFrame.bind(this.win)
      : (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame : null);
    if (this._rafId && cancelRaf) {
      cancelRaf(this._rafId);
      this._rafId = 0;
    }
    if (this._frameTimerId) {
      clearTimeout(this._frameTimerId);
      this._frameTimerId = 0;
    }
    if (this._unbindContext) {
      this._unbindContext();
      this._unbindContext = null;
    }
    if (this.boot && typeof this.boot.clearWatchdog === "function") {
      this.boot.clearWatchdog();
    }
    if (this.context && this.context.audio && typeof this.context.audio.dispose === "function") {
      this.context.audio.dispose();
    }
    if (this.context && this.context.renderEngine && typeof this.context.renderEngine.dispose === "function") {
      this.context.renderEngine.dispose();
    }
    if (this.crtGlass) {
      this.crtGlass.dispose();
    }
  }
}
