// Procedural Canvas2D texture synthesis, custom mipmap baking, anisotropic filtering, and GPU source lifecycle.

import { SITE_W, SITE_D, PRNG } from "../config/CityConstants.js";
export class TextureFactory {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerWorld("textures", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const mulberry32 = PRNG.mulberry32;
    const rnd = () => this.context.prng.next();
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const texCfg = this.context.config && this.context.config.world.textures;
    const zonesCfg = this.context.config && this.context.config.world.zonesLots;
    if (!texCfg || !zonesCfg) {
      throw new Error("TextureFactory requires CityContext.config.world.{textures,zonesLots}");
    }
    let facades, streamTexList, walkTexCursor;



// Hardware mips average a wire and its hole into one mid-grey texel. alphaTest
// then drops the whole sheet until the camera is close enough for the base
// level, so the mesh pops on as you approach. Each smaller level is an ordered
// dither of that same coverage, so a stroke stays a stroke and a hole stays a
// hole. The earlier pass promoted every thin stroke and then kept at most 58%
// of those texels. That chance compounds, the opening view samples an empty
// sheet, and the mesh pops back on the way in. Nearest mip selection keeps a
// kept texel at full alpha instead of blending it with the next level into a
// value alphaTest rejects.
function meshMips(canvas) {
  function pot(n) { return n > 0 && (n & (n - 1)) === 0; }
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function cover(x, y, av) {
    if (av >= 0.97) return true;
    if (av <= 0.03) return false;
    return av >= (bayer[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  }
  function down(src) {
    const sw = src.width, sh = src.height;
    const w = Math.max(1, sw >> 1), h = Math.max(1, sh >> 1);
    const sd = src.getContext("2d").getImageData(0, 0, sw, sh).data;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    const img = g.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, gc = 0, b = 0, a = 0, n = 0;
        for (let oy = 0; oy < 2; oy++) {
          for (let ox = 0; ox < 2; ox++) {
            const sx = x * 2 + ox, sy = y * 2 + oy;
            if (sx >= sw || sy >= sh) continue;
            const i = (sy * sw + sx) * 4;
            const aa = sd[i + 3];
            r += sd[i] * aa; gc += sd[i + 1] * aa; b += sd[i + 2] * aa; a += aa;
            n++;
          }
        }
        const o = (y * w + x) * 4;
        const av = n ? a / (n * 255) : 0;
        if (a <= 0 || !cover(x, y, av)) {
          d[o] = d[o + 1] = d[o + 2] = d[o + 3] = 0;
        } else {
          d[o] = Math.min(255, r / a);
          d[o + 1] = Math.min(255, gc / a);
          d[o + 2] = Math.min(255, b / a);
          d[o + 3] = 255;
        }
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  const mips = [canvas];
  const canMip = pot(canvas.width) && pot(canvas.height);
  if (canMip) {
    let src = canvas;
    while (src.width > 1 || src.height > 1) {
      src = down(src);
      mips.push(src);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  if (canMip) {
    tex.mipmaps = mips;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.NearestMipmapNearestFilter;
    // Below about eight texels a wire grid can only be a hole or a solid
    // texel. The opening view would sample that level, so stop the sampler
    // on the last level that still has a mesh.
    const maxLod = Math.max(0, Math.floor(Math.log2(Math.max(canvas.width, canvas.height))) - 3);
    tex.onUpdate = function () {
      const gl = renderer.getContext();
      if (gl.TEXTURE_MAX_LOD !== undefined) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, maxLod);
    };
  } else {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  tex.needsUpdate = true;
  return tex;
}

// Outdoor ground, from the 1987 alley photographs: cracked pours, damp patches,
// grit and repair slabs. Not a sealed floor. Marks wrap so a repeat has no seam.
function wornFloorTexture(mode) {
  const wf = texCfg.wornFloor;
  const S = wf.size;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const g = c.getContext("2d");
  const rng = mulberry32(mode === "alley" ? wf.seeds.alley : mode === "earth" ? wf.seeds.earth : wf.seeds.default);
  const base = mode === "alley" ? wf.bases.alley : wf.bases.default;
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, S, S);
  function softSpot(x, y, rad, r, gc, b, a) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = x + ox * S, cy = y + oy * S;
        if (cx + rad < 0 || cx - rad > S || cy + rad < 0 || cy - rad > S) continue;
        const grd = g.createRadialGradient(cx, cy, rad * 0.12, cx, cy, rad);
        grd.addColorStop(0, `rgba(${r},${gc},${b},${a})`);
        grd.addColorStop(1, `rgba(${r},${gc},${b},0)`);
        g.fillStyle = grd;
        g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
    }
  }
  function tile(draw) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        g.save();
        g.translate(ox * S, oy * S);
        draw();
        g.restore();
      }
    }
  }
  for (let i = 0; i < 24; i++) {
    const k = 0.45 + rng() * 0.8;
    softSpot(rng() * S, rng() * S, 18 + rng() * 68, (base[0] * k) | 0, (base[1] * k) | 0, (base[2] * k) | 0, 0.22 + rng() * 0.34);
  }
  for (let i = 0; i < 6; i++) {
    const x = rng() * S, y = rng() * S, w = 24 + rng() * 56, h = 14 + rng() * 36;
    const lift = rng() > 0.5 ? 18 : -16;
    g.fillStyle = `rgba(${base[0] + lift},${base[1] + lift - 2},${base[2] + lift - 4},0.46)`;
    g.strokeStyle = "rgba(24,20,16,0.35)";
    g.lineWidth = 1;
    tile(() => {
      g.fillRect(x, y, w, h);
      g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    });
  }
  for (let i = 0; i < 680; i++) {
    const lit = rng() > 0.78;
    const n = (lit ? 78 + rng() * 28 : 16 + rng() * 22) | 0;
    const x = rng() * S, y = rng() * S, w = 1 + rng() * 1.6, h = 1 + rng() * 1.4;
    g.fillStyle = `rgba(${n},${n - 2},${Math.max(0, n - 6)},${lit ? 0.34 : 0.26})`;
    g.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 8; i++) {
    softSpot(rng() * S, rng() * S, 10 + rng() * 32, 16, 22, 24, 0.18 + rng() * 0.2);
  }
  g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const pts = [[rng() * S, rng() * S]];
    const steps = 4 + (rng() * 5 | 0);
    for (let s = 0; s < steps; s++) {
      const prev = pts[pts.length - 1];
      pts.push([prev[0] + (rng() - 0.48) * 34, prev[1] + 8 + rng() * 22]);
    }
    g.strokeStyle = `rgba(16,14,12,${0.32 + rng() * 0.32})`;
    tile(() => {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let p = 1; p < pts.length; p++) g.lineTo(pts[p][0], pts[p][1]);
      g.stroke();
    });
  }
  if (mode === "alley") {
    for (let i = 0; i < 14; i++) {
      const moss = rng() > 0.62;
      softSpot(rng() * S, rng() * S, 18 + rng() * 54, moss ? 28 : 22, moss ? 36 : 18, moss ? 22 : 14, 0.22 + rng() * 0.26);
    }
    for (let i = 0; i < 18; i++) {
      softSpot(rng() * S, rng() * S, 5 + rng() * 12, 10, 9, 8, 0.26 + rng() * 0.32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeWallMaskTex() {
  const w = texCfg.wallMask.width, h = texCfg.wallMask.height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, w, h);
  const poly = zonesCfg.cityEdge;
  g.fillStyle = "#000000";
  g.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const px = (poly[i][0] / SITE_W) * w;
    const py = (poly[i][1] / SITE_D) * h;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  return tex;
}


function capGridTexture() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = "rgba(125, 154, 163, 0.16)";
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "rgba(230, 225, 214, 0.55)";
  g.lineWidth = 2;
  for (let x = 0; x <= 512; x += 32) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
  }
  g.strokeStyle = "rgba(176, 112, 88, 0.9)";
  g.lineWidth = 6;
  g.strokeRect(3, 3, 506, 250);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function widthGridTexture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 256, 512);
  g.fillStyle = "rgba(166, 106, 84, 0.14)";
  g.fillRect(0, 0, 256, 512);
  g.strokeStyle = "rgba(230, 225, 214, 0.45)";
  g.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke();
  }
  for (let y = 0; y <= 512; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}


