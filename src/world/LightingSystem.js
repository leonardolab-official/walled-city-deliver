// Scene lights, section/floor clipping planes, wet/tile/stain material shaders, planar reflections, and spatial punctual bodyLights.

import { SITE_W, SITE_D, ROOF_H, SHEAR, SHEAR_K } from "../config/CityConstants.js";
export class LightingSystem {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerWorld("lighting", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const handset = this.context.device.handset;
    const tier = this.context.device.tier;
    const pace = this.context.pace;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    const controls = this.context.renderEngine.controls;
    const drs = this.context.drs.state;
    const uTexLod = this.context.shaderPatcher.uTexLod;
    const lodBiasExpr = (uv) => this.context.shaderPatcher.lodBiasExpr(uv);
    let sun, fill, flashLamp, sectionPlane, floorPlane, clips, uWet, uWetCol;
    let uWetTime, uWetNight, uRoadNight, uStreetOn, uBeamGain, uWetRes, uWetReflOn, uFxGrade;
    let uFxWalk, uFxVP, uWallMask, texGradeWalk, wetReflect, uWetRefl, mirrorBlank, uWetMatrix;
    let uRoofReflOn, uRoofPlane, uRoofMatrix, roofReflect, uRoofRefl, WET_DECL, WET_VERT, WET_GLINT;
    let ROOF_SKY, ROOF_GRIME, ROOF_GLINT, DRIP_DECL, DRIP_CHUNK, DRIP_SHEEN, DRIP_VERT, WALL_FLOW_CHUNK;
    let WALL_FLOW_SHEEN, PANE_DECL, wetReflCam, wetReflNormal, wetReflPos, wetReflView, wetReflLook, wetReflTarget;
    let wetReflUp, wetReflCamPos, wetReflRot, wetReflPlane, wetReflClip, wetReflQ, wetReflBuf, BODY_LIGHT_N;
    let bodyLight, BODY_LIGHT_DECL, BODY_LIGHT_VERT, BODY_LIGHT_SOFT, BODY_LIGHT_FORM, BODY_LIGHT_FIGURE, QUIET_LIGHTS, STREET_UNIFORMS;
    let VEHICLE_FLOW_DECL;


function bindFx(shader) {
  shader.uniforms.uFxGrade = uFxGrade;
  shader.uniforms.uFxWalk = uFxWalk;
  shader.uniforms.uFxVP = uFxVP;
  shader.uniforms.uWallMask = uWallMask;
}

function applyTexGrade(walk) {
  uTexLod.value = walk ? 0 : 1;
  if (texGradeWalk === walk) return;
  texGradeWalk = walk;
  const seen = new Set();
  let rebound = false;
  function touch(tex) {
    if (!tex || !tex.isTexture || seen.has(tex) || tex.isCubeTexture) return;
    seen.add(tex);
    if (!tex.userData) tex.userData = {};
    if (tex.userData.anisoFull == null) tex.userData.anisoFull = tex.anisotropy || 0;
    const full = tex.userData.anisoFull;
    const next = full <= 1 ? full : (walk ? full : Math.max(1, full * 0.5));
    if (tex.anisotropy === next) return;
    tex.anisotropy = next;
    if (tex.userData.srcReleased) {
      __bus.applyAniso(tex);
      rebound = true;
    } else tex.needsUpdate = true;
  }
  function touchMat(mat) {
    if (!mat) return;
    touch(mat.map);
    touch(mat.normalMap);
    touch(mat.roughnessMap);
    touch(mat.metalnessMap);
    touch(mat.aoMap);
    touch(mat.emissiveMap);
    touch(mat.alphaMap);
    touch(mat.lightMap);
    touch(mat.bumpMap);
    touch(mat.specularMap);
  }
  function touchList(list) {
    for (let i = 0; i < list.length; i++) touchMat(list[i]);
  }
  scene.traverse(function (obj) {
    const mats = obj.material;
    if (!mats) return;
    if (Array.isArray(mats)) touchList(mats);
    else touchMat(mats);
  });
  Object.keys(__bus.shopCache).forEach(function (k) {
    const v = __bus.shopCache[k];
    if (!v) return;
    if (v.isTexture) touch(v);
    if (v.isMaterial) touchMat(v);
    if (v.mat && v.mat.isMaterial) touchMat(v.mat);
  });
  if (rebound) {
    const gl = renderer.getContext();
    const slot = gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    renderer.state.activeTexture(slot);
    renderer.state.bindTexture(gl.TEXTURE_2D, null);
  }
}

function syncFxGrade() {
  const walk = __bus.walkMode ? 1 : 0;
  uFxWalk.value = walk;
  // Drop second wet-shader octaves & multi-tap reflection blur when frame times rise or DRS scales down.
  const heavy = (pace.tier === 0)
    || (drs.scale <= 0.55)
    || (drs.avg > 0.022)
    || (pace.tier <= 1 && drs.scale <= 0.625);
  uFxGrade.value = (walk && !heavy) ? 1 : 0.5;
  uFxVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  if (!__bus.walkGlide || (typeof __bus.streetPropsLive === "function" && __bus.streetPropsLive())) applyTexGrade(walk);
}

function fxGateGlsl(worldExpr) {
  return [
    "float fxSeen = step(0.5, uFxWalk);",
    "if (fxSeen > 0.5) {",
    "  vec4 fxClip = uFxVP * vec4(" + worldExpr + ", 1.0);",
    "  float fxW = fxClip.w;",
    "  if (fxW <= 0.0 || abs(fxClip.x) > fxW || abs(fxClip.y) > fxW || abs(fxClip.z) > fxW) fxSeen = 0.0;",
    "}",
    "float fxSpec = fxSeen * uFxGrade;"
  ].join("\n");
}

function holdMirrorSamplers() {
  holdMirrorSamplers.wet = uWetRefl.value;
  holdMirrorSamplers.roof = uRoofRefl.value;
  uWetRefl.value = mirrorBlank;
  uRoofRefl.value = mirrorBlank;
}

function releaseMirrorSamplers() {
  uWetRefl.value = holdMirrorSamplers.wet;
  uRoofRefl.value = holdMirrorSamplers.roof;
}

// Same dissolve as the ground sheet: solid through 8 m past the lot, gone
// by 52 m. Wet pavement and the rain share it, so neither runs on past the
// blurred edge into the empty sky.
// The fort wall is not the site rectangle. The northeast wedge and the south
// chamfers are open ground, and the carriageway is north of z = 0.
function wallOutsideGlsl(xz) {
  const w = SITE_W.toFixed(1);
  const d = SITE_D.toFixed(1);
  return [
    "vec2 wallP = " + xz + ";",
    "vec2 wallUv = clamp(wallP / vec2(" + w + ", " + d + "), 0.0, 1.0);",
    "float wallInB = step(0.0, wallP.x) * step(wallP.x, " + w + ") * step(0.0, wallP.y) * step(wallP.y, " + d + ");",
    "float wallOut = mix(1.0, step(0.5, texture2D(uWallMask, vec2(wallUv.x, 1.0 - wallUv.y)).r), wallInB);"
  ].join("\n");
}

function lotKeepGlsl(gw) {
  const k = SHEAR_K.toFixed(6);
  const w = SITE_W.toFixed(1);
  const d = SITE_D.toFixed(1);
  return [
    "vec2 lotGw = " + gw + ";",
    "float lotXEdge = " + k + " * lotGw.y;",
    "float lotOutX = max(max(lotXEdge - lotGw.x, lotGw.x - (lotXEdge + " + w + ")), 0.0);",
    "float lotOutZ = max(max(-lotGw.y, lotGw.y - " + d + "), 0.0);",
    "float lotOutside = length(vec2(lotOutX, lotOutZ));",
    "float lotWobble = sin(lotGw.x * 0.085) * 2.4 + sin(lotGw.y * 0.07 + lotGw.x * 0.04) * 1.8;",
    "float lotEdge = smoothstep(8.0, 52.0, lotOutside + lotWobble);",
    "lotEdge = lotEdge * lotEdge * (3.0 - 2.0 * lotEdge);",
    "float lotKeep = 1.0 - lotEdge;"
  ].join("\n");
}

// Runs before the lights, in linear space. Puddles darken and polish the
// surface. The rings tilt the normal so a lamp catches a moving crest.
function wetSurfaceChunk(xzVarying, scale) {
  const k = scale == null ? 1 : scale;
  const puddle = (0.42 * k).toFixed(3);
  const grain = (4.0 * k).toFixed(3);
  const ring = (2.6 * k).toFixed(3);
  const ring2 = (4.3 * k).toFixed(3);
  return [
    "wetPud = 0.0; wetRip = 0.0; wetRp = vec2(0.0);",
    "float wetK = clamp(uWet, 0.0, 1.0);",
    "float faceUp = smoothstep(0.45, 0.85, vWetN.y);",
    "float wetMask = wetK * faceUp;",
    "vec2 gw = " + xzVarying + ";",
    lotKeepGlsl("gw"),
    fxGateGlsl("vWetWorld"),
    // View mode drops the alley mirror. The roads and the ground outside the
    // wall keep it. Walk and cat still follow the frame.
    wallOutsideGlsl("gw"),
    "if (uFxWalk < 0.5) {",
    "  fxSeen = max(fxSeen, wallOut);",
    "  fxSpec = max(fxSpec, wallOut * uFxGrade);",
    "}",
    "wetK *= lotKeep;",
    "wetMask *= lotKeep;",
    "if (wetK > 0.001) {",
    "  if (wetMask > 0.001 && fxSeen > 0.5) {",
    "    float pn = wetFbm(gw * " + puddle + " + vec2(3.1, 7.7));",
    "    wetPud = smoothstep(0.36, 0.58, pn + 0.1 * wetNoise(gw * " + grain + "));",
    "    diffuseColor.rgb *= mix(1.0, mix(0.46, 0.2, wetPud), wetMask);",
    "    float puddleRough = mix(0.06, 0.26, clamp(uWetNight, 0.0, 1.0));",
    "    roughnessFactor = mix(roughnessFactor, mix(0.32, puddleRough, wetPud), wetMask);",
    "    metalnessFactor = mix(metalnessFactor, mix(metalnessFactor, 0.08, wetPud), wetMask);",
    "    float ripMax = uFxWalk > 0.5 ? 42.0 : 85.0;",
    "    float ripDist = length(vWetV);",
    "    if (ripDist < ripMax) {",
    "      float ripFade = 1.0 - smoothstep(ripMax * 0.65, ripMax, ripDist);",
    "      vec2 rp = wetRipple(gw * " + ring + ", uWetTime);",
    "      if (uFxGrade > 0.75 && ripDist < ripMax * 0.65) rp += 0.7 * wetRipple(gw * " + ring2 + " + vec2(7.3, 2.1), uWetTime * 1.17);",
    "      rp *= ripFade;",
    "      wetRp = rp;",
    "      wetRip = clamp(length(rp) * 1.8, 0.0, 1.0);",
    "      float amp = (0.028 + wetPud * 0.2) * wetMask;",
    "      normal = normalize(normal + mat3(viewMatrix) * vec3(-rp.x * amp, 0.0, -rp.y * amp));",
    "    }",
    "  } else {",
    "    diffuseColor.rgb *= mix(1.0, 0.62, wetK);",
    "    roughnessFactor = mix(roughnessFactor, 0.38, wetK);",
    "  }",
    "}",
    // The sheet's roughness and metal are already the wet ones. Put the dry
    // surface back once the floor has left the city, or the fade stays glossy.
    "roughnessFactor = mix(1.0, roughnessFactor, lotKeep);",
    "metalnessFactor *= lotKeep;",
    ""
  ].join("\n");
}

// Alley pours are their own maps, laid on top of the outer ground. Without this
// they stay dry while the earth around them puddles.
function attachWetFloor(mat) {
  if (!mat || mat.userData.wetFloor) return;
  mat.userData.wetFloor = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|wetFloor";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uWet = uWet;
    shader.uniforms.uWetCol = uWetCol;
    shader.uniforms.uWetTime = uWetTime;
    shader.uniforms.uWetNight = uWetNight;
    shader.uniforms.uWetRefl = uWetRefl;
    shader.uniforms.uWetRes = uWetRes;
    shader.uniforms.uWetReflOn = uWetReflOn;
    shader.uniforms.uWetMatrix = uWetMatrix;
    bindFx(shader);
    if (shader.vertexShader.indexOf("vWetWorld") < 0) {
      shader.vertexShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        "#ifdef USE_INSTANCING\n  vec4 wetWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#else\n  vec4 wetWorld = modelMatrix * vec4(transformed, 1.0);\n#endif\nvWetWorld = wetWorld.xyz;\nvWetN = normalize(mat3(modelMatrix) * objectNormal);\nvWetV = cameraPosition - wetWorld.xyz;\n#include <project_vertex>"
      );
    }
    if (shader.fragmentShader.indexOf("uniform float uWet") < 0) {
      let frag = WET_DECL + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + wetSurfaceChunk("vWetWorld.xz"));
      frag = frag.replace(
        "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;",
        [
          "float nightSheen = clamp(uWetNight, 0.0, 1.0);",
          "reflectedLight.directSpecular *= mix(1.0, 0.0, nightSheen);",
          "reflectedLight.indirectSpecular *= mix(1.0, 0.22, nightSheen);",
          "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;"
        ].join("\n")
      );
      shader.fragmentShader = frag.replace("#include <fog_fragment>", WET_GLINT + "\n#include <fog_fragment>");
    }
  };
}

function dripLayer(scale, shift, gate) {
  return [
    "{",
    "float col = floor(ax * " + scale + " + " + shift + ");",
    "float h = wetHash(vec2(col, " + shift + "));",
    "float u = fract(ax * " + scale + " + " + shift + ");",
    "float center = 0.28 + h * 0.44;",
    "float width = 0.055 + h * 0.04;",
    "float sway = (wetNoise(vec2(col * 0.73, yy * 0.85 + " + shift + ")) - 0.5) * 0.05;",
    "float line = smoothstep(width, width * 0.28, abs(u - center - sway));",
    "line *= step(" + gate + ", h);",
    "float speed = 0.7 + h * 1.1;",
    "float travel = fract(uWetTime * speed * 0.55 + yy * 1.7 + h * 11.0);",
    "float bead = smoothstep(0.06, 0.0, travel);",
    "float tail = smoothstep(0.38, 0.06, travel);",
    "run = max(run, line * (0.28 + tail * 0.35 + bead * 0.7));",
    "}"
  ].join("\n");
}

function dripSurfaceChunk() {
  return [
    "wetPud = 0.0;",
    "float wetK = clamp(uWet, 0.0, 1.0);",
    "float wallFace = 1.0 - smoothstep(0.22, 0.58, abs(vWetN.y));",
    fxGateGlsl("vWetWorld"),
    "if (wetK > 0.001 && wallFace > 0.001) {",
    "  vec3 wn = normalize(vWetN);",
    "  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), wn));",
    "  float ax = dot(vWetWorld, side);",
    "  float yy = vWetWorld.y;",
    "  float run = 0.0;",
    "  if (fxSeen > 0.5) {",
    dripLayer("4.5", "1.3", "0.48"),
    "    if (uFxGrade > 0.75) {",
    dripLayer("8.5", "6.2", "0.7"),
    "    }",
    "  }",
    "  run *= wallFace * wetK;",
    "  wetPud = run;",
    "  diffuseColor.rgb *= mix(1.0, 0.58, wetK * wallFace);",
    "  diffuseColor.rgb *= mix(1.0, 0.72, run);",
    "  roughnessFactor = mix(roughnessFactor, 0.3, wetK * wallFace);",
    "  roughnessFactor = mix(roughnessFactor, 0.12, run);",
    "  metalnessFactor = mix(metalnessFactor, 0.08, wetK * wallFace * 0.55);",
    "  float wob = wetNoise(vec2(ax * 9.0, yy * 2.4)) - 0.5;",
    "  normal = normalize(normal + mat3(viewMatrix) * (side * wob * run * 0.22 + vec3(0.0, -0.25, 0.0) * run));",
    "}",
    ""
  ].join("\n");
}

function attachWetWall(mat) {
  if (!mat || mat.userData.wetWall || mat.userData.wetFloor) return;
  mat.userData.wetWall = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|wetWall";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uWet = uWet;
    shader.uniforms.uWetCol = uWetCol;
    shader.uniforms.uWetTime = uWetTime;
    shader.uniforms.uWetNight = uWetNight;
    bindFx(shader);
    if (shader.vertexShader.indexOf("vWetWorld") < 0) {
      shader.vertexShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        DRIP_VERT + "\n#include <project_vertex>"
      );
    }
    if (shader.fragmentShader.indexOf("uniform float uWet") < 0) {
      shader.fragmentShader = DRIP_DECL + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + DRIP_CHUNK)
        .replace("#include <fog_fragment>", DRIP_SHEEN + "\n#include <fog_fragment>");
    }
  };
}

// Rain on a concrete wall. A thread is about a centimetre across and keeps
// running for a storey, with a short bright head. Pipes and signs keep the bead.
function flowLayer(scale, shift, gate, width, speed) {
  return [
    "{",
    "float col = floor(ax * " + scale + " + " + shift + ");",
    "float h = wetHash(vec2(col, " + shift + "));",
    "float u = fract(ax * " + scale + " + " + shift + ");",
    "float center = 0.18 + h * 0.64;",
    "float sway = (wetNoise(vec2(col * 0.37, yy * 0.55)) - 0.5) * 0.04;",
    "float line = smoothstep(" + width + ", " + width + " * 0.35, abs(u - center - sway));",
    "line *= step(" + gate + ", h);",
    "float phase = fract(uWetTime * " + speed + " + yy * 0.42 + h * 9.0);",
    "float head = smoothstep(0.04, 0.0, phase);",
    "float tail = smoothstep(0.5, 0.02, phase);",
    "flow = max(flow, line * (0.42 + tail * 0.28 + head * 0.45));",
    "}"
  ].join("\n");
}

function wallFlowChunk() {
  return [
    "wetPud = 0.0;",
    "float wetK = clamp(uWet, 0.0, 1.0);",
    "float wallFace = 1.0 - smoothstep(0.25, 0.7, abs(vWetN.y));",
    fxGateGlsl("vWetWorld"),
    "if (wetK > 0.001 && wallFace > 0.001) {",
    "  vec3 wn = normalize(vWetN);",
    "  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), wn));",
    "  float ax = dot(vWetWorld, side);",
    "  float yy = vWetWorld.y;",
    "  float flow = 0.0;",
    "  if (fxSeen > 0.5) {",
    flowLayer("6.5", "0.4", "0.74", "0.085", "0.48"),
    "    if (uFxGrade > 0.75) {",
    flowLayer("14.0", "3.1", "0.88", "0.055", "0.85"),
    "    }",
    "  }",
    "  flow = clamp(flow, 0.0, 1.0) * wallFace * wetK;",
    "  wetPud = flow;",
    "  diffuseColor.rgb *= mix(1.0, 0.62, wetK * wallFace);",
    "  diffuseColor.rgb *= mix(1.0, 0.72, flow);",
    "  roughnessFactor = mix(roughnessFactor, 0.45, wetK * wallFace);",
    "  roughnessFactor = mix(roughnessFactor, 0.22, flow);",
    "  metalnessFactor = mix(metalnessFactor, 0.04, flow);",
    "  float wob = wetNoise(vec2(ax * 6.0, yy * 1.4 + uWetTime * 0.35)) - 0.5;",
    "  normal = normalize(normal + mat3(viewMatrix) * (side * wob * flow * 0.12 + vec3(0.0, -0.12, 0.0) * flow));",
    "} else if (wetK > 0.001) {",
    "  diffuseColor.rgb *= mix(1.0, 0.62, wetK);",
    "  roughnessFactor = mix(roughnessFactor, 0.42, wetK);",
    "}",
    ""
  ].join("\n");
}

function attachWallFlow(mat) {
  if (!mat || mat.userData.wetWall || mat.userData.wetFloor || mat.userData.wetRoof) return;
  mat.userData.wetWall = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|wallFlow";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uWet = uWet;
    shader.uniforms.uWetCol = uWetCol;
    shader.uniforms.uWetTime = uWetTime;
    shader.uniforms.uWetNight = uWetNight;
    bindFx(shader);
    if (shader.vertexShader.indexOf("vWetWorld") < 0) {
      shader.vertexShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        DRIP_VERT + "\n#include <project_vertex>"
      );
    }
    if (shader.fragmentShader.indexOf("uniform float uWet") < 0) {
      shader.fragmentShader = DRIP_DECL + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + WALL_FLOW_CHUNK)
        .replace("#include <fog_fragment>", WALL_FLOW_SHEEN + "\n#include <fog_fragment>");
    }
  };
}

