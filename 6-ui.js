// ui.js — all DOM rendering and interaction
import {
  state, subscribe, commit, dept, person, taskById, peopleIn, tasksIn, tasksOf,
  deptName, personName, personTitle, lastUpdateOf, STATUSES, KINDS, AVAIL,
  createTask, updateTask, deleteTask, setStatus, nextStatus, handover,
  upsertPerson, deletePerson, upsertDept, deleteDept, upsertLead, deleteLead,
  setSettings, deleteDemoData, resetAll, exportJSON, importJSON, hasDemo
} from "./store.js";
import { t, getLang, setLang, fmtDate, fmtDateTime, todayISO } from "./i18n.js";

export const $ = (sel, root = document) => (root || document).querySelector(sel);
export const $$ = (sel, root = document) => Array.from((root || document).querySelectorAll(sel));

export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const lang = () => getLang();
const isEn = () => getLang() === "en";
const nm = (p) => personName(p, lang());
const dn = (d) => deptName(d, lang());
const tt = (p) => personTitle(p, lang());
const tTitle = (x) => (isEn() ? (x.titleEn || x.title) : (x.title || x.titleEn));

export function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 2600);
}

let filters = { dept: "", mine: false };
let currentView = "office";

export function getFilters() { return filters; }
export function setView(v) {
  currentView = v;
  $$(".view").forEach((s) => s.classList.toggle("is-active", s.id === "view-" + v));
  $$(".tab").forEach((b) => b.classList.toggle("is-active", b.dataset.view === v));
  if (v === "office" && window.__office) setTimeout(() => window.__office.resize(), 40);
}

// ---------- task helpers ----------
export function isOverdue(t) { return !!t.due && t.status !== "done" && t.due < todayISO(); }
export function isDueToday(t) { return !!t.due && t.status !== "done" && t.due === todayISO(); }
function dueDays(t) {
  if (!t.due) return 0;
  const a = new Date(t.due + "T00:00:00");
  const b = new Date(todayISO() + "T00:00:00");
  return Math.round((b - a) / 86400000);
}

function taskCard(x) {
  const p = person(x.ownerId);
  const cls = ["tcard"];
  if (isOverdue(x)) cls.push("overdue");
  else if (isDueToday(x)) cls.push("today");
  const dueTxt = !x.due ? t("task.noDue") : (isDueToday(x) ? t("task.dueToday") : fmtDate(x.due));
  const flags = [];
  if (x.needsDecision) flags.push('<span class="pill decide">' + esc(t("task.decide")) + "</span>");
  if (x.handoffs && x.handoffs.length) flags.push('<span class="pill hand">' + esc(t("task.handoffPill")) + " · " + x.handoffs.length + "</span>");
  if (x.demo) flags.push('<span class="pill demo">' + esc(t("common.demo")) + "</span>");
  const late = isOverdue(x) ? '<span style="color:var(--bad);font-weight:700">' + esc(fmtDate(x.due)) + "</span>" : esc(dueTxt);
  return '<article class="' + cls.join(" ") + '" data-action="open-task" data-id="' + x.id + '">' +
    "<h4>" + esc(tTitle(x)) + "</h4>" +
    '<div class="meta">' +
      '<span class="proj">' + esc(x.project || "—") + "</span>" +
      '<span class="owner">' + (p ? '<i style="background:' + esc(p.color || "#5b7cfa") + '">' + esc((nm(p) || "?").slice(0, 1)) + "</i>" + esc(nm(p)) : esc(t("common.nobody"))) + "</span>" +
      "<span>" + late + "</span>" +
    "</div>" +
    (flags.length ? '<div class="flags">' + flags.join("") + "</div>" : "") +
    "</article>";
}

// ---------- banner ----------
function renderBanner() {
  const b = $("#demoBanner");
  if (!hasDemo() || state.settings.demoBannerHidden) { b.hidden = true; return; }
  b.hidden = false;
  b.innerHTML = '<span>ⓘ</span><span style="flex:1;min-width:200px">' + esc(t("banner.demo")) + "</span>" +
    '<button class="btn btn-sm" data-action="delete-demo" type="button">' + esc(t("banner.deleteDemo")) + "</button>" +
    '<button class="btn btn-sm" data-action="dismiss-banner" type="button">' + esc(t("banner.dismiss")) + "</button>";
}

// ---------- office chips + 2D map ----------
function renderChips() {
  const wrap = $("#deptChips");
  wrap.innerHTML = state.departments.map((d) => {
    const open = tasksIn(d.id).filter((x) => x.status !== "done").length;
    return '<button class="chip" data-action="open-dept" data-id="' + d.id + '" type="button">' +
      '<span class="dot" style="background:' + esc(d.color) + '"></span>' +
      "<span>" + esc(dn(d)) + "</span>" +
      (open ? '<span style="opacity:.7">· ' + open + "</span>" : "") +
      "</button>";
  }).join("");
}

export function renderMap() {
  const el = $("#map2d");
  const zones = state.departments.map((d) => {
    const members = peopleIn(d.id);
    const chips = members.map((p) =>
      '<button class="avatar-chip" data-action="open-person" data-id="' + p.id + '" type="button">' +
      '<i style="background:' + esc(p.color || "#5b7cfa") + '">' + esc((nm(p) || "?").slice(0, 1)) + "</i>" +
      "<span>" + esc(nm(p)) + "</span></button>").join("") || '<span class="muted" style="color:#93a6c6;font-size:11px">—</span>';
    return '<div class="zone">' +
      '<div class="zone-head" data-action="open-dept" data-id="' + d.id + '">' +
        '<span class="dot" style="background:' + esc(d.color) + '"></span><span>' + esc(dn(d)) + "</span>" +
      "</div>" +
      '<div class="zone-people">' + chips + "</div></div>";
  }).join("");
  const extra = '<div class="zone zone-extra">' +
    '<div class="zone-head" data-action="open-board">▤ ' + esc(t("office.board")) + "</div>" +
    '<div class="zone-people"><span class="muted" style="color:#93a6c6;font-size:11.5px">' +
      esc(state.tasks.filter((x) => x.status !== "done").length + " " + t("office.openTasks")) + "</span></div></div>";
  el.innerHTML = '<div class="map2d-grid">' + zones + extra + "</div>";
}

