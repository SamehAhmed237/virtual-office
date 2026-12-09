// store.js — state, persistence (localStorage), demo seed
const KEY = "spaceTechnology.virtualOffice.v1";
export const STATUSES = ["new", "doing", "review", "done"];
export const KINDS = ["employee", "avatar", "ai"];
export const AVAIL = ["available", "busy", "away", "offline"];

let listeners = [];
export function subscribe(fn) { listeners.push(fn); return () => { listeners = listeners.filter((f) => f !== fn); }; }
export function emit() { listeners.forEach((f) => { try { f(state); } catch (e) { console.error(e); } }); }

export function uid(prefix) {
  return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}
function nowISO() { return new Date().toISOString(); }
function daysFromNow(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

const PALETTE = ["#5b7cfa", "#00b3a4", "#f2a33c", "#e0578b", "#8b6cf0", "#2ea36b"];

function demoDepartments() {
  return [
    { id: "dept_mgmt", nameAr: "إدارة", nameEn: "Management", color: PALETTE[0], demo: true },
    { id: "dept_ops", nameAr: "تشغيل", nameEn: "Operations", color: PALETTE[1], demo: true },
    { id: "dept_prod", nameAr: "إنتاج وتنفيذ", nameEn: "Production & Delivery", color: PALETTE[2], demo: true },
    { id: "dept_sales", nameAr: "تسويق ومبيعات", nameEn: "Marketing & Sales", color: PALETTE[3], demo: true },
    { id: "dept_support", nameAr: "خدمة عملاء", nameEn: "Customer Service", color: PALETTE[4], demo: true }
  ];
}

function demoPeople() {
  return [
    { id: "p_mgr", nameAr: "مدير عام", nameEn: "General Manager", titleAr: "إدارة الشركة والموافقات", titleEn: "Company lead and approvals", deptId: "dept_mgmt", kind: "employee", availability: "available", color: PALETTE[0], demo: true, notesAr: "مثال تجريبي — استبدله باسم الشخص الحقيقي.", notesEn: "Demo placeholder — replace with a real name." },
    { id: "p_ops", nameAr: "مدير التشغيل", nameEn: "Operations Lead", titleAr: "تشغيل العملاء والبنية التحتية", titleEn: "Client operations and infrastructure", deptId: "dept_ops", kind: "employee", availability: "busy", color: PALETTE[1], demo: true },
    { id: "p_net", nameAr: "مهندس شبكات", nameEn: "Network Engineer", titleAr: "شبكات وسيرفرات", titleEn: "Networks and servers", deptId: "dept_ops", kind: "avatar", availability: "available", color: PALETTE[1], demo: true, notesAr: "شخص للعرض فقط — بلا حساب.", notesEn: "Display-only person — no account." },
    { id: "p_del", nameAr: "مسؤول تنفيذ", nameEn: "Delivery Lead", titleAr: "تنفيذ المشاريع والتسليم", titleEn: "Project delivery", deptId: "dept_prod", kind: "employee", availability: "busy", color: PALETTE[2], demo: true },
    { id: "p_sales", nameAr: "أخصائي مبيعات", nameEn: "Sales Specialist", titleAr: "عملاء جدد وعروض أسعار", titleEn: "New leads and proposals", deptId: "dept_sales", kind: "employee", availability: "available", color: PALETTE[3], demo: true },
    { id: "p_mkt", nameAr: "مسؤول تسويق", nameEn: "Marketing Lead", titleAr: "محتوى وحملات", titleEn: "Content and campaigns", deptId: "dept_sales", kind: "avatar", availability: "away", color: PALETTE[3], demo: true },
    { id: "p_sup", nameAr: "مسؤول خدمة عملاء", nameEn: "Support Lead", titleAr: "دعم ومتابعة التذاكر", titleEn: "Support and ticket follow-up", deptId: "dept_support", kind: "employee", availability: "available", color: PALETTE[4], demo: true },
    { id: "p_ai", nameAr: "مساعد ذكي", nameEn: "AI Assistant", titleAr: "غير متصل — لم يُربط بعد", titleEn: "Not connected yet", deptId: "dept_support", kind: "ai", availability: "offline", color: "#7b8aa3", demo: true, notesAr: "مثال على مساعد غير متصل: لا ينفّذ ولا يرسل شيئاً.", notesEn: "Example of an unconnected assistant: it performs and sends nothing." }
  ];
}

function demoTasks() {
  return [
    { id: "t_1", title: "تجهيز عرض سعر لعميل شبكات", titleEn: "Prepare network proposal", project: "عميل جدة", ownerId: "p_sales", deptId: "dept_sales", due: daysFromNow(1), status: "doing", output: "عرض سعر PDF", priority: "high", demo: true, needsDecision: false, handoffs: [], createdAt: nowISO(), updatedAt: nowISO() },
    { id: "t_2", title: "تركيب فايروول لعميل المصنع", titleEn: "Install firewall at factory client", project: "مصنع القهوة", ownerId: "p_net", deptId: "dept_ops", due: daysFromNow(0), status: "doing", output: "تقرير تركيب + إعدادات", priority: "high", demo: true, needsDecision: false, handoffs: [], createdAt: nowISO(), updatedAt: nowISO() },
    { id: "t_3", title: "مراجعة عقد صيانة سنوي", titleEn: "Review annual maintenance contract", project: "عقود", ownerId: "p_ops", deptId: "dept_ops", due: daysFromNow(-2), status: "review", output: "ملاحظات على العقد", priority: "normal", demo: true, needsDecision: false, handoffs: [], createdAt: nowISO(), updatedAt: nowISO() },
    { id: "t_4", title: "تسليم موقع الشركة الجديد", titleEn: "Deliver the new company site", project: "موقع الشركة", ownerId: "p_del", deptId: "dept_prod", due: daysFromNow(-1), status: "doing", output: "نسخة منشورة + رابط", priority: "normal", demo: true, needsDecision: false, handoffs: [], createdAt: nowISO(), updatedAt: nowISO() },
    { id: "t_5", title: "خطة محتوى الشهر القادم", titleEn: "Next month's content plan", project: "تسويق", ownerId: "p_mkt", deptId: "dept_sales", due: daysFromNow(4), status: "new", output: "خطة نشر أسبوعية", priority: "low", demo: true, needsDecision: false, handoffs: [], createdAt: nowISO(), updatedAt: nowISO() },
    { id: "t_6", title: "تقرير تذاكر الدعم الأسبوعي", titleEn: "Weekly support tickets report", project: "دعم", ownerId: "p_sup", deptId: "dept_support", due: daysFromNow(2), status: "done", output: "تقرير أسبوعي", priority: "normal", demo: true, needsDecision: false, handoffs: [], createdAt: nowISO(), updatedAt: nowISO() },
    { id: "t_7", title: "تحويل مشروع عميل إلى التنفيذ", titleEn: "Hand client project to delivery", project: "عميل جدة", ownerId: "p_del", deptId: "dept_prod", due: daysFromNow(3), status: "new", output: "خطة تنفيذ معتمدة", priority: "high", demo: true, needsDecision: true, createdAt: nowISO(), updatedAt: nowISO(),
      handoffs: [{ at: nowISO(), fromDeptId: "dept_sales", fromPersonId: "p_sales", toDeptId: "dept_prod", toPersonId: "p_del", what: "العقد الموقّع + متطلبات العميل", whatEn: "Signed contract + client requirements", next: "اعتماد خطة التنفيذ", nextEn: "Approve the delivery plan", note: "يحتاج قرار قبل البدء", noteEn: "Needs a decision before starting" }] }
  ];
}

function demoLeads() {
  return [
    { id: "l_1", name: "شركة نموذج — قطاع مقاولات", stage: "contacted", lastContact: daysFromNow(-3), nextAction: "إرسال عرض سعر", nextDate: daysFromNow(2), ownerId: "p_sales", demo: true },
    { id: "l_2", name: "مصنع نموذج — خط تعبئة", stage: "proposal", lastContact: daysFromNow(-1), nextAction: "متابعة الرد", nextDate: daysFromNow(1), ownerId: "p_sales", demo: true }
  ];
}

export function defaultState() {
  return {
    version: 1,
    lang: "ar",
    createdAt: nowISO(),
    settings: {
      company: "Space Technology",
      legalName: "Space For Information Technology",
      website: "https://space-technology.org",
      accent: "#00a8d6",
      layout: "grid",
      leadsEnabled: true,
      teamSeeAll: false,
      clientPortal: false,
      demoBannerHidden: false,
      mode3d: true
    },
    departments: demoDepartments(),
    people: demoPeople(),
    tasks: demoTasks(),
    leads: demoLeads()
  };
}

export let state = defaultState();

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) { state = defaultState(); save(); return state; }
    const parsed = JSON.parse(raw);
    state = migrate(parsed);
  } catch (e) {
    console.warn("load failed, starting fresh", e);
    state = defaultState();
  }
  return state;
}

