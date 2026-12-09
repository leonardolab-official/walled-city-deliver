// Perimeter carriageways (Tung Tau Tsuen Rd, Tung Tsing Rd, Carpenter Rd), kerbs, vehicle/bicycle fleet, headlight beams, and traffic kinematics.

import { SITE_W, SITE_D, SHEAR_K, PRNG } from "../config/CityConstants.js";
export class RoadTrafficSystem {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerWorld("traffic", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const mulberry32 = PRNG.mulberry32;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    const trafficCfg = this.context.config && this.context.config.world.traffic;
    if (!trafficCfg) {
      throw new Error("RoadTrafficSystem requires CityContext.config.world.traffic");
    }
    let ROAD_BEAMS, roadCast, ROAD_CAST_DECL, ROAD_CAST, ROAD_LAMPS, ROAD_STREET, roads, traffic;


function bakeFleet() {
  for (let i = 0; i < traffic.length; i++) {
    const ride = traffic[i].userData.ride;
    if (!ride || !ride.shell) continue;
    const shell = ride.shell;
    const wheels = new Set(ride.wheels);
    const groups = [];
    for (let c = 0; c < shell.children.length; c++) {
      const child = shell.children[c];
      if (child.isGroup && !wheels.has(child) && child !== ride.fare && child !== ride.rider && child !== ride.crank) groups.push(child);
    }
    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      group.updateMatrix();
      const kids = group.children.slice();
      for (let k = 0; k < kids.length; k++) {
        const obj = kids[k];
        if (!obj.isMesh || obj.children.length) continue;
        obj.applyMatrix4(group.matrix);
        shell.add(obj);
      }
      if (!group.children.length) shell.remove(group);
    }
    const skip = new Set(ride.tails.concat(ride.riders));
    if (ride.signMesh) skip.add(ride.signMesh);
    if (ride.signFaces) for (let s = 0; s < ride.signFaces.length; s++) skip.add(ride.signFaces[s]);
    __bus.bakeDirect(shell, skip);
  }
}

