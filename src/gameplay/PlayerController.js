// Aerial/street camera & player locomotion controller: keyboard, pointer look/drag, virtual thumbstick, glides, and rooftop transitions.

import { SITE_W, SITE_D, ROOF_H, SHEAR_K, ISO_AIR_FOV } from "../config/CityConstants.js";
export class PlayerController {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerGameplay("player", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const handset = this.context.device.handset;
    const renderer = this.context.renderEngine.renderer;
    const camera = this.context.renderEngine.camera;
    const controls = this.context.renderEngine.controls;
    const dismissTitles = () => this.context.boot.dismissTitles();
    let walkMode, deliveryOn, walkYaw, walkPitch, walkX, walkZ, walkHeld, lookDrag;
    let walkReturn, CHAPTER, along, zoneViews, ENTRY_NPC_CLEAR_R, walkGlide, walkPinned, walkHome;
    let viewGlide, views, airHeld, streetNote, ray, pointer, pointerX, pointerY;
    let walkCamState, stickEl, stickKnob, stickVec, stickPointer, stickRect;


// No place chosen. Both screens open on the north pavement, Tung Tau Tsuen
// Road to the right, looking west along the dental boards. Clear of the
// north kerb and of the east corner of the wall.
function walkEntryPose() {
  return { x: 158, z: -1.85, yaw: 1.62, pitch: 0, fov: __bus.portraitSheet() ? 66 : 62 };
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
    glide.trackAim = __bus.portraitSheet();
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
  __bus.activeZone = null;
  __bus.activePick = null;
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
  __bus.focusViewButton();
}

function walkKey(code) {
  return code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD"
    || code === "ArrowUp" || code === "ArrowDown" || code === "ArrowLeft" || code === "ArrowRight"
    || code === "ShiftLeft" || code === "ShiftRight";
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
  if (hintEl) hintEl.textContent = deliveryOn ? __bus.t("hintWalk") : __bus.t("hint");
  __bus.fitRunHub();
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
  if (__bus.roofStay && !on) leaveRoof(true);
  if (on === walkMode) return;
  viewGlide = null;
  walkMode = on;
  __bus.syncPace();
  __bus.applyCityLod(on);
  if (!on) purgeStreetCast();
  if (!on) {
    releaseStick();
    if (__bus.run.rider) __bus.run.rider.visible = false;
  }
  if (on) {
    __bus.setSettings(false);
    __bus.closeLegend();
    __bus.closeCard();
    const section = document.getElementById("section");
    const floor = document.getElementById("floor");
    if (section) section.value = 100;
    if (floor) floor.value = 14;
    __bus.setSection(1);
    __bus.setFloor(14);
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
      const spot = __bus.walkClear(place.stand[0] + SHEAR_K * place.stand[1], place.stand[1]);
      x = spot.x;
      z = spot.z;
      yaw = place.yaw;
      pitch = -0.04;
      fov = 62;
      walkPinned = true;
      walkHome = null;
    } else {
      const pose = walkEntryPose();
      const spot = __bus.walkClear(pose.x, pose.z);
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
    __bus.roofBridgeWalk = null;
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
  __bus.fitDockText();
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

function walkFovTarget() {
  const aspect = camera.aspect || (innerWidth / Math.max(1, innerHeight));
  // Keep 56 deg vertical FOV on landscape; smoothly widen up to 72 deg on portrait screens.
  const t = Math.min(1, Math.max(0, (1.2 - aspect) / 0.65));
  return 56 + t * 16;
}

function runCamPos(x, z, yaw, pitch, forcedDist) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const foot = __bus.roofStay ? __bus.roofStay.y : __bus.groundFootAt(x, z);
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
    const blocked = __bus.roofStay
      ? __bus.roofCamBlocked(sx, sz, pivotY + sp * d)
      : __bus.walkBlocked(sx, sz, { pad: 0.16, bodies: false, clutter: false, sleepers: false });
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

function enterRoof(door) {
  if (!door || !door.live || __bus.roofStay) return;
  __bus.roofBridgeWalk = null;
  __bus.roofStay = {
    deck: door.deck, door: door, y: door.deck.y, blocks: door.deck.blocks,
    x0: door.deck.x + __bus.ROOF_EDGE, z0: door.deck.z + __bus.ROOF_EDGE,
    x1: door.deck.x + door.deck.w - __bus.ROOF_EDGE, z1: door.deck.z + door.deck.d - __bus.ROOF_EDGE
  };
  walkX = door.upX;
  walkZ = door.upZ;
  walkYaw = door.upYaw != null ? door.upYaw : door.inYaw;
  const need = door.deck.y + 4.5;
  if (__bus.floorPlane.constant < need) __bus.floorPlane.constant = need;
  placeWalkEye(0, true);
  __bus.spawnRoofVisit();
  __bus.playRunSfx("stair", "up");
}

function leaveRoof(keepEye, exitDoor) {
  __bus.roofBridgeWalk = null;
  if (!__bus.roofStay) return;
  __bus.clearRoofVisit();
  const door = exitDoor || __bus.roofStay.door;
  __bus.roofStay = null;
  walkX = door.x;
  walkZ = door.z;
  walkYaw = door.outYaw;
  __bus.setFloor(14);
  if (!keepEye) __bus.playRunSfx("stair", "down");
  if (!keepEye && walkMode && !walkGlide) placeWalkEye(0, true);
}

function placeRoofExit() {
  const btn = document.getElementById("roof-go");
  if (!btn || btn.hidden || !btn.classList.contains("exit")) return;
  const ub = __bus.uiBounds();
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
  const exitNear = __bus.roofStay ? __bus.roofExitNear() : null;
  __bus.roofOffer = __bus.roofStay ? null : __bus.roofDoorNear();
  const show = walkMode && !walkGlide && !(typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet) && (!!exitNear || !!__bus.roofOffer);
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
    const key = __bus.roofStay ? "exitBtn" : "enterBtn";
    const label = __bus.t(key);
    if (btn.getAttribute("aria-label") !== label) btn.setAttribute("aria-label", label);
    if (btn.hasAttribute("data-i18n")) btn.removeAttribute("data-i18n");
    const lblEl = btn.querySelector(".prompt-label");
    if (lblEl && lblEl.textContent !== label) lblEl.textContent = label;
    if (__bus.roofStay) {
      const enteringExit = btn.hidden || !btn.classList.contains("exit");
      btn.classList.remove("enter");
      btn.classList.add("on", "exit");
      btn.hidden = false;
      if (enteringExit || syncRoofButton.layoutGen !== __bus.hudLayoutGen) {
        syncRoofButton.layoutGen = __bus.hudLayoutGen;
        placeRoofExit();
      }
    } else {
      btn.classList.remove("exit");
      btn.classList.add("on", "enter");
      btn.hidden = false;
      btn.style.bottom = "";
      const y = __bus.GROUND_Y + __bus.WALK_EYE * 0.62;
      if (!__bus.placeFloatingPrompt(btn, __bus.roofOffer.x, y, __bus.roofOffer.z, 0.5)) hide();
    }
  }
  const sig = (btn.hidden ? "0" : "1") + btn.className + (btn.getAttribute("aria-label") || "");
  if (sig !== syncRoofButton.sig) {
    syncRoofButton.sig = sig;
    __bus.fitRunHub();
  }
}


function stepWalk(dt) {
  if (__bus.runPaused() || __bus.run.sheet) return;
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
      __bus.runPlaceRider(dt, false, 0);
    } else __bus.runPlaceRider(dt, false, 0);
    return;
  }
  if (__bus.roofBridgeWalk && __bus.roofStay) {
    const bw = __bus.roofBridgeWalk;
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
    __bus.roofStay.y = footY;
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
      __bus.roofStay = {
        deck: next, door: bw.exitDoor, y: next.y, blocks: next.blocks,
        x0: next.x + __bus.ROOF_EDGE, z0: next.z + __bus.ROOF_EDGE,
        x1: next.x + next.w - __bus.ROOF_EDGE, z1: next.z + next.d - __bus.ROOF_EDGE,
        kidsOut: __bus.roofStay ? __bus.roofStay.kidsOut : bw.prevKidsOut
      };
      walkX = bw.toX;
      walkZ = bw.toZ;
      __bus.roofBridgeWalk = null;
      if (!bw.preSpawned && (bw.prevCluster < 0 || bw.prevCluster !== next.cluster || (__bus.roofKidsOut() && !__bus.roofVisit.length))) {
        __bus.spawnRoofVisit({ hiddenOnly: true });
      }
    }
    __bus.runNoteMove(travel, dt);
    placeWalkEye(dt);
    __bus.runPlaceRider(dt, travel > 1e-5, travel, ux, uz);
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
    const speed = __bus.runSpeed(quicker, push);
    const x0 = walkX, z0 = walkZ;
    ux = mx / len;
    uz = mz / len;
    // Short slices, so a sprint frame cannot jump a narrow mouth or a post.
    const slice = Math.max(__bus.WALK_R, 0.06);
    let left = speed * dt;
    while (left > 1e-4) {
      const s = Math.min(left, slice);
      const nx = walkX + ux * s;
      const nz = walkZ + uz * s;
      if (__bus.roofStay) {
        const hitX = __bus.roofBlocked(nx, walkZ, { fromX: walkX, fromZ: walkZ });
        if (!hitX) walkX = nx;
        const hitZ = __bus.roofBlocked(walkX, nz, { fromX: walkX, fromZ: walkZ });
        if (!hitZ) walkZ = nz;
        const nearEdge = nx < __bus.roofStay.x0 + 0.18 || nx > __bus.roofStay.x1 - 0.18 || nz < __bus.roofStay.z0 + 0.18 || nz > __bus.roofStay.z1 - 0.18;
        if ((hitX || hitZ || nearEdge) && __bus.tryRoofCross(nx, nz, ux, uz)) break;
      } else {
        if (__bus.walkInside(nx, walkZ) && !__bus.walkBlocked(nx, walkZ, { fromX: walkX, fromZ: walkZ })) walkX = nx;
        if (__bus.walkInside(walkX, nz) && !__bus.walkBlocked(walkX, nz, { fromX: walkX, fromZ: walkZ })) walkZ = nz;
      }
      left -= s;
    }
    travel = Math.hypot(walkX - x0, walkZ - z0);
  }
  __bus.runNoteMove(travel, dt);
  {
    placeWalkEye(dt);
    __bus.runPlaceRider(dt, len > 0, travel, ux, uz);
  }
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

