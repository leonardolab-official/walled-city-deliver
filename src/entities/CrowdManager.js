// Alley walkers, dynamic sightline-occluded street crowd, perimeter pavement pedestrians, shopkeepers, and bicycle riders.

import { SHEAR_K } from "../config/CityConstants.js";
export class CrowdManager {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerEntity("crowd", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const pace = this.context.pace;
    const camera = this.context.renderEngine.camera;
    let walkers, cityFolk, GROUND_Y, citizenPool, citizenPoolOrder, CITIZEN_POOL_MAX, CITIZEN_POOL_PER_ID, GANG_PHRASE;
    let GREET_CHANCE, LOOK_CHANCE, MEET_D2, KEEPER_MEET_D2, brollyAim, brollyTuck, streetPaths, KEEPER_LOOK;
    let KEEPER_ALT, keepers, keeperPosts, keeperByShopPost, keeperView, KEEPER_SIT_HIP, KEEPER_SIT_THIGH, KEEPER_SIT_KNEE;
    let disposeOwnedSet, DISPOSE_TEX_SLOTS, FIGURE_LIMB, FIGURE_GRACE, NPC_AWAY, NPC_VIEW_REACH, NPC_HOLD_REACH, FIGURE_CLEAR;
    let TOP_FIG_CAP, FLOW_ANCHOR, FLOW_SIM, FLOW_MESH, FLOW_DROP, FLOW_RING_NEAR, FLOW_RING_FAR, FLOW_GAP;
    let flowAnchors, shopsHourFlip, shopHourStamp, PAVEMENT_VIEW_SHOW, PAVEMENT_VIEW_HIDE;


function groundFootAt(x, z) {
  const top = __bus.pourTopAt(x, z);
  if (top >= 0.24) return GROUND_Y;
  if (top > 0.05) return top + 0.005;
  return 0.015;
}


function bakeDirect(group, skip) {
  const buckets = new Map();
  const kids = group.children.slice();
  for (let i = 0; i < kids.length; i++) {
    const obj = kids[i];
    if (!obj.isMesh || obj.isInstancedMesh || obj.children.length) continue;
    if (skip && skip.has(obj)) continue;
    const mat = obj.material;
    if (!mat || Array.isArray(mat) || mat.transparent || !obj.geometry || !obj.geometry.attributes.position || !obj.geometry.attributes.normal) continue;
    const key = mat.uuid + ":" + (obj.renderOrder || 0) + ":" + (obj.castShadow ? 1 : 0);
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, bucket = { mat: mat, order: obj.renderOrder || 0, cast: obj.castShadow, receive: obj.receiveShadow, list: [] });
    bucket.list.push(obj);
  }
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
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
      mesh.updateMatrix();
      const g = mesh.geometry;
      const pa = g.attributes.position.array;
      const na = g.attributes.normal.array;
      const ua = g.attributes.uv && g.attributes.uv.array;
      const ia = g.index && g.index.array;
      const n = g.attributes.position.count;
      nm.getNormalMatrix(mesh.matrix);
      for (let p = 0; p < n; p++) {
        v.fromArray(pa, p * 3).applyMatrix4(mesh.matrix);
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
      group.remove(mesh);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    if (bucket.mat.normalMap) __bus.addTangents(geo);
    // Merged buffers belong to this figure. Shared voxel geos stay unmarked
    // so a shopkeeper can be dropped without freeing anyone else's body.
    geo.userData.own = 1;
    const mesh = new THREE.Mesh(geo, bucket.mat);
    mesh.renderOrder = bucket.order;
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    group.add(mesh);
  });
}

function bakeTree(group) {
  const nested = [];
  for (let i = 0; i < group.children.length; i++) {
    if (!group.children[i].isMesh) nested.push(group.children[i]);
  }
  bakeDirect(group);
  for (let i = 0; i < nested.length; i++) bakeTree(nested[i]);
}

function resetCitizenRig(fig, wear) {
  fig.visible = true;
  fig.position.set(0, 0, 0);
  fig.rotation.set(0, 0, 0);
  fig.scale.setScalar(__bus.FIG_SCALE);
  fig.matrixAutoUpdate = true;
  fig.updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
  for (let i = 0; i < fig.children.length; i++) {
    const ch = fig.children[i];
    if (ch && (ch.name === "figContact" || (ch.isMesh && ch.position.y < 0.05))) ch.visible = true;
  }
  const pack = fig.studio;
  if (pack) {
    if (pack.joints) {
      if (pack.joints.stool) pack.joints.stool.visible = false;
      if (pack.joints.goodsBike) pack.joints.goodsBike.visible = false;
      if (pack.joints.umbrellaProp) pack.joints.umbrellaProp.visible = false;
      if (pack.joints.cargoHolder) pack.joints.cargoHolder.visible = false;
    }
    if (pack.stool) pack.stool.visible = false;
    if (pack.goodsBike) pack.goodsBike.visible = false;
    if (pack.umbrellaProp) pack.umbrellaProp.visible = false;
    if (pack.cargoHolder) pack.cargoHolder.visible = false;
    if (pack.leftProp) pack.leftProp.visible = true;
    if (pack.rightProp) pack.rightProp.visible = true;
    if (pack.cargoAnchor) {
      while (pack.cargoAnchor.children.length) {
        pack.cargoAnchor.remove(pack.cargoAnchor.children[pack.cargoAnchor.children.length - 1]);
      }
    }
    pack.showProps = true;
    pack.showCargo = false;
    pack.bike = 0;
    pack.carryCount = 1;
    pack.carrySubMode = "walk";
    pack.asleep = 0;
    pack.wave = 0;
    pack.doze = 0;
    pack.stepX = null;
    pack.stepZ = null;
    pack.stepDist = 0;
    pack.gaitCycle = 0;
    pack.gaitPhase = 0;
    pack.stepPhase = null;
    pack.plantW = 0;
    pack.gestureW = 0;
    pack._gesture = "";
    pack._gestureHold = "";
    pack.look = 0;
    pack.lookFresh = -1e9;
    pack.clip = "idle";
    pack.prevClip = null;
    pack.phaseOffset = Math.random() * Math.PI * 2;
    pack.blinkTimer = Math.random() * 3;
    const rig = pack.rig || __bus.legacyRig(pack.cargoAnchor);
    rig.gait = (wear && wear.gait) || "walk";
    rig.prop = (wear && wear.prop) || null;
    rig.skirted = !!(wear && (wear.skirt || wear.hair === "bob" || wear.hair === "bun"));
    if (rig.hip) rig.hip.position.set(0, 0, 0);
    pack.rig = rig;
    fig.userData = pack;
    __bus.wakeFigure(fig);
    __bus.updateCharacterAnimation(fig, "idle", 0, 1);
  } else {
    __bus.wakeFigure(fig);
  }
}

function releaseCitizen(fig) {
  if (!fig || !fig._poolSpecId) return false;
  if (fig._inCitizenPool) return true;
  if (fig.parent) fig.parent.remove(fig);
  fig.visible = false;
  fig.updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
  if (fig.userData) fig.userData.doze = 0;
  if (fig.studio) {
    fig.studio.doze = 0;
    fig.studio.stepX = null;
    fig.studio.stepZ = null;
  }
  const id = fig._poolSpecId;
  const bucket = citizenPool[id] || (citizenPool[id] = []);
  if (bucket.length >= CITIZEN_POOL_PER_ID) {
    disposeOwned(fig, true);
    return true;
  }
  while (citizenPoolOrder.length >= CITIZEN_POOL_MAX) {
    const old = citizenPoolOrder.shift();
    if (!old) continue;
    const ob = citizenPool[old._poolSpecId];
    if (ob) {
      const idx = ob.indexOf(old);
      if (idx >= 0) ob.splice(idx, 1);
    }
    old._inCitizenPool = false;
    disposeOwned(old, true);
  }
  fig._inCitizenPool = true;
  bucket.push(fig);
  citizenPoolOrder.push(fig);
  return true;
}

function makeCitizen(wear) {
  const spec = __bus.studioSpecOf(wear || {});
  const bucket = citizenPool[spec.id];
  if (bucket && bucket.length) {
    const reused = bucket.pop();
    const oi = citizenPoolOrder.indexOf(reused);
    if (oi >= 0) citizenPoolOrder.splice(oi, 1);
    reused._inCitizenPool = false;
    resetCitizenRig(reused, wear);
    return reused;
  }
  const fig = __bus.createKowloonCharacter(spec);
  fig._poolSpecId = spec.id;
  fig._inCitizenPool = false;
  fig.scale.setScalar(__bus.FIG_SCALE);
  const pack = fig.userData;
  fig.studio = pack;
  if (pack.joints.stool) pack.joints.stool.visible = false;
  if (pack.joints.goodsBike) pack.joints.goodsBike.visible = false;
  const anchor = new THREE.Group();
  anchor.name = "cargoAnchor";
  pack.joints.chest.add(anchor);
  pack.cargoAnchor = anchor;
  pack.showCargo = false;
  pack.carryCount = 1;
  pack.carrySubMode = "walk";
  __bus.clipStudio(fig);
  fig.traverse(function (obj) {
    if (obj.isMesh && obj.geometry && !obj.geometry.userData.own) obj.geometry.userData.own = 1;
  });
  const rig = __bus.legacyRig(anchor);
  rig.gait = (wear && wear.gait) || "walk";
  rig.prop = (wear && wear.prop) || null;
  rig.skirted = !!(wear && (wear.skirt || wear.hair === "bob" || wear.hair === "bun"));
  pack.rig = rig;
  fig.userData = pack;
  fig.matrixAutoUpdate = true;
  return fig;
}


// Plan point of a walker, then the world easting the walls actually occupy.
// A lane is stored in local metres. The tenements are shifted by their own
// row, so the figure has to use that same shift. World paths are already
// in scene space.
function walkerFrame(path, along, dir, rail) {
  const span = Math.max(0.5, path.b - path.a);
  const at = Math.max(0, Math.min(span, along));
  const face = dir < 0 ? -1 : 1;
  // The rail stays put when they turn around. Continuous railPos in [-1, 1]
  // lets walkers sidestep smoothly when yielding instead of snapping across the alley.
  const side = rail == null ? face : Math.max(-1, Math.min(1, rail));
  const keep = path.keep == null ? 0.14 : path.keep;
  const lat = path.axis === "z" ? side * keep : -side * keep;
  let worldX, worldZ, yaw;
  if (path.line) {
    const pts = path.line;
    const dist = Math.max(0, Math.min(pts[pts.length - 1].d - 0.001, at));
    let seg = 0;
    while (seg < pts.length - 2 && pts[seg + 1].d <= dist) seg++;
    const a = pts[seg], b = pts[seg + 1];
    const t = (dist - a.d) / Math.max(0.001, b.d - a.d);
    const nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t;
    worldX = a.x + (b.x - a.x) * t + nx * lat;
    worldZ = a.z + (b.z - a.z) * t + nz * lat;
    yaw = Math.atan2(b.x - a.x, b.z - a.z);
    if (face < 0) yaw += Math.PI;
  } else if (path.axis === "z") {
    const px = path.c + lat;
    worldZ = path.a + at;
    yaw = face > 0 ? 0 : Math.PI;
    worldX = px;
    if (!path.world) {
      const az = __bus.streetAz(px, worldZ);
      const use = az == null ? __bus.anchorNear(px, worldZ) : az;
      if (use != null) worldX = px + SHEAR_K * use;
    }
  } else {
    worldX = path.a + at;
    worldZ = path.c + lat;
    yaw = face > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (!path.world) {
      const az = __bus.streetAz(worldX, worldZ);
      const use = az == null ? __bus.anchorNear(worldX, worldZ) : az;
      if (use != null) worldX = worldX + SHEAR_K * use;
    }
  }
  return { worldX, worldZ, yaw };
}

function walkerBlocked(path, along, dir, rail) {
  const frame = walkerFrame(path, along, dir, rail);
  // Keep clear of walls, street clutter, and late-night alley sleepers without
  // counting moving bodies (which are handled by dedicated lane-spacing & yield logic).
  return __bus.walkBlocked(frame.worldX, frame.worldZ, { pad: 0.06, bodies: false, sleepers: true });
}

function walkerRail(ud) {
  if (!ud) return 1;
  if (ud.rail == null) ud.rail = ud.dir < 0 ? -1 : 1;
  return ud.rail < 0 ? -1 : 1;
}

// The nearest station on this rail that is clear, with room to take a step.
function walkerEscape(path, along, rail) {
  const span = Math.max(0.5, path.b - path.a);
  for (let d = 0.3; d <= 4.2; d += 0.3) {
    for (let s = -1; s <= 1; s += 2) {
      const at = along + s * d;
      if (at < 0.25 || at > span - 0.25) continue;
      const face = s > 0 ? 1 : -1;
      if (walkerBlocked(path, at, face, rail)) continue;
      const ahead = at + face * 0.4;
      if (ahead < 0.2 || ahead > span - 0.2) continue;
      if (walkerBlocked(path, ahead, face, rail)) continue;
      return { along: at, dir: face };
    }
  }
  const other = rail < 0 ? 1 : -1;
  if (!walkerBlocked(path, Math.max(0.3, Math.min(span - 0.3, along)), 1, other)) {
    return { along: Math.max(0.3, Math.min(span - 0.3, along)), dir: 1, rail: other };
  }
  return null;
}

// The furthest point on this lane that is still clear of the walls. A step
// that would enter the masonry stops at the last open sample instead.
function walkerClear(path, from, to, face, rail) {
  if (!walkerBlocked(path, to, face, rail)) return to;
  if (walkerBlocked(path, from, face, rail)) return null;
  let lo = from;
  let hi = to;
  for (let n = 0; n < 5; n++) {
    const mid = (lo + hi) * 0.5;
    if (walkerBlocked(path, mid, face, rail)) hi = mid;
    else lo = mid;
  }
  if (Math.abs(lo - from) < 0.025) return null;
  return lo;
}

// What a resident does when they stop. Court people linger; a child looks about;
// anyone with a load hitches it. The choice is fixed from the figure, not from
// the city random stream.
function actHold(ud, act) {
  if (act === "squat") return 5.4;
  if (act === "stoop") return 3.2;
  if (act === "fan" || act === "smoke" || act === "point") return 3.8;
  if (ud.rig.gait === "slow") return 3.6;
  return 2.8;
}

function pickAct(ud) {
  const prop = ud.rig.prop;
  const court = ud.path && ud.path.pause != null;
  const n = Math.floor(Math.abs(ud.offset * 10) + (ud.dir < 0 ? 3 : 0));
  if (ud.rig.habit === "smoke" && n % 2 === 0) return "smoke";
  if (prop === "pole") return ["hitch", "rest", "gaze", "stoop"][n % 4];
  if (ud.scale < 0.8) return ["squat", "gaze", "point", "fan"][n % 4];
  if (ud.rig.skirted) return ["talk", "fan", "browse", "point", "gaze", "rest"][n % 6];
  if (court) return ["talk", "squat", "fan", "rest"][n % 4];
  if (prop === "basket" || prop === "bag") return ["hitch", "browse", "talk", "fan", "gaze"][n % 5];
  if (ud.rig.gait === "slow") return ["rest", "fan", "squat", "stoop", "gaze"][n % 5];
  return ["squat", "fan", "browse", "talk", "point", "stoop", "gaze", "rest"][n % 8];
}

function actBias(ud) {
  const path = ud.path;
  const face = ud.dir < 0 ? -1 : 1;
  // North pavement looks south into the shops. South pavement looks north, back at the wall.
  if (path.world && path.axis === "x" && path.c < 0) return face > 0 ? -0.7 : 0.7;
  if (path.world && path.axis === "x" && path.c > 100) return face > 0 ? 0.7 : -0.7;
  const side = (Math.floor(Math.abs(ud.offset * 17)) % 2) ? 1 : -1;
  const room = !path.thick || path.thick > 1.8 ? 1 : 0.65;
  if (ud.act === "browse") return side * 0.62 * room;
  if (ud.act === "talk") return side * 0.5 * room;
  if (ud.act === "gaze") return side * 0.15;
  return side * 0.08;
}

function beginAct(ud, now, act, seconds) {
  ud.act = act || pickAct(ud);
  ud.wait = seconds;
  ud.actLeft = Math.min(seconds, ud.path && ud.path.pause != null ? 3.6 : seconds);
  ud.bias = actBias(ud);
  ud.nextAct = now + seconds + 6.5 + Math.abs(ud.offset * 3) % 4.5;
}

