import { createLocationCards } from "../../../shared/location-cards.js";
import { signatureFiles } from "./signature-files.js?v=20261118-tarmo-1";

const npcId = getRequestedNpc();

const elements = {
  name: document.getElementById("npc-name"),
  portrait: document.getElementById("npc-portrait"),
  zh: document.getElementById("npc-desc-zh"),
  en: document.getElementById("npc-desc-en"),
  content: document.querySelector(".content")
};

let charactersCache = null;
let currentNpc = null;
let locationDataPromise = null;
let locationRenderToken = 0;
const i18n = {
  relatedTitle: { zh: "相關NPC", en: "Related NPCs" },
  appearancesTitle: { zh: "出現章節", en: "Appeared Chapters" },
  relatedEmpty: { zh: "無相關 NPC", en: "No related NPCs" },
  appearancesEmpty: { zh: "尚未記錄出現章節", en: "No appearances logged" },
  fateTitle: { zh: "命運的抉擇", en: "A Choice of Fate" }
};
const languageState = {
  value: "zh",
  wrap: null
};
const violentState = {
  enabled: false
};
const violentOverrides = {
  Dr_Vaxon: {
    nameEn: "Vaxon the Lich",
    nameZh: "巫妖瓦克松",
    descZh: "巫妖巫妖巫妖，巫妖巫妖巫妖巫。\n妖巫妖巫妖巫妖，巫妖巫妖巫妖巫妖巫妖巫妖巫妖巫妖巫，妖巫妖巫妖巫妖巫妖巫。\n妖巫妖巫妖巫妖巫妖巫妖巫妖巫妖巫妖巫妖巫。\n妖巫妖巫妖巫妖巫妖巫，妖巫妖巫妖巫妖巫，妖Lic巫妖巫妖巫妖巫妖巫。妖巫hLichL妖巫妖巫，妖巫妖巫妖巫妖，巫妖巫妖巫。",
    descEn: "Lic hLichL ic hLichL, ich LichLi chL ich LichL ic hLi chLichLic. hLichL ichLi chLi chLic hLic hLi c hLic, hLi chLi chLichLic hLic’h LichLic hLic hLic hLichLi, chLic hLi ch Lich’L ichLi chLic. hL ichL ichL ichL i chLichLi chLi chLic hLich Li chLichL ichLichLich Lic hLic hLich Lic hLi. ch Lic hLichLichLi chL ich, LichL ichLic hL ic hLichLich LichL ichL ich Lich, Lich Lic’h Lic. hLich LichLi’c hLichLi, ch. LichL ichLi chL ic h LichL, ich L ichL."
  }
};

const genderMap = {
  male: { zh: "男性", en: "Male" },
  female: { zh: "女性", en: "Female" },
  neutral: { zh: "中性", en: "Neutral" },
  other: { zh: "性別未知", en: "Gender unknown" }
};

const statusMap = {
  alive: { zh: "生存", en: "Alive" },
  dead: { zh: "死亡", en: "Dead" },
  "historical figure": { zh: "歷史人物", en: "Historical figure" },
  other: { zh: "狀態未知", en: "Status unknown" }
};

function getNameCandidates(record) {
  if (!record) return [];
  return [record.name, record.nameEn, record.nameZh].filter((value) => typeof value === "string" && value.trim());
}

function getDisplayName(record) {
  if (!record) return "";
  const preferred =
    languageState.value === "en"
      ? (record.nameEn || "").trim()
      : (record.nameZh || "").trim();
  if (preferred) return preferred;
  return (record.name || record.nameEn || record.nameZh || "").trim();
}

function updateTitle(npc) {
  const displayName = getDisplayName(npc) || "NPC";
  if (elements.name) elements.name.textContent = displayName;
  if (elements.portrait) elements.portrait.alt = displayName || "NPC portrait";
  const suffix = languageState.value === "en" ? "NPC | Rugatha" : "非玩家角色 | Rugatha";
  document.title = displayName ? `${displayName} | ${suffix}` : suffix;
}

function applyViolentOverride(npc) {
  if (!npc) return npc;
  const qaRoot = window.qaRoot;
  const qaLocked = qaRoot && (qaRoot.dataset.locked === "true" || qaRoot.classList.contains("is-revealed"));
  if (qaLocked && (npc.id || "").toLowerCase() === "dr_vaxon") {
    violentState.enabled = true;
  }
  if (!violentState.enabled) return npc;
  if ((npc.id || "").toLowerCase() !== "dr_vaxon") return npc;
  const override = violentOverrides.Dr_Vaxon || {};
  return {
    ...npc,
    nameEn: npc.violentNameEn || override.nameEn || npc.nameEn || npc.name,
    nameZh: npc.violentNameZh || override.nameZh || npc.nameZh || npc.name,
    descEn: npc.violentDescEn || override.descEn || npc.descEn,
    descZh: npc.violentDescZh || override.descZh || npc.descZh,
    image: "https://firebasestorage.googleapis.com/v0/b/rugatha-87e15.firebasestorage.app/o/public-images%2Fnpcs%2Fdr-vaxon-lich%2Freading-e527fc8c.webp?alt=media"
  };
}

function updateSectionTitles() {
  const lang = languageState.value === "en" ? "en" : "zh";
  const setTitle = (heading, text) => {
    (heading.querySelector(".npc-section-label") || heading).textContent = text;
  };

  const relatedTitle = document.querySelector(".related .section-title");
  if (relatedTitle) {
    setTitle(relatedTitle, i18n.relatedTitle[lang]);
  }

  const appearanceTitle = document.querySelector(".appearances .section-title");
  if (appearanceTitle) {
    setTitle(appearanceTitle, i18n.appearancesTitle[lang]);
  }

  const appearanceEmpty = document.querySelector(".appearances .location-empty");
  if (appearanceEmpty) {
    appearanceEmpty.textContent = i18n.appearancesEmpty[lang];
  }

  const relatedEmpty = document.querySelector(".related .location-empty");
  if (relatedEmpty) {
    relatedEmpty.textContent = i18n.relatedEmpty[lang];
  }

  const fateTitle = document.querySelector(".qa .section-title--center");
  if (fateTitle) {
    fateTitle.textContent = i18n.fateTitle[lang];
  }
}

