// Emergent alley & rooftop vignettes: midnight heat chase, plaza gang bouts, night alley sleepers, and rooftop children/visitors.

import { SHEAR_K, PRNG } from "../config/CityConstants.js";
export class AlleyEventsManager {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerEntity("alleyEvents", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const mulberry32 = PRNG.mulberry32;
    const pace = this.context.pace;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    let alleySleep, alleyHeat, heat, HEAT_BEAT, GANG_WEAR, GANG_PLAZAS, GANG_X0, GANG_X1;
    let GANG_Z0, GANG_Z1, gangFight, gang, roofKids, roofVisit;


// Ah Lung and Hatchet Wah chase. Little Kwok or Spiky Wai runs, and looks back.
function heatCastWear(nights) {
  const flee = (nights & 1) ? __bus.STUDIO.wai : __bus.STUDIO.kwok;
  const lead = (nights & 1) ? __bus.STUDIO.wah : __bus.STUDIO.lung;
  const wing = (nights & 1) ? __bus.STUDIO.lung : __bus.STUDIO.wah;
  return [
    __bus.wearCopy(flee, { role: "run", gait: "walk", prop: null }),
    __bus.wearCopy(wing, { role: "shove", gait: "walk" }),
    __bus.wearCopy(lead, { role: "follow", gait: "walk" })
  ];
}

function heatUnit(n) {
  let x = Math.imul(n | 0, 0x9e3779b1) ^ 0xA11E7;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function heatNearPath(x, z) {
  let best = null;
  let bestD = 1e9;
  for (let i = 0; i < __bus.streetPaths.length; i++) {
    const p = __bus.streetPaths[i];
    const span = p.b - p.a;
    if (p.world || span < 8) continue;
    const along = p.axis === "z"
      ? Math.max(0, Math.min(span, z - p.a))
      : Math.max(0, Math.min(span, x - p.a));
    const frame = __bus.walkerFrame(p, along, 1);
    const d = Math.hypot(frame.worldX - x, frame.worldZ - z);
    if (d < 4 || d > 14) continue;
    const inset = Math.min(3.2, span * 0.22);
    let at = along;
    if (at < inset) at = inset;
    if (span - at < inset) at = span - inset;
    const ahead = __bus.walkerFrame(p, Math.min(span, at + 1.5), 1);
    const behind = __bus.walkerFrame(p, Math.max(0, at - 1.5), 1);
    let dir = Math.hypot(ahead.worldX - x, ahead.worldZ - z) >= Math.hypot(behind.worldX - x, behind.worldZ - z) ? 1 : -1;
    if ((dir > 0 ? span - at : at) < 4) dir = -dir;
    if ((dir > 0 ? span - at : at) < 4) continue;
    const followAt = at - 0.85 * dir;
    if (followAt < 0.35 || followAt > span - 0.35) continue;
    const far = dir > 0 ? span : 0;
    if (__bus.walkerBlocked(p, at, dir) || __bus.walkerBlocked(p, at, -dir) || __bus.walkerBlocked(p, far, dir)) continue;
    if (d < bestD) {
      bestD = d;
      best = { path: p, start: at, far: far, dir: dir, dist: d };
    }
  }
  return best;
}

function dropHeatOne(rec) {
  if (rec.fig) {
    const fig = rec.fig;
    rec.fig = null;
    rec.rig = null;
    __bus.disposeOwned(fig);
    __bus.renderWetReflection.figs = null;
  }
  const at = alleyHeat.indexOf(rec);
  if (at >= 0) alleyHeat.splice(at, 1);
}

function unloadHeatFig(rec) {
  if (!rec.fig) return;
  const fig = rec.fig;
  rec.fig = null;
  rec.rig = null;
  __bus.disposeOwned(fig);
  __bus.renderWetReflection.figs = null;
}

function heatRefreshView() {
  __bus.refreshFigureView();
}

function heatSeen(rec) {
  const foot = rec.y == null ? __bus.GROUND_Y : rec.y;
  __bus.keeperView.sphere.center.set(rec.x || 0, foot + 0.85, rec.z || 0);
  // The whole body, so a figure clipped by the frame edge is still in view.
  __bus.keeperView.sphere.radius = 0.95;
  return __bus.keeperView.frustum.intersectsSphere(__bus.keeperView.sphere);
}

function cullHeatUnseen() {
  if (!heat.leaving && !alleyHeat.some(function (rec) { return rec.leaving; })) return;
  heatRefreshView();
  for (let i = alleyHeat.length - 1; i >= 0; i--) {
    const rec = alleyHeat[i];
    if (!rec.leaving || heatSeen(rec)) continue;
    dropHeatOne(rec);
  }
  if (!alleyHeat.length) {
    heat.phase = "quiet";
    heat.t = 0;
    heat.spot = null;
    heat.leaving = false;
  }
}

function attachHeat(rec) {
  if (rec.fig) return;
  const fig = __bus.makeCitizen(rec.wear);
  rec.rig = fig.userData.rig;
  rec.fig = fig;
  fig.userData = rec;
  const footY = rec.y == null ? (rec.path.y == null ? __bus.GROUND_Y : rec.path.y) : rec.y;
  const frame = __bus.walkerFrame(rec.path, rec.along, rec.dir);
  rec.x = frame.worldX;
  rec.y = footY;
  rec.z = frame.worldZ;
  rec.yaw = frame.yaw;
  const localX = rec.x - SHEAR_K * rec.z;
  fig.position.set(localX, footY, rec.z);
  fig.rotation.y = rec.yaw || 0;
  __bus.wakeFigure(fig);
  __bus.city.add(fig);
  __bus.renderWetReflection.figs = null;
}

function heatRole(role) {
  for (let i = 0; i < alleyHeat.length; i++) if (alleyHeat[i].role === role) return alleyHeat[i];
  return null;
}

function heatBeat(role, t) {
  const seq = HEAT_BEAT[role] || HEAT_BEAT.follow;
  let beat = seq[0];
  for (let i = 0; i < seq.length; i++) if (t >= seq[i].t) beat = seq[i];
  return beat;
}

// Alleys meet at their ends. A chase uses those corners. Cutting across the
// lane at the end of a straight puts a body in the wall.
function heatBuildGraph() {
  if (heatBuildGraph.map) return heatBuildGraph.map;
  const paths = [];
  for (let i = 0; i < __bus.streetPaths.length; i++) {
    const p = __bus.streetPaths[i];
    if (p.world || p.b - p.a < 6) continue;
    paths.push(p);
  }
  const map = new Map();
  function ends(path) {
    let rec = map.get(path);
    if (!rec) map.set(path, rec = [[], []]);
    return rec;
  }
  function atPoint(path, along, dir) {
    const frame = __bus.walkerFrame(path, along, dir == null ? 1 : dir);
    return { x: frame.worldX, z: frame.worldZ };
  }
  function open(x0, z0, x1, z1) {
    const n = 3;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (__bus.walkBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, { pad: 0.08, bodies: false })) return false;
    }
    return true;
  }
  for (let i = 0; i < paths.length; i++) {
    const p = paths[i];
    const spanP = p.b - p.a;
    for (let e = 0; e < 2; e++) {
      const outDir = e ? 1 : -1;
      const from = atPoint(p, e ? spanP : 0, outDir);
      for (let j = 0; j < paths.length; j++) {
        if (i === j) continue;
        const q = paths[j];
        const span = q.b - q.a;
        let along, lateral;
        if (q.axis === "z") {
          along = from.z - q.a;
          lateral = Math.abs(from.x - q.c);
        } else {
          along = from.x - q.a;
          lateral = Math.abs(from.z - q.c);
        }
        if (lateral > 1.9) continue;
        if (along < -1.1 || along > span + 1.1) continue;
        const at = Math.max(0.5, Math.min(span - 0.5, along));
        const dir = (span - at) >= at ? 1 : -1;
        const to = atPoint(q, at, dir);
        if (Math.hypot(to.x - from.x, to.z - from.z) > 2.25) continue;
        if (!open(from.x, from.z, to.x, to.z)) continue;
        const run = dir > 0 ? span - at : at;
        if (run < 3) continue;
        ends(p)[e].push({ path: q, at: at, dir: dir, x: to.x, z: to.z, run: run });
      }
    }
  }
  heatBuildGraph.map = map;
  return map;
}

// Find a route of corners from the current path toward a goal path.
// Returns an array of links, or null if no route.
function heatFindRoute(fromPath, fromDir, goalPath, maxSteps) {
  if (!fromPath || !goalPath || fromPath === goalPath) return null;
  const map = heatBuildGraph();
  const seen = new Set();
  const queue = [{ path: fromPath, dir: fromDir, route: [] }];
  seen.add(fromPath);
  const limit = maxSteps || 4;
  while (queue.length) {
    const cur = queue.shift();
    if (cur.route.length >= limit) continue;
    const ends = map.get(cur.path);
    if (!ends) continue;
    const end = cur.dir > 0 ? 1 : 0;
    const options = ends[end] || [];
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      if (seen.has(opt.path)) continue;
      const next = cur.route.concat([opt]);
      if (opt.path === goalPath) return next;
      seen.add(opt.path);
      queue.push({ path: opt.path, dir: opt.dir, route: next });
    }
  }
  return null;
}

function heatChooseLink(rec) {
  // Follow the planned route if we have one.
  if (heat.route && rec.role === "run") {
    for (let i = 0; i < heat.route.length; i++) {
      const step = heat.route[i];
      if (step.path !== rec.path) continue;
      if (i + 1 < heat.route.length) return heat.route[i + 1];
    }
  }
  const key = rec.path && (rec.dir > 0 ? 1 : 0);
  if (rec._linkKey === key && rec._link) return rec._link;
  const map = heatBuildGraph();
  const ends = map.get(rec.path);
  if (!ends) return null;
  const end = rec.dir > 0 ? 1 : 0;
  const options = ends[end];
  if (!options || !options.length) return null;
  if (rec.role !== "run") {
    if (!heat.trail) return null;
    for (let i = heat.trail.length - 1; i >= 0; i--) {
      if (heat.trail[i].from === rec.path) {
        rec._link = heat.trail[i].link;
        rec._linkKey = key;
        return rec._link;
      }
    }
    return null;
  }
  let best = null, bestScore = -1;
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (opt.path === rec.path) continue;
    const turn = opt.path.axis !== rec.path.axis ? 3 : 0;
    const score = turn + Math.min(opt.run, 18) / 18;
    if (score > bestScore) { bestScore = score; best = opt; }
  }
  rec._link = best;
  rec._linkKey = key;
  return best;
}