// A soaked surface with no extra threads. Glass and small boxes already
// carry their own drops, or they are too small for a running bead.
// A cage's metal sheet is a roof, so it takes puddles instead of this film.
function attachWetFilm(mat) {
  if (!mat || mat.userData.wetFilm || mat.userData.wetWall || mat.userData.wetFloor || mat.userData.wetRoof || mat.userData.paneRain) return;
  mat.userData.wetFilm = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|wetFilm";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uWet = uWet;
    shader.uniforms.uWetCol = uWetCol;
    shader.uniforms.uWetNight = uWetNight;
    if (shader.vertexShader.indexOf("vWetWorld") < 0) {
      shader.vertexShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        DRIP_VERT + "\n#include <project_vertex>"
      );
    }
    if (shader.fragmentShader.indexOf("uniform float uWet") < 0) {
      shader.fragmentShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\nuniform float uWet;\nuniform vec3 uWetCol;\nuniform float uWetNight;\n" + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nfloat wetK = clamp(uWet, 0.0, 1.0);\nfloat wetNight = clamp(uWetNight, 0.0, 1.0);\nif (wetNight > 0.001) {\n  diffuseColor.rgb *= mix(1.0, 0.62, wetNight);\n  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.82, 0.86, 0.94), wetNight * 0.4);\n}\nif (wetK > 0.001) {\n  diffuseColor.rgb *= mix(1.0, 0.74, wetK);\n  roughnessFactor = mix(roughnessFactor, 0.16, wetK);\n  metalnessFactor = mix(metalnessFactor, max(metalnessFactor, 0.12), wetK);\n}\n")
        .replace("#include <fog_fragment>", "if (wetK > 0.02) {\n  vec3 fN = normalize(vWetN);\n  vec3 fV = normalize(vWetV);\n  float fres = pow(1.0 - clamp(dot(fN, fV), 0.0, 1.0), 2.1);\n  vec3 film = mix(vec3(0.7, 0.78, 0.84), pow(max(uWetCol, vec3(0.001)), vec3(0.5)), 0.4);\n  film = mix(film, film * vec3(0.58, 0.66, 0.74), clamp(uWetNight, 0.0, 1.0));\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, film, fres * wetK * 0.4);\n}\n#include <fog_fragment>");
    }
  };
}

// Zinc and rust sheets on the cages. Same puddles, ripples and storey mirror
// as a tar roof. The sheet keeps its own mill pattern, so the tar grime stays
// off. The boxes are instanced, and a vertical lip on the same material only
// darkens: the puddle runs on faces that point up.
function attachWetRoof(mat) {
  if (!mat || mat.userData.wetRoof || mat.userData.wetFloor || mat.userData.wetWall) return;
  mat.userData.wetRoof = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|wetRoof";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    const su = __bus.sky.material.uniforms;
    shader.uniforms.uWet = uWet;
    shader.uniforms.uWetCol = uWetCol;
    shader.uniforms.uWetTime = uWetTime;
    shader.uniforms.uWetNight = uWetNight;
    shader.uniforms.uWetRefl = uWetRefl;
    shader.uniforms.uWetRes = uWetRes;
    shader.uniforms.uWetReflOn = uWetReflOn;
    shader.uniforms.uWetMatrix = uWetMatrix;
    shader.uniforms.uRoofRefl = uRoofRefl;
    shader.uniforms.uRoofMatrix = uRoofMatrix;
    shader.uniforms.uRoofReflOn = uRoofReflOn;
    shader.uniforms.uRoofPlane = uRoofPlane;
    shader.uniforms.uClock = su.uClock;
    shader.uniforms.uDark = su.uDark;
    shader.uniforms.uBowl = su.uBowl;
    shader.uniforms.uHaze = su.uHaze;
    shader.uniforms.uRain = su.uRain;
    shader.uniforms.uMarket = su.uMarket;
    shader.uniforms.uSunDir = su.uSunDir;
    bindFx(shader);
    if (shader.vertexShader.indexOf("vWetWorld") < 0) {
      shader.vertexShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        DRIP_VERT + "\n#include <project_vertex>"
      );
    }
    if (shader.fragmentShader.indexOf("uniform float uWet") < 0) {
      let frag = WET_DECL + ROOF_SKY + "\n" + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + wetSurfaceChunk("vWetWorld.xz"));
      frag = frag.replace(
        "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;",
        [
          "float nightSheen = clamp(uWetNight, 0.0, 1.0);",
          "reflectedLight.directSpecular *= mix(1.0, 0.0, nightSheen);",
          "reflectedLight.indirectSpecular *= mix(1.0, 0.22, nightSheen);",
          "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;"
        ].join("\n")
      );
      shader.fragmentShader = frag.replace("#include <fog_fragment>", ROOF_GLINT + "\n#include <fog_fragment>");
    }
  };
}

// A unit box, or a real box, was wearing one 0–1 copy of its map. Posts, treads
// and tank walls then stretched the same image. Project each face in metres.
// Call this before a wet-surface compile so that compile keeps the chain.
function attachBoxTile(mat, tile, rim, wear, phase) {
  if (!mat || mat.userData.boxTile) return;
  mat.userData.boxTile = 1;
  const t = tile > 0 ? tile : 0.38;
  const r = rim > 0 ? rim : 0;
  const w = wear ? 1 : 0;
  const ph = phase || 0;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  // The course, the rim and the wear are uniforms. Every wall can share this
  // program; a phase shift is the only change that rewrites the source.
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|boxTile" + (ph ? "p" : "");
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uTile = { value: t };
    shader.uniforms.uRim = { value: r };
    shader.uniforms.uWear = { value: w };
    if (ph) shader.uniforms.uPhase = { value: ph };
    if (shader.vertexShader.indexOf("vBoxPm") < 0) {
      shader.vertexShader = "varying vec3 vBoxPm;\nvarying vec3 vBoxHalf;\nvarying vec3 vBoxN;\nuniform float uTile;\n" + (ph ? "uniform float uPhase;\n" : "") + shader.vertexShader.replace(
        "#include <uv_vertex>",
        [
          "#include <uv_vertex>",
          "vec3 boxSc = vec3(1.0);",
          "#ifdef USE_INSTANCING",
          "  boxSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));",
          "#else",
          "  boxSc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));",
          "#endif",
          "vec3 boxP = position * boxSc;",
          "vec3 boxA = abs(normal);",
          "vBoxPm = boxP;",
          "vBoxHalf = abs(position) * boxSc;",
          "vBoxN = normal;",
          "vUv = (boxA.x > boxA.y && boxA.x > boxA.z) ? boxP.zy : ((boxA.y > boxA.z) ? boxP.xz : boxP.xy);",
          "vUv /= max(uTile, 0.001);",
          ph ? "vUv += uPhase;" : ""
        ].join("\n")
      );
      shader.fragmentShader = "varying vec3 vBoxPm;\nvarying vec3 vBoxHalf;\nvarying vec3 vBoxN;\nuniform float uRim;\nuniform float uWear;\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n" + [
          "vec3 boxAn = abs(normalize(vBoxN));",
          "float boxRimD = (boxAn.x > boxAn.y && boxAn.x > boxAn.z)",
          "  ? min(vBoxHalf.y - abs(vBoxPm.y), vBoxHalf.z - abs(vBoxPm.z))",
          "  : (boxAn.y > boxAn.z)",
          "  ? min(vBoxHalf.x - abs(vBoxPm.x), vBoxHalf.z - abs(vBoxPm.z))",
          "  : min(vBoxHalf.x - abs(vBoxPm.x), vBoxHalf.y - abs(vBoxPm.y));",
          "float boxFace = (boxAn.x > boxAn.y && boxAn.x > boxAn.z)",
          "  ? min(vBoxHalf.y, vBoxHalf.z)",
          "  : (boxAn.y > boxAn.z) ? min(vBoxHalf.x, vBoxHalf.z) : min(vBoxHalf.x, vBoxHalf.y);",
          "float boxUse = smoothstep(0.045, 0.11, boxFace * 2.0);",
          "float boxEdge = uRim > 0.001 ? smoothstep(0.0, uRim, max(boxRimD, 0.0)) : 1.0;",
          "diffuseColor.rgb *= mix(1.0, mix(0.58, 1.0, boxEdge), boxUse);",
          "if (uWear > 0.5 && boxAn.y > 0.65) {",
          "  float scuffCell = floor(dot(vBoxPm.xz, vec2(1.6, 2.1)));",
          "  float scuff = fract(sin(scuffCell * 127.1) * 43758.5453);",
          "  diffuseColor.rgb *= mix(1.0, 0.58, smoothstep(0.58, 0.88, scuff));",
          "  float lip = 1.0 - smoothstep(0.02, 0.18, max(boxRimD, 0.0));",
          "  diffuseColor.rgb *= mix(1.0, 0.46, lip);",
          "}"
        ].join("\n")
      );
    }
  };
}

// The sheet on a cage is a thin box. From the street the underside is the
// whole of what you see. The wave is the same 76 mm as the top, a little
// darker, so the iron reads as one piece. sheetAxis says which local axis
// runs along the facade: the waves are spaced that way and run out from the wall.
function attachSheetSoffit(mat) {
  if (!mat || mat.userData.sheetSoffit) return;
  mat.userData.sheetSoffit = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|sheetSoffit";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    if (shader.vertexShader.indexOf("sheetAxis") < 0) {
      shader.vertexShader = "attribute float sheetAxis;\nvarying float vSheetAxis;\n" + shader.vertexShader.replace(
        "vUv /= max(uTile, 0.001);",
        "vSheetAxis = sheetAxis;\nif (sheetAxis > 0.5 && boxA.y > boxA.x && boxA.y > boxA.z) vUv = vUv.yx;\nvUv /= max(uTile, 0.001);"
      );
    }
    shader.fragmentShader = "varying float vSheetAxis;\n" + shader.fragmentShader.replace(
      "#include <map_fragment>",
      "#include <map_fragment>\n" + [
        "float sheetDown = 1.0 - smoothstep(-0.85, -0.45, normalize(vBoxN).y);",
        "float sheetAlong = vSheetAxis > 0.5 ? vBoxPm.z : vBoxPm.x;",
        "float sheetRib = abs(sin(sheetAlong * 41.18));",
        "vec3 sheetUnder = diffuseColor.rgb * vec3(0.84, 0.83, 0.8);",
        "sheetUnder *= mix(0.7, 1.04, sheetRib);",
        "diffuseColor.rgb = mix(diffuseColor.rgb, sheetUnder, sheetDown);"
      ].join("\n")
    );
  };
}

// Boxes and cylinders share this map. Three taps, in the object's own metres,
// so a round tank and a rectangular one keep the same flake size.
function attachTriTile(mat, tile) {
  if (!mat || mat.userData.triTile || mat.userData.boxTile) return;
  mat.userData.triTile = 1;
  const t = tile > 0 ? tile : 0.4;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  // Flake size is a uniform, so a tank and a pipe share this program.
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|triTile";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uTile = { value: t };
    if (shader.vertexShader.indexOf("vTriP") < 0) {
      shader.vertexShader = "varying vec3 vTriP;\nvarying vec3 vTriN;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        [
          "#include <begin_vertex>",
          "#ifdef USE_INSTANCING",
          "  vTriP = mat3(instanceMatrix) * position;",
          "  vTriN = mat3(instanceMatrix) * normal;",
          "#else",
          "  vTriP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));",
          "  vTriN = normal;",
          "#endif"
        ].join("\n")
      );
      shader.fragmentShader = "varying vec3 vTriP;\nvarying vec3 vTriN;\nuniform float uTile;\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        [
          "vec3 triW = abs(normalize(vTriN));",
          "triW = pow(max(triW, vec3(0.0001)), vec3(4.0));",
          "triW /= triW.x + triW.y + triW.z;",
          "float triS = max(uTile, 0.001);",
          "vec4 triX = texture2D(map, vTriP.zy / triS, " + lodBiasExpr("vTriP.zy / triS") + ");",
          "vec4 triY = texture2D(map, vTriP.xz / triS, " + lodBiasExpr("vTriP.xz / triS") + ");",
          "vec4 triZ = texture2D(map, vTriP.xy / triS, " + lodBiasExpr("vTriP.xy / triS") + ");",
          "vec4 texelColor = triX * triW.x + triY * triW.y + triZ * triW.z;",
          "texelColor = mapTexelToLinear(texelColor);",
          "diffuseColor *= texelColor;"
        ].join("\n")
      );
    }
  };
}

// The pot is a real cylinder, 32 cm across and 20 cm tall. The wall is
// unwrapped in metres. The lid stays one disc, so a lip does not stripe it.
// The dark lip and the foot are each about 8 mm.
function attachPotClay(mat) {
  if (!mat || mat.userData.potClay) return;
  mat.userData.potClay = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|potClay";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uTile = { value: 0.2 };
    if (shader.vertexShader.indexOf("vPotY") < 0) {
      shader.vertexShader = "uniform float uTile;\nvarying float vPotY;\n" + shader.vertexShader.replace(
        "#include <uv_vertex>",
        [
          "#include <uv_vertex>",
          "vPotY = position.y;",
          "if (abs(normal.y) < 0.45) {",
          "  vUv.y = (position.y + 0.1) / max(uTile, 0.001);",
          "  vUv.x *= (6.2831853 * 0.15) / max(uTile, 0.001);",
          "}"
        ].join("\n")
      );
      shader.fragmentShader = "varying float vPotY;\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        [
          "#include <map_fragment>",
          "float potFoot = smoothstep(-0.1, -0.092, vPotY) * (1.0 - smoothstep(-0.086, -0.074, vPotY));",
          "float potRim = smoothstep(0.078, 0.088, vPotY) * (1.0 - smoothstep(0.094, 0.1, vPotY));",
          "diffuseColor.rgb *= mix(1.0, 0.82, max(potFoot, potRim));"
        ].join("\n")
      );
    }
  };
}

// Cylinder unwrap is already the right layout. Only the length was 0–1.
function attachCylTile(mat, tile, radius, height) {
  if (!mat || mat.userData.cylTile) return;
  mat.userData.cylTile = 1;
  const t = tile > 0 ? tile : 0.4;
  const rad = radius > 0 ? radius : 0.03;
  const h = height > 0 ? height : 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  // Radius and length are uniforms. Poles of different sizes share the unwrap.
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|cyl";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uTile = { value: t };
    shader.uniforms.uCylR = { value: rad };
    shader.uniforms.uCylH = { value: h };
    if (shader.vertexShader.indexOf("uCylR") < 0) {
      shader.vertexShader = "uniform float uTile;\nuniform float uCylR;\nuniform float uCylH;\n" + shader.vertexShader.replace(
        "#include <uv_vertex>",
        [
          "#include <uv_vertex>",
          "float cylSy = 1.0;",
          "float cylSx = 1.0;",
          "#ifdef USE_INSTANCING",
          "  cylSy = length(instanceMatrix[1].xyz);",
          "  cylSx = 0.5 * (length(instanceMatrix[0].xyz) + length(instanceMatrix[2].xyz));",
          "#else",
          "  cylSy = length(modelMatrix[1].xyz);",
          "  cylSx = 0.5 * (length(modelMatrix[0].xyz) + length(modelMatrix[2].xyz));",
          "#endif",
          "vUv.y *= (uCylH * cylSy) / max(uTile, 0.001);",
          "vUv.x *= (6.2831853 * uCylR * cylSx) / max(uTile, 0.001);"
        ].join("\n")
      );
    }
  };
}

// Painted planes keep the picture's aspect. Extra width or height repeats the
// edge colour instead of squashing the characters. mode 1 holds the full height
// and only redistributes the width, so a fascia stays at the top of the bay.
function attachPlaneAspect(mat, texAspect, mode) {
  if (!mat || mat.userData.planeAspect || !(texAspect > 0)) return;
  mat.userData.planeAspect = 1;
  const aspect = texAspect;
  const fit = mode ? 1 : 0;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  // Aspect and the fit mode are uniforms, so every sign shares this program.
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|aspect";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uTexAspect = { value: aspect };
    shader.uniforms.uFitMode = { value: fit };
    if (shader.vertexShader.indexOf("uTexAspect") < 0) {
      shader.vertexShader = "uniform float uTexAspect;\nuniform float uFitMode;\n" + shader.vertexShader.replace(
        "#include <uv_vertex>",
        [
          "#include <uv_vertex>",
          "float pw = 1.0;",
          "float ph = 1.0;",
          "#ifdef USE_INSTANCING",
          "  pw = length(instanceMatrix[0].xyz);",
          "  ph = length(instanceMatrix[1].xyz);",
          "#else",
          "  pw = length(modelMatrix[0].xyz);",
          "  ph = length(modelMatrix[1].xyz);",
          "#endif",
          "pw *= max(abs(position.x) * 2.0, 0.0001);",
          "ph *= max(abs(position.y) * 2.0, 0.0001);",
          "float planeA = pw / max(ph, 0.0001);",
          "float texA = max(uTexAspect, 0.0001);",
          "if (uFitMode > 0.5) {",
          "  float centerTex = 0.64;",
          "  float centerPlane = min(0.94, centerTex * texA / max(planeA, 0.0001));",
          "  float halfC = centerPlane * 0.5;",
          "  float du = vUv.x - 0.5;",
          "  float ad = abs(du);",
          "  float uFit = vUv.x;",
          "  if (ad <= halfC) uFit = 0.5 + du * (centerTex / max(centerPlane, 0.0001));",
          "  else {",
          "    float ft = (ad - halfC) / max(0.5 - halfC, 0.0001);",
          "    uFit = 0.5 + sign(du) * (centerTex * 0.5 + ft * (0.5 - centerTex * 0.5));",
          "  }",
          "  vUv.x = clamp(uFit, 0.001, 0.999);",
          "} else if (planeA > texA * 1.02) {",
          "  float f = texA / planeA;",
          "  vUv.x = clamp((vUv.x - 0.5) / f + 0.5, 0.001, 0.999);",
          "} else if (texA > planeA * 1.02) {",
          "  float f = planeA / texA;",
          "  vUv.y = clamp((vUv.y - 0.5) / f + 0.5, 0.001, 0.999);",
          "}"
        ].join("\n")
      );
    }
  };
}

// The metal frame is a constant band around the glass, not a percentage of the pane.
function attachFrameRim(mat) {
  if (!mat || mat.userData.frameRim) return;
  mat.userData.frameRim = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|frameRim";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    if (shader.vertexShader.indexOf("vFrameS") < 0) {
      shader.vertexShader = "varying vec2 vFrameS;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        [
          "#include <begin_vertex>",
          "#ifdef USE_INSTANCING",
          "  vFrameS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));",
          "#else",
          "  vFrameS = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));",
          "#endif"
        ].join("\n")
      );
      shader.fragmentShader = "varying vec2 vFrameS;\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        [
          "float frameEdge = min(min(vUv.x, 1.0 - vUv.x) * vFrameS.x, min(vUv.y, 1.0 - vUv.y) * vFrameS.y);",
          "vec4 texelColor = texture2D(map, vec2(vUv.x * vFrameS.x, vUv.y * vFrameS.y) / 0.28, " + lodBiasExpr("vec2(vUv.x * vFrameS.x, vUv.y * vFrameS.y) / 0.28") + ");",
          "texelColor = mapTexelToLinear(texelColor);",
          "float frameBand = 1.0 - smoothstep(0.046, 0.058, frameEdge);",
          "texelColor.rgb = mix(vec3(0.07, 0.062, 0.055), texelColor.rgb, frameBand);",
          "diffuseColor *= texelColor;"
        ].join("\n")
      );
    }
  };
}

