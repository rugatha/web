const siteRoot = new URL("../", import.meta.url);

const DATA_SOURCES = {
  chapters: "campaigns/data/chapter-content.json",
  deities: "deities/data/deities.json",
  npcs: "npc/data/characters.json",
  pcs: "campaigns/pages/pcs.json",
  locations: "map/location/assets/location.json"
};

// These PC pages are not currently referenced by the campaign roster data.
const EXTRA_PC_PAGES = ["cecil", "mr-green", "ravi", "yi"].map(
  (slug) => `pc/articles/${slug}.html`
);

const slugify = (value) =>
  value
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");

const fetchJson = async (url) => {
  const response = await fetch(new URL(url, siteRoot), { cache: "no-cache" });
  if (!response.ok) throw new Error(`Failed to load ${url} (${response.status})`);
  return response.json();
};

const loadRandomDestinations = async () => {
  const [chapterContent, deities, npcs, pcRoster, locations] = await Promise.all(
    Object.values(DATA_SOURCES).map(fetchJson)
  );

  const chapterPages = Object.values(chapterContent)
    .map((chapter) => chapter.source)
    .filter((source) => /^campaigns\/pages\/.+\/chpt\d+\.html$/.test(source));

  const deityPages = deities
    .map((deity) => deity.link)
    .filter(Boolean)
    .map((link) => `deities/${link.replace(/^\.\//, "")}`);

  const npcPages = npcs
    .map((character) => character.url)
    .filter(Boolean);

  const pcNames = Object.values(pcRoster.pcs || {}).flat();
  const pcPages = [...new Set(pcNames)].map(
    (name) => `pc/articles/${slugify(name)}.html`
  );

  const locationPages = ["map/"];
  const childKeys = ["realms", "kingdoms", "cities", "pois"];
  const visitLocation = (node, route = "map/location/", depth = 0) => {
    locationPages.push(route);
    for (const child of node[childKeys[depth]] || []) {
      visitLocation(child, `${route}${child.slug}/`, depth + 1);
    }
  };
  visitLocation(locations);

  return [...new Set([...chapterPages, ...deityPages, ...npcPages, ...pcPages, ...EXTRA_PC_PAGES, ...locationPages])];
};

let randomDestinations;
const getRandomDestinations = () => {
  randomDestinations ||= loadRandomDestinations().catch((error) => {
    console.error("Unable to prepare random page destinations", error);
    randomDestinations = null;
    return [];
  });
  return randomDestinations;
};

const trackD20Click = (button) => {
  if (typeof window.gtag !== "function") return;

  window.gtag("event", "d20_click", {
    button_location: button.dataset.randomPage,
    button_asset: "toolbox/icons/d20-front.webp"
  });
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const activeSpins = new WeakMap();
const canSpin = () => !reducedMotion.matches && !document.hidden;

const spinD20 = async (button) => {
  const visual = button.querySelector(".random-d20-visual");
  if (!visual || !canSpin()) return;

  try {
    const { animateDice, createDie } = await import("./dice-animation.js?v=20261207-d20-outline");
    if (!visual.isConnected || !canSpin()) return;

    activeSpins.get(visual)?.();
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const die = createDie(canvas, 20, { rounded: true, startFaceForward: true, insetOutline: true });
    if (!die) return;

    await new Promise((resolve, reject) => {
      let cancel;
      const finish = () => {
        cancel?.();
        die.dispose();
        canvas.remove();
        visual.classList.remove("is-rolling");
        document.removeEventListener("visibilitychange", finish);
        activeSpins.delete(visual);
        resolve();
      };

      try {
        visual.append(canvas);
        die.resize(canvas.getBoundingClientRect());
        die.aim(20);
        visual.classList.add("is-rolling");
        activeSpins.set(visual, finish);
        document.addEventListener("visibilitychange", finish);
        cancel = animateDice([die], finish);
      } catch (error) {
        reject(error);
        finish();
      }
    });
  } catch (error) {
    console.warn("Unable to animate the random page d20", error);
  }
};

let navigating = false;

// Delegate events because member cards are rebuilt on language and bookmark updates.
document.addEventListener("pointerover", (event) => {
  const button = event.target.closest?.("[data-random-page]");
  if (button && !navigating && event.pointerType !== "touch" && !button.contains(event.relatedTarget)) {
    void spinD20(button);
  }
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest?.("[data-random-page]");
  if (!button || navigating) return;

  navigating = true;
  try {
    trackD20Click(button);
    const [destinations] = await Promise.all([getRandomDestinations(), spinD20(button)]);
    if (!destinations.length) return;
    const destination = destinations[Math.floor(Math.random() * destinations.length)];
    window.location.assign(new URL(destination, siteRoot).href);
  } finally {
    navigating = false;
  }
});
