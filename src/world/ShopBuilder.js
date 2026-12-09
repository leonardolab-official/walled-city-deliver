// Procedural ground-floor shop bays, trade operating schedules, neon signage, shutters, interior props, and street-side alignment.

import { SITE_W, SITE_D, SHEAR_K, PRNG } from "../config/CityConstants.js";
export class ShopBuilder {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerWorld("shops", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const mulberry32 = PRNG.mulberry32;
    const renderer = this.context.renderEngine.renderer;
    let SHOP_FONT, SHOP_KIND, SHOP_HOURS, SHOP_HOUR_KIND, SHOP_HOUR_ID, SHOP_MIX, SHOP_COPY, shopGlow;
    let shopCache, shopFinish, shopGeo, shopQueue, NORTH_WALK_Y, massBuckets, shopCheeks, shopCheekGrid;
    let CHEEK_CELL, SHOP_ROOM_MAX, laneMouths, SHOP_SEAT, shopPosts, shopFronts, massAnchors, anchorGrid;
    let ANCHOR_CELL, ANCHOR_REACH;


function clockHour() {
  return ((__bus.stepSky.clock % 1) + 1) % 1 * 24;
}

function hourInSpan(hour, span) {
  const open = span[0], close = span[1];
  if (close > open) return hour >= open && hour < close;
  return hour >= open || hour < close;
}

function shopOpenNow(kind) {
  const span = SHOP_HOURS[kind];
  const hour = clockHour();
  if (!span) return hour >= 7 && hour < 23;
  return hourInSpan(hour, span);
}

function shopHourOn(flag, trade) {
  if (!flag) return true;
  const kind = trade ? SHOP_HOUR_KIND[trade] : "";
  const open = shopOpenNow(kind);
  return flag === 1 ? open : !open;
}

function shopRepeat(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function buildShopFinish() {
  // These maps tile in metres. A skirt painted on one edge would repeat as a stripe,
  // so the black tide is a centimetre rim in the shader, not a band on the canvas.
  // Girard and Suddaby, 1987: posts and shutter slats are nicotine-brown.
  // The recess itself is the wall turning in: same concrete as the facade.
  const timberMap = shopRepeat(256, 256, (g, w, h) => {
    g.fillStyle = "#3e2c1e";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      const n = ((y * 17) ^ (y * 3)) & 255;
      g.fillStyle = "rgba(28,16,8," + (0.14 + (n / 255) * 0.28) + ")";
      g.fillRect(0, y, w, 1 + (n & 1));
    }
    g.strokeStyle = "rgba(32,18,8,0.45)";
    g.lineWidth = 2;
    for (let x = 18; x < w; x += 46) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 6, h);
      g.stroke();
    }
    g.fillStyle = "rgba(58,36,18,0.35)";
    for (let i = 0; i < 28; i++) g.fillRect((i * 37) % w, (i * 19) % h, 9, 5);
  });
  const metalMap = shopRepeat(128, 128, (g, w, h) => {
    g.fillStyle = "#3a3632";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      g.fillStyle = y % 8 === 0 ? "rgba(10,8,6,0.55)" : "rgba(150,140,120,0.05)";
      g.fillRect(0, y, w, 2);
    }
    g.fillStyle = "rgba(128,58,26,0.55)";
    g.fillRect(12, 0, 8, h);
    g.fillRect(68, 0, 6, h);
    g.fillStyle = "rgba(24,18,12,0.35)";
    for (let i = 0; i < 36; i++) g.fillRect((i * 17) % w, (i * 11) % h, 2, 2);
  });
  const plasterMap = shopRepeat(128, 128, (g, w, h) => {
    g.fillStyle = "#6a6660";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      const x = (i * 47) % w, y = (i * 29) % h;
      g.fillStyle = "rgba(48,50,52," + (0.08 + (i % 5) * 0.05) + ")";
      g.fillRect(x, y, 6 + (i % 4), 4);
    }
    g.fillStyle = "rgba(70,78,64,0.14)";
    for (let i = 0; i < 8; i++) g.fillRect((i * 19) % w, (i * 23) % h, 14, 8);
  });
  const concreteMap = shopRepeat(128, 128, (g, w, h) => {
    g.fillStyle = "#645e56";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      g.fillStyle = i % 3 ? "rgba(36,34,30,0.36)" : "rgba(220,216,206,0.16)";
      g.fillRect((i * 53) % w, (i * 31) % h, 2, 2);
    }
  });
  // 22 mm mosaic, the white tile on the 1987 shop piers. Eight cells across the map.
  const mosaicMap = shopRepeat(128, 128, (g, w, h) => {
    g.fillStyle = "#2a2824";
    g.fillRect(0, 0, w, h);
    const cell = 16;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const n = ((x * 3 + y * 7) / 16) | 0;
        const c = 158 + (n % 5) * 6;
        const gch = c - 6 - (n % 3);
        const b = c - 22;
        g.fillStyle = "rgb(" + c + "," + gch + "," + b + ")";
        g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        if ((n % 5) === 0) {
          g.fillStyle = "rgba(42,36,24,0.55)";
          g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        } else if ((n % 7) === 0) {
          g.fillStyle = "rgba(36,52,40,0.4)";
          g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        }
      }
    }
  });
  // 10 cm wall tile. Four cells across the map, so the repeat below is 0.40 m.
  const shopTileMap = shopRepeat(128, 128, (g, w, h) => {
    g.fillStyle = "#2c2a26";
    g.fillRect(0, 0, w, h);
    const cell = 32;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const n = ((x / cell) * 3 + (y / cell) * 5) | 0;
        const c = 150 + (n % 5) * 8;
        g.fillStyle = "rgb(" + c + "," + (c - 8) + "," + (c - 24) + ")";
        g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        if ((n % 4) === 0) {
          g.fillStyle = "rgba(48,36,22,0.45)";
          g.fillRect(x + 3, y + 4, cell - 8, cell - 10);
        } else if ((n % 9) === 0) {
          g.fillStyle = "rgba(36,48,34,0.35)";
          g.fillRect(x + 4, y + 5, cell - 10, cell - 12);
        }
      }
    }
  });
  const paneMap = shopRepeat(128, 128, (g, w, h) => {
    g.fillStyle = "#d2cbb6";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(42,32,16,0.4)";
    g.lineWidth = 2;
    for (let x = 6; x < w; x += 16) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 5, h);
      g.stroke();
    }
    g.fillStyle = "rgba(18,14,8,0.28)";
    g.fillRect(0, h * 0.7, w, h * 0.3);
  });
  const sackMap = shopRepeat(128, 128, (g, w, h) => {
    g.fillStyle = "#8e7a58";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(90,70,40,0.35)";
    g.lineWidth = 1;
    for (let y = 0; y < h; y += 4) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
  });
  const offset = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, clippingPlanes: __bus.clips };
  const finish = {
    timber: new THREE.MeshStandardMaterial(Object.assign({ map: timberMap, color: 0x6a5040, roughness: 0.94, metalness: 0.02 }, offset)),
    metal: new THREE.MeshStandardMaterial(Object.assign({ map: metalMap, color: 0x4a4038, roughness: 0.92, metalness: 0.08 }, offset)),
    plaster: new THREE.MeshStandardMaterial({ map: plasterMap, color: 0xb4aea4, roughness: 0.96, metalness: 0.02, clippingPlanes: __bus.clips }),
    concrete: new THREE.MeshStandardMaterial({ map: concreteMap, color: 0xb0aaa2, roughness: 0.97, metalness: 0.02, clippingPlanes: __bus.clips }),
    mosaic: new THREE.MeshStandardMaterial({ map: mosaicMap, color: 0xc8c0b0, roughness: 0.88, metalness: 0.02, clippingPlanes: __bus.clips }),
    shopTile: new THREE.MeshStandardMaterial({ map: shopTileMap, color: 0xc4b8a4, roughness: 0.86, metalness: 0.02, clippingPlanes: __bus.clips }),
    pane: new THREE.MeshStandardMaterial({
      map: paneMap, color: 0xd8d2c2, roughness: 0.34, metalness: 0.05,
      transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: __bus.clips
    }),
    sack: new THREE.MeshStandardMaterial({ map: sackMap, color: 0xa89068, roughness: 0.92, metalness: 0, clippingPlanes: __bus.clips }),
    crateWood: new THREE.MeshStandardMaterial({ map: timberMap, color: 0x8a6848, roughness: 0.84, metalness: 0, clippingPlanes: __bus.clips }),
    cratePlastic: new THREE.MeshStandardMaterial({ color: 0x243444, roughness: 0.82, metalness: 0.02, clippingPlanes: __bus.clips }),
    chair: new THREE.MeshStandardMaterial({ map: __bus.clothWearMap(), color: 0x6e6c64, roughness: 0.9, metalness: 0.02, clippingPlanes: __bus.clips }),
    shelf: new THREE.MeshStandardMaterial({ color: 0x6a4030, roughness: 0.84, metalness: 0, clippingPlanes: __bus.clips })
  };
  __bus.attachBoxTile(finish.timber, 0.36, 0.022, 0);
  __bus.attachBoxTile(finish.metal, 0.2, 0.01, 0);
  __bus.attachBoxTile(finish.plaster, 0.42, 0.026, 0);
  __bus.attachBoxTile(finish.concrete, 0.5, 0.016, 0);
  __bus.attachBoxTile(finish.mosaic, 0.176, 0.004, 1);
  __bus.attachBoxTile(finish.shopTile, 0.4, 0.004, 1);
  __bus.attachBoxTile(finish.pane, 0.36, 0, 0);
  // Cheeks, soffit and the threshold are the entrance of the same wall.
  __bus.attachFacadeStain(finish.plaster);
  __bus.attachWallFlow(finish.plaster);
  __bus.attachFacadeStain(finish.concrete);
  __bus.attachWallFlow(finish.concrete);
  __bus.attachBoxTile(finish.crateWood, 0.36, 0, 0);
  __bus.attachBoxTile(finish.sack, 0.28, 0, 0);
  __bus.attachBoxTile(finish.chair, 0.22, 0, 0);
  return finish;
}

function makeCrate() {
  const geos = [];
  [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].forEach(p => {
    const post = new THREE.BoxGeometry(0.09, 0.96, 0.09);
    post.translate(p[0], 0, p[1]);
    geos.push(post);
  });
  [-0.32, 0.02, 0.34].forEach(y => {
    const front = new THREE.BoxGeometry(0.9, 0.07, 0.05);
    front.translate(0, y, -0.45);
    geos.push(front);
    const back = new THREE.BoxGeometry(0.9, 0.07, 0.05);
    back.translate(0, y, 0.45);
    geos.push(back);
  });
  const floor = new THREE.BoxGeometry(0.82, 0.05, 0.82);
  floor.translate(0, -0.42, 0);
  geos.push(floor);
  return __bus.mergeGeos(geos);
}

function makeStool() {
  const geos = [];
  const seat = new THREE.CylinderGeometry(0.13, 0.12, 0.035, 12);
  seat.translate(0, 0.275, 0);
  geos.push(seat);
  [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]].forEach(p => {
    const leg = new THREE.BoxGeometry(0.022, 0.26, 0.022);
    leg.translate(p[0], 0.13, p[1]);
    geos.push(leg);
  });
  return __bus.mergeGeos(geos);
}

function makePot() {
  const body = new THREE.CylinderGeometry(0.24, 0.18, 0.28, 12);
  const rim = new THREE.CylinderGeometry(0.27, 0.25, 0.045, 12);
  rim.translate(0, 0.15, 0);
  return __bus.mergeGeos([body, rim]);
}

function makeDuck() {
  const body = new THREE.SphereGeometry(0.1, 10, 8);
  const hook = new THREE.BoxGeometry(0.012, 0.055, 0.012);
  hook.translate(0, 0.125, 0);
  return __bus.mergeGeos([body, hook]);
}

function makeChair() {
  const geos = [];
  const seat = new THREE.BoxGeometry(0.32, 0.035, 0.28);
  seat.translate(0, 0.44, 0.02);
  geos.push(seat);
  const back = new THREE.BoxGeometry(0.32, 0.28, 0.028);
  back.translate(0, 0.6, -0.12);
  geos.push(back);
  [[-0.13, -0.1], [0.13, -0.1], [-0.13, 0.12], [0.13, 0.12]].forEach(p => {
    const leg = new THREE.BoxGeometry(0.025, 0.42, 0.025);
    leg.translate(p[0], 0.21, p[1]);
    geos.push(leg);
  });
  const rest = new THREE.CylinderGeometry(0.04, 0.04, 0.22, 10);
  rest.rotateZ(Math.PI / 2);
  rest.translate(0, 0.72, -0.08);
  geos.push(rest);
  return __bus.mergeGeos(geos);
}

function makeShelf() {
  const geos = [];
  [-0.28, 0.28].forEach(x => {
    const side = new THREE.BoxGeometry(0.02, 0.72, 0.16);
    side.translate(x, 0.36, 0);
    geos.push(side);
  });
  for (let i = 0; i < 4; i++) {
    const board = new THREE.BoxGeometry(0.54, 0.018, 0.15);
    board.translate(0, 0.08 + i * 0.2, 0);
    geos.push(board);
  }
  return __bus.mergeGeos(geos);
}

function makeSack() {
  const body = new THREE.BoxGeometry(0.36, 0.2, 0.28);
  body.translate(0, 0.14, 0);
  const neck = new THREE.BoxGeometry(0.26, 0.1, 0.18);
  neck.translate(0, 0.26, 0.01);
  const belly = new THREE.BoxGeometry(0.4, 0.1, 0.32);
  belly.translate(0, 0.07, 0);
  return __bus.mergeGeos([body, neck, belly]);
}