function poseGangFight(rig, ud, now, w) {
  const seed = (ud.beat || 0) * 6.1 + (ud.offset || 0) * 2.7;
  const pulse = 0.82 + Math.sin(seed) * 0.18;
  const t = __bus.gang.t * pulse + seed;
  const cycle = 2.1;
  const phase = (t % cycle + cycle) % cycle;
  const side = (ud.slip || 1);
  // Only throw when the opponent is in reach. React when they land.
  let inRange = false, hit = 0;
  if (ud.foe && ud.foe.x != null) {
    const dx = ud.foe.x - ud.x, dz = ud.foe.z - ud.z;
    const dist = Math.hypot(dx, dz);
    inRange = dist < 1.2;
    // Foe is attacking and close: take a hit.
    if (dist < 0.95 && ud.foe.attacking) hit = 0.6 + Math.sin(seed) * 0.3;
  }
  ud.hit = hit;
  const sfxNow = __bus.gang.t || 0;
  if ((hit > 0.5 || (ud.attacking && Math.random() < 0.28)) && sfxNow >= (ud.sfxNext || 0)) {
    const camDist = __bus.walkMode
      ? Math.hypot((ud.x || 0) - __bus.walkX, (ud.z || 0) - __bus.walkZ)
      : Math.hypot((ud.x || 0) - camera.position.x, (ud.z || 0) - camera.position.z, camera.position.y);
    if (camDist < 26) {
      const att = Math.max(0.16, 1 - camDist / 26);
      if (hit > 0.5 && Math.random() < 0.68) {
        ud.sfxNext = sfxNow + 0.38 + Math.random() * 0.34;
        const r = Math.random();
        if (r < 0.52) __bus.fightPunch(att);
        else if (r < 0.74) __bus.fightGrunt(att);
        else if (r < 0.90) __bus.fightClatter(att);
        else __bus.chaseShout(att, false);
      } else if (ud.attacking) {
        ud.sfxNext = sfxNow + 0.32 + Math.random() * 0.28;
        __bus.fightWhoosh(att * 0.9);
      }
    }
  }
  // Smooth envelopes: fast strike, slow return.
  function env(start, peak, end) {
    if (phase < start || phase > end) return 0;
    const mid = (start + peak) * 0.5;
    if (phase < peak) return Math.sin((phase - start) / (peak - start) * Math.PI * 0.5);
    return Math.cos((phase - peak) / (end - peak) * Math.PI * 0.5);
  }
  const rawSwing = env(0.15, 0.38, 0.85);
  const rawShove = env(0.95, 1.18, 1.7);
  const swing = inRange ? rawSwing : 0;
  const shove = inRange ? rawShove : 0;
  ud.attacking = (swing > 0.4 || shove > 0.4);
  const slip = env(0.4, 0.55, 0.9) * side * 0.6 + hit * 0.4;
  const tuck = env(0.0, 0.12, 0.3) + env(1.75, 1.9, 2.1) + hit * 0.5;
  const lunge = swing * 0.5 + shove * 0.6;
  const stumble = (inRange ? env(1.55, 1.72, 2.05) * 0.7 : 0) + hit * 0.8;
  // Breathing and tension under the big moves.
  const breath = Math.sin(t * 2.8 + seed) * 0.015;
  const tension = 0.5 + Math.sin(seed + __bus.gang.t * 0.6) * 0.25;
  gangPlant(rig, ud, swing, shove, slip, tuck, lunge, stumble, w);
  if (rig.torso) rig.torso.rotation.x += breath * tension;
  if (rig.head) rig.head.rotation.x += breath * 0.6;
}

function gangBlend(cur, goal, w) {
  return cur + (goal - cur) * w;
}

function gangPlant(rig, ud, swing, shove, slip, tuck, lunge, stumble, w) {
  // Weight shifts through knee bend. The foot that is translating lifts.
  const lead = swing * 0.55 + lunge * 0.25;
  const rear = shove * 0.45;
  const lift = ud.stepLift || 0;
  const stepSide = ud.stepSide || 1;
  // Project movement onto the body facing so the correct foot steps.
  const mx = ud.moveX || 0, mz = ud.moveZ || 0;
  const facing = ud.yaw || 0;
  const forward = mx * Math.sin(facing) + mz * Math.cos(facing);
  const lateral = mx * Math.cos(facing) - mz * Math.sin(facing);
  // Base stance. Bias loads the lead knee on a swing, unloads it on recovery.
  const biasLoad = swing * 0.15 - shove * 0.08;
  let thighL = -0.16 - lead * 0.1 - biasLoad * 0.3;
  let thighR = 0.2 + rear * 0.06 + biasLoad * 0.15;
  let kneeL = 0.4 + tuck * 0.06 + lead * 0.08 + biasLoad * 0.2;
  let kneeR = 0.46 + tuck * 0.04 - biasLoad * 0.08;
  // Lift the foot that is moving. Forward steps lift the lead, back steps the rear.
  // The lift is softer and the free leg softens so it does not look locked.
  const burst = ud.stepBurst || 0.5;
  const soft = 0.7 + burst * 0.5;
  if (forward >= 0) { 
    thighL -= lift * 0.45 * soft; 
    kneeL += lift * 0.5 * soft; 
    kneeR += (1 - lift) * 0.08;
  } else { 
    thighR -= lift * 0.38 * soft; 
    kneeR += lift * 0.42 * soft; 
    kneeL += (1 - lift) * 0.06;
  }
  // Small ankle roll on the stepping foot.
  if (stumble > 0.3) { thighL += 0.06; thighR -= 0.05; kneeL += 0.06; }
  rig.legL.pivot.rotation.x = gangBlend(rig.legL.pivot.rotation.x, thighL, w);
  rig.legR.pivot.rotation.x = gangBlend(rig.legR.pivot.rotation.x, thighR, w);
  rig.legL.knee.rotation.x = gangBlend(rig.legL.knee.rotation.x, kneeL, w);
  rig.legR.knee.rotation.x = gangBlend(rig.legR.knee.rotation.x, kneeR, w);
  // Ankle follows the shin, with a small roll on the stepping foot.
  const ankleRoll = lift * (forward >= 0 ? 0.15 : -0.1);
  rig.legL.ankle.rotation.x = -(rig.legL.pivot.rotation.x + rig.legL.knee.rotation.x) + (forward >= 0 ? ankleRoll : 0);
  rig.legR.ankle.rotation.x = -(rig.legR.pivot.rotation.x + rig.legR.knee.rotation.x) + (forward < 0 ? ankleRoll : 0);
  function drop(hipAng, kneeAng) {
    return __bus.THIGH_L * Math.cos(hipAng) + __bus.SHIN_L * Math.cos(hipAng + kneeAng);
  }
  const hipY = Math.max(drop(rig.legL.pivot.rotation.x, rig.legL.knee.rotation.x), drop(rig.legR.pivot.rotation.x, rig.legR.knee.rotation.x)) + 0.04;
  // Weight bias. Shifts hard onto the lead on a swing, recovers back on a shove or stumble.
  const bias = swing * 0.7 - shove * 0.4 - stumble * 0.5 + (forward >= 0 ? lift * 0.3 : -lift * 0.2);
  const crouch = tuck * 0.04 + stumble * 0.03 + Math.abs(bias) * 0.02;
  // Root follows the planted foot. Lateral drift and bias lean the hips.
  rig.hip.position.y = gangBlend(rig.hip.position.y, hipY - 0.015 - crouch, w);
  rig.hip.position.x = gangBlend(rig.hip.position.x, lateral * 2.2 + bias * 0.04, w);
  rig.hip.position.z = gangBlend(rig.hip.position.z, (forward || 0) * 1.1 + bias * 0.03, w);
  // Torso counters the arms and follows the weight.
  rig.hip.rotation.x = gangBlend(rig.hip.rotation.x, 0.04 + lunge * 0.1 + bias * 0.08 + tuck * 0.04, w);
  rig.hip.rotation.y = gangBlend(rig.hip.rotation.y, -swing * 0.32 + shove * 0.2 + bias * 0.15, w);
  rig.hip.rotation.z = gangBlend(rig.hip.rotation.z, slip * -0.1 + lateral * 0.4 + stumble * 0.08, w);
  rig.torso.rotation.x = gangBlend(rig.torso.rotation.x, 0.06 + tuck * 0.12 + lunge * 0.14 + bias * 0.06, w);
  rig.torso.rotation.y = gangBlend(rig.torso.rotation.y, -swing * 0.42 + shove * 0.25 + slip * 0.2 + bias * 0.1, w);
  rig.torso.rotation.z = gangBlend(rig.torso.rotation.z, slip * 0.12 + lateral * 0.3 + stumble * 0.06, w);
  // Head tracks the threat, snaps on contact, tucks when hit.
  const impact = Math.max(tuck, stumble * 0.8);
  rig.head.rotation.x = gangBlend(rig.head.rotation.x, 0.04 + impact * 0.18 + swing * 0.06, w);
  rig.head.rotation.y = gangBlend(rig.head.rotation.y, slip * -0.42 + swing * 0.1 - shove * 0.06, w);
  rig.head.rotation.z = gangBlend(rig.head.rotation.z, slip * 0.16 + stumble * 0.08, w);
  // Shoulder rolls with the arm. The free side counters.
  if (rig.armL && rig.armL.spread) {
    rig.armL.spread.rotation.y = gangBlend(rig.armL.spread.rotation.y || 0, -swing * 0.15, w);
  }
  if (rig.armR && rig.armR.spread) {
    rig.armR.spread.rotation.y = gangBlend(rig.armR.spread.rotation.y || 0, shove * 0.12, w);
  }
  // Arms: lead hand arcs across, rear hand drives forward. Free arm counters.
  const leftAim = -1.15 - swing * 0.55 + shove * 0.15;
  const leftEl = -2.05 + swing * 1.55;
  const rightAim = -1.05 - shove * 0.4 + swing * 0.1;
  const rightEl = -2.1 + shove * 1.35;
  const shell = tuck * 0.12;
  poseToward(rig.armL, leftAim - shell, -0.42 - swing * 0.25, leftEl, 0.08, w);
  poseToward(rig.armR, rightAim - shell * 0.6, 0.38 + shove * 0.2, rightEl, -0.06, w);
  // Face: shout on the strike, grimace on contact.
  if (rig.mouth) {
    const shout = Math.max(swing, shove) * 0.7;
    const grimace = impact * 0.4;
    const open = 1.0 + shout * 0.55 - grimace * 0.2;
    rig.mouth.scale.y = gangBlend(rig.mouth.scale.y || 1, Math.max(0.7, open), w);
    rig.mouth.position.z = gangBlend(rig.mouth.position.z || 0, shout * 0.004 - grimace * 0.002, w);
  }
}

function poseToward(arm, swing, spreadZ, elbowX, elbowZ, w) {
  if (w <= 0) return;
  arm.spread.rotation.z += (spreadZ - arm.spread.rotation.z) * w;
  arm.pivot.rotation.x += (swing - arm.pivot.rotation.x) * w;
  arm.elbow.rotation.x += (elbowX - arm.elbow.rotation.x) * w;
  arm.elbow.rotation.z += (elbowZ - arm.elbow.rotation.z) * w;
}

// One raised hand, flapping. Only the head, the chest, and that arm move,
// so a seated keeper stays in the chair and a standing one keeps their feet.
function poseWave(rig, now, w, aim) {
  if (!rig || !rig.armR || w <= 0.001) return;
  const flap = Math.sin(now * 7.4);
  const look = aim || 0;
  rig.head.rotation.y += (look * 0.5 - rig.head.rotation.y) * w;
  rig.head.rotation.x += (-0.02 - rig.head.rotation.x) * w;
  rig.head.rotation.z += (0 - rig.head.rotation.z) * w;
  rig.torso.rotation.y += (look * 0.14 - rig.torso.rotation.y) * w;
  rig.torso.rotation.x += (0.02 - rig.torso.rotation.x) * w;
  poseToward(rig.armR, -0.25, 1.15, -0.85, flap * 0.65, w);
}

// A lane role holds its job while it is standing. Walking still uses the stride.
function poseRoleIdle(rig, ud, now, w) {
  const n = now + (ud.offset || 0);
  if (ud.role === "lookout") {
    const scan = Math.sin(n * 0.45);
    rig.head.rotation.y += (scan * 0.55 - rig.head.rotation.y) * w;
    rig.head.rotation.x += (0.04 - rig.head.rotation.x) * w;
    rig.torso.rotation.y += (scan * 0.12 - rig.torso.rotation.y) * w;
    poseToward(rig.armR, -0.15, 0.22, -0.35, 0.05, w);
    poseToward(rig.armL, 0.05, -0.18, -0.2, 0, w);
    return;
  }
  if (ud.role === "courier") {
    const bal = Math.sin(n * 2.2);
    rig.torso.rotation.z += bal * 0.03 * w;
    rig.head.rotation.x += (0.08 - rig.head.rotation.x) * w;
    poseToward(rig.armL, 0.1, -0.35, -1.55, 0.08, w);
    poseToward(rig.armR, -0.2 + bal * 0.08, 0.45, -1.2, -0.1, w);
    return;
  }
  if (ud.role === "elder") {
    const sway = Math.sin(n * 0.4);
    rig.hip.rotation.z += sway * 0.03 * w;
    rig.head.rotation.x += (0.12 + sway * 0.04 - rig.head.rotation.x) * w;
    rig.head.rotation.y += (sway * 0.15 - rig.head.rotation.y) * w;
    poseToward(rig.armR, 0.1, 0.16, -0.45, -0.05, w);
    poseToward(rig.armL, -0.05, -0.2, -0.3, 0, w);
    return;
  }
  if (ud.role === "punk") {
    const kick = Math.sin(n * 1.6);
    rig.hip.rotation.z += kick * 0.04 * w;
    rig.head.rotation.y += (kick * 0.2 - rig.head.rotation.y) * w;
    poseToward(rig.armR, -0.35 + kick * 0.2, 0.55, -0.7, kick * 0.25, w);
    poseToward(rig.armL, 0.08, -0.2, -0.25, 0, w);
    return;
  }
  if (ud.role === "drunk") {
    const sway = Math.sin(n * 1.15);
    rig.hip.rotation.z += sway * 0.09 * w;
    rig.hip.position.x += sway * 0.04 * w;
    rig.head.rotation.x += (0.16 + Math.abs(sway) * 0.08 - rig.head.rotation.x) * w;
    rig.head.rotation.z += sway * 0.06 * w;
    poseToward(rig.armR, 0.15, 0.28, -0.55, -0.1, w);
    poseToward(rig.armL, -0.1, -0.22, -0.35, 0.04, w);
  }
}