// ---------- board ----------
function renderBoard() {
  const sel = $("#filterDept");
  const prev = filters.dept;
  sel.innerHTML = '<option value="">' + esc(t("board.allDepts")) + "</option>" +
    state.departments.map((d) => '<option value="' + d.id + '">' + esc(dn(d)) + "</option>").join("");
  sel.value = prev;
  $("#filterMine").checked = filters.mine;

  let list = state.tasks.slice();
  if (filters.dept) list = list.filter((x) => x.deptId === filters.dept);
  if (filters.mine) { const meId = state.settings.meId || (state.people[0] && state.people[0].id); list = list.filter((x) => x.ownerId === meId); }

  const open = list.filter((x) => x.status !== "done").length;
  const late = list.filter(isOverdue).length;
  $("#boardSub").textContent = t("board.sub", { n: list.length, open, late });

  const cols = STATUSES.map((st) => {
    const items = list.filter((x) => x.status === st)
      .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
    return '<div class="col" data-status="' + st + '">' +
      '<div class="col-head"><h3>' + esc(t("status." + st)) + '</h3><span class="count">' + items.length + "</span></div>" +
      '<div class="col-body">' + (items.length ? items.map(taskCard).join("") : '<p class="empty">' + esc(t("board.empty")) + "</p>") + "</div></div>";
  }).join("");
  $("#boardCols").innerHTML = cols;
}

// ---------- day ----------
function renderDay() {
  const tasks = state.tasks;
  const overdue = tasks.filter(isOverdue);
  const today = tasks.filter(isDueToday);
  const decide = tasks.filter((x) => x.needsDecision && x.status !== "done");
  $("#daySub").textContent = t("day.sub");
  const group = (title, tone, items, hint) =>
    '<div class="dgroup" data-tone="' + tone + '"><h3>' + esc(title) + '<span class="badge">' + items.length + "</span></h3>" +
    (hint ? '<p class="muted" style="margin:-4px 0 8px">' + esc(hint) + "</p>" : "") +
    (items.length ? items.map(taskCard).join("") : '<p class="empty">' + esc(t("day.none")) + "</p>") + "</div>";
  $("#dayGroups").innerHTML =
    group(t("day.overdue"), "bad", overdue) +
    group(t("day.today"), "warn", today) +
    group(t("day.decide"), "info", decide, t("day.decideHint"));
}

// ---------- settings ----------
function personRow(p) {
  const d = dept(p.deptId);
  const badges = [];
  if (p.demo) badges.push('<span class="pill demo">' + esc(t("common.demo")) + "</span>");
  badges.push('<span class="pill">' + esc(t("kind." + (p.kind === "ai" && p.availability === "offline" ? "aiOff" : p.kind))) + "</span>");
  return '<div class="row"><div class="row-main">' +
    "<strong>" + esc(nm(p)) + (tt(p) ? ' <span style="font-weight:400;color:var(--muted)">— ' + esc(tt(p)) + "</span>" : "") + "</strong>" +
    "<span>" + esc(d ? dn(d) : "—") + " · " + esc(t("avail." + p.availability)) + "</span>" +
    (badges.length ? '<div class="flags" style="margin-top:4px">' + badges.join("") + "</div>" : "") +
    "</div>" +
    '<div class="row-actions"><button class="btn btn-sm" data-action="edit-person" data-id="' + p.id + '" type="button">' + esc(t("common.edit")) + "</button>" +
    '<button class="btn btn-sm btn-danger" data-action="del-person" data-id="' + p.id + '" type="button">' + esc(t("common.delete")) + "</button></div></div>";
}

function deptRow(d) {
  return '<div class="row"><div class="row-main">' +
    '<strong><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + esc(d.color) + ';margin-inline-end:6px"></span>' + esc(dn(d)) + "</strong>" +
    "<span>" + peopleIn(d.id).length + " " + t("dept.people") + " · " + tasksIn(d.id).length + " " + t("dept.tasks") + "</span>" +
    (d.demo ? '<div class="flags" style="margin-top:4px"><span class="pill demo">' + esc(t("common.demo")) + "</span></div>" : "") +
    "</div>" +
    '<div class="row-actions"><button class="btn btn-sm" data-action="edit-dept" data-id="' + d.id + '" type="button">' + esc(t("common.edit")) + "</button>" +
    '<button class="btn btn-sm btn-danger" data-action="del-dept" data-id="' + d.id + '" type="button">' + esc(t("common.delete")) + "</button></div></div>";
}

function taskRow(x) {
  return '<div class="row"><div class="row-main">' +
    "<strong>" + esc(tTitle(x)) + "</strong>" +
    "<span>" + esc(t("status." + x.status)) + " · " + esc(x.project || "—") + " · " + esc(x.due ? fmtDate(x.due) : t("task.noDue")) + "</span>" +
    "</div><div class=\"row-actions\">" +
    '<button class="btn btn-sm" data-action="open-task" data-id="' + x.id + '" type="button">' + esc(t("common.edit")) + "</button>" +
    '<button class="btn btn-sm btn-danger" data-action="del-task" data-id="' + x.id + '" type="button">' + esc(t("common.delete")) + "</button></div></div>";
}

const ACCENTS = ["#00a8d6", "#2ea36b", "#c9a227", "#7a5cf0", "#e0578b", "#3b6df0"];

