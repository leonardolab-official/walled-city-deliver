// Hardware handset detection, WebGL GPU renderer profiling, and quality tier pacing configuration.

export class DeviceProfile {
  constructor(
    nav = typeof navigator !== "undefined" ? navigator : null,
    scr = typeof screen !== "undefined" ? screen : null
  ) {
    this.handset = DeviceProfile.detectHandset(nav, scr);
    this.gpuName = "";
    this.initialTier = 2;
    this.tier = 2;
  }

  static detectHandset(nav, scr) {
    const ua = (nav && nav.userAgent) || "";
    const touch = ((nav && nav.maxTouchPoints) || 0) > 1;
    if (/iPhone|iPod|Android|Mobile|Silk|Kindle|webOS/i.test(ua)) return true;
    // iPadOS reports itself as a Mac, and still has a touch screen.
    if (touch && /Macintosh/.test(ua)) return true;
    const shortSide = Math.min((scr && scr.width) || 0, (scr && scr.height) || 0);
    return touch && shortSide > 0 && shortSide <= 900;
  }

  applyDomClass(doc = typeof document !== "undefined" ? document : null) {
    if (this.handset && doc && doc.body) {
      doc.body.classList.add("handset");
    }
  }

  profileGpu(renderer) {
    let name = "";
    try {
      const gl = renderer.getContext();
      const dbg = gl && gl.getExtension("WEBGL_debug_renderer_info");
      name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
    } catch (e) {}
    // 0 software, 1 integrated / mobile (including iOS Apple GPU), 2 desktop discrete.
    let tier = 2;
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) {
      tier = 0;
    } else if (
      this.handset
      || /mali|adreno|powervr|videocore|apple gpu/i.test(name)
      || (/intel/i.test(name) && !/arc/i.test(name))
    ) {
      tier = 1;
    }
    this.gpuName = name;
    this.initialTier = tier;
    this.tier = tier;
    return { name, tier };
  }

  // How often the wet mirrors redraw, and how large they are. A fast card
  // rebuilds them whenever the eye moves. A slower one keeps the last picture
  // for a frame or two and draws it smaller.
  createPaceConfig(tier = this.tier) {
    return {
      tier,
      reflScaleHi: tier === 0 ? 0.18 : tier === 1 ? 0.24 : 0.28,
      reflScaleLo: tier === 0 ? 0.24 : tier === 1 ? 0.32 : 0.38,
      reflMax: tier === 0 ? 300 : tier === 1 ? 400 : 480,
      reflMove: tier === 0 ? 2 : tier === 1 ? 2 : 1,
      reflRest: tier === 0 ? 10 : tier === 1 ? 8 : 5,
      roofHigh: 155,
      wetDistFade0: 140,
      wetDistFade1: 185,
      wetMaxAbove: 110,
      roofDistFade0: 130,
      roofDistFade1: 175,
      roofMaxAbove: 115,
      roofScale: tier === 0 ? 0.18 : tier === 1 ? 0.26 : 0.34,
      roofMax: tier === 0 ? 240 : tier === 1 ? 340 : 420,
      roofMove: tier === 0 ? 3 : tier === 1 ? 2 : 1
    };
  }
}
