// Articulated voxel/box human & animal character rigs, clothing/prop recipes, CHARACTER_SPECS, STUDIO cast, and keyframe animation clips.

export class CharacterRigFactory {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerEntity("rigs", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    let THIGH_L, SHIN_L, UPPER_L, FORE_L, FIG_SCALE, WALK_EYE, cuffGeo, collarGeo;
    let bandGeo, figGeo, figCloth, eyeWhite, irisMat, pupilMat, catchMat, lipMat;
    let mouthDark, toothMat, lipDeep, nostrilMat, buckleMat, apronMat, apronHemMat, bambooMat;
    let ropeMat, capMat, vegGreen, vegOrange, soleMat, bucketMetal, bucketRed, shaftMat;
    let blobMat, bagMats, cigPaper, hairMats, skinMats, VOX, UMBRELLA, skullCells;
    let parts, CHARACTER_SPECS, ANIMATION_STATES, ROLE_LOCATION_MAPPING, CARGO_CATALOG, CARGO_KEYS, matCache, unitBoxGeo;
    let _unitBoxPos, _unitBoxNrm, _unitBoxUv, _unitBoxIdx, _voxelColTmp, faceTexCache, torsoTexCache, carryPropPool;
    let carryPivotPool, CarryStackManager, UMBRELLA_PALETTE, STUDIO_CLIP, STUDIO_BY_ID, STUDIO_ID_ALIAS, gaitStrideCache, STUDIO;
    let STUDIO_STREET, STUDIO_GANG, STUDIO_KIDS, outfits;


function addTangents(geo) {
  try {
    if (geo && geo.index && geo.attributes.position && geo.attributes.normal && geo.attributes.uv && !geo.attributes.tangent) geo.computeTangents();
  } catch (err) { /* a seam can be degenerate; the albedo still breaks up the flat colour */ }
}

function clothMat(color, rough, kind) {
  const key = color + ":" + rough + ":" + (kind || "");
  if (!figCloth[key]) {
    let roughV = rough == null ? 0.86 : rough;
    if (kind === "skin") roughV = 0.62;
    else if (kind === "skinAged") roughV = 0.74;
    else if (kind === "hair") roughV = 0.88;
    else if (kind === "cloth") roughV = Math.min(roughV, 0.9);
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: roughV, metalness: 0, clippingPlanes: __bus.clips
    });
    mat.userData.streetGrade = "figure";
    __bus.quietBodyLight(mat);
    figCloth[key] = mat;
  }
  return figCloth[key];
}

function figMesh(geo, mat) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// One tile is 12.5 cm of cloth (the shirt UVs are eight per metre).
// A 1987 lane shirt, not a costume print: a washed knit stripe, and a
// large cotton check. Both are dull on purpose.
function wearTex(paint) {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const g = c.getContext("2d");
  paint(g);
  let n = 23;
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 3) {
      n = (n * 17 + x + y * 3) & 255;
      if (n < 48) {
        g.fillStyle = n % 2 ? "rgba(40,28,16,0.07)" : "rgba(255,250,242,0.12)";
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, color: 0xffffff, roughness: 0.96, metalness: 0, clippingPlanes: __bus.clips
  });
  mat.userData.streetGrade = "figure";
  return mat;
}

// A head is a fine stack of blocks, not one cube with features glued on.
// Coplanar runs become single faces, so the steps stay visible and the
// draw stays one mesh.
function blockMesh(solid, dims, origin, cell) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3;
    const slice = new Int8Array(dims[u] * dims[v]);
    const x = [0, 0, 0];
    const q = [0, 0, 0];
    q[d] = 1;
    for (x[d] = -1; x[d] < dims[d];) {
      let n = 0;
      for (x[v] = 0; x[v] < dims[v]; ++x[v]) {
        for (x[u] = 0; x[u] < dims[u]; ++x[u], ++n) {
          const a = x[d] >= 0 ? solid(x[0], x[1], x[2]) : 0;
          const b = x[d] < dims[d] - 1 ? solid(x[0] + q[0], x[1] + q[1], x[2] + q[2]) : 0;
          slice[n] = a ? (b ? 0 : 1) : (b ? -1 : 0);
        }
      }
      ++x[d];
      n = 0;
      for (let j = 0; j < dims[v]; ++j) {
        for (let i = 0; i < dims[u];) {
          const c = slice[n];
          if (!c) { ++i; ++n; continue; }
          let w = 1;
          while (i + w < dims[u] && slice[n + w] === c) ++w;
          let h = 1, grow = true;
          while (grow && j + h < dims[v]) {
            for (let k = 0; k < w; ++k) if (slice[n + k + h * dims[u]] !== c) { grow = false; break; }
            if (grow) h++;
          }
          x[u] = i;
          x[v] = j;
          const du = [0, 0, 0]; du[u] = w;
          const dv = [0, 0, 0]; dv[v] = h;
          const sign = c > 0 ? 1 : -1;
          const order = c > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]];
          const base = pos.length / 3;
          for (let t = 0; t < 4; t++) {
            const su = order[t][0], sv = order[t][1];
            const px = (x[0] + du[0] * su + dv[0] * sv) * cell + origin[0];
            const py = (x[1] + du[1] * su + dv[1] * sv) * cell + origin[1];
            const pz = (x[2] + du[2] * su + dv[2] * sv) * cell + origin[2];
            pos.push(px, py, pz);
            const nn = [0, 0, 0]; nn[d] = sign;
            nrm.push(nn[0], nn[1], nn[2]);
            // A cloth print follows the hem. V is up on every wall, so a
            // stripe stays horizontal when it turns a corner of the shirt.
            const cu = d === 1 ? px : d === 0 ? pz : px;
            const cv = d === 1 ? pz : py;
            uv.push(cu * 8, cv * 8);
          }
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          for (let l = 0; l < h; ++l) for (let k = 0; k < w; ++k) slice[n + k + l * dims[u]] = 0;
          i += w;
          n += w;
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  addTangents(geo);
  return geo;
}

function occupy(recipe) {
  const on = new Set();
  function box(x0, y0, z0, x1, y1, z1) {
    for (let x = x0; x < x1; x++)
      for (let y = y0; y < y1; y++)
        for (let z = z0; z < z1; z++) on.add(x + "," + y + "," + z);
  }
  function cut(x0, y0, z0, x1, y1, z1) {
    for (let x = x0; x < x1; x++)
      for (let y = y0; y < y1; y++)
        for (let z = z0; z < z1; z++) on.delete(x + "," + y + "," + z);
  }
  recipe(box, cut);
  return on;
}

function geoFrom(on, center) {
  let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  on.forEach(function (k) {
    const p = k.split(",");
    const x = +p[0], y = +p[1], z = +p[2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x + 1 > maxX) maxX = x + 1;
    if (y + 1 > maxY) maxY = y + 1;
    if (z + 1 > maxZ) maxZ = z + 1;
  });
  const dx = maxX - minX, dy = maxY - minY, dz = maxZ - minZ;
  const shiftX = center ? (minX + maxX) * 0.5 * VOX : 0;
  const shiftY = center ? (minY + maxY) * 0.5 * VOX : 0;
  const shiftZ = center ? (minZ + maxZ) * 0.5 * VOX : 0;
  return blockMesh(function (x, y, z) {
    return on.has((x + minX) + "," + (y + minY) + "," + (z + minZ)) ? 1 : 0;
  }, [dx, dy, dz], [minX * VOX - shiftX, minY * VOX - shiftY, minZ * VOX - shiftZ], VOX);
}

function part(recipe, center) {
  return geoFrom(occupy(recipe), !!center);
}

function outside(recipe, skull) {
  const on = occupy(recipe);
  skull.forEach(function (k) { on.delete(k); });
  return on;
}

// Face looks +z. The origin sits on the eye line. A Steppy head is one cube,
// with the ears as small blocks and the hair sitting outside that cube.
function skullRecipe(box) {
  box(-11, -10, -8, 11, 9, 7);
  box(-13, -3, -2, -11, 3, 3);
  box(11, -3, -2, 13, 3, 3);
}

// The old crop stopped at the top edge of the cube, so the temples and the
// forehead were bare skin and a child read as an old man. The hairline now
// sits just above the brow, and the sides meet the fringe.
function hairShort(box) {
  // Softer crown, fringe that meets the brow, sides that taper.
  box(-11, 10, -8, 11, 14, 7);
  box(-10, 5, 6, 10, 10, 10);
  box(-12, 3, -1, -10, 9, 7);
  box(10, 3, -1, 12, 9, 7);
  box(-12, 2, -10, -10, 9, -1);
  box(10, 2, -10, 12, 9, -1);
  box(-11, 0, -11, 11, 9, -7);
  box(-9, 8, -6, 9, 13, 4);
}

function hairBob(box) {
  // Fuller crown, sides that fall past the jaw, rounded back.
  box(-12, 10, -9, 12, 15, 7);
  box(-11, 5, 6, 11, 10, 11);
  box(-13, -6, -7, -10, 9, 7);
  box(10, -6, -7, 13, 9, 7);
  box(-12, -8, -12, 12, 9, -7);
  box(-10, 7, -5, 10, 13, 5);
}

function hairBun(box) {
  // Crown with a gathered bun at the back.
  box(-11, 10, -8, 11, 14, 7);
  box(-10, 6, 6, 10, 10, 9);
  box(-12, 3, -1, -10, 9, 7);
  box(10, 3, -1, 12, 9, 7);
  box(-12, -1, -11, 12, 9, -7);
  box(-4, 2, -16, 4, 11, -10);
  box(-3, 4, -15, 3, 9, -12);
}

function hairGrey(box) {
  // Thinner crown, receding front, sides that meet the back.
  box(-10, 10, -8, 10, 13, 1);
  box(-11, 1, -11, 11, 9, -6);
  box(-12, 0, -8, -10, 9, 4);
  box(10, 0, -8, 12, 9, 4);
  box(-9, 6, -4, 9, 11, 2);
}

function capRecipe(box) {
  // Crown with a soft brim. Sides taper, front brim extends.
  box(-11, 8, -8, 11, 13, 6);
  box(-10, 6, -6, 10, 9, 4);
  box(-8, 5, 5, 8, 7, 11);
  box(-12, 7, -4, -9, 10, 3);
  box(9, 7, -4, 12, 10, 3);
}

function burnRecipe(box) {
  // Sideburns that meet the cap edge.
  box(-12, 0, 2, -10, 6, 6);
  box(10, 0, 2, 12, 6, 6);
}

function lipRecipe(box) {
  box(-3, -4, 6, 4, -2, 8);
}

function torsoRecipe(box) {
  box(-13, -20, -7, 13, 20, 7);
}

function pelvisRecipe(box) {
  box(-12, -5, -6, 12, 5, 6);
}

function neckRecipe(box) {
  box(-3, -2, -3, 3, 2, 3);
}

function skirtRecipe(box) {
  box(-14, -2, -8, 14, 8, 8);
  box(-16, -16, -10, 16, -2, 10);
  box(-17, -28, -11, 17, -16, 11);
}

// Centimetres in hip space. The bib clears the shirt by one centimetre.
// The fall hangs forward of the hips so a stride does not cut it.
function apronRecipe(box) {
  box(-9, 28, 8, 9, 44, 9);
  box(-12, 20, 8, 12, 24, 13);
  box(-11, -8, 12, 11, 22, 13);
}

function apronHemRecipe(box) {
  box(-11, -10, 12, 11, -8, 13);
}

function apronStrapRecipe(box) {
  box(-8, 44, 8, -6, 49, 9);
  box(6, 44, 8, 8, 49, 9);
  box(-12, 47, 8, -8, 52, 9);
  box(8, 47, 8, 12, 52, 9);
}

function thighRecipe(box) {
  box(-6, -21, -6, 6, 21, 6);
}

function shinRecipe(box) {
  box(-5, -20, -5, 6, 20, 5);
}

function kneeRecipe(box) {
  box(-6, -2, -6, 6, 2, 6);
}

function upperRecipe(box) {
  box(-4, -14, -4, 4, 14, 4);
}

function foreRecipe(box) {
  box(-3, -13, -3, 4, 13, 4);
}

function handRecipe(box) {
  box(-3, -6, -2, 4, 1, 3);
}

function shoeRecipe(box) {
  box(-6, -3, -4, 6, 1, 13);
  box(-5, 1, -2, 5, 3, 7);
}

function soleRecipe(box) {
  box(-6, -4, -4, 6, -3, 14);
}

function slipperRecipe(box) {
  box(-6, -3, -3, 6, -1, 13);
  box(-2, -1, 3, 2, 1, 8);
}

function canopyRecipe(box, cut) {
  box(-32, -1, -32, 32, 1, 32);
  cut(-32, -1, -32, -22, 1, -22);
  cut(22, -1, -32, 32, 1, -22);
  cut(-32, -1, 22, -22, 1, 32);
  cut(22, -1, 22, 32, 1, 32);
}

function umbrellaArc(r) {
  const R = UMBRELLA.R, rise = UMBRELLA.rise;
  const Rs = (R * R + rise * rise) / (2 * rise);
  return Math.sqrt(Math.max(0, Rs * Rs - r * r)) - (Rs - rise);
}

function umbrellaCanopyGeo() {
  if (umbrellaCanopyGeo.geo) return umbrellaCanopyGeo.geo;
  const gores = UMBRELLA.gores, segA = 4, segR = 7;
  const R = UMBRELLA.R, sag = UMBRELLA.sag, thick = UMBRELLA.thick;
  const spoke = Math.PI * 2 / gores;
  const nA = gores * segA;
  function sample(r, ang) {
    const k = (ang % spoke) / spoke;
    const mid = Math.sin(k * Math.PI);
    const tt = r / R;
    const y = umbrellaArc(r) - sag * mid * tt * tt;
    return [Math.cos(ang) * r, y, Math.sin(ang) * r];
  }
  const grid = [];
  for (let i = 0; i <= segR; i++) {
    const r = (i / segR) * R;
    const ring = [];
    const count = i === 0 ? 1 : nA;
    for (let j = 0; j < count; j++) ring.push(sample(r, i === 0 ? 0 : (j / nA) * Math.PI * 2));
    grid.push(ring);
  }
  const outer = [];
  const at = [];
  grid.forEach(function (ring) {
    const row = [];
    ring.forEach(function (p) { row.push(outer.length); outer.push(p); });
    at.push(row);
  });
  const idx = [];
  for (let i = 0; i < segR; i++) {
    const a = at[i], b = at[i + 1];
    const nb = b.length;
    for (let j = 0; j < nb; j++) {
      const j1 = (j + 1) % nb;
      if (a.length === 1) idx.push(a[0], b[j], b[j1]);
      else idx.push(a[j], b[j], b[j1], a[j], b[j1], a[j1]);
    }
  }
  const acc = outer.map(function () { return [0, 0, 0]; });
  for (let t = 0; t < idx.length; t += 3) {
    const ia = idx[t], ib = idx[t + 1], ic = idx[t + 2];
    const ax = outer[ib][0] - outer[ia][0], ay = outer[ib][1] - outer[ia][1], az = outer[ib][2] - outer[ia][2];
    const bx = outer[ic][0] - outer[ia][0], by = outer[ic][1] - outer[ia][1], bz = outer[ic][2] - outer[ia][2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    acc[ia][0] += nx; acc[ia][1] += ny; acc[ia][2] += nz;
    acc[ib][0] += nx; acc[ib][1] += ny; acc[ib][2] += nz;
    acc[ic][0] += nx; acc[ic][1] += ny; acc[ic][2] += nz;
  }
  const norms = acc.map(function (n) {
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / len, n[1] / len, n[2] / len];
  });
  const pos = [], nrm = [], uv = [], col = [], ind = [];
  function vert(p, n, inward, u, v) {
    const s = inward ? -1 : 1;
    pos.push(p[0] + n[0] * s * (inward ? thick : 0), p[1] + n[1] * s * (inward ? thick : 0), p[2] + n[2] * s * (inward ? thick : 0));
    nrm.push(n[0] * s, n[1] * s, n[2] * s);
    uv.push(u, v);
    // The inside of the cloth sits in its own shade, so the shell reads as cloth with a hem.
    const shade = inward ? 0.62 : 1;
    col.push(shade, shade, shade);
    return pos.length / 3 - 1;
  }
  const outerId = [], innerId = [];
  outer.forEach(function (p, i) {
    const u = 0.5 + p[0] / (R * 2), v = 0.5 + p[2] / (R * 2);
    outerId.push(vert(p, norms[i], false, u, v));
    innerId.push(vert(p, norms[i], true, u, v));
  });
  function copy(src, map, flip) {
    for (let t = 0; t < src.length; t += 3) {
      if (flip) ind.push(map[src[t]], map[src[t + 2]], map[src[t + 1]]);
      else ind.push(map[src[t]], map[src[t + 1]], map[src[t + 2]]);
    }
  }
  copy(idx, outerId, false);
  copy(idx, innerId, true);
  const lip = at[segR];
  for (let j = 0; j < lip.length; j++) {
    const j1 = (j + 1) % lip.length;
    const o0 = outerId[lip[j]], o1 = outerId[lip[j1]];
    const i0 = innerId[lip[j]], i1 = innerId[lip[j1]];
    ind.push(o0, i0, i1, o0, i1, o1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind);
  geo.computeBoundingSphere();
  umbrellaCanopyGeo.geo = geo;
  return geo;
}

function sackRecipe(box) {
  box(-6, -7, -4, 6, 6, 4);
  box(-5, 6, -3, 5, 8, 3);
  box(-5, 3, 3, 5, 7, 5);
}

function basketRecipe(box, cut) {
  box(-9, -4, -7, 9, 3, 7);
  cut(-7, -2, -5, 7, 4, 5);
}

function bucketRecipe(box, cut) {
  box(-6, -6, -6, 6, 6, 6);
  cut(-4, -4, -4, 4, 6, 4);
}


function getVoxelMat(colorHex, roughness = 0.84, metalness = 0.04, emissiveHex = 0x000000, opacity = 1.0) {
    const key = `${colorHex}_${roughness}_${metalness}_${emissiveHex}_${opacity}`;
    if (!matCache.has(key)) {
        const mat = new THREE.MeshStandardMaterial({
            color: colorHex,
            roughness,
            metalness,
            emissive: emissiveHex,
            emissiveIntensity: emissiveHex ? 0.65 : 0,
            transparent: opacity < 1.0,
            opacity
        });
        mat.userData.voxelShared = 1;
        matCache.set(key, mat);
    }
    return matCache.get(key);
}


function getVoxelVertexMat(roughness = 0.84, metalness = 0.04, emissiveHex = 0x000000, opacity = 1.0) {
    const key = `vc_${roughness}_${metalness}_${emissiveHex}_${opacity}`;
    if (!matCache.has(key)) {
        const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            vertexColors: true,
            roughness,
            metalness,
            emissive: emissiveHex,
            emissiveIntensity: emissiveHex ? 0.65 : 0,
            transparent: opacity < 1.0,
            opacity
        });
        mat.userData.voxelShared = 1;
        matCache.set(key, mat);
    }
    return matCache.get(key);
}


function getFaceMatCached(spec) {
    const key = `fmat_${spec.skinColor}|${spec.hairColor}|${spec.facialHair || ''}`;
    let mat = matCache.get(key);
    if (!mat) {
        mat = new THREE.MeshStandardMaterial({ map: getProceduralFaceTexture(spec), roughness: 0.82, metalness: 0.02 });
        mat.userData.voxelShared = 1;
        matCache.set(key, mat);
    }
    return mat;
}


function getTorsoMatCached(primaryHex, secondaryHex, pattern) {
    const key = `tmat_${primaryHex}|${secondaryHex}|${pattern || ''}`;
    let mat = matCache.get(key);
    if (!mat) {
        mat = new THREE.MeshStandardMaterial({ map: getProceduralTorsoTexture(primaryHex, secondaryHex, pattern), roughness: 0.86, metalness: 0.03 });
        mat.userData.voxelShared = 1;
        matCache.set(key, mat);
    }
    return mat;
}


/**
 * Builds a group of crisp cubic voxels, merging blocks that share material
 * properties into one vertex-colored BufferGeometry to cut draw calls ~5-15x.
 * Each entry: [x, y, z, w, h, d, colorHex, emissiveHex?, roughness?, metalness?]
 */
function buildVoxelCluster(blocks, scale = 1.0) {
    const group = new THREE.Group();
    const len = blocks ? blocks.length : 0;
    if (len === 0) return group;
    if (len === 1) {
        const b = blocks[0];
        const [x, y, z, w, h, d, col, em = 0x000000, rough = 0.84, metal = 0.04] = b;
        const mesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(col, rough, metal, em));
        mesh.position.set(x * scale, y * scale, z * scale);
        mesh.scale.set(w * scale, h * scale, d * scale);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        group.add(mesh);
        return group;
    }
    const buckets = new Map();
    for (let i = 0; i < len; i++) {
        const b = blocks[i];
        const em = b[7] || 0x000000;
        const rough = b[8] == null ? 0.84 : b[8];
        const metal = b[9] == null ? 0.04 : b[9];
        const key = `${em}_${rough}_${metal}`;
        let list = buckets.get(key);
        if (!list) buckets.set(key, list = { em, rough, metal, items: [] });
        list.items.push(b);
    }
    const bVCount = _unitBoxPos.length / 3;
    const bICount = _unitBoxIdx.length;
    buckets.forEach(bucket => {
        const items = bucket.items;
        if (items.length === 1) {
            const b = items[0];
            const mesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(b[6], bucket.rough, bucket.metal, bucket.em));
            mesh.position.set(b[0] * scale, b[1] * scale, b[2] * scale);
            mesh.scale.set(b[3] * scale, b[4] * scale, b[5] * scale);
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            group.add(mesh);
            return;
        }
        const totalV = items.length * bVCount;
        const totalI = items.length * bICount;
        const pos = new Float32Array(totalV * 3);
        const nrm = new Float32Array(totalV * 3);
        const uv = new Float32Array(totalV * 2);
        const colArr = new Float32Array(totalV * 3);
        const idx = totalV > 65535 ? new Uint32Array(totalI) : new Uint16Array(totalI);
        for (let k = 0; k < items.length; k++) {
            const b = items[k];
            const bx = b[0] * scale, by = b[1] * scale, bz = b[2] * scale;
            const sx = b[3] * scale, sy = b[4] * scale, sz = b[5] * scale;
            _voxelColTmp.set(b[6]);
            const cr = _voxelColTmp.r, cg = _voxelColTmp.g, cb = _voxelColTmp.b;
            const vOff = k * bVCount;
            const v3 = vOff * 3;
            const v2 = vOff * 2;
            for (let p = 0; p < bVCount; p++) {
                const p3 = p * 3, p2 = p * 2;
                pos[v3 + p3] = _unitBoxPos[p3] * sx + bx;
                pos[v3 + p3 + 1] = _unitBoxPos[p3 + 1] * sy + by;
                pos[v3 + p3 + 2] = _unitBoxPos[p3 + 2] * sz + bz;
                nrm[v3 + p3] = _unitBoxNrm[p3];
                nrm[v3 + p3 + 1] = _unitBoxNrm[p3 + 1];
                nrm[v3 + p3 + 2] = _unitBoxNrm[p3 + 2];
                uv[v2 + p2] = _unitBoxUv[p2];
                uv[v2 + p2 + 1] = _unitBoxUv[p2 + 1];
                colArr[v3 + p3] = cr;
                colArr[v3 + p3 + 1] = cg;
                colArr[v3 + p3 + 2] = cb;
            }
            const iOff = k * bICount;
            for (let p = 0; p < bICount; p++) idx[iOff + p] = _unitBoxIdx[p] + vOff;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
        geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        geo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, getVoxelVertexMat(bucket.rough, bucket.metal, bucket.em));
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        group.add(mesh);
    });
    return group;
}


// ============================================================================
// 3. 16x16 CRISP PIXEL-ART TEXTURES (NEAREST FILTER + WEATHERING)
// ============================================================================
function getProceduralFaceTexture(spec) {
    const fKey = `${spec.skinColor}|${spec.hairColor}|${spec.facialHair || ''}`;
    if (faceTexCache.has(fKey)) return faceTexCache.get(fKey);
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const ctx = c.getContext('2d');
    const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };

    // Base skin + subtle weathered forehead/jaw shading
    px(0, 0, 16, 16, spec.skinColor);
    px(0, 0, 16, 2, 'rgba(30, 18, 12, 0.12)');
    px(0, 14, 16, 2, 'rgba(30, 18, 12, 0.14)');
    px(0, 6, 1, 8, 'rgba(30, 18, 12, 0.08)');
    px(15, 6, 1, 8, 'rgba(30, 18, 12, 0.08)');

    // Subtle warm cheek/under-eye tone
    px(2, 9, 2, 1, 'rgba(135, 62, 52, 0.16)');
    px(12, 9, 2, 1, 'rgba(135, 62, 52, 0.16)');

    // Eyes (warm off-white sclera + dark pupils)
    px(3, 6, 3, 2, '#ded9ce');
    px(10, 6, 3, 2, '#ded9ce');
    px(4, 6, 2, 2, '#1d1b1a');
    px(10, 6, 2, 2, '#1d1b1a');
    px(4, 6, 1, 1, '#f0ece1');
    px(10, 6, 1, 1, '#f0ece1');

    // Facial hair / scar details
    if (spec.facialHair === 'mustache') {
        px(5, 11, 6, 1, spec.hairColor);
        px(4, 12, 1, 1, spec.hairColor);
        px(11, 12, 1, 1, spec.hairColor);
    } else if (spec.facialHair === 'stubble') {
        for (let x = 3; x <= 12; x += 2) {
            px(x, 12, 1, 1, 'rgba(30, 26, 24, 0.35)');
            px(x + 1, 13, 1, 1, 'rgba(30, 26, 24, 0.38)');
        }
    } else if (spec.facialHair === 'scar_stubble') {
        px(11, 8, 1, 1, '#783430');
        px(12, 9, 1, 1, '#662825');
        px(13, 10, 1, 2, '#783430');
        for (let x = 4; x <= 11; x += 2) px(x, 13, 1, 1, 'rgba(30, 26, 24, 0.35)');
    }

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    faceTexCache.set(fKey, tex);
    return tex;
}


