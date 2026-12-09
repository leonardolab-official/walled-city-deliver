// Multilingual localization service (Cantonese zh-HK, English en, Japanese ja), DOM data-i18n binder, and landmark/place card text formatters.

import { FLOOR_H } from "../config/CityConstants.js";
import { BOOT_STRINGS as BOOT } from "../core/BootManager.js";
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
  else if (u.rooms && u.floors && u.w) meta.textContent = u.floors + " × " + FLOOR_H + " m · " + u.w.toFixed(1) + " × " + u.d.toFixed(1) + " m";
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
  const placeTitle = (typeof BOOT !== "undefined" && BOOT[next === "ja" ? "ja" : "zh"]) ? BOOT[next === "ja" ? "ja" : "zh"].title : "城寨快遞";
  const subTitle = (typeof BOOT !== "undefined" && BOOT[next] && BOOT[next].sub) ? BOOT[next].sub : "Walled City Express";
  if (bootTitle) bootTitle.textContent = placeTitle;
  if (bootSub) bootSub.textContent = subTitle;
  document.title = placeTitle + " — " + subTitle;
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
I18N = {
  zh: {
    title: "九龍城寨",
    keyBtn: "圖例",
    legendKicker: "剖面用色", legendTitle: "切開嗰一面",
    useHome: "住戶，成日一間房住幾個人", useFactory: "山寨廠 — 塑膠、製衣、五金", useFood: "食品工場 — 麵、魚蛋、燒味",
    useClinic: "無牌診所或者牙醫", useSchool: "學堂、幼稚園、教會課室", useTemple: "廟宇、神廳、街坊會",
    useShop: "舖頭、麻雀館、食肆", useService: "樓梯、走廊、水房、貨倉",
    legendNote: "分區跟返本書啲章節。色物語：底層唔見天日，全靠唔同色溫嘅光管。鳥籠物語：有光嘅窗多數包喺連續伸出嚟嘅鐵網花籠入面，一個花籠橫跨同一層幾隻窗，玻璃喺鐵網入面。露台有淺有深、生鏽、蓋帆布同晾滿衫。多數頂頭蓋住塊舊鐵皮，玻璃前面仲有鐵窗花。北面最長最深；大約一米闊嘅窄巷只係伸出一截，兩邊唔會掂到；暗核就完全冇。すきま物語：大約一米嘅樓隙，有滴水同垃圾網。生活物語：大井用到一九五〇年代先封，之後靠八條市政水喉，食水要人擔上樓。地下舖頭跟約一九八七年嘅相整出嚟，唔係逐間測繪。舖頭隔籬跟返一九八七年嘅相留返條窄樓梯：石屎級、摺埋一邊嘅鐵閘、一盞燈膽，紅紙寫「出入」同「平安」，唔寫門牌。相入面西城路將牙科招牌疊滿成條街，光明街係魚蛋、麵廠同燒味，龍津路呢個時期多數係士多同家庭工場，龍津道留低麻雀館、藥舖同食肆，一米左右嘅橫巷多數得一道鐵閘。城寨入面嘅招牌寫喺舖面牆上；外面東頭村道、東正道同賈炳達道，啲舖頭就將刀牌伸出馬路，大細唔同，疏密亦唔齊，只寫行當，唔寫冇測繪嘅舖名。涼茶舖擺大金屬茶壺，藥房成幅牆都係抽屜，麵廠冇窗、檯面鋪滿麵粉，燒味吊喺爐前，麻雀同牌九掛布簾。天台跟一九八〇年代尾嘅相：鍍鋅圓水箱同魚骨天線擺滿天台，仲有鐵皮屋同晾衫架。部分巷牆外搭咗竹棚，窄巷唔會頂住行路。橫巷路面係磨蝕爆裂嘅濕石屎，有補丁同水漬，貼牆有條水渠。巷牆貼滿街招：牙科、吉屋出租、跌打、涼茶、通渠、魚蛋、錄影帶，一層疊一層，邊位撕爛晒，同樣只寫行當。窄巷一樓底用石屎、木板或者鐵皮分段封起，日光只係喺路口落嚟；頭頂係水喉、電線、滴水同唔同色溫嘅光管，未封嘅罅位拉住垃圾網。闊街只係高處拉線，一樓底掛幾支光管，牆邊間唔中擺膠盆、木箱同膠凳，唔會阻住中間條路。街上啲人跟返同期巷照：背心、短袖、膠拖鞋、膠袋、菜籃、擔挑同水桶，落雨先會開遮，人數唔代表統計。外面東頭村道、東正道同賈炳達道靠城寨嗰邊亦都有人行。書入面全景有入緊航道嘅廣體客機，外圍馬路有奶油紅雙層巴士同市區車；呢個模型都有架放咗起落架嘅廣體客機低飛過南面天台，向東入航道，淨係跟當年塗裝，唔寫航空公司名。東頭村道北面同其餘外牆加上窗式冷氣機、竹升、直落水喉同鐵窗花，北面招牌最密；暗巷就唔會有冷氣機。",
    cardKicker: "地點", cardTitle: "城寨", cardBody: "拉畫面轉角度，滾輪縮放。撳一棟樓，睇吓佢有幾多層同埋地下做邊行。",
    statFoot: "矩形城廓", statArea: "面積", statCensus: "一九八七年調查", statPeak: "報導高峰（通常計埋西頭村）",
    statCap: "航道同屋脊", statCapVal: "航道約 45 米，屋脊約 35 米", statLifts: "全城𨋢", statLiftsVal: "大約三部", statMass: "模型樓宇",
    sectionLabel: "東西剖面", floorLabel: "樓層切面", zonesLabel: "分區", viewsLabel: "視角",
    tabCut: "剖面", tabPlaces: "視角", tabSettings: "設定", tabView: "視角", tabAir: "天氣",
    langLabel: "語言",
    todLabel: "時段", todAuto: "自動", todDay: "日頭", todSunset: "黃昏", wxAuto: "自動",
    airLabel: "自動輪轉", airNote: "日夜會自動輪轉，天氣亦會自己變。天一黑，橫巷啲燈、窗同舖頭就會自己著燈。",
    wxHaze: "多雲", wxRain: "落雨", wxClear: "好天",
    todNight: "夜晚", todDawn: "天光", todMorning: "朝早", todNoon: "中午", todAfternoon: "下晝", todDusk: "黃昏",
    viewAir: "睇全景", viewStreet: "龍津路", viewBook: "書中剖面", viewYamen: "衙門", viewLion: "獅子山",
    sfxBtn: "音效", bgmBtn: "背景音樂", capBtn: "啟德航道", widthBtn: "二百一十米邊界",
    cutLabel: "剖面位置", hint: "拉畫面轉角度 · 滾輪縮放 · 撳樓宇睇資料 · 1 睇全景",
    startBtn: "撳一下入城",
    onboardTitle: "入城開工指南", onboardS1Title: "搵開門舖頭接單", onboardS1Body: "行近有燈光嘅舖頭，按 F（或撳畫面掣）拎貨開單。", onboardS2Title: "跟住箭嘴同地圖行", onboardS2Body: "用 WASD / 方向鍵（或左下角搖桿）移動，拖曳畫面轉方向。", onboardS3Title: "趕喺收工前送達", onboardS3Body: "送到目標舖頭賺工錢同加時；行近開門樓梯可按 E 上天台抄捷徑。", onboardGo: "開工！",
    runClockLabel: "距離收工",
    mapLabel: "地圖",
    enterBtn: "上天台",
    exitBtn: "落樓",
    backBtn: "返回",
    closeBtn: "關閉",
    moveLabel: "移動",
    hintWalk: "拉畫面周圍望 · W A S D 行路 · Shift 跑快啲",
    cutOff: "未切開", cutOn: "留返北面，切口向南",
    yamenMeta: "北面係兩層青年中心，東面老人中心留咗兩個天井，西面係八層義學大樓，南端係衙門閘樓。",
    templeMeta: "一九五一年起嘅廟廳，門口向南，天井上面拉咗鐵網",
    places: { west: "西城路", well: "大井街", loyan: "老人街", kwong: "光明街", shing: "龍城路", szkung: "社公街", chun: "龍津路", lane: "龍津橫巷", tsun: "龍津道", yamen: "九龍巡檢司衙署", temple: "天后廟", core: "寨入面" },
    labels: {
      labCap: "啟德航道 · 約 45 米", labWestEdge: "西界  0米", labWidth: "東西  210米", labEastEdge: "東界  210米"
    },
    chapters: { life: "生活故事", colour: "色彩故事", cage: "鳥籠故事", enter: "入城", panorama: "生活復原", gap: "縫隙故事", altar: "社壇" },
    notes: {
      west: "西城路主軸，北口對正東頭村道，係最易搵嘅入口。城寨入面無牌牙醫過百間，招牌沿住呢條街疊到高一高。相入面更密嗰排喺城外：一九八七年格雷格・吉拉德同薩德比都喺東頭村道影到北面外牆啲牙醫舖。香港唔承認呢啲牌照。西城路係城內唯一有意譯英文名嘅街，檔案叫 West City Road，其餘都係測量圖同展板嘅音譯。",
      well: "大井街仲老過城寨，因為有一口大井而改名，係城內主要食水來源。一九二〇至三〇年代霍亂封井冇封到佢，一直用到一九五〇年代先封，之後靠八條市政水喉頂上。一九八七年模型入面仲留低原來嘅麻石井欄，入面係五十年代封死嘅石屎，街面可以行過，唔係仲打到水嘅井。八條係數目，實際位置冇測繪，模型只係喺北面行人路擺八個街喉做記號。英文叫 Tai Chang Street。生活物語講嘅係唔係全日有水：靠水桶、浴缸儲水，仲要畀錢請人擔水上樓。",
      loyan: "老人街，英文 Lo Yan Street。南口喺龍津道一一二號同一一四號之間，一九五〇年代初先有。呢條街喺城南，唔係衙署天井東邊。安老院同後來嘅老人中心、青少年中心係衙署嗰一組，一九九三年留低嘅係衙署，唔係周圍啲唐樓。",
      kwong: "城寨入面最暗嘅巷。魯金記過：檔口要點蠟燭畀人認路，所以叫光明街；英文展板叫 Kwong Ming Street。後來食品工場集中喺度，魚蛋、麵廠同燒味都喺呢條街。色物語：下層唔見天日，光管色溫各有唔同，切開先睇到五光十色。",
      shing: "舊東門一線，同東正道平行，北口開向東頭村道。街坊叫佢龍城路，龍城即係寨城簡稱，英文檔案叫 Lung Shing Road。南口夾喺龍津路同龍津道之間、益華樓同東南樓入面，城外睇唔到。鳥籠物語就係鐵窗花、晾衫同伸出橫巷嘅花籠露台。",
      szkung: "社公街因為社壇而改名。測量圖英文寫 SZ KUNG ST，所以用 Sz Kung Street；維基百科嘅 Si Kung 係另一種拼法。圖上面條線係示意，唔係測繪中線。",
      chun: "城寨最老嘅街，東西走向，對準城東、後來埋喺啟德地底嘅龍津石橋，唔係南門。街冊英文寫 Lung Chun Avenue，用嚟同埋一九五一年先開嘅龍津道分開。龍津義學係衙署以外另一座清代建築，就喺呢條街。去到一九八七年，原址已經變咗唐樓義學大樓。街坊福利會張圖將呢棟樓畫喺衙署西邊，模型亦跟返嗰張圖擺。",
      tsun: "拆咗南面城基之後，一九五一年樓宇之間夾出嚟嘅路，特登用「道」字同龍津路分開，取「聚龍通津」意思。魯金記過麻雀館、牌九、番攤、狗肉檔、煙館都集中喺呢度。英文叫 Lung Tsun Road。",
      lane: "龍津路嘅支巷，街冊叫龍津橫巷。すきま物語：大約一米闊嘅罅位、滴水喉管、樓與樓之間嘅垃圾網，同埋唔落地嘅通道。",
      yamen: "九龍巡檢司衙署，城寨唯一留到清拆嘅清代建築。單層三進兩院：前進兩邊係耳房，中進係公堂，後進係官邸。青磚、麻石柱礎，柱同山牆承檩，屋頂係素燒筒瓦同布瓦。街坊福利會張圖上面呢塊地係實心嘅：北面成塊係青年中心，東面係老人中心，西面係義學大樓，模型跟返張圖填滿，唔再留空天井；南端就跟圖留返衙門閘樓，門口向南街。一八九九年之後做過安老院、學校同診所。呢度間學校係廣蔭院學額，唔係龍津義學。約一九〇六年石門額刻咗 ALMSHOUSE；廣蔭院一九六九年搬去鑽石山，呢幾個字去到一九八七年仲喺度。公園一九九五年先寫嘅門聯呢幅圖唔放。後期相入面，天井上面拉咗張網，接住唐樓掟落嚟嘅垃圾。一八〇二年嗰兩門炮見於二十世紀初嘅相，一九九六年修復後放返入口兩邊；呢幅一九八七年嘅圖唔會放返落去。老人中心仲係一九七九年嗰棟兩層石屎屋，輪廓大過四千八百平方呎實用樓面，入面留兩個天井；青年中心係北面兩層樓；義學大樓係西面八層唐樓。一九九三年留低嘅係衙署，唔係呢幾座。",
      temple: "城寨呢間天后廟係一九五一年起嘅。海邊間舊廟清拆咗之後，街坊將神像搬入嚟，廟廳放喺城東北、光明街以西，青磚素燒瓦頂，門口向南。行入廟門要經過一條又濕又窄嘅巷；門同街之間有個細天井，上面張鐵網接住樓上掟落嚟嘅垃圾，網眼間唔中透少少天光。門前擺一個香爐，神像放喺廳入面唔出街。天后廟後街係通去光明街嘅橫巷。城邊原本仲有座福德祠，位置冇測落張圖度，模型唔另外起。間廟同城寨一齊清拆，天后像之後搬咗去打鼓嶺道九龍城天后會。生活復元パノラマ將神廳同廚房畫埋同一帶。",
      core: "呢棟樓唔貼有街名嘅街。書入面嘅暗核都係住戶同工場，地下多數淨係一道門。街名只會留畀真正開向嗰條街嘅舖頭。"
    }
  },
  en: {
    title: "Kowloon Walled City",
    keyBtn: "Legend",
    legendKicker: "Section colours", legendTitle: "What the cut face means",
    useHome: "Dwelling, often one room for several people", useFactory: "Workshop — plastic, garment, metal", useFood: "Food works — noodles, fish balls, roast meat",
    useClinic: "Unlicensed clinic or dentist", useSchool: "School, kindergarten, church room", useTemple: "Temple, shrine, association hall",
    useShop: "Shop, mahjong, eating house", useService: "Stair, corridor, water room, store",
    legendNote: "Zones follow the book’s chapter headings, kept in Japanese as printed. 色物語: no sun downstairs, fluorescent tubes of different colour temperatures. 鳥籠物語: lit windows sit inside continuous cantilevered wire-mesh balconies, the glass behind the mesh. A flower cage runs across several windows on the same floor. The balconies are shallow, deep, rusted, tarp-covered or hung with laundry. Most of them carry a weathered metal sheet for a roof, and a bar guard sits on the window behind the mesh. The north front carries the longest and the deepest. A lane about a metre wide gets only a short projection, so the two sides do not meet. The dark core has none. すきま物語: metre-wide gaps, drip, refuse nets. 生活物語: the great well lasted until the 1950s, then eight municipal pipes, and water carried upstairs. Ground floors follow photographs from about 1987. They are not a shop-by-shop survey. Where that floor is shops, a narrow stair stands beside them, as on the 1987 fronts: steep concrete steps, a collapsible gate folded to one jamb, a bare bulb, and red paper reading 出入 and 平安. No house number. In the photographs, dental signs stack on West City Road. Kwong Ming Street is fish balls, noodle works and roast meat. Lung Chun Avenue by then was groceries and family workshops. Lung Tsun Road still has mahjong, dispensaries and cooked food. A lane about a metre wide is mostly a metal gate. Inside the walls the sign is painted on the shop. Outside, on Tung Tau Tsuen Road, Tung Tsing Road and Carpenter Road, blade signs project over the pavement: boards of different sizes, set at irregular intervals. They name the trade, not an unsurveyed shop. Herbal shops keep large metal urns, a dispensary is a wall of drawers, noodle rooms have no window and flour on the table, roast meat hangs in front of the furnace, and mahjong and pai kau keep a cloth across the door. Roofs follow late-1980s photographs: galvanized tanks and fishbone aerials stand on the roof face, with zinc huts and washing lines. Bamboo scaffolds stand off some alley walls and stay out of the metre lanes. Alleys are worn wet concrete, cracked, patched and pooled, with a channel along one wall. The walls carry the handbills in the photographs, pasted at random and in layers: dentists, rooms to let, dit da, herbal tea, drains, fish balls, video. They name the trade. No shop name. On a narrow lane the first floor closes in stretches of concrete, boards or zinc, so daylight comes in at the crossings. Pipes, cables, drips and fluorescent tubes of different colour temperatures run under that ceiling, and refuse nets cross the open gaps. Wider streets keep a high cable, a few tubes under the first floor, and the odd basin, crate or plastic stool against the wall, clear of the walking line. People in the alleys follow the same photographs: singlets, short sleeves, rubber slippers, plastic bags, baskets, a shoulder pole and buckets. Umbrellas open only in the rain. They are not a count of residents. A few also walk the building side of Tung Tau Tsuen Road, Tung Tsing Road and Carpenter Road. The book’s panorama puts a widebody on the flight path and cream-and-red buses on the outer roads. This model flies one widebody low over the south roofs, gear down, eastbound on the approach, in period colours and with no airline name. The outer roads keep the cream-and-red buses and city traffic, in livery only. Window units, bamboo poles, downpipes and cage grilles follow the same photographs and sit on the outer faces, densest on the north front. The dark alleys do not grow air-conditioners.",
    cardKicker: "Site", cardTitle: "The city", cardBody: "Drag to orbit. Scroll to walk the scale. Click a block to read its storeys and the ground-floor trade.",
    statFoot: "Rectangular wall", statArea: "Area", statCensus: "1987 survey", statPeak: "Reported peak, often with Sai Tau Tsuen",
    statCap: "Flight path and roofs", statCapVal: "flight path ~45 m, roofs ~35 m", statLifts: "Lifts in the whole city", statLiftsVal: "about three", statMass: "Masses in this model",
    sectionLabel: "East–west section", floorLabel: "Floor clip", zonesLabel: "Zones", viewsLabel: "Views",
    tabCut: "Cut", tabPlaces: "View", tabSettings: "Settings", tabView: "View", tabAir: "Weather",
    langLabel: "Languages",
    todLabel: "Time", todAuto: "Auto", todDay: "Day", todSunset: "Sunset", wxAuto: "Auto",
    airLabel: "On its own", airNote: "Day turns into night on its own, and the weather changes without a switch. Lamps, windows and shop fronts come on as it gets dark.",
    wxHaze: "Cloudy", wxRain: "Rain", wxClear: "Clear",
    todNight: "Night", todDawn: "Dawn", todMorning: "Morning", todNoon: "Noon", todAfternoon: "Afternoon", todDusk: "Dusk",
    viewAir: "Aerial", viewStreet: "Lung Chun Avenue", viewBook: "Book cut", viewYamen: "Yamen", viewLion: "Lion Rock",
    sfxBtn: "Sound effects", bgmBtn: "Background music", capBtn: "Kai Tak flight path", widthBtn: "210 m edges",
    cutLabel: "Cut position", hint: "drag orbit · scroll zoom · click a mass · 1 aerial",
    startBtn: "Tap to enter",
    onboardTitle: "First-Shift Briefing", onboardS1Title: "Pick up your first parcel", onboardS1Body: "Walk up to any lit shopfront and press F (or tap the prompt) to accept an order.", onboardS2Title: "Follow the arrow & minimap", onboardS2Body: "Move with WASD / Arrow keys (or the bottom-left thumbstick) and drag to look around.", onboardS3Title: "Deliver before the shift ends", onboardS3Body: "Drop off parcels to earn cash and bonus time; press E at open stairs for rooftop shortcuts.", onboardGo: "Start Shift",
    runClockLabel: "SHIFT ENDS IN",
    mapLabel: "Map",
    enterBtn: "Roof",
    exitBtn: "Exit",
    backBtn: "Back",
    closeBtn: "Close",
    moveLabel: "Move",
    hintWalk: "Drag to look · W A S D walks · Shift is quicker",
    cutOff: "no cut", cutOn: "keeping the north side, cut faces south",
    yamenMeta: "Youth centre across the north, old people's centre with two light wells on the east, eight-storey 義學大樓 on the west, yamen gate at the south.",
    templeMeta: "1951 hall, door to the south, a net over the court",
    places: { west: "West City Road", well: "Tai Chang Street", loyan: "Lo Yan Street", kwong: "Kwong Ming Street", shing: "Lung Shing Road", szkung: "Sz Kung Street", chun: "Lung Chun Avenue", lane: "Lung Chun Lane", tsun: "Lung Tsun Road", yamen: "Kowloon assistant magistrate's yamen", temple: "Tin Hau Temple", core: "Interior" },
    labels: {
      labCap: "Kai Tak flight path · about 45 m", labWestEdge: "west edge  0 m", labWidth: "east–west  210 m", labEastEdge: "east edge  210 m"
    },
    chapters: { life: "Daily life", colour: "Colour", cage: "Birdcages", enter: "The approach", panorama: "Restored life", gap: "The gaps", altar: "Shrine" },
    notes: {
      west: "West wall line. Its north end is the easiest entrance off Tung Tau Tsuen Road. More than a hundred unlicensed dentists stacked signs along this street. The denser row in the photographs is outside the city: in 1987 both Greg Girard and Andrew Suddaby shot dentist shops on the north front from Tung Tau Tsuen Road. Hong Kong did not recognise the licences. 西城路 is the only internal street whose English name is a translation, West City Road. The others keep the romanizations on the sheet and the plaques.",
      well: "大井街 is older than the walled city and is named for the great well, the city’s main source. The cholera sealing of wells in the 1920s and 1930s did not close this one. It lasted until the 1950s, then eight municipal pipes replaced it. In this 1987 view the old granite curb is still in the lane, and the concrete plug of the 1950s fills it. The street walks over that plug. It is not a well still in use. Eight is a count. The positions are not mapped, so the model marks the count with eight street taps on the north pavement. The English name is Tai Chang Street. The life chapter is about water that did not run all day: buckets, stored bathtubs, and carriers paid to haul it upstairs.",
      loyan: "Lo Yan Street. Its south mouth opens on Lung Tsun Road between nos 112 and 114, and the street dates from the early 1950s. It lies in the south of the city, not on the east side of the yamen court. The almshouse, and later the old people’s centre and the youth centre, were the yamen compound. What was kept in 1993 was the yamen, not the tenements around it.",
      kwong: "The darkest alley. Lu Jin records candle-lit stalls for people finding their way, hence 光明街; the park plaque gives Kwong Ming Street. Later the food works concentrated here: fish balls, noodle works and roast meat. 色物語: no sun downstairs, so tubes of different colour temperatures make the cut a patchwork.",
      shing: "Old east-gate line, parallel to Tung Tsing Road, its north end opening on Tung Tau Tsuen Road. Residents called it 龍城路, 龍城 being the short name of the city; archives give Lung Shing Road. The south mouth sits between Lung Chun Avenue and Lung Tsun Road, hidden between 益華樓 and 東南樓. 鳥籠物語 is the cage-balcony chapter.",
      szkung: "社公街 is named for the she altar, 社壇. The sheet prints SZ KUNG ST, so the English name here is Sz Kung Street. Wikipedia’s Si Kung is the other spelling. The line drawn is diagrammatic, not a surveyed centreline.",
      chun: "Oldest internal street, running east–west toward the Lung Tsun Stone Bridge east of the city, later buried under Kai Tak. It is not the south gate. Street lists give Lung Chun Avenue, distinct from Lung Tsun Road, which was cut in 1951. 龍津義學 was the other Qing building, on this street and distinct from the yamen. By 1987 the site was the tenement 義學大樓. The Kai Fong sheet draws that block along the west side of the yamen compound, and the model places it there.",
      tsun: "Opened in 1951 on the demolished south wall, named 龍津道 — a 道, not a 路 — for 聚龍通津, to distinguish it from Lung Chun Avenue. Lu Jin places mahjong, pai kau, fan-tan, dog-meat stalls and opium dens here. The English name is Lung Tsun Road.",
      lane: "Lung Chun Lane, recorded as 龍津橫巷, a branch of Lung Chun Avenue. すきま物語: metre-wide slits, dripping pipes, refuse nets, and routes that never touch the ground.",
      yamen: "Yamen of the Kowloon assistant magistrate, the only Qing building to survive until demolition. One storey, three halls and two courts: ear rooms flank the front hall, the middle hall was the public court, and the rear hall the residence. Grey brick and granite bases. Columns and gable walls carry the purlins, under a roof of unglazed barrel tiles and flat tiles. On the Kai Fong sheet this ground is a solid plate: the youth centre across the north, the old people's centre on the east, and 義學大樓 on the west. The model fills that plate, and does not leave an empty court. After 1899 it was an almshouse, a school and a clinic. That school belonged to 廣蔭院, and it is not 龍津義學. About 1906 the stone lintel was cut with ALMSHOUSE. The home, later called 廣蔭院, left for Diamond Hill in 1969; the letters were still on the gate in 1987. The Kai Fong sheet draws that gatehouse at the south end of the school, opening onto the street, and the model sets it there. The couplets beside the gate were written for the park in 1995, so they are not here. Late photographs show a wire net over the courts, holding refuse thrown from the towers. Two muzzle-loading cannon dated 1802 appear in early-twentieth-century photographs and again beside the entrance after the 1996 restoration. This 1987 view does not put them back. The old people's centre is still the 1979 two-storey cement block. The sheet's outline is larger than the 4,800 sq ft of usable floor, and two light wells sit inside it. The youth centre is the two-storey north plate. 義學大樓 is the eight-storey tenement on the west. What was kept in 1993 was the yamen, not these blocks.",
      temple: "The Tin Hau temple inside the Walled City was built in 1951, after an older hall by the shore was cleared and the image was brought in. It stands in the north-east, west of 光明街: one grey-brick hall, unglazed tiles, door to the south. A wet ginnel leads to the gate. Between the door and the street is a small court. Wire netting over it holds the rubbish thrown from the windows, and a little daylight comes through the mesh. One incense burner stands in front of the door. The image is inside the hall, not in the street. 天后廟後街 is the side lane toward Kwong Ming Street. A Fuk Tak shrine stood at the edge of the city. Its site is not fixed on this plan, so the model does not add a second hall. The temple was cleared with the city; the image later stood with the Kowloon City Tin Hau Association on Tak Ku Ling Road. The panorama sets shrines beside kitchens.",
      core: "This block does not front a named street. In the book the dark core is dwellings and workshops, and the ground is often only a door. A street name is kept for the shops that open onto that street."
    }
  },
  ja: {
    title: "九龍城砦",
    keyBtn: "凡例",
    legendKicker: "断面の色", legendTitle: "切り口の意味",
    useHome: "住居。一部屋に数人ということも", useFactory: "工場 — プラスチック、縫製、金属", useFood: "食品工場 — 麺、魚団子、焼味",
    useClinic: "無免許の医院・歯科", useSchool: "学堂、幼稚園、教会の部屋", useTemple: "廟、神棚、坊衆の会",
    useShop: "店舗、麻雀、食肆", useService: "階段、廊下、水場、倉庫",
    legendNote: "区分は書の章題のまま。色物語は下層に日が差さず蛍光灯の色温度が並ぶこと。鳥籠物語は、光のある窓を連続した持ち出しの金網バルコニーに収め、ガラスは網の内側にある。花籠は同じ階の複数の窓にまたがる。浅いもの、深いもの、錆びたもの、タープを掛けたもの、洗濯物を干したものがある。多くは古びた鉄板を屋根にし、網の内側の窓には鉄格子が付く。北面が最も長く深い。幅一メートルほどの巷は出を短くし、向かいと触れない。暗い核には置かない。すきま物語は約一メートルの隙間、滴る管、ごみ網。生活物語は一九五〇年代まで残った大井と、その後の市政の水管八本、楼上へ運ぶ水。地下の店先は一九八七年頃の写真に合わせたもので、一軒ずつの測量ではない。店のある面には、一九八七年の写真どおり幅の狭い階段を脇に置く。急なコンクリート段、片側へ畳んだ伸縮門、裸電球、赤い紙の出入と平安。番地は書かない。写真では西城路に歯科の招牌が壁へ重なる。光明街は魚団子、製麺、焼味。龍津路はこの時期、雑貨と家庭工場が多い。龍津道には麻雀、薬舗、食肆が残る。幅一メートルほどの横巷は、たいてい鉄の扉だけである。城内の招牌は店の壁に書く。城外の東頭村道、東正道、賈炳達道では、刀牌が路面へ突き出す。板の大きさはまちまちで、通りに沿って間隔も揃えない。書くのは業種だけで、測っていない店名は書かない。涼茶は大きな金属の壺。薬房は引き出しの壁。製麺は窓がなく、粉が台を覆う。焼味は炉の前に吊る。麻雀と牌九は布で入口を隠す。屋上は一九八〇年代末の写真に合わせ、亜鉛メッキの円形水槽と魚骨アンテナを屋上面に置く。トタン小屋と物干しもある。竹の足場は一部の路地の壁から出し、幅一メートルの巷は通す。路地は摩耗してひび割れた湿ったコンクリートで、補修跡、染み、水たまりがあり、壁際に側溝が一本ある。壁には写真どおりのビラが重なって貼ってある。歯科、空き家、跌打、涼茶、通渠、魚団子、ビデオ。書くのは業種だけで、測っていない店名は書かない。狭い巷は一階の床がコンクリート、板、トタンで途切れ途切れに塞がり、昼の光は辻から入る。その天井下に管、電線、滴り、色温度の違う蛍光灯が走り、開いた隙間にごみ網がかかる。広い街は高い位置の線と、一階の下の蛍光灯を数本置き、壁際にたらい、箱、プラスチックの腰掛けを置く。通りの中央は空けてある。路地の人は同じ時期の写真に合わせ、ランニング、半袖、ゴム草履、袋、籠、天秤棒と桶にする。傘は雨のときだけ開く。人数は居住者の数ではない。東頭村道、東正道、賈炳達道では、建物側を歩く人もいる。書のパノラマには航路へ入るワイドボディと、外周のクリームと赤の二階バスがある。この模型は、脚を出したワイドボディが一機、南の屋根のすぐ上を東へ進み航路へ入る。塗装は時代の色だけで、航空会社の名前は書かない。外周のバスと車も塗色だけである。窓用冷房、竹竿、竪樋、鉄格子は同じ時期の写真に合わせ、外壁に置く。北面が最も密で、暗い路地には冷房を付けない。",
    cardKicker: "地点", cardTitle: "九龍城砦", cardBody: "ドラッグで周回、スクロールで距離。棟をクリックすると階数と地下の業種が読める。",
    statFoot: "矩形の城郭", statArea: "面積", statCensus: "一九八七年の調査", statPeak: "報道のピーク（西頭村を含むことが多い）",
    statCap: "航路と屋根", statCapVal: "航路約 45m、屋根約 35m", statLifts: "城内の昇降機", statLiftsVal: "およそ三基", statMass: "モデルの棟",
    sectionLabel: "東西断面", floorLabel: "階の切断", zonesLabel: "区域", viewsLabel: "視点",
    tabCut: "断面", tabPlaces: "視点", tabSettings: "設定", tabView: "視点", tabAir: "天候",
    langLabel: "言語",
    todLabel: "時刻", todAuto: "自動", todDay: "昼", todSunset: "日没", wxAuto: "自動",
    airLabel: "ひとりで回る", airNote: "昼夜はひとりで回り、天候もひとりで変わる。暗くなると路地の灯、窓、店先が灯る。",
    wxHaze: "曇り", wxRain: "雨", wxClear: "晴れ",
    todNight: "夜", todDawn: "夜明け", todMorning: "午前", todNoon: "正午", todAfternoon: "午後", todDusk: "黄昏",
    viewAir: "俯瞰", viewStreet: "龍津路", viewBook: "書の断面", viewYamen: "衙門", viewLion: "獅子山",
    sfxBtn: "効果音", bgmBtn: "BGM", capBtn: "啓徳の航路", widthBtn: "二一〇メートル",
    cutLabel: "断面の位置", hint: "ドラッグで周回 · スクロール · 棟をクリック · 1 俯瞰",
    startBtn: "タップして入る",
    onboardTitle: "配達ガイド", onboardS1Title: "開いている店で荷物を受ける", onboardS1Body: "明かりのついた店に近づき、Fキー（または画面ボタン）で注文を受けます。", onboardS2Title: "矢印とミニマップに従う", onboardS2Body: "WASD / 矢印キー（または左下のスティック）で移動し、ドラッグで視点を動かします。", onboardS3Title: "時間内に配達する", onboardS3Body: "届け先で報酬と延長時間を獲得。開いた階段でEキーを押すと屋上の近道が使えます。", onboardGo: "配達開始",
    runClockLabel: "退勤まで",
    mapLabel: "地図",
    enterBtn: "屋上へ",
    exitBtn: "降りる",
    backBtn: "戻る",
    closeBtn: "閉じる",
    moveLabel: "移動",
    hintWalk: "ドラッグで見る · W A S D で歩く · Shift で速く",
    cutOff: "切断なし", cutOn: "北側を残し、断面は南向き",
    yamenMeta: "北は二階の青年中心、東の老人中心に光庭が二つ、西は八階の義学大樓、南端は衙門の門。",
    templeMeta: "一九五一年の廟殿、扉は南、中庭の上に金網",
    places: { west: "西城路", well: "大井街", loyan: "老人街", kwong: "光明街", shing: "龍城路", szkung: "社公街", chun: "龍津路", lane: "龍津横巷", tsun: "龍津道", yamen: "九龍巡検司衙門", temple: "天后廟", core: "内部" },
    labels: {
      labCap: "啓徳の航路 · 約 45m", labWestEdge: "西端  0m", labWidth: "東西  210m", labEastEdge: "東端  210m"
    },
    chapters: { life: "生活物語", colour: "色物語", cage: "鳥籠物語", enter: "九龍城へ", panorama: "生活復元パノラマ", gap: "すきま物語", altar: "社壇" },
    notes: {
      west: "西の城基。北の口が東頭村道に開き、最も見つかりやすい入口。無免許の歯科が百軒を超え、招牌をこの街に積み上げた。写真でより密なのは城の外で、一九八七年にグレッグ・ジラードとアンドリュー・サダビーが、東頭村道から北の外壁の歯科を撮っている。香港はその免許を認めなかった。西城路は城内で唯一、英文が意訳された街で、West City Road と記される。ほかの街は測量図や解説板の音写である。",
      well: "大井街は九龍城砦より古い。大井に由来し、城の主な水源だった。一九二〇–三〇年代のコレラによる封井はこの井に及ばず、一九五〇年代まで残った。その後、市政の水管八本に替わる。一九八七年の模型では、もとの麻石の井欄が巷に残り、その中を一九五〇年代のコンクリートが塞いでいる。通りはその栓の上を歩く。まだ水を汲む井ではない。八本は数であり、位置は測られていない。模型は北の歩道に街頭の蛇口を八つ置き、数だけを示す。英文は Tai Chang Street。生活物語は終日来ない水、桶と浴槽、楼上へ運賃を取って運ぶ水のこと。",
      loyan: "老人街。英文は Lo Yan Street。南の口は龍津道の一一二号と一一四号のあいだに開き、一九五〇年代初の街。城の南にあり、衙門の中庭の東ではない。安老院と、のちの老人中心、青少年センターは衙門の一郭である。一九九三年に残ったのは衙門で、周囲の唐楼ではない。",
      kwong: "城内で最も暗い路地。魯金は、道を示す蝋燭から光明街と呼んだと記す。解説板の英文は Kwong Ming Street。のち食品工場が集まり、魚団子、製麺、焼味がここで作られた。色物語は下層に日が差さず、蛍光灯の色温度が切り口を彩ること。",
      shing: "旧東門の線で、東正道と平行し、北端は東頭村道に開く。住民は龍城路と呼んだ。龍城は九龍城砦の略。英文記録は Lung Shing Road。南の入口は龍津路と龍津道のあいだ、益華楼と東南楼に隠れ、外から見えない。鳥籠物語は鉄格子と物干し、路地へせり出した床。",
      szkung: "社公街は社壇に由来する。測量図の英文は SZ KUNG ST なので Sz Kung Street とする。ウィキペディアの Si Kung は別の綴り。描いた線は図式であり、測量した中心線ではない。",
      chun: "城内最古の街。東西に走り、城の東、のち啓徳の下に埋まった龍津石橋に正対する。南門ではない。街冊の英文は Lung Chun Avenue。一九五一年に開いた龍津道とは別。龍津義學は衙門とは別の清代建築で、この街にあった。一九八七年にはその場所は唐楼の義學大樓になっていた。街坊福利会の図はその棟を衙門の西に描き、模型もそこへ置く。",
      tsun: "南の城基が除かれたあと、一九五一年に楼と楼のあいだへ開いた路。龍津路と分けるため「道」の字を用い、聚龍通津を願った。魯金は麻雀、牌九、番攤、狗肉、煙館をここに置く。英文は Lung Tsun Road。",
      lane: "龍津路の支巷。街冊は龍津横巷。すきま物語は約一メートルの隙間、滴る管、楼と楼のごみ網、地に降りない経路。",
      yamen: "九龍巡検司の衙門。清拆まで残った唯一の清代建築。平屋の三進両院。前進の両脇は耳房、中進が公堂、後進が官邸。青磚、麻石の柱礎、柱と山牆が檩を受け、屋根は素焼きの筒瓦と平瓦。街坊福利会の図ではこの地は埋まっている。北は青年中心、東は老人中心、西は義学大樓。模型はその図どおりに埋め、空の中庭は残さない。南端には図どおり衙門の門を置き、扉は南の街に開く。一八九九年以後は安老院、学校、診療所。ここでの学校は広蔭院の学額であり、龍津義學ではない。一九〇六年頃、石の扁額に ALMSHOUSE と刻まれた。広蔭院は一九六九年に鑽石山へ移ったが、この文字は一九八七年にも残る。公園の門聯は一九九五年に書かれたので、ここには置かない。晩期の写真では、中庭の上に金網があり、唐楼から落ちるごみを受けている。一八〇二年の前装砲二門は二十世紀初の写真にあり、一九九六年の修復後に入口の両脇へ戻された。この一九八七年の図には戻さない。老人中心は一九七九年の二階建てのセメントのまま。図の外形は四千八百平方フィートの実用床より大きく、中に二つの光庭がある。青年中心は北一面の二階建て。義学大樓は西の八階の唐楼。一九九三年に残ったのは衙門で、これらの棟ではない。",
      temple: "城内の天后廟は一九五一年に建った。海辺の旧廟が除かれたあと、神像を遷し、城の北東、光明街の西に廟殿を置いた。青磚、素焼きの瓦、扉は南。廟門へ続くのは湿った狭い巷。扉と街のあいだに小さな中庭があり、上に金網を張って楼上から落ちるごみを受ける。網の目からわずかに光が落ちる。香炉は一つ、門の前。神像は廳の内に置き、街には出さない。天后廟後街は光明街へ向かう横巷。城の縁には福徳祠もあった。位置はこの図に定まらないので、模型は廟を別に立てない。廟は城と共に除かれ、天后像はのち打鼓嶺道の九龍城天后会へ。生活復元パノラマは神庁と台所を同じ帯に置く。",
      core: "この棟は名のある街に面していない。書の暗い核は住居と工場で、地面は扉だけのことが多い。街名は、その街に開いた店にだけ付ける。"
    }
  }
};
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
