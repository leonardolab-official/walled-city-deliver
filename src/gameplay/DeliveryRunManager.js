// Express shift gameplay state machine: order slips, fare tiers, cargo stack, shop/receiver holos & arrows, payoffs, and end-of-shift ledger.

import { SITE_W, SITE_D, SHEAR_K } from "../config/CityConstants.js";
export class DeliveryRunManager {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerGameplay("delivery", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const scene = this.context.renderEngine.scene;
    const controls = this.context.renderEngine.controls;
    let groundPropPool, RUN_CARGO, RUN_ITEM, RUN_KIND_ITEM, RUN_COPY, SHIFT_SECS, START_PURSE, FARE_BASE;
    let run, RUN_SHOP_NAMES, RUN_TIERS, DAY_START, runBurstPool, runFxDomPool, RECEIVER_VIEW_MAX, RECEIVER_DROP_DIST;
    let runArrowPool, RECEIVER_NEAR, runHoloPool, HOLO_SHOW_DIST, HOLO_PARK_DIST, runArrowDomPool;


// A carried parcel is a prop on the body, not only a line on the board.
// The grip is the group's origin. foot is how far the mesh hangs below it.
function runPropBit(g, geo, color, x, y, z, sx, sy, sz, rough) {
  const mesh = __bus.figMesh(geo, __bus.clothMat(color, rough == null ? 0.84 : rough));
  mesh.position.set(x || 0, y || 0, z || 0);
  if (sx) mesh.scale.set(sx, sy, sz);
  g.add(mesh);
  return mesh;
}

function runBucketProp(color) {
  const g = new THREE.Group();
  runPropBit(g, __bus.figGeo.bucket, color, 0, -0.12, 0, 1.45, 1.35, 1.45, 0.52);
  runPropBit(g, __bus.figGeo.rim, color, 0, -0.02, 0, 0.88, 1, 0.96, 0.48);
  const grip = runPropBit(g, __bus.figGeo.handle, 0x3a342c, 0, 0.0, 0, 1.25, 0.7, 1.25, 0.6);
  grip.rotation.x = Math.PI / 2;
  g.userData.foot = 0.22;
  return g;
}

function runMakeProp(item) {
  const g = new THREE.Group();
  const bit = runPropBit.bind(null, g);
  if (item === "bucket" || item === "water") return runBucketProp(item === "water" ? 0xb4b8b4 : 0xb4b8b4);
  if (item === "rice") {
    bit(__bus.figGeo.sack, 0xe0d2ae, 0, -0.12, 0, 1.55, 1.65, 1.25);
    bit(__bus.figGeo.rope, 0x6a4030, 0, -0.04, 0, 1.5, 0.14, 1.5);
    g.userData.foot = 0.26;
  } else if (item === "bottle") {
    bit(__bus.figGeo.veg, 0xe2c49a, 0, -0.07, 0, 0.07, 0.14, 0.07, 0.42);
    bit(__bus.figGeo.veg, 0xe2c49a, 0, -0.01, 0, 0.034, 0.04, 0.034, 0.42);
    bit(__bus.figGeo.veg, 0xf4f0e8, 0, 0.01, 0, 0.04, 0.018, 0.04, 0.5);
    g.userData.foot = 0.14;
  } else if (item === "herbal") {
    bit(__bus.figGeo.veg, 0x2f5a3c, 0, -0.06, 0, 0.055, 0.12, 0.055, 0.4);
    bit(__bus.figGeo.veg, 0x1c3024, 0, 0.005, 0, 0.03, 0.02, 0.03, 0.45);
    g.userData.foot = 0.12;
  } else if (item === "bonesetter") {
    bit(__bus.figGeo.veg, 0xd08840, 0, -0.06, 0, 0.05, 0.12, 0.05, 0.4);
    bit(__bus.figGeo.veg, 0xf2efe6, 0, 0.008, 0, 0.034, 0.016, 0.034, 0.5);
    g.userData.foot = 0.12;
  } else if (item === "barber") {
    bit(__bus.figGeo.veg, 0x6aa0c0, 0, -0.07, 0, 0.05, 0.14, 0.05, 0.38);
    bit(__bus.figGeo.veg, 0x243038, 0, 0.008, 0, 0.032, 0.016, 0.032, 0.5);
    g.userData.foot = 0.14;
  } else if (item === "grocery") {
    bit(__bus.figGeo.sack, 0xd2b48c, 0, -0.08, 0, 1.25, 1.15, 1.15);
    bit(__bus.figGeo.veg, 0x3f6a38, -0.02, -0.02, 0.02, 0.045, 0.04, 0.04);
    bit(__bus.figGeo.veg, 0xc46a30, 0.03, -0.015, -0.01, 0.038, 0.032, 0.038);
    const handle = bit(__bus.figGeo.handle, 0x2a2420, 0, 0.01, 0, 1.1, 1, 1);
    handle.rotation.z = Math.PI / 2;
    g.userData.foot = 0.17;
  } else if (item === "hot") {
    bit(__bus.figGeo.sack, 0xc44a32, 0, -0.08, 0, 1.2, 1.2, 1.05);
    bit(__bus.figGeo.flap, 0xf2efe6, 0, -0.02, 0.04, 1.1, 1, 1);
    g.userData.foot = 0.18;
  } else if (item === "candy") {
    bit(__bus.figGeo.veg, 0xd24a58, 0, -0.035, 0, 0.08, 0.07, 0.035);
    bit(__bus.figGeo.flap, 0xf2efe6, 0, -0.01, 0.02, 0.7, 1, 1);
    g.userData.foot = 0.07;
  } else if (item === "pharmacy" || item === "dentist" || item === "doctor") {
    bit(__bus.figGeo.veg, 0xf4f1ea, 0, -0.03, 0, 0.1, 0.06, 0.028);
    if (item !== "dentist") bit(__bus.figGeo.veg, 0xc43838, 0.02, -0.03, 0.012, 0.022, 0.022, 0.01);
    g.userData.foot = 0.06;
  } else if (item === "bbq" || item === "dogmeat") {
    bit(__bus.figGeo.veg, item === "bbq" ? 0x8a4030 : 0x6a5044, 0, -0.045, 0, 0.14, 0.09, 0.11);
    bit(__bus.figGeo.rope, 0xc4b49a, 0, -0.02, 0.04, 1.2, 0.08, 1);
    g.userData.foot = 0.09;
  } else if (item === "fishball") {
    bit(__bus.figGeo.basket, 0xe6d2a8, 0, -0.06, 0, 1.15, 1.1, 1.15);
    bit(__bus.figGeo.rim, 0xd8c49a, 0, -0.01, 0, 1.05, 1, 1.05);
    bit(__bus.figGeo.veg, 0xf2efe6, 0, -0.02, 0, 0.05, 0.04, 0.05);
    g.userData.foot = 0.12;
  } else if (item === "noodle") {
    bit(__bus.figGeo.veg, 0xe2c878, 0, -0.02, 0, 0.2, 0.018, 0.14);
    bit(__bus.figGeo.veg, 0xf0e2a8, 0, -0.04, 0, 0.18, 0.016, 0.12);
    bit(__bus.figGeo.veg, 0xc8a85a, 0, -0.058, 0, 0.16, 0.016, 0.11);
    g.userData.foot = 0.07;
  } else if (item === "tofu") {
    bit(__bus.figGeo.veg, 0xc8b89a, 0, -0.025, 0, 0.18, 0.03, 0.14);
    bit(__bus.figGeo.veg, 0xf7f4ee, -0.03, -0.005, 0, 0.06, 0.045, 0.06);
    bit(__bus.figGeo.veg, 0xf7f4ee, 0.04, -0.005, 0, 0.06, 0.045, 0.06);
    g.userData.foot = 0.05;
  } else if (item === "electrical") {
    bit(__bus.figGeo.veg, 0xe4e0d4, 0, -0.04, 0, 0.07, 0.07, 0.34);
    bit(__bus.figGeo.veg, 0x3a3c38, 0, -0.04, 0.15, 0.04, 0.04, 0.04);
    g.userData.foot = 0.08;
  } else if (item === "hardware") {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const coil = bit(__bus.figGeo.rope, 0x6a5840, Math.cos(a) * 0.055, -0.03, Math.sin(a) * 0.055, 1, 0.16, 1);
      coil.rotation.y = -a;
    }
    g.userData.foot = 0.07;
  } else if (item === "plastic") {
    bit(__bus.figGeo.basket, 0xc43838, 0, -0.05, 0, 1.45, 0.9, 1.35);
    bit(__bus.figGeo.rim, 0xe8e2d4, 0, -0.005, 0, 1.35, 1.1, 1.25);
    g.userData.foot = 0.1;
  } else if (item === "textile") {
    bit(__bus.figGeo.veg, 0x3a5a88, 0, -0.05, 0, 0.1, 0.1, 0.28);
    bit(__bus.figGeo.veg, 0xd8d2c4, 0, -0.05, 0.04, 0.045, 0.045, 0.3);
    g.userData.foot = 0.1;
  } else if (item === "joss") {
    for (let i = -1; i <= 1; i++) {
      const stick = bit(__bus.figGeo.pole, 0xd2b46a, i * 0.014, -0.1, 0, 0.4, 0.4, 0.2);
      stick.rotation.x = Math.PI / 2;
    }
    bit(__bus.figGeo.rope, 0x8a3030, 0, -0.06, 0, 1.6, 0.07, 1);
    g.userData.foot = 0.21;
  } else {
    bit(__bus.figGeo.sack, 0xd2b48c, 0, -0.08, 0, 1.15, 1.15, 1.05);
    g.userData.foot = 0.17;
  }
  return g;
}

function runGroundProp(item) {
  const key = item || "default";
  const bucket = groundPropPool[key];
  if (bucket && bucket.length) {
    const reused = bucket.pop();
    reused.visible = true;
    reused.position.set(0, 0, 0);
    reused.rotation.set(0, 0, 0);
    reused.scale.set(1, 1, 1);
    return reused;
  }
  let g;
  if (item !== "water") {
    g = runMakeProp(item);
  } else {
    g = new THREE.Group();
    const a = runBucketProp(0xb4b8b4);
    const b = runBucketProp(0x8a3030);
    a.position.x = -0.12;
    b.position.x = 0.12;
    g.add(a);
    g.add(b);
    g.userData.foot = 0.18;
  }
  g.userData._groundPropKey = key;
  return g;
}

function releaseGroundProp(box) {
  if (!box) return;
  if (box.parent) box.parent.remove(box);
  const key = box.userData && box.userData._groundPropKey;
  if (key) {
    const bucket = groundPropPool[key] || (groundPropPool[key] = []);
    if (bucket.length < 4) {
      box.visible = false;
      bucket.push(box);
      return;
    }
  }
  __bus.disposeOwned(box);
}

function runCarriedJobs() {
  const list = [];
  for (let i = 0; i < run.jobs.length; i++) {
    if (run.jobs[i].state === "carried") list.push(run.jobs[i]);
  }
  return list;
}

function runSyncCargo(rig) {
  const jobs = runCarriedJobs();
  let sig = "";
  for (let i = 0; i < jobs.length; i++) sig += jobs[i].id + ":" + jobs[i].item + ",";
  if (rig.cargoSig === sig) return rig.cargoPose || null;
  if (rig.cargoNodes) {
    for (let i = 0; i < rig.cargoNodes.length; i++) {
      const node = rig.cargoNodes[i];
      if (node.parent) node.parent.remove(node);
    }
  }
  rig.cargoNodes = [];
  rig.cargoSig = sig;
  if (!jobs.length) { rig.cargoPose = null; return null; }
  const water = [];
  const rest = [];
  for (let i = 0; i < jobs.length; i++) (jobs[i].item === "water" ? water : rest).push(jobs[i]);
  const pose = { kind: "one" };
  function hang(parent, node, x, y, z) {
    node.position.set(x, y, z);
    parent.add(node);
    rig.cargoNodes.push(node);
    return node;
  }
  if (water.length) {
    pose.kind = "buckets";
    // Hung from the hips, upright, wide of the legs, so both show from behind.
    const left = runBucketProp(0xb4b8b4);
    const right = runBucketProp(0x8a3030);
    left.position.set(-0.36, 0.16, 0.04);
    right.position.set(0.36, 0.16, 0.04);
    rig.hip.add(left);
    rig.hip.add(right);
    rig.cargoNodes.push(left, right);
  }
  const bulky = rest.length === 1 && rest[0].slots >= 2;
  if (!water.length && rest.length === 1 && !bulky) {
    pose.kind = "one";
    hang(rig.armR.hand, runMakeProp(rest[0].item), 0.012, -0.02, 0.03);
  } else if (!water.length && rest.length === 2 && rest[0].slots < 2 && rest[1].slots < 2) {
    pose.kind = "hands";
    hang(rig.armR.hand, runMakeProp(rest[0].item), 0.012, -0.02, 0.03);
    hang(rig.armL.hand, runMakeProp(rest[1].item), -0.012, -0.02, 0.03);
  } else if (rest.length) {
    pose.kind = water.length ? "buckets" : (bulky ? "shoulder" : "pile");
    const pile = new THREE.Group();
    let y = 0;
    for (let i = 0; i < rest.length; i++) {
      const node = runMakeProp(rest[i].item);
      node.position.y = -y;
      y += (node.userData.foot || 0.12) + 0.02;
      pile.add(node);
    }
    // Off the left shoulder, so the load shows past the back from behind the runner.
    pile.position.set(-0.22, 0.5, 0.04);
    if (bulky && (rest[0].item === "electrical" || rest[0].item === "textile")) {
      pile.rotation.y = Math.PI / 2;
      pile.position.set(-0.24, 0.48, 0);
    } else if (bulky && rest[0].item === "rice") {
      pile.rotation.z = 1.05;
      pile.position.set(-0.18, 0.5, 0.02);
    }
    rig.hip.add(pile);
    rig.cargoNodes.push(pile);
    pose.pile = pile;
    pose.pileY = pile.position.y;
  }
  rig.cargoPose = pose;
  return pose;
}

function runPoseCargo(rig, pose, phase, moving) {
  const bob = Math.sin(phase * 2) * 0.04 * moving;
  function arm(which, swing, spread, elbow, twist) {
    which.pivot.rotation.x = swing;
    which.spread.rotation.z = spread;
    which.elbow.rotation.x = elbow;
    which.elbow.rotation.z = twist || 0;
    which.spread.rotation.y = 0;
  }
  if (pose.kind === "one") {
    arm(rig.armR, -0.35 + bob, 0.62, -0.48, 0.08);
  } else if (pose.kind === "hands") {
    arm(rig.armR, -0.35 + bob, 0.62, -0.48, 0.08);
    arm(rig.armL, -0.35 - bob, -0.62, -0.48, -0.08);
  } else if (pose.kind === "buckets") {
    arm(rig.armR, -0.12 + bob * 0.5, 0.78, -0.22, 0.04);
    arm(rig.armL, -0.12 - bob * 0.5, -0.78, -0.22, -0.04);
  } else {
    arm(rig.armR, -1.05, -0.2, -1.45, -0.28);
    arm(rig.armL, -0.62 + bob, -0.7, -0.9, 0.16);
    if (pose.pile) pose.pile.position.y = pose.pileY + bob * 0.35;
  }
  rig.torso.rotation.x += pose.kind === "buckets" ? 0.02 : 0.06;
}

function runCargoKey(item) {
  return RUN_CARGO[item] || "market_crate";
}

function disposeCarryStack(holder) {
  if (!holder) return;
  while (holder.children.length) __bus.releaseCarryTier(holder.children[0]);
}

function dressCarryStack(holder) {
  holder.traverse(function (obj) {
    if (!obj.isMesh || obj.userData._carryDressed) return;
    obj.userData._carryDressed = 1;
    obj.castShadow = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let glassy = false;
    for (let i = 0; i < mats.length; i++) {
      if (!mats[i]) continue;
      if (mats[i].transparent && mats[i].opacity < 0.92) glassy = true;
      if (!mats[i].clippingPlanes) mats[i].clippingPlanes = __bus.clips;
      __bus.gradeFigureMat(mats[i]);
    }
    obj.receiveShadow = !glassy;
  });
}

function syncPlayerLoad(fig, stepping) {
  const pack = fig.studio;
  if (!pack || !pack.stackManager) return 0;
  const jobs = runCarriedJobs();
  const types = [];
  let sig = "";
  for (let i = 0; i < jobs.length; i++) {
    const key = runCargoKey(jobs[i].item);
    types.push(key);
    sig += jobs[i].id + ":" + key + ",";
  }
  if (!jobs.length) {
    pack.showCargo = false;
    pack.carryCount = 1;
    pack.carrySubMode = "idle";
    return 0;
  }
  const count = Math.max(1, Math.min(5, jobs.length));
  pack.showCargo = true;
  pack.carryCount = count;
  pack.carrySubMode = stepping ? "walk" : "idle";
  if (pack.cargoSig !== sig) {
    pack.cargoSig = sig;
    disposeCarryStack(pack.joints.cargoHolder);
    pack.stackManager.rebuildStack(count, types, "mixed");
    dressCarryStack(pack.joints.cargoHolder);
  }
  return count;
}

function runPlaceRider(dt, moving, travel, ux, uz) {
  if (!run.rider) {
    const fig = __bus.makeCitizen(__bus.playerWear());
    const rig = fig.userData.rig;
    if (fig.studio) {
      fig.studio.showProps = false;
      if (fig.studio.leftProp) fig.studio.leftProp.visible = false;
      if (fig.studio.rightProp) fig.studio.rightProp.visible = false;
    }
    fig.userData = { errand: true, rider: true, act: null, offset: 0.4, bias: 0, scale: 1, rig: rig };
    __bus.city.add(fig);
    __bus.wakeFigure(fig);
    run.rider = fig;
    run.riderPhase = 0;
  }
  const fig = run.rider;
  if (!__bus.walkMode) { fig.visible = false; return; }
  fig.visible = true;
  const foot = __bus.roofStay ? __bus.roofStay.y : __bus.groundFootAt(__bus.walkX, __bus.walkZ);
  fig.position.set(__bus.walkX, foot, __bus.walkZ);
  // Standing still, the body keeps its facing so the camera can look around it.
  // A step turns the body smoothly onto the direction it is moving.
  if (run.riderFace == null) run.riderFace = __bus.walkYaw + Math.PI;
  if (moving && (ux || uz)) {
    const want = Math.atan2(ux, uz);
    const turn = Math.atan2(Math.sin(want - run.riderFace), Math.cos(want - run.riderFace));
    const step = dt > 0 ? Math.min(1, dt * 6) : 1;
    run.riderFace += turn * step;
  }
  fig.rotation.y = run.riderFace;
  const rig = fig.userData.rig;
  if (!rig) return;
  const pace = dt > 1e-4 ? travel / dt : 0;
  const stepping = moving && travel > 0.002;
  const gaitGoal = pace <= 2.35 ? 0 : pace >= 3.4 ? 1 : (pace - 2.35) / 1.05;
  run.gaitMix = (run.gaitMix || 0) + (gaitGoal - (run.gaitMix || 0)) * Math.min(1, dt * 8);
  run.strideAmp = (run.strideAmp || 0) + ((stepping ? 1 : 0) - (run.strideAmp || 0)) * Math.min(1, dt * 5);
  const g = run.gaitMix;
  const m = run.strideAmp;
  // Metres per full cycle. A short cycle at these speeds just buzzes the feet.
  const stride = 1.28 + g * 0.62;
  if (stepping) run.riderPhase = (run.riderPhase || 0) + travel / stride * Math.PI * 2;
  const phase = run.riderPhase || 0;
  const s = Math.sin(phase);
  const mix = (a, b) => a + (b - a) * g;
  const hipAmp = mix(0.36, 0.58) * m;
  const kneeAmp = mix(0.42, 0.82) * m;
  const kneePow = mix(1.55, 1.12);
  const aL = s * hipAmp;
  const aR = Math.sin(phase + Math.PI) * hipAmp;
  // Positive hip rotation is the foot going back. The knee lifts on the way
  // forward and peaks just before the foot reaches, then straightens to plant.
  const liftL = Math.max(0, -Math.sin(phase + 0.32));
  const liftR = Math.max(0, -Math.sin(phase + Math.PI + 0.32));
  const kL = 0.04 * m + Math.pow(liftL, kneePow) * kneeAmp;
  const kR = 0.04 * m + Math.pow(liftR, kneePow) * kneeAmp;
  rig.legL.pivot.rotation.x = aL;
  rig.legR.pivot.rotation.x = aR;
  rig.legL.knee.rotation.x = kL;
  rig.legR.knee.rotation.x = kR;
  function plant(leg, hipAng, kneeAng, lifting) {
    const toeUp = Math.sin(lifting * Math.PI) * mix(0.34, 0.16) * m;
    const heel = Math.max(0, hipAng) * (1 - Math.min(1, kneeAng * 0.8)) * mix(0.4, 0.75);
    leg.ankle.rotation.x = -(hipAng + kneeAng) - toeUp + heel;
  }
  plant(rig.legL, aL, kL, liftL);
  plant(rig.legR, aR, kR, liftR);
  const drop = (hipAng, kneeAng) => __bus.THIGH_L * Math.cos(hipAng) + __bus.SHIN_L * Math.cos(hipAng + kneeAng);
  const flight = Math.pow(Math.abs(Math.cos(phase)), 0.5);
  rig.hip.position.y = Math.max(drop(aL, kL), drop(aR, kR)) + 0.04 + flight * mix(0.012, 0.05) * m;
  rig.hip.position.x = (kL - kR) * mix(0.14, 0.05);
  rig.hip.position.z = 0;
  rig.hip.rotation.set(mix(0.03, 0.14), s * mix(0.14, 0.06) * m, s * mix(0.09, 0.035) * m);
  rig.torso.rotation.set(
    mix(0.04, 0.3) + Math.sin(phase * 2) * 0.014 * m,
    -s * mix(0.24, 0.1) * m,
    -s * mix(0.05, 0.02) * m
  );
  rig.head.rotation.set(
    mix(0.01, -0.16) + Math.sin(phase * 2) * 0.012 * m,
    -s * 0.04 * m,
    s * mix(0.03, 0.012) * m
  );
  function stepArm(arm, swing) {
    const fore = Math.max(0, -swing);
    const back = Math.max(0, swing);
    const out = (arm.restZ > 0 ? 1 : -1);
    const flare = out * (mix(0.06, 0.16) + back * mix(0.05, 0.1));
    arm.pivot.rotation.x = -fore * mix(0.9, 0.6) + back * mix(0.48, 0.28) - carry * 0.2;
    arm.elbow.rotation.x = -mix(0.42, 1.15) - fore * mix(0.5, 0.12);
    arm.spread.rotation.z = arm.restZ + flare;
    arm.elbow.rotation.z = flare * 0.8;
  }
  const carry = Math.min(1, runSlots() * 0.45);
  const armAmp = mix(0.42, 0.7) * m * (1 - carry * 0.55);
  const armS = Math.sin(phase - 0.26);
  stepArm(rig.armR, armS * armAmp);
  stepArm(rig.armL, -armS * armAmp);
  if (m < 0.12) __bus.poseIdle(rig, fig.userData, performance.now() * 0.001, 1 - m, __bus.wxNow.rain > 0.4);
  if (!fig.studio) {
    const cargo = runSyncCargo(rig);
    if (cargo) runPoseCargo(rig, cargo, phase, m);
  }
  if (fig.studio) {
    const carried = syncPlayerLoad(fig, stepping);
    const pack = fig.studio;
    if (carried > 0) pack.clip = "carry_object";
    else if (__bus.wxNow.rain > 0.08) pack.clip = "umbrella_rain";
    else if (stepping && g > 0.55) {
      pack.clip = "run";
    } else if (stepping) {
      pack.clip = "walk";
    } else {
      pack.clip = "idle_stand";
    }
  }
  __bus.wakeFigure(fig);
}

function runText(key) {
  const pack = RUN_COPY[__bus.lang] || RUN_COPY.zh;
  return pack[key] || RUN_COPY.zh[key] || key;
}

function runWord(kind) {
  const spec = __bus.SHOP_KIND[kind];
  return spec && spec.words && spec.words[0] ? spec.words[0] : kind;
}

function runShopName(kind) {
  const loc = RUN_SHOP_NAMES[kind];
  if (loc && loc[__bus.lang]) return loc[__bus.lang];
  return runWord(kind);
}

function runItemName(key) {
  const item = RUN_ITEM[key];
  if (!item) return key;
  return item[__bus.lang] || item.zh;
}

function runStreet(name) {
  if (!name) return __bus.lang === "en" ? "Interior" : __bus.lang === "ja" ? "内部" : "寨入面";
  const key = typeof __bus.streetNote !== "undefined" ? __bus.streetNote[name] : null;
  if (key && typeof __bus.placeName === "function") return __bus.placeName(key);
  return name;
}

function runCurrentStreet() {
  if (__bus.walkZ < 1.5) return __bus.lang === "en" ? "Tung Tau Tsuen Rd" : __bus.lang === "ja" ? "東頭村道" : "東頭村道";
  if (__bus.walkZ > SITE_D - 1.5) return __bus.lang === "en" ? "Carpenter Rd" : __bus.lang === "ja" ? "賈炳達道" : "賈炳達道";
  if (__bus.walkX > SITE_W - 1.5) return __bus.lang === "en" ? "Tung Tsing Rd" : __bus.lang === "ja" ? "東正道" : "東正道";
  if (__bus.walkX < 1.5) return __bus.lang === "en" ? "Sai Tau Tsuen" : __bus.lang === "ja" ? "西頭村" : "西頭村";
  const z = __bus.zoneAt(__bus.walkX, __bus.walkZ);
  return __bus.placeName(z);
}

function runSlots() {
  let n = 0;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state === "carried") n += j.slots;
  }
  return n;
}