function heatConsiderTurn(rec) {
  if (rec.corner || !rec.path) return;
  const span = rec.path.b - rec.path.a;
  const remain = rec.dir > 0 ? span - rec.along : rec.along;
  // Far from the end: no need to probe or choose.
  if (remain > 2.4) {
    rec.turned = 0;
    return;
  }
  const probe = rec.along + rec.dir * 0.8;
  const blocked = probe > 0.3 && probe < span - 0.3 && __bus.walkerBlocked(rec.path, probe, rec.dir);
  if (remain > 1.7 && !blocked) {
    if (remain > 2.2) rec.turned = 0;
    return;
  }
  if (rec.turned) return;
  const link = heatChooseLink(rec);
  if (!link) {
    if (rec.role === "run") {
      rec.turned = 1;
      rec.dir = -rec.dir;
    } else rec.speed = 0;
    return;
  }
  rec.turned = 1;
  if (rec.role === "run") {
    if (!heat.trail) heat.trail = [];
    heat.trail.push({ from: rec.path, link: link });
  }
  rec.corner = link;
}

function stepHeatCorner(rec, dt) {
  const corner = rec.corner;
  if (!corner) return;
  if ((rec.speed || 0) < 0.05) return;
  const step = Math.min(0.12, rec.speed * Math.max(0, dt || 0));
  const dx = corner.x - (rec.x || 0);
  const dz = corner.z - (rec.z || 0);
  const dist = Math.hypot(dx, dz);
  if (dist <= step + 0.08) {
    rec.path = corner.path;
    rec.along = corner.at;
    rec.dir = corner.dir;
    rec.rail = rec.dir < 0 ? -1 : 1;
    rec.railPos = rec.rail;
    rec.turned = 0;
    rec.corner = null;
    rec.rounded = (rec.rounded || 0) + 1;
    const frame = __bus.walkerFrame(rec.path, rec.along, rec.dir, rec.rail);
    rec.x = frame.worldX;
    rec.z = frame.worldZ;
    rec.yaw = frame.yaw;
    rec.y = __bus.GROUND_Y;
    if (rec.fig) {
      rec.fig.position.set(frame.worldX - SHEAR_K * frame.worldZ, __bus.GROUND_Y, frame.worldZ);
      rec.fig.rotation.y = rec.yaw;
    }
    // Once around a corner and out of sight, mark for unload.
    // A turn the camera is watching keeps going until the body itself is gone.
    const turnedSeen = __bus.figureRemember(rec, rec.x, (rec.y == null ? __bus.GROUND_Y : rec.y) + 0.85, rec.z);
    if (turnedSeen) rec.watched = 1;
    if (rec.rounded >= 1 && !turnedSeen) {
      rec.leaving = true;
      if (rec.flow) rec.depart = 1;
    }
    return;
  }
  const nx = (rec.x || 0) + dx / dist * step;
  const nz = (rec.z || 0) + dz / dist * step;
  if (__bus.walkBlocked(nx, nz, { pad: 0.06, bodies: false })) {
    rec.corner = null;
    rec.dir = -rec.dir;
    rec.turned = 1;
    return;
  }
  rec.x = nx;
  rec.z = nz;
  rec.y = __bus.GROUND_Y;
  const want = Math.atan2(dx, dz);
  let turn = want - (rec.yaw || 0);
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  rec.yaw = (rec.yaw || 0) + turn * Math.min(1, (dt || 0.05) * 8);
  if (rec.fig) {
    rec.fig.position.set(nx - SHEAR_K * nz, __bus.GROUND_Y, nz);
    rec.fig.rotation.y = rec.yaw;
  }
}

function heatMarkLeaving() {
  heat.leaving = true;
  for (let i = 0; i < alleyHeat.length; i++) alleyHeat[i].leaving = true;
}

function beginHeat(spot) {
  heat.spot = spot;
  heat.phase = "scuffle";
  heat.t = 0;
  heat.leaving = false;
  heat.trail = [];
  // Plan a short route for the runner toward a different alley.
  heat.route = null;
  const paths = [];
  for (let i = 0; i < __bus.streetPaths.length; i++) {
    const p = __bus.streetPaths[i];
    if (p !== spot.path && !p.world && p.b - p.a > 8) paths.push(p);
  }
  if (paths.length) {
    const goal = paths[Math.floor(heatUnit(heat.nights * 7 + 3) * paths.length)];
    heat.route = heatFindRoute(spot.path, spot.dir, goal, 3);
  }
  const span = spot.path.b - spot.path.a;
  const d = spot.dir;
  const seats = [
    { along: spot.start + 1.05 * d, dir: d },
    { along: spot.start, dir: -d },
    { along: spot.start - 0.85 * d, dir: d }
  ];
  const cast = heatCastWear(heat.nights);
  for (let i = 0; i < cast.length; i++) {
    const wear = cast[i];
    const seat = seats[i];
    const along = Math.max(0.35, Math.min(span - 0.35, seat.along));
    const rec = {
      heat: true,
      role: wear.role,
      wear: wear,
      path: spot.path,
      along: along,
      dir: seat.dir,
      speed: wear.role === "run" ? 2.4 : wear.role === "follow" ? 2.1 : 0.72,
      act: null,
      wait: 1.6,
      bias: 0,
      offset: i * 1.7,
      scale: 1,
      live: 1,
      fig: null,
      rig: null
    };
    const frame = __bus.walkerFrame(spot.path, along, seat.dir);
    rec.x = frame.worldX;
    rec.z = frame.worldZ;
    rec.y = __bus.GROUND_Y;
    rec.yaw = frame.yaw;
    alleyHeat.push(rec);
  }
}

function heatCastHidden(spot) {
  const span = spot.path.b - spot.path.a;
  const d = spot.dir;
  const seats = [spot.start + 1.05 * d, spot.start, spot.start - 0.85 * d];
  for (let i = 0; i < seats.length; i++) {
    const along = Math.max(0.35, Math.min(span - 0.35, seats[i]));
    const frame = __bus.walkerFrame(spot.path, along, d);
    if (__bus.figureInView(frame.worldX, __bus.GROUND_Y + 0.85, frame.worldZ, 0.95)) return false;
  }
  return true;
}

function heatCastReady() {
  for (let i = 0; i < alleyHeat.length; i++) if (!alleyHeat[i].fig) return false;
  return alleyHeat.length > 0;
}