// Concrete in the wall's own metres. A tiled streak lines up with the next copy
// and the facade turns into cloth, so the pits and the old runs are painted
// once on the wall, not once per tile. The joint is the storey course, 2.5 m,
// not a board every 12 cm. The soot sits in the bottom 1.6 m.
function attachFacadeStain(mat) {
  if (!mat || mat.userData.facadeStain) return;
  mat.userData.facadeStain = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|facadeStain";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    if (shader.vertexShader.indexOf("vStainP") < 0) {
      shader.vertexShader = "varying vec3 vStainP;\nvarying vec3 vStainN;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        [
          "#include <begin_vertex>",
          "#ifdef USE_INSTANCING",
          "  vStainP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;",
          "  vStainN = mat3(modelMatrix) * (mat3(instanceMatrix) * normal);",
          "#else",
          "  vStainP = (modelMatrix * vec4(position, 1.0)).xyz;",
          "  vStainN = mat3(modelMatrix) * normal;",
          "#endif"
        ].join("\n")
      );
      shader.fragmentShader = [
        "varying vec3 vStainP;",
        "varying vec3 vStainN;",
        "float facadeHash(vec2 p) {",
        "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
        "  p3 += dot(p3, p3.yzx + 33.33);",
        "  return fract((p3.x + p3.y) * p3.z);",
        "}",
        "float facadeNoise(vec2 p) {",
        "  vec2 i = floor(p);",
        "  vec2 f = fract(p);",
        "  f = f * f * (3.0 - 2.0 * f);",
        "  float a = facadeHash(i);",
        "  float b = facadeHash(i + vec2(1.0, 0.0));",
        "  float c = facadeHash(i + vec2(0.0, 1.0));",
        "  float d = facadeHash(i + vec2(1.0, 1.0));",
        "  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);",
        "}"
      ].join("\n") + "\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n" + [
          "vec3 fsN = normalize(vStainN);",
          "float fsAlong = abs(fsN.x) > abs(fsN.z) ? vStainP.z : vStainP.x;",
          "float fsDepth = abs(fsN.x) > abs(fsN.z) ? vStainP.x : vStainP.z;",
          "float fsHt = vStainP.y;",
          "float fsFace = 1.0 - smoothstep(0.35, 0.8, abs(fsN.y));",
          "float fsGrit = facadeHash(floor(vec2(fsAlong, fsHt) * 48.0 + fsDepth));",
          "float fsBroad = facadeNoise(vec2(fsAlong * 0.55, fsHt * 0.35) + fsDepth * 0.2);",
          "diffuseColor.rgb *= mix(vec3(0.88, 0.86, 0.82), vec3(1.0, 0.99, 0.97), fsBroad);",
          "diffuseColor.rgb *= mix(0.9, 1.02, fsGrit);",
          "float fsJointD = min(fract(fsHt / 2.5), 1.0 - fract(fsHt / 2.5)) * 2.5;",
          "float fsJoint = smoothstep(0.014, 0.003, fsJointD);",
          "diffuseColor.rgb *= mix(1.0, 0.58, fsJoint * fsFace);",
          "float fsPit = step(0.988, facadeHash(floor(vec2(fsAlong, fsHt) * 36.0 + fsDepth)));",
          "diffuseColor.rgb *= mix(1.0, 0.8, fsPit * fsFace);",
          "float fsBlotch = smoothstep(0.62, 0.86, facadeNoise(vec2(fsAlong, fsHt) * 1.7 + fsDepth));",
          "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.79, 0.8), fsBlotch * 0.28);",
          "float fsMoss = smoothstep(0.8, 0.95, facadeNoise(vec2(fsAlong * 1.2, fsHt * 0.55) + 19.0));",
          "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.76, 0.66), fsMoss * 0.16 * (1.0 - smoothstep(0.4, 1.6, fsHt)));",
          "float fsStreet = 1.0 - smoothstep(0.08, 1.45, fsHt);",
          "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.46, 0.4, 0.34), fsStreet * 0.58);",
          "float fsDamp = 1.0 - smoothstep(0.02, 0.32, fsHt);",
          "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.68, 0.5), fsDamp * 0.4 * fsFace);",
          "float fsWell = 1.0 - smoothstep(3.2, 8.5, fsHt);",
          "diffuseColor.rgb *= mix(1.0, 0.86, fsWell * fsFace);",
          "float fsCol = floor(fsAlong * 1.7);",
          "float fsH = facadeHash(vec2(fsCol, floor(fsDepth * 1.4) + 3.0));",
          "float fsU = fract(fsAlong * 1.7);",
          "float fsMid = 0.22 + facadeHash(vec2(fsCol, 5.0)) * 0.56;",
          "float fsW = 0.045 + facadeHash(vec2(fsCol, 9.0)) * 0.04;",
          "float fsBand = smoothstep(fsW, fsW * 0.35, abs(fsU - fsMid));",
          "float fsRun = fsBand * step(0.82, fsH) * fsFace;",
          "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.48, 0.4), fsRun * 0.5);"
        ].join("\n")
      );
    }
  };
}

// Street soot stays in the bottom metre and a half, whatever the storey count.
function attachStreetSoot(mat) {
  if (!mat || mat.userData.streetSoot) return;
  mat.userData.streetSoot = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|streetSoot";
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    if (shader.vertexShader.indexOf("vWallY") < 0) {
      shader.vertexShader = "varying float vWallY;\nvarying vec3 vWallW;\nvarying vec3 vWallN;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWallY = position.y;\nvWallW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWallN = normalize(mat3(modelMatrix) * normal);"
      );
      shader.fragmentShader = [
        "varying float vWallY;",
        "varying vec3 vWallW;",
        "varying vec3 vWallN;",
        "float wallHash(vec2 p) {",
        "  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);",
        "}",
        "float wallNoise(vec2 p) {",
        "  vec2 i = floor(p);",
        "  vec2 f = fract(p);",
        "  f = f * f * (3.0 - 2.0 * f);",
        "  float a = wallHash(i);",
        "  float b = wallHash(i + vec2(1.0, 0.0));",
        "  float c = wallHash(i + vec2(0.0, 1.0));",
        "  float d = wallHash(i + vec2(1.0, 1.0));",
        "  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);",
        "}"
      ].join("\n") + "\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        [
          "#include <map_fragment>",
          "vec3 wN = normalize(vWallN);",
          "float wallAlong = abs(wN.x) > abs(wN.z) ? vWallW.z : vWallW.x;",
          "float wallHt = vWallW.y + vWallY * 0.0;",
          "float wallFace = 1.0 - smoothstep(0.35, 0.82, abs(wN.y));",
          "float wallLuma = dot(diffuseColor.rgb, vec3(0.30, 0.59, 0.11));",
          "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(wallLuma), 0.62);",
          "float wallBroad = wallNoise(vec2(wallAlong, wallHt) * 0.42);",
          "float wallMid = wallNoise(vec2(wallAlong, wallHt) * 1.7 + 4.0);",
          "float wallSpec = wallHash(floor(vec2(wallAlong, wallHt) * 22.0));",
          "diffuseColor.rgb *= mix(0.78, 1.08, wallBroad);",
          "diffuseColor.rgb *= mix(0.88, 1.06, wallMid);",
          "diffuseColor.rgb *= mix(0.86, 1.1, wallSpec);",
          "float wallJoint = min(fract(wallHt / 2.5), 1.0 - fract(wallHt / 2.5));",
          "diffuseColor.rgb *= mix(1.0, 0.48, smoothstep(0.045, 0.004, wallJoint) * wallFace);",
          "float wallCol = floor(wallAlong * 2.4);",
          "float wallCh = wallHash(vec2(wallCol, 3.0));",
          "float wallU = fract(wallAlong * 2.4);",
          "float wallBand = smoothstep(0.07, 0.012, abs(wallU - (0.2 + wallCh * 0.6)));",
          "float wallRun = wallBand * step(0.55, wallCh) * wallFace;",
          "float wallFade = 0.25 + 0.75 * (1.0 - smoothstep(0.2, 16.0, wallHt));",
          "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.41, 0.39), wallRun * wallFade);",
          "float wallPatch = smoothstep(0.72, 0.9, wallNoise(vec2(wallAlong, wallHt) * 0.28 + 11.0));",
          "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.15, 1.12), wallPatch * 0.45 * wallFace);",
          "float wallPit = step(0.986, wallHash(floor(vec2(wallAlong, wallHt) * 9.0)));",
          "diffuseColor.rgb *= mix(1.0, 0.62, wallPit * wallFace);",
          "float wallSoot = 1.0 - smoothstep(0.08, 2.4, wallHt);",
          "float wallDamp = 1.0 - smoothstep(0.02, 0.55, wallHt);",
          "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.28, 0.27, 0.26), wallSoot * 0.82);",
          "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.59, 0.56), wallDamp * 0.28);",
          "float wallTide = smoothstep(0.05, 0.0, abs(wallHt - (0.32 + wallHash(vec2(floor(wallAlong * 0.35), 7.0)) * 0.7)));",
          "diffuseColor.rgb *= mix(1.0, 0.55, wallTide * wallFace);"
        ].join("\n")
      ).replace(
        "#include <roughnessmap_fragment>",
        [
          "#include <roughnessmap_fragment>",
          "roughnessFactor = clamp(roughnessFactor + (wallNoise(vec2(wallAlong, wallHt) * 2.2) - 0.4) * 0.28, 0.62, 1.0);"
        ].join("\n")
      );
    }
  };
}

// Rain on glass, and the same drops on a blade sign. A bead hangs, then runs
// and speeds up, and the water it has crossed stays as a trail. The drop bends
// the street in the pane. A sign keeps that film, with a weaker mirror.
function attachPaneRain(mat, reflect, overlay) {
  if (!mat || mat.userData.paneRain || mat.userData.wetWall || mat.userData.wetFloor) return;
  const gain = reflect > 0.6 ? "1.00" : "0.30";
  const skin = overlay ? "1" : "0";
  const bold = !(reflect > 0.6);
  mat.userData.paneRain = reflect > 0.6 ? 1 : 0.3;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|paneRain" + gain + skin + (bold ? "b" : "");
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    shader.uniforms.uWet = uWet;
    shader.uniforms.uWetCol = uWetCol;
    shader.uniforms.uWetTime = uWetTime;
    shader.uniforms.uWetNight = uWetNight;
    shader.uniforms.uWetRefl = uWetRefl;
    shader.uniforms.uWetMatrix = uWetMatrix;
    shader.uniforms.uWetReflOn = uWetReflOn;
    if (shader.vertexShader.indexOf("vWetWorld") < 0) {
      shader.vertexShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        DRIP_VERT + "\n#include <project_vertex>"
      );
    }
    if (shader.fragmentShader.indexOf("float paneBead") < 0) {
      shader.fragmentShader = PANE_DECL + shader.fragmentShader
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + paneChunk(bold))
        .replace("#include <fog_fragment>", paneSheen(gain, overlay) + "\n#include <fog_fragment>");
    }
  };
}

function paneDropLayer(scale, shift, gate, bold) {
  // Column width is a fraction of a ~13cm cell, so these stay about a centimetre
  // across. The bead radius is in the same units as `along` (1 / alongK metres).
  const width = bold ? "0.045 + h * 0.018" : "0.055 + h * 0.022";
  const alongK = bold ? "2.8" : "3.1";
  const beadR = bold ? "0.028" : "0.034";
  return [
    "{",
    "float col = floor(ax * " + scale + " + " + shift + ");",
    "float h = wetHash(vec2(col, " + shift + "));",
    "float u = fract(ax * " + scale + " + " + shift + ");",
    "float center = 0.3 + h * 0.4;",
    "float width = " + width + ";",
    "float line = smoothstep(width, width * 0.28, abs(u - center));",
    "line *= step(" + gate + ", h);",
    "float t = fract(uWetTime * (0.16 + h * 0.22) + h * 17.0);",
    "float fall = t * t;",
    "float along = fract(yy * " + alongK + " + fall);",
    "float across = (u - center) / max(width, 0.02);",
    "float ny = (along - 0.04) / " + beadR + ";",
    "float bead = line * smoothstep(1.02, 0.2, length(vec2(across * 0.82, ny)));",
    "float trail = line * smoothstep(0.55, 0.08, abs(across)) * smoothstep(0.28, 0.04, along) * step(0.05, along);",
    "paneBead = max(paneBead, bead);",
    "paneTrail = max(paneTrail, trail * 0.65);",
    "paneBend += vec2(across, along - 0.04) * bead * 0.4;",
    "paneBend += vec2(across * 0.06, 0.03) * trail;",
    "}"
  ].join("\n");
}

function paneChunk(bold) {
  return [
    "paneBead = 0.0;",
    "paneTrail = 0.0;",
    "paneBend = vec2(0.0);",
    "float paneWet = clamp(uWet, 0.0, 1.0);",
    "if (paneWet > 0.001) {",
    "  vec3 wn = normalize(vWetN);",
    "  float wallFace = 1.0 - smoothstep(0.28, 0.62, abs(wn.y));",
    "  if (wallFace > 0.2) {",
    "    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), wn));",
    "    float ax = dot(vWetWorld, side);",
    "    float yy = vWetWorld.y;",
    paneDropLayer("7.5", "1.7", "0.34", bold),
    paneDropLayer("11.0", "8.4", "0.58", bold),
    "    paneBead *= wallFace;",
    "    paneTrail *= wallFace;",
    "    diffuseColor.rgb *= mix(1.0, 0.9, paneTrail * paneWet);",
    "    roughnessFactor = mix(roughnessFactor, 0.4, paneTrail * paneWet);",
    "    roughnessFactor = mix(roughnessFactor, 0.14, paneBead * paneWet);",
    "    vec3 bulge = side * paneBend.x * 0.22 + vec3(0.0, -1.0, 0.0) * paneBead * 0.28;",
    "    normal = normalize(normal + mat3(viewMatrix) * bulge * paneWet);",
    "  }",
    "}",
    ""
  ].join("\n");
}

function paneSheen(gain, overlay) {
  const lines = [];
  if (overlay) {
    lines.push(
      "float paneK = clamp(uWet, 0.0, 1.0);",
      "float drop = max(paneBead, paneTrail * 0.85);",
      "if (drop < 0.05 || paneK < 0.04) discard;"
    );
  } else {
    lines.push(
      "if (paneBead > 0.02 || paneTrail > 0.02) {",
      "float paneK = clamp(uWet, 0.0, 1.0);"
    );
  }
  lines.push(
    "vec3 pN = normalize(vWetN);",
    "vec3 pV = normalize(vWetV);",
    "float fres = pow(1.0 - clamp(dot(pN, pV), 0.0, 1.0), 1.7);",
    "float night = clamp(uWetNight, 0.0, 1.0);",
    "float gain = " + gain + ";",
    gain === "0.30"
      ? "vec3 lit = mix(vec3(0.40, 0.46, 0.52), vec3(0.94, 0.97, 1.0), paneBead * paneBead * (0.4 + fres * 0.6));"
      : "vec3 lit = mix(vec3(0.72, 0.80, 0.86), vec3(0.96, 0.98, 1.0), paneBead * (0.22 + fres * 0.78));",
    "float paneDistFade = 1.0 - smoothstep(24.0, 58.0, length(vWetV));",
    "float cover = (paneTrail * 0.1 + paneBead * 0.34) * (0.4 + fres * 0.6) * paneK * gain * paneDistFade;",
    "if (cover > 0.03 && uWetReflOn > 0.01) {",
    "  vec4 mirrorCoord = uWetMatrix * vec4(vWetWorld, 1.0);",
    "  if (mirrorCoord.w > 0.001) {",
    "    vec2 bend = clamp(paneBend, vec2(-1.2), vec2(1.2)) * (0.0015 + paneBead * 0.008) * " + (gain === "0.30" ? "0.4" : "0.65") + ";",
    "    vec2 suv = mirrorCoord.xy / mirrorCoord.w + bend;",
    "    vec3 refl = texture2D(uWetRefl, suv).rgb * 0.62;",
    "    refl += texture2D(uWetRefl, suv + bend * 0.8).rgb * 0.38;",
    "    vec3 wetRef = pow(max(uWetCol, vec3(0.001)), vec3(0.5));",
    "    refl = mix(refl, wetRef, 0.18 * night);",
    "    lit = mix(lit, refl, clamp(cover * clamp(uWetReflOn, 0.0, 1.0), 0.0, mix(0.05, 0.2, paneBead) * gain));",
    "  }",
    "}",
    "gl_FragColor.rgb = lit;"
  );
  if (overlay && gain === "0.30") lines.push("gl_FragColor.a = clamp(paneTrail * 0.12 + paneBead * 0.4, 0.0, 0.38);");
  else if (overlay) lines.push("gl_FragColor.a = clamp(paneTrail * 0.1 + paneBead * 0.34, 0.0, 0.34);");
  else lines.push("}");
  return lines.join("\n");
}

function updateWetReflCamera(farLimit, planeY, clipDrop) {
  wetReflPos.y = planeY;
  wetReflCamPos.copy(camera.position);
  wetReflView.subVectors(wetReflPos, wetReflCamPos);
  if (wetReflView.dot(wetReflNormal) > 0) return false;
  wetReflView.reflect(wetReflNormal).negate();
  wetReflView.add(wetReflPos);
  wetReflRot.extractRotation(camera.matrixWorld);
  wetReflLook.set(0, 0, -1).applyMatrix4(wetReflRot).add(wetReflCamPos);
  wetReflTarget.subVectors(wetReflPos, wetReflLook);
  wetReflTarget.reflect(wetReflNormal).negate();
  wetReflTarget.add(wetReflPos);
  wetReflCam.position.copy(wetReflView);
  wetReflUp.set(0, 1, 0).applyMatrix4(wetReflRot);
  wetReflUp.reflect(wetReflNormal);
  wetReflCam.up.copy(wetReflUp);
  wetReflCam.lookAt(wetReflTarget);
  wetReflCam.fov = camera.fov;
  wetReflCam.aspect = camera.aspect;
  wetReflCam.near = camera.near;
  wetReflCam.far = farLimit;
  wetReflCam.updateProjectionMatrix();
  wetReflCam.updateMatrixWorld();
  // The feet of a tank sit on the tar. A clip exactly on that line shaves them off.
  if (clipDrop > 0) wetReflPos.y = planeY - clipDrop;
  wetReflPlane.setFromNormalAndCoplanarPoint(wetReflNormal, wetReflPos);
  wetReflPlane.applyMatrix4(wetReflCam.matrixWorldInverse);
  wetReflClip.set(wetReflPlane.normal.x, wetReflPlane.normal.y, wetReflPlane.normal.z, wetReflPlane.constant);
  const pe = wetReflCam.projectionMatrix.elements;
  wetReflQ.set(
    (Math.sign(wetReflClip.x) + pe[8]) / pe[0],
    (Math.sign(wetReflClip.y) + pe[9]) / pe[5],
    -1,
    (1 + pe[10]) / pe[14]
  );
  wetReflClip.multiplyScalar(2 / wetReflClip.dot(wetReflQ));
  pe[2] = wetReflClip.x;
  pe[6] = wetReflClip.y;
  pe[10] = wetReflClip.z + 1;
  pe[14] = wetReflClip.w;
  return true;
}