function poseIdle(rig, ud, now, w, rainUp) {
  if (w <= 0.02) return;
  if (ud.gang) {
    poseGangFight(rig, ud, now, w);
    return;
  }
  if (ud.stance === "sit") {
    seatKeeper(rig);
    const n = now + (ud.offset || 0);
    const s = Math.sin(n * 1.15);
    rig.torso.rotation.x = 0.05 + s * 0.015;
    rig.head.rotation.x = 0.04 + Math.sin(n * 1.7) * 0.03;
    rig.head.rotation.y = s * 0.14;
    poseToward(rig.armL, -0.58, -0.18, -0.88, 0.04, w);
    poseToward(rig.armR, -0.54, 0.18, -0.84, -0.04, w);
    return;
  }
  const act = ud.act;
  const side = (ud.bias || 0) >= 0 ? 1 : -1;
  if (!act) {
    if (ud.role) {
      poseRoleIdle(rig, ud, now, w);
      return;
    }
    const n = now + (ud.offset || 0);
    const sway = Math.sin(n * 0.55);
    const breath = Math.sin(n * 1.25);
    const shift = Math.sin(n * 0.3);
    rig.hip.position.x += sway * 0.035 * w;
    rig.hip.rotation.z += sway * 0.04 * w;
    rig.hip.rotation.y += shift * 0.06 * w;
    rig.head.rotation.y += (sway * 0.2 + Math.sin(n * 0.21) * 0.1) * w;
    rig.head.rotation.x += breath * 0.03 * w;
    rig.torso.rotation.x += (0.02 + breath * 0.025) * w;
    rig.torso.rotation.z += -sway * 0.025 * w;
    // Soft knee so a pause does not look locked.
    rig.legL.knee.rotation.x += Math.abs(sway) * 0.06 * w;
    rig.legR.knee.rotation.x += Math.abs(sway) * 0.04 * w;
    return;
  }
  if (act === "greet") {
    const nod = Math.sin(now * 5.2 + ud.offset * 3);
    rig.head.rotation.x += (0.06 + Math.max(0, nod) * 0.1 - rig.head.rotation.x) * w;
    rig.head.rotation.y += (0.08 * side - rig.head.rotation.y) * w;
    if (!rainUp && rig.prop !== "pole" && rig.prop !== "basket") {
      poseToward(rig.armR, -1.32, 0.12 * side, -0.42, nod * 0.32, w);
    }
    if (rig.mouth) {
      const open = 1.08 + Math.max(0, nod) * 0.22;
      rig.mouth.scale.y += (open - rig.mouth.scale.y) * w;
    }
  } else if (act === "browse") {
    // The body has already turned toward the opening. The head only finishes the look.
    const aimed = Math.abs(ud.bias || 0) > 0.45;
    rig.torso.rotation.y += ((aimed ? 0.12 : 0.35) * side - rig.torso.rotation.y) * w;
    rig.head.rotation.y += ((aimed ? 0.22 : 0.85) * side - rig.head.rotation.y) * w;
    rig.head.rotation.x += ((aimed ? 0.16 : 0.02) - rig.head.rotation.x) * w;
    if (!rainUp && rig.prop !== "pole") poseToward(rig.armR, -0.62, 0.62 * side, -0.85, 0.12 * side, w);
  } else if (act === "talk") {
    const gest = Math.sin(now * 3.4 + ud.offset * 4);
    rig.torso.rotation.y += (0.28 * side - rig.torso.rotation.y) * w;
    rig.head.rotation.y += (0.72 * side - rig.head.rotation.y) * w;
    rig.head.rotation.x += (0.02 + gest * 0.06 - rig.head.rotation.x) * w;
    if (!rainUp && rig.prop !== "pole") poseToward(rig.armR, -0.7 + gest * 0.28, 0.55, -1.25 - gest * 0.2, 0.16, w);
    if (rig.mouth) {
      const open = 1 + (0.5 + 0.5 * gest) * 0.4;
      rig.mouth.scale.y += (open - rig.mouth.scale.y) * w;
    }
  } else if (act === "gaze") {
    rig.torso.rotation.x += (-0.12 - rig.torso.rotation.x) * w;
    rig.head.rotation.x += (-0.72 - rig.head.rotation.x) * w;
    rig.head.rotation.y += (0.08 * side - rig.head.rotation.y) * w;
    if (!rainUp && rig.prop !== "pole") poseToward(rig.armR, -1.05, 0.48, -2.15, -0.18, w);
    if (ud.scale < 0.8) rig.hip.position.y += Math.abs(Math.sin(now * 2.6 + ud.offset)) * 0.03 * w;
  } else if (act === "rest") {
    // Both soles stay down. The right knee softens and the hip shifts over the left foot.
    rig.legL.knee.rotation.x += (0.18 - rig.legL.knee.rotation.x) * w;
    rig.legL.pivot.rotation.x += (0.05 - rig.legL.pivot.rotation.x) * w;
    rig.legR.knee.rotation.x += (0.32 - rig.legR.knee.rotation.x) * w;
    rig.legR.pivot.rotation.x += (-0.06 - rig.legR.pivot.rotation.x) * w;
    rig.legL.ankle.rotation.x = -(rig.legL.pivot.rotation.x + rig.legL.knee.rotation.x);
    rig.legR.ankle.rotation.x = -(rig.legR.pivot.rotation.x + rig.legR.knee.rotation.x);
    function reach(pivot, knee) {
      return __bus.THIGH_L * Math.cos(pivot) + __bus.SHIN_L * Math.cos(pivot + knee);
    }
    const stand = Math.max(
      reach(rig.legL.pivot.rotation.x, rig.legL.knee.rotation.x),
      reach(rig.legR.pivot.rotation.x, rig.legR.knee.rotation.x)
    );
    rig.hip.position.y += (stand + 0.04 - rig.hip.position.y) * w;
    rig.hip.position.x += (0.025 - rig.hip.position.x) * w;
    rig.hip.rotation.z += (-0.06 - rig.hip.rotation.z) * w;
    rig.head.rotation.x += (0.14 - rig.head.rotation.x) * w;
    rig.head.rotation.z += (0.08 - rig.head.rotation.z) * w;
    rig.head.rotation.y += (-0.12 - rig.head.rotation.y) * w;
    rig.torso.rotation.z += (-0.02 - rig.torso.rotation.z) * w;
    rig.torso.rotation.x += (0.04 - rig.torso.rotation.x) * w;
    // Elbow out, hand back on the hip. A wide straight arm read as a stuck pose.
    if (!rainUp && rig.prop !== "pole") poseToward(rig.armR, 0.3, 1.0, -2.5, -0.8, w);
  } else if (act === "hitch") {
    if (rig.prop === "pole") {
      // Free hand comes across onto the bar. The carrying arm stays on the pole.
      poseToward(rig.armL, -1.8, -0.8, -1.5, 0.5, w);
      rig.head.rotation.x += (0.12 - rig.head.rotation.x) * w;
      if (rig.pole) {
        rig.pole.rotation.z += (0.12 - rig.pole.rotation.z) * w;
        rig.pole.rotation.x += Math.sin(now * 1.7) * 0.06 * w;
      }
      const hangs = rig.bucketPivots;
      for (let i = 0; i < hangs.length; i++) hangs[i].rotation.x += Math.sin(now * 2.2 + i) * 0.18 * w;
    } else if (rig.prop === "basket") {
      rig.head.rotation.x += (0.42 - rig.head.rotation.x) * w;
      rig.head.rotation.y += (-0.35 - rig.head.rotation.y) * w;
      if (rig.basket) rig.basket.rotation.x += (0.28 - rig.basket.rotation.x) * w;
      if (!rainUp) poseToward(rig.armR, 0.1, -0.7, -1.9, -0.4, w);
    } else if (rig.prop === "bag") {
      // Sack up in front of the chest, and the face turns down into it.
      poseToward(rig.armL, -0.5, -0.55, -1.9, 0.3, w);
      rig.head.rotation.x += (0.38 - rig.head.rotation.x) * w;
      rig.head.rotation.y += (-0.45 - rig.head.rotation.y) * w;
      if (rig.bag) rig.bag.rotation.z += Math.sin(now * 1.5 + ud.offset) * 0.06 * w;
    } else {
      poseToward(rig.armL, -1.5, -0.7, -2.35, 0, w);
      rig.head.rotation.z += (0.08 - rig.head.rotation.z) * w;
      rig.head.rotation.y += (0.18 - rig.head.rotation.y) * w;
    }
  } else if (act === "squat") {
    // Heels down, hips over the ankles. The lane squat in the photographs,
    // not a seat. A skirt stays a rigid cone, so those residents do not squat.
    const thigh = -1.05, knee = 1.95;
    rig.legL.pivot.rotation.x += (thigh - rig.legL.pivot.rotation.x) * w;
    rig.legR.pivot.rotation.x += (thigh - rig.legR.pivot.rotation.x) * w;
    rig.legL.knee.rotation.x += (knee - rig.legL.knee.rotation.x) * w;
    rig.legR.knee.rotation.x += (knee - rig.legR.knee.rotation.x) * w;
    rig.legL.ankle.rotation.x = -(rig.legL.pivot.rotation.x + rig.legL.knee.rotation.x);
    rig.legR.ankle.rotation.x = -(rig.legR.pivot.rotation.x + rig.legR.knee.rotation.x);
    function reach(pivot, kn) {
      return __bus.THIGH_L * Math.cos(pivot) + __bus.SHIN_L * Math.cos(pivot + kn);
    }
    const stand = Math.max(
      reach(rig.legL.pivot.rotation.x, rig.legL.knee.rotation.x),
      reach(rig.legR.pivot.rotation.x, rig.legR.knee.rotation.x)
    );
    rig.hip.position.y += (stand + 0.04 - rig.hip.position.y) * w;
    rig.hip.rotation.x += (0.12 - rig.hip.rotation.x) * w;
    rig.torso.rotation.x += (0.16 - rig.torso.rotation.x) * w;
    rig.head.rotation.x += (0.06 - rig.head.rotation.x) * w;
    if (!rainUp && rig.prop !== "pole") {
      // Forearms in, hands toward the knees. A wide spread read as a stuck T.
      if (!rig.prop) poseToward(rig.armL, -0.85, -0.28, -1.45, 0.4, w);
      poseToward(rig.armR, -0.85, 0.28, -1.45, -0.4, w);
    }
  } else if (act === "write") {
    // Homework on the roof. Same low seat as a squat, head down over the board.
    const thigh = -1.15, knee = 1.85;
    rig.legL.pivot.rotation.x += (thigh - rig.legL.pivot.rotation.x) * w;
    rig.legR.pivot.rotation.x += (thigh - rig.legR.pivot.rotation.x) * w;
    rig.legL.knee.rotation.x += (knee - rig.legL.knee.rotation.x) * w;
    rig.legR.knee.rotation.x += (knee - rig.legR.knee.rotation.x) * w;
    rig.legL.ankle.rotation.x = -(rig.legL.pivot.rotation.x + rig.legL.knee.rotation.x);
    rig.legR.ankle.rotation.x = -(rig.legR.pivot.rotation.x + rig.legR.knee.rotation.x);
    function reachW(pivot, kn) {
      return __bus.THIGH_L * Math.cos(pivot) + __bus.SHIN_L * Math.cos(pivot + kn);
    }
    const seat = Math.max(
      reachW(rig.legL.pivot.rotation.x, rig.legL.knee.rotation.x),
      reachW(rig.legR.pivot.rotation.x, rig.legR.knee.rotation.x)
    );
    rig.hip.position.y += (seat + 0.04 - rig.hip.position.y) * w;
    rig.hip.rotation.x += (0.2 - rig.hip.rotation.x) * w;
    rig.torso.rotation.x += (0.42 - rig.torso.rotation.x) * w;
    rig.head.rotation.x += (0.62 - rig.head.rotation.x) * w;
    rig.head.rotation.y += (0.04 - rig.head.rotation.y) * w;
    poseToward(rig.armL, -0.95, -0.22, -1.35, 0.2, w);
    poseToward(rig.armR, -0.95, 0.22, -1.35, -0.2, w);
  } else if (act === "fan") {
    const flap = Math.sin(now * 8.5 + ud.offset * 3);
    rig.head.rotation.x += (0.04 - rig.head.rotation.x) * w;
    if (rig.fanHand === "L") {
      rig.head.rotation.y += (-0.22 - rig.head.rotation.y) * w;
      poseToward(rig.armL, -1.05, -0.45, -1.35, -flap * 0.55, w);
    } else if (!rainUp && rig.prop !== "pole") {
      rig.head.rotation.y += (0.22 - rig.head.rotation.y) * w;
      poseToward(rig.armR, -1.05, 0.45, -1.35, flap * 0.55, w);
    }
    if (rig.fan && rig.fan.visible) {
      const rest = rig.fanHand === "L" ? 0.2 : -0.2;
      rig.fan.rotation.z += (rest + flap * 0.5 - rig.fan.rotation.z) * w;
    }
  } else if (act === "smoke") {
    const drag = Math.sin(now * 0.7 + ud.offset);
    rig.head.rotation.x += (0.12 + Math.max(0, drag) * 0.08 - rig.head.rotation.x) * w;
    if (rig.cigHand === "L") {
      rig.head.rotation.y += (-0.18 - rig.head.rotation.y) * w;
      poseToward(rig.armL, -1.2, -0.55, -1.75, 0.22, w);
    } else if (!rainUp && rig.prop !== "pole") {
      rig.head.rotation.y += (0.18 - rig.head.rotation.y) * w;
      poseToward(rig.armR, -1.2, 0.55, -1.75, -0.22, w);
    }
    if (rig.mouth) rig.mouth.position.z += (0.004 - rig.mouth.position.z) * w;
  } else if (act === "stoop") {
    rig.torso.rotation.x += (0.82 - rig.torso.rotation.x) * w;
    rig.head.rotation.x += (-0.22 - rig.head.rotation.x) * w;
    rig.legR.knee.rotation.x += (0.5 - rig.legR.knee.rotation.x) * w;
    rig.legR.pivot.rotation.x += (-0.12 - rig.legR.pivot.rotation.x) * w;
    rig.legR.ankle.rotation.x = -(rig.legR.pivot.rotation.x + rig.legR.knee.rotation.x);
    if (!rainUp && rig.prop !== "pole" && rig.prop !== "basket") poseToward(rig.armR, 0.2, 0.12, -0.3, 0, w);
  } else if (act === "point") {
    rig.torso.rotation.y += (0.22 * side - rig.torso.rotation.y) * w;
    rig.head.rotation.y += (0.7 * side - rig.head.rotation.y) * w;
    if (!rainUp && rig.prop !== "pole") poseToward(rig.armR, -1.42, 0.18 * side, -0.38, 0.04 * side, w);
  } else if (act === "swing") {
    // A short jab, not a wind-up. The other arm stays in across the ribs.
    const raw = Math.sin(now * 7.2 + ud.offset * 2);
    const hit = Math.pow(Math.max(0, raw), 1.6);
    rig.torso.rotation.y += ((0.4 - hit * 1.15) * side - rig.torso.rotation.y) * w;
    rig.torso.rotation.x += (0.06 + hit * 0.16 - rig.torso.rotation.x) * w;
    rig.head.rotation.y += (0.12 * side - hit * 0.1 * side - rig.head.rotation.y) * w;
    rig.hip.rotation.z += hit * 0.1 * side * w;
    rig.hip.position.x += hit * 0.02 * side * w;
    if (!rainUp && rig.prop !== "pole") {
      poseToward(rig.armR, -0.35 - hit * 1.55, 0.12 * side, -0.45 - hit * 0.35, 0.08 * side, w);
      poseToward(rig.armL, -0.85, -0.55 * side, -1.45, -0.12 * side, w);
    }
  }
  if (ud.scale < 0.8 && act !== "rest") rig.head.rotation.y += Math.sin(now * 1.15 + ud.offset) * 0.22 * w;
  rig.torso.rotation.x += Math.sin(now * 1.35 + ud.offset * 2) * 0.012 * w;
  // A scuffle weaves. Two sines, not one, so the weight keeps moving
  // and a drunk argument does not stand square.
  if (ud.heat && w > 0.02) {
    const n = now + (ud.offset || 0);
    const weave = Math.sin(n * 1.35) * 0.7 + Math.sin(n * 0.47) * 0.3;
    rig.hip.position.x += weave * 0.035 * w;
    rig.hip.rotation.z += weave * 0.05 * w;
    rig.torso.rotation.z += Math.sin(n * 1.05) * 0.05 * w;
    rig.torso.rotation.x += Math.abs(Math.sin(n * 0.9)) * 0.03 * w;
    rig.head.rotation.y += Math.sin(n * 1.85) * 0.1 * w;
    rig.head.rotation.x += Math.sin(n * 0.73) * 0.05 * w;
  }
}

function stepWalker(fig, now) {
  advanceWalker(fig.userData, now, fig);
}

function turnToward(ud, x, z) {
  const dx = x - ud.x, dz = z - ud.z;
  let turn = Math.atan2(dx, dz) - (ud.yaw || 0);
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  if (turn > 1.15) turn = 1.15;
  else if (turn < -1.15) turn = -1.15;
  return turn;
}

function noteWalkerLook(ud, x, z, until) {
  ud.lookX = x;
  ud.lookZ = z;
  ud.lookUntil = until;
}

function considerPerson(ud, other, best) {
  if (!other || other === ud || other.heat || other.keeper || other.post || other.wait > 0 || walkerHome(other)) return best;
  if (other.day && !dayCrowdNow() && !other.fig) return best;
  if (other.who < ud.who) return best;
  const dx = other.x - ud.x, dz = other.z - ud.z;
  const d2 = dx * dx + dz * dz;
  if (d2 < 0.04 || d2 >= best.d2) return best;
  best.d2 = d2;
  best.who = other;
  return best;
}

function tryGreet(ud, now) {
  if (now < (ud.meetScan || 0) || now < (ud.meetCool || 0)) return false;
  ud.meetScan = now + 0.35;
  const best = { d2: MEET_D2, who: null };
  for (let i = 0; i < walkers.length; i++) {
    const ou = walkers[i].userData;
    if (!ou || ou.inside) continue;
    considerPerson(ud, ou, best);
  }
  for (let i = 0; i < cityFolk.length; i++) considerPerson(ud, cityFolk[i], best);
  const playerOnStreet = __bus.walkMode && !__bus.roofStay && camera.position.y < 14;
  if (playerOnStreet) {
    const pdx = __bus.walkX - ud.x, pdz = __bus.walkZ - ud.z;
    const pd2 = pdx * pdx + pdz * pdz;
    if (pd2 > 0.16 && pd2 < best.d2) {
      ud.meetCool = now + 6.5;
      if (Math.random() >= GREET_CHANCE) return false;
      beginAct(ud, now, "greet", 1.55);
      ud.bias = turnToward(ud, __bus.walkX, __bus.walkZ);
      noteWalkerLook(ud, __bus.walkX, __bus.walkZ, now + 1.55);
      return true;
    }
  }
  if (best.who) {
    const other = best.who;
    ud.meetCool = other.meetCool = now + 6.5;
    if (Math.random() >= GREET_CHANCE) return false;
    beginAct(ud, now, "greet", 1.65);
    beginAct(other, now, "greet", 1.55);
    ud.bias = turnToward(ud, other.x, other.z);
    other.bias = turnToward(other, ud.x, ud.z);
    noteWalkerLook(ud, other.x, other.z, now + 1.65);
    noteWalkerLook(other, ud.x, ud.z, now + 1.55);
    return true;
  }
  let post = null;
  let postD = KEEPER_MEET_D2;
  for (let i = 0; i < keeperPosts.length; i++) {
    const p = keeperPosts[i];
    if (!__bus.shopOpenNow(p.kind)) continue;
    const dx = ud.x - p.x, dz = ud.z - p.z;
    if (dx * p.fx + dz * p.fz < 0.35) continue;
    const d2 = dx * dx + dz * dz;
    if (d2 < postD) { postD = d2; post = p; }
  }
  if (!post) return false;
  ud.meetCool = now + 6.5;
  if (Math.random() >= GREET_CHANCE) return false;
  beginAct(ud, now, "greet", 1.65);
  ud.bias = turnToward(ud, post.x, post.z);
  noteWalkerLook(ud, post.x, post.z, now + 1.65);
  post.greetUntil = now + 1.65;
  post.greetX = ud.x;
  post.greetZ = ud.z;
  return true;
}

function tryLook(ud, now) {
  if (now < (ud.lookScan || 0) || now < (ud.lookCool || 0)) return false;
  ud.lookScan = now + 0.4;
  let post = null;
  let postD = KEEPER_MEET_D2;
  for (let i = 0; i < keeperPosts.length; i++) {
    const p = keeperPosts[i];
    if (!__bus.shopOpenNow(p.kind)) continue;
    const dx = ud.x - p.x, dz = ud.z - p.z;
    if (dx * p.fx + dz * p.fz < 0.3) continue;
    const d2 = dx * dx + dz * dz;
    if (d2 < postD) { postD = d2; post = p; }
  }
  if (!post) return false;
  if (Math.random() >= LOOK_CHANCE) {
    ud.lookCool = now + 4.5 + (ud.who % 4);
    return false;
  }
  const hold = 2.4 + (ud.who % 5) * 0.24;
  beginAct(ud, now, "browse", hold);
  ud.bias = turnToward(ud, post.x, post.z);
  noteWalkerLook(ud, post.x, post.z, now + hold);
  ud.lookCool = now + hold + 11 + (ud.who % 5);
  return true;
}

function railLaneClear(ud, path, targetRail) {
  if (walkerBlocked(path, ud.along, ud.dir, targetRail)) return false;
  const span = Math.max(0.5, path.b - path.a);
  const probeAhead = Math.max(0, Math.min(span, ud.along + ud.dir * 0.55));
  if (walkerBlocked(path, probeAhead, ud.dir, targetRail)) return false;
  const check = function (other) {
    if (!other || other === ud || other.heat || other.path !== path || other.along == null || walkerHome(other)) return true;
    if (other.day && !dayCrowdNow() && !other.fig) return true;
    const oRail = other.railPos != null ? other.railPos : walkerRail(other);
    if (Math.abs(oRail - targetRail) > 0.7) return true;
    return Math.abs(other.along - ud.along) > 1.05;
  };
  for (let i = 0; i < cityFolk.length; i++) if (!check(cityFolk[i])) return false;
  for (let i = 0; i < walkers.length; i++) {
    const ou = walkers[i].userData;
    if (ou && !ou.inside && !check(ou)) return false;
  }
  return true;
}

