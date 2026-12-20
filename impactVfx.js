import * as THREE from 'three';
import { glowTexture, ringTexture } from './celestialRenderer.js';

// Effetti di impatto: flash additivi, onde d'urto ad anello (sprite che si espandono) e nubi di detriti (Points con velocità smorzata)
export class ImpactVfx {
  constructor(scene) { this.scene = scene; this.fx = []; }
  sprite(map, p, col, s1, dur) {
    const m = new THREE.SpriteMaterial({ map, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), sp = new THREE.Sprite(m);
    sp.position.copy(p); sp.scale.setScalar(s1 * .1); this.scene.add(sp); this.fx.push({ sp, m, t: 0, dur, s1 });
  }
  flash(p, size, col = 0xffddaa, dur = .8) { this.sprite(glowTexture(), p, col, size, dur); }
  shock(p, size, col = 0xffaa66, dur = 2.2) { this.sprite(ringTexture(), p, col, size, dur); }
  burst(p, n, speed, col = 0xffaa55, dur = 2.5) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), V = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, t = Math.random() * 6.2832, s = Math.sqrt(1 - u * u), v = speed * (.3 + Math.random());
      P.set([p.x, p.y, p.z], i * 3); V.set([s * Math.cos(t) * v, u * v, s * Math.sin(t) * v], i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size: 3, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false; this.scene.add(pts); this.fx.push({ pts, g, P, V, t: 0, dur });
  }
  update(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const e = this.fx[i]; e.t += dt; const u = e.t / e.dur;
      if (u >= 1) { this.scene.remove(e.sp || e.pts); (e.m || e.pts.material).dispose(); if (e.g) e.g.dispose(); this.fx.splice(i, 1); continue; }
      if (e.sp) { e.sp.scale.setScalar(e.s1 * (.1 + .9 * Math.sqrt(u))); e.m.opacity = 1 - u; }
      else { const d = Math.pow(.4, dt); for (let k = 0; k < e.P.length; k++) { e.P[k] += e.V[k] * dt; e.V[k] *= d; } e.g.attributes.position.needsUpdate = true; e.pts.material.opacity = 1 - u; }
    }
  }
  event(e, p) {
    const v = Math.max(.3, Math.min(4, .45 * (e.r / 6371) ** .4)), t = e.type;
    if (t === 'impact') { this.flash(p, v * 3, 0xffcc88, .7); this.burst(p, 40, v * 2.5, 0xffaa55); this.shock(p, v * 2.5, 0xffbb77, 1.4); }
    else if (t === 'collision' || t === 'fragment') { this.flash(p, v * 8, 0xffffff, 1.2); this.shock(p, v * 9, 0xffaa66, 2.5); this.burst(p, 160, v * 5, 0xff8844, 3); if (t === 'fragment') this.shock(p, v * 14, 0xff6633, 3.5); }
    else if (t === 'roche') { this.burst(p, 90, v * 3, 0xddccaa, 3); this.shock(p, v * 5, 0xccbb99, 2); }
    else if (t === 'engulf') this.flash(p, v * 5, 0xffeeaa, 1);
    else if (t === 'transfer') this.burst(p, 8, v * 2, 0xffdd99, 1.2);
    else if (t === 'merge') { this.flash(p, 30, 0xfff0c0, 2); this.shock(p, 60, 0xffe0a0, 3.5); this.burst(p, 220, 20, 0xffcc77, 4); }
    else if (t === 'supernova') { this.flash(p, 140, 0xccddff, 3); this.shock(p, 450, 0x99bbff, 6); this.burst(p, 420, 60, 0xaaccff, 6); setTimeout(() => this.shock(p.clone(), 300, 0xffffff, 4), 400); }
    else if (t === 'bombard') { this.flash(p, 2, 0xff4433, .6); this.shock(p, 3, 0xff6644, 1); }
    else if (t === 'colony' || t === 'life') this.flash(p, 2.5, 0x66ff99, 1);
    else if (t === 'war' || t === 'collapse') this.shock(p, 5, 0xff3322, 2);
    else if (t === 'absorb' || t === 'truce') this.flash(p, 3, 0xffee88, 1.2);
  }
  dispose() { for (const e of this.fx) { this.scene.remove(e.sp || e.pts); (e.m || e.pts.material).dispose(); if (e.g) e.g.dispose(); } this.fx.length = 0; }
}