function getProceduralTorsoTexture(primaryHex, secondaryHex, pattern) {
    const tKey = `${primaryHex}|${secondaryHex}|${pattern || ''}`;
    if (torsoTexCache.has(tKey)) return torsoTexCache.get(tKey);
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const ctx = c.getContext('2d');
    const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };

    px(0, 0, 16, 16, primaryHex);

    if (pattern === 'labcoat_blood') {
        px(6, 0, 4, 16, secondaryHex);
        px(6, 3, 4, 1, '#3e5466');
        px(6, 7, 4, 1, '#3e5466');
        px(6, 11, 4, 1, '#3e5466');
        px(5, 0, 1, 16, '#a8a397');
        px(10, 0, 1, 16, '#a8a397');
        px(2, 9, 2, 2, '#6e2321');
        px(3, 11, 1, 2, '#7d2a28');
        px(11, 6, 3, 2, '#69211f');
        px(12, 8, 1, 2, '#571c1b');
    } else if (pattern === 'tang_vest') {
        px(7, 0, 2, 16, '#381e12');
        for (let y = 2; y <= 13; y += 3) {
            px(5, y, 6, 1, '#a68241');
            px(7, y, 2, 1, '#c4a86c');
        }
        px(2, 4, 2, 2, '#6e3b25');
        px(12, 10, 2, 2, '#6e3b25');
    } else if (pattern === 'singlet_apron') {
        px(5, 0, 6, 3, '#bd8e6e');
        px(2, 7, 12, 9, '#bfb9ab');
        px(4, 7, 1, 9, secondaryHex);
        px(11, 7, 1, 9, secondaryHex);
        px(6, 10, 3, 2, '#785a32');
    } else if (pattern === 'butcher_apron') {
        px(2, 3, 12, 13, secondaryHex);
        px(4, 0, 2, 3, secondaryHex);
        px(10, 0, 2, 3, secondaryHex);
        px(4, 6, 3, 3, '#6b2523');
        px(9, 10, 4, 3, '#571d1b');
        px(6, 9, 2, 4, '#7d2e2b');
    } else if (pattern === 'floral_blouse') {
        const pts = [[2,2],[11,3],[6,5],[3,10],[12,9],[7,13]];
        pts.forEach(([fx, fy]) => {
            px(fx, fy, 3, 3, secondaryHex);
            px(fx + 1, fy + 1, 1, 1, '#d4cfc2');
            px(fx - 1, fy + 1, 1, 1, '#3d5943');
        });
    } else if (pattern === 'biker_vest') {
        px(5, 0, 6, 16, '#302f30');
        px(4, 0, 1, 16, '#5c5b59');
        px(11, 0, 1, 16, '#5c5b59');
        px(6, 3, 4, 1, '#a68b44');
        px(7, 4, 2, 1, '#a68b44');
    } else if (pattern === 'polo_stripes') {
        px(0, 3, 16, 2, secondaryHex);
        px(0, 8, 16, 2, '#c9c4b7');
        px(0, 13, 16, 2, secondaryHex);
        px(6, 0, 4, 3, '#cfc9bc');
    } else if (pattern === 'argyle_vest') {
        px(4, 2, 4, 4, secondaryHex);
        px(10, 2, 4, 4, '#ab9557');
        px(7, 7, 4, 4, secondaryHex);
        px(3, 11, 4, 4, '#ab9557');
        px(11, 11, 4, 4, secondaryHex);
    } else if (pattern === 'work_shirt') {
        px(6, 0, 4, 16, secondaryHex);
        px(2, 4, 3, 4, '#2d454d');
        px(11, 4, 3, 4, '#2d454d');
    } else if (pattern === 'suspenders') {
        px(3, 0, 2, 16, '#752b29');
        px(11, 0, 2, 16, '#752b29');
        px(3, 11, 2, 2, '#a88a45');
        px(11, 11, 2, 2, '#a88a45');
    } else if (pattern === 'boss_suit') {
        px(6, 0, 4, 8, secondaryHex);
        px(7, 2, 2, 1, '#b59448');
        px(6, 3, 4, 1, '#a3823b');
        px(5, 0, 1, 9, '#aba394');
        px(10, 0, 1, 9, '#aba394');
        px(5, 9, 1, 1, '#785026');
        px(10, 9, 1, 1, '#785026');
        px(5, 13, 1, 1, '#785026');
        px(10, 13, 1, 1, '#785026');
        px(11, 4, 3, 1, '#6e2835');
    } else if (pattern === 'open_tattoo_vest') {
        px(5, 0, 6, 16, secondaryHex);
        px(4, 0, 1, 16, '#4c6075');
        px(11, 0, 1, 16, '#4c6075');
        px(6, 3, 3, 2, '#284a45');
        px(7, 5, 3, 3, '#7d2f2c');
        px(5, 7, 3, 2, '#284a45');
        px(7, 11, 2, 1, '#9c6e50');
    } else if (pattern === 'windbreaker_80s') {
        px(0, 0, 16, 5, secondaryHex);
        px(0, 5, 16, 2, '#7d3a45');
        px(4, 7, 8, 2, '#a89352');
        px(7, 0, 2, 16, '#212020');
    } else if (pattern === 'pinstripe_jacket') {
        for (let x = 1; x < 16; x += 3) px(x, 0, 1, 16, '#3d444d');
        px(6, 0, 4, 10, secondaryHex);
        px(7, 3, 2, 1, '#a38641');
        px(11, 5, 2, 2, '#782b29');
    } else if (pattern === 'rice_apron') {
        px(6, 0, 4, 3, secondaryHex);
        px(1, 7, 14, 9, '#c7bd9f');
        px(3, 9, 10, 4, '#9e723b');
        px(4, 10, 8, 2, '#5c3c1e');
    } else if (pattern === 'barber_smock') {
        px(6, 0, 4, 3, secondaryHex);
        px(7, 3, 1, 13, '#ada89d');
        px(9, 4, 1, 1, '#5d6166');
        px(9, 8, 1, 1, '#5d6166');
        px(9, 12, 1, 1, '#5d6166');
        px(2, 4, 3, 4, '#bdb8ac');
        px(3, 3, 2, 1, '#85312e');
    } else if (pattern === 'plastic_apron') {
        px(2, 3, 12, 13, secondaryHex);
        px(4, 0, 2, 3, secondaryHex);
        px(10, 0, 2, 3, secondaryHex);
        px(3, 6, 10, 1, '#a8676e');
        px(4, 10, 8, 4, '#6e2630');
    } else if (pattern === 'school_uniform') {
        px(0, 0, 16, 4, '#d4d0c5');
        px(6, 2, 4, 4, '#85302d');
        px(7, 6, 2, 3, '#943a37');
        px(11, 6, 3, 3, '#b59a4a');
    }

    // Authentic 1980s Kowloon weathering: subtle fabric weave dithering & damp hem grime
    for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
            if ((x + y) % 2 === 0 && (x * 7 + y * 13) % 5 === 0) {
                px(x, y, 1, 1, 'rgba(18, 16, 14, 0.08)');
            } else if ((x * 5 + y * 11) % 9 === 0) {
                px(x, y, 1, 1, 'rgba(230, 222, 205, 0.05)');
            }
        }
    }
    px(0, 14, 16, 2, 'rgba(20, 16, 12, 0.16)');
    px(0, 0, 16, 1, 'rgba(20, 16, 12, 0.12)');

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    torsoTexCache.set(tKey, tex);
    return tex;
}


// ============================================================================
// 4. VOXEL PROP BUILDERS (HAND TOOLS, STOOL, UMBRELLA, CARGO, GOODS BIKE)
// ============================================================================
function createHandProp(type) {
    if (!type || type === 'none') return new THREE.Group();
    const v = 0.028;
    switch (type) {
        case 'forceps':
            return buildVoxelCluster([
                [0, 0, 1, 1, 1, 5, 0x9fa6ad, 0, 0.4, 0.65],
                [-0.6, 0, 4.5, 0.7, 0.7, 3, 0xb8bec4, 0, 0.35, 0.7],
                [0.6, 0, 4.5, 0.7, 0.7, 3, 0xb8bec4, 0, 0.35, 0.7]
            ], v);
        case 'dental_mirror':
            return buildVoxelCluster([
                [0, 0, 2, 0.7, 0.7, 6, 0xa8aeb5, 0, 0.4, 0.65],
                [0, 0.6, 5.2, 2.0, 0.6, 2.0, 0xcfd6db, 0, 0.25, 0.8]
            ], v);
        case 'mortar':
            return buildVoxelCluster([
                [0, 0, 1.5, 4.2, 2.8, 4.2, 0x8f713a, 0, 0.5, 0.45],
                [0, 1.2, 1.5, 3.0, 1.0, 3.0, 0x3b2c1a]
            ], v);
        case 'pestle':
            return buildVoxelCluster([
                [0, 0, 1.5, 1.2, 5.2, 1.2, 0x997942, 0, 0.5, 0.45],
                [0, -2.6, 1.5, 1.8, 1.4, 1.8, 0x7d6131]
            ], v);
        case 'bamboo_strainer':
            return buildVoxelCluster([
                [0, 0, 3.5, 1.0, 1.0, 8.5, 0x8f7044],
                [0, -0.8, 8.2, 3.6, 2.6, 3.6, 0xa88a58],
                [0, -0.2, 8.2, 2.8, 1.6, 2.8, 0x69512e]
            ], v);
        case 'soup_ladle':
            return buildVoxelCluster([
                [0, 0, 3.2, 0.9, 0.9, 7.5, 0x8c9299, 0, 0.45, 0.6],
                [0, -0.6, 7.2, 2.6, 1.4, 2.6, 0x9ea4ab, 0, 0.4, 0.65]
            ], v);
        case 'meat_cleaver':
            return buildVoxelCluster([
                [0, 0, 1.0, 1.1, 1.1, 3.2, 0x633c22],
                [0, -0.8, 5.2, 0.6, 3.6, 6.2, 0x9ea5ad, 0, 0.4, 0.7],
                [0, -2.5, 5.2, 0.5, 0.6, 6.2, 0xc7cdd4, 0, 0.3, 0.8]
            ], v);
        case 'roast_duck':
            return buildVoxelCluster([
                [0, 1.6, 1.5, 0.6, 2.2, 0.6, 0x9aa1a8],
                [0, -1.2, 1.5, 3.6, 4.4, 2.6, 0x7d3b1d],
                [0, -3.5, 1.5, 1.6, 1.8, 1.4, 0x632b12]
            ], v);
        case 'tea_kettle':
            return buildVoxelCluster([
                [0, -1.8, 1.8, 4.2, 4.4, 4.2, 0x9e7d47, 0, 0.45, 0.55],
                [0, 0.6, 1.8, 3.4, 0.8, 1.0, 0x262626],
                [0, -1.6, 4.5, 1.0, 1.2, 2.4, 0x9e7d47]
            ], v);
        case 'order_pad':
            return buildVoxelCluster([
                [0, 0.5, 1.8, 3.2, 4.2, 0.6, 0xcfc9b8],
                [0, 2.4, 1.8, 1.6, 0.6, 0.9, 0x454a52]
            ], v);
        case 'steel_pipe':
            return buildVoxelCluster([
                [0, 1.5, 1.5, 1.1, 14.0, 1.1, 0x6a727a, 0, 0.48, 0.65],
                [0, -4.5, 1.5, 1.3, 3.2, 1.3, 0x2e2d2b]
            ], v);
        case 'cigarette_hand':
            return buildVoxelCluster([
                [0, 0.2, 1.8, 0.5, 0.5, 2.4, 0xd4cfc2],
                [0, 0.2, 3.1, 0.55, 0.55, 0.5, 0xc7422c, 0x992814]
            ], v);
        case 'dimsum_bamboo':
            return buildVoxelCluster([
                [0, 0.8, 2.2, 4.8, 2.2, 4.8, 0xa88a5a],
                [0, 3.1, 2.2, 4.8, 2.2, 4.8, 0x9c7d4d],
                [0, 4.5, 2.2, 5.0, 0.9, 5.0, 0xb39666]
            ], v);
        case 'canvas_satchel':
            return buildVoxelCluster([
                [0, -1.8, 1.5, 4.6, 3.8, 1.8, 0x5c6148],
                [0, -0.5, 2.3, 4.6, 1.6, 0.5, 0x4b4f3a]
            ], v);
        case 'tailor_shears':
            return buildVoxelCluster([
                [0, 0, 1.0, 1.8, 1.0, 2.2, 0x2a2c30],
                [-0.4, 0, 4.2, 0.6, 0.8, 5.2, 0xa8afb8, 0, 0.35, 0.75],
                [0.4, 0, 4.2, 0.6, 0.8, 5.2, 0x8f969e, 0, 0.35, 0.75]
            ], v);
        case 'fabric_roll':
            return buildVoxelCluster([
                [0, 0.2, 2.0, 7.6, 2.4, 2.4, 0x3b4d63],
                [0, 0.2, 2.0, 8.0, 1.2, 1.2, 0x8c7550]
            ], v);
        case 'soldering_iron':
            return buildVoxelCluster([
                [0, 0, 1.5, 1.2, 1.2, 4.2, 0x873b32],
                [0, 0, 5.0, 0.7, 0.7, 3.8, 0x9fa6ad, 0, 0.4, 0.7],
                [0, 0, 7.1, 0.5, 0.5, 0.8, 0xc76932, 0x8c3b14]
            ], v);
        case 'wire_pliers':
            return buildVoxelCluster([
                [-0.6, 0, 0.8, 0.8, 0.8, 3.2, 0x8c3a32],
                [0.6, 0, 0.8, 0.8, 0.8, 3.2, 0x8c3a32],
                [0, 0, 3.5, 1.6, 0.9, 2.6, 0x6f757d, 0, 0.45, 0.65]
            ], v);
        case 'bird_cage':
            return buildVoxelCluster([
                [0, 2.6, 1.8, 0.7, 2.0, 0.7, 0x8f7447],
                [0, -1.6, 1.8, 5.0, 1.0, 5.0, 0x7d6138],
                [0, 1.8, 1.8, 4.6, 0.8, 4.6, 0x8f7447],
                [-2.1, 0.1, -0.3, 0.5, 3.4, 0.5, 0xa88c5d],
                [2.1, 0.1, -0.3, 0.5, 3.4, 0.5, 0xa88c5d],
                [-2.1, 0.1, 3.9, 0.5, 3.4, 0.5, 0xa88c5d],
                [2.1, 0.1, 3.9, 0.5, 3.4, 0.5, 0xa88c5d],
                [0, -0.4, 1.8, 1.4, 1.4, 1.6, 0xc7a74a] // tiny songbird
            ], v);
        case 'beer_bottle':
            return buildVoxelCluster([
                [0, 0.4, 1.4, 1.8, 4.2, 1.8, 0x2e5938, 0, 0.3, 0.1],
                [0, 3.2, 1.4, 0.9, 2.2, 0.9, 0x2e5938, 0, 0.3, 0.1],
                [0, 0.6, 2.35, 1.4, 1.6, 0.2, 0xc9b98c]
            ], v);
        case 'walkie_talkie':
            return buildVoxelCluster([
                [0, 1.2, 1.5, 2.2, 5.0, 1.8, 0x242629],
                [0.7, 5.2, 1.5, 0.4, 3.8, 0.4, 0x45494f],
                [0, 2.2, 2.45, 1.5, 1.4, 0.2, 0x3b4047]
            ], v);
        case 'brass_knuckles':
            return buildVoxelCluster([
                [0, 0, 1.4, 3.2, 1.5, 1.2, 0xa88c42, 0, 0.38, 0.75]
            ], v);
        case 'watermelon_knife':
            return buildVoxelCluster([
                [0, 0, 1.0, 1.0, 1.0, 3.0, 0x8f8878],
                [0, -0.3, 6.2, 0.5, 1.8, 8.6, 0xadb4bd, 0, 0.35, 0.75],
                [0, -0.3, 4.2, 0.8, 2.0, 3.5, 0xb8b09c] // newspaper wrap
            ], v);
        case 'bike_chain':
            return buildVoxelCluster([
                [0, -1.5, 1.8, 1.2, 4.5, 1.2, 0x4d535c, 0, 0.5, 0.65],
                [0.6, -4.8, 1.8, 1.2, 3.8, 1.2, 0x626873, 0, 0.5, 0.65]
            ], v);
        case 'spray_can':
            return buildVoxelCluster([
                [0, 0.6, 1.5, 1.9, 4.0, 1.9, 0x7d3632],
                [0, 2.9, 1.5, 1.0, 0.8, 1.0, 0xcfc9bc]
            ], v);
        case 'debt_ledger':
            return buildVoxelCluster([
                [0, 0.6, 1.8, 3.6, 4.6, 1.0, 0x6e2727],
                [0, 0.6, 2.35, 2.0, 2.8, 0.2, 0xc7beaa]
            ], v);
        case 'wooden_club':
            return buildVoxelCluster([
                [0, 2.8, 1.4, 1.3, 12.0, 1.3, 0x694528],
                [0, 7.2, 1.4, 1.8, 3.4, 1.8, 0x57371e]
            ], v);
        case 'rice_scoop':
            return buildVoxelCluster([
                [0, 0, 1.2, 1.0, 1.0, 2.8, 0x6e4a2c],
                [0, -0.4, 4.4, 3.2, 2.0, 4.2, 0x9aa1a8, 0, 0.45, 0.6],
                [0, 0.4, 4.4, 2.6, 1.0, 3.4, 0xd9d4c5] // jasmine rice
            ], v);
        case 'wooden_abacus':
            return buildVoxelCluster([
                [0, 0.5, 1.8, 5.2, 3.2, 0.9, 0x5c381f],
                [0, 0.5, 1.8, 4.2, 2.2, 0.5, 0x9e7d47]
            ], v);
        case 'barber_comb':
            return buildVoxelCluster([
                [0, 0.4, 2.6, 0.5, 1.2, 5.2, 0x7d2e2b]
            ], v);
        case 'candy_jar':
            return buildVoxelCluster([
                [0, -0.8, 2.0, 3.6, 4.2, 3.6, 0xb8c7c4, 0, 0.25, 0.1],
                [0, 1.5, 2.0, 2.8, 0.9, 2.8, 0x7d322e],
                [0, -1.2, 2.0, 2.6, 2.2, 2.6, 0xa86b42]
            ], v);
        case 'lollipop_bundle':
            return buildVoxelCluster([
                [0, 1.2, 1.5, 0.6, 4.2, 0.6, 0xc7beaa],
                [-0.8, 3.6, 1.5, 1.4, 1.4, 0.8, 0x9c4545],
                [0.8, 3.8, 1.5, 1.4, 1.4, 0.8, 0xb59548]
            ], v);
        case 'red_plastic_basin':
            return buildVoxelCluster([
                [0, -0.5, 2.8, 6.2, 2.4, 6.2, 0x8f3330],
                [0, 0.3, 2.8, 5.0, 1.2, 5.0, 0x732624]
            ], v);
        case 'incense_bundle':
            return buildVoxelCluster([
                [0, 2.0, 1.5, 1.2, 7.5, 1.2, 0x997942],
                [0, 5.9, 1.5, 1.2, 0.8, 1.2, 0xc94d2c, 0x9c2f14]
            ], v);
        case 'joss_gold_ingot':
            return buildVoxelCluster([
                [0, 0.4, 1.8, 4.2, 2.0, 2.4, 0xb89644],
                [0, 1.2, 1.8, 2.0, 1.2, 1.8, 0xa68232]
            ], v);
        case 'pipe_wrench':
            return buildVoxelCluster([
                [0, 1.8, 1.5, 1.1, 9.0, 1.1, 0x82362e],
                [0, 6.4, 2.0, 2.6, 2.2, 2.2, 0x5e656e, 0, 0.45, 0.65]
            ], v);
        case 'metal_bucket':
            return buildVoxelCluster([
                [0, -3.2, 1.6, 4.8, 5.0, 4.8, 0x828991, 0, 0.5, 0.55],
                [0, -0.5, 1.6, 4.6, 0.5, 0.5, 0x52575e],
                [0, -1.6, 1.6, 4.0, 0.8, 4.0, 0x4a6b78]
            ], v);
        case 'claypot_stew':
            return buildVoxelCluster([
                [0, -0.8, 2.2, 4.8, 3.2, 4.8, 0x6e422b],
                [0, 0.9, 2.2, 4.0, 0.8, 4.0, 0x4d2d1d]
            ], v);
        case 'paper_plane':
            return buildVoxelCluster([
                [0, 0.4, 2.4, 4.4, 0.4, 3.6, 0xd4cfc2],
                [0, 0.4, 4.4, 2.0, 0.4, 2.0, 0xc7c1b4],
                [0, 0.0, 2.4, 0.5, 1.2, 3.8, 0xb8b2a4]
            ], v);
        case 'pinwheel_toy':
            return buildVoxelCluster([
                [0, 2.2, 1.4, 0.5, 6.5, 0.5, 0x9e8255],
                [-1.3, 5.2, 1.8, 2.0, 1.4, 0.4, 0x9e4343],
                [1.3, 5.2, 1.8, 2.0, 1.4, 0.4, 0x456e85],
                [0, 6.4, 1.8, 1.4, 2.0, 0.4, 0xb59546],
                [0, 4.0, 1.8, 1.4, 2.0, 0.4, 0x4a7357]
            ], v);
        default:
            return new THREE.Group();
    }
}


function createKowloonRedStool() {
    const v = 0.04;
    const g = buildVoxelCluster([
        // Weathered Hong Kong plastic stool top
        [0, 11.2, 0, 7.6, 1.1, 7.6, 0x8f332e],
        [0, 11.3, 0, 1.6, 1.2, 1.6, 0x261211], // center finger hole
        // 4 splayed-style stepped legs + bracing
        [-2.8, 5.5, -2.8, 1.1, 11.0, 1.1, 0x7a2a26],
        [2.8, 5.5, -2.8, 1.1, 11.0, 1.1, 0x7a2a26],
        [-2.8, 5.5, 2.8, 1.1, 11.0, 1.1, 0x7a2a26],
        [2.8, 5.5, 2.8, 1.1, 11.0, 1.1, 0x7a2a26],
        [0, 3.8, -2.8, 5.4, 0.8, 0.8, 0x6e2420],
        [0, 3.8, 2.8, 5.4, 0.8, 0.8, 0x6e2420],
        [-2.8, 3.8, 0, 0.8, 0.8, 5.4, 0x6e2420],
        [2.8, 3.8, 0, 0.8, 0.8, 5.4, 0x6e2420]
    ], v);
    g.visible = false;
    return g;
}


function createKowloonVoxelUmbrella(accentHex = 0x3b4d5e) {
    const g = new THREE.Group();
    const v = 0.032;
    const blocks = [
        // Curved wooden J-handle & steel shaft pointing straight up (+Y)
        [0, -1.5, 0, 1.0, 3.0, 1.0, 0x5c3c24],
        [0, -2.8, 1.1, 1.0, 1.0, 2.2, 0x5c3c24],
        [0, 11.0, 0, 0.7, 23.0, 0.7, 0x7a8087, 0, 0.45, 0.65],
        [0, 23.5, 0, 0.5, 3.0, 0.5, 0x61666b],
        // Stepped octagonal voxel dome canopy (weathered 1980s cloth)
        [0, 22.0, 0, 7.0, 1.2, 7.0, accentHex],
        [0, 20.9, 0, 14.0, 1.3, 14.0, accentHex],
        [0, 19.7, 0, 20.0, 1.3, 16.0, accentHex],
        [0, 19.7, 0, 16.0, 1.3, 20.0, accentHex],
        [0, 18.5, 0, 24.0, 1.2, 18.0, 0x2c343d],
        [0, 18.5, 0, 18.0, 1.2, 24.0, 0x2c343d],
        // Internal stretcher ribs
        [0, 19.0, 0, 16.0, 0.4, 0.4, 0x454a52],
        [0, 19.0, 0, 0.4, 0.4, 16.0, 0x454a52]
    ];
    g.add(buildVoxelCluster(blocks, v));

    // 8 animated canopy drip droplets
    const drips = [];
    const dripMat = getVoxelMat(0x88b8cc, 0.2, 0.1, 0x224455, 0.78);
    const rimPts = [
        [0.36, 0.58, 0.0], [-0.36, 0.58, 0.0], [0.0, 0.58, 0.36], [0.0, 0.58, -0.36],
        [0.26, 0.58, 0.26], [-0.26, 0.58, 0.26], [0.26, 0.58, -0.26], [-0.26, 0.58, -0.26]
    ];
    rimPts.forEach(([dx, dy, dz], i) => {
        const d = new THREE.Mesh(unitBoxGeo, dripMat);
        d.scale.set(0.015, 0.045, 0.015);
        d.position.set(dx, dy, dz);
        d.userData = { baseX: dx, baseY: dy, baseZ: dz, phase: i * 0.78 };
        g.add(d);
        drips.push(d);
    });
    g.userData.drips = drips;
    g.visible = false;
    return g;
}


function createHeavyCarryCargoProp(type) {
    const v = 0.032;
    let meshGroup;
    let propHeight = 0.24;

    if (type === 'kerosene_tins') {
        propHeight = 0.29;
        meshGroup = buildVoxelCluster([
            [0, 0.4, 0, 12.6, 0.9, 7.6, 0x6b5033],
            [-3.0, 4.8, 0, 5.2, 8.0, 5.4, 0x8e959c, 0, 0.45, 0.6],
            [3.0, 4.8, 0, 5.2, 8.0, 5.4, 0x828990, 0, 0.45, 0.6],
            [-3.0, 9.0, 0, 1.8, 0.8, 1.8, 0x8a342e],
            [3.0, 9.0, 0, 1.8, 0.8, 1.8, 0x8a342e]
        ], v);
    } else if (type === 'dimsum_stack') {
        propHeight = 0.26;
        meshGroup = buildVoxelCluster([
            [0, 1.2, 0, 8.6, 2.4, 8.6, 0xa88a5a],
            [0, 3.8, 0, 8.6, 2.4, 8.6, 0x9c7d4d],
            [0, 6.4, 0, 8.6, 2.4, 8.6, 0xa88a5a],
            [0, 7.9, 0, 9.0, 0.9, 9.0, 0xb59868]
        ], v);
    } else if (type === 'herb_carton') {
        propHeight = 0.25;
        meshGroup = buildVoxelCluster([
            [0, 3.8, 0, 11.4, 7.6, 8.0, 0x8c6d4a],
            [0, 3.8, 0, 11.6, 0.7, 8.2, 0xc7beaa], // twine
            [0, 3.8, 0, 0.7, 7.8, 8.2, 0xc7beaa],
            [0, 4.2, 4.05, 4.6, 3.2, 0.2, 0xb8ad97]
        ], v);
    } else if (type === 'fabric_bales') {
        propHeight = 0.24;
        meshGroup = buildVoxelCluster([
            [0, 1.8, -1.8, 12.2, 3.6, 3.6, 0x3b4d63],
            [0, 1.8, 1.8, 12.2, 3.6, 3.6, 0x5c3638],
            [0, 5.4, 0, 12.2, 3.6, 4.0, 0x45594c],
            [-3.2, 3.6, 0, 0.7, 7.4, 7.6, 0xb5aa92],
            [3.2, 3.6, 0, 0.7, 7.4, 7.6, 0xb5aa92]
        ], v);
    } else if (type === 'crt_tv') {
        propHeight = 0.30;
        meshGroup = buildVoxelCluster([
            [0, 4.6, 0, 11.6, 9.2, 8.4, 0x36383b],
            [-1.1, 4.8, 4.25, 7.8, 6.4, 0.3, 0x222c30, 0x0d1a1f, 0.25, 0.15],
            [4.2, 5.8, 4.25, 1.4, 1.4, 0.4, 0x7d8287],
            [4.2, 3.6, 4.25, 1.4, 1.4, 0.4, 0x595e63]
        ], v);
    } else {
        // Default: Weathered Red Plastic Wet-Market Crate
        propHeight = 0.25;
        meshGroup = buildVoxelCluster([
            [0, 0.6, 0, 12.0, 1.2, 8.4, 0x87322e],
            [0, 3.8, -3.8, 12.0, 6.0, 0.8, 0x943834],
            [0, 3.8, 3.8, 12.0, 6.0, 0.8, 0x943834],
            [-5.6, 3.8, 0, 0.8, 6.0, 8.4, 0x7d2d29],
            [5.6, 3.8, 0, 0.8, 6.0, 8.4, 0x7d2d29],
            // Contents: bottles & brown paper parcels
            [-2.8, 4.2, -1.0, 2.2, 5.2, 2.2, 0x335c3e],
            [0.2, 4.2, -1.0, 2.2, 5.2, 2.2, 0x335c3e],
            [2.8, 3.6, 1.0, 4.2, 3.8, 3.6, 0x9c8260]
        ], v);
    }

    meshGroup.userData.propHeight = propHeight;
    meshGroup.userData.cargoType = type;
    return meshGroup;
}


