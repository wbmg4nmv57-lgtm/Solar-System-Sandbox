// Input unificato: Pointer Events (touch + mouse), tastiera e Gamepad API. Tutte le azioni passano per l'oggetto `A` fornito da main.js.
export class InputController {
  constructor(el, A) {
    this.el = el; this.A = A; this.p = new Map(); this.keys = new Set(); this.prev = [];
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e)); el.addEventListener('pointercancel', e => this.up(e));
    el.addEventListener('wheel', e => { e.preventDefault(); A.zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
  }
  pd() { const [a, b] = [...this.p.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
  down(e) {
    this.el.setPointerCapture(e.pointerId);
    this.p.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), b: e.button, moved: false, long: false });
    clearTimeout(this.lp);
    if (this.p.size === 1) this.lp = setTimeout(() => { const q = [...this.p.values()][0]; if (q && !q.moved && this.p.size === 1) { q.long = true; this.A.spawn(q.x, q.y); } }, 550); // pressione lunga = lancia meteorite
    if (this.p.size === 2) this.d0 = this.pd();
  }
  move(e) {
    const q = this.p.get(e.pointerId); if (!q) return;
    const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (Math.hypot(q.x - q.x0, q.y - q.y0) > 8) { q.moved = true; clearTimeout(this.lp); } if (!q.moved) return;
    if (this.p.size === 1) { if (q.b === 2 || e.shiftKey) this.A.pan(dx, dy); else this.A.orbit(dx * .006, dy * .006); }
    else if (this.p.size === 2) { const d = this.pd(); this.A.zoom(this.d0 / d); this.d0 = d; this.A.pan(dx / 2, dy / 2); } // pinch = zoom, spostamento del baricentro = pan
  }
  up(e) {
    const q = this.p.get(e.pointerId); this.p.delete(e.pointerId); clearTimeout(this.lp);
    if (q && !q.moved && !q.long && this.p.size === 0 && performance.now() - q.t < 400) this.A.tap(q.x, q.y);
  }
  key(e, d) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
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
