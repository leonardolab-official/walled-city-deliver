// Phase 2 OOP Runtime Coordinator: orchestrates the 12 World, Entity, and Streaming OOP subsystems
// alongside the remaining Gameplay, Audio, and HUD logic slated for extraction in Phase 3.

import { SITE_W, SITE_D, FLOOR_H, MAX_F, ROOF_H, SHEAR_K, ISO_AIR_FOV, USES } from "../config/CityConstants.js";
import { BOOT_STRINGS as BOOT } from "../core/BootManager.js";
export class CityRuntime {
  constructor(context) {
    this.context = context;
    this._unbindContext = null;
    this._initialized = false;
    this._stages = [];
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const { renderEngine, boot } = this.context;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const handset = this.context.device.handset;
    const glInfo = { name: this.context.device.gpuName, tier: this.context.device.initialTier };
    const tier = this.context.device.tier;
    const pace = this.context.pace;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    const controls = this.context.renderEngine.controls;
    const drs = this.context.drs.state;
    const fitBuffer = (cssW, cssH) => this.context.drs.fitBuffer(cssW, cssH);
    const drsSyncTier = () => this.context.drs.syncTier();
    const stepDrs = (fdt) => this.context.drs.step(fdt);
    const holdCameraAboveFloor = () => this.context.renderEngine.holdCameraAboveFloor();
    const preferredLang = () => this.context.boot.preferredLang();
    const dismissBoot = () => this.context.boot.dismissBoot();
    const dismissTitles = () => this.context.boot.dismissTitles();
    const flushGlass = (mutations) => this.context.crtGlass.flush(mutations);
    let glContextLost = renderEngine.contextLost;
    let shadowWarm = renderEngine.shadowWarm;
    let runtimeReady = false;
    let viewSolids, VIEW_ZOOM_MIN, VIEW_WALL, VIEW_ROOF, walkSolids, clutterSolids, clutterGrid, WALK_GRID_PAD;
    let WALK_GRID_OX, WALK_GRID_OZ, WALK_GRID_W, WALK_GRID_H, walkSolidFlat, walkSolidExtra, walkSolidGridLen, clutterFlat;
    let WALK_R, roofMeshes, roofDecks, roofDoors, roofDeck, roofStay, roofOffer, roofQ;
    let cutHelper, roomGeo, roomMeshes, dummy, uiText, fitDockGen, activeZone, activePick;
    let walkMode, deliveryOn, walkYaw, walkPitch, walkX, walkZ, walkHeld, lookDrag;
    let walkReturn, CHAPTER, along, zoneViews, ENTRY_NPC_CLEAR_R, walkGlide, walkPinned, walkHome;
    let viewGlide, fitCardGen, views, airHeld, streetNote, ray, pointer, sheetPortrait;
    let hudLayoutGen, canvasRectCache, I18N, lang, pointerX, pointerY, AUDIO_STORE_SFX, AUDIO_STORE_BGM;
    let rainSound, bgmState, BGM_CHORDS, BGM_BASS, BGM_MELODY, rainSndBox, bgmSndBox, WALK_KERB_N;
    let WALK_KERB_S, ROOF_PAD, ROOF_EDGE, roofBridgeWalk, walkCamState, groundPropPool, RUN_CARGO, RUN_ITEM;
    let RUN_KIND_ITEM, RUN_COPY, SHIFT_SECS, START_PURSE, FARE_BASE, run, RUN_SHOP_NAMES, RUN_TIERS;
    let DAY_START, runBurstPool, runFxDomPool, RECEIVER_VIEW_MAX, RECEIVER_DROP_DIST, runArrowPool, RECEIVER_NEAR, runHoloPool;
    let HOLO_SHOW_DIST, HOLO_PARK_DIST, runNav, runArrowDomPool, miniMap, ONBOARD_STORE_KEY, onboardSeenMem, stickEl;
    let stickKnob, stickVec, stickPointer, stickRect, canvasReleasePass, canvasReleaseWalk;


function noteViewSolid(x, z, w, d, top) {
  viewSolids.push({ x: x, z: z, x2: x + w, z2: z + d, top: top });
}

function viewRaySpan(ox, oy, oz, dx, dy, dz, x0, x1, y0, y1, z0, z1) {
  let t0 = -1e9, t1 = 1e9, ta, tb, s;
  if (dx > -1e-8 && dx < 1e-8) { if (ox < x0 || ox > x1) return null; }
  else {
    ta = (x0 - ox) / dx; tb = (x1 - ox) / dx;
    if (ta > tb) { s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  if (dy > -1e-8 && dy < 1e-8) { if (oy < y0 || oy > y1) return null; }
  else {
    ta = (y0 - oy) / dy; tb = (y1 - oy) / dy;
    if (ta > tb) { s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  if (dz > -1e-8 && dz < 1e-8) { if (oz < z0 || oz > z1) return null; }
  else {
    ta = (z0 - oz) / dz; tb = (z1 - oz) / dz;
    if (ta > tb) { s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

function holdViewOutside() {
  if (walkMode) {
    controls.minDistance = VIEW_ZOOM_MIN;
    return;
  }
  const eye = camera.position;
  const aim = controls.target;
  const s = holdViewOutside.stamp || (holdViewOutside.stamp = new Float32Array(7));
  if (s[6] === 1 &&
      Math.abs(s[0] - eye.x) < 0.02 && Math.abs(s[1] - eye.y) < 0.02 && Math.abs(s[2] - eye.z) < 0.02 &&
      Math.abs(s[3] - aim.x) < 0.02 && Math.abs(s[4] - aim.y) < 0.02 && Math.abs(s[5] - aim.z) < 0.02) return;
  function markHold() {
    s[0] = eye.x; s[1] = eye.y; s[2] = eye.z;
    s[3] = aim.x; s[4] = aim.y; s[5] = aim.z;
    s[6] = 1;
  }
  for (let pass = 0; pass < 64; pass++) {
    let dx = eye.x - aim.x, dy = eye.y - aim.y, dz = eye.z - aim.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-4) { markHold(); return; }
    dx /= dist; dy /= dist; dz /= dist;
    let near = VIEW_ZOOM_MIN, push = 0;
    const ox = aim.x, oy = aim.y, oz = aim.z;
    for (let i = 0; i < viewSolids.length; i++) {
      const b = viewSolids[i];
      const hit = viewRaySpan(
        ox, oy, oz, dx, dy, dz,
        b.x - VIEW_WALL, b.x2 + VIEW_WALL, -4, b.top + VIEW_ROOF, b.z - VIEW_WALL, b.z2 + VIEW_WALL
      );
      if (!hit || hit[1] <= 0.02) continue;
      const t0 = hit[0] < 0 ? 0 : hit[0];
      const t1 = hit[1];
      if (dist > t0 - 0.05 && dist < t1 + 0.05) {
        if (t1 + 0.05 > push) push = t1 + 0.05;
      } else if (t1 + 0.05 < dist && t1 + 0.05 > near) near = t1 + 0.05;
    }
    const limit = Math.min(controls.maxDistance - 1, push > 0 ? Math.max(push, near) : near);
    controls.minDistance = limit;
    if (dist + 1e-3 >= limit) { markHold(); return; }
    eye.set(ox + dx * limit, oy + dy * limit, oz + dz * limit);
  }
  markHold();
}

function gridKey2D(ix, iz) {
  return ((ix + 32768) << 16) | ((iz + 32768) & 0xffff);
}

function walkSolidsAt(x, z) {
  if (!walkSolidFlat) return null;
  if (walkSolidGridLen !== walkSolids.length) buildWalkSolidGrid();
  const ix = Math.floor(x * 0.25), iz = Math.floor(z * 0.25);
  const gx = ix + WALK_GRID_OX, gz = iz + WALK_GRID_OZ;
  if (gx >= 0 && gx < WALK_GRID_W && gz >= 0 && gz < WALK_GRID_H) return walkSolidFlat[gz * WALK_GRID_W + gx];
  return walkSolidExtra ? (walkSolidExtra.get(gridKey2D(ix, iz)) || null) : null;
}

function clutterAt(x, z) {
  if (!clutterFlat) return null;
  const ix = Math.floor(x * 0.25), iz = Math.floor(z * 0.25);
  const gx = ix + WALK_GRID_OX, gz = iz + WALK_GRID_OZ;
  if (gx >= 0 && gx < WALK_GRID_W && gz >= 0 && gz < WALK_GRID_H) return clutterFlat[gz * WALK_GRID_W + gx];
  return clutterGrid ? (clutterGrid.get(gridKey2D(ix, iz)) || null) : null;
}

function buildWalkSolidGrid() {
  const flat = new Array(WALK_GRID_W * WALK_GRID_H);
  let extra = null;
  for (let i = 0; i < walkSolids.length; i++) {
    const b = walkSolids[i];
    if (b.wx == null || b.wx2 == null) continue;
    let x0 = b.wx, x1 = b.wx2, z0 = b.z, z1 = b.z2;
    if (b.r > 0) {
      const cx = b.wcx != null ? b.wcx : (x0 + x1) * 0.5;
      const cz = b.cz != null ? b.cz : (z0 + z1) * 0.5;
      if (cx - b.r < x0) x0 = cx - b.r;
      if (cx + b.r > x1) x1 = cx + b.r;
      if (cz - b.r < z0) z0 = cz - b.r;
      if (cz + b.r > z1) z1 = cz + b.r;
    }
    const ix0 = Math.floor((x0 - WALK_GRID_PAD) * 0.25), ix1 = Math.floor((x1 + WALK_GRID_PAD) * 0.25);
    const iz0 = Math.floor((z0 - WALK_GRID_PAD) * 0.25), iz1 = Math.floor((z1 + WALK_GRID_PAD) * 0.25);
    for (let ix = ix0; ix <= ix1; ix++) {
      const gx = ix + WALK_GRID_OX;
      const inX = gx >= 0 && gx < WALK_GRID_W;
      for (let iz = iz0; iz <= iz1; iz++) {
        const gz = iz + WALK_GRID_OZ;
        if (inX && gz >= 0 && gz < WALK_GRID_H) {
          const idx = gz * WALK_GRID_W + gx;
          let list = flat[idx];
          if (!list) flat[idx] = list = [];
          list.push(b);
        } else {
          if (!extra) extra = new Map();
          const k = gridKey2D(ix, iz);
          let list = extra.get(k);
          if (!list) extra.set(k, list = []);
          list.push(b);
        }
      }
    }
  }
  walkSolidFlat = flat;
  walkSolidExtra = extra;
  walkSolidGridLen = walkSolids.length;
}

function addClutterSolid(x, z, hx, hz, opts) {
  if (!(hx > 0.01) || !(hz > 0.01)) return;
  const r = opts && opts.r > 0 ? opts.r : 0;
  clutterSolids.push({
    x: x - hx, x2: x + hx, z: z - hz, z2: z + hz,
    cx: r ? x : null, cz: r ? z : null, r: r,
    az: opts && opts.az != null ? opts.az : null,
    trade: (opts && opts.trade) || 0,
    dayOnly: opts && opts.dayOnly ? 1 : 0
  });
}

function rebuildRooms() {
  const counts = {};
  Object.keys(USES).forEach(k => counts[k] = 0);
  const seen = new Set();
  __bus.pickables.forEach(mesh => {
    const u = mesh.userData;
    if (!u.rooms || seen.has(u)) return;
    seen.add(u);
    u.rooms.forEach(room => {
      const key = room.use;
      const inst = roomMeshes[key];
      if (!inst || counts[key] >= 20000) return;
      const rw = (u.w - 0.8) / room.cols;
      const rd = (u.d - 0.8) / room.rows;
      dummy.position.set(
        u.x + 0.4 + rw * (room.i + 0.5),
        room.f * FLOOR_H + 1.15,
        u.z + 0.4 + rd * (room.j + 0.5)
      );
      dummy.scale.set(Math.max(0.4, (rw - 0.25) / 2.4), 1, Math.max(0.4, (rd - 0.25) / 2.4));
      dummy.updateMatrix();
      inst.setMatrixAt(counts[key]++, dummy.matrix);
    });
  });
  Object.keys(USES).forEach(k => {
    roomMeshes[k].count = counts[k];
    roomMeshes[k].instanceMatrix.needsUpdate = true;
  });
}

function refreshShadows() {
  renderer.shadowMap.needsUpdate = true;
}

function syncInteriors() {
  const open = __bus.sectionPlane.constant <= SITE_D + 1 || __bus.floorPlane.constant < MAX_F * FLOOR_H + 2.5;
  Object.keys(roomMeshes).forEach(k => { roomMeshes[k].visible = open; });
}

function setSection(tt) {
  const zCut = 4 + (SITE_D + 6) * tt;
  __bus.sectionPlane.constant = zCut;
  const open = zCut > SITE_D + 1;
  cutHelper.position.z = Math.min(Math.max(zCut, 2), SITE_D);
  cutHelper.position.x = SITE_W / 2 + SHEAR_K * cutHelper.position.z;
  cutHelper.visible = !open;
  const sec = document.getElementById("sec-read");
  if (sec) sec.textContent = open ? uiText.cutOff : zCut.toFixed(0) + " m";
  const readout = document.getElementById("readout");
  if (readout) readout.textContent = open ? uiText.cutOff : uiText.cutOn + " · " + zCut.toFixed(0) + " m";
  syncInteriors();
  refreshShadows();
  fitDockText();
}

function setFloor(f) {
  __bus.floorPlane.constant = f * FLOOR_H + 3;
  const el = document.getElementById("floor-read");
  if (el) el.textContent = f;
  syncInteriors();
  refreshShadows();
}

// No place chosen. Both screens open on the north pavement, Tung Tau Tsuen
// Road to the right, looking west along the dental boards. Clear of the
// north kerb and of the east corner of the wall.
function walkEntryPose() {
  return { x: 158, z: -1.85, yaw: 1.62, pitch: 0, fov: portraitSheet() ? 66 : 62 };
}

function nearEntrySpot(x, z, r) {
  if (x == null || z == null) return false;
  const pose = walkEntryPose();
  const dx = x - pose.x, dz = z - pose.z;
  const rad = r == null ? ENTRY_NPC_CLEAR_R : r;
  return dx * dx + dz * dz < rad * rad;
}

function clearNpcsAtEntry(radius) {
  const rad = radius == null ? 6.5 : radius;
  if (typeof __bus.cityFolk !== "undefined") {
    for (let i = __bus.cityFolk.length - 1; i >= 0; i--) {
      const ud = __bus.cityFolk[i];
      if (!nearEntrySpot(ud.x, ud.z, rad)) continue;
      if (ud.fig && typeof __bus.dropFolk === "function") __bus.dropFolk(ud);
      if (ud.flow) {
        __bus.cityFolk.splice(i, 1);
      } else if (ud.path && typeof __bus.walkerFrame === "function") {
        const span = Math.max(0.5, ud.path.b - ud.path.a);
        ud.along = ((ud.along || 0) + span * 0.5) % span;
        const fr = __bus.walkerFrame(ud.path, ud.along, ud.dir || 1);
        ud.x = fr.worldX;
        ud.z = fr.worldZ;
        ud.yaw = fr.yaw;
      }
    }
  }
  if (typeof __bus.alleyHeat !== "undefined") {
    for (let i = __bus.alleyHeat.length - 1; i >= 0; i--) {
      const rec = __bus.alleyHeat[i];
      if (rec && nearEntrySpot(rec.x, rec.z, rad) && typeof __bus.dropHeatOne === "function") __bus.dropHeatOne(rec);
    }
  }
  if (typeof __bus.gangFight !== "undefined") {
    for (let i = __bus.gangFight.length - 1; i >= 0; i--) {
      const rec = __bus.gangFight[i];
      if (rec && nearEntrySpot(rec.x, rec.z, rad) && typeof __bus.dropGangOne === "function") __bus.dropGangOne(rec);
    }
  }
}

function walkFacing(yaw, pitch, target) {
  const q = target || new THREE.Quaternion();
  const e = walkFacing.euler || (walkFacing.euler = new THREE.Euler(0, 0, 0, "YXZ"));
  e.set(pitch, yaw, 0, "YXZ");
  return q.setFromEuler(e);
}

function ndcOf(pos, yaw, pitch, fov, aspect, pt) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const dx = pt.x - pos.x, dy = pt.y - pos.y, dz = pt.z - pos.z;
  const z = dx * (-sy * cp) + dy * sp + dz * (-cy * cp);
  if (z < 0.2) return null;
  const th = Math.tan(fov * Math.PI / 360);
  return {
    x: (dx * cy - dz * sy) / z / (aspect * th),
    y: (dx * sy * sp + dy * cp + dz * cy * sp) / z / th
  };
}

// Yaw and pitch that put pt at screen (nx, ny), horizon kept level.
function yawPitchForNdc(pos, pt, nx, ny, fov, aspect) {
  const dx = pt.x - pos.x, dy = pt.y - pos.y, dz = pt.z - pos.z;
  const H = Math.hypot(dx, dz);
  const th = Math.tan(fov * Math.PI / 360);
  const Ax = nx * aspect * th, Ay = ny * th;
  const yawD = Math.atan2(-dx, -dz);
  const ay2 = Ay * Ay;
  const den = H * H * (1 + ay2 + Ax * Ax);
  let c2 = den > 1e-6 ? (H * H * (1 + ay2) - Ax * Ax * dy * dy) / den : 1;
  if (c2 < 0) c2 = 0;
  else if (c2 > 1) c2 = 1;
  const c = Math.sqrt(c2);
  const s = Math.sqrt(1 - c2) * (Ax < 0 ? -1 : 1);
  const Bc = H * c;
  return {
    yaw: yawD + Math.atan2(s, c),
    pitch: Math.atan2(dy - Ay * Bc, Bc + Ay * dy)
  };
}

function beginWalkGlide(x, z, yaw, pitch, fov, direct) {
  walkX = x;
  walkZ = z;
  walkYaw = yaw;
  walkPitch = pitch;
  const frame = runCamPos(x, z, yaw, pitch);
  const toPos = frame.pos;
  const toQuat = runLookQuat(frame.pos, frame.look);
  fov = 56;
  const fromPos = camera.position.clone();
  const dist = fromPos.distanceTo(toPos);
  const glide = {
    u: 0,
    dur: direct ? Math.min(1.55, Math.max(0.9, dist / 240)) : 1.45,
    direct: !!direct,
    fromPos: fromPos,
    fromQuat: camera.quaternion.clone(),
    fromFov: camera.fov,
    toPos: toPos,
    toQuat: toQuat,
    toFov: fov,
    behind: true
  };
  if (direct) {
    const e = new THREE.Euler().setFromQuaternion(glide.fromQuat, "YXZ");
    let dy = yaw - e.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    glide.fromPitch = e.x;
    glide.fromYaw = e.y;
    glide.dPitch = pitch - e.x;
    glide.dYaw = dy;
    // A tall frame looks into the block and finishes on the north pavement,
    // facing along the street. Blending the yaw pulls the road toward the
    // middle of the picture and then swings it back out to the right. Hold
    // a point on the near lane to a straight path across the screen instead.
    glide.trackAim = portraitSheet();
    if (glide.trackAim) {
      const sy = Math.sin(yaw), cy = Math.cos(yaw);
      const mark = new THREE.Vector3(toPos.x - sy * 19 + cy * 4.4, 0.35, toPos.z - cy * 19 - sy * 4.4);
      const aspect = camera.aspect;
      const n0 = ndcOf(fromPos, glide.fromYaw, glide.fromPitch, glide.fromFov, aspect, mark);
      const n1 = ndcOf(toPos, yaw, pitch, fov, aspect, mark);
      if (n0 && n1) {
        glide.roadMark = mark;
        glide.roadAspect = aspect;
        glide.roadN0 = n0;
        glide.roadN1 = n1;
      } else glide.trackAim = false;
    }
  }
  walkGlide = glide;
}

// Straight in plan. Stay above the roofs while the line is over the block,
// and ease down to the eye as the line leaves the wall, so the move ends
// in the street view instead of dropping in place.
function openingGlidePoint(from, to, s, out) {
  const p = out || new THREE.Vector3();
  p.lerpVectors(from, to, s);
  const px = p.x - SHEAR_K * p.z;
  const inside = Math.min(p.z, SITE_D - p.z, px, SITE_W - px);
  const CLEAR = 54;
  let floor = 0;
  if (inside >= 16) floor = CLEAR;
  else if (inside > -2) {
    const t = (inside + 2) / 18;
    floor = CLEAR * t * t * (3 - 2 * t);
  }
  // The widebody crosses the south roofs between about 46 m and 58 m.
  // Hold the line above that pass, then ease down to the roof clearance.
  if (p.z > 70) {
    const u = Math.min(1, (p.z - 70) / 40);
    const e = u * u * (3 - 2 * u);
    floor += (92 - floor) * e;
  }
  if (p.y < floor) p.y = floor;
  return p;
}

function viewPose(pos, tgt) {
  // A camera out over the roads keeps its angle and slides with the point it looks at.
  // A camera in a street uses that street's own lean, or it would stand inside a wall.
  const outside = pos[2] < 0 || pos[2] > SITE_D;
  const shift = outside ? SHEAR_K * tgt[2] : 0;
  return {
    x: pos[0] + (outside ? shift : SHEAR_K * pos[2]),
    y: pos[1],
    z: pos[2],
    tx: tgt[0] + (outside ? shift : SHEAR_K * tgt[2]),
    ty: tgt[1],
    tz: tgt[2]
  };
}

function aim(pos, tgt) {
  const p = viewPose(pos, tgt);
  camera.position.set(p.x, p.y, p.z);
  controls.target.set(p.tx, p.ty, p.tz);
}

function beginViewGlide(pos, tgt, opt) {
  if (walkMode) return;
  const to = viewPose(pos, tgt);
  const lift = !!(opt && opt.lift);
  const held = camera.position.clone();
  const damping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = damping;
  if (lift) camera.position.copy(held);
  const dist = Math.max(
    Math.hypot(to.x - camera.position.x, to.y - camera.position.y, to.z - camera.position.z),
    Math.hypot(to.tx - controls.target.x, to.ty - controls.target.y, to.tz - controls.target.z)
  );
  if (dist < 0.4) {
    aim(pos, tgt);
    viewGlide = null;
    return;
  }
  viewGlide = {
    u: 0,
    dur: lift ? 1.6 : Math.min(1.35, Math.max(0.55, dist / 90)),
    lift: lift,
    fromFov: opt && opt.fromFov != null ? opt.fromFov : camera.fov,
    toFov: camera.fov,
    from: {
      x: camera.position.x, y: camera.position.y, z: camera.position.z,
      tx: controls.target.x, ty: controls.target.y, tz: controls.target.z
    },
    to: to
  };
}

function stepViewGlide(dt) {
  if (!viewGlide || walkMode) return;
  const g = viewGlide;
  const u = g.u = Math.min(1, g.u + dt / g.dur);
  const s = u * u * (3 - 2 * u);
  const from = g.from, to = g.to;
  if (g.lift) {
    // Off the street first, clear of the roofs, then out to the aerial frame.
    const rise = Math.min(1, s / 0.45);
    const riseS = rise * rise * (3 - 2 * rise);
    const fly = Math.max(0, (s - 0.22) / 0.78);
    const flyS = fly * fly * (3 - 2 * fly);
    const liftY = Math.max(from.y, to.y, 64);
    camera.position.set(
      from.x + (to.x - from.x) * flyS,
      (from.y + (liftY - from.y) * riseS) * (1 - flyS) + to.y * flyS,
      from.z + (to.z - from.z) * flyS
    );
  } else {
    const travel = Math.min(1, s / 0.62);
    const travelS = travel * travel * (3 - 2 * travel);
    const fall = Math.max(0, (s - 0.55) / 0.45);
    const fallS = fall * fall * (3 - 2 * fall);
    const low = Math.min(from.y, to.y);
    const high = low < 52 ? Math.max(from.y, to.y, 52) : Math.max(from.y, to.y);
    camera.position.set(
      from.x + (to.x - from.x) * travelS,
      (from.y + (high - from.y) * Math.min(1, travelS)) * (1 - fallS) + to.y * fallS,
      from.z + (to.z - from.z) * travelS
    );
  }
  controls.target.set(
    from.tx + (to.tx - from.tx) * s,
    from.ty + (to.ty - from.ty) * s,
    from.tz + (to.tz - from.tz) * s
  );
  camera.lookAt(controls.target);
  camera.fov = g.fromFov + (g.toFov - g.fromFov) * s;
  camera.updateProjectionMatrix();
  if (u >= 1) {
    camera.fov = g.toFov;
    camera.updateProjectionMatrix();
    viewGlide = null;
  }
}

function setCardKicker(chapterId, fallback) {
  const el = document.getElementById("card-kicker");
  if (chapterId) el.textContent = chapterName(chapterId);
  else el.textContent = fallback || "";
}

function portraitSheet() {
  return window.matchMedia("(max-aspect-ratio: 1/1)").matches;
}

function syncModalBody() {
  if (!document.body) return;
  const ids = ["settings-layer", "onboard-layer", "run-sheet-layer", "legend-layer"];
  let anyOpen = false;
  for (let i = 0; i < ids.length; i++) {
    const el = document.getElementById(ids[i]);
    if (el && !el.hidden) { anyOpen = true; break; }
  }
  document.body.classList.toggle("modal-open", anyOpen);
}

function closeLegend() {
  const layer = document.getElementById("legend-layer");
  const legend = document.getElementById("legend");
  if (layer) layer.hidden = true;
  syncModalBody();
  if (legend) {
    legend.classList.remove("open");
    legend.style.zoom = "";
  }
  const key = document.getElementById("toggle-legend");
  if (!key) return;
  key.classList.remove("on");
  key.setAttribute("aria-expanded", "false");
}

function setLegend(open) {
  const layer = document.getElementById("legend-layer");
  const legend = document.getElementById("legend");
  const key = document.getElementById("toggle-legend");
  if (!layer || !legend || !key) return;
  if (open) {
    setSettings(false);
    closeCard();
  }
  layer.hidden = !open;
  syncModalBody();
  legend.classList.toggle("open", open);
  legend.style.zoom = "";
  if (open) legend.scrollTop = 0;
  key.classList.toggle("on", open);
  key.setAttribute("aria-expanded", open ? "true" : "false");
}

function closeCard() {
  const card = document.getElementById("card");
  card.classList.remove("open");
  card.style.zoom = "";
  card.style.height = "";
  card.style.maxHeight = "";
}

function sheetRoom(panel) {
  const box = panel.getBoundingClientRect();
  const ui = document.getElementById("ui");
  const uiBox = ui.getBoundingClientRect();
  const padBottom = parseFloat(getComputedStyle(ui).paddingBottom) || 0;
  let limit = uiBox.bottom - padBottom;
  const mode = document.getElementById("start");
  if (mode && !mode.hidden) {
    const mark = mode.getBoundingClientRect();
    const across = box.right > mark.left + 1 && box.left < mark.right - 1;
    if (across && mark.height > 0) limit = Math.min(limit, mark.top - 12);
  }
  return limit - box.top;
}

function fitCard() {
  const card = document.getElementById("card");
  const gen = ++fitCardGen;
  if (!card.classList.contains("open")) {
    card.style.zoom = "";
    card.style.height = "";
    card.style.maxHeight = "";
    return;
  }
  // The cut board is hidden, so the sheet stops at the screen, above the mode
  // button. The note scrolls inside; the close and walk controls stay put.
  card.style.zoom = "";
  card.style.height = "";
  card.style.maxHeight = "none";
  requestAnimationFrame(() => {
    if (gen !== fitCardGen || !card.classList.contains("open")) return;
    const box = card.getBoundingClientRect();
    const room = sheetRoom(card);
    if (!(room > 48) || box.height <= room + 1) {
      card.style.height = "";
      card.style.maxHeight = "";
      return;
    }
    const cap = Math.floor(room);
    card.style.maxHeight = cap + "px";
    card.style.height = cap + "px";
  });
}

function fitLegend() {
  const layer = document.getElementById("legend-layer");
  if (!layer || layer.hidden) return;
  const legend = document.getElementById("legend");
  if (legend) legend.style.zoom = "";
}

function focusViewButton() {
  const row = document.getElementById("zones");
  if (!row) return;
  const on = row.querySelector("button.on");
  if (!on || row.clientWidth <= 0) return;
  const pad = 12;
  const rowBox = row.getBoundingClientRect();
  const box = on.getBoundingClientRect();
  let delta = 0;
  if (box.left < rowBox.left + pad) delta = box.left - rowBox.left - pad;
  else if (box.right > rowBox.right - pad) delta = box.right - rowBox.right + pad;
  else return;
  const max = Math.max(0, row.scrollWidth - row.clientWidth);
  row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + delta));
}

function showZone(id, quiet) {
  const z = zoneViews[id];
  if (!z || deliveryOn) return;
  if (!quiet) beginViewGlide(z.pos, z.tgt);
  activeZone = id;
  activePick = null;
  document.querySelectorAll("[data-view]").forEach(b => b.classList.remove("on"));
  document.querySelectorAll("[data-zone]").forEach(b => b.classList.toggle("on", b.dataset.zone === id));
  setCardKicker(CHAPTER[id]);
  document.getElementById("card-title").textContent = placeName(id);
  document.getElementById("card-body").textContent = noteText(id);
  document.getElementById("card-meta").textContent = "";
  document.getElementById("card").classList.add("open");
  fitCard();
  focusViewButton();
}

// True 45 deg azimuth / 35.264 deg elevation telephoto isometric fit (~90% of viewport)
// over the full 210x120x35 m Walled City bounding box on both landscape and portrait screens.
function isoAir() {
  const aspect = camera.aspect > 0 ? camera.aspect : innerWidth / Math.max(1, innerHeight);
  const fill = 0.90;
  const azim = Math.PI * 0.25;
  const elev = Math.atan(1 / Math.SQRT2);
  const ce = Math.cos(elev), se = Math.sin(elev);
  const dx = ce * Math.sin(azim), dy = se, dz = -ce * Math.cos(azim);
  const fx = -dx, fy = -dy, fz = -dz;
  const rl = Math.hypot(-fz, fx);
  const rx = -fz / rl, ry = 0, rz = fx / rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  const xs = [-2, SITE_W + 2], ys = [0, ROOF_H + 3], zs = [-2, SITE_D + 2];
  const corners = [];
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      for (let k = 0; k < 2; k++) corners.push([xs[i], ys[j], zs[k]]);
    }
  }
  const tanV = Math.tan(ISO_AIR_FOV * Math.PI / 360);
  const tanH = tanV * aspect;
  let tx = SITE_W * 0.5, ty = (ROOF_H + 3) * 0.5, tz = SITE_D * 0.5;
  let dist = 380;
  for (let pass = 0; pass < 4; pass++) {
    let lo = 120, hi = 2200;
    for (let it = 0; it < 26; it++) {
      const mid = (lo + hi) * 0.5;
      const px = tx + dx * mid, py = ty + dy * mid, pz = tz + dz * mid;
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (let c = 0; c < corners.length; c++) {
        const vx = corners[c][0] - px, vy = corners[c][1] - py, vz = corners[c][2] - pz;
        const cz = vx * fx + vy * fy + vz * fz;
        const nx = (vx * rx + vy * ry + vz * rz) / (cz * tanH);
        const ny = (vx * ux + vy * uy + vz * uz) / (cz * tanV);
        if (nx < minX) minX = nx;
        if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny;
        if (ny > maxY) maxY = ny;
      }
      if (Math.max((maxX - minX) * 0.5, (maxY - minY) * 0.5) > fill) lo = mid;
      else hi = mid;
    }
    dist = hi;
    const px = tx + dx * dist, py = ty + dy * dist, pz = tz + dz * dist;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let c = 0; c < corners.length; c++) {
      const vx = corners[c][0] - px, vy = corners[c][1] - py, vz = corners[c][2] - pz;
      const cz = vx * fx + vy * fy + vz * fz;
      const nx = (vx * rx + vy * ry + vz * rz) / (cz * tanH);
      const ny = (vx * ux + vy * uy + vz * uz) / (cz * tanV);
      if (nx < minX) minX = nx;
      if (nx > maxX) maxX = nx;
      if (ny < minY) minY = ny;
      if (ny > maxY) maxY = ny;
    }
    const offR = 0.5 * (minX + maxX) * dist * tanH;
    const offU = 0.5 * (minY + maxY) * dist * tanV;
    tx += rx * offR + ux * offU;
    ty += ry * offR + uy * offU;
    tz += rz * offR + uz * offU;
  }
  return {
    pos: [tx + dx * dist, ty + dy * dist, tz + dz * dist],
    tgt: [tx, ty, tz],
    fov: ISO_AIR_FOV,
    dist: dist
  };
}

function landscapeAir() { return isoAir(); }

function portraitAir() { return isoAir(); }

function viewDefault() { return isoAir(); }

function go(name) {
  if (deliveryOn) return;
  const v = name === "air" ? viewDefault() : views[name];
  if (!v) return;
  viewGlide = null;
  airHeld = true;
  activeZone = null;
  activePick = null;
  if (v.fov != null && Math.abs(camera.fov - v.fov) > 0.05) {
    camera.fov = v.fov;
    camera.updateProjectionMatrix();
  }
  if (v.dist != null && controls.maxDistance < v.dist + 200) {
    controls.maxDistance = v.dist + 200;
  }
  aim(v.pos, v.tgt);
  document.querySelectorAll("[data-zone]").forEach(b => b.classList.remove("on"));
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("on", b.dataset.view === name));
  focusViewButton();
}

function walkKey(code) {
  return code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD"
    || code === "ArrowUp" || code === "ArrowDown" || code === "ArrowLeft" || code === "ArrowRight"
    || code === "ShiftLeft" || code === "ShiftRight";
}

function invalidateHudLayout() {
  uiBounds.cache = null;
  hudLayoutGen++;
}

function uiBounds() {
  if (uiBounds.cache) return uiBounds.cache;
  const ui = document.getElementById("ui");
  if (!ui) {
    return {
      left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight,
      width: window.innerWidth, height: window.innerHeight,
      padL: 16, padR: 16, padT: 16, padB: 16
    };
  }
  const r = ui.getBoundingClientRect();
  const cs = getComputedStyle(ui);
  const res = {
    left: r.left, top: r.top, right: r.right, bottom: r.bottom,
    width: r.width || window.innerWidth, height: r.height || window.innerHeight,
    padL: parseFloat(cs.paddingLeft) || 16,
    padR: parseFloat(cs.paddingRight) || 16,
    padT: parseFloat(cs.paddingTop) || 16,
    padB: parseFloat(cs.paddingBottom) || 16
  };
  uiBounds.cache = res;
  return res;
}

function syncWxRef() {
  const refHour = document.getElementById("wx-ref-hour");
  const refSky = document.getElementById("wx-ref-sky");
  if (!refHour || !refSky || typeof __bus.WHEN_LABELS === "undefined") return;
  const curLang = typeof lang === "string" ? lang : "zh";
  if (syncWxRef.lang === curLang) return;
  syncWxRef.lang = curLang;
  const pack = __bus.WHEN_LABELS[curLang] || __bus.WHEN_LABELS.zh;
  let maxHour = "";
  const hKeys = Object.keys(pack);
  for (let i = 0; i < hKeys.length; i++) {
    const s = pack[hKeys[i]] || "";
    if (s.length > maxHour.length) maxHour = s;
  }
  let maxSky = "";
  const wKeys = ["wxHaze", "wxRain", "wxClear"];
  for (let i = 0; i < wKeys.length; i++) {
    const s = typeof t === "function" ? t(wKeys[i]) : "";
    if (s.length > maxSky.length) maxSky = s;
  }
  if (maxHour && refHour.textContent !== maxHour) refHour.textContent = maxHour;
  if (maxSky && refSky.textContent !== maxSky) refSky.textContent = maxSky;
}

function fitPurse() {
  const purse = document.getElementById("wx-purse");
  const ref = document.getElementById("wx-purse-ref");
  const val = document.getElementById("wx-purse-val");
  if (!purse || !ref || !val || purse.hidden || !val.textContent || getComputedStyle(purse).display === "none") return;
  const cs = getComputedStyle(purse);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const borderX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  const boxInner = Math.floor(purse.getBoundingClientRect().width - padX - borderX);
  const avail = boxInner > 8 ? boxInner : ref.getBoundingClientRect().width;
  if (!(avail > 8)) return;
  val.style.fontSize = "";
  val.style.letterSpacing = "";
  val.style.transform = "";
  const need = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
  if (need > avail + 0.5) {
    const baseFs = parseFloat(getComputedStyle(purse).fontSize) || 15;
    const ratio = (avail - 1) / need;
    const scaledFs = Math.max(9, baseFs * ratio);
    val.style.fontSize = scaledFs.toFixed(2) + "px";
    if (ratio < 0.9) val.style.letterSpacing = "0.02em";
    const after = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
    if (after > avail + 0.5) {
      const k = Math.max(0.3, Math.min(1, (avail - 1) / after));
      val.style.transform = "scale(" + k.toFixed(3) + ")";
    }
  }
}

function fitPurseRoom() {
  const header = document.querySelector("header.panel");
  const read = document.getElementById("wx-read");
  const ref = document.getElementById("wx-ref");
  const line = document.getElementById("wx-line");
  const h1 = header && header.querySelector("h1");
  const clockEl = document.getElementById("run-clock");
  const toolsEl = document.getElementById("tools");
  const purse = document.getElementById("wx-purse");
  const purseVal = document.getElementById("wx-purse-val") || purse;
  if (!header || !h1 || !line || !walkMode || header.hidden) return;
  syncWxRef();
  const ub = uiBounds();
  const hr = header.getBoundingClientRect();
  if (hr.height < 1) return;
  let box;
  if (walkMode) {
    // Gameplay: header.panel sits at Top-Right, staying strictly clear of the Top-Left timer.
    let leftBound = ub.left + ub.padL;
    if (clockEl && !clockEl.hidden && getComputedStyle(clockEl).display !== "none") {
      const cr = clockEl.getBoundingClientRect();
      if (cr.width > 1) leftBound = Math.max(leftBound, cr.right + 14);
    }
    box = Math.floor((ub.right - ub.padR) - leftBound);
  } else {
    // Aerial / non-walk mode: header.panel stays Top-Left, staying clear of Top-Right tools.
    let rightBound = ub.right - ub.padR;
    if (toolsEl && !toolsEl.hidden && getComputedStyle(toolsEl).display !== "none") {
      const tr = toolsEl.getBoundingClientRect();
      if (tr.width > 1 && tr.left > hr.left + 40 && tr.top < hr.bottom + 8) rightBound = Math.min(rightBound, tr.left - 12);
    }
    box = Math.floor(rightBound - hr.left);
  }
  if (box > 32) {
    const wantMaxW = box + "px";
    if (header.style.maxWidth !== wantMaxW) header.style.maxWidth = wantMaxW;
    if (purse && walkMode && purse.style.maxWidth !== wantMaxW) purse.style.maxWidth = wantMaxW;
  }
  if (h1.style.fontSize) h1.style.fontSize = "";
  if (header.classList.contains("wrap")) header.classList.remove("wrap");
  // Auto-scale/fit #wx-line inside the locked #wx-ref box without expanding header.panel.
  const avail = ref ? ref.getBoundingClientRect().width : (read ? read.getBoundingClientRect().width : 0);
  if (avail > 8) {
    line.style.fontSize = "";
    line.style.letterSpacing = "";
    line.style.transform = "";
    const need = Math.max(line.scrollWidth, line.getBoundingClientRect().width);
    if (need > avail + 0.5) {
      const baseFs = parseFloat(getComputedStyle(read || line).fontSize) || 12;
      const ratio = (avail - 1) / need;
      const scaledFs = Math.max(9, baseFs * ratio);
      line.style.fontSize = scaledFs.toFixed(2) + "px";
      if (ratio < 0.88) line.style.letterSpacing = "0.02em";
      const after = Math.max(line.scrollWidth, line.getBoundingClientRect().width);
      if (after > avail + 0.5) {
        const k = Math.max(0.35, Math.min(1, (avail - 1) / after));
        line.style.transform = "scale(" + k.toFixed(3) + ")";
      }
    }
  }
  // Dock the separate Top-Right #wx-purse plate cleanly below header.panel, matching its exact width and the Top-Left stack gap.
  if (purse && !purse.hidden && purseVal && purseVal.textContent) {
    const nhr = header.getBoundingClientRect();
    const leftStack = document.getElementById("run-left");
    const stackGap = leftStack ? (parseFloat(getComputedStyle(leftStack).rowGap) || 0) : 0;
    const gapPx = stackGap > 0 ? stackGap : Math.max(6, Math.min(8, window.innerHeight * 0.011));
    const wantTop = nhr.height > 1 ? Math.round(nhr.bottom + gapPx) + "px" : Math.round(ub.top + ub.padT) + "px";
    if (purse.style.top !== wantTop) purse.style.top = wantTop;
    if (nhr.width > 1) {
      const wantW = Math.round(nhr.width) + "px";
      if (purse.style.width !== wantW) purse.style.width = wantW;
    }
    fitPurse();
  }
}

function fitMapLoc() {
  const loc = document.getElementById("wx-loc");
  const inner = document.getElementById("wx-loc-inner");
  if (!loc || !inner || loc.hidden || getComputedStyle(loc).display === "none") return;
  const mapEl = document.getElementById("minimap");
  const refW = (mapEl && !mapEl.hidden && getComputedStyle(mapEl).display !== "none")
    ? mapEl.getBoundingClientRect().width
    : loc.getBoundingClientRect().width;
  if (!(refW > 16)) return;
  const cs = getComputedStyle(loc);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const borderX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  const avail = Math.floor(refW - padX - borderX);
  if (!(avail > 12)) return;
  inner.style.fontSize = "";
  inner.style.letterSpacing = "";
  inner.style.transform = "";
  const baseFs = parseFloat(getComputedStyle(inner).fontSize) || 12;
  const naturalW = Math.max(inner.scrollWidth, inner.getBoundingClientRect().width);
  let wantFs = "";
  let wantLs = "";
  let wantTf = "";
  if (naturalW > avail + 0.5) {
    const ratio = (avail - 1) / naturalW;
    const minFs = 9;
    const scaledFs = baseFs * ratio;
    if (scaledFs >= minFs) {
      wantFs = scaledFs.toFixed(2) + "px";
      if (ratio < 0.85) wantLs = "0.02em";
    } else {
      wantFs = minFs + "px";
      wantLs = "0.02em";
    }
    inner.style.fontSize = wantFs;
    inner.style.letterSpacing = wantLs;
    const afterW = Math.max(inner.scrollWidth, inner.getBoundingClientRect().width);
    if (afterW > avail + 0.5) {
      const k = Math.max(0.42, Math.min(1, (avail - 2) / afterW));
      wantTf = "scale(" + k.toFixed(3) + ")";
    }
  }
  inner.style.fontSize = wantFs;
  inner.style.letterSpacing = wantLs;
  inner.style.transform = wantTf;
}

function fitRunClock() {
  const clock = document.getElementById("run-clock");
  const ref = document.getElementById("run-clock-ref");
  const val = document.getElementById("run-clock-val");
  if (!clock || !ref || !val || clock.hidden || getComputedStyle(clock).display === "none") return;
  const avail = ref.getBoundingClientRect().width;
  if (!(avail > 8)) return;
  val.style.fontSize = "";
  val.style.letterSpacing = "";
  val.style.transform = "";
  const need = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
  if (need > avail + 0.5) {
    const baseFs = parseFloat(getComputedStyle(clock).fontSize) || 33;
    const ratio = (avail - 1) / need;
    const scaledFs = Math.max(11, baseFs * ratio);
    val.style.fontSize = scaledFs.toFixed(2) + "px";
    if (ratio < 0.9) val.style.letterSpacing = "0.02em";
    const after = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
    if (after > avail + 0.5) {
      const k = Math.max(0.25, Math.min(1, (avail - 1) / after));
      val.style.transform = "scale(" + k.toFixed(3) + ")";
    }
  }
}

function fitLockedLine(el, avail) {
  if (!el || !(avail > 8)) return;
  if (!el.textContent) {
    el.style.fontSize = "";
    el.style.letterSpacing = "";
    el.style.transform = "";
    return;
  }
  el.style.fontSize = "";
  el.style.letterSpacing = "";
  el.style.transform = "";
  const need = Math.max(el.scrollWidth, el.getBoundingClientRect().width);
  if (need > avail + 0.5) {
    const baseFs = parseFloat(getComputedStyle(el).fontSize) || 12;
    const ratio = (avail - 1) / need;
    const minFs = 8.5;
    const scaledFs = Math.max(minFs, baseFs * ratio);
    el.style.fontSize = scaledFs.toFixed(2) + "px";
    if (ratio < 0.9) el.style.letterSpacing = "0.01em";
    const after = Math.max(el.scrollWidth, el.getBoundingClientRect().width);
    if (after > avail + 0.5) {
      const k = Math.max(0.32, Math.min(1, (avail - 1) / after));
      el.style.transform = "scale(" + k.toFixed(3) + ")";
    }
  }
}

function fitBoxInnerWidth(box) {
  if (!box || box.hidden || getComputedStyle(box).display === "none") return 0;
  const cs = getComputedStyle(box);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const cw = box.clientWidth;
  if (cw > 0) return Math.floor(cw - padX);
  const borderX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  return Math.floor(box.getBoundingClientRect().width - padX - borderX);
}

function fitRunCards() {
  const board = document.getElementById("run-board");
  if (board && !board.hidden && getComputedStyle(board).display !== "none") {
    const avail = fitBoxInnerWidth(board);
    if (avail > 8) {
      const slips = board.querySelectorAll(".run-slip .run-fit-line > b, .run-slip .run-fit-line > span");
      for (let i = 0; i < slips.length; i++) fitLockedLine(slips[i], avail);
      const near = document.getElementById("run-near");
      const nearTxt = document.getElementById("run-near-txt");
      if (near && !near.hidden && nearTxt) fitLockedLine(nearTxt, avail);
    }
  }
  const order = document.getElementById("run-order");
  if (order && !order.hidden && getComputedStyle(order).display !== "none") {
    const avail = fitBoxInnerWidth(order);
    if (avail > 8) {
      const ids = ["run-order-title", "run-order-item", "run-order-where", "run-order-note"];
      for (let i = 0; i < ids.length; i++) {
        const el = document.getElementById(ids[i]);
        if (el) fitLockedLine(el, avail);
      }
    }
  }
}

function fitRunHub() {
  if (fitRunHub.busy) return;
  fitRunHub.busy = true;
  try {
    const ui = document.getElementById("ui");
    const arrows = document.getElementById("run-arrows");
    const pad = document.getElementById("walk-pad");
    const stick = document.getElementById("walk-stick");
    const mapDockEl = document.getElementById("map-dock");
    const mapEl = document.getElementById("minimap");
    const header = document.querySelector("header.panel");
    const purseEl = document.getElementById("wx-purse");
    const clock = document.getElementById("run-clock");
    const centerEl = document.getElementById("run-center");
    const fxEl = document.getElementById("run-fx");
    const cashEl = document.getElementById("run-cash");
    if (!ui || !arrows) return;
    const ub = uiBounds();
    let mapR = null;
    if (mapEl && !mapEl.hidden && getComputedStyle(mapEl).display !== "none") {
      const mr = mapEl.getBoundingClientRect();
      if (mr.height > 1) {
        mapR = mr;
        ui.style.setProperty("--map-h", Math.ceil(mr.height) + "px");
      }
    }
    fitPurseRoom();
    fitMapLoc();
    fitRunClock();
    const mapDockR = (mapDockEl && getComputedStyle(mapDockEl).display !== "none")
      ? mapDockEl.getBoundingClientRect() : mapR;
    const hasMapDock = !!(mapDockR && mapDockR.width > 1 && mapDockR.height > 1);
    const hdrR = header && !header.hidden && getComputedStyle(header).display !== "none" ? header.getBoundingClientRect() : null;
    const purseValEl = document.getElementById("wx-purse-val") || purseEl;
    const purseR = purseEl && !purseEl.hidden && purseValEl && purseValEl.textContent && getComputedStyle(purseEl).display !== "none"
      ? purseEl.getBoundingClientRect() : null;
    const clockR = clock && !clock.hidden && getComputedStyle(clock).display !== "none"
      ? clock.getBoundingClientRect() : null;
    const padOn = pad && getComputedStyle(pad).display !== "none";
    const stickR = padOn && stick ? stick.getBoundingClientRect() : null;
    const stickW = stickR && stickR.width > 1 ? stickR.width : 0;
    ui.style.setProperty("--stick-clear", stickW > 0 ? Math.ceil(stickW + 10) + "px" : "0px");
    // Constrain Top-Left stack (#run-center under #run-clock):
    // horizontally clear of Top-Right header/purse, vertically clear of Bottom-Left thumbstick.
    const leftX = ub.left + ub.padL;
    let rightGuard = ub.right - ub.padR;
    if (walkMode) {
      if (hdrR && hdrR.width > 1) rightGuard = Math.min(rightGuard, hdrR.left - 10);
      if (purseR && purseR.width > 1) rightGuard = Math.min(rightGuard, purseR.left - 10);
    }
    if (clockR && clockR.width > 1) fitRunHub.lastClockW = clockR.width;
    const fallbackW = Math.min(280, Math.max(108, Math.floor(rightGuard - leftX)));
    const lockW = (clockR && clockR.width > 1)
      ? clockR.width
      : (fitRunHub.lastClockW > 1 ? Math.min(fitRunHub.lastClockW, Math.max(108, Math.floor(ub.width - ub.padL - ub.padR))) : fallbackW);
    ui.style.setProperty("--run-left-w", lockW.toFixed(2) + "px");
    const stackTop = clockR && clockR.height > 1 ? (clockR.bottom + 8) : (ub.top + ub.padT + 48);
    let stackBot = ub.bottom - ub.padB - 10;
    if (stickR && stickR.height > 1) stackBot = Math.min(stackBot, stickR.top - 10);
    const centerMaxH = Math.max(64, Math.min(Math.floor(ub.height * 0.52), Math.floor(stackBot - stackTop)));
    ui.style.setProperty("--run-center-max-h", centerMaxH + "px");
    fitRunCards();
    // Re-measure #run-center after applying timer-locked width, max-height, and text auto-fit.
    const centerR = centerEl && getComputedStyle(centerEl).display !== "none" ? centerEl.getBoundingClientRect() : null;
    const hasCenter = !!(centerR && centerR.width > 1 && centerR.height > 1);
    // Keep #run-arrows horizontally centered on screen and positioned 15% downward.
    arrows.style.left = "";
    arrows.style.right = "";
    arrows.style.top = "";
    arrows.style.width = "";
    arrows.style.maxWidth = "";
    arrows.style.transform = "";
    arrows.classList.remove("compact");
    if (!arrows.hidden && getComputedStyle(arrows).display !== "none") {
      function rectHit(a, b, padPx) {
        if (!a || !b || a.width < 1 || a.height < 1 || b.width < 1 || b.height < 1) return false;
        const p = padPx || 0;
        return a.left < b.right + p && a.right > b.left - p && a.top < b.bottom + p && a.bottom > b.top - p;
      }
      const ar = arrows.getBoundingClientRect();
      if ((hasCenter && rectHit(ar, centerR, 4)) ||
          (purseR && rectHit(ar, purseR, 4)) ||
          (hasMapDock && rectHit(ar, mapDockR, 6))) {
        arrows.classList.add("compact");
      }
    }
    if (typeof placeRoofExit === "function") placeRoofExit();
    if (cashEl && cashEl.children.length && typeof runPlaceCash === "function") runPlaceCash();
    if (fxEl && fxEl.children.length && typeof runPlaceFx === "function") runPlaceFx();
  } finally {
    fitRunHub.busy = false;
    invalidateHudLayout();
  }
}

function fit() {
  const r = renderer.domElement.getBoundingClientRect();
  canvasRectCache.left = r.left;
  canvasRectCache.top = r.top;
  canvasRectCache.width = r.width || window.innerWidth;
  canvasRectCache.height = r.height || window.innerHeight;
  invalidateHudLayout();
  const cssW = Math.max(1, Math.round(r.width));
  const cssH = Math.max(1, Math.round(r.height));
  camera.aspect = cssW / cssH;
  camera.updateProjectionMatrix();
  fitBuffer(cssW, cssH);
  const nextPortrait = portraitSheet();
  const crossed = sheetPortrait !== null && nextPortrait !== sheetPortrait;
  sheetPortrait = nextPortrait;
  // A chosen place stays put. The opening walk follows the new shape of the
  // screen until the player steps away from it. The open aerial does too.
  if (crossed && walkMode && !walkPinned && walkHome) {
    const moved = Math.hypot(walkX - walkHome.x, walkZ - walkHome.z);
    if (moved < 0.45) {
      const pose = walkEntryPose();
      const spot = walkClear(pose.x, pose.z);
      walkHome = { x: spot.x, z: spot.z };
      beginWalkGlide(spot.x, spot.z, pose.yaw, pose.pitch, pose.fov, true);
    }
  } else if (crossed && !walkMode && !activeZone) go("air");
  else if (!walkMode && !activeZone && airHeld && !viewGlide) {
    const v = viewDefault();
    if (v.fov != null && Math.abs(camera.fov - v.fov) > 0.05) {
      camera.fov = v.fov;
      camera.updateProjectionMatrix();
    }
    if (v.dist != null && controls.maxDistance < v.dist + 200) {
      controls.maxDistance = v.dist + 200;
    }
    aim(v.pos, v.tgt);
  }
  fitCard();
  fitLegend();
  fitDockText();
  focusViewButton();
  fitRunHub();
}

function trackEm(el) {
  const cs = getComputedStyle(el);
  if (cs.letterSpacing === "normal") return "normal";
  const fs = parseFloat(cs.fontSize);
  return fs ? (parseFloat(cs.letterSpacing) / fs) + "em" : "normal";
}

function naturalWidth(el) {
  const cs = getComputedStyle(el);
  const probe = document.createElement("span");
  probe.textContent = el.textContent;
  probe.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;width:max-content;margin:0;padding:0;";
  probe.style.font = cs.font;
  probe.style.letterSpacing = trackEm(el);
  probe.style.textTransform = cs.textTransform;
  el.appendChild(probe);
  const w = probe.offsetWidth;
  probe.remove();
  return w;
}

function fitDockLine(el, room) {
  if (!el) return;
  el.style.fontSize = "";
  if (!(room > 0) || !el.getClientRects().length) return;
  const max = parseFloat(getComputedStyle(el).fontSize);
  const need = naturalWidth(el);
  if (!(max > 0) || need <= room + 1) return;
  const floor = 10;
  let size = Math.max(floor, (max * room) / need);
  el.style.fontSize = size.toFixed(2) + "px";
  const need2 = naturalWidth(el);
  if (need2 > room + 1 && size > floor) {
    size = Math.max(floor, (size * room) / need2);
    el.style.fontSize = size.toFixed(2) + "px";
  }
}

function fitDockPair(row) {
  const label = row.querySelector("label");
  const readout = row.querySelector("#readout");
  if (!label || !readout) return;
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  const room = row.clientWidth;
  if (!(room > 0)) return;
  label.style.fontSize = "";
  readout.style.fontSize = "";
  const a = naturalWidth(label);
  const b = naturalWidth(readout);
  if (a + b + gap <= room + 1) return;
  const budget = Math.max(1, room - gap);
  if (a < budget) {
    fitDockLine(readout, budget - a);
    const b2 = naturalWidth(readout);
    if (a + b2 + gap > room + 1) {
      const scale = budget / (a + b2);
      fitDockLine(label, a * scale);
      fitDockLine(readout, b2 * scale);
    }
    return;
  }
  const scale = budget / (a + b);
  fitDockLine(label, a * scale);
  fitDockLine(readout, b * scale);
}

function fitDockText() {
  const controls = document.getElementById("controls");
  if (!controls || !controls.getClientRects().length) return;
  const gen = ++fitDockGen;
  const run = () => {
    if (gen !== fitDockGen) return;
    if (!controls.getClientRects().length) return;
    const dock = document.getElementById("dock-cut");
    if (dock) {
      dock.querySelectorAll(":scope > .row").forEach(row => {
        const cs = getComputedStyle(row);
        const sideBySide = (cs.display === "flex" || cs.display === "inline-flex") && cs.flexDirection !== "column";
        if (sideBySide && row.querySelector("#readout")) fitDockPair(row);
        else {
          const room = row.clientWidth;
          row.querySelectorAll("label, #readout").forEach(el => fitDockLine(el, room));
        }
      });
    }
    const hint = document.getElementById("hint");
    if (hint && hint.getClientRects().length) fitDockLine(hint, hint.clientWidth);
  };
  run();
  requestAnimationFrame(run);
}

function fitAfterTurn() {
  fit();
  requestAnimationFrame(function () {
    fit();
    requestAnimationFrame(fit);
  });
  setTimeout(fit, 160);
}

function setSettings(open) {
  const layer = document.getElementById("settings-layer");
  const btn = document.getElementById("toggle-settings");
  if (!layer || !btn) return;
  if (open && (deliveryOn || walkMode)) open = false;
  const wasOpen = !layer.hidden;
  layer.hidden = !open;
  syncModalBody();
  btn.classList.toggle("on", open);
  btn.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) {
    closeLegend();
    closeCard();
    if (!wasOpen) {
      requestAnimationFrame(() => {
        const entry = document.getElementById("rain-snd") || document.getElementById("settings-back");
        if (entry && !layer.hidden) entry.focus();
      });
    }
  } else if (wasOpen && !deliveryOn && !walkMode && !btn.hidden) {
    btn.focus();
  }
}

function t(key) { return (I18N[lang] && I18N[lang][key]) || key; }

function placeName(id) { return (I18N[lang].places && I18N[lang].places[id]) || id; }

function chapterName(id) { return (I18N[lang].chapters && I18N[lang].chapters[id]) || id; }

function noteText(id) { return (I18N[lang].notes && I18N[lang].notes[id]) || ""; }

function paintAllLabels() {
  __bus.labelSprites.forEach(s => __bus.paintLabel(s, (I18N[lang].labels && I18N[lang].labels[s.userData.key]) || s.userData.key));
}

function shopCaption(shops) {
  if (!shops || !shops.length) return "";
  const seen = [];
  shops.forEach(k => { if (seen.indexOf(k) < 0 && k !== "stair") seen.push(k); });
  const lines = seen.slice(0, 2).map(k => (__bus.SHOP_COPY[k] && __bus.SHOP_COPY[k][lang]) || "");
  if (shops.indexOf("stair") >= 0 && __bus.SHOP_COPY.stair && __bus.SHOP_COPY.stair[lang]) lines.push(__bus.SHOP_COPY.stair[lang]);
  return lines.filter(Boolean).join(" ");
}

function showPick(u) {
  if (walkMode) return;
  viewGlide = null;
  activePick = u;
  activeZone = null;
  document.querySelectorAll("[data-zone]").forEach(b => b.classList.remove("on"));
  const key = streetNote[u.street] || (CHAPTER[u.zone] ? u.zone : null);
  const chapterId = key ? CHAPTER[key] : null;
  const shopLine = shopCaption(u.shops);
  setCardKicker(chapterId, u.street || "");
  document.getElementById("card-title").textContent = key ? placeName(key) : (u.name || u.street || "");
  const street = key ? noteText(key) : "";
  document.getElementById("card-body").textContent = shopLine ? (street ? street + " " + shopLine : shopLine) : street;
  const meta = document.getElementById("card-meta");
  if (u.zone === "temple") meta.textContent = t("templeMeta");
  else if (u.hall || u.zone === "yamen") meta.textContent = t("yamenMeta");
  else if (u.rooms && u.floors && u.w) meta.textContent = u.floors + " × " + FLOOR_H + " m · " + u.w.toFixed(1) + " × " + u.d.toFixed(1) + " m";
  else meta.textContent = "";
  document.getElementById("card").classList.add("open");
  fitCard();
}

function applyLang(next) {
  lang = next;
  boot.setLanguage(next);
  document.documentElement.lang = next === "zh" ? "zh-HK" : next;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (I18N[lang][key] != null) el.textContent = I18N[lang][key];
  });
  const bootTitle = document.getElementById("boot-title");
  const bootSub = document.getElementById("boot-sub");
  const placeTitle = (typeof BOOT !== "undefined" && BOOT[next === "ja" ? "ja" : "zh"]) ? BOOT[next === "ja" ? "ja" : "zh"].title : "城寨快遞";
  const subTitle = (typeof BOOT !== "undefined" && BOOT[next] && BOOT[next].sub) ? BOOT[next].sub : "Walled City Express";
  if (bootTitle) bootTitle.textContent = placeTitle;
  if (bootSub) bootSub.textContent = subTitle;
  document.title = placeTitle + " — " + subTitle;
  const settingsBtn = document.getElementById("toggle-settings");
  const keyBtn = document.getElementById("toggle-legend");
  const startBtn = document.getElementById("start");
  const settingsPanel = document.getElementById("settings-panel");
  if (settingsBtn && I18N[lang].tabSettings) settingsBtn.setAttribute("aria-label", I18N[lang].tabSettings);
  if (keyBtn && I18N[lang].keyBtn) keyBtn.setAttribute("aria-label", I18N[lang].keyBtn);
  if (startBtn) startBtn.setAttribute("aria-label", t("startBtn"));
  const mapEl = document.getElementById("minimap");
  if (mapEl) mapEl.setAttribute("aria-label", t("mapLabel"));
  if (settingsPanel && I18N[lang].tabSettings) settingsPanel.setAttribute("aria-label", I18N[lang].tabSettings);
  const legendPanel = document.getElementById("legend");
  if (legendPanel && I18N[lang].keyBtn) legendPanel.setAttribute("aria-label", I18N[lang].keyBtn);
  const closeCardBtn = document.getElementById("close-card");
  if (closeCardBtn && I18N[lang].closeBtn) closeCardBtn.setAttribute("aria-label", I18N[lang].closeBtn);
  const walkStickEl = document.getElementById("walk-stick");
  if (walkStickEl && I18N[lang].moveLabel) walkStickEl.setAttribute("aria-label", I18N[lang].moveLabel);
  document.querySelectorAll("[data-zone]").forEach(b => { b.textContent = placeName(b.dataset.zone); });
  ["zh", "en", "ja"].forEach(code => {
    const b = document.getElementById("lang-" + code);
    if (b) {
      const on = code === lang;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
  });
  uiText.cutOff = I18N[lang].cutOff || "";
  uiText.cutOn = I18N[lang].cutOn || "";
  paintAllLabels();
  const cardOpen = document.getElementById("card").classList.contains("open");
  if (activePick) showPick(activePick);
  else if (activeZone) showZone(activeZone, true);
  if (!cardOpen) closeCard();
  fitLegend();
  const section = document.getElementById("section");
  if (section) setSection(+section.value / 100);
  const hintEl = document.getElementById("hint");
  if (hintEl) hintEl.textContent = walkMode ? t("hintWalk") : t("hint");
  if (__bus.paintClock.ready) __bus.paintClock(true);
  focusViewButton();
  fitDockText();
  if (typeof runPaint === "function" && typeof run !== "undefined" && run && run.shops) runPaint();
  fitRunHub();
  if (typeof flushGlass === "function") flushGlass();
}

function clearLookDrag() {
  if (!lookDrag) return;
  const id = lookDrag.id;
  lookDrag = null;
  try {
    if (renderer.domElement.hasPointerCapture && renderer.domElement.hasPointerCapture(id)) {
      renderer.domElement.releasePointerCapture(id);
    }
  } catch (e) {}
}

function endLook(ev) {
  if (lookDrag && ev.pointerId === lookDrag.id) clearLookDrag();
}

function recordFromHit(hit) {
  const ud = hit.object.userData;
  if (!ud) return null;
  if (ud.bayData) return ud.bayData[hit.instanceId];
  const spans = ud.pickSpans;
  if (!spans) return ud;
  const tri = hit.faceIndex;
  let lo = 0, hi = spans.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = spans[mid];
    if (tri < s.start) hi = mid - 1;
    else if (tri >= s.start + s.count) lo = mid + 1;
    else return s.data;
  }
  return null;
}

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
  if (typeof runPaused === "function" && runPaused()) return true;
  if (typeof run !== "undefined" && run && run.sheet) return true;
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
  washHp.frequency.value = 680;
  const washLp = ctx.createBiquadFilter();
  washLp.type = "lowpass";
  washLp.frequency.value = 6200;
  const washGain = ctx.createGain();
  washGain.gain.value = 0.46;
  const bodyLp = ctx.createBiquadFilter();
  bodyLp.type = "lowpass";
  bodyLp.frequency.value = 220;
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0.62;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.08;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.05;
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
  rumbleLp.frequency.value = 380;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0.18;
  const rumbleLfo = ctx.createOscillator();
  rumbleLfo.frequency.value = 0.05;
  const rumbleLfoGain = ctx.createGain();
  rumbleLfoGain.gain.value = 0.03;
  rumbleLfo.connect(rumbleLfoGain);
  rumbleLfoGain.connect(rumbleGain.gain);
  const murmurBp = ctx.createBiquadFilter();
  murmurBp.type = "bandpass";
  murmurBp.frequency.value = 620;
  murmurBp.Q.value = 1.1;
  const murmurGain = ctx.createGain();
  murmurGain.gain.value = 0.018;
  const murmurLfo = ctx.createOscillator();
  murmurLfo.frequency.value = 0.13;
  const murmurLfoGain = ctx.createGain();
  murmurLfoGain.gain.value = 0.005;
  murmurLfo.connect(murmurLfoGain);
  murmurLfoGain.connect(murmurGain.gain);
  const murmurSweep = ctx.createOscillator();
  murmurSweep.frequency.value = 0.07;
  const murmurSweepGain = ctx.createGain();
  murmurSweepGain.gain.value = 260;
  murmurSweep.connect(murmurSweepGain);
  murmurSweepGain.connect(murmurBp.frequency);
  const cityGain = ctx.createGain();
  cityGain.gain.value = 0;
  const cityComp = ctx.createDynamicsCompressor();
  cityComp.threshold.value = -24;
  cityComp.knee.value = 12;
  cityComp.ratio.value = 4;
  cityComp.attack.value = 0.008;
  cityComp.release.value = 0.14;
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
  nightLp.frequency.value = 160;
  const nightGain = ctx.createGain();
  nightGain.gain.value = 0.14;
  const hum = ctx.createOscillator();
  hum.type = "sine";
  hum.frequency.value = 50;
  const hum2 = ctx.createOscillator();
  hum2.type = "sine";
  hum2.frequency.value = 100;
  const humGain = ctx.createGain();
  humGain.gain.value = 0.018;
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
  sfxGain.gain.value = 0.85;
  sfxGain.connect(ctx.destination);
  rainSound.sfxGain = sfxGain;
  const bgmLp = ctx.createBiquadFilter();
  bgmLp.type = "lowpass";
  bgmLp.frequency.value = 2300;
  bgmLp.Q.value = 0.6;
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
  return (handset || tier === 0) ? 18 : 24;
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
  const day = 5 + Math.random() * 6;
  const nite = 14 + Math.random() * 14;
  return day + (nite - day) * night;
}

function voiceGap(night, wet, low) {
  const day = (low ? 0.9 : 1.5) + Math.random() * (low ? 1.4 : 2.2);
  return day * (1 + night * 2.4) * (1 + wet * 1.1);
}

function passGap(night) {
  return (7 + Math.random() * 8) * (1 + night * 2.2);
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
  if (kind === "pickup") {
    const lift = opt === "lift";
    tone("triangle", lift ? 587.3 : 659.3, lift ? 620 : 690, 0, 0.075, 0.14);
    tone("triangle", lift ? 784.0 : 880.0, lift ? 784.0 : 880.0, 0.055, 0.11, 0.16);
    noise(rainSound.dropBuf, "bandpass", 1200, 700, 1.2, 0, 0.055, 0.10);
  } else if (kind === "deliver") {
    tone("triangle", 523.25, 523.25, 0.00, 0.11, 0.15);
    tone("triangle", 659.25, 659.25, 0.055, 0.12, 0.16);
    tone("triangle", 783.99, 783.99, 0.11, 0.14, 0.16);
    tone("sine", 1046.5, 1046.5, 0.165, 0.24, 0.18);
    tone("sine", 2093.0, 2093.0, 0.165, 0.18, 0.06);
  } else if (kind === "bump") {
    const isObj = !!(opt && typeof opt === "object");
    const mode = isObj ? opt.mode : opt;
    const dropped = isObj ? !!opt.dropped : (opt === "break" || opt === "spill");
    const isHit = isObj ? !!opt.hit : (opt === "hit");
    const wetDrop = isObj ? !!opt.wet : (__bus.wxNow.rain > 0.15);
    const onRoof = isObj ? !!opt.roof : !!roofStay;
    // Initial shoulder/body collision thud
    tone("sine", 148, 52, 0, 0.11, 0.24);
    noise(rainSound.dropBuf, "lowpass", 340, 140, 0.8, 0, 0.10, 0.22);
    if (dropped) {
      // Delayed ground impact (d0) + secondary box bounce/settle (d1)
      const d0 = 0.135;
      const d1 = 0.245;
      tone("sine", onRoof ? 116 : 132, onRoof ? 42 : 48, d0, 0.10, 0.22);
      noise(rainSound.dropBuf, "bandpass", onRoof ? 680 : 820, 290, 1.1, d0, 0.09, 0.19);
      tone("triangle", 168, 78, d1, 0.065, 0.11, 560);
      noise(rainSound.dropBuf, "bandpass", 960, 440, 1.3, d1, 0.06, 0.11);
      if (wetDrop) {
        // Puddle splash + rain spray on wet ground impact
        noise(rainSound.dropBuf, "bandpass", 1480, 560, 1.1, d0 + 0.005, 0.14, 0.15);
        noise(rainSound.whiteBuf, "highpass", 2500, 1300, 0.85, d0 + 0.01, 0.11, 0.075);
      }
      if (mode === "break") {
        // Brief jolt clink on collision + full shatter on ground impact
        tone("triangle", 2040, 1780, 0.015, 0.055, 0.06);
        noise(rainSound.whiteBuf, "highpass", 2400, 1400, 1.0, d0 + 0.006, 0.19, 0.17);
        tone("triangle", 1980, 1520, d0 + 0.006, 0.12, 0.11);
        tone("sine", 2860, 2240, d0 + 0.02, 0.14, 0.085);
        tone("sine", 3320, 2740, d1 + 0.01, 0.08, 0.045);
      } else if (mode === "spill") {
        // Initial jolt slosh + full wet splash on ground impact
        noise(rainSound.whiteBuf, "bandpass", 1100, 520, 1.8, 0.015, 0.08, 0.07);
        noise(rainSound.whiteBuf, "bandpass", 1500, 420, 1.6, d0 + 0.008, 0.22, 0.18);
        tone("sine", 340, 125, d0 + 0.012, 0.16, 0.13);
      }
    } else if (isHit) {
      // Soft-bump near-drop warning: ceramic/glass rattle for fragile, container slosh for spillable
      if (mode === "break") {
        tone("triangle", 1840, 1620, 0.025, 0.055, 0.075);
        tone("sine", 2360, 1980, 0.08, 0.065, 0.06);
        noise(rainSound.whiteBuf, "highpass", 2600, 1800, 1.2, 0.025, 0.055, 0.06);
      } else if (mode === "spill") {
        noise(rainSound.whiteBuf, "bandpass", 940, 380, 1.8, 0.025, 0.14, 0.11);
        tone("sine", 280, 162, 0.03, 0.11, 0.08);
      } else {
        noise(rainSound.dropBuf, "bandpass", 920, 460, 1.4, 0.03, 0.065, 0.08);
      }
    }
  } else if (kind === "fail") {
    tone("sawtooth", 311.1, 290, 0.00, 0.14, 0.11, 920);
    tone("sawtooth", 233.1, 196, 0.13, 0.24, 0.12, 820);
  } else if (kind === "tick") {
    const late = !!opt;
    const f = late ? (Math.ceil(run.shift) % 2 === 0 ? 1560 : 1240) : 1080;
    tone(late ? "triangle" : "sine", f, f * 0.92, 0, late ? 0.045 : 0.032, late ? 0.13 : 0.075);
  } else if (kind === "step") {
    const surface = (opt && opt.surface) || "dry";
    const fast = !!(opt && opt.fast);
    const k = (fast ? 1.25 : 0.92) * (0.9 + Math.random() * 0.2);
    if (surface === "plank") {
      tone("triangle", 175 + Math.random() * 28, 108, 0, 0.075, 0.075 * k, 520);
      noise(rainSound.dropBuf, "bandpass", 460 + Math.random() * 140, 280, 1.8, 0, 0.055, 0.07 * k);
    } else if (surface === "wet") {
      tone("sine", 105 + Math.random() * 18, 52, 0, 0.045, 0.05 * k);
      noise(rainSound.dropBuf, "bandpass", 1250 + Math.random() * 480, 680, 1.1, 0, 0.068, 0.085 * k);
      noise(rainSound.whiteBuf, "highpass", 2100 + Math.random() * 500, 1200, 0.8, 0.004, 0.05, 0.032 * k);
    } else if (surface === "roof") {
      tone("sine", 92 + Math.random() * 16, 46, 0, 0.05, 0.06 * k);
      noise(rainSound.dropBuf, "bandpass", 700 + Math.random() * 220, 420, 1.2, 0, 0.052, 0.072 * k);
      noise(rainSound.whiteBuf, "bandpass", 1900 + Math.random() * 450, 1100, 1.4, 0, 0.036, 0.025 * k);
    } else {
      tone("sine", 112 + Math.random() * 18, 56, 0, 0.042, 0.055 * k);
      noise(rainSound.dropBuf, "lowpass", 360 + Math.random() * 120, 180, 0.9, 0, 0.048, 0.075 * k);
    }
  } else if (kind === "stair") {
    const up = opt !== "down";
    // Iron gate latch click + 3 quick concrete stair steps
    tone("triangle", up ? 880 : 660, up ? 620 : 480, 0, 0.045, 0.075);
    noise(rainSound.whiteBuf, "bandpass", 2100, 1200, 2.6, 0, 0.04, 0.055);
    for (let i = 0; i < 3; i++) {
      const d = 0.055 + i * 0.082;
      const f = up ? (115 + i * 16) : (148 - i * 16);
      tone("sine", f, f * 0.55, d, 0.05, 0.07);
      noise(rainSound.dropBuf, "lowpass", 420 + i * 40, 200, 0.9, d, 0.048, 0.08);
    }
  } else if (kind === "plank") {
    // Wooden rooftop plank creak + hollow settle
    tone("sawtooth", 245 + Math.random() * 35, 165, 0, 0.14, 0.055, 620);
    tone("triangle", 140, 92, 0.02, 0.09, 0.08, 420);
    noise(rainSound.dropBuf, "bandpass", 520, 310, 2.0, 0, 0.075, 0.07);
  } else if (kind === "shiftStart") {
    tone("triangle", 587.33, 587.33, 0.00, 0.10, 0.10);
    tone("triangle", 739.99, 739.99, 0.065, 0.11, 0.11);
    tone("sine", 880.00, 880.00, 0.13, 0.22, 0.13);
    tone("sine", 1760.0, 1760.0, 0.13, 0.16, 0.04);
  } else if (kind === "shiftEnd") {
    const good = (opt || 0) > 0;
    if (good) {
      tone("triangle", 659.25, 659.25, 0.00, 0.14, 0.12);
      tone("sine", 987.77, 987.77, 0.09, 0.28, 0.14);
      tone("sine", 1975.5, 1975.5, 0.09, 0.22, 0.05);
      tone("sine", 2637.0, 2637.0, 0.11, 0.18, 0.035);
    } else {
      tone("triangle", 587.33, 554.37, 0.00, 0.16, 0.10, 1200);
      tone("triangle", 440.00, 392.00, 0.14, 0.26, 0.11, 980);
    }
  } else if (kind === "offer") {
    tone("sine", 1318.5, 1318.5, 0.00, 0.15, 0.06);
    tone("sine", 2637.0, 2637.0, 0.00, 0.10, 0.025);
  } else if (kind === "ui") {
    const back = opt === "back";
    tone("triangle", back ? 520 : 840, back ? 340 : 560, 0, 0.028, 0.06);
    noise(rainSound.dropBuf, "bandpass", back ? 1400 : 2200, 900, 2.0, 0, 0.018, 0.035);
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
  const heatTalk = walkMode && (__bus.heat.phase === "scuffle" || __bus.heat.phase === "chase") ? 0.032 : 0;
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
  if (!rainSound.eventsArmed) {
    rainSound.eventsArmed = true;
    rainSound.nextHorn = now + 2.2 + Math.random() * 2.5;
    rainSound.nextVoice = now + 0.6 + Math.random() * 1.1;
    rainSound.nextPass = now + 3.5 + Math.random() * 3;
    rainSound.nextBell = now + 4 + Math.random() * 4;
    rainSound.nextRadio = now + 6 + Math.random() * 5;
    rainSound.nextClack = now + 5 + Math.random() * 4;
    rainSound.nextCricket = now + 3 + Math.random() * 3;
    rainSound.nextDrip = now + 2 + Math.random() * 2;
  }
  if (dayAmt > 0.45 && now >= rainSound.nextHorn) {
    cityHorn();
    rainSound.nextHorn = now + hornGap(nightAmt);
  }
  if (dayAmt > 0.3 && now >= rainSound.nextVoice) {
    cityVoice();
    rainSound.nextVoice = now + voiceGap(nightAmt, wet, low);
  }
  if (dayAmt > 0.4 && now >= rainSound.nextPass) {
    cityPass();
    rainSound.nextPass = now + passGap(nightAmt);
  }
  if (dayAmt > 0.55 && now >= rainSound.nextBell) {
    dayBell();
    rainSound.nextBell = now + 8 + Math.random() * 10;
  }
  if (dayAmt > 0.5 && now >= rainSound.nextRadio) {
    dayRadio();
    rainSound.nextRadio = now + 12 + Math.random() * 14;
  }
  if (nightAmt > 0.5 && now >= rainSound.nextClack) {
    nightClack();
    rainSound.nextClack = now + 4 + Math.random() * 7;
  }
  if (nightAmt > 0.55 && now >= rainSound.nextCricket) {
    nightCricket();
    rainSound.nextCricket = now + 6 + Math.random() * 8;
  }
  if (nightAmt > 0.4 && wet > 0.06 && now >= rainSound.nextDrip) {
    nightDrip();
    rainSound.nextDrip = now + 3 + Math.random() * 5;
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
  const stepDur = durStep || 0.395; // ~76 BPM eighth note (scales up under 20s)
  // 1. Warm electric piano chord on downbeat and gentle syncopation on step 5
  if (sub === 0 || sub === 5) {
    const chord = BGM_CHORDS[bar];
    const dur = sub === 0 ? stepDur * 4.4 : stepDur * 2.6;
    const vol = sub === 0 ? 0.042 : 0.026;
    for (let i = 0; i < chord.length; i++) {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "triangle" : "sine";
      // Subtle lofi tape detune
      o.frequency.setValueAtTime(chord[i] * (1 + (i - 1.5) * 0.0014), t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.035);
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
    const f = sub === 4 ? root * 1.498 : root;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(f, t);
    const g = ctx.createGain();
    const dur = stepDur * 2.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(sub === 0 ? 0.13 : 0.085, t + 0.025);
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
      const dt = e === 0 ? 0 : stepDur * 0.73;
      const peak = e === 0 ? 0.052 : 0.018;
      const dur = e === 0 ? stepDur * 1.65 : stepDur * 1.2;
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(mel * (e === 0 ? 1 : 0.9985), t + dt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(peak, t + dt + 0.016);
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
    o.frequency.setValueAtTime(92, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(sub === 0 ? 0.13 : 0.085, t);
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
    bp.frequency.value = 1150;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.048, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t, 0, 0.11);
    src.onended = cityDone([src, bp, g], false);
  }
  if (rainSound.dropBuf) {
    const swing = (sub & 1) ? stepDur * 0.08 : 0;
    const src = ctx.createBufferSource();
    src.buffer = rainSound.dropBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 4600;
    const g = ctx.createGain();
    const peak = (sub & 1) ? 0.016 : 0.026;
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
  const active = !!(bgmState.on && !document.hidden);
  const sheet = typeof run !== "undefined" && run.sheet;
  const want = active ? (sheet ? 0.18 : 0.28) : 0;
  const t = ctx.currentTime;
  if (Math.abs(bgmState.gainSet - want) > 0.004) {
    bgmState.gainSet = want;
    bgmState.bus.gain.setTargetAtTime(want, t, 0.18);
  }
  // Under 20s left on the shift timer: gently speed up tempo and brighten the filter.
  const lowTime = !!(walkMode && typeof run !== "undefined" && run.day && !sheet && run.shift > 0 && run.shift < 20);
  const urge = lowTime ? Math.max(0, Math.min(1, (20 - run.shift) / 20)) : 0;
  // Slightly warmer tape filter in rain or at night; brighten smoothly during final 20s
  const warmCut = 2400 - Math.max(__bus.wxNow.rain, __bus.darkness * 0.7) * 650 + (lowTime ? (550 + 950 * urge) : 0);
  if (bgmState.lpSet == null || Math.abs(bgmState.lpSet - warmCut) > 45) {
    bgmState.lpSet = warmCut;
    bgmState.lp.frequency.setTargetAtTime(warmCut, t, lowTime ? 0.22 : 0.5);
  }
  const qWant = lowTime ? (0.65 + 0.45 * urge) : 0.6;
  if (bgmState.qSet == null || Math.abs(bgmState.qSet - qWant) > 0.04) {
    bgmState.qSet = qWant;
    bgmState.lp.Q.setTargetAtTime(qWant, t, 0.25);
  }
  if (!active || ctx.state !== "running") {
    bgmState.nextStep = 0;
    return;
  }
  const stepDur = lowTime ? (0.395 - (0.018 + 0.037 * urge)) : 0.395;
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
    const sWant = alive ? 0.85 : 0;
    if (rainSound.sfxSet !== sWant) {
      rainSound.sfxSet = sWant;
      rainSound.sfxGain.gain.setTargetAtTime(sWant, rainSound.ctx.currentTime, 0.04);
    }
  }
  const wet = alive ? Math.max(0, Math.min(1, __bus.wxNow.rain)) : 0;
  const onRoof = !!(walkMode && roofStay);
  const underAwning = !!(walkMode && !onRoof && typeof runUnderAwning === "function" && runUnderAwning());
  // Rooftops hear open-sky rain wash; narrow alleys emphasize low-end enclosure & zinc drips; awnings muffle high wash.
  const low = !onRoof && camera.position.y < 10;
  const shelterMode = onRoof ? 2 : (underAwning ? 1 : 0);
  if (rainSound.low !== low || rainSound.shelter !== shelterMode) {
    rainSound.low = low;
    rainSound.shelter = shelterMode;
    const t = rainSound.ctx.currentTime;
    const wash = onRoof ? 0.56 : (underAwning ? 0.16 : (low ? 0.28 : 0.50));
    const body = onRoof ? 0.50 : (underAwning ? 0.94 : (low ? 0.86 : 0.52));
    rainSound.washGain.gain.setTargetAtTime(wash, t, 0.35);
    rainSound.bodyGain.gain.setTargetAtTime(body, t, 0.35);
  }
  // Cutoff raised to 0.06 so lingering transition haze never triggers rain hiss.
  if (wet <= 0.06) {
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
  const want = wet * (onRoof ? 0.22 : (underAwning ? 0.125 : (low ? 0.17 : 0.21)));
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
  const paused = (typeof runPaused === "function" && runPaused()) || (typeof run !== "undefined" && run && run.sheet);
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


function walkPlanX(x, z) {
  return x - SHEAR_K * z;
}

function walkSolidHit(b, x, z, pad) {
  if (b.r > 0) {
    const cx = b.wcx != null ? b.wcx : (b.wx + b.wx2) * 0.5;
    const cz = b.cz != null ? b.cz : (b.z + b.z2) * 0.5;
    const dx = x - cx, dz = z - cz;
    const rr = b.r + pad;
    return (dx * dx + dz * dz) < rr * rr;
  }
  return x > b.wx - pad && x < b.wx2 + pad && z > b.z - pad && z < b.z2 + pad;
}

function walkBlocked(x, z, opts) {
  const pad = opts && opts.pad != null ? opts.pad : WALK_R;
  const fromX = opts && opts.fromX != null ? opts.fromX : null;
  const fromZ = opts && opts.fromZ != null ? opts.fromZ : null;
  const hasFrom = fromX != null && fromZ != null;
  if (walkSolidFlat && pad <= WALK_GRID_PAD) {
    const solids = walkSolidsAt(x, z);
    if (solids) {
      for (let i = 0; i < solids.length; i++) {
        if (walkSolidHit(solids[i], x, z, pad)) return true;
      }
    }
  } else {
    for (let i = 0; i < walkSolids.length; i++) {
      if (walkSolidHit(walkSolids[i], x, z, pad)) return true;
    }
  }
  if (clutterFlat && !(opts && opts.clutter === false)) {
    const list = pad <= WALK_GRID_PAD ? clutterAt(x, z) : clutterSolids;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.dayOnly && !__bus.shopHourOn(1, c.trade)) continue;
        if (!walkSolidHit(c, x, z, pad)) continue;
        if (hasFrom && walkSolidHit(c, fromX, fromZ, pad)) {
          const cx = c.wcx != null ? c.wcx : (c.wx + c.wx2) * 0.5;
          const cz = c.cz != null ? c.cz : (c.z + c.z2) * 0.5;
          const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
          const f2 = (fromX - cx) * (fromX - cx) + (fromZ - cz) * (fromZ - cz);
          if (d2 > f2 + 1e-6) continue;
        }
        return true;
      }
    }
  }
  function npcHit(bx, bz, r) {
    if (bx == null || bz == null) return false;
    const dx = x - bx, dz = z - bz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    if (hasFrom) {
      // Anti-pinning: if already overlapping this NPC, allow movement that increases separation.
      const fx = fromX - bx, fz = fromZ - bz;
      const f2 = fx * fx + fz * fz;
      if (f2 < r * r && d2 > f2 + 1e-6) return false;
    }
    return true;
  }
  if (__bus.alleySleep && __bus.sleepNight() && !(opts && opts.sleepers === false)) {
    for (let i = 0; i < __bus.alleySleep.length; i++) {
      const rec = __bus.alleySleep[i];
      const along = rec.axis === "z" ? z - rec.z : x - rec.x;
      const cross = rec.axis === "z" ? x - rec.x : z - rec.z;
      if (Math.abs(along) < rec.halfAlong + pad && Math.abs(cross) < rec.halfCross + pad) return true;
    }
  }
  if (opts && opts.bodies === false) return false;
  if (z < -3.3) for (let i = 0; i < __bus.traffic.length; i++) {
    const root = __bus.traffic[i];
    const ride = root.userData && root.userData.ride;
    if (!ride) continue;
    const wx = ride.x + SHEAR_K * root.position.z;
    const wz = root.position.z;
    const hx = Math.max(0.7, ride.len * 0.5) + 0.35;
    const hz = (ride.free ? 0.45 : 1.15) + 0.3;
    if (Math.abs(x - wx) < hx && Math.abs(z - wz) < hz) return true;
  }
  const bodyR = 0.34;
  for (let i = 0; i < __bus.walkers.length; i++) {
    const fig = __bus.walkers[i];
    if (!fig.visible || __bus.walkerHome(fig.userData)) continue;
    const wx = fig.parent === __bus.city ? fig.position.x + SHEAR_K * fig.position.z : fig.position.x;
    if (npcHit(wx, fig.position.z, bodyR)) return true;
  }
  if (typeof __bus.cityFolk !== "undefined") {
    for (let i = 0; i < __bus.cityFolk.length; i++) {
      const u = __bus.cityFolk[i];
      if (!u || !u.fig || !u.fig.visible) continue;
      if (npcHit(u.x, u.z, bodyR)) return true;
    }
  }
  if (typeof __bus.alleyHeat !== "undefined") {
    for (let i = 0; i < __bus.alleyHeat.length; i++) {
      const rec = __bus.alleyHeat[i];
      if (!rec || !rec.fig || !rec.fig.visible) continue;
      if (npcHit(rec.x, rec.z, bodyR)) return true;
    }
  }
  if (typeof __bus.gangFight !== "undefined") {
    for (let i = 0; i < __bus.gangFight.length; i++) {
      const rec = __bus.gangFight[i];
      if (!rec || !rec.fig || !rec.fig.visible) continue;
      if (npcHit(rec.x, rec.z, bodyR)) return true;
    }
  }
  if (typeof run !== "undefined" && run && run.jobs) {
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (!j || j.roof || !j.fig || !j.fig.visible) continue;
      if (j.state !== "carried" && j.state !== "done") continue;
      if (npcHit(j.x, j.z, bodyR)) return true;
    }
  }
  return false;
}

// Same feather as the ground: alpha starts to fall once this passes 8.
function walkFeather(x, z) {
  const px = walkPlanX(x, z);
  const outX = Math.max(0, Math.max(-px, px - SITE_W));
  const outZ = Math.max(0, Math.max(-z, z - SITE_D));
  const outside = Math.hypot(outX, outZ);
  const wobble = Math.sin(x * 0.085) * 2.4 + Math.sin(z * 0.07 + x * 0.04) * 1.8;
  return outside + wobble;
}

function walkInside(x, z) {
  if (z < WALK_KERB_N || z > WALK_KERB_S) return false;
  return walkFeather(x, z) < 7.5;
}

// The old west end of Lung Chun Avenue is built over. Search outward from the
// open run so a later footprint change does not leave the player inside a wall.
function walkClear(x, z) {
  if (walkInside(x, z) && !walkBlocked(x, z)) return { x, z };
  for (let ring = 1; ring <= 14; ring++) {
    const step = 0.4 * ring;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const nx = x + Math.cos(a) * step;
      const nz = z + Math.sin(a) * step;
      if (walkInside(nx, nz) && !walkBlocked(nx, nz)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

function syncStreetChrome() {
  const pad = document.getElementById("walk-pad");
  if (pad) {
    pad.classList.toggle("on", walkMode);
    pad.setAttribute("aria-hidden", walkMode ? "false" : "true");
  }
  const shell = document.getElementById("ui");
  if (shell) {
    shell.classList.toggle("walk-bare", walkMode);
  }
  const startBtn = document.getElementById("start");
  if (startBtn) startBtn.hidden = deliveryOn;
  const toolsEl = document.getElementById("tools");
  if (toolsEl) toolsEl.hidden = deliveryOn || walkMode;
  const headerEl = document.querySelector("header.panel");
  if (headerEl) headerEl.hidden = !walkMode;
  const mapEl = document.getElementById("minimap");
  if (mapEl) mapEl.hidden = !walkMode;
  const hintEl = document.getElementById("hint");
  if (hintEl) hintEl.textContent = deliveryOn ? t("hintWalk") : t("hint");
  fitRunHub();
}

function setWalk(on, fromPlace) {
  setStreet(on ? "walk" : "view", fromPlace);
}

function purgeStreetCast() {
  for (let i = 0; i < __bus.cityFolk.length; i++) __bus.dropFolk(__bus.cityFolk[i]);
  __bus.dropKeepers();
  for (let i = __bus.alleyHeat.length - 1; i >= 0; i--) __bus.dropHeatOne(__bus.alleyHeat[i]);
  __bus.heat.phase = "quiet";
  __bus.heat.t = 0;
  __bus.heat.spot = null;
  __bus.heat.leaving = false;
  for (let i = __bus.gangFight.length - 1; i >= 0; i--) __bus.dropGangOne(__bus.gangFight[i]);
  __bus.gang.leaving = false;
  __bus.dropSleepMeshes();
  __bus.renderWetReflection.figs = null;
}

function setStreet(kind, fromPlace) {
  const on = kind !== "view";
  if (!on && deliveryOn) return;
  if (roofStay && !on) leaveRoof(true);
  if (on === walkMode) return;
  viewGlide = null;
  walkMode = on;
  syncPace();
  __bus.applyCityLod(on);
  if (!on) purgeStreetCast();
  if (!on) {
    releaseStick();
    if (run.rider) run.rider.visible = false;
  }
  if (on) {
    setSettings(false);
    closeLegend();
    closeCard();
    const section = document.getElementById("section");
    const floor = document.getElementById("floor");
    if (section) section.value = 100;
    if (floor) floor.value = 14;
    setSection(1);
    setFloor(14);
  }
  if (on) {
    walkReturn = {
      pos: camera.position.clone(),
      tgt: controls.target.clone(),
      fov: camera.fov,
      near: camera.near
    };
    controls.enabled = false;
    let x, z, yaw, pitch, fov;
    const place = fromPlace && zoneViews[fromPlace];
    if (place && place.stand) {
      const spot = walkClear(place.stand[0] + SHEAR_K * place.stand[1], place.stand[1]);
      x = spot.x;
      z = spot.z;
      yaw = place.yaw;
      pitch = -0.04;
      fov = 62;
      walkPinned = true;
      walkHome = null;
    } else {
      const pose = walkEntryPose();
      const spot = walkClear(pose.x, pose.z);
      x = spot.x;
      z = spot.z;
      yaw = pose.yaw;
      pitch = pose.pitch;
      fov = pose.fov;
      walkPinned = false;
      walkHome = { x: x, z: z };
      clearNpcsAtEntry();
    }
    camera.near = 0.05;
    // Changing the euler order rebuilds the quaternion from the old angles
    // and tilts the frame. Put the orbit orientation back first, so the
    // glide starts on the picture that is already showing.
    const heldQuat = camera.quaternion.clone();
    camera.rotation.order = "YXZ";
    camera.quaternion.copy(heldQuat);
    beginWalkGlide(x, z, yaw, pitch, fov, !place);
    renderer.domElement.style.touchAction = "none";
  } else {
    walkGlide = null;
    roofBridgeWalk = null;
    walkHeld.clear();
    lookDrag = null;
    controls.enabled = true;
    renderer.domElement.style.touchAction = handset ? "none" : "";
    if (walkReturn) {
      camera.fov = walkReturn.fov;
      camera.near = walkReturn.near;
      camera.updateProjectionMatrix();
    }
    camera.rotation.order = "XYZ";
  }
  syncStreetChrome();
  fitDockText();
  __bus.syncAlleyStreams();
  if (!__bus.streetPropsLive()) {
    for (let i = 0; i < __bus.shopStreams.length; i++) __bus.packShopStay(__bus.shopStreams[i]);
    __bus.shopCam.walk = false;
    __bus.shopCam.stayPacked = true;
    __bus.shopCam.pending = false;
    __bus.shopCam.mode = "stay";
    __bus.shopCam.cursor = __bus.shopStreams.length;
  }
}

function applyWalkGlide(g, s) {
  if (g.direct) {
    openingGlidePoint(g.fromPos, g.toPos, s, camera.position);
    camera.up.set(0, 1, 0);
    camera.rotation.order = "YXZ";
    if (g.behind && !g.trackAim) {
      camera.quaternion.copy(g.fromQuat).slerp(g.toQuat, s);
      camera.rotation.order = "YXZ";
    } else if (g.trackAim) {
      const fovNow = g.fromFov + (g.toFov - g.fromFov) * s;
      const nx = g.roadN0.x + (g.roadN1.x - g.roadN0.x) * s;
      const ny = g.roadN0.y + (g.roadN1.y - g.roadN0.y) * s;
      const aim = yawPitchForNdc(camera.position, g.roadMark, nx, ny, fovNow, g.roadAspect);
      camera.rotation.set(aim.pitch, aim.yaw, 0);
    } else {
      camera.rotation.set(g.fromPitch + g.dPitch * s, g.fromYaw + g.dYaw * s, 0);
    }
  } else {
    // A place-to-place hop still clears the roofs, then drops to the eye.
    const travel = Math.min(1, s / 0.62);
    const travelS = travel * travel * (3 - 2 * travel);
    const fall = Math.max(0, (s - 0.55) / 0.45);
    const fallS = fall * fall * (3 - 2 * fall);
    const from = g.fromPos, to = g.toPos;
    const high = Math.max(58, from.y * 0.42);
    camera.position.set(
      from.x + (to.x - from.x) * travelS,
      (from.y + (high - from.y) * Math.min(1, travelS)) * (1 - fallS) + to.y * fallS,
      from.z + (to.z - from.z) * travelS
    );
    camera.quaternion.copy(g.fromQuat).slerp(g.toQuat, s);
  }
  camera.fov = g.fromFov + (g.toFov - g.fromFov) * s;
  camera.near = 0.05;
  camera.updateProjectionMatrix();
}

function roofBlockHit(b, x, z, pad) {
  const p = pad == null ? ROOF_PAD : pad;
  if (b.r > 0) {
    const dx = x - b.cx, dz = z - b.cz;
    const rr = b.r + p;
    return (dx * dx + dz * dz) < rr * rr;
  }
  return x > b.x - p && x < b.x2 + p && z > b.z - p && z < b.z2 + p;
}

function roofLanding(door) {
  const deck = door.deck;
  const m = ROOF_EDGE;
  const x0 = deck.x + m, x1 = deck.x + deck.w - m;
  const z0 = deck.z + m, z1 = deck.z + deck.d - m;
  if (x1 - x0 < 0.3 || z1 - z0 < 0.3) return null;
  function free(x, z) {
    if (x < x0 || x > x1 || z < z0 || z > z1) return false;
    const blocks = deck.blocks;
    for (let i = 0; i < blocks.length; i++) {
      if (roofBlockHit(blocks[i], x, z, ROOF_PAD)) return false;
    }
    return true;
  }
  // Land the player right outside the rooftop stairhead bulkhead door when present.
  const sh = deck.stairhead;
  if (sh) {
    if (free(sh.doorX, sh.doorZ)) return { x: sh.doorX, z: sh.doorZ, yaw: sh.exitYaw };
    for (let ring = 1; ring <= 6; ring++) {
      const step = 0.25 * ring;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const nx = sh.doorX + Math.cos(a) * step;
        const nz = sh.doorZ + Math.sin(a) * step;
        if (free(nx, nz)) return { x: nx, z: nz, yaw: sh.exitYaw };
      }
    }
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let sx = clamp(door.x, x0, x1);
  let sz = clamp(door.z, z0, z1);
  if (door.face === "n") sz = z0;
  else if (door.face === "s") sz = z1;
  else if (door.face === "w") sx = x0;
  else sx = x1;
  if (free(sx, sz)) return { x: sx, z: sz, yaw: door.inYaw };
  for (let ring = 1; ring <= 10; ring++) {
    const step = 0.35 * ring;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const nx = sx + Math.cos(a) * step;
      const nz = sz + Math.sin(a) * step;
      if (free(nx, nz)) return { x: nx, z: nz, yaw: door.inYaw };
    }
  }
  const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
  if (free(cx, cz)) return { x: cx, z: cz, yaw: door.inYaw };
  return null;
}

function roofBlocked(x, z, opts) {
  const s = roofStay;
  if (!s) return true;
  if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return true;
  const fromX = opts && opts.fromX != null ? opts.fromX : null;
  const fromZ = opts && opts.fromZ != null ? opts.fromZ : null;
  const hasFrom = fromX != null && fromZ != null;
  const blocks = s.blocks;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!roofBlockHit(b, x, z, ROOF_PAD)) continue;
    // If already overlapping a prop's margin (e.g. tight landing), allow stepping outward to escape.
    if (hasFrom && roofBlockHit(b, fromX, fromZ, ROOF_PAD)) {
      const cx = b.r > 0 ? b.cx : (b.x + b.x2) * 0.5;
      const cz = b.r > 0 ? b.cz : (b.z + b.z2) * 0.5;
      const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      const f2 = (fromX - cx) * (fromX - cx) + (fromZ - cz) * (fromZ - cz);
      if (d2 > f2 + 1e-6) continue;
    }
    return true;
  }
  if (opts && opts.bodies === false) return false;
  function roofNpcHit(bx, bz, r) {
    if (bx == null || bz == null) return false;
    const dx = x - bx, dz = z - bz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    if (hasFrom) {
      const fx = fromX - bx, fz = fromZ - bz;
      const f2 = fx * fx + fz * fz;
      if (f2 < r * r && d2 > f2 + 1e-6) return false;
    }
    return true;
  }
  if (typeof __bus.roofVisit !== "undefined") {
    for (let i = 0; i < __bus.roofVisit.length; i++) {
      const f = __bus.roofVisit[i];
      if (!f || !f.visible) continue;
      if (roofNpcHit(f.position.x, f.position.z, 0.32)) return true;
    }
  }
  if (typeof run !== "undefined" && run && run.jobs) {
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (!j || !j.roof || !j.fig || !j.fig.visible) continue;
      if (j.state !== "carried" && j.state !== "done") continue;
      if (!roofOnDeck(roofJobDeck(j), j.door >= 0 ? roofDoors[j.door] : null)) continue;
      if (roofNpcHit(j.x, j.z, 0.34)) return true;
    }
  }
  return false;
}

// The deck edge is open air, so the lens may hang past it at the street boom,
// while respecting current-deck props, linked neighboring roof props, and taller adjacent buildings.
function roofCamBlocked(x, z, cy) {
  const s = roofStay;
  if (!s) return false;
  const blocks = s.blocks;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.thin) continue;
    if (roofBlockHit(b, x, z, ROOF_PAD)) return true;
  }
  const camY = cy != null ? cy : s.y + 1.5;
  for (let i = 0; i < roofDecks.length; i++) {
    const d = roofDecks[i];
    if (d === s.deck) continue;
    if (x < d.x - 1.5 || x > d.x + d.w + 1.5 || z < d.z - 1.5 || z > d.z + d.d + 1.5) continue;
    if (camY < (d.parapetTop || d.y + 0.5) + 0.15 && x > d.x - 0.16 && x < d.x + d.w + 0.16 && z > d.z - 0.16 && z < d.z + d.d + 0.16) {
      return true;
    }
    if (d.y >= s.y - 1.5 && d.y <= s.y + 1.8 && d.blocks) {
      for (let k = 0; k < d.blocks.length; k++) {
        const b = d.blocks[k];
        if (b.thin) continue;
        if (roofBlockHit(b, x, z, ROOF_PAD)) return true;
      }
    }
  }
  return false;
}

function seatRoofDoors() {
  for (let i = 0; i < roofDoors.length; i++) {
    const d = roofDoors[i];
    const spot = roofLanding(d);
    if (!spot) { d.live = false; continue; }
    d.upX = spot.x;
    d.upZ = spot.z;
    d.upYaw = spot.yaw != null ? spot.yaw : d.inYaw;
    // Cap outward search to 0.72 m so triggers stay at their own doorway and never drift across narrow 1.5 m alleys.
    let found = false;
    for (let s = 0; s <= 6; s++) {
      const nx = d.x + d.ox * s * 0.12;
      const nz = d.z + d.oz * s * 0.12;
      if (walkInside(nx, nz) && !walkBlocked(nx, nz, { bodies: false })) {
        d.x = nx;
        d.z = nz;
        found = true;
        break;
      }
    }
    d.live = found;
  }
}

function roofSameDeck(door) {
  if (!roofStay || !door) return false;
  if (roofStay.door === door) return true;
  return !!(roofStay.deck && door.deck && roofStay.deck === door.deck);
}

function roofSameCluster(deckA, deckB) {
  if (!deckA || !deckB) return false;
  if (deckA === deckB) return true;
  return deckA.cluster >= 0 && deckA.cluster === deckB.cluster;
}

function roofJobDeck(job) {
  if (!job) return null;
  if (job.roofDeck) return job.roofDeck;
  if (job.door >= 0 && roofDoors[job.door]) return roofDoors[job.door].deck || null;
  return null;
}

function roofOnDeck(deck, door) {
  if (!roofStay) return false;
  if (deck) return roofStay.deck === deck;
  return roofSameDeck(door);
}

function roofClusterDoors(fromDeck) {
  if (!fromDeck) return [];
  const list = [];
  const seen = new Set([fromDeck]);
  const q = [{ deck: fromDeck, hops: 0 }];
  while (q.length) {
    const item = q.shift();
    const cur = item.deck;
    const doors = cur.doors || [];
    for (let i = 0; i < doors.length; i++) {
      if (doors[i] && doors[i].live) list.push({ door: doors[i], deck: cur, hops: item.hops });
    }
    const links = cur.links || [];
    for (let i = 0; i < links.length; i++) {
      const nb = links[i].to;
      if (nb && !seen.has(nb)) { seen.add(nb); q.push({ deck: nb, hops: item.hops + 1 }); }
    }
  }
  return list;
}

function roofClusterExitDoor(fromDeck, targetX, targetZ) {
  if (!fromDeck) return roofStay ? roofStay.door : null;
  const entries = roofClusterDoors(fromDeck);
  if (!entries.length) return roofStay ? roofStay.door : null;
  if (targetX != null && targetZ != null) {
    let best = entries[0].door, bestScore = Infinity;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const sc = e.hops * 8 + Math.hypot(e.door.x - targetX, e.door.z - targetZ);
      if (sc < bestScore) { bestScore = sc; best = e.door; }
    }
    return best;
  }
  return entries[0].door;
}

function roofBestClusterEntry(targetDeck, fromX, fromZ) {
  if (!targetDeck) return null;
  const entries = roofClusterDoors(targetDeck);
  if (!entries.length) return null;
  let best = entries[0].door, bestScore = Infinity;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const sc = Math.hypot(e.door.x - fromX, e.door.z - fromZ) + e.hops * 5;
    if (sc < bestScore) { bestScore = sc; best = e.door; }
  }
  return best;
}

function roofExitNear() {
  if (!roofStay || !roofStay.deck) return null;
  const doors = roofStay.deck.doors || [];
  let best = null, bestD = 2.85;
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    if (!d || !d.live) continue;
    const dist = Math.hypot(walkX - d.upX, walkZ - d.upZ);
    if (dist > bestD) continue;
    if (dist > 1.65 && !runRoofSight(walkX, walkZ, d.upX, d.upZ, roofStay.deck)) continue;
    bestD = dist;
    best = d;
  }
  if (best) return best;
  // Safety net: if a cluster somehow has no live doors, never trap the player on the roof.
  if (!roofClusterDoors(roofStay.deck).length) return roofStay.door;
  return null;
}

function roofDeckSpotClear(deck, x, z) {
  const x0 = deck.x + ROOF_EDGE, x1 = deck.x + deck.w - ROOF_EDGE;
  const z0 = deck.z + ROOF_EDGE, z1 = deck.z + deck.d - ROOF_EDGE;
  if (x < x0 || x > x1 || z < z0 || z > z1) return false;
  const blocks = deck.blocks || [];
  for (let i = 0; i < blocks.length; i++) {
    if (roofBlockHit(blocks[i], x, z, ROOF_PAD)) return false;
  }
  return true;
}

// Cached 0.35 m intra-deck walkable grid for obstacle-aware rooftop pathfinding & flood-fill reachability.
function roofDeckNav(deck) {
  if (!deck) return null;
  if (deck._nav) return deck._nav;
  const step = 0.35;
  const x0 = deck.x + ROOF_EDGE, x1 = deck.x + deck.w - ROOF_EDGE;
  const z0 = deck.z + ROOF_EDGE, z1 = deck.z + deck.d - ROOF_EDGE;
  if (x1 - x0 < 0.25 || z1 - z0 < 0.25) return null;
  const w = Math.max(1, Math.ceil((x1 - x0) / step));
  const h = Math.max(1, Math.ceil((z1 - z0) / step));
  const sx = (x1 - x0) / w;
  const sz = (z1 - z0) / h;
  const n = w * h;
  const g = new Uint8Array(n);
  for (let iz = 0; iz < h; iz++) {
    const wz = z0 + (iz + 0.5) * sz;
    for (let ix = 0; ix < w; ix++) {
      const wx = x0 + (ix + 0.5) * sx;
      if (roofDeckSpotClear(deck, wx, wz)) g[iz * w + ix] = 1;
    }
  }
  deck._nav = {
    deck: deck, x0: x0, z0: z0, sx: sx, sz: sz, w: w, h: h, grid: g,
    gScore: new Float32Array(n), parent: new Int32Array(n), stamp: new Int32Array(n), runId: 0
  };
  return deck._nav;
}

function roofDeckSnapCell(nav, x, z) {
  if (!nav) return -1;
  const w = nav.w, h = nav.h, g = nav.grid;
  const ix0 = Math.max(0, Math.min(w - 1, Math.floor((x - nav.x0) / nav.sx)));
  const iz0 = Math.max(0, Math.min(h - 1, Math.floor((z - nav.z0) / nav.sz)));
  if (g[iz0 * w + ix0]) return iz0 * w + ix0;
  for (let r = 1; r <= 6; r++) {
    let best = -1, bestD2 = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = ix0 + dx, nz = iz0 + dz;
        if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        const idx = nz * w + nx;
        if (!g[idx]) continue;
        const cx = nav.x0 + (nx + 0.5) * nav.sx, cz = nav.z0 + (nz + 0.5) * nav.sz;
        if (!runRoofSight(x, z, cx, cz, nav.deck)) continue;
        const d2 = (cx - x) * (cx - x) + (cz - z) * (cz - z);
        if (d2 < bestD2) { bestD2 = d2; best = idx; }
      }
    }
    if (best >= 0) return best;
  }
  for (let r = 1; r <= 3; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = ix0 + dx, nz = iz0 + dz;
        if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        if (g[nz * w + nx]) return nz * w + nx;
      }
    }
  }
  return -1;
}

function roofDeckPath(deck, sx, sz, tx, tz) {
  if (!deck) return null;
  if (runRoofSight(sx, sz, tx, tz, deck)) {
    return { pts: [{ x: sx, z: sz }, { x: tx, z: tz }], dist: Math.hypot(tx - sx, tz - sz) };
  }
  const nav = roofDeckNav(deck);
  if (!nav) return null;
  const sIdx = roofDeckSnapCell(nav, sx, sz);
  const tIdx = roofDeckSnapCell(nav, tx, tz);
  if (sIdx < 0 || tIdx < 0) return null;
  if (sIdx === tIdx) return { pts: [{ x: sx, z: sz }, { x: tx, z: tz }], dist: Math.hypot(tx - sx, tz - sz) };
  const w = nav.w, h = nav.h, g = nav.grid;
  const gScore = nav.gScore, parent = nav.parent, stamp = nav.stamp;
  const id = ++nav.runId;
  const txC = tIdx % w, tzC = (tIdx / w) | 0;
  const heapIdx = [sIdx];
  const heapF = [Math.hypot((txC - (sIdx % w)) * nav.sx, (tzC - ((sIdx / w) | 0)) * nav.sz)];
  stamp[sIdx] = id;
  gScore[sIdx] = 0;
  parent[sIdx] = -1;
  const diag = Math.hypot(nav.sx, nav.sz);
  const dirs = [[-1,0,nav.sx],[1,0,nav.sx],[0,-1,nav.sz],[0,1,nav.sz],[-1,-1,diag],[1,-1,diag],[-1,1,diag],[1,1,diag]];
  let found = false;
  let pops = 0;
  while (heapIdx.length && pops++ < 4000) {
    const cur = heapIdx[0];
    const lastI = heapIdx.pop();
    const lastF = heapF.pop();
    if (heapIdx.length) {
      heapIdx[0] = lastI; heapF[0] = lastF;
      let p = 0;
      const n = heapIdx.length;
      while (true) {
        let l = p * 2 + 1, r = l + 1, best = p;
        if (l < n && heapF[l] < heapF[best]) best = l;
        if (r < n && heapF[r] < heapF[best]) best = r;
        if (best === p) break;
        const ti = heapIdx[p], tf = heapF[p];
        heapIdx[p] = heapIdx[best]; heapF[p] = heapF[best];
        heapIdx[best] = ti; heapF[best] = tf;
        p = best;
      }
    }
    if (cur === tIdx) { found = true; break; }
    const cx = cur % w, cz = (cur / w) | 0;
    const baseG = gScore[cur];
    for (let k = 0; k < 8; k++) {
      const dx = dirs[k][0], dz = dirs[k][1];
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      const ni = nz * w + nx;
      if (!g[ni]) continue;
      if (dx && dz && (!g[cz * w + nx] || !g[nz * w + cx])) continue;
      const ng = baseG + dirs[k][2];
      if (stamp[ni] === id && ng >= gScore[ni]) continue;
      stamp[ni] = id;
      gScore[ni] = ng;
      parent[ni] = cur;
      const f = ng + Math.hypot((txC - nx) * nav.sx, (tzC - nz) * nav.sz);
      let pos = heapIdx.length;
      heapIdx.push(ni); heapF.push(f);
      while (pos > 0) {
        const up = (pos - 1) >> 1;
        if (heapF[up] <= heapF[pos]) break;
        const ti = heapIdx[up], tf = heapF[up];
        heapIdx[up] = heapIdx[pos]; heapF[up] = heapF[pos];
        heapIdx[pos] = ti; heapF[pos] = tf;
        pos = up;
      }
    }
  }
  if (!found) return null;
  const raw = [];
  let c = tIdx;
  while (c >= 0 && raw.length < 400) {
    raw.push({ x: nav.x0 + ((c % w) + 0.5) * nav.sx, z: nav.z0 + (((c / w) | 0) + 0.5) * nav.sz });
    c = parent[c];
  }
  raw.reverse();
  raw[0] = { x: sx, z: sz };
  raw[raw.length - 1] = { x: tx, z: tz };
  const smooth = [raw[0]];
  let a = 0;
  while (a < raw.length - 1) {
    let best = a + 1;
    for (let b = Math.min(raw.length - 1, a + 24); b > a + 1; b--) {
      if (runRoofSight(raw[a].x, raw[a].z, raw[b].x, raw[b].z, deck)) { best = b; break; }
    }
    smooth.push(raw[best]);
    a = best;
  }
  let dist = 0;
  for (let i = 1; i < smooth.length; i++) dist += Math.hypot(smooth[i].x - smooth[i - 1].x, smooth[i].z - smooth[i - 1].z);
  return { pts: smooth, dist: dist };
}

function roofDeckReachable(deck, ax, az, bx, bz) {
  return !!roofDeckPath(deck, ax, az, bx, bz);
}

function buildRoofLinks() {
  for (let i = 0; i < roofDecks.length; i++) {
    roofDecks[i].links = [];
    roofDecks[i].doors = [];
    roofDecks[i].cluster = -1;
    roofDecks[i].clusterSize = 1;
  }
  for (let i = 0; i < roofDoors.length; i++) {
    const d = roofDoors[i];
    if (d.live && d.deck) d.deck.doors.push(d);
  }
  // Check whether any third building roof rises into the gap between two linked decks.
  function bridgeGapBlocked(a, b, x0, x1, z0, z1, minY) {
    for (let k = 0; k < roofDecks.length; k++) {
      const c = roofDecks[k];
      if (c === a || c === b) continue;
      if ((c.parapetTop || c.y + 0.5) < minY - 0.4) continue;
      if (x1 > c.x + 0.05 && x0 < c.x + c.w - 0.05 && z1 > c.z + 0.05 && z0 < c.z + c.d - 0.05) return true;
    }
    return false;
  }
  const bridgePlanks = [];
  const bridgeFrames = [];
  const bridgeRails = [];
  const bridgePatches = [];
  const bridgeBlocks = [];
  const bridgeW = 0.92;
  const halfTrigger = 0.55;
  function addBridgeGeometry(axis, edgeA, edgeB, crossMid, dir, deckA, deckB, bridgeY, spanLen) {
    const spanMid = (edgeA + edgeB) * 0.5;
    const isX = axis === "x";
    function pushBox(list, along, y, across, sAlong, sy, sAcross, tint) {
      if (isX) list.push({ x: along, y: y, z: across, sx: sAlong, sy: sy, sz: sAcross, tint: tint });
      else list.push({ x: across, y: y, z: along, sx: sAcross, sy: sy, sz: sAlong, tint: tint });
    }
    const halfW = bridgeW * 0.5;
    const seedX = isX ? spanMid : crossMid;
    const seedZ = isX ? crossMid : spanMid;
    // 1. Monsoon-weathered salvage timber planks with uneven widths, lateral jitter, and occasional zinc patch plates.
    const slatD = 0.135;
    const slatGap = 0.028;
    const pitch = slatD + slatGap;
    const nSlats = Math.max(4, Math.floor((spanLen + slatGap) / pitch));
    const usedLen = nSlats * slatD + (nSlats - 1) * slatGap;
    const startAlong = spanMid - usedLen * 0.5 + slatD * 0.5;
    for (let s = 0; s < nSlats; s++) {
      const pos = startAlong + s * pitch;
      const r1 = __bus.lotRoll(seedX + s * 0.37, seedZ - s * 0.19, 0x3b1);
      const r2 = __bus.lotRoll(seedX - s * 0.23, seedZ + s * 0.41, 0x7c5);
      const wJitter = bridgeW + (r1 - 0.5) * 0.10;
      const latOff = (r2 - 0.5) * 0.045;
      const boardD = slatD * (0.86 + r1 * 0.22);
      const t = __bus.soilTint(isX ? pos : crossMid, isX ? crossMid : pos, s % 3);
      pushBox(bridgePlanks, pos, bridgeY + (r2 - 0.5) * 0.008, crossMid + latOff, boardD, 0.044, wJitter, t);
    }
    // Occasional salvaged corrugated-iron / zinc mend plate nailed over worn boards on longer spans.
    if (spanLen > 1.35 && __bus.lotRoll(seedX, seedZ, 0x91e) > 0.42) {
      const patchOff = (__bus.lotRoll(seedX, seedZ, 0x22a) - 0.5) * (spanLen * 0.32);
      const patchLen = Math.min(0.62, spanLen * 0.34);
      pushBox(bridgePatches, spanMid + patchOff, bridgeY + 0.028, crossMid, patchLen, 0.012, bridgeW * 0.86, 0x8b867d);
    }
    // 2. Heavy weathered timber under-bearers + rough side kerbs.
    const kerbY = bridgeY + 0.038;
    const bearerY = bridgeY - 0.055;
    [-1, 1].forEach(side => {
      pushBox(bridgeFrames, spanMid, bearerY, crossMid + side * (halfW - 0.12), spanLen + 0.06, 0.072, 0.074, 0x7f776c);
      pushBox(bridgeFrames, spanMid, kerbY, crossMid + side * (halfW - 0.035), spanLen, 0.056, 0.05, 0x8c8276);
    });
    // 3. Rusted salvaged iron-pipe handrails + stanchions (no bright modern safety caps).
    const railH = 0.80 + (__bus.lotRoll(seedX, seedZ, 0x44f) - 0.5) * 0.10;
    const railSide = halfW - 0.025;
    const endOff = spanLen * 0.5 - 0.05;
    const postPositions = [-endOff, endOff];
    if (spanLen > 1.75) postPositions.push(0);
    [-1, 1].forEach(side => {
      const c = crossMid + side * railSide;
      const sideH = railH + (side < 0 ? 0 : (__bus.lotRoll(seedX, seedZ, 0x55d) - 0.5) * 0.04);
      pushBox(bridgeRails, spanMid, bridgeY + sideH, c, spanLen, 0.034, 0.034, 0x8a847c);
      pushBox(bridgeRails, spanMid, bridgeY + sideH * 0.50, c, spanLen, 0.024, 0.024, 0x7a7268);
      for (let p = 0; p < postPositions.length; p++) {
        const pa = spanMid + postPositions[p];
        pushBox(bridgeRails, pa, bridgeY + sideH * 0.5, c, 0.038, sideH + 0.03, 0.038, 0x847c72);
      }
    });
    // 4. Rough concrete-block & aged-timber parapet steps descending onto both decks.
    function addStair(edge, inwardDir, deckY, deckSpan) {
      const rise = bridgeY - 0.024 - deckY;
      if (rise <= 0.10) return;
      const nSteps = Math.max(2, Math.min(6, Math.round(rise / 0.22)));
      const stepH = rise / nSteps;
      const treadD = Math.min(0.24, Math.max(0.15, (deckSpan * 0.36) / nSteps));
      const stairW = bridgeW * 0.92;
      const startEdge = edge + inwardDir * 0.18;
      for (let s = 0; s < nSteps; s++) {
        const stepTop = bridgeY - 0.024 - stepH * (s + 1);
        if (stepTop <= deckY + 0.02) break;
        const pos = startEdge + inwardDir * (s * treadD + treadD * 0.5);
        const rStep = __bus.lotRoll(isX ? pos : crossMid, isX ? crossMid : pos, 0x61b + s);
        const t = __bus.soilTint(isX ? pos : crossMid, isX ? crossMid : pos, s % 3);
        const blockH = Math.max(0.06, stepTop - deckY);
        if (s === nSteps - 1 || rStep > 0.45) {
          // Stacked rough concrete-block step
          pushBox(bridgeBlocks, pos, deckY + blockH * 0.5, crossMid, treadD + 0.02, blockH, stairW * (0.94 + rStep * 0.06), t);
        } else {
          // Aged timber plank tread on rough concrete-block risers
          pushBox(bridgePlanks, pos, stepTop - 0.022, crossMid, treadD + 0.02, 0.044, stairW, t);
          const riserH = Math.max(0.04, stepTop - 0.044 - deckY);
          [-1, 1].forEach(side => {
            pushBox(bridgeBlocks, pos, deckY + riserH * 0.5, crossMid + side * (stairW * 0.38), treadD * 0.82, riserH, 0.14, 0x848078);
          });
        }
      }
    }
    const spanA = isX ? deckA.w : deckA.d;
    const spanB = isX ? deckB.w : deckB.d;
    addStair(edgeA, -dir, deckA.y, spanA);
    addStair(edgeB, dir, deckB.y, spanB);
  }
  for (let i = 0; i < roofDecks.length; i++) {
    const a = roofDecks[i];
    for (let j = i + 1; j < roofDecks.length; j++) {
      const b = roofDecks[j];
      const dy = Math.abs(a.y - b.y);
      // Link same-level or gently stepped decks (eliminates 2.5 m vertical cliffs).
      if (dy > 1.4) continue;
      const gx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
      const gz = Math.max(0, Math.max(a.z - (b.z + b.d), b.z - (a.z + a.d)));
      const ovX0 = Math.max(a.x + 0.55, b.x + 0.55), ovX1 = Math.min(a.x + a.w - 0.55, b.x + b.w - 0.55);
      const ovZ0 = Math.max(a.z + 0.55, b.z + 0.55), ovZ1 = Math.min(a.z + a.d - 0.55, b.z + b.d - 0.55);
      const bridgeY = Math.max(a.parapetTop || (a.y + 0.48), b.parapetTop || (b.y + 0.48)) + 0.04;
      let linkA = null, linkB = null;
      if (gx <= 2.2 && gz === 0 && ovZ1 - ovZ0 >= 1.1) {
        const aLeft = (a.x + a.w * 0.5) < (b.x + b.w * 0.5);
        const xA = aLeft ? a.x + a.w : a.x;
        const xB = aLeft ? b.x : b.x + b.w;
        const landAX = aLeft ? a.x + a.w - 0.58 : a.x + 0.58;
        const landBX = aLeft ? b.x + 0.58 : b.x + b.w - 0.58;
        const centerZ = (ovZ0 + ovZ1) * 0.5;
        const tries = [0, 0.65, -0.65, 1.3, -1.3];
        let midZ = null;
        for (let t = 0; t < tries.length; t++) {
          const cz = centerZ + tries[t];
          if (cz < ovZ0 + 0.48 || cz > ovZ1 - 0.48) continue;
          if (!roofDeckSpotClear(a, landAX, cz) || !roofDeckSpotClear(b, landBX, cz)) continue;
          if (a.doors.length && !roofDeckReachable(a, a.doors[0].upX, a.doors[0].upZ, landAX, cz)) continue;
          if (b.doors.length && !roofDeckReachable(b, b.doors[0].upX, b.doors[0].upZ, landBX, cz)) continue;
          if (a.links.length && !roofDeckReachable(a, a.links[0].takeX, a.links[0].takeZ, landAX, cz)) continue;
          if (b.links.length && !roofDeckReachable(b, b.links[0].takeX, b.links[0].takeZ, landBX, cz)) continue;
          if (bridgeGapBlocked(a, b, Math.min(xA, xB), Math.max(xA, xB), cz - 0.52, cz + 0.52, Math.min(a.y, b.y))) continue;
          midZ = cz;
          break;
        }
        if (midZ != null) {
          const dirX = aLeft ? 1 : -1;
          linkA = { to: b, axis: "x", edge: xA, dirX: dirX, dirZ: 0, span0: midZ - halfTrigger, span1: midZ + halfTrigger, takeX: landAX, takeZ: midZ, landX: landBX, landZ: midZ, bridgeY: bridgeY };
          linkB = { to: a, axis: "x", edge: xB, dirX: -dirX, dirZ: 0, span0: midZ - halfTrigger, span1: midZ + halfTrigger, takeX: landBX, takeZ: midZ, landX: landAX, landZ: midZ, bridgeY: bridgeY };
          const spanLen = Math.max(0.76, gx + 0.68);
          addBridgeGeometry("x", xA, xB, midZ, dirX, a, b, bridgeY, spanLen);
        }
      } else if (gz <= 2.2 && gx === 0 && ovX1 - ovX0 >= 1.1) {
        const aNorth = (a.z + a.d * 0.5) < (b.z + b.d * 0.5);
        const zA = aNorth ? a.z + a.d : a.z;
        const zB = aNorth ? b.z : b.z + b.d;
        const landAZ = aNorth ? a.z + a.d - 0.58 : a.z + 0.58;
        const landBZ = aNorth ? b.z + 0.58 : b.z + b.d - 0.58;
        const centerX = (ovX0 + ovX1) * 0.5;
        const tries = [0, 0.65, -0.65, 1.3, -1.3];
        let midX = null;
        for (let t = 0; t < tries.length; t++) {
          const cx = centerX + tries[t];
          if (cx < ovX0 + 0.48 || cx > ovX1 - 0.48) continue;
          if (!roofDeckSpotClear(a, cx, landAZ) || !roofDeckSpotClear(b, cx, landBZ)) continue;
          if (a.doors.length && !roofDeckReachable(a, a.doors[0].upX, a.doors[0].upZ, cx, landAZ)) continue;
          if (b.doors.length && !roofDeckReachable(b, b.doors[0].upX, b.doors[0].upZ, cx, landBZ)) continue;
          if (a.links.length && !roofDeckReachable(a, a.links[0].takeX, a.links[0].takeZ, cx, landAZ)) continue;
          if (b.links.length && !roofDeckReachable(b, b.links[0].takeX, b.links[0].takeZ, cx, landBZ)) continue;
          if (bridgeGapBlocked(a, b, cx - 0.52, cx + 0.52, Math.min(zA, zB), Math.max(zA, zB), Math.min(a.y, b.y))) continue;
          midX = cx;
          break;
        }
        if (midX != null) {
          const dirZ = aNorth ? 1 : -1;
          linkA = { to: b, axis: "z", edge: zA, dirX: 0, dirZ: dirZ, span0: midX - halfTrigger, span1: midX + halfTrigger, takeX: midX, takeZ: landAZ, landX: midX, landZ: landBZ, bridgeY: bridgeY };
          linkB = { to: a, axis: "z", edge: zB, dirX: 0, dirZ: -dirZ, span0: midX - halfTrigger, span1: midX + halfTrigger, takeX: midX, takeZ: landBZ, landX: midX, landZ: landAZ, bridgeY: bridgeY };
          const spanLen = Math.max(0.76, gz + 0.68);
          addBridgeGeometry("z", zA, zB, midX, dirZ, a, b, bridgeY, spanLen);
        }
      }
      if (linkA && linkB) { a.links.push(linkA); b.links.push(linkB); }
    }
  }
  if (bridgePlanks.length) {
    const unitBridgeBox = new THREE.BoxGeometry(1, 1, 1);
    const plankMat = new THREE.MeshStandardMaterial({
      map: __bus.woodGrainMap(), color: 0x766858, roughness: 0.94, metalness: 0.02, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(plankMat, 0.42, 0.01, 0);
    __bus.attachWetRoof(plankMat);
    const frameMat = new THREE.MeshStandardMaterial({
      map: __bus.woodGrainMap(), color: 0x4b3d30, roughness: 0.96, metalness: 0.04, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(frameMat, 0.48, 0.01, 0);
    __bus.attachWetRoof(frameMat);
    const railMat = new THREE.MeshStandardMaterial({
      map: __bus.pipeStainMap(), color: 0x6c655c, roughness: 0.86, metalness: 0.22, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(railMat, 0.36, 0.008, 0);
    __bus.attachWetWall(railMat);
    const patchMat = new THREE.MeshStandardMaterial({
      map: __bus.pipeStainMap(), color: 0x6b6760, roughness: 0.84, metalness: 0.28, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(patchMat, 0.32, 0.006, 0);
    __bus.attachWetRoof(patchMat);
    const blockMat = new THREE.MeshStandardMaterial({
      map: __bus.stoneNoiseMap(), color: 0x76726b, roughness: 0.96, metalness: 0.02, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(blockMat, 0.34, 0.01, 0);
    __bus.attachWetRoof(blockMat);
    const before = __bus.city.children.length;
    __bus.tagKit(__bus.fillInst(unitBridgeBox, plankMat, bridgePlanks, __bus.placeBox), "bridge");
    __bus.tagKit(__bus.fillInst(unitBridgeBox, frameMat, bridgeFrames, __bus.placeBox), "bridge");
    __bus.tagKit(__bus.fillInst(unitBridgeBox, railMat, bridgeRails, __bus.placeBox), "bridge");
    if (bridgePatches.length) __bus.tagKit(__bus.fillInst(unitBridgeBox, patchMat, bridgePatches, __bus.placeBox), "bridge");
    if (bridgeBlocks.length) __bus.tagKit(__bus.fillInst(unitBridgeBox, blockMat, bridgeBlocks, __bus.placeBox), "bridge");
    for (let i = before; i < __bus.city.children.length; i++) {
      const obj = __bus.city.children[i];
      if (!obj) continue;
      if (obj.isInstancedMesh) squareInstances(obj);
      else if (obj.isMesh || obj.isGroup) __bus.applySquare(obj, true);
      obj.layers.set(2);
    }
  }
  let cid = 0;
  for (let i = 0; i < roofDecks.length; i++) {
    if (roofDecks[i].cluster >= 0) continue;
    const comp = [], q = [roofDecks[i]];
    roofDecks[i].cluster = cid;
    while (q.length) {
      const cur = q.pop();
      comp.push(cur);
      for (let k = 0; k < cur.links.length; k++) {
        const nb = cur.links[k].to;
        if (nb.cluster < 0) { nb.cluster = cid; q.push(nb); }
      }
    }
    for (let k = 0; k < comp.length; k++) comp[k].clusterSize = comp.length;
    cid++;
  }
}

function tryRoofCross(nx, nz, ux, uz) {
  if (roofBridgeWalk || !roofStay || !roofStay.deck || !roofStay.deck.links) return false;
  const links = roofStay.deck.links;
  for (let i = 0; i < links.length; i++) {
    const lk = links[i];
    if (ux != null && uz != null && (ux * lk.dirX + uz * lk.dirZ) < 0.10) continue;
    const atSideX = lk.axis === "x"
      && ((lk.dirX > 0 && nx >= roofStay.x1 - 0.18) || (lk.dirX < 0 && nx <= roofStay.x0 + 0.18))
      && Math.abs(nx - lk.edge) < 0.66
      && nz >= lk.span0 - 0.14 && nz <= lk.span1 + 0.14;
    const atSideZ = lk.axis === "z"
      && ((lk.dirZ > 0 && nz >= roofStay.z1 - 0.18) || (lk.dirZ < 0 && nz <= roofStay.z0 + 0.18))
      && Math.abs(nz - lk.edge) < 0.66
      && nx >= lk.span0 - 0.14 && nx <= lk.span1 + 0.14;
    if (!atSideX && !atSideZ) continue;
    const next = lk.to;
    // Validate destination bridge landing against water tanks/stairheads so crossing never traps the player.
    let lx = lk.landX, lz = lk.landZ;
    let found = roofDeckSpotClear(next, lx, lz);
    if (!found) {
      for (let ring = 1; ring <= 8 && !found; ring++) {
        const step = 0.32 * ring;
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4;
          const cx = lk.landX + Math.cos(a) * step;
          const cz = lk.landZ + Math.sin(a) * step;
          if (roofDeckSpotClear(next, cx, cz)) { lx = cx; lz = cz; found = true; break; }
        }
      }
    }
    if (!found) continue;
    const prevCluster = roofStay.deck ? roofStay.deck.cluster : -1;
    const prevKidsOut = roofStay.kidsOut;
    const exitDoor = (next.doors && next.doors.length) ? next.doors[0] : (roofClusterExitDoor(next) || roofStay.door);
    const bridgeTop = (lk.bridgeY != null ? lk.bridgeY : Math.max(roofStay.y, next.y) + 0.5) + 0.03;
    const dist = Math.hypot(lx - walkX, lz - walkZ);
    const dur = Math.max(0.45, Math.min(1.25, dist / 2.6));
    const targetYaw = Math.atan2(-lk.dirX, -lk.dirZ);
    const preSpawn = prevCluster < 0 || prevCluster !== next.cluster || (__bus.roofKidsOut() && !__bus.roofVisit.length);
    if (preSpawn) {
      __bus.spawnRoofVisit({
        deck: next, door: exitDoor, y: next.y, blocks: next.blocks,
        x0: next.x + ROOF_EDGE, z0: next.z + ROOF_EDGE,
        x1: next.x + next.w - ROOF_EDGE, z1: next.z + next.d - ROOF_EDGE,
        landX: lx, landZ: lz
      });
    }
    roofBridgeWalk = {
      fromX: walkX, fromZ: walkZ, fromY: roofStay.y,
      toX: lx, toZ: lz, toY: next.y,
      bridgeY: bridgeTop,
      targetYaw: targetYaw,
      nextDeck: next, exitDoor: exitDoor,
      prevCluster: prevCluster, prevKidsOut: roofStay.kidsOut,
      preSpawned: preSpawn,
      u: 0, dur: dur
    };
    const need = Math.max(next.y, bridgeTop) + 4.5;
    if (__bus.floorPlane.constant < need) __bus.floorPlane.constant = need;
    playRunSfx("plank");
    return true;
  }
  return false;
}

function roofDoorNear() {
  if (!walkMode || roofStay || walkGlide) return null;
  let best = null, bestD = Infinity;
  for (let i = 0; i < roofDoors.length; i++) {
    const d = roofDoors[i];
    if (!d.live) continue;
    // Same gate as Take: the street side of the mouth, and a clear line to it.
    // 2.2 m is the mouth. 4.2 m is the person a step inside the gate.
    if (!runAtEntrance(d.x, d.z, d.ox, d.oz)) continue;
    const mouth = Math.hypot(walkX - d.x, walkZ - d.z);
    const inside = Math.hypot(walkX - (d.x - d.ox * 1.25), walkZ - (d.z - d.oz * 1.25));
    if (mouth >= 2.2 && inside >= 4.2) continue;
    const reach = mouth < 2.2 ? mouth : inside;
    if (reach < bestD) { bestD = reach; best = d; }
  }
  return best;
}

function walkFovTarget() {
  const aspect = camera.aspect || (innerWidth / Math.max(1, innerHeight));
  // Keep 56 deg vertical FOV on landscape; smoothly widen up to 72 deg on portrait screens.
  const t = Math.min(1, Math.max(0, (1.2 - aspect) / 0.65));
  return 56 + t * 16;
}

function runCamPos(x, z, yaw, pitch, forcedDist) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const foot = roofStay ? roofStay.y : __bus.groundFootAt(x, z);
  // The boom orbits the upper body, so the runner stays in frame. Pitch 0
  // holds the lens just above the crowd and looks along the street. Negative
  // drops the camera and looks up. Positive lifts it and looks down.
  const p = Math.max(-1.55, Math.min(0.58, pitch));
  const pivotY = foot + __bus.WALK_EYE * 0.86;
  const minY = foot + 0.32;
  const boom = 3.05;
  const lift = 0.22;
  const ang = p + lift;
  const sp = Math.sin(ang), cp = Math.cos(ang);
  let dist = boom;
  if (sp < -0.001) dist = Math.min(dist, Math.max(0.72, (minY - pivotY) / sp));
  const step = 0.12;
  for (let d = 0.55; d <= dist + 1e-4; d += step) {
    const sx = x + sin * cp * d;
    const sz = z + cos * cp * d;
    const blocked = roofStay
      ? roofCamBlocked(sx, sz, pivotY + sp * d)
      : walkBlocked(sx, sz, { pad: 0.16, bodies: false, clutter: false, sleepers: false });
    if (blocked) { dist = Math.max(0.72, d - step); break; }
  }
  const useDist = forcedDist != null ? Math.min(dist, forcedDist) : dist;
  const pos = new THREE.Vector3(x + sin * cp * useDist, pivotY + sp * useDist, z + cos * cp * useDist);
  const look = new THREE.Vector3(x, pivotY, z);
  return { pos: pos, look: look, dist: dist, useDist: useDist };
}

function runLookQuat(pos, look) {
  // A camera looks down its local −Z. An ordinary object's lookAt aims +Z, so
  // the opening glide was turning to face away from the street and then
  // snapping forward when the glide ended.
  const o = runLookQuat.cam || (runLookQuat.cam = new THREE.Camera());
  o.position.copy(pos);
  o.up.set(0, 1, 0);
  o.lookAt(look);
  return o.quaternion.clone();
}

function placeWalkEye(dt, snap) {
  const stepDt = dt > 0 ? Math.min(dt, 0.08) : 0;
  if (snap || !walkCamState.ready || stepDt <= 0) {
    walkCamState.yaw = walkYaw;
    walkCamState.pitch = walkPitch;
    const initFrame = runCamPos(walkX, walkZ, walkCamState.yaw, walkCamState.pitch);
    walkCamState.dist = initFrame.dist;
    walkCamState.ready = true;
    camera.position.copy(initFrame.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(initFrame.look);
  } else {
    const rotK = 1 - Math.exp(-18 * stepDt);
    const dYaw = Math.atan2(Math.sin(walkYaw - walkCamState.yaw), Math.cos(walkYaw - walkCamState.yaw));
    walkCamState.yaw += dYaw * rotK;
    walkCamState.pitch += (walkPitch - walkCamState.pitch) * rotK;
    const targetFrame = runCamPos(walkX, walkZ, walkCamState.yaw, walkCamState.pitch);
    const boomK = targetFrame.dist < walkCamState.dist
      ? (1 - Math.exp(-26 * stepDt))
      : (1 - Math.exp(-7.5 * stepDt));
    walkCamState.dist += (targetFrame.dist - walkCamState.dist) * boomK;
    const frame = runCamPos(walkX, walkZ, walkCamState.yaw, walkCamState.pitch, walkCamState.dist);
    camera.position.copy(frame.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(frame.look);
  }
  const targetFov = walkFovTarget();
  if (Math.abs(camera.fov - targetFov) > 0.05 || camera.near !== 0.05) {
    camera.fov = targetFov;
    camera.near = 0.05;
    camera.updateProjectionMatrix();
  }
}

// A carried parcel is a prop on the body, not only a line on the board.
// The grip is the group's origin. foot is how far the mesh hangs below it.
function runPropBit(g, geo, color, x, y, z, sx, sy, sz, rough) {
  const mesh = __bus.figMesh(geo, __bus.clothMat(color, rough == null ? 0.84 : rough));
  mesh.position.set(x || 0, y || 0, z || 0);
  if (sx) mesh.scale.set(sx, sy, sz);
  g.add(mesh);
  return mesh;
}

function runBucketProp(color) {
  const g = new THREE.Group();
  runPropBit(g, __bus.figGeo.bucket, color, 0, -0.12, 0, 1.45, 1.35, 1.45, 0.52);
  runPropBit(g, __bus.figGeo.rim, color, 0, -0.02, 0, 0.88, 1, 0.96, 0.48);
  const grip = runPropBit(g, __bus.figGeo.handle, 0x3a342c, 0, 0.0, 0, 1.25, 0.7, 1.25, 0.6);
  grip.rotation.x = Math.PI / 2;
  g.userData.foot = 0.22;
  return g;
}

function runMakeProp(item) {
  const g = new THREE.Group();
  const bit = runPropBit.bind(null, g);
  if (item === "bucket" || item === "water") return runBucketProp(item === "water" ? 0xb4b8b4 : 0xb4b8b4);
  if (item === "rice") {
    bit(__bus.figGeo.sack, 0xe0d2ae, 0, -0.12, 0, 1.55, 1.65, 1.25);
    bit(__bus.figGeo.rope, 0x6a4030, 0, -0.04, 0, 1.5, 0.14, 1.5);
    g.userData.foot = 0.26;
  } else if (item === "bottle") {
    bit(__bus.figGeo.veg, 0xe2c49a, 0, -0.07, 0, 0.07, 0.14, 0.07, 0.42);
    bit(__bus.figGeo.veg, 0xe2c49a, 0, -0.01, 0, 0.034, 0.04, 0.034, 0.42);
    bit(__bus.figGeo.veg, 0xf4f0e8, 0, 0.01, 0, 0.04, 0.018, 0.04, 0.5);
    g.userData.foot = 0.14;
  } else if (item === "herbal") {
    bit(__bus.figGeo.veg, 0x2f5a3c, 0, -0.06, 0, 0.055, 0.12, 0.055, 0.4);
    bit(__bus.figGeo.veg, 0x1c3024, 0, 0.005, 0, 0.03, 0.02, 0.03, 0.45);
    g.userData.foot = 0.12;
  } else if (item === "bonesetter") {
    bit(__bus.figGeo.veg, 0xd08840, 0, -0.06, 0, 0.05, 0.12, 0.05, 0.4);
    bit(__bus.figGeo.veg, 0xf2efe6, 0, 0.008, 0, 0.034, 0.016, 0.034, 0.5);
    g.userData.foot = 0.12;
  } else if (item === "barber") {
    bit(__bus.figGeo.veg, 0x6aa0c0, 0, -0.07, 0, 0.05, 0.14, 0.05, 0.38);
    bit(__bus.figGeo.veg, 0x243038, 0, 0.008, 0, 0.032, 0.016, 0.032, 0.5);
    g.userData.foot = 0.14;
  } else if (item === "grocery") {
    bit(__bus.figGeo.sack, 0xd2b48c, 0, -0.08, 0, 1.25, 1.15, 1.15);
    bit(__bus.figGeo.veg, 0x3f6a38, -0.02, -0.02, 0.02, 0.045, 0.04, 0.04);
    bit(__bus.figGeo.veg, 0xc46a30, 0.03, -0.015, -0.01, 0.038, 0.032, 0.038);
    const handle = bit(__bus.figGeo.handle, 0x2a2420, 0, 0.01, 0, 1.1, 1, 1);
    handle.rotation.z = Math.PI / 2;
    g.userData.foot = 0.17;
  } else if (item === "hot") {
    bit(__bus.figGeo.sack, 0xc44a32, 0, -0.08, 0, 1.2, 1.2, 1.05);
    bit(__bus.figGeo.flap, 0xf2efe6, 0, -0.02, 0.04, 1.1, 1, 1);
    g.userData.foot = 0.18;
  } else if (item === "candy") {
    bit(__bus.figGeo.veg, 0xd24a58, 0, -0.035, 0, 0.08, 0.07, 0.035);
    bit(__bus.figGeo.flap, 0xf2efe6, 0, -0.01, 0.02, 0.7, 1, 1);
    g.userData.foot = 0.07;
  } else if (item === "pharmacy" || item === "dentist" || item === "doctor") {
    bit(__bus.figGeo.veg, 0xf4f1ea, 0, -0.03, 0, 0.1, 0.06, 0.028);
    if (item !== "dentist") bit(__bus.figGeo.veg, 0xc43838, 0.02, -0.03, 0.012, 0.022, 0.022, 0.01);
    g.userData.foot = 0.06;
  } else if (item === "bbq" || item === "dogmeat") {
    bit(__bus.figGeo.veg, item === "bbq" ? 0x8a4030 : 0x6a5044, 0, -0.045, 0, 0.14, 0.09, 0.11);
    bit(__bus.figGeo.rope, 0xc4b49a, 0, -0.02, 0.04, 1.2, 0.08, 1);
    g.userData.foot = 0.09;
  } else if (item === "fishball") {
    bit(__bus.figGeo.basket, 0xe6d2a8, 0, -0.06, 0, 1.15, 1.1, 1.15);
    bit(__bus.figGeo.rim, 0xd8c49a, 0, -0.01, 0, 1.05, 1, 1.05);
    bit(__bus.figGeo.veg, 0xf2efe6, 0, -0.02, 0, 0.05, 0.04, 0.05);
    g.userData.foot = 0.12;
  } else if (item === "noodle") {
    bit(__bus.figGeo.veg, 0xe2c878, 0, -0.02, 0, 0.2, 0.018, 0.14);
    bit(__bus.figGeo.veg, 0xf0e2a8, 0, -0.04, 0, 0.18, 0.016, 0.12);
    bit(__bus.figGeo.veg, 0xc8a85a, 0, -0.058, 0, 0.16, 0.016, 0.11);
    g.userData.foot = 0.07;
  } else if (item === "tofu") {
    bit(__bus.figGeo.veg, 0xc8b89a, 0, -0.025, 0, 0.18, 0.03, 0.14);
    bit(__bus.figGeo.veg, 0xf7f4ee, -0.03, -0.005, 0, 0.06, 0.045, 0.06);
    bit(__bus.figGeo.veg, 0xf7f4ee, 0.04, -0.005, 0, 0.06, 0.045, 0.06);
    g.userData.foot = 0.05;
  } else if (item === "electrical") {
    bit(__bus.figGeo.veg, 0xe4e0d4, 0, -0.04, 0, 0.07, 0.07, 0.34);
    bit(__bus.figGeo.veg, 0x3a3c38, 0, -0.04, 0.15, 0.04, 0.04, 0.04);
    g.userData.foot = 0.08;
  } else if (item === "hardware") {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const coil = bit(__bus.figGeo.rope, 0x6a5840, Math.cos(a) * 0.055, -0.03, Math.sin(a) * 0.055, 1, 0.16, 1);
      coil.rotation.y = -a;
    }
    g.userData.foot = 0.07;
  } else if (item === "plastic") {
    bit(__bus.figGeo.basket, 0xc43838, 0, -0.05, 0, 1.45, 0.9, 1.35);
    bit(__bus.figGeo.rim, 0xe8e2d4, 0, -0.005, 0, 1.35, 1.1, 1.25);
    g.userData.foot = 0.1;
  } else if (item === "textile") {
    bit(__bus.figGeo.veg, 0x3a5a88, 0, -0.05, 0, 0.1, 0.1, 0.28);
    bit(__bus.figGeo.veg, 0xd8d2c4, 0, -0.05, 0.04, 0.045, 0.045, 0.3);
    g.userData.foot = 0.1;
  } else if (item === "joss") {
    for (let i = -1; i <= 1; i++) {
      const stick = bit(__bus.figGeo.pole, 0xd2b46a, i * 0.014, -0.1, 0, 0.4, 0.4, 0.2);
      stick.rotation.x = Math.PI / 2;
    }
    bit(__bus.figGeo.rope, 0x8a3030, 0, -0.06, 0, 1.6, 0.07, 1);
    g.userData.foot = 0.21;
  } else {
    bit(__bus.figGeo.sack, 0xd2b48c, 0, -0.08, 0, 1.15, 1.15, 1.05);
    g.userData.foot = 0.17;
  }
  return g;
}

function runGroundProp(item) {
  const key = item || "default";
  const bucket = groundPropPool[key];
  if (bucket && bucket.length) {
    const reused = bucket.pop();
    reused.visible = true;
    reused.position.set(0, 0, 0);
    reused.rotation.set(0, 0, 0);
    reused.scale.set(1, 1, 1);
    return reused;
  }
  let g;
  if (item !== "water") {
    g = runMakeProp(item);
  } else {
    g = new THREE.Group();
    const a = runBucketProp(0xb4b8b4);
    const b = runBucketProp(0x8a3030);
    a.position.x = -0.12;
    b.position.x = 0.12;
    g.add(a);
    g.add(b);
    g.userData.foot = 0.18;
  }
  g.userData._groundPropKey = key;
  return g;
}

function releaseGroundProp(box) {
  if (!box) return;
  if (box.parent) box.parent.remove(box);
  const key = box.userData && box.userData._groundPropKey;
  if (key) {
    const bucket = groundPropPool[key] || (groundPropPool[key] = []);
    if (bucket.length < 4) {
      box.visible = false;
      bucket.push(box);
      return;
    }
  }
  __bus.disposeOwned(box);
}

function runCarriedJobs() {
  const list = [];
  for (let i = 0; i < run.jobs.length; i++) {
    if (run.jobs[i].state === "carried") list.push(run.jobs[i]);
  }
  return list;
}

function runSyncCargo(rig) {
  const jobs = runCarriedJobs();
  let sig = "";
  for (let i = 0; i < jobs.length; i++) sig += jobs[i].id + ":" + jobs[i].item + ",";
  if (rig.cargoSig === sig) return rig.cargoPose || null;
  if (rig.cargoNodes) {
    for (let i = 0; i < rig.cargoNodes.length; i++) {
      const node = rig.cargoNodes[i];
      if (node.parent) node.parent.remove(node);
    }
  }
  rig.cargoNodes = [];
  rig.cargoSig = sig;
  if (!jobs.length) { rig.cargoPose = null; return null; }
  const water = [];
  const rest = [];
  for (let i = 0; i < jobs.length; i++) (jobs[i].item === "water" ? water : rest).push(jobs[i]);
  const pose = { kind: "one" };
  function hang(parent, node, x, y, z) {
    node.position.set(x, y, z);
    parent.add(node);
    rig.cargoNodes.push(node);
    return node;
  }
  if (water.length) {
    pose.kind = "buckets";
    // Hung from the hips, upright, wide of the legs, so both show from behind.
    const left = runBucketProp(0xb4b8b4);
    const right = runBucketProp(0x8a3030);
    left.position.set(-0.36, 0.16, 0.04);
    right.position.set(0.36, 0.16, 0.04);
    rig.hip.add(left);
    rig.hip.add(right);
    rig.cargoNodes.push(left, right);
  }
  const bulky = rest.length === 1 && rest[0].slots >= 2;
  if (!water.length && rest.length === 1 && !bulky) {
    pose.kind = "one";
    hang(rig.armR.hand, runMakeProp(rest[0].item), 0.012, -0.02, 0.03);
  } else if (!water.length && rest.length === 2 && rest[0].slots < 2 && rest[1].slots < 2) {
    pose.kind = "hands";
    hang(rig.armR.hand, runMakeProp(rest[0].item), 0.012, -0.02, 0.03);
    hang(rig.armL.hand, runMakeProp(rest[1].item), -0.012, -0.02, 0.03);
  } else if (rest.length) {
    pose.kind = water.length ? "buckets" : (bulky ? "shoulder" : "pile");
    const pile = new THREE.Group();
    let y = 0;
    for (let i = 0; i < rest.length; i++) {
      const node = runMakeProp(rest[i].item);
      node.position.y = -y;
      y += (node.userData.foot || 0.12) + 0.02;
      pile.add(node);
    }
    // Off the left shoulder, so the load shows past the back from behind the runner.
    pile.position.set(-0.22, 0.5, 0.04);
    if (bulky && (rest[0].item === "electrical" || rest[0].item === "textile")) {
      pile.rotation.y = Math.PI / 2;
      pile.position.set(-0.24, 0.48, 0);
    } else if (bulky && rest[0].item === "rice") {
      pile.rotation.z = 1.05;
      pile.position.set(-0.18, 0.5, 0.02);
    }
    rig.hip.add(pile);
    rig.cargoNodes.push(pile);
    pose.pile = pile;
    pose.pileY = pile.position.y;
  }
  rig.cargoPose = pose;
  return pose;
}

function runPoseCargo(rig, pose, phase, moving) {
  const bob = Math.sin(phase * 2) * 0.04 * moving;
  function arm(which, swing, spread, elbow, twist) {
    which.pivot.rotation.x = swing;
    which.spread.rotation.z = spread;
    which.elbow.rotation.x = elbow;
    which.elbow.rotation.z = twist || 0;
    which.spread.rotation.y = 0;
  }
  if (pose.kind === "one") {
    arm(rig.armR, -0.35 + bob, 0.62, -0.48, 0.08);
  } else if (pose.kind === "hands") {
    arm(rig.armR, -0.35 + bob, 0.62, -0.48, 0.08);
    arm(rig.armL, -0.35 - bob, -0.62, -0.48, -0.08);
  } else if (pose.kind === "buckets") {
    arm(rig.armR, -0.12 + bob * 0.5, 0.78, -0.22, 0.04);
    arm(rig.armL, -0.12 - bob * 0.5, -0.78, -0.22, -0.04);
  } else {
    arm(rig.armR, -1.05, -0.2, -1.45, -0.28);
    arm(rig.armL, -0.62 + bob, -0.7, -0.9, 0.16);
    if (pose.pile) pose.pile.position.y = pose.pileY + bob * 0.35;
  }
  rig.torso.rotation.x += pose.kind === "buckets" ? 0.02 : 0.06;
}

function runCargoKey(item) {
  return RUN_CARGO[item] || "market_crate";
}

function disposeCarryStack(holder) {
  if (!holder) return;
  while (holder.children.length) __bus.releaseCarryTier(holder.children[0]);
}

function dressCarryStack(holder) {
  holder.traverse(function (obj) {
    if (!obj.isMesh || obj.userData._carryDressed) return;
    obj.userData._carryDressed = 1;
    obj.castShadow = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let glassy = false;
    for (let i = 0; i < mats.length; i++) {
      if (!mats[i]) continue;
      if (mats[i].transparent && mats[i].opacity < 0.92) glassy = true;
      if (!mats[i].clippingPlanes) mats[i].clippingPlanes = __bus.clips;
      __bus.gradeFigureMat(mats[i]);
    }
    obj.receiveShadow = !glassy;
  });
}

function syncPlayerLoad(fig, stepping) {
  const pack = fig.studio;
  if (!pack || !pack.stackManager) return 0;
  const jobs = runCarriedJobs();
  const types = [];
  let sig = "";
  for (let i = 0; i < jobs.length; i++) {
    const key = runCargoKey(jobs[i].item);
    types.push(key);
    sig += jobs[i].id + ":" + key + ",";
  }
  if (!jobs.length) {
    pack.showCargo = false;
    pack.carryCount = 1;
    pack.carrySubMode = "idle";
    return 0;
  }
  const count = Math.max(1, Math.min(5, jobs.length));
  pack.showCargo = true;
  pack.carryCount = count;
  pack.carrySubMode = stepping ? "walk" : "idle";
  if (pack.cargoSig !== sig) {
    pack.cargoSig = sig;
    disposeCarryStack(pack.joints.cargoHolder);
    pack.stackManager.rebuildStack(count, types, "mixed");
    dressCarryStack(pack.joints.cargoHolder);
  }
  return count;
}

function runPlaceRider(dt, moving, travel, ux, uz) {
  if (!run.rider) {
    const fig = __bus.makeCitizen(__bus.playerWear());
    const rig = fig.userData.rig;
    if (fig.studio) {
      fig.studio.showProps = false;
      if (fig.studio.leftProp) fig.studio.leftProp.visible = false;
      if (fig.studio.rightProp) fig.studio.rightProp.visible = false;
    }
    fig.userData = { errand: true, rider: true, act: null, offset: 0.4, bias: 0, scale: 1, rig: rig };
    __bus.city.add(fig);
    __bus.wakeFigure(fig);
    run.rider = fig;
    run.riderPhase = 0;
  }
  const fig = run.rider;
  if (!walkMode) { fig.visible = false; return; }
  fig.visible = true;
  const foot = roofStay ? roofStay.y : __bus.groundFootAt(walkX, walkZ);
  fig.position.set(walkX, foot, walkZ);
  // Standing still, the body keeps its facing so the camera can look around it.
  // A step turns the body smoothly onto the direction it is moving.
  if (run.riderFace == null) run.riderFace = walkYaw + Math.PI;
  if (moving && (ux || uz)) {
    const want = Math.atan2(ux, uz);
    const turn = Math.atan2(Math.sin(want - run.riderFace), Math.cos(want - run.riderFace));
    const step = dt > 0 ? Math.min(1, dt * 6) : 1;
    run.riderFace += turn * step;
  }
  fig.rotation.y = run.riderFace;
  const rig = fig.userData.rig;
  if (!rig) return;
  const pace = dt > 1e-4 ? travel / dt : 0;
  const stepping = moving && travel > 0.002;
  const gaitGoal = pace <= 2.35 ? 0 : pace >= 3.4 ? 1 : (pace - 2.35) / 1.05;
  run.gaitMix = (run.gaitMix || 0) + (gaitGoal - (run.gaitMix || 0)) * Math.min(1, dt * 8);
  run.strideAmp = (run.strideAmp || 0) + ((stepping ? 1 : 0) - (run.strideAmp || 0)) * Math.min(1, dt * 5);
  const g = run.gaitMix;
  const m = run.strideAmp;
  // Metres per full cycle. A short cycle at these speeds just buzzes the feet.
  const stride = 1.28 + g * 0.62;
  if (stepping) run.riderPhase = (run.riderPhase || 0) + travel / stride * Math.PI * 2;
  const phase = run.riderPhase || 0;
  const s = Math.sin(phase);
  const mix = (a, b) => a + (b - a) * g;
  const hipAmp = mix(0.36, 0.58) * m;
  const kneeAmp = mix(0.42, 0.82) * m;
  const kneePow = mix(1.55, 1.12);
  const aL = s * hipAmp;
  const aR = Math.sin(phase + Math.PI) * hipAmp;
  // Positive hip rotation is the foot going back. The knee lifts on the way
  // forward and peaks just before the foot reaches, then straightens to plant.
  const liftL = Math.max(0, -Math.sin(phase + 0.32));
  const liftR = Math.max(0, -Math.sin(phase + Math.PI + 0.32));
  const kL = 0.04 * m + Math.pow(liftL, kneePow) * kneeAmp;
  const kR = 0.04 * m + Math.pow(liftR, kneePow) * kneeAmp;
  rig.legL.pivot.rotation.x = aL;
  rig.legR.pivot.rotation.x = aR;
  rig.legL.knee.rotation.x = kL;
  rig.legR.knee.rotation.x = kR;
  function plant(leg, hipAng, kneeAng, lifting) {
    const toeUp = Math.sin(lifting * Math.PI) * mix(0.34, 0.16) * m;
    const heel = Math.max(0, hipAng) * (1 - Math.min(1, kneeAng * 0.8)) * mix(0.4, 0.75);
    leg.ankle.rotation.x = -(hipAng + kneeAng) - toeUp + heel;
  }
  plant(rig.legL, aL, kL, liftL);
  plant(rig.legR, aR, kR, liftR);
  const drop = (hipAng, kneeAng) => __bus.THIGH_L * Math.cos(hipAng) + __bus.SHIN_L * Math.cos(hipAng + kneeAng);
  const flight = Math.pow(Math.abs(Math.cos(phase)), 0.5);
  rig.hip.position.y = Math.max(drop(aL, kL), drop(aR, kR)) + 0.04 + flight * mix(0.012, 0.05) * m;
  rig.hip.position.x = (kL - kR) * mix(0.14, 0.05);
  rig.hip.position.z = 0;
  rig.hip.rotation.set(mix(0.03, 0.14), s * mix(0.14, 0.06) * m, s * mix(0.09, 0.035) * m);
  rig.torso.rotation.set(
    mix(0.04, 0.3) + Math.sin(phase * 2) * 0.014 * m,
    -s * mix(0.24, 0.1) * m,
    -s * mix(0.05, 0.02) * m
  );
  rig.head.rotation.set(
    mix(0.01, -0.16) + Math.sin(phase * 2) * 0.012 * m,
    -s * 0.04 * m,
    s * mix(0.03, 0.012) * m
  );
  function stepArm(arm, swing) {
    const fore = Math.max(0, -swing);
    const back = Math.max(0, swing);
    const out = (arm.restZ > 0 ? 1 : -1);
    const flare = out * (mix(0.06, 0.16) + back * mix(0.05, 0.1));
    arm.pivot.rotation.x = -fore * mix(0.9, 0.6) + back * mix(0.48, 0.28) - carry * 0.2;
    arm.elbow.rotation.x = -mix(0.42, 1.15) - fore * mix(0.5, 0.12);
    arm.spread.rotation.z = arm.restZ + flare;
    arm.elbow.rotation.z = flare * 0.8;
  }
  const carry = Math.min(1, runSlots() * 0.45);
  const armAmp = mix(0.42, 0.7) * m * (1 - carry * 0.55);
  const armS = Math.sin(phase - 0.26);
  stepArm(rig.armR, armS * armAmp);
  stepArm(rig.armL, -armS * armAmp);
  if (m < 0.12) __bus.poseIdle(rig, fig.userData, performance.now() * 0.001, 1 - m, __bus.wxNow.rain > 0.4);
  if (!fig.studio) {
    const cargo = runSyncCargo(rig);
    if (cargo) runPoseCargo(rig, cargo, phase, m);
  }
  if (fig.studio) {
    const carried = syncPlayerLoad(fig, stepping);
    const pack = fig.studio;
    if (carried > 0) pack.clip = "carry_object";
    else if (__bus.wxNow.rain > 0.08) pack.clip = "umbrella_rain";
    else if (stepping && g > 0.55) {
      pack.clip = "run";
    } else if (stepping) {
      pack.clip = "walk";
    } else {
      pack.clip = "idle_stand";
    }
  }
  __bus.wakeFigure(fig);
}

function enterRoof(door) {
  if (!door || !door.live || roofStay) return;
  roofBridgeWalk = null;
  roofStay = {
    deck: door.deck, door: door, y: door.deck.y, blocks: door.deck.blocks,
    x0: door.deck.x + ROOF_EDGE, z0: door.deck.z + ROOF_EDGE,
    x1: door.deck.x + door.deck.w - ROOF_EDGE, z1: door.deck.z + door.deck.d - ROOF_EDGE
  };
  walkX = door.upX;
  walkZ = door.upZ;
  walkYaw = door.upYaw != null ? door.upYaw : door.inYaw;
  const need = door.deck.y + 4.5;
  if (__bus.floorPlane.constant < need) __bus.floorPlane.constant = need;
  placeWalkEye(0, true);
  __bus.spawnRoofVisit();
  playRunSfx("stair", "up");
}

function leaveRoof(keepEye, exitDoor) {
  roofBridgeWalk = null;
  if (!roofStay) return;
  __bus.clearRoofVisit();
  const door = exitDoor || roofStay.door;
  roofStay = null;
  walkX = door.x;
  walkZ = door.z;
  walkYaw = door.outYaw;
  setFloor(14);
  if (!keepEye) playRunSfx("stair", "down");
  if (!keepEye && walkMode && !walkGlide) placeWalkEye(0, true);
}

function placeRoofExit() {
  const btn = document.getElementById("roof-go");
  if (!btn || btn.hidden || !btn.classList.contains("exit")) return;
  const ub = uiBounds();
  btn.style.left = "";
  btn.style.top = "";
  btn.style.bottom = "";
  const b = btn.getBoundingClientRect();
  if (!(b.width > 1)) return;
  const stick = document.getElementById("walk-stick");
  const pad = document.getElementById("walk-pad");
  const mapDock = document.getElementById("map-dock");
  const mapEl = document.getElementById("minimap");
  const sr = (pad && getComputedStyle(pad).display !== "none" && stick) ? stick.getBoundingClientRect() : null;
  const mr = (mapDock && getComputedStyle(mapDock).display !== "none" && mapEl && !mapEl.hidden)
    ? mapDock.getBoundingClientRect() : null;
  const hitStick = !!(sr && sr.width > 1 && sr.right + 6 > b.left && sr.left - 6 < b.right);
  const hitMap = !!(mr && mr.width > 1 && mr.left - 6 < b.right && mr.right + 6 > b.left);
  function clampCx(cx) {
    const minCx = ub.left + ub.padL + b.width * 0.5;
    const maxCx = ub.right - ub.padR - b.width * 0.5;
    return Math.round(Math.max(minCx, Math.min(maxCx, cx)));
  }
  if (hitStick || hitMap) {
    const gapL = sr && sr.width > 1 ? sr.right + 8 : (ub.left + ub.padL + 8);
    const gapR = mr && mr.width > 1 ? mr.left - 8 : (ub.right - ub.padR - 8);
    if (gapR - gapL >= b.width + 4) {
      btn.style.left = clampCx((gapL + gapR) * 0.5) + "px";
    } else if (mr && mr.height > 1) {
      btn.style.left = clampCx(mr.left + mr.width * 0.5) + "px";
      btn.style.bottom = Math.ceil(ub.bottom - mr.top + 10) + "px";
    } else if (sr && sr.height > 1) {
      btn.style.left = clampCx(sr.left + sr.width * 0.5) + "px";
      btn.style.bottom = Math.ceil(ub.bottom - sr.top + 10) + "px";
    }
  }
}

function syncRoofButton() {
  const btn = document.getElementById("roof-go");
  if (!btn) return;
  const exitNear = roofStay ? roofExitNear() : null;
  roofOffer = roofStay ? null : roofDoorNear();
  const show = walkMode && !walkGlide && !(typeof run !== "undefined" && run && run.sheet) && (!!exitNear || !!roofOffer);
  function hide() {
    if (btn.hidden && !btn.classList.contains("on")) return;
    btn.hidden = true;
    btn.classList.remove("on", "enter", "exit");
    btn.style.left = "";
    btn.style.top = "";
    btn.style.bottom = "";
    btn._lastX = btn._lastY = null;
  }
  if (!show) hide();
  else {
    const key = roofStay ? "exitBtn" : "enterBtn";
    const label = t(key);
    if (btn.getAttribute("aria-label") !== label) btn.setAttribute("aria-label", label);
    if (btn.hasAttribute("data-i18n")) btn.removeAttribute("data-i18n");
    const lblEl = btn.querySelector(".prompt-label");
    if (lblEl && lblEl.textContent !== label) lblEl.textContent = label;
    if (roofStay) {
      const enteringExit = btn.hidden || !btn.classList.contains("exit");
      btn.classList.remove("enter");
      btn.classList.add("on", "exit");
      btn.hidden = false;
      if (enteringExit || syncRoofButton.layoutGen !== hudLayoutGen) {
        syncRoofButton.layoutGen = hudLayoutGen;
        placeRoofExit();
      }
    } else {
      btn.classList.remove("exit");
      btn.classList.add("on", "enter");
      btn.hidden = false;
      btn.style.bottom = "";
      const y = __bus.GROUND_Y + __bus.WALK_EYE * 0.62;
      if (!placeFloatingPrompt(btn, roofOffer.x, y, roofOffer.z, 0.5)) hide();
    }
  }
  const sig = (btn.hidden ? "0" : "1") + btn.className + (btn.getAttribute("aria-label") || "");
  if (sig !== syncRoofButton.sig) {
    syncRoofButton.sig = sig;
    fitRunHub();
  }
}

function runText(key) {
  const pack = RUN_COPY[lang] || RUN_COPY.zh;
  return pack[key] || RUN_COPY.zh[key] || key;
}

function runWord(kind) {
  const spec = __bus.SHOP_KIND[kind];
  return spec && spec.words && spec.words[0] ? spec.words[0] : kind;
}

function runShopName(kind) {
  const loc = RUN_SHOP_NAMES[kind];
  if (loc && loc[lang]) return loc[lang];
  return runWord(kind);
}

function runItemName(key) {
  const item = RUN_ITEM[key];
  if (!item) return key;
  return item[lang] || item.zh;
}

function runStreet(name) {
  if (!name) return lang === "en" ? "Interior" : lang === "ja" ? "内部" : "寨入面";
  const key = typeof streetNote !== "undefined" ? streetNote[name] : null;
  if (key && typeof placeName === "function") return placeName(key);
  return name;
}

function runCurrentStreet() {
  if (walkZ < 1.5) return lang === "en" ? "Tung Tau Tsuen Rd" : lang === "ja" ? "東頭村道" : "東頭村道";
  if (walkZ > SITE_D - 1.5) return lang === "en" ? "Carpenter Rd" : lang === "ja" ? "賈炳達道" : "賈炳達道";
  if (walkX > SITE_W - 1.5) return lang === "en" ? "Tung Tsing Rd" : lang === "ja" ? "東正道" : "東正道";
  if (walkX < 1.5) return lang === "en" ? "Sai Tau Tsuen" : lang === "ja" ? "西頭村" : "西頭村";
  const z = __bus.zoneAt(walkX, walkZ);
  return placeName(z);
}

function runSlots() {
  let n = 0;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state === "carried") n += j.slots;
  }
  return n;
}

function runCarrying() {
  for (let i = 0; i < run.jobs.length; i++) {
    const s = run.jobs[i].state;
    if (s === "carried" || s === "dropped") return true;
  }
  return false;
}

function runFareLeft(job, now) {
  return job.t0 + job.window - (job.dock || 0) - now;
}

function runFareHue(job, now) {
  const u = job.window > 0 ? runFareLeft(job, now) / job.window : 0;
  if (u > 0.55) return "ok";
  if (u > 0.28) return "warm";
  return "hot";
}

function runEsc(s) {
  return String(s == null ? "" : s).replace(/[&<>]/g, function (c) {
    return c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;";
  });
}

function runSurvivedText(now) {
  const elapsed = Math.max(0, Math.round((now || 0) - (run.t0 || now || 0)));
  const h = Math.floor(elapsed / 3600);
  const m = Math.floor((elapsed % 3600) / 60);
  const s = elapsed % 60;
  const mm = (m < 10 ? "0" : "") + m;
  const ss = (s < 10 ? "0" : "") + s;
  return h > 0 ? (h + ":" + mm + ":" + ss) : (mm + ":" + ss);
}

function runClockText(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
}

function runSpeed(quicker, push) {
  if (run.sheet) return 0;
  if (!run.day) return ((quicker ? 4.6 : 2.55) * push);
  const slots = Math.min(3, runSlots());
  const row = [
    { ride: 4.2, walk: 2.55 },
    { ride: 3.5, walk: 2.2 },
    { ride: 2.8, walk: 1.7 },
    { ride: 2.2, walk: 1.35 }
  ][slots];
  const roof = !!roofStay;
  const wide = !roof && runLaneWide();
  let v = roof || !wide ? row.walk : row.ride;
  const wet = __bus.wxNow.rain >= 0.45;
  if (!roof && wide && slots < 2 && !wet && quicker) v *= 1.15;
  if (wet && !runUnderAwning()) v *= roof ? 0.80 : (wide ? 0.90 : 0.94);
  return v * push;
}

function runClearSide(dx, dz) {
  let d = 0;
  for (let i = 0; i < 8; i++) {
    d += 0.25;
    const x = walkX + dx * d, z = walkZ + dz * d;
    if (!walkInside(x, z) || walkBlocked(x, z, { bodies: false })) return d - 0.25;
  }
  return d;
}

function runLaneWide() {
  const rx = Math.cos(walkYaw), rz = -Math.sin(walkYaw);
  return runClearSide(rx, rz) + runClearSide(-rx, -rz) >= 1.5;
}

function runNoteMove(travel, dt) {
  run.speed = dt > 1e-4 ? travel / dt : 0;
  if (!walkMode || walkGlide) return;
  const fast = run.speed > 3.1;
  const stride = roofBridgeWalk ? 0.52 : (fast ? 0.88 : 0.72);
  if (travel > 1e-4) {
    run.stepDist = (run.stepDist || 0) + travel;
    if (run.stepDist >= stride) {
      run.stepDist %= stride;
      const wet = __bus.wxNow.rain > 0.15;
      const surface = roofBridgeWalk ? "plank" : (roofStay ? (wet ? "wet" : "roof") : (wet ? "wet" : "dry"));
      playRunSfx("step", { surface: surface, fast: fast });
    }
  } else {
    run.stepDist = Math.min(run.stepDist || 0, stride * 0.55);
  }
}

function runBellSlow(ud, speed) {
  if (!run.day || !walkMode || !ud || ud.heat || ud.x == null) return speed;
  const dist = Math.hypot(walkX - ud.x, walkZ - ud.z);
  const reach = 1.15;
  if (dist < reach && dist > 0.25) return speed * Math.max(0.35, dist / reach);
  return speed;
}

// Open on the clock the player can see, and still open when the shift holds
// at morning. A counter that is up for the glide and shut at eight is closed.
function runShopTrading(kind) {
  if (!__bus.shopOpenNow(kind)) return false;
  const glide = __bus.stepSky.glide;
  if (!glide || glide.to == null) return true;
  const hour = ((glide.to % 1) + 1) % 1 * 24;
  const span = __bus.SHOP_HOURS[kind];
  if (!span) return hour >= 7 && hour < 23;
  return __bus.hourInSpan(hour, span);
}

function runSlipLive(shop) {
  return !!(shop && shop.slip && (shop.slip.starter || __bus.shopOpenNow(shop.kind)));
}

// The recess plus the doorway. A shuttered bay is always closed. The rest
// follow the gate the player is looking at.
function runInClosedShop(x, z) {
  const pad = 0.22;
  for (let i = 0; i < __bus.shopFronts.length; i++) {
    const f = __bus.shopFronts[i];
    if (!f.shut && runShopTrading(f.kind)) continue;
    if (x > f.x - pad && x < f.x2 + pad && z > f.z - pad && z < f.z2 + pad) return true;
  }
  return false;
}

function runMouth(post) {
  const fx = post.fx, fz = post.fz;
  if (fx == null || fz == null) return null;
  const baseX = post.mouthX != null ? post.mouthX : post.x;
  const baseZ = post.mouthZ != null ? post.mouthZ : post.z;
  const outs = [0.65, 1.05, 1.45, 1.9, 2.35, 2.8];
  for (let i = 0; i < outs.length; i++) {
    const x = baseX + fx * outs[i];
    const z = baseZ + fz * outs[i];
    if (runInClosedShop(x, z)) continue;
    if (walkInside(x, z) && !walkBlocked(x, z, { bodies: false, pad: 0.02 })) {
      return { x: x, z: z, rot: post.rot };
    }
  }
  const lastX = baseX + fx * 1.45, lastZ = baseZ + fz * 1.45;
  const spot = walkClear(lastX, lastZ);
  if (runInClosedShop(spot.x, spot.z)) return null;
  if (!walkInside(spot.x, spot.z) || walkBlocked(spot.x, spot.z, { bodies: false, pad: 0.02 })) return null;
  if (Math.hypot(spot.x - baseX, spot.z - baseZ) > 3.2) return null;
  return { x: spot.x, z: spot.z, rot: post.rot };
}

function runShops() {
  if (run.shops) return run.shops;
  const list = [];
  for (let i = 0; i < __bus.shopPosts.length; i++) {
    const post = __bus.shopPosts[i];
    const kp = __bus.keeperByShopPost.get(i);
    // Only enlist shops backed by an active keeperPost so no order ever targets a deduplicated/unplaced post.
    if (!kp || !RUN_KIND_ITEM[post.kind]) continue;
    const mouth = runMouth(post);
    if (!mouth) continue;
    const zone = __bus.zoneAt(mouth.x, mouth.z);
    const street = (__bus.ZONES[zone] && __bus.ZONES[zone].street) || "";
    list.push({
      post: i, keeper: kp, kind: post.kind, x: mouth.x, z: mouth.z, yaw: mouth.rot,
      lotX: post.lotX, lotZ: post.lotZ, lotW: post.lotW, lotD: post.lotD,
      awning: !!post.awning, street: street, next: 0, near: false
    });
  }
  run.shops = list;
  return list;
}

function runSameLot(shop, door) {
  const d = door.deck;
  if (!d || shop.lotX == null) return false;
  return shop.lotX < d.x + d.w && shop.lotX + shop.lotW > d.x &&
    shop.lotZ < d.z + d.d && shop.lotZ + shop.lotD > d.z;
}

function runSitRoll(x, z) {
  const n = Math.abs(Math.floor(x * 12.3 + z * 7.1));
  return (n % 5) < 2;
}

// The carriageway is the ring outside the walls. The pavement there is for
// vehicles. A receiver stays inside the lanes, or up on a deck.
function runOnCarriage(x, z) {
  return z < -0.05 || z > SITE_D + 0.05 || x < -0.05 || x > SITE_W + 0.05;
}

function runLanePlace(x, z) {
  for (let i = 0; i < __bus.VOIDS.length; i++) {
    const v = __bus.VOIDS[i];
    if (!v || v.court || v.notch) continue;
    if (x <= v.x + 0.2 || x >= v.x2 - 0.2 || z <= v.z + 0.2 || z >= v.z2 - 0.2) continue;
    const inset = Math.min(x - v.x, v.x2 - x, z - v.z, v.z2 - z);
    const thick = Math.min(v.x2 - v.x, v.z2 - v.z);
    if (thick < 1.2 || inset <= Math.min(1.35, thick * 0.46)) return "side";
    return "middle";
  }
  return "none";
}

function runLeaveClosed(x, z) {
  if (!runInClosedShop(x, z)) return { x: x, z: z };
  for (let ring = 1; ring <= 10; ring++) {
    const step = 0.34 * ring;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const nx = x + Math.cos(a) * step;
      const nz = z + Math.sin(a) * step;
      if (runInClosedShop(nx, nz) || runOnCarriage(nx, nz)) continue;
      if (!walkInside(nx, nz) || walkBlocked(nx, nz, { pad: 0.12, bodies: false })) continue;
      return { x: nx, z: nz };
    }
  }
  return null;
}

function runDestClosed(dest) {
  if (!dest || dest.roof) return false;
  if (dest.keeper && dest.post != null) {
    for (let i = 0; i < __bus.keeperPosts.length; i++) {
      if (__bus.keeperPosts[i].i !== dest.post) continue;
      if (!runShopTrading(__bus.keeperPosts[i].kind)) return true;
      break;
    }
  }
  return runInClosedShop(dest.x, dest.z);
}

function runStepOutOfShop(job) {
  if (!job || job.roof || !runInClosedShop(job.x, job.z)) return;
  const out = runLeaveClosed(job.x, job.z);
  if (!out) return;
  job.x = out.x;
  job.z = out.z;
  if (job.fig && !job.roof) {
    const fy = __bus.groundFootAt(job.x, job.z);
    job.fig.position.set(job.x - SHEAR_K * job.z, fy, job.z);
    if (job.stool) job.stool.position.set(job.x - SHEAR_K * job.z, fy, job.z);
  }
}

function runSpotTaken(x, z) {
  const lim = 2.4 * 2.4;
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    const dest = shops[i].slip && shops[i].slip.dest;
    if (!dest) continue;
    const dx = dest.x - x, dz = dest.z - z;
    if (dx * dx + dz * dz < lim) return true;
  }
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state !== "carried" && j.state !== "dropped") continue;
    const dx = j.x - x, dz = j.z - z;
    if (dx * dx + dz * dz < lim) return true;
  }
  return false;
}

function runRoofSight(x0, z0, x1, z1, deck) {
  if (!deck) return true;
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const blocks = deck.blocks || [];
  const pad = ROOF_PAD;
  const n = Math.max(2, Math.ceil(dist / 0.25));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const px = x0 + dx * t, pz = z0 + dz * t;
    if (px < deck.x + ROOF_EDGE || px > deck.x + deck.w - ROOF_EDGE || pz < deck.z + ROOF_EDGE || pz > deck.z + deck.d - ROOF_EDGE) return false;
    for (let b = 0; b < blocks.length; b++) {
      if (roofBlockHit(blocks[b], px, pz, pad)) return false;
    }
  }
  return true;
}

function runRoofSpot(door, targetDeck, anchorX, anchorZ) {
  const deck = targetDeck || (door && door.deck);
  if (!deck || (door && !door.live)) return null;
  const ax = anchorX != null ? anchorX : door.upX;
  const az = anchorZ != null ? anchorZ : door.upZ;
  const blocks = deck.blocks || [];
  function scan(minStair, needSight) {
    let best = null, bestScore = -1e9;
    for (let ix = 0; ix < 5; ix++) {
      for (let iz = 0; iz < 5; iz++) {
        const x = deck.x + 0.8 + Math.max(0.4, deck.w - 1.6) * (ix / 4);
        const z = deck.z + 0.8 + Math.max(0.4, deck.d - 1.6) * (iz / 4);
        if (x < deck.x + 0.65 || x > deck.x + deck.w - 0.65) continue;
        if (z < deck.z + 0.65 || z > deck.z + deck.d - 0.65) continue;
        if (!roofDeckSpotClear(deck, x, z)) continue;
        const stair = Math.hypot(x - ax, z - az);
        if (stair < minStair) continue;
        let hit = false;
        for (let b = 0; b < blocks.length; b++) {
          if (roofBlockHit(blocks[b], x, z, 0.28)) { hit = true; break; }
        }
        if (hit) continue;
        const sight = runRoofSight(ax, az, x, z, deck);
        if (needSight && !sight) continue;
        if (!sight && !roofDeckReachable(deck, ax, az, x, z)) continue;
        const edge = Math.min(x - deck.x, deck.x + deck.w - x, z - deck.z, deck.z + deck.d - z);
        const score = stair * 0.35 - edge + (sight ? 2.5 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = { x: x, z: z, y: deck.y, sit: runSitRoll(x, z) };
        }
      }
    }
    return best;
  }
  return scan(1.65, true) || scan(1.15, true) || scan(1.65, false) || scan(1.15, false);
}

function runPickClusterDeck(door, salt) {
  if (!door || !door.deck) return null;
  const root = door.deck;
  if ((root.clusterSize || 1) >= 2 && root.links && root.links.length) {
    const seen = new Set([root]);
    const q = [{ deck: root, hops: 0, landX: door.upX, landZ: door.upZ }];
    const nbs = [];
    while (q.length) {
      const cur = q.shift();
      if (cur.hops >= 2) continue;
      const links = cur.deck.links || [];
      for (let i = 0; i < links.length; i++) {
        const lk = links[i];
        if (!lk.to || seen.has(lk.to)) continue;
        seen.add(lk.to);
        const rec = { deck: lk.to, hops: cur.hops + 1, landX: lk.landX, landZ: lk.landZ };
        nbs.push(rec);
        q.push(rec);
      }
    }
    if (nbs.length) {
      const start = Math.abs(((salt || 1) * 2654435761) | 0) % nbs.length;
      for (let k = 0; k < nbs.length; k++) {
        const nb = nbs[(start + k) % nbs.length];
        const spot = runRoofSpot(door, nb.deck, nb.landX, nb.landZ);
        if (spot && !runSpotTaken(spot.x, spot.z)) {
          return { deck: nb.deck, spot: spot, hops: nb.hops, anchorX: nb.landX, anchorZ: nb.landZ };
        }
      }
    }
  }
  const own = runRoofSpot(door, root, door.upX, door.upZ);
  if (!own || runSpotTaken(own.x, own.z)) return null;
  return { deck: root, spot: own, hops: 0, anchorX: door.upX, anchorZ: door.upZ };
}

function runMarkKind(x, z, selfKind) {
  let best = null, bestD = 14;
  const shops = runShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s.kind === selfKind || !runShopTrading(s.kind)) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? best.kind : "";
}

function runMark(x, z, selfKind) {
  const k = runMarkKind(x, z, selfKind);
  return k ? runShopName(k) : "";
}

function runDestLine(dest) {
  const street = runStreet(dest.street);
  const mark = dest.markKind ? runShopName(dest.markKind) : (dest.mark || "");
  if (dest.roof) {
    const tail = mark ? mark + runText("stair") : "";
    if (lang === "en") return runText("roof") + " · " + street + (mark ? " · beside the " + mark + runText("stair") : "");
    return runText("roof") + " · " + street + (tail ? " · " + tail : "");
  }
  if (dest.keeper) {
    const who = mark || "";
    if (lang === "en") return street + (who ? " · the " + who + runText("keeper") : " · a shopkeeper");
    if (lang === "ja") return street + " · " + (who ? who + runText("keeper") : "店主");
    return street + " · " + who + runText("keeper");
  }
  const tail = mark ? mark + runText("beside") : runText("door");
  if (lang === "en") return street + (mark ? " · the " + mark + runText("beside") : " · " + runText("door"));
  return street + " · " + tail;
}

function runMouthFar(x, z, shop) {
  const shops = runShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s === shop) continue;
    const dx = s.x - x, dz = s.z - z;
    if (dx * dx + dz * dz < 1.45 * 1.45) return false;
  }
  return true;
}

function runStandClear(x, z, shop, loose) {
  if (runOnCarriage(x, z) || !walkInside(x, z)) return false;
  if (runInClosedShop(x, z)) return false;
  if (walkBlocked(x, z, { pad: 0.12, bodies: false })) return false;
  if (!runMouthFar(x, z, shop)) return false;
  const dx = x - shop.x, dz = z - shop.z;
  if (dx * dx + dz * dz < 1.35 * 1.35) return false;
  if (runSpotTaken(x, z)) return false;
  const place = runLanePlace(x, z);
  if (place === "middle") return false;
  if (!loose && place !== "side") return false;
  return true;
}

// How far the body can look before a wall, the deck edge, or the carriageway.
function runClearAhead(x, z, yaw, roofDoor) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const deck = roofDoor && roofDoor.deck;
  const blocks = deck && (deck.blocks || []);
  let reach = 0;
  for (let s = 0.4; s <= 3.6; s += 0.4) {
    const px = x + fx * s, pz = z + fz * s;
    if (deck) {
      if (px < deck.x + ROOF_EDGE || px > deck.x + deck.w - ROOF_EDGE) break;
      if (pz < deck.z + ROOF_EDGE || pz > deck.z + deck.d - ROOF_EDGE) break;
      let hit = false;
      for (let b = 0; b < blocks.length; b++) {
        if (roofBlockHit(blocks[b], px, pz, 0.16)) { hit = true; break; }
      }
      if (hit) break;
    } else if (runOnCarriage(px, pz) || !walkInside(px, pz) || walkBlocked(px, pz, { pad: 0.1, bodies: false })) break;
    reach = s;
  }
  return reach;
}

// Face the open lane. The shop's outward heading is only a hint: a wall in
// that direction loses to the alley that actually stays clear.
function runFaceOpen(x, z, hint, roofDoor) {
  let bestYaw = hint || 0;
  let best = -1;
  for (let i = 0; i < 16; i++) {
    const yaw = (hint || 0) + i * Math.PI / 8;
    const reach = runClearAhead(x, z, yaw, roofDoor);
    const align = Math.cos(yaw - (hint || 0));
    const score = reach + (align > 0.7 ? 0.45 : 0);
    if (score > best + 1e-6) { best = score; bestYaw = yaw; }
  }
  return bestYaw;
}

// Beside the door, on the alley side, not in the mouth and not out on the road.
// About two in five sit. The stool is theirs. They look down the open lane.
function runStandOffShop(shop) {
  if (!shop || !runShopTrading(shop.kind)) return null;
  const yaw = shop.yaw || 0;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const sit = runSitRoll(shop.x + 4, shop.z + 2);
  const sides = [1.55, -1.55, 2.15, -2.15, 2.75, -2.75];
  const outs = [0.55, 0.95, 1.35];
  function seek(loose) {
    for (let s = 0; s < sides.length; s++) {
      for (let o = 0; o < outs.length; o++) {
        const x = shop.x + fx * outs[o] + rx * sides[s];
        const z = shop.z + fz * outs[o] + rz * sides[s];
        if (!runStandClear(x, z, shop, loose)) continue;
        return { x: x, z: z, yaw: runFaceOpen(x, z, yaw), sit: sit };
      }
    }
    return null;
  }
  return seek(false) || seek(true);
}

function runSector(x, z) {
  const col = x < 70 ? 0 : x < 140 ? 1 : 2;
  const row = z < 60 ? 0 : 1;
  return row * 3 + col;
}

function runIsAlley(x, z) {
  if (x < 8 || x > SITE_W - 8 || z < 8 || z > SITE_D - 8) return false;
  const zId = __bus.zoneAt(x, z);
  if (zId === "lane" || zId === "core") return true;
  for (let i = 0; i < __bus.VOIDS.length; i++) {
    const v = __bus.VOIDS[i];
    if (!v || v.court || v.notch) continue;
    if (x > v.x && x < v.x2 && z > v.z && z < v.z2) {
      return Math.min(v.x2 - v.x, v.z2 - v.z) <= 1.85;
    }
  }
  return false;
}

function runNoteHistory(dest) {
  if (!run.recentStreets) run.recentStreets = [];
  if (!run.recentDoors) run.recentDoors = [];
  if (!run.recentSectors) run.recentSectors = [];
  if (dest.street) {
    run.recentStreets.push(dest.street);
    if (run.recentStreets.length > 5) run.recentStreets.shift();
  }
  if (dest.door >= 0) {
    run.recentDoors.push(dest.door);
    if (run.recentDoors.length > 5) run.recentDoors.shift();
  }
  run.recentSectors.push(runSector(dest.x, dest.z));
  if (run.recentSectors.length > 4) run.recentSectors.shift();
}

function runDestReachable(shop, dest) {
  if (!shop || !dest) return false;
  if (dest.roof) {
    const tDeck = dest.roofDeck || (dest.door >= 0 && roofDoors[dest.door] ? roofDoors[dest.door].deck : null);
    const entry = roofBestClusterEntry(tDeck, shop.x, shop.z) || (dest.door >= 0 ? roofDoors[dest.door] : null);
    if (entry && runFindPath(shop.x, shop.z, entry.x, entry.z)) return true;
    const all = roofClusterDoors(tDeck);
    for (let i = 0; i < all.length; i++) {
      if (all[i].door !== entry && runFindPath(shop.x, shop.z, all[i].door.x, all[i].door.z)) return true;
    }
    return false;
  }
  return !!runFindPath(shop.x, shop.z, dest.x, dest.z);
}

function runPickFromPool(pool, salt, shop) {
  if (!pool.length) return null;
  pool.sort(function (a, b) { return b.score - a.score; });
  const top = Math.min(6, pool.length);
  const start = Math.abs(((salt || 1) * 2654435761) | 0) % top;
  for (let k = 0; k < top; k++) {
    const dest = pool[(start + k) % top].dest;
    if (!shop || runDestReachable(shop, dest)) return dest;
  }
  const lim = Math.min(20, pool.length);
  for (let k = top; k < lim; k++) {
    const dest = pool[k].dest;
    if (!shop || runDestReachable(shop, dest)) return dest;
  }
  return null;
}

function runFareValue(cls, dest) {
  const cfg = RUN_TIERS[cls] || RUN_TIERS.green;
  const span = Math.max(1, cfg.maxD - cfg.minD);
  const t = Math.max(0, Math.min(1, ((dest.dist || cfg.minD) - cfg.minD) / span));
  let fee = Math.round(cfg.baseMin + (cfg.baseMax - cfg.baseMin) * t);
  if (dest.alley) fee += 3;
  if (dest.crossSector) fee += 4;
  if (dest.roof && ((dest.roofHops || 0) >= 1 || (dest.clusterSize || 1) >= 3)) fee += 4;
  return fee;
}

function runPickKeeper(shop, maxDist, salt) {
  const cfg = RUN_TIERS.yellow;
  const cap = maxDist || cfg.maxD;
  const minD = cfg.minD;
  const srcSec = runSector(shop.x, shop.z);
  const shops = runShops();
  const pool = [];
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s === shop || s.slip) continue;
    if (!runOrderReady(s.kind)) continue;
    const d = Math.hypot(s.x - shop.x, s.z - shop.z);
    if (d < minD || d > cap) continue;
    if (runInClosedShop(s.x, s.z)) continue;
    if (runOnCarriage(s.x, s.z) || !walkInside(s.x, s.z)) continue;
    if (walkBlocked(s.x, s.z, { pad: 0.06, bodies: false })) continue;
    if (runSpotTaken(s.x, s.z)) continue;
    const post = runKeeperPost(s);
    if (!post || runInClosedShop(post.x, post.z)) continue;
    const sec = runSector(s.x, s.z);
    const alley = runIsAlley(s.x, s.z);
    let score = 40 - Math.abs(d - cfg.targetD) * 0.45;
    if (s.street !== shop.street) score += 18;
    if (sec !== srcSec) score += 22;
    if (alley) score += 14;
    if (run.recentStreets && run.recentStreets.indexOf(s.street) >= 0) score -= 24;
    if (run.recentSectors && run.recentSectors.indexOf(sec) >= 0) score -= 14;
    pool.push({
      score: score,
      dest: {
        roof: false, keeper: true, post: post.i, sit: post.stance === "sit",
        x: s.x, z: s.z, y: __bus.GROUND_Y, yaw: post.rot,
        street: s.street, markKind: s.kind, mark: runShopName(s.kind), dist: d, door: -1,
        alley: alley, crossSector: sec !== srcSec
      }
    });
  }
  return runPickFromPool(pool, (salt || run.seq) + 7, shop);
}

function runPickDest(shop, mode, maxDist, salt) {
  if (mode === "keeper") return runPickKeeper(shop, maxDist, salt);
  const wantRoof = mode === "roof";
  const cfg = wantRoof ? RUN_TIERS.red : RUN_TIERS.green;
  const cap = maxDist || cfg.maxD;
  const minD = mode === "near" ? 10 : cfg.minD;
  const srcSec = runSector(shop.x, shop.z);
  const pool = [];
  if (!wantRoof) {
    const shops = runShops();
    for (let i = 0; i < shops.length; i++) {
      const s = shops[i];
      if (s === shop || !runShopTrading(s.kind)) continue;
      const d = Math.hypot(s.x - shop.x, s.z - shop.z);
      if (d < minD || d > cap) continue;
      const stand = runStandOffShop(s);
      if (!stand) continue;
      const alley = runIsAlley(stand.x, stand.z);
      const sec = runSector(stand.x, stand.z);
      let score = 36 - Math.abs(d - cfg.targetD) * 0.55;
      if (alley) score += 24;
      if (s.street !== shop.street) score += 14;
      if (sec !== srcSec) score += 10;
      if (run.recentStreets && run.recentStreets.indexOf(s.street) >= 0) score -= 18;
      if (run.recentSectors && run.recentSectors.indexOf(sec) >= 0) score -= 10;
      const mk = runMarkKind(stand.x, stand.z, s.kind);
      pool.push({
        score: score,
        dest: {
          roof: false, keeper: false, sit: !!stand.sit,
          x: stand.x, z: stand.z, y: __bus.GROUND_Y, yaw: stand.yaw,
          street: s.street, markKind: mk, mark: mk ? runShopName(mk) : "", dist: d, door: -1,
          alley: alley, crossSector: sec !== srcSec
        }
      });
    }
  }
  if (wantRoof || (mode === "either" && !pool.length)) {
    for (let i = 0; i < roofDoors.length; i++) {
      const door = roofDoors[i];
      if (!door.live || runSameLot(shop, door)) continue;
      const d = Math.hypot(door.x - shop.x, door.z - shop.z);
      if (d < minD || d > cap) continue;
      const picked = runPickClusterDeck(door, (salt || run.seq) + i * 7);
      if (!picked || !picked.spot) continue;
      const spot = picked.spot;
      const zone = __bus.zoneAt(door.x, door.z);
      const street = (__bus.ZONES[zone] && __bus.ZONES[zone].street) || "";
      const sec = runSector(door.x, door.z);
      const clusterSize = (door.deck && door.deck.clusterSize) || 1;
      let score = 42 - Math.abs(d - cfg.targetD) * 0.38;
      if (picked.hops >= 1) score += 16;
      if (clusterSize >= 3) score += 22;
      else if (clusterSize === 2) score += 12;
      if (sec !== srcSec) score += 20;
      if (street !== shop.street) score += 12;
      if (run.recentDoors && run.recentDoors.indexOf(i) >= 0) score -= 35;
      if (run.recentSectors && run.recentSectors.indexOf(sec) >= 0) score -= 12;
      const rmk = runMarkKind(door.x, door.z, shop.kind);
      pool.push({
        score: score,
        dest: {
          roof: true, keeper: false, sit: !!spot.sit,
          x: spot.x, z: spot.z, y: spot.y,
          yaw: runFaceOpen(spot.x, spot.z, Math.atan2(spot.x - picked.anchorX, spot.z - picked.anchorZ), { deck: picked.deck }),
          street: street,
          markKind: rmk,
          mark: rmk ? runShopName(rmk) : "",
          dist: d, door: i, roofDeck: picked.deck, roofHops: picked.hops,
          clusterSize: clusterSize, crossSector: sec !== srcSec
        }
      });
    }
  }
  return runPickFromPool(pool, (salt || run.seq) + 13, shop);
}

function runSecondsLeft(kind) {
  const span = __bus.SHOP_HOURS[kind];
  if (!span) return 0;
  const hour = __bus.clockHour();
  const open = span[0], close = span[1];
  let left = 0;
  if (close > open) {
    if (hour < open || hour >= close) return 0;
    left = close - hour;
  } else {
    if (hour >= close && hour < open) return 0;
    left = hour >= open ? (24 - hour + close) : (close - hour);
  }
  return left * (__bus.stepSky.day / 24);
}

// One in-game hour. A counter stops offering in that last hour once another
// trade is already open, so the handoff does not leave a gap with no order.
function runOrderLead() {
  const day = __bus.stepSky.day > 0 ? __bus.stepSky.day : 120;
  return day / 24;
}

function runOrderReady(kind) {
  if (!RUN_KIND_ITEM[kind] || !runShopTrading(kind)) return false;
  const left = runSecondsLeft(kind);
  if (left <= 0) return false;
  if (left >= runOrderLead()) return true;
  const kinds = Object.keys(RUN_KIND_ITEM);
  for (let i = 0; i < kinds.length; i++) {
    const other = kinds[i];
    if (other === kind) continue;
    if (runShopTrading(other) && runSecondsLeft(other) >= runOrderLead()) return false;
  }
  return true;
}

function runAnyOrderOpen() {
  const active = runSlipShops();
  for (let i = 0; i < active.length; i++) {
    if (runSlipLive(active[i])) return true;
  }
  const kinds = Object.keys(RUN_KIND_ITEM);
  for (let i = 0; i < kinds.length; i++) {
    if (__bus.shopOpenNow(kinds[i])) return true;
  }
  return false;
}

function runCanPost(shop, now) {
  if (run.ended || run.sheet) return false;
  if (now < shop.next) return false;
  return runOrderReady(shop.kind);
}

function runChooseItem(kind, salt) {
  const list = RUN_KIND_ITEM[kind];
  return list[salt % list.length];
}

function runMakeSlip(shop, itemKey, dest) {
  return {
    shop: shop, item: itemKey, dest: dest, born: performance.now() * 0.001,
    slots: RUN_ITEM[itemKey].slots
  };
}

function runSlipShops() {
  return run.slipShops || (run.slipShops = []);
}

function runSetShopSlip(shop, slip) {
  if (!shop) return;
  const list = runSlipShops();
  const idx = list.indexOf(shop);
  shop.slip = slip || null;
  if (shop.slip) {
    if (idx < 0) list.push(shop);
  } else {
    if (idx >= 0) list.splice(idx, 1);
    if (shop.holo && typeof runParkHolo === "function") runParkHolo(shop);
  }
}

function runLay(shop, itemKey, dest, now, cls) {
  shop.next = now + 8;
  const slip = runMakeSlip(shop, itemKey, dest);
  slip.class = cls || "green";
  slip.base = FARE_BASE[slip.class] || FARE_BASE.green;
  runSetShopSlip(shop, slip);
}

function runLayFare(shop, cls, now, salt) {
  let dest = null;
  if (cls === "red") {
    dest = runPickDest(shop, "roof", RUN_TIERS.red.maxD, salt) || runPickDest(shop, "roof", 220, salt);
  } else if (cls === "yellow") {
    dest = runPickDest(shop, "keeper", RUN_TIERS.yellow.maxD, salt) || runPickDest(shop, "keeper", 160, salt);
  } else {
    dest = runPickDest(shop, "alley", RUN_TIERS.green.maxD, salt) || runPickDest(shop, "near", 48, salt);
  }
  if (!dest) return false;
  runLay(shop, runChooseItem(shop.kind, salt), dest, now, cls);
  shop.slip.base = runFareValue(cls, dest);
  runNoteHistory(dest);
  return true;
}

function runSlipCount() {
  return runSlipShops().length;
}

function runOffer(now) {
  if (run.ended || run.sheet || !walkMode || !run.day) return;
  const active = runSlipShops();
  for (let i = active.length - 1; i >= 0; i--) {
    const s = active[i];
    if (!s.slip || (!s.slip.starter && !runShopTrading(s.kind)) || Math.hypot(walkX - s.x, walkZ - s.z) > 115 || runDestClosed(s.slip.dest)) {
      runSetShopSlip(s, null);
    }
  }
  const activeCount = active.length;
  if (activeCount >= 4) return;
  if (now < run.layAt) return;
  run.layAt = now + 0.25;
  const shops = runShops();
  const have = { green: 0, yellow: 0, red: 0 };
  const slipSectors = new Set();
  const slipStreets = new Set();
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    const sl = s.slip;
    if (!sl) continue;
    if (sl.class && have[sl.class] != null) have[sl.class]++;
    slipSectors.add(runSector(s.x, s.z));
    if (s.street) slipStreets.add(s.street);
  }
  const order = [];
  if (!have.green) order.push("green");
  if (!have.yellow) order.push("yellow");
  if (!have.red) order.push("red");
  if (!order.length) order.push((run.seq % 2) ? "red" : "yellow", "green");
  const playerSec = runSector(walkX, walkZ);
  // First 2 slips stay reachable locally; slips 3-4 pull the player deeper into other sectors/alleys.
  const bands = activeCount < 2
    ? [{ min: 4, max: 52, preferFar: false }, { min: 0, max: 95, preferFar: false }, { min: 0, max: 280, preferFar: false }]
    : [{ min: 28, max: 110, preferFar: true }, { min: 10, max: 140, preferFar: true }, { min: 0, max: 280, preferFar: false }];
  // Budget at most 1 A* reachability check per tick with a lower pop cap so order spawning never hitches.
  let astarBudget = 1;
  for (let b = 0; b < bands.length; b++) {
    const band = bands[b];
    const candidates = [];
    for (let i = 0; i < shops.length; i++) {
      const s = shops[i];
      if (s.slip || !runCanPost(s, now)) continue;
      const d = Math.hypot(walkX - s.x, walkZ - s.z);
      if (d < band.min || d > band.max) continue;
      const sec = runSector(s.x, s.z);
      let score = band.preferFar ? (32 - Math.abs(d - 64) * 0.35) : (40 - d * 0.55);
      if (runIsAlley(s.x, s.z)) score += 16;
      if (band.preferFar && sec !== playerSec) score += 20;
      if (!slipSectors.has(sec)) score += 18;
      if (s.street && !slipStreets.has(s.street)) score += 14;
      candidates.push({ s: s, d: d, score: score });
    }
    if (!candidates.length) continue;
    candidates.sort(function (x, y) { return y.score - x.score; });
    for (let c = 0; c < order.length; c++) {
      const cap = Math.min(8, candidates.length);
      for (let i = 0; i < cap; i++) {
        const pick = candidates[(i + run.seq + c) % cap];
        if (!roofStay) {
          if (astarBudget <= 0) { run.seq++; return; }
          astarBudget--;
          if (!runFindPath(walkX, walkZ, pick.s.x, pick.s.z, 10000)) {
            run.seq++;
            return;
          }
        }
        if (runLayFare(pick.s, order[c], now, run.seq + i + c)) return;
      }
    }
  }
}

function runExpire() {}

function plantMorning(now) {
  const morning = DAY_START;
  __bus.stepSky.glide = null;
  __bus.stepSky.hold = null;
  __bus.stepSky.clock = morning;
  __bus.stepSky.origin = morning;
  __bus.stepSky.t0 = now;
  __bus.darkness = __bus.darknessOf(morning);
  __bus.night = __bus.darkness > 0.55;
  __bus.placeSun(morning);
  __bus.paintSky();
  __bus.paintClock(true);
}

function runPlaceAtEntry() {
  if (roofStay) {
    __bus.clearRoofVisit();
    roofStay = null;
    setFloor(14);
  }
  walkGlide = null;
  roofBridgeWalk = null;
  const pose = walkEntryPose();
  const spot = walkClear(pose.x, pose.z);
  walkX = spot.x;
  walkZ = spot.z;
  walkYaw = pose.yaw;
  walkPitch = pose.pitch;
  walkPinned = false;
  walkHome = { x: walkX, z: walkZ };
  clearNpcsAtEntry();
  walkHeld.clear();
  releaseStick();
  lookDrag = null;
  run.speed = 0;
  run.wasFast = false;
  run.dropCool = 0;
  run.gaitMix = 0;
  run.strideAmp = 0;
  run.riderPhase = 0;
  run.riderFace = walkYaw + Math.PI;
  placeWalkEye(0, true);
  runPlaceRider(0, false, 0);
}

function runResetCast() {
  __bus.dropKeepers();
  for (let i = __bus.cityFolk.length - 1; i >= 0; i--) {
    const ud = __bus.cityFolk[i];
    __bus.dropFolk(ud);
    if (ud.flow) {
      __bus.cityFolk.splice(i, 1);
      continue;
    }
    const path = ud.path;
    if (!path) continue;
    const span = Math.max(0.5, path.b - path.a);
    ud.along = ((ud.who || 0) * 5.1 + path.a) % span;
    ud.dir = (ud.who || 0) % 2 ? -1 : 1;
    ud.depart = 0;
    ud.retire = 0;
    ud.wait = 0;
    ud.act = null;
    const frame = __bus.walkerFrame(path, ud.along, ud.dir);
    ud.x = frame.worldX;
    ud.z = frame.worldZ;
    ud.y = path.y == null ? __bus.GROUND_Y : path.y;
    ud.yaw = frame.yaw;
  }
  for (let i = __bus.alleyHeat.length - 1; i >= 0; i--) __bus.dropHeatOne(__bus.alleyHeat[i]);
  __bus.heat.phase = "quiet";
  __bus.heat.t = 0;
  __bus.heat.spot = null;
  __bus.heat.leaving = false;
  for (let i = __bus.gangFight.length - 1; i >= 0; i--) __bus.dropGangOne(__bus.gangFight[i]);
  __bus.gang.leaving = false;
  __bus.dropSleepMeshes();
  __bus.renderWetReflection.figs = null;
}

function runOpenDay(now, restart) {
  if (run.ended) return;
  run.day = true;
  run.sheet = false;
  run.seeded = false;
  run.intro = 3;
  run.shift = SHIFT_SECS;
  run.lastTickSec = -1;
  run.earned = 0;
  run.log = [];
  run.t0 = now;
  run.survivedAt = now;
  run.timeFlash = 0;
  run.cashFlash = 0;
  run.cashDown = false;
  runClearFx();
  if (restart) {
    run.purse = START_PURSE;
    run.slips = [];
    run.runs = [];
    run.openRun = null;
    run.layAt = 0;
    run.seq = 1;
    run.recentStreets = [];
    run.recentDoors = [];
    run.recentSectors = [];
    runForgetJobs();
  }
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    shops[i].slip = null;
    shops[i].next = 0;
    if (restart) runParkHolo(shops[i]);
  }
  runSlipShops().length = 0;
  if (restart) {
    runResetCast();
    runPlaceAtEntry();
    miniMapReset();
    playRunSfx("shiftStart");
  }
  __bus.todLock = null;
  __bus.markAir("tod-seg", "auto");
  if (restart) {
    // A failed shift starts the day over. The hour it stopped on does not carry.
    plantMorning(now);
  } else {
    // Keep the current time of day as-is when starting the game (no intro glide to 8:00 AM).
    const cur = ((__bus.stepSky.clock == null ? __bus.OPEN_CLOCK : __bus.stepSky.clock) % 1 + 1) % 1;
    __bus.stepSky.glide = null;
    __bus.stepSky.hold = null;
    __bus.stepSky.clock = cur;
    __bus.stepSky.origin = cur;
    __bus.stepSky.t0 = now;
  }
  const tod = document.getElementById("tod-seg");
  if (tod) tod.querySelectorAll("button").forEach(b => { b.disabled = true; });
  if (restart || !run.morning) {
    run.morning = true;
    __bus.setWeather("clear");
    if (__bus.stepSky.glide && __bus.wxT1 > now) __bus.wxT1 = __bus.stepSky.glide.t1;
  }
  __bus.wxLock = false;
  __bus.markAir("wx-seg", "auto");
  __bus.stepSky.until = now + 36 + Math.random() * 48;
}

function runSeed(now) {
  run.seeded = true;
  const tNow = now != null ? now : performance.now() * 0.001;
  const shops = runShops();
  if (!shops.length) return;
  const fx = -Math.sin(walkYaw);
  const fz = -Math.cos(walkYaw);
  const openAhead = [];
  const anyAhead = [];
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s.slip || !RUN_KIND_ITEM[s.kind]) continue;
    const dx = s.x - walkX;
    const dz = s.z - walkZ;
    const d = Math.hypot(dx, dz);
    if (d < 2 || d > 55) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (dot < 0.2) continue;
    // Prefer a shop directly ahead within ~6-24 m so the player spots it immediately.
    const score = dot * 32 - Math.abs(d - 14) * 1.15;
    const rec = { s: s, d: d, score: score };
    if (runShopTrading(s.kind)) openAhead.push(rec);
    anyAhead.push(rec);
  }
  const sortByScore = function (a, b) { return b.score - a.score; };
  openAhead.sort(sortByScore);
  anyAhead.sort(sortByScore);
  const pools = [openAhead, anyAhead];
  for (let p = 0; p < pools.length; p++) {
    const list = pools[p];
    const cap = Math.min(8, list.length);
    for (let i = 0; i < cap; i++) {
      const s = list[i].s;
      if (!roofStay && !runFindPath(walkX, walkZ, s.x, s.z, 10000)) continue;
      if (runLayFare(s, "green", tNow, run.seq + i) || runLayFare(s, "yellow", tNow, run.seq + i + 1)) {
        if (s.slip) s.slip.starter = true;
        run.seq++;
        return;
      }
    }
  }
}

function runBegin(now) {
  if (run.day) return;
  runOpenDay(now);
}

function runLogOf(id) {
  const log = run.log || [];
  for (let i = 0; i < log.length; i++) if (log[i].id === id) return log[i];
  return null;
}

function runDeltaClock(sec) {
  const sign = sec < 0 ? "−" : "+";
  const s = Math.abs(Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return sign + m + ":" + (r < 10 ? "0" : "") + r;
}

function runDeltaCash(n) {
  const sign = n < 0 ? "−" : "+";
  return sign + "$" + Math.abs(Math.round(n));
}

function runNotice(kind, delta, now) {
  if (!delta) return;
  run.notices.push({ id: run.noteSeq++, kind: kind, delta: delta, t0: now, life: 1.7 });
}

function runBurst(x, y, z, hex, now, scale0) {
  if (!runBurst.geo) {
    runBurst.geo = new THREE.RingGeometry(0.42, 0.58, 28);
    runBurst.geo.rotateX(-Math.PI / 2);
  }
  let entry = runBurstPool.pop();
  if (!entry) {
    const mat = runGlowMat(hex);
    const mesh = new THREE.Mesh(runBurst.geo, mat);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    entry = { mesh: mesh, mat: mat };
  } else {
    entry.mat.color.setHex(hex);
    entry.mat.opacity = 1;
    entry.mesh.visible = true;
  }
  entry.mesh.position.set(x, y + 0.06, z);
  entry.mesh.scale.setScalar(scale0 || 1);
  run.bursts.push({ mesh: entry.mesh, mat: entry.mat, entry: entry, t0: now, life: 0.9, scale0: scale0 || 1 });
}

function runPayoff(now, timeDelta, cashDelta, job) {
  if (timeDelta) {
    run.shift += timeDelta;
    run.timeFlash = now + 0.9;
    runNotice("time", timeDelta, now);
  }
  if (cashDelta) {
    run.purse += cashDelta;
    if (cashDelta > 0) run.earned += cashDelta;
    run.cashFlash = now + 0.9;
    run.cashDown = cashDelta < 0;
    runNotice("cash", cashDelta, now);
  }
  const y = job && job.roof ? (job.y || __bus.GROUND_Y) : __bus.GROUND_Y;
  const x = job && job.x != null ? job.x : walkX;
  const z = job && job.z != null ? job.z : walkZ;
  if (timeDelta) runBurst(x, y, z, 0x3dff88, now, 1);
  if (cashDelta > 0) runBurst(x, y, z, 0xffc56a, now, 1.4);
  if (cashDelta < 0) runBurst(x, y, z, 0xff3a2a, now, 1);
}

function runStepBursts(now) {
  const list = run.bursts || [];
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    const u = b.life > 0 ? (now - b.t0) / b.life : 1;
    if (u >= 1) {
      b.mesh.visible = false;
      if (b.entry) runBurstPool.push(b.entry);
      list.splice(i, 1);
      continue;
    }
    b.mesh.scale.setScalar(b.scale0 * (1 + u * 5.5));
    b.mat.opacity = (1 - u) * (1 - u);
  }
}

function runPlaceFx() {
  const root = document.getElementById("run-fx");
  if (!root || root.hidden || !root.children.length) return;
  const clock = document.getElementById("run-clock");
  if (!clock || clock.hidden || getComputedStyle(clock).display === "none") return;
  const ub = uiBounds();
  const cr = clock.getBoundingClientRect();
  if (cr.height < 1) return;
  const topY = Math.round(cr.bottom + 6);
  const leftX = Math.max(Math.round(ub.left + ub.padL), Math.round(cr.left));
  const fxH = Math.max(36, root.getBoundingClientRect().height || 36);
  root.style.left = leftX + "px";
  root.style.right = "auto";
  root.style.top = topY + "px";
  root.style.fontSize = "";
  root.style.maxWidth = "";
  let rightEdge = ub.right - ub.padR - 8;
  const header = document.querySelector("header.panel");
  const hr = (header && !header.hidden && getComputedStyle(header).display !== "none") ? header.getBoundingClientRect() : null;
  if (hr && hr.width > 1 && hr.height > 1 && topY < hr.bottom + 6 && topY + fxH > hr.top - 4 && hr.left > leftX + 24) {
    rightEdge = Math.min(rightEdge, hr.left - 10);
  }
  const purse = document.getElementById("wx-purse");
  const pr = (purse && !purse.hidden && getComputedStyle(purse).display !== "none") ? purse.getBoundingClientRect() : null;
  if (pr && pr.width > 1 && pr.height > 1 && topY < pr.bottom + 6 && topY + fxH > pr.top - 4 && pr.left > leftX + 24) {
    rightEdge = Math.min(rightEdge, pr.left - 10);
  }
  const arrows = document.getElementById("run-arrows");
  const ar = (arrows && !arrows.hidden && getComputedStyle(arrows).display !== "none") ? arrows.getBoundingClientRect() : null;
  if (ar && ar.width > 1 && ar.height > 1 && topY < ar.bottom + 6 && topY + fxH > ar.top - 4 && ar.left > leftX + 24) {
    rightEdge = Math.min(rightEdge, ar.left - 10);
  }
  const room = Math.floor(rightEdge - leftX);
  if (!(room > 32)) return;
  let need = 0;
  for (let i = 0; i < root.children.length; i++) if (!root.children[i].hidden) need = Math.max(need, root.children[i].scrollWidth);
  if (need > room + 1) root.style.fontSize = Math.max(9, 11 * room / need).toFixed(2) + "px";
  root.style.maxWidth = room + "px";
}

function runPlaceCash() {
  const root = document.getElementById("run-cash");
  if (!root || root.hidden || !root.children.length) return;
  const purse = document.getElementById("wx-purse");
  const purseVal = document.getElementById("wx-purse-val") || purse;
  if (!purse || purse.hidden || !purseVal || !purseVal.textContent || getComputedStyle(purse).display === "none") return;
  const ub = uiBounds();
  const pr = purse.getBoundingClientRect();
  if (pr.height < 1) return;
  let topY = Math.round(pr.bottom + 6);
  let rightEdge = pr.right;
  const cashH = Math.max(36, root.getBoundingClientRect().height || 36);
  root.style.left = "auto";
  root.style.fontSize = "";
  root.style.maxWidth = "";
  let leftEdge = ub.left + ub.padL + 8;
  const center = document.getElementById("run-center");
  const ctr = (center && getComputedStyle(center).display !== "none") ? center.getBoundingClientRect() : null;
  if (ctr && ctr.width > 1 && ctr.height > 1 && topY < ctr.bottom + 6 && topY + cashH > ctr.top && ctr.right < rightEdge - 24) {
    leftEdge = Math.max(leftEdge, ctr.right + 10);
  }
  const mapDock = document.getElementById("map-dock");
  const mr = (mapDock && getComputedStyle(mapDock).display !== "none") ? mapDock.getBoundingClientRect() : null;
  const arrows = document.getElementById("run-arrows");
  if (arrows && !arrows.hidden && getComputedStyle(arrows).display !== "none") {
    const ar = arrows.getBoundingClientRect();
    if (ar.width > 1 && ar.height > 1 && topY < ar.bottom + 6 && topY + cashH > ar.top - 4) {
      if (ar.right < rightEdge - 24) {
        leftEdge = Math.max(leftEdge, ar.right + 10);
      } else {
        // Arrows are dropped under Top-Right (#drop-right): push #run-cash below arrows or shift left of arrows.
        const belowY = Math.round(ar.bottom + 6);
        const mapTop = (mr && mr.height > 1) ? mr.top : (ub.bottom - ub.padB);
        if (belowY + cashH + 6 <= mapTop) {
          topY = belowY;
        } else if (ar.left - 10 - leftEdge >= 64) {
          rightEdge = ar.left - 10;
        } else {
          topY = Math.max(Math.round(pr.bottom + 4), Math.min(belowY, Math.round(mapTop - cashH - 6)));
        }
      }
    }
  }
  const rightOff = Math.max(0, Math.round(ub.right - rightEdge));
  root.style.right = rightOff + "px";
  root.style.top = topY + "px";
  const room = Math.floor(rightEdge - leftEdge);
  if (!(room > 32)) return;
  let need = 0;
  for (let i = 0; i < root.children.length; i++) if (!root.children[i].hidden) need = Math.max(need, root.children[i].scrollWidth);
  if (need > room + 1) root.style.fontSize = Math.max(9, 11 * room / need).toFixed(2) + "px";
  root.style.maxWidth = room + "px";
}

function runEnsureFxPool(key, root) {
  if (!root) return null;
  if (runFxDomPool[key]) return runFxDomPool[key];
  const pool = [];
  for (let i = 0; i < 6; i++) {
    const el = document.createElement("b");
    const em = document.createElement("em");
    const sp = document.createElement("span");
    el.appendChild(em);
    el.appendChild(sp);
    el.hidden = true;
    root.appendChild(el);
    pool.push({ el: el, em: em, sp: sp, id: 0 });
  }
  root.hidden = true;
  return (runFxDomPool[key] = pool);
}

function runSyncFx(now) {
  const timeRoot = document.getElementById("run-fx");
  const cashRoot = document.getElementById("run-cash");
  if (!timeRoot && !cashRoot) return;
  const notes = run.notices || [];
  if (!notes.length && (!timeRoot || timeRoot.hidden) && (!cashRoot || cashRoot.hidden)) return;
  const keep = [];
  const seen = Object.create(null);
  let changedTime = false, changedCash = false;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (now >= n.t0 + n.life) continue;
    keep.push(n);
    seen[n.id] = true;
    const isCash = n.kind === "cash";
    const root = isCash ? cashRoot : timeRoot;
    const pool = runEnsureFxPool(isCash ? "cash" : "time", root);
    if (!pool) continue;
    let found = false;
    let slot = null;
    for (let k = 0; k < pool.length; k++) {
      if (pool[k].id === n.id) { found = true; break; }
      if (!slot && pool[k].id === 0) slot = pool[k];
    }
    if (found) continue;
    if (!slot) slot = pool[0];
    const down = n.delta < 0;
    const label = n.kind === "bump" ? runText("bumped") : n.kind === "time" ? runText("plusTime") : (down ? runText("minusCash") : runText("plusCash"));
    const value = (n.kind === "time" || n.kind === "bump") ? runDeltaClock(n.delta) : runDeltaCash(n.delta);
    slot.id = n.id;
    slot.em.textContent = label;
    slot.sp.textContent = value;
    slot.el.className = "run-pop " + n.kind + (down ? " down" : " up");
    slot.el.style.animation = "none";
    slot.el.hidden = false;
    void slot.el.offsetWidth;
    slot.el.style.animation = "";
    if (isCash) changedCash = true;
    else changedTime = true;
  }
  run.notices = keep;
  const pairs = [[runFxDomPool.time, timeRoot, 0], [runFxDomPool.cash, cashRoot, 1]];
  for (let p = 0; p < pairs.length; p++) {
    const pool = pairs[p][0], root = pairs[p][1], isCash = pairs[p][2];
    if (!pool || !root) continue;
    let live = 0;
    for (let k = 0; k < pool.length; k++) {
      const slot = pool[k];
      if (slot.id && !seen[slot.id]) {
        slot.id = 0;
        slot.el.hidden = true;
        if (isCash) changedCash = true;
        else changedTime = true;
      } else if (slot.id) {
        live++;
      }
    }
    root.hidden = live === 0;
  }
  if (changedTime && timeRoot && !timeRoot.hidden) runPlaceFx();
  if (changedCash && cashRoot && !cashRoot.hidden) runPlaceCash();
}

function runClearFx() {
  run.notices = [];
  run.timeFlash = 0;
  run.cashFlash = 0;
  run.cashDown = false;
  const pairs = [[runFxDomPool.time, document.getElementById("run-fx")], [runFxDomPool.cash, document.getElementById("run-cash")]];
  for (let p = 0; p < pairs.length; p++) {
    const pool = pairs[p][0], root = pairs[p][1];
    if (pool) {
      for (let k = 0; k < pool.length; k++) {
        pool[k].id = 0;
        pool[k].el.hidden = true;
      }
    }
    if (root) root.hidden = true;
  }
  const purse = document.getElementById("wx-purse");
  if (purse) {
    purse.classList.remove("up", "down");
    purse.dataset.flash = "";
  }
  const clock = document.getElementById("run-clock");
  if (clock) {
    clock.classList.remove("gain");
    clock.dataset.flash = "";
  }
  const list = run.bursts || [];
  for (let i = list.length - 1; i >= 0; i--) {
    list[i].mesh.visible = false;
    if (list[i].entry) runBurstPool.push(list[i].entry);
  }
  run.bursts = [];
}

function runFail(job, silent) {
  if (!job || job.state === "failed" || job.state === "done") return;
  job.state = "failed";
  const loss = job.cost || 0;
  const row = runLogOf(job.id);
  if (row) { row.status = "failed"; row.fee = loss ? -loss : 0; }
  if (loss) runPayoff(performance.now() * 0.001, 0, -loss, job);
  if (!silent) playRunSfx("fail");
  runRemoveBody(job);
  if (run.intro === 1 && job.first) run.intro = 2;
  if (job.second) run.intro = 3;
}

function runDeliver(job, now) {
  const left = runFareLeft(job, now);
  if (left <= 0) { runFail(job); return; }
  job.state = "done";
  const extra = Math.max(0, Math.floor(left));
  job.fee = (job.base || FARE_BASE.green) + extra;
  runPayoff(now, extra, job.fee, job);
  playRunSfx("deliver");
  const row = runLogOf(job.id);
  if (row) { row.status = "done"; row.fee = job.fee; }
  if (job.box) { releaseGroundProp(job.box); job.box = null; }
  if (job.fig && job.fig.studio) job.fig.studio.wave = 0;
  if (job.first && run.intro === 1) run.intro = 2;
  if (job.second) run.intro = 3;
}

function runRemoveBody(job) {
  if (job.stool) {
    if (job.stool.parent) job.stool.parent.remove(job.stool);
    job.stool = null;
  }
  if (job.fig) {
    __bus.disposeOwned(job.fig);
    job.fig = null;
  }
  if (job.box) {
    releaseGroundProp(job.box);
    job.box = null;
  }
  runDropArrow(job);
  job._route = null;
  job.depart = null;
}

function runForgetJobs() {
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) runRemoveBody(jobs[i]);
  run.jobs = [];
}

function runHoldReceiver(job) {
  const fig = job.fig;
  if (!fig) return;
  if (!walkMode) { runRemoveBody(job); return; }
  __bus.refreshFigureView();
  const foot = job.roof ? job.y : __bus.groundFootAt(job.x, job.z);
  const dist = Math.hypot(walkX - job.x, walkZ - job.z);
  if (dist > RECEIVER_VIEW_MAX || !__bus.figurePlaying(job.x, foot + 0.85, job.z)) { runRemoveBody(job); return; }
  fig.visible = true;
  const ud = fig.userData;
  ud.act = "gaze";
  ud.ease = 0;
  ud.speed = 0;
  ud.wait = 1;
  if (fig.studio) fig.studio.wave = 0;
  __bus.wakeFigure(fig);
}

function runFreeze() {
  if (!run.openRun) return;
  run.runs.push(run.openRun);
  run.openRun = null;
}

function runTake(slip, now) {
  const item = RUN_ITEM[slip.item];
  if (!item || run.ended || run.sheet || run.shift <= 0) return false;
  if (runCarrying()) return false;
  runFreeze();
  const itemSlots = item.slots || 1;
  const job = {
    id: run.seq++, item: slip.item, kind: slip.shop.kind, slots: itemSlots,
    class: slip.class || "green", base: slip.base || FARE_BASE.green, dock: 0,
    cost: item.cost, drop: item.drop, rain: item.rain, roof: slip.dest.roof, keeper: !!slip.dest.keeper, sit: !!slip.dest.sit,
    post: slip.dest.post, x: slip.dest.x, z: slip.dest.z, y: slip.dest.y, yaw: slip.dest.yaw,
    street: slip.dest.street, mark: slip.dest.mark, markKind: slip.dest.markKind || "", door: slip.dest.door,
    roofDeck: slip.dest.roofDeck || null, roofHops: slip.dest.roofHops || 0,
    dist: slip.dest.dist, state: "carried", t0: now,
    first: false, second: false,
    fig: null, box: null
  };
  // Measure true walkable alley + rooftop-bridge route distance via A* and scale window by actual cargo/alley pace.
  const targetRoofDeck = job.roof ? roofJobDeck(job) : null;
  const bestDoor = job.roof
    ? (roofBestClusterEntry(targetRoofDeck, walkX, walkZ) || (job.door >= 0 ? roofDoors[job.door] : null))
    : null;
  const goalPt = bestDoor ? { x: bestDoor.x, z: bestDoor.z } : { x: job.x, z: job.z };
  const route = runFindPath(walkX, walkZ, goalPt.x, goalPt.z);
  let roofExtraM = 0;
  if (job.roof && bestDoor && targetRoofDeck) {
    const rPts = runRoofClusterRoute(bestDoor.deck, targetRoofDeck, bestDoor.upX, bestDoor.upZ, job.x, job.z);
    for (let ri = 1; ri < rPts.length; ri++) {
      roofExtraM += Math.hypot(rPts[ri].x - rPts[ri - 1].x, rPts[ri].z - rPts[ri - 1].z);
    }
  }
  const fallbackM = job.dist * (job.roof ? 1.45 : (slip.dest.alley ? 1.42 : 1.32));
  const pathM = Math.max(18, (route ? route.dist : fallbackM) + roofExtraM);
  const paceSpd = itemSlots >= 2
    ? (slip.dest.alley ? 1.85 : 2.55)
    : (slip.dest.alley ? 2.30 : 3.00);
  job.window = (pathM / paceSpd) * 1.35 + 16 + (job.roof ? 24 : 0) + (slip.dest.alley ? 6 : 0);
  if (route) job._route = { sx: walkX, sz: walkZ, gx: goalPt.x, gz: goalPt.z, pts: route.pts };
  run.jobs.push(job);
  runSetShopSlip(slip.shop, null);
  if (run.intro === 0) run.intro = 1;
  else if (job.second) run.intro = 25;
  runBegin(now);
  playRunSfx("pickup");
  run.log.push({
    id: job.id,
    kind: job.kind,
    itemKey: job.item,
    shop: runShopName(job.kind),
    item: runItemName(job.item),
    fee: 0,
    status: "open"
  });
  return true;
}

function runWatchLeave() {
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    const near = Math.hypot(walkX - s.x, walkZ - s.z) <= 6;
    if (s.near && !near) {
      const ids = [];
      for (let j = 0; j < run.jobs.length; j++) {
        if (run.jobs[j].state === "carried") ids.push(run.jobs[j].id);
      }
      if (ids.length >= 2 && !run.openRun) run.openRun = { ids: ids };
    }
    s.near = near;
  }
}

function runPerson(job) {
  if (job.keeper) return;
  if (job.fig || job.state !== "carried" && job.state !== "dropped") return;
  if (!job.roof && runInClosedShop(job.x, job.z)) return;
  const here = Math.hypot(walkX - job.x, walkZ - job.z);
  const targetDeck = job.roof ? roofJobDeck(job) : null;
  const onDeck = !!(job.roof && roofStay && roofSameCluster(roofStay.deck, targetDeck));
  const foot = job.roof ? job.y : __bus.groundFootAt(job.x, job.z);
  const viewed = here <= RECEIVER_VIEW_MAX && __bus.figureSpawnInView(job.x, foot + 0.85, job.z, here);
  if (!walkMode || (here > __bus.NPC_AWAY && !onDeck && !viewed)) return;
  const wear = __bus.wearCopy(__bus.studioPick(__bus.STUDIO_STREET, job.id), { gait: "walk", role: null, prop: null });
  if (job.sit && (wear.hair === "bob" || wear.hair === "bun")) wear.skirt = false;
  const fig = __bus.makeCitizen(wear);
  const rig = fig.userData.rig;
  if (fig.studio) {
    fig.studio.showProps = false;
    if (fig.studio.leftProp) fig.studio.leftProp.visible = false;
    if (fig.studio.rightProp) fig.studio.rightProp.visible = false;
  }
  fig.userData = {
    errand: true, act: "gaze", stance: job.sit ? "sit" : "idle",
    offset: job.id * 0.37, bias: 1, scale: wear.scale || 1, rig: rig
  };
  if (job.sit) {
    // Seated errand receivers already display their built-in weathered Hong Kong red plastic stool (rig.stool).
    __bus.seatKeeper(rig);
  } else {
    rig.hip.position.y = __bus.THIGH_L + __bus.SHIN_L + 0.04;
  }
  fig.position.set(job.x - SHEAR_K * job.z, foot, job.z);
  fig.rotation.y = job.yaw || 0;
  __bus.city.add(fig);
  __bus.wakeFigure(fig);
  job.fig = fig;
}

// The person waiting on an order. A shopkeeper stays on their post. Anyone
// else is the figure the errand spawned at the door.
function runReceiverOf(job) {
  if (job.keeper && job.post != null) {
    for (let k = 0; k < __bus.keeperPosts.length; k++) {
      const post = __bus.keeperPosts[k];
      if (post.i !== job.post || !post.fig) continue;
      const seated = post.fig.userData && post.fig.userData.stance === "sit";
      return { fig: post.fig, home: post.rot || 0, seated: seated };
    }
    return null;
  }
  if (!job.fig) return null;
  return { fig: job.fig, home: job.yaw || 0, seated: !!job.sit };
}

// Same hexes as the slip border and the order-slider fill.
function runLevelHex(cls) {
  if (cls === "red") return 0xff3a2a;
  if (cls === "yellow") return 0xffc56a;
  return 0x3dff88;
}

function runHueHex(hue) {
  if (hue === "hot") return 0xff3a2a;
  if (hue === "warm") return 0xffc56a;
  return 0x3dff88;
}

function runGlowMat(hex) {
  const mat = new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    fog: false
  });
  mat.toneMapped = false;
  return mat;
}

function runArrowBits() {
  if (runArrowBits.geo) return runArrowBits;
  // Short enough to sit over the hair under a low shop ceiling.
  const geo = new THREE.ConeGeometry(0.2, 0.4, 5);
  geo.rotateX(Math.PI);
  geo.translate(0, 0.2, 0);
  runArrowBits.geo = geo;
  return runArrowBits;
}

function runEnsureArrow(job) {
  if (job.spot) return job.spot;
  let item = runArrowPool.pop();
  if (!item) {
    const bits = runArrowBits();
    const g = new THREE.Group();
    g.name = "receiverArrow";
    const mat = runGlowMat(runHueHex("ok"));
    const tip = new THREE.Mesh(bits.geo, mat);
    const tail = new THREE.Mesh(bits.geo, mat);
    tip.frustumCulled = false;
    tail.frustumCulled = false;
    tip.castShadow = tail.castShadow = false;
    tip.receiveShadow = tail.receiveShadow = false;
    tail.scale.setScalar(0.68);
    g.add(tip);
    g.add(tail);
    g.visible = false;
    scene.add(g);
    item = { g: g, mat: mat, tail: tail };
  } else {
    item.mat.color.setHex(runHueHex("ok"));
    item.mat.opacity = 1;
    item.g.visible = false;
  }
  job.spot = item.g;
  job.spotMat = item.mat;
  job.spotTail = item.tail;
  job.spotHue = "ok";
  job.spotPoolItem = item;
  return item.g;
}

function runParkArrow(job) {
  if (job.spot) job.spot.visible = false;
}

function runDropArrow(job) {
  if (!job || !job.spot) return;
  job.spot.visible = false;
  if (job.spotPoolItem) runArrowPool.push(job.spotPoolItem);
  job.spot = null;
  job.spotMat = null;
  job.spotTail = null;
  job.spotHue = null;
  job.spotPoolItem = null;
}

function runShowArrow(job, fig, now) {
  const g = runEnsureArrow(job);
  const head = runShowArrow.at || (runShowArrow.at = new THREE.Vector3());
  const pack = fig.studio;
  let placed = false;
  if (pack && pack.head && fig.visible) {
    pack.head.getWorldPosition(head);
    const sc = fig.scale.x || __bus.FIG_SCALE;
    if (head.distanceTo(fig.position) < 2.4) {
      head.y += 0.16 * sc;
      placed = true;
    }
  }
  if (!placed) {
    const sc = fig.scale.x || __bus.FIG_SCALE;
    head.set(fig.position.x, fig.position.y + 1.55 * sc, fig.position.z);
  }
  const bob = Math.sin(now * 3.8 + job.id * 0.7);
  g.position.set(head.x, head.y + bob * 0.07, head.z);
  g.rotation.y = now * 1.8;
  if (job.spotTail) job.spotTail.position.y = 0.3 + Math.sin(now * 3.8 + job.id * 0.7 + 1.1) * 0.06;
  const hue = runFareHue(job, now);
  if (job.spotHue !== hue && job.spotMat) {
    job.spotHue = hue;
    job.spotMat.color.setHex(runHueHex(hue));
  }
  if (job.spotMat) job.spotMat.opacity = 0.72 + (bob * 0.5 + 0.5) * 0.28;
  g.visible = true;
}

function runFaceReceiver(job, now, dt, live) {
  const who = runReceiverOf(job);
  if (!who) {
    runParkArrow(job);
    job.facing = 0;
    return;
  }
  const fig = who.fig;
  const pack = fig.studio;
  const dx = walkX - fig.position.x;
  const dz = walkZ - fig.position.z;
  const foot = roofStay ? roofStay.y : __bus.GROUND_Y;
  let close = live && Math.hypot(dx, dz) < RECEIVER_NEAR && Math.abs(foot - fig.position.y) < 2.4;
  if (!live && job.fig && job.state === "done") close = Math.hypot(dx, dz) < RECEIVER_NEAR && Math.abs(foot - fig.position.y) < 2.4;
  const step = Math.min(1, (dt || 0.016) * 4.5);
  if (!who.seated) {
    const want = close ? Math.atan2(dx, dz) : who.home;
    const turn = Math.atan2(Math.sin(want - fig.rotation.y), Math.cos(want - fig.rotation.y));
    fig.rotation.y += turn * step;
    if (pack) pack.look = 0;
  } else if (pack) {
    let yaw = 0;
    if (close) {
      const face = Math.atan2(dx, dz);
      yaw = Math.atan2(Math.sin(face - fig.rotation.y), Math.cos(face - fig.rotation.y));
      if (yaw > 1.15) yaw = 1.15;
      else if (yaw < -1.15) yaw = -1.15;
    }
    pack.look = (pack.look || 0) + (yaw - (pack.look || 0)) * step;
    pack.lookFresh = now;
  }
  if (!live && who.seated && pack && Math.abs(pack.look || 0) < 0.04) job.facing = 0;
  if (!live && !who.seated) {
    const left = Math.abs(Math.atan2(Math.sin(who.home - fig.rotation.y), Math.cos(who.home - fig.rotation.y)));
    if (left < 0.05) job.facing = 0;
  }
  const aDist = Math.hypot(dx, dz);
  const onDeck = !!(job.roof && roofStay);
  if (live && fig.visible && (aDist <= RECEIVER_VIEW_MAX || onDeck)) runShowArrow(job, fig, now);
  else if (aDist > RECEIVER_DROP_DIST && !onDeck) runDropArrow(job);
  else runParkArrow(job);
}

function runSpotReceivers(now, dt) {
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    const live = job.state === "carried" || job.state === "dropped";
    if (!walkMode) {
      runDropArrow(job);
      continue;
    }
    if (live) job.facing = 1;
    if (!live && !job.facing && !(job.state === "done" && job.fig)) {
      runParkArrow(job);
      continue;
    }
    runFaceReceiver(job, now, dt, live);
  }
}

function runHoloBits() {
  if (runHoloBits.ring) return runHoloBits;
  const ring = new THREE.TorusGeometry(0.5, 0.028, 6, 40);
  ring.rotateX(Math.PI / 2);
  const inner = new THREE.TorusGeometry(0.32, 0.014, 6, 28);
  inner.rotateX(Math.PI / 2);
  const beam = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 18, 1, true);
  beam.translate(0, 0.58, 0);
  runHoloBits.ring = ring;
  runHoloBits.inner = inner;
  runHoloBits.beam = beam;
  return runHoloBits;
}

function runEnsureHolo(shop) {
  if (shop.holo) return shop.holo;
  const cls = (shop.slip && shop.slip.class) || "green";
  const hex = runLevelHex(cls);
  let item = runHoloPool.pop();
  if (!item) {
    const bits = runHoloBits();
    const g = new THREE.Group();
    g.name = "orderHolo";
    const beam = new THREE.Mesh(bits.beam, runGlowMat(hex));
    const spin = new THREE.Group();
    const ring = new THREE.Mesh(bits.ring, runGlowMat(hex));
    const inner = new THREE.Mesh(bits.inner, runGlowMat(hex));
    const ripple = new THREE.Mesh(bits.ring, runGlowMat(hex));
    beam.material.side = THREE.DoubleSide;
    beam.material.opacity = 0.22;
    inner.material.opacity = 0.7;
    inner.position.y = 0.01;
    ripple.material.opacity = 0.45;
    ripple.position.y = 0.02;
    beam.frustumCulled = ring.frustumCulled = inner.frustumCulled = ripple.frustumCulled = false;
    beam.castShadow = ring.castShadow = inner.castShadow = ripple.castShadow = false;
    beam.receiveShadow = ring.receiveShadow = inner.receiveShadow = ripple.receiveShadow = false;
    spin.add(ring);
    spin.add(inner);
    g.add(beam);
    g.add(spin);
    g.add(ripple);
    g.visible = false;
    g.renderOrder = 3;
    scene.add(g);
    item = { g: g, beam: beam, spin: spin, ring: ring, inner: inner, ripple: ripple };
  } else {
    item.beam.material.color.setHex(hex);
    item.ring.material.color.setHex(hex);
    item.inner.material.color.setHex(hex);
    item.ripple.material.color.setHex(hex);
    item.g.visible = false;
  }
  shop.holo = item.g;
  shop.holoBeam = item.beam;
  shop.holoSpin = item.spin;
  shop.holoRing = item.ring;
  shop.holoInner = item.inner;
  shop.holoRipple = item.ripple;
  shop.holoClass = cls;
  shop.holoPoolItem = item;
  return item.g;
}

function runParkHolo(shop) {
  if (!shop || !shop.holo) return;
  shop.holo.visible = false;
  if (shop.holoPoolItem) runHoloPool.push(shop.holoPoolItem);
  shop.holo = null;
  shop.holoBeam = null;
  shop.holoSpin = null;
  shop.holoRing = null;
  shop.holoInner = null;
  shop.holoRipple = null;
  shop.holoClass = null;
  shop.holoPoolItem = null;
}

function runShowHolo(shop, now) {
  const g = runEnsureHolo(shop);
  const cls = (shop.slip && shop.slip.class) || "green";
  if (shop.holoClass !== cls) {
    shop.holoClass = cls;
    const hex = runLevelHex(cls);
    shop.holoBeam.material.color.setHex(hex);
    shop.holoRing.material.color.setHex(hex);
    shop.holoInner.material.color.setHex(hex);
    shop.holoRipple.material.color.setHex(hex);
  }
  g.position.set(shop.x - SHEAR_K * shop.z, __bus.groundFootAt(shop.x, shop.z) + 0.03, shop.z);
  const t = now + (shop.post || 0) * 0.37;
  const breath = 0.5 + 0.5 * Math.sin(t * 2.6);
  shop.holoSpin.rotation.y = t * 0.9;
  shop.holoInner.rotation.y = -t * 1.7;
  shop.holoSpin.scale.setScalar(1 + breath * 0.06);
  shop.holoRing.material.opacity = 0.78 + breath * 0.22;
  shop.holoInner.material.opacity = 0.42 + breath * 0.38;
  const dist = Math.hypot(walkX - shop.x, walkZ - shop.z);
  const close = dist < 1.15 ? 0.28 : dist < 2.4 ? 0.28 + (dist - 1.15) / 1.25 * 0.72 : 1;
  shop.holoBeam.material.opacity = (0.14 + breath * 0.1) * close;
  const rip = (t * 0.42) % 1;
  const spread = 1 + rip * 0.62;
  shop.holoRipple.scale.set(spread, 1, spread);
  shop.holoRipple.material.opacity = (1 - rip) * 0.5;
  g.visible = true;
}

function runSpotHolos(now) {
  const active = runSlipShops();
  if (!active.length) return;
  const show = walkMode && !roofStay && !run.sheet && !run.ended && !runCarrying();
  for (let i = 0; i < active.length; i++) {
    const shop = active[i];
    const limit = shop.holo ? HOLO_PARK_DIST : HOLO_SHOW_DIST;
    const dist = show ? Math.hypot(walkX - shop.x, walkZ - shop.z) : 1e9;
    if (!show || !runSlipLive(shop) || dist > limit) {
      runParkHolo(shop);
      continue;
    }
    runShowHolo(shop, now);
  }
}

function runPosePeople(now, dt) {
  __bus.refreshFigureView();
  for (let i = run.jobs.length - 1; i >= 0; i--) {
    const job = run.jobs[i];
    if (job.state === "done" && job.fig) {
      runStepOutOfShop(job);
      runHoldReceiver(job);
      if (!job.fig && !job.box && !job.spot) run.jobs.splice(i, 1);
      continue;
    }
    if (job.state !== "carried" && job.state !== "dropped") {
      runRemoveBody(job);
      if (!job.fig && !job.box && !job.spot) run.jobs.splice(i, 1);
      continue;
    }
    runStepOutOfShop(job);
    const show = walkMode;
    if (job.state === "dropped") {
      const bDist = Math.hypot(walkX - (job.dx || 0), walkZ - (job.dz || 0));
      const sameLevel = job.onRoof
        ? !!(roofStay && roofSameCluster(roofStay.deck, job.roofDeck))
        : !roofStay;
      const wantBox = show && sameLevel && bDist <= (job.box ? 46 : 40);
      if (!wantBox) {
        if (job.box) { releaseGroundProp(job.box); job.box = null; }
      } else if (!job.box) {
        const box = runGroundProp(job.item);
        const bFoot = job.dy != null ? job.dy : (job.onRoof && roofStay ? roofStay.y : __bus.groundFootAt(job.dx, job.dz));
        box.position.set(job.dx - SHEAR_K * job.dz, bFoot + (box.userData.foot || 0.14), job.dz);
        box.rotation.y = job.boxYaw || 0;
        __bus.city.add(box);
        job.box = box;
      }
    }
    if (!show) {
      if (job.fig) { __bus.disposeOwned(job.fig); job.fig = null; }
      runDropArrow(job);
      continue;
    }
    const here = Math.hypot(walkX - job.x, walkZ - job.z);
    const targetDeck = job.roof ? roofJobDeck(job) : null;
    const onDeck = !!(job.roof && roofStay && roofSameCluster(roofStay.deck, targetDeck));
    if (job.fig && !onDeck && here > RECEIVER_DROP_DIST) {
      __bus.disposeOwned(job.fig);
      job.fig = null;
      runDropArrow(job);
      continue;
    }
    runPerson(job);
    if (!job.fig) continue;
    const foot = job.roof ? job.y : __bus.groundFootAt(job.x, job.z);
    job.fig.visible = here <= __bus.NPC_AWAY || onDeck || (here <= RECEIVER_VIEW_MAX && __bus.figureRemember(job, job.x, foot + 0.85, job.z));
    if (!job.fig.visible) continue;
    const ud = job.fig.userData;
    if (job.pointUntil && now < job.pointUntil) ud.act = "point";
    else ud.act = "gaze";
    const wantWave = __bus.figurePlaying(job.x, foot + 0.85, job.z);
    job.waveMix = (job.waveMix || 0) + ((wantWave ? 1 : 0) - (job.waveMix || 0)) * Math.min(1, (dt || 0.016) * 5);
    if (job.fig.studio) job.fig.studio.wave = job.waveMix || 0;
    // Live studio rig is posed by poseStudioCast() via job.fig.studio.wave & runFaceReceiver().
    __bus.wakeFigure(job.fig);
  }
  runSpotReceivers(now, dt);
}

function runUnderAwning() {
  if (roofStay) return false;
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    if (!shops[i].awning) continue;
    if (Math.hypot(walkX - shops[i].x, walkZ - shops[i].z) < 1.4) return true;
  }
  return false;
}

function runWeather(dt) {
  if (runUnderAwning() || __bus.wxNow.rain < 0.45) return;
  const rate = roofStay ? 2.4 : 1.8;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state === "carried" && j.rain) j.dock = (j.dock || 0) + dt * rate;
  }
}

function runBodyNear() {
  function close(x, z) { return x != null && Math.hypot(walkX - x, walkZ - z) < 0.44; }
  if (roofStay) {
    for (let i = 0; i < __bus.roofVisit.length; i++) {
      const f = __bus.roofVisit[i];
      if (!f || !f.visible) continue;
      if (close(f.position.x, f.position.z)) return true;
    }
    return false;
  }
  for (let i = 0; i < __bus.walkers.length; i++) {
    const f = __bus.walkers[i];
    if (!f.visible || !f.userData || f.userData.errand) continue;
    const x = f.parent === __bus.city ? f.position.x + SHEAR_K * f.position.z : (f.userData.x != null ? f.userData.x : f.position.x);
    const z = f.userData.z != null ? f.userData.z : f.position.z;
    if (close(x, z)) return true;
  }
  for (let i = 0; i < __bus.cityFolk.length; i++) {
    const u = __bus.cityFolk[i];
    if (!u.fig || !u.fig.visible) continue;
    if (close(u.x, u.z)) return true;
  }
  if (typeof __bus.alleyHeat !== "undefined") {
    for (let i = 0; i < __bus.alleyHeat.length; i++) {
      const rec = __bus.alleyHeat[i];
      if (!rec || !rec.fig || !rec.fig.visible) continue;
      if (close(rec.x, rec.z)) return true;
    }
  }
  if (typeof __bus.gangFight !== "undefined") {
    for (let i = 0; i < __bus.gangFight.length; i++) {
      const rec = __bus.gangFight[i];
      if (!rec || !rec.fig || !rec.fig.visible) continue;
      if (close(rec.x, rec.z)) return true;
    }
  }
  return false;
}

function runDropTop(now, hard) {
  const wet = __bus.wxNow.rain >= 0.45 && !runUnderAwning();
  const chance = wet ? (hard ? 0.24 : 0.28) : (hard ? 0.08 : 0.10);
  if (Math.random() >= chance) return;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried") continue;
    const mode = j.drop || "keep";
    if (mode === "keep") {
      // Durable wrapped goods stay in hand and only lose a small time dock on collisions.
      const pen = hard ? 3 : 2;
      j.dock = (j.dock || 0) + pen;
      runNotice("bump", -pen, now);
      playRunSfx("bump");
      return;
    }
    const fragile = mode === "break";
    const pen = fragile ? (hard ? 10 : 6) : (hard ? 8 : 5);
    j.dock = (j.dock || 0) + pen;
    runNotice("bump", -pen, now);
    playRunSfx("bump", { mode: mode, dropped: !!hard, hit: !hard, wet: __bus.wxNow.rain > 0.15, roof: !!roofStay });
    if (hard) {
      // Spillable ("spill") or fragile ("break") cargo drops onto the ground/deck on a hard stop.
      j.state = "dropped";
      j.dx = walkX;
      j.dz = walkZ;
      j.onRoof = !!roofStay;
      j.roofDeck = roofStay ? roofStay.deck : null;
      j.roofDoor = roofStay ? roofStay.door : null;
      const box = runGroundProp(j.item);
      const foot = roofStay ? roofStay.y : __bus.groundFootAt(walkX, walkZ);
      j.dy = foot;
      j.boxYaw = (run.riderFace || 0) + 0.35;
      box.position.set(walkX - SHEAR_K * walkZ, foot + (box.userData.foot || 0.14), walkZ);
      box.rotation.y = j.boxYaw;
      __bus.city.add(box);
      j.box = box;
    }
    return;
  }
}

function runBumps(now) {
  const fast = run.speed > 3;
  if (!run.day || !walkMode) {
    if (fast) { run.wasFast = true; run.fastAt = now; }
    else run.wasFast = false;
    return;
  }
  const wet = __bus.wxNow.rain >= 0.45 && !runUnderAwning();
  const near = run.speed > (wet ? 1.65 : 2) && runBodyNear();
  const hard = run.wasFast && run.speed < 0.25 && (now - run.fastAt) < (wet ? 0.22 : 0.15);
  if (fast) { run.wasFast = true; run.fastAt = now; }
  else if (run.speed >= 0.25) run.wasFast = false;
  if (now < run.dropCool || (!near && !hard)) return;
  run.dropCool = now + (wet ? 2.0 : 3);
  runDropTop(now, hard || (near && run.speed > (wet ? 2.1 : 2.6)));
}

function runWindows(now) {
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried" && j.state !== "dropped") continue;
    if (runFareLeft(j, now) <= 0) runFail(j);
  }
}

function runJobById(id) {
  for (let i = 0; i < run.jobs.length; i++) if (run.jobs[i].id === id) return run.jobs[i];
  return null;
}

function runSettle(now) {
  if (run.sheet || !run.day) return;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state === "carried" || j.state === "dropped") runFail(j, true);
  }
  playRunSfx("shiftEnd", run.earned);
  walkHeld.clear();
  releaseStick();
  lookDrag = null;
  run.speed = 0;
  run.wasFast = false;
  run.strideAmp = 0;
  if (walkMode) runPlaceRider(0, false, 0);
  run.shift = 0;
  run.day = false;
  run.survivedAt = now;
  run.sheet = true;
  runPaint();
  requestAnimationFrame(function () {
    const closeBtn = document.getElementById("run-sheet-close");
    if (closeBtn && !closeBtn.hidden) closeBtn.focus();
  });
}

// The mouth faces the alley. A point behind the bay, through the back wall,
// is the opposite way. The counter radius used to reach that side.
function runShopOut(shop) {
  const yaw = shop.yaw || 0;
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

function runShopSight(x0, z0, x1, z1, pad, staticOnly) {
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const p = pad == null ? 0 : pad;
  const opts = staticOnly
    ? { pad: p, bodies: false, clutter: false, sleepers: false }
    : { pad: p, bodies: false };
  const n = Math.max(2, Math.ceil(dist / 0.28));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (walkBlocked(x0 + dx * t, z0 + dz * t, opts)) return false;
  }
  return true;
}

function runAtEntrance(x, z, ox, oz) {
  const along = (walkX - x) * ox + (walkZ - z) * oz;
  if (along < -0.45) return false;
  return runShopSight(walkX, walkZ, x, z);
}

function runAtShopFront(shop) {
  if (!shop) return false;
  const yaw = shop.yaw || 0;
  return runAtEntrance(shop.x, shop.z, Math.sin(yaw), Math.cos(yaw));
}

function runNearSlip() {
  if (run.ended || roofStay) return null;
  let best = null, bestD2 = 2.2 * 2.2;
  const shops = runSlipShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (!runSlipLive(s)) continue;
    const dx = walkX - s.x, dz = walkZ - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= bestD2) continue;
    if (!runAtShopFront(s)) continue;
    bestD2 = d2;
    best = s.slip;
  }
  return best;
}

function runNearJob() {
  if (roofStay) {
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (j.state !== "carried" || !j.roof) continue;
      if (!roofOnDeck(roofJobDeck(j), j.door >= 0 ? roofDoors[j.door] : null)) continue;
      if (Math.hypot(walkX - j.x, walkZ - j.z) < 1.55 && runRoofSight(walkX, walkZ, j.x, j.z, roofStay.deck)) return j;
    }
    return null;
  }
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried" || j.roof) continue;
    const lim = j.keeper ? 1.85 : 1.55;
    if (Math.hypot(walkX - j.x, walkZ - j.z) >= lim) continue;
    if (!runShopSight(walkX, walkZ, j.x, j.z)) continue;
    return j;
  }
  return null;
}

function runNearDrop() {
  let best = null, bestD = 1.15;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "dropped") continue;
    if (j.onRoof) {
      if (!roofOnDeck(j.roofDeck, j.roofDoor)) continue;
    } else if (roofStay) continue;
    const d = Math.hypot(walkX - j.dx, walkZ - j.dz);
    if (d < bestD) { bestD = d; best = j; }
  }
  return best;
}

function runPoint(now) {
  let best = null, bestD = 8;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried") continue;
    if (j.roof && !roofOnDeck(roofJobDeck(j), j.door >= 0 ? roofDoors[j.door] : null)) continue;
    if (!j.roof && roofStay) continue;
    const d = Math.hypot(walkX - j.x, walkZ - j.z);
    if (d < bestD) { bestD = d; best = j; }
  }
  if (!best || bestD < 1.3) return;
  best.pointUntil = now + 1.5;
}

function runLift(job) {
  job.state = "carried";
  if (job.box) { releaseGroundProp(job.box); job.box = null; }
  playRunSfx("pickup", "lift");
}

// The one action in reach. Take, give, and lift each keep their range, and
// the nearest of those wins so two prompts never show at once.
function runPromptTarget() {
  if (!walkMode || run.ended || run.sheet) return null;
  let best = null;
  function consider(kind, d, x, y, z, job, shop) {
    if (best && d >= best.d) return;
    best = { kind: kind, d: d, x: x, y: y, z: z, job: job || null, shop: shop || null };
  }
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state !== "dropped") continue;
    if (j.onRoof) {
      if (!roofOnDeck(j.roofDeck, j.roofDoor)) continue;
    } else if (roofStay) continue;
    const d = Math.hypot(walkX - j.dx, walkZ - j.dz);
    if (d >= 1.15) continue;
    const foot = j.onRoof && roofStay ? roofStay.y : __bus.GROUND_Y;
    const py = j.box ? j.box.position.y + 0.12 : foot + 0.28;
    consider("lift", d, j.dx, py, j.dz, j, null);
  }
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state !== "carried") continue;
    if (roofStay) {
      if (!j.roof || !roofOnDeck(roofJobDeck(j), j.door >= 0 ? roofDoors[j.door] : null)) continue;
      const d = Math.hypot(walkX - j.x, walkZ - j.z);
      if (d >= 1.55) continue;
      if (!runRoofSight(walkX, walkZ, j.x, j.z, roofStay.deck)) continue;
      consider("give", d, j.x, j.y + (j.sit ? 0.78 : __bus.WALK_EYE * 0.62), j.z, j, null);
      continue;
    }
    if (j.roof) continue;
    const mouthD = Math.hypot(walkX - j.x, walkZ - j.z);
    if (j.keeper && j.post != null) {
      const post = __bus.keeperByShopPost.get(j.post) || null;
      const kx = post ? post.x : j.x;
      const kz = post ? post.z : j.z;
      const kd = Math.hypot(walkX - kx, walkZ - kz);
      if (mouthD >= 1.85 && kd >= 2.15) continue;
      if (!runShopSight(walkX, walkZ, j.x, j.z)) continue;
      const foot = post ? post.y : __bus.groundFootAt(j.x, j.z);
      const sit = !!(post && post.stance === "sit");
      consider("give", Math.min(mouthD, kd), kx, foot + (sit ? 0.78 : __bus.WALK_EYE * 0.62), kz, j, null);
      continue;
    }
    if (mouthD >= 1.55) continue;
    if (!runShopSight(walkX, walkZ, j.x, j.z)) continue;
    const foot = __bus.groundFootAt(j.x, j.z);
    consider("give", mouthD, j.x, foot + (j.sit ? 0.78 : __bus.WALK_EYE * 0.62), j.z, j, null);
  }
  const shop = !runCarrying() ? runNearOrderShop() : null;
  if (shop && shop.slip) {
    const post = runKeeperPost(shop);
    const kx = post ? post.x : shop.x;
    const kz = post ? post.z : shop.z;
    const kd = Math.hypot(walkX - kx, walkZ - kz);
    const cd = Math.hypot(walkX - shop.x, walkZ - shop.z);
    const atKeeper = post && kd <= cd + 0.8;
    const x = atKeeper ? kx : shop.x;
    const z = atKeeper ? kz : shop.z;
    const foot = atKeeper ? post.y : __bus.GROUND_Y;
    const sit = atKeeper && post.stance === "sit";
    consider("take", Math.hypot(walkX - x, walkZ - z), x, foot + (sit ? 0.78 : __bus.WALK_EYE * 0.62), z, null, shop);
  }
  return best;
}

function getHudObstacleRects(nowMs) {
  const c = getHudObstacleRects.cache || (getHudObstacleRects.cache = { gen: -1, mask: -1, sig: "", at: 0, els: null, rects: [], pool: [] });
  if (!c.els) {
    const els = [];
    const head = document.querySelector("header.panel");
    if (head) els.push(head);
    const ids = ["walk-stick", "run-clock", "run-arrows", "run-fx", "wx-purse", "run-cash", "tools", "run-order", "run-board", "wx-loc", "minimap", "run-prompt", "roof-go"];
    for (let i = 0; i < ids.length; i++) {
      const el = document.getElementById(ids[i]);
      if (el) els.push(el);
    }
    c.els = els;
  }
  let mask = 0;
  for (let i = 0; i < c.els.length; i++) {
    if (!c.els[i].hidden) mask |= (1 << i);
  }
  const sig = (typeof runPaint === "function" ? ((runPaint.hub || "") + "|" + (runPaint.locSig || "") + "|" + (runPaint.purseSig || "")) : "");
  if (c.gen !== hudLayoutGen || c.mask !== mask || c.sig !== sig || nowMs - c.at > 1500) {
    c.gen = hudLayoutGen;
    c.mask = mask;
    c.sig = sig;
    c.at = nowMs;
    let n = 0;
    for (let i = 0; i < c.els.length; i++) {
      const el = c.els[i];
      if (el.hidden) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      let slot = c.pool[n];
      if (!slot) slot = c.pool[n] = { el: null, left: 0, top: 0, right: 0, bottom: 0 };
      slot.el = el;
      slot.left = r.left;
      slot.top = r.top;
      slot.right = r.right;
      slot.bottom = r.bottom;
      c.rects[n++] = slot;
    }
    c.rects.length = n;
  }
  return c.rects;
}

function placeFloatingPrompt(btn, x, y, z, span) {
  __bus.refreshFigureView();
  const v = placeFloatingPrompt.v || (placeFloatingPrompt.v = new THREE.Vector3());
  const inv = camera.matrixWorldInverse.elements;
  const cz = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
  v.set(x, y, z);
  v.project(camera);
  const facing = cz < 0 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15;
  if (!facing) return false;
  const right = camera.matrixWorld.elements;
  const box = canvasRectCache;
  function pin(sign) {
    v.set(x + right[0] * span * sign, y, z + right[2] * span * sign);
    v.project(camera);
    return {
      x: box.left + (v.x * 0.5 + 0.5) * box.width,
      y: box.top + (-v.y * 0.5 + 0.5) * box.height
    };
  }
  const dimSig = hudLayoutGen + "|" + btn.className + "|" + (btn.getAttribute("aria-label") || "");
  if (!btn._dim || btn._dim.sig !== dimSig) {
    btn._dim = {
      sig: dimSig,
      w: Math.max(42, btn.offsetWidth || 0),
      h: Math.max(42, btn.offsetHeight || 0)
    };
  }
  const w = btn._dim.w;
  const h = btn._dim.h;
  const halfW = w * 0.5, halfH = h * 0.5;
  const ub = uiBounds();
  const minX = ub.left + ub.padL + halfW;
  const maxX = ub.right - ub.padR - halfW;
  const minY = ub.top + ub.padT + halfH;
  const maxY = ub.bottom - ub.padB - halfH;
  function clampPt(pt) {
    return {
      x: Math.max(minX, Math.min(maxX, pt.x)),
      y: Math.max(minY, Math.min(maxY, pt.y))
    };
  }
  const rects = getHudObstacleRects(performance.now());
  function hits(pt) {
    const l = pt.x - halfW, r = pt.x + halfW, t = pt.y - halfH, b = pt.y + halfH;
    for (let i = 0; i < rects.length; i++) {
      const o = rects[i];
      if (o.el === btn || o.el.hidden) continue;
      if (l < o.right && r > o.left && t < o.bottom && b > o.top) return o;
    }
    return null;
  }
  // Beside the entrance, on the side that misses the HUD. If that point is
  // behind a panel, pick the nearest clamped edge that clears other HUD elements.
  let p = clampPt(pin(1));
  if (hits(p)) {
    const other = clampPt(pin(-1));
    if (!hits(other)) p = other;
  }
  for (let pass = 0; pass < 4; pass++) {
    const hit = hits(p);
    if (!hit) break;
    const gap = 8;
    const options = [
      clampPt({ x: hit.left - halfW - gap, y: p.y }),
      clampPt({ x: hit.right + halfW + gap, y: p.y }),
      clampPt({ x: p.x, y: hit.top - halfH - gap }),
      clampPt({ x: p.x, y: hit.bottom + halfH + gap })
    ];
    let best = options[0], bestScore = Infinity;
    for (let i = 0; i < options.length; i++) {
      const cand = options[i];
      const dx = cand.x - p.x, dy = cand.y - p.y;
      const score = dx * dx + dy * dy + (hits(cand) ? 1e6 : 0);
      if (score < bestScore) { bestScore = score; best = cand; }
    }
    p = best;
  }
  p = clampPt(p);
  const rx = Math.round(p.x), ry = Math.round(p.y);
  if (btn._lastX !== rx || btn._lastY !== ry) {
    btn._lastX = rx;
    btn._lastY = ry;
    btn.style.left = rx + "px";
    btn.style.top = ry + "px";
    if (btn.style.bottom) btn.style.bottom = "";
  }
  return true;
}

function runPlacePrompt(target) {
  const btn = document.getElementById("run-prompt");
  if (!btn) return;
  if (!target) {
    if (!btn.hidden || btn.classList.contains("on")) {
      btn.hidden = true;
      btn.classList.remove("on", "take", "give", "lift", "green", "yellow", "red");
      btn._lastX = btn._lastY = null;
    }
    return;
  }
  const word = runText(target.kind);
  const lblEl = btn.querySelector(".prompt-label");
  if (lblEl && lblEl.textContent !== word) lblEl.textContent = word;
  if (btn.getAttribute("aria-label") !== word) btn.setAttribute("aria-label", word);
  btn.classList.add("on");
  btn.classList.toggle("take", target.kind === "take");
  btn.classList.toggle("give", target.kind === "give");
  btn.classList.toggle("lift", target.kind === "lift");
  const wantCls = (target.kind === "take" && target.shop && target.shop.slip) ? (target.shop.slip.class || "green") : "";
  btn.classList.toggle("green", wantCls === "green");
  btn.classList.toggle("yellow", wantCls === "yellow");
  btn.classList.toggle("red", wantCls === "red");
  btn.disabled = false;
  btn.hidden = false;
  const span = target.kind === "lift" ? 0.32 : 0.5;
  if (!placeFloatingPrompt(btn, target.x, target.y, target.z, span)) {
    btn.hidden = true;
    btn.classList.remove("on", "take", "give", "lift", "green", "yellow", "red");
  }
}

function runUse() {
  const now = performance.now() * 0.001;
  if (run.sheet) {
    run.sheet = false;
    if (!run.ended) runOpenDay(now, true);
    else { runForgetJobs(); run.runs = []; run.openRun = null; }
    runPaint();
    return;
  }
  if (!walkMode || run.ended || runPaused()) return;
  const target = runPromptTarget();
  if (target && target.kind === "lift") { runLift(target.job); runPaint(); return; }
  if (target && target.kind === "give") { runDeliver(target.job, now); runPaint(); return; }
  if (target && target.kind === "take" && target.shop && target.shop.slip) {
    runTake(target.shop.slip, now);
    runPaint();
    return;
  }
  if (!roofStay && roofOffer && !walkGlide) {
    enterRoof(roofOffer);
    syncRoofButton();
    return;
  }
  runPoint(now);
}

function runLine(job) {
  const word = runShopName(job.kind);
  const item = runItemName(job.item);
  return word + " · " + item;
}

function runSub(job) {
  return runDestLine(job);
}

function runNearOrderShop() {
  if (!walkMode || roofStay || run.ended || run.sheet) return null;
  const ready = runNearSlip();
  if (ready && ready.shop) return ready.shop;
  let best = null, bestD2 = 4.2 * 4.2;
  const shops = runSlipShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (!runSlipLive(s)) continue;
    const post = runKeeperPost(s);
    const x = post ? post.x : s.x;
    const z = post ? post.z : s.z;
    const dx = walkX - x, dz = walkZ - z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= bestD2) continue;
    if (!runAtShopFront(s)) continue;
    bestD2 = d2;
    best = s;
  }
  return best;
}

function runPaint() {
  const board = document.getElementById("run-board");
  const purse = document.getElementById("wx-purse");
  const locEl = document.getElementById("wx-loc");
  const roofTag = document.getElementById("wx-roof-tag");
  const streetEl = document.getElementById("wx-street");
  const clock = document.getElementById("run-clock");
  const list = document.getElementById("run-slips");
  const near = document.getElementById("run-near");
  const sheetLayer = document.getElementById("run-sheet-layer");
  const sheet = document.getElementById("run-sheet");
  if (!board) return;
  const show = walkMode;
  const now = performance.now() * 0.001;
  let purseTxt = "";
  if (purse) {
    const purseVal = document.getElementById("wx-purse-val") || purse;
    purse.hidden = !show;
    purse.classList.toggle("empty", !show);
    if (!show) {
      if (purseVal.textContent) purseVal.textContent = "";
      purse.classList.remove("up", "down");
    }
    else {
      const n = run.purse;
      purseTxt = n < 0 ? "−$" + (-n) : "$" + n;
      if (purseVal.textContent !== purseTxt) purseVal.textContent = purseTxt;
      const cashOn = run.cashFlash > now;
      const cashMark = cashOn ? (run.cashDown ? "down" : "up") : "";
      if (purse.dataset.flash !== cashMark + run.cashFlash) {
        purse.dataset.flash = cashMark + run.cashFlash;
        purse.classList.remove("up", "down");
        if (cashMark) {
          void purse.offsetWidth;
          purse.classList.add(cashMark);
        }
      }
    }
  }
  if (clock) {
    const clockVal = document.getElementById("run-clock-val") || clock;
    const on = show && (run.day || run.sheet);
    clock.hidden = !on;
    let clockTxt = "";
    if (on) {
      clockTxt = runClockText(run.shift);
      if (clockVal.textContent !== clockTxt) clockVal.textContent = clockTxt;
      const timeOn = run.timeFlash > now;
      const left = run.shift;
      const pct = SHIFT_SECS > 0 ? (left / SHIFT_SECS) : 0;
      const isLate = !timeOn && left < 10;
      const isLow = !timeOn && (pct < 0.2 || left < 10);
      const isMid = !timeOn && !isLow && pct <= 0.5;
      clock.classList.toggle("bonus", timeOn);
      clock.classList.toggle("mid", isMid);
      clock.classList.toggle("low", isLow);
      clock.classList.toggle("late", isLate);
      const timeMark = timeOn ? "gain" : "";
      if (clock.dataset.flash !== timeMark + run.timeFlash) {
        clock.dataset.flash = timeMark + run.timeFlash;
        clock.classList.remove("gain");
        if (timeMark) {
          void clock.offsetWidth;
          clock.classList.add("gain");
        }
      }
    } else clock.classList.remove("bonus", "gain", "mid", "low", "late", "warn");
    const clockFitSig = (on ? "1" : "0") + ":" + clockTxt.length;
    if (clockFitSig !== runPaint.clockFitSig) {
      runPaint.clockFitSig = clockFitSig;
      if (on) fitRunClock();
    }
    let locTxt = "";
    if (locEl) {
      locEl.hidden = !show;
      if (show) {
        const curStreet = runCurrentStreet();
        const roofTxt = roofStay ? runText("roof") : "";
        if (roofTag) {
          roofTag.hidden = !roofStay;
          if (roofStay && roofTag.textContent !== roofTxt) roofTag.textContent = roofTxt;
        }
        if (streetEl && streetEl.textContent !== curStreet) streetEl.textContent = curStreet;
        locTxt = roofTxt + "|" + curStreet;
      }
    }
    const locSig = (show ? "1" : "0") + ":" + locTxt;
    if (locSig !== runPaint.locSig) {
      runPaint.locSig = locSig;
      fitMapLoc();
    }
    const purseSig = (on ? "1" : "0") + ":" + purseTxt;
    if (purseSig !== runPaint.purseSig) {
      runPaint.purseSig = purseSig;
      fitPurseRoom();
    }
  }
  runSyncFx(now);
  let activeSlipCount = 0;
  if (list) {
    const active = [];
    let listSig = lang;
    const destLabel = runText("dest") + ":";
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (j.state !== "carried" && j.state !== "dropped") continue;
      const where = j.state === "dropped" ? runText("ground") : runSub(j);
      active.push({ j: j, label: destLabel, where: where });
      listSig += "|" + j.id + ":" + j.state + ":" + destLabel + ":" + where;
    }
    activeSlipCount = active.length;
    if (listSig !== runPaint.listSig) {
      runPaint.listSig = listSig;
      let html = "";
      for (let i = 0; i < active.length; i++) {
        const item = active[i];
        const hue = runFareHue(item.j, now);
        const u = Math.max(0, Math.min(1, runFareLeft(item.j, now) / item.j.window));
        html += "<div class='run-slip' data-job='" + item.j.id + "'>" +
          "<div class='run-fit-line'><span>" + runEsc(item.label) + "</span></div>" +
          "<div class='run-fit-line'><b>" + runEsc(item.where) + "</b></div>" +
          "<i class='" + hue + "'><em style='width:" + (u * 100).toFixed(1) + "%'></em></i></div>";
      }
      list.innerHTML = html;
    } else if (active.length) {
      for (let i = 0; i < active.length; i++) {
        const row = list.children[i];
        if (!row) continue;
        const bar = row.querySelector("i");
        const fill = bar && bar.firstElementChild;
        const hue = runFareHue(active[i].j, now);
        if (bar && bar.className !== hue) bar.className = hue;
        if (fill) {
          const u = Math.max(0, Math.min(1, runFareLeft(active[i].j, now) / active[i].j.window));
          const pct = (u * 100).toFixed(1) + "%";
          if (fill.style.width !== pct) fill.style.width = pct;
        }
      }
    }
  }
  const prompt = show && !run.sheet ? runPromptTarget() : null;
  const orderShop = prompt && prompt.kind === "take" ? prompt.shop : null;
  if (orderShop && orderShop !== run.lastOfferShop) {
    const pNow = performance.now() * 0.001;
    if (pNow >= (run.offerPingAt || 0)) {
      playRunSfx("offer");
      run.offerPingAt = pNow + 1.2;
    }
  }
  run.lastOfferShop = orderShop;
  const nearTxt = document.getElementById("run-near-txt");
  let nearText = "";
  if (near) {
    if (run.ended) nearText = runText("ended");
    else if (show && !orderShop) {
      let far = null, farD = 1e9;
      if (run.intro < 3) {
        const shops = runSlipShops();
        for (let i = 0; i < shops.length; i++) {
          const s = shops[i];
          if (!runSlipLive(s)) continue;
          const d = Math.hypot(walkX - s.x, walkZ - s.z);
          if (d < farD) { farD = d; far = s; }
        }
      }
      const fullShop = runCarrying() ? runNearOrderShop() : null;
      if (fullShop && fullShop.slip) nearText = runText("full");
      else if (far && farD >= 6) nearText = runText("first") + " · " + runShopName(far.kind) + " · " + runStreet(far.street);
      else if (!run.day && !runAnyOrderOpen()) nearText = runText("shut");
    }
    if (nearTxt) {
      if (nearTxt.textContent !== nearText) nearTxt.textContent = nearText;
    } else if (near.textContent !== nearText) {
      near.textContent = nearText;
    }
    near.hidden = !nearText;
  }
  const slipOn = activeSlipCount > 0;
  const nearOn = !!nearText;
  board.hidden = !show || (!slipOn && !nearOn);
  const order = document.getElementById("run-order");
  let orderSig = "";
  if (order) {
    order.hidden = !orderShop;
    const wantOrderCls = (orderShop && orderShop.slip) ? (orderShop.slip.class || "green") : "";
    order.classList.toggle("green", wantOrderCls === "green");
    order.classList.toggle("yellow", wantOrderCls === "yellow");
    order.classList.toggle("red", wantOrderCls === "red");
    if (orderShop && orderShop.slip) {
      const slip = orderShop.slip;
      const title = document.getElementById("run-order-title");
      const thing = document.getElementById("run-order-item");
      const where = document.getElementById("run-order-where");
      const note = document.getElementById("run-order-note");
      const tTxt = runText(slip.class || "green") + " · " + runShopName(orderShop.kind);
      const iTxt = runItemName(slip.item);
      const wTxt = runDestLine(slip.dest);
      const nTxt = "$" + (slip.base || FARE_BASE.green) + " + " + (lang === "zh" ? "剩低秒數" : lang === "ja" ? "残り秒" : "seconds left");
      if (title && title.textContent !== tTxt) title.textContent = tTxt;
      if (thing && thing.textContent !== iTxt) thing.textContent = iTxt;
      if (where && where.textContent !== wTxt) where.textContent = wTxt;
      if (note && note.textContent !== nTxt) note.textContent = nTxt;
      orderSig = tTxt + "|" + iTxt + "|" + wTxt + "|" + nTxt;
    }
  }
  runPlacePrompt(prompt);
  if (sheetLayer && sheetLayer.hidden !== !run.sheet) {
    sheetLayer.hidden = !run.sheet;
    syncModalBody();
  }
  if (sheet) {
    sheet.hidden = !run.sheet;
    if (run.sheet) {
      const h = document.getElementById("run-sheet-title");
      const timeL = document.getElementById("run-sheet-time-label");
      const doneL = document.getElementById("run-sheet-done-label");
      const earnL = document.getElementById("run-sheet-earn-label");
      const time = document.getElementById("run-sheet-time");
      const doneEl = document.getElementById("run-sheet-done");
      const earn = document.getElementById("run-sheet-earn");
      const logEl = document.getElementById("run-sheet-log");
      const c = document.getElementById("run-sheet-close");
      const m = document.getElementById("run-sheet-menu");
      const log = run.log || [];
      let doneCnt = 0;
      for (let i = 0; i < log.length; i++) if (log[i].status === "done") doneCnt++;
      const netCash = run.purse || 0;
      if (h) h.textContent = runText("over");
      if (timeL) timeL.textContent = runText("survived");
      if (doneL) doneL.textContent = runText("orders");
      if (earnL) earnL.textContent = runText("earn");
      if (time) time.textContent = runSurvivedText(run.survivedAt || now);
      if (doneEl) doneEl.textContent = doneCnt + " / " + log.length;
      if (earn) {
        earn.textContent = (netCash < 0 ? "-$" + Math.abs(netCash) : "$" + netCash);
        earn.classList.toggle("neg", netCash < 0);
      }
      if (c) c.textContent = runText("close");
      if (m) m.textContent = runText("menu");
      if (logEl) {
        let rows = "";
        let sig = lang + "|" + String(netCash);
        if (!log.length) rows = "<p class='run-empty'>" + runEsc(runText("none")) + "</p>";
        for (let i = 0; i < log.length; i++) {
          const row = log[i];
          const done = row.status === "done";
          const fee = row.fee || 0;
          const shopTxt = row.kind ? runShopName(row.kind) : row.shop;
          const itemTxt = row.itemKey ? runItemName(row.itemKey) : row.item;
          const payTxt = fee > 0 ? ("+$" + fee) : fee < 0 ? ("-$" + Math.abs(fee)) : "$0";
          sig += "|" + row.id + row.status + fee;
          rows += "<div class='run-order " + (done ? "done" : "failed") + "'>" +
            "<span class='run-order-what'>" + runEsc(shopTxt) + " · " + runEsc(itemTxt) + "</span>" +
            "<span class='run-order-pay" + (fee < 0 ? " loss" : "") + "'>" + payTxt + "</span>" +
            "<span class='run-order-state'>" + runEsc(done ? runText("done") : runText("fail")) + "</span></div>";
        }
        if (logEl.dataset.sig !== sig) {
          logEl.dataset.sig = sig;
          logEl.innerHTML = rows;
        }
      }
    }
  }
  const hint = document.getElementById("hint");
  if (hint && run.day && walkMode && !run.sheet) hint.textContent = runText("hint");
  const cardsSig =
    (board.hidden ? "0" : "1") + "|" +
    (runPaint.listSig || "") + "|" +
    nearText + "|" +
    (order && !order.hidden ? orderSig : "");
  const hubSig =
    (clock && !clock.hidden ? "1" : "0") +
    (board.hidden ? "0" : "1") +
    (order && !order.hidden ? "1" : "0") +
    ":" + (list ? list.children.length : 0) +
    ":" + nearText.length;
  if (hubSig !== runPaint.hub) {
    runPaint.hub = hubSig;
    runPaint.cardsSig = cardsSig;
    fitRunHub();
  } else if (cardsSig !== runPaint.cardsSig) {
    runPaint.cardsSig = cardsSig;
    fitRunCards();
  }
}

function runKeeperPost(shop) {
  if (shop.keeper) return shop.keeper;
  if (shop.keeperMiss) return null;
  const hit = __bus.keeperByShopPost.get(shop.post) || null;
  if (hit) {
    shop.keeper = hit;
    return hit;
  }
  shop.keeperMiss = true;
  return null;
}

// A shop with a slip, or a person waiting for one, raises a hand while the
// runner is close. The pose itself leaves the legs alone.
function runWaves() {
  if (run.waving) {
    for (let i = 0; i < run.waving.length; i++) run.waving[i].playerWave = false;
    run.waving.length = 0;
  } else run.waving = [];
  if (!walkMode || roofStay || run.sheet || run.ended) return;
  const active = runSlipShops();
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    if (!runSlipLive(s)) continue;
    const post = runKeeperPost(s);
    if (!post) continue;
    if (Math.hypot(walkX - post.x, walkZ - post.z) > 4.2) continue;
    post.playerWave = true;
    run.waving.push(post);
  }
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (!j.keeper || j.post == null || j.state !== "carried") continue;
    const post = __bus.keeperByShopPost.get(j.post) || null;
    // Allow after-hours delivery recipients kept spawned by runIsKeeperJobPost() to wave for handoff.
    if (!post || (!__bus.shopOpenNow(post.kind) && !__bus.runIsKeeperJobPost(post.i)) || Math.hypot(walkX - post.x, walkZ - post.z) > 4.2) continue;
    post.playerWave = true;
    run.waving.push(post);
  }
}

function runPaused() {
  if (document.hidden || glContextLost) return true;
  const s = document.getElementById("settings-layer");
  if (s && !s.hidden) return true;
  const l = document.getElementById("legend-layer");
  if (l && !l.hidden) return true;
  const o = document.getElementById("onboard-layer");
  if (o && !o.hidden) return true;
  return false;
}

function runShiftClocks(delta) {
  if (!(delta > 0)) return;
  if (run.t0 != null) run.t0 += delta;
  if (run.survivedAt != null) run.survivedAt += delta;
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    if (jobs[i].state === "carried" || jobs[i].state === "dropped") jobs[i].t0 += delta;
  }
  const notes = run.notices || [];
  for (let i = 0; i < notes.length; i++) notes[i].t0 += delta;
}

function runWarmNavGrid(rowBudget) {
  if (runNav.baked) return true;
  const W = runNav.w, H = runNav.h, N = W * H, step = runNav.step;
  if (!runNav.grid) {
    runNav.grid = new Uint8Array(N);
    runNav.gScore = new Float32Array(N);
    runNav.parent = new Int32Array(N);
    runNav.stamp = new Int32Array(N);
    runNav.bakeRow = 0;
  }
  const g = runNav.grid;
  // Bake permanent architecture at 0.5 m resolution with player radius WALK_R so
  // narrow 1.0–1.4 m alleys stay continuous without freezing transient clutter/sleepers.
  const opts = { pad: WALK_R, bodies: false, clutter: false, sleepers: false };
  const endRow = rowBudget > 0 ? Math.min(H, runNav.bakeRow + rowBudget) : H;
  for (let iz = runNav.bakeRow; iz < endRow; iz++) {
    const wz = runNav.z0 + (iz + 0.5) * step;
    const rowOff = iz * W;
    for (let ix = 0; ix < W; ix++) {
      const wx = runNav.x0 + (ix + 0.5) * step;
      if (walkInside(wx, wz) && !walkBlocked(wx, wz, opts)) g[rowOff + ix] = 1;
    }
  }
  runNav.bakeRow = endRow;
  if (endRow >= H) runNav.baked = true;
  return !!runNav.baked;
}

function runEnsureNavGrid() {
  if (!runNav.baked) runWarmNavGrid(0);
  return runNav.grid;
}

function runSnapNavCell(x, z) {
  const g = runEnsureNavGrid();
  const W = runNav.w, H = runNav.h, step = runNav.step;
  const ix0 = Math.max(0, Math.min(W - 1, Math.floor((x - runNav.x0) / step)));
  const iz0 = Math.max(0, Math.min(H - 1, Math.floor((z - runNav.z0) / step)));
  if (g[iz0 * W + ix0]) {
    const cx = runNav.x0 + (ix0 + 0.5) * step, cz = runNav.z0 + (iz0 + 0.5) * step;
    if (runShopSight(x, z, cx, cz, WALK_R, true)) return iz0 * W + ix0;
  }
  // Sight-validated snap outward up to 3.0 m so cells never snap across tenement walls onto parallel streets.
  for (let r = 1; r <= 6; r++) {
    let best = -1, bestD2 = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = ix0 + dx, nz = iz0 + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        const idx = nz * W + nx;
        if (!g[idx]) continue;
        const cx = runNav.x0 + (nx + 0.5) * step, cz = runNav.z0 + (nz + 0.5) * step;
        if (!runShopSight(x, z, cx, cz, WALK_R, true)) continue;
        const d2 = (cx - x) * (cx - x) + (cz - z) * (cz - z);
        if (d2 < bestD2) { bestD2 = d2; best = idx; }
      }
    }
    if (best >= 0) return best;
  }
  // Tight unsighted fallback (<= 1.0 m) for points tucked into doorway frames.
  if (g[iz0 * W + ix0]) return iz0 * W + ix0;
  for (let r = 1; r <= 2; r++) {
    let best = -1, bestD2 = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = ix0 + dx, nz = iz0 + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        const idx = nz * W + nx;
        if (!g[idx]) continue;
        const cx = runNav.x0 + (nx + 0.5) * step, cz = runNav.z0 + (nz + 0.5) * step;
        const d2 = (cx - x) * (cx - x) + (cz - z) * (cz - z);
        if (d2 < bestD2) { bestD2 = d2; best = idx; }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

function runFindPath(sx, sz, tx, tz, maxPops) {
  if (runShopSight(sx, sz, tx, tz, WALK_R, true)) {
    return { pts: [{ x: sx, z: sz }, { x: tx, z: tz }], dist: Math.hypot(tx - sx, tz - sz) };
  }
  const g = runEnsureNavGrid();
  const sIdx = runSnapNavCell(sx, sz);
  const tIdx = runSnapNavCell(tx, tz);
  if (sIdx < 0 || tIdx < 0) return null;
  if (sIdx === tIdx) return { pts: [{ x: sx, z: sz }, { x: tx, z: tz }], dist: Math.hypot(tx - sx, tz - sz) };
  const W = runNav.w, H = runNav.h, step = runNav.step;
  const gScore = runNav.gScore, parent = runNav.parent, stamp = runNav.stamp;
  const id = ++runNav.runId;
  const txC = tIdx % W, tzC = (tIdx / W) | 0;
  const heapIdx = runNav.heapIdx;
  const heapF = runNav.heapF;
  heapIdx.length = 0;
  heapF.length = 0;
  heapIdx.push(sIdx);
  heapF.push(Math.hypot(txC - (sIdx % W), tzC - ((sIdx / W) | 0)) * step);
  stamp[sIdx] = id;
  gScore[sIdx] = 0;
  parent[sIdx] = -1;
  const diag = step * 1.41421356;
  const dirs = [[-1,0,step],[1,0,step],[0,-1,step],[0,1,step],[-1,-1,diag],[1,-1,diag],[-1,1,diag],[1,1,diag]];
  let found = false;
  let pops = 0;
  const popCap = maxPops > 0 ? maxPops : 48000;
  while (heapIdx.length && pops++ < popCap) {
    const cur = heapIdx[0];
    const lastI = heapIdx.pop();
    const lastF = heapF.pop();
    if (heapIdx.length) {
      heapIdx[0] = lastI;
      heapF[0] = lastF;
      let p = 0;
      const n = heapIdx.length;
      while (true) {
        let l = p * 2 + 1, r = l + 1, best = p;
        if (l < n && heapF[l] < heapF[best]) best = l;
        if (r < n && heapF[r] < heapF[best]) best = r;
        if (best === p) break;
        const ti = heapIdx[p], tf = heapF[p];
        heapIdx[p] = heapIdx[best]; heapF[p] = heapF[best];
        heapIdx[best] = ti; heapF[best] = tf;
        p = best;
      }
    }
    if (cur === tIdx) { found = true; break; }
    const cx = cur % W, cz = (cur / W) | 0;
    const baseG = gScore[cur];
    for (let k = 0; k < 8; k++) {
      const dx = dirs[k][0], dz = dirs[k][1];
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const ni = nz * W + nx;
      if (!g[ni]) continue;
      if (dx && dz && (!g[cz * W + nx] || !g[nz * W + cx])) continue;
      const ng = baseG + dirs[k][2];
      if (stamp[ni] === id && ng >= gScore[ni]) continue;
      stamp[ni] = id;
      gScore[ni] = ng;
      parent[ni] = cur;
      const f = ng + Math.hypot(txC - nx, tzC - nz) * step;
      let pos = heapIdx.length;
      heapIdx.push(ni);
      heapF.push(f);
      while (pos > 0) {
        const up = (pos - 1) >> 1;
        if (heapF[up] <= heapF[pos]) break;
        const ti = heapIdx[up], tf = heapF[up];
        heapIdx[up] = heapIdx[pos]; heapF[up] = heapF[pos];
        heapIdx[pos] = ti; heapF[pos] = tf;
        pos = up;
      }
    }
  }
  if (!found) return null;
  const raw = [];
  let c = tIdx;
  while (c >= 0 && raw.length < 2400) {
    raw.push({ x: runNav.x0 + ((c % W) + 0.5) * step, z: runNav.z0 + (((c / W) | 0) + 0.5) * step });
    c = parent[c];
  }
  raw.reverse();
  raw[0] = { x: sx, z: sz };
  raw[raw.length - 1] = { x: tx, z: tz };
  // String-pull straight line-of-sight runs with WALK_R clearance so paths turn only at real alley corners.
  const smooth = [raw[0]];
  let a = 0;
  while (a < raw.length - 1) {
    let best = a + 1;
    for (let b = Math.min(raw.length - 1, a + 56); b > a + 1; b--) {
      if (runShopSight(raw[a].x, raw[a].z, raw[b].x, raw[b].z, WALK_R, true)) { best = b; break; }
    }
    smooth.push(raw[best]);
    a = best;
  }
  let dist = 0;
  for (let i = 1; i < smooth.length; i++) {
    dist += Math.hypot(smooth[i].x - smooth[i - 1].x, smooth[i].z - smooth[i - 1].z);
  }
  return { pts: smooth, dist: dist };
}

// Obstacle-aware rooftop routing: runs intra-deck A* around stairheads/tanks/sheds
// and chains across linked wooden bridges via BFS.
function runRoofClusterRoute(fromDeck, targetDeck, sx, sz, tx, tz) {
  function pushDeckLeg(pts, deck, ax, az, bx, bz) {
    const leg = roofDeckPath(deck, ax, az, bx, bz);
    const seg = leg ? leg.pts : [{ x: ax, z: az }, { x: bx, z: bz }];
    for (let k = 1; k < seg.length; k++) pts.push(seg[k]);
  }
  if (!fromDeck || !targetDeck || fromDeck === targetDeck) {
    const pts = [{ x: sx, z: sz }];
    if (fromDeck) pushDeckLeg(pts, fromDeck, sx, sz, tx, tz);
    else pts.push({ x: tx, z: tz });
    return pts;
  }
  const q = [fromDeck];
  const prev = new Map();
  prev.set(fromDeck, null);
  while (q.length) {
    const cur = q.shift();
    if (cur === targetDeck) break;
    const links = cur.links || [];
    for (let i = 0; i < links.length; i++) {
      const lk = links[i];
      if (!lk.to || prev.has(lk.to)) continue;
      prev.set(lk.to, { from: cur, lk: lk });
      q.push(lk.to);
    }
  }
  if (!prev.has(targetDeck)) return [{ x: sx, z: sz }, { x: tx, z: tz }];
  const steps = [];
  let cur = targetDeck;
  while (cur && cur !== fromDeck) {
    const rec = prev.get(cur);
    if (!rec) break;
    steps.push({ deck: rec.from, lk: rec.lk });
    cur = rec.from;
  }
  steps.reverse();
  const pts = [{ x: sx, z: sz }];
  let curX = sx, curZ = sz;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    const lk = st.lk;
    const mid = (lk.span0 + lk.span1) * 0.5;
    const takeX = lk.takeX != null ? lk.takeX : (lk.axis === "x" ? lk.edge - lk.dirX * 0.52 : mid);
    const takeZ = lk.takeZ != null ? lk.takeZ : (lk.axis === "z" ? lk.edge - lk.dirZ * 0.52 : mid);
    pushDeckLeg(pts, st.deck, curX, curZ, takeX, takeZ);
    const ex = lk.axis === "x" ? lk.edge : mid;
    const ez = lk.axis === "x" ? mid : lk.edge;
    pts.push({ x: ex, z: ez });
    pts.push({ x: lk.landX, z: lk.landZ });
    curX = lk.landX;
    curZ = lk.landZ;
  }
  pushDeckLeg(pts, targetDeck, curX, curZ, tx, tz);
  return pts;
}

function runRawGoal(job) {
  function exitGoal(targetX, targetZ) {
    const ex = roofStay ? roofClusterExitDoor(roofStay.deck, targetX, targetZ) : null;
    if (!ex) return null;
    return { x: ex.upX, z: ex.upZ, ground: false, deck: ex.deck, exit: true };
  }
  if (job.state === "dropped") {
    if (job.onRoof && (job.roofDeck || job.roofDoor)) {
      const targetDeck = job.roofDeck || (job.roofDoor && job.roofDoor.deck);
      if (roofOnDeck(job.roofDeck, job.roofDoor)) return { x: job.dx, z: job.dz, ground: false, deck: targetDeck };
      if (roofStay && roofSameCluster(roofStay.deck, targetDeck)) {
        return { x: job.dx, z: job.dz, ground: false, deck: targetDeck };
      }
      const bestEntry = roofBestClusterEntry(targetDeck, walkX, walkZ) || job.roofDoor;
      const ex = exitGoal(bestEntry ? bestEntry.x : job.dx, bestEntry ? bestEntry.z : job.dz);
      if (ex) return ex;
      if (bestEntry) return { x: bestEntry.x, z: bestEntry.z, ground: true };
    }
    const ex = exitGoal(job.dx, job.dz);
    if (ex) return ex;
    return { x: job.dx, z: job.dz, ground: !job.onRoof };
  }
  if (job.roof) {
    const targetDeck = roofJobDeck(job);
    const fallbackDoor = job.door >= 0 ? roofDoors[job.door] : null;
    if (roofStay && roofSameCluster(roofStay.deck, targetDeck)) {
      return { x: job.x, z: job.z, ground: false, deck: targetDeck };
    }
    const entry = roofBestClusterEntry(targetDeck, walkX, walkZ) || fallbackDoor;
    const ex = exitGoal(entry ? entry.x : job.x, entry ? entry.z : job.z);
    if (ex) return ex;
    if (entry) return { x: entry.x, z: entry.z, ground: true };
  }
  const ex = exitGoal(job.x, job.z);
  if (ex) return ex;
  return { x: job.x, z: job.z, ground: !job.roof };
}

function runJobRoute(job) {
  const fId = (typeof tick === "function" && tick.frame) ? tick.frame : 0;
  if (fId > 0 && job._fRouteFrame === fId && job._fRouteX === walkX && job._fRouteZ === walkZ && job._fRouteRoof === roofStay && job._fRouteState === job.state && job._fRoutePts) {
    return job._fRoutePts;
  }
  const goal = runRawGoal(job);
  let outPts;
  if (roofStay) {
    const fromDeck = roofStay.deck;
    const toDeck = goal.deck || fromDeck;
    const rr = job._roofRoute;
    const needRoof = !rr || !rr.pts || rr.pts.length < 2
      || rr.fromDeck !== fromDeck || rr.toDeck !== toDeck
      || Math.hypot(rr.gx - goal.x, rr.gz - goal.z) > 0.35
      || Math.hypot(rr.sx - walkX, rr.sz - walkZ) > 0.9;
    if (needRoof) {
      job._roofRoute = {
        fromDeck: fromDeck, toDeck: toDeck,
        sx: walkX, sz: walkZ, gx: goal.x, gz: goal.z,
        pts: runRoofClusterRoute(fromDeck, toDeck, walkX, walkZ, goal.x, goal.z)
      };
    }
    outPts = job._roofRoute.pts;
  } else if (!goal.ground) {
    outPts = [{ x: walkX, z: walkZ }, { x: goal.x, z: goal.z }];
  } else {
    const r = job._route;
    const moveLim = (r && r.failed) ? 5.5 : 1.8;
    const need = !r || !r.pts || r.pts.length < 2
      || Math.hypot(r.gx - goal.x, r.gz - goal.z) > 0.6
      || Math.hypot(r.sx - walkX, r.sz - walkZ) > moveLim;
    if (need) {
      const solved = runFindPath(walkX, walkZ, goal.x, goal.z);
      job._route = {
        sx: walkX, sz: walkZ, gx: goal.x, gz: goal.z,
        failed: !solved,
        pts: solved ? solved.pts : [{ x: walkX, z: walkZ }, { x: goal.x, z: goal.z }]
      };
    }
    outPts = job._route.pts;
  }
  if (fId > 0) {
    job._fRouteFrame = fId;
    job._fRouteX = walkX;
    job._fRouteZ = walkZ;
    job._fRouteRoof = roofStay;
    job._fRouteState = job.state;
    job._fRoutePts = outPts;
  }
  return outPts;
}

function runClosestRouteSeg(pts) {
  const fId = (typeof tick === "function" && tick.frame) ? tick.frame : 0;
  if (fId > 0 && pts._segFrame === fId && pts._segX === walkX && pts._segZ === walkZ) return pts._seg;
  let bestSeg = 0, bestD2 = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i].x, az = pts[i].z;
    const bx = pts[i + 1].x, bz = pts[i + 1].z;
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((walkX - ax) * dx + (walkZ - az) * dz) / l2)) : 0;
    const px = ax + dx * t - walkX, pz = az + dz * t - walkZ;
    const d2 = px * px + pz * pz;
    if (d2 < bestD2) { bestD2 = d2; bestSeg = i; }
  }
  if (fId > 0) {
    pts._segFrame = fId;
    pts._segX = walkX;
    pts._segZ = walkZ;
    pts._seg = bestSeg;
  }
  return bestSeg;
}

// Corner-safe monotonic polyline aim: only skip an approaching corner waypoint
// when the player already has clear line-of-sight to the next waypoint (or is < 0.55 m away).
function runAim(job) {
  const pts = runJobRoute(job);
  if (pts.length <= 2) return pts[pts.length - 1];
  const bestSeg = runClosestRouteSeg(pts);
  for (let i = bestSeg + 1; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i].x - walkX, pts[i].z - walkZ);
    if (d > 1.45) return pts[i];
    if (d >= 0.55) {
      const nxt = pts[i + 1];
      const clearToNext = roofStay
        ? runRoofSight(walkX, walkZ, nxt.x, nxt.z, roofStay.deck)
        : runShopSight(walkX, walkZ, nxt.x, nxt.z, WALK_R, true);
      if (!clearToNext) return pts[i];
    }
  }
  return pts[pts.length - 1];
}

function runBearing(x, z) {
  const dx = x - walkX, dz = z - walkZ;
  const sin = Math.sin(walkYaw), cos = Math.cos(walkYaw);
  const forward = dx * -sin + dz * -cos;
  const right = dx * cos + dz * -sin;
  return Math.atan2(right, forward);
}

function runLeftLabel(sec) {
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return sec + "s";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ":" + (s < 10 ? "0" : "") + s;
}

function runRouteDist(pts) {
  if (!pts || pts.length < 2) return 0;
  const bestSeg = runClosestRouteSeg(pts);
  let dist = Math.hypot(pts[bestSeg + 1].x - walkX, pts[bestSeg + 1].z - walkZ);
  for (let i = bestSeg + 1; i < pts.length - 1; i++) {
    dist += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  }
  return dist;
}

function runEnsureArrowDomPool(root, need) {
  if (!runArrowDomPool) runArrowDomPool = [];
  const cap = Math.max(5, need || 0);
  while (runArrowDomPool.length < cap) {
    const el = document.createElement("div");
    el.className = "run-arrow";
    el.innerHTML = "<svg viewBox='0 0 24 24' aria-hidden='true'><path fill='currentColor' d='M12 2 L20 20 L12 15 L4 20 Z'/></svg><b></b>";
    el.hidden = true;
    root.appendChild(el);
    runArrowDomPool.push({
      el: el,
      svg: el.firstChild,
      distEl: el.lastChild,
      hue: "",
      ang: "",
      dist: ""
    });
  }
  return runArrowDomPool;
}

function runGuides(now) {
  const root = document.getElementById("run-arrows");
  if (!root) return;
  const show = walkMode && !run.sheet;
  const jobs = [];
  if (show) {
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (j.state === "carried" || j.state === "dropped") jobs.push(j);
    }
  }
  root.hidden = jobs.length === 0;
  const pool = runEnsureArrowDomPool(root, jobs.length);
  for (let i = 0; i < pool.length; i++) {
    const slot = pool[i];
    if (i >= jobs.length) {
      if (!slot.el.hidden) slot.el.hidden = true;
      continue;
    }
    if (slot.el.hidden) slot.el.hidden = false;
    const j = jobs[i];
    const pts = runJobRoute(j);
    const aim = runAim(j);
    const angStr = (runBearing(aim.x, aim.z) * 180 / Math.PI).toFixed(1);
    if (slot.ang !== angStr && slot.svg) {
      slot.ang = angStr;
      slot.svg.style.transform = "rotate(" + angStr + "deg)";
    }
    const hue = runFareHue(j, now);
    if (slot.hue !== hue) {
      slot.hue = hue;
      slot.el.className = "run-arrow " + hue;
    }
    const distTxt = Math.max(0, Math.round(runRouteDist(pts))) + "m";
    if (slot.dist !== distTxt && slot.distEl) {
      slot.dist = distTxt;
      slot.distEl.textContent = distTxt;
    }
  }
  const n = jobs.length;
  const sig = (root.hidden ? "0" : "1") + ":" + n;
  if (sig !== runGuides.hub) {
    runGuides.hub = sig;
    fitRunHub();
  }
}

function runPruneJobs() {
  const jobs = run.jobs;
  if (!jobs || !jobs.length) return;
  for (let i = jobs.length - 1; i >= 0; i--) {
    const j = jobs[i];
    if ((j.state === "done" || j.state === "failed") && !j.fig && !j.box && !j.spot && !j.facing) {
      jobs.splice(i, 1);
    }
  }
}

function stepRun(now, dt) {
  if (!run.shops) runShops();
  const prevNow = run.lastNow == null ? now : run.lastNow;
  run.lastNow = now;
  const rawGap = Math.max(0, now - prevNow);
  const paused = runPaused();
  if (paused) {
    runShiftClocks(rawGap);
    return;
  }
  if (rawGap > 0.25) runShiftClocks(rawGap - dt);
  if (run.day && !run.seeded && !run.sheet && walkMode) runSeed(now);
  if (run.day && !run.sheet && walkMode) {
    run.shift -= dt;
    if (run.shift <= 0) {
      runSettle(now);
    } else {
      const left = run.shift;
      const pct = SHIFT_SECS > 0 ? (left / SHIFT_SECS) : 0;
      const isLow = !(run.timeFlash > now) && (pct < 0.2 || left < 10);
      if (isLow) {
        const sec = Math.ceil(left);
        if (sec !== run.lastTickSec) {
          run.lastTickSec = sec;
          playRunSfx("tick", left < 10);
        }
      } else {
        run.lastTickSec = -1;
      }
    }
  }
  runWindows(now);
  if (run.day) runWeather(dt);
  if (walkMode && !run.sheet) {
    runOffer(now);
    runBumps(now);
  }
  runPosePeople(now, dt);
  runSpotHolos(now);
  runWaves();
  runStepBursts(now);
  runPruneJobs();
  runPaint();
  runGuides(now);
}

function runReturnToTitle() {
  run.sheet = false;
  run.day = false;
  run.ended = false;
  run.purse = START_PURSE;
  run.earned = 0;
  run.log = [];
  run.slips = [];
  run.runs = [];
  run.openRun = null;
  runForgetJobs();
  runClearFx();
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    shops[i].slip = null;
    shops[i].next = 0;
    runParkHolo(shops[i]);
  }
  runSlipShops().length = 0;
  const tod = document.getElementById("tod-seg");
  if (tod) tod.querySelectorAll("button").forEach(b => { b.disabled = false; });
  deliveryOn = false;
  setWalk(false);
  go("air");
  const startBtn = document.getElementById("start");
  if (startBtn) startBtn.hidden = false;
  const toolsEl = document.getElementById("tools");
  if (toolsEl) toolsEl.hidden = false;
  runPaint();
}

function miniMapPx(x, z) {
  return {
    x: (x - miniMap.x0) * miniMap.ppm,
    y: (z - miniMap.z0) * miniMap.ppm
  };
}

function miniMapEls() {
  if (miniMap.view) return miniMap.view;
  const view = document.getElementById("minimap");
  if (!view) return null;
  view.width = 336;
  view.height = 336;
  miniMap.view = view;
  miniMap.ctx = view.getContext("2d");
  const bw = Math.ceil((miniMap.x1 - miniMap.x0) * miniMap.ppm);
  const bh = Math.ceil((miniMap.z1 - miniMap.z0) * miniMap.ppm);
  miniMap.base = document.createElement("canvas");
  miniMap.base.width = bw;
  miniMap.base.height = bh;
  miniMap.fog = document.createElement("canvas");
  miniMap.fog.width = bw;
  miniMap.fog.height = bh;
  miniMap.fogCtx = miniMap.fog.getContext("2d");
  miniMap.fogCtx.fillStyle = "#090807";
  miniMap.fogCtx.fillRect(0, 0, bw, bh);
  miniMap.cols = Math.ceil((miniMap.x1 - miniMap.x0) / miniMap.cell);
  miniMap.rows = Math.ceil((miniMap.z1 - miniMap.z0) / miniMap.cell);
  miniMap.seen = new Uint8Array(miniMap.cols * miniMap.rows);
  const c = miniMap.base.getContext("2d");
  c.fillStyle = "#2c261f";
  c.fillRect(0, 0, bw, bh);
  const origin = miniMapPx(0, 0);
  const far = miniMapPx(SITE_W, SITE_D);
  c.fillStyle = "#3d342b";
  c.fillRect(origin.x, origin.y, far.x - origin.x, far.y - origin.y);
  c.fillStyle = "#c4b8a6";
  for (let i = 0; i < __bus.massAnchors.length; i++) {
    const m = __bus.massAnchors[i];
    const p = miniMapPx(m.x, m.z);
    const q = miniMapPx(m.x2, m.z2);
    c.fillRect(p.x, p.y, Math.max(1, q.x - p.x), Math.max(1, q.y - p.y));
  }
  return view;
}

function miniMapPunch(ix, iz) {
  const idx = iz * miniMap.cols + ix;
  if (miniMap.seen[idx]) return false;
  miniMap.seen[idx] = 1;
  const cell = miniMap.cell;
  const px = ((miniMap.x0 + (ix + 0.5) * cell) - miniMap.x0) * miniMap.ppm;
  const py = ((miniMap.z0 + (iz + 0.5) * cell) - miniMap.z0) * miniMap.ppm;
  const s = cell * miniMap.ppm + 1;
  const g = miniMap.fogCtx;
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = "#000";
  g.fillRect(px - s * 0.5, py - s * 0.5, s, s);
  g.globalCompositeOperation = "source-over";
  miniMap.fogGen = (miniMap.fogGen || 0) + 1;
  return true;
}

function miniMapVisit(x, z) {
  const cell = miniMap.cell, rad = miniMap.reach, ppm = miniMap.ppm;
  const i0 = Math.max(0, Math.floor((x - rad - miniMap.x0) / cell));
  const i1 = Math.min(miniMap.cols - 1, Math.floor((x + rad - miniMap.x0) / cell));
  const j0 = Math.max(0, Math.floor((z - rad - miniMap.z0) / cell));
  const j1 = Math.min(miniMap.rows - 1, Math.floor((z + rad - miniMap.z0) / cell));
  const r2 = rad * rad;
  const s = cell * ppm + 1, halfS = s * 0.5;
  const cols = miniMap.cols, seen = miniMap.seen, g = miniMap.fogCtx;
  let cutting = false;
  for (let j = j0; j <= j1; j++) {
    const cz = miniMap.z0 + (j + 0.5) * cell;
    const dz = cz - z;
    const dz2 = dz * dz;
    const rowOff = j * cols;
    const py = (j + 0.5) * cell * ppm - halfS;
    for (let i = i0; i <= i1; i++) {
      if (seen[rowOff + i]) continue;
      const dx = (miniMap.x0 + (i + 0.5) * cell) - x;
      if (dx * dx + dz2 > r2) continue;
      seen[rowOff + i] = 1;
      if (!cutting) {
        cutting = true;
        g.globalCompositeOperation = "destination-out";
        g.fillStyle = "#000";
      }
      g.fillRect((i + 0.5) * cell * ppm - halfS, py, s, s);
    }
  }
  if (cutting) {
    g.globalCompositeOperation = "source-over";
    miniMap.fogGen = (miniMap.fogGen || 0) + 1;
  }
  miniMap.lastX = x;
  miniMap.lastZ = z;
}

function miniMapStamp(src, sx, sy, sw, sh, dest) {
  let dx = -dest / 2, dy = -dest / 2, dw = dest, dh = dest;
  if (sx < 0) {
    const cut = -sx / sw;
    dx += cut * dw;
    dw -= cut * dest;
    sw += sx;
    sx = 0;
  }
  if (sy < 0) {
    const cut = -sy / sh;
    dy += cut * dh;
    dh -= cut * dest;
    sh += sy;
    sy = 0;
  }
  if (sx + sw > src.width) {
    const over = sx + sw - src.width;
    dw -= over / sw * dw;
    sw = src.width - sx;
  }
  if (sy + sh > src.height) {
    const over = sy + sh - src.height;
    dh -= over / sh * dh;
    sh = src.height - sy;
  }
  if (sw > 1 && sh > 1 && dw > 1 && dh > 1) {
    miniMap.ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
  }
}

function miniMapYaw() {
  const face = run.riderFace == null ? walkYaw + Math.PI : run.riderFace;
  return face - Math.PI;
}

function miniMapReset() {
  if (!miniMap.fogCtx || !miniMap.fog) return;
  miniMap.fogCtx.globalCompositeOperation = "source-over";
  miniMap.fogCtx.fillStyle = "#090807";
  miniMap.fogCtx.fillRect(0, 0, miniMap.fog.width, miniMap.fog.height);
  if (miniMap.seen) miniMap.seen.fill(0);
  miniMap.lastX = null;
  miniMap.lastZ = null;
  miniMap.fogGen = (miniMap.fogGen || 0) + 1;
  miniMap.nextDrawAt = 0;
  miniMap.drawSig = "";
}

function miniMapClipExit(x0, y0, x1, y1, limX, limY, cx, cy) {
  const dx = x1 - x0, dy = y1 - y0;
  let tBest = Infinity;
  if (dx > 1e-4) {
    const t = (cx + limX - x0) / dx;
    if (t >= 0 && t <= 1 && Math.abs(y0 + dy * t - cy) <= limY + 1e-3 && t < tBest) tBest = t;
  } else if (dx < -1e-4) {
    const t = (cx - limX - x0) / dx;
    if (t >= 0 && t <= 1 && Math.abs(y0 + dy * t - cy) <= limY + 1e-3 && t < tBest) tBest = t;
  }
  if (dy > 1e-4) {
    const t = (cy + limY - y0) / dy;
    if (t >= 0 && t <= 1 && Math.abs(x0 + dx * t - cx) <= limX + 1e-3 && t < tBest) tBest = t;
  } else if (dy < -1e-4) {
    const t = (cy - limY - y0) / dy;
    if (t >= 0 && t <= 1 && Math.abs(x0 + dx * t - cx) <= limX + 1e-3 && t < tBest) tBest = t;
  }
  if (!isFinite(tBest)) return null;
  return { x: x0 + dx * tBest, y: y0 + dy * tBest, ang: Math.atan2(dy, dx) };
}

function miniMapRoofOverlay(ctx, pxPerM, cx, cy) {
  if (!roofStay || !roofStay.deck) return;
  const cluster = roofStay.deck.cluster;
  const yaw = miniMapYaw();
  ctx.save();
  ctx.beginPath();
  ctx.rect(4, 4, miniMap.view.width - 8, miniMap.view.height - 8);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(yaw);
  for (let i = 0; i < roofDecks.length; i++) {
    const d = roofDecks[i];
    if (d !== roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const rx = (d.x - walkX) * pxPerM;
    const rz = (d.z - walkZ) * pxPerM;
    const rw = d.w * pxPerM;
    const rd = d.d * pxPerM;
    ctx.fillStyle = d === roofStay.deck ? "rgba(116,104,92,0.88)" : "rgba(86,78,70,0.78)";
    ctx.fillRect(rx, rz, rw, rd);
    ctx.strokeStyle = d === roofStay.deck ? "#ffc56a" : "rgba(255,197,106,0.45)";
    ctx.lineWidth = d === roofStay.deck ? 2 : 1.5;
    ctx.strokeRect(rx, rz, rw, rd);
  }
  // Draw rooftop obstacles (stairheads, water tanks, sheds, ducts) so blocked lanes read clearly.
  ctx.fillStyle = "rgba(18,14,12,0.72)";
  ctx.strokeStyle = "rgba(92,74,60,0.65)";
  ctx.lineWidth = 1;
  for (let i = 0; i < roofDecks.length; i++) {
    const d = roofDecks[i];
    if (d !== roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const blks = d.blocks || [];
    for (let k = 0; k < blks.length; k++) {
      const b = blks[k];
      if (b.r > 0) {
        const cx = (b.cx - walkX) * pxPerM;
        const cz = (b.cz - walkZ) * pxPerM;
        const cr = Math.max(1.5, b.r * pxPerM);
        ctx.beginPath();
        ctx.arc(cx, cz, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const bx = (b.x - walkX) * pxPerM;
        const bz = (b.z - walkZ) * pxPerM;
        const bw = Math.max(2, (b.x2 - b.x) * pxPerM);
        const bd = Math.max(2, (b.z2 - b.z) * pxPerM);
        ctx.fillRect(bx, bz, bw, bd);
        ctx.strokeRect(bx, bz, bw, bd);
      }
    }
  }
  // Draw linked rooftop planks/bridges.
  ctx.strokeStyle = "#ffc56a";
  ctx.lineWidth = 3;
  for (let i = 0; i < roofDecks.length; i++) {
    const d = roofDecks[i];
    if (d !== roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const links = d.links || [];
    for (let k = 0; k < links.length; k++) {
      const lk = links[k];
      const mid = (lk.span0 + lk.span1) * 0.5;
      const sx = ((lk.axis === "x" ? lk.edge : mid) - walkX) * pxPerM;
      const sz = ((lk.axis === "x" ? mid : lk.edge) - walkZ) * pxPerM;
      const tx = (lk.landX - walkX) * pxPerM;
      const tz = (lk.landZ - walkZ) * pxPerM;
      ctx.beginPath();
      ctx.moveTo(sx, sz);
      ctx.lineTo(tx, tz);
      ctx.stroke();
    }
  }
  // Draw stairhead exit doorway markers across the cluster so exits stay visible on multi-deck roofs.
  for (let i = 0; i < roofDecks.length; i++) {
    const d = roofDecks[i];
    if (d !== roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const doors = d.doors || [];
    for (let k = 0; k < doors.length; k++) {
      const dr = doors[k];
      if (!dr || !dr.live) continue;
      const ex = (dr.upX - walkX) * pxPerM;
      const ez = (dr.upZ - walkZ) * pxPerM;
      ctx.fillStyle = d === roofStay.deck ? "#3dff88" : "rgba(61,255,136,0.72)";
      ctx.strokeStyle = "#090807";
      ctx.lineWidth = 1.5;
      ctx.fillRect(ex - 4.5, ez - 4.5, 9, 9);
      ctx.strokeRect(ex - 4.5, ez - 4.5, 9, 9);
      ctx.fillStyle = "#090807";
      ctx.fillRect(ex - 1.5, ez - 1.5, 3, 3);
    }
  }
  ctx.restore();
}

function miniMapAims(ctx, pxPerM, cx, cy) {
  if (run.sheet || !run.jobs) return;
  const now = performance.now() * 0.001;
  const w = miniMap.view.width, h = miniMap.view.height;
  const pad = 16;
  const limX = w / 2 - pad, limY = h / 2 - pad;
  const yaw = miniMapYaw();
  const c = Math.cos(yaw), s = Math.sin(yaw);
  function writeMapPt(out, x, z) {
    const wx = (x - walkX) * pxPerM;
    const wz = (z - walkZ) * pxPerM;
    out.x = cx + wx * c - wz * s;
    out.y = cy + wx * s + wz * c;
    return out;
  }
  const tmpPt = miniMap.tmpPt || (miniMap.tmpPt = { x: 0, y: 0 });
  // When hands are free on street level, draw available pickup slips (green/yellow/red diamonds & edge pips).
  if (!runCarrying() && !roofStay) {
    const slipList = runSlipShops();
    for (let i = 0; i < slipList.length; i++) {
      const sh = slipList[i];
      if (!runSlipLive(sh)) continue;
      const mp = writeMapPt(tmpPt, sh.x, sh.z);
      const dx = mp.x - cx, dy = mp.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) continue;
      const cls = sh.slip.class || "green";
      const col = cls === "red" ? "#ff5a42" : cls === "yellow" ? "#ffc56a" : "#3dff88";
      ctx.fillStyle = col;
      ctx.strokeStyle = "#120806";
      ctx.lineWidth = 2;
      if (Math.abs(dx) <= limX && Math.abs(dy) <= limY) {
        ctx.beginPath();
        ctx.moveTo(mp.x, mp.y - 7);
        ctx.lineTo(mp.x + 7, mp.y);
        ctx.lineTo(mp.x, mp.y + 7);
        ctx.lineTo(mp.x - 7, mp.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const fit = Math.min(limX / Math.abs(dx), limY / Math.abs(dy));
        const ex = cx + dx * fit, ey = cy + dy * fit;
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  const mapPtsPool = miniMap.mapPts || (miniMap.mapPts = []);
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried" && j.state !== "dropped") continue;
    const pts = runJobRoute(j);
    const mapN = pts.length;
    while (mapPtsPool.length < mapN) mapPtsPool.push({ x: 0, y: 0 });
    mapPtsPool[0].x = cx;
    mapPtsPool[0].y = cy;
    for (let k = 1; k < mapN; k++) writeMapPt(mapPtsPool[k], pts[k].x, pts[k].z);
    const gMap = mapPtsPool[mapN - 1];
    const dx = gMap.x - cx, dy = gMap.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let ex = gMap.x, ey = gMap.y, ang = Math.atan2(dy, dx), inside = true;
    if (Math.abs(dx) > limX || Math.abs(dy) > limY) {
      inside = false;
      let exit = null;
      for (let k = 0; k < mapN - 1; k++) {
        const p0 = mapPtsPool[k], p1 = mapPtsPool[k + 1];
        const in0 = Math.abs(p0.x - cx) <= limX && Math.abs(p0.y - cy) <= limY;
        const in1 = Math.abs(p1.x - cx) <= limX && Math.abs(p1.y - cy) <= limY;
        if (in0 && !in1) {
          exit = miniMapClipExit(p0.x, p0.y, p1.x, p1.y, limX, limY, cx, cy);
          if (exit) break;
        }
      }
      if (exit) {
        ex = exit.x; ey = exit.y; ang = exit.ang;
      } else {
        const fit = Math.min(limX / Math.abs(dx), limY / Math.abs(dy));
        ex = cx + dx * fit;
        ey = cy + dy * fit;
      }
    }
    const hue = runFareHue(j, now);
    const color = hue === "hot" ? "#ff5a42" : hue === "warm" ? "#ffc56a" : "#3dff88";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Trace the real multi-segment alley or rooftop-bridge route polyline inside the minimap frame.
    ctx.save();
    ctx.beginPath();
    ctx.rect(4, 4, w - 8, h - 8);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let k = 1; k < mapN; k++) {
      ctx.lineTo(mapPtsPool[k].x, mapPtsPool[k].y);
    }
    ctx.stroke();
    ctx.restore();
    if (inside) {
      ctx.beginPath();
      ctx.arc(ex, ey, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, 6);
      ctx.lineTo(-6, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function miniMapDraw() {
  const view = miniMapEls();
  if (!view || !walkMode) return;
  view.hidden = false;
  if ((typeof runPaused === "function" && runPaused()) || (typeof run !== "undefined" && run && run.sheet)) return;
  if (!roofStay && (miniMap.lastX == null || Math.hypot(walkX - miniMap.lastX, walkZ - miniMap.lastZ) > 0.45)) {
    miniMapVisit(walkX, walkZ);
  }
  const nowSec = performance.now() * 0.001;
  if (miniMap.nextDrawAt && nowSec < miniMap.nextDrawAt) return;
  const deckId = roofStay ? (roofStay.deck ? roofDecks.indexOf(roofStay.deck) : 1) : -1;
  const carrying = (typeof runCarrying === "function" && runCarrying()) ? 1 : 0;
  let sig = lang + "|" + Math.round(walkX * 20) + "|" + Math.round(walkZ * 20) + "|" + Math.round(miniMapYaw() * 200) + "|" + deckId + "|" + carrying + "|" + (miniMap.fogGen || 0);
  const jobs = (typeof run !== "undefined" && run && run.jobs) ? run.jobs : [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state === "carried" || j.state === "dropped") {
      const pts = runJobRoute(j);
      const tail = pts && pts.length ? pts[pts.length - 1] : null;
      sig += "|" + j.id + j.state + runFareHue(j, nowSec) + ":" + (pts ? pts.length : 0) + (tail ? ("," + Math.round(tail.x * 5) + "," + Math.round(tail.z * 5)) : "");
    }
  }
  const activeSlips = (typeof runSlipShops === "function") ? runSlipShops() : [];
  for (let i = 0; i < activeSlips.length; i++) {
    const sh = activeSlips[i];
    if (runSlipLive(sh)) sig += ";" + sh.post + (sh.slip.class || "g");
  }
  if (miniMap.drawSig === sig) return;
  miniMap.drawSig = sig;
  miniMap.nextDrawAt = nowSec + 0.066;
  const ctx = miniMap.ctx;
  const metersW = miniMap.span;
  const pxPerM = view.width / metersW;
  const metersH = metersW * (view.height / view.width);
  // Square large enough that turning it still fills the view.
  const srcMeters = Math.hypot(metersW, metersH);
  const x0 = walkX - srcMeters / 2;
  const z0 = walkZ - srcMeters / 2;
  const sx = (x0 - miniMap.x0) * miniMap.ppm;
  const sy = (z0 - miniMap.z0) * miniMap.ppm;
  const sw = srcMeters * miniMap.ppm;
  const dw = srcMeters * pxPerM;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#090807";
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, view.width, view.height);
  ctx.clip();
  ctx.translate(view.width / 2, view.height / 2);
  ctx.rotate(miniMapYaw());
  ctx.imageSmoothingEnabled = false;
  miniMapStamp(miniMap.base, sx, sy, sw, sw, dw);
  miniMapStamp(miniMap.fog, sx, sy, sw, sw, dw);
  ctx.restore();
  const cx = view.width / 2, cy = view.height / 2;
  if (roofStay) {
    ctx.fillStyle = "rgba(9,8,7,0.45)";
    ctx.fillRect(0, 0, view.width, view.height);
    miniMapRoofOverlay(ctx, pxPerM, cx, cy);
  }
  miniMapAims(ctx, pxPerM, cx, cy);
  ctx.strokeStyle = "#ffc56a";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - 4.2 * pxPerM);
  ctx.stroke();
  ctx.fillStyle = "#ffc56a";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(5, 0.95 * pxPerM), 0, Math.PI * 2);
  ctx.fill();
  // Rotating North compass pip along the minimap perimeter (world North = -Z).
  const nYaw = miniMapYaw();
  const ndx = Math.sin(nYaw), ndy = -Math.cos(nYaw);
  const nLimX = cx - 15, nLimY = cy - 15;
  const nFit = Math.min(Math.abs(ndx) > 1e-4 ? nLimX / Math.abs(ndx) : 1e9, Math.abs(ndy) > 1e-4 ? nLimY / Math.abs(ndy) : 1e9);
  const nx = cx + ndx * nFit, ny = cy + ndy * nFit;
  ctx.save();
  ctx.fillStyle = "rgba(9,8,7,0.88)";
  ctx.strokeStyle = "#ff4a38";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(nx, ny, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffe7df";
  ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", nx, ny + 0.5);
  // Rooftop elevation pill at bottom-left of minimap when on a rooftop cluster.
  if (roofStay) {
    const rTag = typeof runText === "function" ? runText("roof") : "ROOF";
    ctx.font = "700 13px 'PingFang HK', 'Heiti TC', sans-serif";
    const tw = Math.ceil(ctx.measureText(rTag).width);
    const bw = tw + 12, bh = 20;
    const bx = 6, by = view.height - bh - 6;
    ctx.fillStyle = "#ffc56a";
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = "#120806";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rTag, bx + bw * 0.5, by + bh * 0.5 + 0.5);
  }
  ctx.restore();
}


function stepWalk(dt) {
  if (runPaused() || run.sheet) return;
  if (walkGlide) {
    // Frame time, capped by the caller, so a hitch does not skip the move.
    const u = walkGlide.u = Math.min(1, walkGlide.u + dt / walkGlide.dur);
    const s = u * u * (3 - 2 * u);
    applyWalkGlide(walkGlide, s);
    if (u >= 1) {
      const fov = walkGlide.toFov;
      const end = walkGlide.toPos;
      walkGlide = null;
      placeWalkEye(0, true);
      runPlaceRider(dt, false, 0);
    } else runPlaceRider(dt, false, 0);
    return;
  }
  if (roofBridgeWalk && roofStay) {
    const bw = roofBridgeWalk;
    const prevX = walkX, prevZ = walkZ;
    const u = bw.u = Math.min(1, bw.u + dt / bw.dur);
    const smooth = u * u * (3 - 2 * u);
    walkX = bw.fromX + (bw.toX - bw.fromX) * smooth;
    walkZ = bw.fromZ + (bw.toZ - bw.fromZ) * smooth;
    // 3-phase vertical arc: climb stairs -> walk level across planks -> descend stairs.
    let footY = bw.bridgeY;
    if (u < 0.25) {
      const t = u / 0.25;
      footY = bw.fromY + (bw.bridgeY - bw.fromY) * (t * t * (3 - 2 * t));
    } else if (u > 0.75) {
      const t = (u - 0.75) / 0.25;
      footY = bw.bridgeY + (bw.toY - bw.bridgeY) * (t * t * (3 - 2 * t));
    }
    roofStay.y = footY;
    if (bw.targetYaw != null) {
      const yawDiff = Math.atan2(Math.sin(bw.targetYaw - walkYaw), Math.cos(bw.targetYaw - walkYaw));
      walkYaw += yawDiff * Math.min(1, dt * 4.5);
    }
    const dx = walkX - prevX, dz = walkZ - prevZ;
    const travel = Math.hypot(dx, dz);
    const ux = travel > 1e-5 ? dx / travel : 0;
    const uz = travel > 1e-5 ? dz / travel : 0;
    if (u >= 1) {
      const next = bw.nextDeck;
      roofStay = {
        deck: next, door: bw.exitDoor, y: next.y, blocks: next.blocks,
        x0: next.x + ROOF_EDGE, z0: next.z + ROOF_EDGE,
        x1: next.x + next.w - ROOF_EDGE, z1: next.z + next.d - ROOF_EDGE,
        kidsOut: roofStay ? roofStay.kidsOut : bw.prevKidsOut
      };
      walkX = bw.toX;
      walkZ = bw.toZ;
      roofBridgeWalk = null;
      if (!bw.preSpawned && (bw.prevCluster < 0 || bw.prevCluster !== next.cluster || (__bus.roofKidsOut() && !__bus.roofVisit.length))) {
        __bus.spawnRoofVisit({ hiddenOnly: true });
      }
    }
    runNoteMove(travel, dt);
    placeWalkEye(dt);
    runPlaceRider(dt, travel > 1e-5, travel, ux, uz);
    return;
  }
  const sin = Math.sin(walkYaw), cos = Math.cos(walkYaw);
  let mx = 0, mz = 0;
  const forward = walkHeld.has("KeyW") || walkHeld.has("ArrowUp");
  const back = walkHeld.has("KeyS") || walkHeld.has("ArrowDown");
  const left = walkHeld.has("KeyA") || walkHeld.has("ArrowLeft");
  const right = walkHeld.has("KeyD") || walkHeld.has("ArrowRight");
  if (forward) { mx += -sin; mz += -cos; }
  if (back) { mx -= -sin; mz -= -cos; }
  if (right) { mx += cos; mz += -sin; }
  if (left) { mx += -cos; mz += sin; }
  const keyActive = forward || back || left || right;
  const stickMag = Math.hypot(stickVec.x, stickVec.y);
  if (stickMag > 0.12) {
    mx += cos * stickVec.x + -sin * -stickVec.y;
    mz += -sin * stickVec.x + -cos * -stickVec.y;
  }
  const len = Math.hypot(mx, mz);
  let ux = 0, uz = 0;
  let travel = 0;
  if (len > 0) {
    const quicker = walkHeld.has("ShiftLeft") || walkHeld.has("ShiftRight");
    const push = keyActive ? 1 : Math.min(1, stickMag);
    const speed = runSpeed(quicker, push);
    const x0 = walkX, z0 = walkZ;
    ux = mx / len;
    uz = mz / len;
    // Short slices, so a sprint frame cannot jump a narrow mouth or a post.
    const slice = Math.max(WALK_R, 0.06);
    let left = speed * dt;
    while (left > 1e-4) {
      const s = Math.min(left, slice);
      const nx = walkX + ux * s;
      const nz = walkZ + uz * s;
      if (roofStay) {
        const hitX = roofBlocked(nx, walkZ, { fromX: walkX, fromZ: walkZ });
        if (!hitX) walkX = nx;
        const hitZ = roofBlocked(walkX, nz, { fromX: walkX, fromZ: walkZ });
        if (!hitZ) walkZ = nz;
        const nearEdge = nx < roofStay.x0 + 0.18 || nx > roofStay.x1 - 0.18 || nz < roofStay.z0 + 0.18 || nz > roofStay.z1 - 0.18;
        if ((hitX || hitZ || nearEdge) && tryRoofCross(nx, nz, ux, uz)) break;
      } else {
        if (walkInside(nx, walkZ) && !walkBlocked(nx, walkZ, { fromX: walkX, fromZ: walkZ })) walkX = nx;
        if (walkInside(walkX, nz) && !walkBlocked(walkX, nz, { fromX: walkX, fromZ: walkZ })) walkZ = nz;
      }
      left -= s;
    }
    travel = Math.hypot(walkX - x0, walkZ - z0);
  }
  runNoteMove(travel, dt);
  {
    placeWalkEye(dt);
    runPlaceRider(dt, len > 0, travel, ux, uz);
  }
}

function beginDelivery() {
  if (deliveryOn || run.ended) return;
  deliveryOn = true;
  setSettings(false);
  const toolsEl = document.getElementById("tools");
  if (toolsEl) toolsEl.hidden = true;
  const now = performance.now() * 0.001;
  if (!run.day && !run.sheet) runOpenDay(now);
  playRunSfx("shiftStart");
  if (typeof __bus.cueAirlinerPass === "function") __bus.cueAirlinerPass(3.5);
  const glide = __bus.stepSky.glide;
  if (glide && glide.t1 > now + 0.02) {
    glide.thenWalk = true;
    controls.enabled = false;
    const startBtn = document.getElementById("start");
    if (startBtn) startBtn.hidden = true;
  } else setWalk(true);
}

function hasSeenOnboard() {
  if (onboardSeenMem) return true;
  try { return localStorage.getItem(ONBOARD_STORE_KEY) === "1"; } catch (err) { return false; }
}

function markOnboardSeen() {
  onboardSeenMem = true;
  try { localStorage.setItem(ONBOARD_STORE_KEY, "1"); } catch (err) {}
}

function setOnboard(open) {
  const layer = document.getElementById("onboard-layer");
  if (!layer) return;
  layer.hidden = !open;
  syncModalBody();
  if (open) {
    setSettings(false);
    const goBtn = document.getElementById("onboard-go");
    if (goBtn) goBtn.focus();
  }
}

function finishOnboardAndStart() {
  markOnboardSeen();
  setOnboard(false);
  beginDelivery();
}

function readStickRect() {
  const r = stickEl.getBoundingClientRect();
  if (r && r.width > 1) {
    stickRect = { left: r.left, top: r.top, width: r.width, height: r.height };
  }
  return stickRect;
}

function placeStick(x, y) {
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  stickVec.x = x;
  stickVec.y = y;
  const box = stickRect || readStickRect();
  const travel = Math.max(16, (box ? box.width : 96) * 0.28);
  stickKnob.style.transform = "translate(calc(-50% + " + (x * travel) + "px), calc(-50% + " + (y * travel) + "px))";
  stickEl.classList.toggle("on", len > 0.12);
}

function releaseStick() {
  stickPointer = null;
  placeStick(0, 0);
  stickRect = null;
}

function stickFromEvent(ev) {
  const box = stickRect || readStickRect();
  if (!box || !(box.width > 1)) return;
  const radius = box.width * 0.36;
  placeStick((ev.clientX - (box.left + box.width / 2)) / radius, (ev.clientY - (box.top + box.height / 2)) / radius);
}

function stickUp(ev) {
  if (ev.pointerId !== stickPointer) return;
  releaseStick();
}

function squareInstances(mesh) {
  const m = new THREE.Matrix4();
  const n = mesh.count;
  const pinned = mesh.userData && mesh.userData.pipeAz;
  for (let i = 0; i < n; i++) {
    mesh.getMatrixAt(i, m);
    const e = m.elements;
    const az = pinned ? pinned[i] : mesh.userData && mesh.userData.street
      ? __bus.streetAz(e[12], e[14])
      : __bus.anchorNear(e[12], e[14]);
    __bus.squareMatrix(m, az);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function squareKept(mesh, az) {
  mesh.updateMatrix();
  __bus.squareMatrix(mesh.matrix, az);
  mesh.matrixAutoUpdate = false;
}

function bakeWalk() {
  for (let i = 0; i < walkSolids.length; i++) {
    const b = walkSolids[i];
    if (b.x == null) continue;
    if (b.x0 == null) {
      b.x0 = b.x;
      b.x20 = b.x2;
      b.z0 = b.z;
      b.z20 = b.z2;
    }
    let x = b.x0, x2 = b.x20, z = b.z0, z2 = b.z20;
    if (b.ground != null) {
      const o = b.ground;
      const pull = face => o.indexOf(face) >= 0 ? 0.48 : 0.035;
      x += pull("w");
      x2 -= pull("e");
      z += pull("n");
      z2 -= pull("s");
      // A sliver with two open faces must keep a core, or the shell inverts
      // and the lane walks through the tenement.
      if (x2 - x < 0.4) {
        const c = (b.x0 + b.x20) * 0.5;
        x = c - 0.2;
        x2 = c + 0.2;
      }
      if (z2 - z < 0.4) {
        const c = (b.z0 + b.z20) * 0.5;
        z = c - 0.2;
        z2 = c + 0.2;
      }
    }
    b.z = z;
    b.z2 = z2;
    let az = b.az;
    if (az == null) az = __bus.anchorNear((x + x2) * 0.5, (z + z2) * 0.5);
    if (az == null) az = (z + z2) * 0.5;
    const dx = SHEAR_K * az;
    b.wx = x + dx;
    b.wx2 = x2 + dx;
    if (b.r > 0) {
      b.wcx = (b.wx + b.wx2) * 0.5;
      b.cz = (b.z + b.z2) * 0.5;
    }
  }
  buildWalkSolidGrid();
  clutterGrid = new Map();
  const cFlat = new Array(WALK_GRID_W * WALK_GRID_H);
  for (let i = 0; i < clutterSolids.length; i++) {
    const c = clutterSolids[i];
    const az = c.az != null ? c.az : (c.z + c.z2) * 0.5;
    const dx = SHEAR_K * az;
    c.wx = c.x + dx;
    c.wx2 = c.x2 + dx;
    let x0 = c.wx, x1 = c.wx2, z0 = c.z, z1 = c.z2;
    if (c.r > 0) {
      c.wcx = c.cx != null ? c.cx + dx : (c.wx + c.wx2) * 0.5;
      c.cz = c.cz != null ? c.cz : (c.z + c.z2) * 0.5;
      if (c.wcx - c.r < x0) x0 = c.wcx - c.r;
      if (c.wcx + c.r > x1) x1 = c.wcx + c.r;
      if (c.cz - c.r < z0) z0 = c.cz - c.r;
      if (c.cz + c.r > z1) z1 = c.cz + c.r;
    }
    const ix0 = Math.floor((x0 - WALK_GRID_PAD) * 0.25), ix1 = Math.floor((x1 + WALK_GRID_PAD) * 0.25);
    const iz0 = Math.floor((z0 - WALK_GRID_PAD) * 0.25), iz1 = Math.floor((z1 + WALK_GRID_PAD) * 0.25);
    for (let ix = ix0; ix <= ix1; ix++) {
      const gx = ix + WALK_GRID_OX;
      const inX = gx >= 0 && gx < WALK_GRID_W;
      for (let iz = iz0; iz <= iz1; iz++) {
        const gz = iz + WALK_GRID_OZ;
        if (inX && gz >= 0 && gz < WALK_GRID_H) {
          const idx = gz * WALK_GRID_W + gx;
          let list = cFlat[idx];
          if (!list) cFlat[idx] = list = [];
          list.push(c);
        } else {
          const k = gridKey2D(ix, iz);
          let list = clutterGrid.get(k);
          if (!list) clutterGrid.set(k, list = []);
          list.push(c);
        }
      }
    }
  }
  clutterFlat = cFlat;
}

function renderFrame() {
  if (glContextLost) return;
  if (!walkMode) __bus.walkTexCursor = 0;
  else if (__bus.walkTexCursor < (__bus.streamTexList ? __bus.streamTexList.length : 1e9)) __bus.stepWalkTexPrewarm(walkGlide ? 3 : 2);
  __bus.syncFxGrade();
  __bus.renderWetReflection();
  __bus.renderRoofReflection();
  const holdShadow = !!(renderer.shadowMap && renderer.shadowMap.needsUpdate && __bus.viewShadowHold.length);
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
  } else if (walkMode && !walkGlide && !canvasReleaseWalk && (!__bus.streamTexList || __bus.walkTexCursor >= __bus.streamTexList.length)) {
    canvasReleaseWalk = true;
    setTimeout(__bus.releaseCanvasSources, 450);
  }
}

function syncPace() {
  const t = pace.tier;
  if (document.body) document.body.classList.toggle("low-tier", t === 0);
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
  if (glContextLost) {
    const lostNow = performance.now() * 0.001;
    stepRainSound(lostNow);
    if (__bus.releaseCanvasSources.done) return;
    requestAnimationFrame(tick);
    const lostDt = tick.atmoPrev == null ? 0 : Math.max(0, lostNow - tick.atmoPrev);
    tick.atmoPrev = lostNow;
    if (lostDt > 0) __bus.shiftAtmosphereClocks(lostDt);
    stepRun(lostNow, 0);
    return;
  }
  requestAnimationFrame(tick);
  const now = performance.now() * 0.001;
  const paused = (typeof runPaused === "function" && runPaused()) || (typeof run !== "undefined" && run && run.sheet);
  const rawAtmoDt = tick.atmoPrev == null ? 0 : Math.max(0, now - tick.atmoPrev);
  tick.atmoPrev = now;
  const simAtmoDt = paused ? 0 : Math.min(0.05, rawAtmoDt);
  if (paused) __bus.shiftAtmosphereClocks(rawAtmoDt);
  else if (rawAtmoDt > 0.25) __bus.shiftAtmosphereClocks(rawAtmoDt - simAtmoDt);
  if (tick.atmoNow == null) tick.atmoNow = now;
  else tick.atmoNow += simAtmoDt;
  const atmoNow = tick.atmoNow;
  __bus.stepSky(now);
  stepLightning(now);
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
      const cool = rainK > warm ? 0x8e989e : (i % 2 ? 0xc9b8a4 : 0xaeb6bc);
      if (!__bus.paintSky.cSmoke) __bus.paintSky.cSmoke = new THREE.Color(0xc8a888);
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
    const dt = (runPaused() || run.sheet) ? 0 : Math.min(0.05, Math.max(0, now - (__bus.traffic.t || now)));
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
  if (walkMode) controls.minDistance = VIEW_ZOOM_MIN;
  else holdViewOutside();
  controls.update();
  // OrbitControls rewrites the camera from its saved target. Walk and the place glide come after that.
  const dt = Math.min(0.05, Math.max(0, now - (stepWalk.t || now)));
  stepWalk.t = now;
  if (walkMode) stepWalk(dt);
  else stepViewGlide(dt);
  // Position #roof-go before stepRun() so #run-prompt avoids fresh bounds, then draw minimap with current-frame jobs & slips.
  if (!runNav.baked) runWarmNavGrid(16);
  syncRoofButton();
  stepRun(now, dt);
  if (walkMode) miniMapDraw();
  holdCameraAboveFloor();
  if (!walkMode) holdViewOutside();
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
  stepRainSound(now);
  if (__bus.rain.visible) {
    const high = !walkMode && camera.position.y > 70;
    const onRoof = !!(walkMode && roofStay);
    const bot = onRoof
      ? roofStay.y
      : (high
        ? Math.max(8, camera.position.y - 74)
        : (walkMode ? (__bus.pourTopAt(walkX, walkZ) >= 0.24 ? 0.285 : (walkZ <= 0.10 && walkZ >= -3.24 ? __bus.NORTH_WALK_Y : (walkZ < -3.24 ? 0.085 : 0.015))) : 0.085));
    const reach = high ? Math.min(70, Math.max(18, camera.position.y - bot)) : (onRoof ? 14 : 12);
    __bus.splash.visible = walkMode || camera.position.y <= 28;
    if (onRoof && roofStay.deck) {
      const dk = roofStay.deck;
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
}

    this.context.expose({
      glContextLost: { get: () => glContextLost, set: (v) => { glContextLost = v; }, enumerable: true, configurable: true },
      shadowWarm: { get: () => shadowWarm, set: (v) => { shadowWarm = v; }, enumerable: true, configurable: true },
      noteViewSolid: { get: () => noteViewSolid, enumerable: true, configurable: true },
      walkSolids: { get: () => walkSolids, set: (v) => { walkSolids = v; }, enumerable: true, configurable: true },
      clutterSolids: { get: () => clutterSolids, set: (v) => { clutterSolids = v; }, enumerable: true, configurable: true },
      walkSolidFlat: { get: () => walkSolidFlat, set: (v) => { walkSolidFlat = v; }, enumerable: true, configurable: true },
      gridKey2D: { get: () => gridKey2D, enumerable: true, configurable: true },
      walkSolidsAt: { get: () => walkSolidsAt, enumerable: true, configurable: true },
      buildWalkSolidGrid: { get: () => buildWalkSolidGrid, enumerable: true, configurable: true },
      addClutterSolid: { get: () => addClutterSolid, enumerable: true, configurable: true },
      roofMeshes: { get: () => roofMeshes, set: (v) => { roofMeshes = v; }, enumerable: true, configurable: true },
      roofDecks: { get: () => roofDecks, set: (v) => { roofDecks = v; }, enumerable: true, configurable: true },
      roofDoors: { get: () => roofDoors, set: (v) => { roofDoors = v; }, enumerable: true, configurable: true },
      roofDeck: { get: () => roofDeck, set: (v) => { roofDeck = v; }, enumerable: true, configurable: true },
      roofStay: { get: () => roofStay, set: (v) => { roofStay = v; }, enumerable: true, configurable: true },
      roofQ: { get: () => roofQ, set: (v) => { roofQ = v; }, enumerable: true, configurable: true },
      cutHelper: { get: () => cutHelper, set: (v) => { cutHelper = v; }, enumerable: true, configurable: true },
      walkMode: { get: () => walkMode, set: (v) => { walkMode = v; }, enumerable: true, configurable: true },
      walkX: { get: () => walkX, set: (v) => { walkX = v; }, enumerable: true, configurable: true },
      walkZ: { get: () => walkZ, set: (v) => { walkZ = v; }, enumerable: true, configurable: true },
      walkEntryPose: { get: () => walkEntryPose, enumerable: true, configurable: true },
      ENTRY_NPC_CLEAR_R: { get: () => ENTRY_NPC_CLEAR_R, set: (v) => { ENTRY_NPC_CLEAR_R = v; }, enumerable: true, configurable: true },
      nearEntrySpot: { get: () => nearEntrySpot, enumerable: true, configurable: true },
      walkGlide: { get: () => walkGlide, set: (v) => { walkGlide = v; }, enumerable: true, configurable: true },
      fitPurseRoom: { get: () => fitPurseRoom, enumerable: true, configurable: true },
      lang: { get: () => lang, set: (v) => { lang = v; }, enumerable: true, configurable: true },
      t: { get: () => t, enumerable: true, configurable: true },
      rainSound: { get: () => rainSound, set: (v) => { rainSound = v; }, enumerable: true, configurable: true },
      audioPausedNow: { get: () => audioPausedNow, enumerable: true, configurable: true },
      fightPunch: { get: () => fightPunch, enumerable: true, configurable: true },
      fightGrunt: { get: () => fightGrunt, enumerable: true, configurable: true },
      fightWhoosh: { get: () => fightWhoosh, enumerable: true, configurable: true },
      fightClatter: { get: () => fightClatter, enumerable: true, configurable: true },
      chaseShout: { get: () => chaseShout, enumerable: true, configurable: true },
      chaseFootstep: { get: () => chaseFootstep, enumerable: true, configurable: true },
      applyStormFlash: { get: () => applyStormFlash, enumerable: true, configurable: true },
      walkBlocked: { get: () => walkBlocked, enumerable: true, configurable: true },
      setWalk: { get: () => setWalk, enumerable: true, configurable: true },
      roofJobDeck: { get: () => roofJobDeck, enumerable: true, configurable: true },
      run: { get: () => run, set: (v) => { run = v; }, enumerable: true, configurable: true },
      runBellSlow: { get: () => runBellSlow, enumerable: true, configurable: true },
      RECEIVER_VIEW_MAX: { get: () => RECEIVER_VIEW_MAX, set: (v) => { RECEIVER_VIEW_MAX = v; }, enumerable: true, configurable: true },
      RECEIVER_DROP_DIST: { get: () => RECEIVER_DROP_DIST, set: (v) => { RECEIVER_DROP_DIST = v; }, enumerable: true, configurable: true },
      runPaused: { get: () => runPaused, enumerable: true, configurable: true },
      squareInstances: { get: () => squareInstances, enumerable: true, configurable: true },
      bakeWalk: { get: () => bakeWalk, enumerable: true, configurable: true }
    });

    this._unbindContext = renderEngine.addContextListener({
      onLost: () => {
        glContextLost = true;
        if (runtimeReady && walkHeld) walkHeld.clear();
        clearLookDrag();
        releaseStick();
        if (__bus.releaseCanvasSources && __bus.releaseCanvasSources.done) {
          boot.fail("lost");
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
      // Phase 3 Runtime Stage 0
      () => {

// The orbit point sits in the street, so a fixed minimum still flies the lens
// through a block. View mode stops on the far side of every mass the ray
// crosses: 2.4 m past the walls for the cages, 3.6 m past the roof for the
// tanks and the fishbone aerials. Walk and cat keep the short minimum.
viewSolids = [];
VIEW_ZOOM_MIN = 8;
VIEW_WALL = 2.4;
VIEW_ROOF = 3.6;
      },
      // Phase 3 Runtime Stage 1
      () => {
walkSolids = [];
clutterSolids = [];
clutterGrid = null;
WALK_GRID_PAD = 0.6;
WALK_GRID_OX = 8, WALK_GRID_OZ = 8, WALK_GRID_W = 72, WALK_GRID_H = 48;
walkSolidFlat = null;
walkSolidExtra = null;
walkSolidGridLen = -1;
clutterFlat = null;
// The body is a square this far out from the eye. Party gaps between lots
// are often only a quarter to half a metre, so a wider body stops in the mouth.
WALK_R = 0.08;
roofMeshes = [];
roofDecks = [];
roofDoors = [];
roofDeck = null;
roofStay = null;
roofOffer = null;
roofQ = { yagi: [], stair: [], tank: [], stand: [], shed: [], rpipe: [], cyl: [], cylStand: [], pot: [], line: [], duct: [] };
      },
      // Phase 3 Runtime Stage 2
      () => {

cutHelper = new THREE.Mesh(
  new THREE.PlaneGeometry(SITE_W, MAX_F * FLOOR_H),
  new THREE.MeshBasicMaterial({ color: 0xe6e1d6, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false })
);
cutHelper.position.set(SITE_W / 2, MAX_F * FLOOR_H / 2, 70);
scene.add(cutHelper);

roomGeo = new THREE.BoxGeometry(2.4, 2.2, 2.4);
roomMeshes = {};
Object.keys(USES).forEach(k => {
  const m = new THREE.InstancedMesh(
    roomGeo,
    new THREE.MeshStandardMaterial({
      color: USES[k].color, roughness: 0.8, clippingPlanes: __bus.clips,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8
    }),
    20000
  );
  m.count = 0;
  m.visible = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  __bus.city.add(m);
  roomMeshes[k] = m;
});

dummy = new THREE.Object3D();
rebuildRooms();
document.getElementById("count").textContent = __bus.massCount;

uiText = { cutOff: "", cutOn: "" };
fitDockGen = 0;
setSection(1);
setFloor(14);
document.getElementById("section").value = 100;

document.getElementById("section").addEventListener("input", e => setSection(e.target.value / 100));
document.getElementById("floor").addEventListener("input", e => setFloor(+e.target.value));

activeZone = null;
activePick = null;
walkMode = false;
deliveryOn = false;
// The lens orbits on walkYaw. Standing still, the runner keeps their facing.
walkYaw = 0, walkPitch = 0, walkX = 36, walkZ = 96;
walkHeld = new Set();
lookDrag = null;
walkReturn = null;

CHAPTER = {
  west: "life", well: "life", loyan: "enter", kwong: "colour", shing: "cage", core: "colour",
  chun: "enter", tsun: "panorama", yamen: "enter", temple: "panorama",
  lane: "gap", szkung: "altar"
};
// Aerial frames. stand is the plan point where Walk begins; yaw faces along the street.
// North along a street, matching the wall's lean, so a walk stays in the slot.
along = Math.atan(SHEAR_K);
zoneViews = {
  west:   { pos: [30, 44, 66], tgt: [10, 8, 46], stand: [9.75, 52], yaw: along },
  well:   { pos: [74, 62, 90], tgt: [57.75, 8, 76], stand: [57.75, 82], yaw: along },
  loyan:  { pos: [120, 50, 132], tgt: [104.25, 6, 101], stand: [104.25, 107.2], yaw: along },
  kwong:  { pos: [156, 52, 78], tgt: [138.75, 10, 44], stand: [138.75, 52], yaw: along },
  shing:  { pos: [164, 50, 98], tgt: [180.75, 10, 72], stand: [180.75, 74], yaw: along },
  // South of the altar, looking north at it. The shrine fills the slot at z 99.
  szkung: { pos: [42, 42, 126], tgt: [21.2, 1.4, 99], stand: [21.55, 104.8], yaw: along },
  temple: { pos: [126.4, 42, 48], tgt: [126.4, 1.6, 22.5], stand: [126.4, 29], yaw: 0 },
  lane:   { pos: [48, 48, 110], tgt: [33, 6, 90.75], stand: [34, 90.75], yaw: Math.PI / 2 },
  // The labelled run is the east piece, x 154.5–174. Look west along it.
  chun:   { pos: [142, 50, 78], tgt: [158, 7, 95.25], stand: [167, 96], yaw: Math.PI / 2 },
  tsun:   { pos: [55, 50, 88], tgt: [42, 5, 108.75], stand: [40.5, 108.75], yaw: -Math.PI / 2 },
  // Aerial on the gatehouse. The walk stands on the apron and looks
  // east along the wet front, clear of the cement wall.
  yamen:  { pos: [128, 52, 116], tgt: [97.3, 4, 81.4], stand: [97.2, 86.4], yaw: -Math.PI / 2 }
};
ENTRY_NPC_CLEAR_R = 5.5;
walkGlide = null;
walkPinned = false;
walkHome = null;
// View Mode only. A chosen place eases from the current orbit. Walk keeps its own glide.
viewGlide = null;
controls.addEventListener("start", () => { viewGlide = null; airHeld = false; dismissTitles(); });
renderer.domElement.addEventListener("wheel", () => { viewGlide = null; airHeld = false; dismissTitles(); }, { passive: true });
fitCardGen = 0;
document.querySelectorAll("[data-zone]").forEach(b => b.onclick = () => {
  if (portraitSheet()) closeLegend();
  showZone(b.dataset.zone);
});
views = {
  // Wide landscape. High over the north-east, so the block fills the gray
  // field, the east wall shows on the left, and Tung Tau Tsuen Road runs
  // along the bottom with the traffic in front of the north face.
  // A narrower landscape keeps this ray and steps back so the east roof
  // stays inside the frame.
  air: { pos: [160, 78, -110], tgt: [104, 1, 46] },
  // Portrait. High over the east, looking down across the roofs, so the
  // pale elder-centre roof sits near the middle, the east wall is a band
  // along the bottom, and Tung Tau Tsuen Road runs down the right. A taller
  // phone keeps this ray and steps back.
  airPhone: { pos: [311, 163, 16], tgt: [115, 12, 58] }
};
// Still on the opening aerial. An orbit or a zoom leaves it, so a resize
// does not pull the eye back.
airHeld = true;
document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => go(b.dataset.view));
addEventListener("keydown", e => {
  if (walkMode && !run.sheet && !runPaused() && walkKey(e.code)) {
    walkHeld.add(e.code);
    e.preventDefault();
  }
  if (e.repeat) return;
  if (e.key === "Escape") { setSettings(false); setLegend(false); closeCard(); return; }
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
  if (e.key === "1" && !deliveryOn) go("air");
  if (e.code === "KeyF") { runUse(); e.preventDefault(); }
  if (e.code === "KeyE" && walkMode && !walkGlide && !run.sheet && !runPaused()) {
    if (roofStay) {
      const exDoor = roofExitNear();
      if (exDoor) { leaveRoof(false, exDoor); syncRoofButton(); e.preventDefault(); }
    } else if (roofOffer) { enterRoof(roofOffer); syncRoofButton(); e.preventDefault(); }
  }
});
addEventListener("keyup", e => walkHeld.delete(e.code));
addEventListener("blur", () => walkHeld.clear());
streetNote = {
  "西城路": "west", "大井街": "well", "老人街": "loyan", "光明街": "kwong",
  "龍城路": "shing", "龍津路": "chun", "龍津道": "tsun", "龍津橫巷": "lane",
  "天后廟街": "temple", "社公街": "szkung", "衙門": "yamen"
};
go("air");

ray = new THREE.Raycaster();
pointer = new THREE.Vector2();

sheetPortrait = null;
// Keep the delivery HUD inside the frame. The arrow icons stay on the slot
// line, and the row moves into the gap beside the map when centering would
// cover the board. Called on resize and when the buttons or the arrow count change.
hudLayoutGen = 1;
canvasRectCache = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
addEventListener("resize", fit);
addEventListener("orientationchange", fitAfterTurn);
if (window.visualViewport) visualViewport.addEventListener("resize", fit);
document.addEventListener("titles-dismissed", function () {
  requestAnimationFrame(function () { fitRunHub(); });
});
fit();
document.getElementById("toggle-legend").onclick = () => {
  dismissTitles();
  setLegend(document.getElementById("legend-layer").hidden);
};
document.getElementById("legend-scrim").onclick = () => setLegend(false);
document.getElementById("toggle-settings").onclick = () => {
  if (deliveryOn || walkMode) return;
  setSettings(document.getElementById("settings-layer").hidden);
};
document.getElementById("settings-scrim").onclick = () => setSettings(false);
document.getElementById("settings-back").onclick = () => setSettings(false);
document.getElementById("close-card").onclick = () => closeCard();
document.addEventListener("click", function (e) {
  const el = e.target && e.target.closest ? e.target.closest("#tools button, #settings-panel button, #settings-panel .switch, #legend-layer button, #card .close, #run-sheet button") : null;
  if (!el || el.disabled) return;
  if (el.classList.contains("switch") && el.querySelector("#rain-snd")) return;
  const isBack = el.id === "settings-back" || el.id === "close-card" || el.id === "run-sheet-menu";
  playRunSfx("ui", isBack ? "back" : "tap");
});
I18N = {
  zh: {
    title: "九龍城寨",
    keyBtn: "圖例",
    legendKicker: "剖面用色", legendTitle: "切開嗰一面",
    useHome: "住戶，成日一間房住幾個人", useFactory: "山寨廠 — 塑膠、製衣、五金", useFood: "食品工場 — 麵、魚蛋、燒味",
    useClinic: "無牌診所或者牙醫", useSchool: "學堂、幼稚園、教會課室", useTemple: "廟宇、神廳、街坊會",
    useShop: "舖頭、麻雀館、食肆", useService: "樓梯、走廊、水房、貨倉",
    legendNote: "分區跟返本書啲章節。色物語：底層唔見天日，全靠唔同色溫嘅光管。鳥籠物語：有光嘅窗多數包喺連續伸出嚟嘅鐵網花籠入面，一個花籠橫跨同一層幾隻窗，玻璃喺鐵網入面。露台有淺有深、生鏽、蓋帆布同晾滿衫。多數頂頭蓋住塊舊鐵皮，玻璃前面仲有鐵窗花。北面最長最深；大約一米闊嘅窄巷只係伸出一截，兩邊唔會掂到；暗核就完全冇。すきま物語：大約一米嘅樓隙，有滴水同垃圾網。生活物語：大井用到一九五〇年代先封，之後靠八條市政水喉，食水要人擔上樓。地下舖頭跟約一九八七年嘅相整出嚟，唔係逐間測繪。舖頭隔籬跟返一九八七年嘅相留返條窄樓梯：石屎級、摺埋一邊嘅鐵閘、一盞燈膽，紅紙寫「出入」同「平安」，唔寫門牌。相入面西城路將牙科招牌疊滿成條街，光明街係魚蛋、麵廠同燒味，龍津路呢個時期多數係士多同家庭工場，龍津道留低麻雀館、藥舖同食肆，一米左右嘅橫巷多數得一道鐵閘。城寨入面嘅招牌寫喺舖面牆上；外面東頭村道、東正道同賈炳達道，啲舖頭就將刀牌伸出馬路，大細唔同，疏密亦唔齊，只寫行當，唔寫冇測繪嘅舖名。涼茶舖擺大金屬茶壺，藥房成幅牆都係抽屜，麵廠冇窗、檯面鋪滿麵粉，燒味吊喺爐前，麻雀同牌九掛布簾。天台跟一九八〇年代尾嘅相：鍍鋅圓水箱同魚骨天線擺滿天台，仲有鐵皮屋同晾衫架。部分巷牆外搭咗竹棚，窄巷唔會頂住行路。橫巷路面係磨蝕爆裂嘅濕石屎，有補丁同水漬，貼牆有條水渠。巷牆貼滿街招：牙科、吉屋出租、跌打、涼茶、通渠、魚蛋、錄影帶，一層疊一層，邊位撕爛晒，同樣只寫行當。窄巷一樓底用石屎、木板或者鐵皮分段封起，日光只係喺路口落嚟；頭頂係水喉、電線、滴水同唔同色溫嘅光管，未封嘅罅位拉住垃圾網。闊街只係高處拉線，一樓底掛幾支光管，牆邊間唔中擺膠盆、木箱同膠凳，唔會阻住中間條路。街上啲人跟返同期巷照：背心、短袖、膠拖鞋、膠袋、菜籃、擔挑同水桶，落雨先會開遮，人數唔代表統計。外面東頭村道、東正道同賈炳達道靠城寨嗰邊亦都有人行。書入面全景有入緊航道嘅廣體客機，外圍馬路有奶油紅雙層巴士同市區車；呢個模型都有架放咗起落架嘅廣體客機低飛過南面天台，向東入航道，淨係跟當年塗裝，唔寫航空公司名。東頭村道北面同其餘外牆加上窗式冷氣機、竹升、直落水喉同鐵窗花，北面招牌最密；暗巷就唔會有冷氣機。",
    cardKicker: "地點", cardTitle: "城寨", cardBody: "拉畫面轉角度，滾輪縮放。撳一棟樓，睇吓佢有幾多層同埋地下做邊行。",
    statFoot: "矩形城廓", statArea: "面積", statCensus: "一九八七年調查", statPeak: "報導高峰（通常計埋西頭村）",
    statCap: "航道同屋脊", statCapVal: "航道約 45 米，屋脊約 35 米", statLifts: "全城𨋢", statLiftsVal: "大約三部", statMass: "模型樓宇",
    sectionLabel: "東西剖面", floorLabel: "樓層切面", zonesLabel: "分區", viewsLabel: "視角",
    tabCut: "剖面", tabPlaces: "視角", tabSettings: "設定", tabView: "視角", tabAir: "天氣",
    langLabel: "語言",
    todLabel: "時段", todAuto: "自動", todDay: "日頭", todSunset: "黃昏", wxAuto: "自動",
    airLabel: "自動輪轉", airNote: "日夜會自動輪轉，天氣亦會自己變。天一黑，橫巷啲燈、窗同舖頭就會自己著燈。",
    wxHaze: "多雲", wxRain: "落雨", wxClear: "好天",
    todNight: "夜晚", todDawn: "天光", todMorning: "朝早", todNoon: "中午", todAfternoon: "下晝", todDusk: "黃昏",
    viewAir: "睇全景", viewStreet: "龍津路", viewBook: "書中剖面", viewYamen: "衙門", viewLion: "獅子山",
    sfxBtn: "音效", bgmBtn: "背景音樂", capBtn: "啟德航道", widthBtn: "二百一十米邊界",
    cutLabel: "剖面位置", hint: "拉畫面轉角度 · 滾輪縮放 · 撳樓宇睇資料 · 1 睇全景",
    startBtn: "撳一下入城",
    onboardTitle: "入城開工指南", onboardS1Title: "搵開門舖頭接單", onboardS1Body: "行近有燈光嘅舖頭，按 F（或撳畫面掣）拎貨開單。", onboardS2Title: "跟住箭嘴同地圖行", onboardS2Body: "用 WASD / 方向鍵（或左下角搖桿）移動，拖曳畫面轉方向。", onboardS3Title: "趕喺收工前送達", onboardS3Body: "送到目標舖頭賺工錢同加時；行近開門樓梯可按 E 上天台抄捷徑。", onboardGo: "開工！",
    runClockLabel: "距離收工",
    mapLabel: "地圖",
    enterBtn: "上天台",
    exitBtn: "落樓",
    backBtn: "返回",
    closeBtn: "關閉",
    moveLabel: "移動",
    hintWalk: "拉畫面周圍望 · W A S D 行路 · Shift 跑快啲",
    cutOff: "未切開", cutOn: "留返北面，切口向南",
    yamenMeta: "北面係兩層青年中心，東面老人中心留咗兩個天井，西面係八層義學大樓，南端係衙門閘樓。",
    templeMeta: "一九五一年起嘅廟廳，門口向南，天井上面拉咗鐵網",
    places: { west: "西城路", well: "大井街", loyan: "老人街", kwong: "光明街", shing: "龍城路", szkung: "社公街", chun: "龍津路", lane: "龍津橫巷", tsun: "龍津道", yamen: "九龍巡檢司衙署", temple: "天后廟", core: "寨入面" },
    labels: {
      labCap: "啟德航道 · 約 45 米", labWestEdge: "西界  0米", labWidth: "東西  210米", labEastEdge: "東界  210米"
    },
    chapters: { life: "生活故事", colour: "色彩故事", cage: "鳥籠故事", enter: "入城", panorama: "生活復原", gap: "縫隙故事", altar: "社壇" },
    notes: {
      west: "西城路主軸，北口對正東頭村道，係最易搵嘅入口。城寨入面無牌牙醫過百間，招牌沿住呢條街疊到高一高。相入面更密嗰排喺城外：一九八七年格雷格・吉拉德同薩德比都喺東頭村道影到北面外牆啲牙醫舖。香港唔承認呢啲牌照。西城路係城內唯一有意譯英文名嘅街，檔案叫 West City Road，其餘都係測量圖同展板嘅音譯。",
      well: "大井街仲老過城寨，因為有一口大井而改名，係城內主要食水來源。一九二〇至三〇年代霍亂封井冇封到佢，一直用到一九五〇年代先封，之後靠八條市政水喉頂上。一九八七年模型入面仲留低原來嘅麻石井欄，入面係五十年代封死嘅石屎，街面可以行過，唔係仲打到水嘅井。八條係數目，實際位置冇測繪，模型只係喺北面行人路擺八個街喉做記號。英文叫 Tai Chang Street。生活物語講嘅係唔係全日有水：靠水桶、浴缸儲水，仲要畀錢請人擔水上樓。",
      loyan: "老人街，英文 Lo Yan Street。南口喺龍津道一一二號同一一四號之間，一九五〇年代初先有。呢條街喺城南，唔係衙署天井東邊。安老院同後來嘅老人中心、青少年中心係衙署嗰一組，一九九三年留低嘅係衙署，唔係周圍啲唐樓。",
      kwong: "城寨入面最暗嘅巷。魯金記過：檔口要點蠟燭畀人認路，所以叫光明街；英文展板叫 Kwong Ming Street。後來食品工場集中喺度，魚蛋、麵廠同燒味都喺呢條街。色物語：下層唔見天日，光管色溫各有唔同，切開先睇到五光十色。",
      shing: "舊東門一線，同東正道平行，北口開向東頭村道。街坊叫佢龍城路，龍城即係寨城簡稱，英文檔案叫 Lung Shing Road。南口夾喺龍津路同龍津道之間、益華樓同東南樓入面，城外睇唔到。鳥籠物語就係鐵窗花、晾衫同伸出橫巷嘅花籠露台。",
      szkung: "社公街因為社壇而改名。測量圖英文寫 SZ KUNG ST，所以用 Sz Kung Street；維基百科嘅 Si Kung 係另一種拼法。圖上面條線係示意，唔係測繪中線。",
      chun: "城寨最老嘅街，東西走向，對準城東、後來埋喺啟德地底嘅龍津石橋，唔係南門。街冊英文寫 Lung Chun Avenue，用嚟同埋一九五一年先開嘅龍津道分開。龍津義學係衙署以外另一座清代建築，就喺呢條街。去到一九八七年，原址已經變咗唐樓義學大樓。街坊福利會張圖將呢棟樓畫喺衙署西邊，模型亦跟返嗰張圖擺。",
      tsun: "拆咗南面城基之後，一九五一年樓宇之間夾出嚟嘅路，特登用「道」字同龍津路分開，取「聚龍通津」意思。魯金記過麻雀館、牌九、番攤、狗肉檔、煙館都集中喺呢度。英文叫 Lung Tsun Road。",
      lane: "龍津路嘅支巷，街冊叫龍津橫巷。すきま物語：大約一米闊嘅罅位、滴水喉管、樓與樓之間嘅垃圾網，同埋唔落地嘅通道。",
      yamen: "九龍巡檢司衙署，城寨唯一留到清拆嘅清代建築。單層三進兩院：前進兩邊係耳房，中進係公堂，後進係官邸。青磚、麻石柱礎，柱同山牆承檩，屋頂係素燒筒瓦同布瓦。街坊福利會張圖上面呢塊地係實心嘅：北面成塊係青年中心，東面係老人中心，西面係義學大樓，模型跟返張圖填滿，唔再留空天井；南端就跟圖留返衙門閘樓，門口向南街。一八九九年之後做過安老院、學校同診所。呢度間學校係廣蔭院學額，唔係龍津義學。約一九〇六年石門額刻咗 ALMSHOUSE；廣蔭院一九六九年搬去鑽石山，呢幾個字去到一九八七年仲喺度。公園一九九五年先寫嘅門聯呢幅圖唔放。後期相入面，天井上面拉咗張網，接住唐樓掟落嚟嘅垃圾。一八〇二年嗰兩門炮見於二十世紀初嘅相，一九九六年修復後放返入口兩邊；呢幅一九八七年嘅圖唔會放返落去。老人中心仲係一九七九年嗰棟兩層石屎屋，輪廓大過四千八百平方呎實用樓面，入面留兩個天井；青年中心係北面兩層樓；義學大樓係西面八層唐樓。一九九三年留低嘅係衙署，唔係呢幾座。",
      temple: "城寨呢間天后廟係一九五一年起嘅。海邊間舊廟清拆咗之後，街坊將神像搬入嚟，廟廳放喺城東北、光明街以西，青磚素燒瓦頂，門口向南。行入廟門要經過一條又濕又窄嘅巷；門同街之間有個細天井，上面張鐵網接住樓上掟落嚟嘅垃圾，網眼間唔中透少少天光。門前擺一個香爐，神像放喺廳入面唔出街。天后廟後街係通去光明街嘅橫巷。城邊原本仲有座福德祠，位置冇測落張圖度，模型唔另外起。間廟同城寨一齊清拆，天后像之後搬咗去打鼓嶺道九龍城天后會。生活復元パノラマ將神廳同廚房畫埋同一帶。",
      core: "呢棟樓唔貼有街名嘅街。書入面嘅暗核都係住戶同工場，地下多數淨係一道門。街名只會留畀真正開向嗰條街嘅舖頭。"
    }
  },
  en: {
    title: "Kowloon Walled City",
    keyBtn: "Legend",
    legendKicker: "Section colours", legendTitle: "What the cut face means",
    useHome: "Dwelling, often one room for several people", useFactory: "Workshop — plastic, garment, metal", useFood: "Food works — noodles, fish balls, roast meat",
    useClinic: "Unlicensed clinic or dentist", useSchool: "School, kindergarten, church room", useTemple: "Temple, shrine, association hall",
    useShop: "Shop, mahjong, eating house", useService: "Stair, corridor, water room, store",
    legendNote: "Zones follow the book’s chapter headings, kept in Japanese as printed. 色物語: no sun downstairs, fluorescent tubes of different colour temperatures. 鳥籠物語: lit windows sit inside continuous cantilevered wire-mesh balconies, the glass behind the mesh. A flower cage runs across several windows on the same floor. The balconies are shallow, deep, rusted, tarp-covered or hung with laundry. Most of them carry a weathered metal sheet for a roof, and a bar guard sits on the window behind the mesh. The north front carries the longest and the deepest. A lane about a metre wide gets only a short projection, so the two sides do not meet. The dark core has none. すきま物語: metre-wide gaps, drip, refuse nets. 生活物語: the great well lasted until the 1950s, then eight municipal pipes, and water carried upstairs. Ground floors follow photographs from about 1987. They are not a shop-by-shop survey. Where that floor is shops, a narrow stair stands beside them, as on the 1987 fronts: steep concrete steps, a collapsible gate folded to one jamb, a bare bulb, and red paper reading 出入 and 平安. No house number. In the photographs, dental signs stack on West City Road. Kwong Ming Street is fish balls, noodle works and roast meat. Lung Chun Avenue by then was groceries and family workshops. Lung Tsun Road still has mahjong, dispensaries and cooked food. A lane about a metre wide is mostly a metal gate. Inside the walls the sign is painted on the shop. Outside, on Tung Tau Tsuen Road, Tung Tsing Road and Carpenter Road, blade signs project over the pavement: boards of different sizes, set at irregular intervals. They name the trade, not an unsurveyed shop. Herbal shops keep large metal urns, a dispensary is a wall of drawers, noodle rooms have no window and flour on the table, roast meat hangs in front of the furnace, and mahjong and pai kau keep a cloth across the door. Roofs follow late-1980s photographs: galvanized tanks and fishbone aerials stand on the roof face, with zinc huts and washing lines. Bamboo scaffolds stand off some alley walls and stay out of the metre lanes. Alleys are worn wet concrete, cracked, patched and pooled, with a channel along one wall. The walls carry the handbills in the photographs, pasted at random and in layers: dentists, rooms to let, dit da, herbal tea, drains, fish balls, video. They name the trade. No shop name. On a narrow lane the first floor closes in stretches of concrete, boards or zinc, so daylight comes in at the crossings. Pipes, cables, drips and fluorescent tubes of different colour temperatures run under that ceiling, and refuse nets cross the open gaps. Wider streets keep a high cable, a few tubes under the first floor, and the odd basin, crate or plastic stool against the wall, clear of the walking line. People in the alleys follow the same photographs: singlets, short sleeves, rubber slippers, plastic bags, baskets, a shoulder pole and buckets. Umbrellas open only in the rain. They are not a count of residents. A few also walk the building side of Tung Tau Tsuen Road, Tung Tsing Road and Carpenter Road. The book’s panorama puts a widebody on the flight path and cream-and-red buses on the outer roads. This model flies one widebody low over the south roofs, gear down, eastbound on the approach, in period colours and with no airline name. The outer roads keep the cream-and-red buses and city traffic, in livery only. Window units, bamboo poles, downpipes and cage grilles follow the same photographs and sit on the outer faces, densest on the north front. The dark alleys do not grow air-conditioners.",
    cardKicker: "Site", cardTitle: "The city", cardBody: "Drag to orbit. Scroll to walk the scale. Click a block to read its storeys and the ground-floor trade.",
    statFoot: "Rectangular wall", statArea: "Area", statCensus: "1987 survey", statPeak: "Reported peak, often with Sai Tau Tsuen",
    statCap: "Flight path and roofs", statCapVal: "flight path ~45 m, roofs ~35 m", statLifts: "Lifts in the whole city", statLiftsVal: "about three", statMass: "Masses in this model",
    sectionLabel: "East–west section", floorLabel: "Floor clip", zonesLabel: "Zones", viewsLabel: "Views",
    tabCut: "Cut", tabPlaces: "View", tabSettings: "Settings", tabView: "View", tabAir: "Weather",
    langLabel: "Languages",
    todLabel: "Time", todAuto: "Auto", todDay: "Day", todSunset: "Sunset", wxAuto: "Auto",
    airLabel: "On its own", airNote: "Day turns into night on its own, and the weather changes without a switch. Lamps, windows and shop fronts come on as it gets dark.",
    wxHaze: "Cloudy", wxRain: "Rain", wxClear: "Clear",
    todNight: "Night", todDawn: "Dawn", todMorning: "Morning", todNoon: "Noon", todAfternoon: "Afternoon", todDusk: "Dusk",
    viewAir: "Aerial", viewStreet: "Lung Chun Avenue", viewBook: "Book cut", viewYamen: "Yamen", viewLion: "Lion Rock",
    sfxBtn: "Sound effects", bgmBtn: "Background music", capBtn: "Kai Tak flight path", widthBtn: "210 m edges",
    cutLabel: "Cut position", hint: "drag orbit · scroll zoom · click a mass · 1 aerial",
    startBtn: "Tap to enter",
    onboardTitle: "First-Shift Briefing", onboardS1Title: "Pick up your first parcel", onboardS1Body: "Walk up to any lit shopfront and press F (or tap the prompt) to accept an order.", onboardS2Title: "Follow the arrow & minimap", onboardS2Body: "Move with WASD / Arrow keys (or the bottom-left thumbstick) and drag to look around.", onboardS3Title: "Deliver before the shift ends", onboardS3Body: "Drop off parcels to earn cash and bonus time; press E at open stairs for rooftop shortcuts.", onboardGo: "Start Shift",
    runClockLabel: "SHIFT ENDS IN",
    mapLabel: "Map",
    enterBtn: "Roof",
    exitBtn: "Exit",
    backBtn: "Back",
    closeBtn: "Close",
    moveLabel: "Move",
    hintWalk: "Drag to look · W A S D walks · Shift is quicker",
    cutOff: "no cut", cutOn: "keeping the north side, cut faces south",
    yamenMeta: "Youth centre across the north, old people's centre with two light wells on the east, eight-storey 義學大樓 on the west, yamen gate at the south.",
    templeMeta: "1951 hall, door to the south, a net over the court",
    places: { west: "West City Road", well: "Tai Chang Street", loyan: "Lo Yan Street", kwong: "Kwong Ming Street", shing: "Lung Shing Road", szkung: "Sz Kung Street", chun: "Lung Chun Avenue", lane: "Lung Chun Lane", tsun: "Lung Tsun Road", yamen: "Kowloon assistant magistrate's yamen", temple: "Tin Hau Temple", core: "Interior" },
    labels: {
      labCap: "Kai Tak flight path · about 45 m", labWestEdge: "west edge  0 m", labWidth: "east–west  210 m", labEastEdge: "east edge  210 m"
    },
    chapters: { life: "Daily life", colour: "Colour", cage: "Birdcages", enter: "The approach", panorama: "Restored life", gap: "The gaps", altar: "Shrine" },
    notes: {
      west: "West wall line. Its north end is the easiest entrance off Tung Tau Tsuen Road. More than a hundred unlicensed dentists stacked signs along this street. The denser row in the photographs is outside the city: in 1987 both Greg Girard and Andrew Suddaby shot dentist shops on the north front from Tung Tau Tsuen Road. Hong Kong did not recognise the licences. 西城路 is the only internal street whose English name is a translation, West City Road. The others keep the romanizations on the sheet and the plaques.",
      well: "大井街 is older than the walled city and is named for the great well, the city’s main source. The cholera sealing of wells in the 1920s and 1930s did not close this one. It lasted until the 1950s, then eight municipal pipes replaced it. In this 1987 view the old granite curb is still in the lane, and the concrete plug of the 1950s fills it. The street walks over that plug. It is not a well still in use. Eight is a count. The positions are not mapped, so the model marks the count with eight street taps on the north pavement. The English name is Tai Chang Street. The life chapter is about water that did not run all day: buckets, stored bathtubs, and carriers paid to haul it upstairs.",
      loyan: "Lo Yan Street. Its south mouth opens on Lung Tsun Road between nos 112 and 114, and the street dates from the early 1950s. It lies in the south of the city, not on the east side of the yamen court. The almshouse, and later the old people’s centre and the youth centre, were the yamen compound. What was kept in 1993 was the yamen, not the tenements around it.",
      kwong: "The darkest alley. Lu Jin records candle-lit stalls for people finding their way, hence 光明街; the park plaque gives Kwong Ming Street. Later the food works concentrated here: fish balls, noodle works and roast meat. 色物語: no sun downstairs, so tubes of different colour temperatures make the cut a patchwork.",
      shing: "Old east-gate line, parallel to Tung Tsing Road, its north end opening on Tung Tau Tsuen Road. Residents called it 龍城路, 龍城 being the short name of the city; archives give Lung Shing Road. The south mouth sits between Lung Chun Avenue and Lung Tsun Road, hidden between 益華樓 and 東南樓. 鳥籠物語 is the cage-balcony chapter.",
      szkung: "社公街 is named for the she altar, 社壇. The sheet prints SZ KUNG ST, so the English name here is Sz Kung Street. Wikipedia’s Si Kung is the other spelling. The line drawn is diagrammatic, not a surveyed centreline.",
      chun: "Oldest internal street, running east–west toward the Lung Tsun Stone Bridge east of the city, later buried under Kai Tak. It is not the south gate. Street lists give Lung Chun Avenue, distinct from Lung Tsun Road, which was cut in 1951. 龍津義學 was the other Qing building, on this street and distinct from the yamen. By 1987 the site was the tenement 義學大樓. The Kai Fong sheet draws that block along the west side of the yamen compound, and the model places it there.",
      tsun: "Opened in 1951 on the demolished south wall, named 龍津道 — a 道, not a 路 — for 聚龍通津, to distinguish it from Lung Chun Avenue. Lu Jin places mahjong, pai kau, fan-tan, dog-meat stalls and opium dens here. The English name is Lung Tsun Road.",
      lane: "Lung Chun Lane, recorded as 龍津橫巷, a branch of Lung Chun Avenue. すきま物語: metre-wide slits, dripping pipes, refuse nets, and routes that never touch the ground.",
      yamen: "Yamen of the Kowloon assistant magistrate, the only Qing building to survive until demolition. One storey, three halls and two courts: ear rooms flank the front hall, the middle hall was the public court, and the rear hall the residence. Grey brick and granite bases. Columns and gable walls carry the purlins, under a roof of unglazed barrel tiles and flat tiles. On the Kai Fong sheet this ground is a solid plate: the youth centre across the north, the old people's centre on the east, and 義學大樓 on the west. The model fills that plate, and does not leave an empty court. After 1899 it was an almshouse, a school and a clinic. That school belonged to 廣蔭院, and it is not 龍津義學. About 1906 the stone lintel was cut with ALMSHOUSE. The home, later called 廣蔭院, left for Diamond Hill in 1969; the letters were still on the gate in 1987. The Kai Fong sheet draws that gatehouse at the south end of the school, opening onto the street, and the model sets it there. The couplets beside the gate were written for the park in 1995, so they are not here. Late photographs show a wire net over the courts, holding refuse thrown from the towers. Two muzzle-loading cannon dated 1802 appear in early-twentieth-century photographs and again beside the entrance after the 1996 restoration. This 1987 view does not put them back. The old people's centre is still the 1979 two-storey cement block. The sheet's outline is larger than the 4,800 sq ft of usable floor, and two light wells sit inside it. The youth centre is the two-storey north plate. 義學大樓 is the eight-storey tenement on the west. What was kept in 1993 was the yamen, not these blocks.",
      temple: "The Tin Hau temple inside the Walled City was built in 1951, after an older hall by the shore was cleared and the image was brought in. It stands in the north-east, west of 光明街: one grey-brick hall, unglazed tiles, door to the south. A wet ginnel leads to the gate. Between the door and the street is a small court. Wire netting over it holds the rubbish thrown from the windows, and a little daylight comes through the mesh. One incense burner stands in front of the door. The image is inside the hall, not in the street. 天后廟後街 is the side lane toward Kwong Ming Street. A Fuk Tak shrine stood at the edge of the city. Its site is not fixed on this plan, so the model does not add a second hall. The temple was cleared with the city; the image later stood with the Kowloon City Tin Hau Association on Tak Ku Ling Road. The panorama sets shrines beside kitchens.",
      core: "This block does not front a named street. In the book the dark core is dwellings and workshops, and the ground is often only a door. A street name is kept for the shops that open onto that street."
    }
  },
  ja: {
    title: "九龍城砦",
    keyBtn: "凡例",
    legendKicker: "断面の色", legendTitle: "切り口の意味",
    useHome: "住居。一部屋に数人ということも", useFactory: "工場 — プラスチック、縫製、金属", useFood: "食品工場 — 麺、魚団子、焼味",
    useClinic: "無免許の医院・歯科", useSchool: "学堂、幼稚園、教会の部屋", useTemple: "廟、神棚、坊衆の会",
    useShop: "店舗、麻雀、食肆", useService: "階段、廊下、水場、倉庫",
    legendNote: "区分は書の章題のまま。色物語は下層に日が差さず蛍光灯の色温度が並ぶこと。鳥籠物語は、光のある窓を連続した持ち出しの金網バルコニーに収め、ガラスは網の内側にある。花籠は同じ階の複数の窓にまたがる。浅いもの、深いもの、錆びたもの、タープを掛けたもの、洗濯物を干したものがある。多くは古びた鉄板を屋根にし、網の内側の窓には鉄格子が付く。北面が最も長く深い。幅一メートルほどの巷は出を短くし、向かいと触れない。暗い核には置かない。すきま物語は約一メートルの隙間、滴る管、ごみ網。生活物語は一九五〇年代まで残った大井と、その後の市政の水管八本、楼上へ運ぶ水。地下の店先は一九八七年頃の写真に合わせたもので、一軒ずつの測量ではない。店のある面には、一九八七年の写真どおり幅の狭い階段を脇に置く。急なコンクリート段、片側へ畳んだ伸縮門、裸電球、赤い紙の出入と平安。番地は書かない。写真では西城路に歯科の招牌が壁へ重なる。光明街は魚団子、製麺、焼味。龍津路はこの時期、雑貨と家庭工場が多い。龍津道には麻雀、薬舗、食肆が残る。幅一メートルほどの横巷は、たいてい鉄の扉だけである。城内の招牌は店の壁に書く。城外の東頭村道、東正道、賈炳達道では、刀牌が路面へ突き出す。板の大きさはまちまちで、通りに沿って間隔も揃えない。書くのは業種だけで、測っていない店名は書かない。涼茶は大きな金属の壺。薬房は引き出しの壁。製麺は窓がなく、粉が台を覆う。焼味は炉の前に吊る。麻雀と牌九は布で入口を隠す。屋上は一九八〇年代末の写真に合わせ、亜鉛メッキの円形水槽と魚骨アンテナを屋上面に置く。トタン小屋と物干しもある。竹の足場は一部の路地の壁から出し、幅一メートルの巷は通す。路地は摩耗してひび割れた湿ったコンクリートで、補修跡、染み、水たまりがあり、壁際に側溝が一本ある。壁には写真どおりのビラが重なって貼ってある。歯科、空き家、跌打、涼茶、通渠、魚団子、ビデオ。書くのは業種だけで、測っていない店名は書かない。狭い巷は一階の床がコンクリート、板、トタンで途切れ途切れに塞がり、昼の光は辻から入る。その天井下に管、電線、滴り、色温度の違う蛍光灯が走り、開いた隙間にごみ網がかかる。広い街は高い位置の線と、一階の下の蛍光灯を数本置き、壁際にたらい、箱、プラスチックの腰掛けを置く。通りの中央は空けてある。路地の人は同じ時期の写真に合わせ、ランニング、半袖、ゴム草履、袋、籠、天秤棒と桶にする。傘は雨のときだけ開く。人数は居住者の数ではない。東頭村道、東正道、賈炳達道では、建物側を歩く人もいる。書のパノラマには航路へ入るワイドボディと、外周のクリームと赤の二階バスがある。この模型は、脚を出したワイドボディが一機、南の屋根のすぐ上を東へ進み航路へ入る。塗装は時代の色だけで、航空会社の名前は書かない。外周のバスと車も塗色だけである。窓用冷房、竹竿、竪樋、鉄格子は同じ時期の写真に合わせ、外壁に置く。北面が最も密で、暗い路地には冷房を付けない。",
    cardKicker: "地点", cardTitle: "九龍城砦", cardBody: "ドラッグで周回、スクロールで距離。棟をクリックすると階数と地下の業種が読める。",
    statFoot: "矩形の城郭", statArea: "面積", statCensus: "一九八七年の調査", statPeak: "報道のピーク（西頭村を含むことが多い）",
    statCap: "航路と屋根", statCapVal: "航路約 45m、屋根約 35m", statLifts: "城内の昇降機", statLiftsVal: "およそ三基", statMass: "モデルの棟",
    sectionLabel: "東西断面", floorLabel: "階の切断", zonesLabel: "区域", viewsLabel: "視点",
    tabCut: "断面", tabPlaces: "視点", tabSettings: "設定", tabView: "視点", tabAir: "天候",
    langLabel: "言語",
    todLabel: "時刻", todAuto: "自動", todDay: "昼", todSunset: "日没", wxAuto: "自動",
    airLabel: "ひとりで回る", airNote: "昼夜はひとりで回り、天候もひとりで変わる。暗くなると路地の灯、窓、店先が灯る。",
    wxHaze: "曇り", wxRain: "雨", wxClear: "晴れ",
    todNight: "夜", todDawn: "夜明け", todMorning: "午前", todNoon: "正午", todAfternoon: "午後", todDusk: "黄昏",
    viewAir: "俯瞰", viewStreet: "龍津路", viewBook: "書の断面", viewYamen: "衙門", viewLion: "獅子山",
    sfxBtn: "効果音", bgmBtn: "BGM", capBtn: "啓徳の航路", widthBtn: "二一〇メートル",
    cutLabel: "断面の位置", hint: "ドラッグで周回 · スクロール · 棟をクリック · 1 俯瞰",
    startBtn: "タップして入る",
    onboardTitle: "配達ガイド", onboardS1Title: "開いている店で荷物を受ける", onboardS1Body: "明かりのついた店に近づき、Fキー（または画面ボタン）で注文を受けます。", onboardS2Title: "矢印とミニマップに従う", onboardS2Body: "WASD / 矢印キー（または左下のスティック）で移動し、ドラッグで視点を動かします。", onboardS3Title: "時間内に配達する", onboardS3Body: "届け先で報酬と延長時間を獲得。開いた階段でEキーを押すと屋上の近道が使えます。", onboardGo: "配達開始",
    runClockLabel: "退勤まで",
    mapLabel: "地図",
    enterBtn: "屋上へ",
    exitBtn: "降りる",
    backBtn: "戻る",
    closeBtn: "閉じる",
    moveLabel: "移動",
    hintWalk: "ドラッグで見る · W A S D で歩く · Shift で速く",
    cutOff: "切断なし", cutOn: "北側を残し、断面は南向き",
    yamenMeta: "北は二階の青年中心、東の老人中心に光庭が二つ、西は八階の義学大樓、南端は衙門の門。",
    templeMeta: "一九五一年の廟殿、扉は南、中庭の上に金網",
    places: { west: "西城路", well: "大井街", loyan: "老人街", kwong: "光明街", shing: "龍城路", szkung: "社公街", chun: "龍津路", lane: "龍津横巷", tsun: "龍津道", yamen: "九龍巡検司衙門", temple: "天后廟", core: "内部" },
    labels: {
      labCap: "啓徳の航路 · 約 45m", labWestEdge: "西端  0m", labWidth: "東西  210m", labEastEdge: "東端  210m"
    },
    chapters: { life: "生活物語", colour: "色物語", cage: "鳥籠物語", enter: "九龍城へ", panorama: "生活復元パノラマ", gap: "すきま物語", altar: "社壇" },
    notes: {
      west: "西の城基。北の口が東頭村道に開き、最も見つかりやすい入口。無免許の歯科が百軒を超え、招牌をこの街に積み上げた。写真でより密なのは城の外で、一九八七年にグレッグ・ジラードとアンドリュー・サダビーが、東頭村道から北の外壁の歯科を撮っている。香港はその免許を認めなかった。西城路は城内で唯一、英文が意訳された街で、West City Road と記される。ほかの街は測量図や解説板の音写である。",
      well: "大井街は九龍城砦より古い。大井に由来し、城の主な水源だった。一九二〇–三〇年代のコレラによる封井はこの井に及ばず、一九五〇年代まで残った。その後、市政の水管八本に替わる。一九八七年の模型では、もとの麻石の井欄が巷に残り、その中を一九五〇年代のコンクリートが塞いでいる。通りはその栓の上を歩く。まだ水を汲む井ではない。八本は数であり、位置は測られていない。模型は北の歩道に街頭の蛇口を八つ置き、数だけを示す。英文は Tai Chang Street。生活物語は終日来ない水、桶と浴槽、楼上へ運賃を取って運ぶ水のこと。",
      loyan: "老人街。英文は Lo Yan Street。南の口は龍津道の一一二号と一一四号のあいだに開き、一九五〇年代初の街。城の南にあり、衙門の中庭の東ではない。安老院と、のちの老人中心、青少年センターは衙門の一郭である。一九九三年に残ったのは衙門で、周囲の唐楼ではない。",
      kwong: "城内で最も暗い路地。魯金は、道を示す蝋燭から光明街と呼んだと記す。解説板の英文は Kwong Ming Street。のち食品工場が集まり、魚団子、製麺、焼味がここで作られた。色物語は下層に日が差さず、蛍光灯の色温度が切り口を彩ること。",
      shing: "旧東門の線で、東正道と平行し、北端は東頭村道に開く。住民は龍城路と呼んだ。龍城は九龍城砦の略。英文記録は Lung Shing Road。南の入口は龍津路と龍津道のあいだ、益華楼と東南楼に隠れ、外から見えない。鳥籠物語は鉄格子と物干し、路地へせり出した床。",
      szkung: "社公街は社壇に由来する。測量図の英文は SZ KUNG ST なので Sz Kung Street とする。ウィキペディアの Si Kung は別の綴り。描いた線は図式であり、測量した中心線ではない。",
      chun: "城内最古の街。東西に走り、城の東、のち啓徳の下に埋まった龍津石橋に正対する。南門ではない。街冊の英文は Lung Chun Avenue。一九五一年に開いた龍津道とは別。龍津義學は衙門とは別の清代建築で、この街にあった。一九八七年にはその場所は唐楼の義學大樓になっていた。街坊福利会の図はその棟を衙門の西に描き、模型もそこへ置く。",
      tsun: "南の城基が除かれたあと、一九五一年に楼と楼のあいだへ開いた路。龍津路と分けるため「道」の字を用い、聚龍通津を願った。魯金は麻雀、牌九、番攤、狗肉、煙館をここに置く。英文は Lung Tsun Road。",
      lane: "龍津路の支巷。街冊は龍津横巷。すきま物語は約一メートルの隙間、滴る管、楼と楼のごみ網、地に降りない経路。",
      yamen: "九龍巡検司の衙門。清拆まで残った唯一の清代建築。平屋の三進両院。前進の両脇は耳房、中進が公堂、後進が官邸。青磚、麻石の柱礎、柱と山牆が檩を受け、屋根は素焼きの筒瓦と平瓦。街坊福利会の図ではこの地は埋まっている。北は青年中心、東は老人中心、西は義学大樓。模型はその図どおりに埋め、空の中庭は残さない。南端には図どおり衙門の門を置き、扉は南の街に開く。一八九九年以後は安老院、学校、診療所。ここでの学校は広蔭院の学額であり、龍津義學ではない。一九〇六年頃、石の扁額に ALMSHOUSE と刻まれた。広蔭院は一九六九年に鑽石山へ移ったが、この文字は一九八七年にも残る。公園の門聯は一九九五年に書かれたので、ここには置かない。晩期の写真では、中庭の上に金網があり、唐楼から落ちるごみを受けている。一八〇二年の前装砲二門は二十世紀初の写真にあり、一九九六年の修復後に入口の両脇へ戻された。この一九八七年の図には戻さない。老人中心は一九七九年の二階建てのセメントのまま。図の外形は四千八百平方フィートの実用床より大きく、中に二つの光庭がある。青年中心は北一面の二階建て。義学大樓は西の八階の唐楼。一九九三年に残ったのは衙門で、これらの棟ではない。",
      temple: "城内の天后廟は一九五一年に建った。海辺の旧廟が除かれたあと、神像を遷し、城の北東、光明街の西に廟殿を置いた。青磚、素焼きの瓦、扉は南。廟門へ続くのは湿った狭い巷。扉と街のあいだに小さな中庭があり、上に金網を張って楼上から落ちるごみを受ける。網の目からわずかに光が落ちる。香炉は一つ、門の前。神像は廳の内に置き、街には出さない。天后廟後街は光明街へ向かう横巷。城の縁には福徳祠もあった。位置はこの図に定まらないので、模型は廟を別に立てない。廟は城と共に除かれ、天后像はのち打鼓嶺道の九龍城天后会へ。生活復元パノラマは神庁と台所を同じ帯に置く。",
      core: "この棟は名のある街に面していない。書の暗い核は住居と工場で、地面は扉だけのことが多い。街名は、その街に開いた店にだけ付ける。"
    }
  }
};
lang = preferredLang();
pointerX = 0, pointerY = 0;
renderer.domElement.addEventListener("pointerdown", (ev) => {
  if (!walkMode) {
    pointerX = ev.clientX;
    pointerY = ev.clientY;
    return;
  }
  if (ev.button !== 0 || lookDrag !== null) return;
  lookDrag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
  try { renderer.domElement.setPointerCapture(ev.pointerId); } catch (e) {}
  ev.preventDefault();
});
renderer.domElement.addEventListener("pointermove", (ev) => {
  if (!walkMode || walkGlide || !lookDrag || ev.pointerId !== lookDrag.id) return;
  const dx = ev.clientX - lookDrag.x;
  const dy = ev.clientY - lookDrag.y;
  lookDrag.x = ev.clientX;
  lookDrag.y = ev.clientY;
  const isTouch = ev.pointerType === "touch" || ev.pointerType === "pen";
  const narrowBoost = isTouch ? Math.min(1.45, Math.max(1.0, 960 / Math.max(320, innerWidth))) : 1.0;
  const sens = (isTouch ? 1.85 : 1.0) * narrowBoost;
  walkYaw -= dx * 0.0028 * sens;
  // Screen y grows downward, and a larger pitch looks down.
  walkPitch += dy * 0.0022 * sens;
  // Look up the buildings (-1.55 rad) and down toward low shopfronts/steps (+0.58 rad).
  walkPitch = Math.max(-1.55, Math.min(0.58, walkPitch));
});
renderer.domElement.addEventListener("pointerup", endLook);
renderer.domElement.addEventListener("pointercancel", endLook);
renderer.domElement.addEventListener("lostpointercapture", endLook);
addEventListener("blur", clearLookDrag);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    walkHeld.clear();
    clearLookDrag();
    if (typeof releaseStick === "function") releaseStick();
  }
});
renderer.domElement.addEventListener("pointerup", (ev) => {
  if (walkMode) return;
  if (Math.hypot(ev.clientX - pointerX, ev.clientY - pointerY) > 8) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  ray.setFromCamera(pointer, camera);
  const livePick = __bus.pickables.filter(m => m && m.visible && m.geometry);
  const massHit = ray.intersectObjects(livePick, false)[0];
  if (!massHit) return;
  const u = recordFromHit(massHit);
  if (!u) return;
  if (portraitSheet()) closeLegend();
  showPick(u);
});
document.getElementById("lang-zh").onclick = () => applyLang("zh");
document.getElementById("lang-en").onclick = () => applyLang("en");
document.getElementById("lang-ja").onclick = () => applyLang("ja");
applyLang(lang);
      },
      // Phase 3 Runtime Stage 3
      () => {
// Rain is a loop of noise, not a recording. The wash is the open shower.
// Under the cages the wash drops back and the drips on zinc come forward.
// The downtown bed is the same kind of noise: traffic low in the street,
// a murmur of voices, a horn, a voice, an engine going by. It has its own
// gain, so a dry sky does not mute it. Night brings that gain down, and a
// shower ducks it under the rain. One switch runs both.
// A browser will not start it until the first gesture, so a drag or a key does.
AUDIO_STORE_SFX = "kwc_sfx_on";
AUDIO_STORE_BGM = "kwc_bgm_on";
rainSound = { on: readAudioPref(AUDIO_STORE_SFX, true), ctx: null, level: 0, cityLevel: 0, nextDrop: 0, low: null, shelter: null, sfxSet: -1 };
bgmState = { on: readAudioPref(AUDIO_STORE_BGM, true), bus: null, lp: null, gainSet: -1, nextStep: 0, step: 0 };
// 1980s Hong Kong lofi / Cantopop-inspired 8-bar procedural BGM (F major / D minor pentatonic, ~76 BPM).
BGM_CHORDS = [
  [233.08, 293.66, 349.23, 440.00], // Bbmaj7
  [220.00, 261.63, 329.63, 392.00], // Am7
  [196.00, 233.08, 293.66, 349.23], // Gm7
  [261.63, 329.63, 392.00, 466.16], // C7
  [293.66, 349.23, 440.00, 523.25], // Dm7
  [233.08, 293.66, 349.23, 440.00], // Bbmaj7
  [196.00, 233.08, 293.66, 349.23], // Gm7
  [261.63, 329.63, 392.00, 440.00]  // C6
];
BGM_BASS = [116.54, 110.00, 98.00, 130.81, 146.83, 116.54, 98.00, 130.81];
BGM_MELODY = [
  // Sparse nostalgic pentatonic motifs (Hz, 0 = rest), 8 steps per bar x 8 bars = 64 eighth-note steps
  587.33, 0, 523.25, 440.00, 0, 392.00, 440.00, 0,
  523.25, 0, 0, 440.00, 392.00, 0, 349.23, 0,
  392.00, 0, 440.00, 0, 523.25, 0, 440.00, 392.00,
  440.00, 0, 0, 0, 392.00, 0, 349.23, 0,
  587.33, 0, 698.46, 587.33, 0, 523.25, 440.00, 0,
  523.25, 0, 440.00, 0, 392.00, 0, 349.23, 0,
  392.00, 440.00, 523.25, 0, 440.00, 0, 392.00, 0,
  349.23, 0, 0, 0, 0, 0, 0, 0
];
stepLightning.white = new THREE.Color(0xd7e4f6);
rainSound.armed = true;
addEventListener("pointerup", armRainSound, true);
addEventListener("click", armRainSound, true);
addEventListener("keydown", armRainSound, true);
document.addEventListener("visibilitychange", function () {
  const ctx = rainSound.ctx;
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else if (audioAnyOn()) resumeRainSound();
});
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
__bus.placeSun(__bus.stepSky.clock);
shadowWarm = 2;
// City face of each kerb. The sidewalk between the wall and the stone stays
// open; the carriageway beyond it does not.
WALK_KERB_N = -2.86;
WALK_KERB_S = 122.86;
// Shared rooftop obstacle pad & parapet inset so landing, spot scans, player movement, and camera boom agree.
ROOF_PAD = 0.14;
ROOF_EDGE = 0.24;
roofBridgeWalk = null;
walkCamState = { yaw: 0, pitch: 0, dist: 3.05, ready: false };
groundPropPool = Object.create(null);
// One studio load for each order in hand. The carrying pose is built for
// one to five of these, so the stack and the arms change together.
RUN_CARGO = {
  grocery: "market_crate", rice: "market_crate", plastic: "market_crate", hardware: "market_crate",
  bottle: "dimsum_stack", hot: "dimsum_stack", candy: "dimsum_stack", bbq: "dimsum_stack",
  dogmeat: "dimsum_stack", fishball: "dimsum_stack", noodle: "dimsum_stack", tofu: "dimsum_stack",
  herbal: "herb_carton", pharmacy: "herb_carton", bonesetter: "herb_carton", dentist: "herb_carton",
  doctor: "herb_carton", barber: "herb_carton", joss: "herb_carton",
  textile: "fabric_bales", electrical: "crt_tv", water: "kerosene_tins"
};
// Runner. A parcel is taken at a counter and handed to a person who is waiting
// at a door or on that building's roof. A finished fare pays its fee and adds
// the seconds still on that fare to the shift. A failed fare takes the goods'
// cost off the purse at once.
RUN_ITEM = {
  grocery: { slots: 1, cost: 7, drop: "keep", rain: false, zh: "雜貨", en: "groceries", ja: "雑貨" },
  rice: { slots: 2, cost: 14, drop: "keep", rain: true, zh: "一包米", en: "a sack of rice", ja: "米袋" },
  bottle: { slots: 1, cost: 8, drop: "keep", rain: false, zh: "奶茶", en: "milk tea", ja: "ミルクティー" },
  hot: { slots: 1, cost: 8, drop: "keep", rain: true, zh: "熱飯盒", en: "a hot bag", ja: "温かい包み" },
  herbal: { slots: 1, cost: 6, drop: "spill", rain: false, zh: "涼茶", en: "herbal tea", ja: "涼茶" },
  candy: { slots: 1, cost: 5, drop: "keep", rain: false, zh: "糖果", en: "sweets", ja: "飴" },
  bbq: { slots: 1, cost: 14, drop: "keep", rain: true, zh: "燒味", en: "roast meat", ja: "焼味" },
  dogmeat: { slots: 1, cost: 16, drop: "keep", rain: true, zh: "一盒", en: "a tied box", ja: "包み" },
  fishball: { slots: 2, cost: 18, drop: "keep", rain: false, zh: "魚蛋", en: "fish balls", ja: "魚団子" },
  noodle: { slots: 2, cost: 16, drop: "keep", rain: true, zh: "麵", en: "noodle sheets", ja: "麺" },
  tofu: { slots: 2, cost: 16, drop: "spill", rain: false, zh: "豆腐", en: "tofu", ja: "豆腐" },
  pharmacy: { slots: 1, cost: 10, drop: "keep", rain: true, zh: "藥包", en: "a paper packet", ja: "薬包" },
  bonesetter: { slots: 1, cost: 8, drop: "keep", rain: false, zh: "跌打酒", en: "a wrapped bottle", ja: "薬瓶" },
  dentist: { slots: 1, cost: 12, drop: "keep", rain: true, zh: "紙包", en: "a wrapped packet", ja: "紙包" },
  doctor: { slots: 1, cost: 12, drop: "keep", rain: true, zh: "紙包", en: "a wrapped packet", ja: "紙包" },
  barber: { slots: 1, cost: 6, drop: "keep", rain: false, zh: "樽仔", en: "a bottle", ja: "瓶" },
  electrical: { slots: 2, cost: 20, drop: "break", rain: false, zh: "光管", en: "a box of tubes", ja: "蛍光灯" },
  hardware: { slots: 1, cost: 9, drop: "keep", rain: false, zh: "一卷繩", en: "a coil of rope", ja: "縄" },
  plastic: { slots: 2, cost: 14, drop: "keep", rain: false, zh: "膠盆", en: "a basin", ja: "たらい" },
  textile: { slots: 2, cost: 16, drop: "keep", rain: true, zh: "一匹布", en: "a bolt of cloth", ja: "反物" },
  joss: { slots: 1, cost: 6, drop: "keep", rain: true, zh: "衣紙", en: "incense and paper", ja: "線香" },
  water: { slots: 2, cost: 8, drop: "spill", rain: false, zh: "兩桶水", en: "two buckets", ja: "桶二つ" }
};
RUN_KIND_ITEM = {
  grocery: ["grocery"], rice: ["rice"], cafe: ["bottle", "bottle", "hot"],
  herbal: ["herbal"], candy: ["candy"], bbq: ["bbq"], dogmeat: ["dogmeat"],
  fishball: ["fishball"], noodle: ["noodle"], tofu: ["tofu"],
  pharmacy: ["pharmacy"], bonesetter: ["bonesetter"], dentist: ["dentist"],
  doctor: ["doctor"], barber: ["barber"], electrical: ["electrical"],
  hardware: ["hardware"], plastic: ["plastic"], textile: ["textile"],
  joss: ["joss"], water: ["water"]
};
RUN_COPY = {
  zh: {
    hint: "標記顏色睇路程 · 一單一個鐘 · 交到人手即刻收錢 · 開工時間唔會停",
    purse: "荷包", take: "攞貨", give: "交貨", lift: "執返起",
    shut: "仲未開舖", ended: "收工喇", full: "手上仲有貨",
    sheet: "呢班工", over: "夠鐘收工", survived: "開工時間", orders: "完成訂單", earn: "呢班實賺",
    done: "交咗貨", none: "一張單都冇", day: "日", days: "日", hour: "個鐘", hours: "個鐘",
    on: "收到錢", late: "遲咗", fail: "送唔切",
    plusTime: "加鐘", plusCash: "有錢收", minusCash: "要扣錢", bumped: "撞到人",
    bonus: "一齊送到", net: "呢班", close: "再嚟過", menu: "主畫面",
    green: "近單", yellow: "過舖", red: "上天台",
    first: "頭一單", ground: "喺地下", roof: "天台", door: "門口",
    stair: "隔籬樓梯", beside: "隔籬門口", from: "攞", keeper: "老細", dest: "訂單目的地"
  },
  en: {
    hint: "The marker color is the length of the fare · one parcel, one clock · the money lands when you hand it over · the shift clock keeps running",
    purse: "Purse", take: "Take", give: "Hand over", lift: "Pick up",
    shut: "Counters are shut", ended: "This shift is over", full: "Hands are full",
    sheet: "This shift", over: "Shift Over", survived: "Shift time", orders: "Completed", earn: "Net earnings",
    done: "Completed", none: "No orders", day: "day", days: "days", hour: "hour", hours: "hours",
    on: "Paid", late: "Late", fail: "Failed",
    plusTime: "Additional time", plusCash: "Additional amount", minusCash: "Amount down", bumped: "Bumped",
    bonus: "Together", net: "Shift", close: "Restart", menu: "Title",
    green: "Short", yellow: "Counter", red: "Roof",
    first: "First job", ground: "On the ground", roof: "Roof", door: "door",
    stair: " stair", beside: " door", from: " from", keeper: " shopkeeper", dest: "Order destination"
  },
  ja: {
    hint: "印の色が距離 · 荷物は一つ、時計は一つ · 渡した瞬間に入る · シフトの時計は止まらない",
    purse: "財布", take: "受け取る", give: "渡す", lift: "拾う",
    shut: "店は閉まっている", ended: "この回は終わり", full: "手がふさがっている",
    sheet: "この回", over: "シフト終了", survived: "稼働時間", orders: "完了件数", earn: "純収入",
    done: "配達完了", none: "配達なし", day: "日", days: "日", hour: "時間", hours: "時間",
    on: "入金", late: "遅れ", fail: "未配達",
    plusTime: "追加時間", plusCash: "追加金額", minusCash: "金額減少", bumped: "ぶつかった",
    bonus: "まとめて", net: "この回", close: "やり直す", menu: "タイトル",
    green: "近い", yellow: "店", red: "屋上",
    first: "最初の一件", ground: "地面", roof: "屋上", door: "扉",
    stair: "脇の階段", beside: "脇の扉", from: "で受け取る", keeper: "の店主", dest: "注文目的地"
  }
};
SHIFT_SECS = 120;
START_PURSE = 0;
FARE_BASE = { green: 12, yellow: 22, red: 36 };
run = {
  purse: START_PURSE, day: false, ended: false, sheet: false, intro: 3,
  jobs: [], slips: [], runs: [], openRun: null, shops: null,
  seq: 1, speed: 0, wasFast: false, fastAt: -10, dropCool: 0,
  boxMat: null, layAt: 0,
  shift: SHIFT_SECS, earned: 0, log: [], timeFlash: 0, cashFlash: 0, cashDown: false,
  notices: [], bursts: [], noteSeq: 1
};
RUN_SHOP_NAMES = {
  dentist: { en: "Dentist", ja: "歯科" },
  doctor: { en: "Clinic", ja: "医院" },
  pharmacy: { en: "Dispensary", ja: "薬房" },
  bonesetter: { en: "Bonesetter", ja: "跌打" },
  herbal: { en: "Herbal Tea", ja: "涼茶店" },
  grocery: { en: "Grocer", ja: "雑貨店" },
  rice: { en: "Rice Shop", ja: "米屋" },
  cafe: { en: "Cafe", ja: "氷室" },
  barber: { en: "Barber", ja: "理髪店" },
  electrical: { en: "Electrical", ja: "電器店" },
  hardware: { en: "Hardware", ja: "金物店" },
  mahjong: { en: "Mahjong", ja: "麻雀荘" },
  paikau: { en: "Pai Kau", ja: "牌九" },
  dogmeat: { en: "Stall", ja: "屋台" },
  fishball: { en: "Fish Ball Works", ja: "魚団子工場" },
  noodle: { en: "Noodle Works", ja: "製麺所" },
  bbq: { en: "Roast Meat", ja: "焼味店" },
  tofu: { en: "Tofu Shop", ja: "豆腐屋" },
  candy: { en: "Sweets", ja: "菓子屋" },
  plastic: { en: "Plastics", ja: "プラスチック工場" },
  textile: { en: "Weaving", ja: "織物工場" },
  joss: { en: "Joss Shop", ja: "線香店" },
  water: { en: "Water Room", ja: "水場" }
};
RUN_TIERS = {
  green:  { minD: 16, maxD: 58,  targetD: 34, baseMin: 12, baseMax: 18 },
  yellow: { minD: 38, maxD: 118, targetD: 72, baseMin: 22, baseMax: 34 },
  red:    { minD: 45, maxD: 165, targetD: 96, baseMin: 36, baseMax: 56 }
};
// A hair past eight, so the hour label does not fall back to seven.
DAY_START = (8 + 1e-4) / 24;
runBurstPool = [];
runFxDomPool = { time: null, cash: null };
// After the handoff the receiver stays at the door on the standing idle.
// They leave the scene once the player is NPC_AWAY from that spot, like every other NPC.
RECEIVER_VIEW_MAX = 48;
RECEIVER_DROP_DIST = 54;
runArrowPool = [];
// Nearby is a short stretch of lane, not the whole block. Standing receivers
// turn on their feet. A seated shopkeeper stays in the chair and looks over.
RECEIVER_NEAR = 9;
runHoloPool = [];
HOLO_SHOW_DIST = 40;
HOLO_PARK_DIST = 46;
// Lazy 0.5 m walkable alley navigation grid + 8-connected A* pathfinder with string-pulling
// so narrow 1.0–1.4 m alleys stay connected and HUD arrows, minimap routes, and timers follow real alleys.
runNav = {
  x0: -4, z0: -4, step: 0.5, w: 436, h: 256,
  grid: null, gScore: null, parent: null, stamp: null, runId: 0,
  heapIdx: [], heapF: []
};
runArrowDomPool = null;
document.getElementById("run-prompt").addEventListener("click", function (e) {
  e.preventDefault();
  e.stopPropagation();
  runUse();
  e.currentTarget.blur();
});
document.getElementById("run-sheet-close").addEventListener("click", function (e) {
  e.preventDefault();
  run.sheet = false;
  if (!run.ended) runOpenDay(performance.now() * 0.001, true);
  else {
    runForgetJobs();
    run.runs = [];
    run.openRun = null;
  }
  runPaint();
});
document.getElementById("run-sheet-menu").addEventListener("click", function (e) {
  e.preventDefault();
  runReturnToTitle();
});
// The map sits at the top right, under the settings gear. The mark points
// straight up, and the streets turn with the way the runner is facing.
// Looking around does not turn the map. A cell stays dark until the runner
// has stood within sight of it, and that stays for the session. Parcel marks
// draw over the fog.
miniMap = {
  x0: -10,
  z0: -14,
  x1: SITE_W + 10,
  z1: SITE_D + 10,
  ppm: 4,
  cell: 0.5,
  reach: 10,
  span: 42,
  lastX: null,
  lastZ: null
};
document.getElementById("roof-go").onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (roofStay) {
    const exDoor = roofExitNear();
    if (exDoor) leaveRoof(false, exDoor);
  } else if (roofOffer) enterRoof(roofOffer);
  syncRoofButton();
  e.currentTarget.blur();
};
ONBOARD_STORE_KEY = "kwc_onboard_seen";
onboardSeenMem = false;
(function wireOnboard() {
  const goBtn = document.getElementById("onboard-go");
  const scrim = document.getElementById("onboard-scrim");
  if (goBtn) goBtn.onclick = (e) => {
    e.preventDefault();
    finishOnboardAndStart();
    e.currentTarget.blur();
  };
  if (scrim) scrim.onclick = () => finishOnboardAndStart();
  window.addEventListener("keydown", (e) => {
    const layer = document.getElementById("onboard-layer");
    if (!layer || layer.hidden) return;
    if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
      e.preventDefault();
      finishOnboardAndStart();
    }
  });
})();
document.getElementById("start").onclick = (e) => {
  dismissTitles();
  if (!hasSeenOnboard()) setOnboard(true);
  else beginDelivery();
  e.currentTarget.blur();
};
stickEl = document.getElementById("walk-stick");
stickKnob = stickEl.querySelector("i");
stickVec = { x: 0, y: 0 };
stickPointer = null;
stickRect = null;
stickEl.addEventListener("pointerdown", (ev) => {
  if (!walkMode || stickPointer !== null) return;
  ev.preventDefault();
  ev.stopPropagation();
  stickPointer = ev.pointerId;
  try { stickEl.setPointerCapture(ev.pointerId); } catch (e) {}
  readStickRect();
  stickFromEvent(ev);
});
stickEl.addEventListener("pointermove", (ev) => {
  if (ev.pointerId !== stickPointer) return;
  ev.preventDefault();
  stickFromEvent(ev);
});
stickEl.addEventListener("pointerup", stickUp);
stickEl.addEventListener("pointercancel", stickUp);
stickEl.addEventListener("lostpointercapture", stickUp);
addEventListener("blur", releaseStick);
addEventListener("resize", () => { stickRect = null; });

// The Kai Fong sheet is a rectangle, so the city matrix does not lean.
// The counter-shear stays in place and is a no-op while SHEAR is 0.
__bus.city.matrixAutoUpdate = false;
__bus.city.matrix.set(
  1, 0, SHEAR_K, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1
);
__bus.city.add(__bus.roads);
__bus.city.add(__bus.capGroup);
__bus.city.add(__bus.widthGroup);
__bus.city.add(__bus.labelGroup);
[__bus.smokes, __bus.lamps, __bus.lampBulbs, __bus.laundry, __bus.drips, __bus.walkers].forEach(list => {
  list.forEach(obj => { if (obj) __bus.city.add(obj); });
});
if (__bus.streetLamps.meshes) __bus.streetLamps.meshes.forEach(mesh => __bus.city.add(mesh));
__bus.windows.userData.keepShear = true;
__bus.city.add(__bus.windows);
      },
      // Phase 3 Runtime Stage 4
      () => {
bakeWalk();
      },
      // Phase 3 Runtime Stage 5
      () => {
seatRoofDoors();
buildRoofLinks();
      },
      // Phase 3 Runtime Stage 6
      () => {
canvasReleasePass = 0;
canvasReleaseWalk = false;
      },
      // Phase 3 Runtime Stage 7
      () => {
syncPace();
      },
      // Phase 3 Runtime Stage 8
      () => {
tick();
  requestAnimationFrame(dismissBoot);
      }
    ];

    this._markReady = () => {
      runtimeReady = true;
    };

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  mount() {
    const { world, entities, streaming } = this.context;
    world.textures.init();
    world.lighting.init();
    world.shops.init();
    world.tenements.init();
    world.traffic.init();
    world.atmosphere.init();
    entities.rigs.init();
    entities.crowd.init();
    entities.alleyEvents.init();
    streaming.batchPacker.init();
    streaming.culler.init();
    streaming.streams.init();
    this.init();

    this.runStage(0);
    world.lighting.runStage(0);
    world.tenements.runStage(0);
    world.lighting.runStage(1);
    world.tenements.runStage(1);
    world.lighting.runStage(2);
    world.tenements.runStage(2);
    world.textures.runStage(0);
    world.tenements.runStage(3);
    world.shops.runStage(0);
    world.tenements.runStage(4);
    this.runStage(1);
    world.textures.runStage(1);
    world.tenements.runStage(5);
    world.traffic.runStage(0);
    world.tenements.runStage(6);
    this.runStage(2);
    world.atmosphere.runStage(0);
    world.tenements.runStage(7);
    world.atmosphere.runStage(1);
    world.tenements.runStage(8);
    entities.crowd.runStage(0);
    entities.rigs.runStage(0);
    entities.crowd.runStage(1);
    entities.alleyEvents.runStage(0);
    entities.crowd.runStage(2);
    entities.rigs.runStage(1);
    entities.crowd.runStage(3);
    entities.alleyEvents.runStage(1);
    entities.crowd.runStage(4);
    world.atmosphere.runStage(2);
    this.runStage(3);
    entities.crowd.runStage(5);
    this.runStage(4);
    world.tenements.runStage(9);
    this.runStage(5);
    world.tenements.runStage(10);
    streaming.batchPacker.runStage(0);
    streaming.culler.runStage(0);
    streaming.streams.runStage(0);
    streaming.batchPacker.runStage(1);
    streaming.streams.runStage(1);
    streaming.batchPacker.runStage(2);
    world.atmosphere.runStage(3);
    entities.alleyEvents.runStage(2);
    world.lighting.runStage(3);
    world.textures.runStage(2);
    this.runStage(6);
    world.lighting.runStage(4);
    world.traffic.runStage(1);
    streaming.culler.runStage(1);
    world.lighting.runStage(5);
    this.runStage(7);
    streaming.batchPacker.runStage(3);
    streaming.streams.runStage(2);
    this.runStage(8);

    this._markReady();
  }

  dispose() {
    if (this._unbindContext) {
      this._unbindContext();
      this._unbindContext = null;
    }
  }
}
