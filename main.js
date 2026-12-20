import * as THREE from 'three';
import { PhysicsEngine, makeBody, setNextId, orbitState, starProps } from './core/physicsEngine.js';
import { AstrobiologyEngine } from './core/astrobiologyEngine.js';
import { PRESETS } from './scene/solarSystemPreset.js';
import { CelestialRenderer, CameraRig, visR } from './scene/celestialRenderer.js';
import { ImpactVfx } from './scene/impactVfx.js';
import { ControlsManager } from './ui/controlsManager.js';
import { InputController } from './input/inputController.js';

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
function touch(b) { if (b.type === 'star') b.lum = b.m ** 3.5; eng.dirty = true; bio.update(0, eng); }
function newBody() {
  const st = eng.star; if (!st) return;
  const b = makeBody({ name: 'Mondo-' + eng.bodies.length, m: 3e-6, r: 6371, color: 0x55aa88, atm: { p: 1, n2: .78, o2: .21, co2: .0004, h2o: .01 }, mag: true, ...orbitState(st, 1.3 + Math.random() * 3, .05, 0, Math.random() * 6.28, st.m) });
  eng.add(b); bio.update(0, eng); select(b);
}
function loadPreset(key) {
  eng.clear(); bio.reset(); PRESETS[key].build().forEach(b => eng.add(b)); eng.refresh(); bio.update(0, eng); S.preset = key; select(null); rig.reset(); ui.log('Preset: ' + PRESETS[key].label);
}
function exportJson() {
  const j = { v: 1, time: eng.time, mode: eng.mode, ts: S.ts, scale: rend.mode, bodies: eng.bodies.map(({ ax, ay, az, dead, clim, H, ecc, ...o }) => o) };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(j)], { type: 'application/json' })); a.download = 'sandbox-sistema-solare.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function importJson(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const j = JSON.parse(fr.result); eng.clear(); bio.reset(); let mx = 0;
      for (const o of j.bodies) { mx = Math.max(mx, o.id || 0); eng.add(makeBody(o)); }
      setNextId(mx + 1); eng.time = j.time || 0; eng.mode = j.mode || 'nbody'; S.ts = j.ts || S.ts; rend.setScale(j.scale || 'log'); eng.refresh(); bio.update(0, eng); select(null); ui.sync(); ui.log('Scenario importato');
    } catch (e) { ui.log('File JSON non valido'); }
  };
  fr.readAsText(file);
}
const A = {
  orbit: (x, y) => rig.orbit(x, y), pan: (x, y) => rig.pan(x, y), zoom: f => rig.zoom(f),
  tap: (x, y) => S.spawn ? A.spawn(x, y) : select(rend.pick(x, y)),
  spawn: (x, y) => { const b = rend.pick(x, y) || S.sel; if (b) launch(b); },
  launch: () => { if (S.sel) launch(S.sel); }, togglePause: () => { S.paused = !S.paused; ui.sync(); }, resetCamera: () => rig.reset(), toggleMenu: () => ui.toggle(),
  focusIndex: n => { const b = list()[n]; if (b) { select(b); follow(b); } },
  cycle: d => { const L = list(); if (!L.length) return; const b = L[(L.indexOf(S.sel) + d + L.length) % L.length]; select(b); follow(b); },
  timeStep: d => { S.ts = Math.min(100, Math.max(1e-4, S.ts * (d > 0 ? 1.5 : 1 / 1.5))); ui.sync(); }
};
const ui = new ControlsManager(document.getElementById('ui'), { S, eng, rend, bio, presets: PRESETS, select, follow, launch, touch, newBody, loadPreset, exportJson, importJson, remove: b => { eng.remove(b); select(null); }, seed: (b, st) => { bio.seed(b, st); bio.update(0, eng); } });
const input = new InputController(canvas, A);
loadPreset('solar');

function fx(e) {
  let p = e.id != null ? rend.dp.get(e.id) : null;
  if (e.id != null) { const b = eng.get(e.id); e.r = b ? b.r : 6371; }
  if (!p) { p = new THREE.Vector3(); rend.disp({ x: e.x, y: e.y, z: e.z, test: true, parent: null }, p); }
  vfx.event(e, p); if (e.msg) ui.log(e.msg);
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
  vfx.update(dt); ui.tick(dt); rend.draw();
}
requestAnimationFrame(loop);
addEventListener('resize', () => rend.resize()); addEventListener('orientationchange', () => setTimeout(() => rend.resize(), 200));
document.addEventListener('gesturestart', e => e.preventDefault());
addEventListener('pagehide', () => { vfx.dispose(); rend.dispose(); });
