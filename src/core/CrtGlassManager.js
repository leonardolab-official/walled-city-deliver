// The tube is a translucent sheet over the picture. Closing a panel, or
// changing a neon caption, does not damage the pixels the glow spilled past
// the letters, so the old tube stays on the glass. Cover that frame, drop the
// sign layers, and let the next frame draw them again from the words that are
// actually there.

const PANEL_SELECTOR = "header.panel, #wx-purse, #wx-loc, #tools, #controls, #card, #legend-layer, #settings-layer, #run-sheet-layer";
const MODAL_IDS = ["card", "settings-layer", "onboard-layer", "run-sheet-layer"];

export class CrtGlassManager {
  constructor(doc = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null) {
    this.doc = doc;
    this.win = win;
    this.queued = false;
    this.wipeEl = null;
    this.crtEl = null;
    this.observer = null;
  }

  flush(mutations) {
    if (this.queued || !this.doc) return;
    this.queued = true;
    const wipe = this.wipeEl || (this.wipeEl = this.doc.getElementById("glass-wipe"));
    const crt = this.crtEl || (this.crtEl = this.doc.getElementById("crt"));
    const nodes = [];
    const seen = new Set();
    const add = (el) => {
      if (!el || seen.has(el)) return;
      seen.add(el);
      nodes.push(el);
    };
    if (mutations && mutations.length) {
      for (let i = 0; i < mutations.length; i++) {
        let n = mutations[i].target;
        if (n && n.nodeType === 3) n = n.parentElement;
        if (n && n.closest) add(n.closest(PANEL_SELECTOR));
      }
    }
    if (!nodes.length) {
      const fallback = this.doc.querySelectorAll(PANEL_SELECTOR);
      for (let f = 0; f < fallback.length; f++) add(fallback[f]);
    }
    if (wipe) wipe.hidden = false;
    if (crt) crt.classList.add("glass-kick");
    for (let k = 0; k < nodes.length; k++) {
      nodes[k].style.outline = "40px solid transparent";
      nodes[k].style.transform = "none";
    }
    const raf = (this.win && this.win.requestAnimationFrame)
      ? this.win.requestAnimationFrame.bind(this.win)
      : (fn) => setTimeout(fn, 16);
    raf(() => {
      if (wipe) wipe.hidden = true;
      if (crt) crt.classList.remove("glass-kick");
      for (let j = 0; j < nodes.length; j++) {
        nodes[j].style.outline = "";
        nodes[j].style.transform = "";
      }
      raf(() => {
        this.queued = false;
      });
    });
  }

  watch() {
    if (!this.doc || this.observer || typeof MutationObserver !== "function") return;
    this.observer = new MutationObserver((mutations) => this.flush(mutations));
    // Only flush the CRT glass when modal sheets/panels open or close, not on every gameplay HUD frame.
    for (let i = 0; i < MODAL_IDS.length; i++) {
      const el = this.doc.getElementById(MODAL_IDS[i]);
      if (el) this.observer.observe(el, { attributes: true, attributeFilter: ["class", "hidden"] });
    }
    const boot = this.doc.getElementById("boot");
    if (boot) this.observer.observe(boot, { attributes: true, attributeFilter: ["class"] });
  }

  dispose() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
}
