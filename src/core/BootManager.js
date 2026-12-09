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
    retry: "重新載入"
  }),
  en: Object.freeze({
    title: "城寨快遞",
    sub: "Walled City Express",
    load: "Loading the picture",
    raise: "Raising the model",
    fail: "The picture did not load. Try again.",
    lost: "Graphics context was lost. Reload to restore the city.",
    retry: "Reload"
  }),
  ja: Object.freeze({
    title: "城砦急便",
    sub: "Walled City Express",
    load: "画面を読み込んでいます",
    raise: "模型を組み立てています",
    fail: "画面を読み込めませんでした。もう一度試してください。",
    lost: "描画コンテキストが失われました。再読み込みしてください。",
    retry: "再読み込み"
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
    return pack[key] || (dict.zh && dict.zh[key]) || DEFAULT_BOOT_STRINGS.zh[key] || "";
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
    if (line) line.textContent = this.text("load");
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

  setStage(key) {
    if (!this.doc) return;
    const boot = this.bootEl || this.doc.getElementById("boot");
    const line = (boot && boot.querySelector("#boot-line")) || this.doc.getElementById("boot-line");
    if (line) line.textContent = this.text(key);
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
    this.win.bootStage = (key) => this.setStage(key);
  }
}