function migrate(s) {
  const base = defaultState();
  const out = Object.assign({}, base, s || {});
  out.settings = Object.assign({}, base.settings, (s && s.settings) || {});
  out.departments = Array.isArray(s && s.departments) ? s.departments : base.departments;
  out.people = Array.isArray(s && s.people) ? s.people : base.people;
  out.tasks = Array.isArray(s && s.tasks) ? s.tasks : base.tasks;
  out.leads = Array.isArray(s && s.leads) ? s.leads : base.leads;
  out.tasks.forEach((t) => { if (!Array.isArray(t.handoffs)) t.handoffs = []; });
  return out;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { console.error("save failed", e); }
}

export function commit() { save(); emit(); }

// ---------- lookups ----------
export const dept = (id) => state.departments.find((d) => d.id === id) || null;
export const person = (id) => state.people.find((p) => p.id === id) || null;
export const taskById = (id) => state.tasks.find((t) => t.id === id) || null;
export const peopleIn = (deptId) => state.people.filter((p) => p.deptId === deptId);
export const tasksIn = (deptId) => state.tasks.filter((t) => t.deptId === deptId);
export const tasksOf = (personId) => state.tasks.filter((t) => t.ownerId === personId);
export const openTasks = () => state.tasks.filter((t) => t.status !== "done");

