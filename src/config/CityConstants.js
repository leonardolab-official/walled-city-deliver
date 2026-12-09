// Immutable site geometry, architectural constants, palette, and deterministic PRNG.

export const SITE_W = 210;
export const SITE_D = 120;
export const FLOOR_H = 2.5;
export const MAX_F = 14;
export const ROOF_H = 35;
export const CAP_Y = 45;

// The fort's ground is still the 210 m by 120 m rectangle (Tung Tau Tsuen
// Road, Tung Tsing Road, Carpenter Road). The Kai Fong sheet's built edge
// is not that rectangle: the northeast is the Tung Tsing Road sitting-out
// area, and both south corners chamfer. Tenements stay rectangular prisms
// on the sheet's axes. SHEAR stays 0.
export const SHEAR = 0;
export const SHEAR_K = SHEAR / SITE_D;

export const ISO_AIR_FOV = 28;
export const CAM_FLOOR = 0.45;
export const MAP_LOD_BIAS = -1.6;

export const PALETTE = Object.freeze({
  ink: 0x0c0e12,
  paper: 0xe6e1d6,
  teal: 0x7d9aa3,
  brick: 0xa66a54,
  fog: 0x1a2330,
  terra: 0xb07058,
  ochre: 0x8a7d52
});

export const USES = Object.freeze({
  home:    Object.freeze({ color: 0xe6e1d6, name: "Dwelling" }),
  factory: Object.freeze({ color: 0x8a7d52, name: "Workshop" }),
  food:    Object.freeze({ color: 0xb07058, name: "Food works" }),
  clinic:  Object.freeze({ color: 0x7d9aa3, name: "Clinic / dentist" }),
  school:  Object.freeze({ color: 0x6e8f72, name: "School room" }),
  temple:  Object.freeze({ color: 0xc4a46a, name: "Temple / hall" }),
  shop:    Object.freeze({ color: 0xa66a54, name: "Shop / mahjong" }),
  service: Object.freeze({ color: 0x3d4a55, name: "Stair / water / store" })
});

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