function createKowloonGoodsBicycle(cargoType = 'kerosene_tins') {
    const bike = new THREE.Group();
    const v = 0.036;

    // Heavy-duty black 28" Phoenix double-top-tube frame + handlebars + seat + rear rack
    bike.add(buildVoxelCluster([
        // Double top tube & down tube
        [0, 19.5, 1.5, 1.1, 1.1, 14.5, 0x1e2022, 0, 0.5, 0.5],
        [0, 17.5, 1.5, 1.0, 1.0, 14.5, 0x1e2022, 0, 0.5, 0.5],
        [0, 13.0, 2.5, 1.1, 1.2, 13.0, 0x26282b],
        // Seat tube & saddle
        [0, 15.5, -5.0, 1.1, 13.0, 1.1, 0x1e2022],
        [0, 22.8, -5.6, 3.6, 1.6, 5.2, 0x452d1c],
        // Front fork & stem + handlebars
        [0, 15.0, 9.2, 1.2, 15.0, 1.2, 0x1e2022],
        [0, 23.0, 9.2, 1.1, 3.2, 1.1, 0x8f969e, 0, 0.35, 0.7],
        [0, 24.4, 8.4, 13.0, 1.1, 1.1, 0x8f969e, 0, 0.35, 0.7],
        [-6.4, 24.4, 7.4, 1.3, 1.3, 2.6, 0x242424],
        [6.4, 24.4, 7.4, 1.3, 1.3, 2.6, 0x242424],
        // Rear heavy steel cargo rack
        [0, 18.8, -12.8, 7.8, 1.0, 11.5, 0x3b4047, 0, 0.5, 0.6],
        [-3.4, 13.8, -14.2, 0.8, 10.0, 0.8, 0x3b4047],
        [3.4, 13.8, -14.2, 0.8, 10.0, 0.8, 0x3b4047]
    ], v));

    function makeSpokedWheel() {
        const w = new THREE.Group();
        const r = 8.4;
        const blocks = [];
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            blocks.push([0, Math.sin(a) * r, Math.cos(a) * r, 1.4, 2.1, 2.1, 0x191a1c]);
            blocks.push([0, Math.sin(a) * (r - 1.2), Math.cos(a) * (r - 1.2), 1.0, 1.2, 1.2, 0x8c9299, 0, 0.4, 0.65]);
        }
        // Cross spokes
        blocks.push([0, 0, 0, 0.6, 14.5, 0.6, 0x7d838a]);
        blocks.push([0, 0, 0, 0.6, 0.6, 14.5, 0x7d838a]);
        blocks.push([0, 0, 0, 2.2, 2.0, 2.0, 0x45494f]);
        w.add(buildVoxelCluster(blocks, v));
        return w;
    }

    const frontWheel = makeSpokedWheel();
    frontWheel.position.set(0, 8.8 * v, 10.6 * v);
    bike.add(frontWheel);

    const rearWheel = makeSpokedWheel();
    rearWheel.position.set(0, 8.8 * v, -12.6 * v);
    bike.add(rearWheel);

    const crank = new THREE.Group();
    crank.position.set(0, 9.2 * v, -3.2 * v);
    crank.add(buildVoxelCluster([
        [0, 0, 0, 3.0, 2.4, 2.4, 0x7d838a],
        [2.4, 2.4, 0, 0.7, 4.2, 0.7, 0x8c9299],
        [3.6, 4.2, 0, 2.2, 0.8, 1.8, 0x222326],
        [-2.4, -2.4, 0, 0.7, 4.2, 0.7, 0x8c9299],
        [-3.6, -4.2, 0, 2.2, 0.8, 1.8, 0x222326]
    ], v));
    bike.add(crank);

    // Mounted rear cargo load
    const cargo = createHeavyCarryCargoProp(cargoType);
    cargo.position.set(0, 19.4 * v, -12.8 * v);
    cargo.scale.setScalar(1.08);
    bike.add(cargo);

    bike.userData = { frontWheel, rearWheel, crank };
    bike.visible = false;
    return bike;
}

function acquireCarryProp(type) {
    const bucket = carryPropPool[type];
    if (bucket && bucket.length) {
        const p = bucket.pop();
        p.visible = true;
        p.position.set(0, 0, 0);
        p.rotation.set(0, 0, 0);
        return p;
    }
    const prop = createHeavyCarryCargoProp(type);
    prop.userData._carryType = type;
    return prop;
}

function releaseCarryTier(tierPivot) {
    if (!tierPivot) return;
    while (tierPivot.children.length > 0) {
        const prop = tierPivot.children[tierPivot.children.length - 1];
        tierPivot.remove(prop);
        const type = prop.userData && prop.userData._carryType;
        if (type) {
            const bucket = carryPropPool[type] || (carryPropPool[type] = []);
            if (bucket.length < 5) {
                prop.visible = false;
                bucket.push(prop);
                continue;
            }
        }
        prop.traverse(obj => {
            if (obj.isMesh && obj.geometry && obj.geometry !== unitBoxGeo && !(obj.geometry.userData && obj.geometry.userData.voxelSharedGeo)) {
                obj.geometry.dispose();
            }
        });
    }
    if (tierPivot.parent) tierPivot.parent.remove(tierPivot);
    if (carryPivotPool.length < 8) {
        tierPivot.position.set(0, 0, 0);
        tierPivot.rotation.set(0, 0, 0);
        carryPivotPool.push(tierPivot);
    }
}


// ============================================================================
// 6. VOXEL CHARACTER BUILDER (32 RIGGED AVATARS)
// ============================================================================
function studioBuildCharacter(spec, opts) {
    const headOnly = !!(opts && opts.headOnly);
    const root = new THREE.Group();
    const b = spec.build || { width: 1.0, height: 1.0, belly: 0.0 };
    const wScale = b.width || 1.0;
    const hScale = b.height || 1.0;
    const isChild = !!b.isChild;

    const jointHelpers = [];
    function addJointMarker() {}

    // Core hierarchy
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.86 * hScale, 0);
    root.add(pelvis);

    const spine = new THREE.Group();
    spine.position.set(0, 0.08 * hScale, 0);
    pelvis.add(spine);

    const torsoW = 0.34 * wScale;
    const torsoH = 0.44 * hScale;
    const torsoD = (0.20 + (b.belly || 0) * 0.14);
    if (!headOnly) {
        // Pelvis voxel block
        const pv = 0.032;
        pelvis.add(buildVoxelCluster([
            [0, 0, 0, 8.6 * wScale, 3.6, 5.2, spec.pantsColor]
        ], pv));

        // Torso box with cached 16x16 weathered texture & shared unitBoxGeo
        const sideShirtMat = getVoxelMat(spec.shirtColor, 0.86);
        const frontTorsoMat = getTorsoMatCached(spec.shirtColor, spec.underShirtColor, spec.torsoPattern);
        const torsoMesh = new THREE.Mesh(
            unitBoxGeo,
            [sideShirtMat, sideShirtMat, sideShirtMat, sideShirtMat, frontTorsoMat, sideShirtMat]
        );
        torsoMesh.scale.set(torsoW, torsoH, torsoD);
        torsoMesh.position.set(0, torsoH * 0.5, 0);
        torsoMesh.castShadow = false;
        torsoMesh.receiveShadow = true;
        spine.add(torsoMesh);

        // Belly tier for heavy-set characters
        if ((b.belly || 0) > 0.09) {
            const bellyBox = new THREE.Mesh(unitBoxGeo, sideShirtMat);
            bellyBox.scale.set(torsoW * 0.86, torsoH * 0.46, 0.06 + b.belly * 0.14);
            bellyBox.position.set(0, torsoH * 0.30, torsoD * 0.5);
            bellyBox.castShadow = false;
            bellyBox.receiveShadow = true;
            spine.add(bellyBox);
        }

        // Shoulder sweat towel
        if (b.towel) {
            spine.add(buildVoxelCluster([
                [-3.2, 12.2, 2.2, 2.2, 5.5, 1.2, 0xb8b2a2],
                [3.2, 12.2, 2.2, 2.2, 5.5, 1.2, 0xb8b2a2],
                [0, 14.5, -1.5, 8.2, 1.6, 2.8, 0xb8b2a2]
            ], 0.028 * hScale));
        }

        // Tool belt for Hardware / Electrician
        if (b.toolBelt) {
            spine.add(buildVoxelCluster([
                [0, 1.2, 0, 11.2 * wScale, 1.6, 6.8, 0x452d1c],
                [-4.8 * wScale, 0.8, 1.8, 2.2, 2.6, 2.0, 0x5c3c24],
                [4.8 * wScale, 0.8, 1.8, 2.2, 2.6, 2.0, 0x5c3c24]
            ], 0.032));
        }
    }

    // Neck & Head
    const neck = new THREE.Group();
    neck.position.set(0, torsoH, 0);
    spine.add(neck);

    const head = new THREE.Group();
    head.position.set(0, 0.05 * hScale, 0);
    neck.add(head);

    const headScale = isChild ? 1.18 : 1.0;
    const hv = 0.032 * headScale;
    const skinMat = getVoxelMat(spec.skinColor, 0.82);
    const faceMat = getFaceMatCached(spec);
    const headBox = new THREE.Mesh(
        unitBoxGeo,
        [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]
    );
    headBox.scale.set(7.2 * hv, 7.4 * hv, 6.8 * hv);
    headBox.position.set(0, 3.7 * hv, 0);
    headBox.castShadow = false;
    headBox.receiveShadow = true;
    head.add(headBox);

    // Stepped voxel nose & ears
    head.add(buildVoxelCluster([
        [0, 3.4, 3.6, 1.2, 1.4, 0.9, spec.skinColor],
        [-3.9, 3.6, 0, 0.8, 1.8, 1.2, spec.skinColor],
        [3.9, 3.6, 0, 0.8, 1.8, 1.2, spec.skinColor]
    ], hv));

    // Animated eyelids, eyebrows, mouth, and sweat droplets
    const lEyelid = new THREE.Mesh(unitBoxGeo, skinMat);
    lEyelid.scale.set(1.5 * hv, 0.9 * hv, 0.3 * hv);
    lEyelid.position.set(-1.6 * hv, 4.7 * hv, 3.46 * hv);
    lEyelid.visible = false;
    head.add(lEyelid);

    const rEyelid = lEyelid.clone();
    rEyelid.position.x = 1.6 * hv;
    head.add(rEyelid);

    const browMat = getVoxelMat(spec.hairColor, 0.88);
    const lBrow = new THREE.Mesh(unitBoxGeo, browMat);
    lBrow.scale.set(1.7 * hv, 0.55 * hv, 0.4 * hv);
    lBrow.position.set(-1.6 * hv, 5.4 * hv, 3.48 * hv);
    head.add(lBrow);

    const rBrow = lBrow.clone();
    rBrow.position.x = 1.6 * hv;
    head.add(rBrow);

    const mouth = new THREE.Mesh(unitBoxGeo, getVoxelMat(0x522522, 0.85));
    mouth.scale.set(1.8 * hv, 0.48 * hv, 0.3 * hv);
    mouth.position.set(0, 1.7 * hv, 3.46 * hv);
    head.add(mouth);

    // 3D Sweat Droplets (shown when overloaded carrying 4–5 items)
    const sweatDrops = [];
    const sweatMat = getVoxelMat(0x9bc7d9, 0.2, 0.1, 0x204050, 0.85);
    for (let i = 0; i < 4; i++) {
        const sd = new THREE.Mesh(unitBoxGeo, sweatMat);
        sd.scale.set(0.018, 0.028, 0.018);
        sd.visible = false;
        head.add(sd);
        sweatDrops.push(sd);
    }

    // Hair Styles (Stepped Voxel Clusters)
    const hc = spec.hairColor;
    if (spec.hairStyle === 'receding') {
        head.add(buildVoxelCluster([
            [0, 7.6, -0.8, 7.4, 1.4, 5.4, hc],
            [-3.7, 5.8, -0.6, 1.0, 3.6, 5.8, hc],
            [3.7, 5.8, -0.6, 1.0, 3.6, 5.8, hc],
            [0, 5.2, -3.6, 7.4, 4.6, 1.0, hc]
        ], hv));
    } else if (spec.hairStyle === 'bald_crown') {
        head.add(buildVoxelCluster([
            [-3.7, 5.0, -0.8, 0.9, 2.4, 5.4, hc],
            [3.7, 5.0, -0.8, 0.9, 2.4, 5.4, hc],
            [0, 4.6, -3.6, 7.4, 3.4, 1.0, hc]
        ], hv));
    } else if (spec.hairStyle === 'buzz') {
        head.add(buildVoxelCluster([
            [0, 7.6, 0, 7.4, 1.1, 7.0, hc],
            [0, 5.6, -3.5, 7.4, 3.8, 0.9, hc]
        ], hv));
    } else if (spec.hairStyle === 'perm_80s') {
        head.add(buildVoxelCluster([
            [0, 7.8, -0.2, 8.8, 2.4, 8.2, hc],
            [-4.4, 5.4, -0.4, 2.0, 4.8, 7.4, hc],
            [4.4, 5.4, -0.4, 2.0, 4.8, 7.4, hc],
            [0, 4.8, -3.9, 8.8, 5.6, 1.6, hc]
        ], hv));
    } else if (spec.hairStyle === 'pompadour') {
        head.add(buildVoxelCluster([
            [0, 8.0, 0.6, 6.8, 2.4, 8.0, hc],
            [0, 8.8, 2.6, 5.4, 1.6, 3.4, hc],
            [-3.7, 5.8, -0.4, 0.9, 3.6, 6.2, hc],
            [3.7, 5.8, -0.4, 0.9, 3.6, 6.2, hc],
            [0, 5.2, -3.6, 7.4, 4.8, 1.0, hc]
        ], hv));
    } else if (spec.hairStyle === 'headband_messy' || spec.hairStyle === 'bandana_red') {
        const bandCol = spec.hairStyle === 'bandana_red' ? 0x7d2926 : 0xb8b09c;
        head.add(buildVoxelCluster([
            [0, 7.8, 0, 7.8, 1.8, 7.4, hc],
            [0, 6.2, 0, 7.6, 1.1, 7.3, bandCol],
            [0, 5.0, -3.6, 7.6, 4.4, 1.0, hc]
        ], hv));
    } else if (spec.hairStyle === 'headscarf_bun') {
        head.add(buildVoxelCluster([
            [0, 7.8, -0.2, 7.8, 2.0, 7.4, 0x6e3a42],
            [-3.8, 5.4, -0.8, 1.1, 4.4, 5.8, 0x6e3a42],
            [3.8, 5.4, -0.8, 1.1, 4.4, 5.8, 0x6e3a42],
            [0, 5.2, -4.4, 3.2, 3.0, 2.2, hc]
        ], hv));
    } else if (spec.hairStyle === 'headlamp_cap') {
        head.add(buildVoxelCluster([
            [0, 7.8, 0, 7.8, 2.0, 7.6, 0x3b4852],
            [0, 6.8, 4.4, 6.8, 0.8, 2.6, 0x2d3740],
            [0, 7.6, 4.1, 2.2, 1.6, 1.2, 0xd4c385, 0x9c8238] // headlamp
        ], hv));
    } else if (spec.hairStyle === 'spiky_bleached') {
        head.add(buildVoxelCluster([
            [0, 7.6, 0, 7.4, 1.6, 7.0, hc],
            [-2.2, 9.2, 1.2, 1.4, 2.4, 1.6, hc],
            [0.2, 9.6, 1.6, 1.6, 2.8, 1.8, hc],
            [2.4, 9.0, 0.8, 1.4, 2.2, 1.6, hc],
            [0, 5.4, -3.5, 7.4, 4.2, 1.0, hc]
        ], hv));
    } else if (spec.hairStyle === 'twin_pigtails') {
        head.add(buildVoxelCluster([
            [0, 7.6, 0, 7.6, 1.8, 7.2, hc],
            [0, 5.4, -3.6, 7.6, 4.4, 1.0, hc],
            [-4.6, 5.6, -0.6, 1.8, 3.4, 1.8, hc],
            [4.6, 5.6, -0.6, 1.8, 3.4, 1.8, hc],
            [-4.2, 6.6, -0.6, 1.2, 0.8, 1.2, 0x8c3532],
            [4.2, 6.6, -0.6, 1.2, 0.8, 1.2, 0x8c3532]
        ], hv));
    } else if (spec.hairStyle === 'bowl_cut') {
        head.add(buildVoxelCluster([
            [0, 7.6, 0.2, 8.0, 2.2, 7.8, hc],
            [-3.9, 5.8, -0.2, 1.0, 3.0, 7.2, hc],
            [3.9, 5.8, -0.2, 1.0, 3.0, 7.2, hc],
            [0, 5.6, -3.8, 8.0, 3.8, 1.0, hc]
        ], hv));
    } else {
        // side_part, slick_back, wispy_elder
        head.add(buildVoxelCluster([
            [0, 7.6, 0, 7.6, 1.8, 7.2, hc],
            [-3.7, 5.8, -0.4, 0.9, 3.2, 6.2, hc],
            [3.7, 5.8, -0.4, 0.9, 3.2, 6.2, hc],
            [0, 5.2, -3.6, 7.6, 4.6, 1.0, hc]
        ], hv));
    }

    // Glasses
    if (spec.glasses === 'wireframe' || spec.glasses === 'reading') {
        head.add(buildVoxelCluster([
            [-1.7, 4.6, 3.6, 2.2, 1.6, 0.4, 0x9ca3ab, 0, 0.4, 0.7],
            [1.7, 4.6, 3.6, 2.2, 1.6, 0.4, 0x9ca3ab, 0, 0.4, 0.7],
            [0, 4.7, 3.6, 1.2, 0.4, 0.4, 0x9ca3ab]
        ], hv));
    } else if (spec.glasses === 'aviator' || spec.glasses === 'gold_tint') {
        const lensCol = spec.glasses === 'gold_tint' ? 0x6e4b22 : 0x1b1e21;
        head.add(buildVoxelCluster([
            [-1.7, 4.5, 3.65, 2.4, 1.8, 0.5, lensCol, 0, 0.25, 0.4],
            [1.7, 4.5, 3.65, 2.4, 1.8, 0.5, lensCol, 0, 0.25, 0.4],
            [0, 5.1, 3.65, 5.6, 0.4, 0.4, 0xa88c44]
        ], hv));
    }

    // 3D Facial Hair / Cigarette
    if (spec.facialHair === 'goatee_white' || spec.facialHair === 'long_beard') {
        const len = spec.facialHair === 'long_beard' ? 4.2 : 2.4;
        head.add(buildVoxelCluster([
            [0, 0.2 - len * 0.35, 3.3, 2.4, len, 1.6, 0xb8b5ad],
            [0, -0.4 - len * 0.45, 3.3, 1.4, len * 0.6, 1.2, 0x9e9b93]
        ], hv));
    } else if (spec.facialHair === 'cigarette') {
        head.add(buildVoxelCluster([
            [0.9, 1.8, 4.2, 0.6, 0.6, 2.2, 0xd4cfc2],
            [0.9, 1.8, 5.4, 0.65, 0.65, 0.6, 0xc7422c, 0x992814]
        ], hv));
    }

    if (headOnly) {
        return { spec, root, pelvis, spine, neck, head, hScale, basePelvisY: 0.86 * hScale };
    }

    // Arms Builder (Left & Right)
    function buildArm(side) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * (torsoW * 0.5 + 0.055), torsoH - 0.05 * hScale, 0);
        spine.add(shoulder);
        addJointMarker(shoulder);

        const upperLen = 0.24 * hScale;
        const lowerLen = 0.23 * hScale;
        const armW = 0.095 * (isChild ? 0.85 : 1.0);
        const upperCol = (spec.torsoPattern === 'biker_vest' || spec.torsoPattern === 'singlet_apron' || spec.torsoPattern === 'open_tattoo_vest')
            ? spec.skinColor : spec.shirtColor;
        const upperMesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(upperCol, 0.84));
        upperMesh.scale.set(armW, upperLen, armW);
        upperMesh.position.set(0, -upperLen * 0.5, 0);
        upperMesh.castShadow = true;
        shoulder.add(upperMesh);

        // Tattoo sleeve for Triad enforcers
        if (b.tattoo && side === 1) {
            const tat = new THREE.Mesh(unitBoxGeo, getVoxelMat(0x284d4a, 0.85));
            tat.scale.set(armW * 1.05, upperLen * 0.55, armW * 1.05);
            tat.position.set(0, -upperLen * 0.55, 0);
            shoulder.add(tat);
        }

        const elbow = new THREE.Group();
        elbow.position.set(0, -upperLen, 0);
        shoulder.add(elbow);
        addJointMarker(elbow);

        const lowerMesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(spec.skinColor, 0.82));
        lowerMesh.scale.set(armW * 0.9, lowerLen, armW * 0.9);
        lowerMesh.position.set(0, -lowerLen * 0.5, 0);
        lowerMesh.castShadow = true;
        elbow.add(lowerMesh);

        // Wrist accessories
        if (b.goldWatch && side === -1) {
            const wMesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(0xb59542, 0.35, 0.75));
            wMesh.scale.set(armW * 1.08, 0.028, armW * 1.08);
            wMesh.position.set(0, -lowerLen * 0.82, 0);
            elbow.add(wMesh);
        }
        if (b.jadeBangle && side === 1) {
            const jMesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(0x4b8768, 0.35, 0.15));
            jMesh.scale.set(armW * 1.1, 0.025, armW * 1.1);
            jMesh.position.set(0, -lowerLen * 0.82, 0);
            elbow.add(jMesh);
        }

        const hand = new THREE.Group();
        hand.position.set(0, -lowerLen, 0);
        elbow.add(hand);
        const fist = new THREE.Mesh(unitBoxGeo, getVoxelMat(spec.skinColor, 0.82));
        fist.scale.set(armW * 0.92, 0.08 * hScale, armW * 0.92);
        fist.position.set(0, -0.035 * hScale, 0);
        fist.castShadow = true;
        hand.add(fist);

        return { shoulder, elbow, hand };
    }

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // Attach signature hand props
    const leftProp = createHandProp(spec.leftPropType);
    leftProp.position.set(0, -0.05 * hScale, 0.02);
    leftArm.hand.add(leftProp);

    const rightProp = createHandProp(spec.rightPropType);
    rightProp.position.set(0, -0.05 * hScale, 0.02);
    rightArm.hand.add(rightProp);

    // Lazy-attached props: umbrella, stool, and goodsBike are built on first use instead of bloating every NPC with ~120 hidden meshes.
    const cargoHolder = new THREE.Group();
    cargoHolder.position.set(0, 0.12 * hScale, 0.28);
    cargoHolder.visible = false;
    spine.add(cargoHolder);
    const carryStackManager = new CarryStackManager(cargoHolder, spec.defaultCargo || 'market_crate');

    // Legs Builder
    function buildLeg(side) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.105 * wScale, -0.04 * hScale, 0);
        pelvis.add(hip);

        const thighLen = 0.38 * hScale;
        const shinLen = 0.36 * hScale;
        const legW = 0.12 * wScale * (isChild ? 0.9 : 1.0);

        const thigh = new THREE.Mesh(unitBoxGeo, getVoxelMat(spec.pantsColor, 0.88));
        thigh.scale.set(legW, thighLen, legW);
        thigh.position.set(0, -thighLen * 0.5, 0);
        thigh.castShadow = false;
        thigh.receiveShadow = true;
        hip.add(thigh);

        const knee = new THREE.Group();
        knee.position.set(0, -thighLen, 0);
        hip.add(knee);

        const shin = new THREE.Mesh(unitBoxGeo, getVoxelMat(spec.pantsColor, 0.88));
        shin.scale.set(legW * 0.9, shinLen, legW * 0.9);
        shin.position.set(0, -shinLen * 0.5, 0);
        shin.castShadow = false;
        shin.receiveShadow = true;
        knee.add(shin);

        const shoe = new THREE.Mesh(unitBoxGeo, getVoxelMat(spec.shoeColor, 0.82));
        shoe.scale.set(legW * 1.02, 0.085 * hScale, legW * 1.65);
        shoe.position.set(0, -shinLen - 0.03 * hScale, 0.035);
        shoe.castShadow = false;
        shoe.receiveShadow = true;
        knee.add(shoe);

        return { hip, knee };
    }

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    return {
        spec, root, pelvis, spine, neck, head,
        lEyelid, rEyelid, lBrow, rBrow, mouth, sweatDrops,
        lShoulder: leftArm.shoulder, lElbow: leftArm.elbow, lHand: leftArm.hand,
        rShoulder: rightArm.shoulder, rElbow: rightArm.elbow, rHand: rightArm.hand,
        lHip: leftLeg.hip, lKnee: leftLeg.knee,
        rHip: rightLeg.hip, rKnee: rightLeg.knee,
        leftProp, rightProp, umbrellaProp: null, cargoHolder, carryStackManager,
        stool: null, goodsBike: null, jointHelpers,
        basePelvisY: 0.86 * hScale,
        hScale
    };
}


