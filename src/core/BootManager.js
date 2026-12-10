// Localized boot veil state machine, 25s startup watchdog, and title transition controller.
// Retains minimal pre-fetch fallback copy so fetch/network errors still render localized retry UI before data/i18n/*.json loads.

const DEFAULT_BOOT_STRINGS = Object.freeze({
  zh: Object.freeze({
    title: "城寨快遞",
    sub: "Walled City Express",
    load: "載入緊畫面...",
    raise: "起緊模型...",
    fail: "載入唔到畫面，試多次啦",
    lost: "顯示卡畫面中斷咗，請重新載入。",
    retry: "重新載入",
    engineThree: "載入緊 3D 引擎 (three.min.js)",
    engineControls: "載入緊鏡頭控制 (OrbitControls.js)",
    engineApp: "載入緊程式模組",
    stageManifest: "讀取設定清單 (manifest.json)",
    stageConfig: "載入遊戲設定 ({loaded}/{total})",
    stageConfigFile: "載入設定：{file} ({loaded}/{total})",
    stageCore: "初始化 WebGL 繪圖引擎",
    stageSiteLighting: "設置地基同燈光",
    stageTexturesShops: "繪製牆身貼圖同舖頭招牌",
    stageTenements: "起緊唐樓、橫街同地標",
    stageTraffic: "鋪設外圍馬路同車流",
    stageAtmosphere: "建立天色、天氣同介面",
    stageFacades: "裝設花籠、竹棚同天台設施",
    stageCrowd: "安排街坊、店主同橫街動態",
    stageGameplay: "載入音效、送貨路線同地圖",
    stageStreaming: "合併模型批次同串流索引",
    stageShaders: "編譯著色器同繪製首幀",
    ready: "準備好啦"
  }),
  en: Object.freeze({
    title: "城寨快遞",
    sub: "Walled City Express",
    load: "Loading the picture",
    raise: "Raising the model",
    fail: "The picture did not load. Try again.",
    lost: "Graphics context was lost. Reload to restore the city.",
    retry: "Reload",
    engineThree: "Loading 3D engine (three.min.js)",
    engineControls: "Loading controls (OrbitControls.js)",
    engineApp: "Loading app modules",
    stageManifest: "Loading manifest (manifest.json)",
    stageConfig: "Loading game data ({loaded}/{total})",
    stageConfigFile: "Loading {file} ({loaded}/{total})",
    stageCore: "Initializing WebGL renderer",
    stageSiteLighting: "Setting up site & lighting",
    stageTexturesShops: "Generating textures & shopfronts",
    stageTenements: "Building tenements & landmarks",
    stageTraffic: "Building outer roads & traffic",
    stageAtmosphere: "Building sky, weather & HUD",
    stageFacades: "Adding cages, scaffolds & roofs",
    stageCrowd: "Populating residents & alleys",
    stageGameplay: "Setting up audio, routes & map",
    stageStreaming: "Packing geometry & streaming",
    stageShaders: "Compiling shaders & first frame",
    ready: "Ready"
  }),
  ja: Object.freeze({
    title: "城砦急便",
    sub: "Walled City Express",
    load: "画面を読み込んでいます",
    raise: "模型を組み立てています",
    fail: "画面を読み込めませんでした。もう一度試してください。",
    lost: "描画コンテキストが失われました。再読み込みしてください。",
    retry: "再読み込み",
    engineThree: "3Dエンジンを読込中 (three.min.js)",
    engineControls: "カメラ制御を読込中 (OrbitControls.js)",
    engineApp: "アプリモジュールを読込中",
    stageManifest: "マニフェストを読込中 (manifest.json)",
    stageConfig: "設定データを読込中 ({loaded}/{total})",
    stageConfigFile: "読込中：{file} ({loaded}/{total})",
    stageCore: "WebGLレンダラーを初期化中",
    stageSiteLighting: "敷地と照明を構築中",
    stageTexturesShops: "テクスチャと看板を生成中",
    stageTenements: "九龍城砦の棟と路地を建設中",
    stageTraffic: "外周道路と交通を配置中",
    stageAtmosphere: "空・天候・UIを構築中",
    stageFacades: "窓格子・竹足場・屋上を配置中",
    stageCrowd: "住民と店主を配置中",
    stageGameplay: "音響・配達ルート・地図を準備中",
    stageStreaming: "ジオメトリ統合と配信準備中",
    stageShaders: "シェーダー構築と初回描画中",
    ready: "準備完了"
  })
});

export let BOOT_STRINGS = DEFAULT_BOOT_STRINGS;

