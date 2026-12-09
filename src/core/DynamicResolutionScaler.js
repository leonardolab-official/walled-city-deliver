// Dynamic Resolution Scaler (DRS): tracks EWMA frame time and adapts WebGL pixel ratio smoothly.

export class DynamicResolutionScaler {
  constructor(renderer, handset = false, win = typeof window !== "undefined" ? window : null, doc = typeof document !== "undefined" ? document : null) {
    this.renderer = renderer;
    this.handset = !!handset;
    this.win = win;
    this.doc = doc;
    const initW = Math.max(1, ((win && win.innerWidth) || 1) | 0);
    const initH = Math.max(1, ((win && win.innerHeight) || 1) | 0);
    // The drawing buffer tracks the screen, then gives way when the frames do.
    // drs.scale is a fraction of the device pixel ratio. Capped at 0.75
    // (75% of native) for performance, and 1.5x max DPR on mobile handsets.
    this.state = {
      tier: 2,
      scale: 0.75,
      ceiling: 0.75,
      floor: 0.35,
      cssW: initW,
      cssH: initH,
      avg: 0,
      samples: 0,
      hot: 0,
      cool: 0,
      hold: 0
    };
  }

  screenRatio() {
    const native = (this.win && this.win.devicePixelRatio) || 1;
    const base = this.state.tier === 0 ? 1 : (native > 0 ? native : 1);
    const scale = this.state.scale > 0 ? this.state.scale : 1;
    const floor = this.state.floor > 0 ? this.state.floor : 0.35;
    const raw = Math.max(floor, base * Math.min(0.75, scale));
    return this.handset ? Math.min(1.5, raw) : raw;
  }

  fitBuffer(cssW, cssH) {
    const drs = this.state;
    if (cssW != null && cssH != null) {
      drs.cssW = Math.max(1, cssW | 0);
      drs.cssH = Math.max(1, cssH | 0);
    }
    if (drs.scale > drs.ceiling) drs.scale = drs.ceiling;
    if (drs.scale < drs.floor) drs.scale = drs.floor;
    const native = (this.win && this.win.devicePixelRatio) || 1;
    const baseCap = drs.tier === 0 ? 1 : (native > 0 ? native : 1);
    const cap = this.handset ? Math.min(1.5, baseCap) : baseCap;
    let ratio = Math.round(this.screenRatio() * 8) / 8;
    if (ratio > cap) ratio = cap;
    const el = this.renderer.domElement;
    const prevW = el ? el.width : 0;
    const prevH = el ? el.height : 0;
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(drs.cssW || 1, drs.cssH || 1, false);
    if (el && (el.width !== prevW || el.height !== prevH)) {
      drs.hold = Math.max(drs.hold, 12);
    }
  }

  syncTier(tier = 2) {
    const drs = this.state;
    drs.tier = tier;
    if (tier === 0) {
      drs.floor = 0.25;
      drs.ceiling = 0.375;
      if (drs.scale > drs.ceiling) {
        drs.scale = 0.25;
        this.fitBuffer();
        return;
      }
    } else {
      drs.floor = 0.35;
      drs.ceiling = 0.75;
    }
    if (drs.scale > drs.ceiling) {
      drs.scale = drs.ceiling;
      this.fitBuffer();
    } else if (drs.scale < drs.floor) {
      drs.scale = drs.floor;
      this.fitBuffer();
    }
  }

  step(fdt) {
    // A hidden tab and a stalled clock are not the frame rate. A long frame
    // still counts, but it is capped so one hitch cannot empty the scale.
    if ((this.doc && this.doc.hidden) || !(fdt > 0)) return;
    const drs = this.state;
    if (drs.hold > 0) {
      drs.hold--;
      return;
    }
    const sample = Math.min(fdt, 0.05);
    drs.avg = drs.samples === 0 ? sample : drs.avg * 0.85 + sample * 0.15;
    drs.samples++;
    // A handset notices it is over budget sooner. The ceiling stays the real
    // screen, so a phone that is already holding the frame never softens.
    const need = this.handset ? 6 : 12;
    const hotNeed = this.handset ? 4 : 8;
    if (drs.samples < need) return;
    if (drs.avg > 0.02) {
      drs.hot++;
      drs.cool = 0;
      if (drs.scale <= drs.floor + 0.001) {
        drs.hot = 0;
        return;
      }
      if (drs.hot < hotNeed) return;
      drs.scale = Math.max(drs.floor, Math.round((drs.scale - 0.125) * 8) / 8);
    } else if (drs.avg < 0.014) {
      drs.cool++;
      drs.hot = 0;
      if (drs.scale >= drs.ceiling - 0.001) {
        drs.cool = 0;
        return;
      }
      if (drs.cool < 36) return;
      drs.scale = Math.min(drs.ceiling, Math.round((drs.scale + 0.125) * 8) / 8);
    } else {
      drs.hot = 0;
      drs.cool = 0;
      return;
    }
    drs.hot = 0;
    drs.cool = 0;
    drs.samples = 0;
    drs.avg = 0;
    drs.hold = this.handset ? 8 : 12;
    this.fitBuffer();
  }
}
