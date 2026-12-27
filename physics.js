
// Unità interne: distanze in AU, tempo in anni, masse in masse solari (M☉).
// Dalla 3ª legge di Keplero (a = 1 AU, T = 1 anno, M = 1 M☉) segue G = 4π² AU³ M☉⁻¹ anno⁻².
export const G = 4 * Math.PI ** 2;
export const GK = { v: 1 };
export const KM_AU = 1 / 1.495978707e8, MSUN = 1.98847e30, KMS = 4.74047; // 1 AU/anno = 4.74047 km/s
let _id = 1;
export const setNextId = n => { _id = Math.max(_id, n); };

export function makeBody(o = {}) {
  const b = Object.assign({ id: _id++, name: 'Corpo', type: 'planet', m: 0, r: 1000, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, color: 0x888888, albedo: .3, parent: null, test: false, mag: false, lum: 0, colony: null }, o);
  b.atm = Object.assign({ p: 0, n2: 0, o2: 0, co2: 0, h2o: 0 }, o.atm);
  b.life = Object.assign({ stage: 0, prog: 0, fac: null }, o.life);
  return b;
}
export const density = b => b.m * MSUN / (4 / 3 * Math.PI * (b.r * 1e3) ** 3) / 1e3; // ρ = M / (4/3 π R³), in g/cm³
// Relazioni empiriche della sequenza principale: R ∝ M^0.8, L ∝ M^3.5, T ∝ (L/R²)^¼ ∝ M^0.475
// sequenza principale: relazioni massa-luminosità e massa-raggio; T da Stefan-Boltzmann
export const starProps = m => { const lum = m < .43 ? .23 * m ** 2.3 : m < 2 ? m ** 4 : m < 55 ? 1.4 * m ** 3.5 : 32000 * m, R = m < .08 ? .104 : m < 1 ? m ** .88 : m ** .57; return { r: 696340 * R, lum, T: 5772 * (lum / (R * R)) ** .25 }; };
// massa-raggio dei pianeti (Chen & Kipping 2017), in raggi terrestri
const relR = m => { const e = m / 3.003e-6; return e < 2.04 ? 1.008 * e ** .279 : e < 131.6 ? .808 * e ** .589 : 17.74 * e ** -.044; };
export function grow(b, M) {
  const old = b.m; b.m = M;
  if (b.type === 'star') { if (b.bh) b.r = 2.953 * M; else if (b.wd) b.r *= Math.cbrt(old / M); else if (!b.ns) Object.assign(b, starProps(M)); }
  else if (M >= .08) { b.type = 'star'; b.parent = null; b.color = 0xff7a55; Object.assign(b, starProps(M)); }
  else if (old > 0) b.r *= relR(M) / relR(old);
}

// Stato (posizione, velocità) al pericentro. Dalla vis-viva v² = GM(2/r − 1/a), con r = a(1−e): v = √(GM(1+e)/(a(1−e)))
export function orbitState(par, a, e, inc, th, Mc) {
  const q = a * (1 - e), v = Math.sqrt(G * Mc * (1 + e) / q), c = Math.cos(th), s = Math.sin(th);
  const ci = Math.cos(inc * Math.PI / 180), si = Math.sin(inc * Math.PI / 180), rot = u => [u[0], u[1] * ci - u[2] * si, u[1] * si + u[2] * ci];
  const p = rot([q * c, 0, q * s]), w = rot([-v * s, 0, v * c]);
  return { x: par.x + p[0], y: par.y + p[1], z: par.z + p[2], vx: par.vx + w[0], vy: par.vy + w[1], vz: par.vz + w[2] };
}
// Vettore eccentricità e = (v × h)/μ − r̂ e semiasse maggiore dall'energia specifica ε = v²/2 − μ/r, a = −μ/2ε
export function orbitEcc(b, par) {
  const rx = b.x - par.x, ry = b.y - par.y, rz = b.z - par.z, vx = b.vx - par.vx, vy = b.vy - par.vy, vz = b.vz - par.vz, mu = G * (par.m + b.m);
  const hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx, r = Math.hypot(rx, ry, rz) || 1e-9;
  const ex = (vy * hz - vz * hy) / mu - rx / r, ey = (vz * hx - vx * hz) / mu - ry / r, ez = (vx * hy - vy * hx) / mu - rz / r;
  const en = (vx * vx + vy * vy + vz * vz) / 2 - mu / r;
  return { e: Math.hypot(ex, ey, ez), a: en < 0 ? -mu / (2 * en) : Infinity, r };
}
// Accelerazione newtoniana con softening ε: a_i = G Σ m_j (r_j − r_i) / (|r_ij|² + ε²)^(3/2)
function accel(A, S, e2) {
  for (const b of A) {
    let ax = 0, ay = 0, az = 0;
    for (const s of S) {
      if (s === b) continue;
      const dx = s.x - b.x, dy = s.y - b.y, dz = s.z - b.z, d2 = dx * dx + dy * dy + dz * dz + e2, f = s.m / (d2 * Math.sqrt(d2));
      ax += dx * f; ay += dy * f; az += dz * f;
    }
    b.ax = ax * G * GK.v; b.ay = ay * G * GK.v; b.az = az * G * GK.v;
  }
}
const rnd = Math.random;
const unit = () => { const u = rnd() * 2 - 1, t = rnd() * 6.2832, s = Math.sqrt(1 - u * u); return [s * Math.cos(t), u, s * Math.sin(t)]; };

