// Immutable runtime configuration registry holding validated JSON datasets and normalized domain views.

import { ColorUtils } from "./ColorUtils.js";

const REQUIRED_SITE_NUMBERS = [
  "siteW",
  "siteD",
  "floorH",
  "maxFloors",
  "roofH",
  "capY",
  "shear",
  "groundW",
  "groundD",
  "isoAirFov",
  "camFloor",
  "mapLodBias",
  "prngSeed"
];

const LOCALES = ["zh", "en", "ja"];

const NORMALIZERS = {
  "world.site": (raw) => ConfigRegistry.normalizeSite(raw),
  "world.zonesLots": (raw) => ConfigRegistry.normalizeZonesLots(raw),
  "world.landmarksProps": (raw) => ConfigRegistry.normalizeLandmarksProps(raw),
  "world.textures": (raw) => ConfigRegistry.normalizeTextures(raw),
  "world.atmosphere": (raw) => ConfigRegistry.normalizeAtmosphere(raw),
  "world.traffic": (raw) => ConfigRegistry.normalizeTraffic(raw),
  "shops.trades": (raw) => ConfigRegistry.normalizeTrades(raw),
  "shops.signageCopy": (raw) => ConfigRegistry.normalizeSignageCopy(raw),
  "entities.characters": (raw) => ConfigRegistry.normalizeCharacters(raw),
  "entities.props": (raw) => ConfigRegistry.normalizeProps(raw),
  "entities.crowdEvents": (raw) => ConfigRegistry.normalizeCrowdEvents(raw),
  "gameplay.delivery": (raw) => ConfigRegistry.normalizeDelivery(raw),
  "gameplay.cameraViews": (raw) => ConfigRegistry.normalizeCameraViews(raw),
  "audio.audio": (raw) => ConfigRegistry.normalizeAudio(raw)
};

export class ConfigRegistry {
  constructor({ manifest, entries }) {
    if (!entries || typeof entries !== "object") {
      throw new TypeError("ConfigRegistry requires loaded JSON entries");
    }

    this.manifest = ConfigRegistry.deepFreeze(structuredClone(manifest || { version: 1, files: {} }));
    this._entries = new Map();

    const rawTree = {};
    for (const [dotKey, payload] of Object.entries(entries)) {
      const cloned = ConfigRegistry.deepFreeze(structuredClone(payload));
      this._entries.set(dotKey, cloned);
      ConfigRegistry._assignDotPath(rawTree, dotKey, cloned);
    }
    this.raw = ConfigRegistry.deepFreeze(rawTree);

    const normalizedTree = {};
    for (const [dotKey, cloned] of this._entries.entries()) {
      const normalizer = NORMALIZERS[dotKey];
      const normalized = normalizer ? normalizer(cloned) : cloned;
      ConfigRegistry._assignDotPath(normalizedTree, dotKey, normalized);
    }

    this.world = ConfigRegistry.deepFreeze(normalizedTree.world || {});
    this.shops = ConfigRegistry.deepFreeze(normalizedTree.shops || {});
    this.entities = ConfigRegistry.deepFreeze(normalizedTree.entities || {});
    this.gameplay = ConfigRegistry.deepFreeze(normalizedTree.gameplay || {});
    this.audio = ConfigRegistry.deepFreeze(normalizedTree.audio || {});
    this.i18n = ConfigRegistry.deepFreeze(normalizedTree.i18n || {});

    this._validateCore();

    this._bootStrings = ConfigRegistry.deepFreeze({
      zh: this.i18n.zh.boot,
      en: this.i18n.en.boot,
      ja: this.i18n.ja.boot
    });
    this._uiI18n = ConfigRegistry.deepFreeze({
      zh: this.i18n.zh.ui,
      en: this.i18n.en.ui,
      ja: this.i18n.ja.ui
    });
    this._whenLabels = ConfigRegistry.deepFreeze({
      zh: this.i18n.zh.when,
      en: this.i18n.en.when,
      ja: this.i18n.ja.when
    });
    this._runCopy = ConfigRegistry.deepFreeze({
      zh: this.i18n.zh.run,
      en: this.i18n.en.run,
      ja: this.i18n.ja.run
    });
    this._runExtraCopy = ConfigRegistry.deepFreeze({
      zh: this.i18n.zh.runExtra || {},
      en: this.i18n.en.runExtra || {},
      ja: this.i18n.ja.runExtra || {}
    });
    this._outerStreets = ConfigRegistry.deepFreeze({
      zh: this.i18n.zh.outerStreets || {},
      en: this.i18n.en.outerStreets || {},
      ja: this.i18n.ja.outerStreets || {}
    });

    const shopNames = {};
    for (const code of LOCALES) {
      const map = this.i18n[code].runShopNames || {};
      for (const [kind, label] of Object.entries(map)) {
        if (typeof label === "string" && label) {
          if (!shopNames[kind]) shopNames[kind] = {};
          shopNames[kind][code] = label;
        }
      }
    }
    this._runShopNames = ConfigRegistry.deepFreeze(shopNames);

    Object.freeze(this);
  }