    this.context.expose({
      walkEntryPose: { get: () => walkEntryPose, enumerable: true, configurable: true },
      nearEntrySpot: { get: () => nearEntrySpot, enumerable: true, configurable: true },
      clearNpcsAtEntry: { get: () => clearNpcsAtEntry, enumerable: true, configurable: true },
      walkFacing: { get: () => walkFacing, enumerable: true, configurable: true },
      beginWalkGlide: { get: () => beginWalkGlide, enumerable: true, configurable: true },
      beginViewGlide: { get: () => beginViewGlide, enumerable: true, configurable: true },
      stepViewGlide: { get: () => stepViewGlide, enumerable: true, configurable: true },
      isoAir: { get: () => isoAir, enumerable: true, configurable: true },
      go: { get: () => go, enumerable: true, configurable: true },
      walkKey: { get: () => walkKey, enumerable: true, configurable: true },
      clearLookDrag: { get: () => clearLookDrag, enumerable: true, configurable: true },
      recordFromHit: { get: () => recordFromHit, enumerable: true, configurable: true },
      syncStreetChrome: { get: () => syncStreetChrome, enumerable: true, configurable: true },
      setWalk: { get: () => setWalk, enumerable: true, configurable: true },
      purgeStreetCast: { get: () => purgeStreetCast, enumerable: true, configurable: true },
      setStreet: { get: () => setStreet, enumerable: true, configurable: true },
      applyWalkGlide: { get: () => applyWalkGlide, enumerable: true, configurable: true },
      walkFovTarget: { get: () => walkFovTarget, enumerable: true, configurable: true },
      runCamPos: { get: () => runCamPos, enumerable: true, configurable: true },
      placeWalkEye: { get: () => placeWalkEye, enumerable: true, configurable: true },
      enterRoof: { get: () => enterRoof, enumerable: true, configurable: true },
      leaveRoof: { get: () => leaveRoof, enumerable: true, configurable: true },
      placeRoofExit: { get: () => placeRoofExit, enumerable: true, configurable: true },
      syncRoofButton: { get: () => syncRoofButton, enumerable: true, configurable: true },
      stepWalk: { get: () => stepWalk, enumerable: true, configurable: true },
      placeStick: { get: () => placeStick, enumerable: true, configurable: true },
      releaseStick: { get: () => releaseStick, enumerable: true, configurable: true },
      walkMode: { get: () => walkMode, set: (v) => { walkMode = v; }, enumerable: true, configurable: true },
      deliveryOn: { get: () => deliveryOn, set: (v) => { deliveryOn = v; }, enumerable: true, configurable: true },
      walkYaw: { get: () => walkYaw, set: (v) => { walkYaw = v; }, enumerable: true, configurable: true },
      walkPitch: { get: () => walkPitch, set: (v) => { walkPitch = v; }, enumerable: true, configurable: true },
      walkX: { get: () => walkX, set: (v) => { walkX = v; }, enumerable: true, configurable: true },
      walkZ: { get: () => walkZ, set: (v) => { walkZ = v; }, enumerable: true, configurable: true },
      walkHeld: { get: () => walkHeld, set: (v) => { walkHeld = v; }, enumerable: true, configurable: true },
      lookDrag: { get: () => lookDrag, set: (v) => { lookDrag = v; }, enumerable: true, configurable: true },
      walkReturn: { get: () => walkReturn, set: (v) => { walkReturn = v; }, enumerable: true, configurable: true },
      walkGlide: { get: () => walkGlide, set: (v) => { walkGlide = v; }, enumerable: true, configurable: true },
      walkPinned: { get: () => walkPinned, set: (v) => { walkPinned = v; }, enumerable: true, configurable: true },
      walkHome: { get: () => walkHome, set: (v) => { walkHome = v; }, enumerable: true, configurable: true },
      viewGlide: { get: () => viewGlide, set: (v) => { viewGlide = v; }, enumerable: true, configurable: true },
      views: { get: () => views, set: (v) => { views = v; }, enumerable: true, configurable: true },
      airHeld: { get: () => airHeld, set: (v) => { airHeld = v; }, enumerable: true, configurable: true },
      walkCamState: { get: () => walkCamState, set: (v) => { walkCamState = v; }, enumerable: true, configurable: true },
      stickVec: { get: () => stickVec, set: (v) => { stickVec = v; }, enumerable: true, configurable: true },
      CHAPTER: { get: () => CHAPTER, set: (v) => { CHAPTER = v; }, enumerable: true, configurable: true },
      zoneViews: { get: () => zoneViews, set: (v) => { zoneViews = v; }, enumerable: true, configurable: true },
      ENTRY_NPC_CLEAR_R: { get: () => ENTRY_NPC_CLEAR_R, set: (v) => { ENTRY_NPC_CLEAR_R = v; }, enumerable: true, configurable: true },
      aim: { get: () => aim, enumerable: true, configurable: true },
      viewDefault: { get: () => viewDefault, enumerable: true, configurable: true },
      streetNote: { get: () => streetNote, set: (v) => { streetNote = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      walkEntryPose,
      nearEntrySpot,
      clearNpcsAtEntry,
      walkFacing,
      beginWalkGlide,
      beginViewGlide,
      stepViewGlide,
      isoAir,
      go,
      walkKey,
      clearLookDrag,
      recordFromHit,
      syncStreetChrome,
      setWalk,
      purgeStreetCast,
      setStreet,
      applyWalkGlide,
      walkFovTarget,
      runCamPos,
      placeWalkEye,
      enterRoof,
      leaveRoof,
      placeRoofExit,
      syncRoofButton,
      stepWalk,
      placeStick,
      releaseStick
    };
    Object.defineProperties(this, {
      walkMode: { get: () => walkMode, set: (v) => { walkMode = v; }, enumerable: true, configurable: true },
      deliveryOn: { get: () => deliveryOn, set: (v) => { deliveryOn = v; }, enumerable: true, configurable: true },
      walkYaw: { get: () => walkYaw, set: (v) => { walkYaw = v; }, enumerable: true, configurable: true },
      walkPitch: { get: () => walkPitch, set: (v) => { walkPitch = v; }, enumerable: true, configurable: true },
      walkX: { get: () => walkX, set: (v) => { walkX = v; }, enumerable: true, configurable: true },
      walkZ: { get: () => walkZ, set: (v) => { walkZ = v; }, enumerable: true, configurable: true },
      walkHeld: { get: () => walkHeld, set: (v) => { walkHeld = v; }, enumerable: true, configurable: true },
      lookDrag: { get: () => lookDrag, set: (v) => { lookDrag = v; }, enumerable: true, configurable: true },
      walkReturn: { get: () => walkReturn, set: (v) => { walkReturn = v; }, enumerable: true, configurable: true },
      walkGlide: { get: () => walkGlide, set: (v) => { walkGlide = v; }, enumerable: true, configurable: true },
      walkPinned: { get: () => walkPinned, set: (v) => { walkPinned = v; }, enumerable: true, configurable: true },
      walkHome: { get: () => walkHome, set: (v) => { walkHome = v; }, enumerable: true, configurable: true },
      viewGlide: { get: () => viewGlide, set: (v) => { viewGlide = v; }, enumerable: true, configurable: true },
      views: { get: () => views, set: (v) => { views = v; }, enumerable: true, configurable: true },
      airHeld: { get: () => airHeld, set: (v) => { airHeld = v; }, enumerable: true, configurable: true },
      walkCamState: { get: () => walkCamState, set: (v) => { walkCamState = v; }, enumerable: true, configurable: true },
      stickVec: { get: () => stickVec, set: (v) => { stickVec = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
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
      },
      // Stage 1
      () => {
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
  if (walkMode && !__bus.run.sheet && !__bus.runPaused() && walkKey(e.code)) {
    walkHeld.add(e.code);
    e.preventDefault();
  }
  if (e.repeat) return;
  if (e.key === "Escape") { __bus.setSettings(false); __bus.setLegend(false); __bus.closeCard(); return; }
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
  if (e.key === "1" && !deliveryOn) go("air");
  if (e.code === "KeyF") { __bus.runUse(); e.preventDefault(); }
  if (e.code === "KeyE" && walkMode && !walkGlide && !__bus.run.sheet && !__bus.runPaused()) {
    if (__bus.roofStay) {
      const exDoor = __bus.roofExitNear();
      if (exDoor) { leaveRoof(false, exDoor); syncRoofButton(); e.preventDefault(); }
    } else if (__bus.roofOffer) { enterRoof(__bus.roofOffer); syncRoofButton(); e.preventDefault(); }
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
      },
      // Stage 2
      () => {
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
  if (__bus.portraitSheet()) __bus.closeLegend();
  __bus.showPick(u);
});
      },
      // Stage 3
      () => {
walkCamState = { yaw: 0, pitch: 0, dist: 3.05, ready: false };
      },
      // Stage 4
      () => {
document.getElementById("roof-go").onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (__bus.roofStay) {
    const exDoor = __bus.roofExitNear();
    if (exDoor) leaveRoof(false, exDoor);
  } else if (__bus.roofOffer) enterRoof(__bus.roofOffer);
  syncRoofButton();
  e.currentTarget.blur();
};
      },
      // Stage 5
      () => {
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
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  walkEntryPose(...args) {
    if (!this._initialized) this.init();
    return this._api.walkEntryPose(...args);
  }

  nearEntrySpot(...args) {
    if (!this._initialized) this.init();
    return this._api.nearEntrySpot(...args);
  }

  clearNpcsAtEntry(...args) {
    if (!this._initialized) this.init();
    return this._api.clearNpcsAtEntry(...args);
  }

  walkFacing(...args) {
    if (!this._initialized) this.init();
    return this._api.walkFacing(...args);
  }

  beginWalkGlide(...args) {
    if (!this._initialized) this.init();
    return this._api.beginWalkGlide(...args);
  }

  beginViewGlide(...args) {
    if (!this._initialized) this.init();
    return this._api.beginViewGlide(...args);
  }

  stepViewGlide(...args) {
    if (!this._initialized) this.init();
    return this._api.stepViewGlide(...args);
  }

  isoAir(...args) {
    if (!this._initialized) this.init();
    return this._api.isoAir(...args);
  }

  go(...args) {
    if (!this._initialized) this.init();
    return this._api.go(...args);
  }

  walkKey(...args) {
    if (!this._initialized) this.init();
    return this._api.walkKey(...args);
  }

  clearLookDrag(...args) {
    if (!this._initialized) this.init();
    return this._api.clearLookDrag(...args);
  }

  recordFromHit(...args) {
    if (!this._initialized) this.init();
    return this._api.recordFromHit(...args);
  }

  syncStreetChrome(...args) {
    if (!this._initialized) this.init();
    return this._api.syncStreetChrome(...args);
  }

  setWalk(...args) {
    if (!this._initialized) this.init();
    return this._api.setWalk(...args);
  }

  purgeStreetCast(...args) {
    if (!this._initialized) this.init();
    return this._api.purgeStreetCast(...args);
  }

  setStreet(...args) {
    if (!this._initialized) this.init();
    return this._api.setStreet(...args);
  }

  applyWalkGlide(...args) {
    if (!this._initialized) this.init();
    return this._api.applyWalkGlide(...args);
  }

  walkFovTarget(...args) {
    if (!this._initialized) this.init();
    return this._api.walkFovTarget(...args);
  }

  runCamPos(...args) {
    if (!this._initialized) this.init();
    return this._api.runCamPos(...args);
  }

  placeWalkEye(...args) {
    if (!this._initialized) this.init();
    return this._api.placeWalkEye(...args);
  }

  enterRoof(...args) {
    if (!this._initialized) this.init();
    return this._api.enterRoof(...args);
  }

  leaveRoof(...args) {
    if (!this._initialized) this.init();
    return this._api.leaveRoof(...args);
  }

  placeRoofExit(...args) {
    if (!this._initialized) this.init();
    return this._api.placeRoofExit(...args);
  }

  syncRoofButton(...args) {
    if (!this._initialized) this.init();
    return this._api.syncRoofButton(...args);
  }

  stepWalk(...args) {
    if (!this._initialized) this.init();
    return this._api.stepWalk(...args);
  }

  placeStick(...args) {
    if (!this._initialized) this.init();
    return this._api.placeStick(...args);
  }

  releaseStick(...args) {
    if (!this._initialized) this.init();
    return this._api.releaseStick(...args);
  }
}