function stepAlleyHeat(now, dt) {
  const clock = ((__bus.stepSky.clock % 1) + 1) % 1;
  if (heat.prev == null) heat.prev = clock;
  else if (clock < heat.prev - 0.002) {
    heat.nights++;
    heat.rolled = false;
    heat.decided = false;
    heat.want = false;
    if (alleyHeat.length) heatMarkLeaving();
  }
  heat.prev = clock;
  const hour = clock * 24;
  const open = hour >= 23 || hour < 3;
  if (!open && !alleyHeat.length) {
    if (heat.phase !== "quiet") {
      heat.phase = "quiet";
      heat.t = 0;
      heat.spot = null;
      heat.leaving = false;
    }
    return;
  }
  if (!open && alleyHeat.length) heatMarkLeaving();
  if (!heat.rolled && !alleyHeat.length) {
    heat.phase = "armed";
    const startHour = 23 + heatUnit(heat.nights) * 4;
    const start = startHour >= 24 ? startHour - 24 : startHour;
    const hourAbs = hour < 3 ? hour + 24 : hour;
    const startAbs = start < 3 ? start + 24 : start;
    if (hourAbs + 1e-4 < startAbs || !__bus.walkMode) return;
    if (!heat.decided) {
      heat.decided = true;
      heat.want = heatUnit(heat.nights * 2 + 1) >= 0.5;
    }
    if (!heat.want) {
      heat.rolled = true;
      heat.phase = "quiet";
      return;
    }
    const spot = heatNearPath(__bus.walkX, __bus.walkZ);
    if (!spot) {
      heat.rolled = true;
      heat.phase = "quiet";
      return;
    }
    // The scuffle starts off the lens. While the alley is in the picture,
    // wait. The roll for tonight is already decided.
    heatRefreshView();
    if (!heatCastHidden(spot)) return;
    heat.rolled = true;
    beginHeat(spot);
  }
  if (heat.phase !== "scuffle" && heat.phase !== "chase") return;
  if (!__bus.walkMode) heatMarkLeaving();
  heatRefreshView();
  for (let i = 0; i < alleyHeat.length; i++) {
    const rec = alleyHeat[i];
    if (rec.fig && __bus.npcAway(rec.x, rec.z) && !__bus.figureRemember(rec, rec.x, (rec.y == null ? __bus.GROUND_Y : rec.y) + 0.85, rec.z)) unloadHeatFig(rec);
  }
  for (let i = 0; i < alleyHeat.length; i++) {
    const rec = alleyHeat[i];
    if (rec.fig || rec.leaving || heat.leaving) continue;
    if (__bus.npcAway(rec.x, rec.z)) continue;
    attachHeat(rec);
    break;
  }
  if (!heatCastReady()) {
    if (heat.leaving || alleyHeat.some(function (rec) { return rec.leaving; })) cullHeatUnseen();
    return;
  }
  const step = Math.min(0.05, Math.max(0, dt || 0));
  heat.t += step;
  if (heat.phase === "scuffle" && heat.t >= 6) {
    heat.phase = "chase";
    heat.t = 0;
    heat.sfxNext = 0;
    const lead = heatRole("run") || alleyHeat[0];
    if (lead) {
      const d = __bus.walkMode
        ? Math.hypot((lead.x || 0) - __bus.walkX, (lead.z || 0) - __bus.walkZ)
        : Math.hypot((lead.x || 0) - camera.position.x, (lead.z || 0) - camera.position.z, camera.position.y);
      if (d < 28) __bus.chaseShout(Math.max(0.2, 1 - d / 28), true);
    }
  }
  const spot = heat.spot;
  if (!spot) return;
  const runner = heatRole("run");
  const shove = heatRole("shove");
  const follow = heatRole("follow");
  if (heat.phase === "scuffle") {
    for (let i = 0; i < alleyHeat.length; i++) {
      const rec = alleyHeat[i];
      const beat = heatBeat(rec.role, heat.t);
      rec.wait = 1.6;
      rec.act = beat.act;
      rec.speed = 0;
    }
    if (runner && shove) runner.bias = __bus.turnToward(runner, shove.x, shove.z);
    if (shove && runner) shove.bias = __bus.turnToward(shove, runner.x, runner.z);
    if (follow && (shove || runner)) {
      const look = shove || runner;
      follow.bias = __bus.turnToward(follow, look.x, look.z);
    }
    if (now >= (heat.sfxNext || 0)) {
      const ref = shove || runner || alleyHeat[0];
      if (ref) {
        const d = __bus.walkMode
          ? Math.hypot((ref.x || 0) - __bus.walkX, (ref.z || 0) - __bus.walkZ)
          : Math.hypot((ref.x || 0) - camera.position.x, (ref.z || 0) - camera.position.z, camera.position.y);
        if (d < 26) {
          const att = Math.max(0.16, 1 - d / 26);
          const r = Math.random();
          if (r < 0.42) __bus.fightPunch(att * 0.9);
          else if (r < 0.72) __bus.chaseShout(att, false);
          else __bus.fightGrunt(att);
        }
      }
      heat.sfxNext = now + 0.85 + Math.random() * 0.75;
    }
  } else {
    for (let i = 0; i < alleyHeat.length; i++) {
      const rec = alleyHeat[i];
      const loose = rec.role === "run" || (rec.role === "follow" && heat.t >= 1) || (rec.role === "shove" && heat.t >= 2);
      if (!loose) {
        rec.wait = 1.6;
        rec.act = rec.role === "follow" ? "point" : "talk";
        rec.speed = 0;
        continue;
      }
      rec.wait = 0;
      rec.act = null;
      rec.bias = 0;
      const lead = heatRole("run");
      const spanNow = rec.path.b - rec.path.a;
      if (rec.role !== "run" && lead && lead.path === rec.path && !lead.corner) rec.dir = lead.dir;
      const remain = rec.dir > 0 ? spanNow - rec.along : rec.along;
      const runnerGone = !!(lead && lead.path !== rec.path);
      const left = !!(heat.trail && heat.trail.some(function (step) { return step.from === rec.path; }));
      if (rec.role === "run") {
        rec.speed = 2.6 + Math.sin(heat.t * 1.4 + rec.offset) * 0.15;
        // Glance back occasionally.
        if (Math.sin(heat.t * 0.7 + rec.offset) > 0.75 && lead) rec.bias = __bus.turnToward(rec, lead.x - 0.5, lead.z);
      } else if (lead && lead.path === rec.path && lead.corner && remain < 2.2) rec.speed = 0;
      else if (lead && lead.path === rec.path && !lead.corner) {
        const ahead = (lead.along - rec.along) * lead.dir;
        if (ahead < 1.0) rec.speed = 0.4;
        else if (ahead < 1.6) rec.speed = 1.6;
        else if (ahead > 2.5) rec.speed = 3.1;
        else rec.speed = 2.4;
        // Look at the runner.
        rec.bias = __bus.turnToward(rec, lead.x, lead.z) * 0.4;
      } else if (runnerGone && left) rec.speed = 2.8;
      else if (remain < 1.1) rec.speed = 0.3;
      else rec.speed = 2.35;
      if (rec.speed > 0) heatConsiderTurn(rec);
    }
    // Rapid footsteps & chaser shouts during the alley chase.
    const wetGround = __bus.wxNow.rain > 0.15;
    for (let i = 0; i < alleyHeat.length; i++) {
      const rec = alleyHeat[i];
      if (!rec.fig || rec.leaving || (rec.speed || 0) < 1.2) continue;
      if (now >= (rec.stepSfxNext || 0)) {
        const d = __bus.walkMode
          ? Math.hypot((rec.x || 0) - __bus.walkX, (rec.z || 0) - __bus.walkZ)
          : Math.hypot((rec.x || 0) - camera.position.x, (rec.z || 0) - camera.position.z, camera.position.y);
        if (d < 22) __bus.chaseFootstep(Math.max(0.15, 1 - d / 22), wetGround);
        rec.stepSfxNext = now + Math.max(0.24, 0.78 / Math.max(1.5, rec.speed)) * (0.9 + Math.random() * 0.2);
      }
    }
    if (now >= (heat.sfxNext || 0)) {
      const ref = shove || follow || runner;
      if (ref && !ref.leaving) {
        const d = __bus.walkMode
          ? Math.hypot((ref.x || 0) - __bus.walkX, (ref.z || 0) - __bus.walkZ)
          : Math.hypot((ref.x || 0) - camera.position.x, (ref.z || 0) - camera.position.z, camera.position.y);
        if (d < 28) __bus.chaseShout(Math.max(0.18, 1 - d / 28), Math.random() < 0.65);
      }
      heat.sfxNext = now + 1.9 + Math.random() * 1.4;
    }
    // End the chase once the runner has rounded a corner and is out of sight.
    const runnerGone = runner && runner.rounded >= 1 && runner.leaving;
    if (heat.t >= 16 || runnerGone) heatMarkLeaving();
  }
  for (let i = 0; i < alleyHeat.length; i++) {
    const rec = alleyHeat[i];
    if (rec.corner) stepHeatCorner(rec, step);
    __bus.advanceWalker(rec, now, rec.fig || null);
  }
  // Wall-aware separation. Push apart, but not into a wall.
  const minGap = 0.7;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < alleyHeat.length; i++) {
      const a = alleyHeat[i];
      if (!a.fig || a.leaving) continue;
      for (let j = i + 1; j < alleyHeat.length; j++) {
        const b = alleyHeat[j];
        if (!b.fig || b.leaving) continue;
        let dx = b.x - a.x, dz = b.z - a.z;
        let dist = Math.hypot(dx, dz);
        if (dist >= minGap) continue;
        if (dist < 1e-4) { dx = 1; dz = 0; dist = 1; }
        const push = (minGap - dist) * 0.5;
        const ux = dx / dist, uz = dz / dist;
        const ax = a.x - ux * push, az = a.z - uz * push;
        const bx = b.x + ux * push, bz = b.z + uz * push;
        if (!__bus.walkBlocked(ax, az, { pad: 0.05, bodies: false })) { a.x = ax; a.z = az; }
        if (!__bus.walkBlocked(bx, bz, { pad: 0.05, bodies: false })) { b.x = bx; b.z = bz; }
        if (a.fig) a.fig.position.set(a.x - SHEAR_K * a.z, a.y, a.z);
        if (b.fig) b.fig.position.set(b.x - SHEAR_K * b.z, b.y, b.z);
      }
    }
  }
  // Off the rail and out of the lens: drop that body now. The others keep going.
  cullHeatUnseen();
}

function gangHour() {
  const hour = __bus.clockHour();
  return hour >= 20 || hour < 5;
}

function startGangFlee(rec) {
  if (rec.flee) return;
  const choices = [];
  for (let i = 0; i < __bus.streetPaths.length; i++) {
    const p = __bus.streetPaths[i];
    if (p.world || p.b - p.a < 8) continue;
    const span = p.b - p.a;
    const a = __bus.walkerFrame(p, 0.8, 1);
    const b = __bus.walkerFrame(p, span - 0.8, -1);
    const da = Math.hypot(a.worldX - rec.x, a.worldZ - rec.z);
    const db = Math.hypot(b.worldX - rec.x, b.worldZ - rec.z);
    if (Math.min(da, db) < 26) choices.push({ p: p, da: da, db: db, span: span });
  }
  if (!choices.length) { rec.depart = 1; return; }
  const pick = choices[(Math.random() * choices.length) | 0];
  const nearA = pick.da <= pick.db;
  const along = nearA ? 0.8 : pick.span - 0.8;
  const dir = nearA ? 1 : -1;
  const entry = __bus.walkerFrame(pick.p, along, dir);
  rec.flee = 1;
  rec.flow = 1;
  rec.heat = 0;
  rec.path = pick.p;
  rec.along = along;
  rec.dir = dir;
  rec.speed = 2.6;
  rec.wait = 0;
  rec.act = null;
  rec.bias = 0;
  if (Math.hypot(entry.worldX - rec.x, entry.worldZ - rec.z) > 0.85) {
    rec.corner = { path: pick.p, at: along, dir: dir, x: entry.worldX, z: entry.worldZ, run: 8 };
  }
}

function gangSeatPath(seat) {
  return {
    axis: "x", c: seat.z, a: seat.x - 0.2, b: seat.x + 0.3,
    keep: 0, thick: 1.2, world: true, y: __bus.GROUND_Y
  };
}

function gangClamp(x, z) {
  const p = gang.plaza || GANG_PLAZAS[0];
  return {
    x: Math.max(p.x0, Math.min(p.x1, x)),
    z: Math.max(p.z0, Math.min(p.z1, z))
  };
}