  static deepFreeze(value) {
    if (!value || typeof value !== "object" || Object.isFrozen(value)) {
      return value;
    }
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      ConfigRegistry.deepFreeze(value[key]);
    }
    return value;
  }

  static _assignDotPath(target, dotKey, value) {
    const parts = dotKey.split(".");
    let cur = target;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
  }

  static normalizeSite(rawSite) {
    if (!rawSite || typeof rawSite !== "object") {
      throw new TypeError("world.site configuration must be an object");
    }
    for (const field of REQUIRED_SITE_NUMBERS) {
      if (typeof rawSite[field] !== "number" || !Number.isFinite(rawSite[field])) {
        throw new TypeError(`world.site.${field} must be a finite number`);
      }
    }
    if (rawSite.siteW <= 0 || rawSite.siteD <= 0 || rawSite.floorH <= 0) {
      throw new RangeError("world.site dimensions (siteW, siteD, floorH) must be positive");
    }
    const palette = ColorUtils.mapHexObject(rawSite.palette);
    if (!rawSite.uses || typeof rawSite.uses !== "object") {
      throw new TypeError("world.site.uses must be an object");
    }
    const uses = {};
    for (const [key, entry] of Object.entries(rawSite.uses)) {
      if (!entry || typeof entry !== "object" || typeof entry.name !== "string") {
        throw new TypeError(`world.site.uses.${key} must contain { color, name }`);
      }
      uses[key] = Object.freeze({
        color: ColorUtils.toHexInt(entry.color),
        name: entry.name
      });
    }
    return ConfigRegistry.deepFreeze({
      ...rawSite,
      shearK: rawSite.shear / rawSite.siteD,
      palette,
      uses
    });
  }

  static normalizeZonesLots(raw) {
    if (!raw || typeof raw !== "object") {
      throw new TypeError("world.zonesLots configuration must be an object");
    }
    for (const arrKey of ["cityEdge", "footLots", "footStreets", "mains", "schoolLaneExtension"]) {
      if (!Array.isArray(raw[arrKey]) || raw[arrKey].length === 0) {
        throw new TypeError(`world.zonesLots.${arrKey} must be a non-empty array`);
      }
    }
    if (!raw.zones || typeof raw.zones !== "object" || !raw.temple || !raw.court) {
      throw new TypeError("world.zonesLots requires zones, temple, and court objects");
    }
    return ConfigRegistry.deepFreeze(structuredClone(raw));
  }

  static normalizeLandmarksProps(raw) {
    if (!raw || typeof raw !== "object") {
      throw new TypeError("world.landmarksProps configuration must be an object");
    }
    const materials = ColorUtils.mapHexObject(raw.materials);
    const alleyLamps = raw.alleyLamps.map((it) => ({
      ...it,
      color: ColorUtils.toHexInt(it.color)
    }));
    const carriageLamps = {
      ...raw.carriageLamps,
      metalColor: ColorUtils.toHexInt(raw.carriageLamps.metalColor),
      housingColor: ColorUtils.toHexInt(raw.carriageLamps.housingColor),
      haloColor: ColorUtils.toHexInt(raw.carriageLamps.haloColor),
      lightColor: ColorUtils.toHexInt(raw.carriageLamps.lightColor)
    };
    const alleyLaundryLines = raw.alleyLaundryLines.map((it) => ({
      ...it,
      color: ColorUtils.toHexInt(it.color)
    }));
    const perimeterClothColors = raw.perimeterClothColors.map((c) => ColorUtils.toHexInt(c));
    const skybridges = {
      ...raw.skybridges,
      color: ColorUtils.toHexInt(raw.skybridges.color)
    };
    const northKerbFixtures = {
      ...raw.northKerbFixtures,
      standpipeColor: ColorUtils.toHexInt(raw.northKerbFixtures.standpipeColor),
      brassColor: ColorUtils.toHexInt(raw.northKerbFixtures.brassColor),
      hydrantRedColor: ColorUtils.toHexInt(raw.northKerbFixtures.hydrantRedColor),
      hydrantIronColor: ColorUtils.toHexInt(raw.northKerbFixtures.hydrantIronColor)
    };
    const southEntryThreshold = {
      ...raw.southEntryThreshold,
      stoneColor: ColorUtils.toHexInt(raw.southEntryThreshold.stoneColor)
    };
    const greatWell = {
      ...raw.greatWell,
      altStoneColor: ColorUtils.toHexInt(raw.greatWell.altStoneColor)
    };
    const tinHauTemple = {
      ...raw.tinHauTemple,
      wallColor: ColorUtils.toHexInt(raw.tinHauTemple.wallColor),
      plaqueBg: ColorUtils.toCssHex(raw.tinHauTemple.plaqueBg),
      plaqueInk: ColorUtils.toCssHex(raw.tinHauTemple.plaqueInk),
      tabletBg: ColorUtils.toCssHex(raw.tinHauTemple.tabletBg),
      tabletInk: ColorUtils.toCssHex(raw.tinHauTemple.tabletInk)
    };
    const shrine = {
      ...raw.shrine,
      tabletBg: ColorUtils.toCssHex(raw.shrine.tabletBg),
      tabletInk: ColorUtils.toCssHex(raw.shrine.tabletInk)
    };
    const compound = {
      ...raw.compound,
      yiHokBuilding: {
        ...raw.compound.yiHokBuilding,
        noticeBg: ColorUtils.toCssHex(raw.compound.yiHokBuilding.noticeBg),
        noticeInk: ColorUtils.toCssHex(raw.compound.yiHokBuilding.noticeInk)
      },
      yamenGate: {
        ...raw.compound.yamenGate,
        lintelBg: ColorUtils.toCssHex(raw.compound.yamenGate.lintelBg),
        lintelInk: ColorUtils.toCssHex(raw.compound.yamenGate.lintelInk)
      }
    };
    const flyers = {
      barColors: raw.flyers.barColors.map((c) => ColorUtils.toCssHex(c)),
      sheets: raw.flyers.sheets.map((s) => ({
        ...s,
        bg: ColorUtils.toCssHex(s.bg),
        ink: ColorUtils.toCssHex(s.ink)
      }))
    };
    const outerBlades = {
      words: structuredClone(raw.outerBlades.words),
      palettes: raw.outerBlades.palettes.map((p) => ({
        bg: ColorUtils.toCssHex(p.bg),
        ink: ColorUtils.toCssHex(p.ink),
        glow: p.glow
      }))
    };
    const windowGrillePaints = raw.windowGrillePaints.map((c) => ColorUtils.toUnitRgb(c));

    return ConfigRegistry.deepFreeze({
      ...raw,
      materials,
      compound,
      greatWell,
      tinHauTemple,
      shrine,
      southEntryThreshold,
      skybridges,
      northKerbFixtures,
      alleyLamps,
      carriageLamps,
      alleyLaundryLines,
      perimeterClothColors,
      flyers,
      outerBlades,
      windowGrillePaints
    });
  }

  static normalizeTextures(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.facadeTints) || !raw.facadeTints.length) {
      throw new TypeError("world.textures requires non-empty facadeTints array");
    }
    const facadeRgbTuples = raw.facadeTints.map((c) => ColorUtils.toRgbTuple(c));
    const wornFloor = {
      ...raw.wornFloor,
      bases: {
        alley: ColorUtils.toRgbTuple(raw.wornFloor.bases.alley),
        default: ColorUtils.toRgbTuple(raw.wornFloor.bases.default)
      }
    };
    const wearMaps = {};
    for (const [k, v] of Object.entries(raw.wearMaps)) {
      const copy = { ...v, base: ColorUtils.toCssHex(v.base) };
      if (copy.nodeDark) copy.nodeDark = ColorUtils.toCssHex(copy.nodeDark);
      if (copy.nodeLight) copy.nodeLight = ColorUtils.toCssHex(copy.nodeLight);
      wearMaps[k] = copy;
    }
    const roofKit = {
      ...raw.roofKit,
      bases: ColorUtils.mapCssObject(raw.roofKit.bases)
    };
    return ConfigRegistry.deepFreeze({
      ...raw,
      facadeRgbTuples,
      wornFloor,
      wearMaps,
      roofKit
    });
  }

  static normalizeAtmosphere(raw) {
    if (!raw || typeof raw !== "object" || !raw.wx || !raw.airliner) {
      throw new TypeError("world.atmosphere requires wx and airliner sections");
    }
    const colKeys = raw.wxColorKeys;
    const wx = {};
    for (const [wxName, phases] of Object.entries(raw.wx)) {
      wx[wxName] = {};
      for (const [phaseName, spec] of Object.entries(phases)) {
        const entry = { ...spec };
        for (const ck of colKeys) {
          entry[ck] = ColorUtils.toHexInt(entry[ck]);
        }
        wx[wxName][phaseName] = entry;
      }
    }
    const smokeVents = {
      ...raw.smokeVents,
      oddColor: ColorUtils.toHexInt(raw.smokeVents.oddColor),
      evenColor: ColorUtils.toHexInt(raw.smokeVents.evenColor),
      evenTickColor: raw.smokeVents.evenTickColor != null ? ColorUtils.toHexInt(raw.smokeVents.evenTickColor) : ColorUtils.toHexInt(raw.smokeVents.evenColor),
      rainColor: raw.smokeVents.rainColor != null ? ColorUtils.toHexInt(raw.smokeVents.rainColor) : 0x8e989e,
      warmColor: raw.smokeVents.warmColor != null ? ColorUtils.toHexInt(raw.smokeVents.warmColor) : 0xc8a888
    };
    const rain = {
      ...raw.rain,
      streakColor: ColorUtils.toHexInt(raw.rain.streakColor),
      splashColor: ColorUtils.toHexInt(raw.rain.splashColor),
      defaultLampColor: ColorUtils.toHexInt(raw.rain.defaultLampColor),
      dripColor: ColorUtils.toHexInt(raw.rain.dripColor)
    };
    const airliner = {
      ...raw.airliner,
      materials: ColorUtils.mapHexObject(raw.airliner.materials),
      livery: ColorUtils.mapUnitRgbObject(raw.airliner.livery)
    };
    return ConfigRegistry.deepFreeze({
      ...raw,
      wx,
      smokeVents,
      rain,
      airliner
    });
  }

  static normalizeTraffic(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.plates) || !Array.isArray(raw.lanes)) {
      throw new TypeError("world.traffic requires plates and lanes arrays");
    }
    const paints = ColorUtils.mapHexObject(raw.paints);
    const carriageway = {
      ...raw.carriageway,
      asphaltBase: ColorUtils.toRgbTuple(raw.carriageway.asphaltBase),
      kerbBase: ColorUtils.toRgbTuple(raw.carriageway.kerbBase),
      kerbTint: ColorUtils.toHexInt(raw.carriageway.kerbTint),
      walkwayBase: ColorUtils.toRgbTuple(raw.carriageway.walkwayBase),
      walkwayTint: ColorUtils.toHexInt(raw.carriageway.walkwayTint),
      lanePaint: ColorUtils.toHexInt(raw.carriageway.lanePaint)
    };
    const vehicles = {
      ...raw.vehicles,
      bike: {
        ...raw.vehicles.bike,
        bagBands: raw.vehicles.bike.bagBands.map((c) => ColorUtils.toCssHex(c))
      }
    };
    return ConfigRegistry.deepFreeze({
      ...raw,
      carriageway,
      paints,
      vehicles
    });
  }

  static normalizeTrades(raw) {
    if (!raw || typeof raw !== "object" || !raw.kinds || !raw.hours || !raw.mix) {
      throw new TypeError("shops.trades requires kinds, hours, and mix sections");
    }
    const finishColors = ColorUtils.mapHexObject(raw.finishColors);
    const awnings = {
      zincBase: ColorUtils.toCssHex(raw.awnings.zincBase),
      canvasStripes: raw.awnings.canvasStripes.map((pair) => pair.map((c) => ColorUtils.toCssHex(c))),
      barberPole: raw.awnings.barberPole.map((c) => ColorUtils.toCssHex(c))
    };
    const kinds = {};
    for (const [kind, spec] of Object.entries(raw.kinds)) {
      const entry = { ...spec };
      if (entry.blade != null) entry.blade = ColorUtils.toCssHex(entry.blade);
      if (entry.ink != null) entry.ink = ColorUtils.toCssHex(entry.ink);
      if (entry.fascia != null) entry.fascia = ColorUtils.toCssHex(entry.fascia);
      if (entry.inkF != null) entry.inkF = ColorUtils.toCssHex(entry.inkF);
      if (entry.tube != null) entry.tube = ColorUtils.toHexInt(entry.tube);
      kinds[kind] = entry;
    }
    return ConfigRegistry.deepFreeze({
      ...raw,
      finishColors,
      awnings,
      kinds
    });
  }

  static normalizeSignageCopy(raw) {
    if (!raw || typeof raw !== "object" || !raw.shopCopy || !raw.stairStrips) {
      throw new TypeError("shops.signageCopy requires shopCopy and stairStrips sections");
    }
    const stairStrips = {
      ...raw.stairStrips,
      bg: ColorUtils.toCssHex(raw.stairStrips.bg),
      ink: ColorUtils.toCssHex(raw.stairStrips.ink)
    };
    return ConfigRegistry.deepFreeze({
      ...raw,
      stairStrips
    });
  }

  static normalizeVoxelBlock(block) {
    if (!Array.isArray(block) || block.length < 7) {
      throw new TypeError("Voxel block must be an array of at least 7 elements [x, y, z, w, h, d, color, ...]");
    }
    const out = block.slice();
    out[6] = ColorUtils.toHexInt(out[6]);
    if (out.length > 7 && out[7] != null && out[7] !== 0) {
      out[7] = ColorUtils.toHexInt(out[7]);
    }
    return out;
  }

  static normalizeCharacters(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.characterSpecs) || !raw.studio || !raw.skeleton) {
      throw new TypeError("entities.characters requires skeleton, characterSpecs, and studio sections");
    }
    const legacyMaterials = {
      ...raw.legacyMaterials,
      colors: ColorUtils.mapHexObject(raw.legacyMaterials.colors),
      bags: raw.legacyMaterials.bags.map((c) => ColorUtils.toHexInt(c)),
      rwbBagStripes: raw.legacyMaterials.rwbBagStripes.map((c) => ColorUtils.toCssHex(c)),
      stripePrint: ColorUtils.mapCssObject(raw.legacyMaterials.stripePrint),
      checkPrint: ColorUtils.mapCssObject(raw.legacyMaterials.checkPrint),
      hair: ColorUtils.mapHexObject(raw.legacyMaterials.hair),
      skins: raw.legacyMaterials.skins.map((c) => ColorUtils.toHexInt(c))
    };

    const sad = raw.studioAvatarDetails;
    const studioAvatarDetails = {
      ...sad,
      towelColor: ColorUtils.toHexInt(sad.towelColor),
      toolBeltColors: ColorUtils.mapHexObject(sad.toolBeltColors),
      mouthColor: ColorUtils.toHexInt(sad.mouthColor),
      sweatDrop: ColorUtils.mapHexObject(sad.sweatDrop),
      tattooColor: ColorUtils.toHexInt(sad.tattooColor),
      goldWatchColor: ColorUtils.toHexInt(sad.goldWatchColor),
      jadeBangleColor: ColorUtils.toHexInt(sad.jadeBangleColor),
      hairAccessoryColors: ColorUtils.mapHexObject(sad.hairAccessoryColors),
      glassesColors: ColorUtils.mapHexObject(sad.glassesColors),
      beardColors: ColorUtils.mapHexObject(sad.beardColors),
      cigaretteColors: ColorUtils.mapHexObject(sad.cigaretteColors)
    };

    const characterSpecs = raw.characterSpecs.map((s) => ({
      ...s,
      skinColor: ColorUtils.toCssHex(s.skinColor),
      hairColor: ColorUtils.toCssHex(s.hairColor),
      shirtColor: ColorUtils.toCssHex(s.shirtColor),
      underShirtColor: ColorUtils.toCssHex(s.underShirtColor),
      pantsColor: ColorUtils.toCssHex(s.pantsColor),
      shoeColor: ColorUtils.toCssHex(s.shoeColor),
      build: { ...s.build }
    }));

    const studioColorKeys = ["pants", "shoes", "coat", "apronColor", "straps", "cloth"];
    const studio = {};
    for (const [key, entry] of Object.entries(raw.studio)) {
      const copy = { ...entry };
      if (typeof copy.top === "string" && copy.top.startsWith("#")) {
        copy.top = ColorUtils.toHexInt(copy.top);
      }
      for (const ck of studioColorKeys) {
        if (copy[ck] != null) {
          copy[ck] = ColorUtils.toHexInt(copy[ck]);
        }
      }
      studio[key] = copy;
    }

    return ConfigRegistry.deepFreeze({
      ...raw,
      legacyMaterials,
      studioAvatarDetails,
      characterSpecs,
      studio
    });
  }

  static normalizeProps(raw) {
    if (!raw || typeof raw !== "object" || !raw.handProps || !raw.cargoCatalog || !raw.cargoProps) {
      throw new TypeError("entities.props requires handProps, cargoCatalog, and cargoProps sections");
    }
    const handProps = {};
    for (const [propKey, blocks] of Object.entries(raw.handProps)) {
      handProps[propKey] = blocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b));
    }
    const redStool = {
      ...raw.redStool,
      blocks: raw.redStool.blocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b))
    };
    const umbrella = {
      ...raw.umbrella,
      palette: raw.umbrella.palette.map((c) => ColorUtils.toHexInt(c)),
      shaftBlocks: raw.umbrella.shaftBlocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b)),
      rimBlocks: raw.umbrella.rimBlocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b)),
      ribBlocks: raw.umbrella.ribBlocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b)),
      drip: {
        ...raw.umbrella.drip,
        color: ColorUtils.toHexInt(raw.umbrella.drip.color),
        emissive: ColorUtils.toHexInt(raw.umbrella.drip.emissive)
      }
    };
    const cargoProps = {};
    for (const [cargoKey, spec] of Object.entries(raw.cargoProps)) {
      cargoProps[cargoKey] = {
        ...spec,
        blocks: spec.blocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b))
      };
    }
    const gb = raw.goodsBicycle;
    const goodsBicycle = {
      ...gb,
      frameBlocks: gb.frameBlocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b)),
      wheel: {
        ...gb.wheel,
        tireColor: ColorUtils.toHexInt(gb.wheel.tireColor),
        rimColor: ColorUtils.toHexInt(gb.wheel.rimColor),
        hubBlocks: gb.wheel.hubBlocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b))
      },
      crank: {
        ...gb.crank,
        blocks: gb.crank.blocks.map((b) => ConfigRegistry.normalizeVoxelBlock(b))
      }
    };

    return ConfigRegistry.deepFreeze({
      ...raw,
      handProps,
      redStool,
      umbrella,
      cargoProps,
      goodsBicycle
    });
  }

  static normalizeCrowdEvents(raw) {
    if (!raw || typeof raw !== "object" || !raw.crowd || !raw.events) {
      throw new TypeError("entities.crowdEvents requires crowd and events sections");
    }
    return ConfigRegistry.deepFreeze(structuredClone(raw));
  }

  static normalizeDelivery(raw) {
    if (!raw || typeof raw !== "object" || !raw.runItem || !raw.runKindItem || !raw.fareBase || !raw.runTiers || !raw.collision || !raw.nav || !raw.parcelProps) {
      throw new TypeError("gameplay.delivery requires runItem, runKindItem, fareBase, runTiers, parcelProps, collision, and nav sections");
    }
    const colors = ColorUtils.mapHexObject(raw.colors);
    const bucket = {
      ...raw.parcelProps.bucket,
      handleColor: ColorUtils.toHexInt(raw.parcelProps.bucket.handleColor),
      waterLeftColor: ColorUtils.toHexInt(raw.parcelProps.bucket.waterLeftColor),
      waterRightColor: ColorUtils.toHexInt(raw.parcelProps.bucket.waterRightColor)
    };
    const items = {};
    for (const [key, spec] of Object.entries(raw.parcelProps.items)) {
      const entry = {
        ...spec,
        parts: (spec.parts || []).map((p) => ({
          ...p,
          color: ColorUtils.toHexInt(p.color)
        }))
      };
      if (spec.coilRing) {
        entry.coilRing = {
          ...spec.coilRing,
          color: ColorUtils.toHexInt(spec.coilRing.color)
        };
      }
      items[key] = entry;
    }
    const collision = {
      ...raw.collision,
      roofBridgePalette: ColorUtils.mapHexObject(raw.collision.roofBridgePalette)
    };
    const minimap = raw.minimap
      ? {
          ...raw.minimap,
          palette: ColorUtils.mapCssObject(raw.minimap.palette)
        }
      : null;
    return ConfigRegistry.deepFreeze({
      ...raw,
      colors,
      parcelProps: {
        bucket,
        items
      },
      collision,
      ...(minimap ? { minimap } : {})
    });
  }

  static normalizeCameraViews(raw) {
    if (!raw || typeof raw !== "object" || !raw.viewBounds || !raw.entryPose || !raw.views || !raw.chapter || !raw.zoneViews) {
      throw new TypeError("gameplay.cameraViews requires viewBounds, entryPose, views, chapter, and zoneViews sections");
    }
    const yawAliases = {
      north: 0,
      east: Math.PI / 2,
      south: Math.PI,
      west: -Math.PI / 2
    };
    const zoneViews = {};
    for (const [key, spec] of Object.entries(raw.zoneViews)) {
      let yaw = spec.yaw;
      if (typeof yaw === "string" && yaw !== "along") {
        if (!(yaw in yawAliases)) {
          throw new RangeError(`Unknown cardinal yaw "${yaw}" in gameplay.cameraViews.zoneViews.${key}`);
        }
        yaw = yawAliases[yaw];
      }
      zoneViews[key] = {
        ...spec,
        yaw
      };
    }
    return ConfigRegistry.deepFreeze({
      ...raw,
      zoneViews
    });
  }

  static normalizeAudio(raw) {
    if (!raw || typeof raw !== "object" || !raw.storageKeys || !raw.bgm || !raw.dspGraph || !raw.ambientIntervals || !raw.sfxPatches) {
      throw new TypeError("audio.audio requires storageKeys, bgm, dspGraph, ambientIntervals, and sfxPatches sections");
    }
    if (!Array.isArray(raw.bgm.chords) || raw.bgm.chords.length !== 8 || !Array.isArray(raw.bgm.bass) || raw.bgm.bass.length !== 8 || !Array.isArray(raw.bgm.melody) || raw.bgm.melody.length !== 64) {
      throw new RangeError("audio.audio.bgm requires 8 chords, 8 bass roots, and 64 melody steps");
    }
    return ConfigRegistry.deepFreeze({
      ...raw,
      lightningFlashColor: ColorUtils.toHexInt(raw.lightningFlashColor)
    });
  }

  _validateCore() {
    if (!this.world.site) {
      throw new Error('Missing required config namespace "world.site"');
    }
    for (const code of LOCALES) {
      const pack = this.i18n[code];
      if (!pack || typeof pack !== "object") {
        throw new Error(`Missing required locale config "i18n.${code}"`);
      }
      for (const section of ["boot", "ui", "when", "run"]) {
        if (!pack[section] || typeof pack[section] !== "object") {
          throw new Error(`Locale config "i18n.${code}" is missing object section "${section}"`);
        }
      }
    }
    if (this.manifest && this.manifest.files) {
      for (const dotKey of Object.keys(this.manifest.files)) {
        if (!this._entries.has(dotKey)) {
          throw new Error(`Manifest namespace "${dotKey}" was not loaded`);
        }
      }
    }

    // Cross-locale key parity across zh, en, and ja
    const sameKeys = (a, b, label) => {
      const ka = Object.keys(a || {}).sort();
      const kb = Object.keys(b || {}).sort();
      if (ka.length !== kb.length) {
        throw new Error(`Cross-locale key mismatch in ${label} (${ka.length} vs ${kb.length})`);
      }
      for (let i = 0; i < ka.length; i++) {
        if (ka[i] !== kb[i]) {
          throw new Error(`Cross-locale key mismatch in ${label}: "${ka[i]}" vs "${kb[i]}"`);
        }
      }
    };
    const zh = this.i18n.zh;
    for (const code of ["en", "ja"]) {
      const pack = this.i18n[code];
      for (const section of ["boot", "ui", "when", "run"]) {
        sameKeys(zh[section], pack[section], `i18n.${code}.${section}`);
      }
      for (const sub of ["places", "labels", "chapters", "notes"]) {
        if (zh.ui[sub] || pack.ui[sub]) {
          sameKeys(zh.ui[sub], pack.ui[sub], `i18n.${code}.ui.${sub}`);
        }
      }
      if (zh.outerStreets || pack.outerStreets) {
        sameKeys(zh.outerStreets, pack.outerStreets, `i18n.${code}.outerStreets`);
      }
      if (zh.runExtra || pack.runExtra) {
        sameKeys(zh.runExtra, pack.runExtra, `i18n.${code}.runExtra`);
      }
    }
    if (this.i18n.en.runShopNames || this.i18n.ja.runShopNames) {
      sameKeys(this.i18n.en.runShopNames, this.i18n.ja.runShopNames, "i18n.en/ja.runShopNames");
    }

    // Cross-file referential integrity across loaded domain namespaces
    const siteUses = this.world.site.uses || {};
    if (this.world.zonesLots && this.world.zonesLots.zones) {
      for (const [zoneKey, z] of Object.entries(this.world.zonesLots.zones)) {
        if (z.ground && !(z.ground in siteUses)) {
          throw new Error(`world.zonesLots.zones.${zoneKey}.ground references unknown site use "${z.ground}"`);
        }
        if (Array.isArray(z.bias)) {
          for (const useKey of z.bias) {
            if (!(useKey in siteUses)) {
              throw new Error(`world.zonesLots.zones.${zoneKey}.bias references unknown site use "${useKey}"`);
            }
          }
        }
      }
    }

    const tradeKinds = this.shops.trades && this.shops.trades.kinds;
    if (tradeKinds) {
      for (const [tradeKey, spec] of Object.entries(tradeKinds)) {
        if (spec.use && !(spec.use in siteUses)) {
          throw new Error(`shops.trades.kinds.${tradeKey}.use references unknown site use "${spec.use}"`);
        }
      }
      for (const code of ["en", "ja"]) {
        const names = this.i18n[code].runShopNames || {};
        for (const tradeKey of Object.keys(names)) {
          if (!(tradeKey in tradeKinds)) {
            throw new Error(`i18n.${code}.runShopNames references unknown shop trade "${tradeKey}"`);
          }
        }
      }
    }

    const deliv = this.gameplay.delivery;
    if (deliv) {
      for (const tier of Object.keys(deliv.runTiers || {})) {
        if (!(tier in deliv.fareBase)) {
          throw new Error(`gameplay.delivery.runTiers.${tier} missing matching fareBase entry`);
        }
        if (!(tier in deliv.colors)) {
          throw new Error(`gameplay.delivery.runTiers.${tier} missing matching colors entry`);
        }
      }
      for (const [tradeKey, items] of Object.entries(deliv.runKindItem || {})) {
        if (tradeKinds && !(tradeKey in tradeKinds)) {
          throw new Error(`gameplay.delivery.runKindItem.${tradeKey} references unknown shop trade "${tradeKey}"`);
        }
        if (!Array.isArray(items) || items.length === 0) {
          throw new Error(`gameplay.delivery.runKindItem.${tradeKey} must list at least one item`);
        }
        for (const itemKey of items) {
          if (!(itemKey in deliv.runItem)) {
            throw new Error(`gameplay.delivery.runKindItem.${tradeKey} references unknown delivery item "${itemKey}"`);
          }
        }
      }
    }

    const chars = this.entities.characters;
    const props = this.entities.props;
    const ce = this.entities.crowdEvents;
    if (chars && props && chars.studio && props.handProps) {
      const bodyRecipes = chars.voxelBodyRecipes || {};
      for (const [studioKey, spec] of Object.entries(chars.studio)) {
        if (spec.prop && !(spec.prop in props.handProps) && !(spec.prop in bodyRecipes)) {
          throw new Error(`entities.characters.studio.${studioKey}.prop references unknown prop "${spec.prop}"`);
        }
      }
    }
    if (ce && chars && chars.studio) {
      const studio = chars.studio;
      const assertStudio = (key, trail) => {
        if (!key || !(key in studio)) {
          throw new Error(`entities.crowdEvents.${trail} references unknown studio character "${key}"`);
        }
      };
      for (const [tradeKey, studioKey] of Object.entries(ce.crowd.keeperLook || {})) {
        if (tradeKinds && !(tradeKey in tradeKinds)) {
          throw new Error(`entities.crowdEvents.crowd.keeperLook.${tradeKey} references unknown shop trade "${tradeKey}"`);
        }
        assertStudio(studioKey, `crowd.keeperLook.${tradeKey}`);
      }
      for (const [tradeKey, list] of Object.entries(ce.crowd.keeperAlt || {})) {
        if (tradeKinds && !(tradeKey in tradeKinds)) {
          throw new Error(`entities.crowdEvents.crowd.keeperAlt.${tradeKey} references unknown shop trade "${tradeKey}"`);
        }
        for (const studioKey of list) {
          assertStudio(studioKey, `crowd.keeperAlt.${tradeKey}`);
        }
      }
      if (ce.crowd.keeperDefaultKey) assertStudio(ce.crowd.keeperDefaultKey, "crowd.keeperDefaultKey");
      for (const k of (ce.crowd.cycleRiderKeys || [])) assertStudio(k, "crowd.cycleRiderKeys");
      for (const k of (ce.crowd.lateNightDrunkKeys || [])) assertStudio(k, "crowd.lateNightDrunkKeys");
      if (ce.events && ce.events.heat && ce.events.heat.cast) {
        for (const parity of ["even", "odd"]) {
          const cast = ce.events.heat.cast[parity] || {};
          for (const [role, k] of Object.entries(cast)) {
            assertStudio(k, `events.heat.cast.${parity}.${role}`);
          }
        }
      }
      if (ce.events && ce.events.gang) {
        for (const k of (ce.events.gang.wearKeys || [])) assertStudio(k, "events.gang.wearKeys");
      }
      if (ce.events && ce.events.sleepers) {
        if (ce.events.sleepers.evenKey) assertStudio(ce.events.sleepers.evenKey, "events.sleepers.evenKey");
        if (ce.events.sleepers.oddKey) assertStudio(ce.events.sleepers.oddKey, "events.sleepers.oddKey");
      }
    }
  }

  hasNamespace(dotKey) {
    return this._entries.has(dotKey);
  }

  getNamespace(dotKey) {
    return this._entries.get(dotKey) || null;
  }

  getSiteConfig() {
    return this.world.site;
  }

  getBootStrings() {
    return this._bootStrings;
  }

  getUiI18n() {
    return this._uiI18n;
  }

  getWhenLabels() {
    return this._whenLabels;
  }

  getRunCopy() {
    return this._runCopy;
  }

  getRunExtraCopy() {
    return this._runExtraCopy;
  }

  getRunShopNames() {
    return this._runShopNames;
  }

  getOuterStreets() {
    return this._outerStreets;
  }
}
