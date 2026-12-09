// HUD layout engine, explorer section-cut & room volume controls, obstacle-avoiding floating action prompts, and modal sheets (legend, settings, onboarding).

import { SITE_W, SITE_D, FLOOR_H, MAX_F, SHEAR_K, PALETTE, USES } from "../config/CityConstants.js";
export class HudController {
  constructor(context) {
    this.context = context;
    this._initialized = false;
    this._api = null;
    this._stages = [];
    context.registerUi("hud", this);
  }

  init() {
    if (this._initialized) return this;
    this._initialized = true;
    const __bus = this.context.bus;
    const THREE = this.context.THREE;
    const renderer = this.context.renderEngine.renderer;
    const scene = this.context.renderEngine.scene;
    const camera = this.context.renderEngine.camera;
    const controls = this.context.renderEngine.controls;
    const fitBuffer = (cssW, cssH) => this.context.drs.fitBuffer(cssW, cssH);
    const dismissTitles = () => this.context.boot.dismissTitles();
    let cutHelper, roomGeo, roomMeshes, dummy, uiText, fitDockGen, activeZone, activePick;
    let fitCardGen, sheetPortrait, hudLayoutGen, canvasRectCache, ONBOARD_STORE_KEY, onboardSeenMem;
    let roomsBuilt = false;


function forEachBuildingRoom(u, cb) {
  if (Array.isArray(u.rooms)) {
    for (let idx = 0; idx < u.rooms.length; idx++) cb(u.rooms[idx]);
    return;
  }
  if (!u.hasRooms || !u.roomSpec) return;
  const { shopFace, shopKindName, useKeys, ground } = u.roomSpec;
  const shopKinds = __bus.SHOP_KIND || {};
  const streetCell = __bus.streetCell;
  const cols = Math.max(1, Math.round(u.w / 3.2));
  const rows = Math.max(1, Math.round(u.d / 3.2));
  const clinicUp = shopKindName === "dentist" ? 3 : shopKindName === "doctor" ? 2 : 0;
  for (let f = 0; f < u.floors; f++) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        let use = useKeys[(f * 3 + i + j * 2) % useKeys.length];
        if (f === 0 && shopKindName && shopKinds[shopKindName]) use = shopKinds[shopKindName].use;
        else if (f === 0 && ground) use = ground;
        if (clinicUp && f > 0 && f < clinicUp && typeof streetCell === "function" && streetCell(i, j, shopFace, cols, rows)) use = "clinic";
        if (i === 0 && j === 0) use = "service";
        cb({ use, f, i, j, cols, rows });
      }
    }
  }
}

function forEachPickableBuilding(cb) {
  const seen = new Set();
  const visit = u => {
    if (!u || (!u.hasRooms && !u.rooms) || seen.has(u)) return;
    seen.add(u);
    cb(u);
  };
  (__bus.pickables || []).forEach(mesh => {
    const u = mesh && mesh.userData;
    if (!u) return;
    if (Array.isArray(u.pickSpans)) {
      for (let i = 0; i < u.pickSpans.length; i++) {
        visit(u.pickSpans[i] && u.pickSpans[i].data);
      }
    } else {
      visit(u);
    }
  });
}

