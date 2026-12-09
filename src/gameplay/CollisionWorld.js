// 72x48 4m flat spatial walkSolids & clutter collision grids, view-mode exterior ray clamping, and rooftop deck/bridge topology.

import { SITE_W, SITE_D, SHEAR_K } from "../config/CityConstants.js";
export class CollisionWorld {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerGameplay("collision", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const camera = this.context.renderEngine.camera;
    const controls = this.context.renderEngine.controls;
    if (!this.context.config || !this.context.config.gameplay || !this.context.config.gameplay.delivery || !this.context.config.gameplay.cameraViews) {
      throw new Error("CollisionWorld requires CityContext.config.gameplay.delivery and cameraViews");
    }
    const collisionCfg = this.context.config.gameplay.delivery.collision;
    const bridgePal = collisionCfg.roofBridgePalette;
    const viewBoundsCfg = this.context.config.gameplay.cameraViews.viewBounds;
    let viewSolids, VIEW_ZOOM_MIN, VIEW_WALL, VIEW_ROOF, walkSolids, clutterSolids, clutterGrid, WALK_GRID_PAD;
    let WALK_GRID_OX, WALK_GRID_OZ, WALK_GRID_W, WALK_GRID_H, walkSolidFlat, walkSolidExtra, walkSolidGridLen, clutterFlat;
    let WALK_R, roofMeshes, roofDecks, roofDoors, roofDeck, roofStay, roofOffer, roofQ;
    let WALK_KERB_N, WALK_KERB_S, ROOF_PAD, ROOF_EDGE, roofBridgeWalk;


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
  if (__bus.walkMode) {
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
  if (typeof __bus.run !== "undefined" && __bus.run && __bus.run.jobs) {
    for (let i = 0; i < __bus.run.jobs.length; i++) {
      const j = __bus.run.jobs[i];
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
  if (typeof __bus.run !== "undefined" && __bus.run && __bus.run.jobs) {
    for (let i = 0; i < __bus.run.jobs.length; i++) {
      const j = __bus.run.jobs[i];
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
    const dist = Math.hypot(__bus.walkX - d.upX, __bus.walkZ - d.upZ);
    if (dist > bestD) continue;
    if (dist > 1.65 && !__bus.runRoofSight(__bus.walkX, __bus.walkZ, d.upX, d.upZ, roofStay.deck)) continue;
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
      pushBox(bridgePatches, spanMid + patchOff, bridgeY + 0.028, crossMid, patchLen, 0.012, bridgeW * 0.86, bridgePal.patch);
    }
    // 2. Heavy weathered timber under-bearers + rough side kerbs.
    const kerbY = bridgeY + 0.038;
    const bearerY = bridgeY - 0.055;
    [-1, 1].forEach(side => {
      pushBox(bridgeFrames, spanMid, bearerY, crossMid + side * (halfW - 0.12), spanLen + 0.06, 0.072, 0.074, bridgePal.bearer);
      pushBox(bridgeFrames, spanMid, kerbY, crossMid + side * (halfW - 0.035), spanLen, 0.056, 0.05, bridgePal.kerb);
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
      pushBox(bridgeRails, spanMid, bridgeY + sideH, c, spanLen, 0.034, 0.034, bridgePal.topRail);
      pushBox(bridgeRails, spanMid, bridgeY + sideH * 0.50, c, spanLen, 0.024, 0.024, bridgePal.midRail);
      for (let p = 0; p < postPositions.length; p++) {
        const pa = spanMid + postPositions[p];
        pushBox(bridgeRails, pa, bridgeY + sideH * 0.5, c, 0.038, sideH + 0.03, 0.038, bridgePal.post);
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
            pushBox(bridgeBlocks, pos, deckY + riserH * 0.5, crossMid + side * (stairW * 0.38), treadD * 0.82, riserH, 0.14, bridgePal.stepBlock);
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
          if (a.doors.length && !__bus.roofDeckReachable(a, a.doors[0].upX, a.doors[0].upZ, landAX, cz)) continue;
          if (b.doors.length && !__bus.roofDeckReachable(b, b.doors[0].upX, b.doors[0].upZ, landBX, cz)) continue;
          if (a.links.length && !__bus.roofDeckReachable(a, a.links[0].takeX, a.links[0].takeZ, landAX, cz)) continue;
          if (b.links.length && !__bus.roofDeckReachable(b, b.links[0].takeX, b.links[0].takeZ, landBX, cz)) continue;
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
          if (a.doors.length && !__bus.roofDeckReachable(a, a.doors[0].upX, a.doors[0].upZ, cx, landAZ)) continue;
          if (b.doors.length && !__bus.roofDeckReachable(b, b.doors[0].upX, b.doors[0].upZ, cx, landBZ)) continue;
          if (a.links.length && !__bus.roofDeckReachable(a, a.links[0].takeX, a.links[0].takeZ, cx, landAZ)) continue;
          if (b.links.length && !__bus.roofDeckReachable(b, b.links[0].takeX, b.links[0].takeZ, cx, landBZ)) continue;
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
      map: __bus.woodGrainMap(), color: bridgePal.plankWood, roughness: 0.94, metalness: 0.02, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(plankMat, 0.42, 0.01, 0);
    __bus.attachWetRoof(plankMat);
    const frameMat = new THREE.MeshStandardMaterial({
      map: __bus.woodGrainMap(), color: bridgePal.patchWood, roughness: 0.96, metalness: 0.04, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(frameMat, 0.48, 0.01, 0);
    __bus.attachWetRoof(frameMat);
    const railMat = new THREE.MeshStandardMaterial({
      map: __bus.pipeStainMap(), color: bridgePal.frameMetal, roughness: 0.86, metalness: 0.22, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(railMat, 0.36, 0.008, 0);
    __bus.attachWetWall(railMat);
    const patchMat = new THREE.MeshStandardMaterial({
      map: __bus.pipeStainMap(), color: bridgePal.railMetal, roughness: 0.84, metalness: 0.28, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(patchMat, 0.32, 0.006, 0);
    __bus.attachWetRoof(patchMat);
    const blockMat = new THREE.MeshStandardMaterial({
      map: __bus.stoneNoiseMap(), color: bridgePal.blockStone, roughness: 0.96, metalness: 0.02, clippingPlanes: __bus.clips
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
    const dist = Math.hypot(lx - __bus.walkX, lz - __bus.walkZ);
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
      fromX: __bus.walkX, fromZ: __bus.walkZ, fromY: roofStay.y,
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
    __bus.playRunSfx("plank");
    return true;
  }
  return false;
}

function roofDoorNear() {
  if (!__bus.walkMode || roofStay || __bus.walkGlide) return null;
  let best = null, bestD = Infinity;
  for (let i = 0; i < roofDoors.length; i++) {
    const d = roofDoors[i];
    if (!d.live) continue;
    // Same gate as Take: the street side of the mouth, and a clear line to it.
    // 2.2 m is the mouth. 4.2 m is the person a step inside the gate.
    if (!__bus.runAtEntrance(d.x, d.z, d.ox, d.oz)) continue;
    const mouth = Math.hypot(__bus.walkX - d.x, __bus.walkZ - d.z);
    const inside = Math.hypot(__bus.walkX - (d.x - d.ox * 1.25), __bus.walkZ - (d.z - d.oz * 1.25));
    if (mouth >= 2.2 && inside >= 4.2) continue;
    const reach = mouth < 2.2 ? mouth : inside;
    if (reach < bestD) { bestD = reach; best = d; }
  }
  return best;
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

    this.context.expose({
      noteViewSolid: { get: () => noteViewSolid, enumerable: true, configurable: true },
      viewRaySpan: { get: () => viewRaySpan, enumerable: true, configurable: true },
      holdViewOutside: { get: () => holdViewOutside, enumerable: true, configurable: true },
      gridKey2D: { get: () => gridKey2D, enumerable: true, configurable: true },
      walkSolidsAt: { get: () => walkSolidsAt, enumerable: true, configurable: true },
      clutterAt: { get: () => clutterAt, enumerable: true, configurable: true },
      buildWalkSolidGrid: { get: () => buildWalkSolidGrid, enumerable: true, configurable: true },
      addClutterSolid: { get: () => addClutterSolid, enumerable: true, configurable: true },
      walkPlanX: { get: () => walkPlanX, enumerable: true, configurable: true },
      walkSolidHit: { get: () => walkSolidHit, enumerable: true, configurable: true },
      walkBlocked: { get: () => walkBlocked, enumerable: true, configurable: true },
      walkFeather: { get: () => walkFeather, enumerable: true, configurable: true },
      walkInside: { get: () => walkInside, enumerable: true, configurable: true },
      walkClear: { get: () => walkClear, enumerable: true, configurable: true },
      roofBlockHit: { get: () => roofBlockHit, enumerable: true, configurable: true },
      roofLanding: { get: () => roofLanding, enumerable: true, configurable: true },
      roofBlocked: { get: () => roofBlocked, enumerable: true, configurable: true },
      roofCamBlocked: { get: () => roofCamBlocked, enumerable: true, configurable: true },
      seatRoofDoors: { get: () => seatRoofDoors, enumerable: true, configurable: true },
      roofSameDeck: { get: () => roofSameDeck, enumerable: true, configurable: true },
      roofSameCluster: { get: () => roofSameCluster, enumerable: true, configurable: true },
      roofJobDeck: { get: () => roofJobDeck, enumerable: true, configurable: true },
      roofOnDeck: { get: () => roofOnDeck, enumerable: true, configurable: true },
      roofClusterDoors: { get: () => roofClusterDoors, enumerable: true, configurable: true },
      roofClusterExitDoor: { get: () => roofClusterExitDoor, enumerable: true, configurable: true },
      roofBestClusterEntry: { get: () => roofBestClusterEntry, enumerable: true, configurable: true },
      roofExitNear: { get: () => roofExitNear, enumerable: true, configurable: true },
      roofDeckSpotClear: { get: () => roofDeckSpotClear, enumerable: true, configurable: true },
      buildRoofLinks: { get: () => buildRoofLinks, enumerable: true, configurable: true },
      tryRoofCross: { get: () => tryRoofCross, enumerable: true, configurable: true },
      roofDoorNear: { get: () => roofDoorNear, enumerable: true, configurable: true },
      bakeWalk: { get: () => bakeWalk, enumerable: true, configurable: true },
      viewSolids: { get: () => viewSolids, set: (v) => { viewSolids = v; }, enumerable: true, configurable: true },
      VIEW_ZOOM_MIN: { get: () => VIEW_ZOOM_MIN, set: (v) => { VIEW_ZOOM_MIN = v; }, enumerable: true, configurable: true },
      walkSolids: { get: () => walkSolids, set: (v) => { walkSolids = v; }, enumerable: true, configurable: true },
      clutterSolids: { get: () => clutterSolids, set: (v) => { clutterSolids = v; }, enumerable: true, configurable: true },
      clutterGrid: { get: () => clutterGrid, set: (v) => { clutterGrid = v; }, enumerable: true, configurable: true },
      walkSolidFlat: { get: () => walkSolidFlat, set: (v) => { walkSolidFlat = v; }, enumerable: true, configurable: true },
      clutterFlat: { get: () => clutterFlat, set: (v) => { clutterFlat = v; }, enumerable: true, configurable: true },
      roofMeshes: { get: () => roofMeshes, set: (v) => { roofMeshes = v; }, enumerable: true, configurable: true },
      roofDecks: { get: () => roofDecks, set: (v) => { roofDecks = v; }, enumerable: true, configurable: true },
      roofDoors: { get: () => roofDoors, set: (v) => { roofDoors = v; }, enumerable: true, configurable: true },
      roofDeck: { get: () => roofDeck, set: (v) => { roofDeck = v; }, enumerable: true, configurable: true },
      roofStay: { get: () => roofStay, set: (v) => { roofStay = v; }, enumerable: true, configurable: true },
      roofOffer: { get: () => roofOffer, set: (v) => { roofOffer = v; }, enumerable: true, configurable: true },
      roofQ: { get: () => roofQ, set: (v) => { roofQ = v; }, enumerable: true, configurable: true },
      roofBridgeWalk: { get: () => roofBridgeWalk, set: (v) => { roofBridgeWalk = v; }, enumerable: true, configurable: true },
      WALK_R: { get: () => WALK_R, set: (v) => { WALK_R = v; }, enumerable: true, configurable: true },
      ROOF_PAD: { get: () => ROOF_PAD, set: (v) => { ROOF_PAD = v; }, enumerable: true, configurable: true },
      ROOF_EDGE: { get: () => ROOF_EDGE, set: (v) => { ROOF_EDGE = v; }, enumerable: true, configurable: true },
      squareInstances: { get: () => squareInstances, enumerable: true, configurable: true }
    });
    this._api = {
      noteViewSolid,
      viewRaySpan,
      holdViewOutside,
      gridKey2D,
      walkSolidsAt,
      clutterAt,
      buildWalkSolidGrid,
      addClutterSolid,
      walkPlanX,
      walkSolidHit,
      walkBlocked,
      walkFeather,
      walkInside,
      walkClear,
      roofBlockHit,
      roofLanding,
      roofBlocked,
      roofCamBlocked,
      seatRoofDoors,
      roofSameDeck,
      roofSameCluster,
      roofJobDeck,
      roofOnDeck,
      roofClusterDoors,
      roofClusterExitDoor,
      roofBestClusterEntry,
      roofExitNear,
      roofDeckSpotClear,
      buildRoofLinks,
      tryRoofCross,
      roofDoorNear,
      bakeWalk
    };
    Object.defineProperties(this, {
      viewSolids: { get: () => viewSolids, set: (v) => { viewSolids = v; }, enumerable: true, configurable: true },
      VIEW_ZOOM_MIN: { get: () => VIEW_ZOOM_MIN, set: (v) => { VIEW_ZOOM_MIN = v; }, enumerable: true, configurable: true },
      walkSolids: { get: () => walkSolids, set: (v) => { walkSolids = v; }, enumerable: true, configurable: true },
      clutterSolids: { get: () => clutterSolids, set: (v) => { clutterSolids = v; }, enumerable: true, configurable: true },
      clutterGrid: { get: () => clutterGrid, set: (v) => { clutterGrid = v; }, enumerable: true, configurable: true },
      walkSolidFlat: { get: () => walkSolidFlat, set: (v) => { walkSolidFlat = v; }, enumerable: true, configurable: true },
      clutterFlat: { get: () => clutterFlat, set: (v) => { clutterFlat = v; }, enumerable: true, configurable: true },
      roofMeshes: { get: () => roofMeshes, set: (v) => { roofMeshes = v; }, enumerable: true, configurable: true },
      roofDecks: { get: () => roofDecks, set: (v) => { roofDecks = v; }, enumerable: true, configurable: true },
      roofDoors: { get: () => roofDoors, set: (v) => { roofDoors = v; }, enumerable: true, configurable: true },
      roofDeck: { get: () => roofDeck, set: (v) => { roofDeck = v; }, enumerable: true, configurable: true },
      roofStay: { get: () => roofStay, set: (v) => { roofStay = v; }, enumerable: true, configurable: true },
      roofOffer: { get: () => roofOffer, set: (v) => { roofOffer = v; }, enumerable: true, configurable: true },
      roofQ: { get: () => roofQ, set: (v) => { roofQ = v; }, enumerable: true, configurable: true },
      roofBridgeWalk: { get: () => roofBridgeWalk, set: (v) => { roofBridgeWalk = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {

// The orbit point sits in the street, so a fixed minimum still flies the lens
// through a block. View mode stops on the far side of every mass the ray
// crosses: 2.4 m past the walls for the cages, 3.6 m past the roof for the
// tanks and the fishbone aerials. Walk and cat keep the short minimum.
viewSolids = [];
VIEW_ZOOM_MIN = viewBoundsCfg.zoomMin;
VIEW_WALL = viewBoundsCfg.wall;
VIEW_ROOF = viewBoundsCfg.roof;
      },
      // Stage 1
      () => {
walkSolids = [];
clutterSolids = [];
clutterGrid = null;
WALK_GRID_PAD = collisionCfg.walkGridPad;
WALK_GRID_OX = collisionCfg.walkGridOx, WALK_GRID_OZ = collisionCfg.walkGridOz, WALK_GRID_W = collisionCfg.walkGridW, WALK_GRID_H = collisionCfg.walkGridH;
walkSolidFlat = null;
walkSolidExtra = null;
walkSolidGridLen = -1;
clutterFlat = null;
// The body is a square this far out from the eye. Party gaps between lots
// are often only a quarter to half a metre, so a wider body stops in the mouth.
WALK_R = collisionCfg.walkRadius;
roofMeshes = [];
roofDecks = [];
roofDoors = [];
roofDeck = null;
roofStay = null;
roofOffer = null;
roofQ = { yagi: [], stair: [], tank: [], stand: [], shed: [], rpipe: [], cyl: [], cylStand: [], pot: [], line: [], duct: [] };
      },
      // Stage 2
      () => {
// City face of each kerb. The sidewalk between the wall and the stone stays
// open; the carriageway beyond it does not.
WALK_KERB_N = collisionCfg.walkKerbN;
WALK_KERB_S = collisionCfg.walkKerbS;
// Shared rooftop obstacle pad & parapet inset so landing, spot scans, player movement, and camera boom agree.
ROOF_PAD = collisionCfg.roofPad;
ROOF_EDGE = collisionCfg.roofEdge;
roofBridgeWalk = null;
      },
      // Stage 3
      () => {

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
      // Stage 4
      () => {
bakeWalk();
      },
      // Stage 5
      () => {
seatRoofDoors();
buildRoofLinks();
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  noteViewSolid(...args) {
    if (!this._initialized) this.init();
    return this._api.noteViewSolid(...args);
  }

  viewRaySpan(...args) {
    if (!this._initialized) this.init();
    return this._api.viewRaySpan(...args);
  }

  holdViewOutside(...args) {
    if (!this._initialized) this.init();
    return this._api.holdViewOutside(...args);
  }

  gridKey2D(...args) {
    if (!this._initialized) this.init();
    return this._api.gridKey2D(...args);
  }

  walkSolidsAt(...args) {
    if (!this._initialized) this.init();
    return this._api.walkSolidsAt(...args);
  }

  clutterAt(...args) {
    if (!this._initialized) this.init();
    return this._api.clutterAt(...args);
  }

  buildWalkSolidGrid(...args) {
    if (!this._initialized) this.init();
    return this._api.buildWalkSolidGrid(...args);
  }

  addClutterSolid(...args) {
    if (!this._initialized) this.init();
    return this._api.addClutterSolid(...args);
  }

  walkPlanX(...args) {
    if (!this._initialized) this.init();
    return this._api.walkPlanX(...args);
  }

  walkSolidHit(...args) {
    if (!this._initialized) this.init();
    return this._api.walkSolidHit(...args);
  }

  walkBlocked(...args) {
    if (!this._initialized) this.init();
    return this._api.walkBlocked(...args);
  }

  walkFeather(...args) {
    if (!this._initialized) this.init();
    return this._api.walkFeather(...args);
  }

  walkInside(...args) {
    if (!this._initialized) this.init();
    return this._api.walkInside(...args);
  }

  walkClear(...args) {
    if (!this._initialized) this.init();
    return this._api.walkClear(...args);
  }

  roofBlockHit(...args) {
    if (!this._initialized) this.init();
    return this._api.roofBlockHit(...args);
  }

  roofLanding(...args) {
    if (!this._initialized) this.init();
    return this._api.roofLanding(...args);
  }

  roofBlocked(...args) {
    if (!this._initialized) this.init();
    return this._api.roofBlocked(...args);
  }

  roofCamBlocked(...args) {
    if (!this._initialized) this.init();
    return this._api.roofCamBlocked(...args);
  }

  seatRoofDoors(...args) {
    if (!this._initialized) this.init();
    return this._api.seatRoofDoors(...args);
  }

  roofSameDeck(...args) {
    if (!this._initialized) this.init();
    return this._api.roofSameDeck(...args);
  }

  roofSameCluster(...args) {
    if (!this._initialized) this.init();
    return this._api.roofSameCluster(...args);
  }

  roofJobDeck(...args) {
    if (!this._initialized) this.init();
    return this._api.roofJobDeck(...args);
  }

  roofOnDeck(...args) {
    if (!this._initialized) this.init();
    return this._api.roofOnDeck(...args);
  }

  roofClusterDoors(...args) {
    if (!this._initialized) this.init();
    return this._api.roofClusterDoors(...args);
  }

  roofClusterExitDoor(...args) {
    if (!this._initialized) this.init();
    return this._api.roofClusterExitDoor(...args);
  }

  roofBestClusterEntry(...args) {
    if (!this._initialized) this.init();
    return this._api.roofBestClusterEntry(...args);
  }

  roofExitNear(...args) {
    if (!this._initialized) this.init();
    return this._api.roofExitNear(...args);
  }

  roofDeckSpotClear(...args) {
    if (!this._initialized) this.init();
    return this._api.roofDeckSpotClear(...args);
  }

  buildRoofLinks(...args) {
    if (!this._initialized) this.init();
    return this._api.buildRoofLinks(...args);
  }

  tryRoofCross(...args) {
    if (!this._initialized) this.init();
    return this._api.tryRoofCross(...args);
  }

  roofDoorNear(...args) {
    if (!this._initialized) this.init();
    return this._api.roofDoorNear(...args);
  }

  bakeWalk(...args) {
    if (!this._initialized) this.init();
    return this._api.bakeWalk(...args);
  }
}
