import * as THREE from 'three';
import { starProps } from '../core/physicsEngine.js';
import { STAGES, facColor, habitableZone } from '../core/astrobiologyEngine.js';

const EXAG = 600, _w = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), ZERO = new THREE.Vector3(), SPH = new THREE.SphereGeometry(1, 40, 28);
// Scala radiale: logaritmica (didattica, r' = 12·ln(1+8r)) o lineare (reale, 14 unità per AU). Le lune/detriti vicini usano un'esagerazione fissa.
export const fr = (r, m) => m === 'log' ? Math.log1p(8 * r) * 12 : r * 14;
const kf = (r, m) => r < 1e-7 ? (m === 'log' ? 96 : 14) : fr(r, m) / r;
export const visR = b => b.type === 'star' ? Math.min(4, Math.max(.5, .45 * (b.r / 6371) ** .4)) : b.test ? .12 : Math.max(.12, .45 * (b.r / 6371) ** .4);
let _g, _rg;
const tex = draw => { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
export const glowTexture = () => _g ||= tex(x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
export const ringTexture = () => _rg ||= tex(x => { const g = x.createRadialGradient(32, 32, 20, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.7, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });

const VS = `varying vec3 vN,vP,vL;void main(){vL=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
// Pianeta procedurale: rumore fBm 3D (rocce) o bande sinusoidali perturbate (giganti gassosi), luce lambertiana dal Sole e luci notturne se industrializzato
const FS = `uniform vec3 uCol,uSun;uniform float uBand,uSeed,uLife;varying vec3 vN,vP,vL;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.;a*=.5;}return s;}
void main(){vec3 u=normalize(vL),p=u*3.+uSeed;float q=fbm(p);float t=uBand>.5?.5+.5*sin(u.y*10.+q*4.):q;vec3 c=uCol*(.5+.8*t);
float d=max(dot(normalize(vN),normalize(uSun-vP)),0.);c*=.03+d;c+=vec3(1.,.8,.4)*uLife*(1.-smoothstep(0.,.12,d))*step(.68,fbm(p*4.))*.9;gl_FragColor=vec4(c,1.);}`;
const AVS = `varying vec3 vN,vV;void main(){vN=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);vV=m.xyz;gl_Position=projectionMatrix*m;}`;
const AFS = `uniform vec3 uCol;uniform float uA;varying vec3 vN,vV;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(-vV))),3.);gl_FragColor=vec4(uCol*f*1.6,f*uA);}`;

const starColor = b => { const T = starProps(b.m).T, a = new THREE.Color(0xfff2c0); return T < 5800 ? new THREE.Color(0xff6a3a).lerp(a, Math.max(0, (T - 3000) / 2800)) : a.lerp(new THREE.Color(0xbcd4ff), Math.min(1, (T - 5800) / 4200)); };
const atmColor = b => b.atm.co2 > .5 ? 0xe8b060 : b.atm.o2 > .05 ? 0x5aa0ff : b.atm.p > 500 ? b.color : 0x9bb4cc;
const geo = (n, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); if (col) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setDrawRange(0, 0); return g; };

export class CelestialRenderer {
  constructor(canvas, labEl, eng) {
    this.eng = eng; this.lab = labEl; this.mode = 'log'; this.dprCap = 2; this.frame = 0; this.M = new Map(); this.dp = new Map(); this.anc = new Map(); this.big = []; this.hzKey = ''; this.fc = new Map();
    this.f = { names: true, dist: false, fac: true, orbits: true, pred: false, hz: true, grid: false, belt: true, bio: true };
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(55, 1, .05, 40000); this.sunU = { value: new THREE.Vector3() };
    const sg = new THREE.BufferGeometry(), sa = new Float32Array(4500);
    for (let i = 0; i < 1500; i++) { const u = Math.random() * 2 - 1, t = Math.random() * 6.2832, s = Math.sqrt(1 - u * u); sa.set([s * Math.cos(t) * 20000, u * 20000, s * Math.sin(t) * 20000], i * 3); }
    sg.setAttribute('position', new THREE.BufferAttribute(sa, 3));
    this.sky = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xaab8ff, size: 1.4, sizeAttenuation: false })); this.sky.frustumCulled = false;
    this.pts = new THREE.Points(geo(700), new THREE.PointsMaterial({ color: 0xb0a898, size: 2, sizeAttenuation: false }));
    this.ships = new THREE.Points(geo(80, 1), new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true }));
    this.bl = new THREE.LineSegments(geo(600, 1), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .75 }));
    this.pred = new THREE.Line(geo(362), new THREE.LineBasicMaterial({ color: 0xffd36b, transparent: true, opacity: .8 }));
    this.hz = new THREE.Mesh(new THREE.RingGeometry(1, 1.1, 8), new THREE.MeshBasicMaterial({ color: 0x55e08f, transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false }));
    this.grid = new THREE.GridHelper(600, 60, 0x335577, 0x1a2740); this.grid.material.transparent = true; this.grid.material.opacity = .4;
    for (const o of [this.pts, this.ships, this.bl, this.pred]) o.frustumCulled = false;
    this.scene.add(this.sky, this.pts, this.ships, this.bl, this.pred, this.hz, this.grid);
    this.resize();
  }
  resize() { this.W = innerWidth; this.H = innerHeight; this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.dprCap)); this.r.setSize(this.W, this.H, false); this.cam.aspect = this.W / this.H; this.cam.updateProjectionMatrix(); }
  setScale(m) { this.mode = m; for (const M of this.M.values()) if (M.trail) M.trail.cnt = 0; }
  col(f) { let c = this.fc.get(f); if (!c) this.fc.set(f, c = new THREE.Color(f[0] === '#' ? f : facColor(f))); return c; }
  sp(b, o) { const k = kf(Math.hypot(b.x, b.y, b.z), this.mode); return o.set(b.x * k, b.y * k, b.z * k); }
  anchor(b) { // padre per le lune; per le particelle il pianeta più vicino entro 0.05 AU
    if (b.parent) return this.eng.get(b.parent) || null; if (!b.test) return null;
    let best = null, bd = .05; for (const p of this.big) { const d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z); if (d < bd) { bd = d; best = p; } } return best;
  }
  disp(b, o) { // posizione di rendering; restituisce l'ancora (o null)
    const A = this.anchor(b); if (!A) { this.sp(b, o); return null; }
    const dx = b.x - A.x, dy = b.y - A.y, dz = b.z - A.z, d = Math.hypot(dx, dy, dz);
    const E = b.parent || d < .02 ? EXAG : EXAG + (kf(Math.hypot(A.x, A.y, A.z), this.mode) - EXAG) * (d - .02) / .03;
    this.sp(A, o); o.x += dx * E; o.y += dy * E; o.z += dz * E; return A;
  }
  glow(g, col, size) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(size); g.add(s); return s; }
  build(b) {
    const g = new THREE.Group(), vr = visR(b), M = { g };
    if (b.type === 'star') { const c = starColor(b); M.mesh = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: c })); M.glow = this.glow(g, c, vr * 7); }
    else if (b.test) { M.mesh = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: b.color })); M.glow = this.glow(g, b.type === 'comet' ? 0x9fd8ff : 0xff9944, vr * 8); }
    else {
      M.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uCol: { value: new THREE.Color(b.color) }, uSun: this.sunU, uBand: { value: b.band ? 1 : 0 }, uSeed: { value: b.id * 7.3 }, uLife: { value: 0 } } });
      M.mesh = new THREE.Mesh(SPH, M.mat);
      M.atm = new THREE.Mesh(SPH, new THREE.ShaderMaterial({ vertexShader: AVS, fragmentShader: AFS, uniforms: { uCol: { value: new THREE.Color(atmColor(b)) }, uA: { value: .5 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      M.atm.scale.setScalar(vr * 1.09); g.add(M.atm);
      if (b.rings) { const rg = new THREE.Mesh(new THREE.RingGeometry(vr * 1.35, vr * 2.4, 64), new THREE.MeshBasicMaterial({ color: 0xc9b98f, side: THREE.DoubleSide, transparent: true, opacity: .55 })); rg.rotation.x = Math.PI / 2 + .47; g.add(rg); }
      M.life = this.glow(g, 0x66ff99, vr * 3); M.life.visible = false;
    }
    M.mesh.scale.setScalar(vr); g.add(M.mesh); this.scene.add(g);
    const N = 200, line = new THREE.Line(geo(N), new THREE.LineBasicMaterial({ color: b.type === 'meteor' ? 0xffaa55 : b.color, transparent: true, opacity: .55 }));
    line.frustumCulled = false; this.scene.add(line); M.trail = { line, cnt: 0, aid: 0 };
    if (b.type !== 'meteor') { M.lab = document.createElement('div'); M.lab.className = 'lb'; this.lab.appendChild(M.lab); }
    return M;
  }
  free(M) {
    M.g.traverse(o => { if (o.geometry && !o.isSprite && o.geometry !== SPH) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.scene.remove(M.g, M.trail.line); M.trail.line.geometry.dispose(); M.trail.line.material.dispose(); if (M.lab) M.lab.remove();
  }
  trail(M, p, A) {
    const T = M.trail, N = 200, e = (N - 1) * 3, ap = A ? this.dp.get(A.id) : null, ax = ap ? ap.x : 0, ay = ap ? ap.y : 0, az = ap ? ap.z : 0, id = A ? A.id : 0;
    if (T.aid !== id) { T.aid = id; T.cnt = 0; }
    T.line.position.set(ax, ay, az); const L = T.line.geometry.attributes.position.array, x = p.x - ax, y = p.y - ay, z = p.z - az;
    if (T.cnt && (x - L[e]) ** 2 + (y - L[e + 1]) ** 2 + (z - L[e + 2]) ** 2 < .01) return;
    L.copyWithin(0, 3); L[e] = x; L[e + 1] = y; L[e + 2] = z; if (T.cnt < N) T.cnt++;
    T.line.geometry.setDrawRange(N - T.cnt, T.cnt); T.line.geometry.attributes.position.needsUpdate = true;
  }
  text(b) {
    let t = b.name, st = this.eng.star;
    if (this.f.dist && st && b !== st) t += ` ${Math.hypot(b.x - st.x, b.y - st.y, b.z - st.z).toFixed(2)} AU`;
    if (this.f.fac && b.life.stage > 0) t += ` · ${STAGES[b.life.stage]}${b.colony ? ' [' + b.colony.fac + ']' : ''}`;
    return t;
  }
  update(dt, astro) {
    const E = this.eng, B = E.bodies, fm = ++this.frame; this.big = B.filter(b => !b.test && b.type !== 'star' && !b.parent);
    if (this.nb !== B.length) { this.nb = B.length; const ids = new Set(B.map(b => b.id)); for (const m of [this.dp, this.anc]) for (const k of [...m.keys()]) if (!ids.has(k)) m.delete(k); }
    for (const b of B) { let v = this.dp.get(b.id); if (!v) this.dp.set(b.id, v = new THREE.Vector3()); this.anc.set(b.id, this.disp(b, v)); }
    const st = E.star; if (st) this.sunU.value.copy(this.dp.get(st.id));
    let n = 0; const P = this.pts.geometry.attributes.position.array;
    for (const b of B) {
      if (b.test && (b.type === 'asteroid' || b.type === 'debris')) {
        if ((b.type === 'asteroid' && !this.f.belt) || n >= 700) continue; const p = this.dp.get(b.id); P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; n++; continue;
      }
      let M = this.M.get(b.id); if (!M) this.M.set(b.id, M = this.build(b)); M.f = fm;
      const p = this.dp.get(b.id); M.g.position.copy(p);
      if (M.mat) {
        M.mesh.rotation.y += dt * 2; M.mat.uniforms.uLife.value = b.life.stage >= 4 ? 1 : 0;
        if (fm % 15 === 0) { M.atm.visible = b.atm.p > .05; M.atm.material.uniforms.uCol.value.set(atmColor(b)); M.atm.material.uniforms.uA.value = Math.min(1, .25 + Math.log10(1 + b.atm.p) * .35); }
        M.life.visible = this.f.bio && b.life.stage > 0; if (M.life.visible) { M.life.material.color.copy(b.life.stage < 3 ? this.col('#66ff99') : this.col(b.life.fac || b.name)); M.life.scale.setScalar(visR(b) * (2 + b.life.stage)); }
      }
      M.trail.line.visible = this.f.orbits || b.type === 'meteor'; this.trail(M, p, this.anc.get(b.id));
      if (M.lab && fm % 12 === 0) M.lab.textContent = this.text(b);
    }
    this.pts.geometry.setDrawRange(0, n); this.pts.geometry.attributes.position.needsUpdate = true;
    for (const [id, M] of this.M) if (M.f !== fm) { this.free(M); this.M.delete(id); }
    // zona abitabile dinamica attorno alla stella primaria
    const z = st && habitableZone(st); this.hz.visible = this.f.hz && !!z && z.outer > .01;
    if (this.hz.visible) { const key = z.inner.toFixed(3) + z.outer.toFixed(3) + this.mode; if (key !== this.hzKey) { this.hzKey = key; this.hz.geometry.dispose(); this.hz.geometry = new THREE.RingGeometry(fr(z.inner, this.mode), fr(z.outer, this.mode), 128); this.hz.geometry.rotateX(-Math.PI / 2); } this.hz.position.copy(this.dp.get(st.id)); }
    this.grid.visible = this.f.grid;
    // layer biosfera: rotte di rifornimento, linee di guerra, flotte
    const bp = this.bl.geometry.attributes.position.array, bc = this.bl.geometry.attributes.color.array, sp = this.ships.geometry.attributes.position.array, sc = this.ships.geometry.attributes.color.array; let k = 0, s = 0;
    if (this.f.bio && astro) {
      const seg = (a, b, c) => { const pa = this.dp.get(a), pb = this.dp.get(b); if (k >= 300 || !pa || !pb) return; bp.set([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z], k * 6); bc.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6); k++; };
      for (const b of B) if (b.colony && b.colony.from) seg(b.colony.from, b.id, this.col(b.colony.fac));
      const red = new THREE.Color(1, .2 + .2 * Math.sin(fm * .2), .15); for (const w of astro.wars) seg(w.from, w.to, red);
      for (const f of astro.fleets) {
        const a = this.dp.get(f.from), b = this.dp.get(f.to); if (s >= 80 || !a || !b) continue; const u = Math.min(1, f.t / f.dur), c = this.col(f.fac);
        sp.set([a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + Math.sin(Math.PI * u) * 2, a.z + (b.z - a.z) * u], s * 3); sc.set([c.r, c.g, c.b], s * 3); s++;
      }
    }
    this.bl.geometry.setDrawRange(0, k * 2); this.bl.geometry.attributes.position.needsUpdate = this.bl.geometry.attributes.color.needsUpdate = true;
    this.ships.geometry.setDrawRange(0, s); this.ships.geometry.attributes.position.needsUpdate = this.ships.geometry.attributes.color.needsUpdate = true;
  }
  setPrediction(P) {
    const g = this.pred.geometry, a = g.attributes.position.array, n = Math.min(P.length, 361); this.pred.visible = n > 1;
    for (let i = 0; i < n; i++) { this.sp(P[i], _w); a[i * 3] = _w.x; a[i * 3 + 1] = _w.y; a[i * 3 + 2] = _w.z; }
    g.setDrawRange(0, n); g.attributes.position.needsUpdate = true;
  }
  pick(sx, sy) { // corpo più vicino al tocco (entro 32 px)
    let best = null, bd = 1024; this.cam.updateMatrixWorld();
    for (const [id, M] of this.M) {
      _w.copy(M.g.position).project(this.cam); if (_w.z > 1) continue;
      const dx = (_w.x * .5 + .5) * this.W - sx, dy = (-_w.y * .5 + .5) * this.H - sy, d = dx * dx + dy * dy;
      if (d < bd) { const b = this.eng.get(id); if (b) { bd = d; best = b; } }
    }
    return best;
  }
  draw() {
    const c = this.cam; c.updateMatrixWorld(); this.sky.position.copy(c.position);
    for (const M of this.M.values()) {
      const l = M.lab; if (!l) continue;
      if (!this.f.names) { l.style.display = 'none'; continue; }
      _w.copy(M.g.position).project(c);
      if (_w.z > 1 || Math.abs(_w.x) > 1.1 || Math.abs(_w.y) > 1.1) { l.style.display = 'none'; continue; }
      l.style.display = ''; l.style.transform = `translate(${(_w.x * .5 + .5) * this.W + 8}px,${(-_w.y * .5 + .5) * this.H - 8}px)`;
    }
    this.r.render(this.scene, c);
  }
  dispose() {
    for (const M of this.M.values()) this.free(M); this.M.clear();
    for (const o of [this.sky, this.pts, this.ships, this.bl, this.pred, this.hz, this.grid]) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    SPH.dispose(); if (_g) _g.dispose(); if (_rg) _rg.dispose(); this.r.dispose();
  }
}

// Camera orbitale con focus interpolato e tracking nel sistema di riferimento del corpo selezionato
export class CameraRig {
  constructor(cam) { this.cam = cam; this.tgt = new THREE.Vector3(); this.off = new THREE.Vector3(); this.dist = 140; this.reset(); }
  reset() { this.focus = null; this.off.set(0, 0, 0); this.td = 140; this.yaw = .6; this.pitch = .5; this.ft = 1.2; }
  orbit(dx, dy) { this.yaw -= dx; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + dy)); }
  pan(dx, dy) { const s = this.dist * .0015; _u.setFromMatrixColumn(this.cam.matrixWorld, 0); _r.setFromMatrixColumn(this.cam.matrixWorld, 1); this.off.addScaledVector(_u, -dx * s).addScaledVector(_r, dy * s); }
  zoom(f) { this.td = Math.max(.3, Math.min(8000, this.td * f)); }
  setFocus(id, r) { this.focus = id; this.off.set(0, 0, 0); this.td = Math.max(.5, r * 6); this.ft = 1.2; }
  update(dt, tp) {
    const k = 1 - Math.exp(-5 * dt), t = tp || ZERO; this.ft -= dt;
    if (this.ft > 0 || !tp) this.tgt.lerp(t, k); else this.tgt.copy(t);
    this.dist += (this.td - this.dist) * k; const cp = Math.cos(this.pitch);
    this.cam.position.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.dist).add(this.tgt).add(this.off);
    this.cam.lookAt(_w.copy(this.tgt).add(this.off));
  }
}