function runCarrying() {
  for (let i = 0; i < run.jobs.length; i++) {
    const s = run.jobs[i].state;
    if (s === "carried" || s === "dropped") return true;
  }
  return false;
}

function runFareLeft(job, now) {
  return job.t0 + job.window - (job.dock || 0) - now;
}

function runFareHue(job, now) {
  const u = job.window > 0 ? runFareLeft(job, now) / job.window : 0;
  if (u > 0.55) return "ok";
  if (u > 0.28) return "warm";
  return "hot";
}

function runEsc(s) {
  return String(s == null ? "" : s).replace(/[&<>]/g, function (c) {
    return c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;";
  });
}

function runSurvivedText(now) {
  const elapsed = Math.max(0, Math.round((now || 0) - (run.t0 || now || 0)));
  const h = Math.floor(elapsed / 3600);
  const m = Math.floor((elapsed % 3600) / 60);
  const s = elapsed % 60;
  const mm = (m < 10 ? "0" : "") + m;
  const ss = (s < 10 ? "0" : "") + s;
  return h > 0 ? (h + ":" + mm + ":" + ss) : (mm + ":" + ss);
}

function runClockText(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
}

function runSpeed(quicker, push) {
  if (run.sheet) return 0;
  if (!run.day) return ((quicker ? 4.6 : 2.55) * push);
  const slots = Math.min(3, runSlots());
  const row = [
    { ride: 4.2, walk: 2.55 },
    { ride: 3.5, walk: 2.2 },
    { ride: 2.8, walk: 1.7 },
    { ride: 2.2, walk: 1.35 }
  ][slots];
  const roof = !!__bus.roofStay;
  const wide = !roof && runLaneWide();
  let v = roof || !wide ? row.walk : row.ride;
  const wet = __bus.wxNow.rain >= 0.45;
  if (!roof && wide && slots < 2 && !wet && quicker) v *= 1.15;
  if (wet && !runUnderAwning()) v *= roof ? 0.80 : (wide ? 0.90 : 0.94);
  return v * push;
}

function runClearSide(dx, dz) {
  let d = 0;
  for (let i = 0; i < 8; i++) {
    d += 0.25;
    const x = __bus.walkX + dx * d, z = __bus.walkZ + dz * d;
    if (!__bus.walkInside(x, z) || __bus.walkBlocked(x, z, { bodies: false })) return d - 0.25;
  }
  return d;
}

function runLaneWide() {
  const rx = Math.cos(__bus.walkYaw), rz = -Math.sin(__bus.walkYaw);
  return runClearSide(rx, rz) + runClearSide(-rx, -rz) >= 1.5;
}

function runNoteMove(travel, dt) {
  run.speed = dt > 1e-4 ? travel / dt : 0;
  if (!__bus.walkMode || __bus.walkGlide) return;
  const fast = run.speed > 3.1;
  const stride = __bus.roofBridgeWalk ? 0.52 : (fast ? 0.88 : 0.72);
  if (travel > 1e-4) {
    run.stepDist = (run.stepDist || 0) + travel;
    if (run.stepDist >= stride) {
      run.stepDist %= stride;
      const wet = __bus.wxNow.rain > 0.15;
      const surface = __bus.roofBridgeWalk ? "plank" : (__bus.roofStay ? (wet ? "wet" : "roof") : (wet ? "wet" : "dry"));
      __bus.playRunSfx("step", { surface: surface, fast: fast });
    }
  } else {
    run.stepDist = Math.min(run.stepDist || 0, stride * 0.55);
  }
}

function runBellSlow(ud, speed) {
  if (!run.day || !__bus.walkMode || !ud || ud.heat || ud.x == null) return speed;
  const dist = Math.hypot(__bus.walkX - ud.x, __bus.walkZ - ud.z);
  const reach = 1.15;
  if (dist < reach && dist > 0.25) return speed * Math.max(0.35, dist / reach);
  return speed;
}

// Open on the clock the player can see, and still open when the shift holds
// at morning. A counter that is up for the glide and shut at eight is closed.
function runShopTrading(kind) {
  if (!__bus.shopOpenNow(kind)) return false;
  const glide = __bus.stepSky.glide;
  if (!glide || glide.to == null) return true;
  const hour = ((glide.to % 1) + 1) % 1 * 24;
  const span = __bus.SHOP_HOURS[kind];
  if (!span) return hour >= 7 && hour < 23;
  return __bus.hourInSpan(hour, span);
}

function runSlipLive(shop) {
  return !!(shop && shop.slip && (shop.slip.starter || __bus.shopOpenNow(shop.kind)));
}

// The recess plus the doorway. A shuttered bay is always closed. The rest
// follow the gate the player is looking at.
function runInClosedShop(x, z) {
  const pad = 0.22;
  for (let i = 0; i < __bus.shopFronts.length; i++) {
    const f = __bus.shopFronts[i];
    if (!f.shut && runShopTrading(f.kind)) continue;
    if (x > f.x - pad && x < f.x2 + pad && z > f.z - pad && z < f.z2 + pad) return true;
  }
  return false;
}

function runMouth(post) {
  const fx = post.fx, fz = post.fz;
  if (fx == null || fz == null) return null;
  const baseX = post.mouthX != null ? post.mouthX : post.x;
  const baseZ = post.mouthZ != null ? post.mouthZ : post.z;
  const outs = [0.65, 1.05, 1.45, 1.9, 2.35, 2.8];
  for (let i = 0; i < outs.length; i++) {
    const x = baseX + fx * outs[i];
    const z = baseZ + fz * outs[i];
    if (runInClosedShop(x, z)) continue;
    if (__bus.walkInside(x, z) && !__bus.walkBlocked(x, z, { bodies: false, pad: 0.02 })) {
      return { x: x, z: z, rot: post.rot };
    }
  }
  const lastX = baseX + fx * 1.45, lastZ = baseZ + fz * 1.45;
  const spot = __bus.walkClear(lastX, lastZ);
  if (runInClosedShop(spot.x, spot.z)) return null;
  if (!__bus.walkInside(spot.x, spot.z) || __bus.walkBlocked(spot.x, spot.z, { bodies: false, pad: 0.02 })) return null;
  if (Math.hypot(spot.x - baseX, spot.z - baseZ) > 3.2) return null;
  return { x: spot.x, z: spot.z, rot: post.rot };
}

function runShops() {
  if (run.shops) return run.shops;
  const list = [];
  for (let i = 0; i < __bus.shopPosts.length; i++) {
    const post = __bus.shopPosts[i];
    const kp = __bus.keeperByShopPost.get(i);
    // Only enlist shops backed by an active keeperPost so no order ever targets a deduplicated/unplaced post.
    if (!kp || !RUN_KIND_ITEM[post.kind]) continue;
    const mouth = runMouth(post);
    if (!mouth) continue;
    const zone = __bus.zoneAt(mouth.x, mouth.z);
    const street = (__bus.ZONES[zone] && __bus.ZONES[zone].street) || "";
    list.push({
      post: i, keeper: kp, kind: post.kind, x: mouth.x, z: mouth.z, yaw: mouth.rot,
      lotX: post.lotX, lotZ: post.lotZ, lotW: post.lotW, lotD: post.lotD,
      awning: !!post.awning, street: street, next: 0, near: false
    });
  }
  run.shops = list;
  return list;
}

function runSameLot(shop, door) {
  const d = door.deck;
  if (!d || shop.lotX == null) return false;
  return shop.lotX < d.x + d.w && shop.lotX + shop.lotW > d.x &&
    shop.lotZ < d.z + d.d && shop.lotZ + shop.lotD > d.z;
}

function runSitRoll(x, z) {
  const n = Math.abs(Math.floor(x * 12.3 + z * 7.1));
  return (n % 5) < 2;
}

// The carriageway is the ring outside the walls. The pavement there is for
// vehicles. A receiver stays inside the lanes, or up on a deck.
function runOnCarriage(x, z) {
  return z < -0.05 || z > SITE_D + 0.05 || x < -0.05 || x > SITE_W + 0.05;
}

function runLanePlace(x, z) {
  for (let i = 0; i < __bus.VOIDS.length; i++) {
    const v = __bus.VOIDS[i];
    if (!v || v.court || v.notch) continue;
    if (x <= v.x + 0.2 || x >= v.x2 - 0.2 || z <= v.z + 0.2 || z >= v.z2 - 0.2) continue;
    const inset = Math.min(x - v.x, v.x2 - x, z - v.z, v.z2 - z);
    const thick = Math.min(v.x2 - v.x, v.z2 - v.z);
    if (thick < 1.2 || inset <= Math.min(1.35, thick * 0.46)) return "side";
    return "middle";
  }
  return "none";
}

function runLeaveClosed(x, z) {
  if (!runInClosedShop(x, z)) return { x: x, z: z };
  for (let ring = 1; ring <= 10; ring++) {
    const step = 0.34 * ring;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const nx = x + Math.cos(a) * step;
      const nz = z + Math.sin(a) * step;
      if (runInClosedShop(nx, nz) || runOnCarriage(nx, nz)) continue;
      if (!__bus.walkInside(nx, nz) || __bus.walkBlocked(nx, nz, { pad: 0.12, bodies: false })) continue;
      return { x: nx, z: nz };
    }
  }
  return null;
}

function runDestClosed(dest) {
  if (!dest || dest.roof) return false;
  if (dest.keeper && dest.post != null) {
    for (let i = 0; i < __bus.keeperPosts.length; i++) {
      if (__bus.keeperPosts[i].i !== dest.post) continue;
      if (!runShopTrading(__bus.keeperPosts[i].kind)) return true;
      break;
    }
  }
  return runInClosedShop(dest.x, dest.z);
}

function runStepOutOfShop(job) {
  if (!job || job.roof || !runInClosedShop(job.x, job.z)) return;
  const out = runLeaveClosed(job.x, job.z);
  if (!out) return;
  job.x = out.x;
  job.z = out.z;
  if (job.fig && !job.roof) {
    const fy = __bus.groundFootAt(job.x, job.z);
    job.fig.position.set(job.x - SHEAR_K * job.z, fy, job.z);
    if (job.stool) job.stool.position.set(job.x - SHEAR_K * job.z, fy, job.z);
  }
}

function runSpotTaken(x, z) {
  const lim = 2.4 * 2.4;
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    const dest = shops[i].slip && shops[i].slip.dest;
    if (!dest) continue;
    const dx = dest.x - x, dz = dest.z - z;
    if (dx * dx + dz * dz < lim) return true;
  }
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state !== "carried" && j.state !== "dropped") continue;
    const dx = j.x - x, dz = j.z - z;
    if (dx * dx + dz * dz < lim) return true;
  }
  return false;
}

function runRoofSight(x0, z0, x1, z1, deck) {
  if (!deck) return true;
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const blocks = deck.blocks || [];
  const pad = __bus.ROOF_PAD;
  const n = Math.max(2, Math.ceil(dist / 0.25));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const px = x0 + dx * t, pz = z0 + dz * t;
    if (px < deck.x + __bus.ROOF_EDGE || px > deck.x + deck.w - __bus.ROOF_EDGE || pz < deck.z + __bus.ROOF_EDGE || pz > deck.z + deck.d - __bus.ROOF_EDGE) return false;
    for (let b = 0; b < blocks.length; b++) {
      if (__bus.roofBlockHit(blocks[b], px, pz, pad)) return false;
    }
  }
  return true;
}

function runRoofSpot(door, targetDeck, anchorX, anchorZ) {
  const deck = targetDeck || (door && door.deck);
  if (!deck || (door && !door.live)) return null;
  const ax = anchorX != null ? anchorX : door.upX;
  const az = anchorZ != null ? anchorZ : door.upZ;
  const blocks = deck.blocks || [];
  function scan(minStair, needSight) {
    let best = null, bestScore = -1e9;
    for (let ix = 0; ix < 5; ix++) {
      for (let iz = 0; iz < 5; iz++) {
        const x = deck.x + 0.8 + Math.max(0.4, deck.w - 1.6) * (ix / 4);
        const z = deck.z + 0.8 + Math.max(0.4, deck.d - 1.6) * (iz / 4);
        if (x < deck.x + 0.65 || x > deck.x + deck.w - 0.65) continue;
        if (z < deck.z + 0.65 || z > deck.z + deck.d - 0.65) continue;
        if (!__bus.roofDeckSpotClear(deck, x, z)) continue;
        const stair = Math.hypot(x - ax, z - az);
        if (stair < minStair) continue;
        let hit = false;
        for (let b = 0; b < blocks.length; b++) {
          if (__bus.roofBlockHit(blocks[b], x, z, 0.28)) { hit = true; break; }
        }
        if (hit) continue;
        const sight = runRoofSight(ax, az, x, z, deck);
        if (needSight && !sight) continue;
        if (!sight && !__bus.roofDeckReachable(deck, ax, az, x, z)) continue;
        const edge = Math.min(x - deck.x, deck.x + deck.w - x, z - deck.z, deck.z + deck.d - z);
        const score = stair * 0.35 - edge + (sight ? 2.5 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = { x: x, z: z, y: deck.y, sit: runSitRoll(x, z) };
        }
      }
    }
    return best;
  }
  return scan(1.65, true) || scan(1.15, true) || scan(1.65, false) || scan(1.15, false);
}

function runPickClusterDeck(door, salt) {
  if (!door || !door.deck) return null;
  const root = door.deck;
  if ((root.clusterSize || 1) >= 2 && root.links && root.links.length) {
    const seen = new Set([root]);
    const q = [{ deck: root, hops: 0, landX: door.upX, landZ: door.upZ }];
    const nbs = [];
    while (q.length) {
      const cur = q.shift();
      if (cur.hops >= 2) continue;
      const links = cur.deck.links || [];
      for (let i = 0; i < links.length; i++) {
        const lk = links[i];
        if (!lk.to || seen.has(lk.to)) continue;
        seen.add(lk.to);
        const rec = { deck: lk.to, hops: cur.hops + 1, landX: lk.landX, landZ: lk.landZ };
        nbs.push(rec);
        q.push(rec);
      }
    }
    if (nbs.length) {
      const start = Math.abs(((salt || 1) * 2654435761) | 0) % nbs.length;
      for (let k = 0; k < nbs.length; k++) {
        const nb = nbs[(start + k) % nbs.length];
        const spot = runRoofSpot(door, nb.deck, nb.landX, nb.landZ);
        if (spot && !runSpotTaken(spot.x, spot.z)) {
          return { deck: nb.deck, spot: spot, hops: nb.hops, anchorX: nb.landX, anchorZ: nb.landZ };
        }
      }
    }
  }
  const own = runRoofSpot(door, root, door.upX, door.upZ);
  if (!own || runSpotTaken(own.x, own.z)) return null;
  return { deck: root, spot: own, hops: 0, anchorX: door.upX, anchorZ: door.upZ };
}

function runMarkKind(x, z, selfKind) {
  let best = null, bestD = 14;
  const shops = runShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s.kind === selfKind || !runShopTrading(s.kind)) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? best.kind : "";
}

function runMark(x, z, selfKind) {
  const k = runMarkKind(x, z, selfKind);
  return k ? runShopName(k) : "";
}

function runDestLine(dest) {
  const street = runStreet(dest.street);
  const mark = dest.markKind ? runShopName(dest.markKind) : (dest.mark || "");
  if (dest.roof) {
    const tail = mark ? mark + runText("stair") : "";
    if (__bus.lang === "en") return runText("roof") + " · " + street + (mark ? " · beside the " + mark + runText("stair") : "");
    return runText("roof") + " · " + street + (tail ? " · " + tail : "");
  }
  if (dest.keeper) {
    const who = mark || "";
    if (__bus.lang === "en") return street + (who ? " · the " + who + runText("keeper") : " · a shopkeeper");
    if (__bus.lang === "ja") return street + " · " + (who ? who + runText("keeper") : "店主");
    return street + " · " + who + runText("keeper");
  }
  const tail = mark ? mark + runText("beside") : runText("door");
  if (__bus.lang === "en") return street + (mark ? " · the " + mark + runText("beside") : " · " + runText("door"));
  return street + " · " + tail;
}

function runMouthFar(x, z, shop) {
  const shops = runShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s === shop) continue;
    const dx = s.x - x, dz = s.z - z;
    if (dx * dx + dz * dz < 1.45 * 1.45) return false;
  }
  return true;
}

function runStandClear(x, z, shop, loose) {
  if (runOnCarriage(x, z) || !__bus.walkInside(x, z)) return false;
  if (runInClosedShop(x, z)) return false;
  if (__bus.walkBlocked(x, z, { pad: 0.12, bodies: false })) return false;
  if (!runMouthFar(x, z, shop)) return false;
  const dx = x - shop.x, dz = z - shop.z;
  if (dx * dx + dz * dz < 1.35 * 1.35) return false;
  if (runSpotTaken(x, z)) return false;
  const place = runLanePlace(x, z);
  if (place === "middle") return false;
  if (!loose && place !== "side") return false;
  return true;
}

// How far the body can look before a wall, the deck edge, or the carriageway.
function runClearAhead(x, z, yaw, roofDoor) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const deck = roofDoor && roofDoor.deck;
  const blocks = deck && (deck.blocks || []);
  let reach = 0;
  for (let s = 0.4; s <= 3.6; s += 0.4) {
    const px = x + fx * s, pz = z + fz * s;
    if (deck) {
      if (px < deck.x + __bus.ROOF_EDGE || px > deck.x + deck.w - __bus.ROOF_EDGE) break;
      if (pz < deck.z + __bus.ROOF_EDGE || pz > deck.z + deck.d - __bus.ROOF_EDGE) break;
      let hit = false;
      for (let b = 0; b < blocks.length; b++) {
        if (__bus.roofBlockHit(blocks[b], px, pz, 0.16)) { hit = true; break; }
      }
      if (hit) break;
    } else if (runOnCarriage(px, pz) || !__bus.walkInside(px, pz) || __bus.walkBlocked(px, pz, { pad: 0.1, bodies: false })) break;
    reach = s;
  }
  return reach;
}

