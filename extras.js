import * as THREE from 'three';
import { visR } from './render.js';
import { KM_AU, grow, GK, makeBody, orbitState, starProps, solar } from './physics.js';
const ME = 3.003e-6, $ = document;
const el = (id, cls, html = '') => { const e = $.createElement('div'); e.id = id; e.className = cls; e.innerHTML = html; $.body.appendChild(e); return e; };
const sun = () => makeBody({ name: 'Sole', type: 'star', m: 1, ...starProps(1), color: 0xfff1c0 });
export function install(ctx) { const { S, eng, bio, rend, ui, presets, select, follow, loadPreset, exportData, importData, place } = ctx;
  Object.assign(presets, {
    eight: { label: 'Tre soli a forma di 8', build: () => [[-.97, .243, .466, .432], [.97, -.243, .466, .432], [0, 0, -.932, -.865]].map(([x, z, vx, vz], i) => Object.assign(sun(), { name: 'Sole ' + (i + 1), x, z, vx: vx * 6.2832, vz: vz * 6.2832 })) },
    disk: { label: 'Disco protoplanetario', build: () => { const s = sun(); return [s, ...Array.from({ length: 70 }, (_, i) => makeBody({ name: 'Embrione ' + i, m: ME * (.1 + Math.random()), r: 9000 + Math.random() * 9000, color: 0x9a7b5c, ...orbitState(s, .6 + Math.random() * 2, .03, Math.random(), Math.random() * 6.28, 1) }))]; } },
    hole: { label: 'Buco nero in arrivo', build: () => [...solar(), makeBody({ name: 'Buco nero', type: 'star', bh: 1, m: 4, r: 11.8, x: -25, z: 8, vx: 5 })] }
  });
  for (const k of ['eight', 'disk', 'hole']) $.querySelector('#fp').add(new Option(presets[k].label, k));
  const neb = new THREE.Mesh(new THREE.SphereGeometry(30000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;void main(){vec3 p=d*4.;for(int i=0;i<4;i++)p+=sin(p.yzx*1.7)*.6;float a=.5+.5*sin(p.x+p.y),b=.5+.5*sin(p.z*1.3);float band=exp(-pow(d.y*3.+a*.6-.3,2.));gl_FragColor=vec4(vec3(.001,.001,.003)+mix(vec3(.035,.01,.06),vec3(.008,.04,.065),b)*band*a*a,1.);}' }));
  neb.renderOrder = -1; neb.frustumCulled = false; rend.sky.add(neb);
  const wg = new THREE.PlaneGeometry(360, 360, 72, 72).rotateX(-Math.PI / 2);
  const well = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0x2f6bd8, wireframe: true, transparent: true, opacity: .22, depthWrite: false }));
  well.visible = false; well.frustumCulled = false; rend.scene.add(well);
  let ac, mute = false, fm = 0, slow = 0, start;
  addEventListener('pointerdown', () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); });
  const sound = (dur, f) => {
    if (!ac || mute) return; const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const s = ac.createBufferSource(), lp = ac.createBiquadFilter(); s.buffer = b; lp.frequency.value = f; s.connect(lp).connect(ac.destination); s.start();
  };
  const list = el('list', 'pnl hid');
  list.onclick = e => { const b = eng.get(+e.target.dataset.id); if (b) { select(b); follow(b); list.classList.add('hid'); } };
  const help = el('help', 'pnl hid', '<b>Come si gioca</b><p>Un dito ruota la vista, due dita ingrandiscono. Tocca un corpo per modificarlo.</p><p><b>Crea</b>: scegli un oggetto, poi tocca per metterlo in orbita o trascina per lanciarlo (oltre 141% sfugge).</p><p>In basso: <b>Corpi</b>, <b>Meteore</b>, <b>Strumenti</b> (annulla, missioni, regole) e <b>Menu</b> (modalità, grafica, scenari).</p><button>Ho capito</button>');
  help.querySelector('button').onclick = () => { help.classList.add('hid'); try { localStorage.setItem('help', 1); } catch {} };
  try { if (!localStorage.getItem('help')) help.classList.remove('hid'); } catch {}
  const tools = {
    '📋 Corpi': () => { list.innerHTML = eng.bodies.filter(b => !b.test).map(b => `<button data-id="${b.id}">${b.name.replace(/</g, '&lt;')}</button>`).join(''); list.classList.toggle('hid'); },
    '🕸 Gravità': () => { well.visible = !well.visible; },
    '💾 Salva': () => { try { localStorage.setItem('save', exportData()); ui.log('Partita salvata'); } catch { ui.log('Salvataggio non riuscito'); } },
    '📂 Carica': () => { let d; try { d = localStorage.getItem('save'); } catch {} d ? importData(d) : ui.log('Nessun salvataggio'); },
    '📷 Foto': () => { rend.comp.render(); const a = $.createElement('a'); a.href = rend.r.domElement.toDataURL(); a.download = 'sandbox.png'; a.click(); },
    '🔊 Audio': () => { mute = !mute; ui.log(mute ? 'Audio spento' : 'Audio acceso'); },
    '↺ Riavvia': () => loadPreset(S.preset),
    '❓ Aiuto': () => help.classList.toggle('hid')
  };
  el('rail', '', Object.keys(tools).map(k => `<button>${k}</button>`).join('')).onclick = e => tools[e.target.textContent]?.();
  const pad = el('pad', 'hid', '<svg width="100%" height="100%"><line stroke="#ffd36b" stroke-width="3"/><text fill="#ffd36b"/></svg>');
  const ln = pad.querySelector('line'), tx = pad.querySelector('text');
  const draw = (x, y) => { [['x1', start[0]], ['y1', start[1]], ['x2', x], ['y2', y]].forEach(a => ln.setAttribute(...a)); const d = Math.hypot(x - start[0], y - start[1]); tx.setAttribute('x', x + 10); tx.setAttribute('y', y - 10); tx.textContent = d > 20 ? Math.round(d / .8) + '%' : 'orbita'; };
  pad.onpointerdown = e => { if (!e.isPrimary) { start = null; return; } start = [e.clientX, e.clientY]; pad.setPointerCapture(e.pointerId); draw(...start); };
  pad.onpointermove = e => { if (start) draw(e.clientX, e.clientY); };
  pad.onpointercancel = () => { start = null; };
  pad.onpointerup = e => { if (!start) return; place(start[0], start[1], e.clientX - start[0], e.clientY - start[1]); draw(...start); start = null; tx.textContent = ''; };
  const rebuild = b => { const M = rend.M.get(b.id); if (M) { rend.free(M); rend.M.delete(b.id); } };
  const more = extend(ctx), lab = fluidWorld(ctx), sg = saga(ctx), cfg = settings(ctx);
  return {
    fx(e) {
      more.fx(e); lab.fx(e); sg.fx(e);
      const big = ['supernova', 'merge', 'collision', 'fragment'].includes(e.type);
      if (!big && e.type !== 'impact') return;
      sound(big ? 2 : .8, big ? 300 : 600);
      let t, best = .1; for (const b of eng.bodies) { if (b.test || b.type === 'star') continue; const d = Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z); if (d < best) { best = d; t = b; } }
      if (t) t.heat = big ? 1 : Math.min(1, (t.heat || 0) + .45);
    },
    tick(dt) {
      more.tick(dt); lab.tick(dt); sg.tick(dt); cfg.tick(dt);
      pad.classList.toggle('hid', !S.place || !!S.look);
      for (const b of eng.bodies) {
        if (b.heat > 0) b.heat = Math.max(0, b.heat - dt * .05);
        const u = rend.M.get(b.id)?.mat?.uniforms; if (!u) continue; const T = b.clim?.T ?? 280;
        if (u.uWob) u.uWob.value = b.heat || 0;
        u.uHeat.value = b.band ? 0 : Math.max(b.heat || 0, b.lava ? .85 : 0, Math.min(1, Math.max(0, (T - 600) / 700)));
        u.uIce.value = b.atm.h2o > 0 ? Math.min(1, Math.max(0, (265 - T) / 60)) : 0;
      }
      well.scale.setScalar(rend.mode === 'real' ? 14 : 1);
      if (well.visible && ++fm % 3 === 0) {
        const src = eng.bodies.filter(b => !b.test && rend.dp.has(b.id)).map(b => [rend.dp.get(b.id).clone().divideScalar(well.scale.x), Math.min(16, .5 * (b.m / ME) ** .25)]), a = wg.attributes.position;
        for (let i = 0; i < a.count; i++) { let y = -1; for (const [p, k] of src) y -= k / (1 + ((a.getX(i) - p.x) ** 2 + (a.getZ(i) - p.z) ** 2) / (6 + k * k * .2)); a.setY(i, y); }
        a.needsUpdate = true;
      }
      slow = dt > .04 ? slow + dt : Math.max(0, slow - dt);
      if (slow > 4 && rend.dprCap > 1 && !rend.manual) { rend.dprCap = 1; rend.resize(); slow = 0; ui.log('Qualità ridotta per fluidità'); }
    },
    act(a, b) {
      if (a === 'look') return more.look(b);
      const st = eng.star;
      if (a === 'moon') eng.add(makeBody({ name: 'Luna di ' + b.name, type: 'moon', parent: b.id, m: b.m * .01, r: b.r * .27, color: 0xbbbbbb, ...orbitState(b, Math.max(b.r * 8e-8, .002), 0, 0, Math.random() * 6.28, b.m) }));
      else if (a === 'circ' && st && st !== b) { const x = b.x - st.x, z = b.z - st.z, r = Math.hypot(x, z) || 1, v = 6.2832 * Math.sqrt((st.m + b.m) / r); Object.assign(b, { y: st.y, vx: st.vx - z / r * v, vy: st.vy, vz: st.vz + x / r * v }); }
      else if (a === 'rings') { b.rings = 1; rebuild(b); }
      else if (a === 'heavy' || a === 'light') grow(b, b.m * (a === 'heavy' ? 2 : .5));
      else if (a === 'bh') { Object.assign(b, { type: 'star', bh: 1, lum: 0, r: 2.953 * Math.max(b.m, 3), m: Math.max(b.m, 3), parent: null }); rebuild(b); }
      eng.refresh(); bio.update(0, eng); select(b);
    }
  };
}

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const keepIt = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
function extend({ S, eng, bio, rend, rig, ui, KIT, exportData, importData }) {
  const sheet = el('sheet', 'pnl hid'), hex = c => '#' + new THREE.Color(c).getHexString();
  const node = (tag, text, parent = sheet) => { const e = $.createElement(tag); e.textContent = text; parent.appendChild(e); return e; };
  const open = title => { sheet.innerHTML = ''; sheet.classList.remove('hid'); node('button', '✕ Chiudi').onclick = () => sheet.classList.add('hid'); node('p', title); };
  const field = (label, type, value, fn, min, max) => {
    const i = node('input', '', node('label', label)); i.type = type;
    if (type === 'range') Object.assign(i, { min, max, step: (max - min) / 100 });
    if (type === 'checkbox') { i.checked = value; i.onchange = () => fn(i.checked); } else { i.value = value; i.oninput = () => fn(type === 'range' ? +i.value : i.value); }
  };
  sheet.onkeydown = sheet.onkeyup = e => e.stopPropagation();
  const mine = load('mine', []);
  const addKit = o => { const k = '⭐ ' + o.name; if (!KIT[k]) node('button', k, $.querySelector('#pal')); KIT[k] = o; };
  mine.forEach(addKit);
  function look(b) {
    const L = b.look ||= {}; open('Aspetto di ' + b.name);
    const range = (t, k, d, min, max) => field(t, 'range', L[k] ?? d, v => { L[k] = v; }, min, max);
    const color = (t, k, d) => field(t, 'color', L[k] || hex(d), v => { L[k] = v; });
    field('Nome', 'text', b.name, v => { b.name = v; });
    color('Colore', 'col', b.color); color('Scia', 'trail', b.color); range('Dimensione', 'size', 1, .4, 3); range('Rotazione', 'spin', 1, 0, 8); range('Inclinazione', 'tilt', 0, -90, 90);
    if (b.type !== 'star') { color('Oceani', 'sea', 0x103a66); color('Atmosfera', 'atm', 0x5aa0ff); range('Livello del mare', 'lvl', .5, .3, .7); range('Nuvole', 'cloud', .85, 0, 1); if (b.rings) color('Anelli', 'ring', 0xc9b98f); field('Lava', 'checkbox', !!b.lava, v => { b.lava = v ? 1 : 0; }); }
    node('button', '🎲 Genera a caso').onclick = () => { const r = () => hex(Math.random() * 0xffffff); Object.assign(L, { col: r(), sea: r(), atm: r(), seed: 1 + Math.random() * 90, lvl: .35 + Math.random() * .3, cloud: Math.random() }); look(b); };
    if (b.colony) { field('Fazione', 'text', b.colony.fac, v => { if (v) b.colony.fac = b.life.fac = v; }); field('Colore fazione', 'color', '#66ff99', v => rend.col(b.colony.fac).set(v)); }
    node('button', '⭐ Salva tra le mie creazioni').onclick = () => {
      const o = JSON.parse(JSON.stringify({ name: b.name, type: b.type === 'moon' ? 'planet' : b.type, m: b.m, r: b.r, color: b.color, atm: b.atm, look: L, rings: b.rings, band: b.band, bh: b.bh, lum: b.lum, lava: b.lava, test: b.test }));
      mine.push(o); keepIt('mine', mine); addKit(o); ui.log('Creazione salvata: la trovi in ＋');
    };
  }
  let events = false, slowmo = true, cine = false, slowT = 0, oldTs, gain, clock = 0, snap = 0, sec = 0, keep = 0;
  const hist = [], seen = {}, done = load('medals', []);
  const remember = () => { const d = exportData(); if (d !== hist.at(-1)) hist.push(d); if (hist.length > 40) hist.shift(); };
  addEventListener('pointerdown', e => { if (!e.target.textContent?.startsWith('↶')) remember(); }, true);
  const music = v => {
    if (!gain) { const ac = new (window.AudioContext || window.webkitAudioContext)(); gain = ac.createGain(); gain.connect(ac.destination); for (const f of [55, 82.5, 110.4, 164.6]) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(gain); o.start(); } }
    gain.gain.value = v * .06;
  };
  const rules = () => {
    open('Regole dell’universo');
    field('Gravità', 'range', GK.v, v => { GK.v = v; }, .2, 3);
    field('Detriti', 'range', eng.dk ?? 1, v => { eng.dk = v; }, 0, 3);
    field('Resistenza agli urti', 'range', eng.frag ?? 1.5, v => { eng.frag = v; }, .5, 5);
    field('Maree distruttive', 'checkbox', !eng.noRoche, v => { eng.noRoche = !v; });
    field('Eventi casuali', 'checkbox', events, v => { events = v; });
    
    field('Musica', 'range', 0, music, 0, 1);
    field('Colore interfaccia', 'color', '#0a1022', v => $.documentElement.style.setProperty('--p', v + 'dd'));
    const box = node('textarea', ''); box.placeholder = 'Codice dello scenario';
    node('button', 'Crea codice').onclick = () => { box.value = btoa(unescape(encodeURIComponent(exportData()))); box.select(); navigator.clipboard?.writeText(box.value).catch(() => {}); };
    node('button', 'Carica codice').onclick = () => { try { importData(decodeURIComponent(escape(atob(box.value.trim())))); } catch { ui.log('Codice non valido'); } };
  };
  const world = () => eng.bodies.filter(b => b.type === 'planet');
  const MIS = [
    ['Primo botto', 'provoca un impatto', () => seen.impact || seen.collision || seen.fragment],
    ['Nuova casa', 'rendi abitabile un pianeta diverso dalla Terra', () => world().some(b => b.name !== 'Terra' && b.H > .5)],
    ['Custode', 'tieni la Terra abitabile per 1000 anni', () => keep >= 1000],
    ['Compagnia', 'dai una luna a Venere', () => eng.bodies.some(b => b.parent && eng.get(b.parent)?.name === 'Venere')],
    ['Orizzonte', 'crea un buco nero', () => S.preset !== 'hole' && eng.bodies.some(b => b.bh)],
    ['Addio', 'espelli un corpo dal sistema', () => seen.escape],
    ['Impero', 'colonizza 3 mondi', () => eng.bodies.filter(b => b.colony).length >= 3]
  ];
  const missions = () => {
    open(`Missioni: ${done.length} di ${MIS.length}`);
    MIS.forEach(([n, t]) => node('p', `${done.includes(n) ? '🏅' : '○'} ${n}: ${t}`));
    node('p', 'Diario'); ui.lines.forEach(l => node('div', l));
  };
  const rnd = () => Math.random() - .5;
  const happen = () => {
    const P = world(), t = P[Math.floor(Math.random() * P.length)], st = eng.star, k = Math.floor(Math.random() * 3);
    if (k === 0 && t) { for (let i = 0; i < 8; i++) eng.add(makeBody({ name: 'Meteora', type: 'meteor', test: true, r: 1, color: 0xffaa55, aim: t.id, vi: Math.min(40, .01 / Math.max(S.ts, .001)), x: t.x + rnd() * .06, y: t.y + rnd() * .06, z: t.z + rnd() * .06 })); ui.log('Pioggia di meteore su ' + t.name); }
    else if (k === 1 && st) { for (const b of P) if (Math.hypot(b.x - st.x, b.z - st.z) < 1.6) b.heat = .6; ui.log('Brillamento solare!'); }
    else { eng.add(makeBody({ name: 'Visitatore', m: 3e-5, r: 20000, color: 0x8844aa, x: -25, z: rnd() * 10, vx: 8 })); ui.log('È arrivato un visitatore interstellare'); }
    eng.refresh();
  };
  const rail = $.querySelector('#rail');
  for (const [t, fn] of [['🎬 Cinema', () => { cine = !cine; $.body.classList.toggle('cine', cine); }], ['🏆 Missioni', missions], ['⚖️ Regole', rules], ['↶ Indietro', () => { const d = hist.pop(); d ? importData(d) : ui.log('Niente da annullare'); }]]) { const b = node('button', t, rail); rail.prepend(b); b.onclick = fn; }
  return {
    look,
    fx(e) { seen[e.type] = 1; if (0 && slowT <= 0 && ['collision', 'fragment', 'supernova'].includes(e.type)) { oldTs = S.ts; S.ts *= .15; slowT = 2.5; } },
    tick(dt) {
      if (slowT > 0 && (slowT -= dt) <= 0) S.ts = oldTs;
      if (cine) rig.yaw += dt * .1;
      if ((snap += dt) > 10) { snap = 0; remember(); }
      if ((events || S.chaos) && !S.paused && (clock += dt) > 30) { clock = 0; happen(); }
      if (!S.paused && world().some(b => b.name === 'Terra' && b.H > .5)) keep += S.ts * dt;
      if ((sec += dt) > 1) { sec = 0; for (const [n, , ok] of MIS) if (!done.includes(n) && ok()) { done.push(n); keepIt('medals', done); ui.log('🏅 Missione compiuta: ' + n); } }
      for (const b of eng.bodies) {
        const L = b.look, o = L && rend.M.get(b.id); if (!o) continue;
        const u = o.mesh.material.uniforms;
        if (L.col) o.mesh.material.color?.set(L.col); if (u?.uCol && L.col) { u.uCol.value.set(L.col); if (b.type === 'star') o.glow?.material.color.set(L.col); }
        if (u?.uSea) { if (L.sea) u.uSea.value.set(L.sea); u.uCloud.value = L.cloud ?? .85; u.uLvl.value = L.lvl ?? .5; if (L.seed) u.uSeed.value = L.seed; }
        o.mesh.rotation.y += dt * .25 * ((L.spin ?? 1) - 1); o.mesh.rotation.z = (L.tilt || 0) * Math.PI / 180; o.g.scale.setScalar(L.size ?? 1);
        if (L.trail) o.trail.line.material.color.set(L.trail); if (L.ring) o.ring?.material.color.set(L.ring);
      }
    }
  };
}

