import { G, makeBody, orbitState, starProps } from '../core/physicsEngine.js';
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