function facadeTexture(seed, rgb) {
  const S = texCfg.facadeSize;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const g = c.getContext("2d");
  const r = mulberry32(seed);
  const [cr, cg, cb] = rgb;
  g.fillStyle = `rgb(${cr},${cg},${cb})`;
  g.fillRect(0, 0, S, S);
  function grain(x, y, rad, col, a) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = x + ox * S, cy = y + oy * S;
        if (cx + rad < 0 || cx - rad > S || cy + rad < 0 || cy - rad > S) continue;
        const grd = g.createRadialGradient(cx, cy, 1, cx, cy, rad);
        grd.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${a})`);
        grd.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
        g.fillStyle = grd;
        g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const lift = r() > 0.55;
    const col = lift
      ? [Math.min(255, cr + 14), Math.min(255, cg + 14), Math.min(255, cb + 16)]
      : [Math.max(0, cr - 18), Math.max(0, cg - 18), Math.max(0, cb - 16)];
    grain(r() * S, r() * S, 10 + r() * 26, col, 0.06 + r() * 0.08);
  }
  for (let i = 0; i < 40; i++) {
    const v = r() > 0.5 ? 18 : -22;
    const n = Math.max(0, Math.min(255, ((cr + cg + cb) / 3) + v)) | 0;
    g.fillStyle = `rgba(${n},${n},${Math.max(0, n - 4)},${0.06 + r() * 0.07})`;
    const x = r() * S, y = r() * S, bw = 1.5 + r() * 3.5, bh = 1.5 + r() * 3.5;
    g.fillRect(x, y, bw, bh);
  }
  for (let i = 0; i < 10; i++) {
    const soot = 22 + (r() * 28 | 0);
    grain(r() * S, r() * S, 14 + r() * 28, [soot, soot, soot], 0.1 + r() * 0.12);
  }
  for (let i = 0; i < 200; i++) {
    const dark = r() > 0.42;
    const n = (dark ? 14 + r() * 28 : 168 + r() * 36) | 0;
    const x = r() * S, y = r() * S, s = dark ? 1 + r() * 1.6 : 1;
    g.fillStyle = `rgba(${n},${n},${Math.max(0, n - 4)},${dark ? 0.28 + r() * 0.34 : 0.12 + r() * 0.16})`;
    g.fillRect(x, y, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function wallColor() {
  // One sample, so the rest of the city keeps its sequence. The coat is
  // the same gray, only more or less buried in soot.
  const u = rnd();
  const k = texCfg.wallCoat.minGray + u * texCfg.wallCoat.spanGray;
  return new THREE.Color(k, k, k);
}

function facadePick(x, z, base) {
  const n = facades.length;
  const h = Math.abs(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);
  const f = h - Math.floor(h);
  const b = ((base % n) + n) % n;
  if (f < 0.34) return b;
  const h2 = Math.abs(Math.sin(x * 19.19 + z * 73.7) * 24634.6345);
  const g = h2 - Math.floor(h2);
  return Math.floor(g * n) % n;
}

// Shared stain maps for the solids that were still one flat colour:
// downpipes, bamboo, laundry, stone and timber.
function plainWear(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function pipeStainMap() {
  if (pipeStainMap.tex) return pipeStainMap.tex;
  const spec = texCfg.wearMaps.pipe;
  return pipeStainMap.tex = plainWear(spec.width, spec.height, (g, w, h) => {
    g.fillStyle = spec.base;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(70,58,42,0.4)";
    for (let i = 0; i < 6; i++) g.fillRect(2 + i * 5, 0, 2, h);
    g.fillStyle = "rgba(28,22,16,0.62)";
    g.fillRect(7, 0, 3, h);
    g.fillRect(19, 16, 2, h);
    for (let y = 0; y < h; y += 11) {
      g.fillStyle = "rgba(60,52,40,0.28)";
      g.fillRect(0, y, w, 1);
    }
  });
}

function bambooWearMap() {
  if (bambooWearMap.tex) return bambooWearMap.tex;
  // Albedo of the sunlit poles in the reference: honey, a darker node,
  // a pale ridge, and only a thin grey streak. The old map was a stained brown.
  const spec = texCfg.wearMaps.bamboo;
  return bambooWearMap.tex = plainWear(spec.width, spec.height, (g, w, h) => {
    g.fillStyle = spec.base;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      const k = (y * 13) % 5;
      g.fillStyle = k < 3
        ? "rgba(160,72,18," + (0.06 + k * 0.03) + ")"
        : "rgba(255,214,150," + (0.08 + (k - 3) * 0.04) + ")";
      g.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 8) {
      g.fillStyle = x % 16 === 0 ? "rgba(255,196,120,0.3)" : "rgba(150,70,16,0.12)";
      g.fillRect(x, 0, 1, h);
    }
    g.fillStyle = spec.nodeDark;
    g.fillRect(0, 0, w, 3);
    g.fillStyle = spec.nodeLight;
    g.fillRect(0, 3, w, 2);
    g.fillStyle = "rgba(186,174,156,0.28)";
    g.fillRect(8, 28, 3, 14);
    g.fillStyle = "rgba(170,110,48,0.16)";
    g.fillRect(22, 72, 4, 22);
  });
}

function clothWearMap() {
  if (clothWearMap.tex) return clothWearMap.tex;
  const spec = texCfg.wearMaps.cloth;
  return clothWearMap.tex = plainWear(spec.width, spec.height, (g, w, h) => {
    g.fillStyle = spec.base;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      g.fillStyle = y % 6 === 0 ? "rgba(40,32,24,0.16)" : "rgba(255,250,240,0.08)";
      g.fillRect(0, y, w, 1);
    }
    g.fillStyle = "rgba(48,36,24,0.28)";
    g.fillRect(8, 18, 18, 26);
    g.fillRect(36, 48, 16, 20);
    g.fillStyle = "rgba(28,36,32,0.22)";
    g.fillRect(22, 60, 24, 14);
  });
}

function stoneNoiseMap() {
  if (stoneNoiseMap.tex) return stoneNoiseMap.tex;
  const spec = texCfg.wearMaps.stone;
  const tex = plainWear(spec.width, spec.height, (g, w, h) => {
    g.fillStyle = spec.base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 100; i++) {
      const n = 48 + (i * 13) % 48;
      g.fillStyle = "rgba(" + n + "," + (n - 2) + "," + (n - 6) + ",0.5)";
      g.fillRect((i * 17) % w, (i * 11) % h, 3 + (i % 5), 2 + (i % 3));
    }
  });
  return stoneNoiseMap.tex = tex;
}

function woodGrainMap() {
  if (woodGrainMap.tex) return woodGrainMap.tex;
  const spec = texCfg.wearMaps.wood;
  return woodGrainMap.tex = plainWear(spec.width, spec.height, (g, w, h) => {
    g.fillStyle = spec.base;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      g.fillStyle = "rgba(24,14,8," + (0.16 + ((y * 17) % 5) * 0.06) + ")";
      g.fillRect(0, y, w, 1);
    }
    g.fillStyle = "rgba(80,52,32,0.35)";
    g.beginPath();
    g.ellipse(42, 64, 8, 16, 0.4, 0, 6.3);
    g.fill();
  });
}

// Years of rain on a tank leave rust runs, a soot skirt and a dull skin.
// The hash is taken from the seat, so neighbouring roofs do not match.
function soilTint(x, z, salt) {
  let n = Math.sin(x * 12.9898 + z * 78.233 + salt * 9.2) * 43758.5453;
  n = n - Math.floor(n);
  const dark = 0.62 + n * 0.24;
  if (salt === 2) return [dark, dark * 0.74, dark * 0.52];
  if (salt === 3) return [dark * 0.84, dark * 0.88, dark * 0.68];
  return [dark, dark * 0.96, dark * 0.9];
}

function roofKitTexOf(mode) {
  if (!roofKitTexOf.cache) roofKitTexOf.cache = {};
  if (roofKitTexOf.cache[mode]) return roofKitTexOf.cache[mode];
  const S = texCfg.roofKit.size;
  const rb = texCfg.roofKit.bases;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");
  function speck(n, col, w, h) {
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      g.fillRect((i * 37 + 11) % (S - w), (i * 19 + 7) % (S - h), w, h);
    }
  }
  // Eight ribs of 76 mm fill one 0.61 m sheet. The dark edge is the lap.
  function waves(mid, valley, shoulder, crest) {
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
    g.fillStyle = "rgba(18,16,14,0.45)";
    g.fillRect(0, 0, 2, S);
  }
  if (mode === "rust") {
    // One tile is one panel, 0.64 m. The weeps sit a hand apart.
    g.fillStyle = rb.rust;
    g.fillRect(0, 0, S, S);
    speck(18, "rgba(42,22,14,0.45)", 3, 2);
    speck(8, "rgba(138,78,40,0.4)", 4, 3);
    g.fillStyle = "rgba(36,18,12,0.8)";
    g.fillRect(0, 0, 2, S);
    g.fillStyle = "rgba(48,24,16,0.45)";
    g.fillRect(0, 64, S, 2);
    [[22, 8, 70], [58, 30, 90], [104, 0, 50]].forEach(function (r) {
      g.fillStyle = "rgba(42,18,10,0.8)";
      g.fillRect(r[0], r[1], 3, r[2]);
    });
  } else if (mode === "concrete") {
    // A tile is 0.4 m of stair concrete. A speck is a few millimetres.
    g.fillStyle = rb.concrete;
    g.fillRect(0, 0, S, S);
    speck(40, "rgba(36,32,26,0.55)", 2, 2);
    speck(24, "rgba(92,88,78,0.35)", 2, 1);
    speck(6, "rgba(46,58,32,0.4)", 3, 2);
    g.strokeStyle = "rgba(28,24,18,0.7)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(36, 48);
    g.lineTo(58, 92);
    g.stroke();
  } else if (mode === "shed") {
    waves(rb.shedMid, rb.shedValley, rb.shedShoulder, rb.shedCrest);
    g.fillStyle = "rgba(122,58,28,0.55)";
    g.fillRect(18, 20, 3, 70);
    g.fillRect(96, 40, 2, 48);
    speck(6, "rgba(48,62,34,0.35)", 3, 2);
  } else if (mode === "pot") {
    // The tile is the pot, 0.2 m. Clay grain, and the lip is drawn in the shader.
    g.fillStyle = rb.pot;
    g.fillRect(0, 0, S, S);
    speck(36, "rgba(42,22,14,0.55)", 2, 2);
    speck(16, "rgba(120,72,52,0.35)", 2, 1);
  } else if (mode === "leaf") {
    // A tile is 0.11 m. Each clump is a couple of centimetres.
    g.fillStyle = rb.leaf;
    g.fillRect(0, 0, S, S);
    function clump(list, col) {
      g.fillStyle = col;
      list.forEach(function (b) {
        g.beginPath();
        g.ellipse(b[0], b[1], b[2] * 0.5, b[3] * 0.5, b[4], 0, 6.3);
        g.fill();
      });
    }
    clump([[18, 22, 28, 18, 0.4], [78, 16, 24, 16, -0.2], [46, 70, 32, 20, 0.5], [100, 78, 22, 16, 0.3], [14, 96, 20, 14, -0.4], [68, 48, 22, 18, 0.2]], "rgba(28,40,18,0.85)");
    clump([[34, 40, 16, 12, -0.3], [96, 44, 14, 10, 0.6], [24, 112, 18, 12, 0.2]], "rgba(86,104,48,0.7)");
  } else if (mode === "cloth") {
    // A tile is 8 cm of cloth. The weave is a few millimetres.
    g.fillStyle = rb.cloth;
    g.fillRect(0, 0, S, S);
    g.strokeStyle = "rgba(48,42,36,0.28)";
    g.lineWidth = 1;
    for (let i = 3; i < S; i += 5) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(S, i);
      g.moveTo(i, 0);
      g.lineTo(i, S);
      g.stroke();
    }
    g.fillStyle = "rgba(62,44,28,0.28)";
    g.fillRect(40, 28, 14, 10);
  } else if (mode === "pipe") {
    // A tile is 6 cm of zinc pipe. A pit is under a millimetre.
    g.fillStyle = rb.pipe;
    g.fillRect(0, 0, S, S);
    speck(30, "rgba(36,32,28,0.45)", 2, 1);
    speck(12, "rgba(150,140,120,0.25)", 1, 2);
    g.fillStyle = "rgba(40,38,34,0.35)";
    g.fillRect(0, 62, S, 1);
  } else if (mode === "rod") {
    // A tile is the mast, 32 mm. Pitting stays a fraction of that.
    g.fillStyle = rb.rod;
    g.fillRect(0, 0, S, S);
    speck(28, "rgba(48,40,32,0.55)", 2, 2);
    speck(10, "rgba(160,100,64,0.4)", 2, 3);
  } else if (mode === "angle") {
    // A tile is 6 cm of angle iron.
    g.fillStyle = rb.angle;
    g.fillRect(0, 0, S, S);
    speck(22, "rgba(90,48,28,0.5)", 2, 2);
    speck(14, "rgba(40,32,26,0.4)", 2, 1);
    g.fillStyle = "rgba(48,28,18,0.35)";
    g.fillRect(0, 0, 2, S);
  } else {
    // Galvanised panel, 0.64 m. One seam, one weld, two weeps.
    g.fillStyle = rb.galv;
    g.fillRect(0, 0, S, S);
    speck(16, "rgba(36,34,30,0.35)", 2, 2);
    g.fillStyle = "rgba(28,30,28,0.7)";
    g.fillRect(0, 0, 2, S);
    g.fillStyle = "rgba(40,42,38,0.4)";
    g.fillRect(0, 63, S, 2);
    g.fillStyle = "rgba(120,72,40,0.55)";
    g.fillRect(36, 65, 2, 46);
    g.fillRect(92, 20, 2, 36);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  roofKitTexOf.cache[mode] = tex;
  return tex;
}

function puffTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, "rgba(255,255,255,0.7)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

// The floor is left sharp. The old depth pass blurred the plain outside the lot.
// The glass in front of the picture is the CRT: scanlines, a phosphor grille,
// and the bowed bezel. The city itself is drawn straight to the screen.
// Resampling it through an offscreen pass picked the wrong texture level, so a
// wall read as a flat mask until the camera came close.
function applyAniso(tex) {
  const props = renderer.properties.get(tex);
  const glTex = props && props.__webglTexture;
  if (!glTex) {
    if (!tex.userData || !tex.userData.srcReleased) tex.needsUpdate = true;
    return;
  }
  const gl = renderer.getContext();
  const ext = gl.getExtension("EXT_texture_filter_anisotropic")
    || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
  if (!ext) return;
  gl.bindTexture(gl.TEXTURE_2D, glTex);
  gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(tex.anisotropy, renderer.capabilities.getMaxAnisotropy()));
}

// Sign and wall paintings are canvases. Once the GPU has the pixels, the
// canvas and its mip pyramid are a second copy. A lost WebGL context cannot
// rebuild them from the stub left behind.
function releaseCanvasSources() {
  if (__bus.glContextLost) return;
  const seen = new Set();
  function consider(tex) {
    if (!tex || !tex.isTexture || seen.has(tex.uuid) || (tex.userData && tex.userData.srcReleased)) return;
    seen.add(tex.uuid);
    const img = tex.image;
    if (!img || typeof img.getContext !== "function") return;
    // Only drop a canvas the GPU already holds. Forcing an upload here
    // would stub a painting that view mode has not drawn, and the walk
    // switch would then have nothing left to send to texImage2D.
    const props = renderer.properties.get(tex);
    if (!props || !props.__webglTexture) return;
    if (!tex.userData) tex.userData = {};
    const w = img.width, h = img.height;
    const mips = tex.mipmaps || [];
    for (let i = 0; i < mips.length; i++) {
      const c = mips[i];
      if (c && c !== img && typeof c.getContext === "function") {
        try { c.width = 0; c.height = 0; } catch (err) {}
      }
    }
    try { img.width = 0; img.height = 0; } catch (err) {}
    tex.userData.srcReleased = 1;
    releaseCanvasSources.done = true;
    if (!releaseCanvasSources.stub) {
      const stub = document.createElement("canvas");
      stub.width = 1;
      stub.height = 1;
      releaseCanvasSources.stub = stub;
    }
    tex.image = releaseCanvasSources.stub;
    tex.mipmaps = [];
  }
  scene.traverse(function (obj) {
    const mats = obj.material;
    if (!mats) return;
    const list = Array.isArray(mats) ? mats : [mats];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m) continue;
      consider(m.map);
      consider(m.emissiveMap);
      consider(m.normalMap);
      consider(m.roughnessMap);
      consider(m.metalnessMap);
      consider(m.bumpMap);
      consider(m.alphaMap);
      consider(m.aoMap);
    }
  });
  Object.keys(__bus.shopCache).forEach(function (k) {
    const v = __bus.shopCache[k];
    if (!v) return;
    if (v.isTexture) consider(v);
    if (v.isMaterial) {
      consider(v.map);
      consider(v.emissiveMap);
      consider(v.alphaMap);
    }
    if (v.mat && v.mat.isMaterial) {
      consider(v.mat.map);
      consider(v.mat.emissiveMap);
    }
  });
}

function collectStreamTextures() {
  if (streamTexList) return streamTexList;
  const seen = new Set();
  const out = [];
  function addTex(tex) {
    if (!tex || !tex.isTexture || tex.isRenderTargetTexture || tex.isCubeTexture) return;
    if (tex === __bus.wetReflect.texture || tex === __bus.roofReflect.texture) return;
    if (seen.has(tex)) return;
    seen.add(tex);
    out.push(tex);
  }
  function addMat(mat) {
    if (!mat) return;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) addMat(mat[i]);
      return;
    }
    for (let k = 0; k < __bus.PARK_TEX_KEYS.length; k++) addTex(mat[__bus.PARK_TEX_KEYS[k]]);
    const uniforms = mat.uniforms;
    if (uniforms) {
      for (const key in uniforms) {
        const val = uniforms[key] && uniforms[key].value;
        if (val && val.isTexture) addTex(val);
      }
    }
  }
  const groups = [
    typeof __bus.shopStreams !== "undefined" ? __bus.shopStreams : null,
    typeof __bus.alleyStreams !== "undefined" ? __bus.alleyStreams : null,
    typeof __bus.alleyNets !== "undefined" ? __bus.alleyNets : null
  ];
  for (let g = 0; g < groups.length; g++) {
    const arr = groups[g];
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const m = arr[i] && (arr[i].mesh || arr[i]);
      if (m && m.material) addMat(m.material);
    }
  }
  if (typeof __bus.shopCache !== "undefined" && __bus.shopCache) {
    const keys = Object.keys(__bus.shopCache);
    for (let i = 0; i < keys.length; i++) {
      const v = __bus.shopCache[keys[i]];
      if (!v) continue;
      if (v.isTexture) addTex(v);
      if (v.isMaterial) addMat(v);
      if (v.mat && v.mat.isMaterial) addMat(v.mat);
    }
  }
  streamTexList = out;
  return out;
}

function stepWalkTexPrewarm(budget) {
  if (__bus.glContextLost || typeof renderer.initTexture !== "function") return true;
  const list = collectStreamTextures();
  let uploaded = 0;
  while (walkTexCursor < list.length && uploaded < budget) {
    const tex = list[walkTexCursor++];
    if (!tex || !tex.image) continue;
    const props = renderer.properties.get(tex);
    if (props && props.__webglTexture) continue;
    if (tex.userData && tex.userData.srcReleased) continue;
    renderer.initTexture(tex);
    uploaded++;
  }
  return walkTexCursor >= list.length;
}

    this.context.expose({
      meshMips: { get: () => meshMips, enumerable: true, configurable: true },
      wornFloorTexture: { get: () => wornFloorTexture, enumerable: true, configurable: true },
      makeWallMaskTex: { get: () => makeWallMaskTex, enumerable: true, configurable: true },
      capGridTexture: { get: () => capGridTexture, enumerable: true, configurable: true },
      widthGridTexture: { get: () => widthGridTexture, enumerable: true, configurable: true },
      facadeTexture: { get: () => facadeTexture, enumerable: true, configurable: true },
      wallColor: { get: () => wallColor, enumerable: true, configurable: true },
      facadePick: { get: () => facadePick, enumerable: true, configurable: true },
      plainWear: { get: () => plainWear, enumerable: true, configurable: true },
      pipeStainMap: { get: () => pipeStainMap, enumerable: true, configurable: true },
      bambooWearMap: { get: () => bambooWearMap, enumerable: true, configurable: true },
      clothWearMap: { get: () => clothWearMap, enumerable: true, configurable: true },
      stoneNoiseMap: { get: () => stoneNoiseMap, enumerable: true, configurable: true },
      woodGrainMap: { get: () => woodGrainMap, enumerable: true, configurable: true },
      soilTint: { get: () => soilTint, enumerable: true, configurable: true },
      roofKitTexOf: { get: () => roofKitTexOf, enumerable: true, configurable: true },
      puffTexture: { get: () => puffTexture, enumerable: true, configurable: true },
      applyAniso: { get: () => applyAniso, enumerable: true, configurable: true },
      releaseCanvasSources: { get: () => releaseCanvasSources, enumerable: true, configurable: true },
      collectStreamTextures: { get: () => collectStreamTextures, enumerable: true, configurable: true },
      stepWalkTexPrewarm: { get: () => stepWalkTexPrewarm, enumerable: true, configurable: true },
      facades: { get: () => facades, set: (v) => { facades = v; }, enumerable: true, configurable: true },
      streamTexList: { get: () => streamTexList, set: (v) => { streamTexList = v; }, enumerable: true, configurable: true },
      walkTexCursor: { get: () => walkTexCursor, set: (v) => { walkTexCursor = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      meshMips,
      wornFloorTexture,
      makeWallMaskTex,
      capGridTexture,
      widthGridTexture,
      facadeTexture,
      wallColor,
      facadePick,
      plainWear,
      pipeStainMap,
      bambooWearMap,
      clothWearMap,
      stoneNoiseMap,
      woodGrainMap,
      soilTint,
      roofKitTexOf,
      puffTexture,
      applyAniso,
      releaseCanvasSources,
      collectStreamTextures,
      stepWalkTexPrewarm
    };
    Object.defineProperties(this, {
      facades: { get: () => facades, set: (v) => { facades = v; }, enumerable: true, configurable: true },
      streamTexList: { get: () => streamTexList, set: (v) => { streamTexList = v; }, enumerable: true, configurable: true },
      walkTexCursor: { get: () => walkTexCursor, set: (v) => { walkTexCursor = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
facades = texCfg.facadeRgbTuples.map((rgb, i) =>
  facadeTexture(texCfg.facadeSeedBase + i * texCfg.facadeSeedStep, rgb)
);
      },
      // Stage 1
      () => {
roofKitTexOf.cache = {};
      },
      // Stage 2
      () => {
streamTexList = null;
walkTexCursor = 0;
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  meshMips(...args) {
    if (!this._initialized) this.init();
    return this._api.meshMips(...args);
  }

  wornFloorTexture(...args) {
    if (!this._initialized) this.init();
    return this._api.wornFloorTexture(...args);
  }

  makeWallMaskTex(...args) {
    if (!this._initialized) this.init();
    return this._api.makeWallMaskTex(...args);
  }

  capGridTexture(...args) {
    if (!this._initialized) this.init();
    return this._api.capGridTexture(...args);
  }

  widthGridTexture(...args) {
    if (!this._initialized) this.init();
    return this._api.widthGridTexture(...args);
  }

  facadeTexture(...args) {
    if (!this._initialized) this.init();
    return this._api.facadeTexture(...args);
  }

  wallColor(...args) {
    if (!this._initialized) this.init();
    return this._api.wallColor(...args);
  }

  facadePick(...args) {
    if (!this._initialized) this.init();
    return this._api.facadePick(...args);
  }

  plainWear(...args) {
    if (!this._initialized) this.init();
    return this._api.plainWear(...args);
  }

  pipeStainMap(...args) {
    if (!this._initialized) this.init();
    return this._api.pipeStainMap(...args);
  }

  bambooWearMap(...args) {
    if (!this._initialized) this.init();
    return this._api.bambooWearMap(...args);
  }

  clothWearMap(...args) {
    if (!this._initialized) this.init();
    return this._api.clothWearMap(...args);
  }

  stoneNoiseMap(...args) {
    if (!this._initialized) this.init();
    return this._api.stoneNoiseMap(...args);
  }

  woodGrainMap(...args) {
    if (!this._initialized) this.init();
    return this._api.woodGrainMap(...args);
  }

  soilTint(...args) {
    if (!this._initialized) this.init();
    return this._api.soilTint(...args);
  }

  roofKitTexOf(...args) {
    if (!this._initialized) this.init();
    return this._api.roofKitTexOf(...args);
  }

  puffTexture(...args) {
    if (!this._initialized) this.init();
    return this._api.puffTexture(...args);
  }

  applyAniso(...args) {
    if (!this._initialized) this.init();
    return this._api.applyAniso(...args);
  }

  releaseCanvasSources(...args) {
    if (!this._initialized) this.init();
    return this._api.releaseCanvasSources(...args);
  }

  collectStreamTextures(...args) {
    if (!this._initialized) this.init();
    return this._api.collectStreamTextures(...args);
  }

  stepWalkTexPrewarm(...args) {
    if (!this._initialized) this.init();
    return this._api.stepWalkTexPrewarm(...args);
  }
}
