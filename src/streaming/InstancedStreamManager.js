// Cell-culled shopfront & alley instanced VBO streaming, angular/linear velocity frustum guard bands, GPU attribute parking, and shader prewarm.

export class InstancedStreamManager {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerStreaming("streams", this);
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
    let shopStreams, shopCam, shopUnit, gpuStub, PARK_TEX_KEYS, streamMotion, alleyStreams, alleyNets;


function shopPieceBounds(geo) {
  const attr = geo && geo.attributes && geo.attributes.position;
  if (!attr) return { cx: 0, cy: 0, cz: 0, r: 0.25 };
  const hit = shopUnit.get(attr);
  if (hit) return hit;
  const a = attr.array;
  let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], y = a[i + 1], z = a[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
  let r2 = 0;
  for (let i = 0; i < a.length; i += 3) {
    const dx = a[i] - cx, dy = a[i + 1] - cy, dz = a[i + 2] - cz;
    const d = dx * dx + dy * dy + dz * dz;
    if (d > r2) r2 = d;
  }
  const bounds = { cx: cx, cy: cy, cz: cz, r: Math.sqrt(r2) || 0.2 };
  shopUnit.set(attr, bounds);
  return bounds;
}

function captureShopStreams() {
  const m = new THREE.Matrix4();
  const scl = new THREE.Vector3();
  __bus.city.children.forEach(mesh => {
    const stay = mesh.userData && mesh.userData.shopStay;
    const hours = mesh.userData && mesh.userData.shopHours;
    if (!stay || !mesh.isInstancedMesh || mesh.count < 1 || stay.length !== mesh.count) return;
    let inside = false, timed = false, hasPermStay = false;
    for (let i = 0; i < stay.length; i++) {
      if (!stay[i]) inside = true;
      if (hours && hours[i]) timed = true;
      if (stay[i] === 1 && !(hours && hours[i])) hasPermStay = true;
    }
    if (!inside && !timed) return;
    const n = mesh.count;
    const px = new Float32Array(n);
    const py = new Float32Array(n);
    const pz = new Float32Array(n);
    const pr = new Float32Array(n);
    const ub = shopPieceBounds(mesh.geometry);
    let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) {
      mesh.getMatrixAt(i, m);
      scl.setFromMatrixScale(m);
      const e = m.elements;
      const x = e[0] * ub.cx + e[4] * ub.cy + e[8] * ub.cz + e[12];
      const y = e[1] * ub.cx + e[5] * ub.cy + e[9] * ub.cz + e[13];
      const z = e[2] * ub.cx + e[6] * ub.cy + e[10] * ub.cz + e[14];
      const r = ub.r * Math.max(Math.abs(scl.x), Math.abs(scl.y), Math.abs(scl.z), 0.05);
      px[i] = x;
      py[i] = y;
      pz[i] = z;
      pr[i] = r;
      if (x - r < minX) minX = x - r;
      if (y - r < minY) minY = y - r;
      if (z - r < minZ) minZ = z - r;
      if (x + r > maxX) maxX = x + r;
      if (y + r > maxY) maxY = y + r;
      if (z + r > maxZ) maxZ = z + r;
    }
    const cellCx = (minX + maxX) * 0.5;
    const cellCy = (minY + maxY) * 0.5;
    const cellCz = (minZ + maxZ) * 0.5;
    let cellR = 0.25;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(px[i] - cellCx, py[i] - cellCy, pz[i] - cellCz) + pr[i];
      if (d > cellR) cellR = d;
    }
    const bay = mesh.userData.bayData || null;
    const trade = mesh.userData.shopTrade || null;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const col = mesh.instanceColor ? mesh.instanceColor.array : null;
    mesh.userData.shopStream = {
      stay: stay, hours: hours || null, trade: trade, px: px, py: py, pz: pz, pr: pr, n: n,
      cellCx: cellCx, cellCy: cellCy, cellCz: cellCz, cellR: cellR,
      hasPermStay: hasPermStay, permOnly: 0, anyDynamicShown: 0,
      base: mesh.instanceMatrix.array.slice(0, n * 16),
      color: col ? col.slice(0, n * 3) : null,
      shown: new Uint8Array(n),
      bay: bay ? bay.slice() : null,
      packedBay: bay ? new Array(n) : null,
      ids: new Uint32Array(n)
    };
    shopStreams.push(mesh);
  });
  for (let i = 0; i < shopStreams.length; i++) packShopStay(shopStreams[i]);
}

function gpuStubMat() {
  if (!gpuStub.mat) {
    gpuStub.mat = new THREE.InstancedBufferAttribute(new Float32Array(16), 16);
    gpuStub.mat.setUsage(THREE.DynamicDrawUsage);
  }
  return gpuStub.mat;
}

function gpuStubColor() {
  if (!gpuStub.col) {
    gpuStub.col = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
    gpuStub.col.setUsage(THREE.DynamicDrawUsage);
  }
  return gpuStub.col;
}