// A shop painting is rarely a power of two. Hardware mips of a thin stroke
// average it into the board, and on WebGL1 a non-power-of-two image cannot
// have a mip chain at all, so a distant sample comes back black. Each smaller
// level keeps the mark: a block that holds both board and ink stays inked
// instead of fading to the mean.
function shopCanvasTex(c) {
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  const pot = c.width > 0 && (c.width & (c.width - 1)) === 0 && c.height > 0 && (c.height & (c.height - 1)) === 0;
  if (!pot) {
    if (renderer.capabilities.isWebGL2) {
      // WebGL2 generates NPOT mipmaps directly on the GPU without CPU getImageData stalls.
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
    } else {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
  }
  return tex;
}

function shopMat(key, make, day, nightI) {
  if (shopCache[key]) return shopCache[key];
  const mat = make();
  mat.clippingPlanes = __bus.clips;
  shopCache[key] = mat;
  if (day != null) shopGlow.push({ mat, day, night: nightI });
  return mat;
}

function applyShopGlow() {
  const lit = __bus.lightAmount();
  if (applyShopGlow.at != null && Math.abs(applyShopGlow.at - lit) < 0.006) return;
  applyShopGlow.at = lit;
  const boost = 1 + lit * 0.22;
  shopGlow.forEach(g => { g.mat.emissiveIntensity = (g.day + (g.night - g.day) * lit) * boost; });
}

function hashSign(text, bg) {
  let h = 2166136261;
  const s = String(text) + "|" + String(bg);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function signRand(seed) {
  let a = seed || 1;
  return function () {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function signHash(x, y, s) {
  let n = (x * 374761393 + y * 668265263 + s * 1274126177) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return n & 255;
}

// Enamel and plastic shop boards: nicotine fade, rain soot, rust from the
// fasteners, and chips through to the undercoat. The trade word stays readable.
function signGrainTile() {
  if (signGrainTile.pat) return signGrainTile.pat;
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const gg = c.getContext("2d");
  for (let i = 0; i < 240; i++) {
    const dark = (i & 1) === 0;
    gg.fillStyle = dark ? "rgba(28,20,12,0.09)" : "rgba(210,185,140,0.08)";
    gg.fillRect((i * 29) & 63, (i * 17) & 63, 2, 2);
  }
  return signGrainTile.pat = c;
}

function signWeather(g, w, h, seed) {
  const s = seed || 1;
  const rnd = signRand(s);
  g.save();
  // Fast native nicotine fade + tiled grain instead of per-pixel JS getImageData loop.
  g.fillStyle = "rgba(168,142,102,0.28)";
  g.fillRect(0, 0, w, h);
  const pat = g.createPattern(signGrainTile(), "repeat");
  if (pat) {
    g.fillStyle = pat;
    g.fillRect(0, 0, w, h);
  }
  g.strokeStyle = "rgba(24,18,12,0.22)";
  g.lineWidth = Math.max(4, Math.min(w, h) * 0.05);
  g.strokeRect(0, 0, w, h);
  g.restore();
  g.save();
  g.fillStyle = "rgba(58,44,28,0.34)";
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.ellipse(rnd() * w, rnd() * h, w * (0.07 + rnd() * 0.14), h * (0.035 + rnd() * 0.07), rnd() * 2, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "rgba(28,22,16,0.28)";
  g.beginPath();
  g.ellipse(w * (0.2 + rnd() * 0.6), h * (0.55 + rnd() * 0.3), w * 0.16, h * 0.06, rnd(), 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(48,34,22,0.78)";
  const chips = 5 + (s % 4);
  for (let k = 0; k < chips; k++) {
    const edge = rnd();
    const cx = edge < 0.55 ? (rnd() < 0.5 ? rnd() * w * 0.1 : w - rnd() * w * 0.1) : rnd() * w;
    const cy = edge < 0.55 ? rnd() * h : (rnd() < 0.5 ? rnd() * h * 0.08 : h - rnd() * h * 0.1);
    g.beginPath();
    g.ellipse(cx, cy, 2.5 + rnd() * 9, 1.6 + rnd() * 5, rnd() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(132,68,32,0.62)";
  g.lineWidth = 2.4;
  for (let k = 0; k < 3; k++) {
    const x = w * (0.08 + rnd() * 0.84);
    g.beginPath();
    g.moveTo(x, 2 + rnd() * 6);
    g.lineTo(x + (rnd() - 0.5) * 14, h * (0.12 + rnd() * 0.38));
    g.stroke();
  }
  g.strokeStyle = "rgba(255,246,230,0.32)";
  g.lineWidth = 1.4;
  for (let k = 0; k < 4; k++) {
    const y0 = h * (0.12 + rnd() * 0.7);
    g.beginPath();
    g.moveTo(w * rnd() * 0.25, y0);
    g.lineTo(w * (0.4 + rnd() * 0.55), y0 + (rnd() - 0.5) * 10);
    g.stroke();
  }
  const grime = g.createLinearGradient(0, h * 0.82, 0, h);
  grime.addColorStop(0, "rgba(24,18,12,0)");
  grime.addColorStop(1, "rgba(24,18,12,0.38)");
  g.fillStyle = grime;
  g.fillRect(0, h * 0.82, w, h * 0.18);
  g.restore();
}

// One square cell per character. The board is later cut to this same proportion,
// so a glyph stays square and the painted border meets the metal edge.
function bladeLayout(text, horizontal) {
  const n = Math.max(1, Array.from(text || "").length);
  if (horizontal) {
    const glyph = 84, gap = 96, side = 24, top = 20;
    return { w: side * 2 + gap * n, h: top * 2 + glyph, n, glyph, gap, side, top };
  }
  const cell = 112;
  return { w: cell, h: cell * n, n, cell, glyph: 76 };
}

function bladeTex(text, bg, ink, flip) {
  const key = "blade:" + text + ":" + bg + ":" + ink + ":" + (flip ? "b" : "f");
  if (shopCache[key]) return shopCache[key];
  const lay = bladeLayout(text, false);
  const chars = Array.from(text);
  const c = document.createElement("canvas");
  c.width = lay.w;
  c.height = lay.h;
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.fillRect(0, 0, lay.w, lay.h);
  g.strokeStyle = "rgba(20,16,12,0.55)";
  g.lineWidth = 10;
  g.strokeRect(12, 12, lay.w - 24, lay.h - 24);
  g.fillStyle = ink;
  g.font = "700 " + lay.glyph + "px " + SHOP_FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  chars.forEach((ch, i) => g.fillText(ch, lay.w / 2, lay.cell * i + lay.cell / 2));
  signWeather(g, lay.w, lay.h, hashSign(text, bg));
  const tex = shopCanvasTex(c);
  if (flip) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;
    tex.offset.x = 1;
  }
  shopCache[key] = tex;
  return tex;
}

function plasticTex(text, bg, ink, flip) {
  const key = "plastic:" + text + ":" + bg + ":" + ink + ":" + (flip ? "b" : "f");
  if (shopCache[key]) return shopCache[key];
  const lay = bladeLayout(text, true);
  const chars = Array.from(text);
  const c = document.createElement("canvas");
  c.width = lay.w;
  c.height = lay.h;
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.fillRect(0, 0, lay.w, lay.h);
  g.fillStyle = "rgba(255,255,255,0.1)";
  g.fillRect(lay.side, lay.top * 0.45, lay.gap * 0.8, 5);
  g.strokeStyle = "rgba(20,16,12,0.62)";
  g.lineWidth = 12;
  g.strokeRect(10, 10, lay.w - 20, lay.h - 20);
  g.fillStyle = ink;
  g.font = "700 " + lay.glyph + "px " + SHOP_FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  chars.forEach((ch, i) => g.fillText(ch, lay.side + lay.gap * i + lay.gap / 2, lay.top + lay.glyph / 2));
  signWeather(g, lay.w, lay.h, hashSign(text, bg));
  const tex = shopCanvasTex(c);
  if (flip) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;
    tex.offset.x = 1;
  }
  shopCache[key] = tex;
  return tex;
}

function alleySignMat(text, bg, ink, nightI, horizontal, flip) {
  const glow = nightI == null ? 0.4 : nightI;
  const key = "asign:" + text + ":" + bg + ":" + ink + ":" + (horizontal ? 1 : 0) + ":" + (flip ? 1 : 0) + ":" + glow;
  return shopMat(key, () => {
    const map = horizontal ? plasticTex(text, bg, ink, !!flip) : bladeTex(text, bg, ink, !!flip);
    const mat = new THREE.MeshStandardMaterial({
      map, color: 0xffffff, roughness: horizontal ? 0.76 : 0.84, metalness: 0.02,
      emissive: new THREE.Color(horizontal ? bg : 0xffffff),
      emissiveMap: map, emissiveIntensity: horizontal ? 0.06 : 0.08,
      side: THREE.FrontSide,
      // The enamel sits about five millimetres off the plate. At the opening
      // camera that gap is inside one depth step, so the paint loses to the metal.
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const lay = bladeLayout(text, horizontal);
    __bus.attachPlaneAspect(mat, lay.w / lay.h, 0);
    __bus.attachWetWall(mat);
    return mat;
  }, horizontal ? 0.06 : 0.08, glow);
}

function solidMat(key, color, rough, metal, day, nightI) {
  return shopMat("solid:" + key, () => new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: metal || 0,
    emissive: day != null ? new THREE.Color(color) : 0x000000,
    emissiveIntensity: day || 0
  }), day, nightI);
}

function awningMat(style, salt) {
  const key = "awning:" + style + ":" + salt;
  return shopMat(key, () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const g = c.getContext("2d");
    if (style === "zinc") {
      g.fillStyle = "#4e4c46";
      g.fillRect(0, 0, 256, 128);
      g.strokeStyle = "rgba(24,20,16,0.55)";
      for (let y = 8; y < 128; y += 10) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
      }
      g.fillStyle = "rgba(92,44,22,0.5)";
      g.fillRect(36, 20, 32, 88);
      g.fillRect(140, 40, 44, 60);
      g.fillStyle = "rgba(20,16,12,0.28)";
      g.fillRect(0, 0, 256, 128);
    } else {
      const cols = salt === 1 ? ["#6a3028", "#a89880"] : salt === 2 ? ["#1c3842", "#8e989e"] : ["#2a4036", "#948e82"];
      for (let x = 0; x < 256; x += 32) {
        g.fillStyle = cols[(x / 32) % 2];
        g.fillRect(x, 0, 32, 128);
      }
      g.fillStyle = "rgba(28,22,16,0.28)";
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = "rgba(16,12,8,0.36)";
      g.fillRect(0, 88, 256, 40);
    }
    return new THREE.MeshStandardMaterial({ map: shopCanvasTex(c), roughness: style === "zinc" ? 0.9 : 0.92, metalness: style === "zinc" ? 0.06 : 0 });
  });
}

function barberPoleMat() {
  return shopMat("barber-pole", () => {
    const c = document.createElement("canvas");
    c.width = 32; c.height = 128;
    const g = c.getContext("2d");
    const cols = ["#9d1c1c", "#f4f1ea", "#1a3a6b"];
    for (let i = 0; i < 12; i++) {
      g.fillStyle = cols[i % 3];
      g.fillRect(0, i * (128 / 12), 32, 128 / 12 + 1);
    }
    return new THREE.MeshStandardMaterial({ map: shopCanvasTex(c), roughness: 0.42, metalness: 0.1 });
  });
}

function paintTiles(g, x, y, w, h, grout, face) {
  g.fillStyle = grout;
  g.fillRect(x, y, w, h);
  g.fillStyle = face;
  for (let yy = y + 1; yy < y + h - 1; yy += 13) {
    for (let xx = x + 1; xx < x + w - 1; xx += 13) g.fillRect(xx, yy, 11, 11);
  }
}

// A trade board keeps the painting's own proportions. The mesh is sized from
// this aspect, so a wide bay does not stretch the characters.
function shopBoard(text, bg, ink) {
  const key = "sboard:" + text + ":" + bg + ":" + ink;
  if (shopCache[key]) return shopCache[key];
  const n = Math.max(1, String(text || "").length);
  const H = 80;
  // Glyphs are square. The board is that many squares, plus a narrow margin,
  // so the mesh can copy this ratio instead of stretching the writing.
  const W = Math.max(H, Math.round(H * (n * 0.72 + 0.28)));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = bg || "#f4f0e6";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(24,16,10,0.45)";
  g.lineWidth = 6;
  g.strokeRect(3, 3, W - 6, H - 6);
  paintWord(g, text, W * 0.5, H * 0.5, Math.round(H * 0.62), ink || "#1a1612");
  signWeather(g, W, H, hashSign(String(text), bg || ""));
  const mat = new THREE.MeshStandardMaterial({
    map: shopCanvasTex(c), roughness: 0.74, metalness: 0.02,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    clippingPlanes: __bus.clips
  });
  const entry = { mat: mat, aspect: W / H };
  shopCache[key] = entry;
  return entry;
}

// One 摺閘 leaf, about 10 cm. The canvas is a single embossed medallion.
// The mesh is a separate plate of that width, so the flower is not a print
// stretched across the whole opening. Variant 1 is the cream painted leaf,
// variant 2 the dark green one.
function latticeMat(variant) {
  return shopMat("lattice:" + variant, () => {
    const S = 128;
    const c = document.createElement("canvas");
    c.width = S;
    c.height = S;
    const g = c.getContext("2d");
    const face = variant === 1 ? "#a89c86" : variant === 2 ? "#2a342e" : "#8a9088";
    const seam = variant === 2 ? "#141a16" : "#3e443c";
    const boss = variant === 2 ? "#8a8474" : "#5c6058";
    g.fillStyle = face;
    g.fillRect(0, 0, S, S);
    g.fillStyle = seam;
    g.fillRect(0, 0, 3, S);
    g.fillRect(S - 3, 0, 3, S);
    const cx = S * 0.5;
    const cy = S * 0.5;
    const R = 46;
    g.fillStyle = "rgba(30,30,26,0.38)";
    g.beginPath();
    g.arc(cx + 3, cy + 4, R, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = boss;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = variant === 2 ? "#1c2420" : "#555952";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy, R - 2, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 18, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = variant === 2 ? "#b4aa96" : "#c8c6bc";
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.2;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, 9, 5, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = variant === 2 ? "#2a2420" : "#3e423c";
    g.beginPath();
    g.arc(cx, cy, 6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(48,32,18,0.35)";
    g.fillRect(14, 0, 5, S);
    g.fillRect(78, 0, 3, S);
    g.fillStyle = "rgba(20,16,12,0.22)";
    g.fillRect(40, 0, 2, S);
    const tex = shopCanvasTex(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.82, metalness: 0.16, clippingPlanes: __bus.clips
    });
    __bus.attachBoxTile(mat, 0.10, 0.003, 0, 0.5);
    return mat;
  });
}

function gateIron() {
  return solidMat("gateIron", 0x72786e, 0.8, 0.14);
}

// A building entrance uses a collapsible gate, not the shop's flower leaves.
// Girard’s stair mouths and the lane doors, and the 義學大樓 west door: vertical
// bars on about an 11 cm pitch, a lazy-tong cross between them, and a channel
// at the head and the foot. Tone 1 is the dark green paint, tone 2 the rust.
function gateBarMat(tone) {
  if (tone === 1) return solidMat("gateGreen", 0x1a2420, 0.74, 0.12);
  if (tone === 2) return solidMat("gateRust", 0x5a382c, 0.8, 0.14);
  return gateIron();
}

function putCollapsible(put, span, alongCenter, width, y0, y1, tone, outBase) {
  const h = y1 - y0;
  if (!(h > 0.5) || !(width > 0.4) || !(span > 0.2)) return;
  const n = Math.max(4, Math.round(width / 0.11));
  const step = width / (n - 1);
  const y = (y0 + y1) * 0.5;
  const origin = alongCenter * span - width * 0.5;
  const iron = gateBarMat(tone || 0);
  const out = outBase == null ? -0.05 : outBase;
  for (let i = 0; i < n; i++) {
    const along = (origin + step * i) / span;
    const thick = i === 0 || i === n - 1 ? 0.02 : 0.012;
    put(shopGeo.box, iron, along, out, y, thick, h, 0.014);
  }
  put(shopGeo.box, iron, alongCenter, out, y1 - 0.016, width, 0.032, 0.026);
  put(shopGeo.box, iron, alongCenter, out, y0 + 0.016, width, 0.032, 0.026);
  const bands = 3;
  const bandH = (h - 0.06) / bands;
  const ang = Math.atan2(step, bandH);
  const len = Math.hypot(step, bandH);
  for (let b = 0; b < bands; b++) {
    const midY = y0 + 0.03 + bandH * (b + 0.5);
    for (let i = 0; i < n - 1; i++) {
      const along = (origin + step * (i + 0.5)) / span;
      addShopMesh.spin = ang;
      put(shopGeo.box, iron, along, out + 0.006, midY, 0.008, len, 0.008);
      addShopMesh.spin = -ang;
      put(shopGeo.box, iron, along, out - 0.006, midY, 0.008, len, 0.008);
      addShopMesh.spin = 0;
    }
  }
  addShopMesh.spin = 0;
}

// Folded to the jamb, the same bars pack into a bundle about 15 cm wide.
function putCollapsedGate(put, span, alongCenter, y0, y1, tone, outBase) {
  const h = y1 - y0;
  if (!(h > 0.5) || !(span > 0.2)) return;
  const n = 7;
  const pack = 0.15;
  const pitch = pack / n;
  const y = (y0 + y1) * 0.5;
  const origin = alongCenter * span - pack * 0.5;
  const iron = gateBarMat(tone || 0);
  const out = outBase == null ? -0.05 : outBase;
  for (let i = 0; i < n; i++) {
    const along = (origin + pitch * (i + 0.5)) / span;
    put(shopGeo.box, iron, along, out + (i % 2 ? 0.01 : -0.01), y, pitch * 0.55, h, 0.02);
  }
}

// A closed 摺閘 is a row of 10 cm plates. Each plate carries its own column
// of medallions. A hinge knuckle stands in the gap, proud of the sheet, and
// neighbouring plates sit 16 mm apart in depth.
function putFoldingGate(put, span, alongCenter, width, y0, y1, variant, outBase) {
  const leafW = 0.10;
  const n = Math.max(2, Math.round(Math.max(width, leafW) / leafW));
  const pitch = width / n;
  const plateW = Math.max(0.04, pitch - 0.020);
  const y = (y0 + y1) * 0.5;
  const h = y1 - y0;
  if (!(h > 0.2) || !(span > 0.2)) return;
  const origin = alongCenter * span - width * 0.5;
  const face = latticeMat(variant || 0);
  const iron = gateIron();
  for (let i = 0; i < n; i++) {
    const along = (origin + pitch * (i + 0.5)) / span;
    const zig = i % 2 ? 0.008 : -0.008;
    put(shopGeo.box, face, along, outBase + zig, y, plateW, h, 0.010);
  }
  const knuckleOut = outBase + 0.014;
  for (let i = 0; i <= n; i++) {
    const along = (origin + pitch * i) / span;
    for (let k = 0; k < 3; k++) {
      put(shopGeo.knuckle, iron, along, knuckleOut, y0 + h * (0.22 + k * 0.28), 1, 1, 1);
    }
  }
}

// Folded to the jamb, the same plates pack into a 16 cm bundle. Each one is
// turned so its edge faces the street, and the bundle is two layers deep.
function putFoldedStack(put, span, alongCenter, y0, y1, variant, outBase) {
  const n = 8;
  const pack = 0.16;
  const pitch = pack / n;
  const y = (y0 + y1) * 0.5;
  const h = y1 - y0;
  if (!(h > 0.2) || !(span > 0.2)) return;
  const origin = alongCenter * span - pack * 0.5;
  const face = latticeMat(variant || 0);
  const iron = gateIron();
  const out = outBase == null ? -0.05 : outBase;
  for (let i = 0; i < n; i++) {
    const along = (origin + pitch * (i + 0.5)) / span;
    const zig = i % 2 ? 0.012 : -0.012;
    put(shopGeo.box, i % 2 ? iron : face, along, out + zig, y, pitch * 0.62, h, 0.055);
  }
}

// Authentic 1980s Kowloon Walled City trade-to-gate profile:
//   style: "fold" (通花/壓花摺閘), "scissor" (欖閘/鐵閘), "roller" (捲閘)
//   foldV: 0=galvanized steel, 1=cream paint, 2=classic HK dark green
//   barTone: 0=galvanized iron, 1=dark green paint, 2=weathered rust
function shopGateProfile(kind, spec, gateRoll, toneRoll, permShut) {
  if (permShut) return { style: "roller", foldV: 0, barTone: 0 };
  if (kind === "door") {
    return { style: "scissor", foldV: 0, barTone: toneRoll < 0.45 ? 0 : toneRoll < 0.85 ? 1 : 2 };
  }
  if (spec && spec.glass) {
    // Clinics & doctors: glazed front + window bars -> scissor iron gate (75%) or light roller shutter (25%).
    return {
      style: gateRoll < 0.75 ? "scissor" : "roller",
      foldV: 0,
      barTone: toneRoll < 0.65 ? 0 : 1
    };
  }
  if (kind === "water") {
    // Utilitarian communal water room: plain galvanized/rusty scissor gate (80%) or plain roller (20%).
    return {
      style: gateRoll < 0.80 ? "scissor" : "roller",
      foldV: 0,
      barTone: toneRoll < 0.58 ? 0 : 2
    };
  }
  if (kind === "mahjong" || kind === "paikau") {
    // Secretive gambling parlors: solid folding gate (65%, mostly dark green/steel) or roller shutter (35%).
    return {
      style: gateRoll < 0.65 ? "fold" : "roller",
      foldV: toneRoll < 0.58 ? 2 : 0,
      barTone: 1
    };
  }
  if (kind === "electrical") {
    // High-value appliances: solid roller shutter (55%) or solid folding gate (45%), no open scissor bars.
    return {
      style: gateRoll < 0.55 ? "roller" : "fold",
      foldV: toneRoll < 0.60 ? 0 : 1,
      barTone: 0
    };
  }
  if (kind === "grocery" || kind === "rice") {
    // Traditional 前舖後居 dried-goods shops: ventilated folding gate (75%) or roller shutter (25%).
    return {
      style: gateRoll < 0.75 ? "fold" : "roller",
      foldV: toneRoll < 0.40 ? 2 : toneRoll < 0.72 ? 1 : 0,
      barTone: toneRoll < 0.5 ? 1 : 0
    };
  }
  if ((spec && spec.workshop) || kind === "hardware" || kind === "bbq") {
    // Industrial workshops, food works & roast-meat shops: roller shutter (75%) or heavy folding gate (25%).
    return {
      style: gateRoll < 0.75 ? "roller" : "fold",
      foldV: toneRoll < 0.55 ? 0 : 2,
      barTone: toneRoll < 0.6 ? 0 : 2
    };
  }
  if (kind === "dogmeat") {
    // Cooked-food stall: solid folding gate (65%) or roller shutter (35%).
    return {
      style: gateRoll < 0.65 ? "fold" : "roller",
      foldV: toneRoll < 0.55 ? 2 : 0,
      barTone: 1
    };
  }
  if (kind === "barber" || kind === "candy") {
    // Traditional service/sweet shops: folding gate (70%, cream/steel/green) or scissor gate (30%).
    return {
      style: gateRoll < 0.70 ? "fold" : "scissor",
      foldV: toneRoll < 0.40 ? 1 : toneRoll < 0.75 ? 0 : 2,
      barTone: toneRoll < 0.55 ? 0 : toneRoll < 0.85 ? 1 : 2
    };
  }
  // Classic traditional trades (cafe, herbal, pharmacy, bonesetter, joss):
  // Medallion folding gate (70%, strongly favoring classic dark green & cream) or scissor gate (30%).
  return {
    style: gateRoll < 0.70 ? "fold" : "scissor",
    foldV: toneRoll < 0.45 ? 2 : toneRoll < 0.75 ? 1 : 0,
    barTone: toneRoll < 0.45 ? 1 : toneRoll < 0.82 ? 0 : 2
  };
}

// A fascia is the full width of the opening and about 36 cm tall. Bays of
// one trade share a painting: a half step when narrow, a full step from
// four squares wide, and two squares once the board is eight or wider.
function fasciaBoard(text, bg, ink, aspect) {
  const raw = Math.max(1.4, aspect || 2);
  // Narrow boards keep a half step. Wider ones share a coarser plate, and the
  // mesh still fills the opening, so a character moves by a few centimetres.
  const step = raw >= 8 ? 2 : raw >= 4 ? 1 : 0.5;
  const a = Math.max(1.5, Math.round(raw / step) * step);
  const key = "fascia:" + text + ":" + bg + ":" + ink + ":" + a.toFixed(1);
  if (shopCache[key]) return shopCache[key];
  const H = 96;
  const W = Math.min(640, Math.max(H, Math.round(H * a)));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = bg || "#f4f0e6";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(24,16,10,0.55)";
  g.lineWidth = 8;
  g.strokeRect(5, 5, W - 10, H - 10);
  const n = Math.max(1, Array.from(String(text || "")).length);
  const glyph = Math.min(H * 0.68, (W * 0.82) / (n * 1.02));
  paintWord(g, text, W * 0.5, H * 0.52, Math.round(glyph), ink || "#1a1612");
  signWeather(g, W, H, hashSign(String(text), bg || ""));
  const mat = new THREE.MeshStandardMaterial({
    map: shopCanvasTex(c), roughness: 0.74, metalness: 0.02,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    clippingPlanes: __bus.clips
  });
  const entry = { mat: mat, aspect: W / H };
  shopCache[key] = entry;
  return entry;
}

// Characters painted on the clinic glass. The plane is one square per glyph.
function glyphBoard(text, ink) {
  const chars = Array.from(String(text || ""));
  const n = Math.max(1, chars.length);
  const key = "glyph:" + text + ":" + ink;
  if (shopCache[key]) return shopCache[key];
  const H = 128;
  const W = Math.round(H * n * 0.96);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  paintWord(g, text, W * 0.5, H * 0.52, Math.round(H * 0.74), ink || "#9d1c1c");
  const mat = new THREE.MeshStandardMaterial({
    map: shopCanvasTex(c), transparent: true, alphaTest: 0.28, depthWrite: false,
    roughness: 0.42, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    clippingPlanes: __bus.clips
  });
  const entry = { mat: mat, aspect: W / H };
  shopCache[key] = entry;
  return entry;
}

function paintWord(g, text, x, y, size, color) {
  g.fillStyle = color;
  g.font = "700 " + size + "px " + SHOP_FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, x, y);
}

function facePose(x, z, w, d, face, along, out, y) {
  if (face === "n") return { x: x + w * along, y, z: z - out, rot: Math.PI };
  if (face === "s") return { x: x + w * along, y, z: z + d + out, rot: 0 };
  if (face === "w") return { x: x - out, y, z: z + d * along, rot: -Math.PI / 2 };
  return { x: x + w + out, y, z: z + d * along, rot: Math.PI / 2 };
}

function pourTopAt(x, z) {
  for (let i = 0; i < __bus.VOIDS.length; i++) {
    const v = __bus.VOIDS[i];
    if (v.court || v.notch) continue;
    if (x > v.x - 0.15 && x < v.x2 + 0.15 && z > v.z - 0.15 && z < v.z2 + 0.15) return 0.285;
  }
  if (z <= 0.10 && z >= -3.24 && x >= -52 && x <= SITE_W + 52) return NORTH_WALK_Y;
  return 0;
}

function sitY(x, z, localMin, scaleY) {
  return pourTopAt(x, z) - localMin * (scaleY == null ? 1 : scaleY);
}

function massCovers(px, pz, x, z, w, d) {
  // Youth centre, full width of the plate.
  if (px > 82 && px < 123.18 && pz > 39.05 && pz < 51.48) return true;
  // 義學大樓, west plate, ending where the gate starts.
  if (px > 82 && px < 99.24 && pz > 51.43 && pz < 78.3) return true;
  // Old people's centre, east plate, notch cut for the gate.
  if (px > 99.18 && px < 123.18 && pz > 51.43 && pz < 78.25) return true;
  if (px > 103.42 && px < 123.18 && pz > 78.25 && pz < 84.55) return true;
  // Yamen gatehouse, south of the school, opening south.
  if (px > 91.15 && px < 103.42 && pz > 78.22 && pz < 84.55) return true;
  if (px > __bus.TEMPLE_X && px < __bus.TEMPLE_X + __bus.TEMPLE_W && pz > __bus.TEMPLE_Z && pz < __bus.TEMPLE_Z + __bus.TEMPLE_D) return true;
  if (!massBuckets) return false;
  const ix = Math.floor(px), iz = Math.floor(pz);
  if (ix < 0 || iz < 0 || ix >= SITE_W || iz >= SITE_D) return false;
  const bucket = massBuckets[iz * SITE_W + ix];
  if (!bucket) return false;
  for (let i = 0; i < bucket.length; i++) {
    const L = bucket[i];
    if (Math.abs(L[0] - x) < 1e-4 && Math.abs(L[1] - z) < 1e-4 && Math.abs(L[2] - w) < 1e-4 && Math.abs(L[3] - d) < 1e-4) continue;
    if (px > L[0] && px < L[0] + L[2] && pz > L[1] && pz < L[1] + L[3]) return true;
  }
  return false;
}

function faceDir(face) {
  if (face === "n") return [0, -1];
  if (face === "s") return [0, 1];
  if (face === "w") return [-1, 0];
  return [1, 0];
}

// One point on a lot face. "mass" is another building, or the well, or the shrine.
// "void" is a lane. "court" is the temple yard. "outer" is a road outside the wall.
// "margin" is a chamfer of open ground. "none" is clear frontage that is not a
// named lane: a gap or open ground. Shops use it. The sign pass still skips it.
function probeFace(x, z, w, d, face, along) {
  const t = along < 0.012 ? 0.012 : along > 0.988 ? 0.988 : along;
  const origin = facePose(x, z, w, d, face, t, 0.06, 0);
  if (massCovers(origin.x, origin.z, x, z, w, d)) return { kind: "mass" };
  if (Math.hypot(origin.x - 57.75, origin.z - 74.25) < 2.2) return { kind: "mass" };
  if (Math.hypot(origin.x - 21.2, origin.z - 99) < 2.0) return { kind: "mass" };
  const dir = faceDir(face);
  // The nearest other building along this ray, and the first named lane.
  // A neighbour against the wall closes it. A neighbour across a gap a person
  // can stand in does not: that stretch is still a shopfront.
  let massAt = 99;
  let lane = null;
  for (let s = 0.12; s <= 6.2; s += 0.28) {
    const px = origin.x + dir[0] * s;
    const pz = origin.z + dir[1] * s;
    if (massAt === 99 && massCovers(px, pz, x, z, w, d)) massAt = s;
    if (!lane && __bus.inTempleCourt(px, pz)) lane = { kind: "court", thick: 1.7, s: s };
    if (!lane) {
      for (let i = 0; i < __bus.VOIDS.length; i++) {
        const v = __bus.VOIDS[i];
        if (v.court || v.notch) continue;
        if (px > v.x && px < v.x2 && pz > v.z && pz < v.z2) {
          let thick = Math.min(v.x2 - v.x, v.z2 - v.z);
          if (thick > 6) thick = 2.2;
          if (v.link && thick > 1.55) thick = 1.55;
          if (v.apron && thick < 1.45) thick = 1.45;
          lane = { kind: "void", thick: thick, s: s };
          break;
        }
      }
    }
    if (massAt < 1.2) break;
  }
  if (massAt < 1.2) return { kind: "mass" };
  if (lane && lane.s < massAt && lane.s <= 3.8) {
    const clearW = massAt < 99 ? Math.min(lane.thick, massAt - 0.10) : lane.thick;
    return { kind: lane.kind, thick: clearW };
  }
  // The next building is across a gap, not against this wall. Keep the kind
  // the sign pass already skips, and tell the shop the gap is narrow.
  if (massAt < 99) return { kind: "none", thick: Math.max(0.9, massAt - 0.15) };
  if (face === "n" && z < 5.5) return { kind: "outer", thick: 7.5 };
  if (face === "e" && x + w > SITE_W - 5.5) return { kind: "outer", thick: 5.5 };
  if (face === "s" && z + d > SITE_D - 6) return { kind: "outer", thick: 6 };
  if (face === "w" && x < 5.5) return { kind: "outer", thick: 5.5 };
  let outside = 0;
  for (let s = 0.6; s <= 3.4; s += 0.4) {
    const px = origin.x + dir[0] * s;
    const pz = origin.z + dir[1] * s;
    if (px < 0.2 || pz < 0.2 || px > SITE_W - 0.2 || pz > SITE_D - 0.2) { outside = 0; break; }
    if (massCovers(px, pz, x, z, w, d)) { outside = 0; break; }
    if (!__bus.cityContains(px, pz)) outside++;
  }
  if (outside >= 4) return { kind: "margin", thick: 4.2 };
  // Open ground inside the wall, with no building on this ray. Same kind the
  // sign pass skips, so the enamel boards stay where they were.
  return { kind: "none", thick: lane ? lane.thick : 3.2 };
}

function openingClearance(x, z, w, d, face) {
  const hit = probeFace(x, z, w, d, face, 0.5);
  if (hit.kind === "mass" || hit.kind === "none") return null;
  return hit.thick;
}

function wallInFront(x, z, w, d, face) {
  return probeFace(x, z, w, d, face, 0.5).kind === "mass";
}

// The old test used the middle of the wall. A neighbour covering one end still
// received a full-width shop and a stair, and both ran through that building.
// A run is the stretch, in metres along the face, that stays clear.
function faceOpenRuns(x, z, w, d, face, allowSlit) {
  const span = (face === "n" || face === "s") ? w : d;
  const step = 0.34;
  const n = Math.max(2, Math.ceil(span / step));
  const samples = [];
  const minClear = allowSlit ? 1.15 : 1.25;
  const minRun = allowSlit ? 1.15 : 1.55;
  for (let i = 0; i <= n; i++) {
    const m = span * (i / n);
    const hit = probeFace(x, z, w, d, face, m / span);
    const mapped = hit.kind === "void" || hit.kind === "court" || hit.kind === "outer" || hit.kind === "margin";
    const open = (mapped || (allowSlit && hit.kind === "none")) && hit.thick >= minClear;
    samples.push({ m: m, open: open, thick: open ? hit.thick : 0 });
  }
  const runs = [];
  let start = -1;
  let thick = 99;
  function close(endM) {
    if (start < 0) return;
    const a0 = start + 0.18;
    const a1 = endM - 0.18;
    if (a1 - a0 >= minRun) runs.push({ a0: a0, a1: a1, clearance: thick });
    start = -1;
    thick = 99;
  }
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (!s.open) {
      close(i > 0 ? samples[i - 1].m : s.m);
    } else {
      if (start < 0) start = s.m;
      if (s.thick < thick) thick = s.thick;
    }
  }
  if (start >= 0) close(samples[samples.length - 1].m);
  return runs;
}

// The mouth of a bay or a stair, from the lot line out into the lane.
function intervalClear(x, z, w, d, face, m0, m1, out) {
  const span = (face === "n" || face === "s") ? w : d;
  if (!(span > 0) || m1 - m0 < 0.4) return false;
  const steps = Math.max(2, Math.ceil((m1 - m0) / 0.28));
  for (let i = 0; i <= steps; i++) {
    const along = (m0 + (m1 - m0) * (i / steps)) / span;
    for (let o = -0.02; o <= out; o += 0.12) {
      const p = facePose(x, z, w, d, face, along, o, 0);
      if (massCovers(p.x, p.z, x, z, w, d)) return false;
      if (Math.hypot(p.x - 57.75, p.z - 74.25) < 1.6) return false;
      if (Math.hypot(p.x - 21.2, p.z - 99) < 1.5) return false;
    }
  }
  return true;
}

function frontBlocked(x, z, w, d, face) {
  const p = facePose(x, z, w, d, face, 0.5, 0.2, 0);
  if (Math.hypot(p.x - 57.75, p.z - 74.25) < 2.2) return true;
  if (Math.hypot(p.x - 21.2, p.z - 99) < 2.0) return true;
  return false;
}

function chooseShop(zoneId, x, z, salt) {
  const mix = SHOP_MIX[zoneId] || SHOP_MIX.lane;
  const rng = mulberry32((Math.floor(x * 8) * 374761393) ^ (Math.floor(z * 8) * 668265263) ^ salt);
  let t = rng();
  let kind = mix[mix.length - 1][0];
  for (let i = 0; i < mix.length; i++) {
    t -= mix[i][1];
    if (t <= 0) { kind = mix[i][0]; break; }
  }
  return { kind, rng };
}

function subBay(x, z, w, d, face, i, n) {
  const inset = n > 1 ? 0.08 : 0;
  if (face === "n" || face === "s") {
    const bw = w / n;
    return { x: x + i * bw + inset, z, w: Math.max(1.2, bw - inset * 2), d, span: Math.max(1.2, bw - inset * 2) };
  }
  const bd = d / n;
  return { x, z: z + i * bd + inset, w, d: Math.max(1.2, bd - inset * 2), span: Math.max(1.2, bd - inset * 2) };
}

function bayOnFace(x, z, w, d, face, a0, a1) {
  const bw = a1 - a0;
  if (face === "n" || face === "s") return { x: x + a0, z: z, w: bw, d: d, span: bw };
  return { x: x, z: z + a0, w: w, d: bw, span: bw };
}

// One ground-floor front is about four metres. A longer clear wall is a row
// of those fronts. A single mouth on that wall, with the rest left as
// concrete or one long shutter, reads as a thin shop stranded on the block.
function shopBayCount(span) {
  // Authentic 1980s Kowloon Walled City shopfronts: wall-to-wall ~1.75–3.75 m bays.
  const bay = 2.95;
  const widest = 3.75;
  const narrowest = 1.75;
  let n = Math.max(1, Math.round(span / bay));
  if (span / n > widest) n = Math.ceil(span / widest);
  if (n > 1 && span / n < narrowest) n = Math.max(1, Math.floor(span / narrowest));
  if (span / n > widest) n = Math.ceil(span / widest);
  return Math.max(1, n);
}

function planShopFace(x, z, w, d, face, run) {
  const full = (face === "n" || face === "s") ? w : d;
  const a0 = run ? run.a0 : 0;
  const a1 = run ? run.a1 : full;
  const span = a1 - a0;
  if (span < 1.55) return [];
  const n = shopBayCount(span);
  // The trade belongs to the street this opening faces, not to whichever
  // named street happens to be nearest the middle of the block.
  const zoneId = __bus.shopZone(x, z, w, d, face);
  const plans = [];
  const piece = span / n;
  for (let i = 0; i < n; i++) {
    const gap = n > 1 ? 0.08 : 0.04;
    const s0 = a0 + i * piece + gap;
    const s1 = a0 + (i + 1) * piece - gap;
    if (s1 - s0 < 1.48) continue;
    const bay = bayOnFace(x, z, w, d, face, s0, s1);
    const picked = chooseShop(zoneId, bay.x + bay.w * 0.5, bay.z + bay.d * 0.5, 0x9e3779b9 + i * 17 + Math.floor(a0 * 13));
    // Only split off a residential door when BOTH a realistic 1.38 m door bay
    // and a >= 1.85 m neighbour shop fit cleanly, so every door cut clears minHoleW.
    const doorBay = 1.38;
    const splitGap = 0.08;
    if (picked.kind === "door" && (s1 - s0) >= doorBay + splitGap + 1.85) {
      const doorW = Math.min(1.50, (s1 - s0) - splitGap - 1.85);
      let left = __bus.lotRoll(s0, s1, 0x0d00) < 0.5;
      const leftAt = bayOnFace(x, z, w, d, face, s0, s0 + doorW);
      const rightAt = bayOnFace(x, z, w, d, face, s1 - doorW, s1);
      const leftGap = __bus.entranceClearance(facePose(leftAt.x, leftAt.z, leftAt.w, leftAt.d, face, 0.5, 0.15, 0));
      const rightGap = __bus.entranceClearance(facePose(rightAt.x, rightAt.z, rightAt.w, rightAt.d, face, 0.5, 0.15, 0));
      if (Math.abs(leftGap - rightGap) > 0.8) left = leftGap > rightGap;
      const door0 = left ? s0 : s1 - doorW;
      const door1 = door0 + doorW;
      const shop0 = left ? door1 + splitGap : s0;
      const shop1 = left ? s1 : door0 - splitGap;
      plans.push({
        bay: bayOnFace(x, z, w, d, face, door0, door1),
        kind: "door", rng: picked.rng, zoneId: zoneId
      });
      let shopKind = "grocery";
      let shopRng = picked.rng;
      for (let t = 1; t <= 4; t++) {
        const again = chooseShop(zoneId, bay.x + t * 0.37, bay.z + t * 0.19, 0x51ed + i * 13 + t * 97);
        if (again.kind !== "door") { shopKind = again.kind; shopRng = again.rng; break; }
      }
      plans.push({
        bay: bayOnFace(x, z, w, d, face, shop0, shop1),
        kind: shopKind, rng: shopRng, zoneId: zoneId
      });
    } else {
      plans.push({ bay: bay, kind: picked.kind, rng: picked.rng, zoneId: zoneId });
    }
  }
  return plans;
}

function addShopMesh(geo, mat, x, y, z, rot, sx, sy, sz, data) {
  shopQueue.push({
    geo, mat, x, y, z, rot: rot || 0,
    sx: sx == null ? 1 : sx, sy: sy == null ? 1 : sy, sz: sz == null ? 1 : sz,
    data: data || null, az: addShopMesh.az,
    pinX: addShopMesh.pinX, pinZ: addShopMesh.pinZ,
    blade: addShopMesh.blade || null,
    spin: addShopMesh.spin || 0,
    // 0 streams with the walk camera. Outer roads and loose boards stay put.
    stay: addShopMesh.stay === 0 ? 0 : 1,
    // 0 all day, 1 only while this trade is open, 2 only while its gate is shut.
    hours: addShopMesh.hours || 0,
    trade: addShopMesh.trade || 0
  });
}

function flushShops() {
  const groups = {};
  for (let i = 0; i < shopQueue.length; i++) {
    const it = shopQueue[i];
    // One batch per 32 m cell, same split as the props, so a view down one
    // alley does not draw the shops on the far side of the fort.
    const key = it.geo.uuid + "|" + it.mat.uuid + "|" + __bus.blockQuad(it.x, it.z);
    let g = groups[key];
    if (!g) groups[key] = g = { geo: it.geo, mat: it.mat, items: [] };
    g.items.push(it);
  }
  const dummy = new THREE.Object3D();
  Object.keys(groups).forEach(key => {
    const g = groups[key];
    const mesh = new THREE.InstancedMesh(g.geo, g.mat, g.items.length);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    let pick = false;
    const bayData = new Array(g.items.length);
    for (let i = 0; i < g.items.length; i++) {
      const it = g.items[i];
      dummy.position.set(it.x, it.y, it.z);
      if (it.spin) {
        dummy.rotation.order = "YZX";
        dummy.rotation.set(0, it.rot, it.spin);
      } else {
        dummy.rotation.order = "XYZ";
        dummy.rotation.set(0, it.rot, 0);
      }
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      bayData[i] = it.data;
      if (it.data) pick = true;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (g.mat.transparent && g.mat.userData && g.mat.userData.paneRain) mesh.renderOrder = 5;
    if (pick) {
      mesh.userData.bayData = bayData;
      __bus.pickables.push(mesh);
    }
    if (g.items.some(it => it.az != null)) {
      const azs = new Float32Array(g.items.length);
      const pinX = new Float32Array(g.items.length);
      const pinZ = new Float32Array(g.items.length);
      let pinned = false;
      for (let i = 0; i < g.items.length; i++) {
        const it = g.items[i];
        azs[i] = it.az == null ? it.z : it.az;
        if (it.pinX == null || it.pinZ == null) {
          pinX[i] = NaN;
          pinZ[i] = NaN;
        } else {
          pinX[i] = it.pinX;
          pinZ[i] = it.pinZ;
          pinned = true;
        }
      }
      mesh.userData.pipeAz = azs;
      if (pinned) {
        mesh.userData.pinX = pinX;
        mesh.userData.pinZ = pinZ;
      }
    }
    if (g.items.some(it => it.blade)) mesh.userData.blades = g.items.map(it => it.blade || null);
    const stay = new Uint8Array(g.items.length);
    const hours = new Uint8Array(g.items.length);
    const trade = new Uint8Array(g.items.length);
    for (let i = 0; i < g.items.length; i++) {
      stay[i] = g.items[i].stay ? 1 : 0;
      hours[i] = g.items[i].hours || 0;
      trade[i] = g.items[i].trade || 0;
    }
    mesh.userData.shopStay = stay;
    mesh.userData.shopHours = hours;
    mesh.userData.shopTrade = trade;
    __bus.city.add(mesh);
  });
  shopQueue.length = 0;
}

function shopCheekHit(x0, x1, z0, z1, pad) {
  const p = pad || 0;
  const ix0 = Math.floor((x0 - p) / CHEEK_CELL), ix1 = Math.floor((x1 + p) / CHEEK_CELL);
  const iz0 = Math.floor((z0 - p) / CHEEK_CELL), iz1 = Math.floor((z1 + p) / CHEEK_CELL);
  for (let iz = iz0; iz <= iz1; iz++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const list = shopCheekGrid[ix + "," + iz];
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (p > 0) {
          if (x0 > c.x0 - p && x0 < c.x1 + p && z0 > c.z0 - p && z0 < c.z1 + p) return true;
        } else {
          if (Math.min(c.x1, x1) - Math.max(c.x0, x0) > 0.03 &&
              Math.min(c.z1, z1) - Math.max(c.z0, z0) > 0.03) return true;
        }
      }
    }
  }
  return false;
}

function addShopCheek(box) {
  shopCheeks.push(box);
  const ix0 = Math.floor(box.x0 / CHEEK_CELL), ix1 = Math.floor(box.x1 / CHEEK_CELL);
  const iz0 = Math.floor(box.z0 / CHEEK_CELL), iz1 = Math.floor(box.z1 / CHEEK_CELL);
  for (let iz = iz0; iz <= iz1; iz++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const k = ix + "," + iz;
      (shopCheekGrid[k] || (shopCheekGrid[k] = [])).push(box);
    }
  }
}

function shopBayMargin(span, movedHole) {
  if (movedHole) return 0.08;
  let m = span < 1.95 ? 0.14 : (span < 2.25 ? 0.18 : 0.24);
  if (span - m * 2 < 0.62) m = Math.max(0.05, (span - 0.62) / 2);
  return m;
}

function shopCounterPlan(roomD, openW) {
  const wall = -(roomD - 0.05);
  const deep = roomD >= 1.32;
  const frontD = deep ? 0.44 : (roomD < 0.78 ? 0.34 : 0.40);
  let frontOut = deep ? -0.52 : -0.42;
  const frontMin = wall + 0.05 + frontD * 0.5;
  const frontMax = -0.12 - frontD * 0.5;
  if (frontOut < frontMin) frontOut = frontMin;
  if (frontOut > frontMax) frontOut = frontMax;
  const frontW = deep
    ? Math.min(1.26, Math.max(0.54, openW * 0.44))
    : Math.min(1.12, Math.max(0.46, openW * 0.42));
  return { wall: wall, deep: deep, frontD: frontD, frontOut: frontOut, frontW: frontW, frontAlong: 0.62, frontTop: 0.88 };
}

function fitOpenShop(kind, put, openW, span, bay, face) {
  const tin = solidMat("tin", 0x4a4e4a, 0.78, 0.12);
  const amber = solidMat("amber", 0xc4a46a, 0.42, 0.06);
  const redG = solidMat("jarRed", 0x9d1c1c, 0.46, 0.04);
  const greenG = solidMat("jarGreen", 0x1e4a3a, 0.46, 0.04);
  const white = solidMat("ware", 0xe4ddd0, 0.82, 0.02);
  const flour = solidMat("flour", 0xf0e6d0, 0.92, 0);
  const felt = solidMat("felt", 0x1c6b3c, 0.84, 0);
  const cloth = solidMat("clothBlue", 0x1a3058, 0.84, 0);
  const fire = solidMat("furnace", 0xff7a32, 0.45, 0.08, 0.4, 0.85);
  const bolt = [
    solidMat("bolt0", 0x8d3a32, 0.86, 0),
    solidMat("bolt1", 0x1e4a3a, 0.86, 0),
    solidMat("bolt2", 0x24506a, 0.86, 0),
    solidMat("bolt3", 0xc4a46a, 0.86, 0),
    solidMat("bolt4", 0x6a3038, 0.86, 0)
  ];
  const basin = [
    solidMat("basin0", 0xb7bdb4, 0.8, 0.02),
    solidMat("basin1", 0xcbb888, 0.8, 0.02),
    solidMat("basin2", 0xa44e4c, 0.8, 0.02),
    solidMat("basin3", 0x667e84, 0.8, 0.02)
  ];
  const wood = shopFinish.timber;
  const dark = shopFinish.metal;
  const shelfW = Math.min(0.7, Math.max(0.36, openW * 0.42));
  const n = openW < 1.35 ? 3 : 5;
  const floorY = 0.332;
  // Sync front service counter geometry with placeBay() via shopCounterPlan()
  // so tabletop goods always sit flush on the deeper room's counter.
  const roomD = Math.min(SHOP_ROOM_MAX, Math.max(0.2, (bay && bay.room != null) ? bay.room : 0.7));
  const cplan = shopCounterPlan(roomD, openW);
  const wall = cplan.wall;
  const deepRoom = cplan.deep;
  const frontTop = cplan.frontTop;
  const frontAlong = cplan.frontAlong;
  const frontD = cplan.frontD;
  const frontOut = cplan.frontOut;
  const frontW = cplan.frontW;
  function onBox(top, sy) { return top + sy * 0.5; }
  function onJar(top, sy) { return top + 0.06 * sy; }
  function onTin(top, sy) { return top + 0.0225 * sy; }
  function onPot(top, sy) { return top + 0.14 * sy; }
  function onBulb(top, sy) { return top + 0.055 * sy; }
  function wallOut(depth) { return wall + depth * 0.5 - 0.008; }
  function lay(geo, mat, along, out, y, sx, sy, sz) {
    (put.raw || put)(geo, mat, along, out, y, sx, sy, sz);
  }
  let standAlong = frontAlong;
  let standOut = frontOut;
  let standTop = frontTop;
  let standW = frontW;
  let showAlong = 0.5;
  function spread(i, count, pitch) {
    const usable = Math.max(0.08, standW - 0.06);
    const p = count > 1 ? Math.min(pitch, usable / (count - 1)) : 0;
    return standAlong + ((i - (count - 1) * 0.5) * p) / span;
  }
  // A board above the counter, with two legs down to the counter top.
  function counterShelf(sw, sd, rise) {
    const top = standTop + rise;
    const w = Math.min(sw, standW - 0.06);
    const d = Math.min(sd, frontD - 0.08);
    put(shopGeo.box, wood, standAlong, standOut, top - 0.02, w, 0.04, d);
    const legH = top - 0.04 - standTop;
    if (legH > 0.04) {
      const ly = standTop + legH * 0.5;
      const ax = Math.max(0.04, w * 0.5 - 0.04) / span;
      put(shopGeo.box, wood, standAlong - ax, standOut, ly, 0.028, legH, 0.028);
      put(shopGeo.box, wood, standAlong + ax, standOut, ly, 0.028, legH, 0.028);
    }
    return { top: top, w: w };
  }
  // The bench occupies the right of the opening. Floor goods stay to its left,
  // and in front of the painted wall at the back of the recess.
  const marginM = (span - openW) * 0.5;
  const counterL = 0.64 * span - openW * 0.2;
  function fitFloor(wants) {
    const gap = 0.04;
    // Stay clear of both the 8 cm jamb cheek and the 16 cm open folded gate stack at the left edge.
    const lo = Math.max(marginM + 0.20, 0.26);
    const hi = Math.max(lo + 0.16, counterL - 0.03);
    const room = Math.max(0.16, hi - lo);
    let need = gap * Math.max(0, wants.length - 1);
    for (let i = 0; i < wants.length; i++) need += wants[i].w;
    const s = Math.min(1, room / Math.max(need, 0.01));
    let x = lo;
    return wants.map(w => {
      const ww = w.w * s;
      const dd = w.d * s;
      let cx = x + ww * 0.5;
      x += ww + gap * s;
      const rad = dd * 0.5;
      const back = Math.max(wall + 0.08 + rad, deepRoom ? Math.max(wall + 0.42 + rad, -0.68 + rad) : (-0.375 + rad));
      const front = -0.14 - rad;
      const out = back <= front ? (back + front) * 0.5 : Math.min(front, back);
      // A single piece can step along the opening until it is off a jamb.
      // Packed rows keep their gaps, so they do not step into each other.
      if (bay && face && wants.length === 1) {
        const maxCx = hi - ww * 0.5;
        for (let n = 0; n < 5 && cx < maxCx; n++) {
          const p = facePose(bay.x, bay.z, bay.w, bay.d, face, cx / span, out - SHOP_SEAT, 0);
          const hit = shopCheekHit(p.x, p.x, p.z, p.z, rad);
          if (!hit) break;
          cx = Math.min(maxCx, cx + Math.max(0.08, ww * 0.5));
        }
      }
      return { s, along: cx / span, out, w: ww, d: dd };
    });
  }
  // A box is centred on its placement. Legs run from the recess floor up to a top.
  function legs(mat, along, out, under, tw, td) {
    const legH = under - floorY;
    if (!(span > 0.6) || legH < 0.06) return;
    const y = floorY + legH / 2;
    const ax = Math.min(0.12, (tw * 0.5 - 0.04) / span);
    const oz = td * 0.5 - 0.04;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(s => {
      put(shopGeo.box, mat, along + s[0] * ax, out + s[1] * oz, y, 0.032, legH, 0.032);
    });
  }
  // A wide bay shutters everything past the mouth, and the shared counter sits
  // at along 0.62, which is behind that shutter. Goods in the opening then
  // have no top under them. When the counter misses the mouth, stand a table
  // in the opening and use that.
  {
    const kindSpec = SHOP_KIND[kind] || {};
    const mouthCap = (kindSpec.workshop || kind === "bbq" || kind === "noodle" || kind === "fishball") ? 2.15 : 2.6;
    const bayMargin = shopBayMargin(span, !!(bay && bay.movedHole));
    const mouthW = Math.min(openW * 0.96, mouthCap);
    const mouth0 = bayMargin / span;
    const mouth1 = mouth0 + mouthW / span;
    showAlong = (mouth0 + mouth1) * 0.5;
    const counter0 = frontAlong - frontW * 0.5 / span;
    const counter1 = frontAlong + frontW * 0.5 / span;
    const cover = (Math.min(mouth1, counter1) - Math.max(mouth0, counter0)) * span;
    if (cover < 0.28) {
      standAlong = (mouth0 + mouth1) * 0.5;
      standW = Math.min(0.78, Math.max(0.5, mouthW * 0.46));
      const td = Math.min(0.36, frontD - 0.04);
      put(shopGeo.box, wood, standAlong, standOut, standTop - 0.02, standW, 0.04, td);
      legs(wood, standAlong, standOut, standTop - 0.04, standW, td);
    }
  }
  function stockBackShelf(alongCenter, shelfWidth, items) {
    // Stocked upper wall shelf along the deeper back wall (y = 1.44 m).
    if (!deepRoom || shelfWidth < 0.4) return;
    const sOut = wallOut(0.20);
    const topY = 1.44;
    lay(shopGeo.box, wood, alongCenter, sOut, topY - 0.018, shelfWidth, 0.036, 0.20);
    const cnt = Math.min(items.length, Math.max(3, Math.floor(shelfWidth / 0.14)));
    const pitch = (shelfWidth - 0.12) / Math.max(1, cnt - 1);
    for (let i = 0; i < cnt; i++) {
      const ax = alongCenter + ((i - (cnt - 1) * 0.5) * pitch) / span;
      const it = items[i % items.length];
      if (it.geo === "jar") lay(shopGeo.jar, it.mat, ax, sOut, onJar(topY, it.s || 1.1), it.s || 1.1, it.s || 1.1, it.s || 1.1);
      else if (it.geo === "tin") lay(shopGeo.tin, it.mat, ax, sOut, onTin(topY, it.s || 1.1), it.s || 1.1, it.s || 1.1, it.s || 1.1);
      else lay(shopGeo.box, it.mat, ax, sOut, onBox(topY, it.h || 0.11), it.w || 0.09, it.h || 0.11, it.d || 0.09);
    }
  }
  const backCounterTop = floorY + 0.48;
  const backCounterOut = wall + 0.20;
  if (kind === "pharmacy") {
    const shelf = counterShelf(shelfW, 0.2, 0.16);
    const pitch = Math.min(0.11, shelf.w * 0.84 / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      put(shopGeo.jar, [amber, redG, greenG, white][i % 4], spread(i, n, pitch), standOut, onJar(shelf.top, 1), 1, 1, 1);
    }
    const fs = fitFloor([{ w: 0.5, d: 0.15 }])[0];
    put(shopGeo.shelf, shopFinish.shelf, fs.along, fs.out, floorY, fs.w / 0.56, 0.82, fs.d / 0.16);
    stockBackShelf(0.5, Math.min(1.25, openW * 0.58), [
      { geo: "jar", mat: amber, s: 1.15 }, { geo: "box", mat: white, w: 0.09, h: 0.12 },
      { geo: "jar", mat: greenG, s: 1.05 }, { geo: "jar", mat: redG, s: 1.1 },
      { geo: "box", mat: amber, w: 0.1, h: 0.1 }, { geo: "jar", mat: white, s: 1.15 }
    ]);
  } else if (kind === "bonesetter") {
    const shelf = counterShelf(Math.max(0.46, shelfW), 0.18, 0.16);
    const pitch = Math.min(0.1, shelf.w * 0.8 / 5);
    for (let i = 0; i < 3; i++) {
      put(shopGeo.box, white, standAlong + (i - 2.5) * pitch / span, standOut, onBox(shelf.top, 0.07), 0.09, 0.07, 0.09);
    }
    for (let i = 0; i < 3; i++) {
      put(shopGeo.jar, i % 2 ? amber : greenG, standAlong + (i + 0.5) * pitch / span, standOut, onJar(shelf.top, 1), 1, 1, 1);
    }
    const fs = fitFloor([{ w: 0.46, d: 0.15 }])[0];
    put(shopGeo.shelf, shopFinish.shelf, fs.along, fs.out, floorY, fs.w / 0.56, 0.78, fs.d / 0.16);
    stockBackShelf(0.5, Math.min(1.15, openW * 0.54), [
      { geo: "jar", mat: amber, s: 1.2 }, { geo: "jar", mat: greenG, s: 1.1 },
      { geo: "box", mat: white, w: 0.11, h: 0.09 }, { geo: "jar", mat: redG, s: 1.15 },
      { geo: "box", mat: white, w: 0.1, h: 0.11 }
    ]);
  } else if (kind === "herbal") {
    const spots = fitFloor([{ w: 0.34, d: 0.34 }, { w: 0.26, d: 0.26 }]);
    spots.forEach((spot, i) => {
      const xz = spot.w / 0.54;
      const sy = xz * (i ? 0.9 : 1);
      put(shopGeo.pot, tin, spot.along, spot.out, floorY + 0.14 * sy, xz, sy, xz);
    });
    const herbW = Math.min(openW * 0.34, 0.46);
    put(shopGeo.shelf, wood, standAlong, standOut, standTop, herbW / 0.56, 0.55, 0.62);
    if (deepRoom) {
      lay(shopGeo.pot, tin, 0.34, backCounterOut, onPot(backCounterTop, 0.9), 0.72, 0.9, 0.72);
      lay(shopGeo.pot, tin, 0.54, backCounterOut, onPot(backCounterTop, 0.8), 0.64, 0.8, 0.64);
      stockBackShelf(0.48, Math.min(1.1, openW * 0.5), [
        { geo: "jar", mat: amber }, { geo: "jar", mat: greenG }, { geo: "tin", mat: tin }, { geo: "jar", mat: amber }
      ]);
    }
  } else if (kind === "grocery") {
    if (openW >= 1.35) {
      // Open-front beverage cooler against the deep back wall, plus rear stock crates.
      const cream = solidMat("fridgeBody", 0xc4beb2, 0.62, 0.08);
      const fw = 0.48;
      const fd = Math.min(0.42, Math.max(0.24, roomD * 0.28));
      const fh = deepRoom ? 1.18 : 1.02;
      const fx = 0.22;
      const fout = wall + 0.05 + fd * 0.5;
      const yb = floorY;
      put(shopGeo.box, cream, fx, fout - fd * 0.5 + 0.014, yb + fh * 0.5, fw, fh, 0.028);
      put(shopGeo.box, cream, fx - (fw * 0.5 - 0.014) / span, fout, yb + fh * 0.5, 0.028, fh, fd);
      put(shopGeo.box, cream, fx + (fw * 0.5 - 0.014) / span, fout, yb + fh * 0.5, 0.028, fh, fd);
      put(shopGeo.box, cream, fx, fout, yb + fh - 0.014, fw, 0.028, fd);
      put(shopGeo.box, cream, fx, fout, yb + 0.016, fw, 0.032, fd);
      put(shopGeo.box, shopFinish.pane, fx, fout + fd * 0.5 - 0.01, yb + fh * 0.56, fw * 0.84, fh * 0.62, 0.01);
      put(shopGeo.box, cream, fx, fout - 0.02, yb + 0.38, fw * 0.78, 0.018, fd * 0.62);
      put(shopGeo.box, cream, fx, fout - 0.02, yb + 0.72, fw * 0.78, 0.018, fd * 0.62);
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 3; i++) {
          put(shopGeo.jar, [amber, greenG, redG][i], fx + (i - 1) * 0.09 / span, fout - 0.02, yb + 0.42 + r * 0.32, 0.42, 0.85, 0.42);
        }
      }
      put(shopGeo.box, wood, 0.74, wall + 0.22, floorY + 0.16, 0.36, 0.32, 0.28);
      if (deepRoom) put(shopGeo.box, shopFinish.cratePlastic, 0.74, wall + 0.22, floorY + 0.46, 0.34, 0.26, 0.26);
    }
    const rackW = Math.min(shelfW, standW - 0.08);
    const rackD = 0.16;
    const rackOut = standOut - 0.06;
    const lowTop = standTop + 0.28;
    const highTop = standTop + 0.58;
    put(shopGeo.box, wood, standAlong, rackOut, lowTop - 0.015, rackW, 0.03, rackD);
    put(shopGeo.box, wood, standAlong, rackOut, highTop - 0.015, rackW, 0.03, rackD);
    const rackH = highTop - standTop;
    const ax = Math.max(0.04, rackW * 0.5 - 0.03) / span;
    put(shopGeo.box, wood, standAlong - ax, rackOut, standTop + rackH * 0.5, 0.028, rackH, 0.028);
    put(shopGeo.box, wood, standAlong + ax, rackOut, standTop + rackH * 0.5, 0.028, rackH, 0.028);
    const pitch = Math.min(0.07, rackW * 0.8 / 3);
    for (let i = 0; i < 4; i++) {
      const gx = standAlong + (i - 1.5) * pitch / span;
      put(shopGeo.box, bolt[i], gx, rackOut, onBox(lowTop, 0.09), 0.05, 0.09, 0.05);
      put(shopGeo.tin, bolt[(i + 1) % 5], gx, rackOut, onTin(highTop, 1), 1, 1, 1);
    }
    put(shopGeo.jar, amber, spread(0, 2, 0.24), standOut + 0.1, onJar(standTop, 2.1), 2.2, 2.1, 2.2);
    put(shopGeo.jar, greenG, spread(1, 2, 0.24), standOut + 0.1, onJar(standTop, 1.8), 1.7, 1.8, 1.7);
    stockBackShelf(0.58, Math.min(1.15, openW * 0.48), [
      { geo: "box", mat: bolt[0], w: 0.09, h: 0.14 }, { geo: "tin", mat: bolt[3], s: 1.2 },
      { geo: "jar", mat: amber, s: 1.15 }, { geo: "box", mat: bolt[2], w: 0.1, h: 0.12 },
      { geo: "tin", mat: bolt[1], s: 1.15 }
    ]);
  } else if (kind === "rice") {
    const riceOut = Math.min(-0.30, Math.max(wall + 0.22, -0.34));
    put(shopGeo.sack, shopFinish.sack, 0.30, riceOut, 0.312, 0.95, 1, 0.95);
    put(shopGeo.sack, shopFinish.sack, 0.46, riceOut - 0.02, 0.31, 1, 1.05, 1);
    put(shopGeo.box, wood, 0.72, riceOut, 0.582, 0.28, 0.5, 0.16);
    if (deepRoom) {
      // Second tiered stack of burlap sacks deeper in the storeroom.
      const sackBack = Math.max(wall + 0.42, -1.08);
      put(shopGeo.sack, shopFinish.sack, 0.28, sackBack, 0.312, 1.05, 1.1, 1.05);
      put(shopGeo.sack, shopFinish.sack, 0.28, sackBack, 0.58, 0.92, 0.95, 0.92);
      put(shopGeo.sack, shopFinish.sack, 0.46, sackBack - 0.06, 0.312, 1.0, 1.05, 1.0);
    }
  } else if (kind === "cafe") {
    const gap = 0.02;
    const potW = 0.28;
    const jarW = 0.08;
    const trayW = 0.24;
    const need = potW + jarW + jarW + trayW + gap * 3;
    const usable = Math.max(0.3, standW - 0.04);
    const sc = Math.min(1, usable / need);
    let x = -usable * 0.5;
    function take(w) {
      const ww = w * sc;
      const cx = standAlong + (x + ww * 0.5) / span;
      x += ww + gap * sc;
      return cx;
    }
    const potA = take(potW);
    const jarA = take(jarW);
    const jarB = take(jarW);
    const trayA = take(trayW);
    put(shopGeo.pot, tin, potA, standOut, onPot(standTop, 0.6), 0.55 * sc, 0.6, 0.55 * sc);
    put(shopGeo.jar, white, jarA, standOut, onJar(standTop, 0.55), 0.7, 0.55, 0.7);
    put(shopGeo.jar, amber, jarB, standOut, onJar(standTop, 0.55), 0.7, 0.55, 0.7);
    const trayTop = standTop + 0.012;
    put(shopGeo.box, tin, trayA, standOut, standTop + 0.006, 0.24 * sc, 0.012, 0.16);
    put(shopGeo.jar, white, trayA - 0.045 * sc / span, standOut, onJar(trayTop, 0.75), 0.8, 0.75, 0.8);
    put(shopGeo.jar, white, trayA + 0.045 * sc / span, standOut, onJar(trayTop, 0.75), 0.8, 0.75, 0.8);
    if (deepRoom && openW >= 1.6) {
      // Interior cha chaan teng / bing sutt table + pair of stools on the left side.
      const tblOut = Math.max(wall + 0.56, -0.96);
      const tblW = Math.min(0.56, openW * 0.28);
      const tblD = 0.44;
      const tblTop = floorY + 0.56;
      const tblA = 0.27;
      put(shopGeo.box, white, tblA, tblOut, tblTop - 0.018, tblW, 0.036, tblD);
      legs(dark, tblA, tblOut, tblTop - 0.036, tblW, tblD);
      const stoolMat = solidMat("cafeStool", 0x1e4a3a, 0.55, 0.05);
      put(shopGeo.stool, stoolMat, tblA, tblOut + 0.30, floorY, 1, 1, 1);
      put(shopGeo.stool, stoolMat, tblA, tblOut - 0.30, floorY, 1, 1, 1);
      stockBackShelf(0.56, Math.min(1.15, openW * 0.5), [
        { geo: "tin", mat: tin, s: 1.2 }, { geo: "jar", mat: white, s: 1.0 },
        { geo: "jar", mat: amber, s: 1.1 }, { geo: "tin", mat: redG, s: 1.15 },
        { geo: "jar", mat: white, s: 1.0 }
      ]);
    }
  } else if (kind === "barber") {
    const chairOut = deepRoom ? Math.max(wall + 0.66, -0.78) : Math.min(-0.28, Math.max(wall + 0.22, -0.36));
    put(shopGeo.chair, shopFinish.chair, 0.38, chairOut, 0.32, 0.92, 0.92, 0.92);
    lay(shopGeo.box, tin, 0.52, wallOut(0.025), 1.32, Math.min(0.82, openW * 0.42), 0.58, 0.025);
    if (deepRoom) {
      // Back dressing ledge with tonic bottles + small side waiting bench.
      lay(shopGeo.box, wood, 0.52, wallOut(0.22), 0.90, Math.min(0.95, openW * 0.48), 0.035, 0.22);
      for (let i = 0; i < 4; i++) {
        lay(shopGeo.jar, [white, greenG, amber, redG][i], 0.52 + (i - 1.5) * 0.13 / span, wallOut(0.16), onJar(0.918, 0.9), 0.8, 0.9, 0.8);
      }
      if (openW >= 1.75) {
        const bOut = Math.max(wall + 0.42, -1.16);
        put(shopGeo.box, wood, 0.80, bOut, floorY + 0.34, 0.34, 0.04, 0.58);
        legs(wood, 0.80, bOut, floorY + 0.32, 0.34, 0.58);
      }
    }
  } else if (kind === "electrical") {
    const benchOut = deepRoom ? -0.54 : -0.42;
    const benchW = Math.min(0.82, Math.max(0.44, openW * 0.42));
    put(shopGeo.box, wood, 0.42, benchOut, floorY + 0.22, benchW, 0.44, 0.03);
    put(shopGeo.box, wood, 0.42, benchOut + 0.02, 0.78, benchW, 0.04, 0.34);
    [[-0.18, 0.16, 0.1, 0.12], [0, 0.14, 0.08, 0.11], [0.18, 0.18, 0.11, 0.13]].forEach(s => {
      put(shopGeo.box, dark, 0.42 + s[0] / span, benchOut + 0.06, 0.8 + s[2] * 0.5, s[1], s[2], s[3]);
    });
    const panelD = 0.025;
    const panelOut = wallOut(panelD);
    for (let i = 0; i < 3; i++) lay(shopGeo.box, white, showAlong + (i - 1) * 0.14 / span, panelOut, 1.35, 0.1, 0.08, panelD);
    const cx = showAlong + 0.34 / span;
    const cy = 1.58;
    const cout = wallOut(0.22);
    lay(shopGeo.box, tin, cx, cout, cy, 0.22, 0.012, 0.22);
    lay(shopGeo.box, tin, cx, cout, cy - 0.2, 0.22, 0.012, 0.22);
    [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]].forEach(p => {
      lay(shopGeo.box, tin, cx + p[0] / span, cout + p[1], cy - 0.1, 0.012, 0.2, 0.012);
    });
    lay(shopGeo.bulb, amber, cx, cout, cy - 0.1, 0.7, 0.7, 0.7);
    stockBackShelf(0.45, Math.min(1.1, openW * 0.5), [
      { geo: "box", mat: dark, w: 0.14, h: 0.11 }, { geo: "box", mat: white, w: 0.12, h: 0.09 },
      { geo: "box", mat: dark, w: 0.15, h: 0.12 }, { geo: "box", mat: bolt[2], w: 0.11, h: 0.1 }
    ]);
  } else if (kind === "hardware") {
    const railW = Math.min(0.68, openW * 0.46);
    const railD = 0.03;
    const railOut = wallOut(railD);
    lay(shopGeo.box, dark, showAlong, railOut, 1.48, railW, 0.04, railD);
    const toolPitch = Math.min(0.06, railW * 0.8 / 4);
    for (let i = 0; i < 5; i++) lay(shopGeo.box, tin, showAlong + (i - 2) * toolPitch / span, railOut, 1.34, 0.018, 0.28, 0.018);
    const hp = fitFloor([{ w: 0.3, d: 0.3 }])[0];
    const hxz = hp.w / 0.54;
    put(shopGeo.pot, tin, hp.along, hp.out, floorY + 0.14 * (0.6 * hxz / 0.55), hxz, 0.6 * hxz / 0.55, hxz);
    if (deepRoom) {
      lay(shopGeo.box, dark, 0.34, backCounterOut, onBox(backCounterTop, 0.14), 0.24, 0.14, 0.18);
      lay(shopGeo.pot, tin, 0.58, backCounterOut, onPot(backCounterTop, 0.55), 0.55, 0.55, 0.55);
    }
  } else if (kind === "mahjong") {
    const mjW = Math.min(0.76, openW * 0.42);
    const mjD = deepRoom ? 0.56 : Math.min(0.40, Math.max(0.28, roomD - 0.26));
    const mjOut = deepRoom ? Math.max(wall + 0.58, -0.92) : Math.min(-0.14 - mjD * 0.5, Math.max(wall + 0.08 + mjD * 0.5, -0.38));
    put(shopGeo.box, wood, 0.48, mjOut, 0.58, mjW, 0.14, mjD);
    legs(wood, 0.48, mjOut, 0.51, mjW, mjD);
    put(shopGeo.box, felt, 0.48, mjOut, 0.665, mjW - 0.06, 0.03, mjD - 0.06);
    for (let i = 0; i < 4; i++) put(shopGeo.box, white, 0.48 + (i - 1.5) * 0.035 / span, mjOut + 0.02, 0.70, 0.028, 0.04, 0.04);
    if (deepRoom) {
      const sMat = solidMat("mjStool", 0x5c3624, 0.72, 0.04);
      const sx = (mjW * 0.5 + 0.18) / span;
      put(shopGeo.stool, sMat, 0.48 - sx, mjOut, floorY, 1, 1, 1);
      put(shopGeo.stool, sMat, 0.48 + sx, mjOut, floorY, 1, 1, 1);
      put(shopGeo.stool, sMat, 0.48, mjOut + mjD * 0.5 + 0.18, floorY, 1, 1, 1);
    }
  } else if (kind === "paikau") {
    const pkW = Math.min(0.74, openW * 0.4);
    const pkD = deepRoom ? 0.54 : Math.min(0.38, Math.max(0.26, roomD - 0.26));
    const pkOut = deepRoom ? Math.max(wall + 0.58, -0.92) : Math.min(-0.14 - pkD * 0.5, Math.max(wall + 0.08 + pkD * 0.5, -0.38));
    put(shopGeo.box, wood, 0.48, pkOut, 0.58, pkW, 0.14, pkD);
    legs(wood, 0.48, pkOut, 0.51, pkW, pkD);
    put(shopGeo.box, cloth, 0.48, pkOut, 0.665, pkW - 0.06, 0.03, pkD - 0.06);
    if (deepRoom) {
      const sMat = solidMat("pkStool", 0x4a2422, 0.72, 0.04);
      const sx = (pkW * 0.5 + 0.18) / span;
      put(shopGeo.stool, sMat, 0.48 - sx, pkOut, floorY, 1, 1, 1);
      put(shopGeo.stool, sMat, 0.48 + sx, pkOut, floorY, 1, 1, 1);
    }
  } else if (kind === "dogmeat") {
    const spot = fitFloor([{ w: 0.38, d: 0.3 }])[0];
    const bh = 0.26 * spot.s;
    put(shopGeo.box, dark, spot.along, spot.out, floorY + bh * 0.5, 0.34 * spot.s, bh, 0.26 * spot.s);
    const ps = 0.5 * spot.s;
    put(shopGeo.pot, tin, spot.along, spot.out, floorY + bh + 0.14 * ps, 0.65 * spot.s, ps, 0.65 * spot.s);
    put(shopGeo.box, fire, spot.along, spot.out + 0.08 * spot.s, floorY + bh * 0.72, 0.14 * spot.s, 0.035 * spot.s, 0.02);
    if (deepRoom) {
      lay(shopGeo.pot, tin, 0.44, backCounterOut, onPot(backCounterTop, 0.75), 0.7, 0.75, 0.7);
    }
  } else if (kind === "fishball") {
    const spot = fitFloor([{ w: 0.62, d: 0.62 }])[0];
    const xz = spot.w / 0.54;
    const sy = 0.4 * xz / 1.2;
    put(shopGeo.pot, tin, spot.along, spot.out, floorY + 0.14 * sy, xz, sy, xz);
    for (let i = 0; i < 5; i++) {
      put(shopGeo.box, white, spot.along + ((i % 3) - 1) * 0.07 / span, spot.out + (i < 3 ? -0.04 : 0.05), floorY + 0.08, 0.14, 0.025, 0.05);
    }
    const boardW = Math.min(0.36, openW * 0.28, standW - 0.08);
    const boardTop = standTop + 0.04;
    put(shopGeo.box, wood, standAlong, standOut, standTop + 0.02, boardW, 0.04, 0.1);
    const ball = 0.48;
    for (let i = 0; i < 4; i++) {
      put(shopGeo.bulb, white, standAlong + ((i % 2) - 0.5) * 0.06 / span, standOut, onBulb(boardTop, ball) + Math.floor(i / 2) * 0.11 * ball, ball, ball, ball);
    }
    if (deepRoom) {
      lay(shopGeo.pot, basin[0], 0.36, backCounterOut, onPot(backCounterTop, 0.5), 0.65, 0.5, 0.65);
      lay(shopGeo.box, white, 0.56, backCounterOut, onBox(backCounterTop, 0.06), 0.26, 0.06, 0.2);
    }
  } else if (kind === "noodle") {
    const slabW = Math.min(0.7, openW * 0.4, standW - 0.04);
    const slabD = Math.min(0.36, frontD - 0.06);
    put(shopGeo.box, flour, standAlong, standOut, onBox(standTop, 0.06), slabW, 0.06, slabD);
    const railW = deepRoom ? 0.48 : 0.26;
    const railD = 0.03;
    const railOut = wallOut(railD);
    lay(shopGeo.box, dark, standAlong, railOut, 1.50, railW, 0.04, railD);
    const strand = Math.min(0.038, railW * 0.85 / 7);
    const scnt = deepRoom ? 8 : 6;
    for (let i = 0; i < scnt; i++) lay(shopGeo.box, flour, standAlong + (i - (scnt - 1) * 0.5) * strand / span, railOut, 1.34, 0.012, 0.36, 0.012);
    if (deepRoom) {
      lay(shopGeo.sack, shopFinish.sack, 0.26, wall + 0.24, floorY, 0.9, 0.95, 0.9);
      lay(shopGeo.box, flour, 0.46, backCounterOut, onBox(backCounterTop, 0.05), 0.34, 0.05, 0.22);
    }
  } else if (kind === "bbq") {
    const spot = fitFloor([{ w: 0.42, d: 0.28 }])[0];
    const sy = 0.5 * spot.s;
    put(shopGeo.box, dark, spot.along, spot.out, floorY + sy * 0.5, 0.38 * spot.s, sy, 0.26 * spot.s);
    put(shopGeo.box, fire, spot.along, spot.out + 0.07 * spot.s, floorY + sy * 0.62, 0.2 * spot.s, 0.07 * spot.s, 0.02);
    put(shopGeo.pot, tin, spot.along, spot.out, floorY + sy + 0.05, 1.2 * spot.s, 0.32 * spot.s, 1.2 * spot.s);
    if (deepRoom) {
      // Chopping block & sauce pots on the rear prep counter.
      lay(shopGeo.box, wood, 0.44, backCounterOut, onBox(backCounterTop, 0.09), 0.30, 0.09, 0.24);
      lay(shopGeo.jar, redG, 0.62, backCounterOut, onJar(backCounterTop, 1.2), 1.1, 1.2, 1.1);
    }
  } else if (kind === "tofu") {
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 3; i++) put(shopGeo.box, white, spread(i, 3, 0.09), standOut, onBox(standTop, 0.05) + r * 0.05, 0.07, 0.05, 0.07);
    }
    const tp = fitFloor([{ w: 0.34, d: 0.34 }])[0];
    const txz = tp.w / 0.54;
    const tsy = 0.62 * txz / 1.05;
    put(shopGeo.pot, tin, tp.along, tp.out, floorY + 0.14 * tsy, txz, tsy, txz);
    if (deepRoom) {
      lay(shopGeo.pot, tin, 0.42, backCounterOut, onPot(backCounterTop, 0.72), 0.72, 0.72, 0.72);
    }
  } else if (kind === "candy") {
    const shelf = counterShelf(shelfW, 0.18, 0.19);
    const pitch = Math.min(0.11, shelf.w * 0.84 / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      put(shopGeo.jar, [redG, amber, greenG, white][i % 4], spread(i, n, pitch), standOut, onJar(shelf.top, 1.15), 1, 1.15, 1);
    }
    stockBackShelf(0.5, Math.min(1.15, openW * 0.54), [
      { geo: "jar", mat: redG, s: 1.25 }, { geo: "jar", mat: amber, s: 1.2 },
      { geo: "jar", mat: greenG, s: 1.15 }, { geo: "jar", mat: white, s: 1.2 },
      { geo: "jar", mat: redG, s: 1.15 }
    ]);
  } else if (kind === "plastic") {
    const spot = fitFloor([{ w: 0.32, d: 0.32 }])[0];
    const xz = spot.w / 0.54;
    const sy = Math.min(0.36, xz);
    const y0 = floorY + 0.14 * sy;
    const pitch = 0.3125 * sy + 0.012;
    for (let i = 0; i < 3; i++) put(shopGeo.pot, basin[i], spot.along, spot.out, y0 + i * pitch, xz, sy, xz);
    if (deepRoom) {
      for (let i = 0; i < 4; i++) lay(shopGeo.pot, basin[(i + 1) % 4], 0.46, backCounterOut, onPot(backCounterTop, 0.34) + i * 0.11, 0.64, 0.34, 0.64);
    }
  } else if (kind === "textile") {
    const bw = Math.min(0.5, openW * 0.34, standW - 0.06);
    const bd = Math.min(0.28, frontD - 0.06);
    const bh = 0.045;
    for (let i = 0; i < 5; i++) put(shopGeo.box, bolt[i], standAlong, standOut, onBox(standTop, bh) + i * bh, bw, bh, bd);
    if (deepRoom) {
      for (let i = 0; i < 5; i++) lay(shopGeo.box, bolt[(i + 2) % 5], 0.44, backCounterOut, onBox(backCounterTop, 0.055) + i * 0.055, 0.46, 0.055, 0.24);
      stockBackShelf(0.5, Math.min(1.1, openW * 0.5), [
        { geo: "box", mat: bolt[0], w: 0.18, h: 0.08 }, { geo: "box", mat: bolt[1], w: 0.18, h: 0.08 },
        { geo: "box", mat: bolt[2], w: 0.18, h: 0.08 }, { geo: "box", mat: bolt[3], w: 0.18, h: 0.08 }
      ]);
    }
  } else if (kind === "joss") {
    const jossOut = deepRoom ? -0.38 : Math.min(-0.26, Math.max(wall + 0.18, -0.32));
    put(shopGeo.jar, redG, 0.30, jossOut, 0.434, 1.3, 1.7, 1.3);
    put(shopGeo.jar, redG, 0.42, jossOut, 0.407, 1, 1.25, 1);
    put(shopGeo.box, amber, 0.72, jossOut, 0.442, 0.16, 0.22, 0.1);
    for (let i = 0; i < 5; i++) put(shopGeo.box, amber, 0.30 + (i - 2) * 0.012 / span, jossOut, 0.66, 0.012, 0.32, 0.012);
    stockBackShelf(0.5, Math.min(1.1, openW * 0.5), [
      { geo: "box", mat: amber, w: 0.14, h: 0.14 }, { geo: "jar", mat: redG, s: 1.2 },
      { geo: "box", mat: amber, w: 0.16, h: 0.12 }, { geo: "jar", mat: redG, s: 1.15 }
    ]);
  } else if (kind === "water") {
    const spots = fitFloor([{ w: 0.56, d: 0.22 }, { w: 0.34, d: 0.34 }, { w: 0.26, d: 0.26 }]);
    const trough = spots[0];
    put(shopGeo.box, tin, trough.along, trough.out, floorY + 0.1 * trough.s, 0.56 * trough.s, 0.2 * trough.s, 0.22 * trough.s);
    const buckets = [
      [spots[1], solidMat("wbucket", 0x66726e, 0.82, 0.06), 0.65, 0.7],
      [spots[2], solidMat("wbucket2", 0x1a4a62, 0.48, 0.16), 0.5, 0.6]
    ];
    buckets.forEach(b => {
      const xz = b[0].w / 0.54;
      const sy = b[3] * xz / b[2];
      put(shopGeo.pot, b[1], b[0].along, b[0].out, floorY + 0.14 * sy, xz, sy, xz);
    });
    if (deepRoom) {
      lay(shopGeo.pot, solidMat("wbucket2", 0x1a4a62, 0.48, 0.16), 0.36, backCounterOut, onPot(backCounterTop, 0.72), 0.65, 0.72, 0.65);
    }
  } else if (kind === "dentist" || kind === "doctor") {
    const cream = solidMat("dental", 0xe6e0d4, 0.58, 0.06);
    const black = solidMat("dentalSeat", 0x16181a, 0.5, 0.06);
    const front = glassFront(openW);
    const winCenterM = front.winW > 0
      ? (span - openW) * 0.5 + front.doorW + front.gap + front.winW * 0.5
      : (span - openW) * 0.5 + front.doorW * 0.5;
    const ua = Math.max(0.18, Math.min(0.82, winCenterM / span));
    // Seat dental chair and console naturally inside the treatment room, strictly clear of both the front glass and rear wall.
    const chairOut = deepRoom ? Math.max(wall + 0.72, -0.58) : Math.min(-0.26, Math.max(wall + 0.32, -0.34));
    const unitOut = Math.max(wall + 0.18, chairOut - 0.24);
    const unitH = 0.92;
    put(shopGeo.box, cream, ua, unitOut, floorY + unitH * 0.5, 0.34, unitH, 0.28);
    put(shopGeo.box, tin, ua, unitOut + 0.06, floorY + unitH + 0.012, 0.16, 0.02, 0.1);
    put(shopGeo.box, cream, ua, chairOut, floorY + 0.26, 0.07, 0.52, 0.07);
    put(shopGeo.box, black, ua, chairOut, 0.86, 0.4, 0.06, 0.24);
    put(shopGeo.box, black, ua, chairOut - 0.04, 1.12, 0.36, 0.42, 0.05);
    const lamp = solidMat("dentalLamp", 0xf3efe4, 0.32, 0.04, 0.7, 0.95);
    const lampOut = unitOut;
    const unitTop = floorY + unitH;
    const armY = 1.7;
    const stemH = armY - unitTop;
    if (stemH > 0.04) put(shopGeo.box, tin, ua, lampOut, unitTop + stemH * 0.5, 0.018, stemH, 0.018);
    put(shopGeo.box, tin, ua, (lampOut + chairOut) * 0.5, armY, 0.05, 0.016, Math.max(0.26, Math.abs(chairOut - lampOut) + 0.12));
    put(shopGeo.bulb, lamp, ua, chairOut, armY - 0.04, 2.0, 0.7, 2.0);
    if (deepRoom) {
      stockBackShelf(ua, Math.min(0.95, openW * 0.45), [
        { geo: "box", mat: white, w: 0.14, h: 0.11 }, { geo: "jar", mat: amber, s: 1.0 },
        { geo: "jar", mat: white, s: 1.05 }, { geo: "box", mat: tin, w: 0.12, h: 0.1 }
      ]);
    }
    if (kind === "doctor") {
      const crossOut = wallOut(0.02);
      lay(shopGeo.box, redG, standAlong, crossOut, 1.35, 0.16, 0.04, 0.02);
      lay(shopGeo.box, redG, standAlong, crossOut, 1.35, 0.04, 0.16, 0.02);
    }
  }
}