export function renderSettings() {
  const s = state.settings;
  const sec = (title, body, open) =>
    "<details class=\"section\"" + (open ? " open" : "") + "><summary>" + esc(title) + '</summary><div class="section-body">' + body + "</div></details>";

  const company =
    '<div class="grid2">' +
      '<div class="field"><label>' + esc(t("settings.companyName")) + '</label><input class="input" data-set="company" value="' + esc(s.company) + '"></div>' +
      '<div class="field"><label>' + esc(t("settings.legal")) + '</label><input class="input" data-set="legalName" value="' + esc(s.legalName) + '"></div>' +
    "</div>" +
    '<div class="field"><label>' + esc(t("settings.website")) + '</label><input class="input" data-set="website" value="' + esc(s.website) + '"></div>' +
    '<div class="field"><label>' + esc(t("settings.accent")) + '</label><div class="swatches">' +
      ACCENTS.map((c) => '<button type="button" class="swatch' + (s.accent === c ? " is-active" : "") + '" data-action="set-accent" data-value="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>').join("") +
    "</div></div>" +
    '<div class="grid2">' +
      '<div class="field"><label>' + esc(t("settings.layout")) + '</label><select class="input" data-set="layout">' +
        ["grid", "hall", "hub"].map((l) => '<option value="' + l + '"' + (s.layout === l ? " selected" : "") + ">" + esc(t("settings.layout." + l)) + "</option>").join("") +
      "</select></div>" +
      '<div class="field"><label>' + esc(t("settings.leadsOn")) + '</label><label class="check"><input type="checkbox" data-set="leadsEnabled"' + (s.leadsEnabled ? " checked" : "") + "><span>" + esc(t("settings.leadsOn")) + "</span></label></div>" +
    "</div>";

  const perms =
    '<p class="note">' + esc(t("settings.ownerNote")) + "</p>" +
    '<div class="row"><div class="row-main"><strong>' + esc(t("settings.role.owner")) + "</strong><span>" + esc(t("settings.ownerNote")) + "</span></div></div>" +
    '<div class="row"><div class="row-main"><strong>' + esc(t("settings.role.team")) + "</strong><span>" + esc(t("settings.role.teamDesc")) + "</span></div>" +
      '<label class="check"><input type="checkbox" data-set="teamSeeAll"' + (s.teamSeeAll ? " checked" : "") + "><span>" + esc(t("settings.teamSeeAll")) + "</span></label></div>" +
    '<div class="row"><div class="row-main"><strong>' + esc(t("settings.role.client")) + "</strong><span>" + esc(t("settings.role.clientDesc")) + "</span></div>" +
      '<label class="check"><input type="checkbox" data-set="clientPortal"' + (s.clientPortal ? " checked" : "") + "><span>" + esc(t("settings.clientPortal")) + "</span></label></div>" +
    '<p class="note warn" style="margin-top:10px">' + esc(t("settings.role.note")) + "</p>";

  const integrations = '<p class="note">' + esc(t("integration.note")) + "</p>" +
    [["whatsapp", "WhatsApp"], ["email", "Email"], ["calendar", "Google Calendar"], ["github", "GitHub"], ["ai", "AI"]].map(([k]) =>
      '<div class="integration"><div><div class="name">' + esc(t("integration." + k)) + '</div><div class="desc">' + esc(t("integration." + k + "Desc")) + "</div></div>" +
      '<div style="display:flex;align-items:center;gap:8px"><span class="badge-off">' + esc(t("integration.notConnected")) + "</span>" +
      '<button class="btn btn-sm" disabled type="button" title="' + esc(t("integration.connectOff")) + '">' + esc(t("integration.connect")) + "</button></div></div>").join("");

  const dataSec =
    '<p class="note">' + esc(t("settings.storageNote")) + "</p>" +
    '<div class="sheet-actions">' +
      '<button class="btn btn-sm" data-action="export" type="button">' + esc(t("settings.export")) + "</button>" +
      '<button class="btn btn-sm" data-action="import" type="button">' + esc(t("settings.import")) + "</button>" +
      '<button class="btn btn-sm btn-danger" data-action="delete-demo" type="button">' + esc(t("settings.deleteDemo")) + "</button>" +
      '<button class="btn btn-sm btn-danger" data-action="reset-all" type="button">' + esc(t("settings.reset")) + "</button>" +
    "</div>";

  $("#settingsBody").innerHTML =
    sec(t("settings.company"), company, true) +
    sec(t("settings.departments"), state.departments.map(deptRow).join("") +
      '<div class="sheet-actions"><button class="btn btn-sm btn-primary" data-action="new-dept" type="button">' + esc(t("settings.addDept")) + "</button></div>") +
    sec(t("settings.people"), state.people.map(personRow).join("") +
      '<div class="sheet-actions"><button class="btn btn-sm btn-primary" data-action="new-person" type="button">' + esc(t("settings.addPerson")) + "</button></div>") +
    sec(t("settings.tasks"), state.tasks.map(taskRow).join("") ||
      '<p class="empty">' + esc(t("board.empty")) + "</p>") +
    sec(t("settings.permissions"), perms) +
    sec(t("settings.integrations"), integrations) +
    sec(t("settings.data"), dataSec);
  $("#settingsSub").textContent = t("settings.sub");
}

export function renderAll() {
  renderBanner();
  renderChips();
  renderMap();
  renderBoard();
  renderDay();
  renderSettings();
}

// ---------- sheet ----------
let sheetOpenedAt = 0;
function openSheet(html) {
  sheetOpenedAt = Date.now();
  $("#sheetBody").innerHTML = html;
  $("#sheet").classList.add("is-open");
  $("#sheet").setAttribute("aria-hidden", "false");
  $("#scrim").hidden = false;
  $("#sheet").scrollTop = 0;
}
export function closeSheet() {
  $("#sheet").classList.remove("is-open");
  $("#sheet").setAttribute("aria-hidden", "true");
  $("#scrim").hidden = true;
}

const KIND_BADGE = (p) => {
  if (p.kind === "ai") return p.availability === "offline" ? t("kind.aiOff") : t("kind.ai");
  return t("kind." + p.kind);
};

