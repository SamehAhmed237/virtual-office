// office3d.js — light 3D office built with three.js (vendored)
import * as THREE from "./three.module.min.js";
import { state, personName, deptName, person, dept } from "./store.js";
import { getLang } from "./i18n.js";

const ROOM = { w: 22, d: 16 };

function layoutSlots(n, layout) {
  const slots = [];
  if (n <= 0) return slots;
  if (layout === "hall") {
    const span = Math.min(18, Math.max(3, n * 3.6));
    for (let i = 0; i < n; i++) slots.push({ x: -span / 2 + (i + 0.5) * (span / n), z: -4.6, row: 0 });
    return slots;
  }
  if (layout === "hub") {
    const r = 6.2;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      slots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * 0.66, row: 1 });
    }
    return slots;
  }
  const perRow = n <= 3 ? n : Math.ceil(n / 2);
  const rows = [ { z: -5.2, row: 0 }, { z: -1.0, row: 1 } ];
  let idx = 0;
  for (const r of rows) {
    const count = Math.min(perRow, n - idx);
    if (count <= 0) break;
    const span = Math.min(19, Math.max(4, count * 4.6));
    for (let i = 0; i < count; i++) {
      slots.push({ x: -span / 2 + (i + 0.5) * (span / count), z: r.z, row: r.row });
      idx++;
    }
  }
  return slots;
}