// The attribute has to be on a geometry the renderer has actually drawn,
// or dispose never reaches the buffer. A one-pixel target keeps this off
// the city picture.
function releaseGpuAttr(attr, asIndex) {
  if (!attr || !attr.array || !attr.array.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  // A wall index addresses every vertex of that wall. Drawing it here, against
  // three stand-in vertices, makes the driver reject the call. The triangle
  // only registers the geometry. The real buffer is named after the draw,
  // so dispose can drop it without another draw.
  let holdIndex = null;
  if (asIndex) {
    holdIndex = attr;
    geo.setIndex([0, 1, 2]);
  } else geo.setAttribute("release", attr);
  const holder = releaseGpuAttr.scene || (releaseGpuAttr.scene = new THREE.Scene());
  const mat = releaseGpuAttr.mat || (releaseGpuAttr.mat = new THREE.MeshBasicMaterial());
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  holder.add(mesh);
  const rt = releaseGpuAttr.rt || (releaseGpuAttr.rt = new THREE.WebGLRenderTarget(1, 1));
  const prevT = renderer.getRenderTarget();
  const prevA = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(rt);
  renderer.render(holder, camera);
  renderer.setRenderTarget(prevT);
  renderer.autoClear = prevA;
  holder.remove(mesh);
  if (holdIndex) geo.setIndex(holdIndex);
  geo.dispose();
}

function releaseGpuIndex(attr) {
  releaseGpuAttr(attr, true);
}

function meshNeedsInstColor(mesh) {
  if (!mesh) return false;
  if (mesh.instanceColor && mesh.instanceColor !== gpuStub.col) return true;
  if (mesh.material && __bus.instColorVariantSet.has(mesh.material)) return true;
  const ud = mesh.userData;
  if (ud && ((ud.shopStream && ud.shopStream.color) || (ud.alleyStream && ud.alleyStream.color))) return true;
  return !!(mesh.instanceColor === gpuStub.col);
}

function parkInstanceMesh(mesh, hardRelease) {
  // During active walk streaming, hide in-place and keep the high-water-mark VBO
  // so turning down an alley never triggers mid-frame GPU allocations or 1x1 FBO flushes.
  if (!hardRelease && __bus.walkMode) {
    mesh.count = 0;
    mesh.visible = false;
    return;
  }
  const keepColor = meshNeedsInstColor(mesh);
  if (mesh.userData.gpuParked) {
    if (keepColor && !mesh.instanceColor) mesh.instanceColor = gpuStubColor();
    mesh.count = 0;
    mesh.visible = false;
    return;
  }
  if (mesh.userData.gpuArmed) {
    const attrs = mesh.geometry && mesh.geometry.attributes;
    if (attrs) {
      for (const name in attrs) {
        const attr = attrs[name];
        if (!attr || !attr.isInstancedBufferAttribute || !attr.gpuHeld) continue;
        releaseGpuAttr(attr, false);
        attr.gpuHeld = 0;
      }
    }
    if (mesh.instanceMatrix === gpuStub.mat) mesh.instanceMatrix = null;
    if (mesh.instanceColor === gpuStub.col) mesh.instanceColor = null;
    mesh.dispose();
  }
  mesh.userData.gpuArmed = false;
  mesh.userData.gpuParked = true;
  mesh.instanceMatrix = gpuStubMat();
  mesh.instanceColor = keepColor ? gpuStubColor() : null;
  mesh.count = 0;
  mesh.visible = false;
}

function armInstanceMesh(mesh, count, colorCount) {
  const need = Math.max(count | 0, 1);
  const needColor = colorCount > 0 || !!(mesh.material && __bus.instColorVariantSet.has(mesh.material));
  const mat = mesh.instanceMatrix;
  const col = mesh.instanceColor;
  const have = mat && mat !== gpuStub.mat ? mat.count : 0;
  const haveC = needColor && col && col !== gpuStub.col ? col.count : 0;
  // Monotonic high-water mark: reuse existing VBO whenever it fits, growing with headroom to prevent thrashing.
  if (mesh.userData.gpuArmed && !mesh.userData.gpuParked && have >= need && (!needColor || haveC >= need)) return false;
  const cap = Math.max(need, Math.ceil(need * 1.35) + 16);
  if (mesh.userData.gpuArmed) {
    if (mesh.instanceMatrix === gpuStub.mat) mesh.instanceMatrix = null;
    if (mesh.instanceColor === gpuStub.col) mesh.instanceColor = null;
    if (mesh.instanceMatrix || mesh.instanceColor) mesh.dispose();
  }
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = needColor
    ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
    : null;
  if (needColor && colorCount < 1) mesh.instanceColor.array.fill(1);
  mesh.userData.gpuParked = false;
  mesh.userData.gpuArmed = true;
  return true;
}

function parkNet(net, hardRelease) {
  net.visible = false;
  if (!hardRelease && __bus.walkMode) return;
  if (net.userData.geoParked || !net.geometry) return;
  net.geometry.dispose();
  net.userData.geoParked = true;
}

function fitSheetAxis(mesh, n) {
  const geo = mesh.geometry;
  const cur = geo && geo.attributes && geo.attributes.sheetAxis;
  if (!cur) return null;
  const need = Math.max(n | 0, 1);
  const have = cur.count | 0;
  if (have >= need) {
    cur.gpuHeld = 1;
    return cur;
  }
  const cap = Math.max(need, Math.ceil(need * 1.35) + 16);
  if (cur.gpuHeld) {
    if (!__bus.walkMode) releaseGpuAttr(cur, false);
    cur.gpuHeld = 0;
  }
  const next = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  next.setUsage(THREE.DynamicDrawUsage);
  next.gpuHeld = 1;
  geo.setAttribute("sheetAxis", next);
  return next;
}

function noteParkTex(tex, shown, live, idle) {
  if (!tex || !tex.isTexture) return;
  if (tex === __bus.wetReflect.texture || tex === __bus.roofReflect.texture) return;
  if (shown) live.add(tex);
  else idle.add(tex);
}

function noteParkMat(mat, shown, live, idle) {
  if (!mat) return;
  for (let k = 0; k < PARK_TEX_KEYS.length; k++) noteParkTex(mat[PARK_TEX_KEYS[k]], shown, live, idle);
  const uniforms = mat.uniforms;
  if (!uniforms) return;
  for (const key in uniforms) {
    const value = uniforms[key] && uniforms[key].value;
    if (value && value.isTexture) noteParkTex(value, shown, live, idle);
    else if (value && value.isWebGLRenderTarget) noteParkTex(value.texture, shown, live, idle);
  }
}

// A hidden mesh keeps its canvas on the GPU until the texture is disposed.
// Anything a visible mesh, sprite, or line still samples is left in place.
function releaseUnusedTextures() {
  const live = new Set();
  const idle = new Set();
  scene.traverse(obj => {
    const mat = obj.material;
    if (!mat) return;
    if (!obj.isMesh && !obj.isSprite && !obj.isPoints && !obj.isLine) return;
    const shown = obj.visible && (!obj.isInstancedMesh || obj.count > 0);
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) noteParkMat(mat[i], shown, live, idle);
    } else noteParkMat(mat, shown, live, idle);
  });
  idle.forEach(tex => {
    if (live.has(tex) || !textureCanRebuild(tex)) return;
    tex.dispose();
  });
}

