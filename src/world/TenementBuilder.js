// Procedural Kowloon Walled City tenement blocks, Qing halls/temples, alley infrastructure, rooftop clutter, balcony cages, and lit windows.

import { SITE_W, SITE_D, FLOOR_H, MAX_F, ROOF_H, CAP_Y, SHEAR_K, PRNG } from "../config/CityConstants.js";
export class TenementBuilder {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerWorld("tenements", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const mulberry32 = PRNG.mulberry32;
    const rnd = () => this.context.prng.next();
    const tier = this.context.device.tier;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const texCompileOwn = this.context.shaderPatcher.texCompileOwn;
    let GROUND_W, GROUND_D, earthMap, ground, capGroup, capSlab, capEdge, halfW;
    let halfD, postMat, labelGroup, labelSprites, widthGroup, widthMat, beam, city;
    let pickables, massCount, entranceTaken, TEMPLE_X, TEMPLE_Z, TEMPLE_W, TEMPLE_D, court;
    let FOOT_LOTS, FOOT_STREETS, VOIDS, MAINS, ZONES, GAP, clutterStats, TV_YAW;
    let instColorMatMap, instColorVariantSet, alleyFlyerGeo, alleyFlyerMats, CITY_EDGE, slitNets, outerSignLights, brick;
    let yamenStone, doorRed, woodMat, darkHole, censerMat, lanternMat, YAMEN_AZ, TEMPLE_AZ;
    let squareAnchor, cityAdd, bridgeMat, bridgeSpans, stone, gate, path, lamps;
    let lampBulbs, fittingWalls, fitRay, fitOrigin, fitDir, fitBack, streetLamps, hemi;
    let laundry, laundryWire, winHosts, winSeen, OPEN_YC, sharedAcMat, sharedGrilleMat, sharedGrilleMats;
    let sharedBambooMat, sharedClothColors, scaffoldFaces, winPos, winUv, winAz, winRGB, winPhase;
    let winMood, WIN_LIGHT_CELL, winLightGrid, winLightId, glassQ, rainQ, frameQ, acQ;
    let grilleQ, yawOf, dayPlane, paneBins, frameMat, WIN_CELL, winChunkMap, winPaneCount;
    let winChunks, winMat, windows;


// Fog is stored at the vertices. A coarse quad creases along its diagonal,
// which reads as a broken floor. Cells stay small near the city, where the
// camera is, and widen only once the fog has already flattened the colour.
function groundAxis(half) {
  const bands = [[400, 12], [1400, 28], [2800, 56], [half, 140]];
  const pos = [0];
  let x = 0;
  for (let b = 0; b < bands.length; b++) {
    const end = Math.min(half, bands[b][0]);
    const step = bands[b][1];
    while (x + step < end - 1e-3) { x += step; pos.push(+x.toFixed(3)); }
    if (pos[pos.length - 1] < end - 1e-3) pos.push(end);
    x = end;
  }
  const axis = [];
  for (let i = pos.length - 1; i >= 1; i--) axis.push(-pos[i]);
  axis.push(0);
  for (let i = 1; i < pos.length; i++) axis.push(pos[i]);
  return axis;
}

function groundGeometry(width, depth) {
  const xs = groundAxis(width / 2);
  const ys = groundAxis(depth / 2);
  const nx = xs.length, ny = ys.length;
  const positions = new Float32Array(nx * ny * 3);
  const uvs = new Float32Array(nx * ny * 2);
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const i = iy * nx + ix;
      positions[i * 3] = xs[ix];
      positions[i * 3 + 1] = ys[iy];
      uvs[i * 2] = (xs[ix] + width / 2) / width;
      uvs[i * 2 + 1] = (ys[iy] + depth / 2) / depth;
    }
  }
  const indices = [];
  for (let iy = 0; iy < ny - 1; iy++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iy * nx + ix;
      // Winding faces +Z, which is up after the ground is laid flat.
      indices.push(a, a + 1, a + nx, a + 1, a + nx + 1, a + nx);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function paintLabel(sprite, text) {
  const c = document.createElement("canvas");
  c.width = 640; c.height = 128;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 640, 128);
  g.fillStyle = "rgba(12,14,18,0.72)";
  g.fillRect(8, 28, 624, 72);
  g.strokeStyle = "rgba(255,74,56,0.45)";
  g.strokeRect(8.5, 28.5, 623, 71);
  g.font = "26px Palatino, 'Songti TC', serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  // Cream tube, the same hue as the chrome marks: a light core, then a wider warm bloom.
  [["rgba(232,206,160,0.95)", 16, "#e8ceb0"], ["#f3efe6", 8, "#f3efe6"], ["#f3efe6", 3, "#f3efe6"], ["#fffaf2", 1, "#f3efe6"]].forEach(([shadow, blur, fill]) => {
    g.shadowColor = shadow;
    g.shadowBlur = blur;
    g.shadowOffsetX = 0;
    g.shadowOffsetY = 0;
    g.fillStyle = fill;
    g.fillText(text, 320, 64);
  });
  g.shadowBlur = 0;
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  if (sprite.material.map) sprite.material.map.dispose();
  sprite.material.map = tex;
  sprite.material.needsUpdate = true;
}

function label(key, x, y, z) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  s.position.set(x, y, z);
  s.scale.set(22, 4.4, 1);
  s.userData.key = key;
  labelGroup.add(s);
  labelSprites.push(s);
}

function cageFace(x, z, w, d) {
  const cx = x + w / 2, cz = z + d / 2;
  let best = null, bestD = 1e9;
  for (const v of VOIDS) {
    if (v.court || v.notch) continue;
    const qx = Math.max(v.x, Math.min(cx, v.x2));
    const qz = Math.max(v.z, Math.min(cz, v.z2));
    const dist = Math.hypot(cx - qx, cz - qz);
    if (dist < bestD) { bestD = dist; best = { dx: qx - cx, dz: qz - cz }; }
  }
  if (!best || bestD > 5) return null;
  if (Math.abs(best.dx) > Math.abs(best.dz)) return best.dx < 0 ? "w" : "e";
  return best.dz < 0 ? "n" : "s";
}

function streetAz(px, pz) {
  const ix = Math.floor(px / __bus.ANCHOR_CELL);
  const iz = Math.floor(pz / __bus.ANCHOR_CELL);
  const hits = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const bucket = __bus.anchorGrid[(ix + dx) + "," + (iz + dz)];
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const m = bucket[i];
        const ox = px < m.x ? m.x - px : px > m.x2 ? px - m.x2 : 0;
        const oz = pz < m.z ? m.z - pz : pz > m.z2 ? pz - m.z2 : 0;
        const dist = Math.hypot(ox, oz);
        if (dist <= 2.6) hits.push({ az: m.az, d: dist });
      }
    }
  }
  if (!hits.length) {
    const near = __bus.anchorNear(px, pz);
    return near == null ? pz : near;
  }
  let nearest = hits[0].d;
  for (let i = 1; i < hits.length; i++) if (hits[i].d < nearest) nearest = hits[i].d;
  const limit = nearest + 0.45;
  let sum = 0, n = 0;
  for (let i = 0; i < hits.length; i++) {
    if (hits[i].d > limit) continue;
    sum += hits[i].az;
    n++;
  }
  return sum / n;
}

function squareMatrix(m, az) {
  const e = m.elements;
  const k = SHEAR_K;
  e[0] -= k * e[2];
  e[4] -= k * e[6];
  e[8] -= k * e[10];
  if (az != null) e[12] += k * (az - e[14]);
}

function applySquare(obj, snap) {
  obj.updateMatrix();
  let az = obj.userData && obj.userData.squareZ;
  if (az == null && snap) {
    az = obj.userData && obj.userData.street
      ? streetAz(obj.position.x, obj.position.z)
      : __bus.anchorNear(obj.position.x, obj.position.z);
  }
  squareMatrix(obj.matrix, az == null ? null : az);
  obj.matrixAutoUpdate = false;
}

function pinSquare(obj) {
  if (!obj.userData) obj.userData = {};
  const az = __bus.anchorNear(obj.position.x, obj.position.z);
  obj.userData.squareZ = az == null ? obj.position.z : az;
}


// A tenement is a stack of floor shells, not one box. Open faces step back
// behind the spandrels that sit on the lot line, so the cage stays outside
// the wall and a party wall does not cross into the neighbour.
function lotRoll(x, z, salt) {
  let n = Math.imul((Math.floor(x * 10) ^ Math.imul(salt, 17)) + 1, 374761393);
  n = Math.imul(n ^ Math.imul(Math.floor(z * 10) + 1, 668265263), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Each open shop takes a notch out of the ground shell, measured from the
// already inset face. A door stays in the recess. The notch is written back
// onto the bay so the room lining stops short of the remaining concrete.
function shopRoomCuts(x, z, w, d, facePlans, openFaces) {
  const open = {};
  (openFaces || []).forEach(f => { open[f] = true; });
  const inset = f => open[f] ? 0.48 : 0.035;
  const opp = { n: "s", s: "n", e: "w", w: "e" };
  const cuts = [];
  facePlans.forEach(fp => {
    const face = fp.face;
    const spanDepth = (face === "n" || face === "s") ? d : w;
    const crossSpan = (face === "n" || face === "s") ? w : d;
    const shell = spanDepth - inset(face) - inset(opp[face]);
    const hasPerp = (face === "n" || face === "s") ? (open.e || open.w) : (open.n || open.s);
    const oppOpen = !!open[opp[face]];
    // Keep full 1.55 m walk-in rooms on deep lots; balance opposite open faces so neither face starves the other.
    const wantRoom = (spanDepth >= 6.0 && (!hasPerp || crossSpan >= 6.5)) ? 1.55 : 1.05;
    const maxPerSide = oppOpen ? Math.max(0.66, (shell - 0.46) * 0.5) : (shell - 0.50);
    let notch = Math.min(wantRoom + __bus.SHOP_SEAT, maxPerSide);
    if (notch < 0.45) notch = 0;
    fp.plans.forEach(p => {
      if (!p.bay) return;
      if (p.kind === "door" || notch <= 0) {
        // No slot yet. A 0.46 m room here was built inside the solid wall.
        p.bay.room = 0.2;
        // The household door is seated onto the wall with the shops. A short
        // slot keeps the gate and the first steps in the opening.
        if (p.kind === "door" && notch >= 0.45) {
          let doorAlong, doorWidth;
          if (face === "n" || face === "s") { doorAlong = p.bay.x - x; doorWidth = p.bay.w; }
          else { doorAlong = p.bay.z - z; doorWidth = p.bay.d; }
          let margin = 0.24;
          if (doorWidth - margin * 2 < 0.62) margin = Math.max(0.05, (doorWidth - 0.62) / 2);
          const openDoorW = Math.max(0.55, doorWidth - margin * 2);
          const mouth = Math.min(Math.max(0.80, openDoorW), 1.18);
          // Center the concrete shell cutout to match placeBay's centered doorway + 0.08 m jambs per side.
          const cutW = Math.min(doorWidth - 0.08, mouth + 0.16);
          const cutA0 = doorAlong + (doorWidth - cutW) * 0.5;
          const doorNotch = Math.min(1.05, notch);
          if (cutW >= 0.96) {
            p.bay.doorCutW = cutW;
            cuts.push({ face: face, along0: cutA0, width: cutW, notch: doorNotch, bay: p.bay });
          }
        }
        return;
      }
      let along0, width;
      if (face === "n" || face === "s") { along0 = p.bay.x - x; width = p.bay.w; }
      else { along0 = p.bay.z - z; width = p.bay.d; }
      const pad = width > 1.85 ? 0.22 : (width > 1.35 ? 0.14 : 0.08);
      const cutW = width - pad * 2;
      if (cutW < 0.4) {
        p.bay.room = 0.2;
        return;
      }
      const cut = { face: face, along0: along0 + pad, width: cutW, notch: notch, bay: p.bay, shop: true };
      p.bay.room = 0.48 + Math.max(0, notch - __bus.SHOP_SEAT) - 0.06;
      p.bay.roomW = cutW;
      cuts.push(cut);
    });
  });
  return cuts;
}

function makeFramedBlock(w, d, floors, floorH, openFaces, ox, oz, stairCut, step, shopCuts, ou, ov) {
  const open = {};
  (openFaces || []).forEach(f => { open[f] = true; });
  const h = floors * floorH;
  const shell = [];
  const frame = [];
  function box(list, x, y, z, sx, sy, sz) {
    if (sx < 0.04 || sy < 0.04 || sz < 0.04) return;
    list.push({ x: x, y: y, z: z, sx: sx, sy: sy, sz: sz });
  }
  function faceWall(face, y0, y1, along0, thick, depth, inward) {
    const sy = y1 - y0;
    const back = inward || 0;
    if (sy < 0.04 || thick < 0.04 || depth < 0.04) return;
    // East and west frames sit a centimetre inside the lot line so a shared
    // corner does not paint the same face twice.
    const bias = (face === "e" || face === "w") ? 0.012 : 0;
    if (face === "n" || face === "s") {
      const z = face === "n" ? -d / 2 + back + depth / 2 : d / 2 - back - depth / 2;
      const x = -w / 2 + along0 + thick / 2;
      box(frame, x, (y0 + y1) / 2, z, thick, sy, depth);
    } else {
      const x = face === "w" ? -w / 2 + bias + back + depth / 2 : w / 2 - bias - back - depth / 2;
      const z = -d / 2 + along0 + thick / 2;
      box(frame, x, (y0 + y1) / 2, z, depth, sy, thick);
    }
  }
  for (let f = 0; f < floors; f++) {
    const ground = f === 0;
    const inset = face => open[face] ? (ground ? 0.48 : 0.28) : 0.035;
    let nI = inset("n"), sI = inset("s"), wI = inset("w"), eI = inset("e");
    if (step && f >= step.from) {
      nI += step.n;
      sI += step.s;
      wI += step.w;
      eI += step.e;
    }
    const y0 = f * floorH + 0.055;
    const y1 = (f + 1) * floorH - 0.055;
    const sx0 = -w / 2 + wI, sx1 = w / 2 - eI;
    const sz0 = -d / 2 + nI, sz1 = d / 2 - sI;
    // The ground floor is one shell with slots cut from the original face.
    // A second bay on the same wall does not deepen the first slot.
    if (ground && sx1 - sx0 > 0.35 && sz1 - sz0 > 0.35) {
      let rects = [{ x0: sx0, x1: sx1, z0: sz0, z1: sz1 }];
      const applied = [];
      function fitNotch(face, along0, width, notch) {
        const depth = (face === "n" || face === "s") ? (sz1 - sz0) : (sx1 - sx0);
        let n = Math.min(notch, depth - 0.55);
        const opp = face === "n" ? "s" : face === "s" ? "n" : face === "w" ? "e" : "w";
        const a1 = along0 + width;
        for (let i = 0; i < applied.length; i++) {
          const e = applied[i];
          if (e.face !== opp) continue;
          if (Math.min(a1, e.a1) - Math.max(along0, e.a0) < 0.08) continue;
          n = Math.min(n, depth - e.notch - 0.5);
        }
        return n >= 0.4 ? n : 0;
      }
      function notchRects(face, along0, width, notch) {
        if (notch < 0.35 || width < 0.3) return;
        const horiz = face === "n" || face === "s";
        const a0 = horiz ? -w / 2 + along0 : -d / 2 + along0;
        const a1 = a0 + width;
        let bx0, bx1, bz0, bz1;
        if (face === "n") { bz0 = sz0; bz1 = sz0 + notch; bx0 = a0; bx1 = a1; }
        else if (face === "s") { bz0 = sz1 - notch; bz1 = sz1; bx0 = a0; bx1 = a1; }
        else if (face === "w") { bx0 = sx0; bx1 = sx0 + notch; bz0 = a0; bz1 = a1; }
        else { bx0 = sx1 - notch; bx1 = sx1; bz0 = a0; bz1 = a1; }
        const next = [];
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          const ix0 = Math.max(r.x0, bx0), ix1 = Math.min(r.x1, bx1);
          const iz0 = Math.max(r.z0, bz0), iz1 = Math.min(r.z1, bz1);
          if (ix1 - ix0 < 0.02 || iz1 - iz0 < 0.02) { next.push(r); continue; }
          if (ix0 - r.x0 >= 0.04) next.push({ x0: r.x0, x1: ix0, z0: r.z0, z1: r.z1 });
          if (r.x1 - ix1 >= 0.04) next.push({ x0: ix1, x1: r.x1, z0: r.z0, z1: r.z1 });
          if (iz0 - r.z0 >= 0.04) next.push({ x0: ix0, x1: ix1, z0: r.z0, z1: iz0 });
          if (r.z1 - iz1 >= 0.04) next.push({ x0: ix0, x1: ix1, z0: iz1, z1: r.z1 });
        }
        rects = next;
      }
      // Notches already taken, in the shell's own coordinates. A later shop
      // stops at these instead of building its room through the party wall.
      const holes = [];
      function notchRect(face, along0, width, notch) {
        const a0 = (face === "n" || face === "s") ? -w / 2 + along0 : -d / 2 + along0;
        const a1 = a0 + width;
        if (face === "n") return { x0: a0, x1: a1, z0: sz0, z1: sz0 + notch };
        if (face === "s") return { x0: a0, x1: a1, z0: sz1 - notch, z1: sz1 };
        if (face === "w") return { x0: sx0, x1: sx0 + notch, z0: a0, z1: a1 };
        return { x0: sx1 - notch, x1: sx1, z0: a0, z1: a1 };
      }
      function subtractRect(a, b) {
        const ix0 = Math.max(a.x0, b.x0), ix1 = Math.min(a.x1, b.x1);
        const iz0 = Math.max(a.z0, b.z0), iz1 = Math.min(a.z1, b.z1);
        if (ix1 - ix0 < 0.02 || iz1 - iz0 < 0.02) return [a];
        const out = [];
        if (ix0 - a.x0 >= 0.04) out.push({ x0: a.x0, x1: ix0, z0: a.z0, z1: a.z1 });
        if (a.x1 - ix1 >= 0.04) out.push({ x0: ix1, x1: a.x1, z0: a.z0, z1: a.z1 });
        if (iz0 - a.z0 >= 0.04) out.push({ x0: ix0, x1: ix1, z0: a.z0, z1: iz0 });
        if (a.z1 - iz1 >= 0.04) out.push({ x0: ix0, x1: ix1, z0: iz1, z1: a.z1 });
        return out;
      }
      function touchesMouth(face, r) {
        if (face === "n") return r.z0 <= sz0 + 0.05;
        if (face === "s") return r.z1 >= sz1 - 0.05;
        if (face === "w") return r.x0 <= sx0 + 0.05;
        return r.x1 >= sx1 - 0.05;
      }
      function measureHole(face, r) {
        if (face === "n" || face === "s") {
          return {
            along0: r.x0 + w / 2,
            width: r.x1 - r.x0,
            notch: face === "n" ? r.z1 - sz0 : sz1 - r.z0
          };
        }
        return {
          along0: r.z0 + d / 2,
          width: r.z1 - r.z0,
          notch: face === "w" ? r.x1 - sx0 : sx1 - r.x0
        };
      }
      function applyCut(cut) {
        if (!cut || !(cut.notch > 0)) return;
        const n0 = fitNotch(cut.face, cut.along0, cut.width, cut.notch);
        if (!(n0 > 0)) {
          cut.notch = 0;
          if (cut.bay) cut.bay.room = 0.2;
          return;
        }
        let parts = [notchRect(cut.face, cut.along0, cut.width, n0)];
        const shell = parts[0];
        shell.x0 = Math.max(shell.x0, sx0);
        shell.x1 = Math.min(shell.x1, sx1);
        shell.z0 = Math.max(shell.z0, sz0);
        shell.z1 = Math.min(shell.z1, sz1);
        if (shell.x1 - shell.x0 < 0.3 || shell.z1 - shell.z0 < 0.3) {
          cut.notch = 0;
          if (cut.bay) cut.bay.room = 0.2;
          return;
        }
        for (let h = 0; h < holes.length; h++) {
          const next = [];
          for (let i = 0; i < parts.length; i++) {
            const bits = subtractRect(parts[i], holes[h]);
            for (let b = 0; b < bits.length; b++) next.push(bits[b]);
          }
          parts = next;
        }
        let best = null;
        let bestA = 0;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (!touchesMouth(cut.face, p)) continue;
          const area = (p.x1 - p.x0) * (p.z1 - p.z0);
          if (area > bestA) { bestA = area; best = p; }
        }
        if (!best || bestA < 0.22) {
          cut.notch = 0;
          if (cut.bay) cut.bay.room = 0.2;
          return;
        }
        const hole = measureHole(cut.face, best);
        const minHoleW = cut.shop ? 1.24 : 0.96;
        const minHoleNotch = cut.shop ? 0.62 : 0.45;
        if (hole.width < minHoleW || hole.notch < minHoleNotch) {
          cut.notch = 0;
          if (cut.bay) cut.bay.room = 0.2;
          return;
        }
        const moved = Math.abs(hole.along0 - cut.along0) > 0.04 || hole.width < cut.width - 0.04;
        cut.along0 = hole.along0;
        cut.width = hole.width;
        cut.notch = hole.notch;
        if (cut.bay) {
          cut.bay.room = hole.notch > 0.35 ? 0.48 + Math.max(0, hole.notch - __bus.SHOP_SEAT) - 0.06 : 0.2;
          // The bay was wider than the hole left beside a neighbour. Sit the
          // shop on the hole and mark movedHole so placeBay does not subtract margins twice.
          if (moved) {
            if (cut.face === "n" || cut.face === "s") { cut.bay.x = ox + hole.along0; cut.bay.w = hole.width; }
            else { cut.bay.z = oz + hole.along0; cut.bay.d = hole.width; }
            cut.bay.span = hole.width;
            cut.bay.roomW = hole.width;
            if (cut.shop) cut.bay.movedHole = true;
            if (cut.bay.doorCutW) cut.bay.doorCutW = hole.width;
          }
        }
        notchRects(cut.face, hole.along0, hole.width, hole.notch);
        applied.push({ face: cut.face, a0: hole.along0, a1: hole.along0 + hole.width, notch: hole.notch });
        holes.push(best);
      }
      if (stairCut) applyCut(stairCut);
      const cuts = shopCuts || [];
      for (let i = 0; i < cuts.length; i++) applyCut(cuts[i]);
      // A door slot is only the lobby. The same shell closes over it, so the
      // name board sits on the wall and not on a second panel.
      if (stairCut && stairCut.capY > y0 && stairCut.notch > 0.35 && stairCut.face === "w") {
        const capY = Math.min(stairCut.capY, y1 - 0.08);
        const a0 = -d / 2 + stairCut.along0;
        box(shell, sx0 + stairCut.notch / 2, (capY + y1) / 2, a0 + stairCut.width / 2, stairCut.notch, y1 - capY, stairCut.width);
      }
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        box(shell, (r.x0 + r.x1) / 2, (y0 + y1) / 2, (r.z0 + r.z1) / 2, r.x1 - r.x0, y1 - y0, r.z1 - r.z0);
      }
    } else box(shell, (sx0 + sx1) / 2, (y0 + y1) / 2, (sz0 + sz1) / 2, sx1 - sx0, y1 - y0, sz1 - sz0);
  }
  ["n", "s", "e", "w"].forEach(face => {
    if (!open[face]) return;
    const span = (face === "n" || face === "s") ? w : d;
    let a0 = 0.05, a1 = span - 0.05;
    const prev = (face === "n" || face === "s") ? "w" : "n";
    const next = (face === "n" || face === "s") ? "e" : "s";
    if (open[prev]) a0 = 0.3;
    if (open[next]) a1 = span - 0.3;
    if (a1 - a0 < 0.45) { a0 = 0.05; a1 = span - 0.05; }
    for (let f = 1; f <= floors; f++) {
      let b0 = a0, b1 = a1, pull = 0;
      if (step && f >= step.from) {
        if (face === "n" || face === "s") {
          b0 = a0 + step.w;
          b1 = a1 - step.e;
        } else {
          b0 = a0 + step.n;
          b1 = a1 - step.s;
        }
        pull = face === "n" ? step.n : face === "s" ? step.s : face === "w" ? step.w : step.e;
        if (b1 - b0 < 0.4) continue;
      }
      const y = f * floorH;
      faceWall(face, y - 0.17, y + 0.17, b0, b1 - b0, 0.32, pull);
    }
  });
  const topIn = (step && floors - 1 >= step.from) ? step : { n: 0, s: 0, e: 0, w: 0 };
  const pH = floors > 2 ? 0.32 + lotRoll(ox || 0, oz || 0, 0xA11) * 0.58 : 0.64;
  const pT = 0.11, yP = h + pH / 2;
  const tw = Math.max(0.2, w - topIn.w - topIn.e - 0.1 - pT * 2);
  const td = Math.max(0.2, d - topIn.n - topIn.s - 0.05);
  const pcx = (topIn.w - topIn.e) / 2;
  const pcz = (topIn.n - topIn.s) / 2;
  box(frame, pcx, yP, -d / 2 + topIn.n + 0.02 + pT / 2, tw, pH, pT);
  box(frame, pcx, yP, d / 2 - topIn.s - 0.02 - pT / 2, tw, pH, pT);
  box(frame, -w / 2 + topIn.w + 0.02 + pT / 2, yP, pcz, pT, pH, td);
  box(frame, w / 2 - topIn.e - 0.02 - pT / 2, yP, pcz, pT, pH, td);
  const shellGeo = mergedBoxes(shell);
  const frameGeo = mergedBoxes(frame);
  // Plaster grain, broad enough that the repeat is not a course line.
  // The visible streaks are added later, in the wall's own metres.
  stainUVs(shellGeo, w, d, h, ou || 0, ov || 0);
  stainUVs(frameGeo, w, d, h, ou || 0, ov || 0);
  return { shell: shellGeo, frame: frameGeo };
}

function stainUVs(geo, w, d, h, ou, ov) {
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const tile = 3.4;
  const offU = ou || 0, offV = ov || 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nrm.getX(i)), nz = Math.abs(nrm.getZ(i));
    const u = nx > nz ? z : x;
    uv[i * 2] = u / tile + offU;
    uv[i * 2 + 1] = y / tile + offV;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}


// One stair per tenement, on the street face, clear of the shop bays.
// Photographs put it against a party wall. An open side street needs a
// wider margin so the slot does not enter that shop's recess.
function footprintGap(x, z, w, d, face) {
  const blocks = FOOT_LOTS;
  let best = 99;
  for (let i = 0; i < blocks.length; i++) {
    const L = blocks[i];
    if (Math.abs(L[0] - x) < 0.02 && Math.abs(L[1] - z) < 0.02) continue;
    let g, overlap;
    if (face === "n") {
      g = z - (L[1] + L[3]);
      overlap = Math.min(x + w, L[0] + L[2]) - Math.max(x, L[0]);
    } else if (face === "s") {
      g = L[1] - (z + d);
      overlap = Math.min(x + w, L[0] + L[2]) - Math.max(x, L[0]);
    } else if (face === "w") {
      g = x - (L[0] + L[2]);
      overlap = Math.min(z + d, L[1] + L[3]) - Math.max(z, L[1]);
    } else {
      g = L[0] - (x + w);
      overlap = Math.min(z + d, L[1] + L[3]) - Math.max(z, L[1]);
    }
    if (g < -0.2 || overlap < 1.2) continue;
    if (g < best) best = g;
  }
  const tx = TEMPLE_X, tz = TEMPLE_Z, tw = TEMPLE_W, td = TEMPLE_D;
  let tg, to;
  if (face === "n") { tg = z - (tz + td); to = Math.min(x + w, tx + tw) - Math.max(x, tx); }
  else if (face === "s") { tg = tz - (z + d); to = Math.min(x + w, tx + tw) - Math.max(x, tx); }
  else if (face === "w") { tg = x - (tx + tw); to = Math.min(z + d, tz + td) - Math.max(z, tz); }
  else { tg = tx - (x + w); to = Math.min(z + d, tz + td) - Math.max(z, tz); }
  if (tg >= -0.2 && to >= 1.2 && tg < best) best = tg;
  return best;
}

function stairOnRun(x, z, w, d, face, run) {
  const stairW = 1.04;
  if (!run || run.a1 - run.a0 < stairW + 0.24) return null;
  // Either end of the run can hold the stair. Take the one that is clear
  // of the wall and farther from a neighbour's gate.
  let atEnd = null;
  let along0 = 0;
  let bestGap = -1;
  const preferEnd = lotRoll(x + run.a1, z + run.a0, face.charCodeAt(0) + 41) >= 0.5;
  const ends = preferEnd ? [true, false] : [false, true];
  for (let e = 0; e < ends.length; e++) {
    const end = ends[e];
    const a0 = end ? run.a1 - stairW : run.a0;
    if (!__bus.intervalClear(x, z, w, d, face, a0, a0 + stairW, 0.26)) continue;
    const seat = __bus.bayOnFace(x, z, w, d, face, a0, a0 + stairW);
    const gap = entranceClearance(__bus.facePose(seat.x, seat.z, seat.w, seat.d, face, 0.5, 0.15, 0));
    if (gap > bestGap + 0.8 || (Math.abs(gap - bestGap) <= 0.8 && atEnd === null)) {
      bestGap = gap;
      atEnd = end;
      along0 = a0;
    }
  }
  if (atEnd === null) return null;
  const bay = __bus.bayOnFace(x, z, w, d, face, along0, along0 + stairW);
  return {
    bay: bay,
    face: face,
    atEnd: atEnd,
    // The hole can be narrowed by the shop beside it. The gate has to follow
    // that hole, or it stays a full slot drawn across the remaining wall.
    cut: { face: face, along0: along0, width: stairW, notch: 1.02 + __bus.SHOP_SEAT, bay: bay },
    variant: Math.floor(lotRoll(x, z, 0x51a1) * 3),
    along0: along0
  };
}

function entranceClearance(p) {
  let best = 99;
  for (let i = 0; i < entranceTaken.length; i++) {
    const dx = entranceTaken[i].x - p.x;
    const dz = entranceTaken[i].z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < best) best = dist;
  }
  return best;
}

function noteEntrance(p) {
  entranceTaken.push({ x: p.x, z: p.z });
}

// A second door on the same tenement becomes a shop. The mix will happily
// roll a gate for every bay, and a corner then carries two or three
// entrances within a couple of metres. One household entry is enough.
function demoteDoor(plan) {
  let shopKind = "grocery";
  let shopRng = plan.rng;
  const bx = plan.bay.x + plan.bay.w * 0.5;
  const bz = plan.bay.z + plan.bay.d * 0.5;
  for (let t = 1; t <= 6; t++) {
    const again = __bus.chooseShop(plan.zoneId, bx + t * 0.31, bz + t * 0.17, 0x0e11 + t * 97);
    if (again.kind !== "door") { shopKind = again.kind; shopRng = again.rng; break; }
  }
  plan.kind = shopKind;
  plan.rng = shopRng;
}

function settleEntrances(facePlans) {
  let best = null;
  let bestScore = -1;
  const found = [];
  for (let f = 0; f < facePlans.length; f++) {
    const fp = facePlans[f];
    for (let i = 0; i < fp.plans.length; i++) {
      const plan = fp.plans[i];
      if (plan.kind !== "door") continue;
      const atEnd = i === 0 || i === fp.plans.length - 1;
      const seat = __bus.facePose(plan.bay.x, plan.bay.z, plan.bay.w, plan.bay.d, fp.face, 0.5, 0.15, 0);
      const score = (fp.clearance || 0) + (atEnd ? 3 : 0) + Math.min(entranceClearance(seat), 8);
      found.push(plan);
      if (score > bestScore) { bestScore = score; best = plan; }
    }
  }
  for (let i = 0; i < found.length; i++) {
    if (found[i] !== best) demoteDoor(found[i]);
  }
}

function reserveBuildingStair(x, z, w, d, floors, facePlans, openFaces) {
  if (floors < 2) return null;
  // The door is already the way in. A stair on the next wall, or on this
  // one, reads as a second entrance a step from the first.
  if (facePlans.some(fp => fp.plans.some(p => p.kind === "door"))) return null;
  const stairW = 1.04;
  // Pass 1 keeps all planned shops; Pass 2 merges one shop bay on a tight run so multi-storey tenements get a real stair.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < facePlans.length; i++) {
      const fp = facePlans[i];
      if (fp.plans.some(p => p.kind === "door")) continue;
      const face = fp.face;
      const run = fp.run;
      if (!run || run.a1 - run.a0 < stairW + 1.55) continue;
      const slot = stairOnRun(x, z, w, d, face, run);
      if (!slot) continue;
      const shop0 = slot.atEnd ? run.a0 : slot.along0 + stairW;
      const shop1 = slot.atEnd ? slot.along0 : run.a1;
      const shopSpan = shop1 - shop0;
      const n = pass === 0 ? fp.plans.length : Math.max(1, fp.plans.length - 1);
      if (pass === 1 && n === fp.plans.length) continue;
      if (shopSpan < 1.52 * n) continue;
      const piece = shopSpan / n;
      let ok = true;
      const next = [];
      for (let k = 0; k < n; k++) {
        const gap = n > 1 ? 0.06 : 0.02;
        const s0 = shop0 + k * piece + gap;
        const s1 = shop0 + (k + 1) * piece - gap;
        if (s1 - s0 < 1.48) ok = false;
        next.push(__bus.bayOnFace(x, z, w, d, face, s0, s1));
      }
      if (!ok) continue;
      fp.plans.length = n;
      for (let k = 0; k < n; k++) fp.plans[k].bay = next[k];
      return slot;
    }
  }
  const used = {};
  facePlans.forEach(fp => { used[fp.face] = true; });
  let best = null;
  // Pass 3: fallback stair on any unused mapped street/court/outer/apron frontage.
  ["n", "s", "e", "w"].forEach(face => {
    if (used[face]) return;
    const runs = __bus.faceOpenRuns(x, z, w, d, face, false);
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i];
      if (run.clearance < 1.25) continue;
      const slot = stairOnRun(x, z, w, d, face, run);
      if (!slot) continue;
      if (!best || run.clearance > best.clearance) best = { slot: slot, clearance: run.clearance, face: face };
    }
  });
  if (best) {
    if (openFaces.indexOf(best.face) < 0) openFaces.push(best.face);
    return best.slot;
  }
  // Pass 4: if a multi-bay tenement still has no entrance, convert the narrowest secondary-face bay into a residential door.
  let totalBays = 0;
  for (let i = 0; i < facePlans.length; i++) totalBays += facePlans[i].plans.length;
  if (totalBays >= 2 && facePlans.length > 0) {
    const secFp = facePlans[facePlans.length - 1];
    let pick = secFp.plans[0];
    for (let k = 1; k < secFp.plans.length; k++) {
      if (secFp.plans[k].bay.span < pick.bay.span) pick = secFp.plans[k];
    }
    if (pick) pick.kind = "door";
  }
  return null;
}

// A later household often stopped short of the lot line. The lower floors
// keep the parcel. The added storeys step back, and the ledge is the roof
// they built on. The outer street wall of a low block stays square.
function massStep(x, z, w, d, floors) {
  if (floors < 8 || w < 4.4 || d < 4.4) return null;
  // The 1989 south-west aerial steps by one to three floors between
  // neighbours. A straight party wall is still the common case.
  if (lotRoll(x, z, 0x57E9) < 0.58) return null;
  const extra = 1 + Math.floor(lotRoll(x, z, 0x57EA) * Math.min(3, floors - 4));
  const from = floors - extra;
  if (from < 3) return null;
  const bite = 0.48 + lotRoll(x, z, 0x57EB) * 0.95;
  const side = lotRoll(x, z, 0x57EC);
  const inset = { n: 0, s: 0, e: 0, w: 0 };
  if (d >= w) {
    if (side < 0.55) inset.s = bite;
    else inset.n = bite;
    if (lotRoll(x, z, 0x57ED) < 0.3 && w > 6.2) inset.e = bite * 0.55;
  } else {
    if (side < 0.55) inset.e = bite;
    else inset.w = bite;
    if (lotRoll(x, z, 0x57ED) < 0.3 && d > 6.2) inset.n = bite * 0.55;
  }
  inset.n = Math.min(inset.n, d * 0.26);
  inset.s = Math.min(inset.s, d * 0.26);
  inset.e = Math.min(inset.e, w * 0.26);
  inset.w = Math.min(inset.w, w * 0.26);
  if (w - inset.e - inset.w < 2.4 || d - inset.n - inset.s < 2.4) return null;
  if (inset.n + inset.s + inset.e + inset.w < 0.35) return null;
  return { from, n: inset.n, s: inset.s, e: inset.e, w: inset.w };
}

function addMass(x, z, w, d, floors, meta) {
  const h = floors * FLOOR_H;
  const step = massStep(x, z, w, d, floors);
  const top = step
    ? { x: x + step.w, z: z + step.n, w: w - step.w - step.e, d: d - step.n - step.s }
    : { x: x, z: z, w: w, d: d };
  const facadeIndex = __bus.facadePick(x, z, meta.facade == null ? Math.floor(rnd() * __bus.facades.length) : meta.facade);
  const ou = rnd(), ov = rnd();
  const wallTint = __bus.wallColor();
  rnd(); // keep PRNG sequence identical to prior roughness roll
  const tempMat = addMass.tempMat || (addMass.tempMat = new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const roofMat = addMass.roofMat || (addMass.roofMat = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.96, clippingPlanes: __bus.clips }));
  const facePlans = [];
  __bus.streetFaces(x, z, w, d).forEach(hit => {
    hit.runs.forEach(run => {
      const plans = __bus.planShopFace(x, z, w, d, hit.f, run);
      if (!plans.length) return;
      facePlans.push({ face: hit.f, clearance: run.clearance, plans: plans, run: run });
    });
  });
  settleEntrances(facePlans);
  const openFaces = facePlans.map(fp => fp.face);
  ["n", "s", "e", "w"].forEach(f => {
    if (openFaces.indexOf(f) >= 0) return;
    const p = __bus.facePose(x, z, w, d, f, 0.5, 0.4, 0);
    if (p.x > court.x + 0.15 && p.x < court.x2 - 0.15 && p.z > court.z + 0.15 && p.z < court.z2 - 0.15 && !__bus.massCovers(p.x, p.z, x, z, w, d) && !__bus.wallInFront(x, z, w, d, f)) openFaces.push(f);
  });
  const stair = reserveBuildingStair(x, z, w, d, floors, facePlans, openFaces);
  facePlans.forEach(fp => {
    fp.plans.forEach(p => {
      if (p.kind !== "door") return;
      noteEntrance(__bus.facePose(p.bay.x, p.bay.z, p.bay.w, p.bay.d, fp.face, 0.5, 0.15, 0));
    });
  });
  if (stair) noteEntrance(__bus.facePose(stair.bay.x, stair.bay.z, stair.bay.w, stair.bay.d, stair.face, 0.5, 0.15, 0));
  const shopCuts = shopRoomCuts(x, z, w, d, facePlans, openFaces);
  const framed = makeFramedBlock(w, d, floors, FLOOR_H, openFaces, x, z, stair && stair.cut, step, shopCuts, ou, ov);
  const frameTint = __bus.wallColor();
  frameTint.lerp(wallTint, 0.7);
  frameTint.multiplyScalar(0.9 + rnd() * 0.06);
  rnd(); // keep PRNG sequence identical to prior roughness roll
  framed.shell.userData.packTint = wallTint;
  framed.frame.userData.packTint = frameTint;
  const meshes = [new THREE.Mesh(framed.shell, tempMat), new THREE.Mesh(framed.frame, tempMat)];
  meshes.forEach(mesh => mesh.position.set(x + w / 2, 0, z + d / 2));
  const rooms = [];
  const shopFace = facePlans.length ? facePlans[0].face : null;
  const shopKindName = shopFace ? facePlans[0].plans[0].kind : null;
  const useKeys = meta.bias || ["home", "home", "factory", "food", "shop", "service"];
  for (let f = 0; f < floors; f++) {
    const cols = Math.max(1, Math.round(w / 3.2));
    const rows = Math.max(1, Math.round(d / 3.2));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        let use = useKeys[(f * 3 + i + j * 2) % useKeys.length];
        if (f === 0 && shopKindName) use = __bus.SHOP_KIND[shopKindName].use;
        else if (f === 0 && meta.ground) use = meta.ground;
        const clinicUp = shopKindName === "dentist" ? 3 : shopKindName === "doctor" ? 2 : 0;
        if (clinicUp && f > 0 && f < clinicUp && __bus.streetCell(i, j, shopFace, cols, rows)) use = "clinic";
        if (i === 0 && j === 0) use = "service";
        rooms.push({ use, f, i, j, cols, rows });
      }
    }
  }
  const data = {
    floors, w, d, x, z, rooms,
    zone: meta.zone, street: meta.street, name: meta.name || meta.street, chapter: meta.chapter,
    facadeIndex,
    openFaces: openFaces.slice(),
    shops: facePlans.reduce((acc, fp) => acc.concat(fp.plans.map(p => p.kind)), [])
  };
  if (step) data.step = step;
  if (stair) data.shops.push("stair");
  meshes.forEach(mesh => {
    mesh.geometry.userData.pack = 1;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = data;
    city.add(mesh);
    pickables.push(mesh);
  });
  massCount++;
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.5, top.w - 0.16), 0.16, Math.max(0.5, top.d - 0.16)), roofMat);
  roofSlab.geometry.userData.pack = 2;
  roofSlab.position.set(top.x + top.w / 2, h + 0.08, top.z + top.d / 2);
  roofSlab.userData = { roof: 1 };
  city.add(roofSlab);
  __bus.roofMeshes.push(roofSlab);
  if (step) {
    const ledgeY = step.from * FLOOR_H + 0.05;
    function ledge(sx, sz, px, pz) {
      if (sx < 0.25 || sz < 0.25) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.1, sz), roofMat);
      mesh.geometry.userData.pack = 2;
      mesh.position.set(px, ledgeY, pz);
      mesh.userData = { roof: 1 };
      mesh.receiveShadow = true;
      city.add(mesh);
      __bus.roofMeshes.push(mesh);
    }
    if (step.n > 0.2) ledge(w, step.n, x + w / 2, z + step.n / 2);
    if (step.s > 0.2) ledge(w, step.s, x + w / 2, z + d - step.s / 2);
    const z0 = z + step.n, z1 = z + d - step.s, zd = z1 - z0;
    if (step.w > 0.2 && zd > 0.3) ledge(step.w, zd, x + step.w / 2, (z0 + z1) / 2);
    if (step.e > 0.2 && zd > 0.3) ledge(step.e, zd, x + w - step.e / 2, (z0 + z1) / 2);
  }

  const deckParapetH = floors > 2 ? 0.32 + lotRoll(x || 0, z || 0, 0xA11) * 0.58 : 0.64;
  __bus.roofDeck = {
    x: top.x, z: top.z, w: top.w, d: top.d, y: h + 0.17, parapetTop: h + deckParapetH, blocks: []
  };
  __bus.roofDecks.push(__bus.roofDeck);
  facePlans.forEach(fp => {
    fp.plans.forEach(p => __bus.placeBay(p.bay, fp.face, p.kind, p.rng, data, fp.clearance, z, x + w * 0.5, z + d * 0.5));
  });
  if (stair) __bus.placeStair(stair.bay, stair.face, data, z, x + w * 0.5, z + d * 0.5, stair);
  // Rooftop exhaust ducts are placed inside dressRoof() so they obey collision, instancing & roof reflections.
  if (meta.buckets && facePlans.length) {
    const fp = facePlans[0];
    const bay0 = fp.plans && fp.plans[0] && fp.plans[0].bay;
    if (bay0 && (fp.clearance || 0) >= 1.5) {
      const bp = __bus.facePose(bay0.x, bay0.z, bay0.w, bay0.d, fp.face, 0.16, 0.28 - __bus.SHOP_SEAT, 0);
      const probe = __bus.facePose(bay0.x, bay0.z, bay0.w, bay0.d, fp.face, 0.16, 0.35, 0);
      const clear = !__bus.massCovers(bp.x, bp.z, x, z, w, d)
        && !__bus.shopCheekHit(bp.x, bp.x, bp.z, bp.z, 0.28)
        && Math.hypot(bp.x - 57.75, bp.z - 74.25) > 2.0
        && Math.hypot(bp.x - 21.2, bp.z - 99) > 1.6;
      if (clear) {
        const bucket = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.22, 0.38, 8),
          addMass.bucketMat || (addMass.bucketMat = (function () {
            const mat = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x5a6460, roughness: 0.9, metalness: 0.04, clippingPlanes: __bus.clips });
            __bus.attachTriTile(mat, 0.22);
            return mat;
          })())
        );
        bucket.position.set(bp.x, __bus.pourTopAt(probe.x, probe.z) + 0.19, bp.z);
        city.add(bucket);
      }
    }
  }
  __bus.addAnchor(x, z, w, d);
  __bus.noteViewSolid(x, z, w, d, h + 0.24);
  // Open ground faces sit 0.48 m behind the lot line. bakeWalk pulls the
  // walker box back to that plaster, so the lane you see is the lane you walk.
  __bus.walkSolids.push({ x, z, x2: x + w, z2: z + d, ground: openFaces.join("") });
  dressRoof(top.x, top.z, top.w, top.d, h, !!meta.vents);
  __bus.roofDeck = null;
  return data;
}

// A folded gate is the way in. The stand is a step inside the lot line,
// where the plaster has been pulled back and the walker can actually stop.
function noteOpenEntrance(bay, face, along) {
  const deck = __bus.roofDeck;
  if (!deck || deck.w < 1.9 || deck.d < 1.9) return;
  const a = along == null ? 0.5 : along;
  const p = __bus.facePose(bay.x, bay.z, bay.w, bay.d, face, a, -0.22, 0);
  const outYaw = face === "n" ? 0 : face === "s" ? Math.PI : face === "w" ? Math.PI / 2 : -Math.PI / 2;
  const rec = {
    x: p.x, z: p.z, face: face, deck: deck, live: false,
    outYaw: outYaw, inYaw: outYaw + Math.PI,
    ox: face === "w" ? -1 : face === "e" ? 1 : 0,
    oz: face === "n" ? -1 : face === "s" ? 1 : 0,
    upX: 0, upZ: 0, upYaw: outYaw + Math.PI
  };
  if (!deck.entrance) deck.entrance = rec;
  __bus.roofDoors.push(rec);
}


function segNS(x, z0, z1, width) {
  return { x: x - width / 2, z: z0, x2: x + width / 2, z2: z1 };
}

function segEW(z, x0, x1, width) {
  return { x: x0, z: z - width / 2, x2: x1, z2: z + width / 2 };
}

function hitVoid(x, z, w, d) {
  for (const v of VOIDS) {
    if (x < v.x2 && x + w > v.x && z < v.z2 && z + d > v.z) return true;
  }
  return false;
}

function storeysAt(x, z, w, d) {
  const cx = x + w / 2, cz = z + d / 2;
  // Girard and Lambot, and the 1989 south-west aerial: one crust under the
  // Kai Tak cap, street wall as tall as the core, neighbour blocks stepping
  // one to three floors. Not a plateau of twelves, and not a skirt of huts.
  // The named lows (temple, youth centre, old people's centre, gate, the
  // eight-storey school) are built as their own meshes.
  const gx = Math.floor(cx / 18);
  const gz = Math.floor(cz / 15);
  const block = mulberry32((gx * 73856093) ^ (gz * 19349663))();
  const table = [10, 12, 14, 11, 13, 14, 10, 13, 11, 14, 12, 13];
  let n = table[Math.floor(block * table.length)];
  const lot = mulberry32((Math.floor(cx * 2) * 83492791) ^ (Math.floor(cz * 2) * 19349663))();
  if (lot < 0.16) n -= 1;
  else if (lot > 0.84) n += 1;
  return Math.max(10, Math.min(MAX_F, n));
}

function nearCourt(x, z, w, d) {
  const cx = x + w / 2, cz = z + d / 2;
  const qx = Math.max(court.x, Math.min(cx, court.x2));
  const qz = Math.max(court.z, Math.min(cz, court.z2));
  return Math.hypot(cx - qx, cz - qz) < 3.5 && cz < 100;
}

function facingMain(x, z, w, d, face) {
  const p = __bus.facePose(x, z, w, d, face, 0.5, 0.35, 0);
  let best = null;
  let bestD = 3.2;
  for (let i = 0; i < MAINS.length; i++) {
    const s = MAINS[i];
    let dist;
    if (s.axis === "x") {
      if (face !== "e" && face !== "w") continue;
      if (p.z < s.z0 - 1.2 || p.z > s.z1 + 1.2) continue;
      dist = Math.abs(p.x - s.at);
    } else {
      if (face !== "n" && face !== "s") continue;
      if (p.x < s.x0 - 1.2 || p.x > s.x1 + 1.2) continue;
      dist = Math.abs(p.z - s.at);
    }
    if (dist < bestD) { bestD = dist; best = s.id; }
  }
  return best;
}

function shopZone(x, z, w, d, face) {
  if (face === "n" && z < 5.5) return "tau";
  if (face === "e" && x + w > SITE_W - 5.5) return "tsing";
  if (face === "s" && z + d > SITE_D - 6) return facingMain(x, z, w, d, face) || "carpenter";
  if (face === "w" && x < 5.5) return (z + d * 0.5) < 55 ? "west" : "saitau";
  return facingMain(x, z, w, d, face) || "lane";
}

function lotZone(x, z, w, d) {
  let best = null;
  let bestD = 3.2;
  ["n", "s", "e", "w"].forEach(face => {
    const id = facingMain(x, z, w, d, face);
    if (!id) return;
    const p = __bus.facePose(x, z, w, d, face, 0.5, 0.35, 0);
    const s = MAINS.find(m => m.id === id);
    const dist = s.axis === "x" ? Math.abs(p.x - s.at) : Math.abs(p.z - s.at);
    if (dist < bestD) { bestD = dist; best = id; }
  });
  return best || "core";
}

function zoneAt(cx, cz) {
  let best = "lane", bestD = 1e9;
  for (const s of MAINS) {
    let dist;
    if (s.axis === "x") {
      const zc = Math.max(s.z0, Math.min(s.z1, cz));
      dist = Math.hypot(cx - s.at, cz - zc);
    } else {
      const xc = Math.max(s.x0, Math.min(s.x1, cx));
      dist = Math.hypot(cz - s.at, cx - xc);
    }
    if (dist < bestD) { bestD = dist; best = s.id; }
  }
  return best;
}

function zoneMeta(id) {
  const z = ZONES[id] || ZONES.lane;
  return {
    zone: id, street: z.street, facade: z.facade, bias: z.bias, ground: z.ground,
    cages: z.cages, laundry: z.laundry, signs: z.signs, vents: z.vents, buckets: z.buckets, nets: z.nets
  };
}

function carve(x, z, w, d, depth) {
  if (w < 4.6 || d < 4.6 || depth > 28) return;
  const v = VOIDS.find(v => x < v.x2 && x + w > v.x && z < v.z2 && z + d > v.z);
  if (!v) { fillBlock(x, z, x + w, z + d); return; }
  const x1 = x + w, z1 = z + d;
  if (v.x > x + 0.4) carve(x, z, v.x - x - GAP, d, depth + 1);
  if (v.x2 < x1 - 0.4) carve(v.x2 + GAP, z, x1 - v.x2 - GAP, d, depth + 1);
  const mx0 = Math.max(x, v.x), mx1 = Math.min(x1, v.x2), mw = mx1 - mx0;
  if (mw >= 4.6) {
    if (v.z > z + 0.4) carve(mx0, z, mw, v.z - z - GAP, depth + 1);
    if (v.z2 < z1 - 0.4) carve(mx0, v.z2 + GAP, mw, z1 - v.z2 - GAP, depth + 1);
  }
}

function fillBlock(x0, z0, x1, z1) {
  const id = zoneAt((x0 + x1) / 2, (z0 + z1) / 2);
  const zone = ZONES[id] || ZONES.lane;
  const gap = 0.9 + rnd() * 0.5;
  let x = x0;
  while (x < x1 - 4.2) {
    let stepW = Math.min(x1 - x, 5.6 + rnd() * 4.0);
    if (x1 - (x + stepW) < 4.2) stepW = x1 - x;
    let z = z0;
    while (z < z1 - 4.2) {
      let stepD = Math.min(z1 - z, 5.8 + rnd() * 4.4);
      if (z1 - (z + stepD) < 4.2) stepD = z1 - z;
      const mw = (x + stepW < x1 - 1) ? stepW - gap : Math.min(stepW, x1 - x);
      const md = (z + stepD < z1 - 1) ? stepD - gap : Math.min(stepD, z1 - z);
      if (mw >= 4.2 && md >= 4.2 && !hitVoid(x, z, mw, md)) {
        let floors = storeysAt(x, z, mw, md);
        if (nearCourt(x, z, mw, md)) floors = Math.max(floors, 11);
        addMass(x, z, mw, md, floors, zoneMeta(id));
        if (zone.nets && rnd() > 0.55) {
          // The roll stays so later lots do not move. A net hung off one
          // edge, with no second wall, read as a sheet in mid-air.
        }
      }
      z += stepD;
    }
    x += stepW;
  }
}

function roofRand(x, z, salt) {
  return mulberry32((Math.floor(x * 4) * 2246822519) ^ (Math.floor(z * 4) * 3266489917) ^ salt);
}

function dressRoof(x, z, w, d, h, hasVent) {
  const rng = roofRand(x, z, 0x5a17);
  const roofTop = h + 0.17;
  function occupy(px, pz, hx, hz, meta) {
    if (!__bus.roofDeck) return null;
    const blk = { x: px - hx, z: pz - hz, x2: px + hx, z2: pz + hz };
    if (meta && meta.thin) blk.thin = true;
    __bus.roofDeck.blocks.push(blk);
    return blk;
  }
  function occupyCircle(px, pz, r, meta) {
    if (!__bus.roofDeck) return null;
    const blk = { x: px - r, z: pz - r, x2: px + r, z2: pz + r, cx: px, cz: pz, r: r };
    if (meta && meta.thin) blk.thin = true;
    __bus.roofDeck.blocks.push(blk);
    return blk;
  }
  if (w < 1.90 || d < 1.90) return;
  // Store exact occupied AABBs (plus clearance) so no rooftop prop can overlap another.
  const rects = [];
  function rectClear(cx, cz, hx, hz, pad, skipIdx) {
    const p = pad == null ? 0.12 : pad;
    const ax0 = cx - hx - p, ax1 = cx + hx + p;
    const az0 = cz - hz - p, az1 = cz + hz + p;
    for (let i = 0; i < rects.length; i++) {
      if (i === skipIdx) continue;
      const b = rects[i];
      if (ax0 < b.x1 && ax1 > b.x0 && az0 < b.z1 && az1 > b.z0) return false;
    }
    return true;
  }
  function claimRect(cx, cz, hx, hz, pad) {
    if (!rectClear(cx, cz, hx, hz, pad)) return false;
    rects.push({ x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz });
    return true;
  }
  function spotRect(hx, hz, margin, pad) {
    const mX = Math.max(margin == null ? 0.42 : margin, hx + 0.28);
    const mZ = Math.max(margin == null ? 0.42 : margin, hz + 0.28);
    if (w < mX * 2 + 0.08 || d < mZ * 2 + 0.08) return null;
    for (let n = 0; n < 14; n++) {
      const px = x + mX + rng() * (w - mX * 2);
      const pz = z + mZ + rng() * (d - mZ * 2);
      if (claimRect(px, pz, hx, hz, pad)) return { x: px, z: pz };
    }
    return null;
  }
  // 1980s Kowloon Walled City rooftop stairhead bulkhead (天台樓梯屋): full human height (~2.14-2.32 m),
  // placed first so every active rooftop entrance emerges cleanly from a real stairhead doorway.
  const ent = __bus.roofDeck && __bus.roofDeck.entrance;
  const minRoofSpan = ent ? 1.90 : 2.15;
  const wantsBulkhead = !!ent || (w >= 3.6 && d >= 3.6 && rng() > 0.16);
  if (wantsBulkhead && w >= minRoofSpan && d >= minRoofSpan) {
    const large = w >= 4.2 && d >= 4.2;
    const tight = !large && (w < 2.25 || d < 2.25);
    const bw = large ? (1.72 + rng() * 0.32) : (tight ? Math.max(1.06, Math.min(1.32, w - 0.72)) : Math.max(1.22, Math.min(1.56, w - 0.86)));
    const bd = large ? (1.88 + rng() * 0.34) : (tight ? Math.max(1.08, Math.min(1.36, d - 0.72)) : Math.max(1.26, Math.min(1.62, d - 0.86)));
    const bh = large ? (2.22 + rng() * 0.14) : 2.14;
    // Choose orientation so the doorway (+Z in local bulkhead space) opens toward the widest clear roof area.
    let yaw = 0;
    if (ent) {
      if (ent.face === "n") yaw = 0;
      else if (ent.face === "s") yaw = Math.PI;
      else if (ent.face === "w") yaw = Math.PI / 2;
      else yaw = -Math.PI / 2;
    } else {
      yaw = [0, Math.PI, Math.PI / 2, -Math.PI / 2][Math.floor(rng() * 4)];
    }
    const rot90 = Math.abs(Math.sin(yaw)) > 0.5;
    const hx = (rot90 ? bd : bw) * 0.5;
    const hz = (rot90 ? bw : bd) * 0.5;
    const padEdge = tight ? 0.34 : 0.46;
    const mX = hx + padEdge;
    const mZ = hz + padEdge;
    if (w >= mX * 2 + 0.05 && d >= mZ * 2 + 0.05) {
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      let sx = x + mX + rng() * (w - mX * 2);
      let sz = z + mZ + rng() * (d - mZ * 2);
      if (ent) {
        sx = clamp(ent.x, x + mX, x + w - mX);
        sz = clamp(ent.z, z + mZ, z + d - mZ);
        if (ent.face === "n") sz = z + mZ;
        else if (ent.face === "s") sz = z + d - mZ;
        else if (ent.face === "w") sx = x + mX;
        else sx = x + w - mX;
      }
      // Verify landing apron in front of the doorway stays on the roof; otherwise face inward toward roof center.
      let fx = Math.sin(yaw), fz = Math.cos(yaw);
      let frontHalf = (rot90 ? hx : hz);
      let doorX = sx + fx * (frontHalf + 0.62);
      let doorZ = sz + fz * (frontHalf + 0.62);
      if (doorX < x + 0.44 || doorX > x + w - 0.44 || doorZ < z + 0.44 || doorZ > z + d - 0.44) {
        const cx = x + w * 0.5, cz = z + d * 0.5;
        if (Math.abs(cx - sx) >= Math.abs(cz - sz)) yaw = (cx >= sx) ? Math.PI / 2 : -Math.PI / 2;
        else yaw = (cz >= sz) ? 0 : Math.PI;
        fx = Math.sin(yaw); fz = Math.cos(yaw);
        const r90 = Math.abs(fx) > 0.5;
        frontHalf = (r90 ? bd : bw) * 0.5;
        doorX = clamp(sx + fx * (frontHalf + 0.62), x + 0.46, x + w - 0.46);
        doorZ = clamp(sz + fz * (frontHalf + 0.62), z + 0.46, z + d - 0.46);
      }
      const r90Final = Math.abs(Math.sin(yaw)) > 0.5;
      const occX = (r90Final ? bd : bw) * 0.5 + 0.08;
      const occZ = (r90Final ? bw : bd) * 0.5 + 0.08;
      rects.push({ x0: sx - occX, x1: sx + occX, z0: sz - occZ, z1: sz + occZ });
      rects.push({ x0: doorX - 0.48, x1: doorX + 0.48, z0: doorZ - 0.48, z1: doorZ + 0.48 });
      const stairBlk = occupy(sx, sz, (r90Final ? bd : bw) * 0.5 + 0.02, (r90Final ? bw : bd) * 0.5 + 0.02);
      __bus.roofQ.stair.push({
        x: sx, z: sz, y: roofTop, roofTop,
        sx: bw, sy: bh, sz: bd,
        yaw: yaw, open: !!ent, lift: 0,
        tint: __bus.soilTint(sx, sz, 3),
        _deck: __bus.roofDeck, _block: stairBlk, _stairhead: true
      });
      if (__bus.roofDeck) {
        // stepWalk forward is (-sin(walkYaw), -cos(walkYaw)); add Math.PI so the player emerges facing outward onto the roof.
        __bus.roofDeck.stairhead = { x: sx, z: sz, doorX: doorX, doorZ: doorZ, exitYaw: yaw + Math.PI, w: occX * 2, d: occZ * 2 };
      }
    }
  }
  if (hasVent) {
    const vp = spotRect(0.28, 0.28, 0.65, 0.16);
    if (vp) {
      const ductBlk = occupy(vp.x, vp.z, 0.23, 0.23);
      __bus.roofQ.duct.push({
        x: vp.x, z: vp.z, y: roofTop, roofTop,
        sx: 0.46, sy: 1.55, sz: 0.46, lift: 0,
        tint: __bus.soilTint(vp.x, vp.z, 1),
        _deck: __bus.roofDeck, _block: ductBlk
      });
    }
  }
  const nAnt = w < 5 ? 1 + (rng() > 0.45 ? 1 : 0) : 2 + Math.floor(rng() * (w > 8.5 ? 4 : 3));
  for (let i = 0; i < nAnt; i++) {
    const p = spotRect(0.26, 0.26, 0.72, 0.18);
    if (!p) break;
    const wild = rng() > 0.86;
    const yagiBlk = occupyCircle(p.x, p.z, 0.06, { thin: true });
    __bus.roofQ.yagi.push({
      x: p.x, z: p.z, y: roofTop, roofTop, lift: 0,
      lean: wild ? (rng() - 0.5) * 0.36 : (rng() - 0.5) * 0.09,
      yaw: wild ? rng() * Math.PI * 2 : TV_YAW + (rng() - 0.5) * 0.7,
      sy: 0.84 + rng() * 0.36,
      tint: __bus.soilTint(p.x, p.z, 1),
      _deck: __bus.roofDeck, _block: yagiBlk
    });
  }
  if (w < 4.6 || d < 4.6) return;
  const nRound = (w > 7.2 && d > 6.4 && rng() > 0.7) ? 2 : 1;
  if (rng() > 0.14) {
    for (let i = 0; i < nRound; i++) {
      const p = spotRect(0.50, 0.50, 0.95, 0.18);
      if (!p) break;
      const yaw = rng() * Math.PI;
      const rust = rng() > 0.22;
      const cylBlk = occupyCircle(p.x, p.z, 0.46);
      __bus.roofQ.cyl.push({ x: p.x, z: p.z, y: roofTop, roofTop, yaw, rust, lift: 0.46, tint: __bus.soilTint(p.x, p.z, rust ? 2 : 1), _deck: __bus.roofDeck, _block: cylBlk });
      __bus.roofQ.cylStand.push({ x: p.x, z: p.z, y: roofTop, roofTop, yaw, lift: 0, tint: __bus.soilTint(p.x, p.z, 2) });
    }
  }
  if (rng() > 0.32) {
    const p = spotRect(0.68, 0.52, 0.95, 0.18);
    if (p) {
      const sy = 0.68;
      const rust = rng() > 0.18;
      const tankTint = __bus.soilTint(p.x, p.z, rust ? 2 : 1);
      const standTint = __bus.soilTint(p.x, p.z, 2);
      const pipeTint = __bus.soilTint(p.x, p.z, 1);
      const tankBlk = occupy(p.x, p.z, 0.64, 0.48);
      __bus.roofQ.tank.push({ x: p.x, z: p.z, y: roofTop, roofTop, sx: 1.28, sy, sz: 0.96, lift: 0.22 + sy / 2, rust, tint: tankTint, _deck: __bus.roofDeck, _block: tankBlk });
      __bus.roofQ.stand.push({ x: p.x, z: p.z, y: roofTop, roofTop, sx: 1.08, sy: 0.22, sz: 0.78, lift: 0.11, tint: standTint });
      // Connected supply pipe: exit tank wall cleanly via elbow + vertical riser down onto roof saddles,
      // strictly contained inside the parapet edge on whichever side has more open roof.
      const roomE = (x + w - 0.30) - (p.x + 0.64);
      const roomW = (p.x - 0.64) - (x + 0.30);
      const pDir = roomE >= roomW ? 1 : -1;
      const avail = Math.max(roomE, roomW);
      if (avail >= 0.42) {
        const plen = Math.min(avail - 0.10, Math.min(w * 0.28, 2.0));
        const runMidX = p.x + pDir * (0.70 + plen * 0.5);
        const tankRectIdx = rects.length - 1;
        if (rectClear(runMidX, p.z, plen * 0.5, 0.08, 0.04, tankRectIdx)) {
          // Low 0.045 m roof supply pipes are step-over passable (no solid wall collider or orphaned block).
          // Outlet stub from tank side wall (0.64) to riser (0.70) at y = 0.34
          __bus.roofQ.rpipe.push({
            x: p.x + pDir * 0.665, z: p.z, y: roofTop, roofTop,
            sx: 0.09, sy: 0.045, sz: 0.045, lift: 0.34, rayX: p.x, rayZ: p.z, tint: pipeTint
          });
          // Vertical drop riser from 0.34 down to horizontal line (0.06)
          __bus.roofQ.rpipe.push({
            x: p.x + pDir * 0.70, z: p.z, y: roofTop, roofTop,
            sx: 0.045, sy: 0.32, sz: 0.045, lift: 0.20, rayX: p.x, rayZ: p.z, tint: pipeTint
          });
          // Horizontal roof pipe run strictly inside parapet
          __bus.roofQ.rpipe.push({
            x: runMidX, z: p.z, y: roofTop, roofTop,
            sx: plen, sy: 0.045, sz: 0.045, lift: 0.06, rayX: p.x, rayZ: p.z, tint: pipeTint
          });
          // Roof concrete/iron saddle blocks supporting the horizontal pipe flush on the slab
          [0.32, 0.82].forEach(frac => {
            __bus.roofQ.rpipe.push({
              x: p.x + pDir * (0.70 + plen * frac), z: p.z, y: roofTop, roofTop,
              sx: 0.07, sy: 0.045, sz: 0.09, lift: 0.0225, rayX: p.x, rayZ: p.z, tint: standTint
            });
          });
          rects.push({ x0: runMidX - plen * 0.5, x1: runMidX + plen * 0.5, z0: p.z - 0.10, z1: p.z + 0.10 });
        }
      }
    }
  }
  if (rng() > 0.28 && w > 5.4 && d > 5.2) {
    const sy = 2.08 + rng() * 0.14;
    const shedX = Math.min(2.15, w * 0.3);
    const shedZ = Math.min(1.7, d * 0.26);
    const p = spotRect(shedX * 0.5 + 0.08, shedZ * 0.5 + 0.08, 0.65, 0.16);
    if (p) {
      const cx = x + w * 0.5, cz = z + d * 0.5;
      const shedYaw = Math.abs(cx - p.x) >= Math.abs(cz - p.z)
        ? ((cx >= p.x) ? Math.PI / 2 : -Math.PI / 2)
        : ((cz >= p.z) ? 0 : Math.PI);
      const r90 = Math.abs(Math.sin(shedYaw)) > 0.5;
      const shedBlk = occupy(p.x, p.z, shedX * 0.5, shedZ * 0.5);
      __bus.roofQ.shed.push({
        x: p.x, z: p.z, y: roofTop, roofTop,
        sx: r90 ? shedZ : shedX, sy, sz: r90 ? shedX : shedZ,
        yaw: shedYaw, lift: 0, tint: __bus.soilTint(p.x, p.z, 2),
        _deck: __bus.roofDeck, _block: shedBlk
      });
    }
  }
  if (rng() > 0.42) {
    const len = Math.min(2.3, w - 2.2);
    if (len > 1.15) {
      const lp = spotRect(len * 0.5 + 0.10, 0.24, 0.55, 0.14);
      if (lp) {
        const lx = lp.x - len * 0.5;
        // Clotheslines are passable so players can weave under/past hanging laundry without invisible walls.
        __bus.roofQ.line.push({ x: lx, y: roofTop, z: lp.z, len, roofTop, lift: 1.18, rayX: lp.x, rayZ: lp.z });
      }
    }
  }
  if (rng() > 0.48) {
    const p = spotRect(0.22, 0.22, 0.58, 0.14);
    if (p) {
      const potBlk = occupyCircle(p.x, p.z, 0.15, { thin: true });
      __bus.roofQ.pot.push({ x: p.x, z: p.z, y: roofTop, roofTop, lift: 0.1, tint: __bus.soilTint(p.x, p.z, 1), _deck: __bus.roofDeck, _block: potBlk });
    }
  }
}

function mergedBoxes(parts) {
  return mergeGeos(parts.map(p => {
    const g = new THREE.BoxGeometry(p.sx, p.sy, p.sz);
    g.translate(p.x, p.y, p.z);
    return g;
  }));
}

function mergeGeos(geos) {
  let vCount = 0, iCount = 0;
  geos.forEach(g => {
    vCount += g.attributes.position.count;
    iCount += g.index.count;
  });
  const pos = new Float32Array(vCount * 3);
  const nrm = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  const hasUv = geos.every(g => g.attributes.uv);
  const uv = hasUv ? new Float32Array(vCount * 2) : null;
  let vOff = 0, iOff = 0;
  geos.forEach(g => {
    pos.set(g.attributes.position.array, vOff * 3);
    nrm.set(g.attributes.normal.array, vOff * 3);
    if (uv) uv.set(g.attributes.uv.array, vOff * 2);
    const ind = g.index.array;
    for (let i = 0; i < ind.length; i++) idx[iOff + i] = ind[i] + vOff;
    iOff += ind.length;
    vOff += g.attributes.position.count;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  if (uv) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

function makeYagi() {
  // Fishbone aerial: grounded concrete/steel footing, mast extending continuously through both
  // VHF (2.05 m) and UHF (2.26 m) booms, with boom clamps and progressively shorter directors.
  return mergedBoxes([
    { sx: 0.22, sy: 0.07, sz: 0.22, x: 0, y: 0.035, z: 0 },
    { sx: 0.08, sy: 0.09, sz: 0.08, x: 0, y: 0.11, z: 0 },
    { sx: 0.032, sy: 2.34, sz: 0.032, x: 0, y: 1.17, z: 0 },
    { sx: 0.024, sy: 0.024, sz: 1.32, x: 0, y: 2.05, z: 0.1 },
    { sx: 1.02, sy: 0.02, sz: 0.02, x: 0, y: 2.05, z: -0.52 },
    { sx: 0.9, sy: 0.02, sz: 0.02, x: 0, y: 2.05, z: -0.28 },
    { sx: 0.74, sy: 0.018, sz: 0.018, x: 0, y: 2.05, z: -0.04 },
    { sx: 0.6, sy: 0.018, sz: 0.018, x: 0, y: 2.05, z: 0.18 },
    { sx: 0.48, sy: 0.016, sz: 0.016, x: 0, y: 2.05, z: 0.38 },
    { sx: 0.36, sy: 0.016, sz: 0.016, x: 0, y: 2.05, z: 0.56 },
    { sx: 0.018, sy: 0.018, sz: 0.48, x: 0, y: 2.26, z: 0.02 },
    { sx: 0.34, sy: 0.014, sz: 0.014, x: 0, y: 2.26, z: -0.16 },
    { sx: 0.24, sy: 0.014, sz: 0.014, x: 0, y: 2.26, z: 0.04 },
    { sx: 0.16, sy: 0.014, sz: 0.014, x: 0, y: 2.26, z: 0.2 },
    { sx: 0.07, sy: 0.07, sz: 0.06, x: 0, y: 2.05, z: 0 },
    { sx: 0.055, sy: 0.05, sz: 0.05, x: 0, y: 2.26, z: 0 }
  ]);
}

function makeRoundStand() {
  const t = 0.03;
  const h = 0.46;
  const s = 0.34;
  return mergedBoxes([
    { sx: t, sy: h, sz: t, x: -s, y: h / 2, z: -s },
    { sx: t, sy: h, sz: t, x: s, y: h / 2, z: -s },
    { sx: t, sy: h, sz: t, x: -s, y: h / 2, z: s },
    { sx: t, sy: h, sz: t, x: s, y: h / 2, z: s },
    { sx: s * 2, sy: t, sz: t, x: 0, y: h - t / 2, z: -s },
    { sx: s * 2, sy: t, sz: t, x: 0, y: h - t / 2, z: s },
    { sx: t, sy: t, sz: s * 2, x: -s, y: h - t / 2, z: 0 },
    { sx: t, sy: t, sz: s * 2, x: s, y: h - t / 2, z: 0 },
    { sx: s * 2, sy: t, sz: t, x: 0, y: h * 0.38, z: -s },
    { sx: s * 2, sy: t, sz: t, x: 0, y: h * 0.38, z: s },
    { sx: t, sy: t, sz: s * 2, x: -s, y: h * 0.38, z: 0 },
    { sx: t, sy: t, sz: s * 2, x: s, y: h * 0.38, z: 0 }
  ]);
}

function makeRectStand() {
  // Open 4-leg galvanized angle-iron frame unit-normalized to [-0.5, 0.5] in X, Y, Z.
  const tx = 0.045, ty = 0.14, tz = 0.055;
  const px = 0.5 - tx * 0.5, pz = 0.5 - tz * 0.5;
  return mergedBoxes([
    { sx: tx, sy: 1.0, sz: tz, x: -px, y: 0, z: -pz },
    { sx: tx, sy: 1.0, sz: tz, x: px, y: 0, z: -pz },
    { sx: tx, sy: 1.0, sz: tz, x: -px, y: 0, z: pz },
    { sx: tx, sy: 1.0, sz: tz, x: px, y: 0, z: pz },
    { sx: 1.0, sy: ty, sz: tz, x: 0, y: 0.5 - ty * 0.5, z: -pz },
    { sx: 1.0, sy: ty, sz: tz, x: 0, y: 0.5 - ty * 0.5, z: pz },
    { sx: tx, sy: ty, sz: 1.0, x: -px, y: 0.5 - ty * 0.5, z: 0 },
    { sx: tx, sy: ty, sz: 1.0, x: px, y: 0.5 - ty * 0.5, z: 0 },
    { sx: tx, sy: ty, sz: 1.0, x: 0, y: 0.5 - ty * 0.5, z: 0 },
    { sx: 1.0, sy: ty * 0.85, sz: tz * 0.85, x: 0, y: -0.22, z: -pz },
    { sx: 1.0, sy: ty * 0.85, sz: tz * 0.85, x: 0, y: -0.22, z: pz }
  ]);
}

function makeRoundTank() {
  const body = new THREE.CylinderGeometry(0.4, 0.43, 0.84, 14);
  body.translate(0, 0.42, 0);
  const lid = new THREE.CylinderGeometry(0.46, 0.46, 0.048, 14);
  lid.translate(0, 0.86, 0);
  const hoop = new THREE.CylinderGeometry(0.44, 0.44, 0.04, 14);
  hoop.translate(0, 0.2, 0);
  const spout = new THREE.CylinderGeometry(0.028, 0.028, 0.18, 6);
  spout.rotateZ(Math.PI / 2);
  spout.translate(0.5, 0.16, 0);
  return mergeGeos([body, lid, hoop, spout]);
}

function blockQuad(x, z) {
  // 32 m cells across the 210 by 120 m fort. Four quadrants each stayed
  // inside the street frustum, so a batch drew the whole city.
  return Math.floor(x / 32) + Math.floor(z / 32) * 64;
}

function cloneInstColorMat(mat) {
  if (!mat || Array.isArray(mat)) return mat;
  if (instColorVariantSet.has(mat)) return mat;
  const hit = instColorMatMap.get(mat);
  if (hit) return hit;
  const c = mat.clone();
  c.userData = Object.assign({}, mat.userData);
  const prevCompile = texCompileOwn.get(mat);
  if (prevCompile) c.onBeforeCompile = prevCompile;
  const prevKey = mat.customProgramCacheKey;
  c.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|instCol";
  };
  for (let i = 0; i < __bus.shopGlow.length; i++) {
    if (__bus.shopGlow[i].mat === mat) {
      __bus.shopGlow.push({ mat: c, day: __bus.shopGlow[i].day, night: __bus.shopGlow[i].night });
      break;
    }
  }
  instColorMatMap.set(mat, c);
  instColorVariantSet.add(c);
  return c;
}

function separateInstColorMaterials(root) {
  const byMat = new Map();
  root.traverse(function (obj) {
    if (!obj.isInstancedMesh || !obj.material || Array.isArray(obj.material)) return;
    let rec = byMat.get(obj.material);
    if (!rec) byMat.set(obj.material, rec = { tinted: [], plain: [] });
    if (obj.instanceColor) rec.tinted.push(obj);
    else rec.plain.push(obj);
  });
  byMat.forEach(function (rec, mat) {
    if (!rec.tinted.length || !rec.plain.length) return;
    const variant = cloneInstColorMat(mat);
    for (let i = 0; i < rec.tinted.length; i++) rec.tinted[i].material = variant;
  });
}

function fillInst(geo, mat, items, place) {
  if (!items.length) {
    fillInst.last = [];
    return null;
  }
  if (items.length > 48 && !fillInst.split) {
    const probe = new THREE.Object3D();
    const bins = new Map();
    for (let i = 0; i < items.length; i++) {
      probe.position.set(0, 0, 0);
      probe.rotation.set(0, 0, 0);
      probe.scale.set(1, 1, 1);
      place(probe, items[i]);
      const key = blockQuad(probe.position.x, probe.position.z);
      let bin = bins.get(key);
      if (!bin) bins.set(key, bin = []);
      bin.push(items[i]);
    }
    if (bins.size > 1) {
      fillInst.split = true;
      const made = [];
      let first = null;
      bins.forEach(function (bin) {
        const mesh = fillInst(geo, mat, bin, place);
        if (!first) first = mesh;
        const part = fillInst.last || [];
        for (let p = 0; p < part.length; p++) made.push(part[p]);
      });
      fillInst.split = false;
      fillInst.last = made;
      return first;
    }
  }
  let drawGeo = geo;
  if (items[0] && items[0].wave != null) {
    drawGeo = geo.clone();
    const ax = new Float32Array(items.length);
    for (let i = 0; i < items.length; i++) ax[i] = items[i].wave || 0;
    drawGeo.setAttribute("sheetAxis", new THREE.InstancedBufferAttribute(ax, 1));
  }
  let tinted = false;
  for (let i = 0; i < items.length; i++) {
    if (items[i] && items[i].tint) { tinted = true; break; }
  }
  const drawMat = (tinted && !Array.isArray(mat)) ? cloneInstColorMat(mat) : mat;
  const mesh = new THREE.InstancedMesh(drawGeo, drawMat, items.length);
  if (fillInst.goods) mesh.userData.goods = 1;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const dummy = new THREE.Object3D();
  items.forEach((it, i) => {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    place(dummy, it);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (items.some(it => it.az != null)) {
    const azs = new Float32Array(items.length);
    for (let i = 0; i < items.length; i++) azs[i] = items[i].az == null ? items[i].z : items[i].az;
    mesh.userData.pipeAz = azs;
  }
  if (fillInst.detail) mesh.userData.lod = "detail";
  if (fillInst.alley) {
    mesh.userData.alley = 1;
    mesh.userData.street = 1;
  }
  if (fillInst.cageProp) mesh.userData.cageProp = 1;
  if (tinted) {
    const col = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
    for (let i = 0; i < items.length; i++) {
      const t = items[i].tint || [1, 1, 1];
      col.setXYZ(i, t[0], t[1], t[2]);
    }
    mesh.instanceColor = col;
  }
  city.add(mesh);
  fillInst.last = [mesh];
  return mesh;
}

function placeBox(o, it) {
  o.position.set(it.x, it.y, it.z);
  o.scale.set(it.sx, it.sy, it.sz);
  if (it.rx || it.ry || it.rz) o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
}

function seatRoofClutter() {
  city.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const cache = new Map();
  let missed = 0;
  function hitY(planX, planZ, roofTop) {
    const key = planX.toFixed(3) + "," + planZ.toFixed(3);
    if (cache.has(key)) return cache.get(key);
    const azN = __bus.anchorNear(planX, planZ);
    const az = azN == null ? planZ : azN;
    origin.set(planX + SHEAR_K * az, 78, planZ);
    raycaster.set(origin, down);
    raycaster.far = 88;
    const hits = raycaster.intersectObjects(__bus.roofMeshes, false);
    let y = null;
    if (hits.length) {
      const hy = hits[0].point.y;
      if (Math.abs(hy - roofTop) <= 0.65) y = hy;
    }
    if (y == null) missed++;
    cache.set(key, y);
    return y;
  }
  function seat(list) {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const rx = it.rayX == null ? it.x : it.rayX;
      const rz = it.rayZ == null ? it.z : it.rayZ;
      const y = hitY(rx, rz, it.roofTop);
      if (y == null) {
        if (it._deck && it._block) {
          const idx = it._deck.blocks.indexOf(it._block);
          if (idx >= 0) it._deck.blocks.splice(idx, 1);
          if (it._stairhead) it._deck.stairhead = null;
        }
        continue;
      }
      it.y = y + (it.lift || 0);
      out.push(it);
    }
    return out;
  }
  ["yagi", "stair", "tank", "stand", "shed", "rpipe", "cyl", "cylStand", "pot", "line", "duct"].forEach(k => {
    __bus.roofQ[k] = seat(__bus.roofQ[k]);
  });
  clutterStats.missed = missed;
  clutterStats.roofs = __bus.roofMeshes.length;
  clutterStats.yagi = __bus.roofQ.yagi.length;
  clutterStats.roundTanks = __bus.roofQ.cyl.length;
  clutterStats.boxTanks = __bus.roofQ.tank.length;
}

function tagKit(mesh, kit) {
  const list = fillInst.last && fillInst.last.length ? fillInst.last : (mesh ? [mesh] : []);
  for (let i = 0; i < list.length; i++) if (list[i]) list[i].userData.kit = kit;
  return mesh;
}

function buildRoof() {
  seatRoofClutter();
  const before = city.children.length;
  const concrete = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("concrete"), color: 0x6a665e, roughness: 0.96, metalness: 0.02, clippingPlanes: __bus.clips });
  const galv = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("galv"), color: 0x7a766e, roughness: 0.92, metalness: 0.08, clippingPlanes: __bus.clips });
  const galvRust = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("rust"), color: 0x8a6858, roughness: 0.94, metalness: 0.06, clippingPlanes: __bus.clips });
  const standMat = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("angle"), color: 0x6a5a4e, roughness: 0.92, metalness: 0.08, clippingPlanes: __bus.clips });
  const aerial = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("rod"), color: 0x3a342e, roughness: 0.94, metalness: 0.06, clippingPlanes: __bus.clips });
  const potMat = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("pot"), color: 0x7a5848, roughness: 0.94, metalness: 0, clippingPlanes: __bus.clips });
  const leafMat = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("leaf"), color: 0x62744c, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
  const rpipeMat = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("pipe"), color: 0x746e66, roughness: 0.92, metalness: 0.04, clippingPlanes: __bus.clips });
  const shedMat = new THREE.MeshStandardMaterial({
    map: __bus.roofKitTexOf("shed"), color: 0x726c64, roughness: 0.94, metalness: 0.06, clippingPlanes: __bus.clips
  });
  // Shed ribs are 76 mm. A tank panel is 0.64 m. Stair grit is a few millimetres.
  // Aerials and angle iron are pitted at the size of the rod, not the tank.
  __bus.attachBoxTile(concrete, 0.4, 0.02, 0);
  __bus.attachTriTile(galv, 0.64);
  __bus.attachTriTile(galvRust, 0.64);
  __bus.attachTriTile(standMat, 0.06);
  __bus.attachTriTile(aerial, 0.032);
  __bus.attachPotClay(potMat);
  __bus.attachTriTile(leafMat, 0.11);
  __bus.attachTriTile(rpipeMat, 0.06);
  __bus.attachBoxTile(shedMat, 0.61, 0, 0);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const placeRound = (o, it) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.y = it.yaw || 0;
  };
  tagKit(fillInst(makeYagi(), aerial, __bus.roofQ.yagi, (o, it) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(it.lean, it.yaw, it.lean * 0.35);
    o.scale.set(1, it.sy || 1, 1);
  }), "yagi");
  // Detailed 1980s Kowloon Walled City concrete stairhead bulkhead (天台樓梯屋):
  // Unit-normalized to width=1, height=1, depth=1 (y in [0, 1], doorway on +Z face), scaled per instance.
  function makeStairheadBody() {
    const t = 0.085;
    const dw = 0.48, dh = 0.84;
    const pierW = (1 - dw) * 0.5;
    return mergedBoxes([
      // Left, right, and rear concrete walls
      { sx: t, sy: 0.94, sz: 1.0, x: -0.5 + t * 0.5, y: 0.47, z: 0 },
      { sx: t, sy: 0.94, sz: 1.0, x: 0.5 - t * 0.5, y: 0.47, z: 0 },
      { sx: 1.0 - t * 2, sy: 0.94, sz: t, x: 0, y: 0.47, z: -0.5 + t * 0.5 },
      // Front doorway piers & lintel (+Z face)
      { sx: pierW, sy: 0.94, sz: t, x: -0.5 + pierW * 0.5, y: 0.47, z: 0.5 - t * 0.5 },
      { sx: pierW, sy: 0.94, sz: t, x: 0.5 - pierW * 0.5, y: 0.47, z: 0.5 - t * 0.5 },
      { sx: dw, sy: 0.94 - dh, sz: t, x: 0, y: dh + (0.94 - dh) * 0.5, z: 0.5 - t * 0.5 },
      // Concrete doorway threshold sill step
      { sx: dw + 0.06, sy: 0.055, sz: 0.14, x: 0, y: 0.0275, z: 0.52 },
      // Overhanging cantilevered flat concrete rain-drip cap slab
      { sx: 1.14, sy: 0.065, sz: 1.14, x: 0, y: 0.9675, z: 0 }
    ]);
  }
  function makeStairheadVoid() {
    return mergedBoxes([
      // Recessed dark stairwell throat behind the doorway
      { sx: 0.46, sy: 0.80, sz: 0.04, x: 0, y: 0.44, z: 0.36 },
      { sx: 0.80, sy: 0.88, sz: 0.78, x: 0, y: 0.44, z: -0.02 }
    ]);
  }
  function makeStairheadTrim() {
    return mergedBoxes([
      // Steel doorframe jambs & head seated flush on the 0.055 concrete threshold sill
      { sx: 0.024, sy: 0.785, sz: 0.06, x: -0.230, y: 0.4475, z: 0.475 },
      { sx: 0.024, sy: 0.785, sz: 0.06, x: 0.230, y: 0.4475, z: 0.475 },
      { sx: 0.484, sy: 0.024, sz: 0.06, x: 0, y: 0.832, z: 0.475 },
      // Upper ventilation louvre strips (通花/百葉) on both side walls
      { sx: 0.025, sy: 0.028, sz: 0.44, x: -0.505, y: 0.82, z: -0.04 },
      { sx: 0.025, sy: 0.028, sz: 0.44, x: -0.505, y: 0.76, z: -0.04 },
      { sx: 0.025, sy: 0.028, sz: 0.44, x: 0.505, y: 0.82, z: -0.04 },
      { sx: 0.025, sy: 0.028, sz: 0.44, x: 0.505, y: 0.76, z: -0.04 },
      // Bulkhead light housing bracket above doorway
      { sx: 0.10, sy: 0.055, sz: 0.06, x: 0, y: 0.90, z: 0.515 }
    ]);
  }
  function makeStairheadShutDoor() {
    // Shut weathered iron door sized exactly to the clear steel doorframe ([-0.218, +0.218] x [0.055, 0.820]).
    return mergedBoxes([
      { sx: 0.436, sy: 0.765, sz: 0.028, x: 0, y: 0.4375, z: 0.475 },
      { sx: 0.36, sy: 0.022, sz: 0.018, x: 0, y: 0.44, z: 0.498 }
    ]);
  }
  function makeStairheadOpenDoor() {
    // Hinge-anchored unit door leaf (hinge at x=0, y in [0,1], leaf extends along -X) so open leaf matches opening width exactly.
    return mergedBoxes([
      { sx: 1.0, sy: 1.0, sz: 1.0, x: -0.5, y: 0.5, z: 0 }
    ]);
  }
  function makeStairheadLamp() {
    return mergedBoxes([
      { sx: 0.075, sy: 0.035, sz: 0.045, x: 0, y: 0.895, z: 0.53 }
    ]);
  }
  const placeStairhead = (o, it) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(0, it.yaw || 0, 0);
    o.scale.set(it.sx, it.sy, it.sz);
  };
  const placeStairheadOpenDoor = (o, it) => {
    const yaw = it.yaw || 0;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const lx = 0.224 * it.sx;
    const lz = 0.502 * it.sz;
    o.position.set(it.x + lx * cy + lz * sy, it.y + 0.055 * it.sy, it.z - lx * sy + lz * cy);
    // Swung open ~121 deg outward from the right hinge jamb, staying inside the exterior corner wall (x < 0.50).
    o.rotation.set(0, yaw + 2.12, 0);
    o.scale.set(0.436 * it.sx, 0.765 * it.sy, 0.045);
  };
  const stairVoidMat = __bus.shopMat("roof-stair-void", () => new THREE.MeshBasicMaterial({ color: 0x050505 }));
  const stairDoorMat = new THREE.MeshStandardMaterial({
    map: __bus.roofKitTexOf("galv"), color: 0x2f4338, roughness: 0.86, metalness: 0.16, clippingPlanes: __bus.clips
  });
  __bus.attachBoxTile(stairDoorMat, 0.55, 0.015, 0);
  const stairLampMat = __bus.solidMat("roofBulkheadLamp", 0xffd29a, 0.35, 0, 0.45, 1.5);
  const openStairs = __bus.roofQ.stair.filter(s => s.open);
  const shutStairs = __bus.roofQ.stair.filter(s => !s.open);
  tagKit(fillInst(makeStairheadBody(), concrete, __bus.roofQ.stair, placeStairhead), "stair");
  tagKit(fillInst(makeStairheadVoid(), stairVoidMat, __bus.roofQ.stair, placeStairhead), "stair");
  tagKit(fillInst(makeStairheadTrim(), standMat, __bus.roofQ.stair, placeStairhead), "stair");
  if (openStairs.length) {
    tagKit(fillInst(makeStairheadOpenDoor(), stairDoorMat, openStairs, placeStairheadOpenDoor), "stair");
    tagKit(fillInst(makeStairheadLamp(), stairLampMat, openStairs, placeStairhead), "stair");
  }
  if (shutStairs.length) {
    tagKit(fillInst(makeStairheadShutDoor(), stairDoorMat, shutStairs, placeStairhead), "stair");
  }
  tagKit(fillInst(unit, galv, __bus.roofQ.tank.filter(t => !t.rust), placeBox), "tank");
  tagKit(fillInst(unit, galvRust, __bus.roofQ.tank.filter(t => t.rust), placeBox), "tank");
  tagKit(fillInst(makeRectStand(), standMat, __bus.roofQ.stand, placeBox), "stand");
  // Detailed 1980s corrugated tin roof shack (天台鐵皮屋): corrugated walls, overhanging pitched tin lid,
  // weathered door, and barred side window.
  function makeRoofShedBody() {
    return mergedBoxes([
      { sx: 0.98, sy: 0.90, sz: 0.98, x: 0, y: 0.45, z: 0 }
    ]);
  }
  function makeRoofShedLid() {
    const g = new THREE.BoxGeometry(1.12, 0.045, 1.16);
    g.rotateX(0.065);
    g.translate(0, 0.935, 0.02);
    return g;
  }
  function makeRoofShedTrim() {
    return mergedBoxes([
      // Front doorway frame + weathered metal door leaf (+Z)
      { sx: 0.42, sy: 0.78, sz: 0.03, x: -0.14, y: 0.39, z: 0.495 },
      { sx: 0.46, sy: 0.035, sz: 0.05, x: -0.14, y: 0.79, z: 0.50 },
      // Barred ventilation window on front right & side wall
      { sx: 0.24, sy: 0.24, sz: 0.03, x: 0.28, y: 0.58, z: 0.495 },
      { sx: 0.03, sy: 0.24, sz: 0.34, x: 0.495, y: 0.58, z: 0.0 }
    ]);
  }
  const placeShed = (o, it) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(0, it.yaw || 0, 0);
    o.scale.set(it.sx, it.sy, it.sz);
  };
  if (__bus.roofQ.shed.length) {
    tagKit(fillInst(makeRoofShedBody(), shedMat, __bus.roofQ.shed, placeShed), "shed");
    tagKit(fillInst(makeRoofShedLid(), galvRust, __bus.roofQ.shed, placeShed), "shed");
    tagKit(fillInst(makeRoofShedTrim(), standMat, __bus.roofQ.shed, placeShed), "shed");
  }
  // Instanced galvanized exhaust ducts with base flange and angled rain hood (Kwong Ming St).
  function makeRoofDuct() {
    const hood = new THREE.BoxGeometry(1.24, 0.07, 1.24);
    hood.rotateX(0.12);
    hood.translate(0, 0.97, 0);
    return mergeGeos([
      mergedBoxes([
        { sx: 1.18, sy: 0.06, sz: 1.18, x: 0, y: 0.03, z: 0 },
        { sx: 0.96, sy: 0.86, sz: 0.96, x: 0, y: 0.48, z: 0 },
        { sx: 0.10, sy: 0.14, sz: 0.10, x: -0.42, y: 0.91, z: -0.42 },
        { sx: 0.10, sy: 0.14, sz: 0.10, x: 0.42, y: 0.91, z: -0.42 },
        { sx: 0.10, sy: 0.14, sz: 0.10, x: -0.42, y: 0.91, z: 0.42 },
        { sx: 0.10, sy: 0.14, sz: 0.10, x: 0.42, y: 0.91, z: 0.42 }
      ]),
      hood
    ]);
  }
  if (__bus.roofQ.duct.length) {
    tagKit(fillInst(makeRoofDuct(), galv, __bus.roofQ.duct, placeBox), "pipe");
  }
  tagKit(fillInst(unit, rpipeMat, __bus.roofQ.rpipe, placeBox), "pipe");
  tagKit(fillInst(makeRoundTank(), galv, __bus.roofQ.cyl.filter(t => !t.rust), placeRound), "tank");
  tagKit(fillInst(makeRoundTank(), galvRust, __bus.roofQ.cyl.filter(t => t.rust), placeRound), "tank");
  tagKit(fillInst(makeRoundStand(), standMat, __bus.roofQ.cylStand, placeRound), "stand");
  // Organic multi-frond rooftop foliage cluster replacing the solid cube bush.
  function makeRoofPlant() {
    const fronds = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (i % 2 ? 0.18 : 0);
      const h = i % 2 ? 0.24 : 0.18;
      const g = new THREE.BoxGeometry(0.065, h, 0.018);
      g.translate(0, h * 0.5, 0);
      g.rotateX(0.32 + (i % 2) * 0.14);
      g.rotateY(a);
      g.translate(Math.sin(a) * 0.035, 0, Math.cos(a) * 0.035);
      fronds.push(g);
    }
    return mergeGeos(fronds);
  }
  tagKit(fillInst(new THREE.CylinderGeometry(0.16, 0.14, 0.2, 8), potMat, __bus.roofQ.pot, (o, it) => o.position.set(it.x, it.y, it.z)), "pot");
  tagKit(fillInst(makeRoofPlant(), leafMat, __bus.roofQ.pot, (o, it) => {
    o.position.set(it.x, it.y + 0.08, it.z);
    o.rotation.y = (it.x * 3.1 + it.z * 2.7) % 6.28;
  }), "pot");
  const clothMap = __bus.roofKitTexOf("cloth");
  const cloths = [0x6a4036, 0x6e6860, 0x3e5254, 0x645438, 0x8a4e34, 0x3a5560].map(color => {
    const mat = new THREE.MeshStandardMaterial({
      map: clothMap, color, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(mat, 0.08, 0, 0);
    return mat;
  });
  const clothGeo = new THREE.BoxGeometry(0.4, 0.62, 0.045);
  const lineWires = [], linePosts = [], lineFoots = [];
  const lineCloths = cloths.map(() => []);
  __bus.roofQ.line.forEach(it => {
    const baseY = it.y - (it.lift || 1.18);
    const poleH = (it.lift || 1.18) + 0.06;
    lineWires.push({ x: it.x + it.len * 0.5, y: it.y, z: it.z, sx: it.len, sy: 0.018, sz: 0.018 });
    [it.x, it.x + it.len].forEach(px => {
      linePosts.push({ x: px, y: baseY + poleH * 0.5, z: it.z, sx: 0.032, sy: poleH, sz: 0.032 });
      lineFoots.push({ x: px, y: baseY + 0.045, z: it.z, sx: 0.16, sy: 0.09, sz: 0.16 });
    });
    const n = Math.min(3, Math.floor(it.len / 0.6));
    const step = it.len / (n + 1);
    for (let i = 0; i < n; i++) {
      const ci = Math.abs(i + Math.floor(it.x)) % cloths.length;
      // Garment height 0.62 centered at it.y - 0.31 -> top edge touches wire at it.y directly (0 mm air gap).
      lineCloths[ci].push({ x: it.x + step * (i + 1), y: it.y - 0.31, z: it.z, sx: 1, sy: 1, sz: 1 });
    }
  });
  if (lineWires.length) {
    tagKit(fillInst(unit, aerial, lineWires, placeBox), "line");
    tagKit(fillInst(unit, standMat, linePosts, placeBox), "line");
    tagKit(fillInst(unit, concrete, lineFoots, placeBox), "line");
    lineCloths.forEach((bucket, ci) => {
      if (bucket.length) tagKit(fillInst(clothGeo, cloths[ci], bucket, placeBox), "line");
    });
  }
  for (let i = before; i < city.children.length; i++) {
    const obj = city.children[i];
    if (!obj) continue;
    if (obj.isInstancedMesh) __bus.squareInstances(obj);
    else if (obj.isMesh || obj.isGroup) applySquare(obj, true);
    if (obj.userData && obj.userData.kit) obj.layers.set(2);
  }
}


function alleyConcrete() {
  return __bus.wornFloorTexture("alley");
}

function dressAlleys() {
  // Wet concrete, a channel along one wall, and the low ceiling of a metre lane.
  // The photographs are a sagging loom of cables, stained concrete down the
  // middle, iron gates, and pipes, posters, bags and drums against the plaster.
  // The walking line stays clear. Daylight stays at the crossings. Nothing is a
  // surveyed shopfront.
  const stain = alleyConcrete();
  stain.repeat.set(1, 1);
  const wearMat = new THREE.MeshStandardMaterial({
    map: stain, color: 0x6e6a64, roughness: 0.98, metalness: 0, clippingPlanes: __bus.clips
  });
  wearMat.userData.paveMat = 1;
  __bus.attachBoxTile(wearMat, 2.2, 0, 0);
  __bus.attachWetFloor(wearMat);
  const galv = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x6e6a64, roughness: 0.94, metalness: 0.04, clippingPlanes: __bus.clips });
  const pvc = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x625e58, roughness: 0.94, metalness: 0.02, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(galv, 0.32, 0.008, 0);
  __bus.attachBoxTile(pvc, 0.32, 0.008, 0);
  __bus.attachWetWall(galv);
  __bus.attachWetWall(pvc);
  const cable = new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 0.94, metalness: 0, clippingPlanes: __bus.clips });
  const loomMat = new THREE.MeshStandardMaterial({ color: 0x0e0c0a, roughness: 0.92, metalness: 0, clippingPlanes: __bus.clips });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x221c16, roughness: 0.9, metalness: 0, clippingPlanes: __bus.clips });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xd8d0b4, emissive: new THREE.Color(0xd8d0b4), emissiveIntensity: 0.38,
    roughness: 0.32, clippingPlanes: __bus.clips
  });
  __bus.shopGlow.push({ mat: tubeMat, day: 0.42, night: 1.65 });
  const warmTube = new THREE.MeshStandardMaterial({
    color: 0xf0d2a4, emissive: new THREE.Color(0xf0d2a4), emissiveIntensity: 0.4,
    roughness: 0.35, clippingPlanes: __bus.clips
  });
  __bus.shopGlow.push({ mat: warmTube, day: 0.38, night: 1.5 });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0x2a2724, transparent: true, opacity: 0.58, side: THREE.DoubleSide,
    roughness: 0.9, clippingPlanes: __bus.clips
  });
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x142226, transparent: true, opacity: 0.72, roughness: 0.08, metalness: 0.42,
    depthWrite: false, clippingPlanes: __bus.clips
  });
  function alleyWoodMap() {
    return __bus.plainWear(64, 64, (g, w, h) => {
      g.fillStyle = "#3e2e22";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(48,32,18,0.5)";
      g.lineWidth = 1;
      for (let y = 2; y < h; y += 5) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y + (y % 3));
        g.stroke();
      }
      g.strokeStyle = "rgba(32,22,12,0.85)";
      g.lineWidth = 3;
      g.strokeRect(1.5, 1.5, w - 3, h - 3);
      g.fillStyle = "rgba(24,18,12,0.32)";
      g.fillRect(8, 22, 30, 16);
      g.fillStyle = "rgba(120,90,50,0.16)";
      g.fillRect(40, 8, 14, 28);
    });
  }
  function hessianMap() {
    return __bus.plainWear(64, 64, (g, w, h) => {
      g.fillStyle = "#4e4436";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        g.fillStyle = y % 6 === 0 ? "rgba(48,36,22,0.32)" : "rgba(230,214,186,0.1)";
        g.fillRect(0, y, w, 1);
      }
      for (let x = 0; x < w; x += 4) {
        g.fillStyle = "rgba(42,32,20,0.16)";
        g.fillRect(x, 0, 1, h);
      }
      g.fillStyle = "rgba(36,28,18,0.38)";
      g.fillRect(10, 16, 24, 18);
      g.fillRect(34, 38, 16, 14);
    });
  }
  function bagFilmMap() {
    return __bus.plainWear(48, 48, (g, w, h) => {
      g.fillStyle = "#5c564e";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,248,236,0.14)";
      g.fillRect(3, 4, w - 8, 2);
      g.fillStyle = "rgba(36,28,20,0.26)";
      g.fillRect(8, 14, 18, 14);
      g.fillRect(26, 26, 14, 10);
      g.strokeStyle = "rgba(48,38,28,0.45)";
      g.strokeRect(1.5, 1.5, w - 3, h - 3);
    });
  }
  function enamelMap() {
    return __bus.plainWear(32, 64, (g, w, h) => {
      g.fillStyle = "#6e6860";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(28,22,16,0.4)";
      g.fillRect(0, 0, w, 6);
      g.fillRect(0, h - 8, w, 8);
      for (let y = 12; y < h - 12; y += 8) {
        g.fillStyle = "rgba(90,70,48,0.16)";
        g.fillRect(0, y, w, 2);
      }
      g.fillStyle = "rgba(48,32,20,0.38)";
      g.fillRect(5, 18, 9, 24);
      g.fillStyle = "rgba(70,80,74,0.2)";
      g.fillRect(18, 28, 10, 16);
    });
  }
  function drumSkinMap() {
    return __bus.plainWear(32, 64, (g, w, h) => {
      g.fillStyle = "#4a3c32";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#3e3630";
      g.fillRect(0, 0, w, 5);
      g.fillRect(0, h - 6, w, 6);
      g.fillStyle = "rgba(92,48,28,0.4)";
      g.fillRect(0, 16, w, 12);
      g.fillStyle = "rgba(28,22,16,0.35)";
      g.fillRect(3, 8, 5, h - 16);
      for (let y = 8; y < h - 8; y += 4) {
        g.fillStyle = "rgba(40,32,24,0.16)";
        g.fillRect(0, y, w, 1);
      }
    });
  }
  function paperStainMap() {
    return __bus.plainWear(48, 64, (g, w, h) => {
      g.fillStyle = "#6a5c48";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(48,36,24,0.2)";
      for (let y = 6; y < h; y += 7) g.fillRect(4, y, w - 10, 1);
      g.fillStyle = "rgba(36,26,16,0.32)";
      g.fillRect(0, 0, w, 5);
      g.fillRect(6, 20, 18, 14);
      g.fillStyle = "rgba(80,36,28,0.22)";
      g.fillRect(26, 40, 14, 12);
      g.fillStyle = "rgba(40,48,36,0.16)";
      g.fillRect(4, 46, 16, 10);
    });
  }
  const woodTex = alleyWoodMap();
  const crateMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.9, metalness: 0, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(crateMat, 0.2, 0.012, 0);
  const plateMat = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x625e58, roughness: 0.94, metalness: 0.06, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(plateMat, 0.22, 0, 0);
  const paperMat = new THREE.MeshStandardMaterial({ map: paperStainMap(), color: 0xffffff, roughness: 0.94, metalness: 0, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(paperMat, 0.28, 0, 0);
  const dampMat = new THREE.MeshStandardMaterial({
    color: 0x12110e, transparent: true, opacity: 0.46, roughness: 0.42, metalness: 0.06,
    depthWrite: false, clippingPlanes: __bus.clips
  });
  const drainMat = new THREE.MeshStandardMaterial({
    color: 0x161412, roughness: 0.78, metalness: 0.02,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    clippingPlanes: __bus.clips
  });
  const soffitMat = new THREE.MeshStandardMaterial({ color: 0x221e1c, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
  const plankMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x8a7a68, roughness: 0.94, metalness: 0, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(plankMat, 0.22, 0.008, 0);
  const zincMat = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x645e58, roughness: 0.94, metalness: 0.04, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(zincMat, 0.28, 0, 0);
  const greenTube = new THREE.MeshStandardMaterial({
    color: 0xc5d2c0, emissive: new THREE.Color(0xaebda8), emissiveIntensity: 0.28,
    roughness: 0.48, clippingPlanes: __bus.clips
  });
  __bus.shopGlow.push({ mat: greenTube, day: 0.26, night: 1.15 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xc43a2a, emissive: new THREE.Color(0xff3a28), emissiveIntensity: 0.55,
    roughness: 0.48, clippingPlanes: __bus.clips
  });
  __bus.shopGlow.push({ mat: lanternMat, day: 0.22, night: 1.4 });
  function ironGateMap() {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = "#1c1a18";
    g.fillRect(0, 0, 128, 7);
    g.fillRect(0, 121, 128, 7);
    for (let i = 0; i < 8; i++) {
      const x = i * 16 + 3;
      g.fillStyle = i % 4 === 0 ? "#5c4034" : "#2c2a28";
      g.fillRect(x, 0, 4, 128);
      g.fillStyle = "rgba(186,176,160,0.35)";
      g.fillRect(x, 0, 1, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }
  function alleyBoardMap() {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 96;
    const g = c.getContext("2d");
    g.fillStyle = "#cbbba4";
    g.fillRect(0, 0, 64, 96);
    g.fillStyle = "rgba(42,32,24,0.22)";
    g.fillRect(0, 0, 64, 96);
    g.fillStyle = "#241c16";
    for (let col = 0; col < 2; col++) {
      const x = 10 + col * 26;
      for (let i = 0; i < 4; i++) g.fillRect(x, 10 + i * 18, 14, 11);
    }
    g.fillStyle = "rgba(90,36,28,0.7)";
    g.fillRect(40, 74, 12, 10);
    g.strokeStyle = "rgba(60,48,36,0.55)";
    g.strokeRect(2.5, 2.5, 59, 91);
    g.fillStyle = "rgba(36,28,18,0.28)";
    g.fillRect(0, 0, 10, 96);
    g.fillStyle = "rgba(70,54,32,0.3)";
    g.fillRect(0, 78, 64, 18);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }
  const gateMat = new THREE.MeshStandardMaterial({
    map: ironGateMap(), color: 0xffffff, roughness: 0.72, metalness: 0.34,
    alphaTest: 0.45, side: THREE.DoubleSide, clippingPlanes: __bus.clips
  });
  __bus.attachBoxTile(gateMat, 0.72, 0, 0);
  const signBoardMat = new THREE.MeshStandardMaterial({
    map: alleyBoardMap(), color: 0xffffff, roughness: 0.9, metalness: 0, clippingPlanes: __bus.clips
  });
  const ragMat = new THREE.MeshStandardMaterial({ map: __bus.clothWearMap(), color: 0xffffff, roughness: 0.94, metalness: 0, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(ragMat, 0.18, 0, 0);
  const drumMat = new THREE.MeshStandardMaterial({ map: drumSkinMap(), color: 0xffffff, roughness: 0.78, metalness: 0.08, clippingPlanes: __bus.clips });
  const pipes = { galv: [], pvc: [], cable: [], tube: [], warm: [] };
  const bits = { grate: [], puddle: [], plate: [], paper: [], board: [], damp: [], scrap: [] };
  const flyers = [];
  const goods = { bucket: [], sack: [], bag: [], crate: [], sheet: [], drum: [], rag: [] };
  const gates = [];
  const signs = [];
  const lanterns = [];
  let lowHung = 0;
  const bucketMat = new THREE.MeshStandardMaterial({ map: enamelMap(), color: 0xffffff, roughness: 0.58, metalness: 0.06, clippingPlanes: __bus.clips });
  const sackMat = new THREE.MeshStandardMaterial({ map: hessianMap(), color: 0xffffff, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(sackMat, 0.16, 0, 0);
  const bagMat = new THREE.MeshStandardMaterial({ map: bagFilmMap(), color: 0xffffff, roughness: 0.72, metalness: 0.02, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(bagMat, 0.14, 0, 0);
  const drains = [];
  const cross = { galv: [], cable: [], loom: [], cord: [], tube: [], warm: [], green: [], soffit: [], plank: [], zinc: [] };
  const fittings = [[9.75, 48], [57.75, 82], [104.25, 100], [138.75, 52], [180.75, 72], [160, 95.25]];
  function nearFitting(x, z) {
    for (let i = 0; i < fittings.length; i++) {
      const dx = x - fittings[i][0], dz = z - fittings[i][1];
      if (dx * dx + dz * dz < 4.8) return true;
    }
    return false;
  }
  // A north–south run is sliced so each piece can sit square against the row beside it.
  function addBox(w, h, d, x, y, z, mat, receive) {
    const limit = 2.4;
    if (d > limit + 0.35) {
      const n = Math.ceil(d / limit);
      const sz = d / n;
      let z0 = z - d / 2 + sz / 2;
      for (let i = 0; i < n; i++) {
        addBox(w, h, sz, x, y, z0, mat, receive);
        z0 += sz;
      }
      return;
    }
    if (w > limit + 0.35) {
      const n = Math.ceil(w / limit);
      const sw = w / n;
      let x0 = x - w / 2 + sw / 2;
      for (let i = 0; i < n; i++) {
        addBox(sw, h, d, x0, y, z, mat, receive);
        x0 += sw;
      }
      return;
    }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = !!receive;
    mesh.castShadow = false;
    mesh.userData.street = 1;
    if (mat === wearMat) mesh.userData.pave = 1;
    city.add(mesh);
  }
  // Site slab top is 0.275. Alley concrete sits on it; walker soles clear about 0.286.
  const TOP = 0.285;
  // A standing crown is about 1.95, and a shoulder pole rides lower than that.
  // Cables, tubes and boards stay above this so they clear the people in the lane.
  const HEAD = 2.16;
  function inAnyVoid(x, z) {
    for (let i = 0; i < VOIDS.length; i++) {
      const q = VOIDS[i];
      if (q.court || q.notch) continue;
      if (x > q.x + 0.04 && x < q.x2 - 0.04 && z > q.z + 0.04 && z < q.z2 - 0.04) return true;
    }
    return false;
  }
  const apronParts = [];
  VOIDS.forEach((v, vi) => {
    if (v.court || v.notch) return;
    if (v.apron) {
      const aw = (v.x2 - v.x) + 0.24;
      const ad = (v.z2 - v.z) + 0.24;
      apronParts.push({ sx: aw, sy: 0.02, sz: ad, x: (v.x + v.x2) * 0.5, y: TOP - 0.0108, z: (v.z + v.z2) * 0.5 });
      return;
    }
    const dx = v.x2 - v.x, dz = v.z2 - v.z;
    const thick = Math.min(dx, dz), long = Math.max(dx, dz);
    if (thick > 6 || long < (v.link ? 3 : 8)) return;
    const ns = dx < dz;
    const cx = (v.x + v.x2) / 2, cz = (v.z + v.z2) / 2;
    const sideA = ns ? v.x : v.z;
    const sideB = ns ? v.x2 : v.z2;
    const wallA = sideA - 0.2;
    const wallB = sideB + 0.2;
    const drainC = wallA + 0.16;
    const slab0 = wallA + 0.02;
    const slab1 = wallB - 0.02;
    const slabC = (slab0 + slab1) / 2;
    const slabSpan = slab1 - slab0;
    if (slabSpan < 0.35) return;
    const lift = (vi % 3) * 0.0004;
    const paveY = TOP - 0.01 + lift;
    const along0 = (ns ? v.z : v.x) + 0.15;
    const along1 = (ns ? v.z2 : v.x2) - 0.15;
    let spans = [[along0, along1]];
    if (ns && Math.abs(cx - 57.75) < 1.2) {
      const cut0 = 73.4, cut1 = 75.1;
      const next = [];
      spans.forEach(s => {
        if (s[1] <= cut0 || s[0] >= cut1) { next.push(s); return; }
        if (s[0] < cut0) next.push([s[0], cut0]);
        if (s[1] > cut1) next.push([cut1, s[1]]);
      });
      spans = next.filter(s => s[1] > s[0] + 1);
    }
    spans.forEach(span => {
      const len = span[1] - span[0];
      const midA = (span[0] + span[1]) / 2;
      addBox(ns ? slabSpan : len, 0.02, ns ? len : slabSpan, ns ? slabC : midA, paveY, ns ? midA : slabC, wearMat, true);
    });
    const rng = roofRand(cx, cz, 0x71 + vi);
    // New alley detail draws on its own sequence so the pipes and covers stay put.
    const weave = roofRand(cx + 1.7, cz + 2.3, 0xC0A7);
    const narrow = thick < 2.45;
    const wide = thick >= 3.15;
    const nearWell = Math.abs(cx - 57.75) < 1.2;
    function wallPos(side, inset, along) {
      const c = side < 0 ? sideA + inset : sideB - inset;
      return ns ? { x: c, z: along } : { x: along, z: c };
    }
    // Ground-floor plaster steps back from the lot line. A loose board
    // placed on the line hangs in the walkway once the row shear is applied.
    function leanOn(box) {
      box.face = ns ? "x" : "z";
      const depth = ns ? box.sx : box.sz;
      box.hold = -0.50 + depth * 0.5;
      return box;
    }
    // A pile on the concrete uses the same bite as a grounded box, including
    // the pieces stacked above the first, so the top bag stays in the lane.
    function plant(box) {
      leanOn(box);
      const depth = ns ? Math.abs(box.sx) : Math.abs(box.sz);
      box.hold = depth * 0.5 + (Math.abs(box.sy) < 0.12 ? 0.18 : 0.08);
      box.pile = 1;
      return box;
    }
    function wallHolds(side, along) {
      const p = wallPos(side, 0.12, along);
      const out = wallPos(side, -0.45, along);
      return inAnyVoid(p.x, p.z) && !inAnyVoid(out.x, out.z);
    }
    function pushRun(kind, side, y, along, len) {
      const p = wallPos(side, 0.08, along);
      const t = kind === "cable" ? 0.028 : 0.042;
      pipes[kind].push({
        x: p.x, y, z: p.z,
        sx: ns ? t : len,
        sy: t,
        sz: ns ? len : t
      });
    }
    function pushRunClipped(kind, side, y, a0, a1) {
      const marks = [];
      for (let a = a0; a <= a1; a += 0.9) marks.push(a);
      if (marks.length && a1 - marks[marks.length - 1] > 0.25) marks.push(a1);
      let seg0 = null;
      let prev = null;
      marks.forEach(a => {
        if (wallHolds(side, a)) {
          if (seg0 == null) seg0 = a;
        } else if (seg0 != null) {
          if (prev - seg0 > 1.15) pushRun(kind, side, y, (seg0 + prev) / 2, prev - seg0);
          seg0 = null;
        }
        prev = a;
      });
      if (seg0 != null && prev - seg0 > 1.15) pushRun(kind, side, y, (seg0 + prev) / 2, prev - seg0);
    }
    function pushDrain(a0, a1) {
      const marks = [];
      for (let a = a0; a <= a1; a += 0.9) marks.push(a);
      if (marks.length && a1 - marks[marks.length - 1] > 0.25) marks.push(a1);
      let seg0 = null;
      let prev = null;
      marks.forEach(a => {
        if (wallHolds(-1, a)) {
          if (seg0 == null) seg0 = a;
        } else if (seg0 != null) {
          if (prev - seg0 > 1.4) {
            const mid = (seg0 + prev) / 2;
            const p = wallPos(-1, 0.1, mid);
            const len = prev - seg0;
            drains.push({
              x: p.x, y: TOP + 0.008, z: p.z,
              sx: ns ? 0.18 : len, sy: 0.006, sz: ns ? len : 0.18
            });
          }
          seg0 = null;
        }
        prev = a;
      });
      if (seg0 != null && prev - seg0 > 1.4) {
        const mid = (seg0 + prev) / 2;
        const p = wallPos(-1, 0.1, mid);
        const len = prev - seg0;
        drains.push({
          x: p.x, y: TOP + 0.008, z: p.z,
          sx: ns ? 0.18 : len, sy: 0.006, sz: ns ? len : 0.18
        });
      }
    }
    // A crossing service is measured to the two walls and let into each face.
    function spanBox(list, y, along, lenAlong, sy) {
      const g = laneSpan(ns, ns ? cx : cz, along, thick, Math.max(0, lenAlong * 0.45 - 0.05));
      if (!g) return false;
      if (ns) list.push({ x: g.x, y, z: g.z, az: g.az, sx: g.span, sy, sz: lenAlong });
      else list.push({ x: g.x, y, z: g.z, az: g.az, sx: lenAlong, sy, sz: g.span });
      return true;
    }
    function hangTube(list, y, along, run) {
      // `run` is the lamp, along the lane. `y` is where its top meets the
      // cover. The tube bites into the cover and sits in a metal channel,
      // so it is part of that slab. The gap between the walls used to be
      // the length, and the fitting was a white bar in open air.
      const len = Math.max(0.08, run);
      const g = laneSpan(ns, ns ? cx : cz, along, thick, Math.max(0, len * 0.45 - 0.05));
      if (!g || nearFitting(g.x, g.z)) return false;
      const yy = y + 0.012;
      if (ns) list.push({ x: g.x, y: yy, z: g.z, az: g.az, sx: 0.07, sy: 0.05, sz: len });
      else list.push({ x: g.x, y: yy, z: g.z, az: g.az, sx: len, sy: 0.05, sz: 0.07 });
      const trayY = yy + 0.02;
      if (ns) cross.zinc.push({ x: g.x, y: trayY, z: g.z, az: g.az, sx: 0.09, sy: 0.04, sz: len + 0.04 });
      else cross.zinc.push({ x: g.x, y: trayY, z: g.z, az: g.az, sx: len + 0.04, sy: 0.04, sz: 0.09 });
      return true;
    }
    // A crossing wire sags. Each piece is measured across the same gap, so both
    // ends still bite the plaster and a junction stays empty.
    function sagStrand(list, yWall, along, drop, gauge, skew, dice, floorY) {
      const roll = dice || weave;
      let slide = skew || 0;
      let g = laneSpan(ns, ns ? cx : cz, along, thick, Math.abs(slide) * 0.5 + 0.04);
      if (!g && slide) {
        slide = 0;
        g = laneSpan(ns, ns ? cx : cz, along, thick, 0.04);
      }
      if (!g) return false;
      const floor = floorY == null ? HEAD : floorY;
      const room = yWall - floor;
      const droop = Math.max(0.03, Math.min(drop, Math.max(0.03, room)));
      const n = 4;
      const seg = g.span / n;
      const sagAt = t => Math.pow(Math.sin(Math.PI * t), 0.72);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) * 0.5;
        const y = yWall - droop * sagAt(tm);
        const y0 = yWall - droop * sagAt(t0);
        const y1 = yWall - droop * sagAt(t1);
        const off = (tm - 0.5) * g.span;
        const dz = slide / n;
        const horiz = Math.hypot(seg, dz);
        const lift = Math.atan2(y1 - y0, horiz);
        if (ns) {
          list.push({
            x: g.x + off, y, z: g.z + (tm - 0.5) * slide, az: g.az,
            sx: horiz + 0.028, sy: gauge, sz: gauge,
            ry: -Math.atan2(dz, seg), rz: lift
          });
        } else {
          list.push({
            x: g.x + (tm - 0.5) * slide, y, z: g.z + off, az: g.az,
            sx: gauge, sy: gauge, sz: horiz + 0.028,
            rx: -lift, ry: Math.atan2(dz, seg)
          });
        }
      }
      if (droop > 0.12 && roll() > 0.62) {
        const yLow = yWall - droop;
        let drip = 0.1 + roll() * 0.22;
        const under = yLow - floor;
        if (under > 0.06) {
          drip = Math.min(drip, under);
          list.push({
            x: g.x, y: yLow - drip * 0.5, z: g.z, az: g.az,
            sx: gauge * 0.85, sy: drip, sz: gauge * 0.85
          });
        }
      }
      return true;
    }
    function loomAlong(list, y, a0, a1, side) {
      let seg0 = null;
      let prev = null;
      function flush(from, to) {
        if (to - from < 1.2) return;
        let a = from;
        while (a < to - 0.15) {
          const len = Math.min(2.15, to - a);
          const mid = a + len / 2;
          const g = laneSpan(ns, ns ? cx : cz, mid, thick, Math.min(0.4, len * 0.42));
          if (g) {
            const shift = side * Math.min(0.22, thick * 0.16);
            const wobble = (weave() - 0.5) * 0.16;
            if (ns) list.push({ x: g.x + shift, y: y + wobble, z: mid, az: g.az, sx: 0.018, sy: 0.018, sz: len });
            else list.push({ x: mid, y: y + wobble, z: g.z + shift, az: g.az, sx: len, sy: 0.018, sz: 0.018 });
          }
          a += len;
        }
      }
      for (let a = a0; a <= a1 + 0.01; a += 1.15) {
        const held = laneSpan(ns, ns ? cx : cz, Math.min(a, a1), thick, 0.2);
        if (held) {
          if (seg0 == null) seg0 = Math.min(a, a1);
        } else if (seg0 != null) {
          flush(seg0, prev);
          seg0 = null;
        }
        prev = Math.min(a, a1);
        if (a >= a1) break;
      }
      if (seg0 != null && prev != null) flush(seg0, prev);
    }
    function weaveCanopy(a0, a1) {
      const tight = thick < 2.45;
      const step = tight ? 0.42 : 1.25;
      for (let t = a0 + 0.15; t < a1 - 0.12; t += step) {
        const nStrand = tight ? 4 + (weave() * 4 | 0) : 2 + (weave() * 2 | 0);
        for (let s = 0; s < nStrand; s++) {
          const along = t + (weave() - 0.5) * 0.36;
          const yWall = (tight ? HEAD + 0.28 : 2.78) + weave() * (tight ? 0.62 : 0.4);
          const drop = (tight ? 0.06 : 0.04) + weave() * (tight ? 0.32 : 0.16);
          const gauge = weave() > 0.92 ? 0.02 : 0.009 + weave() * 0.007;
          const skew = (weave() - 0.5) * (tight ? 0.95 : 0.4);
          const roll = weave();
          const list = roll < 0.72 ? cross.cable : roll < 0.9 ? cross.loom : cross.cord;
          // The wires are the canopy. A bare tube at mid-span sat above the
          // sag and read as a white bar with nothing holding it.
          sagStrand(list, yWall, along, drop, gauge, skew);
        }
      }
      loomAlong(cross.cable, tight ? 2.58 : 3.02, a0, a1, -1);
      loomAlong(cross.loom, tight ? 2.86 : 3.2, a0, a1, 1);
    }
    // A wire counts only when it actually reaches the other building. A run
    // stapled to one wall does not close the gap.
    function spansAcross(o) {
      if (ns) return o.sx > o.sz * 1.8 && o.sx > 0.12;
      return o.sz > o.sx * 1.8 && o.sz > 0.12;
    }
    function wireNear(along, rad) {
      const band = thick * 0.75 + 0.45;
      const lists = [cross.cable, cross.loom, cross.cord];
      for (let li = 0; li < lists.length; li++) {
        const list = lists[li];
        for (let i = list.length - 1; i >= 0; i--) {
          const o = list[i];
          if (!spansAcross(o)) continue;
          const da = ns ? Math.abs(o.z - along) : Math.abs(o.x - along);
          if (da > rad) continue;
          const dc = ns ? Math.abs(o.x - cx) : Math.abs(o.z - cz);
          if (dc < band) return true;
        }
      }
      return false;
    }
    // Bare stretches of a narrow lane get the same tangled crossing the dense
    // slots already have. The strands leave the plaster above the shopfront
    // and sag to the opposite face. Own dice, so the first loom stays put.
    function tangleGap(a0, a1, dice) {
      const tightLane = thick < 2.45;
      const step = tightLane ? 0.58 : 0.72;
      const reach = tightLane ? 0.3 : 0.36;
      for (let t = a0 + 0.18; t < a1 - 0.12; t += step) {
        if (wireNear(t, reach)) continue;
        if (dice() < 0.05) continue;
        const nStrand = tightLane ? 5 + (dice() * 3 | 0) : 4 + (dice() * 3 | 0);
        for (let s = 0; s < nStrand; s++) {
          const along = t + (dice() - 0.5) * 0.34;
          const yWall = HEAD + 0.18 + dice() * 0.95;
          const drop = 0.06 + dice() * (tightLane ? 0.34 : 0.22);
          const gauge = 0.008 + dice() * 0.011;
          const skew = (dice() - 0.5) * (tightLane ? 1.15 : 1.25);
          const roll = dice();
          const list = roll < 0.68 ? cross.cable : roll < 0.88 ? cross.loom : cross.cord;
          sagStrand(list, yWall, along, drop, gauge, skew, dice, HEAD);
        }
      }
    }
    // Rubbish along the skirting of a narrow lane. The centre of the pour
    // stays the walking line: a metre lane keeps the drain side clear, and
    // nothing is laid where a pile, a gate or a shop mouth already sits.
    // Own dice, so the buckets and the first piles stay put.
    function litterBase(a0, a1, dice) {
      if (!narrow || thick < 0.85) return;
      const room = thick * 0.5 - 0.38;
      if (room < 0.05) return;
      const depthCap = Math.min(0.16, room);
      const bulky = depthCap >= 0.1 && thick >= 1.15;
      function clearOf(x, z) {
        if (Math.hypot(x - 57.75, z - 74.25) < 2.4) return false;
        if (Math.hypot(x - 21.2, z - 99) < 1.8) return false;
        if (x > TEMPLE_X - 0.4 && x < TEMPLE_X + TEMPLE_W + 0.4 && z > TEMPLE_Z - 1.2 && z < TEMPLE_Z + TEMPLE_D + 1.2) return false;
        if (nearFitting(x, z)) return false;
        for (let i = 0; i < __bus.laneMouths.length; i++) {
          const m = __bus.laneMouths[i];
          const da = m.along === "x" ? Math.abs(x - m.x) : Math.abs(z - m.z);
          const dc = m.along === "x" ? Math.abs(z - m.z) : Math.abs(x - m.x);
          if (da < m.half && dc < 0.42) return false;
        }
        return true;
      }
      function busy(x, z, rad) {
        const r2 = rad * rad;
        const lists = [bits.grate, bits.puddle, bits.paper, bits.board, bits.plate, bits.scrap, goods.bucket, goods.sack, goods.bag, goods.crate, goods.sheet, goods.drum, goods.rag, gates];
        for (let li = 0; li < lists.length; li++) {
          const list = lists[li];
          for (let i = list.length - 1; i >= 0; i--) {
            const o = list[i];
            const dx = x - o.x, dz = z - o.z;
            if (dx * dx + dz * dz < r2) return true;
          }
        }
        return false;
      }
      let side = dice() > 0.5 ? 1 : -1;
      const step = thick < 1.4 ? 0.58 : 0.74;
      for (let t = a0 + 0.26; t < a1 - 0.2; t += step * (0.7 + dice() * 0.5)) {
        if (dice() < 0.16) continue;
        let use = thick < 1.55 ? 1 : (side = -side);
        if (!wallHolds(use, t)) {
          if (thick < 1.55) continue;
          use = -use;
          if (!wallHolds(use, t)) continue;
        }
        const p = wallPos(use, 0.05, t);
        if (!clearOf(p.x, p.z) || busy(p.x, p.z, 0.26)) continue;
        const pick = dice();
        const tone = dice();
        // Stay on the alley pour, just in from the lot line. Seating these
        // onto a recessed shop front dropped them off the slab.
        function lay(box, depth) {
          const q = wallPos(use, depth * 0.5 + 0.02, ns ? box.z : box.x);
          box.x = q.x;
          box.z = q.z;
          return box;
        }
        if (!bulky || pick < 0.48) {
          const n = 1 + (dice() > 0.52 ? 1 : 0) + (dice() > 0.84 ? 1 : 0);
          for (let s = 0; s < n; s++) {
            const along = t + (dice() - 0.5) * 0.2;
            if (!wallHolds(use, along)) continue;
            const len = 0.12 + dice() * 0.18;
            const w = Math.min(depthCap, 0.045 + dice() * 0.05);
            const spot = wallPos(use, w * 0.5 + 0.02, along);
            if (!clearOf(spot.x, spot.z) || busy(spot.x, spot.z, 0.11)) continue;
            if (dice() < 0.58) {
              bits.scrap.push(lay({
                x: spot.x, y: TOP + 0.01, z: spot.z,
                sx: ns ? w : len, sy: 0.008, sz: ns ? len : w,
                tint: tone < 0.5 ? [0.42, 0.32, 0.22] : [0.34, 0.3, 0.24]
              }, w));
            } else {
              bits.paper.push(lay({
                x: spot.x, y: TOP + 0.008, z: spot.z,
                sx: ns ? w : len, sy: 0.008, sz: ns ? len : w,
                tint: tone < 0.4 ? [0.72, 0.64, 0.5] : tone < 0.72 ? [0.58, 0.52, 0.42] : [0.78, 0.76, 0.68]
              }, w));
            }
          }
        } else if (pick < 0.7) {
          const bh = 0.07 + dice() * 0.05;
          const bw = Math.min(depthCap, 0.09 + dice() * 0.05);
          const spot = wallPos(use, bw * 0.5 + 0.02, t);
          goods.bag.push(lay({
            x: spot.x, y: TOP + bh / 2, z: spot.z,
            sx: ns ? bw : 0.1, sy: bh, sz: ns ? 0.1 : bw,
            tint: tone < 0.34 ? [0.76, 0.58, 0.38] : tone < 0.67 ? [0.7, 0.72, 0.66] : [0.5, 0.52, 0.46]
          }, bw));
        } else if (pick < 0.86) {
          const sh = 0.06 + dice() * 0.04;
          const sw = Math.min(depthCap, 0.11 + dice() * 0.04);
          const spot = wallPos(use, sw * 0.5 + 0.02, t);
          goods.sack.push(lay({
            x: spot.x, y: TOP + sh / 2, z: spot.z,
            sx: ns ? sw : 0.09, sy: sh, sz: ns ? 0.09 : sw,
            tint: tone < 0.5 ? [0.68, 0.58, 0.44] : [0.8, 0.76, 0.66]
          }, sw));
        } else if (thick >= 1.5) {
          const ch = 0.09 + dice() * 0.05;
          const cw = Math.min(depthCap, 0.11 + dice() * 0.04);
          const spot = wallPos(use, cw * 0.5 + 0.02, t);
          goods.crate.push(lay({
            x: spot.x, y: TOP + ch / 2, z: spot.z,
            sx: ns ? cw : 0.1, sy: ch, sz: ns ? 0.1 : cw
          }, cw));
        } else {
          const rh = 0.035 + dice() * 0.02;
          const rw = Math.min(depthCap, 0.08 + dice() * 0.04);
          const rl = 0.12 + dice() * 0.1;
          const spot = wallPos(use, rw * 0.5 + 0.02, t);
          goods.rag.push(lay({
            x: spot.x, y: TOP + rh / 2, z: spot.z,
            sx: ns ? rw : rl, sy: rh, sz: ns ? rl : rw,
            tint: tone < 0.5 ? [0.4, 0.38, 0.32] : [0.5, 0.32, 0.28]
          }, rw));
        }
      }
    }
    function dampCentre(a0, a1) {
      for (let a = a0 + 0.25; a < a1 - 0.25; a += 1.55 + weave() * 1.15) {
        const len = 0.85 + weave() * 1.35;
        const w = 0.16 + weave() * 0.26;
        const mid = Math.min(a1 - 0.2, a + len * 0.35);
        const g = laneSpan(ns, ns ? cx : cz, mid, thick, 0.12);
        if (!g) continue;
        const slide = (weave() - 0.5) * Math.min(0.2, thick * 0.1);
        if (ns) bits.damp.push({ x: g.x + slide, y: 0.298, z: mid, az: g.az, sx: w, sy: 0.002, sz: len });
        else bits.damp.push({ x: mid, y: 0.298, z: g.z + slide, az: g.az, sx: len, sy: 0.002, sz: w });
        if (weave() > 0.8) {
          weave();
          weave();
        }
      }
    }
    spans.forEach(span => {
      const start = span[0] + 0.6;
      const end = span[1] - 0.6;
      const runLen = end - start;
      if (runLen < 2.4) {
        if (thick < 3.35 && runLen > 1.45) tangleGap(start, end, roofRand(cx + 4.2, span[0] + 8.1, 0xC0B1));
        if (narrow && runLen > 1.35) litterBase(start, end, roofRand(cx + 2.8, span[0] + 5.4, 0xD3B5));
        return;
      }
      if (narrow) {
        pushRunClipped("cable", -1, 2.45, start, end);
        pushRunClipped("cable", 1, 2.68, start, end);
        pushRunClipped("cable", -1, 2.9, start, end);
        pushRunClipped(rng() > 0.5 ? "galv" : "pvc", 1, 3.2, start, end);
        if (weave() > 0.42) pushRunClipped("pvc", -1, HEAD + 0.16, start, end);
      } else if (rng() > 0.4) {
        pushRunClipped("cable", rng() > 0.5 ? 1 : -1, 3.35, start, end);
      }
      if (narrow && thick < 2.15 && runLen > 5 && rng() > 0.55) {
        const netAlong = start + runLen * (0.32 + rng() * 0.36);
        if (wallHolds(-1, netAlong) && wallHolds(1, netAlong)) {
          const spanL = Math.min(1.5, runLen * 0.2);
          const g = laneSpan(ns, ns ? cx : cz, netAlong, thick, spanL * 0.4);
          if (g) {
          const net = new THREE.Mesh(
            new THREE.PlaneGeometry(ns ? g.span : spanL, ns ? spanL : g.span),
            netMat
          );
          net.rotation.x = -Math.PI / 2;
          net.position.set(g.x, 3.15, g.z);
          net.castShadow = false;
          net.userData.street = 1;
          net.userData.alley = 1;
          net.userData.squareZ = g.az;
          city.add(net);
          }
        }
      }
      const step = wide ? 8.6 : 11.2;
      for (let t = start + 1.5; t < end - 1.2; t += step) {
        const mid = t + (rng() - 0.5) * 0.35;
        const pick = rng();
        let side = rng() > 0.5 ? 1 : -1;
        if (!wallHolds(side, mid)) side = -side;
        if (!wallHolds(side, mid)) continue;
        if ((narrow || nearWell) && pick < 0.2) {
          // The tap head was a loose box at 1.02 m. Keep the roll so the lane stays put.
          if (narrow && pick < 0.1) {
            const sy = 2.35;
            const pipe = wallPos(-side, 0.08, mid);
            pipes.galv.push({ x: pipe.x, y: TOP + sy / 2, z: pipe.z, sx: 0.042, sy, sz: 0.042 });
          }
        } else if (narrow && pick < 0.34) {
          const wet = wallPos(side, 0.22, mid);
          bits.puddle.push(leanOn({ x: wet.x, y: 0.294, z: wet.z, sx: 0.48, sy: 0.002, sz: 0.32 }));
        } else if (narrow && pick < 0.48) {
          const p = wallPos(side, 0.012, mid);
          const sy = 0.44;
          bits.paper.push(leanOn({
            x: p.x, y: TOP + sy / 2, z: p.z,
            sx: ns ? 0.012 : 0.34, sy, sz: ns ? 0.34 : 0.012
          }));
        } else if (narrow && pick < 0.62) {
          const p = wallPos(side, 0.1, mid);
          bits.grate.push(leanOn({
            x: p.x, y: TOP + 0.008, z: p.z,
            sx: ns ? 0.12 : 0.3, sy: 0.01, sz: ns ? 0.3 : 0.12
          }));
        } else if (!narrow && pick < 0.16) {
          // The old draw was a plain crate or foam cube. Keep the dice so the
          // covers further down the lane stay where they were.
          rng();
          if (wide) rng();
        } else if (!narrow && pick < 0.6) {
          const p = wallPos(side, 0.012, mid);
          const sy = 0.44;
          bits.paper.push(leanOn({
            x: p.x, y: TOP + sy / 2, z: p.z,
            sx: ns ? 0.012 : 0.34, sy, sz: ns ? 0.34 : 0.012
          }));
        } else if (!narrow && pick < 0.7) {
          const p = wallPos(side, 0.22, mid);
          bits.puddle.push(leanOn({ x: p.x, y: 0.294, z: p.z, sx: 0.5, sy: 0.002, sz: 0.32 }));
        } else if (!narrow && pick < 0.78) {
          const p = wallPos(side, 0.1, mid);
          bits.grate.push(leanOn({
            x: p.x, y: TOP + 0.008, z: p.z,
            sx: ns ? 0.12 : 0.3, sy: 0.01, sz: ns ? 0.3 : 0.12
          }));
        } else if (!narrow && pick < 0.86) {
          const p = wallPos(side, 0.16, mid);
          bits.board.push(leanOn({
            x: p.x, y: TOP + 0.016, z: p.z,
            sx: ns ? 0.4 : 0.2, sy: 0.02, sz: ns ? 0.2 : 0.4
          }));
        }
      }
      // A second pass, on its own dice, puts posters, meters and small goods
      // in the recess. The first pass is left alone so the covers stay where they are.
      const bayStep = narrow ? 3.5 : 6.2;
      for (let t = start + 0.7; t < end - 0.7; t += bayStep) {
        const mid = t + (weave() - 0.5) * 0.35;
        let side = weave() > 0.5 ? 1 : -1;
        if (!wallHolds(side, mid)) side = -side;
        if (!wallHolds(side, mid)) continue;
        const pick = weave();
        const p = wallPos(side, 0.08, mid);
        if (pick < 0.28) {
          const sy = 0.26 + weave() * 0.32;
          const alongW = 0.22 + weave() * 0.16;
          const ink = weave();
          bits.paper.push(leanOn({
            x: p.x, y: 0.95 + weave() * 0.7, z: p.z,
            sx: ns ? 0.012 : alongW, sy, sz: ns ? alongW : 0.012,
            tint: ink < 0.34 ? [0.82, 0.5, 0.42] : ink < 0.62 ? [0.55, 0.66, 0.78] : [0.86, 0.76, 0.52]
          }));
        } else if (pick < 0.46) {
          bits.plate.push(leanOn({
            x: p.x, y: 1.28 + weave() * 0.25, z: p.z,
            sx: ns ? 0.05 : 0.2, sy: 0.26, sz: ns ? 0.2 : 0.05
          }));
        } else if (narrow && pick < 0.64) {
          // A blue slab on one cube read as a box in the lane, so the stool is not drawn.
        } else if (pick < 0.78) {
          weave();
        } else if (narrow && pick < 0.9) {
          const sy = 1.35 + weave() * 0.55;
          pipes.galv.push(leanOn({
            x: p.x, y: TOP + sy / 2, z: p.z,
            sx: ns ? 0.04 : 0.035, sy, sz: ns ? 0.035 : 0.04
          }));
        }
      }
      // One channel along the wall. The walking line stays on the concrete.
      pushDrain(start, end);
      if (thick < 3.2 && runLen > 3.2) {
        dampCentre(start, end);
        weaveCanopy(start, end);
      }
      if (narrow && runLen > 5.5) {
        // The upper floors closed over a metre lane in stretches. Junctions stay open,
        // so the daylight comes in at the crossing rather than down the whole slot.
        let cursor = start + 2.1 + rng() * 1.4;
        while (cursor < end - 2.1) {
          const along = cursor;
          const y = 2.56 + rng() * 0.32;
          const roll = rng();
          let coverLen = 1.25 + rng() * 0.95;
          let coverBottom = y - 0.045;
          let placed = false;
          if (roll < 0.46) {
            placed = spanBox(cross.soffit, y, along, coverLen, 0.09);
            coverBottom = y - 0.045;
          } else if (roll < 0.78) {
            const n = 3 + (rng() * 2 | 0);
            const plank = 0.16;
            const gap = 0.045;
            coverLen = n * plank + (n - 1) * gap;
            let a = along - coverLen / 2 + plank / 2;
            for (let i = 0; i < n; i++) {
              if (spanBox(cross.plank, y, a, plank, 0.04)) placed = true;
              a += plank + gap;
            }
            coverBottom = y - 0.02;
          } else {
            coverLen = 1.15 + rng() * 0.7;
            placed = spanBox(cross.zinc, y + 0.02, along, coverLen, 0.03);
            coverBottom = y + 0.005;
          }
          if (rng() > 0.28) {
            const list = rng() < 0.42 ? cross.tube : rng() < 0.72 ? cross.warm : cross.green;
            if (placed) hangTube(list, coverBottom - 0.025, along, coverLen);
          }
          if (rng() > 0.62 && wallHolds(-1, along) && placed) {
            const drop = wallPos(-1, 0.05, along);
            const top = coverBottom + 0.02;
            const bot = TOP + 0.12;
            const sy = Math.max(0.8, top - bot);
            pipes.galv.push({
              x: drop.x, y: bot + sy / 2, z: drop.z,
              sx: 0.045, sy, sz: 0.045, face: ns ? "x" : "z"
            });
          }
          cursor += coverLen * 0.5 + 4.8 + rng() * 3.1;
        }
        for (let t = start + 0.9; t < end - 0.9; t += 3.1 + rng() * 1.3) {
          const yPipe = 2.42 + rng() * 0.22;
          const held = spanBox(cross.galv, yPipe, t, 0.042, 0.042);
          if (held) spanBox(cross.cable, yPipe - 0.06, t + 0.08, 0.026, 0.026);
          if (rng() > 0.55 && held) spanBox(cross.cable, yPipe - 0.1, t - 0.05, 0.022, 0.022);
        }
      } else if (!narrow && runLen > 4) {
        // The old lamp stood off the face: the wide lane has no soffit to
        // bite, and seating it still left the tube in the air. Keep the
        // dice so the lane stays put, and draw nothing here.
        for (let t = start + 2.2; t < end - 2; t += 13 + rng() * 5) {
          const side = rng() > 0.5 ? 1 : -1;
          if (!wallHolds(side, t)) continue;
          const p = wallPos(side, 0.04, t);
          const roll = rng();
          if (roll >= 0.5) rng();
          if (nearFitting(p.x, p.z)) continue;
          rng();
        }
      }
      // A third pass, on its own dice, so the covers and the first canopy stay
      // where they are. Buckets, sacks and bags sit in the wall recess. A wider
      // lane, which had only a single cable, gets a lighter loom. The middle
      // of the pour stays the walking line.
      const life = roofRand(cx + 6.4, span[0] + 0.3, 0xA11E);
      function mouthBusy(x, z) {
        for (let i = 0; i < __bus.laneMouths.length; i++) {
          const m = __bus.laneMouths[i];
          const da = m.along === "x" ? Math.abs(x - m.x) : Math.abs(z - m.z);
          const dc = m.along === "x" ? Math.abs(z - m.z) : Math.abs(x - m.x);
          if (da < m.half && dc < 0.42) return true;
        }
        return false;
      }
      function keptClear(x, z) {
        if (Math.hypot(x - 57.75, z - 74.25) < 2.4) return false;
        if (Math.hypot(x - 21.2, z - 99) < 1.8) return false;
        if (x > TEMPLE_X - 0.4 && x < TEMPLE_X + TEMPLE_W + 0.4 && z > TEMPLE_Z - 1.2 && z < TEMPLE_Z + TEMPLE_D + 1.2) return false;
        return !mouthBusy(x, z) && !nearFitting(x, z);
      }
      function taken(x, z, rad) {
        if (!keptClear(x, z)) return true;
        const lists = [bits.grate, bits.puddle, bits.paper, bits.board, bits.plate, bits.scrap, goods.bucket, goods.sack, goods.bag, goods.crate, goods.sheet, goods.drum, goods.rag];
        const r2 = rad * rad;
        for (let li = 0; li < lists.length; li++) {
          const list = lists[li];
          for (let i = 0; i < list.length; i++) {
            const o = list[i];
            const dx = x - o.x, dz = z - o.z;
            if (dx * dx + dz * dz < r2) return true;
          }
        }
        return false;
      }
      const stepG = narrow ? 0.85 : thick < 4.2 ? 1.05 : 1.45;
      let sideG = life() > 0.5 ? 1 : -1;
      for (let t = start + 1.15; t < end - 0.45; t += stepG * (0.82 + life() * 0.36)) {
        sideG = -sideG;
        // The drain owns one edge. A bucket on that side of a metre lane
        // lands in the walking line, so the pile stays on the other wall.
        let use = thick < 1.55 ? 1 : sideG;
        if (!wallHolds(use, t)) {
          if (thick < 1.55) continue;
          use = -use;
          if (!wallHolds(use, t)) continue;
        }
        const p = wallPos(use, 0.08, t);
        if (taken(p.x, p.z, 0.3)) continue;
        const pick = life();
        const rawCap = Math.max(0, thick * 0.5 - 0.4);
        const depthCap = Math.min(0.22, rawCap);
        const out = (thick >= 2.2 && rawCap > depthCap + 0.1) ? (use < 0 ? 0.08 : 0) : 0;
        const lay = depthCap >= 0.08;
        if (pick < 0.26) {
          const d = Math.min(depthCap, 0.15 + life() * 0.05);
          const h = 0.18 + life() * 0.08;
          const tone = life();
          if (lay) goods.bucket.push(leanOn({
            x: p.x, y: TOP + h / 2, z: p.z, sx: d, sy: h, sz: d, out,
            tint: tone < 0.42 ? [0.72, 0.8, 0.82] : tone < 0.68 ? [0.86, 0.62, 0.56] : [0.78, 0.76, 0.7]
          }));
        } else if (pick < 0.48) {
          const sh = 0.13 + life() * 0.05;
          const sw = Math.min(depthCap, 0.18 + life() * 0.06);
          const sd = Math.min(0.16, 0.12 + life() * 0.04);
          if (lay) goods.sack.push(leanOn({
            x: p.x, y: TOP + sh / 2, z: p.z,
            sx: ns ? sw : sd, sy: sh, sz: ns ? sd : sw, out,
            tint: life() < 0.45 ? [0.92, 0.84, 0.7] : life() < 0.75 ? [0.96, 0.93, 0.86] : [0.78, 0.84, 0.72]
          }));
        } else if (pick < 0.72) {
          const nBag = 1 + (life() > 0.6 ? 1 : 0);
          for (let b = 0; b < nBag; b++) {
            const alongB = t + b * 0.28;
            if (!wallHolds(use, alongB)) continue;
            const q = wallPos(use, 0.08, alongB);
            if (b && taken(q.x, q.z, 0.16)) continue;
            const bh = 0.12 + life() * 0.04;
            const bw = Math.min(depthCap, 0.12 + life() * 0.06);
            const tone = life();
            if (lay) goods.bag.push(leanOn({
              x: q.x, y: TOP + bh / 2, z: q.z,
              sx: ns ? bw : 0.12, sy: bh, sz: ns ? 0.12 : bw, out,
              tint: tone < 0.28 ? [0.92, 0.7, 0.46] : tone < 0.52 ? [0.9, 0.88, 0.82] : tone < 0.74 ? [0.62, 0.7, 0.78] : [0.78, 0.52, 0.5]
            }));
          }
        } else if (pick < 0.86 && thick >= 1.6 && lay) {
          const ch = 0.14 + life() * 0.08;
          const cw = Math.min(0.22, 0.16 + life() * 0.06);
          goods.crate.push(leanOn({
            x: p.x, y: TOP + ch / 2, z: p.z,
            sx: ns ? cw : 0.16, sy: ch, sz: ns ? 0.16 : cw, out
          }));
        } else if (thick >= 1.5) {
          const sh = 0.62 + life() * 0.22;
          const sw = 0.28 + life() * 0.12;
          goods.sheet.push(leanOn({
            x: p.x, y: TOP + sh / 2, z: p.z,
            sx: ns ? 0.018 : sw, sy: sh, sz: ns ? sw : 0.018, out: 0
          }));
        }
      }
      if (thick >= 3.05 && thick <= 5.6 && runLen > 4) {
        pushRunClipped("cable", -1, 2.48, start, end);
        if (life() > 0.22) pushRunClipped("cable", 1, 2.82, start, end);
        for (let t = start + 0.4; t < end - 0.3; t += 1.35) {
          if (life() < 0.18) continue;
          const yWall = 2.5 + life() * 0.75;
          const drop = 0.06 + life() * 0.26;
          const gauge = 0.008 + life() * 0.008;
          const skew = (life() - 0.5) * 0.65;
          const roll = life();
          const list = roll < 0.7 ? cross.cable : roll < 0.88 ? cross.loom : cross.cord;
          sagStrand(list, yWall, t + (life() - 0.5) * 0.25, drop, gauge, skew, life);
        }
        for (let a = start + 0.4; a < end - 0.3; a += 1.8 + life() * 1.5) {
          const len = 0.7 + life() * 1.1;
          const w = 0.14 + life() * 0.22;
          const mid = Math.min(end - 0.25, a + len * 0.3);
          const g = laneSpan(ns, ns ? cx : cz, mid, thick, 0.1);
          if (!g || !keptClear(g.x, g.z)) continue;
          const slide = (life() - 0.5) * Math.min(0.28, thick * 0.12);
          if (ns) bits.damp.push({ x: g.x + slide, y: 0.298, z: mid, az: g.az, sx: w, sy: 0.002, sz: len });
          else bits.damp.push({ x: mid, y: 0.298, z: g.z + slide, az: g.az, sx: len, sy: 0.002, sz: w });
        }
      }
      for (let a = start + 0.5; a < end - 0.35; a += 1.7 + life() * 1.3) {
        if (life() < 0.12) continue;
        const mid = a;
        const g = laneSpan(ns, ns ? cx : cz, mid, thick, 0.08);
        if (!g) continue;
        const slide = (life() - 0.5) * Math.min(0.22, thick * 0.18);
        const px = ns ? g.x + slide : mid;
        const pz = ns ? mid : g.z + slide;
        if (!keptClear(px, pz) || taken(px, pz, 0.28)) continue;
        const len = 0.18 + life() * 0.22;
        const w = 0.1 + life() * 0.1;
        const tone = life();
        bits.scrap.push({
          x: px, y: 0.292, z: pz, az: g.az,
          sx: ns ? w : len, sy: 0.006, sz: ns ? len : w,
          tint: tone < 0.4 ? [0.45, 0.38, 0.28] : tone < 0.7 ? [0.62, 0.58, 0.5] : [0.28, 0.26, 0.22]
        });
      }
      // Metre lanes keep a loom, the gates and the piles. The loom stays
      // above a standing crown. This dice is its own sequence, so the covers
      // and the first goods stay put.
      if (narrow && runLen > 3) {
        const filth = roofRand(cx + 11.2, span[0] + 3.7, 0xF17A);
        pushRunClipped(filth() > 0.5 ? "galv" : "pvc", -1, HEAD + 0.2 + filth() * 0.06, start, end);
        pushRunClipped(filth() > 0.5 ? "pvc" : "galv", 1, HEAD + 0.46 + filth() * 0.08, start, end);
        if (filth() > 0.28) pushRunClipped("galv", filth() > 0.5 ? -1 : 1, HEAD + 0.72 + filth() * 0.06, start, end);
        for (let t = start + 0.28; t < end - 0.22; t += 0.46 + filth() * 0.16) {
          const nStrand = 2 + (filth() * 3 | 0);
          for (let s = 0; s < nStrand; s++) {
            const yWall = HEAD + 0.34 + filth() * 0.62;
            const drop = 0.08 + filth() * 0.36;
            const gauge = 0.011 + filth() * 0.016;
            const skew = (filth() - 0.5) * 1.05;
            const roll = filth();
            const list = roll < 0.62 ? cross.cable : roll < 0.84 ? cross.loom : cross.cord;
            filth();
            if (sagStrand(list, yWall, t + (filth() - 0.5) * 0.28, drop, gauge, skew, filth, HEAD)) lowHung++;
          }
        }
        for (let t = start + 0.6; t < end - 0.6; t += 1.7 + filth() * 1.3) {
          const g = laneSpan(ns, ns ? cx : cz, t, thick, 0.3);
          if (!g || nearFitting(g.x, g.z)) continue;
          const len = 0.55 + filth() * 0.4;
          const shift = (filth() > 0.5 ? 1 : -1) * Math.min(0.2, thick * 0.16);
          const y = HEAD + 0.26 + filth() * 0.22;
          const lamp = filth() < 0.38 ? cross.tube : filth() < 0.72 ? cross.warm : cross.green;
          // On the plaster, bitten in. A tube at mid-lane had no bracket.
          const side = shift >= 0 ? 1 : -1;
          const depth = 0.055;
          const p = wallPos(side, 0.02, t);
          const box = {
            x: p.x, y, z: p.z, az: g.az, wall: 1,
            hold: depth * 0.5 - 0.004, sy: 0.04
          };
          if (ns) { box.sx = depth; box.sz = len; }
          else { box.sx = len; box.sz = depth; }
          lamp.push(box);
        }
        let gateSide = filth() > 0.5 ? 1 : -1;
        let gt = start + 0.45;
        while (gt < end - 0.7) {
          const len = 1.15 + filth() * 0.7;
          const gap = 0.18 + filth() * 0.35;
          const skip = filth() < 0.28;
          if (filth() > 0.8) gateSide = -gateSide;
          if (!skip && wallHolds(gateSide, gt + len * 0.5)) {
            const h = 1.7 + filth() * 0.24;
            const p = wallPos(gateSide, 0.02, gt + len * 0.5);
            const thin = 0.02;
            const rust = filth();
            gates.push(leanOn({
              x: p.x, y: TOP + 0.05 + h / 2, z: p.z,
              sx: ns ? thin : len, sy: h, sz: ns ? len : thin,
              tint: rust < 0.22 ? [0.62, 0.5, 0.4] : rust < 0.4 ? [0.78, 0.74, 0.68] : [1, 1, 1]
            }));
          }
          // A placed leaf occupies `len`. A short step laid the next leaf across it.
          gt += len + gap;
        }
        function laneClear(x, z) {
          if (Math.hypot(x - 57.75, z - 74.25) < 2.4) return false;
          if (Math.hypot(x - 21.2, z - 99) < 1.8) return false;
          if (x > TEMPLE_X - 0.4 && x < TEMPLE_X + TEMPLE_W + 0.4 && z > TEMPLE_Z - 1.2 && z < TEMPLE_Z + TEMPLE_D + 1.2) return false;
          return !nearFitting(x, z);
        }
        function crowded(x, z, rad) {
          const lists = [goods.bag, goods.sack, goods.drum, goods.crate, goods.rag];
          const r2 = rad * rad;
          for (let li = 0; li < lists.length; li++) {
            const list = lists[li];
            for (let i = 0; i < list.length; i++) {
              const o = list[i];
              if (!o.pile) continue;
              const dx = x - o.x, dz = z - o.z;
              if (dx * dx + dz * dz < r2) return true;
            }
          }
          return false;
        }
        const rawPile = Math.max(0, thick * 0.5 - 0.4);
        const pileCap = Math.min(0.22, rawPile);
        const layPile = pileCap >= 0.08;
        let pileSide = filth() > 0.5 ? 1 : -1;
        for (let t = start + 0.7; t < end - 0.4; t += 1.05 + filth() * 0.45) {
          if (filth() < 0.08) continue;
          pileSide = -pileSide;
          if (!wallHolds(pileSide, t)) continue;
          const p = wallPos(pileSide, 0.08, t);
          if (!laneClear(p.x, p.z) || crowded(p.x, p.z, 0.38)) continue;
          const pick = filth();
          const outRoll = 0.06 + filth() * 0.02;
          const out = (thick >= 2.2 && rawPile > pileCap + 0.08) ? outRoll : 0;
          if (pick < 0.4) {
            const n = 2 + (filth() > 0.62 ? 1 : 0);
            let y0 = TOP;
            for (let b = 0; b < n; b++) {
              const bh = 0.15 + filth() * 0.07;
              const bw = Math.min(pileCap, 0.22 + filth() * 0.08);
              const bd = 0.15 + filth() * 0.06;
              const ink = filth();
              if (layPile) goods.bag.push(plant({
                x: p.x, y: y0 + bh / 2, z: p.z,
                sx: ns ? bw : bd, sy: bh, sz: ns ? bd : bw, out,
                tint: ink < 0.25 ? [0.9, 0.68, 0.44] : ink < 0.48 ? [0.9, 0.88, 0.82] : ink < 0.72 ? [0.58, 0.66, 0.74] : [0.72, 0.46, 0.44]
              }));
              y0 += bh * 0.86;
            }
          } else if (pick < 0.56) {
            const sh = 0.22 + filth() * 0.08;
            const sw = Math.min(pileCap, 0.26 + filth() * 0.06);
            if (layPile) goods.sack.push(plant({
              x: p.x, y: TOP + sh / 2, z: p.z,
              sx: ns ? sw : 0.18, sy: sh, sz: ns ? 0.18 : sw, out,
              tint: filth() < 0.5 ? [0.94, 0.86, 0.72] : [0.96, 0.92, 0.84]
            }));
            const bh = 0.14 + filth() * 0.05;
            const bagW = Math.min(pileCap, 0.2);
            if (layPile) goods.bag.push(plant({
              x: p.x, y: TOP + sh + bh / 2, z: p.z,
              sx: ns ? bagW : 0.14, sy: bh, sz: ns ? 0.14 : bagW, out,
              tint: [0.9, 0.68, 0.44]
            }));
          } else if (pick < 0.72) {
            const h = 0.4 + filth() * 0.08;
            const d = Math.min(pileCap, 0.3 + filth() * 0.04);
            if (layPile) goods.drum.push(plant({
              x: p.x, y: TOP + h / 2, z: p.z, sx: d, sy: h, sz: d, out,
              tint: filth() < 0.5 ? [0.95, 0.72, 0.52] : filth() < 0.78 ? [0.62, 0.58, 0.52] : [0.64, 0.74, 0.66]
            }));
          } else if (pick < 0.84) {
            const ch = 0.22 + filth() * 0.1;
            const cw = Math.min(pileCap, 0.26 + filth() * 0.06);
            if (layPile) goods.crate.push(plant({
              x: p.x, y: TOP + ch / 2, z: p.z,
              sx: ns ? cw : 0.2, sy: ch, sz: ns ? 0.2 : cw, out
            }));
          } else if (pick < 0.93) {
            const h = 0.18 + filth() * 0.06;
            const d = Math.min(pileCap, 0.28 + filth() * 0.06);
            if (layPile) goods.drum.push(plant({
              x: p.x, y: TOP + h / 2, z: p.z, sx: d, sy: h, sz: d, out,
              tint: filth() < 0.5 ? [0.86, 0.74, 0.56] : [0.78, 0.74, 0.66]
            }));
          } else {
            const sh = 0.4 + filth() * 0.22;
            const sw = 0.2 + filth() * 0.12;
            goods.rag.push(leanOn({
              x: p.x, y: 0.78 + sh / 2, z: p.z,
              sx: ns ? 0.016 : sw, sy: sh, sz: ns ? sw : 0.016, pile: 1,
              tint: filth() < 0.5 ? [0.7, 0.78, 0.64] : [0.78, 0.52, 0.48]
            }));
          }
          if (filth() > 0.72) {
            const wet = wallPos(pileSide, 0.16, t + 0.2);
            if (laneClear(wet.x, wet.z) && !crowded(wet.x, wet.z, 0.22)) {
              bits.puddle.push(leanOn({
                x: wet.x, y: 0.294, z: wet.z,
                sx: ns ? 0.28 : 0.36, sy: 0.002, sz: ns ? 0.36 : 0.28
              }));
            }
          }
        }
        for (let t = start + 1.05; t < end - 0.7; t += 2.3 + filth() * 1.4) {
          if (filth() < 0.42) continue;
          const side = filth() > 0.5 ? 1 : -1;
          if (!wallHolds(side, t)) continue;
          const p = wallPos(side, 0.02, t);
          const sy = 0.65 + filth() * 0.5;
          const sw = 0.32 + filth() * 0.28;
          bits.paper.push(leanOn({
            x: p.x, y: 0.68 + sy / 2, z: p.z,
            sx: ns ? 0.012 : sw, sy, sz: ns ? sw : 0.012,
            tint: filth() < 0.55 ? [0.62, 0.52, 0.4] : [0.46, 0.4, 0.34]
          }));
        }
        // A cut through a block is open to the sky. A board hung there, with a
        // cord that ends in the air, is the sign of the building that was removed.
        if (!v.link && runLen > 5.5) {
          for (let t = start + 2.1; t < end - 1.8; t += 4.8 + filth() * 1.6) {
            if (filth() < 0.32) continue;
            const g = laneSpan(ns, ns ? cx : cz, t, thick, 0.2);
            if (!g || !laneClear(g.x, g.z)) continue;
            const side = filth() > 0.5 ? 1 : -1;
            const off = side * Math.min(0.1, thick * 0.06);
            const boardH = 0.36;
            const y = HEAD + 0.08 + boardH * 0.5 + filth() * 0.06;
            const board = ns
              ? { x: g.x + off, y, z: g.z, az: g.az, sx: 0.22, sy: boardH, sz: 0.03 }
              : { x: g.x, y, z: g.z + off, az: g.az, sx: 0.03, sy: boardH, sz: 0.22 };
            signs.push(board);
            const top = y + boardH * 0.5;
            const hitch = Math.max(top + 0.3, HEAD + 0.95);
            cross.cord.push({
              x: board.x, y: (top + hitch) * 0.5, z: board.z, az: g.az,
              sx: 0.012, sy: Math.max(0.12, hitch - top), sz: 0.012
            });
          }
        }
        if (!v.link && runLen > 6) {
          for (let t = start + 3.2; t < end - 2.4; t += 12 + filth() * 4) {
          if (filth() < 0.58) continue;
          const g = laneSpan(ns, ns ? cx : cz, t, thick, 0.12);
          if (g && laneClear(g.x, g.z)) {
            const off = (filth() - 0.5) * 0.16;
            lanterns.push({
              x: ns ? g.x + off : g.x,
              y: HEAD + 0.24 + filth() * 0.1,
              z: ns ? g.z : g.z + off,
              az: g.az, sx: 0.12, sy: 0.16, sz: 0.12
            });
          }
          }
        }
        for (let a = start + 0.55; a < end - 0.4; a += 1.35 + filth() * 0.7) {
          if (filth() < 0.4) continue;
          const g = laneSpan(ns, ns ? cx : cz, a, thick, 0.08);
          if (!g) continue;
          const slide = (filth() - 0.5) * Math.min(0.14, thick * 0.1);
          const px = ns ? g.x + slide : a;
          const pz = ns ? a : g.z + slide;
          if (!laneClear(px, pz)) continue;
          const len = 0.45 + filth() * 0.55;
          const w = 0.12 + filth() * 0.12;
          if (ns) bits.damp.push({ x: px, y: 0.298, z: a, az: g.az, sx: w, sy: 0.002, sz: len });
          else bits.damp.push({ x: a, y: 0.298, z: pz, az: g.az, sx: len, sy: 0.002, sz: w });
          if (filth() > 0.62 && !taken(px, pz, 0.2)) {
            bits.scrap.push({
              x: px, y: 0.293, z: pz, az: g.az,
              sx: ns ? 0.11 : 0.18, sy: 0.008, sz: ns ? 0.18 : 0.11,
              tint: [0.3, 0.24, 0.16]
            });
          }
        }
      }
      // Handbills on their own dice, so the covers and the piles stay put.
      // The photographs paper both walls: dental, rooms, dit da, drains, video,
      // overlapped and torn, naming the trade and not a shop. They stream with
      // the walk camera, the same way a shop interior does.
      const fly = roofRand(cx + 9.1, span[0] + 2.4, 0xF17E);
      const gap = thick < 2.2 ? 0.52 : thick < 3.4 ? 0.78 : 1.25;
      [-1, 1].forEach(side => {
        let t = start + 0.35 + fly() * 0.4;
        while (t < end - 0.3) {
          if (fly() < 0.1) { t += gap; continue; }
          if (!wallHolds(side, t)) { t += gap * 0.6; continue; }
          const sheets = 1 + (fly() > 0.62 ? 1 : 0) + (fly() > 0.88 ? 1 : 0);
          for (let s = 0; s < sheets; s++) {
            const along = t + (fly() - 0.5) * 0.18;
            if (!wallHolds(side, along)) continue;
            const p = wallPos(side, 0.02, along);
            if (!keptClear(p.x, p.z)) continue;
            const y = 0.58 + fly() * 1.28;
            const yJitter = (fly() - 0.5) * 0.16;
            const design = (fly() * 16) | 0;
            fly(); // was a landscape squash of this portrait; dropping it would slide the row
            const tilt = (fly() - 0.5) * 0.1;
            flyers.push({
              x: p.x, z: p.z, y: y + yJitter,
              face: ns ? "x" : "z",
              design: design,
              layer: s,
              tilt: tilt
            });
          }
          t += gap * (0.72 + fly() * 0.55);
        }
      });
      if (thick < 3.35) tangleGap(start, end, roofRand(cx + 4.2, span[0] + 8.1, 0xC0B1));
      if (narrow) litterBase(start, end, roofRand(cx + 2.8, span[0] + 5.4, 0xD3B5));
    });
  });
  if (apronParts.length) {
    const apronMesh = new THREE.Mesh(mergedBoxes(apronParts), wearMat);
    apronMesh.receiveShadow = true;
    apronMesh.castShadow = false;
    apronMesh.userData.street = 1;
    apronMesh.userData.pave = 1;
    city.add(apronMesh);
  }
  function splitLong(list) {
    const out = [];
    list.forEach(box => {
      const longZ = box.sz > 2.5 && box.sz >= box.sx && box.sz >= box.sy;
      const longX = box.sx > 2.5 && box.sx >= box.sz && box.sx >= box.sy;
      if (longZ) {
        const n = Math.ceil(box.sz / 2.4);
        const sz = box.sz / n;
        let z = box.z - box.sz / 2 + sz / 2;
        for (let i = 0; i < n; i++) {
          out.push({ x: box.x, y: box.y, z, sx: box.sx, sy: box.sy, sz, rust: box.rust, az: box.az });
          z += sz;
        }
      } else if (longX) {
        const n = Math.ceil(box.sx / 2.4);
        const sx = box.sx / n;
        let x = box.x - box.sx / 2 + sx / 2;
        for (let i = 0; i < n; i++) {
          out.push({ x, y: box.y, z: box.z, sx, sy: box.sy, sz: box.sz, rust: box.rust, az: box.az });
          x += sx;
        }
      } else out.push(box);
    });
    return out;
  }
  function anchorFaceOpen(anchor, letter) {
    if (!anchor || !letter) return false;
    for (let i = 0; i < __bus.walkSolids.length; i++) {
      const b = __bus.walkSolids[i];
      if (b.ground == null) continue;
      if (Math.abs(b.x - anchor.x) > 0.08 || Math.abs(b.z - anchor.z) > 0.08) continue;
      if (Math.abs((b.x2 - b.x) - (anchor.x2 - anchor.x)) > 0.08) continue;
      if (Math.abs((b.z2 - b.z) - (anchor.z2 - anchor.z)) > 0.08) continue;
      return b.ground.indexOf(letter) >= 0;
    }
    return false;
  }
  function seatOnWall(box) {
    const slim = Math.max(box.sx, box.sz) < 0.25;
    // A small fitting keeps the plan offset from the wall and takes that
    // block's settled row. Pinning it to its own z slides it into the lane.
    if (slim && !box.face) {
      const near = __bus.anchorNear(box.x, box.z);
      box.az = near == null ? box.z : near;
      return true;
    }
    const alongX = box.face === "z" ? true : box.face === "x" ? false : box.sx > box.sz + 0.02;
    let best = null, bestD = 1.15;
    for (let i = 0; i < __bus.massAnchors.length; i++) {
      const a = __bus.massAnchors[i];
      if (alongX) {
        if (box.x < a.x - 0.4 || box.x > a.x2 + 0.4) continue;
        const dS = Math.abs(box.z - a.z2), dN = Math.abs(box.z - a.z);
        const d = Math.min(dS, dN);
        if (d < bestD) {
          bestD = d;
          best = { an: a, az: a.az, face: dS <= dN ? a.z2 : a.z, sign: dS <= dN ? 1 : -1, axis: "z", letter: dS <= dN ? "s" : "n" };
        }
      } else {
        if (box.z < a.z - 0.4 || box.z > a.z2 + 0.4) continue;
        const dW = Math.abs(box.x - a.x2), dE = Math.abs(box.x - a.x);
        const d = Math.min(dW, dE);
        if (d < bestD) {
          bestD = d;
          best = { an: a, az: a.az, face: dW <= dE ? a.x2 : a.x, sign: dW <= dE ? 1 : -1, axis: "x", letter: dW <= dE ? "e" : "w" };
        }
      }
    }
    if (!best || bestD > 0.75) return false;
    // The face the prop was pulled onto. Open shop fronts step the plaster
    // back from this line, and a panel left on the line hangs in the gap.
    box.wallAxis = best.axis;
    box.wallSign = best.sign;
    const depth = Math.abs(best.axis === "x" ? box.sx : box.sz);
    const halfY = Math.abs(box.sy) * 0.5;
    const bottom = box.y - halfY;
    const faceOpen = anchorFaceOpen(best.an, best.letter);
    let bite = box.hold != null ? box.hold : (slim ? depth * 0.5 - 0.004 : 0.06);
    if (bottom < 0.55) {
      // Thin floor covers clear the shop posts; upright clutter tucks cleanly
      // onto the concrete apron (open face) or flush to closed plaster so narrow-lane walkways stay clear.
      if (box.sy < 0.12) bite = depth * 0.5 + 0.18;
      else if (box.face) bite = (faceOpen ? -0.14 : -0.02) + depth * 0.5;
      else bite = depth * 0.5 + 0.08;
    }
    if (box.out) bite += box.out;
    // Thin covers sit just clear of the pour. A box in the same plane as the
    // slab is eaten by the depth test and reads as cutting through the floor.
    if (bottom < 0.55 && box.sy < 0.12) {
      const gap = box.sy < 0.008 ? 0.01 : 0.004;
      box.y = 0.286 + halfY + gap;
    }
    box.az = best.az;
    if (best.axis === "x") box.x = best.face + best.sign * bite;
    else box.z = best.face + best.sign * bite;
    return true;
  }
  ["grate", "puddle", "paper", "board", "plate"].forEach(k => {
    bits[k] = bits[k].filter(box => !box.face || seatOnWall(box));
  });
  function blocksMouth(box) {
    for (let i = 0; i < __bus.laneMouths.length; i++) {
      const m = __bus.laneMouths[i];
      const da = m.along === "x" ? Math.abs(box.x - m.x) : Math.abs(box.z - m.z);
      const dc = m.along === "x" ? Math.abs(box.z - m.z) : Math.abs(box.x - m.x);
      if (da < m.half + 0.10 && dc < 0.55) return true;
    }
    return false;
  }
  Object.keys(goods).forEach(k => {
    goods[k] = goods[k].filter(box => {
      if (box.face && !seatOnWall(box)) return false;
      return !blocksMouth(box);
    });
  });
  // Only tall alley drums (>= 0.42 m) collide (circular); low bags, sacks, buckets, and crates are passable.
  if (goods.drum) {
    const list = goods.drum;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (Math.abs(b.sy) < 0.42) continue;
      const rad = Math.max(Math.abs(b.sx), Math.abs(b.sz)) * 0.46;
      if (rad < 0.10) continue;
      __bus.addClutterSolid(b.x, b.z, rad, rad, { az: b.az, r: rad });
    }
  }
  // The shop and the stair already wear a folding leaf. The older bar gate
  // was a second skin on that same mouth, and a short step laid two bar
  // gates across each other. Drop both.
  function gateCoversMouth(box) {
    for (let i = 0; i < __bus.laneMouths.length; i++) {
      const m = __bus.laneMouths[i];
      const alongX = m.along === "x";
      const reach = Math.max(m.half / 0.68, 0.5);
      const gate0 = (alongX ? box.x : box.z) - (alongX ? box.sx : box.sz) * 0.5;
      const gate1 = (alongX ? box.x : box.z) + (alongX ? box.sx : box.sz) * 0.5;
      const mouth = alongX ? m.x : m.z;
      const cross = Math.abs((alongX ? box.z : box.x) - (alongX ? m.z : m.x));
      if (gate1 > mouth - reach && gate0 < mouth + reach && cross < 0.62) return true;
    }
    return false;
  }
  function gatesOverlap(a, b) {
    return Math.abs(a.x - b.x) < (a.sx + b.sx) * 0.5 - 0.05
      && Math.abs(a.z - b.z) < (a.sz + b.sz) * 0.5 - 0.05;
  }
  for (let i = gates.length - 1; i >= 0; i--) {
    if (!seatOnWall(gates[i]) || gateCoversMouth(gates[i])) gates.splice(i, 1);
  }
  for (let i = gates.length - 1; i >= 1; i--) {
    for (let j = 0; j < i; j++) {
      if (gatesOverlap(gates[i], gates[j])) { gates.splice(i, 1); break; }
    }
  }
  bits.paper = bits.paper.filter(box => !gateCoversMouth(box));
  // A metre-lane lamp is a short tube on the plaster. The lot line is not
  // that plaster: an open ground floor steps back, and a void edge can sit
  // a metre clear of either wall. Snap each tube onto the solid it actually
  // meets. One with nothing within reach is the floating bar, so it goes.
  const lampWalls = [];
  city.updateMatrixWorld(true);
  for (let ci = 0; ci < city.children.length; ci++) {
    const o = city.children[ci];
    if (!o.isMesh || !o.geometry || !o.geometry.userData || o.geometry.userData.pack !== 1) continue;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const box3 = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    lampWalls.push({ mesh: o, box: box3 });
  }
  const lampRay = new THREE.Raycaster();
  const lampOrigin = new THREE.Vector3();
  const lampDir = new THREE.Vector3();
  [cross.tube, cross.warm, cross.green].forEach(list => {
    for (let i = list.length - 1; i >= 0; i--) {
      const box = list[i];
      if (!box.wall) continue;
      seatOnWall(box);
      const intoX = Math.abs(box.sx) <= Math.abs(box.sz);
      const axes = intoX ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
      const near = [];
      for (let w = 0; w < lampWalls.length; w++) {
        const b = lampWalls[w].box;
        if (box.x < b.min.x - 0.95 || box.x > b.max.x + 0.95) continue;
        if (box.z < b.min.z - 0.95 || box.z > b.max.z + 0.95) continue;
        if (box.y < b.min.y - 0.4 || box.y > b.max.y + 0.4) continue;
        near.push(lampWalls[w].mesh);
      }
      let best = null;
      let dirX = 0;
      let dirZ = 0;
      for (let a = 0; a < axes.length; a++) {
        lampOrigin.set(box.x, box.y, box.z);
        lampDir.set(axes[a][0], 0, axes[a][1]);
        lampRay.set(lampOrigin, lampDir);
        lampRay.far = 0.9;
        const hits = near.length ? lampRay.intersectObjects(near, false) : [];
        if (hits.length && (!best || hits[0].distance < best.distance)) {
          best = hits[0];
          dirX = axes[a][0];
          dirZ = axes[a][1];
        }
      }
      if (!best) { list.splice(i, 1); continue; }
      const depth = intoX ? Math.abs(box.sx) : Math.abs(box.sz);
      const bite = depth * 0.5 - 0.004;
      box.x = best.point.x - dirX * bite;
      box.z = best.point.z - dirZ * bite;
    }
  });
  // A gate, a poster or a loose sheet belongs on plaster. Shop fronts step
  // the ground wall back from the lot line, and a panel left on that line
  // stands in the opening: bars across an empty mouth, a board with daylight
  // behind it. Anything that does not meet a wall within a hand's breadth
  // goes, and so does the cord that used to pretend to hold a mid-lane board.
  function plasterBehind(box) {
    const y = Math.min(2.4, Math.max(0.45, box.y));
    const axes = [];
    if (box.wallAxis === "x") axes.push([-box.wallSign, 0]);
    else if (box.wallAxis === "z") axes.push([0, -box.wallSign]);
    else {
      const thinX = Math.abs(box.sx) <= Math.abs(box.sz);
      if (thinX) { axes.push([1, 0]); axes.push([-1, 0]); }
      else { axes.push([0, 1]); axes.push([0, -1]); }
    }
    const near = [];
    for (let w = 0; w < lampWalls.length; w++) {
      const b = lampWalls[w].box;
      if (box.x < b.min.x - 0.7 || box.x > b.max.x + 0.7) continue;
      if (box.z < b.min.z - 0.7 || box.z > b.max.z + 0.7) continue;
      if (y < b.min.y - 0.4 || y > b.max.y + 0.4) continue;
      near.push(lampWalls[w].mesh);
    }
    if (!near.length) return false;
    for (let a = 0; a < axes.length; a++) {
      // Start a little back from the panel. One seated on the recessed
      // plaster is already touching it, and a ray that begins inside the
      // wall never reports the hit.
      const ox = axes[a][0], oz = axes[a][1];
      lampOrigin.set(box.x - ox * 0.1, y, box.z - oz * 0.1);
      lampDir.set(ox, 0, oz);
      lampRay.set(lampOrigin, lampDir);
      lampRay.far = 0.34;
      const hits = lampRay.intersectObjects(near, false);
      if (hits.length && hits[0].distance - 0.1 <= 0.2) return true;
    }
    return false;
  }
  function onPlaster(box) {
    if (Math.abs(box.sy) < 0.12) return true;
    return plasterBehind(box);
  }
  for (let i = gates.length - 1; i >= 0; i--) if (!onPlaster(gates[i])) gates.splice(i, 1);
  ["paper", "plate", "board"].forEach(k => {
    bits[k] = bits[k].filter(onPlaster);
  });
  for (let i = signs.length - 1; i >= 0; i--) {
    if (onPlaster(signs[i])) continue;
    const s = signs[i];
    signs.splice(i, 1);
    for (let c = cross.cord.length - 1; c >= 0; c--) {
      const cord = cross.cord[c];
      if (Math.abs(cord.x - s.x) < 0.06 && Math.abs(cord.z - s.z) < 0.06) cross.cord.splice(c, 1);
    }
  }
  // Corrugated sheets were leaned onto the lot line. Where that line is a
  // shop setback, the sheet stands in the alley with the gate behind it.
  goods.sheet = goods.sheet.filter(onPlaster);
  function bridgePipes(list) {
    const k = SHEAR_K;
    const extra = [];
    const rows = list.filter(b => Math.max(b.sx, b.sz) > 0.35 && b.az != null);
    rows.sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      if (Math.abs(a.y - b.y) > 0.04) continue;
      const aZ = a.sz >= a.sx, bZ = b.sz >= b.sx;
      if (aZ && bZ) {
        const gap = (b.z - b.sz / 2) - (a.z + a.sz / 2);
        if (gap < -0.08 || gap > 1.05) continue;
        const wa = a.x + k * a.az, wb = b.x + k * b.az;
        if (Math.abs(wa - wb) < 0.03 || Math.abs(wa - wb) > 1.4) continue;
        const z = (a.z + a.sz / 2 + b.z - b.sz / 2) / 2;
        extra.push({
          x: (wa + wb) / 2 - k * z, y: a.y, z, az: z,
          sx: Math.abs(wa - wb) + 0.05, sy: Math.min(a.sy, b.sy), sz: 0.045
        });
      } else if (!aZ && !bZ) {
        const gap = (b.x - b.sx / 2) - (a.x + a.sx / 2);
        if (gap < -0.08 || gap > 1.05) continue;
        if (Math.abs(a.z - b.z) < 0.03 || Math.abs(a.z - b.z) > 1.4) continue;
        const x = (a.x + a.sx / 2 + b.x - b.sx / 2) / 2;
        const z = (a.z + b.z) / 2;
        extra.push({
          x, y: a.y, z, az: z,
          sx: 0.045, sy: Math.min(a.sy, b.sy), sz: Math.abs(a.z - b.z) + 0.05
        });
      }
    }
    return list.concat(extra);
  }
  Object.keys(pipes).forEach(k => {
    const parts = splitLong(pipes[k]).filter(seatOnWall);
    pipes[k] = bridgePipes(parts);
  });
  pipes.galv = pipes.galv.concat(cross.galv);
  pipes.cable = pipes.cable.concat(cross.cable);
  pipes.tube = cross.tube;
  pipes.warm = cross.warm;
  // Register spatially-thinned seated alley ceiling fluorescent tubes for dynamic alley lighting.
  const alleyTubeLights = (dressAlleys.tubeLights = []);
  const tubeGroups = [
    [cross.tube, 0xe2f0e8, 0.82],
    [cross.warm, 0xffdfb0, 0.88],
    [cross.green, 0xbce6c4, 0.72]
  ];
  for (let gi = 0; gi < tubeGroups.length; gi++) {
    const list = tubeGroups[gi][0];
    const col = new THREE.Color(tubeGroups[gi][1]);
    const gain = tubeGroups[gi][2];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.y < 1.8 || b.y > 5.8) continue;
      let close = false;
      for (let j = 0; j < alleyTubeLights.length; j++) {
        const q = alleyTubeLights[j];
        const dx = q.x - b.x, dz = q.z - b.z;
        if (dx * dx + dz * dz < 16.0) { close = true; break; }
      }
      if (close) continue;
      alleyTubeLights.push({
        id: "t" + alleyTubeLights.length,
        x: b.x + SHEAR_K * (b.az == null ? b.z : b.az),
        y: b.y,
        z: b.z,
        r: col.r, g: col.g, b: col.b,
        gain: gain,
        phase: (alleyTubeLights.length * 2.17) % 6.2832
      });
    }
  }
  const seatedDrains = splitLong(drains).filter(seatOnWall);
  // Goods were measured for the alley pour. On the earth they were a hand
  // above the road: crates, buckets, sacks and the low end of a downpipe.
  function dropToEarth(list) {
    for (let i = 0; i < list.length; i++) {
      const box = list[i];
      const top = __bus.pourTopAt(box.x, box.z);
      if (top >= 0.28) continue;
      const btm = box.y - Math.abs(box.sy) * 0.5;
      if (box.pile || (btm > 0.18 && btm < 0.48)) box.y -= (0.283 - top);
    }
  }
  [bits.grate, bits.board, bits.puddle, bits.scrap, bits.damp, goods.bucket, goods.sack, goods.bag, goods.crate, goods.sheet, goods.drum, goods.rag, gates, seatedDrains, pipes.galv, pipes.pvc].forEach(dropToEarth);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  function fillGoods(geo, mat, items) {
    fillInst.goods = true;
    const mesh = fillInst(geo, mat, items, placeBox);
    fillInst.goods = false;
    return mesh;
  }
  function streetMesh(mesh, shadow) {
    const list = fillInst.last && fillInst.last.length ? fillInst.last : (mesh ? [mesh] : []);
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m) continue;
      m.userData.street = 1;
      if (shadow) m.castShadow = true;
    }
  }
  fillInst.alley = true;
  [
    fillInst(unit, galv, pipes.galv, placeBox),
    fillInst(unit, pvc, pipes.pvc, placeBox),
    fillInst(unit, cable, pipes.cable, placeBox),
    fillInst(unit, loomMat, cross.loom, placeBox),
    fillInst(unit, cordMat, cross.cord, placeBox),
    fillInst(unit, tubeMat, pipes.tube, placeBox),
    fillInst(unit, warmTube, pipes.warm, placeBox),
    fillInst(unit, greenTube, cross.green, placeBox),
    fillInst(unit, drainMat, seatedDrains, placeBox),
    fillInst(unit, plankMat, cross.plank, placeBox),
    fillInst(unit, zincMat, cross.zinc, placeBox),
    fillInst(unit, plateMat, bits.grate, placeBox),
    fillInst(unit, dampMat, bits.damp, placeBox),
    fillInst(unit, plateMat, bits.plate, placeBox),
    fillInst(unit, paperMat, bits.paper, placeBox),
    fillInst(unit, crateMat, bits.board, placeBox),
    fillInst(unit, paperMat, bits.scrap, placeBox),
    fillGoods(new THREE.CylinderGeometry(0.5, 0.46, 1, 7), bucketMat, goods.bucket),
    fillGoods(unit, sackMat, goods.sack),
    fillGoods(unit, bagMat, goods.bag),
    fillGoods(unit, crateMat, goods.crate),
    fillInst(unit, zincMat, goods.sheet, placeBox),
    fillInst(unit, gateMat, gates, placeBox),
    fillInst(unit, signBoardMat, signs, placeBox),
    fillInst(unit, lanternMat, lanterns, placeBox),
    fillInst(unit, ragMat, goods.rag, placeBox),
    fillGoods(new THREE.CylinderGeometry(0.5, 0.48, 1, 8), drumMat, goods.drum)
  ].forEach(mesh => streetMesh(mesh, false));
  streetMesh(fillInst(unit, soffitMat, cross.soffit, placeBox), true);
  fillInst.alley = false;
  // Printed handbills. One shared sheet per wording, many pastings. stay 0
  // puts them through the shop stream: drawn in walk mode, and only while the
  // sheet sits in the frame.
  hangAlleyFlyers(flyers);
}

function hangAlleyFlyers(list) {
  if (!list.length) return;
  // The lot line is not the plaster. A sheet left on that line, or past the
  // end of a wall, hangs in the lane. Keep one only when the ground shell is
  // right behind it, and sit it on that face.
  city.updateMatrixWorld(true);
  const flyerWalls = [];
  for (let ci = 0; ci < city.children.length; ci++) {
    const o = city.children[ci];
    if (!o.isMesh || !o.geometry || !o.geometry.userData || o.geometry.userData.pack !== 1) continue;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    flyerWalls.push({ mesh: o, box: o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld) });
  }
  const flyerRay = new THREE.Raycaster();
  const flyerOrigin = new THREE.Vector3();
  const flyerDir = new THREE.Vector3();
  const flyerN = new THREE.Vector3();
  function plasterFace(x, y, z, ox, oz) {
    const near = [];
    for (let w = 0; w < flyerWalls.length; w++) {
      const b = flyerWalls[w].box;
      if (x < b.min.x - 0.8 || x > b.max.x + 0.8) continue;
      if (z < b.min.z - 0.8 || z > b.max.z + 0.8) continue;
      if (y < b.min.y - 0.5 || y > b.max.y + 0.5) continue;
      near.push(flyerWalls[w].mesh);
    }
    if (!near.length) return null;
    flyerOrigin.set(x + ox * 0.2, y, z + oz * 0.2);
    flyerDir.set(-ox, 0, -oz);
    flyerRay.set(flyerOrigin, flyerDir);
    flyerRay.far = 0.42;
    const hits = flyerRay.intersectObjects(near, false);
    if (!hits.length) return null;
    const hit = hits[0];
    if (!hit.face) return null;
    flyerN.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    if (flyerN.x * ox + flyerN.z * oz < 0.72) return null;
    if (hit.distance > 0.36) return null;
    return hit.point;
  }
  function openInset(anchor, face) {
    for (let i = 0; i < __bus.walkSolids.length; i++) {
      const b = __bus.walkSolids[i];
      if (b.ground == null) continue;
      if (Math.abs(b.x - anchor.x) > 0.08 || Math.abs(b.z - anchor.z) > 0.08) continue;
      if (Math.abs((b.x2 - b.x) - (anchor.x2 - anchor.x)) > 0.08) continue;
      if (Math.abs((b.z2 - b.z) - (anchor.z2 - anchor.z)) > 0.08) continue;
      return b.ground.indexOf(face) >= 0 ? 0.48 : 0.035;
    }
    return 0.035;
  }
  function onMouth(x, z) {
    for (let i = 0; i < __bus.laneMouths.length; i++) {
      const m = __bus.laneMouths[i];
      const da = m.along === "x" ? Math.abs(x - m.x) : Math.abs(z - m.z);
      const dc = m.along === "x" ? Math.abs(z - m.z) : Math.abs(x - m.x);
      if (da < m.half + 0.15 && dc < 0.75) return true;
    }
    return false;
  }
  const prevStay = __bus.addShopMesh.stay;
  const prevHours = __bus.addShopMesh.hours;
  const prevTrade = __bus.addShopMesh.trade;
  const prevSpin = __bus.addShopMesh.spin;
  const prevAz = __bus.addShopMesh.az;
  const prevPinX = __bus.addShopMesh.pinX;
  const prevPinZ = __bus.addShopMesh.pinZ;
  const prevBlade = __bus.addShopMesh.blade;
  __bus.addShopMesh.stay = 0;
  __bus.addShopMesh.hours = 0;
  __bus.addShopMesh.trade = 0;
  __bus.addShopMesh.az = null;
  __bus.addShopMesh.pinX = __bus.addShopMesh.pinZ = null;
  __bus.addShopMesh.blade = null;
  let hung = 0;
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    const alongX = f.face === "z";
    let best = null, bestD = 0.8;
    for (let a = 0; a < __bus.massAnchors.length; a++) {
      const an = __bus.massAnchors[a];
      if (alongX) {
        if (f.x < an.x - 0.35 || f.x > an.x2 + 0.35) continue;
        const dS = Math.abs(f.z - an.z2), dN = Math.abs(f.z - an.z);
        const d = Math.min(dS, dN);
        if (d < bestD) {
          bestD = d;
          best = { an: an, face: dS <= dN ? an.z2 : an.z, sign: dS <= dN ? 1 : -1, axis: "z", letter: dS <= dN ? "s" : "n" };
        }
      } else {
        if (f.z < an.z - 0.35 || f.z > an.z2 + 0.35) continue;
        const dE = Math.abs(f.x - an.x2), dW = Math.abs(f.x - an.x);
        const d = Math.min(dE, dW);
        if (d < bestD) {
          bestD = d;
          best = { an: an, face: dE <= dW ? an.x2 : an.x, sign: dE <= dW ? 1 : -1, axis: "x", letter: dE <= dW ? "e" : "w" };
        }
      }
    }
    if (!best) continue;
    const mat = alleyFlyerMats[f.design % alleyFlyerMats.length];
    const fw = mat.userData.fw;
    const fh = mat.userData.fh;
    const inset = openInset(best.an, best.letter);
    const proud = 0.012 + f.layer * 0.007;
    const bite = -inset + proud;
    const x = best.axis === "x" ? best.face + best.sign * bite : f.x;
    const z = best.axis === "z" ? best.face + best.sign * bite : f.z;
    const ox = best.axis === "x" ? best.sign : 0;
    const oz = best.axis === "z" ? best.sign : 0;
    const stuck = plasterFace(x, f.y, z, ox, oz);
    if (!stuck) continue;
    const px = stuck.x + ox * proud;
    const pz = stuck.z + oz * proud;
    if (onMouth(px, pz)) continue;
    const rot = best.axis === "x" ? (best.sign > 0 ? Math.PI / 2 : -Math.PI / 2) : (best.sign > 0 ? 0 : Math.PI);
    __bus.addShopMesh.spin = f.tilt || 0;
    __bus.addShopMesh(alleyFlyerGeo, mat, px, f.y, pz, rot, fw, fh, 1);
    hung++;
  }
  __bus.addShopMesh.stay = prevStay;
  __bus.addShopMesh.hours = prevHours || 0;
  __bus.addShopMesh.trade = prevTrade || 0;
  __bus.addShopMesh.spin = prevSpin || 0;
  __bus.addShopMesh.az = prevAz;
  __bus.addShopMesh.pinX = prevPinX;
  __bus.addShopMesh.pinZ = prevPinZ;
  __bus.addShopMesh.blade = prevBlade;
  __bus.flushShops();
  hangAlleyFlyers.hung = hung;
}

function nearestSlit(x, z, w, d) {
  let best = null;
  for (let i = 0; i < FOOT_LOTS.length; i++) {
    const L = FOOT_LOTS[i];
    const ox = L[0], oz = L[1], ow = L[2], od = L[3];
    if (Math.abs(ox - x) < 0.02 && Math.abs(oz - z) < 0.02) continue;
    const x0 = Math.max(x, ox), x1 = Math.min(x + w, ox + ow);
    const z0 = Math.max(z, oz), z1 = Math.min(z + d, oz + od);
    const candidates = [];
    if (x1 - x0 > 1.05) {
      const south = oz - (z + d);
      if (south > 0.4 && south < 2.15) candidates.push({ span: south, along: x1 - x0, mx: (x0 + x1) / 2, mz: z + d + south / 2, across: "z" });
      const north = z - (oz + od);
      if (north > 0.4 && north < 2.15) candidates.push({ span: north, along: x1 - x0, mx: (x0 + x1) / 2, mz: oz + od + north / 2, across: "z" });
    }
    if (z1 - z0 > 1.05) {
      const east = ox - (x + w);
      if (east > 0.4 && east < 2.15) candidates.push({ span: east, along: z1 - z0, mx: x + w + east / 2, mz: (z0 + z1) / 2, across: "x" });
      const west = x - (ox + ow);
      if (west > 0.4 && west < 2.15) candidates.push({ span: west, along: z1 - z0, mx: ox + ow + west / 2, mz: (z0 + z1) / 2, across: "x" });
    }
    for (let c = 0; c < candidates.length; c++) {
      const g = candidates[c];
      if (!best || g.span < best.span - 0.04) best = g;
    }
  }
  return best;
}

// The clear gap between the two faces that bound a lane, after the city shear.
// Shop plaster steps back from the lot line, so the bar is let into that face.
// A crossing where one side opens into another lane is left empty.
function laneSpan(ns, cross, along, thick, pad) {
  const k = SHEAR_K;
  const bite = 0.52;
  const margin = pad || 0;
  if (ns) {
    const centerW = cross + k * along;
    const z0 = along - margin, z1 = along + margin;
    let west = null, east = null;
    for (let i = 0; i < __bus.massAnchors.length; i++) {
      const a = __bus.massAnchors[i];
      if (z0 < a.z + 0.05 || z1 > a.z2 - 0.05) continue;
      const wFace = a.x2 + k * a.az;
      const eFace = a.x + k * a.az;
      if (eFace < centerW - 0.05 && wFace > centerW + 0.05) continue;
      if (wFace <= centerW + 0.05) {
        if (west == null || wFace > west) west = wFace;
      } else if (eFace >= centerW - 0.05) {
        if (east == null || eFace < east) east = eFace;
      }
    }
    if (west == null || east == null) return null;
    const slackW = (centerW - thick * 0.5) - west;
    const slackE = east - (centerW + thick * 0.5);
    if (slackW < -0.3 || slackE < -0.3 || Math.abs(slackW - slackE) > 0.9) return null;
    const gap = east - west;
    if (gap < 0.35 || gap > 7.2) return null;
    const mid = (west + east) * 0.5;
    return { span: gap + bite * 2, x: mid - k * along, z: along, az: along };
  }
  const centerW = along + k * cross;
  const x0 = centerW - margin, x1 = centerW + margin;
  let south = null, north = null;
  for (let i = 0; i < __bus.massAnchors.length; i++) {
    const a = __bus.massAnchors[i];
    const ax0 = a.x + k * a.az, ax1 = a.x2 + k * a.az;
    if (x0 < ax0 + 0.05 || x1 > ax1 - 0.05) continue;
    if (a.z2 <= cross + 0.08) {
      if (south == null || a.z2 > south) south = a.z2;
    } else if (a.z >= cross - 0.08) {
      if (north == null || a.z < north) north = a.z;
    }
  }
  if (south == null || north == null) return null;
  const slackS = (cross - thick * 0.5) - south;
  const slackN = north - (cross + thick * 0.5);
  if (slackS < -0.3 || slackN < -0.3 || Math.abs(slackS - slackN) > 0.9) return null;
  const gap = north - south;
  if (gap < 0.35 || gap > 7.2) return null;
  const mid = (south + north) * 0.5;
  return { span: gap + bite * 2, x: along, z: mid, az: mid };
}

// The sheet is a solid plate of tenements cut by thin streets. The traced
// parcels left courts of bare ground between them, so the block read as a
// scatter. Fill those holes with parcels up to the streets, the compound
// and the metre slits. A slit already bounded by two walls stays open.
// That fill also built across the old crossings, so each alley stopped at
// the next new parcel. Cut those plugs back out of the new parcels only.
function indexBuiltMasses() {
  __bus.massBuckets = new Array(SITE_W * SITE_D);
  function add(L) {
    const x0 = Math.max(0, Math.floor(L[0]));
    const z0 = Math.max(0, Math.floor(L[1]));
    const x1 = Math.min(SITE_W - 1, Math.floor(L[0] + L[2] - 1e-6));
    const z1 = Math.min(SITE_D - 1, Math.floor(L[1] + L[3] - 1e-6));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (x + 1 <= L[0] || x >= L[0] + L[2] || z + 1 <= L[1] || z >= L[1] + L[3]) continue;
        const i = z * SITE_W + x;
        let bucket = __bus.massBuckets[i];
        if (!bucket) __bus.massBuckets[i] = bucket = [];
        bucket.push(L);
      }
    }
  }
  for (let i = 0; i < FOOT_LOTS.length; i++) {
    const L = FOOT_LOTS[i];
    if (L[0] < court.x2 && L[0] + L[2] > court.x && L[1] < court.z2 && L[1] + L[3] > court.z) continue;
    if (L[0] < TEMPLE_X + TEMPLE_W && L[0] + L[2] > TEMPLE_X && L[1] < TEMPLE_Z + TEMPLE_D && L[1] + L[3] > TEMPLE_Z) continue;
    add(L);
  }
}

// Walk pockets left by the infill are joined by a slot cut through the new
// parcels. Original lots, the compound and the temple stay where they are.
// The slot is cut wide enough for a body of about a quarter metre on each side.
function linkInfillAlleys(baseCount) {
  const W = SITE_W, D = SITE_D, N = W * D, PAD = 0.58, CLEAR = 0.72, S = 0.5;
  const GX = 420, GZ = 240, GN = GX * GZ;
  const soft = new Uint8Array(N);
  for (let i = baseCount; i < FOOT_LOTS.length; i++) {
    const r = FOOT_LOTS[i];
    for (let z = r[1]; z < r[1] + r[3]; z++) {
      for (let x = r[0]; x < r[0] + r[2]; x++) soft[z * W + x] = 1;
    }
  }
  const wasSoft = new Uint8Array(soft);
  const hardRects = [];
  for (let i = 0; i < baseCount; i++) {
    const L = FOOT_LOTS[i];
    if (L[0] < court.x2 && L[0] + L[2] > court.x && L[1] < court.z2 && L[1] + L[3] > court.z) continue;
    if (L[0] < TEMPLE_X + TEMPLE_W && L[0] + L[2] > TEMPLE_X && L[1] < TEMPLE_Z + TEMPLE_D && L[1] + L[3] > TEMPLE_Z) continue;
    hardRects.push(L);
  }
  hardRects.push(
    [82, 39.05, 41.18, 12.43],
    [82, 51.43, 17.24, 26.87],
    [99.18, 51.43, 24, 26.82],
    [103.42, 78.25, 19.76, 6.3],
    [91.15, 78.22, 12.27, 6.33],
    [TEMPLE_X, TEMPLE_Z, TEMPLE_W, TEMPLE_D],
    [57.75 - 0.78, 74.25 - 0.78, 1.56, 1.56],
    [21.2 - 0.56, 99 - 0.42, 1.12, 0.84]
  );
  const hardF = new Uint8Array(GN);
  for (let r = 0; r < hardRects.length; r++) {
    const rect = hardRects[r];
    const x0 = Math.max(0, Math.floor((rect[0] - PAD) / S));
    const z0 = Math.max(0, Math.floor((rect[1] - PAD) / S));
    const x1 = Math.min(GX - 1, Math.floor((rect[0] + rect[2] + PAD) / S - 1e-9));
    const z1 = Math.min(GZ - 1, Math.floor((rect[1] + rect[3] + PAD) / S - 1e-9));
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const px = (ix + 0.5) * S, pz = (iz + 0.5) * S;
        if (px > rect[0] - PAD && px < rect[0] + rect[2] + PAD && pz > rect[1] - PAD && pz < rect[1] + rect[3] + PAD) {
          hardF[iz * GX + ix] = 1;
        }
      }
    }
  }
  function hitsSoft(px, pz, rad) {
    const x0 = Math.max(0, Math.floor(px - rad));
    const x1 = Math.min(W - 1, Math.floor(px + rad - 1e-9));
    const z0 = Math.max(0, Math.floor(pz - rad));
    const z1 = Math.min(D - 1, Math.floor(pz + rad - 1e-9));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (px > x - rad && px < x + 1 + rad && pz > z - rad && pz < z + 1 + rad && soft[z * W + x]) return true;
      }
    }
    return false;
  }
  function walkable(ix, iz) {
    if (hardF[iz * GX + ix]) return false;
    return !hitsSoft((ix + 0.5) * S, (iz + 0.5) * S, PAD);
  }
  function flood() {
    const comp = new Int32Array(GN);
    for (let i = 0; i < GN; i++) comp[i] = -1;
    const sizes = [];
    const qx = new Int32Array(GN), qz = new Int32Array(GN);
    let nComp = 0;
    for (let iz = 0; iz < GZ; iz++) {
      for (let ix = 0; ix < GX; ix++) {
        const s = iz * GX + ix;
        if (comp[s] >= 0 || !walkable(ix, iz)) continue;
        let qh = 0, qt = 0, size = 0;
        qx[qt] = ix; qz[qt] = iz; qt++;
        comp[s] = nComp;
        while (qh < qt) {
          const cx = qx[qh], cz = qz[qh]; qh++;
          size++;
          const nbs = [[cx - 1, cz], [cx + 1, cz], [cx, cz - 1], [cx, cz + 1]];
          for (let k = 0; k < 4; k++) {
            const nx = nbs[k][0], nz = nbs[k][1];
            if (nx < 0 || nz < 0 || nx >= GX || nz >= GZ) continue;
            const ni = nz * GX + nx;
            if (comp[ni] >= 0 || !walkable(nx, nz)) continue;
            comp[ni] = nComp;
            qx[qt] = nx; qz[qt] = nz; qt++;
          }
        }
        sizes.push({ id: nComp, size: size });
        nComp++;
      }
    }
    return { comp: comp, sizes: sizes };
  }
  function runOf(points) {
    const seen = new Uint8Array(N);
    let n = 0;
    for (let k = 0; k < points.length; k++) {
      const i = points[k];
      const px = ((i % GX) + 0.5) * S, pz = (((i / GX) | 0) + 0.5) * S;
      const x0 = Math.max(0, Math.floor(px - CLEAR));
      const x1 = Math.min(W - 1, Math.floor(px + CLEAR - 1e-9));
      const z0 = Math.max(0, Math.floor(pz - CLEAR));
      const z1 = Math.min(D - 1, Math.floor(pz + CLEAR - 1e-9));
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (px <= x - CLEAR || px >= x + 1 + CLEAR || pz <= z - CLEAR || pz >= z + 1 + CLEAR) continue;
          const ci = z * W + x;
          if (!soft[ci] || seen[ci]) continue;
          seen[ci] = 1;
          n++;
        }
      }
    }
    return { seen: seen, n: n };
  }
  const cost = new Int32Array(GN);
  const prev = new Int32Array(GN);
  const seenB = new Int32Array(GN);
  const dq = new Int32Array(GN * 3);
  let mark = 1;
  for (let round = 0; round < 4; round++) {
    const flooded = flood();
    const sizes = flooded.sizes;
    if (sizes.length <= 1) break;
    sizes.sort(function (a, b) { return b.size - a.size; });
    const main = sizes[0].id;
    const comp = flooded.comp;
    let progressed = false;
    for (let si = 1; si < sizes.length; si++) {
      const src = sizes[si].id;
      mark++;
      if (mark > 0x6fffffff) { seenB.fill(0); mark = 1; }
      let qh = GN, qt = GN, hit = -1;
      for (let i = 0; i < GN; i++) {
        if (comp[i] !== src) continue;
        seenB[i] = mark;
        cost[i] = 0;
        prev[i] = -1;
        dq[qt++] = i;
      }
      if (qt === qh) continue;
      while (qh < qt) {
        const i = dq[qh++];
        if (comp[i] === main) { hit = i; break; }
        const ix = i % GX, iz = (i / GX) | 0;
        const nbs = [[ix - 1, iz], [ix + 1, iz], [ix, iz - 1], [ix, iz + 1]];
        for (let k = 0; k < 4; k++) {
          const nx = nbs[k][0], nz = nbs[k][1];
          if (nx < 0 || nz < 0 || nx >= GX || nz >= GZ) continue;
          const ni = nz * GX + nx;
          if (seenB[ni] === mark || hardF[ni]) continue;
          const blocked = hitsSoft((nx + 0.5) * S, (nz + 0.5) * S, PAD);
          seenB[ni] = mark;
          cost[ni] = cost[i] + (blocked ? 1 : 0);
          prev[ni] = i;
          if (blocked) dq[qt++] = ni;
          else dq[--qh] = ni;
        }
      }
      if (hit < 0) continue;
      const seq = [];
      for (let i = hit, guard = 0; i >= 0 && guard < 8000; i = prev[i], guard++) seq.push(i);
      seq.reverse();
      let a = 0, b = seq.length - 1;
      const gapBlocked = function (i) {
        return hitsSoft(((i % GX) + 0.5) * S, (((i / GX) | 0) + 0.5) * S, PAD);
      };
      while (a < b && !gapBlocked(seq[a])) a++;
      while (b > a && !gapBlocked(seq[b])) b--;
      a = Math.max(0, a - 1);
      b = Math.min(seq.length - 1, b + 1);
      const gap = seq.slice(a, b + 1);
      const stair = runOf(gap);
      let best = stair, bestIsGap = true;
      const xA = gap[0] % GX, zA = (gap[0] / GX) | 0;
      const xB = gap[gap.length - 1] % GX, zB = (gap[gap.length - 1] / GX) | 0;
      const line = function (x0, z0, x1, z1, into) {
        const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
        if (!n) { into.push(z0 * GX + x0); return true; }
        for (let s = 0; s <= n; s++) {
          const ix = x0 + Math.round((x1 - x0) * (s / n));
          const iz = z0 + Math.round((z1 - z0) * (s / n));
          if (hardF[iz * GX + ix]) return false;
          into.push(iz * GX + ix);
        }
        return true;
      };
      const bends = [[], []];
      const okBend = [
        line(xA, zA, xB, zA, bends[0]) && line(xB, zA, xB, zB, bends[0]),
        line(xA, zA, xA, zB, bends[1]) && line(xA, zB, xB, zB, bends[1])
      ];
      for (let c = 0; c < 2; c++) {
        if (!okBend[c]) continue;
        const alt = runOf(bends[c]);
        if (alt.n <= Math.max(stair.n, 1) * 1.35 && (bestIsGap || alt.n < best.n)) {
          best = alt;
          bestIsGap = false;
        }
      }
      for (let i = 0; i < N; i++) if (best.seen[i]) soft[i] = 0;
      progressed = true;
    }
    if (!progressed) break;
  }
  const used = new Uint8Array(N);
  const rects = [];
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      if (!soft[z * W + x] || used[z * W + x]) continue;
      const capW = 5 + ((x * 13 + z * 7) % 4);
      const capD = 5 + ((x * 3 + z * 11) % 4);
      let w = 0;
      while (x + w < W && w < capW && soft[z * W + x + w] && !used[z * W + x + w]) w++;
      if (w < 2) continue;
      let d = 1;
      while (z + d < D && d < capD) {
        let ok = true;
        for (let k = 0; k < w; k++) if (!soft[(z + d) * W + x + k] || used[(z + d) * W + x + k]) { ok = false; break; }
        if (!ok) break;
        d++;
      }
      if (d < 2) continue;
      rects.push([x, z, w, d]);
      for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) used[zz * W + xx] = 1;
    }
  }
  // A one-metre remainder is still the building. Leaving it out opened a hole
  // where the block had been, and the signs and shop fittings stayed in the air.
  function stripFree(x, z, w, d) {
    if (x < 0 || z < 0 || x + w > W || z + d > D) return false;
    for (let zz = z; zz < z + d; zz++) {
      for (let xx = x; xx < x + w; xx++) {
        if (!soft[zz * W + xx] || used[zz * W + xx]) return false;
      }
    }
    return true;
  }
  function takeStrip(x, z, w, d) {
    for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) used[zz * W + xx] = 1;
  }
  for (let pass = 0; pass < 6; pass++) {
    let grew = false;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const tries = [
        [r[0], r[1] - 1, r[2], 1, function () { r[1] -= 1; r[3] += 1; }],
        [r[0], r[1] + r[3], r[2], 1, function () { r[3] += 1; }],
        [r[0] - 1, r[1], 1, r[3], function () { r[0] -= 1; r[2] += 1; }],
        [r[0] + r[2], r[1], 1, r[3], function () { r[2] += 1; }]
      ];
      for (let t = 0; t < tries.length; t++) {
        const s = tries[t];
        if (!stripFree(s[0], s[1], s[2], s[3])) continue;
        s[4]();
        takeStrip(s[0], s[1], s[2], s[3]);
        grew = true;
      }
    }
    if (!grew) break;
  }
  FOOT_LOTS.length = baseCount;
  for (let i = 0; i < rects.length; i++) FOOT_LOTS.push(rects[i]);
  const lane = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (wasSoft[i] && !soft[i]) lane[i] = 1;
  const lq = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (lane[z * W + x]) lq.push(x, z);
  for (let h = 0; h < lq.length; h += 2) {
    const x = lq[h], z = lq[h + 1];
    const nbs = [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]];
    for (let k = 0; k < 4; k++) {
      const nx = nbs[k][0], nz = nbs[k][1];
      if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
      const ni = nz * W + nx;
      if (lane[ni] || !soft[ni] || used[ni]) continue;
      lane[ni] = 1;
      lq.push(nx, nz);
    }
  }
  const laneUsed = new Uint8Array(N);
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      if (!lane[z * W + x] || laneUsed[z * W + x]) continue;
      let w = 0;
      while (x + w < W && w < 6 && lane[z * W + x + w] && !laneUsed[z * W + x + w]) w++;
      let d = 1;
      while (z + d < D) {
        let row = true;
        for (let k = 0; k < w; k++) if (!lane[(z + d) * W + x + k] || laneUsed[(z + d) * W + x + k]) { row = false; break; }
        if (!row) break;
        d++;
      }
      for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) laneUsed[zz * W + xx] = 1;
      const cx = x + w / 2, cz = z + d / 2;
      let overlap = false;
      for (let i = 0; i < VOIDS.length; i++) {
        const v = VOIDS[i];
        if (v.court || v.notch) continue;
        if (cx > v.x && cx < v.x2 && cz > v.z && cz < v.z2) { overlap = true; break; }
      }
      if (overlap) continue;
      FOOT_STREETS.push([x, z, w, d]);
      VOIDS.push({ x: x, z: z, x2: x + w, z2: z + d, link: true });
    }
  }
}

function cityContains(x, z) {
  const poly = CITY_EDGE;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const hit = ((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function inTempleCourt(px, pz) {
  return px > TEMPLE_X - 0.05 && px < TEMPLE_X + TEMPLE_W + 0.35
    && pz > TEMPLE_Z + TEMPLE_D - 0.05 && pz < TEMPLE_Z + TEMPLE_D + 4.4;
}

function marginOpen(x, z, w, d, face) {
  const origin = __bus.facePose(x, z, w, d, face, 0.5, 0.2, 0);
  const dir = face === "n" ? [0, -1] : face === "s" ? [0, 1] : face === "w" ? [-1, 0] : [1, 0];
  let outside = 0;
  for (let t = 0.6; t <= 3.4; t += 0.4) {
    const px = origin.x + dir[0] * t;
    const pz = origin.z + dir[1] * t;
    if (px < 0.2 || pz < 0.2 || px > SITE_W - 0.2 || pz > SITE_D - 0.2) return false;
    if (__bus.massCovers(px, pz, x, z, w, d)) return false;
    if (!cityContains(px, pz)) outside++;
  }
  return outside >= 4;
}

function clipLotToCity(lot) {
  const x0 = lot[0], z0 = lot[1], x1 = lot[0] + lot[2], z1 = lot[1] + lot[3];
  let minX = 1e9, minZ = 1e9, maxX = -1, maxZ = -1, n = 0;
  for (let z = z0 + 0.25; z < z1; z += 0.5) {
    for (let x = x0 + 0.25; x < x1; x += 0.5) {
      if (!cityContains(x, z)) continue;
      n++;
      if (x < minX) minX = x;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (z > maxZ) maxZ = z;
    }
  }
  if (n < 4) return null;
  let nx0 = Math.max(x0, minX - 0.25), nz0 = Math.max(z0, minZ - 0.25);
  let nx1 = Math.min(x1, maxX + 0.25), nz1 = Math.min(z1, maxZ + 0.25);
  const cornerIn = cityContains(nx0 + 0.2, nz0 + 0.2) && cityContains(nx1 - 0.2, nz0 + 0.2)
    && cityContains(nx0 + 0.2, nz1 - 0.2) && cityContains(nx1 - 0.2, nz1 - 0.2);
  if (!cornerIn) { nx0 = minX; nz0 = minZ; nx1 = maxX; nz1 = maxZ; }
  const w = nx1 - nx0, d = nz1 - nz0;
  if (w < 2.4 || d < 2.4 || w * d < lot[2] * lot[3] * 0.2) return null;
  return [Math.round(nx0 * 100) / 100, Math.round(nz0 * 100) / 100, Math.round(w * 100) / 100, Math.round(d * 100) / 100];
}

function lotOverlaps(l, x, z, w, d) {
  return l[0] < x + w && l[0] + l[2] > x && l[1] < z + d && l[1] + l[3] > z;
}

function trimTempleCourt(lot) {
  // North and side gaps keep the eaves off the neighbouring walls.
  // South of the door is the court.
  const rx = TEMPLE_X - 0.5, rz = TEMPLE_Z - 1.05, rw = TEMPLE_W + 1.0, rd = 1.05 + TEMPLE_D + 4.5;
  const x = lot[0], z = lot[1], w = lot[2], d = lot[3];
  const x2 = x + w, z2 = z + d, rx2 = rx + rw, rz2 = rz + rd;
  if (x2 <= rx || x >= rx2 || z2 <= rz || z >= rz2) return lot;
  const tw = Math.min(x2, TEMPLE_X + TEMPLE_W) - Math.max(x, TEMPLE_X);
  const td = Math.min(z2, TEMPLE_Z + TEMPLE_D) - Math.max(z, TEMPLE_Z);
  if (tw > w * 0.5 && td > d * 0.5) return lot;
  const pieces = [];
  if (rx - x >= 2.4) pieces.push([x, z, rx - x, d]);
  if (x2 - rx2 >= 2.4) pieces.push([rx2, z, x2 - rx2, d]);
  if (rz - z >= 2.4) pieces.push([x, z, w, rz - z]);
  if (z2 - rz2 >= 2.4) pieces.push([x, rz2, w, z2 - rz2]);
  let best = null, bestA = 0;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    if (p[2] < 2.4 || p[3] < 2.4) continue;
    if (p[0] < rx2 && p[0] + p[2] > rx && p[1] < rz2 && p[1] + p[3] > rz) continue;
    const a = p[2] * p[3];
    if (a > bestA) { best = p; bestA = a; }
  }
  return best;
}

function shapeLotsToSheet() {
  const next = [];
  for (let i = 0; i < FOOT_LOTS.length; i++) {
    const clipped = clipLotToCity(FOOT_LOTS[i]);
    if (!clipped) continue;
    const trimmed = trimTempleCourt(clipped);
    if (trimmed) next.push(trimmed);
  }
  FOOT_LOTS.length = 0;
  for (let i = 0; i < next.length; i++) FOOT_LOTS.push(next[i]);
  function hitsStreet(x, z, w, d) {
    for (let i = 0; i < VOIDS.length; i++) {
      const v = VOIDS[i];
      if (v.court) continue;
      if (x < v.x2 - 0.05 && x + w > v.x + 0.05 && z < v.z2 - 0.05 && z + d > v.z + 0.05) return true;
    }
    return false;
  }
  function blocked(l) {
    return lotOverlaps(l, court.x, court.z, court.x2 - court.x, court.z2 - court.z)
      || lotOverlaps(l, TEMPLE_X - 0.2, TEMPLE_Z - 0.2, TEMPLE_W + 0.5, TEMPLE_D + 4.6);
  }
  let guard = 0, changed = true;
  while (changed && guard++ < 6) {
    changed = false;
    for (let i = 0; i < FOOT_LOTS.length; i++) {
      const a = FOOT_LOTS[i];
      if (blocked(a)) continue;
      for (let j = i + 1; j < FOOT_LOTS.length; j++) {
        const b = FOOT_LOTS[j];
        if (blocked(b)) continue;
        let merged = null;
        const gapX = Math.max(a[0], b[0]) - Math.min(a[0] + a[2], b[0] + b[2]);
        const row = Math.abs(a[1] - b[1]) < 0.4 && Math.abs((a[1] + a[3]) - (b[1] + b[3])) < 0.45;
        if (row && gapX > -0.15 && gapX < 0.42) {
          const x0 = Math.min(a[0], b[0]);
          const x1 = Math.max(a[0] + a[2], b[0] + b[2]);
          const z0 = Math.min(a[1], b[1]);
          const z1 = Math.max(a[1] + a[3], b[1] + b[3]);
          if (x1 - x0 <= 16.5 && z1 - z0 <= 13) merged = [x0, z0, x1 - x0, z1 - z0];
        }
        const gapZ = Math.max(a[1], b[1]) - Math.min(a[1] + a[3], b[1] + b[3]);
        const col = Math.abs(a[0] - b[0]) < 0.4 && Math.abs((a[0] + a[2]) - (b[0] + b[2])) < 0.45;
        if (!merged && col && gapZ > -0.15 && gapZ < 0.42) {
          const x0 = Math.min(a[0], b[0]);
          const x1 = Math.max(a[0] + a[2], b[0] + b[2]);
          const z0 = Math.min(a[1], b[1]);
          const z1 = Math.max(a[1] + a[3], b[1] + b[3]);
          if (x1 - x0 <= 13 && z1 - z0 <= 16.5) merged = [x0, z0, x1 - x0, z1 - z0];
        }
        if (!merged || hitsStreet(merged[0], merged[1], merged[2], merged[3]) || blocked(merged)) continue;
        FOOT_LOTS[i] = merged;
        FOOT_LOTS.splice(j, 1);
        changed = true;
        break;
      }
      if (changed) break;
    }
  }
}

function fillUntracedParcels() {
  shapeLotsToSheet();
  const W = SITE_W, D = SITE_D;
  const baseCount = FOOT_LOTS.length;
  const occ = new Uint8Array(W * D);
  function paint(x, z, w, d, v) {
    const x0 = Math.max(0, Math.floor(x)), z0 = Math.max(0, Math.floor(z));
    const x1 = Math.min(W, Math.ceil(x + w)), z1 = Math.min(D, Math.ceil(z + d));
    for (let zz = z0; zz < z1; zz++) {
      for (let xx = x0; xx < x1; xx++) {
        if (xx + 1 <= x || xx >= x + w || zz + 1 <= z || zz >= z + d) continue;
        const i = zz * W + xx;
        if (occ[i] === 3) continue;
        if (v === 1 && (occ[i] === 2 || occ[i] === 3)) continue;
        occ[i] = v;
      }
    }
  }
  FOOT_STREETS.forEach(s => paint(s[0], s[1], s[2], s[3], 2));
  paint(court.x, court.z, court.x2 - court.x, court.z2 - court.z, 3);
  // Apron in front of the gate and the old people's centre. Infill used to
  // wall this up, so the south doors opened into a tenement.
  paint(82, 84.55, 41.22, 2.35, 3);
  // The hall plus the netted court in front of the south door. Infill used
  // to close that court, so the gate, censer and plaque sat inside a tenement.
  paint(TEMPLE_X - 0.5, TEMPLE_Z - 1.05, TEMPLE_W + 1.0, 1.05 + TEMPLE_D + 4.55, 3);
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      if (!cityContains(x + 0.5, z + 0.5)) occ[z * W + x] = 3;
    }
  }
  FOOT_LOTS.forEach(L => paint(L[0], L[1], L[2], L[3], 1));
  const alley = new Uint8Array(W * D);
  function nearest(x, z, dx, dz) {
    for (let s = 1; s <= 3; s++) {
      const xx = x + dx * s, zz = z + dz * s;
      if (xx < 0 || zz < 0 || xx >= W || zz >= D) return 0;
      const cell = occ[zz * W + xx];
      if (cell === 1 || cell === 3) return s;
      if (cell === 2) return 0;
    }
    return 0;
  }
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      if (occ[z * W + x]) continue;
      const L = nearest(x, z, -1, 0), R = nearest(x, z, 1, 0);
      const U = nearest(x, z, 0, -1), Dn = nearest(x, z, 0, 1);
      if ((L && R && L + R <= 3) || (U && Dn && U + Dn <= 3)) alley[z * W + x] = 1;
    }
  }
  function free(x, z) {
    return x >= 0 && z >= 0 && x < W && z < D && occ[z * W + x] === 0 && !alley[z * W + x];
  }
  function take(x, z, w, d) {
    FOOT_LOTS.push([x, z, w, d]);
    for (let zz = z; zz < z + d; zz++) {
      for (let xx = x; xx < x + w; xx++) occ[zz * W + xx] = 1;
    }
  }
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      if (!free(x, z)) continue;
      const capW = 7 + ((x * 13 + z * 7) % 8);
      const capD = 6 + ((x * 3 + z * 11) % 6);
      let w = 0;
      while (x + w < W && w < capW && free(x + w, z)) w++;
      if (w < 3) continue;
      let d = 1;
      while (z + d < D && d < capD) {
        let ok = true;
        for (let k = 0; k < w; k++) if (!free(x + k, z + d)) { ok = false; break; }
        if (!ok) break;
        d++;
      }
      if (d < 3) continue;
      take(x, z, w, d);
    }
  }
  linkInfillAlleys(baseCount);
  indexBuiltMasses();
  // Register walkable interior corridors/aprons reachable from mapped alleys or the city edge
  // so dressAlleys() pours continuous concrete pavement (0.285 m) and shops never sit on unpoured gaps.
  (function paveWalkableCorridors() {
    const N = W * D;
    const openG = new Uint8Array(N);
    const inVoid = new Uint8Array(N);
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const cx = x + 0.5, cz = z + 0.5;
        if (!cityContains(cx, cz)) continue;
        if (__bus.massCovers(cx, cz, -99, -99, 0, 0)) continue;
        if (inTempleCourt(cx, cz)) continue;
        const idx = z * W + x;
        openG[idx] = 1;
        for (let i = 0; i < VOIDS.length; i++) {
          const v = VOIDS[i];
          if (v.court || v.notch) continue;
          if (cx >= v.x && cx <= v.x2 && cz >= v.z && cz <= v.z2) { inVoid[idx] = 1; break; }
        }
      }
    }
    const reach = new Uint8Array(N);
    const q = [];
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const idx = z * W + x;
        if (!openG[idx]) continue;
        const atRim = x === 0 || z === 0 || x === W - 1 || z === D - 1
          || !cityContains(x - 0.5, z + 0.5) || !cityContains(x + 1.5, z + 0.5)
          || !cityContains(x + 0.5, z - 0.5) || !cityContains(x + 0.5, z + 1.5);
        if (inVoid[idx] || atRim) { reach[idx] = 1; q.push(x, z); }
      }
    }
    for (let h = 0; h < q.length; h += 2) {
      const cx = q[h], cz = q[h + 1];
      const nbs = [[cx - 1, cz], [cx + 1, cz], [cx, cz - 1], [cx, cz + 1]];
      for (let k = 0; k < 4; k++) {
        const nx = nbs[k][0], nz = nbs[k][1];
        if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
        const ni = nz * W + nx;
        if (openG[ni] && !reach[ni]) { reach[ni] = 1; q.push(nx, nz); }
      }
    }
    const used = new Uint8Array(N);
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const idx = z * W + x;
        if (!openG[idx] || !reach[idx] || inVoid[idx] || used[idx]) continue;
        let rw = 0;
        while (x + rw < W && rw < 6 && openG[z * W + x + rw] && reach[z * W + x + rw] && !inVoid[z * W + x + rw] && !used[z * W + x + rw]) rw++;
        let rd = 1;
        while (z + rd < D && rd < 24) {
          let ok = true;
          for (let k = 0; k < rw; k++) {
            const ci = (z + rd) * W + x + k;
            if (!openG[ci] || !reach[ci] || inVoid[ci] || used[ci]) { ok = false; break; }
          }
          if (!ok) break;
          rd++;
        }
        for (let zz = z; zz < z + rd; zz++) for (let xx = x; xx < x + rw; xx++) used[zz * W + xx] = 1;
        if (Math.max(rw, rd) >= 2) {
          VOIDS.push({ x: x, z: z, x2: x + rw, z2: z + rd, link: true, apron: true });
        }
      }
    }
    // Continuous concrete apron along the Yamen / Old People's Centre south street and Tin Hau Temple forecourt mouth.
    VOIDS.push({ x: 82.0, z: 84.55, x2: 123.22, z2: 87.05, link: true, apron: true });
    VOIDS.push({ x: TEMPLE_X - 0.05, z: TEMPLE_Z + TEMPLE_D, x2: TEMPLE_X + TEMPLE_W + 0.35, z2: TEMPLE_Z + TEMPLE_D + 4.6, link: true, apron: true });
  })();
}

// Every parcel from the sheet, plus the holes the trace left inside the wall.
// Slivers are kept: the old carve dropped anything under about 4.6 m, which
// is why edge buildings disappeared.
function placeFootprint() {
  fillUntracedParcels();
  const temple = { x: TEMPLE_X, z: TEMPLE_Z, x2: TEMPLE_X + TEMPLE_W, z2: TEMPLE_Z + TEMPLE_D };
  FOOT_LOTS.forEach(L => {
    const x = L[0], z = L[1], w = L[2], d = L[3];
    if (x < court.x2 && x + w > court.x && z < court.z2 && z + d > court.z) return;
    if (x < temple.x2 && x + w > temple.x && z < temple.z2 && z + d > temple.z) return;
    const id = lotZone(x, z, w, d);
    const zone = ZONES[id] || ZONES.lane;
    let floors = storeysAt(x, z, w, d);
    if (nearCourt(x, z, w, d)) floors = Math.max(floors, 11);
    addMass(x, z, w, d, floors, zoneMeta(id));
    if (zone.nets && rnd() > 0.55) {
      const lift = rnd();
      const gap = nearestSlit(x, z, w, d);
      const owns = gap && (gap.across === "z" ? z <= gap.mz : x <= gap.mx);
      if (gap && owns) slitNets.push({ gap, y: 3.05 + lift * 1.7 });
    }
  });
}

function placeSlitNets() {
  slitNets.forEach(item => {
    const gap = item.gap;
    const ns = gap.across === "x";
    const netW = Math.min(gap.along * 0.92, 3.2);
    const g = laneSpan(ns, ns ? gap.mx : gap.mz, ns ? gap.mz : gap.mx, gap.span, netW * 0.4);
    if (!g) return;
    const geo = ns
      ? new THREE.PlaneGeometry(g.span, netW)
      : new THREE.PlaneGeometry(netW, g.span);
    const net = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x2a2724, transparent: true, opacity: 0.5, side: THREE.DoubleSide, clippingPlanes: __bus.clips
    }));
    net.rotation.x = -Math.PI / 2;
    net.position.set(g.x, item.y, g.z);
    net.userData.street = 1;
    net.userData.alley = 1;
    net.userData.squareZ = g.az;
    city.add(net);
  });
  slitNets.length = 0;
}

// The board has to sit on plaster that is actually there. A setback, or a lot
// the footprint skipped, used to leave the enamel hanging over the pavement.
function faceWallTop(x, z, w, d, face) {
  let floors = storeysAt(x, z, w, d);
  if (nearCourt(x, z, w, d)) floors = Math.max(floors, 11);
  const step = massStep(x, z, w, d, floors);
  if (step && step[face] > 0.15) return step.from * FLOOR_H;
  return floors * FLOOR_H;
}

function dressOuterBlades() {
  const WORDS = {
    n: ["牙科", "牙醫", "鑲牙", "脫牙", "醫務", "西醫", "跌打", "藥房", "涼茶", "診所", "牙科診所", "鑲牙脫牙"],
    e: ["牙科", "醫務", "藥房", "士多", "涼茶", "理髮", "五金", "冰室", "米舖", "診所", "跌打"],
    s: ["士多", "冰室", "米舖", "理髮", "藥房", "涼茶", "醫務", "燒味"],
    w: ["牙科", "牙醫", "鑲牙", "醫務", "士多", "冰室", "涼茶", "理髮", "五金", "藥房", "跌打"]
  };
  const PAL = [
    ["#f4f1ea", "#1a1612", 0.22],
    ["#f7f4ee", "#9d1c1c", 0.3],
    ["#fffdf8", "#8d1a1a", 0.26],
    ["#f3efe4", "#142033", 0.2],
    ["#9d1c1c", "#f6efe4", 0.36],
    ["#f6e7a0", "#1a1612", 0.24],
    ["#f7f7f4", "#1a3a6b", 0.22]
  ];
  const metal = __bus.shopFinish.metal;
  let nBlade = 0;
  const placedBlades = { n: [], e: [], s: [], w: [] };
  function bladeFits(face, wall, pos, y, h) {
    const list = placedBlades[face];
    const y0 = y - h * 0.5, y1 = y + h * 0.5;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (Math.abs(b.wall - wall) > 1.2) continue;
      if (Math.abs(b.pos - pos) < 0.28 && Math.min(y1, b.y1) - Math.max(y0, b.y0) > -0.06) return false;
    }
    return true;
  }
  function openOutside(x, z, w, d, face) {
    if (face === "n") {
      if (z > 4.2 && !marginOpen(x, z, w, d, face)) return false;
      for (let i = 0; i < FOOT_LOTS.length; i++) {
        const L = FOOT_LOTS[i];
        const south = L[1] + L[3];
        if (south <= z + 0.08 && south > z - 3.6 && L[0] < x + w - 0.3 && L[0] + L[2] > x + 0.3) return false;
      }
      return true;
    }
    if (face === "e") {
      const wall = x + w;
      if (wall < SITE_W - 4.2 && !marginOpen(x, z, w, d, face)) return false;
      for (let i = 0; i < FOOT_LOTS.length; i++) {
        const L = FOOT_LOTS[i];
        if (L[0] >= wall - 0.08 && L[0] < wall + 3.6 && L[1] < z + d - 0.3 && L[1] + L[3] > z + 0.3) return false;
      }
      return true;
    }
    if (face === "w") {
      if (x > 4.2 && !marginOpen(x, z, w, d, face)) return false;
      for (let i = 0; i < FOOT_LOTS.length; i++) {
        const L = FOOT_LOTS[i];
        const east = L[0] + L[2];
        if (east <= x + 0.08 && east > x - 3.6 && L[1] < z + d - 0.3 && L[1] + L[3] > z + 0.3) return false;
      }
      return true;
    }
    const wall = z + d;
    if (wall < SITE_D - 4.2 && !marginOpen(x, z, w, d, face)) return false;
    for (let i = 0; i < FOOT_LOTS.length; i++) {
      const L = FOOT_LOTS[i];
      if (L[1] >= wall - 0.08 && L[1] < wall + 3.6 && L[0] < x + w - 0.3 && L[0] + L[2] > x + 0.3) return false;
    }
    return true;
  }
  function board(face, ax, wall, along, y, proj, h, word, pal, jitter, lotZ, vertical, pinX, pinZ) {
    __bus.addShopMesh.az = lotZ;
    __bus.addShopMesh.pinX = pinX;
    __bus.addShopMesh.pinZ = pinZ;
    const id = nBlade;
    function put(role) {
      __bus.addShopMesh.blade = { id, face, wall, proj, h, role };
    }
    // The far side is the same painting turned around. Mirroring the texture
    // would reverse the characters for anyone looking back down the street.
    const matA = __bus.alleySignMat(word, pal[0], pal[1], pal[2], !vertical, false);
    const matB = __bus.alleySignMat(word, pal[0], pal[1], pal[2], !vertical, false);
    let x, z, rot;
    if (face === "n") {
      x = ax + along; z = wall - proj / 2; rot = Math.PI / 2 + jitter;
    } else if (face === "s") {
      x = ax + along; z = wall + proj / 2; rot = -Math.PI / 2 + jitter;
    } else if (face === "w") {
      x = wall - proj / 2; z = ax + along; rot = Math.PI + jitter;
    } else {
      x = wall + proj / 2; z = ax + along; rot = jitter;
    }
    // Blank, enamel and bracket share one yaw. The paint used to sit on a
    // square plate while the picture was letterboxed, so the border smeared
    // and the characters left the metal.
    const gap = 0.022;
    const ox = Math.sin(rot) * gap;
    const oz = Math.cos(rot) * gap;
    put("board");
    __bus.addShopMesh(__bus.shopGeo.box, metal, x, y, z, rot, proj, h, 0.034);
    put("board");
    __bus.addShopMesh(__bus.shopGeo.plane, matA, x + ox, y, z + oz, rot, proj, h, 1);
    put("board");
    __bus.addShopMesh(__bus.shopGeo.plane, matB, x - ox, y, z - oz, rot + Math.PI, proj, h, 1);
    // Record representative outer sign glow anchors (spaced >= 7.5 m) for night wall/pavement spill.
    if (y >= 2.0 && y <= 8.5) {
      let nearSign = false;
      for (let si = 0; si < outerSignLights.length; si++) {
        const q = outerSignLights[si];
        const dx = q.x - x, dz = q.z - z;
        if (dx * dx + dz * dz < 56.25) { nearSign = true; break; }
      }
      if (!nearSign) {
        const c = new THREE.Color(pal[0]).lerp(new THREE.Color(pal[1]), 0.25);
        outerSignLights.push({
          id: "b" + outerSignLights.length,
          x: x, y: Math.min(4.8, y), z: z,
          r: c.r, g: c.g, b: c.b,
          gain: 0.42 + (pal[2] || 0.25) * 0.85,
          phase: (outerSignLights.length * 1.73) % 6.2832
        });
      }
    }
    const armY = y + h * 0.5 + 0.016;
    put("arm");
    __bus.addShopMesh(__bus.shopGeo.box, metal, x, armY, z, rot, proj, 0.026, 0.032);
    __bus.addShopMesh.blade = null;
    __bus.addShopMesh.pinX = __bus.addShopMesh.pinZ = null;
    nBlade++;
  }
  FOOT_LOTS.forEach(L => {
    const x = L[0], z = L[1], w = L[2], d = L[3];
    if (x < court.x2 && x + w > court.x && z < court.z2 && z + d > court.z) return;
    if (x < TEMPLE_X + TEMPLE_W && x + w > TEMPLE_X && z < TEMPLE_Z + TEMPLE_D && z + d > TEMPLE_Z) return;
    ["n", "e", "s", "w"].forEach(face => {
      if (!openOutside(x, z, w, d, face)) return;
      const span = (face === "e" || face === "w") ? d : w;
      if (span < 2.4) return;
      const rng = mulberry32((Math.floor((x + 3) * 8) * 374761393) ^ (Math.floor((z + 5) * 8) * 668265263) ^ (face.charCodeAt(0) * 97));
      const words = WORDS[face];
      const wall = face === "n" ? z : face === "s" ? z + d : face === "w" ? x : x + w;
      const ax = (face === "e" || face === "w") ? z : x;
      let cursor = 0.25 + rng() * 0.55;
      const gap = face === "n" ? 0.85 : (face === "e" || face === "w") ? 1.35 : 2.1;
      while (cursor < span - 0.35) {
        if (rng() < (face === "n" ? 0.06 : 0.2)) {
          cursor += 0.7 + rng() * 2.4;
          continue;
        }
        const count = face === "n" ? 2 + Math.floor(rng() * 4) : (face === "e" || face === "w") ? 2 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 2);
        for (let i = 0; i < count; i++) {
          const along = cursor + (rng() - 0.25) * 1.15;
          if (along < 0.18 || along > span - 0.18) continue;
          const alongN = along / span;
          const mouth = __bus.probeFace(x, z, w, d, face, alongN);
          if (mouth.kind === "mass" || mouth.kind === "none") continue;
          const word = words[Math.floor(rng() * words.length)];
          const roll = rng();
          const vertical = roll < 0.82;
          const lay = __bus.bladeLayout(word, !vertical);
          const texA = lay.w / lay.h;
          let proj, h;
          if (vertical) {
            const cell = 0.4 + rng() * 0.06;
            h = cell * lay.n;
            proj = h * texA;
          } else {
            h = 0.34 + rng() * 0.08;
            proj = h * texA;
          }
          const cap = (face === "e" || face === "w") ? 1.05 : 1.32;
          if (proj > cap) {
            h *= cap / proj;
            proj = cap;
          }
          const reach = face === "n" ? 6.6 : (face === "e" || face === "w") ? 4.8 : 3.4;
          const wallTop = faceWallTop(x, z, w, d, face);
          let y = 2.05 + Math.pow(rng(), 1.2) * reach + h * 0.5;
          if (y + h * 0.5 > wallTop - 0.2) y = wallTop - 0.2 - h * 0.5;
          if (y - h * 0.5 < 2.05) continue;
          const tip = __bus.facePose(x, z, w, d, face, alongN, Math.min(proj, 1.1), 0);
          if (__bus.massCovers(tip.x, tip.z, x, z, w, d)) continue;
          const pal = PAL[Math.floor(rng() * PAL.length)];
          const jitter = (rng() - 0.5) * 0.16;
          const pos = ax + along;
          const yMin = 2.05 + h * 0.5;
          const yMax = wallTop - 0.2 - h * 0.5;
          let placedY = null;
          const nudges = [0, 0.42, -0.42, 0.85, -0.85, 1.3];
          for (let ni = 0; ni < nudges.length; ni++) {
            const cy = y + nudges[ni];
            if (cy < yMin || cy > yMax) continue;
            if (bladeFits(face, wall, pos, cy, h)) { placedY = cy; break; }
          }
          if (placedY == null) continue;
          placedBlades[face].push({ wall: wall, pos: pos, y0: placedY - h * 0.5, y1: placedY + h * 0.5 });
          board(face, ax, wall, along, placedY, proj, h, word, pal, jitter, z, vertical, x + w * 0.5, z + d * 0.5);
        }
        cursor += gap * (0.45 + rng() * 1.15);
      }
    });
  });
  clutterStats.blades = nBlade;
}

function repeatTex(paint, rw, rh) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  paint(c.getContext("2d"));
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.repeat.set(rw, rh);
  return tex;
}

function greyBrickMap() {
  if (greyBrickMap.tex) return greyBrickMap.tex;
  // The course size is the wall shader's tile, so every brick face can share this picture.
  return greyBrickMap.tex = repeatTex(g => {
    g.fillStyle = "#3a3834";
    g.fillRect(0, 0, 128, 128);
    const bw = 32, bh = 14;
    for (let row = 0; row < 10; row++) {
      const off = (row % 2) * 16;
      for (let col = -1; col < 5; col++) {
        const n = (row * 13 + col * 7) % 17;
        const shade = 58 + n * 3;
        const damp = row > 6 ? 0.78 : 1;
        g.fillStyle = "rgb(" + ((shade + 2) * damp | 0) + "," + ((shade + 4) * damp | 0) + "," + (shade * damp | 0) + ")";
        g.fillRect(col * bw + off + 1, row * bh + 1, bw - 2, bh - 2);
        if (n > 13) {
          g.fillStyle = "rgba(24,22,18,0.5)";
          g.fillRect(col * bw + off + 4, row * bh + 3, bw - 10, bh - 6);
        }
      }
    }
    g.strokeStyle = "rgba(16,14,12,0.55)";
    g.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const x = 6 + i * 26;
      g.beginPath();
      g.moveTo(x, 4);
      g.lineTo(x + (i % 2 ? 5 : -4), 124);
      g.stroke();
    }
  }, 1, 1);
}

function greyTileMap() {
  if (greyTileMap.tex) return greyTileMap.tex;
  return greyTileMap.tex = repeatTex(g => {
    // Unglazed barrel-and-flat. Courses lap across the slope; each barrel
    // runs down it, with a grey crown and a dark channel, never a white joint.
    g.fillStyle = "#262420";
    g.fillRect(0, 0, 128, 128);
    const course = 16;
    const barrel = 16;
    for (let row = 0; row < 128; row += course) {
      g.fillStyle = row % 32 === 0 ? "#302e2a" : "#2a2824";
      g.fillRect(0, row, 128, course - 2);
      g.fillStyle = "#12100e";
      g.fillRect(0, row + course - 3, 128, 3);
      for (let x = 0; x < 128; x += barrel) {
        g.fillStyle = "#1a1814";
        g.fillRect(x, row, 2, course - 3);
        g.fillStyle = "#34322c";
        g.fillRect(x + 3, row + 1, 9, course - 5);
        g.fillStyle = "#403e36";
        g.fillRect(x + 6, row + 2, 3, course - 7);
        g.fillStyle = "#141210";
        g.fillRect(x + 13, row + 1, 2, course - 4);
      }
    }
  }, 1, 1);
}

function concreteRoofMap() {
  if (concreteRoofMap.tex) return concreteRoofMap.tex;
  return concreteRoofMap.tex = repeatTex(g => {
    g.fillStyle = "#7a756e";
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 200; i++) {
      const shade = 46 + ((i * 17) % 78);
      const s = 2 + (i % 4);
      g.fillStyle = "rgba(" + shade + "," + (shade - 4) + "," + (shade - 8) + "," + (0.45 + (i % 3) * 0.12) + ")";
      g.fillRect((i * 19) % 124, (i * 13) % 124, s, s);
    }
    g.strokeStyle = "rgba(52,48,42,0.4)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(14, 38);
    g.lineTo(40, 42);
    g.moveTo(72, 96);
    g.lineTo(104, 90);
    g.stroke();
  }, 1, 1);
}

function graniteStepMap() {
  if (graniteStepMap.tex) return graniteStepMap.tex;
  return graniteStepMap.tex = repeatTex(g => {
    g.fillStyle = "#4a4640";
    g.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 22;
      for (let col = -1; col < 4; col++) {
        const shade = 78 + ((row + col) % 3) * 12;
        g.fillStyle = "rgb(" + shade + "," + (shade - 2) + "," + (shade - 8) + ")";
        g.fillRect(col * 40 + off + 2, row * 32 + 2, 36, 28);
        g.fillStyle = "rgba(30,28,24,0.28)";
        g.fillRect(col * 40 + off + 6, row * 32 + 10, 14, 2);
      }
    }
    g.fillStyle = "rgba(36,48,40,0.28)";
    g.fillRect(8, 70, 28, 14);
  }, 2.4, 1.4);
}

function mappedMat(map, rough, tile) {
  const mat = new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: rough, metalness: 0, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(mat, tile || 1.4, 0, 0);
  return mat;
}

function signMat(words, bg, ink, faceW, faceH) {
  const aspect = Math.max(0.45, (faceW > 0 && faceH > 0) ? faceW / faceH : 4);
  const H = 180;
  const W = Math.max(96, Math.round(H * aspect));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#2c2824";
  g.lineWidth = Math.max(4, Math.round(H * 0.045));
  g.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12);
  g.fillStyle = ink;
  const n = Math.max(1, Array.from(String(words || "")).length);
  const glyph = Math.min(H * 0.62, (W * 0.84) / (n * 1.02));
  g.font = "700 " + Math.round(glyph) + "px " + __bus.SHOP_FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(words, W * 0.5, H * 0.52);
  return new THREE.MeshStandardMaterial({ map: __bus.shopCanvasTex(c), roughness: 0.78, metalness: 0.02, clippingPlanes: __bus.clips });
}

// One-storey Qing hall. Ridge runs east–west; the slope falls north and south.
// Hard gable: the roof dies into the end walls. Wall about 3.6 m, pitch about 31°,
// ridge about 6.5 m on the wide halls — a hall, not two tenement floors.
// Tiles are the unglazed grey barrel-and-flat cover, not a red roof.
function qingPeak(d, eaveY) {
  const pitch = 0.55;
  const run = d / 2 + 0.85;
  return eaveY + Math.sin(pitch) * (run / Math.cos(pitch)) + 0.4;
}

function qingRoof(x, z, w, d, eaveY, ornament, over) {
  const ov = over || {};
  const overN = ov.n != null ? ov.n : 0.85;
  const overS = ov.s != null ? ov.s : 0.85;
  const overW = ov.w != null ? ov.w : 0.08;
  const overE = ov.e != null ? ov.e : 0.08;
  const pitch = 0.55;
  const runN = d / 2 + overN;
  const runS = d / 2 + overS;
  const runRef = Math.max(runN, runS);
  const slopeN = runN / Math.cos(pitch);
  const slopeS = runS / Math.cos(pitch);
  const rise = Math.sin(pitch) * (runRef / Math.cos(pitch));
  const cx = x + w / 2;
  const roofW = w + overW + overE;
  const roofCx = x - overW + roofW / 2;
  const midZ = z + d / 2;
  const tileMat = mappedMat(greyTileMap(Math.max(1.4, roofW / 2.6), Math.max(1.1, (runRef / Math.cos(pitch)) / 2.2)), 0.96, 1.05);
  const ridgeMat = mappedMat(greyTileMap(Math.max(2, roofW / 1.4), 1.2), 0.86, 0.72);
  ridgeMat.color.setHex(0x9a958c);
  [[-1, slopeN], [1, slopeS]].forEach(([sign, sLen]) => {
    const geo = new THREE.BoxGeometry(roofW, 0.14, sLen);
    geo.translate(0, 0, sign * sLen / 2);
    const mesh = new THREE.Mesh(geo, tileMat);
    mesh.position.set(roofCx, eaveY + rise, midZ);
    mesh.rotation.x = sign * pitch;
    mesh.castShadow = true;
    city.add(mesh);
    const eave = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.08, 0.1, 0.16), woodMat);
    const along = sLen - 0.02;
    const cy = eaveY + rise - Math.sin(pitch) * along;
    const cz = midZ + sign * Math.cos(pitch) * along;
    eave.position.set(roofCx, cy - 0.08, cz);
    eave.rotation.x = sign * pitch;
    city.add(eave);
  });
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.04, 0.16, 0.28), tileMat);
  ridge.position.set(roofCx, eaveY + rise + 0.04, midZ);
  ridge.castShadow = true;
  city.add(ridge);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, roofW - 0.06, 8), ridgeMat);
  roll.rotation.z = Math.PI / 2;
  roll.position.set(roofCx, eaveY + rise + 0.16, midZ);
  roll.castShadow = true;
  city.add(roll);
  const nRoll = Math.max(3, Math.round(roofW / 1.35));
  for (let i = 0; i < nRoll; i++) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.22), ridgeMat);
    cap.position.set(roofCx - roofW / 2 + 0.4 + i * (roofW - 0.5) / nRoll, eaveY + rise + 0.22, midZ);
    city.add(cap);
  }
  [-1, 1].forEach(sign => {
    if (sign === 1 && overE < 0) return;
    if (sign === -1 && overW < 0) return;
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.28), ridgeMat);
    end.position.set(roofCx + sign * (roofW / 2 - 0.06), eaveY + rise + 0.2, midZ);
    end.rotation.z = sign * -0.62;
    city.add(end);
  });
  const gableMat = mappedMat(greyBrickMap(3, 3), 0.92, 1.55);
  __bus.attachWetWall(gableMat);
  [-1, 1].forEach(sign => {
    const steps = 6;
    const gx = sign === -1 ? (x + 0.16) : (x + w - 0.16);
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const y0 = eaveY + rise * t0;
      const y1 = eaveY + rise * t1;
      const half = (d / 2 + 0.02) * (1 - t0 * 0.9);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.32, y1 - y0 + 0.04, half * 2), gableMat);
      slab.position.set(gx, (y0 + y1) / 2, midZ);
      slab.castShadow = true;
      city.add(slab);
    }
  });
  if (ornament) {
    // The lane temple sits in the dark. Same unglazed tiles as the halls, with soot in the courses.
    tileMat.color.setHex(0x8a8478);
    ridgeMat.color.setHex(0x6a6560);
    const pearlMat = new THREE.MeshStandardMaterial({ color: 0xb7aa96, roughness: 0.8, metalness: 0.02, clippingPlanes: __bus.clips });
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 0.07, 8), ridgeMat);
    seat.position.set(cx, eaveY + rise + 0.26, midZ);
    city.add(seat);
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), pearlMat);
    pearl.position.set(cx, eaveY + rise + 0.38, midZ);
    city.add(pearl);
  }
  return eaveY + rise;
}

function lattice(px, py, pz, rotY, w, h) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), darkHole);
  back.position.z = -0.02;
  g.add(back);
  const rail = (sx, sy, px0, py0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.05), woodMat);
    m.position.set(px0, py0, 0);
    g.add(m);
  };
  rail(w, 0.07, 0, h / 2);
  rail(w, 0.07, 0, -h / 2);
  rail(0.07, h, -w / 2, 0);
  rail(0.07, h, w / 2, 0);
  const bars = 4;
  for (let i = 1; i <= bars; i++) rail(0.035, h - 0.1, -w / 2 + i * w / (bars + 1), 0);
  g.position.set(px, py, pz);
  g.rotation.y = rotY;
  city.add(g);
}

function porchPosts(cx, zFace, span, floorY, beamY) {
  const baseBot = floorY == null ? 0.525 : floorY;
  const topY = beamY == null ? 3.18 : beamY;
  const baseH = 0.20;
  const colBot = baseBot + baseH;
  const colH = Math.max(1.8, topY - colBot);
  [-1, 1].forEach(sign => {
    const px = cx + sign * span;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, baseH, 0.34), yamenStone);
    base.position.set(px, baseBot + baseH * 0.5, zFace);
    city.add(base);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, colH, 0.16), woodMat);
    col.position.set(px, colBot + colH * 0.5, zFace);
    col.castShadow = true;
    city.add(col);
    __bus.walkSolids.push({ x: px - 0.20, z: zFace - 0.20, x2: px + 0.20, z2: zFace + 0.20 });
  });
}

function hall(x, z, w, d, name, opts) {
  opts = opts || {};
  const h = 3.6;
  const flanks = opts.flank == null ? ["w", "e"] : opts.flank;
  const openW = flanks.indexOf("w") >= 0;
  const openE = flanks.indexOf("e") >= 0;
  const wall = mappedMat(greyBrickMap(Math.max(1.5, w / 1.8), Math.max(1.2, h / 1.6)), 0.93, 1.55);
  __bus.attachWetWall(wall);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
  mesh.position.set(x + w / 2, h / 2, z + d / 2);
  mesh.userData = { zone: "yamen", street: "衙門", name, floors: 1, hall: true, w, d, x, z };
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  city.add(mesh);
  pickables.push(mesh);
  __bus.addAnchor(x, z, w, d, squareAnchor);
  __bus.noteViewSolid(x, z, w, d, qingPeak(d, h - 0.05));
  __bus.walkSolids.push({ x, z, x2: x + w, z2: z + d });
  // Extend plinth only on exposed faces so it never clips into neighbouring plates.
  const plW = w + (openW ? 0.06 : 0) + (openE ? 0.06 : 0);
  const plCx = x + (openW ? -0.06 : 0) + plW * 0.5;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(plW, 0.34, d + 0.06), yamenStone);
  plinth.position.set(plCx, 0.17, z + (d + 0.06) * 0.5);
  city.add(plinth);
  qingRoof(x, z, w, d, h - 0.05, false, opts.roofOver || { n: 0.02, s: 0.85, e: openE ? 0.10 : -0.04, w: openW ? 0.10 : -0.04 });
  const cx = x + w / 2;
  const zFace = z + d;
  const opening = Math.min(2.05, w * 0.2);
  const doorBase = 0.525;
  const doorH = 2.02;
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(opening, doorH), darkHole);
  hole.position.set(cx, doorBase + doorH * 0.5, zFace + 0.015);
  city.add(hole);
  const wornDoor = hall.wornDoor || (hall.wornDoor = new THREE.MeshStandardMaterial({
    map: __bus.plainWear(64, 128, (g, w, h) => {
      g.fillStyle = "#643028";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#3a201c";
      g.lineWidth = 4;
      g.strokeRect(7, 10, 50, 46);
      g.strokeRect(7, 68, 50, 46);
      g.fillStyle = "rgba(92,42,34,0.4)";
      g.fillRect(11, 14, 42, 38);
      g.fillRect(11, 72, 42, 38);
      g.fillStyle = "rgba(24,18,14,0.45)";
      g.fillRect(0, 98, w, 30);
      for (let i = 0; i < 7; i++) {
        g.fillStyle = "rgba(36,26,20," + (0.16 + (i % 3) * 0.08) + ")";
        g.fillRect(6 + (i * 8) % 46, 14 + i * 15, 16, 20);
      }
    }),
    color: 0xffffff, roughness: 0.9, metalness: 0, clippingPlanes: __bus.clips
  }));
  // Hinge wooden door leaves at the stone jambs swinging outward (+Z) by ~106 deg so zero edge clips the brick wall.
  const leafW = opening * 0.46;
  const openAng = 1.85;
  [-1, 1].forEach(sign => {
    const hx = cx + sign * (opening * 0.48);
    const hz = zFace + 0.14;
    const ux = -sign * Math.cos(openAng);
    const uz = Math.sin(openAng);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.06, 0.06), wornDoor);
    leaf.position.set(hx + ux * leafW * 0.5, doorBase + (doorH - 0.06) * 0.5, hz + uz * leafW * 0.5);
    leaf.rotation.y = Math.atan2(-uz, ux);
    city.add(leaf);
  });
  const postSpan = Math.min(w * 0.32, opening * 0.95);
  const beamY = h - 0.42;
  porchPosts(cx, zFace + 0.58, postSpan, doorBase, beamY);
  const lintelBeam = new THREE.Mesh(new THREE.BoxGeometry(postSpan * 2 + 0.4, 0.16, 0.2), woodMat);
  lintelBeam.position.set(cx, beamY, zFace + 0.58);
  city.add(lintelBeam);
  const jambMat = yamenStone;
  const jambH = doorH + 0.06;
  [-1, 1].forEach(sign => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, jambH, 0.22), jambMat);
    jamb.position.set(cx + sign * (opening * 0.5 + 0.08), doorBase + jambH * 0.5, zFace + 0.06);
    city.add(jamb);
  });
  const headY = doorBase + jambH + 0.08;
  const head = new THREE.Mesh(new THREE.BoxGeometry(opening + 0.32, 0.16, 0.22), jambMat);
  head.position.set(cx, headY, zFace + 0.06);
  city.add(head);
  // Granite entry steps raised cleanly above the 0.285 m south street slab (outer top 0.405 m, porch top 0.525 m).
  const stepStone = hall.stepStone || (hall.stepStone = mappedMat(graniteStepMap(), 0.96));
  const tread = new THREE.Mesh(new THREE.BoxGeometry(Math.min(5.2, w * 0.52), 0.14, 1.65), stepStone);
  tread.position.set(cx, 0.335, zFace + 1.02);
  city.add(tread);
  const step = new THREE.Mesh(new THREE.BoxGeometry(Math.min(4.6, w * 0.46), 0.14, 1.08), stepStone);
  step.position.set(cx, 0.455, zFace + 0.54);
  city.add(step);
  // Mount flank wooden lattice windows flush onto the exterior brick face (never buried inside wall).
  if (openW) {
    lattice(x - 0.03, 1.82, z + d * 0.35, -Math.PI / 2, 0.72, 1.05);
    lattice(x - 0.03, 1.82, z + d * 0.7, -Math.PI / 2, 0.72, 1.05);
  }
  if (openE) {
    lattice(x + w + 0.03, 1.82, z + d * 0.35, Math.PI / 2, 0.72, 1.05);
    lattice(x + w + 0.03, 1.82, z + d * 0.7, Math.PI / 2, 0.72, 1.05);
  }
  if (opts.lintel) {
    // Seated flush on the brick facade (back at zFace - 0.002) between stone head (2.665) and porch beam (3.10).
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.36, 0.08), signMat("ALMSHOUSE", "#cfc6b6", "#2a241c", 2.5, 0.36));
    board.position.set(cx, 2.88, zFace + 0.038);
    city.add(board);
  }
}

// The three Qing halls and the ear rooms stood in this footprint and would
// cut through the Kai Fong plates, so they are not left in the scene. The
// sheet still draws the gatehouse at the south end of the school. That one
// hall is set below, after the plates, with its door on the south street.
function graniteFlags() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#6e6a62";
  g.fillRect(0, 0, 256, 256);
  const fw = 64, fh = 42;
  for (let row = 0; row < 7; row++) {
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const shade = 118 + ((row + col) % 4) * 8;
      g.fillStyle = "rgb(" + shade + "," + (shade - 4) + "," + (shade - 10) + ")";
      g.fillRect(col * fw + off + 2, row * fh + 2, fw - 4, fh - 4);
      g.strokeStyle = "rgba(40,36,30,0.35)";
      g.strokeRect(col * fw + off + 6, row * fh + 8, fw * 0.4, 2);
    }
  }
  g.fillStyle = "rgba(40,48,42,0.2)";
  for (let i = 0; i < 8; i++) g.fillRect(10 + i * 28, 40 + (i % 3) * 50, 36, 18);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.repeat.set(5, 8);
  return tex;
}

function lowBlock(x, z, w, d, h, name, opt) {
  opt = opt || {};
  const floors = opt.floors || 2;
  const open = opt.open || ["n", "s", "e", "w"];
  const framed = makeFramedBlock(w, d, floors, h / floors, open, x, z, opt.door || null);
  let shellMat, frameMat;
  if (opt.cement) {
    // Painted concrete, not the tong-lau board seams. The grain is a 0.48 m
    // trowel tile; the long streaks are painted in world metres.
    const coat = elderPaintMap();
    shellMat = mappedMat(coat, 0.95, 0.48);
    shellMat.color.setRGB(0.98, 0.96, 0.92);
    frameMat = mappedMat(coat, 0.97, 0.48);
    frameMat.color.setRGB(0.76, 0.72, 0.66);
    attachElderGrime(shellMat);
    attachElderGrime(frameMat);
    __bus.attachWetWall(shellMat);
    __bus.attachWetWall(frameMat);
  } else {
    const aged = __bus.facades[2].clone();
    aged.wrapS = aged.wrapT = THREE.RepeatWrapping;
    aged.repeat.set(1, 1);
    shellMat = new THREE.MeshStandardMaterial({
      map: aged, color: new THREE.Color(0.86, 0.8, 0.72), roughness: 0.96, metalness: 0.02, clippingPlanes: __bus.clips
    });
    frameMat = new THREE.MeshStandardMaterial({
      map: aged, color: new THREE.Color(0.68, 0.62, 0.54), roughness: 0.97, metalness: 0.03, clippingPlanes: __bus.clips
    });
    __bus.attachFacadeStain(shellMat);
    __bus.attachFacadeStain(frameMat);
    if (opt.wet) {
      __bus.attachWetWall(shellMat);
      __bus.attachWetWall(frameMat);
    } else {
      __bus.attachWallFlow(shellMat);
      __bus.attachWallFlow(frameMat);
    }
  }
  const data = { zone: "yamen", street: "衙門", name, floors: floors, hall: true, w, d, x, z };
  [framed.shell, framed.frame].forEach((geo, i) => {
    const mesh = new THREE.Mesh(geo, i ? frameMat : shellMat);
    mesh.position.set(x + w / 2, 0, z + d / 2);
    mesh.userData = data;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    city.add(mesh);
    pickables.push(mesh);
  });
  __bus.addAnchor(x, z, w, d, squareAnchor);
  __bus.walkSolids.push({ x, z, x2: x + w, z2: z + d, ground: open.join("") });
  const deckMat = mappedMat(concreteRoofMap(), 0.96, 0.72);
  if (opt.wet) {
    deckMat.color.setHex(0xd2cdc4);
    __bus.attachWetRoof(deckMat);
  } else deckMat.color.setHex(0x8e8880);
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.4, w - 0.16), 0.12, Math.max(0.4, d - 0.16)),
    deckMat
  );
  slab.position.set(x + w / 2, h + 0.08, z + d / 2);
  slab.receiveShadow = true;
  city.add(slab);
  const slabTop = h + 0.14;
  const galv = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("rust"), color: 0xb09080, roughness: 0.92, metalness: 0.08, clippingPlanes: __bus.clips });
  __bus.attachTriTile(galv, 0.64);
  const standMatY = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("rust"), color: 0x6a5848, roughness: 0.94, metalness: 0.06, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(standMatY, 0.64, 0, 0);
  // Grounded steel stand flush on roof slab (slabTop), tank seated flush on stand, lid flush on tank.
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 1.2), standMatY);
  stand.position.set(x + w - 1.85, slabTop + 0.07, z + 1.7);
  city.add(stand);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.72, 12), galv);
  tank.position.set(x + w - 1.85, slabTop + 0.14 + 0.36, z + 1.7);
  tank.castShadow = true;
  city.add(tank);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 12), galv);
  lid.position.set(x + w - 1.85, slabTop + 0.14 + 0.72 + 0.03, z + 1.7);
  city.add(lid);
  if (!opt.cement) {
    // Follow the recessed ground wall (x+0.48) and upper wall (x+0.28) with a flush elbow so the downpipe never floats.
    const floorH0 = h / floors;
    const pipeZ = z + d * 0.24;
    const openWest = open.indexOf("w") >= 0;
    if (openWest) {
      const lowH = Math.max(0.4, floorH0 - 0.28);
      const lowPipe = new THREE.Mesh(new THREE.BoxGeometry(0.07, lowH, 0.07), galv);
      lowPipe.position.set(x + 0.445, 0.28 + lowH * 0.5, pipeZ);
      city.add(lowPipe);
      const elbow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.07), galv);
      elbow.position.set(x + 0.345, floorH0 - 0.02, pipeZ);
      city.add(elbow);
      const upH = Math.max(0.4, h - floorH0);
      const upPipe = new THREE.Mesh(new THREE.BoxGeometry(0.07, upH, 0.07), galv);
      upPipe.position.set(x + 0.245, floorH0 + upH * 0.5, pipeZ);
      city.add(upPipe);
    } else {
      const pipe = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.28, 0.07), galv);
      pipe.position.set(x, 0.28 + (h - 0.28) * 0.5, pipeZ);
      city.add(pipe);
    }
  }
  const signFace = opt.sign || "s";
  const signWide = signFace === "w" || signFace === "e";
  const doorPlate = opt.plaque === "door" && signFace === "w";
  const plateW = doorPlate ? 1.36 : (signWide ? Math.min(3.4, d * 0.42) : Math.min(3.4, w * 0.42));
  const plateH = doorPlate ? 0.20 : 0.42;
  const plateThin = doorPlate ? 0.045 : 0.06;
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(
      doorPlate || signWide ? plateThin : plateW,
      plateH,
      doorPlate || signWide ? plateW : plateThin
    ),
    signMat(name, doorPlate ? "#c4b49a" : "#3c342c", doorPlate ? "#2a221c" : "#efe6d4", plateW, plateH)
  );
  // An open face is set back from the lot line. Seat plate flush on that plaster (0 mm air gap).
  const recess = open.indexOf(signFace) >= 0 ? (0.28 - plateThin * 0.5) : (-0.035 - plateThin * 0.5);
  // For 義學大樓, seat door plaque flush on groundWall (x + 0.48) between headTop (2.10) and f=1 spandrel (2.33).
  if (doorPlate) plate.position.set(x + 0.48 - plateThin * 0.5, 2.21, z + d * 0.5);
  else if (signFace === "n") plate.position.set(x + w * 0.5, h - 0.55, z + recess);
  else if (signFace === "w") plate.position.set(x + recess, h - 0.55, z + d * 0.5);
  else if (signFace === "e") plate.position.set(x + w - recess, h - 0.55, z + d * 0.5);
  else plate.position.set(x + w * 0.5, h - 0.55, z + d - recess);
  city.add(plate);
  const rackZ = z + d * 0.62;
  [-1.15, 1.15].forEach(dx => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.05, 5), woodMat);
    post.position.set(x + w * 0.46 + dx, slabTop + 0.525, rackZ);
    city.add(post);
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 6), woodMat);
  pole.rotation.z = Math.PI / 2;
  pole.position.set(x + w * 0.46, slabTop + 1.02, rackZ);
  city.add(pole);
  __bus.noteViewSolid(x, z, w, d, h + 1.35);
  massCount += 1;
}

function schoolMosaicMap() {
  // 20 mm paper tiles. The map is one 0.40 m square of the 1970s dado.
  const S = 160;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");
  const cell = 8;
  for (let y = 0; y < S; y += cell) {
    for (let x = 0; x < S; x += cell) {
      const n = (x * 3 + y * 5) % 17;
      const green = n % 5 !== 0;
      const k = green ? 112 + (n % 4) * 10 : 176 + (n % 3) * 8;
      g.fillStyle = green
        ? "rgb(" + (k - 30) + "," + k + "," + (k - 24) + ")"
        : "rgb(" + k + "," + (k - 6) + "," + (k - 18) + ")";
      g.fillRect(x, y, cell, cell);
      g.fillStyle = "rgba(36,34,28,0.7)";
      g.fillRect(x, y, cell, 1);
      g.fillRect(x, y, 1, cell);
    }
  }
  g.fillStyle = "rgba(36,44,32,0.35)";
  g.fillRect(16, 40, 24, 12);
  g.fillRect(88, 104, 20, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// 義學大樓, the 1987 eight-storey tenement on the yamen's west plate.
// Floor-to-floor is 2.5 m. The lane face is a 2.07 m bay: a 1.12 m steel
// casement, a pier, and a cage on most upper windows. The stair bay is the
// narrow light over the door. The dado is 20 mm mosaic. Stacks, the name
// and the fishbone aerial are sized in metres. East, and the north party
// wall, stay plain. The south face is open west of the gate, and only above
// the gate roof where the hall stands in front.
function schoolWestFace() {
  const x0 = 82, z0 = 51.43, bw = 17.24, bd = 26.87;
  const floors = 8, floorH = 2.5, h = floors * floorH;
  const westBays = 13, southBays = 8, doorBay = 6;
  const zBay = bd / westBays, xBay = bw / southBays;
  const westWall = x0 + 0.28, groundWall = x0 + 0.48;
  const southWall = z0 + bd - 0.035;
  const gateX = 91.15;
  const glass = [], frame = [], dark = [], sill = [], cage = [], pier = [], pipe = [];
  function put(list, x, y, z, sx, sy, sz) {
    if (sx < 0.015 || sy < 0.015 || sz < 0.015) return;
    list.push({ x: x, y: y, z: z, sx: sx, sy: sy, sz: sz });
  }
  function casement(face, along, floor, ww, hh, sillH, withCage, withBars) {
    const west = face === "w";
    const wallX = floor === 0 ? groundWall : westWall;
    const y0 = floor * floorH + sillH;
    const yMid = y0 + hh / 2;
    const gx = west ? wallX - 0.035 : along;
    const gz = west ? along : southWall + 0.045;
    put(dark, west ? wallX - 0.012 : along, yMid, west ? along : southWall + 0.015, west ? 0.025 : ww + 0.02, hh + 0.02, west ? ww + 0.02 : 0.025);
    put(glass, gx, yMid, gz, west ? 0.02 : ww - 0.08, hh - 0.08, west ? ww - 0.08 : 0.02);
    const fx = west ? wallX - 0.05 : along;
    const fz = west ? along : southWall + 0.055;
    put(frame, fx, y0 + hh, fz, west ? 0.05 : ww + 0.06, 0.045, west ? ww + 0.06 : 0.05);
    put(frame, fx, y0, fz, west ? 0.05 : ww + 0.06, 0.045, west ? ww + 0.06 : 0.05);
    put(frame, west ? fx : along - ww / 2, yMid, west ? along - ww / 2 : fz, west ? 0.05 : 0.045, hh, west ? 0.045 : 0.05);
    put(frame, west ? fx : along + ww / 2, yMid, west ? along + ww / 2 : fz, west ? 0.05 : 0.045, hh, west ? 0.045 : 0.05);
    if (ww > 0.7) {
      put(frame, fx, yMid, fz, west ? 0.04 : 0.028, hh - 0.08, west ? 0.028 : 0.04);
    }
    put(sill, west ? wallX - 0.06 : along, y0 - 0.02, west ? along : southWall + 0.065, west ? 0.10 : ww + 0.16, 0.05, west ? ww + 0.16 : 0.10);
    if (withBars) {
      for (let b = 0; b < 3; b++) {
        const by = y0 + hh * (0.24 + b * 0.26);
        if (west) put(cage, wallX - 0.075, by, along, 0.016, 0.016, ww - 0.04);
        else put(cage, along, by, southWall + 0.075, ww - 0.04, 0.016, 0.016);
      }
    }
    if (!withCage) return;
    // Authentic slender-bar iron flower cage (花籠): perimeter frame + front vertical/horizontal bars + thin rain hood.
    const depth = 0.34;
    const barT = 0.016;
    const yA = y0 + 0.03, yB = y0 + hh - 0.02;
    const ch = yB - yA, cy = (yA + yB) * 0.5;
    const halfSpan = ww * 0.5 + 0.04;
    const spanW = halfSpan * 2;
    if (west) {
      const xIn = wallX - 0.04;
      const xOut = wallX - 0.04 - depth;
      const xMid = (xIn + xOut) * 0.5;
      const zA = along - halfSpan, zB = along + halfSpan;
      // Front vertical bars (at xOut) + side return vertical bars
      for (let i = 0; i <= 5; i++) {
        put(cage, xOut, cy, zA + spanW * (i / 5), barT, ch, barT);
      }
      put(cage, xMid, cy, zA, barT, ch, barT);
      put(cage, xMid, cy, zB, barT, ch, barT);
      // Horizontal front rails & side return rails (bottom, mid, top)
      for (let i = 0; i <= 2; i++) {
        const yy = yA + ch * (i / 2);
        put(cage, xOut, yy, along, barT, barT, spanW);
        put(cage, xMid, yy, zA, depth, barT, barT);
        put(cage, xMid, yy, zB, depth, barT, barT);
      }
      // Thin sheet rain hood at top of cage
      put(cage, xMid, yB + 0.01, along, depth + 0.02, 0.016, spanW + 0.02);
    } else {
      const zIn = southWall + 0.04;
      const zOut = southWall + 0.04 + depth;
      const zMid = (zIn + zOut) * 0.5;
      const xA = along - halfSpan, xB = along + halfSpan;
      for (let i = 0; i <= 5; i++) {
        put(cage, xA + spanW * (i / 5), cy, zOut, barT, ch, barT);
      }
      put(cage, xA, cy, zMid, barT, ch, barT);
      put(cage, xB, cy, zMid, barT, ch, barT);
      for (let i = 0; i <= 2; i++) {
        const yy = yA + ch * (i / 2);
        put(cage, along, yy, zOut, spanW, barT, barT);
        put(cage, xA, yy, zMid, barT, barT, depth);
        put(cage, xB, yy, zMid, barT, barT, depth);
      }
      put(cage, along, yB + 0.01, zMid, spanW + 0.02, 0.016, depth + 0.02);
    }
  }
  for (let i = 0; i < westBays; i++) {
    const zc = z0 + (i + 0.5) * zBay;
    const stair = i === doorBay;
    // Ground-floor barred classroom/office windows above the 1.08 m green mosaic dado (skipping door & noticeboard).
    if (!stair && i !== 7 && i !== 0 && i !== 12) {
      casement("w", zc, 0, 1.04, 0.94, 1.20, false, true);
    }
    for (let f = 1; f < floors; f++) {
      const cageOn = !stair && ((i * 3 + f) % 5) < 3;
      casement("w", zc, f, stair ? 0.46 : 1.12, stair ? 1.4 : 1.22, stair ? 0.82 : 0.7, cageOn, false);
    }
  }
  for (let i = 0; i < southBays; i++) {
    const xc = x0 + (i + 0.5) * xBay;
    const exposed = xc < gateX - 0.55;
    if (exposed) casement("s", xc, 0, 0.98, 0.94, 1.20, false, true);
    for (let f = 1; f < floors; f++) {
      if (!exposed && f < 3) continue;
      const cageOn = f >= 2 && ((i + f) % 4) !== 0;
      casement("s", xc, f, 1.05, 1.18, 0.72, cageOn, false);
    }
  }
  for (let i = 0; i <= westBays; i++) {
    put(pier, 82.24, h / 2, z0 + i * zBay, 0.46, h, 0.16);
  }
  // South piers flush on southWall; piers over the gatehouse seat down into its roof slope (5.4 m) so none hover.
  for (let i = 0; i <= southBays; i++) {
    const px = x0 + i * xBay;
    if (px < gateX - 0.05) put(pier, px, h / 2, southWall + 0.03, 0.15, h, 0.10);
    else put(pier, px, 5.4 + (h - 5.4) / 2, southWall + 0.03, 0.15, h - 5.4, 0.10);
  }
  [3, 11].forEach(function (i) {
    const pz = z0 + i * zBay;
    // Follow the recessed ground wall and upper wall flush so west downpipes stay anchored.
    put(pipe, groundWall - 0.04, 1.4, pz, 0.07, 2.24, 0.07);
    put(pipe, (groundWall + westWall) * 0.5 - 0.04, 2.48, pz, 0.24, 0.07, 0.07);
    put(pipe, westWall - 0.04, 2.5 + (h - 2.5) / 2, pz, 0.07, h - 2.5, 0.07);
    put(pipe, westWall - 0.04, h - 0.08, pz, 0.14, 0.1, 0.14);
  });
  const mosaicMat = mappedMat(schoolMosaicMap(), 0.94, 0.4);
  mosaicMat.color.setRGB(0.92, 0.94, 0.9);
  __bus.attachWetWall(mosaicMat);
  const doorZ = z0 + (doorBay + 0.5) * zBay;
  const dadoH = 1.08;
  function dado(x, z, sx, sz) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, dadoH, sz), mosaicMat);
    mesh.position.set(x, dadoH / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    city.add(mesh);
  }
  // Full-height 義學大樓 lobby entrance (clear height 1.71 m, 1.69 m collapsible gate, flush threshold & soffit light).
  const mouthW = 1.12;
  const jambT = 0.09;
  const jambOut = mouthW / 2 + jambT / 2;
  const notch = 0.85;
  const headBot = 2.02;
  const headTop = 2.10;
  dado(groundWall - 0.025, (z0 + 0.12 + doorZ - jambOut - jambT / 2) / 2, 0.05, doorZ - jambOut - jambT / 2 - (z0 + 0.12));
  dado(groundWall - 0.025, (doorZ + jambOut + jambT / 2 + z0 + bd - 0.12) / 2, 0.05, z0 + bd - 0.12 - (doorZ + jambOut + jambT / 2));
  dado((x0 + 0.2 + gateX - 0.45) / 2, southWall + 0.025, gateX - 0.45 - (x0 + 0.2), 0.05);
  // Framed institutional noticeboard (佈告欄) on bay 7 beside the entrance.
  const nbZ = z0 + 7.5 * zBay;
  const nbBoard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 1.16), signMat("通告", "#344638", "#e8e2cf", 1.16, 0.82));
  nbBoard.position.set(groundWall - 0.02, 1.56, nbZ);
  city.add(nbBoard);
  const gateMat = new THREE.MeshStandardMaterial({ color: 0x2c3832, roughness: 0.52, metalness: 0.42, clippingPlanes: __bus.clips });
  __bus.attachWetFilm(gateMat);
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x050403, clippingPlanes: __bus.clips });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0x141210, clippingPlanes: __bus.clips });
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, headTop - 0.28, mouthW - 0.04), voidMat);
  back.position.set(groundWall + notch - 0.05, (0.28 + headTop) / 2, doorZ);
  city.add(back);
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(notch - 0.08, 0.10, mouthW - 0.04), cheekMat);
  soffit.position.set(groundWall + (notch - 0.08) / 2 + 0.02, headTop - 0.05, doorZ);
  city.add(soffit);
  const lobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(notch - 0.08, 0.04, mouthW - 0.04), cheekMat);
  lobbyFloor.position.set(groundWall + notch / 2, 0.30, doorZ);
  city.add(lobbyFloor);
  [-1, 1].forEach(function (s) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(notch - 0.06, headTop - 0.28, 0.07), cheekMat);
    cheek.position.set(groundWall + notch / 2, (0.28 + headTop) / 2, doorZ + s * (mouthW / 2 - 0.015));
    city.add(cheek);
  });
  const jambMatDoor = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 0.72, metalness: 0.16, clippingPlanes: __bus.clips });
  __bus.attachWetFilm(jambMatDoor);
  const jambH = headTop - 0.28;
  [-1, 1].forEach(function (s) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.1, jambH, jambT), jambMatDoor);
    jamb.position.set(groundWall - 0.04 + 0.05, 0.28 + jambH / 2, doorZ + s * jambOut);
    jamb.castShadow = true;
    jamb.receiveShadow = true;
    city.add(jamb);
    const ret = new THREE.Mesh(new THREE.BoxGeometry(0.28, jambH, 0.045), jambMatDoor);
    ret.position.set(groundWall + 0.14, 0.28 + jambH / 2, doorZ + s * (mouthW / 2 - 0.02));
    ret.receiveShadow = true;
    city.add(ret);
  });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, headTop - headBot, mouthW + jambT * 2), jambMatDoor);
  head.position.set(groundWall - 0.04 + 0.12, (headBot + headTop) / 2, doorZ);
  head.castShadow = true;
  city.add(head);
  const sillMat = mappedMat(elderPaintMap(), 0.9, 0.48);
  sillMat.color.setRGB(0.55, 0.52, 0.48);
  __bus.attachWetWall(sillMat);
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, mouthW + 0.02), sillMat);
  threshold.position.set(groundWall + 0.04, 0.295, doorZ);
  threshold.receiveShadow = true;
  city.add(threshold);
  const gateW = mouthW - 0.10, gateH = 1.69;
  const gateGeos = [];
  function gateBox(sx, sy, sz, x, y, z, spin) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (spin) g.rotateZ(spin);
    g.translate(x, y, z);
    gateGeos.push(g);
  }
  const gateN = Math.max(5, Math.round(gateW / 0.11));
  const gateStep = gateW / (gateN - 1);
  for (let i = 0; i < gateN; i++) {
    const gx = -gateW / 2 + gateStep * i;
    gateBox(i === 0 || i === gateN - 1 ? 0.02 : 0.012, gateH, 0.014, gx, 0, 0, 0);
  }
  gateBox(gateW, 0.032, 0.026, 0, gateH / 2 - 0.016, 0, 0);
  gateBox(gateW, 0.032, 0.026, 0, -gateH / 2 + 0.016, 0, 0);
  const gateBands = 3;
  const gateBand = (gateH - 0.06) / gateBands;
  const gateAng = Math.atan2(gateStep, gateBand);
  const gateLen = Math.hypot(gateStep, gateBand);
  for (let b = 0; b < gateBands; b++) {
    const gy = -gateH / 2 + 0.03 + gateBand * (b + 0.5);
    for (let i = 0; i < gateN - 1; i++) {
      const gx = -gateW / 2 + gateStep * (i + 0.5);
      gateBox(0.008, gateLen, 0.008, gx, gy, 0.006, gateAng);
      gateBox(0.008, gateLen, 0.008, gx, gy, -0.006, -gateAng);
    }
  }
  const gateMesh = new THREE.Mesh(mergeGeos(gateGeos), gateMat);
  gateMesh.rotation.y = -Math.PI / 2;
  gateMesh.position.set(groundWall + 0.18, 0.31 + gateH / 2, doorZ);
  gateMesh.castShadow = true;
  city.add(gateMesh);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xf0e6c8, emissive: 0xf0e2b0, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0, clippingPlanes: __bus.clips
  });
  __bus.shopGlow.push({ mat: bulbMat, day: 0.1, night: 1.35 });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.48), bulbMat);
  bulb.position.set(groundWall + 0.42, headBot - 0.04, doorZ);
  city.add(bulb);
  [2, 8, 11].forEach(function (i, n) {
    const zc = z0 + (i + 0.5) * zBay;
    const yy = (3 + n) * floorH + 1.35;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.85, 5), woodMat);
    pole.rotation.z = Math.PI / 2;
    pole.position.set(westWall - 0.42, yy, zc);
    pole.castShadow = true;
    city.add(pole);
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xc8bfb0, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, clippingPlanes: __bus.clips
  });
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.7), clothMat);
  // Top edge at 3 * floorH + 1.35 = 8.85 m, attached directly onto the bamboo pole.
  cloth.position.set(westWall - 0.55, 3 * floorH + 1.00, z0 + (2.5) * zBay);
  cloth.rotation.y = 0.15;
  city.add(cloth);
  const pipeMat = new THREE.MeshStandardMaterial({
    map: __bus.pipeStainMap(), color: 0x7a756c, roughness: 0.72, metalness: 0.16, clippingPlanes: __bus.clips
  });
  __bus.attachBoxTile(pipeMat, 0.36, 0, 0);
  __bus.attachWetWall(pipeMat);
  const pane = elderPaneMaps();
  const glassMat = new THREE.MeshStandardMaterial({
    map: pane.map, roughnessMap: pane.rough, color: 0xffffff,
    roughness: 1, metalness: 0.05, emissive: 0xc4b090, emissiveIntensity: 0.018, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(glassMat);
  __bus.shopGlow.push({ mat: glassMat, day: 0.02, night: 0.16 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 0.7, metalness: 0.22, clippingPlanes: __bus.clips });
  __bus.attachWetFilm(frameMat);
  const cageMat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.78, metalness: 0.18, clippingPlanes: __bus.clips });
  __bus.attachWetFilm(cageMat);
  const pierMat = mappedMat(elderPaintMap(), 0.96, 0.48);
  pierMat.color.setRGB(0.7, 0.66, 0.6);
  attachElderGrime(pierMat);
  __bus.attachWetWall(pierMat);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161410, roughness: 1, metalness: 0, clippingPlanes: __bus.clips });
  function drop(list, mat) {
    if (!list.length) return;
    const mesh = new THREE.Mesh(mergedBoxes(list), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    city.add(mesh);
  }
  drop(dark, darkMat);
  drop(glass, glassMat);
  drop(frame, frameMat);
  drop(sill, pierMat);
  drop(cage, cageMat);
  drop(pier, pierMat);
  drop(pipe, pipeMat);
  // Second roof water tank seated flush on a steel stand over roof slab (h + 0.14 = 20.14 m).
  const galv = new THREE.MeshStandardMaterial({ map: __bus.roofKitTexOf("rust"), color: 0xa88878, roughness: 0.9, metalness: 0.1, clippingPlanes: __bus.clips });
  __bus.attachTriTile(galv, 0.55);
  const tankStand = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 1.0), frameMat);
  tankStand.position.set(x0 + 3.4, h + 0.14 + 0.08, z0 + bd - 2.6);
  city.add(tankStand);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.62, 10), galv);
  tank.position.set(x0 + 3.4, h + 0.30 + 0.31, z0 + bd - 2.6);
  tank.castShadow = true;
  city.add(tank);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 10), galv);
  lid.position.set(x0 + 3.4, h + 0.30 + 0.62 + 0.025, z0 + bd - 2.6);
  city.add(lid);
  const aerialMat = new THREE.MeshStandardMaterial({ color: 0x2e2a26, roughness: 0.7, metalness: 0.35, clippingPlanes: __bus.clips });
  const yagi = new THREE.Mesh(makeYagi(), aerialMat);
  yagi.position.set(x0 + 2.4, h + 0.14, z0 + 3.2);
  yagi.rotation.y = 0.6;
  yagi.castShadow = true;
  city.add(yagi);
}

function youthCentreFace() {
  // 青年中心 (82..123.18, 39.05..51.48, h=5.6 m, 2 storeys x 2.8 m): recessed west entrance + west/north/east institutional windows.
  const x0 = 82, z0 = 39.05, bw = 41.18, bd = 12.43, floorH = 2.8;
  const groundW = x0 + 0.48, upperW = x0 + 0.28;
  const northZ = z0 + 0.035, eastX = x0 + bw - 0.035;
  const glass = [], frame = [], dark = [], sill = [], bar = [];
  function put(list, x, y, z, sx, sy, sz) {
    list.push({ x: x, y: y, z: z, sx: sx, sy: sy, sz: sz });
  }
  function win(face, along, floor, ww, hh, sillH, barred) {
    const y0 = floor * floorH + sillH;
    const yMid = y0 + hh * 0.5;
    if (face === "w") {
      const wx = floor === 0 ? groundW : upperW;
      put(dark, wx - 0.012, yMid, along, 0.024, hh + 0.02, ww + 0.02);
      put(glass, wx - 0.032, yMid, along, 0.02, hh - 0.08, ww - 0.08);
      put(frame, wx - 0.045, y0 + hh, along, 0.05, 0.045, ww + 0.06);
      put(frame, wx - 0.045, y0, along, 0.05, 0.045, ww + 0.06);
      put(frame, wx - 0.045, yMid, along - ww * 0.5, 0.05, hh, 0.045);
      put(frame, wx - 0.045, yMid, along + ww * 0.5, 0.05, hh, 0.045);
      put(frame, wx - 0.045, yMid, along, 0.038, hh - 0.08, 0.028);
      put(sill, wx - 0.055, y0 - 0.02, along, 0.10, 0.05, ww + 0.14);
      if (barred) {
        for (let b = 0; b < 3; b++) put(bar, wx - 0.068, y0 + hh * (0.24 + b * 0.26), along, 0.016, 0.016, ww - 0.04);
      }
    } else if (face === "n") {
      put(dark, along, yMid, northZ - 0.012, ww + 0.02, hh + 0.02, 0.024);
      put(glass, along, yMid, northZ - 0.032, ww - 0.08, hh - 0.08, 0.02);
      put(frame, along, y0 + hh, northZ - 0.045, ww + 0.06, 0.045, 0.05);
      put(frame, along, y0, northZ - 0.045, ww + 0.06, 0.045, 0.05);
      put(frame, along - ww * 0.5, yMid, northZ - 0.045, 0.045, hh, 0.05);
      put(frame, along + ww * 0.5, yMid, northZ - 0.045, 0.045, hh, 0.05);
      put(frame, along, yMid, northZ - 0.045, 0.028, hh - 0.08, 0.038);
      put(sill, along, y0 - 0.02, northZ - 0.055, ww + 0.14, 0.05, 0.10);
      if (barred) {
        for (let b = 0; b < 3; b++) put(bar, along, y0 + hh * (0.24 + b * 0.26), northZ - 0.068, ww - 0.04, 0.016, 0.016);
      }
    } else {
      put(dark, eastX + 0.012, yMid, along, 0.024, hh + 0.02, ww + 0.02);
      put(glass, eastX + 0.032, yMid, along, 0.02, hh - 0.08, ww - 0.08);
      put(frame, eastX + 0.045, y0 + hh, along, 0.05, 0.045, ww + 0.06);
      put(frame, eastX + 0.045, y0, along, 0.05, 0.045, ww + 0.06);
      put(frame, eastX + 0.045, yMid, along - ww * 0.5, 0.05, hh, 0.045);
      put(frame, eastX + 0.045, yMid, along + ww * 0.5, 0.05, hh, 0.045);
      put(sill, eastX + 0.055, y0 - 0.02, along, 0.10, 0.05, ww + 0.14);
      if (barred) {
        for (let b = 0; b < 3; b++) put(bar, eastX + 0.068, y0 + hh * (0.24 + b * 0.26), along, 0.016, 0.016, ww - 0.04);
      }
    }
  }
  // West facade: 4 ground windows (2 flanking each side of door at z=45.265) + 5 upper windows (clear of sign at z=45.265, y=5.05).
  [40.6, 42.9, 47.6, 49.9].forEach(zc => {
    win("w", zc, 0, 1.32, 1.18, 0.96, true);
    win("w", zc, 1, 1.32, 1.24, 0.72, false);
  });
  // Open west half of north facade (x=82..106.5, clear of tenements starting at x=108).
  [85.2, 89.8, 94.4, 99.0, 103.6].forEach(xc => {
    win("n", xc, 0, 1.48, 1.20, 0.96, true);
    win("n", xc, 1, 1.48, 1.26, 0.76, false);
  });
  // East lane facade (1.4 m clear lane).
  [41.4, 45.3, 49.2].forEach(zc => {
    win("e", zc, 0, 1.25, 1.12, 1.02, true);
    win("e", zc, 1, 1.25, 1.18, 0.80, true);
  });
  // Recessed west main entrance matching lowBlock door cutout (z=45.265, width=1.44, notch=0.85, capY=2.18).
  const doorZ = z0 + bd * 0.5;
  const mouthW = 1.44, notch = 0.85, headBot = 2.08, headTop = 2.18;
  const jambMatY = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 0.72, metalness: 0.16, clippingPlanes: __bus.clips });
  __bus.attachWetFilm(jambMatY);
  const voidMatY = new THREE.MeshBasicMaterial({ color: 0x050403, clippingPlanes: __bus.clips });
  const cheekMatY = new THREE.MeshBasicMaterial({ color: 0x161412, clippingPlanes: __bus.clips });
  const yBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, headTop - 0.28, mouthW - 0.04), voidMatY);
  yBack.position.set(groundW + notch - 0.05, (0.28 + headTop) * 0.5, doorZ);
  city.add(yBack);
  const ySoffit = new THREE.Mesh(new THREE.BoxGeometry(notch - 0.08, 0.10, mouthW - 0.04), cheekMatY);
  ySoffit.position.set(groundW + (notch - 0.08) * 0.5 + 0.02, headTop - 0.05, doorZ);
  city.add(ySoffit);
  const yFloor = new THREE.Mesh(new THREE.BoxGeometry(notch - 0.06, 0.04, mouthW - 0.04), cheekMatY);
  yFloor.position.set(groundW + notch * 0.5, 0.30, doorZ);
  city.add(yFloor);
  [-1, 1].forEach(s => {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(notch - 0.06, headTop - 0.28, 0.06), cheekMatY);
    ch.position.set(groundW + notch * 0.5, (0.28 + headTop) * 0.5, doorZ + s * (mouthW * 0.5 - 0.015));
    city.add(ch);
    const jb = new THREE.Mesh(new THREE.BoxGeometry(0.10, headTop - 0.28, 0.08), jambMatY);
    jb.position.set(groundW + 0.01, (0.28 + headTop) * 0.5, doorZ + s * (mouthW * 0.5 + 0.04));
    city.add(jb);
  });
  const yHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, headTop - headBot, mouthW + 0.16), jambMatY);
  yHead.position.set(groundW + 0.08, (headBot + headTop) * 0.5, doorZ);
  city.add(yHead);
  const yThresh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, mouthW + 0.04), yamenStone);
  yThresh.position.set(groundW + 0.04, 0.295, doorZ);
  city.add(yThresh);
  // Partially folded green iron collapsible gate & lobby fluorescent tube.
  const yGateMat = new THREE.MeshStandardMaterial({ color: 0x26382e, roughness: 0.56, metalness: 0.36, clippingPlanes: __bus.clips });
  __bus.attachWetFilm(yGateMat);
  const yGateH = headBot - 0.32;
  for (let i = 0; i < 6; i++) {
    const barM = new THREE.Mesh(new THREE.BoxGeometry(0.022, yGateH, 0.014), yGateMat);
    barM.position.set(groundW + 0.14 + (i % 2 ? 0.008 : -0.008), 0.32 + yGateH * 0.5, doorZ - mouthW * 0.5 + 0.07 + i * 0.026);
    city.add(barM);
  }
  const yBulbMat = new THREE.MeshStandardMaterial({ color: 0xf0e6c8, emissive: 0xf0e2b0, emissiveIntensity: 0.35, roughness: 0.4, clippingPlanes: __bus.clips });
  __bus.shopGlow.push({ mat: yBulbMat, day: 0.1, night: 1.35 });
  const yBulb = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.56), yBulbMat);
  yBulb.position.set(groundW + 0.40, headBot - 0.04, doorZ);
  city.add(yBulb);
  const pane = elderPaneMaps();
  const yGlassMat = new THREE.MeshStandardMaterial({
    map: pane.map, roughnessMap: pane.rough, color: 0xffffff,
    roughness: 1, metalness: 0.05, emissive: 0xc4b090, emissiveIntensity: 0.018, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(yGlassMat);
  __bus.shopGlow.push({ mat: yGlassMat, day: 0.02, night: 0.18 });
  const ySillMat = mappedMat(elderPaintMap(), 0.94, 0.48);
  ySillMat.color.setRGB(0.72, 0.68, 0.62);
  __bus.attachWetWall(ySillMat);
  const yDarkMat = new THREE.MeshStandardMaterial({ color: 0x161410, roughness: 1, metalness: 0, clippingPlanes: __bus.clips });
  [
    [dark, yDarkMat], [glass, yGlassMat], [frame, jambMatY], [sill, ySillMat], [bar, yGateMat]
  ].forEach(([list, mat]) => {
    if (!list.length) return;
    const m = new THREE.Mesh(mergedBoxes(list), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    city.add(m);
  });
}

function elderPaintMap() {
  if (elderPaintMap.tex) return elderPaintMap.tex;
  // One tile is 0.48 m of trowelled cement. Sand and short trowel arcs only.
  // A streak that runs off the tile was reprinting every 2.2 m. The rain
  // stains are added in world metres, once per wall.
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");
  g.fillStyle = "#cfc3b0";
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 48; i++) {
    const x = (i * 47) % S, y = (i * 29) % S, rad = 6 + (i % 5) * 4;
    const grd = g.createRadialGradient(x, y, 1, x, y, rad);
    const k = 150 + (i * 9) % 50;
    grd.addColorStop(0, "rgba(" + k + "," + (k - 6) + "," + (k - 14) + ",0.22)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
    if (x + rad > S) { g.beginPath(); g.arc(x - S, y, rad, 0, Math.PI * 2); g.fill(); }
    if (y + rad > S) { g.beginPath(); g.arc(x, y - S, rad, 0, Math.PI * 2); g.fill(); }
  }
  g.strokeStyle = "rgba(90,80,68,0.35)";
  g.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    const x = 20 + (i * 31) % (S - 40);
    const y = 18 + (i * 23) % (S - 40);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 8 + (i % 3) * 4, y + 3);
    g.stroke();
  }
  for (let i = 0; i < 400; i++) {
    const shade = 80 + ((i * 17) % 90);
    g.fillStyle = "rgba(" + shade + "," + (shade - 4) + "," + (shade - 10) + ",0.16)";
    g.fillRect((i * 13) % S, (i * 19) % S, 1 + (i % 2), 1 + ((i * 3) % 2));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return elderPaintMap.tex = tex;
}

// The skirt stays in world height. The wall box is centred, so a local
// soot would paint the middle of the storey.
function attachElderGrime(mat) {
  if (!mat || mat.userData.elderGrime) return;
  mat.userData.elderGrime = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|elderGrime2";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    if (shader.vertexShader.indexOf("vElderY") >= 0) return;
    shader.vertexShader = "varying float vElderY;\nvarying vec3 vElderP;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      "vec4 elderW = modelMatrix * vec4(transformed, 1.0);\nvElderY = elderW.y;\nvElderP = elderW.xyz;\n#include <project_vertex>"
    );
    shader.fragmentShader = [
      "varying float vElderY;",
      "varying vec3 vElderP;",
      "float elderHash(vec2 p) {",
      "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
      "  p3 += dot(p3, p3.yzx + 33.33);",
      "  return fract((p3.x + p3.y) * p3.z);",
      "}",
      "float elderNoise(vec2 p) {",
      "  vec2 i = floor(p);",
      "  vec2 f = fract(p);",
      "  f = f * f * (3.0 - 2.0 * f);",
      "  float a = elderHash(i);",
      "  float b = elderHash(i + vec2(1.0, 0.0));",
      "  float c = elderHash(i + vec2(0.0, 1.0));",
      "  float d = elderHash(i + vec2(1.0, 1.0));",
      "  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);",
      "}"
    ].join("\n") + "\n" + shader.fragmentShader.replace(
      "#include <map_fragment>",
      [
        "#include <map_fragment>",
        "float elderSkirt = 1.0 - smoothstep(0.12, 1.45, vElderY);",
        "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.54, 0.48), elderSkirt * 0.62);",
        "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.8, 0.64), elderSkirt * 0.28);",
        "float eAx = vElderP.x * 0.72 + vElderP.z * 0.72;",
        "float eCol = floor(eAx);",
        "float eH = elderHash(vec2(eCol, 3.0));",
        "float eU = fract(eAx);",
        "float eLine = smoothstep(0.04, 0.01, abs(eU - (0.2 + eH * 0.6)));",
        "eLine *= step(0.8, eH);",
        "float eReach = smoothstep(0.35, 2.4, vElderY);",
        "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.64, 0.62, 0.58), eLine * eReach * 0.85);",
        "float eBlot = elderNoise(vElderP.xz * 0.32);",
        "float eFine = elderNoise(vElderP.xz * 1.15 + 4.0);",
        "diffuseColor.rgb *= mix(vec3(0.88, 0.86, 0.82), vec3(1.02, 1.01, 0.99), eBlot);",
        "diffuseColor.rgb *= mix(0.95, 1.03, eFine);"
      ].join("\n")
    );
  };
}

function elderPaneMaps() {
  // A large civic pane, filmed the way the tenement glass is: amber dirt,
  // sill silt, a wiped patch, and streaks the rain runs through. Dark enough
  // to sit in this court, light enough that the dirt still reads.
  const W = 160, H = 256;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#b7aa92";
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    const x = (i * 37) % W, y = (i * 53) % H, rad = 18 + (i % 5) * 10;
    const grd = g.createRadialGradient(x, y, 2, x, y, rad);
    const k = 70 + (i * 13) % 50;
    grd.addColorStop(0, "rgba(" + k + "," + (k - 8) + "," + (k - 22) + ",0.55)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  [[0, 0], [W, 0], [0, H], [W, H]].forEach(function (p, i) {
    const rad = 40 + (i % 3) * 16;
    const grd = g.createRadialGradient(p[0], p[1], 2, p[0], p[1], rad);
    grd.addColorStop(0, "rgba(28,22,14,0.72)");
    grd.addColorStop(1, "rgba(28,22,14,0)");
    g.fillStyle = grd;
    g.fillRect(p[0] - rad, p[1] - rad, rad * 2, rad * 2);
  });
  const silt = g.createLinearGradient(0, H * 0.55, 0, H);
  silt.addColorStop(0, "rgba(0,0,0,0)");
  silt.addColorStop(1, "rgba(36,28,16,0.72)");
  g.fillStyle = silt;
  g.fillRect(0, H * 0.5, W, H * 0.5);
  g.fillStyle = "rgba(36,64,32,0.38)";
  g.beginPath();
  g.ellipse(48, H * 0.82, 28, 16, 0.2, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(118, H * 0.9, 22, 12, -0.3, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 9; i++) {
    const x = 8 + (i * 17) % (W - 16);
    const w = 3 + (i % 3) * 2;
    const len = H * (0.35 + (i % 4) * 0.14);
    const grd = g.createLinearGradient(x, 0, x, len);
    grd.addColorStop(0, "rgba(42,32,18,0.78)");
    grd.addColorStop(1, "rgba(42,32,18,0)");
    g.fillStyle = grd;
    g.fillRect(x, 0, w, len);
  }
  const wipe = g.createRadialGradient(96, 100, 4, 96, 100, 46);
  wipe.addColorStop(0, "rgba(214,206,186,0.42)");
  wipe.addColorStop(1, "rgba(214,206,186,0)");
  g.fillStyle = wipe;
  g.fillRect(50, 54, 92, 92);
  const src = g.getImageData(0, 0, W, H).data;
  const rc = document.createElement("canvas");
  rc.width = W; rc.height = H;
  const img = rc.getContext("2d").createImageData(W, H);
  const o = img.data;
  for (let i = 0; i < src.length; i += 4) {
    const lum = (src[i] * 0.3 + src[i + 1] * 0.5 + src[i + 2] * 0.2) / 255;
    const roughV = Math.max(0, Math.min(255, (0.55 + (1 - lum) * 0.42) * 255));
    o[i] = o[i + 1] = o[i + 2] = roughV;
    o[i + 3] = 255;
  }
  rc.getContext("2d").putImageData(img, 0, 0);
  const map = __bus.meshMips(c);
  map.encoding = THREE.sRGBEncoding;
  const rough = __bus.meshMips(rc);
  return { map: map, rough: rough };
}

function centreSign(words, faceW, faceH) {
  const aspect = Math.max(1.4, (faceW > 0 && faceH > 0) ? faceW / faceH : 4);
  const H = 160;
  const W = Math.round(H * aspect);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#b7ab98";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(62,52,40,0.28)";
  g.fillRect(0, H * 0.75, W, H * 0.25);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = "rgba(48,40,32," + (0.18 + (i % 3) * 0.08) + ")";
    g.fillRect(W * (0.05 + i * 0.11), H * 0.08, Math.max(2, W * 0.006), H * 0.84);
  }
  g.strokeStyle = "#6a6256";
  g.lineWidth = Math.max(4, Math.round(H * 0.05));
  g.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12);
  g.fillStyle = "#241e1a";
  const n = Math.max(1, Array.from(String(words || "")).length);
  const glyph = Math.min(H * 0.58, (W * 0.82) / (n * 1.02));
  g.font = "700 " + Math.round(glyph) + "px " + __bus.SHOP_FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(words, W * 0.5, H * 0.5);
  const mat = new THREE.MeshStandardMaterial({ map: __bus.shopCanvasTex(c), roughness: 0.92, metalness: 0, clippingPlanes: __bus.clips });
  attachElderGrime(mat);
  __bus.attachWetWall(mat);
  return mat;
}

// 1979 old people’s centre, still two storeys of painted cement. The Kai Fong
// sheet draws it as the east plate of the compound, larger than the 4,800 sq ft
// of usable floor, with two light wells inside the outline. Storey 3.15 m,
// wall 6.3 m, parapet to about 6.9 m. Not a tong lau, so the board seams stay
// off. The coat is a 0.48 m trowel tile; rain streaks are in world metres.
// Pilasters, sills and the hood are the 1979 concrete frame. The pane is
// the filmed glass, with the street in the drops.
function elderCentre() {
  // East plate. Shares its west wall with 義學大樓 and its north wall with
  // 青年中心. The south-west notch is the yamen gate. The door is on the
  // south wing, onto the street, not into the school.
  const x = 99.18, z = 51.43, w = 24, d = 33.12;
  const mainD = 26.82;
  const notchX = 4.24;
  const storey = 3.15;
  const wallH = storey * 2;
  const name = "老人中心";
  const paintMap = elderPaintMap();
  function wallMat(r, g, b) {
    const mat = mappedMat(paintMap, 0.94, 0.48);
    mat.color.setRGB(r, g, b);
    attachElderGrime(mat);
    __bus.attachWetWall(mat);
    return mat;
  }
  const paint = wallMat(1, 0.98, 0.94);
  const bandMat = wallMat(0.9, 0.87, 0.82);
  const baseMat = wallMat(0.72, 0.68, 0.62);
  const pane = elderPaneMaps();
  const glassMat = new THREE.MeshStandardMaterial({
    map: pane.map, roughnessMap: pane.rough, color: 0xffffff,
    roughness: 1, metalness: 0.05,
    emissive: 0xc4b090, emissiveIntensity: 0.012, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(glassMat);
  __bus.shopGlow.push({ mat: glassMat, day: 0.012, night: 0.2 });
  const paneRainMat = new THREE.MeshStandardMaterial({
    color: 0xd5e2e8, roughness: 0.14, metalness: 0.02,
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    clippingPlanes: __bus.clips
  });
  __bus.attachPaneRain(paneRainMat, 1, true);
  const barMat = new THREE.MeshStandardMaterial({
    color: 0x3a342e, roughness: 0.72, metalness: 0.22, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(barMat);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x4a433c, roughness: 0.78, metalness: 0.16, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(frameMat);
  const data = { zone: "yamen", street: "衙門", name, floors: 2, hall: true, w, d, x, z };
  function addBox(mat, sx, sy, sz, px, py, pz, pick) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (pick) {
      mesh.userData = data;
      pickables.push(mesh);
    }
    city.add(mesh);
    return mesh;
  }
  // Two wells side by side in the northern half, as the sheet draws them.
  // The south wing starts east of the gate. A single box would fill the
  // wells and the notch.
  const wings = [
    [0, 0, w, 3.8],
    [0, 13.2, w, mainD],
    [0, 3.8, 4.2, 13.2],
    [10.4, 3.8, 13.6, 13.2],
    [19.8, 3.8, w, 13.2],
    [notchX, mainD, w, d]
  ];
  const wells = [[4.2, 3.8, 10.4, 13.2], [13.6, 3.8, 19.8, 13.2]];
  wings.forEach(b => {
    addBox(paint, b[2] - b[0], wallH, b[3] - b[1], x + (b[0] + b[2]) / 2, wallH / 2, z + (b[1] + b[3]) / 2, true);
  });
  const bh = 0.26;
  const doorCx = 14.12, doorHalf = 0.9;
  addBox(baseMat, w + 0.08, bh, 0.14, x + w / 2, bh / 2, z + 0.02);
  addBox(baseMat, 0.14, bh, d, x + w - 0.02, bh / 2, z + d / 2);
  addBox(baseMat, 0.14, bh, mainD, x + 0.02, bh / 2, z + mainD / 2);
  addBox(baseMat, notchX, bh, 0.14, x + notchX / 2, bh / 2, z + mainD);
  addBox(baseMat, 0.14, bh, d - mainD, x + notchX, bh / 2, z + (mainD + d) / 2);
  addBox(baseMat, doorCx - doorHalf - notchX, bh, 0.16, x + (notchX + doorCx - doorHalf) / 2, bh / 2, z + d - 0.02);
  addBox(baseMat, w - (doorCx + doorHalf), bh, 0.16, x + (doorCx + doorHalf + w) / 2, bh / 2, z + d - 0.02);
  const by = storey;
  addBox(bandMat, w + 0.1, 0.16, 0.12, x + w / 2, by, z - 0.02);
  addBox(bandMat, w - notchX, 0.18, 0.22, x + (notchX + w) / 2, by, z + d + 0.07);
  addBox(bandMat, 0.12, 0.16, mainD, x - 0.02, by, z + mainD / 2);
  addBox(bandMat, 0.22, 0.18, d, x + w + 0.07, by, z + d / 2);
  const deck = mappedMat(concreteRoofMap(), 0.96, 1.4);
  deck.color.setHex(0xd2cdc4);
  __bus.attachWetRoof(deck);
  wings.forEach(b => {
    addBox(deck, Math.max(0.3, b[2] - b[0] - 0.2), 0.08, Math.max(0.3, b[3] - b[1] - 0.2), x + (b[0] + b[2]) / 2, wallH + 0.04, z + (b[1] + b[3]) / 2);
  });
  wells.forEach(b => {
    const wCx = x + (b[0] + b[2]) / 2, wCz = z + (b[1] + b[3]) / 2;
    const wW = b[2] - b[0], wD = b[3] - b[1];
    // Raise courtyard floor slabs to street grade (top 0.30 m) and span wire rubbish nets below the parapet.
    addBox(deck, wW - 0.2, 0.06, wD - 0.2, wCx, 0.27, wCz);
    refuseNet(wCx, wCz, wW - 0.22, wD - 0.22, wallH - 0.16, false, 0.36);
  });
  const ph = 0.64, pt = 0.16, py = wallH + ph / 2;
  addBox(paint, w + pt, ph, pt, x + w / 2, py, z + pt / 2);
  addBox(paint, w - notchX + pt, ph, pt, x + (notchX + w) / 2, py, z + d - pt / 2);
  addBox(paint, pt, ph, mainD, x + pt / 2, py, z + mainD / 2);
  addBox(paint, pt, ph, d - pt, x + w - pt / 2, py, z + d / 2);
  addBox(paint, notchX, ph, pt, x + notchX / 2, py, z + mainD - pt / 2);
  addBox(paint, pt, ph, d - mainD, x + notchX + pt / 2, py, z + (mainD + d) / 2);
  wells.forEach(b => {
    const cw = b[2] - b[0], cd = b[3] - b[1];
    addBox(paint, cw, ph, pt, x + (b[0] + b[2]) / 2, py, z + b[1] + pt / 2);
    addBox(paint, cw, ph, pt, x + (b[0] + b[2]) / 2, py, z + b[3] - pt / 2);
    addBox(paint, pt, ph, cd, x + b[0] + pt / 2, py, z + (b[1] + b[3]) / 2);
    addBox(paint, pt, ph, cd, x + b[2] - pt / 2, py, z + (b[1] + b[3]) / 2);
  });
  function windowOn(face, along, yMid, ww, hh, at) {
    const deep = 0.07, t = 0.05;
    let cx, cz, wide, ox, oz;
    const cy = yMid;
    if (at) { cx = at.x; cz = at.z; }
    if (face === "s") { if (!at) { cx = x + along; cz = z + d + 0.035; } wide = true; ox = 0; oz = 0.04; }
    else if (face === "n") { if (!at) { cx = x + along; cz = z - 0.035; } wide = true; ox = 0; oz = -0.04; }
    else if (face === "e") { if (!at) { cx = x + w + 0.035; cz = z + along; } wide = false; ox = 0.04; oz = 0; }
    else { if (!at) { cx = x - 0.035; cz = z + along; } wide = false; ox = -0.04; oz = 0; }
    function piece(mat, sx, sy, sz, px, py, pz) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      mesh.position.set(px, py, pz);
      city.add(mesh);
    }
    piece(darkHole, wide ? ww - 0.06 : 0.02, hh - 0.06, wide ? 0.02 : ww - 0.06, cx - ox * 0.6, cy, cz - oz * 0.6);
    piece(glassMat, wide ? ww - 0.1 : 0.03, hh - 0.1, wide ? 0.03 : ww - 0.1, cx, cy, cz);
    const rain = new THREE.Mesh(new THREE.PlaneGeometry(ww - 0.16, hh - 0.16), paneRainMat);
    rain.position.set(
      face === "e" ? cx + 0.03 : face === "w" ? cx - 0.03 : cx,
      cy,
      face === "s" ? cz + 0.03 : face === "n" ? cz - 0.03 : cz
    );
    rain.rotation.y = face === "n" ? Math.PI : face === "e" ? Math.PI / 2 : face === "w" ? -Math.PI / 2 : 0;
    rain.renderOrder = 4;
    rain.castShadow = false;
    city.add(rain);
    piece(frameMat, wide ? ww + 0.06 : deep, t, wide ? deep : ww + 0.06, cx, cy + hh / 2, cz);
    piece(frameMat, wide ? ww + 0.06 : deep, t, wide ? deep : ww + 0.06, cx, cy - hh / 2, cz);
    piece(frameMat, wide ? t : deep, hh, wide ? deep : t, cx + (wide ? -ww / 2 : 0), cy, cz + (wide ? 0 : -ww / 2));
    piece(frameMat, wide ? t : deep, hh, wide ? deep : t, cx + (wide ? ww / 2 : 0), cy, cz + (wide ? 0 : ww / 2));
    [-ww / 6, ww / 6].forEach(shift => {
      piece(barMat, wide ? 0.04 : 0.045, hh - 0.16, wide ? 0.045 : 0.04, cx + (wide ? shift : ox), cy, cz + (wide ? oz : shift));
    });
    [-0.24, 0.24].forEach(function (k) {
      piece(barMat, wide ? ww - 0.16 : 0.038, 0.034, wide ? 0.038 : ww - 0.16, cx + (wide ? 0 : ox), cy + hh * k, cz + (wide ? oz : 0));
    });
  }
  // North is the youth centre and west is the school. Windows stay on the
  // east lane and on the south wing, clear of the door.
  const southAt = [7.4, 10.6, 17.6, 21.2];
  const eastAt = [3.2, 8.4, 12.0, 16.2, 21.4, 24.6, 27.2, 31.2];
  const gSill = 0.95, gH = 1.52, uSill = 4.16, uH = 1.46;
  function row(face, ats, y0, hh) {
    const ww = face === "e" ? 1.35 : 1.25;
    for (let i = 0; i < ats.length; i++) windowOn(face, ats[i], y0 + hh / 2, ww, hh);
  }
  row("s", southAt, gSill, gH);
  row("s", southAt, uSill, uH);
  row("e", eastAt, gSill, gH);
  row("e", eastAt, uSill, uH);
  // Concrete piers anchored flush into the south and east street faces (zero air gap).
  [6.2, 9.0, 12.3, 16.0, 19.4, 22.6].forEach(function (along) {
    addBox(bandMat, 0.16, wallH, 0.10, x + along, wallH / 2, z + d + 0.04);
  });
  [0.7, 5.8, 10.2, 14.1, 18.8, 23.0, 29.2, 32.5].forEach(function (along) {
    addBox(bandMat, 0.10, wallH, 0.16, x + w + 0.04, wallH / 2, z + along);
  });
  function sillRun(face, y0) {
    if (face === "s") {
      addBox(bandMat, 13.2 - notchX - 0.3, 0.06, 0.14, x + (notchX + 0.2 + 13.05) / 2, y0, z + d + 0.06);
      addBox(bandMat, w - 15.2, 0.06, 0.14, x + (15.2 + w - 0.25) / 2, y0, z + d + 0.06);
    } else {
      addBox(bandMat, 0.14, 0.06, d - 0.5, x + w + 0.06, y0, z + d / 2);
    }
  }
  sillRun("s", gSill - 0.02);
  sillRun("s", uSill - 0.02);
  sillRun("e", gSill - 0.02);
  sillRun("e", uSill - 0.02);
  // The two wells are courts, not holes. Casements on the inner faces.
  wells.forEach(function (b) {
    const x0 = x + b[0], x1 = x + b[2], z0 = z + b[1], z1 = z + b[3];
    const ww = 1.02, hh = 1.16, uhh = 1.1;
    [gSill, uSill].forEach(function (sill, storeyN) {
      const hhN = storeyN ? uhh : hh;
      const yMid = sill + hhN / 2;
      windowOn("s", 0, yMid, ww, hhN, { x: (x0 + x1) / 2, z: z0 + 0.045 });
      windowOn("n", 0, yMid, ww, hhN, { x: (x0 + x1) / 2, z: z1 - 0.045 });
      [0.34, 0.66].forEach(function (t) {
        const cz = z0 + (z1 - z0) * t;
        windowOn("e", 0, yMid, ww, hhN, { x: x0 + 0.045, z: cz });
        windowOn("w", 0, yMid, ww, hhN, { x: x1 - 0.045, z: cz });
      });
    });
  });
  const copeY = wallH + ph + 0.04;
  addBox(baseMat, w - notchX + 0.08, 0.07, 0.22, x + (notchX + w) / 2, copeY, z + d - 0.02);
  addBox(baseMat, 0.22, 0.07, d, x + w - 0.02, copeY, z + d / 2);
  // South wing double entrance seated on raised granite landing (top 0.525 m, clear of 0.285 m street pour).
  const doorBase = 0.525;
  const doorW = 1.55, doorH = 2.12;
  const doorTop = doorBase + doorH;
  const dx = x + doorCx;
  const dz = z + d + 0.035;
  addBox(darkHole, doorW - 0.04, doorH - 0.04, 0.02, dx, doorBase + doorH * 0.5, z + d + 0.008);
  addBox(frameMat, doorW + 0.14, 0.06, 0.10, dx, doorTop, dz - 0.01);
  addBox(frameMat, 0.06, doorH, 0.10, dx - doorW / 2, doorBase + doorH * 0.5, dz - 0.01);
  addBox(frameMat, 0.06, doorH, 0.10, dx + doorW / 2, doorBase + doorH * 0.5, dz - 0.01);
  addBox(glassMat, doorW * 0.44, doorH - 0.10, 0.03, dx - doorW * 0.24, doorBase + doorH * 0.5, dz);
  addBox(glassMat, doorW * 0.44, doorH - 0.10, 0.03, dx + doorW * 0.24, doorBase + doorH * 0.5, dz);
  [dx - doorW * 0.24, dx + doorW * 0.24].forEach(function (gx) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(doorW * 0.38, doorH - 0.22), paneRainMat);
    leaf.position.set(gx, doorBase + doorH * 0.5, dz + 0.025);
    leaf.renderOrder = 4;
    leaf.castShadow = false;
    city.add(leaf);
  });
  addBox(barMat, 0.04, doorH - 0.08, 0.045, dx, doorBase + doorH * 0.5, dz + 0.025);
  // Concrete entrance canopy anchored 2 cm into the south wall (back at z+d-0.02, zero air gap).
  addBox(bandMat, 3.4, 0.1, 1.16, dx, 2.74, z + d + 0.56);
  addBox(bandMat, 3.4, 0.16, 0.08, dx, 2.62, z + d + 1.10);
  // Window-unit AC boxes mounted cleanly below the upper window sill (y=3.86 m) on steel brackets, clear of window bars.
  [17.6, 21.2].forEach(function (along) {
    const ux = x + along;
    const uy = 3.84;
    addBox(frameMat, 0.62, 0.34, 0.32, ux, uy, z + d + 0.14);
    addBox(barMat, 0.50, 0.02, 0.34, ux, uy + 0.07, z + d + 0.15);
    addBox(barMat, 0.50, 0.02, 0.34, ux, uy - 0.05, z + d + 0.15);
    [-0.24, 0.24].forEach(bx => addBox(barMat, 0.024, 0.024, 0.30, ux + bx, uy - 0.18, z + d + 0.13));
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.56, 0.06), centreSign(name, 3.4, 0.56));
  plate.position.set(dx, 3.58, z + d + 0.028);
  city.add(plate);
  // Two granite steps rising cleanly above the 0.285 m south street slab (outer top 0.405 m, landing top 0.525 m).
  const stepMat = mappedMat(graniteStepMap(), 0.96, 1.2);
  __bus.attachWetWall(stepMat);
  addBox(stepMat, 2.25, 0.14, 0.56, dx, 0.455, z + d + 0.28);
  addBox(stepMat, 2.55, 0.14, 0.72, dx, 0.335, z + d + 0.84);
  const pipeMat = new THREE.MeshStandardMaterial({
    map: __bus.pipeStainMap(), color: 0x6a6860, roughness: 0.78, metalness: 0.12, clippingPlanes: __bus.clips
  });
  __bus.attachBoxTile(pipeMat, 0.36, 0.008, 0);
  __bus.attachWetWall(pipeMat);
  addBox(pipeMat, 0.07, wallH + 0.45, 0.07, x + w + 0.015, (wallH + 0.45) / 2, z + d - 0.5);
  __bus.addAnchor(x, z, w, d, squareAnchor);
  __bus.noteViewSolid(x, z, w, mainD, wallH + 0.9);
  __bus.noteViewSolid(x + notchX, z + mainD, w - notchX, d - mainD, wallH + 0.9);
  __bus.noteViewSolid(dx - 1.35, z + d, 2.7, 1.2, 3.2);
  __bus.walkSolids.push({ x, z, x2: x + w, z2: z + mainD });
  __bus.walkSolids.push({ x: x + notchX, z: z + mainD, x2: x + w, z2: z + d });
  __bus.walkSolids.push({ x: dx - 1.35, z: z + d, x2: dx + 1.35, z2: z + d + 1.2 });
  massCount += 1;
}

function refuseNetMat(filth) {
  const cache = refuseNetMat.cache || (refuseNetMat.cache = [null, null]);
  const slot = filth ? 1 : 0;
  if (cache[slot]) return cache[slot];
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = filth ? "rgba(74,70,62,0.95)" : "rgba(42,40,36,0.96)";
  g.lineWidth = filth ? 1.5 : 2;
  for (let i = 0; i <= 128; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
  }
  g.fillStyle = "rgba(42,38,32,0.82)";
  const specks = filth
    ? [[18, 24, 18, 10], [70, 40, 22, 12], [40, 78, 20, 11], [96, 20, 16, 10], [84, 90, 24, 14], [24, 100, 14, 9], [52, 16, 16, 8], [8, 58, 12, 14], [108, 52, 14, 9], [58, 58, 22, 8]]
    : [[18, 24, 14, 8], [70, 40, 18, 10], [40, 78, 16, 9], [96, 20, 12, 8], [84, 90, 20, 11], [24, 100, 10, 7]];
  specks.forEach(b => {
    g.beginPath();
    g.ellipse(b[0], b[1], b[2], b[3], 0.4, 0, Math.PI * 2);
    g.fill();
  });
  if (filth) {
    g.fillStyle = "rgba(22,18,14,0.9)";
    [[34, 40, 22, 14], [86, 72, 26, 16], [100, 28, 16, 12], [18, 88, 20, 12], [60, 100, 24, 10]].forEach(b => {
      g.beginPath();
      g.ellipse(b[0], b[1], b[2], b[3], 0.3, 0, Math.PI * 2);
      g.fill();
    });
  }
  const tex = __bus.meshMips(c);
  tex.encoding = THREE.sRGBEncoding;
  const cutout = !filth;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: !cutout, alphaTest: filth ? 0.08 : 0.32, side: THREE.DoubleSide,
    roughness: 0.9, metalness: 0.08, color: filth ? 0x6a655c : 0x3c3a36,
    opacity: filth ? 0.95 : 1, depthWrite: cutout, clippingPlanes: __bus.clips
  });
  cache[slot] = mat;
  return mat;
}

function refuseNet(cx, cz, w, d, y, filth, sag) {
  const mat = refuseNetMat(!!filth);
  const drop = sag == null ? 0.45 : sag;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 8, 5), mat);
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (w / 2);
    const v = pos.getY(i) / (d / 2);
    pos.setZ(i, -(1 - u * u) * (1 - v * v) * drop);
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(cx, y == null ? 7.6 : y, cz);
  city.add(mesh);
  return mesh;
}

// Late photographs show the wire tied under the eaves, sagging across the
// court with the rubbish thrown from the towers. A sheet at 7.6 m cleared
// the ridge and read as floating. The edge sits just under the eave board
// (about 3.5 m) and the belly drops toward the court.
function courtNet(cx, cz, w, d, eaveNorth, eaveSouth) {
  const y = 3.32;
  const sag = 0.72;
  refuseNet(cx, cz, w, d, y, false, sag);
  const cord = courtNet.cord || (courtNet.cord = new THREE.MeshStandardMaterial({
    color: 0x2c2a26, roughness: 0.68, metalness: 0.3, clippingPlanes: __bus.clips
  }));
  const scrap = courtNet.scrap || (courtNet.scrap = new THREE.MeshStandardMaterial({
    color: 0x4a4036, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips
  }));
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  function rope(px, pz, len, axis) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(axis === "x" ? len : 0.045, 0.04, axis === "z" ? len : 0.045),
      cord
    );
    mesh.position.set(px, y, pz);
    city.add(mesh);
  }
  rope(cx, z0, w, "x");
  rope(cx, z1, w, "x");
  rope(x0, cz, d, "z");
  rope(x1, cz, d, "z");
  function stay(ax, ay, az, bx, by, bz) {
    const dir = new THREE.Vector3(bx - ax, by - ay, bz - az);
    const len = dir.length();
    if (len < 0.02) return;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 4), cord);
    mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.multiplyScalar(1 / len));
    city.add(mesh);
  }
  const wallY = 2.18, west = 87.31, east = 101.69;
  [z0, cz, z1].forEach(z => {
    stay(x0, y, z, west, wallY, z);
    stay(x1, y, z, east, wallY, z);
  });
  [x0 + w * 0.22, cx, x1 - w * 0.22].forEach(x => {
    stay(x, y, z0, x, 3.5, eaveNorth + 0.03);
    stay(x, y, z1, x, 3.5, eaveSouth - 0.03);
  });
  [[-1.15, 0.12, 0.62, 0.07, 0.34], [0.85, -0.16, 0.46, 0.06, 0.3], [-0.15, 0.28, 0.32, 0.05, 0.24], [1.35, 0.02, 0.4, 0.06, 0.22]].forEach(b => {
    const u = b[0] / (w / 2);
    const v = b[1] / (d / 2);
    const drop = (1 - u * u) * (1 - v * v) * sag;
    const bit = new THREE.Mesh(new THREE.BoxGeometry(b[2], b[3], b[4]), scrap);
    bit.position.set(cx + b[0], y - drop + b[3] / 2, cz + b[1]);
    bit.rotation.y = b[0] * 0.4;
    city.add(bit);
  });
}

// Shops were queued on the lot's north edge. The block they belong to may
// have moved since, so the front, the fittings and the blade take its row.
function retargetShopAnchors() {
  city.children.forEach(mesh => {
    const azs = mesh.userData && mesh.userData.pipeAz;
    const px = mesh.userData && mesh.userData.pinX;
    const pz = mesh.userData && mesh.userData.pinZ;
    if (!azs || !px || !pz) return;
    for (let i = 0; i < azs.length; i++) {
      if (px[i] !== px[i]) continue;
      const next = __bus.anchorNear(px[i], pz[i]);
      if (next != null) azs[i] = next;
    }
  });
}

function seatSpan(ns, cross, along, thick, y) {
  const g = laneSpan(ns, cross, along, thick, 0.5);
  if (!g || g.span < 0.9 || g.span > 6.5) return;
  bridgeSpans.push({
    x: g.x, y: y, z: g.z,
    sx: ns ? g.span : 0.92,
    sy: 0.28,
    sz: ns ? 0.92 : g.span,
    az: g.az
  });
}

function mountFitting(x, y, z) {
  const heights = [y, y + 0.85, Math.max(0.9, y - 0.55)];
  const axes = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let best = null;
  let dirX = 0;
  let dirZ = 0;
  let seatY = y;
  for (let h = 0; h < heights.length; h++) {
    const yy = heights[h];
    const near = [];
    for (let w = 0; w < fittingWalls.length; w++) {
      const b = fittingWalls[w].box;
      if (x < b.min.x - 1.9 || x > b.max.x + 1.9) continue;
      if (z < b.min.z - 1.9 || z > b.max.z + 1.9) continue;
      if (yy < b.min.y - 0.3 || yy > b.max.y + 0.3) continue;
      near.push(fittingWalls[w].mesh);
    }
    if (!near.length) continue;
    for (let a = 0; a < axes.length; a++) {
      fitOrigin.set(x, yy, z);
      fitDir.set(axes[a][0], 0, axes[a][1]);
      fitRay.set(fitOrigin, fitDir);
      fitRay.far = 1.85;
      const hits = fitRay.intersectObjects(near, false);
      if (hits.length && (!best || hits[0].distance < best.distance)) {
        best = hits[0];
        dirX = axes[a][0];
        dirZ = axes[a][1];
        seatY = yy;
      }
    }
    if (best && best.distance < 1.35) break;
  }
  if (!best) return null;
  const alongZ = Math.abs(dirX) > 0.5;
  const len = 0.86;
  const depth = 0.05;
  const bite = depth * 0.5 - 0.004;
  return {
    x: best.point.x - dirX * bite,
    y: seatY,
    z: best.point.z - dirZ * bite,
    bx: best.point.x - dirX * 0.01,
    bz: best.point.z - dirZ * 0.01,
    alongZ: alongZ,
    len: len
  };
}

// One slot per window. The pitch belongs to the building: 1.12 m is the
// narrow opening, a wider pitch is the broad metal window on that block.
// Neighbouring cages meet at the slot edge and do not share a window.
function windowSlots(span, pitch) {
  if (span < 1.7) return [];
  const step0 = pitch || 1.12;
  const margin = Math.min(0.16, Math.max(0.06, span * 0.02));
  const usable = span - margin * 2;
  const count = Math.max(1, Math.floor(usable / step0 + 0.42));
  const step = usable / count;
  const slots = [];
  for (let i = 0; i < count; i++) {
    const a0 = margin + step * i;
    const a1 = a0 + step;
    slots.push({ a0: a0, a1: a1, mid: (a0 + a1) / 2, bay: 0 });
  }
  return slots;
}

function blockPitch(x, z) {
  const rhythmRoll = roofRand(x, z, 0x571D)();
  if (rhythmRoll < 0.46) return 1.12;
  if (rhythmRoll < 0.7) return 1.55;
  if (rhythmRoll < 0.88) return 1.82;
  return 2.08;
}

function mergeWindowPairs(slots, x, z, floor) {
  if (slots.length < 3) return slots;
  const start = roofRand(x, z, 0x0F13 + floor)() < 0.5 ? 0 : 1;
  const out = [];
  let i = 0;
  while (i < slots.length) {
    const merge = i % 2 === start && i + 1 < slots.length && roofRand(x, z, 0x0F14 + floor * 3 + i)() < 0.72;
    if (merge) {
      const a = slots[i], b = slots[i + 1];
      out.push({ a0: a.a0, a1: b.a1, mid: (a.a0 + b.a1) / 2, bay: 0 });
      i += 2;
    } else {
      out.push(slots[i]);
      i++;
    }
  }
  return out;
}

// The first floors share the concrete piers. A storey added later keeps
// those piers, knocks two bays into one, or shifts the opening. A steady
// face (the north street wall, below the joint) keeps every bay.
function floorSlots(span, pitch, floor, x, z, steady) {
  const joint = 4 + Math.floor(roofRand(x, z, 0x0F10)() * 4);
  let slots;
  if (floor >= joint) {
    const roll = roofRand(x, z, 0x0F11 + floor)();
    if (roll < 0.42) slots = mergeWindowPairs(windowSlots(span, pitch), x, z, floor);
    else if (roll < 0.74) {
      const wider = pitch < 1.4 ? 1.68 : pitch < 1.9 ? 1.26 : 1.52;
      slots = windowSlots(span, wider);
    } else slots = windowSlots(span, pitch);
    if (roll >= 0.42 && slots.length) {
      const shift = (roofRand(x, z, 0x0F12 + floor)() - 0.5) * Math.min(0.36, pitch * 0.22);
      const lead = slots[0].a0;
      const tail = span - slots[slots.length - 1].a1;
      const room = Math.min(lead, tail) - 0.02;
      const s = Math.max(-room, Math.min(room, shift));
      if (Math.abs(s) > 0.02) {
        for (let i = 0; i < slots.length; i++) {
          slots[i] = { a0: slots[i].a0 + s, a1: slots[i].a1 + s, mid: slots[i].mid + s, bay: 0 };
        }
      }
    }
  } else slots = windowSlots(span, pitch);
  if (!steady && slots.length >= 3 && roofRand(x, z, 0x0F20 + floor)() < 0.34) {
    if (roofRand(x, z, 0x0F21 + floor)() < 0.5) slots = slots.slice(1);
    else slots = slots.slice(0, slots.length - 1);
  }
  return slots;
}

function faceStorey(u, face, floor, pitch) {
  const ns = face === "n" || face === "s";
  let span = ns ? u.w : u.d;
  let along0 = ns ? u.x : u.z;
  let wall = face === "n" ? u.z : face === "s" ? u.z + u.d : face === "w" ? u.x : u.x + u.w;
  const step = u.step;
  if (step && floor >= step.from) {
    if (ns) {
      along0 += step.w;
      span -= step.w + step.e;
      if (face === "n") wall += step.n;
      else wall -= step.s;
    } else {
      along0 += step.n;
      span -= step.n + step.s;
      if (face === "w") wall += step.w;
      else wall -= step.e;
    }
  }
  const joint = 4 + Math.floor(roofRand(u.x, u.z, 0x0F10)() * 4);
  const steady = face === "n" && u.z < 7 && floor < joint;
  return { span: span, along0: along0, wall: wall, slots: floorSlots(span, pitch, floor, u.x, u.z, steady) };
}

function openingSize(hi, faceCode, b, f) {
  const fl = f || 0;
  const tall = __bus.u01(b + fl * 5, hi + faceCode + 19);
  const h = __bus.u01(fl + b, hi + faceCode + 23) < 0.22 ? 0.72 + tall * 0.16 : 0.9 + tall * 0.24;
  return {
    w: 0.56 + __bus.u01(b + 4, hi + faceCode + 17) * 0.12,
    h: h
  };
}

function dressPerimeter() {
  function acTexture() {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 32;
    const g = c.getContext("2d");
    g.fillStyle = "#6e685c";
    g.fillRect(0, 0, 64, 32);
    g.fillStyle = "#1a1c1e";
    g.fillRect(5, 7, 54, 10);
    g.strokeStyle = "#3a342c";
    g.lineWidth = 1;
    for (let y = 9; y < 16; y += 2) { g.beginPath(); g.moveTo(7, y); g.lineTo(57, y); g.stroke(); }
    g.fillStyle = "rgba(90,58,32,0.55)";
    g.fillRect(8, 4, 3, 22);
    g.fillRect(40, 2, 4, 26);
    g.fillStyle = "#6a6458";
    g.fillRect(0, 22, 64, 10);
    g.fillStyle = "rgba(40,28,16,0.55)";
    g.fillRect(0, 26, 64, 6);
    g.fillStyle = "rgba(28,24,18,0.35)";
    g.fillRect(0, 0, 64, 6);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  // One guard drawing. Bars stay thick: a coarse mip turns a hairline into a hole.
  // The paint is the instance tint, so the iron here is nearly white.
  function grilleTexture(kind) {
    const W = 128, H = 256;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.clearRect(0, 0, W, H);
    g.lineCap = "butt";
    g.lineJoin = "miter";
    const family = kind >> 1;
    const variant = kind & 1;
    function shadeAt(i) {
      const n = Math.sin(i * 12.9898 + kind * 78.233) * 43758.5453;
      const f = n - Math.floor(n);
      return 188 + Math.floor(f * 62);
    }
    function ink(shade, w) {
      g.strokeStyle = "rgba(" + shade + "," + shade + "," + shade + ",0.98)";
      g.lineWidth = w;
    }
    function line(x0, y0, x1, y1, w, shade) {
      ink(shade == null ? 236 : shade, w);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    }
    function frame() {
      ink(244, 9);
      g.strokeRect(5, 5, W - 10, H - 10);
    }
    function xs(n, inset) {
      const out = [];
      const left = inset, right = W - inset;
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        const wob = variant ? (shadeAt(i + 3) - 219) * 0.11 : 0;
        out.push(left + (right - left) * t + wob);
      }
      return out;
    }
    frame();
    if (family === 0) {
      // Straight bars and two or three rails. The ordinary Walled City guard.
      const bars = xs(variant ? 7 : 8, 16);
      const rails = variant ? [16, 240] : [16, 108, 240];
      rails.forEach(y => line(10, y, W - 10, y, 7, 232));
      bars.forEach((x, i) => {
        const cut = variant && i === 2;
        line(x, 12, x + (variant ? (i % 2 ? 1 : -1) : 0), cut ? 108 : 244, 6, shadeAt(i));
      });
      if (variant) line(bars[2], 108, bars[3], 236, 6, shadeAt(9));
    } else if (family === 1) {
      // A roundel in the middle, the tong lau 窗花. Bars stop at the ring.
      const cx = W * 0.5, cy = H * 0.46;
      const rx = 30, ry = 40;
      const bars = xs(variant ? 6 : 7, 18);
      line(10, 16, W - 10, 16, 7, 232);
      line(10, 240, W - 10, 240, 7, 232);
      bars.forEach((x, i) => {
        const nx = (x - cx) / rx;
        if (nx * nx < 1) {
          const ey = ry * Math.sqrt(Math.max(0, 1 - nx * nx));
          line(x, 12, x, cy - ey - 2, 6, shadeAt(i));
          line(x, cy + ey + 2, x, 244, 6, shadeAt(i));
        } else line(x, 12, x, 244, 6, shadeAt(i));
      });
      ink(240, 7);
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      g.stroke();
      if (variant) {
        ink(228, 6);
        g.beginPath();
        g.ellipse(cx, cy, rx * 0.48, ry * 0.48, 0, 0, Math.PI * 2);
        g.stroke();
      } else {
        line(cx - rx + 6, cy, cx + rx - 6, cy, 6, 228);
        line(cx, cy - ry + 8, cx, cy + ry - 8, 6, 228);
      }
    } else if (family === 2) {
      // A welded scroll between the lock rails. The cheap 1970s iron-shop pattern.
      const bars = xs(variant ? 6 : 7, 16);
      [16, 78, 178, 240].forEach(y => line(10, y, W - 10, y, 7, 230));
      bars.forEach((x, i) => line(x, 12, x, 244, 6, shadeAt(i)));
      ink(236, 7);
      function scroll(cx) {
        g.beginPath();
        g.moveTo(cx - 14, 90);
        g.bezierCurveTo(cx + 26, 96, cx - 26, 160, cx + 14, 166);
        g.stroke();
      }
      scroll(W * 0.5);
      if (variant) { scroll(W * 0.32); scroll(W * 0.68); }
    } else if (family === 3) {
      // Verticals above, a diamond skirt below. The street floors grew these
      // so a window could not be climbed.
      const bars = xs(5, 18);
      line(10, 16, W - 10, 16, 7, 232);
      line(10, 132, W - 10, 132, 8, 236);
      line(10, 240, W - 10, 240, 7, 232);
      bars.forEach((x, i) => line(x, 12, x, 128, 6, shadeAt(i)));
      for (let i = 0; i < bars.length - 1; i++) {
        const x0 = bars[i], x1 = bars[i + 1];
        line(x0, 140, x1, 232, 6, shadeAt(i + 2));
        line(x1, 140, x0, 232, 6, shadeAt(i + 5));
        if (variant && i % 2 === 0) line(x0, 186, x1, 186, 5, 220);
      }
    } else if (family === 4) {
      // A shallow fan under the head, bars below it. Older Kowloon walk-ups.
      // The rays rise from the lock rail, so the top stays a fan and not a pediment.
      const bars = xs(variant ? 6 : 7, 16);
      const fy = 72;
      line(10, fy, W - 10, fy, 8, 236);
      line(10, 240, W - 10, 240, 7, 232);
      bars.forEach((x, i) => line(x, fy + 4, x, 244, 6, shadeAt(i)));
      line(bars[0], 12, bars[0], fy, 6, shadeAt(0));
      line(bars[bars.length - 1], 12, bars[bars.length - 1], fy, 6, shadeAt(1));
      const rays = variant ? 7 : 5;
      const hubX = W * 0.5, hubY = fy - 2;
      for (let i = 0; i < rays; i++) {
        const t = i / (rays - 1);
        line(hubX, hubY, 24 + (W - 48) * t, 16, 6, shadeAt(i + 2));
      }
    } else {
      // Waved bars, bent in the plane of the window. A pot often sat in the belly.
      const bars = xs(variant ? 5 : 6, 18);
      const amp = variant ? -16 : 13;
      line(10, 16, W - 10, 16, 7, 232);
      line(10, 240, W - 10, 240, 7, 232);
      line(10, 128, W - 10, 128, 6, 214);
      bars.forEach((x, i) => {
        const a = amp * (variant && i % 2 ? -1 : 1);
        ink(shadeAt(i), 6);
        g.beginPath();
        g.moveTo(x, 12);
        g.quadraticCurveTo(x + a, 70, x, 128);
        g.quadraticCurveTo(x - a, 186, x, 244);
        g.stroke();
      });
    }
    const tex = __bus.meshMips(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  const acMat = new THREE.MeshStandardMaterial({
    map: acTexture(), color: 0x645e56, roughness: 0.94, metalness: 0.04, clippingPlanes: __bus.clips
  });
  const pipeW = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x645e56, roughness: 0.94, metalness: 0.02, clippingPlanes: __bus.clips });
  const pipeR = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x8a5040, roughness: 0.96, metalness: 0.04, clippingPlanes: __bus.clips });
  __bus.attachBoxTile(pipeW, 0.36, 0.008, 0);
  __bus.attachBoxTile(pipeR, 0.36, 0.008, 0);
  __bus.attachWetWall(pipeW);
  __bus.attachWetWall(pipeR);
  const bamboo = new THREE.MeshStandardMaterial({ map: __bus.bambooWearMap(), color: 0xffffff, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
  __bus.attachCylTile(bamboo, 0.42, 0.025, 1.25);
  __bus.attachWetFilm(bamboo);
  // Six iron patterns, two hands each. A block shares one; the paint is separate.
  const grilleMats = [];
  for (let kind = 0; kind < 12; kind++) {
    const mat = new THREE.MeshStandardMaterial({
      map: grilleTexture(kind), color: 0xffffff, transparent: true, alphaTest: 0.35,
      roughness: 0.72, metalness: 0.34,
      side: THREE.DoubleSide, clippingPlanes: __bus.clips,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    __bus.attachWetFilm(mat);
    grilleMats.push(mat);
  }
  __bus.attachWetFilm(acMat);
  const clothWear = __bus.clothWearMap();
  const clothColors = [0x6a4038, 0x5c584e, 0x4a6064, 0x6a5838, 0x1c3036].map(color => {
    const mat = new THREE.MeshStandardMaterial({ map: clothWear, color, roughness: 0.94, side: THREE.DoubleSide, clippingPlanes: __bus.clips });
    __bus.attachWetFilm(mat);
    return mat;
  });
  const pipeQ = [];
  function outward(face) {
    if (face === "n") return [0, -1];
    if (face === "s") return [0, 1];
    if (face === "w") return [-1, 0];
    return [1, 0];
  }
  winHosts.forEach((u, hi) => {
    const faces = [];
    if (u.z < 7) faces.push("n");
    if (u.z + u.d > SITE_D - 7) faces.push("s");
    if (u.x < 7) faces.push("w");
    if (u.x + u.w > SITE_W - 7) faces.push("e");
    faces.forEach(face => {
      if (__bus.wallInFront(u.x, u.z, u.w, u.d, face)) return;
      const rng = roofRand(u.x + (face === "e" ? 5 : 1), u.z + (face === "s" ? 5 : 1), 80 + face.charCodeAt(0) + hi);
      const ns = face === "n" || face === "s";
      const along0 = ns ? u.x : u.z;
      const span = ns ? u.w : u.d;
      if (span < 3.2) return;
      const wall = face === "n" ? u.z : face === "s" ? u.z + u.d : face === "w" ? u.x : u.x + u.w;
      const dir = outward(face);
      const openFace = !!(u.openFaces && u.openFaces.indexOf(face) >= 0);
      const pitch = blockPitch(u.x, u.z);
      const piers = floorSlots(span, pitch, 1, u.x, u.z, true);
      let pipeTop = u.floors * FLOOR_H - 0.3;
      if (u.step) {
        const pull = face === "n" ? u.step.n : face === "s" ? u.step.s : face === "w" ? u.step.w : u.step.e;
        if (pull > 0.15) pipeTop = Math.min(pipeTop, u.step.from * FLOOR_H - 0.2);
      }
      const nPipe = span > 6.5 ? 2 : 1;
      for (let p = 0; p < nPipe; p++) {
        let along;
        if (piers.length <= 1) along = along0 + span * (p === 0 ? 0.14 : 0.86);
        else {
          const k = nPipe === 1 ? Math.ceil(piers.length / 2) : (p === 0 ? 1 : piers.length - 1);
          const pier = Math.min(piers.length - 1, Math.max(0, k));
          along = along0 + piers[pier].a0;
        }
        const pipeH = Math.max(3.2, pipeTop);
        const rust = rng() > 0.5;
        if (openFace) {
          // Hug the recessed upper plaster (-0.28 m -> pipe center at -0.24 m), step inward at the
          // first-floor line via a flush elbow, and hug the recessed ground wall (-0.48 m -> -0.44 m).
          const upH = Math.max(0.5, pipeH - FLOOR_H);
          const upOut = -0.24;
          const loOut = -0.44;
          const midOut = (upOut + loOut) * 0.5;
          pipeQ.push({
            x: ns ? along : wall + dir[0] * upOut,
            y: FLOOR_H + upH * 0.5,
            z: ns ? wall + dir[1] * upOut : along,
            sx: 0.08, sy: upH, sz: 0.08, rust
          });
          pipeQ.push({
            x: ns ? along : wall + dir[0] * midOut,
            y: FLOOR_H - 0.04,
            z: ns ? wall + dir[1] * midOut : along,
            sx: ns ? 0.08 : 0.28, sy: 0.08, sz: ns ? 0.28 : 0.08, rust
          });
          pipeQ.push({
            x: ns ? along : wall + dir[0] * loOut,
            y: FLOOR_H * 0.5,
            z: ns ? wall + dir[1] * loOut : along,
            sx: 0.08, sy: FLOOR_H, sz: 0.08, rust
          });
        } else {
          // Non-open shell sits at -0.035 m; pipe center at +0.005 m seats its back flush on the wall.
          const flushOut = 0.005;
          pipeQ.push({
            x: ns ? along : wall + dir[0] * flushOut,
            y: pipeH * 0.5,
            z: ns ? wall + dir[1] * flushOut : along,
            sx: 0.08, sy: pipeH, sz: 0.08, rust
          });
        }
      }
    });
  });
  fillInst(new THREE.BoxGeometry(1, 1, 1), pipeR, pipeQ.filter(p => p.rust), placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), pipeW, pipeQ.filter(p => !p.rust), placeBox);
  sharedAcMat = acMat;
  sharedGrilleMats = grilleMats;
  sharedGrilleMat = grilleMats[0];
  sharedBambooMat = bamboo;
  sharedClothColors = clothColors;
}

function dressScaffold() {
  const bamboo = new THREE.MeshStandardMaterial({ map: __bus.bambooWearMap(), color: 0xffffff, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
  const boardMat = new THREE.MeshStandardMaterial({ map: __bus.woodGrainMap(), color: 0x7a6854, roughness: 0.96, clippingPlanes: __bus.clips });
  __bus.attachCylTile(bamboo, 0.42, 0.028, 1);
  __bus.attachBoxTile(boardMat, 0.36, 0, 0);
  __bus.attachWetFilm(bamboo);
  __bus.attachWetFilm(boardMat);
  const poleGeo = new THREE.CylinderGeometry(0.03, 0.032, 1, 6);
  const thinGeo = new THREE.CylinderGeometry(0.02, 0.022, 1, 5);
  const boardGeo = new THREE.BoxGeometry(1, 1, 1);
  const verts = [], ledgers = [], putlogs = [], boards = [];
  function placePole(o, it) {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(it.rx, it.ry, it.rz);
    o.scale.set(1, it.len, 1);
  }
  let bays = 0;
  winHosts.forEach((u, hi) => {
    const rng = roofRand(u.x + 2.5, u.z + 1.5, 0x5ca11 + hi);
    if (rng() > 0.14) return;
    const seen = {};
    __bus.streetFaces(u.x, u.z, u.w, u.d).forEach(h => { seen[h.f] = h; });
    if (u.z + u.d > SITE_D - 6 && !seen.s && !__bus.wallInFront(u.x, u.z, u.w, u.d, "s")) {
      const runs = __bus.faceOpenRuns(u.x, u.z, u.w, u.d, "s");
      if (runs.length) seen.s = { f: "s", clearance: 6, runs: runs };
    }
    if (u.x + u.w > SITE_W - 5.5 && !seen.e && !__bus.wallInFront(u.x, u.z, u.w, u.d, "e")) {
      const runs = __bus.faceOpenRuns(u.x, u.z, u.w, u.d, "e");
      if (runs.length) seen.e = { f: "e", clearance: 5.5, runs: runs };
    }
    if (u.x < 5.5 && !seen.w && !__bus.wallInFront(u.x, u.z, u.w, u.d, "w")) {
      const runs = __bus.faceOpenRuns(u.x, u.z, u.w, u.d, "w");
      if (runs.length) seen.w = { f: "w", clearance: 5.5, runs: runs };
    }
    const options = Object.keys(seen).map(k => seen[k]).filter(h => {
      if (h.f === "n" && u.z < 6) return false;
      return h.clearance >= 1.9;
    });
    if (!options.length) return;
    const face = options[Math.floor(rng() * options.length)];
    // Clearance is the street's width, not the open ground in front of the wall.
    // A frame stood in a setback of a metre and a half closes the only way through.
    const airDir = face.f === "n" ? [0, -1] : face.f === "s" ? [0, 1] : face.f === "w" ? [-1, 0] : [1, 0];
    const airFrom = __bus.facePose(u.x, u.z, u.w, u.d, face.f, 0.5, 0.05, 0);
    let air = 4;
    for (let t = 0.2; t <= 4; t += 0.15) {
      const px = airFrom.x + airDir[0] * t, pz = airFrom.z + airDir[1] * t;
      if (__bus.massCovers(px, pz, u.x, u.z, u.w, u.d)) { air = t; break; }
      let voidHit = false;
      for (let vi = 0; vi < VOIDS.length; vi++) {
        const vv = VOIDS[vi];
        if (vv.court || vv.notch) continue;
        if (px > vv.x && px < vv.x2 && pz > vv.z && pz < vv.z2) { voidHit = true; break; }
      }
      if (voidHit) { air = t; break; }
    }
    if (air > 0.45 && air < 2.05) return;
    if (air <= 0.45 && face.clearance < 2.4) return;
    const span = (face.f === "n" || face.f === "s") ? u.w : u.d;
    const along0 = (face.f === "n" || face.f === "s") ? u.x : u.z;
    const wall = face.f === "n" ? u.z : face.f === "s" ? u.z + u.d : face.f === "w" ? u.x : u.x + u.w;
    const dir = face.f === "n" || face.f === "w" ? -1 : 1;
    const ns = face.f === "n" || face.f === "s";
    let run0 = 0, run1 = span;
    if (face.runs && face.runs.length) {
      let pick = face.runs[0];
      for (let ri = 1; ri < face.runs.length; ri++) {
        if (face.runs[ri].a1 - face.runs[ri].a0 > pick.a1 - pick.a0) pick = face.runs[ri];
      }
      run0 = pick.a0;
      run1 = pick.a1;
    }
    const runSpan = run1 - run0;
    const bayW = Math.min(runSpan - 0.5, 2.8 + rng() * 3.2);
    if (bayW < 2.2 || runSpan < bayW + 0.35) return;
    const bay0 = along0 + run0 + 0.18 + rng() * Math.max(0.05, runSpan - bayW - 0.36);
    let depth = Math.min(0.78, Math.max(0.42, face.clearance * 0.32));
    const outNear = 0.18;
    if (air > 0.45) depth = Math.min(depth, Math.max(0.42, air - 0.9 - outNear));
    const outFar = outNear + depth;
    const storeys = 2 + Math.floor(rng() * Math.min(3, Math.max(1, u.floors - 2)));
    const top = Math.min(u.floors * FLOOR_H - 0.5, storeys * FLOOR_H + 0.4);
    if (top < 4) return;
    function pos(along, out, y) {
      if (ns) return { x: along, y, z: wall + dir * out };
      return { x: wall + dir * out, y, z: along };
    }
    const mid = pos(bay0 + bayW / 2, outFar, 1);
    if (mid.x > court.x && mid.x < court.x2 && mid.z > court.z && mid.z < court.z2) return;
    const bayA = pos(bay0, outNear, 1);
    const bayB = pos(bay0 + bayW, outFar, 1);
    const bx0 = Math.min(bayA.x, bayB.x), bx1 = Math.max(bayA.x, bayB.x);
    const bz0 = Math.min(bayA.z, bayB.z), bz1 = Math.max(bayA.z, bayB.z);
    const bcx = (bx0 + bx1) * 0.5, bcz = (bz0 + bz1) * 0.5;
    let bayAz = u.street ? streetAz(bcx, bcz) : __bus.anchorNear(bcx, bcz);
    if (bayAz == null) bayAz = bcz;
    __bus.walkSolids.push({ x: bx0, x2: bx1, z: bz0, z2: bz1, az: bayAz });
    scaffoldFaces.push({
      hi, face: face.f, a0: bay0, a1: bay0 + bayW, y0: 0, y1: top,
      x: mid.x, z: mid.z, ns, wall, dir
    });
    const gap = 0.85;
    const nPole = Math.max(3, Math.round(bayW / gap) + 1);
    const stepA = bayW / (nPole - 1);
    for (let p = 0; p < nPole; p++) {
      const along = bay0 + p * stepA;
      [outNear, outFar].forEach(out => {
        const q = pos(along, out, top / 2);
        verts.push({ x: q.x, y: q.y, z: q.z, len: top, rx: 0, ry: 0, rz: 0 });
      });
    }
    let lift = 0;
    for (let y = 1.2; y < top - 0.25; y += 1.25) {
      [outNear, outFar].forEach(out => {
        const a = pos(bay0 + bayW / 2, out, y);
        if (ns) ledgers.push({ x: a.x, y: a.y, z: a.z, len: bayW, rx: 0, ry: 0, rz: Math.PI / 2 });
        else ledgers.push({ x: a.x, y: a.y, z: a.z, len: bayW, rx: Math.PI / 2, ry: 0, rz: 0 });
      });
      // Anchor putlog tie poles directly back into the concrete facade (-wallInset) so the scaffold never floats off the wall.
      const wallInset = (u.openFaces && u.openFaces.indexOf(face.f) >= 0) ? (y < FLOOR_H ? 0.48 : 0.28) : 0.035;
      const tieIn = -wallInset - 0.02;
      for (let p = 0; p < nPole; p += (nPole > 5 ? 2 : 1)) {
        const along = bay0 + p * stepA;
        const q = pos(along, (tieIn + outFar) / 2, y);
        const plen = outFar - tieIn;
        if (ns) putlogs.push({ x: q.x, y: q.y, z: q.z, len: plen, rx: Math.PI / 2, ry: 0, rz: 0 });
        else putlogs.push({ x: q.x, y: q.y, z: q.z, len: plen, rx: 0, ry: 0, rz: Math.PI / 2 });
      }
      if (lift % 2 === 0) {
        const b = pos(bay0 + bayW / 2, outFar - 0.05, y + 0.045);
        if (ns) boards.push({ x: b.x, y: b.y, z: b.z, sx: bayW * 0.9, sy: 0.035, sz: Math.min(0.28, depth * 0.55) });
        else boards.push({ x: b.x, y: b.y, z: b.z, sx: Math.min(0.28, depth * 0.55), sy: 0.035, sz: bayW * 0.9 });
      }
      lift++;
    }
    bays++;
  });
  tagKit(fillInst(poleGeo, bamboo, verts, placePole), "scaffold");
  tagKit(fillInst(thinGeo, bamboo, ledgers, placePole), "scaffold");
  tagKit(fillInst(thinGeo, bamboo, putlogs, placePole), "scaffold");
  tagKit(fillInst(boardGeo, boardMat, boards, placeBox), "scaffold");
  clutterStats.scaffolds = bays;
}

// A face is lit only if it opens on a street void or the outer shell.
// The narrow gap between party walls stays dark: most rooms had no outside window.
function slabOpen(x0, x1, z0, z1) {
  for (let i = 0; i < VOIDS.length; i++) {
    const v = VOIDS[i];
    if (x0 < v.x2 && x1 > v.x && z0 < v.z2 && z1 > v.z) return true;
  }
  if (x1 < 2.2 || z1 < 2.2 || x0 > SITE_W - 2.2 || z0 > SITE_D - 2.2) return true;
  for (let i = 0; i < winHosts.length; i++) {
    const h = winHosts[i];
    if (x0 < h.x + h.w && x1 > h.x && z0 < h.z + h.d && z1 > h.z) return false;
  }
  return true;
}

// Flower cages are continuous cantilevered wire-mesh balconies, from the 1987
// photographs (Girard and Suddaby on Tung Tau Tsuen Road) and from 鳥籠物語.
// One cage runs across several windows on the same floor: a deck, a front of
// mesh, posts between the windows, and plants or laundry along the rail. A metre-wide
// lane only gets a short projection, so the two sides leave the walking line.
// The dark core has none.
function dressCages() {
  dressCages.sheets = [];
  function wireTexture() {
    const S = 256;
    const c = document.createElement("canvas");
    c.width = S; c.height = S;
    const g = c.getContext("2d");
    g.clearRect(0, 0, S, S);
    g.strokeStyle = "rgba(148,140,126,0.96)";
    g.lineWidth = 3.2;
    for (let x = 9; x < S - 6; x += 9 + ((x * 3) % 8)) {
      const bow = Math.sin(x * 0.07) * 3.4;
      g.strokeStyle = (x % 5 === 0) ? "rgba(122,68,38,0.95)" : "rgba(148,140,126,0.96)";
      g.beginPath();
      g.moveTo(x + bow, 4);
      g.lineTo(x - bow * 0.35, S - 4);
      g.stroke();
      if (x % 4 === 0) g.clearRect(x - 3, 28 + (x * 5) % 120, 8, 22 + (x % 24));
    }
    g.lineWidth = 2.6;
    for (let y = 11; y < S - 6; y += 11 + ((y * 5) % 7)) {
      g.strokeStyle = (y % 6 === 0) ? "rgba(110,58,32,0.92)" : "rgba(140,132,118,0.94)";
      g.beginPath();
      g.moveTo(4, y);
      g.lineTo(S - 4, y + Math.sin(y * 0.09) * 2.4);
      g.stroke();
      if (y % 3 === 0) g.clearRect(16 + (y * 7) % 160, y - 3, 22 + (y % 16), 7);
    }
    g.strokeStyle = "rgba(146,68,36,0.95)";
    g.lineWidth = 5;
    for (let i = 0; i < 14; i++) {
      const x = 16 + i * 30;
      const y0 = 20 + (i * 23) % 70;
      g.beginPath();
      g.moveTo(x, y0);
      g.lineTo(x + (i % 2 ? 3 : -2), y0 + 64 + (i % 4) * 18);
      g.stroke();
    }
    const img = g.getImageData(0, 0, S, S);
    const d = img.data;
    for (let p = 0; p < d.length; p += 4) {
      if (d[p + 3] < 48) continue;
      const px = (p / 4) % S;
      const py = (p / 4 / S) | 0;
      const n = Math.sin(px * 12.9898 + py * 78.233) * 43758.5453;
      const f = n - Math.floor(n);
      const grim = 0.7;
      let r = d[p] * grim, gc = d[p + 1] * grim, b = d[p + 2] * grim * 0.88;
      if (f > 0.86) { r = 132; gc = 64; b = 34; }
      else if (f > 0.76) { r *= 0.28; gc *= 0.3; b *= 0.26; }
      else if (f < 0.12) { r = 132; gc = 124; b = 108; }
      d[p] = r; d[p + 1] = gc; d[p + 2] = b;
    }
    g.putImageData(img, 0, 0);
    const tex = __bus.meshMips(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  function tarpTexture() {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#8d9086";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#6e7268";
    for (let y = 0; y < 128; y += 8) g.fillRect(0, y, 128, 3);
    g.fillStyle = "#a39e90";
    g.fillRect(12, 36, 40, 22);
    g.fillStyle = "rgba(62,48,32,0.55)";
    g.fillRect(0, 100, 128, 28);
    g.fillStyle = "rgba(48,36,24,0.4)";
    g.beginPath(); g.ellipse(86, 28, 22, 12, 0.4, 0, 6.3); g.fill();
    g.beginPath(); g.ellipse(40, 78, 16, 9, -0.3, 0, 6.3); g.fill();
    g.strokeStyle = "rgba(28,22,16,0.7)";
    g.lineWidth = 4;
    g.strokeRect(1, 1, 126, 126);
    g.strokeStyle = "rgba(120,90,60,0.45)";
    g.beginPath(); g.moveTo(6, 112); g.lineTo(120, 96); g.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  const wireMap = wireTexture();
  function wireMat(color, rough, metal) {
    return new THREE.MeshStandardMaterial({
      map: wireMap, color, roughness: rough, metalness: metal,
      alphaTest: 0.4, side: THREE.DoubleSide, clippingPlanes: __bus.clips,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
  }
  function grimeTexture() {
    const S = 128;
    const c = document.createElement("canvas");
    c.width = S; c.height = S;
    const g = c.getContext("2d");
    g.fillStyle = "#8e8476";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 22; i++) {
      const x = (i * 29) % S;
      g.strokeStyle = i % 5 === 0 ? "rgba(132,64,34,0.9)" : "rgba(36,30,24,0.5)";
      g.lineWidth = 1.5 + (i % 4);
      g.beginPath();
      g.moveTo(x, (i * 11) % 36);
      g.lineTo(x + (i % 5) - 2, S - 2);
      g.stroke();
    }
    for (let i = 0; i < 36; i++) {
      g.fillStyle = i % 3 === 0 ? "rgba(150,138,118,0.4)" : "rgba(42,32,22,0.5)";
      g.fillRect((i * 23) % S, (i * 19) % S, 5 + (i % 9), 3 + (i % 6));
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  function solidMat(color, rough, metal, map) {
    const opts = { color, roughness: rough, metalness: metal, clippingPlanes: __bus.clips };
    if (map) opts.map = map;
    return new THREE.MeshStandardMaterial(opts);
  }
  const grimeMap = grimeTexture();
  const steelWire = wireMat(0x6e6a60, 0.95, 0.05);
  const mintWire = wireMat(0x4e6a5c, 0.96, 0.03);
  const rustWire = wireMat(0x6e422c, 0.97, 0.03);
  const chalkWire = wireMat(0x746c60, 0.96, 0.02);
  const steelBar = solidMat(0x564e46, 0.94, 0.06, grimeMap);
  const mintBar = solidMat(0x3e5c50, 0.95, 0.03, grimeMap);
  const rustBar = solidMat(0x5a3824, 0.96, 0.03, grimeMap);
  const chalkBar = solidMat(0x6a6054, 0.95, 0.02, grimeMap);
  const steelTray = solidMat(0x2e322e, 0.98, 0.04, grimeMap);
  const mintTray = solidMat(0x3a4e48, 0.98, 0.03, grimeMap);
  const rustTray = solidMat(0x2c1e16, 0.98, 0.02, grimeMap);
  const chalkTray = solidMat(0x524c44, 0.98, 0.02, grimeMap);
  [steelWire, mintWire, rustWire, chalkWire].forEach(m => __bus.attachBoxTile(m, 0.26, 0, 0));
  [steelBar, mintBar, rustBar, chalkBar, steelTray, mintTray, rustTray, chalkTray].forEach(m => __bus.attachBoxTile(m, 0.34, 0, 0));
  const potMat = solidMat(0x6a3428, 0.94, 0.02);
  function leafTexture() {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 64, 64);
    [[32, 42, 15, "#2e5228"], [18, 30, 11, "#3e6a34"], [46, 32, 12, "#254420"],
      [28, 18, 9, "#4a7240"], [40, 22, 6, "#6a8a46"], [22, 48, 8, "#1e3a1c"]].forEach(([x, y, r, col]) => {
      g.fillStyle = col;
      g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    });
    const tex = __bus.meshMips(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTexture(), color: 0x627448, roughness: 0.96, metalness: 0,
    alphaTest: 0.35, side: THREE.DoubleSide, clippingPlanes: __bus.clips
  });
  const leafSolid = solidMat(0x2c4e2c, 0.95, 0);
  const tarpMat = new THREE.MeshStandardMaterial({
    map: tarpTexture(), color: 0xffffff, roughness: 0.97, metalness: 0.03,
    side: THREE.DoubleSide, clippingPlanes: __bus.clips
  });
  __bus.attachPlaneAspect(tarpMat, 1, 0);
  function cageTint(tone, floor, rnd) {
    const low = floor <= 2 ? 0.88 : floor <= 4 ? 0.94 : 1;
    const j = 0.9 + rnd() * 0.12;
    if (tone === "rust") return [j * low, (0.84 + rnd() * 0.1) * low, (0.72 + rnd() * 0.1) * low];
    if (tone === "mint") return [(0.86 + rnd() * 0.12) * low, j, (0.92 + rnd() * 0.08) * low];
    if (tone === "chalk") return [j * low, (0.96 + rnd() * 0.04) * low, (0.84 + rnd() * 0.08) * low];
    return [j * low, (0.94 + rnd() * 0.06) * low, (0.86 + rnd() * 0.08) * low];
  }
  function mergeGeos(geos) {
    let vCount = 0, iCount = 0;
    geos.forEach(g => {
      vCount += g.attributes.position.count;
      iCount += g.index.count;
    });
    const pos = new Float32Array(vCount * 3);
    const nrm = new Float32Array(vCount * 3);
    const uv = new Float32Array(vCount * 2);
    const idx = new Uint32Array(iCount);
    let vOff = 0, iOff = 0;
    geos.forEach(g => {
      pos.set(g.attributes.position.array, vOff * 3);
      nrm.set(g.attributes.normal.array, vOff * 3);
      uv.set(g.attributes.uv.array, vOff * 2);
      const ind = g.index.array;
      for (let i = 0; i < ind.length; i++) idx[iOff + i] = ind[i] + vOff;
      iOff += ind.length;
      vOff += g.attributes.position.count;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }
  function box(sx, sy, sz, x, y, z) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate(x, y, z);
    return g;
  }
  // Active cage runs build directly from instanced unit planes, bars, boards, pots and props.
  const frontGeo = new THREE.PlaneGeometry(1.45, 1.15);
  const sideGeo = new THREE.PlaneGeometry(0.82, 1.15);
  const flatGeo = new THREE.PlaneGeometry(1.45, 0.82);
  flatGeo.rotateX(-Math.PI / 2);
  const potGeo = new THREE.CylinderGeometry(0.07, 0.055, 0.11, 6);
  function plantGeo() {
    const a = new THREE.PlaneGeometry(0.18, 0.22);
    const b = new THREE.PlaneGeometry(0.16, 0.2);
    b.rotateY(1.15);
    a.translate(0, 0.11, 0);
    b.translate(0, 0.1, 0);
    return mergeGeos([a, b]);
  }
  const leafGeo = plantGeo();
  // Hung laundry is cloth with a body, not a card. The deck holds the boxes,
  // basins and buckets in the 1987 fronts. A pale map, so the instance tint
  // is the shirt and not a second coat of grey.
  function hangMap() {
    return __bus.plainWear(64, 96, (g, w, h) => {
      g.fillStyle = "#f4f0e6";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        g.fillStyle = y % 6 === 0 ? "rgba(90,64,40,0.08)" : "rgba(255,252,246,0.2)";
        g.fillRect(0, y, w, 1);
      }
      g.fillStyle = "rgba(110,80,50,0.13)";
      g.fillRect(12, 30, 16, 20);
      g.fillStyle = "rgba(50,70,60,0.1)";
      g.fillRect(32, 62, 18, 12);
    });
  }
  function stripeMap() {
    return __bus.plainWear(64, 96, (g, w, h) => {
      g.fillStyle = "#e6eef4";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#2f649c";
      for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 7);
      g.fillStyle = "rgba(20,40,70,0.16)";
      g.fillRect(0, h - 8, w, 8);
    });
  }
  function crateMap() {
    return __bus.plainWear(64, 64, (g, w, h) => {
      g.fillStyle = "#c9a56e";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(92,58,28,0.45)";
      g.lineWidth = 1.5;
      for (let y = 3; y < h; y += 6) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y + 1);
        g.stroke();
      }
      g.strokeStyle = "rgba(70,42,20,0.85)";
      g.lineWidth = 3;
      g.strokeRect(2, 2, w - 4, h - 4);
      g.beginPath();
      g.moveTo(6, 6);
      g.lineTo(w - 6, h - 6);
      g.moveTo(w - 6, 6);
      g.lineTo(6, h - 6);
      g.stroke();
    });
  }
  const clothHang = solidMat(0xffffff, 0.94, 0, hangMap());
  const clothStripe = solidMat(0xffffff, 0.93, 0, stripeMap());
  const crateMat = solidMat(0xffffff, 0.93, 0, crateMap());
  const plasticMat = solidMat(0xffffff, 0.42, 0.05);
  const galvMat = solidMat(0xb8bdc2, 0.4, 0.38);
  const lineMat = solidMat(0x3a342c, 0.9, 0.08);
  function cylBottom(rt, rb, h, n) {
    const g = new THREE.CylinderGeometry(rt, rb, h, n);
    g.translate(0, h * 0.5, 0);
    return g;
  }
  function bottleGeo() {
    const body = new THREE.CylinderGeometry(0.038, 0.044, 0.13, 6);
    body.translate(0, 0.065, 0);
    const neck = new THREE.CylinderGeometry(0.015, 0.018, 0.055, 5);
    neck.translate(0, 0.155, 0);
    return mergeGeos([body, neck]);
  }
  function crateGeo() {
    const lid = new THREE.BoxGeometry(0.26, 0.02, 0.2);
    lid.rotateX(-0.2);
    lid.translate(0, 0.175, 0.02);
    return mergeGeos([
      box(0.28, 0.16, 0.22, 0, 0.08, 0),
      lid
    ]);
  }
  // A flower cage is only about half a metre deep. Cloth in it is a thin blade,
  // painted on both broad faces, so it hangs inside the wire instead of a
  // thick shirt swinging through the bow.
  function bladeTex(draw) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 192;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 128, 192);
    draw(g);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  function bladeMat(tex) {
    return new THREE.MeshStandardMaterial({
      map: tex, color: 0xffffff, roughness: 0.94, metalness: 0,
      alphaTest: 0.42, clippingPlanes: __bus.clips
    });
  }
  function clothBladeGeo() {
    const g = new THREE.BoxGeometry(0.34, 0.5, 0.016);
    g.translate(0, -0.25, 0);
    return g;
  }
  const clothBlade = clothBladeGeo();
  function drawPegs(g, xA, xB) {
    g.fillStyle = "#6e4e34";
    g.fillRect(xA, 0, 7, 11);
    g.fillRect(xB, 0, 7, 11);
  }
  const bladeShirtMat = bladeMat(bladeTex(g => {
    g.fillStyle = "#f6f1e6";
    g.beginPath();
    g.moveTo(36, 4); g.lineTo(92, 4); g.lineTo(98, 154); g.lineTo(30, 154); g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(36, 12); g.lineTo(8, 34); g.lineTo(12, 68); g.lineTo(38, 54); g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(92, 12); g.lineTo(120, 34); g.lineTo(116, 68); g.lineTo(90, 54); g.closePath();
    g.fill();
    g.fillStyle = "rgba(40,28,16,0.2)";
    g.beginPath();
    g.moveTo(52, 4); g.lineTo(76, 4); g.lineTo(70, 28); g.lineTo(64, 16); g.lineTo(58, 28); g.closePath();
    g.fill();
    g.strokeStyle = "rgba(40,28,16,0.16)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(48, 52); g.lineTo(46, 146);
    g.moveTo(82, 56); g.lineTo(86, 148);
    g.stroke();
    drawPegs(g, 38, 83);
  }));
  const bladeTowelMat = bladeMat(bladeTex(g => {
    g.fillStyle = "#f4efe4";
    g.fillRect(28, 3, 72, 162);
    g.fillStyle = "rgba(50,36,20,0.22)";
    g.fillRect(28, 138, 72, 14);
    g.strokeStyle = "rgba(50,36,20,0.12)";
    g.lineWidth = 1;
    for (let y = 16; y < 134; y += 8) {
      g.beginPath();
      g.moveTo(32, y);
      g.lineTo(96, y + 1);
      g.stroke();
    }
    drawPegs(g, 32, 89);
  }));
  const bladeSheetMat = bladeMat(bladeTex(g => {
    g.fillStyle = "#f7f4ee";
    g.fillRect(14, 3, 100, 168);
    g.strokeStyle = "rgba(40,32,22,0.14)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(40, 12); g.quadraticCurveTo(36, 86, 44, 160);
    g.moveTo(78, 10); g.quadraticCurveTo(88, 90, 74, 162);
    g.stroke();
    g.fillStyle = "rgba(40,32,22,0.08)";
    g.fillRect(14, 146, 100, 16);
    drawPegs(g, 20, 101);
  }));
  const bladeStripeMat = bladeMat(bladeTex(g => {
    g.fillStyle = "#e7eef4";
    g.fillRect(18, 3, 92, 170);
    g.fillStyle = "#2c5f96";
    for (let y = 3; y < 172; y += 22) g.fillRect(18, y, 92, 9);
    g.fillStyle = "rgba(16,32,54,0.2)";
    g.fillRect(18, 154, 92, 16);
    drawPegs(g, 24, 97);
  }));
  const crateG = crateGeo();
  const basinG = cylBottom(0.16, 0.12, 0.07, 8);
  const bucketG = cylBottom(0.1, 0.084, 0.17, 7);
  const bagG = box(0.18, 0.12, 0.13, 0, 0.06, 0);
  const bottleG = bottleGeo();
  const foldG = box(0.26, 0.04, 0.18, 0, 0.02, 0);
  const lineG = new THREE.BoxGeometry(1, 0.012, 0.012);
  const buckets = {
    frontSteel: [], frontMint: [], frontRust: [], frontChalk: [],
    sideSteel: [], sideMint: [], sideRust: [], sideChalk: [],
    barSteel: [], barMint: [], barRust: [], barChalk: [],
    postSteel: [], postMint: [], postRust: [], postChalk: [],
    deckSteel: [], deckMint: [], deckRust: [], deckChalk: [],
    roofSteel: [], roofMint: [], roofRust: [], roofChalk: [],
    boardGalv: [], boardRust: [],
    pot: [], leaf: [], tarp: [], flap: [],
    bladeShirt: [], bladeTowel: [], bladeSheet: [], bladeStripe: [],
    crate: [], basin: [], bucket: [], galv: [], bag: [], bottle: [], fold: [], line: []
  };
  // The city shear is cancelled per block, using that block's row. A cage front
  // and a window in a narrow gap sit closer to the neighbour, and used to take
  // the neighbour's row, so the mesh slid off its own wall.
  let pinAz = null;
  let curHost = -1;
  Object.keys(buckets).forEach(key => {
    const list = buckets[key];
    const push = list.push.bind(list);
    list.push = function () {
      for (let i = 0; i < arguments.length; i++) {
        const it = arguments[i];
        if (it) {
          if (pinAz != null) it.az = pinAz;
          if (curHost >= 0 && it.hi == null) it.hi = curHost;
        }
      }
      return push.apply(null, arguments);
    };
  });
  function seatPot(x, z, deckTop, s) {
    const potH = 0.11 * s;
    const yPot = deckTop + potH * 0.5;
    buckets.pot.push({ x, y: yPot, z, sx: s, sy: s, sz: s });
    buckets.leaf.push({ x, y: yPot + potH * 0.5 - 0.01, z, sx: s, sy: s, sz: s });
  }
  // 3D height-aware spatial index of every tenement and landmark volume so buried party walls
  // never spawn hidden windows/cages and high floors overlooking low halls are never wrongly clipped.
  const SOLID_CELL = 4;
  const solidGrid3D = new Map();
  function indexSolid3D(x0, z0, x1, z1, hTop, hostIdx, step) {
    const rec = { x0, z0, x1, z1, h: hTop, hi: hostIdx, step: step || null };
    const ix0 = Math.floor(x0 / SOLID_CELL), ix1 = Math.floor(x1 / SOLID_CELL);
    const iz0 = Math.floor(z0 / SOLID_CELL), iz1 = Math.floor(z1 / SOLID_CELL);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const k = ix + "," + iz;
        let list = solidGrid3D.get(k);
        if (!list) solidGrid3D.set(k, list = []);
        list.push(rec);
      }
    }
  }
  winHosts.forEach((h, idx) => indexSolid3D(h.x, h.z, h.x + h.w, h.z + h.d, h.floors * FLOOR_H, idx, h.step));
  indexSolid3D(82, 39.05, 123.18, 51.48, 5.75, -2, null);   // 青年中心
  indexSolid3D(82, 51.43, 99.24, 78.30, 20.15, -3, null);   // 義學大樓
  indexSolid3D(99.18, 51.43, 123.18, 78.25, 6.95, -4, null);// 老人中心
  indexSolid3D(103.42, 78.25, 123.18, 84.55, 6.95, -5, null);// 老人中心南翼
  indexSolid3D(91.15, 78.22, 103.42, 84.55, 6.05, -6, null);// 衙門閘樓
  indexSolid3D(TEMPLE_X, TEMPLE_Z, TEMPLE_X + TEMPLE_W, TEMPLE_Z + TEMPLE_D, 5.75, -7, null); // 天后廟
  function solidHitAt(px, pz, y, skipHi) {
    const list = solidGrid3D.get(Math.floor(px / SOLID_CELL) + "," + Math.floor(pz / SOLID_CELL));
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.hi === skipHi) continue;
      if (y > b.h + 0.35) continue;
      let x0 = b.x0, x1 = b.x1, z0 = b.z0, z1 = b.z1;
      if (b.step && y >= b.step.from * FLOOR_H) {
        x0 += b.step.w; x1 -= b.step.e; z0 += b.step.n; z1 -= b.step.s;
      }
      if (px > x0 + 0.04 && px < x1 - 0.04 && pz > z0 + 0.04 && pz < z1 - 0.04) return true;
    }
    return false;
  }
  function slotGapAt(wallCoord, along, dir, ns, y, skipHi, maxDist) {
    const lim = maxDist || 4.0;
    for (let s = 0.12; s <= lim; s += 0.14) {
      const px = ns ? along : wallCoord + dir[0] * s;
      const pz = ns ? wallCoord + dir[1] * s : along;
      if (solidHitAt(px, pz, y, skipHi)) return s;
    }
    return lim;
  }
  function faceOpen(u, face) {
    const R = 1.6;
    if (face === "n") return slabOpen(u.x, u.x + u.w, u.z - R, u.z - 0.02);
    if (face === "s") return slabOpen(u.x, u.x + u.w, u.z + u.d + 0.02, u.z + u.d + R);
    if (face === "w") return slabOpen(u.x - R, u.x - 0.02, u.z, u.z + u.d);
    return slabOpen(u.x + u.w + 0.02, u.x + u.w + R, u.z, u.z + u.d);
  }
  function voidThick(u, face) {
    let thick = 8;
    for (let i = 0; i < VOIDS.length; i++) {
      const v = VOIDS[i];
      let hit = false;
      if (face === "n" && u.x < v.x2 && u.x + u.w > v.x && Math.abs(u.z - v.z2) < 2.4) hit = true;
      else if (face === "s" && u.x < v.x2 && u.x + u.w > v.x && Math.abs(u.z + u.d - v.z) < 2.4) hit = true;
      else if (face === "w" && u.z < v.z2 && u.z + u.d > v.z && Math.abs(u.x - v.x2) < 2.4) hit = true;
      else if (face === "e" && u.z < v.z2 && u.z + u.d > v.z && Math.abs(u.x + u.w - v.x) < 2.4) hit = true;
      if (!hit) continue;
      if (v.court || v.notch) { thick = Math.min(thick, 3.2); continue; }
      thick = Math.min(thick, Math.min(v.x2 - v.x, v.z2 - v.z));
    }
    return thick;
  }
  const yawFront = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 };
  // A scaffold is bamboo lashed to the plaster. The cage, the sheet and the
  // pots and cloth in it stop short of the poles. The window and its bar
  // guard are mounted on the wall, so they stay.
  const cageClipMode = {
    barSteel: "box", barMint: "box", barRust: "box", barChalk: "box",
    deckSteel: "box", deckMint: "box", deckRust: "box", deckChalk: "box",
    boardGalv: "box", boardRust: "box",
    postSteel: "post", postMint: "post", postRust: "post", postChalk: "post",
    sideSteel: "side", sideMint: "side", sideRust: "side", sideChalk: "side",
    frontSteel: "front", frontMint: "front", frontRust: "front", frontChalk: "front",
    flap: "front",
    roofSteel: "roof", roofMint: "roof", roofRust: "roof", roofChalk: "roof",
    tarp: "roof",
    bladeShirt: "point", bladeTowel: "point", bladeSheet: "point", bladeStripe: "point",
    crate: "point", basin: "point", bucket: "point", galv: "point",
    bag: "point", bottle: "point", fold: "point", line: "point",
    pot: "point", leaf: "point"
  };
  function cageKeepSpans(host, faceName, a0, a1, y0, y1) {
    let spans = [[a0, a1]];
    let hit = false;
    const pad = 0.16;
    for (let i = 0; i < scaffoldFaces.length; i++) {
      const sc = scaffoldFaces[i];
      if (sc.hi !== host || sc.face !== faceName) continue;
      if (y1 <= sc.y0 + 0.02 || y0 >= sc.y1 - 0.02) continue;
      if (a1 <= sc.a0 - pad || a0 >= sc.a1 + pad) continue;
      hit = true;
      const b0 = sc.a0 - pad, b1 = sc.a1 + pad;
      const next = [];
      for (let s = 0; s < spans.length; s++) {
        const lo = spans[s][0], hiS = spans[s][1];
        if (hiS <= b0 || lo >= b1) { next.push(spans[s]); continue; }
        if (lo < b0 - 0.02) next.push([lo, b0]);
        if (hiS > b1 + 0.02) next.push([b1, hiS]);
      }
      spans = next;
    }
    if (!hit) return null;
    const kept = [];
    for (let s = 0; s < spans.length; s++) {
      if (spans[s][1] - spans[s][0] >= 0.42) kept.push(spans[s]);
    }
    return kept;
  }
  function spanHolding(along, spans) {
    for (let i = 0; i < spans.length; i++) {
      if (along >= spans[i][0] - 0.02 && along <= spans[i][1] + 0.02) return spans[i];
    }
    return null;
  }
  function yawApart(a, b) {
    let d = a - b;
    d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
    return Math.abs(d);
  }
  function clipCageOffScaffold(mark, sheetMark, spans, ns, faceName, i0, i1, along0, slots, covered) {
    function alongOf(it) { return ns ? it.x : it.z; }
    function setAlong(it, v) { if (ns) it.x = v; else it.z = v; }
    function halfOf(it, mode) {
      if (mode === "box") return ((ns ? it.sx : it.sz) || 0) * 0.5;
      if (mode === "front") return 1.45 * (it.sx || 1) * 0.5;
      if (mode === "cloth") return 0.34 * (it.sx || 1) * 0.5;
      if (mode === "roof") return (ns ? 1.45 * (it.sx || 1) : 0.82 * (it.sz || 1)) * 0.5;
      return 0.02;
    }
    function bitsOf(lo, hiS) {
      const out = [];
      for (let i = 0; i < spans.length; i++) {
        const a = Math.max(lo, spans[i][0]);
        const b = Math.min(hiS, spans[i][1]);
        if (b - a > 0.05) out.push([a, b]);
      }
      return out;
    }
    function resize(it, mode, len) {
      if (mode === "box") { if (ns) it.sx = len; else it.sz = len; }
      else if (mode === "front") it.sx = len / 1.45;
      else if (mode === "roof") { if (ns) it.sx = len / 1.45; else it.sz = len / 0.82; }
    }
    Object.keys(mark).forEach(key => {
      const list = buckets[key];
      const from = mark[key];
      const mode0 = cageClipMode[key] || "point";
      const originals = [];
      for (let i = from; i < list.length; i++) originals.push(list[i]);
      const kept = [];
      for (let i = 0; i < originals.length; i++) {
        const it = originals[i];
        let mode = mode0;
        if (mode === "front" && yawApart(it.yaw || 0, yawFront[faceName]) > 0.08) mode = "bow";
        const c = alongOf(it);
        const half = halfOf(it, mode === "bow" ? "front" : mode);
        const lo = c - half, hiS = c + half;
        if (mode === "point" || mode === "post" || mode === "side") {
          if (spanHolding(c, spans)) kept.push(it);
          continue;
        }
        if (mode === "cloth" || mode === "bow") {
          let inside = false;
          for (let s = 0; s < spans.length; s++) {
            if (lo >= spans[s][0] - 0.03 && hiS <= spans[s][1] + 0.03) { inside = true; break; }
          }
          if (inside) kept.push(it);
          continue;
        }
        const bits = bitsOf(lo, hiS);
        if (bits.length === 1 && Math.abs(bits[0][0] - lo) < 0.02 && Math.abs(bits[0][1] - hiS) < 0.02) {
          kept.push(it);
          continue;
        }
        for (let b = 0; b < bits.length; b++) {
          const a = bits[b][0], b1 = bits[b][1];
          if (b1 - a < 0.12) continue;
          const copy = Object.assign({}, it);
          setAlong(copy, (a + b1) * 0.5);
          resize(copy, mode, b1 - a);
          kept.push(copy);
        }
      }
      if (mode0 === "post" || mode0 === "side") {
        const outKey = it => (ns ? it.z : it.x).toFixed(2);
        const groups = new Map();
        for (let i = 0; i < originals.length; i++) {
          const k = outKey(originals[i]);
          let g = groups.get(k);
          if (!g) groups.set(k, g = []);
          g.push(originals[i]);
        }
        const have = new Map();
        for (let i = 0; i < kept.length; i++) {
          const k = outKey(kept[i]);
          let g = have.get(k);
          if (!g) have.set(k, g = []);
          g.push(kept[i]);
        }
        groups.forEach((temps, k) => {
          const got = have.get(k) || [];
          for (let s = 0; s < spans.length; s++) {
            const edges = [spans[s][0], spans[s][1]];
            for (let e = 0; e < 2; e++) {
              const edge = edges[e];
              let found = false;
              for (let i = 0; i < got.length; i++) {
                if (Math.abs(alongOf(got[i]) - edge) < 0.1) { found = true; break; }
              }
              if (found) continue;
              const copy = Object.assign({}, temps[0]);
              setAlong(copy, edge);
              kept.push(copy);
              got.push(copy);
            }
          }
        });
      }
      list.length = from;
      for (let i = 0; i < kept.length; i++) list[from + i] = kept[i];
    });
    dressCages.sheets.length = sheetMark;
    ["boardGalv", "boardRust"].forEach(key => {
      const list = buckets[key];
      for (let i = mark[key]; i < list.length; i++) {
        const it = list[i];
        if (it.sy > 0.04) continue;
        dressCages.sheets.push({
          x: it.x + SHEAR_K * pinAz,
          z: it.z,
          y: it.y + 0.03
        });
      }
    });
    for (let s = i0; s <= i1; s++) {
      const hit = covered[s];
      if (!hit) continue;
      const sp = spanHolding(along0 + slots[s].mid, spans);
      if (!sp) { covered[s] = undefined; continue; }
      let bows = hit.bows;
      if (bows) {
        const nb = [];
        for (let k = 0; k < bows.length; k++) {
          if (bows[k].along >= sp[0] - 0.05 && bows[k].along <= sp[1] + 0.05) nb.push(bows[k]);
        }
        bows = nb.length ? nb : null;
      }
      covered[s] = {
        y: hit.y, deep: hit.deep, kind: hit.kind, rise: hit.rise,
        span0: sp[0], span1: sp[1], bows, board: hit.board
      };
    }
    dressCages.scaffoldCuts++;
  }
  const openings = [];
  let sockets = 0, made = 0, runCount = 0, spanSum = 0, multiWins = 0, maxDeep = 0;
  dressCages.scaffoldCuts = 0;
  let northN = 0, northSum = 0;
  const toneKey = { steel: "Steel", mint: "Mint", rust: "Rust", chalk: "Chalk" };
  winHosts.forEach((u, hi) => {
    curHost = hi;
    const floors = u.floors | 0;
    const hx = u.x + u.w * 0.5, hz = u.z + u.d * 0.5;
    pinAz = u.street ? streetAz(hx, hz) : __bus.anchorNear(hx, hz);
    if (pinAz == null) pinAz = hz;
    // The lower floors share one carpenter. A storey added later does not
    // repeat that grid: the opening widens, shifts, or drops an end bay.
    const pitch = blockPitch(u.x, u.z);
    ["n", "s", "e", "w"].forEach(face => {
      if (!faceOpen(u, face)) return;
      const ns = face === "n" || face === "s";
      const span = ns ? u.w : u.d;
      if (span < 1.7) return;
      let grid = { bays: 0, slots: [] };
      let along0 = ns ? u.x : u.z;
      let wall = face === "n" ? u.z : face === "s" ? u.z + u.d : face === "w" ? u.x : u.x + u.w;
      const dir = face === "n" ? [0, -1] : face === "s" ? [0, 1] : face === "w" ? [-1, 0] : [1, 0];
      const outer = (face === "n" && u.z < 7) || (face === "s" && u.z + u.d > SITE_D - 7)
        || (face === "w" && u.x < 7) || (face === "e" && u.x + u.w > SITE_W - 7);
      const north = face === "n" && u.z < 7;
      const thick = outer ? 99 : voidThick(u, face);
      const narrow = !outer && thick < 1.7;
      const faceCode = face.charCodeAt(0);
      // Girard / Suddaby north front: the cage is the storey, about 1.3–1.6 m
      // out over Tung Tau Tsuen Road. A metre alley stays short so the two
      // sides do not meet.
      const cap = outer ? (north ? 1.62 : 1.4) : Math.max(0.22, thick * 0.34);
      const yaw = yawFront[face];
      // Upper floors step the plaster back from the lot line. The window sits
      // on that face. A party wall is nearly on the lot line, so it only needs
      // a couple of centimetres of clearance.
      const plaster = (u.openFaces && u.openFaces.indexOf(face) >= 0) ? 0.28 : 0.035;
      let runTint = [1, 1, 1];
      function point(along, out) {
        const o = out;
        if (ns) return { x: along, z: wall + dir[1] * o };
        return { x: wall + dir[0] * o, z: along };
      }
      function hangTint(u) {
        const row = [
          [0.98, 0.94, 0.86],
          [0.22, 0.4, 0.86],
          [0.82, 0.16, 0.14],
          [0.22, 0.58, 0.28],
          [0.72, 0.58, 0.32],
          [0.92, 0.74, 0.18]
        ];
        return row[Math.min(5, (u * 6) | 0)];
      }
      // A run of short pegs, so a scaffold cut drops the piece in the way
      // and leaves the rest of the line.
      function pushLines(out, pegY, aFrom, aTo) {
        const span = Math.max(0.2, aTo - aFrom);
        const n = Math.max(1, Math.round(span / 0.7));
        const step = span / n;
        for (let i = 0; i < n; i++) {
          const p = point(aFrom + step * (i + 0.5), out);
          buckets.line.push({
            x: p.x, y: pegY, z: p.z,
            sx: Math.max(0.16, step * 0.9), sy: 1, sz: 1,
            ry: yaw, tint: [0.46, 0.4, 0.34]
          });
        }
      }
      function pushGarment(bucket, along, out, pegY, tint, sx, sy, sz, rx, yawExtra) {
        const p = point(along, out);
        buckets[bucket].push({
          x: p.x, y: pegY, z: p.z,
          sx, sy, sz,
          rx: rx || 0,
          ry: yaw + (yawExtra || 0),
          rz: 0,
          tint
        });
      }
      function pushBar(list, along, y, out, alongLen, thickY, outThick) {
        const p = point(along, out);
        const it = ns
          ? { x: p.x, y, z: p.z, sx: alongLen, sy: thickY, sz: outThick, tint: runTint }
          : { x: p.x, y, z: p.z, sx: outThick, sy: thickY, sz: alongLen, tint: runTint };
        list.push(it);
      }
      for (let f = 1; f < floors; f++) {
        const laid = faceStorey(u, face, f, pitch);
        if (!laid.slots.length) continue;
        along0 = laid.along0;
        wall = laid.wall;
        grid = { bays: laid.slots.length, slots: laid.slots };
        // The back of the cage meets the plaster, just outside the glass.
        // A set-back storey moves that plaster in with the wall.
        const shell = -plaster + 0.02;
        let salt = 1;
        const rnd = () => __bus.u01(salt++, hi * 19 + faceCode * 7 + f * 5);
        const covered = new Array(grid.bays);
        const slotClear = new Float32Array(grid.bays);
        const slotBlocked = new Uint8Array(grid.bays);
        const fyMid = f * FLOOR_H + OPEN_YC;
        for (let sb = 0; sb < grid.bays; sb++) {
          const sl = grid.slots[sb];
          if (outer) {
            // Even on rim-adjacent lots, guard against recessed corner neighbours overlapping a side slot.
            const gMid = slotGapAt(wall, along0 + sl.mid, dir, ns, fyMid, hi, 2.4);
            slotClear[sb] = gMid;
            if (gMid < 0.65) slotBlocked[sb] = 1;
          } else {
            const gMid = slotGapAt(wall, along0 + sl.mid, dir, ns, fyMid, hi, 4.0);
            const gA = slotGapAt(wall, along0 + sl.a0 + 0.14, dir, ns, fyMid, hi, 2.4);
            const gB = slotGapAt(wall, along0 + sl.a1 - 0.14, dir, ns, fyMid, hi, 2.4);
            const gMin = Math.min(gMid, gA, gB);
            slotClear[sb] = gMin;
            if (gMin < 0.65) slotBlocked[sb] = 1;
          }
        }
        // A bare floor, or a bare bay, is a household that never built a cage.
        // Neighbouring cages still run up to a thin joint, not a full empty bay.
        const floorBare = rnd() < (north ? 0.03 : narrow ? 0.1 : outer ? 0.045 : 0.06);
        let b = 0;
        while (!floorBare && b < grid.bays) {
          if (slotBlocked[b]) { b++; continue; }
          let room = 1;
          const bayId = grid.slots[b].bay;
          while (b + room < grid.bays && !slotBlocked[b + room] && grid.slots[b + room].bay === bayId) room++;
          const gap = rnd() < (north ? 0.03 : narrow ? 0.1 : outer ? 0.04 : 0.055);
          if (gap) { b++; continue; }
          let len;
          if (narrow) {
            len = room >= 2 && rnd() < 0.55 ? 2 : 1;
          } else if (room === 1) {
            len = 1;
          } else if (north) {
            const r = rnd();
            if (r < 0.12) len = Math.min(room, 2);
            else if (r < 0.4) len = Math.min(room, 4);
            else len = Math.min(room, Math.max(3, Math.min(room, 4 + Math.floor(rnd() * 3))));
          } else {
            const r = rnd();
            if (r < 0.22) len = Math.min(room, 2);
            else if (r < 0.58) len = Math.min(room, 3);
            else if (r < 0.84) len = Math.min(room, 4);
            else len = Math.min(room, Math.max(2, Math.min(room, 3 + Math.floor(rnd() * 2))));
          }
          const roll = rnd();
          let kind;
          if (narrow) kind = roll < 0.45 ? "flower" : "shallow";
          else if (north) {
            if (roll < 0.2) kind = "flower";
            else if (roll < 0.28) kind = "shallow";
            else if (roll < 0.56) kind = "deep";
            else if (roll < 0.7) kind = "rust";
            else if (roll < 0.84) kind = "tarp";
            else kind = "laundry";
          } else if (roll < 0.16) kind = "flower";
          else if (roll < 0.36) kind = "shallow";
          else if (roll < 0.54) kind = "deep";
          else if (roll < 0.7) kind = "rust";
          else if (roll < 0.86) kind = "tarp";
          else kind = "laundry";
          // Width follows the windows already chosen for this block. A wide
          // bay is already one broad window, so the cage stays one or two of
          // those. A narrow bay still runs across several of them.
          if (pitch > 1.3) len = Math.min(len, pitch > 1.9 ? 2 : 3);
          const i0 = b;
          const i1 = b + len - 1;
          const y = f * FLOOR_H + OPEN_YC;
          // The bowed flower cage is built with the run below. A separate basket
          // stretched into a box and read as another iron balcony.
            const a0 = along0 + grid.slots[i0].a0 + 0.01;
            const a1 = along0 + grid.slots[i1].a1 - 0.01;
            const spanW = a1 - a0;
            const mid = (a0 + a1) / 2;
            const nSeg = len;
            const segW = spanW / nSeg;
            const yJ = 0.98 + rnd() * 0.03;
            // A flower cage is the window basket in the photographs: mint wire,
            // about half a metre deep, bowed across several windows. The iron
            // balcony is the deeper rectangular cage, storey-high on the north front.
            const flowerCage = kind === "flower";
            // The spandrel occupies ±0.17 m at the floor line. A cage from
            // just above that band to just under the next one stacks the way
            // the 1987 fronts do, with only the concrete between them.
            const packH = FLOOR_H - 0.46;
            const height = Math.min(packH, packH * (flowerCage ? 0.96 : 1) * yJ);
            const table = north
              ? { shallow: 0.96, deep: 1.55, rust: 1.26, tarp: 1.38, laundry: 1.32 }
              : outer
              ? { shallow: 0.82, deep: 1.32, rust: 1.08, tarp: 1.16, laundry: 1.1 }
              : { shallow: 0.52, deep: 1.02, rust: 0.8, tarp: 0.9, laundry: 0.78 };
            let minRunGap = 99;
            for (let s = i0; s <= i1; s++) if (slotClear[s] < minRunGap) minRunGap = slotClear[s];
            const physCap = outer ? cap : Math.min(cap, Math.max(0.20, minRunGap * 0.42));
            const deep = (flowerCage ? Math.min(0.56, physCap) : Math.min(table[kind], physCap)) * (0.95 + rnd() * 0.07);
            let tone;
            if (flowerCage) tone = "mint";
            else if (kind === "rust") tone = "rust";
            else {
              const tr = rnd();
              if (f <= 2) {
                tone = tr < 0.3 ? "rust" : tr < 0.62 ? "mint" : tr < 0.82 ? "chalk" : "steel";
              } else if (f >= 8) {
                tone = tr < 0.08 ? "rust" : tr < 0.56 ? "mint" : tr < 0.84 ? "chalk" : "steel";
              } else {
                tone = tr < 0.16 ? "rust" : tr < 0.54 ? "mint" : tr < 0.78 ? "chalk" : "steel";
              }
            }
            runTint = cageTint(tone, f, rnd);
            // Most cages carry a zinc or rusted sheet on top, the board in the
            // 1987 fronts. A few stay open mesh. A separate sample, so the
            // pots and cloth keep their places.
            const wantBoard = __bus.u01(i0 * 3 + f, hi + faceCode + 91) < (flowerCage ? 0.86 : kind === "tarp" ? 0.7 : 0.8);
            const keepSpans = cageKeepSpans(hi, face, a0, a1, y - height * 0.5, y + height * 0.52);
            let clipMark = null, sheetMark = 0;
            if (keepSpans) {
              clipMark = {};
              Object.keys(buckets).forEach(k => { clipMark[k] = buckets[k].length; });
              sheetMark = dressCages.sheets.length;
            }
            const key = toneKey[tone];
            const front = buckets["front" + key];
            const side = buckets["side" + key];
            const bar = buckets["bar" + key];
            const post = buckets["post" + key];
            const deck = buckets["deck" + key];
            const roof = buckets["roof" + key];
            const deckY = y - height * 0.5 + 0.03;
            const deckTop = deckY + 0.03;
            function bowDepthAt(alongPos) {
              if (!flowerCage) return deep;
              const t = Math.max(0, Math.min(1, (alongPos - a0) / Math.max(0.01, spanW)));
              return deep * (0.22 + 0.78 * Math.sin(t * Math.PI));
            }
            if (!flowerCage) {
              pushBar(deck, mid, deckY, shell + 0.02 + (deep - 0.02) * 0.5, spanW, 0.06, Math.max(0.18, deep - 0.02));
              pushBar(bar, mid, y + height * 0.47, shell + deep, spanW, 0.046, 0.046);
              pushBar(bar, mid, y - height * 0.47, shell + deep, spanW, 0.05, 0.05);
              pushBar(bar, mid, y + 0.02, shell + deep, spanW, 0.028, 0.028);
            }
            pushBar(bar, mid, y + height * 0.45, shell + 0.03, spanW, 0.032, 0.032);
            let bowReach = null;
            if (flowerCage) {
              // Bowed flower basket: front wire, floor tray, bottom rail and top rail all follow
              // the exact bow curve so deck corners never poke past the curved wire.
              const bows = Math.max(5, nSeg * 2 + 1);
              const bowSegW = spanW / bows;
              bowReach = [];
              for (let k = 0; k < bows; k++) {
                const t = (k + 0.5) / bows;
                const along = a0 + spanW * t;
                const bulge = Math.sin(t * Math.PI);
                const outK = 0.22 + 0.78 * bulge;
                const bowD = deep * outK;
                const yawExtra = Math.cos(t * Math.PI) * 0.95;
                const worldHalf = bowSegW * 0.6;
                const swing = worldHalf * Math.abs(Math.sin(yawExtra));
                bowReach.push({
                  along,
                  half: worldHalf * Math.abs(Math.cos(yawExtra)) + 0.06,
                  out: bowD + swing + 0.02
                });
                const fp = point(along, shell + bowD);
                front.push({
                  x: fp.x, y: y + height * 0.01 * bulge, z: fp.z, yaw: yaw + yawExtra,
                  sx: bowSegW / 1.45, sy: (height * (0.9 + 0.05 * bulge)) / 1.15, sz: 1, tint: runTint
                });
                const trayD = Math.max(0.10, bowD - 0.02);
                pushBar(deck, along, deckY, shell + 0.02 + trayD * 0.5, bowSegW + 0.01, 0.06, trayD);
                pushBar(bar, along, y - height * 0.47, shell + bowD, bowSegW, 0.038, 0.038);
                pushBar(bar, along, y + height * (0.4 + 0.055 * bulge), shell + bowD, bowSegW, 0.032, 0.032);
              }
            }
            for (let s = 0; s < nSeg && !flowerCage; s++) {
              const ac = a0 + segW * (s + 0.5);
              const fp = point(ac, shell + deep + 0.012);
              front.push({ x: fp.x, y, z: fp.z, yaw, sx: segW / 1.45, sy: height / 1.15, sz: 1, tint: runTint });
              if (!wantBoard) {
                const rp = point(ac, shell + deep * 0.5);
                roof.push({
                  x: rp.x, y: y + height * 0.49, z: rp.z,
                  sx: ns ? segW / 1.45 : deep / 0.82,
                  sz: ns ? deep / 0.82 : segW / 1.45,
                  tint: runTint
                });
              }
            }
            if (wantBoard) {
              const lip = flowerCage ? 0.05 : 0.08;
              const boardDeep = Math.max(0.26, deep + lip);
              const yBoard = y + height * 0.455;
              const rustSheet = __bus.u01(i0 + 5, hi + f * 3 + 93) < (kind === "rust" ? 0.46 : 0.2);
              const sheetTint = rustSheet
                ? [0.56 + __bus.u01(i0, f + 3) * 0.14, 0.48 + __bus.u01(i0, f + 5) * 0.12, 0.44 + __bus.u01(i0, f + 7) * 0.1]
                : [0.5 + __bus.u01(i0, f + 11) * 0.14, 0.5 + __bus.u01(i0, f + 13) * 0.12, 0.52 + __bus.u01(i0, f + 17) * 0.1];
              const bp = point(mid, shell + boardDeep * 0.5);
              const board = ns
                ? { x: bp.x, y: yBoard, z: bp.z, sx: spanW, sy: 0.035, sz: boardDeep, tint: sheetTint, wave: 0 }
                : { x: bp.x, y: yBoard, z: bp.z, sx: boardDeep, sy: 0.035, sz: spanW, tint: sheetTint, wave: 1 };
              (rustSheet ? buckets.boardRust : buckets.boardGalv).push(board);
              dressCages.sheets.push({
                x: bp.x + SHEAR_K * pinAz,
                z: bp.z,
                y: yBoard + 0.03
              });
              const lp = point(mid, shell + boardDeep);
              const fascia = ns
                ? { x: lp.x, y: yBoard - 0.04, z: lp.z, sx: spanW, sy: 0.055, sz: 0.022, tint: sheetTint, wave: 0 }
                : { x: lp.x, y: yBoard - 0.04, z: lp.z, sx: 0.022, sy: 0.055, sz: spanW, tint: sheetTint, wave: 1 };
              (rustSheet ? buckets.boardRust : buckets.boardGalv).push(fascia);
            }
            [a0, a1].forEach(edge => {
              const sideD = flowerCage ? Math.max(0.10, deep * 0.26) : deep;
              const sp = point(edge, shell + sideD * 0.5);
              side.push({
                x: sp.x, y, z: sp.z, yaw: yaw + Math.PI / 2,
                sx: sideD / 0.82, sy: (height * 0.98) / 1.15, sz: 1, tint: runTint
              });
            });
            for (let s = 0; s <= nSeg; s++) {
              const tuck = s === 0 ? 0.024 : s === nSeg ? -0.024 : 0;
              const ac = a0 + segW * s + tuck;
              pushBar(post, ac, y, shell + 0.03, 0.04, height, 0.04);
              const frontPostOut = flowerCage ? bowDepthAt(ac) : deep;
              pushBar(post, ac, y, shell + frontPostOut, 0.044, height * 0.98, 0.044);
            }
            const deckUsed = [];
            function claimDeck(along, out, rad, keep) {
              const aMin = a0 + rad + 0.04;
              const aMax = a1 - rad - 0.04;
              if (!(aMax > aMin)) {
                if (keep) deckUsed.push({ a: along, o: out, r: rad });
                return null;
              }
              let a = Math.min(aMax, Math.max(aMin, along));
              const localD = bowDepthAt(a);
              const oMin = shell + rad + 0.04;
              const oMax = shell + localD - rad - 0.04;
              if (!(oMax > oMin)) {
                if (keep) deckUsed.push({ a: along, o: out, r: rad });
                return null;
              }
              let o = Math.min(oMax, Math.max(oMin, out));
              for (let n = 0; n < 7; n++) {
                let ok = true;
                for (let u = 0; u < deckUsed.length; u++) {
                  const da = a - deckUsed[u].a;
                  const dout = o - deckUsed[u].o;
                  const need = rad + deckUsed[u].r;
                  if (da * da + dout * dout < need * need) { ok = false; break; }
                }
                if (ok) {
                  deckUsed.push({ a, o, r: rad });
                  return { along: a, out: o };
                }
                const step = rad + 0.06;
                a = Math.min(aMax, Math.max(aMin, a + (n % 2 ? step : -step)));
                const limMax = shell + bowDepthAt(a) - rad - 0.04;
                if (limMax <= oMin) return null;
                o = Math.min(limMax, Math.max(oMin, o));
                if (n === 2) o = Math.min(limMax, o + step);
                if (n === 4) o = Math.max(oMin, o - step);
              }
              if (keep) deckUsed.push({ a: along, o: out, r: rad });
              return null;
            }
            const potStep = (kind === "flower" || north) ? 1 : 2;
            for (let s = 0; s < nSeg; s += potStep) {
              if (kind !== "flower" && rnd() > (north ? 0.92 : 0.72)) continue;
              const ac = a0 + segW * (s + 0.38);
              const localD = bowDepthAt(ac);
              if (localD >= 0.18) {
                const s1 = Math.min(1.15, Math.max(0.68, (localD - 0.06) / 0.16));
                const r1 = 0.07 * s1;
                const po = Math.min(shell + localD - r1 - 0.03, Math.max(shell + r1 + 0.04, shell + localD * 0.68));
                const pp = point(ac, po);
                seatPot(pp.x, pp.z, deckTop, s1);
                deckUsed.push({ a: ac, o: po, r: r1 + 0.03 });
              }
              if ((kind === "flower" || north || rnd() > 0.45) && deep > 0.55) {
                const ac2 = a0 + segW * (s + 0.7);
                const localD2 = bowDepthAt(ac2);
                if (localD2 >= 0.24) {
                  const s2 = Math.min(0.9, Math.max(0.65, (localD2 - 0.08) / 0.18));
                  const r2 = 0.07 * s2;
                  const po2 = Math.min(shell + localD2 - r2 - 0.03, Math.max(shell + r2 + 0.04, shell + localD2 * 0.38));
                  const pp2 = point(ac2, po2);
                  seatPot(pp2.x, pp2.z, deckTop, s2);
                  deckUsed.push({ a: ac2, o: po2, r: r2 + 0.03 });
                }
              }
            }
            if (kind === "tarp") {
              const sheetTint = rnd() < 0.38
                ? [0.62 + rnd() * 0.12, 0.36 + rnd() * 0.08, 0.24 + rnd() * 0.06]
                : [0.26 + rnd() * 0.08, 0.4 + rnd() * 0.08, 0.32 + rnd() * 0.06];
              const tp = point(mid, shell + deep * 0.5);
              buckets.tarp.push({
                x: tp.x, y: y + height * 0.47 + (wantBoard ? 0.025 : 0), z: tp.z,
                sx: ns ? spanW / 1.45 : deep / 0.82,
                sz: ns ? deep / 0.82 : spanW / 1.45,
                tint: sheetTint
              });
              const flap = point(mid, shell + deep + 0.02);
              buckets.flap.push({
                x: flap.x, y: y + height * 0.28, z: flap.z, yaw,
                sx: Math.min(spanW, segW * 2) / 1.45, sy: 0.34, sz: 1, tint: sheetTint
              });
            }
            if (kind !== "flower" && (kind === "laundry" || north || rnd() < 0.55)) {
              const nCloth = kind === "laundry"
                ? Math.min(6, Math.max(2, nSeg + 1))
                : north
                ? Math.max(2, Math.round(nSeg * 0.7))
                : Math.max(1, Math.round(nSeg * 0.45));
              const pegIn = y + height * 0.26;
              // Anchor every garment directly onto its clothesline (add a second inner line on deep cages).
              const lineOut1 = shell + Math.min(deep - 0.12, Math.max(0.14, deep * 0.62));
              const twoLines = deep >= 0.92 && nCloth >= 4;
              const lineOut2 = shell + Math.max(0.14, deep * 0.34);
              pushLines(lineOut1, pegIn, a0 + spanW * 0.08, a1 - spanW * 0.08);
              if (twoLines) pushLines(lineOut2, pegIn, a0 + spanW * 0.10, a1 - spanW * 0.10);
              for (let c = 0; c < nCloth; c++) {
                const ac = a0 + spanW * ((c + 0.5) / nCloth);
                const hue = rnd();
                let bucket = "bladeTowel";
                if (hue < 0.34) bucket = "bladeShirt";
                else if (hue < 0.62) bucket = "bladeTowel";
                else if (hue < 0.84) bucket = "bladeSheet";
                else bucket = "bladeStripe";
                const gap = spanW / nCloth;
                const fit = Math.min(0.9, Math.max(0.5, gap / 0.4));
                const gOut = (twoLines && (c % 2 === 1)) ? lineOut2 : lineOut1;
                pushGarment(
                  bucket, ac,
                  gOut,
                  pegIn,
                  bucket === "bladeStripe" ? [1, 1, 1] : hangTint(hue),
                  fit,
                  0.74 + rnd() * 0.28,
                  1,
                  (hue - 0.5) * 0.05,
                  (rnd() - 0.5) * 0.06
                );
              }
            }
            // Flower cages used to stop at a pot. Their own numbers, not the
            // floor's, so the bays along the wall stay where they were.
            let propN = 0;
            const prop = () => __bus.u01(240 + propN++, hi + faceCode * 3 + f * 17 + i0 * 13);
            if (flowerCage && deep >= 0.28) {
              const pegIn = y + height * 0.22;
              const fLineOut = shell + Math.max(0.11, deep * 0.36);
              pushLines(fLineOut, pegIn, a0 + spanW * 0.20, a1 - spanW * 0.20);
              const nHang = Math.min(4, 1 + Math.floor(prop() * 2) + Math.min(1, Math.max(0, nSeg - 2)));
              for (let c = 0; c < nHang; c++) {
                const t = 0.24 + 0.52 * ((c + 0.5) / nHang);
                const u = prop();
                let bucket = "bladeShirt";
                if (u < 0.3) bucket = "bladeShirt";
                else if (u < 0.55) bucket = "bladeTowel";
                else if (u < 0.78) bucket = "bladeSheet";
                else bucket = "bladeStripe";
                const gap = spanW * 0.52 / nHang;
                const fit = Math.min(0.92, Math.max(0.52, gap / 0.36));
                pushGarment(
                  bucket,
                  a0 + spanW * t,
                  fLineOut,
                  pegIn,
                  bucket === "bladeStripe" ? [1, 1, 1] : hangTint(u),
                  fit,
                  0.72 + prop() * 0.3,
                  1,
                  (prop() - 0.5) * 0.06,
                  (prop() - 0.5) * 0.06
                );
              }
            }
            let nJunk = 0;
            if (flowerCage) nJunk = 2 + Math.floor(prop() * 3);
            else if (kind === "laundry" || north) nJunk = 1 + Math.floor(prop() * 3);
            else if (kind === "deep" || kind === "rust" || kind === "tarp") nJunk = prop() < 0.72 ? 1 + Math.floor(prop() * 2) : 0;
            else if (prop() < 0.42) nJunk = 1;
            for (let j = 0; j < nJunk; j++) {
              const ku = prop();
              const tu = prop();
              const sc = 0.78 + prop() * 0.4;
              const spin = (prop() - 0.5) * 0.65;
              const along = flowerCage
                ? a0 + spanW * (0.24 + 0.52 * prop())
                : a0 + spanW * (0.1 + 0.8 * prop());
              const localD = bowDepthAt(along);
              const out = shell + 0.06 + Math.max(0.08, localD - 0.12) * (0.2 + 0.75 * prop());
              const rad = (ku < 0.3 ? 0.20 : ku < 0.5 ? 0.18 : ku < 0.82 ? 0.12 : ku < 0.92 ? 0.08 : 0.15) * sc;
              const spot = claimDeck(along, out, rad, false);
              if (!spot) continue;
              const p = point(spot.along, spot.out);
              const seat = {
                x: p.x, y: deckTop, z: p.z,
                ry: yaw + spin
              };
              if (ku < 0.3) {
                const sy1 = sc * (0.82 + tu * 0.28);
                const tint = tu < 0.55
                  ? [0.78 + tu * 0.3, 0.66 + tu * 0.2, 0.42]
                  : [0.5 + tu * 0.15, 0.38, 0.26];
                buckets.crate.push(Object.assign({ sx: sc * 1.05, sy: sy1, sz: sc, tint }, seat));
                if (prop() < 0.3) {
                  const sc2 = sc * 0.86;
                  buckets.crate.push({
                    x: p.x, y: deckTop + 0.18 * sy1, z: p.z,
                    sx: sc2, sy: sc2 * 0.9, sz: sc2 * 0.92,
                    ry: yaw + spin + 0.3,
                    tint: [0.62, 0.48, 0.32]
                  });
                }
              } else if (ku < 0.5) {
                const sets = [[0.24, 0.66, 0.3], [0.92, 0.42, 0.5], [0.55, 0.6, 0.64], [0.94, 0.92, 0.88]];
                buckets.basin.push(Object.assign({
                  sx: sc, sy: sc, sz: sc,
                  tint: sets[Math.min(3, (tu * 4) | 0)]
                }, seat));
              } else if (ku < 0.68) {
                const list = tu < 0.62 ? buckets.bucket : buckets.galv;
                const tint = tu >= 0.62
                  ? [0.9, 0.92, 0.94]
                  : tu < 0.3 ? [0.84, 0.12, 0.1] : [0.16, 0.34, 0.7];
                list.push(Object.assign({ sx: sc, sy: sc * (0.9 + tu * 0.2), sz: sc, tint }, seat));
              } else if (ku < 0.82) {
                buckets.bag.push(Object.assign({
                  sx: sc, sy: sc * 0.85, sz: sc * 0.95,
                  tint: [0.78 + tu * 0.16, 0.7, 0.56]
                }, seat));
              } else if (ku < 0.92) {
                buckets.bottle.push(Object.assign({
                  sx: sc * (0.85 + tu * 0.3), sy: sc, sz: sc,
                  tint: tu < 0.5 ? [0.22, 0.58, 0.26] : [0.7, 0.86, 0.78]
                }, seat));
              } else {
                buckets.fold.push(Object.assign({
                  sx: sc, sy: sc, sz: sc,
                  tint: hangTint(tu)
                }, seat));
              }
            }
            for (let s = i0; s <= i1; s++) covered[s] = { y, deep, kind, rise: height, span0: a0, span1: a1, bows: bowReach, board: wantBoard };
            if (clipMark) clipCageOffScaffold(clipMark, sheetMark, keepSpans, ns, face, i0, i1, along0, grid.slots, covered);
            made += len;
            runCount++;
            spanSum += len;
            if (len >= 2) multiWins += len;
            if (deep > maxDeep) maxDeep = deep;
            if (north) { northN += len; northSum += deep * len; }
          b += len;
        }
        for (let bay = 0; bay < grid.bays; bay++) {
          if (slotBlocked[bay]) continue;
          const size = openingSize(hi, faceCode, bay, f);
          const slot = grid.slots[bay];
          const along = along0 + slot.mid;
          const slotW = slot.a1 - slot.a0;
          if (slotW > 1.32) {
            const inset = 0.14 + (size.w - 0.56) * 0.4;
            size.w = Math.max(0.86, slotW - inset);
          } else {
            size.w = Math.min(size.w, Math.max(0.4, slot.a1 - slot.a0 - 0.16));
          }
          const hit = covered[bay];
          const yJit = hit ? 0 : (__bus.u01(bay * 3 + f, hi + faceCode + 9) - 0.5) * 0.04;
          const y = hit ? hit.y : f * FLOOR_H + OPEN_YC + yJit;
          sockets++;
          openings.push({
            hi, b: bay, f, face, faceCode, ns, along, wall, dir, y, shell, plaster,
            deep: hit ? hit.deep : 0,
            rise: hit ? hit.rise || 0 : 0,
            span0: hit ? hit.span0 : along,
            span1: hit ? hit.span1 : along,
            bows: hit ? hit.bows || null : null,
            w: size.w, h: size.h, cage: !!hit, kind: hit ? hit.kind : "", board: hit ? !!hit.board : false, north, outer,
            az: pinAz
          });
        }
      }
    });
  });
  // 3D height-aware neighbour clipping across ALL cage buckets (bars, decks, boards, wire panels,
  // tarps, pots, hanging laundry and deck props), preserving high floors overlooking low halls.
  (function clipCageToSolids() {
    function trim3D(it, hx, hz) {
      const yaw = it.ry || it.yaw || 0;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const y = it.y == null ? 4 : it.y;
      const skip = it.hi == null ? -1 : it.hi;
      function inside(lx, lz) {
        const wx = it.x + lx * c - lz * s;
        const wz = it.z + lx * s + lz * c;
        return solidHitAt(wx, wz, y, skip);
      }
      let x0 = -hx, x1 = hx, z0 = -hz, z1 = hz;
      const spanX = x1 - x0, spanZ = z1 - z0;
      let guard = 0;
      while (x1 - x0 > 0.1 && inside(x0, 0) && guard++ < 48) x0 += 0.06;
      guard = 0;
      while (x1 - x0 > 0.1 && inside(x1, 0) && guard++ < 48) x1 -= 0.06;
      guard = 0;
      while (z1 - z0 > 0.06 && inside(0, z0) && guard++ < 48) z0 += 0.06;
      guard = 0;
      while (z1 - z0 > 0.06 && inside(0, z1) && guard++ < 48) z1 -= 0.06;
      if (inside(x0, z0) || inside(x0, z1) || inside(x1, z0) || inside(x1, z1)) {
        guard = 0;
        while (x1 - x0 > 0.1 && (inside(x0, z0) || inside(x0, z1)) && guard++ < 24) x0 += 0.06;
        guard = 0;
        while (x1 - x0 > 0.1 && (inside(x1, z0) || inside(x1, z1)) && guard++ < 24) x1 -= 0.06;
        guard = 0;
        while (z1 - z0 > 0.06 && (inside(x0, z0) || inside(x1, z0)) && guard++ < 24) z0 += 0.06;
        guard = 0;
        while (z1 - z0 > 0.06 && (inside(x0, z1) || inside(x1, z1)) && guard++ < 24) z1 -= 0.06;
      }
      if (inside(0, 0)) return false;
      if (spanX > 0.3 && x1 - x0 < 0.16) return false;
      if (spanZ > 0.3 && z1 - z0 < 0.1) return false;
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
      it.x += mx * c - mz * s;
      it.z += mx * s + mz * c;
      if (it.sx != null && hx > 1e-4) it.sx *= (x1 - x0) / (hx * 2);
      if (it.sz != null && hz > 1e-4) it.sz *= (z1 - z0) / (hz * 2);
      return true;
    }
    const boxKeys = [
      "barSteel", "barMint", "barRust", "barChalk",
      "postSteel", "postMint", "postRust", "postChalk",
      "deckSteel", "deckMint", "deckRust", "deckChalk",
      "boardGalv", "boardRust", "line"
    ];
    boxKeys.forEach(key => {
      const list = buckets[key];
      if (!list) return;
      const kept = [];
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (!it || it.sx == null || it.sz == null) { kept.push(it); continue; }
        const hx = Math.abs(it.sx) * 0.5;
        const hz = key === "line" ? 0.006 * Math.abs(it.sz || 1) : Math.abs(it.sz) * 0.5;
        if (hx < 0.001 || hz < 0.001) { kept.push(it); continue; }
        if (trim3D(it, hx, hz)) kept.push(it);
      }
      buckets[key] = kept;
    });
    const frontKeys = ["frontSteel", "frontMint", "frontRust", "frontChalk", "flap"];
    frontKeys.forEach(key => {
      const list = buckets[key];
      if (!list) return;
      const kept = [];
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const hx = Math.abs(it.sx || 1) * 1.45 * 0.5;
        if (trim3D(it, hx, 0.01)) kept.push(it);
      }
      buckets[key] = kept;
    });
    const sideKeys = ["sideSteel", "sideMint", "sideRust", "sideChalk"];
    sideKeys.forEach(key => {
      const list = buckets[key];
      if (!list) return;
      const kept = [];
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const hx = Math.abs(it.sx || 1) * 0.82 * 0.5;
        if (trim3D(it, hx, 0.01)) kept.push(it);
      }
      buckets[key] = kept;
    });
    const roofKeys = ["roofSteel", "roofMint", "roofRust", "roofChalk", "tarp"];
    roofKeys.forEach(key => {
      const list = buckets[key];
      if (!list) return;
      const kept = [];
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const hx = Math.abs(it.sx || 1) * 1.45 * 0.5;
        const hz = Math.abs(it.sz || 1) * 0.82 * 0.5;
        if (trim3D(it, hx, hz)) kept.push(it);
      }
      buckets[key] = kept;
    });
    const propKeys = [
      "pot", "leaf", "bladeShirt", "bladeTowel", "bladeSheet", "bladeStripe",
      "crate", "basin", "bucket", "galv", "bag", "bottle", "fold"
    ];
    propKeys.forEach(key => {
      const list = buckets[key];
      if (!list) return;
      const kept = [];
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const y = it.y == null ? 4 : it.y;
        const skip = it.hi == null ? -1 : it.hi;
        if (!solidHitAt(it.x, it.z, y, skip)) kept.push(it);
      }
      buckets[key] = kept;
    });
  })();
  function placeCage(o, it) {
    o.position.set(it.x, it.y, it.z);
    o.rotation.y = it.yaw || 0;
    o.scale.set(it.sx, it.sy, it.sz == null ? 1 : it.sz);
  }
  function placeFlat(o, it) {
    o.position.set(it.x, it.y, it.z);
    o.scale.set(it.sx, 1, it.sz);
  }
  function placePot(o, it) {
    o.position.set(it.x, it.y, it.z);
    o.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
  }

  fillInst(frontGeo, steelWire, buckets.frontSteel, placeCage);
  fillInst(sideGeo, steelWire, buckets.sideSteel, placeCage);
  fillInst.detail = true;
  fillInst(new THREE.BoxGeometry(1, 1, 1), steelBar, buckets.barSteel, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), steelBar, buckets.postSteel, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), steelTray, buckets.deckSteel, placeBox);
  fillInst.detail = false;
  fillInst(flatGeo, steelWire, buckets.roofSteel, placeFlat);
  fillInst(frontGeo, mintWire, buckets.frontMint, placeCage);
  fillInst(sideGeo, mintWire, buckets.sideMint, placeCage);
  fillInst.detail = true;
  fillInst(new THREE.BoxGeometry(1, 1, 1), mintBar, buckets.barMint, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), mintBar, buckets.postMint, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), mintTray, buckets.deckMint, placeBox);
  fillInst.detail = false;
  fillInst(flatGeo, mintWire, buckets.roofMint, placeFlat);
  fillInst(frontGeo, rustWire, buckets.frontRust, placeCage);
  fillInst(sideGeo, rustWire, buckets.sideRust, placeCage);
  fillInst.detail = true;
  fillInst(new THREE.BoxGeometry(1, 1, 1), rustBar, buckets.barRust, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), rustBar, buckets.postRust, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), rustTray, buckets.deckRust, placeBox);
  fillInst.detail = false;
  fillInst(flatGeo, rustWire, buckets.roofRust, placeFlat);
  fillInst(frontGeo, chalkWire, buckets.frontChalk, placeCage);
  fillInst(sideGeo, chalkWire, buckets.sideChalk, placeCage);
  fillInst.detail = true;
  fillInst(new THREE.BoxGeometry(1, 1, 1), chalkBar, buckets.barChalk, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), chalkBar, buckets.postChalk, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), chalkTray, buckets.deckChalk, placeBox);
  fillInst.detail = false;
  fillInst(flatGeo, chalkWire, buckets.roofChalk, placeFlat);
  function cageBoardMap(rust) {
    const S = 128;
    const c = document.createElement("canvas");
    c.width = S; c.height = S;
    const g = c.getContext("2d");
    // One tile is one sheet, 0.61 m, eight waves of 76 mm. The wave runs
    // out from the wall; the lap is the dark edge where the next sheet overlaps.
    const mid = rust ? "#6e5648" : "#8e949a";
    const valley = rust ? "#3c2a22" : "#4e545a";
    const shoulder = rust ? "#7a5c4a" : "#b0b4b8";
    const crest = rust ? "#a88468" : "#d2d6da";
    g.fillStyle = mid;
    g.fillRect(0, 0, S, S);
    const pitch = 16;
    for (let i = 0; i < S / pitch; i++) {
      const x = i * pitch;
      g.fillStyle = valley;
      g.fillRect(x, 0, 3, S);
      g.fillStyle = shoulder;
      g.fillRect(x + 3, 0, 3, S);
      g.fillRect(x + 10, 0, 3, S);
      g.fillStyle = crest;
      g.fillRect(x + 6, 0, 4, S);
    }
    g.fillStyle = rust ? "rgba(24,12,8,0.55)" : "rgba(18,20,22,0.5)";
    g.fillRect(0, 0, 2, S);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = rust ? "rgba(40,22,14,0.35)" : "rgba(28,30,32,0.28)";
      g.fillRect((i * 37) % S, (i * 23) % S, 2, 2 + (i % 3));
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }
  function cageBoardMat(rust) {
    const mat = new THREE.MeshStandardMaterial({
      map: cageBoardMap(rust), color: 0xffffff,
      roughness: rust ? 0.94 : 0.9, metalness: rust ? 0.08 : 0.12, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(mat, 0.61, 0, 0);
    __bus.attachSheetSoffit(mat);
    __bus.attachWetRoof(mat);
    return mat;
  }
  const boardGalv = cageBoardMat(false);
  const boardRust = cageBoardMat(true);
  fillInst(new THREE.BoxGeometry(1, 1, 1), boardGalv, buckets.boardGalv, placeBox);
  fillInst(new THREE.BoxGeometry(1, 1, 1), boardRust, buckets.boardRust, placeBox);
  fillInst(flatGeo, tarpMat, buckets.tarp, placeFlat);
  fillInst(frontGeo, tarpMat, buckets.flap, placeCage);

  fillInst(clothBlade, bladeShirtMat, buckets.bladeShirt, placeBox);
  fillInst(clothBlade, bladeTowelMat, buckets.bladeTowel, placeBox);
  fillInst(clothBlade, bladeSheetMat, buckets.bladeSheet, placeBox);
  fillInst(clothBlade, bladeStripeMat, buckets.bladeStripe, placeBox);
  fillInst(crateG, crateMat, buckets.crate, placeBox);
  fillInst(basinG, plasticMat, buckets.basin, placeBox);
  fillInst(bucketG, plasticMat, buckets.bucket, placeBox);
  fillInst(bucketG, galvMat, buckets.galv, placeBox);
  fillInst(bagG, plasticMat, buckets.bag, placeBox);
  fillInst(bottleG, plasticMat, buckets.bottle, placeBox);
  fillInst(foldG, clothHang, buckets.fold, placeBox);
  fillInst(lineG, lineMat, buckets.line, placeBox);
  fillInst.detail = true;
  fillInst.cageProp = true;
  fillInst(potGeo, potMat, buckets.pot, placePot);
  fillInst(leafGeo, leafMat, buckets.leaf, placePot);
  fillInst.cageProp = false;
  fillInst.detail = false;
  dressCages.openings = openings;
  dressCages.count = made;
  dressCages.sockets = sockets;
  dressCages.runs = runCount;
  dressCages.avgSpan = runCount ? spanSum / runCount : 0;
  dressCages.multi = multiWins;
  dressCages.maxDeep = maxDeep;
  dressCages.northDeep = northN ? northSum / northN : 0;
}

// Any blade that meets a cage is hung on the outside of that cage.
// Flower baskets bow past their depth; iron balconies are a flat front.
// The board clears the outer wire. The bracket still starts on the plaster.
function separateBladesFromCages() {
  const cages = { n: [], s: [], e: [], w: [] };
  const ops = dressCages.openings || [];
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i];
    if (!o.cage || !(o.deep > 0.05)) continue;
    if (cages[o.face]) cages[o.face].push(o);
  }
  const groups = new Map();
  city.children.forEach(mesh => {
    const tags = mesh.userData && mesh.userData.blades;
    if (!tags) return;
    for (let i = 0; i < tags.length; i++) {
      const tag = tags[i];
      if (!tag) continue;
      let g = groups.get(tag.id);
      if (!g) groups.set(tag.id, g = { tag, parts: [] });
      g.parts.push({ mesh, i, role: tag.role });
    }
  });
  const m = new THREE.Matrix4();
  const armPos = new THREE.Vector3();
  const armQuat = new THREE.Quaternion();
  const armScl = new THREE.Vector3();
  const touched = new Set();
  let moved = 0;
  groups.forEach(g => {
    const tag = g.tag;
    const list = cages[tag.face];
    if (!list || !list.length) return;
    let board = null;
    for (let p = 0; p < g.parts.length; p++) {
      const part = g.parts[p];
      if (part.role !== "board") continue;
      if (!board) board = part;
      part.mesh.getMatrixAt(part.i, m);
      // The painted faces are twisted a few centimetres off the board.
      // The plain box is the part that has to clear the wire.
      if (Math.abs(m.elements[2]) < 1e-4 && Math.abs(m.elements[8]) < 1e-4) {
        board = part;
        break;
      }
    }
    if (!board) return;
    board.mesh.getMatrixAt(board.i, m);
    const y = m.elements[13];
    const along = tag.face === "e" || tag.face === "w" ? m.elements[14] : m.elements[12];
    const y0 = y - tag.h * 0.5;
    const y1 = y + tag.h * 0.5 + 0.06;
    let need = 0;
    for (let k = 0; k < list.length; k++) {
      const o = list[k];
      if (Math.abs(o.wall - tag.wall) > 0.75) continue;
      const a0 = o.span0 == null ? o.along - o.w * 0.5 : o.span0;
      const a1 = o.span1 == null ? o.along + o.w * 0.5 : o.span1;
      if (along < a0 - 0.22 || along > a1 + 0.22) continue;
      const rise = o.rise > 0 ? o.rise : 1.16;
      const c0 = o.y - rise * 0.5;
      const c1 = o.y + rise * 0.62;
      if (y1 <= c0 - 0.02 || y0 >= c1 + 0.02) continue;
      // Clear the front grid. Cage cloth hangs inside the wire, so a sign
      // only has to miss the mesh.
      let outer = (o.shell || 0) + o.deep + 0.05 + (o.board ? 0.1 : 0);
      const bow = o.bows;
      if (bow) {
        for (let b = 0; b < bow.length; b++) {
          const panel = bow[b];
          if (Math.abs(along - panel.along) > panel.half) continue;
          const swung = (o.shell || 0) + panel.out + 0.05;
          if (swung > outer) outer = swung;
        }
      }
      if (outer > need) need = outer;
    }
    if (need <= 0.02) return;
    for (let p = 0; p < g.parts.length; p++) {
      const part = g.parts[p];
      part.mesh.getMatrixAt(part.i, m);
      if (part.role === "arm") {
        // The board steps out past the cage. The bracket stays on the plaster
        // and grows to meet it, instead of leaving a gap of bare air.
        m.decompose(armPos, armQuat, armScl);
        const sign = armScl.x < 0 ? -1 : 1;
        armScl.x = sign * (Math.abs(armScl.x) + need);
        if (tag.face === "n") armPos.z -= need * 0.5;
        else if (tag.face === "s") armPos.z += need * 0.5;
        else if (tag.face === "w") armPos.x -= need * 0.5;
        else armPos.x += need * 0.5;
        m.compose(armPos, armQuat, armScl);
      } else {
        const el = m.elements;
        if (tag.face === "n") el[14] -= need;
        else if (tag.face === "s") el[14] += need;
        else if (tag.face === "w") el[12] -= need;
        else el[12] += need;
      }
      part.mesh.setMatrixAt(part.i, m);
      touched.add(part.mesh);
    }
    moved++;
  });
  touched.forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; });
  clutterStats.cageSigns = moved;
}

function winRoomHash(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function placeOpening(o, it) {
  o.position.set(it.x, it.y, it.z);
  o.rotation.y = it.yaw;
  o.scale.set(it.sx, it.sy, 1);
}

// Day glass was one polished teal pane. A filmed window keeps the sill silt,
// the rain streaks and the corner soot, and only a wiped patch still shines.
function agedPaneMaps(seed) {
  const W = 160, H = 256;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const rng = mulberry32((0x51c3a7 + seed * 0x9e3779b1) >>> 0);
  const bases = [
    [78, 84, 78], [62, 66, 60], [48, 50, 46],
    [92, 86, 74], [44, 48, 46], [70, 66, 56]
  ];
  const base = bases[seed % 6];
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, W, H);
  // The upper pane catches the sky and the wall opposite. Without it the
  // opening is a hole, not glass.
  const sky = g.createLinearGradient(0, 0, 0, H * 0.46);
  sky.addColorStop(0, "rgba(176, 192, 198, 0.62)");
  sky.addColorStop(0.42, "rgba(96, 110, 116, 0.22)");
  sky.addColorStop(1, "rgba(40, 48, 52, 0)");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H * 0.46);
  if (seed % 3 === 1) {
    const cloth = 198 + (rng() * 28 | 0);
    g.fillStyle = `rgba(${cloth},${cloth - 6},${cloth - 22},${0.72 + rng() * 0.2})`;
    const cx = 18 + rng() * 28;
    const cw = 70 + rng() * 46;
    g.fillRect(cx, 28, cw, H * (0.55 + rng() * 0.22));
    g.fillStyle = "rgba(36,28,18,0.55)";
    g.fillRect(cx, 28, 4, H * 0.62);
    g.fillRect(cx + cw - 4, 28, 4, H * 0.62);
  } else if (seed % 5 === 2) {
    g.fillStyle = "rgba(168, 160, 142, 0.55)";
    g.fillRect(22, 40, W - 44, H * 0.48);
    g.fillStyle = "rgba(40, 32, 22, 0.45)";
    for (let col = 0; col < 5; col++) {
      const x = 30 + col * 22;
      for (let row = 0; row < 14; row++) g.fillRect(x, 52 + row * 8, 14, 2);
    }
  }
  for (let i = 0; i < 22; i++) {
    const k = 0.28 + rng() * 0.5;
    const x = rng() * W, y = rng() * H, rad = 18 + rng() * 56;
    const grd = g.createRadialGradient(x, y, 4, x, y, rad);
    const col = base.map(v => Math.min(255, (v * k) | 0));
    grd.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.55 + rng() * 0.4})`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  [[0, 0], [W, 0], [0, H], [W, H]].forEach(p => {
    const rad = 48 + rng() * 72;
    const grd = g.createRadialGradient(p[0], p[1], 4, p[0], p[1], rad);
    grd.addColorStop(0, `rgba(14,11,8,${0.74 + rng() * 0.12})`);
    grd.addColorStop(0.55, "rgba(22,18,12,0.45)");
    grd.addColorStop(1, "rgba(14,11,8,0)");
    g.fillStyle = grd;
    g.fillRect(p[0] - rad, p[1] - rad, rad * 2, rad * 2);
  });
  g.fillStyle = "rgba(16,12,8,0.7)";
  g.fillRect(0, 0, W, 26);
  g.fillRect(0, 0, 12, H);
  g.fillRect(W - 12, 0, 12, H);
  const silt = g.createLinearGradient(0, H * 0.36, 0, H);
  silt.addColorStop(0, "rgba(0,0,0,0)");
  silt.addColorStop(0.4, `rgba(${36 + (rng() * 18 | 0)},${30 + (rng() * 12 | 0)},16,0.5)`);
  silt.addColorStop(1, "rgba(10,8,6,0.72)");
  g.fillStyle = silt;
  g.fillRect(0, H * 0.34, W, H * 0.66);
  g.fillStyle = `rgba(28,58,26,${0.35 + rng() * 0.4})`;
  for (let i = 0; i < 8; i++) {
    g.beginPath();
    g.ellipse(rng() * W, H * (0.72 + rng() * 0.26), 10 + rng() * 28, 8 + rng() * 16, rng() * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  const drips = 10 + (rng() * 7 | 0);
  for (let i = 0; i < drips; i++) {
    const x = 6 + rng() * (W - 16);
    const w = 5 + rng() * 10;
    const len = H * (0.34 + rng() * 0.62);
    const grd = g.createLinearGradient(x, 0, x, len);
    grd.addColorStop(0, "rgba(18,14,10,0.92)");
    grd.addColorStop(0.62, "rgba(42,32,20,0.72)");
    grd.addColorStop(1, "rgba(42,32,20,0)");
    g.fillStyle = grd;
    g.fillRect(x, 0, w, len);
    g.beginPath();
    g.ellipse(x + w * 0.5, len, w * 0.65, w * 1.3, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 4; i++) {
    g.strokeStyle = "rgba(28,22,14,0.55)";
    g.lineWidth = 2 + rng() * 3;
    g.beginPath();
    const y = 24 + rng() * H * 0.7;
    g.moveTo(0, y);
    g.lineTo(W, y + (rng() - 0.5) * 16);
    g.stroke();
  }
  const x = 28 + rng() * 60, y = 40 + rng() * 48, rad = 12 + rng() * 16;
  const wipe = g.createRadialGradient(x, y, 2, x, y, rad);
  wipe.addColorStop(0, "rgba(196,190,168,0.28)");
  wipe.addColorStop(1, "rgba(196,190,168,0)");
  g.fillStyle = wipe;
  g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  for (let i = 0; i < 160; i++) {
    const v = rng() < 0.6 ? 20 : 210;
    g.fillStyle = `rgba(${v},${v - 8},${v - 16},${0.35 + rng() * 0.5})`;
    g.fillRect(rng() * W, rng() * H, 2 + rng() * 3, 2 + rng() * 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.encoding = THREE.sRGBEncoding;
  map.generateMipmaps = renderer.capabilities.isWebGL2;
  map.minFilter = renderer.capabilities.isWebGL2 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  return { map, rough: null };
}

function cityLit() {
  return __bus.lightAmount() > 0.16;
}

// Row shear can slide one piece of a pile off the piece under it. The orphan
// then hangs over the wet floor. A box stays when it meets a slab, the earth,
// or another box that does.
function cullFloatingGoods() {
  city.updateMatrixWorld(true);
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const goods = [];
  const floors = [];
  city.traverse(obj => {
    if (!obj.visible || !obj.geometry) return;
    const geo = obj.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const isGoods = !!(obj.isInstancedMesh && obj.userData && obj.userData.goods);
    const isFloor = obj.isMesh && !obj.isInstancedMesh;
    if (!isGoods && !isFloor) return;
    const n = obj.isInstancedMesh ? obj.count : 1;
    for (let i = 0; i < n; i++) {
      if (obj.isInstancedMesh) obj.getMatrixAt(i, m);
      else m.copy(obj.matrix);
      m.premultiply(obj.matrixWorld);
      m.decompose(pos, quat, scl);
      const sy = Math.abs(scl.y);
      const dx = Math.abs((bb.max.x - bb.min.x) * scl.x);
      const dy = Math.abs((bb.max.y - bb.min.y) * sy);
      const dz = Math.abs((bb.max.z - bb.min.z) * scl.z);
      const bot = pos.y + bb.min.y * sy;
      const top = pos.y + bb.max.y * sy;
      if (isGoods) {
        const dims = [dx, dy, dz].sort((a, b) => a - b);
        const boxy = dy >= 0.1 && dims[2] <= 0.9 && dims[2] >= 0.12 && dims[0] >= dims[2] * 0.45 && bot > 0.2 && bot < 1.35;
        goods.push({ mesh: obj, i, x: pos.x, z: pos.z, dx, dy, dz, bot, top, boxy });
      } else if (dy < 0.12 && dx > 0.35 && dz > 0.35 && top < 1.6 && top > -0.05) {
        floors.push({ x: pos.x, z: pos.z, dx, dz, top });
      }
    }
  });
  function slabAt(x, z) {
    let y = 0;
    for (let i = 0; i < floors.length; i++) {
      const f = floors[i];
      if (Math.abs(f.x - x) > f.dx * 0.5 + 0.02) continue;
      if (Math.abs(f.z - z) > f.dz * 0.5 + 0.02) continue;
      if (f.top > y) y = f.top;
    }
    return y;
  }
  const grounded = new Array(goods.length).fill(false);
  let grew = true;
  while (grew) {
    grew = false;
    for (let i = 0; i < goods.length; i++) {
      if (grounded[i]) continue;
      const b = goods[i];
      if (b.bot - slabAt(b.x, b.z) < 0.12) {
        grounded[i] = true;
        grew = true;
        continue;
      }
      if (!b.boxy) continue;
      for (let j = 0; j < goods.length; j++) {
        if (!grounded[j] || i === j) continue;
        const o = goods[j];
        if (o.top < b.bot - 0.08 || o.top > b.bot + 0.04) continue;
        const hx = Math.max(0.06, Math.min(b.dx, o.dx) * 0.35);
        const hz = Math.max(0.06, Math.min(b.dz, o.dz) * 0.35);
        if (Math.abs(o.x - b.x) > hx || Math.abs(o.z - b.z) > hz) continue;
        grounded[i] = true;
        grew = true;
        break;
      }
    }
  }
  const drop = new Map();
  let removed = 0;
  const culledPts = [];
  for (let i = 0; i < goods.length; i++) {
    if (grounded[i] || !goods[i].boxy) continue;
    const g = goods[i];
    let set = drop.get(g.mesh);
    if (!set) drop.set(g.mesh, set = new Set());
    set.add(g.i);
    culledPts.push(g);
    removed++;
  }
  if (culledPts.length && __bus.clutterSolids.length) {
    let pruned = 0;
    for (let i = __bus.clutterSolids.length - 1; i >= 0; i--) {
      const c = __bus.clutterSolids[i];
      if (c.dayOnly) continue;
      const cx = c.wcx != null ? c.wcx : (c.wx + c.wx2) * 0.5;
      const cz = c.cz != null ? c.cz : (c.z + c.z2) * 0.5;
      for (let k = 0; k < culledPts.length; k++) {
        if (Math.hypot(cx - culledPts[k].x, cz - culledPts[k].z) < 0.24) {
          __bus.clutterSolids.splice(i, 1);
          pruned++;
          break;
        }
      }
    }
    if (pruned > 0) __bus.bakeWalk();
  }
  drop.forEach((set, mesh) => {
    const kept = [];
    for (let i = 0; i < mesh.count; i++) if (!set.has(i)) kept.push(i);
    const src = new THREE.Matrix4();
    const mats = [];
    for (let i = 0; i < kept.length; i++) {
      mesh.getMatrixAt(kept[i], src);
      mats.push(src.clone());
    }
    for (let i = 0; i < mats.length; i++) mesh.setMatrixAt(i, mats[i]);
    mesh.count = mats.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.userData.pipeAz) {
      const prev = mesh.userData.pipeAz;
      const next = new Float32Array(mats.length);
      for (let i = 0; i < mats.length; i++) next[i] = prev[kept[i]];
      mesh.userData.pipeAz = next;
    }
    if (mesh.instanceColor) {
      const prev = mesh.instanceColor.array;
      const next = new Float32Array(mats.length * 3);
      for (let i = 0; i < mats.length; i++) {
        next[i * 3] = prev[kept[i] * 3];
        next[i * 3 + 1] = prev[kept[i] * 3 + 1];
        next[i * 3 + 2] = prev[kept[i] * 3 + 2];
      }
      mesh.instanceColor = new THREE.InstancedBufferAttribute(next, 3);
    }
    if (!mats.length) mesh.visible = false;
  });
}

function clipPavement() {
  // A slab is poured a little under the wall beside it. That overlap is one
  // edge. Cutting both axes used to delete the whole bay of an east–west lane.
  const k = SHEAR_K;
  const blocks = __bus.massAnchors.map(a => ({
    x0: a.x + k * a.az, x1: a.x2 + k * a.az, z0: a.z, z1: a.z2
  }));
  city.updateMatrixWorld(true);
  city.children.forEach(mesh => {
    if (!mesh.isMesh || !mesh.visible || !mesh.userData || mesh.userData.street !== 1) return;
    const p = mesh.geometry && mesh.geometry.parameters;
    if (!p || typeof p.width !== "number" || typeof p.depth !== "number") return;
    if (p.height > 0.035 || p.height < 0.012) return;
    const e = mesh.matrixWorld.elements;
    const wx = e[12], wz = e[14];
    let x0 = wx - p.width / 2, x1 = wx + p.width / 2;
    let z0 = wz - p.depth / 2, z1 = wz + p.depth / 2;
    let bury = false;
    blocks.forEach(b => {
      const ox = Math.min(x1, b.x1) - Math.max(x0, b.x0);
      const oz = Math.min(z1, b.z1) - Math.max(z0, b.z0);
      if (ox <= 0.08 || oz <= 0.08) return;
      const inX = wx > b.x0 && wx < b.x1;
      const inZ = wz > b.z0 && wz < b.z1;
      if (inX && inZ) { bury = true; return; }
      if (inX) {
        if (wz <= b.z0) z1 = Math.min(z1, b.z0 - 0.02);
        else z0 = Math.max(z0, b.z1 + 0.02);
      } else if (inZ) {
        if (wx <= b.x0) x1 = Math.min(x1, b.x0 - 0.02);
        else x0 = Math.max(x0, b.x1 + 0.02);
      } else if (ox < oz) {
        if (wx <= b.x0) x1 = Math.min(x1, b.x0 - 0.02);
        else x0 = Math.max(x0, b.x1 + 0.02);
      } else if (wz <= b.z0) z1 = Math.min(z1, b.z0 - 0.02);
      else z0 = Math.max(z0, b.z1 + 0.02);
    });
    if (bury || x1 - x0 < 0.18 || z1 - z0 < 0.18) {
      mesh.visible = false;
      return;
    }
    if (Math.abs(x1 - x0 - p.width) < 0.04 && Math.abs(z1 - z0 - p.depth) < 0.04) return;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BoxGeometry(x1 - x0, p.height, z1 - z0);
    const nx = (x0 + x1) / 2, nz = (z0 + z1) / 2;
    mesh.position.set(nx - k * nz, mesh.position.y, nz);
    mesh.userData.squareZ = nz;
    mesh.matrixAutoUpdate = true;
    applySquare(mesh, true);
  });
  // Close cracks between neighbouring slabs. Measured after the shear, so a
  // lane that is straight on the ground is not split by the plan offset.
  city.updateMatrixWorld(true);
  const wellZ = 74.25;
  const wellBox = {
    x0: 57.75 - 0.8 + k * wellZ, x1: 57.75 + 0.8 + k * wellZ,
    z0: wellZ - 0.8, z1: wellZ + 0.8
  };
  function gapBlocked(x0, x1, z0, z1) {
    const hit = b => {
      const ox = Math.min(x1, b.x1) - Math.max(x0, b.x0);
      const oz = Math.min(z1, b.z1) - Math.max(z0, b.z0);
      return ox > 0.22 && oz > 0.22;
    };
    if (hit(wellBox)) return true;
    for (let n = 0; n < blocks.length; n++) if (hit(blocks[n])) return true;
    return false;
  }
  const pieces = [];
  city.children.forEach(mesh => {
    if (!mesh.isMesh || !mesh.visible || !mesh.userData || !mesh.userData.pave) return;
    const p = mesh.geometry.parameters;
    if (!p) return;
    const e = mesh.matrixWorld.elements;
    const wx = e[12], wz = e[14];
    pieces.push({
      mesh,
      x0: wx - p.width / 2, x1: wx + p.width / 2,
      z0: wz - p.depth / 2, z1: wz + p.depth / 2
    });
  });
  const grow = new Map();
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i], b = pieces[j];
      const xOverlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const zOverlap = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
      let axis = "";
      if (xOverlap > 0.18 && zOverlap < 0 && -zOverlap < 2.6) axis = "z";
      else if (zOverlap > 0.18 && xOverlap < 0 && -xOverlap < 2.6) axis = "x";
      if (!axis) continue;
      if (axis === "z") {
        const top = a.z1 <= b.z0 ? a : b;
        const bot = top === a ? b : a;
        const gx0 = Math.max(a.x0, b.x0), gx1 = Math.min(a.x1, b.x1);
        if (gapBlocked(gx0, gx1, top.z1 - 0.02, bot.z0 + 0.02)) continue;
        const ga = grow.get(a.mesh) || (grow.set(a.mesh, { x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1 }), grow.get(a.mesh));
        const gb = grow.get(b.mesh) || (grow.set(b.mesh, { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }), grow.get(b.mesh));
        const gt = top === a ? ga : gb;
        const gbot = top === a ? gb : ga;
        gt.z1 = Math.max(gt.z1, bot.z0 + 0.06);
        gbot.z0 = Math.min(gbot.z0, top.z1 - 0.06);
      } else {
        const left = a.x1 <= b.x0 ? a : b;
        const right = left === a ? b : a;
        const gz0 = Math.max(a.z0, b.z0), gz1 = Math.min(a.z1, b.z1);
        if (gapBlocked(left.x1 - 0.02, right.x0 + 0.02, gz0, gz1)) continue;
        const ga = grow.get(a.mesh) || (grow.set(a.mesh, { x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1 }), grow.get(a.mesh));
        const gb = grow.get(b.mesh) || (grow.set(b.mesh, { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }), grow.get(b.mesh));
        const gl = left === a ? ga : gb;
        const gr = left === a ? gb : ga;
        gl.x1 = Math.max(gl.x1, right.x0 + 0.06);
        gr.x0 = Math.min(gr.x0, left.x1 - 0.06);
      }
    }
  }
  grow.forEach((g, mesh) => {
    const w = g.x1 - g.x0, d = g.z1 - g.z0;
    const p = mesh.geometry.parameters;
    if (!p || w < 0.2 || d < 0.2) return;
    if (Math.abs(w - p.width) < 0.03 && Math.abs(d - p.depth) < 0.03) return;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BoxGeometry(w, p.height, d);
    const nx = (g.x0 + g.x1) / 2, nz = (g.z0 + g.z1) / 2;
    mesh.position.set(nx - k * nz, mesh.position.y, nz);
    mesh.userData.squareZ = nz;
    mesh.matrixAutoUpdate = true;
    applySquare(mesh, true);
  });
  // One pour across every slab. UVs are in plan metres, so a cut does not restart the concrete.
  city.children.forEach(mesh => {
    if (!mesh.isMesh || !mesh.visible || !mesh.userData || !mesh.userData.pave) return;
    const geo = mesh.geometry;
    const pos = geo && geo.attributes.position;
    const uv = geo && geo.attributes.uv;
    if (!pos || !uv) return;
    const x = mesh.position.x, z = mesh.position.z;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (x + pos.getX(i)) / 3.6, (z + pos.getZ(i)) / 3.6);
    uv.needsUpdate = true;
  });
}

function squareMovers() {
  if (Math.abs(SHEAR_K) < 1e-6) return;
  for (let i = 0; i < laundry.length; i++) applySquare(laundry[i], false);
}

    this.context.expose({
      addMass: { get: () => addMass, enumerable: true, configurable: true },
      dressRoof: { get: () => dressRoof, enumerable: true, configurable: true },
      buildRoof: { get: () => buildRoof, enumerable: true, configurable: true },
      dressAlleys: { get: () => dressAlleys, enumerable: true, configurable: true },
      placeFootprint: { get: () => placeFootprint, enumerable: true, configurable: true },
      zoneAt: { get: () => zoneAt, enumerable: true, configurable: true },
      zoneMeta: { get: () => zoneMeta, enumerable: true, configurable: true },
      paintLabel: { get: () => paintLabel, enumerable: true, configurable: true },
      cityLit: { get: () => cityLit, enumerable: true, configurable: true },
      cullFloatingGoods: { get: () => cullFloatingGoods, enumerable: true, configurable: true },
      clipPavement: { get: () => clipPavement, enumerable: true, configurable: true },
      separateInstColorMaterials: { get: () => separateInstColorMaterials, enumerable: true, configurable: true },
      ground: { get: () => ground, set: (v) => { ground = v; }, enumerable: true, configurable: true },
      capGroup: { get: () => capGroup, set: (v) => { capGroup = v; }, enumerable: true, configurable: true },
      labelGroup: { get: () => labelGroup, set: (v) => { labelGroup = v; }, enumerable: true, configurable: true },
      labelSprites: { get: () => labelSprites, set: (v) => { labelSprites = v; }, enumerable: true, configurable: true },
      widthGroup: { get: () => widthGroup, set: (v) => { widthGroup = v; }, enumerable: true, configurable: true },
      city: { get: () => city, set: (v) => { city = v; }, enumerable: true, configurable: true },
      pickables: { get: () => pickables, set: (v) => { pickables = v; }, enumerable: true, configurable: true },
      massCount: { get: () => massCount, set: (v) => { massCount = v; }, enumerable: true, configurable: true },
      VOIDS: { get: () => VOIDS, set: (v) => { VOIDS = v; }, enumerable: true, configurable: true },
      MAINS: { get: () => MAINS, set: (v) => { MAINS = v; }, enumerable: true, configurable: true },
      ZONES: { get: () => ZONES, set: (v) => { ZONES = v; }, enumerable: true, configurable: true },
      lamps: { get: () => lamps, set: (v) => { lamps = v; }, enumerable: true, configurable: true },
      streetLamps: { get: () => streetLamps, set: (v) => { streetLamps = v; }, enumerable: true, configurable: true },
      laundry: { get: () => laundry, set: (v) => { laundry = v; }, enumerable: true, configurable: true },
      windows: { get: () => windows, set: (v) => { windows = v; }, enumerable: true, configurable: true },
      streetAz: { get: () => streetAz, enumerable: true, configurable: true },
      squareMatrix: { get: () => squareMatrix, enumerable: true, configurable: true },
      applySquare: { get: () => applySquare, enumerable: true, configurable: true },
      lotRoll: { get: () => lotRoll, enumerable: true, configurable: true },
      entranceClearance: { get: () => entranceClearance, enumerable: true, configurable: true },
      noteOpenEntrance: { get: () => noteOpenEntrance, enumerable: true, configurable: true },
      TEMPLE_X: { get: () => TEMPLE_X, set: (v) => { TEMPLE_X = v; }, enumerable: true, configurable: true },
      TEMPLE_Z: { get: () => TEMPLE_Z, set: (v) => { TEMPLE_Z = v; }, enumerable: true, configurable: true },
      TEMPLE_W: { get: () => TEMPLE_W, set: (v) => { TEMPLE_W = v; }, enumerable: true, configurable: true },
      TEMPLE_D: { get: () => TEMPLE_D, set: (v) => { TEMPLE_D = v; }, enumerable: true, configurable: true },
      shopZone: { get: () => shopZone, enumerable: true, configurable: true },
      mergeGeos: { get: () => mergeGeos, enumerable: true, configurable: true },
      blockQuad: { get: () => blockQuad, enumerable: true, configurable: true },
      instColorVariantSet: { get: () => instColorVariantSet, set: (v) => { instColorVariantSet = v; }, enumerable: true, configurable: true },
      fillInst: { get: () => fillInst, enumerable: true, configurable: true },
      placeBox: { get: () => placeBox, enumerable: true, configurable: true },
      tagKit: { get: () => tagKit, enumerable: true, configurable: true },
      cityContains: { get: () => cityContains, enumerable: true, configurable: true },
      inTempleCourt: { get: () => inTempleCourt, enumerable: true, configurable: true },
      outerSignLights: { get: () => outerSignLights, set: (v) => { outerSignLights = v; }, enumerable: true, configurable: true },
      YAMEN_AZ: { get: () => YAMEN_AZ, set: (v) => { YAMEN_AZ = v; }, enumerable: true, configurable: true },
      lampBulbs: { get: () => lampBulbs, set: (v) => { lampBulbs = v; }, enumerable: true, configurable: true },
      mountFitting: { get: () => mountFitting, enumerable: true, configurable: true },
      hemi: { get: () => hemi, set: (v) => { hemi = v; }, enumerable: true, configurable: true },
      dressCages: { get: () => dressCages, enumerable: true, configurable: true },
      WIN_LIGHT_CELL: { get: () => WIN_LIGHT_CELL, set: (v) => { WIN_LIGHT_CELL = v; }, enumerable: true, configurable: true },
      winLightGrid: { get: () => winLightGrid, set: (v) => { winLightGrid = v; }, enumerable: true, configurable: true },
      squareMovers: { get: () => squareMovers, enumerable: true, configurable: true }
    });
    this._api = {
      addMass,
      dressRoof,
      buildRoof,
      dressAlleys,
      placeFootprint,
      zoneAt,
      zoneMeta,
      paintLabel,
      cityLit,
      cullFloatingGoods,
      clipPavement,
      separateInstColorMaterials
    };
    Object.defineProperties(this, {
      ground: { get: () => ground, set: (v) => { ground = v; }, enumerable: true, configurable: true },
      capGroup: { get: () => capGroup, set: (v) => { capGroup = v; }, enumerable: true, configurable: true },
      labelGroup: { get: () => labelGroup, set: (v) => { labelGroup = v; }, enumerable: true, configurable: true },
      labelSprites: { get: () => labelSprites, set: (v) => { labelSprites = v; }, enumerable: true, configurable: true },
      widthGroup: { get: () => widthGroup, set: (v) => { widthGroup = v; }, enumerable: true, configurable: true },
      city: { get: () => city, set: (v) => { city = v; }, enumerable: true, configurable: true },
      pickables: { get: () => pickables, set: (v) => { pickables = v; }, enumerable: true, configurable: true },
      massCount: { get: () => massCount, set: (v) => { massCount = v; }, enumerable: true, configurable: true },
      VOIDS: { get: () => VOIDS, set: (v) => { VOIDS = v; }, enumerable: true, configurable: true },
      MAINS: { get: () => MAINS, set: (v) => { MAINS = v; }, enumerable: true, configurable: true },
      ZONES: { get: () => ZONES, set: (v) => { ZONES = v; }, enumerable: true, configurable: true },
      lamps: { get: () => lamps, set: (v) => { lamps = v; }, enumerable: true, configurable: true },
      streetLamps: { get: () => streetLamps, set: (v) => { streetLamps = v; }, enumerable: true, configurable: true },
      laundry: { get: () => laundry, set: (v) => { laundry = v; }, enumerable: true, configurable: true },
      windows: { get: () => windows, set: (v) => { windows = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
// The floor under the city. Past the walls it feathers out, so the sheet
// has no hard edge against the sky. The mesh is wider than that feather.
GROUND_W = 400, GROUND_D = 260;
earthMap = __bus.wornFloorTexture("earth");
earthMap.repeat.set(GROUND_W / 11.8, GROUND_D / 12);
earthMap.updateMatrix();
ground = new THREE.Mesh(
  groundGeometry(GROUND_W, GROUND_D),
  new THREE.MeshStandardMaterial({
    map: earthMap, color: 0xffffff, roughness: 1, metalness: 0
  })
);
ground.rotation.x = -Math.PI / 2;
// Street level, centred on the lot, wide enough that the tenements and the
// ridge stand on it. The fog waits, or the near floor washes out to the sky
// and the city looks as if it is standing on nothing.
ground.position.set(100, 0, 60);
ground.material.transparent = true;
ground.material.depthWrite = true;
// The ground already carries its own wet film. Skip the body-light grade
// so the same uniforms are not declared twice.
ground.material.userData.wetFloor = 1;
      },
      // Stage 1
      () => {
ground.material.onBeforeCompile = shader => {
  shader.uniforms.uWet = __bus.uWet;
  shader.uniforms.uWetCol = __bus.uWetCol;
  shader.uniforms.uWetTime = __bus.uWetTime;
  shader.uniforms.uWetNight = __bus.uWetNight;
  shader.uniforms.uWetRefl = __bus.uWetRefl;
  shader.uniforms.uWetRes = __bus.uWetRes;
  shader.uniforms.uWetReflOn = __bus.uWetReflOn;
  shader.uniforms.uWetMatrix = __bus.uWetMatrix;
  __bus.bindFx(shader);
  shader.vertexShader = "varying vec2 vGroundWorld;\nvarying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
    "#include <project_vertex>",
    "vGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xz;\n" + __bus.WET_VERT + "\n#include <project_vertex>"
  );
  shader.fragmentShader = "varying vec2 vGroundWorld;\n" + __bus.WET_DECL + shader.fragmentShader
    .replace("#include <normal_fragment_maps>", "if (vGroundWorld.x > -51.5 && vGroundWorld.x < " + (SITE_W + 51.5).toFixed(1) + " && vGroundWorld.y > -15.7 && vGroundWorld.y < -3.45) discard;\n#include <normal_fragment_maps>\n" + __bus.wetSurfaceChunk("vGroundWorld"))
    .replace("#include <fog_fragment>", [
    __bus.WET_GLINT,
    "float xEdge = " + SHEAR_K.toFixed(6) + " * gw.y;",
    "float outX = max(max(xEdge - gw.x, gw.x - (xEdge + " + SITE_W.toFixed(1) + ")), 0.0);",
    "float outZ = max(max(-gw.y, gw.y - " + SITE_D.toFixed(1) + "), 0.0);",
    "float outside = length(vec2(outX, outZ));",
    "float wobble = sin(gw.x * 0.085) * 2.4 + sin(gw.y * 0.07 + gw.x * 0.04) * 1.8;",
    "float edgeT = smoothstep(8.0, 52.0, outside + wobble);",
    "edgeT = edgeT * edgeT * (3.0 - 2.0 * edgeT);",
    "gl_FragColor.rgb *= mix(mix(1.0, 1.7, clamp(uWet, 0.0, 1.0)), 1.0, lotKeep);",
    "gl_FragColor.a *= 1.0 - edgeT;",
    "#ifdef USE_FOG",
    "  float fogFactor = smoothstep(fogNear * 2.4, fogFar, fogDepth);",
    "  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);",
    "#endif"
  ].join("\n"));
};
ground.material.customProgramCacheKey = function () { return "groundWet"; };
      },
      // Stage 2
      () => {
ground.receiveShadow = true;
ground.renderOrder = -1;
scene.add(ground);

capGroup = new THREE.Group();
capGroup.visible = false;
capGroup.userData.keepShear = true;
scene.add(capGroup);
capSlab = new THREE.Mesh(
  new THREE.PlaneGeometry(SITE_W + 24, SITE_D + 20),
  new THREE.MeshBasicMaterial({
    map: __bus.capGridTexture(),
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false
  })
);
capSlab.rotation.x = -Math.PI / 2;
capSlab.position.set(SITE_W / 2, CAP_Y, SITE_D / 2);
capGroup.add(capSlab);

capEdge = new THREE.MeshStandardMaterial({ color: 0xb07058, roughness: 0.45, metalness: 0.2, emissive: 0x3a2018, emissiveIntensity: 0.35 });
halfW = (SITE_W + 24) / 2, halfD = (SITE_D + 20) / 2;
[
  [SITE_W + 24, 0.18, 0.18, SITE_W / 2, SITE_D / 2 + halfD],
  [SITE_W + 24, 0.18, 0.18, SITE_W / 2, SITE_D / 2 - halfD],
  [0.18, 0.18, SITE_D + 20, SITE_W / 2 + halfW, SITE_D / 2],
  [0.18, 0.18, SITE_D + 20, SITE_W / 2 - halfW, SITE_D / 2]
].forEach(([w, h, d, x, z]) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), capEdge);
  bar.position.set(x, CAP_Y, z);
  capGroup.add(bar);
});
postMat = new THREE.MeshStandardMaterial({ color: 0x7d9aa3, roughness: 0.4, metalness: 0.35 });
[[-2, -2], [SITE_W + 2, -2], [-2, SITE_D + 2], [SITE_W + 2, SITE_D + 2]].forEach(([x, z]) => {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, CAP_Y, 0.45), postMat);
  post.position.set(x, CAP_Y / 2, z);
  capGroup.add(post);
  const tick = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.08), capEdge);
  for (let f = 1; f <= MAX_F; f++) {
    const mark = tick.clone();
    mark.position.set(x + 0.7, f * FLOOR_H, z);
    capGroup.add(mark);
  }
});

labelGroup = new THREE.Group();
labelGroup.userData.keepShear = true;
scene.add(labelGroup);
labelSprites = [];
label("labCap", SITE_W / 2, CAP_Y + 3.2, SITE_D / 2);
capGroup.add(labelSprites[labelSprites.length - 1]);

widthGroup = new THREE.Group();
widthGroup.visible = false;
widthGroup.userData.keepShear = true;
scene.add(widthGroup);
widthMat = new THREE.MeshBasicMaterial({
  map: __bus.widthGridTexture(),
  transparent: true,
  opacity: 0.42,
  side: THREE.DoubleSide,
  depthWrite: false
});
[0, SITE_W].forEach((x) => {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(SITE_D, ROOF_H), widthMat);
  wall.rotation.y = Math.PI / 2;
  wall.position.set(x, ROOF_H / 2, SITE_D / 2);
  widthGroup.add(wall);
  const stile = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, ROOF_H, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xa66a54, roughness: 0.45, metalness: 0.25, emissive: 0x3a2018, emissiveIntensity: 0.25 })
  );
  stile.position.set(x, ROOF_H / 2, -1);
  widthGroup.add(stile);
  const stile2 = stile.clone();
  stile2.position.set(x, ROOF_H / 2, SITE_D + 1);
  widthGroup.add(stile2);
});
beam = new THREE.Mesh(
  new THREE.BoxGeometry(SITE_W, 0.28, 0.28),
  new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.4, metalness: 0.2, emissive: 0x2a241c, emissiveIntensity: 0.2 })
);
beam.position.set(SITE_W / 2, 0.7, -4);
widthGroup.add(beam);
for (let m = 0; m <= SITE_W; m += 10) {
  const tick = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, m % 50 === 0 ? 1.6 : 0.7, 0.12),
    new THREE.MeshStandardMaterial({ color: m % 50 === 0 ? 0xb07058 : 0x7d9aa3, roughness: 0.5 })
  );
  tick.position.set(m, 0.7, -4);
  widthGroup.add(tick);
}
label("labWestEdge", 0, 6, -8);
label("labWidth", SITE_W / 2, 5, -8);
label("labEastEdge", SITE_W, 6, -8);
labelSprites.slice(-3).forEach(s => widthGroup.add(s));
      },
      // Stage 3
      () => {

city = new THREE.Group();
scene.add(city);
pickables = [];

massCount = 0;
      },
      // Stage 4
      () => {
// Gates already standing, so the next tenement does not set its door against them.
entranceTaken = [];
// Parcels and street voids traced from the Kai Fong welfare-association sheet.
// The compound is that sheet's plate. 青年中心 is the full-width bar on the
// north. 義學大樓 is the long west block and stops where the yamen gate
// begins. 老人中心 is the east block, sharing that party wall, with two
// light wells in its northern half and a notch at the south-west for the
// gate. The gate opens south onto the street. 天后廟 is not the north-wall
// parcel: that row is the tenements (華達樓 and its neighbours). The hall
// is the lot on the north side of 天后廟街, door to the south, with 桂成樓
// to the west and 桂盛樓, then 光明街, still to the east.
TEMPLE_X = 123.92, TEMPLE_Z = 19.68, TEMPLE_W = 4.92, TEMPLE_D = 5.74;
court = { x: 82, z: 39.02, x2: 123.22, z2: 84.58, court: true };
FOOT_LOTS = [
  [18.00,0.00,6.99,7.50],[25.25,0.00,6.99,7.50],[32.50,0.00,6.99,7.50],[39.76,0.00,6.99,7.50],
  [47.01,0.00,6.99,7.50],[121.63,0.00,8.87,6.00],[172.50,0.00,8.12,5.12],[172.50,5.38,8.12,5.12],
  [180.88,0.00,8.12,5.12],[180.88,5.38,8.12,5.12],[192.00,0.00,8.87,7.50],[201.13,0.00,8.87,7.50],
  [0.00,1.50,5.12,4.50],[5.38,1.50,5.12,4.50],[54.00,1.50,5.87,5.12],[54.00,6.88,5.87,5.12],
  [60.13,1.50,5.87,5.12],[60.13,6.88,5.87,5.12],[132.00,1.50,6.69,4.50],[138.95,1.50,6.69,4.50],
  [145.90,1.50,6.69,4.50],[152.86,1.50,6.69,4.50],[159.81,1.50,6.69,4.50],[66.00,3.00,6.62,7.50],
  [72.88,3.00,6.62,7.50],[96.00,3.00,5.12,5.12],[96.00,8.38,5.12,5.12],[101.38,3.00,5.12,5.12],
  [101.38,8.38,5.12,5.12],[79.50,4.50,8.12,4.50],[87.88,4.50,8.12,4.50],[106.50,4.50,4.50,9.00],
  [0.00,6.00,9.00,4.50],[114.00,7.50,7.37,6.00],[121.63,7.50,7.37,6.00],[160.50,7.50,6.00,6.00],
  [193.50,7.50,8.12,6.62],[193.50,14.38,8.12,6.62],[201.88,7.50,8.12,6.62],[201.88,14.38,8.12,6.62],
  [90.00,9.00,6.00,6.83],[90.00,16.09,6.00,6.83],[90.00,23.17,6.00,6.83],[135.00,10.50,8.12,4.50],
  [143.38,10.50,8.12,4.50],[175.50,10.50,6.62,5.87],[175.50,16.63,6.62,5.87],[182.38,10.50,6.62,5.87],
  [182.38,16.63,6.62,5.87],[96.00,13.50,9.00,6.62],[96.00,20.38,9.00,6.62],[118.50,13.50,5.12,5.87],
  [118.50,19.63,5.12,5.87],[123.88,13.50,5.12,5.87],[123.88,19.63,5.12,5.87],[0.00,15.00,4.50,7.46],
  [0.00,22.72,4.50,7.46],[0.00,30.44,4.50,7.46],[0.00,38.16,4.50,7.46],[0.00,45.88,4.50,7.46],
  [0.00,53.60,4.50,7.46],[0.00,61.32,4.50,7.46],[0.00,69.04,4.50,7.46],[52.50,15.00,5.12,7.50],
  [57.88,15.00,5.12,7.50],[75.00,15.00,6.62,6.00],[81.88,15.00,6.62,6.00],[136.50,15.00,7.37,4.50],
  [144.13,15.00,7.37,4.50],[63.00,16.50,9.00,6.00],[45.00,18.00,4.50,7.37],[45.00,25.63,4.50,7.37],
  [16.50,19.50,6.62,4.50],[23.38,19.50,6.62,4.50],[37.50,19.50,4.50,5.12],[37.50,24.88,4.50,5.12],
  [138.00,19.50,6.62,4.50],[144.88,19.50,6.62,4.50],[76.50,22.50,9.00,4.50],[175.50,22.50,4.50,8.12],
  [175.50,30.88,4.50,8.12],[183.00,22.50,6.00,6.55],[183.00,29.31,6.00,6.55],[183.00,36.13,6.00,6.55],
  [183.00,42.95,6.00,6.55],[204.00,22.50,6.00,6.99],[204.00,29.75,6.00,6.99],[204.00,37.00,6.00,6.99],
  [204.00,44.26,6.00,6.99],[204.00,51.51,6.00,6.99],[118.50,25.50,6.00,4.50],[199.50,25.50,4.50,8.87],
  [199.50,34.63,4.50,8.87],[52.50,27.00,6.62,4.50],[59.38,27.00,6.62,4.50],[78.00,27.00,7.50,7.50],
  [151.50,27.00,4.50,5.12],[151.50,32.38,4.50,5.12],[96.00,28.50,6.00,7.50],[141.00,28.50,5.12,8.87],
  [141.00,37.63,5.12,8.87],[146.38,28.50,5.12,8.87],[146.38,37.63,5.12,8.87],[4.50,30.00,4.50,7.30],
  [4.50,37.56,4.50,7.30],[4.50,45.13,4.50,7.30],[4.50,52.70,4.50,7.30],[27.00,30.00,7.50,7.50],
  [90.00,30.00,4.50,6.00],[108.00,31.50,7.50,7.50],[115.50,33.00,7.50,6.00],[124.50,33.00,5.12,6.90],
  [124.50,40.16,5.12,6.90],[124.50,47.31,5.12,6.90],[124.50,54.47,5.12,6.90],[124.50,61.63,5.12,6.90],
  [124.50,68.79,5.12,6.90],[124.50,75.94,5.12,6.90],[124.50,83.10,5.12,6.90],[129.88,33.00,5.12,6.90],
  [129.88,40.16,5.12,6.90],[129.88,47.31,5.12,6.90],[129.88,54.47,5.12,6.90],[129.88,61.63,5.12,6.90],
  [129.88,68.79,5.12,6.90],[129.88,75.94,5.12,6.90],[129.88,83.10,5.12,6.90],[54.00,36.00,5.87,4.50],
  [60.13,36.00,5.87,4.50],[67.50,36.00,5.12,7.50],[72.88,36.00,5.12,7.50],[30.00,40.50,6.00,5.87],
  [30.00,46.63,6.00,5.87],[51.00,43.50,5.87,7.50],[57.13,43.50,5.87,7.50],[21.00,45.00,4.50,7.50],
  [12.00,46.50,9.00,6.00],[66.00,46.50,6.00,5.12],[66.00,51.88,6.00,5.12],[157.50,46.50,4.50,4.50],
  [42.00,48.00,6.00,4.50],[145.50,48.00,7.50,4.50],[141.00,49.50,4.50,7.50],[183.00,49.50,4.50,6.00],
  [171.00,51.00,4.50,7.83],[171.00,59.09,4.50,7.83],[171.00,67.17,4.50,7.83],[162.00,52.50,6.00,6.62],
  [162.00,59.38,6.00,6.62],[12.00,54.00,5.12,4.50],[17.38,54.00,5.12,4.50],[24.00,54.00,6.00,4.50],
  [33.00,54.00,5.87,4.50],[39.13,54.00,5.87,4.50],[147.00,58.50,6.00,6.00],[154.50,58.50,4.50,6.00],
  [205.50,58.50,4.50,5.87],[205.50,64.63,4.50,5.87],[15.00,60.00,5.87,7.50],[21.13,60.00,5.87,7.50],
  [141.00,60.00,4.50,4.50],[4.50,61.50,4.50,7.68],[4.50,69.44,4.50,7.68],[4.50,77.38,4.50,7.68],
  [4.50,85.32,4.50,7.68],[27.00,61.50,4.50,5.87],[27.00,67.63,4.50,5.87],[181.50,61.50,7.50,4.50],
  [39.00,63.00,8.87,6.00],[48.13,63.00,8.87,6.00],[34.50,64.50,4.50,5.12],[34.50,69.88,4.50,5.12],
  [150.00,64.50,7.50,7.50],[69.00,66.00,7.50,5.87],[69.00,72.13,7.50,5.87],[139.50,66.00,5.12,4.50],
  [144.88,66.00,5.12,4.50],[195.00,66.00,6.00,6.33],[195.00,72.59,6.00,6.33],[195.00,79.17,6.00,6.33],
  [15.00,67.50,6.00,4.50],[22.50,67.50,4.50,4.50],[189.00,67.50,6.00,7.37],[189.00,75.13,6.00,7.37],
  [45.00,69.00,5.87,4.50],[51.13,69.00,5.87,4.50],[139.50,72.00,4.50,5.12],[139.50,77.38,4.50,5.12],
  [16.50,73.50,9.00,5.12],[16.50,78.88,9.00,5.12],[45.00,73.50,6.00,4.50],[144.00,73.50,4.50,9.00],
  [25.50,75.00,4.50,7.37],[25.50,82.63,4.50,7.37],[148.50,75.00,7.50,5.87],[148.50,81.13,7.50,5.87],
  [9.00,76.50,4.50,7.03],[9.00,83.79,4.50,7.03],[9.00,91.09,4.50,7.03],[9.00,98.38,4.50,7.03],
  [9.00,105.67,4.50,7.03],[9.00,112.97,4.50,7.03],[159.00,76.50,5.87,5.87],[159.00,82.63,5.87,5.87],
  [165.13,76.50,5.87,5.87],[165.13,82.63,5.87,5.87],[174.00,76.50,6.00,5.12],[174.00,81.88,6.00,5.12],
  [30.00,78.00,7.50,5.87],[30.00,84.13,7.50,5.87],[37.50,79.50,7.50,5.12],[37.50,84.88,7.50,5.12],
  [45.00,81.00,5.87,6.00],[51.13,81.00,5.87,6.00],[61.50,82.50,6.00,5.12],[61.50,87.88,6.00,5.12],
  [18.00,84.00,7.50,6.00],[67.50,84.00,6.00,9.00],[73.50,85.50,6.00,7.50],[196.50,85.50,4.50,8.87],
  [196.50,94.63,4.50,8.87],[79.50,87.00,9.00,7.50],[96.00,87.00,9.00,6.00],[138.00,87.00,9.00,4.50],
  [88.50,88.50,6.00,5.87],[88.50,94.63,6.00,5.87],[105.00,88.50,7.50,4.50],[159.00,88.50,9.00,6.00],
  [168.00,90.00,5.87,4.50],[174.13,90.00,5.87,4.50],[24.00,91.50,5.87,6.00],[30.13,91.50,5.87,6.00],
  [36.00,93.00,5.87,4.50],[42.13,93.00,5.87,4.50],[15.00,94.50,4.50,5.87],[15.00,100.63,4.50,5.87],
  [84.00,94.50,4.50,6.00],[135.00,94.50,5.12,7.50],[140.38,94.50,5.12,7.50],[69.00,96.00,6.00,6.00],
  [97.50,96.00,4.50,7.83],[97.50,104.09,4.50,7.83],[97.50,112.17,4.50,7.83],[24.00,97.50,4.50,6.00],
  [40.50,99.00,7.50,4.50],[154.50,99.00,5.87,8.12],[154.50,107.38,5.87,8.12],[160.63,99.00,5.87,8.12],
  [160.63,107.38,5.87,8.12],[168.00,99.00,7.50,6.83],[168.00,106.09,7.50,6.83],[168.00,113.17,7.50,6.83],
  [33.00,100.50,7.50,6.00],[60.00,100.50,6.00,7.50],[0.00,102.00,6.00,9.00],[81.00,102.00,4.50,6.00],
  [135.00,102.00,7.50,7.50],[177.00,102.00,5.87,4.50],[183.13,102.00,5.87,4.50],[55.50,103.50,4.50,8.12],
  [55.50,111.88,4.50,8.12],[85.50,103.50,6.00,4.50],[189.00,103.50,4.50,8.12],[189.00,111.88,4.50,8.12],
  [117.00,106.50,9.00,6.62],[117.00,113.38,9.00,6.62],[142.50,106.50,7.50,6.62],[142.50,113.38,7.50,6.62],
  [177.00,106.50,4.50,6.62],[177.00,113.38,4.50,6.62],[183.00,106.50,6.00,6.62],[183.00,113.38,6.00,6.62],
  [13.50,109.50,4.50,5.12],[13.50,114.88,4.50,5.12],[24.00,109.50,4.50,5.12],[24.00,114.88,4.50,5.12],
  [34.50,109.50,5.87,5.12],[34.50,114.88,5.87,5.12],[40.63,109.50,5.87,5.12],[40.63,114.88,5.87,5.12],
  [60.00,109.50,4.50,5.12],[60.00,114.88,4.50,5.12],[135.00,109.50,6.00,5.12],[135.00,114.88,6.00,5.12],
  [1.50,111.00,4.50,6.00],[28.50,111.00,4.50,9.00],[64.50,111.00,7.50,9.00],[154.50,115.50,7.50,4.50],
  [112.50,0.00,8.87,6.00]
];
FOOT_STREETS = [
  [130.50,0.00,1.50,12.00],[169.50,0.00,3.00,15.00],[132.00,6.00,1.50,9.00],[190.50,6.00,1.50,15.00],
  [112.50,7.50,1.50,9.00],[154.50,7.50,1.50,9.00],[156.00,9.00,1.50,16.50],[6.00,12.00,1.50,18.00],
  [43.50,12.00,15.00,1.50],[45.00,13.50,28.50,1.50],[63.00,15.00,10.50,1.50],[171.00,15.00,1.50,16.50],
  [192.00,15.00,1.50,10.50],[15.00,16.50,12.00,1.50],[72.00,16.50,1.50,10.50],[172.50,16.50,1.50,24.00],
  [7.50,18.00,13.50,1.50],[115.50,18.00,1.50,15.00],[7.50,19.50,9.00,1.50],[106.50,19.50,1.50,10.50],
  [136.50,19.50,1.50,9.00],[4.50,21.00,1.50,9.00],[75.00,21.00,12.00,1.50],[157.50,21.00,1.50,10.50],
  [193.50,21.00,1.50,9.00],[12.00,24.00,12.00,1.50],[57.00,24.00,12.00,3.00],[138.00,24.00,1.50,12.00],
  [19.50,25.50,9.00,1.50],[124.50,25.50,9.00,1.50],[159.00,25.50,1.50,13.50],[139.50,27.00,12.00,1.50],
  [195.00,27.00,1.50,10.50],[102.00,28.50,1.50,9.00],[139.50,28.50,1.50,15.00],[16.50,30.00,10.50,1.50],
  [117.00,30.00,13.50,1.50],[174.00,30.00,1.50,15.00],[9.00,31.50,1.50,45.00],[25.50,31.50,1.50,12.00],
  [66.00,31.50,1.50,15.00],[124.50,31.50,13.50,1.50],[196.50,31.50,1.50,12.00],[55.50,33.00,10.50,3.00],
  [160.50,33.00,1.50,13.50],[15.00,34.50,1.50,12.00],[48.00,34.50,3.00,13.50],[79.50,34.50,9.00,3.00],
  [88.50,36.00,13.50,1.50],[79.50,37.50,1.50,12.00],[138.00,37.50,1.50,39.00],[175.50,39.00,1.50,15.00],
  [198.00,39.00,1.50,15.00],[51.00,40.50,9.00,3.00],[162.00,40.50,1.50,12.00],[39.00,45.00,9.00,1.50],
  [139.50,45.00,1.50,13.50],[10.50,46.50,1.50,15.00],[141.00,46.50,12.00,1.50],[177.00,46.50,1.50,13.50],
  [48.00,48.00,1.50,9.00],[199.50,48.00,1.50,13.50],[12.00,52.50,18.00,1.50],[31.50,52.50,16.50,1.50],
  [52.50,54.00,9.00,1.50],[178.50,54.00,1.50,10.50],[70.50,57.00,1.50,9.00],[150.00,57.00,9.00,1.50],
  [201.00,57.00,1.50,12.00],[33.00,58.50,10.50,1.50],[36.00,60.00,10.50,1.50],[202.50,60.00,1.50,18.00],
  [180.00,61.50,1.50,30.00],[57.00,63.00,1.50,10.50],[141.00,64.50,9.00,1.50],[157.50,66.00,1.50,9.00],
  [165.00,66.00,1.50,10.50],[181.50,66.00,1.50,36.00],[204.00,66.00,1.50,27.00],[136.50,69.00,1.50,16.50],
  [64.50,73.50,1.50,9.00],[57.00,75.00,1.50,19.50],[171.00,75.00,9.00,1.50],[205.50,76.50,1.50,21.00],
  [135.00,78.00,1.50,12.00],[45.00,79.50,12.00,1.50],[15.00,81.00,1.50,12.00],[16.50,84.00,1.50,9.00],
  [193.50,84.00,1.50,15.00],[96.00,85.50,12.00,1.50],[55.50,87.00,1.50,16.50],[105.00,87.00,10.50,1.50],
  [112.50,88.50,9.00,1.50],[151.50,88.50,1.50,13.50],[21.00,90.00,24.00,1.50],[36.00,91.50,15.00,1.50],
  [129.00,91.50,12.00,1.50],[153.00,91.50,1.50,9.00],[54.00,93.00,1.50,24.00],[58.50,93.00,19.50,1.50],
  [111.00,93.00,1.50,9.00],[133.50,93.00,18.00,1.50],[180.00,93.00,1.50,9.00],[69.00,94.50,15.00,1.50],
  [154.50,94.50,19.50,3.00],[207.00,96.00,1.50,13.50],[21.00,97.50,1.50,12.00],[28.50,97.50,10.50,1.50],
  [109.50,97.50,1.50,10.50],[103.50,99.00,1.50,10.80],[102.00,107.85,7.20,1.70],[85.50,102.00,12.00,1.50],[52.50,103.50,1.50,13.50],
  [72.00,103.50,3.00,15.00],[108.00,103.50,1.50,12.00],[117.00,103.50,10.50,3.00],[91.50,106.50,1.50,9.00],
  [43.50,108.00,9.00,1.50]
];
VOIDS = FOOT_STREETS.map(s => ({ x: s[0], z: s[1], x2: s[0] + s[2], z2: s[1] + s[3] }));
VOIDS.push(court);
// The traced west lane stops halfway down the school. On the sheet it runs
// the length of 義學大樓 to the south street, and that is the school's door.
(function extendSchoolLane() {
  const s = [79.55, 49.3, 2.45, 36.4];
  FOOT_STREETS.push(s);
  VOIDS.push({ x: s[0], z: s[1], x2: s[0] + s[2], z2: s[1] + s[3] });
})();
MAINS = [
  { id: "west", axis: "x", at: 9.75, z0: 28.5, z1: 76.5 },
  { id: "well", axis: "x", at: 57.75, z0: 61.5, z1: 94.5 },
  { id: "loyan", axis: "x", at: 104.25, z0: 94.5, z1: 109.6 },
  { id: "kwong", axis: "x", at: 138.75, z0: 24, z1: 76.5 },
  { id: "shing", axis: "x", at: 180.75, z0: 60, z1: 91.5 },
  { id: "szkung", axis: "x", at: 21.75, z0: 90, z1: 109.5 },
  { id: "temple", axis: "z", at: 27.4, x0: 116, x1: 134 },
  { id: "lane", axis: "z", at: 90.75, x0: 21, x1: 45 },
  { id: "chun", axis: "z", at: 95.25, x0: 69, x1: 174 },
  { id: "tsun", axis: "z", at: 108.75, x0: 21, x1: 110 }
];
ZONES = {
  west: { street: "西城路", facade: 1, cages: true, signs: true, laundry: true, bias: ["clinic", "clinic", "home", "shop", "service"], ground: "clinic" },
  well: { street: "大井街", facade: 0, cages: true, laundry: true, buckets: true, bias: ["shop", "home", "home", "food", "service"], ground: "shop" },
  loyan: { street: "老人街", facade: 2, cages: true, laundry: true, bias: ["school", "home", "clinic", "home", "service"], ground: "home" },
  kwong: { street: "光明街", facade: 3, vents: true, nets: true, bias: ["factory", "food", "factory", "food", "home", "service"], ground: "factory" },
  shing: { street: "龍城路", facade: 2, cages: true, laundry: true, bias: ["home", "shop", "home", "service"], ground: "shop" },
  chun: { street: "龍津路", facade: 4, cages: true, laundry: true, bias: ["shop", "school", "home", "clinic", "service"], ground: "shop" },
  tsun: { street: "龍津道", facade: 0, cages: true, laundry: true, bias: ["shop", "shop", "food", "home", "service"], ground: "shop" },
  lane: { street: "龍津橫巷", facade: 5, nets: true, cages: true, bias: ["home", "service", "home", "factory", "service"], ground: "home" },
  temple: { street: "天后廟街", facade: 4, cages: true, laundry: true, bias: ["temple", "home", "shop", "service"], ground: "shop" },
  szkung: { street: "社公街", facade: 6, bias: ["temple", "home", "shop", "service"], ground: "temple" },
  // Blocks that open only onto an unnamed slit. The book leaves the dark core unnamed.
  core: { street: "", facade: 3, bias: ["home", "home", "factory", "service", "food"], ground: "home" }
};
GAP = 0.2;
      },
      // Stage 5
      () => {
clutterStats = { roofs: 0, yagi: 0, roundTanks: 0, boxTanks: 0, boards: 0, blades: 0, scaffolds: 0, missed: 0 };
// Temple Hill transmitters sat northeast of the city. Most fishbones still point that way.
TV_YAW = 2.48;
// Three.js r128 caches compiled WebGL programs per Material without checking
// instanceColor !== null; sharing one Material between tinted and untinted
// InstancedMeshes makes setupVertexAttributes call attributes.get(null).
// Keep tinted InstancedMeshes on a dedicated WeakMap-tracked material clone.
instColorMatMap = new WeakMap();
instColorVariantSet = new WeakSet();
alleyFlyerGeo = new THREE.PlaneGeometry(1, 1);
alleyFlyerMats = (function buildAlleyFlyers() {
  const sheets = [
    { bg: "#f4efe4", ink: "#9c1c1c", lines: ["牙科", "補牙  脫牙"], phone: "3-712····", tall: 1 },
    { bg: "#f6d2cc", ink: "#7a1418", lines: ["牙科"], phone: "3-838····", tall: 1 },
    { bg: "#f3e27a", ink: "#1c1a16", lines: ["吉屋出租"], phone: "3-716····", tall: 1 },
    { bg: "#f7f4ee", ink: "#b42318", lines: ["吉", "出租"], phone: "", tall: 0 },
    { bg: "#8d1e1c", ink: "#f4e6c8", lines: ["跌打"], phone: "3-964····", tall: 1 },
    { bg: "#e7f0e4", ink: "#1d4a32", lines: ["涼茶"], phone: "", tall: 0 },
    { bg: "#e4eef6", ink: "#163a66", lines: ["水電", "通渠"], phone: "3-712····", tall: 1 },
    { bg: "#f6e7a8", ink: "#3a2a14", lines: ["通渠"], phone: "3-850····", tall: 0 },
    { bg: "#fff8f2", ink: "#a32018", lines: ["魚蛋", "雲吞"], phone: "", tall: 1 },
    { bg: "#f0d2b4", ink: "#6a2414", lines: ["燒味"], phone: "", tall: 0 },
    { bg: "#1c2438", ink: "#f2e2a8", lines: ["錄影帶", "新片"], phone: "3-728····", tall: 1, bars: 1 },
    { bg: "#c43a62", ink: "#fff4ea", lines: ["成人影視"], phone: "3-891····", tall: 1 },
    { bg: "#f6f3ec", ink: "#1a1a1a", lines: ["招聘", "日薪"], phone: "", tall: 1 },
    { bg: "#d9cbb6", ink: "#4a4038", lines: [], phone: "", fade: 1 },
    { bg: "#f3efe6", ink: "#2a241c", lines: ["補鞋"], phone: "3-765····", tall: 0 },
    { bg: "#f7f1e4", ink: "#1e3a5c", lines: ["鐘錶"], phone: "", tall: 0 }
  ];
  return sheets.map((spec, n) => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = spec.tall ? 192 : 160;
    const g = c.getContext("2d");
    const w = c.width, h = c.height;
    g.fillStyle = spec.bg;
    g.fillRect(0, 0, w, h);
    if (spec.bars) {
      ["#c43a3a", "#e6c15a", "#3a6ec4", "#141414"].forEach((col, i) => {
        g.fillStyle = col;
        g.fillRect(i * w / 4, 0, w / 4 + 1, h * 0.1);
      });
    }
    if (spec.fade) {
      g.fillStyle = "rgba(60,48,36,0.28)";
      for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 6; col++) {
          if ((row * 5 + col + n) % 3 === 0) continue;
          g.fillRect(14 + col * 16, 16 + row * 15, 10, 8);
        }
      }
    }
    g.fillStyle = spec.ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    spec.lines.forEach((line, i) => {
      const glyphs = Array.from(line).length || 1;
      const glyph = Math.min(h * (spec.lines.length > 1 ? 0.22 : 0.34), (w * 0.84) / (glyphs * 0.92));
      g.font = "700 " + Math.round(glyph) + "px " + __bus.SHOP_FONT;
      const y0 = spec.bars ? 0.34 : 0.3;
      g.fillText(line, w / 2, h * (y0 + i * 0.24));
    });
    if (spec.phone) {
      g.font = "600 " + Math.round(h * 0.09) + "px " + __bus.SHOP_FONT;
      g.fillText(spec.phone, w / 2, h * 0.8);
    }
    g.fillStyle = "rgba(70,52,32,0.2)";
    g.fillRect(0, h * 0.7, w, h * 0.3);
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = "#000";
    const bites = [[0, 8], [w, 18], [12, 0], [w - 16, h], [0, h - 10]];
    bites.forEach((b, i) => {
      if ((i + n) % 2) return;
      g.beginPath();
      g.arc(b[0], b[1], 8 + (i % 3) * 4, 0, Math.PI * 2);
      g.fill();
    });
    g.globalCompositeOperation = "source-over";
    const mat = new THREE.MeshStandardMaterial({
      map: __bus.shopCanvasTex(c), color: 0xffffff, roughness: 0.94, metalness: 0,
      alphaTest: 0.4, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      clippingPlanes: __bus.clips
    });
    __bus.attachWetFilm(mat);
    mat.userData.fw = spec.fade ? 0.3 : spec.tall ? 0.26 : 0.17;
    mat.userData.fh = spec.fade ? 0.36 : spec.tall ? 0.38 : 0.23;
    return mat;
  });
})();

// Built edge of the 1980s city, in metres, north at z = 0. Read off the Kai
// Fong sheet against the fort rectangle: the northeast wedge is the Tung
// Tsing Road sitting-out area, and the south corners chamfer back from
// Carpenter Road. The ground slab stays 210 by 120.
CITY_EDGE = [
  [0, 0], [192, 0], [197, 8], [202, 20], [208, 34], [210, 48],
  [210, 108], [200, 115], [188, 120], [14, 120], [0, 110]
];
slitNets = [];
placeFootprint();
// Outer roads only. The 1987 photographs (Tung Tau Tsuen Road, and the same
// kind of front on Tung Tsing Road and Carpenter Road) show blade signs
// projecting over the pavement: separate boards, different sizes, irregular
// spacing. They name the trade. Inner alleys do not get these boards.
// Outer blade signs already receive running rain beads via attachWetWall() in alleySignMat();
// spatially-thinned night sign-bank light anchors feed fillBodyLights() along perimeter streets.
outerSignLights = [];
dressOuterBlades();
__bus.settleSeatedKeepers();
__bus.flushShops();

brick = new THREE.MeshStandardMaterial({ map: greyBrickMap(1, 1), color: 0x6a645c, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
__bus.attachBoxTile(brick, 1.55, 0, 0);
__bus.attachWetWall(brick);
yamenStone = new THREE.MeshStandardMaterial({ map: __bus.stoneNoiseMap(), color: 0x7a746c, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
__bus.attachBoxTile(yamenStone, 0.55, 0.02, 0);
doorRed = new THREE.MeshStandardMaterial({ color: 0x7a2e28, roughness: 0.72, clippingPlanes: __bus.clips });
woodMat = new THREE.MeshStandardMaterial({ map: __bus.woodGrainMap(), color: 0x8a7868, roughness: 0.94, metalness: 0, clippingPlanes: __bus.clips });
__bus.attachTriTile(woodMat, 0.42);
darkHole = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 1, clippingPlanes: __bus.clips });
censerMat = new THREE.MeshStandardMaterial({ color: 0x6e726e, roughness: 0.55, metalness: 0.42, clippingPlanes: __bus.clips });
lanternMat = new THREE.MeshStandardMaterial({ color: 0x9d1c1c, roughness: 0.45, emissive: 0x9d1c1c, emissiveIntensity: 0.2, clippingPlanes: __bus.clips });
__bus.shopGlow.push({ mat: lanternMat, day: 0.2, night: 1.2 });
// One shift for the whole compound, so the three plates stay aligned.
YAMEN_AZ = 60;
TEMPLE_AZ = TEMPLE_Z;
squareAnchor = null;
cityAdd = city.add.bind(city);
city.add = function (obj) {
  if (obj && squareAnchor != null) {
    if (!obj.userData) obj.userData = {};
    if (obj.userData.squareZ == null && !obj.userData.keepShear) obj.userData.squareZ = squareAnchor;
  }
  return cityAdd(obj);
};
squareAnchor = YAMEN_AZ;
// North bar, two storeys (5.6 m), recessed west entrance door onto the school lane.
// South and east are party walls (the school and the old people's centre, then the east tenements).
// The school is the west plate and stops at the gate. Its door is the same lane.
lowBlock(82, 39.05, 41.18, 12.43, 5.6, "青年中心", {
  floors: 2, sign: "w", open: ["w"], cement: true, wet: true,
  door: { face: "w", along0: 12.43 * 0.5 - 0.72, width: 1.44, notch: 0.85, capY: 2.18 }
});
lowBlock(82, 51.43, 17.24, 26.87, 20.0, "義學大樓", {
  floors: 8, open: ["w"], wet: true, sign: "w", cement: true, plaque: "door",
  // Same centre as the gate in schoolWestFace. Full-height lobby cutout (capY 2.10 m).
  door: { face: "w", along0: 6.5 * (26.87 / 13) - 0.56, width: 1.12, notch: 0.85, capY: 2.10 }
});
schoolWestFace();
youthCentreFace();
elderCentre();
// Gatehouse at the south end of 義學大樓. The east flank is the old people's
// centre, so that lattice stays off. The door, porch and steps face the street.
hall(91.15, 78.22, 12.27, 6.33, "衙門", { lintel: true, flank: ["w"] });
squareAnchor = null;

// 大井街 is older than the wall and is named for this mouth. It was the city's
// water. The cholera closures of the 1920s and 1930s left it open; it was
// plugged in the 1950s, when the eight municipal pipes took over. Demolition
// lifted the same granite curb. In 1987 the curb is still in the lane and the
// concrete plug is the roadway, so the street is not a hole and not a well
// still drawn. The lane here is a metre and a half, and the plug fills it.
(function greatWell() {
  const x = 57.75, z = 74.25;
  const data = { zone: "well", street: "大井街", name: "大井", floors: 0 };
  // Ten dressed blocks, overlapped so the joints close. One dark edge on each
  // block is the joint. The concrete sits down inside the ring.
  const stoneMap = __bus.plainWear(128, 128, (g, w, h) => {
    g.fillStyle = "#c2bbb0";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const n = 148 + (i * 37) % 80;
      const px = (i * 47) % w;
      const py = (i * 29) % h;
      g.fillStyle = "rgba(" + n + "," + (n - 6) + "," + (n - 16) + ",0.4)";
      g.fillRect(px, py, 1 + (i % 3), 1 + (i % 2));
    }
    g.fillStyle = "rgba(58,52,44,0.4)";
    g.fillRect(0, h * 0.78, w, h * 0.22);
    g.fillStyle = "rgba(48,42,36,0.75)";
    g.fillRect(0, 0, 2, h);
  });
  const granite = new THREE.MeshStandardMaterial({
    map: stoneMap, color: 0xffffff, roughness: 0.92, metalness: 0.02, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(granite);
  const apronMat = new THREE.MeshStandardMaterial({
    map: __bus.plainWear(128, 128, (g, w, h) => {
      g.fillStyle = "#b2ada2";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i++) {
        const n = 130 + (i * 11) % 70;
        g.fillStyle = "rgba(" + n + "," + (n - 6) + "," + (n - 14) + ",0.3)";
        g.fillRect((i * 17) % w, (i * 13) % h, 2, 1);
      }
      g.strokeStyle = "rgba(72,66,58,0.7)";
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        g.moveTo(w / 2, h / 2);
        g.lineTo(w / 2 + Math.cos(a) * w * 0.5, h / 2 + Math.sin(a) * h * 0.5);
      }
      g.stroke();
      g.strokeStyle = "rgba(78,70,60,0.4)";
      g.lineWidth = 7;
      g.beginPath();
      g.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2);
      g.stroke();
    }),
    color: 0xffffff, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(apronMat);
  const cap = new THREE.MeshStandardMaterial({
    map: __bus.plainWear(128, 128, (g, w, h) => {
      g.fillStyle = "#8a847a";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 280; i++) {
        const n = 120 + (i * 19) % 90;
        g.fillStyle = "rgba(" + n + "," + (n - 2) + "," + (n - 8) + ",0.28)";
        g.fillRect((i * 11) % w, (i * 23) % h, 2, 2);
      }
      g.strokeStyle = "rgba(128,122,112,0.4)";
      g.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(w * 0.48, h * 0.52, 14 + i * 11, 0.2, 2.4);
        g.stroke();
      }
      const shade = g.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.48);
      shade.addColorStop(0, "rgba(62,58,52,0.18)");
      shade.addColorStop(1, "rgba(62,58,52,0)");
      g.fillStyle = shade;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(62,56,50,0.75)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(w * 0.18, h * 0.42);
      g.lineTo(w * 0.47, h * 0.5);
      g.lineTo(w * 0.63, h * 0.4);
      g.lineTo(w * 0.86, h * 0.58);
      g.stroke();
      g.fillStyle = "rgba(122,74,42,0.4)";
      g.beginPath();
      g.arc(w * 0.5, h * 0.2, 4.5, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(w * 0.5, h * 0.8, 4.5, 0, Math.PI * 2);
      g.fill();
    }),
    color: 0xffffff, roughness: 0.97, metalness: 0, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(cap);
  const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.76, 0.03, 28), apronMat);
  apron.position.set(x, 0.297, z);
  apron.userData = data;
  apron.receiveShadow = true;
  city.add(apron);
  pickables.push(apron);
  const base = 0.312;
  const curbH = 0.22;
  const n = 10;
  const midR = 0.57;
  const arc = Math.PI * 2 / n;
  const alt = granite.clone();
  alt.color.setHex(0xd5cfc3);
  const stoneGeo = new THREE.BoxGeometry(0.46, curbH, 0.18);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + i * arc;
    const stone = new THREE.Mesh(stoneGeo, i % 2 ? alt : granite);
    stone.position.set(x + Math.cos(a) * midR, base + curbH / 2, z + Math.sin(a) * midR);
    stone.rotation.y = Math.PI / 2 - a;
    stone.userData = data;
    stone.castShadow = true;
    stone.receiveShadow = true;
    city.add(stone);
    pickables.push(stone);
  }
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.445, 0.45, 0.04, 24), cap);
  plug.position.set(x, base + curbH - 0.1, z);
  plug.userData = data;
  plug.receiveShadow = true;
  city.add(plug);
  pickables.push(plug);
  __bus.walkSolids.push({ x: x - 0.66, z: z - 0.66, x2: x + 0.66, z2: z + 0.66, r: 0.66 });
})();

(function templeHall() {
  // 1951 hall on 天后廟街. Grey brick, unglazed tiles, door to the south.
  // City of Darkness: a wet ginnel ends at the gate; the court is netted
  // against rubbish thrown from the windows, and a little daylight comes through.
  // The image stays inside. One censer stands in front of the door. Not a second Fuk Tak shrine.
  squareAnchor = TEMPLE_AZ;
  const x = TEMPLE_X, z = TEMPLE_Z, w = TEMPLE_W, d = TEMPLE_D, h = 3.5;
  const data = { zone: "temple", street: "天后廟街", name: "天后廟", floors: 1, hall: true, w, d, x, z };
  const wall = mappedMat(greyBrickMap(Math.max(1.5, w / 1.8), Math.max(1.2, h / 1.6)), 0.94, 1.55);
  wall.color.setHex(0x8a847c);
  __bus.attachWetWall(wall);
  const cx = x + w / 2;
  const zFace = z + d;
  const t = 0.32;
  const doorW = 1.7;
  const doorH = 2.2;
  const templeDoor = new THREE.MeshStandardMaterial({
    map: __bus.plainWear(32, 96, (g, w, h) => {
      g.fillStyle = "#642e28";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(28,14,12,0.5)";
      g.fillRect(0, 68, w, 28);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = "rgba(48,28,22," + (0.16 + (i % 3) * 0.08) + ")";
        g.fillRect(2 + (i * 6) % 22, 6 + i * 14, 9, 18);
      }
    }),
    color: 0xffffff, roughness: 0.92, metalness: 0, clippingPlanes: __bus.clips
  });
  function put(sx, sy, sz, px, py, pz, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat || wall);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = data;
    city.add(mesh);
    return mesh;
  }
  const back = put(w, h, t, cx, h / 2, z + t / 2);
  pickables.push(back);
  put(t, h, d - t, x + t / 2, h / 2, z + d / 2);
  put(t, h, d - t, x + w - t / 2, h / 2, z + d / 2);
  const cheek = (w - doorW) / 2;
  const fz = zFace - t / 2;
  put(cheek, h, t, x + cheek / 2, h / 2, fz);
  put(cheek, h, t, x + w - cheek / 2, h / 2, fz);
  put(doorW, h - doorH, t, cx, doorH + (h - doorH) / 2, fz);
  put(w - t * 2, 0.06, d - t * 2, cx, 0.32, z + d / 2, yamenStone);
  const lining = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.8, h - 0.5), darkHole);
  lining.position.set(cx, h * 0.52, z + t + 0.03);
  city.add(lining);
  __bus.addAnchor(x, z, w, d, squareAnchor);
  __bus.noteViewSolid(x, z, w, d, qingPeak(d, h - 0.05));
  __bus.walkSolids.push({ x, z, x2: x + w, z2: z + d });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.28, d + 0.1), yamenStone);
  plinth.position.set(cx, 0.14, z + d / 2);
  city.add(plinth);
  // Trim north eave to 0.22 m so it stays 6 cm clear of the adjacent north tenement (z2 = 19.40).
  qingRoof(x, z, w, d, h - 0.05, true, { n: 0.22, s: 0.85, e: 0.12, w: 0.12 });
  const tFloorTop = 0.35;
  const tOpenH = doorH - tFloorTop;
  const tLeafW = doorW * 0.46;
  const tOpenAng = 1.88;
  [-1, 1].forEach(sign => {
    // Align granite jambs & lintel cleanly with the brick opening (doorH = 2.20 m) down to paved court (0.285 m).
    const jambH = doorH - 0.285;
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.12, jambH, 0.16), yamenStone);
    jamb.position.set(cx + sign * (doorW / 2 + 0.06), 0.285 + jambH * 0.5, zFace + 0.02);
    city.add(jamb);
    // Hinge red temple doors at the inner jambs swinging outward (+Z) with zero brick clipping.
    const hx = cx + sign * (doorW * 0.48);
    const hz = zFace + 0.08;
    const ux = -sign * Math.cos(tOpenAng);
    const uz = Math.sin(tOpenAng);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(tLeafW, tOpenH - 0.04, 0.05), templeDoor);
    leaf.position.set(hx + ux * tLeafW * 0.5, tFloorTop + (tOpenH - 0.04) * 0.5, hz + uz * tLeafW * 0.5);
    leaf.rotation.y = Math.atan2(-uz, ux);
    city.add(leaf);
    // Framed wooden lattice side windows with granite sills (replacing flat black planes).
    const wx = cx + sign * Math.min(1.55, w * 0.31);
    lattice(wx, 1.72, zFace + 0.03, 0, 0.56, 0.72);
    const wSill = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.10), yamenStone);
    wSill.position.set(wx, 1.33, zFace + 0.04);
    city.add(wSill);
    // Wall-bracketed hanging lanterns anchored directly into the front brick facade (zero floating gap).
    const lx = cx + sign * 1.02;
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.14), lanternMat);
    lantern.position.set(lx, 2.08, zFace + 0.18);
    city.add(lantern);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.18), woodMat);
    cap.position.set(lx, 2.23, zFace + 0.18);
    city.add(cap);
    const hang = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.18, 0.018), woodMat);
    hang.position.set(lx, 2.33, zFace + 0.18);
    city.add(hang);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.24), woodMat);
    bracket.position.set(lx, 2.41, zFace + 0.08);
    city.add(bracket);
  });
  const head = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.24, 0.12, 0.16), yamenStone);
  head.position.set(cx, doorH + 0.06, zFace + 0.02);
  city.add(head);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.4, 0.06), signMat("天后廟", "#5c2420", "#f0ddb0", 2.15, 0.4));
  plaque.position.set(cx, doorH + 0.46, zFace + 0.028);
  city.add(plaque);
  // Ground interior altar flush on floor (0.35 m), tabletop (0.93..0.98 m), and deity/tablet/candles flush on tabletop (0.98 m).
  const az = z + 1.05;
  put(1.5, 0.58, 0.46, cx, tFloorTop + 0.29, az, woodMat);
  const tableTop = tFloorTop + 0.58 + 0.05;
  put(1.58, 0.05, 0.52, cx, tableTop - 0.025, az, doorRed);
  const gold = new THREE.MeshStandardMaterial({ color: 0xb89a5c, roughness: 0.48, metalness: 0.4, clippingPlanes: __bus.clips });
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 0.34, 8), gold);
  robe.position.set(cx, tableTop + 0.17, az + 0.12);
  city.add(robe);
  const headN = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), gold);
  headN.position.set(cx, tableTop + 0.34 + 0.055, az + 0.12);
  city.add(headN);
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.04), signMat("天后", "#6a1814", "#f3e6c4", 0.32, 0.42));
  tablet.position.set(cx, tableTop + 0.21, az - 0.18);
  city.add(tablet);
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffb060, emissive: new THREE.Color(0xff7a32), emissiveIntensity: 0.35,
    roughness: 0.4, clippingPlanes: __bus.clips
  });
  __bus.shopGlow.push({ mat: flameMat, day: 0.25, night: 1.25 });
  [-1, 1].forEach(sign => {
    const candle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.07), doorRed);
    candle.position.set(cx + sign * 0.4, tableTop + 0.10, az + 0.1);
    city.add(candle);
    const flame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), flameMat);
    flame.position.set(cx + sign * 0.4, tableTop + 0.225, az + 0.1);
    city.add(flame);
  });
  const coilC = document.createElement("canvas");
  coilC.width = 128;
  coilC.height = 128;
  const cg = coilC.getContext("2d");
  cg.clearRect(0, 0, 128, 128);
  cg.strokeStyle = "#5c3428";
  cg.lineWidth = 4;
  cg.lineCap = "round";
  cg.beginPath();
  let coilFirst = true;
  for (let a = 0; a < Math.PI * 8; a += 0.22) {
    const rad = 3 + a * 2.05;
    const px = 64 + Math.cos(a) * rad;
    const py = 64 + Math.sin(a) * rad;
    if (coilFirst) { cg.moveTo(px, py); coilFirst = false; }
    else cg.lineTo(px, py);
  }
  cg.stroke();
  const coilTex = __bus.meshMips(coilC);
  coilTex.encoding = THREE.sRGBEncoding;
  const coilMat = new THREE.MeshStandardMaterial({
    map: coilTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide,
    roughness: 0.92, color: 0x8a5a48, clippingPlanes: __bus.clips
  });
  // Spiral incense hangs from the hall ceiling. A coil at chest height had nothing holding it.
  [[-0.36, 2.52], [0.06, 2.74], [0.42, 2.38]].forEach(p => {
    const coil = new THREE.Mesh(new THREE.CircleGeometry(0.28, 18), coilMat);
    coil.rotation.x = -Math.PI / 2;
    coil.position.set(cx + p[0], p[1], zFace - 1.15);
    city.add(coil);
    const drop = 3.28 - p[1];
    const cord = new THREE.Mesh(new THREE.BoxGeometry(0.012, drop, 0.012), woodMat);
    cord.position.set(cx + p[0], p[1] + drop / 2, zFace - 1.15);
    city.add(cord);
  });
  // Forecourt granite flagstones raised cleanly above the 0.285 m paved apron (top 0.345 m).
  const flagTop = 0.345;
  const flags = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 1.35), yamenStone);
  flags.position.set(cx, flagTop - 0.03, z + d + 0.65);
  flags.receiveShadow = true;
  city.add(flags);
  const ding = new THREE.MeshStandardMaterial({ color: 0x4a463e, roughness: 0.58, metalness: 0.38, clippingPlanes: __bus.clips });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3834, roughness: 0.74, metalness: 0.22, clippingPlanes: __bus.clips });
  const ashBedMat = new THREE.MeshStandardMaterial({ color: 0x625d56, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips });
  const censerZ = z + d + 0.46;
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + i * Math.PI * 2 / 3;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), ding);
    foot.position.set(cx + Math.cos(a) * 0.16, flagTop + 0.11, censerZ + Math.sin(a) * 0.16);
    city.add(foot);
  }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.2, 10), ding);
  bowl.position.set(cx, flagTop + 0.31, censerZ);
  city.add(bowl);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.05, 10), ding);
  lip.position.set(cx, flagTop + 0.41, censerZ);
  city.add(lip);
  const ashBed = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.04, 10), ashBedMat);
  ashBed.position.set(cx, flagTop + 0.39, censerZ);
  city.add(ashBed);
  [-1, 0, 1].forEach(i => {
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.018), woodMat);
    stick.position.set(cx + i * 0.05, flagTop + 0.54, censerZ);
    stick.rotation.z = i * 0.12;
    city.add(stick);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.022), flameMat);
    tip.position.set(cx + i * 0.05 - Math.sin(i * 0.12) * 0.17, flagTop + 0.54 + Math.cos(i * 0.12) * 0.17, censerZ);
    city.add(tip);
  });
  __bus.walkSolids.push({ x: cx - 0.36, z: censerZ - 0.28, x2: cx + 0.36, z2: censerZ + 0.28 });
  // Iron court gate grounded at 0.285 m with outward-hinged leaves clear of censer and posts.
  const gateZ = z + d + 1.12;
  const postH = 1.65;
  const gLeafW = 0.78;
  const gAng = 2.02;
  [-1, 1].forEach(sign => {
    const px = cx + sign * 0.92;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, postH, 0.08), iron);
    post.position.set(px, 0.285 + postH * 0.5, gateZ);
    city.add(post);
    const ux = -sign * Math.cos(gAng);
    const uz = Math.sin(gAng);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(gLeafW, 1.35, 0.04), iron);
    leaf.position.set(px - sign * 0.04 + ux * gLeafW * 0.5, 0.36 + 1.35 * 0.5, gateZ + uz * gLeafW * 0.5);
    leaf.rotation.y = Math.atan2(-uz, ux);
    city.add(leaf);
    __bus.walkSolids.push({
      x: px - 0.08, z: gateZ - 0.08,
      x2: px + 0.08, z2: gateZ + 0.08
    });
  });
  const gateHead = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.08), iron);
  gateHead.position.set(cx, 0.285 + postH + 0.02, gateZ);
  city.add(gateHead);
  // Under the south eave, and only as wide as the street in front of the door.
  // The lot to the west starts at the same kerb; a wider net would enter it.
  refuseNet(cx, z + d + 0.46, Math.min(3.4, w - 0.5), 1.02, 3.28, true);
  massCount += 1;
  squareAnchor = null;
})();
// Doors the alley dresser must leave clear: youth and school on the west
// lane, the old people's centre and the yamen gate on the south street,
// and the temple on 天后廟街.
__bus.laneMouths.push(
  { x: 81.85, z: 45.26, along: "z", half: 1.5 },
  { x: 81.85, z: 64.86, along: "z", half: 1.6 },
  { x: 113.3, z: 84.6, along: "x", half: 1.45 },
  { x: 97.28, z: 84.6, along: "x", half: 1.7 },
  { x: TEMPLE_X + TEMPLE_W / 2, z: TEMPLE_Z + TEMPLE_D + 0.15, along: "x", half: 1.35 }
);
__bus.relaxAnchors();
__bus.alignStreetSides();
__bus.relaxAnchors();
retargetShopAnchors();
// Alley pours, drains and the loose boards are measured after the rows
// settle. Before that, a fitting pinned to its own northing steps off the
// wall and through the slab.
dressAlleys();
placeSlitNets();

(function shrine() {
  const sx = 21.2, sz = 99;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.70, 0.75), brick);
  base.position.set(sx, 0.61, sz);
  base.userData = { zone: "szkung", street: "社公街", name: "社壇", floors: 0 };
  city.add(base);
  pickables.push(base);

  // Batch static shrine parts per material (15 meshes -> 8 meshes, cutting 7 draw calls).
  function addBatched(geos, mat) {
    const g = geos.length === 1 ? geos[0] : mergeGeos(geos);
    const m = new THREE.Mesh(g, mat);
    m.position.set(sx, 0, sz);
    city.add(m);
  }

  // Pitched grey-tile eave cap & ridge over the brick Earth God shrine (top of base = 0.96 m).
  const capMat = mappedMat(greyTileMap(1.2, 1.0), 0.92, 0.65);
  const roofGeo = new THREE.BoxGeometry(1.18, 0.09, 0.88);
  roofGeo.translate(0.02, 1.005, 0);
  const ridgeGeo = new THREE.BoxGeometry(0.14, 0.09, 0.90);
  ridgeGeo.translate(-0.04, 1.09, 0);
  addBatched([roofGeo, ridgeGeo], capMat);

  // Framed shrine niche with red "社公" spirit tablet facing east into Sz Kung Street.
  const nicheGeo = new THREE.PlaneGeometry(0.46, 0.40);
  nicheGeo.rotateY(Math.PI / 2);
  nicheGeo.translate(0.532, 0.68, 0);
  addBatched([nicheGeo], darkHole);

  const woodGeos = [];
  const sFrameGeo = new THREE.BoxGeometry(0.03, 0.44, 0.50);
  sFrameGeo.translate(0.522, 0.68, 0);
  woodGeos.push(sFrameGeo);

  const tabletGeo = new THREE.BoxGeometry(0.024, 0.34, 0.24);
  tabletGeo.translate(0.542, 0.68, 0);
  addBatched([tabletGeo], signMat("社公", "#6e1814", "#f3e2b0", 0.24, 0.34));

  const ledgeGeo = new THREE.BoxGeometry(0.16, 0.04, 0.52);
  ledgeGeo.translate(0.58, 0.46, 0);
  addBatched([ledgeGeo], yamenStone);

  const sFlame = new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: new THREE.Color(0xff7a32), emissiveIntensity: 0.4, roughness: 0.4, clippingPlanes: __bus.clips });
  __bus.shopGlow.push({ mat: sFlame, day: 0.25, night: 1.25 });
  const flameGeos = [];
  const candleGeos = [];
  [-0.17, 0.17].forEach(dz => {
    const cdlGeo = new THREE.BoxGeometry(0.035, 0.11, 0.035);
    cdlGeo.translate(0.59, 0.535, dz);
    candleGeos.push(cdlGeo);
    const flGeo = new THREE.BoxGeometry(0.02, 0.03, 0.02);
    flGeo.translate(0.59, 0.605, dz);
    flameGeos.push(flGeo);
  });
  addBatched(candleGeos, doorRed);

  const ash = new THREE.MeshStandardMaterial({ color: 0x2e2c28, roughness: 0.94, metalness: 0.04, clippingPlanes: __bus.clips });
  const cupGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.06, 8);
  cupGeo.translate(0.60, 0.315, 0);
  addBatched([cupGeo], ash);

  [-1, 0, 1].forEach(i => {
    const stGeo = new THREE.BoxGeometry(0.012, 0.20, 0.012);
    stGeo.rotateX(i * 0.10);
    stGeo.translate(0.60, 0.43, i * 0.022);
    woodGeos.push(stGeo);
    const tpGeo = new THREE.BoxGeometry(0.016, 0.016, 0.016);
    tpGeo.translate(0.60, 0.535, i * 0.032);
    flameGeos.push(tpGeo);
  });
  addBatched(woodGeos, woodMat);
  addBatched(flameGeos, sFlame);

  __bus.walkSolids.push({ x: sx - 0.56, z: sz - 0.42, x2: sx + 0.64, z2: sz + 0.42 });
  massCount += 1;
})();

bridgeMat = new THREE.MeshStandardMaterial({ color: 0x5c564e, roughness: 0.8, clippingPlanes: __bus.clips });
// A link is the clear gap between the two faces, plus a bite into each wall.
// Batch all alley skybridges into a single InstancedMesh (15 meshes -> 1 draw call).
bridgeSpans = [];
[[9.75, 1.5, 36, 72], [138.75, 1.5, 42, 74], [180.75, 1.5, 64, 88]].forEach(([sx, width, z0, z1]) => {
  for (let z = z0; z <= z1; z += 14) {
    seatSpan(true, sx, z, width, 4 * FLOOR_H + 0.5);
    seatSpan(true, sx, z, width, 7 * FLOOR_H + 0.5);
  }
});
for (let x = 24; x <= 42; x += 9) seatSpan(false, 90.75, x, 1.5, 6 * FLOOR_H + 0.5);
if (bridgeSpans.length) {
  const bridgeInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bridgeMat, bridgeSpans.length);
  bridgeInst.frustumCulled = false;
  bridgeInst.castShadow = false;
  bridgeInst.receiveShadow = false;
  bridgeInst.userData.pipeAz = new Float32Array(bridgeSpans.length);
  const dummy = new THREE.Object3D();
  bridgeSpans.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    bridgeInst.setMatrixAt(idx, dummy.matrix);
    bridgeInst.userData.pipeAz[idx] = b.az;
  });
  bridgeInst.instanceMatrix.needsUpdate = true;
  city.add(bridgeInst);
}

// Eight municipal standpipes (街喉) & 1980s Hong Kong red pillar fire hydrants (消防栓)
// aligned along the Tung Tau Tsuen Road kerbside (z = -2.48), clear of alley mouths and lamp posts.
(function addNorthKerbWaterFixtures() {
  const KERB_Z = -2.48;
  const dummy = new THREE.Object3D();

  // 1. Eight municipal standpipes moved from mid-sidewalk to the kerb edge (instanced).
  const riserMat = new THREE.MeshStandardMaterial({ map: __bus.pipeStainMap(), color: 0x7c8a7a, metalness: 0.12, roughness: 0.88, clippingPlanes: __bus.clips });
  __bus.attachTriTile(riserMat, 0.28);
  __bus.attachWetFilm(riserMat);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x7a6642, metalness: 0.48, roughness: 0.56, clippingPlanes: __bus.clips });
  __bus.attachWetFilm(brassMat);

  const spPost = new THREE.CylinderGeometry(0.042, 0.050, 0.88, 7);
  spPost.translate(0, 0.44, 0);
  const spBase = new THREE.CylinderGeometry(0.085, 0.095, 0.07, 7);
  spBase.translate(0, 0.035, 0);
  const spCollar = new THREE.CylinderGeometry(0.056, 0.056, 0.04, 7);
  spCollar.translate(0, 0.86, 0);
  const spHead = new THREE.BoxGeometry(0.09, 0.065, 0.09);
  spHead.translate(0, 0.90, -0.02);
  const spBodyGeo = mergeGeos([spPost, spBase, spCollar, spHead]);

  const spValve = new THREE.CylinderGeometry(0.036, 0.036, 0.022, 6);
  spValve.translate(0, 0.955, 0);
  const spSpout = new THREE.CylinderGeometry(0.015, 0.017, 0.13, 6);
  spSpout.rotateX(Math.PI / 2);
  spSpout.translate(0, 0.85, -0.095);
  const spNozzle = new THREE.CylinderGeometry(0.014, 0.016, 0.05, 6);
  spNozzle.translate(0, 0.825, -0.155);
  const spTrimGeo = mergeGeos([spValve, spSpout, spNozzle]);

  const standpipeXs = [24, 44, 68, 86, 112, 124, 156, 178];
  const spBodyMesh = new THREE.InstancedMesh(spBodyGeo, riserMat, standpipeXs.length);
  const spTrimMesh = new THREE.InstancedMesh(spTrimGeo, brassMat, standpipeXs.length);
  spBodyMesh.castShadow = spTrimMesh.castShadow = false;
  spBodyMesh.receiveShadow = spTrimMesh.receiveShadow = true;
  standpipeXs.forEach((x, idx) => {
    dummy.position.set(x, __bus.NORTH_WALK_Y, KERB_Z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    spBodyMesh.setMatrixAt(idx, dummy.matrix);
    spTrimMesh.setMatrixAt(idx, dummy.matrix);
    __bus.walkSolids.push({ x: x - 0.10, z: KERB_Z - 0.10, x2: x + 0.10, z2: KERB_Z + 0.10, r: 0.10 });
  });
  spBodyMesh.instanceMatrix.needsUpdate = true;
  spTrimMesh.instanceMatrix.needsUpdate = true;
  spBodyMesh.userData.northKerb = spTrimMesh.userData.northKerb = 1;
  city.add(spBodyMesh, spTrimMesh);

  // 2. Five authentic 1980s Hong Kong British-colonial red cast-iron pillar fire hydrants.
  const hydrantRedMat = new THREE.MeshStandardMaterial({
    map: __bus.pipeStainMap(), color: 0xb2221c, metalness: 0.16, roughness: 0.72, clippingPlanes: __bus.clips
  });
  __bus.attachTriTile(hydrantRedMat, 0.34);
  __bus.attachWetFilm(hydrantRedMat);
  const hydrantIronMat = new THREE.MeshStandardMaterial({
    color: 0x2c2824, metalness: 0.45, roughness: 0.62, clippingPlanes: __bus.clips
  });
  __bus.attachWetFilm(hydrantIronMat);

  const hyParts = [];
  const hyBase = new THREE.CylinderGeometry(0.145, 0.165, 0.08, 10);
  hyBase.translate(0, 0.04, 0);
  hyParts.push(hyBase);
  const hyFootRing = new THREE.CylinderGeometry(0.125, 0.135, 0.055, 10);
  hyFootRing.translate(0, 0.105, 0);
  hyParts.push(hyFootRing);
  const hyBarrel = new THREE.CylinderGeometry(0.102, 0.116, 0.62, 10);
  hyBarrel.translate(0, 0.44, 0);
  hyParts.push(hyBarrel);
  const hyShoulder = new THREE.CylinderGeometry(0.132, 0.126, 0.05, 10);
  hyShoulder.translate(0, 0.77, 0);
  hyParts.push(hyShoulder);
  const hyDome = new THREE.SphereGeometry(0.112, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52);
  hyDome.translate(0, 0.795, 0);
  hyParts.push(hyDome);
  // Twin side 2.5" hose outlets along the kerb (+X / -X) and front 4" pumper outlet toward road (-Z).
  [-1, 1].forEach(side => {
    const boss = new THREE.CylinderGeometry(0.042, 0.046, 0.09, 8);
    boss.rotateZ(Math.PI / 2);
    boss.translate(side * 0.115, 0.58, 0);
    hyParts.push(boss);
  });
  const frontBoss = new THREE.CylinderGeometry(0.052, 0.056, 0.08, 8);
  frontBoss.rotateX(Math.PI / 2);
  frontBoss.translate(0, 0.52, -0.11);
  hyParts.push(frontBoss);
  const hyBodyGeo = mergeGeos(hyParts);

  const hyTrimParts = [];
  // Top operating spindle nut
  const hyNut = new THREE.CylinderGeometry(0.025, 0.032, 0.055, 5);
  hyNut.translate(0, 0.925, 0);
  hyTrimParts.push(hyNut);
  // Lugged outlet caps
  [-1, 1].forEach(side => {
    const cap = new THREE.CylinderGeometry(0.048, 0.048, 0.035, 6);
    cap.rotateZ(Math.PI / 2);
    cap.translate(side * 0.165, 0.58, 0);
    hyTrimParts.push(cap);
  });
  const frontCap = new THREE.CylinderGeometry(0.060, 0.060, 0.036, 6);
  frontCap.rotateX(Math.PI / 2);
  frontCap.translate(0, 0.52, -0.155);
  hyTrimParts.push(frontCap);
  // Base flange bolts
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    const bolt = new THREE.CylinderGeometry(0.011, 0.011, 0.024, 5);
    bolt.translate(Math.cos(a) * 0.142, 0.088, Math.sin(a) * 0.142);
    hyTrimParts.push(bolt);
  }
  const hyTrimGeo = mergeGeos(hyTrimParts);

  const hydrantXs = [12, 52, 98, 142, 184];
  const hyBodyMesh = new THREE.InstancedMesh(hyBodyGeo, hydrantRedMat, hydrantXs.length);
  const hyTrimMesh = new THREE.InstancedMesh(hyTrimGeo, hydrantIronMat, hydrantXs.length);
  hyBodyMesh.castShadow = hyTrimMesh.castShadow = false;
  hyBodyMesh.receiveShadow = hyTrimMesh.receiveShadow = true;
  hydrantXs.forEach((x, idx) => {
    dummy.position.set(x, __bus.NORTH_WALK_Y, KERB_Z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    hyBodyMesh.setMatrixAt(idx, dummy.matrix);
    hyTrimMesh.setMatrixAt(idx, dummy.matrix);
    __bus.walkSolids.push({ x: x - 0.18, z: KERB_Z - 0.18, x2: x + 0.18, z2: KERB_Z + 0.18, r: 0.18 });
  });
  hyBodyMesh.instanceMatrix.needsUpdate = true;
  hyTrimMesh.instanceMatrix.needsUpdate = true;
  hyBodyMesh.userData.northKerb = hyTrimMesh.userData.northKerb = 1;
  city.add(hyBodyMesh, hyTrimMesh);
})();
      },
      // Stage 6
      () => {
stone = new THREE.MeshStandardMaterial({ color: 0x5a544c, roughness: 0.88, clippingPlanes: __bus.clips });
gate = new THREE.Mesh(new THREE.BoxGeometry(3, 0.12, 1.4), stone);
gate.position.set(104.5, 0.32, 119.2);
gate.userData.street = 1;
city.add(gate);
path = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.2), stone);
path.position.set(104.5, 0.4, 119.5);
path.userData.street = 1;
city.add(path);
      },
      // Stage 7
      () => {
lamps = [];
lampBulbs = [];
// Six alley fittings. The old boxes sat on the lane centreline with nothing
// holding them: a white bar in front of a balcony, and the same bar seen
// from below as a strip up a light well. Each one now bites the nearest
// plaster, in a metal channel. The point light stays with the tube.
fittingWalls = [];
city.updateMatrixWorld(true);
for (let ci = 0; ci < city.children.length; ci++) {
  const o = city.children[ci];
  if (!o.isMesh || !o.geometry || !o.geometry.userData || o.geometry.userData.pack !== 1) continue;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  fittingWalls.push({ mesh: o, box: o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld) });
}
fitRay = new THREE.Raycaster();
fitOrigin = new THREE.Vector3();
fitDir = new THREE.Vector3();
fitBack = new THREE.MeshStandardMaterial({
  color: 0x2a2826, roughness: 0.58, metalness: 0.42, clippingPlanes: __bus.clips
});
[[9.75, 3.2, 48, 0xd7f0e4], [57.75, 2.6, 82, 0xd4eee2], [104.25, 3.6, 100, 0xc5ead2], [138.75, 3.4, 52, 0xb7e2c8], [180.75, 3.2, 72, 0xd7f0e4], [160, 2.4, 95.25, 0xcbe9d8]].forEach(([x, y, z, color]) => {
  const tint = new THREE.Color(color);
  const seat = mountFitting(x, y, z);
  const lamp = new THREE.PointLight(color, 0.62, 16, 1.85);
  lamp.position.set(seat ? seat.x : x, seat ? seat.y : y, seat ? seat.z : z);
  __bus.vfx.add(lamp);
  lamps.push(lamp);
  __bus.rainUniforms.uLampPos.value[lamps.length - 1].copy(lamp.position);
  __bus.rainUniforms.uLampCol.value[lamps.length - 1].copy(lamp.color);
  if (!seat) {
    lampBulbs.push(null);
    return;
  }
  const bulbMat = new THREE.MeshStandardMaterial({
    color: tint.clone(), emissive: tint.clone(), emissiveIntensity: 0.55,
    roughness: 0.34, metalness: 0, clippingPlanes: __bus.clips
  });
  __bus.shopGlow.push({ mat: bulbMat, day: 0.32, night: 1.45 });
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(seat.alongZ ? 0.05 : seat.len, 0.042, seat.alongZ ? seat.len : 0.05),
    bulbMat
  );
  bulb.position.set(seat.x, seat.y, seat.z);
  bulb.userData.tint = tint;
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(seat.alongZ ? 0.028 : seat.len + 0.08, 0.078, seat.alongZ ? seat.len + 0.08 : 0.028),
    fitBack
  );
  back.position.set(seat.bx, seat.y, seat.bz);
  city.add(back);
  city.add(bulb);
  lampBulbs.push(bulb);
});
// Keep fittingWalls until eave drips seat against real wall faces below.
// Tung Tau Tsuen Road only. 1980s Hong Kong galvanised stepped column on the
// north kerb (z = -2.55), angled outreach bracket, and side-entry sodium lantern
// projecting over the near carriageway lane. On at night and in the rain.
streetLamps = { bulbMat: null, count: 0 };
(function addCarriageLamps() {
  const posts = [];
  for (let x = -16; x <= 236; x += 36) posts.push({ x: x, z: -2.55, aim: -1 });
  const REACH = 2.05;
  const POLE_H = 7.45;
  const ARM_RISE = 0.52;
  const HEAD_Y = POLE_H + ARM_RISE;

  // Build merged galvanised column + stepped base + inspection door + angled outreach bracket (1 draw call).
  const colParts = [];
  const basePlinth = new THREE.CylinderGeometry(0.105, 0.118, 0.18, 8);
  basePlinth.translate(0, 0.09, 0);
  colParts.push(basePlinth);
  const lowerShaft = new THREE.CylinderGeometry(0.088, 0.102, 1.25, 8);
  lowerShaft.translate(0, 0.18 + 0.625, 0);
  colParts.push(lowerShaft);
  const doorPlate = new THREE.BoxGeometry(0.082, 0.44, 0.03);
  doorPlate.translate(0, 0.78, 0.092);
  colParts.push(doorPlate);
  const collar = new THREE.CylinderGeometry(0.068, 0.092, 0.12, 8);
  collar.translate(0, 1.49, 0);
  colParts.push(collar);
  const upperShaftH = POLE_H - 1.55;
  const upperShaft = new THREE.CylinderGeometry(0.044, 0.066, upperShaftH, 8);
  upperShaft.translate(0, 1.55 + upperShaftH * 0.5, 0);
  colParts.push(upperShaft);
  const topCap = new THREE.CylinderGeometry(0.052, 0.048, 0.08, 8);
  topCap.translate(0, POLE_H + 0.02, 0);
  colParts.push(topCap);
  // Two-segment curved outreach bracket reaching toward -Z (carriageway), built from exact joint endpoints.
  function cylYZ(y0, z0, y1, z1, rTop, rBot, segs) {
    const dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dy, dz);
    const g = new THREE.CylinderGeometry(rTop, rBot, len, segs);
    // Cylinder starts along +Y; rotateX(-atan2(-dz, dy)) aligns +Y with (0, dy, dz).
    g.rotateX(Math.atan2(dz, dy));
    g.translate(0, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    return g;
  }
  const j0Y = POLE_H - 0.04, j0Z = 0;
  const j1Y = j0Y + ARM_RISE * 0.76, j1Z = -REACH * 0.54;
  const j2Y = HEAD_Y - 0.02, j2Z = -REACH;
  colParts.push(cylYZ(j0Y, j0Z, j1Y, j1Z, 0.028, 0.034, 7));
  colParts.push(cylYZ(j1Y, j1Z, j2Y, j2Z, 0.025, 0.028, 7));
  // Diagonal stay brace from lower pole shaft up into arm1
  colParts.push(cylYZ(POLE_H - 0.52, -0.04, j0Y + ARM_RISE * 0.36, -REACH * 0.26, 0.015, 0.016, 6));
  const columnGeo = mergeGeos(colParts);

  // Side-entry 1980s HK lantern hood + spigot sleeve joined directly onto the arm tip (zero gap).
  const headParts = [];
  const spigot = new THREE.CylinderGeometry(0.036, 0.038, 0.16, 7);
  spigot.rotateX(Math.PI * 0.5);
  spigot.translate(0, 0.0, 0.24);
  headParts.push(spigot);
  const hoodBack = new THREE.BoxGeometry(0.21, 0.095, 0.32);
  hoodBack.translate(0, 0.02, 0.04);
  headParts.push(hoodBack);
  const hoodNose = new THREE.BoxGeometry(0.24, 0.08, 0.26);
  hoodNose.translate(0, 0.012, -0.18);
  headParts.push(hoodNose);
  const hoodCrown = new THREE.BoxGeometry(0.18, 0.04, 0.46);
  hoodCrown.translate(0, 0.068, -0.06);
  headParts.push(hoodCrown);
  const headGeo = mergeGeos(headParts);

  // Curved translucent acrylic diffuser bowl seated flush under the lantern hood.
  const bulbGeo = new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  bulbGeo.scale(0.92, 0.62, 1.95);
  bulbGeo.translate(0, -0.028, -0.12);

  // Soft radial-gradient crossed-plane halo (no boxy edges).
  const haloCanvas = document.createElement("canvas");
  haloCanvas.width = 64;
  haloCanvas.height = 64;
  const hg = haloCanvas.getContext("2d");
  const grad = hg.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, "rgba(255, 226, 170, 0.95)");
  grad.addColorStop(0.35, "rgba(255, 188, 104, 0.42)");
  grad.addColorStop(1.0, "rgba(255, 160, 72, 0.0)");
  hg.fillStyle = grad;
  hg.fillRect(0, 0, 64, 64);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  haloTex.encoding = THREE.sRGBEncoding;
  const hPlane1 = new THREE.PlaneGeometry(1.15, 0.85);
  const hPlane2 = new THREE.PlaneGeometry(1.15, 0.85);
  hPlane2.rotateY(Math.PI * 0.5);
  const haloGeo = mergeGeos([hPlane1, hPlane2]);

  const metal = new THREE.MeshStandardMaterial({ color: 0xaab0b4, roughness: 0.48, metalness: 0.58 });
  __bus.attachWetFilm(metal);
  const housing = new THREE.MeshStandardMaterial({ color: 0x7e858a, roughness: 0.52, metalness: 0.46 });
  __bus.attachWetFilm(housing);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x161412 });
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex, color: 0xffd28a, transparent: true, opacity: 0,
    depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
  });
  streetLamps.bulbMat = bulbMat;
  streetLamps.haloMat = haloMat;
  const count = posts.length;
  const column = new THREE.InstancedMesh(columnGeo, metal, count);
  const head = new THREE.InstancedMesh(headGeo, housing, count);
  const bulb = new THREE.InstancedMesh(bulbGeo, bulbMat, count);
  const halo = new THREE.InstancedMesh(haloGeo, haloMat, count);
  const dummy = new THREE.Object3D();
  posts.forEach((post, n) => {
    const baseY = __bus.NORTH_WALK_Y;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(post.x, baseY, post.z);
    dummy.updateMatrix();
    column.setMatrixAt(n, dummy.matrix);

    const hz = post.z + post.aim * REACH;
    dummy.rotation.set(post.aim * 0.14, 0, 0);
    dummy.position.set(post.x, baseY + HEAD_Y - 0.02, hz - 0.14);
    dummy.updateMatrix();
    head.setMatrixAt(n, dummy.matrix);
    bulb.setMatrixAt(n, dummy.matrix);

    dummy.rotation.set(0, 0, 0);
    dummy.position.set(post.x, baseY + HEAD_Y - 0.12, hz - 0.24);
    dummy.updateMatrix();
    halo.setMatrixAt(n, dummy.matrix);

    const lx = post.x;
    const ly = baseY + HEAD_Y - 0.28;
    const lz = hz - 0.24;
    if (n < __bus.roadCast.streetPos.value.length) {
      __bus.roadCast.streetPos.value[n].set(lx + SHEAR_K * lz, ly, lz);
    }
    if (tier > 0) {
      const light = new THREE.PointLight(0xffc982, 0, 22, 2);
      light.position.set(lx, ly, lz);
      light.userData.gain = 4.0;
      light.userData.reach = 18;
      light.userData.reachGrow = 6;
      light.userData.nightOnly = 1;
      __bus.vfx.add(light);
      lamps.push(light);
    }
  });
  streetLamps.meshes = [column, head, bulb, halo];
  streetLamps.meshes.forEach(mesh => {
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.northKerb = 2;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.userData.keepShear = true;
    __bus.vfx.add(mesh);
  });
  streetLamps.posts = posts;
  streetLamps.count = count;
})();
hemi = scene.children.find(o => o.isHemisphereLight);
laundry = [];
laundryWire = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.55, metalness: 0.45 });
[[9.75, 8, 52, 0], [57.75, 11, 84, 0], [138.75, 9, 58, 0], [36, 7, 90.75, 1]].forEach(([x, y, z, turn], i) => {
  const ns = turn === 0;
  const g = laneSpan(ns, ns ? x : z, ns ? z : x, 1.8, 0.3);
  if (!g) return;
  const wire = new THREE.Mesh(
    new THREE.BoxGeometry(ns ? g.span : 0.015, 0.015, ns ? 0.015 : g.span),
    laundryWire
  );
  wire.position.set(g.x, y + 0.92, g.z);
  wire.userData = { street: 1, squareZ: g.az };
  city.add(wire);
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(1.4, g.span - 0.2), 1.8),
    new THREE.MeshStandardMaterial({
      map: __bus.clothWearMap(), color: [0x6a4038, 0x5c584e, 0x4a6064, 0x6a5838][i],
      side: THREE.DoubleSide, roughness: 0.94
    })
  );
  cloth.position.set(g.x, y, g.z);
  cloth.rotation.y = turn ? Math.PI / 2 : 0;
  cloth.userData = { x: g.x, y, z: g.z, phase: i, live: 1, street: 1, squareZ: g.az };
  __bus.vfx.add(cloth);
  laundry.push(cloth);
});
      },
      // Stage 8
      () => {
fittingWalls.length = 0;
winHosts = [];
winSeen = new Set();
pickables.forEach(mesh => {
  const u = mesh.userData;
  // Skip the one-storey halls only. Tenements on 天后廟街 are zone "temple" too,
  // and that band is the north cliff — the photographed face of cages.
  if (!u || winSeen.has(u) || !(u.floors > 1) || u.hall) return;
  if (typeof u.x !== "number" || typeof u.w !== "number" || typeof u.d !== "number") return;
  if (u.w < 1.8 || u.d < 1.8) return;
  winSeen.add(u);
  winHosts.push(u);
});
// Outer walls, from photographs of about 1987 (Girard’s Tung Tau Tsuen Road facade,
// Suddaby from the same road). Window units, cage grilles, bamboo poles and downpipes
// sit on the perimeter, where there was air. The dark core does not grow them.
// Each floor keeps its own bay grid. The cage, the glass, the night light
// and the window unit all use that floor's openings.
OPEN_YC = 1.28;
sharedAcMat = null, sharedGrilleMat = null, sharedGrilleMats = null, sharedBambooMat = null, sharedClothColors = null;
dressPerimeter();
// Bamboo scaffolds on a few alley and outer faces, the repair frames in the 1980s photographs.
// The bay stays off the walking line. A lane under about two metres is left clear.
// Each bay is remembered so a cage on that patch can be taken down. The window stays.
scaffoldFaces = [];
dressScaffold();
dressCages();
// Perimeter bamboo laundry poles placed after cages & scaffolds: anchored inside uncaged outer
// windows or lashed cleanly onto outer balcony rails, with top-pivoted cloths aligned along the pole.
(function dressPerimeterPoles() {
  if (!sharedBambooMat || !sharedClothColors) return;
  const ops = dressCages.openings || [];
  const poleGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.24, 5);
  const clothGeo = new THREE.PlaneGeometry(0.42, 0.78);
  clothGeo.translate(0, -0.39, 0);
  const done = new Set();
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (!op.outer) continue;
    if (op.f !== 3 && op.f !== 7 && op.f !== 11) continue;
    const key = op.hi + ":" + op.face + ":" + op.f;
    if (done.has(key)) continue;
    const rng = roofRand(op.wall + op.along * 0.25, op.y, 0x901e + op.hi * 7 + op.f);
    if (rng() < 0.72) continue;
    // Skip any window covered by a bamboo scaffold.
    let inScaf = false;
    for (let s = 0; s < scaffoldFaces.length; s++) {
      const sc = scaffoldFaces[s];
      if (sc.hi === op.hi && sc.face === op.face && op.along >= sc.a0 - 0.3 && op.along <= sc.a1 + 0.3 && op.y >= sc.y0 && op.y <= sc.y1) {
        inScaf = true; break;
      }
    }
    if (inScaf) continue;
    // Anchor inside uncaged window frame, or project outward from the front rail of a deep/laundry cage.
    if (op.cage && op.kind !== "laundry" && op.kind !== "deep") continue;
    done.add(key);
    const ns = op.ns;
    const dir = op.dir;
    const seat = -(op.plaster == null ? 0.28 : op.plaster);
    const startOut = op.cage ? (op.shell + op.deep - 0.18) : (seat - 0.12);
    const len = 1.24;
    const midOut = startOut + len * 0.5;
    const py = op.y + 0.12;
    const px = ns ? op.along : op.wall + dir[0] * midOut;
    const pz = ns ? op.wall + dir[1] * midOut : op.along;
    const pole = new THREE.Mesh(poleGeo, sharedBambooMat);
    if (ns) pole.rotation.x = Math.PI / 2;
    else pole.rotation.z = Math.PI / 2;
    pole.position.set(px, py, pz);
    pole.userData = { squareZ: op.az };
    pole.castShadow = false;
    city.add(pole);
    for (let c = 0; c < 2; c++) {
      const cOut = startOut + 0.38 + c * 0.48;
      const cx = ns ? op.along : op.wall + dir[0] * cOut;
      const cz = ns ? op.wall + dir[1] * cOut : op.along;
      const cloth = new THREE.Mesh(clothGeo, sharedClothColors[(op.hi + op.f + c) % sharedClothColors.length]);
      cloth.position.set(cx, py, cz);
      // Width runs along the pole axis so both garments hang side-by-side along the bamboo pole.
      cloth.rotation.y = ns ? Math.PI / 2 : 0;
      cloth.userData = { x: cx, y: py, z: cz, phase: op.hi * 0.3 + op.f + c, live: 1, hinged: 1, squareZ: op.az };
      cloth.castShadow = false;
      __bus.vfx.add(cloth);
      laundry.push(cloth);
    }
  }
})();
separateBladesFromCages();
winPos = [], winUv = [], winAz = [], winRGB = [], winPhase = [], winMood = [];
WIN_LIGHT_CELL = 12;
winLightGrid = new Map();
winLightId = 0;
glassQ = [], rainQ = [], frameQ = [], acQ = [];
grilleQ = sharedGrilleMats ? sharedGrilleMats.map(function () { return []; }) : [];
yawOf = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 };
dressCages.openings.forEach(op => {
  const { face, ns, along, wall, dir, y, w, h, hi, b, f, north, outer, faceCode, plaster } = op;
  // The plaster is set back from the lot line. The window sits on that face,
  // a centimetre or two proud so it does not fight the wall.
  const seat = -(plaster == null ? 0.28 : plaster);
  const x = ns ? along : wall + dir[0] * (seat + 0.02);
  const z = ns ? wall + dir[1] * (seat + 0.02) : along;
  const yaw = yawOf[face];
  frameQ.push({
    x: ns ? along : wall + dir[0] * (seat + 0.008),
    y, z: ns ? wall + dir[1] * (seat + 0.008) : along,
    sx: w + 0.12, sy: h + 0.12, yaw, az: op.az
  });
  if (w > 1.15) {
    const panes = Math.max(2, Math.round(w / 0.7));
    const mullion = seat + 0.03;
    for (let m = 1; m < panes; m++) {
      const shift = m / panes * w - w * 0.5;
      frameQ.push({
        x: ns ? along + shift : wall + dir[0] * mullion,
        y, z: ns ? wall + dir[1] * mullion : along + shift,
        sx: 0.045, sy: h * 0.92, yaw, az: op.az
      });
    }
    frameQ.push({
      x: ns ? along : wall + dir[0] * mullion,
      y, z: ns ? wall + dir[1] * mullion : along,
      sx: Math.max(0.2, w - 0.12), sy: 0.04, yaw, az: op.az
    });
  }
  const salt = b * 13 + f * 5 + hi * 3 + faceCode * 7;
  const warm = __bus.u01(salt, 92);
  const hole = __bus.u01(salt, 94);
  // Most openings are a dark room behind filmed glass. A few keep a pale
  // curtain or a sheet of paper, which is what reads from the street by day.
  const curtained = hole < 0.16;
  let variant = (__bus.u01(salt, 91) * 6) | 0;
  if (curtained) variant = __bus.u01(salt, 96) < 0.5 ? 0 : 3;
  else if (variant === 0 || variant === 3) {
    const pick = (__bus.u01(salt, 97) * 4) | 0;
    variant = pick < 2 ? pick + 1 : pick + 2;
  }
  const soil = curtained ? 1.08 + __bus.u01(salt, 95) * 0.22 : 0.52 + __bus.u01(salt, 95) * 0.26;
  const cool = curtained ? 0.06 : 0.28 + (1 - warm) * 0.35;
  glassQ.push({
    x, y, z, sx: w, sy: h, yaw, az: op.az, variant,
    tint: [
      Math.min(1.35, soil * (0.84 + warm * 0.1)),
      Math.min(1.35, soil * (0.88 + cool * 0.04)),
      Math.min(1.35, soil * (0.8 + cool * 0.14))
    ]
  });
  // Sit droplets directly on the lit pane (seat + 0.052), behind the iron security grille (seat + 0.065).
  rainQ.push({
    x: x + (ns ? 0 : dir[0] * 0.032),
    y, z: z + (ns ? dir[1] * 0.032 : 0),
    sx: w, sy: h, yaw, az: op.az
  });
  const glow = seat + 0.045;
  const gx = ns ? along : wall + dir[0] * glow;
  const gz = ns ? wall + dir[1] * glow : along;
  const faceId = face === "n" ? 0 : face === "s" ? 1 : face === "w" ? 2 : 3;
  const hw = w / 2, hh = h / 2;
  const hue = __bus.u01(b * 5 + f, hi + faceId * 3 + 29);
  let r, g, bcol;
  if (f <= 2) {
    if (hue < 0.48) { r = 1; g = 0.74; bcol = 0.36; }
    else if (hue < 0.76) { r = 1; g = 0.92; bcol = 0.72; }
    else if (hue < 0.92) { r = 0.82; g = 0.92; bcol = 1; }
    else { r = 0.72; g = 0.96; bcol = 0.78; }
  } else if (hue < 0.74) { r = 1; g = 0.70; bcol = 0.30; }
  else if (hue < 0.90) { r = 1; g = 0.88; bcol = 0.64; }
  else if (hue < 0.97) { r = 0.78; g = 0.88; bcol = 1; }
  else { r = 0.70; g = 0.96; bcol = 0.76; }
  const gain = 0.74 + __bus.u01(b * 3 + f, hi + 53) * 0.26;
  r *= gain; g *= gain; bcol *= gain;
  const moodRoll = __bus.u01(b + f * 3, hi + faceId + 41);
  const mood = moodRoll > 0.92 ? 2 : moodRoll > 0.78 ? 1 : 0;
  const phase = __bus.u01(b + f, hi + faceId * 11 + 7) * 6.2832;
  // Ensure strict outward counter-clockwise winding on all 4 cardinal faces so FrontSide culls back faces cleanly.
  const flipFace = (faceId === 0 || faceId === 3);
  const x0 = faceId < 2 ? (flipFace ? gx + hw : gx - hw) : gx;
  const x1 = faceId < 2 ? (flipFace ? gx - hw : gx + hw) : gx;
  const z0 = faceId < 2 ? gz : (flipFace ? gz + hw : gz - hw);
  const z1 = faceId < 2 ? gz : (flipFace ? gz - hw : gz + hw);
  const y0 = y - hh, y1 = y + hh;
  winPos.push(
    x0, y0, z0, x1, y0, z1, x1, y1, z1,
    x0, y0, z0, x1, y1, z1, x0, y1, z0
  );
  winUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  for (let k = 0; k < 6; k++) {
    winRGB.push(r, g, bcol);
    winPhase.push(phase);
    winMood.push(mood);
    winAz.push(op.az);
  }
  if (y <= 15.5 && winRoomHash(phase) >= 0.32) {
    const wx = gx + (ns ? 0 : dir[0] * 0.38);
    const wz = gz + (ns ? dir[1] * 0.38 : 0);
    const ck = __bus.gridKey2D(Math.floor(wx / WIN_LIGHT_CELL), Math.floor(wz / WIN_LIGHT_CELL));
    let wBucket = winLightGrid.get(ck);
    if (!wBucket) winLightGrid.set(ck, wBucket = []);
    wBucket.push({
      id: "w" + (winLightId++),
      x: wx, y: y, z: wz,
      r: r, g: g, b: bcol,
      phase: phase, mood: mood,
      flicker: winRoomHash(phase + 9.1),
      gain: 0.5 + winRoomHash(phase + 3.4) * 0.7
    });
  }
  const panes = w > 1.15 ? Math.max(2, Math.round(w / 0.7)) : 1;
  const paneW = w / panes;
  let acPane = -1;
  let acTopY = 0;
  if (outer && sharedAcMat && (!op.cage || op.deep >= 0.38) && __bus.u01(b + 11, hi + faceCode) < (north ? 0.48 : 0.28) && __bus.u01(b * 5 + f, hi + 70) < 0.55) {
    const side = __bus.u01(b + f, hi + 21) < 0.5 ? -1 : 1;
    acPane = panes === 1 ? 0 : (side < 0 ? 0 : panes - 1);
    const acShift = panes === 1 ? (side * Math.min(0.06, Math.max(0, w * 0.5 - 0.24))) : ((acPane + 0.5) / panes * w - w * 0.5);
    const acOut = seat + 0.16;
    const acY = y - h * 0.5 + 0.16;
    acTopY = acY + 0.16;
    acQ.push({
      x: ns ? along + acShift : wall + dir[0] * acOut,
      y: acY,
      z: ns ? wall + dir[1] * acOut : along + acShift,
      yaw: yaw, az: op.az
    });
  }
  // A bar guard on the window, just in front of the glass. When an AC unit sits in the lower
  // corner of a pane, trim that pane's grille cleanly above the AC box so bars never slice it.
  const guardP = outer ? 1 : 0.9;
  if (sharedGrilleMats && __bus.u01(b * 9 + f, hi + faceCode + 27) < guardP) {
    const fr = __bus.u01(hi, 41);
    let fam = fr < 0.36 ? 0 : fr < 0.52 ? 1 : fr < 0.66 ? 2 : fr < 0.78 ? 3 : fr < 0.90 ? 4 : 5;
    if (fam === 0 && f <= 2 && __bus.u01(b + f, hi + faceCode + 53) < 0.62) fam = 3;
    const blockVar = __bus.u01(hi, 43) < 0.5 ? 0 : 1;
    const variant = __bus.u01(b * 5 + f, hi + faceCode + 17) < 0.22 ? 1 - blockVar : blockVar;
    const paints = [
      [0.32, 0.28, 0.25],
      [0.78, 0.42, 0.26],
      [0.52, 0.70, 0.54],
      [0.86, 0.82, 0.72],
      [0.52, 0.66, 0.76],
      [0.50, 0.34, 0.26]
    ];
    const pr = __bus.u01(hi, 47);
    let pi = pr < 0.30 ? 0 : pr < 0.52 ? 1 : pr < 0.70 ? 2 : pr < 0.84 ? 3 : pr < 0.94 ? 4 : 5;
    if (__bus.u01(b * 3 + f, hi + faceCode + 59) < 0.16) pi = 1;
    const j = 0.84 + __bus.u01(b + f * 2, hi + faceCode + 61) * 0.28;
    const tone = paints[pi];
    const gOut = seat + 0.065;
    for (let m = 0; m < panes; m++) {
      const shift = panes === 1 ? 0 : (m + 0.5) / panes * w - w * 0.5;
      let gy = y;
      let gh = h + 0.1;
      if (m === acPane) {
        const gTop = y + h * 0.5 + 0.05;
        const gBot = acTopY;
        if (gTop - gBot < 0.22) continue;
        gh = gTop - gBot;
        gy = (gBot + gTop) * 0.5;
      }
      grilleQ[fam * 2 + variant].push({
        x: ns ? along + shift : wall + dir[0] * gOut,
        y: gy, z: ns ? wall + dir[1] * gOut : along + shift,
        sx: panes === 1 ? w + 0.1 : paneW + 0.04,
        sy: gh, yaw, az: op.az,
        tint: [tone[0] * j, tone[1] * j, tone[2] * j]
      });
    }
  }
});
dayPlane = new THREE.PlaneGeometry(1, 1);
paneBins = [[], [], [], [], [], []];
glassQ.forEach(it => { paneBins[it.variant] && paneBins[it.variant].push(it); });
paneBins.forEach((bin, v) => {
  if (!bin.length) return;
  const maps = agedPaneMaps(v + 1);
  const glassMat = new THREE.MeshStandardMaterial({
    map: maps.map, color: 0xffffff,
    roughness: 0.72, metalness: 0.05, clippingPlanes: __bus.clips
  });
  __bus.attachPlaneAspect(glassMat, 160 / 256, 0);
  __bus.attachWetFilm(glassMat);
  fillInst(dayPlane, glassMat, bin, placeOpening);
});
if (rainQ.length) {
  const rainMat = new THREE.MeshStandardMaterial({
    color: 0xd5e2e8, roughness: 0.14, metalness: 0.02,
    transparent: true, depthWrite: false, clippingPlanes: __bus.clips
  });
  __bus.attachPaneRain(rainMat, 1, true);
  const rainMesh = fillInst(dayPlane, rainMat, rainQ, placeOpening);
  city.traverse(obj => {
    if (obj.isInstancedMesh && obj.material === rainMat) obj.renderOrder = 4;
  });
  if (rainMesh) rainMesh.renderOrder = 4;
}
frameMat = new THREE.MeshStandardMaterial({
  map: (function () {
    const S = 64;
    const c = document.createElement("canvas");
    c.width = S; c.height = S;
    const g = c.getContext("2d");
    g.fillStyle = "#6e7870";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 48; i++) {
      const x = (i * 17) % S;
      const y = (i * 29) % S;
      const rust = i % 4 === 0;
      g.fillStyle = rust ? "rgba(124,64,30,0.8)" : (i % 3 ? "rgba(36,34,30,0.4)" : "rgba(190,182,164,0.28)");
      g.fillRect(x, y, 3 + (i % 3), 2 + (i % 4));
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  })(),
  color: 0xffffff, roughness: 0.9, metalness: 0.08, clippingPlanes: __bus.clips
});
__bus.attachFrameRim(frameMat);
__bus.attachWetFilm(frameMat);
fillInst(dayPlane, frameMat, frameQ, placeOpening);
if (sharedAcMat) {
  // Realistic 1980s HK window AC casing (0.46 x 0.30 x 0.34 m) + paired underside steel angle brackets.
  const acGeo = new THREE.BoxGeometry(0.46, 0.30, 0.34);
  const acPos = acGeo.attributes.position;
  const acNrm = acGeo.attributes.normal;
  const acUv = acGeo.attributes.uv;
  let acHx = 0, acHy = 0, acHz = 0;
  for (let i = 0; i < acPos.count; i++) {
    acHx = Math.max(acHx, Math.abs(acPos.getX(i)));
    acHy = Math.max(acHy, Math.abs(acPos.getY(i)));
    acHz = Math.max(acHz, Math.abs(acPos.getZ(i)));
  }
  const acAspect = 64 / 32;
  for (let i = 0; i < acPos.count; i++) {
    const ax = Math.abs(acNrm.getX(i)), ay = Math.abs(acNrm.getY(i)), az = Math.abs(acNrm.getZ(i));
    const fw = (ax >= ay && ax >= az) ? acHz * 2 : (ay >= az ? acHx * 2 : acHx * 2);
    const fh = (ax >= ay && ax >= az) ? acHy * 2 : (ay >= az ? acHz * 2 : acHy * 2);
    const faceA = fw / Math.max(fh, 1e-4);
    let u = acUv.getX(i), v = acUv.getY(i);
    if (faceA > acAspect) u = (u - 0.5) / (acAspect / faceA) + 0.5;
    else v = (v - 0.5) / (faceA / acAspect) + 0.5;
    acUv.setXY(i, u, v);
  }
  acUv.needsUpdate = true;
  sharedAcMat.map.wrapS = sharedAcMat.map.wrapT = THREE.ClampToEdgeWrapping;
  const acBrGeos = [];
  [-0.17, 0.17].forEach(bx => {
    const arm = new THREE.BoxGeometry(0.026, 0.024, 0.30);
    arm.translate(bx, -0.162, -0.02);
    acBrGeos.push(arm);
    const cleat = new THREE.BoxGeometry(0.026, 0.16, 0.026);
    cleat.translate(bx, -0.23, -0.157);
    acBrGeos.push(cleat);
  });
  const acBrGeo = mergeGeos(acBrGeos);
  const placeAc = (o, it) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.y = it.yaw;
  };
  fillInst(acGeo, sharedAcMat, acQ, placeAc);
  fillInst(acBrGeo, __bus.shopFinish.metal, acQ, placeAc);
}
if (sharedGrilleMats) {
  for (let gi = 0; gi < sharedGrilleMats.length; gi++) {
    if (grilleQ[gi] && grilleQ[gi].length) fillInst(dayPlane, sharedGrilleMats[gi], grilleQ[gi], placeOpening);
  }
}
for (let i = 0; i < winPos.length; i += 3) {
  const az = winAz[i / 3];
  if (az != null) winPos[i] += SHEAR_K * (az - winPos[i + 2]);
}
// One mesh of every pane shaded the whole city, including rooms behind the
// camera. Blocks of about thirty-six metres cull on their own. The panes,
// the colours and the shader are the ones the street already had.
WIN_CELL = 36;
winChunkMap = new Map();
winPaneCount = (winPos.length / 18) | 0;
for (let p = 0; p < winPaneCount; p++) {
  const b = p * 18;
  let cx = 0, cz = 0;
  for (let v = 0; v < 6; v++) {
    cx += winPos[b + v * 3];
    cz += winPos[b + v * 3 + 2];
  }
  const key = ((cx / (6 * WIN_CELL)) | 0) + ":" + ((cz / (6 * WIN_CELL)) | 0);
  let list = winChunkMap.get(key);
  if (!list) winChunkMap.set(key, list = []);
  list.push(p);
}
winChunks = [];
winChunkMap.forEach(function (list) {
  const n = list.length;
  const pos = new Float32Array(n * 18);
  const uv = new Float32Array(n * 12);
  const col = new Float32Array(n * 18);
  const phase = new Float32Array(n * 6);
  const mood = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const p = list[i];
    const b = p * 18;
    const ub = p * 12;
    const pb = p * 6;
    const o = i * 18;
    const ou = i * 12;
    const op = i * 6;
    for (let k = 0; k < 18; k++) {
      pos[o + k] = winPos[b + k];
      col[o + k] = winRGB[b + k];
    }
    for (let k = 0; k < 12; k++) uv[ou + k] = winUv[ub + k];
    for (let k = 0; k < 6; k++) {
      phase[op + k] = winPhase[pb + k];
      mood[op + k] = winMood[pb + k];
    }
  }
  winChunks.push({ pos: pos, uv: uv, col: col, phase: phase, mood: mood });
});
winChunkMap.clear();
winPos.length = 0;
winUv.length = 0;
winRGB.length = 0;
winPhase.length = 0;
winMood.length = 0;
winAz.length = 0;
glassQ.length = 0;
rainQ.length = 0;
frameQ.length = 0;
acQ.length = 0;
for (let qi = 0; qi < grilleQ.length; qi++) grilleQ[qi].length = 0;
for (let qi = 0; qi < paneBins.length; qi++) paneBins[qi].length = 0;
dressCages.openings = null;
dressCages.sockets = null;
winMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uLevel: { value: 1 },
    fogColor: { value: new THREE.Color() },
    fogNear: { value: 1 },
    fogFar: { value: 2000 }
  },
  vertexShader: [
    "#include <clipping_planes_pars_vertex>",
    "#include <fog_pars_vertex>",
    "attribute vec3 color;",
    "attribute float phase;",
    "attribute float mood;",
    "varying vec3 vColor;",
    "varying vec2 vUv;",
    "varying float vGlow;",
    "varying float vPhase;",
    "uniform float uTime;",
    "uniform float uLevel;",
    "void main() {",
    "  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);",
    "  gl_Position = projectionMatrix * mvPosition;",
    "  #include <clipping_planes_vertex>",
    "  #include <fog_vertex>",
    "  float pulse = 0.98 + 0.02 * sin(uTime * 0.2 + phase);",
    "  if (mood > 1.5) pulse = sin(uTime * 2.4 + phase) > 0.72 ? 0.45 : 1.0;",
    "  else if (mood > 0.5) pulse = 0.94 + 0.06 * sin(uTime * 0.3 + phase);",
    "  vColor = color * pulse;",
    "  vUv = uv;",
    "  vPhase = phase;",
    "  vGlow = clamp(uLevel, 0.0, 1.0);",
    "}"
  ].join("\n"),
  fragmentShader: [
    "#include <clipping_planes_pars_fragment>",
    "#include <fog_pars_fragment>",
    "varying vec3 vColor;",
    "varying vec2 vUv;",
    "varying float vGlow;",
    "varying float vPhase;",
    "uniform float uTime;",
    "float roomHash(float n) {",
    "  return fract(sin(n * 127.1) * 43758.5453);",
    "}",
    "void main() {",
    "  #include <clipping_planes_fragment>",
    "  float glow = smoothstep(0.08, 0.72, vGlow);",
    "  if (glow < 0.004) discard;",
    "  float on = roomHash(vPhase);",
    "  if (on < 0.32) discard;",
    "  float flicker = roomHash(vPhase + 9.1);",
    "  float shut = sin(uTime * (0.08 + flicker * 0.12) + vPhase * 3.7);",
    "  if (flicker > 0.7 && shut > 0.55) discard;",
    "  float edge = max(",
    "    max(smoothstep(0.055, 0.012, vUv.x), smoothstep(0.055, 0.012, 1.0 - vUv.x)),",
    "    max(smoothstep(0.07, 0.016, vUv.y), smoothstep(0.07, 0.016, 1.0 - vUv.y))",
    "  );",
    "  float kind = roomHash(vPhase + 1.7);",
    "  float gain = 0.5 + roomHash(vPhase + 3.4) * 0.7;",
    "  float along = smoothstep(0.07, 0.14, vUv.x) * smoothstep(0.93, 0.86, vUv.x);",
    "  float tubeY = 0.62 + roomHash(vPhase + 2.2) * 0.14;",
    "  float dy = vUv.y - tubeY;",
    "  float core = along * smoothstep(0.02, 0.002, abs(dy));",
    "  float halo = along * exp(-dy * dy * 220.0);",
    "  float tube2y = tubeY - 0.16;",
    "  float second = step(0.52, roomHash(vPhase + 4.0));",
    "  float dy2 = vUv.y - tube2y;",
    "  float core2 = along * smoothstep(0.014, 0.002, abs(dy2)) * second;",
    "  float halo2 = along * exp(-dy2 * dy2 * 260.0) * second;",
    "  vec3 room = vec3(0.0);",
    "  float lamp = 0.0;",
    "  if (kind < 0.34) {",
    "    float wash = smoothstep(0.03, 0.14, vUv.y) * smoothstep(0.98, 0.72, vUv.y);",
    "    wash *= smoothstep(0.025, 0.1, vUv.x) * smoothstep(0.975, 0.9, vUv.x);",
    "    vec3 warm = vec3(1.4, 0.9, 0.5);",
    "    vec3 cool = vec3(0.82, 0.94, 1.18);",
    "    vec3 tone = mix(warm, cool, step(0.18, kind));",
    "    tone = mix(tone, vColor, 0.2);",
    "    float ceiling = smoothstep(0.35, 0.88, vUv.y);",
    "    float rail = smoothstep(0.014, 0.0, abs(vUv.y - 0.8));",
    "    room = tone * (0.62 + ceiling * 0.75) * wash;",
    "    room *= 1.0 - rail * 0.45;",
    "    lamp = wash * (0.85 + ceiling * 0.35);",
    "  } else if (kind < 0.72) {",
    "    vec3 phosphor = vec3(1.15, 1.18, 1.02);",
    "    vec3 spill = vec3(0.38, 0.52, 0.34);",
    "    room = phosphor * (core + core2 * 0.8) + spill * (halo * 0.42 + halo2 * 0.28);",
    "    float under = exp(-max(tubeY - vUv.y, 0.0) * 4.5) * along;",
    "    room += spill * under * 0.12;",
    "    lamp = max(max(core, core2), max(halo, halo2) * 0.55 + under * 0.15);",
    "  } else if (kind < 0.9) {",
    "    float bx = 0.3 + roomHash(vPhase + 5.1) * 0.4;",
    "    float by = 0.58 + roomHash(vPhase + 5.7) * 0.2;",
    "    vec2 q = vec2((vUv.x - bx) * 1.35, vUv.y - by);",
    "    float r2 = dot(q, q);",
    "    float bulb = smoothstep(0.008, 0.0, r2);",
    "    float pool = exp(-r2 * 36.0);",
    "    room = vec3(1.45, 1.02, 0.48) * mix(vec3(1.0), vColor, 0.22) * bulb + vec3(0.62, 0.26, 0.06) * pool * 0.5;",
    "    lamp = max(bulb, pool * 0.45);",
    "  } else {",
    "    float x0 = 0.24 + roomHash(vPhase + 6.0) * 0.52;",
    "    float slit = smoothstep(0.035, 0.0, abs(vUv.x - x0));",
    "    slit *= smoothstep(0.12, 0.28, vUv.y) * smoothstep(0.82, 0.55, vUv.y);",
    "    room = vec3(0.9, 0.48, 0.16) * slit;",
    "    lamp = slit * 0.85;",
    "  }",
    "  room *= gain * mix(0.42, 1.0, smoothstep(0.02, 0.4, vUv.y));",
    "  room *= mix(1.0, 0.04, edge);",
    "  float a = glow * lamp * mix(1.0, 0.0, edge);",
    "  if (a < 0.02) discard;",
    "  gl_FragColor = vec4(room, clamp(a, 0.0, 0.86));",
    "  #include <tonemapping_fragment>",
    "  #include <encodings_fragment>",
    "  #include <fog_fragment>",
    "  #ifdef USE_FOG",
    "    gl_FragColor.a *= (1.0 - fogFactor * 0.88);",
    "  #endif",
    "}"
  ].join("\n"),
  side: THREE.FrontSide,
  fog: true,
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
  clipping: true,
  clippingPlanes: __bus.clips
});
windows = new THREE.Group();
windows.userData.panes = winPaneCount;
windows.userData.winMat = winMat;
windows.visible = false;
for (let ci = 0; ci < winChunks.length; ci++) {
  const src = winChunks[ci];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(src.pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(src.uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(src.col, 3));
  geo.setAttribute("phase", new THREE.BufferAttribute(src.phase, 1));
  geo.setAttribute("mood", new THREE.BufferAttribute(src.mood, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, winMat);
  mesh.frustumCulled = true;
  windows.add(mesh);
  winChunks[ci] = null;
}
winChunks.length = 0;
__bus.vfx.add(windows);
      },
      // Stage 9
      () => {
if (streetLamps.posts) {
  streetLamps.posts.forEach(p => {
    const wx = p.x + SHEAR_K * p.z;
    __bus.walkSolids.push({ wx: wx - 0.11, wx2: wx + 0.11, z: p.z - 0.11, z2: p.z + 0.11, wcx: wx, cz: p.z, r: 0.11 });
  });
  __bus.buildWalkSolidGrid();
}
city.children.forEach(obj => {
  if (!obj || (obj.userData && (obj.userData.keepShear || obj.userData.live))) return;
  if (obj.isInstancedMesh) __bus.squareInstances(obj);
  else if (obj.isMesh || obj.isGroup) applySquare(obj, true);
});
cullFloatingGoods();
buildRoof();
      },
      // Stage 10
      () => {
clipPavement();
// A crate measured for the alley slab hangs a hand above the road wherever
// that slab does not actually lie under it. Those boxes come out.
(function clearFloatingBoxes() {
  const pads = [ground];
  scene.traverse(obj => {
    if (obj.isMesh && !obj.isInstancedMesh && obj.userData && obj.userData.street) pads.push(obj);
  });
  __bus.roads.traverse(obj => { if (obj.isMesh) pads.push(obj); });
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  ray.far = 2.4;
  const m = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const zero = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  city.traverse(obj => {
    if (!obj.isInstancedMesh || !obj.userData || !obj.userData.street) return;
    const geo = obj.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const parent = obj.parent ? obj.parent.matrixWorld : zero;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      m.decompose(pos, quat, scl);
      if (scl.x < 0.02 && scl.y < 0.02 && scl.z < 0.02) continue;
      world.multiplyMatrices(parent, m);
      let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let c = 0; c < 8; c++) {
        v.set(c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z);
        v.applyMatrix4(world);
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.z < minZ) minZ = v.z;
        if (v.z > maxZ) maxZ = v.z;
      }
      const h = maxY - minY, w = maxX - minX, d = maxZ - minZ;
      if (h > 0.55 || h < 0.08 || w > 0.6 || d > 0.6 || w < 0.08 || d < 0.08 || minY > 0.9 || minY < 0.1) continue;
      ray.set(new THREE.Vector3((minX + maxX) / 2, maxY + 0.2, (minZ + maxZ) / 2), down);
      const hits = ray.intersectObjects(pads, false);
      let gap = 1.2;
      for (let hi = 0; hi < hits.length; hi++) {
        const hy = hits[hi].point.y;
        if (hy > minY + 0.04) continue;
        gap = minY - hy;
        break;
      }
      if (gap < 0.08) continue;
      scl.set(0.00001, 0.00001, 0.00001);
      m.compose(pos, quat, scl);
      obj.setMatrixAt(i, m);
    }
    obj.instanceMatrix.needsUpdate = true;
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

  addMass(...args) {
    if (!this._initialized) this.init();
    return this._api.addMass(...args);
  }

  dressRoof(...args) {
    if (!this._initialized) this.init();
    return this._api.dressRoof(...args);
  }

  buildRoof(...args) {
    if (!this._initialized) this.init();
    return this._api.buildRoof(...args);
  }

  dressAlleys(...args) {
    if (!this._initialized) this.init();
    return this._api.dressAlleys(...args);
  }

  placeFootprint(...args) {
    if (!this._initialized) this.init();
    return this._api.placeFootprint(...args);
  }

  zoneAt(...args) {
    if (!this._initialized) this.init();
    return this._api.zoneAt(...args);
  }

  zoneMeta(...args) {
    if (!this._initialized) this.init();
    return this._api.zoneMeta(...args);
  }

  paintLabel(...args) {
    if (!this._initialized) this.init();
    return this._api.paintLabel(...args);
  }

  cityLit(...args) {
    if (!this._initialized) this.init();
    return this._api.cityLit(...args);
  }

  cullFloatingGoods(...args) {
    if (!this._initialized) this.init();
    return this._api.cullFloatingGoods(...args);
  }

  clipPavement(...args) {
    if (!this._initialized) this.init();
    return this._api.clipPavement(...args);
  }

  separateInstColorMaterials(...args) {
    if (!this._initialized) this.init();
    return this._api.separateInstColorMaterials(...args);
  }
}
