import { install } from './extras.js';
import * as THREE from 'three';
import { AstrobiologyEngine, PRESETS, PhysicsEngine, makeBody, orbitState, setNextId, starProps } from './physics.js';
import { CameraRig, CelestialRenderer, ImpactVfx, visR } from './render.js';
import { ControlsManager, InputController } from './ui.js';

const canvas = document.getElementById('c'), eng = new PhysicsEngine(), bio = new AstrobiologyEngine();
let rend;
try { rend = new CelestialRenderer(canvas, document.getElementById('labels'), eng); }
catch (e) { document.getElementById('nogl').hidden = false; throw e; }
const rig = new CameraRig(rend.cam), vfx = new ImpactVfx(rend.scene);
const S = { paused: false, ts: .05, spawn: false, sel: null, preset: 'solar' }; // ts = anni simulati per secondo reale
const list = () => eng.bodies.filter(b => !b.test && !b.parent);
const select = b => { S.sel = b; ui.inspect(b); };
const follow = b => rig.setFocus(b.id, visR(b));

// Meteora guidata: parte a 0.02 AU dal bersaglio; il modulo della velocità è tarato perché il volo duri ~1.5 s reali alla time-scale corrente
function launch(b) {
  const u = Math.random() * 2 - 1, t = Math.random() * 6.2832, s = Math.sqrt(1 - u * u), d = [s * Math.cos(t), u, s * Math.sin(t)], R = .02;
  const vi = Math.min(40, Math.max(.2, R / (1.5 * Math.max(S.ts, 1e-3))));
  eng.add(makeBody({ name: 'Meteora', type: 'meteor', test: true, r: 1, color: 0xffaa55, aim: b.id, vi, x: b.x + d[0] * R, y: b.y + d[1] * R, z: b.z + d[2] * R, vx: b.vx - d[0] * vi, vy: b.vy - d[1] * vi, vz: b.vz - d[2] * vi }));
}
function touch(b) { if (b.type === 'star' && !b.bh && !b.wd && !b.ns) b.lum = starProps(b.m).lum; eng.dirty = true; bio.update(0, eng); }
const E = 3.003e-6, air = { p: 1, n2: .78, o2: .21, h2o: .01 };
const KIT = {
  '☁️ Nebulosa': { type: 'star', neb: 1, m: 1, r: 696340, lum: .01, color: 0x8866ff },
  '🔴 Nana rossa': { type: 'star', ...starProps(.2), m: .2 }, '🔷 Gigante blu': { type: 'star', ...starProps(6), m: 6 },
  '⚪ Nana bianca': { type: 'star', wd: 1, m: .8, r: 7000, lum: .01, color: 0xddeeff }, '💠 Stella di neutroni': { type: 'star', ns: 1, m: 1.6, r: 12, lum: .002, color: 0x99bbff },
  '❄️ Mondo ghiacciato': { m: E * .5, r: 5000, color: 0xbfd8ee, atm: { p: .5, n2: .9, h2o: .1 } }, '🌋 Mondo di lava': { m: E * 2, r: 7500, color: 0x5a3028, lava: 1 },
  '☄️ Cometa': { type: 'comet', test: true, r: 5, color: 0xcfeaff }, '🪨 Nube di asteroidi': { type: 'asteroid', test: true, r: 40, color: 0xaaa090, cloud: 80 },
  '🌍 Terrestre': { m: E, r: 6371, color: 0x2a62c9, atm: air, mag: true },
  '🌑 Roccioso': { m: E * .1, r: 3000, color: 0x8d8279 },
  '🪐 Gigante con anelli': { m: 3e-4, r: 58000, color: 0xd9c08a, atm: { p: 1000 }, band: 1, rings: 1 },
  '🔵 Gigante ghiacciato': { m: 5e-5, r: 25000, color: 0x5fb4e8, atm: { p: 1000 }, band: 1 },
  '⭐ Stella': { type: 'star', ...starProps(.6), m: .6 },
  '🕳️ Buco nero': { type: 'star', bh: 1, m: 6, r: 17.7, lum: 0, color: 0x000000 }
};
const pal = document.createElement('div'); pal.className = 'pnl hid'; pal.id = 'pal'; document.body.appendChild(pal);
pal.innerHTML = Object.keys(KIT).map(k => `<button>${k}</button>`).join('');
pal.onclick = e => { const k = e.target.textContent; if (!KIT[k]) return; S.place = k; pal.classList.add('hid'); ui.log('Tocca lo spazio per posare: ' + k); };
function newBody() { S.place = null; pal.classList.toggle('hid'); }
function place(x, y, dx = 0, dy = 0) { // tocco -> piano dell'eclittica -> AU, con velocità da orbita circolare
  const ray = new THREE.Raycaster(); ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, rend.cam);
  const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()), k = S.place;
  const hit = !KIT[k].cloud && !KIT[k].neb && Math.hypot(dx, dy) <= 20 && rend.pick(x, y);
  if (hit) return strike(hit, k);
  if (!p) return ui.log('Inclina la vista e riprova');
  const d = p.length() || 1, au = rend.mode === 'log' ? Math.expm1(d / 12) / 8 : d / 200, f = au / d, st = eng.star;
  const b = makeBody({ ...structuredClone(KIT[k]), name: k.slice(k.indexOf(' ') + 1) + ' ' + eng.bodies.length, x: p.x * f, z: p.z * f });
  if (st) { const rx = b.x - st.x, rz = b.z - st.z, r = Math.hypot(rx, rz) || .1, v = Math.sqrt(4 * Math.PI ** 2 * (st.m + b.m) / r); let ux = -rz / r, uz = rx / r, s = 1; const L = Math.hypot(dx, dy);
    if (L > 20) { ray.setFromCamera({ x: (x + dx) / innerWidth * 2 - 1, y: 1 - (y + dy) / innerHeight * 2 }, rend.cam); const q = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (q) { q.sub(p); const n = Math.hypot(q.x, q.z) || 1; ux = q.x / n; uz = q.z / n; s = L / 80; } }
    b.vx = st.vx + ux * v * s; b.vz = st.vz + uz * v * s; }
  else if (Math.hypot(dx, dy) > 20) { ray.setFromCamera({ x: (x + dx) / innerWidth * 2 - 1, y: 1 - (y + dy) / innerHeight * 2 }, rend.cam); const t = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (t) { t.sub(p).setLength(Math.hypot(dx, dy) / 30); b.vx = t.x; b.vz = t.z; } }
  if (b.cloud) { for (let i = 0; i < b.cloud; i++) { const j = () => (Math.random() - .5) * .15; eng.add(makeBody({ ...KIT[k], cloud: 0, name: 'Asteroide', x: b.x + j(), y: j() * .3, z: b.z + j(), vx: b.vx + j(), vz: b.vz + j() })); } eng.refresh(); return; }
  eng.add(b); eng.refresh(); bio.update(0, eng);
}
function boom(b) {
  eng.ev('fragment', b, 'Esplosione: ' + b.name, b.r); eng.scatter(b, b, 90, 2, b.color); eng.remove(b); select(null);
}
function loadPreset(key) {
  eng.clear(); bio.reset(); PRESETS[key].build().forEach(b => eng.add(b)); eng.refresh(); bio.update(0, eng); S.preset = key; select(null); rig.reset(); ui.log('Preset: ' + PRESETS[key].label);
}
const exportData = () => JSON.stringify({ v: 1, time: eng.time, mode: eng.mode, ts: S.ts0 || S.ts, scale: rend.mode, bodies: eng.bodies.map(({ ax, ay, az, dead, clim, H, ecc, fluid, ...o }) => o) });
function exportJson() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' })); a.download = 'universo.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function importJson(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const j = JSON.parse(fr.result); eng.clear(); bio.reset(); rend.M.forEach(m => rend.free(m)); rend.M.clear(); let mx = 0;
      for (const o of j.bodies) { mx = Math.max(mx, o.id || 0); eng.add(makeBody(o)); }
      setNextId(mx + 1); eng.time = j.time || 0; eng.mode = j.mode || 'nbody'; S.ts = j.ts || S.ts; rend.setScale(j.scale || 'log'); eng.refresh(); bio.update(0, eng); select(null); ui.sync(); ui.log('Scenario importato');
    } catch (e) { ui.log('File JSON non valido'); }
  };
  fr.readAsText(file);
}
const A = {
  orbit: (x, y) => rig.orbit(x, y), pan: (x, y) => rig.pan(x, y), zoom: f => rig.zoom(f),
  tap: (x, y) => S.place ? place(x, y) : S.spawn ? A.spawn(x, y) : select(rend.pick(x, y)),
  spawn: (x, y) => { const b = rend.pick(x, y) || S.sel; if (b) launch(b); },
  launch: () => { if (S.sel) launch(S.sel); }, togglePause: () => { S.paused = !S.paused; ui.sync(); }, resetCamera: () => rig.reset(), toggleMenu: () => ui.toggle(),
  focusIndex: n => { const b = list()[n]; if (b) { select(b); follow(b); } },
  cycle: d => { const L = list(); if (!L.length) return; const b = L[(L.indexOf(S.sel) + d + L.length) % L.length]; select(b); follow(b); },
  timeStep: d => { S.ts = Math.min(100, Math.max(1e-4, S.ts * (d > 0 ? 1.5 : 1 / 1.5))); ui.sync(); }
};
const ui = new ControlsManager(document.getElementById('ui'), { S, eng, rend, bio, presets: PRESETS, select, follow, launch, touch, newBody, boom, act: (a, b) => ext.act(a, b), loadPreset, exportJson, importJson, remove: b => { eng.remove(b); select(null); }, seed: (b, st) => { bio.seed(b, st); bio.update(0, eng); } });
const input = new InputController(canvas, A);
loadPreset('solar');
const ext = install({ S, eng, bio, rend, ui, presets: PRESETS, select, follow, loadPreset, place, KIT, rig, exportData, importData: d => importJson(new Blob([d])) });