function advanceWalker(ud, now, fig) {
  const path = ud.path;
  const span = Math.max(0.5, path.b - path.a);
  if (ud.along == null) ud.along = ud.offset % span;
  if (!ud.dir) ud.dir = 1;
  // The first step used to take no time, so the body that reached the
  // screen was still the bind pose. Start a short stride on the load frame.
  const prev = ud.then == null ? now - 0.05 : ud.then;
  ud.then = now;
  const dt = Math.min(0.05, Math.max(0, now - prev));
  // Pauses and the stride share this step. A long frame used to expire the
  // pause on the wall clock and then snap the legs to a new phase.
  ud.clock = (ud.clock == null ? now : ud.clock) + dt;
  now = ud.clock;
  // A bout stays on its marks. The walk cycle was turning them down the
  // lane and waving the arms after the first pause ran out.
  if (ud.gang && !ud.flee) {
    ud.wait = 2;
    ud.speed = 0;
    ud.ease = 0;
    if (fig && ud.rig) poseGangFight(ud.rig, ud, now, 1);
    return;
  }
  if (ud.flow && ud.corner) __bus.stepHeatCorner(ud, dt);
  if (ud.nextAct == null) ud.nextAct = now + 1.2 + Math.abs(ud.offset * 5) % 4;
  const offLane = !!((ud.heat || ud.flow) && ud.corner);
  if (offLane) {
    ud.wait = 0;
    ud.held = false;
    ud.act = null;
  }
  const keep = path.keep == null ? 0.14 : path.keep;
  if (ud.railPos == null) ud.railPos = walkerRail(ud);
  if (!offLane && ud.wait > 0) {
    ud.wait -= dt;
    if (ud.act && ud.actLeft != null) {
      ud.actLeft -= dt;
      // A long court pause changes what they are doing instead of freezing one pose.
      if (ud.actLeft <= 0 && ud.wait > 1.4) {
        ud.actLeft = Math.min(ud.wait, 3.4);
      }
    }
    if (ud.wait <= 0) {
      ud.act = null;
      ud.actLeft = 0;
      ud.nextAct = now + 3.6 + Math.abs(ud.offset * 4) % 3.2;
    }
  } else if (!offLane) {
    let speed = ud.speed;
    ud.held = false;
    const myRail = walkerRail(ud);
    const myPos = ud.railPos;
    let blockedByWait = false;
    let blockedByPlayer = false;
    const checkOther = function (other) {
      if (!other || other === ud || other.heat || other.path !== path || other.along == null || walkerHome(other)) return;
      if (other.day && !dayCrowdNow() && !other.fig) return;
      // Ignore opposing-lane walkers who have enough lateral clearance to pass cleanly.
      const oPos = other.railPos != null ? other.railPos : walkerRail(other);
      const latGap = Math.abs(oPos - myPos) * keep;
      if (latGap >= 0.42) return;
      const ahead = (other.along - ud.along) * ud.dir;
      const opposing = (other.dir || 1) !== ud.dir;
      if ((other.wait > 0 || opposing) && ahead > 0.04 && ahead < 0.72) {
        blockedByWait = true;
      } else if (ahead > 0.08 && ahead < 1.25) {
        speed *= Math.max(0.28, (ahead - 0.08) / 1.15);
      }
    };
    // Scan both cityFolk and permanent pavement walkers so shared outer kerbs never ghost through each other.
    for (let i = 0; i < cityFolk.length; i++) checkOther(cityFolk[i]);
    for (let i = 0; i < walkers.length; i++) {
      const ou = walkers[i].userData;
      if (ou && !ou.inside) checkOther(ou);
    }
    // Avoid colliding with the player avatar on street level: slow, sidestep on front/flank, or yield cleanly.
    if (__bus.walkMode && !__bus.roofStay && !ud.heat && ud.x != null && ud.z != null) {
      const fwdX = Math.sin(ud.yaw || 0);
      const fwdZ = Math.cos(ud.yaw || 0);
      const pdx = __bus.walkX - ud.x;
      const pdz = __bus.walkZ - ud.z;
      const pdist = Math.hypot(pdx, pdz);
      const fwd = pdx * fwdX + pdz * fwdZ;
      const lat = Math.abs(pdx * fwdZ - pdz * fwdX);
      if (fwd > -0.10 && fwd < 1.25 && lat < 0.50) {
        if (fwd < 0.66 && lat < 0.44) {
          const otherRail = -myRail;
          if (keep >= 0.16 && railLaneClear(ud, path, otherRail)) {
            ud.rail = otherRail;
            speed *= 0.55;
          } else {
            blockedByPlayer = true;
            speed = 0;
            ud.held = true;
          }
        } else {
          speed *= Math.max(0.22, (fwd - 0.55) / 0.70);
        }
      } else if (pdist < 0.56) {
        // Player brushing flank or approaching closely from behind: sidestep if room exists, without deadlocking.
        const otherRail = -myRail;
        if (keep >= 0.16 && railLaneClear(ud, path, otherRail)) ud.rail = otherRail;
        if (fwd > -0.05) {
          blockedByPlayer = true;
          speed = 0;
          ud.held = true;
        }
      }
    }
    if (blockedByWait && !blockedByPlayer) {
      const otherRail = -myRail;
      if (keep >= 0.16 && railLaneClear(ud, path, otherRail)) {
        ud.rail = otherRail;
        ud.heldT = 0;
        speed *= 0.7;
      } else {
        ud.heldT = (ud.heldT || 0) + dt;
        if (ud.heldT > 2.6 && !ud.heat) {
          // If boxed in on a narrow single-file lane, turn around instead of ghosting through the waiting walker.
          const back = -ud.dir;
          const behind = Math.max(0, Math.min(span, ud.along + back * 0.5));
          if (Math.abs(behind - ud.along) > 0.12 && !walkerBlocked(path, behind, back, myRail)) {
            ud.dir = back;
            ud.wait = 0.25;
            ud.heldT = 0;
          } else {
            speed = 0;
            ud.held = true;
          }
        } else {
          speed = 0;
          ud.held = true;
        }
      }
    } else if (!blockedByPlayer) {
      ud.heldT = 0;
      // Gently drift back to the natural keep-left rail when it is open again.
      const naturalRail = ud.dir < 0 ? -1 : 1;
      if (myRail !== naturalRail && railLaneClear(ud, path, naturalRail)) {
        ud.rail = naturalRail;
      }
    }
    speed = __bus.runBellSlow(ud, speed);
    if (ud.wait <= 0 && !ud.heat && !blockedByPlayer && (tryGreet(ud, now) || tryLook(ud, now))) {
      // A greeting or a shop window just stopped them.
    } else if (ud.wait > 0 || blockedByPlayer || speed <= 0.005) {
      // Stopped or yielding this frame.
    } else {
      const rail = walkerRail(ud);
      let face = ud.dir;
      let step = speed * dt;
      if (ud.heat && step > 0.18) step = 0.18;
      if (ud.flow && ud.wait <= 0) flowConsiderTurn(ud);
      let landed = ud.along + step * face;
      if (landed >= span) {
        landed = span;
        if (!ud.heat && !ud.flow) face = -1;
      } else if (landed <= 0) {
        landed = 0;
        if (!ud.heat && !ud.flow) face = 1;
      }
      if (ud.flow && ud.corner) {
        // The corner step already has them. Do not walk through the wall.
      } else {
        const clear = walkerClear(path, ud.along, landed, face, rail);
        if (clear != null) {
          ud.along = clear;
          if (face !== ud.dir && !ud.heat && !ud.flow) ud.dir = face;
        } else {
          // The lane ahead is masonry. Turn back along the same rail. The
          // other side of the alley is a wall, so it is not a way out.
          // A flow walker who is boxed in takes a real corner, and leaves
          // only once the picture has let them go.
          const back = -face;
          const behind = Math.max(0, Math.min(span, ud.along + back * 0.5));
          const chestY = (ud.y == null ? GROUND_Y : ud.y) + 0.85;
          const behindOpen = Math.abs(behind - ud.along) > 0.12 && !walkerBlocked(path, behind, back, rail);
          const buried = walkerBlocked(path, ud.along, face, rail);
          if (buried) {
            const out = walkerEscape(path, ud.along, rail);
            if (out) {
              ud.along = out.along;
              ud.dir = out.dir;
              if (out.rail != null) { ud.rail = out.rail; ud.railPos = out.rail; }
              ud.act = null;
            } else if (ud.flow && !ud.corner && !figureRemember(ud, ud.x, chestY, ud.z)) ud.depart = 1;
          } else if (behindOpen) {
            if (ud.dir !== back) {
              ud.dir = back;
              ud.wait = 0.35;
              ud.act = null;
            }
          } else if (ud.flow && !ud.corner) {
            flowConsiderTurn(ud);
            if (!ud.corner && !figureRemember(ud, ud.x, chestY, ud.z)) ud.depart = 1;
          } else if (ud.heat && !ud.corner) __bus.heatConsiderTurn(ud);
        }
      }
    }
  }
  let along = ud.along;
  let dy = 0;
  if (!offLane) {
    const targetRail = walkerRail(ud);
    ud.railPos += (targetRail - ud.railPos) * Math.min(1, dt * 4.5);
    const frame = walkerFrame(path, along, ud.dir, ud.railPos);
    const yaw = frame.yaw;
    const pz = frame.worldZ;
    const footY = path.y == null ? GROUND_Y : path.y;
    // city adds another easting of k*z. Take it back off so the world point
    // stays on the lane, level with the walls, instead of inside them.
    const localX = fig && fig.parent === __bus.city ? frame.worldX - SHEAR_K * pz : frame.worldX;
    ud.x = localX;
    ud.y = footY;
    ud.z = pz;
    if (fig) fig.position.set(localX, footY, pz);
    const biasGoal = ud.wait > 0 && ud.act ? (ud.bias || 0) : 0;
    ud.biasEase = (ud.biasEase || 0) + (biasGoal - (ud.biasEase || 0)) * Math.min(1, dt * (ud.heat ? 7 : 2.4));
    const faceYaw = yaw + ud.biasEase;
    const yawNow = fig ? fig.rotation.y : (ud.yaw || 0);
    dy = Math.atan2(Math.sin(faceYaw - yawNow), Math.cos(faceYaw - yawNow));
    // A U-turn takes a moment. Small corrections while walking stay quick.
    const yawFollow = ud.heat ? (Math.abs(dy) > 0.7 ? 8 : 14) : (Math.abs(dy) > 0.7 ? 3.2 : 9);
    ud.yaw = yawNow + dy * Math.min(1, dt * yawFollow);
    if (fig) fig.rotation.y = ud.yaw;
  }
  if (ud.flow && !ud.corner) {
    const chestY = (ud.y == null ? GROUND_Y : ud.y) + 0.85;
    const seen = figureRemember(ud, ud.x, chestY, ud.z);
    if (seen && ud.rounded >= 1) ud.watched = 1;
    if (!seen && (ud.rounded >= 1 || ud.retire)) ud.depart = 1;
  }
  // A lane resident with no figure still advances. The pose needs a body.
  if (!fig) return;
  const endProx = Math.min(along, span - along);
  const turning = Math.min(1, Math.abs(dy) / 1.15);
  const stalled = !offLane && ud.alongPrev != null && Math.abs(along - ud.alongPrev) < 0.002;
  ud.alongPrev = along;
  const stride = (ud.wait > 0 || stalled) ? 0 : ud.held ? 0.25 : ((ud.heat || ud.corner) ? (1 - turning * 0.35) : Math.min(1, endProx / 0.55) * (1 - turning));
  if (ud.ease == null) ud.ease = ud.act ? 0 : 1;
  ud.ease += (stride - ud.ease) * Math.min(1, dt * (ud.heat ? 4.2 : 5));
  // Drive live studio head-turning toward greeting partner, player, or browsed shopfront.
  const pack = fig.studio;
  if (pack) {
    let wantLook = 0;
    if (ud.lookUntil && now < ud.lookUntil && ud.lookX != null) {
      const want = Math.atan2(ud.lookX - ud.x, ud.lookZ - ud.z);
      let ld = Math.atan2(Math.sin(want - (ud.yaw || 0)), Math.cos(want - (ud.yaw || 0)));
      wantLook = ld > 0.85 ? 0.85 : ld < -0.85 ? -0.85 : ld;
    } else if (ud.ease > 0.65) {
      const glanceWave = Math.sin(now * 0.23 + (ud.offset || 0) * 5);
      if (Math.abs(glanceWave) > 0.82) wantLook = Math.sign(glanceWave) * (Math.abs(glanceWave) - 0.82) * 1.8;
    }
    pack.look = (pack.look || 0) + (wantLook - (pack.look || 0)) * Math.min(1, dt * 6);
    pack.lookFresh = now;
  }
  __bus.flushFigure(fig);
}

// The shaft is parented to the forearm, which swings. Turn it back so the
// canopy stays over the fist and the shaft stays upright.
function standBrolly(rig) {
  const b = rig.brolly;
  if (!b || !b.parent) return;
  b.parent.updateWorldMatrix(true, false);
  brollyAim.inv.copy(b.parent.matrixWorld).invert();
  brollyAim.dir.set(0, 1, 0).transformDirection(brollyAim.inv);
  b.quaternion.setFromUnitVectors(brollyAim.up, brollyAim.dir);
  if (rig.brollyYaw) {
    brollyAim.yaw.setFromAxisAngle(brollyAim.dir, rig.brollyYaw);
    b.quaternion.premultiply(brollyAim.yaw);
  }
}

function brollyGrid() {
  if (!__bus.walkSolidFlat) __bus.buildWalkSolidGrid();
  return __bus.walkSolidFlat;
}

function brollyHits(x, z) {
  if (!__bus.walkSolidFlat) __bus.buildWalkSolidGrid();
  const list = __bus.walkSolidsAt(x, z);
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (x > b.wx - 0.03 && x < b.wx2 + 0.03 && z > b.z - 0.03 && z < b.z2 + 0.03) return true;
  }
  return false;
}

function tuckBrolly(fig) {
  const rig = fig.userData.rig;
  const b = rig && rig.brolly;
  if (!b) return;
  if (!b.userData.rest) b.userData.rest = b.position.clone();
  if (!b.visible) {
    b.position.copy(b.userData.rest);
    b.scale.set(1, 1, 1);
    return;
  }
  b.position.copy(b.userData.rest);
  b.scale.set(1, 1, 1);
  b.updateWorldMatrix(true, false);
  b.getWorldPosition(brollyTuck.wp);
  const S = fig.scale.x || 1;
  const R = (__bus.UMBRELLA.R + 0.02) * S;
  const cx = brollyTuck.wp.x, cz = brollyTuck.wp.z;
  let px = 0, pz = 0, bad = 0, worst = 0;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI * 0.25;
    const dx = Math.cos(a), dz = Math.sin(a);
    if (!brollyHits(cx + dx * R, cz + dz * R)) continue;
    px -= dx;
    pz -= dz;
    bad++;
    let depth = 0.1;
    if (brollyHits(cx + dx * (R - 0.14), cz + dz * (R - 0.14))) depth = 0.18;
    if (brollyHits(cx + dx * (R - 0.28), cz + dz * (R - 0.28))) depth = 0.32;
    if (brollyHits(cx + dx * 0.06, cz + dz * 0.06)) depth = R;
    if (depth > worst) worst = depth;
  }
  if (!bad) return;
  let len = Math.hypot(px, pz);
  if (len < 0.2) {
    px = 0;
    pz = 0;
    for (let ring = 0.2; ring <= 0.7 && len < 0.2; ring += 0.16) {
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI * 0.25;
        const dx = Math.cos(a), dz = Math.sin(a);
        if (!brollyHits(cx + dx * ring, cz + dz * ring)) {
          px = dx;
          pz = dz;
          len = 1;
          worst = Math.max(worst, R);
          break;
        }
      }
    }
  }
  let nx = cx, nz = cz;
  if (len > 0.05) {
    const shift = Math.min(0.34, worst + 0.04);
    nx += px / len * shift;
    nz += pz / len * shift;
  }
  let rad = R;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI * 0.25;
    const dx = Math.cos(a), dz = Math.sin(a);
    let free = rad;
    if (brollyHits(nx + dx * rad, nz + dz * rad)) free = rad * 0.72;
    if (brollyHits(nx + dx * free, nz + dz * free)) free = rad * 0.5;
    if (brollyHits(nx + dx * free, nz + dz * free)) free = rad * 0.34;
    if (free < rad) rad = free;
  }
  const s = Math.max(0.42, Math.min(1, rad / R));
  if (s < 0.98) b.scale.set(s, 1, s);
  if (nx !== cx || nz !== cz) {
    brollyTuck.desired.set(nx, brollyTuck.wp.y, nz);
    b.parent.worldToLocal(brollyTuck.desired);
    b.position.copy(brollyTuck.desired);
  }
  if (!fig.userData.tucked) {
    fig.userData.tucked = 1;
    tuckBrolly.figs = (tuckBrolly.figs || 0) + 1;
  }
  if (worst > (tuckBrolly.worst || 0)) {
    tuckBrolly.worst = worst;
    tuckBrolly.sample = { x: +cx.toFixed(2), z: +cz.toFixed(2), y: +brollyTuck.wp.y.toFixed(2), worst: +worst.toFixed(2) };
  }
}