function noteLaneMouth(bay, face) {
  const mid = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.05, 0);
  const span = (face === "n" || face === "s") ? bay.w : bay.d;
  laneMouths.push({
    x: mid.x, z: mid.z,
    along: (face === "n" || face === "s") ? "x" : "z",
    half: Math.max(0.34, span * 0.34)
  });
}

// A clinic front is a door and a display window filling the bay. The window
// used to stop at 1.7 m, so a wide lot read as a thin shop beside a blank wall.
// A bay too narrow for both is a glazed door, not a window and a door forced
// past the jambs.
function glassFront(openW) {
  const gap = 0.07;
  if (openW < 1.45) {
    const doorW = Math.min(0.92, Math.max(0.62, openW * 0.86));
    return { doorW: doorW, winW: 0, gap: 0, unit: doorW, glazedDoor: true };
  }
  const doorW = Math.min(0.88, Math.max(0.74, openW * 0.22));
  const winW = Math.max(0.55, openW - doorW - gap);
  return { doorW: doorW, winW: winW, gap: gap, unit: doorW + gap + winW, glazedDoor: false };
}

function noteShopFront(bay, face, kind, shut, depth) {
  const deep = Math.min(SHOP_ROOM_MAX, Math.max(0.2, depth || 0.7));
  let x0 = bay.x, z0 = bay.z, x1 = bay.x + bay.w, z1 = bay.z + bay.d;
  if (face === "n") z1 = Math.min(z1, bay.z + deep);
  else if (face === "s") z0 = Math.max(z0, bay.z + bay.d - deep);
  else if (face === "w") x1 = Math.min(x1, bay.x + deep);
  else x0 = Math.max(x0, bay.x + bay.w - deep);
  if (x1 - x0 < 0.15 || z1 - z0 < 0.15) return;
  shopFronts.push({ x: x0, z: z0, x2: x1, z2: z1, kind: kind, shut: !!shut });
}