function getPreferredLanguage() {
  try {
    const stored = localStorage.getItem("rugatha-language");
    if (stored === "zh" || stored === "en") return stored;
  } catch (_) {
    // ignore storage access errors
  }
  const docLang = (document.documentElement.getAttribute("lang") || "").toLowerCase();
  return docLang.startsWith("en") ? "en" : "zh";
}

function updateLanguageToggle() {
  if (!languageState.wrap) return;
  const buttons = languageState.wrap.querySelectorAll("button");
  buttons.forEach((button) => {
    button.dataset.lang = languageState.value;
    button.setAttribute("aria-pressed", "true");
    button.setAttribute("aria-label", languageState.value === "en" ? "目前語言：English" : "目前語言：中文");
    window.RugathaLanguageToggle?.setButtonIcon(button, languageState.value);
  });
}

function applyLanguage(lang) {
  const next = lang === "en" ? "en" : "zh";
  languageState.value = next;
  document.documentElement.setAttribute("data-lang", next);
  document.documentElement.lang = next === "en" ? "en" : "zh-Hant";
  updateLanguageToggle();
  updateSectionTitles();
  if (currentNpc) {
    render(currentNpc);
    renderAppearances(currentNpc);
  }
  if (window.qaRoot && window.qaRoot.dataset.qaSrc) {
    // Reload QA text when language changes.
    window.dispatchEvent(new CustomEvent("qa:reload"));
  }
  try {
    localStorage.setItem("rugatha-language", next);
  } catch (_) {
    // ignore storage access errors
  }
}

function ensureLanguageToggle() {
  const row = document.querySelector(".title-row");
  if (!row) return;
  let wrap = row.querySelector(".language-toggle");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "language-toggle";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Language");

    const makeButton = () => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.lang = languageState.value;
      button.dataset.langToggle = "";
      button.setAttribute("aria-pressed", "true");
      const icon = document.createElement("img");
      icon.className = "language-toggle__icon";
      icon.width = 44;
      icon.height = 44;
      icon.alt = "";
      icon.setAttribute("aria-hidden", "true");
      button.appendChild(icon);
      button.addEventListener("click", () => applyLanguage(button.dataset.lang === "en" ? "zh" : "en"));
      return button;
    };

    wrap.appendChild(makeButton());
    row.appendChild(wrap);
  }
  languageState.wrap = wrap;
  updateLanguageToggle();
}

function loadInlineData() {
  const el = document.getElementById("npc-data");
  if (!el) return {};
  try {
    const parsed = JSON.parse(el.textContent);
    if (parsed && typeof parsed === "object") {
      return parsed;
    }
    return {};
  } catch (err) {
    return {};
  }
}

function normalize(str) {
  return (str || "").toLowerCase().trim().replace(/[\s_-]+/g, "");
}

