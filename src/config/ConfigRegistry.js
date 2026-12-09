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

    // Normalized domain namespaces
    const normalizedTree = {};
    for (const [dotKey, cloned] of this._entries.entries()) {
      const normalized = dotKey === "world.site"
        ? ConfigRegistry.normalizeSite(cloned)
        : cloned;
      ConfigRegistry._assignDotPath(normalizedTree, dotKey, normalized);
    }

    this.world = ConfigRegistry.deepFreeze(normalizedTree.world || {});
    this.shops = ConfigRegistry.deepFreeze(normalizedTree.shops || {});
    this.entities = ConfigRegistry.deepFreeze(normalizedTree.entities || {});
    this.gameplay = ConfigRegistry.deepFreeze(normalizedTree.gameplay || {});
    this.audio = ConfigRegistry.deepFreeze(normalizedTree.audio || {});
    this.i18n = ConfigRegistry.deepFreeze(normalizedTree.i18n || {});

    this._validatePhase1();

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

  _validatePhase1() {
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

  getRunShopNames() {
    return this._runShopNames;
  }

  getOuterStreets() {
    return this._outerStreets;
  }
}
