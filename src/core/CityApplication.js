// Top-level Object-Oriented application orchestrator for Walled City Express.

import { PRNG } from "../config/CityConstants.js";
import { BootManager } from "./BootManager.js";
import { CrtGlassManager } from "./CrtGlassManager.js";
import { DeviceProfile } from "./DeviceProfile.js";
import { DynamicResolutionScaler } from "./DynamicResolutionScaler.js";
import { ShaderPatcher } from "./ShaderPatcher.js";
import { RenderEngine } from "./RenderEngine.js";
import { CityContext } from "./CityContext.js";
import { CityRuntime } from "../world/CityRuntime.js";

export class CityApplication {
  constructor({
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : null,
    boot = null,
    crtGlass = null
  } = {}) {
    this.doc = doc;
    this.win = win;
    this.boot = boot || new BootManager(doc, win);
    this.crtGlass = crtGlass || new CrtGlassManager(doc, win);
    this.context = null;
    this.runtime = null;
  }

  initCore(THREE) {
    const shaderPatcher = new ShaderPatcher();
    shaderPatcher.installCanvasReadbackHint();

    const device = new DeviceProfile(
      this.win ? this.win.navigator : null,
      this.win ? this.win.screen : null
    );
    device.applyDomClass(this.doc);

    const canvas = this.doc ? this.doc.getElementById("c") : null;
    const width = (this.win && this.win.innerWidth) || 1280;
    const height = (this.win && this.win.innerHeight) || 720;
    const renderEngine = new RenderEngine(THREE, {
      canvas,
      handset: device.handset,
      width,
      height,
      boot: this.boot
    });

    device.profileGpu(renderEngine.renderer);
    const pace = device.createPaceConfig(device.tier);

    const drs = new DynamicResolutionScaler(renderEngine.renderer, device.handset, this.win, this.doc);
    drs.fitBuffer(width, height);

    shaderPatcher.installThreeHooks(THREE, renderEngine.renderer);

    const prng = new PRNG(199303);

    this.context = new CityContext({
      THREE,
      boot: this.boot,
      crtGlass: this.crtGlass,
      device,
      shaderPatcher,
      renderEngine,
      drs,
      pace,
      prng
    });

    return this.context;
  }

  raise() {
    const THREE = this.win ? this.win.THREE : (typeof globalThis !== "undefined" ? globalThis.THREE : undefined);
    if (!THREE || !THREE.OrbitControls) {
      this.boot.fail();
      return;
    }
    const ctx = this.initCore(THREE);
    this.runtime = new CityRuntime(ctx);
    this.runtime.mount();
  }

  start() {
    this.boot.exposeWindowFallbacks();
    this.boot.applyInitialDom();
    this.boot.startWatchdog(25000);
    this.crtGlass.watch();

    const raf = (this.win && this.win.requestAnimationFrame)
      ? this.win.requestAnimationFrame.bind(this.win)
      : (fn) => setTimeout(fn, 16);

    raf(() => {
      const THREE = this.win && this.win.THREE;
      if (!THREE || !THREE.OrbitControls) {
        this.boot.fail();
        return;
      }
      this.boot.setStage("raise");
      raf(() => {
        try {
          this.raise();
        } catch (err) {
          console.error(err);
          this.boot.fail();
        }
      });
    });
  }
}