function gangSpots(count) {
  const p = gang.plaza || GANG_PLAZAS[0];
  const bouts = count >= 8 ? 4 : count >= 6 ? 3 : 2;
  const span = __bus.GANG_PHRASE * 2;
  const spots = [];
  for (let i = 0; i < bouts; i++) {
    const u = (i + 0.5) / bouts;
    const jx = (heatUnit(gang.nights * 17 + i * 2 + 1) - 0.5) * 0.32;
    const jz = (heatUnit(gang.nights * 17 + i * 2 + 2) - 0.5) * 0.4;
    const cx = p.x0 + (p.x1 - p.x0) * u + jx;
    const cz = (p.z0 + p.z1) * 0.5 + jz;
    const ang = (heatUnit(gang.nights * 17 + i * 2 + 7) - 0.5) * 0.85;
    const gap = 1.02 + heatUnit(gang.nights * 17 + i * 2 + 8) * 0.28;
    const dx = Math.sin(ang) * gap * 0.5;
    const dz = Math.cos(ang) * gap * 0.5;
    const slot = span / bouts;
    const delay = i * slot + (heatUnit(gang.nights * 13 + i + 4) - 0.5) * 0.08;
    const sign = heatUnit(gang.nights * 13 + i + 9) < 0.5 ? -1 : 1;
    const skew = sign * (0.18 + heatUnit(gang.nights * 13 + i + 11) * 0.14);
    const a = spots.length;
    const north = gangClamp(cx - dx, cz - dz);
    const south = gangClamp(cx + dx, cz + dz);
    spots.push({ x: north.x, z: north.z, rank: 0, foe: a + 1, beat: delay, slip: sign });
    spots.push({ x: south.x, z: south.z, rank: 1, foe: a, beat: delay + skew, slip: -sign });
  }
  if (count % 2 === 1) {
    const host = spots[0];
    const mate = spots[host.foe];
    const ox = mate.z - host.z;
    const oz = -(mate.x - host.x);
    const len = Math.hypot(ox, oz) || 1;
    const side = heatUnit(gang.nights * 29 + 3) < 0.5 ? -1 : 1;
    const reach = 0.72 + heatUnit(gang.nights * 29 + 4) * 0.22;
    const extra = gangClamp(host.x + side * ox / len * reach, host.z + side * oz / len * reach);
    const beat = host.beat + span / bouts * 0.5;
    // Same opponent as the man beside him, so he is not squared up to an empty patch of court.
    spots.push({ x: extra.x, z: extra.z, rank: 0, foe: host.foe, beat: beat, slip: side, wing: 1 });
  }
  const pairGap = 0.88;
  const crowdGap = 0.74;
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const paired = spots[i].foe === j || spots[j].foe === i;
        const min = paired ? pairGap : crowdGap;
        let dx = spots[j].x - spots[i].x;
        let dz = spots[j].z - spots[i].z;
        let dist = Math.hypot(dx, dz);
        if (dist >= min) continue;
        if (dist < 1e-4) { dx = 1; dz = 0; dist = 1; }
        const push = (min - dist) * 0.5;
        const ux = dx / dist, uz = dz / dist;
        const ai = gangClamp(spots[i].x - ux * push, spots[i].z - uz * push);
        const aj = gangClamp(spots[j].x + ux * push, spots[j].z + uz * push);
        spots[i].x = ai.x; spots[i].z = ai.z;
        spots[j].x = aj.x; spots[j].z = aj.z;
      }
    }
  }
  const kicker = Math.floor(heatUnit(gang.nights * 19 + 5) * spots.length);
  spots[kicker].kick = true;
  return spots;
}

function aimGang(rec) {
  // Face whoever is actually across from you. A man with two opponents
  // looks at the middle of them, not past one into the court.
  let tx = 0, tz = 0, n = 0;
  for (let i = 0; i < gangFight.length; i++) {
    const other = gangFight[i];
    if (other !== rec && other.foe === rec) {
      tx += other.x;
      tz += other.z;
      n++;
    }
  }
  if (!n && rec.foe) {
    tx = rec.foe.x;
    tz = rec.foe.z;
    n = 1;
  }
  if (!n) return;
  tx /= n;
  tz /= n;
  const dx = tx - rec.x;
  const dz = tz - rec.z;
  if (dx * dx + dz * dz < 1e-4) return;
  rec.yaw = Math.atan2(dx, dz);
  if (rec.fig) rec.fig.rotation.y = rec.yaw;
}

function dropGangOne(rec) {
  const at = gangFight.indexOf(rec);
  if (at >= 0) gangFight.splice(at, 1);
  if (!rec.fig) return;
  __bus.city.remove(rec.fig);
  __bus.disposeOwned(rec.fig);
  rec.fig = null;
  rec.rig = null;
  __bus.renderWetReflection.figs = null;
}

function attachGang(rec) {
  if (rec.fig) return;
  const fig = __bus.makeCitizen(rec.wear);
  rec.rig = fig.userData.rig;
  rec.fig = fig;
  fig.userData = rec;
  const frame = __bus.walkerFrame(rec.path, rec.along, rec.dir);
  rec.x = frame.worldX;
  rec.y = __bus.GROUND_Y;
  rec.z = frame.worldZ;
  rec.yaw = frame.yaw;
  fig.position.set(rec.x - SHEAR_K * rec.z, rec.y, rec.z);
  fig.rotation.y = rec.yaw || 0;
  __bus.wakeFigure(fig);
  __bus.city.add(fig);
  __bus.renderWetReflection.figs = null;
}

function beginGang() {
  gangFight.length = 0;
  gang.plaza = GANG_PLAZAS[Math.abs(gang.nights) % GANG_PLAZAS.length];
  gang.count = 5 + Math.floor(heatUnit(gang.nights * 5 + 11) * 4);
  gang.t = 0;
  const spots = gangSpots(gang.count);
  for (let i = 0; i < spots.length; i++) {
    const seat = spots[i];
    gangFight.push({
      gang: 1, live: true, wear: GANG_WEAR[i], path: gangSeatPath(seat),
      along: 0.2, dir: 1, speed: 0, wait: 2.2, act: "guard", bias: 0,
      offset: heatUnit(gang.nights * 29 + i * 5) * 6.2, rank: seat.rank, kick: !!seat.kick, foe: seat.foe,
      beat: seat.beat || 0, slip: seat.slip || 1,
      scale: 1, x: seat.x, y: __bus.GROUND_Y, z: seat.z, yaw: seat.rank ? Math.PI : 0
    });
  }
  for (let i = 0; i < gangFight.length; i++) gangFight[i].foe = gangFight[gangFight[i].foe];
}

function stepGangFight(now, dt) {
  const clock = __bus.stepSky.clock == null ? __bus.OPEN_CLOCK : __bus.stepSky.clock;
  if (gang.prev == null) gang.prev = clock;
  if (clock < gang.prev - 0.002) {
    gang.nights++;
    gang.rolled = false;
    if (gangFight.length) gang.leaving = true;
  }
  gang.prev = clock;
  const hourOpen = gangHour();
  if (__bus.walkMode && hourOpen && !gang.rolled && !gang.leaving && !gangFight.length) {
    gang.rolled = true;
    // 50% chance each night. The roll is fixed for the night.
    if (heatUnit(gang.nights * 47 + 13) < 0.5) beginGang();
  }
  if (gangFight.length && (!__bus.walkMode || !hourOpen)) gang.leaving = true;
  __bus.refreshFigureView();
  const top = __bus.resetTopFigures(stepGangFight.top || (stepGangFight.top = __bus.makeTopFigureBuffer()));
  const offCap = pace.tier === 0 ? 1 : 2;
  const burstCap = 4;
  const want = __bus.walkMode && !__bus.roofStay && hourOpen && !gang.leaving;
  let bout = false;
  for (let i = gangFight.length - 1; i >= 0; i--) {
    const rec = gangFight[i];
    const py = (rec.y || __bus.GROUND_Y) + 0.9;
    const fdx = rec.x - __bus.walkX, fdz = rec.z - __bus.walkZ;
    const d2 = fdx * fdx + fdz * fdz;
    const dist = Math.sqrt(d2);
    const gap = dist <= __bus.NPC_HOLD_REACH ? __bus.figureViewGap(rec.x, py, rec.z, 0.95) : -1;
    const seen = gap >= 0;
    const held = dist <= __bus.NPC_HOLD_REACH && __bus.figureRemember(rec, rec.x, py, rec.z);
    const away = dist > __bus.NPC_AWAY && !held;
    if (rec.fig) {
      if ((gang.leaving || !hourOpen) && !rec.flee) startGangFlee(rec);
      if (rec.flee) {
        __bus.advanceWalker(rec, now, rec.fig);
        if (rec.depart && !(dist <= __bus.NPC_HOLD_REACH && __bus.figureRemember(rec, rec.x, py, rec.z))) dropGangOne(rec);
        continue;
      }
      if (away || (!want && !seen && !held)) {
        dropGangOne(rec);
        continue;
      }
      if (dist <= __bus.NPC_HOLD_REACH && __bus.figurePlaying(rec.x, py, rec.z)) {
        __bus.wakeFigure(rec.fig);
        rec.wait = 2.2;
        rec.act = "guard";
        rec.speed = 0;
        // Aggressive drift. Press toward the foe when out of range.
        const prevX = rec.x, prevZ = rec.z;
        const seed = (rec.beat || 0) * 5.1 + (rec.offset || 0);
        const burst = Math.pow(Math.abs(Math.sin(gang.t * 0.9 + seed * 1.3)), 1.6);
        const pause = Math.sin(gang.t * 2.4 + seed) > 0.6 ? 0.1 : 1;
        let pressX = 0, pressZ = 0;
        if (rec.foe && rec.foe.x != null) {
          const fdx2 = rec.foe.x - rec.x, fdz2 = rec.foe.z - rec.z;
          const fdist = Math.hypot(fdx2, fdz2) || 1;
          if (fdist > 0.9) {
            pressX = (fdx2 / fdist) * 0.06 * burst;
            pressZ = (fdz2 / fdist) * 0.06 * burst;
          }
        }
        const driftX = Math.sin(gang.t * 1.9 + seed) * 0.05 * burst * pause * (rec.slip || 1);
        const driftZ = Math.cos(gang.t * 1.4 + seed * 0.8) * 0.04 * burst * pause;
        // Knockback when taking a hit.
        let kbX = 0, kbZ = 0;
        if (rec.hit && rec.foe) {
          const kdx = rec.x - rec.foe.x, kdz = rec.z - rec.foe.z;
          const kd = Math.hypot(kdx, kdz) || 1;
          kbX = (kdx / kd) * rec.hit * 0.08;
          kbZ = (kdz / kd) * rec.hit * 0.08;
        }
        rec.x += (driftX + pressX + kbX) * 0.5;
        rec.z += (driftZ + pressZ + kbZ) * 0.5;
        const c = gangClamp(rec.x, rec.z);
        rec.x = c.x; rec.z = c.z;
        if (rec.fig) rec.fig.position.set(rec.x - SHEAR_K * rec.z, rec.y, rec.z);
        const dx = rec.x - prevX, dz = rec.z - prevZ;
        const speed = Math.hypot(dx, dz);
        // Lift scales with speed but with a soft knee so it does not snap.
        rec.stepLift = Math.min(1, Math.pow(speed * 22, 0.7));
        rec.stepSide = (dx * Math.cos(rec.yaw || 0) + dz * Math.sin(rec.yaw || 0)) >= 0 ? 1 : -1;
        rec.moveX = dx; rec.moveZ = dz;
        rec.stepBurst = burst;
        __bus.advanceWalker(rec, now, rec.fig);
        aimGang(rec);
        __bus.flushFigure(rec.fig);
        bout = true;
      } else __bus.dozeFigure(rec.fig);
      continue;
    }
    if (!want || dist > __bus.NPC_VIEW_REACH) continue;
    const inLens = __bus.figureSpawnInView(rec.x, py, rec.z, dist);
    if (dist > __bus.NPC_AWAY && !inLens) continue;
    const clearView = inLens && !__bus.npcWallOccluded(__bus.walkX, __bus.walkZ, rec.x, rec.z);
    if (dist > __bus.NPC_AWAY && !clearView) continue;
    __bus.offerTopFigure(top, (clearView ? 16 : 0) - dist, d2, i, clearView);
  }
  if (want) {
    let spawned = 0, offSpawned = 0;
    for (let k = 0; k < top.n && spawned < burstCap; k++) {
      if (top.vis[k]) {
        attachGang(gangFight[top.idx[k]]);
        spawned++;
      } else if (offSpawned < offCap) {
        attachGang(gangFight[top.idx[k]]);
        spawned++;
        offSpawned++;
      }
    }
  }
  // Separation. Push overlapping fighters apart so they do not clip.
  const minGap = 0.72;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < gangFight.length; i++) {
      const a = gangFight[i];
      if (!a.fig) continue;
      for (let j = i + 1; j < gangFight.length; j++) {
        const b = gangFight[j];
        if (!b.fig) continue;
        let dx = b.x - a.x, dz = b.z - a.z;
        let dist = Math.hypot(dx, dz);
        if (dist >= minGap) continue;
        if (dist < 1e-4) { dx = 1; dz = 0; dist = 1; }
        const push = (minGap - dist) * 0.5;
        const ux = dx / dist, uz = dz / dist;
        const ca = gangClamp(a.x - ux * push, a.z - uz * push);
        const cb = gangClamp(b.x + ux * push, b.z + uz * push);
        a.x = ca.x; a.z = ca.z;
        b.x = cb.x; b.z = cb.z;
        if (a.fig) a.fig.position.set(a.x - SHEAR_K * a.z, a.y, a.z);
        if (b.fig) b.fig.position.set(b.x - SHEAR_K * b.z, b.y, b.z);
      }
    }
  }
  // The hour only gates new bodies. A bout already in the picture keeps
  // its phrase until the lens has left the fighters, so they do not freeze
  // mid-punch when three o'clock arrives.
  if (want || bout) gang.t += Math.min(0.05, Math.max(0, dt || 0));
  if (gang.leaving && !gangFight.length) gang.leaving = false;
}