function keeperBuildWidth(kind) {
  if (kind === "bbq" || kind === "dogmeat") return 1.22;
  if (kind === "mahjong") return 1.15;
  if (kind === "grocery" || kind === "rice" || kind === "fishball" || kind === "noodle" || kind === "water") return 1.09;
  if (kind === "plastic" || kind === "paikau" || kind === "dentist" || kind === "doctor") return 1.03;
  return 0.96;
}

function noteShopkeeper(bay, face, kind, data, hasAwning) {
  const spec = SHOP_KIND[kind] || {};
  const glass = !!spec.glass;
  const veiled = kind === "mahjong" || kind === "paikau";
  const make = !!(spec.workshop || kind === "herbal");
  const roomFit = Math.min(SHOP_ROOM_MAX, Math.max(0.34, bay.room == null ? 0.7 : bay.room));
  const deep = roomFit >= 1.32;
  const backFace = -(roomFit - 0.05);
  // Target keeper working corridor inside the deeper room: behind the service
  // counter (or beside the treatment/barber chair) and ahead of the back shelf.
  let along = deep ? 0.58 : 0.42;
  let depth = deep ? Math.max(backFace + 0.46, -1.04) : -0.34;
  if (glass) {
    along = 0.36;
    depth = deep ? Math.max(backFace + 0.44, -0.96) : -0.62;
  } else if (veiled) {
    along = 0.52;
    depth = deep ? Math.max(backFace + 0.36, -1.32) : -0.46;
  } else if (make) {
    along = 0.56;
    depth = deep ? Math.max(backFace + 0.46, -1.06) : -0.36;
  } else if (kind === "barber") {
    along = 0.46;
    depth = deep ? Math.max(backFace + 0.40, -1.16) : -0.34;
  }
  const span = bay.span || 4;
  const thin = span < 2.2;
  const compact = roomFit < 1.05 || span < 1.85;
  const roll = __bus.lotRoll(bay.x + bay.w * 0.5, bay.z + bay.d * 0.5, 0x51 + Math.floor(span * 10));
  let stance = "work";
  if (compact) stance = (roll < 0.58 && span >= 1.1 && roomFit >= 0.85) ? "sit" : "idle";
  else if (thin && !deep) stance = roomFit >= 0.85 ? "sit" : "idle";
  else if (roll < 0.32) stance = "sit";
  else if (roll < 0.62) stance = "idle";
  if (kind === "barber" && !thin && stance === "sit") stance = "idle";
  if (stance === "sit" && (span < 1.05 || roomFit < 0.82)) stance = "idle";
  // Keep initial keeper target strictly between rear plaster wall (+0.17 m) and gate clearance line.
  const minPrefOut = backFace - SHOP_SEAT + 0.17;
  const maxPrefOut = Math.max(minPrefOut, -0.74);
  const clampedPrefOut = Math.min(Math.min(-0.66, maxPrefOut), Math.max(minPrefOut, depth - SHOP_SEAT));
  const seat = {
    face: face, x: bay.x, z: bay.z, w: bay.w, d: bay.d, span: span,
    room: roomFit, roomW: bay.roomW || 0, movedHole: !!bay.movedHole,
    kind: kind, glass: glass,
    prefAlong: along, prefOut: clampedPrefOut,
    lotX: data.x, lotZ: data.z, lotW: data.w, lotD: data.d
  };
  const spot = facePose(bay.x, bay.z, bay.w, bay.d, face, along, clampedPrefOut, 0.33);
  const mouth = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, -SHOP_SEAT, 0.33);
  if (massCovers(spot.x, spot.z, data.x, data.z, data.w, data.d)) return;
  const rot = spot.rot;
  shopPosts.push({
    x: spot.x, y: 0.33, z: spot.z, rot: rot, kind: kind,
    mouthX: mouth.x, mouthZ: mouth.z,
    fx: Math.sin(rot), fz: Math.cos(rot),
    stance: stance, span: span, seat: seat, awning: !!hasAwning
  });
}