function renderWetReflection() {
  const reflFade = THREE.MathUtils.smoothstep(uWet.value, 0.03, 0.16);
  if (reflFade <= 0.001 || __bus.roofStay) {
    uWetReflOn.value = 0;
    return;
  }
  // Align planar reflection height to the active pavement: 0.285 m inside alleys, 0.085 m on Tung Tau Tsuen Rd & aerial outer roads.
  const reflY = __bus.walkMode
    ? (__bus.pourTopAt(__bus.walkX, __bus.walkZ) >= 0.24 ? 0.285 : (__bus.walkZ <= 0.10 && __bus.walkZ >= -3.24 ? __bus.NORTH_WALK_Y : (__bus.walkZ < -3.24 ? 0.085 : 0.015)))
    : 0.085;
  // Distance-based toggle: disable the costly offscreen planar reflection pass when zoomed out or high above the street.
  const above = Math.max(0, camera.position.y - reflY);
  const viewDist = __bus.walkMode ? above : camera.position.distanceTo(controls.target);
  const distFade = __bus.walkMode
    ? 1
    : (1 - THREE.MathUtils.smoothstep(viewDist, pace.wetDistFade0, pace.wetDistFade1)) *
      (1 - THREE.MathUtils.smoothstep(above, pace.wetMaxAbove - 25, pace.wetMaxAbove));
  const wetOn = reflFade * distFade;
  if (wetOn <= 0.001) {
    uWetReflOn.value = 0;
    return;
  }
  wetReflBuf.set(renderer.domElement.width || 1, renderer.domElement.height || 1);
  uWetRes.value.copy(wetReflBuf);
  // Rebuild the mirror on the frame the eye moves. A resting view can
  // keep the last picture; the ripples still run every frame.
  if (!renderWetReflection.anchor) {
    renderWetReflection.anchor = new THREE.Vector3();
    renderWetReflection.quat = new THREE.Quaternion();
  }
  const high = camera.position.y > 70;
  const drift = renderWetReflection.anchor.distanceToSquared(camera.position);
  const align = Math.abs(renderWetReflection.quat.dot(camera.quaternion));
  const resting = drift < 1e-4 && align > 0.999999;
  renderWetReflection.n = (renderWetReflection.n || 0) + 1;
  // From the roofs the mirror can rest. At street height it keeps the same
  // pace as a moving eye, so a person walking through a puddle is not left
  // standing in the last frame.
  const reflSkip = (drs.scale <= 0.50 || drs.avg > 0.028) ? 2 : ((drs.scale <= 0.625 || drs.avg > 0.020) ? 1 : 0);
  const moveN = ((!__bus.walkMode && high) ? Math.max(2, pace.reflMove) : pace.reflMove) + reflSkip;
  const restN = (high ? pace.reflRest + 4 : pace.reflMove) + reflSkip * 2;
  const samePlane = renderWetReflection.planeY != null && Math.abs(renderWetReflection.planeY - reflY) < 0.02;
  if (uWetReflOn.value > 0.001 && samePlane && ((resting && (renderWetReflection.n % restN) !== 0) || (!resting && moveN > 1 && (renderWetReflection.n % moveN) !== 0))) {
    uWetReflOn.value = wetOn;
    return;
  }
  if (!updateWetReflCamera(Math.min(camera.far, high ? (pace.tier === 0 ? 220 : 420) : (pace.tier === 0 ? 140 : 190)), reflY, 0.04)) {
    uWetReflOn.value = 0;
    return;
  }
  if (!renderWetReflection.bias) {
    renderWetReflection.bias = new THREE.Matrix4().set(
      0.5, 0, 0, 0.5,
      0, 0.5, 0, 0.5,
      0, 0, 0.5, 0.5,
      0, 0, 0, 1
    );
    renderWetReflection.tex = new THREE.Matrix4();
  }
  // Same mapping as a planar reflector: bias, then the mirrored projection.
  // Each wet fragment looks up the ray that bounced off that point.
  renderWetReflection.tex.copy(renderWetReflection.bias);
  renderWetReflection.tex.multiply(wetReflCam.projectionMatrix);
  renderWetReflection.tex.multiply(wetReflCam.matrixWorldInverse);
  uWetMatrix.value.copy(renderWetReflection.tex);
  const grade = __bus.walkMode ? 1 : 0.5;
  const scale = (high ? pace.reflScaleHi : pace.reflScaleLo) * grade;
  const tw = Math.max(__bus.walkMode ? 160 : 80, Math.min(pace.reflMax, wetReflBuf.x * scale | 0));
  const th = Math.max(__bus.walkMode ? 96 : 48, Math.min((pace.reflMax * 0.62) | 0, wetReflBuf.y * scale | 0));
  if (wetReflect.width !== tw || wetReflect.height !== th) wetReflect.setSize(tw, th);
  const showGround = __bus.ground.visible;
  const showRain = __bus.rain.visible;
  const showSplash = __bus.splash.visible;
  const hiddenSlabs = renderWetReflection._slabs || (renderWetReflection._slabs = []);
  const figs = renderWetReflection._figs || (renderWetReflection._figs = []);
  hiddenSlabs.length = 0;
  figs.length = 0;
  const shadows = renderer.shadowMap.needsUpdate;
  const su = __bus.sky.material.uniforms;
  const prevViewX = su.uView.value.x;
  const prevViewY = su.uView.value.y;
  if (!renderWetReflection.inv) renderWetReflection.inv = new THREE.Matrix4();
  renderWetReflection.inv.copy(su.uInvVP.value);
  if (!renderWetReflection.skyPos) renderWetReflection.skyPos = new THREE.Vector3();
  renderWetReflection.skyPos.copy(__bus.sky.position);
  const prev = renderer.getRenderTarget();
  const heldWalk = uFxWalk.value;
  let samplersHeld = false;
  let rendered = false;
  try {
    __bus.ground.visible = false;
    __bus.rain.visible = false;
    __bus.splash.visible = false;
    // Hide road slabs/kerbs/dashes and wearMat alley slabs during the mirror pass so vehicles, walls, and actors reflect cleanly.
    for (let ri = 0; ri < __bus.roads.children.length; ri++) {
      const ch = __bus.roads.children[ri];
      if (ch && ch.visible && ch.userData && ch.userData.roadSlab) {
        ch.visible = false;
        hiddenSlabs.push(ch);
      }
    }
    if (!renderWetReflection.paveMeshes) {
      const pm = [];
      scene.traverse(function (obj) {
        if (obj.isMesh && obj.material && obj.material.userData && obj.material.userData.paveMat) pm.push(obj);
      });
      renderWetReflection.paveMeshes = pm;
    }
    const paveMeshes = renderWetReflection.paveMeshes;
    for (let pi = 0; pi < paveMeshes.length; pi++) {
      const pm = paveMeshes[pi];
      if (pm && pm.visible) {
        pm.visible = false;
        hiddenSlabs.push(pm);
      }
    }
    // The mirrored lens uses a tilted near plane. Keep nearby visible actors & vehicles un-culled while skipping hidden subtrees.
    const refCamX = camera.position.x, refCamZ = camera.position.z;
    const maxRefD2 = __bus.walkMode ? (40 * 40) : (260 * 260);
    const pushVisible = function (node) {
      if (!node || !node.visible) return;
      if (node.isMesh) figs.push(node);
      const ch = node.children;
      for (let ci = 0; ci < ch.length; ci++) pushVisible(ch[ci]);
    };
    const pushFig = function (root) {
      if (!root || !root.visible) return;
      const dx = root.position.x - refCamX, dz = root.position.z - refCamZ;
      if (dx * dx + dz * dz > maxRefD2) return;
      pushVisible(root);
    };
    for (let wi = 0; wi < __bus.walkers.length; wi++) pushFig(__bus.walkers[wi]);
    for (let hi = 0; hi < __bus.alleyHeat.length; hi++) pushFig(__bus.alleyHeat[hi].fig);
    for (let ki = 0; ki < __bus.keepers.length; ki++) pushFig(__bus.keepers[ki]);
    for (let gi = 0; gi < __bus.gangFight.length; gi++) pushFig(__bus.gangFight[gi].fig);
    for (let ti = 0; ti < __bus.traffic.length; ti++) pushFig(__bus.traffic[ti]);
    if (typeof __bus.run !== "undefined" && __bus.run) {
      pushFig(__bus.run.rider);
      if (__bus.run.jobs) {
        for (let ji = 0; ji < __bus.run.jobs.length; ji++) {
          if (__bus.run.jobs[ji] && !__bus.run.jobs[ji].roof) pushFig(__bus.run.jobs[ji].fig);
        }
      }
    }
    for (let fi = 0; fi < figs.length; fi++) {
      const obj = figs[fi];
      obj.userData.wetCull = obj.frustumCulled;
      obj.frustumCulled = false;
    }
    renderer.shadowMap.needsUpdate = false;
    su.uView.value.set(tw, th);
    wetReflCam.projectionMatrixInverse.copy(wetReflCam.projectionMatrix).invert();
    su.uInvVP.value.multiplyMatrices(wetReflCam.matrixWorld, wetReflCam.projectionMatrixInverse);
    __bus.sky.position.copy(wetReflCam.position);
    holdMirrorSamplers();
    samplersHeld = true;
    wetReflCam.layers.set(0);
    wetReflCam.layers.enable(2);
    renderer.setRenderTarget(wetReflect);
    renderer.clear();
    uFxWalk.value = 0;
    renderer.render(scene, wetReflCam);
    rendered = true;
  } finally {
    uFxWalk.value = heldWalk;
    renderer.setRenderTarget(prev);
    if (samplersHeld) releaseMirrorSamplers();
    for (let fi = 0; fi < figs.length; fi++) figs[fi].frustumCulled = figs[fi].userData.wetCull;
    for (let si = 0; si < hiddenSlabs.length; si++) hiddenSlabs[si].visible = true;
    renderer.shadowMap.needsUpdate = shadows;
    __bus.sky.position.copy(renderWetReflection.skyPos);
    su.uView.value.set(prevViewX, prevViewY);
    su.uInvVP.value.copy(renderWetReflection.inv);
    __bus.ground.visible = showGround;
    __bus.rain.visible = showRain;
    __bus.splash.visible = showSplash;
  }
  if (rendered) {
    uWetReflOn.value = wetOn;
    renderWetReflection.planeY = reflY;
    renderWetReflection.anchor.copy(camera.position);
    renderWetReflection.quat.copy(camera.quaternion);
  } else {
    uWetReflOn.value = 0;
  }
}

function roofMirrorY() {
  if (__bus.roofStay && __bus.roofStay.y != null) return __bus.roofStay.y;
  const tx = controls.target.x, tz = controls.target.z;
  const camY = camera.position.y;
  if (roofMirrorY.hit) {
    const dx = tx - roofMirrorY.tx, dz = tz - roofMirrorY.tz;
    if (dx * dx + dz * dz < 9 && Math.abs(camY - roofMirrorY.cy) < 4) return roofMirrorY.hit;
  }
  let best = 8, bestD = 1e12, any = 8, anyD = 1e12;
  function consider(x, z, y) {
    const dx = x - tx, dz = z - tz;
    const d = dx * dx + dz * dz;
    if (d < anyD) { anyD = d; any = y; }
    if (y < camY - 0.4 && d < bestD) { bestD = d; best = y; }
  }
  for (let i = 0; i < __bus.roofMeshes.length; i++) {
    const p = __bus.roofMeshes[i].position;
    consider(p.x + SHEAR_K * p.z, p.z, p.y + 0.08);
  }
  const sheets = __bus.dressCages.sheets;
  if (sheets) {
    for (let i = 0; i < sheets.length; i++) {
      const p = sheets[i];
      consider(p.x, p.z, p.y);
    }
  }
  const hit = bestD < 1e12 ? best : any;
  roofMirrorY.hit = hit;
  roofMirrorY.tx = tx;
  roofMirrorY.tz = tz;
  roofMirrorY.cy = camY;
  return hit;
}

function renderRoofReflection() {
  // The sky fill covers roofs when the planar mirror is toggled off at far viewing distances.
  const reflFade = THREE.MathUtils.smoothstep(uWet.value, 0.03, 0.16);
  const atStreetLevel = (!__bus.roofStay && (__bus.walkMode || camera.position.y < 14));
  if (reflFade <= 0.001 || atStreetLevel || camera.position.y < 6 || camera.position.y > pace.roofHigh) {
    uRoofReflOn.value = 0;
    return;
  }
  const planeY = roofMirrorY();
  uRoofPlane.value = planeY;
  const above = Math.max(0, camera.position.y - planeY);
  const viewDist = __bus.walkMode ? above : camera.position.distanceTo(controls.target);
  const distFade = __bus.walkMode
    ? 1
    : (1 - THREE.MathUtils.smoothstep(viewDist, pace.roofDistFade0, pace.roofDistFade1)) *
      (1 - THREE.MathUtils.smoothstep(above, pace.roofMaxAbove - 25, pace.roofMaxAbove));
  const roofOn = reflFade * distFade;
  if (roofOn <= 0.001) {
    uRoofReflOn.value = 0;
    return;
  }
  if (!renderRoofReflection.anchor) {
    renderRoofReflection.anchor = new THREE.Vector3();
    renderRoofReflection.quat = new THREE.Quaternion();
    renderRoofReflection.meshes = [];
    scene.traverse(function (obj) {
      if (obj.isMesh && obj.userData && obj.userData.roof) renderRoofReflection.meshes.push(obj);
    });
  }
  const drift = renderRoofReflection.anchor.distanceToSquared(camera.position);
  const align = Math.abs(renderRoofReflection.quat.dot(camera.quaternion));
  const resting = drift < 1e-4 && align > 0.999999;
  renderRoofReflection.n = (renderRoofReflection.n || 0) + 1;
  const roofSkip = (drs.scale <= 0.50 || drs.avg > 0.028) ? 2 : ((drs.scale <= 0.625 || drs.avg > 0.020) ? 1 : 0);
  const restN = pace.reflRest + 2 + roofSkip * 2;
  const baseRoofMove = (__bus.walkMode && __bus.roofStay) ? Math.min(2, pace.roofMove) : (__bus.walkMode ? pace.roofMove : Math.max(2, pace.roofMove));
  const moveN = baseRoofMove + roofSkip;
  const samePlane = Math.abs(renderRoofReflection.plane - planeY) < 0.2;
  if (uRoofReflOn.value > 0.001 && samePlane && ((resting && (renderRoofReflection.n % restN) !== 0) || (!resting && moveN > 1 && (renderRoofReflection.n % moveN) !== 0))) {
    uRoofReflOn.value = roofOn;
    return;
  }
  if (!updateWetReflCamera(Math.min(camera.far, pace.tier === 0 ? 420 : 640), planeY, 0.45)) {
    uRoofReflOn.value = 0;
    return;
  }
  if (!renderRoofReflection.bias) {
    renderRoofReflection.bias = new THREE.Matrix4().set(
      0.5, 0, 0, 0.5,
      0, 0.5, 0, 0.5,
      0, 0, 0.5, 0.5,
      0, 0, 0, 1
    );
    renderRoofReflection.tex = new THREE.Matrix4();
  }
  renderRoofReflection.tex.copy(renderRoofReflection.bias);
  renderRoofReflection.tex.multiply(wetReflCam.projectionMatrix);
  renderRoofReflection.tex.multiply(wetReflCam.matrixWorldInverse);
  uRoofMatrix.value.copy(renderRoofReflection.tex);
  wetReflBuf.set(renderer.domElement.width || 1, renderer.domElement.height || 1);
  const nearRoof = above < 80;
  const scale = nearRoof ? (pace.tier === 0 ? 0.36 : pace.tier === 1 ? 0.52 : 0.72) : pace.roofScale;
  const roofMax = nearRoof ? (pace.tier === 0 ? 300 : pace.tier === 1 ? 420 : 560) : pace.roofMax;
  const tw = Math.max(180, Math.min(roofMax, wetReflBuf.x * scale | 0));
  const th = Math.max(110, Math.min((roofMax * 0.62) | 0, wetReflBuf.y * scale | 0));
  if (roofReflect.width !== tw || roofReflect.height !== th) roofReflect.setSize(tw, th);
  const showGround = __bus.ground.visible;
  const showRoads = __bus.roads.visible;
  const showRain = __bus.rain.visible;
  const showSplash = __bus.splash.visible;
  const roofList = renderRoofReflection.meshes;
  const hiddenRoofs = renderRoofReflection._roofs || (renderRoofReflection._roofs = []);
  const hiddenWalkers = renderRoofReflection._walkers || (renderRoofReflection._walkers = []);
  hiddenRoofs.length = 0;
  hiddenWalkers.length = 0;
  const shadows = renderer.shadowMap.needsUpdate;
  const su = __bus.sky.material.uniforms;
  const prevViewX = su.uView.value.x;
  const prevViewY = su.uView.value.y;
  if (!renderRoofReflection.inv) renderRoofReflection.inv = new THREE.Matrix4();
  renderRoofReflection.inv.copy(su.uInvVP.value);
  if (!renderRoofReflection.skyPos) renderRoofReflection.skyPos = new THREE.Vector3();
  renderRoofReflection.skyPos.copy(__bus.sky.position);
  const prev = renderer.getRenderTarget();
  // Only the sky and what stands on the roofs. The mirrored eye is inside a
  // block, and drawing the rooms there washes the puddle out to city lights.
  // That eye also looks up at the undersides, which the sun never reaches, so
  // a tank renders black and the tar swallows it. Give the kit its own colour
  // for this pass only. The main view is restored before it draws.
  if (!renderRoofReflection.kitMats) {
    const mats = [];
    const seen = new Set();
    scene.traverse(function (obj) {
      if (!obj.userData || !obj.userData.kit || obj.userData.kit === "scaffold") return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let mi = 0; mi < list.length; mi++) {
        const m = list[mi];
        if (!m || !m.emissive || seen.has(m)) continue;
        seen.add(m);
        mats.push(m);
      }
    });
    renderRoofReflection.kitMats = mats;
  }
  const kitMats = renderRoofReflection.kitMats;
  let kitOverridden = false;
  let samplersHeld = false;
  let rendered = false;
  try {
    __bus.ground.visible = false;
    __bus.roads.visible = false;
    __bus.rain.visible = false;
    __bus.splash.visible = false;
    for (let i = 0; i < roofList.length; i++) {
      if (!roofList[i].visible) continue;
      hiddenRoofs.push(roofList[i]);
      roofList[i].visible = false;
    }
    for (let wi = 0; wi < __bus.walkers.length; wi++) {
      if (!__bus.walkers[wi].visible) continue;
      hiddenWalkers.push(__bus.walkers[wi]);
      __bus.walkers[wi].visible = false;
    }
    for (let wi = 0; wi < __bus.keepers.length; wi++) {
      if (!__bus.keepers[wi].visible) continue;
      hiddenWalkers.push(__bus.keepers[wi]);
      __bus.keepers[wi].visible = false;
    }
    renderer.shadowMap.needsUpdate = false;
    su.uView.value.set(tw, th);
    wetReflCam.projectionMatrixInverse.copy(wetReflCam.projectionMatrix).invert();
    su.uInvVP.value.multiplyMatrices(wetReflCam.matrixWorld, wetReflCam.projectionMatrixInverse);
    __bus.sky.position.copy(wetReflCam.position);
    for (let mi = 0; mi < kitMats.length; mi++) {
      const m = kitMats[mi];
      if (!m.userData.reflE) m.userData.reflE = { r: m.emissive.r, g: m.emissive.g, b: m.emissive.b, i: m.emissiveIntensity };
      const src = m.color;
      m.emissive.setRGB(src.r * 0.55 + 0.07, src.g * 0.5 + 0.06, src.b * 0.42 + 0.05);
      m.emissiveIntensity = 0.62;
    }
    kitOverridden = true;
    if (!renderRoofReflection.lit) {
      renderRoofReflection.lit = true;
      if (__bus.hemi) __bus.hemi.layers.enable(2);
      sun.layers.enable(2);
      fill.layers.enable(2);
    }
    wetReflCam.layers.set(2);
    holdMirrorSamplers();
    samplersHeld = true;
    renderer.setRenderTarget(roofReflect);
    renderer.clear();
    renderer.render(scene, wetReflCam);
    rendered = true;
  } finally {
    renderer.setRenderTarget(prev);
    if (samplersHeld) releaseMirrorSamplers();
    if (kitOverridden) {
      for (let mi = 0; mi < kitMats.length; mi++) {
        const m = kitMats[mi];
        const e = m.userData.reflE;
        if (e) {
          m.emissive.setRGB(e.r, e.g, e.b);
          m.emissiveIntensity = e.i;
        }
      }
    }
    renderer.shadowMap.needsUpdate = shadows;
    __bus.sky.position.copy(renderRoofReflection.skyPos);
    su.uView.value.set(prevViewX, prevViewY);
    su.uInvVP.value.copy(renderRoofReflection.inv);
    __bus.ground.visible = showGround;
    __bus.roads.visible = showRoads;
    __bus.rain.visible = showRain;
    __bus.splash.visible = showSplash;
    for (let i = 0; i < hiddenRoofs.length; i++) hiddenRoofs[i].visible = true;
    for (let wi = 0; wi < hiddenWalkers.length; wi++) hiddenWalkers[wi].visible = true;
  }
  if (rendered) {
    uRoofReflOn.value = roofOn;
    renderRoofReflection.plane = planeY;
    renderRoofReflection.anchor.copy(camera.position);
    renderRoofReflection.quat.copy(camera.quaternion);
  } else {
    uRoofReflOn.value = 0;
  }
}

function bodyLightChunk(wrapK, wrapB, fill) {
  const wk = wrapK.toFixed(2);
  const wb = wrapB.toFixed(2);
  const fl = fill.toFixed(2);
  const lines = [
    "if (uBodyActive > 0.5) {",
    "  float bodyScale = mix(0.28, 1.0, 1.0 - smoothstep(14.0, 28.0, vBodyWorld.y)) * RECIPROCAL_PI;",
    "  vec3 bodyNn = normalize(vBodyN);",
    "  vec3 bodyAcc = vec3(0.0);",
    "  for (int bOnce = 0; bOnce < 1; bOnce++) {"
  ];
  for (let i = 0; i < BODY_LIGHT_N; i++) {
    lines.push(
      "    { float reach = uBodyReach[" + i + "];",
      "      if (reach <= 0.001) break;",
      "      vec3 toL = uBodyPos[" + i + "] - vBodyWorld;",
      "      float d2 = dot(toL, toL);",
      "      if (d2 < reach * reach) {",
      "        float invD = inversesqrt(max(d2, 1e-8));",
      "        float t = 1.0 - (d2 * invD) / reach;",
      "        float atten = t * (0.91 * sqrt(t) + 0.09);",
      "        float wrap = clamp(dot(bodyNn, toL * invD) * " + wk + " + " + wb + ", 0.0, 1.0);",
      "        bodyAcc += uBodyCol[" + i + "] * ((wrap + " + fl + ") * atten);",
      "      }",
      "    }"
    );
  }
  lines.push(
    "  }",
    "  reflectedLight.directDiffuse += bodyAcc * bodyScale * material.diffuseColor;",
    "}"
  );
  return lines.join("\n");
}

function quietLightShader(shader, shaped) {
  shader.uniforms.uBodyPos = bodyLight.posU;
  shader.uniforms.uBodyCol = bodyLight.colU;
  shader.uniforms.uBodyReach = bodyLight.reachU;
  shader.uniforms.uBodyActive = bodyLight.activeU;
  const chunk = (shaped === "figure" || shaped === "prop") ? BODY_LIGHT_FIGURE : shaped ? BODY_LIGHT_FORM : BODY_LIGHT_SOFT;
  if (shader.fragmentShader.indexOf("uBodyPos") < 0) {
    const next = shader.fragmentShader.replace(
      "#include <lights_fragment_begin>",
      QUIET_LIGHTS + "\n" + chunk
    );
    if (next === shader.fragmentShader) return;
    shader.fragmentShader = BODY_LIGHT_DECL + "\n" + next;
  }
  if (shader.vertexShader.indexOf("vBodyWorld") < 0) {
    shader.vertexShader = BODY_LIGHT_DECL + "\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      BODY_LIGHT_VERT + "\n#include <project_vertex>"
    );
  }
}

