// Camera frustum, directional shadow-caster hold, wet-mirror reflection guard, skyline distance-hysteresis, and dynamic traffic culler.

export class FrustumCuller {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerStreaming("culler", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const pace = this.context.pace;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    let detailChunks, streetChunks, viewCullList, viewCullProj, viewCullFrustum, viewCullTmpSphere, viewShadowProj, viewShadowFrustum;
    let viewShadowHold, viewCullStats;



function initViewCull() {
  viewCullList.length = 0;
  scene.updateMatrixWorld(true);
  const skipRoots = new Set();
  const maybeRoots = [__bus.sky, __bus.ground, __bus.rain, __bus.splash, __bus.cutHelper, __bus.capGroup, __bus.widthGroup, __bus.labelGroup, __bus.vfx, __bus.airliner];
  for (let i = 0; i < maybeRoots.length; i++) {
    if (maybeRoots[i]) skipRoots.add(maybeRoots[i]);
  }
  if (typeof __bus.traffic !== "undefined" && __bus.traffic) {
    for (let i = 0; i < __bus.traffic.length; i++) if (__bus.traffic[i]) skipRoots.add(__bus.traffic[i]);
  }
  const skipMeshes = new Set();
  if (typeof __bus.shopStreams !== "undefined" && __bus.shopStreams) {
    for (let i = 0; i < __bus.shopStreams.length; i++) {
      const s = __bus.shopStreams[i];
      if (s) skipMeshes.add(s.mesh || s);
    }
  }
  if (typeof __bus.alleyStreams !== "undefined" && __bus.alleyStreams) {
    for (let i = 0; i < __bus.alleyStreams.length; i++) {
      const a = __bus.alleyStreams[i];
      if (a) skipMeshes.add(a.mesh || a);
    }
  }
  if (typeof __bus.alleyNets !== "undefined" && __bus.alleyNets) {
    for (let i = 0; i < __bus.alleyNets.length; i++) {
      const a = __bus.alleyNets[i];
      if (a) skipMeshes.add(a.mesh || a);
    }
  }
  function isSkipped(obj) {
    if (skipMeshes.has(obj)) return true;
    let p = obj;
    while (p) {
      if (skipRoots.has(p) || p.visible === false) return true;
      const u = p.userData || {};
      if (u.live || u.path || u.rig || u.alley || u.shopStay || u.roadSlab || u.holo) return true;
      p = p.parent;
    }
    return false;
  }
  function underRoads(obj) {
    let p = obj;
    while (p) {
      if (p === __bus.roads) return true;
      p = p.parent;
    }
    return false;
  }
  scene.traverse(function (obj) {
    if (!obj.isMesh || !obj.geometry || isSkipped(obj)) return;
    if (obj.isInstancedMesh) {
      if (!obj.count) return;
      if (!(obj.geometry.userData && obj.geometry.userData.scoped && obj.geometry.boundingSphere)) {
        __bus.scopeInstances(obj);
      }
    } else if (!obj.geometry.boundingSphere) {
      obj.geometry.computeBoundingSphere();
    }
    const bs = obj.geometry && obj.geometry.boundingSphere;
    if (!bs || !(bs.radius > 0)) return;
    const u = obj.userData || {};
    const onRoads = underRoads(obj);
    let reach = 112;
    let pad = 4.5;
    if (u.northKerb === 2) { reach = 102; pad = 4.0; }
    else if (u.northKerb === 1) { reach = 90; pad = 4.0; }
    else if (u.lod === "detail") { reach = 88; pad = 4.0; }
    else if (u.packed && !u.cityMass && !u.roof) { reach = 100; pad = 4.0; }
    else if (onRoads) { reach = 108; pad = 4.0; }
    const worldSphere = bs.clone().applyMatrix4(obj.matrixWorld);
    worldSphere.radius += pad;
    obj.frustumCulled = true;
    viewCullList.push({
      mesh: obj,
      sphere: worldSphere,
      reach: reach,
      isKit: !!u.kit,
      highSkyline: (worldSphere.center.y + worldSphere.radius) > 16,
      northKerb: u.northKerb || 0,
      cast: !!obj.castShadow
    });
  });
  viewCullStats.total = viewCullList.length;
}


function stepDetailChunks() {
  const street = __bus.walkMode && camera.position.y < 48;
  const streetLow = __bus.walkMode && !__bus.roofStay && camera.position.y < 14;
  viewShadowHold.length = 0;
  const shadowPass = !!(renderer.shadowMap && renderer.shadowMap.needsUpdate && __bus.sun.intensity >= 0.015);
  if (shadowPass) {
    __bus.sun.updateMatrixWorld();
    __bus.sun.target.updateMatrixWorld();
    const scam = __bus.sun.shadow.camera;
    scam.position.copy(__bus.sun.position);
    scam.lookAt(__bus.sun.target.position);
    scam.updateMatrixWorld(true);
    viewShadowProj.multiplyMatrices(scam.projectionMatrix, scam.matrixWorldInverse);
    viewShadowFrustum.setFromProjectionMatrix(viewShadowProj);
  }
  const cx = camera.position.x, cz = camera.position.z;
  __bus.refreshFigureView();
  const camFrustum = __bus.keeperView.frustum;
  const dynPad = (typeof __bus.streamMotion !== "undefined" && __bus.streamMotion && __bus.streamMotion.angLead > 0.002)
    ? Math.min(6.0, __bus.streamMotion.angLead * 24)
    : 0;

  let wetMirrorOn = false, roofMirrorOnly = false, wetMirrorY = 0;
  if (__bus.uWet.value > 0.03) {
    if (__bus.roofStay && __bus.roofStay.y != null) {
      if (camera.position.y > __bus.roofStay.y && camera.position.y <= pace.roofHigh) {
        wetMirrorOn = true;
        roofMirrorOnly = true;
        wetMirrorY = __bus.roofStay.y;
      }
    } else if (__bus.walkMode || camera.position.y <= pace.wetMaxAbove) {
      const reflY = __bus.walkMode
        ? (__bus.pourTopAt(__bus.walkX, __bus.walkZ) >= 0.24 ? 0.285 : (__bus.walkZ <= 0.10 && __bus.walkZ >= -3.24 ? __bus.NORTH_WALK_Y : (__bus.walkZ < -3.24 ? 0.085 : 0.015)))
        : 0.085;
      if (camera.position.y > reflY) {
        wetMirrorOn = true;
        wetMirrorY = reflY;
      }
    }
  }

  let vis = 0, hid = 0;
  for (let i = 0; i < viewCullList.length; i++) {
    const it = viewCullList[i];
    const m = it.mesh;
    const s = it.sphere;
    const heldVis = !m.userData.cullHeld && m.visible;
    let show = true;
    if (street) {
      const reach = (streetLow && it.isKit) ? (it.highSkyline ? 92 : 68) : it.reach;
      const dx = s.center.x - cx, dz = s.center.z - cz;
      const maxD = reach + s.radius + (heldVis ? 5.0 : 0);
      if (dx * dx + dz * dz > maxD * maxD) show = false;
    }
    if (show) {
      let inDirect = false;
      if (dynPad > 0) {
        viewCullTmpSphere.center.copy(s.center);
        viewCullTmpSphere.radius = s.radius + dynPad;
        inDirect = camFrustum.intersectsSphere(viewCullTmpSphere);
      } else {
        inDirect = camFrustum.intersectsSphere(s);
      }
      if (!inDirect) {
        let inMirror = false;
        if (wetMirrorOn && (!roofMirrorOnly || it.isKit || (m.layers.mask & 4) !== 0) && s.center.y + s.radius >= wetMirrorY - 0.5) {
          viewCullTmpSphere.center.set(s.center.x, 2 * wetMirrorY - s.center.y, s.center.z);
          viewCullTmpSphere.radius = s.radius + dynPad * 0.5;
          inMirror = camFrustum.intersectsSphere(viewCullTmpSphere);
        }
        if (!inMirror) show = false;
      }
    }
    if (!show) {
      if (m.visible) {
        m.visible = false;
        m.userData.cullHeld = 1;
      }
      if (shadowPass && it.cast && m.userData.cullHeld && viewShadowFrustum.intersectsSphere(s)) {
        viewShadowHold.push(m);
      }
      hid++;
    } else {
      if (m.userData.cullHeld) {
        m.visible = true;
        m.userData.cullHeld = 0;
      }
      if (m.visible) vis++;
    }
  }
  viewCullStats.visible = vis;
  viewCullStats.hidden = hid;

  // Dynamic traffic vehicles: frustum + distance toggle without pausing physics.
  let tVis = 0, tHid = 0;
  if (typeof __bus.traffic !== "undefined" && __bus.traffic) {
    for (let i = 0; i < __bus.traffic.length; i++) {
      const root = __bus.traffic[i];
      if (!root || root.userData._inVehiclePool) continue;
      const heldVis = !root.userData.cullHeld && root.visible;
      viewCullTmpSphere.center.set(root.position.x, root.position.y + 1.4, root.position.z);
      viewCullTmpSphere.radius = 6.5 + dynPad;
      let show = true;
      if (street) {
        const dx = root.position.x - cx, dz = root.position.z - cz;
        const maxTD = heldVis ? 116.5 : 111.5;
        if (dx * dx + dz * dz > maxTD * maxTD) show = false;
      }
      if (show && !camFrustum.intersectsSphere(viewCullTmpSphere)) {
        let inMirror = false;
        if (wetMirrorOn && !roofMirrorOnly && viewCullTmpSphere.center.y + viewCullTmpSphere.radius >= wetMirrorY - 0.5) {
          viewCullTmpSphere.center.y = 2 * wetMirrorY - viewCullTmpSphere.center.y;
          inMirror = camFrustum.intersectsSphere(viewCullTmpSphere);
        }
        if (!inMirror) show = false;
      }
      if (!show) {
        if (root.visible) {
          root.visible = false;
          root.userData.cullHeld = 1;
        }
        tHid++;
      } else {
        if (root.userData.cullHeld) {
          root.visible = true;
          root.userData.cullHeld = 0;
        }
        if (root.visible) tVis++;
      }
    }
  }
  viewCullStats.trafficVisible = tVis;
  viewCullStats.trafficHidden = tHid;
}

    this.context.expose({
      initViewCull: { get: () => initViewCull, enumerable: true, configurable: true },
      stepDetailChunks: { get: () => stepDetailChunks, enumerable: true, configurable: true },
      detailChunks: { get: () => detailChunks, set: (v) => { detailChunks = v; }, enumerable: true, configurable: true },
      streetChunks: { get: () => streetChunks, set: (v) => { streetChunks = v; }, enumerable: true, configurable: true },
      viewCullList: { get: () => viewCullList, set: (v) => { viewCullList = v; }, enumerable: true, configurable: true },
      viewShadowHold: { get: () => viewShadowHold, set: (v) => { viewShadowHold = v; }, enumerable: true, configurable: true },
      viewCullStats: { get: () => viewCullStats, set: (v) => { viewCullStats = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      initViewCull,
      stepDetailChunks
    };
    Object.defineProperties(this, {
      detailChunks: { get: () => detailChunks, set: (v) => { detailChunks = v; }, enumerable: true, configurable: true },
      streetChunks: { get: () => streetChunks, set: (v) => { streetChunks = v; }, enumerable: true, configurable: true },
      viewCullList: { get: () => viewCullList, set: (v) => { viewCullList = v; }, enumerable: true, configurable: true },
      viewShadowHold: { get: () => viewShadowHold, set: (v) => { viewShadowHold = v; }, enumerable: true, configurable: true },
      viewCullStats: { get: () => viewCullStats, set: (v) => { viewCullStats = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
detailChunks = [];
streetChunks = [];
__bus.city.traverse(obj => {
  if (obj.isInstancedMesh && obj.visible && obj.count > 0) __bus.scopeInstances(obj);
  const u = obj.userData || {};
  if (u.alley || u.shopStay) return;
  if (obj.isInstancedMesh && u.lod === "detail") detailChunks.push(obj);
  else if (obj.isInstancedMesh || u.cityMass) streetChunks.push(obj);
});
// Unified frustum + distance visibility controller.
// Tracks all static chunks (city, packMasses, packStatic, roads) and dynamic traffic
// using precomputed world-space bounding spheres so off-screen assets are disabled.
viewCullList = [];
viewCullProj = new THREE.Matrix4();
viewCullFrustum = new THREE.Frustum();
viewCullTmpSphere = new THREE.Sphere();
viewShadowProj = new THREE.Matrix4();
viewShadowFrustum = new THREE.Frustum();
viewShadowHold = [];
viewCullStats = { total: 0, visible: 0, hidden: 0, trafficVisible: 0, trafficHidden: 0 };
if (typeof window !== "undefined") window.__cullStats = viewCullStats;
      },
      // Stage 1
      () => {
initViewCull();
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  initViewCull(...args) {
    if (!this._initialized) this.init();
    return this._api.initViewCull(...args);
  }

  stepDetailChunks(...args) {
    if (!this._initialized) this.init();
    return this._api.stepDetailChunks(...args);
  }
  update() {
    return this.stepDetailChunks();
  }

  get stats() {
    if (!this._initialized) this.init();
    return this.viewCullStats;
  }

}
