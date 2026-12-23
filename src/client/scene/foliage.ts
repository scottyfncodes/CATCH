// Everything that grows. Leaves are painted once on small cut-outs (a redwood
// bough, a fern frond, a spray of oak leaves, a tuft of grass) and each kind of
// plant is one instanced draw call. They are lit as a mass and glow where the
// sun is behind them (see `leaves` in look.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dappled, leaves } from './look';

export function rand(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/** Painted once a page, shared by every world on it (the home screen's and the game's). */
const painted = new Map<string, THREE.Texture>();
export function once<T extends THREE.Texture>(key: string, paint: () => T): T {
  let t = painted.get(key) as T | undefined;
  if (!t) painted.set(key, (t = paint()));
  return t;
}

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return [cv, cv.getContext('2d')!];
}

/**
 * A painted canvas as a cut-out. Where nothing was painted the colour is filled
 * in with the leaf's own (a canvas leaves it black, and that would creep in
 * round every edge as the texture is made smaller).
 */
function cutout(g: CanvasRenderingContext2D, w: number, h: number, fill: string): THREE.DataTexture {
  const d = g.getImageData(0, 0, w, h).data, c = new THREE.Color(fill).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  const px = new Uint8Array(d.length), f = [c.r * 255, c.g * 255, c.b * 255];
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255, k = Math.min(1, a * 1.6);
    for (let j = 0; j < 3; j++) px[i + j] = f[j] + (d[i + j] - f[j]) * k;
    px[i + 3] = d[i + 3];
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const hsl = (h: number, s: number, l: number) => `hsl(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(0)}%)`;

/** A redwood bough, stem at the left, tip at the right: flat sprays of needles off both sides, fresh green at their ends. */
function boughTexture() {
  const W = 256, H = 160;
  const [, g] = canvas(W, H);
  const r = rand(101);
  g.lineCap = 'round';
  const spray = (x: number, y: number, a: number, len: number, lift: number) => {
    const n = Math.max(4, Math.round(len / 4.6));
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x + Math.cos(a) * len * t, py = y + Math.sin(a) * len * t + t * t * 5;
      const nl = 10 * (1 - t * 0.55) * (0.8 + r() * 0.4);
      for (const s of [-1, 1]) {
        g.strokeStyle = hsl(96 - 22 * t + r() * 12, 34 + 14 * t, 25 + 25 * t * t + lift + r() * 9);
        g.lineWidth = 3.1;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + s * 0.95) * nl, py + Math.sin(a + s * 0.95) * nl); g.stroke();
      }
    }
  };
  const stem = (t: number): [number, number] => [4 + t * (W - 34), H * 0.5 + Math.sin(t * 2.6) * 7];
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 17; i++) {
    const t = 0.04 + (i / 17) * 0.95, [x, y] = stem(t), s = (i + pass) % 2 ? 1 : -1;
    spray(x, y, s * (1.12 - t * 0.5 + (r() - 0.5) * 0.3), (H * 0.47) * Math.pow(1 - t * 0.72, 0.8) * (0.75 + r() * 0.3), pass * 7 - 3);
  }
  spray(...stem(0.9), 0.05, 24, 8);
  g.strokeStyle = '#4a3220'; g.lineWidth = 3.2;
  g.beginPath(); g.moveTo(...stem(0)); for (let i = 1; i <= 12; i++) g.lineTo(...stem((i / 12) * 0.92)); g.stroke();
  return cutout(g, W, H, '#4c6233');
}

/** One sword-fern frond, base at the left: narrow leaflets in ranks down a tan stem. */
function frondTexture() {
  const W = 256, H = 72;
  const [, g] = canvas(W, H);
  const r = rand(103), N = 34;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.6) / N, x = 6 + t * (W - 14);
    const len = H * 0.47 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)), 0.75);
    for (const s of [-1, 1]) {
      const tipX = x + 7 + r() * 3, tipY = H / 2 + s * len;
      const gr = g.createLinearGradient(x, H / 2, tipX, tipY);
      gr.addColorStop(0, hsl(100, 42, 21 + t * 9)); gr.addColorStop(1, hsl(84 - t * 10, 50, 36 + t * 15 + r() * 6));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x - 3.4, H / 2);
      g.quadraticCurveTo(x - 1.5, H / 2 + s * len * 0.7, tipX, tipY);
      g.quadraticCurveTo(x + 6.5, H / 2 + s * len * 0.5, x + 3.6, H / 2);
      g.fill();
    }
  }
  g.strokeStyle = '#8a7a45'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W - 8, H / 2); g.stroke();
  return cutout(g, W, H, '#4f6f30');
}

/** A spray of broad leaves, for the trees out in the meadow. */
function sprayTexture() {
  const S = 128;
  const [, g] = canvas(S, S);
  const r = rand(107);
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.283, d = Math.pow(r(), 0.6) * S * 0.4, k = i / 150;
    g.save();
    g.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d);
    g.rotate(r() * 6.283);
    g.fillStyle = hsl(72 + r() * 26, 36 + r() * 16, 20 + k * 24 + r() * 8);
    g.beginPath(); g.ellipse(0, 0, 8.5, 4.6, 0, 0, 7); g.fill();
    g.restore();
  }
  return cutout(g, S, S, '#56682e');
}