function toList(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map((v) => `${v}`.trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function toRelativePath(targetPath) {
  if (!targetPath) return "";
  const baseDir = (window.location.pathname || "/").replace(/[^/]*$/, "");
  const baseParts = baseDir.split("/").filter(Boolean);
  const targetParts = `${targetPath}`.split("/").filter(Boolean);
  let shared = 0;
  while (shared < baseParts.length && shared < targetParts.length && baseParts[shared] === targetParts[shared]) {
    shared += 1;
  }
  const up = "../".repeat(baseParts.length - shared);
  const down = targetParts.slice(shared).join("/");
  const relative = `${up}${down}`;
  return relative || "./";
}

const rootBase = new URL("../../../", window.location.href);
// Load the graph and its appearance data from the same release as this module.
const revision = new URL(import.meta.url).searchParams.get("v");
function appearanceUrl(path) {
  const url = new URL(path, rootBase);
  if (revision) url.searchParams.set("v", revision);
  return url.href;
}
const npcAppearanceUrls = {
  mapping: appearanceUrl("campaigns/pages/npcs.json"),
  config: appearanceUrl("shared/rugatha.config.js"),
  chapterTitles: appearanceUrl("campaigns/data/chapter-titles.json"),
  storyArcTitles: appearanceUrl("campaigns/data/story-arc-titles.json")
};
const campaignSortOrder = ["rugatha-main", "plus", "lite", "wilds", "brown", "legends"];
const appearanceCache = {
  npcMap: null,
  configPromise: null,
  graphData: null,
  chapterTitleMap: null,
  chapterTitlePromise: null,
  storyArcTitleMap: null,
  storyArcTitlePromise: null
};
let appearanceRenderToken = 0;
const sectionOpenState = new Map();
let appearanceImagesPromise;

function makeCollapsible(section, key) {
  const heading = section.querySelector("h2");
  const header = document.createElement("div");
  header.className = "npc-section-header";
  heading.id = `npc-${key}-title`;
  const body = document.createElement("div");
  body.className = "npc-section-body";
  body.id = `npc-${key}-body`;
  Array.from(section.children).filter((node) => node !== heading).forEach((node) => body.appendChild(node));
  const button = document.createElement("button");
  button.type = "button";
  button.className = "npc-section-toggle";
  button.setAttribute("aria-controls", body.id);
  const label = document.createElement("span");
  label.className = "npc-section-label";
  label.textContent = heading.textContent;
  const icon = document.createElement("span");
  icon.className = "npc-section-icon";
  icon.setAttribute("aria-hidden", "true");
  button.append(label, icon);
  const update = () => {
    const open = sectionOpenState.get(key) === true;
    body.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    icon.textContent = open ? "−" : "+";
    const action = languageState.value === "en" ? (open ? "Collapse" : "Expand") : (open ? "收合" : "展開");
    button.setAttribute("aria-label", `${action} ${label.textContent}`);
  };
  button.addEventListener("click", () => {
    sectionOpenState.set(key, body.hidden);
    update();
  });
  heading.replaceChildren(button);
  header.append(heading);
  section.append(header, body);
  update();
  return section;
}

function createAppearanceCard(title, href, image, className) {
  const card = document.createElement(href ? "a" : "div");
  card.className = className;
  if (href) card.href = href;
  if (image) {
    const art = document.createElement("img");
    art.src = image;
    art.alt = "";
    art.loading = "lazy";
    art.decoding = "async";
    art.addEventListener("error", () => art.remove(), { once: true });
    card.appendChild(art);
  }
  const label = document.createElement("span");
  label.textContent = title;
  card.appendChild(label);
  return card;
}

async function loadNpcAppearanceMap() {
  if (appearanceCache.npcMap) return appearanceCache.npcMap;
  try {
    const res = await fetch(npcAppearanceUrls.mapping, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    appearanceCache.npcMap = json && json.npcs ? json.npcs : {};
  } catch (err) {
    appearanceCache.npcMap = {};
    console.warn("Unable to load NPC appearance map:", err && err.message ? err.message : err);
  }
  return appearanceCache.npcMap;
}

async function ensureRugathaConfig() {
  if (window.RUGATHA_CONFIG) return window.RUGATHA_CONFIG;
  if (appearanceCache.configPromise) return appearanceCache.configPromise;
  appearanceCache.configPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = npcAppearanceUrls.config;
    script.async = true;
    script.onload = () => resolve(window.RUGATHA_CONFIG || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return appearanceCache.configPromise;
}

async function loadGraphData() {
  if (appearanceCache.graphData) return appearanceCache.graphData;
  const config = await ensureRugathaConfig();
  const nodes =
    config && config.graph && Array.isArray(config.graph.data) ? config.graph.data : window.CAMPAIGN_GRAPH_DATA;
  appearanceCache.graphData = Array.isArray(nodes) ? nodes : [];
  return appearanceCache.graphData;
}

async function loadLocalizedTitleMap(cacheKey, promiseKey, url, label) {
  if (appearanceCache[cacheKey]) return appearanceCache[cacheKey];
  if (appearanceCache[promiseKey]) return appearanceCache[promiseKey];
  appearanceCache[promiseKey] = fetch(url, { cache: "no-cache" })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((json) => {
      const map = json && typeof json === "object" ? json : {};
      appearanceCache[cacheKey] = map;
      return map;
    })
    .catch((err) => {
      console.warn(`${label} unavailable:`, err && err.message ? err.message : err);
      appearanceCache[cacheKey] = {};
      return appearanceCache[cacheKey];
    });
  return appearanceCache[promiseKey];
}

function getLocalizedTitle(item, titleMap, fallback, lang = languageState.value) {
  if (!item) return fallback;
  const entry = titleMap && item.id ? titleMap[item.id] : null;
  if (entry && typeof entry === "object") {
    if (lang === "en") return entry.en || entry.zh || fallback;
    return entry.zh || entry.en || fallback;
  }
  return fallback;
}

function resolveChapterUrl(chapter, arc) {
  if (!chapter) return "";
  const rawUrl = chapter.url || (arc && arc.url) || "";
  if (!rawUrl) return "";

  // If already absolute, strip to path so we stay root-relative.
  if (/^(https?:)?\/\//i.test(rawUrl)) {
    try {
      const parsed = new URL(rawUrl, window.location.href);
      if (parsed.origin && parsed.origin !== window.location.origin) return rawUrl;
      const pathOnly = parsed.pathname + parsed.search + parsed.hash;
      return toRelativePath(pathOnly);
    } catch (_) {
      return rawUrl;
    }
  }
  // If already root-relative, return as-is.
  if (rawUrl.startsWith("/")) return toRelativePath(rawUrl);

  // Build root-relative path: /campaigns/pages/{campaignSlug}/...
  const campaignSlugMap = {
    "rugatha-main": "rugatha",
    plus: "rugatha-plus",
    lite: "rugatha-lite",
    wilds: "rugatha-wilds",
    brown: "rugatha-brown",
    legends: "rugatha-legends",
    exp: "campaigns"
  };
  const arcId = (arc && arc.id) || chapter.parent || "";
  const campaignSlug = campaignSlugMap[(arc && arc.parent) || ""] || campaignSlugMap[arcId.split("-")[0]] || "campaigns";

  // Normalize the provided URL by stripping leading ./ or ../
  let cleaned = rawUrl.replace(/^\.\/+/, "").replace(/^(\.\.\/)+/, "");
  if (!cleaned) cleaned = arcId ? `${arcId}/` : "";
  if (cleaned.endsWith("/")) cleaned += "index.html";

  // If the cleaned path already starts with the campaign slug, don't double-prefix.
  const prefix = cleaned.startsWith(`${campaignSlug}/`) ? "" : `${campaignSlug}/`;
  const absolutePath = new URL(`campaigns/pages/${prefix}${cleaned}`, rootBase).pathname;
  return toRelativePath(absolutePath);
}

function buildAppearances(mapping, graphData, npc) {
  if (!npc) return [];
  const targetKey = normalize(npc.id || npc.nameEn || npc.nameZh || npc.name);
  if (!targetKey) return [];
  const entries = Object.entries(mapping || {}).filter(
    ([, list]) => Array.isArray(list) && list.some((id) => normalize(id) === targetKey)
  );
  if (!entries.length) return [];

  const graphById = new Map();
  const chaptersByArc = new Map();
  const arcOrder = new Map();
  const chapterOrder = new Map();
  graphData.forEach((node, idx) => {
    if (!node || !node.id) return;
    // Legends one-shots reuse the arc ID for their chapter; keep the arc's parent.
    if (!graphById.has(node.id) || node.level < graphById.get(node.id).level) {
      graphById.set(node.id, node);
    }
    if (node.level === 3 && !arcOrder.has(node.id)) arcOrder.set(node.id, idx);
    if (node.level === 4) {
      chapterOrder.set(node.id, idx);
      const list = chaptersByArc.get(node.parent) || [];
      list.push(node);
      chaptersByArc.set(node.parent, list);
    }
  });

  const campaignOrderMap = new Map(campaignSortOrder.map((id, idx) => [id, idx]));
  const grouped = new Map();
  const seen = new Set();
  const ensureNode = (node, fallbackId) => node || { id: fallbackId, label: fallbackId };

  const addChapter = (chapterNode, arcNode) => {
    if (!chapterNode || !arcNode) return;
    const chapterId = chapterNode.id || `${arcNode.id || "arc"}-chapter`;
    if (seen.has(chapterId)) return;
    seen.add(chapterId);
    const campaignNode = graphById.get(arcNode.parent) || { id: arcNode.parent || "campaign", label: arcNode.parent || "Campaign" };
    const campaignId = campaignNode.id || "campaign";
    const campaignGroup = grouped.get(campaignId) || { campaign: ensureNode(campaignNode, campaignId), arcs: new Map() };
    grouped.set(campaignId, campaignGroup);

    const arcId = arcNode.id || chapterNode.parent || "arc";
    const arcGroup =
      campaignGroup.arcs.get(arcId) ||
      { arc: ensureNode(arcNode, arcId), chapters: [] };
    campaignGroup.arcs.set(arcId, arcGroup);
    arcGroup.chapters.push({ ...chapterNode, id: chapterId });
  };

  entries.forEach(([key]) => {
    const node = graphById.get(key);
    if (node && node.level === 4) {
      const arcNode = graphById.get(node.parent) || { id: node.parent, label: node.parent };
      addChapter(node, arcNode);
      return;
    }
    if (node && node.level === 3) {
      const chapters = chaptersByArc.get(node.id);
      if (chapters && chapters.length) {
        chapters.forEach((ch) => addChapter(ch, node));
      } else {
        addChapter({ ...node, parent: node.id }, node);
      }
      return;
    }
    const arcNode = graphById.get(key) || { id: key, label: key };
    const chapters = chaptersByArc.get(key);
    if (chapters && chapters.length) {
      chapters.forEach((ch) => addChapter(ch, arcNode));
    }
  });

  const campaigns = Array.from(grouped.values()).map((entry) => {
    const arcs = Array.from(entry.arcs.values());
    arcs.sort((a, b) => {
      const idxA = arcOrder.get(a.arc.id) ?? 9999;
      const idxB = arcOrder.get(b.arc.id) ?? 9999;
      if (idxA !== idxB) return idxA - idxB;
      return (a.arc.title || a.arc.label || a.arc.id || "").localeCompare(
        b.arc.title || b.arc.label || b.arc.id || ""
      );
    });
    arcs.forEach((arcEntry) => {
      arcEntry.chapters.sort((a, b) => {
        const idxA = chapterOrder.get(a.id) ?? 9999;
        const idxB = chapterOrder.get(b.id) ?? 9999;
        if (idxA !== idxB) return idxA - idxB;
        return (a.title || a.label || a.id || "").localeCompare(b.title || b.label || b.id || "");
      });
    });
    return { ...entry, arcs };
  });

  campaigns.sort((a, b) => {
    const orderA = campaignOrderMap.get(a.campaign.id) ?? 99;
    const orderB = campaignOrderMap.get(b.campaign.id) ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return (a.campaign.title || a.campaign.label || a.campaign.id || "").localeCompare(
      b.campaign.title || b.campaign.label || b.campaign.id || ""
    );
  });

  return campaigns;
}

async function renderAppearances(npc) {
  if (!elements.details || !npc) return;
  const renderToken = ++appearanceRenderToken;
  const existing = elements.details.querySelector(".appearances");
  if (existing) existing.remove();

  let mapping = {};
  let graphData = [];
  let chapterTitles = {};
  let storyArcTitles = {};
  let arcImages = {};
  try {
    [mapping, graphData, chapterTitles, storyArcTitles, arcImages] = await Promise.all([
      loadNpcAppearanceMap(),
      loadGraphData(),
      loadLocalizedTitleMap(
        "chapterTitleMap",
        "chapterTitlePromise",
        npcAppearanceUrls.chapterTitles,
        "Chapter title map"
      ),
      loadLocalizedTitleMap(
        "storyArcTitleMap",
        "storyArcTitlePromise",
        npcAppearanceUrls.storyArcTitles,
        "Story arc title map"
      ),
      appearanceImagesPromise ||= fetch(appearanceUrl("npc/npc_page/assets/appearance-images.json"))
        .then((response) => { if (!response.ok) throw new Error("Appearance images unavailable"); return response.json(); })
        .catch(() => ({}))
    ]);
  } catch (err) {
    console.warn("Unable to load appearance data:", err && err.message ? err.message : err);
  }
  if (renderToken !== appearanceRenderToken) return;

  const appearances = buildAppearances(mapping, graphData, npc);
  const lang = languageState.value;
  const section = document.createElement("div");
  section.className = "appearances";
  const title = document.createElement("h2");
  title.className = "section-title";
  title.textContent = i18n.appearancesTitle[lang];
  section.appendChild(title);

  if (!appearances.length) {
    const empty = document.createElement("span");
    empty.className = "location-empty";
    empty.textContent = i18n.appearancesEmpty[lang];
    section.appendChild(empty);
    elements.details.prepend(makeCollapsible(section, "appearances"));
    return;
  }

  appearances.forEach((campaignEntry) => {
    const campaignBlock = document.createElement("div");
    campaignBlock.className = "appearance-campaign";

    const campaignTitle = document.createElement("div");
    campaignTitle.className = "appearance-campaign__title";
    campaignTitle.textContent =
      campaignEntry.campaign.title || campaignEntry.campaign.label || campaignEntry.campaign.id || "Campaign";
    campaignBlock.appendChild(campaignTitle);

    campaignEntry.arcs.forEach((arcEntry) => {
      const arcWrap = document.createElement("div");
      arcWrap.className = "appearance-arc";

      const arcFallback = arcEntry.arc.title || arcEntry.arc.label || arcEntry.arc.id || "Story Arc";
      const arcImage = arcImages[arcEntry.arc.id];
      const imageUrl = (image) => image ? new URL(image, new URL("campaigns/pages/", rootBase)).href : "";
      arcWrap.appendChild(createAppearanceCard(
        getLocalizedTitle(arcEntry.arc, storyArcTitles, arcFallback, lang),
        resolveChapterUrl(arcEntry.arc, arcEntry.arc), imageUrl(arcImage), "appearance-arc-card"
      ));

      // Standalone stories link straight to the article.
      if (arcEntry.arc.standalone || (campaignEntry.campaign.id === "legends" && arcEntry.arc.id !== "legends-os05")) {
        arcWrap.classList.add("appearance-arc--standalone");
        campaignBlock.appendChild(arcWrap);
        return;
      }

      const chapterList = document.createElement("div");
      chapterList.className = "appearance-chapters";
      arcEntry.chapters.forEach((ch) => {
        const href = resolveChapterUrl(ch, arcEntry.arc);
        const chapterFallback = ch.title || ch.label || ch.id || "Chapter";
        const node = createAppearanceCard(
          getLocalizedTitle(ch, chapterTitles, chapterFallback, lang), href,
          imageUrl(ch.image || arcImage), "appearance-chapter-card"
        );
        const title = getLocalizedTitle(ch, chapterTitles, chapterFallback, lang);
        const parts = title.match(/^((?:第.*?章)|(?:Chapter\s+[^:：]+))\s*[:：]\s*(.*)$/i);
        const number = ch.id?.match(/-(?:chpt|ch)(\d+)$/i)?.[1];
        const label = node.lastElementChild;
        label.className = "appearance-chapter-label";
        label.textContent = "";
        if (parts || number) {
          const chapterNumber = document.createElement("span");
          chapterNumber.className = "appearance-chapter-number";
          chapterNumber.textContent = parts ? parts[1] : (lang === "en" ? `Chapter ${Number(number)}` : `第${Number(number)}章`);
          label.appendChild(chapterNumber);
        }
        const chapterName = document.createElement("strong");
        chapterName.className = "appearance-chapter-name";
        chapterName.textContent = parts ? parts[2] : title;
        label.appendChild(chapterName);
        chapterList.appendChild(node);
      });

      arcWrap.appendChild(chapterList);
      campaignBlock.appendChild(arcWrap);
    });

    section.appendChild(campaignBlock);
  });

  elements.details.prepend(makeCollapsible(section, "appearances"));
}

const deityList = [
  { en: "Trinix", zh: "崔尼斯" },
  { en: "Phyneal", zh: "芬尼爾" },
  { en: "Phynoir", zh: "芬諾爾" },
  { en: "Nessis", zh: "涅西斯" },
  { en: "Keinra", zh: "津菈" },
  { en: "Jeorisan", zh: "喬里森" },
  { en: "Ultisen", zh: "奧提森" },
  { en: "Maxus", zh: "麥克瑟斯" },
  { en: "Laxthos", zh: "拉索斯" },
  { en: "Kalinius", zh: "凱里涅斯" },
  { en: "Daligon", zh: "達里崗" },
  { en: "Amoret", zh: "阿莫雷" },
  { en: "The Mother", zh: "母親大人" },
  { en: "Mother", zh: "母親大人" },
  { en: "Anna", zh: "安娜" },
  { en: "Alfenor", zh: "阿爾芬諾" },
  { en: "King Knicol", zh: "神王尼可" },
  { en: "Knicol", zh: "尼可" },
  { en: "The Spider Religion", zh: "蜘蛛神教" }
];

const religionMap = deityList.reduce((acc, entry) => {
  acc[normalize(entry.en)] = entry;
  acc[normalize(entry.zh)] = entry;
  return acc;
}, {});

function getSlugId(pathname = window.location.pathname) {
  const parts = (pathname || "").split("/");
  const last = parts.filter(Boolean).pop() || "";
  const decoded = safeDecode(last);
  return decoded.replace(/\.html?$/i, "");
}

function getRequestedNpc() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("npc") || params.get("id") || "";
  const cleanedQuery = stripQuotes(fromQuery);
  if (cleanedQuery) return cleanedQuery;

  const slug = getSlugId();
  if (slug && slug.toLowerCase() !== "_template") return slug;

  const ref = document.referrer || "";
  if (ref) {
    try {
      const refUrl = new URL(ref);
      const refNpc = refUrl.searchParams.get("npc") || refUrl.searchParams.get("id");
      const cleanedRef = stripQuotes(refNpc);
      if (cleanedRef) return cleanedRef;
      const refSlug = getSlugId(refUrl.pathname);
      if (refSlug && refSlug.toLowerCase() !== "_template") return refSlug;
    } catch (err) {
      /* ignore parse errors */
    }
  }

  return "ada";
}

function stripQuotes(str) {
  const s = (str || "").trim();
  if (!s) return "";
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  return s;
}

async function loadCharacters() {
  try {
    const res = await fetch(appearanceUrl("npc/data/characters.json"), { cache: "no-store" });
    const chars = await res.json();
    charactersCache = Array.isArray(chars) ? chars : [];
  } catch (err) {
    charactersCache = [];
  }
  return charactersCache;
}

function resolveImage(image) {
  if (!image) return "";
  return /^https?:|^\//.test(image) ? image : `../../${image}`;
}

function findCharacter(chars, npc, slug) {
  const targets = new Set([normalize(slug)]);
  if (npc && npc.id) targets.add(normalize(npc.id));
  getNameCandidates(npc).forEach((value) => targets.add(normalize(value)));
  return chars.find((c) => {
    const idKey = normalize(c.id || c.nameEn || c.nameZh || c.name);
    const slugKey = normalizeSlug(c.url);
    const nameKeys = getNameCandidates(c).map((value) => normalize(value));
    for (const target of targets) {
      if (!target) continue;
      if (target === idKey || target === slugKey) return true;
      if (nameKeys.includes(target)) return true;
    }
    return false;
  });
}

function normalizeSlug(url) {
  if (!url) return "";
  const raw = (url.split("/").pop() || "").replace(/\.html?$/i, "");
  const decoded = safeDecode(raw);
  return normalize(decoded);
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch (err) {
    return value;
  }
}

function normalizeRelatedUrl(url) {
  if (!url) return "#";
  if (url.startsWith("npc_page/pages/")) return "../../" + url;
  if (url.startsWith("npc/npc_page/pages/")) return "../../" + url.slice(4);
  return url;
}

function resolveRelated(chars, relatedIds = []) {
  const related = toList(relatedIds);
  if (!related.length) return [];
  const byId = new Map();
  chars.forEach((c) => {
    const key = normalize(c.id || c.nameEn || c.nameZh || c.name);
    if (key) byId.set(key, c);
  });
  const result = [];
  related.forEach((rid) => {
    const key = normalize(rid);
    const match = key ? byId.get(key) : null;
    if (match) {
      result.push({
        name: match.name,
        nameEn: match.nameEn,
        nameZh: match.nameZh,
        url: normalizeRelatedUrl(match.url),
        image: resolveImage(match.imageThumb || match.image)
      });
    } else {
      result.push({ name: rid, nameEn: rid, nameZh: rid, url: "#" });
      console.warn(`Related NPC not found: ${rid}`);
    }
  });
  return result;
}

function ensurePrettyUrl(id) {
  if (!id || !window.history || !window.history.replaceState) return;
  const path = window.location.pathname || "";
  if (!/_template\.html$/i.test(path)) return;
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  const targetPath = `${dir}${encodeURIComponent(id)}.html`;
  if (targetPath === path) return;
  const params = new URLSearchParams(window.location.search);
  params.delete("npc");
  params.delete("id");
  const query = params.toString();
  const hash = window.location.hash || "";
  const newUrl = `${targetPath}${query ? `?${query}` : ""}${hash}`;
  window.history.replaceState(null, "", newUrl);
}

function render(npc) {
  ensureContentSections();
  const effectiveNpc = applyViolentOverride(npc);
  updateTitle(effectiveNpc);
  const portraitSource = effectiveNpc.image || "";
  if (portraitSource.startsWith("https://firebasestorage.googleapis.com/") && elements.portrait.crossOrigin !== "anonymous") elements.portrait.crossOrigin = "anonymous";
  if (effectiveNpc.image !== npc.image) elements.portrait.removeAttribute("srcset");
  if (elements.portrait.getAttribute("src") !== portraitSource) elements.portrait.src = portraitSource;
  renderSignature(effectiveNpc);
  setDescription(elements.zh, effectiveNpc.descZh, "（尚無中文介紹）");
  setDescription(elements.en, effectiveNpc.descEn, "(Description coming soon)");
  renderRace(effectiveNpc);
  renderGender(effectiveNpc.gender);
  renderStatus(effectiveNpc.status);
  renderReligion(effectiveNpc);
  insertRelated(effectiveNpc.related || []);
  renderLocationCards(effectiveNpc);
}

async function renderLocationCards(npc) {
  const token = ++locationRenderToken;
  if (!elements.details) return;
  try {
    if (!locationDataPromise) {
      locationDataPromise = fetch(new URL("map/location/assets/location.json", rootBase), { cache: "no-cache" })
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        }).catch((error) => {
          locationDataPromise = null;
          throw error;
        });
    }
    const data = await locationDataPromise;
    if (token !== locationRenderToken) return;
    const key = (value) => String(value || "").trim().normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'");
    const names = new Set([
      ...toList(npc.location), ...toList(npc.locationEn), ...toList(npc.locationZh)
    ].map(key).filter(Boolean));
    const matches = (node) => [node.name_en, node.name_zh, node.slug].some((name) => name && names.has(key(name)));
    const locations = [];
    for (const realm of data.realms || []) {
      for (const kingdom of realm.kingdoms || []) {
        for (const city of kingdom.cities || []) {
          if (city.draft === true) continue;
          const pois = (city.pois || []).filter((poi) => poi.draft !== true && matches(poi));
          if (!matches(city) && !pois.length) continue;
          const base = new URL(`map/location/${realm.slug}/${kingdom.slug}/${city.slug}/`, rootBase);
          if (city.slug === "unassigned-locations" || city.name_zh === "無對應城鎮") {
            const displayedPois = matches(city) ? (city.pois || []).filter((poi) => poi.draft !== true) : pois;
            for (const poi of displayedPois) {
              // Promote matched POIs into the same standalone card presentation as cities.
              locations.push({ node: poi, depth: 3, ancestors: [realm, kingdom, city],
                href: new URL(`${poi.slug}/`, base).href, image: poi.image || city.image || data.image });
            }
            continue;
          }
          locations.push({ node: city, depth: 3, ancestors: [realm, kingdom],
            href: base.href, image: city.image || data.image });
        }
      }
    }
    elements.details.querySelector(".related-locations")?.remove();
    if (!locations.length) return;
    const section = createLocationCards(locations, languageState.value);
    section.classList.add("related-locations--cities");
    makeCollapsible(section, "locations");
    // Keep locations between related NPCs and fate, even after a language change.
    const related = elements.details.querySelector(".related");
    if (related) related.after(section);
    else elements.details.insertBefore(section, elements.details.querySelector(".qa"));
  } catch (error) {
    console.warn("NPC locations unavailable:", error);
  }
}

(async function init() {
  applyLanguage(getPreferredLanguage());
  ensureLanguageToggle();
  const npcMap = loadInlineData();
  const inlineNpc =
    npcMap[npcId] ||
    Object.values(npcMap).find((entry) =>
      normalize(entry.id || entry.nameEn || entry.nameZh || entry.name) === normalize(npcId)
    ) ||
    Object.values(npcMap)[0];

  const baseNpc = inlineNpc || {
    id: npcId || "npc",
    name: inlineNpc?.name || npcId || "NPC",
    nameEn: inlineNpc?.nameEn || "",
    nameZh: inlineNpc?.nameZh || "",
    image: "",
    gender: inlineNpc?.gender || "neutral",
    location: inlineNpc?.location || [],
    locationEn: inlineNpc?.locationEn || [],
    locationZh: inlineNpc?.locationZh || [],
    religionEn: inlineNpc?.religionEn || [],
    religionZh: inlineNpc?.religionZh || [],
    descZh: "找不到該 NPC。",
    descEn: "NPC not found."
  };

  const [chars] = await Promise.all([loadCharacters(), loadDeityTitles()]);
  const record = findCharacter(chars, baseNpc, getSlugId());
  const mergedNpc = { ...baseNpc };
  if (record) {
    mergedNpc.id = record.id || mergedNpc.id;
    mergedNpc.name = record.name || mergedNpc.name;
    mergedNpc.nameEn = record.nameEn || mergedNpc.nameEn;
    mergedNpc.nameZh = record.nameZh || mergedNpc.nameZh;
    mergedNpc.image = resolveImage(record.image) || mergedNpc.image;
    mergedNpc.gender = record.gender || mergedNpc.gender;
    mergedNpc.race = record.race || mergedNpc.race;
    mergedNpc.raceEn = record.raceEn || mergedNpc.raceEn;
    mergedNpc.raceZh = record.raceZh || mergedNpc.raceZh;
    mergedNpc.status = record.status || mergedNpc.status;
    mergedNpc.descZh = record.descZh || mergedNpc.descZh;
    mergedNpc.descEn = record.descEn || mergedNpc.descEn;
    const resolvedRelated = resolveRelated(chars, record.related || mergedNpc.related);
    if (resolvedRelated.length) {
      mergedNpc.related = resolvedRelated;
    } else {
      const fallbackRelated = toList(record.related || mergedNpc.related).map((rid) => ({
        name: rid,
        nameEn: rid,
        nameZh: rid,
        url: normalizeRelatedUrl(`npc_page/pages/${rid}.html`)
      }));
      mergedNpc.related = fallbackRelated;
    }
    mergedNpc.religion = record.religion || mergedNpc.religion;
    mergedNpc.religionEn = record.religionEn || mergedNpc.religionEn;
    mergedNpc.religionZh = record.religionZh || mergedNpc.religionZh;
    mergedNpc.location = record.location || mergedNpc.location;
    mergedNpc.locationEn = record.locationEn || mergedNpc.locationEn;
    mergedNpc.locationZh = record.locationZh || mergedNpc.locationZh;
  }

  ensurePrettyUrl(mergedNpc.id || mergedNpc.nameEn || mergedNpc.nameZh || mergedNpc.name);
  currentNpc = mergedNpc;
  render(mergedNpc);
  await renderAppearances(mergedNpc);
})();

window.addEventListener("qa:violent", (event) => {
  const enabled = Boolean(event && event.detail && event.detail.enabled);
  violentState.enabled = enabled;
  document.documentElement.dataset.qaViolent = enabled ? "true" : "false";
  if (currentNpc) render(currentNpc);
});

function setDescription(el, text, fallback) {
  if (!el) return;
  const content = (text || "").trim() || fallback;
  const lines = content.split(/\n{2,}/).flatMap((block, blockIndex) =>
    block.split(/\n+/).map((line, lineIndex) => ({
      text: line,
      paragraph: blockIndex > 0 && lineIndex === 0
    }))
  );
  const existing = Array.from(el.querySelectorAll(".description-line"));
  if (existing.length === lines.length && existing.every((node, index) =>
    node.textContent === lines[index].text &&
    node.classList.contains("description-paragraph") === lines[index].paragraph
  )) return;
  el.replaceChildren();
  lines.forEach(({ text, paragraph }) => {
    const span = document.createElement("span");
    span.className = "description-line";
    if (paragraph) span.classList.add("description-paragraph");
    span.textContent = text;
    el.appendChild(span);
  });
}

function setProfileInfo(className, text, labels) {
  const meta = getMetaContainer();
  if (!meta) return;
  let line = meta.querySelector(`.${className}`);
  if (!line) {
    line = document.createElement("div");
    line.className = `profile-info ${className}`;
    const label = document.createElement("dt");
    label.className = "profile-info__label";
    const value = document.createElement("dd");
    value.className = "profile-info__value";
    line.append(label, value);
    meta.appendChild(line);
  }
  line.querySelector("dt").textContent = labels[languageState.value];
  line.querySelector("dd").textContent = text;
}

function renderRace(npc) {
  const lang = languageState.value;
  const preferred = toList(lang === "zh" ? npc.raceZh : npc.raceEn);
  const fallback = toList(lang === "zh" ? npc.raceEn : npc.raceZh);
  const entries = preferred.length ? preferred : fallback.length ? fallback : toList(npc.race);
  const text = entries.length
    ? entries.join(lang === "zh" ? "、" : ", ")
    : (lang === "zh" ? "種族未知" : "Race unknown");
  setProfileInfo("race-text", text, { zh: "種族", en: "Race" });
}

function renderGender(gender) {
  const info = genderMap[(gender || "").toLowerCase()] || genderMap.other;
  setProfileInfo("gender-text", info[languageState.value], { zh: "性別", en: "Gender" });
}

async function loadDeityTitles() {
  try {
    const response = await fetch(new URL("deities/data/deities.json", rootBase));
    if (!response.ok) return;
    const deities = await response.json();
    deities.forEach(({ name, title }) => {
      const entry = {
        zh: `${title?.zh || ""}${name.zh}`,
        en: title?.en ? `${name.en}, ${title.en}` : name.en
      };
      religionMap[normalize(name.zh)] = entry;
      religionMap[normalize(name.en)] = entry;
    });
  } catch (error) {
    console.warn("Unable to load deity titles", error);
  }
}

function renderReligion(npc) {
  const lang = languageState.value;
  const preferred = lang === "zh" ? toList(npc.religionZh) : toList(npc.religionEn);
  const fallback = lang === "zh" ? toList(npc.religionEn) : toList(npc.religionZh);
  const entries = preferred.length ? preferred : fallback.length ? fallback : toList(npc.religion);
  const labels = entries.map(label => religionMap[normalize(label)]?.[lang] || label);
  const text = labels.length
    ? labels.join(lang === "zh" ? "、" : "; ")
    : (lang === "zh" ? "信仰未知" : "Faith unknown");
  setProfileInfo("religion-text", text, { zh: "信仰", en: "Faith" });
}

function getMetaContainer() {
  const row = document.querySelector(".npc-profile");
  if (!row) return null;
  let meta = row.querySelector(".title-meta");
  if (!meta) {
    meta = document.createElement("dl");
    meta.className = "title-meta";
    row.appendChild(meta);
  }
  return meta;
}

function renderSignature(npc) {
  const profile = document.querySelector(".npc-profile");
  if (!profile) return;
  const existing = profile.querySelector(".npc-signature");
  const src = signatureFiles[npc.id] || existing?.getAttribute("src");
  if (!src) {
    existing?.remove();
    return;
  }
  if (existing?.src === src) return;
  existing?.remove();
  const signature = document.createElement("img");
  signature.className = "npc-signature";
  signature.alt = `${npc.nameEn || npc.name || npc.id} signature`;
  signature.addEventListener("error", () => signature.remove(), { once: true });
  signature.src = src;
  profile.querySelector(".portrait").after(signature);
}

function ensureProfileLayout() {
  const portrait = elements.portrait?.closest(".portrait");
  const title = document.querySelector(".title-row");
  if (!portrait || !title || portrait.closest(".npc-profile")) return;
  const profile = document.createElement("div");
  profile.className = "npc-profile";
  portrait.before(profile);
  profile.append(portrait);
}

function ensureContentSections() {
  const content = elements.content;
  if (!content) return;

  ensureProfileLayout();

  if (!content.querySelector(".intro-seal")) {
    const seal = document.createElement("img");
    seal.className = "intro-seal";
    seal.src = new URL("../../../assets/logo/rugatha-icon.png", import.meta.url).href;
    seal.alt = "";
    content.appendChild(seal);

    // Track the actual portrait size, including image loads and mobile resizing.
    const portrait = elements.portrait?.closest(".portrait");
    if (portrait) {
      const syncHeight = () => {
        content.style.setProperty("--portrait-height", `${portrait.getBoundingClientRect().height}px`);
      };
      new ResizeObserver(syncHeight).observe(portrait);
      syncHeight();
    }
  }

  if (!elements.details) {
    const layout = document.querySelector(".layout");
    if (!layout) return;
    const details = document.createElement("div");
    details.className = "npc-details";
    layout.after(details);
    const fate = document.querySelector(".qa");
    if (fate) details.appendChild(fate);
    elements.details = details;
  }
}

function insertRelated(items) {
  if (!elements.details) return;
  const existing = elements.details.querySelector(".related");
  if (existing) existing.remove();
  const wrap = document.createElement("div");
  wrap.className = "related";
  const title = document.createElement("h2");
  title.className = "section-title";
  title.textContent = i18n.relatedTitle[languageState.value];
  wrap.appendChild(title);

  if (items.length) {
    const list = document.createElement("div");
    list.className = "related-list";
    items.forEach((item) => {
      const card = document.createElement(item.url ? "a" : "div");
      card.className = "related-card";
      if (item.url) {
        card.href = item.url;
        card.target = "_self";
      }

      const displayName = getDisplayName(item) || "NPC";
      if (item.image) {
        const img = document.createElement("img");
        img.className = "related-card__img";
        if (item.image.startsWith("https://firebasestorage.googleapis.com/")) img.crossOrigin = "anonymous";
        img.loading = "lazy";
        img.src = item.image;
        img.alt = displayName || "NPC portrait";
        card.appendChild(img);
      }

      const name = document.createElement("div");
      name.className = "related-card__name";
      name.textContent = displayName;
      if (displayName.length > 28) card.classList.add("related-card--long-name");
      card.title = displayName;
      card.appendChild(name);

      list.appendChild(card);
    });
    wrap.appendChild(list);
  } else {
    const empty = document.createElement("span");
    empty.className = "location-empty";
    empty.textContent = i18n.relatedEmpty[languageState.value];
    wrap.appendChild(empty);
  }

  elements.details.insertBefore(makeCollapsible(wrap, "related"), elements.details.querySelector(".related-locations, .qa"));
}

function renderStatus(status) {
  const info = statusMap[(status || "").toLowerCase()] || statusMap.other;
  setProfileInfo("status-text", info[languageState.value], { zh: "狀態", en: "Status" });
}
