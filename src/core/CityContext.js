// Central dependency-injection container linking Core Engine services and all 20 domain OOP subsystems.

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
    prng,
    config = null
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
    this.config = config;

    // Domain OOP subsystem registries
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
    this.gameplay = {
      collision: null,
      player: null,
      pathfinder: null,
      delivery: null
    };
    this.audio = null;
    this.ui = {
      i18n: null,
      minimap: null,
      hud: null
    };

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

  registerGameplay(name, instance) {
    this.gameplay[name] = instance;
    return instance;
  }

  registerUi(name, instance) {
    this.ui[name] = instance;
    return instance;
  }

  expose(descriptors) {
    Object.defineProperties(this.bus, descriptors);
    return this;
  }

  sealBusShape() {
    function FastBus() {}
    FastBus.prototype = this.bus;
    new FastBus();
    return this;
  }
}
