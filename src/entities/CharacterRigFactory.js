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
    const charCfg = this.context.config && this.context.config.entities && this.context.config.entities.characters;
    const propsCfg = this.context.config && this.context.config.entities && this.context.config.entities.props;
    if (!charCfg || !propsCfg) {
      throw new Error("CharacterRigFactory requires CityContext.config.entities.{characters,props}");
    }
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
// The old crop stopped at the top edge of the cube, so the temples and the
// forehead were bare skin and a child read as an old man. The hairline now
// sits just above the brow, and the sides meet the fringe.
// Centimetres in hip space. The bib clears the shirt by one centimetre.
// The fall hangs forward of the hips so a stride does not cut it.
function recipeOf(name) {
  const spec = charCfg.voxelBodyRecipes[name];
  return function (box, cut) {
    if (spec && spec.boxes) {
      for (let i = 0; i < spec.boxes.length; i++) {
        const b = spec.boxes[i];
        box(b[0], b[1], b[2], b[3], b[4], b[5]);
      }
    }
    if (cut && spec && spec.cuts) {
      for (let i = 0; i < spec.cuts.length; i++) {
        const c = spec.cuts[i];
        cut(c[0], c[1], c[2], c[3], c[4], c[5]);
      }
    }
  };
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
    const blocks = propsCfg.handProps[type];
    if (!blocks) return new THREE.Group();
    return buildVoxelCluster(blocks, propsCfg.handPropVoxelSize);
}


function createKowloonRedStool() {
    const g = buildVoxelCluster(propsCfg.redStool.blocks, propsCfg.redStool.voxelSize);
    g.visible = false;
    return g;
}


function createKowloonVoxelUmbrella(accentHex) {
    const umbCfg = propsCfg.umbrella;
    const accent = accentHex == null ? umbCfg.palette[0] : accentHex;
    const g = new THREE.Group();
    const v = umbCfg.voxelSize;
    const blocks = umbCfg.shaftBlocks.concat(
        umbCfg.accentDomeDims.map((d) => [d[0], d[1], d[2], d[3], d[4], d[5], accent]),
        umbCfg.rimBlocks,
        umbCfg.ribBlocks
    );
    g.add(buildVoxelCluster(blocks, v));

    // 8 animated canopy drip droplets
    const drips = [];
    const dc = umbCfg.drip;
    const dripMat = getVoxelMat(dc.color, dc.roughness, dc.metalness, dc.emissive, dc.opacity);
    dc.rimPoints.forEach(([dx, dy, dz], i) => {
        const d = new THREE.Mesh(unitBoxGeo, dripMat);
        d.scale.set(dc.scale[0], dc.scale[1], dc.scale[2]);
        d.position.set(dx, dy, dz);
        d.userData = { baseX: dx, baseY: dy, baseZ: dz, phase: i * dc.phaseStep };
        g.add(d);
        drips.push(d);
    });
    g.userData.drips = drips;
    g.visible = false;
    return g;
}


function createHeavyCarryCargoProp(type) {
    const spec = propsCfg.cargoProps[type] || propsCfg.cargoProps.market_crate;
    const meshGroup = buildVoxelCluster(spec.blocks, propsCfg.cargoVoxelSize);
    meshGroup.userData.propHeight = spec.propHeight;
    meshGroup.userData.cargoType = type;
    return meshGroup;
}


