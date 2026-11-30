import { j as jsxs, a as jsx, u as useSyncExternalStore, b as useContext, c as createContext, d as useId, m as motion, A as AnimatePresence, e as useRef, f as useDragControls, g as useLayoutEffect, F as Fragment, h as useState, i as useEffect, k as useReducedMotion, S as Suspense, l as lazy } from "./interaction-D5szvhP4.js";
import { b, bM, l } from "./index-Cx0Mt3qq.js";
import { D as DEFAULT_CAPI_LOOK, C as CAPI_ITEMS, a as CAPI_SLOTS, b as CapybaraArt } from "./capi-art-BTt3MRdO.js";
import TjmsPdfCSSIZyUe_js from "./TjmsPdf-CSSIZyUe.js";
import { indexCorrections } from "./tjmsCorrections-zNhyvF7i.js";
const { createRoot } = b;
const scriptRel = function detectScriptRel() {
  const relList = typeof document !== "undefined" && document.createElement("link").relList;
  return relList && relList.supports && relList.supports("modulepreload") ? "modulepreload" : "preload";
}();
const assetsURL = function(dep, importerUrl) {
  return new URL(dep, importerUrl).href;
};
const seen = {};
const __vitePreload = function preload(baseModule, deps, importerUrl) {
  let promise = Promise.resolve();
  if (deps && deps.length > 0) {
    const links = document.getElementsByTagName("link");
    const cspNonceMeta = document.querySelector(
      "meta[property=csp-nonce]"
    );
    const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
    promise = Promise.allSettled(
      deps.map((dep) => {
        dep = assetsURL(dep, importerUrl);
        if (dep in seen) return;
        seen[dep] = true;
        const isCss = dep.endsWith(".css");
        const cssSelector = isCss ? '[rel="stylesheet"]' : "";
        const isBaseRelative = !!importerUrl;
        if (isBaseRelative) {
          for (let i = links.length - 1; i >= 0; i--) {
            const link2 = links[i];
            if (link2.href === dep && (!isCss || link2.rel === "stylesheet")) {
              return;
            }
          }
        } else if (document.querySelector(`link[href="${dep}"]${cssSelector}`)) {
          return;
        }
        const link = document.createElement("link");
        link.rel = isCss ? "stylesheet" : scriptRel;
        if (!isCss) {
          link.as = "script";
        }
        link.crossOrigin = "";
        link.href = dep;
        if (cspNonce) {
          link.setAttribute("nonce", cspNonce);
        }
        document.head.appendChild(link);
        if (isCss) {
          return new Promise((res, rej) => {
            link.addEventListener("load", res);
            link.addEventListener(
              "error",
              () => rej(new Error(`Unable to preload CSS for ${dep}`))
            );
          });
        }
      })
    );
  }
  function handlePreloadError(err) {
    const e = new Event("vite:preloadError", {
      cancelable: true
    });
    e.payload = err;
    window.dispatchEvent(e);
    if (!e.defaultPrevented) {
      throw err;
    }
  }
  return promise.then((res) => {
    for (const item of res || []) {
      if (item.status !== "rejected") continue;
      handlePreloadError(item.reason);
    }
    return baseModule().catch(handlePreloadError);
  });
};
class ContentDB extends bM {
  catalog;
  data;
  pdf;
  constructor(exam) {
    super("lex-" + exam + "-conteudo");
    this.version(1).stores({ catalog: "", data: "", pdf: "" });
  }
}
const databases = { tjms: new ContentDB("tjms"), tjsp: new ContentDB("tjsp") };
async function installContent(file, exam) {
  const contentDB = databases[exam];
  const entries = /* @__PURE__ */ new Map();
  const decoder = new TextDecoder();
  let pos = 0;
  while (pos + 30 <= file.size) {
    const header = new DataView(await file.slice(pos, pos + 30).arrayBuffer());
    if (header.getUint32(0, true) !== 67324752) break;
    if (header.getUint16(8, true) || header.getUint16(6, true) & 9) throw Error("Selecione o ZIP original preparado para o Lex.");
    const bytes = header.getUint32(18, true);
    const length = header.getUint16(26, true);
    const start = pos + 30 + length + header.getUint16(28, true);
    if (start + bytes > file.size) throw Error("O arquivo está incompleto.");
    const path = decoder.decode(await file.slice(pos + 30, pos + 30 + length).arrayBuffer());
    entries.set(path, file.slice(start, start + bytes));
    pos = start + bytes;
  }
  const manifest = entries.get("lex-" + exam + ".json");
  if (!manifest) throw Error("Selecione o pacote do " + exam.toUpperCase() + " para esta trilha.");
  const { format, lessons } = JSON.parse(await manifest.text());
  if (format !== 1 || !Array.isArray(lessons) || !lessons.length) throw Error("Formato de pacote incompatível.");
  for (const m of lessons) {
    if (!m || !/^[a-f0-9]{64}$/.test(m.id) || typeof m.title !== "string" || typeof m.subject !== "string" || !entries.has("aulas/" + m.id + ".gz") || !entries.has(m.pdf)) throw Error("O pacote contém uma aula incompleta.");
  }
  const ids = lessons.map((m) => m.id);
  await contentDB.transaction("rw", contentDB.catalog, contentDB.data, contentDB.pdf, async () => {
    await contentDB.catalog.bulkPut(lessons, ids);
    await contentDB.data.bulkPut(ids.map((id) => entries.get("aulas/" + id + ".gz")), ids);
    await contentDB.pdf.bulkPut(lessons.map((m) => entries.get(m.pdf)), ids);
  });
}
async function getLesson(id, exam) {
  const file = await databases[exam].data.get(id);
  if (!file) throw Error("Reinstale o ZIP para recuperar esta aula.");
  return new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).json();
}
const S = ({ size = 22, children, ...p }) => /* @__PURE__ */ jsx("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", ...p, children });
const IStudy = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M12 6.5c-2-1.6-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6-.1-8 1.5Z" }),
  /* @__PURE__ */ jsx("path", { d: "M12 6.5v13" })
] });
const IBook = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3Z" }),
  /* @__PURE__ */ jsx("path", { d: "M5 16.5a3 3 0 0 1 3-3h11" }),
  /* @__PURE__ */ jsx("path", { d: "M9 8h6" })
] });
const IClipboard = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M8 5H5.5v15h13V5H16" }),
  /* @__PURE__ */ jsx("rect", { x: "8", y: "3.5", width: "8", height: "3", rx: "1" }),
  /* @__PURE__ */ jsx("path", { d: "M8.5 11h7m-7 4h7" })
] });
const IMap = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("rect", { x: "4", y: "4", width: "6.5", height: "6.5", rx: "1.6" }),
  /* @__PURE__ */ jsx("rect", { x: "13.5", y: "4", width: "6.5", height: "6.5", rx: "1.6" }),
  /* @__PURE__ */ jsx("rect", { x: "4", y: "13.5", width: "6.5", height: "6.5", rx: "1.6" }),
  /* @__PURE__ */ jsx("rect", { x: "13.5", y: "13.5", width: "6.5", height: "6.5", rx: "1.6" })
] });
const IChevR = (p) => /* @__PURE__ */ jsx(S, { ...p, children: /* @__PURE__ */ jsx("path", { d: "m9.5 6 6 6-6 6" }) });
const IChevL = (p) => /* @__PURE__ */ jsx(S, { ...p, children: /* @__PURE__ */ jsx("path", { d: "m14.5 6-6 6 6 6" }) });
const IClose = (p) => /* @__PURE__ */ jsx(S, { ...p, children: /* @__PURE__ */ jsx("path", { d: "M6 6l12 12M18 6 6 18" }) });
const ISearch = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("circle", { cx: "11", cy: "11", r: "6" }),
  /* @__PURE__ */ jsx("path", { d: "m20 20-4.5-4.5" })
] });
const ITarget = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "8" }),
  /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "4.5" }),
  /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "1", fill: "currentColor" })
] });
const IFlame = (p) => /* @__PURE__ */ jsx(S, { ...p, children: /* @__PURE__ */ jsx("path", { d: "M12 20c3.5 0 6-2.4 6-5.8 0-3.6-2.8-5.6-3.6-8.7-1.6 1.5-2 3.2-2 4.6-1.2-.8-2-2.4-2-4.1C7.6 7.8 6 10.8 6 14.2 6 17.6 8.5 20 12 20Z" }) });
const ICheck = (p) => /* @__PURE__ */ jsx(S, { ...p, children: /* @__PURE__ */ jsx("path", { d: "m5 12.5 4.5 4.5L19 7.5" }) });
const IX = (p) => /* @__PURE__ */ jsx(S, { ...p, children: /* @__PURE__ */ jsx("path", { d: "M7 7l10 10M17 7 7 17" }) });
const IShield = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M12 3.5 19 6v5.5c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6Z" }),
  /* @__PURE__ */ jsx("path", { d: "m9 12 2 2 4-4" })
] });
const IUpload = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M12 15.5V5M7.5 9.5 12 5l4.5 4.5" }),
  /* @__PURE__ */ jsx("path", { d: "M5 15v4.5h14V15" })
] });
const IHistory = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" }),
  /* @__PURE__ */ jsx("path", { d: "M4.5 4.5V9H9" }),
  /* @__PURE__ */ jsx("path", { d: "M12 8v4.5l3 1.8" })
] });
const IScale = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M12 4v16M7 20h10M5 7h14" }),
  /* @__PURE__ */ jsx("path", { d: "m5 7-2.5 6a2.5 2.5 0 0 0 5 0Z" }),
  /* @__PURE__ */ jsx("path", { d: "m19 7-2.5 6a2.5 2.5 0 0 0 5 0Z" })
] });
const IGavel = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "m13.5 4.5 6 6M10.5 7.5l6 6M12 6l4.5 4.5-3 3L9 9Z" }),
  /* @__PURE__ */ jsx("path", { d: "m10.5 12-6.5 6.5" }),
  /* @__PURE__ */ jsx("path", { d: "M13 20h7" })
] });
const IColumns = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M3.5 9 12 4.5 20.5 9Z" }),
  /* @__PURE__ */ jsx("path", { d: "M5.5 9.5v8M9.5 9.5v8M14.5 9.5v8M18.5 9.5v8M3.5 19.5h17" })
] });
const IBriefcase = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("rect", { x: "3.5", y: "7.5", width: "17", height: "12", rx: "2.5" }),
  /* @__PURE__ */ jsx("path", { d: "M9 7.5V5.5h6v2M3.5 12.5h17" })
] });
const IHandcuffs = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("circle", { cx: "7.5", cy: "14.5", r: "4" }),
  /* @__PURE__ */ jsx("circle", { cx: "16.5", cy: "14.5", r: "4" }),
  /* @__PURE__ */ jsx("path", { d: "M7.5 10.5V7a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v3.5" })
] });
const IFamily = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("circle", { cx: "8", cy: "7.5", r: "2.5" }),
  /* @__PURE__ */ jsx("circle", { cx: "16", cy: "7.5", r: "2.5" }),
  /* @__PURE__ */ jsx("circle", { cx: "12", cy: "13", r: "2" }),
  /* @__PURE__ */ jsx("path", { d: "M3.5 19c.6-3 2.3-5 4.5-5M20.5 19c-.6-3-2.3-5-4.5-5M8.5 20c.5-2 1.8-3.3 3.5-3.3s3 1.3 3.5 3.3" })
] });
const IPeople = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("circle", { cx: "9", cy: "8.5", r: "3" }),
  /* @__PURE__ */ jsx("path", { d: "M3.5 19c.8-3 3-4.8 5.5-4.8s4.7 1.8 5.5 4.8" }),
  /* @__PURE__ */ jsx("circle", { cx: "17", cy: "9.5", r: "2.3" }),
  /* @__PURE__ */ jsx("path", { d: "M16 14.5c2.2 0 3.8 1.5 4.5 4" })
] });
const IBuilding = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("rect", { x: "5", y: "3.5", width: "14", height: "17", rx: "1.5" }),
  /* @__PURE__ */ jsx("path", { d: "M9 7.5h2M13 7.5h2M9 11h2M13 11h2M9 14.5h2M13 14.5h2M10.5 20.5v-3h3v3" })
] });
const IMonitor = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("rect", { x: "3", y: "4", width: "18", height: "12", rx: "2" }),
  /* @__PURE__ */ jsx("path", { d: "M8 20h8M12 16v4" })
] });
const IShieldLock = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M12 3.5 5 6v5.5c0 4.3 2.9 7.7 7 9 4.1-1.3 7-4.7 7-9V6Z" }),
  /* @__PURE__ */ jsx("rect", { x: "9", y: "11", width: "6", height: "4.5", rx: "1" }),
  /* @__PURE__ */ jsx("path", { d: "M10.2 11V9.6a1.8 1.8 0 0 1 3.6 0V11" })
] });
const ICoin = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("ellipse", { cx: "12", cy: "7", rx: "7", ry: "3" }),
  /* @__PURE__ */ jsx("path", { d: "M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" })
] });
const IDoc = (p) => /* @__PURE__ */ jsxs(S, { ...p, children: [
  /* @__PURE__ */ jsx("path", { d: "M6.5 3.5h7.5l4 4v13h-11.5Z" }),
  /* @__PURE__ */ jsx("path", { d: "M13.5 3.5V8h4.5M9.5 12h5M9.5 15h5M9.5 18h3" })
] });
const IText = (p) => /* @__PURE__ */ jsx(S, { ...p, children: /* @__PURE__ */ jsx("path", { d: "M5 7V5h14v2M12 5v14M9 19h6" }) });
const subjects = {
  "informática": [IMonitor, "#83a2dc"],
  "raciocínio lógico": [IScale, "#aa9cd5"],
  "legislação do tjsp": [IClipboard, "#80a9d2"],
  "direito civil": [IFamily, "#d89c85"],
  "direito processual civil": [IScale, "#a39ad5"],
  "direito penal": [IHandcuffs, "#df8b86"],
  "direito processual penal": [IGavel, "#bba1d6"],
  "direito constitucional": [IColumns, "#cda967"],
  "direito administrativo": [IBuilding, "#7faaba"],
  "direito tributário": [ICoin, "#83ab89"],
  "direito empresarial": [IBriefcase, "#bb9873"],
  "língua portuguesa": [IText, "#7cb6aa"],
  "legislação do tjms": [IClipboard, "#80a9d2"],
  "legislação especial": [IBook, "#af9dce"],
  "legislação penal especial": [IShieldLock, "#c8898f"],
  "estatuto da pessoa com deficiência": [IPeople, "#85b4b6"],
  "tecnologia da informação": [IMonitor, "#83a2dc"],
  "direito processual do trabalho": [IBriefcase, "#bd9b83"],
  "legislação": [IDoc, "#b9ad8e"],
  "lei n. 14.133/2021 licitações e contratos": [IShield, "#8eaaa1"]
};
function TjmsHeadingIcon({ title }) {
  const [Icon, color] = subjects[title.toLocaleLowerCase("pt-BR")] || [IBook, "#aeb3f5"];
  return /* @__PURE__ */ jsx("span", { "aria-hidden": "true", className: "subject-symbol tj-heading-symbol", style: { "--subject-accent": color }, children: /* @__PURE__ */ jsx(Icon, { size: 29 }) });
}
function TjmsSubject({ title, total, complete, onOpen }) {
  const [Icon, color] = subjects[title.toLocaleLowerCase("pt-BR")] || [IBook, "#c8a86a"];
  return /* @__PURE__ */ jsxs("button", { className: "tj-subject", onClick: onOpen, style: { "--subject-accent": color }, children: [
    /* @__PURE__ */ jsx("span", { className: "subject-symbol", children: /* @__PURE__ */ jsx(Icon, { size: 25 }) }),
    /* @__PURE__ */ jsxs("span", { className: "subject-copy", children: [
      /* @__PURE__ */ jsx("strong", { children: title }),
      /* @__PURE__ */ jsxs("small", { children: [
        total,
        " aulas · ",
        complete,
        " na meta"
      ] })
    ] }),
    /* @__PURE__ */ jsx(IChevR, { size: 16 }),
    /* @__PURE__ */ jsx("progress", { value: complete, max: total, "aria-label": "Aulas na meta em " + title })
  ] });
}
const PRIMARY_PROFILE_ID = "principal";
const PROFILE_SETTINGS_KEY = "lex.settings";
const ACTIVE_KEY = "lex.active-profile";
const RECORD_PREFIX = "lex.profiles.";
const primary = { id: PRIMARY_PROFILE_ID, kind: "estudante", createdAt: 0 };
function readProfile(id) {
  if (id === PRIMARY_PROFILE_ID) return primary;
  if (!/^[0-9a-f]{32}$/.test(id)) return;
  try {
    const stored = JSON.parse(localStorage.getItem(RECORD_PREFIX + id) ?? "null");
    if (stored?.id === id && (stored.kind === "estudante" || stored.kind === "assistente") && Number.isFinite(stored.createdAt)) return stored;
  } catch {
  }
}
function selectedProfile() {
  try {
    return readProfile(localStorage.getItem(ACTIVE_KEY) ?? PRIMARY_PROFILE_ID) ?? primary;
  } catch {
    return primary;
  }
}
const activeProfile = selectedProfile();
const profileStorageKey = (key2, id = activeProfile.id) => id === PRIMARY_PROFILE_ID ? key2 : `lex.player.${id}.${key2}`;
const STATES = {
  AC: "Acre",
  AL: "Alagoas",
  AP: "Amapá",
  AM: "Amazonas",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MT: "Mato Grosso",
  MS: "Mato Grosso do Sul",
  MG: "Minas Gerais",
  PA: "Pará",
  PB: "Paraíba",
  PR: "Paraná",
  PE: "Pernambuco",
  PI: "Piauí",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul",
  RO: "Rondônia",
  RR: "Roraima",
  SC: "Santa Catarina",
  SP: "São Paulo",
  SE: "Sergipe",
  TO: "Tocantins"
};
const normalize = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const lookup = new Map(Object.entries(STATES).flatMap(([code, name]) => [
  [normalize(name), code],
  [code.toLowerCase(), code]
]));
function ufOf(value) {
  return typeof value === "string" ? lookup.get(normalize(value).replace(/^br-/, "")) : void 0;
}
const DEFAULTS = { level: "simples", dailyMinutes: 15, lawFont: "sans", textSize: "m", transparency: "auto", motion: "auto", perf: "auto", haptics: true, underlineAll: false, area: "geral", provarMix: "ambos", theme: "aura", name: "", when: "noite", weather: { on: true }, wellbeing: true, studyFocus: false };
function normalizedSettings(value) {
  return {
    level: ["simples", "tecnico", "concurso"].includes(value.level ?? "") ? value.level : DEFAULTS.level,
    dailyMinutes: typeof value.dailyMinutes === "number" && Number.isFinite(value.dailyMinutes) && value.dailyMinutes > 0 ? value.dailyMinutes : DEFAULTS.dailyMinutes,
    lawFont: value.lawFont === "serif" ? "serif" : DEFAULTS.lawFont,
    textSize: value.textSize === "l" || value.textSize === "xl" ? value.textSize : DEFAULTS.textSize,
    transparency: value.transparency === "full" || value.transparency === "reduced" ? value.transparency : DEFAULTS.transparency,
    motion: value.motion === "full" || value.motion === "reduced" ? value.motion : DEFAULTS.motion,
    perf: value.perf === "low" ? "low" : DEFAULTS.perf,
    haptics: typeof value.haptics === "boolean" ? value.haptics : DEFAULTS.haptics,
    underlineAll: value.underlineAll === true,
    area: value.area === "tjsp" || value.area === "tjms" ? value.area : DEFAULTS.area,
    provarMix: value.provarMix === "literal" || value.provarMix === "casos" ? value.provarMix : DEFAULTS.provarMix,
    theme: "aura",
    name: typeof value.name === "string" ? value.name.slice(0, 24) : "",
    when: value.when === "manha" || value.when === "tarde" ? value.when : DEFAULTS.when,
    weather: {
      on: typeof value.weather?.on === "boolean" ? value.weather.on : DEFAULTS.weather.on,
      lat: Number.isFinite(value.weather?.lat) && Math.abs(value.weather.lat) <= 90 ? value.weather.lat : void 0,
      lon: Number.isFinite(value.weather?.lon) && Math.abs(value.weather.lon) <= 180 ? value.weather.lon : void 0,
      city: typeof value.weather?.city === "string" ? value.weather.city : void 0,
      uf: ufOf(value.weather?.uf) ?? (typeof value.weather?.city === "string" ? ufOf(value.weather.city.split(" – ")[1]) : void 0)
    },
    wellbeing: typeof value.wellbeing === "boolean" ? value.wellbeing : DEFAULTS.wellbeing,
    studyFocus: value.studyFocus === true
  };
}
function readProfileSettings(id) {
  try {
    return normalizedSettings(JSON.parse(localStorage.getItem(profileStorageKey(PROFILE_SETTINGS_KEY, id)) || "{}") ?? {});
  } catch {
    return DEFAULTS;
  }
}
profileStorageKey(PROFILE_SETTINGS_KEY);
let state$1 = readProfileSettings();
const subs$1 = /* @__PURE__ */ new Set();
function subscribeSettings(fn) {
  subs$1.add(fn);
  return () => subs$1.delete(fn);
}
function apply() {
  if (typeof document === "undefined") return;
  const r = document.documentElement;
  r.dataset.lawfont = state$1.lawFont;
  r.dataset.textsize = state$1.textSize;
  if (state$1.transparency === "auto") delete r.dataset.transparency;
  else r.dataset.transparency = state$1.transparency;
  if (state$1.motion === "auto") delete r.dataset.motion;
  else r.dataset.motion = state$1.motion;
  if (isLowPerformance()) r.dataset.perf = "low";
  else delete r.dataset.perf;
  r.dataset.theme = effectiveTheme();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", "#0e1324");
}
function effectiveTheme() {
  return "aura";
}
function isLowPerformance() {
  if (state$1.perf === "low") return true;
  if (typeof navigator === "undefined") return false;
  const memory = navigator.deviceMemory;
  return memory !== void 0 && memory <= 2 || navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2;
}
if (typeof document !== "undefined") apply();
const getSettings = () => state$1;
function useSettings() {
  return useSyncExternalStore(subscribeSettings, () => state$1, () => state$1);
}
function reducedMotion() {
  if (state$1.studyFocus && typeof document !== "undefined" && document.documentElement.dataset.study === "1") return true;
  if (state$1.motion === "reduced") return true;
  if (state$1.motion === "full") return false;
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function haptic(kind = "tap") {
  if (!state$1.haptics || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  const pattern = { tap: 8, soft: 4, ok: [10, 40, 14], bad: [28, 50, 28] }[kind];
  try {
    navigator.vibrate(pattern);
  } catch {
  }
}
const CACHE = profileStorageKey("lex.weather");
const TTL = 20 * 60 * 1e3;
function hourOf(d, timezone) {
  if (timezone) {
    try {
      return Number(new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "numeric", hourCycle: "h23" }).format(d));
    } catch {
    }
  }
  return d.getHours();
}
function periodOf(d = /* @__PURE__ */ new Date()) {
  const h = d.getHours();
  return h < 5 ? "madrugada" : h < 12 ? "manha" : h < 18 ? "tarde" : "noite";
}
function wxOf(code) {
  if (code === 0) return "clear";
  if (code <= 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 95) return "storm";
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return "snow";
  return "rain";
}
function rainOf(code) {
  if (wxOf(code) === "storm" || code === 65 || code === 67 || code === 82) return "heavy";
  if (wxOf(code) !== "rain") return void 0;
  return code >= 51 && code <= 57 ? "drizzle" : "rain";
}
const locationKey = ({ on, lat, lon }) => on && lat !== void 0 && lon !== void 0 ? lat + ":" + lon : null;
function readCache(key2) {
  if (!key2) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE) || "null");
    if (saved?.key === key2 && Number.isFinite(saved.weather?.at) && Date.now() - saved.weather.at < TTL * 6) return saved.weather;
  } catch {
  }
  return null;
}
function deriveAmbient(now, weather) {
  const wx = weather ? wxOf(weather.code) : null;
  const feels = weather?.feels ?? weather?.t;
  const temp = feels === void 0 ? null : feels >= 28 ? "hot" : feels <= 16 ? "cold" : "mild";
  const hour = hourOf(now, weather?.timezone);
  const time = now.getTime();
  const sunrise = weather?.sunrise;
  const sunset = weather?.sunset;
  const knownSun = sunrise !== void 0 && sunset !== void 0 && Math.abs(time - sunrise) < 864e5;
  const day = knownSun ? time >= sunrise && time < sunset : weather?.day;
  const twilight = knownSun && Math.min(Math.abs(time - sunrise), Math.abs(time - sunset)) < 35 * 6e4;
  const period = day === void 0 ? periodOf(now) : day ? hour < 12 ? "manha" : "tarde" : hour < 12 ? "madrugada" : "noite";
  return {
    now,
    period,
    weather: weather && day !== void 0 && day !== weather.day ? { ...weather, day } : weather,
    wx,
    temp,
    light: twilight ? "twilight" : period === "manha" || period === "tarde" ? "day" : "night",
    rain: weather ? rainOf(weather.code) : void 0
  };
}
let key$1 = locationKey(getSettings().weather);
let state = deriveAmbient(/* @__PURE__ */ new Date(), readCache(key$1));
const subs = /* @__PURE__ */ new Set();
const getAmbient = () => state;
function useAmbient() {
  return useSyncExternalStore((fn) => {
    subs.add(fn);
    return () => subs.delete(fn);
  }, getAmbient, getAmbient);
}
function capiWeatherOf(a, enabled = getSettings().weather.on) {
  if (!enabled || !a.weather) return null;
  if (a.wx === "storm" || a.wx === "rain" || a.wx === "snow" || a.wx === "fog") return a.wx;
  if (a.temp === "cold") return "cold";
  if (a.weather.day && a.wx === "clear" && (a.weather.feels ?? a.weather.t) >= 22) return "sun";
  if (a.temp === "hot") return "warm";
  if (a.wx === "cloudy") return "cloud";
  return null;
}
function capiScene(ambient, location, visible = true) {
  if (!visible || !location.on) return { effect: null, wind: false };
  const region = location.uf;
  const effect = capiWeatherOf(ambient, true);
  const wind = (ambient.weather?.wind ?? 0) >= 25;
  const sheltered = effect !== "rain" && effect !== "storm";
  const ritual = sheltered ? region === "RS" ? "chimarrao" : region === "PA" && ambient.temp !== "cold" ? "acai" : effect === "sun" || effect === "warm" || region === "MS" && ambient.temp !== "cold" ? "terere" : void 0 : void 0;
  return { region, effect, ritual, wind, rain: ambient.rain };
}
const RITUAL_NAME = { terere: "tereré", chimarrao: "chimarrão", acai: "açaí com farinha" };
const CAPI_WEATHER_LABEL = {
  sun: "ao sol",
  warm: "no calor",
  cloud: "sob nuvens",
  rain: "com guarda-chuva",
  storm: "segurando o guarda-chuva na tempestade",
  cold: "com frio",
  fog: "na neblina",
  snow: "na neve"
};
const DEFAULT_CAPI_GENDER = "masculino";
const slots = Object.keys(CAPI_SLOTS);
function record(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function findCapiItem(id) {
  return typeof id === "string" && Object.hasOwn(CAPI_ITEMS, id) ? CAPI_ITEMS[id] : void 0;
}
function validNumber(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function isDefault(item) {
  return item.id === DEFAULT_CAPI_LOOK.suit;
}
function normalizeWardrobe(value) {
  const saved = record(value);
  const acquired = {};
  for (const [id, price] of Object.entries(record(saved.acquired))) {
    const item = findCapiItem(id);
    if (item && item.group !== "provador" && item.unlock.kind !== "premium" && !isDefault(item) && validNumber(price)) {
      acquired[id] = price;
    }
  }
  const previousLook = record(saved.equipped);
  const equipped = { ...DEFAULT_CAPI_LOOK };
  for (const slot of slots) {
    const item = findCapiItem(previousLook[slot]);
    if (item?.slot === slot && (isDefault(item) || Object.hasOwn(acquired, item.id))) equipped[slot] = item.id;
  }
  const gender = saved.gender === "feminino" ? "feminino" : DEFAULT_CAPI_GENDER;
  return { acquired, equipped, gender, changedAt: validNumber(saved.changedAt) ? saved.changedAt : 0 };
}
const emptyWardrobe = normalizeWardrobe(null);
const WardrobeContext = createContext(emptyWardrobe);
const useCapiWardrobe = () => useContext(WardrobeContext);
const EXPRESSIONS = {
  happy: "contente",
  cheer: "comemorando",
  think: "em concentração",
  sad: "triste",
  sleep: "com sono",
  grumpy: "fazendo bico",
  proud: "com orgulho"
};
const LOOK_POSES = {
  dance: { y: [0, -5, 0, -2, 0], rotate: [0, -8, 7, -3, 0] },
  speech: { y: [0, -3, 0], rotate: [0, -4, 0] },
  adventure: { y: [0, -4, 0], rotate: [0, 6, 0] },
  oratory: { y: [0, -2, 0], rotate: [0, 4, -2, 0] }
};
const REACTION_POSES = {
  first: { y: [0, 2, -10, 1, 0], rotate: [0, 3, -9, 3, 0], scale: [1, 0.96, 1.09, 0.98, 1] },
  correct: { y: [0, 1, -6, 0, 0], rotate: [0, 1, -5, 2, 0], scale: [1, 0.98, 1.055, 1, 1] },
  recovered: { y: [0, 1, -5, -1, 0], rotate: [0, 0, 6, -2, 0], scale: [1, 0.99, 1.045, 1, 1] },
  incorrect: { y: [0, 0, 3, 2, 0], rotate: [0, 0, 7, 4, 0], scale: [1, 1, 0.98, 0.99, 1] }
};
function Mascot({ mood = "happy", size = 96, decorative = false, still = false, reaction, scene = false, preview, avatar, posePreview }) {
  const id = `capivara-${useId().replace(/[^a-z0-9_-]/gi, "")}`;
  const amb = useAmbient();
  const { weather } = useSettings();
  const { equipped, gender } = useCapiWardrobe();
  const look = preview ?? equipped;
  const surroundings = capiScene(amb, weather, scene);
  const { effect, ritual } = surroundings;
  const staticPose = still || avatar || reducedMotion() || isLowPerformance();
  const pose = reaction ? REACTION_POSES[reaction] : mood === "cheer" ? { y: [0, -5, 1, 0], rotate: [0, -5, 2, 0], scale: [1, 1.06, 0.985, 1] } : posePreview ? LOOK_POSES[posePreview] : void 0;
  const name = gender === "feminino" ? "A Capi" : "O Capi";
  return /* @__PURE__ */ jsx(
    motion.svg,
    {
      width: size,
      height: size,
      viewBox: avatar ? "5 -3 110 117" : "-3 -3 126 126",
      role: decorative ? void 0 : "img",
      "aria-hidden": decorative || void 0,
      focusable: "false",
      "aria-label": decorative ? void 0 : [
        name,
        EXPRESSIONS[mood],
        ...Object.values(look).flatMap((item) => item ? [CAPI_ITEMS[item].name.toLowerCase()] : []),
        effect && CAPI_WEATHER_LABEL[effect],
        ritual && "com " + RITUAL_NAME[ritual]
      ].filter(Boolean).join(", "),
      "data-suit": look.suit,
      "data-glasses": look.glasses ?? void 0,
      "data-watch": look.watch ?? void 0,
      "data-gender": gender,
      "data-mood": mood,
      "data-capi-weather": effect ?? void 0,
      "data-ritual": ritual,
      "data-reaction": reaction,
      animate: staticPose || !pose ? { y: 0, rotate: 0, scale: 1 } : pose,
      transition: {
        duration: staticPose || !pose ? 0 : posePreview ? 1.1 : reaction === "incorrect" ? 0.78 : 0.62,
        times: !staticPose && reaction ? [0, 0.16, 0.44, 0.73, 1] : void 0,
        ease: "easeInOut"
      },
      children: /* @__PURE__ */ jsx(
        CapybaraArt,
        {
          id,
          mood,
          period: amb.period,
          look,
          gender,
          scene: surroundings,
          portrait: avatar,
          animated: !staticPose && (scene || !!reaction || !!posePreview),
          idle: !staticPose && scene && !reaction,
          reaction
        }
      )
    }
  );
}
function MascotQuestion({ text }) {
  return /* @__PURE__ */ jsxs("div", { className: "mascot-question", children: [
    /* @__PURE__ */ jsx(Mascot, { mood: "think", size: 38, decorative: true }),
    /* @__PURE__ */ jsx("h2", { children: text })
  ] });
}
const { createPortal, flushSync } = b;
const spring = { type: "spring", stiffness: 420, damping: 38, mass: 0.9 };
const t = () => reducedMotion() ? { duration: 0 } : spring;
function SheetPanel({ onClose, children, label, tall }) {
  const dialog = useRef(null);
  const controls = useDragControls();
  const rm = reducedMotion();
  useLayoutEffect(() => {
    const layer = dialog.current;
    layer?.showModal();
    return () => layer?.close();
  }, []);
  return createPortal(
    /* @__PURE__ */ jsxs("dialog", { ref: dialog, className: "sheet-layer", "aria-label": label, onCancel: (event) => {
      event.preventDefault();
      onClose();
    }, children: [
      /* @__PURE__ */ jsx(motion.div, { className: "scrim", "aria-hidden": "true", initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: rm ? 0 : 0.18 }, onClick: onClose }),
      /* @__PURE__ */ jsxs(
        motion.div,
        {
          className: `sheet glass glass-strong${tall ? " sheet-tall" : ""}`,
          initial: rm ? false : { y: "100%" },
          animate: { y: 0 },
          exit: { y: rm ? 0 : "100%", transition: { duration: rm ? 0 : 0.19, ease: [0.32, 0.72, 0, 1] } },
          transition: t(),
          drag: rm ? false : "y",
          dragControls: controls,
          dragListener: false,
          dragConstraints: { top: 0, bottom: 0 },
          dragElastic: { top: 0, bottom: 0.55 },
          onDragEnd: (_e, info) => {
            if (info.offset.y > 110 || info.offset.y > 20 && info.velocity.y > 600) onClose();
          },
          children: [
            /* @__PURE__ */ jsx("div", { className: "sheet-handle", "aria-hidden": "true", onPointerDown: (event) => {
              if (!rm) controls.start(event);
            } }),
            /* @__PURE__ */ jsx("button", { className: "sheet-close icon-btn", "aria-label": "Fechar", type: "button", onClick: onClose, children: /* @__PURE__ */ jsx(IClose, { size: 19 }) }),
            /* @__PURE__ */ jsx("div", { className: "sheet-body", children })
          ]
        }
      ),
      /* @__PURE__ */ jsx(Toaster, {})
    ] }),
    document.body
  );
}
function Sheet({ open, ...props }) {
  return /* @__PURE__ */ jsx(AnimatePresence, { children: open && /* @__PURE__ */ jsx(SheetPanel, { ...props }, "sheet") });
}
let toastMsg = null;
const tsubs = /* @__PURE__ */ new Set();
function Toaster() {
  const m = useSyncExternalStore((f) => {
    tsubs.add(f);
    return () => tsubs.delete(f);
  }, () => toastMsg);
  return /* @__PURE__ */ jsx("div", { className: "toast-wrap", "aria-live": "polite", children: /* @__PURE__ */ jsx(AnimatePresence, { children: m && /* @__PURE__ */ jsx(motion.div, { className: "toast glass", initial: { y: -30, opacity: 0, scale: 0.95 }, animate: { y: 0, opacity: 1, scale: 1 }, exit: { y: -20, opacity: 0 }, transition: t(), children: m.text }, m.id) }) });
}
function Progress({ value, label = "Progresso" }) {
  const percent = Math.max(0, Math.min(100, value * 100 || 0));
  return /* @__PURE__ */ jsx("div", { className: "progress-track", role: "progressbar", "aria-label": label, "aria-valuenow": Math.round(percent), "aria-valuemin": 0, "aria-valuemax": 100, children: /* @__PURE__ */ jsx("div", { className: "progress-fill", style: { width: `${percent}%` } }) });
}
function optionDiffs(texts) {
  if (texts.length < 2) return null;
  const words = texts.map((t2) => t2.split(" "));
  const min = Math.min(...words.map((w) => w.length));
  let pre = 0;
  while (pre < min && words.every((w) => w[pre] === words[0][pre])) pre++;
  let suf = 0;
  while (suf < min - pre && words.every((w) => w[w.length - 1 - suf] === words[0][words[0].length - 1 - suf])) suf++;
  return pre + suf >= 6 ? [pre, suf] : null;
}
function withDiff(text, diff) {
  if (!diff) return text;
  const w = text.split(" ");
  const mid = w.slice(diff[0], w.length - diff[1]).join(" ");
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    w.slice(0, diff[0]).join(" "),
    " ",
    /* @__PURE__ */ jsx("mark", { className: "opt-diff", children: mid || "—" }),
    " ",
    w.slice(w.length - diff[1]).join(" ")
  ] });
}
function OptionList({ options, answered, chosen, onPick }) {
  const diff = answered ? optionDiffs(options.map((o) => o.text)) : null;
  const render = (text) => withDiff(text, diff);
  return /* @__PURE__ */ jsx("div", { className: "study-options", role: "radiogroup", "aria-label": "Alternativas", children: options.map((o, i) => {
    const cls = answered ? o.correct ? "correct" : chosen === o.id ? "wrong" : "dim" : "";
    return /* @__PURE__ */ jsxs("button", { role: "radio", "aria-checked": chosen === o.id, className: `opt ${cls}`, disabled: answered, onClick: () => onPick(o.id), children: [
      /* @__PURE__ */ jsx("span", { className: "opt-key", children: answered ? o.correct ? /* @__PURE__ */ jsx(ICheck, { size: 15 }) : chosen === o.id ? /* @__PURE__ */ jsx(IX, { size: 15 }) : String.fromCharCode(65 + i) : String.fromCharCode(65 + i) }),
      /* @__PURE__ */ jsx("span", { className: "grow", children: render(o.text) })
    ] }, o.id);
  }) });
}
function Timer({ startedAt, deadline, onTimeout }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(i);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1e3));
  const remaining = deadline === null ? null : Math.ceil((deadline - now) / 1e3);
  const fired = useRef(false);
  useEffect(() => {
    if (remaining !== null && remaining <= 0 && !fired.current) {
      fired.current = true;
      onTimeout?.();
    }
  }, [remaining, onTimeout]);
  const v = remaining !== null ? Math.max(0, remaining) : elapsed;
  const mm = String(Math.floor(v / 60)).padStart(2, "0"), ss = String(v % 60).padStart(2, "0");
  return /* @__PURE__ */ jsxs("span", { className: `timer glass${remaining !== null && remaining <= 60 ? " low" : ""}`, role: "timer", "aria-label": remaining !== null ? `Tempo restante ${mm}:${ss}` : `Tempo decorrido ${mm}:${ss}`, children: [
    remaining !== null ? "⏳" : "⏱",
    " ",
    mm,
    ":",
    ss
  ] });
}
function TucaReact({ correct, reaction, combo, method, review, confidence }) {
  const mood = reaction === "recovered" ? "proud" : correct ? "cheer" : "sad";
  const say = confidence?.value === "chutei" ? "Vou trazer esta questão mais cedo na revisão." : [method, correct && (review || reaction === "recovered") ? "Acertou na revisão" : null].filter(Boolean).join(" · ");
  return /* @__PURE__ */ jsxs("div", { className: `tuca-react verdict ${correct ? "ok" : "bad"}`, role: "status", children: [
    /* @__PURE__ */ jsx(Mascot, { mood, size: 58, reaction: reaction ?? (correct ? "correct" : "incorrect") }),
    /* @__PURE__ */ jsx(Stamp, { ok: correct }),
    /* @__PURE__ */ jsxs("div", { className: "grow", children: [
      /* @__PURE__ */ jsxs("div", { className: "row", style: { gap: 6 }, children: [
        correct ? /* @__PURE__ */ jsx(ICheck, { size: 18 }) : /* @__PURE__ */ jsx(IX, { size: 18 }),
        /* @__PURE__ */ jsx("strong", { children: correct ? "Correto" : "Não foi dessa vez" }),
        combo >= 3 && /* @__PURE__ */ jsxs("span", { className: "combo", children: [
          /* @__PURE__ */ jsx(IFlame, { size: 13 }),
          " ",
          combo
        ] })
      ] }),
      say && /* @__PURE__ */ jsx("div", { className: "say", style: { color: "var(--text)" }, children: say }),
      confidence && /* @__PURE__ */ jsxs("div", { className: "row", style: { gap: 6, marginTop: 6 }, role: "group", "aria-label": "Você tinha certeza?", children: [
        /* @__PURE__ */ jsx("span", { className: "xsmall muted", children: "Tinha certeza?" }),
        /* @__PURE__ */ jsx("button", { className: "conf", disabled: confidence.value !== null, "aria-pressed": confidence.value === "sabia", onClick: () => confidence.onPick("sabia"), children: "Sabia" }),
        /* @__PURE__ */ jsx("button", { className: "conf", disabled: confidence.value !== null, "aria-pressed": confidence.value === "chutei", onClick: () => confidence.onPick("chutei"), children: "Chutei" })
      ] })
    ] })
  ] });
}
function Stamp({ ok }) {
  const rm = reducedMotion() || isLowPerformance();
  return /* @__PURE__ */ jsxs("div", { className: `stamp ${ok ? "ok" : "bad"}`, "aria-hidden": "true", children: [
    /* @__PURE__ */ jsx(
      motion.span,
      {
        className: "stamp-ink",
        initial: rm ? false : { scale: 1.4, opacity: 0, rotate: -7 },
        animate: { scale: 1, opacity: 1, rotate: -12 },
        transition: rm ? { duration: 0 } : { type: "spring", stiffness: 490, damping: 28 },
        children: ok ? "DEFERIDO" : "INDEFERIDO"
      }
    ),
    ok && !rm && Array.from({ length: 6 }, (_, i) => {
      const a = i / 6 * Math.PI * 2;
      return /* @__PURE__ */ jsx(
        motion.i,
        {
          className: "spark",
          initial: { x: 0, y: 0, opacity: 0, scale: 0.6 },
          animate: { x: Math.cos(a) * 40, y: Math.sin(a) * 25, opacity: [0, 1, 0], scale: 0.35 },
          transition: { duration: 0.52, delay: 0.1, ease: "easeOut" }
        },
        i
      );
    })
  ] });
}
function TjmsRestart({ title, onRestart, onOpen, compact = false }) {
  const [open, setOpen] = useState(false);
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsxs("button", { className: compact ? "icon-btn glass" : "btn btn-quiet", type: "button", "aria-label": "Recomeçar questões", title: "Recomeçar questões", onClick: () => {
      onOpen?.();
      setOpen(true);
    }, children: [
      /* @__PURE__ */ jsx(IHistory, { size: 19 }),
      !compact && "Recomeçar questões"
    ] }),
    /* @__PURE__ */ jsx(Sheet, { open, label: "Recomeçar questões", onClose: () => setOpen(false), children: /* @__PURE__ */ jsxs("div", { className: "stack tj-reader-sheet", children: [
      /* @__PURE__ */ jsx("h2", { className: "title-m", children: "Recomeçar do zero?" }),
      /* @__PURE__ */ jsx("strong", { children: title }),
      /* @__PURE__ */ jsx("p", { children: "As respostas, o resultado e a lista de erros desta aula serão apagados. Você volta à questão 1." }),
      /* @__PURE__ */ jsx("button", { className: "btn btn-primary", onClick: () => {
        setOpen(false);
        onRestart();
      }, children: "Zerar e ir à questão 1" }),
      /* @__PURE__ */ jsx("button", { className: "btn btn-quiet", onClick: () => setOpen(false), children: "Cancelar" })
    ] }) })
  ] });
}
function TjmsComment({ q, source, loading, onRead }) {
  const text = source?.text || q.comment?.trim();
  return /* @__PURE__ */ jsxs("section", { className: "tj-commentary", children: [
    /* @__PURE__ */ jsxs("header", { children: [
      /* @__PURE__ */ jsx(IBook, { size: 18 }),
      /* @__PURE__ */ jsx("h3", { children: "Correção comentada" })
    ] }),
    text ? /* @__PURE__ */ jsx("p", { children: text }) : /* @__PURE__ */ jsx("p", { className: "small muted", role: "status", children: loading ? "Localizando o comentário no PDF…" : "Sem comentário identificado para esta questão." }),
    /* @__PURE__ */ jsxs("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => onRead(source?.page || 1), children: [
      /* @__PURE__ */ jsx(IBook, { size: 15 }),
      source ? "Consultar página " + source.page : "Consultar PDF da aula",
      /* @__PURE__ */ jsx(IChevR, { size: 14 })
    ] })
  ] });
}
function splitExamStem(text) {
  const prefix = text.trimStart().match(/^\(([^()]{2,500})\)\s*([\s\S]+)$/);
  if (!prefix || !prefix[1].includes("/") || !/(?:\b(?:19|20)\d{2}\b|\bQ\d{3,}|CESPE|CEBRASPE|FCC|FGV|VUNESP|BANCA)/i.test(prefix[1])) return { stem: text, board: "", detail: "", year: "", code: "" };
  const fields = prefix[1].split("/").map((part) => part.trim()).filter(Boolean);
  const code = /^Q\d+$/i.test(fields[0]) ? fields.shift() : "";
  const year = /^(?:19|20)\d{2}$/.test(fields.at(-1) || "") ? fields.pop() : "";
  let board = fields.shift() || "";
  if (/^CESPE$/i.test(board) && /^CEBRASPE$/i.test(fields[0])) board += " / " + fields.shift();
  return { stem: prefix[2], board, detail: fields.join(" · "), year, code };
}
function TjmsQuestion({ q, startedAt, map, onJump, onRestart, source, loading, onRead, selected, index, total, title, review, onAnswer, onNext, onPause }) {
  const dialog = useRef(null), body = useRef(null), verdict = useRef(null);
  const [showMap, setShowMap] = useState(false);
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [index]);
  useEffect(() => {
    if (selected !== void 0) verdict.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "instant" : "smooth" });
  }, [index, selected, reduce]);
  const { stem, board, detail, year, code } = splitExamStem(q.stem), answered = selected !== void 0;
  const [paused, setPaused] = useState(false), [seconds, setSeconds] = useState(3);
  const advance = useRef(onNext);
  useLayoutEffect(() => {
    advance.current = onNext;
  }, [onNext]);
  useEffect(() => {
    if (selected !== q.answer || paused) return;
    let left = 3;
    setSeconds(left);
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setSeconds(--left);
      if (left === 0) {
        clearInterval(timer);
        advance.current();
      }
    }, 1e3);
    return () => clearInterval(timer);
  }, [selected, q.answer, paused]);
  const binary = q.choices.length === 2 && q.choices.every((c) => /^(certo|errado)\.?$/i.test(c.trim()));
  return /* @__PURE__ */ jsxs("dialog", { className: "tj-session study-ambient", ref: dialog, "aria-label": "Questões do concurso", onCancel: (e) => {
    e.preventDefault();
    onPause();
  }, children: [
    /* @__PURE__ */ jsxs("div", { className: "ex-wrap study-layout", children: [
      /* @__PURE__ */ jsxs("header", { className: "question-head", children: [
        /* @__PURE__ */ jsxs("div", { className: "row question-toolbar", children: [
          /* @__PURE__ */ jsx("button", { className: "icon-btn glass", onClick: onPause, "aria-label": "Pausar e voltar à leitura", children: /* @__PURE__ */ jsx(IClose, {}) }),
          /* @__PURE__ */ jsxs("div", { className: "question-progress", children: [
            /* @__PURE__ */ jsxs("span", { className: "small muted", children: [
              "Questão ",
              index + 1,
              " de ",
              total
            ] }),
            /* @__PURE__ */ jsx(Progress, { value: (index + 1) / total })
          ] }),
          /* @__PURE__ */ jsx(Timer, { startedAt, deadline: null }),
          /* @__PURE__ */ jsx(TjmsRestart, { title, compact: true, onRestart, onOpen: () => setPaused(true) }),
          /* @__PURE__ */ jsxs("button", { className: "btn btn-sm glass tj-map-trigger", "aria-label": "Mapa das questões", onClick: () => {
            setPaused(true);
            setShowMap(true);
          }, children: [
            /* @__PURE__ */ jsx(IMap, { size: 16 }),
            " Mapa"
          ] })
        ] }),
        /* @__PURE__ */ jsx("p", { className: "question-module", children: title })
      ] }),
      /* @__PURE__ */ jsx("div", { className: "question-body", ref: body, children: /* @__PURE__ */ jsxs(motion.div, { className: "stack question-content", initial: reduce ? false : { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, children: [
        /* @__PURE__ */ jsx(MascotQuestion, { text: binary ? "Julgue o item a seguir." : "Responda à questão." }),
        /* @__PURE__ */ jsxs("article", { className: "law-art tj-item", children: [
          board && /* @__PURE__ */ jsxs("header", { children: [
            /* @__PURE__ */ jsx("strong", { className: "badge badge-gold", children: board }),
            year && /* @__PURE__ */ jsx("span", { className: "badge badge-muted", children: year }),
            code && /* @__PURE__ */ jsx("small", { children: code }),
            detail && /* @__PURE__ */ jsx("p", { children: detail })
          ] }),
          /* @__PURE__ */ jsx("p", { className: "law", children: stem }),
          q.page && /* @__PURE__ */ jsxs("button", { className: "btn btn-quiet btn-sm", onClick: () => onRead(q.page), children: [
            "Ver questão no PDF · pág. ",
            q.page
          ] })
        ] }),
        /* @__PURE__ */ jsx(OptionList, { answered, chosen: selected?.toString(), options: q.choices.map((text, i) => ({ id: String(i), text, correct: i === q.answer })), onPick: (id) => {
          if (!answered) {
            onAnswer(Number(id));
            haptic(Number(id) === q.answer ? "ok" : "soft");
          }
        } }),
        answered && /* @__PURE__ */ jsxs("div", { ref: verdict, className: "stack answer-feedback", children: [
          /* @__PURE__ */ jsx(TucaReact, { correct: selected === q.answer, combo: 0, review }),
          /* @__PURE__ */ jsxs("div", { className: "trap-card small", children: [
            /* @__PURE__ */ jsxs("p", { children: [
              /* @__PURE__ */ jsx("strong", { children: "Gabarito" }),
              " · ",
              q.choices[q.answer]
            ] }),
            selected !== q.answer && /* @__PURE__ */ jsxs("p", { children: [
              /* @__PURE__ */ jsx("strong", { children: "Sua resposta" }),
              " · ",
              q.choices[selected]
            ] })
          ] }),
          /* @__PURE__ */ jsx(TjmsComment, { q, source, loading, onRead })
        ] })
      ] }, q.n) }),
      /* @__PURE__ */ jsxs("footer", { className: "answer-dock", children: [
        selected === q.answer && /* @__PURE__ */ jsxs("div", { className: "auto-countdown", children: [
          /* @__PURE__ */ jsxs("span", { className: "row", role: "timer", children: [
            /* @__PURE__ */ jsx("span", { className: "auto-clock", "data-seconds": seconds, "aria-hidden": "true", children: paused ? "Ⅱ" : seconds }),
            paused ? "Avanço pausado" : "Próxima em " + seconds + " s"
          ] }),
          /* @__PURE__ */ jsx("button", { className: "btn btn-quiet btn-sm", onClick: () => setPaused(!paused), children: paused ? "Retomar avanço" : "Pausar avanço" })
        ] }),
        /* @__PURE__ */ jsx("button", { className: "btn btn-primary btn-block", disabled: !answered, onClick: onNext, children: map.every((cell) => cell.state !== "pending") ? "Ver resumo" : "Próxima questão" }),
        /* @__PURE__ */ jsx("button", { className: "exit-link", onClick: onPause, children: "Pausar e voltar à leitura" })
      ] })
    ] }),
    /* @__PURE__ */ jsx(Sheet, { open: showMap, onClose: () => setShowMap(false), label: "Mapa das questões", children: /* @__PURE__ */ jsx(QuestionGrid, { map, title, index, onJump: (i) => {
      setShowMap(false);
      onJump(i);
    } }) })
  ] });
}
function QuestionGrid({ map, title, index, onJump }) {
  return /* @__PURE__ */ jsxs("div", { className: "stack tj-question-map", children: [
    /* @__PURE__ */ jsx("h2", { className: "title-m", children: "Mapa das questões" }),
    /* @__PURE__ */ jsxs("p", { className: "small muted", children: [
      title,
      " · ",
      map.filter((cell) => cell.state !== "pending").length,
      " de ",
      map.length,
      " respondidas"
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "tj-map-key", children: [
      /* @__PURE__ */ jsx("span", { children: "Pendente" }),
      /* @__PURE__ */ jsxs("span", { children: [
        /* @__PURE__ */ jsx(ICheck, { size: 14 }),
        " Certa"
      ] }),
      /* @__PURE__ */ jsxs("span", { children: [
        /* @__PURE__ */ jsx(IX, { size: 14 }),
        " Errada"
      ] })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "tj-number-grid", children: map.map((cell, i) => /* @__PURE__ */ jsxs("button", { type: "button", "data-state": cell.state, "aria-current": index === i ? "step" : void 0, "aria-label": "Questão " + cell.n + ", " + { pending: "pendente", correct: "certa", wrong: "errada" }[cell.state], onClick: () => onJump(i), children: [
      cell.n,
      cell.state === "correct" ? /* @__PURE__ */ jsx(ICheck, { size: 11 }) : cell.state === "wrong" ? /* @__PURE__ */ jsx(IX, { size: 11 }) : null
    ] }, cell.n)) })
  ] });
}
const TjmsPdf$1 = lazy(() => __vitePreload(() => Promise.resolve().then(() => TjmsPdf), true ? void 0 : void 0, import.meta.url));
const key = (id, exam) => "lex." + exam + (id === "prefs" ? "." : ".v2.") + (localStorage.getItem("lex.active-profile") || "principal") + "." + id;
function read(id, exam) {
  return JSON.parse(localStorage.getItem(key(id, exam)) || '{"miss":[],"marks":{}}');
}
function status(p, goal) {
  if (p.score !== void 0) return p.score >= goal ? "Meta atingida" : "Abaixo da meta";
  return p.started ? "Em andamento" : "Não iniciada";
}
function accuracy(p, content) {
  const answers = { ...p.marks, ...p.run?.answers };
  const marked = content.questions.filter((q) => Object.hasOwn(answers, q.n));
  return marked.length ? 100 * marked.filter((q) => answers[q.n] === q.answer).length / marked.length : void 0;
}
function TjmsContent({ exam }) {
  const contentDB = databases[exam];
  const [catalog, setCatalog] = useState();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [lesson, setLesson] = useState();
  const [p, setP] = useState({ miss: [], marks: {} });
  const [view, setView] = useState("map");
  const [prefs, setPrefs] = useState(() => JSON.parse(localStorage.getItem(key("prefs", exam)) || '{"target":80,"size":19,"font":"Georgia"}'));
  const [subject, setSubject] = useState("");
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState(false);
  const [editGoal, setEditGoal] = useState(false);
  const [draft, setDraft] = useState(prefs.target);
  const fileInput = useRef(null);
  const area = useRef(null);
  const [corrections, setCorrections] = useState({});
  const [mapLesson, setMapLesson] = useState();
  const [mapIndex, setMapIndex] = useState(-1);
  const [, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    async function migrate() {
      for (const m of catalog || []) {
        const old = read(m.id, exam);
        if (old.accuracy !== void 0 || !Object.keys(old.run?.answers || {}).length) continue;
        const content2 = await getLesson(m.id, exam);
        if (!active) return;
        const latest = read(m.id, exam);
        localStorage.setItem(key(m.id, exam), JSON.stringify({ ...latest, accuracy: accuracy(latest, content2) }));
        refresh((v) => v + 1);
      }
    }
    void migrate().catch(() => {
    });
    return () => {
      active = false;
    };
  }, [catalog, exam]);
  async function showLessonMap(meta2) {
    setBusy(true);
    try {
      setMapIndex(-1);
      setMapLesson({ meta: meta2, content: await getLesson(meta2.id, exam) });
    } catch {
      setMessage("Não foi possível abrir o mapa desta aula.");
    } finally {
      setBusy(false);
    }
  }
  const [finding, setFinding] = useState(false);
  const [returnTo, setReturnTo] = useState();
  const [pdf, setPdf] = useState("");
  useEffect(() => {
    const sub = l(() => contentDB.catalog.toArray()).subscribe({ next: setCatalog, error: () => setMessage("Não foi possível abrir o armazenamento deste navegador.") });
    return () => sub.unsubscribe();
  }, [contentDB]);
  useEffect(() => {
    if (!lesson) return;
    let active = true, url = "";
    contentDB.pdf.get(lesson.meta.id).then((blob) => {
      if (active && blob) {
        url = URL.createObjectURL(blob.slice(0, blob.size, "application/pdf"));
        setPdf(url);
      }
    }).catch(() => setMessage("O PDF original está indisponível."));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [lesson, contentDB]);
  useEffect(() => {
    area.current?.scrollTo(0, 0);
  }, [view, lesson]);
  const questionIndex = p.run?.index;
  useEffect(() => {
    if (view === "quiz") area.current?.scrollIntoView({ block: "start" });
  }, [view, questionIndex]);
  useEffect(() => {
    if (!pdf || !lesson?.content.questions.length) return;
    const ctrl = new AbortController();
    setFinding(true);
    __vitePreload(() => Promise.resolve().then(() => tjmsCorrections), true ? void 0 : void 0, import.meta.url).then((module) => ctrl.signal.aborted ? {} : module.indexCorrections(pdf, lesson.content.questions, ctrl.signal)).then((result) => {
      if (!ctrl.signal.aborted) setCorrections(result);
    }).catch(() => {
    }).finally(() => {
      if (!ctrl.signal.aborted) setFinding(false);
    });
    return () => ctrl.abort();
  }, [pdf, lesson]);
  function pauseClock() {
    if (p.run?.startedAt) store({ ...p, run: { ...p.run, elapsedMs: (p.run.elapsedMs || 0) + Math.max(0, Date.now() - p.run.startedAt), startedAt: void 0 } });
  }
  function readSource(page) {
    if (!lesson) return;
    localStorage.setItem(profileStorageKey("tjms.pdf.v2.page." + lesson.meta.id), String(page));
    pauseClock();
    setReturnTo(view === "summary" ? "summary" : "quiz");
    setView("read");
  }
  function settings(next) {
    setPrefs(next);
    localStorage.setItem(key("prefs", exam), JSON.stringify(next));
  }
  function store(next, id = lesson.meta.id) {
    if (lesson?.meta.id === id) next = { ...next, accuracy: accuracy(next, lesson.content) };
    localStorage.setItem(key(id, exam), JSON.stringify(next));
    setP(next);
  }
  async function install(file) {
    if (!file) return;
    setBusy(true);
    setMessage("Instalando as aulas neste aparelho…");
    try {
      await installContent(file, exam);
      setMessage("Pacote instalado.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Falha ao instalar o pacote.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function open(meta2) {
    setBusy(true);
    try {
      const content2 = await getLesson(meta2.id, exam);
      setPdf("");
      setResultFilter(false);
      setCorrections({});
      setReturnTo(void 0);
      setLesson({ meta: meta2, content: content2 });
      store({ ...read(meta2.id, exam), started: true }, meta2.id);
      setView("read");
      setMessage("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Falha ao abrir a aula.");
    } finally {
      setBusy(false);
    }
  }
  function start(review) {
    const current = read(lesson.meta.id, exam);
    const run2 = current.run?.review === review ? current.run : { ids: review ? [...current.miss] : lesson.content.questions.map((q2) => q2.n), index: 0, answers: {}, review };
    store({ ...current, run: { ...run2, startedAt: Date.now() } });
    setView("quiz");
  }
  function restart() {
    if (!lesson?.content.questions.length) return;
    store({ started: true, marks: {}, miss: [], run: { startedAt: Date.now(), ids: lesson.content.questions.map((q2) => q2.n), index: 0, answers: {}, review: false } });
    setReturnTo(void 0);
    setView("quiz");
  }
  function advance() {
    if (!lesson || !p.run) return;
    const run2 = p.run;
    const pendingIndex = run2.ids.findIndex((n) => !Object.hasOwn(run2.answers, n));
    if (pendingIndex !== -1) {
      const next = run2.ids.findIndex((n, i) => i > run2.index && !Object.hasOwn(run2.answers, n));
      store({ ...p, run: { ...run2, index: next === -1 ? pendingIndex : next } });
      return;
    }
    const marks = { ...p.marks, ...run2.answers }, missed = new Set(p.miss);
    let correct = 0;
    for (const q2 of lesson.content.questions.filter((q3) => Object.hasOwn(run2.answers, q3.n))) {
      if (run2.answers[q2.n] === q2.answer) {
        correct++;
        missed.delete(q2.n);
      } else missed.add(q2.n);
    }
    const score = 100 * lesson.content.questions.filter((q2) => marks[q2.n] === q2.answer).length / lesson.content.questions.length;
    setResultFilter(false);
    store({ ...p, marks, miss: [...missed], score, run: void 0, last: { ids: run2.ids, correct, review: run2.review } });
    setView("summary");
  }
  const importButton = /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx("input", { hidden: true, ref: fileInput, type: "file", accept: ".zip", onChange: (e) => void install(e.target.files?.[0]) }),
    /* @__PURE__ */ jsxs("button", { className: "btn", disabled: busy, onClick: () => fileInput.current?.click(), children: [
      /* @__PURE__ */ jsx(IUpload, { size: 16 }),
      " ",
      busy ? "Aguarde…" : "Instalar pacote ZIP"
    ] })
  ] });
  const notice = message && /* @__PURE__ */ jsx("p", { role: "status", children: message });
  if (!catalog?.length) return /* @__PURE__ */ jsxs("section", { className: "contest-panel tjms-content tj-lock", children: [
    /* @__PURE__ */ jsx("span", { className: "subject-symbol", children: /* @__PURE__ */ jsx(IBook, { size: 30 }) }),
    /* @__PURE__ */ jsx("h2", { className: "title-m", children: "Trilha de Conteúdo" }),
    /* @__PURE__ */ jsx("p", { children: catalog ? "Instale o ZIP do " + exam.toUpperCase() + " para desbloquear as aulas e as questões neste aparelho." : "Consultando aulas instaladas…" }),
    catalog && importButton,
    notice
  ] });
  const subjects2 = [...new Set(catalog.map((m) => m.subject))].sort((a, b2) => a.localeCompare(b2, "pt-BR"));
  if (view === "map" || !lesson) {
    const norm = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const lessons = catalog.filter((m) => (!subject || m.subject === subject) && norm(m.title + " " + m.subject).includes(norm(query.trim()))).sort((a, b2) => a.title.localeCompare(b2.title, "pt-BR", { numeric: true }));
    return /* @__PURE__ */ jsxs("section", { className: "tjms-content tj-library stack", children: [
      subject && /* @__PURE__ */ jsxs("button", { className: "tj-back", onClick: () => {
        setSubject("");
        setQuery("");
      }, children: [
        /* @__PURE__ */ jsx(IChevL, { size: 16 }),
        " Todas as matérias"
      ] }),
      /* @__PURE__ */ jsxs("header", { className: "tj-library-head", children: [
        /* @__PURE__ */ jsxs("div", { className: "tj-heading-group", children: [
          /* @__PURE__ */ jsx(TjmsHeadingIcon, { title: subject }),
          /* @__PURE__ */ jsxs("div", { children: [
            /* @__PURE__ */ jsx("p", { className: "caps", children: subject ? "Matéria" : "Trilha de conteúdo" }),
            /* @__PURE__ */ jsx("h2", { className: "title-l", children: subject || "Minhas aulas" }),
            /* @__PURE__ */ jsx("p", { className: "small muted", children: subject ? catalog.filter((m) => m.subject === subject).length + " aulas" : subjects2.length + " matérias · " + catalog.length + " aulas" })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("button", { className: "tj-goal-trigger", onClick: () => {
          setDraft(prefs.target);
          setEditGoal(true);
        }, "aria-label": "Ajustar meta de acertos, atual " + prefs.target + "%", children: [
          /* @__PURE__ */ jsx(ITarget, { size: 18 }),
          /* @__PURE__ */ jsxs("span", { children: [
            "Meta ",
            /* @__PURE__ */ jsxs("strong", { children: [
              prefs.target,
              "%"
            ] })
          ] }),
          /* @__PURE__ */ jsx(IChevR, { size: 14 })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("label", { className: "tj-search", children: [
        /* @__PURE__ */ jsx(ISearch, { size: 18 }),
        /* @__PURE__ */ jsx("input", { type: "search", "aria-label": "Buscar aulas", placeholder: subject ? "Buscar nesta matéria" : "Buscar aula ou matéria", value: query, onChange: (e) => setQuery(e.target.value) })
      ] }),
      subject || query.trim() ? /* @__PURE__ */ jsxs("div", { className: "tj-lesson-grid", children: [
        lessons.map((m) => {
          const progress = read(m.id, exam), label = status(progress, prefs.target);
          const rate = progress.accuracy ?? progress.score;
          return /* @__PURE__ */ jsxs("article", { className: "tj-lesson-tile", "data-status": label, children: [
            /* @__PURE__ */ jsxs("button", { className: "tj-open-lesson", disabled: busy, onClick: () => void open(m), children: [
              /* @__PURE__ */ jsxs("span", { className: "tj-tile-meta", children: [
                /* @__PURE__ */ jsx(IBook, { size: 17 }),
                m.number ? m.number + " questões" : "Leitura"
              ] }),
              /* @__PURE__ */ jsx("strong", { children: m.title }),
              !subject && /* @__PURE__ */ jsx("small", { children: m.subject }),
              /* @__PURE__ */ jsxs("span", { className: "tj-tile-foot", children: [
                /* @__PURE__ */ jsxs("span", { children: [
                  /* @__PURE__ */ jsx("i", {}),
                  label
                ] }),
                /* @__PURE__ */ jsx(IChevR, { size: 17 })
              ] }),
              progress.miss.length > 0 && /* @__PURE__ */ jsxs("small", { children: [
                progress.miss.length,
                " para revisar"
              ] })
            ] }),
            m.number > 0 && /* @__PURE__ */ jsxs("div", { className: "tj-tile-score", children: [
              /* @__PURE__ */ jsx("span", { "data-tone": rate === void 0 ? "empty" : rate >= prefs.target ? "met" : rate >= prefs.target * 0.8 ? "near" : "low", children: rate === void 0 ? "Sem respostas" : rate.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "% de acertos" }),
              /* @__PURE__ */ jsxs("button", { "aria-label": "Mapa das questões de " + m.title, disabled: busy, onClick: () => void showLessonMap(m), children: [
                /* @__PURE__ */ jsx(IMap, { size: 15 }),
                " Mapa das questões"
              ] })
            ] })
          ] }, m.id);
        }),
        !lessons.length && /* @__PURE__ */ jsx("p", { role: "status", children: "Nenhuma aula encontrada." })
      ] }) : /* @__PURE__ */ jsx("div", { className: "subjects-grid", children: subjects2.map((name) => {
        const items = catalog.filter((m) => m.subject === name);
        return /* @__PURE__ */ jsx(TjmsSubject, { title: name, total: items.length, complete: items.filter((m) => (read(m.id, exam).score ?? -1) >= prefs.target).length, onOpen: () => setSubject(name) }, name);
      }) }),
      /* @__PURE__ */ jsx("div", { className: "tj-install", children: importButton }),
      notice,
      mapLesson && /* @__PURE__ */ jsx(CatalogMap, { exam, lesson: mapLesson, index: mapIndex, onSelect: setMapIndex, onClose: () => setMapLesson(void 0), onTrain: (index) => {
        const { meta: meta2, content: content2 } = mapLesson, current = read(meta2.id, exam), n = content2.questions[index].n;
        const run2 = current.run ?? { ids: content2.questions.map((q2) => q2.n), answers: {}, index: 0, review: false };
        setPdf("");
        setCorrections({});
        setReturnTo(void 0);
        setLesson({ meta: meta2, content: content2 });
        setMapLesson(void 0);
        store({ ...current, started: true, run: { ...run2, index: run2.ids.indexOf(n), startedAt: Date.now() } }, meta2.id);
        setView("quiz");
      } }),
      /* @__PURE__ */ jsx(Sheet, { open: editGoal, onClose: () => setEditGoal(false), label: "Meta de acertos", children: /* @__PURE__ */ jsxs("div", { className: "stack tj-goal-sheet", children: [
        /* @__PURE__ */ jsx(ITarget, { size: 28 }),
        /* @__PURE__ */ jsx("h2", { className: "title-m", children: "Meta de acertos" }),
        /* @__PURE__ */ jsx("p", { className: "small muted", children: "Percentual necessário para marcar uma aula em verde." }),
        /* @__PURE__ */ jsxs("output", { htmlFor: "tj-target", children: [
          draft,
          /* @__PURE__ */ jsx("small", { children: "%" })
        ] }),
        /* @__PURE__ */ jsx("input", { id: "tj-target", type: "range", min: "1", max: "100", value: draft, "aria-label": "Percentual de acertos", "aria-valuetext": draft + "%", onChange: (e) => setDraft(Number(e.target.value)) }),
        /* @__PURE__ */ jsx("div", { className: "tj-presets", children: [60, 70, 80, 90, 100].map((value) => /* @__PURE__ */ jsxs("button", { className: "chip", "aria-pressed": draft === value, onClick: () => setDraft(value), children: [
          value,
          "%"
        ] }, value)) }),
        /* @__PURE__ */ jsxs("button", { className: "btn btn-primary btn-block", onClick: () => {
          settings({ ...prefs, target: draft });
          setEditGoal(false);
        }, children: [
          /* @__PURE__ */ jsx(ICheck, { size: 16 }),
          " Salvar meta"
        ] })
      ] }) })
    ] });
  }
  const { meta, content } = lesson;
  const controls = /* @__PURE__ */ jsxs("div", { className: "row", children: [
    content.questions.length > 0 && /* @__PURE__ */ jsxs("button", { className: "btn btn-primary", onClick: () => {
      setReturnTo(void 0);
      start(false);
    }, children: [
      /* @__PURE__ */ jsx(IClipboard, { size: 18 }),
      p.run && !p.run.review ? "Continuar questões" : "Resolver questões"
    ] }),
    p.miss.length > 0 && /* @__PURE__ */ jsxs("button", { className: "btn", onClick: () => start(true), children: [
      "Revisar erros (",
      p.miss.length,
      ")"
    ] }),
    view === "read" && p.last && /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => setView("summary"), children: "Ver resultado" })
  ] });
  const byNumber = new Map(content.questions.map((item) => [item.n, item]));
  const run = p.run, q = run && byNumber.get(run.ids[run.index]);
  if (view === "quiz" && run && q) return /* @__PURE__ */ jsx(TjmsQuestion, { startedAt: (run.startedAt ?? Date.now()) - (run.elapsedMs || 0), q, selected: run.answers[q.n], index: run.index, total: run.ids.length, map: run.ids.map((n) => ({ n, state: run.answers[n] === void 0 ? "pending" : run.answers[n] === byNumber.get(n)?.answer ? "correct" : "wrong" })), onJump: (index) => store({ ...p, run: { ...run, index } }), title: meta.title, review: run.review, source: corrections[q.n], loading: finding, onRead: readSource, onNext: advance, onRestart: restart, onPause: () => {
    pauseClock();
    setView("read");
  }, onAnswer: (answer) => store({ ...p, run: { ...run, answers: { ...run.answers, [q.n]: answer } } }) }, q.n);
  return /* @__PURE__ */ jsxs("section", { className: "contest-panel tjms-content", children: [
    /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => {
      setView("map");
      setLesson(void 0);
    }, children: "Mapa da trilha" }),
    /* @__PURE__ */ jsx("h2", { className: "title-m", children: meta.title }),
    notice,
    /* @__PURE__ */ jsxs("div", { className: view === "read" ? "pdf-area" : "study-area", ref: area, children: [
      view === "read" && pdf && /* @__PURE__ */ jsx(Suspense, { fallback: /* @__PURE__ */ jsx("p", { children: "Abrindo a aula…" }), children: /* @__PURE__ */ jsx(
        TjmsPdf$1,
        {
          url: pdf,
          id: meta.id,
          title: meta.title,
          subject: meta.subject,
          count: content.questions.length,
          restart: (p.run || p.last) && /* @__PURE__ */ jsx(TjmsRestart, { title: meta.title, onRestart: restart, compact: true }),
          actionLabel: returnTo === "quiz" ? "Voltar à correção" : returnTo === "summary" ? "Ver resultado" : p.run ? "Continuar questões" : "Questões",
          onAction: () => {
            if (returnTo) {
              if (returnTo === "quiz" && p.run) store({ ...p, run: { ...p.run, startedAt: Date.now() } });
              setView(returnTo);
              setReturnTo(void 0);
            } else start(p.run?.review ?? false);
          },
          onClose: () => {
            setView("map");
            setLesson(void 0);
          },
          more: /* @__PURE__ */ jsxs("div", { className: "tj-reader-extras", children: [
            p.miss.length > 0 && /* @__PURE__ */ jsxs("button", { className: "btn", onClick: () => start(true), children: [
              "Revisar erros (",
              p.miss.length,
              ")"
            ] }),
            p.last && /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => setView("summary"), children: "Resultado da aula" })
          ] })
        },
        meta.id
      ) }),
      view === "summary" && p.last && /* @__PURE__ */ jsxs(Fragment, { children: [
        /* @__PURE__ */ jsxs("div", { className: "tj-result", children: [
          /* @__PURE__ */ jsx(Mascot, { mood: p.score >= prefs.target ? "cheer" : "think", size: 78, decorative: true }),
          /* @__PURE__ */ jsxs("h3", { className: "title-m", children: [
            "Resultado da ",
            p.last.review ? "revisão" : "aula"
          ] }),
          /* @__PURE__ */ jsx("div", { className: "tj-result-grid", children: [[Math.round(100 * p.last.correct / p.last.ids.length) + "%", "na rodada"], [p.last.correct, "acertos"], [p.last.ids.length - p.last.correct, "erros"]].map(([value, label]) => /* @__PURE__ */ jsxs("div", { className: "card", children: [
            /* @__PURE__ */ jsx("strong", { className: "title-l", children: value }),
            /* @__PURE__ */ jsx("small", { children: label })
          ] }, label)) }),
          /* @__PURE__ */ jsxs("p", { children: [
            status(p, prefs.target),
            " · Aproveitamento da aula ",
            Math.round(p.score),
            "% · Meta ",
            prefs.target,
            "%"
          ] })
        ] }),
        controls,
        /* @__PURE__ */ jsx(TjmsRestart, { title: meta.title, onRestart: restart }),
        /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => setView("read"), children: "Voltar à leitura" }),
        /* @__PURE__ */ jsxs("div", { className: "tj-result-filter", children: [
          /* @__PURE__ */ jsx("h3", { children: "Gabarito comentado" }),
          /* @__PURE__ */ jsx("button", { className: "chip", "aria-pressed": resultFilter, onClick: () => setResultFilter(!resultFilter), children: "Só erros" })
        ] }),
        resultFilter && p.last.correct === p.last.ids.length && /* @__PURE__ */ jsx("p", { children: "Nenhum erro nesta rodada." }),
        content.questions.filter((item) => p.last.ids.includes(item.n) && (!resultFilter || p.marks[item.n] !== item.answer)).map((item) => /* @__PURE__ */ jsxs("details", { children: [
          /* @__PURE__ */ jsxs("summary", { children: [
            "Questão ",
            item.n,
            " · ",
            p.marks[item.n] === item.answer ? "Acerto" : "Erro"
          ] }),
          /* @__PURE__ */ jsx("p", { className: "small muted", children: [splitExamStem(item.stem).board, splitExamStem(item.stem).year].filter(Boolean).join(" · ") }),
          /* @__PURE__ */ jsx("p", { children: splitExamStem(item.stem).stem }),
          /* @__PURE__ */ jsxs("p", { children: [
            "Sua resposta: ",
            item.choices[p.marks[item.n]]
          ] }),
          /* @__PURE__ */ jsxs("p", { children: [
            "Gabarito: ",
            item.choices[item.answer]
          ] }),
          /* @__PURE__ */ jsx(TjmsComment, { q: item, source: corrections[item.n], loading: finding, onRead: readSource })
        ] }, item.n))
      ] })
    ] })
  ] });
}
function CatalogMap({ exam, lesson, index, onSelect, onClose, onTrain }) {
  const p = read(lesson.meta.id, exam), answers = { ...p.marks, ...p.run?.answers };
  const questions = lesson.content.questions, q = questions[index];
  return /* @__PURE__ */ jsx(Sheet, { open: true, label: "Mapa das questões", onClose, children: q ? /* @__PURE__ */ jsxs("div", { className: "stack tj-catalog-item", children: [
    /* @__PURE__ */ jsxs("button", { className: "btn btn-quiet", onClick: () => onSelect(-1), children: [
      /* @__PURE__ */ jsx(IChevL, { size: 16 }),
      " Mapa das questões"
    ] }),
    /* @__PURE__ */ jsxs("h2", { className: "title-m", children: [
      "Questão ",
      q.n
    ] }),
    /* @__PURE__ */ jsx("p", { children: splitExamStem(q.stem).stem }),
    answers[q.n] !== void 0 && /* @__PURE__ */ jsxs("div", { className: "card", children: [
      /* @__PURE__ */ jsxs("p", { children: [
        "Sua resposta · ",
        q.choices[answers[q.n]]
      ] }),
      /* @__PURE__ */ jsxs("p", { children: [
        "Gabarito · ",
        q.choices[q.answer]
      ] })
    ] }),
    (!p.run || p.run.ids.includes(q.n)) && /* @__PURE__ */ jsx("button", { className: "btn btn-primary", onClick: () => onTrain(index), children: "Abrir no treino" })
  ] }) : /* @__PURE__ */ jsx(QuestionGrid, { title: lesson.meta.title, index: -1, onJump: onSelect, map: questions.map((q2) => ({ n: q2.n, state: answers[q2.n] === void 0 ? "pending" : answers[q2.n] === q2.answer ? "correct" : "wrong" })) }) });
}
function migrateGoal() {
  const profile = localStorage.getItem("lex.active-profile") || "principal";
  const prior = Number(localStorage.getItem("lex.tjsp.v2." + profile + ".goal"));
  const prefs = "lex.tjsp." + profile + ".prefs";
  if (prior >= 1 && prior <= 100 && !localStorage.getItem(prefs)) localStorage.setItem(prefs, JSON.stringify({ target: prior, size: 19, font: "Georgia" }));
}
migrateGoal();
function Tracks({ screen }) {
  const [content, open] = useState(false);
  function select(next) {
    screen.classList.toggle("tjsp-open", next);
    open(next);
  }
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx("div", { className: "tj-paths", role: "group", "aria-label": "Trilhas do TJSP", children: [[false, "Trilha da Lei Seca", "Artigos e memorização", IColumns], [true, "Trilha de Conteúdo", "Aulas e questões", IStudy]].map(([v, title, subtitle, Icon]) => /* @__PURE__ */ jsxs("button", { className: "tj-path", "aria-pressed": v === content, onClick: () => select(v), children: [
      /* @__PURE__ */ jsx("span", { className: "tj-path-icon", children: /* @__PURE__ */ jsx(Icon, { size: 24 }) }),
      /* @__PURE__ */ jsxs("span", { children: [
        /* @__PURE__ */ jsx("strong", { children: title }),
        /* @__PURE__ */ jsx("small", { children: subtitle })
      ] })
    ] }, title)) }),
    content && /* @__PURE__ */ jsx(TjmsContent, { exam: "tjsp" })
  ] });
}
const mounted = /* @__PURE__ */ new Map();
function update() {
  for (const [host, root] of mounted) if (!host.isConnected) {
    root.unmount();
    mounted.delete(host);
  }
  for (const screen of document.querySelectorAll(".contest-detail")) {
    const header = screen.querySelector(":scope > .page-header");
    if (header?.querySelector("h1")?.textContent !== "TJSP · Escrevente" || screen.querySelector(".tj-extension,:scope > .tj-paths")) continue;
    const host = document.createElement("div");
    host.className = "tj-extension tjsp-local stack";
    header.after(host);
    const root = createRoot(host);
    mounted.set(host, root);
    root.render(/* @__PURE__ */ jsx(Tracks, { screen }));
  }
}
new MutationObserver(update).observe(document.getElementById("root"), { subtree: true, childList: true });
update();
const TjmsPdf = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: TjmsPdfCSSIZyUe_js
}, Symbol.toStringTag, { value: "Module" }));
const tjmsCorrections = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  indexCorrections
}, Symbol.toStringTag, { value: "Module" }));