export function deptName(d, lang) {
  if (!d) return "—";
  return lang === "en" ? (d.nameEn || d.nameAr) : (d.nameAr || d.nameEn);
}
export function personName(p, lang) {
  if (!p) return "—";
  return lang === "en" ? (p.nameEn || p.nameAr) : (p.nameAr || p.nameEn);
}
export function personTitle(p, lang) {
  if (!p) return "";
  return lang === "en" ? (p.titleEn || p.titleAr || "") : (p.titleAr || p.titleEn || "");
}

export function lastUpdateOf(personId) {
  const ts = state.tasks.filter((t) => t.ownerId === personId || t.handoffs.some((h) => h.toPersonId === personId))
    .map((t) => t.updatedAt || t.createdAt).filter(Boolean).sort();
  return ts.length ? ts[ts.length - 1] : null;
}

// ---------- tasks ----------
export function createTask(data) {
  const t = {
    id: uid("t"),
    title: (data.title || "").trim(),
    titleEn: (data.titleEn || "").trim(),
    project: (data.project || "").trim(),
    ownerId: data.ownerId || "",
    deptId: data.deptId || (person(data.ownerId) ? person(data.ownerId).deptId : ""),
    due: data.due || "",
    status: STATUSES.includes(data.status) ? data.status : "new",
    output: (data.output || "").trim(),
    priority: data.priority || "normal",
    needsDecision: !!data.needsDecision,
    handoffs: [],
    demo: !!data.demo,
    createdAt: nowISO(),
    updatedAt: nowISO()
  };
  state.tasks.push(t);
  commit();
  return t;
}

export function updateTask(id, patch) {
  const t = taskById(id);
  if (!t) return null;
  Object.assign(t, patch, { updatedAt: nowISO() });
  commit();
  return t;
}

export function deleteTask(id) {
  state.tasks = state.tasks.filter((t) => t.id !== id);
  commit();
}

export function setStatus(id, status) {
  if (!STATUSES.includes(status)) return;
  return updateTask(id, { status });
}

export function nextStatus(status) {
  const i = STATUSES.indexOf(status);
  return STATUSES[Math.min(i + 1, STATUSES.length - 1)];
}

