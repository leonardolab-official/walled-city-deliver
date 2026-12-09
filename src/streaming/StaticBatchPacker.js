// Quadrant mesh merging (packMasses, packStatic), instanced bounding spheres, dual-index view/walk LOD buffers, and resting matrix sleep.

import { SHEAR_K } from "../config/CityConstants.js";
export class StaticBatchPacker {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerStreaming("batchPacker", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const scene = this.context.renderEngine.scene;
    let cityLods, shearGeo;


// Tenement shells share a facade texture. Bake each block's tint and UV
// shift into one mesh per quadrant so the walls are a handful of draws.
// A click reads which source block owned the triangle. The source shells
// are not kept.
function packMasses() {
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  const drop = [];
  const kids = __bus.city.children.slice();
  for (let i = 0; i < kids.length; i++) {
    const mesh = kids[i];
    if (!mesh.isMesh || !mesh.geometry || !mesh.geometry.index) continue;
    const kind = mesh.geometry.userData && mesh.geometry.userData.pack;
    if (kind !== 1 && kind !== 2) continue;
    const facade = kind === 1 ? mesh.userData.facadeIndex : 0;
    const key = (kind === 2 ? "r" : facade) + ":" + __bus.blockQuad(mesh.position.x, mesh.position.z);
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, bucket = { kind, facade, list: [] });
    bucket.list.push(mesh);
    drop.push(mesh);
  }
  const pack = new THREE.Group();
  pack.matrixAutoUpdate = false;
  pack.updateMatrix();
  scene.add(pack);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const mats = [];
  buckets.forEach(bucket => {
    let nv = 0, ni = 0;
    bucket.list.forEach(mesh => {
      nv += mesh.geometry.attributes.position.count;
      ni += mesh.geometry.index.count;
    });
    const pos = new Float32Array(nv * 3);
    const nrm = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    const col = new Float32Array(nv * 3);
    const idx = new Uint32Array(ni);
    const spans = [];
    let vOff = 0, iOff = 0;
    bucket.list.forEach(mesh => {
      const g = mesh.geometry;
      const pa = g.attributes.position.array;
      const na = g.attributes.normal.array;
      const ua = g.attributes.uv ? g.attributes.uv.array : null;
      const ia = g.index.array;
      const mw = mesh.matrixWorld;
      nm.getNormalMatrix(mw);
      const tint = (g.userData && g.userData.packTint) || mesh.material.color;
      const map = mesh.material.map;
      const ox = map ? map.offset.x : 0, oy = map ? map.offset.y : 0;
      const rx = map ? map.repeat.x : 1, ry = map ? map.repeat.y : 1;
      const n = g.attributes.position.count;
      for (let p = 0; p < n; p++) {
        v.fromArray(pa, p * 3).applyMatrix4(mw);
        pos[(vOff + p) * 3] = v.x;
        pos[(vOff + p) * 3 + 1] = v.y;
        pos[(vOff + p) * 3 + 2] = v.z;
        v.fromArray(na, p * 3).applyMatrix3(nm).normalize();
        nrm[(vOff + p) * 3] = v.x;
        nrm[(vOff + p) * 3 + 1] = v.y;
        nrm[(vOff + p) * 3 + 2] = v.z;
        col[(vOff + p) * 3] = tint.r;
        col[(vOff + p) * 3 + 1] = tint.g;
        col[(vOff + p) * 3 + 2] = tint.b;
        if (ua) {
          uv[(vOff + p) * 2] = ua[p * 2] * rx + ox;
          uv[(vOff + p) * 2 + 1] = ua[p * 2 + 1] * ry + oy;
        }
      }
      if (bucket.kind === 1 && mesh.userData && (mesh.userData.hasRooms || mesh.userData.rooms)) {
        spans.push({ start: iOff / 3, count: ia.length / 3, data: mesh.userData });
      }
      for (let p = 0; p < ia.length; p++) idx[iOff + p] = ia[p] + vOff;
      iOff += ia.length;
      vOff += n;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    if (bucket.kind === 1) geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    if (geo.boundingSphere) geo.boundingSphere.radius += 1.5;
    let mat = __bus.addMass.roofMat;
    if (bucket.kind === 1) {
      const facade = bucket.facade || 0;
      if (!mats[facade]) {
        const tex = __bus.facades[facade];
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.needsUpdate = true;
        mats[facade] = new THREE.MeshStandardMaterial({
          map: tex, color: 0xffffff, vertexColors: true,
          roughness: 0.94, metalness: 0.02, clippingPlanes: __bus.clips
        });
        // The shells this replaces already carried the wall film. The packed
        // draw is the one on screen, so the concrete and the runoff live here.
        // Boards first, then the rain runs down them.
        __bus.attachFacadeStain(mats[facade]);
        __bus.attachWallFlow(mats[facade]);
      }
      mat = mats[facade];
    }
    const merged = new THREE.Mesh(geo, mat);
    merged.userData.packed = 1;
    if (bucket.kind === 1) merged.userData.cityMass = 1;
    if (spans.length) {
      merged.userData.pickSpans = spans;
      __bus.pickables.push(merged);
    }
    if (bucket.kind === 2) merged.userData.roof = 1;
    merged.castShadow = bucket.kind === 1;
    merged.receiveShadow = bucket.kind === 1;
    merged.matrixAutoUpdate = false;
    merged.updateMatrix();
    pack.add(merged);
  });
  const gone = new Set();
  drop.forEach(mesh => {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.visible = false;
    const src = mesh.material && mesh.material.map;
    if (src && __bus.facades.indexOf(src) < 0 && !gone.has(src)) {
      gone.add(src);
      src.image = null;
      src.mipmaps = [];
      src.dispose();
    }
    const geo = mesh.geometry;
    const packKind = geo && geo.userData && geo.userData.pack;
    // The packed roofs still draw with this material. Wall materials are
    // one block each, so those can go with the shell.
    if (mesh.material && mesh.material !== __bus.addMass.roofMat && mesh.material !== __bus.addMass.tempMat) mesh.material.dispose();
    mesh.material = null;
    // Dispose both wall shells and packed roofSlab source geometries; roofMirrorY only reads plain positions.
    if (geo && (packKind === 1 || packKind === 2)) {
      mesh.geometry = null;
      geo.dispose();
    }
    if (mesh.parent) mesh.parent.remove(mesh);
  });
  // Replace retained roof Mesh references with lightweight { position } records for roofMirrorY().
  for (let ri = 0; ri < __bus.roofMeshes.length; ri++) {
    const rm = __bus.roofMeshes[ri];
    if (rm && rm.position) __bus.roofMeshes[ri] = { position: { x: rm.position.x, y: rm.position.y, z: rm.position.z } };
  }
  const dropped = new Set(drop);
  for (let i = __bus.pickables.length - 1; i >= 0; i--) {
    if (dropped.has(__bus.pickables[i])) __bus.pickables.splice(i, 1);
  }
}

function scopeInstances(mesh) {
  const src = mesh.geometry;
  if (!src || !mesh.count) return;
  if (!src.boundingSphere) src.computeBoundingSphere();
  const base = src.boundingSphere;
  const mat = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const n = mesh.count;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    mesh.getMatrixAt(i, mat);
    p.copy(base.center).applyMatrix4(mat);
    cx += p.x; cy += p.y; cz += p.z;
  }
  cx /= n; cy /= n; cz /= n;
  let r = 0;
  for (let i = 0; i < n; i++) {
    mesh.getMatrixAt(i, mat);
    p.copy(base.center).applyMatrix4(mat);
    s.setFromMatrixScale(mat);
    const sc = Math.max(s.x, s.y, s.z);
    const d = Math.hypot(p.x - cx, p.y - cy, p.z - cz) + base.radius * sc;
    if (d > r) r = d;
  }
  r += Math.abs(SHEAR_K) * 80 + 4;
  const geo = new THREE.BufferGeometry();
  for (const name in src.attributes) geo.setAttribute(name, src.attributes[name]);
  if (src.index) geo.setIndex(src.index);
  geo.userData.scoped = 1;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), r);
  mesh.geometry = geo;
  mesh.frustumCulled = true;
}