function createKowloonGoodsBicycle(cargoType = 'kerosene_tins') {
    const gb = propsCfg.goodsBicycle;
    const bike = new THREE.Group();
    const v = gb.voxelSize;

    // Heavy-duty black 28" Phoenix double-top-tube frame + handlebars + seat + rear rack
    bike.add(buildVoxelCluster(gb.frameBlocks, v));

    function makeSpokedWheel() {
        const w = new THREE.Group();
        const wh = gb.wheel;
        const r = wh.radius;
        const blocks = [];
        for (let i = 0; i < wh.spokes; i++) {
            const a = (i / wh.spokes) * Math.PI * 2;
            blocks.push([0, Math.sin(a) * r, Math.cos(a) * r, wh.tireSize[0], wh.tireSize[1], wh.tireSize[2], wh.tireColor]);
            blocks.push([
                0, Math.sin(a) * (r - wh.rimInset), Math.cos(a) * (r - wh.rimInset),
                wh.rimSize[0], wh.rimSize[1], wh.rimSize[2],
                wh.rimColor, 0, wh.rimRoughness, wh.rimMetalness
            ]);
        }
        for (let i = 0; i < wh.hubBlocks.length; i++) blocks.push(wh.hubBlocks[i]);
        w.add(buildVoxelCluster(blocks, v));
        return w;
    }

    const frontWheel = makeSpokedWheel();
    frontWheel.position.set(gb.wheel.frontPos[0] * v, gb.wheel.frontPos[1] * v, gb.wheel.frontPos[2] * v);
    bike.add(frontWheel);

    const rearWheel = makeSpokedWheel();
    rearWheel.position.set(gb.wheel.rearPos[0] * v, gb.wheel.rearPos[1] * v, gb.wheel.rearPos[2] * v);
    bike.add(rearWheel);

    const crank = new THREE.Group();
    crank.position.set(gb.crank.pos[0] * v, gb.crank.pos[1] * v, gb.crank.pos[2] * v);
    crank.add(buildVoxelCluster(gb.crank.blocks, v));
    bike.add(crank);

    // Mounted rear cargo load
    const cargo = createHeavyCarryCargoProp(cargoType);
    cargo.position.set(gb.cargoMount.pos[0] * v, gb.cargoMount.pos[1] * v, gb.cargoMount.pos[2] * v);
    cargo.scale.setScalar(gb.cargoMount.scale);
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

        const ad = charCfg.studioAvatarDetails;
        // Shoulder sweat towel
        if (b.towel) {
            spine.add(buildVoxelCluster([
                [-3.2, 12.2, 2.2, 2.2, 5.5, 1.2, ad.towelColor],
                [3.2, 12.2, 2.2, 2.2, 5.5, 1.2, ad.towelColor],
                [0, 14.5, -1.5, 8.2, 1.6, 2.8, ad.towelColor]
            ], 0.028 * hScale));
        }

        // Tool belt for Hardware / Electrician
        if (b.toolBelt) {
            spine.add(buildVoxelCluster([
                [0, 1.2, 0, 11.2 * wScale, 1.6, 6.8, ad.toolBeltColors.belt],
                [-4.8 * wScale, 0.8, 1.8, 2.2, 2.6, 2.0, ad.toolBeltColors.pouch],
                [4.8 * wScale, 0.8, 1.8, 2.2, 2.6, 2.0, ad.toolBeltColors.pouch]
            ], 0.032));
        }
    }

    const ad = charCfg.studioAvatarDetails;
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

    const mouth = new THREE.Mesh(unitBoxGeo, getVoxelMat(ad.mouthColor, 0.85));
    mouth.scale.set(1.8 * hv, 0.48 * hv, 0.3 * hv);
    mouth.position.set(0, 1.7 * hv, 3.46 * hv);
    head.add(mouth);

    // 3D Sweat Droplets (shown when overloaded carrying 4–5 items)
    const sweatDrops = [];
    const sweatMat = getVoxelMat(ad.sweatDrop.color, 0.2, 0.1, ad.sweatDrop.emissive, 0.85);
    for (let i = 0; i < 4; i++) {
        const sd = new THREE.Mesh(unitBoxGeo, sweatMat);
        sd.scale.set(0.018, 0.028, 0.018);
        sd.visible = false;
        head.add(sd);
        sweatDrops.push(sd);
    }

    // Hair Styles (Stepped Voxel Clusters)
    const hc = spec.hairColor;
    const hac = ad.hairAccessoryColors;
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
        const bandCol = spec.hairStyle === 'bandana_red' ? hac.bandanaRed : hac.headband;
        head.add(buildVoxelCluster([
            [0, 7.8, 0, 7.8, 1.8, 7.4, hc],
            [0, 6.2, 0, 7.6, 1.1, 7.3, bandCol],
            [0, 5.0, -3.6, 7.6, 4.4, 1.0, hc]
        ], hv));
    } else if (spec.hairStyle === 'headscarf_bun') {
        head.add(buildVoxelCluster([
            [0, 7.8, -0.2, 7.8, 2.0, 7.4, hac.headscarf],
            [-3.8, 5.4, -0.8, 1.1, 4.4, 5.8, hac.headscarf],
            [3.8, 5.4, -0.8, 1.1, 4.4, 5.8, hac.headscarf],
            [0, 5.2, -4.4, 3.2, 3.0, 2.2, hc]
        ], hv));
    } else if (spec.hairStyle === 'headlamp_cap') {
        head.add(buildVoxelCluster([
            [0, 7.8, 0, 7.8, 2.0, 7.6, hac.capCrown],
            [0, 6.8, 4.4, 6.8, 0.8, 2.6, hac.capBrim],
            [0, 7.6, 4.1, 2.2, 1.6, 1.2, hac.headlamp, hac.headlampEmissive] // headlamp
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
            [-4.2, 6.6, -0.6, 1.2, 0.8, 1.2, hac.pigtailTie],
            [4.2, 6.6, -0.6, 1.2, 0.8, 1.2, hac.pigtailTie]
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
    const gc = ad.glassesColors;
    if (spec.glasses === 'wireframe' || spec.glasses === 'reading') {
        head.add(buildVoxelCluster([
            [-1.7, 4.6, 3.6, 2.2, 1.6, 0.4, gc.wireframe, 0, 0.4, 0.7],
            [1.7, 4.6, 3.6, 2.2, 1.6, 0.4, gc.wireframe, 0, 0.4, 0.7],
            [0, 4.7, 3.6, 1.2, 0.4, 0.4, gc.wireframe]
        ], hv));
    } else if (spec.glasses === 'aviator' || spec.glasses === 'gold_tint') {
        const lensCol = spec.glasses === 'gold_tint' ? gc.goldTint : gc.aviator;
        head.add(buildVoxelCluster([
            [-1.7, 4.5, 3.65, 2.4, 1.8, 0.5, lensCol, 0, 0.25, 0.4],
            [1.7, 4.5, 3.65, 2.4, 1.8, 0.5, lensCol, 0, 0.25, 0.4],
            [0, 5.1, 3.65, 5.6, 0.4, 0.4, gc.aviatorBar]
        ], hv));
    }

    // 3D Facial Hair / Cigarette
    if (spec.facialHair === 'goatee_white' || spec.facialHair === 'long_beard') {
        const len = spec.facialHair === 'long_beard' ? 4.2 : 2.4;
        head.add(buildVoxelCluster([
            [0, 0.2 - len * 0.35, 3.3, 2.4, len, 1.6, ad.beardColors.upper],
            [0, -0.4 - len * 0.45, 3.3, 1.4, len * 0.6, 1.2, ad.beardColors.lower]
        ], hv));
    } else if (spec.facialHair === 'cigarette') {
        head.add(buildVoxelCluster([
            [0.9, 1.8, 4.2, 0.6, 0.6, 2.2, ad.cigaretteColors.paper],
            [0.9, 1.8, 5.4, 0.65, 0.65, 0.6, ad.cigaretteColors.ash, ad.cigaretteColors.ember]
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
            const tat = new THREE.Mesh(unitBoxGeo, getVoxelMat(ad.tattooColor, 0.85));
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
            const wMesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(ad.goldWatchColor, 0.35, 0.75));
            wMesh.scale.set(armW * 1.08, 0.028, armW * 1.08);
            wMesh.position.set(0, -lowerLen * 0.82, 0);
            elbow.add(wMesh);
        }
        if (b.jadeBangle && side === 1) {
            const jMesh = new THREE.Mesh(unitBoxGeo, getVoxelMat(ad.jadeBangleColor, 0.35, 0.15));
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
    playerWear.picked = wearCopy(STUDIO[charCfg.rosters.playerKey], { gait: "walk", role: null, prop: null });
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
const sk = charCfg.skeleton;
THIGH_L = sk.thighL, SHIN_L = sk.shinL, UPPER_L = sk.upperL, FORE_L = sk.foreL;
FIG_SCALE = sk.figScale;
// Eye of a standing resident, metres above the feet, after the figure is
// scaled to the shopfronts. The hip rests on a leg whose knee is still soft.
WALK_EYE = (function () {
  const wp = sk.walkEyePose;
  const hip = THIGH_L + SHIN_L * Math.cos(wp.knee) + wp.hipLift;
  const eye = hip + wp.eyeUp * Math.cos(wp.lean) - wp.eyeFwd * Math.sin(wp.lean);
  return eye * FIG_SCALE;
})();
// Centimetre voxels. The rig still bends at the same joints, so a squat and a
// carried pole keep their places. The whole figure is scaled to the lanes.
cuffGeo = new THREE.BoxGeometry(sk.cuffBox[0], sk.cuffBox[1], sk.cuffBox[2]);
collarGeo = new THREE.BoxGeometry(sk.collarBox[0], sk.collarBox[1], sk.collarBox[2]);
bandGeo = new THREE.BoxGeometry(sk.bandBox[0], sk.bandBox[1], sk.bandBox[2]);
figGeo = {};
Object.keys(sk.figGeoBoxes).forEach(function (k) {
  const b = sk.figGeoBoxes[k];
  figGeo[k] = new THREE.BoxGeometry(b[0], b[1], b[2]);
  addTangents(figGeo[k]);
});
[cuffGeo, collarGeo, bandGeo].forEach(addTangents);
figCloth = {};
const lm = charCfg.legacyMaterials;
const lc = lm.colors;
eyeWhite = new THREE.MeshStandardMaterial({ color: lc.eyeWhite, roughness: 0.45, clippingPlanes: __bus.clips });
irisMat = new THREE.MeshStandardMaterial({ color: lc.iris, roughness: 0.4, metalness: 0.04, clippingPlanes: __bus.clips });
pupilMat = new THREE.MeshStandardMaterial({ color: lc.pupil, roughness: 0.3, clippingPlanes: __bus.clips });
eyeWhite.userData.streetGrade = irisMat.userData.streetGrade = pupilMat.userData.streetGrade = "figure";
catchMat = new THREE.MeshBasicMaterial({ color: lc.catch, clippingPlanes: __bus.clips });
lipMat = clothMat(lc.lip, 0.55);
mouthDark = clothMat(lc.mouthDark, 0.55);
toothMat = new THREE.MeshStandardMaterial({ color: lc.tooth, roughness: 0.42, metalness: 0, clippingPlanes: __bus.clips });
toothMat.userData.streetGrade = "figure";
lipDeep = clothMat(lc.lipDeep, 0.5);
nostrilMat = clothMat(lc.nostril, 0.7);
buckleMat = clothMat(lc.buckle, 0.35);
apronMat = clothMat(lc.apron, 0.94, "cloth");
apronHemMat = clothMat(lc.apronHem, 0.96, "cloth");
bambooMat = clothMat(lc.bamboo, 0.96);
ropeMat = clothMat(lc.rope, 0.92);
capMat = clothMat(lc.cap, 0.72);
vegGreen = clothMat(lc.vegGreen, 0.86);
vegOrange = clothMat(lc.vegOrange, 0.8);
soleMat = clothMat(lc.sole, 0.9);
bucketMetal = new THREE.MeshStandardMaterial({ color: lc.bucketMetal, roughness: 0.86, metalness: 0.08, clippingPlanes: __bus.clips });
bucketRed = new THREE.MeshStandardMaterial({ color: lc.bucketRed, roughness: 0.84, metalness: 0.04, clippingPlanes: __bus.clips });
shaftMat = new THREE.MeshStandardMaterial({ color: lc.shaft, roughness: 0.62, metalness: 0.22, clippingPlanes: __bus.clips });
bucketMetal.userData.streetGrade = bucketRed.userData.streetGrade = shaftMat.userData.streetGrade = "figure";
blobMat = new THREE.MeshBasicMaterial({
  color: lc.blob, transparent: true, opacity: 0.18, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  clippingPlanes: __bus.clips
});
bagMats = lm.bags.map(color => {
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.78, metalness: 0.02, transparent: true, opacity: 0.8,
    clippingPlanes: __bus.clips
  });
  mat.userData.streetGrade = "figure";
  return mat;
});
figCloth.stripe = wearTex(function (g) {
  g.fillStyle = lm.stripePrint.base;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = lm.stripePrint.band;
  g.fillRect(0, 4, 64, 12);
  g.fillRect(0, 36, 64, 12);
  g.fillStyle = "rgba(28,36,44,0.16)";
  g.fillRect(0, 4, 64, 1);
  g.fillRect(0, 15, 64, 1);
  g.fillRect(0, 36, 64, 1);
  g.fillRect(0, 47, 64, 1);
});
figCloth.check = wearTex(function (g) {
  g.fillStyle = lm.checkPrint.base;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = lm.checkPrint.alt;
  g.fillRect(32, 0, 32, 32);
  g.fillRect(0, 32, 32, 32);
  g.fillStyle = lm.checkPrint.line;
  g.fillRect(0, 0, 64, 2);
  g.fillRect(0, 0, 2, 64);
  g.fillRect(0, 30, 64, 3);
  g.fillRect(30, 0, 3, 64);
});
(function rwbBag() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const g = c.getContext("2d");
  lm.rwbBagStripes.forEach((col, i) => {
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
cigPaper = new THREE.MeshStandardMaterial({ color: lc.cigPaper, roughness: 0.72, metalness: 0, clippingPlanes: __bus.clips });
cigPaper.userData.streetGrade = "figure";
hairMats = {
  short: clothMat(lm.hair.short, 0.92, "hair"),
  bob: clothMat(lm.hair.bob, 0.9, "hair"),
  bun: clothMat(lm.hair.bun, 0.88, "hair"),
  grey: clothMat(lm.hair.grey, 0.85, "hair")
};
skinMats = lm.skins.map((c, i) => clothMat(c, 1, i === 3 ? "skinAged" : "skin"));
// One centimetre, shared by the head, the clothes and the things they carry.
// Runs of the same block become one face, so a person stays a handful of draws.
VOX = sk.vox;
// A rain umbrella sized to the figure, before FIG_SCALE. An adult is about
// 1.7 m here and ends up near 1.4 m tall, so a 1.04 m canopy becomes about
// 85 cm in the street: wide enough to cover the head even though the shaft
// sits beside it, with the rim a few centimetres above the hair.
UMBRELLA = propsCfg.umbrella.legacyCanopy;
skullCells = occupy(recipeOf("skull"));
const fb = sk.partFaceBoxes;
parts = {
  skull: geoFrom(skullCells, false),
  short: geoFrom(outside(recipeOf("hairShort"), skullCells), false),
  bob: geoFrom(outside(recipeOf("hairBob"), skullCells), false),
  bun: geoFrom(outside(recipeOf("hairBun"), skullCells), false),
  grey: geoFrom(outside(recipeOf("hairGrey"), skullCells), false),
  cap: geoFrom(outside(recipeOf("cap"), skullCells), false),
  burns: geoFrom(outside(recipeOf("burns"), skullCells), false),
  lips: geoFrom(occupy(recipeOf("lips")), false),
  torso: part(recipeOf("torso"), true),
  pelvis: part(recipeOf("pelvis"), true),
  neck: part(recipeOf("neck"), true),
  skirt: part(recipeOf("skirt"), false),
  apron: part(recipeOf("apron"), false),
  apronHem: part(recipeOf("apronHem"), false),
  apronStraps: part(recipeOf("apronStraps"), false),
  thigh: part(recipeOf("thigh"), true),
  shin: part(recipeOf("shin"), true),
  knee: part(recipeOf("knee"), true),
  upper: part(recipeOf("upper"), true),
  fore: part(recipeOf("fore"), true),
  hand: part(recipeOf("hand"), false),
  shoe: part(recipeOf("shoe"), false),
  sole: part(recipeOf("sole"), false),
  slipper: part(recipeOf("slipper"), false),
  canopy: part(recipeOf("canopy"), true),
  sack: part(recipeOf("sack"), true),
  basket: part(recipeOf("basket"), true),
  bucket: part(recipeOf("bucket"), true),
  eyeWhite: new THREE.BoxGeometry(fb.eyeWhite[0], fb.eyeWhite[1], fb.eyeWhite[2]),
  pupil: new THREE.BoxGeometry(fb.pupil[0], fb.pupil[1], fb.pupil[2]),
  brow: new THREE.BoxGeometry(fb.brow[0], fb.brow[1], fb.brow[2]),
  mouthLine: new THREE.BoxGeometry(fb.mouthLine[0], fb.mouthLine[1], fb.mouthLine[2]),
  nose: new THREE.BoxGeometry(fb.nose[0], fb.nose[1], fb.nose[2])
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
CHARACTER_SPECS = charCfg.characterSpecs;
ANIMATION_STATES = charCfg.animationStates;
ROLE_LOCATION_MAPPING = charCfg.roleLocationMapping;
CARGO_CATALOG = propsCfg.cargoCatalog;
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

UMBRELLA_PALETTE = propsCfg.umbrella.palette;

// The city still asks for a Group and the older clip names. The studio
// builds a rig and speaks its own clip ids. This is the join.
STUDIO_CLIP = charCfg.studioClip;
STUDIO_BY_ID = {};
for (let studioI = 0; studioI < CHARACTER_SPECS.length; studioI++) {
  STUDIO_BY_ID[CHARACTER_SPECS[studioI].id] = CHARACTER_SPECS[studioI];
}
STUDIO_ID_ALIAS = charCfg.studioIdAlias;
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
STUDIO = charCfg.studio;
// Everyday civilian pedestrians (excludes triad bosses/enforcers and blood-stained specialists).
STUDIO_STREET = charCfg.rosters.street;
STUDIO_GANG = charCfg.rosters.gang;
STUDIO_KIDS = charCfg.rosters.kids;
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