// A thread is a fraction of a world-metre cell, matching the wall flow
// (about 15 cm between columns, about a centimetre across). Mesh UVs are
// not used: a bus side and a crate face would otherwise stretch one streak
// to the size of the whole panel.
function bodyFlowLayer(scale, shift, gate, width, speed) {
  return [
    "{",
    "float col = floor(ax * " + scale + " + " + shift + ");",
    "float h = wetHash(vec2(col, " + shift + "));",
    "float u = fract(ax * " + scale + " + " + shift + ");",
    "float center = 0.18 + h * 0.64;",
    "float sway = (wetNoise(vec2(col * 0.37, yy * 0.55)) - 0.5) * 0.04;",
    "float line = smoothstep(" + width + ", " + width + " * 0.35, abs(u - center - sway));",
    "line *= step(" + gate + ", h);",
    "float phase = fract(uWetTime * " + speed + " + yy * 0.42 + h * 9.0);",
    "float head = smoothstep(0.04, 0.0, phase);",
    "float tail = smoothstep(0.5, 0.02, phase);",
    "flow = max(flow, line * (0.42 + tail * 0.28 + head * 0.45));",
    "}"
  ].join("\n");
}

function bodyFlowChunk() {
  return [
    "sgRun = 0.0;",
    "if (sgRain > 0.02) {",
    "  float sgSkin = 1.0 - smoothstep(0.75, 0.9, sgDry);",
    "  float wallRun = 0.0;",
    "  float ax = 0.0;",
    "  float yy = 0.0;",
    "  float flow = 0.0;",
    "  float sgWall = 1.0 - smoothstep(0.28, 0.78, abs(sgN.y));",
    "  if (sgWall > 0.02) {",
    "    vec3 sgSide = normalize(cross(vec3(0.0, 1.0, 0.0), sgN));",
    "    ax = dot(vBodyWorld, sgSide);",
    "    yy = vBodyWorld.y;",
    "    flow = 0.0;",
    bodyFlowLayer("6.5", "0.4", "0.74", "0.085", "0.48"),
    bodyFlowLayer("14.0", "3.1", "0.88", "0.055", "0.85"),
    "    wallRun = flow * sgWall;",
    "  }",
    "  vec3 sgDown = vec3(-sgN.x, 0.0, -sgN.z);",
    "  float sgDl = length(sgDown);",
    "  sgDown = mix(vec3(0.0, 0.0, 1.0), sgDown / max(sgDl, 0.0001), step(0.12, sgDl));",
    "  vec3 sgAcross = normalize(cross(vec3(0.0, 1.0, 0.0), sgDown));",
    "  ax = dot(vBodyWorld, sgAcross);",
    "  yy = dot(vBodyWorld, sgDown);",
    "  flow = 0.0;",
    bodyFlowLayer("6.5", "2.2", "0.78", "0.09", "0.32"),
    bodyFlowLayer("14.0", "5.4", "0.9", "0.06", "0.55"),
    "  float sgSheet = smoothstep(0.22, 0.62, abs(sgN.y));",
    "  sgRun = clamp(max(wallRun, flow * sgSheet), 0.0, 1.0) * sgRain * sgSkin;",
    "  diffuseColor.rgb *= mix(1.0, 0.62, sgRun);",
    "  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.24), sgRun * 0.85);",
    "}"
  ].join("\n");
}

// The bead's bump has to wait until `normal` exists. In r128 that is after
// the metalness chunk, so this is a second splice, still in world metres.
function bodyFlowNormal() {
  return [
    "if (sgRun > 0.02) {",
    "  vec3 sgBn = normalize(vBodyN);",
    "  vec3 sgBump = cross(vec3(0.0, 1.0, 0.0), sgBn);",
    "  float sgBl = length(sgBump);",
    "  sgBump = mix(vec3(1.0, 0.0, 0.0), sgBump / max(sgBl, 0.0001), step(0.2, sgBl));",
    "  float sgWob = wetNoise(vec2(vBodyWorld.x * 6.0, vBodyWorld.y * 1.4 + uWetTime * 0.35)) - 0.5;",
    "  normal = normalize(normal + mat3(viewMatrix) * sgBump * sgWob * sgRun * 0.08);",
    "}"
  ].join("\n");
}

function bodyFlowSheen() {
  return [
    "if (sgRun > 0.05) {",
    "  float sgHead = smoothstep(0.72, 0.94, sgRun);",
    "  gl_FragColor.rgb = mix(gl_FragColor.rgb, sgFilm, sgRun * (0.1 + sgFres * 0.16));",
    "  gl_FragColor.rgb += vec3(0.74, 0.82, 0.88) * sgHead * (0.04 + sgFres * 0.08) * sgRain;",
    "}"
  ].join("\n");
}

function streetGradeParts(kind) {
  const ride = kind === "ride";
  const glass = kind === "glass";
  const prop = kind === "prop";
  const sunLo = ride ? 0.62 : glass ? 0.78 : prop ? 0.84 : 0.8;
  const sunHi = ride ? 1.42 : glass ? 1.06 : prop ? 1.08 : 1.06;
  const nightK = ride ? 0.3 : glass ? 0.26 : prop ? 0.58 : 0.52;
  const wetK = ride ? 0.62 : glass ? 0.7 : prop ? 0.86 : 0.84;
  // Wet paint stays satin. 0.16 was a mirror on the bonnet; glass only
  // eases a little because the pane is already smooth.
  const wetRough = ride ? 0.42 : glass ? 0.18 : prop ? 0.58 : 0.62;
  const sheenF = ride ? 0.18 : glass ? 0.28 : prop ? 0.06 : 0.035;
  const sheenUp = ride ? 0.08 : glass ? 0.06 : prop ? 0.03 : 0.025;
  const glint = ride ? 0.1 : glass ? 0.04 : prop ? 0.02 : 0.01;
  const specPow = ride ? "10.0" : glass ? "18.0" : prop ? "28.0" : "48.0";
  const nightBlue = (ride || glass) ? "0.75" : prop ? "0.28" : "0.32";
  const flow = (ride || glass) ? bodyFlowChunk() : "";
  const form = (ride || glass) ? "" : prop ? [
    "float sgDown = clamp(-sgN.y, 0.0, 1.0);",
    "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.76, 0.7), sgDown * 0.45);"
  ].join("\n") : [
    "float sgDown = clamp(-sgN.y, 0.0, 1.0);",
    "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.64, 0.56), sgDown * 0.82);",
    "float sgSole = smoothstep(0.72, 0.22, vBodyWorld.y);",
    "diffuseColor.rgb *= mix(1.0, 0.72, sgSole * smoothstep(0.2, -0.45, sgN.y));",
    "diffuseColor.rgb *= mix(1.0, 1.05, sgUp * sgDay);"
  ].join("\n");
  const albedo = [
    "{",
    "float sgDark = clamp(uDark, 0.0, 1.0);",
    "float sgRain = max(clamp(uRain, 0.0, 1.0), clamp(uWet, 0.0, 1.0));",
    "float sgHaze = clamp(uHaze, 0.0, 1.0);",
    "float sgDay = 1.0 - sgDark;",
    "vec3 sgN = normalize(vBodyN);",
    "vec3 sgSun = normalize(uSunDir);",
    "float sgWrap = clamp(dot(sgN, sgSun) * 0.75 + 0.25, 0.0, 1.0);",
    "float sgVis = smoothstep(-0.06, 0.22, sgSun.y) * (1.0 - sgRain * 0.82) * (1.0 - uMarket * 0.85);",
    "float sgDusk = smoothstep(0.64, 0.74, uClock) * (1.0 - smoothstep(0.8, 0.9, uClock));",
    "vec3 sgWarm = mix(vec3(1.02, 0.97, 0.9), vec3(1.12, 0.68, 0.4), clamp(sgDusk + smoothstep(0.42, 0.04, sgSun.y) * 0.7, 0.0, 1.0));",
    "vec3 sgShade = mix(vec3(0.8, 0.88, 1.0), vec3(0.72, 0.78, 0.86), sgRain);",
    "vec3 sgTint = mix(sgShade, sgWarm, sgWrap);",
    "sgTint = mix(sgTint, vec3(0.84, 0.86, 0.88), sgHaze * 0.7);",
    "float sgGain = mix(" + sunLo.toFixed(2) + ", " + sunHi.toFixed(2) + ", sgWrap);",
    "diffuseColor.rgb *= mix(vec3(1.0), sgTint * sgGain, clamp(sgDay * sgVis + sgHaze * 0.2, 0.0, 1.0));",
    "diffuseColor.rgb *= mix(1.0, " + nightK.toFixed(2) + ", sgDark * (1.0 - uMarket * 0.45));",
    "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.78, 0.98), sgDark * " + nightBlue + ");",
    "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 0.76, 0.46), uMarket * 0.4);",
    "float sgUp = clamp(sgN.y, 0.0, 1.0);",
    "diffuseColor.rgb *= mix(1.0, " + wetK.toFixed(2) + ", sgRain * (0.6 + 0.4 * sgUp));",
    "float sgL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));",
    "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(sgL) * vec3(0.84, 0.88, 0.92), sgHaze * 0.4);",
    (ride || glass) ? "float sgDry = roughnessFactor;" : "",
    "roughnessFactor = mix(roughnessFactor, min(roughnessFactor, " + wetRough.toFixed(2) + "), sgRain * (0.4 + 0.6 * sgUp) * (1.0 - clamp(metalnessFactor, 0.0, 1.0) * 0.5));",
    flow,
    form,
    "}"
  ].join("\n");
  const sheen = [
    "{",
    "float sgRain = max(clamp(uRain, 0.0, 1.0), clamp(uWet, 0.0, 1.0));",
    "float sgDark = clamp(uDark, 0.0, 1.0);",
    "vec3 sgN = normalize(vBodyN);",
    "vec3 sgV = normalize(cameraPosition - vBodyWorld);",
    "float sgFres = pow(1.0 - clamp(dot(sgN, sgV), 0.0, 1.0), 2.2);",
    "float sgUp = clamp(sgN.y, 0.0, 1.0);",
    "float sgNight = clamp(uWetNight, 0.0, 1.0);",
    "vec3 sgFilm = mix(vec3(0.66, 0.74, 0.82), pow(max(uWetCol, vec3(0.001)), vec3(0.55)), 0.45);",
    "sgFilm = mix(sgFilm, sgFilm * vec3(0.56, 0.66, 0.82), sgNight);",
    "float sgMetal = clamp(metalnessFactor, 0.0, 1.0);",
    "float sgCover = sgRain * (sgFres * " + sheenF.toFixed(2) + " + sgUp * " + sheenUp.toFixed(2) + ") * (1.0 - sgMetal * 0.45);",
    "gl_FragColor.rgb = mix(gl_FragColor.rgb, sgFilm, clamp(sgCover, 0.0, 0.5));",
    "vec3 sgSun = normalize(uSunDir);",
    "float sgVis = smoothstep(-0.02, 0.18, sgSun.y) * (1.0 - sgRain * 0.85) * (1.0 - sgDark);",
    "float sgSpec = pow(max(dot(sgN, sgSun), 0.0), " + specPow + ");",
    "gl_FragColor.rgb += vec3(1.0, 0.94, 0.82) * sgSpec * sgVis * " + glint.toFixed(2) + " * (1.0 - sgMetal * 0.55);",
    streetGradeReflect(kind),
    (ride || glass) ? bodyFlowSheen() : "",
    "}"
  ].join("\n");
  return { albedo: albedo, sheen: sheen };
}

// Paint and glass take the same wet mirror as the carriageway. A bonnet
// facing the sky picks up more of it than a door, and a miss stays on the film.
function streetGradeReflect(kind) {
  if (kind !== "ride" && kind !== "glass") return "";
  // The wet mirror used to cover most of a bonnet (up-weight 0.88, cap 0.74).
  // Keep a thin film at the edges and a quieter sky on the roof.
  const fresW = kind === "glass" ? "0.46" : "0.22";
  const upW = kind === "glass" ? "0.16" : "0.24";
  const cap = kind === "glass" ? "0.36" : "0.3";
  const gleam = kind === "glass" ? "0.14" : "0.08";
  return [
    "float sgGloss = 1.0 - clamp(roughnessFactor, 0.0, 1.0);",
    "float sgGleam = pow(sgFres, 1.55) * sgRain * (0.1 + 0.7 * sgNight) * (0.28 + 0.72 * sgGloss);",
    "gl_FragColor.rgb += vec3(0.8, 0.88, 0.94) * sgGleam * " + gleam + ";",
    "float sgDistFade = 1.0 - smoothstep(60.0, 140.0, length(cameraPosition - vBodyWorld));",
    "if (sgRain > 0.02 && uWetReflOn > 0.01 && sgDistFade > 0.01) {",
    "  vec4 sgMirror = uWetMatrix * vec4(vBodyWorld, 1.0);",
    "  if (sgMirror.w > 0.001) {",
    "    vec2 sgSuv = sgMirror.xy / sgMirror.w;",
    "    sgSuv += vec2(sin(vBodyWorld.x * 2.6 + uWetTime * 1.7), sin(vBodyWorld.z * 2.2 + uWetTime * 1.3)) * 0.004;",
    "    float sgIn = smoothstep(0.0, 0.06, sgSuv.x) * smoothstep(0.0, 0.06, sgSuv.y);",
    "    sgIn *= smoothstep(0.0, 0.06, 1.0 - sgSuv.x) * smoothstep(0.0, 0.06, 1.0 - sgSuv.y);",
    "    if (sgIn > 0.02) {",
    "      vec3 sgRefl = texture2D(uWetRefl, clamp(sgSuv, vec2(0.0), vec2(1.0))).rgb;",
    "      vec3 sgWet = pow(max(uWetCol, vec3(0.001)), vec3(0.5));",
    "      sgRefl = mix(sgRefl, sgWet, 0.12 * sgNight);",
    "      float sgFace = smoothstep(0.04, 0.7, sgUp);",
    "      float sgMix = sgRain * clamp(uWetReflOn, 0.0, 1.0) * sgDistFade * (sgFres * " + fresW + " + sgFace * " + upW + ") * (0.42 + 0.58 * sgGloss) * sgIn;",
    "      gl_FragColor.rgb = mix(gl_FragColor.rgb, sgRefl, clamp(sgMix, 0.0, " + cap + "));",
    "    }",
    "  }",
    "}"
  ].join("\n");
}

function streetGradeShader(shader, kind) {
  if (!kind || shader.fragmentShader.indexOf("sgDark") >= 0) return;
  if (shader.fragmentShader.indexOf("vBodyN") < 0) return;
  if (shader.fragmentShader.indexOf("#include <metalnessmap_fragment>") < 0) return;
  const parts = streetGradeParts(kind);
  const mirror = kind === "ride" || kind === "glass";
  const su = __bus.sky.material.uniforms;
  shader.uniforms.uDark = su.uDark;
  shader.uniforms.uHaze = su.uHaze;
  shader.uniforms.uRain = su.uRain;
  shader.uniforms.uMarket = su.uMarket;
  shader.uniforms.uSunDir = su.uSunDir;
  shader.uniforms.uClock = su.uClock;
  shader.uniforms.uWet = uWet;
  shader.uniforms.uWetCol = uWetCol;
  shader.uniforms.uWetNight = uWetNight;
  if (mirror) {
    shader.uniforms.uWetRefl = uWetRefl;
    shader.uniforms.uWetMatrix = uWetMatrix;
    shader.uniforms.uWetReflOn = uWetReflOn;
    shader.uniforms.uWetTime = uWetTime;
  }
  // Only declare uniforms that are not already present. Wet film and roof
  // hooks inject the same names; a second declaration fails the program.
  const need = [];
  const have = shader.fragmentShader;
  const add = function (name, line) {
    if (have.indexOf(name) < 0) need.push(line);
  };
  add("uDark", "uniform float uDark;");
  add("uHaze", "uniform float uHaze;");
  add("uRain", "uniform float uRain;");
  add("uMarket", "uniform float uMarket;");
  add("uSunDir", "uniform vec3 uSunDir;");
  add("uClock", "uniform float uClock;");
  add("uWet", "uniform float uWet;");
  add("uWetCol", "uniform vec3 uWetCol;");
  add("uWetNight", "uniform float uWetNight;");
  if (mirror) {
    add("uWetRefl", "uniform sampler2D uWetRefl;");
    add("uWetMatrix", "uniform mat4 uWetMatrix;");
    add("uWetReflOn", "uniform float uWetReflOn;");
    add("uWetTime", "uniform float uWetTime;");
  }
  const decl = need.join("\n") + (mirror && have.indexOf("wetHash") < 0 ? "\n" + VEHICLE_FLOW_DECL : "");
  let frag = decl + "\n" + shader.fragmentShader
    .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n" + parts.albedo)
    .replace("#include <fog_fragment>", parts.sheen + "\n#include <fog_fragment>");
  if (mirror) {
    frag = frag.replace(
      "#include <normal_fragment_maps>",
      "#include <normal_fragment_maps>\n" + bodyFlowNormal()
    );
  }
  shader.fragmentShader = frag;
}

// Shop interiors. A tube hangs near 2.1 m. The fill is warm, falls with
// distance from that height, and darkens in contact and on down faces so
// the room is not a flat glow.
function shopInteriorShader(shader) {
  if (shader.fragmentShader.indexOf("shopDark") >= 0) return;
  if (shader.fragmentShader.indexOf("vBodyWorld") < 0) return;
  shader.uniforms.uDark = __bus.sky.material.uniforms.uDark;
  if (shader.fragmentShader.indexOf("uniform float uDark") < 0) {
    shader.fragmentShader = "uniform float uDark;\n" + shader.fragmentShader;
  }
  const lines = [
    "float shopDark = clamp(uDark, 0.0, 1.0);",
    "if (shopDark > 0.12) {",
    "  float shopY = vBodyWorld.y;",
    "  float shopFall = 1.0 - smoothstep(1.15, 2.35, abs(shopY - 2.05));",
    "  float shopLive = 0.0;",
    "  if (uBodyActive > 0.5 && shopFall > 0.001) {",
    "    for (int sOnce = 0; sOnce < 1; sOnce++) {"
  ];
  for (let si = 0; si < BODY_LIGHT_N; si++) {
    lines.push(
      "      { float sr = uBodyReach[" + si + "];",
      "        if (sr <= 0.001) break;",
      "        float srIn = sr * 0.45;",
      "        vec3 sdv = uBodyPos[" + si + "] - vBodyWorld;",
      "        float sd2 = dot(sdv, sdv);",
      "        if (sd2 < srIn * srIn) {",
      "          float sm = 1.0 - sqrt(sd2) / max(srIn, 0.001);",
      "          shopLive = max(shopLive, sm * min(1.0, dot(uBodyCol[" + si + "], vec3(0.4, 0.5, 0.4))));",
      "        }",
      "      }"
    );
  }
  lines.push(
    "    }",
    "  }",
    "  vec3 shopN = normalize(vBodyN);",
    "  float shopUp = clamp(shopN.y, 0.0, 1.0);",
    "  float shopDown = clamp(-shopN.y, 0.0, 1.0);",
    "  float shopContact = smoothstep(0.55, 0.18, shopY) * (0.35 + shopDown * 0.65);",
    "  float shopCavity = shopDown * 0.55 + shopContact * 0.7;",
    "  float shopWrap = mix(0.35, 1.0, shopUp);",
    "  vec3 shopWarm = vec3(1.12, 0.92, 0.68);",
    "  float shopK = shopDark * shopLive * shopFall * shopWrap * (1.0 - shopCavity * 0.72);",
    "  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * shopWarm, shopK * 0.55);",
    "  diffuseColor.rgb *= mix(1.0, 0.62, shopCavity * shopDark);",
    "}"
  );
  const next = shader.fragmentShader.replace(
    "#include <metalnessmap_fragment>",
    "#include <metalnessmap_fragment>\n" + lines.join("\n")
  );
  if (next !== shader.fragmentShader) shader.fragmentShader = next;
}

function quietBodyLight(mat) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData.quietBody) return;
  const ud = mat.userData;
  const em = mat.emissive;
  const glowing = em && (em.r + em.g + em.b) > 0.05;
  if (!ud.streetGrade && !ud.wetWall && !ud.wetFloor && !ud.wetRoof && !ud.wetFilm && !ud.paneRain && !glowing) {
    ud.streetGrade = "prop";
  }
  mat.userData.quietBody = 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const grade = mat.userData.streetGrade || "";
  const shop = !!ud.shopInterior;
  mat.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : "") + "|quietBody" + (grade ? "|sky" + grade : "") + (shop ? "|shop" : "");
  };
  mat.onBeforeCompile = function (shader) {
    if (prev) prev.call(this, shader);
    quietLightShader(shader, grade === "figure" || grade === "prop" ? grade : (grade === "ride" || grade === "glass"));
    if (grade) streetGradeShader(shader, grade);
    if (shop) shopInteriorShader(shader);
  };
}

