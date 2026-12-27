import { grow } from './physics.js';
import { KMS, MSUN, STAGES, density, starProps } from './physics.js';
const ME = 3.003e-6, TIPI = { star: 'Stella', planet: 'Pianeta', moon: 'Luna', comet: 'Cometa', asteroid: 'Asteroide', meteor: 'Meteora', debris: 'Detrito' };
const U = b => b.type === 'star' ? 1 : ME;
const rotX = (b, deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); for (const [p, q] of [['y', 'z'], ['vy', 'vz']]) { const u = b[p], w = b[q]; b[p] = u * c - w * s; b[q] = u * s + w * c; } };
const FIELDS = [
  ['Massa (M⊕ o M☉)', b => b.m / U(b), (b, v) => { grow(b, v * U(b)); }],
  ['Raggio km', b => b.r, (b, v) => { b.r = v; }],
  ['Densità g/cm³', b => density(b), (b, v) => { b.r = Math.cbrt(3 * b.m * MSUN / (4 * Math.PI * v * 1e3)) / 1e3; }],
  ['Albedo', b => b.albedo, (b, v) => { b.albedo = v; }],
  ['Pressione bar', b => b.atm.p, (b, v) => { b.atm.p = v; }],
  ['CO₂ %', b => b.atm.co2 * 100, (b, v) => { b.atm.co2 = v / 100; }],
  ['O₂ %', b => b.atm.o2 * 100, (b, v) => { b.atm.o2 = v / 100; }],
  ['N₂ %', b => b.atm.n2 * 100, (b, v) => { b.atm.n2 = v / 100; }],
  ['H₂O %', b => b.atm.h2o * 100, (b, v) => { b.atm.h2o = v / 100; }],
  ['x AU', b => b.x, (b, v) => { b.x = v; }], ['y AU', b => b.y, (b, v) => { b.y = v; }], ['z AU', b => b.z, (b, v) => { b.z = v; }],
  ['Velocità km/s', b => Math.hypot(b.vx, b.vy, b.vz) * KMS, (b, v) => { const s = Math.hypot(b.vx, b.vy, b.vz) || 1, k = v / KMS / s; b.vx *= k; b.vy *= k; b.vz *= k; }],
  ['Inclina di °', () => 0, rotX]
];
const FL = [['names', 'Nomi'], ['dist', 'Distanze'], ['fac', 'Fazioni e stato vita'], ['orbits', 'Tracciati orbitali'], ['pred', 'Predizione traiettoria'], ['hz', 'Zona abitabile'], ['grid', 'Griglia eclittica'], ['belt', 'Fascia asteroidi'], ['bio', 'Biosfera e rotte']];
const ts2v = ts => Math.round((Math.log10(Math.max(ts, 1e-4)) + 4) / 6 * 100), v2ts = v => v <= 0 ? 0 : 10 ** (v / 100 * 6 - 4);
const fmtTs = S => S.paused ? 'pausa' : S.ts < 1 ? `${(S.ts * 365.25).toFixed(1)} g/s` : `${S.ts.toFixed(1)} a/s`;