// Passed out across an alley before morning. The body lies from wall to wall,
// and the path is closed until eight. The same places each night.
function sleepWear(n) {
  return __bus.wearCopy((n & 1) ? __bus.STUDIO.leung : __bus.STUDIO.choi, { gait: "walk", role: null });
}

function sleepNight() {
  const h = __bus.clockHour();
  return h < 8.5 || h >= 23.5;
}

// The void rectangle is wider than the walls you walk between. A body placed
// from that rectangle ends up in the lane. This ray is the face beside the spot.
function sleepWallHits(path, along, sign) {
  const index = sleepWallHits.index || (sleepWallHits.index = (function () {
    const list = [];
    const box = new THREE.Box3();
    const cell = 8;
    const grid = new Map();
    scene.traverse(function (o) {
      if (!o.isMesh || !o.matrixWorld || !o.visible) return;
      if (o.userData && o.userData.live) return;
      const geo = o.geometry;
      if (!geo) return;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const rad = geo.boundingSphere ? geo.boundingSphere.radius : 0;
      if (rad * o.matrixWorld.getMaxScaleOnAxis() < 0.55) return;
      if (!geo.boundingBox) geo.computeBoundingBox();
      box.copy(geo.boundingBox).applyMatrix4(o.matrixWorld);
      const rec = { mesh: o, minX: box.min.x, minY: box.min.y, minZ: box.min.z, maxX: box.max.x, maxY: box.max.y, maxZ: box.max.z };
      const id = list.length;
      list.push(rec);
      const x0 = Math.floor(rec.minX / cell), x1 = Math.floor(rec.maxX / cell);
      const z0 = Math.floor(rec.minZ / cell), z1 = Math.floor(rec.maxZ / cell);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = gx + ":" + gz;
          let bucket = grid.get(key);
          if (!bucket) grid.set(key, bucket = []);
          bucket.push(id);
        }
      }
    });
    return { list: list, grid: grid, cell: cell, mark: new Uint32Array(list.length), qid: 1, pick: [] };
  })());
  const origin = sleepWallHits.origin || (sleepWallHits.origin = new THREE.Vector3());
  const dir = sleepWallHits.dir || (sleepWallHits.dir = new THREE.Vector3());
  const nrm = sleepWallHits.nrm || (sleepWallHits.nrm = new THREE.Vector3());
  const ray = sleepWallHits.ray || (sleepWallHits.ray = new THREE.Raycaster());
  const found = [];
  const heights = [0.45, 1.15];
  for (let h = 0; h < heights.length; h++) {
    if (path.axis === "z") {
      origin.set(path.c, __bus.GROUND_Y + heights[h], path.a + along);
      dir.set(sign, 0, 0);
    } else {
      origin.set(path.a + along, __bus.GROUND_Y + heights[h], path.c);
      dir.set(0, 0, sign);
    }
    const reach = 2.6;
    const cell = index.cell;
    let x0, x1, z0, z1;
    if (path.axis === "z") {
      const far = origin.x + sign * reach;
      x0 = Math.floor(Math.min(origin.x, far) / cell);
      x1 = Math.floor(Math.max(origin.x, far) / cell);
      z0 = Math.floor((origin.z - 0.6) / cell);
      z1 = Math.floor((origin.z + 0.6) / cell);
    } else {
      const far = origin.z + sign * reach;
      z0 = Math.floor(Math.min(origin.z, far) / cell);
      z1 = Math.floor(Math.max(origin.z, far) / cell);
      x0 = Math.floor((origin.x - 0.6) / cell);
      x1 = Math.floor((origin.x + 0.6) / cell);
    }
    const qid = ++index.qid;
    const pick = index.pick;
    pick.length = 0;
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = index.grid.get(gx + ":" + gz);
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const id = bucket[bi];
          if (index.mark[id] === qid) continue;
          index.mark[id] = qid;
          const rec = index.list[id];
          if (rec.maxY < origin.y - 0.3 || rec.minY > origin.y + 0.3) continue;
          pick.push(rec.mesh);
        }
      }
    }
    ray.set(origin, dir);
    ray.far = reach;
    const hits = ray.intersectObjects(pick, false);
    for (let i = 0; i < hits.length && i < 6; i++) {
      const hit = hits[i];
      if (!hit.face) continue;
      nrm.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      if (Math.abs(nrm.y) > 0.55) continue;
      if (nrm.dot(dir) > -0.35) continue;
      found.push(hit.distance);
    }
  }
  found.sort(function (a, b) { return a - b; });
  return found;
}

function sleepWall(path, along, sign) {
  const samples = [-0.5, 0.05, 0.55];
  const sets = [];
  for (let i = 0; i < samples.length; i++) {
    const at = along + samples[i];
    if (at < 1.2 || at > path.b - path.a - 1.2) return null;
    const hits = sleepWallHits(path, at, sign);
    if (!hits.length) return null;
    sets.push(hits);
  }
  // Poles and cages break the first hit. A real face shows up at the same
  // distance on the head, the hip and the feet, so take the nearest of those.
  const seed = sets[0];
  for (let i = 0; i < seed.length; i++) {
    const d = seed[i];
    if (d < 0.75 || d > 2.5) continue;
    let acc = d, ok = true;
    for (let s = 1; s < sets.length; s++) {
      let best = null;
      const row = sets[s];
      for (let k = 0; k < row.length; k++) {
        if (best == null || Math.abs(row[k] - d) < Math.abs(best - d)) best = row[k];
      }
      if (best == null || Math.abs(best - d) > 0.32) { ok = false; break; }
      acc += best;
    }
    if (!ok) continue;
    const mean = acc / sets.length;
    // A pole or a shutter between the lane and that face would run through the body.
    let through = false;
    for (let s = 0; s < sets.length && !through; s++) {
      const row = sets[s];
      for (let k = 0; k < row.length; k++) {
        if (row[k] < mean - 0.2 && row[k] > mean - 0.72) through = true;
      }
    }
    if (!through) return mean;
  }
  return null;
}

function sleepFrame(path, along, span) {
  const length = path.b - path.a;
  const at = Math.max(1.5, Math.min(length - 1.5, along));
  // Midway between the two faces, so the body crosses the walking line.
  const mid = (span.right - span.left) * 0.5;
  let x, z, yaw;
  if (path.axis === "z") {
    x = path.c + mid;
    z = path.a + at;
    yaw = Math.PI / 2;
  } else {
    z = path.c + mid;
    x = path.a + at;
    yaw = 0;
  }
  if (!path.world) {
    const az = __bus.streetAz(x, z);
    const use = az == null ? __bus.anchorNear(x, z) : az;
    if (use != null) x += SHEAR_K * use;
  }
  return {
    path: path, along: at, axis: path.axis, thick: path.thick, c: path.c,
    x: x, z: z, yaw: yaw, mid: mid,
    wallLeft: span.left, wallRight: span.right,
    blockCross: Math.max(0.45, (span.left + span.right) * 0.5 - 0.05),
    halfAlong: 0.42, halfCross: Math.max(0.45, (span.left + span.right) * 0.5 - 0.05),
    wall: mid >= 0 ? 1 : -1,
    fig: null, rig: null
  };
}

function sleepSpan(path, along) {
  const left = sleepWall(path, along, -1);
  const right = sleepWall(path, along, 1);
  if (left == null || right == null) return null;
  const width = left + right;
  // A lane a body can lie across. A wide street stays open.
  if (width < 0.95 || width > 2.2) return null;
  return { left: left, right: right, width: width };
}

function gatherSleepSpots() {
  const spots = [];
  const paths = [];
  for (let i = 0; i < __bus.streetPaths.length; i++) {
    const p = __bus.streetPaths[i];
    if (p.world || p.b - p.a < 8 || p.thick < 1.35) continue;
    paths.push(p);
  }
  for (let i = 0; i < paths.length && spots.length < 7; i++) {
    const path = paths[i];
    const span = path.b - path.a;
    let placed = false;
    for (let along = span * 0.22; along < span * 0.82 && !placed; along += 4.2) {
      const gap = sleepSpan(path, along);
      if (!gap) continue;
      const spot = sleepFrame(path, along, gap);
      if (!spot) continue;
      if (__bus.walkBlocked(spot.x, spot.z, { pad: 0.02, bodies: false })) continue;
      let clash = false;
      for (let s = 0; s < spots.length; s++) {
        if (Math.hypot(spots[s].x - spot.x, spots[s].z - spot.z) < 8) clash = true;
      }
      if (clash) continue;
      spot.wear = sleepWear(spots.length);
      spot.phase = spots.length * 1.7;
      spots.push(spot);
      placed = true;
    }
  }
  return spots;
}