// Keepers used to stand in the mouth, turned toward the party wall, so a
// working arm crossed the gate into the next shop's crates. Sitters and
// standers both face the street from the deepest clear spot in their own room.
function settleSeatedKeepers() {
  const BACK = 0.14, KNEE = 0.44, HALF = 0.18, GAP = 0.04;
  const solids = [];
  const CELL = 2.2;
  const grid = Object.create(null);
  function boundsOf(geo) {
    let box = geo.userData && geo.userData.seatBox;
    if (box) return box;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    box = {
      cx: (bb.min.x + bb.max.x) * 0.5, cy: (bb.min.y + bb.max.y) * 0.5, cz: (bb.min.z + bb.max.z) * 0.5,
      hx: (bb.max.x - bb.min.x) * 0.5, hy: (bb.max.y - bb.min.y) * 0.5, hz: (bb.max.z - bb.min.z) * 0.5
    };
    if (!geo.userData) geo.userData = {};
    geo.userData.seatBox = box;
    return box;
  }
  function addSolid(it) {
    // Keepers only staff shops during open hours; closed-hour shutters/gates (hours === 2) must not block placement.
    if (!it.geo || it.hours === 2) return;
    const b = boundsOf(it.geo);
    const sx = Math.abs(it.sx == null ? 1 : it.sx);
    const sy = Math.abs(it.sy == null ? 1 : it.sy);
    const sz = Math.abs(it.sz == null ? 1 : it.sz);
    const hx = b.hx * sx, hy = b.hy * sy, hz = b.hz * sz;
    if (hx < 0.004 || hy < 0.004 || hz < 0.004) return;
    const rot = it.rot || 0;
    const ce = Math.cos(rot), se = Math.sin(rot);
    const lx = b.cx * (it.sx == null ? 1 : it.sx);
    const ly = b.cy * (it.sy == null ? 1 : it.sy);
    const lz = b.cz * (it.sz == null ? 1 : it.sz);
    const x = it.x + lx * ce + lz * se;
    const y = it.y + ly;
    const z = it.z - lx * se + lz * ce;
    const y0 = y - hy, y1 = y + hy;
    if (y1 < 0.34 || y0 > 1.72) return;
    // A counter top is a thin board. A seated lap passes under it. A standing
    // chest does not, so the board stays in the list and the stance decides.
    const slab = hy < 0.05 && hx > hy * 2 && hz > hy * 2 && y > 0.72 && y < 1.05;
    const solid = {
      x: x, z: z, y0: y0, y1: y1,
      xx: ce, xz: -se, zx: se, zz: ce,
      ex: hx + GAP, ez: hz + GAP,
      slab: slab, seen: 0
    };
    solids.push(solid);
    const ax = Math.abs(ce) * solid.ex + Math.abs(se) * solid.ez;
    const az = Math.abs(se) * solid.ex + Math.abs(ce) * solid.ez;
    const i0 = Math.floor((x - ax) / CELL), i1 = Math.floor((x + ax) / CELL);
    const k0 = Math.floor((z - az) / CELL), k1 = Math.floor((z + az) / CELL);
    for (let iz = k0; iz <= k1; iz++) {
      for (let ix = i0; ix <= i1; ix++) {
        const key = ix + ":" + iz;
        (grid[key] || (grid[key] = [])).push(solid);
      }
    }
  }
  for (let i = 0; i < shopQueue.length; i++) addSolid(shopQueue[i]);
  let stamp = 1;
  function hit(a, b) {
    if (a.y1 < b.y0 || b.y1 < a.y0) return false;
    const dx = b.x - a.x, dz = b.z - a.z;
    function sep(nx, nz) {
      const dist = Math.abs(dx * nx + dz * nz);
      const ra = a.ex * Math.abs(a.xx * nx + a.xz * nz) + a.ez * Math.abs(a.zx * nx + a.zz * nz);
      const rb = b.ex * Math.abs(b.xx * nx + b.xz * nz) + b.ez * Math.abs(b.zx * nx + b.zz * nz);
      return dist > ra + rb;
    }
    if (sep(a.xx, a.xz) || sep(a.zx, a.zz) || sep(b.xx, b.xz) || sep(b.zx, b.zz)) return false;
    return true;
  }
  function volume(x, z, rot, z0, z1, halfX, y0, y1) {
    const ce = Math.cos(rot), se = Math.sin(rot);
    const mid = (z0 + z1) * 0.5;
    return {
      x: x + mid * se, z: z + mid * ce, y0: y0, y1: y1,
      xx: ce, xz: -se, zx: se, zz: ce,
      ex: halfX, ez: (z1 - z0) * 0.5
    };
  }
  // stand: feet at the post, hands reaching toward the street. A seated body
  // keeps the chair-and-knee box. Slabs are counter tops; only a standing
  // chest treats them as solid.
  function bodyHits(x, z, rot, o, stop) {
    const front = o.front == null ? (o.stand ? 0.16 : 0.12) : o.front;
    const torso = o.stand
      ? volume(x, z, rot, -o.back, front, o.half, 0.90, 1.68)
      : volume(x, z, rot, -o.back, front, o.half, 0.64, 1.42);
    // Arms use the full shoulder width. A narrower box let a working hand sit in the rack.
    const arms = o.stand ? volume(x, z, rot, 0.02, o.fore, o.half, 0.70, 1.30) : null;
    const legs = o.stand
      ? volume(x, z, rot, -o.back, 0.10, o.half * 0.7, 0.36, 1.02)
      : volume(x, z, rot, 0.0, o.fore, o.half * 0.8, 0.36, 0.78);
    const reach = o.fore + 0.25;
    const i0 = Math.floor((x - reach) / CELL), i1 = Math.floor((x + reach) / CELL);
    const k0 = Math.floor((z - reach) / CELL), k1 = Math.floor((z + reach) / CELL);
    stamp++;
    let n = 0, torsoN = 0;
    for (let iz = k0; iz <= k1; iz++) {
      for (let ix = i0; ix <= i1; ix++) {
        const list = grid[ix + ":" + iz];
        if (!list) continue;
        for (let s = 0; s < list.length; s++) {
          const solid = list[s];
          if (solid.seen === stamp) continue;
          solid.seen = stamp;
          if (!o.stand && solid.slab) continue;
          // A counter top is a slab. Hands may rest over it. The chest, and a
          // hand in a rack or a crate, still count.
          const body = hit(torso, solid) || hit(legs, solid);
          const arm = arms && hit(arms, solid);
          if (body || (arm && !solid.slab)) {
            n++;
            if (body) torsoN++;
            if (stop) return n;
          }
        }
      }
    }
    bodyHits.torso = torsoN;
    return n;
  }
  function inOtherMass(x, z, rot, seat, o) {
    const ce = Math.cos(rot), se = Math.sin(rot);
    const pts = [[-o.half, -o.back], [o.half, -o.back], [-o.half * 0.7, o.fore], [o.half * 0.7, o.fore], [0, 0]];
    for (let i = 0; i < pts.length; i++) {
      const lx = pts[i][0], lz = pts[i][1];
      const px = x + lx * ce + lz * se;
      const pz = z - lx * se + lz * ce;
      if (massCovers(px, pz, seat.lotX, seat.lotZ, seat.lotW, seat.lotD)) return true;
    }
    return false;
  }
  // Folded gates sit near out -0.50; clinic glass sits near -0.46. Hands & seated knees stay behind this line.
  const GATE = -0.58;
  function fitBox(o, out) {
    const reach = GATE - out;
    if (!o.stand) {
      if (reach + 0.04 < o.fore) return null;
      return o;
    }
    const front0 = o.front == null ? 0.16 : o.front;
    if (reach >= o.fore && reach >= front0) return o;
    return {
      stand: true, half: o.half, back: o.back,
      fore: Math.max(0.08, Math.min(o.fore, reach)),
      front: Math.max(0.06, Math.min(front0, reach - 0.02)),
      capped: true
    };
  }
  function search(seat, span, left, right, o, allowHits) {
    const gapW = right - left;
    // A recess narrower than the shoulders still gets a keeper. Slim the test
    // to the opening instead of leaving them in the party wall.
    if (o.stand && gapW < o.half * 2 + 0.02) {
      const half = (gapW - 0.04) / 2;
      if (!(half >= 0.11)) return null;
      o = { stand: true, half: half, back: o.back, fore: o.fore, front: o.front };
    } else if (!(span > 0) || gapW < o.half * 2 + 0.02) return null;
    const backFace = -(seat.room - 0.05);
    const backFoot = backFace - SHOP_SEAT + o.back + GAP + 0.03;
    const frontLim = seat.glass ? -0.62 : GATE;
    if (!o.stand) {
      const maxSeatOut = frontLim + 0.04 - o.fore;
      if (backFoot > maxSeatOut) return null;
    }
    const gateFoot = o.stand ? -0.96 : Math.min(-1.00, frontLim + 0.04 - o.fore);
    let lo = Math.min(backFoot, gateFoot);
    let hi = Math.max(backFoot, gateFoot);
    // For compact shallow rooms where backFoot sits ahead of gateFoot, keep a
    // clean standing corridor up to -0.72 m behind the gate instead of locking
    // onto one depth line inside the counter.
    if (backFoot > gateFoot) {
      lo = backFoot;
      hi = o.stand ? Math.max(backFoot, Math.min(frontLim - 0.14, -0.72)) : backFoot;
    }
    const mid = (left + right) * 0.5;
    const prefAlongM = seat.prefAlong != null
      ? Math.max(left + o.half, Math.min(right - o.half, seat.prefAlong * span))
      : mid;
    const prefOut = seat.prefOut != null
      ? Math.max(lo, Math.min(hi, seat.prefOut))
      : (lo + hi) * 0.5;
    let best = null, bestScore = 1e9;
    let fallback = null, fallN = 1e9, fallTorso = 1e9, fallScore = 1e9;
    for (let depth = lo; depth <= hi + 1e-4; depth += 0.08) {
      const out = Math.min(depth, hi);
      const fit = fitBox(o, out);
      if (!fit) continue;
      const depthErr = Math.abs(out - prefOut);
      for (let alongM = left + o.half; alongM <= right - o.half + 1e-4; alongM += 0.08) {
        const spot = facePose(seat.x, seat.z, seat.w, seat.d, seat.face, alongM / span, out, 0.33);
        if (inOtherMass(spot.x, spot.z, spot.rot, seat, fit)) continue;
        const n = bodyHits(spot.x, spot.z, spot.rot, fit, !allowHits);
        const score = depthErr * 1.45 + Math.abs(alongM - prefAlongM) + (fit.capped ? 0.35 : 0);
        if (n === 0 && score < bestScore) { bestScore = score; best = spot; best.fit = fit; }
        if (allowHits) {
          const torsoN = bodyHits.torso || 0;
          if (torsoN < fallTorso || (torsoN === fallTorso && (n < fallN || (n === fallN && score < fallScore)))) {
            fallTorso = torsoN; fallN = n; fallScore = score; fallback = spot; fallback.fit = fit;
          }
        }
      }
    }
    if (best) return best;
    return allowHits ? fallback : null;
  }
  function applySpot(post, spot) {
    post.x = spot.x;
    post.z = spot.z;
    post.rot = spot.rot;
    post.fx = Math.sin(spot.rot);
    post.fz = Math.cos(spot.rot);
  }
  const stats = { seated: 0, standing: 0, overlaps: 0, unplaced: 0, solids: solids.length };
  for (let i = 0; i < shopPosts.length; i++) {
    const post = shopPosts[i];
    const seat = post.seat;
    if (!seat) continue;
    const wScale = keeperBuildWidth(post.kind);
    const sitBox = { stand: false, half: HALF * wScale, back: BACK, fore: KNEE };
    // A working hand reaches about 0.35 m. An idle arm hangs closer to 0.14 m.
    const workBox = { stand: true, half: 0.20 * wScale, back: 0.12, fore: 0.36, front: 0.16 };
    const idleBox = { stand: true, half: 0.18 * wScale, back: 0.12, fore: 0.16, front: 0.14 };
    const slimBox = { stand: true, half: Math.max(0.13, 0.15 * wScale), back: 0.11, fore: 0.14, front: 0.12 };
    const span = (seat.face === "n" || seat.face === "s") ? seat.w : seat.d;
    const margin = shopBayMargin(span, !!seat.movedHole);
    const openW = Math.max(0.55, span - margin * 2);
    const roomW = (seat.room > 0.7 && seat.roomW)
      ? Math.min(seat.roomW - 0.04, openW + 0.16)
      : openW * 0.96;
    const wallHalf = (roomW * 0.5 - 0.03) / span;
    let left = (0.5 - wallHalf) * span + 0.05;
    let right = (0.5 + wallHalf) * span - 0.05;
    if (right - left < 0.42) {
      left = margin + 0.06;
      right = span - margin - 0.06;
    }
    let spot = null;
    if (post.stance === "sit") spot = search(seat, span, left, right, sitBox, false);
    if (spot) {
      applySpot(post, spot);
      stats.seated++;
    } else {
      if (post.stance === "sit") post.stance = "idle";
      // Idle arms hang. Search those first, or a working reach pushes the
      // keeper forward into the rack they could have stood beside.
      if (post.stance === "idle") spot = search(seat, span, left, right, idleBox, false);
      else {
        spot = search(seat, span, left, right, workBox, false);
        if (!spot || (spot.fit && spot.fit.capped)) {
          const hung = search(seat, span, left, right, idleBox, false);
          if (hung) {
            spot = hung;
            post.stance = "idle";
          }
        }
      }
      if (!spot) {
        spot = search(seat, span, left, right, slimBox, false);
        if (spot) post.stance = "idle";
      }
      if (!spot) {
        spot = search(seat, span, left, right, idleBox, true);
        if (spot) post.stance = "idle";
      }
      if (!spot) {
        const backFace = -(seat.room - 0.05);
        const tryOut = Math.min(-0.70, backFace - SHOP_SEAT + 0.20);
        const tryAlongs = [0.5, 0.35, 0.65];
        let bestGuess = null, bestHits = 1e9;
        for (let gi = 0; gi < tryAlongs.length; gi++) {
          const guess = facePose(seat.x, seat.z, seat.w, seat.d, seat.face, tryAlongs[gi], tryOut, 0.33);
          if (inOtherMass(guess.x, guess.z, guess.rot, seat, slimBox)) continue;
          const nh = bodyHits(guess.x, guess.z, guess.rot, slimBox, false);
          if (nh < bestHits) { bestHits = nh; bestGuess = guess; bestGuess.fit = slimBox; }
        }
        if (bestGuess) {
          spot = bestGuess;
          post.stance = "idle";
        }
      }
      if (spot) {
        const fit = spot.fit || idleBox;
        if (fit.capped) post.stance = "idle";
        applySpot(post, spot);
        stats.standing++;
        if (bodyHits(post.x, post.z, post.rot, fit) > 0) stats.overlaps++;
      } else {
        post.unplaced = true;
        stats.unplaced++;
      }
    }
    if (post.seat) {
      post.lotX = post.seat.lotX;
      post.lotZ = post.seat.lotZ;
      post.lotW = post.seat.lotW;
      post.lotD = post.seat.lotD;
    }
    post.seat = null;
  }
  return stats;
}

