// Multilingual localization service (Cantonese zh-HK, English en, Japanese ja), DOM data-i18n binder, and landmark/place card text formatters.

import { FLOOR_H } from "../config/CityConstants.js";
export class LocalizationManager {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerUi("i18n", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const preferredLang = () => this.context.boot.preferredLang();
    const flushGlass = (mutations) => this.context.crtGlass.flush(mutations);
    const boot = this.context.boot;
    let I18N, lang;


function t(key) { return (I18N[lang] && I18N[lang][key]) || key; }

function placeName(id) { return (I18N[lang].places && I18N[lang].places[id]) || id; }

function chapterName(id) { return (I18N[lang].chapters && I18N[lang].chapters[id]) || id; }

function noteText(id) { return (I18N[lang].notes && I18N[lang].notes[id]) || ""; }

function paintAllLabels() {
  if (!__bus.labelSprites || !__bus.labelSprites.length) return;
  __bus.labelSprites.forEach(s => __bus.paintLabel(s, (I18N[lang].labels && I18N[lang].labels[s.userData.key]) || s.userData.key));
}

function shopCaption(shops) {
  if (!shops || !shops.length) return "";
  const seen = [];
  shops.forEach(k => { if (seen.indexOf(k) < 0 && k !== "stair") seen.push(k); });
  const lines = seen.slice(0, 2).map(k => (__bus.SHOP_COPY[k] && __bus.SHOP_COPY[k][lang]) || "");
  if (shops.indexOf("stair") >= 0 && __bus.SHOP_COPY.stair && __bus.SHOP_COPY.stair[lang]) lines.push(__bus.SHOP_COPY.stair[lang]);
  return lines.filter(Boolean).join(" ");
}

function showPick(u) {
  if (__bus.walkMode) return;
  __bus.viewGlide = null;
  __bus.activePick = u;
  __bus.activeZone = null;
  document.querySelectorAll("[data-zone]").forEach(b => b.classList.remove("on"));
  const key = __bus.streetNote[u.street] || (__bus.CHAPTER[u.zone] ? u.zone : null);
  const chapterId = key ? __bus.CHAPTER[key] : null;
  const shopLine = shopCaption(u.shops);
  __bus.setCardKicker(chapterId, u.street || "");
  document.getElementById("card-title").textContent = key ? placeName(key) : (u.name || u.street || "");
  const street = key ? noteText(key) : "";
  document.getElementById("card-body").textContent = shopLine ? (street ? street + " " + shopLine : shopLine) : street;
  const meta = document.getElementById("card-meta");
  if (u.zone === "temple") meta.textContent = t("templeMeta");
  else if (u.hall || u.zone === "yamen") meta.textContent = t("yamenMeta");
  else if ((u.hasRooms || u.rooms) && u.floors && u.w) meta.textContent = u.floors + " × " + FLOOR_H + " m · " + u.w.toFixed(1) + " × " + u.d.toFixed(1) + " m";
  else meta.textContent = "";
  document.getElementById("card").classList.add("open");
  __bus.fitCard();
}

function applyLang(next) {
  lang = next;
  boot.setLanguage(next);
  document.documentElement.lang = next === "zh" ? "zh-HK" : next;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (I18N[lang][key] != null) el.textContent = I18N[lang][key];
  });
  const bootTitle = document.getElementById("boot-title");
  const bootSub = document.getElementById("boot-sub");
  const bootStrings = (boot && boot.strings) || {};
  const placeTitle = (bootStrings[next === "ja" ? "ja" : "zh"] && bootStrings[next === "ja" ? "ja" : "zh"].title) || "城寨快遞";
  const subTitle = (bootStrings[next] && bootStrings[next].sub) || "Walled City Express";
  if (bootTitle) bootTitle.textContent = placeTitle;
  if (bootSub) bootSub.textContent = subTitle;
  document.title = placeTitle + " — " + subTitle;
  const roofGo = document.getElementById("roof-go");
  if (roofGo && typeof __bus.runText === "function") {
    const roofLabel = roofGo.classList.contains("leave") ? __bus.runText("ground") : __bus.runText("roof");
    if (roofLabel) roofGo.setAttribute("aria-label", roofLabel);
  }
  const settingsBtn = document.getElementById("toggle-settings");
  const keyBtn = document.getElementById("toggle-legend");
  const startBtn = document.getElementById("start");
  const settingsPanel = document.getElementById("settings-panel");
  if (settingsBtn && I18N[lang].tabSettings) settingsBtn.setAttribute("aria-label", I18N[lang].tabSettings);
  if (keyBtn && I18N[lang].keyBtn) keyBtn.setAttribute("aria-label", I18N[lang].keyBtn);
  if (startBtn) startBtn.setAttribute("aria-label", t("startBtn"));
  const mapEl = document.getElementById("minimap");
  if (mapEl) mapEl.setAttribute("aria-label", t("mapLabel"));
  if (settingsPanel && I18N[lang].tabSettings) settingsPanel.setAttribute("aria-label", I18N[lang].tabSettings);
  const legendPanel = document.getElementById("legend");
  if (legendPanel && I18N[lang].keyBtn) legendPanel.setAttribute("aria-label", I18N[lang].keyBtn);
  const closeCardBtn = document.getElementById("close-card");
  if (closeCardBtn && I18N[lang].closeBtn) closeCardBtn.setAttribute("aria-label", I18N[lang].closeBtn);
  const walkStickEl = document.getElementById("walk-stick");
  if (walkStickEl && I18N[lang].moveLabel) walkStickEl.setAttribute("aria-label", I18N[lang].moveLabel);
  document.querySelectorAll("[data-zone]").forEach(b => { b.textContent = placeName(b.dataset.zone); });
  ["zh", "en", "ja"].forEach(code => {
    const b = document.getElementById("lang-" + code);
    if (b) {
      const on = code === lang;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
  });
  __bus.uiText.cutOff = I18N[lang].cutOff || "";
  __bus.uiText.cutOn = I18N[lang].cutOn || "";
  paintAllLabels();
  const cardOpen = document.getElementById("card").classList.contains("open");
  if (__bus.activePick) showPick(__bus.activePick);
  else if (__bus.activeZone) __bus.showZone(__bus.activeZone, true);
  if (!cardOpen) __bus.closeCard();
  __bus.fitLegend();
  const section = document.getElementById("section");
  if (section) __bus.setSection(+section.value / 100);
  const hintEl = document.getElementById("hint");
  if (hintEl) hintEl.textContent = __bus.walkMode ? t("hintWalk") : t("hint");
  if (__bus.paintClock.ready) __bus.paintClock(true);
  __bus.focusViewButton();
  __bus.fitDockText();
  if (typeof __bus.runPaint === "function" && typeof __bus.run !== "undefined" && __bus.run && __bus.run.shops) __bus.runPaint();
  __bus.fitRunHub();
  if (typeof flushGlass === "function") flushGlass();
}