function ensureRoomMeshes() {
  if (roomsBuilt || !__bus.city) return;
  const capacities = {};
  Object.keys(USES).forEach(k => { capacities[k] = 0; });
  forEachPickableBuilding(u => {
    forEachBuildingRoom(u, room => {
      if (capacities[room.use] != null && capacities[room.use] < 20000) {
        capacities[room.use]++;
      }
    });
  });
  if (!roomGeo) roomGeo = new THREE.BoxGeometry(2.4, 2.2, 2.4);
  if (!dummy) dummy = new THREE.Object3D();
  if (!roomMeshes) roomMeshes = {};
  Object.keys(USES).forEach(k => {
    if (roomMeshes[k]) return;
    const cap = Math.max(1, capacities[k]);
    const m = new THREE.InstancedMesh(
      roomGeo,
      new THREE.MeshStandardMaterial({
        color: USES[k].color, roughness: 0.8, clippingPlanes: __bus.clips,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8
      }),
      cap
    );
    m.count = 0;
    m.visible = false;
    if (m.instanceMatrix && typeof m.instanceMatrix.setUsage === "function") {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    __bus.city.add(m);
    roomMeshes[k] = m;
  });
  roomsBuilt = true;
}

function rebuildRooms() {
  ensureRoomMeshes();
  if (!roomsBuilt || !roomMeshes) return;
  const counts = {};
  Object.keys(USES).forEach(k => counts[k] = 0);
  forEachPickableBuilding(u => {
    forEachBuildingRoom(u, room => {
      const key = room.use;
      const inst = roomMeshes[key];
      const maxCount = (inst && inst.instanceMatrix && inst.instanceMatrix.count != null) ? inst.instanceMatrix.count : 20000;
      if (!inst || counts[key] >= maxCount) return;
      const rw = (u.w - 0.8) / room.cols;
      const rd = (u.d - 0.8) / room.rows;
      dummy.position.set(
        u.x + 0.4 + rw * (room.i + 0.5),
        room.f * FLOOR_H + 1.15,
        u.z + 0.4 + rd * (room.j + 0.5)
      );
      dummy.scale.set(Math.max(0.4, (rw - 0.25) / 2.4), 1, Math.max(0.4, (rd - 0.25) / 2.4));
      dummy.updateMatrix();
      if (typeof inst.setMatrixAt === "function") inst.setMatrixAt(counts[key]++, dummy.matrix);
    });
  });
  Object.keys(USES).forEach(k => {
    if (!roomMeshes[k]) return;
    roomMeshes[k].count = counts[k];
    if (roomMeshes[k].instanceMatrix) roomMeshes[k].instanceMatrix.needsUpdate = true;
  });
}

function refreshShadows() {
  renderer.shadowMap.needsUpdate = true;
}

function syncInteriors() {
  const open = __bus.sectionPlane.constant <= SITE_D + 1 || __bus.floorPlane.constant < MAX_F * FLOOR_H + 2.5;
  if (open && !roomsBuilt) {
    rebuildRooms();
  }
  if (!roomMeshes) return;
  Object.keys(roomMeshes).forEach(k => { roomMeshes[k].visible = open; });
}

function setSection(tt) {
  const zCut = 4 + (SITE_D + 6) * tt;
  __bus.sectionPlane.constant = zCut;
  const open = zCut > SITE_D + 1;
  cutHelper.position.z = Math.min(Math.max(zCut, 2), SITE_D);
  cutHelper.position.x = SITE_W / 2 + SHEAR_K * cutHelper.position.z;
  cutHelper.visible = !open;
  const sec = document.getElementById("sec-read");
  if (sec) sec.textContent = open ? uiText.cutOff : zCut.toFixed(0) + " m";
  const readout = document.getElementById("readout");
  if (readout) readout.textContent = open ? uiText.cutOff : uiText.cutOn + " · " + zCut.toFixed(0) + " m";
  syncInteriors();
  refreshShadows();
  fitDockText();
}

function setFloor(f) {
  __bus.floorPlane.constant = f * FLOOR_H + 3;
  const el = document.getElementById("floor-read");
  if (el) el.textContent = f;
  syncInteriors();
  refreshShadows();
}

function setCardKicker(chapterId, fallback) {
  const el = document.getElementById("card-kicker");
  if (chapterId) el.textContent = __bus.chapterName(chapterId);
  else el.textContent = fallback || "";
}

function portraitSheet() {
  return window.matchMedia("(max-aspect-ratio: 1/1)").matches;
}

function syncModalBody() {
  if (!document.body) return;
  const ids = ["settings-layer", "onboard-layer", "run-sheet-layer", "legend-layer"];
  let anyOpen = false;
  for (let i = 0; i < ids.length; i++) {
    const el = document.getElementById(ids[i]);
    if (el && !el.hidden) { anyOpen = true; break; }
  }
  document.body.classList.toggle("modal-open", anyOpen);
}

function closeLegend() {
  const layer = document.getElementById("legend-layer");
  const legend = document.getElementById("legend");
  if (layer) layer.hidden = true;
  syncModalBody();
  if (legend) {
    legend.classList.remove("open");
    legend.style.zoom = "";
  }
  const key = document.getElementById("toggle-legend");
  if (!key) return;
  key.classList.remove("on");
  key.setAttribute("aria-expanded", "false");
}

function setLegend(open) {
  const layer = document.getElementById("legend-layer");
  const legend = document.getElementById("legend");
  const key = document.getElementById("toggle-legend");
  if (!layer || !legend || !key) return;
  if (open) {
    setSettings(false);
    closeCard();
  }
  layer.hidden = !open;
  syncModalBody();
  legend.classList.toggle("open", open);
  legend.style.zoom = "";
  if (open) legend.scrollTop = 0;
  key.classList.toggle("on", open);
  key.setAttribute("aria-expanded", open ? "true" : "false");
}

function closeCard() {
  const card = document.getElementById("card");
  card.classList.remove("open");
  card.style.zoom = "";
  card.style.height = "";
  card.style.maxHeight = "";
}

function sheetRoom(panel) {
  const box = panel.getBoundingClientRect();
  const ui = document.getElementById("ui");
  const uiBox = ui.getBoundingClientRect();
  const padBottom = parseFloat(getComputedStyle(ui).paddingBottom) || 0;
  let limit = uiBox.bottom - padBottom;
  const mode = document.getElementById("start");
  if (mode && !mode.hidden) {
    const mark = mode.getBoundingClientRect();
    const across = box.right > mark.left + 1 && box.left < mark.right - 1;
    if (across && mark.height > 0) limit = Math.min(limit, mark.top - 12);
  }
  return limit - box.top;
}

function fitCard() {
  const card = document.getElementById("card");
  const gen = ++fitCardGen;
  if (!card.classList.contains("open")) {
    card.style.zoom = "";
    card.style.height = "";
    card.style.maxHeight = "";
    return;
  }
  // The cut board is hidden, so the sheet stops at the screen, above the mode
  // button. The note scrolls inside; the close and walk controls stay put.
  card.style.zoom = "";
  card.style.height = "";
  card.style.maxHeight = "none";
  requestAnimationFrame(() => {
    if (gen !== fitCardGen || !card.classList.contains("open")) return;
    const box = card.getBoundingClientRect();
    const room = sheetRoom(card);
    if (!(room > 48) || box.height <= room + 1) {
      card.style.height = "";
      card.style.maxHeight = "";
      return;
    }
    const cap = Math.floor(room);
    card.style.maxHeight = cap + "px";
    card.style.height = cap + "px";
  });
}

function fitLegend() {
  const layer = document.getElementById("legend-layer");
  if (!layer || layer.hidden) return;
  const legend = document.getElementById("legend");
  if (legend) legend.style.zoom = "";
}

function focusViewButton() {
  const row = document.getElementById("zones");
  if (!row) return;
  const on = row.querySelector("button.on");
  if (!on || row.clientWidth <= 0) return;
  const pad = 12;
  const rowBox = row.getBoundingClientRect();
  const box = on.getBoundingClientRect();
  let delta = 0;
  if (box.left < rowBox.left + pad) delta = box.left - rowBox.left - pad;
  else if (box.right > rowBox.right - pad) delta = box.right - rowBox.right + pad;
  else return;
  const max = Math.max(0, row.scrollWidth - row.clientWidth);
  row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + delta));
}

function showZone(id, quiet) {
  const z = __bus.zoneViews[id];
  if (!z || __bus.deliveryOn) return;
  if (!quiet) __bus.beginViewGlide(z.pos, z.tgt);
  activeZone = id;
  activePick = null;
  document.querySelectorAll("[data-view]").forEach(b => b.classList.remove("on"));
  document.querySelectorAll("[data-zone]").forEach(b => b.classList.toggle("on", b.dataset.zone === id));
  setCardKicker(__bus.CHAPTER[id]);
  document.getElementById("card-title").textContent = __bus.placeName(id);
  document.getElementById("card-body").textContent = __bus.noteText(id);
  document.getElementById("card-meta").textContent = "";
  document.getElementById("card").classList.add("open");
  fitCard();
  focusViewButton();
}

function invalidateHudLayout() {
  uiBounds.cache = null;
  hudLayoutGen++;
}

function uiBounds() {
  if (uiBounds.cache) return uiBounds.cache;
  const ui = document.getElementById("ui");
  if (!ui) {
    return {
      left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight,
      width: window.innerWidth, height: window.innerHeight,
      padL: 16, padR: 16, padT: 16, padB: 16
    };
  }
  const r = ui.getBoundingClientRect();
  const cs = getComputedStyle(ui);
  const res = {
    left: r.left, top: r.top, right: r.right, bottom: r.bottom,
    width: r.width || window.innerWidth, height: r.height || window.innerHeight,
    padL: parseFloat(cs.paddingLeft) || 16,
    padR: parseFloat(cs.paddingRight) || 16,
    padT: parseFloat(cs.paddingTop) || 16,
    padB: parseFloat(cs.paddingBottom) || 16
  };
  uiBounds.cache = res;
  return res;
}

function syncWxRef() {
  const refHour = document.getElementById("wx-ref-hour");
  const refSky = document.getElementById("wx-ref-sky");
  if (!refHour || !refSky || typeof __bus.WHEN_LABELS === "undefined") return;
  const curLang = typeof __bus.lang === "string" ? __bus.lang : "zh";
  if (syncWxRef.lang === curLang) return;
  syncWxRef.lang = curLang;
  const pack = __bus.WHEN_LABELS[curLang] || __bus.WHEN_LABELS.zh;
  let maxHour = "";
  const hKeys = Object.keys(pack);
  for (let i = 0; i < hKeys.length; i++) {
    const s = pack[hKeys[i]] || "";
    if (s.length > maxHour.length) maxHour = s;
  }
  let maxSky = "";
  const wKeys = ["wxHaze", "wxRain", "wxClear"];
  for (let i = 0; i < wKeys.length; i++) {
    const s = typeof __bus.t === "function" ? __bus.t(wKeys[i]) : "";
    if (s.length > maxSky.length) maxSky = s;
  }
  if (maxHour && refHour.textContent !== maxHour) refHour.textContent = maxHour;
  if (maxSky && refSky.textContent !== maxSky) refSky.textContent = maxSky;
}