function placeBay(bay, face, kind, rng, data, clearance, lotZ, pinX, pinZ) {
  const guard = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.12, 0);
  if (massCovers(guard.x, guard.z, bay.x, bay.z, bay.w, bay.d)) return;
  const frontage = probeFace(bay.x, bay.z, bay.w, bay.d, face, 0.5);
  addShopMesh.stay = (frontage.kind === "outer" || frontage.kind === "margin") ? 1 : 0;
  // The tenement leans on its north edge. Every board, light and step of this bay uses that same lean.
  // pin is the block centre. After the row anchors settle, the shop takes that block's shift.
  addShopMesh.az = lotZ == null ? bay.z : lotZ;
  addShopMesh.pinX = pinX;
  addShopMesh.pinZ = pinZ;
  const spec = SHOP_KIND[kind] || SHOP_KIND.door;
  addShopMesh.trade = SHOP_HOUR_ID[kind] || 0;
  const alley = clearance == null ? (face === "s" && bay.z + bay.d > SITE_D - 6 ? 6 : 1.7) : clearance;
  const wide = alley >= 3.3;
  let variant = 0;
  if (kind === "door" || spec.workshop || spec.glass || kind === "water") variant = Math.floor(rng() * 3);
  else if (rng() > 0.84) variant = "shut";
  else variant = rng() > 0.5 ? 1 : 0;
  // bay.room is the depth of the hole actually cut. A shop or a door with no
  // hole is a frame on the bare wall. Drop it, and spend the same random draws
  // the bay would have used so the shops further along the street stay put.
  const room = Math.min(SHOP_ROOM_MAX, Math.max(0.2, bay.room == null ? 0.7 : bay.room));
  const lined = room >= 0.34;
  if (!lined) {
    // A door spends no further draws: it returns before the awning and the crate.
    if (kind !== "door") {
      const pose = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.2 - SHOP_SEAT, 1.23);
      const hitsTemple = pose.x > __bus.TEMPLE_X - 0.3 && pose.x < __bus.TEMPLE_X + __bus.TEMPLE_W + 0.5 && pose.z > __bus.TEMPLE_Z + __bus.TEMPLE_D - 0.3 && pose.z < __bus.TEMPLE_Z + __bus.TEMPLE_D + 1.8;
      const proj = hitsTemple ? 0 : Math.min(wide ? 0.62 : 0.36, Math.max(0, alley * 0.16));
      if (spec.awning && proj >= 0.18 && variant !== "shut") {
        const p = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, proj - SHOP_SEAT, 0);
        if (!massCovers(p.x, p.z, bay.x, bay.z, bay.w, bay.d)) rng();
      }
      if (variant !== "shut") rng();
    }
    addShopMesh.pinX = addShopMesh.pinZ = null;
    addShopMesh.hours = 0;
    addShopMesh.stay = 1;
    return;
  }
  noteLaneMouth(bay, face);
  const span = bay.span;
  const margin = shopBayMargin(span, !!bay.movedHole);
  const openW = Math.max(0.55, span - margin * 2);
  const inset = (span - openW) / (2 * span);
  const front = spec.glass ? glassFront(openW) : null;
  function put(geo, mat, along, out, y, sx, sy, sz, pick) {
    const p = facePose(bay.x, bay.z, bay.w, bay.d, face, along, out - SHOP_SEAT, y);
    addShopMesh(geo, mat, p.x, p.y, p.z, p.rot, sx, sy, sz, pick);
  }
  // The folded stack is the open gate. The same plates, drawn across the mouth, are the shut gate.
  function shopGate(foldAlong, centerAlong, width, y0, y1, variant, shutOut) {
    const out = shutOut == null ? -0.05 : shutOut;
    addShopMesh.hours = 1;
    putFoldedStack(put, span, foldAlong, y0, y1, variant, out);
    addShopMesh.hours = 2;
    putFoldingGate(put, span, centerAlong, width, y0, y1, variant, out);
    addShopMesh.hours = 0;
  }
  function byDay(fn) {
    addShopMesh.hours = 1;
    fn();
    addShopMesh.hours = 0;
  }
  function laneFree(along, out, rad) {
    const r = rad || 0.14;
    const p = facePose(bay.x, bay.z, bay.w, bay.d, face, along, out - SHOP_SEAT, 0);
    if (Math.hypot(p.x - 57.75, p.z - 74.25) < 1.8 + r) return false;
    if (Math.hypot(p.x - 21.2, p.z - 99) < 1.4 + r) return false;
    if (shopCheekHit(p.x, p.x, p.z, p.z, r)) return false;
    const dirs = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]];
    for (let i = 0; i < dirs.length; i++) {
      if (massCovers(p.x + dirs[i][0], p.z + dirs[i][1], bay.x, bay.z, bay.w, bay.d)) return false;
    }
    return true;
  }
  const open = variant !== "shut" && kind !== "door";
  const backFace = -(room - 0.05);
  const isDoor = kind === "door";
  const cheekW = 0.08;
  // Center a residential tenement doorway cleanly inside its exact shell cutout (bay.doorCutW)
  // so concrete cheeks, steel gate channels, and gate bars fit flush with zero wall clipping.
  const doorMouth = isDoor
    ? Math.max(0.70, Math.min(1.18, bay.doorCutW ? (bay.doorCutW - cheekW * 2) : Math.min(span - cheekW * 2, openW)))
    : openW;
  const d0 = isDoor ? (0.5 - doorMouth / (2 * span)) : inset;
  const d1 = isDoor ? (0.5 + doorMouth / (2 * span)) : (inset + doorMouth / span);
  const dMid = (d0 + d1) * 0.5;
  function putIn(geo, mat, along, out, y, sx, sy, sz, pick) {
    let o = out;
    if (open && geo === shopGeo.box && typeof o === "number" && (sz || 0) > 0 && (sz || 0) < 1.4) {
      const minOut = backFace + 0.04 + sz * 0.5;
      if (o < minOut) o = minOut;
    }
    put(geo, mat, along, o, y, sx, sy, sz, pick);
  }
  // The pier's outer face lands 4 cm proud of the ground wall. The rest of
  // the 0.40 m cheek stands in the notch, not in the alley.
  // On the outer roads the earth is lower than the pour, so the pier and the
  // step continue down to that pavement.
  const returnD = 0.4;
  const returnOut = -0.04 - returnD * 0.5;
  const streetProbe = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.35, 0);
  const streetFoot = pourTopAt(streetProbe.x, streetProbe.z);
  const returnBot = Math.min(0.27, streetFoot);
  const bayRoll = __bus.lotRoll(bay.x + bay.w * 0.5, bay.z + bay.d * 0.5, 0x80c1);
  const isOuterRoad = frontage.kind === "outer" || wide;
  // Residential door headers seal flush up to the first-floor slab (2.445 m); shops keep varied tong-lau lintels.
  const returnTop = isDoor ? 2.445 : (isOuterRoad ? 2.38 + bayRoll * 0.07 : 2.18 + bayRoll * 0.16);
  const returnH = returnTop - returnBot;
  const returnY = (returnBot + returnTop) * 0.5;
  const lintelY = returnTop - 0.12;
  const frameMidY = (0.34 + lintelY) * 0.5;
  const frameHStd = Math.max(1.5, lintelY - 0.34);
  const cheekAt = Math.max(cheekW * 0.5, margin - cheekW * 0.5) / span;
  const frameAlong = isDoor ? dMid : 0.5;
  const frameW = isDoor ? doorMouth : openW;
  const leftCheek = isDoor ? d0 - cheekW / (2 * span) : cheekAt;
  const rightCheek = isDoor ? d1 + cheekW / (2 * span) : 1 - cheekAt;
  const doorTransomBot = 2.04;
  const doorChanW = 0.03;
  if (isDoor) {
    // 1980s residential stair entrance: steel jamb channels + overhead gate track tucked flush under a solid concrete transom.
    const jambH = doorTransomBot - 0.33;
    put(shopGeo.box, shopFinish.metal, d0 + (doorChanW * 0.5) / span, -0.055, 0.33 + jambH * 0.5, doorChanW, jambH, 0.05);
    put(shopGeo.box, shopFinish.metal, d1 - (doorChanW * 0.5) / span, -0.055, 0.33 + jambH * 0.5, doorChanW, jambH, 0.05);
    put(shopGeo.box, shopFinish.metal, dMid, -0.055, doorTransomBot - 0.015, doorMouth, 0.03, 0.05);
    // Solid concrete ground wall already flanks the centered shell cutout; mount mailboxes & meter box cleanly outside cheeks.
    const leftOuter = d0 - cheekW / span;
    const rightOuter = d1 + cheekW / span;
    const flankClear = (leftOuter - inset) * span;
    if (flankClear >= 0.18) {
      const leftFlank = (inset + leftOuter) * 0.5;
      const rightFlank = (rightOuter + (1 - inset)) * 0.5;
      const mailMat = solidMat("mailboxBank", 0x3a4a3f, 0.72, 0.24);
      const meterMat = solidMat("meterBox", 0x3b3f3d, 0.78, 0.16);
      const mbW = Math.min(0.36, flankClear * 0.78);
      put(shopGeo.box, mailMat, leftFlank, -0.05, 1.38, mbW, 0.34, 0.06);
      put(shopGeo.box, meterMat, rightFlank, -0.045, 1.54, Math.min(0.24, flankClear * 0.68), 0.26, 0.07);
    }
  } else if (!(spec.glass && variant !== "shut")) {
    put(shopGeo.box, shopFinish.timber, inset, -0.07, frameMidY, 0.06, frameHStd, 0.07);
    put(shopGeo.box, shopFinish.timber, 1 - inset, -0.07, frameMidY, 0.06, frameHStd, 0.07);
    put(shopGeo.box, shopFinish.timber, 0.5, -0.08, lintelY, openW + 0.06, 0.09, 0.08);
  }
  // A second shop on the same pier used to build another jamb through the first.
  function markCheek(along) {
    const p = facePose(bay.x, bay.z, bay.w, bay.d, face, along, returnOut - SHOP_SEAT, 0);
    const ns = face === "n" || face === "s";
    const box = ns
      ? { x0: p.x - cheekW * 0.5, x1: p.x + cheekW * 0.5, z0: p.z - returnD * 0.5, z1: p.z + returnD * 0.5 }
      : { x0: p.x - returnD * 0.5, x1: p.x + returnD * 0.5, z0: p.z - cheekW * 0.5, z1: p.z + cheekW * 0.5 };
    if (shopCheekHit(box.x0, box.x1, box.z0, box.z1, 0)) return false;
    addShopCheek(box);
    return true;
  }
  const hasLeftCheek = markCheek(leftCheek);
  const hasRightCheek = markCheek(rightCheek);
  const cheekMat = isDoor ? shopFinish.concrete : shopFinish.mosaic;
  if (hasLeftCheek) put(shopGeo.box, cheekMat, leftCheek, returnOut, returnY, cheekW, returnH, returnD);
  if (hasRightCheek) put(shopGeo.box, cheekMat, rightCheek, returnOut, returnY, cheekW, returnH, returnD);
  if (isDoor) {
    // Full-depth concrete transom sealing from gate track (2.04 m) up to the first-floor slab (2.445 m).
    const transomH = returnTop - doorTransomBot;
    put(shopGeo.box, cheekMat, frameAlong, returnOut, doorTransomBot + transomH * 0.5, frameW + cheekW * 2, transomH, returnD);
  } else {
    put(shopGeo.box, cheekMat, frameAlong, returnOut, returnTop - 0.04, frameW + cheekW * 2, 0.07, returnD);
  }
  // 1980s Kowloon Walled City pier utilities: exposed galvanized conduit & electrical meter box (電錶箱),
  // mounted flush against the cheek front face (out = -0.040) with zero air gap or pier overhang.
  if (!isDoor) {
    const pipeMat = solidMat("pierPipe", 0x5c605c, 0.72, 0.22);
    const meterMat = solidMat("meterBox", 0x3b3f3d, 0.78, 0.16);
    if (hasLeftCheek && bayRoll < 0.68) {
      put(shopGeo.box, pipeMat, leftCheek - 0.014 / span, -0.026, returnY, 0.028, returnH * 0.96, 0.028);
      if (bayRoll < 0.36) put(shopGeo.box, pipeMat, leftCheek + 0.016 / span, -0.030, returnY, 0.020, returnH * 0.96, 0.020);
    }
    if (hasRightCheek && bayRoll > 0.34) {
      const meterY = 1.48 + (bayRoll - 0.5) * 0.25;
      put(shopGeo.box, meterMat, rightCheek, -0.012, meterY, 0.078, 0.19, 0.060);
      put(shopGeo.box, pipeMat, rightCheek, -0.031, (meterY + returnTop) * 0.5, 0.018, Math.max(0.2, returnTop - meterY), 0.018);
    }
  }
  // The bay.room depth is the recess plus the notch cut out of the ground
  // shell. Floor, walls and the back board fill that volume, so the opening
  // is a room you can look into rather than a picture on the wall.
  // A door bay is often wider than the slot actually cut. Lining the whole
  // bay put the floor and the side wall through the pier into the next shop.
  const roomCenter = isDoor ? dMid : 0.5;
  const roomW = isDoor
    ? doorMouth
    : (room > 0.7 && bay.roomW ? Math.min(bay.roomW - 0.04, openW + 0.16) : openW * 0.96);
  const floorTop = 0.33;
  const floorBack = backFace + 0.03;
  // Unlit, so the daylight and the alley lamps cannot lift it back to gray.
  const lobbyBlack = shopMat("lobby-black", () => new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const clinic = kind === "dentist" || kind === "doctor" || kind === "pharmacy" || kind === "bonesetter";
  const tiled = clinic || kind === "cafe" || kind === "grocery" || kind === "barber";
  // One 150 mm concrete step at the lot line. The tile is only the wearing
  // surface behind it, so the street does not see a wall of floor tile.
  const stepDepth = 0.16;
  const stepFront = -0.02;
  const stepBot = Math.max(streetFoot, floorTop - 0.15);
  put(shopGeo.box, shopFinish.concrete, roomCenter, stepFront - stepDepth * 0.5, (floorTop + stepBot) * 0.5, Math.min(roomW, openW * 0.98), floorTop - stepBot, stepDepth);
  if (lined) {
  const bodyFront = -0.14;
  const bodyD = Math.max(0.12, bodyFront - floorBack);
  const bodyBot = Math.min(0.06, streetFoot);
  put(shopGeo.box, isDoor ? lobbyBlack : shopFinish.concrete, roomCenter, (bodyFront + floorBack) * 0.5, (0.29 + bodyBot) * 0.5, roomW, Math.max(0.08, 0.29 - bodyBot), bodyD);
  const tileD = Math.max(0.12, -0.16 - floorBack);
  put(shopGeo.box, isDoor ? lobbyBlack : (tiled ? shopFinish.shopTile : shopFinish.concrete), roomCenter, (-0.16 + floorBack) * 0.5, floorTop - 0.02, roomW * 0.98, 0.04, tileD);
  const shallow = room < 0.8;
  const ceilFront = isDoor ? -0.12 : (shallow ? -0.16 : -0.42);
  const ceilBack = backFace + 0.03;
  const ceilD = ceilFront - ceilBack;
  if (ceilD > 0.12) put(shopGeo.box, isDoor ? lobbyBlack : shopFinish.concrete, roomCenter, (ceilFront + ceilBack) * 0.5, 2.29, roomW, 0.26, ceilD);
  const sideFront = isDoor ? -0.43 : (shallow ? -0.14 : -0.5);
  const sideBack = backFace + 0.04;
  if (sideFront - sideBack > 0.08) {
    const sideD = sideFront - sideBack;
    const sideOut = (sideFront + sideBack) * 0.5;
    const half = (roomW * 0.5 - (isDoor ? 0.015 : 0.03)) / span;
    const sideW = isDoor ? 0.03 : 0.06;
    put(shopGeo.box, shopFinish.plaster, roomCenter - half, sideOut, 1.24, sideW, 1.82, sideD);
    put(shopGeo.box, shopFinish.plaster, roomCenter + half, sideOut, 1.24, sideW, 1.82, sideD);
  }
  // A door's back is the dark lobby, not this light plaster sheet. The sheet
  // showed through the gate as a blank board.
  if (!isDoor) put(shopGeo.box, clinic ? shopFinish.shopTile : shopFinish.plaster, roomCenter, backFace - 0.025, 1.24, roomW * 0.98, 1.82, 0.05);
  }
  // Girard’s Tung Tau Tsuen Road facade and the 1987 alley pictures: a tong lau
  // bay, not a glass wall. The fascia is the full opening and 36 cm tall.
  // A clinic has a door and a framed window. A workshop keeps an open mouth
  // about two metres wide, because that opening is the vent, and the rest of
  // its own bay is the shutter. An ordinary shop fills its bay. The gate,
  // when the shop is open, is folded to a 16 cm stack of leaf edges at the jamb.
  const words = spec.words || [];
  const wordIndex = variant === "shut" || variant === 1 || !words.length ? 0 : (variant % words.length);
  const word = words[wordIndex] || words[0] || "";
  function roller(y0, y1, width, along, outBase) {
    const pitch = 0.05;
    const n = Math.max(2, Math.floor((y1 - y0) / pitch));
    const out = outBase == null ? -0.05 : outBase;
    for (let i = 0; i < n; i++) put(shopGeo.box, shopFinish.metal, along, out, y0 + pitch * (i + 0.5), width, 0.045, 0.022);
  }
  const gateRoll = __bus.lotRoll(bay.x + bay.w * 0.5, bay.z + bay.d * 0.5, 0x6a7e);
  const toneRoll = __bus.lotRoll(bay.x + bay.w * 0.5, bay.z + bay.d * 0.5, 0x709e);
  const gateProf = shopGateProfile(kind, spec, gateRoll, toneRoll, variant === "shut");
  const isWorkshopBay = spec.workshop || kind === "bbq" || kind === "noodle" || kind === "fishball";
  const workshopRest = (!isDoor && variant !== "shut" && !spec.glass)
    ? Math.max(0, openW - Math.min(openW * 0.96, isWorkshopBay ? 2.15 : 3.6))
    : 0;
  const needsRollerHeader = !isDoor && !spec.glass && (gateProf.style === "roller" || workshopRest > 0.4);
  // Size and seat the fascia so overhead roller-shutter housings (捲閘箱) sit cleanly below it with zero overlap.
  const fasciaH = needsRollerHeader
    ? (isOuterRoad ? 0.29 : (0.25 + bayRoll * 0.03))
    : (isOuterRoad ? 0.38 : (0.31 + bayRoll * 0.06));
  const fasciaTop = needsRollerHeader
    ? Math.min(returnTop - 0.08, 2.26)
    : Math.min(returnTop - 0.06, 2.04 + fasciaH * 0.5);
  const fasciaY = fasciaTop - fasciaH * 0.5;
  const fasciaBot = fasciaTop - fasciaH;
  const shutterBoxH = 0.12;
  const shutterBoxTop = fasciaBot - 0.015;
  const shutterBoxY = shutterBoxTop - shutterBoxH * 0.5;
  const shutterBoxBot = shutterBoxTop - shutterBoxH;
  const mouthTop = needsRollerHeader ? (shutterBoxBot + 0.01) : Math.min(1.92, fasciaBot - 0.03);
  function putShutterBox(width, along, boxY, y0, boxH, outBase, showChain, showOpenBar) {
    // Classic 1980s HK overhead galvanized steel roller-shutter box (捲閘箱), side guide tracks, and pull chain.
    const bh = boxH || 0.12;
    const ob = outBase == null ? -0.05 : outBase;
    const bBot = boxY - bh * 0.5;
    const lipMat = solidMat("shutterLip", 0x262422, 0.86, 0.18);
    put(shopGeo.box, shopFinish.metal, along, ob + 0.045, boxY, width, bh, 0.13);
    put(shopGeo.box, lipMat, along, ob + 0.085, bBot, width * 0.96, 0.02, 0.04);
    // Vertical steel side guide channels (導軌) at both edges of the shutter opening.
    const trackH = Math.max(0.4, bBot - y0);
    const trackHalf = Math.max(0.12, width * 0.5 - 0.01) / span;
    put(shopGeo.box, lipMat, along - trackHalf, ob, y0 + trackH * 0.5, 0.024, trackH, 0.032);
    put(shopGeo.box, lipMat, along + trackHalf, ob, y0 + trackH * 0.5, 0.024, trackH, 0.032);
    if (showChain !== false) {
      const chainAlong = along + Math.min(0.45, Math.max(0.08, width * 0.5 - 0.05) / span);
      const chainBot = Math.max(y0 + 0.45, 1.04);
      if (bBot > chainBot + 0.15) {
        put(shopGeo.box, shopFinish.metal, chainAlong, ob + 0.03, (bBot + chainBot) * 0.5, 0.014, bBot - chainBot, 0.014);
      }
    }
    if (showOpenBar) {
      // Rolled-up shutter bottom lock bar (底樑) peeking just beneath the housing during open hours.
      addShopMesh.hours = 1;
      put(shopGeo.box, lipMat, along, ob, bBot - 0.018, Math.max(0.3, width - 0.04), 0.034, 0.028);
      addShopMesh.hours = 0;
    }
  }
  function putExteriorFasciaLamp(width, along, y) {
    // Hooded exterior fluorescent tube anchored directly into the fascia/lintel via steel brackets,
    // clamped cleanly below the mosaic header so it never floats or clips.
    const lampW = Math.min(1.08, Math.max(0.42, width * 0.58));
    const lampY = Math.min(y, returnTop - 0.095);
    const hoodMat = solidMat("fasciaHood", 0x2a2c2b, 0.78, 0.24);
    const extTube = solidMat("extTube-" + (spec.tube || 0xffe2b8).toString(16), spec.tube || 0xffe2b8, 0.32, 0, 0.35, 1.45);
    const brOff = Math.max(0.10, lampW * 0.36) / span;
    put(shopGeo.box, hoodMat, along - brOff, -0.005, lampY + 0.022, 0.022, 0.022, 0.055);
    put(shopGeo.box, hoodMat, along + brOff, -0.005, lampY + 0.022, 0.022, 0.022, 0.055);
    put(shopGeo.box, hoodMat, along, 0.020, lampY + 0.022, lampW + 0.06, 0.022, 0.09);
    byDay(function () {
      put(shopGeo.box, extTube, along, 0.030, lampY, lampW, 0.020, 0.022);
    });
  }
  if (word && kind !== "door" && !(spec.glass && variant !== "shut")) {
    const fw = Math.min(openW, roomW) * 0.98;
    if (fw >= 0.45) {
      const board = fasciaBoard(word, spec.fascia || "#f4f0e6", spec.inkF || "#1a1612", fw / fasciaH);
      put(shopGeo.plane, board.mat, 0.5, -0.02, fasciaY, fw, fasciaH, 1);
      if (isOuterRoad && returnTop - (fasciaY + fasciaH * 0.5) > 0.1) {
        // Tong-lau upper mezzanine vent grille bar above the fascia.
        put(shopGeo.box, shopFinish.metal, 0.5, -0.05, returnTop - 0.09, fw * 0.96, 0.045, 0.04);
      }
      if (open && (kind === "cafe" || kind === "bbq" || kind === "grocery" || kind === "herbal" || kind === "pharmacy" || kind === "dogmeat")) {
        putExteriorFasciaLamp(fw, 0.5, fasciaY + fasciaH * 0.5 + 0.02);
      }
    }
  }
  if (kind === "door") {
    // Authentic 1980s tong-lau lobby flight: 21 cm concrete treads rising smoothly to the stairwell landing.
    const availRun = Math.max(0.42, Math.abs(backFace) - 0.16);
    const nSteps = Math.max(2, Math.min(4, Math.floor(availRun / 0.21)));
    const tread = Math.max(0.19, Math.min(0.24, availRun / nSteps));
    const rise = 0.15;
    const stepW = Math.max(0.52, doorMouth - 0.10);
    const base = Math.max(floorTop, 0.30);
    for (let i = 0; i < nSteps; i++) {
      const out = -0.10 - tread * (i + 0.5);
      const top = base + rise * (i + 1);
      put(shopGeo.box, shopFinish.concrete, dMid, out, top - rise * 0.5, stepW, rise, tread * 0.95);
    }
    const stairTop = base + rise * nSteps;
    const landed = -(0.10 + tread * nSteps);
    const landD = Math.max(0.06, Math.abs(backFace) - Math.abs(landed) - 0.04);
    if (landD > 0.05) {
      put(shopGeo.box, shopFinish.concrete, dMid, landed - landD * 0.5, stairTop - 0.04, stepW, 0.08, landD);
    }
    const lobbyTop = 2.08;
    const lobbyH = Math.max(0.45, lobbyTop - stairTop);
    put(shopGeo.box, lobbyBlack, dMid, backFace + 0.02, stairTop + lobbyH * 0.5, doorMouth, lobbyH, 0.04);
    // Wall handrail opposite the open gate fold (right side), clear of steel jamb channel.
    const railD = Math.max(0.36, Math.min(0.75, availRun * 0.72));
    put(shopGeo.box, shopFinish.metal, d1 - 0.055 / span, -0.14 - railD * 0.5, 1.06, 0.024, 0.024, railD);
    put(shopGeo.box, shopFinish.metal, d1 - 0.055 / span, -0.18, 0.74, 0.024, 0.68, 0.024);
    const v = variant === 1 || variant === 2 ? variant : 0;
    const gateBot = floorTop;
    const gateTop = doorTransomBot - 0.03;
    const gateClearW = Math.max(0.44, doorMouth - doorChanW * 2);
    const doorTone = v === 1 ? 1 : gateProf.barTone;
    if (v === 2) putCollapsedGate(put, span, d0 + (doorChanW + 0.075) / span, gateBot, gateTop, doorTone, -0.055);
    else putCollapsible(put, span, dMid, Math.max(0.42, gateClearW - 0.02), gateBot, gateTop, doorTone, -0.055);
    // Fit red 出入/平安 strips cleanly inside the 0.08 m concrete jambs (0.072 m wide, zero overhang).
    if (hasLeftCheek) put(shopGeo.plane, stairStripMat(0), leftCheek, -0.036, 1.66, 0.072, 0.20, 1);
    if (hasRightCheek) put(shopGeo.plane, stairStripMat(1), rightCheek, -0.036, 1.66, 0.072, 0.20, 1);
  } else if (variant === "shut") {
    putShutterBox(openW * 0.98, 0.5, shutterBoxY, floorTop, shutterBoxH, -0.05, true, false);
    roller(floorTop, mouthTop, openW * 0.96, 0.5, -0.05);
  } else if (spec.glass) {
    const doorW = front.doorW;
    const winW = front.winW;
    const gap = front.gap;
    const unit = front.unit;
    const doorAlong = inset + doorW / (2 * span);
    const unitEnd = inset + unit / span;
    const unitMid = inset + unit / (2 * span);
    const sill = 0.78;
    const clinicRoller = gateProf.style === "roller";
    const head = clinicRoller ? Math.min(1.86, returnTop - 0.44) : Math.min(1.96, returnTop - 0.34);
    const frameY = (0.34 + head) * 0.5;
    const frameH = head - 0.34;
    put(shopGeo.box, shopFinish.timber, inset, -0.07, frameY, 0.05, frameH, 0.06);
    put(shopGeo.box, shopFinish.timber, unitEnd, -0.07, frameY, 0.05, frameH, 0.06);
    put(shopGeo.box, shopFinish.timber, unitMid, -0.08, head + 0.04, unit + 0.06, 0.06, 0.06);
    if (word) {
      const fh = clinicRoller ? 0.23 : 0.28;
      const fy = clinicRoller ? head + 0.24 : head + 0.21;
      const fw = Math.max(0.5, unit * 0.96);
      const board = fasciaBoard(word, spec.fascia || "#f4f0e6", spec.inkF || "#1a1612", fw / fh);
      put(shopGeo.plane, board.mat, unitMid, -0.02, fy, fw, fh, 1);
      putExteriorFasciaLamp(fw, unitMid, fy + fh * 0.5 + 0.02);
      // Authentic 1980s Walled City clinic side vertical plaque mounted flush onto the 0.08 m pier cheek.
      if (hasLeftCheek && words.length > 1) {
        const sideWord = words[(wordIndex + 1) % words.length] || word;
        const sideMat = alleySignMat(sideWord, spec.blade || "#f3efe4", spec.ink || "#9d1c1c", 0.32, false, false);
        put(shopGeo.box, shopFinish.metal, leftCheek, -0.036, 1.48, 0.076, 0.24, 0.008);
        put(shopGeo.plane, sideMat, leftCheek, -0.030, 1.48, 0.074, 0.23, 1);
      }
    }
    const frostMat = solidMat("clinicFrost", 0xdcd6c6, 0.65, 0.02);
    if (!front.glazedDoor) {
      const winAlong = inset + (doorW + gap + winW / 2) / span;
      const winH = head - sill;
      put(shopGeo.box, shopFinish.shopTile, winAlong, -0.07, (floorTop + sill) * 0.5, winW, Math.max(0.08, sill - floorTop), 0.06);
      put(shopGeo.box, shopFinish.timber, winAlong, -0.05, head - 0.025, winW + 0.05, 0.04, 0.045);
      put(shopGeo.box, shopFinish.timber, winAlong, -0.05, sill + 0.02, winW + 0.05, 0.04, 0.045);
      put(shopGeo.box, shopFinish.timber, winAlong - winW / (2 * span), -0.05, (sill + head) * 0.5, 0.04, winH, 0.045);
      put(shopGeo.box, shopFinish.timber, winAlong + winW / (2 * span), -0.05, (sill + head) * 0.5, 0.04, winH, 0.045);
      put(shopGeo.box, shopFinish.pane, winAlong, -0.06, (sill + head) * 0.5, Math.max(0.3, winW - 0.08), Math.max(0.3, winH - 0.08), 0.01);
      // Frosted/taped privacy band along lower glass + horizontal iron security bars.
      put(shopGeo.box, frostMat, winAlong, -0.055, sill + 0.19, Math.max(0.28, winW - 0.08), 0.30, 0.012);
      for (let b = 0; b < 3; b++) {
        put(shopGeo.box, shopFinish.metal, winAlong, -0.032, sill + 0.24 + b * 0.26, Math.max(0.28, winW - 0.06), 0.016, 0.016);
      }
      if (word) {
        const glyphs = glyphBoard(word, spec.inkF || "#9d1c1c");
        let gh = 0.2;
        let gw = gh * glyphs.aspect;
        if (gw > winW * 0.72) { gw = winW * 0.72; gh = gw / glyphs.aspect; }
        put(shopGeo.plane, glyphs.mat, winAlong, -0.04, sill + winH * 0.64, gw, gh, 1);
      }
      byDay(function () {
        let py = head - 0.28;
        const plaqueOut = backFace + 0.012;
        for (let i = 0; i < words.length && i < 4; i++) {
          if (!words[i] || words[i] === word) continue;
          const plaque = shopBoard(words[i], i % 2 ? "#f7f4ee" : "#fffdf8", spec.inkF || "#9d1c1c");
          const ph = 0.11;
          const pw = Math.min(ph * plaque.aspect, doorW * 0.72);
          const phFit = ph * (pw / (ph * plaque.aspect));
          put(shopGeo.plane, plaque.mat, doorAlong, plaqueOut, py, pw, phFit, 1);
          py -= phFit + 0.028;
          if (py < Math.max(sill, floorTop) + 0.2) break;
        }
      });
    } else {
      put(shopGeo.box, shopFinish.shopTile, doorAlong, -0.07, (floorTop + sill) * 0.5, Math.max(0.28, doorW - 0.1), Math.max(0.08, sill - floorTop), 0.06);
      put(shopGeo.box, shopFinish.pane, doorAlong, -0.06, (sill + head) * 0.5, Math.max(0.28, doorW - 0.12), Math.max(0.3, head - sill - 0.06), 0.01);
      put(shopGeo.box, frostMat, doorAlong, -0.055, sill + 0.18, Math.max(0.26, doorW - 0.12), 0.28, 0.012);
      if (word) {
        const glyphs = glyphBoard(word, spec.inkF || "#9d1c1c");
        let gh = 0.18;
        let gw = gh * glyphs.aspect;
        if (gw > doorW * 0.76) { gw = doorW * 0.76; gh = gw / glyphs.aspect; }
        put(shopGeo.plane, glyphs.mat, doorAlong, -0.04, sill + (head - sill) * 0.62, gw, gh, 1);
      }
    }
    put(shopGeo.box, shopFinish.timber, doorAlong - doorW / (2 * span), -0.05, frameY, 0.045, frameH, 0.05);
    put(shopGeo.box, shopFinish.timber, doorAlong + doorW / (2 * span), -0.05, frameY, 0.045, frameH, 0.05);
    put(shopGeo.box, shopFinish.timber, doorAlong, -0.05, head - 0.02, doorW + 0.05, 0.045, 0.05);
    const gateW = Math.max(0.44, unit - 0.05);
    // Authentic clinic gate: scissor iron gate (75%) with flush steel head track or light steel roller shutter (25%), proud of glass/bars at out=-0.02.
    if (clinicRoller) {
      const cBoxH = 0.10;
      const cBoxY = head + 0.06;
      putShutterBox(gateW + 0.04, unitMid, cBoxY, floorTop, cBoxH, -0.02, false, true);
      addShopMesh.hours = 2;
      roller(floorTop, cBoxY - cBoxH * 0.5 + 0.01, gateW, unitMid, -0.02);
      addShopMesh.hours = 0;
    } else {
      const cTrackBot = head - 0.028;
      put(shopGeo.box, shopFinish.metal, unitMid, -0.02, cTrackBot + 0.014, Math.max(0.48, unit - 0.02), 0.028, 0.04);
      addShopMesh.hours = 1;
      putCollapsedGate(put, span, inset + (0.025 + 0.075) / span, floorTop, cTrackBot, gateProf.barTone, -0.02);
      addShopMesh.hours = 2;
      putCollapsible(put, span, unitMid, gateW, floorTop, cTrackBot, gateProf.barTone, -0.02);
      addShopMesh.hours = 0;
    }
    const rest = openW - unit;
    if (rest > 0.16) {
      const wallAlong = inset + (unit + rest * 0.5) / span;
      put(shopGeo.box, shopFinish.concrete, wallAlong, -0.1, frameY, Math.max(0.08, rest - 0.06), frameH, 0.12);
    }
  } else {
    const cap = isWorkshopBay ? 2.15 : 3.6;
    const mouth = Math.min(openW * 0.96, cap);
    const rest = openW - mouth;
    const fold = 0.16;
    const mouthCenter = inset + mouth / (2 * span);
    const hasSideRoller = rest > 0.4;
    if (hasSideRoller) {
      const restW = Math.max(0.3, rest - 0.06);
      const restCenter = 1 - inset - rest / (2 * span);
      // Every partial workshop shutter gets its own overhead housing & tracks (or shares a full-width roller box).
      if (gateProf.style !== "roller") {
        putShutterBox(restW + 0.04, restCenter, shutterBoxY, floorTop, shutterBoxH, -0.05, false, false);
      }
      roller(floorTop, mouthTop, restW, restCenter, -0.05);
    }
    if (gateProf.style === "roller") {
      // Continuous overhead shutter box covering the full opening when a side roller is present, no phantom day scissor stack.
      if (hasSideRoller) putShutterBox(openW * 0.98, 0.5, shutterBoxY, floorTop, shutterBoxH, -0.05, true, false);
      else putShutterBox(mouth * 0.98, mouthCenter, shutterBoxY, floorTop, shutterBoxH, -0.05, true, true);
      if (hasSideRoller) {
        addShopMesh.hours = 1;
        put(shopGeo.box, solidMat("shutterLip", 0x262422, 0.86, 0.18), mouthCenter, -0.05, shutterBoxBot - 0.018, Math.max(0.3, mouth - 0.04), 0.034, 0.028);
        addShopMesh.hours = 0;
      }
      addShopMesh.hours = 2;
      roller(floorTop, mouthTop, mouth * 0.96, mouthCenter, -0.05);
      addShopMesh.hours = 0;
    } else if (gateProf.style === "scissor") {
      // Flush overhead steel head track bridging mouthTop up to the fascia underside.
      put(shopGeo.box, shopFinish.metal, mouthCenter, -0.05, mouthTop + 0.014, mouth, 0.028, 0.045);
      addShopMesh.hours = 1;
      putCollapsedGate(put, span, inset + 0.085 / span, floorTop, mouthTop, gateProf.barTone, -0.05);
      addShopMesh.hours = 2;
      putCollapsible(put, span, mouthCenter, Math.max(0.42, mouth - 0.04), floorTop, mouthTop, gateProf.barTone, -0.05);
      addShopMesh.hours = 0;
    } else {
      put(shopGeo.box, shopFinish.metal, mouthCenter, -0.05, mouthTop + 0.014, mouth, 0.028, 0.045);
      shopGate(inset + 0.09 / span, mouthCenter, mouth, floorTop, mouthTop, gateProf.foldV, -0.05);
    }
  }
  if (lined && open && kind !== "mahjong" && kind !== "paikau") byDay(function () {
    const cp = shopCounterPlan(room, openW);
    const cw = cp.frontW;
    putIn(shopGeo.box, shopFinish.timber, cp.frontAlong, cp.frontOut, 0.86, cw, 0.04, cp.frontD);
    putIn(shopGeo.box, shopFinish.timber, cp.frontAlong, cp.frontOut + cp.frontD * 0.5 - 0.02, 0.60, cw, 0.48, 0.03);
    if (room > 0.85) {
      const deep = cp.deep;
      const backD = deep ? 0.34 : 0.32;
      const backOut = backFace + backD * 0.5 + 0.02;
      if (clinic) {
        const shelfW = deep ? Math.min(1.12, roomW * 0.56) : Math.min(0.72, roomW * 0.42);
        const shelfScaleZ = deep ? 1.05 : 0.8;
        const shelfDepth = 0.16 * shelfScaleZ;
        const shelfOut = backFace + shelfDepth * 0.5 + 0.008;
        const shelfAlong = front && front.winW > 0
          ? inset + (front.doorW + front.gap + front.winW * 0.5) / span
          : 0.58;
        put(shopGeo.shelf, shopFinish.shelf, shelfAlong, shelfOut, floorTop, shelfW / 0.56, deep ? 1.08 : 0.9, shelfScaleZ);
      } else {
        const counterW = deep ? Math.min(1.48, roomW * 0.64) : Math.min(1.2, roomW * 0.55);
        const backAlong = deep ? 0.48 : 0.42;
        put(shopGeo.box, shopFinish.timber, backAlong, backOut, floorTop + 0.46, counterW, 0.04, backD);
        put(shopGeo.box, shopFinish.timber, backAlong, backOut + backD * 0.5 - 0.02, floorTop + 0.24, counterW, 0.46, 0.03);
      }
    }
  });
  if (open && (kind === "mahjong" || kind === "paikau")) byDay(function () {
    const curtain = solidMat(kind === "mahjong" ? "mjCloth" : "pkCloth", kind === "mahjong" ? 0x1c6b3c : 0x1a3058, 0.92, 0);
    put(shopGeo.plane, curtain, 0.22, -0.12, 1.25, Math.min(0.55, openW * 0.36), 1.35, 1);
  });
  const pose = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.2 - SHOP_SEAT, 1.23);
  const hitsTemple = pose.x > __bus.TEMPLE_X - 0.3 && pose.x < __bus.TEMPLE_X + __bus.TEMPLE_W + 0.5 && pose.z > __bus.TEMPLE_Z + __bus.TEMPLE_D - 0.3 && pose.z < __bus.TEMPLE_Z + __bus.TEMPLE_D + 1.8;
  const proj = hitsTemple ? 0 : Math.min(wide ? 0.62 : 0.36, Math.max(0, alley * 0.16));
  let hasAwning = false;
  if (spec.awning && proj >= 0.18 && variant !== "shut" && kind !== "door" && laneFree(0.5, proj)) {
    hasAwning = true;
    const ap = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.07 + proj / 2 - SHOP_SEAT, 2.32);
    addShopMesh(shopGeo.box, awningMat(spec.awning, Math.floor(rng() * 3)), ap.x, ap.y, ap.z, ap.rot, Math.max(0.6, bay.span * 0.86), 0.045, proj);
    [0.28, 0.72].forEach(along => put(shopGeo.box, shopFinish.timber, along, proj * 0.5, 2.28, 0.035, 0.028, Math.max(0.12, proj)));
  }
  if (lined && spec.tube && variant !== "shut" && kind !== "door") byDay(function () {
    const tubeMat = solidMat("tube-" + spec.tube.toString(16), spec.tube, 0.35, 0, spec.dim ? 0.28 : 0.55, spec.dim ? 1.15 : 1.75);
    const len = front ? Math.min(1.05, Math.max(0.5, front.unit * 0.62)) : Math.min(Math.max(0.62, openW * 0.42), 1.15);
    const frontOutTube = front ? -0.48 : -0.38;
    const y = front ? 2.06 : 1.86;
    const spots = front ? [inset + front.unit / (2 * span)] : openW > 3.4 ? [0.36, 0.64] : [0.5];
    // Deeper 1.55m rooms get a second rear ceiling tube so the back shelf and keeper stay lit.
    const rows = room >= 1.32 ? [frontOutTube, Math.min(-0.98, backFace * 0.64)] : [frontOutTube];
    rows.forEach(out => {
      spots.forEach(along => {
        put(shopGeo.box, shopFinish.metal, along, out, y + 0.022, len + 0.05, 0.014, 0.035);
        const tp = facePose(bay.x, bay.z, bay.w, bay.d, face, along, out + 0.01 - SHOP_SEAT, y);
        addShopMesh(shopGeo.box, tubeMat, tp.x, tp.y, tp.z, tp.rot, len, 0.02, 0.024);
        const housingTop = y + 0.029;
        const ceilBottom = 2.16;
        if (ceilBottom > housingTop + 0.01) {
          const drop = ceilBottom - housingTop;
          put(shopGeo.box, shopFinish.metal, along, out, housingTop + drop * 0.5, 0.012, drop, 0.012);
        }
      });
    });
  });
  if (kind === "door" && (variant === 0 || variant === 2)) {
    const bulbMat = solidMat("bulb", 0xffd2a0, 0.4, 0, 0.38, 1.55);
    const bp = facePose(bay.x, bay.z, bay.w, bay.d, face, dMid, -0.22 - SHOP_SEAT, 2.02);
    addShopMesh(shopGeo.bulb, bulbMat, bp.x, bp.y, bp.z, 0, 1, 1, 1);
    put(shopGeo.box, shopFinish.metal, dMid, -0.22, 2.13, 0.012, 0.18, 0.012);
  }
  function propY(localMin, scaleY) {
    return streetFoot - localMin * (scaleY == null ? 1 : scaleY);
  }
  const tradeId = SHOP_HOUR_ID[kind] || 0;
  const propAz = lotZ == null ? bay.z : lotZ;
  if (!hitsTemple && kind === "barber" && variant !== "shut" && alley >= 1.2 && (hasLeftCheek || hasRightCheek)) {
    const poleAlong = hasLeftCheek ? leftCheek : rightCheek;
    const pp = facePose(bay.x, bay.z, bay.w, bay.d, face, poleAlong, 0.04 - SHOP_SEAT, 1.48);
    addShopMesh(shopGeo.pole, barberPoleMat(), pp.x, pp.y, pp.z, 0, 1, 1, 1);
    put(shopGeo.box, shopFinish.metal, poleAlong, 0.0, 1.84, 0.06, 0.03, 0.09);
    put(shopGeo.box, shopFinish.metal, poleAlong, 0.0, 1.12, 0.06, 0.03, 0.09);
  }
  if (!hitsTemple && kind === "herbal" && variant !== "shut" && alley >= 1.85 && laneFree(0.80, 0.34, 0.30)) byDay(function () {
    const hp = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.80, 0.34 - SHOP_SEAT, 0);
    addShopMesh(shopGeo.pot, solidMat("urn", 0x444846, 0.78, 0.12), hp.x, propY(-0.14, 1.9), hp.z, 0, 1.1, 1.9, 1.1);
    __bus.addClutterSolid(hp.x, hp.z, 0.24, 0.24, { az: propAz, trade: tradeId, dayOnly: 1, r: 0.24 });
  });
  if (!hitsTemple && kind === "water" && variant !== "shut" && alley >= 1.45 && laneFree(0.24, 0.22, 0.16)) byDay(function () {
    const bp = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.24, 0.22 - SHOP_SEAT, 0);
    addShopMesh(shopGeo.pot, solidMat("wbucket", 0x66726e, 0.82, 0.06), bp.x, propY(-0.14, 0.7), bp.z, 0, 0.55, 0.7, 0.55);
  });
  if (kind === "door" && variant === 2) __bus.noteOpenEntrance(bay, face, dMid);
  if (kind !== "door") noteShopFront(bay, face, kind, variant === "shut", room);
  if (variant === "shut" || kind === "door") {
    addShopMesh.pinX = addShopMesh.pinZ = null;
    addShopMesh.hours = 0;
    return;
  }
  const duckMat = solidMat("duck", 0x7a2e18, 0.48, 0.08);
  const potMat = solidMat("pot", 0x3c4042, 0.76, 0.14);
  const crateAlt = rng() > 0.5;
  const stoolCols = [0xa33a30, 0x24506a, 0x1e4a3a];
  if (lined && spec.hanging && variant !== "shut") byDay(function () {
    const railY = 1.78;
    const railD = 0.03;
    // Keep roast ducks visible in the front-mid display zone rather than buried on the far back wall.
    const railOut = Math.max(backFace + 0.22, -0.54);
    const railLen = Math.max(0.5, span * 0.42);
    put(shopGeo.box, shopFinish.metal, 0.46, railOut, railY, railLen, 0.02, railD);
    const dropH = Math.max(0.08, 2.16 - railY);
    [0.34, 0.58].forEach(along => put(shopGeo.box, shopFinish.metal, along, railOut, railY + dropH * 0.5, 0.016, dropH, 0.016));
    for (let i = 0; i < 3; i++) {
      const hp = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.34 + i * 0.12, railOut - SHOP_SEAT, 1.56);
      addShopMesh(shopGeo.duck, duckMat, hp.x, hp.y, hp.z, 0, 0.85, 1.7, 0.75);
    }
  });
  if (spec.workshop && (kind === "fishball" || kind === "noodle" || kind === "tofu") && alley >= 1.85 && laneFree(0.62, 0.32, 0.27)) byDay(function () {
    const pp = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.62, 0.32 - SHOP_SEAT, 0);
    addShopMesh(shopGeo.pot, potMat, pp.x, propY(-0.14), pp.z, 0, 1, 1, 1);
  });
  if (spec.crates && alley >= 2.1 && laneFree(0.76, 0.25, 0.20)) byDay(function () {
    const cp = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.76, 0.25 - SHOP_SEAT, 0);
    addShopMesh(shopGeo.crate, crateAlt ? shopFinish.cratePlastic : shopFinish.crateWood, cp.x, propY(-0.48, 0.28), cp.z, 0, 0.42, 0.28, 0.34);
  });
  if (spec.sacks && alley >= 2.0 && laneFree(0.72, 0.24, 0.18)) byDay(function () {
    const sp = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.72, 0.24 - SHOP_SEAT, 0);
    addShopMesh(shopGeo.sack, shopFinish.sack, sp.x, propY(0.02), sp.z, 0, 1, 1, 1);
  });
  if (spec.stools && wide) byDay(function () {
    const stoolMat = solidMat("stool" + variant, stoolCols[variant === 1 ? 1 : variant === 2 ? 2 : 0] || stoolCols[0], 0.55, 0.05);
    const sOut = Math.min(0.36, alley * 0.11);
    [0.34, 0.52].forEach(along => {
      if (!laneFree(along, sOut, 0.15)) return;
      const sp = facePose(bay.x, bay.z, bay.w, bay.d, face, along, sOut - SHOP_SEAT, 0);
      addShopMesh(shopGeo.stool, stoolMat, sp.x, propY(0), sp.z, 0, 1, 1, 1);
    });
  });
  if (lined && (kind === "grocery" || kind === "cafe" || kind === "pharmacy" || kind === "rice") && variant !== "shut") byDay(function () {
    const lamp = solidMat("shrine", 0xc43a32, 0.4, 0, 0.18, 0.42);
    const lp = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.22, backFace + 0.022 - SHOP_SEAT, 1.85);
    addShopMesh(shopGeo.box, lamp, lp.x, lp.y, lp.z, 0, 0.08, 0.08, 0.06);
  });
  if (lined) {
    noteShopkeeper(bay, face, kind, data, hasAwning);
    putIn.raw = put;
    byDay(function () { fitOpenShop(kind, putIn, openW, span, bay, face); });
  }
  addShopMesh.pinX = addShopMesh.pinZ = null;
  addShopMesh.hours = 0;
  addShopMesh.stay = 1;
}