function ensureLay(fig, rec) {
  if (rec.lay) return rec.lay;
  const roll = new THREE.Group();
  const pitch = new THREE.Group();
  const kids = fig.children.slice();
  for (let i = 0; i < kids.length; i++) pitch.add(kids[i]);
  roll.add(pitch);
  fig.add(roll);
  rec.lay = { roll: roll, pitch: pitch };
  return rec.lay;
}

function poseSleep(fig, rec, now) {
  if (fig.studio) {
    fig.rotation.set(0, rec.yaw || 0, 0);
    fig.studio.asleep = 1;
    __bus.updateCharacterAnimation(fig, "drunk_sleep", rec.phase || 0, 0.016);
    __bus.flushFigure(fig);
    return;
  }
  const rig = rec.rig;
  const lay = ensureLay(fig, rec);
  const breath = Math.sin(now * 0.62 + rec.phase) * 0.018;
  const twitch = Math.pow(Math.max(0, Math.sin(now * 0.27 + rec.phase)), 26);
  const stir = twitch * 0.2;
  // Pitch and roll live on their own pivots. One euler on the figure
  // turned the spine diagonal and left the legs across the lane.
  fig.rotation.set(0, rec.yaw, 0);
  lay.pitch.rotation.set(Math.PI / 2, 0, 0);
  lay.roll.rotation.set(0, 0, -1.35 * rec.wall);
  rig.hip.position.set(0, 0.58 + breath * 0.4, 0);
  rig.hip.rotation.set(0.1 + breath, stir * 0.3, 0);
  const thighL = -1.05, thighR = -1.12;
  const kneeL = 1.9 + stir, kneeR = 1.82 + stir * 0.4;
  rig.legL.pivot.rotation.set(thighL, 0, 0);
  rig.legR.pivot.rotation.set(thighR, 0, 0);
  rig.legL.knee.rotation.set(kneeL, 0, 0);
  rig.legR.knee.rotation.set(kneeR, 0, 0);
  rig.legL.ankle.rotation.x = -(thighL + kneeL);
  rig.legR.ankle.rotation.x = -(thighR + kneeR);
  __bus.poseToward(rig.armL, -1.55 + stir * 0.15, -0.2, -1.7, 0.12, 1);
  __bus.poseToward(rig.armR, -0.7, 0.22, -1.45 - stir * 0.1, -0.16, 1);
  rig.head.rotation.set(-0.3 + breath * 1.4, 0.1 * rec.wall + stir * 0.2, 0.06 * rec.wall);
  rig.torso.rotation.set(0.06 + breath * 1.2, 0, stir * 0.15);
  __bus.flushFigure(fig);
}

function seatSleep(fig, rec) {
  poseSleep(fig, rec, rec.phase);
  fig.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fig);
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  fig.position.x += (rec.x - SHEAR_K * rec.z) - cx;
  fig.position.z += rec.z - cz;
  fig.position.y += (__bus.GROUND_Y + 0.01) - box.min.y;
  fig.updateMatrixWorld(true);
  let fit = new THREE.Box3().setFromObject(fig);
  if (rec.axis === "z") {
    rec.halfAlong = Math.max(0.38, (fit.max.z - fit.min.z) * 0.5 + 0.06);
    rec.halfCross = Math.max(rec.blockCross || 0.45, (fit.max.x - fit.min.x) * 0.5 + 0.04);
    rec.x = (fit.min.x + fit.max.x) * 0.5 + SHEAR_K * rec.z;
    rec.z = (fit.min.z + fit.max.z) * 0.5;
  } else {
    rec.halfAlong = Math.max(0.38, (fit.max.x - fit.min.x) * 0.5 + 0.06);
    rec.halfCross = Math.max(rec.blockCross || 0.45, (fit.max.z - fit.min.z) * 0.5 + 0.04);
    rec.x = (fit.min.x + fit.max.x) * 0.5 + SHEAR_K * rec.z;
    rec.z = (fit.min.z + fit.max.z) * 0.5;
  }
}

function attachSleep(rec) {
  if (rec.fig) return;
  const fig = __bus.makeCitizen(Object.assign({ asleep: true }, rec.wear));
  if (fig.studio) {
    fig.studio.showProps = false;
    if (fig.studio.leftProp) fig.studio.leftProp.visible = false;
    if (fig.studio.rightProp) fig.studio.rightProp.visible = false;
  }
  rec.rig = fig.userData.rig;
  rec.fig = fig;
  rec.sleep = true;
  fig.userData = rec;
  fig.position.set(rec.x - SHEAR_K * rec.z, __bus.GROUND_Y, rec.z);
  for (let i = 0; i < fig.children.length; i++) {
    const ch = fig.children[i];
    if (ch.isMesh && ch.position.y < 0.05) ch.visible = false;
  }
  __bus.wakeFigure(fig);
  __bus.city.add(fig);
  seatSleep(fig, rec);
  __bus.renderWetReflection.figs = null;
}

function dropSleep(rec) {
  const fig = rec.fig;
  if (!fig) return;
  rec.fig = null;
  rec.rig = null;
  rec.lay = null;
  __bus.disposeOwned(fig);
  __bus.renderWetReflection.figs = null;
}

function dropSleepMeshes() {
  if (!alleySleep) return;
  for (let i = 0; i < alleySleep.length; i++) dropSleep(alleySleep[i]);
}

function stepAlleySleep(now) {
  const onStreet = __bus.walkMode && !__bus.roofStay && camera.position.y < 14;
  const want = onStreet && sleepNight();
  if (!alleySleep) {
    if (!want) return;
    alleySleep = gatherSleepSpots();
  }
  __bus.refreshFigureView();
  const top = __bus.resetTopFigures(stepAlleySleep.top || (stepAlleySleep.top = __bus.makeTopFigureBuffer()));
  const offCap = pace.tier === 0 ? 1 : 2;
  const burstCap = pace.tier === 0 ? 3 : 5;
  const py = __bus.GROUND_Y + 0.45;
  for (let i = 0; i < alleySleep.length; i++) {
    const rec = alleySleep[i];
    const dx = rec.x - __bus.walkX;
    const dz = rec.z - __bus.walkZ;
    const d2 = dx * dx + dz * dz;
    const dist = Math.sqrt(d2);
    const held = onStreet && dist <= __bus.NPC_HOLD_REACH && __bus.figureRemember(rec, rec.x, py, rec.z);
    if (rec.fig) {
      if (!onStreet || ((!want || dist > __bus.NPC_AWAY + 1.5) && !held)) dropSleep(rec);
      else poseSleep(rec.fig, rec, now);
      continue;
    }
    if (!want || dist > __bus.NPC_VIEW_REACH) continue;
    const inLens = __bus.figureSpawnInView(rec.x, py, rec.z, dist);
    if (dist > __bus.NPC_AWAY && !inLens) continue;
    const clearView = inLens && !__bus.npcWallOccluded(__bus.walkX, __bus.walkZ, rec.x, rec.z);
    if (dist > __bus.NPC_AWAY && !clearView) continue;
    __bus.offerTopFigure(top, (clearView ? 16 : 0) - dist, d2, i, clearView);
  }
  let spawned = 0, offSpawned = 0;
  for (let k = 0; k < top.n && spawned < burstCap; k++) {
    if (top.vis[k]) {
      attachSleep(alleySleep[top.idx[k]]);
      spawned++;
    } else if (offSpawned < offCap) {
      attachSleep(alleySleep[top.idx[k]]);
      spawned++;
      offSpawned++;
    }
  }
}

// Ah Fai and Siu Keung ride the two roadsters in traffic (seatCycleRiders) with
// ground-feather fade, rain slowdown, and road headlamp/taillight pools.
function dropHeatMeshes() {
  let any = false;
  for (let i = 0; i < alleyHeat.length; i++) {
    const rec = alleyHeat[i];
    if (!rec.fig) continue;
    const fig = rec.fig;
    rec.fig = null;
    rec.rig = null;
    __bus.disposeOwned(fig);
    any = true;
  }
  if (any) __bus.renderWetReflection.figs = null;
}

// Children on the roofs, from the Kai Tak years: the roof was the playground
// from 1 pm until 6 pm. Several roofs at once. A group plays, chases, or
// stops for the eastbound pass. The pose is written from scratch each frame:
// the old idle pose kept adding to the neck and, while they were still
// crouched, to the hips, so a child spun and rose off the tar. Nobody sits.
// There is no chair up here.
function roofKidsOut() {
  const hour = __bus.clockHour();
  // 13/24 does not land on 13 in binary, so 1:00 pm needs a little slack; kids head indoors during rain.
  return hour + 1e-4 >= 13 && hour < 18 && __bus.wxNow.rain <= 0.35;
}

function roofBoxClear(group, x, z, pad) {
  if (x < group.minX || x > group.maxX || z < group.minZ || z > group.maxZ) return false;
  const boxes = group.boxes;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return false;
  }
  return true;
}

function roofPick(group) {
  const pad = 0.30;
  for (let n = 0; n < 16; n++) {
    const x = group.minX + group.rand() * (group.maxX - group.minX);
    const z = group.minZ + group.rand() * (group.maxZ - group.minZ);
    if (roofBoxClear(group, x, z, pad)) return { x: x, z: z };
  }
  // Deterministic 5x5 grid scan so a cluttered roof never falls back to spawning inside a central stairhead/tank.
  for (let ix = 0; ix < 5; ix++) {
    for (let iz = 0; iz < 5; iz++) {
      const x = group.minX + (group.maxX - group.minX) * (ix / 4);
      const z = group.minZ + (group.maxZ - group.minZ) * (iz / 4);
      if (roofBoxClear(group, x, z, 0.24)) return { x: x, z: z };
    }
  }
  return null;
}