export function openPerson(id) {
  const p = person(id);
  if (!p) return;
  const d = dept(p.deptId);
  const mine = tasksOf(p.id);
  const open = mine.filter((x) => x.status !== "done");
  const last = lastUpdateOf(p.id);
  const badges = [];
  if (p.demo) badges.push('<span class="pill demo">' + esc(t("common.demo")) + "</span>");
  badges.push('<span class="pill' + (p.kind === "ai" ? (p.availability === "offline" ? "" : " ok") : "") + '">' + esc(KIND_BADGE(p)) + "</span>");
  badges.push('<span class="pill">' + esc(t("avail." + p.availability)) + "</span>");

  const tasksHtml = open.length ? open.map((x) =>
    '<div class="mini-task" data-action="open-task" data-id="' + x.id + '">' +
      "<strong>" + esc(tTitle(x)) + "</strong>" +
      '<div class="meta"><span>' + esc(t("status." + x.status)) + "</span><span>" + esc(x.due ? fmtDate(x.due) : t("task.noDue")) + "</span>" +
      (isOverdue(x) ? '<span style="color:var(--bad);font-weight:700">' + esc(t("day.overdue")) + "</span>" : "") + "</div></div>").join("")
    : '<p class="muted">' + esc(t("person.noTasks")) + "</p>";

  openSheet(
    '<div class="person-head">' +
      '<div class="big-avatar" style="background:' + esc(p.color || "#5b7cfa") + '">' + esc((nm(p) || "?").slice(0, 1)) + "</div>" +
      "<div><h3>" + esc(nm(p)) + "</h3><div class=\"role\">" + esc(tt(p)) + "</div></div>" +
    "</div>" +
    '<div class="flags" style="margin-bottom:10px">' + badges.join("") + "</div>" +
    '<div class="kv"><span>' + esc(t("person.dept")) + "</span><span>" + esc(d ? dn(d) : "—") + "</span></div>" +
    '<div class="kv"><span>' + esc(t("person.availability")) + "</span><span>" +
      '<select class="input input-sm" data-avail-id="' + p.id + '">' +
      AVAIL.map((a) => '<option value="' + a + '"' + (p.availability === a ? " selected" : "") + ">" + esc(t("avail." + a)) + "</option>").join("") +
      "</select></span></div>" +
    '<div class="kv"><span>' + esc(t("person.lastUpdate")) + "</span><span>" + esc(last ? fmtDateTime(last) : "—") + "</span></div>" +
    (p.notesAr || p.notesEn ? '<h4>' + esc(t("person.responsibilities")) + "</h4><p>" + esc(isEn() ? (p.notesEn || p.notesAr) : (p.notesAr || p.notesEn)) + "</p>" : "") +
    '<h4>' + esc(t("person.tasks")) + " (" + open.length + ")</h4>" + tasksHtml +
    '<p class="note" style="margin-top:12px">' + esc(t("person.manualNote")) + "</p>" +
    '<div class="sheet-actions">' +
      '<button class="btn btn-primary btn-sm" data-action="new-task" data-owner="' + p.id + '" type="button">' + esc(t("person.assign")) + "</button>" +
      '<button class="btn btn-sm" data-action="edit-person" data-id="' + p.id + '" type="button">' + esc(t("person.edit")) + "</button>" +
      '<button class="btn btn-sm" data-action="open-dept" data-id="' + (d ? d.id : "") + '" type="button">' + esc(t("dept.view")) + "</button>" +
      '<button class="btn btn-sm" disabled type="button" title="' + esc(t("person.messageOff")) + '">' + esc(t("person.message")) + "</button>" +
    "</div>"
  );
}

export function openDept(id) {
  const d = dept(id);
  if (!d) return;
  const members = peopleIn(d.id);
  const tasks = tasksIn(d.id);
  const open = tasks.filter((x) => x.status !== "done");
  const peopleHtml = members.length ? members.map((p) =>
    '<div class="mini-task" data-action="open-person" data-id="' + p.id + '">' +
      '<strong><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + esc(p.color || "#5b7cfa") + ';margin-inline-end:6px"></span>' + esc(nm(p)) + "</strong>" +
      '<div class="meta"><span>' + esc(tt(p)) + "</span><span>" + esc(t("avail." + p.availability)) + "</span></div></div>").join("")
    : '<p class="muted">—</p>';
  const tasksHtml = open.length ? open.map((x) =>
    '<div class="mini-task" data-action="open-task" data-id="' + x.id + '">' +
      "<strong>" + esc(tTitle(x)) + "</strong>" +
      '<div class="meta"><span>' + esc(t("status." + x.status)) + "</span><span>" + esc(x.due ? fmtDate(x.due) : t("task.noDue")) + "</span></div></div>").join("")
    : '<p class="muted">' + esc(t("board.empty")) + "</p>";

  openSheet(
    '<div class="person-head">' +
      '<div class="big-avatar" style="background:' + esc(d.color) + '">' + esc(dn(d).slice(0, 1)) + "</div>" +
      "<div><h3>" + esc(dn(d)) + "</h3><div class=\"role\">" + esc(t("dept.open")) + ": " + open.length + " · " + esc(t("dept.people")) + ": " + members.length + "</div></div>" +
    "</div>" +
    (d.demo ? '<div class="flags" style="margin-bottom:10px"><span class="pill demo">' + esc(t("common.demo")) + "</span></div>" : "") +
    '<h4>' + esc(t("dept.people")) + "</h4>" + peopleHtml +
    '<h4>' + esc(t("dept.tasks")) + "</h4>" + tasksHtml +
    '<div class="sheet-actions">' +
      '<button class="btn btn-primary btn-sm" data-action="new-task" data-dept="' + d.id + '" type="button">' + esc(t("board.new")) + "</button>" +
      '<button class="btn btn-sm" data-action="new-person" data-dept="' + d.id + '" type="button">' + esc(t("dept.addPerson")) + "</button>" +
      '<button class="btn btn-sm" data-action="filter-dept" data-id="' + d.id + '" type="button">' + esc(t("board.title")) + "</button>" +
      '<button class="btn btn-sm" data-action="edit-dept" data-id="' + d.id + '" type="button">' + esc(t("common.edit")) + "</button>" +
    "</div>"
  );
}

