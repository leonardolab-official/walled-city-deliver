// Central dependency-injection container linking Core Engine services and domain OOP subsystems.

export class CityContext {
  constructor({
    THREE,
    boot,
    crtGlass,
    device,
    shaderPatcher,
    renderEngine,
    drs,
    pace,
    prng
  }) {
    this.THREE = THREE;
    this.boot = boot;
    this.crtGlass = crtGlass;
    this.device = device;
    this.shaderPatcher = shaderPatcher;
    this.renderEngine = renderEngine;
    this.drs = drs;
    this.pace = pace;
    this.prng = prng;

    // Domain OOP subsystem slots populated across Phases 2 & 3
    this.world = null;
    this.entities = null;
    this.streaming = null;
    this.audio = null;
    this.gameplay = null;
    this.ui = null;
  }

  registerSubsystem(slot, instance) {
    this[slot] = instance;
    return instance;
  }
}