function fillBodyLights(now, dt) {
  if (fillBodyLights.slots && ((typeof __bus.runPaused === "function" && __bus.runPaused()) || (typeof __bus.run !== "undefined" && __bus.run && __bus.run.sheet))) return;
  const tNow = now || 0;
  const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
  const first = !fillBodyLights.slots;
  const fadeRate = first ? 1 : (1 - Math.exp(-step * 6.5));
  const slots = fillBodyLights.slots || (fillBodyLights.slots = Array.from({ length: BODY_LIGHT_N }, function (_, idx) {
    return {
      id: null,
      x: 0, y: -40, z: 0,
      r: 0, g: 0, b: 0,
      reach: 0,
      curI: 0,
      phase: idx * 1.93
    };
  }));
  const lampList = fillBodyLights.lamps || (fillBodyLights.lamps = __bus.lamps.map(function (lamp, idx) {
    return { id: "l" + idx, lamp: lamp, w: lamp.userData.worldPos ? lamp.userData.worldPos.clone() : lamp.getWorldPosition(new THREE.Vector3()) };
  }));
  if (!fillBodyLights.shopGrid) {
    const grid = new Map();
    const cell = 12;
    for (let i = 0; i < __bus.shopPosts.length; i++) {
      const p = __bus.shopPosts[i];
      const spec = __bus.SHOP_KIND[p.kind] || {};
      const sx = (p.mouthX != null ? p.mouthX : p.x) + (p.fx || 0) * 0.38;
      const sz = (p.mouthZ != null ? p.mouthZ : p.z) + (p.fz || 0) * 0.38;
      const c = new THREE.Color(spec.tube || 0xffe2b8);
      const ck = __bus.gridKey2D(Math.floor(sx / cell), Math.floor(sz / cell));
      let bucket = grid.get(ck);
      if (!bucket) grid.set(ck, bucket = []);
      bucket.push({
        id: "s" + i,
        kind: p.kind,
        dim: !!spec.dim,
        x: sx - SHEAR_K * sz, y: 2.05, z: sz,
        r: c.r, g: c.g, b: c.b,
        phase: (i * 1.37) % 6.2832
      });
    }
    fillBodyLights.shopGrid = grid;
    fillBodyLights.shopCell = cell;
  }
  const fx = __bus.walkMode ? __bus.walkX : camera.position.x;
  const fy = __bus.walkMode ? (__bus.roofStay ? (__bus.roofStay.y + 1.7) : 1.7) : camera.position.y;
  const fz = __bus.walkMode ? __bus.walkZ : camera.position.z;
  const lit = __bus.lightAmount();
  const inAlley = !!__bus.walkMode && !__bus.roofStay;
  if (!fillBodyLights.tubeGrid) {
    const tGrid = new Map();
    const tCell = 14;
    const tList = __bus.dressAlleys.tubeLights || [];
    for (let i = 0; i < tList.length; i++) {
      const t = tList[i];
      const ck = __bus.gridKey2D(Math.floor(t.x / tCell), Math.floor(t.z / tCell));
      let bucket = tGrid.get(ck);
      if (!bucket) tGrid.set(ck, bucket = []);
      bucket.push(t);
    }
    fillBodyLights.tubeGrid = tGrid;
    fillBodyLights.tubeCell = tCell;
    const bGrid = new Map();
    const bCell = 16;
    for (let i = 0; i < __bus.outerSignLights.length; i++) {
      const s = __bus.outerSignLights[i];
      const ck = __bus.gridKey2D(Math.floor(s.x / bCell), Math.floor(s.z / bCell));
      let bucket = bGrid.get(ck);
      if (!bucket) bGrid.set(ck, bucket = []);
      bucket.push(s);
    }
    fillBodyLights.signGrid = bGrid;
    fillBodyLights.signCell = bCell;
  }
  const assigned = fillBodyLights.assigned || (fillBodyLights.assigned = new Array(BODY_LIGHT_N).fill(null));
  const needScan = first
    || fillBodyLights.scanT == null
    || (tNow - fillBodyLights.scanT) >= 0.12
    || Math.hypot(fx - (fillBodyLights.scanX || 0), fz - (fillBodyLights.scanZ || 0)) > 0.65
    || Math.abs(lit - (fillBodyLights.scanLit || 0)) > 0.03
    || fillBodyLights.scanAlley !== inAlley;
  if (needScan) {
    fillBodyLights.scanT = tNow;
    fillBodyLights.scanX = fx;
    fillBodyLights.scanZ = fz;
    fillBodyLights.scanLit = lit;
    fillBodyLights.scanAlley = inAlley;
    const pool = fillBodyLights.pool || (fillBodyLights.pool = []);
    let poolN = 0;
    function makeCand(id, x, y, z, r, g, b, intensity, reach, score) {
      let c = pool[poolN];
      if (!c) c = pool[poolN] = { id: "", x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, intensity: 0, reach: 0, score: 0 };
      poolN++;
      c.id = id; c.x = x; c.y = y; c.z = z;
      c.r = r; c.g = g; c.b = b;
      c.intensity = intensity; c.reach = reach; c.score = score;
      return c;
    }
    const cmpScore = fillBodyLights.cmpScore || (fillBodyLights.cmpScore = function (a, b) { return a.score - b.score; });
    const held = Object.create(null);
    for (let i = 0; i < BODY_LIGHT_N; i++) {
      if (slots[i].id) held[slots[i].id] = 1;
    }

    // 1) Active street lamps & instanced alley ceiling fluorescent tubes
    const candLamps = fillBodyLights.candLamps || (fillBodyLights.candLamps = []);
    candLamps.length = 0;
    for (let i = 0; i < lampList.length; i++) {
      const item = lampList[i];
      const lamp = item.lamp;
      if (lamp.intensity < 0.02) continue;
      const dx = item.w.x - fx, dz = item.w.z - fz;
      const d = Math.hypot(dx, dz);
      const maxD = lamp.userData.nightOnly ? 46 : 32;
      if (d > maxD) continue;
      const gain = lamp.userData.nightOnly
        ? Math.min(1.35, Math.sqrt(lamp.intensity) * 0.42)
        : Math.min(1.65, Math.sqrt(lamp.intensity) * 0.96);
      const reach = Math.min(lamp.userData.nightOnly ? 22 : 15, Math.max(7, (lamp.distance || 22) * 0.58));
      candLamps.push(makeCand(
        item.id, item.w.x, item.w.y, item.w.z,
        lamp.color.r, lamp.color.g, lamp.color.b,
        gain, reach, d - (held[item.id] ? 2.4 : 0)
      ));
    }
    if (fy < 20) {
      const tGrid = fillBodyLights.tubeGrid;
      const tCell = fillBodyLights.tubeCell;
      const ix0 = Math.floor(fx / tCell), iz0 = Math.floor(fz / tCell);
      const tubeLevel = 0.28 + lit * 0.72 + __bus.wxNow.rain * 0.16;
      const maxTubeD = inAlley ? 20 : 24;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const list = tGrid.get(__bus.gridKey2D(ix0 + dx, iz0 + dz));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const t = list[i];
            const d = Math.hypot(t.x - fx, t.z - fz);
            if (d >= maxTubeD) continue;
            const hum = 0.94 + 0.06 * Math.sin(tNow * 14.0 + t.phase);
            candLamps.push(makeCand(
              t.id, t.x, t.y, t.z,
              t.r, t.g, t.b,
              tubeLevel * t.gain * hum,
              8.5 + lit * 3.2 + __bus.wxNow.rain * 1.4,
              d + 1.5 - (held[t.id] ? 2.2 : 0)
            ));
          }
        }
      }
    }
    if (candLamps.length > 1) candLamps.sort(cmpScore);

    // 2) Nearby open storefronts (matching live SHOP_HOURS & trade tube color)
    const candShops = fillBodyLights.candShops || (fillBodyLights.candShops = []);
    candShops.length = 0;
    if (fy < 24) {
      const sGrid = fillBodyLights.shopGrid;
      const sCell = fillBodyLights.shopCell;
      const ix0 = Math.floor(fx / sCell), iz0 = Math.floor(fz / sCell);
      const shopBase = (0.34 + lit * 0.86 + __bus.wxNow.rain * 0.14) * (inAlley ? 1.0 : 0.7);
      const maxShopD = inAlley ? 22 : 28;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const list = sGrid.get(__bus.gridKey2D(ix0 + dx, iz0 + dz));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            if (!__bus.shopOpenNow(s.kind)) continue;
            const d = Math.hypot(s.x - fx, s.z - fz);
            if (d >= maxShopD) continue;
            const hum = 0.95 + 0.05 * Math.sin(tNow * 19.0 + s.phase) * Math.sin(tNow * 6.1 + s.phase);
            const gain = shopBase * (s.dim ? 0.62 : 1.0) * hum;
            candShops.push(makeCand(
              s.id, s.x, s.y, s.z,
              s.r, s.g, s.b,
              gain, 8.5 + lit * 3.8 + __bus.wxNow.rain * 1.2,
              d - (held[s.id] ? 2.2 : 0)
            ));
          }
        }
      }
      if (lit > 0.12) {
        const bGrid = fillBodyLights.signGrid;
        const bCell = fillBodyLights.signCell;
        const bix = Math.floor(fx / bCell), biz = Math.floor(fz / bCell);
        const signScale = (lit - 0.12) / 0.88 * (0.55 + __bus.wxNow.rain * 0.22);
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const list = bGrid.get(__bus.gridKey2D(bix + dx, biz + dz));
            if (!list) continue;
            for (let i = 0; i < list.length; i++) {
              const s = list[i];
              const d = Math.hypot(s.x - fx, s.z - fz);
              if (d >= 26) continue;
              candShops.push(makeCand(
                s.id, s.x, s.y, s.z,
                s.r, s.g, s.b,
                s.gain * signScale, 10.5 + lit * 3.5,
                d + 3.0 - (held[s.id] ? 2.0 : 0)
              ));
            }
          }
        }
      }
      if (candShops.length > 1) candShops.sort(cmpScore);
    }

    // 3) Currently-lit lower/mid-floor apartment windows (synced with winMat shader)
    const candWins = fillBodyLights.candWins || (fillBodyLights.candWins = []);
    candWins.length = 0;
    const winGlow = Math.max(0, Math.min(1, (lit - 0.08) / 0.64));
    const winSmooth = winGlow * winGlow * (3 - 2 * winGlow);
    if (winSmooth > 0.02 && fy < 26) {
      const ix0 = Math.floor(fx / __bus.WIN_LIGHT_CELL), iz0 = Math.floor(fz / __bus.WIN_LIGHT_CELL);
      const maxWinD = inAlley ? 18 : 24;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const list = __bus.winLightGrid.get(__bus.gridKey2D(ix0 + dx, iz0 + dz));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const w = list[i];
            if (w.flicker > 0.7 && Math.sin(tNow * (0.08 + w.flicker * 0.12) + w.phase * 3.7) > 0.55) continue;
            const d = Math.hypot(w.x - fx, w.z - fz, (w.y - fy) * 0.55);
            if (d >= maxWinD) continue;
            let pulse = 0.98 + 0.02 * Math.sin(tNow * 0.2 + w.phase);
            if (w.mood > 1.5) pulse = Math.sin(tNow * 2.4 + w.phase) > 0.72 ? 0.45 : 1.0;
            else if (w.mood > 0.5) pulse = 0.94 + 0.06 * Math.sin(tNow * 0.3 + w.phase);
            const gain = winSmooth * w.gain * pulse * (0.48 + __bus.darkness * 0.56);
            if (gain < 0.04) continue;
            candWins.push(makeCand(
              w.id, w.x, w.y, w.z,
              w.r, w.g, w.b,
              gain, 7.5 + __bus.darkness * 3.5 + __bus.wxNow.rain * 1.0,
              d - (held[w.id] ? 2.0 : 0)
            ));
          }
        }
      }
      if (candWins.length > 1) candWins.sort(cmpScore);
    }

    // Cap active local lights around the camera (4 on low tier, 6 on mid/high) so
    // unused shader slots early-out via `if (reach > 0.001)` on every fragment.
    const activeLightCap = Math.min(BODY_LIGHT_N, pace.tier === 0 ? 4 : 6);
    const desired = fillBodyLights.desired || (fillBodyLights.desired = []);
    desired.length = 0;
    const picked = Object.create(null);
    function takeFrom(list, cap) {
      let n = 0;
      for (let i = 0; i < list.length && n < cap && desired.length < activeLightCap; i++) {
        if (picked[list[i].id]) continue;
        picked[list[i].id] = 1;
        desired.push(list[i]);
        n++;
      }
    }
    takeFrom(candLamps, inAlley ? 2 : 4);
    takeFrom(candShops, inAlley ? 3 : 1);
    takeFrom(candWins, inAlley ? 1 : 1);
    if (desired.length < activeLightCap) {
      const rest = fillBodyLights.rest || (fillBodyLights.rest = []);
      rest.length = 0;
      for (let i = 0; i < candLamps.length; i++) if (!picked[candLamps[i].id]) rest.push(candLamps[i]);
      for (let i = 0; i < candShops.length; i++) if (!picked[candShops[i].id]) rest.push(candShops[i]);
      for (let i = 0; i < candWins.length; i++) if (!picked[candWins[i].id]) rest.push(candWins[i]);
      if (rest.length > 1) rest.sort(cmpScore);
      takeFrom(rest, activeLightCap - desired.length);
    }

    // Keep existing slot assignments so lights stay stable and cross-fade cleanly.
    const wantById = Object.create(null);
    for (let i = 0; i < desired.length; i++) wantById[desired[i].id] = desired[i];
    const used = Object.create(null);
    for (let i = 0; i < BODY_LIGHT_N; i++) assigned[i] = null;
    for (let i = 0; i < BODY_LIGHT_N; i++) {
      const id = slots[i].id;
      if (id && wantById[id]) {
        assigned[i] = wantById[id];
        used[id] = 1;
      }
    }
    for (let i = 0; i < BODY_LIGHT_N; i++) {
      if (assigned[i]) continue;
      for (let j = 0; j < desired.length; j++) {
        if (!used[desired[j].id]) {
          assigned[i] = desired[j];
          used[desired[j].id] = 1;
          break;
        }
      }
    }
  }

  let outN = 0;
  for (let i = 0; i < BODY_LIGHT_N; i++) {
    const slot = slots[i];
    const want = assigned[i];
    if (!want || want.id !== slot.id) {
      slot.curI += (0 - slot.curI) * Math.min(1, fadeRate * 1.8);
      if (slot.curI < 0.02 || first) {
        slot.curI = 0;
        if (want) {
          slot.id = want.id;
          slot.x = want.x; slot.y = want.y; slot.z = want.z;
          slot.r = want.r; slot.g = want.g; slot.b = want.b;
          slot.reach = want.reach;
          slot.curI = first ? want.intensity : 0;
        } else {
          slot.id = null;
          slot.reach = 0;
        }
      }
    } else {
      slot.x = want.x; slot.y = want.y; slot.z = want.z;
      slot.r += (want.r - slot.r) * fadeRate;
      slot.g += (want.g - slot.g) * fadeRate;
      slot.b += (want.b - slot.b) * fadeRate;
      slot.reach += (want.reach - slot.reach) * fadeRate;
      slot.curI += (want.intensity - slot.curI) * fadeRate;
    }
    if (slot.id && slot.curI >= 0.008 && slot.reach > 0.001) {
      bodyLight.pos[outN].set(slot.x, slot.y, slot.z);
      bodyLight.col[outN].setRGB(slot.r * slot.curI, slot.g * slot.curI, slot.b * slot.curI);
      bodyLight.reach[outN] = slot.reach;
      outN++;
    }
  }
  for (let i = outN; i < BODY_LIGHT_N; i++) {
    bodyLight.pos[i].set(0, -40, 0);
    bodyLight.col[i].setRGB(0, 0, 0);
    bodyLight.reach[i] = 0;
  }
  bodyLight.activeU.value = outN;
}