function roofClamp(group, home) {
  const boxes = group.boxes;
  const rad = 0.24;
  for (let pass = 0; pass < 2; pass++) {
    if (home.x < group.minX) home.x = group.minX;
    if (home.x > group.maxX) home.x = group.maxX;
    if (home.z < group.minZ) home.z = group.minZ;
    if (home.z > group.maxZ) home.z = group.maxZ;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const cx = Math.max(b.x0, Math.min(home.x, b.x1));
      const cz = Math.max(b.z0, Math.min(home.z, b.z1));
      const dx = home.x - cx, dz = home.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < rad * rad) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          home.x = cx + (dx / d) * rad;
          home.z = cz + (dz / d) * rad;
        } else {
          // Point is strictly inside the box: push out along the shallowest face.
          const penL = Math.abs(home.x - b.x0), penR = Math.abs(b.x1 - home.x);
          const penN = Math.abs(home.z - b.z0), penS = Math.abs(b.z1 - home.z);
          const m = Math.min(penL, penR, penN, penS);
          if (m === penL) home.x = b.x0 - rad;
          else if (m === penR) home.x = b.x1 + rad;
          else if (m === penN) home.z = b.z0 - rad;
          else home.z = b.z1 + rad;
        }
      }
    }
  }
  if (home.x < group.minX) home.x = group.minX;
  if (home.x > group.maxX) home.x = group.maxX;
  if (home.z < group.minZ) home.z = group.minZ;
  if (home.z > group.maxZ) home.z = group.maxZ;
}

function roofSteer(group, home, fig, tx, tz, speed, dt) {
  let dx = tx - home.x, dz = tz - home.z;
  let dist = Math.hypot(dx, dz);
  if (dist < 0.001) { dx = 1; dz = 0; dist = 1; }
  dx /= dist;
  dz /= dist;
  // Smooth repulsion from nearest point on each exact rectangular roof obstacle.
  const boxes = group.boxes;
  const reach = 0.54;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const cx = Math.max(b.x0, Math.min(home.x, b.x1));
    const cz = Math.max(b.z0, Math.min(home.z, b.z1));
    const rx = home.x - cx, rz = home.z - cz;
    const od = Math.hypot(rx, rz);
    if (od < reach && od > 0.001) {
      const push = (reach - od) / reach;
      dx += (rx / od) * push * 1.8;
      dz += (rz / od) * push * 1.8;
    }
  }
  // Sibling separation so rooftop kids don't stack on top of one another.
  for (let i = 0; i < group.kids.length; i++) {
    const other = group.kids[i];
    if (other === fig) continue;
    const oh = other.userData.roof;
    const rx = home.x - oh.x, rz = home.z - oh.z;
    const od = Math.hypot(rx, rz);
    if (od < 0.65 && od > 0.001) {
      const push = (0.65 - od) / 0.65;
      dx += (rx / od) * push * 1.35;
      dz += (rz / od) * push * 1.35;
    }
  }
  // Yield space around the player and any rooftop delivery receiver on the same deck.
  if (__bus.roofStay && __bus.roofStay.deck === group.deck) {
    const px = home.x - __bus.walkX, pz = home.z - __bus.walkZ;
    const pd = Math.hypot(px, pz);
    if (pd < 0.95 && pd > 0.001) {
      const push = (0.95 - pd) / 0.95;
      dx += (px / pd) * push * 1.9;
      dz += (pz / pd) * push * 1.9;
    }
  }
  const jobs = __bus.run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (!j.roof || __bus.roofJobDeck(j) !== group.deck) continue;
    if (j.state !== "carried" && j.state !== "dropped") continue;
    const rx = home.x - j.x, rz = home.z - j.z;
    const rd = Math.hypot(rx, rz);
    if (rd < 0.85 && rd > 0.001) {
      const push = (0.85 - rd) / 0.85;
      dx += (rx / rd) * push * 1.5;
      dz += (rz / rd) * push * 1.5;
    }
  }
  const edge = 0.4;
  if (home.x < group.minX + edge) dx += 1.1;
  if (home.x > group.maxX - edge) dx -= 1.1;
  if (home.z < group.minZ + edge) dz += 1.1;
  if (home.z > group.maxZ - edge) dz -= 1.1;
  const len = Math.hypot(dx, dz) || 1;
  home.x += dx / len * speed * dt;
  home.z += dz / len * speed * dt;
  roofClamp(group, home);
  return Math.atan2(dx, dz);
}

function clearRoofVisit() {
  for (let i = roofVisit.length - 1; i >= 0; i--) {
    const fig = roofVisit[i];
    const at = roofKids.indexOf(fig);
    if (at >= 0) roofKids.splice(at, 1);
    if (fig.parent) fig.parent.remove(fig);
    __bus.disposeOwned(fig);
  }
  roofVisit.length = 0;
}

function spawnRoofVisit(opt) {
  const target = (opt && opt.deck) ? opt : __bus.roofStay;
  if (!target) {
    clearRoofVisit();
    return;
  }
  const out = roofKidsOut();
  if (!out) {
    if (__bus.roofStay) __bus.roofStay.kidsOut = false;
    clearRoofVisit();
    return;
  }
  const hiddenOnly = !!(opt && opt.hiddenOnly);
  if (hiddenOnly) __bus.refreshFigureView();
  else {
    clearRoofVisit();
    if (__bus.roofStay) __bus.roofStay.kidsOut = true;
  }
  const n = 2 + ((Math.random() * 3) | 0);
  const x0 = target.x0, x1 = target.x1, z0 = target.z0, z1 = target.z1;
  if (!(x1 - x0 > 1.2) || !(z1 - z0 > 1.2)) return;
  const deckY = target.y;
  const blocks = target.blocks || [];
  const boxes = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.x == null || b.z == null) continue;
    const xA = b.x2 != null ? Math.min(b.x, b.x2) : b.x - 0.35;
    const xB = b.x2 != null ? Math.max(b.x, b.x2) : b.x + 0.35;
    const zA = b.z2 != null ? Math.min(b.z, b.z2) : b.z - 0.35;
    const zB = b.z2 != null ? Math.max(b.z, b.z2) : b.z + 0.35;
    boxes.push({ x0: xA, x1: xB, z0: zA, z1: zB });
  }
  const group = {
    deck: target.deck,
    minX: x0, maxX: x1, minZ: z0, maxZ: z1,
    boxes: boxes, kids: [], mode: "play", until: 0, it: 0, tagAt: 0,
    rand: mulberry32((x0 * 13 + z0 * 17 + deckY) | 0)
  };
  const door = target.door;
  const hasLand = opt && opt.landX != null && opt.landZ != null;
  let clearedHidden = false;
  for (let i = 0; i < n; i++) {
    let spot = null;
    const tries = hiddenOnly ? 16 : 8;
    for (let t = 0; t < tries; t++) {
      const cand = roofPick(group);
      if (!cand) break;
      if (door && Math.hypot(cand.x - door.upX, cand.z - door.upZ) < 1.3 && (hiddenOnly || t < tries - 1)) continue;
      if (hasLand && Math.hypot(cand.x - opt.landX, cand.z - opt.landZ) < 1.5 && t < tries - 1) continue;
      if (hiddenOnly && __bus.figureViewGap(cand.x, deckY + 0.75, cand.z, 1.35) >= -0.25) continue;
      spot = cand;
      break;
    }
    if (!spot) {
      if (hiddenOnly) continue;
      spot = roofPick(group);
      if (!spot) break;
    }
    if (hiddenOnly && !clearedHidden) {
      clearRoofVisit();
      clearedHidden = true;
    }
    const key = __bus.STUDIO_KIDS[(Math.random() * __bus.STUDIO_KIDS.length) | 0];
    const spec = __bus.wearCopy(__bus.STUDIO[key], { gait: "walk" });
    const fig = __bus.makeCitizen(spec);
    const home = { x: spot.x, z: spot.z, y: deckY, group: group, goalX: spot.x, goalZ: spot.z, pauseUntil: 0 };
    roofClamp(group, home);
    fig.userData.roof = home;
    fig.userData.offset = i * 0.85;
    const playStyle = spec.play === "sit" ? "wave" : (spec.play || (i % 2 ? "wave" : "work"));
    fig.userData.play = playStyle;
    fig.position.set(home.x, home.y, home.z);
    __bus.wakeFigure(fig);
    __bus.vfx.add(fig);
    roofKids.push(fig);
    roofVisit.push(fig);
    group.kids.push(fig);
  }
  if (hiddenOnly && clearedHidden && __bus.roofStay) __bus.roofStay.kidsOut = true;
}

function stepRoofVisit(now) {
  if (!roofVisit.length || !__bus.roofStay) return;
  if (stepRoofVisit.prev == null) stepRoofVisit.prev = now;
  const dt = Math.min(0.05, Math.max(0, now - stepRoofVisit.prev));
  stepRoofVisit.prev = now;
  const group = roofVisit[0].userData.roof.group;
  if (now >= group.until) {
    const roll = group.rand();
    group.mode = roll < 0.52 ? "chase" : "play";
    group.until = now + 7 + group.rand() * 6;
    if (group.mode === "chase") group.it = (group.rand() * group.kids.length) | 0;
    if (group.mode === "play") {
      for (let k = 0; k < group.kids.length; k++) {
        const goal = roofPick(group);
        const home = group.kids[k].userData.roof;
        if (goal) { home.goalX = goal.x; home.goalZ = goal.z; }
        home.pauseUntil = 0;
      }
    }
  }
  for (let i = 0; i < roofVisit.length; i++) {
    const fig = roofVisit[i];
    const home = fig.userData.roof;
    const ud = fig.userData;
    const wasX = home.x, wasZ = home.z;
    let yaw = fig.rotation.y;
    let moving = 0.7;
    if (group.mode === "chase" && group.kids.length > 1) {
      const it = group.kids[group.it] || fig;
      const quarry = it.userData.roof;
      if (fig === it) {
        let best = null, bestD = 1e9, bestI = 0;
        for (let k = 0; k < group.kids.length; k++) {
          if (group.kids[k] === fig) continue;
          const other = group.kids[k].userData.roof;
          const d = Math.hypot(other.x - home.x, other.z - home.z);
          if (d < bestD) { bestD = d; best = other; bestI = k; }
        }
        if (best && bestD < 0.55 && now > group.tagAt) {
          group.it = bestI;
          group.tagAt = now + 1.4;
        }
        yaw = roofSteer(group, home, fig, best ? best.x : group.minX, best ? best.z : group.minZ, 1.2, dt);
        moving = 1;
      } else {
        const awayX = home.x - quarry.x, awayZ = home.z - quarry.z;
        const ad = Math.hypot(awayX, awayZ) || 1;
        yaw = roofSteer(group, home, fig, home.x + awayX / ad * 1.5, home.z + awayZ / ad * 1.5, 1.15, dt);
        moving = 1;
      }
    } else if (home.pauseUntil && now < home.pauseUntil) {
      // Natural idle/wave pause between strolls so rooftop work_stand, fight, and wave_stand clips play.
      moving = 0;
      const lookPlayer = __bus.roofStay && __bus.roofStay.deck === group.deck && Math.hypot(__bus.walkX - home.x, __bus.walkZ - home.z) < 6;
      if (lookPlayer) yaw = Math.atan2(__bus.walkX - home.x, __bus.walkZ - home.z);
    } else {
      if (Math.hypot(home.goalX - home.x, home.goalZ - home.z) < 0.42) {
        const goal = roofPick(group);
        if (goal) { home.goalX = goal.x; home.goalZ = goal.z; }
        home.pauseUntil = now + 1.8 + group.rand() * 2.4;
        moving = 0;
      } else {
        yaw = roofSteer(group, home, fig, home.goalX, home.goalZ, 0.7, dt);
        moving = 0.7;
      }
    }
    roofClamp(group, home);
    if (moving > 0 && Math.hypot(home.x - wasX, home.z - wasZ) < 0.012) {
      home.stuck = (home.stuck || 0) + 1;
      if (home.stuck > 18) {
        const goal = roofPick(group);
        if (goal) { home.goalX = goal.x; home.goalZ = goal.z; }
        home.stuck = 0;
        if (group.mode === "chase") group.mode = "play";
      }
    } else home.stuck = 0;
    fig.position.set(home.x, home.y, home.z);
    const dy = Math.atan2(Math.sin(yaw - fig.rotation.y), Math.cos(yaw - fig.rotation.y));
    fig.rotation.y += dy * Math.min(1, dt * 7);
    ud.roofMoving = moving;
    __bus.wakeFigure(fig);
  }
}