/** A tuft of grass, rooted along the left edge. */
function tuftTexture() {
  const W = 96, H = 96;
  const [, g] = canvas(W, H);
  const r = rand(109);
  for (let i = 0; i < 24; i++) {
    const y0 = H / 2 + (r() - 0.5) * H * 0.42, len = W * (0.45 + r() * 0.52), bend = (y0 - H / 2) * 0.9 + (r() - 0.5) * 30;
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, hsl(80, 26, 30)); gr.addColorStop(1, hsl(66 + r() * 14, 40, 66 + r() * 14));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, y0 - 2.3);
    g.quadraticCurveTo(len * 0.6, y0 + bend * 0.25 - 1.8, len, y0 + bend);
    g.quadraticCurveTo(len * 0.55, y0 + bend * 0.25 + 2, 0, y0 + 2.3);
    g.fill();
  }
  return cutout(g, W, H, '#8f9a5a');
}

/** A strip through (centre, half-width) pairs with one normal for all of it: a bough, a frond. uv.x runs along it. */
function strip(pts: [THREE.Vector3, THREE.Vector3][], normal: THREE.Vector3, shade: [number, number]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  pts.forEach(([c, w], i) => {
    const t = i / (pts.length - 1), l = shade[0] + (shade[1] - shade[0]) * t;
    for (const s of [-1, 1]) {
      pos.push(c.x + w.x * s, c.y + w.y * s, c.z + w.z * s);
      uv.push(t, s < 0 ? 0 : 1);
      nor.push(normal.x, normal.y, normal.z);
      col.push(l, l, l);
    }
    if (i) { const a = i * 2; idx.push(a - 2, a, a - 1, a - 1, a, a + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function leafMaterial(map: THREE.Texture, glow: number, sway: number, cut = 0.42) {
  // (Alpha to coverage: the leaves' edges are smoothed by the antialiasing the frame already has, with nothing to sort.)
  return leaves(new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: cut, alphaToCoverage: true }), glow, sway);
}

/** Things stand on the ground at `y`; the whole forest can be let down flat (see World.relief). */
export interface Planted { mesh: THREE.InstancedMesh; y: Float32Array }

export function plant(geo: THREE.BufferGeometry, mat: THREE.Material, spots: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; c: THREE.Color }[]): Planted {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), y = new Float32Array(spots.length);
  spots.forEach((o, i) => { mesh.setMatrixAt(i, m.compose(o.p, o.q, o.s)); mesh.setColorAt(i, o.c); y[i] = o.p.y; });
  return { mesh, y };
}

export interface Tree { x: number; z: number; rad: number; h: number }

/**
 * A redwood's crown, one unit tall and one unit in reach: short boughs spiralling
 * up the trunk, each leaving it nearly level and hanging at the tip, longest a third
 * of the way up, round a dark heart.
 */
function crownGeometry(boughs: number): THREE.BufferGeometry {
  const r = rand(113), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < boughs; i++) {
    const t = Math.pow((i + 0.5) / boughs, 0.92), y = 0.3 + t * 0.69;
    const az = i * 2.39996 + (r() - 0.5) * 0.5;
    const reach = (t < 0.16 ? 0.5 + t * 3 : Math.pow(1 - (t - 0.16) / 0.86, 0.72)) * (0.78 + r() * 0.4) + 0.1;
    const out = V(Math.sin(az), 0, Math.cos(az)), side = V(Math.cos(az), 0, -Math.sin(az));
    // (Heights here are in tree-heights: about eight times a reach.)
    const roll = (r() - 0.5) * 2.1, w = reach * 0.36;
    const across = side.clone().multiplyScalar(Math.cos(roll) * w).add(V(0, (Math.sin(roll) * w) / 8, 0));
    const at = (k: number, dy: number) => out.clone().multiplyScalar(0.03 + reach * k).setY(y + dy);
    parts.push(strip([[at(0, 0), across], [at(0.55, 0.006), across], [at(1, -0.024 * reach - 0.004), across]], out.clone().multiplyScalar(0.75).add(V(0, 0.65, 0)).normalize(), [0.42, 1.12]));
  }
  // The spire.
  for (const a of [0.4, 1.97]) parts.push(strip([[V(0, 0.9, 0), V(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16)], [V(0, 1.03, 0), V(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16)]], V(0, 1, 0), [0.8, 1.1]));
  return mergeGeometries(parts)!;
}