function gatherStreetPaths() {
  __bus.bakeWalk();
  const out = [];
  __bus.VOIDS.forEach(v => {
    if (v.court || v.notch) return;
    const dx = v.x2 - v.x, dz = v.z2 - v.z;
    const thick = Math.min(dx, dz), long = Math.max(dx, dz);
    if (thick < 1.15 || thick > 4.2 || long < 9) return;
    const ns = dx < dz;
    const c = ns ? (v.x + v.x2) / 2 : (v.z + v.z2) / 2;
    const a0 = (ns ? v.z : v.x) + 0.85;
    const b0 = (ns ? v.z2 : v.x2) - 0.85;
    const keep = Math.min(0.32, Math.max(0.14, Math.min(thick * 0.5 - 0.24, (thick - 0.65) * 0.30)));
    const probe = { axis: ns ? "z" : "x", c, a: 0, b: 1e9, keep };
    function crowded(t) {
      const x = ns ? c : t, z = ns ? t : c;
      if ((x - 21.2) * (x - 21.2) + (z - 99) * (z - 99) < 1) return true;
      // Both keep-left sides, in the same world place a walker will stand.
      return walkerBlocked(probe, t, 1) || walkerBlocked(probe, t, -1);
    }
    let run = null;
    for (let t = a0; t <= b0 + 0.01; t += 0.5) {
      const bad = crowded(t);
      if (!bad && run == null) run = t;
      if (bad && run != null) {
        const end = t - 0.5;
        if (end - run >= 6.5) out.push({ axis: ns ? "z" : "x", c, a: run, b: end, thick, keep });
        run = null;
      }
    }
    if (run != null && b0 - run >= 6.5) out.push({ axis: ns ? "z" : "x", c, a: run, b: b0, thick, keep });
  });
  out.sort((p, q) => (q.b - q.a) - (p.b - p.a));
  return out;
}

function addWalker(path, spec, i, place) {
  let wear = spec;
  if (path.thick < 2.2 && spec.prop === "pole") wear = __bus.outfits[(i + 4) % __bus.outfits.length];
  if (path.thick < 2.2 && wear.prop === "pole") wear = __bus.outfits[0];
  const inside = !!(place && place.inside);
  const fig = inside ? null : makeCitizen(wear);
  const ud = fig ? fig.userData : { rig: __bus.folkStub(wear) };
  const span = Math.max(0.5, path.b - path.a);
  ud.path = path;
  ud.speed = place && place.speed != null ? place.speed
    : wear.speed != null ? wear.speed
    : wear.gait === "slow" ? 0.52 + (i % 3) * 0.05 : wear.gait === "load" ? 0.64 : 0.78 + (i % 5) * 0.06;
  ud.offset = (i * 2.35) % 3.1;
  ud.scale = wear.scale || 1;
  ud.wear = wear;
  ud.role = (place && place.role) || wear.role || null;
  ud.flow = place && place.flow ? 1 : 0;
  const dir = place ? place.dir : (i % 2 ? -1 : 1);
  const along = place ? place.along : (i * 5.1 + path.a) % span;
  ud.dir = dir;
  ud.rail = dir < 0 ? -1 : 1;
  ud.railPos = ud.rail;
  ud.along = along;
  ud.live = 1;
  ud.inside = inside ? 1 : 0;
  ud.wait = (place && place.wait > 0) ? place.wait : 0;
  ud.ease = ud.wait > 0 ? 0 : 1;
  ud.bias = 0;
  ud.biasEase = 0;
  ud.act = ud.wait > 0 ? "gaze" : null;
  ud.chatCool = 0;
  ud.who = addWalker.seq = (addWalker.seq || 0) + 1;
  ud.day = place && place.day ? 1 : 0;
  ud.meetCool = (ud.who % 5) * 0.4;
  ud.lookCool = (ud.who % 13) * 0.9;
  ud.fig = fig;
  const yaw0 = path.axis === "z" ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  ud.yaw = yaw0;
  if (fig) fig.rotation.y = yaw0;
  if (walkerBlocked(path, ud.along, ud.dir, ud.rail)) {
    let parked = false;
    for (let t = 0; t <= span && !parked; t += 0.45) {
      if (!walkerBlocked(path, t, ud.dir, ud.rail)) {
        ud.along = t;
        parked = true;
      }
    }
    if (!parked) {
      const flip = -ud.dir;
      const flipRail = flip < 0 ? -1 : 1;
      for (let t = 0; t <= span && !parked; t += 0.45) {
        if (!walkerBlocked(path, t, flip, flipRail)) {
          ud.along = t;
          ud.dir = flip;
          ud.rail = flipRail;
          ud.railPos = flipRail;
          ud.yaw = path.axis === "z" ? (flip > 0 ? 0 : Math.PI) : (flip > 0 ? Math.PI / 2 : -Math.PI / 2);
          if (fig) fig.rotation.y = ud.yaw;
          parked = true;
        }
      }
    }
    if (!parked) return null;
  }
  if (ud.act) ud.bias = actBias(ud);
  const frame = walkerFrame(path, ud.along, ud.dir, ud.rail);
  ud.x = frame.worldX;
  ud.z = frame.worldZ;
  ud.y = path.y == null ? GROUND_Y : path.y;
  ud.yaw = frame.yaw;
  if (fig) {
    fig.rotation.y = ud.yaw;
    __bus.vfx.add(fig);
    walkers.push(fig);
  } else cityFolk.push(ud);
  return fig;
}

function keeperTrade(kind, i) {
  if (kind === "dentist" || kind === "doctor") return "clinic";
  if (kind === "pharmacy" || kind === "herbal" || kind === "bonesetter") return "grind";
  if (kind === "cafe" || kind === "tofu") return "pour";
  if (kind === "bbq") return "chop";
  if (kind === "dogmeat") return (i & 1) ? "make" : "chop";
  if (kind === "fishball" || kind === "noodle" || kind === "plastic" || kind === "grocery" || kind === "rice" || kind === "water") return "make";
  if (kind === "textile" || kind === "joss") return "sew";
  if (kind === "barber") return "cut";
  if (kind === "electrical" || kind === "hardware") return "splice";
  if (kind === "mahjong") return "elder";
  if (kind === "paikau") return "ledger";
  return "counter";
}

function keeperWear(kind, i, stance) {
  const alts = KEEPER_ALT[kind];
  const src = alts ? alts[i % alts.length] : (KEEPER_LOOK[kind] || __bus.STUDIO.cheung);
  const wear = { gait: src.gait || "slow" };
  for (const k in src) wear[k] = src[k];
  if (stance === "sit" && (wear.hair === "bob" || wear.hair === "bun")) wear.skirt = false;
  return wear;
}

// Shopkeepers stream in with the other NPCs, at NPC_AWAY from the player.
function prepareKeeperPosts() {
  for (let i = 0; i < __bus.shopPosts.length; i++) {
    const post = __bus.shopPosts[i];
    if (!post || post.unplaced) continue;
    let skip = false;
    for (let j = 0; j < keeperPosts.length; j++) {
      const q = keeperPosts[j];
      const dx = post.x - q.x, dz = post.z - q.z;
      if (dx * dx + dz * dz < 0.2) { skip = true; break; }
    }
    if (skip) continue;
    // A shared sine made a whole street nod on one beat. The phase and the
    // rate stay with the post, so a keeper who leaves the frame and comes
    // back is still on the same loop, just not on the neighbour's.
    const phase = __bus.lotRoll(post.x, post.z, 0xA11 + i) * Math.PI * 2;
    const phase2 = __bus.lotRoll(post.z, post.x, 0xB22 + i) * Math.PI * 2;
    const rate = 0.64 + __bus.lotRoll(post.x + 3, post.z + 5, 0xC33 + i) * 0.82;
    // Square to the gate. A twist put the hands through the jamb into the next bay.
    const rot = post.rot;
    const kp = {
      x: post.x, y: post.y, z: post.z, rot: rot, kind: post.kind,
      fx: Math.sin(rot), fz: Math.cos(rot), i: i, fig: null,
      phase: phase, phase2: phase2, rate: rate,
      stance: post.stance || "work", span: post.span || 4
    };
    keeperPosts.push(kp);
    keeperByShopPost.set(i, kp);
  }
}

function seatKeeper(rig) {
  rig.hip.position.y = KEEPER_SIT_HIP;
  rig.legL.pivot.rotation.x = KEEPER_SIT_THIGH;
  rig.legR.pivot.rotation.x = KEEPER_SIT_THIGH;
  rig.legL.knee.rotation.x = KEEPER_SIT_KNEE;
  rig.legR.knee.rotation.x = KEEPER_SIT_KNEE;
  rig.legL.ankle.rotation.x = -(KEEPER_SIT_THIGH + KEEPER_SIT_KNEE);
  rig.legR.ankle.rotation.x = -(KEEPER_SIT_THIGH + KEEPER_SIT_KNEE);
}

function spawnKeeper(post, now) {
  const fig = makeCitizen(keeperWear(post.kind, post.i, post.stance));
  fig.position.set(post.x, post.y, post.z);
  fig.rotation.y = post.rot;
  fig.userData.live = 1;
  fig.userData.keeper = 1;
  fig.userData.post = post;
  fig.userData.trade = keeperTrade(post.kind, post.i);
  fig.userData.stance = post.stance || "work";
  fig.userData.offset = post.phase;
  fig.userData.phase = post.phase;
  fig.userData.phase2 = post.phase2;
  fig.userData.rate = post.rate;
  fig.userData.scale = 1;
  fig.userData.greetUntil = 0;
  fig.userData.greetCool = 0;
  fig.userData.aimYaw = 0;
  fig.userData.talkAmp = 0;
  fig.userData.then = now - 0.4;
  // Seated shopkeepers use their built-in weathered Hong Kong red plastic stool
  // (rig.stool) — no overlapping secondary chair mesh to clip or leak into roof mirrors.
  if (fig.userData.stance === "sit") seatKeeper(fig.userData.rig);
  else fig.userData.rig.hip.position.y = __bus.THIGH_L + __bus.SHIN_L + 0.04;
  __bus.wakeFigure(fig);
  __bus.vfx.add(fig);
  keepers.push(fig);
  post.fig = fig;
}

function disposeOwned(fig, forceDispose) {
  if (!fig) return;
  if (!forceDispose && fig._poolSpecId) {
    releaseCitizen(fig);
    return;
  }
  disposeOwnedSet.clear();
  fig.traverse(function (obj) {
    if (!obj.isMesh || obj.name === "figContact") return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat || disposeOwnedSet.has(mat) || mat.userData.voxelShared || mat.userData.figContact) continue;
      disposeOwnedSet.add(mat);
      for (let t = 0; t < DISPOSE_TEX_SLOTS.length; t++) {
        const tex = mat[DISPOSE_TEX_SLOTS[t]];
        if (tex && tex.isTexture) tex.dispose();
      }
      mat.dispose();
    }
    const geo = obj.geometry;
    if (!geo || geo === __bus.unitBoxGeo || (geo.userData && geo.userData.voxelSharedGeo) || disposeOwnedSet.has(geo)) return;
    disposeOwnedSet.add(geo);
    geo.dispose();
  });
  disposeOwnedSet.clear();
  if (fig.parent) fig.parent.remove(fig);
}

function dropKeeper(post) {
  const fig = post.fig;
  if (post.chair) {
    if (post.chair.parent) post.chair.parent.remove(post.chair);
    post.chair = null;
  }
  if (!fig) return;
  post.fig = null;
  const at = keepers.indexOf(fig);
  if (at >= 0) keepers.splice(at, 1);
  disposeOwned(fig);
}

function dropKeepers() {
  for (let i = 0; i < keeperPosts.length; i++) {
    if (keeperPosts[i].fig) dropKeeper(keeperPosts[i]);
  }
}

function refreshFigureView() {
  const cp = camera.position, cq = camera.quaternion, pe = camera.projectionMatrix.elements;
  if (keeperView.ready
    && keeperView.cx === cp.x && keeperView.cy === cp.y && keeperView.cz === cp.z
    && keeperView.qx === cq.x && keeperView.qy === cq.y && keeperView.qz === cq.z && keeperView.qw === cq.w
    && keeperView.p0 === pe[0] && keeperView.p5 === pe[5] && keeperView.p10 === pe[10] && keeperView.p14 === pe[14]) {
    return;
  }
  keeperView.cx = cp.x; keeperView.cy = cp.y; keeperView.cz = cp.z;
  keeperView.qx = cq.x; keeperView.qy = cq.y; keeperView.qz = cq.z; keeperView.qw = cq.w;
  keeperView.p0 = pe[0]; keeperView.p5 = pe[5]; keeperView.p10 = pe[10]; keeperView.p14 = pe[14];
  keeperView.ready = true;
  camera.updateMatrixWorld();
  keeperView.mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  keeperView.frustum.setFromProjectionMatrix(keeperView.mat);
}

// How far a body sphere sits inside the lens. Positive is in the picture,
// zero is touching the frame, negative is fully outside.
function figureViewGap(x, y, z, radius) {
  const c = keeperView.sphere.center;
  c.set(x, y, z);
  const planes = keeperView.frustum.planes;
  let gap = Infinity;
  for (let i = 0; i < planes.length; i++) {
    const g = planes[i].distanceToPoint(c) + radius;
    if (g < gap) gap = g;
  }
  return gap;
}

function figureInView(x, y, z, radius) {
  return figureViewGap(x, y, z, radius) >= 0;
}

function figurePlaying(x, y, z) {
  return figureViewGap(x, y, z, FIGURE_LIMB) >= 0;
}

// The camera still has this body. A head or a hand in the frame counts, so
// the figure is not hidden or removed while any of it is on screen.
function figureHeld(x, y, z) {
  return figureViewGap(x, y, z, FIGURE_LIMB) > -0.45;
}

function figureRemember(rec, x, y, z) {
  const t = performance.now() * 0.001;
  if (figureHeld(x, y, z)) {
    if (rec) rec.seenUntil = t + FIGURE_GRACE;
    return true;
  }
  return !!(rec && t < (rec.seenUntil || 0));
}

function npcAway(x, z) {
  return Math.hypot((x || 0) - __bus.walkX, (z || 0) - __bus.walkZ) > NPC_AWAY;
}

function figureSpawnInView(x, y, z, dist) {
  const lead = (typeof __bus.streamMotion !== "undefined" && __bus.streamMotion) ? __bus.streamMotion.angLead * (dist || 0) : 0;
  return figureViewGap(x, y, z, FIGURE_LIMB + 1.25 + lead) >= 0;
}

// Rejects solid tenement blocks (>= ~1.0 m wide x >= 0.85 m deep) while ignoring thin pillars, hydrants, and lamp posts.
function npcWallOccluded(x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 2.2) return false;
  const ux = dx / dist, uz = dz / dist;
  const px = -uz * 0.48, pz = ux * 0.48;
  const opts = npcWallOccluded.opts || (npcWallOccluded.opts = {
    pad: 0, bodies: false, clutter: false, sleepers: false
  });
  const limit = dist - 0.9;
  for (let d = 1.0; d < limit; d += 0.65) {
    const cx = x0 + ux * d, cz = z0 + uz * d;
    if (!__bus.walkBlocked(cx, cz, opts)) continue;
    if (!__bus.walkBlocked(cx + px, cz + pz, opts) || !__bus.walkBlocked(cx - px, cz - pz, opts)) continue;
    const dNext = Math.min(limit, d + 0.85);
    if (dNext <= d + 0.25) return true;
    const nx = x0 + ux * dNext, nz = z0 + uz * dNext;
    if (__bus.walkBlocked(nx, nz, opts) && __bus.walkBlocked(nx + px, nz + pz, opts) && __bus.walkBlocked(nx - px, nz - pz, opts)) {
      return true;
    }
  }
  return false;
}

// Flow bodies are skinned through the near bubble, including off camera, so a
// turn of the head does not build the figure on the frame it walks into view.
// Farther out they are skinned only as they reach the edge of the lens.
function flowRecordAway(ud, x, y, z) {
  const d = Math.hypot((x || 0) - __bus.walkX, (z || 0) - __bus.walkZ);
  if (d <= FLOW_DROP && figureRemember(ud, x, y, z)) return false;
  if (d <= FLOW_MESH) return false;
  if (d < FLOW_DROP && figureViewGap(x, y, z, FIGURE_LIMB) > -1.45) return false;
  return true;
}

function emptyFigureOffer() {
  return { a: -1, b: -1, ag: -Infinity, bg: -Infinity, ad: Infinity, bd: Infinity };
}

function offerFigure(slot, gap, dist2, index) {
  if (gap > slot.ag || (gap === slot.ag && dist2 < slot.ad)) {
    slot.bg = slot.ag; slot.b = slot.a; slot.bd = slot.ad;
    slot.ag = gap; slot.a = index; slot.ad = dist2;
  } else if (gap > slot.bg || (gap === slot.bg && dist2 < slot.bd)) {
    slot.bg = gap; slot.b = index; slot.bd = dist2;
  }
}

function makeTopFigureBuffer() {
  return {
    n: 0,
    visTotal: 0,
    idx: new Int32Array(TOP_FIG_CAP),
    pri: new Float64Array(TOP_FIG_CAP),
    d2: new Float64Array(TOP_FIG_CAP),
    vis: new Uint8Array(TOP_FIG_CAP)
  };
}

function resetTopFigures(buf) {
  buf.n = 0;
  buf.visTotal = 0;
  return buf;
}