// Face the open lane. The shop's outward heading is only a hint: a wall in
// that direction loses to the alley that actually stays clear.
function runFaceOpen(x, z, hint, roofDoor) {
  let bestYaw = hint || 0;
  let best = -1;
  for (let i = 0; i < 16; i++) {
    const yaw = (hint || 0) + i * Math.PI / 8;
    const reach = runClearAhead(x, z, yaw, roofDoor);
    const align = Math.cos(yaw - (hint || 0));
    const score = reach + (align > 0.7 ? 0.45 : 0);
    if (score > best + 1e-6) { best = score; bestYaw = yaw; }
  }
  return bestYaw;
}

// Beside the door, on the alley side, not in the mouth and not out on the road.
// About two in five sit. The stool is theirs. They look down the open lane.
function runStandOffShop(shop) {
  if (!shop || !runShopTrading(shop.kind)) return null;
  const yaw = shop.yaw || 0;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const sit = runSitRoll(shop.x + 4, shop.z + 2);
  const sides = [1.55, -1.55, 2.15, -2.15, 2.75, -2.75];
  const outs = [0.55, 0.95, 1.35];
  function seek(loose) {
    for (let s = 0; s < sides.length; s++) {
      for (let o = 0; o < outs.length; o++) {
        const x = shop.x + fx * outs[o] + rx * sides[s];
        const z = shop.z + fz * outs[o] + rz * sides[s];
        if (!runStandClear(x, z, shop, loose)) continue;
        return { x: x, z: z, yaw: runFaceOpen(x, z, yaw), sit: sit };
      }
    }
    return null;
  }
  return seek(false) || seek(true);
}

function runSector(x, z) {
  const col = x < 70 ? 0 : x < 140 ? 1 : 2;
  const row = z < 60 ? 0 : 1;
  return row * 3 + col;
}

function runIsAlley(x, z) {
  if (x < 8 || x > SITE_W - 8 || z < 8 || z > SITE_D - 8) return false;
  const zId = __bus.zoneAt(x, z);
  if (zId === "lane" || zId === "core") return true;
  for (let i = 0; i < __bus.VOIDS.length; i++) {
    const v = __bus.VOIDS[i];
    if (!v || v.court || v.notch) continue;
    if (x > v.x && x < v.x2 && z > v.z && z < v.z2) {
      return Math.min(v.x2 - v.x, v.z2 - v.z) <= 1.85;
    }
  }
  return false;
}

function runNoteHistory(dest) {
  if (!run.recentStreets) run.recentStreets = [];
  if (!run.recentDoors) run.recentDoors = [];
  if (!run.recentSectors) run.recentSectors = [];
  if (dest.street) {
    run.recentStreets.push(dest.street);
    if (run.recentStreets.length > 5) run.recentStreets.shift();
  }
  if (dest.door >= 0) {
    run.recentDoors.push(dest.door);
    if (run.recentDoors.length > 5) run.recentDoors.shift();
  }
  run.recentSectors.push(runSector(dest.x, dest.z));
  if (run.recentSectors.length > 4) run.recentSectors.shift();
}

function runDestReachable(shop, dest) {
  if (!shop || !dest) return false;
  if (dest.roof) {
    const tDeck = dest.roofDeck || (dest.door >= 0 && __bus.roofDoors[dest.door] ? __bus.roofDoors[dest.door].deck : null);
    const entry = __bus.roofBestClusterEntry(tDeck, shop.x, shop.z) || (dest.door >= 0 ? __bus.roofDoors[dest.door] : null);
    if (entry && __bus.runFindPath(shop.x, shop.z, entry.x, entry.z)) return true;
    const all = __bus.roofClusterDoors(tDeck);
    for (let i = 0; i < all.length; i++) {
      if (all[i].door !== entry && __bus.runFindPath(shop.x, shop.z, all[i].door.x, all[i].door.z)) return true;
    }
    return false;
  }
  return !!__bus.runFindPath(shop.x, shop.z, dest.x, dest.z);
}

function runPickFromPool(pool, salt, shop) {
  if (!pool.length) return null;
  pool.sort(function (a, b) { return b.score - a.score; });
  const top = Math.min(6, pool.length);
  const start = Math.abs(((salt || 1) * 2654435761) | 0) % top;
  for (let k = 0; k < top; k++) {
    const dest = pool[(start + k) % top].dest;
    if (!shop || runDestReachable(shop, dest)) return dest;
  }
  const lim = Math.min(20, pool.length);
  for (let k = top; k < lim; k++) {
    const dest = pool[k].dest;
    if (!shop || runDestReachable(shop, dest)) return dest;
  }
  return null;
}

function runFareValue(cls, dest) {
  const cfg = RUN_TIERS[cls] || RUN_TIERS.green;
  const span = Math.max(1, cfg.maxD - cfg.minD);
  const t = Math.max(0, Math.min(1, ((dest.dist || cfg.minD) - cfg.minD) / span));
  let fee = Math.round(cfg.baseMin + (cfg.baseMax - cfg.baseMin) * t);
  if (dest.alley) fee += 3;
  if (dest.crossSector) fee += 4;
  if (dest.roof && ((dest.roofHops || 0) >= 1 || (dest.clusterSize || 1) >= 3)) fee += 4;
  return fee;
}

function runPickKeeper(shop, maxDist, salt) {
  const cfg = RUN_TIERS.yellow;
  const cap = maxDist || cfg.maxD;
  const minD = cfg.minD;
  const srcSec = runSector(shop.x, shop.z);
  const shops = runShops();
  const pool = [];
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s === shop || s.slip) continue;
    if (!runOrderReady(s.kind)) continue;
    const d = Math.hypot(s.x - shop.x, s.z - shop.z);
    if (d < minD || d > cap) continue;
    if (runInClosedShop(s.x, s.z)) continue;
    if (runOnCarriage(s.x, s.z) || !__bus.walkInside(s.x, s.z)) continue;
    if (__bus.walkBlocked(s.x, s.z, { pad: 0.06, bodies: false })) continue;
    if (runSpotTaken(s.x, s.z)) continue;
    const post = runKeeperPost(s);
    if (!post || runInClosedShop(post.x, post.z)) continue;
    const sec = runSector(s.x, s.z);
    const alley = runIsAlley(s.x, s.z);
    let score = 40 - Math.abs(d - cfg.targetD) * 0.45;
    if (s.street !== shop.street) score += 18;
    if (sec !== srcSec) score += 22;
    if (alley) score += 14;
    if (run.recentStreets && run.recentStreets.indexOf(s.street) >= 0) score -= 24;
    if (run.recentSectors && run.recentSectors.indexOf(sec) >= 0) score -= 14;
    pool.push({
      score: score,
      dest: {
        roof: false, keeper: true, post: post.i, sit: post.stance === "sit",
        x: s.x, z: s.z, y: __bus.GROUND_Y, yaw: post.rot,
        street: s.street, markKind: s.kind, mark: runShopName(s.kind), dist: d, door: -1,
        alley: alley, crossSector: sec !== srcSec
      }
    });
  }
  return runPickFromPool(pool, (salt || run.seq) + 7, shop);
}

function runPickDest(shop, mode, maxDist, salt) {
  if (mode === "keeper") return runPickKeeper(shop, maxDist, salt);
  const wantRoof = mode === "roof";
  const cfg = wantRoof ? RUN_TIERS.red : RUN_TIERS.green;
  const cap = maxDist || cfg.maxD;
  const minD = mode === "near" ? 10 : cfg.minD;
  const srcSec = runSector(shop.x, shop.z);
  const pool = [];
  if (!wantRoof) {
    const shops = runShops();
    for (let i = 0; i < shops.length; i++) {
      const s = shops[i];
      if (s === shop || !runShopTrading(s.kind)) continue;
      const d = Math.hypot(s.x - shop.x, s.z - shop.z);
      if (d < minD || d > cap) continue;
      const stand = runStandOffShop(s);
      if (!stand) continue;
      const alley = runIsAlley(stand.x, stand.z);
      const sec = runSector(stand.x, stand.z);
      let score = 36 - Math.abs(d - cfg.targetD) * 0.55;
      if (alley) score += 24;
      if (s.street !== shop.street) score += 14;
      if (sec !== srcSec) score += 10;
      if (run.recentStreets && run.recentStreets.indexOf(s.street) >= 0) score -= 18;
      if (run.recentSectors && run.recentSectors.indexOf(sec) >= 0) score -= 10;
      const mk = runMarkKind(stand.x, stand.z, s.kind);
      pool.push({
        score: score,
        dest: {
          roof: false, keeper: false, sit: !!stand.sit,
          x: stand.x, z: stand.z, y: __bus.GROUND_Y, yaw: stand.yaw,
          street: s.street, markKind: mk, mark: mk ? runShopName(mk) : "", dist: d, door: -1,
          alley: alley, crossSector: sec !== srcSec
        }
      });
    }
  }
  if (wantRoof || (mode === "either" && !pool.length)) {
    for (let i = 0; i < __bus.roofDoors.length; i++) {
      const door = __bus.roofDoors[i];
      if (!door.live || runSameLot(shop, door)) continue;
      const d = Math.hypot(door.x - shop.x, door.z - shop.z);
      if (d < minD || d > cap) continue;
      const picked = runPickClusterDeck(door, (salt || run.seq) + i * 7);
      if (!picked || !picked.spot) continue;
      const spot = picked.spot;
      const zone = __bus.zoneAt(door.x, door.z);
      const street = (__bus.ZONES[zone] && __bus.ZONES[zone].street) || "";
      const sec = runSector(door.x, door.z);
      const clusterSize = (door.deck && door.deck.clusterSize) || 1;
      let score = 42 - Math.abs(d - cfg.targetD) * 0.38;
      if (picked.hops >= 1) score += 16;
      if (clusterSize >= 3) score += 22;
      else if (clusterSize === 2) score += 12;
      if (sec !== srcSec) score += 20;
      if (street !== shop.street) score += 12;
      if (run.recentDoors && run.recentDoors.indexOf(i) >= 0) score -= 35;
      if (run.recentSectors && run.recentSectors.indexOf(sec) >= 0) score -= 12;
      const rmk = runMarkKind(door.x, door.z, shop.kind);
      pool.push({
        score: score,
        dest: {
          roof: true, keeper: false, sit: !!spot.sit,
          x: spot.x, z: spot.z, y: spot.y,
          yaw: runFaceOpen(spot.x, spot.z, Math.atan2(spot.x - picked.anchorX, spot.z - picked.anchorZ), { deck: picked.deck }),
          street: street,
          markKind: rmk,
          mark: rmk ? runShopName(rmk) : "",
          dist: d, door: i, roofDeck: picked.deck, roofHops: picked.hops,
          clusterSize: clusterSize, crossSector: sec !== srcSec
        }
      });
    }
  }
  return runPickFromPool(pool, (salt || run.seq) + 13, shop);
}

function runSecondsLeft(kind) {
  const span = __bus.SHOP_HOURS[kind];
  if (!span) return 0;
  const hour = __bus.clockHour();
  const open = span[0], close = span[1];
  let left = 0;
  if (close > open) {
    if (hour < open || hour >= close) return 0;
    left = close - hour;
  } else {
    if (hour >= close && hour < open) return 0;
    left = hour >= open ? (24 - hour + close) : (close - hour);
  }
  return left * (__bus.stepSky.day / 24);
}

// One in-game hour. A counter stops offering in that last hour once another
// trade is already open, so the handoff does not leave a gap with no order.
function runOrderLead() {
  const day = __bus.stepSky.day > 0 ? __bus.stepSky.day : 120;
  return day / 24;
}

function runOrderReady(kind) {
  if (!RUN_KIND_ITEM[kind] || !runShopTrading(kind)) return false;
  const left = runSecondsLeft(kind);
  if (left <= 0) return false;
  if (left >= runOrderLead()) return true;
  const kinds = Object.keys(RUN_KIND_ITEM);
  for (let i = 0; i < kinds.length; i++) {
    const other = kinds[i];
    if (other === kind) continue;
    if (runShopTrading(other) && runSecondsLeft(other) >= runOrderLead()) return false;
  }
  return true;
}

function runAnyOrderOpen() {
  const active = runSlipShops();
  for (let i = 0; i < active.length; i++) {
    if (runSlipLive(active[i])) return true;
  }
  const kinds = Object.keys(RUN_KIND_ITEM);
  for (let i = 0; i < kinds.length; i++) {
    if (__bus.shopOpenNow(kinds[i])) return true;
  }
  return false;
}

function runCanPost(shop, now) {
  if (run.ended || run.sheet) return false;
  if (now < shop.next) return false;
  return runOrderReady(shop.kind);
}

function runChooseItem(kind, salt) {
  const list = RUN_KIND_ITEM[kind];
  return list[salt % list.length];
}

function runMakeSlip(shop, itemKey, dest) {
  return {
    shop: shop, item: itemKey, dest: dest, born: performance.now() * 0.001,
    slots: RUN_ITEM[itemKey].slots
  };
}

function runSlipShops() {
  return run.slipShops || (run.slipShops = []);
}

function runSetShopSlip(shop, slip) {
  if (!shop) return;
  const list = runSlipShops();
  const idx = list.indexOf(shop);
  shop.slip = slip || null;
  if (shop.slip) {
    if (idx < 0) list.push(shop);
  } else {
    if (idx >= 0) list.splice(idx, 1);
    if (shop.holo && typeof runParkHolo === "function") runParkHolo(shop);
  }
}

function runLay(shop, itemKey, dest, now, cls) {
  shop.next = now + 8;
  const slip = runMakeSlip(shop, itemKey, dest);
  slip.class = cls || "green";
  slip.base = FARE_BASE[slip.class] || FARE_BASE.green;
  runSetShopSlip(shop, slip);
}

function runLayFare(shop, cls, now, salt) {
  let dest = null;
  if (cls === "red") {
    dest = runPickDest(shop, "roof", RUN_TIERS.red.maxD, salt) || runPickDest(shop, "roof", 220, salt);
  } else if (cls === "yellow") {
    dest = runPickDest(shop, "keeper", RUN_TIERS.yellow.maxD, salt) || runPickDest(shop, "keeper", 160, salt);
  } else {
    dest = runPickDest(shop, "alley", RUN_TIERS.green.maxD, salt) || runPickDest(shop, "near", 48, salt);
  }
  if (!dest) return false;
  runLay(shop, runChooseItem(shop.kind, salt), dest, now, cls);
  shop.slip.base = runFareValue(cls, dest);
  runNoteHistory(dest);
  return true;
}

function runSlipCount() {
  return runSlipShops().length;
}

function runOffer(now) {
  if (run.ended || run.sheet || !__bus.walkMode || !run.day) return;
  const active = runSlipShops();
  for (let i = active.length - 1; i >= 0; i--) {
    const s = active[i];
    if (!s.slip || (!s.slip.starter && !runShopTrading(s.kind)) || Math.hypot(__bus.walkX - s.x, __bus.walkZ - s.z) > 115 || runDestClosed(s.slip.dest)) {
      runSetShopSlip(s, null);
    }
  }
  const activeCount = active.length;
  if (activeCount >= 4) return;
  if (now < run.layAt) return;
  run.layAt = now + 0.25;
  const shops = runShops();
  const have = { green: 0, yellow: 0, red: 0 };
  const slipSectors = new Set();
  const slipStreets = new Set();
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    const sl = s.slip;
    if (!sl) continue;
    if (sl.class && have[sl.class] != null) have[sl.class]++;
    slipSectors.add(runSector(s.x, s.z));
    if (s.street) slipStreets.add(s.street);
  }
  const order = [];
  if (!have.green) order.push("green");
  if (!have.yellow) order.push("yellow");
  if (!have.red) order.push("red");
  if (!order.length) order.push((run.seq % 2) ? "red" : "yellow", "green");
  const playerSec = runSector(__bus.walkX, __bus.walkZ);
  // First 2 slips stay reachable locally; slips 3-4 pull the player deeper into other sectors/alleys.
  const bands = activeCount < 2
    ? [{ min: 4, max: 52, preferFar: false }, { min: 0, max: 95, preferFar: false }, { min: 0, max: 280, preferFar: false }]
    : [{ min: 28, max: 110, preferFar: true }, { min: 10, max: 140, preferFar: true }, { min: 0, max: 280, preferFar: false }];
  // Budget at most 1 A* reachability check per tick with a lower pop cap so order spawning never hitches.
  let astarBudget = 1;
  for (let b = 0; b < bands.length; b++) {
    const band = bands[b];
    const candidates = [];
    for (let i = 0; i < shops.length; i++) {
      const s = shops[i];
      if (s.slip || !runCanPost(s, now)) continue;
      const d = Math.hypot(__bus.walkX - s.x, __bus.walkZ - s.z);
      if (d < band.min || d > band.max) continue;
      const sec = runSector(s.x, s.z);
      let score = band.preferFar ? (32 - Math.abs(d - 64) * 0.35) : (40 - d * 0.55);
      if (runIsAlley(s.x, s.z)) score += 16;
      if (band.preferFar && sec !== playerSec) score += 20;
      if (!slipSectors.has(sec)) score += 18;
      if (s.street && !slipStreets.has(s.street)) score += 14;
      candidates.push({ s: s, d: d, score: score });
    }
    if (!candidates.length) continue;
    candidates.sort(function (x, y) { return y.score - x.score; });
    for (let c = 0; c < order.length; c++) {
      const cap = Math.min(8, candidates.length);
      for (let i = 0; i < cap; i++) {
        const pick = candidates[(i + run.seq + c) % cap];
        if (!__bus.roofStay) {
          if (astarBudget <= 0) { run.seq++; return; }
          astarBudget--;
          if (!__bus.runFindPath(__bus.walkX, __bus.walkZ, pick.s.x, pick.s.z, 10000)) {
            run.seq++;
            return;
          }
        }
        if (runLayFare(pick.s, order[c], now, run.seq + i + c)) return;
      }
    }
  }
}

function runExpire() {}

function plantMorning(now) {
  const morning = DAY_START;
  __bus.stepSky.glide = null;
  __bus.stepSky.hold = null;
  __bus.stepSky.clock = morning;
  __bus.stepSky.origin = morning;
  __bus.stepSky.t0 = now;
  __bus.darkness = __bus.darknessOf(morning);
  __bus.night = __bus.darkness > 0.55;
  __bus.placeSun(morning);
  __bus.paintSky();
  __bus.paintClock(true);
}

function runPlaceAtEntry() {
  if (__bus.roofStay) {
    __bus.clearRoofVisit();
    __bus.roofStay = null;
    __bus.setFloor(14);
  }
  __bus.walkGlide = null;
  __bus.roofBridgeWalk = null;
  const pose = __bus.walkEntryPose();
  const spot = __bus.walkClear(pose.x, pose.z);
  __bus.walkX = spot.x;
  __bus.walkZ = spot.z;
  __bus.walkYaw = pose.yaw;
  __bus.walkPitch = pose.pitch;
  __bus.walkPinned = false;
  __bus.walkHome = { x: __bus.walkX, z: __bus.walkZ };
  __bus.clearNpcsAtEntry();
  __bus.walkHeld.clear();
  __bus.releaseStick();
  __bus.lookDrag = null;
  run.speed = 0;
  run.wasFast = false;
  run.dropCool = 0;
  run.gaitMix = 0;
  run.strideAmp = 0;
  run.riderPhase = 0;
  run.riderFace = __bus.walkYaw + Math.PI;
  __bus.placeWalkEye(0, true);
  runPlaceRider(0, false, 0);
}

function runResetCast() {
  __bus.dropKeepers();
  for (let i = __bus.cityFolk.length - 1; i >= 0; i--) {
    const ud = __bus.cityFolk[i];
    __bus.dropFolk(ud);
    if (ud.flow) {
      __bus.cityFolk.splice(i, 1);
      continue;
    }
    const path = ud.path;
    if (!path) continue;
    const span = Math.max(0.5, path.b - path.a);
    ud.along = ((ud.who || 0) * 5.1 + path.a) % span;
    ud.dir = (ud.who || 0) % 2 ? -1 : 1;
    ud.depart = 0;
    ud.retire = 0;
    ud.wait = 0;
    ud.act = null;
    const frame = __bus.walkerFrame(path, ud.along, ud.dir);
    ud.x = frame.worldX;
    ud.z = frame.worldZ;
    ud.y = path.y == null ? __bus.GROUND_Y : path.y;
    ud.yaw = frame.yaw;
  }
  for (let i = __bus.alleyHeat.length - 1; i >= 0; i--) __bus.dropHeatOne(__bus.alleyHeat[i]);
  __bus.heat.phase = "quiet";
  __bus.heat.t = 0;
  __bus.heat.spot = null;
  __bus.heat.leaving = false;
  for (let i = __bus.gangFight.length - 1; i >= 0; i--) __bus.dropGangOne(__bus.gangFight[i]);
  __bus.gang.leaving = false;
  __bus.dropSleepMeshes();
  __bus.renderWetReflection.figs = null;
}

