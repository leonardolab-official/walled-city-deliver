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

    // Domain OOP subsystem registries populated in Phase 2 & Phase 3
    this.world = {
      textures: null,
      lighting: null,
      atmosphere: null,
      shops: null,
      tenements: null,
      traffic: null
    };
    this.entities = {
      rigs: null,
      crowd: null,
      alleyEvents: null
    };
    this.streaming = {
      batchPacker: null,
      culler: null,
      streams: null
    };
    this.audio = null;
    this.gameplay = null;
    this.ui = null;

    // Live cross-subsystem property & service bus backed by owning OOP instances
    this.bus = Object.create(null);
  }

  registerSubsystem(slot, instance) {
    this[slot] = instance;
    return instance;
  }

  registerWorld(name, instance) {
    this.world[name] = instance;
    return instance;
  }

  registerEntity(name, instance) {
    this.entities[name] = instance;
    return instance;
  }

  registerStreaming(name, instance) {
    this.streaming[name] = instance;
    return instance;
  }

  expose(descriptors) {
    Object.defineProperties(this.bus, descriptors);
    return this;
  }
}