export class ControlsManager {
  constructor(root, C) {
    this.C = C; this.sel = null; this.t = 0; this.lines = []; const { S, rend, eng, bio } = C, $ = this.$ = s => root.querySelector(s);
    root.innerHTML = `<div class="bar"><button id="bm">☰</button><button id="bp">⏸</button><input id="bt" type="range" min="0" max="100" style="flex:1;min-width:70px"><span id="bs" style="min-width:68px"></span><button id="bw">☄</button><button id="bn">＋</button></div>
<div class="pnl hid" id="flt"></div><div class="pnl" id="log"></div>
<div class="pnl hid" id="ins"><div style="display:flex;justify-content:space-between;align-items:center"><b id="in"></b><button id="ix">✕</button></div><pre id="it" style="margin:4px 0;white-space:pre-wrap;font:inherit"></pre><div id="ib" style="display:flex;gap:6px;flex-wrap:wrap"></div><div id="ie" class="fld hid"></div></div>`;
    const opt = (o, sel) => Object.entries(o).map(([k, v]) => `<option value="${k}"${String(k) === String(sel) ? ' selected' : ''}>${v}</option>`).join('');
    $('#flt').innerHTML = FL.map(([k, l]) => `<label><input type="checkbox" data-k="${k}"${rend.f[k] ? ' checked' : ''}>${l}</label>`).join('') +
      `<select id="fs">${opt({ real: 'Reale (in scala)', log: 'Ingrandita (non in scala)' }, rend.mode)}</select><select id="fm">${opt({ nbody: 'True N-Body', rails: 'Orbital Rails' }, eng.mode)}</select>
<select id="fd">${opt({ 1: 'Risoluzione 1×', 1.5: 'Risoluzione 1.5×', 2: 'Risoluzione 2×' }, rend.dprCap)}</select><select id="fb">${opt({ 1e5: 'Vita lenta', 2e6: 'Vita normale', 2e7: 'Vita veloce' }, bio.accel)}</select>
<select id="fp">${opt(Object.fromEntries(Object.entries(C.presets).map(([k, v]) => [k, v.label])), S.preset)}</select><button id="fl">Carica preset</button><button id="fe">Esporta JSON</button><button id="fi">Importa JSON</button><input id="ff" type="file" accept="application/json" class="hid">`;
    $('#bm').onclick = () => this.toggle(); $('#bp').onclick = () => { S.paused = !S.paused; this.sync(); };
    $('#bt').oninput = e => { S.ts = v2ts(+e.target.value); this.sync(false); };
    $('#bw').onclick = () => { S.spawn = !S.spawn; this.sync(); }; $('#bn').onclick = () => C.newBody();
    $('#ix').onclick = () => C.select(null);
    $('#flt').onchange = e => {
      const t = e.target, k = t.dataset.k; if (k) { rend.f[k] = t.checked; return; }
      if (t.id === 'fs') rend.setScale(t.value); else if (t.id === 'fm') eng.mode = t.value; else if (t.id === 'fd') { rend.dprCap = +t.value; rend.resize(); } else if (t.id === 'fb') bio.accel = +t.value; else if (t.id === 'fp') S.preset = t.value;
      else if (t.id === 'ff' && t.files[0]) { C.importJson(t.files[0]); t.value = ''; }
    };
    $('#fl').onclick = () => C.loadPreset(S.preset); $('#fe').onclick = () => C.exportJson(); $('#fi').onclick = () => $('#ff').click();
    $('#ib').innerHTML = [['follow', 'Segui'], ['edit', 'Modifica'], ['launch', 'Lancia impatto'], ['life', '🌱 Vita'], ['civ', '🚀 Civiltà'], ['boom', '💥 Esplodi'], ['look', '🎨 Aspetto'], ['moon', '🌙 Luna'], ['circ', '⭕ Orbita circolare'], ['rings', '💫 Anelli'], ['heavy', 'Massa ×2'], ['light', 'Massa ÷2'], ['bh', '🕳 Collassa'], ['del', 'Elimina']].map(([a, l]) => `<button data-a="${a}">${l}</button>`).join('');
    $('#ib').onclick = e => {
      const a = e.target.dataset.a, b = this.sel; if (!a || !b) return;
      ({ follow: () => C.follow(b), edit: () => { $('#ie').classList.toggle('hid'); this.form(); }, launch: () => C.launch(b), life: () => C.seed(b, 1), civ: () => C.seed(b, 5), del: () => C.remove(b), boom: () => C.boom(b) }[a] || (() => C.act(a, b)))();
    };
    $('#ie').onchange = e => { const i = e.target.dataset.i, b = this.sel, v = parseFloat(e.target.value); if (i == null || !b || !isFinite(v)) return; FIELDS[i][2](b, v); C.touch(b); this.form(); };
    this.sync();
  }
  toggle() { this.$('#flt').classList.toggle('hid'); }
  sync(slider = true) {
    const { S } = this.C; this.$('#bp').textContent = S.paused ? '▶' : '⏸'; this.$('#bw').classList.toggle('on', S.spawn);
    if (slider) this.$('#bt').value = ts2v(S.ts); this.$('#bs').textContent = `${fmtTs(S)} · ${this.C.eng.time.toFixed(1)} a`;
  }
  log(msg) { this.lines.unshift(msg); this.lines.length = Math.min(this.lines.length, 30); this.$('#log').textContent = this.lines.slice(0, 8).join('\n'); }
  inspect(b) {
    this.sel = b; const $ = this.$; $('#ins').classList.toggle('hid', !b); if (!b) return;
    $('#in').textContent = b.name; $('#it').textContent = this.tel(b); $('#ie').classList.add('hid');
    $('#ib').querySelectorAll('button').forEach(x => { x.classList.toggle('hid', b.test && ['life', 'civ'].includes(x.dataset.a)); });
  }
  form() {
    const b = this.sel, el = this.$('#ie'); if (!b || el.classList.contains('hid')) return;
    el.innerHTML = FIELDS.map(([l, g], i) => `<label>${l}<input data-i="${i}" type="number" step="any" value="${+g(b).toPrecision(6)}"></label>`).join('');
  }
  tel(b) {
    const st = this.C.eng.star, c = b.clim, d = st ? Math.hypot(b.x - st.x, b.y - st.y, b.z - st.z) : 0, v = Math.hypot(b.vx, b.vy, b.vz) * KMS;
    let s = `${TIPI[b.type] || b.type} · ${b.type === 'star' ? b.m.toFixed(3) + ' M☉' : (b.m / ME).toFixed(3) + ' M⊕'} · R ${b.r.toFixed(0)} km · ρ ${b.m > 0 ? density(b).toFixed(2) : '—'} g/cm³\nDistanza dalla stella ${d.toFixed(3)} AU · v ${v.toFixed(1)} km/s`;
    if (b.type === 'star') s += `\nL ${b.lum.toFixed(3)} L☉ · T ${starProps(b.m).T.toFixed(0)} K`;
    else if (c) s += `\nGravità ${c.g.toFixed(1)} m/s² · T sup. ${(c.T - 273.15).toFixed(0)} °C · Teq ${(c.Teq - 273.15).toFixed(0)} °C · flusso ${c.S.toFixed(2)} S⊕\nAbitabilità ${(b.H * 100).toFixed(0)}% · Vita: ${STAGES[b.life.stage]} ${(b.life.prog * 100).toFixed(0)}%${b.colony ? ` · ${b.colony.fac}, pop. ${b.colony.pop.toFixed(1)}` : ''}`;
    return s;
  }
  tick(dt) {
    this.t += dt; if (this.t < .25) return; this.t = 0; this.sync(false);
    if (this.sel) this.$('#it').textContent = this.tel(this.sel);
  }
}

