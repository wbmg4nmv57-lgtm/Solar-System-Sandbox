import { density, orbitEcc } from './physicsEngine.js';
export const STAGES = ['Nessuna', 'Microbica', 'Pluricellulare', 'Senziente', 'Industriale', 'Esplorazione Spaziale'];
const YRS = [4e6, 2e7, 1e7, 4e6, 3e6]; // anni "biologici" necessari per salire di stadio con abitabilità = 1
const M_E = 3.003e-6, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const facColor = f => { let h = 0; for (const c of String(f || 'x')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h},80%,60%)`; };
export const isRocky = b => b.type !== 'star' && !b.test && b.r < 15000 && density(b) > 2.5;

// Zona abitabile: flusso di soglia S_in = 1.1 (serra incontrollata) e S_out = 0.36 (serra massimo), in unità del flusso solare sulla Terra.
// La distanza segue d = √(L(1−A)/(0.7·S_eff)): l'albedo A sposta i confini rispetto al riferimento A = 0.3.
export function habitableZone(st, alb = .3) { const k = Math.sqrt(st.lum * (1 - alb) / .7); return { inner: k / Math.sqrt(1.1), outer: k / Math.sqrt(.36) }; }

export function climate(b, stars) {
  let S = 0; for (const s of stars) S += s.lum / ((dist(s, b) ** 2) || 1e-12);  // flusso stellare ∝ L/d²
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