// A released canvas is a stub. The pixels exist only on the GPU, and a
// dispose would make the next bind call texImage2D with that stub.
function textureCanRebuild(tex) {
  if (!tex || !tex.isTexture || tex.isRenderTargetTexture) return false;
  if (tex.userData && tex.userData.srcReleased) return false;
  const img = tex.image;
  if (!img) return false;
  if (typeof img.getContext === "function") return img.width > 0 && img.height > 0;
  if (img.data && img.width > 0 && img.height > 0) return true;
  return typeof img.naturalWidth === "number" || typeof img.close === "function";
}

function stepStreamMotion(nowS) {
  if (!streamMotion.ready) {
    streamMotion.ready = true;
    streamMotion.lastT = nowS;
    streamMotion.pos.copy(camera.position);
    streamMotion.quat.copy(camera.quaternion);
    streamMotion.angVel = 0;
    streamMotion.angLead = 0;
    return;
  }
  const dt = nowS - streamMotion.lastT;
  if (dt <= 1e-4) return;
  streamMotion.lastT = nowS;
  const dot = Math.min(1, Math.abs(streamMotion.quat.dot(camera.quaternion)));
  const dTheta = dot >= 0.9999995 ? 0 : 2 * Math.acos(dot);
  const safeDt = Math.min(0.25, Math.max(0.004, dt));
  const instAngVel = dt > 0.35 ? 0 : (dTheta / safeDt);
  const decay = Math.exp(-safeDt * 11);
  streamMotion.angVel = Math.max(instAngVel, streamMotion.angVel * decay);
  streamMotion.angLead = Math.min(0.28, streamMotion.angVel * 0.065);
  streamMotion.pos.copy(camera.position);
  streamMotion.quat.copy(camera.quaternion);
}

function streamWetMirrorState() {
  const w = streamMotion.wet;
  w.on = false;
  w.y = 0;
  if (__bus.uWet.value > 0.03 && __bus.walkMode && !__bus.roofStay) {
    const reflY = __bus.pourTopAt(__bus.walkX, __bus.walkZ) >= 0.24
      ? 0.285
      : (__bus.walkZ <= 0.10 && __bus.walkZ >= -3.24 ? __bus.NORTH_WALK_Y : (__bus.walkZ < -3.24 ? 0.085 : 0.015));
    if (camera.position.y > reflY) {
      w.on = true;
      w.y = reflY;
    }
  }
  return w;
}

function packShopStay(mesh) {
  // Alley rooms stream with the walk camera. A front on the outer roads, or
  // on the open ground outside the wall, is marked stay and remains in the
  // aerial view. A shut gate on that front still draws; an open one does not.
  const s = mesh.userData.shopStream;
  s.permOnly = 0;
  s.anyDynamicShown = 0;
  const src = s.base;
  const ids = s.ids;
  let n = 0;
  for (let i = 0; i < s.n; i++) {
    s.shown[i] = 0;
    if (!s.stay[i]) continue;
    const flag = s.hours ? s.hours[i] : 0;
    const trade = s.trade ? s.trade[i] : 0;
    const shutGate = flag === 2 && !__bus.shopHourOn(1, trade);
    if (!shutGate && flag) continue;
    ids[n++] = i;
    s.shown[i] = 1;
  }
  if (n < 1) {
    s.lastN = 0;
    s.lastHash = 0;
    parkInstanceMesh(mesh);
    return;
  }
  let h = 2166136261;
  for (let p = 0; p < n; p++) h = Math.imul(h ^ ids[p], 16777619);
  const rearmed = armInstanceMesh(mesh, n, s.color ? n : 0);
  if (!rearmed && mesh.visible && mesh.count === n && s.lastN === n && s.lastHash === h) return;
  s.lastN = n;
  s.lastHash = h;
  const dst = mesh.instanceMatrix.array;
  const col = s.color ? mesh.instanceColor.array : null;
  for (let p = 0; p < n; p++) {
    const i = ids[p];
    const a = i * 16;
    const b = p * 16;
    for (let k = 0; k < 16; k++) dst[b + k] = src[a + k];
    if (col) {
      const ca = i * 3;
      const cb = p * 3;
      col[cb] = s.color[ca];
      col[cb + 1] = s.color[ca + 1];
      col[cb + 2] = s.color[ca + 2];
    }
    if (s.packedBay) s.packedBay[p] = s.bay[i];
  }
  mesh.visible = true;
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (col) mesh.instanceColor.needsUpdate = true;
  if (s.packedBay) mesh.userData.bayData = s.packedBay;
}

function packShopPermStay(mesh) {
  const s = mesh.userData.shopStream;
  if (!s.hasPermStay) {
    if (s.anyDynamicShown) {
      s.shown.fill(0);
      s.anyDynamicShown = 0;
    }
    s.permOnly = 1;
    if (s.lastN !== 0 || mesh.visible) {
      s.lastN = 0;
      s.lastHash = 0;
      parkInstanceMesh(mesh);
    }
    return;
  }
  if (s.permOnly && !s.anyDynamicShown) return;
  const src = s.base;
  const ids = s.ids;
  let n = 0;
  for (let i = 0; i < s.n; i++) {
    const flag = s.hours ? s.hours[i] : 0;
    const show = !flag && s.stay[i] === 1;
    s.shown[i] = show ? 1 : 0;
    if (show) ids[n++] = i;
  }
  s.permOnly = 1;
  s.anyDynamicShown = 0;
  if (n < 1) {
    s.lastN = 0;
    s.lastHash = 0;
    parkInstanceMesh(mesh);
    return;
  }
  let h = 2166136261;
  for (let p = 0; p < n; p++) h = Math.imul(h ^ ids[p], 16777619);
  const rearmed = armInstanceMesh(mesh, n, s.color ? n : 0);
  if (!rearmed && mesh.visible && mesh.count === n && s.lastN === n && s.lastHash === h) return;
  s.lastN = n;
  s.lastHash = h;
  const dst = mesh.instanceMatrix.array;
  const col = s.color ? mesh.instanceColor.array : null;
  for (let p = 0; p < n; p++) {
    const i = ids[p];
    const a = i * 16;
    const b = p * 16;
    for (let k = 0; k < 16; k++) dst[b + k] = src[a + k];
    if (col) {
      const ca = i * 3;
      const cb = p * 3;
      col[cb] = s.color[ca];
      col[cb + 1] = s.color[ca + 1];
      col[cb + 2] = s.color[ca + 2];
    }
    if (s.packedBay) s.packedBay[p] = s.bay[i];
  }
  mesh.visible = true;
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (col) mesh.instanceColor.needsUpdate = true;
  if (s.packedBay) mesh.userData.bayData = s.packedBay;
}