// Input unificato: Pointer Events (touch + mouse), tastiera e Gamepad API. Tutte le azioni passano per l'oggetto `A` fornito da main.js.
export class InputController {
  constructor(el, A) {
    this.el = el; this.A = A; this.p = new Map(); this.keys = new Set(); this.prev = [];
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e)); el.addEventListener('pointercancel', e => this.up(e));
    el.addEventListener('wheel', e => { e.preventDefault(); A.zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('lostpointercapture', e => this.p.delete(e.pointerId));
    el.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
    const reset = () => { this.p.clear(); this.keys.clear(); clearTimeout(this.lp); };
    addEventListener('blur', reset); document.addEventListener('visibilitychange', reset); addEventListener('touchcancel', reset);
    addEventListener('touchend', e => { if (!e.touches.length) this.p.clear(); });
    document.addEventListener('gesturestart', e => e.preventDefault());
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
  }
  pd() { const [a, b] = [...this.p.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
  down(e) {
    if (e.isPrimary) this.p.clear();
    try { this.el.setPointerCapture(e.pointerId); } catch {}
    this.p.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), b: e.button, moved: false, long: false });
    clearTimeout(this.lp);
    if (this.p.size === 1) this.lp = setTimeout(() => { const q = [...this.p.values()][0]; if (q && !q.moved && this.p.size === 1) { q.long = true; this.A.spawn(q.x, q.y); } }, 550); // pressione lunga = lancia meteorite
    if (this.p.size === 2) this.d0 = this.pd();
  }
  move(e) {
    const q = this.p.get(e.pointerId); if (!q) return;
    const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (Math.hypot(q.x - q.x0, q.y - q.y0) > 8) { q.moved = true; clearTimeout(this.lp); } if (!q.moved) return;
    if (this.p.size === 1) { if (q.b === 2 || q.b === 1 || e.shiftKey) this.A.pan(dx, dy); else this.A.orbit(dx * .006, dy * .006); }
    else { const d = this.pd(); this.A.zoom(this.d0 / d); this.d0 = d; this.A.pan(dx / 2, dy / 2); } // pinch = zoom, spostamento del baricentro = pan
  }
  up(e) {
    const q = this.p.get(e.pointerId); this.p.delete(e.pointerId); clearTimeout(this.lp); if (this.p.size === 2) this.d0 = this.pd();
    if (q && !q.moved && !q.long && this.p.size === 0 && performance.now() - q.t < 400) this.A.tap(q.x, q.y);
  }
  key(e, d) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if (e.ctrlKey || e.metaKey) return;
    d ? this.keys.add(e.code) : this.keys.delete(e.code); if (!d) return; const A = this.A;
    if (e.code === 'Space') { e.preventDefault(); A.togglePause(); } else if (e.code === 'KeyR') A.resetCamera(); else if (e.code === 'Tab') { e.preventDefault(); A.toggleMenu(); }
    else if (e.code === 'BracketLeft') A.timeStep(-1); else if (e.code === 'BracketRight') A.timeStep(1);
    else if (/^(Digit|Numpad)\d$/.test(e.code)) A.focusIndex(+e.code.slice(-1));
  }
  update(dt) {
    const k = this.keys, A = this.A, s = dt * 2, p = dt * 400;
    if (k.has('ArrowLeft')) A.orbit(-s, 0); if (k.has('ArrowRight')) A.orbit(s, 0); if (k.has('ArrowUp')) A.orbit(0, s); if (k.has('ArrowDown')) A.orbit(0, -s);
    if (k.has('KeyA')) A.pan(p, 0); if (k.has('KeyD')) A.pan(-p, 0); if (k.has('KeyW')) A.pan(0, p); if (k.has('KeyS')) A.pan(0, -p);
    if (k.has('Equal')) A.zoom(Math.exp(-dt * 2)); if (k.has('Minus')) A.zoom(Math.exp(dt * 2));
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!gp) return;
    const dz = v => Math.abs(v || 0) < .15 ? 0 : v, ax = gp.axes, bt = i => gp.buttons[i] ? gp.buttons[i].value : 0;
    A.orbit(dz(ax[0]) * dt * 2.2, dz(ax[1]) * dt * 2.2); A.pan(-dz(ax[2]) * dt * 500, -dz(ax[3]) * dt * 500); A.zoom(Math.exp((bt(6) - bt(7)) * dt * 2)); // stick = camera, grilletti = zoom
    const edge = i => bt(i) > .5 && !(this.prev[i] > .5);
    if (edge(0)) A.launch(); if (edge(1)) A.togglePause(); if (edge(2)) A.timeStep(-1); if (edge(3)) A.timeStep(1); if (edge(4)) A.cycle(-1); if (edge(5)) A.cycle(1); if (edge(9)) A.toggleMenu();
    this.prev = gp.buttons.map(b => b.value);
  }
}