// Cage frames and people stay drawn at every distance. Hiding them above a
// camera height made the city pop from a flat shell into a full model.
function packStatic() {
  scene.updateMatrixWorld(true);
  function moving(obj) {
    let p = obj;
    while (p) {
      if (p.visible === false) return true;
      const u = p.userData || {};
      if (u.live || u.path || u.rig || u.packed || u.alley || u.cageProp || p === __bus.cutHelper) return true;
      p = p.parent;
    }
    return false;
  }
  const buckets = new Map();
  scene.traverse(obj => {
    if (!obj.isMesh || obj.isInstancedMesh || moving(obj)) return;
    const g = obj.geometry;
    const mat = obj.material;
    if (!g || !g.attributes.position || !g.attributes.normal || !mat || Array.isArray(mat)) return;
    if (mat.transparent || mat.isShaderMaterial) return;
    const wp = new THREE.Vector3();
    obj.getWorldPosition(wp);
    const key = mat.uuid + ":" + (obj.castShadow ? 1 : 0) + (obj.receiveShadow ? 1 : 0) + ":" + __bus.blockQuad(wp.x, wp.z);
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, bucket = { mat, cast: !!obj.castShadow, receive: !!obj.receiveShadow, list: [] });
    bucket.list.push(obj);
  });
  const pack = new THREE.Group();
  pack.userData.packed = 1;
  pack.matrixAutoUpdate = false;
  pack.updateMatrix();
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const drop = [];
  let made = 0;
  buckets.forEach(bucket => {
    if (bucket.list.length < 2) return;
    let nv = 0, ni = 0;
    bucket.list.forEach(mesh => {
      const g = mesh.geometry;
      nv += g.attributes.position.count;
      ni += g.index ? g.index.count : g.attributes.position.count;
    });
    const pos = new Float32Array(nv * 3);
    const nrm = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    const idx = new Uint32Array(ni);
    let vOff = 0, iOff = 0;
    bucket.list.forEach(mesh => {
      const g = mesh.geometry;
      const pa = g.attributes.position.array;
      const na = g.attributes.normal.array;
      const ua = g.attributes.uv && g.attributes.uv.array;
      const ia = g.index && g.index.array;
      const n = g.attributes.position.count;
      nm.getNormalMatrix(mesh.matrixWorld);
      for (let p = 0; p < n; p++) {
        v.fromArray(pa, p * 3).applyMatrix4(mesh.matrixWorld);
        pos[(vOff + p) * 3] = v.x;
        pos[(vOff + p) * 3 + 1] = v.y;
        pos[(vOff + p) * 3 + 2] = v.z;
        v.fromArray(na, p * 3).applyMatrix3(nm).normalize();
        nrm[(vOff + p) * 3] = v.x;
        nrm[(vOff + p) * 3 + 1] = v.y;
        nrm[(vOff + p) * 3 + 2] = v.z;
        if (ua) {
          uv[(vOff + p) * 2] = ua[p * 2];
          uv[(vOff + p) * 2 + 1] = ua[p * 2 + 1];
        }
      }
      if (ia) {
        for (let p = 0; p < ia.length; p++) idx[iOff + p] = ia[p] + vOff;
        iOff += ia.length;
      } else {
        for (let p = 0; p < n; p++) idx[iOff + p] = vOff + p;
        iOff += n;
      }
      vOff += n;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    if (geo.boundingSphere) geo.boundingSphere.radius += 2;
    const merged = new THREE.Mesh(geo, bucket.mat);
    merged.userData.packed = 1;
    merged.castShadow = bucket.cast;
    merged.receiveShadow = bucket.receive;
    merged.matrixAutoUpdate = false;
    merged.updateMatrix();
    pack.add(merged);
    made++;
    bucket.list.forEach(mesh => drop.push(mesh));
  });
  drop.forEach(mesh => {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.visible = false;
    if (mesh.parent) mesh.parent.remove(mesh);
  });
  if (made) scene.add(pack);
  // Remove dropped static meshes from pickables before nulling/disposing their geometry.
  if (drop.length) {
    const droppedSet = new Set(drop);
    for (let i = __bus.pickables.length - 1; i >= 0; i--) {
      if (droppedSet.has(__bus.pickables[i])) __bus.pickables.splice(i, 1);
    }
  }
  // Dispose unshared source geometries from dropped static meshes so duplicate buffers do not linger in RAM.
  if (drop.length) {
    const liveGeos = new Set();
    liveGeos.add(__bus.unitBoxGeo);
    scene.traverse(obj => {
      if (obj.geometry) liveGeos.add(obj.geometry);
    });
    const disposed = new Set();
    for (let i = 0; i < drop.length; i++) {
      const g = drop[i].geometry;
      drop[i].geometry = null;
      if (g && !liveGeos.has(g) && !disposed.has(g)) {
        disposed.add(g);
        g.dispose();
      }
    }
  }
}

function halfCityIndex(geo, spans) {
  const idx = geo.index.array;
  const pos = geo.attributes.position.array;
  const nTri = (idx.length / 3) | 0;
  if (nTri < 48) return null;
  const areas = new Float32Array(nTri);
  for (let t = 0; t < nTri; t++) {
    const ia = idx[t * 3] * 3;
    const ib = idx[t * 3 + 1] * 3;
    const ic = idx[t * 3 + 2] * 3;
    const abx = pos[ib] - pos[ia], aby = pos[ib + 1] - pos[ia + 1], abz = pos[ib + 2] - pos[ia + 2];
    const acx = pos[ic] - pos[ia], acy = pos[ic + 1] - pos[ia + 1], acz = pos[ic + 2] - pos[ia + 2];
    const cx = aby * acz - abz * acy, cy = abz * acx - abx * acz, cz = abx * acy - aby * acx;
    areas[t] = cx * cx + cy * cy + cz * cz;
  }
  const order = new Uint32Array(nTri);
  for (let t = 0; t < nTri; t++) order[t] = t;
  order.sort(function (a, b) { return areas[b] - areas[a]; });
  const keepN = nTri >> 1;
  const kept = new Uint32Array(keepN);
  for (let i = 0; i < keepN; i++) kept[i] = order[i];
  kept.sort();
  const next = new Uint32Array(keepN * 3);
  for (let i = 0; i < keepN; i++) {
    const t = kept[i] * 3;
    const o = i * 3;
    next[o] = idx[t];
    next[o + 1] = idx[t + 1];
    next[o + 2] = idx[t + 2];
  }
  const viewSpans = [];
  if (spans && spans.length) {
    let cursor = 0;
    for (let s = 0; s < spans.length; s++) {
      const span = spans[s];
      const end = span.start + span.count;
      while (cursor < keepN && kept[cursor] < span.start) cursor++;
      const from = cursor;
      while (cursor < keepN && kept[cursor] < end) cursor++;
      const count = cursor - from;
      if (count > 0) viewSpans.push({ start: from, count: count, data: span.data });
    }
  }
  return { index: new THREE.Uint32BufferAttribute(next, 1), spans: viewSpans };
}

function applyCityLod(full) {
  for (let i = 0; i < cityLods.length; i++) {
    const rec = cityLods[i];
    const geo = rec.geo;
    const next = full ? geo.userData.fullIndex : geo.userData.viewIndex;
    const prev = geo.index;
    if (prev !== next) {
      geo.setIndex(next);
      // Skip synchronous 1x1 FBO flushes when entering walk mode so the camera glide starts immediately.
      if (applyCityLod.live && prev && !full) __bus.releaseGpuIndex(prev);
    }
    if (rec.fullSpans) rec.mesh.userData.pickSpans = full ? rec.fullSpans : rec.viewSpans;
  }
  applyCityLod.live = true;
}

function buildCityViewLod() {
  const seen = new Set();
  scene.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.visible) return;
    const geo = mesh.geometry;
    if (!geo || !geo.index || seen.has(geo)) return;
    if (!mesh.userData || !mesh.userData.cityMass) return;
    seen.add(geo);
    const half = halfCityIndex(geo, mesh.userData.pickSpans || null);
    if (!half) return;
    geo.userData.fullIndex = geo.index;
    geo.userData.viewIndex = half.index;
    cityLods.push({
      geo: geo,
      mesh: mesh,
      fullSpans: mesh.userData.pickSpans || null,
      viewSpans: half.spans
    });
  });
  applyCityLod(false);
}