export function handover(id, payload) {
  const t = taskById(id);
  if (!t) return null;
  const h = {
    at: nowISO(),
    fromDeptId: t.deptId,
    fromPersonId: t.ownerId,
    toDeptId: payload.toDeptId,
    toPersonId: payload.toPersonId || "",
    what: (payload.what || "").trim(),
    whatEn: (payload.whatEn || "").trim(),
    next: (payload.next || "").trim(),
    nextEn: (payload.nextEn || "").trim(),
    note: (payload.note || "").trim()
  };
  t.handoffs.push(h);
  t.deptId = payload.toDeptId;
  if (payload.toPersonId) t.ownerId = payload.toPersonId;
  t.needsDecision = true;
  t.status = t.status === "done" ? "review" : t.status;
  t.updatedAt = nowISO();
  commit();
  return t;
}

// ---------- people ----------
export function upsertPerson(data) {
  if (data.id) {
    const p = person(data.id);
    if (!p) return null;
    Object.assign(p, data, { demo: data.demo !== undefined ? data.demo : p.demo });
    commit();
    return p;
  }
  const p = Object.assign({
    id: uid("p"), nameAr: "", nameEn: "", titleAr: "", titleEn: "",
    deptId: state.departments[0] ? state.departments[0].id : "",
    kind: "employee", availability: "available", color: "#5b7cfa", demo: false, notesAr: "", notesEn: ""
  }, data);
  state.people.push(p);
  commit();
  return p;
}

export function deletePerson(id) {
  state.people = state.people.filter((p) => p.id !== id);
  state.tasks.forEach((t) => { if (t.ownerId === id) t.ownerId = ""; });
  commit();
}

// ---------- departments ----------
export function upsertDept(data) {
  if (data.id) {
    const d = dept(data.id);
    if (!d) return null;
    Object.assign(d, data);
    commit();
    return d;
  }
  const d = Object.assign({ id: uid("dept"), nameAr: "", nameEn: "", color: PALETTE[state.departments.length % PALETTE.length], demo: false }, data);
  state.departments.push(d);
  commit();
  return d;
}

export function deleteDept(id) {
  const fallback = state.departments.find((d) => d.id !== id);
  state.departments = state.departments.filter((d) => d.id !== id);
  state.people.forEach((p) => { if (p.deptId === id) p.deptId = fallback ? fallback.id : ""; });
  state.tasks.forEach((t) => { if (t.deptId === id) t.deptId = fallback ? fallback.id : ""; });
  commit();
}

// ---------- leads ----------
export function upsertLead(data) {
  if (data.id) {
    const l = state.leads.find((x) => x.id === data.id);
    if (!l) return null;
    Object.assign(l, data);
    commit();
    return l;
  }
  const l = Object.assign({ id: uid("l"), name: "", stage: "new", lastContact: "", nextAction: "", nextDate: "", ownerId: "", demo: false }, data);
  state.leads.push(l);
  commit();
  return l;
}
export function deleteLead(id) { state.leads = state.leads.filter((l) => l.id !== id); commit(); }

// ---------- settings ----------
export function setSettings(patch) {
  Object.assign(state.settings, patch);
  commit();
}

// ---------- demo / reset / import-export ----------
export function deleteDemoData() {
  const demoDeptIds = state.departments.filter((d) => d.demo).map((d) => d.id);
  const demoPersonIds = state.people.filter((p) => p.demo).map((p) => p.id);
  state.tasks = state.tasks.filter((t) => !t.demo);
  state.leads = state.leads.filter((l) => !l.demo);
  state.people = state.people.filter((p) => !p.demo);
  state.departments = state.departments.filter((d) => !d.demo);
  // keep user data pointing at something sensible
  const firstDept = state.departments[0] ? state.departments[0].id : "";
  state.people.forEach((p) => { if (!state.departments.some((d) => d.id === p.deptId)) p.deptId = firstDept; });
  state.tasks.forEach((t) => {
    if (!state.departments.some((d) => d.id === t.deptId)) t.deptId = firstDept;
    if (t.ownerId && !state.people.some((p) => p.id === t.ownerId)) t.ownerId = "";
  });
  state.settings.demoBannerHidden = true;
  commit();
  return { demoDeptIds, demoPersonIds };
}

export function resetAll() {
  state = defaultState();
  state.settings.demoBannerHidden = false;
  commit();
}

export function exportJSON() { return JSON.stringify(state, null, 2); }

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object") throw new Error("bad file");
  state = migrate(parsed);
  commit();
}

export function hasDemo() {
  return state.people.some((p) => p.demo) || state.tasks.some((t) => t.demo) || state.departments.some((d) => d.demo);
}