function offerTopFigure(buf, priority, dist2, index, isVis) {
  if (isVis) buf.visTotal++;
  let n = buf.n;
  if (n === TOP_FIG_CAP && (priority < buf.pri[n - 1] || (priority === buf.pri[n - 1] && dist2 >= buf.d2[n - 1]))) {
    return;
  }
  let pos = n < TOP_FIG_CAP ? n++ : (TOP_FIG_CAP - 1);
  while (pos > 0 && (priority > buf.pri[pos - 1] || (priority === buf.pri[pos - 1] && dist2 < buf.d2[pos - 1]))) {
    buf.idx[pos] = buf.idx[pos - 1];
    buf.pri[pos] = buf.pri[pos - 1];
    buf.d2[pos] = buf.d2[pos - 1];
    buf.vis[pos] = buf.vis[pos - 1];
    pos--;
  }
  buf.idx[pos] = index;
  buf.pri[pos] = priority;
  buf.d2[pos] = dist2;
  buf.vis[pos] = isVis ? 1 : 0;
  buf.n = n;
}

// After eleven the pavements thin out. The same one in three stays, and
// the rest are back after eight. The shop gates keep their own hours.
// Someone still in the picture keeps walking until they leave it.
function streetBusyNow() {
  const hour = __bus.clockHour();
  return hour >= 8 && hour < 23;
}

// The extra residents are out from eight until ten. After ten they keep
// walking only while they are still in the picture, then the record waits.
function dayCrowdNow() {
  const hour = __bus.clockHour();
  return hour >= 8 && hour < 22;
}

function folkOut(ud) {
  return walkerHome(ud) || !!(ud && ud.day && !dayCrowdNow());
}

function walkerHome(ud) {
  if (ud && ud.flow) return false;
  return !!(ud && ud.who && !streetBusyNow() && (ud.who % 3) !== 0);
}

function streetCrowdScale() {
  const hour = __bus.clockHour();
  if (hour >= 23 || hour < 8) return 0.5;
  if (hour >= 20) return 0.75;
  return 1;
}

function flowCell(x, z) {
  return ((x / 18) | 0) + ":" + ((z / 18) | 0);
}

function ensureFlowAnchors() {
  if (flowAnchors) return flowAnchors;
  const list = [];
  for (let i = 0; i < streetPaths.length; i++) {
    const path = streetPaths[i];
    if (!path || path.world) continue;
    const span = path.b - path.a;
    if (span < 9) continue;
    const count = Math.max(1, Math.round(span / FLOW_ANCHOR));
    for (let k = 0; k < count; k++) {
      const along = span * ((k + 0.5) / count);
      if (along < 2.1 || span - along < 2.1) continue;
      const openPos = !walkerBlocked(path, along, 1);
      const openNeg = !walkerBlocked(path, along, -1);
      if (!openPos && !openNeg) continue;
      const frame = walkerFrame(path, along, openPos ? 1 : -1);
      list.push({
        path: path,
        along: along,
        x: frame.worldX,
        z: frame.worldZ,
        y: path.y == null ? GROUND_Y : path.y,
        cell: flowCell(frame.worldX, frame.worldZ),
        either: openPos && openNeg ? 1 : 0,
        dir: openPos ? 1 : -1
      });
    }
  }
  flowAnchors = list;
  return list;
}

function streetCrowdCap() {
  const anchors = ensureFlowAnchors();
  const r2 = FLOW_SIM * FLOW_SIM;
  let n = 0;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const dx = a.x - __bus.walkX, dz = a.z - __bus.walkZ;
    if (dx * dx + dz * dz <= r2) n++;
  }
  const ceiling = pace.tier === 0 ? 56 : 80;
  return Math.max(0, Math.min(ceiling, Math.round(n * streetCrowdScale())));
}

function flowGapClear(x, z) {
  const min2 = FLOW_GAP * FLOW_GAP;
  for (let i = 0; i < cityFolk.length; i++) {
    const ud = cityFolk[i];
    if (!ud || ud.depart) continue;
    const dx = (ud.x || 0) - x, dz = (ud.z || 0) - z;
    if (dx * dx + dz * dz < min2) return false;
  }
  for (let i = 0; i < walkers.length; i++) {
    const fig = walkers[i];
    const ud = fig.userData;
    if (!ud || ud.inside) continue;
    const px = ud.x == null ? fig.position.x : ud.x;
    const pz = ud.z == null ? fig.position.z : ud.z;
    const dx = px - x, dz = pz - z;
    if (dx * dx + dz * dz < min2) return false;
  }
  return true;
}

function drunkHour() {
  return __bus.hourInSpan(__bus.clockHour(), [23, 3]);
}

function flowChooseLink(ud) {
  const map = __bus.heatBuildGraph();
  const ends = map.get(ud.path);
  if (!ends) return null;
  const end = ud.dir > 0 ? 1 : 0;
  const options = ends[end];
  if (!options || !options.length) return null;
  const turns = [];
  for (let i = 0; i < options.length; i++) {
    if (options[i].path !== ud.path) turns.push(options[i]);
  }
  if (!turns.length) return null;
  const corners = [];
  for (let i = 0; i < turns.length; i++) {
    if (turns[i].path.axis !== ud.path.axis) corners.push(turns[i]);
  }
  const pool = corners.length ? corners : turns;
  // Step toward the picture, so a side lane feeds the street in view
  // instead of everyone pacing the alley they were born on.
  let bestGap = -1e9;
  const ranked = [];
  for (let i = 0; i < pool.length; i++) {
    const link = pool[i];
    const span = Math.max(0.5, link.path.b - link.path.a);
    const along = Math.max(0.4, Math.min(span - 0.4, (link.at || 0) + (link.dir || 1) * 1.6));
    const frame = walkerFrame(link.path, along, link.dir || 1);
    const y = (link.path.y == null ? GROUND_Y : link.path.y) + 0.85;
    const gap = figureViewGap(frame.worldX, y, frame.worldZ, 0.5);
    ranked.push({ link: link, gap: gap });
    if (gap > bestGap) bestGap = gap;
  }
  const top = [];
  for (let i = 0; i < ranked.length; i++) {
    if (bestGap - ranked[i].gap < 0.6) top.push(ranked[i].link);
  }
  return top[(Math.random() * top.length) | 0];
}

function flowConsiderTurn(ud) {
  if (!ud.flow || ud.corner || !ud.path || ud.wait > 0) return;
  const span = ud.path.b - ud.path.a;
  const remain = ud.dir > 0 ? span - ud.along : ud.along;
  const chestY = (ud.y == null ? GROUND_Y : ud.y) + 0.85;
  if (remain < 2.4 && figureRemember(ud, ud.x, chestY, ud.z)) ud.watched = 1;
  if (remain > 1.55) return;
  const link = flowChooseLink(ud);
  if (!link) {
    if (remain < 0.4 && !figureRemember(ud, ud.x, chestY, ud.z)) ud.depart = 1;
    else if (remain < 0.35) ud.dir = -ud.dir;
    return;
  }
  ud.corner = link;
}

function crowdSpawnHidden() {
  const anchors = ensureFlowAnchors();
  const drunks = drunkHour();
  const occ = {};
  for (let i = 0; i < cityFolk.length; i++) {
    const ud = cityFolk[i];
    if (!ud.flow || ud.depart) continue;
    const c = flowCell(ud.x || 0, ud.z || 0);
    occ[c] = (occ[c] || 0) + 1;
  }
  let bestN = 1e9;
  const pool = [];
  const near2 = FLOW_RING_NEAR * FLOW_RING_NEAR;
  const far2 = FLOW_RING_FAR * FLOW_RING_FAR;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const dx = a.x - __bus.walkX, dz = a.z - __bus.walkZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < near2 || d2 > far2) continue;
    const foot = a.y == null ? GROUND_Y : a.y;
    const gap = figureViewGap(a.x, foot + 0.85, a.z, FIGURE_LIMB);
    if (gap > -0.45) continue;
    if (d2 < 12 * 12 && gap > -1.05) continue;
    if (__bus.nearEntrySpot(a.x, a.z, __bus.ENTRY_NPC_CLEAR_R)) continue;
    if (!flowGapClear(a.x, a.z)) continue;
    const n = occ[a.cell] || 0;
    if (n > bestN) continue;
    if (n < bestN) {
      bestN = n;
      pool.length = 0;
    }
    pool.push(a);
  }
  if (!pool.length) return null;
  for (let t = 0; t < Math.min(8, pool.length); t++) {
    const a = pool[(Math.random() * pool.length) | 0];
    const span = a.path.b - a.path.a;
    const shifts = [(Math.random() - 0.5) * 1.2, 0];
    for (let s = 0; s < shifts.length; s++) {
      let along = a.along + shifts[s];
      if (along < 0.9) along = 0.9;
      if (along > span - 0.9) along = span - 0.9;
      let dir = a.dir;
      if (a.either) {
        const fore = walkerFrame(a.path, Math.min(span - 0.4, along + 1.4), 1);
        const aft = walkerFrame(a.path, Math.max(0.4, along - 1.4), -1);
        const y = (a.path.y == null ? GROUND_Y : a.path.y) + 0.85;
        const gf = figureViewGap(fore.worldX, y, fore.worldZ, 0.6);
        const gb = figureViewGap(aft.worldX, y, aft.worldZ, 0.6);
        dir = gf >= gb ? 1 : -1;
      }
      const remain = dir > 0 ? span - along : along;
      if (remain < 2.6) {
        const flip = -dir;
        const back = flip > 0 ? span - along : along;
        if (back > remain && !walkerBlocked(a.path, along, flip)) dir = flip;
      }
      if (walkerBlocked(a.path, along, dir)) continue;
      const frame = walkerFrame(a.path, along, dir);
      const dist = Math.hypot(frame.worldX - __bus.walkX, frame.worldZ - __bus.walkZ);
      if (dist < FLOW_RING_NEAR - 0.6 || dist > FLOW_RING_FAR + 1) continue;
      const foot = a.path.y == null ? GROUND_Y : a.path.y;
      const gap = figureViewGap(frame.worldX, foot + 0.85, frame.worldZ, FIGURE_LIMB);
      if (gap > -0.45) continue;
      if (dist < 12 && gap > -1.05) continue;
      if (!flowGapClear(frame.worldX, frame.worldZ)) continue;
      return {
        path: a.path,
        along: along,
        dir: dir,
        drunk: drunks && Math.random() < 0.4,
        wide: a.path.thick >= 2.8
      };
    }
  }
  return null;
}

function stepStreetCrowd(now) {
  if (!__bus.walkMode || __bus.roofStay || camera.position.y >= 14) return;
  refreshFigureView();
  const cap = streetCrowdCap();
  const night = drunkHour();
  const drop2 = FLOW_DROP * FLOW_DROP;
  let live = 0;
  for (let i = cityFolk.length - 1; i >= 0; i--) {
    const ud = cityFolk[i];
    if (!ud.flow) continue;
    if (ud.role === "drunk" && !night) ud.retire = 1;
    const chestY = (ud.y == null ? GROUND_Y : ud.y) + 0.85;
    const seen = figureRemember(ud, ud.x, chestY, ud.z);
    if (ud.depart && !ud.corner && !seen) {
      dropFolk(ud);
      cityFolk.splice(i, 1);
      continue;
    }
    if (!ud.depart && !seen) {
      const dx = (ud.x || 0) - __bus.walkX, dz = (ud.z || 0) - __bus.walkZ;
      if (dx * dx + dz * dz > drop2) ud.retire = 1;
    }
    if (!ud.depart) live++;
  }
  if (live > cap) {
    const spare = [];
    for (let i = 0; i < cityFolk.length; i++) {
      const ud = cityFolk[i];
      if (!ud.flow || ud.depart || ud.retire) continue;
      const chestY = (ud.y == null ? GROUND_Y : ud.y) + 0.85;
      if (figureRemember(ud, ud.x, chestY, ud.z)) continue;
      spare.push(ud);
    }
    spare.sort(function (a, b) {
      const da = ((a.x || 0) - __bus.walkX) * ((a.x || 0) - __bus.walkX) + ((a.z || 0) - __bus.walkZ) * ((a.z || 0) - __bus.walkZ);
      const db = ((b.x || 0) - __bus.walkX) * ((b.x || 0) - __bus.walkX) + ((b.z || 0) - __bus.walkZ) * ((b.z || 0) - __bus.walkZ);
      return db - da;
    });
    const extra = live - cap;
    for (let i = 0; i < spare.length && i < extra; i++) spare[i].retire = 1;
  }
  const births = pace.tier === 0 ? 1 : 2;
  for (let n = 0; n < births && live < cap; n++) {
    const spot = crowdSpawnHidden();
    if (!spot) break;
    const wear = spot.drunk
      ? __bus.wearCopy(Math.random() < 0.5 ? __bus.STUDIO.choi : __bus.STUDIO.leung, { gait: "slow", role: "drunk" })
      : __bus.outfits[(stepStreetCrowd.seq = (stepStreetCrowd.seq || 0) + 1) % __bus.outfits.length];
    const before = cityFolk.length;
    const seq = stepStreetCrowd.seq || 1;
    addWalker(spot.path, wear, seq, {
      dir: spot.dir,
      along: spot.along,
      inside: true,
      flow: 1,
      speed: spot.drunk ? 0.46 : (spot.wide ? (0.94 + (seq % 5) * 0.06) : (0.78 + (seq % 4) * 0.05)),
      role: spot.drunk ? "drunk" : null
    });
    if (cityFolk.length === before) break;
    live++;
  }
}

function noteShopHours() {
  const hour = __bus.clockHour();
  let stamp = "";
  for (let i = 1; i < __bus.SHOP_HOUR_KIND.length; i++) {
    stamp += __bus.hourInSpan(hour, __bus.SHOP_HOURS[__bus.SHOP_HOUR_KIND[i]]) ? "1" : "0";
  }
  if (!shopHourStamp) {
    shopHourStamp = stamp;
    shopsHourFlip = false;
    return;
  }
  shopsHourFlip = stamp !== shopHourStamp;
  if (shopsHourFlip) shopHourStamp = stamp;
}

function runIsKeeperJobPost(postIdx) {
  const jobs = (typeof __bus.run !== "undefined" && __bus.run && __bus.run.jobs) ? __bus.run.jobs : null;
  if (jobs) {
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      if ((j.state === "carried" || j.state === "dropped") && j.keeper && j.post === postIdx) return true;
    }
  }
  const slips = (typeof __bus.run !== "undefined" && __bus.run && __bus.run.slipShops) ? __bus.run.slipShops : null;
  if (slips) {
    for (let i = 0; i < slips.length; i++) {
      const s = slips[i];
      if (s && s.slip && s.slip.starter && (s.post === postIdx || (s.keeper && s.keeper.i === postIdx))) return true;
    }
  }
  return false;
}

function syncKeepers(now) {
  // Gate ground-floor shopkeepers off while walking across rooftops or elevated aerial views.
  const onStreet = __bus.walkMode && !__bus.roofStay && camera.position.y < 14;
  if (!syncKeepers.quat) syncKeepers.quat = new THREE.Quaternion();
  const modeChanged = syncKeepers.wasOnStreet !== onStreet;
  let camMoved = false;
  if (onStreet && !modeChanged && now >= (syncKeepers.fastAt || 0)) {
    const mdx = __bus.walkX - (syncKeepers.lastX || 0);
    const mdz = __bus.walkZ - (syncKeepers.lastZ || 0);
    const turned = Math.abs(syncKeepers.quat.dot(camera.quaternion));
    camMoved = (mdx * mdx + mdz * mdz >= 1.44) || turned <= 0.9985;
  }
  if (!modeChanged && !camMoved && now < (syncKeepers.nextAt || 0)) return;
  syncKeepers.wasOnStreet = onStreet;
  syncKeepers.fastAt = now + 0.032;
  syncKeepers.nextAt = now + 0.16;
  syncKeepers.lastX = __bus.walkX;
  syncKeepers.lastZ = __bus.walkZ;
  syncKeepers.quat.copy(camera.quaternion);
  noteShopHours();
  refreshFigureView();
  const top = resetTopFigures(syncKeepers.top || (syncKeepers.top = makeTopFigureBuffer()));
  const offCap = pace.tier === 0 ? 1 : 2;
  const burstCap = pace.tier === 0 ? 4 : 6;
  for (let i = 0; i < keeperPosts.length; i++) {
    const post = keeperPosts[i];
    const py = post.y + 0.85;
    const dx = post.x - __bus.walkX;
    const dz = post.z - __bus.walkZ;
    const d2 = dx * dx + dz * dz;
    const dist = Math.sqrt(d2);
    const isTarget = runIsKeeperJobPost(post.i);
    // Keep a targeted delivery recipient at their post until handoff finishes so the arrow & keeper never vanish mid-run.
    const want = onStreet && (__bus.shopOpenNow(post.kind) || isTarget);
    const holdCap = isTarget ? __bus.RECEIVER_DROP_DIST : NPC_HOLD_REACH;
    const held = onStreet && dist <= holdCap && figureRemember(post, post.x, py, post.z);
    if (post.fig) {
      const away = !onStreet || (dist > NPC_AWAY && !held);
      if (!onStreet) {
        post.dropAt = 0;
        dropKeeper(post);
      } else if ((!want && !held) || away) {
        if (!post.dropAt) post.dropAt = now + 2.8;
        if (now >= post.dropAt) {
          post.dropAt = 0;
          dropKeeper(post);
        } else {
          __bus.dozeFigure(post.fig);
        }
      } else {
        post.dropAt = 0;
        if (held || (dist <= holdCap && figurePlaying(post.x, py, post.z))) __bus.wakeFigure(post.fig);
        else __bus.dozeFigure(post.fig);
      }
      continue;
    }
    if (!want) continue;
    const maxSpawnD = isTarget ? __bus.RECEIVER_VIEW_MAX : NPC_VIEW_REACH;
    if (dist > maxSpawnD) continue;
    const inLens = figureSpawnInView(post.x, py, post.z, dist);
    if (dist > NPC_AWAY && !isTarget && !inLens) continue;
    const facingPlayer = ((__bus.walkX - post.x) * post.fx + (__bus.walkZ - post.z) * post.fz) >= -1.2;
    const clearView = inLens && facingPlayer
      && !npcWallOccluded(__bus.walkX, __bus.walkZ, post.x + post.fx * 1.15, post.z + post.fz * 1.15);
    if (dist > NPC_AWAY && !isTarget && !clearView) continue;
    // Prioritize active delivery targets first, then unoccluded visible storefronts, then nearest distance.
    const priority = (isTarget ? 48 : 0) + (clearView ? 16 : 0) - dist;
    offerTopFigure(top, priority, d2, i, isTarget || clearView);
  }
  let spawned = 0, offSpawned = 0, visSpawned = 0;
  for (let k = 0; k < top.n && spawned < burstCap; k++) {
    if (top.vis[k]) {
      spawnKeeper(keeperPosts[top.idx[k]], now);
      spawned++;
      visSpawned++;
    } else if (offSpawned < offCap) {
      spawnKeeper(keeperPosts[top.idx[k]], now);
      spawned++;
      offSpawned++;
    }
  }
  if (top.visTotal > visSpawned) syncKeepers.nextAt = now + 0.032;
}