export class BootManager {
  constructor(doc = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null) {
    this.doc = doc;
    this.win = win;
    this.strings = BOOT_STRINGS;
    this.lang = BootManager.detectPreferredLang(win && win.navigator);
    this.bootEl = doc ? doc.getElementById("boot") : null;
    this.watchTimer = (win && win.__bootWatchTimer) ? win.__bootWatchTimer : 0;
    this.progress = (win && typeof win.__bootProgress === "number" && Number.isFinite(win.__bootProgress))
      ? Math.max(0, Math.min(100, win.__bootProgress))
      : 0;
    this.currentStageKey = null;
    this.currentLabel = "";
  }

  static detectPreferredLang(nav) {
    const raw = (nav && ((nav.languages && nav.languages[0]) || nav.language)) || "";
    const tag = String(raw).toLowerCase().replace(/_/g, "-");
    if (tag === "en" || tag.indexOf("en-") === 0) return "en";
    if (tag === "ja" || tag.indexOf("ja-") === 0) return "ja";
    return "zh";
  }

  setBootStrings(nextStrings) {
    if (!nextStrings || typeof nextStrings !== "object") return;
    BOOT_STRINGS = nextStrings;
    this.strings = nextStrings;
  }

  preferredLang() {
    return BootManager.detectPreferredLang(this.win && this.win.navigator);
  }

  setLanguage(nextLang) {
    if (nextLang && this.strings[nextLang]) {
      this.lang = nextLang;
    }
  }

  text(key) {
    const dict = this.strings || DEFAULT_BOOT_STRINGS;
    const pack = dict[this.lang] || dict.zh || DEFAULT_BOOT_STRINGS.zh;
    const fallbackPack = DEFAULT_BOOT_STRINGS[this.lang] || DEFAULT_BOOT_STRINGS.zh;
    return pack[key]
      || (dict.zh && dict.zh[key])
      || fallbackPack[key]
      || DEFAULT_BOOT_STRINGS.zh[key]
      || "";
  }

  format(key, params = null) {
    let str = this.text(key);
    if (!params || typeof params !== "object") return str;
    return str.replace(/\{(\w+)\}/g, (_, token) => (
      params[token] != null ? String(params[token]) : ""
    ));
  }

  _syncProgressDom(labelText) {
    if (!this.doc) return;
    const boot = this.bootEl || this.doc.getElementById("boot");
    if (boot && boot.classList && boot.classList.contains("fail")) return;
    const line = (boot && boot.querySelector("#boot-line")) || this.doc.getElementById("boot-line");
    const pctEl = (boot && boot.querySelector("#boot-pct")) || this.doc.getElementById("boot-pct");
    const track = (boot && boot.querySelector("#boot-track")) || this.doc.getElementById("boot-track");
    const fill = (boot && boot.querySelector("#boot-fill"))
      || this.doc.getElementById("boot-fill")
      || (track && typeof track.querySelector === "function" ? track.querySelector("i") : null);
    const rounded = Math.round(this.progress);
    if (line && typeof labelText === "string" && labelText) {
      line.textContent = labelText;
    }
    if (pctEl) {
      pctEl.textContent = rounded + "%";
    }
    if (fill && fill.style) {
      fill.style.width = this.progress.toFixed(1) + "%";
    }
    if (track && typeof track.setAttribute === "function") {
      track.setAttribute("aria-valuenow", String(rounded));
    }
  }

  setProgress(percent, { stageKey = null, label = null, params = null, force = false } = {}) {
    if (typeof percent === "number" && Number.isFinite(percent)) {
      const clamped = Math.max(0, Math.min(100, percent));
      this.progress = force ? clamped : Math.max(this.progress, clamped);
      if (this.win) this.win.__bootProgress = this.progress;
    }
    let text = null;
    if (typeof label === "string" && label) {
      text = label;
      this.currentLabel = text;
    } else if (typeof stageKey === "string" && stageKey) {
      this.currentStageKey = stageKey;
      text = this.format(stageKey, params);
      this.currentLabel = text;
    }
    this._syncProgressDom(text);
  }

  applyInitialDom() {
    if (!this.doc) return;
    const dict = this.strings || DEFAULT_BOOT_STRINGS;
    const title = this.doc.getElementById("boot-title");
    const sub = this.doc.getElementById("boot-sub");
    const line = this.doc.getElementById("boot-line");
    const retry = this.doc.getElementById("boot-retry");
    const titleLang = this.lang === "ja" ? "ja" : "zh";
    const placeTitle = (dict[titleLang] && dict[titleLang].title) || (dict.zh && dict.zh.title) || DEFAULT_BOOT_STRINGS.zh.title;
    const subText = this.text("sub") || DEFAULT_BOOT_STRINGS.zh.sub;
    if (title) title.textContent = placeTitle;
    if (sub) sub.textContent = subText;
    this.doc.title = placeTitle + " — " + subText;
    if (line && this.progress <= 0 && !this.currentStageKey && !this.currentLabel) {
      line.textContent = this.text("load");
    }
    this._syncProgressDom(null);
    if (retry) {
      retry.textContent = this.text("retry");
      retry.onclick = () => {
        if (this.win && this.win.location) this.win.location.reload();
      };
    }
    if (this.doc.documentElement) {
      this.doc.documentElement.lang = this.lang === "zh" ? "zh-HK" : this.lang;
    }
  }