// Girard, Suddaby, City of Darkness: the stair is a slot about 0.8 m beside the
// shop, not a second shopfront. Steps start at the threshold. The collapsible
// gate is either drawn across the mouth or folded to one jamb. A bulb, and the
// red strips 出入 / 平安. No house number.
// A two-character slip is about as wide as one glyph and a little over twice
// as tall. The canvas uses that same ratio, so the plane does not stretch the writing.
function stairStripMat(side) {
  return shopMat("stair-strip:" + side, () => {
    const W = 100, H = 240;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = "#7a2e28";
    g.fillRect(0, 0, W, H);
    const chars = side === 0 ? ["出", "入"] : ["平", "安"];
    chars.forEach((ch, i) => paintWord(g, ch, W * 0.5, 76 + i * 88, 74, "#f3e6c8"));
    g.fillStyle = "rgba(62,36,22,0.5)";
    g.fillRect(0, 0, W, 26);
    g.fillRect(0, H - 40, W, 40);
    g.fillRect(0, 0, 14, H);
    g.fillRect(W - 14, 0, 14, H);
    g.fillStyle = "rgba(48,32,18,0.55)";
    g.beginPath();
    g.moveTo(W, H);
    g.lineTo(W - 36, H);
    g.lineTo(W, H - 28);
    g.fill();
    g.fillStyle = "rgba(20,14,10,0.35)";
    for (let i = 0; i < 14; i++) g.fillRect((i * 29) % W, 8 + (i * 47) % 36, 4, 3);
    g.save();
    g.globalCompositeOperation = "multiply";
    g.fillStyle = "rgba(110, 72, 52, 0.32)";
    g.fillRect(0, 0, W, H);
    g.restore();
    return new THREE.MeshStandardMaterial({ map: shopCanvasTex(c), roughness: 0.92, metalness: 0.02, clippingPlanes: __bus.clips });
  });
}

function placeStair(bay, face, data, lotZ, pinX, pinZ, stair) {
  const guard = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.12, 0);
  if (massCovers(guard.x, guard.z, bay.x, bay.z, bay.w, bay.d)) return;
  const notch = stair.cut && stair.cut.notch > 0.35 ? stair.cut.notch : 0;
  const span = bay.span;
  // Never render painted-on stairs or active rooftop triggers if the shell cut failed or pinched too narrow.
  if (notch <= 0.35 || !(span >= 0.78)) return;
  const frontage = probeFace(bay.x, bay.z, bay.w, bay.d, face, 0.5);
  addShopMesh.stay = (frontage.kind === "outer" || frontage.kind === "margin") ? 1 : 0;
  noteLaneMouth(bay, face);
  addShopMesh.az = lotZ == null ? bay.z : lotZ;
  addShopMesh.pinX = pinX;
  addShopMesh.pinZ = pinZ;
  function put(geo, mat, along, out, y, sx, sy, sz, pick) {
    const p = facePose(bay.x, bay.z, bay.w, bay.d, face, along, out - SHOP_SEAT, y);
    addShopMesh(geo, mat, p.x, p.y, p.z, p.rot, sx, sy, sz, pick);
  }
  const recess = 0.48;
  // The cut is deeper by SHOP_SEAT so the seated stair still ends inside it.
  const layoutNotch = Math.max(0, notch - SHOP_SEAT);
  const back = recess + layoutNotch;
  const concrete = shopMat("stair-tread", () => {
    const S = 256;
    const c = document.createElement("canvas");
    c.width = S; c.height = S;
    const g = c.getContext("2d");
    g.fillStyle = "#5e5850";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 220; i++) {
      g.fillStyle = i % 4 ? "rgba(36,34,30,0.36)" : "rgba(220,216,206,0.16)";
      g.fillRect((i * 53) % S, (i * 31) % S, 2, 2);
    }
    const tex = shopCanvasTex(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xa8a298, roughness: 0.97, metalness: 0.02, clippingPlanes: __bus.clips });
    __bus.attachBoxTile(mat, 0.48, 0.016, 0);
    __bus.attachFacadeStain(mat);
    __bus.attachWallFlow(mat);
    return mat;
  });
  const voidMat = shopMat("stair-void", () => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x060504, roughness: 1, metalness: 0, clippingPlanes: __bus.clips });
    mat.name = "stairVoid";
    return mat;
  });
  const jambW = 0.08;
  const openW = Math.max(0.62, span - jambW * 2);
  const mouth = openW / span;
  const edge = (1 - mouth) * 0.5;
  const jambAt = (jambW * 0.5) / span;
  const stairProbe = facePose(bay.x, bay.z, bay.w, bay.d, face, 0.5, 0.42, 0);
  const stairFoot = pourTopAt(stairProbe.x, stairProbe.z);
  const jambTop = 2.445;
  const transomBot = 2.04;
  const jambBot = Math.min(0.14, stairFoot);
  const jambY = (jambTop + jambBot) * 0.5;
  const jambH = jambTop - jambBot;
  const jambOut = -0.24;
  const jambD = 0.40;
  function markStairCheek(along) {
    const p = facePose(bay.x, bay.z, bay.w, bay.d, face, along, jambOut - SHOP_SEAT, 0);
    const ns = face === "n" || face === "s";
    const box = ns
      ? { x0: p.x - jambW * 0.5, x1: p.x + jambW * 0.5, z0: p.z - jambD * 0.5, z1: p.z + jambD * 0.5 }
      : { x0: p.x - jambD * 0.5, x1: p.x + jambD * 0.5, z0: p.z - jambW * 0.5, z1: p.z + jambW * 0.5 };
    if (shopCheekHit(box.x0, box.x1, box.z0, box.z1, 0)) return false;
    addShopCheek(box);
    return true;
  }
  const hasLeftJamb = markStairCheek(jambAt);
  const hasRightJamb = markStairCheek(1 - jambAt);
  if (hasLeftJamb) put(shopGeo.box, concrete, jambAt, jambOut, jambY, jambW, jambH, jambD);
  if (hasRightJamb) put(shopGeo.box, concrete, 1 - jambAt, jambOut, jambY, jambW, jambH, jambD);
  // Full-depth concrete transom sealing cleanly from gate track (2.04 m) up to first-floor slab (2.445 m).
  const transomH = jambTop - transomBot;
  put(shopGeo.box, concrete, 0.5, jambOut, transomBot + transomH * 0.5, span, transomH, jambD);
  put(shopGeo.plane, voidMat, 0.5, -(back - 0.04), 1.16, openW, 1.92, 1, data);
  // Line the recessed stairwell side walls continuously from jamb back (-0.43) to back plane with zero slit gap.
  const sideFront = -0.43;
  const sideBack = -(back - 0.04);
  if (sideFront - sideBack > 0.08) {
    const sideOut = (sideFront + sideBack) * 0.5;
    const sideD = sideFront - sideBack;
    const sideHalf = (openW * 0.5 - 0.015) / span;
    put(shopGeo.box, shopFinish.plaster, 0.5 - sideHalf, sideOut, 1.16, 0.03, 1.92, sideD);
    put(shopGeo.box, shopFinish.plaster, 0.5 + sideHalf, sideOut, 1.16, 0.03, 1.92, sideD);
  }
  // Realistic 1980s tong-lau steps: 20–25 cm treads, 16 cm rise, capped at 5 steps to preserve >= 1.1 m lintel headroom.
  const rise = 0.16;
  const run = Math.max(0.42, back - 0.26);
  const count = Math.max(2, Math.min(5, Math.floor(run / 0.22)));
  const tread = Math.max(0.20, Math.min(0.25, run / count));
  const stepW = Math.max(0.46, openW - 0.02);
  const base = stairFoot > 0.05 ? 0.285 : 0;
  let top = base;
  for (let i = 0; i < count; i++) {
    const out = -(0.10 + tread * (i + 0.5));
    top = base + rise * (i + 1);
    put(shopGeo.box, concrete, 0.5, out, top - rise * 0.5, stepW, rise, tread * 0.95);
  }
  const landed = -(0.10 + tread * count);
  const landD = Math.max(0.06, (back - 0.06) - Math.abs(landed));
  if (landD > 0.05) {
    put(shopGeo.box, concrete, 0.5, landed - landD * 0.5, top - 0.04, stepW, 0.08, landD);
  }
  // Steel gate channel frame & top track tucked directly under the 2.04 m concrete transom (0 mm vertical gap).
  const chanW = 0.026;
  const gateBot = stairFoot > 0.05 ? 0.288 : 0.015;
  const gateTop = transomBot - 0.03;
  const chanH = transomBot - gateBot;
  put(shopGeo.box, shopFinish.metal, edge + (chanW * 0.5) / span, -0.055, gateBot + chanH * 0.5, chanW, chanH, 0.05);
  put(shopGeo.box, shopFinish.metal, 1 - edge - (chanW * 0.5) / span, -0.055, gateBot + chanH * 0.5, chanW, chanH, 0.05);
  put(shopGeo.box, shopFinish.metal, 0.5, -0.055, transomBot - 0.015, openW, 0.03, 0.05);
  const gateClearW = Math.max(0.42, openW - chanW * 2);
  const sv = stair.variant || 0;
  if (sv === 0) __bus.noteOpenEntrance(bay, face, 0.5);
  const foldAtRight = !!stair.atEnd;
  if (sv === 0) {
    const foldAlong = foldAtRight ? (1 - edge - (chanW + 0.075) / span) : (edge + (chanW + 0.075) / span);
    putCollapsedGate(put, span, foldAlong, gateBot, gateTop, 0, -0.055);
  } else {
    putCollapsible(put, span, 0.5, Math.max(0.40, gateClearW - 0.02), gateBot, gateTop, sv === 2 ? 1 : 0, -0.055);
  }
  // Fit 出入 / 平安 strips cleanly inside the 0.08 m concrete jambs (0.072 m wide), only when jamb exists.
  if (hasLeftJamb) put(shopGeo.plane, stairStripMat(0), jambAt, -0.036, 1.66, 0.072, 0.20, 1);
  if (hasRightJamb) put(shopGeo.plane, stairStripMat(1), 1 - jambAt, -0.036, 1.66, 0.072, 0.20, 1);
  // Mount handrail on the wall opposite the open folded gate so it never intersects the gate pack or side channel.
  const railAlong = foldAtRight ? (edge + (chanW + 0.022) / span) : (1 - edge - (chanW + 0.022) / span);
  const railD = Math.max(0.36, Math.min(0.75, back * 0.52));
  put(shopGeo.box, shopFinish.metal, railAlong, -0.14 - railD * 0.5, 1.04, 0.024, 0.024, railD);
  put(shopGeo.box, shopFinish.metal, railAlong, -0.18, 0.72, 0.024, 0.68, 0.024);
  const bulbOut = layoutNotch > 0.35 ? Math.min(-0.48, -(recess + 0.06)) : -0.22;
  const bulbMat = solidMat("bulb", 0xffd2a0, 0.4, 0, 0.38, 1.55);
  put(shopGeo.bulb, bulbMat, 0.54, bulbOut, 2.02, 1, 1, 1);
  put(shopGeo.box, shopFinish.metal, 0.54, bulbOut, 2.13, 0.012, 0.18, 0.012);
  addShopMesh.pinX = addShopMesh.pinZ = null;
  addShopMesh.stay = 1;
}

function streetFaces(x, z, w, d) {
  const hits = [];
  ["n", "s", "e", "w"].forEach(f => {
    const runs = faceOpenRuns(x, z, w, d, f, false);
    if (!runs.length) return;
    let clearance = 0;
    for (let i = 0; i < runs.length; i++) if (runs[i].clearance > clearance) clearance = runs[i].clearance;
    hits.push({ f: f, clearance: clearance, runs: runs });
  });
  // Two open faces of one tenement meet at a corner. Pull both runs back 0.50 m
  // so perpendicular shop cheeks stay clear while preserving compact corner kiosks.
  const open = {};
  hits.forEach(h => { open[h.f] = true; });
  const spanOf = f => (f === "n" || f === "s") ? w : d;
  hits.forEach(h => {
    const prev = (h.f === "n" || h.f === "s") ? "w" : "n";
    const next = (h.f === "n" || h.f === "s") ? "e" : "s";
    const span = spanOf(h.f);
    const kept = [];
    for (let i = 0; i < h.runs.length; i++) {
      const run = h.runs[i];
      let a0 = run.a0, a1 = run.a1;
      if (open[prev] && a0 < 0.50) a0 = 0.50;
      if (open[next] && a1 > span - 0.50) a1 = span - 0.50;
      if (a1 - a0 >= 1.55) kept.push({ a0: a0, a1: a1, clearance: run.clearance });
    }
    h.runs = kept;
  });
  const live = hits.filter(h => h.runs.length);
  live.sort((a, b) => (b.clearance || 0) - (a.clearance || 0));
  return live.slice(0, 3);
}

function streetCell(i, j, face, cols, rows) {
  if (face === "n") return j === 0;
  if (face === "s") return j === rows - 1;
  if (face === "w") return i === 0;
  if (face === "e") return i === cols - 1;
  return false;
}

function addAnchor(x, z, w, d, az) {
  const home = az == null ? z : az;
  const a = { x, z, x2: x + w, z2: z + d, az: home, home, fixed: az != null };
  massAnchors.push(a);
  const x0 = Math.floor((a.x - 2) / ANCHOR_CELL);
  const x1 = Math.floor((a.x2 + 2) / ANCHOR_CELL);
  const z0 = Math.floor((a.z - 2) / ANCHOR_CELL);
  const z1 = Math.floor((a.z2 + 2) / ANCHOR_CELL);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const key = ix + "," + iz;
      let bucket = anchorGrid[key];
      if (!bucket) anchorGrid[key] = bucket = [];
      bucket.push(a);
    }
  }
}

function anchorNear(px, pz) {
  const ix = Math.floor(px / ANCHOR_CELL);
  const iz = Math.floor(pz / ANCHOR_CELL);
  let best = null;
  let bestD = ANCHOR_REACH;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const bucket = anchorGrid[(ix + dx) + "," + (iz + dz)];
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const m = bucket[i];
        const ox = px < m.x ? m.x - px : px > m.x2 ? px - m.x2 : 0;
        const oz = pz < m.z ? m.z - pz : pz > m.z2 ? pz - m.z2 : 0;
        const dist = Math.hypot(ox, oz);
        if (dist < bestD) {
          bestD = dist;
          best = m.az;
        }
      }
    }
  }
  return best;
}

// A deeper block and the shorter neighbour beside it do not share a north edge.
// Pull those anchors together until the shifted footprints, including the
// upper-floor bulge, no longer occupy the same ground.
function relaxAnchors() {
  const list = massAnchors;
  const pairs = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (Math.min(a.z2, b.z2) - Math.max(a.z, b.z) <= 0) continue;
      const gap = Math.max(a.x, b.x) - Math.min(a.x2, b.x2);
      if (gap < -0.05 || gap > 1.5) continue;
      pairs.push(i, j);
    }
  }
  const k = SHEAR_K;
  if (Math.abs(k) < 1e-6) return;
  const pad = 0.26;
  for (let iter = 0; iter < 48; iter++) {
    let moved = false;
    for (let p = 0; p < pairs.length; p += 2) {
      const a = list[pairs[p]], b = list[pairs[p + 1]];
      const a0 = a.x - pad + k * a.az, a1 = a.x2 + pad + k * a.az;
      const b0 = b.x - pad + k * b.az, b1 = b.x2 + pad + k * b.az;
      const ox = Math.min(a1, b1) - Math.max(a0, b0);
      if (ox <= 0.02) continue;
      const need = ox / Math.abs(k);
      if (a.fixed && b.fixed) continue;
      if (a.fixed || b.fixed) {
        const move = a.fixed ? b : a;
        const stay = a.fixed ? a : b;
        move.az += (move.az < stay.az ? need : -need);
      } else if (a.az < b.az) {
        a.az += need * 0.5; b.az -= need * 0.5;
      } else {
        b.az += need * 0.5; a.az -= need * 0.5;
      }
      moved = true;
    }
    if (!moved) break;
  }
}