// ============================================================================
// 7. PROCEDURAL ANIMATION ENGINE (14 STATES + ADAPTIVE 1-5 CARRY + FIXED UMBRELLA)
// ============================================================================
function resetRigPose(rig) {
    rig.pelvis.position.set(0, rig.basePelvisY, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.spine.rotation.set(0, 0, 0);
    rig.neck.rotation.set(0, 0, 0);
    rig.head.rotation.set(0, 0, 0);
    rig.lShoulder.rotation.set(0, 0, 0.08);
    rig.lElbow.rotation.set(-0.15, 0, 0);
    rig.lHand.rotation.set(0, 0, 0);
    rig.rShoulder.rotation.set(0, 0, -0.08);
    rig.rElbow.rotation.set(-0.15, 0, 0);
    rig.rHand.rotation.set(0, 0, 0);
    rig.lHip.rotation.set(0, 0, 0);
    rig.lKnee.rotation.set(0, 0, 0);
    rig.rHip.rotation.set(0, 0, 0);
    rig.rKnee.rotation.set(0, 0, 0);
    rig.lBrow.rotation.z = 0;
    rig.rBrow.rotation.z = 0;
    rig.mouth.scale.y = 0.48 * 0.032 * (rig.spec.build.isChild ? 1.18 : 1.0);
    if (rig.stool) {
        rig.stool.visible = false;
        rig.stool.scale.set(1, 1, 1);
    }
    if (rig.goodsBike) rig.goodsBike.visible = false;
    if (rig.umbrellaProp) rig.umbrellaProp.visible = false;
    rig.cargoHolder.visible = false;
    rig.leftProp.visible = rig.showProps !== false;
    rig.rightProp.visible = rig.showProps !== false;
    rig.sweatDrops.forEach(s => s.visible = false);
}

function ensureRigStool(rig) {
    if (rig.stool) return rig.stool;
    const stool = createKowloonRedStool();
    stool.position.set(0, 0, -0.04);
    rig.root.add(stool);
    if (typeof clipStudio === "function") clipStudio(stool);
    rig.stool = stool;
    if (rig.joints) rig.joints.stool = stool;
    return stool;
}

function ensureRigUmbrella(rig) {
    if (rig.umbrellaProp) return rig.umbrellaProp;
    const idx = (rig.spec && rig.spec.index) || 0;
    const umb = createKowloonVoxelUmbrella(UMBRELLA_PALETTE[idx % UMBRELLA_PALETTE.length]);
    umb.position.set(0, -0.04 * (rig.hScale || 1), 0.02);
    rig.rHand.add(umb);
    if (typeof clipStudio === "function") clipStudio(umb);
    rig.umbrellaProp = umb;
    if (rig.joints) rig.joints.umbrellaProp = umb;
    return umb;
}

function ensureRigGoodsBike(rig) {
    if (rig.goodsBike) return rig.goodsBike;
    const b = (rig.spec && rig.spec.build) || {};
    const bike = createKowloonGoodsBicycle(b.bikeCargo || (rig.spec && rig.spec.defaultCargo) || 'kerosene_tins');
    rig.root.add(bike);
    if (typeof clipStudio === "function") clipStudio(bike);
    rig.goodsBike = bike;
    if (rig.joints) rig.joints.goodsBike = bike;
    return bike;
}


// Plant seated shoes flush on the floor (pelvisY = 0.52 * h -> soleY = +0.0017 * h)
// and scale the built-in Hong Kong red plastic stool cleanly to match character height.
function seatStudioStool(rig, h) {
    const sc = h || 1;
    const stool = ensureRigStool(rig);
    if (stool) {
        stool.visible = true;
        const sy = Math.max(0.55, (0.52 * sc - 0.054) / 0.470);
        const sxz = Math.min(1, 0.45 + 0.55 * sc);
        stool.scale.set(sxz, sy, sxz);
    }
    rig.pelvis.position.set(0, 0.52 * sc, -0.02);
}

function studioPoseCharacter(rig, animId, t) {
    resetRigPose(rig);
    const h = rig.hScale;
    const step = (typeof rig.stepPhase === "number") ? rig.stepPhase : null;
    const cyc = (hz) => (step != null ? step : t * hz);

    // Natural periodic eye blinking
    const blinkCycle = (t * 0.9 + rig.spec.index * 1.37) % 4.2;
    const isBlinking = blinkCycle > 4.04;
    rig.lEyelid.visible = isBlinking;
    rig.rEyelid.visible = isBlinking;

    if (animId === 'walk') {
        const c = cyc(5.2);
        rig.pelvis.position.y = rig.basePelvisY + Math.abs(Math.sin(c)) * 0.045 * h;
        rig.pelvis.rotation.y = Math.sin(c) * 0.07;
        rig.spine.rotation.x = 0.06;
        rig.spine.rotation.y = -Math.sin(c) * 0.09;
        rig.lHip.rotation.x = Math.sin(c) * 0.58;
        rig.lKnee.rotation.x = Math.max(0, -Math.cos(c) * 0.72);
        rig.rHip.rotation.x = -Math.sin(c) * 0.58;
        rig.rKnee.rotation.x = Math.max(0, Math.cos(c) * 0.72);
        rig.lShoulder.rotation.x = -Math.sin(c) * 0.48;
        rig.lElbow.rotation.x = -0.25 - Math.max(0, Math.sin(c) * 0.25);
        rig.rShoulder.rotation.x = Math.sin(c) * 0.48;
        rig.rElbow.rotation.x = -0.25 - Math.max(0, -Math.sin(c) * 0.25);
    } else if (animId === 'run') {
        const c = cyc(9.5);
        rig.pelvis.position.y = rig.basePelvisY - 0.05 * h + Math.abs(Math.sin(c)) * 0.09 * h;
        rig.spine.rotation.x = 0.26;
        rig.spine.rotation.y = -Math.sin(c) * 0.16;
        rig.lHip.rotation.x = Math.sin(c) * 0.98;
        rig.lKnee.rotation.x = Math.max(0.15, -Math.cos(c) * 1.32);
        rig.rHip.rotation.x = -Math.sin(c) * 0.98;
        rig.rKnee.rotation.x = Math.max(0.15, Math.cos(c) * 1.32);
        rig.lShoulder.rotation.x = -Math.sin(c) * 0.92;
        rig.lElbow.rotation.x = -1.15;
        rig.rShoulder.rotation.x = Math.sin(c) * 0.92;
        rig.rElbow.rotation.x = -1.15;
    } else if (animId === 'fight') {
        const c = cyc(6.5);
        const punch = Math.max(0, Math.sin(c));
        rig.pelvis.position.y = rig.basePelvisY - 0.09 * h + Math.sin(c * 2) * 0.02;
        rig.pelvis.rotation.y = -0.35 + punch * 0.45;
        rig.spine.rotation.x = 0.18;
        rig.spine.rotation.y = punch * 0.42;
        rig.lHip.rotation.x = -0.35; rig.lKnee.rotation.x = 0.45;
        rig.rHip.rotation.x = 0.35; rig.rKnee.rotation.x = 0.42;
        rig.lShoulder.rotation.set(-0.95, 0.2, 0.25);
        rig.lElbow.rotation.x = -1.25;
        rig.rShoulder.rotation.set(-1.35 * punch - 0.4, -0.15, -0.2);
        rig.rElbow.rotation.x = -1.1 + punch * 0.9;
        rig.lBrow.rotation.z = -0.22; rig.rBrow.rotation.z = 0.22;
    } else if (animId === 'chase') {
        const c = cyc(10.5);
        rig.pelvis.position.y = rig.basePelvisY - 0.06 * h + Math.abs(Math.sin(c)) * 0.1 * h;
        rig.spine.rotation.x = 0.34;
        rig.neck.rotation.x = -0.22;
        rig.lHip.rotation.x = Math.sin(c) * 1.05;
        rig.lKnee.rotation.x = Math.max(0.15, -Math.cos(c) * 1.35);
        rig.rHip.rotation.x = -Math.sin(c) * 1.05;
        rig.rKnee.rotation.x = Math.max(0.15, Math.cos(c) * 1.35);
        rig.lShoulder.rotation.x = -Math.sin(c) * 0.85;
        rig.lElbow.rotation.x = -1.1;
        // Right arm brandishing weapon/prop forward while chasing
        rig.rShoulder.rotation.set(-1.65 + Math.sin(c) * 0.28, 0, -0.2);
        rig.rElbow.rotation.x = -0.45;
        rig.lBrow.rotation.z = -0.25; rig.rBrow.rotation.z = 0.25;
    } else if (animId === 'flee') {
        const c = cyc(11.2);
        rig.pelvis.position.y = rig.basePelvisY - 0.07 * h + Math.abs(Math.sin(c)) * 0.1 * h;
        rig.spine.rotation.x = 0.30;
        // Looking back over shoulder in panic
        const glance = Math.sin(t * 2.2) > 0.15 ? 0.95 : 0.25;
        rig.neck.rotation.y = glance;
        rig.head.rotation.y = glance * 0.45;
        rig.lHip.rotation.x = Math.sin(c) * 1.08;
        rig.lKnee.rotation.x = Math.max(0.2, -Math.cos(c) * 1.4);
        rig.rHip.rotation.x = -Math.sin(c) * 1.08;
        rig.rKnee.rotation.x = Math.max(0.2, Math.cos(c) * 1.4);
        rig.lShoulder.rotation.set(-Math.sin(c) * 1.0 - 0.2, 0, 0.35);
        rig.lElbow.rotation.x = -1.3;
        rig.rShoulder.rotation.set(Math.sin(c) * 1.0 - 0.2, 0, -0.35);
        rig.rElbow.rotation.x = -1.3;
        rig.lBrow.rotation.z = 0.22; rig.rBrow.rotation.z = -0.22;
    } else if (animId === 'wave_stand') {
        const wave = Math.sin(t * 7.2);
        rig.rightProp.visible = false;
        rig.pelvis.position.y = rig.basePelvisY + Math.sin(t * 2.2) * 0.012;
        rig.spine.rotation.set(0, -0.08, 0.03);
        rig.head.rotation.set(Math.sin(t * 2.6) * 0.05, 0.08, 0.04 + Math.sin(t * 2.2) * 0.05);
        // Right arm held out beside the shoulder, clear of the head. Positive Z
        // on this shoulder lifts the arm outward; the wrist flaps on the same axis.
        rig.rShoulder.rotation.set(0, -0.38, 1.35 + wave * 0.08);
        rig.rElbow.rotation.set(0, 0, 1.38 + wave * 0.32);
        rig.rHand.rotation.set(0, 0, wave * 0.22);
        rig.lShoulder.rotation.set(0.06, 0, -0.14);
        rig.lElbow.rotation.x = -0.22;
    } else if (animId === 'wave_sit') {
        const wave = Math.sin(t * 6.8);
        seatStudioStool(rig, h);
        rig.rightProp.visible = false;
        rig.lHip.rotation.set(-1.45, 0.12, 0.1); rig.lKnee.rotation.x = 1.45;
        rig.rHip.rotation.set(-1.45, -0.12, -0.1); rig.rKnee.rotation.x = 1.45;
        rig.spine.rotation.set(0.04, -0.06, 0.02);
        rig.head.rotation.set(Math.sin(t * 2.4) * 0.05, 0.06, 0.03 + Math.sin(t * 2.0) * 0.04);
        rig.rShoulder.rotation.set(0, -0.45, 1.28 + wave * 0.07);
        rig.rElbow.rotation.set(0, 0, 1.42 + wave * 0.30);
        rig.rHand.rotation.set(0, 0, wave * 0.20);
        rig.lShoulder.rotation.set(-0.45, 0.12, -0.10);
        rig.lElbow.rotation.x = -0.55;
    } else if (animId === 'work_stand') {
        const c = cyc(5.0);
        rig.pelvis.position.y = rig.basePelvisY - 0.03 * h;
        rig.spine.rotation.x = 0.16 + Math.sin(c) * 0.03;
        rig.head.rotation.x = 0.22;
        rig.lShoulder.rotation.set(-0.78 + Math.sin(c * 0.5) * 0.08, 0.28, 0.12);
        rig.lElbow.rotation.x = -0.82;
        rig.rShoulder.rotation.set(-0.88 + Math.sin(c) * 0.34, -0.28, -0.12);
        rig.rElbow.rotation.x = -0.95 + Math.cos(c) * 0.32;
    } else if (animId === 'work_sit') {
        const c = cyc(4.8);
        seatStudioStool(rig, h);
        rig.lHip.rotation.set(-1.45, 0.12, 0.1); rig.lKnee.rotation.x = 1.45;
        rig.rHip.rotation.set(-1.45, -0.12, -0.1); rig.rKnee.rotation.x = 1.45;
        rig.spine.rotation.x = 0.24;
        rig.head.rotation.x = 0.28;
        rig.lShoulder.rotation.set(-0.75, 0.25, 0.12);
        rig.lElbow.rotation.x = -0.85;
        rig.rShoulder.rotation.set(-0.85 + Math.sin(c) * 0.26, -0.25, -0.12);
        rig.rElbow.rotation.x = -0.95 + Math.cos(c) * 0.25;
    } else if (animId === 'drunk') {
        const c = cyc(2.1);
        rig.pelvis.position.set(Math.sin(c) * 0.09, rig.basePelvisY - 0.05 * h + Math.abs(Math.cos(c)) * 0.03, 0);
        rig.pelvis.rotation.z = Math.sin(c) * 0.16;
        rig.spine.rotation.z = Math.sin(c - 0.6) * 0.24;
        rig.spine.rotation.x = 0.12 + Math.cos(c * 1.4) * 0.1;
        rig.head.rotation.z = Math.sin(c - 1.1) * 0.28;
        rig.lShoulder.rotation.set(-0.35 + Math.sin(c) * 0.4, 0, 0.35);
        rig.rShoulder.rotation.set(-0.95 + Math.cos(c) * 0.25, 0, -0.22);
        rig.rElbow.rotation.x = -0.85;
        rig.lHip.rotation.x = Math.sin(c * 1.5) * 0.28;
        rig.rHip.rotation.x = -Math.sin(c * 1.5) * 0.28;
        rig.lEyelid.visible = true; rig.rEyelid.visible = true;
    } else if (animId === 'sleep_ground') {
        // Curled up sleeping on wet Kowloon tiles
        rig.pelvis.position.set(0, 0.15, 0);
        rig.pelvis.rotation.set(-Math.PI * 0.5, 0, Math.PI * 0.38);
        const breathe = Math.sin(t * 1.6) * 0.04;
        rig.spine.rotation.set(0.22 + breathe, 0.1, 0.12);
        rig.head.rotation.set(0.2, 0.25, -0.2);
        rig.lHip.rotation.x = -0.85; rig.lKnee.rotation.x = 1.25;
        rig.rHip.rotation.x = -1.15; rig.rKnee.rotation.x = 1.45;
        rig.lShoulder.rotation.set(-1.1, 0, 0.35); rig.lElbow.rotation.x = -1.1;
        rig.rShoulder.rotation.set(-0.6, 0, -0.25); rig.rElbow.rotation.x = -0.85;
        rig.lEyelid.visible = true; rig.rEyelid.visible = true;
    } else if (animId === 'carry_load') {
        // Adaptive 1-to-5 Object Carrying System
        rig.leftProp.visible = false;
        rig.rightProp.visible = false;
        rig.cargoHolder.visible = true;

        const n = Math.max(1, Math.min(5, (rig.carryCount || 1)));
        const isWalking = ((rig.carrySubMode || 'walk') === 'walk');
        const freq = isWalking ? (5.2 - (n - 1) * 0.55) : 1.6;
        const c = cyc(freq);
        const tremor = n >= 5 ? Math.sin(t * 28.0) * 0.018 : 0;

        // Counter-balanced lumbar lean & knee bend scale with item count
        const leanBack = -0.05 - (n - 1) * 0.065;
        const kneeDrop = 0.03 + (n - 1) * 0.032;
        const strideAmp = isWalking ? (0.48 - (n - 1) * 0.06) : 0;

        rig.pelvis.position.y = rig.basePelvisY - kneeDrop * h + (isWalking ? Math.abs(Math.sin(c)) * 0.03 * h : Math.sin(c) * 0.008);
        rig.pelvis.rotation.z = isWalking ? Math.sin(c) * (0.03 + n * 0.015) : 0;
        rig.spine.rotation.x = leanBack + (isWalking ? Math.cos(c * 2) * 0.025 : Math.sin(c) * 0.025);
        rig.spine.rotation.z = tremor;

        // Wide-stance strained legs
        const stance = 0.05 + (n - 1) * 0.035;
        rig.lHip.rotation.set(Math.sin(c) * strideAmp - kneeDrop * 2.2, 0, -stance);
        rig.lKnee.rotation.x = Math.max(0.18 + kneeDrop * 3.0, -Math.cos(c) * strideAmp * 1.1);
        rig.rHip.rotation.set(-Math.sin(c) * strideAmp - kneeDrop * 2.2, 0, stance);
        rig.rKnee.rotation.x = Math.max(0.18 + kneeDrop * 3.0, Math.cos(c) * strideAmp * 1.1);

        // Adaptive arm grip based on item count (1..5)
        if (n <= 2) {
            // Compact under-cradle
            rig.lShoulder.rotation.set(-0.72, 0.25, 0.16);
            rig.lElbow.rotation.x = -0.95;
            rig.rShoulder.rotation.set(-0.72, -0.25, -0.16);
            rig.rElbow.rotation.x = -0.95;
            rig.cargoHolder.position.set(0, 0.11 * h, 0.27);
        } else if (n === 3) {
            // High/Low Asymmetric Split Grip
            rig.lShoulder.rotation.set(-0.68, 0.28, 0.18);
            rig.lElbow.rotation.x = -1.05;
            rig.rShoulder.rotation.set(-1.28, -0.22, -0.24);
            rig.rElbow.rotation.x = -0.78;
            rig.cargoHolder.position.set(0, 0.08 * h, 0.28);
            rig.lBrow.rotation.z = -0.16; rig.rBrow.rotation.z = 0.16;
        } else if (n === 4) {
            // Eye-Level Tower Clamp + Sideways Peek
            rig.lShoulder.rotation.set(-0.76, 0.30, 0.22);
            rig.lElbow.rotation.x = -1.05;
            rig.rShoulder.rotation.set(-1.62, -0.18, -0.28);
            rig.rElbow.rotation.x = -0.62;
            rig.neck.rotation.set(0.08, 0.42, -0.18);
            rig.head.rotation.y = 0.22;
            rig.cargoHolder.position.set(0, 0.06 * h, 0.29);
            rig.lBrow.rotation.z = -0.24; rig.rBrow.rotation.z = 0.24;
        } else {
            // 5 Items: Overloaded Sky-Stack Embrace + Alternating Peek + Gasping + Sweat
            rig.lShoulder.rotation.set(-1.12 + tremor, 0.32, 0.30);
            rig.lElbow.rotation.x = -0.95;
            rig.rShoulder.rotation.set(-1.82 - tremor, -0.22, -0.34);
            rig.rElbow.rotation.x = -0.52;
            const peekSide = Math.sin(t * 1.45);
            rig.neck.rotation.set(0.10, peekSide * 0.58, -peekSide * 0.22);
            rig.head.rotation.y = peekSide * 0.25;
            rig.cargoHolder.position.set(0, 0.04 * h, 0.30);
            rig.lBrow.rotation.z = -0.3; rig.rBrow.rotation.z = 0.3;
            rig.mouth.scale.y = 1.15 * 0.032 * (rig.spec.build.isChild ? 1.18 : 1.0);
        }

        // Animate 3D sweat droplets for 4-5 items
        if (n >= 4) {
            rig.sweatDrops.forEach((sd, i) => {
                sd.visible = true;
                const p = (t * 2.4 + i * 0.65) % 1.0;
                const side = i % 2 === 0 ? -1 : 1;
                sd.position.set(side * (0.14 + p * 0.09), 0.20 - p * 0.16, 0.08);
            });
        }

        rig.carryStackManager.updateStackKinematics(t, isWalking);
    } else if (animId === 'umbrella_rain') {
        // Carrying Umbrella in Monsoon Rain (Fixed Upright Canopy Orientation)
        const umb = ensureRigUmbrella(rig);
        rig.rightProp.visible = false;
        umb.visible = true;

        const c = cyc(4.6);
        const gust = Math.max(0, Math.sin(t * 1.15)) * 0.18;

        const spinePitch = 0.14 + gust * 0.55;
        const shoulderPitch = -0.78 - gust * 0.25;
        const elbowPitch = -1.05;

        rig.pelvis.position.y = rig.basePelvisY - 0.02 * h + Math.abs(Math.sin(c)) * 0.042 * h;
        rig.spine.rotation.x = spinePitch;
        rig.head.rotation.x = 0.12 + gust * 0.35;

        // Cautious puddle-stepping walk
        rig.lHip.rotation.x = Math.sin(c) * 0.52;
        rig.lKnee.rotation.x = Math.max(0.08, -Math.cos(c) * 0.78);
        rig.rHip.rotation.x = -Math.sin(c) * 0.52;
        rig.rKnee.rotation.x = Math.max(0.08, Math.cos(c) * 0.78);

        // Left arm balances or tests rain
        rig.lShoulder.rotation.set(-0.35 - Math.sin(t * 1.3) * 0.22, 0.15, 0.16);
        rig.lElbow.rotation.x = -0.58;

        // Right arm holds umbrella shaft upright above head
        rig.rShoulder.rotation.set(shoulderPitch, -0.18, -0.18);
        rig.rElbow.rotation.set(elbowPitch, 0, 0);

        // Exact upright pitch compensation so umbrella shaft points straight UP (+Y)
        // and tilts gently forward into monsoon gusts
        umb.rotation.set(
            Math.PI + spinePitch + shoulderPitch + elbowPitch + gust * 0.45,
            0,
            0.18
        );

        // Animate water droplets dripping off umbrella canopy rim
        if (umb.userData.drips) {
            const dripsArr = umb.userData.drips;
            for (let di = 0; di < dripsArr.length; di++) {
                const d = dripsArr[di];
                const p = (t * 2.6 + d.userData.phase) % 1.0;
                d.position.y = d.userData.baseY - p * 0.48;
            }
        }
        if (gust > 0.1) {
            rig.lBrow.rotation.z = -0.18; rig.rBrow.rotation.z = 0.18;
        }
    } else if (animId === 'ride_bike') {
        // Heavy-Duty 28" Kowloon Goods Bicycle Cycling (suppress built-in voxel bike when mounted on traffic roadster)
        let bike = rig.goodsBike;
        if (!rig.mountBike) bike = ensureRigGoodsBike(rig);
        if (bike) bike.visible = !rig.mountBike;
        rig.leftProp.visible = false;
        rig.rightProp.visible = false;

        const pedal = (typeof rig.pedalAngle === "number") ? rig.pedalAngle : cyc(6.2);
        rig.pelvis.position.set(0, 0.90, -0.19);
        rig.spine.rotation.x = 0.36 + Math.sin(pedal * 2) * 0.025;
        rig.head.rotation.x = -0.24;

        // Hands gripping wide steel handlebars
        rig.lShoulder.rotation.set(-1.12, 0.14, 0.20);
        rig.lElbow.rotation.x = -0.35;
        rig.rShoulder.rotation.set(-1.12, -0.14, -0.20);
        rig.rElbow.rotation.x = -0.35;

        // Alternating pedal leg kinematics locked to real wheel/crank phase
        rig.lHip.rotation.x = -0.78 + Math.sin(pedal) * 0.56;
        rig.lKnee.rotation.x = 0.92 + Math.cos(pedal) * 0.52;
        rig.rHip.rotation.x = -0.78 - Math.sin(pedal) * 0.56;
        rig.rKnee.rotation.x = 0.92 - Math.cos(pedal) * 0.52;

        // Spin spoked wheels & pedal crank on standalone voxel goodsBike
        if (bike && bike.visible) {
            const u = bike.userData;
            if (u) {
                const wheelAng = (typeof rig.wheelAngle === "number") ? rig.wheelAngle : pedal * 2.15;
                u.frontWheel.rotation.x = wheelAng;
                u.rearWheel.rotation.x = wheelAng;
                u.crank.rotation.x = pedal;
            }
        }
    } else if (animId === "idle_sit") {
        seatStudioStool(rig, h);
        rig.lHip.rotation.set(-1.45, 0.12, 0.1);
        rig.lKnee.rotation.x = 1.45;
        rig.rHip.rotation.set(-1.45, -0.12, -0.1);
        rig.rKnee.rotation.x = 1.45;
        rig.spine.rotation.x = 0.04;
        rig.lShoulder.rotation.set(-0.35, 0.1, 0.12);
        rig.lElbow.rotation.x = -0.4;
        rig.rShoulder.rotation.set(-0.35, -0.1, -0.12);
        rig.rElbow.rotation.x = -0.4;
    }
}

function createKowloonCharacter(spec) {
  const rig = studioBuildCharacter(spec);
  const root = rig.root;
  root.name = "Character_" + spec.id;
  rig.joints = {
    pelvis: rig.pelvis,
    spine: rig.spine,
    chest: rig.spine,
    neck: rig.neck,
    head: rig.head,
    stool: rig.stool,
    goodsBike: rig.goodsBike,
    cargoHolder: rig.cargoHolder,
    umbrellaProp: rig.umbrellaProp,
    lidL: rig.lEyelid,
    lidR: rig.rEyelid
  };
  rig.stackManager = rig.carryStackManager;
  rig.phaseOffset = Math.random() * Math.PI * 2;
  rig.blinkTimer = Math.random() * 3;
  rig.showProps = true;
  rig.showCargo = false;
  rig.carryCount = 1;
  rig.carrySubMode = "walk";
  root.userData = rig;
  const height = (spec.build && spec.build.height) || 1;
  root.add(figContactMesh(height));
  if (rig.stool) rig.stool.visible = false;
  if (rig.goodsBike) rig.goodsBike.visible = false;
  return root;
}

function easeJoint(rot, x, y, z, w) {
  if (!rot || w <= 0) return;
  rot.x += ((x || 0) - rot.x) * w;
  rot.y += ((y || 0) - rot.y) * w;
  rot.z += ((z || 0) - rot.z) * w;
}

// A stop keeps the foot that is already down and lowers the one still in the air.
// The arms come down across the same ease, so a stride does not freeze mid-swing.
function settleStop(pack, dt) {
  if (pack.stepDist > 0.004) {
    pack.plantW = 1;
    return;
  }
  const cur = pack.plantW == null ? 1 : pack.plantW;
  pack.plantW = cur + (0 - cur) * Math.min(1, (dt || 0.016) * 6);
  const w = 1 - pack.plantW;
  if (w < 0.02) return;
  const hasUmbrella = !!(pack.umbrellaProp && pack.umbrellaProp.visible);
  const plantLeft = pack.lKnee.rotation.x <= pack.rKnee.rotation.x;
  const lW = plantLeft ? w * 0.35 : w;
  const rW = plantLeft ? w : w * 0.35;
  easeJoint(pack.lHip.rotation, 0, 0, 0, lW);
  easeJoint(pack.lKnee.rotation, 0, 0, 0, lW);
  easeJoint(pack.rHip.rotation, 0, 0, 0, rW);
  easeJoint(pack.rKnee.rotation, 0, 0, 0, rW);
  pack.pelvis.position.y += (pack.basePelvisY - pack.pelvis.position.y) * w;
  pack.spine.rotation.y += (0 - pack.spine.rotation.y) * w;
  if (hasUmbrella) {
    // Keep the right arm and spine pitch holding the umbrella upright while the legs & free arm settle.
    easeJoint(pack.lShoulder.rotation, -0.22, 0.08, 0.12, w);
    pack.lElbow.rotation.x += (-0.35 - pack.lElbow.rotation.x) * w;
    return;
  }
  pack.spine.rotation.x += (0.02 - pack.spine.rotation.x) * w;
  easeJoint(pack.lShoulder.rotation, 0, 0, 0.08, w);
  easeJoint(pack.rShoulder.rotation, 0, 0, -0.08, w);
  pack.lElbow.rotation.x += (-0.15 - pack.lElbow.rotation.x) * w;
  pack.rElbow.rotation.x += (-0.15 - pack.rElbow.rotation.x) * w;
}

// The wave sits on top of the walk or the working pose. The arm is the studio
// wave: held out beside the shoulder, wrist flapping, clear of the head.
// When the right hand is holding a rain umbrella, mirror the wave onto the free
// left arm so the canopy stays steady and upright above the head.
function applyWaveOverlay(pack, t, w, sit) {
  if (!pack || w <= 0.01) return;
  const hasUmbrella = !!(pack.umbrellaProp && pack.umbrellaProp.visible);
  if (hasUmbrella && !sit) {
    const wave = Math.sin(t * 7.0);
    if (pack.leftProp) pack.leftProp.visible = false;
    pack.spine.rotation.y += (0.08 - pack.spine.rotation.y) * w;
    pack.spine.rotation.z += (-0.03 - pack.spine.rotation.z) * w;
    easeJoint(pack.head.rotation, Math.sin(t * 2.6) * 0.05, -0.08, -0.03 - Math.sin(t * 2.2) * 0.04, w);
    easeJoint(pack.lShoulder.rotation, 0, 0.38, -1.35 - wave * 0.08, w);
    easeJoint(pack.lElbow.rotation, 0, 0, -1.38 - wave * 0.32, w);
    easeJoint(pack.lHand.rotation, 0, 0, -wave * 0.22, w);
    return;
  }
  if (pack.rightProp) pack.rightProp.visible = false;
  if (sit) {
    const wave = Math.sin(t * 6.8);
    easeJoint(pack.head.rotation, Math.sin(t * 2.4) * 0.05, 0.06, 0.03 + Math.sin(t * 2.0) * 0.04, w);
    pack.spine.rotation.y += (-0.06 - pack.spine.rotation.y) * w;
    pack.spine.rotation.z += (0.02 - pack.spine.rotation.z) * w;
    easeJoint(pack.rShoulder.rotation, 0, -0.45, 1.28 + wave * 0.07, w);
    easeJoint(pack.rElbow.rotation, 0, 0, 1.42 + wave * 0.30, w);
    easeJoint(pack.rHand.rotation, 0, 0, wave * 0.20, w);
    easeJoint(pack.lShoulder.rotation, -0.45, 0.12, -0.10, w);
    pack.lElbow.rotation.x += (-0.55 - pack.lElbow.rotation.x) * w;
    return;
  }
  const wave = Math.sin(t * 7.2);
  pack.spine.rotation.y += (-0.08 - pack.spine.rotation.y) * w;
  pack.spine.rotation.z += (0.03 - pack.spine.rotation.z) * w;
  easeJoint(pack.head.rotation, Math.sin(t * 2.6) * 0.05, 0.08, 0.04 + Math.sin(t * 2.2) * 0.05, w);
  easeJoint(pack.rShoulder.rotation, 0, -0.38, 1.35 + wave * 0.08, w);
  easeJoint(pack.rElbow.rotation, 0, 0, 1.38 + wave * 0.32, w);
  easeJoint(pack.rHand.rotation, 0, 0, wave * 0.22, w);
  easeJoint(pack.lShoulder.rotation, 0.06, 0, -0.14, w);
  pack.lElbow.rotation.x += (-0.22 - pack.lElbow.rotation.x) * w;
}

// Drive subtle live studio idle-act postures (window browsing, chatting, resting,
// stooping, smoking, fanning) onto stopped street walkers while keeping rain umbrellas upright.
function applyWalkerActPose(pack, ud, now) {
  if (!pack || !pack.spine || !ud || !ud.act || !(ud.wait > 0)) return;
  if (ud.keeper || ud.post || ud.errand || ud.roof || ud.gang || ud.heat || ud.rider) return;
  if (ud.act === "greet") return;
  const w = Math.max(0, Math.min(1, 1 - (ud.ease || 0)));
  if (w < 0.05) return;
  const hasUmbrella = !!(pack.umbrellaProp && pack.umbrellaProp.visible);
  const t = now + (ud.offset || 0);
  const s = Math.sin(t * 1.6);
  const act = ud.act;
  if (act === "browse" || act === "gaze") {
    pack.head.rotation.x += ((act === "browse" ? 0.14 : -0.05) + s * 0.04 - pack.head.rotation.x) * w;
    pack.head.rotation.y += (Math.sin(t * 0.9) * 0.22 - pack.head.rotation.y) * w;
    if (!hasUmbrella) {
      pack.spine.rotation.x += ((act === "browse" ? 0.08 : 0.02) - pack.spine.rotation.x) * w;
      easeJoint(pack.lShoulder.rotation, -0.24, 0.12, 0.10, w);
      pack.lElbow.rotation.x += (-0.52 - pack.lElbow.rotation.x) * w;
      easeJoint(pack.rShoulder.rotation, -0.18, -0.10, -0.10, w);
      pack.rElbow.rotation.x += (-0.36 - pack.rElbow.rotation.x) * w;
    }
  } else if (act === "talk" || act === "point") {
    const g = Math.sin(t * 3.1);
    pack.head.rotation.x += (0.04 + Math.sin(t * 2.2) * 0.05 - pack.head.rotation.x) * w;
    pack.head.rotation.y += (Math.sin(t * 1.4) * 0.16 - pack.head.rotation.y) * w;
    easeJoint(pack.lShoulder.rotation, -0.58 + g * 0.16, 0.18, 0.16, w);
    pack.lElbow.rotation.x += (-0.82 + g * 0.18 - pack.lElbow.rotation.x) * w;
    if (!hasUmbrella) {
      easeJoint(pack.rShoulder.rotation, act === "point" ? -0.95 : (-0.42 - g * 0.14), -0.16, -0.14, w);
      pack.rElbow.rotation.x += ((act === "point" ? -0.22 : -0.72) - pack.rElbow.rotation.x) * w;
    }
  } else if (act === "stoop" || act === "squat") {
    if (!hasUmbrella) {
      const dip = act === "squat" ? 0.14 : 0.06;
      const h = pack.hScale || 1;
      pack.pelvis.position.y += ((pack.basePelvisY - dip * h) - pack.pelvis.position.y) * w;
      pack.spine.rotation.x += ((act === "squat" ? 0.24 : 0.30) - pack.spine.rotation.x) * w;
      pack.lHip.rotation.x += ((-0.45 * (act === "squat" ? 1.5 : 0.7)) - pack.lHip.rotation.x) * w;
      pack.rHip.rotation.x += ((-0.45 * (act === "squat" ? 1.5 : 0.7)) - pack.rHip.rotation.x) * w;
      pack.lKnee.rotation.x += ((0.55 * (act === "squat" ? 1.5 : 0.7)) - pack.lKnee.rotation.x) * w;
      pack.rKnee.rotation.x += ((0.55 * (act === "squat" ? 1.5 : 0.7)) - pack.rKnee.rotation.x) * w;
      easeJoint(pack.lShoulder.rotation, -0.45, 0.12, 0.12, w);
      easeJoint(pack.rShoulder.rotation, -0.48, -0.12, -0.12, w);
    }
  } else if (act === "fan" || act === "smoke") {
    const flick = Math.sin(t * (act === "fan" ? 6.4 : 1.5));
    pack.head.rotation.x += (0.04 + s * 0.03 - pack.head.rotation.x) * w;
    if (hasUmbrella) {
      easeJoint(pack.lShoulder.rotation, -0.68, 0.20, 0.12, w);
      pack.lElbow.rotation.x += (-1.05 + flick * 0.22 - pack.lElbow.rotation.x) * w;
    } else {
      easeJoint(pack.rShoulder.rotation, -0.68, -0.20, -0.12, w);
      pack.rElbow.rotation.x += (-1.05 + flick * 0.22 - pack.rElbow.rotation.x) * w;
    }
  } else {
    pack.head.rotation.y += (Math.sin(t * 0.75) * 0.18 - pack.head.rotation.y) * w;
    if (!hasUmbrella) {
      easeJoint(pack.lShoulder.rotation, -0.10, 0.08, 0.12, w);
      easeJoint(pack.rShoulder.rotation, -0.10, -0.08, -0.12, w);
    }
  }
}

// Drive per-trade upper-body animation directly onto the live studio skeleton
// so each shop trade has a distinct working rhythm while seated/standing legs
// and wave/head-turn overlays compose cleanly on top.
function applyKeeperTradePose(pack, ud, now) {
  if (!pack || !pack.spine || !ud) return;
  const stance = ud.stance || "work";
  const rate = ud.rate || 1;
  const phase = ud.phase || 0;
  const phase2 = ud.phase2 || 0;
  const s = Math.sin(now * 1.65 * rate + phase);
  const s2 = Math.sin(now * 2.35 * rate + phase2);
  const breath = Math.sin(now * 1.15 * rate + phase * 0.5);
  const sit = stance === "sit";
  if (stance === "idle") {
    pack.spine.rotation.set(0.03 + breath * 0.015, s * 0.04, 0);
    pack.head.rotation.set(0.04 + s * 0.025, s2 * 0.16, 0);
    pack.lShoulder.rotation.set(-0.14 + breath * 0.03, 0.08, 0.10);
    pack.lElbow.rotation.x = -0.24;
    pack.rShoulder.rotation.set(-0.12 - breath * 0.03, -0.08, -0.10);
    pack.rElbow.rotation.x = -0.20;
    return;
  }
  const trade = ud.trade || "counter";
  let lean = sit ? 0.12 : 0.10;
  let torsoY = 0;
  let headX = 0.14, headY = s * 0.08;
  let lSh = [-0.52, 0.18, 0.12], lEl = -0.78;
  let rSh = [-0.62, -0.18, -0.12], rEl = -0.86;
  if (trade === "clinic") {
    // Steady chart & instrument inspection kept tucked inside the clinic pane.
    lean = sit ? 0.08 : 0.06;
    headX = 0.22 + s * 0.04;
    headY = s2 * 0.09;
    lSh = [-0.46, 0.22, 0.12]; lEl = -0.96;
    rSh = [-0.52 + s2 * 0.07, -0.20, -0.10]; rEl = -1.04 + s * 0.06;
  } else if (trade === "grind") {
    // Circular brass mortar & pestle herb grinding.
    const a = now * 2.4 * rate + phase;
    const gx = Math.sin(a), gy = Math.cos(a);
    lean = sit ? 0.18 : 0.20;
    headX = 0.28 + gx * 0.03;
    headY = gy * 0.07;
    lSh = [-0.54, 0.28, 0.10]; lEl = -1.12;
    rSh = [-0.62 + gx * 0.14, -0.24 + gy * 0.12, -0.12]; rEl = -1.18 + gy * 0.12;
  } else if (trade === "pour") {
    // Milk tea / ladle pour with hold-and-return cycle.
    const tip = Math.max(0, Math.sin(now * 1.35 * rate + phase));
    lean = sit ? 0.10 : 0.12;
    headX = 0.18 + tip * 0.06;
    headY = s2 * 0.06;
    lSh = [-0.56, 0.26, 0.12]; lEl = -0.98;
    rSh = [-0.88 - tip * 0.32, -0.22, -0.16 - tip * 0.12]; rEl = -0.68 - tip * 0.22;
  } else if (trade === "chop") {
    // Siu-mei cleaver wind-up, sharp chop, and shoulder counter-twist.
    const cycle = (now * 1.8 * rate + phase) % (Math.PI * 2);
    const wind = cycle < 1.1 ? cycle / 1.1 : 0;
    const strike = cycle >= 1.1 && cycle < 2.0 ? (cycle - 1.1) / 0.9 : 0;
    const chop = strike > 0 ? Math.sin(strike * Math.PI) : 0;
    lean = (sit ? 0.14 : 0.16) + chop * 0.12 + wind * 0.03;
    torsoY = -chop * 0.09;
    headX = 0.16 + chop * 0.08;
    headY = 0.08 + s * 0.04;
    lSh = [-0.54, 0.22, 0.10]; lEl = -0.82;
    rSh = [-0.95 - wind * 0.30 + chop * 0.42, -0.16, -0.14]; rEl = -0.58 - wind * 0.24 + chop * 0.18;
  } else if (trade === "cut") {
    // Barber quick rhythmic scissor snips.
    const snip = Math.sin(now * 4.2 * rate + phase);
    lean = sit ? 0.08 : 0.10;
    headX = 0.12 + s * 0.03;
    headY = 0.10 + s2 * 0.06;
    lSh = [-0.62, 0.20, 0.12]; lEl = -0.84;
    rSh = [-0.86 + snip * 0.09, -0.18, -0.12]; rEl = -0.78 + snip * 0.14;
  } else if (trade === "make") {
    // Blanching / stirring / sorting with alternating pause.
    const work = Math.pow(Math.abs(Math.sin(now * 1.6 * rate + phase)), 0.65);
    const pause = Math.sin(now * 0.4 + phase) > 0.55 ? 0.28 : 1;
    lean = (sit ? 0.16 : 0.20) + work * 0.07 * pause;
    torsoY = -s * 0.07 * pause;
    headX = 0.26 + s2 * 0.05;
    headY = s * 0.08;
    lSh = [-0.66 - work * 0.18 * pause, 0.24, 0.12]; lEl = -1.04 - work * 0.14 * pause;
    rSh = [-0.74 - Math.sin(now * 1.6 * rate + phase + 0.9) * 0.22 * pause, -0.22, -0.12]; rEl = -1.00 - work * 0.12 * pause;
  } else if (trade === "sew") {
    // Rapid stitching / paper-folding cycle.
    const stitch = Math.sin(now * 3.6 * rate + phase);
    lean = sit ? 0.20 : 0.18;
    headX = 0.30 + stitch * 0.02;
    headY = stitch * 0.05;
    lSh = [-0.46, 0.24, 0.10]; lEl = -1.12;
    rSh = [-0.48 + stitch * 0.12, -0.22, -0.10]; rEl = -1.08 + stitch * 0.14;
  } else if (trade === "splice") {
    // Electrical / hardware bench repair & wire twisting.
    const twist = Math.sin(now * 2.1 * rate + phase);
    lean = sit ? 0.10 : 0.06;
    headX = 0.12 - twist * 0.04;
    headY = twist * 0.08;
    lSh = [-0.56, 0.24, 0.14]; lEl = -0.88;
    rSh = [-0.68 + twist * 0.10, -0.24, -0.14]; rEl = -0.78 + twist * 0.18;
  } else if (trade === "ledger") {
    // Abacus / ledger tallying.
    const tap = Math.sin(now * 2.6 * rate + phase2);
    lean = sit ? 0.14 : 0.10;
    headX = 0.22 + tap * 0.02;
    headY = s * 0.10;
    lSh = [-0.46, 0.26, 0.10]; lEl = -1.02;
    rSh = [-0.42 + tap * 0.10, -0.20, -0.10]; rEl = -0.92 + tap * 0.10;
  } else if (trade === "elder") {
    // Calm mahjong parlor watch & occasional tea sip.
    const sip = Math.max(0, Math.sin(now * 0.65 * rate + phase) - 0.55) / 0.45;
    lean = sit ? 0.06 : 0.04;
    headX = 0.08 - sip * 0.06;
    headY = s * 0.18;
    lSh = [-0.36, 0.22, 0.10]; lEl = -0.72;
    rSh = [-0.40 - sip * 0.48, -0.22, -0.10]; rEl = -0.74 - sip * 0.42;
  } else {
    const work = Math.pow(Math.abs(s2), 0.65);
    lean = (sit ? 0.10 : 0.08) + work * 0.05;
    headX = 0.14 + s * 0.04;
    headY = s2 * 0.10;
    lSh = [-0.36, 0.18, 0.10]; lEl = -0.58;
    rSh = [-0.60 - work * 0.16, -0.20, -0.10]; rEl = -0.88 - work * 0.10;
  }
  pack.spine.rotation.set(lean + breath * 0.016, torsoY, s * (sit ? 0.012 : 0.022));
  pack.head.rotation.set(headX + breath * 0.02, headY, 0);
  pack.lShoulder.rotation.set(lSh[0], lSh[1], lSh[2]);
  pack.lElbow.rotation.x = lEl;
  pack.rShoulder.rotation.set(rSh[0], rSh[1], rSh[2]);
  pack.rElbow.rotation.x = rEl;
  if (pack.mouth && ud.talkAmp > 0.02) {
    const baseM = 0.48 * 0.032 * (pack.spec && pack.spec.build && pack.spec.build.isChild ? 1.18 : 1.0);
    pack.mouth.scale.y = baseM * (1 + ud.talkAmp * 0.75);
  }
}

function updateCharacterAnimation(charGroup, animId, elapsed, dt) {
  const pack = (charGroup && (charGroup.studio || charGroup.userData)) || charGroup;
  if (!pack || !pack.pelvis) return;
  const clip = STUDIO_CLIP[animId] || animId || "idle";
  const still = !(pack.stepDist > 0.001);
  const march = clip === "walk" || clip === "run" || clip === "chase" || clip === "flee" || clip === "umbrella_rain";
  const stopClip = clip === "walk" || clip === "run" || clip === "umbrella_rain";
  if (march && typeof pack.gaitPhase === "number" && (stopClip || !still)) pack.stepPhase = pack.gaitPhase;
  else pack.stepPhase = (!still && clip !== "ride_bike" && typeof pack.gaitPhase === "number") ? pack.gaitPhase : null;
  pack.carryCount = pack.carryCount || 1;
  pack.carrySubMode = pack.carrySubMode || "walk";
  const t = (elapsed || 0) + (pack.phaseOffset || 0);
  studioPoseCharacter(pack, clip, t);
  if (clip === "idle") {
    const breath = Math.sin(t * 1.5) * 0.012;
    pack.spine.rotation.x = breath;
    pack.pelvis.position.y = pack.basePelvisY + breath * 0.4;
  } else if (clip === "idle_sit") {
    const h = pack.hScale || 1;
    const breath = Math.sin(t * 1.4) * 0.014;
    seatStudioStool(pack, h);
    pack.lHip.rotation.set(-1.45, 0.12, 0.1); pack.lKnee.rotation.x = 1.45;
    pack.rHip.rotation.set(-1.45, -0.12, -0.1); pack.rKnee.rotation.x = 1.45;
    pack.spine.rotation.x = 0.04 + breath;
    pack.lShoulder.rotation.set(-0.42, 0.12, 0.14); pack.lElbow.rotation.x = -0.58;
    pack.rShoulder.rotation.set(-0.42, -0.12, -0.14); pack.rElbow.rotation.x = -0.58;
  }
  if (clip === "carry_load" && pack.showCargo !== true) {
    pack.cargoHolder.visible = false;
    if (pack.showProps !== false) {
      pack.leftProp.visible = true;
      pack.rightProp.visible = true;
    }
  }
  if (stopClip) settleStop(pack, dt || 0.016);
  else if (still && march) {
    pack.lHip.rotation.x = 0;
    pack.rHip.rotation.x = 0;
    pack.lKnee.rotation.x = 0;
    pack.rKnee.rotation.x = 0;
    pack.pelvis.position.y = pack.basePelvisY;
  }
  const ud = charGroup && charGroup.userData;
  if (ud && (ud.keeper || ud.post)) applyKeeperTradePose(pack, ud, elapsed || 0);
  else if (ud) applyWalkerActPose(pack, ud, elapsed || 0);
  if (pack._gesture) pack._gestureHold = pack._gesture;
  const gw = pack.gestureW || 0;
  const gesture = pack._gesture || (gw > 0.01 ? pack._gestureHold : "");
  if (gesture && gw > 0.01) applyWaveOverlay(pack, t, gw, gesture === "wave_sit");
  // A seated receiver stays on the chair. The neck and the head carry the look.
  if (!(pack.lookFresh > (elapsed || 0) - 0.12)) pack.look = 0;
  const look = pack.look || 0;
  if (look) {
    pack.spine.rotation.y += look * 0.35;
    if (pack.neck) pack.neck.rotation.y += look * 0.5;
    pack.head.rotation.y += look * 0.4;
  }
  pack.prevClip = clip;
}

function studioSpecOf(wear) {
  const id = wear && wear.studioId;
  if (id && STUDIO_BY_ID[id]) return STUDIO_BY_ID[id];
  return STUDIO_BY_ID.boss_cheung || CHARACTER_SPECS[0];
}

function figContactMesh(height) {
  if (!figContactMesh.geo) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grd.addColorStop(0, "rgba(24,18,14,0.4)");
    grd.addColorStop(0.45, "rgba(24,18,14,0.14)");
    grd.addColorStop(1, "rgba(24,18,14,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    figContactMesh.geo = new THREE.CircleGeometry(0.5, 18);
    mat.userData.figContact = 1;
    figContactMesh.mat = mat;
  }
  const mesh = new THREE.Mesh(figContactMesh.geo, figContactMesh.mat);
  mesh.name = "figContact";
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  const h = height || 1;
  mesh.scale.set(1.05 * h, 0.72 * h, 1);
  mesh.renderOrder = 2;
  return mesh;
}

// Cloth and skin take the alley grade: the same sun tint, the cool shade,
// and the lamp wrap the walls already use. A polished voxel reads as plastic.
function gradeFigureMat(mat) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData.figLit) return;
  const grade = mat.userData.streetGrade;
  if (grade === "ride" || grade === "glass") return;
  mat.userData.figLit = 1;
  const metal = mat.metalness || 0;
  const glassy = !!(mat.transparent && mat.opacity < 0.92) || mat.roughness < 0.4;
  if (!glassy && metal < 0.22 && mat.roughness < 0.86) mat.roughness = 0.86;
  else if (!glassy && metal >= 0.22 && mat.roughness < 0.48) mat.roughness = 0.48;
  if (!grade) mat.userData.streetGrade = "figure";
  __bus.quietBodyLight(mat);
}

