// What people have built out here: the old red barn at the bend, the split-rail
// fence along the meadow, a power line, hay in the field, the park's sign.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvas, once, rand } from './foliage';
import { BARN, groundHeight } from './terrain';

/** Boards: grain, gaps, knots, nails, paint gone thin. Tinted by vertex colour; 2 m of wall a tile. */
function boardTexture(): THREE.CanvasTexture {
  const S = 256, N = 8;
  const [cv, g] = canvas(S, S);
  const r = rand(59);
  for (let i = 0; i < N; i++) {
    const x = (i / N) * S, w = S / N, l = 68 + r() * 24;
    g.fillStyle = `hsl(24, 9%, ${l}%)`; g.fillRect(x, 0, w, S);
    for (let k = 0; k < 46; k++) {
      const gx = x + r() * w, y = r() * S, len = 20 + r() * 90;
      g.strokeStyle = r() < 0.55 ? `rgba(60,44,36,${0.08 + r() * 0.2})` : `rgba(255,246,232,${0.08 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 1.2;
      for (const dy of [-S, 0, S]) { g.beginPath(); g.moveTo(gx, y + dy); g.lineTo(gx + (r() - 0.5) * 2, y + dy + len); g.stroke(); }
    }
    g.fillStyle = 'rgba(16,10,8,0.85)'; g.fillRect(x, 0, 2.2, S);
    g.fillStyle = 'rgba(255,240,220,0.22)'; g.fillRect(x + 2.2, 0, 1.4, S);
    for (const y of [40, 168]) { g.fillStyle = 'rgba(40,26,20,0.7)'; g.fillRect(x + w * 0.3, y, 1.8, 1.8); g.fillRect(x + w * 0.72, y, 1.8, 1.8); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Pt = [number, number, number];

/** Welds boxes, planks and the like into one mesh, coloured by vertex, with the boards running along each piece. */
class Joinery {
  private parts: THREE.BufferGeometry[] = [];
  private r = rand(71);
  /** `dir`: which of its axes the boards run along (0 x, 1 y, 2 z). */
  put(g: THREE.BufferGeometry, color: string, dir = 1, vary = 0.08) {
    const n = g.index ? g.toNonIndexed() : g;
    n.computeVertexNormals();
    const p = n.attributes.position, nr = n.attributes.normal, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3);
    const c = new THREE.Color(color).offsetHSL(0, 0, (this.r() - 0.5) * vary), off = this.r();
    for (let i = 0; i < p.count; i++) {
      const q = [p.getX(i), p.getY(i), p.getZ(i)], a = [Math.abs(nr.getX(i)), Math.abs(nr.getY(i)), Math.abs(nr.getZ(i))];
      const face = a.indexOf(Math.max(...a)), cross = [0, 1, 2].find((k) => k !== face && k !== dir) ?? (dir + 1) % 3;
      uv[i * 2] = q[cross] / 2 + off; uv[i * 2 + 1] = q[dir] / 2 + off;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    n.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    n.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(n);
    return this;
  }
  box(w: number, h: number, d: number, at: Pt, color: string, dir = 1, rot?: Pt) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    return this.put(g.translate(...at), color, dir);
  }
  build(mat: THREE.Material) { return new THREE.Mesh(mergeGeometries(this.parts)!, mat); }
}

export function buildBarn(): THREE.Group {
  const out = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ map: once('boards', boardTexture), vertexColors: true });
  const RED = '#a8402f', RED2 = '#8f3527', TRIM = '#d8c8a8', DARK = '#1c1310', TIN = '#8d8379', POST = '#7d6650';

  // ---- the barn, gable end toward the road: a gambrel roof, two tall doors braced with an X, a hayloft
  const barn = new THREE.Group();
  const j = new Joinery();
  const w = 6, d = 7.4, E = 5.2, K = 8.3, P = 10.4, kx = 4.1; // half-width, half-depth, eaves, knee, peak, knee's half-width
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0); shape.lineTo(w, 0); shape.lineTo(w, E); shape.lineTo(kx, K); shape.lineTo(0, P); shape.lineTo(-kx, K); shape.lineTo(-w, E); shape.closePath();
  j.put(new THREE.ExtrudeGeometry(shape, { depth: d * 2, bevelEnabled: false }).translate(0, 0, -d), RED);
  // The roof, sheet by sheet, a few of them rusted.
  const r = rand(83);
  const slope = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), n = 9;
    for (let i = 0; i < n; i++) {
      const z = -d - 0.7 + ((i + 0.5) / n) * (d * 2 + 1.4);
      j.box(len + 0.18, 0.1, (d * 2 + 1.4) / n + 0.02, [(x0 + x1) / 2 - Math.sin(a) * 0.09, (y0 + y1) / 2 + Math.cos(a) * 0.09 + r() * 0.03, z], r() < 0.3 ? '#8a5a40' : TIN, 0, [0, 0, a]);
    }
  };
  slope(-w - 0.5, E - 0.7, -kx, K); slope(-kx, K, 0, P); slope(0, P, kx, K); slope(kx, K, w + 0.5, E - 0.7);
  const f = -d - 0.05;
  // Barge boards along the gable, corner posts, a band at the loft.
  const edge: [number, number][] = [[-w - 0.4, E - 0.55], [-kx, K], [0, P], [kx, K], [w + 0.4, E - 0.55]];
  for (let i = 1; i < edge.length; i++) {
    const [ax, ay] = edge[i - 1], [bx, by] = edge[i];
    j.box(Math.hypot(bx - ax, by - ay) + 0.1, 0.3, 0.12, [(ax + bx) / 2, (ay + by) / 2 - 0.14, f - 0.62], TRIM, 0, [0, 0, Math.atan2(by - ay, bx - ax)]);
  }
  for (const s of [-1, 1]) j.box(0.26, E, 0.14, [s * (w - 0.13), E / 2, f], TRIM);
  j.box(w * 2, 0.26, 0.14, [0, E, f], TRIM, 0);
  // The doors: one shut, the other slid part way along its rail on the dark inside.
  j.box(4.6, 4, 0.04, [0, 2, f + 0.03], DARK);
  j.box(8.4, 0.12, 0.16, [0.8, 4.2, f - 0.12], '#4b4038', 0);
  const door = (x: number, z: number) => {
    j.box(2.25, 3.95, 0.08, [x, 2, z], RED2);
    for (const s of [-1, 1]) { j.box(0.2, 3.95, 0.06, [x + s * 1.03, 2, z - 0.06], TRIM); j.box(2.25, 0.2, 0.06, [x, 2 + s * 1.88, z - 0.06], TRIM, 0); j.box(4.15, 0.18, 0.05, [x, 2, z - 0.055], TRIM, 0, [0, 0, s * 1.075]); }
  };
  door(-1.15, f - 0.02); door(2.9, f - 0.1);
  // The hayloft, its hoist beam, and hay showing in the opening.
  j.box(2, 2, 0.05, [0, 6.6, f], DARK);
  j.box(1.7, 0.75, 0.3, [0, 5.98, f + 0.02], '#d2a955', 0);
  for (const s of [-1, 1]) { j.box(0.16, 2.3, 0.1, [s * 1.08, 6.6, f - 0.03], TRIM); j.box(2.3, 0.16, 0.1, [0, 6.6 + s * 1.08, f - 0.03], TRIM, 0); }
  j.box(0.2, 0.22, 2, [0, 8.6, f - 0.6], POST, 2);
  j.box(0.03, 1.5, 0.03, [0, 7.85, f - 1.4], '#8a7a60');
  // Two small windows, and a lean-to down the side with an open front.
  for (const s of [-1, 1]) { j.box(1.1, 1.1, 0.06, [s * 4.4, 2.5, f], TRIM); }
  j.box(3.8, 0.12, d * 1.7, [w + 1.75, 3.3, 0.4], TIN, 0, [0, 0, -0.24]);
  for (const z of [-5.6, -1.4, 2.8, 6.4]) j.box(0.2, 2.9, 0.2, [w + 3.3, 1.45, z], POST);
  j.box(0.1, 2.7, 6, [w + 3.3, 1.35, 3.6], RED2);
  // A cupola with a weather vane.
  j.box(1.3, 1.1, 1.3, [0, P + 0.4, 0], TRIM); j.put(new THREE.ConeGeometry(1.15, 0.8, 4).rotateY(Math.PI / 4).translate(0, P + 1.3, 0), TIN);
  j.box(0.05, 1, 0.05, [0, P + 2, 0], DARK); j.box(0.9, 0.05, 0.04, [0, P + 2.3, 0], DARK, 0); j.box(0.3, 0.26, 0.04, [0.38, P + 2.36, 0], DARK, 0);
  barn.add(j.build(wood));
  // Someone has the lamp on: warm panes, and the light in the doorway.
  const lit: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) for (const [x, y] of [[-0.23, -0.23], [0.23, -0.23], [-0.23, 0.23], [0.23, 0.23]]) lit.push(new THREE.PlaneGeometry(0.4, 0.4).rotateY(Math.PI).translate(s * 4.4 + x, 2.5 + y, f - 0.04));
  lit.push(new THREE.PlaneGeometry(0.26, 0.34).rotateY(Math.PI).translate(0.95, 3.1, f - 0.01));
  barn.add(new THREE.Mesh(mergeGeometries(lit)!, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb04a').multiplyScalar(1.7) })));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: once('glow', glowTexture), color: '#ffac4e', opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  glow.position.set(0.95, 3, f - 0.5); glow.scale.setScalar(5);
  barn.add(glow);
  barn.position.set(BARN.x, 0, BARN.z);
  barn.rotation.y = -0.23; // gable end and big doors square to the road
  barn.scale.setScalar(1.08);
  out.add(barn);

  // ---- along the road
  const k = new Joinery();
  // Split-rail fences either side of the meadow stretch: no two posts straight, a rail down here and there.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      const z = 20 + i * 2.9, x = s * (7 + 0.1 * Math.sin(i * 2.1));
      k.box(0.16, 1.25, 0.16, [x, 0.55, z], POST, 1, [(r() - 0.5) * 0.12, r(), (r() - 0.5) * 0.14]);
      if (i) for (const y of [0.48, 0.92]) { const fall = r() < 0.07; k.box(0.1, 0.12, 3.05, [x + s * 0.02, fall ? y * 0.55 : y, z - 1.45], POST, 2, [fall ? 0.24 : (r() - 0.5) * 0.05, 0, 0]); }
    }
  }
  // The park's sign, at the edge of the trees: brown boards, two posts, a shingled cap.
  k.box(0.2, 2.3, 0.2, [-6.15, 1.15, -15.2], '#6a4c38'); k.box(0.2, 2.3, 0.2, [-8.15, 1.15, -15.6], '#6a4c38');
  k.box(2.5, 0.12, 0.46, [-7.15, 2.34, -15.4], '#5a4232', 0, [0, 0.2, 0]);
  k.box(1.9, 1.15, 0.1, [-7.15, 1.55, -15.4], '#5b3a28', 0, [0, 0.2, 0]);
  // Round bales out in the field.
  for (const [x, z, a] of [[-15.5, 30, 0.5], [-34, 27, 1.9], [17, 36, 2.4], [24, 47, 0.9], [15, 58, 1.4], [-13, 66, 0.2]]) {
    const y = groundHeight(x, z);
    k.put(new THREE.CylinderGeometry(0.8, 0.8, 1.25, 14).rotateZ(Math.PI / 2).rotateY(a).translate(x, y + 0.74, z), '#c89f56', 0);
  }
  // The power line that follows the road out: poles, arms, insulators.
  const poles: Pt[] = [[12.4, 0, 22], [12.2, 0, 50], [12.8, 0, 78], [19, 0, 106]];
  for (const [x, , z] of poles) {
    k.put(new THREE.CylinderGeometry(0.12, 0.17, 9.6, 6).translate(x, 4.6, z), '#5f4c3c'); k.box(2.1, 0.13, 0.13, [x, 8.7, z], '#5f4c3c', 0);
    for (const o of [-0.95, 0, 0.95]) k.box(0.09, 0.18, 0.09, [x + o, 8.86, z], '#9fb0a8');
  }
  out.add(k.build(wood));
  const wire: number[] = [];
  for (let i = 1; i < poles.length; i++) for (const o of [-0.95, 0, 0.95]) for (let s = 0; s < 12; s++) for (const t of [s / 12, (s + 1) / 12]) {
    const [ax, , az] = poles[i - 1], [bx, , bz] = poles[i];
    wire.push(ax + (bx - ax) * t + o, 8.95 - 4 * t * (1 - t) * 0.75, az + (bz - az) * t);
  }
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), new THREE.LineBasicMaterial({ color: '#2b2428' }));
  out.add(lines);
  // Routed letters, both faces of the sign.
  // (It stands with its back to the sun: a little light of its own, so it can be read.)
  const board = once('sign', signTexture), face = new THREE.MeshLambertMaterial({ map: board, emissive: '#ffffff', emissiveMap: board, emissiveIntensity: 0.42 });
  out.add(new THREE.Mesh(mergeGeometries([0, Math.PI].map((back) => new THREE.PlaneGeometry(1.86, 1.11).translate(0, 0, 0.056).rotateY(0.2 + back).translate(-7.15, 1.55, -15.4))), face));
  return out;
}

function glowTexture(): THREE.CanvasTexture {
  const [cv, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

function signTexture(): THREE.CanvasTexture {
  const W = 512, H = 306;
  const [cv, g] = canvas(W, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const paint = () => {
    const r = rand(29);
    g.fillStyle = '#5b3a28'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { g.strokeStyle = r() < 0.5 ? `rgba(20,10,6,${0.1 + r() * 0.2})` : `rgba(200,150,110,${0.05 + r() * 0.12})`; g.lineWidth = 0.7 + r() * 1.6; const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60 + r() * 220, y + (r() - 0.5) * 6); g.stroke(); }
    g.strokeStyle = '#ead9b4'; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeRect(20, 20, W - 40, H - 40);
    g.textAlign = 'center';
    const text = (s: string, y: number, font: string) => { g.font = font; g.fillStyle = 'rgba(16,8,4,0.7)'; g.fillText(s, W / 2 - 1, y - 3); g.fillStyle = '#f1e3c2'; g.fillText(s, W / 2, y); };
    text('SLOW', 112, `800 76px 'National Park', sans-serif`);
    text('GAME OF CATCH', 184, `800 52px 'National Park', sans-serif`);
    text('IN PROGRESS', 244, `800 44px 'National Park', sans-serif`);
    t.needsUpdate = true;
  };
  paint();
  // (Again once the park's lettering has arrived.)
  document.fonts?.load(`800 60px 'National Park'`).then(paint, () => {});
  return t;
}
