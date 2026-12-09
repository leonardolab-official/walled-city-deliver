// Core Three.js WebGLRenderer, Scene, PerspectiveCamera, OrbitControls, and context-loss lifecycle.

import { ISO_AIR_FOV, CAM_FLOOR } from "../config/CityConstants.js";

export class RenderEngine {
  constructor(THREE, { canvas, handset = false, width = 1280, height = 720, boot = null } = {}) {
    this.THREE = THREE;
    this.handset = !!handset;
    this.boot = boot;
    this.contextLost = false;
    this.shadowWarm = 2;
    this.contextListeners = new Set();

    const glOpts = {
      canvas,
      antialias: false,
      powerPreference: "high-performance"
    };
    // The walls clip in the shader. A phone's tiled GPU still stores a stencil
    // plane it never writes, and that plane is bandwidth on every pixel.
    if (this.handset) glOpts.stencil = false;

    this.renderer = new THREE.WebGLRenderer(glOpts);
    if (this.handset) {
      this.renderer.autoClearStencil = false;
      if (this.renderer.domElement && this.renderer.domElement.style) {
        this.renderer.domElement.style.touchAction = "none";
      }
    }

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.handset ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.localClippingEnabled = true;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.84;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8b9094);
    this.scene.fog = new THREE.Fog(0x8b9094, 280, 900);

    const aspect = Math.max(1, width) / Math.max(1, height);
    this.camera = new THREE.PerspectiveCamera(ISO_AIR_FOV, aspect, 0.4, 8000);
    this.camera.position.set(336, 221, -159);
    // Roof tanks and aerials live on layer 2 so a roof puddle can draw them
    // without also drawing the rooms the mirrored eye is sitting inside.
    this.camera.layers.enable(2);

    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(119, 3, 58);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 1600;

    this._bindContextEvents();
  }

  _bindContextEvents() {
    const dom = this.renderer && this.renderer.domElement;
    if (!dom || typeof dom.addEventListener !== "function") return;

    dom.addEventListener("webglcontextlost", (ev) => {
      if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
      this.contextLost = true;
      for (const listener of this.contextListeners) {
        if (listener && typeof listener.onLost === "function") listener.onLost(ev);
      }
    }, false);

    dom.addEventListener("webglcontextrestored", (ev) => {
      let aborted = false;
      for (const listener of this.contextListeners) {
        if (listener && typeof listener.canRestore === "function" && !listener.canRestore()) {
          aborted = true;
        }
      }
      if (aborted) {
        if (this.boot) this.boot.fail("lost");
        return;
      }
      this.contextLost = false;
      if (this.renderer.shadowMap) this.renderer.shadowMap.needsUpdate = true;
      this.shadowWarm = Math.max(this.shadowWarm, 4);
      for (const listener of this.contextListeners) {
        if (listener && typeof listener.onRestored === "function") listener.onRestored(ev);
      }
    }, false);
  }

  addContextListener(listener) {
    this.contextListeners.add(listener);
    return () => this.contextListeners.delete(listener);
  }

  // Pavement tops out near 0.3. A pan can carry the eye under that slab.
  // The lens stays above it, and the point it looks at comes with it.
  holdCameraAboveFloor() {
    if (this.camera.position.y >= CAM_FLOOR) return;
    const lift = CAM_FLOOR - this.camera.position.y;
    this.camera.position.y = CAM_FLOOR;
    this.controls.target.y += lift;
  }

  dispose() {
    this.contextListeners.clear();
    if (this.controls && typeof this.controls.dispose === "function") {
      try { this.controls.dispose(); } catch (e) {}
    }
    if (this.renderer && typeof this.renderer.dispose === "function") {
      try { this.renderer.dispose(); } catch (e) {}
    }
  }
}