function clipStudio(fig) {
  fig.traverse(function (obj) {
    if (!obj.isMesh) return;
    const contact = obj.name === "figContact";
    obj.castShadow = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let glassy = contact;
    for (let i = 0; i < mats.length; i++) {
      if (!mats[i]) continue;
      if (mats[i].transparent && mats[i].opacity < 0.92) glassy = true;
      mats[i].clippingPlanes = __bus.clips;
      gradeFigureMat(mats[i]);
    }
    // The street shadow is the buildings'. People receive it so an alley
    // shades them, and they do not write a stale blot into that map.
    obj.receiveShadow = !glassy;
  });
}

function legacyJoint() {
  return {
    rotation: { x: 0, y: 0, z: 0, set: function (x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } },
    position: { x: 0, y: 0, z: 0, set: function (x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } },
    scale: { x: 1, y: 1, z: 1, set: function () {}, setScalar: function () {} },
    visible: false
  };
}

function legacyLimb(restZ) {
  const limb = legacyJoint();
  limb.pivot = legacyJoint();
  limb.knee = legacyJoint();
  limb.ankle = legacyJoint();
  limb.elbow = legacyJoint();
  limb.spread = legacyJoint();
  limb.hand = legacyJoint();
  limb.restZ = restZ || 0;
  return limb;
}

function legacyRig(anchor) {
  return {
    hip: anchor,
    head: legacyJoint(),
    torso: legacyJoint(),
    legL: legacyLimb(0),
    legR: legacyLimb(0),
    armL: legacyLimb(-0.12),
    armR: legacyLimb(0.12),
    bag: null, pole: null, brolly: null, basket: null,
    bucketPivots: null, fan: null, cig: null, mouth: null,
    fanHand: null, cigHand: null, stick: null,
    prop: null, gait: "walk", apron: false, skirted: false, habit: null, brollyYaw: 0
  };
}

function studioClipFor(fig) {
  const s = fig.studio;
  const ud = fig.userData || {};
  if (s.bike) return "ride_bike";
  if (s.asleep) return "drunk_sleep";
  if (ud.rider) return s.clip || "walk";
  if (ud.keeper || ud.post) {
    const sit = ud.stance === "sit";
    if (sit) return "work_sit";
    if (ud.stance === "idle") return "idle_stand";
    return "work_stand";
  }
  if (ud.flee) return "run";
  if (ud.gang || ud.act === "guard") return "fight";
  if (ud.role === "run") return (__bus.heat.phase === "chase" && (ud.speed || 0) > 0.3) ? "being_chased" : "fight";
  if (ud.role === "shove" || ud.role === "follow") return (__bus.heat.phase === "chase" && (ud.speed || 0) > 0.3) ? "chasing" : "fight";
  if (ud.roof) {
    // The step length is only written once a stride clip is already playing,
    // so waiting for it left them on the standing pose while the roof moved them.
    const moving = ud.roofMoving || 0;
    const group = ud.roof.group;
    if (group && group.mode === "chase" && moving > 0.45) {
      const it = group.kids[group.it];
      return fig === it ? "chasing" : "being_chased";
    }
    if (moving > 0.4) return "walk";
    if (ud.play === "fight") return "fight";
    if (ud.play === "sit") return "idle_sit";
    return "work_stand";
  }
  if (ud.errand) return ud.stance === "sit" ? "idle_sit" : "idle_stand";
  const moving = ud.ease || 0;
  if (ud.role === "drunk") return "drunk_sway";
  // Stagger umbrella opening/closing per walker with hysteresis so the whole street
  // does not snap canopies open or closed on the exact same frame.
  const seed = ((ud.who || 1) * 0.6180339887) % 1;
  const openAt = 0.06 + seed * 0.14;
  const rainUp = ud._rainUp ? (__bus.wxNow.rain > openAt - 0.03) : (__bus.wxNow.rain > openAt);
  ud._rainUp = rainUp;
  if (rainUp) return "umbrella_rain";
  const finishing = (s.plantW || 0) > 0.06;
  const stepping = (s.stepDist || 0) > 0.004;
  // Ease remembers that they meant to walk. Without a real step that holds
  // the last stride and the body freezes where the lane stopped them.
  if (stepping && moving > 0.55 && (ud.speed || 0) > 1.35) return "run";
  if (finishing && s.prevClip === "run" && (ud.speed || 0) > 1.1) return "run";
  if (stepping || finishing) return "walk";
  return "idle_stand";
}

// A greeting, a shopkeeper's wave, and a child waving are an arm layer.
// The legs stay on the clip above, and the arm eases off when the moment ends.
function studioGesture(fig) {
  const s = fig.studio;
  const ud = fig.userData || {};
  if (!s || s.bike || s.asleep || ud.rider || ud.flee || ud.gang || ud.act === "guard") return "";
  if (ud.role === "run" || ud.role === "shove" || ud.role === "follow") return "";
  if (ud.keeper || ud.post) {
    const post = ud.post;
    const t = performance.now() * 0.001;
    const waving = post && (post.playerWave || t < (post.greetUntil || 0));
    if (!waving) return "";
    return ud.stance === "sit" ? "wave_sit" : "wave_stand";
  }
  if (ud.roof) {
    if ((ud.roofMoving || 0) > 0.4) return "";
    return ud.play === "wave" ? "wave_stand" : "";
  }
  if ((s.wave || 0) > 0.02 || ud.act === "greet") return ud.stance === "sit" ? "wave_sit" : "wave_stand";
  return "";
}