export function openTask(id) {
  const x = taskById(id);
  if (!x) return;
  const p = person(x.ownerId);
  const d = dept(x.deptId);
  const statusBtns = STATUSES.map((st) =>
    '<button class="btn btn-sm' + (x.status === st ? " btn-primary" : "") + '" data-action="set-status" data-id="' + x.id + '" data-status="' + st + '" type="button">' + esc(t("status." + st)) + "</button>").join("");
  const history = (x.handoffs || []).length ? x.handoffs.slice().reverse().map((h) => {
    const fromD = dept(h.fromDeptId), toD = dept(h.toDeptId);
    const fromP = person(h.fromPersonId), toP = person(h.toPersonId);
    return '<div class="mini-task">' +
      '<div class="meta" style="margin:0 0 4px"><span>' + esc(fmtDateTime(h.at)) + "</span></div>" +
      "<strong>" + esc((fromD ? dn(fromD) : "—") + " → " + (toD ? dn(toD) : "—")) + "</strong>" +
      '<div class="meta"><span>' + esc(t("task.handoverWhat")) + ": " + esc(isEn() ? (h.whatEn || h.what) : (h.what || "—")) + "</span></div>" +
      '<div class="meta"><span>' + esc(t("task.handoverNext")) + ": " + esc(isEn() ? (h.nextEn || h.next) : (h.next || "—")) + "</span>" +
      (toP ? "<span>" + esc(nm(toP)) + "</span>" : "") + "</div>" +
      (h.note || h.noteEn ? '<div class="meta"><span>' + esc(isEn() ? (h.noteEn || h.note) : h.note) + "</span></div>" : "") +
      (fromP ? '<div class="meta"><span>' + esc(t("task.handoverTitle")) + ": " + esc(nm(fromP)) + "</span></div>" : "") +
      "</div>";
  }).join("") : '<p class="muted">' + esc(t("task.handoverEmpty")) + "</p>";

  openSheet(
    '<div class="person-head" style="padding-inline-end:34px"><div><h3>' + esc(tTitle(x)) + "</h3>" +
      '<div class="role">' + esc(x.project || "—") + "</div></div></div>" +
    '<div class="flags" style="margin-bottom:10px">' +
      '<span class="pill">' + esc(t("status." + x.status)) + "</span>" +
      (x.demo ? '<span class="pill demo">' + esc(t("common.demo")) + "</span>" : "") +
      (x.needsDecision ? '<span class="pill decide">' + esc(t("task.decide")) + "</span>" : "") +
      (x.priority === "high" ? '<span class="pill">' + esc(t("task.prio.high")) + "</span>" : "") +
    "</div>" +
    '<div class="kv"><span>' + esc(t("task.owner")) + "</span><span>" + esc(p ? nm(p) : t("common.nobody")) + "</span></div>" +
    '<div class="kv"><span>' + esc(t("task.dept")) + "</span><span>" + esc(d ? dn(d) : "—") + "</span></div>" +
    '<div class="kv"><span>' + esc(t("task.due")) + "</span><span>" + esc(x.due ? fmtDate(x.due) : t("task.noDue")) + "</span></div>" +
    '<div class="kv"><span>' + esc(t("task.output")) + "</span><span>" + esc(x.output || "—") + "</span></div>" +
    '<div class="kv"><span>' + esc(t("person.lastUpdate")) + "</span><span>" + esc(fmtDateTime(x.updatedAt || x.createdAt)) + "</span></div>" +
    '<h4>' + esc(t("task.status")) + "</h4>" +
    '<div class="sheet-actions" style="margin-top:0">' + statusBtns + "</div>" +
    '<div class="sheet-actions">' +
      (x.status !== "done" ? '<button class="btn btn-sm" data-action="advance" data-id="' + x.id + '" type="button">' + esc(t("task.advance")) + " → " + esc(t("status." + nextStatus(x.status))) + "</button>" : "") +
      '<button class="btn btn-sm" data-action="handover" data-id="' + x.id + '" type="button">' + esc(t("task.handover")) + "</button>" +
      '<button class="btn btn-sm" data-action="edit-task" data-id="' + x.id + '" type="button">' + esc(t("common.edit")) + "</button>" +
      '<button class="btn btn-sm btn-danger" data-action="del-task" data-id="' + x.id + '" type="button">' + esc(t("common.delete")) + "</button>" +
    "</div>" +
    (x.needsDecision ? '<div class="sheet-actions"><button class="btn btn-sm btn-primary" data-action="clear-decision" data-id="' + x.id + '" type="button">' + esc(t("task.decideClear")) + "</button></div>" : "") +
    '<h4>' + esc(t("task.handoverHistory")) + "</h4>" + history
  );
}

export function openLeads() {
  if (!state.settings.leadsEnabled) { toast(t("settings.leadsOn")); return; }
  const rows = state.leads.length ? state.leads.map((l) => {
    const p = person(l.ownerId);
    return '<div class="mini-task">' +
      "<strong>" + esc(l.name) + (l.demo ? ' <span class="pill demo">' + esc(t("common.demo")) + "</span>" : "") + "</strong>" +
      '<div class="meta"><span>' + esc(t("leads.stage." + l.stage)) + "</span><span>" + esc(t("leads.lastContact")) + ": " + esc(l.lastContact ? fmtDate(l.lastContact) : "—") + "</span></div>" +
      '<div class="meta"><span>' + esc(l.nextAction || "—") + "</span><span>" + esc(l.nextDate ? fmtDate(l.nextDate) : "") + "</span>" + (p ? "<span>" + esc(nm(p)) + "</span>" : "") + "</div>" +
      '<div class="sheet-actions" style="margin-top:8px">' +
        '<button class="btn btn-sm" data-action="edit-lead" data-id="' + l.id + '" type="button">' + esc(t("common.edit")) + "</button>" +
        '<button class="btn btn-sm btn-danger" data-action="del-lead" data-id="' + l.id + '" type="button">' + esc(t("common.delete")) + "</button>" +
      "</div></div>";
  }).join("") : '<p class="muted">' + esc(t("leads.empty")) + "</p>";
  openSheet('<div class="person-head"><div><h3>' + esc(t("leads.title")) + "</h3></div></div>" + rows +
    '<div class="sheet-actions"><button class="btn btn-primary btn-sm" data-action="new-lead" type="button">' + esc(t("leads.new")) + "</button></div>");
}

// ---------- modal + forms ----------
export function openModal(title, body, footer) {
  const root = $("#modalRoot");
  root.hidden = false;
  root.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h3>' + esc(title) + "</h3>" +
    '<button class="close-x" data-action="close-modal" type="button" aria-label="close">✕</button></div>' +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-foot">' + footer + "</div></div>";
}
export function closeModal() { const r = $("#modalRoot"); r.hidden = true; r.innerHTML = ""; }

const optPeople = (sel, deptId) => state.people
  .filter((p) => !deptId || p.deptId === deptId)
  .map((p) => '<option value="' + p.id + '"' + (sel === p.id ? " selected" : "") + ">" + esc(nm(p)) + "</option>").join("");
const optDepts = (sel) => state.departments
  .map((d) => '<option value="' + d.id + '"' + (sel === d.id ? " selected" : "") + ">" + esc(dn(d)) + "</option>").join("");