function spawnFolk(ud) {
  if (ud.fig) return;
  const fig = makeCitizen(ud.wear);
  const rig = fig.userData.rig;
  fig.userData = ud;
  ud.rig = rig;
  ud.live = 1;
  ud.inside = 1;
  ud.fig = fig;
  fig.position.set(ud.x || 0, ud.y == null ? GROUND_Y : ud.y, ud.z || 0);
  fig.rotation.y = ud.yaw || 0;
  __bus.wakeFigure(fig);
  __bus.city.add(fig);
  walkers.push(fig);
  __bus.renderWetReflection.figs = null;
}

function dropFolk(ud) {
  const fig = ud.fig;
  if (!fig) return;
  ud.fig = null;
  ud.rig = __bus.folkStub(ud.wear);
  const at = walkers.indexOf(fig);
  if (at >= 0) walkers.splice(at, 1);
  disposeOwned(fig);
  __bus.renderWetReflection.figs = null;
}

// Lane residents use the same rule as the keepers. A body is built off the
// lens and dropped off the lens. After eleven, one who is still in the
// picture keeps walking until the frame has let them go.
function syncCityFolk(now) {
  const onStreet = __bus.walkMode && !__bus.roofStay && camera.position.y < 14;
  if (!syncCityFolk.quat) syncCityFolk.quat = new THREE.Quaternion();
  const modeChanged = syncCityFolk.wasOnStreet !== onStreet;
  let camMoved = false;
  if (onStreet && !modeChanged && now >= (syncCityFolk.fastAt || 0)) {
    const mdx = __bus.walkX - (syncCityFolk.lastX || 0);
    const mdz = __bus.walkZ - (syncCityFolk.lastZ || 0);
    const turned = Math.abs(syncCityFolk.quat.dot(camera.quaternion));
    camMoved = (mdx * mdx + mdz * mdz >= 1.44) || turned <= 0.9985;
  }
  const doScan = modeChanged || camMoved || now >= (syncCityFolk.nextAt || 0);
  if (doScan) {
    syncCityFolk.wasOnStreet = onStreet;
    syncCityFolk.fastAt = now + 0.032;
    syncCityFolk.nextAt = now + 0.16;
    syncCityFolk.lastX = __bus.walkX;
    syncCityFolk.lastZ = __bus.walkZ;
    syncCityFolk.quat.copy(camera.quaternion);
    if (modeChanged || now >= (syncCityFolk.crowdAt || 0)) {
      syncCityFolk.crowdAt = now + 0.18;
      stepStreetCrowd(now);
    }
    refreshFigureView();
    const top = resetTopFigures(syncCityFolk.top || (syncCityFolk.top = makeTopFigureBuffer()));
    const offCap = pace.tier === 0 ? 1 : 2;
    const burstCap = pace.tier === 0 ? 4 : 6;
    for (let i = 0; i < cityFolk.length; i++) {
      const ud = cityFolk[i];
      const py = (ud.y || 0) + 0.85;
      const dx = (ud.x || 0) - __bus.walkX;
      const dz = (ud.z || 0) - __bus.walkZ;
      const d2 = dx * dx + dz * dz;
      const dist = Math.sqrt(d2);
      const holdCap = ud.flow ? FLOW_DROP : NPC_HOLD_REACH;
      const held = onStreet && dist <= holdCap && figureRemember(ud, ud.x, py, ud.z);
      const want = onStreet && !folkOut(ud);
      if (ud.fig) {
        const away = !onStreet ? true : (held ? false : (ud.flow
          ? flowRecordAway(ud, ud.x, py, ud.z)
          : (dist > NPC_AWAY)));
        if (!onStreet) {
          ud.dropAt = 0;
          dropFolk(ud);
        } else if ((!want || away) && !held) {
          if (!ud.dropAt) ud.dropAt = now + 2.8;
          if (now >= ud.dropAt) {
            ud.dropAt = 0;
            dropFolk(ud);
          } else {
            __bus.dozeFigure(ud.fig);
          }
        } else {
          ud.dropAt = 0;
          if (held || (dist <= holdCap && figurePlaying(ud.x, py, ud.z))) __bus.wakeFigure(ud.fig);
          else __bus.dozeFigure(ud.fig);
        }
        continue;
      }
      if (!want || __bus.nearEntrySpot(ud.x, ud.z, 4.5)) continue;
      if (ud.flow) {
        if (flowRecordAway(ud, ud.x, py, ud.z)) continue;
      } else if (dist > NPC_VIEW_REACH) {
        continue;
      }
      const inLens = dist <= NPC_VIEW_REACH && figureSpawnInView(ud.x, py, ud.z, dist);
      if (!ud.flow && dist > NPC_AWAY && !inLens) continue;
      const clearView = inLens && !npcWallOccluded(__bus.walkX, __bus.walkZ, ud.x, ud.z);
      if (!ud.flow && dist > NPC_AWAY && !clearView) continue;
      offerTopFigure(top, (clearView ? 16 : 0) - dist, d2, i, clearView);
    }
    let spawned = 0, offSpawned = 0, visSpawned = 0;
    for (let k = 0; k < top.n && spawned < burstCap; k++) {
      if (top.vis[k]) {
        spawnFolk(cityFolk[top.idx[k]]);
        spawned++;
        visSpawned++;
      } else if (offSpawned < offCap) {
        spawnFolk(cityFolk[top.idx[k]]);
        spawned++;
        offSpawned++;
      }
    }
    if (top.visTotal > visSpawned) syncCityFolk.nextAt = now + 0.032;
  }
  if (!onStreet) return;
  for (let i = 0; i < cityFolk.length; i++) {
    const ud = cityFolk[i];
    if (ud.fig) {
      advanceWalker(ud, now, ud.fig);
    } else if (doScan && !folkOut(ud)) {
      advanceWalker(ud, now, null);
    }
    if (!ud.gang && __bus.nearEntrySpot(ud.x, ud.z, 4.2)) {
      const pose = __bus.walkEntryPose();
      if (ud.path && typeof walkerFrame === "function") {
        const span = Math.max(0.5, ud.path.b - ud.path.a);
        const fPos = walkerFrame(ud.path, Math.min(span, (ud.along || 0) + 0.5), 1);
        const fNeg = walkerFrame(ud.path, Math.max(0, (ud.along || 0) - 0.5), -1);
        const dPos = Math.hypot(fPos.worldX - pose.x, fPos.worldZ - pose.z);
        const dNeg = Math.hypot(fNeg.worldX - pose.x, fNeg.worldZ - pose.z);
        ud.dir = dPos >= dNeg ? 1 : -1;
      } else {
        ud.dir = -(ud.dir || 1);
      }
      if (ud.flow) ud.retire = 1;
    }
  }
}

function syncPavement(now) {
  const onStreet = __bus.walkMode && !__bus.roofStay && camera.position.y < 14;
  refreshFigureView();
  for (let i = 0; i < walkers.length; i++) {
    const fig = walkers[i];
    const ud = fig.userData;
    if (ud.inside) continue;
    const home = walkerHome(ud);
    const py = (ud.y == null ? fig.position.y : ud.y) + 0.85;
    const px = ud.x == null ? fig.position.x : ud.x;
    const pz = ud.z == null ? fig.position.z : ud.z;
    if (!onStreet) {
      if (fig.visible) fig.visible = false;
      __bus.dozeFigure(fig);
      continue;
    }
    const pDist = Math.hypot(px - __bus.walkX, pz - __bus.walkZ);
    const pCap = fig.visible ? PAVEMENT_VIEW_HIDE : PAVEMENT_VIEW_SHOW;
    if (!home && pDist <= pCap && figureRemember(ud, px, py, pz)) {
      fig.visible = true;
      __bus.wakeFigure(fig);
      stepWalker(fig, now);
      continue;
    }
    if (pDist > pCap || npcAway(px, pz) || home) {
      if (fig.visible) fig.visible = false;
      __bus.dozeFigure(fig);
      if (!home) {
        advanceWalker(ud, now, null);
        fig.position.set(ud.x, ud.y == null ? fig.position.y : ud.y, ud.z);
        if (ud.yaw != null) fig.rotation.y = ud.yaw;
      }
      continue;
    }
    fig.visible = true;
    __bus.wakeFigure(fig);
    stepWalker(fig, now);
  }
}

function stepKeeper(fig, now) {
  const ud = fig.userData;
  const post = ud && ud.post;
  const pack = fig.studio;
  if (!ud || !pack) return;
  const prev = ud.then == null ? now - 0.05 : ud.then;
  ud.then = now;
  const dt = Math.min(0.05, Math.max(0, now - prev));
  const step = Math.min(1, dt * 6);
  // Look smoothly toward the player when waving/close in front of the bay, or toward a greeting passer-by.
  const orderWave = !!(post && post.playerWave);
  const greeting = !!(post && now < (post.greetUntil || 0));
  const pdx = __bus.walkX - fig.position.x;
  const pdz = __bus.walkZ - fig.position.z;
  const pDist = Math.hypot(pdx, pdz);
  const pFront = post ? (pdx * post.fx + pdz * post.fz) : 0;
  const noticePlayer = __bus.walkMode && !__bus.roofStay && pDist < 3.4 && pFront > 0.2;
  let wantYaw = 0;
  if (orderWave || noticePlayer) {
    const want = Math.atan2(pdx, pdz);
    let dy = Math.atan2(Math.sin(want - fig.rotation.y), Math.cos(want - fig.rotation.y));
    const lim = ud.stance === "sit" ? 0.85 : 0.95;
    wantYaw = dy > lim ? lim : dy < -lim ? -lim : dy;
  } else if (greeting) {
    const dx = (post.greetX || 0) - fig.position.x;
    const dz = (post.greetZ || 0) - fig.position.z;
    const want = Math.atan2(dx, dz);
    let dy = Math.atan2(Math.sin(want - fig.rotation.y), Math.cos(want - fig.rotation.y));
    const lim = ud.stance === "sit" ? 0.80 : 0.90;
    wantYaw = dy > lim ? lim : dy < -lim ? -lim : dy;
  }
  ud.aimYaw = (ud.aimYaw || 0) + (wantYaw - (ud.aimYaw || 0)) * step;
  // Don't overwrite runFaceReceiver() while a delivery handoff actively controls pack.look.
  if (!(pack.lookFresh > now - 0.02 && Math.abs(pack.look || 0) > Math.abs(ud.aimYaw) + 0.05)) {
    pack.look = ud.aimYaw;
    pack.lookFresh = now;
  }
  const talking = orderWave || greeting;
  const targetTalk = talking ? (0.45 + 0.55 * Math.max(0, Math.sin(now * 8.2 + (ud.phase2 || 0)))) : 0;
  ud.talkAmp = (ud.talkAmp || 0) + (targetTalk - (ud.talkAmp || 0)) * Math.min(1, dt * 10);
}