function fitPurse() {
  const purse = document.getElementById("wx-purse");
  const ref = document.getElementById("wx-purse-ref");
  const val = document.getElementById("wx-purse-val");
  if (!purse || !ref || !val || purse.hidden || !val.textContent || getComputedStyle(purse).display === "none") return;
  const cs = getComputedStyle(purse);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const borderX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  const boxInner = Math.floor(purse.getBoundingClientRect().width - padX - borderX);
  const avail = boxInner > 8 ? boxInner : ref.getBoundingClientRect().width;
  if (!(avail > 8)) return;
  val.style.fontSize = "";
  val.style.letterSpacing = "";
  val.style.transform = "";
  const need = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
  if (need > avail + 0.5) {
    const baseFs = parseFloat(getComputedStyle(purse).fontSize) || 15;
    const ratio = (avail - 1) / need;
    const scaledFs = Math.max(9, baseFs * ratio);
    val.style.fontSize = scaledFs.toFixed(2) + "px";
    if (ratio < 0.9) val.style.letterSpacing = "0.02em";
    const after = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
    if (after > avail + 0.5) {
      const k = Math.max(0.3, Math.min(1, (avail - 1) / after));
      val.style.transform = "scale(" + k.toFixed(3) + ")";
    }
  }
}

function fitPurseRoom() {
  const header = document.querySelector("header.panel");
  const read = document.getElementById("wx-read");
  const ref = document.getElementById("wx-ref");
  const line = document.getElementById("wx-line");
  const h1 = header && header.querySelector("h1");
  const clockEl = document.getElementById("run-clock");
  const toolsEl = document.getElementById("tools");
  const purse = document.getElementById("wx-purse");
  const purseVal = document.getElementById("wx-purse-val") || purse;
  if (!header || !h1 || !line || !__bus.walkMode || header.hidden) return;
  syncWxRef();
  const ub = uiBounds();
  const hr = header.getBoundingClientRect();
  if (hr.height < 1) return;
  let box;
  if (__bus.walkMode) {
    // Gameplay: header.panel sits at Top-Right, staying strictly clear of the Top-Left timer.
    let leftBound = ub.left + ub.padL;
    if (clockEl && !clockEl.hidden && getComputedStyle(clockEl).display !== "none") {
      const cr = clockEl.getBoundingClientRect();
      if (cr.width > 1) leftBound = Math.max(leftBound, cr.right + 14);
    }
    box = Math.floor((ub.right - ub.padR) - leftBound);
  } else {
    // Aerial / non-walk mode: header.panel stays Top-Left, staying clear of Top-Right tools.
    let rightBound = ub.right - ub.padR;
    if (toolsEl && !toolsEl.hidden && getComputedStyle(toolsEl).display !== "none") {
      const tr = toolsEl.getBoundingClientRect();
      if (tr.width > 1 && tr.left > hr.left + 40 && tr.top < hr.bottom + 8) rightBound = Math.min(rightBound, tr.left - 12);
    }
    box = Math.floor(rightBound - hr.left);
  }
  if (box > 32) {
    const wantMaxW = box + "px";
    if (header.style.maxWidth !== wantMaxW) header.style.maxWidth = wantMaxW;
    if (purse && __bus.walkMode && purse.style.maxWidth !== wantMaxW) purse.style.maxWidth = wantMaxW;
  }
  if (h1.style.fontSize) h1.style.fontSize = "";
  if (header.classList.contains("wrap")) header.classList.remove("wrap");
  // Auto-scale/fit #wx-line inside the locked #wx-ref box without expanding header.panel.
  const avail = ref ? ref.getBoundingClientRect().width : (read ? read.getBoundingClientRect().width : 0);
  if (avail > 8) {
    line.style.fontSize = "";
    line.style.letterSpacing = "";
    line.style.transform = "";
    const need = Math.max(line.scrollWidth, line.getBoundingClientRect().width);
    if (need > avail + 0.5) {
      const baseFs = parseFloat(getComputedStyle(read || line).fontSize) || 12;
      const ratio = (avail - 1) / need;
      const scaledFs = Math.max(9, baseFs * ratio);
      line.style.fontSize = scaledFs.toFixed(2) + "px";
      if (ratio < 0.88) line.style.letterSpacing = "0.02em";
      const after = Math.max(line.scrollWidth, line.getBoundingClientRect().width);
      if (after > avail + 0.5) {
        const k = Math.max(0.35, Math.min(1, (avail - 1) / after));
        line.style.transform = "scale(" + k.toFixed(3) + ")";
      }
    }
  }
  // Dock the separate Top-Right #wx-purse plate cleanly below header.panel, matching its exact width and the Top-Left stack gap.
  if (purse && !purse.hidden && purseVal && purseVal.textContent) {
    const nhr = header.getBoundingClientRect();
    const leftStack = document.getElementById("run-left");
    const stackGap = leftStack ? (parseFloat(getComputedStyle(leftStack).rowGap) || 0) : 0;
    const gapPx = stackGap > 0 ? stackGap : Math.max(6, Math.min(8, window.innerHeight * 0.011));
    const wantTop = nhr.height > 1 ? Math.round(nhr.bottom + gapPx) + "px" : Math.round(ub.top + ub.padT) + "px";
    if (purse.style.top !== wantTop) purse.style.top = wantTop;
    if (nhr.width > 1) {
      const wantW = Math.round(nhr.width) + "px";
      if (purse.style.width !== wantW) purse.style.width = wantW;
    }
    fitPurse();
  }
}

function fitMapLoc() {
  const loc = document.getElementById("wx-loc");
  const inner = document.getElementById("wx-loc-inner");
  if (!loc || !inner || loc.hidden || getComputedStyle(loc).display === "none") return;
  const mapEl = document.getElementById("minimap");
  const refW = (mapEl && !mapEl.hidden && getComputedStyle(mapEl).display !== "none")
    ? mapEl.getBoundingClientRect().width
    : loc.getBoundingClientRect().width;
  if (!(refW > 16)) return;
  const cs = getComputedStyle(loc);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const borderX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  const avail = Math.floor(refW - padX - borderX);
  if (!(avail > 12)) return;
  inner.style.fontSize = "";
  inner.style.letterSpacing = "";
  inner.style.transform = "";
  const baseFs = parseFloat(getComputedStyle(inner).fontSize) || 12;
  const naturalW = Math.max(inner.scrollWidth, inner.getBoundingClientRect().width);
  let wantFs = "";
  let wantLs = "";
  let wantTf = "";
  if (naturalW > avail + 0.5) {
    const ratio = (avail - 1) / naturalW;
    const minFs = 9;
    const scaledFs = baseFs * ratio;
    if (scaledFs >= minFs) {
      wantFs = scaledFs.toFixed(2) + "px";
      if (ratio < 0.85) wantLs = "0.02em";
    } else {
      wantFs = minFs + "px";
      wantLs = "0.02em";
    }
    inner.style.fontSize = wantFs;
    inner.style.letterSpacing = wantLs;
    const afterW = Math.max(inner.scrollWidth, inner.getBoundingClientRect().width);
    if (afterW > avail + 0.5) {
      const k = Math.max(0.42, Math.min(1, (avail - 2) / afterW));
      wantTf = "scale(" + k.toFixed(3) + ")";
    }
  }
  inner.style.fontSize = wantFs;
  inner.style.letterSpacing = wantLs;
  inner.style.transform = wantTf;
}