function gaitStride(clip, pack, scale) {
  const build = pack.spec && pack.spec.build;
  const h = (build && build.height) || 1;
  const sc = scale || FIG_SCALE;
  const carrySub = clip === "carry_object" ? (pack.carrySubMode || "walk") : "";
  const carryN = clip === "carry_object" ? Math.max(1, Math.min(5, pack.carryCount || 1)) : 0;
  const key = clip + "|" + h + "|" + sc.toFixed(3) + "|" + carrySub + "|" + carryN;
  const cached = gaitStrideCache.get(key);
  if (cached !== undefined) return cached;
  const L1 = 0.39 * h;
  const L2 = 0.39 * h;
  let pose = null;
  if (clip === "walk") {
    pose = (p) => ({
      hip: Math.sin(p) * 0.56,
      knee: Math.max(0, -Math.cos(p) * 0.65),
      pitch: 0
    });
  } else if (clip === "run") {
    pose = (p) => ({
      hip: Math.sin(p) * 0.95,
      knee: Math.max(0.1, -Math.cos(p) * 1.15),
      pitch: 0.22
    });
  } else if (clip === "chasing") {
    pose = (p) => ({
      hip: Math.sin(p) * 1.0,
      knee: Math.max(0.1, -Math.cos(p) * 1.2),
      pitch: 0.28
    });
  } else if (clip === "being_chased") {
    pose = (p) => ({
      hip: Math.sin(p) * 0.98,
      knee: Math.max(0.1, -Math.cos(p) * 1.2),
      pitch: 0.16
    });
  } else if (clip === "umbrella_rain") {
    pose = (p) => ({
      hip: Math.sin(p) * 0.52,
      knee: 0.12 + Math.max(0, -Math.cos(p) * 0.72),
      pitch: 0
    });
  } else if (clip === "carry_object" && carrySub === "walk") {
    const strain = (carryN - 1) / 4;
    const baseKnee = 0.14 + strain * 0.42;
    const amp = 0.48 - strain * 0.20;
    const center = -baseKnee * 0.55;
    const kneeAmp = 0.52 - strain * 0.14;
    pose = (p) => ({
      hip: center + Math.sin(p) * amp,
      knee: baseKnee + Math.max(0, -Math.cos(p) * kneeAmp),
      pitch: 0
    });
  }
  let res = 0;
  if (pose) {
    let zMin = Infinity;
    let zMax = -Infinity;
    for (let i = 0; i < 24; i++) {
      const q = pose((i / 24) * Math.PI * 2);
      const a = q.pitch + q.hip;
      const z = -(L1 * Math.sin(a) + L2 * Math.sin(a + q.knee));
      if (z < zMin) zMin = z;
      if (z > zMax) zMax = z;
    }
    res = Math.max(0.25, (zMax - zMin) * 2 * sc);
  }
  gaitStrideCache.set(key, res);
  return res;
}

function poseStudioCast(now, dt) {
  const step = dt > 0 ? Math.min(0.05, dt) : 0.016;
  const seen = poseStudioCast.seen || (poseStudioCast.seen = new Set());
  seen.clear();
  function take(fig) {
    if (!fig || !fig.studio) return;
    const ud = fig.userData;
    let dozing = !!(ud && ud.doze);
    if (fig.visible && (dozing || fig.updateMatrixWorld === __bus.stillMatrixWorld)) {
      __bus.wakeFigure(fig);
      dozing = false;
    }
    if (!fig.visible && !dozing) return;
    if (seen.has(fig)) return;
    seen.add(fig);
    const pack = fig.studio;
    const p = fig.position;
    let dist = 0;
    // The walk is chosen from this length. Measuring it after the choice
    // left a moving body on the standing pose.
    if (pack.stepX != null) {
      dist = Math.hypot(p.x - pack.stepX, p.z - pack.stepZ);
      // A spawn or a lane snap is not a step.
      if (dist > 1.5) dist = 0;
    }
    pack.stepDist = dist;
    const clip = studioClipFor(fig);
    pack.clip = clip;
    const anchor = pack.cargoAnchor;
    if (anchor && !dozing) {
      anchor.position.set(0, -0.04, 0.24);
      anchor.rotation.set(-0.2, 0, 0);
    }
    const stride = gaitStride(clip, pack, fig.scale.x || FIG_SCALE);
    if (stride > 0) {
      pack.gaitCycle = ((pack.gaitCycle || 0) + dist / stride) % 1;
      pack.gaitPhase = pack.gaitCycle * Math.PI * 2 + (pack.phaseOffset || 0);
    } else pack.gaitPhase = null;
    pack.stepX = p.x;
    pack.stepZ = p.z;
    // A hidden body keeps the step it is on, and poses again from that phase.
    if (dozing) return;
    const gesture = studioGesture(fig);
    pack._gesture = gesture;
    if (ud && ud.errand) pack.gestureW = gesture ? Math.max(0, Math.min(1, pack.wave || 0)) : 0;
    else {
      const target = gesture ? 1 : 0;
      const cur = pack.gestureW || 0;
      pack.gestureW = cur + (target - cur) * Math.min(1, step * 8);
      if (pack.gestureW < 0.015) pack.gestureW = 0;
    }
    updateCharacterAnimation(fig, clip, now, step);
  }
  for (let i = 0; i < __bus.walkers.length; i++) take(__bus.walkers[i]);
  for (let i = 0; i < __bus.keepers.length; i++) take(__bus.keepers[i]);
  for (let i = 0; i < __bus.roofKids.length; i++) take(__bus.roofKids[i]);
  for (let i = 0; i < __bus.alleyHeat.length; i++) take(__bus.alleyHeat[i].fig);
  if (__bus.alleySleep) for (let i = 0; i < __bus.alleySleep.length; i++) take(__bus.alleySleep[i].fig);
  for (let i = 0; i < __bus.gangFight.length; i++) take(__bus.gangFight[i].fig);
  if (typeof __bus.run !== "undefined" && __bus.run) {
    take(__bus.run.rider);
    const jobs = __bus.run.jobs || [];
    for (let i = 0; i < jobs.length; i++) take(jobs[i].fig);
  }
  if (__bus.traffic && __bus.traffic.forEach) {
    __bus.traffic.forEach(function (root) {
      const ride = root.userData && root.userData.ride;
      if (ride && ride.rider) take(ride.rider);
    });
  }
}


function dressHead(portrait, wear, matOf) {
  const spec = studioSpecOf(wear || {});
  const rig = studioBuildCharacter(spec, { headOnly: true });
  const neck = rig.neck;
  const head = rig.head;
  neck.position.set(0, -head.position.y, 0);
  neck.traverse(function (obj) {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    if (matOf) {
      if (Array.isArray(obj.material)) obj.material = obj.material.map(matOf);
      else obj.material = matOf(obj.material);
    }
  });
  portrait.add(neck);
}


function playerWear() {
  if (!playerWear.picked) {
    playerWear.picked = wearCopy(STUDIO.kwok, { gait: "walk", role: null, prop: null });
  }
  return playerWear.picked;
}

function wearCopy(src, extra) {
  const wear = {};
  for (const k in src) wear[k] = src[k];
  if (extra) for (const k in extra) wear[k] = extra[k];
  return wear;
}

function studioPick(list, n) {
  const i = ((n % list.length) + list.length) % list.length;
  return STUDIO[list[i]];
}

function folkStub(wear) {
  return {
    prop: wear.prop || null,
    habit: wear.habit || null,
    gait: wear.gait || "walk",
    skirted: wear.skirt !== false && (!!wear.skirt || ((wear.hair === "bob" || wear.hair === "bun") && (wear.scale || 1) >= 0.85))
  };
}

    this.context.expose({
      studioBuildCharacter: { get: () => studioBuildCharacter, enumerable: true, configurable: true },
      createHandProp: { get: () => createHandProp, enumerable: true, configurable: true },
      createKowloonRedStool: { get: () => createKowloonRedStool, enumerable: true, configurable: true },
      resetRigPose: { get: () => resetRigPose, enumerable: true, configurable: true },
      ensureRigGoodsBike: { get: () => ensureRigGoodsBike, enumerable: true, configurable: true },
      updateCharacterAnimation: { get: () => updateCharacterAnimation, enumerable: true, configurable: true },
      gradeFigureMat: { get: () => gradeFigureMat, enumerable: true, configurable: true },
      poseStudioCast: { get: () => poseStudioCast, enumerable: true, configurable: true },
      playerWear: { get: () => playerWear, enumerable: true, configurable: true },
      wearCopy: { get: () => wearCopy, enumerable: true, configurable: true },
      studioPick: { get: () => studioPick, enumerable: true, configurable: true },
      folkStub: { get: () => folkStub, enumerable: true, configurable: true },
      FIG_SCALE: { get: () => FIG_SCALE, set: (v) => { FIG_SCALE = v; }, enumerable: true, configurable: true },
      WALK_EYE: { get: () => WALK_EYE, set: (v) => { WALK_EYE = v; }, enumerable: true, configurable: true },
      CHARACTER_SPECS: { get: () => CHARACTER_SPECS, set: (v) => { CHARACTER_SPECS = v; }, enumerable: true, configurable: true },
      ANIMATION_STATES: { get: () => ANIMATION_STATES, set: (v) => { ANIMATION_STATES = v; }, enumerable: true, configurable: true },
      STUDIO: { get: () => STUDIO, set: (v) => { STUDIO = v; }, enumerable: true, configurable: true },
      STUDIO_STREET: { get: () => STUDIO_STREET, set: (v) => { STUDIO_STREET = v; }, enumerable: true, configurable: true },
      STUDIO_GANG: { get: () => STUDIO_GANG, set: (v) => { STUDIO_GANG = v; }, enumerable: true, configurable: true },
      STUDIO_KIDS: { get: () => STUDIO_KIDS, set: (v) => { STUDIO_KIDS = v; }, enumerable: true, configurable: true },
      outfits: { get: () => outfits, set: (v) => { outfits = v; }, enumerable: true, configurable: true },
      CarryStackManager: { get: () => CarryStackManager, set: (v) => { CarryStackManager = v; }, enumerable: true, configurable: true },
      THIGH_L: { get: () => THIGH_L, set: (v) => { THIGH_L = v; }, enumerable: true, configurable: true },
      SHIN_L: { get: () => SHIN_L, set: (v) => { SHIN_L = v; }, enumerable: true, configurable: true },
      figGeo: { get: () => figGeo, set: (v) => { figGeo = v; }, enumerable: true, configurable: true },
      addTangents: { get: () => addTangents, enumerable: true, configurable: true },
      clothMat: { get: () => clothMat, enumerable: true, configurable: true },
      figMesh: { get: () => figMesh, enumerable: true, configurable: true },
      blobMat: { get: () => blobMat, set: (v) => { blobMat = v; }, enumerable: true, configurable: true },
      UMBRELLA: { get: () => UMBRELLA, set: (v) => { UMBRELLA = v; }, enumerable: true, configurable: true },
      unitBoxGeo: { get: () => unitBoxGeo, set: (v) => { unitBoxGeo = v; }, enumerable: true, configurable: true },
      releaseCarryTier: { get: () => releaseCarryTier, enumerable: true, configurable: true },
      createKowloonCharacter: { get: () => createKowloonCharacter, enumerable: true, configurable: true },
      studioSpecOf: { get: () => studioSpecOf, enumerable: true, configurable: true },
      clipStudio: { get: () => clipStudio, enumerable: true, configurable: true },
      legacyRig: { get: () => legacyRig, enumerable: true, configurable: true },
      dressHead: { get: () => dressHead, enumerable: true, configurable: true }
    });
    this._api = {
      studioBuildCharacter,
      createHandProp,
      createKowloonRedStool,
      resetRigPose,
      ensureRigGoodsBike,
      updateCharacterAnimation,
      gradeFigureMat,
      poseStudioCast,
      playerWear,
      wearCopy,
      studioPick,
      folkStub
    };
    Object.defineProperties(this, {
      FIG_SCALE: { get: () => FIG_SCALE, set: (v) => { FIG_SCALE = v; }, enumerable: true, configurable: true },
      WALK_EYE: { get: () => WALK_EYE, set: (v) => { WALK_EYE = v; }, enumerable: true, configurable: true },
      CHARACTER_SPECS: { get: () => CHARACTER_SPECS, set: (v) => { CHARACTER_SPECS = v; }, enumerable: true, configurable: true },
      ANIMATION_STATES: { get: () => ANIMATION_STATES, set: (v) => { ANIMATION_STATES = v; }, enumerable: true, configurable: true },
      STUDIO: { get: () => STUDIO, set: (v) => { STUDIO = v; }, enumerable: true, configurable: true },
      STUDIO_STREET: { get: () => STUDIO_STREET, set: (v) => { STUDIO_STREET = v; }, enumerable: true, configurable: true },
      STUDIO_GANG: { get: () => STUDIO_GANG, set: (v) => { STUDIO_GANG = v; }, enumerable: true, configurable: true },
      STUDIO_KIDS: { get: () => STUDIO_KIDS, set: (v) => { STUDIO_KIDS = v; }, enumerable: true, configurable: true },
      outfits: { get: () => outfits, set: (v) => { outfits = v; }, enumerable: true, configurable: true },
      CarryStackManager: { get: () => CarryStackManager, set: (v) => { CarryStackManager = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
THIGH_L = 0.42, SHIN_L = 0.4, UPPER_L = 0.28, FORE_L = 0.26;
FIG_SCALE = 0.82;
// Eye of a standing resident, metres above the feet, after the figure is
// scaled to the shopfronts. The hip rests on a leg whose knee is still soft.
WALK_EYE = (function () {
  const knee = 0.06, lean = 0.035;
  const hip = THIGH_L + SHIN_L * Math.cos(knee) + 0.04;
  const eye = hip + 0.65 * Math.cos(lean) - 0.02 * Math.sin(lean);
  return eye * FIG_SCALE;
})();
// Centimetre voxels. The rig still bends at the same joints, so a squat and a
// carried pole keep their places. The whole figure is scaled to the lanes.
cuffGeo = new THREE.BoxGeometry(0.1, 0.028, 0.1);
collarGeo = new THREE.BoxGeometry(0.2, 0.04, 0.12);
bandGeo = new THREE.BoxGeometry(0.12, 0.03, 0.12);
figGeo = {
  head: new THREE.BoxGeometry(0.22, 0.24, 0.2),
  neck: new THREE.BoxGeometry(0.09, 0.1, 0.09),
  torso: new THREE.BoxGeometry(0.32, 0.46, 0.18),
  pelvis: new THREE.BoxGeometry(0.26, 0.14, 0.16),
  skirt: new THREE.BoxGeometry(0.38, 0.52, 0.26),
  thigh: new THREE.BoxGeometry(0.12, THIGH_L, 0.12),
  shin: new THREE.BoxGeometry(0.1, SHIN_L, 0.1),
  upper: new THREE.BoxGeometry(0.09, UPPER_L, 0.09),
  fore: new THREE.BoxGeometry(0.08, FORE_L, 0.08),
  joint: new THREE.BoxGeometry(1.2, 1.2, 1.2),
  belt: new THREE.BoxGeometry(0.3, 0.045, 0.18),
  buckle: new THREE.BoxGeometry(0.04, 0.026, 0.012),
  suspender: new THREE.BoxGeometry(0.022, 0.36, 0.016),
  hand: new THREE.BoxGeometry(0.07, 0.06, 0.05),
  slipper: new THREE.BoxGeometry(0.1, 0.045, 0.2),
  shoe: new THREE.BoxGeometry(0.11, 0.06, 0.22),
  sole: new THREE.BoxGeometry(0.11, 0.02, 0.22),
  thong: new THREE.BoxGeometry(0.05, 0.012, 0.04),
  hairCrown: new THREE.BoxGeometry(0.24, 0.08, 0.22),
  hairBack: new THREE.BoxGeometry(0.24, 0.16, 0.06),
  fringe: new THREE.BoxGeometry(0.22, 0.06, 0.05),
  bun: new THREE.BoxGeometry(0.1, 0.1, 0.1),
  cap: new THREE.BoxGeometry(0.26, 0.1, 0.24),
  brim: new THREE.BoxGeometry(0.2, 0.02, 0.12),
  eye: new THREE.BoxGeometry(0.048, 0.026, 0.012),
  iris: new THREE.BoxGeometry(0.026, 0.02, 0.008),
  pupil: new THREE.BoxGeometry(0.012, 0.012, 0.006),
  speck: new THREE.BoxGeometry(0.007, 0.007, 0.005),
  nose: new THREE.BoxGeometry(0.028, 0.046, 0.026),
  jaw: new THREE.BoxGeometry(0.15, 0.052, 0.042),
  ear: new THREE.BoxGeometry(0.026, 0.062, 0.04),
  brow: new THREE.BoxGeometry(0.05, 0.011, 0.012),
  mouth: new THREE.BoxGeometry(0.064, 0.012, 0.012),
  finger: new THREE.BoxGeometry(0.015, 0.036, 0.015),
  thumb: new THREE.BoxGeometry(0.016, 0.028, 0.015),
  toeCap: new THREE.BoxGeometry(0.088, 0.028, 0.052),
  heel: new THREE.BoxGeometry(0.086, 0.036, 0.046),
  shoulder: new THREE.BoxGeometry(0.09, 0.08, 0.15),
  placket: new THREE.BoxGeometry(0.016, 0.28, 0.014),
  lapel: new THREE.BoxGeometry(0.052, 0.068, 0.016),
  pocket: new THREE.BoxGeometry(0.062, 0.052, 0.016),
  kneeCap: new THREE.BoxGeometry(0.104, 0.038, 0.096),
  bulk: new THREE.BoxGeometry(0.108, 0.13, 0.108),
  wrist: new THREE.BoxGeometry(0.07, 0.026, 0.058),
  hairStep: new THREE.BoxGeometry(0.18, 0.042, 0.16),
  sideburn: new THREE.BoxGeometry(0.038, 0.1, 0.068),
  skirtHem: new THREE.BoxGeometry(0.42, 0.055, 0.3),
  skirtWaist: new THREE.BoxGeometry(0.33, 0.042, 0.23),
  pleat: new THREE.BoxGeometry(0.026, 0.34, 0.016),
  rim: new THREE.BoxGeometry(0.22, 0.018, 0.18),
  flap: new THREE.BoxGeometry(0.1, 0.038, 0.014),
  sack: new THREE.BoxGeometry(0.14, 0.16, 0.1),
  handle: new THREE.BoxGeometry(0.09, 0.02, 0.02),
  basket: new THREE.BoxGeometry(0.2, 0.1, 0.16),
  veg: new THREE.BoxGeometry(1, 1, 1),
  pole: new THREE.BoxGeometry(0.03, 0.03, 1.08),
  rope: new THREE.BoxGeometry(0.012, 0.46, 0.012),
  bucket: new THREE.BoxGeometry(0.13, 0.14, 0.13),
  shaft: new THREE.BoxGeometry(0.02, 0.56, 0.02),
  canopy: new THREE.BoxGeometry(0.72, 0.07, 0.72),
  rib: new THREE.BoxGeometry(0.012, 0.36, 0.012),
  finial: new THREE.BoxGeometry(1, 1, 1),
  blob: new THREE.BoxGeometry(0.34, 0.34, 0.01),
  fan: new THREE.BoxGeometry(0.16, 0.18, 0.016),
  cig: new THREE.BoxGeometry(0.008, 0.008, 0.05),
  towel: new THREE.BoxGeometry(0.07, 0.2, 0.028)
};
Object.keys(figGeo).forEach(function (k) { addTangents(figGeo[k]); });
[cuffGeo, collarGeo, bandGeo].forEach(addTangents);
figCloth = {};
eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf3efe8, roughness: 0.45, clippingPlanes: __bus.clips });
irisMat = new THREE.MeshStandardMaterial({ color: 0x2c1c12, roughness: 0.4, metalness: 0.04, clippingPlanes: __bus.clips });
pupilMat = new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 0.3, clippingPlanes: __bus.clips });
eyeWhite.userData.streetGrade = irisMat.userData.streetGrade = pupilMat.userData.streetGrade = "figure";
catchMat = new THREE.MeshBasicMaterial({ color: 0xfffaf4, clippingPlanes: __bus.clips });
lipMat = clothMat(0xb06a62, 0.55);
mouthDark = clothMat(0x3a2428, 0.55);
toothMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.42, metalness: 0, clippingPlanes: __bus.clips });
toothMat.userData.streetGrade = "figure";
lipDeep = clothMat(0x7a403c, 0.5);
nostrilMat = clothMat(0x5c382c, 0.7);
buckleMat = clothMat(0xd9d3c6, 0.35);
apronMat = clothMat(0xefe8dc, 0.94, "cloth");
apronHemMat = clothMat(0xd2c4ae, 0.96, "cloth");
bambooMat = clothMat(0x3a2c20, 0.96);
ropeMat = clothMat(0x6a5844, 0.92);
capMat = clothMat(0x32383c, 0.72);
vegGreen = clothMat(0x3f6a38, 0.86);
vegOrange = clothMat(0xc46a30, 0.8);
soleMat = clothMat(0x141210, 0.9);
bucketMetal = new THREE.MeshStandardMaterial({ color: 0x3a3c38, roughness: 0.86, metalness: 0.08, clippingPlanes: __bus.clips });
bucketRed = new THREE.MeshStandardMaterial({ color: 0x7a2822, roughness: 0.84, metalness: 0.04, clippingPlanes: __bus.clips });
shaftMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.62, metalness: 0.22, clippingPlanes: __bus.clips });
bucketMetal.userData.streetGrade = bucketRed.userData.streetGrade = shaftMat.userData.streetGrade = "figure";
blobMat = new THREE.MeshBasicMaterial({
  color: 0x12100e, transparent: true, opacity: 0.18, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  clippingPlanes: __bus.clips
});
bagMats = [0xb7c8c0, 0x9a1816, 0x244e62, 0xc8c4b4].map(color => {
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.78, metalness: 0.02, transparent: true, opacity: 0.8,
    clippingPlanes: __bus.clips
  });
  mat.userData.streetGrade = "figure";
  return mat;
});
figCloth.stripe = wearTex(function (g) {
  g.fillStyle = "#e2dbd0";
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#6a7b88";
  g.fillRect(0, 4, 64, 12);
  g.fillRect(0, 36, 64, 12);
  g.fillStyle = "rgba(28,36,44,0.16)";
  g.fillRect(0, 4, 64, 1);
  g.fillRect(0, 15, 64, 1);
  g.fillRect(0, 36, 64, 1);
  g.fillRect(0, 47, 64, 1);
});
figCloth.check = wearTex(function (g) {
  g.fillStyle = "#e6dfd2";
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#c5cdd0";
  g.fillRect(32, 0, 32, 32);
  g.fillRect(0, 32, 32, 32);
  g.fillStyle = "#3c4a58";
  g.fillRect(0, 0, 64, 2);
  g.fillRect(0, 0, 2, 64);
  g.fillRect(0, 30, 64, 3);
  g.fillRect(30, 0, 3, 64);
});
(function rwbBag() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const g = c.getContext("2d");
  ["#c4372f", "#f3f0e8", "#1d4e8a", "#f3f0e8"].forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(0, i * 16, 64, 16);
  });
  g.strokeStyle = "rgba(20,16,12,0.28)";
  g.lineWidth = 1;
  for (let x = 2; x < 64; x += 4) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 64);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, color: 0xffffff, roughness: 0.84, metalness: 0,
    transparent: true, opacity: 0.94, clippingPlanes: __bus.clips
  });
  mat.userData.streetGrade = "figure";
  bagMats.push(mat);
})();
cigPaper = new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.72, metalness: 0, clippingPlanes: __bus.clips });
cigPaper.userData.streetGrade = "figure";
hairMats = {
  short: clothMat(0x1a1512, 0.92, "hair"),
  bob: clothMat(0x221816, 0.9, "hair"),
  bun: clothMat(0x2e1c18, 0.88, "hair"),
  grey: clothMat(0x726c66, 0.85, "hair")
};
skinMats = [0xc9956c, 0xb07d56, 0x8f6244, 0xd4a882, 0xa36e4c].map((c, i) => clothMat(c, 1, i === 3 ? "skinAged" : "skin"));
// One centimetre, shared by the head, the clothes and the things they carry.
// Runs of the same block become one face, so a person stays a handful of draws.
VOX = 0.01;
// A rain umbrella sized to the figure, before FIG_SCALE. An adult is about
// 1.7 m here and ends up near 1.4 m tall, so a 1.04 m canopy becomes about
// 85 cm in the street: wide enough to cover the head even though the shaft
// sits beside it, with the rim a few centimetres above the hair.
UMBRELLA = { R: 0.52, rise: 0.16, sag: 0.048, thick: 0.016, gores: 8, shaft: 0.56 };
skullCells = occupy(skullRecipe);
parts = {
  skull: geoFrom(skullCells, false),
  short: geoFrom(outside(hairShort, skullCells), false),
  bob: geoFrom(outside(hairBob, skullCells), false),
  bun: geoFrom(outside(hairBun, skullCells), false),
  grey: geoFrom(outside(hairGrey, skullCells), false),
  cap: geoFrom(outside(capRecipe, skullCells), false),
  burns: geoFrom(outside(burnRecipe, skullCells), false),
  lips: geoFrom(occupy(lipRecipe), false),
  torso: part(torsoRecipe, true),
  pelvis: part(pelvisRecipe, true),
  neck: part(neckRecipe, true),
  skirt: part(skirtRecipe, false),
  apron: part(apronRecipe, false),
  apronHem: part(apronHemRecipe, false),
  apronStraps: part(apronStrapRecipe, false),
  thigh: part(thighRecipe, true),
  shin: part(shinRecipe, true),
  knee: part(kneeRecipe, true),
  upper: part(upperRecipe, true),
  fore: part(foreRecipe, true),
  hand: part(handRecipe, false),
  shoe: part(shoeRecipe, false),
  sole: part(soleRecipe, false),
  slipper: part(slipperRecipe, false),
  canopy: part(canopyRecipe, true),
  sack: part(sackRecipe, true),
  basket: part(basketRecipe, true),
  bucket: part(bucketRecipe, true),
  eyeWhite: new THREE.BoxGeometry(0.04, 0.022, 0.01),
  pupil: new THREE.BoxGeometry(0.013, 0.013, 0.008),
  brow: new THREE.BoxGeometry(0.04, 0.008, 0.008),
  mouthLine: new THREE.BoxGeometry(0.04, 0.006, 0.008),
  nose: new THREE.BoxGeometry(0.02, 0.024, 0.014)
};
figGeo.canopy = parts.canopy;
figGeo.sack = parts.sack;
figGeo.basket = parts.basket;
figGeo.bucket = parts.bucket;