export function openPersonForm(p, preset) {
  const isNew = !p;
  const data = p || Object.assign({ nameAr: "", nameEn: "", titleAr: "", titleEn: "", deptId: state.departments[0] ? state.departments[0].id : "", kind: "employee", availability: "available", color: "#5b7cfa", notesAr: "", notesEn: "" }, preset || {});
  openModal(isNew ? t("settings.addPerson") : t("person.edit"),
    '<form id="f-person">' +
      '<div class="grid2"><div class="field"><label>' + esc(t("common.name")) + ' *</label><input class="input" name="nameAr" value="' + esc(data.nameAr) + '" required></div>' +
      '<div class="field"><label>' + esc(t("common.nameEn")) + '</label><input class="input" name="nameEn" value="' + esc(data.nameEn || "") + '"></div></div>' +
      '<div class="grid2"><div class="field"><label>' + esc(t("common.title")) + '</label><input class="input" name="titleAr" value="' + esc(data.titleAr || "") + '"></div>' +
      '<div class="field"><label>' + esc(t("common.titleEn")) + '</label><input class="input" name="titleEn" value="' + esc(data.titleEn || "") + '"></div></div>' +
      '<div class="grid2"><div class="field"><label>' + esc(t("common.dept")) + '</label><select class="input" name="deptId">' + optDepts(data.deptId) + "</select></div>" +
      '<div class="field"><label>' + esc(t("common.kind")) + '</label><select class="input" name="kind">' +
        KINDS.map((k) => '<option value="' + k + '"' + (data.kind === k ? " selected" : "") + ">" + esc(t("kind." + (k === "ai" ? "aiOff" : k))) + "</option>").join("") + "</select></div></div>" +
      '<div class="grid2"><div class="field"><label>' + esc(t("person.availability")) + '</label><select class="input" name="availability">' +
        AVAIL.map((a) => '<option value="' + a + '"' + (data.availability === a ? " selected" : "") + ">" + esc(t("avail." + a)) + "</option>").join("") + "</select></div>" +
      '<div class="field"><label>' + esc(t("common.color")) + '</label><input class="input" type="color" name="color" value="' + esc(data.color || "#5b7cfa") + '" style="padding:4px;height:38px"></div></div>' +
      '<div class="field"><label>' + esc(t("common.notes")) + '</label><textarea class="input" name="notesAr" rows="2">' + esc(data.notesAr || "") + "</textarea></div>" +
      (p ? '<input type="hidden" name="id" value="' + p.id + '">' : "") +
    "</form>",
    '<button class="btn btn-sm" data-action="close-modal" type="button">' + esc(t("common.cancel")) + "</button>" +
    '<button class="btn btn-sm btn-primary" data-action="save-person" type="button">' + esc(t("common.save")) + "</button>");
}

export function openDeptForm(d) {
  const data = d || { nameAr: "", nameEn: "", color: "#5b7cfa" };
  openModal(d ? t("common.edit") : t("settings.addDept"),
    '<form id="f-dept">' +
      '<div class="grid2"><div class="field"><label>' + esc(t("common.name")) + ' *</label><input class="input" name="nameAr" value="' + esc(data.nameAr) + '" required></div>' +
      '<div class="field"><label>' + esc(t("common.nameEn")) + '</label><input class="input" name="nameEn" value="' + esc(data.nameEn || "") + '"></div></div>' +
      '<div class="field"><label>' + esc(t("common.color")) + '</label><input class="input" type="color" name="color" value="' + esc(data.color || "#5b7cfa") + '" style="padding:4px;height:38px"></div>' +
      (d ? '<input type="hidden" name="id" value="' + d.id + '">' : "") +
    "</form>",
    '<button class="btn btn-sm" data-action="close-modal" type="button">' + esc(t("common.cancel")) + "</button>" +
    '<button class="btn btn-sm btn-primary" data-action="save-dept" type="button">' + esc(t("common.save")) + "</button>");
}

export function openTaskForm(x, preset) {
  const isNew = !x;
  const data = x || Object.assign({ title: "", project: "", ownerId: "", deptId: "", due: todayISO(), status: "new", output: "", priority: "normal" }, preset || {});
  const ownerDept = data.ownerId && person(data.ownerId) ? person(data.ownerId).deptId : data.deptId;
  openModal(isNew ? t("task.new") : t("task.edit"),
    '<form id="f-task">' +
      '<div class="field"><label>' + esc(t("task.title")) + ' *</label><input class="input" name="title" value="' + esc(data.title) + '" required></div>' +
      '<div class="field"><label>' + esc(t("common.titleEn")) + '</label><input class="input" name="titleEn" value="' + esc(data.titleEn || "") + '"></div>' +
      '<div class="grid2"><div class="field"><label>' + esc(t("task.project")) + '</label><input class="input" name="project" value="' + esc(data.project || "") + '"></div>' +
      '<div class="field"><label>' + esc(t("task.due")) + '</label><input class="input" type="date" name="due" value="' + esc(data.due || "") + '"></div></div>' +
      '<div class="grid2"><div class="field"><label>' + esc(t("task.owner")) + '</label><select class="input" name="ownerId"><option value="">' + esc(t("common.nobody")) + "</option>" + optPeople(data.ownerId, null) + "</select></div>" +
      '<div class="field"><label>' + esc(t("task.dept")) + '</label><select class="input" name="deptId">' + optDepts(ownerDept || (state.departments[0] && state.departments[0].id)) + "</select></div></div>" +
      '<div class="grid2"><div class="field"><label>' + esc(t("task.status")) + '</label><select class="input" name="status">' +
        STATUSES.map((s) => '<option value="' + s + '"' + (data.status === s ? " selected" : "") + ">" + esc(t("status." + s)) + "</option>").join("") + "</select></div>" +
      '<div class="field"><label>' + esc(t("task.priority")) + '</label><select class="input" name="priority">' +
        ["low", "normal", "high"].map((s) => '<option value="' + s + '"' + (data.priority === s ? " selected" : "") + ">" + esc(t("task.prio." + s)) + "</option>").join("") + "</select></div></div>" +
      '<div class="field"><label>' + esc(t("task.output")) + '</label><textarea class="input" name="output" rows="2">' + esc(data.output || "") + "</textarea></div>" +
      (x ? '<input type="hidden" name="id" value="' + x.id + '">' : "") +
    "</form>",
    '<button class="btn btn-sm" data-action="close-modal" type="button">' + esc(t("common.cancel")) + "</button>" +
    '<button class="btn btn-sm btn-primary" data-action="save-task" type="button">' + esc(t("common.save")) + "</button>");
}

export function openHandoverForm(x) {
  if (!x) return;
  const others = state.departments.filter((d) => d.id !== x.deptId);
  openModal(t("task.handoverTitle"),
    '<form id="f-handover">' +
      '<div class="field"><label>' + esc(t("task.handoverTo")) + ' *</label><select class="input" name="toDeptId" id="hoDept">' +
        others.map((d) => '<option value="' + d.id + '">' + esc(dn(d)) + "</option>").join("") + "</select></div>" +
      '<div class="field"><label>' + esc(t("task.handoverToPerson")) + '</label><select class="input" name="toPersonId" id="hoPerson">' +
        '<option value="">' + esc(t("common.nobody")) + "</option>" + (others[0] ? optPeople("", others[0].id) : "") + "</select></div>" +
      '<div class="field"><label>' + esc(t("task.handoverWhat")) + ' *</label><textarea class="input" name="what" rows="2" required></textarea></div>' +
      '<div class="field"><label>' + esc(t("task.handoverNext")) + ' *</label><input class="input" name="next" required></div>' +
      '<div class="field"><label>' + esc(t("task.handoverNote")) + '</label><input class="input" name="note"></div>' +
      '<input type="hidden" name="id" value="' + x.id + '">' +
    "</form>",
    '<button class="btn btn-sm" data-action="close-modal" type="button">' + esc(t("common.cancel")) + "</button>" +
    '<button class="btn btn-sm btn-primary" data-action="save-handover" type="button">' + esc(t("common.save")) + "</button>");
  const sel = $("#hoDept");
  if (sel) sel.addEventListener("change", () => {
    const pSel = $("#hoPerson");
    if (pSel) pSel.innerHTML = '<option value="">' + esc(t("common.nobody")) + "</option>" + optPeople("", sel.value);
  });
}