function fitRunClock() {
  const clock = document.getElementById("run-clock");
  const ref = document.getElementById("run-clock-ref");
  const val = document.getElementById("run-clock-val");
  if (!clock || !ref || !val || clock.hidden || getComputedStyle(clock).display === "none") return;
  const avail = ref.getBoundingClientRect().width;
  if (!(avail > 8)) return;
  val.style.fontSize = "";
  val.style.letterSpacing = "";
  val.style.transform = "";
  const need = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
  if (need > avail + 0.5) {
    const baseFs = parseFloat(getComputedStyle(clock).fontSize) || 33;
    const ratio = (avail - 1) / need;
    const scaledFs = Math.max(11, baseFs * ratio);
    val.style.fontSize = scaledFs.toFixed(2) + "px";
    if (ratio < 0.9) val.style.letterSpacing = "0.02em";
    const after = Math.max(val.scrollWidth, val.getBoundingClientRect().width);
    if (after > avail + 0.5) {
      const k = Math.max(0.25, Math.min(1, (avail - 1) / after));
      val.style.transform = "scale(" + k.toFixed(3) + ")";
    }
  }
}

function fitLockedLine(el, avail) {
  if (!el || !(avail > 8)) return;
  if (!el.textContent) {
    el.style.fontSize = "";
    el.style.letterSpacing = "";
    el.style.transform = "";
    return;
  }
  el.style.fontSize = "";
  el.style.letterSpacing = "";
  el.style.transform = "";
  const need = Math.max(el.scrollWidth, el.getBoundingClientRect().width);
  if (need > avail + 0.5) {
    const baseFs = parseFloat(getComputedStyle(el).fontSize) || 12;
    const ratio = (avail - 1) / need;
    const minFs = 8.5;
    const scaledFs = Math.max(minFs, baseFs * ratio);
    el.style.fontSize = scaledFs.toFixed(2) + "px";
    if (ratio < 0.9) el.style.letterSpacing = "0.01em";
    const after = Math.max(el.scrollWidth, el.getBoundingClientRect().width);
    if (after > avail + 0.5) {
      const k = Math.max(0.32, Math.min(1, (avail - 1) / after));
      el.style.transform = "scale(" + k.toFixed(3) + ")";
    }
  }
}

function fitBoxInnerWidth(box) {
  if (!box || box.hidden || getComputedStyle(box).display === "none") return 0;
  const cs = getComputedStyle(box);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const cw = box.clientWidth;
  if (cw > 0) return Math.floor(cw - padX);
  const borderX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  return Math.floor(box.getBoundingClientRect().width - padX - borderX);
}

function fitRunCards() {
  const board = document.getElementById("run-board");
  if (board && !board.hidden && getComputedStyle(board).display !== "none") {
    const avail = fitBoxInnerWidth(board);
    if (avail > 8) {
      const slips = board.querySelectorAll(".run-slip .run-fit-line > b, .run-slip .run-fit-line > span");
      for (let i = 0; i < slips.length; i++) fitLockedLine(slips[i], avail);
      const near = document.getElementById("run-near");
      const nearTxt = document.getElementById("run-near-txt");
      if (near && !near.hidden && nearTxt) fitLockedLine(nearTxt, avail);
    }
  }
  const order = document.getElementById("run-order");
  if (order && !order.hidden && getComputedStyle(order).display !== "none") {
    const avail = fitBoxInnerWidth(order);
    if (avail > 8) {
      const ids = ["run-order-title", "run-order-item", "run-order-where", "run-order-note"];
      for (let i = 0; i < ids.length; i++) {
        const el = document.getElementById(ids[i]);
        if (el) fitLockedLine(el, avail);
      }
    }
  }
}

function fitRunHub() {
  if (fitRunHub.busy) return;
  fitRunHub.busy = true;
  try {
    const ui = document.getElementById("ui");
    const arrows = document.getElementById("run-arrows");
    const pad = document.getElementById("walk-pad");
    const stick = document.getElementById("walk-stick");
    const mapDockEl = document.getElementById("map-dock");
    const mapEl = document.getElementById("minimap");
    const header = document.querySelector("header.panel");
    const purseEl = document.getElementById("wx-purse");
    const clock = document.getElementById("run-clock");
    const centerEl = document.getElementById("run-center");
    const fxEl = document.getElementById("run-fx");
    const cashEl = document.getElementById("run-cash");
    if (!ui || !arrows) return;
    const ub = uiBounds();
    let mapR = null;
    if (mapEl && !mapEl.hidden && getComputedStyle(mapEl).display !== "none") {
      const mr = mapEl.getBoundingClientRect();
      if (mr.height > 1) {
        mapR = mr;
        ui.style.setProperty("--map-h", Math.ceil(mr.height) + "px");
      }
    }
    fitPurseRoom();
    fitMapLoc();
    fitRunClock();
    const mapDockR = (mapDockEl && getComputedStyle(mapDockEl).display !== "none")
      ? mapDockEl.getBoundingClientRect() : mapR;
    const hasMapDock = !!(mapDockR && mapDockR.width > 1 && mapDockR.height > 1);
    const hdrR = header && !header.hidden && getComputedStyle(header).display !== "none" ? header.getBoundingClientRect() : null;
    const purseValEl = document.getElementById("wx-purse-val") || purseEl;
    const purseR = purseEl && !purseEl.hidden && purseValEl && purseValEl.textContent && getComputedStyle(purseEl).display !== "none"
      ? purseEl.getBoundingClientRect() : null;
    const clockR = clock && !clock.hidden && getComputedStyle(clock).display !== "none"
      ? clock.getBoundingClientRect() : null;
    const padOn = pad && getComputedStyle(pad).display !== "none";
    const stickR = padOn && stick ? stick.getBoundingClientRect() : null;
    const stickW = stickR && stickR.width > 1 ? stickR.width : 0;
    ui.style.setProperty("--stick-clear", stickW > 0 ? Math.ceil(stickW + 10) + "px" : "0px");
    // Constrain Top-Left stack (#run-center under #run-clock):
    // horizontally clear of Top-Right header/purse, vertically clear of Bottom-Left thumbstick.
    const leftX = ub.left + ub.padL;
    let rightGuard = ub.right - ub.padR;
    if (__bus.walkMode) {
      if (hdrR && hdrR.width > 1) rightGuard = Math.min(rightGuard, hdrR.left - 10);
      if (purseR && purseR.width > 1) rightGuard = Math.min(rightGuard, purseR.left - 10);
    }
    if (clockR && clockR.width > 1) fitRunHub.lastClockW = clockR.width;
    const fallbackW = Math.min(280, Math.max(108, Math.floor(rightGuard - leftX)));
    const lockW = (clockR && clockR.width > 1)
      ? clockR.width
      : (fitRunHub.lastClockW > 1 ? Math.min(fitRunHub.lastClockW, Math.max(108, Math.floor(ub.width - ub.padL - ub.padR))) : fallbackW);
    ui.style.setProperty("--run-left-w", lockW.toFixed(2) + "px");
    const stackTop = clockR && clockR.height > 1 ? (clockR.bottom + 8) : (ub.top + ub.padT + 48);
    let stackBot = ub.bottom - ub.padB - 10;
    if (stickR && stickR.height > 1) stackBot = Math.min(stackBot, stickR.top - 10);
    const centerMaxH = Math.max(64, Math.min(Math.floor(ub.height * 0.52), Math.floor(stackBot - stackTop)));
    ui.style.setProperty("--run-center-max-h", centerMaxH + "px");
    fitRunCards();
    // Re-measure #run-center after applying timer-locked width, max-height, and text auto-fit.
    const centerR = centerEl && getComputedStyle(centerEl).display !== "none" ? centerEl.getBoundingClientRect() : null;
    const hasCenter = !!(centerR && centerR.width > 1 && centerR.height > 1);
    // Keep #run-arrows horizontally centered on screen and positioned 15% downward.
    arrows.style.left = "";
    arrows.style.right = "";
    arrows.style.top = "";
    arrows.style.width = "";
    arrows.style.maxWidth = "";
    arrows.style.transform = "";
    arrows.classList.remove("compact");
    if (!arrows.hidden && getComputedStyle(arrows).display !== "none") {
      function rectHit(a, b, padPx) {
        if (!a || !b || a.width < 1 || a.height < 1 || b.width < 1 || b.height < 1) return false;
        const p = padPx || 0;
        return a.left < b.right + p && a.right > b.left - p && a.top < b.bottom + p && a.bottom > b.top - p;
      }
      const ar = arrows.getBoundingClientRect();
      if ((hasCenter && rectHit(ar, centerR, 4)) ||
          (purseR && rectHit(ar, purseR, 4)) ||
          (hasMapDock && rectHit(ar, mapDockR, 6))) {
        arrows.classList.add("compact");
      }
    }
    if (typeof __bus.placeRoofExit === "function") __bus.placeRoofExit();
    if (cashEl && cashEl.children.length && typeof __bus.runPlaceCash === "function") __bus.runPlaceCash();
    if (fxEl && fxEl.children.length && typeof __bus.runPlaceFx === "function") __bus.runPlaceFx();
  } finally {
    fitRunHub.busy = false;
    invalidateHudLayout();
  }
}