function markQuiet(root) {
  const skip = new Set();
  __bus.roads.traverse(function (obj) {
    const mats = obj.material;
    if (!mats) return;
    const list = Array.isArray(mats) ? mats : [mats];
    for (let i = 0; i < list.length; i++) skip.add(list[i]);
  });
  root.traverse(function (obj) {
    let p = obj;
    while (p) {
      if (p === __bus.roads) return;
      p = p.parent;
    }
    const mats = obj.material;
    if (!mats) return;
    const list = Array.isArray(mats) ? mats : [mats];
    for (let i = 0; i < list.length; i++) {
      if (!skip.has(list[i])) quietBodyLight(list[i]);
    }
  });
}

    this.context.expose({
      bindFx: { get: () => bindFx, enumerable: true, configurable: true },
      applyTexGrade: { get: () => applyTexGrade, enumerable: true, configurable: true },
      syncFxGrade: { get: () => syncFxGrade, enumerable: true, configurable: true },
      fxGateGlsl: { get: () => fxGateGlsl, enumerable: true, configurable: true },
      holdMirrorSamplers: { get: () => holdMirrorSamplers, enumerable: true, configurable: true },
      releaseMirrorSamplers: { get: () => releaseMirrorSamplers, enumerable: true, configurable: true },
      attachWetFloor: { get: () => attachWetFloor, enumerable: true, configurable: true },
      attachWetWall: { get: () => attachWetWall, enumerable: true, configurable: true },
      attachWallFlow: { get: () => attachWallFlow, enumerable: true, configurable: true },
      attachWetFilm: { get: () => attachWetFilm, enumerable: true, configurable: true },
      attachWetRoof: { get: () => attachWetRoof, enumerable: true, configurable: true },
      attachBoxTile: { get: () => attachBoxTile, enumerable: true, configurable: true },
      attachSheetSoffit: { get: () => attachSheetSoffit, enumerable: true, configurable: true },
      attachTriTile: { get: () => attachTriTile, enumerable: true, configurable: true },
      attachPotClay: { get: () => attachPotClay, enumerable: true, configurable: true },
      attachCylTile: { get: () => attachCylTile, enumerable: true, configurable: true },
      attachPlaneAspect: { get: () => attachPlaneAspect, enumerable: true, configurable: true },
      attachFrameRim: { get: () => attachFrameRim, enumerable: true, configurable: true },
      attachFacadeStain: { get: () => attachFacadeStain, enumerable: true, configurable: true },
      attachStreetSoot: { get: () => attachStreetSoot, enumerable: true, configurable: true },
      attachPaneRain: { get: () => attachPaneRain, enumerable: true, configurable: true },
      quietLightShader: { get: () => quietLightShader, enumerable: true, configurable: true },
      streetGradeShader: { get: () => streetGradeShader, enumerable: true, configurable: true },
      shopInteriorShader: { get: () => shopInteriorShader, enumerable: true, configurable: true },
      quietBodyLight: { get: () => quietBodyLight, enumerable: true, configurable: true },
      fillBodyLights: { get: () => fillBodyLights, enumerable: true, configurable: true },
      markQuiet: { get: () => markQuiet, enumerable: true, configurable: true },
      renderWetReflection: { get: () => renderWetReflection, enumerable: true, configurable: true },
      renderRoofReflection: { get: () => renderRoofReflection, enumerable: true, configurable: true },
      sun: { get: () => sun, set: (v) => { sun = v; }, enumerable: true, configurable: true },
      fill: { get: () => fill, set: (v) => { fill = v; }, enumerable: true, configurable: true },
      flashLamp: { get: () => flashLamp, set: (v) => { flashLamp = v; }, enumerable: true, configurable: true },
      sectionPlane: { get: () => sectionPlane, set: (v) => { sectionPlane = v; }, enumerable: true, configurable: true },
      floorPlane: { get: () => floorPlane, set: (v) => { floorPlane = v; }, enumerable: true, configurable: true },
      clips: { get: () => clips, set: (v) => { clips = v; }, enumerable: true, configurable: true },
      wetReflect: { get: () => wetReflect, set: (v) => { wetReflect = v; }, enumerable: true, configurable: true },
      roofReflect: { get: () => roofReflect, set: (v) => { roofReflect = v; }, enumerable: true, configurable: true },
      mirrorBlank: { get: () => mirrorBlank, set: (v) => { mirrorBlank = v; }, enumerable: true, configurable: true },
      bodyLight: { get: () => bodyLight, set: (v) => { bodyLight = v; }, enumerable: true, configurable: true },
      uWet: { get: () => uWet, set: (v) => { uWet = v; }, enumerable: true, configurable: true },
      uWetCol: { get: () => uWetCol, set: (v) => { uWetCol = v; }, enumerable: true, configurable: true },
      uWetTime: { get: () => uWetTime, set: (v) => { uWetTime = v; }, enumerable: true, configurable: true },
      uWetNight: { get: () => uWetNight, set: (v) => { uWetNight = v; }, enumerable: true, configurable: true },
      uRoadNight: { get: () => uRoadNight, set: (v) => { uRoadNight = v; }, enumerable: true, configurable: true },
      uStreetOn: { get: () => uStreetOn, set: (v) => { uStreetOn = v; }, enumerable: true, configurable: true },
      uBeamGain: { get: () => uBeamGain, set: (v) => { uBeamGain = v; }, enumerable: true, configurable: true },
      uWetRes: { get: () => uWetRes, set: (v) => { uWetRes = v; }, enumerable: true, configurable: true },
      uWetReflOn: { get: () => uWetReflOn, set: (v) => { uWetReflOn = v; }, enumerable: true, configurable: true },
      uWetRefl: { get: () => uWetRefl, set: (v) => { uWetRefl = v; }, enumerable: true, configurable: true },
      uWetMatrix: { get: () => uWetMatrix, set: (v) => { uWetMatrix = v; }, enumerable: true, configurable: true },
      uRoofReflOn: { get: () => uRoofReflOn, set: (v) => { uRoofReflOn = v; }, enumerable: true, configurable: true },
      uRoofPlane: { get: () => uRoofPlane, set: (v) => { uRoofPlane = v; }, enumerable: true, configurable: true },
      uRoofMatrix: { get: () => uRoofMatrix, set: (v) => { uRoofMatrix = v; }, enumerable: true, configurable: true },
      uRoofRefl: { get: () => uRoofRefl, set: (v) => { uRoofRefl = v; }, enumerable: true, configurable: true },
      uFxGrade: { get: () => uFxGrade, set: (v) => { uFxGrade = v; }, enumerable: true, configurable: true },
      uFxWalk: { get: () => uFxWalk, set: (v) => { uFxWalk = v; }, enumerable: true, configurable: true },
      uFxVP: { get: () => uFxVP, set: (v) => { uFxVP = v; }, enumerable: true, configurable: true },
      uWallMask: { get: () => uWallMask, set: (v) => { uWallMask = v; }, enumerable: true, configurable: true },
      WET_DECL: { get: () => WET_DECL, set: (v) => { WET_DECL = v; }, enumerable: true, configurable: true },
      WET_VERT: { get: () => WET_VERT, set: (v) => { WET_VERT = v; }, enumerable: true, configurable: true },
      lotKeepGlsl: { get: () => lotKeepGlsl, enumerable: true, configurable: true },
      wetSurfaceChunk: { get: () => wetSurfaceChunk, enumerable: true, configurable: true },
      WET_GLINT: { get: () => WET_GLINT, set: (v) => { WET_GLINT = v; }, enumerable: true, configurable: true },
      BODY_LIGHT_N: { get: () => BODY_LIGHT_N, set: (v) => { BODY_LIGHT_N = v; }, enumerable: true, configurable: true },
      QUIET_LIGHTS: { get: () => QUIET_LIGHTS, set: (v) => { QUIET_LIGHTS = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      bindFx,
      applyTexGrade,
      syncFxGrade,
      fxGateGlsl,
      holdMirrorSamplers,
      releaseMirrorSamplers,
      attachWetFloor,
      attachWetWall,
      attachWallFlow,
      attachWetFilm,
      attachWetRoof,
      attachBoxTile,
      attachSheetSoffit,
      attachTriTile,
      attachPotClay,
      attachCylTile,
      attachPlaneAspect,
      attachFrameRim,
      attachFacadeStain,
      attachStreetSoot,
      attachPaneRain,
      quietLightShader,
      streetGradeShader,
      shopInteriorShader,
      quietBodyLight,
      fillBodyLights,
      markQuiet,
      renderWetReflection,
      renderRoofReflection
    };
    Object.defineProperties(this, {
      sun: { get: () => sun, set: (v) => { sun = v; }, enumerable: true, configurable: true },
      fill: { get: () => fill, set: (v) => { fill = v; }, enumerable: true, configurable: true },
      flashLamp: { get: () => flashLamp, set: (v) => { flashLamp = v; }, enumerable: true, configurable: true },
      sectionPlane: { get: () => sectionPlane, set: (v) => { sectionPlane = v; }, enumerable: true, configurable: true },
      floorPlane: { get: () => floorPlane, set: (v) => { floorPlane = v; }, enumerable: true, configurable: true },
      clips: { get: () => clips, set: (v) => { clips = v; }, enumerable: true, configurable: true },
      wetReflect: { get: () => wetReflect, set: (v) => { wetReflect = v; }, enumerable: true, configurable: true },
      roofReflect: { get: () => roofReflect, set: (v) => { roofReflect = v; }, enumerable: true, configurable: true },
      mirrorBlank: { get: () => mirrorBlank, set: (v) => { mirrorBlank = v; }, enumerable: true, configurable: true },
      bodyLight: { get: () => bodyLight, set: (v) => { bodyLight = v; }, enumerable: true, configurable: true },
      uWet: { get: () => uWet, set: (v) => { uWet = v; }, enumerable: true, configurable: true },
      uWetCol: { get: () => uWetCol, set: (v) => { uWetCol = v; }, enumerable: true, configurable: true },
      uWetTime: { get: () => uWetTime, set: (v) => { uWetTime = v; }, enumerable: true, configurable: true },
      uWetNight: { get: () => uWetNight, set: (v) => { uWetNight = v; }, enumerable: true, configurable: true },
      uRoadNight: { get: () => uRoadNight, set: (v) => { uRoadNight = v; }, enumerable: true, configurable: true },
      uStreetOn: { get: () => uStreetOn, set: (v) => { uStreetOn = v; }, enumerable: true, configurable: true },
      uBeamGain: { get: () => uBeamGain, set: (v) => { uBeamGain = v; }, enumerable: true, configurable: true },
      uWetRes: { get: () => uWetRes, set: (v) => { uWetRes = v; }, enumerable: true, configurable: true },
      uWetReflOn: { get: () => uWetReflOn, set: (v) => { uWetReflOn = v; }, enumerable: true, configurable: true },
      uWetRefl: { get: () => uWetRefl, set: (v) => { uWetRefl = v; }, enumerable: true, configurable: true },
      uWetMatrix: { get: () => uWetMatrix, set: (v) => { uWetMatrix = v; }, enumerable: true, configurable: true },
      uRoofReflOn: { get: () => uRoofReflOn, set: (v) => { uRoofReflOn = v; }, enumerable: true, configurable: true },
      uRoofPlane: { get: () => uRoofPlane, set: (v) => { uRoofPlane = v; }, enumerable: true, configurable: true },
      uRoofMatrix: { get: () => uRoofMatrix, set: (v) => { uRoofMatrix = v; }, enumerable: true, configurable: true },
      uRoofRefl: { get: () => uRoofRefl, set: (v) => { uRoofRefl = v; }, enumerable: true, configurable: true },
      uFxGrade: { get: () => uFxGrade, set: (v) => { uFxGrade = v; }, enumerable: true, configurable: true },
      uFxWalk: { get: () => uFxWalk, set: (v) => { uFxWalk = v; }, enumerable: true, configurable: true },
      uFxVP: { get: () => uFxVP, set: (v) => { uFxVP = v; }, enumerable: true, configurable: true },
      uWallMask: { get: () => uWallMask, set: (v) => { uWallMask = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {

scene.add(new THREE.HemisphereLight(0xc4ccc8, 0x3a342c, 0.62));
sun = new THREE.DirectionalLight(0xf2e2cc, 0.72);
sun.position.set(-80, 140, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(tier === 0 ? 512 : 1024, tier === 0 ? 512 : 1024);
sun.shadow.bias = -0.00045;
sun.shadow.normalBias = 0.035;
sun.shadow.camera.left = -210; sun.shadow.camera.right = 210;
sun.shadow.camera.top = 170; sun.shadow.camera.bottom = -170;
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 520;
sun.target.position.set(SITE_W / 2 + SHEAR * 0.5, 12, SITE_D / 2);
scene.add(sun.target);
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);
fill = new THREE.DirectionalLight(0x8aa4b8, 0.28);
fill.position.set(120, 40, -80);
scene.add(fill);
flashLamp = new THREE.AmbientLight(0xdfe7ff, 0);
scene.add(flashLamp);

sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), SITE_D + 8);
floorPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), ROOF_H + 4);
clips = [sectionPlane, floorPlane];
      },
      // Stage 1
      () => {
uWet = { value: 0 };
uWetCol = { value: new THREE.Color(0xb7c2ca) };
uWetTime = { value: 0 };
uWetNight = { value: 0 };
uRoadNight = { value: 0 };
// Same switch as the carriageway bulbs: night, rain, and the market.
uStreetOn = { value: 0 };
uBeamGain = { value: 1.15 };
uWetRes = { value: new THREE.Vector2(1, 1) };
uWetReflOn = { value: 0 };
// View mode keeps the wet road outside the wall, and draws the alleys dry.
// Walk and cat put the threads back, and only on the surfaces inside the frame.
uFxGrade = { value: 0.5 };
uFxWalk = { value: 0 };
uFxVP = { value: new THREE.Matrix4() };
uWallMask = { value: __bus.makeWallMaskTex() };
texGradeWalk = -1;
wetReflect = new THREE.WebGLRenderTarget(handset ? 384 : 640, handset ? 216 : 360, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBFormat,
  depthBuffer: true,
  stencilBuffer: false
});
wetReflect.texture.encoding = THREE.sRGBEncoding;
uWetRefl = { value: wetReflect.texture };
// The mirror pass draws into this target. A wet surface that still samples
// the same texture forms a feedback loop, and the driver drops the draw.
mirrorBlank = new THREE.DataTexture(new Uint8Array([18, 22, 28]), 1, 1, THREE.RGBFormat);
mirrorBlank.magFilter = THREE.LinearFilter;
mirrorBlank.minFilter = THREE.LinearFilter;
mirrorBlank.needsUpdate = true;
uWetMatrix = { value: new THREE.Matrix4() };
// One mirror follows the roof under the view. It carries the sky and the
// tanks, aerials, stair huts and lines that stand on that roof.
uRoofReflOn = { value: 0 };
uRoofPlane = { value: 12 };
uRoofMatrix = { value: new THREE.Matrix4() };
roofReflect = new THREE.WebGLRenderTarget(handset ? 320 : 480, handset ? 180 : 270, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBFormat,
  depthBuffer: true,
  stencilBuffer: false
});
roofReflect.texture.encoding = THREE.sRGBEncoding;
uRoofRefl = { value: roofReflect.texture };
WET_DECL = [
  "varying vec3 vWetN;",
  "varying vec3 vWetV;",
  "varying vec3 vWetWorld;",
  "uniform mat4 uWetMatrix;",
  "uniform float uWet;",
  "uniform vec3 uWetCol;",
  "uniform float uWetTime;",
  "uniform float uWetNight;",
  "uniform sampler2D uWetRefl;",
  "uniform vec2 uWetRes;",
  "uniform float uWetReflOn;",
  "uniform float uFxGrade;",
  "uniform float uFxWalk;",
  "uniform mat4 uFxVP;",
  "uniform sampler2D uWallMask;",
  "float wetPud;",
  "float wetRip;",
  "vec2 wetRp;",
  "float wetHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
  "vec2 wetHash2(vec2 p){float n=wetHash(p);return vec2(n,wetHash(p+n*17.13));}",
  "float wetNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(wetHash(i),wetHash(i+vec2(1.0,0.0)),f.x),mix(wetHash(i+vec2(0.0,1.0)),wetHash(i+vec2(1.0,1.0)),f.x),f.y);}",
  "float wetFbm(vec2 p){float v=0.0;float a=0.5;for(int i=0;i<3;i++){v+=a*wetNoise(p);p=p*2.03+17.1;a*=0.5;}return v;}",
  // Expanding rings in world cells, the same idea as the night-street reference.
  "vec2 wetRipple(vec2 p,float t){vec2 n=vec2(0.0);vec2 c0=floor(p);for(int j=-1;j<=1;j++){for(int i=-1;i<=1;i++){vec2 c=c0+vec2(float(i),float(j));vec2 h=wetHash2(c);vec2 pos=c+h;float tt=fract(t*0.8+h.x*7.3+h.y*3.1);vec2 d=p-pos;float dl=length(d);float x=dl-tt*1.1;float w=exp(-x*x*90.0)*(1.0-tt)*(1.0-tt)*sin(x*38.0);n+=d/(dl+0.0001)*w;}}return n;}",
  ""
].join("\n");
WET_VERT = [
  "vec4 wetWorld = modelMatrix * vec4(transformed, 1.0);",
  "vWetWorld = wetWorld.xyz;",
  "vWetN = normalize(mat3(modelMatrix) * objectNormal);",
  "vWetV = cameraPosition - wetWorld.xyz;"
].join("\n");
WET_GLINT = [
  "vec3 wetN = normalize(vWetN);",
  "vec3 wetV = normalize(vWetV);",
  "float ndv = clamp(dot(wetN, wetV), 0.0, 1.0);",
  "float fres = pow(1.0 - ndv, 3.0);",
  "float wetNight = clamp(uWetNight, 0.0, 1.0);",
  "float face = smoothstep(0.2, 0.75, wetN.y);",
  // Same weights as the night-street mirror: a puddle reflects even when
  // you are looking down, and a graze picks up still more of the street.
  "float wetDistFade = 1.0 - smoothstep(uFxWalk > 0.5 ? 55.0 : 120.0, uFxWalk > 0.5 ? 125.0 : 185.0, length(vWetV));",
  "float cover = mix(0.22, 0.92, wetPud) * (0.35 + 0.65 * fres + 0.25);",
  "cover *= face * clamp(uWet, 0.0, 1.0) * clamp(uWetReflOn, 0.0, 1.0) * lotKeep * fxSpec * wetDistFade;",
  "if (cover > 0.001) {",
  // The mirror was sampled with the screen pixel, so the picture rode with
  // the lens. Project this point of the pavement through the mirrored camera
  // and the reflection turns with the angle of incidence.
  "  vec4 mirrorCoord = uWetMatrix * vec4(vWetWorld, 1.0);",
  "  if (mirrorCoord.w > 0.001) {",
  "  vec2 bend = clamp(wetRp, vec2(-1.4), vec2(1.4)) * (0.006 + wetPud * 0.012);",
  "  vec2 suv = mirrorCoord.xy / mirrorCoord.w + bend;",
  "  float bl = mix(0.012, 0.003, wetPud);",
  "  vec3 refl = texture2D(uWetRefl, suv).rgb;",
  "  if (uFxGrade > 0.75) {",
  "    refl *= 0.5;",
  "    refl += texture2D(uWetRefl, suv + vec2(0.0, bl)).rgb * 0.25;",
  "    refl += texture2D(uWetRefl, suv - vec2(0.0, bl)).rgb * 0.25;",
  "  }",
  "  vec3 wetRef = pow(max(uWetCol, vec3(0.001)), vec3(mix(0.48, 0.55, wetNight)));",
  "  refl = mix(refl, wetRef, 0.12 * wetNight);",
  "  vec3 lit = gl_FragColor.rgb;",
  "  gl_FragColor.rgb = mix(lit, refl, clamp(cover, 0.0, 0.84));",
  // The mirror pass hides the carriageway, so a lamp pool never appears in
  // the reflection. Put the direct light back on top of the wet street.
  "  vec3 spill = max(lit - max(refl, vec3(0.12)), vec3(0.0));",
  "  gl_FragColor.rgb += spill * wetNight * 0.45;",
  "  }",
  "}"
].join("\n");
// Same puddle weights as the street. The mirror is only true on the storey
// it was drawn for; other roofs take the sky along the reflected view.
ROOF_SKY = [
  "uniform sampler2D uRoofRefl;",
  "uniform mat4 uRoofMatrix;",
  "uniform float uRoofReflOn;",
  "uniform float uRoofPlane;",
  "uniform float uClock;",
  "uniform float uDark;",
  "uniform float uBowl;",
  "uniform float uHaze;",
  "uniform float uRain;",
  "uniform float uMarket;",
  "uniform vec3 uSunDir;",
  "vec3 roofFilm(vec3 x){",
  "  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);",
  "}",
  "vec3 roofSky(vec3 dir){",
  "  float up = clamp(dir.y, 0.0, 1.0);",
  "  float dark = clamp(uDark, 0.0, 1.0);",
  "  float rain = clamp(uRain, 0.0, 1.0);",
  "  float haze = clamp(uHaze, 0.0, 1.0);",
  "  vec3 zenith = mix(vec3(0.20, 0.40, 0.66), vec3(0.012, 0.018, 0.042), dark);",
  "  vec3 horiz = mix(vec3(0.78, 0.84, 0.90), vec3(0.028, 0.034, 0.052), dark);",
  "  float dry = (1.0 - rain) * (1.0 - haze * 0.35);",
  "  float dawn = smoothstep(0.167, 0.28, uClock) * (1.0 - smoothstep(0.32, 0.46, uClock));",
  "  float dusk = smoothstep(0.64, 0.72, uClock) * (1.0 - smoothstep(0.76, 0.833, uClock));",
  "  zenith = mix(zenith, vec3(0.25, 0.34, 0.52), dawn * dry);",
  "  horiz = mix(horiz, vec3(0.95, 0.52, 0.28), dawn * dry);",
  "  zenith = mix(zenith, vec3(0.16, 0.16, 0.32), dusk * dry);",
  "  horiz = mix(horiz, vec3(0.82, 0.34, 0.16), dusk * dry);",
  "  zenith = mix(zenith, mix(vec3(0.42, 0.50, 0.58), vec3(0.020, 0.028, 0.040), dark), haze);",
  "  horiz = mix(horiz, mix(vec3(0.62, 0.68, 0.74), vec3(0.040, 0.048, 0.058), dark), haze);",
  "  zenith = mix(zenith, mix(vec3(0.13, 0.16, 0.20), vec3(0.012, 0.016, 0.03), dark), rain);",
  "  horiz = mix(horiz, mix(vec3(0.34, 0.38, 0.42), vec3(0.018, 0.024, 0.040), dark), rain);",
  "  horiz = mix(horiz, vec3(0.62, 0.24, 0.10), uMarket);",
  "  zenith = mix(zenith, vec3(0.03, 0.015, 0.035), uMarket);",
  "  zenith = mix(zenith, zenith * vec3(0.34, 0.32, 0.40), uBowl);",
  "  horiz = mix(horiz, horiz * vec3(0.55, 0.52, 0.60), uBowl);",
  "  float reach = mix(0.08, 0.42, clamp(haze * 0.9 + rain * 0.35, 0.0, 1.0));",
  "  vec3 col = mix(horiz, zenith, smoothstep(0.0, max(reach, 0.02), up));",
  "  vec3 sunDir = normalize(uSunDir);",
  "  float sunDot = max(dot(dir, sunDir), 0.0);",
  "  float sunVis = smoothstep(-0.02, 0.16, sunDir.y) * (1.0 - rain) * (1.0 - uMarket * 0.8);",
  "  col += vec3(0.78, 0.84, 0.90) * pow(sunDot, 22.0) * smoothstep(0.04, 0.42, up) * (1.0 - dark) * rain * 0.38;",
  "  col += mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.48, 0.18), smoothstep(0.45, 0.02, sunDir.y)) * pow(sunDot, mix(48.0, 18.0, haze)) * sunVis * mix(0.32, 0.12, haze);",
  "  col = roofFilm(max(col, 0.0));",
  "  return pow(col, vec3(0.4545));",
  "}"
].join("\n");
// World-space wear on the tar. The packed slabs share one colour, so a clean
// black read as a new membrane. Dirt sits in patches a hand-span across, the
// grit is a couple of centimetres, and the broad tone only drifts.
ROOF_GRIME = [
  "float roofTop = smoothstep(0.32, 0.8, vWetN.y);",
  "vec2 rw = vWetWorld.xz;",
  "float tone = wetNoise(rw * 0.55 + 2.0);",
  "float soot = smoothstep(0.62, 0.9, wetNoise(rw * 3.4));",
  "float dust = smoothstep(0.66, 0.92, wetNoise(rw * 5.2 + 19.0));",
  "float moss = smoothstep(0.78, 0.95, wetNoise(rw * 4.4 + 41.0));",
  "float rust = smoothstep(0.8, 0.96, wetNoise(vec2(rw.x * 11.0, rw.y * 2.4) + 8.0));",
  "float fine = wetNoise(rw * 16.0 + 3.0);",
  "float grit = wetHash(floor(rw * 42.0));",
  "vec3 aged = gl_FragColor.rgb;",
  "aged *= mix(0.9, 1.06, tone);",
  "aged *= mix(0.82, 1.1, fine);",
  "aged = mix(aged, aged * vec3(0.62, 0.56, 0.5), soot * 0.55);",
  "aged = mix(aged, vec3(0.5, 0.44, 0.34), dust * 0.35);",
  "aged = mix(aged, vec3(0.28, 0.32, 0.16), moss * 0.28);",
  "aged = mix(aged, vec3(0.48, 0.26, 0.12), rust * 0.28);",
  "aged *= mix(0.88, 1.08, grit);",
  "float lime = step(0.994, wetHash(floor(rw * 36.0 + 5.0)));",
  "aged = mix(aged, vec3(0.72, 0.68, 0.56), lime * 0.5);",
  "float mend = step(0.96, wetHash(floor(rw * 2.4)));",
  "aged = mix(aged, aged * vec3(0.72, 0.76, 0.8), mend * 0.35);",
  "gl_FragColor.rgb = mix(gl_FragColor.rgb * vec3(0.72, 0.68, 0.64), aged, roofTop);"
].join("\n");
ROOF_GLINT = [
  "vec3 wetN = normalize(vWetN);",
  "vec3 wetV = normalize(vWetV);",
  "float ndv = clamp(dot(wetN, wetV), 0.0, 1.0);",
  "float fres = pow(1.0 - ndv, 3.0);",
  "float wetNight = clamp(uWetNight, 0.0, 1.0);",
  "float face = smoothstep(0.2, 0.75, wetN.y);",
  // A black tar roof is darker than the carriageway, so the same puddle
  // weights vanish from above. Keep the graze, and let a downward look
  // still catch the sky.
  "float cover = mix(0.38, 0.94, wetPud) * (0.62 + 0.38 * fres + 0.16);",
  "cover *= face * clamp(uWet, 0.0, 1.0);",
  "if (cover > 0.001) {",
  "  vec3 nrm = normalize(vec3(wetRp.x, 1.0, wetRp.y));",
  "  vec3 refl = roofSky(reflect(-normalize(wetV), nrm));",
  "  if (uRoofReflOn > 0.01) {",
  "    float roofDistFade = 1.0 - smoothstep(uFxWalk > 0.5 ? 45.0 : 115.0, uFxWalk > 0.5 ? 115.0 : 175.0, length(vWetV));",
  "    float band = (1.0 - smoothstep(0.8, 4.0, abs(vWetWorld.y - uRoofPlane))) * clamp(uRoofReflOn, 0.0, 1.0) * roofDistFade;",
  "    vec4 mirrorCoord = uRoofMatrix * vec4(vWetWorld, 1.0);",
  "    if (band > 0.04 && mirrorCoord.w > 0.001) {",
  "      vec2 bend = clamp(wetRp, vec2(-1.4), vec2(1.4)) * (0.0016 + wetPud * 0.003);",
  "      vec2 suv = mirrorCoord.xy / mirrorCoord.w + bend;",
  "      float bl = mix(0.0022, 0.0006, wetPud);",
  "      vec3 mirror = texture2D(uRoofRefl, suv).rgb;",
  "      if (uFxGrade > 0.75) {",
  "        mirror *= 0.5;",
  "        mirror += texture2D(uRoofRefl, suv + vec2(0.0, bl)).rgb * 0.25;",
  "        mirror += texture2D(uRoofRefl, suv - vec2(0.0, bl)).rgb * 0.25;",
  "      }",
  "      vec3 wetRef = pow(max(uWetCol, vec3(0.001)), vec3(mix(0.48, 0.55, wetNight)));",
      "      mirror = mix(mirror, wetRef, 0.12 * wetNight);",
      "      refl = mix(refl, mirror, band);",
      "    }",
      "  }",
      "  vec3 lit = gl_FragColor.rgb;",
      "  gl_FragColor.rgb = mix(lit, refl, clamp(cover, 0.0, 0.84));",
      "}"
].join("\n");
      },
      // Stage 2
      () => {
// Rain on an outside wall or a blade sign. Threads are a centimetre or two wide,
// and a short bead slides down each one. Shop interiors stay dry. Floors keep their puddles.
DRIP_DECL = [
  "varying vec3 vWetN;",
  "varying vec3 vWetV;",
  "varying vec3 vWetWorld;",
  "uniform float uWet;",
  "uniform vec3 uWetCol;",
  "uniform float uWetTime;",
  "uniform float uWetNight;",
  "uniform float uFxGrade;",
  "uniform float uFxWalk;",
  "uniform mat4 uFxVP;",
  "float wetPud;",
  "float wetHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
  "float wetNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(wetHash(i),wetHash(i+vec2(1.0,0.0)),f.x),mix(wetHash(i+vec2(0.0,1.0)),wetHash(i+vec2(1.0,1.0)),f.x),f.y);}",
  ""
].join("\n");
DRIP_CHUNK = dripSurfaceChunk();
DRIP_SHEEN = [
  "float drip = clamp(wetPud, 0.0, 1.0);",
  "float soak = wetK * wallFace;",
  "if (soak > 0.02) {",
  "  vec3 dN = normalize(vWetN);",
  "  vec3 dV = normalize(vWetV);",
  "  float fres = pow(1.0 - clamp(dot(dN, dV), 0.0, 1.0), 2.0);",
  "  float night = clamp(uWetNight, 0.0, 1.0);",
  "  vec3 film = mix(vec3(0.64, 0.73, 0.8), pow(max(uWetCol, vec3(0.001)), vec3(0.5)), 0.42);",
  "  film = mix(film, film * vec3(0.55, 0.64, 0.72), night);",
  "  vec3 lit = gl_FragColor.rgb;",
  "  gl_FragColor.rgb = mix(lit, film, fres * soak * 0.32 * fxSpec);",
  "  if (drip > 0.04) {",
  "    float head = smoothstep(0.7, 0.94, drip);",
  "    gl_FragColor.rgb = mix(gl_FragColor.rgb, film, drip * (0.16 + fres * 0.3) * fxSpec);",
  "    gl_FragColor.rgb += vec3(0.82, 0.9, 0.94) * head * fres * 0.2 * soak * fxSpec;",
  "  }",
  "}"
].join("\n");
DRIP_VERT = [
  "#ifdef USE_INSTANCING",
  "  vec4 wetWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);",
  "  vWetN = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * objectNormal));",
  "#else",
  "  vec4 wetWorld = modelMatrix * vec4(transformed, 1.0);",
  "  vWetN = normalize(mat3(modelMatrix) * objectNormal);",
  "#endif",
  "vWetWorld = wetWorld.xyz;",
  "vWetV = cameraPosition - wetWorld.xyz;"
].join("\n");
WALL_FLOW_CHUNK = wallFlowChunk();
WALL_FLOW_SHEEN = [
  "float soak = wetK * wallFace;",
  "if (soak > 0.02) {",
  "  vec3 dN = normalize(vWetN);",
  "  vec3 dV = normalize(vWetV);",
  "  float fres = pow(1.0 - clamp(dot(dN, dV), 0.0, 1.0), 2.0);",
  "  float night = clamp(uWetNight, 0.0, 1.0);",
  "  vec3 film = mix(vec3(0.66, 0.74, 0.8), pow(max(uWetCol, vec3(0.001)), vec3(0.5)), 0.4);",
  "  film = mix(film, film * vec3(0.52, 0.62, 0.72), night);",
  "  gl_FragColor.rgb = mix(gl_FragColor.rgb, film, fres * soak * 0.42 * fxSpec);",
  "  if (wetPud > 0.08) {",
  "    float head = smoothstep(0.78, 0.96, wetPud);",
  "    gl_FragColor.rgb = mix(gl_FragColor.rgb, film, wetPud * fres * 0.16 * fxSpec);",
  "    gl_FragColor.rgb += vec3(0.72, 0.8, 0.86) * head * fres * 0.12 * soak * fxSpec;",
  "  }",
  "}"
].join("\n");
PANE_DECL = [
  "varying vec3 vWetN;",
  "varying vec3 vWetV;",
  "varying vec3 vWetWorld;",
  "uniform mat4 uWetMatrix;",
  "uniform float uWet;",
  "uniform vec3 uWetCol;",
  "uniform float uWetTime;",
  "uniform float uWetNight;",
  "uniform sampler2D uWetRefl;",
  "uniform float uWetReflOn;",
  "float paneBead;",
  "float paneTrail;",
  "vec2 paneBend;",
  "float wetHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
  ""
].join("\n");
      },
      // Stage 3
      () => {
// Roof children are born when the player steps onto a deck, and leave with them.

// Planar mirror of the street, the same idea as the night-rain reference:
// the city is drawn once from under the pavement, then the wet floor samples it.
wetReflCam = new THREE.PerspectiveCamera();
wetReflNormal = new THREE.Vector3(0, 1, 0);
wetReflPos = new THREE.Vector3(0, 0.22, 0);
wetReflView = new THREE.Vector3();
wetReflLook = new THREE.Vector3();
wetReflTarget = new THREE.Vector3();
wetReflUp = new THREE.Vector3();
wetReflCamPos = new THREE.Vector3();
wetReflRot = new THREE.Matrix4();
wetReflPlane = new THREE.Plane();
wetReflClip = new THREE.Vector4();
wetReflQ = new THREE.Vector4();
wetReflBuf = new THREE.Vector2();
      },
      // Stage 4
      () => {

// Facades, people, and the lot take a soft wrap from the six nearest lamps.
// Vehicles use the same six lamps with a tighter wrap, so a side facing the
// lamp stays brighter. The carriageway adds its own pools. The punctual
// lights stay off the camera, so no material pays for the point or spot loops.
BODY_LIGHT_N = 10;
bodyLight = {
  pos: Array.from({ length: BODY_LIGHT_N }, function () { return new THREE.Vector3(0, -40, 0); }),
  col: Array.from({ length: BODY_LIGHT_N }, function () { return new THREE.Color(0, 0, 0); }),
  reach: new Float32Array(BODY_LIGHT_N),
  activeU: { value: 0 }
};
bodyLight.posU = { value: bodyLight.pos };
bodyLight.colU = { value: bodyLight.col };
bodyLight.reachU = { value: bodyLight.reach };
BODY_LIGHT_DECL = [
  "uniform vec3 uBodyPos[" + BODY_LIGHT_N + "];",
  "uniform vec3 uBodyCol[" + BODY_LIGHT_N + "];",
  "uniform float uBodyReach[" + BODY_LIGHT_N + "];",
  "uniform float uBodyActive;",
  "varying vec3 vBodyWorld;",
  "varying vec3 vBodyN;"
].join("\n");
BODY_LIGHT_VERT = [
  "#ifdef USE_INSTANCING",
  "  vec4 bodyWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);",
  "  vec3 bodyWn = mat3(modelMatrix) * (mat3(instanceMatrix) * objectNormal);",
  "#else",
  "  vec4 bodyWp = modelMatrix * vec4(transformed, 1.0);",
  "  vec3 bodyWn = mat3(modelMatrix) * objectNormal;",
  "#endif",
  "vBodyWorld = bodyWp.xyz;",
  "vBodyN = bodyWn;"
].join("\n");
// Buildings keep a soft wrap. Vehicles use a tighter one so a side facing
// the lamp is brighter than the side facing away.
BODY_LIGHT_SOFT = bodyLightChunk(0.4, 0.6, 0);
BODY_LIGHT_FORM = bodyLightChunk(0.88, 0.14, 0.1);
BODY_LIGHT_FIGURE = bodyLightChunk(0.72, 0.26, 0.08);
QUIET_LIGHTS = "GeometricContext geometry;\n\ngeometry.position = - vViewPosition;\ngeometry.normal = normal;\ngeometry.viewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );\n\n#ifdef CLEARCOAT\n\n\tgeometry.clearcoatNormal = clearcoatNormal;\n\n#endif\n\nIncidentLight directLight;\n\n\n#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )\n\n\tDirectionalLight directionalLight;\n\t#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n\tDirectionalLightShadow directionalLightShadow;\n\t#endif\n\n\t#pragma unroll_loop_start\n\tfor ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {\n\n\t\tdirectionalLight = directionalLights[ i ];\n\n\t\tgetDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );\n\n\t\t#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )\n\t\tdirectionalLightShadow = directionalLightShadows[ i ];\n\t\tdirectLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif\n\n\t\tRE_Direct( directLight, geometry, material, reflectedLight );\n\n\t}\n\t#pragma unroll_loop_end\n\n#endif\n\n#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )\n\n\tRectAreaLight rectAreaLight;\n\n\t#pragma unroll_loop_start\n\tfor ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {\n\n\t\trectAreaLight = rectAreaLights[ i ];\n\t\tRE_Direct_RectArea( rectAreaLight, geometry, material, reflectedLight );\n\n\t}\n\t#pragma unroll_loop_end\n\n#endif\n\n#if defined( RE_IndirectDiffuse )\n\n\tvec3 iblIrradiance = vec3( 0.0 );\n\n\tvec3 irradiance = getAmbientLightIrradiance( ambientLightColor );\n\n\tirradiance += getLightProbeIrradiance( lightProbe, geometry );\n\n\t#if ( NUM_HEMI_LIGHTS > 0 )\n\n\t\t#pragma unroll_loop_start\n\t\tfor ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {\n\n\t\t\tirradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometry );\n\n\t\t}\n\t\t#pragma unroll_loop_end\n\n#endif\n\n#endif\n\n#if defined( RE_IndirectSpecular )\n\n\tvec3 radiance = vec3( 0.0 );\n\tvec3 clearcoatRadiance = vec3( 0.0 );\n\n#endif";
// People, road traffic and the airliner. The hemisphere stays bright after dark
// so the tenements keep their lamps; these surfaces were riding that fill and
// never went with the sun or the rain. The grade is albedo-side, so a street
// lamp still lands on a darker coat instead of being multiplied away.
STREET_UNIFORMS = [
  "uniform float uDark;",
  "uniform float uHaze;",
  "uniform float uRain;",
  "uniform float uMarket;",
  "uniform vec3 uSunDir;",
  "uniform float uClock;",
  "uniform float uWet;",
  "uniform vec3 uWetCol;",
  "uniform float uWetNight;"
].join("\n");
// Same hash as the wall drips. Kept under these names only on paint and glass,
// which never take the wall chunk, so the two programs do not both declare it.
VEHICLE_FLOW_DECL = [
  "float sgRun;",
  "float wetHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
  "float wetNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(wetHash(i),wetHash(i+vec2(1.0,0.0)),f.x),mix(wetHash(i+vec2(0.0,1.0)),wetHash(i+vec2(1.0,1.0)),f.x),f.y);}"
].join("\n");
      },
      // Stage 5
      () => {
if (__bus.addMass.roofMat) {
  const roofMat = __bus.addMass.roofMat;
  roofMat.customProgramCacheKey = function () { return "roofWet"; };
  roofMat.onBeforeCompile = function (shader) {
    const su = __bus.sky.material.uniforms;
    shader.uniforms.uWet = uWet;
    shader.uniforms.uWetCol = uWetCol;
    shader.uniforms.uWetTime = uWetTime;
    shader.uniforms.uWetNight = uWetNight;
    shader.uniforms.uWetRefl = uWetRefl;
    shader.uniforms.uWetRes = uWetRes;
    shader.uniforms.uWetReflOn = uWetReflOn;
    shader.uniforms.uRoofRefl = uRoofRefl;
    shader.uniforms.uRoofMatrix = uRoofMatrix;
    shader.uniforms.uRoofReflOn = uRoofReflOn;
    shader.uniforms.uRoofPlane = uRoofPlane;
    shader.uniforms.uClock = su.uClock;
    shader.uniforms.uDark = su.uDark;
    shader.uniforms.uBowl = su.uBowl;
    shader.uniforms.uHaze = su.uHaze;
    shader.uniforms.uRain = su.uRain;
    shader.uniforms.uMarket = su.uMarket;
    shader.uniforms.uSunDir = su.uSunDir;
    bindFx(shader);
    shader.vertexShader = "varying vec3 vWetN;\nvarying vec3 vWetV;\nvarying vec3 vWetWorld;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      WET_VERT + "\n#include <project_vertex>"
    );
    let frag = WET_DECL + ROOF_SKY + "\n" + shader.fragmentShader
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + wetSurfaceChunk("vWetWorld.xz"));
    frag = frag.replace(
      "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;",
      [
        "float nightSheen = clamp(uWetNight, 0.0, 1.0);",
        "reflectedLight.directSpecular *= mix(1.0, 0.0, nightSheen);",
        "reflectedLight.indirectSpecular *= mix(1.0, 0.22, nightSheen);",
        "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;"
      ].join("\n")
    );
    shader.fragmentShader = frag.replace("#include <fog_fragment>", ROOF_GRIME + "\n" + ROOF_GLINT + "\n#include <fog_fragment>");
  };
}
__bus.separateInstColorMaterials(scene);
markQuiet(scene);
// Bake each lamp's static world position and detach the PointLight nodes from
// the scene graph so no render pass traverses 14 unused light objects.
scene.updateMatrixWorld(true);
__bus.lamps.forEach(function (lamp) {
  lamp.userData.worldPos = lamp.getWorldPosition(new THREE.Vector3());
  lamp.layers.set(1);
  lamp.matrixAutoUpdate = false;
  if (lamp.parent) lamp.parent.remove(lamp);
});
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  bindFx(...args) {
    if (!this._initialized) this.init();
    return this._api.bindFx(...args);
  }

  applyTexGrade(...args) {
    if (!this._initialized) this.init();
    return this._api.applyTexGrade(...args);
  }

  syncFxGrade(...args) {
    if (!this._initialized) this.init();
    return this._api.syncFxGrade(...args);
  }

  fxGateGlsl(...args) {
    if (!this._initialized) this.init();
    return this._api.fxGateGlsl(...args);
  }

  holdMirrorSamplers(...args) {
    if (!this._initialized) this.init();
    return this._api.holdMirrorSamplers(...args);
  }

  releaseMirrorSamplers(...args) {
    if (!this._initialized) this.init();
    return this._api.releaseMirrorSamplers(...args);
  }

  attachWetFloor(...args) {
    if (!this._initialized) this.init();
    return this._api.attachWetFloor(...args);
  }

  attachWetWall(...args) {
    if (!this._initialized) this.init();
    return this._api.attachWetWall(...args);
  }

  attachWallFlow(...args) {
    if (!this._initialized) this.init();
    return this._api.attachWallFlow(...args);
  }

  attachWetFilm(...args) {
    if (!this._initialized) this.init();
    return this._api.attachWetFilm(...args);
  }

  attachWetRoof(...args) {
    if (!this._initialized) this.init();
    return this._api.attachWetRoof(...args);
  }

  attachBoxTile(...args) {
    if (!this._initialized) this.init();
    return this._api.attachBoxTile(...args);
  }

  attachSheetSoffit(...args) {
    if (!this._initialized) this.init();
    return this._api.attachSheetSoffit(...args);
  }

  attachTriTile(...args) {
    if (!this._initialized) this.init();
    return this._api.attachTriTile(...args);
  }

  attachPotClay(...args) {
    if (!this._initialized) this.init();
    return this._api.attachPotClay(...args);
  }

  attachCylTile(...args) {
    if (!this._initialized) this.init();
    return this._api.attachCylTile(...args);
  }

  attachPlaneAspect(...args) {
    if (!this._initialized) this.init();
    return this._api.attachPlaneAspect(...args);
  }

  attachFrameRim(...args) {
    if (!this._initialized) this.init();
    return this._api.attachFrameRim(...args);
  }

  attachFacadeStain(...args) {
    if (!this._initialized) this.init();
    return this._api.attachFacadeStain(...args);
  }

  attachStreetSoot(...args) {
    if (!this._initialized) this.init();
    return this._api.attachStreetSoot(...args);
  }

  attachPaneRain(...args) {
    if (!this._initialized) this.init();
    return this._api.attachPaneRain(...args);
  }

  quietLightShader(...args) {
    if (!this._initialized) this.init();
    return this._api.quietLightShader(...args);
  }

  streetGradeShader(...args) {
    if (!this._initialized) this.init();
    return this._api.streetGradeShader(...args);
  }

  shopInteriorShader(...args) {
    if (!this._initialized) this.init();
    return this._api.shopInteriorShader(...args);
  }

  quietBodyLight(...args) {
    if (!this._initialized) this.init();
    return this._api.quietBodyLight(...args);
  }

  fillBodyLights(...args) {
    if (!this._initialized) this.init();
    return this._api.fillBodyLights(...args);
  }

  markQuiet(...args) {
    if (!this._initialized) this.init();
    return this._api.markQuiet(...args);
  }

  renderWetReflection(...args) {
    if (!this._initialized) this.init();
    return this._api.renderWetReflection(...args);
  }

  renderRoofReflection(...args) {
    if (!this._initialized) this.init();
    return this._api.renderRoofReflection(...args);
  }
}