function makeLabel(text, { size = 0.46, bg = "rgba(6,20,45,0.78)", color = "#eaf2ff", bold = true, pad = 28 } = {}) {
  const dpr = 2;
  const fontPx = 52;
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d");
  const font = (bold ? "700 " : "500 ") + fontPx + "px 'Cairo','Segoe UI',Tahoma,sans-serif";
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  cv.width = Math.max(64, w) * dpr;
  cv.height = 108 * dpr;
  const c = cv.getContext("2d");
  c.scale(dpr, dpr);
  c.font = font;
  const bw = cv.width / dpr, bh = cv.height / dpr;
  const r = 22;
  c.beginPath();
  c.moveTo(r, 4); c.lineTo(bw - r, 4); c.quadraticCurveTo(bw - 4, 4, bw - 4, r + 4);
  c.lineTo(bw - 4, bh - r); c.quadraticCurveTo(bw - 4, bh - 4, bw - r, bh - 4);
  c.lineTo(r, bh - 4); c.quadraticCurveTo(4, bh - 4, 4, bh - r);
  c.lineTo(4, r + 4); c.quadraticCurveTo(4, 4, r, 4);
  c.closePath();
  c.fillStyle = bg; c.fill();
  c.fillStyle = color;
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(text, bw / 2, bh / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  const h = size, wS = (cv.width / cv.height) * h;
  sp.scale.set(wS, h, 1);
  sp.userData.dispose = () => { tex.dispose(); mat.dispose(); };
  return sp;
}

const AVAIL_COLOR = { available: "#28c76f", busy: "#ff9f43", away: "#8899b3", offline: "#5c6b82" };

export class Office3D {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.h = handlers || {};
    this.pickables = [];
    this.labels = [];
    this.selectedId = null;
    this.mode = "3d";

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#07152c");
    this.scene.fog = new THREE.Fog("#07152c", 34, 62);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    this.target = new THREE.Vector3(0, 1.2, -0.4);
    this.orbit = { theta: 0, phi: 0.82, radius: 24 };
    this.updateCamera();

    this.root = new THREE.Group();
    this.scene.add(this.root);

    const hemi = new THREE.HemisphereLight(0xdfeaff, 0x0a1424, 1.05);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.5);
    dir.position.set(-8, 16, 10);
    this.scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0x9fc4ff, 0.5);
    dir2.position.set(10, 8, -12);
    this.scene.add(dir2);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.bindControls();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement || canvas);
    this.resize();

    this.clock = new THREE.Clock();
    this.animate = this.animate.bind(this);
    this.raf = requestAnimationFrame(this.animate);
  }

  resize() {
    const el = this.canvas.parentElement || this.canvas;
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const aspect = w / h;
    this.camera.fov = Math.min(78, 42 / Math.min(1, Math.pow(aspect, 0.62)));
    this.camera.updateProjectionMatrix();
    this.updateCamera();
  }

  fitRadius() {
    const aspect = this.camera.aspect || 1;
    if (aspect >= 1) return 0;
    return 24 * Math.min(1.95, 1 / Math.sqrt(aspect));
  }

  updateCamera() {
    const { theta, phi } = this.orbit;
    const radius = Math.max(this.orbit.radius, this.fitRadius());
    const x = radius * Math.sin(phi) * Math.sin(theta);
    const y = radius * Math.cos(phi);
    const z = radius * Math.sin(phi) * Math.cos(theta);
    this.camera.position.set(this.target.x + x, this.target.y + y, this.target.z + z);
    this.camera.lookAt(this.target);
  }

  resetView() { this.orbit = { theta: 0, phi: 0.82, radius: 24 }; this.updateCamera(); }

  bindControls() {
    const c = this.canvas;
    let dragging = false, moved = 0, last = { x: 0, y: 0 }, pinchDist = 0;

    const down = (e) => {
      dragging = true; moved = 0;
      last = { x: e.clientX, y: e.clientY };
      c.setPointerCapture && c.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (e.pointerType === "touch" && e.touches && e.touches.length === 2) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (pinchDist) { this.orbit.radius = clamp(this.orbit.radius - (d - pinchDist) * 0.08, 12, 46); this.updateCamera(); }
        pinchDist = d;
        return;
      }
      if (!dragging) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 4) return;
      this.orbit.theta -= dx * 0.006;
      this.orbit.phi = clamp(this.orbit.phi - dy * 0.005, 0.35, 1.35);
      this.updateCamera();
    };
    const up = (e) => {
      dragging = false;
      pinchDist = 0;
      if (moved < 8) this.pick(e);
    };
    const wheel = (e) => {
      e.preventDefault();
      this.orbit.radius = clamp(this.orbit.radius + e.deltaY * 0.02, 12, 46);
      this.updateCamera();
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", () => { dragging = false; pinchDist = 0; });
    c.addEventListener("wheel", wheel, { passive: false });
  }

  pick(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (!hits.length) return;
    const o = hits[0].object;
    const d = o.userData || {};
    // swallow the synthesized click that follows a touch tap, so it cannot
    // land on the panel that just opened
    window.__swallowClickUntil = Date.now() + 450;
    if (d.personId && this.h.onPerson) this.h.onPerson(d.personId);
    else if (d.deptId && this.h.onDept) this.h.onDept(d.deptId);
    else if (d.board && this.h.onBoard) this.h.onBoard();
  }

  clear() {
    const kill = (obj) => {
      obj.traverse((o) => {
        if (o.userData && o.userData.dispose) o.userData.dispose();
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m.map && m.map.dispose) m.map.dispose(); m.dispose(); });
        }
      });
    };
    kill(this.root);
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    this.pickables = [];
    this.labels = [];
    this.bobbers = [];
    this.personGroups = {};
  }

  build() {
    this.clear();
    this.bobbers = [];
    const lang = getLang();
    const s = state.settings;

    // floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM.w, ROOM.d),
      new THREE.MeshStandardMaterial({ color: "#17253f", roughness: 0.95, metalness: 0.02 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.root.add(floor);

    const grid = new THREE.GridHelper(ROOM.w, 22, 0x24406b, 0x1c3255);
    grid.position.y = 0.012;
    grid.material.opacity = 0.55;
    grid.material.transparent = true;
    this.root.add(grid);

    // walls
    const wallMat = new THREE.MeshStandardMaterial({ color: "#0e1c33", roughness: 0.9 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, 4.2, 0.3), wallMat);
    back.position.set(0, 2.1, -ROOM.d / 2);
    this.root.add(back);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, ROOM.d), wallMat);
    left.position.set(-ROOM.w / 2, 2.1, 0);
    this.root.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, ROOM.d), wallMat);
    right.position.set(ROOM.w / 2, 2.1, 0);
    this.root.add(right);

    // department zones + people
    const slots = layoutSlots(state.departments.length, s.layout || "grid");
    state.departments.forEach((d, i) => {
      const slot = slots[i] || { x: 0, z: 0 };
      this.addZone(d, slot);
      const members = state.people.filter((p) => p.deptId === d.id);
      const perRow = Math.min(3, Math.max(1, members.length));
      members.forEach((p, j) => {
        const col = j % perRow;
        const rowI = Math.floor(j / perRow);
        const x = slot.x + (col - (perRow - 1) / 2) * 1.45;
        const z = slot.z + 0.5 + rowI * 0.95;
        this.addPerson(p, x, z, lang);
      });
    });

    this.addReception(lang);
    this.addMeetingRoom(lang);
    this.addBoard(lang);
    this.applyHighlight();
  }

  addZone(d, slot) {
    const w = 4.6, dd = 3.4;
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.08, dd),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(d.color), transparent: true, opacity: 0.16, roughness: 0.8 })
    );
    pad.position.set(slot.x, 0.05, slot.z);
    pad.userData.deptId = d.id;
    this.root.add(pad);
    this.pickables.push(pad);

    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.02, dd),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(d.color), transparent: true, opacity: 0.5 })
    );
    rim.position.set(slot.x, 0.1, slot.z);
    rim.scale.set(1.005, 1, 1.005);
    this.root.add(rim);

    const lbl = makeLabel(deptName(d, getLang()), { size: 0.56, bg: "rgba(6,20,45,0.86)" });
    lbl.position.set(slot.x, 3.1, slot.z - 1.85);
    this.root.add(lbl);
    lbl.userData.deptId = d.id;
    lbl.userData.pickLabel = d.id;
    this.pickables.push(lbl);
  }

  addPerson(p, x, z, lang) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bodyColor = new THREE.Color(p.color || "#5b7cfa");
    const isAI = p.kind === "ai";

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.27, 0.62, 16),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55, metalness: 0.05 })
    );
    body.position.y = 0.62;
    body.userData.personId = p.id;
    g.add(body);
    this.pickables.push(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(isAI ? 0.21 : 0.19, 20, 16),
      new THREE.MeshStandardMaterial({ color: isAI ? "#b9c6d8" : "#e9dcc9", roughness: 0.6 })
    );
    head.position.y = 1.1;
    head.userData.personId = p.id;
    g.add(head);
    this.pickables.push(head);

    if (p.kind === "employee") {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.06, 16),
        new THREE.MeshStandardMaterial({ color: new THREE.Color("#7fa6ff"), transparent: true, opacity: 0.5 })
      );
      base.position.y = 0.03;
      g.add(base);
    }
    if (isAI) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.02, 8, 24),
        new THREE.MeshBasicMaterial({ color: new THREE.Color("#9fb4d6"), transparent: true, opacity: 0.7 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.34;
      g.add(halo);
      this.bobbers.push({ obj: halo, base: 1.34, amp: 0.04, speed: 1.4 });
    }

    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(AVAIL_COLOR[p.availability] || "#8899b3") })
    );
    dot.position.set(0.24, 1.3, 0);
    g.add(dot);

    const lbl = makeLabel(personName(p, lang), { size: 0.3, bg: "rgba(6,20,45,0.76)" });
    lbl.position.set(0, 1.62, 0);
    lbl.userData.personId = p.id;
    g.add(lbl);
    this.pickables.push(lbl);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.42, 28),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#7ce0ff"), transparent: true, opacity: 0.95, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.visible = false;
    ring.userData.selRing = true;
    g.add(ring);
    g.userData.ring = ring;
    g.userData.personId = p.id;

    this.root.add(g);
    this.bobbers.push({ obj: g, base: 0, amp: 0.02, speed: 1.1 + (x % 3) * 0.05, group: true });
    if (!this.personGroups) this.personGroups = {};
    this.personGroups[p.id] = g;
  }

  addReception(lang) {
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.9, 1.1),
      new THREE.MeshStandardMaterial({ color: "#2a3d5e", roughness: 0.7 })
    );
    desk.position.set(7.4, 0.45, 4.6);
    desk.userData.deptId = null;
    this.root.add(desk);
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.08, 1.3),
      new THREE.MeshStandardMaterial({ color: "#d9e3f2", roughness: 0.4 })
    );
    top.position.set(7.4, 0.93, 4.6);
    this.root.add(top);
    const lbl = makeLabel(lang === "en" ? "Reception" : "الاستقبال", { size: 0.44, bg: "rgba(6,20,45,0.8)" });
    lbl.position.set(7.4, 1.9, 4.6);
    this.root.add(lbl);
  }

  addMeetingRoom(lang) {
    const cx = -6.6, cz = 4.4, w = 6.4, d = 5.0;
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.14, roughness: 0.1, metalness: 0 });
    const mk = (bw, bh, bd, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), glass);
      m.position.set(x, y, z);
      this.root.add(m);
    };
    mk(w, 2.6, 0.08, cx, 1.3, cz - d / 2);
    mk(0.08, 2.6, d, cx - w / 2, 1.3, cz);
    mk(0.08, 2.6, d, cx + w / 2, 1.3, cz);
    mk(w, 2.6, 0.08, cx, 1.3, cz + d / 2);

    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.12, 28),
      new THREE.MeshStandardMaterial({ color: "#e6ecf7", roughness: 0.45 })
    );
    table.position.set(cx, 0.72, cz);
    this.root.add(table);
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.2, 0.7, 12),
      new THREE.MeshStandardMaterial({ color: "#33496e" })
    );
    leg.position.set(cx, 0.35, cz);
    this.root.add(leg);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.5, 14),
        new THREE.MeshStandardMaterial({ color: "#4a6b9e", roughness: 0.7 })
      );
      ch.position.set(cx + Math.cos(a) * 1.65, 0.25, cz + Math.sin(a) * 1.65);
      this.root.add(ch);
    }
    const lbl = makeLabel(lang === "en" ? "Meeting room" : "قاعة الاجتماعات", { size: 0.44, bg: "rgba(6,20,45,0.8)" });
    lbl.position.set(cx, 2.95, cz);
    this.root.add(lbl);
  }

  addBoard(lang) {
    const g = new THREE.Group();
    g.position.set(0, 2.3, -ROOM.d / 2 + 0.22);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 2.5, 0.12),
      new THREE.MeshStandardMaterial({ color: "#0b1a33", roughness: 0.8 })
    );
    frame.userData.board = true;
    g.add(frame);
    this.pickables.push(frame);
    const cols = ["#7fa6ff", "#5fd3c4", "#f2b25c", "#7fd39b"];
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 2.1, 0.06),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i]), transparent: true, opacity: 0.5 })
      );
      strip.position.set(-2.25 + i * 1.5, 0, 0.09);
      strip.userData.board = true;
      g.add(strip);
      this.pickables.push(strip);
    }
    const lbl = makeLabel(lang === "en" ? "Task board" : "لوحة المهام", { size: 0.4, bg: "rgba(0,26,77,0.9)" });
    lbl.position.set(0, 1.55, 0.2);
    lbl.userData.board = true;
    g.add(lbl);
    this.pickables.push(lbl);
    this.root.add(g);
  }

  screenPosOf(personId) {
    if (!this.personGroups || !this.personGroups[personId]) return null;
    const g = this.personGroups[personId];
    const v = new THREE.Vector3();
    g.getWorldPosition(v);
    v.y += 1.0;
    v.project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  }

  setSelected(personId) {
    this.selectedId = personId;
    this.applyHighlight();
  }

  applyHighlight() {
    if (!this.personGroups) return;
    Object.entries(this.personGroups).forEach(([id, g]) => {
      if (g.userData.ring) g.userData.ring.visible = (id === this.selectedId);
    });
  }

  animate() {
    this.raf = requestAnimationFrame(this.animate);
    const t = this.clock.getElapsedTime();
    (this.bobbers || []).forEach((b) => {
      if (b.group) b.obj.position.y = b.base + Math.sin(t * b.speed) * b.amp;
      else b.obj.position.y = b.base + Math.sin(t * b.speed) * b.amp;
    });
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.clear();
    this.renderer.dispose();
  }
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