function runOpenDay(now, restart) {
  if (run.ended) return;
  run.day = true;
  run.sheet = false;
  run.seeded = false;
  run.intro = 3;
  run.shift = SHIFT_SECS;
  run.lastTickSec = -1;
  run.earned = 0;
  run.log = [];
  run.t0 = now;
  run.survivedAt = now;
  run.timeFlash = 0;
  run.cashFlash = 0;
  run.cashDown = false;
  runClearFx();
  if (restart) {
    run.purse = START_PURSE;
    run.slips = [];
    run.runs = [];
    run.openRun = null;
    run.layAt = 0;
    run.seq = 1;
    run.recentStreets = [];
    run.recentDoors = [];
    run.recentSectors = [];
    runForgetJobs();
  }
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    shops[i].slip = null;
    shops[i].next = 0;
    if (restart) runParkHolo(shops[i]);
  }
  runSlipShops().length = 0;
  if (restart) {
    runResetCast();
    runPlaceAtEntry();
    __bus.miniMapReset();
    __bus.playRunSfx("shiftStart");
  }
  __bus.todLock = null;
  __bus.markAir("tod-seg", "auto");
  if (restart) {
    // A failed shift starts the day over. The hour it stopped on does not carry.
    plantMorning(now);
  } else {
    // Keep the current time of day as-is when starting the game (no intro glide to 8:00 AM).
    const cur = ((__bus.stepSky.clock == null ? __bus.OPEN_CLOCK : __bus.stepSky.clock) % 1 + 1) % 1;
    __bus.stepSky.glide = null;
    __bus.stepSky.hold = null;
    __bus.stepSky.clock = cur;
    __bus.stepSky.origin = cur;
    __bus.stepSky.t0 = now;
  }
  const tod = document.getElementById("tod-seg");
  if (tod) tod.querySelectorAll("button").forEach(b => { b.disabled = true; });
  if (restart || !run.morning) {
    run.morning = true;
    __bus.setWeather("clear");
    if (__bus.stepSky.glide && __bus.wxT1 > now) __bus.wxT1 = __bus.stepSky.glide.t1;
  }
  __bus.wxLock = false;
  __bus.markAir("wx-seg", "auto");
  __bus.stepSky.until = now + 36 + Math.random() * 48;
}

function runSeed(now) {
  run.seeded = true;
  const tNow = now != null ? now : performance.now() * 0.001;
  const shops = runShops();
  if (!shops.length) return;
  const fx = -Math.sin(__bus.walkYaw);
  const fz = -Math.cos(__bus.walkYaw);
  const openAhead = [];
  const anyAhead = [];
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s.slip || !RUN_KIND_ITEM[s.kind]) continue;
    const dx = s.x - __bus.walkX;
    const dz = s.z - __bus.walkZ;
    const d = Math.hypot(dx, dz);
    if (d < 2 || d > 55) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (dot < 0.2) continue;
    // Prefer a shop directly ahead within ~6-24 m so the player spots it immediately.
    const score = dot * 32 - Math.abs(d - 14) * 1.15;
    const rec = { s: s, d: d, score: score };
    if (runShopTrading(s.kind)) openAhead.push(rec);
    anyAhead.push(rec);
  }
  const sortByScore = function (a, b) { return b.score - a.score; };
  openAhead.sort(sortByScore);
  anyAhead.sort(sortByScore);
  const pools = [openAhead, anyAhead];
  for (let p = 0; p < pools.length; p++) {
    const list = pools[p];
    const cap = Math.min(8, list.length);
    for (let i = 0; i < cap; i++) {
      const s = list[i].s;
      if (!__bus.roofStay && !__bus.runFindPath(__bus.walkX, __bus.walkZ, s.x, s.z, 10000)) continue;
      if (runLayFare(s, "green", tNow, run.seq + i) || runLayFare(s, "yellow", tNow, run.seq + i + 1)) {
        if (s.slip) s.slip.starter = true;
        run.seq++;
        return;
      }
    }
  }
}

function runBegin(now) {
  if (run.day) return;
  runOpenDay(now);
}

function runLogOf(id) {
  const log = run.log || [];
  for (let i = 0; i < log.length; i++) if (log[i].id === id) return log[i];
  return null;
}

function runDeltaClock(sec) {
  const sign = sec < 0 ? "−" : "+";
  const s = Math.abs(Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return sign + m + ":" + (r < 10 ? "0" : "") + r;
}

function runDeltaCash(n) {
  const sign = n < 0 ? "−" : "+";
  return sign + "$" + Math.abs(Math.round(n));
}

function runNotice(kind, delta, now) {
  if (!delta) return;
  run.notices.push({ id: run.noteSeq++, kind: kind, delta: delta, t0: now, life: 1.7 });
}

function runBurst(x, y, z, hex, now, scale0) {
  if (!runBurst.geo) {
    runBurst.geo = new THREE.RingGeometry(0.42, 0.58, 28);
    runBurst.geo.rotateX(-Math.PI / 2);
  }
  let entry = runBurstPool.pop();
  if (!entry) {
    const mat = runGlowMat(hex);
    const mesh = new THREE.Mesh(runBurst.geo, mat);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    entry = { mesh: mesh, mat: mat };
  } else {
    entry.mat.color.setHex(hex);
    entry.mat.opacity = 1;
    entry.mesh.visible = true;
  }
  entry.mesh.position.set(x, y + 0.06, z);
  entry.mesh.scale.setScalar(scale0 || 1);
  run.bursts.push({ mesh: entry.mesh, mat: entry.mat, entry: entry, t0: now, life: 0.9, scale0: scale0 || 1 });
}

function runPayoff(now, timeDelta, cashDelta, job) {
  if (timeDelta) {
    run.shift += timeDelta;
    run.timeFlash = now + 0.9;
    runNotice("time", timeDelta, now);
  }
  if (cashDelta) {
    run.purse += cashDelta;
    if (cashDelta > 0) run.earned += cashDelta;
    run.cashFlash = now + 0.9;
    run.cashDown = cashDelta < 0;
    runNotice("cash", cashDelta, now);
  }
  const y = job && job.roof ? (job.y || __bus.GROUND_Y) : __bus.GROUND_Y;
  const x = job && job.x != null ? job.x : __bus.walkX;
  const z = job && job.z != null ? job.z : __bus.walkZ;
  if (timeDelta) runBurst(x, y, z, 0x3dff88, now, 1);
  if (cashDelta > 0) runBurst(x, y, z, 0xffc56a, now, 1.4);
  if (cashDelta < 0) runBurst(x, y, z, 0xff3a2a, now, 1);
}

function runStepBursts(now) {
  const list = run.bursts || [];
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    const u = b.life > 0 ? (now - b.t0) / b.life : 1;
    if (u >= 1) {
      b.mesh.visible = false;
      if (b.entry) runBurstPool.push(b.entry);
      list.splice(i, 1);
      continue;
    }
    b.mesh.scale.setScalar(b.scale0 * (1 + u * 5.5));
    b.mat.opacity = (1 - u) * (1 - u);
  }
}

function runPlaceFx() {
  const root = document.getElementById("run-fx");
  if (!root || root.hidden || !root.children.length) return;
  const clock = document.getElementById("run-clock");
  if (!clock || clock.hidden || getComputedStyle(clock).display === "none") return;
  const ub = __bus.uiBounds();
  const cr = clock.getBoundingClientRect();
  if (cr.height < 1) return;
  const topY = Math.round(cr.bottom + 6);
  const leftX = Math.max(Math.round(ub.left + ub.padL), Math.round(cr.left));
  const fxH = Math.max(36, root.getBoundingClientRect().height || 36);
  root.style.left = leftX + "px";
  root.style.right = "auto";
  root.style.top = topY + "px";
  root.style.fontSize = "";
  root.style.maxWidth = "";
  let rightEdge = ub.right - ub.padR - 8;
  const header = document.querySelector("header.panel");
  const hr = (header && !header.hidden && getComputedStyle(header).display !== "none") ? header.getBoundingClientRect() : null;
  if (hr && hr.width > 1 && hr.height > 1 && topY < hr.bottom + 6 && topY + fxH > hr.top - 4 && hr.left > leftX + 24) {
    rightEdge = Math.min(rightEdge, hr.left - 10);
  }
  const purse = document.getElementById("wx-purse");
  const pr = (purse && !purse.hidden && getComputedStyle(purse).display !== "none") ? purse.getBoundingClientRect() : null;
  if (pr && pr.width > 1 && pr.height > 1 && topY < pr.bottom + 6 && topY + fxH > pr.top - 4 && pr.left > leftX + 24) {
    rightEdge = Math.min(rightEdge, pr.left - 10);
  }
  const arrows = document.getElementById("run-arrows");
  const ar = (arrows && !arrows.hidden && getComputedStyle(arrows).display !== "none") ? arrows.getBoundingClientRect() : null;
  if (ar && ar.width > 1 && ar.height > 1 && topY < ar.bottom + 6 && topY + fxH > ar.top - 4 && ar.left > leftX + 24) {
    rightEdge = Math.min(rightEdge, ar.left - 10);
  }
  const room = Math.floor(rightEdge - leftX);
  if (!(room > 32)) return;
  let need = 0;
  for (let i = 0; i < root.children.length; i++) if (!root.children[i].hidden) need = Math.max(need, root.children[i].scrollWidth);
  if (need > room + 1) root.style.fontSize = Math.max(9, 11 * room / need).toFixed(2) + "px";
  root.style.maxWidth = room + "px";
}

function runPlaceCash() {
  const root = document.getElementById("run-cash");
  if (!root || root.hidden || !root.children.length) return;
  const purse = document.getElementById("wx-purse");
  const purseVal = document.getElementById("wx-purse-val") || purse;
  if (!purse || purse.hidden || !purseVal || !purseVal.textContent || getComputedStyle(purse).display === "none") return;
  const ub = __bus.uiBounds();
  const pr = purse.getBoundingClientRect();
  if (pr.height < 1) return;
  let topY = Math.round(pr.bottom + 6);
  let rightEdge = pr.right;
  const cashH = Math.max(36, root.getBoundingClientRect().height || 36);
  root.style.left = "auto";
  root.style.fontSize = "";
  root.style.maxWidth = "";
  let leftEdge = ub.left + ub.padL + 8;
  const center = document.getElementById("run-center");
  const ctr = (center && getComputedStyle(center).display !== "none") ? center.getBoundingClientRect() : null;
  if (ctr && ctr.width > 1 && ctr.height > 1 && topY < ctr.bottom + 6 && topY + cashH > ctr.top && ctr.right < rightEdge - 24) {
    leftEdge = Math.max(leftEdge, ctr.right + 10);
  }
  const mapDock = document.getElementById("map-dock");
  const mr = (mapDock && getComputedStyle(mapDock).display !== "none") ? mapDock.getBoundingClientRect() : null;
  const arrows = document.getElementById("run-arrows");
  if (arrows && !arrows.hidden && getComputedStyle(arrows).display !== "none") {
    const ar = arrows.getBoundingClientRect();
    if (ar.width > 1 && ar.height > 1 && topY < ar.bottom + 6 && topY + cashH > ar.top - 4) {
      if (ar.right < rightEdge - 24) {
        leftEdge = Math.max(leftEdge, ar.right + 10);
      } else {
        // Arrows are dropped under Top-Right (#drop-right): push #run-cash below arrows or shift left of arrows.
        const belowY = Math.round(ar.bottom + 6);
        const mapTop = (mr && mr.height > 1) ? mr.top : (ub.bottom - ub.padB);
        if (belowY + cashH + 6 <= mapTop) {
          topY = belowY;
        } else if (ar.left - 10 - leftEdge >= 64) {
          rightEdge = ar.left - 10;
        } else {
          topY = Math.max(Math.round(pr.bottom + 4), Math.min(belowY, Math.round(mapTop - cashH - 6)));
        }
      }
    }
  }
  const rightOff = Math.max(0, Math.round(ub.right - rightEdge));
  root.style.right = rightOff + "px";
  root.style.top = topY + "px";
  const room = Math.floor(rightEdge - leftEdge);
  if (!(room > 32)) return;
  let need = 0;
  for (let i = 0; i < root.children.length; i++) if (!root.children[i].hidden) need = Math.max(need, root.children[i].scrollWidth);
  if (need > room + 1) root.style.fontSize = Math.max(9, 11 * room / need).toFixed(2) + "px";
  root.style.maxWidth = room + "px";
}

function runEnsureFxPool(key, root) {
  if (!root) return null;
  if (runFxDomPool[key]) return runFxDomPool[key];
  const pool = [];
  for (let i = 0; i < 6; i++) {
    const el = document.createElement("b");
    const em = document.createElement("em");
    const sp = document.createElement("span");
    el.appendChild(em);
    el.appendChild(sp);
    el.hidden = true;
    root.appendChild(el);
    pool.push({ el: el, em: em, sp: sp, id: 0 });
  }
  root.hidden = true;
  return (runFxDomPool[key] = pool);
}

function runSyncFx(now) {
  const timeRoot = document.getElementById("run-fx");
  const cashRoot = document.getElementById("run-cash");
  if (!timeRoot && !cashRoot) return;
  const notes = run.notices || [];
  if (!notes.length && (!timeRoot || timeRoot.hidden) && (!cashRoot || cashRoot.hidden)) return;
  const keep = [];
  const seen = Object.create(null);
  let changedTime = false, changedCash = false;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (now >= n.t0 + n.life) continue;
    keep.push(n);
    seen[n.id] = true;
    const isCash = n.kind === "cash";
    const root = isCash ? cashRoot : timeRoot;
    const pool = runEnsureFxPool(isCash ? "cash" : "time", root);
    if (!pool) continue;
    let found = false;
    let slot = null;
    for (let k = 0; k < pool.length; k++) {
      if (pool[k].id === n.id) { found = true; break; }
      if (!slot && pool[k].id === 0) slot = pool[k];
    }
    if (found) continue;
    if (!slot) slot = pool[0];
    const down = n.delta < 0;
    const label = n.kind === "bump" ? runText("bumped") : n.kind === "time" ? runText("plusTime") : (down ? runText("minusCash") : runText("plusCash"));
    const value = (n.kind === "time" || n.kind === "bump") ? runDeltaClock(n.delta) : runDeltaCash(n.delta);
    slot.id = n.id;
    slot.em.textContent = label;
    slot.sp.textContent = value;
    slot.el.className = "run-pop " + n.kind + (down ? " down" : " up");
    slot.el.style.animation = "none";
    slot.el.hidden = false;
    void slot.el.offsetWidth;
    slot.el.style.animation = "";
    if (isCash) changedCash = true;
    else changedTime = true;
  }
  run.notices = keep;
  const pairs = [[runFxDomPool.time, timeRoot, 0], [runFxDomPool.cash, cashRoot, 1]];
  for (let p = 0; p < pairs.length; p++) {
    const pool = pairs[p][0], root = pairs[p][1], isCash = pairs[p][2];
    if (!pool || !root) continue;
    let live = 0;
    for (let k = 0; k < pool.length; k++) {
      const slot = pool[k];
      if (slot.id && !seen[slot.id]) {
        slot.id = 0;
        slot.el.hidden = true;
        if (isCash) changedCash = true;
        else changedTime = true;
      } else if (slot.id) {
        live++;
      }
    }
    root.hidden = live === 0;
  }
  if (changedTime && timeRoot && !timeRoot.hidden) runPlaceFx();
  if (changedCash && cashRoot && !cashRoot.hidden) runPlaceCash();
}

function runClearFx() {
  run.notices = [];
  run.timeFlash = 0;
  run.cashFlash = 0;
  run.cashDown = false;
  const pairs = [[runFxDomPool.time, document.getElementById("run-fx")], [runFxDomPool.cash, document.getElementById("run-cash")]];
  for (let p = 0; p < pairs.length; p++) {
    const pool = pairs[p][0], root = pairs[p][1];
    if (pool) {
      for (let k = 0; k < pool.length; k++) {
        pool[k].id = 0;
        pool[k].el.hidden = true;
      }
    }
    if (root) root.hidden = true;
  }
  const purse = document.getElementById("wx-purse");
  if (purse) {
    purse.classList.remove("up", "down");
    purse.dataset.flash = "";
  }
  const clock = document.getElementById("run-clock");
  if (clock) {
    clock.classList.remove("gain");
    clock.dataset.flash = "";
  }
  const list = run.bursts || [];
  for (let i = list.length - 1; i >= 0; i--) {
    list[i].mesh.visible = false;
    if (list[i].entry) runBurstPool.push(list[i].entry);
  }
  run.bursts = [];
}

function runFail(job, silent) {
  if (!job || job.state === "failed" || job.state === "done") return;
  job.state = "failed";
  const loss = job.cost || 0;
  const row = runLogOf(job.id);
  if (row) { row.status = "failed"; row.fee = loss ? -loss : 0; }
  if (loss) runPayoff(performance.now() * 0.001, 0, -loss, job);
  if (!silent) __bus.playRunSfx("fail");
  runRemoveBody(job);
  if (run.intro === 1 && job.first) run.intro = 2;
  if (job.second) run.intro = 3;
}

function runDeliver(job, now) {
  const left = runFareLeft(job, now);
  if (left <= 0) { runFail(job); return; }
  job.state = "done";
  const extra = Math.max(0, Math.floor(left));
  job.fee = (job.base || FARE_BASE.green) + extra;
  runPayoff(now, extra, job.fee, job);
  __bus.playRunSfx("deliver");
  const row = runLogOf(job.id);
  if (row) { row.status = "done"; row.fee = job.fee; }
  if (job.box) { releaseGroundProp(job.box); job.box = null; }
  if (job.fig && job.fig.studio) job.fig.studio.wave = 0;
  if (job.first && run.intro === 1) run.intro = 2;
  if (job.second) run.intro = 3;
}

function runRemoveBody(job) {
  if (job.stool) {
    if (job.stool.parent) job.stool.parent.remove(job.stool);
    job.stool = null;
  }
  if (job.fig) {
    __bus.disposeOwned(job.fig);
    job.fig = null;
  }
  if (job.box) {
    releaseGroundProp(job.box);
    job.box = null;
  }
  runDropArrow(job);
  job._route = null;
  job.depart = null;
}

function runForgetJobs() {
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) runRemoveBody(jobs[i]);
  run.jobs = [];
}

function runHoldReceiver(job) {
  const fig = job.fig;
  if (!fig) return;
  if (!__bus.walkMode) { runRemoveBody(job); return; }
  __bus.refreshFigureView();
  const foot = job.roof ? job.y : __bus.groundFootAt(job.x, job.z);
  const dist = Math.hypot(__bus.walkX - job.x, __bus.walkZ - job.z);
  if (dist > RECEIVER_VIEW_MAX || !__bus.figurePlaying(job.x, foot + 0.85, job.z)) { runRemoveBody(job); return; }
  fig.visible = true;
  const ud = fig.userData;
  ud.act = "gaze";
  ud.ease = 0;
  ud.speed = 0;
  ud.wait = 1;
  if (fig.studio) fig.studio.wave = 0;
  __bus.wakeFigure(fig);
}

function runFreeze() {
  if (!run.openRun) return;
  run.runs.push(run.openRun);
  run.openRun = null;
}

function runTake(slip, now) {
  const item = RUN_ITEM[slip.item];
  if (!item || run.ended || run.sheet || run.shift <= 0) return false;
  if (runCarrying()) return false;
  runFreeze();
  const itemSlots = item.slots || 1;
  const job = {
    id: run.seq++, item: slip.item, kind: slip.shop.kind, slots: itemSlots,
    class: slip.class || "green", base: slip.base || FARE_BASE.green, dock: 0,
    cost: item.cost, drop: item.drop, rain: item.rain, roof: slip.dest.roof, keeper: !!slip.dest.keeper, sit: !!slip.dest.sit,
    post: slip.dest.post, x: slip.dest.x, z: slip.dest.z, y: slip.dest.y, yaw: slip.dest.yaw,
    street: slip.dest.street, mark: slip.dest.mark, markKind: slip.dest.markKind || "", door: slip.dest.door,
    roofDeck: slip.dest.roofDeck || null, roofHops: slip.dest.roofHops || 0,
    dist: slip.dest.dist, state: "carried", t0: now,
    first: false, second: false,
    fig: null, box: null
  };
  // Measure true walkable alley + rooftop-bridge route distance via A* and scale window by actual cargo/alley pace.
  const targetRoofDeck = job.roof ? __bus.roofJobDeck(job) : null;
  const bestDoor = job.roof
    ? (__bus.roofBestClusterEntry(targetRoofDeck, __bus.walkX, __bus.walkZ) || (job.door >= 0 ? __bus.roofDoors[job.door] : null))
    : null;
  const goalPt = bestDoor ? { x: bestDoor.x, z: bestDoor.z } : { x: job.x, z: job.z };
  const route = __bus.runFindPath(__bus.walkX, __bus.walkZ, goalPt.x, goalPt.z);
  let roofExtraM = 0;
  if (job.roof && bestDoor && targetRoofDeck) {
    const rPts = __bus.runRoofClusterRoute(bestDoor.deck, targetRoofDeck, bestDoor.upX, bestDoor.upZ, job.x, job.z);
    for (let ri = 1; ri < rPts.length; ri++) {
      roofExtraM += Math.hypot(rPts[ri].x - rPts[ri - 1].x, rPts[ri].z - rPts[ri - 1].z);
    }
  }
  const fallbackM = job.dist * (job.roof ? 1.45 : (slip.dest.alley ? 1.42 : 1.32));
  const pathM = Math.max(18, (route ? route.dist : fallbackM) + roofExtraM);
  const paceSpd = itemSlots >= 2
    ? (slip.dest.alley ? 1.85 : 2.55)
    : (slip.dest.alley ? 2.30 : 3.00);
  job.window = (pathM / paceSpd) * 1.35 + 16 + (job.roof ? 24 : 0) + (slip.dest.alley ? 6 : 0);
  if (route) job._route = { sx: __bus.walkX, sz: __bus.walkZ, gx: goalPt.x, gz: goalPt.z, pts: route.pts };
  run.jobs.push(job);
  runSetShopSlip(slip.shop, null);
  if (run.intro === 0) run.intro = 1;
  else if (job.second) run.intro = 25;
  runBegin(now);
  __bus.playRunSfx("pickup");
  run.log.push({
    id: job.id,
    kind: job.kind,
    itemKey: job.item,
    shop: runShopName(job.kind),
    item: runItemName(job.item),
    fee: 0,
    status: "open"
  });
  return true;
}