export function openLeadForm(l) {
  openModal(l ? t("common.edit") : t("leads.new"),
    '<form id="f-lead">' +
      '<div class="field"><label>' + esc(t("leads.name")) + ' *</label><input class="input" name="name" value="' + esc(l ? l.name : "") + '" required></div>' +
      '<div class="grid2"><div class="field"><label>' + esc(t("leads.stage")) + '</label><select class="input" name="stage">' +
        ["new", "contacted", "proposal", "won", "lost"].map((s) => '<option value="' + s + '"' + (l && l.stage === s ? " selected" : "") + ">" + esc(t("leads.stage." + s)) + "</option>").join("") + "</select></div>" +
      '<div class="field"><label>' + esc(t("leads.owner")) + '</label><select class="input" name="ownerId"><option value="">' + esc(t("common.nobody")) + "</option>" + optPeople(l ? l.ownerId : "", null) + "</select></div></div>" +
      '<div class="grid2"><div class="field"><label>' + esc(t("leads.lastContact")) + '</label><input class="input" type="date" name="lastContact" value="' + esc(l ? l.lastContact || "" : "") + '"></div>' +
      '<div class="field"><label>' + esc(t("leads.nextDate")) + '</label><input class="input" type="date" name="nextDate" value="' + esc(l ? l.nextDate || "" : "") + '"></div></div>' +
      '<div class="field"><label>' + esc(t("leads.nextAction")) + '</label><input class="input" name="nextAction" value="' + esc(l ? l.nextAction || "" : "") + '"></div>' +
      (l ? '<input type="hidden" name="id" value="' + l.id + '">' : "") +
    "</form>",
    '<button class="btn btn-sm" data-action="close-modal" type="button">' + esc(t("common.cancel")) + "</button>" +
    '<button class="btn btn-sm btn-primary" data-action="save-lead" type="button">' + esc(t("common.save")) + "</button>");
}

export function openImport() {
  openModal(t("settings.import"),
    '<div class="field"><label>' + esc(t("settings.import")) + ' (.json)</label><input class="input" type="file" accept="application/json,.json" id="importFile"></div>' +
    '<div class="field"><label>' + esc(t("common.optional")) + '</label><textarea class="input" id="importText" rows="5" placeholder="{ ... }"></textarea></div>',
    '<button class="btn btn-sm" data-action="close-modal" type="button">' + esc(t("common.cancel")) + "</button>" +
    '<button class="btn btn-sm btn-primary" data-action="import-save" type="button">' + esc(t("common.save")) + "</button>");
}

export const fd = (form) => {
  const out = {};
  new FormData(form).forEach((v, k) => { out[k] = typeof v === "string" ? v.trim() : v; });
  return out;
};

// ---------- wiring ----------
function toggleLang() {
  const next = isEn() ? "ar" : "en";
  setLang(next);
  state.lang = next;
  commit();
  $("#langBtn").textContent = next === "ar" ? "EN" : "ع";
  applyStaticText();
  renderAll();
  if (window.__rebuildOffice) window.__rebuildOffice();
  closeSheet();
}

