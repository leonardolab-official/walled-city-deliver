// Hex color validation and normalization utilities for JSON config authoring ("#rrggbb" -> Three.js hex int, RGB byte tuple, unit RGB, or CSS hex).

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX3_RE = /^#[0-9a-fA-F]{3}$/;

export class ColorUtils {
  static isHexString(value) {
    return typeof value === "string" && HEX6_RE.test(value.trim());
  }

  static toCssHex(value) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (HEX6_RE.test(trimmed)) {
        return trimmed.toLowerCase();
      }
      if (HEX3_RE.test(trimmed)) {
        const r = trimmed[1];
        const g = trimmed[2];
        const b = trimmed[3];
        return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
      }
      throw new TypeError(`Invalid hex color string "${value}" (expected "#rrggbb")`);
    }
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffff) {
      return "#" + value.toString(16).padStart(6, "0").toLowerCase();
    }
    if (
      Array.isArray(value) &&
      value.length === 3 &&
      value.every((c) => typeof c === "number" && Number.isInteger(c) && c >= 0 && c <= 255)
    ) {
      const hex = ((value[0] << 16) | (value[1] << 8) | value[2]) >>> 0;
      return "#" + hex.toString(16).padStart(6, "0").toLowerCase();
    }
    throw new TypeError(`Unsupported color value: ${JSON.stringify(value)}`);
  }

  static toHexInt(value) {
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffff) {
      return value;
    }
    const css = ColorUtils.toCssHex(value);
    return Number.parseInt(css.slice(1), 16);
  }

  static toRgbTuple(value) {
    const n = ColorUtils.toHexInt(value);
    return Object.freeze([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  }

  static toUnitRgb(value) {
    const [r, g, b] = ColorUtils.toRgbTuple(value);
    return Object.freeze([r / 255, g / 255, b / 255]);
  }

  static mapHexObject(record) {
    if (!record || typeof record !== "object") {
      throw new TypeError("Expected color map object");
    }
    const out = {};
    for (const [key, val] of Object.entries(record)) {
      out[key] = ColorUtils.toHexInt(val);
    }
    return Object.freeze(out);
  }

  static mapCssObject(record) {
    if (!record || typeof record !== "object") {
      throw new TypeError("Expected CSS color map object");
    }
    const out = {};
    for (const [key, val] of Object.entries(record)) {
      out[key] = ColorUtils.toCssHex(val);
    }
    return Object.freeze(out);
  }

  static mapUnitRgbObject(record) {
    if (!record || typeof record !== "object") {
      throw new TypeError("Expected unit-RGB color map object");
    }
    const out = {};
    for (const [key, val] of Object.entries(record)) {
      out[key] = ColorUtils.toUnitRgb(val);
    }
    return Object.freeze(out);
  }
}