function runWatchLeave() {
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    const near = Math.hypot(__bus.walkX - s.x, __bus.walkZ - s.z) <= 6;
    if (s.near && !near) {
      const ids = [];
      for (let j = 0; j < run.jobs.length; j++) {
        if (run.jobs[j].state === "carried") ids.push(run.jobs[j].id);
      }
      if (ids.length >= 2 && !run.openRun) run.openRun = { ids: ids };
    }
    s.near = near;
  }
}

function runPerson(job) {
  if (job.keeper) return;
  if (job.fig || job.state !== "carried" && job.state !== "dropped") return;
  if (!job.roof && runInClosedShop(job.x, job.z)) return;
  const here = Math.hypot(__bus.walkX - job.x, __bus.walkZ - job.z);
  const targetDeck = job.roof ? __bus.roofJobDeck(job) : null;
  const onDeck = !!(job.roof && __bus.roofStay && __bus.roofSameCluster(__bus.roofStay.deck, targetDeck));
  const foot = job.roof ? job.y : __bus.groundFootAt(job.x, job.z);
  const viewed = here <= RECEIVER_VIEW_MAX && __bus.figureSpawnInView(job.x, foot + 0.85, job.z, here);
  if (!__bus.walkMode || (here > __bus.NPC_AWAY && !onDeck && !viewed)) return;
  const wear = __bus.wearCopy(__bus.studioPick(__bus.STUDIO_STREET, job.id), { gait: "walk", role: null, prop: null });
  if (job.sit && (wear.hair === "bob" || wear.hair === "bun")) wear.skirt = false;
  const fig = __bus.makeCitizen(wear);
  const rig = fig.userData.rig;
  if (fig.studio) {
    fig.studio.showProps = false;
    if (fig.studio.leftProp) fig.studio.leftProp.visible = false;
    if (fig.studio.rightProp) fig.studio.rightProp.visible = false;
  }
  fig.userData = {
    errand: true, act: "gaze", stance: job.sit ? "sit" : "idle",
    offset: job.id * 0.37, bias: 1, scale: wear.scale || 1, rig: rig
  };
  if (job.sit) {
    // Seated errand receivers already display their built-in weathered Hong Kong red plastic stool (rig.stool).
    __bus.seatKeeper(rig);
  } else {
    rig.hip.position.y = __bus.THIGH_L + __bus.SHIN_L + 0.04;
  }
  fig.position.set(job.x - SHEAR_K * job.z, foot, job.z);
  fig.rotation.y = job.yaw || 0;
  __bus.city.add(fig);
  __bus.wakeFigure(fig);
  job.fig = fig;
}

// The person waiting on an order. A shopkeeper stays on their post. Anyone
// else is the figure the errand spawned at the door.
function runReceiverOf(job) {
  if (job.keeper && job.post != null) {
    for (let k = 0; k < __bus.keeperPosts.length; k++) {
      const post = __bus.keeperPosts[k];
      if (post.i !== job.post || !post.fig) continue;
      const seated = post.fig.userData && post.fig.userData.stance === "sit";
      return { fig: post.fig, home: post.rot || 0, seated: seated };
    }
    return null;
  }
  if (!job.fig) return null;
  return { fig: job.fig, home: job.yaw || 0, seated: !!job.sit };
}

// Same hexes as the slip border and the order-slider fill.
function runLevelHex(cls) {
  if (cls === "red") return 0xff3a2a;
  if (cls === "yellow") return 0xffc56a;
  return 0x3dff88;
}

function runHueHex(hue) {
  if (hue === "hot") return 0xff3a2a;
  if (hue === "warm") return 0xffc56a;
  return 0x3dff88;
}

function runGlowMat(hex) {
  const mat = new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    fog: false
  });
  mat.toneMapped = false;
  return mat;
}

function runArrowBits() {
  if (runArrowBits.geo) return runArrowBits;
  // Short enough to sit over the hair under a low shop ceiling.
  const geo = new THREE.ConeGeometry(0.2, 0.4, 5);
  geo.rotateX(Math.PI);
  geo.translate(0, 0.2, 0);
  runArrowBits.geo = geo;
  return runArrowBits;
}

function runEnsureArrow(job) {
  if (job.spot) return job.spot;
  let item = runArrowPool.pop();
  if (!item) {
    const bits = runArrowBits();
    const g = new THREE.Group();
    g.name = "receiverArrow";
    const mat = runGlowMat(runHueHex("ok"));
    const tip = new THREE.Mesh(bits.geo, mat);
    const tail = new THREE.Mesh(bits.geo, mat);
    tip.frustumCulled = false;
    tail.frustumCulled = false;
    tip.castShadow = tail.castShadow = false;
    tip.receiveShadow = tail.receiveShadow = false;
    tail.scale.setScalar(0.68);
    g.add(tip);
    g.add(tail);
    g.visible = false;
    scene.add(g);
    item = { g: g, mat: mat, tail: tail };
  } else {
    item.mat.color.setHex(runHueHex("ok"));
    item.mat.opacity = 1;
    item.g.visible = false;
  }
  job.spot = item.g;
  job.spotMat = item.mat;
  job.spotTail = item.tail;
  job.spotHue = "ok";
  job.spotPoolItem = item;
  return item.g;
}

function runParkArrow(job) {
  if (job.spot) job.spot.visible = false;
}

function runDropArrow(job) {
  if (!job || !job.spot) return;
  job.spot.visible = false;
  if (job.spotPoolItem) runArrowPool.push(job.spotPoolItem);
  job.spot = null;
  job.spotMat = null;
  job.spotTail = null;
  job.spotHue = null;
  job.spotPoolItem = null;
}

function runShowArrow(job, fig, now) {
  const g = runEnsureArrow(job);
  const head = runShowArrow.at || (runShowArrow.at = new THREE.Vector3());
  const pack = fig.studio;
  let placed = false;
  if (pack && pack.head && fig.visible) {
    pack.head.getWorldPosition(head);
    const sc = fig.scale.x || __bus.FIG_SCALE;
    if (head.distanceTo(fig.position) < 2.4) {
      head.y += 0.16 * sc;
      placed = true;
    }
  }
  if (!placed) {
    const sc = fig.scale.x || __bus.FIG_SCALE;
    head.set(fig.position.x, fig.position.y + 1.55 * sc, fig.position.z);
  }
  const bob = Math.sin(now * 3.8 + job.id * 0.7);
  g.position.set(head.x, head.y + bob * 0.07, head.z);
  g.rotation.y = now * 1.8;
  if (job.spotTail) job.spotTail.position.y = 0.3 + Math.sin(now * 3.8 + job.id * 0.7 + 1.1) * 0.06;
  const hue = runFareHue(job, now);
  if (job.spotHue !== hue && job.spotMat) {
    job.spotHue = hue;
    job.spotMat.color.setHex(runHueHex(hue));
  }
  if (job.spotMat) job.spotMat.opacity = 0.72 + (bob * 0.5 + 0.5) * 0.28;
  g.visible = true;
}

function runFaceReceiver(job, now, dt, live) {
  const who = runReceiverOf(job);
  if (!who) {
    runParkArrow(job);
    job.facing = 0;
    return;
  }
  const fig = who.fig;
  const pack = fig.studio;
  const dx = __bus.walkX - fig.position.x;
  const dz = __bus.walkZ - fig.position.z;
  const foot = __bus.roofStay ? __bus.roofStay.y : __bus.GROUND_Y;
  let close = live && Math.hypot(dx, dz) < RECEIVER_NEAR && Math.abs(foot - fig.position.y) < 2.4;
  if (!live && job.fig && job.state === "done") close = Math.hypot(dx, dz) < RECEIVER_NEAR && Math.abs(foot - fig.position.y) < 2.4;
  const step = Math.min(1, (dt || 0.016) * 4.5);
  if (!who.seated) {
    const want = close ? Math.atan2(dx, dz) : who.home;
    const turn = Math.atan2(Math.sin(want - fig.rotation.y), Math.cos(want - fig.rotation.y));
    fig.rotation.y += turn * step;
    if (pack) pack.look = 0;
  } else if (pack) {
    let yaw = 0;
    if (close) {
      const face = Math.atan2(dx, dz);
      yaw = Math.atan2(Math.sin(face - fig.rotation.y), Math.cos(face - fig.rotation.y));
      if (yaw > 1.15) yaw = 1.15;
      else if (yaw < -1.15) yaw = -1.15;
    }
    pack.look = (pack.look || 0) + (yaw - (pack.look || 0)) * step;
    pack.lookFresh = now;
  }
  if (!live && who.seated && pack && Math.abs(pack.look || 0) < 0.04) job.facing = 0;
  if (!live && !who.seated) {
    const left = Math.abs(Math.atan2(Math.sin(who.home - fig.rotation.y), Math.cos(who.home - fig.rotation.y)));
    if (left < 0.05) job.facing = 0;
  }
  const aDist = Math.hypot(dx, dz);
  const onDeck = !!(job.roof && __bus.roofStay);
  if (live && fig.visible && (aDist <= RECEIVER_VIEW_MAX || onDeck)) runShowArrow(job, fig, now);
  else if (aDist > RECEIVER_DROP_DIST && !onDeck) runDropArrow(job);
  else runParkArrow(job);
}

function runSpotReceivers(now, dt) {
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    const live = job.state === "carried" || job.state === "dropped";
    if (!__bus.walkMode) {
      runDropArrow(job);
      continue;
    }
    if (live) job.facing = 1;
    if (!live && !job.facing && !(job.state === "done" && job.fig)) {
      runParkArrow(job);
      continue;
    }
    runFaceReceiver(job, now, dt, live);
  }
}

function runHoloBits() {
  if (runHoloBits.ring) return runHoloBits;
  const ring = new THREE.TorusGeometry(0.5, 0.028, 6, 40);
  ring.rotateX(Math.PI / 2);
  const inner = new THREE.TorusGeometry(0.32, 0.014, 6, 28);
  inner.rotateX(Math.PI / 2);
  const beam = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 18, 1, true);
  beam.translate(0, 0.58, 0);
  runHoloBits.ring = ring;
  runHoloBits.inner = inner;
  runHoloBits.beam = beam;
  return runHoloBits;
}

function runEnsureHolo(shop) {
  if (shop.holo) return shop.holo;
  const cls = (shop.slip && shop.slip.class) || "green";
  const hex = runLevelHex(cls);
  let item = runHoloPool.pop();
  if (!item) {
    const bits = runHoloBits();
    const g = new THREE.Group();
    g.name = "orderHolo";
    const beam = new THREE.Mesh(bits.beam, runGlowMat(hex));
    const spin = new THREE.Group();
    const ring = new THREE.Mesh(bits.ring, runGlowMat(hex));
    const inner = new THREE.Mesh(bits.inner, runGlowMat(hex));
    const ripple = new THREE.Mesh(bits.ring, runGlowMat(hex));
    beam.material.side = THREE.DoubleSide;
    beam.material.opacity = 0.22;
    inner.material.opacity = 0.7;
    inner.position.y = 0.01;
    ripple.material.opacity = 0.45;
    ripple.position.y = 0.02;
    beam.frustumCulled = ring.frustumCulled = inner.frustumCulled = ripple.frustumCulled = false;
    beam.castShadow = ring.castShadow = inner.castShadow = ripple.castShadow = false;
    beam.receiveShadow = ring.receiveShadow = inner.receiveShadow = ripple.receiveShadow = false;
    spin.add(ring);
    spin.add(inner);
    g.add(beam);
    g.add(spin);
    g.add(ripple);
    g.visible = false;
    g.renderOrder = 3;
    scene.add(g);
    item = { g: g, beam: beam, spin: spin, ring: ring, inner: inner, ripple: ripple };
  } else {
    item.beam.material.color.setHex(hex);
    item.ring.material.color.setHex(hex);
    item.inner.material.color.setHex(hex);
    item.ripple.material.color.setHex(hex);
    item.g.visible = false;
  }
  shop.holo = item.g;
  shop.holoBeam = item.beam;
  shop.holoSpin = item.spin;
  shop.holoRing = item.ring;
  shop.holoInner = item.inner;
  shop.holoRipple = item.ripple;
  shop.holoClass = cls;
  shop.holoPoolItem = item;
  return item.g;
}

function runParkHolo(shop) {
  if (!shop || !shop.holo) return;
  shop.holo.visible = false;
  if (shop.holoPoolItem) runHoloPool.push(shop.holoPoolItem);
  shop.holo = null;
  shop.holoBeam = null;
  shop.holoSpin = null;
  shop.holoRing = null;
  shop.holoInner = null;
  shop.holoRipple = null;
  shop.holoClass = null;
  shop.holoPoolItem = null;
}

function runShowHolo(shop, now) {
  const g = runEnsureHolo(shop);
  const cls = (shop.slip && shop.slip.class) || "green";
  if (shop.holoClass !== cls) {
    shop.holoClass = cls;
    const hex = runLevelHex(cls);
    shop.holoBeam.material.color.setHex(hex);
    shop.holoRing.material.color.setHex(hex);
    shop.holoInner.material.color.setHex(hex);
    shop.holoRipple.material.color.setHex(hex);
  }
  g.position.set(shop.x - SHEAR_K * shop.z, __bus.groundFootAt(shop.x, shop.z) + 0.03, shop.z);
  const t = now + (shop.post || 0) * 0.37;
  const breath = 0.5 + 0.5 * Math.sin(t * 2.6);
  shop.holoSpin.rotation.y = t * 0.9;
  shop.holoInner.rotation.y = -t * 1.7;
  shop.holoSpin.scale.setScalar(1 + breath * 0.06);
  shop.holoRing.material.opacity = 0.78 + breath * 0.22;
  shop.holoInner.material.opacity = 0.42 + breath * 0.38;
  const dist = Math.hypot(__bus.walkX - shop.x, __bus.walkZ - shop.z);
  const close = dist < 1.15 ? 0.28 : dist < 2.4 ? 0.28 + (dist - 1.15) / 1.25 * 0.72 : 1;
  shop.holoBeam.material.opacity = (0.14 + breath * 0.1) * close;
  const rip = (t * 0.42) % 1;
  const spread = 1 + rip * 0.62;
  shop.holoRipple.scale.set(spread, 1, spread);
  shop.holoRipple.material.opacity = (1 - rip) * 0.5;
  g.visible = true;
}

function runSpotHolos(now) {
  const active = runSlipShops();
  if (!active.length) return;
  const show = __bus.walkMode && !__bus.roofStay && !run.sheet && !run.ended && !runCarrying();
  for (let i = 0; i < active.length; i++) {
    const shop = active[i];
    const limit = shop.holo ? HOLO_PARK_DIST : HOLO_SHOW_DIST;
    const dist = show ? Math.hypot(__bus.walkX - shop.x, __bus.walkZ - shop.z) : 1e9;
    if (!show || !runSlipLive(shop) || dist > limit) {
      runParkHolo(shop);
      continue;
    }
    runShowHolo(shop, now);
  }
}

function runPosePeople(now, dt) {
  __bus.refreshFigureView();
  for (let i = run.jobs.length - 1; i >= 0; i--) {
    const job = run.jobs[i];
    if (job.state === "done" && job.fig) {
      runStepOutOfShop(job);
      runHoldReceiver(job);
      if (!job.fig && !job.box && !job.spot) run.jobs.splice(i, 1);
      continue;
    }
    if (job.state !== "carried" && job.state !== "dropped") {
      runRemoveBody(job);
      if (!job.fig && !job.box && !job.spot) run.jobs.splice(i, 1);
      continue;
    }
    runStepOutOfShop(job);
    const show = __bus.walkMode;
    if (job.state === "dropped") {
      const bDist = Math.hypot(__bus.walkX - (job.dx || 0), __bus.walkZ - (job.dz || 0));
      const sameLevel = job.onRoof
        ? !!(__bus.roofStay && __bus.roofSameCluster(__bus.roofStay.deck, job.roofDeck))
        : !__bus.roofStay;
      const wantBox = show && sameLevel && bDist <= (job.box ? 46 : 40);
      if (!wantBox) {
        if (job.box) { releaseGroundProp(job.box); job.box = null; }
      } else if (!job.box) {
        const box = runGroundProp(job.item);
        const bFoot = job.dy != null ? job.dy : (job.onRoof && __bus.roofStay ? __bus.roofStay.y : __bus.groundFootAt(job.dx, job.dz));
        box.position.set(job.dx - SHEAR_K * job.dz, bFoot + (box.userData.foot || 0.14), job.dz);
        box.rotation.y = job.boxYaw || 0;
        __bus.city.add(box);
        job.box = box;
      }
    }
    if (!show) {
      if (job.fig) { __bus.disposeOwned(job.fig); job.fig = null; }
      runDropArrow(job);
      continue;
    }
    const here = Math.hypot(__bus.walkX - job.x, __bus.walkZ - job.z);
    const targetDeck = job.roof ? __bus.roofJobDeck(job) : null;
    const onDeck = !!(job.roof && __bus.roofStay && __bus.roofSameCluster(__bus.roofStay.deck, targetDeck));
    if (job.fig && !onDeck && here > RECEIVER_DROP_DIST) {
      __bus.disposeOwned(job.fig);
      job.fig = null;
      runDropArrow(job);
      continue;
    }
    runPerson(job);
    if (!job.fig) continue;
    const foot = job.roof ? job.y : __bus.groundFootAt(job.x, job.z);
    job.fig.visible = here <= __bus.NPC_AWAY || onDeck || (here <= RECEIVER_VIEW_MAX && __bus.figureRemember(job, job.x, foot + 0.85, job.z));
    if (!job.fig.visible) continue;
    const ud = job.fig.userData;
    if (job.pointUntil && now < job.pointUntil) ud.act = "point";
    else ud.act = "gaze";
    const wantWave = __bus.figurePlaying(job.x, foot + 0.85, job.z);
    job.waveMix = (job.waveMix || 0) + ((wantWave ? 1 : 0) - (job.waveMix || 0)) * Math.min(1, (dt || 0.016) * 5);
    if (job.fig.studio) job.fig.studio.wave = job.waveMix || 0;
    // Live studio rig is posed by poseStudioCast() via job.fig.studio.wave & runFaceReceiver().
    __bus.wakeFigure(job.fig);
  }
  runSpotReceivers(now, dt);
}

function runUnderAwning() {
  if (__bus.roofStay) return false;
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    if (!shops[i].awning) continue;
    if (Math.hypot(__bus.walkX - shops[i].x, __bus.walkZ - shops[i].z) < 1.4) return true;
  }
  return false;
}

function runWeather(dt) {
  if (runUnderAwning() || __bus.wxNow.rain < 0.45) return;
  const rate = __bus.roofStay ? 2.4 : 1.8;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state === "carried" && j.rain) j.dock = (j.dock || 0) + dt * rate;
  }
}

function runBodyNear() {
  function close(x, z) { return x != null && Math.hypot(__bus.walkX - x, __bus.walkZ - z) < 0.44; }
  if (__bus.roofStay) {
    for (let i = 0; i < __bus.roofVisit.length; i++) {
      const f = __bus.roofVisit[i];
      if (!f || !f.visible) continue;
      if (close(f.position.x, f.position.z)) return true;
    }
    return false;
  }
  for (let i = 0; i < __bus.walkers.length; i++) {
    const f = __bus.walkers[i];
    if (!f.visible || !f.userData || f.userData.errand) continue;
    const x = f.parent === __bus.city ? f.position.x + SHEAR_K * f.position.z : (f.userData.x != null ? f.userData.x : f.position.x);
    const z = f.userData.z != null ? f.userData.z : f.position.z;
    if (close(x, z)) return true;
  }
  for (let i = 0; i < __bus.cityFolk.length; i++) {
    const u = __bus.cityFolk[i];
    if (!u.fig || !u.fig.visible) continue;
    if (close(u.x, u.z)) return true;
  }
  if (typeof __bus.alleyHeat !== "undefined") {
    for (let i = 0; i < __bus.alleyHeat.length; i++) {
      const rec = __bus.alleyHeat[i];
      if (!rec || !rec.fig || !rec.fig.visible) continue;
      if (close(rec.x, rec.z)) return true;
    }
  }
  if (typeof __bus.gangFight !== "undefined") {
    for (let i = 0; i < __bus.gangFight.length; i++) {
      const rec = __bus.gangFight[i];
      if (!rec || !rec.fig || !rec.fig.visible) continue;
      if (close(rec.x, rec.z)) return true;
    }
  }
  return false;
}

function runDropTop(now, hard) {
  const wet = __bus.wxNow.rain >= 0.45 && !runUnderAwning();
  const chance = wet ? (hard ? 0.24 : 0.28) : (hard ? 0.08 : 0.10);
  if (Math.random() >= chance) return;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried") continue;
    const mode = j.drop || "keep";
    if (mode === "keep") {
      // Durable wrapped goods stay in hand and only lose a small time dock on collisions.
      const pen = hard ? 3 : 2;
      j.dock = (j.dock || 0) + pen;
      runNotice("bump", -pen, now);
      __bus.playRunSfx("bump");
      return;
    }
    const fragile = mode === "break";
    const pen = fragile ? (hard ? 10 : 6) : (hard ? 8 : 5);
    j.dock = (j.dock || 0) + pen;
    runNotice("bump", -pen, now);
    __bus.playRunSfx("bump", { mode: mode, dropped: !!hard, hit: !hard, wet: __bus.wxNow.rain > 0.15, roof: !!__bus.roofStay });
    if (hard) {
      // Spillable ("spill") or fragile ("break") cargo drops onto the ground/deck on a hard stop.
      j.state = "dropped";
      j.dx = __bus.walkX;
      j.dz = __bus.walkZ;
      j.onRoof = !!__bus.roofStay;
      j.roofDeck = __bus.roofStay ? __bus.roofStay.deck : null;
      j.roofDoor = __bus.roofStay ? __bus.roofStay.door : null;
      const box = runGroundProp(j.item);
      const foot = __bus.roofStay ? __bus.roofStay.y : __bus.groundFootAt(__bus.walkX, __bus.walkZ);
      j.dy = foot;
      j.boxYaw = (run.riderFace || 0) + 0.35;
      box.position.set(__bus.walkX - SHEAR_K * __bus.walkZ, foot + (box.userData.foot || 0.14), __bus.walkZ);
      box.rotation.y = j.boxYaw;
      __bus.city.add(box);
      j.box = box;
    }
    return;
  }
}