    this.context.expose({
      t: { get: () => t, enumerable: true, configurable: true },
      placeName: { get: () => placeName, enumerable: true, configurable: true },
      chapterName: { get: () => chapterName, enumerable: true, configurable: true },
      noteText: { get: () => noteText, enumerable: true, configurable: true },
      paintAllLabels: { get: () => paintAllLabels, enumerable: true, configurable: true },
      shopCaption: { get: () => shopCaption, enumerable: true, configurable: true },
      showPick: { get: () => showPick, enumerable: true, configurable: true },
      applyLang: { get: () => applyLang, enumerable: true, configurable: true },
      I18N: { get: () => I18N, set: (v) => { I18N = v; }, enumerable: true, configurable: true },
      lang: { get: () => lang, set: (v) => { lang = v; }, enumerable: true, configurable: true }
    });
    this._api = {
      t,
      placeName,
      chapterName,
      noteText,
      paintAllLabels,
      shopCaption,
      showPick,
      applyLang
    };
    Object.defineProperties(this, {
      I18N: { get: () => I18N, set: (v) => { I18N = v; }, enumerable: true, configurable: true },
      lang: { get: () => lang, set: (v) => { lang = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {
if (!this.context.config) {
  throw new Error("LocalizationManager requires CityContext.config (data/i18n/*.json)");
}
I18N = this.context.config.getUiI18n();
lang = preferredLang();
      },
      // Stage 1
      () => {
document.getElementById("lang-zh").onclick = () => applyLang("zh");
document.getElementById("lang-en").onclick = () => applyLang("en");
document.getElementById("lang-ja").onclick = () => applyLang("ja");
applyLang(lang);
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  t(...args) {
    if (!this._initialized) this.init();
    return this._api.t(...args);
  }

  placeName(...args) {
    if (!this._initialized) this.init();
    return this._api.placeName(...args);
  }

  chapterName(...args) {
    if (!this._initialized) this.init();
    return this._api.chapterName(...args);
  }

  noteText(...args) {
    if (!this._initialized) this.init();
    return this._api.noteText(...args);
  }

  paintAllLabels(...args) {
    if (!this._initialized) this.init();
    return this._api.paintAllLabels(...args);
  }

  shopCaption(...args) {
    if (!this._initialized) this.init();
    return this._api.shopCaption(...args);
  }

  showPick(...args) {
    if (!this._initialized) this.init();
    return this._api.showPick(...args);
  }

  applyLang(...args) {
    if (!this._initialized) this.init();
    return this._api.applyLang(...args);
  }
}
