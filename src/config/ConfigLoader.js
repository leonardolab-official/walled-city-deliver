// Asynchronous manifest-driven JSON configuration loader supporting parallel browser fetch() and injectable readers for tests.

import { ConfigRegistry } from "./ConfigRegistry.js";

export class ConfigLoader {
  constructor({
    manifestUrl = "./data/manifest.json",
    fetchFn = null,
    readJson = null,
    timeoutMs = 10000,
    onProgress = null
  } = {}) {
    this.manifestUrl = manifestUrl;
    this.fetchFn = fetchFn || (typeof globalThis !== "undefined" && typeof globalThis.fetch === "function"
      ? globalThis.fetch.bind(globalThis)
      : null);
    this.readJson = readJson;
    this.timeoutMs = typeof timeoutMs === "number" && Number.isFinite(timeoutMs) ? timeoutMs : 10000;
    this.onProgress = typeof onProgress === "function" ? onProgress : null;
  }

  static resolveEntryUrl(entryPath, manifestUrl = "./data/manifest.json") {
    if (typeof entryPath !== "string" || !entryPath.trim()) {
      throw new TypeError("Manifest file entry path must be a non-empty string");
    }
    if (/^(https?:|file:|\/)/i.test(entryPath)) {
      return entryPath;
    }
    const cleanEntry = entryPath.replace(/^\.\//, "");
    const manifestMarker = /(?:^|\/)data\/[^/]+$/;
    if (manifestMarker.test(manifestUrl)) {
      const rootPrefix = manifestUrl.replace(/data\/[^/]+$/, "");
      return (rootPrefix || "./") + cleanEntry;
    }
    const slashIdx = manifestUrl.lastIndexOf("/");
    const dir = slashIdx >= 0 ? manifestUrl.slice(0, slashIdx + 1) : "./";
    return dir + cleanEntry;
  }

  async fetchJson(url) {
    if (typeof this.readJson === "function") {
      return await this.readJson(url);
    }
    if (typeof this.fetchFn !== "function") {
      throw new Error(`No fetch implementation available to load "${url}"`);
    }
    const AbortCtrl = typeof globalThis !== "undefined" ? globalThis.AbortController : undefined;
    const controller = (this.timeoutMs > 0 && typeof AbortCtrl === "function") ? new AbortCtrl() : null;
    let timer = null;
    let timedOut = false;
    if (controller) {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, this.timeoutMs);
    }
    try {
      const res = controller
        ? await this.fetchFn(url, { signal: controller.signal })
        : await this.fetchFn(url);
      if (!res || !res.ok) {
        const status = res ? res.status : "NO_RESPONSE";
        throw new Error(`Failed to fetch config "${url}" (HTTP ${status})`);
      }
      return await res.json();
    } catch (err) {
      if (timedOut || (err && err.name === "AbortError")) {
        throw new Error(`Timed out fetching config "${url}" after ${this.timeoutMs}ms`);
      }
      throw err;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  async loadAll({ onProgress = null } = {}) {
    const report = typeof onProgress === "function" ? onProgress : this.onProgress;
    const manifestFile = String(this.manifestUrl || "").split("/").pop() || "manifest.json";
    if (report) {
      report({ phase: "manifest", loaded: 0, total: 1, key: "manifest", url: this.manifestUrl, file: manifestFile });
    }

    const manifest = await this.fetchJson(this.manifestUrl);
    if (!manifest || typeof manifest !== "object" || typeof manifest.files !== "object" || !manifest.files) {
      throw new TypeError(`Invalid config manifest at "${this.manifestUrl}"`);
    }
    if (typeof manifest.version !== "number" || manifest.version < 1) {
      throw new TypeError(`Unsupported config manifest version at "${this.manifestUrl}"`);
    }

    const keys = Object.keys(manifest.files);
    if (keys.length === 0) {
      throw new Error(`Config manifest "${this.manifestUrl}" lists zero files`);
    }

    const total = keys.length;
    let loaded = 0;
    if (report) {
      report({ phase: "manifest_done", loaded: 0, total, key: "manifest", url: this.manifestUrl, file: manifestFile });
    }

    const pairs = await Promise.all(
      keys.map(async (dotKey) => {
        const resolvedUrl = ConfigLoader.resolveEntryUrl(manifest.files[dotKey], this.manifestUrl);
        const json = await this.fetchJson(resolvedUrl);
        loaded += 1;
        if (report) {
          const file = String(resolvedUrl).split("/").pop() || dotKey;
          report({ phase: "file", loaded, total, key: dotKey, url: resolvedUrl, file });
        }
        return [dotKey, json];
      })
    );

    const entries = Object.fromEntries(pairs);
    return new ConfigRegistry({ manifest, entries });
  }
}