function runBumps(now) {
  const fast = run.speed > 3;
  if (!run.day || !__bus.walkMode) {
    if (fast) { run.wasFast = true; run.fastAt = now; }
    else run.wasFast = false;
    return;
  }
  const wet = __bus.wxNow.rain >= 0.45 && !runUnderAwning();
  const near = run.speed > (wet ? 1.65 : 2) && runBodyNear();
  const hard = run.wasFast && run.speed < 0.25 && (now - run.fastAt) < (wet ? 0.22 : 0.15);
  if (fast) { run.wasFast = true; run.fastAt = now; }
  else if (run.speed >= 0.25) run.wasFast = false;
  if (now < run.dropCool || (!near && !hard)) return;
  run.dropCool = now + (wet ? 2.0 : 3);
  runDropTop(now, hard || (near && run.speed > (wet ? 2.1 : 2.6)));
}

function runWindows(now) {
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried" && j.state !== "dropped") continue;
    if (runFareLeft(j, now) <= 0) runFail(j);
  }
}

function runJobById(id) {
  for (let i = 0; i < run.jobs.length; i++) if (run.jobs[i].id === id) return run.jobs[i];
  return null;
}

function runSettle(now) {
  if (run.sheet || !run.day) return;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state === "carried" || j.state === "dropped") runFail(j, true);
  }
  __bus.playRunSfx("shiftEnd", run.earned);
  __bus.walkHeld.clear();
  __bus.releaseStick();
  __bus.lookDrag = null;
  run.speed = 0;
  run.wasFast = false;
  run.strideAmp = 0;
  if (__bus.walkMode) runPlaceRider(0, false, 0);
  run.shift = 0;
  run.day = false;
  run.survivedAt = now;
  run.sheet = true;
  runPaint();
  requestAnimationFrame(function () {
    const closeBtn = document.getElementById("run-sheet-close");
    if (closeBtn && !closeBtn.hidden) closeBtn.focus();
  });
}

// The mouth faces the alley. A point behind the bay, through the back wall,
// is the opposite way. The counter radius used to reach that side.
function runShopOut(shop) {
  const yaw = shop.yaw || 0;
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

function runShopSight(x0, z0, x1, z1, pad, staticOnly) {
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const p = pad == null ? 0 : pad;
  const opts = staticOnly
    ? { pad: p, bodies: false, clutter: false, sleepers: false }
    : { pad: p, bodies: false };
  const n = Math.max(2, Math.ceil(dist / 0.28));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (__bus.walkBlocked(x0 + dx * t, z0 + dz * t, opts)) return false;
  }
  return true;
}

function runAtEntrance(x, z, ox, oz) {
  const along = (__bus.walkX - x) * ox + (__bus.walkZ - z) * oz;
  if (along < -0.45) return false;
  return runShopSight(__bus.walkX, __bus.walkZ, x, z);
}

function runAtShopFront(shop) {
  if (!shop) return false;
  const yaw = shop.yaw || 0;
  return runAtEntrance(shop.x, shop.z, Math.sin(yaw), Math.cos(yaw));
}

function runNearSlip() {
  if (run.ended || __bus.roofStay) return null;
  let best = null, bestD2 = 2.2 * 2.2;
  const shops = runSlipShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (!runSlipLive(s)) continue;
    const dx = __bus.walkX - s.x, dz = __bus.walkZ - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= bestD2) continue;
    if (!runAtShopFront(s)) continue;
    bestD2 = d2;
    best = s.slip;
  }
  return best;
}

function runNearJob() {
  if (__bus.roofStay) {
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (j.state !== "carried" || !j.roof) continue;
      if (!__bus.roofOnDeck(__bus.roofJobDeck(j), j.door >= 0 ? __bus.roofDoors[j.door] : null)) continue;
      if (Math.hypot(__bus.walkX - j.x, __bus.walkZ - j.z) < 1.55 && runRoofSight(__bus.walkX, __bus.walkZ, j.x, j.z, __bus.roofStay.deck)) return j;
    }
    return null;
  }
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried" || j.roof) continue;
    const lim = j.keeper ? 1.85 : 1.55;
    if (Math.hypot(__bus.walkX - j.x, __bus.walkZ - j.z) >= lim) continue;
    if (!runShopSight(__bus.walkX, __bus.walkZ, j.x, j.z)) continue;
    return j;
  }
  return null;
}

function runNearDrop() {
  let best = null, bestD = 1.15;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "dropped") continue;
    if (j.onRoof) {
      if (!__bus.roofOnDeck(j.roofDeck, j.roofDoor)) continue;
    } else if (__bus.roofStay) continue;
    const d = Math.hypot(__bus.walkX - j.dx, __bus.walkZ - j.dz);
    if (d < bestD) { bestD = d; best = j; }
  }
  return best;
}

function runPoint(now) {
  let best = null, bestD = 8;
  for (let i = 0; i < run.jobs.length; i++) {
    const j = run.jobs[i];
    if (j.state !== "carried") continue;
    if (j.roof && !__bus.roofOnDeck(__bus.roofJobDeck(j), j.door >= 0 ? __bus.roofDoors[j.door] : null)) continue;
    if (!j.roof && __bus.roofStay) continue;
    const d = Math.hypot(__bus.walkX - j.x, __bus.walkZ - j.z);
    if (d < bestD) { bestD = d; best = j; }
  }
  if (!best || bestD < 1.3) return;
  best.pointUntil = now + 1.5;
}

function runLift(job) {
  job.state = "carried";
  if (job.box) { releaseGroundProp(job.box); job.box = null; }
  __bus.playRunSfx("pickup", "lift");
}

// The one action in reach. Take, give, and lift each keep their range, and
// the nearest of those wins so two prompts never show at once.
function runPromptTarget() {
  if (!__bus.walkMode || run.ended || run.sheet) return null;
  let best = null;
  function consider(kind, d, x, y, z, job, shop) {
    if (best && d >= best.d) return;
    best = { kind: kind, d: d, x: x, y: y, z: z, job: job || null, shop: shop || null };
  }
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state !== "dropped") continue;
    if (j.onRoof) {
      if (!__bus.roofOnDeck(j.roofDeck, j.roofDoor)) continue;
    } else if (__bus.roofStay) continue;
    const d = Math.hypot(__bus.walkX - j.dx, __bus.walkZ - j.dz);
    if (d >= 1.15) continue;
    const foot = j.onRoof && __bus.roofStay ? __bus.roofStay.y : __bus.GROUND_Y;
    const py = j.box ? j.box.position.y + 0.12 : foot + 0.28;
    consider("lift", d, j.dx, py, j.dz, j, null);
  }
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.state !== "carried") continue;
    if (__bus.roofStay) {
      if (!j.roof || !__bus.roofOnDeck(__bus.roofJobDeck(j), j.door >= 0 ? __bus.roofDoors[j.door] : null)) continue;
      const d = Math.hypot(__bus.walkX - j.x, __bus.walkZ - j.z);
      if (d >= 1.55) continue;
      if (!runRoofSight(__bus.walkX, __bus.walkZ, j.x, j.z, __bus.roofStay.deck)) continue;
      consider("give", d, j.x, j.y + (j.sit ? 0.78 : __bus.WALK_EYE * 0.62), j.z, j, null);
      continue;
    }
    if (j.roof) continue;
    const mouthD = Math.hypot(__bus.walkX - j.x, __bus.walkZ - j.z);
    if (j.keeper && j.post != null) {
      const post = __bus.keeperByShopPost.get(j.post) || null;
      const kx = post ? post.x : j.x;
      const kz = post ? post.z : j.z;
      const kd = Math.hypot(__bus.walkX - kx, __bus.walkZ - kz);
      if (mouthD >= 1.85 && kd >= 2.15) continue;
      if (!runShopSight(__bus.walkX, __bus.walkZ, j.x, j.z)) continue;
      const foot = post ? post.y : __bus.groundFootAt(j.x, j.z);
      const sit = !!(post && post.stance === "sit");
      consider("give", Math.min(mouthD, kd), kx, foot + (sit ? 0.78 : __bus.WALK_EYE * 0.62), kz, j, null);
      continue;
    }
    if (mouthD >= 1.55) continue;
    if (!runShopSight(__bus.walkX, __bus.walkZ, j.x, j.z)) continue;
    const foot = __bus.groundFootAt(j.x, j.z);
    consider("give", mouthD, j.x, foot + (j.sit ? 0.78 : __bus.WALK_EYE * 0.62), j.z, j, null);
  }
  const shop = !runCarrying() ? runNearOrderShop() : null;
  if (shop && shop.slip) {
    const post = runKeeperPost(shop);
    const kx = post ? post.x : shop.x;
    const kz = post ? post.z : shop.z;
    const kd = Math.hypot(__bus.walkX - kx, __bus.walkZ - kz);
    const cd = Math.hypot(__bus.walkX - shop.x, __bus.walkZ - shop.z);
    const atKeeper = post && kd <= cd + 0.8;
    const x = atKeeper ? kx : shop.x;
    const z = atKeeper ? kz : shop.z;
    const foot = atKeeper ? post.y : __bus.GROUND_Y;
    const sit = atKeeper && post.stance === "sit";
    consider("take", Math.hypot(__bus.walkX - x, __bus.walkZ - z), x, foot + (sit ? 0.78 : __bus.WALK_EYE * 0.62), z, null, shop);
  }
  return best;
}

function runPlacePrompt(target) {
  const btn = document.getElementById("run-prompt");
  if (!btn) return;
  if (!target) {
    if (!btn.hidden || btn.classList.contains("on")) {
      btn.hidden = true;
      btn.classList.remove("on", "take", "give", "lift", "green", "yellow", "red");
      btn._lastX = btn._lastY = null;
    }
    return;
  }
  const word = runText(target.kind);
  const lblEl = btn.querySelector(".prompt-label");
  if (lblEl && lblEl.textContent !== word) lblEl.textContent = word;
  if (btn.getAttribute("aria-label") !== word) btn.setAttribute("aria-label", word);
  btn.classList.add("on");
  btn.classList.toggle("take", target.kind === "take");
  btn.classList.toggle("give", target.kind === "give");
  btn.classList.toggle("lift", target.kind === "lift");
  const wantCls = (target.kind === "take" && target.shop && target.shop.slip) ? (target.shop.slip.class || "green") : "";
  btn.classList.toggle("green", wantCls === "green");
  btn.classList.toggle("yellow", wantCls === "yellow");
  btn.classList.toggle("red", wantCls === "red");
  btn.disabled = false;
  btn.hidden = false;
  const span = target.kind === "lift" ? 0.32 : 0.5;
  if (!__bus.placeFloatingPrompt(btn, target.x, target.y, target.z, span)) {
    btn.hidden = true;
    btn.classList.remove("on", "take", "give", "lift", "green", "yellow", "red");
  }
}

function runUse() {
  const now = performance.now() * 0.001;
  if (run.sheet) {
    run.sheet = false;
    if (!run.ended) runOpenDay(now, true);
    else { runForgetJobs(); run.runs = []; run.openRun = null; }
    runPaint();
    return;
  }
  if (!__bus.walkMode || run.ended || runPaused()) return;
  const target = runPromptTarget();
  if (target && target.kind === "lift") { runLift(target.job); runPaint(); return; }
  if (target && target.kind === "give") { runDeliver(target.job, now); runPaint(); return; }
  if (target && target.kind === "take" && target.shop && target.shop.slip) {
    runTake(target.shop.slip, now);
    runPaint();
    return;
  }
  if (!__bus.roofStay && __bus.roofOffer && !__bus.walkGlide) {
    __bus.enterRoof(__bus.roofOffer);
    __bus.syncRoofButton();
    return;
  }
  runPoint(now);
}

function runLine(job) {
  const word = runShopName(job.kind);
  const item = runItemName(job.item);
  return word + " · " + item;
}

function runSub(job) {
  return runDestLine(job);
}

function runNearOrderShop() {
  if (!__bus.walkMode || __bus.roofStay || run.ended || run.sheet) return null;
  const ready = runNearSlip();
  if (ready && ready.shop) return ready.shop;
  let best = null, bestD2 = 4.2 * 4.2;
  const shops = runSlipShops();
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (!runSlipLive(s)) continue;
    const post = runKeeperPost(s);
    const x = post ? post.x : s.x;
    const z = post ? post.z : s.z;
    const dx = __bus.walkX - x, dz = __bus.walkZ - z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= bestD2) continue;
    if (!runAtShopFront(s)) continue;
    bestD2 = d2;
    best = s;
  }
  return best;
}

function runPaint() {
  const board = document.getElementById("run-board");
  const purse = document.getElementById("wx-purse");
  const locEl = document.getElementById("wx-loc");
  const roofTag = document.getElementById("wx-roof-tag");
  const streetEl = document.getElementById("wx-street");
  const clock = document.getElementById("run-clock");
  const list = document.getElementById("run-slips");
  const near = document.getElementById("run-near");
  const sheetLayer = document.getElementById("run-sheet-layer");
  const sheet = document.getElementById("run-sheet");
  if (!board) return;
  const show = __bus.walkMode;
  const now = performance.now() * 0.001;
  let purseTxt = "";
  if (purse) {
    const purseVal = document.getElementById("wx-purse-val") || purse;
    purse.hidden = !show;
    purse.classList.toggle("empty", !show);
    if (!show) {
      if (purseVal.textContent) purseVal.textContent = "";
      purse.classList.remove("up", "down");
    }
    else {
      const n = run.purse;
      purseTxt = n < 0 ? "−$" + (-n) : "$" + n;
      if (purseVal.textContent !== purseTxt) purseVal.textContent = purseTxt;
      const cashOn = run.cashFlash > now;
      const cashMark = cashOn ? (run.cashDown ? "down" : "up") : "";
      if (purse.dataset.flash !== cashMark + run.cashFlash) {
        purse.dataset.flash = cashMark + run.cashFlash;
        purse.classList.remove("up", "down");
        if (cashMark) {
          void purse.offsetWidth;
          purse.classList.add(cashMark);
        }
      }
    }
  }
  if (clock) {
    const clockVal = document.getElementById("run-clock-val") || clock;
    const on = show && (run.day || run.sheet);
    clock.hidden = !on;
    let clockTxt = "";
    if (on) {
      clockTxt = runClockText(run.shift);
      if (clockVal.textContent !== clockTxt) clockVal.textContent = clockTxt;
      const timeOn = run.timeFlash > now;
      const left = run.shift;
      const pct = SHIFT_SECS > 0 ? (left / SHIFT_SECS) : 0;
      const isLate = !timeOn && left < 10;
      const isLow = !timeOn && (pct < 0.2 || left < 10);
      const isMid = !timeOn && !isLow && pct <= 0.5;
      clock.classList.toggle("bonus", timeOn);
      clock.classList.toggle("mid", isMid);
      clock.classList.toggle("low", isLow);
      clock.classList.toggle("late", isLate);
      const timeMark = timeOn ? "gain" : "";
      if (clock.dataset.flash !== timeMark + run.timeFlash) {
        clock.dataset.flash = timeMark + run.timeFlash;
        clock.classList.remove("gain");
        if (timeMark) {
          void clock.offsetWidth;
          clock.classList.add("gain");
        }
      }
    } else clock.classList.remove("bonus", "gain", "mid", "low", "late", "warn");
    const clockFitSig = (on ? "1" : "0") + ":" + clockTxt.length;
    if (clockFitSig !== runPaint.clockFitSig) {
      runPaint.clockFitSig = clockFitSig;
      if (on) __bus.fitRunClock();
    }
    let locTxt = "";
    if (locEl) {
      locEl.hidden = !show;
      if (show) {
        const curStreet = runCurrentStreet();
        const roofTxt = __bus.roofStay ? runText("roof") : "";
        if (roofTag) {
          roofTag.hidden = !__bus.roofStay;
          if (__bus.roofStay && roofTag.textContent !== roofTxt) roofTag.textContent = roofTxt;
        }
        if (streetEl && streetEl.textContent !== curStreet) streetEl.textContent = curStreet;
        locTxt = roofTxt + "|" + curStreet;
      }
    }
    const locSig = (show ? "1" : "0") + ":" + locTxt;
    if (locSig !== runPaint.locSig) {
      runPaint.locSig = locSig;
      __bus.fitMapLoc();
    }
    const purseSig = (on ? "1" : "0") + ":" + purseTxt;
    if (purseSig !== runPaint.purseSig) {
      runPaint.purseSig = purseSig;
      __bus.fitPurseRoom();
    }
  }
  runSyncFx(now);
  let activeSlipCount = 0;
  if (list) {
    const active = [];
    let listSig = __bus.lang;
    const destLabel = runText("dest") + ":";
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (j.state !== "carried" && j.state !== "dropped") continue;
      const where = j.state === "dropped" ? runText("ground") : runSub(j);
      active.push({ j: j, label: destLabel, where: where });
      listSig += "|" + j.id + ":" + j.state + ":" + destLabel + ":" + where;
    }
    activeSlipCount = active.length;
    if (listSig !== runPaint.listSig) {
      runPaint.listSig = listSig;
      let html = "";
      for (let i = 0; i < active.length; i++) {
        const item = active[i];
        const hue = runFareHue(item.j, now);
        const u = Math.max(0, Math.min(1, runFareLeft(item.j, now) / item.j.window));
        html += "<div class='run-slip' data-job='" + item.j.id + "'>" +
          "<div class='run-fit-line'><span>" + runEsc(item.label) + "</span></div>" +
          "<div class='run-fit-line'><b>" + runEsc(item.where) + "</b></div>" +
          "<i class='" + hue + "'><em style='width:" + (u * 100).toFixed(1) + "%'></em></i></div>";
      }
      list.innerHTML = html;
    } else if (active.length) {
      for (let i = 0; i < active.length; i++) {
        const row = list.children[i];
        if (!row) continue;
        const bar = row.querySelector("i");
        const fill = bar && bar.firstElementChild;
        const hue = runFareHue(active[i].j, now);
        if (bar && bar.className !== hue) bar.className = hue;
        if (fill) {
          const u = Math.max(0, Math.min(1, runFareLeft(active[i].j, now) / active[i].j.window));
          const pct = (u * 100).toFixed(1) + "%";
          if (fill.style.width !== pct) fill.style.width = pct;
        }
      }
    }
  }
  const prompt = show && !run.sheet ? runPromptTarget() : null;
  const orderShop = prompt && prompt.kind === "take" ? prompt.shop : null;
  if (orderShop && orderShop !== run.lastOfferShop) {
    const pNow = performance.now() * 0.001;
    if (pNow >= (run.offerPingAt || 0)) {
      __bus.playRunSfx("offer");
      run.offerPingAt = pNow + 1.2;
    }
  }
  run.lastOfferShop = orderShop;
  const nearTxt = document.getElementById("run-near-txt");
  let nearText = "";
  if (near) {
    if (run.ended) nearText = runText("ended");
    else if (show && !orderShop) {
      let far = null, farD = 1e9;
      if (run.intro < 3) {
        const shops = runSlipShops();
        for (let i = 0; i < shops.length; i++) {
          const s = shops[i];
          if (!runSlipLive(s)) continue;
          const d = Math.hypot(__bus.walkX - s.x, __bus.walkZ - s.z);
          if (d < farD) { farD = d; far = s; }
        }
      }
      const fullShop = runCarrying() ? runNearOrderShop() : null;
      if (fullShop && fullShop.slip) nearText = runText("full");
      else if (far && farD >= 6) nearText = runText("first") + " · " + runShopName(far.kind) + " · " + runStreet(far.street);
      else if (!run.day && !runAnyOrderOpen()) nearText = runText("shut");
    }
    if (nearTxt) {
      if (nearTxt.textContent !== nearText) nearTxt.textContent = nearText;
    } else if (near.textContent !== nearText) {
      near.textContent = nearText;
    }
    near.hidden = !nearText;
  }
  const slipOn = activeSlipCount > 0;
  const nearOn = !!nearText;
  board.hidden = !show || (!slipOn && !nearOn);
  const order = document.getElementById("run-order");
  let orderSig = "";
  if (order) {
    order.hidden = !orderShop;
    const wantOrderCls = (orderShop && orderShop.slip) ? (orderShop.slip.class || "green") : "";
    order.classList.toggle("green", wantOrderCls === "green");
    order.classList.toggle("yellow", wantOrderCls === "yellow");
    order.classList.toggle("red", wantOrderCls === "red");
    if (orderShop && orderShop.slip) {
      const slip = orderShop.slip;
      const title = document.getElementById("run-order-title");
      const thing = document.getElementById("run-order-item");
      const where = document.getElementById("run-order-where");
      const note = document.getElementById("run-order-note");
      const tTxt = runText(slip.class || "green") + " · " + runShopName(orderShop.kind);
      const iTxt = runItemName(slip.item);
      const wTxt = runDestLine(slip.dest);
      const nTxt = "$" + (slip.base || FARE_BASE.green) + " + " + (__bus.lang === "zh" ? "剩低秒數" : __bus.lang === "ja" ? "残り秒" : "seconds left");
      if (title && title.textContent !== tTxt) title.textContent = tTxt;
      if (thing && thing.textContent !== iTxt) thing.textContent = iTxt;
      if (where && where.textContent !== wTxt) where.textContent = wTxt;
      if (note && note.textContent !== nTxt) note.textContent = nTxt;
      orderSig = tTxt + "|" + iTxt + "|" + wTxt + "|" + nTxt;
    }
  }
  runPlacePrompt(prompt);
  if (sheetLayer && sheetLayer.hidden !== !run.sheet) {
    sheetLayer.hidden = !run.sheet;
    __bus.syncModalBody();
  }
  if (sheet) {
    sheet.hidden = !run.sheet;
    if (run.sheet) {
      const h = document.getElementById("run-sheet-title");
      const timeL = document.getElementById("run-sheet-time-label");
      const doneL = document.getElementById("run-sheet-done-label");
      const earnL = document.getElementById("run-sheet-earn-label");
      const time = document.getElementById("run-sheet-time");
      const doneEl = document.getElementById("run-sheet-done");
      const earn = document.getElementById("run-sheet-earn");
      const logEl = document.getElementById("run-sheet-log");
      const c = document.getElementById("run-sheet-close");
      const m = document.getElementById("run-sheet-menu");
      const log = run.log || [];
      let doneCnt = 0;
      for (let i = 0; i < log.length; i++) if (log[i].status === "done") doneCnt++;
      const netCash = run.purse || 0;
      if (h) h.textContent = runText("over");
      if (timeL) timeL.textContent = runText("survived");
      if (doneL) doneL.textContent = runText("orders");
      if (earnL) earnL.textContent = runText("earn");
      if (time) time.textContent = runSurvivedText(run.survivedAt || now);
      if (doneEl) doneEl.textContent = doneCnt + " / " + log.length;
      if (earn) {
        earn.textContent = (netCash < 0 ? "-$" + Math.abs(netCash) : "$" + netCash);
        earn.classList.toggle("neg", netCash < 0);
      }
      if (c) c.textContent = runText("close");
      if (m) m.textContent = runText("menu");
      if (logEl) {
        let rows = "";
        let sig = __bus.lang + "|" + String(netCash);
        if (!log.length) rows = "<p class='run-empty'>" + runEsc(runText("none")) + "</p>";
        for (let i = 0; i < log.length; i++) {
          const row = log[i];
          const done = row.status === "done";
          const fee = row.fee || 0;
          const shopTxt = row.kind ? runShopName(row.kind) : row.shop;
          const itemTxt = row.itemKey ? runItemName(row.itemKey) : row.item;
          const payTxt = fee > 0 ? ("+$" + fee) : fee < 0 ? ("-$" + Math.abs(fee)) : "$0";
          sig += "|" + row.id + row.status + fee;
          rows += "<div class='run-order " + (done ? "done" : "failed") + "'>" +
            "<span class='run-order-what'>" + runEsc(shopTxt) + " · " + runEsc(itemTxt) + "</span>" +
            "<span class='run-order-pay" + (fee < 0 ? " loss" : "") + "'>" + payTxt + "</span>" +
            "<span class='run-order-state'>" + runEsc(done ? runText("done") : runText("fail")) + "</span></div>";
        }
        if (logEl.dataset.sig !== sig) {
          logEl.dataset.sig = sig;
          logEl.innerHTML = rows;
        }
      }
    }
  }
  const hint = document.getElementById("hint");
  if (hint && run.day && __bus.walkMode && !run.sheet) hint.textContent = runText("hint");
  const cardsSig =
    (board.hidden ? "0" : "1") + "|" +
    (runPaint.listSig || "") + "|" +
    nearText + "|" +
    (order && !order.hidden ? orderSig : "");
  const hubSig =
    (clock && !clock.hidden ? "1" : "0") +
    (board.hidden ? "0" : "1") +
    (order && !order.hidden ? "1" : "0") +
    ":" + (list ? list.children.length : 0) +
    ":" + nearText.length;
  if (hubSig !== runPaint.hub) {
    runPaint.hub = hubSig;
    runPaint.cardsSig = cardsSig;
    __bus.fitRunHub();
  } else if (cardsSig !== runPaint.cardsSig) {
    runPaint.cardsSig = cardsSig;
    __bus.fitRunCards();
  }
}