function fit() {
  const r = renderer.domElement.getBoundingClientRect();
  canvasRectCache.left = r.left;
  canvasRectCache.top = r.top;
  canvasRectCache.width = r.width || window.innerWidth;
  canvasRectCache.height = r.height || window.innerHeight;
  invalidateHudLayout();
  const cssW = Math.max(1, Math.round(r.width));
  const cssH = Math.max(1, Math.round(r.height));
  camera.aspect = cssW / cssH;
  camera.updateProjectionMatrix();
  fitBuffer(cssW, cssH);
  const nextPortrait = portraitSheet();
  const crossed = sheetPortrait !== null && nextPortrait !== sheetPortrait;
  sheetPortrait = nextPortrait;
  // A chosen place stays put. The opening walk follows the new shape of the
  // screen until the player steps away from it. The open aerial does too.
  if (crossed && __bus.walkMode && !__bus.walkPinned && __bus.walkHome) {
    const moved = Math.hypot(__bus.walkX - __bus.walkHome.x, __bus.walkZ - __bus.walkHome.z);
    if (moved < 0.45) {
      const pose = __bus.walkEntryPose();
      const spot = __bus.walkClear(pose.x, pose.z);
      __bus.walkHome = { x: spot.x, z: spot.z };
      __bus.beginWalkGlide(spot.x, spot.z, pose.yaw, pose.pitch, pose.fov, true);
    }
  } else if (crossed && !__bus.walkMode && !activeZone) __bus.go("air");
  else if (!__bus.walkMode && !activeZone && __bus.airHeld && !__bus.viewGlide) {
    const v = __bus.viewDefault();
    if (v.fov != null && Math.abs(camera.fov - v.fov) > 0.05) {
      camera.fov = v.fov;
      camera.updateProjectionMatrix();
    }
    if (v.dist != null && controls.maxDistance < v.dist + 200) {
      controls.maxDistance = v.dist + 200;
    }
    __bus.aim(v.pos, v.tgt);
  }
  fitCard();
  fitLegend();
  fitDockText();
  focusViewButton();
  fitRunHub();
}

function trackEm(el) {
  const cs = getComputedStyle(el);
  if (cs.letterSpacing === "normal") return "normal";
  const fs = parseFloat(cs.fontSize);
  return fs ? (parseFloat(cs.letterSpacing) / fs) + "em" : "normal";
}

function naturalWidth(el) {
  const cs = getComputedStyle(el);
  const probe = document.createElement("span");
  probe.textContent = el.textContent;
  probe.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;width:max-content;margin:0;padding:0;";
  probe.style.font = cs.font;
  probe.style.letterSpacing = trackEm(el);
  probe.style.textTransform = cs.textTransform;
  el.appendChild(probe);
  const w = probe.offsetWidth;
  probe.remove();
  return w;
}

function fitDockLine(el, room) {
  if (!el) return;
  el.style.fontSize = "";
  if (!(room > 0) || !el.getClientRects().length) return;
  const max = parseFloat(getComputedStyle(el).fontSize);
  const need = naturalWidth(el);
  if (!(max > 0) || need <= room + 1) return;
  const floor = 10;
  let size = Math.max(floor, (max * room) / need);
  el.style.fontSize = size.toFixed(2) + "px";
  const need2 = naturalWidth(el);
  if (need2 > room + 1 && size > floor) {
    size = Math.max(floor, (size * room) / need2);
    el.style.fontSize = size.toFixed(2) + "px";
  }
}

function fitDockPair(row) {
  const label = row.querySelector("label");
  const readout = row.querySelector("#readout");
  if (!label || !readout) return;
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  const room = row.clientWidth;
  if (!(room > 0)) return;
  label.style.fontSize = "";
  readout.style.fontSize = "";
  const a = naturalWidth(label);
  const b = naturalWidth(readout);
  if (a + b + gap <= room + 1) return;
  const budget = Math.max(1, room - gap);
  if (a < budget) {
    fitDockLine(readout, budget - a);
    const b2 = naturalWidth(readout);
    if (a + b2 + gap > room + 1) {
      const scale = budget / (a + b2);
      fitDockLine(label, a * scale);
      fitDockLine(readout, b2 * scale);
    }
    return;
  }
  const scale = budget / (a + b);
  fitDockLine(label, a * scale);
  fitDockLine(readout, b * scale);
}

function fitDockText() {
  const controls = document.getElementById("controls");
  if (!controls || !controls.getClientRects().length) return;
  const gen = ++fitDockGen;
  const run = () => {
    if (gen !== fitDockGen) return;
    if (!controls.getClientRects().length) return;
    const dock = document.getElementById("dock-cut");
    if (dock) {
      dock.querySelectorAll(":scope > .row").forEach(row => {
        const cs = getComputedStyle(row);
        const sideBySide = (cs.display === "flex" || cs.display === "inline-flex") && cs.flexDirection !== "column";
        if (sideBySide && row.querySelector("#readout")) fitDockPair(row);
        else {
          const room = row.clientWidth;
          row.querySelectorAll("label, #readout").forEach(el => fitDockLine(el, room));
        }
      });
    }
    const hint = document.getElementById("hint");
    if (hint && hint.getClientRects().length) fitDockLine(hint, hint.clientWidth);
  };
  run();
  requestAnimationFrame(run);
}