export class PhysicsEngine {
  constructor() { Object.assign(this, { bodies: [], events: [], src: [], mode: 'nbody', time: 0, soft: 1e-5, hitK: 1, maxSub: 500, dtMax: 1.2e-4, maxBodies: 450, dirty: true }); }
  add(b) { this.bodies.push(b); this.dirty = true; return b; }
  remove(b) { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); b.dead = true; this.dirty = true; }
  clear() { this.bodies.forEach(b => { b.dead = true; }); this.bodies.length = 0; this.dirty = true; this.time = 0; }
  get(id) { return this.bodies.find(b => b.id === id); }
  get star() { let s = null; for (const b of this.bodies) if (b.type === 'star' && (!s || b.m > s.m)) s = b; return s; }
  refresh() { this.src = this.bodies.filter(b => !b.test && b.m > 0); this.dirty = false; } // le particelle di prova non generano gravità
  ev(type, p, msg, r = 0) { this.events.push({ type, x: p.x, y: p.y, z: p.z, r, msg }); }

  // Sub-stepping: dt viene diviso in n passi ≤ dtMax; integratore Velocity Verlet (kick-drift-kick), simplettico e di 2° ordine.
  step(dt) {
    if (this.dirty) this.refresh();
    if (this.mode === 'rails') { this.rails(dt); this.time += dt; this.collide(dt); this.cull(); return; }
    const n = Math.min(this.maxSub, Math.ceil(dt / this.dtMax)), h = dt / n, e2 = this.soft ** 2;
    accel(this.bodies, this.src, e2);
    for (let s = 0; s < n; s++) {
      this.guide();
      for (const b of this.bodies) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; b.vz += b.az * h / 2; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; }
      accel(this.bodies, this.src, e2);
      for (const b of this.bodies) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; b.vz += b.az * h / 2; }
      this.time += h;
      if (this.collide(h)) { if (this.dirty) this.refresh(); accel(this.bodies, this.src, e2); }
    }
    this.roche(dt); this.cull();
  }
  // Guida d'impatto: la meteora conserva il modulo della velocità relativa e punta al bersaglio (compensa le maree solari).
  guide() {
    for (const b of this.bodies) {
      if (!b.aim) continue;
      const t = this.get(b.aim); if (!t) { b.aim = null; continue; }
      const dx = t.x - b.x, dy = t.y - b.y, dz = t.z - b.z, d = Math.hypot(dx, dy, dz) || 1e-12;
      b.vx = t.vx + dx / d * b.vi; b.vy = t.vy + dy / d * b.vi; b.vz = t.vz + dz / d * b.vi;
    }
  }
  // Orbital Rails: ogni corpo ruota attorno al padre (o alla stella) con ω = √(G(M+m)/r³) attorno all'asse del momento angolare h = r × v (formula di Rodrigues).
  rails(dt) {
    const star = this.star; if (!star) return;
    const order = [...this.bodies.filter(b => b.type !== 'star' && !b.parent), ...this.bodies.filter(b => b.parent)];
    this.guide();
    for (const b of order) {
      if (b.aim) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; continue; }
      const P = (b.parent && this.get(b.parent)) || star; if (P === b) continue;
      const rx = b.x - P.x, ry = b.y - P.y, rz = b.z - P.z, vx = b.vx - P.vx, vy = b.vy - P.vy, vz = b.vz - P.vz;
      let kx = ry * vz - rz * vy, ky = rz * vx - rx * vz, kz = rx * vy - ry * vx; const hm = Math.hypot(kx, ky, kz); if (hm < 1e-14) continue;
      kx /= hm; ky /= hm; kz /= hm;
      const r = Math.hypot(rx, ry, rz), th = Math.sqrt(G * (P.m + b.m) / (r * r * r)) * dt, c = Math.cos(th), s = Math.sin(th);
      const rot = (ux, uy, uz) => { const d = kx * ux + ky * uy + kz * uz; return [ux * c + (ky * uz - kz * uy) * s + kx * d * (1 - c), uy * c + (kz * ux - kx * uz) * s + ky * d * (1 - c), uz * c + (kx * uy - ky * ux) * s + kz * d * (1 - c)]; };
      const p = rot(rx, ry, rz), w = rot(vx, vy, vz);
      b.x = P.x + p[0]; b.y = P.y + p[1]; b.z = P.z + p[2]; b.vx = P.vx + w[0]; b.vy = P.vy + w[1]; b.vz = P.vz + w[2];
    }
  }
  // Test di collisione "swept": distanza minima del moto relativo lineare nell'ultimo passo, d(s) = |d + Δv·s|, s ∈ [−h, 0].
  collide(h) {
    const B = this.bodies; let hit = false;
    for (let i = 0; i < B.length; i++) {
      const a = B[i]; if (a.dead) continue;
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j]; if (b.dead || (a.test && b.test)) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, ux = b.vx - a.vx, uy = b.vy - a.vy, uz = b.vz - a.vz, vv = ux * ux + uy * uy + uz * uz;
        let s = vv > 0 ? -(dx * ux + dy * uy + dz * uz) / vv : 0; s = Math.max(-h, Math.min(0, s));
        const cx = dx + ux * s, cy = dy + uy * s, cz = dz + uz * s, R = (a.r + b.r) * KM_AU * this.hitK;
        if (cx * cx + cy * cy + cz * cz < R * R) { this.resolve(a, b); hit = true; if (a.dead) break; }
      }
    }
    return hit;
  }
  absorb(big, sm) { // fusione anelastica: conservazione della quantità di moto, raggio da somma dei volumi
    const M = big.m + sm.m;
    if (sm.m > 0) for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) big[k] = (big.m * big[k] + sm.m * sm[k]) / M;
    grow(big, M);
  }
  debris(x, y, z, vx, vy, vz, color) {
    if (this.bodies.length > this.maxBodies) { const o = this.bodies.find(b => b.type === 'debris'); if (o) this.remove(o); else return; }
    this.add(makeBody({ name: 'Detrito', type: 'debris', test: true, r: 30, color, x, y, z, vx, vy, vz }));
  }
  scatter(c, big, n, spd, color) {
    n = Math.round(n * (this.dk ?? 1)); // detriti espulsi appena fuori dal raggio di contatto
    const off = big.r * KM_AU * this.hitK * 1.6;
    for (let i = 0; i < n; i++) { const u = unit(), s = spd * (.4 + rnd()); this.debris(c.x + u[0] * off, c.y + u[1] * off, c.z + u[2] * off, c.vx + u[0] * s, c.vy + u[1] * s, c.vz + u[2] * s, color); }
  }
  resolve(a, b) {
    if (a.fluid || b.fluid) return;
    const big = a.m >= b.m ? a : b, sm = big === a ? b : a, ratio = big.m > 0 ? sm.m / big.m : 0;
    const vrel = Math.hypot(sm.vx - big.vx, sm.vy - big.vy, sm.vz - big.vz);
    const vesc = Math.sqrt(2 * G * (big.m + sm.m) / ((big.r + sm.r) * KM_AU)); // velocità di fuga al contatto: √(2G(M+m)/(R+r))
    const P = { x: sm.x, y: sm.y, z: sm.z }, bn = big.name, sn = sm.name;
    const d = ['x', 'y', 'z'].map(k => sm[k] - big[k]), u = ['vx', 'vy', 'vz'].map(k => sm[k] - big[k]), D = Math.hypot(...d) || 1e-12;
    const sin = Math.hypot(d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]) / (D * vrel || 1);
    if (this.fluid?.(big, sm, vrel / vesc, Math.asin(Math.min(1, sin)) * 57.3, d, u)) return;
    // urto di striscio (hit-and-run): i due corpi si separano
    if (big.type !== 'star' && ratio > .05 && vrel > 1.2 * vesc && sin > big.r / (big.r + sm.r)) {
      const k = (big.r + sm.r) * KM_AU * this.hitK * 1.08 / D, dot = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (D * D);
      ['x', 'y', 'z'].forEach((c, i) => { sm[c] = big[c] + d[i] * k; const nu = (u[i] - (dot < 0 ? 1.6 * dot * d[i] : 0)) * .9, Ms = big.m + sm.m, V = (big.m * big['v' + c] + sm.m * sm['v' + c]) / Ms; sm['v' + c] = V + nu * big.m / Ms; big['v' + c] = V - nu * sm.m / Ms; });
      this.scatter(sm, big, 10, vrel * .15, sm.color); this.ev('collision', P, `Urto di striscio: ${bn} + ${sn}`, big.r); return;
    }
    // legge di distruzione (Leinhardt & Stewart): frazione di massa del residuo maggiore
    const Mt = big.m + sm.m, Q = .5 * big.m * sm.m / Mt ** 2 * (vrel * 4740.47) ** 2, RC = Math.cbrt(3 * Mt * MSUN / (4000 * Math.PI));
    const q = Q / (1.9 * .8 * Math.PI * 1000 * 6.674e-11 * RC * RC * (this.frag ?? 1.5) / 1.5), lr = q < 1.8 ? 1 - .5 * q : .1 * (q / 1.8) ** -1.5;
    if (big.type === 'star' && sm.type === 'star') {
      const M = big.m + sm.m; this.absorb(big, sm);
      if (M > 8) { // supernova: collasso del nucleo, resto compatto di 1.4 M☉ (limite di Chandrasekhar); la perdita di massa libera i pianeti
        Object.assign(big, { m: 1.4, r: 12, lum: .001, color: 0xaaccff }); big.name += ' (resto)';
        for (const o of [...this.bodies]) {
          if (o === big) continue; const d = Math.hypot(o.x - big.x, o.y - big.y, o.z - big.z);
          if (o.test && d < 5) this.remove(o); else if (!o.test && d < 15) { o.life.stage = 0; o.life.prog = 0; o.colony = null; o.atm.p *= .1; }
        }
        this.ev('supernova', P, `Supernova: ${bn} + ${sn}`, 1e6);
      } else { const p = big.bh ? { r: big.r, lum: 0 } : starProps(M); big.r = p.r; big.lum = p.lum; this.ev('merge', P, `Fusione stellare: ${bn} + ${sn} → ${M.toFixed(2)} M☉`, big.r); }
      this.remove(sm); return;
    }
    if (big.type === 'star') { this.absorb(big, sm); this.remove(sm); if (!sm.test) this.ev('engulf', P, `${sn} inghiottito da ${bn}`, big.r); return; }
    if (ratio > .05 && lr < .9) { // frammentazione: impatto veloce tra masse confrontabili
      const M = big.m + sm.m, c = {}; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) c[k] = (big[k] * big.m + sm[k] * sm.m) / M;
      grow(big, M * lr); Object.assign(big, c); if (!big.name.includes('resto')) big.name += ' (resto)';
      big.life = { stage: 0, prog: 0, fac: null }; big.colony = null; big.atm.p = 0;
      this.scatter(c, big, 24, vrel * .4, big.color); this.remove(sm); this.ev('fragment', P, `Frammentazione: ${bn} × ${sn}`, big.r); return;
    }
    if (ratio > .05) { // accrescimento con anello di detriti
      this.absorb(big, sm); this.scatter(big, big, 14, vesc * .3, big.color); this.remove(sm);
      big.life.stage = 0; big.life.prog = 0; big.colony = null; this.ev('collision', P, `Collisione planetaria: ${bn} + ${sn}`, big.r); return;
    }
    this.absorb(big, sm); this.remove(sm); // impatto di un corpo piccolo
    const L = big.life; L.stage = Math.max(0, L.stage - (ratio > 1e-3 ? 3 : ratio > 1e-6 ? 1 : 0)); L.prog *= .8;
    if (big.colony) big.colony.pop -= .15;
    if (sm.type !== 'debris') this.ev('impact', P, `Impatto: ${sn} su ${bn}`, big.r);
  }
  // Limite di Roche (fluido): d = 2.44 R_M (ρ_M/ρ_m)^(1/3). Sotto il limite la marea disgrega il corpo minore (o, tra stelle, trasferisce massa).
  roche(dt) {
    if (this.noRoche) return;
    const S = this.src;
    for (const big of S) for (const sm of S) {
      if (sm.fluid || big.fluid || sm.m >= big.m || big.dead || sm.dead || sm.r <= 0) continue;
      const d = Math.hypot(sm.x - big.x, sm.y - big.y, sm.z - big.z); if (d > .2) continue;
      if (d >= 2.44 * big.r * KM_AU * Math.cbrt(density(big) / density(sm))) continue;
      if (big.type !== 'star') { // tra pianeti: un passaggio veloce o in rotta di collisione non ha il tempo di sbriciolarsi
        const mu = G * GK.v * (big.m + sm.m), p = [sm.x - big.x, sm.y - big.y, sm.z - big.z], u = [sm.vx - big.vx, sm.vy - big.vy, sm.vz - big.vz], eps = (u[0] ** 2 + u[1] ** 2 + u[2] ** 2) / 2 - mu / d;
        const h2 = (p[1] * u[2] - p[2] * u[1]) ** 2 + (p[2] * u[0] - p[0] * u[2]) ** 2 + (p[0] * u[1] - p[1] * u[0]) ** 2;
        if (eps >= 0 || h2 / (mu * (1 + Math.sqrt(Math.max(0, 1 + 2 * eps * h2 / mu ** 2)))) < (big.r + sm.r) * KM_AU * this.hitK) continue;
      }
      if (big.type === 'star' && sm.type === 'star') {
        const dm = sm.m * Math.min(.3, 2 * dt); big.m += dm; sm.m -= dm;
        for (const s of [big, sm]) { const p = starProps(s.m); s.r = p.r; s.lum = p.lum; }
        if (this.time - (this.lt || -1) > .05) { this.lt = this.time; this.ev('transfer', sm, `Trasferimento di massa ${sm.name} → ${big.name}`, big.r); }
      } else if (sm.type !== 'star') { this.disrupt(big, sm, d); this.ev('roche', sm, `${sm.name} oltre il limite di Roche di ${big.name}`, big.r); }
    }
  }
  disrupt(big, sm, d) { // anello di detriti su orbita circolare, v = √(GM/d)
    const rx = sm.x - big.x, ry = sm.y - big.y, rz = sm.z - big.z, vx = sm.vx - big.vx, vy = sm.vy - big.vy, vz = sm.vz - big.vz;
    let hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx; const hm = Math.hypot(hx, hy, hz) || 1; hx /= hm; hy /= hm; hz /= hm;
    const u = [rx / d, ry / d, rz / d], w = [hy * u[2] - hz * u[1], hz * u[0] - hx * u[2], hx * u[1] - hy * u[0]], vc = Math.sqrt(G * big.m / d);
    for (let i = 0; i < 28; i++) {
      const t = i / 28 * 6.2832, c = Math.cos(t), s = Math.sin(t);
      this.debris(big.x + d * (c * u[0] + s * w[0]), big.y + d * (c * u[1] + s * w[1]), big.z + d * (c * u[2] + s * w[2]), big.vx + vc * (c * w[0] - s * u[0]), big.vy + vc * (c * w[1] - s * u[1]), big.vz + vc * (c * w[2] - s * u[2]), sm.color);
    }
    this.remove(sm);
  }
  cull() { // espulsione di corpi fuggiti o con valori non finiti
    for (const b of [...this.bodies]) {
      const d = Math.hypot(b.x, b.y, b.z);
      if (!isFinite(d) || d > (b.test ? 400 : 3000)) { this.remove(b); if (!b.test) this.events.push({ type: 'escape', x: 0, y: 0, z: 0, r: 0, msg: `${b.name} espulso dal sistema` }); }
    }
  }
  // Predizione: integra una copia di stelle e pianeti per un periodo orbitale e restituisce la traiettoria assoluta del corpo.
  predict(b, n = 360) {
    const par = b.parent ? null : this.star; if (!par || b === par) return [];
    const o = orbitEcc(b, par), T = 2 * Math.PI * Math.sqrt((isFinite(o.a) ? o.a : o.r) ** 3 / (G * par.m));
    const cp = s => ({ x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, m: s.m }), P = this.src.filter(s => !s.parent && s !== b).map(cp), q = cp(b); P.push(q);
    const S = P.filter(p => p.m > 0), steps = Math.min(5000, Math.max(n, Math.ceil(T / .002))), h = T / steps, ev = Math.ceil(steps / n), out = [], e2 = this.soft ** 2;
    accel(P, S, e2);
    for (let i = 0; i < steps; i++) {
      for (const p of P) { p.vx += p.ax * h / 2; p.vy += p.ay * h / 2; p.vz += p.az * h / 2; p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h; }
      accel(P, S, e2);
      for (const p of P) { p.vx += p.ax * h / 2; p.vy += p.ay * h / 2; p.vz += p.az * h / 2; }
      if (i % ev === 0) out.push({ x: q.x, y: q.y, z: q.z });
    }
    return out;
  }
}