function fx(e) {
  let p = e.id != null ? rend.dp.get(e.id) : null;
  if (e.id != null) { const b = eng.get(e.id); e.r = b ? b.r : 6371; }
  if (!p) { p = new THREE.Vector3(); rend.disp({ x: e.x, y: e.y, z: e.z, test: true, parent: null }, p); }
  vfx.event(e, p); ext.fx(e); if (e.msg) ui.log(e.msg);
}
let last = performance.now(), pt = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(.1, (t - last) / 1000); last = t; input.update(dt);
  const sim = S.paused ? 0 : S.ts * dt;
  if (sim > 0) eng.step(sim); bio.update(sim, eng);
  eng.events.splice(0).forEach(fx); bio.events.splice(0).forEach(fx);
  if (S.sel && S.sel.dead) select(null);
  rend.update(dt, bio);
  if (rend.f.pred && S.sel) { if ((pt += dt) > .5) { pt = 0; rend.setPrediction(eng.predict(S.sel)); } } else rend.pred.visible = false;
  rig.update(dt, rig.focus != null ? rend.dp.get(rig.focus) : null);
  vfx.update(dt); ui.tick(dt); ext.tick(dt); rend.draw();
}
requestAnimationFrame(loop);
addEventListener('resize', () => rend.resize()); addEventListener('orientationchange', () => setTimeout(() => rend.resize(), 200));
document.addEventListener('gesturestart', e => e.preventDefault());
addEventListener('pagehide', () => { vfx.dispose(); rend.dispose(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

function strike(t, k) { // scaglia l'oggetto scelto contro il corpo toccato
  const b = makeBody({ ...structuredClone(KIT[k]), name: k.slice(k.indexOf(' ') + 1) + ' ' + eng.bodies.length });
  const G = 4 * Math.PI ** 2, Rs = (t.r + b.r) / 1.496e8, Mt = t.m + b.m, d = 8 * Rs, v = Math.sqrt(.44 * 2 * G * Mt / Rs + 2 * G * Mt / d), a = Math.random() * 6.2832;
  b.x = t.x + Math.cos(a) * d; b.y = t.y; b.z = t.z + Math.sin(a) * d;
  const ux = t.x - Math.sin(a) * Rs * .5 - b.x, uz = t.z + Math.cos(a) * Rs * .5 - b.z, n = Math.hypot(ux, uz);
  b.vx = t.vx + ux / n * v; b.vy = t.vy; b.vz = t.vz + uz / n * v;
  eng.add(b); eng.refresh(); bio.update(0, eng);
  S.after ||= S.ts; S.wait = 5; S.ts = d / v / 3; follow(t); rig.td = visR(t) * 14;
  ui.log(`${b.name} in rotta di collisione con ${t.name}`);
}