function fitAfterTurn() {
  fit();
  requestAnimationFrame(function () {
    fit();
    requestAnimationFrame(fit);
  });
  setTimeout(fit, 160);
}

function setSettings(open) {
  const layer = document.getElementById("settings-layer");
  const btn = document.getElementById("toggle-settings");
  if (!layer || !btn) return;
  if (open && (__bus.deliveryOn || __bus.walkMode)) open = false;
  const wasOpen = !layer.hidden;
  layer.hidden = !open;
  syncModalBody();
  btn.classList.toggle("on", open);
  btn.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) {
    closeLegend();
    closeCard();
    if (!wasOpen) {
      requestAnimationFrame(() => {
        const entry = document.getElementById("rain-snd") || document.getElementById("settings-back");
        if (entry && !layer.hidden) entry.focus();
      });
    }
  } else if (wasOpen && !__bus.deliveryOn && !__bus.walkMode && !btn.hidden) {
    btn.focus();
  }
}

function getHudObstacleRects(nowMs) {
  const c = getHudObstacleRects.cache || (getHudObstacleRects.cache = { gen: -1, mask: -1, sig: "", at: 0, els: null, rects: [], pool: [] });
  if (!c.els) {
    const els = [];
    const head = document.querySelector("header.panel");
    if (head) els.push(head);
    const ids = ["walk-stick", "run-clock", "run-arrows", "run-fx", "wx-purse", "run-cash", "tools", "run-order", "run-board", "wx-loc", "minimap", "run-prompt", "roof-go"];
    for (let i = 0; i < ids.length; i++) {
      const el = document.getElementById(ids[i]);
      if (el) els.push(el);
    }
    c.els = els;
  }
  let mask = 0;
  for (let i = 0; i < c.els.length; i++) {
    if (!c.els[i].hidden) mask |= (1 << i);
  }
  const sig = (typeof __bus.runPaint === "function" ? ((__bus.runPaint.hub || "") + "|" + (__bus.runPaint.locSig || "") + "|" + (__bus.runPaint.purseSig || "")) : "");
  if (c.gen !== hudLayoutGen || c.mask !== mask || c.sig !== sig || nowMs - c.at > 1500) {
    c.gen = hudLayoutGen;
    c.mask = mask;
    c.sig = sig;
    c.at = nowMs;
    let n = 0;
    for (let i = 0; i < c.els.length; i++) {
      const el = c.els[i];
      if (el.hidden) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      let slot = c.pool[n];
      if (!slot) slot = c.pool[n] = { el: null, left: 0, top: 0, right: 0, bottom: 0 };
      slot.el = el;
      slot.left = r.left;
      slot.top = r.top;
      slot.right = r.right;
      slot.bottom = r.bottom;
      c.rects[n++] = slot;
    }
    c.rects.length = n;
  }
  return c.rects;
}

function placeFloatingPrompt(btn, x, y, z, span) {
  __bus.refreshFigureView();
  const v = placeFloatingPrompt.v || (placeFloatingPrompt.v = new THREE.Vector3());
  const inv = camera.matrixWorldInverse.elements;
  const cz = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
  v.set(x, y, z);
  v.project(camera);
  const facing = cz < 0 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15;
  if (!facing) return false;
  const right = camera.matrixWorld.elements;
  const box = canvasRectCache;
  function pin(sign) {
    v.set(x + right[0] * span * sign, y, z + right[2] * span * sign);
    v.project(camera);
    return {
      x: box.left + (v.x * 0.5 + 0.5) * box.width,
      y: box.top + (-v.y * 0.5 + 0.5) * box.height
    };
  }
  const dimSig = hudLayoutGen + "|" + btn.className + "|" + (btn.getAttribute("aria-label") || "");
  if (!btn._dim || btn._dim.sig !== dimSig) {
    btn._dim = {
      sig: dimSig,
      w: Math.max(42, btn.offsetWidth || 0),
      h: Math.max(42, btn.offsetHeight || 0)
    };
  }
  const w = btn._dim.w;
  const h = btn._dim.h;
  const halfW = w * 0.5, halfH = h * 0.5;
  const ub = uiBounds();
  const minX = ub.left + ub.padL + halfW;
  const maxX = ub.right - ub.padR - halfW;
  const minY = ub.top + ub.padT + halfH;
  const maxY = ub.bottom - ub.padB - halfH;
  function clampPt(pt) {
    return {
      x: Math.max(minX, Math.min(maxX, pt.x)),
      y: Math.max(minY, Math.min(maxY, pt.y))
    };
  }
  const rects = getHudObstacleRects(performance.now());
  function hits(pt) {
    const l = pt.x - halfW, r = pt.x + halfW, t = pt.y - halfH, b = pt.y + halfH;
    for (let i = 0; i < rects.length; i++) {
      const o = rects[i];
      if (o.el === btn || o.el.hidden) continue;
      if (l < o.right && r > o.left && t < o.bottom && b > o.top) return o;
    }
    return null;
  }
  // Beside the entrance, on the side that misses the HUD. If that point is
  // behind a panel, pick the nearest clamped edge that clears other HUD elements.
  let p = clampPt(pin(1));
  if (hits(p)) {
    const other = clampPt(pin(-1));
    if (!hits(other)) p = other;
  }
  for (let pass = 0; pass < 4; pass++) {
    const hit = hits(p);
    if (!hit) break;
    const gap = 8;
    const options = [
      clampPt({ x: hit.left - halfW - gap, y: p.y }),
      clampPt({ x: hit.right + halfW + gap, y: p.y }),
      clampPt({ x: p.x, y: hit.top - halfH - gap }),
      clampPt({ x: p.x, y: hit.bottom + halfH + gap })
    ];
    let best = options[0], bestScore = Infinity;
    for (let i = 0; i < options.length; i++) {
      const cand = options[i];
      const dx = cand.x - p.x, dy = cand.y - p.y;
      const score = dx * dx + dy * dy + (hits(cand) ? 1e6 : 0);
      if (score < bestScore) { bestScore = score; best = cand; }
    }
    p = best;
  }
  p = clampPt(p);
  const rx = Math.round(p.x), ry = Math.round(p.y);
  if (btn._lastX !== rx || btn._lastY !== ry) {
    btn._lastX = rx;
    btn._lastY = ry;
    btn.style.left = rx + "px";
    btn.style.top = ry + "px";
    if (btn.style.bottom) btn.style.bottom = "";
  }
  return true;
}

function hasSeenOnboard() {
  if (onboardSeenMem) return true;
  try { return localStorage.getItem(ONBOARD_STORE_KEY) === "1"; } catch (err) { return false; }
}

function markOnboardSeen() {
  onboardSeenMem = true;
  try { localStorage.setItem(ONBOARD_STORE_KEY, "1"); } catch (err) {}
}

function setOnboard(open) {
  const layer = document.getElementById("onboard-layer");
  if (!layer) return;
  layer.hidden = !open;
  syncModalBody();
  if (open) {
    setSettings(false);
    const goBtn = document.getElementById("onboard-go");
    if (goBtn) goBtn.focus();
  }
}