function runKeeperPost(shop) {
  if (shop.keeper) return shop.keeper;
  if (shop.keeperMiss) return null;
  const hit = __bus.keeperByShopPost.get(shop.post) || null;
  if (hit) {
    shop.keeper = hit;
    return hit;
  }
  shop.keeperMiss = true;
  return null;
}

// A shop with a slip, or a person waiting for one, raises a hand while the
// runner is close. The pose itself leaves the legs alone.
function runWaves() {
  if (run.waving) {
    for (let i = 0; i < run.waving.length; i++) run.waving[i].playerWave = false;
    run.waving.length = 0;
  } else run.waving = [];
  if (!__bus.walkMode || __bus.roofStay || run.sheet || run.ended) return;
  const active = runSlipShops();
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    if (!runSlipLive(s)) continue;
    const post = runKeeperPost(s);
    if (!post) continue;
    if (Math.hypot(__bus.walkX - post.x, __bus.walkZ - post.z) > 4.2) continue;
    post.playerWave = true;
    run.waving.push(post);
  }
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (!j.keeper || j.post == null || j.state !== "carried") continue;
    const post = __bus.keeperByShopPost.get(j.post) || null;
    // Allow after-hours delivery recipients kept spawned by runIsKeeperJobPost() to wave for handoff.
    if (!post || (!__bus.shopOpenNow(post.kind) && !__bus.runIsKeeperJobPost(post.i)) || Math.hypot(__bus.walkX - post.x, __bus.walkZ - post.z) > 4.2) continue;
    post.playerWave = true;
    run.waving.push(post);
  }
}

function runPaused() {
  if (document.hidden || __bus.glContextLost) return true;
  const s = document.getElementById("settings-layer");
  if (s && !s.hidden) return true;
  const l = document.getElementById("legend-layer");
  if (l && !l.hidden) return true;
  const o = document.getElementById("onboard-layer");
  if (o && !o.hidden) return true;
  return false;
}

function runShiftClocks(delta) {
  if (!(delta > 0)) return;
  if (run.t0 != null) run.t0 += delta;
  if (run.survivedAt != null) run.survivedAt += delta;
  const jobs = run.jobs || [];
  for (let i = 0; i < jobs.length; i++) {
    if (jobs[i].state === "carried" || jobs[i].state === "dropped") jobs[i].t0 += delta;
  }
  const notes = run.notices || [];
  for (let i = 0; i < notes.length; i++) notes[i].t0 += delta;
}

function runRawGoal(job) {
  function exitGoal(targetX, targetZ) {
    const ex = __bus.roofStay ? __bus.roofClusterExitDoor(__bus.roofStay.deck, targetX, targetZ) : null;
    if (!ex) return null;
    return { x: ex.upX, z: ex.upZ, ground: false, deck: ex.deck, exit: true };
  }
  if (job.state === "dropped") {
    if (job.onRoof && (job.roofDeck || job.roofDoor)) {
      const targetDeck = job.roofDeck || (job.roofDoor && job.roofDoor.deck);
      if (__bus.roofOnDeck(job.roofDeck, job.roofDoor)) return { x: job.dx, z: job.dz, ground: false, deck: targetDeck };
      if (__bus.roofStay && __bus.roofSameCluster(__bus.roofStay.deck, targetDeck)) {
        return { x: job.dx, z: job.dz, ground: false, deck: targetDeck };
      }
      const bestEntry = __bus.roofBestClusterEntry(targetDeck, __bus.walkX, __bus.walkZ) || job.roofDoor;
      const ex = exitGoal(bestEntry ? bestEntry.x : job.dx, bestEntry ? bestEntry.z : job.dz);
      if (ex) return ex;
      if (bestEntry) return { x: bestEntry.x, z: bestEntry.z, ground: true };
    }
    const ex = exitGoal(job.dx, job.dz);
    if (ex) return ex;
    return { x: job.dx, z: job.dz, ground: !job.onRoof };
  }
  if (job.roof) {
    const targetDeck = __bus.roofJobDeck(job);
    const fallbackDoor = job.door >= 0 ? __bus.roofDoors[job.door] : null;
    if (__bus.roofStay && __bus.roofSameCluster(__bus.roofStay.deck, targetDeck)) {
      return { x: job.x, z: job.z, ground: false, deck: targetDeck };
    }
    const entry = __bus.roofBestClusterEntry(targetDeck, __bus.walkX, __bus.walkZ) || fallbackDoor;
    const ex = exitGoal(entry ? entry.x : job.x, entry ? entry.z : job.z);
    if (ex) return ex;
    if (entry) return { x: entry.x, z: entry.z, ground: true };
  }
  const ex = exitGoal(job.x, job.z);
  if (ex) return ex;
  return { x: job.x, z: job.z, ground: !job.roof };
}

// Corner-safe monotonic polyline aim: only skip an approaching corner waypoint
// when the player already has clear line-of-sight to the next waypoint (or is < 0.55 m away).
function runAim(job) {
  const pts = __bus.runJobRoute(job);
  if (pts.length <= 2) return pts[pts.length - 1];
  const bestSeg = __bus.runClosestRouteSeg(pts);
  for (let i = bestSeg + 1; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i].x - __bus.walkX, pts[i].z - __bus.walkZ);
    if (d > 1.45) return pts[i];
    if (d >= 0.55) {
      const nxt = pts[i + 1];
      const clearToNext = __bus.roofStay
        ? runRoofSight(__bus.walkX, __bus.walkZ, nxt.x, nxt.z, __bus.roofStay.deck)
        : runShopSight(__bus.walkX, __bus.walkZ, nxt.x, nxt.z, __bus.WALK_R, true);
      if (!clearToNext) return pts[i];
    }
  }
  return pts[pts.length - 1];
}

function runBearing(x, z) {
  const dx = x - __bus.walkX, dz = z - __bus.walkZ;
  const sin = Math.sin(__bus.walkYaw), cos = Math.cos(__bus.walkYaw);
  const forward = dx * -sin + dz * -cos;
  const right = dx * cos + dz * -sin;
  return Math.atan2(right, forward);
}

function runLeftLabel(sec) {
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return sec + "s";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ":" + (s < 10 ? "0" : "") + s;
}

function runEnsureArrowDomPool(root, need) {
  if (!runArrowDomPool) runArrowDomPool = [];
  const cap = Math.max(5, need || 0);
  while (runArrowDomPool.length < cap) {
    const el = document.createElement("div");
    el.className = "run-arrow";
    el.innerHTML = "<svg viewBox='0 0 24 24' aria-hidden='true'><path fill='currentColor' d='M12 2 L20 20 L12 15 L4 20 Z'/></svg><b></b>";
    el.hidden = true;
    root.appendChild(el);
    runArrowDomPool.push({
      el: el,
      svg: el.firstChild,
      distEl: el.lastChild,
      hue: "",
      ang: "",
      dist: ""
    });
  }
  return runArrowDomPool;
}

function runGuides(now) {
  const root = document.getElementById("run-arrows");
  if (!root) return;
  const show = __bus.walkMode && !run.sheet;
  const jobs = [];
  if (show) {
    for (let i = 0; i < run.jobs.length; i++) {
      const j = run.jobs[i];
      if (j.state === "carried" || j.state === "dropped") jobs.push(j);
    }
  }
  root.hidden = jobs.length === 0;
  const pool = runEnsureArrowDomPool(root, jobs.length);
  for (let i = 0; i < pool.length; i++) {
    const slot = pool[i];
    if (i >= jobs.length) {
      if (!slot.el.hidden) slot.el.hidden = true;
      continue;
    }
    if (slot.el.hidden) slot.el.hidden = false;
    const j = jobs[i];
    const pts = __bus.runJobRoute(j);
    const aim = runAim(j);
    const angStr = (runBearing(aim.x, aim.z) * 180 / Math.PI).toFixed(1);
    if (slot.ang !== angStr && slot.svg) {
      slot.ang = angStr;
      slot.svg.style.transform = "rotate(" + angStr + "deg)";
    }
    const hue = runFareHue(j, now);
    if (slot.hue !== hue) {
      slot.hue = hue;
      slot.el.className = "run-arrow " + hue;
    }
    const distTxt = Math.max(0, Math.round(__bus.runRouteDist(pts))) + "m";
    if (slot.dist !== distTxt && slot.distEl) {
      slot.dist = distTxt;
      slot.distEl.textContent = distTxt;
    }
  }
  const n = jobs.length;
  const sig = (root.hidden ? "0" : "1") + ":" + n;
  if (sig !== runGuides.hub) {
    runGuides.hub = sig;
    __bus.fitRunHub();
  }
}

function runPruneJobs() {
  const jobs = run.jobs;
  if (!jobs || !jobs.length) return;
  for (let i = jobs.length - 1; i >= 0; i--) {
    const j = jobs[i];
    if ((j.state === "done" || j.state === "failed") && !j.fig && !j.box && !j.spot && !j.facing) {
      jobs.splice(i, 1);
    }
  }
}

function stepRun(now, dt) {
  if (!run.shops) runShops();
  const prevNow = run.lastNow == null ? now : run.lastNow;
  run.lastNow = now;
  const rawGap = Math.max(0, now - prevNow);
  const paused = runPaused();
  if (paused) {
    runShiftClocks(rawGap);
    return;
  }
  if (rawGap > 0.25) runShiftClocks(rawGap - dt);
  if (run.day && !run.seeded && !run.sheet && __bus.walkMode) runSeed(now);
  if (run.day && !run.sheet && __bus.walkMode) {
    run.shift -= dt;
    if (run.shift <= 0) {
      runSettle(now);
    } else {
      const left = run.shift;
      const pct = SHIFT_SECS > 0 ? (left / SHIFT_SECS) : 0;
      const isLow = !(run.timeFlash > now) && (pct < 0.2 || left < 10);
      if (isLow) {
        const sec = Math.ceil(left);
        if (sec !== run.lastTickSec) {
          run.lastTickSec = sec;
          __bus.playRunSfx("tick", left < 10);
        }
      } else {
        run.lastTickSec = -1;
      }
    }
  }
  runWindows(now);
  if (run.day) runWeather(dt);
  if (__bus.walkMode && !run.sheet) {
    runOffer(now);
    runBumps(now);
  }
  runPosePeople(now, dt);
  runSpotHolos(now);
  runWaves();
  runStepBursts(now);
  runPruneJobs();
  runPaint();
  runGuides(now);
}

function runReturnToTitle() {
  run.sheet = false;
  run.day = false;
  run.ended = false;
  run.purse = START_PURSE;
  run.earned = 0;
  run.log = [];
  run.slips = [];
  run.runs = [];
  run.openRun = null;
  runForgetJobs();
  runClearFx();
  const shops = run.shops || [];
  for (let i = 0; i < shops.length; i++) {
    shops[i].slip = null;
    shops[i].next = 0;
    runParkHolo(shops[i]);
  }
  runSlipShops().length = 0;
  const tod = document.getElementById("tod-seg");
  if (tod) tod.querySelectorAll("button").forEach(b => { b.disabled = false; });
  __bus.deliveryOn = false;
  __bus.setWalk(false);
  __bus.go("air");
  const startBtn = document.getElementById("start");
  if (startBtn) startBtn.hidden = false;
  const toolsEl = document.getElementById("tools");
  if (toolsEl) toolsEl.hidden = false;
  runPaint();
}

