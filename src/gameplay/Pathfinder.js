// Dual-layer A* navigation solver: 0.5m street navgrid (with incremental baking) and 0.35m rooftop cluster A* router with per-frame route caching.

export class Pathfinder {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerGameplay("pathfinder", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    if (!this.context.config || !this.context.config.gameplay || !this.context.config.gameplay.delivery) {
      throw new Error("Pathfinder requires CityContext.config.gameplay.delivery");
    }
    const navCfg = this.context.config.gameplay.delivery.nav;
    let runNav;


// Cached 0.35 m intra-deck walkable grid for obstacle-aware rooftop pathfinding & flood-fill reachability.
function roofDeckNav(deck) {
  if (!deck) return null;
  if (deck._nav) return deck._nav;
  const step = navCfg.roof.step;
  const x0 = deck.x + __bus.ROOF_EDGE, x1 = deck.x + deck.w - __bus.ROOF_EDGE;
  const z0 = deck.z + __bus.ROOF_EDGE, z1 = deck.z + deck.d - __bus.ROOF_EDGE;
  if (x1 - x0 < navCfg.roof.minSpan || z1 - z0 < navCfg.roof.minSpan) return null;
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
      if (__bus.roofDeckSpotClear(deck, wx, wz)) g[iz * w + ix] = 1;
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
        if (!__bus.runRoofSight(x, z, cx, cz, nav.deck)) continue;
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
  if (__bus.runRoofSight(sx, sz, tx, tz, deck)) {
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
  while (heapIdx.length && pops++ < navCfg.roof.maxPops) {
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
    for (let b = Math.min(raw.length - 1, a + navCfg.roof.stringPullWindow); b > a + 1; b--) {
      if (__bus.runRoofSight(raw[a].x, raw[a].z, raw[b].x, raw[b].z, deck)) { best = b; break; }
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
  const opts = { pad: __bus.WALK_R, bodies: false, clutter: false, sleepers: false };
  const endRow = rowBudget > 0 ? Math.min(H, runNav.bakeRow + rowBudget) : H;
  for (let iz = runNav.bakeRow; iz < endRow; iz++) {
    const wz = runNav.z0 + (iz + 0.5) * step;
    const rowOff = iz * W;
    for (let ix = 0; ix < W; ix++) {
      const wx = runNav.x0 + (ix + 0.5) * step;
      if (__bus.walkInside(wx, wz) && !__bus.walkBlocked(wx, wz, opts)) g[rowOff + ix] = 1;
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
    if (__bus.runShopSight(x, z, cx, cz, __bus.WALK_R, true)) return iz0 * W + ix0;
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
        if (!__bus.runShopSight(x, z, cx, cz, __bus.WALK_R, true)) continue;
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
  if (__bus.runShopSight(sx, sz, tx, tz, __bus.WALK_R, true)) {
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
  const popCap = maxPops > 0 ? maxPops : navCfg.street.maxPops;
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
    for (let b = Math.min(raw.length - 1, a + navCfg.street.stringPullWindow); b > a + 1; b--) {
      if (__bus.runShopSight(raw[a].x, raw[a].z, raw[b].x, raw[b].z, __bus.WALK_R, true)) { best = b; break; }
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

function runJobRoute(job) {
  const fId = (typeof __bus.tick === "function" && __bus.tick.frame) ? __bus.tick.frame : 0;
  if (fId > 0 && job._fRouteFrame === fId && job._fRouteX === __bus.walkX && job._fRouteZ === __bus.walkZ && job._fRouteRoof === __bus.roofStay && job._fRouteState === job.state && job._fRoutePts) {
    return job._fRoutePts;
  }
  const goal = __bus.runRawGoal(job);
  let outPts;
  if (__bus.roofStay) {
    const fromDeck = __bus.roofStay.deck;
    const toDeck = goal.deck || fromDeck;
    const rr = job._roofRoute;
    const needRoof = !rr || !rr.pts || rr.pts.length < 2
      || rr.fromDeck !== fromDeck || rr.toDeck !== toDeck
      || Math.hypot(rr.gx - goal.x, rr.gz - goal.z) > 0.35
      || Math.hypot(rr.sx - __bus.walkX, rr.sz - __bus.walkZ) > 0.9;
    if (needRoof) {
      job._roofRoute = {
        fromDeck: fromDeck, toDeck: toDeck,
        sx: __bus.walkX, sz: __bus.walkZ, gx: goal.x, gz: goal.z,
        pts: runRoofClusterRoute(fromDeck, toDeck, __bus.walkX, __bus.walkZ, goal.x, goal.z)
      };
    }
    outPts = job._roofRoute.pts;
  } else if (!goal.ground) {
    outPts = [{ x: __bus.walkX, z: __bus.walkZ }, { x: goal.x, z: goal.z }];
  } else {
    const r = job._route;
    const moveLim = (r && r.failed) ? 5.5 : 1.8;
    const need = !r || !r.pts || r.pts.length < 2
      || Math.hypot(r.gx - goal.x, r.gz - goal.z) > 0.6
      || Math.hypot(r.sx - __bus.walkX, r.sz - __bus.walkZ) > moveLim;
    if (need) {
      const solved = runFindPath(__bus.walkX, __bus.walkZ, goal.x, goal.z);
      job._route = {
        sx: __bus.walkX, sz: __bus.walkZ, gx: goal.x, gz: goal.z,
        failed: !solved,
        pts: solved ? solved.pts : [{ x: __bus.walkX, z: __bus.walkZ }, { x: goal.x, z: goal.z }]
      };
    }
    outPts = job._route.pts;
  }
  if (fId > 0) {
    job._fRouteFrame = fId;
    job._fRouteX = __bus.walkX;
    job._fRouteZ = __bus.walkZ;
    job._fRouteRoof = __bus.roofStay;
    job._fRouteState = job.state;
    job._fRoutePts = outPts;
  }
  return outPts;
}

function runClosestRouteSeg(pts) {
  const fId = (typeof __bus.tick === "function" && __bus.tick.frame) ? __bus.tick.frame : 0;
  if (fId > 0 && pts._segFrame === fId && pts._segX === __bus.walkX && pts._segZ === __bus.walkZ) return pts._seg;
  let bestSeg = 0, bestD2 = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i].x, az = pts[i].z;
    const bx = pts[i + 1].x, bz = pts[i + 1].z;
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((__bus.walkX - ax) * dx + (__bus.walkZ - az) * dz) / l2)) : 0;
    const px = ax + dx * t - __bus.walkX, pz = az + dz * t - __bus.walkZ;
    const d2 = px * px + pz * pz;
    if (d2 < bestD2) { bestD2 = d2; bestSeg = i; }
  }
  if (fId > 0) {
    pts._segFrame = fId;
    pts._segX = __bus.walkX;
    pts._segZ = __bus.walkZ;
    pts._seg = bestSeg;
  }
  return bestSeg;
}

function runRouteDist(pts) {
  if (!pts || pts.length < 2) return 0;
  const bestSeg = runClosestRouteSeg(pts);
  let dist = Math.hypot(pts[bestSeg + 1].x - __bus.walkX, pts[bestSeg + 1].z - __bus.walkZ);
  for (let i = bestSeg + 1; i < pts.length - 1; i++) {
    dist += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  }
  return dist;
}

    this.context.expose({
      roofDeckNav: { get: () => roofDeckNav, enumerable: true, configurable: true },
      roofDeckSnapCell: { get: () => roofDeckSnapCell, enumerable: true, configurable: true },
      roofDeckPath: { get: () => roofDeckPath, enumerable: true, configurable: true },
      roofDeckReachable: { get: () => roofDeckReachable, enumerable: true, configurable: true },
      runWarmNavGrid: { get: () => runWarmNavGrid, enumerable: true, configurable: true },
      runEnsureNavGrid: { get: () => runEnsureNavGrid, enumerable: true, configurable: true },
      runSnapNavCell: { get: () => runSnapNavCell, enumerable: true, configurable: true },
      runFindPath: { get: () => runFindPath, enumerable: true, configurable: true },
      runRoofClusterRoute: { get: () => runRoofClusterRoute, enumerable: true, configurable: true },
      runJobRoute: { get: () => runJobRoute, enumerable: true, configurable: true },
      runClosestRouteSeg: { get: () => runClosestRouteSeg, enumerable: true, configurable: true },
      runRouteDist: { get: () => runRouteDist, enumerable: true, configurable: true },
      runNav: { get: () => runNav, set: (v) => { runNav = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      roofDeckNav,
      roofDeckSnapCell,
      roofDeckPath,
      roofDeckReachable,
      runWarmNavGrid,
      runEnsureNavGrid,
      runSnapNavCell,
      runFindPath,
      runRoofClusterRoute,
      runJobRoute,
      runClosestRouteSeg,
      runRouteDist
    };
    Object.defineProperties(this, {
      runNav: { get: () => runNav, set: (v) => { runNav = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
// Lazy 0.5 m walkable alley navigation grid + 8-connected A* pathfinder with string-pulling
// so narrow 1.0–1.4 m alleys stay connected and HUD arrows, minimap routes, and timers follow real alleys.
const st = navCfg.street;
runNav = {
  x0: st.x0, z0: st.z0, step: st.step, w: st.w, h: st.h,
  grid: null, gScore: null, parent: null, stamp: null, runId: 0,
  heapIdx: [], heapF: []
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

  roofDeckNav(...args) {
    if (!this._initialized) this.init();
    return this._api.roofDeckNav(...args);
  }

  roofDeckSnapCell(...args) {
    if (!this._initialized) this.init();
    return this._api.roofDeckSnapCell(...args);
  }

  roofDeckPath(...args) {
    if (!this._initialized) this.init();
    return this._api.roofDeckPath(...args);
  }

  roofDeckReachable(...args) {
    if (!this._initialized) this.init();
    return this._api.roofDeckReachable(...args);
  }

  runWarmNavGrid(...args) {
    if (!this._initialized) this.init();
    return this._api.runWarmNavGrid(...args);
  }

  runEnsureNavGrid(...args) {
    if (!this._initialized) this.init();
    return this._api.runEnsureNavGrid(...args);
  }

  runSnapNavCell(...args) {
    if (!this._initialized) this.init();
    return this._api.runSnapNavCell(...args);
  }

  runFindPath(...args) {
    if (!this._initialized) this.init();
    return this._api.runFindPath(...args);
  }

  runRoofClusterRoute(...args) {
    if (!this._initialized) this.init();
    return this._api.runRoofClusterRoute(...args);
  }

  runJobRoute(...args) {
    if (!this._initialized) this.init();
    return this._api.runJobRoute(...args);
  }

  runClosestRouteSeg(...args) {
    if (!this._initialized) this.init();
    return this._api.runClosestRouteSeg(...args);
  }

  runRouteDist(...args) {
    if (!this._initialized) this.init();
    return this._api.runRouteDist(...args);
  }
}
