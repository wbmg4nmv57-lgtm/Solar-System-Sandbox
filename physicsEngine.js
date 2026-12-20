// Unità interne: distanze in AU, tempo in anni, masse in masse solari (M☉).
// Dalla 3ª legge di Keplero (a = 1 AU, T = 1 anno, M = 1 M☉) segue G = 4π² AU³ M☉⁻¹ anno⁻².
export const G = 4 * Math.PI ** 2;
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
export const starProps = m => ({ r: 696340 * m ** .8, lum: m ** 3.5, T: 5772 * m ** .475 });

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
    b.ax = ax * G; b.ay = ay * G; b.az = az * G;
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
    big.m = M; big.r = Math.cbrt(big.r ** 3 + sm.r ** 3);
  }
  debris(x, y, z, vx, vy, vz, color) {
    if (this.bodies.length > this.maxBodies) { const o = this.bodies.find(b => b.type === 'debris'); if (o) this.remove(o); else return; }
    this.add(makeBody({ name: 'Detrito', type: 'debris', test: true, r: 30, color, x, y, z, vx, vy, vz }));
  }
  scatter(c, big, n, spd, color) { // detriti espulsi appena fuori dal raggio di contatto
    const off = big.r * KM_AU * this.hitK * 1.6;
    for (let i = 0; i < n; i++) { const u = unit(), s = spd * (.4 + rnd()); this.debris(c.x + u[0] * off, c.y + u[1] * off, c.z + u[2] * off, c.vx + u[0] * s, c.vy + u[1] * s, c.vz + u[2] * s, color); }
  }
  resolve(a, b) {
    const big = a.m >= b.m ? a : b, sm = big === a ? b : a, ratio = big.m > 0 ? sm.m / big.m : 0;
    const vrel = Math.hypot(sm.vx - big.vx, sm.vy - big.vy, sm.vz - big.vz);
    const vesc = Math.sqrt(2 * G * (big.m + sm.m) / ((big.r + sm.r) * KM_AU)); // velocità di fuga al contatto: √(2G(M+m)/(R+r))
    const P = { x: sm.x, y: sm.y, z: sm.z }, bn = big.name, sn = sm.name;
    if (big.type === 'star' && sm.type === 'star') {
      const M = big.m + sm.m; this.absorb(big, sm);
      if (M > 8) { // supernova: collasso del nucleo, resto compatto di 1.4 M☉ (limite di Chandrasekhar); la perdita di massa libera i pianeti
        Object.assign(big, { m: 1.4, r: 12, lum: .001, color: 0xaaccff }); big.name += ' (resto)';
        for (const o of [...this.bodies]) {
          if (o === big) continue; const d = Math.hypot(o.x - big.x, o.y - big.y, o.z - big.z);
          if (o.test && d < 5) this.remove(o); else if (!o.test && d < 15) { o.life.stage = 0; o.life.prog = 0; o.colony = null; o.atm.p *= .1; }
        }
        this.ev('supernova', P, `Supernova: ${bn} + ${sn}`, 1e6);
      } else { const p = starProps(M); big.r = p.r; big.lum = p.lum; this.ev('merge', P, `Fusione stellare: ${bn} + ${sn} → ${M.toFixed(2)} M☉`, big.r); }
      this.remove(sm); return;
    }
    if (big.type === 'star') { this.absorb(big, sm); this.remove(sm); if (!sm.test) this.ev('engulf', P, `${sn} inghiottito da ${bn}`, big.r); return; }
    if (ratio > .05 && vrel > 1.5 * vesc) { // frammentazione: impatto veloce tra masse confrontabili
      const M = big.m + sm.m, c = {}; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) c[k] = (big[k] * big.m + sm[k] * sm.m) / M;
      big.r = Math.cbrt(big.r ** 3 + sm.r ** 3) * .7; big.m = M * .35; Object.assign(big, c); if (!big.name.includes('resto')) big.name += ' (resto)';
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
    const S = this.src;
    for (const big of S) for (const sm of S) {
      if (sm.m >= big.m || big.dead || sm.dead || sm.r <= 0) continue;
      const d = Math.hypot(sm.x - big.x, sm.y - big.y, sm.z - big.z); if (d > .2) continue;
      if (d >= 2.44 * big.r * KM_AU * Math.cbrt(density(big) / density(sm))) continue;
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