    this.context.expose({
      bakeFleet: { get: () => bakeFleet, enumerable: true, configurable: true },
      ROAD_BEAMS: { get: () => ROAD_BEAMS, set: (v) => { ROAD_BEAMS = v; }, enumerable: true, configurable: true },
      roadCast: { get: () => roadCast, set: (v) => { roadCast = v; }, enumerable: true, configurable: true },
      roads: { get: () => roads, set: (v) => { roads = v; }, enumerable: true, configurable: true },
      traffic: { get: () => traffic, set: (v) => { traffic = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      bakeFleet
    };
    Object.defineProperties(this, {
      ROAD_BEAMS: { get: () => ROAD_BEAMS, set: (v) => { ROAD_BEAMS = v; }, enumerable: true, configurable: true },
      roadCast: { get: () => roadCast, set: (v) => { roadCast = v; }, enumerable: true, configurable: true },
      roads: { get: () => roads, set: (v) => { roads = v; }, enumerable: true, configurable: true },
      traffic: { get: () => traffic, set: (v) => { traffic = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
// Wet asphalt throws the real lamps away at a grazing angle, and the mirror
// then covers whatever was painted underneath it. These uniforms lay a pool
// on the carriageway after that mirror: one slot for each motor vehicle.
ROAD_BEAMS = trafficCfg.roadBeams;
roadCast = {
  streetPos: { value: Array.from({ length: 16 }, () => new THREE.Vector3(0, -1, 0)) },
  beamPos: { value: Array.from({ length: ROAD_BEAMS }, () => new THREE.Vector3(0, -1, 0)) },
  beamDir: { value: Array.from({ length: ROAD_BEAMS }, () => new THREE.Vector3(1, 0, 0)) }
};
ROAD_CAST_DECL = [
  "uniform vec3 uStreetPos[16];",
  "uniform vec3 uBeamPos[" + ROAD_BEAMS + "];",
  "uniform vec3 uBeamDir[" + ROAD_BEAMS + "];",
  "uniform float uRoadNight;",
  "uniform float uStreetOn;",
  "uniform float uBeamGain;"
].join("\n");
// Headlight lobes, before tone mapping. The streetlight pool is painted
// later, on top of the wet mirror.
ROAD_CAST = (function () {
  const lines = ["float head = 0.0;", "float tail = 0.0;"];
  for (let i = 0; i < ROAD_BEAMS; i++) {
    lines.push(
      "{ vec3 bp = uBeamPos[" + i + "];",
      "if (bp.y > 0.0) {",
      "vec3 bd = uBeamDir[" + i + "];",
      "vec2 fwd = vec2(bd.x, 0.0);",
      "vec2 nose = bp.xz;",
      "vec2 to = vRoadWorld - nose;",
      "float along = dot(to, fwd);",
      "float side2 = max(dot(to, to) - along * along, 0.0);",
      // The throw starts just ahead of the bumper and stays inside the lane.
      "if (along > 0.0) {",
      "float beam = smoothstep(0.25, 1.8, along) * exp(-along * 0.105) * exp(-side2 / (1.45 + along * 0.22));",
      "head += beam * 2.8 * bd.z;",
      "}",
      // Running lamps behind the bumper. bp.y above 1.2 is the brake.
      "vec2 tailP = nose - fwd * bd.y;",
      "vec2 toT = vRoadWorld - tailP;",
      "float back = dot(toT, -fwd);",
      "if (back > 0.0) {",
      "float sideT = max(dot(toT, toT) - back * back, 0.0);",
      "float brake = step(1.2, bp.y);",
      "tail += exp(-back * 0.5) * exp(-sideT / 0.85) * mix(1.15, 2.4, brake) * bd.z;",
      "}",
      "} }"
    );
  }
  lines.push(
    "float headLit = 1.0 - exp(-head * 0.72);",
    "float tailLit = 1.0 - exp(-tail * 0.9);",
    "float roadUp = clamp(vWetN.y * 0.7 + 0.3, 0.0, 1.0);"
  );
  return lines.join("\n");
})();
// The wet mirror is mixed on top of the carriageway, so a beam painted
// underneath it disappears. This sits on the finished road: warm ahead of
// the bumper, red behind it, compressed so the core is not a white disc.
ROAD_LAMPS = [
  "float lampsLive = max(uRoadNight, clamp(uWet, 0.0, 1.0) * 0.75);",
  "vec3 carLamp = vec3(1.0, 0.93, 0.78) * headLit + vec3(0.78, 0.12, 0.06) * tailLit;",
  "carLamp *= lampsLive * roadUp * uBeamGain * mix(1.0, 0.84, clamp(uWet, 0.0, 1.0));",
  "gl_FragColor.rgb += carLamp / (1.0 + carLamp * 0.85);"
].join("\n");
// Painted after the wet mirror, which would otherwise hide a pool drawn
// underneath it. An oval under each head: long down the carriageway, short
// across it, so the near lane lights up and the far side stays dark.
ROAD_STREET = (function () {
  const lines = ["float streetPool = 0.0;"];
  for (let i = 0; i < 16; i++) {
    lines.push(
      "{ vec3 lp = uStreetPos[" + i + "];",
      "if (lp.y > 0.0) {",
      "vec2 dd = vRoadWorld - lp.xz;",
      "float r = dd.x * dd.x / 78.0 + dd.y * dd.y / 15.0;",
      "streetPool += exp(-r) + exp(-r * 4.4) * 1.35;",
      "} }"
    );
  }
  lines.push(
    "vec3 poolCol = vec3(1.0, 0.78, 0.46) * streetPool * uStreetOn * roadUp * 0.68;",
    "gl_FragColor.rgb += poolCol / (1.0 + poolCol * 0.7);"
  );
  return lines.join("\n");
})();
roads = new THREE.Group();
roads.userData.keepShear = true;
scene.add(roads);
// One carriageway: Tung Tau Tsuen Road, north of the wall. The 1987 photographs
// (Girard, Suddaby) put the buses, taxis, and the street lamps on that road.
// The south edge is the shopping front, not a second vehicle road.
traffic = [];
(function outerCarriageways() {
  function worn(seed, base, specks) {
    const S = 256;
    const c = document.createElement("canvas");
    c.width = S; c.height = S;
    const g = c.getContext("2d");
    const rng = mulberry32(seed);
    g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < specks; i++) {
      const n = base[0] * (0.45 + rng() * 0.7);
      g.fillStyle = `rgba(${n|0},${(n - 2)|0},${(n - 4)|0},${0.18 + rng() * 0.35})`;
      g.fillRect(rng() * S, rng() * S, 2 + rng() * 10, 1 + rng() * 4);
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(16,14,12,${0.12 + rng() * 0.2})`;
      g.fillRect(rng() * S, rng() * S, 24 + rng() * 70, 8 + rng() * 28);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }
  const cw = trafficCfg.carriageway;
  const p = trafficCfg.paints;
  const asphaltMap = worn(cw.asphaltSeed, cw.asphaltBase, cw.asphaltSpecks);
  asphaltMap.repeat.set(0.25, 0.25);
  const asphalt = new THREE.MeshStandardMaterial({ map: asphaltMap, color: 0xffffff, roughness: 0.94, metalness: 0.02 });
  const kerbMap = worn(cw.kerbSeed, cw.kerbBase, cw.kerbSpecks);
  kerbMap.repeat.set(1.15, 1.15);
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbMap, color: cw.kerbTint, roughness: 0.96 });
  const paint = new THREE.MeshStandardMaterial({ color: cw.lanePaint, roughness: 0.92 });
  // The ground feathers out between 8 m and 52 m past the lot. The roads run to that edge and fade with it.
  function fadeWithGround(mat, wetSurface) {
    mat.transparent = true;
    mat.depthWrite = true;
    mat.onBeforeCompile = shader => {
      if (wetSurface) {
        shader.uniforms.uWet = __bus.uWet;
        shader.uniforms.uWetCol = __bus.uWetCol;
        shader.uniforms.uWetTime = __bus.uWetTime;
        shader.uniforms.uWetNight = __bus.uWetNight;
        shader.uniforms.uWetRefl = __bus.uWetRefl;
        shader.uniforms.uWetRes = __bus.uWetRes;
        shader.uniforms.uWetReflOn = __bus.uWetReflOn;
        shader.uniforms.uWetMatrix = __bus.uWetMatrix;
        __bus.bindFx(shader);
        shader.uniforms.uStreetPos = roadCast.streetPos;
        shader.uniforms.uBeamPos = roadCast.beamPos;
        shader.uniforms.uBeamDir = roadCast.beamDir;
        shader.uniforms.uRoadNight = __bus.uRoadNight;
        shader.uniforms.uStreetOn = __bus.uStreetOn;
        shader.uniforms.uBeamGain = __bus.uBeamGain;
      }
      shader.vertexShader = (wetSurface
        ? "varying vec2 vRoadWorld;\nvarying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n"
        : "varying vec2 vRoadWorld;\n") + shader.vertexShader.replace(
        "#include <project_vertex>",
        "vRoadWorld = (modelMatrix * vec4(transformed, 1.0)).xz;\n" + (wetSurface ? __bus.WET_VERT + "\n" : "") + "#include <project_vertex>"
      );
      let frag = (wetSurface ? "varying vec2 vRoadWorld;\n" + __bus.WET_DECL + ROAD_CAST_DECL + "\n" : "varying vec2 vRoadWorld;\n") + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", wetSurface ? "#include <normal_fragment_maps>\n" + __bus.wetSurfaceChunk("vRoadWorld") : "#include <normal_fragment_maps>");
      if (wetSurface) {
        frag = frag.replace("#include <lights_fragment_begin>", __bus.QUIET_LIGHTS);
        // A flat wet carriageway turns the moon and the fill into one clipped highlight.
        frag = frag.replace(
          "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;",
          [
            "float nightSheen = clamp(uWetNight, 0.0, 1.0);",
            "reflectedLight.directSpecular *= mix(1.0, 0.0, nightSheen);",
            "reflectedLight.indirectSpecular *= mix(1.0, 0.22, nightSheen);",
            "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;"
          ].join("\n")
        );
        frag = frag.replace(
          "gl_FragColor = vec4( outgoingLight, diffuseColor.a );",
          ROAD_CAST + "\ngl_FragColor = vec4( outgoingLight, diffuseColor.a );"
        );
      }
      if (!wetSurface && mat.isMeshStandardMaterial) {
        __bus.quietLightShader(shader);
        if (mat.userData.streetGrade) __bus.streetGradeShader(shader, mat.userData.streetGrade);
        frag = (shader.fragmentShader.indexOf("vRoadWorld") < 0 ? "varying vec2 vRoadWorld;\n" : "") + shader.fragmentShader;
      }
      shader.fragmentShader = frag
        .replace("#include <fog_fragment>", [
        wetSurface ? "" : "vec2 gw = vRoadWorld;",
        wetSurface ? __bus.WET_GLINT : "",
        wetSurface ? ROAD_LAMPS : "",
        wetSurface ? ROAD_STREET : "",
        "float xEdge = " + SHEAR_K.toFixed(6) + " * gw.y;",
        "float outX = max(max(xEdge - gw.x, gw.x - (xEdge + " + SITE_W.toFixed(1) + ")), 0.0);",
        "float outZ = max(max(-gw.y, gw.y - " + SITE_D.toFixed(1) + "), 0.0);",
        "float outside = length(vec2(outX, outZ));",
        "float wobble = sin(gw.x * 0.085) * 2.4 + sin(gw.y * 0.07 + gw.x * 0.04) * 1.8;",
        "float edgeT = smoothstep(8.0, 52.0, outside + wobble);",
        "edgeT = edgeT * edgeT * (3.0 - 2.0 * edgeT);",
        "gl_FragColor.a *= 1.0 - edgeT;",
        "#ifdef USE_FOG",
        "  float fogFactor = smoothstep(fogNear * 2.4, fogFar, fogDepth);",
        "  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);",
        "#endif"
      ].join("\n"));
    };
    if (!wetSurface && mat.isMeshStandardMaterial && !mat.customProgramCacheKey) {
      mat.customProgramCacheKey = function () {
        const grade = mat.userData.streetGrade || "";
        return "roadFade|quiet" + (grade ? "|" + grade : "");
      };
    }
  }
  const walkwayMap = worn(cw.walkwaySeed, cw.walkwayBase, cw.walkwaySpecks);
  walkwayMap.repeat.set(0.32, 0.32);
  const walkwayMat = new THREE.MeshStandardMaterial({ map: walkwayMap, color: cw.walkwayTint, roughness: 0.94, metalness: 0.01 });
  fadeWithGround(asphalt, true);
  fadeWithGround(kerbMat, true);
  fadeWithGround(walkwayMat, true);
  asphalt.customProgramCacheKey = function () { return "roadCast"; };
  kerbMat.customProgramCacheKey = function () { return "roadCast"; };
  walkwayMat.customProgramCacheKey = function () { return "roadCast"; };
  fadeWithGround(paint, false);
  scene.userData.roadWet = { asphalt, kerb: kerbMat, walkway: walkwayMat };
  function slab(w, h, d, x, y, z, mat) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
      if (ax >= ay && ax >= az) uv.setXY(i, pz, py);
      else if (ay >= az) uv.setXY(i, px, pz);
      else uv.setXY(i, px, py);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.userData.roadSlab = 1;
    roads.add(mesh);
    return mesh;
  }
  const x0 = -cw.overhangX, x1 = SITE_W + cw.overhangX, xc = (x0 + x1) / 2, xw = x1 - x0;
  // Raised paved north sidewalk (z = +0.10 to -2.86, top y = 0.18) flush with the near kerb stone.
  slab(xw, 0.18, 2.96, xc, 0.09, -1.38, walkwayMat);
  slab(xw, 0.16, 0.38, xc, 0.10, -3.05, kerbMat);
  // Carriageway asphalt (z = -3.20 to -15.80) tucks cleanly under both kerbs with zero gutter gap.
  slab(xw, 0.07, 12.60, xc, 0.05, -9.50, asphalt);
  // Matching far-side kerb stone (z = -15.80 to -16.18, top y = 0.18) and opposite footpath strip.
  slab(xw, 0.16, 0.38, xc, 0.10, -15.99, kerbMat);
  slab(xw, 0.18, 2.80, xc, 0.09, -17.58, walkwayMat);
  function dashes(z, xStart) {
    for (let x = xStart; x < x1 - 6; x += cw.dashStep) {
      slab(3.4, 0.02, 0.16, x, 0.1, z, paint);
    }
  }
  dashes(cw.dashZ, x0 + 6);
  // Bodies and glass share the opaque pass. A window is a solid pane, so the
  // cabin behind it is never drawn.
  function fadeSolid(mat) {
    mat.customProgramCacheKey = function () {
      const grade = mat.userData.streetGrade || "";
      return "roadFadeSolid|quiet" + (grade ? "|" + grade : "");
    };
    mat.onBeforeCompile = shader => {
      shader.vertexShader = "varying vec2 vRoadWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        "vRoadWorld = (modelMatrix * vec4(transformed, 1.0)).xz;\n#include <project_vertex>"
      );
      // The grade needs the body normal and the fog hook still in place.
      // Roads skip the scene-wide pass, so the coat is compiled here.
      __bus.quietLightShader(shader, true);
      if (mat.userData.streetGrade) __bus.streetGradeShader(shader, mat.userData.streetGrade);
      shader.fragmentShader = "varying vec2 vRoadWorld;\n" + shader.fragmentShader.replace("#include <fog_fragment>", [
        "vec2 gw = vRoadWorld;",
        "float xEdge = " + SHEAR_K.toFixed(6) + " * gw.y;",
        "float outX = max(max(xEdge - gw.x, gw.x - (xEdge + " + SITE_W.toFixed(1) + ")), 0.0);",
        "float outZ = max(max(-gw.y, gw.y - " + SITE_D.toFixed(1) + "), 0.0);",
        "float outside = length(vec2(outX, outZ));",
        "float wobble = sin(gw.x * 0.085) * 2.4 + sin(gw.y * 0.07 + gw.x * 0.04) * 1.8;",
        "float edgeT = smoothstep(8.0, 52.0, outside + wobble);",
        "edgeT = edgeT * edgeT * (3.0 - 2.0 * edgeT);",
        "if (edgeT > 0.92) discard;",
        "if (edgeT > 0.35) {",
        "  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);",
        "  if (n < smoothstep(0.35, 0.92, edgeT)) discard;",
        "}",
        "#ifdef USE_FOG",
        "  float fogFactor = smoothstep(fogNear * 2.4, fogFar, fogDepth);",
        "  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);",
        "#endif"
      ].join("\n"));
    };
  }
  function solid(color, rough, metal, grade) {
    const mat = new THREE.MeshStandardMaterial({
      color: color, roughness: rough == null ? 0.6 : rough, metalness: metal || 0
    });
    mat.userData.streetGrade = grade || "ride";
    fadeSolid(mat);
    return mat;
  }
  function glow(color, emissive, intensity) {
    const mat = new THREE.MeshStandardMaterial({
      color: color, emissive: emissive, emissiveIntensity: intensity,
      roughness: 0.34, metalness: 0.04
    });
    fadeWithGround(mat);
    mat.depthWrite = false;
    return mat;
  }
  const busRed = solid(p.busRed, 0.48, 0.04);
  const cream = solid(p.cream, 0.72, 0);
  const miniCream = solid(p.miniCream, 0.42, 0.06);
  const kmbCream = solid(p.kmbCream, 0.5, 0.03);
  // Kowloon Motor Bus, through the 1980s: cream above, red below, red roof.
  // The later orange fleet colour is a 1990s change.
  const kmbOrange = solid(p.kmbOrange, 0.5, 0.04);
  // 1980s Hong Kong urban taxis: crimson red body with metallic silver roof.
  const taxiRed = solid(p.taxiRed, 0.3, 0.1);
  const taxiRoof = solid(p.taxiRoof, 0.26, 0.56);
  const silver = solid(p.silver, 0.32, 0.55);
  const ivory = solid(p.ivory, 0.5, 0.04);
  const carBlue = solid(p.carBlue, 0.48, 0.05);
  const carMaroon = solid(p.carMaroon, 0.48, 0.05);
  const carWhite = solid(p.carWhite, 0.46, 0.04);
  const vanCream = solid(p.vanCream, 0.58, 0.03);
  const vanWhite = solid(p.vanWhite, 0.5, 0.04);
  const lorryBlue = solid(p.lorryBlue, 0.58, 0.05);
  const lorryGreen = solid(p.lorryGreen, 0.58, 0.04);
  const bedWood = solid(p.bedWood, 0.84, 0);
  const canvasMat = solid(p.canvas, 0.86, 0);
  const crateMat = solid(p.crate, 0.78, 0);
  const crateDark = solid(p.crateDark, 0.8, 0);
  const bumperMat = solid(p.bumper, 0.38, 0.62);
  const steel = solid(p.steel, 0.3, 0.7);
  const rubber = solid(p.rubber, 0.92, 0);
  const skinMat = solid(p.skin, 0.6, 0, "figure");
  const plateW = solid(p.plateWhite, 0.55, 0.05);
  const plateY = solid(p.plateYellow, 0.5, 0.06);
  const grilleMat = solid(p.grille, 0.45, 0.4);
  const blindMat = solid(p.blind, 0.4, 0.1);
  // One opaque pane for every window. The canvas is smoked glass with a
  // horizon band. The grade adds a thin sky fresnel, and rain picks up the
  // same wet mirror the carriageway uses.
  const glassTex = document.createElement("canvas");
  glassTex.width = 64;
  glassTex.height = 64;
  const glassInk = glassTex.getContext("2d");
  const glassGrad = glassInk.createLinearGradient(0, 0, 0, 64);
  glassGrad.addColorStop(0, "#7d9098");
  glassGrad.addColorStop(0.28, "#4a5c66");
  glassGrad.addColorStop(1, "#1c282e");
  glassInk.fillStyle = glassGrad;
  glassInk.fillRect(0, 0, 64, 64);
  glassInk.fillStyle = "rgba(214, 224, 228, 0.32)";
  glassInk.fillRect(0, 16, 64, 7);
  glassInk.strokeStyle = "rgba(18, 14, 10, 0.38)";
  glassInk.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    glassInk.beginPath();
    glassInk.moveTo(6 + i * 10, 0);
    glassInk.lineTo(2 + i * 10, 64);
    glassInk.stroke();
  }
  const glassMap = new THREE.CanvasTexture(glassTex);
  glassMap.wrapS = glassMap.wrapT = THREE.RepeatWrapping;
  glassMap.anisotropy = 2;
  const glass = new THREE.MeshStandardMaterial({
    map: glassMap, color: 0xffffff, roughness: 0.4, metalness: 0.48
  });
  glass.userData.streetGrade = "glass";
  fadeSolid(glass);
  const glassCompile = glass.onBeforeCompile;
  glass.onBeforeCompile = function (shader) {
    glassCompile(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      "gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);",
      [
        "float glassNdotV = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);",
        "float glassFres = pow(1.0 - glassNdotV, 2.4);",
        "vec3 glassSky = mix(vec3(0.22, 0.26, 0.28), vec3(0.74, 0.80, 0.84), clamp(normal.y * 0.55 + 0.5, 0.0, 1.0));",
        "gl_FragColor.rgb = mix(gl_FragColor.rgb, glassSky, glassFres * 0.2);",
        "gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);"
      ].join("\n")
    );
  };
  glass.customProgramCacheKey = function () { return "roadFadeSolid|quiet|glass|pane"; };
  const sideGlass = glass;
  const pane = solid(p.pane, 0.45, 0.06);
  const headMat = glow(0xfff4dc, 0xffe4ae, 0.45);
  const tailOff = glow(0x7a1614, 0xff241c, 0.22);
  const tailOn = glow(0xff3a30, 0xff1a14, 2.4);
  const signOn = glow(0xfff0c4, 0xffb43c, 1.6);
  const signOff = glow(0xe8e0d2, 0xffe6c0, 0.05);
  const bulbMat = glow(0xffe6c4, 0xffc890, 0);
  const markerMat = glow(0xffa040, 0xff8a18, 0.55);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x12100e, transparent: true, opacity: 0.28, depthWrite: false });
  fadeWithGround(blobMat);
  blobMat.depthWrite = false;
  traffic.head = headMat;
  traffic.bulb = bulbMat;
  traffic.tailOn = tailOn;
  traffic.tailOff = tailOff;
  traffic.signOn = signOn;
  traffic.signOff = signOff;
  traffic.marker = markerMat;
  const chrome = solid(p.chrome, 0.18, 0.86);
  const blackTrim = solid(p.blackTrim, 0.58, 0.14);
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  // Indexed, so a body can wear a different texture on each face.
  const boxFaces = new THREE.BoxGeometry(1, 1, 1);
  const tireCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  tireCyl.rotateX(Math.PI / 2);
  const roundCache = new Map();
  function roundedBox(w, h, d, radius, seg) {
    const r = Math.max(0.001, Math.min(radius, w / 2, h / 2, d / 2));
    const segN = Math.max(1, seg | 0);
    const key = w.toFixed(3) + "|" + h.toFixed(3) + "|" + d.toFixed(3) + "|" + r.toFixed(3) + "|" + segN;
    const hit = roundCache.get(key);
    if (hit) return hit;
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    const pos = [], nor = [], uvs = [], ind = [];
    function add(x, y, z, nx, ny, nz) {
      const i = pos.length / 3;
      pos.push(x, y, z);
      const L = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / L, ny / L, nz / L);
      uvs.push(0, 0);
      return i;
    }
    function quad(ids, i, j, cols) {
      const a = ids[i * cols + j];
      const b = ids[(i + 1) * cols + j];
      const c = ids[(i + 1) * cols + j + 1];
      const dd = ids[i * cols + j + 1];
      ind.push(a, b, dd, b, c, dd);
    }
    function flat(nAxis, sign) {
      const s = sign, g = 2, ids = [];
      for (let iy = 0; iy <= g; iy++) {
        for (let ix = 0; ix <= g; ix++) {
          const u = -1 + 2 * ix / g;
          const v = -1 + 2 * iy / g;
          if (nAxis === 0) ids.push(add(s * (hx + r), u * hy, v * hz, s, 0, 0));
          else if (nAxis === 1) ids.push(add(u * hx, s * (hy + r), v * hz, 0, s, 0));
          else ids.push(add(u * hx, v * hy, s * (hz + r), 0, 0, s));
        }
      }
      for (let iy = 0; iy < g; iy++) for (let ix = 0; ix < g; ix++) quad(ids, iy, ix, g + 1);
    }
    function edge(axis, s1, s2) {
      const g = 2, ids = [];
      for (let i = 0; i <= segN; i++) {
        const a = (i / segN) * Math.PI / 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        for (let j = 0; j <= g; j++) {
          const t = -1 + 2 * j / g;
          if (axis === 0) ids.push(add(t * hx, s1 * (hy + r * ca), s2 * (hz + r * sa), 0, s1 * ca, s2 * sa));
          else if (axis === 1) ids.push(add(s1 * (hx + r * ca), t * hy, s2 * (hz + r * sa), s1 * ca, 0, s2 * sa));
          else ids.push(add(s1 * (hx + r * ca), s2 * (hy + r * sa), t * hz, s1 * ca, s2 * sa, 0));
        }
      }
      for (let i = 0; i < segN; i++) for (let j = 0; j < g; j++) quad(ids, i, j, g + 1);
    }
    function corner(sx, sy, sz) {
      const ids = [];
      for (let i = 0; i <= segN; i++) {
        const theta = (i / segN) * Math.PI / 2;
        const ct = Math.cos(theta), st = Math.sin(theta);
        for (let j = 0; j <= segN; j++) {
          const phi = (j / segN) * Math.PI / 2;
          const nx = st * Math.cos(phi) * sx;
          const ny = ct * sy;
          const nz = st * Math.sin(phi) * sz;
          ids.push(add(sx * hx + r * nx, sy * hy + r * ny, sz * hz + r * nz, nx, ny, nz));
        }
      }
      const cols = segN + 1;
      for (let i = 0; i < segN; i++) for (let j = 0; j < segN; j++) quad(ids, i, j, cols);
    }
    for (let s = 0; s < 2; s++) { const k = s ? -1 : 1; flat(0, k); flat(1, k); flat(2, k); }
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const s1 = a ? -1 : 1, s2 = b ? -1 : 1;
      edge(0, s1, s2); edge(1, s1, s2); edge(2, s1, s2);
      corner(s1, s2, 1); corner(s1, s2, -1);
    }
    const fixed = [];
    for (let i = 0; i < ind.length; i += 3) {
      const ia = ind[i], ib = ind[i + 1], ic = ind[i + 2];
      const ax = pos[ia * 3], ay = pos[ia * 3 + 1], az = pos[ia * 3 + 2];
      const bx = pos[ib * 3] - ax, by = pos[ib * 3 + 1] - ay, bz = pos[ib * 3 + 2] - az;
      const cx = pos[ic * 3] - ax, cy = pos[ic * 3 + 1] - ay, cz = pos[ic * 3 + 2] - az;
      const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
      const mx = (ax + pos[ib * 3] + pos[ic * 3]) / 3;
      const my = (ay + pos[ib * 3 + 1] + pos[ic * 3 + 1]) / 3;
      const mz = (az + pos[ib * 3 + 2] + pos[ic * 3 + 2]) / 3;
      if (nx * mx + ny * my + nz * mz < 0) fixed.push(ia, ic, ib);
      else fixed.push(ia, ib, ic);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(fixed);
    roundCache.set(key, geo);
    return geo;
  }
  function lathe(profile, segs) {
    const geo = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), segs);
    geo.rotateX(Math.PI / 2);
    return geo;
  }
  const tireGeo = lathe([
    [0.56, -0.48], [0.68, -0.54], [0.84, -0.4], [0.95, -0.18], [1, 0],
    [0.95, 0.18], [0.84, 0.4], [0.68, 0.54], [0.56, 0.48]
  ], 28);
  const capGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  capGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(0.7, 0.055, 6, 22);
  const archGeo = new THREE.TorusGeometry(1, 0.085, 6, 16, Math.PI);
  const wellGeo = new THREE.CircleGeometry(1, 16);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const lampGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
  lampGeo.rotateZ(-Math.PI / 2);
  const nutGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  nutGeo.rotateX(Math.PI / 2);
  const steerGeo = new THREE.TorusGeometry(1, 0.11, 6, 14);
  const headGeo = new THREE.SphereGeometry(1, 12, 8);
  const spokeGeo = new THREE.BoxGeometry(1, 1, 1);
  const blobGeo = new THREE.CircleGeometry(1, 14);
  blobGeo.rotateX(-Math.PI / 2);
  const riderBody = new THREE.LatheGeometry([
    new THREE.Vector2(0.07, -0.13),
    new THREE.Vector2(0.115, -0.05),
    new THREE.Vector2(0.132, 0.03),
    new THREE.Vector2(0.118, 0.09),
    new THREE.Vector2(0.055, 0.145)
  ], 14);
  // Hong Kong kept left, so the driver sits on the right of the vehicle (+Z,
  // the right-hand side when the nose points along +X). The passenger door
  // is on the left. The red minibus is a Coaster with the class stripe and
  // a small destination box on the header. The glass is paint, not a cabin.
  // The double-decker is a 1980s Kowloon Motor Bus Jubilant.
  function rig(len, axle) {
    const root = new THREE.Group();
    const shell = new THREE.Group();
    shell.position.y = axle;
    root.add(shell);
    const buckets = new Map();
    const ride = {
      len: len, axle: axle, shell: shell, wheels: [], riders: [], tails: [],
      cruise: 8, amp: 0.035, weave: 0.8, lean: 0.45, yaw: 0.008, accel: 0
    };
    const eu = new THREE.Euler();
    const quat = new THREE.Quaternion();
    const vv = new THREE.Vector3();
    const nn = new THREE.Vector3();
    function append(geo, mat, x, y, z, rot, scale) {
      let bucket = buckets.get(mat);
      if (!bucket) buckets.set(mat, bucket = { pos: [], nrm: [], uv: [], idx: [], n: 0 });
      const sx = scale ? scale[0] : 1;
      const sy = scale ? scale[1] : 1;
      const sz = scale ? scale[2] : 1;
      eu.set((rot && rot.x) || 0, (rot && rot.y) || 0, (rot && rot.z) || 0, "XYZ");
      quat.setFromEuler(eu);
      const pa = geo.attributes.position.array;
      const na = geo.attributes.normal.array;
      const ua = geo.attributes.uv && geo.attributes.uv.array;
      const count = pa.length / 3;
      const base = bucket.n;
      for (let i = 0; i < count; i++) {
        vv.set(pa[i * 3] * sx, pa[i * 3 + 1] * sy, pa[i * 3 + 2] * sz).applyQuaternion(quat);
        bucket.pos.push(vv.x + x, vv.y + y, vv.z + z);
        nn.set(na[i * 3] / sx, na[i * 3 + 1] / sy, na[i * 3 + 2] / sz).applyQuaternion(quat).normalize();
        bucket.nrm.push(nn.x, nn.y, nn.z);
        if (ua) bucket.uv.push(ua[i * 2], ua[i * 2 + 1]);
        else bucket.uv.push(0, 0);
      }
      const index = geo.index ? geo.index.array : null;
      if (index) for (let i = 0; i < index.length; i++) bucket.idx.push(index[i] + base);
      else for (let i = 0; i < count; i++) bucket.idx.push(base + i);
      bucket.n += count;
    }
    function put(sx, sy, sz, x, y, z, mat, rot) {
      append(box, mat, x, y - axle, z, rot, [sx, sy, sz]);
    }
    function soft(sx, sy, sz, x, y, z, mat) {
      put(sx, sy, sz, x, y, z, mat);
    }
    // One solid box. mats is +X nose, -X tail, +Y roof, -Y belly, +Z right, -Z left.
    function block(sx, sy, sz, x, y, z, mats) {
      const mesh = new THREE.Mesh(boxFaces, mats);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(x, y - axle, z);
      mesh.castShadow = false;
      shell.add(mesh);
      return mesh;
    }
    function stem(rad, lenY, x, y, z, mat, rot) {
      append(cyl, mat, x, y - axle, z, rot, [rad, lenY, rad]);
    }
    function finish() {
      buckets.forEach((bucket, mat) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(bucket.pos, 3));
        geo.setAttribute("normal", new THREE.Float32BufferAttribute(bucket.nrm, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(bucket.uv, 2));
        geo.setIndex(bucket.idx);
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = false;
        shell.add(mesh);
      });
      const skip = new Set(ride.tails.concat(ride.riders));
      if (ride.signMesh) skip.add(ride.signMesh);
      if (ride.signFaces) for (let s = 0; s < ride.signFaces.length; s++) skip.add(ride.signFaces[s]);
      const wheels = new Set(ride.wheels);
      const groups = [];
      for (let gi = 0; gi < shell.children.length; gi++) {
        const c = shell.children[gi];
        if (c.isGroup && !wheels.has(c) && c !== ride.fare) groups.push(c);
      }
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        g.updateMatrix();
        const kids = g.children.slice();
        for (let k = 0; k < kids.length; k++) {
          const obj = kids[k];
          if (!obj.isMesh || obj.children.length) continue;
          obj.applyMatrix4(g.matrix);
          shell.add(obj);
        }
        if (!g.children.length) shell.remove(g);
      }
      __bus.bakeDirect(shell, skip);
    }
    function piece(sx, sy, sz, x, y, z, mat, order) {
      const mesh = new THREE.Mesh(box, mat);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(x, y - axle, z);
      mesh.renderOrder = order || 2;
      mesh.castShadow = false;
      shell.add(mesh);
      return mesh;
    }
    function wheel(x, z, radius, width, onShell, capOn) {
      const w = new THREE.Group();
      w.userData.radius = radius;
      w.position.set(x, onShell ? radius - axle : radius, z);
      (onShell ? shell : root).add(w);
      const tire = new THREE.Mesh(tireGeo, rubber);
      tire.scale.set(radius, radius, width);
      w.add(tire);
      const rim = new THREE.Mesh(rimGeo, steel);
      rim.scale.set(radius, radius, radius);
      w.add(rim);
      const side = z === 0 ? 1 : Math.sign(z);
      if (capOn !== false) {
        const cap = new THREE.Mesh(capGeo, chrome);
        cap.scale.set(radius * 0.46, radius * 0.46, radius * 0.2);
        cap.position.z = side * width * 0.2;
        if (side < 0) cap.rotation.y = Math.PI;
        w.add(cap);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const nut = new THREE.Mesh(nutGeo, steel);
          nut.scale.set(radius * 0.055, radius * 0.055, radius * 0.04);
          nut.position.set(Math.cos(a) * radius * 0.24, Math.sin(a) * radius * 0.24, side * width * 0.3);
          w.add(nut);
        }
      }
      if (width < 0.12) {
        for (let s = 0; s < 12; s++) {
          const a = (s / 12) * Math.PI * 2;
          const spoke = new THREE.Mesh(spokeGeo, steel);
          spoke.rotation.z = a;
          spoke.scale.set(radius * 0.82, radius * 0.03, radius * 0.03);
          spoke.position.set(Math.cos(a) * radius * 0.46, Math.sin(a) * radius * 0.46, 0);
          w.add(spoke);
        }
      }
      __bus.bakeDirect(w);
      ride.wheels.push(w);
    }
    function wheelBox(x, z, radius, width) {
      const w = new THREE.Group();
      w.userData.radius = radius;
      w.position.set(x, radius, z);
      root.add(w);
      const tire = new THREE.Mesh(tireCyl, rubber);
      tire.scale.set(radius, radius, width);
      w.add(tire);
      const hub = new THREE.Mesh(tireCyl, steel);
      hub.scale.set(radius * 0.42, radius * 0.42, width * 0.62);
      w.add(hub);
      __bus.bakeDirect(w);
      ride.wheels.push(w);
    }
    function dual(x, z, radius, width) {
      const s = Math.sign(z) || 1;
      wheelBox(x, z, radius, width);
      wheelBox(x, z + s * (width + 0.05), radius, width);
    }
    function arch(x, z, radius) {
      const side = Math.sign(z) || 1;
      const s = radius * 1.18;
      append(archGeo, blackTrim, x, radius - axle, side * Math.abs(z), null, [s, s, s * 0.62]);
      append(wellGeo, blackTrim, x, radius - axle, side * (Math.abs(z) - radius * 0.35), side < 0 ? { y: Math.PI } : null, [radius * 1.02, radius * 1.02, 1]);
    }
    function head(x, y, z) {
      const h = new THREE.Mesh(headGeo, skinMat);
      h.scale.set(0.13, 0.15, 0.12);
      h.position.set(x, y - axle, z);
      h.userData.y0 = h.position.y;
      h.castShadow = false;
      shell.add(h);
      ride.riders.push(h);
      return h;
    }
    function rider(x, y, z, shirt) {
      // A seated voxel trunk. The head is replaced by the same sculpt as the lane.
      append(box, shirt, x, y - axle + 0.02, z, null, [0.18, 0.12, 0.11]);
      append(box, shirt, x, y - axle + 0.09, z, null, [0.22, 0.045, 0.1]);
      append(box, skinMat, x + 0.01, y - axle + 0.12, z, null, [0.04, 0.035, 0.04]);
      append(box, shirt, x - 0.01, y - axle + 0.03, z + 0.1, null, [0.04, 0.1, 0.04]);
      append(box, shirt, x - 0.01, y - axle + 0.03, z - 0.1, null, [0.04, 0.1, 0.04]);
      head(x + 0.015, y + 0.2, z);
    }
    function steerAt(x, y, z) {
      append(steerGeo, blackTrim, x, y - axle, z, { y: Math.PI / 2 }, [0.15, 0.15, 0.15]);
    }
    function lamp(depth, diam, x, y, z, mat, tail) {
      const mesh = new THREE.Mesh(lampGeo, mat);
      mesh.scale.set(depth, diam, diam);
      mesh.position.set(x, y - axle, z);
      mesh.renderOrder = 3;
      mesh.castShadow = false;
      shell.add(mesh);
      if (tail) ride.tails.push(mesh);
      return mesh;
    }
    function pairLamps(x, y, z, mat, round, diam) {
      if (round) {
        lamp(0.07, diam || 0.16, x, y, z, mat, mat === tailOff);
        lamp(0.07, diam || 0.16, x, y, -z, mat, mat === tailOff);
      } else {
        const a = piece(0.05, (diam || 0.14) * 0.9, (diam || 0.14) * 1.4, x, y, z, mat, 3);
        const b = piece(0.05, (diam || 0.14) * 0.9, (diam || 0.14) * 1.4, x, y, -z, mat, 3);
        if (mat === tailOff) ride.tails.push(a, b);
      }
    }
    function plates(xFront, xRear, y, reg) {
      const id = reg || "DH 2841";
      put(0.02, 0.14, 0.38, xFront, y, 0, chrome);
      put(0.02, 0.14, 0.38, xRear, y, 0, chrome);
      function face(ww, hh, x, yy, mat, yaw, flip) {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), mat);
        mesh.position.set(x, yy - axle, 0);
        mesh.rotation.y = yaw || 0;
        if (flip) mesh.scale.x = -1;
        mesh.renderOrder = 4;
        shell.add(mesh);
      }
      face(0.34, 0.11, xFront + 0.02, y, plateMat(id, false), Math.PI / 2, false);
      face(0.34, 0.11, xRear - 0.02, y, plateMat(id, true), -Math.PI / 2, false);
    }
    function blob(wid) {
      const m = new THREE.Mesh(blobGeo, blobMat);
      m.scale.set(len * 0.42, 1, wid * 0.55);
      m.position.y = 0.02;
      m.renderOrder = 0;
      root.add(m);
    }
    function mirror(x, y, z) {
      const s = Math.sign(z) || 1;
      stem(0.012, 0.12, x, y - 0.02, z, blackTrim, { x: s * 0.9 });
      put(0.11, 0.09, 0.04, x, y, z + s * 0.1, chrome);
    }
    function bar(x0, y0, z0, x1, y1, z1, rad, mat) {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const len = Math.hypot(dx, dy, dz) || 0.001;
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dx / len, dy / len, dz / len)
      );
      const e = new THREE.Euler().setFromQuaternion(q, "XYZ");
      append(cyl, mat, (x0 + x1) / 2, (y0 + y1) / 2 - axle, (z0 + z1) / 2, { x: e.x, y: e.y, z: e.z }, [rad, len, rad]);
    }
    return {
      root: root, ride: ride, put: put, soft: soft, stem: stem, piece: piece, block: block, finish: finish,
      wheel: wheel, wheelBox: wheelBox, dual: dual, arch: arch, head: head, rider: rider, steerAt: steerAt,
      lamp: lamp, pairLamps: pairLamps, plates: plates, blob: blob, mirror: mirror, bar: bar
    };
  }
  function smearSign(g, radiusPx, draw) {
    const w = g.canvas.width, h = g.canvas.height;
    const src = document.createElement("canvas");
    src.width = w;
    src.height = h;
    draw(src.getContext("2d"), w, h);
    g.save();
    g.filter = "blur(" + radiusPx.toFixed(1) + "px)";
    g.drawImage(src, 0, 0);
    g.restore();
  }
  function minibusBoard(draw, w, h, opts) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map: tex, color: 0xffffff,
      roughness: opts && opts.rough != null ? opts.rough : 0.5,
      metalness: opts && opts.metal || 0,
      emissive: opts && opts.emissive || 0x000000,
      emissiveIntensity: opts && opts.emI || 0,
      emissiveMap: opts && opts.lit ? tex : null,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    mat.userData.streetGrade = "ride";
    fadeSolid(mat);
    return mat;
  }
  function busBoard(draw, w, h, opts) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map: tex, color: 0xffffff,
      roughness: opts && opts.rough != null ? opts.rough : 0.55,
      metalness: opts && opts.metal || 0,
      emissive: opts && opts.emissive || 0x000000,
      emissiveIntensity: opts && opts.emI || 0,
      emissiveMap: opts && opts.lit ? tex : null,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    mat.userData.streetGrade = "ride";
    fadeSolid(mat);
    return mat;
  }
  const bodySkins = new Map();
  function bodySkin(key, draw, rough, size) {
    const hit = bodySkins.get(key);
    if (hit) return hit;
    const c = document.createElement("canvas");
    const cw = size ? size[0] : 256;
    const ch = size ? size[1] : 128;
    c.width = cw;
    c.height = ch;
    draw(c.getContext("2d"), cw, ch);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 2;
    tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map: tex, color: 0xffffff, roughness: rough == null ? 0.62 : rough, metalness: 0.04
    });
    mat.userData.streetGrade = "ride";
    fadeSolid(mat);
    bodySkins.set(key, mat);
    return mat;
  }
  const plateSkins = new Map();
  function plateMat(reg, rear) {
    const key = (rear ? "r:" : "f:") + reg;
    const hit = plateSkins.get(key);
    if (hit) return hit;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = rear ? "#e4b423" : "#f7f4ea";
    g.fillRect(0, 0, 256, 64);
    g.strokeStyle = "#141414";
    g.lineWidth = 7;
    g.strokeRect(5, 5, 246, 54);
    g.fillStyle = "#141414";
    g.font = "700 34px sans-serif";
    if ("letterSpacing" in g) g.letterSpacing = "3px";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(reg, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.52, metalness: 0.02 });
    mat.userData.streetGrade = "ride";
    fadeSolid(mat);
    plateSkins.set(key, mat);
    return mat;
  }
  function cssColor(mat) {
    return "#" + mat.color.getHexString();
  }
  function soil(g, w, h) {
    g.fillStyle = "rgba(24,18,12,0.32)";
    g.fillRect(0, h * 0.9, w, h * 0.1);
    g.fillStyle = "rgba(36,28,20,0.14)";
    for (let i = 0; i < 7; i++) g.fillRect((i * 41) % w, h * 0.78 + (i % 3) * 4, 14 + (i % 3) * 8, 2);
  }
  function chromeBar(g, y, w, thick) {
    const grd = g.createLinearGradient(0, y, 0, y + thick);
    grd.addColorStop(0, "#6e767c");
    grd.addColorStop(0.42, "#f4f6f8");
    grd.addColorStop(1, "#4a5258");
    g.fillStyle = grd;
    g.fillRect(0, y, w, thick);
  }
  function glassPane(g, x, y, w, h) {
    g.fillStyle = "#101416";
    g.fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle = "#1a262c";
    g.fillRect(x, y, w, h);
    const band = g.createLinearGradient(x, y, x, y + h);
    band.addColorStop(0, "rgba(214,224,228,0.42)");
    band.addColorStop(0.22, "rgba(214,224,228,0.16)");
    band.addColorStop(1, "rgba(8,12,14,0.2)");
    g.fillStyle = band;
    g.fillRect(x, y, w, h);
    g.fillStyle = "rgba(230,236,238,0.4)";
    g.fillRect(x + 2, y + h * 0.16, w - 4, Math.max(2, h * 0.1));
  }
  function plankFace(g, w, h, base) {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(48,32,18,0.28)";
    for (let i = 1; i < 7; i++) g.fillRect(0, h * i / 7, w, 3);
    g.fillStyle = "rgba(90,70,48,0.35)";
    for (let i = 0; i < 5; i++) g.fillRect(w * (0.08 + i * 0.18), 0, 2, h);
    g.fillStyle = "#3a3e40";
    g.fillRect(0, 0, w * 0.04, h);
    g.fillRect(w * 0.96, 0, w * 0.04, h);
    g.fillRect(0, h * 0.9, w, h * 0.1);
  }
  function glowPair(r, x, y, z, mat, h, w, tail) {
    const a = r.piece(0.05, h, w, x, y, z, mat, 3);
    const b = r.piece(0.05, h, w, x, y, -z, mat, 3);
    if (tail) r.ride.tails.push(a, b);
  }
  // =========================================================================
  // 1980s HONG KONG VEHICLES (Rebuilt: Taxi, Saloon, Red Minibus, KMB Bus, Van, Lorry)
  // =========================================================================
  const crateBlue = solid(p.crateBlue, 0.65, 0.05);
  const crateRed = solid(p.crateRed, 0.65, 0.05);
  const roofRackMat = solid(p.roofRack, 0.42, 0.68);
  const hkFlagRed = glow(0xff2820, 0xff1e14, 1.45);
  const veh = trafficCfg.vehicles;

  function addRakedPane(r, w, h, x, y, z, mat, tiltZ) {
    r.put(0.035, h, w, x, y, z, mat, { z: tiltZ });
  }
  function addWheelArches(r, xs, halfZ, rad) {
    for (let i = 0; i < xs.length; i++) {
      r.arch(xs[i], halfZ, rad);
      r.arch(xs[i], -halfZ, rad);
    }
  }
  function addFenderMirrors(r, x, y, z) {
    [-1, 1].forEach(s => {
      r.bar(x, y, s * z, x + 0.03, y + 0.11, s * (z + 0.05), 0.01, chrome);
      r.put(0.055, 0.075, 0.11, x + 0.02, y + 0.125, s * (z + 0.065), chrome);
      r.put(0.015, 0.062, 0.092, x - 0.008, y + 0.125, s * (z + 0.065), glass);
    });
  }
  function addTruckMirrors(r, x, y0, y1, z0, z1) {
    [-1, 1].forEach(s => {
      r.bar(x, y1, s * z0, x + 0.05, y1, s * z1, 0.012, blackTrim);
      r.bar(x, y0, s * z0, x + 0.05, y0 + 0.04, s * z1, 0.012, blackTrim);
      r.bar(x + 0.05, y0 + 0.04, s * z1, x + 0.05, y1, s * z1, 0.011, blackTrim);
      r.put(0.045, (y1 - y0) * 0.72, 0.12, x + 0.05, (y0 + y1) * 0.5 + 0.02, s * (z1 + 0.03), blackTrim);
      r.put(0.015, (y1 - y0) * 0.64, 0.1, x + 0.026, (y0 + y1) * 0.5 + 0.02, s * (z1 + 0.03), chrome);
    });
  }

  // --- 1. 1980s HONG KONG URBAN TAXI (Toyota Crown MS110/YS120 / Nissan Cedric 430) ---
  function taxiDoorSide(g, w, h, body, noseAtLeft) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    // Lower black rocker sill + subtle shadow
    g.fillStyle = "#16181a";
    g.fillRect(0, h * 0.84, w, h * 0.16);
    // Classic 80s Crown/Cedric chrome beltline & black rubber rub strip
    chromeBar(g, h * 0.34, w, 4);
    g.fillStyle = "#1e2022";
    g.fillRect(w * 0.04, h * 0.54, w * 0.92, 5);
    chromeBar(g, h * 0.54, w, 2);
    // Door seams
    g.fillStyle = "rgba(18,10,10,0.62)";
    [0.29, 0.53, 0.77].forEach((t) => g.fillRect(xOf(t) - 1.5, h * 0.04, 3, h * 0.78));
    // Chrome pull handles
    g.fillStyle = "#e8edf2";
    g.fillRect(xOf(0.49) - 6, h * 0.24, 12, 5);
    g.fillRect(xOf(0.73) - 6, h * 0.24, 12, 5);
    // Front fender amber side repeater
    g.fillStyle = "#e89820";
    g.fillRect(xOf(0.18) - 4, h * 0.42, 8, 5);
    // Wheel well cutouts
    g.fillStyle = "#101214";
    [0.17, 0.82].forEach((t) => {
      g.beginPath();
      g.ellipse(xOf(t), h + 1, w * 0.072, h * 0.46, 0, Math.PI, 0, false);
      g.closePath();
      g.fill();
    });
    soil(g, w, h);
  }
  function taxiGlassSide(g, w, h, body, roofHex, noseAtLeft) {
    g.fillStyle = roofHex;
    g.fillRect(0, 0, w, h);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    const span = (a, b) => {
      const p = xOf(a), q = xOf(b);
      return [Math.min(p, q), Math.abs(q - p)];
    };
    // Chrome upper window arch trim
    g.fillStyle = "#d8dee4";
    g.fillRect(w * 0.05, h * 0.06, w * 0.9, h * 0.06);
    // Front, rear, and classic Crown/Cedric C-pillar opera window
    const fWin = span(0.09, 0.44);
    const rWin = span(0.49, 0.81);
    const qWin = span(0.84, 0.93);
    glassPane(g, fWin[0], h * 0.14, fWin[1], h * 0.76);
    glassPane(g, rWin[0], h * 0.14, rWin[1], h * 0.76);
    glassPane(g, qWin[0], h * 0.18, qWin[1], h * 0.66);
    // Silver C-pillar badge vent
    g.fillStyle = "#26282a";
    g.fillRect(xOf(0.95) - 3, h * 0.28, 6, h * 0.36);
  }
  function taxiNose(g, w, h, body) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    // Recessed chrome-framed 80s Crown grille
    g.fillStyle = "#d8dee6";
    g.fillRect(w * 0.22, h * 0.2, w * 0.56, h * 0.36);
    g.fillStyle = "#121416";
    g.fillRect(w * 0.24, h * 0.23, w * 0.52, h * 0.3);
    g.strokeStyle = "#cfd6de";
    g.lineWidth = 2;
    for (let i = 1; i <= 4; i++) {
      const y = h * 0.23 + h * 0.3 * (i / 5);
      g.beginPath(); g.moveTo(w * 0.25, y); g.lineTo(w * 0.75, y); g.stroke();
    }
    // Center emblem
    g.fillStyle = "#f2d26b";
    g.fillRect(w * 0.47, h * 0.31, w * 0.06, h * 0.14);
    // Quad rectangular headlight housings
    [0.06, 0.78].forEach(lx => {
      g.fillStyle = "#d0d6dc";
      g.fillRect(w * lx, h * 0.2, w * 0.16, h * 0.32);
      g.fillStyle = "#f4efe0";
      g.fillRect(w * (lx + 0.02), h * 0.24, w * 0.12, h * 0.24);
    });
    // Amber corner indicators
    g.fillStyle = "#e89220";
    g.fillRect(w * 0.04, h * 0.55, w * 0.12, h * 0.11);
    g.fillRect(w * 0.84, h * 0.55, w * 0.12, h * 0.11);
    // Lower valance
    g.fillStyle = "#16181a";
    g.fillRect(0, h * 0.82, w, h * 0.18);
    soil(g, w, h);
  }
  function taxiTail(g, w, h, body) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    // Trunk garnish panel
    g.fillStyle = "#221012";
    g.fillRect(w * 0.26, h * 0.22, w * 0.48, h * 0.26);
    chromeBar(g, h * 0.2, w, 4);
    chromeBar(g, h * 0.48, w, 3);
    // Wide 80s Crown multi-lens tail lamps (red + amber + reverse white)
    [0.05, 0.74].forEach(lx => {
      g.fillStyle = "#7e1214";
      g.fillRect(w * lx, h * 0.2, w * 0.21, h * 0.28);
      g.fillStyle = "#d88a1e";
      g.fillRect(w * (lx + 0.01), h * 0.22, w * 0.06, h * 0.11);
      g.fillStyle = "#e8ecee";
      g.fillRect(w * (lx + 0.14), h * 0.35, w * 0.06, h * 0.1);
    });
    g.fillStyle = "#16181a";
    g.fillRect(0, h * 0.82, w, h * 0.18);
    soil(g, w, h);
  }
  function taxiScreen(g, w, h, roofHex) {
    g.fillStyle = roofHex;
    g.fillRect(0, 0, w, h);
    glassPane(g, w * 0.07, h * 0.1, w * 0.86, h * 0.78);
    // Wiper blades
    g.strokeStyle = "#101214";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.22, h * 0.84); g.lineTo(w * 0.48, h * 0.42);
    g.moveTo(w * 0.56, h * 0.84); g.lineTo(w * 0.82, h * 0.42);
    g.stroke();
  }
  function taxiRearGlass(g, w, h, roofHex) {
    g.fillStyle = roofHex;
    g.fillRect(0, 0, w, h);
    glassPane(g, w * 0.1, h * 0.12, w * 0.8, h * 0.74);
    // Defogger lines
    g.strokeStyle = "rgba(180,140,90,0.35)";
    g.lineWidth = 1;
    for (let i = 1; i <= 5; i++) {
      const y = h * (0.2 + i * 0.1);
      g.beginPath(); g.moveTo(w * 0.14, y); g.lineTo(w * 0.86, y); g.stroke();
    }
  }
  function buildTaxi(r, opt) {
    const body = cssColor(taxiRed);
    const roofHex = cssColor(taxiRoof);
    const sideL = bodySkin("taxi80:sideL", (g, w, h) => taxiDoorSide(g, w, h, body, true), 0.38, [512, 192]);
    const sideR = bodySkin("taxi80:sideR", (g, w, h) => taxiDoorSide(g, w, h, body, false), 0.38, [512, 192]);
    const nose = bodySkin("taxi80:nose", (g, w, h) => taxiNose(g, w, h, body), 0.38, [256, 192]);
    const tail = bodySkin("taxi80:tail", (g, w, h) => taxiTail(g, w, h, body), 0.38, [256, 192]);
    const cabL = bodySkin("taxi80:cabL", (g, w, h) => taxiGlassSide(g, w, h, body, roofHex, true), 0.34, [512, 160]);
    const cabR = bodySkin("taxi80:cabR", (g, w, h) => taxiGlassSide(g, w, h, body, roofHex, false), 0.34, [512, 160]);
    const screen = bodySkin("taxi80:screen", (g, w, h) => taxiScreen(g, w, h, roofHex), 0.32, [256, 192]);
    const back = bodySkin("taxi80:back", (g, w, h) => taxiRearGlass(g, w, h, roofHex), 0.32, [256, 192]);

    // 3-box 1980s Crown/Cedric hull: crimson lower body + sculpted bonnet/trunk + silver greenhouse
    r.block(4.68, 0.58, 1.74, 0, 0.64, 0, [nose, tail, taxiRed, blackTrim, sideR, sideL]);
    // Subtle raised bonnet center crest & trunk lid bevel
    r.put(1.42, 0.05, 1.24, 1.54, 0.945, 0, taxiRed);
    r.put(1.02, 0.04, 1.38, -1.72, 0.94, 0, taxiRed);
    // Silver greenhouse (distinct 80s HK Urban Taxi red-body / silver-roof look)
    r.block(2.14, 0.48, 1.52, -0.14, 1.15, 0, [screen, back, taxiRoof, taxiRed, cabR, cabL]);
    // Sloped A-pillar windscreen fairing & C-pillar rear glass fairing
    addRakedPane(r, 1.44, 0.52, 0.98, 1.14, 0, glass, 0.42);
    addRakedPane(r, 1.42, 0.5, -1.26, 1.14, 0, glass, -0.44);
    // Chrome A/C pillar trim & silver roof crown cap
    r.put(2.04, 0.035, 1.44, -0.14, 1.405, 0, taxiRoof);
    r.piece(2.14, 0.022, 0.035, -0.14, 1.39, 0.765, chrome, 3);
    r.piece(2.14, 0.022, 0.035, -0.14, 1.39, -0.765, chrome, 3);
    // Recessed 80s grille + quad rectangular headlamps + amber corner blinkers
    r.piece(0.03, 0.16, 0.66, 2.35, 0.72, 0, grilleMat, 3);
    r.piece(0.035, 0.02, 0.68, 2.355, 0.8, 0, chrome, 3);
    r.piece(0.035, 0.02, 0.68, 2.355, 0.64, 0, chrome, 3);
    glowPair(r, 2.36, 0.72, 0.58, headMat, 0.11, 0.24, false);
    r.piece(0.035, 0.055, 0.11, 2.35, 0.58, 0.74, markerMat, 3);
    r.piece(0.035, 0.055, 0.11, 2.35, 0.58, -0.74, markerMat, 3);
    // Wrap-around chrome bumpers with black rubber overriders (front & rear)
    r.put(0.11, 0.11, 1.72, 2.38, 0.44, 0, chrome);
    r.put(0.13, 0.055, 1.74, 2.39, 0.44, 0, blackTrim);
    [-0.44, 0.44].forEach(z => r.put(0.07, 0.14, 0.07, 2.43, 0.46, z, blackTrim));
    glowPair(r, -2.36, 0.73, 0.62, tailOff, 0.12, 0.28, true);
    r.put(0.11, 0.11, 1.72, -2.38, 0.44, 0, chrome);
    r.put(0.13, 0.055, 1.74, -2.39, 0.44, 0, blackTrim);
    [-0.44, 0.44].forEach(z => r.put(0.07, 0.14, 0.07, -2.43, 0.46, z, blackTrim));
    // Exhaust pipe
    r.bar(-2.15, 0.29, -0.52, -2.42, 0.28, -0.52, 0.026, steel);
    r.plates(2.45, -2.45, 0.39, opt && opt.reg);
    // Wheel arches & 4 hubcap wheels
    addWheelArches(r, [1.5, -1.48], 0.87, 0.32);
    r.wheel(1.5, 0.84, 0.31, 0.2, false, true);
    r.wheel(1.5, -0.84, 0.31, 0.2, false, true);
    r.wheel(-1.48, 0.84, 0.31, 0.2, false, true);
    r.wheel(-1.48, -0.84, 0.31, 0.2, false, true);
    // Iconic 1980s Japanese/HK fender-mounted chrome mirrors + whip antenna
    addFenderMirrors(r, 1.68, 0.92, 0.72);
    r.bar(0.86, 0.95, 0.75, 0.78, 1.56, 0.76, 0.007, chrome);
    // Red "FOR HIRE" dash flag behind the left windscreen
    r.piece(0.025, 0.09, 0.18, 0.94, 0.99, -0.44, hkFlagRed, 4);
    r.blob(1.7);

    // Illuminated 1980s HK TAXI roof sign box (trapezoidal housing + glowing faces)
    const sign = new THREE.Mesh(box, opt.forHire ? signOn : signOff);
    sign.scale.set(0.24, 0.125, 0.56);
    sign.position.set(0.06, 1.48 - 0.33, 0);
    sign.renderOrder = 3;
    r.ride.shell.add(sign);
    r.ride.signMesh = sign;
    r.ride.forHire = !!opt.forHire;
    r.ride.hireT = 14 + Math.random() * 18;
    r.ride.cruise = veh.taxi.cruise;
    if (!sedan.taxiBoards) {
      function taxiBoard(draw, w, h, opts) {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        draw(c.getContext("2d"), w, h);
        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = 4;
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        const mat = new THREE.MeshStandardMaterial({
          map: tex, color: 0xffffff,
          roughness: opts && opts.rough != null ? opts.rough : 0.44,
          metalness: 0,
          emissive: opts && opts.emissive || 0x000000,
          emissiveIntensity: opts && opts.emI || 0,
          emissiveMap: opts && opts.lit ? tex : null,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        mat.userData.streetGrade = "ride";
        fadeSolid(mat);
        return mat;
      }
      const paintRoofSign = (g, w, h) => {
        g.fillStyle = "#faf5e8";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "#c81218";
        g.lineWidth = 8;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = "#c81218";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.font = "700 42px sans-serif";
        g.fillText(veh.taxi.roofLabel, w * 0.5, h * 0.52);
      };
      sedan.taxiBoards = {
        door: taxiBoard((g, w, h) => {
          g.fillStyle = "#d6141a";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#faf6ec";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.font = "700 62px 'PingFang HK', 'Heiti TC', 'Microsoft JhengHei', sans-serif";
          g.fillText(veh.taxi.doorZh, w / 2, h * 0.34);
          g.font = "700 38px sans-serif";
          g.fillText(veh.taxi.doorEn, w / 2, h * 0.74);
        }, 256, 160),
        seats: taxiBoard((g, w, h) => {
          g.fillStyle = "#faf6ec";
          g.fillRect(0, 0, w, h);
          g.strokeStyle = "#161616";
          g.lineWidth = 6;
          g.strokeRect(3, 3, w - 6, h - 6);
          g.fillStyle = "#161616";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.font = "700 34px sans-serif";
          g.fillText(veh.taxi.seatsLabel, w / 2, h / 2 + 1);
        }, 192, 64),
        signOn: taxiBoard(paintRoofSign, 256, 64, { rough: 0.28, emissive: 0xffe4a8, emI: 1.85, lit: true }),
        signOff: taxiBoard(paintRoofSign, 256, 64, { rough: 0.44 })
      };
    }
    const boards = sedan.taxiBoards;
    const axle = r.ride.axle;
    function board(w, h, x, y, z, mat, yaw, flip) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y - axle, z);
      mesh.rotation.y = yaw || 0;
      if (flip) mesh.scale.x = -1;
      mesh.renderOrder = 4;
      r.ride.shell.add(mesh);
      return mesh;
    }
    // White "的士 / TAXI" lettering directly on front doors + "5 SEATS" capacity tag
    board(0.54, 0.26, 0.36, 0.68, 0.885, boards.door, 0, false);
    board(0.54, 0.26, 0.36, 0.68, -0.885, boards.door, Math.PI, true);
    board(0.24, 0.08, 1.05, 0.69, 0.885, boards.seats, 0, false);
    board(0.24, 0.08, 1.05, 0.69, -0.885, boards.seats, Math.PI, true);
    // Front & rear glowing faces on the transverse TAXI roof box
    const faceMat = opt.forHire ? boards.signOn : boards.signOff;
    const faces = [
      board(0.52, 0.11, 0.19, 1.48, 0, faceMat, Math.PI / 2),
      board(0.52, 0.11, -0.07, 1.48, 0, faceMat, -Math.PI / 2)
    ];
    r.ride.signFaces = faces;
    r.ride.signFaceOn = boards.signOn;
    r.ride.signFaceOff = boards.signOff;
    r.finish();
    return r;
  }

  // --- 2. 1980s HK PRIVATE SALOON (Toyota Corolla KE70 / Nissan Sunny B11 / W123) ---
  function carWell(g, cx, w, h) {
    g.fillStyle = "#101214";
    g.beginPath();
    g.ellipse(cx, h + 1, w * 0.072, h * 0.46, 0, Math.PI, 0, false);
    g.closePath();
    g.fill();
  }
  function carSide(g, w, h, body, noseAtLeft) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    // Lower black sill
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.84, w, h * 0.16);
    // 80s beltline chrome + rubber rub strip
    chromeBar(g, h * 0.36, w, 4);
    g.fillStyle = "#202226";
    g.fillRect(w * 0.05, h * 0.56, w * 0.9, 5);
    // Door seams
    g.fillStyle = "rgba(18,14,12,0.55)";
    [0.27, 0.52, 0.77].forEach((t) => g.fillRect(xOf(t) - 1.5, h * 0.06, 3, h * 0.76));
    // Chrome handles + amber side marker
    g.fillStyle = "#e6eaee";
    g.fillRect(xOf(0.47) - 5, h * 0.24, 10, 4);
    g.fillRect(xOf(0.72) - 5, h * 0.24, 10, 4);
    g.fillStyle = "#e29020";
    g.fillRect(xOf(0.17) - 4, h * 0.44, 8, 5);
    carWell(g, xOf(0.18), w, h);
    carWell(g, xOf(0.81), w, h);
    soil(g, w, h);
  }
  function carGlass(g, w, h, body, roofHex, noseAtLeft) {
    g.fillStyle = roofHex;
    g.fillRect(0, 0, w, h);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    const span = (a, b) => {
      const p = xOf(a), q = xOf(b);
      return [Math.min(p, q), Math.abs(q - p)];
    };
    const fWin = span(0.1, 0.46);
    const rWin = span(0.51, 0.86);
    glassPane(g, fWin[0], h * 0.14, fWin[1], h * 0.74);
    glassPane(g, rWin[0], h * 0.14, rWin[1], h * 0.74);
    g.fillStyle = "#cfd5dc";
    g.fillRect(w * 0.06, h * 0.08, w * 0.88, h * 0.05);
  }
  function carNose(g, w, h, body) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#141618";
    g.fillRect(w * 0.22, h * 0.22, w * 0.56, h * 0.3);
    g.strokeStyle = "#c8d0d8";
    g.lineWidth = 2;
    for (let i = 1; i <= 3; i++) {
      const y = h * 0.22 + h * 0.3 * (i / 4);
      g.beginPath(); g.moveTo(w * 0.24, y); g.lineTo(w * 0.76, y); g.stroke();
    }
    [0.06, 0.78].forEach(lx => {
      g.fillStyle = "#cfd5dc";
      g.fillRect(w * lx, h * 0.22, w * 0.16, h * 0.28);
      g.fillStyle = "#f4efe2";
      g.fillRect(w * (lx + 0.02), h * 0.25, w * 0.12, h * 0.22);
    });
    g.fillStyle = "#e49222";
    g.fillRect(w * 0.05, h * 0.56, w * 0.12, h * 0.1);
    g.fillRect(w * 0.83, h * 0.56, w * 0.12, h * 0.1);
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.82, w, h * 0.18);
    soil(g, w, h);
  }
  function carTail(g, w, h, body) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    chromeBar(g, h * 0.22, w, 3);
    [0.06, 0.73].forEach(lx => {
      g.fillStyle = "#881618";
      g.fillRect(w * lx, h * 0.24, w * 0.21, h * 0.26);
      g.fillStyle = "#d88a20";
      g.fillRect(w * (lx + 0.01), h * 0.26, w * 0.06, h * 0.11);
      g.fillStyle = "#e6eaec";
      g.fillRect(w * (lx + 0.14), h * 0.38, w * 0.05, h * 0.1);
    });
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.82, w, h * 0.18);
    soil(g, w, h);
  }
  function carScreen(g, w, h, roofHex) {
    g.fillStyle = roofHex;
    g.fillRect(0, 0, w, h);
    glassPane(g, w * 0.08, h * 0.12, w * 0.84, h * 0.76);
    g.strokeStyle = "#101214";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.2, h * 0.84); g.lineTo(w * 0.44, h * 0.42);
    g.moveTo(w * 0.56, h * 0.84); g.lineTo(w * 0.8, h * 0.42);
    g.stroke();
  }
  function carRearGlass(g, w, h, roofHex) {
    g.fillStyle = roofHex;
    g.fillRect(0, 0, w, h);
    glassPane(g, w * 0.12, h * 0.14, w * 0.76, h * 0.72);
  }
  function sedan(paint, opt) {
    const taxi = opt && opt.taxi;
    const spec = taxi ? veh.taxi : veh.car;
    const r = rig(spec.len, spec.axle);
    if (taxi) return buildTaxi(r, opt);
    const roofMat = opt && opt.vinyl ? blackTrim : paint;
    const body = cssColor(paint);
    const roofHex = cssColor(roofMat);
    const key = "car80:" + body + ":" + roofHex;
    const sideL = bodySkin(key + ":sideL", (g, w, h) => carSide(g, w, h, body, true), 0.4, [512, 192]);
    const sideR = bodySkin(key + ":sideR", (g, w, h) => carSide(g, w, h, body, false), 0.4, [512, 192]);
    const nose = bodySkin(key + ":nose", (g, w, h) => carNose(g, w, h, body), 0.38, [256, 192]);
    const tail = bodySkin(key + ":tail", (g, w, h) => carTail(g, w, h, body), 0.38, [256, 192]);
    const cabL = bodySkin(key + ":cabL", (g, w, h) => carGlass(g, w, h, body, roofHex, true), 0.38, [512, 160]);
    const cabR = bodySkin(key + ":cabR", (g, w, h) => carGlass(g, w, h, body, roofHex, false), 0.38, [512, 160]);
    const screen = bodySkin(key + ":screen", (g, w, h) => carScreen(g, w, h, roofHex), 0.36, [256, 192]);
    const back = bodySkin(key + ":back", (g, w, h) => carRearGlass(g, w, h, roofHex), 0.36, [256, 192]);

    r.block(4.24, 0.54, 1.64, 0, 0.62, 0, [nose, tail, paint, blackTrim, sideR, sideL]);
    r.put(1.24, 0.045, 1.18, 1.38, 0.9, 0, paint);
    r.put(0.88, 0.035, 1.3, -1.56, 0.895, 0, paint);
    r.block(1.94, 0.44, 1.44, -0.06, 1.09, 0, [screen, back, roofMat, paint, cabR, cabL]);
    addRakedPane(r, 1.36, 0.48, 0.96, 1.08, 0, glass, 0.44);
    addRakedPane(r, 1.34, 0.46, -1.08, 1.08, 0, glass, -0.46);
    r.put(1.86, 0.03, 1.36, -0.06, 1.32, 0, roofMat);
    r.piece(1.94, 0.018, 0.03, -0.06, 1.31, 0.725, chrome, 3);
    r.piece(1.94, 0.018, 0.03, -0.06, 1.31, -0.725, chrome, 3);
    // Front grille, twin rectangular headlamps, chrome/rubber bumpers
    r.piece(0.025, 0.14, 0.56, 2.13, 0.69, 0, grilleMat, 3);
    glowPair(r, 2.14, 0.69, 0.52, headMat, 0.1, 0.22, false);
    r.piece(0.03, 0.05, 0.09, 2.13, 0.56, 0.68, markerMat, 3);
    r.piece(0.03, 0.05, 0.09, 2.13, 0.56, -0.68, markerMat, 3);
    r.put(0.1, 0.1, 1.62, 2.16, 0.44, 0, chrome);
    r.put(0.12, 0.05, 1.64, 2.17, 0.44, 0, blackTrim);
    glowPair(r, -2.14, 0.68, 0.56, tailOff, 0.11, 0.24, true);
    r.put(0.1, 0.1, 1.62, -2.16, 0.44, 0, chrome);
    r.put(0.12, 0.05, 1.64, -2.17, 0.44, 0, blackTrim);
    r.bar(-1.95, 0.28, -0.46, -2.2, 0.27, -0.46, 0.022, steel);
    r.plates(2.23, -2.23, 0.39, opt && opt.reg);
    addWheelArches(r, [1.28, -1.28], 0.82, 0.31);
    r.wheel(1.28, 0.8, 0.3, 0.18, false, true);
    r.wheel(1.28, -0.8, 0.3, 0.18, false, true);
    r.wheel(-1.28, 0.8, 0.3, 0.18, false, true);
    r.wheel(-1.28, -0.8, 0.3, 0.18, false, true);
    if (opt && opt.vinyl) addFenderMirrors(r, 1.48, 0.88, 0.66);
    else {
      r.bar(0.62, 0.96, 0.74, 0.68, 1.06, 0.92, 0.012, blackTrim);
      r.put(0.08, 0.06, 0.035, 0.68, 1.06, 0.94, blackTrim);
      r.bar(0.62, 0.96, -0.74, 0.68, 1.06, -0.92, 0.012, blackTrim);
      r.put(0.08, 0.06, 0.035, 0.68, 1.06, -0.94, blackTrim);
    }
    r.bar(0.72, 0.9, 0.7, 0.66, 1.4, 0.71, 0.006, chrome);
    r.blob(1.65);
    r.ride.cruise = veh.car.cruise;
    r.finish();
    return r;
  }

  // --- 3. 1980s HONG KONG RED MINIBUS (Toyota Coaster BB20 "紅Van", 14-Seat PLB) ---
  function miniWell(g, cx, w, h) {
    g.fillStyle = "#101214";
    g.beginPath();
    g.ellipse(cx, h + 2, w * 0.072, h * 0.24, 0, Math.PI, Math.PI * 2);
    g.closePath();
    g.fill();
  }
  function miniSide(g, w, h, body, red, noseAtLeft) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    // Iconic 1980s HK Red Minibus red roof-line band + red waist stripe
    g.fillStyle = red;
    g.fillRect(0, 0, w, h * 0.11);
    g.fillRect(0, h * 0.56, w, h * 0.12);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    const span = (t0, t1) => {
      const a = xOf(t0), b = xOf(t1);
      return [Math.min(a, b), Math.abs(b - a)];
    };
    const panes = noseAtLeft
      ? [[0.03, 0.14], [0.27, 0.42], [0.44, 0.59], [0.61, 0.76], [0.78, 0.94]]
      : [[0.03, 0.15], [0.17, 0.34], [0.36, 0.53], [0.55, 0.72], [0.74, 0.94]];
    panes.forEach((p) => {
      const box = span(p[0], p[1]);
      glassPane(g, box[0], h * 0.15, box[1], h * 0.37);
      // Aluminum sliding window divider
      g.fillStyle = "#cfd5dc";
      g.fillRect(box[0] + box[1] * 0.5 - 1.5, h * 0.15, 3, h * 0.37);
    });
    if (noseAtLeft) {
      // Bi-fold passenger door behind front wheel
      const door = span(0.155, 0.255);
      g.fillStyle = body;
      g.fillRect(door[0], h * 0.14, door[1], h * 0.74);
      g.fillStyle = red;
      g.fillRect(door[0], h * 0.56, door[1], h * 0.12);
      g.strokeStyle = "#181a1c";
      g.lineWidth = 3;
      g.strokeRect(door[0], h * 0.14, door[1], h * 0.74);
      g.beginPath();
      g.moveTo(door[0] + door[1] * 0.5, h * 0.14);
      g.lineTo(door[0] + door[1] * 0.5, h * 0.88);
      g.stroke();
      glassPane(g, door[0] + 4, h * 0.17, door[1] * 0.42, h * 0.34);
      glassPane(g, door[0] + door[1] * 0.53, h * 0.17, door[1] * 0.4, h * 0.34);
    }
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.88, w, h * 0.12);
    miniWell(g, xOf(0.18), w, h);
    miniWell(g, xOf(0.81), w, h);
    soil(g, w, h);
  }
  function miniNose(g, w, h, body, red) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    g.fillStyle = red;
    g.fillRect(0, 0, w, h * 0.11);
    g.fillRect(0, h * 0.56, w, h * 0.12);
    glassPane(g, w * 0.06, h * 0.15, w * 0.88, h * 0.37);
    // Wiper blades
    g.strokeStyle = "#101214";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.22, h * 0.5); g.lineTo(w * 0.46, h * 0.22);
    g.moveTo(w * 0.58, h * 0.5); g.lineTo(w * 0.82, h * 0.22);
    g.stroke();
    // Coaster front radiator grille + quad round lamp bezels
    g.fillStyle = "#16181a";
    g.fillRect(w * 0.24, h * 0.69, w * 0.52, h * 0.14);
    g.strokeStyle = "#cfd5dc";
    g.lineWidth = 2;
    for (let i = 1; i <= 3; i++) {
      const y = h * 0.69 + h * 0.14 * (i / 4);
      g.beginPath(); g.moveTo(w * 0.26, y); g.lineTo(w * 0.74, y); g.stroke();
    }
    g.fillStyle = "#1a1c1e";
    g.fillRect(w * 0.05, h * 0.69, w * 0.17, h * 0.13);
    g.fillRect(w * 0.78, h * 0.69, w * 0.17, h * 0.13);
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.88, w, h * 0.12);
    soil(g, w, h);
  }
  function miniTail(g, w, h, body, red) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    g.fillStyle = red;
    g.fillRect(0, 0, w, h * 0.11);
    g.fillRect(0, h * 0.56, w, h * 0.12);
    glassPane(g, w * 0.1, h * 0.16, w * 0.37, h * 0.34);
    glassPane(g, w * 0.53, h * 0.16, w * 0.37, h * 0.34);
    g.fillStyle = "rgba(18,14,12,0.6)";
    g.fillRect(w * 0.5 - 1.5, h * 0.14, 3, h * 0.72);
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.88, w, h * 0.12);
    soil(g, w, h);
  }
  function minibus() {
    const r = rig(veh.minibus.len, veh.minibus.axle);
    const body = cssColor(miniCream);
    const red = cssColor(busRed);
    const sideL = bodySkin("mini80:sideL", (g, w, h) => miniSide(g, w, h, body, red, true), 0.42, [512, 256]);
    const sideR = bodySkin("mini80:sideR", (g, w, h) => miniSide(g, w, h, body, red, false), 0.42, [512, 256]);
    const nose = bodySkin("mini80:nose", (g, w, h) => miniNose(g, w, h, body, red), 0.42, [256, 256]);
    const tail = bodySkin("mini80:tail", (g, w, h) => miniTail(g, w, h, body, red), 0.42, [256, 256]);

    // Main Coaster body with iconic RED roof
    r.block(6.36, 1.82, 2.02, -0.04, 1.34, 0, [nose, tail, busRed, blackTrim, sideR, sideL]);
    // Sculpted red beveled roof cap + roof AC / ventilation pod
    r.put(6.14, 0.12, 1.86, -0.06, 2.31, 0, busRed);
    r.put(1.48, 0.14, 1.18, -0.35, 2.43, 0, miniCream);
    r.put(1.26, 0.05, 0.92, -0.35, 2.51, 0, blackTrim);
    // Slight Coaster front windshield visor overhang
    r.put(0.14, 0.08, 1.9, 3.14, 2.26, 0, busRed);
    if (!minibus.boards) {
      minibus.boards = {
        plb: minibusBoard((g, w, h) => {
          g.fillStyle = "#c81018";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#faf6ec";
          g.font = "700 32px 'Arial Narrow', 'Nimbus Sans Narrow', sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(veh.minibus.header, w / 2, h / 2 + 1);
        }, 512, 64),
        route: minibusBoard((g, w, h) => {
          g.fillStyle = "#f7f3e8";
          g.fillRect(0, 0, w, h);
          g.strokeStyle = "#161616";
          g.lineWidth = 10;
          g.strokeRect(6, 6, w - 12, h - 12);
          g.fillStyle = "#141414";
          g.font = "700 80px sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(veh.minibus.route, w / 2, h / 2 + 4);
        }, 128, 128, { rough: 0.48 }),
        dest: minibusBoard((g, w, h) => {
          // Iconic 80s HK Red Minibus white acrylic board with red & blue lettering
          g.fillStyle = "#faf6ec";
          g.fillRect(0, 0, w, h);
          g.strokeStyle = "#c81018";
          g.lineWidth = 8;
          g.strokeRect(4, 4, w - 8, h - 8);
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillStyle = "#c81018";
          g.font = "700 58px 'PingFang HK', 'Heiti TC', 'Microsoft JhengHei', sans-serif";
          g.fillText(veh.minibus.origZh, w * 0.25, h * 0.52);
          g.fillStyle = "#14428a";
          g.font = "700 44px sans-serif";
          g.fillText("⇄", w * 0.5, h * 0.5);
          g.fillStyle = "#14428a";
          g.font = "700 54px 'PingFang HK', 'Heiti TC', 'Microsoft JhengHei', sans-serif";
          g.fillText(veh.minibus.destZh, w * 0.76, h * 0.52);
        }, 384, 96, { rough: 0.34, emissive: 0xffe8c0, emI: 0.9, lit: true }),
        badge: minibusBoard((g, w, h) => {
          g.fillStyle = "#c81018";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#faf6ec";
          g.font = "700 34px sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(veh.minibus.make, w / 2, h / 2 + 1);
        }, 256, 64, { rough: 0.38, metal: 0.2 })
      };
    }
    const boards = minibus.boards;
    function board(w, h, x, y, z, mat, yaw, flip) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y - veh.minibus.axle, z);
      mesh.rotation.y = yaw || 0;
      if (flip) mesh.scale.x = -1;
      mesh.renderOrder = 4;
      r.ride.shell.add(mesh);
    }
    board(2.4, 0.16, -0.35, 1.12, 1.03, boards.plb, 0, false);
    board(2.4, 0.16, -0.35, 1.12, -1.03, boards.plb, Math.PI, true);
    board(0.24, 0.22, 2.38, 1.48, 1.03, boards.route, 0, false);
    board(0.24, 0.22, 2.38, 1.48, -1.03, boards.route, Math.PI, true);
    // Front roof destination lightbox
    r.put(0.18, 0.2, 0.96, 3.16, 2.41, 0, blackTrim);
    board(0.88, 0.16, 3.26, 2.41, 0, boards.dest, Math.PI / 2);
    board(0.52, 0.09, 3.16, 1.12, 0, boards.badge, Math.PI / 2);
    // Quad Coaster round headlamps (inner & outer pair) + amber blinkers + chrome bumper
    r.pairLamps(3.17, 0.91, 0.78, headMat, true, 0.14);
    r.pairLamps(3.17, 0.91, 0.6, headMat, true, 0.12);
    r.piece(0.035, 0.06, 0.11, 3.17, 0.76, 0.88, markerMat, 3);
    r.piece(0.035, 0.06, 0.11, 3.17, 0.76, -0.88, markerMat, 3);
    r.put(0.1, 0.13, 1.98, 3.2, 0.56, 0, blackTrim);
    r.put(0.06, 0.045, 1.84, 3.23, 0.61, 0, chrome);
    glowPair(r, -3.24, 1.04, 0.76, tailOff, 0.18, 0.22, true);
    r.piece(0.035, 0.06, 0.1, -3.24, 0.84, 0.78, markerMat, 3);
    r.piece(0.035, 0.06, 0.1, -3.24, 0.84, -0.78, markerMat, 3);
    r.put(0.1, 0.13, 1.98, -3.24, 0.56, 0, blackTrim);
    // Rain gutters & Coaster mirrors
    r.put(6.18, 0.03, 0.035, -0.04, 2.25, 1.0, chrome);
    r.put(6.18, 0.03, 0.035, -0.04, 2.25, -1.0, chrome);
    addTruckMirrors(r, 2.86, 1.46, 1.86, 0.98, 1.2);
    r.plates(3.28, -3.32, 0.54, minibus.reg);
    addWheelArches(r, [2.02, -2.12], 1.02, 0.42);
    r.wheel(2.02, 1.02, 0.4, 0.22, false, true);
    r.wheel(2.02, -1.02, 0.4, 0.22, false, true);
    r.dual(-2.12, 0.92, 0.4, 0.18);
    r.dual(-2.12, -0.92, 0.4, 0.18);
    r.ride.cruise = veh.minibus.cruise;
    r.blob(2.02);
    r.finish();
    return r;
  }

  // --- 4. 1980s HONG KONG GOODS VAN (Toyota HiAce H50 / Nissan Urvan E23) ---
  function vanSide(g, w, h, body, noseAtLeft) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    const span = (a, b) => {
      const p = xOf(a), q = xOf(b);
      return [Math.min(p, q), Math.abs(q - p)];
    };
    const cab = span(0.05, 0.26);
    glassPane(g, cab[0], h * 0.14, cab[1], h * 0.36);
    const mid = span(0.32, 0.62);
    const rear = span(0.66, 0.92);
    glassPane(g, mid[0], h * 0.15, mid[1], h * 0.33);
    glassPane(g, rear[0], h * 0.15, rear[1], h * 0.33);
    // Horizontal body swage line + ribbed lower cargo panel
    g.fillStyle = "rgba(28,24,20,0.22)";
    g.fillRect(0, h * 0.56, w, 4);
    g.fillRect(0, h * 0.68, w, 3);
    // Sliding cargo door seam & aluminum track on left side
    if (noseAtLeft) {
      const door = span(0.3, 0.64);
      g.strokeStyle = "rgba(20,16,14,0.58)";
      g.lineWidth = 3;
      g.strokeRect(door[0], h * 0.1, door[1], h * 0.74);
      const track = span(0.64, 0.95);
      g.fillStyle = "#222428";
      g.fillRect(track[0], h * 0.54, track[1], 5);
    }
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.86, w, h * 0.14);
    g.fillStyle = "#101214";
    [0.2, 0.8].forEach(t => {
      g.beginPath();
      g.ellipse(xOf(t), h + 1, w * 0.08, h * 0.26, 0, Math.PI, Math.PI * 2);
      g.closePath();
      g.fill();
    });
    soil(g, w, h);
  }
  function vanNose(g, w, h, body) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    glassPane(g, w * 0.08, h * 0.1, w * 0.84, h * 0.36);
    g.strokeStyle = "#101214";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.2, h * 0.44); g.lineTo(w * 0.44, h * 0.2);
    g.moveTo(w * 0.56, h * 0.44); g.lineTo(w * 0.8, h * 0.2);
    g.stroke();
    // Recessed black HiAce/Urvan grille
    g.fillStyle = "#141618";
    g.fillRect(w * 0.16, h * 0.54, w * 0.68, h * 0.18);
    g.strokeStyle = "#9aa2a8";
    g.lineWidth = 2;
    for (let i = 1; i <= 3; i++) {
      const y = h * 0.54 + h * 0.18 * (i / 4);
      g.beginPath(); g.moveTo(w * 0.18, y); g.lineTo(w * 0.82, y); g.stroke();
    }
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.86, w, h * 0.14);
    soil(g, w, h);
  }
  function vanTail(g, w, h, body) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    glassPane(g, w * 0.12, h * 0.14, w * 0.76, h * 0.34);
    g.strokeStyle = "rgba(20,16,14,0.45)";
    g.lineWidth = 3;
    g.strokeRect(w * 0.06, h * 0.08, w * 0.88, h * 0.76);
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.86, w, h * 0.14);
    soil(g, w, h);
  }
  function van(paint) {
    const r = rig(veh.van.len, veh.van.axle);
    const body = cssColor(paint);
    const key = "van80:" + body;
    const sideL = bodySkin(key + ":sideL", (g, w, h) => vanSide(g, w, h, body, true), 0.46, [512, 256]);
    const sideR = bodySkin(key + ":sideR", (g, w, h) => vanSide(g, w, h, body, false), 0.46, [512, 256]);
    const nose = bodySkin(key + ":nose", (g, w, h) => vanNose(g, w, h, body), 0.44, [256, 256]);
    const tail = bodySkin(key + ":tail", (g, w, h) => vanTail(g, w, h, body), 0.44, [256, 256]);
    const roof = bodySkin(key + ":roof", (g, w, h) => {
      g.fillStyle = body;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(20,20,20,0.12)";
      for (let i = 1; i <= 5; i++) g.fillRect(w * i / 6, 0, 4, h);
    }, 0.52, [256, 64]);

    r.block(4.52, 1.66, 1.78, 0, 1.19, 0, [nose, tail, roof, blackTrim, sideR, sideL]);
    // Slightly sloped cab-over windscreen fairing & rain gutters
    r.put(4.36, 0.07, 1.66, -0.02, 2.05, 0, paint);
    r.put(4.44, 0.025, 0.03, 0, 2.02, 0.9, blackTrim);
    r.put(4.44, 0.025, 0.03, 0, 2.02, -0.9, blackTrim);
    // Classic 80s HK contractor galvanized steel roof rack with ladder/pipes
    [-1.4, -0.4, 0.6].forEach(rx => {
      r.put(0.04, 0.12, 0.04, rx, 2.13, 0.78, roofRackMat);
      r.put(0.04, 0.12, 0.04, rx, 2.13, -0.78, roofRackMat);
      r.put(0.04, 0.035, 1.6, rx, 2.19, 0, roofRackMat);
    });
    r.put(2.6, 0.035, 0.035, -0.4, 2.21, 0.78, roofRackMat);
    r.put(2.6, 0.035, 0.035, -0.4, 2.21, -0.78, roofRackMat);
    // Tied pipes on roof rack
    r.bar(-1.75, 2.25, 0.36, 0.95, 2.25, 0.36, 0.035, steel);
    r.bar(-1.75, 2.25, 0.24, 0.95, 2.25, 0.24, 0.03, steel);
    r.put(0.75, 0.22, 0.62, -0.95, 2.31, -0.26, crateMat);
    // Headlights, amber signals, heavy matte-black steel bumpers
    r.pairLamps(2.28, 0.92, 0.62, headMat, true, 0.16);
    r.piece(0.035, 0.055, 0.11, 2.27, 0.76, 0.74, markerMat, 3);
    r.piece(0.035, 0.055, 0.11, 2.27, 0.76, -0.74, markerMat, 3);
    r.put(0.12, 0.15, 1.76, 2.32, 0.52, 0, blackTrim);
    glowPair(r, -2.29, 0.98, 0.68, tailOff, 0.22, 0.14, true);
    r.put(0.1, 0.14, 1.76, -2.31, 0.52, 0, blackTrim);
    // Rear rubber mudflaps
    r.piece(0.03, 0.22, 0.24, -1.86, 0.34, 0.82, blackTrim, 2);
    r.piece(0.03, 0.22, 0.24, -1.86, 0.34, -0.82, blackTrim, 2);
    r.plates(2.39, -2.38, 0.44, van.reg);
    addTruckMirrors(r, 1.78, 1.28, 1.62, 0.88, 1.06);
    addWheelArches(r, [1.42, -1.48], 0.9, 0.36);
    r.wheel(1.42, 0.89, 0.34, 0.2, false, true);
    r.wheel(1.42, -0.89, 0.34, 0.2, false, true);
    r.wheel(-1.48, 0.89, 0.34, 0.2, false, true);
    r.wheel(-1.48, -0.89, 0.34, 0.2, false, true);
    r.ride.cruise = veh.van.cruise;
    r.blob(1.9);
    r.finish();
    return r;
  }

  // --- 5. 1980s HONG KONG LORRY (Isuzu Elf / Hino Ranger / Canter "貨車") ---
  function lorryCabSide(g, w, h, body, noseAtLeft) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    const span = (a, b) => {
      const p = xOf(a), q = xOf(b);
      return [Math.min(p, q), Math.abs(q - p)];
    };
    const win = span(0.18, 0.78);
    glassPane(g, win[0], h * 0.1, win[1], h * 0.38);
    // Quarter vent bar
    g.fillStyle = "#141618";
    g.fillRect(xOf(0.32) - 1.5, h * 0.1, 3, h * 0.38);
    // Door seams & step recess
    g.fillStyle = "rgba(14,10,8,0.58)";
    g.fillRect(xOf(0.12) - 2, h * 0.08, 3, h * 0.74);
    g.fillRect(xOf(0.84) - 2, h * 0.08, 3, h * 0.74);
    g.fillStyle = "#d8dee4";
    g.fillRect(xOf(0.72), h * 0.56, w * 0.06, h * 0.05);
    g.fillStyle = "#16181a";
    g.fillRect(0, h * 0.82, w, h * 0.18);
    soil(g, w, h);
  }
  function lorryNose(g, w, h, body) {
    g.fillStyle = body;
    g.fillRect(0, 0, w, h);
    glassPane(g, w * 0.07, h * 0.08, w * 0.86, h * 0.36);
    g.strokeStyle = "#101214";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.18, h * 0.4); g.lineTo(w * 0.42, h * 0.16);
    g.moveTo(w * 0.58, h * 0.4); g.lineTo(w * 0.82, h * 0.16);
    g.stroke();
    // Recessed 80s Japanese truck grille
    g.fillStyle = "#101214";
    g.fillRect(w * 0.18, h * 0.5, w * 0.64, h * 0.19);
    g.strokeStyle = "#d0d6dc";
    g.lineWidth = 2.5;
    for (let i = 1; i <= 3; i++) {
      const y = h * 0.5 + h * 0.19 * (i / 4);
      g.beginPath(); g.moveTo(w * 0.21, y); g.lineTo(w * 0.79, y); g.stroke();
    }
    g.fillStyle = "#e69c24";
    g.fillRect(w * 0.05, h * 0.52, w * 0.1, h * 0.08);
    g.fillRect(w * 0.85, h * 0.52, w * 0.1, h * 0.08);
    chromeBar(g, h * 0.74, w, h * 0.08);
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.86, w, h * 0.14);
    soil(g, w, h);
  }
  function lorry(paint, covered) {
    const r = rig(veh.lorry.len, veh.lorry.axle);
    const body = cssColor(paint);
    const key = "lorry80:" + body + (covered ? ":c" : ":o");
    const cabL = bodySkin(key + ":cabL", (g, w, h) => lorryCabSide(g, w, h, body, true), 0.46, [256, 192]);
    const cabR = bodySkin(key + ":cabR", (g, w, h) => lorryCabSide(g, w, h, body, false), 0.46, [256, 192]);
    const screen = bodySkin(key + ":screen", (g, w, h) => lorryNose(g, w, h, body), 0.44, [256, 256]);
    const plain = bodySkin(key + ":plain", (g, w, h) => { g.fillStyle = body; g.fillRect(0, 0, w, h); });
    const wood = cssColor(bedWood);
    const bed = bodySkin("bed80:" + wood, (g, w, h) => plankFace(g, w, h, wood));
    const canvas = cssColor(canvasMat);
    const tarp = bodySkin("tarp80:" + canvas, (g, w, h) => {
      g.fillStyle = canvas;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(18,22,16,0.45)";
      g.lineWidth = 3;
      for (let i = 1; i <= 5; i++) {
        g.beginPath(); g.moveTo(w * i / 6, 0); g.lineTo(w * i / 6, h); g.stroke();
      }
      g.strokeStyle = "rgba(215,205,175,0.45)";
      g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(w * (i + 0.2) / 6, h * 0.8);
        g.lineTo(w * (i + 0.5) / 6, h * 0.96);
        g.lineTo(w * (i + 0.8) / 6, h * 0.8);
        g.stroke();
      }
      g.fillStyle = "rgba(14,16,12,0.28)";
      g.fillRect(0, h * 0.84, w, h * 0.16);
    }, 0.86, [256, 128]);

    // Forward-control cab + sun visor + 3 roof clearance markers + intake snorkel
    r.block(1.9, 1.38, 2.02, 1.88, 1.34, 0, [screen, plain, paint, blackTrim, cabR, cabL]);
    r.put(1.76, 0.08, 1.88, 1.86, 2.06, 0, paint);
    r.put(0.22, 0.06, 1.84, 2.86, 1.98, 0, blackTrim);
    [-0.42, 0, 0.42].forEach(z => r.piece(0.05, 0.045, 0.07, 2.74, 2.12, z, markerMat, 3));
    // Vertical air-intake snorkel behind right cab corner
    r.bar(0.86, 0.95, 0.86, 0.86, 2.16, 0.86, 0.04, blackTrim);
    r.put(0.14, 0.1, 0.14, 0.86, 2.18, 0.86, blackTrim);
    // Steel ladder-frame chassis rails + side fuel tank + battery box
    r.put(4.6, 0.18, 0.14, -0.5, 0.72, 0.56, blackTrim);
    r.put(4.6, 0.18, 0.14, -0.5, 0.72, -0.56, blackTrim);
    r.put(0.85, 0.34, 0.38, 0.15, 0.66, 0.82, blackTrim);
    r.put(0.48, 0.28, 0.32, 0.18, 0.68, -0.82, blackTrim);
    // Timber flatbed deck
    r.block(3.86, 0.24, 2.04, -1.04, 0.98, 0, [bed, bed, bedWood, blackTrim, bed, bed]);
    if (covered) {
      // Classic HK "帆布貨車" arched canvas tilt canopy with external hoop ribs
      r.block(3.68, 1.18, 1.98, -1.06, 1.68, 0, [tarp, tarp, canvasMat, canvasMat, tarp, tarp]);
      r.put(3.66, 0.16, 1.72, -1.06, 2.32, 0, canvasMat);
      [-2.5, -1.55, -0.6, 0.35].forEach(hx => {
        r.put(0.04, 1.22, 2.02, hx, 1.7, 0, blackTrim);
      });
    } else {
      // Open wooden dropside bed + steel headache rack + HK market crates & baskets
      r.piece(3.8, 0.44, 0.07, -1.04, 1.31, 0.98, bedWood, 2);
      r.piece(3.8, 0.44, 0.07, -1.04, 1.31, -0.98, bedWood, 2);
      r.piece(0.07, 0.44, 1.9, -2.92, 1.31, 0, bedWood, 2);
      // Steel headache rack behind cab
      r.put(0.06, 1.18, 1.94, 0.84, 1.66, 0, blackTrim);
      [-0.6, 0, 0.6].forEach(z => r.put(0.04, 1.1, 0.04, 0.84, 1.66, z, steel));
      // Mixed HK cargo: timber crates + blue/red plastic market baskets
      r.block(0.84, 0.62, 0.82, -0.25, 1.42, 0.25, [crateMat, crateMat, crateMat, crateDark, crateMat, crateMat]);
      r.block(0.72, 0.52, 0.68, -1.25, 1.37, -0.22, [crateDark, crateDark, crateDark, crateMat, crateDark, crateDark]);
      r.block(0.64, 0.44, 0.56, -2.18, 1.33, 0.22, [crateBlue, crateBlue, crateBlue, crateBlue, crateBlue, crateBlue]);
      r.block(0.58, 0.38, 0.54, -2.18, 1.72, 0.22, [crateRed, crateRed, crateRed, crateRed, crateRed, crateRed]);
      r.block(0.56, 0.42, 0.58, -1.35, 1.32, 0.46, [crateBlue, crateBlue, crateBlue, crateBlue, crateBlue, crateBlue]);
    }
    // Quad headlamps, chrome front bumper, dual-arm truck mirrors, rear lights & mudflaps
    r.pairLamps(2.86, 0.92, 0.72, headMat, true, 0.15);
    r.pairLamps(2.86, 0.92, 0.54, headMat, true, 0.13);
    r.put(0.11, 0.15, 2.02, 2.89, 0.56, 0, chrome);
    r.put(0.13, 0.06, 2.04, 2.9, 0.56, 0, blackTrim);
    addTruckMirrors(r, 2.66, 1.44, 1.88, 0.98, 1.24);
    glowPair(r, -2.98, 0.76, 0.76, tailOff, 0.14, 0.24, true);
    r.put(0.08, 0.1, 1.94, -2.98, 0.54, 0, blackTrim);
    r.piece(0.04, 0.36, 0.28, -2.02, 0.44, 1.04, blackTrim, 2);
    r.piece(0.04, 0.36, 0.28, -2.02, 0.44, -1.04, blackTrim, 2);
    r.plates(2.97, -3.03, 0.48, lorry.reg);
    addWheelArches(r, [1.74], 1.04, 0.44);
    r.wheel(1.74, 1.02, 0.42, 0.22, false, true);
    r.wheel(1.74, -1.02, 0.42, 0.22, false, true);
    r.dual(-1.52, 0.92, 0.42, 0.19);
    r.dual(-1.52, -0.92, 0.42, 0.19);
    r.ride.cruise = veh.lorry.cruise;
    r.blob(2.1);
    r.finish();
    return r;
  }

  // --- 6. 1980s KMB DOUBLE-DECKER BUS (Leyland Victory Mk 2 / Dennis Jubilant "雞車/鴨車") ---
  function busLower(g, w, h, noseAtLeft) {
    const cream = cssColor(kmbCream);
    const red = cssColor(kmbOrange);
    g.fillStyle = cream;
    g.fillRect(0, 0, w, h);
    g.fillStyle = red;
    g.fillRect(0, h * 0.54, w, h * 0.46);
    // Crisp cream waist stripe separating upper and lower tones
    g.fillStyle = cream;
    g.fillRect(0, h * 0.56, w, h * 0.05);
    const xOf = (t) => (noseAtLeft ? t : 1 - t) * w;
    const span = (a, b) => {
      const p = xOf(a), q = xOf(b);
      return [Math.min(p, q), Math.abs(q - p)];
    };
    const panes = noseAtLeft
      ? [[0.2, 0.32], [0.34, 0.46], [0.64, 0.76], [0.78, 0.92]]
      : [[0.06, 0.18], [0.2, 0.34], [0.36, 0.5], [0.52, 0.66], [0.68, 0.82], [0.84, 0.94]];
    panes.forEach((pair) => {
      const box = span(pair[0], pair[1]);
      glassPane(g, box[0], h * 0.1, box[1], h * 0.38);
      // 1980s non-AC "熱狗" sliding hopper bar
      g.fillStyle = "#c8cfd6";
      g.fillRect(box[0], h * 0.21, box[1], 3);
    });
    if (noseAtLeft) {
      // Authentic HK KMB front boarding + mid exit bi-fold doors
      [[0.03, 0.16], [0.49, 0.61]].forEach(pair => {
        const door = span(pair[0], pair[1]);
        g.fillStyle = red;
        g.fillRect(door[0], h * 0.08, door[1], h * 0.8);
        g.fillStyle = cream;
        g.fillRect(door[0], h * 0.08, door[1], h * 0.46);
        g.strokeStyle = "#181414";
        g.lineWidth = 3;
        g.strokeRect(door[0], h * 0.08, door[1], h * 0.8);
        g.beginPath();
        g.moveTo(door[0] + door[1] * 0.5, h * 0.08);
        g.lineTo(door[0] + door[1] * 0.5, h * 0.88);
        g.stroke();
        glassPane(g, door[0] + 4, h * 0.12, door[1] * 0.4, h * 0.32);
        glassPane(g, door[0] + door[1] * 0.54, h * 0.12, door[1] * 0.38, h * 0.32);
      });
    }
    g.fillStyle = "#101214";
    [0.18, 0.82].forEach((t) => {
      g.beginPath();
      g.ellipse(xOf(t), h + 1, w * 0.048, h * 0.3, 0, Math.PI, 0, false);
      g.closePath();
      g.fill();
    });
    soil(g, w, h);
  }
  function busUpper(g, w, h) {
    g.fillStyle = cssColor(kmbCream);
    g.fillRect(0, 0, w, h);
    // Red upper-deck roofline band & inter-deck waist band
    g.fillStyle = cssColor(kmbOrange);
    g.fillRect(0, 0, w, h * 0.1);
    g.fillRect(0, h * 0.86, w, h * 0.14);
    const n = 7;
    const gap = w * 0.025;
    const pane = (w - gap * 2) / n;
    for (let i = 0; i < n; i++) {
      const px = gap + i * pane + pane * 0.1;
      const pw = pane * 0.8;
      glassPane(g, px, h * 0.16, pw, h * 0.62);
      // Sliding top vent transom (non-AC "熱狗" bus signature)
      g.fillStyle = "#cfd6dc";
      g.fillRect(px, h * 0.32, pw, 3);
    }
  }
  function busFront(g, w, h) {
    const cream = cssColor(kmbCream);
    const red = cssColor(kmbOrange);
    g.fillStyle = cream;
    g.fillRect(0, 0, w, h);
    g.fillStyle = red;
    g.fillRect(0, h * 0.56, w, h * 0.44);
    g.fillStyle = cream;
    g.fillRect(0, h * 0.58, w, h * 0.04);
    // Split 2-pane driver windscreen
    glassPane(g, w * 0.07, h * 0.08, w * 0.4, h * 0.42);
    glassPane(g, w * 0.53, h * 0.08, w * 0.4, h * 0.42);
    g.strokeStyle = "#101214";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.14, h * 0.46); g.lineTo(w * 0.38, h * 0.16);
    g.moveTo(w * 0.62, h * 0.46); g.lineTo(w * 0.86, h * 0.16);
    g.stroke();
    // Front-engined Victory Mk 2 / Jubilant radiator grille
    g.fillStyle = "#141618";
    g.fillRect(w * 0.3, h * 0.64, w * 0.4, h * 0.22);
    g.strokeStyle = "#cfd6de";
    g.lineWidth = 2;
    for (let i = 1; i <= 4; i++) {
      const y = h * 0.64 + h * 0.22 * (i / 5);
      g.beginPath(); g.moveTo(w * 0.32, y); g.lineTo(w * 0.68, y); g.stroke();
    }
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.88, w, h * 0.12);
    soil(g, w, h);
  }
  function busRear(g, w, h) {
    const cream = cssColor(kmbCream);
    const red = cssColor(kmbOrange);
    g.fillStyle = cream;
    g.fillRect(0, 0, w, h);
    g.fillStyle = red;
    g.fillRect(0, h * 0.56, w, h * 0.44);
    g.fillStyle = cream;
    g.fillRect(0, h * 0.58, w, h * 0.04);
    glassPane(g, w * 0.14, h * 0.12, w * 0.72, h * 0.36);
    g.fillStyle = "#26201c";
    g.fillRect(w * 0.28, h * 0.65, w * 0.44, h * 0.18);
    g.strokeStyle = "#c5ccd2";
    g.lineWidth = 2;
    for (let i = 1; i <= 4; i++) {
      const y = h * 0.65 + h * 0.18 * (i / 5);
      g.beginPath(); g.moveTo(w * 0.3, y); g.lineTo(w * 0.7, y); g.stroke();
    }
    g.fillStyle = "#181a1c";
    g.fillRect(0, h * 0.88, w, h * 0.12);
    soil(g, w, h);
  }
  function bus() {
    const r = rig(veh.bus.len, veh.bus.axle);
    const lowL = bodySkin("kmb80:lowL", (g, w, h) => busLower(g, w, h, true), 0.44, [512, 256]);
    const lowR = bodySkin("kmb80:lowR", (g, w, h) => busLower(g, w, h, false), 0.44, [512, 256]);
    const upSide = bodySkin("kmb80:up", (g, w, h) => busUpper(g, w, h), 0.44, [512, 192]);
    const nose = bodySkin("kmb80:nose", (g, w, h) => busFront(g, w, h), 0.42, [256, 256]);
    const tail = bodySkin("kmb80:tail", (g, w, h) => busRear(g, w, h), 0.42, [256, 256]);
    const upNose = bodySkin("kmb80:unose", (g, w, h) => {
      g.fillStyle = cssColor(kmbCream);
      g.fillRect(0, 0, w, h);
      g.fillStyle = cssColor(kmbOrange);
      g.fillRect(0, 0, w, h * 0.1);
      g.fillRect(0, h * 0.86, w, h * 0.14);
      glassPane(g, w * 0.08, h * 0.16, w * 0.39, h * 0.62);
      glassPane(g, w * 0.53, h * 0.16, w * 0.39, h * 0.62);
    }, 0.42, [256, 192]);

    // Lower deck + Upper deck + sculpted KMB red roof crown + front-engine radiator nose
    r.block(9.72, 1.7, 2.46, -0.08, 1.28, 0, [nose, tail, kmbCream, blackTrim, lowR, lowL]);
    r.block(9.38, 1.56, 2.38, -0.1, 2.91, 0, [upNose, upNose, kmbOrange, kmbCream, upSide, upSide]);
    // Sculpted beveled red roof cap + 4 non-AC ventilation cowls
    r.put(9.12, 0.14, 2.18, -0.1, 3.76, 0, kmbOrange);
    [-3.1, -1.1, 0.9, 2.9].forEach(vx => {
      r.put(0.44, 0.1, 0.52, vx, 3.86, 0, kmbCream);
      r.put(0.48, 0.035, 0.56, vx, 3.92, 0, kmbOrange);
    });
    // Protruding front-engine Victory Mk 2 / Jubilant radiator housing & inter-deck moulding
    r.put(0.14, 0.42, 0.96, 4.82, 0.96, 0, grilleMat);
    r.put(0.16, 0.04, 1.0, 4.83, 1.18, 0, chrome);
    r.piece(9.64, 0.07, 0.06, -0.08, 2.13, 1.24, kmbOrange, 2);
    r.piece(9.64, 0.07, 0.06, -0.08, 2.13, -1.24, kmbOrange, 2);
    // Front destination blind recessed housing between decks
    r.put(0.16, 0.44, 1.88, 4.74, 2.2, 0, blackTrim);
    if (!bus.boards) {
      bus.boards = {
        dest: busBoard((g, w, h) => {
          g.fillStyle = "#12100c";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#3a3832";
          g.fillRect(Math.floor(w * 0.69), 10, 4, h - 20);
          g.fillStyle = "#faf5ea";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.font = "700 68px 'PingFang HK', 'Heiti TC', 'Microsoft JhengHei', sans-serif";
          g.fillText(veh.bus.destZh, w * 0.345, h * 0.36);
          g.font = "700 32px sans-serif";
          g.fillText(veh.bus.destEn, w * 0.345, h * 0.74);
          g.fillStyle = "#ffe47a";
          g.font = "700 104px sans-serif";
          g.fillText(veh.bus.route, w * 0.845, h * 0.53);
        }, 900, 180, { rough: 0.38, emissive: 0xffe6c0, emI: 0.68, lit: true }),
        fleet: busBoard((g, w, h) => {
          g.fillStyle = "#f3e6c4";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#141414";
          g.font = "700 46px sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(veh.bus.fleetCode, w / 2, h / 2 + 1);
        }, 180, 72),
        sideL: busBoard((g, w, h) => busSideMark(g, w, h, false), 768, 192),
        sideR: busBoard((g, w, h) => busSideMark(g, w, h, true), 768, 192)
      };
    }
    const boards = bus.boards;
    function board(w, h, x, y, z, mat, yaw) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y - veh.bus.axle, z);
      mesh.rotation.y = yaw || 0;
      mesh.renderOrder = 4;
      r.ride.shell.add(mesh);
    }
    board(3.4, 0.3, -0.15, 0.72, 1.255, boards.sideR, 0);
    board(3.4, 0.3, -0.15, 0.72, -1.255, boards.sideL, Math.PI);
    board(1.76, 0.36, 4.83, 2.2, 0, boards.dest, Math.PI / 2);
    board(0.46, 0.14, 4.66, 3.55, 0, boards.fleet, Math.PI / 2);
    // Twin round headlamps + amber blinkers + heavy rubber bumpers + bus mirrors
    r.pairLamps(4.82, 0.9, 0.86, headMat, true, 0.18);
    r.piece(0.04, 0.08, 0.12, 4.81, 0.74, 1.06, markerMat, 3);
    r.piece(0.04, 0.08, 0.12, 4.81, 0.74, -1.06, markerMat, 3);
    r.put(0.14, 0.18, 2.44, 4.84, 0.56, 0, blackTrim);
    glowPair(r, -4.96, 0.92, 0.88, tailOff, 0.18, 0.26, true);
    r.piece(0.04, 0.08, 0.12, -4.96, 0.72, 0.92, markerMat, 3);
    r.piece(0.04, 0.08, 0.12, -4.96, 0.72, -0.92, markerMat, 3);
    r.put(0.12, 0.18, 2.44, -4.95, 0.56, 0, blackTrim);
    addTruckMirrors(r, 4.62, 1.54, 2.02, 1.2, 1.48);
    r.plates(4.93, -5.03, 0.48, bus.reg);
    addWheelArches(r, [3.05, -3.2], 1.24, 0.5);
    r.wheel(3.05, 1.22, 0.48, 0.24, false, true);
    r.wheel(3.05, -1.22, 0.48, 0.24, false, true);
    r.dual(-3.2, 1.08, 0.48, 0.2);
    r.dual(-3.2, -1.08, 0.48, 0.2);
    r.ride.cruise = veh.bus.cruise;
    r.ride.amp = veh.bus.amp;
    r.blob(2.5);
    r.finish();
    return r;
  }
  function busSideMark(g, w, h, noseRight) {
    g.fillStyle = "#c4161c";
    g.fillRect(0, 0, w, h);
    const routeX = noseRight ? w * 0.82 : w * 0.18;
    const markX = noseRight ? w * 0.46 : w * 0.54;
    const wing = noseRight ? -1 : 1;
    g.fillStyle = "#faf5ea";
    g.font = "700 66px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(veh.bus.route, routeX, h * 0.42);
    // Classic KMB winged crest
    g.fillStyle = "#f3e6c4";
    g.fillRect(markX - 104, h * 0.38 - 10, 208, 20);
    g.beginPath();
    g.arc(markX, h * 0.38, 48, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c4161c";
    g.beginPath();
    g.arc(markX, h * 0.38, 38, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fffaf2";
    g.font = "700 28px sans-serif";
    g.fillText(veh.bus.operator, markX, h * 0.4);
    g.fillStyle = "#faf5ea";
    g.font = "700 28px 'PingFang HK', 'Heiti TC', 'Microsoft JhengHei', sans-serif";
    g.fillText(veh.bus.slogan, markX + wing * 6, h * 0.8);
  }

  function bike() {
    // Black roadster of the 1980s streets. Upright bars, full mudguards, a sprung
    // saddle, a wire basket and a carton on the rack. The rider is a lane figure,
    // seated once the people exist. Heights are metres above the tyre contact.
    const Rw = veh.bike.wheelRadius;
    const r = rig(veh.bike.len, Rw);
    const p = r.put;
    const b = r.bar;
    const shell = r.ride.shell;
    const rear = -0.56, front = 0.56;
    const bb = [-0.02, 0.31, 0];
    const seat = [-0.16, 0.74, 0];
    const lug = [-0.1, 0.6, 0];
    const headTop = [0.32, 0.76, 0];
    const headBot = [0.44, 0.42, 0];
    const grip = [-0.02, 0.9];
    b(bb[0], bb[1], 0, seat[0], seat[1] - 0.02, 0, 0.014, blackTrim);
    b(headBot[0], headBot[1], 0, bb[0], bb[1], 0, 0.014, blackTrim);
    b(seat[0], seat[1] - 0.02, 0, headTop[0], headTop[1], 0, 0.013, blackTrim);
    b(headBot[0], headBot[1], 0, headTop[0], headTop[1], 0, 0.016, steel);
    [-1, 1].forEach(s => {
      const z = s * 0.028;
      b(bb[0], bb[1], z, rear, Rw, z * 0.35, 0.01, blackTrim);
      b(lug[0], lug[1], z, rear, Rw, z * 0.35, 0.009, blackTrim);
      b(headBot[0], headBot[1], z * 1.1, front, Rw, z * 0.45, 0.011, steel);
    });
    b(headTop[0], headTop[1], 0, 0.1, 0.98, 0, 0.012, steel);
    b(0.1, 0.98, -0.2, 0.1, 0.98, 0.2, 0.011, steel);
    [-1, 1].forEach(s => {
      b(0.1, 0.98, s * 0.18, grip[0], grip[1], s * 0.22, 0.01, steel);
      p(0.08, 0.016, 0.02, grip[0] - 0.02, grip[1], s * 0.22, rubber);
      p(0.04, 0.012, 0.012, grip[0] + 0.02, grip[1] - 0.03, s * 0.16, blackTrim);
    });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), chrome);
    bell.position.set(grip[0], grip[1] - Rw, -0.18);
    shell.add(bell);
    p(0.2, 0.03, 0.12, seat[0], seat[1], 0, blackTrim);
    [-0.035, 0.035].forEach(z => {
      b(seat[0] + 0.03, seat[1] - 0.015, z, seat[0] - 0.05, lug[1], z * 0.35, 0.006, chrome);
    });
    b(seat[0], seat[1] - 0.02, 0, lug[0], lug[1], 0, 0.011, steel);
    function guard(cx, cover) {
      const steps = 9;
      const span = Math.PI * cover;
      const start = -span / 2;
      const rad = Rw + 0.042;
      for (let i = 0; i < steps; i++) {
        const t = start + span * (i + 0.5) / steps;
        const seg = rad * span / steps + 0.012;
        p(seg, 0.008, 0.056, cx + Math.sin(t) * rad, Rw + Math.cos(t) * rad, 0, blackTrim, { z: -t });
      }
    }
    guard(rear, 1.12);
    guard(front, 1.02);
    p(0.012, 0.07, 0.048, rear - Rw - 0.02, 0.1, 0, blackTrim);
    const rackY = 0.56;
    [-1, 1].forEach(s => {
      b(rear - 0.18, rackY, s * 0.09, rear + 0.14, rackY, s * 0.09, 0.007, steel);
      b(rear, Rw + 0.02, s * 0.02, rear - 0.02, rackY, s * 0.09, 0.007, steel);
    });
    [-0.12, 0, 0.1].forEach(dx => b(rear + dx, rackY, -0.09, rear + dx, rackY, 0.09, 0.006, steel));
    p(0.3, 0.24, 0.26, rear - 0.02, rackY + 0.13, 0, crateMat);
    p(0.28, 0.012, 0.018, rear - 0.02, rackY + 0.25, 0, blackTrim);
    const bag = bodySkin("bike:rwb", (g, w, h) => {
      const bands = veh.bike.bagBands;
      for (let i = 0; i < 8; i++) {
        g.fillStyle = bands[i % bands.length];
        g.fillRect(0, (h * i) / 8, w, h / 8 + 1);
      }
    }, 0.78, [64, 64]);
    p(0.12, 0.1, 0.14, rear + 0.02, rackY + 0.07, 0.18, bag);
    const bx = front + 0.18, by = 0.58;
    function rim(y, rad) {
      b(bx - 0.15, y, -0.15, bx - 0.15, y, 0.15, rad, blackTrim);
      b(bx + 0.13, y, -0.15, bx + 0.13, y, 0.15, rad, blackTrim);
      b(bx - 0.15, y, -0.15, bx + 0.13, y, -0.15, rad, blackTrim);
      b(bx - 0.15, y, 0.15, bx + 0.13, y, 0.15, rad, blackTrim);
    }
    rim(by, 0.006);
    rim(by + 0.16, 0.006);
    [[-0.15, -0.15], [-0.15, 0.15], [0.13, -0.15], [0.13, 0.15]].forEach(c => {
      b(bx + c[0], by, c[1], bx + c[0], by + 0.16, c[1], 0.005, blackTrim);
    });
    b(bx - 0.02, by + 0.16, 0, headTop[0], headTop[1] - 0.02, 0, 0.006, blackTrim);
    p(0.16, 0.09, 0.13, bx - 0.02, by + 0.06, 0.02, vanWhite);
    p(0.09, 0.07, 0.09, bx + 0.03, by + 0.05, -0.05, canvasMat);
    p(0.34, 0.16, 0.012, bb[0] + 0.02, 0.3, 0.055, blackTrim);
    r.lamp(0.055, 0.048, front - 0.04, 0.5, 0, headMat, false);
    const tail = r.piece(0.03, 0.045, 0.06, rear - 0.2, 0.48, 0, tailOff, 3);
    r.ride.tails.push(tail);
    r.wheel(front, 0, Rw, 0.038, true, false);
    r.wheel(rear, 0, Rw, 0.038, true, false);
    r.ride.cruise = veh.bike.cruise;
    r.ride.amp = veh.bike.amp;
    r.ride.weave = veh.bike.weave;
    r.ride.lean = veh.bike.lean;
    r.ride.yaw = veh.bike.yaw;
    r.ride.free = true;
    r.ride.nose = front - 0.04;
    r.ride.tailSpan = (front - 0.04) - (rear - 0.2);
    r.finish();
    const crank = new THREE.Group();
    crank.position.set(bb[0], bb[1] - Rw, 0);
    shell.add(crank);
    crank.add(new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.007, 5, 14), steel));
    const pedals = [];
    [-1, 1].forEach(side => {
      const arm = new THREE.Group();
      arm.rotation.z = side > 0 ? 0 : Math.PI;
      crank.add(arm);
      const limb = new THREE.Mesh(box, steel);
      limb.scale.set(0.015, 0.15, 0.012);
      limb.position.y = 0.075;
      arm.add(limb);
      const pedal = new THREE.Group();
      pedal.position.set(0, 0.15, side * 0.05);
      arm.add(pedal);
      const pad = new THREE.Mesh(box, rubber);
      pad.scale.set(0.072, 0.015, 0.038);
      pedal.add(pad);
      pedals.push({ pedal: pedal, armZ: arm.rotation.z });
    });
    r.ride.crank = crank;
    r.ride.pedals = pedals;
    r.ride.cycle = { hx: -0.12, hy: 0.76 - Rw, hz: 0, bbX: bb[0], bbY: bb[1] - Rw, crank: 0.15, wheel: Rw, ang: 0.6 };
    return r;
  }
  // Left-hand traffic on Tung Tau Tsuen Road. Westbound is the lane against
  // the wall. Eastbound is the outer lane. Nothing drives the south edge.
  const fleet = trafficCfg.lanes;
  const carPaints = [carWhite, ivory, carBlue, carMaroon];
  const PLATES = trafficCfg.plates;
  let taxiN = 0, carN = 0, vanN = 0, lorryN = 0, plateN = 0;
  function nextPlate() { return PLATES[plateN++ % PLATES.length]; }
  function makeVehicle(type) {
    if (type === "minibus") { minibus.reg = nextPlate(); return minibus(); }
    if (type === "bus") { bus.reg = nextPlate(); return bus(); }
    if (type === "taxi") return sedan(taxiRed, { taxi: true, forHire: (taxiN++ % 2) === 0, reg: nextPlate() });
    if (type === "car") {
      const n = carN++;
      return sedan(carPaints[n % carPaints.length], { vinyl: n % 2 === 1, reg: nextPlate() });
    }
    if (type === "van") { van.reg = nextPlate(); return van(vanN++ % 2 ? vanWhite : vanCream); }
    const n = lorryN++;
    lorry.reg = nextPlate();
    return lorry(n % 2 ? lorryGreen : lorryBlue, n % 2 === 1);
  }
  const vehiclePool = Object.create(null);
  const VEHICLE_SHOW_DIST = trafficCfg.vehicleShowDist;
  const VEHICLE_HIDE_DIST = trafficCfg.vehicleHideDist;
  function releaseVehicle(root) {
    if (!root || root.userData._inVehiclePool) return;
    if (root.parent) root.parent.remove(root);
    root.visible = false;
    root.userData._inVehiclePool = true;
    const key = root.userData._vehicleType || "car";
    const bucket = vehiclePool[key] || (vehiclePool[key] = []);
    bucket.push(root);
  }
  function acquireVehicle(root) {
    if (!root || !root.userData._inVehiclePool) return;
    const key = root.userData._vehicleType || "car";
    const bucket = vehiclePool[key];
    if (bucket) {
      const idx = bucket.indexOf(root);
      if (idx >= 0) bucket.splice(idx, 1);
    }
    root.userData._inVehiclePool = false;
    if (!root.parent) roads.add(root);
    root.visible = true;
  }
  traffic.pool = vehiclePool;
  traffic.releaseVehicle = releaseVehicle;
  traffic.acquireVehicle = acquireVehicle;
  function park(made, z, x, dir, lane, free, type) {
    const root = made.root;
    const ride = made.ride;
    root.position.set(x, 0.085, z);
    root.rotation.y = dir > 0 ? 0 : Math.PI;
    root.userData.live = 1;
    root.userData.ride = ride;
    root.userData._vehicleType = type || (free ? "bike" : "car");
    root.userData._inVehiclePool = false;
    root.traverse(obj => { obj.castShadow = false; });
    roads.add(root);
    traffic.push(root);
    ride.x = x;
    ride.z0 = z;
    ride.dir = dir;
    ride.x0 = x0 + 4;
    ride.x1 = x1 - 4;
    ride.speed = ride.cruise;
    ride.phase = Math.random() * Math.PI * 2;
    ride.mood = 1;
    ride.moodT = 1.2 + Math.random() * 4;
    ride.gap = 40;
    ride.aheadLen = ride.len;
    ride.free = !!free;
    if (lane) lane.push(root);
  }
  traffic.lanes = [];
  fleet.forEach((lane, li) => {
    const group = [];
    traffic.lanes.push(group);
    const step = (x1 - x0 - 30) / lane.row.length;
    lane.row.forEach((type, i) => {
      park(makeVehicle(type), lane.z, x0 + 16 + i * step + (li % 2) * 7, lane.dir, group, false, type);
    });
    park(bike(), lane.bikeZ, x0 + 16 + step * 0.48 + li * 4, lane.dir, null, true, "bike");
  });
  traffic.fadeSolid = fadeSolid;
  traffic.beams = new Array(ROAD_BEAMS);
  traffic.step = function (now, dt, lit) {
    const lampsOn = Math.max(__bus.darkness, __bus.wxNow.rain * 0.85, __bus.wxNow.market * 0.45);
    // Bright enough to read as a lamp. Much hotter than this blooms into a white disk in the wet mirror.
    traffic.head.emissiveIntensity = 0.3 + lampsOn * 3.6 + __bus.wxNow.rain * 0.15;
    traffic.tailOff.emissiveIntensity = 0.08 + lampsOn * 2.4;
    traffic.tailOn.emissiveIntensity = 1.4 + lampsOn * 4.2;
    if (traffic.marker) traffic.marker.emissiveIntensity = 0.25 + lampsOn * 2.6;
    traffic.bulb.emissiveIntensity = lit * (0.7 + Math.sin(now * 2.1) * 0.06);
    const span = (x1 - x0 - 8);
    for (let L = 0; L < traffic.lanes.length; L++) {
      const lane = traffic.lanes[L];
      for (let i = 1; i < lane.length; i++) {
        const cur = lane[i];
        const curRide = cur.userData.ride;
        const curPos = curRide.x * curRide.dir;
        let j = i - 1;
        while (j >= 0 && lane[j].userData.ride.x * curRide.dir > curPos) {
          lane[j + 1] = lane[j];
          j--;
        }
        if (j + 1 !== i) lane[j + 1] = cur;
      }
      for (let i = 0; i < lane.length; i++) {
        const a = lane[i].userData.ride;
        const b = lane[(i + 1) % lane.length].userData.ride;
        let gap = (b.x - a.x) * a.dir;
        if (gap <= 0.05) gap += span;
        a.gap = gap;
        a.aheadLen = b.len;
        a.aheadSpeed = b.speed;
        a.laneRef = lane;
      }
    }
    for (let i = 0; i < traffic.length; i++) {
      const root = traffic[i];
      const ride = root.userData.ride;
      ride.moodT -= dt;
      if (ride.moodT <= 0) {
        ride.mood = ride.free ? 0.82 + Math.random() * 0.34 : (Math.random() < 0.45 ? 0.6 + Math.random() * 0.22 : 1);
        ride.moodT = ride.free ? 1.1 + Math.random() * 2.4 : 2.8 + Math.random() * 5.5;
      }
      let target = ride.cruise * ride.mood;
      if (__bus.wxNow.rain > 0) target *= 1 - __bus.wxNow.rain * 0.14;
      let bumperGap = 99;
      if (!ride.free) {
        const halfSum = (ride.len + ride.aheadLen) * 0.5;
        bumperGap = ride.gap - halfSum;
        const safeBuf = 6.2;
        if (bumperGap <= 1.2) {
          target = 0;
        } else if (bumperGap < safeBuf * 1.45) {
          const frac = Math.max(0, (bumperGap - 1.2) / (safeBuf * 1.35));
          const pace = (ride.aheadSpeed != null ? ride.aheadSpeed : ride.cruise * 0.5) * Math.min(1, frac * 1.35);
          target = Math.min(target, Math.min(ride.cruise * frac, pace + (bumperGap - 1.2) * 0.35));
        } else if (bumperGap > safeBuf * 2.5 && ride.mood > 0.92) {
          target = Math.min(ride.cruise * 1.12, target * 1.08);
        }
      }
      const prev = ride.speed;
      const rate = target < ride.speed ? (bumperGap < 3.0 ? 7.5 : 3.2) : 1.7;
      ride.speed += (target - ride.speed) * Math.min(1, dt * rate);
      if (ride.speed < 0.02 && target <= 0.02) ride.speed = 0;
      let travel = ride.speed * dt;
      // Hard bumper-gap clamp so fast taxis never clip into a stopped vehicle's rear bumper.
      if (!ride.free) {
        const maxStep = Math.max(0, bumperGap - 1.1);
        if (travel > maxStep) {
          travel = maxStep;
          ride.speed = dt > 1e-4 ? travel / dt : 0;
        }
      }
      const raw = dt > 1e-4 ? (ride.speed - prev) / dt : 0;
      ride.accel = ride.accel * 0.62 + raw * 0.38;
      const nextX = ride.x + ride.dir * travel;
      if (nextX > ride.x1 || nextX < ride.x0) {
        const wrapX = nextX > ride.x1 ? ride.x0 : ride.x1;
        let entryClear = true;
        const lane = ride.laneRef;
        if (lane) {
          for (let j = 0; j < lane.length; j++) {
            const other = lane[j].userData.ride;
            if (other === ride) continue;
            if (Math.abs(other.x - wrapX) < (ride.len + other.len) * 0.5 + 4.5) { entryClear = false; break; }
          }
        }
        if (entryClear) ride.x = wrapX;
        else { ride.x = nextX > ride.x1 ? ride.x1 : ride.x0; ride.speed = 0; travel = 0; }
      } else {
        ride.x = nextX;
      }
      root.position.x = ride.x;
      const weave = Math.sin(now * ride.weave + ride.phase) * ride.amp;
      root.position.z = ride.z0 + weave;
      if (__bus.walkMode) {
        const vDist = Math.hypot(root.position.x - camera.position.x, root.position.z - camera.position.z);
        const pooled = !!root.userData._inVehiclePool;
        if (!pooled && vDist > VEHICLE_HIDE_DIST) {
          releaseVehicle(root);
          continue;
        }
        if (pooled) {
          if (vDist > VEHICLE_SHOW_DIST) continue;
          acquireVehicle(root);
        }
      } else if (root.userData._inVehiclePool) {
        acquireVehicle(root);
      }
      const showPerson = !__bus.walkMode || !__bus.npcAway(root.position.x, root.position.z) || __bus.figureRemember(ride, root.position.x, root.position.y + 1.1, root.position.z);
      // Keep outdoor cyclists always visible alongside their bicycle so riderless ghost bikes never appear.
      if (ride.rider) ride.rider.visible = true;
      for (let h = 0; h < ride.riders.length; h++) ride.riders[h].visible = showPerson;
      const shell = ride.shell;
      shell.position.y = ride.axle + Math.sin(now * (7.4 + ride.speed * 0.4) + ride.phase) * (0.006 + Math.min(0.012, ride.speed * 0.0009));
      shell.rotation.z = Math.max(-0.02, Math.min(0.014, ride.accel * 0.0034));
      shell.rotation.x = weave * ride.lean;
      shell.rotation.y = Math.sin(now * 0.5 + ride.phase) * ride.yaw;
      const spin = travel;
      for (let w = 0; w < ride.wheels.length; w++) {
        const wheel = ride.wheels[w];
        wheel.rotation.z -= spin / wheel.userData.radius;
      }
      if (ride.pedal) ride.pedal(spin);
      for (let h = 0; h < ride.riders.length; h++) {
        const head = ride.riders[h];
        head.position.y = head.userData.y0 + Math.sin(now * 2.4 + h + ride.phase) * 0.012;
      }
      if (ride.tails.length && ride.tails[0].material !== (ride.accel < -0.65 ? traffic.tailOn : traffic.tailOff)) {
        const mat = ride.accel < -0.65 ? traffic.tailOn : traffic.tailOff;
        for (let t = 0; t < ride.tails.length; t++) ride.tails[t].material = mat;
      }
      if (ride.signMesh) {
        ride.hireT -= dt;
        const u = (ride.x - ride.x0) / (ride.x1 - ride.x0);
        if (ride.hireT <= 0 && (u < 0.07 || u > 0.93)) {
          ride.forHire = !ride.forHire;
          ride.hireT = 16 + Math.random() * 18;
          ride.signMesh.material = ride.forHire ? traffic.signOn : traffic.signOff;
          if (ride.signFaces) {
            const face = ride.forHire ? ride.signFaceOn : ride.signFaceOff;
            for (let s = 0; s < ride.signFaces.length; s++) ride.signFaces[s].material = face;
          }
          if (ride.fare) ride.fare.visible = !ride.forHire;
        }
      }
    }
    // Update road headlight & taillight pools AFTER vehicle positions advance (zero 1-frame lag),
    // including dimmed bike headlamps and bumper-matched tail spans.
    if (!traffic.rank) traffic.rank = [];
    traffic.rank.length = 0;
    for (let i = 0; i < traffic.length; i++) {
      if (!traffic[i].userData._inVehiclePool) traffic.rank.push(traffic[i]);
    }
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    traffic.rank.sort((a, b) => {
      const ap = a.position, bp = b.position;
      const da = (ap.x - cx) * (ap.x - cx) + (ap.y - cy) * (ap.y - cy) + (ap.z - cz) * (ap.z - cz);
      const db = (bp.x - cx) * (bp.x - cx) + (bp.y - cy) * (bp.y - cy) + (bp.z - cz) * (bp.z - cz);
      return da - db;
    });
    for (let i = 0; i < traffic.beams.length; i++) {
      const root = lampsOn >= 0.06 ? (traffic.rank[i] || null) : null;
      const beamPos = roadCast.beamPos.value[i];
      const beamDir = roadCast.beamDir.value[i];
      if (!root) {
        beamPos.set(0, -1, 0);
        continue;
      }
      const ride = root.userData.ride;
      const nose = ride.nose != null ? ride.nose : Math.min(5.0, ride.len * 0.46);
      const tailSpan = ride.tailSpan != null ? ride.tailSpan : (nose * 2);
      const braking = ride.accel < -0.65;
      beamPos.set(root.position.x + ride.dir * nose, braking ? 1.65 : 0.8, root.position.z);
      beamDir.set(ride.dir, tailSpan, ride.free ? 0.38 : 1);
    }
  };
})();
      },
      // Stage 1
      () => {
bakeFleet();
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  bakeFleet(...args) {
    if (!this._initialized) this.init();
    return this._api.bakeFleet(...args);
  }
  stepTraffic(now, dt, lit) {
    if (!this._initialized) this.init();
    const fleet = this.traffic;
    if (fleet && typeof fleet.step === "function") {
      return fleet.step(now, dt, lit);
    }
  }

}