function packShopMesh(mesh, angLead, wetOn, wetY) {
  const s = mesh.userData.shopStream;
  s.permOnly = 0;
  const src = s.base;
  const cam = camera.position;
  const ids = s.ids;
  const lead = angLead || 0;
  let n = 0;
  let dynShown = 0;
  for (let i = 0; i < s.n; i++) {
    const flag = s.hours ? s.hours[i] : 0;
    const trade = s.trade ? s.trade[i] : 0;
    if (flag && !__bus.shopHourOn(flag, trade)) {
      s.shown[i] = 0;
      continue;
    }
    let show = !flag && s.stay[i] === 1;
    if (!show) {
      const dx = s.px[i] - cam.x;
      const dy = s.py[i] - cam.y;
      const dz = s.pz[i] - cam.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const r0 = s.pr[i];
      const held = s.shown[i];
      const maxD = (held ? 108 : 96) + r0;
      if (d2 < maxD * maxD) {
        const dist = Math.sqrt(d2);
        const baseGuard = 1.65 + (0.095 + lead) * dist;
        const guard = held ? Math.max(2.6, baseGuard + 0.9) : baseGuard;
        __bus.keeperView.sphere.center.set(s.px[i], s.py[i], s.pz[i]);
        __bus.keeperView.sphere.radius = r0 + guard;
        show = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
        if (!show && wetOn && d2 < 42 * 42 && s.py[i] + r0 >= wetY - 0.5 && s.py[i] - r0 <= wetY + 14) {
          __bus.keeperView.sphere.center.y = 2 * wetY - s.py[i];
          __bus.keeperView.sphere.radius = r0 + 1.25;
          show = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
        }
      }
      if (show) dynShown = 1;
    }
    s.shown[i] = show ? 1 : 0;
    if (!show) continue;
    ids[n++] = i;
  }
  s.anyDynamicShown = dynShown;
  if (n < 1) {
    s.lastN = 0;
    s.lastHash = 0;
    parkInstanceMesh(mesh);
    return;
  }
  let h = 2166136261;
  for (let p = 0; p < n; p++) h = Math.imul(h ^ ids[p], 16777619);
  const rearmed = armInstanceMesh(mesh, n, s.color ? n : 0);
  if (!rearmed && mesh.visible && mesh.count === n && s.lastN === n && s.lastHash === h) return;
  s.lastN = n;
  s.lastHash = h;
  const dst = mesh.instanceMatrix.array;
  const col = s.color ? mesh.instanceColor.array : null;
  for (let p = 0; p < n; p++) {
    const a = ids[p] * 16;
    const b = p * 16;
    for (let k = 0; k < 16; k++) dst[b + k] = src[a + k];
    if (col) {
      const ca = ids[p] * 3;
      const cb = p * 3;
      col[cb] = s.color[ca];
      col[cb + 1] = s.color[ca + 1];
      col[cb + 2] = s.color[ca + 2];
    }
    if (s.packedBay) s.packedBay[p] = s.bay[ids[p]];
  }
  mesh.visible = true;
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (col) mesh.instanceColor.needsUpdate = true;
  if (s.packedBay) mesh.userData.bayData = s.packedBay;
}

