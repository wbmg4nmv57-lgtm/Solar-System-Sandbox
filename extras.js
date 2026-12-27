import * as THREE from 'three';
import { grow, GK, makeBody, orbitState, starProps, solar } from './physics.js';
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
  const help = el('help', 'pnl hid', '<b>Come si gioca</b><p>Un dito ruota la vista, due dita ingrandiscono. Tocca un corpo per modificarlo.</p><p><b>＋</b>: scegli un oggetto, poi tocca per metterlo in orbita o trascina per lanciarlo (oltre 141% sfugge).</p><p><b>☄</b>: meteore. <b>☰</b>: scenari, livelli e qualità.</p><button>Ho capito</button>');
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
  pad.onpointerdown = e => { start = [e.clientX, e.clientY]; pad.setPointerCapture(e.pointerId); draw(...start); };
  pad.onpointermove = e => { if (start) draw(e.clientX, e.clientY); };
  pad.onpointercancel = () => { start = null; };
  pad.onpointerup = e => { if (!start) return; place(start[0], start[1], e.clientX - start[0], e.clientY - start[1]); draw(...start); start = null; tx.textContent = ''; };
  const rebuild = b => { const M = rend.M.get(b.id); if (M) { rend.free(M); rend.M.delete(b.id); } };
  const more = extend(ctx), lab = fluidLab(ctx);
  return {
    fx(e) {
      more.fx(e); lab.fx(e);
      const big = ['supernova', 'merge', 'collision', 'fragment'].includes(e.type);
      if (!big && e.type !== 'impact') return;
      sound(big ? 2 : .8, big ? 300 : 600);
      let t, best = .1; for (const b of eng.bodies) { if (b.test || b.type === 'star') continue; const d = Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z); if (d < best) { best = d; t = b; } }
      if (t) t.heat = big ? 1 : Math.min(1, (t.heat || 0) + .45);
    },
    tick(dt) {
      more.tick(dt); lab.tick(dt);
      pad.classList.toggle('hid', !S.place);
      for (const b of eng.bodies) {
        if (b.heat > 0) b.heat = Math.max(0, b.heat - dt * .05);
        const u = rend.M.get(b.id)?.mat?.uniforms; if (!u) continue; const T = b.clim?.T ?? 280;
        if (u.uWob) u.uWob.value = b.heat || 0;
        u.uHeat.value = b.band ? 0 : Math.max(b.heat || 0, b.lava ? .85 : 0, Math.min(1, Math.max(0, (T - 600) / 700)));
        u.uIce.value = b.atm.h2o > 0 ? Math.min(1, Math.max(0, (265 - T) / 60)) : 0;
      }
      if (well.visible && ++fm % 3 === 0) {
        const src = eng.bodies.filter(b => !b.test && rend.dp.has(b.id)).map(b => [rend.dp.get(b.id), Math.min(16, .5 * (b.m / ME) ** .25)]), a = wg.attributes.position;
        for (let i = 0; i < a.count; i++) { let y = -1; for (const [p, k] of src) y -= k / (1 + ((a.getX(i) - p.x) ** 2 + (a.getZ(i) - p.z) ** 2) / (6 + k * k * .2)); a.setY(i, y); }
        a.needsUpdate = true;
      }
      slow = dt > .04 ? slow + dt : Math.max(0, slow - dt);
      if (slow > 4 && rend.dprCap > 1) { rend.dprCap = 1; rend.resize(); slow = 0; ui.log('Qualità ridotta per fluidità'); }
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
    field('Rallentatore sugli urti', 'checkbox', slowmo, v => { slowmo = v; });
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
    fx(e) { seen[e.type] = 1; if (slowmo && slowT <= 0 && ['collision', 'fragment', 'supernova'].includes(e.type)) { oldTs = S.ts; S.ts *= .15; slowT = 2.5; } },
    tick(dt) {
      if (slowT > 0 && (slowT -= dt) <= 0) S.ts = oldTs;
      if (cine) rig.yaw += dt * .1;
      if ((snap += dt) > 10) { snap = 0; remember(); }
      if (events && !S.paused && (clock += dt) > 30) { clock = 0; happen(); }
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

// SPH: idrodinamica a particelle con autogravità (G = M = R = 1). kind: 'neb' (gas isotermo), 'star' (politropo 5/3), 'rock' (nucleo di ferro e mantello)
function sph(kind, { q = .15, v = 1.2, ang = 45 } = {}) {
  const MAX = 900, f = () => new Float32Array(MAX), x = new Float32Array(MAX * 3), w = new Float32Array(MAX * 3), ac = new Float32Array(MAX * 3), m = f(), n = f(), n0 = f(), A = f(), heat = f(), core = f(), body = f(), col = new Float32Array(MAX * 3);
  const I = new Uint16Array(150000), J = new Uint16Array(150000), Rr = new Float32Array(150000), rock = kind === 'rock', neb = kind === 'neb';
  let N = 0, t = 0, s0;
  const ball = (num, M, R, c, u, id) => {
    const s = (4.19 * R ** 3 / num) ** (1 / 3), k = Math.ceil(R / s) + 1; s0 ||= s; const first = N;
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (let l = -k; l <= k; l++) {
      const p = [(i + (l & 1) / 2) * s, (j + (l & 1) / 2) * s, l * s].map(a => a + (Math.random() - .5) * s * (neb ? .9 : .1)), r = Math.hypot(...p);
      if (r > R || N >= MAX) continue;
      for (let d = 0; d < 3; d++) { x[N * 3 + d] = p[d] + c[d]; w[N * 3 + d] = u[d]; }
      core[N] = rock && r < .55 * R ? 1 : 0; n0[N] = num / (4.19 * R ** 3); body[N] = id; N++;
    }
    let tot = 0; for (let i = first; i < N; i++) tot += 1 + core[i]; for (let i = first; i < N; i++) m[i] = M * (1 + core[i]) / tot;
  };
  if (neb) { ball(750, 1, 1.4, [0, 0, 0], [0, 0, 0], 0); for (let i = 0; i < N; i++) { w[i * 3] = -.35 * x[i * 3 + 2]; w[i * 3 + 2] = .35 * x[i * 3]; } }
  else {
    const R2 = q ** .3, sum = 1 + R2, ve = Math.sqrt(2 * (1 + q) / sum), vi = Math.max(1, v) * ve, d0 = sum * 1.6;
    const u0 = Math.sqrt(vi * vi - ve * ve + 2 * (1 + q) / d0), off = sum * Math.sin(ang / 57.3) * vi / u0, dx = Math.sqrt(Math.max(.1, d0 * d0 - off * off)), a = q / (1 + q), b = 1 / (1 + q);
    ball(Math.round(650 / (1 + q * .7)), 1, 1, [-dx * a, 0, -off * a], [u0 * a, 0, 0], 0);
    ball(Math.max(40, Math.round(650 * q / (1 + q * .7))), q, R2, [dx * b, 0, off * b], [-u0 * b, 0, 0], 1);
  }
  const H = s0 * 2.3, W = 15 / (Math.PI * H ** 3), G = 45 / (Math.PI * H ** 4), e2 = s0 * s0, cs = rock ? 2 : neb ? .35 : 1.1;
  function step(dt) {
    ac.fill(0); n.fill(W); let K = 0;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = i * 3, b = j * 3, dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], r2 = dx * dx + dy * dy + dz * dz, g = 1 / ((r2 + e2) * Math.sqrt(r2 + e2)), gi = g * m[j], gj = g * m[i];
      ac[a] -= dx * gi; ac[a + 1] -= dy * gi; ac[a + 2] -= dz * gi; ac[b] += dx * gj; ac[b + 1] += dy * gj; ac[b + 2] += dz * gj;
      if (r2 < H * H && K < 150000) { const r = Math.sqrt(r2), k = (1 - r / H) ** 3 * W; n[i] += k; n[j] += k; I[K] = i; J[K] = j; Rr[K++] = r; }
    }
    for (let i = 0; i < N; i++) { const P = rock ? .35 * Math.max(0, (n[i] / n0[i]) ** 3 - 1) : neb ? .06 * m[i] * n[i] : .42 * (m[i] * n[i]) ** 1.6667; A[i] = P / (n[i] * n[i]); }
    for (let k = 0; k < K; k++) {
      const i = I[k], j = J[k], a = i * 3, b = j * 3, r = Rr[k] || 1e-6, dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], vr = dx * (w[a] - w[b]) + dy * (w[a + 1] - w[b + 1]) + dz * (w[a + 2] - w[b + 2]), grad = G * (1 - r / H) ** 2 / r;
      let vis = 0; if (vr < 0) { const mu = s0 * vr / (r * r + .01 * e2); vis = (m[i] + m[j]) * (-cs * mu + 2 * mu * mu) / (n[i] + n[j]); const h = -vis * grad * vr; heat[i] += h * dt / m[i] * .12; heat[j] += h * dt / m[j] * .12; }
      const F = (A[i] + A[j] + vis) * grad, fi = F / m[i], fj = F / m[j];
      ac[a] += dx * fi; ac[a + 1] += dy * fi; ac[a + 2] += dz * fi; ac[b] -= dx * fj; ac[b + 1] -= dy * fj; ac[b + 2] -= dz * fj;
    }
    const mean = [[0, 0, 0, 0], [0, 0, 0, 0]], relax = !neb && t < .35;
    if (relax) for (let i = 0; i < N; i++) { const M = mean[body[i]]; for (let d = 0; d < 3; d++) M[d] += w[i * 3 + d]; M[3]++; }
    for (let i = 0; i < N; i++) for (let d = 0; d < 3; d++) {
      const a = i * 3 + d; w[a] += ac[a] * dt;
      if (relax) { const M = mean[body[i]], u = M[d] / M[3]; w[a] = u + (w[a] - u) * .93; }
      x[a] += w[a] * dt;
    }
    if (relax) heat.fill(0);
    t += dt;
  }
  function paint() {
    for (let i = 0; i < N; i++) {
      const h = Math.min(1.5, heat[i]), rho = Math.min(1, Math.max(0, Math.log10(n[i] / n0[i] + .01) / 2));
      const c = neb ? [.2 + 1.6 * rho, .12 + 1.2 * rho * rho, .65 - .2 * rho] : rock ? (core[i] ? [.5 + h, .22 + h * .45, .18] : [(body[i] ? .2 : .34) + h * 1.3, .24 + h * .4, (body[i] ? .4 : .18) + h * .05]) : [1.2, (body[i] ? .3 : .55) + h * .7, .15 + h];
      col.set(c, i * 3);
    }
  }
  return { x, col, step, paint, get N() { return N; }, get t() { return t; }, s: s0, neb, gas: !rock };
}
// fine SPH
function fluidLab({ S, rend, eng }) {
  const cam = new THREE.PerspectiveCamera(50, 1, .05, 200), scene = new THREE.Scene(), pass = rend.comp.passes[0];
  const mat = new THREE.ShaderMaterial({ uniforms: { uS: { value: 1 }, uGas: { value: 0 } }, vertexColors: true,
    vertexShader: 'uniform float uS;varying vec3 c;void main(){c=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=uS/-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform float uGas;varying vec3 c;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;if(uGas>.5)gl_FragColor=vec4(c,exp(-3.*r)*.2);else{vec3 N=vec3(q.x,-q.y,sqrt(1.-r));gl_FragColor=vec4(c*(.2+.95*max(dot(N,vec3(-.5,.6,.62)),0.)),1.);}}' });
  const view = el('lab', 'hid', '<b></b><div></div>'), info = view.firstChild, bar = view.lastChild, o = { q: .15, v: 1.2, ang: 45 };
  let at = -1e9, sim, pts, kind, auto = true, was, yaw = 0, pitch = .7, last;
  const run = (k, p) => {
    Object.assign(o, p); kind = k; if (!sim) { was = S.paused; S.paused = true; }
    sim = sph(k, o); if (pts) { scene.remove(pts); pts.geometry.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sim.x, 3)); g.setAttribute('color', new THREE.BufferAttribute(sim.col, 3)); g.setDrawRange(0, sim.N);
    pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
    mat.uniforms.uGas.value = sim.gas ? 1 : 0; mat.blending = sim.gas ? THREE.AdditiveBlending : THREE.NormalBlending; mat.transparent = sim.gas; mat.depthWrite = !sim.gas; mat.needsUpdate = true;
    pass.scene = scene; pass.camera = cam; view.classList.remove('hid'); document.body.classList.add('fluid');
  };
  const close = () => { pass.scene = rend.scene; pass.camera = rend.cam; view.classList.add('hid'); document.body.classList.remove('fluid'); sim = null; S.paused = was; };
  const btn = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; bar.appendChild(b); return b; };
  btn('☁️ Nebulosa', () => run('neb')); btn('🌍 Pianeti', () => run('rock')); btn('⭐ Stelle', () => run('star'));
  for (const [t, k, min, max] of [['Velocità (×fuga)', 'v', 1, 4], ['Angolo °', 'ang', 0, 80], ['Rapporto masse', 'q', .05, 1]]) {
    const l = document.createElement('label'), i = document.createElement('input'); Object.assign(i, { type: 'range', min, max, step: (max - min) / 100, value: o[k] });
    const sh = () => { l.firstChild.textContent = t + ' ' + (+o[k]).toFixed(k === 'ang' ? 0 : 2); }; l.append('', i); sh();
    i.onchange = () => { o[k] = +i.value; sh(); if (kind !== 'neb') run(kind); }; bar.appendChild(l);
  }
  const ab = btn('Apri da solo: sì', () => { auto = !auto; ab.textContent = 'Apri da solo: ' + (auto ? 'sì' : 'no'); });
  btn('✕ Chiudi', close);
  view.onpointerdown = e => { last = e.target === view ? [e.clientX, e.clientY] : null; };
  view.onpointermove = e => { if (!last) return; yaw -= (e.clientX - last[0]) * .008; pitch = Math.max(-1.5, Math.min(1.5, pitch + (e.clientY - last[1]) * .008)); last = [e.clientX, e.clientY]; };
  view.onpointerup = view.onpointercancel = () => { last = null; };
  const open = document.createElement('button'); open.textContent = '🔬 Fluidi'; document.querySelector('#rail').prepend(open); open.onclick = () => run('neb');
  return {
    fx(e) { if (!['collision', 'fragment', 'merge'].includes(e.type)) return; const L = eng.last; eng.last = null; if (auto && !sim && L && performance.now() - at > 6e4) { at = performance.now(); run(L.k, L); } },
    tick() {
      if (!sim) return; S.paused = true;
      sim.step(sim.neb ? .006 : .01); sim.step(sim.neb ? .006 : .01); sim.paint();
      pts.geometry.attributes.position.needsUpdate = pts.geometry.attributes.color.needsUpdate = true;
      const d = sim.neb ? 4.5 : 7, c = rend.r.domElement; cam.aspect = innerWidth / innerHeight; cam.fov = 50; cam.updateProjectionMatrix();
      const dist = d * Math.max(1, .8 / cam.aspect);
      cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist); cam.lookAt(0, 0, 0);
      mat.uniforms.uS.value = sim.s * (sim.gas ? 3.6 : 1.9) * c.height / .933;
      info.textContent = sim.neb ? `Collasso di una nube di 1 M☉ · ${(sim.t * 26000 / 1000).toFixed(1)} mila anni` : `${kind === 'star' ? 'Urto stellare' : 'Impatto planetario'} · ${(sim.t * (kind === 'star' ? 1594 : 806) / 3600).toFixed(2)} ore`;
    }
  };
}