// Latest character studio. The player, the shopkeepers and every
// walker are these bodies and these clips.
// ============================================================================
// 1. CHARACTER SPECIFICATIONS (32 WEATHERED 1980s KOWLOON VOXEL AVATARS)
// ============================================================================
CHARACTER_SPECS = [
    {
        index: 1, id: 'dr_chan', cat: 'shops', name: 'Dr. Chan', role: 'Unlicensed Street Dentist',
        badge: '#01 • Clinics & Pharmacies (醫務)',
        desc: 'Operates a neon-lit ground-floor dental stall on Lung Tsun Road. Blood-stained lab coat over checkered shirt, wireframe spectacles, holding stainless dental forceps.',
        skinColor: '#cfa789', hairColor: '#242322', hairStyle: 'receding',
        shirtColor: '#cfc9bc', underShirtColor: '#5d768a', pantsColor: '#363c42', shoeColor: '#232426',
        torsoPattern: 'labcoat_blood', glasses: 'wireframe', facialHair: 'mustache',
        leftPropType: 'dental_mirror', rightPropType: 'forceps',
        propLabel: 'Forceps & Mirror', workLabel: 'Tooth Extraction',
        defaultCargo: 'herb_carton',
        build: { width: 1.0, height: 1.02, belly: 0.05 }
    },
    {
        index: 2, id: 'master_wong', cat: 'shops', name: 'Master Wong', role: 'Herbalist & Bone-Setter',
        badge: '#02 • Clinics & Pharmacies (藥房)',
        desc: 'Traditional Chinese Dit-Da bone-setter & apothecary master. Wears a silk brocade Tang vest, round reading spectacles, white goatee, grinding medicinal roots in a brass mortar.',
        skinColor: '#c7a487', hairColor: '#a6a39c', hairStyle: 'bald_crown',
        shirtColor: '#5c3326', underShirtColor: '#cfc3a7', pantsColor: '#2b2e33', shoeColor: '#1c1d1f',
        torsoPattern: 'tang_vest', glasses: 'reading', facialHair: 'goatee_white',
        leftPropType: 'mortar', rightPropType: 'pestle',
        propLabel: 'Brass Mortar & Pestle', workLabel: 'Grinding Herbs',
        defaultCargo: 'herb_carton',
        build: { width: 0.96, height: 0.96, belly: 0.08 }
    },
    {
        index: 3, id: 'uncle_keung', cat: 'shops', name: 'Uncle Keung', role: 'Fishball & Noodle Boss',
        badge: '#03 • Fishball & Tofu Stalls (魚蛋)',
        desc: 'Sweaty veteran of an alley fishball & cart-noodle kitchen. Ribbed off-white singlet, grease-stained striped apron, faded red sweat towel around neck, tossing noodles with a bamboo strainer.',
        skinColor: '#bf8e6c', hairColor: '#242423', hairStyle: 'buzz',
        shirtColor: '#cfc9b8', underShirtColor: '#873a36', pantsColor: '#3d4042', shoeColor: '#3d281a',
        torsoPattern: 'singlet_apron', glasses: 'none', facialHair: 'stubble',
        leftPropType: 'soup_ladle', rightPropType: 'bamboo_strainer',
        propLabel: 'Bamboo Strainer & Ladle', workLabel: 'Blanching Fishballs',
        defaultCargo: 'market_crate',
        build: { width: 1.08, height: 1.0, belly: 0.14, towel: true }
    },
    {
        index: 4, id: 'fatty_biao', cat: 'shops', name: 'Fatty Biao', role: 'Roast Meat & Cleaver Butcher',
        badge: '#04 • Roast & Specialty Meat Stall',
        desc: 'Heavy-set siu-mei & specialty meat butcher with rolled-up sleeves, blood-streaked butcher apron, gold watch, and a massive carbon-steel cleaver.',
        skinColor: '#c49270', hairColor: '#1f1e1d', hairStyle: 'side_part',
        shirtColor: '#693230', underShirtColor: '#cfc8be', pantsColor: '#2d3033', shoeColor: '#1c1d1e',
        torsoPattern: 'butcher_apron', glasses: 'none', facialHair: 'stubble',
        leftPropType: 'roast_duck', rightPropType: 'meat_cleaver',
        propLabel: 'Heavy Cleaver & Roast', workLabel: 'Chopping Char Siu',
        defaultCargo: 'market_crate',
        build: { width: 1.24, height: 0.98, belly: 0.26, goldWatch: true }
    },
    {
        index: 5, id: 'auntie_may', cat: 'shops', name: 'Auntie May', role: 'Tofu & Dai Pai Dong Auntie',
        badge: '#05 • Fishball & Tofu Stalls (豆腐)',
        desc: 'No-nonsense waitress & sweet tofu-fa vendor. Iconic 1980s permed curly hair, vintage floral blouse, jade bangle on wrist, pouring scalding silk-stocking milk tea.',
        skinColor: '#d1ab8c', hairColor: '#2a221f', hairStyle: 'perm_80s',
        shirtColor: '#8f474d', underShirtColor: '#bfa663', pantsColor: '#313d4f', shoeColor: '#522c2c',
        torsoPattern: 'floral_blouse', glasses: 'none', facialHair: 'none',
        leftPropType: 'order_pad', rightPropType: 'tea_kettle',
        propLabel: 'Brass Kettle & Pad', workLabel: 'Pouring Milk Tea / Tofu',
        defaultCargo: 'kerosene_tins',
        build: { width: 0.95, height: 0.94, belly: 0.04, jadeBangle: true }
    },
    {
        index: 6, id: 'ah_lung', cat: 'gangs', name: 'Ah Lung', role: 'Triad Alley Enforcer',
        badge: '#06 • The Alley Chase (Chaser)',
        desc: 'Guards the stairwell to an underground mahjong parlor. Sleeveless biker jacket revealing a blue dragon tattoo sleeve, gold chain, aviator sunglasses, and steel pipe.',
        skinColor: '#c2906d', hairColor: '#181818', hairStyle: 'pompadour',
        shirtColor: '#242324', underShirtColor: '#a88a44', pantsColor: '#324257', shoeColor: '#1a1a1a',
        torsoPattern: 'biker_vest', glasses: 'aviator', facialHair: 'cigarette',
        leftPropType: 'cigarette_hand', rightPropType: 'steel_pipe',
        propLabel: 'Steel Pipe & Cigarette', workLabel: 'Alley Intimidation',
        defaultCargo: 'crt_tv',
        build: { width: 1.06, height: 1.04, belly: 0.0, tattoo: true }
    },
    {
        index: 7, id: 'little_kwok', cat: 'gangs', name: 'Little Kwok', role: 'Dim Sum & Alley Runner',
        badge: '#07 • The Alley Chase (Target)',
        desc: 'Nimble teenager who sprints through pitch-black 3rd-floor corridors delivering stacked bamboo dim sum steamers and dodging triad lookouts.',
        skinColor: '#cca07e', hairColor: '#1f1e1d', hairStyle: 'headband_messy',
        shirtColor: '#3f5f75', underShirtColor: '#b89f58', pantsColor: '#3a4c63', shoeColor: '#bdb9ae',
        torsoPattern: 'polo_stripes', glasses: 'none', facialHair: 'none',
        leftPropType: 'canvas_satchel', rightPropType: 'dimsum_bamboo',
        propLabel: 'Bamboo Steamers', workLabel: 'Balancing Steamers',
        defaultCargo: 'dimsum_stack',
        build: { width: 0.88, height: 0.92, belly: 0.0 }
    },
    {
        index: 8, id: 'sister_fong', cat: 'shops', name: 'Sister Fong', role: 'Garment Sweatshop Seamstress',
        badge: '#08 • Textile & Garment Workshop',
        desc: 'Works 14-hour shifts in a fluorescent-lit textile workshop. Knitted argyle vest, protective cloth sleeve guards, headscarf, wielding heavy tailor shears.',
        skinColor: '#d4b296', hairColor: '#24211f', hairStyle: 'headscarf_bun',
        shirtColor: '#345450', underShirtColor: '#8c494f', pantsColor: '#393e45', shoeColor: '#26292e',
        torsoPattern: 'argyle_vest', glasses: 'reading', facialHair: 'none',
        leftPropType: 'fabric_roll', rightPropType: 'tailor_shears',
        propLabel: 'Tailor Shears & Cloth', workLabel: 'Cutting Denim Bolts',
        defaultCargo: 'fabric_bales',
        build: { width: 0.92, height: 0.93, belly: 0.02 }
    },
    {
        index: 9, id: 'old_man_ho', cat: 'shops', name: 'Old Man Ho', role: 'Hardware Store & Electrician',
        badge: '#09 • Hardware Stores (五金)',
        desc: 'Runs a cramped hardware stall and splices the labyrinth of overhead cables. Open work shirt, leather tool belt, forehead work lamp, soldering iron and insulated wire pliers.',
        skinColor: '#b58460', hairColor: '#7d7d7a', hairStyle: 'headlamp_cap',
        shirtColor: '#38525c', underShirtColor: '#b0b3b0', pantsColor: '#43494f', shoeColor: '#292826',
        torsoPattern: 'work_shirt', glasses: 'none', facialHair: 'stubble',
        leftPropType: 'wire_pliers', rightPropType: 'soldering_iron',
        propLabel: 'Soldering Iron & Pliers', workLabel: 'Splicing High-Voltage',
        defaultCargo: 'crt_tv',
        build: { width: 0.98, height: 0.97, belly: 0.08, toolBelt: true }
    },
    {
        index: 10, id: 'grandpa_leung', cat: 'shops', name: 'Grandpa Leung', role: 'Tenement Elder & Early Sleeper',
        badge: '#10 • Sleepers Before 8AM / Elder',
        desc: 'Lived in Kowloon Walled City since 1952. Wears elastic suspenders over a cotton kung-fu undershirt, plastic slippers, carrying his prized bamboo songbird cage and a San Miguel bottle.',
        skinColor: '#bf987a', hairColor: '#b8b5ad', hairStyle: 'wispy_elder',
        shirtColor: '#c4c0b4', underShirtColor: '#596069', pantsColor: '#3d3c3a', shoeColor: '#3d5c6e',
        torsoPattern: 'suspenders', glasses: 'none', facialHair: 'long_beard',
        leftPropType: 'beer_bottle', rightPropType: 'bird_cage',
        propLabel: 'Bamboo Birdcage & Beer', workLabel: 'Tending Songbird',
        defaultCargo: 'herb_carton',
        build: { width: 0.94, height: 0.91, belly: 0.1 }
    },
    {
        index: 11, id: 'brother_fei', cat: 'gangs', name: 'Brother Fei', role: 'Red Pole Syndicate Boss',
        badge: '#11 • Triad Syndicate Boss',
        desc: 'High-ranking 1980s Kowloon triad leader overseeing underground casinos. Sharp double-breasted cream suit over burgundy silk shirt, chunky gold chain, amber sunglasses, brass knuckles & brick walkie-talkie.',
        skinColor: '#c79979', hairColor: '#1b1b1c', hairStyle: 'slick_back',
        shirtColor: '#bfb7a6', underShirtColor: '#5c222d', pantsColor: '#262422', shoeColor: '#3b2416',
        torsoPattern: 'boss_suit', glasses: 'gold_tint', facialHair: 'mustache',
        leftPropType: 'walkie_talkie', rightPropType: 'brass_knuckles',
        propLabel: 'Brass Knuckles & Radio', workLabel: 'Giving Syndicate Orders',
        defaultCargo: 'crt_tv',
        build: { width: 1.15, height: 1.05, belly: 0.12, goldWatch: true }
    },
    {
        index: 12, id: 'hatchet_wah', cat: 'gangs', name: 'Hatchet Wah', role: 'Double-Blade Street Enforcer',
        badge: '#12 • The Alley Chase (Chaser)',
        desc: 'Fearsome frontline 49er shock trooper. Scar across left cheek, red bandana headband, sleeveless denim vest over bare tattooed chest, dual-wielding newspaper-wrapped watermelon knives.',
        skinColor: '#ba8765', hairColor: '#181818', hairStyle: 'bandana_red',
        shirtColor: '#2f4057', underShirtColor: '#ba8765', pantsColor: '#232326', shoeColor: '#1a1a1a',
        torsoPattern: 'open_tattoo_vest', glasses: 'none', facialHair: 'scar_stubble',
        leftPropType: 'watermelon_knife', rightPropType: 'watermelon_knife',
        propLabel: 'Twin Watermelon Knives', workLabel: 'Sharpening Blades',
        defaultCargo: 'market_crate',
        build: { width: 1.1, height: 1.03, belly: 0.0, tattoo: true }
    },
    {
        index: 13, id: 'spiky_wai', cat: 'gangs', name: 'Spiky Wai', role: 'Neon Alley Street Punk',
        badge: '#13 • The Alley Chase (Target)',
        desc: 'Young recruit running protection rackets near Sai Tau Tsuen. Bleached spiky 80s hair, oversized plum-and-slate windbreaker, swinging a heavy steel bicycle chain and spray-paint can.',
        skinColor: '#cfa484', hairColor: '#b59858', hairStyle: 'spiky_bleached',
        shirtColor: '#543b66', underShirtColor: '#487570', pantsColor: '#334661', shoeColor: '#7a3330',
        torsoPattern: 'windbreaker_80s', glasses: 'none', facialHair: 'cigarette',
        leftPropType: 'spray_can', rightPropType: 'bike_chain',
        propLabel: 'Bike Chain & Spray Can', workLabel: 'Swinging Chain & Tagging',
        defaultCargo: 'crt_tv',
        build: { width: 0.94, height: 0.99, belly: 0.0 }
    },
    {
        index: 14, id: 'loanshark_hung', cat: 'gangs', name: 'Loan Shark Hung', role: 'Gambling Den Debt Collector',
        badge: '#14 • Underground Den Collector',
        desc: 'Cold-eyed bookkeeper and debt collector for Pai Gow & Mahjong dens. Dark pinstripe blazer over black turtleneck, gold wristwatch, holding a red debt ledger and weighted wooden club.',
        skinColor: '#c49d7d', hairColor: '#212224', hairStyle: 'side_part',
        shirtColor: '#282e36', underShirtColor: '#1a1a1c', pantsColor: '#1e2126', shoeColor: '#171717',
        torsoPattern: 'pinstripe_jacket', glasses: 'aviator', facialHair: 'stubble',
        leftPropType: 'debt_ledger', rightPropType: 'wooden_club',
        propLabel: 'Wooden Club & Debt Book', workLabel: 'Checking Debt Ledger',
        defaultCargo: 'herb_carton',
        build: { width: 1.02, height: 1.04, belly: 0.03, goldWatch: true }
    },
    {
        index: 15, id: 'boss_cheung', cat: 'shops', name: 'Boss Cheung', role: 'General Store & Rice Shopkeeper',
        badge: '#15 • General & Rice Shops (士多 & 米舖)',
        desc: 'Proprietor of a ground-floor "Si-Do" sundry & burlap-sack rice shop. Canvas waist money-apron over polo shirt, measuring fragrant Thai jasmine rice with a galvanized tin scoop and wooden abacus.',
        skinColor: '#c79775', hairColor: '#292827', hairStyle: 'side_part',
        shirtColor: '#394f6e', underShirtColor: '#bfb17a', pantsColor: '#383d42', shoeColor: '#242629',
        torsoPattern: 'rice_apron', glasses: 'reading', facialHair: 'mustache',
        leftPropType: 'wooden_abacus', rightPropType: 'rice_scoop',
        propLabel: 'Tin Rice Scoop & Abacus', workLabel: 'Scooping Rice & Tallying',
        defaultCargo: 'herb_carton',
        build: { width: 1.1, height: 0.99, belly: 0.16 }
    },
    {
        index: 16, id: 'master_fook', cat: 'shops', name: 'Master Fook', role: 'Shanghai Alley Barber',
        badge: '#16 • Barbershops (理髮)',
        desc: 'Veteran Shanghai-style barber operating a two-chair mirror parlor under humming fluorescent tubes. Crisp off-white short-sleeve barber smock with breast-pocket comb, wielding chrome shears and barber comb.',
        skinColor: '#cca587', hairColor: '#4f4e4c', hairStyle: 'slick_back',
        shirtColor: '#d4d0c5', underShirtColor: '#486273', pantsColor: '#2c3138', shoeColor: '#1d1f21',
        torsoPattern: 'barber_smock', glasses: 'wireframe', facialHair: 'mustache',
        leftPropType: 'barber_comb', rightPropType: 'tailor_shears',
        propLabel: 'Barber Shears & Comb', workLabel: 'Precision Haircut',
        defaultCargo: 'market_crate',
        build: { width: 0.96, height: 1.01, belly: 0.04 }
    },
    {
        index: 17, id: 'granny_gan', cat: 'shops', name: 'Granny Gan', role: 'Candy & Confectionery Hawker',
        badge: '#17 • Candy Stalls (糖果)',
        desc: 'Beloved stairwell sweet-stall grandma selling White Rabbit creamy candies, haw flakes, and maltose lollipops from glass jars to rooftop schoolchildren.',
        skinColor: '#c49b7c', hairColor: '#a8a59e', hairStyle: 'headscarf_bun',
        shirtColor: '#693446', underShirtColor: '#bfa969', pantsColor: '#2d3138', shoeColor: '#383635',
        torsoPattern: 'tang_vest', glasses: 'reading', facialHair: 'none',
        leftPropType: 'candy_jar', rightPropType: 'lollipop_bundle',
        propLabel: 'Candy Jar & Lollipops', workLabel: 'Selling Maltose Sweets',
        defaultCargo: 'market_crate',
        build: { width: 0.94, height: 0.89, belly: 0.08, jadeBangle: true }
    },
    {
        index: 18, id: 'uncle_tat', cat: 'shops', name: 'Uncle Tat', role: 'Plastic Molding & Goods Boss',
        badge: '#18 • Plastic Goods Shops (塑膠)',
        desc: 'Runs a noisy injection-molding plastic workshop churning out iconic red plastic washbasins, colanders, and stools. Pigment-stained work apron, holding a fresh red basin and deburring pliers.',
        skinColor: '#bd8c6a', hairColor: '#242423', hairStyle: 'buzz',
        shirtColor: '#395569', underShirtColor: '#8c3b43', pantsColor: '#3b3e42', shoeColor: '#26282b',
        torsoPattern: 'plastic_apron', glasses: 'none', facialHair: 'stubble',
        leftPropType: 'red_plastic_basin', rightPropType: 'wire_pliers',
        propLabel: 'Red Plastic Basin & Pliers', workLabel: 'Trimming Molded Plastic',
        defaultCargo: 'market_crate',
        build: { width: 1.05, height: 1.0, belly: 0.1, towel: true }
    },
    {
        index: 19, id: 'auntie_lin', cat: 'shops', name: 'Auntie Lin', role: 'Incense & Joss Paper Shopkeeper',
        badge: '#19 • Incense & Joss Shops (香燭)',
        desc: 'Keeper of a fragrant temple-supply stall near Tin Hau Temple. Surrounded by red paper lanterns and sandalwood smoke, bundling glowing incense sticks and folding gold paper ingots.',
        skinColor: '#c9a183', hairColor: '#292726', hairStyle: 'headscarf_bun',
        shirtColor: '#632a28', underShirtColor: '#b08643', pantsColor: '#262423', shoeColor: '#2b2624',
        torsoPattern: 'tang_vest', glasses: 'none', facialHair: 'none',
        leftPropType: 'joss_gold_ingot', rightPropType: 'incense_bundle',
        propLabel: 'Glowing Incense & Gold Joss', workLabel: 'Bundling Sandalwood',
        defaultCargo: 'herb_carton',
        build: { width: 0.93, height: 0.94, belly: 0.03, jadeBangle: true }
    },
    {
        index: 20, id: 'water_ah_piu', cat: 'shops', name: 'Water-Room Ah Piu', role: 'Water Station Attendant',
        badge: '#20 • Water Stations (水房)',
        desc: 'Manages the wet communal standpipe & electric pump distribution room (水房). Rolled trousers with tall rubber wet-market boots, sweat towel, heavy pipe wrench and galvanized water bucket.',
        skinColor: '#b3815f', hairColor: '#1f1e1d', hairStyle: 'headband_messy',
        shirtColor: '#335752', underShirtColor: '#c4c2b8', pantsColor: '#2f3d52', shoeColor: '#2e4f42',
        torsoPattern: 'singlet_apron', glasses: 'none', facialHair: 'stubble',
        leftPropType: 'metal_bucket', rightPropType: 'pipe_wrench',
        propLabel: 'Pipe Wrench & Bucket', workLabel: 'Pumping Standpipe Water',
        defaultCargo: 'kerosene_tins',
        build: { width: 1.08, height: 1.02, belly: 0.06, towel: true }
    },
    {
        index: 21, id: 'old_kwan', cat: 'shops', name: 'Old Kwan', role: 'Charcoal Claypot & Dog Meat Hawker',
        badge: '#21 • Dog Meat Stalls (狗肉)',
        desc: 'Operates a hidden winter-solstice charcoal brazier stall in the back alleys. Brown quilted vest over dark work shirt, heavy butcher apron, stirring an aromatic earthenware claypot stew.',
        skinColor: '#b88563', hairColor: '#3d3b38', hairStyle: 'bald_crown',
        shirtColor: '#452c1c', underShirtColor: '#6e2e2c', pantsColor: '#2b2d30', shoeColor: '#1c1d1f',
        torsoPattern: 'butcher_apron', glasses: 'none', facialHair: 'goatee_white',
        leftPropType: 'claypot_stew', rightPropType: 'soup_ladle',
        propLabel: 'Earthen Claypot & Ladle', workLabel: 'Braising Charcoal Stew',
        defaultCargo: 'market_crate',
        build: { width: 1.12, height: 0.98, belly: 0.16, towel: true }
    },
    {
        index: 22, id: 'drunkard_choi', cat: 'shops', name: 'Drunkard Choi', role: 'Before-8AM Alley Sleeper',
        badge: '#22 • Sleepers Before 8:00 AM',
        desc: 'Night-shift mahjong gambler found fast asleep on cardboard outside closed metal shutters before 8:00 AM. Disheveled open shirt, flushed cheeks, clutching a green glass San Miguel bottle.',
        skinColor: '#c48d72', hairColor: '#24211f', hairStyle: 'headband_messy',
        shirtColor: '#474f57', underShirtColor: '#c9c1b6', pantsColor: '#363b40', shoeColor: '#3b5769',
        torsoPattern: 'work_shirt', glasses: 'none', facialHair: 'stubble',
        leftPropType: 'beer_bottle', rightPropType: 'beer_bottle',
        propLabel: 'Twin Beer Bottles', workLabel: 'Sleeping on Alley Floor',
        defaultCargo: 'market_crate',
        build: { width: 1.02, height: 0.98, belly: 0.14 }
    },
    // 8 ROOFTOP CHILDREN VARIATIONS (#23 - #30)
    {
        index: 23, id: 'kid_xiaoming', cat: 'kids', name: 'Kid #1 Xiao Ming', role: 'Rooftop Paper-Plane Boy',
        badge: '#23 • Rooftop Children (1/8)',
        desc: 'Scrappy 9-year-old who climbs up to the TV-antenna jungle on the 14th-floor rooftop to launch paper airplanes at low-flying Kai Tak Boeing 747s.',
        skinColor: '#d4ab8c', hairColor: '#1f1e1d', hairStyle: 'buzz',
        shirtColor: '#96423d', underShirtColor: '#bfb173', pantsColor: '#354861', shoeColor: '#bdb8ad',
        torsoPattern: 'polo_stripes', glasses: 'none', facialHair: 'none',
        leftPropType: 'lollipop_bundle', rightPropType: 'paper_plane',
        propLabel: 'Paper Plane & Lollipop', workLabel: 'Spotting Kai Tak Jets',
        defaultCargo: 'dimsum_stack',
        build: { width: 0.68, height: 0.62, belly: 0.0, isChild: true }
    },
    {
        index: 24, id: 'kid_meiling', cat: 'kids', name: 'Kid #2 Mei Ling', role: 'Rooftop Schoolgirl (Pigtails)',
        badge: '#24 • Rooftop Children (2/8)',
        desc: 'Primary schoolgirl doing homework on an overturned crate on the breezy rooftop. Off-white Peter-Pan collar blouse, navy pinafore dress, muted red neckerchief, twin voxel pigtails.',
        skinColor: '#d6b092', hairColor: '#1f1e1d', hairStyle: 'twin_pigtails',
        shirtColor: '#2d3d54', underShirtColor: '#d4d0c5', pantsColor: '#2d3d54', shoeColor: '#212124',
        torsoPattern: 'school_uniform', glasses: 'none', facialHair: 'none',
        leftPropType: 'canvas_satchel', rightPropType: 'pinwheel_toy',
        propLabel: 'Pinwheel & Schoolbag', workLabel: 'Spinning Rooftop Pinwheel',
        defaultCargo: 'herb_carton',
        build: { width: 0.65, height: 0.60, belly: 0.0, isChild: true }
    },
    {
        index: 25, id: 'kid_ah_b', cat: 'kids', name: 'Kid #3 Ah B', role: 'Rooftop Kung-Fu Tracksuit Boy',
        badge: '#25 • Rooftop Children (3/8)',
        desc: 'Energetic kid wearing a faded mustard Bruce Lee side-striped tracksuit on the rooftop, practicing martial arts forms with a toy wooden stick.',
        skinColor: '#cfa586', hairColor: '#1a1918', hairStyle: 'bowl_cut',
        shirtColor: '#ad8d3b', underShirtColor: '#262523', pantsColor: '#947832', shoeColor: '#bdb8ad',
        torsoPattern: 'polo_stripes', glasses: 'none', facialHair: 'none',
        leftPropType: 'lollipop_bundle', rightPropType: 'wooden_club',
        propLabel: 'Practice Stick & Candy', workLabel: 'Rooftop Kung-Fu Forms',
        defaultCargo: 'market_crate',
        build: { width: 0.67, height: 0.63, belly: 0.0, isChild: true }
    },
    {
        index: 26, id: 'kid_siufong', cat: 'kids', name: 'Kid #4 Siu Fong', role: 'Rooftop Floral-Overalls Girl',
        badge: '#26 • Rooftop Children (4/8)',
        desc: 'Little sister playing hopscotch between rooftop water tanks. Dusty-rose floral shirt under faded denim overalls, holding a spinning pinwheel.',
        skinColor: '#d9b396', hairColor: '#29221e', hairStyle: 'twin_pigtails',
        shirtColor: '#9c5868', underShirtColor: '#668191', pantsColor: '#374a63', shoeColor: '#7a343b',
        torsoPattern: 'floral_blouse', glasses: 'none', facialHair: 'none',
        leftPropType: 'paper_plane', rightPropType: 'pinwheel_toy',
        propLabel: 'Pinwheel Toy', workLabel: 'Playing on Rooftop',
        defaultCargo: 'dimsum_stack',
        build: { width: 0.64, height: 0.58, belly: 0.0, isChild: true }
    },
    {
        index: 27, id: 'kid_fat_tim', cat: 'kids', name: 'Kid #5 Fat Boy Tim', role: 'Rooftop Suspenders Snack Kid',
        badge: '#27 • Rooftop Children (5/8)',
        desc: 'Chubby neighborhood kid in muted red clip-on suspenders over a faded olive-green t-shirt and round glasses, munching sweets from a glass jar on the rooftop parapet.',
        skinColor: '#d4ab8b', hairColor: '#242322', hairStyle: 'bowl_cut',
        shirtColor: '#4c6e50', underShirtColor: '#873835', pantsColor: '#303e52', shoeColor: '#bdb8ad',
        torsoPattern: 'suspenders', glasses: 'reading', facialHair: 'none',
        leftPropType: 'candy_jar', rightPropType: 'lollipop_bundle',
        propLabel: 'Candy Jar & Lollipop', workLabel: 'Sharing Rooftop Snacks',
        defaultCargo: 'dimsum_stack',
        build: { width: 0.78, height: 0.61, belly: 0.12, isChild: true }
    },
    {
        index: 28, id: 'kid_ah_kit', cat: 'kids', name: 'Kid #6 Ah Kit', role: 'Rooftop Pigeon-Keeper Boy',
        badge: '#28 • Rooftop Children (6/8)',
        desc: 'Sun-tanned boy in a summer cotton singlet, faded blue shorts, and plastic sandals who helps elders tend homing pigeons and songbirds on the highest roof.',
        skinColor: '#c2926e', hairColor: '#1f1e1d', hairStyle: 'headband_messy',
        shirtColor: '#cfc9bc', underShirtColor: '#5c788a', pantsColor: '#3f5a6e', shoeColor: '#3b5769',
        torsoPattern: 'singlet_apron', glasses: 'none', facialHair: 'none',
        leftPropType: 'paper_plane', rightPropType: 'bird_cage',
        propLabel: 'Songbird Cage & Plane', workLabel: 'Feeding Rooftop Birds',
        defaultCargo: 'market_crate',
        build: { width: 0.68, height: 0.65, belly: 0.0, isChild: true }
    },
    {
        index: 29, id: 'kid_bobo', cat: 'kids', name: 'Kid #7 Little Bobo', role: 'Rooftop Knitted-Vest Toddler',
        badge: '#29 • Rooftop Children (7/8)',
        desc: 'Smallest child in the rooftop playgroup, wearing a hand-knitted rust-and-ochre argyle sweater vest knitted by Sister Fong, chasing paper planes.',
        skinColor: '#dbb698', hairColor: '#24211f', hairStyle: 'bowl_cut',
        shirtColor: '#9e5c37', underShirtColor: '#bfa963', pantsColor: '#3a3f45', shoeColor: '#7d3430',
        torsoPattern: 'argyle_vest', glasses: 'none', facialHair: 'none',
        leftPropType: 'pinwheel_toy', rightPropType: 'lollipop_bundle',
        propLabel: 'Pinwheel & Sweet', workLabel: 'Cheering at Airplanes',
        defaultCargo: 'herb_carton',
        build: { width: 0.62, height: 0.55, belly: 0.04, isChild: true }
    },
    {
        index: 30, id: 'kid_kakui', cat: 'kids', name: 'Kid #8 Ka Kui', role: 'Rooftop Jacket Plane Spotter',
        badge: '#30 • Rooftop Children (8/8)',
        desc: 'Older rooftop kid wearing an 80s weathered teal-and-plum windbreaker and work cap, pretending to guide Kai Tak landings with a toy walkie-talkie and paper glider.',
        skinColor: '#cfa382', hairColor: '#1f1e1d', hairStyle: 'headlamp_cap',
        shirtColor: '#3c6e75', underShirtColor: '#874863', pantsColor: '#2d333b', shoeColor: '#bdb8ad',
        torsoPattern: 'windbreaker_80s', glasses: 'none', facialHair: 'none',
        leftPropType: 'walkie_talkie', rightPropType: 'paper_plane',
        propLabel: 'Toy Radio & Glider', workLabel: 'Guiding 747 Landings',
        defaultCargo: 'crt_tv',
        build: { width: 0.70, height: 0.67, belly: 0.0, isChild: true }
    },
    // 2 GOODS BIKE DELIVERY RIDERS (#31 - #32)
    {
        index: 31, id: 'cyclist_ah_fai', cat: 'bikes', name: 'Cyclist Ah Fai', role: 'Kerosene & Rice Bike Rider #1',
        badge: '#31 • Goods Bike Riders (1/2)',
        desc: 'Rides a heavy-duty black 28-inch Phoenix cargo bicycle reinforced with steel rear racks, hauling kerosene tins and rice sacks along the outer perimeter lanes.',
        skinColor: '#b88563', hairColor: '#1f1e1d', hairStyle: 'headband_messy',
        shirtColor: '#395742', underShirtColor: '#b8ab72', pantsColor: '#2c3138', shoeColor: '#1c1d1f',
        torsoPattern: 'work_shirt', glasses: 'none', facialHair: 'stubble',
        leftPropType: 'none', rightPropType: 'none',
        propLabel: 'Heavy Cargo Bicycle #1', workLabel: 'Pedaling Kerosene Delivery',
        defaultCargo: 'kerosene_tins',
        build: { width: 1.02, height: 1.01, belly: 0.0, towel: true, hasGoodsBike: true, bikeCargo: 'kerosene_tins' }
    },
    {
        index: 32, id: 'cyclist_siu_keung', cat: 'bikes', name: 'Cyclist Siu Keung', role: 'Ice & Crate Goods Bike Rider #2',
        badge: '#32 • Goods Bike Riders (2/2)',
        desc: 'Second delivery cyclist navigating wet outer streets on a vintage double-top-tube goods bike loaded with red plastic wet-market crates and bottled soda.',
        skinColor: '#c2906d', hairColor: '#242322', hairStyle: 'buzz',
        shirtColor: '#395469', underShirtColor: '#c9c5b9', pantsColor: '#363b42', shoeColor: '#222426',
        torsoPattern: 'polo_stripes', glasses: 'aviator', facialHair: 'none',
        leftPropType: 'none', rightPropType: 'none',
        propLabel: 'Heavy Cargo Bicycle #2', workLabel: 'Pedaling Crate Delivery',
        defaultCargo: 'market_crate',
        build: { width: 0.98, height: 1.0, belly: 0.0, hasGoodsBike: true, bikeCargo: 'market_crate' }
    }
];