function stepRoofKids(now) {
  if (!__bus.roofStay) {
    if (roofVisit.length) clearRoofVisit();
    return;
  }
  if (__bus.runPaused() || __bus.run.sheet) {
    stepRoofVisit.prev = now;
    return;
  }
  const out = roofKidsOut();
  if (__bus.roofStay.kidsOut !== out) {
    if (out) {
      spawnRoofVisit({ hiddenOnly: true });
    } else {
      __bus.refreshFigureView();
      let seen = false;
      for (let i = 0; i < roofVisit.length; i++) {
        const fig = roofVisit[i];
        const home = fig && fig.userData && fig.userData.roof;
        if (home && __bus.figureRemember(fig.userData, home.x, home.y + 0.75, home.z)) {
          seen = true;
          break;
        }
      }
      if (!seen) {
        __bus.roofStay.kidsOut = false;
        if (roofVisit.length) clearRoofVisit();
      }
    }
  }
  if (roofVisit.length) stepRoofVisit(now);
  return;
}

    this.context.expose({
      stepHeatCorner: { get: () => stepHeatCorner, enumerable: true, configurable: true },
      stepAlleyHeat: { get: () => stepAlleyHeat, enumerable: true, configurable: true },
      stepGangFight: { get: () => stepGangFight, enumerable: true, configurable: true },
      stepAlleySleep: { get: () => stepAlleySleep, enumerable: true, configurable: true },
      dropSleepMeshes: { get: () => dropSleepMeshes, enumerable: true, configurable: true },
      dropHeatMeshes: { get: () => dropHeatMeshes, enumerable: true, configurable: true },
      roofKidsOut: { get: () => roofKidsOut, enumerable: true, configurable: true },
      clearRoofVisit: { get: () => clearRoofVisit, enumerable: true, configurable: true },
      spawnRoofVisit: { get: () => spawnRoofVisit, enumerable: true, configurable: true },
      stepRoofVisit: { get: () => stepRoofVisit, enumerable: true, configurable: true },
      stepRoofKids: { get: () => stepRoofKids, enumerable: true, configurable: true },
      alleyHeat: { get: () => alleyHeat, set: (v) => { alleyHeat = v; }, enumerable: true, configurable: true },
      heat: { get: () => heat, set: (v) => { heat = v; }, enumerable: true, configurable: true },
      gangFight: { get: () => gangFight, set: (v) => { gangFight = v; }, enumerable: true, configurable: true },
      gang: { get: () => gang, set: (v) => { gang = v; }, enumerable: true, configurable: true },
      alleySleep: { get: () => alleySleep, set: (v) => { alleySleep = v; }, enumerable: true, configurable: true },
      roofKids: { get: () => roofKids, set: (v) => { roofKids = v; }, enumerable: true, configurable: true },
      roofVisit: { get: () => roofVisit, set: (v) => { roofVisit = v; }, enumerable: true, configurable: true },
      dropHeatOne: { get: () => dropHeatOne, enumerable: true, configurable: true },
      heatBuildGraph: { get: () => heatBuildGraph, enumerable: true, configurable: true },
      heatConsiderTurn: { get: () => heatConsiderTurn, enumerable: true, configurable: true },
      dropGangOne: { get: () => dropGangOne, enumerable: true, configurable: true },
      sleepNight: { get: () => sleepNight, enumerable: true, configurable: true }
    });
    this._api = {
      stepHeatCorner,
      stepAlleyHeat,
      stepGangFight,
      stepAlleySleep,
      dropSleepMeshes,
      dropHeatMeshes,
      roofKidsOut,
      clearRoofVisit,
      spawnRoofVisit,
      stepRoofVisit,
      stepRoofKids
    };
    Object.defineProperties(this, {
      alleyHeat: { get: () => alleyHeat, set: (v) => { alleyHeat = v; }, enumerable: true, configurable: true },
      heat: { get: () => heat, set: (v) => { heat = v; }, enumerable: true, configurable: true },
      gangFight: { get: () => gangFight, set: (v) => { gangFight = v; }, enumerable: true, configurable: true },
      gang: { get: () => gang, set: (v) => { gang = v; }, enumerable: true, configurable: true },
      alleySleep: { get: () => alleySleep, set: (v) => { alleySleep = v; }, enumerable: true, configurable: true },
      roofKids: { get: () => roofKids, set: (v) => { roofKids = v; }, enumerable: true, configurable: true },
      roofVisit: { get: () => roofVisit, set: (v) => { roofVisit = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
alleySleep = null;
      },
      // Stage 1
      () => {
// A short scuffle and a chase in the next alley, some nights between
// midnight and four. Separate from the residents, so the late crowd
// does not send two of them home. They stay on the lane and take a
// corner where two alleys actually meet. Once the chase is over they
// are dropped together, and only after the last of them has left the lens.
alleyHeat = [];
heat = { phase: "quiet", nights: 0, prev: null, rolled: false, decided: false, want: false, t: 0, spot: null, leaving: false };
HEAT_BEAT = {
  run: [
    { t: 0, act: "smoke" },
    { t: 1.35, act: "gaze" },
    { t: 2.15, act: "talk" },
    { t: 3.45, act: "point" },
    { t: 4.7, act: "smoke" }
  ],
  shove: [
    { t: 0, act: "talk" },
    { t: 1.15, act: "point" },
    { t: 2.4, act: "talk" },
    { t: 3.45, act: "stoop" },
    { t: 4.6, act: "point" }
  ],
  follow: [
    { t: 0, act: "point" },
    { t: 1.6, act: "talk" },
    { t: 3.1, act: "point" },
    { t: 4.45, act: "talk" }
  ]
};
// A fight on the street in front of 天后廟, from one until three. The
// number is fixed for the night, between five and eight. The bodies are
// a separate cast from the alley chase. They are built only fully off the
// lens, two a frame, and only while someone is on the street nearby. After
// three, or once the street is left, a body that is still in the picture
// keeps going until the lens has left it.
GANG_WEAR = [__bus.STUDIO.fei, __bus.STUDIO.wah, __bus.STUDIO.wai, __bus.STUDIO.hung, __bus.STUDIO.lung, __bus.STUDIO.fei, __bus.STUDIO.wah, __bus.STUDIO.wai];
// The hall door is at z 25.42 and the iron gate at z 26.47. The open court
// in front of 天后廟 runs south of that gate to about z 29.7. Pairs stand
// in that court at their own angle and their own count, not on two lines.
GANG_PLAZAS = [
  { x0: 124.25, x1: 128.75, z0: 27.45, z1: 29.50 }, // Tin Hau Temple court
  { x0: 93.80,  x1: 100.20, z0: 85.10, z1: 86.70 }, // Yamen gatehouse south plaza
  { x0: 135.80, x1: 141.20, z0: 92.80, z1: 95.80 }  // Kwong Ming St / Lung Chun Ave junction
];
GANG_X0 = 124.25, GANG_X1 = 128.75;
GANG_Z0 = 27.45, GANG_Z1 = 29.5;
gangFight = [];
gang = { nights: 0, prev: null, rolled: false, count: 0, leaving: false, t: 0, plaza: GANG_PLAZAS[0] };;
      },
      // Stage 2
      () => {
roofKids = [];
roofVisit = [];
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  stepHeatCorner(...args) {
    if (!this._initialized) this.init();
    return this._api.stepHeatCorner(...args);
  }

  stepAlleyHeat(...args) {
    if (!this._initialized) this.init();
    return this._api.stepAlleyHeat(...args);
  }

  stepGangFight(...args) {
    if (!this._initialized) this.init();
    return this._api.stepGangFight(...args);
  }

  stepAlleySleep(...args) {
    if (!this._initialized) this.init();
    return this._api.stepAlleySleep(...args);
  }

  dropSleepMeshes(...args) {
    if (!this._initialized) this.init();
    return this._api.dropSleepMeshes(...args);
  }

  dropHeatMeshes(...args) {
    if (!this._initialized) this.init();
    return this._api.dropHeatMeshes(...args);
  }

  roofKidsOut(...args) {
    if (!this._initialized) this.init();
    return this._api.roofKidsOut(...args);
  }

  clearRoofVisit(...args) {
    if (!this._initialized) this.init();
    return this._api.clearRoofVisit(...args);
  }

  spawnRoofVisit(...args) {
    if (!this._initialized) this.init();
    return this._api.spawnRoofVisit(...args);
  }

  stepRoofVisit(...args) {
    if (!this._initialized) this.init();
    return this._api.stepRoofVisit(...args);
  }

  stepRoofKids(...args) {
    if (!this._initialized) this.init();
    return this._api.stepRoofKids(...args);
  }
}