function finishOnboardAndStart() {
  markOnboardSeen();
  setOnboard(false);
  __bus.beginDelivery();
}

    this.context.expose({
      rebuildRooms: { get: () => rebuildRooms, enumerable: true, configurable: true },
      refreshShadows: { get: () => refreshShadows, enumerable: true, configurable: true },
      syncInteriors: { get: () => syncInteriors, enumerable: true, configurable: true },
      setSection: { get: () => setSection, enumerable: true, configurable: true },
      setFloor: { get: () => setFloor, enumerable: true, configurable: true },
      setCardKicker: { get: () => setCardKicker, enumerable: true, configurable: true },
      portraitSheet: { get: () => portraitSheet, enumerable: true, configurable: true },
      syncModalBody: { get: () => syncModalBody, enumerable: true, configurable: true },
      closeLegend: { get: () => closeLegend, enumerable: true, configurable: true },
      setLegend: { get: () => setLegend, enumerable: true, configurable: true },
      closeCard: { get: () => closeCard, enumerable: true, configurable: true },
      fitCard: { get: () => fitCard, enumerable: true, configurable: true },
      fitLegend: { get: () => fitLegend, enumerable: true, configurable: true },
      showZone: { get: () => showZone, enumerable: true, configurable: true },
      invalidateHudLayout: { get: () => invalidateHudLayout, enumerable: true, configurable: true },
      uiBounds: { get: () => uiBounds, enumerable: true, configurable: true },
      syncWxRef: { get: () => syncWxRef, enumerable: true, configurable: true },
      fitPurse: { get: () => fitPurse, enumerable: true, configurable: true },
      fitMapLoc: { get: () => fitMapLoc, enumerable: true, configurable: true },
      fitRunClock: { get: () => fitRunClock, enumerable: true, configurable: true },
      fitRunCards: { get: () => fitRunCards, enumerable: true, configurable: true },
      fitRunHub: { get: () => fitRunHub, enumerable: true, configurable: true },
      fit: { get: () => fit, enumerable: true, configurable: true },
      fitDockText: { get: () => fitDockText, enumerable: true, configurable: true },
      setSettings: { get: () => setSettings, enumerable: true, configurable: true },
      getHudObstacleRects: { get: () => getHudObstacleRects, enumerable: true, configurable: true },
      placeFloatingPrompt: { get: () => placeFloatingPrompt, enumerable: true, configurable: true },
      hasSeenOnboard: { get: () => hasSeenOnboard, enumerable: true, configurable: true },
      markOnboardSeen: { get: () => markOnboardSeen, enumerable: true, configurable: true },
      setOnboard: { get: () => setOnboard, enumerable: true, configurable: true },
      finishOnboardAndStart: { get: () => finishOnboardAndStart, enumerable: true, configurable: true },
      cutHelper: { get: () => cutHelper, set: (v) => { cutHelper = v; }, enumerable: true, configurable: true },
      roomGeo: { get: () => roomGeo, set: (v) => { roomGeo = v; }, enumerable: true, configurable: true },
      roomMeshes: { get: () => roomMeshes, set: (v) => { roomMeshes = v; }, enumerable: true, configurable: true },
      uiText: { get: () => uiText, set: (v) => { uiText = v; }, enumerable: true, configurable: true },
      activeZone: { get: () => activeZone, set: (v) => { activeZone = v; }, enumerable: true, configurable: true },
      activePick: { get: () => activePick, set: (v) => { activePick = v; }, enumerable: true, configurable: true },
      hudLayoutGen: { get: () => hudLayoutGen, set: (v) => { hudLayoutGen = v; }, enumerable: true, configurable: true },
      canvasRectCache: { get: () => canvasRectCache, set: (v) => { canvasRectCache = v; }, enumerable: true, configurable: true },
      ONBOARD_STORE_KEY: { get: () => ONBOARD_STORE_KEY, set: (v) => { ONBOARD_STORE_KEY = v; }, enumerable: true, configurable: true },
      focusViewButton: { get: () => focusViewButton, enumerable: true, configurable: true },
      fitPurseRoom: { get: () => fitPurseRoom, enumerable: true, configurable: true }
    });
    this._api = {
      rebuildRooms,
      refreshShadows,
      syncInteriors,
      setSection,
      setFloor,
      setCardKicker,
      portraitSheet,
      syncModalBody,
      closeLegend,
      setLegend,
      closeCard,
      fitCard,
      fitLegend,
      showZone,
      invalidateHudLayout,
      uiBounds,
      syncWxRef,
      fitPurse,
      fitMapLoc,
      fitRunClock,
      fitRunCards,
      fitRunHub,
      fit,
      fitDockText,
      setSettings,
      getHudObstacleRects,
      placeFloatingPrompt,
      hasSeenOnboard,
      markOnboardSeen,
      setOnboard,
      finishOnboardAndStart
    };
    Object.defineProperties(this, {
      cutHelper: { get: () => cutHelper, set: (v) => { cutHelper = v; }, enumerable: true, configurable: true },
      roomGeo: { get: () => roomGeo, set: (v) => { roomGeo = v; }, enumerable: true, configurable: true },
      roomMeshes: { get: () => roomMeshes, set: (v) => { roomMeshes = v; }, enumerable: true, configurable: true },
      uiText: { get: () => uiText, set: (v) => { uiText = v; }, enumerable: true, configurable: true },
      activeZone: { get: () => activeZone, set: (v) => { activeZone = v; }, enumerable: true, configurable: true },
      activePick: { get: () => activePick, set: (v) => { activePick = v; }, enumerable: true, configurable: true },
      hudLayoutGen: { get: () => hudLayoutGen, set: (v) => { hudLayoutGen = v; }, enumerable: true, configurable: true },
      canvasRectCache: { get: () => canvasRectCache, set: (v) => { canvasRectCache = v; }, enumerable: true, configurable: true },
      ONBOARD_STORE_KEY: { get: () => ONBOARD_STORE_KEY, set: (v) => { ONBOARD_STORE_KEY = v; }, enumerable: true, configurable: true }
    });

    this._stages = [
      // Stage 0
      () => {

cutHelper = new THREE.Mesh(
  new THREE.PlaneGeometry(SITE_W, MAX_F * FLOOR_H),
  new THREE.MeshBasicMaterial({ color: PALETTE.paper, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false })
);
cutHelper.position.set(SITE_W / 2, MAX_F * FLOOR_H / 2, 70);
scene.add(cutHelper);

roomGeo = null;
roomMeshes = {};
dummy = null;
roomsBuilt = false;
document.getElementById("count").textContent = __bus.massCount;
const statFootEl = document.getElementById("stat-foot-val");
if (statFootEl) statFootEl.textContent = SITE_W + " × " + SITE_D + " m";
const statAreaEl = document.getElementById("stat-area-val");
if (statAreaEl) statAreaEl.textContent = Number(((SITE_W * SITE_D) / 10000).toFixed(2)) + " ha";
document.querySelectorAll("#legend .swatch[data-use]").forEach(row => {
  const useKey = row.getAttribute("data-use");
  const sw = row.querySelector("i");
  if (sw && USES[useKey] && typeof USES[useKey].color === "number") {
    sw.style.background = "#" + (USES[useKey].color >>> 0).toString(16).padStart(6, "0");
  }
});

uiText = { cutOff: "", cutOn: "" };
fitDockGen = 0;
const floorEl = document.getElementById("floor");
if (floorEl) {
  floorEl.max = String(MAX_F);
  floorEl.value = String(MAX_F);
}
setSection(1);
setFloor(MAX_F);
document.getElementById("section").value = 100;

document.getElementById("section").addEventListener("input", e => setSection(e.target.value / 100));
document.getElementById("floor").addEventListener("input", e => setFloor(+e.target.value));

activeZone = null;
activePick = null;
      },
      // Stage 1
      () => {
fitCardGen = 0;
document.querySelectorAll("[data-zone]").forEach(b => b.onclick = () => {
  if (portraitSheet()) closeLegend();
  showZone(b.dataset.zone);
});
      },
      // Stage 2
      () => {

sheetPortrait = null;
// Keep the delivery HUD inside the frame. The arrow icons stay on the slot
// line, and the row moves into the gap beside the map when centering would
// cover the board. Called on resize and when the buttons or the arrow count change.
hudLayoutGen = 1;
canvasRectCache = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
addEventListener("resize", fit);
addEventListener("orientationchange", fitAfterTurn);
if (window.visualViewport) visualViewport.addEventListener("resize", fit);
document.addEventListener("titles-dismissed", function () {
  requestAnimationFrame(function () { fitRunHub(); });
});
fit();
document.getElementById("toggle-legend").onclick = () => {
  dismissTitles();
  setLegend(document.getElementById("legend-layer").hidden);
};
document.getElementById("legend-scrim").onclick = () => setLegend(false);
document.getElementById("toggle-settings").onclick = () => {
  if (__bus.deliveryOn || __bus.walkMode) return;
  setSettings(document.getElementById("settings-layer").hidden);
};
document.getElementById("settings-scrim").onclick = () => setSettings(false);
document.getElementById("settings-back").onclick = () => setSettings(false);
document.getElementById("close-card").onclick = () => closeCard();
document.addEventListener("click", function (e) {
  const el = e.target && e.target.closest ? e.target.closest("#tools button, #settings-panel button, #settings-panel .switch, #legend-layer button, #card .close, #run-sheet button") : null;
  if (!el || el.disabled) return;
  if (el.classList.contains("switch") && el.querySelector("#rain-snd")) return;
  const isBack = el.id === "settings-back" || el.id === "close-card" || el.id === "run-sheet-menu";
  __bus.playRunSfx("ui", isBack ? "back" : "tap");
});
      },
      // Stage 3
      () => {
__bus.placeSun(__bus.stepSky.clock);
__bus.shadowWarm = 2;
      },
      // Stage 4
      () => {
ONBOARD_STORE_KEY = "kwc_onboard_seen";
onboardSeenMem = false;
(function wireOnboard() {
  const goBtn = document.getElementById("onboard-go");
  const scrim = document.getElementById("onboard-scrim");
  if (goBtn) goBtn.onclick = (e) => {
    e.preventDefault();
    finishOnboardAndStart();
    e.currentTarget.blur();
  };
  if (scrim) scrim.onclick = () => finishOnboardAndStart();
  window.addEventListener("keydown", (e) => {
    const layer = document.getElementById("onboard-layer");
    if (!layer || layer.hidden) return;
    if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
      e.preventDefault();
      finishOnboardAndStart();
    }
  });
})();
document.getElementById("start").onclick = (e) => {
  dismissTitles();
  if (!hasSeenOnboard()) setOnboard(true);
  else __bus.beginDelivery();
  e.currentTarget.blur();
};
      }
    ];

    return this;
  }

  runStage(index) {
    if (!this._initialized) this.init();
    const stage = this._stages[index];
    if (stage) stage();
  }

  rebuildRooms(...args) {
    if (!this._initialized) this.init();
    return this._api.rebuildRooms(...args);
  }

  refreshShadows(...args) {
    if (!this._initialized) this.init();
    return this._api.refreshShadows(...args);
  }

  syncInteriors(...args) {
    if (!this._initialized) this.init();
    return this._api.syncInteriors(...args);
  }

  setSection(...args) {
    if (!this._initialized) this.init();
    return this._api.setSection(...args);
  }

  setFloor(...args) {
    if (!this._initialized) this.init();
    return this._api.setFloor(...args);
  }

  setCardKicker(...args) {
    if (!this._initialized) this.init();
    return this._api.setCardKicker(...args);
  }

  portraitSheet(...args) {
    if (!this._initialized) this.init();
    return this._api.portraitSheet(...args);
  }

  syncModalBody(...args) {
    if (!this._initialized) this.init();
    return this._api.syncModalBody(...args);
  }

  closeLegend(...args) {
    if (!this._initialized) this.init();
    return this._api.closeLegend(...args);
  }

  setLegend(...args) {
    if (!this._initialized) this.init();
    return this._api.setLegend(...args);
  }

  closeCard(...args) {
    if (!this._initialized) this.init();
    return this._api.closeCard(...args);
  }

  fitCard(...args) {
    if (!this._initialized) this.init();
    return this._api.fitCard(...args);
  }

  fitLegend(...args) {
    if (!this._initialized) this.init();
    return this._api.fitLegend(...args);
  }

  showZone(...args) {
    if (!this._initialized) this.init();
    return this._api.showZone(...args);
  }

  invalidateHudLayout(...args) {
    if (!this._initialized) this.init();
    return this._api.invalidateHudLayout(...args);
  }

  uiBounds(...args) {
    if (!this._initialized) this.init();
    return this._api.uiBounds(...args);
  }

  syncWxRef(...args) {
    if (!this._initialized) this.init();
    return this._api.syncWxRef(...args);
  }

  fitPurse(...args) {
    if (!this._initialized) this.init();
    return this._api.fitPurse(...args);
  }

  fitMapLoc(...args) {
    if (!this._initialized) this.init();
    return this._api.fitMapLoc(...args);
  }

  fitRunClock(...args) {
    if (!this._initialized) this.init();
    return this._api.fitRunClock(...args);
  }

  fitRunCards(...args) {
    if (!this._initialized) this.init();
    return this._api.fitRunCards(...args);
  }

  fitRunHub(...args) {
    if (!this._initialized) this.init();
    return this._api.fitRunHub(...args);
  }

  fit(...args) {
    if (!this._initialized) this.init();
    return this._api.fit(...args);
  }

  fitDockText(...args) {
    if (!this._initialized) this.init();
    return this._api.fitDockText(...args);
  }

  setSettings(...args) {
    if (!this._initialized) this.init();
    return this._api.setSettings(...args);
  }

  getHudObstacleRects(...args) {
    if (!this._initialized) this.init();
    return this._api.getHudObstacleRects(...args);
  }

  placeFloatingPrompt(...args) {
    if (!this._initialized) this.init();
    return this._api.placeFloatingPrompt(...args);
  }

  hasSeenOnboard(...args) {
    if (!this._initialized) this.init();
    return this._api.hasSeenOnboard(...args);
  }

  markOnboardSeen(...args) {
    if (!this._initialized) this.init();
    return this._api.markOnboardSeen(...args);
  }

  setOnboard(...args) {
    if (!this._initialized) this.init();
    return this._api.setOnboard(...args);
  }

  finishOnboardAndStart(...args) {
    if (!this._initialized) this.init();
    return this._api.finishOnboardAndStart(...args);
  }
}