function applyStaticText() {
  $$("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.title = state.settings.company + " — " + t("app.subtitle");
  $("#langBtn").textContent = isEn() ? "ع" : "EN";
  $("#brandName").textContent = state.settings.company;
  const mb = $("#modeBtn");
  if (mb) mb.textContent = state.settings.mode3d ? t("office.mode2d") : t("office.mode3d");
  const hint = $("#stageHint");
  if (hint) hint.textContent = (window.matchMedia("(max-width: 720px)").matches ? t("office.hintMobile") : t("office.hint"));
}

function onSettingChange(e) {
  const el = e.target;
  const key = el.dataset.set;
  if (!key) return;
  const val = el.type === "checkbox" ? el.checked : el.value;
  setSettings({ [key]: val });
  if (key === "company") { $("#brandName").textContent = val || "Space Technology"; document.title = (val || "Space Technology") + " — " + t("app.subtitle"); }
  if (key === "layout" && window.__rebuildOffice) window.__rebuildOffice();
  if (key === "leadsEnabled") renderAll();
  toast(t("common.saved"));
}

function exportFile() {
  const blob = new Blob([exportJSON()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "space-technology-office-" + todayISO() + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast(t("common.saved"));
}

function onClick(e) {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const a = el.dataset.action;
  const id = el.dataset.id;
  const form = (sel) => $(sel);

  switch (a) {
    case "open-person": openPerson(id); break;
    case "open-dept": if (id) openDept(id); break;
    case "open-task": openTask(id); break;
    case "open-board": closeSheet(); setView("board"); break;
    case "close-sheet": closeSheet(); break;
    case "close-modal": closeModal(); break;
    case "dismiss-banner": setSettings({ demoBannerHidden: true }); renderBanner(); break;
    case "set-accent": setSettings({ accent: el.dataset.value }); document.documentElement.style.setProperty("--accent", el.dataset.value); renderSettings(); break;
    case "filter-dept": filters.dept = id; closeSheet(); setView("board"); renderBoard(); break;

    case "new-task": {
      const preset = {};
      if (el.dataset.owner) { preset.ownerId = el.dataset.owner; const p = person(el.dataset.owner); if (p) preset.deptId = p.deptId; }
      if (el.dataset.dept) preset.deptId = el.dataset.dept;
      openTaskForm(null, preset); break;
    }
    case "edit-task": openTaskForm(taskById(id)); break;
    case "del-task": {
      if (!confirm(t("task.deleteConfirm"))) return;
      deleteTask(id); closeSheet(); closeModal(); toast(t("common.deleted")); break;
    }
    case "set-status": setStatus(id, el.dataset.status); toast(t("task.updated")); openTask(id); break;
    case "advance": {
      const x = taskById(id);
      if (!x) return;
      setStatus(id, nextStatus(x.status));
      toast(t("task.updated"));
      openTask(id);
      break;
    }
    case "clear-decision": updateTask(id, { needsDecision: false }); toast(t("task.updated")); openTask(id); break;
    case "handover": openHandoverForm(taskById(id)); break;
    case "save-handover": {
      const f = $("#f-handover");
      if (!f) return;
      const d = fd(f);
      if (!d.toDeptId || !d.what || !d.next) { toast(t("common.required")); return; }
      handover(d.id, d);
      closeModal();
      toast(t("task.moved"));
      openTask(d.id);
      break;
    }
    case "save-task": {
      const f = $("#f-task");
      if (!f) return;
      const d = fd(f);
      if (!d.title) { toast(t("common.nameRequired")); return; }
      if (d.id) {
        const p = person(d.ownerId);
        updateTask(d.id, {
          title: d.title, titleEn: d.titleEn, project: d.project, ownerId: d.ownerId,
          deptId: p ? p.deptId : d.deptId, due: d.due, status: d.status,
          output: d.output, priority: d.priority
        });
        toast(t("task.saved"));
        closeModal();
        openTask(d.id);
      } else {
        const created = createTask(d);
        toast(t("task.created"));
        closeModal();
        openTask(created.id);
      }
      break;
    }

    case "new-person": openPersonForm(null, el.dataset.dept ? { deptId: el.dataset.dept } : {}); break;
    case "edit-person": openPersonForm(person(id)); break;
    case "save-person": {
      const f = $("#f-person");
      if (!f) return;
      const d = fd(f);
      if (!d.nameAr) { toast(t("common.nameRequired")); return; }
      if (d.id) { upsertPerson(d); toast(t("common.saved")); closeModal(); openPerson(d.id); }
      else { const p = upsertPerson(d); toast(t("common.saved")); closeModal(); openPerson(p.id); }
      break;
    }
    case "del-person": {
      if (!confirm(t("common.delete") + " " + nm(person(id)) + "?")) return;
      deletePerson(id); closeSheet(); closeModal(); toast(t("common.deleted")); break;
    }

    case "new-dept": openDeptForm(null); break;
    case "edit-dept": openDeptForm(dept(id)); break;
    case "save-dept": {
      const f = $("#f-dept");
      if (!f) return;
      const d = fd(f);
      if (!d.nameAr) { toast(t("common.nameRequired")); return; }
      if (d.id) { upsertDept(d); closeModal(); openDept(d.id); }
      else { const dd = upsertDept(d); closeModal(); openDept(dd.id); }
      toast(t("common.saved"));
      if (window.__rebuildOffice) window.__rebuildOffice();
      break;
    }
    case "del-dept": {
      if (!confirm(t("common.delete") + " " + dn(dept(id)) + "?")) return;
      deleteDept(id); closeSheet(); closeModal(); toast(t("common.deleted"));
      if (window.__rebuildOffice) window.__rebuildOffice();
      break;
    }

    case "new-lead": openLeadForm(null); break;
    case "edit-lead": openLeadForm(state.leads.find((l) => l.id === id)); break;
    case "save-lead": {
      const f = $("#f-lead");
      if (!f) return;
      const d = fd(f);
      if (!d.name) { toast(t("common.nameRequired")); return; }
      upsertLead(d);
      closeModal(); toast(t("common.saved")); openLeads();
      break;
    }
    case "del-lead": {
      if (!confirm(t("common.delete") + "?")) return;
      deleteLead(id); toast(t("common.deleted")); openLeads(); break;
    }

    case "delete-demo": {
      if (!confirm(t("settings.demoConfirm"))) return;
      deleteDemoData(); toast(t("common.deleted"));
      if (window.__rebuildOffice) window.__rebuildOffice();
      closeSheet();
      break;
    }
    case "reset-all": {
      if (!confirm(t("settings.resetConfirm"))) return;
      resetAll(); toast(t("common.deleted"));
      if (window.__rebuildOffice) window.__rebuildOffice();
      closeSheet();
      break;
    }
    case "export": exportFile(); break;
    case "import": openImport(); break;
    case "import-save": {
      const ta = $("#importText");
      const fi = $("#importFile");
      const finish = (text) => {
        try {
          importJSON(text);
          closeModal();
          toast(t("common.saved"));
          if (window.__rebuildOffice) window.__rebuildOffice();
          closeSheet();
        } catch (err) { toast("JSON: " + (err.message || "error")); }
      };
      if (fi && fi.files && fi.files[0]) {
        const r = new FileReader();
        r.onload = () => finish(String(r.result));
        r.readAsText(fi.files[0]);
      } else if (ta && ta.value.trim()) finish(ta.value);
      else toast(t("common.required"));
      break;
    }
    default: break;
  }
}

export function initUI() {
  setLang(state.lang === "en" ? "en" : "ar");
  document.documentElement.style.setProperty("--accent", state.settings.accent || "#00a8d6");
  applyStaticText();
  renderAll();

  $$(".tab").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $("#langBtn").addEventListener("click", toggleLang);
  $("#sheetClose").addEventListener("click", closeSheet);
  $("#scrim").addEventListener("click", () => { if (Date.now() - sheetOpenedAt > 400) closeSheet(); });
  // swallow ghost clicks that arrive right after a 3D tap opened a panel
  document.addEventListener("click", (e) => {
    if (window.__swallowClickUntil && Date.now() < window.__swallowClickUntil) {
      window.__swallowClickUntil = 0;
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  $("#filterDept").addEventListener("change", (e) => { filters.dept = e.target.value; renderBoard(); });
  $("#filterMine").addEventListener("change", (e) => { filters.mine = e.target.checked; renderBoard(); });
  $("#newTaskBtn").addEventListener("click", () => openTaskForm(null, {}));
  $("#dayNewTaskBtn").addEventListener("click", () => openTaskForm(null, {}));
  $("#leadsBtn").addEventListener("click", openLeads);
  $("#settingsBody").addEventListener("change", onSettingChange);

  document.addEventListener("change", (e) => {
    const sel = e.target.closest("[data-avail-id]");
    if (!sel) return;
    const pid = sel.dataset.availId;
    upsertPerson({ id: pid, availability: sel.value });
    toast(t("common.saved"));
    openPerson(pid);
  });

  document.addEventListener("click", onClick);
  document.addEventListener("submit", (e) => e.preventDefault());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeModal(); closeSheet(); }
  });

  subscribe(() => { renderAll(); applyStaticText(); });
}