function syncShopFronts() {
  const len = shopStreams.length;
  if (!len) return;
  const flipped = __bus.shopsHourFlip;
  __bus.shopsHourFlip = false;
  const stayBudget = pace.tier === 0 ? 48 : 96;
  if (!streetPropsLive()) {
    streamMotion.ready = false;
    streamMotion.angVel = 0;
    streamMotion.angLead = 0;
    if (shopCam.walk || flipped || !shopCam.stayPacked) {
      shopCam.walk = false;
      shopCam.stayPacked = true;
      shopCam.pending = true;
      shopCam.mode = "stay";
      shopCam.cursor = 0;
    }
    if (shopCam.pending && shopCam.mode === "stay") {
      const end = Math.min(len, shopCam.cursor + stayBudget);
      for (let i = shopCam.cursor; i < end; i++) packShopStay(shopStreams[i]);
      shopCam.cursor = end;
      if (end >= len) {
        shopCam.pending = false;
        if (!__bus.walkMode) releaseUnusedTextures();
      }
    }
    return;
  }
  const nowS = performance.now() * 0.001;
  stepStreamMotion(nowS);
  let startPass = false;
  if (flipped || !shopCam.walk || shopCam.mode !== "walk") {
    startPass = true;
  } else {
    const d2 = shopCam.pos.distanceToSquared(camera.position);
    const turned = Math.abs(shopCam.quat.dot(camera.quaternion));
    // Immediate restart on rapid turns (>= ~7.6 deg) or >= 2 m travel even mid-pass;
    // steady-state repacks fire at >= ~4.4 deg or >= 1.1 m capped at ~22 Hz.
    if (d2 >= 4.0 || turned <= 0.9978 || (nowS >= (shopCam.nextAt || 0) && (d2 >= 1.21 || turned <= 0.99926))) {
      startPass = true;
    }
  }
  if (!shopCam.todo || shopCam.todo.length !== len) {
    shopCam.todo = new Uint8Array(len);
    shopCam.farStart = 0;
  }
  if (startPass) {
    shopCam.nextAt = nowS + 0.045;
    shopCam.walk = true;
    shopCam.stayPacked = false;
    shopCam.mode = "walk";
    shopCam.pending = true;
    shopCam.cursor = 0;
    shopCam.todo.fill(1);
    shopCam.pos.copy(camera.position);
    shopCam.quat.copy(camera.quaternion);
  }
  if (!shopCam.pending) return;
  __bus.refreshFigureView();
  const wm = streamWetMirrorState();
  const cam = camera.position;
  const angLead = streamMotion.angLead;
  const farBudget = pace.tier === 0 ? 36 : 64;
  const todo = shopCam.todo;
  const startIdx = shopCam.farStart || 0;
  let farUsed = 0;
  let stillPending = 0;
  let nextStart = startIdx;
  for (let step = 0; step < len; step++) {
    const idx = (startIdx + step) % len;
    if (!todo[idx]) continue;
    const mesh = shopStreams[idx];
    const s = mesh.userData.shopStream;
    const cdx = s.cellCx - cam.x;
    const cdy = s.cellCy - cam.y;
    const cdz = s.cellCz - cam.z;
    const cd2 = cdx * cdx + cdy * cdy + cdz * cdz;
    const maxCellD = 108 + s.cellR;
    let cellVis = cd2 < maxCellD * maxCellD;
    let cDist = 0;
    if (cellVis) {
      cDist = Math.sqrt(cd2);
      const maxGuard = Math.max(2.6, 1.65 + (0.095 + angLead) * (cDist + s.cellR) + 0.9);
      __bus.keeperView.sphere.center.set(s.cellCx, s.cellCy, s.cellCz);
      __bus.keeperView.sphere.radius = s.cellR + maxGuard;
      cellVis = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
      if (!cellVis && wm.on && cDist - s.cellR < 42 && s.cellCy + s.cellR >= wm.y - 0.5 && s.cellCy - s.cellR <= wm.y + 14) {
        __bus.keeperView.sphere.center.y = 2 * wm.y - s.cellCy;
        __bus.keeperView.sphere.radius = s.cellR + 1.5;
        cellVis = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
      }
    }
    if (!cellVis) {
      packShopPermStay(mesh);
      todo[idx] = 0;
      continue;
    }
    // Always pack nearby visible cells (within 56 m) atomically on Frame 0 so storefronts never assemble piece-by-piece.
    if (cDist - s.cellR <= 56) {
      packShopMesh(mesh, angLead, wm.on, wm.y);
      todo[idx] = 0;
      continue;
    }
    if (farUsed < farBudget) {
      packShopMesh(mesh, angLead, wm.on, wm.y);
      todo[idx] = 0;
      farUsed++;
      nextStart = (idx + 1) % len;
    } else {
      if (!stillPending) nextStart = idx;
      stillPending++;
    }
  }
  shopCam.farStart = nextStart;
  shopCam.cursor = stillPending ? nextStart : len;
  shopCam.pending = stillPending > 0;
}

function captureAlleyStreams() {
  const m = new THREE.Matrix4();
  __bus.city.updateMatrixWorld(true);
  __bus.city.traverse(mesh => {
    if (!mesh.userData) return;
    if (!mesh.isInstancedMesh) {
      if (mesh.userData.alley && mesh.isMesh) {
        if (mesh.geometry) {
          if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
          if (mesh.geometry.boundingSphere) {
            const ns = mesh.geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
            if (!(ns.radius > 0)) ns.radius = 2.4;
            mesh.userData.netSphere = ns;
          }
        }
        alleyNets.push(mesh);
      }
      return;
    }
    if (!mesh.userData.alley && !mesh.userData.cageProp) return;
    if (mesh.count < 1 || !mesh.instanceMatrix) return;
    const n = mesh.count;
    const px = new Float32Array(n);
    const py = new Float32Array(n);
    const pz = new Float32Array(n);
    const pr = new Float32Array(n);
    const ub = shopPieceBounds(mesh.geometry);
    let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) {
      mesh.getMatrixAt(i, m);
      const e = m.elements;
      const x = e[0] * ub.cx + e[4] * ub.cy + e[8] * ub.cz + e[12];
      const y = e[1] * ub.cx + e[5] * ub.cy + e[9] * ub.cz + e[13];
      const z = e[2] * ub.cx + e[6] * ub.cy + e[10] * ub.cz + e[14];
      const sx = Math.hypot(e[0], e[1], e[2]);
      const sy = Math.hypot(e[4], e[5], e[6]);
      const sz = Math.hypot(e[8], e[9], e[10]);
      const r = ub.r * Math.max(sx, sy, sz, 0.05) + 0.35;
      px[i] = x;
      py[i] = y;
      pz[i] = z;
      pr[i] = r;
      if (x - r < minX) minX = x - r;
      if (y - r < minY) minY = y - r;
      if (z - r < minZ) minZ = z - r;
      if (x + r > maxX) maxX = x + r;
      if (y + r > maxY) maxY = y + r;
      if (z + r > maxZ) maxZ = z + r;
    }
    const cellCx = (minX + maxX) * 0.5;
    const cellCy = (minY + maxY) * 0.5;
    const cellCz = (minZ + maxZ) * 0.5;
    let cellR = 0.25;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(px[i] - cellCx, py[i] - cellCy, pz[i] - cellCz) + pr[i];
      if (d > cellR) cellR = d;
    }
    const col = mesh.instanceColor ? mesh.instanceColor.array : null;
    const axisAttr = mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.sheetAxis;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.userData.alleyStream = {
      n: n,
      px: px, py: py, pz: pz, pr: pr,
      cellCx: cellCx, cellCy: cellCy, cellCz: cellCz, cellR: cellR,
      base: mesh.instanceMatrix.array.slice(0, n * 16),
      color: col ? col.slice(0, n * 3) : null,
      axis: axisAttr ? axisAttr.array.slice(0) : null,
      pipe: mesh.userData.pipeAz ? mesh.userData.pipeAz.slice(0) : null,
      pipeLive: mesh.userData.pipeAz ? new Float32Array(n) : null,
      ids: new Uint32Array(n)
    };
    alleyStreams.push(mesh);
  });
}