function beginDelivery() {
  if (__bus.deliveryOn || run.ended) return;
  __bus.deliveryOn = true;
  __bus.setSettings(false);
  const toolsEl = document.getElementById("tools");
  if (toolsEl) toolsEl.hidden = true;
  const now = performance.now() * 0.001;
  if (!run.day && !run.sheet) runOpenDay(now);
  __bus.playRunSfx("shiftStart");
  if (typeof __bus.cueAirlinerPass === "function") __bus.cueAirlinerPass(3.5);
  const glide = __bus.stepSky.glide;
  if (glide && glide.t1 > now + 0.02) {
    glide.thenWalk = true;
    controls.enabled = false;
    const startBtn = document.getElementById("start");
    if (startBtn) startBtn.hidden = true;
  } else __bus.setWalk(true);
}

    this.context.expose({
      runMakeProp: { get: () => runMakeProp, enumerable: true, configurable: true },
      runGroundProp: { get: () => runGroundProp, enumerable: true, configurable: true },
      releaseGroundProp: { get: () => releaseGroundProp, enumerable: true, configurable: true },
      runCarriedJobs: { get: () => runCarriedJobs, enumerable: true, configurable: true },
      runSyncCargo: { get: () => runSyncCargo, enumerable: true, configurable: true },
      runPoseCargo: { get: () => runPoseCargo, enumerable: true, configurable: true },
      runPlaceRider: { get: () => runPlaceRider, enumerable: true, configurable: true },
      runText: { get: () => runText, enumerable: true, configurable: true },
      runShopName: { get: () => runShopName, enumerable: true, configurable: true },
      runItemName: { get: () => runItemName, enumerable: true, configurable: true },
      runCurrentStreet: { get: () => runCurrentStreet, enumerable: true, configurable: true },
      runSlots: { get: () => runSlots, enumerable: true, configurable: true },
      runCarrying: { get: () => runCarrying, enumerable: true, configurable: true },
      runFareLeft: { get: () => runFareLeft, enumerable: true, configurable: true },
      runFareHue: { get: () => runFareHue, enumerable: true, configurable: true },
      runClockText: { get: () => runClockText, enumerable: true, configurable: true },
      runSpeed: { get: () => runSpeed, enumerable: true, configurable: true },
      runBellSlow: { get: () => runBellSlow, enumerable: true, configurable: true },
      runFareValue: { get: () => runFareValue, enumerable: true, configurable: true },
      runOffer: { get: () => runOffer, enumerable: true, configurable: true },
      plantMorning: { get: () => plantMorning, enumerable: true, configurable: true },
      runPlaceAtEntry: { get: () => runPlaceAtEntry, enumerable: true, configurable: true },
      runResetCast: { get: () => runResetCast, enumerable: true, configurable: true },
      runOpenDay: { get: () => runOpenDay, enumerable: true, configurable: true },
      runSeed: { get: () => runSeed, enumerable: true, configurable: true },
      runBegin: { get: () => runBegin, enumerable: true, configurable: true },
      runPayoff: { get: () => runPayoff, enumerable: true, configurable: true },
      runFail: { get: () => runFail, enumerable: true, configurable: true },
      runDeliver: { get: () => runDeliver, enumerable: true, configurable: true },
      runTake: { get: () => runTake, enumerable: true, configurable: true },
      runSpotReceivers: { get: () => runSpotReceivers, enumerable: true, configurable: true },
      runSpotHolos: { get: () => runSpotHolos, enumerable: true, configurable: true },
      runPosePeople: { get: () => runPosePeople, enumerable: true, configurable: true },
      runUnderAwning: { get: () => runUnderAwning, enumerable: true, configurable: true },
      runSettle: { get: () => runSettle, enumerable: true, configurable: true },
      runPromptTarget: { get: () => runPromptTarget, enumerable: true, configurable: true },
      runPlacePrompt: { get: () => runPlacePrompt, enumerable: true, configurable: true },
      runUse: { get: () => runUse, enumerable: true, configurable: true },
      runPaint: { get: () => runPaint, enumerable: true, configurable: true },
      runKeeperPost: { get: () => runKeeperPost, enumerable: true, configurable: true },
      runPaused: { get: () => runPaused, enumerable: true, configurable: true },
      runShiftClocks: { get: () => runShiftClocks, enumerable: true, configurable: true },
      runRawGoal: { get: () => runRawGoal, enumerable: true, configurable: true },
      runAim: { get: () => runAim, enumerable: true, configurable: true },
      runGuides: { get: () => runGuides, enumerable: true, configurable: true },
      stepRun: { get: () => stepRun, enumerable: true, configurable: true },
      runReturnToTitle: { get: () => runReturnToTitle, enumerable: true, configurable: true },
      beginDelivery: { get: () => beginDelivery, enumerable: true, configurable: true },
      RUN_CARGO: { get: () => RUN_CARGO, set: (v) => { RUN_CARGO = v; }, enumerable: true, configurable: true },
      RUN_ITEM: { get: () => RUN_ITEM, set: (v) => { RUN_ITEM = v; }, enumerable: true, configurable: true },
      RUN_KIND_ITEM: { get: () => RUN_KIND_ITEM, set: (v) => { RUN_KIND_ITEM = v; }, enumerable: true, configurable: true },
      RUN_COPY: { get: () => RUN_COPY, set: (v) => { RUN_COPY = v; }, enumerable: true, configurable: true },
      SHIFT_SECS: { get: () => SHIFT_SECS, set: (v) => { SHIFT_SECS = v; }, enumerable: true, configurable: true },
      START_PURSE: { get: () => START_PURSE, set: (v) => { START_PURSE = v; }, enumerable: true, configurable: true },
      FARE_BASE: { get: () => FARE_BASE, set: (v) => { FARE_BASE = v; }, enumerable: true, configurable: true },
      run: { get: () => run, set: (v) => { run = v; }, enumerable: true, configurable: true },
      RUN_SHOP_NAMES: { get: () => RUN_SHOP_NAMES, set: (v) => { RUN_SHOP_NAMES = v; }, enumerable: true, configurable: true },
      RUN_TIERS: { get: () => RUN_TIERS, set: (v) => { RUN_TIERS = v; }, enumerable: true, configurable: true },
      RECEIVER_VIEW_MAX: { get: () => RECEIVER_VIEW_MAX, set: (v) => { RECEIVER_VIEW_MAX = v; }, enumerable: true, configurable: true },
      RECEIVER_DROP_DIST: { get: () => RECEIVER_DROP_DIST, set: (v) => { RECEIVER_DROP_DIST = v; }, enumerable: true, configurable: true },
      RECEIVER_NEAR: { get: () => RECEIVER_NEAR, set: (v) => { RECEIVER_NEAR = v; }, enumerable: true, configurable: true },
      HOLO_SHOW_DIST: { get: () => HOLO_SHOW_DIST, set: (v) => { HOLO_SHOW_DIST = v; }, enumerable: true, configurable: true },
      HOLO_PARK_DIST: { get: () => HOLO_PARK_DIST, set: (v) => { HOLO_PARK_DIST = v; }, enumerable: true, configurable: true },
      runNoteMove: { get: () => runNoteMove, enumerable: true, configurable: true },
      runSlipLive: { get: () => runSlipLive, enumerable: true, configurable: true },
      runRoofSight: { get: () => runRoofSight, enumerable: true, configurable: true },
      runSlipShops: { get: () => runSlipShops, enumerable: true, configurable: true },
      runPlaceFx: { get: () => runPlaceFx, enumerable: true, configurable: true },
      runPlaceCash: { get: () => runPlaceCash, enumerable: true, configurable: true },
      runShopSight: { get: () => runShopSight, enumerable: true, configurable: true },
      runAtEntrance: { get: () => runAtEntrance, enumerable: true, configurable: true }
    });
    this._api = {
      runMakeProp,
      runGroundProp,
      releaseGroundProp,
      runCarriedJobs,
      runSyncCargo,
      runPoseCargo,
      runPlaceRider,
      runText,
      runShopName,
      runItemName,
      runCurrentStreet,
      runSlots,
      runCarrying,
      runFareLeft,
      runFareHue,
      runClockText,
      runSpeed,
      runBellSlow,
      runFareValue,
      runOffer,
      plantMorning,
      runPlaceAtEntry,
      runResetCast,
      runOpenDay,
      runSeed,
      runBegin,
      runPayoff,
      runFail,
      runDeliver,
      runTake,
      runSpotReceivers,
      runSpotHolos,
      runPosePeople,
      runUnderAwning,
      runSettle,
      runPromptTarget,
      runPlacePrompt,
      runUse,
      runPaint,
      runKeeperPost,
      runPaused,
      runShiftClocks,
      runRawGoal,
      runAim,
      runGuides,
      stepRun,
      runReturnToTitle,
      beginDelivery
    };
    Object.defineProperties(this, {
      RUN_CARGO: { get: () => RUN_CARGO, set: (v) => { RUN_CARGO = v; }, enumerable: true, configurable: true },
      RUN_ITEM: { get: () => RUN_ITEM, set: (v) => { RUN_ITEM = v; }, enumerable: true, configurable: true },
      RUN_KIND_ITEM: { get: () => RUN_KIND_ITEM, set: (v) => { RUN_KIND_ITEM = v; }, enumerable: true, configurable: true },
      RUN_COPY: { get: () => RUN_COPY, set: (v) => { RUN_COPY = v; }, enumerable: true, configurable: true },
      SHIFT_SECS: { get: () => SHIFT_SECS, set: (v) => { SHIFT_SECS = v; }, enumerable: true, configurable: true },
      START_PURSE: { get: () => START_PURSE, set: (v) => { START_PURSE = v; }, enumerable: true, configurable: true },
      FARE_BASE: { get: () => FARE_BASE, set: (v) => { FARE_BASE = v; }, enumerable: true, configurable: true },
      run: { get: () => run, set: (v) => { run = v; }, enumerable: true, configurable: true },
      RUN_SHOP_NAMES: { get: () => RUN_SHOP_NAMES, set: (v) => { RUN_SHOP_NAMES = v; }, enumerable: true, configurable: true },
      RUN_TIERS: { get: () => RUN_TIERS, set: (v) => { RUN_TIERS = v; }, enumerable: true, configurable: true },
      RECEIVER_VIEW_MAX: { get: () => RECEIVER_VIEW_MAX, set: (v) => { RECEIVER_VIEW_MAX = v; }, enumerable: true, configurable: true },
      RECEIVER_DROP_DIST: { get: () => RECEIVER_DROP_DIST, set: (v) => { RECEIVER_DROP_DIST = v; }, enumerable: true, configurable: true },
      RECEIVER_NEAR: { get: () => RECEIVER_NEAR, set: (v) => { RECEIVER_NEAR = v; }, enumerable: true, configurable: true },
      HOLO_SHOW_DIST: { get: () => HOLO_SHOW_DIST, set: (v) => { HOLO_SHOW_DIST = v; }, enumerable: true, configurable: true },
      HOLO_PARK_DIST: { get: () => HOLO_PARK_DIST, set: (v) => { HOLO_PARK_DIST = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
groundPropPool = Object.create(null);
// One studio load for each order in hand. The carrying pose is built for
// one to five of these, so the stack and the arms change together.
RUN_CARGO = {
  grocery: "market_crate", rice: "market_crate", plastic: "market_crate", hardware: "market_crate",
  bottle: "dimsum_stack", hot: "dimsum_stack", candy: "dimsum_stack", bbq: "dimsum_stack",
  dogmeat: "dimsum_stack", fishball: "dimsum_stack", noodle: "dimsum_stack", tofu: "dimsum_stack",
  herbal: "herb_carton", pharmacy: "herb_carton", bonesetter: "herb_carton", dentist: "herb_carton",
  doctor: "herb_carton", barber: "herb_carton", joss: "herb_carton",
  textile: "fabric_bales", electrical: "crt_tv", water: "kerosene_tins"
};
// Runner. A parcel is taken at a counter and handed to a person who is waiting
// at a door or on that building's roof. A finished fare pays its fee and adds
// the seconds still on that fare to the shift. A failed fare takes the goods'
// cost off the purse at once.
RUN_ITEM = {
  grocery: { slots: 1, cost: 7, drop: "keep", rain: false, zh: "雜貨", en: "groceries", ja: "雑貨" },
  rice: { slots: 2, cost: 14, drop: "keep", rain: true, zh: "一包米", en: "a sack of rice", ja: "米袋" },
  bottle: { slots: 1, cost: 8, drop: "keep", rain: false, zh: "奶茶", en: "milk tea", ja: "ミルクティー" },
  hot: { slots: 1, cost: 8, drop: "keep", rain: true, zh: "熱飯盒", en: "a hot bag", ja: "温かい包み" },
  herbal: { slots: 1, cost: 6, drop: "spill", rain: false, zh: "涼茶", en: "herbal tea", ja: "涼茶" },
  candy: { slots: 1, cost: 5, drop: "keep", rain: false, zh: "糖果", en: "sweets", ja: "飴" },
  bbq: { slots: 1, cost: 14, drop: "keep", rain: true, zh: "燒味", en: "roast meat", ja: "焼味" },
  dogmeat: { slots: 1, cost: 16, drop: "keep", rain: true, zh: "一盒", en: "a tied box", ja: "包み" },
  fishball: { slots: 2, cost: 18, drop: "keep", rain: false, zh: "魚蛋", en: "fish balls", ja: "魚団子" },
  noodle: { slots: 2, cost: 16, drop: "keep", rain: true, zh: "麵", en: "noodle sheets", ja: "麺" },
  tofu: { slots: 2, cost: 16, drop: "spill", rain: false, zh: "豆腐", en: "tofu", ja: "豆腐" },
  pharmacy: { slots: 1, cost: 10, drop: "keep", rain: true, zh: "藥包", en: "a paper packet", ja: "薬包" },
  bonesetter: { slots: 1, cost: 8, drop: "keep", rain: false, zh: "跌打酒", en: "a wrapped bottle", ja: "薬瓶" },
  dentist: { slots: 1, cost: 12, drop: "keep", rain: true, zh: "紙包", en: "a wrapped packet", ja: "紙包" },
  doctor: { slots: 1, cost: 12, drop: "keep", rain: true, zh: "紙包", en: "a wrapped packet", ja: "紙包" },
  barber: { slots: 1, cost: 6, drop: "keep", rain: false, zh: "樽仔", en: "a bottle", ja: "瓶" },
  electrical: { slots: 2, cost: 20, drop: "break", rain: false, zh: "光管", en: "a box of tubes", ja: "蛍光灯" },
  hardware: { slots: 1, cost: 9, drop: "keep", rain: false, zh: "一卷繩", en: "a coil of rope", ja: "縄" },
  plastic: { slots: 2, cost: 14, drop: "keep", rain: false, zh: "膠盆", en: "a basin", ja: "たらい" },
  textile: { slots: 2, cost: 16, drop: "keep", rain: true, zh: "一匹布", en: "a bolt of cloth", ja: "反物" },
  joss: { slots: 1, cost: 6, drop: "keep", rain: true, zh: "衣紙", en: "incense and paper", ja: "線香" },
  water: { slots: 2, cost: 8, drop: "spill", rain: false, zh: "兩桶水", en: "two buckets", ja: "桶二つ" }
};
RUN_KIND_ITEM = {
  grocery: ["grocery"], rice: ["rice"], cafe: ["bottle", "bottle", "hot"],
  herbal: ["herbal"], candy: ["candy"], bbq: ["bbq"], dogmeat: ["dogmeat"],
  fishball: ["fishball"], noodle: ["noodle"], tofu: ["tofu"],
  pharmacy: ["pharmacy"], bonesetter: ["bonesetter"], dentist: ["dentist"],
  doctor: ["doctor"], barber: ["barber"], electrical: ["electrical"],
  hardware: ["hardware"], plastic: ["plastic"], textile: ["textile"],
  joss: ["joss"], water: ["water"]
};
RUN_COPY = {
  zh: {
    hint: "標記顏色睇路程 · 一單一個鐘 · 交到人手即刻收錢 · 開工時間唔會停",
    purse: "荷包", take: "攞貨", give: "交貨", lift: "執返起",
    shut: "仲未開舖", ended: "收工喇", full: "手上仲有貨",
    sheet: "呢班工", over: "夠鐘收工", survived: "開工時間", orders: "完成訂單", earn: "呢班實賺",
    done: "交咗貨", none: "一張單都冇", day: "日", days: "日", hour: "個鐘", hours: "個鐘",
    on: "收到錢", late: "遲咗", fail: "送唔切",
    plusTime: "加鐘", plusCash: "有錢收", minusCash: "要扣錢", bumped: "撞到人",
    bonus: "一齊送到", net: "呢班", close: "再嚟過", menu: "主畫面",
    green: "近單", yellow: "過舖", red: "上天台",
    first: "頭一單", ground: "喺地下", roof: "天台", door: "門口",
    stair: "隔籬樓梯", beside: "隔籬門口", from: "攞", keeper: "老細", dest: "訂單目的地"
  },
  en: {
    hint: "The marker color is the length of the fare · one parcel, one clock · the money lands when you hand it over · the shift clock keeps running",
    purse: "Purse", take: "Take", give: "Hand over", lift: "Pick up",
    shut: "Counters are shut", ended: "This shift is over", full: "Hands are full",
    sheet: "This shift", over: "Shift Over", survived: "Shift time", orders: "Completed", earn: "Net earnings",
    done: "Completed", none: "No orders", day: "day", days: "days", hour: "hour", hours: "hours",
    on: "Paid", late: "Late", fail: "Failed",
    plusTime: "Additional time", plusCash: "Additional amount", minusCash: "Amount down", bumped: "Bumped",
    bonus: "Together", net: "Shift", close: "Restart", menu: "Title",
    green: "Short", yellow: "Counter", red: "Roof",
    first: "First job", ground: "On the ground", roof: "Roof", door: "door",
    stair: " stair", beside: " door", from: " from", keeper: " shopkeeper", dest: "Order destination"
  },
  ja: {
    hint: "印の色が距離 · 荷物は一つ、時計は一つ · 渡した瞬間に入る · シフトの時計は止まらない",
    purse: "財布", take: "受け取る", give: "渡す", lift: "拾う",
    shut: "店は閉まっている", ended: "この回は終わり", full: "手がふさがっている",
    sheet: "この回", over: "シフト終了", survived: "稼働時間", orders: "完了件数", earn: "純収入",
    done: "配達完了", none: "配達なし", day: "日", days: "日", hour: "時間", hours: "時間",
    on: "入金", late: "遅れ", fail: "未配達",
    plusTime: "追加時間", plusCash: "追加金額", minusCash: "金額減少", bumped: "ぶつかった",
    bonus: "まとめて", net: "この回", close: "やり直す", menu: "タイトル",
    green: "近い", yellow: "店", red: "屋上",
    first: "最初の一件", ground: "地面", roof: "屋上", door: "扉",
    stair: "脇の階段", beside: "脇の扉", from: "で受け取る", keeper: "の店主", dest: "注文目的地"
  }
};
SHIFT_SECS = 120;
START_PURSE = 0;
FARE_BASE = { green: 12, yellow: 22, red: 36 };
run = {
  purse: START_PURSE, day: false, ended: false, sheet: false, intro: 3,
  jobs: [], slips: [], runs: [], openRun: null, shops: null,
  seq: 1, speed: 0, wasFast: false, fastAt: -10, dropCool: 0,
  boxMat: null, layAt: 0,
  shift: SHIFT_SECS, earned: 0, log: [], timeFlash: 0, cashFlash: 0, cashDown: false,
  notices: [], bursts: [], noteSeq: 1
};
RUN_SHOP_NAMES = {
  dentist: { en: "Dentist", ja: "歯科" },
  doctor: { en: "Clinic", ja: "医院" },
  pharmacy: { en: "Dispensary", ja: "薬房" },
  bonesetter: { en: "Bonesetter", ja: "跌打" },
  herbal: { en: "Herbal Tea", ja: "涼茶店" },
  grocery: { en: "Grocer", ja: "雑貨店" },
  rice: { en: "Rice Shop", ja: "米屋" },
  cafe: { en: "Cafe", ja: "氷室" },
  barber: { en: "Barber", ja: "理髪店" },
  electrical: { en: "Electrical", ja: "電器店" },
  hardware: { en: "Hardware", ja: "金物店" },
  mahjong: { en: "Mahjong", ja: "麻雀荘" },
  paikau: { en: "Pai Kau", ja: "牌九" },
  dogmeat: { en: "Stall", ja: "屋台" },
  fishball: { en: "Fish Ball Works", ja: "魚団子工場" },
  noodle: { en: "Noodle Works", ja: "製麺所" },
  bbq: { en: "Roast Meat", ja: "焼味店" },
  tofu: { en: "Tofu Shop", ja: "豆腐屋" },
  candy: { en: "Sweets", ja: "菓子屋" },
  plastic: { en: "Plastics", ja: "プラスチック工場" },
  textile: { en: "Weaving", ja: "織物工場" },
  joss: { en: "Joss Shop", ja: "線香店" },
  water: { en: "Water Room", ja: "水場" }
};
RUN_TIERS = {
  green:  { minD: 16, maxD: 58,  targetD: 34, baseMin: 12, baseMax: 18 },
  yellow: { minD: 38, maxD: 118, targetD: 72, baseMin: 22, baseMax: 34 },
  red:    { minD: 45, maxD: 165, targetD: 96, baseMin: 36, baseMax: 56 }
};
// A hair past eight, so the hour label does not fall back to seven.
DAY_START = (8 + 1e-4) / 24;
runBurstPool = [];
runFxDomPool = { time: null, cash: null };
// After the handoff the receiver stays at the door on the standing idle.
// They leave the scene once the player is NPC_AWAY from that spot, like every other NPC.
RECEIVER_VIEW_MAX = 48;
RECEIVER_DROP_DIST = 54;
runArrowPool = [];
// Nearby is a short stretch of lane, not the whole block. Standing receivers
// turn on their feet. A seated shopkeeper stays in the chair and looks over.
RECEIVER_NEAR = 9;
runHoloPool = [];
HOLO_SHOW_DIST = 40;
HOLO_PARK_DIST = 46;
      },
      // Stage 1
      () => {
runArrowDomPool = null;
document.getElementById("run-prompt").addEventListener("click", function (e) {
  e.preventDefault();
  e.stopPropagation();
  runUse();
  e.currentTarget.blur();
});
document.getElementById("run-sheet-close").addEventListener("click", function (e) {
  e.preventDefault();
  run.sheet = false;
  if (!run.ended) runOpenDay(performance.now() * 0.001, true);
  else {
    runForgetJobs();
    run.runs = [];
    run.openRun = null;
  }
  runPaint();
});
document.getElementById("run-sheet-menu").addEventListener("click", function (e) {
  e.preventDefault();
  runReturnToTitle();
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

  runMakeProp(...args) {
    if (!this._initialized) this.init();
    return this._api.runMakeProp(...args);
  }

  runGroundProp(...args) {
    if (!this._initialized) this.init();
    return this._api.runGroundProp(...args);
  }

  releaseGroundProp(...args) {
    if (!this._initialized) this.init();
    return this._api.releaseGroundProp(...args);
  }

  runCarriedJobs(...args) {
    if (!this._initialized) this.init();
    return this._api.runCarriedJobs(...args);
  }

  runSyncCargo(...args) {
    if (!this._initialized) this.init();
    return this._api.runSyncCargo(...args);
  }

  runPoseCargo(...args) {
    if (!this._initialized) this.init();
    return this._api.runPoseCargo(...args);
  }

  runPlaceRider(...args) {
    if (!this._initialized) this.init();
    return this._api.runPlaceRider(...args);
  }

  runText(...args) {
    if (!this._initialized) this.init();
    return this._api.runText(...args);
  }

  runShopName(...args) {
    if (!this._initialized) this.init();
    return this._api.runShopName(...args);
  }

  runItemName(...args) {
    if (!this._initialized) this.init();
    return this._api.runItemName(...args);
  }

  runCurrentStreet(...args) {
    if (!this._initialized) this.init();
    return this._api.runCurrentStreet(...args);
  }

  runSlots(...args) {
    if (!this._initialized) this.init();
    return this._api.runSlots(...args);
  }

  runCarrying(...args) {
    if (!this._initialized) this.init();
    return this._api.runCarrying(...args);
  }

  runFareLeft(...args) {
    if (!this._initialized) this.init();
    return this._api.runFareLeft(...args);
  }

  runFareHue(...args) {
    if (!this._initialized) this.init();
    return this._api.runFareHue(...args);
  }

  runClockText(...args) {
    if (!this._initialized) this.init();
    return this._api.runClockText(...args);
  }

  runSpeed(...args) {
    if (!this._initialized) this.init();
    return this._api.runSpeed(...args);
  }

  runBellSlow(...args) {
    if (!this._initialized) this.init();
    return this._api.runBellSlow(...args);
  }

  runFareValue(...args) {
    if (!this._initialized) this.init();
    return this._api.runFareValue(...args);
  }

  runOffer(...args) {
    if (!this._initialized) this.init();
    return this._api.runOffer(...args);
  }

  plantMorning(...args) {
    if (!this._initialized) this.init();
    return this._api.plantMorning(...args);
  }

  runPlaceAtEntry(...args) {
    if (!this._initialized) this.init();
    return this._api.runPlaceAtEntry(...args);
  }

  runResetCast(...args) {
    if (!this._initialized) this.init();
    return this._api.runResetCast(...args);
  }

  runOpenDay(...args) {
    if (!this._initialized) this.init();
    return this._api.runOpenDay(...args);
  }

  runSeed(...args) {
    if (!this._initialized) this.init();
    return this._api.runSeed(...args);
  }

  runBegin(...args) {
    if (!this._initialized) this.init();
    return this._api.runBegin(...args);
  }

  runPayoff(...args) {
    if (!this._initialized) this.init();
    return this._api.runPayoff(...args);
  }

  runFail(...args) {
    if (!this._initialized) this.init();
    return this._api.runFail(...args);
  }

  runDeliver(...args) {
    if (!this._initialized) this.init();
    return this._api.runDeliver(...args);
  }

  runTake(...args) {
    if (!this._initialized) this.init();
    return this._api.runTake(...args);
  }

  runSpotReceivers(...args) {
    if (!this._initialized) this.init();
    return this._api.runSpotReceivers(...args);
  }

  runSpotHolos(...args) {
    if (!this._initialized) this.init();
    return this._api.runSpotHolos(...args);
  }

  runPosePeople(...args) {
    if (!this._initialized) this.init();
    return this._api.runPosePeople(...args);
  }

  runUnderAwning(...args) {
    if (!this._initialized) this.init();
    return this._api.runUnderAwning(...args);
  }

  runSettle(...args) {
    if (!this._initialized) this.init();
    return this._api.runSettle(...args);
  }

  runPromptTarget(...args) {
    if (!this._initialized) this.init();
    return this._api.runPromptTarget(...args);
  }

  runPlacePrompt(...args) {
    if (!this._initialized) this.init();
    return this._api.runPlacePrompt(...args);
  }

  runUse(...args) {
    if (!this._initialized) this.init();
    return this._api.runUse(...args);
  }

  runPaint(...args) {
    if (!this._initialized) this.init();
    return this._api.runPaint(...args);
  }

  runKeeperPost(...args) {
    if (!this._initialized) this.init();
    return this._api.runKeeperPost(...args);
  }

  runPaused(...args) {
    if (!this._initialized) this.init();
    return this._api.runPaused(...args);
  }

  runShiftClocks(...args) {
    if (!this._initialized) this.init();
    return this._api.runShiftClocks(...args);
  }

  runRawGoal(...args) {
    if (!this._initialized) this.init();
    return this._api.runRawGoal(...args);
  }

  runAim(...args) {
    if (!this._initialized) this.init();
    return this._api.runAim(...args);
  }

  runGuides(...args) {
    if (!this._initialized) this.init();
    return this._api.runGuides(...args);
  }

  stepRun(...args) {
    if (!this._initialized) this.init();
    return this._api.stepRun(...args);
  }

  runReturnToTitle(...args) {
    if (!this._initialized) this.init();
    return this._api.runReturnToTitle(...args);
  }

  beginDelivery(...args) {
    if (!this._initialized) this.init();
    return this._api.beginDelivery(...args);
  }
}