// Facing walls of one lane share a shift, or the rectangular blocks slide
// into the street. Each block stays within a few metres of its own north
// edge, so a lane still steps west toward the south.
function alignStreetSides() {
  const list = massAnchors;
  const pairs = [];
  const rim = a => a.z < 12 || a.z2 > 110;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.fixed || b.fixed) continue;
      const zov = Math.min(a.z2, b.z2) - Math.max(a.z, b.z);
      const xgap = Math.max(a.x, b.x) - Math.min(a.x2, b.x2);
      if (zov >= 2.2 && xgap >= 0.15 && xgap <= 6.8) {
        pairs.push(i, j, 0, 0);
        continue;
      }
      const zgap = Math.max(a.z, b.z) - Math.min(a.z2, b.z2);
      const xov = Math.min(a.x2, b.x2) - Math.max(a.x, b.x);
      if (zgap < 0.35 || zgap > 5.2 || xov < 2) continue;
      const lockA = rim(a) ? 1 : 0;
      const lockB = rim(b) ? 1 : 0;
      if (lockA && lockB) continue;
      pairs.push(i, j, lockA, lockB);
    }
  }
  const clamp = 7;
  for (let iter = 0; iter < 40; iter++) {
    let moved = false;
    for (let p = 0; p < pairs.length; p += 4) {
      const a = list[pairs[p]], b = list[pairs[p + 1]];
      const mid = (a.az + b.az) * 0.5;
      const na = pairs[p + 2] ? a.az : Math.max(a.home - clamp, Math.min(a.home + clamp, mid));
      const nb = pairs[p + 3] ? b.az : Math.max(b.home - clamp, Math.min(b.home + clamp, mid));
      if (Math.abs(na - a.az) < 0.04 && Math.abs(nb - b.az) < 0.04) continue;
      a.az = a.az * 0.35 + na * 0.65;
      b.az = b.az * 0.35 + nb * 0.65;
      moved = true;
    }
    if (!moved) break;
  }
}

    this.context.expose({
      clockHour: { get: () => clockHour, enumerable: true, configurable: true },
      hourInSpan: { get: () => hourInSpan, enumerable: true, configurable: true },
      shopOpenNow: { get: () => shopOpenNow, enumerable: true, configurable: true },
      shopHourOn: { get: () => shopHourOn, enumerable: true, configurable: true },
      chooseShop: { get: () => chooseShop, enumerable: true, configurable: true },
      planShopFace: { get: () => planShopFace, enumerable: true, configurable: true },
      addShopMesh: { get: () => addShopMesh, enumerable: true, configurable: true },
      placeBay: { get: () => placeBay, enumerable: true, configurable: true },
      placeStair: { get: () => placeStair, enumerable: true, configurable: true },
      flushShops: { get: () => flushShops, enumerable: true, configurable: true },
      anchorNear: { get: () => anchorNear, enumerable: true, configurable: true },
      relaxAnchors: { get: () => relaxAnchors, enumerable: true, configurable: true },
      alignStreetSides: { get: () => alignStreetSides, enumerable: true, configurable: true },
      SHOP_FONT: { get: () => SHOP_FONT, set: (v) => { SHOP_FONT = v; }, enumerable: true, configurable: true },
      SHOP_KIND: { get: () => SHOP_KIND, set: (v) => { SHOP_KIND = v; }, enumerable: true, configurable: true },
      SHOP_HOURS: { get: () => SHOP_HOURS, set: (v) => { SHOP_HOURS = v; }, enumerable: true, configurable: true },
      SHOP_HOUR_KIND: { get: () => SHOP_HOUR_KIND, set: (v) => { SHOP_HOUR_KIND = v; }, enumerable: true, configurable: true },
      SHOP_HOUR_ID: { get: () => SHOP_HOUR_ID, set: (v) => { SHOP_HOUR_ID = v; }, enumerable: true, configurable: true },
      SHOP_MIX: { get: () => SHOP_MIX, set: (v) => { SHOP_MIX = v; }, enumerable: true, configurable: true },
      shopQueue: { get: () => shopQueue, set: (v) => { shopQueue = v; }, enumerable: true, configurable: true },
      shopPosts: { get: () => shopPosts, set: (v) => { shopPosts = v; }, enumerable: true, configurable: true },
      shopFronts: { get: () => shopFronts, set: (v) => { shopFronts = v; }, enumerable: true, configurable: true },
      SHOP_COPY: { get: () => SHOP_COPY, set: (v) => { SHOP_COPY = v; }, enumerable: true, configurable: true },
      shopGlow: { get: () => shopGlow, set: (v) => { shopGlow = v; }, enumerable: true, configurable: true },
      shopCache: { get: () => shopCache, set: (v) => { shopCache = v; }, enumerable: true, configurable: true },
      shopFinish: { get: () => shopFinish, set: (v) => { shopFinish = v; }, enumerable: true, configurable: true },
      shopGeo: { get: () => shopGeo, set: (v) => { shopGeo = v; }, enumerable: true, configurable: true },
      shopCanvasTex: { get: () => shopCanvasTex, enumerable: true, configurable: true },
      shopMat: { get: () => shopMat, enumerable: true, configurable: true },
      applyShopGlow: { get: () => applyShopGlow, enumerable: true, configurable: true },
      bladeLayout: { get: () => bladeLayout, enumerable: true, configurable: true },
      alleySignMat: { get: () => alleySignMat, enumerable: true, configurable: true },
      solidMat: { get: () => solidMat, enumerable: true, configurable: true },
      facePose: { get: () => facePose, enumerable: true, configurable: true },
      NORTH_WALK_Y: { get: () => NORTH_WALK_Y, set: (v) => { NORTH_WALK_Y = v; }, enumerable: true, configurable: true },
      pourTopAt: { get: () => pourTopAt, enumerable: true, configurable: true },
      massBuckets: { get: () => massBuckets, set: (v) => { massBuckets = v; }, enumerable: true, configurable: true },
      massCovers: { get: () => massCovers, enumerable: true, configurable: true },
      probeFace: { get: () => probeFace, enumerable: true, configurable: true },
      wallInFront: { get: () => wallInFront, enumerable: true, configurable: true },
      faceOpenRuns: { get: () => faceOpenRuns, enumerable: true, configurable: true },
      intervalClear: { get: () => intervalClear, enumerable: true, configurable: true },
      bayOnFace: { get: () => bayOnFace, enumerable: true, configurable: true },
      shopCheekHit: { get: () => shopCheekHit, enumerable: true, configurable: true },
      laneMouths: { get: () => laneMouths, set: (v) => { laneMouths = v; }, enumerable: true, configurable: true },
      SHOP_SEAT: { get: () => SHOP_SEAT, set: (v) => { SHOP_SEAT = v; }, enumerable: true, configurable: true },
      settleSeatedKeepers: { get: () => settleSeatedKeepers, enumerable: true, configurable: true },
      streetFaces: { get: () => streetFaces, enumerable: true, configurable: true },
      streetCell: { get: () => streetCell, enumerable: true, configurable: true },
      massAnchors: { get: () => massAnchors, set: (v) => { massAnchors = v; }, enumerable: true, configurable: true },
      anchorGrid: { get: () => anchorGrid, set: (v) => { anchorGrid = v; }, enumerable: true, configurable: true },
      ANCHOR_CELL: { get: () => ANCHOR_CELL, set: (v) => { ANCHOR_CELL = v; }, enumerable: true, configurable: true },
      addAnchor: { get: () => addAnchor, enumerable: true, configurable: true }
    });
    this._api = {
      clockHour,
      hourInSpan,
      shopOpenNow,
      shopHourOn,
      chooseShop,
      planShopFace,
      addShopMesh,
      placeBay,
      placeStair,
      flushShops,
      anchorNear,
      relaxAnchors,
      alignStreetSides
    };
    Object.defineProperties(this, {
      SHOP_FONT: { get: () => SHOP_FONT, set: (v) => { SHOP_FONT = v; }, enumerable: true, configurable: true },
      SHOP_KIND: { get: () => SHOP_KIND, set: (v) => { SHOP_KIND = v; }, enumerable: true, configurable: true },
      SHOP_HOURS: { get: () => SHOP_HOURS, set: (v) => { SHOP_HOURS = v; }, enumerable: true, configurable: true },
      SHOP_HOUR_KIND: { get: () => SHOP_HOUR_KIND, set: (v) => { SHOP_HOUR_KIND = v; }, enumerable: true, configurable: true },
      SHOP_HOUR_ID: { get: () => SHOP_HOUR_ID, set: (v) => { SHOP_HOUR_ID = v; }, enumerable: true, configurable: true },
      SHOP_MIX: { get: () => SHOP_MIX, set: (v) => { SHOP_MIX = v; }, enumerable: true, configurable: true },
      shopQueue: { get: () => shopQueue, set: (v) => { shopQueue = v; }, enumerable: true, configurable: true },
      shopPosts: { get: () => shopPosts, set: (v) => { shopPosts = v; }, enumerable: true, configurable: true },
      shopFronts: { get: () => shopFronts, set: (v) => { shopFronts = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {

// Ground floors, about 1987. Not a shop-by-shop survey.
// West City Road stacks unlicensed dental signs. Kwong Ming Street is the food
// works (fish balls, noodle rooms, roast meat) open onto a dark alley. Lung Chun
// Avenue by then was groceries and family workshops. Lung Tsun Road keeps mahjong,
// dispensaries and cooked-food stalls. A metre-wide lane is mostly a door.
// A shop frontage keeps a narrow stair at one jamb: the 1987 photographs show
// the steps, a collapsible gate and a bulb, and no house number.
// Girard and Lambot, City of Darkness; Lu Jin, 九龍城寨史話; the 1983 welfare-association count.
SHOP_FONT = '"PingFang HK", "Songti TC", "PMingLiU", "Noto Serif CJK JP", serif';
SHOP_KIND = {
  dentist:    { use: "clinic", words: ["牙科", "牙醫", "鑲牙", "脫牙"], blade: "#f3efe4", ink: "#9d1c1c", fascia: "#f4f0e6", inkF: "#8d1a1a", glass: true, stack: 5, tube: 0xe7f1f4 },
  doctor:     { use: "clinic", words: ["醫務", "西醫"], blade: "#f4f7f5", ink: "#9d1c1c", fascia: "#f7f7f4", inkF: "#9d1c1c", glass: true, stack: 3, tube: 0xe7f1f4 },
  pharmacy:   { use: "clinic", words: ["藥房"], blade: "#f3efe4", ink: "#6a1c14", fascia: "#6a2a24", inkF: "#f3e6c8", tube: 0xf0e6c8 },
  bonesetter: { use: "clinic", words: ["跌打"], blade: "#f0e2c8", ink: "#6a1c14", fascia: "#8d2a22", inkF: "#f3e6c8", tube: 0xf0e2c0 },
  herbal:     { use: "clinic", words: ["涼茶"], blade: "#1e3a32", ink: "#e6d48a", fascia: "#1c3830", inkF: "#e7d48a", tube: 0xf2e6b0 },
  grocery:    { use: "shop", words: ["士多"], blade: "#f2efe6", ink: "#1c1a17", fascia: "#a33a30", inkF: "#f6f1e4", awning: "canvas", crates: true, tube: 0xe4eef2 },
  rice:       { use: "shop", words: ["米舖"], blade: "#e6dcc4", ink: "#2a2418", fascia: "#b09058", inkF: "#2a2114", awning: "canvas", sacks: true, tube: 0xf0e6c8 },
  cafe:       { use: "shop", words: ["冰室"], blade: "#f4f1ea", ink: "#1a3a6b", fascia: "#1e4a3a", inkF: "#f3efe2", awning: "canvas", stools: true, tube: 0xffe2b8 },
  barber:     { use: "shop", words: ["理髮"], blade: "#f7f4ee", ink: "#142033", fascia: "#2a3340", inkF: "#f4efe6", awning: "canvas", tube: 0xf2efe6 },
  electrical: { use: "shop", words: ["電器"], blade: "#eef3f6", ink: "#16324a", fascia: "#24506a", inkF: "#f2f6f8", tube: 0xe4eef2 },
  hardware:   { use: "factory", words: ["五金"], blade: "#d7d2c8", ink: "#1c1a17", fascia: "#3e4650", inkF: "#f0e6c8", awning: "zinc", tube: 0xe4e6e2 },
  mahjong:    { use: "shop", words: ["麻雀"], blade: "#1a6b3c", ink: "#f4f1ea", fascia: "#145c34", inkF: "#f3efe2", dim: true, tube: 0xa8c4ae },
  paikau:     { use: "shop", words: ["牌九"], blade: "#6a1820", ink: "#f0d78a", fascia: "#4a1218", inkF: "#f0d78a", dim: true, tube: 0xd2bea0 },
  dogmeat:    { use: "food", words: ["狗肉"], blade: "#f2efe6", ink: "#6a1c14", fascia: "#8a3030", inkF: "#f6efe4", awning: "canvas", stools: true, tube: 0xffd2aa },
  fishball:   { use: "food", words: ["魚蛋", "魚漿"], blade: "#e7e2d4", ink: "#1c3a44", fascia: "#2a4038", inkF: "#e7f0ea", awning: "zinc", workshop: true, tube: 0xd7e4b8 },
  noodle:     { use: "food", words: ["麵廠"], blade: "#f0eadc", ink: "#3a3428", fascia: "#c4b49a", inkF: "#2a241c", awning: "zinc", workshop: true, tube: 0xf0e2c0 },
  bbq:        { use: "food", words: ["燒味"], blade: "#f3e6c4", ink: "#6a1a12", fascia: "#8d2218", inkF: "#f6e7c4", awning: "zinc", hanging: true, stools: true, tube: 0xffcc90 },
  tofu:       { use: "food", words: ["豆腐"], blade: "#f4f1ea", ink: "#2a3a30", fascia: "#d9d4c6", inkF: "#243028", awning: "zinc", workshop: true, tube: 0xe7f0e4 },
  candy:      { use: "food", words: ["糖果"], blade: "#f7e27a", ink: "#6a1830", fascia: "#c44a58", inkF: "#fff6d8", awning: "canvas", tube: 0xffe4c0 },
  plastic:    { use: "factory", words: ["塑膠"], blade: "#d5d8d4", ink: "#1c241c", fascia: "#3a4038", inkF: "#e6e2d4", awning: "zinc", workshop: true, tube: 0xd5e0d0 },
  textile:    { use: "factory", words: ["織布"], blade: "#e6e0d4", ink: "#2a241c", fascia: "#4a4038", inkF: "#f0e6d4", awning: "zinc", workshop: true, tube: 0xe0e6ea },
  joss:       { use: "shop", words: ["香燭"], blade: "#f0d56a", ink: "#6a1418", fascia: "#a32028", inkF: "#f6e7a8", tube: 0xffe0a0 },
  water:      { use: "service", words: ["水房"], blade: "#d5dde2", ink: "#1a3040", fascia: "#3d4a55", inkF: "#e6eef2", tube: 0xd5e0ea },
  door:       { use: "home", words: [], stack: 0 }
};
// One span for each trade. The close is the first hour the gate is down.
// When the close is not later than the open, the gate stays up through the night.
// Clinics keep office hours. Rice, hardware and the workshops follow the
// working day, and the food works light their fires before dawn. Grocers
// shut after the evening. The cafe and the herbal counter stay lit through
// the night. The dog-meat stall covers supper until the morning works are
// open. Mahjong and pai kau run from afternoon until those fires are up.
// The handoff is an hour, so an order can be taken at every hour.
SHOP_HOURS = {
  dentist:    [10, 20],
  doctor:     [9, 21],
  pharmacy:   [9, 23],
  bonesetter: [10, 21],
  herbal:     [8, 2],
  grocery:    [7, 22],
  rice:       [8, 19],
  cafe:       [6, 5],
  barber:     [10, 20],
  electrical: [10, 20],
  hardware:   [8, 19],
  mahjong:    [13, 5],
  paikau:     [14, 5],
  dogmeat:    [17, 6],
  fishball:   [4, 18],
  noodle:     [4, 19],
  bbq:        [9, 22],
  tofu:       [4, 15],
  candy:      [9, 18],
  plastic:    [8, 20],
  textile:    [8, 20],
  joss:       [7, 21],
  water:      [4, 21]
};
SHOP_HOUR_KIND = [""];
SHOP_HOUR_ID = { "": 0 };
Object.keys(SHOP_HOURS).forEach(kind => {
  SHOP_HOUR_ID[kind] = SHOP_HOUR_KIND.length;
  SHOP_HOUR_KIND.push(kind);
});
SHOP_MIX = {
  west:   [["dentist", 0.56], ["doctor", 0.16], ["pharmacy", 0.08], ["bonesetter", 0.07], ["herbal", 0.05], ["grocery", 0.05], ["barber", 0.03]],
  kwong:  [["fishball", 0.24], ["noodle", 0.20], ["bbq", 0.16], ["tofu", 0.08], ["candy", 0.06], ["plastic", 0.14], ["hardware", 0.06], ["textile", 0.06]],
  tsun:   [["grocery", 0.14], ["cafe", 0.14], ["mahjong", 0.12], ["pharmacy", 0.08], ["bbq", 0.08], ["barber", 0.08], ["rice", 0.06], ["dogmeat", 0.06], ["paikau", 0.05], ["electrical", 0.07], ["herbal", 0.06], ["bonesetter", 0.06]],
  chun:   [["grocery", 0.18], ["plastic", 0.12], ["fishball", 0.10], ["textile", 0.10], ["cafe", 0.10], ["rice", 0.08], ["barber", 0.08], ["pharmacy", 0.08], ["electrical", 0.06], ["herbal", 0.05], ["door", 0.05]],
  shing:  [["grocery", 0.14], ["hardware", 0.14], ["dentist", 0.10], ["barber", 0.10], ["cafe", 0.08], ["plastic", 0.08], ["textile", 0.08], ["rice", 0.08], ["electrical", 0.08], ["pharmacy", 0.06], ["door", 0.06]],
  well:   [["grocery", 0.26], ["rice", 0.14], ["herbal", 0.12], ["water", 0.20], ["cafe", 0.08], ["door", 0.20]],
  // Outer roads, c. 1987 photographs. Not a shop-by-shop survey.
  // North is Tung Tau Tsuen Road: Girard’s facade and Suddaby, both 1987, dentists at street level.
  // East is Tung Tsing Road, a thinner run of the same trades.
  // South is Carpenter Road, a shopping street outside the wall, not Lung Tsun Road.
  tau:    [["dentist", 0.48], ["doctor", 0.22], ["pharmacy", 0.12], ["bonesetter", 0.08], ["herbal", 0.05], ["grocery", 0.05]],
  tsing:  [["dentist", 0.22], ["doctor", 0.14], ["grocery", 0.18], ["pharmacy", 0.12], ["cafe", 0.10], ["barber", 0.08], ["hardware", 0.08], ["rice", 0.08]],
  carpenter: [["grocery", 0.22], ["cafe", 0.14], ["pharmacy", 0.12], ["hardware", 0.12], ["rice", 0.10], ["barber", 0.10], ["herbal", 0.08], ["electrical", 0.06], ["bonesetter", 0.06]],
  saitau:    [["dentist", 0.24], ["doctor", 0.12], ["grocery", 0.18], ["cafe", 0.12], ["hardware", 0.10], ["barber", 0.08], ["herbal", 0.08], ["plastic", 0.08]],
  loyan:  [["door", 0.60], ["grocery", 0.14], ["herbal", 0.10], ["doctor", 0.08], ["bonesetter", 0.08]],
  temple: [["joss", 0.32], ["grocery", 0.16], ["herbal", 0.12], ["cafe", 0.08], ["door", 0.32]],
  szkung: [["door", 0.72], ["joss", 0.16], ["grocery", 0.12]],
  lane:   [["door", 0.64], ["plastic", 0.14], ["textile", 0.08], ["water", 0.08], ["grocery", 0.06]]
};
SHOP_COPY = {
  dentist: {
    zh: "地下牙醫舖。無牌診所沿住有光嘅地方，將啲招牌疊高幾層。相入面最密係東頭村道北面外牆；城寨入面就以西城路最多，龍城路都有。模型唔會將舖名亂安落冇測繪嘅舖位度。一九七〇年《香港年鑑》記黃景志牙醫喺東頭村道二十五號，嗰度係外街門牌。",
    en: "Ground-floor dentist. Unlicensed clinics stacked signs where there was light. The densest run in the photographs is the north front on Tung Tau Tsuen Road; inside, West City Road has the most, and Lung Shing Road has them too. The model does not pin a recorded name to an unsurveyed bay. The 1970 Hong Kong yearbook places the dentist Wong King-chi at 25 Tung Tau Tsuen Road, an address on the outer street.",
    ja: "地下は歯科。無免許の診療所が、光のある場所に招牌を重ねた。写真で最も密なのは東頭村道に面した北の外壁。城内では西城路が最も多く、龍城路にもある。測っていない位置に店名は置かない。一九七〇年の『香港年鑑』は、黄景志の歯科を東頭村道二十五号に置く。外の通りの番地である。"
  },
  doctor: {
    zh: "地下醫務所。牌照多數係內地嘅，或者根本冇牌，舖頭多數開喺有光嘅街度。",
    en: "Ground-floor doctor. A licence, when there was one, was from the mainland, and many had none. These rooms took the lit streets.",
    ja: "地下は医院。免許は大陸のものか無免許で、光の入る街に面した。"
  },
  pharmacy: {
    zh: "地下藥房。成幅牆都係細櫃桶，櫃面擺滿藥樽。龍津道有街坊由一九五〇年代一直開到清拆前。",
    en: "Ground-floor dispensary. A wall of small drawers, bottles on the counter. On Lung Tsun Road a recorded shop of this kind ran from the 1950s until clearance.",
    ja: "地下は薬房。小さな引き出しの壁と、カウンターの瓶。龍津道では一九五〇年代から清拆まで続いた店が記録にある。"
  },
  bonesetter: {
    zh: "地下跌打館。整親或者做開粗重工夫嘅人都會嚟呢度。架上面係跌打酒同白布卷。",
    en: "Ground-floor bonesetter. People came with work injuries, and with the strain of heavy labour. Bottles and rolls of cloth sit on the shelves.",
    ja: "地下は跌打。仕事の怪我と、力仕事で痛めた体を見てもらう店。棚には瓶と布の巻。"
  },
  herbal: {
    zh: "地下涼茶舖。個大金屬茶壺擺喺暗角位。模型唔會將舖名寫落冇測繪嘅位置度。",
    en: "Ground-floor herbal-tea shop. Large metal urns sit in the dark. No shop name is pinned to an unsurveyed bay.",
    ja: "地下は涼茶の店。大きな金属の壺を暗い店内に置く。測っていない位置に店名は置かない。"
  },
  grocery: {
    zh: "地下士多。雜貨舖嚟，收工之後好多時就係屋企客廳。相入面仲見到有隻貓瞓喺櫃面。",
    en: "Ground-floor grocer. Often the living room after work. One photographed counter had a cat on it.",
    ja: "地下は雑貨。仕事のあと居間を兼ねた。写真にはカウンターの猫も残る。"
  },
  rice: {
    zh: "地下米舖。麻包米疊高晒喺舖入面，街邊再放多幾包。",
    en: "Ground-floor rice shop. Sacks are stacked inside, and a few more sit at the street.",
    ja: "地下は米屋。麻袋を店内に積み、通りにも数袋出す。"
  },
  cafe: {
    zh: "地下冰室。窗入面啲牌寫住飲品名，唔係邊間舖名。條街夠闊嗰陣，摺檯同膠凳先會擺出門口少少。",
    en: "Ground-floor cafe. The board lists drinks, not a shop name. A folding table and plastic stools come outside only where the street is wide enough.",
    ja: "地下は氷室。窓の板は飲み物の名で、店の名ではない。通りが広いときだけ、折り卓とプラスチックの椅子が入口の外に出る。"
  },
  barber: {
    zh: "地下飛髮舖。大街多數係士多同飛髮舖，行入深巷先係工場。門邊有支紅白藍旋轉燈柱。",
    en: "Ground-floor barber. The thoroughfares held grocers and barbers. The deeper paths held workshops. A red, white and blue pole stands at the jamb.",
    ja: "地下は理髪。大通りは雑貨と理髪、奥の路は工場。入口の脇に赤白青のサインポール。"
  },
  electrical: {
    zh: "地下電器舖。風扇、收音機同光管盒都擺喺夠光嗰邊。",
    en: "Ground-floor electrical shop. Fans, a radio and boxes of tubes sit in the light.",
    ja: "地下は電器店。扇風機、ラジオ、蛍光灯の箱を光の側に置く。"
  },
  hardware: {
    zh: "地下五金舖。門口掛晒架生、繩卷同水桶。一九八三年街坊福利會嘅調查入面，龍城路就有呢行。",
    en: "Ground-floor hardware shop. Tools, a coil of rope and a bucket hang in the opening. The 1983 welfare-association survey records this trade on Lung Shing Road.",
    ja: "地下は金物。開口に道具、縄の輪、桶を掛ける。一九八三年の街坊福利会の調査に、龍城路のこの業種がある。"
  },
  mahjong: {
    zh: "地下麻雀館。去到一九八〇年代尾仲聽得到洗牌聲，門口多數遮住唔全開。",
    en: "Ground-floor mahjong parlour. Tiles were still part of the sound in the late 1980s, and the door was often covered.",
    ja: "地下は麻雀荘。一九八〇年代末も牌の音はあり、入口は隠すことが多かった。"
  },
  paikau: {
    zh: "地下牌九檔。魯金記過呢類賭檔早年集中喺龍津道，門口掛塊布簾。去到一九八〇年代尾已經少咗好多。",
    en: "Ground-floor pai kau. Lu Jin places these stalls on Lung Tsun Road in the earlier years, with a cloth at the door. By the late 1980s few were left.",
    ja: "地下は牌九。魯金は初期の龍津道にこの賭檔を置き、入口に布を掛けたと記す。一九八〇年代末には少ない。"
  },
  dogmeat: {
    zh: "地下狗肉檔。魯金提過龍津道嘅孖記同釗記。模型冇舖位測繪，唔會寫呢兩間嘅名，亦唔會畫檔入面嘅做法。",
    en: "Ground-floor dog-meat stall. Lu Jin names 孖記 and 釗記 on Lung Tsun Road. This bay is not a surveyed address, so the model does not letter those shop names, and it does not show the work inside.",
    ja: "地下は狗肉の店。魯金は龍津道の孖記と釗記を記す。測量した位置ではないので、その店名は書かず、中の作業は描かない。"
  },
  fishball: {
    zh: "地下魚蛋或者魚漿工場。個門口就係通風位，整好就送出城寨外賣。光明街同龍津路都有呢行。",
    en: "Ground-floor fish-ball or fish-paste works. The doorway was the ventilation, and the product left the city. Both Kwong Ming Street and Lung Chun Avenue had this trade.",
    ja: "地下は魚団子か魚漿の工場。戸口が換気口で、製品は城の外へ出た。光明街と龍津路の両方にある。"
  },
  noodle: {
    zh: "地下麵廠。冇窗㗎，成張檯都係麵粉，夜晚就喺返同一間房度瞓。記錄入面許東才嘅麵廠就係開向光明街。",
    en: "Ground-floor noodle works. No window, flour on the work surface, and the same room used for sleep at night. The recorded shop of Hui Tung Choy opened onto Kwong Ming Street.",
    ja: "地下は製麺所。窓はなく、粉が作業面を覆い、夜は同じ部屋に寝る。記録にある許東才の工場は光明街に開いていた。"
  },
  bbq: {
    zh: "地下燒味工場。有金屬爐同吊起晒嘅燒味。深巷入面呢層嘅燈光係暖色嘅。",
    en: "Ground-floor roast-meat works. A metal furnace and meat on hooks. On the deep alleys this floor is lit warm.",
    ja: "地下は焼味の工場。金属の炉と、吊るした焼味。奥の路地のこの階は暖かい光。"
  },
  tofu: {
    zh: "地下豆腐檔。同魚蛋、糖果工場一樣，都係喺唔見天日嗰層。",
    en: "Ground-floor tofu shop, on the sunless floor with the fish balls and the sweets.",
    ja: "地下は豆腐。日の差さない階で、魚団子や飴と並ぶ。"
  },
  candy: {
    zh: "地下糖果工場。擺滿玻璃樽同糖盤，同魚蛋、豆腐一樣都喺唔見天日嗰層。",
    en: "Ground-floor sweet workshop. Jars and trays, on the sunless floor with the fish balls and the tofu.",
    ja: "地下は飴の作業場。瓶と盆。日の差さない階で、魚団子や豆腐と並ぶ。"
  },
  plastic: {
    zh: "地下塑膠工場。膠盆疊晒喺工作檯隔籬。龍津後街呢類山寨家庭工場，多數藏喺深巷多過做街舖。",
    en: "Ground-floor plastics workshop. Basins are stacked beside the bench. A family workshop of the kind recorded on 龍津後街, more alley than shopfront.",
    ja: "地下はプラスチック工場。たらいを作業台の脇に積む。龍津後街に記録されたような家庭工場で、店先というより路地の作業場。"
  },
  textile: {
    zh: "地下織布工場。啲布匹疊晒喺暗位。龍津路後期仲剩低呢類一個人開嘅細布廠。",
    en: "Ground-floor weaving. Bolts of cloth are stacked in the dark. Lung Chun Avenue still had one-person cloth workshops late on.",
    ja: "地下は織布。反物を暗い店内に積む。龍津路には、遅い時期まで一人の織元が残っていた。"
  },
  joss: {
    zh: "地下香燭衣紙舖。賣香、紅燭同金銀衣紙，喺天后廟街一帶，唔係第二間廟嚟。",
    en: "Ground-floor joss and paper offerings: incense, red candles and gold paper, along 天后廟街. Not a second temple.",
    ja: "地下は線香と紙製品。線香、赤い蝋燭、金紙。天后廟街のあたり。別の廟ではない。"
  },
  water: {
    zh: "地下水房。封咗大井之後，啲水都要喺樓下裝好儲起，再擔上去。入面係水龍頭、水糟同水桶，唔係八條喉嘅實際位置。",
    en: "Ground-floor water room. After the well was sealed, water was still drawn and stored downstairs, then carried up. The room shows a tap, a trough and buckets, not the positions of the eight pipes.",
    ja: "地下は水場。大井が封じられたあと、水は階下で受け、ため、楼上へ運んだ。部屋にあるのは蛇口と水槽と桶で、水管八本の位置ではない。"
  },
  door: {
    zh: "地下係屋企門口，唔係舖頭。一道鐵閘加一盞燈膽。老人街同埋一米左右嘅橫巷，地下多數係住戶入口，唔寫門牌。",
    en: "A door, not a shop. A collapsible gate and a bulb. On Lo Yan Street and in the metre-wide lanes the ground floor is mostly where a household goes in. No house number.",
    ja: "地下は店ではなく扉。伸縮門と電球。老人街や幅一メートルほどの横巷では、地面は住居の入口であることが多い。番地は書かない。"
  },
  stair: {
    zh: "舖頭隔籬條窄樓梯。石屎級由門口直接上樓，鐵閘摺埋一邊，頭頂吊住一盞燈膽。門框貼住紅紙寫「出入」同「平安」，唔寫門牌。",
    en: "The narrow stair beside the shop. Concrete steps rise in the opening, the collapsible gate is folded to one jamb, and a bulb hangs above. Red paper on the frame reads 出入 and 平安. No house number.",
    ja: "店の脇の狭い階段。コンクリートの段が入口から上がり、伸縮門は片側に畳んであり、上に電球が一つ。枠の赤い紙は出入と平安。番地は書かない。"
  }
};
shopGlow = [];
shopCache = {};
shopFinish = buildShopFinish();
// Shop interiors. Emissive on the tubes does not light the walls.
// A falloff fill with contact darkening sits on the interior surfaces
// so the room reads as lit by the tube, not painted with glow.
(function shopInteriorLight() {
  const surfaces = [shopFinish.plaster, shopFinish.concrete, shopFinish.shopTile, shopFinish.timber];
  surfaces.forEach(mat => {
    if (!mat) return;
    mat.userData.shopInterior = 1;
  });
})();
shopGeo = {
  plane: new THREE.PlaneGeometry(1, 1),
  box: new THREE.BoxGeometry(1, 1, 1),
  pot: makePot(),
  stool: makeStool(),
  duck: makeDuck(),
  bulb: new THREE.SphereGeometry(0.055, 8, 6),
  pole: new THREE.CylinderGeometry(0.045, 0.045, 0.7, 12),
  knuckle: new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6),
  crate: makeCrate(),
  chair: makeChair(),
  shelf: makeShelf(),
  sack: makeSack(),
  jar: new THREE.CylinderGeometry(0.045, 0.038, 0.12, 6),
  tin: new THREE.CylinderGeometry(0.06, 0.06, 0.045, 7)
};
shopQueue = [];
// Alley concrete tops out at 0.285. The raised Tung Tau Tsuen Road north walkway
// sits flush with the kerb top at NORTH_WALK_Y (0.18 m); other outer margins are earth at 0.
NORTH_WALK_Y = 0.18;
// Built lots, indexed by the metre cell they cover. The compound plates and the
// temple are not parcels; a ray still has to stop on them.
massBuckets = null;
addShopMesh.stay = 1;
addShopMesh.hours = 0;
addShopMesh.trade = 0;
// Goods sit in the front of the room. The back counter and the tiled wall
// are what you see past them. Drawers, urns, sacks, basins, bolts, a furnace.
shopCheeks = [];
shopCheekGrid = Object.create(null);
CHEEK_CELL = 4;
SHOP_ROOM_MAX = 2.05;
laneMouths = [];
// Open ground walls are inset 0.48 m. The shop used to be built on the lot
// line, so the whole bay sat in the alley in front of the concrete. Seat
// every board, gate, step and prop of that bay back by the same amount.
SHOP_SEAT = 0.40;
// Open shopfronts, not doors and not a shuttered bay. Filled once the
// figures exist, so a keeper can stand in the mouth of the shop.
shopPosts = [];
// Every real counter, including a bay whose roller is down for good.
// The box is the recess, not the whole lot: that is the room behind the gate.
shopFronts = [];
// Each tenement keeps the plan of its row, then the city shear is cancelled
// across the block so the walls stay vertical. az is the north edge, shared
// by every bay that starts on that edge, so party walls along a row line up.
massAnchors = [];
anchorGrid = {};
ANCHOR_CELL = 8;
ANCHOR_REACH = 1.65;
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  clockHour(...args) {
    if (!this._initialized) this.init();
    return this._api.clockHour(...args);
  }

  hourInSpan(...args) {
    if (!this._initialized) this.init();
    return this._api.hourInSpan(...args);
  }

  shopOpenNow(...args) {
    if (!this._initialized) this.init();
    return this._api.shopOpenNow(...args);
  }

  shopHourOn(...args) {
    if (!this._initialized) this.init();
    return this._api.shopHourOn(...args);
  }

  chooseShop(...args) {
    if (!this._initialized) this.init();
    return this._api.chooseShop(...args);
  }

  planShopFace(...args) {
    if (!this._initialized) this.init();
    return this._api.planShopFace(...args);
  }

  addShopMesh(...args) {
    if (!this._initialized) this.init();
    return this._api.addShopMesh(...args);
  }

  placeBay(...args) {
    if (!this._initialized) this.init();
    return this._api.placeBay(...args);
  }

  placeStair(...args) {
    if (!this._initialized) this.init();
    return this._api.placeStair(...args);
  }

  flushShops(...args) {
    if (!this._initialized) this.init();
    return this._api.flushShops(...args);
  }

  anchorNear(...args) {
    if (!this._initialized) this.init();
    return this._api.anchorNear(...args);
  }

  relaxAnchors(...args) {
    if (!this._initialized) this.init();
    return this._api.relaxAnchors(...args);
  }

  alignStreetSides(...args) {
    if (!this._initialized) this.init();
    return this._api.alignStreetSides(...args);
  }
}
