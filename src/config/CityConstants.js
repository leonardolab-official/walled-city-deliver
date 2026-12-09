// Site geometry, architectural constants, palette, and deterministic PRNG hydrated from data/world/site.json.

export let SITE_W = 210;
export let SITE_D = 120;
export let FLOOR_H = 2.5;
export let MAX_F = 14;
export let ROOF_H = 35;
export let CAP_Y = 45;

// The fort's ground is still the 210 m by 120 m rectangle (Tung Tau Tsuen
// Road, Tung Tsing Road, Carpenter Road). The Kai Fong sheet's built edge
// is not that rectangle: the northeast is the Tung Tsing Road sitting-out
// area, and both south corners chamfer. Tenements stay rectangular prisms
// on the sheet's axes. SHEAR stays 0.
export let SHEAR = 0;
export let SHEAR_K = SHEAR / SITE_D;

export let GROUND_W = 400;
export let GROUND_D = 260;

export let ISO_AIR_FOV = 28;
export let CAM_FLOOR = 0.45;
export let MAP_LOD_BIAS = -1.6;
export let PRNG_SEED = 199303;

export let PALETTE = Object.freeze({
  ink: 0x0c0e12,
  paper: 0xe6e1d6,
  teal: 0x7d9aa3,
  brick: 0xa66a54,
  fog: 0x1a2330,
  terra: 0xb07058,
  ochre: 0x8a7d52
});

export let USES = Object.freeze({
  home:    Object.freeze({ color: 0xe6e1d6, name: "Dwelling" }),
  factory: Object.freeze({ color: 0x8a7d52, name: "Workshop" }),
  food:    Object.freeze({ color: 0xb07058, name: "Food works" }),
  clinic:  Object.freeze({ color: 0x7d9aa3, name: "Clinic / dentist" }),
  school:  Object.freeze({ color: 0x6e8f72, name: "School room" }),
  temple:  Object.freeze({ color: 0xc4a46a, name: "Temple / hall" }),
  shop:    Object.freeze({ color: 0xa66a54, name: "Shop / mahjong" }),
  service: Object.freeze({ color: 0x3d4a55, name: "Stair / water / store" })
});

export function applySiteConfig(site) {
  if (!site || typeof site !== "object") return;
  if (typeof site.siteW === "number") SITE_W = site.siteW;
  if (typeof site.siteD === "number") SITE_D = site.siteD;
  if (typeof site.floorH === "number") FLOOR_H = site.floorH;
  if (typeof site.maxFloors === "number") MAX_F = site.maxFloors;
  if (typeof site.roofH === "number") ROOF_H = site.roofH;
  if (typeof site.capY === "number") CAP_Y = site.capY;
  if (typeof site.shear === "number") SHEAR = site.shear;
  SHEAR_K = SHEAR / SITE_D;
  if (typeof site.groundW === "number") GROUND_W = site.groundW;
  if (typeof site.groundD === "number") GROUND_D = site.groundD;
  if (typeof site.isoAirFov === "number") ISO_AIR_FOV = site.isoAirFov;
  if (typeof site.camFloor === "number") CAM_FLOOR = site.camFloor;
  if (typeof site.mapLodBias === "number") MAP_LOD_BIAS = site.mapLodBias;
  if (typeof site.prngSeed === "number") PRNG_SEED = site.prngSeed | 0;
  if (site.palette && typeof site.palette === "object") PALETTE = site.palette;
  if (site.uses && typeof site.uses === "object") USES = site.uses;
}

export class PRNG {
  constructor(seed = 199303) {
    this.state = seed | 0;
  }

  next() {
    let a = (this.state = (this.state + 0x6D2B79F5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  asFunction() {
    return () => this.next();
  }

  static mulberry32(seed) {
    const gen = new PRNG(seed);
    return gen.asFunction();
  }
}