// North–south pavement is seated in the world gap between the facing walls,
// so a residual step cannot run the concrete through a tenement.
function seatPavement() {
  const k = SHEAR_K;
  __bus.city.children.forEach(mesh => {
    // street: 1 marks an alley piece. A place record uses the same field for
    // its street name, and the well apron is a 30 mm cylinder.
    if (!mesh.isMesh || !mesh.userData || mesh.userData.street !== 1) return;
    const p = mesh.geometry && mesh.geometry.parameters;
    if (!p || typeof p.width !== "number" || typeof p.depth !== "number") return;
    if (p.height > 0.035 || p.height < 0.012) return;
    if (p.depth + 0.15 < p.width) return;
    const px = mesh.position.x;
    const pz = mesh.position.z;
    let west = null, east = null;
    for (let i = 0; i < __bus.massAnchors.length; i++) {
      const a = __bus.massAnchors[i];
      if (pz < a.z + 0.2 || pz > a.z2 - 0.2) continue;
      if (a.x2 <= px + 0.08) {
        if (!west || a.x2 > west.x2) west = a;
      } else if (a.x >= px - 0.08) {
        if (!east || a.x < east.x) east = a;
      }
    }
    if (!west || !east) return;
    const plan = east.x - west.x2;
    if (plan < 0.35 || plan > 7.2) return;
    if (plan + 0.55 < p.width * 0.55) return;
    const wFace = west.x2 + k * west.az;
    const eFace = east.x + k * east.az;
    const gap = eFace - wFace;
    if (gap < 0.3) return;
    const span = Math.min(p.width, Math.max(0.12, gap - 0.08));
    const wx = (wFace + eFace) * 0.5;
    const inset = 0.04;
    const sx0 = wx - span / 2 + inset, sx1 = wx + span / 2 - inset;
    const hitsZ = z => {
      for (let n = 0; n < __bus.massAnchors.length; n++) {
        const a = __bus.massAnchors[n];
        if (z <= a.z || z >= a.z2) continue;
        const ax0 = a.x + k * a.az, ax1 = a.x2 + k * a.az;
        if (Math.min(sx1, ax1) - Math.max(sx0, ax0) > 0.05) return true;
      }
      return false;
    };
    let z0 = Math.max(west.z, east.z, pz - p.depth / 2);
    let z1 = Math.min(west.z2, east.z2, pz + p.depth / 2);
    while (z1 - z0 > 0.4 && hitsZ(z0 + 0.06)) z0 += 0.16;
    while (z1 - z0 > 0.4 && hitsZ(z1 - 0.06)) z1 -= 0.16;
    const depth = z1 - z0;
    if (depth < 0.35 || hitsZ((z0 + z1) / 2)) {
      mesh.visible = false;
      return;
    }
    const nz = (z0 + z1) / 2;
    if (Math.abs(span - p.width) > 0.03 || Math.abs(depth - p.depth) > 0.03) {
      mesh.geometry.dispose();
      mesh.geometry = new THREE.BoxGeometry(span, p.height, depth);
    }
    mesh.position.set(wx - k * nz, mesh.position.y, nz);
    mesh.userData.squareZ = nz;
  });
}

    this.context.expose({
      groundFootAt: { get: () => groundFootAt, enumerable: true, configurable: true },
      addWalker: { get: () => addWalker, enumerable: true, configurable: true },
      seatKeeper: { get: () => seatKeeper, enumerable: true, configurable: true },
      dropKeepers: { get: () => dropKeepers, enumerable: true, configurable: true },
      figureInView: { get: () => figureInView, enumerable: true, configurable: true },
      npcWallOccluded: { get: () => npcWallOccluded, enumerable: true, configurable: true },
      stepWalker: { get: () => stepWalker, enumerable: true, configurable: true },
      stepKeeper: { get: () => stepKeeper, enumerable: true, configurable: true },
      stepStreetCrowd: { get: () => stepStreetCrowd, enumerable: true, configurable: true },
      syncPavement: { get: () => syncPavement, enumerable: true, configurable: true },
      seatPavement: { get: () => seatPavement, enumerable: true, configurable: true },
      walkers: { get: () => walkers, set: (v) => { walkers = v; }, enumerable: true, configurable: true },
      cityFolk: { get: () => cityFolk, set: (v) => { cityFolk = v; }, enumerable: true, configurable: true },
      keepers: { get: () => keepers, set: (v) => { keepers = v; }, enumerable: true, configurable: true },
      keeperPosts: { get: () => keeperPosts, set: (v) => { keeperPosts = v; }, enumerable: true, configurable: true },
      keeperByShopPost: { get: () => keeperByShopPost, set: (v) => { keeperByShopPost = v; }, enumerable: true, configurable: true },
      keeperView: { get: () => keeperView, set: (v) => { keeperView = v; }, enumerable: true, configurable: true },
      streetPaths: { get: () => streetPaths, set: (v) => { streetPaths = v; }, enumerable: true, configurable: true },
      shopsHourFlip: { get: () => shopsHourFlip, set: (v) => { shopsHourFlip = v; }, enumerable: true, configurable: true },
      GROUND_Y: { get: () => GROUND_Y, set: (v) => { GROUND_Y = v; }, enumerable: true, configurable: true },
      bakeDirect: { get: () => bakeDirect, enumerable: true, configurable: true },
      releaseCitizen: { get: () => releaseCitizen, enumerable: true, configurable: true },
      makeCitizen: { get: () => makeCitizen, enumerable: true, configurable: true },
      walkerFrame: { get: () => walkerFrame, enumerable: true, configurable: true },
      walkerBlocked: { get: () => walkerBlocked, enumerable: true, configurable: true },
      GANG_PHRASE: { get: () => GANG_PHRASE, set: (v) => { GANG_PHRASE = v; }, enumerable: true, configurable: true },
      poseToward: { get: () => poseToward, enumerable: true, configurable: true },
      poseIdle: { get: () => poseIdle, enumerable: true, configurable: true },
      turnToward: { get: () => turnToward, enumerable: true, configurable: true },
      advanceWalker: { get: () => advanceWalker, enumerable: true, configurable: true },
      disposeOwned: { get: () => disposeOwned, enumerable: true, configurable: true },
      refreshFigureView: { get: () => refreshFigureView, enumerable: true, configurable: true },
      figureViewGap: { get: () => figureViewGap, enumerable: true, configurable: true },
      figurePlaying: { get: () => figurePlaying, enumerable: true, configurable: true },
      figureRemember: { get: () => figureRemember, enumerable: true, configurable: true },
      NPC_AWAY: { get: () => NPC_AWAY, set: (v) => { NPC_AWAY = v; }, enumerable: true, configurable: true },
      NPC_VIEW_REACH: { get: () => NPC_VIEW_REACH, set: (v) => { NPC_VIEW_REACH = v; }, enumerable: true, configurable: true },
      NPC_HOLD_REACH: { get: () => NPC_HOLD_REACH, set: (v) => { NPC_HOLD_REACH = v; }, enumerable: true, configurable: true },
      npcAway: { get: () => npcAway, enumerable: true, configurable: true },
      figureSpawnInView: { get: () => figureSpawnInView, enumerable: true, configurable: true },
      makeTopFigureBuffer: { get: () => makeTopFigureBuffer, enumerable: true, configurable: true },
      resetTopFigures: { get: () => resetTopFigures, enumerable: true, configurable: true },
      offerTopFigure: { get: () => offerTopFigure, enumerable: true, configurable: true },
      walkerHome: { get: () => walkerHome, enumerable: true, configurable: true },
      runIsKeeperJobPost: { get: () => runIsKeeperJobPost, enumerable: true, configurable: true },
      syncKeepers: { get: () => syncKeepers, enumerable: true, configurable: true },
      dropFolk: { get: () => dropFolk, enumerable: true, configurable: true },
      syncCityFolk: { get: () => syncCityFolk, enumerable: true, configurable: true }
    });
    this._api = {
      groundFootAt,
      addWalker,
      seatKeeper,
      dropKeepers,
      figureInView,
      npcWallOccluded,
      stepWalker,
      stepKeeper,
      stepStreetCrowd,
      syncPavement,
      seatPavement
    };
    Object.defineProperties(this, {
      walkers: { get: () => walkers, set: (v) => { walkers = v; }, enumerable: true, configurable: true },
      cityFolk: { get: () => cityFolk, set: (v) => { cityFolk = v; }, enumerable: true, configurable: true },
      keepers: { get: () => keepers, set: (v) => { keepers = v; }, enumerable: true, configurable: true },
      keeperPosts: { get: () => keeperPosts, set: (v) => { keeperPosts = v; }, enumerable: true, configurable: true },
      keeperByShopPost: { get: () => keeperByShopPost, set: (v) => { keeperByShopPost = v; }, enumerable: true, configurable: true },
      keeperView: { get: () => keeperView, set: (v) => { keeperView = v; }, enumerable: true, configurable: true },
      streetPaths: { get: () => streetPaths, set: (v) => { streetPaths = v; }, enumerable: true, configurable: true },
      shopsHourFlip: { get: () => shopsHourFlip, set: (v) => { shopsHourFlip = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
walkers = [];
// Residents of the lanes. The record keeps walking when the figure is gone.
cityFolk = [];
GROUND_Y = 0.27;
      },
      // Stage 1
      () => {
citizenPool = Object.create(null);
citizenPoolOrder = [];
CITIZEN_POOL_MAX = 64;
CITIZEN_POOL_PER_ID = 6;
// Late-night brawl. Continuous motion with weight transfer.
// Strikes are quick, recovery is slower. The free arm counters.
GANG_PHRASE = 1.35;
// A meeting is one roll for the pair. One in five stops to greet. The rest walk past.
GREET_CHANCE = 0.2;
LOOK_CHANCE = 0.28;
MEET_D2 = 1.45 * 1.45;
KEEPER_MEET_D2 = 3.05 * 3.05;
brollyAim = {
  inv: new THREE.Matrix4(),
  up: new THREE.Vector3(0, 1, 0),
  dir: new THREE.Vector3(),
  yaw: new THREE.Quaternion()
};
// The canopy is a dome a little over a metre across before the figure scale,
// and the ribs end just inside that rim. The fist holds it off to the right,
// while a walker is only kept 4 cm clear of a wall. In a corner the disc
// goes through the masonry. Slide it toward the open lane, then shrink the
// span until the rim is outside every solid. The shaft stays upright.
brollyTuck = {
  cells: null,
  wp: new THREE.Vector3(),
  desired: new THREE.Vector3()
};
      },
      // Stage 2
      () => {
streetPaths = gatherStreetPaths();
      },
      // Stage 3
      () => {
// The lane crowd is a bubble that follows the player. People are born off
// camera on the under-filled alleys, walk a street, turn onto the next one,
// and leave once they are past the bubble and out of view.
// What the person behind the counter is wearing, and what their hands do
// when nobody is at the door.
KEEPER_LOOK = {
  dentist:    __bus.STUDIO.chan,
  doctor:     __bus.STUDIO.chan,
  pharmacy:   __bus.STUDIO.wong,
  bonesetter: __bus.STUDIO.wong,
  herbal:     __bus.STUDIO.wong,
  grocery:    __bus.STUDIO.cheung,
  rice:       __bus.STUDIO.cheung,
  cafe:       __bus.STUDIO.may,
  barber:     __bus.STUDIO.fook,
  electrical: __bus.STUDIO.ho,
  hardware:   __bus.STUDIO.ho,
  mahjong:    __bus.STUDIO.fei,
  paikau:     __bus.STUDIO.hung,
  dogmeat:    __bus.STUDIO.biao,
  fishball:   __bus.STUDIO.keung,
  noodle:     __bus.STUDIO.keung,
  bbq:        __bus.STUDIO.biao,
  tofu:       __bus.STUDIO.may,
  candy:      __bus.STUDIO.gan,
  plastic:    __bus.STUDIO.tat,
  textile:    __bus.STUDIO.fong,
  joss:       __bus.STUDIO.lin,
  water:      __bus.STUDIO.piu
};
KEEPER_ALT = {
  doctor:     [__bus.STUDIO.chan, __bus.STUDIO.leung],
  bonesetter: [__bus.STUDIO.wong, __bus.STUDIO.ho],
  rice:       [__bus.STUDIO.cheung, __bus.STUDIO.kwan],
  tofu:       [__bus.STUDIO.may, __bus.STUDIO.lin],
  hardware:   [__bus.STUDIO.ho, __bus.STUDIO.tat],
  noodle:     [__bus.STUDIO.keung, __bus.STUDIO.kwan],
  dogmeat:    [__bus.STUDIO.biao, __bus.STUDIO.kwan]
};
keepers = [];
keeperPosts = [];
keeperByShopPost = new Map();
keeperView = {
  frustum: new THREE.Frustum(),
  mat: new THREE.Matrix4(),
  sphere: new THREE.Sphere(new THREE.Vector3(), 1)
};
prepareKeeperPosts();
KEEPER_SIT_HIP = 0.494;
KEEPER_SIT_THIGH = -1.45;
KEEPER_SIT_KNEE = 1.55;
disposeOwnedSet = new Set();
DISPOSE_TEX_SLOTS = ["map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap", "alphaMap", "aoMap", "bumpMap"];
// The spawn sphere sits on the chest. A head or a hand still crosses the
// frame while that sphere is outside, and dozing then leaves the bind pose
// on screen until the chest itself leaves and comes back.
FIGURE_LIMB = 1.9;
// A body that only grazes the frame keeps its place for a third of a second,
// so one missed test does not send them home while the camera is still on them.
FIGURE_GRACE = 0.35;
// Every NPC body is in the scene only while the player is this close.
// Past it the mesh is dropped or hidden, and a resident comes back on return.
NPC_AWAY = 16;
NPC_VIEW_REACH = 38;
NPC_HOLD_REACH = 44;
// Bodies stream in two a frame off-camera, or burst up to 4-6 when visible in an open sightline.
FIGURE_CLEAR = -0.08;
TOP_FIG_CAP = 6;
// One walker per anchor in the bubble. Anchors sit a short walk apart, so a
// junction holds more people than a dead end. After eight the bubble thins.
// After eleven it thins again. Shopkeepers are not in this count.
FLOW_ANCHOR = 5.4;
FLOW_SIM = 48;
FLOW_MESH = 28;
FLOW_DROP = 56;
FLOW_RING_NEAR = 7;
FLOW_RING_FAR = 40;
FLOW_GAP = 4.6;
flowAnchors = null;
shopsHourFlip = false;
shopHourStamp = "";
PAVEMENT_VIEW_SHOW = 42;
PAVEMENT_VIEW_HIDE = 46;
      },
      // Stage 4
      () => {
(function dressRiderHeads() {
  const cache = new Map();
  function fadeOf(src) {
    let mat = cache.get(src);
    if (!mat) {
      mat = src.clone();
      mat.clippingPlanes = __bus.clips;
      if (__bus.traffic.fadeSolid) __bus.traffic.fadeSolid(mat);
      cache.set(src, mat);
    }
    return mat;
  }
  const looks = __bus.STUDIO_STREET.map(function (key) { return __bus.STUDIO[key]; });
  let n = 0;
  __bus.traffic.forEach(root => {
    const ride = root.userData.ride;
    if (!ride || !ride.riders) return;
    ride.riders = ride.riders.map(old => {
      const portrait = new THREE.Group();
      __bus.dressHead(portrait, looks[n++ % looks.length], fadeOf);
      portrait.position.copy(old.position);
      portrait.userData.y0 = old.userData.y0;
      portrait.rotation.y = Math.PI / 2;
      portrait.scale.set(0.88, 0.92, 0.88);
      portrait.traverse(obj => { obj.frustumCulled = false; obj.castShadow = false; });
      old.parent.add(portrait);
      old.parent.remove(old);
      return portrait;
    });
  });
})();
// The two roadsters on Tung Tau Tsuen Road are ridden by Ah Fai and Siu Keung.
(function seatCycleRiders() {
  const looks = [__bus.STUDIO.fai, __bus.STUDIO.skeung];
  const fadeCache = new Map();
  function fadeOf(src) {
    let mat = fadeCache.get(src);
    if (!mat) {
      mat = src.clone();
      mat.clippingPlanes = __bus.clips;
      if (__bus.traffic.fadeSolid) __bus.traffic.fadeSolid(mat);
      fadeCache.set(src, mat);
    }
    return mat;
  }
  let n = 0;
  __bus.traffic.forEach(root => {
    const ride = root.userData.ride;
    if (!ride || !ride.cycle) return;
    const fig = makeCitizen(looks[n++ % looks.length]);
    const shed = [];
    fig.traverse(obj => { if (obj.isMesh && obj.material === __bus.blobMat) shed.push(obj); });
    shed.forEach(obj => { if (obj.parent) obj.parent.remove(obj); });
    const cyc = ride.cycle;
    if (fig.studio) {
      fig.studio.bike = 1;
      fig.studio.mountBike = 1;
      fig.studio.showProps = false;
      if (fig.studio.leftProp) fig.studio.leftProp.visible = false;
      if (fig.studio.rightProp) fig.studio.rightProp.visible = false;
      if (fig.studio.goodsBike) fig.studio.goodsBike.visible = false;
    }
    // Seat pelvis bottom (0.90 - 0.0576 = 0.8424 local) flush onto roadster saddle top (0.425 in ride.shell),
    // with pelvis Z (-0.19 * FIG_SCALE = -0.156) aligned directly over seat[0] (-0.16).
    fig.position.set(0, 0.425 - 0.8424 * __bus.FIG_SCALE, cyc.hz);
    fig.rotation.y = Math.PI / 2;
    fig.traverse(obj => {
      obj.frustumCulled = false;
      obj.castShadow = false;
      if (obj.isMesh && obj.material) {
        if (Array.isArray(obj.material)) obj.material = obj.material.map(fadeOf);
        else obj.material = fadeOf(obj.material);
      }
    });
    ride.shell.add(fig);
    ride.rider = fig;
    ride.pedal = function (spin) {
      cyc.ang += spin / (cyc.wheel * 2.15);
      if (fig.studio) fig.studio.pedalAngle = cyc.ang;
      const crankZ = -cyc.ang;
      if (ride.crank) ride.crank.rotation.z = crankZ;
      if (ride.pedals) {
        for (let i = 0; i < ride.pedals.length; i++) {
          const item = ride.pedals[i];
          item.pedal.rotation.z = -crankZ - item.armZ;
        }
      }
    };
    ride.pedal(0);
  });
})();
      },
      // Stage 5
      () => {
seatPavement();
(function crowdAtShops() {
  // Clear of the eight taps, which stand on z = -1.15. The kerb is at -2.86.
  const north = { axis: "x", c: -2.16, a: 6, b: 204, y: __bus.NORTH_WALK_Y + 0.005, keep: 0.24, thick: 2.4, world: true };
  const south = { axis: "x", c: 121.55, a: 4, b: 200, y: 0.015, keep: 0.4, thick: 2.4, world: true };
  const east = { axis: "z", c: 211.5, a: 8, b: 110, y: 0.015, keep: 0.26, thick: 2.2, world: true };
  [[north, 0], [north, 1], [north, 4], [north, 6], [north, 8], [south, 2], [south, 3], [south, 5], [south, 7], [south, 9], [east, 1], [east, 6]].forEach(([path, outfit], i) => {
    addWalker(path, __bus.outfits[outfit], 40 + i);
  });
  // The first knot stays at the west end. These cover the middle of the pavements,
  // including the stretch the walk opens on.
  function spread(path, count, salt) {
    const span = path.b - path.a;
    for (let s = 0; s < count; s++) {
      const along = span * (0.34 + 0.62 * ((s + 0.5) / count));
      addWalker(path, __bus.outfits[(salt + s * 5) % __bus.outfits.length], 200 + salt + s, {
        dir: s % 2 ? -1 : 1,
        along
      });
    }
  }
  spread(north, 8, 1);
  spread(south, 6, 3);
  spread(east, 3, 2);
  // A second set on the same kerbs, from eight until ten. Half a step off
  // the standing crowd, and only a mesh once the body is outside the lens.
  function daySpread(path, count, salt) {
    const span = path.b - path.a;
    for (let s = 0; s < count; s++) {
      const along = span * (0.34 + 0.62 * (s / count));
      addWalker(path, __bus.outfits[(salt + s * 3) % __bus.outfits.length], 400 + salt * 20 + s, {
        dir: s % 2 ? 1 : -1,
        along,
        inside: true,
        day: 1
      });
    }
  }
  daySpread(north, 8, 1);
  daySpread(south, 6, 3);
  daySpread(east, 3, 2);
})();
// A few people on the filled plate. 義學大樓 and the old people's centre
// share a party wall, so the old north-south track at x 98 was inside the
// school and never spawned. Those two walk the school's west door lane,
// which is already a street path. The south three stay on the apron in
// front of the gate, south of the steps. The light wells stay inside the
// centre's solid.
(function crowdAtYamen() {
  const shift = SHEAR_K * __bus.YAMEN_AZ;
  function track(plan) {
    const path = {
      axis: plan.axis, c: plan.c, a: plan.a, b: plan.b,
      keep: plan.keep, thick: 2.6, y: plan.y, pause: plan.pause, world: true
    };
    if (path.axis === "x") { path.a += shift; path.b += shift; }
    else path.c += shift;
    return path;
  }
  const schoolLane = streetPaths.find(p => p.axis === "z" && Math.abs(p.c - 80.78) < 0.3);
  const southFront = track({ axis: "x", c: 86.65, a: 85, b: 118, keep: 0.10, pause: 6.2 });
  const people = [
    { path: southFront, outfit: 6, dir: 1, along: 0.28, wait: 0, speed: 0.5 },
    { path: southFront, outfit: 9, dir: -1, along: 0.62, wait: 14, speed: 0.42 },
    { path: southFront, outfit: 5, dir: 1, along: 0.48, wait: 8, speed: 0.44 }
  ];
  if (schoolLane) {
    people.unshift(
      { path: schoolLane, outfit: 2, dir: 1, along: 0.42, wait: 0, speed: 0.46 },
      { path: schoolLane, outfit: 10, dir: -1, along: 0.7, wait: 12, speed: 0.4 }
    );
  }
  people.forEach((p, n) => {
    const span = p.path.b - p.path.a;
    addWalker(p.path, __bus.outfits[p.outfit], 320 + n, {
      dir: p.dir, along: span * p.along, wait: p.wait, speed: p.speed, inside: true
    });
  });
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

  groundFootAt(...args) {
    if (!this._initialized) this.init();
    return this._api.groundFootAt(...args);
  }

  addWalker(...args) {
    if (!this._initialized) this.init();
    return this._api.addWalker(...args);
  }

  seatKeeper(...args) {
    if (!this._initialized) this.init();
    return this._api.seatKeeper(...args);
  }

  dropKeepers(...args) {
    if (!this._initialized) this.init();
    return this._api.dropKeepers(...args);
  }

  figureInView(...args) {
    if (!this._initialized) this.init();
    return this._api.figureInView(...args);
  }

  npcWallOccluded(...args) {
    if (!this._initialized) this.init();
    return this._api.npcWallOccluded(...args);
  }

  stepWalker(...args) {
    if (!this._initialized) this.init();
    return this._api.stepWalker(...args);
  }

  stepKeeper(...args) {
    if (!this._initialized) this.init();
    return this._api.stepKeeper(...args);
  }

  stepStreetCrowd(...args) {
    if (!this._initialized) this.init();
    return this._api.stepStreetCrowd(...args);
  }

  syncPavement(...args) {
    if (!this._initialized) this.init();
    return this._api.syncPavement(...args);
  }

  seatPavement(...args) {
    if (!this._initialized) this.init();
    return this._api.seatPavement(...args);
  }
}
