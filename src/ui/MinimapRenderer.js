// 920x576 dual-canvas (architectural base + fog-of-war) radar minimap with batched punch compositing, rooftop bridge overlay, and directional job aims.

import { SITE_W, SITE_D } from "../config/CityConstants.js";
import { ColorUtils } from "../config/ColorUtils.js";
export class MinimapRenderer {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerUi("minimap", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    if (!this.context.config || !this.context.config.gameplay || !this.context.config.gameplay.delivery || !this.context.config.gameplay.delivery.minimap) {
      throw new Error("MinimapRenderer requires CityContext.config.gameplay.delivery.minimap (data/gameplay/delivery.json)");
    }
    const mmCfg = this.context.config.gameplay.delivery.minimap;
    const mmPal = mmCfg.palette;
    const mmRgba = (hex, alpha) => {
      const [r, g, b] = ColorUtils.toRgbTuple(hex);
      return `rgba(${r},${g},${b},${alpha})`;
    };
    const roofActiveFillCss = mmRgba(mmPal.roofActiveFill, 0.88);
    const roofClusterFillCss = mmRgba(mmPal.roofClusterFill, 0.78);
    const roofClusterStrokeCss = mmRgba(mmPal.roofBridge, 0.45);
    const roofBlockFillCss = mmRgba(mmPal.roofBlockFill, 0.72);
    const roofBlockStrokeCss = mmRgba(mmPal.roofBlockStroke, 0.65);
    const roofDoorClusterCss = mmRgba(mmPal.roofDoor, 0.72);
    const roofDimCss = mmRgba(mmPal.bg, 0.45);
    const compassBgCss = mmRgba(mmPal.bg, 0.88);
    let miniMap;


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
  view.width = mmCfg.canvasSize;
  view.height = mmCfg.canvasSize;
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
  miniMap.fogCtx.fillStyle = mmPal.bg;
  miniMap.fogCtx.fillRect(0, 0, bw, bh);
  miniMap.cols = Math.ceil((miniMap.x1 - miniMap.x0) / miniMap.cell);
  miniMap.rows = Math.ceil((miniMap.z1 - miniMap.z0) / miniMap.cell);
  miniMap.seen = new Uint8Array(miniMap.cols * miniMap.rows);
  const c = miniMap.base.getContext("2d");
  c.fillStyle = mmPal.outerGround;
  c.fillRect(0, 0, bw, bh);
  const origin = miniMapPx(0, 0);
  const far = miniMapPx(SITE_W, SITE_D);
  c.fillStyle = mmPal.lotPlate;
  c.fillRect(origin.x, origin.y, far.x - origin.x, far.y - origin.y);
  c.fillStyle = mmPal.massFill;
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
  g.fillStyle = mmPal.bg;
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
        g.fillStyle = mmPal.bg;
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
  const face = __bus.run.riderFace == null ? __bus.walkYaw + Math.PI : __bus.run.riderFace;
  return face - Math.PI;
}

function miniMapReset() {
  if (!miniMap.fogCtx || !miniMap.fog) return;
  miniMap.fogCtx.globalCompositeOperation = "source-over";
  miniMap.fogCtx.fillStyle = mmPal.bg;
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
  if (!__bus.roofStay || !__bus.roofStay.deck) return;
  const cluster = __bus.roofStay.deck.cluster;
  const yaw = miniMapYaw();
  ctx.save();
  ctx.beginPath();
  ctx.rect(4, 4, miniMap.view.width - 8, miniMap.view.height - 8);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(yaw);
  for (let i = 0; i < __bus.roofDecks.length; i++) {
    const d = __bus.roofDecks[i];
    if (d !== __bus.roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const rx = (d.x - __bus.walkX) * pxPerM;
    const rz = (d.z - __bus.walkZ) * pxPerM;
    const rw = d.w * pxPerM;
    const rd = d.d * pxPerM;
    ctx.fillStyle = d === __bus.roofStay.deck ? roofActiveFillCss : roofClusterFillCss;
    ctx.fillRect(rx, rz, rw, rd);
    ctx.strokeStyle = d === __bus.roofStay.deck ? mmPal.roofBridge : roofClusterStrokeCss;
    ctx.lineWidth = d === __bus.roofStay.deck ? 2 : 1.5;
    ctx.strokeRect(rx, rz, rw, rd);
  }
  // Draw rooftop obstacles (stairheads, water tanks, sheds, ducts) so blocked lanes read clearly.
  ctx.fillStyle = roofBlockFillCss;
  ctx.strokeStyle = roofBlockStrokeCss;
  ctx.lineWidth = 1;
  for (let i = 0; i < __bus.roofDecks.length; i++) {
    const d = __bus.roofDecks[i];
    if (d !== __bus.roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const blks = d.blocks || [];
    for (let k = 0; k < blks.length; k++) {
      const b = blks[k];
      if (b.r > 0) {
        const cx = (b.cx - __bus.walkX) * pxPerM;
        const cz = (b.cz - __bus.walkZ) * pxPerM;
        const cr = Math.max(1.5, b.r * pxPerM);
        ctx.beginPath();
        ctx.arc(cx, cz, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const bx = (b.x - __bus.walkX) * pxPerM;
        const bz = (b.z - __bus.walkZ) * pxPerM;
        const bw = Math.max(2, (b.x2 - b.x) * pxPerM);
        const bd = Math.max(2, (b.z2 - b.z) * pxPerM);
        ctx.fillRect(bx, bz, bw, bd);
        ctx.strokeRect(bx, bz, bw, bd);
      }
    }
  }
  // Draw linked rooftop planks/bridges.
  ctx.strokeStyle = mmPal.roofBridge;
  ctx.lineWidth = 3;
  for (let i = 0; i < __bus.roofDecks.length; i++) {
    const d = __bus.roofDecks[i];
    if (d !== __bus.roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const links = d.links || [];
    for (let k = 0; k < links.length; k++) {
      const lk = links[k];
      const mid = (lk.span0 + lk.span1) * 0.5;
      const sx = ((lk.axis === "x" ? lk.edge : mid) - __bus.walkX) * pxPerM;
      const sz = ((lk.axis === "x" ? mid : lk.edge) - __bus.walkZ) * pxPerM;
      const tx = (lk.landX - __bus.walkX) * pxPerM;
      const tz = (lk.landZ - __bus.walkZ) * pxPerM;
      ctx.beginPath();
      ctx.moveTo(sx, sz);
      ctx.lineTo(tx, tz);
      ctx.stroke();
    }
  }
  // Draw stairhead exit doorway markers across the cluster so exits stay visible on multi-deck roofs.
  for (let i = 0; i < __bus.roofDecks.length; i++) {
    const d = __bus.roofDecks[i];
    if (d !== __bus.roofStay.deck && (cluster < 0 || d.cluster !== cluster)) continue;
    const doors = d.doors || [];
    for (let k = 0; k < doors.length; k++) {
      const dr = doors[k];
      if (!dr || !dr.live) continue;
      const ex = (dr.upX - __bus.walkX) * pxPerM;
      const ez = (dr.upZ - __bus.walkZ) * pxPerM;
      ctx.fillStyle = d === __bus.roofStay.deck ? mmPal.roofDoor : roofDoorClusterCss;
      ctx.strokeStyle = mmPal.bg;
      ctx.lineWidth = 1.5;
      ctx.fillRect(ex - 4.5, ez - 4.5, 9, 9);
      ctx.strokeRect(ex - 4.5, ez - 4.5, 9, 9);
      ctx.fillStyle = mmPal.bg;
      ctx.fillRect(ex - 1.5, ez - 1.5, 3, 3);
    }
  }
  ctx.restore();
}

function miniMapAims(ctx, pxPerM, cx, cy) {
  if (__bus.run.sheet || !__bus.run.jobs) return;
  const now = performance.now() * 0.001;
  const w = miniMap.view.width, h = miniMap.view.height;
  const pad = 16;
  const limX = w / 2 - pad, limY = h / 2 - pad;
  const yaw = miniMapYaw();
  const c = Math.cos(yaw), s = Math.sin(yaw);
  function writeMapPt(out, x, z) {
    const wx = (x - __bus.walkX) * pxPerM;
    const wz = (z - __bus.walkZ) * pxPerM;
    out.x = cx + wx * c - wz * s;
    out.y = cy + wx * s + wz * c;
    return out;
  }
  const tmpPt = miniMap.tmpPt || (miniMap.tmpPt = { x: 0, y: 0 });
  // When hands are free on street level, draw available pickup slips (green/yellow/red diamonds & edge pips).
  if (!__bus.runCarrying() && !__bus.roofStay) {
    const slipList = __bus.runSlipShops();
    for (let i = 0; i < slipList.length; i++) {
      const sh = slipList[i];
      if (!__bus.runSlipLive(sh)) continue;
      const mp = writeMapPt(tmpPt, sh.x, sh.z);
      const dx = mp.x - cx, dy = mp.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) continue;
      const cls = sh.slip.class || "green";
      const col = cls === "red" ? mmPal.red : cls === "yellow" ? mmPal.yellow : mmPal.green;
      ctx.fillStyle = col;
      ctx.strokeStyle = mmPal.pipStroke;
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
  for (let i = 0; i < __bus.run.jobs.length; i++) {
    const j = __bus.run.jobs[i];
    if (j.state !== "carried" && j.state !== "dropped") continue;
    const pts = __bus.runJobRoute(j);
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
    const hue = __bus.runFareHue(j, now);
    const color = hue === "hot" ? mmPal.red : hue === "warm" ? mmPal.yellow : mmPal.green;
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
  if (!view || !__bus.walkMode) return;
  view.hidden = false;
  if ((typeof __bus.runPaused === "function" && __bus.runPaused()) || (typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet)) return;
  if (!__bus.roofStay && (miniMap.lastX == null || Math.hypot(__bus.walkX - miniMap.lastX, __bus.walkZ - miniMap.lastZ) > 0.45)) {
    miniMapVisit(__bus.walkX, __bus.walkZ);
  }
  const nowSec = performance.now() * 0.001;
  if (miniMap.nextDrawAt && nowSec < miniMap.nextDrawAt) return;
  const deckId = __bus.roofStay ? (__bus.roofStay.deck ? __bus.roofDecks.indexOf(__bus.roofStay.deck) : 1) : -1;
  const carrying = (typeof __bus.runCarrying === "function" && __bus.runCarrying()) ? 1 : 0;
  let sig = __bus.lang + "|" + Math.round(__bus.walkX * 20) + "|" + Math.round(__bus.walkZ * 20) + "|" + Math.round(miniMapYaw() * 200) + "|" + deckId + "|" + carrying + "|" + (miniMap.fogGen || 0);
  const jobs = (typeof __bus.run !== "undefined" && __bus.run && __bus.run.jobs) ? __bus.run.jobs : [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state === "carried" || j.state === "dropped") {
      const pts = __bus.runJobRoute(j);
      const tail = pts && pts.length ? pts[pts.length - 1] : null;
      sig += "|" + j.id + j.state + __bus.runFareHue(j, nowSec) + ":" + (pts ? pts.length : 0) + (tail ? ("," + Math.round(tail.x * 5) + "," + Math.round(tail.z * 5)) : "");
    }
  }
  const activeSlips = (typeof __bus.runSlipShops === "function") ? __bus.runSlipShops() : [];
  for (let i = 0; i < activeSlips.length; i++) {
    const sh = activeSlips[i];
    if (__bus.runSlipLive(sh)) sig += ";" + sh.post + (sh.slip.class || "g");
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
  const x0 = __bus.walkX - srcMeters / 2;
  const z0 = __bus.walkZ - srcMeters / 2;
  const sx = (x0 - miniMap.x0) * miniMap.ppm;
  const sy = (z0 - miniMap.z0) * miniMap.ppm;
  const sw = srcMeters * miniMap.ppm;
  const dw = srcMeters * pxPerM;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = mmPal.bg;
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
  if (__bus.roofStay) {
    ctx.fillStyle = roofDimCss;
    ctx.fillRect(0, 0, view.width, view.height);
    miniMapRoofOverlay(ctx, pxPerM, cx, cy);
  }
  miniMapAims(ctx, pxPerM, cx, cy);
  ctx.strokeStyle = mmPal.player;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - 4.2 * pxPerM);
  ctx.stroke();
  ctx.fillStyle = mmPal.player;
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
  ctx.fillStyle = compassBgCss;
  ctx.strokeStyle = mmPal.compassStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(nx, ny, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = mmPal.compassText;
  ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", nx, ny + 0.5);
  // Rooftop elevation pill at bottom-left of minimap when on a rooftop cluster.
  if (__bus.roofStay) {
    const rTag = typeof __bus.runText === "function" ? __bus.runText("roof") : "ROOF";
    ctx.font = "700 13px 'PingFang HK', 'Heiti TC', sans-serif";
    const tw = Math.ceil(ctx.measureText(rTag).width);
    const bw = tw + 12, bh = 20;
    const bx = 6, by = view.height - bh - 6;
    ctx.fillStyle = mmPal.roofBridge;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = mmPal.pipStroke;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rTag, bx + bw * 0.5, by + bh * 0.5 + 0.5);
  }
  ctx.restore();
}

    this.context.expose({
      miniMapPx: { get: () => miniMapPx, enumerable: true, configurable: true },
      miniMapEls: { get: () => miniMapEls, enumerable: true, configurable: true },
      miniMapPunch: { get: () => miniMapPunch, enumerable: true, configurable: true },
      miniMapVisit: { get: () => miniMapVisit, enumerable: true, configurable: true },
      miniMapStamp: { get: () => miniMapStamp, enumerable: true, configurable: true },
      miniMapYaw: { get: () => miniMapYaw, enumerable: true, configurable: true },
      miniMapReset: { get: () => miniMapReset, enumerable: true, configurable: true },
      miniMapClipExit: { get: () => miniMapClipExit, enumerable: true, configurable: true },
      miniMapRoofOverlay: { get: () => miniMapRoofOverlay, enumerable: true, configurable: true },
      miniMapAims: { get: () => miniMapAims, enumerable: true, configurable: true },
      miniMapDraw: { get: () => miniMapDraw, enumerable: true, configurable: true },
      miniMap: { get: () => miniMap, set: (v) => { miniMap = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      miniMapPx,
      miniMapEls,
      miniMapPunch,
      miniMapVisit,
      miniMapStamp,
      miniMapYaw,
      miniMapReset,
      miniMapClipExit,
      miniMapRoofOverlay,
      miniMapAims,
      miniMapDraw
    };
    Object.defineProperties(this, {
      miniMap: { get: () => miniMap, set: (v) => { miniMap = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
// The map sits at the top right, under the settings gear. The mark points
// straight up, and the streets turn with the way the runner is facing.
// Looking around does not turn the map. A cell stays dark until the runner
// has stood within sight of it, and that stays for the session. Parcel marks
// draw over the fog.
miniMap = {
  x0: -mmCfg.marginX,
  z0: -mmCfg.marginNorthZ,
  x1: SITE_W + mmCfg.marginX,
  z1: SITE_D + mmCfg.marginSouthZ,
  ppm: mmCfg.ppm,
  cell: mmCfg.cell,
  reach: mmCfg.reach,
  span: mmCfg.span,
  lastX: null,
  lastZ: null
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

  miniMapPx(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapPx(...args);
  }

  miniMapEls(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapEls(...args);
  }

  miniMapPunch(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapPunch(...args);
  }

  miniMapVisit(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapVisit(...args);
  }

  miniMapStamp(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapStamp(...args);
  }

  miniMapYaw(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapYaw(...args);
  }

  miniMapReset(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapReset(...args);
  }

  miniMapClipExit(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapClipExit(...args);
  }

  miniMapRoofOverlay(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapRoofOverlay(...args);
  }

  miniMapAims(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapAims(...args);
  }

  miniMapDraw(...args) {
    if (!this._initialized) this.init();
    return this._api.miniMapDraw(...args);
  }
}