  startWatchdog(timeoutMs = 25000) {
    if (!this.win || this.watchTimer) return;
    this.watchTimer = this.win.setTimeout(() => {
      if (!this.win.__cityBooted) this.fail();
    }, timeoutMs);
    this.win.__bootWatchTimer = this.watchTimer;
  }

  refreshWatchdog(timeoutMs = 30000) {
    if (!this.win || this.win.__cityBooted) return;
    this.clearWatchdog();
    this.startWatchdog(timeoutMs);
  }

  clearWatchdog() {
    if (!this.win) return;
    const timer = this.watchTimer || this.win.__bootWatchTimer;
    if (timer) {
      this.win.clearTimeout(timer);
    }
    this.watchTimer = 0;
    this.win.__bootWatchTimer = 0;
  }

  setStage(key, percent = null, params = null) {
    if (percent != null) {
      this.setProgress(percent, { stageKey: key, params });
      return;
    }
    this.currentStageKey = key;
    if (!this.doc) return;
    const boot = this.bootEl || this.doc.getElementById("boot");
    const line = (boot && boot.querySelector("#boot-line")) || this.doc.getElementById("boot-line");
    const text = this.format(key, params);
    this.currentLabel = text;
    if (line) line.textContent = text;
  }

  fail(reasonKey) {
    this.clearWatchdog();
    if (!this.doc) return;
    const boot = this.bootEl || this.doc.getElementById("boot");
    if (!boot) return;
    if (!boot.isConnected && this.doc.body) {
      const crt = this.doc.getElementById("crt");
      this.doc.body.insertBefore(boot, crt || null);
    }
    boot.classList.remove("done", "rest", "leave");
    boot.classList.add("fail");
    boot.setAttribute("role", "alert");
    boot.setAttribute("aria-live", "assertive");
    boot.setAttribute("aria-busy", "false");
    const status = boot.querySelector(".boot-status");
    if (status) status.removeAttribute("aria-hidden");
    const key = (typeof reasonKey === "string" && reasonKey) ? reasonKey : "fail";
    const line = boot.querySelector("#boot-line") || this.doc.getElementById("boot-line");
    if (line) line.textContent = this.text(key);
    const retry = boot.querySelector("#boot-retry") || this.doc.getElementById("boot-retry");
    if (retry) {
      retry.textContent = this.text("retry");
      retry.hidden = false;
      try { retry.focus(); } catch (e) {}
    }
  }

  // After the picture is up, the veil and the progress line go. The title stays.
  dismissBoot() {
    if (this.win) this.win.__cityBooted = true;
    this.clearWatchdog();
    if (!this.doc) return;
    const boot = this.doc.getElementById("boot");
    if (!boot || boot.classList.contains("fail")) return;
    this.setProgress(100, { stageKey: "ready" });
    boot.classList.add("done");
    boot.setAttribute("aria-busy", "false");
    boot.removeAttribute("aria-live");
    boot.removeAttribute("role");
    const status = boot.querySelector(".boot-status");
    if (status) status.setAttribute("aria-hidden", "true");
    const reduce = this.win && this.win.matchMedia && this.win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const go = () => { boot.classList.add("rest"); };
    if (reduce || !this.win || !this.win.requestAnimationFrame) go();
    else this.win.requestAnimationFrame(go);
  }

  // The title stays on the aerial start screen until the first camera move,
  // zoom, settings click, or Start.
  dismissTitles() {
    if (!this.doc) return;
    const boot = this.doc.getElementById("boot");
    if (!boot || !boot.classList.contains("rest") || boot.classList.contains("leave")) return;
    boot.classList.add("leave");
    const reduce = this.win && this.win.matchMedia && this.win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dropped = false;
    const drop = () => {
      if (dropped) return;
      dropped = true;
      if (boot.isConnected) boot.remove();
      if (typeof CustomEvent === "function") {
        this.doc.dispatchEvent(new CustomEvent("titles-dismissed"));
      }
    };
    if (reduce) {
      drop();
      return;
    }
    boot.addEventListener("transitionend", (e) => {
      if (e.target === boot && e.propertyName === "opacity") drop();
    });
    if (this.win && this.win.setTimeout) this.win.setTimeout(drop, 900);
  }

  exposeWindowFallbacks() {
    if (!this.win) return;
    this.win.bootFail = (reasonKey) => this.fail(reasonKey);
    this.win.bootStage = (key, percent, params) => this.setStage(key, percent, params);
    this.win.bootProgress = (percent, labelOrOpts) => {
      if (typeof labelOrOpts === "string") {
        this.setProgress(percent, { label: labelOrOpts });
      } else {
        this.setProgress(percent, labelOrOpts || {});
      }
    };
  }
}