function freezeStatic(obj) {
  if (!obj || (obj.userData && obj.userData.live)) return;
  if (obj.matrixAutoUpdate) {
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  }
  const ch = obj.children;
  for (let i = 0; i < ch.length; i++) freezeStatic(ch[i]);
}

function stillMatrixWorld(force) {
  if (force) THREE.Object3D.prototype.updateMatrixWorld.call(this, true);
}

// A hidden figure is not in the picture and not in the puddles. Skipping its
// bones until it is shown again leaves the pose that was last composed.
function dozeFigure(fig) {
  if (!fig) return;
  // A mesh that is still in the scene has to keep its place. Stubbing the
  // matrix left the last pose painted in the alley after the body had walked
  // on, and a turn of the camera showed that frozen figure.
  if (fig.visible) {
    wakeFigure(fig);
    return;
  }
  if (fig.userData.doze) return;
  fig.userData.doze = 1;
  fig.updateMatrixWorld = stillMatrixWorld;
}

// Waking is not an edge on the doze flag. The first time a body is in
// view that flag is still clear, and the old early return left the bind
// matrices up until the camera left and came back.
function wakeFigure(fig) {
  if (!fig) return;
  fig.userData.doze = 0;
  fig.updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
}

function flushFigure(fig) {
  if (!fig || fig.userData.doze) return;
  THREE.Object3D.prototype.updateMatrixWorld.call(fig, true);
}

    this.context.expose({
      packMasses: { get: () => packMasses, enumerable: true, configurable: true },
      scopeInstances: { get: () => scopeInstances, enumerable: true, configurable: true },
      packStatic: { get: () => packStatic, enumerable: true, configurable: true },
      halfCityIndex: { get: () => halfCityIndex, enumerable: true, configurable: true },
      applyCityLod: { get: () => applyCityLod, enumerable: true, configurable: true },
      buildCityViewLod: { get: () => buildCityViewLod, enumerable: true, configurable: true },
      freezeStatic: { get: () => freezeStatic, enumerable: true, configurable: true },
      stillMatrixWorld: { get: () => stillMatrixWorld, enumerable: true, configurable: true },
      dozeFigure: { get: () => dozeFigure, enumerable: true, configurable: true },
      wakeFigure: { get: () => wakeFigure, enumerable: true, configurable: true },
      flushFigure: { get: () => flushFigure, enumerable: true, configurable: true },
      cityLods: { get: () => cityLods, set: (v) => { cityLods = v; }, enumerable: true, configurable: true },
      shearGeo: { get: () => shearGeo, set: (v) => { shearGeo = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      packMasses,
      scopeInstances,
      packStatic,
      halfCityIndex,
      applyCityLod,
      buildCityViewLod,
      freezeStatic,
      stillMatrixWorld,
      dozeFigure,
      wakeFigure,
      flushFigure
    };
    Object.defineProperties(this, {
      cityLods: { get: () => cityLods, set: (v) => { cityLods = v; }, enumerable: true, configurable: true },
      shearGeo: { get: () => shearGeo, set: (v) => { shearGeo = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
packMasses();
      },
      // Stage 1
      () => {
packStatic();
// View mode keeps the big wall faces and drops the smaller half of the
// shell triangles. Walk and cat put the full index back.
cityLods = [];
buildCityViewLod();
      },
      // Stage 2
      () => {
freezeStatic(__bus.city);
shearGeo = new Set();
__bus.city.traverse(obj => {
  if (obj.isInstancedMesh) return;
  const g = obj.geometry;
  if (!g || g.userData.scoped || shearGeo.has(g)) return;
  shearGeo.add(g);
  if (!g.boundingSphere) g.computeBoundingSphere();
  g.boundingSphere.radius += Math.abs(SHEAR_K) * g.boundingSphere.radius + 1.2;
});
      },
      // Stage 3
      () => {
// The scene root was forcing every matrix in the city on every frame, including
// walls that have not moved since they were built. Rigid parts of a bus or the
// aircraft stay frozen too: the root still moves, and that movement refreshes
// the body. Bones, wheels, the shell, the rain and the sky keep composing.
(function restMatrices() {
  const keep = new Set();
  function hold(obj) { if (obj) keep.add(obj); }
  hold(__bus.sky); hold(__bus.sun); hold(__bus.sun && __bus.sun.target); hold(__bus.fill); hold(__bus.rain); hold(__bus.splash);
  function freezeBranch(obj) {
    if (!obj) return;
    if (obj.userData && obj.userData.rig) return;
    if (!keep.has(obj) && obj.matrixAutoUpdate) {
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
    }
    const kids = obj.children;
    for (let i = 0; i < kids.length; i++) freezeBranch(kids[i]);
  }
  function relax(obj) {
    if (!obj) return;
    const ud = obj.userData || {};
    if (ud.rig) return;
    if (ud.ride) {
      const ride = ud.ride;
      hold(obj);
      hold(ride.shell);
      if (ride.wheels) for (let i = 0; i < ride.wheels.length; i++) hold(ride.wheels[i]);
      hold(ride.crank);
      if (ride.pedals) for (let i = 0; i < ride.pedals.length; i++) hold(ride.pedals[i].pedal);
      if (ride.riders) for (let i = 0; i < ride.riders.length; i++) hold(ride.riders[i]);
      freezeBranch(obj);
      return;
    }
    if (ud.beacons) {
      hold(obj);
      freezeBranch(obj);
      return;
    }
    if (ud.live || keep.has(obj)) return;
    if (obj.matrixAutoUpdate) {
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
    }
    const kids = obj.children;
    for (let i = 0; i < kids.length; i++) relax(kids[i]);
  }
  function branchStill(obj) {
    if (obj.matrixAutoUpdate) return false;
    const kids = obj.children;
    for (let i = 0; i < kids.length; i++) if (!branchStill(kids[i])) return false;
    return true;
  }
  function seal(obj) {
    const kids = obj.children;
    for (let i = 0; i < kids.length; i++) {
      const child = kids[i];
      if (child.matrixAutoUpdate) continue;
      if (branchStill(child)) child.updateMatrixWorld = stillMatrixWorld;
      else seal(child);
    }
  }
  relax(scene);
  scene.updateMatrixWorld(true);
  scene.matrixAutoUpdate = false;
  scene.matrixWorldNeedsUpdate = false;
  seal(scene);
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

  packMasses(...args) {
    if (!this._initialized) this.init();
    return this._api.packMasses(...args);
  }

  scopeInstances(...args) {
    if (!this._initialized) this.init();
    return this._api.scopeInstances(...args);
  }

  packStatic(...args) {
    if (!this._initialized) this.init();
    return this._api.packStatic(...args);
  }

  halfCityIndex(...args) {
    if (!this._initialized) this.init();
    return this._api.halfCityIndex(...args);
  }

  applyCityLod(...args) {
    if (!this._initialized) this.init();
    return this._api.applyCityLod(...args);
  }

  buildCityViewLod(...args) {
    if (!this._initialized) this.init();
    return this._api.buildCityViewLod(...args);
  }

  freezeStatic(...args) {
    if (!this._initialized) this.init();
    return this._api.freezeStatic(...args);
  }

  stillMatrixWorld(...args) {
    if (!this._initialized) this.init();
    return this._api.stillMatrixWorld(...args);
  }

  dozeFigure(...args) {
    if (!this._initialized) this.init();
    return this._api.dozeFigure(...args);
  }

  wakeFigure(...args) {
    if (!this._initialized) this.init();
    return this._api.wakeFigure(...args);
  }

  flushFigure(...args) {
    if (!this._initialized) this.init();
    return this._api.flushFigure(...args);
  }
}