ANIMATION_STATES = [
    { id: 'walk', label: 'Walk', icon: '🚶', short: 'Walk' },
    { id: 'run', label: 'Run', icon: '🏃', short: 'Run' },
    { id: 'fight', label: 'Fight (Combat)', icon: '🥊', short: 'Fight' },
    { id: 'chase', label: 'Chasing', icon: '⚡', short: 'Chase' },
    { id: 'flee', label: 'Being Chased', icon: '😰', short: 'Flee' },
    { id: 'wave_stand', label: 'Waving (Standing)', icon: '👋', short: 'Wave' },
    { id: 'wave_sit', label: 'Waving (Sitting)', icon: '🪑', short: 'Sit Wave' },
    { id: 'work_stand', label: 'Working (Standing)', icon: '🛠️', short: 'Work' },
    { id: 'work_sit', label: 'Working (Sitting)', icon: '🪑', short: 'Sit Work' },
    { id: 'drunk', label: 'Drunk Swaying', icon: '🍺', short: 'Drunk' },
    { id: 'sleep_ground', label: 'Sleeping on Ground', icon: '💤', short: 'Sleep' },
    { id: 'carry_load', label: 'Object Carrying (1–5)', icon: '📦', short: 'Carry' },
    { id: 'umbrella_rain', label: 'Umbrella (Raining)', icon: '☂️', short: 'Rain' },
    { id: 'ride_bike', label: 'Goods Bike Cycling', icon: '🚲', short: 'Bike' }
];

ROLE_LOCATION_MAPPING = [
    { title: 'Clinics & Pharmacies (醫務 & 藥房)', items: [{ idx: 0, anim: 'work_stand' }, { idx: 1, anim: 'work_sit' }] },
    { title: 'General Stores & Rice Shops (士多 & 米舖)', items: [{ idx: 14, anim: 'work_stand' }] },
    { title: 'Barbershops (理髮)', items: [{ idx: 15, anim: 'work_stand' }] },
    { title: 'Hardware Stores (五金)', items: [{ idx: 8, anim: 'work_stand' }] },
    { title: 'Fishball & Tofu Stalls (魚蛋 & 豆腐)', items: [{ idx: 2, anim: 'work_stand' }, { idx: 4, anim: 'work_stand' }] },
    { title: 'Candy / Confectionery Stalls (糖果)', items: [{ idx: 16, anim: 'wave_sit' }] },
    { title: 'Plastic Goods Shops (塑膠)', items: [{ idx: 17, anim: 'carry_load' }] },
    { title: 'Incense & Joss Paper Shops (香燭)', items: [{ idx: 18, anim: 'work_stand' }] },
    { title: 'Water Stations / Water Rooms (水房)', items: [{ idx: 19, anim: 'carry_load' }] },
    { title: 'Dog Meat & Winter Claypot Stalls (狗肉)', items: [{ idx: 3, anim: 'work_stand' }, { idx: 20, anim: 'work_stand' }] },
    { title: 'The Alley Chase (Chasers & Targets)', items: [{ idx: 5, anim: 'chase' }, { idx: 11, anim: 'chase' }, { idx: 6, anim: 'flee' }, { idx: 12, anim: 'flee' }] },
    { title: 'The Sleepers Before 8:00 AM', items: [{ idx: 21, anim: 'sleep_ground' }, { idx: 9, anim: 'drunk' }] },
    { title: 'The Children on the Rooftops (8 Variations)', items: [22, 23, 24, 25, 26, 27, 28, 29].map(i => ({ idx: i, anim: 'wave_stand' })) },
    { title: 'The Two Riders on the Goods Bikes', items: [{ idx: 30, anim: 'ride_bike' }, { idx: 31, anim: 'ride_bike' }] }
];

CARGO_CATALOG = {
    market_crate: { label: 'Red Wet-Market Crate', weight: 10 },
    kerosene_tins: { label: 'Twin Kerosene Tins', weight: 14 },
    dimsum_stack: { label: 'Dim Sum Steamer Stack', weight: 8 },
    herb_carton: { label: 'Apothecary Herb Carton', weight: 9 },
    fabric_bales: { label: 'Garment Textile Bales', weight: 11 },
    crt_tv: { label: '1980s 14" CRT TV', weight: 15 }
};
CARGO_KEYS = Object.keys(CARGO_CATALOG);

// ============================================================================
// 2. VOXEL MATERIAL & GEOMETRY HELPERS (WEATHERED 1980s PALETTE)
// ============================================================================
matCache = new Map();
unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
_unitBoxPos = unitBoxGeo.attributes.position.array;
_unitBoxNrm = unitBoxGeo.attributes.normal.array;
_unitBoxUv = unitBoxGeo.attributes.uv.array;
_unitBoxIdx = unitBoxGeo.index.array;
_voxelColTmp = new THREE.Color();
faceTexCache = new Map();
torsoTexCache = new Map();

// ============================================================================
// 5. DYNAMIC 1-TO-5 CARRY STACK MANAGER
// ============================================================================
carryPropPool = Object.create(null);
carryPivotPool = [];

CarryStackManager = class CarryStackManager {
    constructor(holderGroup, defaultCargoType = 'market_crate') {
        this.holder = holderGroup;
        this.defaultCargoType = defaultCargoType;
        this.tiers = [];
        this.totalHeight = 0;
        this.itemCount = 0;
    }

    rebuild(slotTypes) {
        while (this.holder.children.length > 0) {
            releaseCarryTier(this.holder.children[0]);
        }
        this.tiers = [];
        let curY = 0;
        slotTypes.forEach((rawType, idx) => {
            const resolvedType = rawType === 'auto' ? this.defaultCargoType : rawType;
            const tierPivot = carryPivotPool.pop() || new THREE.Group();
            const prop = acquireCarryProp(resolvedType);
            // Authentic slightly imperfect hand-stacked offsets for higher tiers
            const ox = idx === 0 ? 0 : Math.sin(idx * 2.7) * 0.016;
            const oz = idx === 0 ? 0 : Math.cos(idx * 1.9) * 0.012;
            const oyRot = idx === 0 ? 0 : Math.sin(idx * 3.1) * 0.06;
            tierPivot.position.set(ox, curY, oz);
            tierPivot.rotation.set(0, oyRot, 0);
            tierPivot.add(prop);
            this.holder.add(tierPivot);
            this.tiers.push({
                pivot: tierPivot,
                baseX: ox,
                baseY: curY,
                baseZ: oz,
                baseRotY: oyRot,
                idx
            });
            curY += (prop.userData.propHeight || 0.24) * 0.94;
        });
        this.totalHeight = curY;
        this.itemCount = slotTypes.length;
    }

    rebuildStack(count, slotTypes) {
        const n = Math.max(0, count | 0);
        const types = [];
        const src = slotTypes || [];
        for (let i = 0; i < n; i++) types.push(src[i] && src[i] !== "auto" ? src[i] : this.defaultCargoType);
        this.rebuild(types);
    }

    updateStackKinematics(t, isWalking) {
        const count = this.tiers.length;
        if (count === 0) return;
        const walkAmp = isWalking ? 1.0 : 0.32;
        const overloadRattle = count >= 4 ? Math.sin(t * 28.0) * 0.012 * (count - 3) : 0;

        for (let i = 0; i < count; i++) {
            const tier = this.tiers[i];
            const lag = i * 0.45;
            const heightFactor = (i / Math.max(1, count - 1));
            const swayZ = Math.sin(t * 4.2 - lag) * (0.018 + heightFactor * 0.048 * (count / 3)) * walkAmp;
            const swayX = Math.cos(t * 8.4 - lag) * (0.012 + heightFactor * 0.032) * walkAmp;
            tier.pivot.rotation.z = swayZ + overloadRattle;
            tier.pivot.rotation.x = swayX;
        }
    }
};

UMBRELLA_PALETTE = [0x3b4d5e, 0x5c3638, 0x3b5245, 0x4b4459, 0x6b5838];

// The city still asks for a Group and the older clip names. The studio
// builds a rig and speaks its own clip ids. This is the join.
STUDIO_CLIP = {
  chasing: "chase",
  being_chased: "flee",
  drunk_sway: "drunk",
  drunk_sleep: "sleep_ground",
  carry_object: "carry_load",
  idle_stand: "idle",
  idle_sit: "idle_sit"
};
STUDIO_BY_ID = {};
for (let studioI = 0; studioI < CHARACTER_SPECS.length; studioI++) {
  STUDIO_BY_ID[CHARACTER_SPECS[studioI].id] = CHARACTER_SPECS[studioI];
}
STUDIO_ID_ALIAS = {
  dentist_chan: "dr_chan", herbalist_wong: "master_wong", noodle_keung: "uncle_keung",
  butcher_biao: "fatty_biao", waitress_may: "auntie_may", triad_lung: "ah_lung",
  courier_kwok: "little_kwok", seamstress_fong: "sister_fong", electrician_ho: "old_man_ho",
  elder_leung: "grandpa_leung", gang_boss_fei: "brother_fei", gang_hatchet_wah: "hatchet_wah",
  gang_punk_keung: "spiky_wai", gang_collector_hung: "loanshark_hung", store_boss_cheung: "boss_cheung",
  barber_fook: "master_fook", candy_granny_gan: "granny_gan", plastic_uncle_tat: "uncle_tat",
  incense_auntie_lin: "auntie_lin", water_station_keung: "water_ah_piu", dog_meat_master_kwan: "old_kwan",
  sleeper_drunk_choi: "drunkard_choi", kid_01_aeroplane: "kid_xiaoming", kid_02_schoolgirl: "kid_meiling",
  kid_03_kungfu_boy: "kid_ah_b", kid_04_kite_girl: "kid_siufong", kid_05_marble_champ: "kid_fat_tim",
  kid_06_pigeon_boy: "kid_ah_kit", kid_07_arcade_vest: "kid_bobo", kid_08_boy_scout: "kid_kakui",
  bike_rider_fai: "cyclist_ah_fai", bike_rider_keung: "cyclist_siu_keung"
};
for (const oldId in STUDIO_ID_ALIAS) {
  const spec = STUDIO_BY_ID[STUDIO_ID_ALIAS[oldId]];
  if (spec) STUDIO_BY_ID[oldId] = spec;
}
// Metres the body should travel in one full step cycle so the planted foot
// stays with the ground. The reach is the ankle's front-to-back travel in
// that clip; the other foot covers the same reach on the opposite half.
gaitStrideCache = new Map();
      },
      // Stage 1
      () => {
// The studio cast. Every person on a lane, a counter, a roof, a bike
// or the street is one of these bodies, scaled to the shopfronts.
STUDIO = {
  chan: { studioId: "dr_chan",  top: "check", sleeve: "long", pants: 0x334155, hair: "short", skin: 0, shoes: 0x1e1b18, coat: 0xf8fafc, glasses: 1, gait: "slow" },
  wong: { studioId: "master_wong",  top: 0x7c2d12, sleeve: "long", pants: 0x1e293b, hair: "grey", skin: 3, shoes: 0x0f172a, glasses: 1, gait: "slow" },
  keung: { studioId: "uncle_keung",  top: 0xf8fafc, sleeve: "skin", pants: 0x374151, hair: "short", skin: 1, shoes: 0x111827, apron: true, apronColor: 0xd6d3d1, straps: 0xdc2626, shorts: true, towel: true, gait: "walk" },
  biao: { studioId: "fatty_biao",  top: 0xb91c1c, sleeve: "short", pants: 0x1f2937, hair: "short", skin: 0, shoes: 0x7f1d1d, apron: true, apronColor: 0x44403c, straps: 0x292524, gait: "walk" },
  may: { studioId: "auntie_may",  top: 0xbe185d, sleeve: "short", pants: 0x1e293b, hair: "bob", skin: 3, shoes: 0x451a03, apron: true, apronColor: 0xfce7f3, straps: 0x9f1239, scale: 0.94, gait: "walk" },
  lung: { studioId: "ah_lung",  top: 0x18181b, sleeve: "short", pants: 0x1e293b, hair: "short", skin: 1, shoes: 0x09090b, coat: 0x18181b, habit: "smoke", glasses: 1, gait: "slow", role: "lookout", speed: 0.36 },
  kwok: { studioId: "little_kwok",  top: 0x0284c7, sleeve: "short", pants: 0x1d4ed8, hair: "short", skin: 1, shoes: 0xf8fafc, prop: "basket", scale: 0.9, gait: "walk", role: "courier", speed: 1.1 },
  fong: { studioId: "sister_fong",  top: 0x881337, sleeve: "long", pants: 0x334155, hair: "bun", skin: 3, shoes: 0x312e81, cloth: 0x1c1917, glasses: 1, skirt: false, scale: 0.93, gait: "walk" },
  ho: { studioId: "old_man_ho",  top: 0x0f766e, sleeve: "short", pants: 0x4b5563, hair: "grey", skin: 1, shoes: 0x78350f, glasses: 1, gait: "slow" },
  leung: { studioId: "grandpa_leung",  top: 0xcbd5e1, sleeve: "long", pants: 0x475569, hair: "grey", skin: 3, shoes: 0x0284c7, straps: 0x64748b, glasses: 1, scale: 0.92, gait: "slow", role: "elder", speed: 0.42 },
  fei: { studioId: "brother_fei",  top: 0xf5f5f4, sleeve: "long", pants: 0xe7e5e4, hair: "short", skin: 1, shoes: 0xf8fafc, coat: 0xf5f5f4, glasses: "gold", gait: "walk" },
  wah: { studioId: "hatchet_wah",  top: 0x1e3a8a, sleeve: "skin", pants: 0x171717, hair: "short", skin: 1, shoes: 0x09090b, gait: "walk" },
  wai: { studioId: "spiky_wai",  top: 0x7e22ce, sleeve: "short", pants: 0x2563eb, hair: "short", skin: 1, shoes: 0xef4444, scale: 0.94, gait: "walk", role: "punk", speed: 0.95 },
  hung: { studioId: "loanshark_hung",  top: 0x18181b, sleeve: "long", pants: 0x18181b, hair: "short", skin: 0, shoes: 0x09090b, coat: 0x18181b, glasses: 1, habit: "smoke", gait: "walk" },
  cheung: { studioId: "boss_cheung",  top: 0x0369a1, sleeve: "short", pants: 0x334155, hair: "short", skin: 0, shoes: 0x78350f, apron: true, apronColor: 0xf8fafc, straps: 0x334155, glasses: 1, gait: "walk" },
  fook: { studioId: "master_fook",  top: 0xf1f5f9, sleeve: "short", pants: 0x1e293b, hair: "grey", skin: 0, shoes: 0x18181b, apron: true, apronColor: 0xf8fafc, straps: 0xdc2626, glasses: 1, gait: "slow" },
  gan: { studioId: "granny_gan",  top: 0x9d174d, sleeve: "long", pants: 0x334155, hair: "bun", skin: 3, shoes: 0x4c0519, cloth: 0xd4d4d8, glasses: 1, skirt: false, scale: 0.88, gait: "slow" },
  tat: { studioId: "uncle_tat",  top: 0x0284c7, sleeve: "short", pants: 0x374151, hair: "short", skin: 1, shoes: 0x1e293b, apron: true, apronColor: 0xfef08a, straps: 0x374151, glasses: 1, gait: "walk" },
  lin: { studioId: "auntie_lin",  top: 0x78350f, sleeve: "long", pants: 0x1c1917, hair: "bob", skin: 0, shoes: 0x292524, skirt: false, scale: 0.92, gait: "walk" },
  piu: { studioId: "water_ah_piu",  top: 0xe2e8f0, sleeve: "skin", pants: 0x1e3a8a, hair: "short", skin: 4, shoes: 0x0f172a, apron: true, apronColor: 0x0284c7, straps: 0x1e3a8a, shorts: true, towel: true, gait: "walk" },
  kwan: { studioId: "old_kwan",  top: 0x451a03, sleeve: "short", pants: 0x27272a, hair: "grey", skin: 4, shoes: 0x18181b, apron: true, apronColor: 0x44403c, straps: 0xd97706, scale: 0.96, gait: "slow" },
  choi: { studioId: "drunkard_choi",  top: 0x64748b, sleeve: "short", pants: 0x334155, hair: "grey", skin: 1, shoes: 0xdc2626, scale: 0.95, gait: "slow", role: "drunk", speed: 0.4 },
  ming: { studioId: "kid_xiaoming",  top: 0xef4444, sleeve: "short", pants: 0x1d4ed8, hair: "short", skin: 3, shoes: 0xf8fafc, scale: 0.62, shorts: true, play: "work", gait: "walk" },
  mei: { studioId: "kid_meiling",  top: 0x1e3a8a, sleeve: "short", pants: 0x1e3a8a, hair: "bob", skin: 3, shoes: 0x18181b, scale: 0.60, skirt: true, play: "wave", gait: "walk" },
  ahb: { studioId: "kid_ah_b",  top: 0xeab308, sleeve: "short", pants: 0x18181b, hair: "short", skin: 1, shoes: 0xfacc15, scale: 0.64, play: "fight", gait: "walk" },
  sfong: { studioId: "kid_siufong",  top: 0xec4899, sleeve: "short", pants: 0x2563eb, hair: "bob", skin: 3, shoes: 0xbe185d, scale: 0.59, skirt: false, play: "work", gait: "walk" },
  tim: { studioId: "kid_fat_tim",  top: 0x22c55e, sleeve: "short", pants: 0x1e3a8a, hair: "short", skin: 0, shoes: 0xef4444, straps: 0xfacc15, glasses: 1, scale: 0.63, play: "sit", gait: "walk" },
  kit: { studioId: "kid_ah_kit",  top: 0xf8fafc, sleeve: "skin", pants: 0x78350f, hair: "short", skin: 1, shoes: 0x0284c7, scale: 0.65, shorts: true, play: "wave", gait: "walk" },
  bobo: { studioId: "kid_bobo",  top: 0x7c3aed, sleeve: "short", pants: 0xbe185d, hair: "bob", skin: 3, shoes: 0xfde047, scale: 0.55, play: "wave", gait: "walk" },
  kakui: { studioId: "kid_kakui",  top: 0x0d9488, sleeve: "short", pants: 0x1e40af, hair: "short", skin: 1, shoes: 0xffffff, glasses: 1, scale: 0.67, play: "work", gait: "walk" },
  fai: { studioId: "cyclist_ah_fai",  top: 0xb45309, sleeve: "short", pants: 0x1e293b, hair: "short", skin: 4, shoes: 0x111827, gait: "walk" },
  skeung: { studioId: "cyclist_siu_keung",  top: 0x15803d, sleeve: "short", pants: 0x1e3a8a, hair: "short", skin: 1, shoes: 0xf8fafc, glasses: 1, gait: "walk" }
};
// Everyday civilian pedestrians (excludes triad bosses/enforcers and blood-stained specialists).
STUDIO_STREET = ["keung", "may", "kwok", "fong", "ho", "leung", "cheung", "fook", "gan", "tat", "lin", "piu", "kwan", "choi"];
STUDIO_GANG = ["fei", "wah", "wai", "hung"];
STUDIO_KIDS = ["ming", "mei", "ahb", "sfong", "tim", "kit", "bobo", "kakui"];
outfits = STUDIO_STREET.map(function (key) { return STUDIO[key]; });
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  studioBuildCharacter(...args) {
    if (!this._initialized) this.init();
    return this._api.studioBuildCharacter(...args);
  }

  createHandProp(...args) {
    if (!this._initialized) this.init();
    return this._api.createHandProp(...args);
  }

  createKowloonRedStool(...args) {
    if (!this._initialized) this.init();
    return this._api.createKowloonRedStool(...args);
  }

  resetRigPose(...args) {
    if (!this._initialized) this.init();
    return this._api.resetRigPose(...args);
  }

  ensureRigGoodsBike(...args) {
    if (!this._initialized) this.init();
    return this._api.ensureRigGoodsBike(...args);
  }

  updateCharacterAnimation(...args) {
    if (!this._initialized) this.init();
    return this._api.updateCharacterAnimation(...args);
  }

  gradeFigureMat(...args) {
    if (!this._initialized) this.init();
    return this._api.gradeFigureMat(...args);
  }

  poseStudioCast(...args) {
    if (!this._initialized) this.init();
    return this._api.poseStudioCast(...args);
  }

  playerWear(...args) {
    if (!this._initialized) this.init();
    return this._api.playerWear(...args);
  }

  wearCopy(...args) {
    if (!this._initialized) this.init();
    return this._api.wearCopy(...args);
  }

  studioPick(...args) {
    if (!this._initialized) this.init();
    return this._api.studioPick(...args);
  }

  folkStub(...args) {
    if (!this._initialized) this.init();
    return this._api.folkStub(...args);
  }
  buildCharacter(spec, opts) {
    return this.studioBuildCharacter(spec, opts);
  }

}