export function buildCrowns(trees: Tree[], groundY: (x: number, z: number) => number, lowSpec: boolean): Planted {
  const r = rand(127), up = V(0, 1, 0);
  const mat = leafMaterial(once('bough', boughTexture), 0.62, 0.32);
  return plant(crownGeometry(lowSpec ? 26 : 34), mat, trees.map((t) => {
    const reach = 3.1 + t.rad * 2.5;
    return {
      p: V(t.x, groundY(t.x, t.z), t.z), q: new THREE.Quaternion().setFromAxisAngle(up, r() * 6.283), s: V(reach, t.h, reach),
      c: new THREE.Color().setHSL(0.24 + r() * 0.08, 0.14 + r() * 0.16, 0.56 + r() * 0.16),
    };
  }));
}

/** Sword ferns: rosettes of arching fronds, dark at the heart. */
export function buildFerns(spots: { x: number; y: number; z: number; s: number }[]): Planted {
  const parts: THREE.BufferGeometry[] = [], r = rand(131), F = 7;
  for (let i = 0; i < F; i++) {
    const a = (i / F) * Math.PI * 2 + (r() - 0.5) * 0.5, tall = 0.5 + r() * 0.35, len = 0.8 + r() * 0.35;
    const out = V(Math.sin(a), 0, Math.cos(a)), w = V(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(0.135);
    const at = (k: number, h: number) => out.clone().multiplyScalar(0.03 + len * k).setY(h);
    parts.push(strip([[at(0, 0), w], [at(0.42, tall * 0.86), w], [at(1, tall * 0.42), w]], out.clone().multiplyScalar(0.35).add(V(0, 0.9, 0)).normalize(), [0.4, 1.25]));
  }
  const mat = dappled(leafMaterial(once('frond', frondTexture), 0.75, 0.05));
  return plant(mergeGeometries(parts)!, mat, spots.map((o) => ({
    p: V(o.x, o.y - 0.03, o.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * 6.283, (r() - 0.5) * 0.3)),
    s: V(o.s, o.s * (0.8 + r() * 0.45), o.s), c: new THREE.Color().setHSL(0.2 + r() * 0.08, 0.3 + r() * 0.2, 0.62 + r() * 0.22),
  })));
}

/** Grass: two crossed tufts each, green by the road, gold out in the field. */
export function buildGrass(spots: { x: number; y: number; z: number; s: number; dry: number }[]): Planted {
  const parts = [0.3, 1.87].map((a) => { const w = V(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); return strip([[V(0, 0, 0), w], [V(0, 1, 0), w]], V(0, 1, 0), [0.62, 1.15]); });
  const r = rand(137), up = V(0, 1, 0), green = new THREE.Color('#8fa851'), gold = new THREE.Color('#e3c07a');
  const mat = dappled(leafMaterial(once('tuft', tuftTexture), 0.55, 0.09, 0.36));
  return plant(mergeGeometries(parts)!, mat, spots.map((o) => ({
    p: V(o.x, o.y - 0.02, o.z), q: new THREE.Quaternion().setFromAxisAngle(up, r() * 6.283), s: V(o.s, o.s * (0.75 + r() * 0.6), o.s),
    c: green.clone().lerp(gold, o.dry).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.12),
  })));
}

/** Oaks out in the meadow: a shell of leaf sprays, each facing away from the middle of its bough. */
export function buildOaks(spots: { x: number; y: number; z: number; s: number }[]): Planted[] {
  const r = rand(139), parts: THREE.BufferGeometry[] = [];
  for (const [cx, cy, cz, R] of [[0, 5.2, 0, 2.5], [1.7, 4.1, 0.4, 1.9], [-1.6, 4.3, -0.5, 2], [0.1, 4, 1.6, 1.7], [-0.2, 4.2, -1.7, 1.7]]) {
    for (let i = 0; i < 9; i++) {
      const y = 1 - (i / 8) * 1.5, k = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4 + cx;
      const n = V(Math.cos(a) * k, y, Math.sin(a) * k), c = n.clone().multiplyScalar(R * 0.72).add(V(cx, cy, cz));
      const t1 = V(0, 1, 0.01).cross(n).normalize().multiplyScalar(R * 0.72), t2 = n.clone().cross(t1).normalize().multiplyScalar(R * 0.72);
      const l = 0.62 + 0.5 * (y + 0.5) / 1.5;
      parts.push(strip([[c.clone().sub(t2), t1], [c.clone().add(t2), t1]], n.clone().add(V(0, 0.35, 0)).normalize(), [l, l]));
    }
  }
  const at = (o: (typeof spots)[number], c: THREE.Color) => ({ p: V(o.x, o.y, o.z), q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), o.x), s: V(o.s, o.s, o.s), c });
  const trunk = new THREE.CylinderGeometry(0.17, 0.34, 4.4, 7);
  trunk.translate(0, 2.1, 0);
  return [
    plant(mergeGeometries(parts)!, leafMaterial(once('spray', sprayTexture), 0.5, 0.12), spots.map((o) => at(o, new THREE.Color().setHSL(0.15 + r() * 0.08, 0.35, 0.62 + r() * 0.18)))),
    plant(trunk, new THREE.MeshLambertMaterial({ color: '#4d3a2c' }), spots.map((o) => at(o, new THREE.Color('#ffffff')))),
  ];
}