// SPH 3D (G = M = R = 1 del corpo maggiore), leapfrog. Materiali: 0 mantello, 1 ferro (Tillotson), 2 gigante (politropo n=1), 3 stella (n=1.5)
const TIL = [[.13, .0185, .0185, 7.8, .075, .291], [.338, .089, .073, .152, .038, .139]];
function sph(kind, { q = .2, v = 1.2, ang = 45, mat = [0, 0] } = {}) {
  const X = Math.ceil(1400 * Math.max(1, PQ)), PAIRS = Math.ceil(250000 * Math.max(1, PQ) * 1.3), F = () => new Float32Array(X), T = () => new Float32Array(X * 3);
  const x = T(), w = T(), ac = T(), nrm = T(), col = T(), m = F(), rho = F(), u = F(), du = F(), P = F(), c = F(), M = new Uint8Array(X), body = new Uint8Array(X), neb = kind === 'neb';
  const I = new Uint16Array(PAIRS), J = new Uint16Array(PAIRS), D = new Float32Array(PAIRS);
  let N = 0, t = 0, s0, H, norm, vmax = 2;
  const ball = (num, mass, R, pos, vel, type, id) => {
    const s = (4.19 * R ** 3 / num) ** (1 / 3), k = Math.ceil(R / s) + 1, first = N; s0 ||= s;
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (let l = -k; l <= k; l++) {
      const p = [(i + (l & 1) / 2) * s, (j + (l & 1) / 2) * s, l * s].map(a => a + (Math.random() - .5) * s * (neb ? .8 : .08)), r = Math.hypot(...p);
      if (r > R || N >= X) continue;
      for (let d = 0; d < 3; d++) { x[N * 3 + d] = p[d] + pos[d]; w[N * 3 + d] = vel[d]; }
      M[N] = type || (r < .55 * R ? 1 : 0); body[N] = id; N++;
    }
    let tot = 0; for (let i = first; i < N; i++) tot += M[i] === 1 ? 2.4 : 1;
    for (let i = first; i < N; i++) { m[i] = mass * (M[i] === 1 ? 2.4 : 1) / tot; const d = mass / (4.19 * R ** 3); u[i] = M[i] === 3 ? .636 * d ** .6667 : M[i] === 2 ? .637 * d : .002; }
  };
  if (neb) { ball(750 * PQ, 1, 1.4, [0, 0, 0], [0, 0, 0], 3, 0); for (let i = 0; i < N; i++) { w[i * 3] = -.5 * x[i * 3 + 2]; w[i * 3 + 2] = .5 * x[i * 3]; } }
  else {
    const R2 = q ** .3, sum = 1 + R2, ve = Math.sqrt(2 * (1 + q) / sum), vi = Math.max(1, v) * ve, d0 = sum * 2;
    const u0 = Math.sqrt(vi * vi - ve * ve + 2 * (1 + q) / d0), off = sum * Math.sin(ang / 57.3) * vi / u0, dx = Math.sqrt(Math.max(.1, d0 * d0 - off * off)), a = q / (1 + q), b = 1 / (1 + q);
    ball(Math.round(1100 * PQ / (1 + q * .7)), 1, 1, [-dx * a, 0, -off * a], [u0 * a, 0, 0], mat[0], 0);
    ball(Math.max(60, Math.round(1100 * PQ * q / (1 + q * .7))), q, R2, [dx * b, 0, off * b], [-u0 * b, 0, 0], mat[1], 1);
  }
  H = s0 * 2.2; { let S = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let l = -3; l <= 3; l++) { const r = Math.hypot(i + (l & 1) / 2, j + (l & 1) / 2, l) / 2.2; if (r < 1) S += (1 - r) ** 3; } norm = 1 / (s0 ** 3 * S); }
  const eos = i => {
    const r = rho[i], e = u[i], k = M[i];
    if (neb) return .07 * r * (1 + r);
    if (k > 1) return (k === 2 ? 1 : .6667) * r * e;
    const [r0, A, B, E0, Ei, Ec] = TIL[k], eta = r / r0, mu = eta - 1, o = e / (E0 * eta * eta) + 1, cold = (.5 + 1.5 / o) * r * e + A * mu + B * mu * mu;
    if (eta >= 1 || e <= Ei) return Math.max(0, cold);
    const z = 1 / eta - 1, hot = .5 * r * e + (1.5 * r * e / o + A * mu * Math.exp(-5 * z)) * Math.exp(-5 * z * z);
    return Math.max(0, e >= Ec ? hot : ((e - Ei) * hot + (Ec - e) * cold) / (Ec - Ei));
  };
  function forces() {
    ac.fill(0); du.fill(0); nrm.fill(0); for (let i = 0; i < N; i++) rho[i] = m[i] * norm;
    let K = 0; const e2 = s0 * s0;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = i * 3, b = j * 3, dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], r2 = dx * dx + dy * dy + dz * dz, g = 1 / ((r2 + e2) * Math.sqrt(r2 + e2)), gi = g * m[j], gj = g * m[i];
      ac[a] -= dx * gi; ac[a + 1] -= dy * gi; ac[a + 2] -= dz * gi; ac[b] += dx * gj; ac[b + 1] += dy * gj; ac[b + 2] += dz * gj;
      if (r2 < H * H && K < PAIRS) { const r = Math.sqrt(r2), k = (1 - r / H) ** 3 * norm; rho[i] += m[j] * k; rho[j] += m[i] * k; I[K] = i; J[K] = j; D[K++] = r; }
    }
    for (let i = 0; i < N; i++) { const p = eos(i); P[i] = p / (rho[i] * rho[i]); c[i] = Math.sqrt(Math.max(1.67 * p / rho[i], neb ? .05 : M[i] < 2 ? TIL[M[i]][1] / TIL[M[i]][0] : .05)); }
    const h = H / 2;
    for (let k = 0; k < K; k++) {
      const i = I[k], j = J[k], a = i * 3, b = j * 3, r = D[k] || 1e-6, d = [x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]], vr = d[0] * (w[a] - w[b]) + d[1] * (w[a + 1] - w[b + 1]) + d[2] * (w[a + 2] - w[b + 2]), grad = 3 * norm * (1 - r / H) ** 2 / (H * r);
      let vis = 0; if (vr < 0) { const mu = h * vr / (r * r + .01 * h * h); vis = (-(c[i] + c[j]) / 2 * mu + 2 * mu * mu) * 2 / (rho[i] + rho[j]); }
      const co = (P[i] + P[j] + vis) * grad, e = -.5 * co * vr;
      du[i] += m[j] * e; du[j] += m[i] * e;
      for (let n = 0; n < 3; n++) { ac[a + n] += m[j] * co * d[n]; ac[b + n] -= m[i] * co * d[n]; nrm[a + n] += m[j] / rho[j] * grad * d[n]; nrm[b + n] -= m[i] / rho[i] * grad * d[n]; }
    }
  }
  forces();
  function step() {
    const dt = Math.min(neb ? .012 : .025, .25 * H / (vmax + 1));
    for (let a = 0; a < N * 3; a++) { w[a] += ac[a] * dt / 2; x[a] += w[a] * dt; }
    forces(); vmax = 0;
    for (let a = 0; a < N * 3; a++) w[a] += ac[a] * dt / 2;
    for (let i = 0; i < N; i++) { u[i] = Math.max(.001, u[i] + du[i] * dt); vmax = Math.max(vmax, Math.hypot(w[i * 3], w[i * 3 + 1], w[i * 3 + 2])); }
    vmax = Math.min(vmax, 8);
    if (!neb && t < 1) { // rilassamento: smorza solo i moti interni di ogni corpo
      for (const id of [0, 1]) { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < N; i++) if (body[i] === id) { n++; for (let d = 0; d < 3; d++) s[d] += w[i * 3 + d]; }
        for (let i = 0; i < N; i++) if (body[i] === id) for (let d = 0; d < 3; d++) w[i * 3 + d] = s[d] / n + (w[i * 3 + d] - s[d] / n) * .9; }
    }
    t += dt;
  }
  function clump(list) { // gruppo legato gravitazionalmente più massiccio
    if (!list.length) return { M: 0, set: [], c: [0, 0, 0], v: [0, 0, 0] };
    const top = list.reduce((a, b) => rho[b] > rho[a] ? b : a), far = (i, p) => Math.hypot(x[i * 3] - p[0], x[i * 3 + 1] - p[1], x[i * 3 + 2] - p[2]);
    let set = list.filter(i => far(i, [x[top * 3], x[top * 3 + 1], x[top * 3 + 2]]) < .8), C, V, mass;
    for (let it = 0; it < 4 && set.length; it++) {
      C = [0, 0, 0]; V = [0, 0, 0]; mass = 0;
      for (const i of set) { mass += m[i]; for (let d = 0; d < 3; d++) { C[d] += m[i] * x[i * 3 + d]; V[d] += m[i] * w[i * 3 + d]; } }
      for (let d = 0; d < 3; d++) { C[d] /= mass; V[d] /= mass; }
      set = list.filter(i => { const r = far(i, C); return r < 3 && .5 * Math.hypot(w[i * 3] - V[0], w[i * 3 + 1] - V[1], w[i * 3 + 2] - V[2]) ** 2 < mass / Math.max(r, s0); });
    }
    return { M: mass || 0, set, c: C || [0, 0, 0], v: V || [0, 0, 0] };
  }
  return { x, w, m, u, M, nrm, col, step, clump, neb, s: s0, get N() { return N; }, get t() { return t; } };
}
// fine SPH
function fluidWorld({ S, eng, rend, rig, bio, follow }) {
  const sims = []; let saved;
  const vs = 'uniform float uS;attribute vec3 nrm;varying vec3 c,g;void main(){c=color;g=normalMatrix*nrm;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=uS/-p.z;gl_Position=projectionMatrix*p;}';
  const fs = 'uniform vec3 uL;uniform float uGas;varying vec3 c,g;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;vec3 n=vec3(q.x,-q.y,sqrt(1.-r));float k=clamp(length(g)*.12,0.,.85);n=normalize(mix(n,normalize(g+1e-5),k));float d=.06+max(dot(n,uL),0.);vec3 e=max(c-1.,0.);if(uGas>.5)gl_FragColor=vec4(min(c,vec3(2.)),exp(-3.*r)*.22);else gl_FragColor=vec4(min(c,vec3(1.))*d+e,1.);}';
  const start = (b, sim, Q, info) => {
    const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', sim.x], ['color', sim.col], ['nrm', sim.nrm]]) g.setAttribute(n, new THREE.BufferAttribute(a, 3)); g.setDrawRange(0, sim.N);
    const gas = sim.neb, mat = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, vertexColors: true, uniforms: { uS: { value: 1 }, uL: { value: new THREE.Vector3() }, uGas: { value: gas ? 1 : 0 } }, transparent: gas, depthWrite: !gas, blending: gas ? THREE.AdditiveBlending : THREE.NormalBlending });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; rend.scene.add(pts);
    if (!sims.length) S.ts0 = saved = S.ts;
    b.fluid = true; sims.push({ b, sim, pts, Q, info }); follow(b); rig.td = visR(b) * 9;
  };
  eng.fluid = (big, sm, v, ang, d, rel) => {
    const q = sm.m / big.m, star = big.type === 'star';
    if (sims.length > 1 || q < .01 || sm.test || big.bh || sm.bh || big.wd || sm.wd || big.ns || sm.ns || big.neb || sm.neb || star !== (sm.type === 'star') || big.m + sm.m > 8) return false;
    const kindOf = b => b.type === 'star' ? 3 : b.m > 3e-5 ? 2 : 0, mat = [kindOf(big), kindOf(sm)], info = { m0: big.m, r0: big.r, sm: { ...sm } }, Mt = big.m + sm.m;
    const ex = new THREE.Vector3(...rel).normalize().negate(), ez = new THREE.Vector3(...d); ez.addScaledVector(ex, -ez.dot(ex)); if (ez.lengthSq() < 1e-20) ez.set(0, 1, 0).cross(ex); ez.normalize();
    const Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, new THREE.Vector3().crossVectors(ez, ex), ez));
    for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) big[k] = (big.m * big[k] + sm.m * sm[k]) / Mt;
    big.m = Mt; eng.remove(sm); start(big, sph('hit', { q, v, ang, mat }), Q, info);
    eng.ev('collision', big, `Impatto: ${big.name} + ${sm.name}`, big.r); return true;
  };
  const paint = ({ sim, info, b }) => {
    const base = new THREE.Color(b.color), Tk = 6.674e-11 * (info.m0 || 1) * 1.989e30 / ((info.r0 || 1) * 1e3) / 1000;
    for (let i = 0; i < sim.N; i++) {
      const k = sim.M[i], e = sim.u[i]; let c;
      if (sim.neb) { const h = Math.min(1, Math.hypot(sim.w[i * 3], sim.w[i * 3 + 2]) / 2); c = [.25 + 1.4 * h, .15 + .7 * h, .7]; }
      else if (k === 3) { const h = Math.min(1, e); c = [1.9, .8 + h, .25 + h * 1.4]; }
      else { const T = e * Tk, h = Math.min(1, Math.max(0, (T - 1200) / 6000)), o = k === 2 ? [base.r, base.g, base.b] : k === 1 ? [.42, .3, .25] : [.3, .2, .13]; c = [o[0] + h * 2.4, o[1] + h * h * 1.5, o[2] + h ** 3]; }
      sim.col.set(c, i * 3);
    }
  };
  const finish = ({ b, sim, info, Q }) => {
    const all = [...Array(sim.N).keys()], A = sim.clump(all), inA = new Set(A.set), rest = all.filter(i => !inA.has(i)), turn = a => new THREE.Vector3(...a).applyQuaternion(Q);
    if (sim.neb) {
      const Mn = b.m; b.neb = 0; b.type = 'star'; b.m = Math.max(.08, A.M * Mn); Object.assign(b, starProps(b.m), { color: 0xfff1c0 });
      const disk = all.map(i => Math.hypot(sim.x[i * 3] - A.c[0], sim.x[i * 3 + 2] - A.c[2])).filter(r => r > .35).sort((a, c) => a - c), n = disk.length / 4 | 0;
      if (n > 5) for (let k = 0; k < 4; k++) eng.add(makeBody({ name: 'Protopianeta ' + (k + 1), m: ME * (.3 + 6 * Math.random()), r: 6000 + 5000 * Math.random(), color: 0x9a7b5c, ...orbitState(b, .5 + k * .8 + Math.min(1, disk[n * k + (n >> 1)] * .2), .03, 0, Math.random() * 6.28, b.m) }));
    } else {
      const R0 = info.r0 * KM_AU, V = 6.2832 * Math.sqrt(info.m0 / R0), base = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
      const at = (p, v) => { const a = turn(p).multiplyScalar(R0), c = turn(v).multiplyScalar(V); return { x: base.x + a.x, y: base.y + a.y, z: base.z + a.z, vx: base.vx + c.x, vy: base.vy + c.y, vz: base.vz + c.z }; };
      b.m = info.m0; b.r = info.r0; Object.assign(b, at(A.c, A.v)); grow(b, A.M * info.m0);
      const B = sim.clump(rest);
      if (B.M > .03) {
        const o = makeBody({ name: info.sm.name + ' (superstite)', type: info.sm.type, m: info.sm.m, r: info.sm.r, color: info.sm.color }); grow(o, B.M * info.m0);
        const n = B.c.map((a, i) => a - A.c[i]), len = Math.hypot(...n) || 1, far = Math.max(len, (b.r + o.r) / info.r0 * 1.6);
        Object.assign(o, at(A.c.map((a, i) => a + n[i] / len * far), B.v)); eng.add(o);
      } else {
        const Md = rest.reduce((s, i) => { const r = Math.hypot(sim.x[i * 3] - A.c[0], sim.x[i * 3 + 1] - A.c[1], sim.x[i * 3 + 2] - A.c[2]), v2 = (sim.w[i * 3] - A.v[0]) ** 2 + (sim.w[i * 3 + 1] - A.v[1]) ** 2 + (sim.w[i * 3 + 2] - A.v[2]) ** 2; return r > 1.3 && v2 / 2 < A.M / r ? s + sim.m[i] : s; }, 0);
        if (Md > .008 && b.type === 'planet') eng.add(makeBody({ name: 'Luna di ' + b.name, type: 'moon', parent: b.id, m: Md * info.m0, r: b.r * Math.cbrt(Md / A.M), color: 0xaaaaaa, ...orbitState(b, 30 * b.r * KM_AU, .02, 0, Math.random() * 6.28, b.m) }));
      }
      for (let k = 0; k < rest.length; k += Math.ceil(rest.length / 40)) { const i = rest[k], p = at([0, 1, 2].map(d => sim.x[i * 3 + d]), [0, 1, 2].map(d => sim.w[i * 3 + d])); eng.debris(p.x, p.y, p.z, p.vx, p.vy, p.vz, 0xff9955); }
    }
  };
  const L = new THREE.Vector3();
  return {
    fx() {},
    tick() {
      for (const b of eng.bodies) if (b.neb && !b.fluid && sims.length < 2) start(b, sph('neb'), new THREE.Quaternion(), {});
      for (let k = sims.length - 1; k >= 0; k--) {
        const s = sims[k], { b, sim, pts, Q } = s, p = rend.dp.get(b.id), mesh = rend.M.get(b.id);
        let end = !eng.bodies.includes(b);
        if (!end && p) {
          if (mesh) mesh.g.visible = false;
          if (!S.paused) sim.step();
          paint(s); for (const a of ['position', 'color', 'nrm']) pts.geometry.attributes[a].needsUpdate = true;
          const real = rend.mode === 'real', sc = sim.neb ? Math.max(visR(b) * 5, real ? 60 : 0) : visR(b) * (real ? 1 : 1.3); pts.position.copy(p); pts.scale.setScalar(sc); pts.quaternion.copy(Q);
          pts.material.uniforms.uS.value = sim.s * sc * (sim.neb ? 3.4 : 2.1) * rend.r.domElement.height / 1.041;
          const lit = eng.star, lp = lit && lit !== b && rend.dp.get(lit.id); L.set(.5, .6, .6); if (lp) L.copy(lp).sub(p).transformDirection(rend.cam.matrixWorldInverse); pts.material.uniforms.uL.value.copy(L).normalize();
          if (sim.t > (sim.neb ? 7 : 9)) { finish(s); b.fluid = false; b.heat = sim.neb ? 0 : 1; if (mesh) { rend.free(mesh); rend.M.delete(b.id); } eng.refresh(); bio.update(0, eng); end = true; }
        }
        if (end) { rend.scene.remove(pts); pts.geometry.dispose(); pts.material.dispose(); sims.splice(k, 1); if (!sims.length) { S.ts = saved; S.ts0 = 0; } }
      }
      if (sims.length) S.ts = Math.min(S.ts, .002);
    }
  };
}
// saga: nuova interfaccia, fumetti, destini delle civiltà, sfere di Dyson, vuoto totale
function saga({ S, eng, bio, rend, select, follow, loadPreset, presets }) {
  const q = s => $.querySelector(s), rail = q('#rail'), bals = [], v = new THREE.Vector3(), swarms = new Map();
  presets.void = { label: 'Vuoto totale', build: () => [] }; q('#fp').add(new Option('Vuoto totale', 'void'));
  const empty = () => { S.preset = 'void'; loadPreset('void'); shut(); q('#bn').click(); };
  const vb = $.createElement('button'); vb.textContent = '✨ Vuoto totale: parti dal nulla'; vb.onclick = empty; q('#flt').prepend(vb);
  const panels = ['#pal', '#flt', '#rail', '#list', '#sheet'], shut = () => panels.forEach(p => q(p).classList.add('hid'));
  const items = [['✚', 'Crea', '#pal', () => q('#bn').click()], ['🪐', 'Corpi', '#list', () => [...rail.children].find(b => b.textContent === '📋 Corpi').click()], ['☄️', 'Meteore', '', () => q('#bw').click()], ['🧰', 'Strumenti', '#rail', () => rail.classList.remove('hid')], ['🌌', 'Mondo', '#flt', () => q('#bm').click()]];
  const dock = el('dock', '', items.map(([i, t]) => `<button><b>${i}</b>${t}</button>`).join(''));
  [...dock.children].forEach((btn, k) => { btn.onclick = () => { const [, , p, go] = items[k], was = p && !q(p).classList.contains('hid'); shut(); if (p !== '#pal') S.place = null; if (!was) go(); if (!p) btn.classList.toggle('on', S.spawn); }; });
  rail.classList.add('hid'); rail.addEventListener('click', e => { if (e.target.textContent !== '📋 Corpi') rail.classList.add('hid'); });
  const balloon = (id, text) => {
    let o = bals.find(o => o.id === id);
    if (!o) { if (bals.length > 3) bals.shift().d.remove(); const d = el('', 'bal'); o = { id, d }; bals.push(o); d.onclick = () => { const b = eng.get(id); if (b) { select(b); follow(b); } }; }
    o.d.textContent = text; o.t = 8;
  };
  const swarm = () => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(.17, .17), new THREE.MeshBasicMaterial({ color: 0xb59a5a, side: THREE.DoubleSide }), 320), o = new THREE.Object3D();
    for (let i = 0; i < 320; i++) { const k = i * 131 % 320, y = 1 - 2 * (k + .5) / 320, r = Math.sqrt(1 - y * y), a = k * 2.39996; o.position.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(1.7); o.lookAt(0, 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    rend.scene.add(m); return m;
  };
  const say = (b, msg) => bio.ev('saga', msg, b), pick = a => a[Math.random() * a.length | 0];
  const fall = (b, stage) => { if (b.colony) b.ruins = b.colony.fac; b.colony = null; b.life.stage = stage; b.life.prog = 0; };
  function fate(b) {
    const c = b.colony, st = eng.star, o = pick(eng.bodies.filter(x => x.colony && x.colony.fac !== c.fac)), far = b.life.stage >= 5, F = c.fac;
    const war = () => bio.wars.push({ atk: c.fac, def: o.colony.fac, to: o.id, from: b.id, t: 0 });
    const list = [
      [2, true, () => say(b, `🛰️ ${F} lancia sonde esploratrici`)],
      [3, far && st && (st.dyson || 0) < 1, () => { st.dyson = Math.min(1, (st.dyson || 0) + .2); say(st, st.dyson >= 1 ? `🔆 Sfera di Dyson di ${F} completata: i pianeti ricevono meno luce` : `🏗️ Sfera di Dyson al ${Math.round(st.dyson * 100)}%`); }],
      [.6, true, () => { fall(b, 2); b.heat = .7; b.albedo = Math.min(.6, b.albedo + .2); say(b, `☢️ ${F} si autodistrugge: inverno nucleare`); }],
      [.8, true, () => { b.atm.co2 += .08; c.pop -= 2; say(b, `🌡️ ${F}: collasso climatico`); }],
      [.8, true, () => { c.pop -= 3; say(b, `🦠 Pandemia su ${b.name}`); }],
      [.6, far, () => { c.fac = b.life.fac = 'Macchine di ' + b.name; say(b, `🤖 Le macchine prendono il posto di ${F}`); }],
      [2, o, () => { if (Math.random() < .5) { c.pop += 1; o.colony.pop += 1; say(o, `🤝 Primo contatto: alleanza tra ${F} e ${o.colony.fac}`); } else { war(); say(o, `⚔️ Primo contatto fallito: ${F} dichiara guerra a ${o.colony.fac}`); } }],
      [.5, o && far, () => { const d = o.colony.fac; fall(o, 1); o.heat = 1; say(o, `🌑 Foresta oscura: un colpo relativistico di ${F} cancella ${d}`); }],
      [.8, c.from != null, () => { c.fac = b.life.fac = 'Liberi di ' + b.name; c.from = null; say(b, `✊ ${b.name} si ribella a ${F}`); }],
      [.4, far && c.pop > 8, () => { fall(b, 3); b.ruins = F; say(b, `✨ ${F} trascende e lascia il mondo ai successori`); }],
      [.8, true, () => say(b, pick([`📡 ${F} capta un segnale non identificato`, `🛗 ${F} inaugura un ascensore spaziale`, `🚢 ${F} vara un’arca generazionale`, `🗿 ${F} erige un monumento visibile dall’orbita`]))],
      [3, b.ruins && b.ruins !== F, () => { c.pop += 2; say(b, `🏺 ${F} scopre le rovine di ${b.ruins}: salto tecnologico`); b.ruins = null; }]
    ].filter(e => e[1]);
    let r = Math.random() * list.reduce((s, e) => s + e[0], 0);
    for (const e of list) if ((r -= e[0]) < 0) return e[2]();
  }
  let clock = 0;
  return {
    fx(e) {
      if (e.msg && e.id != null) balloon(e.id, e.msg);
      if (!['collision', 'fragment', 'impact'].includes(e.type)) return;
      const b = eng.get(e.id), t = b?.life?.stage > 0 && pick(eng.bodies.filter(x => x !== b && x.type === 'planet' && !x.life.stage && x.r < 15000));
      if (t && Math.random() < .4) { bio.seed(t, 1); say(t, `🧫 Panspermia: detriti portano microbi su ${t.name}`); }
    },
    tick(dt) {
      if (!S.paused) {
        for (const b of eng.bodies) if (b.H > .5 && !b.hab) { b.hab = 1; say(b, `🌱 ${b.name} è abitabile`); }
        if ((clock += dt) > 7) { clock = 0; const b = pick(eng.bodies.filter(x => x.colony)); if (b) fate(b); }
      }
      for (const s of eng.bodies) if (s.dyson && !swarms.has(s.id)) swarms.set(s.id, swarm());
      for (const [id, m] of swarms) { const s = eng.get(id), p = rend.dp.get(id); if (!s?.dyson || !p) { rend.scene.remove(m); swarms.delete(id); continue; } m.position.copy(p); m.scale.setScalar(visR(s)); m.rotation.y += dt * .15; m.count = s.dyson * 320 | 0; }
      for (let i = bals.length - 1; i >= 0; i--) {
        const o = bals[i], p = rend.dp.get(o.id);
        if ((o.t -= dt) < 0 || !eng.get(o.id)) { o.d.remove(); bals.splice(i, 1); continue; }
        if (!p) continue; v.copy(p).project(rend.cam); o.d.style.display = v.z < 1 ? '' : 'none';
        o.d.style.left = Math.max(105, Math.min(innerWidth - 105, (v.x + 1) / 2 * innerWidth)) + 'px'; o.d.style.top = Math.max(110, Math.min(innerHeight - 200, (1 - v.y) / 2 * innerHeight)) + 'px';
      }
    }
  };
}
// menu principale, grafica, modalità di gioco, tempo a pop-up, tastiera e mouse
let PQ = 1;
function settings({ S, eng, bio, rend, rig, ui, select, follow, loadPreset }) {
  const q = s => $.querySelector(s), flt = q('#flt'), bar = q('.bar'), dock = q('#dock');
  const tool = t => [...q('#rail').children].find(b => b.textContent === t)?.click();
  const panels = ['#pal', '#flt', '#rail', '#list', '#sheet', '#help'], shut = () => panels.forEach(p => q(p).classList.add('hid'));
  const pill = el('tm', ''); let idle = 0;
  pill.onclick = () => { bar.classList.toggle('open'); idle = 0; };
  for (const t of ['pointerdown', 'input']) bar.addEventListener(t, () => { idle = 0; });

  let gfx = { res: 2, par: 1, glow: 1 }; try { Object.assign(gfx, JSON.parse(localStorage.getItem('gfx'))); } catch {}
  const sel = (id, label, opts, cur) => `<label>${label}<select id="${id}">${opts.map(([v, t]) => `<option value="${v}"${v == cur ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const modes = [['free', '🪐 Sistema libero'], ['void', '🌌 Vuoto totale'], ['evo', '🧬 Evoluzione'], ['chaos', '💥 Caos'], ['mis', '🏆 Missioni']];
  const menu = el('menu', '', `<h2>Sandbox del Sistema Solare</h2><button data-a="close">▶ Continua</button><h3>Modalità di gioco</h3><div class="m">${modes.map(([v, t]) => `<button data-m="${v}">${t}</button>`).join('')}</div>
<h3>Grafica</h3>${sel('gr', 'Risoluzione', [[1, '1×'], [1.5, '1,5×'], [2, '2×'], [3, 'Massima (3×)']], gfx.res)}${sel('gp', 'Effetti particellari', [[.6, 'Bassi'], [1, 'Medi'], [1.35, 'Alti'], [1.7, 'Ultra (PC potenti)']], gfx.par)}${sel('gg', 'Bagliore', [[1, 'Acceso'], [0, 'Spento']], gfx.glow)}
<h3>Simulazione</h3><div id="sim"></div><button data-a="scen">🗺️ Scenari e livelli</button><button data-a="help">❓ Aiuto</button>
<p>Mouse: trascina per ruotare, tasto destro o centrale per spostare, rotella per lo zoom, doppio clic per seguire. Tasti: Spazio pausa, [ ] velocità, WASD sposta, frecce ruotano, + − zoom, N crea, B corpi, M meteore, T strumenti, V tempo, F segui, Canc elimina, G gravità, C cinema, Ctrl+Z annulla, Ctrl+S salva, Esc menu.</p>`);
  for (const [id, label] of [['fm', 'Fisica'], ['fs', 'Scala'], ['fb', 'Vita']]) { const l = $.createElement('label'); l.textContent = label; l.appendChild(q('#' + id)); q('#sim').appendChild(l); }
  q('#fd')?.remove();

  let sky;
  const apply = () => {
    rend.dprCap = gfx.res; rend.manual = true; rend.resize(); PQ = gfx.par; eng.dk = gfx.par; rend.comp.passes[1].enabled = !!gfx.glow;
    if (sky) { rend.sky.remove(sky); sky.geometry.dispose(); }
    const n = Math.round(Math.max(0, gfx.par - .6) * 12000), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = Math.random() * 2 - 1, t = Math.random() * 6.2832, r = Math.sqrt(1 - y * y); a.set([r * Math.cos(t) * 19000, y * 19000, r * Math.sin(t) * 19000], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    sky = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfd4ff, size: 1.3, sizeAttenuation: false })); rend.sky.add(sky);
  };
  const close = () => menu.classList.add('hid'), openMenu = () => { shut(); menu.classList.remove('hid'); };
  const start = m => {
    S.chaos = m === 'chaos'; bio.accel = m === 'evo' ? 2e7 : 2e6; q('#fb').value = m === 'evo' ? '20000000' : '2000000';
    S.preset = m === 'void' ? 'void' : m === 'chaos' ? 'chaos' : 'solar'; loadPreset(S.preset); close(); shut();
    if (m === 'void') q('#bn').click(); if (m === 'mis') tool('🏆 Missioni');
    if (m === 'evo') { const t = eng.bodies.find(b => b.name === 'Terra'); if (t) bio.seed(t, 3); }
  };
  menu.onclick = e => {
    const { a, m } = e.target.dataset; if (m) return start(m); if (!a) return; close();
    if (a === 'scen') { shut(); q('#bm').click(); } if (a === 'help') q('#help').classList.remove('hid');
  };
  menu.onchange = e => {
    const t = e.target;
    if (['fm', 'fs', 'fb'].includes(t.id)) return flt.onchange(e);
    gfx[{ gr: 'res', gp: 'par', gg: 'glow' }[t.id]] = +t.value; apply();
    try { localStorage.setItem('gfx', JSON.stringify(gfx)); } catch {}
  };
  apply();
  dock.lastElementChild.innerHTML = '<b>☰</b>Menu'; dock.lastElementChild.onclick = openMenu;

  const pad = q('#pad');
  pad.addEventListener('wheel', e => { e.preventDefault(); rig.zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
  const fg = new Map(); let gap = 0;
  pad.addEventListener('pointerdown', e => { if (e.isPrimary) fg.clear(); fg.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  pad.addEventListener('pointermove', e => { const p = fg.get(e.pointerId); if (!p || fg.size < 2) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; const [a, b] = [...fg.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; if (gap) rig.zoom(gap / d); gap = d; rig.pan(dx / 2, dy / 2); });
  for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, e => { fg.delete(e.pointerId); gap = 0; });
  q('canvas').addEventListener('dblclick', () => ui.sel && follow(ui.sel));

  addEventListener('keydown', e => {
    if (e.repeat || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.code, ctrl = e.ctrlKey || e.metaKey, dk = i => dock.children[i].click();
    if (ctrl) { if (k === 'KeyZ') { e.preventDefault(); tool('↶ Indietro'); } if (k === 'KeyS') { e.preventDefault(); tool('💾 Salva'); } return; }
    const del = () => [...$.querySelectorAll('#ib button')].find(b => b.textContent === 'Elimina')?.click();
    ({ KeyN: () => dk(0), KeyB: () => dk(1), KeyM: () => dk(2), KeyT: () => dk(3), KeyV: () => pill.click(), KeyF: () => ui.sel && follow(ui.sel), Delete: del, Backspace: del,
      KeyG: () => tool('🕸 Gravità'), KeyC: () => tool('🎬 Cinema'), KeyH: () => tool('❓ Aiuto'),
      Escape: () => { if (!menu.classList.contains('hid')) close(); else if (panels.some(p => !q(p).classList.contains('hid'))) shut(); else if (ui.sel) select(null); else openMenu(); } })[k]?.();
  });
  // indicatori: in scala reale i pianeti lontani sono minuscoli
  const mg = new THREE.BufferGeometry(), mp = new Float32Array(1200), mc = new Float32Array(1200), col = new THREE.Color();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('color', new THREE.BufferAttribute(mc, 3));
  const marks = new THREE.Points(mg, new THREE.PointsMaterial({ size: 8, sizeAttenuation: false, vertexColors: true })); marks.frustumCulled = false; rend.scene.add(marks);
  const chip = el('chip', 'hid', '<span></span><button>✋ Muovi vista</button><button>✕ Fine</button>'), [info, look, end] = chip.children;
  look.onclick = () => { S.look = !S.look; look.classList.toggle('on', S.look); };
  end.onclick = () => { S.place = null; };
  const world = dt => {
    let n = 0; for (const b of eng.bodies) { const p = !b.test && n < 400 && rend.dp.get(b.id); if (!p) continue; mp.set([p.x, p.y, p.z], n * 3); col.set(b.color).toArray(mc, n * 3); n++; }
    mg.setDrawRange(0, n); mg.attributes.position.needsUpdate = mg.attributes.color.needsUpdate = true; marks.visible = rend.mode === 'real';
    chip.classList.toggle('hid', !S.place); if (!S.place) S.look = false; else info.textContent = `📌 ${S.place}: tocca lo spazio per l’orbita, un corpo per colpirlo`;
    if (S.after && (S.wait -= dt) < 0 && !eng.bodies.some(b => b.fluid)) { S.ts = S.after; S.after = 0; }
  };
  let last = '';
  return {
    tick(dt) {
      world(dt);
      if (bar.classList.contains('open') && (idle += dt) > 6) bar.classList.remove('open');
      const t = S.paused ? '⏸ In pausa' : `⏱ ${+(+S.ts).toPrecision(2)} a/s`; if (t !== last) pill.textContent = last = t;
    }
  };
}