function streetPropsLive() {
  if (!__bus.walkMode || camera.position.y >= 48) return false;
  if (!__bus.walkGlide) return true;
  const u = __bus.walkGlide.u || 0;
  return camera.position.y < 36 && u >= (__bus.walkGlide.direct ? 0.42 : 0.62);
}

function syncAlleyStreams() {
  const live = streetPropsLive();
  if (!live) {
    const hard = !__bus.walkMode;
    if (!syncAlleyStreams.parked || (hard && !syncAlleyStreams.hardParked)) {
      syncAlleyStreams.parked = true;
      syncAlleyStreams.hardParked = hard;
      for (let i = 0; i < alleyStreams.length; i++) parkInstanceMesh(alleyStreams[i], hard);
      for (let i = 0; i < alleyNets.length; i++) parkNet(alleyNets[i], hard);
    }
    if (!__bus.walkMode && syncAlleyStreams.texHeld !== 0) {
      releaseUnusedTextures();
      syncAlleyStreams.texHeld = 0;
    }
    return;
  }
  syncAlleyStreams.texHeld = 1;
  if (!syncAlleyStreams.cam) {
    syncAlleyStreams.cam = new THREE.Vector3();
    syncAlleyStreams.quat = new THREE.Quaternion();
  }
  const nowA = performance.now() * 0.001;
  stepStreamMotion(nowA);
  const wasParked = !!syncAlleyStreams.parked;
  const d2Cam = wasParked ? 1e9 : syncAlleyStreams.cam.distanceToSquared(camera.position);
  const turned = wasParked ? 0 : Math.abs(syncAlleyStreams.quat.dot(camera.quaternion));
  const moved = wasParked
    || d2Cam >= 4.0
    || turned <= 0.9978
    || (nowA >= (syncAlleyStreams.nextAt || 0) && (d2Cam >= 1.21 || turned <= 0.99926));
  syncAlleyStreams.parked = false;
  syncAlleyStreams.hardParked = false;
  if (!moved) return;
  syncAlleyStreams.nextAt = nowA + 0.045;
  syncAlleyStreams.cam.copy(camera.position);
  syncAlleyStreams.quat.copy(camera.quaternion);
  __bus.refreshFigureView();
  const wm = streamWetMirrorState();
  const angLead = streamMotion.angLead;
  const cam = camera.position;
  const baseReach = 82;
  for (let s = 0; s < alleyStreams.length; s++) {
    const mesh = alleyStreams[s];
    const rec = mesh.userData.alleyStream;
    const cdx = rec.cellCx - cam.x;
    const cdy = rec.cellCy - cam.y;
    const cdz = rec.cellCz - cam.z;
    const cd2 = cdx * cdx + cdy * cdy + cdz * cdz;
    const maxCellD = baseReach + rec.cellR;
    let cellVis = cd2 <= maxCellD * maxCellD;
    if (cellVis) {
      const cDist = Math.sqrt(cd2);
      const cellGuard = 1.65 + (0.095 + angLead) * (cDist + rec.cellR);
      __bus.keeperView.sphere.center.set(rec.cellCx, rec.cellCy, rec.cellCz);
      __bus.keeperView.sphere.radius = rec.cellR + cellGuard;
      cellVis = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
      if (!cellVis && wm.on && cDist - rec.cellR < 42 && rec.cellCy + rec.cellR >= wm.y - 0.5 && rec.cellCy - rec.cellR <= wm.y + 14) {
        __bus.keeperView.sphere.center.y = 2 * wm.y - rec.cellCy;
        __bus.keeperView.sphere.radius = rec.cellR + 1.5;
        cellVis = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
      }
    }
    if (!cellVis) {
      if (rec.lastN !== 0 || mesh.visible) {
        rec.lastN = 0;
        rec.lastHash = 0;
        parkInstanceMesh(mesh);
      }
      continue;
    }
    const src = rec.base;
    const ids = rec.ids;
    let n = 0;
    for (let i = 0; i < rec.n; i++) {
      const dx = rec.px[i] - cam.x;
      const dy = rec.py[i] - cam.y;
      const dz = rec.pz[i] - cam.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const r0 = rec.pr[i];
      const maxD = baseReach + r0;
      if (d2 > maxD * maxD) continue;
      const dist = Math.sqrt(d2);
      const guard = 1.65 + (0.095 + angLead) * dist;
      __bus.keeperView.sphere.center.set(rec.px[i], rec.py[i], rec.pz[i]);
      __bus.keeperView.sphere.radius = r0 + guard;
      let show = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
      if (!show && wm.on && d2 < 42 * 42 && rec.py[i] + r0 >= wm.y - 0.5 && rec.py[i] - r0 <= wm.y + 14) {
        __bus.keeperView.sphere.center.y = 2 * wm.y - rec.py[i];
        __bus.keeperView.sphere.radius = r0 + 1.25;
        show = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
      }
      if (!show) continue;
      ids[n++] = i;
    }
    if (!n) {
      rec.lastN = 0;
      rec.lastHash = 0;
      parkInstanceMesh(mesh);
      continue;
    }
    let h = 2166136261;
    for (let p = 0; p < n; p++) h = Math.imul(h ^ ids[p], 16777619);
    const rearmed = armInstanceMesh(mesh, n, rec.color ? n : 0);
    if (!rearmed && mesh.visible && mesh.count === n && rec.lastN === n && rec.lastHash === h) continue;
    rec.lastN = n;
    rec.lastHash = h;
    const dst = mesh.instanceMatrix.array;
    const col = rec.color ? mesh.instanceColor.array : null;
    const axis = rec.axis ? fitSheetAxis(mesh, n) : null;
    for (let p = 0; p < n; p++) {
      const a = ids[p] * 16;
      const b = p * 16;
      for (let k = 0; k < 16; k++) dst[b + k] = src[a + k];
      if (col) {
        const ca = ids[p] * 3;
        const cb = p * 3;
        col[cb] = rec.color[ca];
        col[cb + 1] = rec.color[ca + 1];
        col[cb + 2] = rec.color[ca + 2];
      }
      if (axis) axis.array[p] = rec.axis[ids[p]];
      if (rec.pipe) rec.pipeLive[p] = rec.pipe[ids[p]];
    }
    mesh.count = n;
    mesh.visible = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (col) mesh.instanceColor.needsUpdate = true;
    if (axis) axis.needsUpdate = true;
    if (rec.pipe) mesh.userData.pipeAz = rec.pipeLive;
  }
  for (let i = 0; i < alleyNets.length; i++) {
    const net = alleyNets[i];
    const ns = net.userData.netSphere;
    const nx = ns ? ns.center.x : net.position.x;
    const ny = ns ? ns.center.y : net.position.y;
    const nz = ns ? ns.center.z : net.position.z;
    const nr = ns ? ns.radius : 2.4;
    const dx = nx - cam.x;
    const dy = ny - cam.y;
    const dz = nz - cam.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const maxD = baseReach + nr;
    let show = d2 <= maxD * maxD;
    if (show) {
      const dist = Math.sqrt(d2);
      __bus.keeperView.sphere.center.set(nx, ny, nz);
      __bus.keeperView.sphere.radius = nr + 1.65 + (0.095 + angLead) * dist;
      show = __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
    }
    if (!show) parkNet(net);
    else {
      net.userData.geoParked = false;
      net.visible = true;
    }
  }
}

    this.context.expose({
      captureShopStreams: { get: () => captureShopStreams, enumerable: true, configurable: true },
      captureAlleyStreams: { get: () => captureAlleyStreams, enumerable: true, configurable: true },
      releaseGpuAttr: { get: () => releaseGpuAttr, enumerable: true, configurable: true },
      releaseGpuIndex: { get: () => releaseGpuIndex, enumerable: true, configurable: true },
      parkInstanceMesh: { get: () => parkInstanceMesh, enumerable: true, configurable: true },
      armInstanceMesh: { get: () => armInstanceMesh, enumerable: true, configurable: true },
      parkNet: { get: () => parkNet, enumerable: true, configurable: true },
      releaseUnusedTextures: { get: () => releaseUnusedTextures, enumerable: true, configurable: true },
      textureCanRebuild: { get: () => textureCanRebuild, enumerable: true, configurable: true },
      stepStreamMotion: { get: () => stepStreamMotion, enumerable: true, configurable: true },
      streamWetMirrorState: { get: () => streamWetMirrorState, enumerable: true, configurable: true },
      packShopStay: { get: () => packShopStay, enumerable: true, configurable: true },
      packShopPermStay: { get: () => packShopPermStay, enumerable: true, configurable: true },
      packShopMesh: { get: () => packShopMesh, enumerable: true, configurable: true },
      syncShopFronts: { get: () => syncShopFronts, enumerable: true, configurable: true },
      streetPropsLive: { get: () => streetPropsLive, enumerable: true, configurable: true },
      syncAlleyStreams: { get: () => syncAlleyStreams, enumerable: true, configurable: true },
      shopStreams: { get: () => shopStreams, set: (v) => { shopStreams = v; }, enumerable: true, configurable: true },
      shopCam: { get: () => shopCam, set: (v) => { shopCam = v; }, enumerable: true, configurable: true },
      alleyStreams: { get: () => alleyStreams, set: (v) => { alleyStreams = v; }, enumerable: true, configurable: true },
      alleyNets: { get: () => alleyNets, set: (v) => { alleyNets = v; }, enumerable: true, configurable: true },
      streamMotion: { get: () => streamMotion, set: (v) => { streamMotion = v; }, enumerable: true, configurable: true },
      PARK_TEX_KEYS: { get: () => PARK_TEX_KEYS, set: (v) => { PARK_TEX_KEYS = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      captureShopStreams,
      captureAlleyStreams,
      releaseGpuAttr,
      releaseGpuIndex,
      parkInstanceMesh,
      armInstanceMesh,
      parkNet,
      releaseUnusedTextures,
      textureCanRebuild,
      stepStreamMotion,
      streamWetMirrorState,
      packShopStay,
      packShopPermStay,
      packShopMesh,
      syncShopFronts,
      streetPropsLive,
      syncAlleyStreams
    };
    Object.defineProperties(this, {
      shopStreams: { get: () => shopStreams, set: (v) => { shopStreams = v; }, enumerable: true, configurable: true },
      shopCam: { get: () => shopCam, set: (v) => { shopCam = v; }, enumerable: true, configurable: true },
      alleyStreams: { get: () => alleyStreams, set: (v) => { alleyStreams = v; }, enumerable: true, configurable: true },
      alleyNets: { get: () => alleyNets, set: (v) => { alleyNets = v; }, enumerable: true, configurable: true },
      streamMotion: { get: () => streamMotion, set: (v) => { streamMotion = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
// Inside shopfronts and stair mouths. Outer roads are not in this list.
// An inside piece exists only in walk mode, and only while it sits in the frame.
shopStreams = [];
shopCam = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), walk: false };
// scopeInstances replaces each batch sphere with that cell. The walk
// test needs the piece itself, read from the shared vertex buffer.
shopUnit = new WeakMap();
gpuStub = {};
PARK_TEX_KEYS = ["map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap", "alphaMap", "aoMap", "lightMap", "bumpMap", "displacementMap", "envMap"];
streamMotion = {
  ready: false,
  lastT: 0,
  pos: new THREE.Vector3(),
  quat: new THREE.Quaternion(),
  angVel: 0,
  angLead: 0,
  wet: { on: false, y: 0 }
};
__bus.separateInstColorMaterials(scene);
captureShopStreams();
      },
      // Stage 1
      () => {
alleyStreams = [];
alleyNets = [];
captureAlleyStreams();
syncAlleyStreams();
      },
      // Stage 2
      () => {
// Pre-compile scene, rain, and representative citizen shaders during the boot screen
// so the first frame and walk-mode entry avoid lazy WebGL program compilation hitches.
(function prewarmShaders() {
  try {
    const names = Object.keys(__bus.STUDIO);
    let sample = null;
    for (let i = 0; i < names.length; i++) {
      const wear = __bus.STUDIO[names[i]];
      if (wear && wear.studioId) { sample = wear; break; }
    }
    const dummy = sample ? __bus.makeCitizen(sample) : null;
    if (dummy) {
      dummy.visible = true;
      scene.add(dummy);
    }
    const prevRain = __bus.rain ? __bus.rain.visible : false;
    const prevSplash = __bus.splash ? __bus.splash.visible : false;
    const prevDrip = typeof __bus.dripMesh !== "undefined" && __bus.dripMesh ? __bus.dripMesh.visible : false;
    const heldStreams = [];
    const seenMatVariants = new Set();
    const streamGroups = [
      typeof shopStreams !== "undefined" ? shopStreams : null,
      typeof alleyStreams !== "undefined" ? alleyStreams : null,
      typeof alleyNets !== "undefined" ? alleyNets : null
    ];
    for (let g = 0; g < streamGroups.length; g++) {
      const arr = streamGroups[g];
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const m = arr[i] && (arr[i].mesh || arr[i]);
        if (!m || !m.material) continue;
        if (m.isInstancedMesh && meshNeedsInstColor(m) && !m.instanceColor) m.instanceColor = gpuStubColor();
        const matKey = (Array.isArray(m.material) ? m.material.map(x => x && x.uuid).join(",") : m.material.uuid)
          + "|" + (m.isInstancedMesh ? 1 : 0)
          + "|" + (m.instanceColor ? 1 : 0)
          + "|" + (m.geometry && m.geometry.attributes && m.geometry.attributes.sheetAxis ? 1 : 0);
        if (seenMatVariants.has(matKey)) continue;
        seenMatVariants.add(matKey);
        if (!m.visible || (m.isInstancedMesh && m.count < 1)) {
          heldStreams.push({ mesh: m, vis: m.visible, count: m.isInstancedMesh ? m.count : 0 });
          m.visible = true;
          if (m.isInstancedMesh && m.count < 1) m.count = 1;
        }
      }
    }
    try {
      if (__bus.rain) __bus.rain.visible = true;
      if (__bus.splash) __bus.splash.visible = true;
      if (typeof __bus.dripMesh !== "undefined" && __bus.dripMesh) __bus.dripMesh.visible = true;
      camera.updateMatrixWorld();
      renderer.compile(scene, camera);
    } finally {
      for (let i = 0; i < heldStreams.length; i++) {
        const h = heldStreams[i];
        h.mesh.visible = h.vis;
        if (h.mesh.isInstancedMesh) h.mesh.count = h.count;
      }
      if (__bus.rain) __bus.rain.visible = prevRain;
      if (__bus.splash) __bus.splash.visible = prevSplash;
      if (typeof __bus.dripMesh !== "undefined" && __bus.dripMesh) __bus.dripMesh.visible = prevDrip;
    }
    if (pace.tier >= 1 && typeof __bus.stepWalkTexPrewarm === "function") {
      __bus.stepWalkTexPrewarm(1e6);
    }
    if (dummy) {
      if (typeof __bus.releaseCitizen === "function" && __bus.releaseCitizen(dummy)) {
        // Retained in citizenPool for immediate walk-entry reuse.
      } else {
        scene.remove(dummy);
        if (typeof __bus.disposeOwned === "function") __bus.disposeOwned(dummy);
      }
    }
  } catch (err) {}
})();
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  captureShopStreams(...args) {
    if (!this._initialized) this.init();
    return this._api.captureShopStreams(...args);
  }

  captureAlleyStreams(...args) {
    if (!this._initialized) this.init();
    return this._api.captureAlleyStreams(...args);
  }

  releaseGpuAttr(...args) {
    if (!this._initialized) this.init();
    return this._api.releaseGpuAttr(...args);
  }

  releaseGpuIndex(...args) {
    if (!this._initialized) this.init();
    return this._api.releaseGpuIndex(...args);
  }

  parkInstanceMesh(...args) {
    if (!this._initialized) this.init();
    return this._api.parkInstanceMesh(...args);
  }

  armInstanceMesh(...args) {
    if (!this._initialized) this.init();
    return this._api.armInstanceMesh(...args);
  }

  parkNet(...args) {
    if (!this._initialized) this.init();
    return this._api.parkNet(...args);
  }

  releaseUnusedTextures(...args) {
    if (!this._initialized) this.init();
    return this._api.releaseUnusedTextures(...args);
  }

  textureCanRebuild(...args) {
    if (!this._initialized) this.init();
    return this._api.textureCanRebuild(...args);
  }

  stepStreamMotion(...args) {
    if (!this._initialized) this.init();
    return this._api.stepStreamMotion(...args);
  }

  streamWetMirrorState(...args) {
    if (!this._initialized) this.init();
    return this._api.streamWetMirrorState(...args);
  }

  packShopStay(...args) {
    if (!this._initialized) this.init();
    return this._api.packShopStay(...args);
  }

  packShopPermStay(...args) {
    if (!this._initialized) this.init();
    return this._api.packShopPermStay(...args);
  }

  packShopMesh(...args) {
    if (!this._initialized) this.init();
    return this._api.packShopMesh(...args);
  }

  syncShopFronts(...args) {
    if (!this._initialized) this.init();
    return this._api.syncShopFronts(...args);
  }

  streetPropsLive(...args) {
    if (!this._initialized) this.init();
    return this._api.streetPropsLive(...args);
  }

  syncAlleyStreams(...args) {
    if (!this._initialized) this.init();
    return this._api.syncAlleyStreams(...args);
  }
}
