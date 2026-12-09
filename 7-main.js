// main.js — boot
import { load, state, subscribe, setSettings, person } from "./store.js";
import { initUI, setView, renderMap, $, openPerson, openDept } from "./ui.js";
import { Office3D } from "./office3d.js";
import { t, setLang } from "./i18n.js";

let mode = "3d";
let office = null;

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) { return false; }
}

function ensureOffice() {
  if (office || !hasWebGL()) return office;
  const canvas = $("#scene");
  if (!canvas) return null;
  office = new Office3D(canvas, {
    onPerson: (id) => openPerson(id),
    onDept: (id) => openDept(id),
    onBoard: () => setView("board")
  });
  office.build();
  window.__office = office;
  return office;
}

function applyMode() {
  const canvas = $("#scene");
  const map = $("#map2d");
  const btn = $("#modeBtn");
  const use3d = mode === "3d" && hasWebGL();
  canvas.style.display = use3d ? "block" : "none";
  map.hidden = use3d;
  $("#webglFallback").hidden = hasWebGL();
  if (!hasWebGL()) $("#webglFallback").textContent = t("office.fallback");
  btn.textContent = use3d ? t("office.mode2d") : t("office.mode3d");
  if (use3d) {
    ensureOffice();
    if (office) setTimeout(() => office.resize(), 30);
  } else {
    renderMap();
  }
}

function initMode() {
  const small = window.matchMedia("(max-width: 720px)").matches;
  if (!hasWebGL()) { mode = "2d"; }
  else if (!state.settings.modeChosen && small) { mode = "2d"; }
  else { mode = state.settings.mode3d === false ? "2d" : "3d"; }
  applyMode();
}

function boot() {
  load();
  setLang(state.lang === "en" ? "en" : "ar");
  initUI();
  initMode();

  const btn = $("#modeBtn");
  if (btn) btn.addEventListener("click", () => {
    mode = mode === "3d" ? "2d" : "3d";
    setSettings({ mode3d: mode === "3d", modeChosen: true });
    applyMode();
  });
  const reset = $("#resetCamBtn");
  if (reset) reset.addEventListener("click", () => { if (office) office.resetView(); });

  window.__rebuildOffice = () => {
    if (mode === "3d") { ensureOffice(); if (office) office.build(); }
    renderMap();
  };

  let pending = false;
  subscribe(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (mode === "3d" && office) office.build();
    });
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (mode === "3d" && office) office.build(); });
  }

  // keep the 3D view sized correctly when the tab becomes visible again
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && mode === "3d" && office) setTimeout(() => office.resize(), 60);
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