export const STAGES = ['Nessuna', 'Microbica', 'Pluricellulare', 'Senziente', 'Industriale', 'Esplorazione Spaziale'];
const YRS = [4e6, 2e7, 1e7, 4e6, 3e6]; // anni "biologici" necessari per salire di stadio con abitabilità = 1
const M_E = 3.003e-6, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const facColor = f => { let h = 0; for (const c of String(f || 'x')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h},80%,60%)`; };
export const isRocky = b => b.type !== 'star' && !b.test && b.r < 15000 && density(b) > 2.5;

// Zona abitabile: flusso di soglia S_in = 1.1 (serra incontrollata) e S_out = 0.36 (serra massimo), in unità del flusso solare sulla Terra.
// La distanza segue d = √(L(1−A)/(0.7·S_eff)): l'albedo A sposta i confini rispetto al riferimento A = 0.3.
export function habitableZone(st, alb = .3) { const k = Math.sqrt(st.lum * (1 - alb) / .7); return { inner: k / Math.sqrt(1.1), outer: k / Math.sqrt(.36) }; }

export function climate(b, stars) {
  let S = 0; for (const s of stars) S += s.lum * (1 - .6 * (s.dyson || 0)) / ((dist(s, b) ** 2) || 1e-12);  // flusso stellare ∝ L/d²
  const Teq = 278.6 * (S * (1 - b.albedo)) ** .25;                              // T di equilibrio: 278.6 K · [S(1−A)]^¼
  const a = b.atm, t0 = a.p * (.55 + 60 * a.co2 + 25 * a.h2o), tau = t0 / (1 + t0 / 200); // spessore ottico serra (saturante)
  return { S, Teq, T: Teq * (1 + .75 * tau) ** .25, g: 9.81 * (b.m / M_E) / (b.r / 6371) ** 2 }; // atmosfera grigia; g = GM/R² in unità terrestri
}
// Indice di abitabilità 0..1 = prodotto di fattori (temperatura, pressione, acqua, composizione, campo magnetico, stabilità orbitale)
export function habitability(b, c, e) {
  if (!isRocky(b)) return 0; const a = b.atm;
  const fT = Math.exp(-(((c.T - 288) / 32) ** 2));
  const fP = a.p > 0 ? Math.exp(-(Math.log(a.p) ** 2) / (2 * 1.8 ** 2)) : 0;
  const fW = Math.min(1, a.h2o * 100);
  const fC = Math.exp(-3 * a.co2) * (a.n2 + a.o2 > .5 ? 1 : .4);
  return fT * fP * fW * fC * (b.mag ? 1 : .5) * Math.max(0, 1 - 1.6 * e);
}

export class AstrobiologyEngine {
  constructor() { this.accel = 2e6; this.fleets = []; this.wars = []; this.events = []; } // accel = anni biologici per anno simulato
  reset() { this.fleets.length = 0; this.wars.length = 0; }
  ev(type, msg, b) { this.events.push({ type, msg, id: b && b.id }); }
  seed(b, stage = 1, fac = null) { b.life.stage = stage; b.life.prog = 0; if (stage >= 3) b.life.fac = fac || b.name; this.civ(b); }
  civ(b) { if (b.life.stage >= 4 && !b.colony) b.colony = { fac: b.life.fac || b.name, pop: 4, from: null, cool: 1.2e6 }; }

  update(dt, eng) {
    const stars = eng.src.filter(s => s.type === 'star'), star = eng.star, bio = dt * this.accel;
    for (const b of eng.bodies) {
      if (b.test || b.type === 'star') { b.H = 0; continue; }
      const par = (b.parent && eng.get(b.parent)) || star;
      b.ecc = par ? orbitEcc(b, par).e : 0; b.clim = climate(b, stars); b.H = habitability(b, b.clim, b.ecc);
      const L = b.life;
      if (L.stage < 5 && b.H > .3) { // progressione: il tempo per stadio scala come 1/H
        L.prog += bio * b.H / YRS[L.stage];
        if (L.prog >= 1) { L.stage++; L.prog = 0; if (L.stage >= 3 && !L.fac) L.fac = b.name; this.civ(b); this.ev('life', `${b.name}: ${STAGES[L.stage]}`, b); }
      } else if (L.stage > 0 && L.stage < 4 && b.H < .05) { // estinzione graduale in ambiente ostile
        L.prog -= bio * .5 / YRS[L.stage - 1];
        if (L.prog < 0) { L.stage--; L.prog = .9; this.ev('life', `${b.name}: estinzione parziale (${STAGES[L.stage]})`, b); }
      }
      const c = b.colony; if (!c) continue;
      if (c.pop <= 0) { b.colony = null; this.ev('collapse', `Collasso demografico su ${b.name}`, b); continue; }
      c.pop = Math.min(10, c.pop + bio * 4e-7);
      if (L.stage >= 5 || c.from) this.terraform(b, bio);
      if ((L.stage >= 5 || c.from) && c.pop >= 3) { c.cool = (c.cool ?? 1.2e6) - bio; if (c.cool <= 0) { c.cool = 1.2e6; this.expand(b, eng); } }
    }
    for (const f of this.fleets) f.t += dt;
    for (let i = this.fleets.length - 1; i >= 0; i--) {
      const f = this.fleets[i], to = eng.get(f.to); if (!to) { this.fleets.splice(i, 1); continue; } if (f.t < f.dur) continue;
      this.fleets.splice(i, 1);
      if (!to.colony) { to.colony = { fac: f.fac, pop: 1, from: f.from, cool: 1.2e6 }; this.ev('colony', `${f.fac} colonizza ${to.name}`, to); }
      else if (to.colony.fac !== f.fac) {
        if (!this.wars.some(w => w.to === to.id && w.atk === f.fac)) this.wars.push({ atk: f.fac, def: to.colony.fac, to: to.id, from: f.from, t: 0 });
        this.ev('war', `Guerra: ${f.fac} attacca ${to.colony.fac} su ${to.name}`, to);
      }
    }
    this.warsStep(bio, eng);
  }
  // Terraformazione: l'atmosfera dei mondi colonizzati converge esponenzialmente verso valori terrestri
  terraform(b, bio) {
    if (!isRocky(b)) return; const k = Math.min(.5, bio * 3e-7), a = b.atm;
    a.p += (1 - a.p) * k; a.n2 += (.78 - a.n2) * k; a.o2 += (.21 - a.o2) * k; a.co2 += (.0004 - a.co2) * k; a.h2o += (.01 - a.h2o) * k; b.albedo += (.3 - b.albedo) * k;
  }
  expand(b, eng) {
    const c = b.colony; let best = null, bs = -1;
    for (const t of eng.bodies) {
      if (t === b || t.test || !isRocky(t) || (t.colony && t.colony.fac === c.fac) || this.fleets.some(f => f.to === t.id && f.fac === c.fac)) continue;
      const s = (t.H || 0) * 2 + 1 / (dist(b, t) + .3) + (t.colony ? .5 : 0); // preferisce mondi abitabili, vicini e contesi
      if (s > bs) { bs = s; best = t; }
    }
    if (!best) return;
    this.fleets.push({ from: b.id, to: best.id, fac: c.fac, t: 0, dur: Math.max(.05, dist(b, best) / 6) }); // crociera a 6 AU/anno
    this.ev('fleet', `${c.fac}: flotta ${b.name} → ${best.name}`, b);
  }
  warsStep(bio, eng) {
    for (let i = this.wars.length - 1; i >= 0; i--) {
      const w = this.wars[i], t = eng.get(w.to);
      if (!t || !t.colony) { this.wars.splice(i, 1); continue; }
      w.t += bio; if (w.t < 3e5) continue; w.t = 0;
      this.events.push({ type: 'bombard', msg: '', id: t.id });
      if (Math.random() < .12) { this.wars.splice(i, 1); this.ev('truce', `Tregua su ${t.name}: ${w.atk} e ${w.def}`, t); continue; }
      let atk = 0; for (const b of eng.bodies) if (b.colony && b.colony.fac === w.atk) atk += b.colony.pop; // forza ∝ popolazione totale, difensore ×1.5
      if (Math.random() < atk / (atk + t.colony.pop * 1.5)) t.colony.pop -= 1.2 + Math.random();
      else { const s = eng.get(w.from); if (s && s.colony) s.colony.pop -= .8; }
      if (t.colony.pop <= 0) {
        this.wars.splice(i, 1);
        if (Math.random() < .6) { t.colony = { fac: w.atk, pop: 1, from: w.from, cool: 1.2e6 }; this.ev('absorb', `${t.name} assorbito da ${w.atk}`, t); }
        else { t.colony = null; t.life.stage = Math.min(t.life.stage, 3); this.ev('collapse', `Collasso demografico su ${t.name}`, t); }
      }
    }
  }
}

const ME = 3.003e-6; // massa terrestre in M☉
const rng = (s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)(12345); // PRNG deterministico
const AT = { earth: { p: 1, n2: .78, o2: .21, co2: .0004, h2o: .01 }, venus: { p: 92, n2: .035, co2: .965 }, mars: { p: .006, n2: .03, co2: .95 }, titan: { p: 1.45, n2: .95 }, gas: { p: 1000 } };
const star = (name, m, o = {}) => { const p = starProps(m); return makeBody({ name, type: 'star', m, r: p.r, lum: p.lum, color: 0xfff1c0, ...o }); };
// Corpo in orbita attorno a `par` (velocità relativa al padre; Mc = massa centrale, default quella del padre)
const body = (par, name, type, a, e, inc, m, r, color, alb, o = {}, Mc = par.m) =>
  makeBody({ name, type, m, r, color, albedo: alb, parent: type === 'moon' ? par.id : null, ...orbitState(par, a, e, inc, rng() * 6.283, Mc + m), ...o });

export function solar() {
  const sun = star('Sole', 1), out = [sun];
  const P = (n, a, e, i, m, r, c, al, o) => { const b = body(sun, n, 'planet', a, e, i, m, r, c, al, o); out.push(b); return b; };
  const M = (par, n, a, m, r, c) => out.push(body(par, n, 'moon', a, 0, 0, m, r, c, .15));
  P('Mercurio', .387, .2056, 7, 1.66e-7, 2440, 0x9a8f86, .088);
  P('Venere', .723, .0068, 3.39, 2.448e-6, 6052, 0xe0c27a, .76, { atm: AT.venus });
  const ea = P('Terra', 1, .0167, 0, ME, 6371, 0x3b6fd8, .3, { atm: AT.earth, mag: true, life: { stage: 4, fac: 'Terra' }, colony: { fac: 'Terra', pop: 8, from: null, cool: 1.2e6 } });
  M(ea, 'Luna', .00257, 3.694e-8, 1737, 0xbbbbbb);
  P('Marte', 1.524, .0934, 1.85, 3.227e-7, 3390, 0xc1583a, .25, { atm: AT.mars });
  const ju = P('Giove', 5.203, .0489, 1.3, 9.546e-4, 69911, 0xd2a679, .5, { atm: AT.gas, mag: true, band: 1 });
  M(ju, 'Io', .00282, 4.49e-8, 1822, 0xe8d88a); M(ju, 'Europa', .00448, 2.41e-8, 1561, 0xd8cfc0); M(ju, 'Ganimede', .00716, 7.45e-8, 2634, 0xa09484); M(ju, 'Callisto', .01259, 5.4e-8, 2410, 0x6f675c);
  const sa = P('Saturno', 9.537, .0565, 2.49, 2.858e-4, 58232, 0xe3d2a1, .47, { atm: AT.gas, mag: true, band: 1, rings: 1 });
  M(sa, 'Titano', .00817, 6.77e-8, 2575, 0xd9a64a);
  P('Urano', 19.19, .0457, .77, 4.366e-5, 25362, 0x9fd8e0, .3, { atm: AT.gas, mag: true, band: 1 });
  P('Nettuno', 30.07, .0113, 1.77, 5.151e-5, 24622, 0x4a6bd6, .29, { atm: AT.gas, mag: true, band: 1 });
  for (let i = 0; i < 120; i++) out.push(makeBody({ name: 'Asteroide', type: 'asteroid', test: true, r: 1 + rng() * 60, color: 0xaaa090, ...orbitState(sun, 2.1 + rng() * 1.2, rng() * .2, rng() * 12, rng() * 6.283, 1) }));
  [['Halley', 17.8, .967, 162], ['Hale-Bopp', 177, .995, 89], ['Encke', 2.2, .85, 11.8]].forEach(([n, a, e, i]) => out.push(makeBody({ name: n, type: 'comet', test: true, r: 5, color: 0xcfeaff, ...orbitState(sun, a, e, i, rng() * 6.283, 1) })));
  return out;
}
// Due stelle in orbita circolare attorno al baricentro: v_rel = √(G·M_tot/a), v_i = (m_j/M_tot)·v_rel
export function binary() {
  const A = star('Stella A', 1), B = star('Stella B', .8, { color: 0xffb070 }), mt = 1.8, a = .5, v = Math.sqrt(G * mt / a), cm = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: mt };
  A.x = -.8 / mt * a; B.x = 1 / mt * a; A.vz = -.8 / mt * v; B.vz = 1 / mt * v;
  const out = [A, B], P = (n, a2, e, i, m, r, c, al, o) => out.push(body(cm, n, 'planet', a2, e, i, m, r, c, al, o));
  P('Tatooine', 2.4, .02, 0, 1.1 * ME, 6600, 0x3b8fd8, .3, { atm: AT.earth, mag: true });
  P('Gigante', 6, .03, 1, 8e-4, 66000, 0xcaa06a, .5, { atm: AT.gas, mag: true, band: 1 });
  P('Ghiaccio', 11, .05, 2, 5e-5, 25000, 0x8fd0e0, .3, { atm: AT.gas, band: 1 });
  return out;
}
export function rogue() { const out = solar(); out.push(star('Intruso', .35, { color: 0xff7a55, x: -100, y: 2, z: 5, vx: 12 })); return out; }
export function chaos() {
  const sun = star('Sole', 1), out = [sun];
  for (let i = 0; i < 7; i++) {
    const m = ME * (.5 + rng() * 300), gas = m > ME * 20;
    out.push(body(sun, 'Caos-' + (i + 1), 'planet', .6 + rng() * 11, .4 + rng() * .45, rng() * 40, m, 6371 * Math.cbrt(m / ME) * (gas ? 1.6 : 1), 0x404040 + Math.floor(rng() * 0xbfbfbf), .3, { atm: gas ? AT.gas : i % 3 ? undefined : AT.earth, mag: true, band: gas ? 1 : 0 }));
  }
  return out;
}
export const PRESETS = {
  solar: { label: 'Sistema Solare reale', build: solar }, binary: { label: 'Stella binaria', build: binary },
  rogue: { label: 'Intruso errante', build: rogue }, chaos: { label: 'Caos ad alta eccentricità', build: chaos }
};

