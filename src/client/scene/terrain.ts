// The ground: a forest floor that banks up either side of the road, a worn
// road with last night's rain still in its low spots, and the map of where the
// sun reaches any of it.
//
// The game is played on flat ground (the ball bounces and rolls at y = 0), so
// the land only starts to rise clear of the road, and the picture of a ball
// that rolls out there is lifted with it (World.groundAt).

import * as THREE from 'three';
import { SUN_DIR, dappled, shared } from './look';
import { type Tree, canvas, once, rand } from './foliage';

/** Where the old barn stands: set back from the road, clear of the players as they back up past it. */
export const BARN = { x: -25, z: 46 };

/** The road's centreline: straight where you play, bending away at both ends. */
export function roadX(z: number): number {
  // (Straight for as far as two people can throw, and a little more.)
  if (z < -86) return -0.012 * (z + 86) * (z + 86);
  if (z > 84) return 0.016 * (z - 84) * (z - 84);
  return 0;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Flat this far from the middle of the road: nobody ever stands, and the ball is hardly ever, on anything but y = 0. */
export const FLAT = 7.4;

/** How high the ground is (m). Banks in the forest, low swells in the meadow, level round the barn. */
export function groundHeight(x: number, z: number): number {
  const off = Math.abs(x - roadX(z)) - FLAT - 9 * smooth(26, 48, Math.abs(x));
  if (off <= 0) return 0;
  const forest = 1 - smooth(6, 30, z), side = x > roadX(z) ? 1 : -1;
  const bank = (0.75 + 0.55 * Math.sin(z * 0.071 + side * 1.9) + 0.3 * Math.sin(z * 0.19 + side)) * 1.5;
  const swell = 0.45 * Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.083) + 0.16 * Math.sin(x * 0.43 + z * 0.31);
  const h = Math.max(0, bank * forest + 0.35 * (1 - forest)) * smooth(0, 8, off) + swell * smooth(0, 10, off) + forest * Math.min(3.5, Math.max(0, off - 8) * 0.07);
  return Math.max(0, h) * smooth(11, 24, Math.hypot(x - BARN.x, z - BARN.z));
}

/** Fine grain over a whole canvas in one pass (thousands of one-pixel rectangles are slow to draw). */
function grain(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, amount: number) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = 1 + (r() - 0.5) * amount;
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  g.putImageData(img, 0, 0);
}

function repeating(cv: HTMLCanvasElement, aniso: number, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

/** The forest floor: moss and sorrel, patches of bare duff, fallen needles. No two metres the same. */
function floorTexture(): THREE.CanvasTexture {
  const S = 512;
  const [cv, g] = canvas(S, S);
  g.fillStyle = '#6a7146';
  g.fillRect(0, 0, S, S);
  const r = rand(7);
  const tiled = (x: number, y: number, rad: number, draw: (x: number, y: number) => void) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -rad && x + ox < S + rad && y + oy > -rad && y + oy < S + rad) draw(x + ox, y + oy);
  };
  const blot = (col: string, n: number, lo: number, hi: number) => {
    for (let i = 0; i < n; i++) {
      const rad = lo + r() * (hi - lo);
      tiled(r() * S, r() * S, rad, (x, y) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      });
    }
  };
  blot('rgba(118,84,54,0.6)', 16, 30, 90);    // bare duff
  blot('rgba(140,160,74,0.5)', 24, 18, 64);   // moss in the light
  blot('rgba(58,74,46,0.5)', 18, 26, 76);     // deep green
  grain(g, S, S, r, 0.4);
  // Fallen needles and twigs.
  for (let i = 0; i < 2600; i++) {
    const a = r() * Math.PI, x = r() * S, y = r() * S, len = 2 + r() * 6;
    g.strokeStyle = `hsla(${24 + r() * 14}, 38%, ${26 + r() * 30}%, ${0.35 + r() * 0.4})`;
    g.lineWidth = 0.8 + r() * 0.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  // Sorrel: little three-leaved clumps, lit from above, each over its own shadow.
  for (let i = 0; i < 620; i++) {
    const s = 2.2 + r() * 2.8, a0 = r() * 6.28, l = 34 + r() * 22, h = 80 + r() * 26;
    tiled(r() * S, r() * S, 12, (x, y) => {
      for (const [dx, dy, col] of [[1.6, 1.9, 'rgba(24,28,16,0.5)'], [0, 0, `hsl(${h}, 36%, ${l}%)`]] as const) {
        g.fillStyle = col;
        for (let k = 0; k < 3; k++) { const a = a0 + (k * Math.PI * 2) / 3; g.beginPath(); g.ellipse(x + dx + Math.cos(a) * s, y + dy + Math.sin(a) * s, s, s * 0.72, a, 0, 7); g.fill(); }
      }
    });
  }
  const t = repeating(cv, 8);
  t.repeat.set(1 / 9, 1 / 9);
  return t;
}

const TILE = 20;
/** Where the road is damp, in the tile's own (across, along): low spots, mostly down the wheel tracks and the edges. */
const DAMP: [number, number, number, number, number][] = [[0.2, 0.13, 0.085, 0.034, 0.1], [0.14, 0.17, 0.05, 0.02, -0.2], [0.79, 0.52, 0.07, 0.042, 0], [0.86, 0.57, 0.05, 0.022, 0.3], [0.25, 0.77, 0.055, 0.022, 0]];

/**
 * The road, as one long strip across (u) and along (v): worn asphalt with the
 * tyres' two darker tracks, cracks and tar, a patch, what is left of a yellow
 * centre line, and redwood needles drifted in along both edges, which are
 * broken and lost under the duff. With it, a second map of the same surface:
 * how high it stands (red) and how rough it is (green), smooth where it is wet.
 */
function asphaltTextures(): { map: THREE.CanvasTexture; surface: THREE.CanvasTexture } {
  const W = 512, H = 1536;
  const [cv, g] = canvas(W, H), [sv, f] = canvas(W, H);
  g.fillStyle = '#77706a'; g.fillRect(0, 0, W, H);
  f.fillStyle = 'rgb(128,190,0)'; f.fillRect(0, 0, W, H);
  const r = rand(19);
  // (Everything that could cross the top or bottom edge is drawn three times, so the strip tiles.)
  const wrap = (draw: (dy: number) => void) => { for (const dy of [-H, 0, H]) draw(dy); };
  // Aggregate: stones standing up out of the tar.
  for (let i = 0; i < 15000; i++) {
    const x = r() * W, y = r() * H, s = 0.8 + r() * 1.4, up = r();
    g.fillStyle = `hsla(${24 + r() * 200}, ${3 + r() * 7}%, ${26 + up * 40}%, ${0.3 + r() * 0.4})`;
    g.fillRect(x, y, s, s);
    f.fillStyle = `rgba(${70 + up * 150},${170 + up * 40},0,0.6)`;
    f.fillRect(x, y, s, s);
  }
  // Broad wear: lighter down the crown, darker and smoother in the two tyre tracks.
  for (const [u, col, wd] of [[0.5, 'rgba(150,142,130,0.2)', 0.2], [0.25, 'rgba(38,37,40,0.3)', 0.12], [0.75, 'rgba(38,37,40,0.3)', 0.12]] as const) {
    const gr = g.createLinearGradient((u - wd) * W, 0, (u + wd) * W, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  for (let i = 0; i < 34; i++) {
    const x = r() * W, y = r() * H, rad = 30 + r() * 90, light = r() < 0.4;
    wrap((dy) => {
      const gr = g.createRadialGradient(x, y + dy, 0, x, y + dy, rad);
      gr.addColorStop(0, light ? 'rgba(160,148,132,0.16)' : 'rgba(30,31,36,0.24)'); gr.addColorStop(1, 'rgba(60,60,60,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y + dy - rad, rad * 2, rad * 2);
    });
  }
  // An old repair, its edges sealed and worn.
  g.fillStyle = 'rgba(52,49,48,0.36)'; g.fillRect(W * 0.58, H * 0.2, W * 0.17, H * 0.062);
  g.strokeStyle = 'rgba(30,28,28,0.5)'; g.lineWidth = 1.8; g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i <= 40; i++) { const k = (i / 40) * 4, s = Math.floor(k) % 4, t = k % 1, X = [t, 1, 1 - t, 0][s], Y = [0, t, 1, 1 - t][s]; const x = W * (0.58 + 0.17 * X) + (r() - 0.5) * 3, y = H * (0.2 + 0.062 * Y) + (r() - 0.5) * 3; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.stroke();
  // Cracks, forking as they go, some of them sealed with tar.
  const crack = (x: number, y: number, a: number, n: number, wd: number, tar: boolean) => {
    const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < n; k++) {
      a += (r() - 0.5) * 0.9; x += Math.cos(a) * (6 + r() * 11); y += Math.sin(a) * (6 + r() * 11); pts.push([x, y]);
      if (!tar && wd > 0.7 && r() < 0.16) crack(x, y, a + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), 3 + Math.floor(r() * 6), wd * 0.6, false);
    }
    const line = (c: CanvasRenderingContext2D, style: string, w: number, off = 0) => wrap((dy) => {
      c.beginPath(); pts.forEach(([px, py], k) => (k ? c.lineTo(px + off, py + dy + off) : c.moveTo(px + off, py + dy + off)));
      c.strokeStyle = style; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke();
    });
    if (!tar) line(g, 'rgba(176,164,146,0.28)', wd, 1.2);
    line(g, tar ? 'rgba(36,34,35,0.55)' : 'rgba(26,24,25,0.62)', wd);
    line(f, tar ? 'rgba(150,90,0,0.8)' : 'rgba(0,220,0,0.85)', wd * 1.2);
  };
  for (let i = 0; i < 13; i++) { const tar = r() < 0.3; crack(r() * W, r() * H, r() * 6.28, 9 + Math.floor(r() * 12), tar ? 2.1 : 0.95, tar); }
  // What is left of the centre line: paint worn down to the stones, cracked across. Two dashes a tile.
  for (const at of [0.06, 0.56]) {
    const x0 = W * 0.5 - 5.5, y0 = H * at, w = 11, h = H * 0.24;
    const [pv, p] = canvas(w, Math.round(h));
    p.fillStyle = '#d9b25c'; p.fillRect(0, 0, w, h);
    p.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 620; i++) { p.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.6})`; const s = 0.7 + r() * r() * 4; p.fillRect(r() * w, r() * h, s, s); }
    for (let i = 0; i < 26; i++) { p.fillStyle = `rgba(0,0,0,${0.4 + r() * 0.4})`; const y = r() * h; p.beginPath(); p.ellipse(r() < 0.5 ? 0 : w, y, 1.5 + r() * 3.5, 4 + r() * 12, 0, 0, 7); p.fill(); }
    g.globalAlpha = 0.86; g.drawImage(pv, x0, y0); g.globalAlpha = 1;
  }
  // Last night's rain: dark damp ground, and standing water in the lowest of it.
  for (const [u, v, a, b, tilt] of DAMP) {
    const blob = (c: CanvasRenderingContext2D, k: number, style: string, blur: boolean) => {
      // (In many thin coats, so it dries out gradually and no edge shows.)
      for (const s of blur ? Array.from({ length: 16 }, (_, i) => 1.5 - i * 0.034) : [1]) {
        c.beginPath();
        for (let i = 0; i <= 40; i++) {
          const t = (i / 40) * Math.PI * 2, n = 1 + 0.16 * Math.sin(t * 3 + u * 40) + 0.1 * Math.sin(t * 5 + v * 30) + 0.06 * Math.sin(t * 9);
          const x = Math.cos(t) * a * W * k * s * n, y = Math.sin(t) * b * H * k * s * n;
          const X = u * W + x * Math.cos(tilt) - y * Math.sin(tilt), Y = v * H + x * Math.sin(tilt) + y * Math.cos(tilt);
          if (i) c.lineTo(X, Y); else c.moveTo(X, Y);
        }
        c.fillStyle = style; c.fill();
      }
    };
    blob(g, 1.3, 'rgba(26,24,26,0.05)', true); blob(g, 1, 'rgba(20,20,24,0.62)', false);
    blob(f, 1.2, 'rgba(100,90,0,0.06)', true); blob(f, 0.98, 'rgb(96,14,0)', false);
  }
  // Needles and duff drifted in from the shoulders: thick at the very edge, thinning out.
  for (let i = 0; i < 9000; i++) {
    const d = Math.pow(r(), 2.6) * 0.2, u = r() < 0.5 ? d : 1 - d, a = r() * Math.PI, x = u * W, y = r() * H, len = 2 + r() * 5;
    g.strokeStyle = `hsla(${24 + r() * 14}, ${28 + r() * 16}%, ${32 + r() * 28}%, ${0.5 + r() * 0.4})`;
    g.lineWidth = 1 + r() * 1.1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  // The edges, crumbled away.
  const img = g.getImageData(0, 0, W, H), k2 = (Math.PI * 2) / H;
  for (let y = 0; y < H; y++) {
    for (const side of [0, 1]) {
      const p = side * 1.7, e = 13 + 5 * Math.sin(y * k2 * 5 + p) + 3 * Math.sin(y * k2 * 17 + p * 2) + 1.6 * Math.sin(y * k2 * 61 + p) + (r() - 0.5) * 3;
      for (let i = 0; i < 46; i++) { const x = side ? W - 1 - i : i; img.data[(y * W + x) * 4 + 3] = Math.round(255 * smooth(e - 9, e + 16, i + (r() - 0.5) * 12)); }
    }
  }
  g.putImageData(img, 0, 0);
  const map = repeating(cv, 8), surface = repeating(sv, 4, false);
  map.wrapS = surface.wrapS = THREE.ClampToEdgeWrapping;
  return { map, surface };
}

/** The shoulders: brown redwood duff, needles and the odd cone, thinning out raggedly into the forest floor (u = 1). */
function duffTexture(): THREE.CanvasTexture {
  const W = 256, H = 512;
  const [cv, g] = canvas(W, H);
  const r = rand(31);
  g.fillStyle = '#8a6c4e';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) {
    const a = r() * Math.PI, x = r() * W, y = r() * H, len = 3 + r() * 8;
    g.strokeStyle = `hsla(${24 + r() * 14}, ${24 + r() * 18}%, ${28 + r() * 36}%, ${0.4 + r() * 0.4})`;
    g.lineWidth = 0.8 + r();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  // Cones, and small stones off the road.
  for (let i = 0; i < 90; i++) {
    const x = r() * W, y = r() * H, s = 1.5 + r() * 2.6, stone = r() < 0.4;
    g.fillStyle = 'rgba(20,14,10,0.6)'; g.beginPath(); g.ellipse(x + 1.3, y + 1.6, s * 1.2, s, 0, 0, 7); g.fill();
    g.fillStyle = stone ? `hsl(30, 7%, ${42 + r() * 20}%)` : `hsl(24, 32%, ${24 + r() * 10}%)`; g.beginPath(); g.ellipse(x, y, s * 1.15, s * 0.9, r() * 3, 0, 7); g.fill();
  }
  const img = g.getImageData(0, 0, W, H), k2 = (Math.PI * 2) / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1);
    const edge = 0.36 + 0.14 * Math.sin(y * k2 * 4) + 0.1 * Math.sin(y * k2 * 13 + 2) + 0.06 * Math.sin(y * k2 * 41 + 1);
    const a = 1 - Math.min(1, Math.max(0, (u - edge) / 0.42 + (r() - 0.5) * 0.5));
    img.data[(y * W + x) * 4 + 3] = Math.round(255 * a * a);
  }
  g.putImageData(img, 0, 0);
  const t = repeating(cv, 4);
  t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * Where the sun reaches the ground, seen from above: the shadow of every trunk,
 * thrown away from the sun and softening as it goes, with the light that gets
 * through the crowns scattered over it. Painted once; the ground, the ferns and
 * the grass all read it, so it costs a texture lookup.
 */
export function buildSunMap(trees: Tree[]) {
  const X0 = -40, Z0 = -176, W = 80, D = 256, K = 8;
  shared.uSunRect.value.set(X0, Z0, W, D);
  shared.uSunMap.value = once('sun', () => {
    const [cv, g] = canvas(W * K, D * K);
    const r = rand(41);
    g.scale(K, K); g.translate(-X0, -Z0);
    g.fillStyle = '#ffffff'; g.fillRect(X0, Z0, W, D);
    const s = new THREE.Vector2(-SUN_DIR.x, -SUN_DIR.z).normalize(), n = new THREE.Vector2(-s.y, s.x);
    // Under the forest it is mostly shade.
    let gr = g.createLinearGradient(0, 4, 0, 40);
    gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(X0, Z0, W, D);
    for (const t of trees) {
      const len = 34 + t.rad * 16;
      gr = g.createLinearGradient(t.x, t.z, t.x + s.x * len, t.z + s.y * len);
      gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      for (const k of [0.7, 1, 1.35]) {
        const a = t.rad * k, b = t.rad * (k * 0.8 + (k - 0.6) * 1.1);
        g.beginPath();
        g.moveTo(t.x + n.x * a, t.z + n.y * a); g.lineTo(t.x + s.x * len + n.x * b, t.z + s.y * len + n.y * b);
        g.lineTo(t.x + s.x * len - n.x * b, t.z + s.y * len - n.y * b); g.lineTo(t.x - n.x * a, t.z - n.y * a);
        g.fill();
      }
      // Its foot.
      gr = g.createRadialGradient(t.x, t.z, t.rad * 0.7, t.x, t.z, t.rad * 3);
      gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(t.x - t.rad * 3, t.z - t.rad * 3, t.rad * 6, t.rad * 6);
    }
    // Boughs in the way, and the light that finds a way between them, both drawn out long by a low sun.
    const angle = Math.atan2(s.y, s.x);
    for (let i = 0; i < 2600; i++) {
      const lit = r() < 0.52, z = Z0 + r() * 200, x = X0 + r() * W, L = 0.5 + r() * r() * 3.4, w = 0.1 + r() * 0.3;
      g.fillStyle = lit ? `rgba(255,255,255,${0.1 + r() * 0.3})` : `rgba(0,0,0,${0.08 + r() * 0.2})`;
      for (const k of [1, 0.6]) { g.beginPath(); g.ellipse(x, z, L * k, w * k, angle + (r() - 0.5) * 0.12, 0, 7); g.fill(); }
    }
    const t = new THREE.CanvasTexture(cv);
    t.flipY = false;
    t.anisotropy = 4;
    return t;
  });
}

/** The land, the shoulders and the road. */
export function buildGround(): { group: THREE.Group; land: THREE.Mesh } {
  const group = new THREE.Group();
  // ---- the land: a grid, fine where you can see it and coarse where you can't
  const xs: number[] = [], zs: number[] = [];
  for (let x = -42; x <= 42; x += 2.4) xs.push(x);
  for (const x of [50, 62, 80, 110, 160, 230, 300]) { xs.push(x); xs.unshift(-x); }
  for (let z = -160; z <= 100; z += 4) zs.push(z);
  for (const z of [180, 210, 260]) zs.unshift(-z);
  for (const z of [114, 140, 180, 230, 300]) zs.push(z);
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const woods = new THREE.Color('#bda07a'), meadow = new THREE.Color('#c9c27a'), hay = new THREE.Color('#ffd98e'), c = new THREE.Color();
  zs.forEach((z, j) => xs.forEach((x, i) => {
    pos.push(x, groundHeight(x, z), z);
    uv.push(x, z);
    const d = Math.abs(x - roadX(z)), out = smooth(8, 36, z + 6 * Math.sin(x * 0.13));
    c.copy(woods).lerp(meadow, out).lerp(hay, smooth(10, 22, d) * smooth(20, 34, z));
    c.offsetHSL(0, 0, 0.05 * Math.sin(x * 0.31 + z * 0.17) + 0.04 * Math.sin(z * 0.41 - x * 0.2));
    // (Deep shade back among the trunks.)
    c.multiplyScalar(1 - 0.3 * smooth(12, 34, d) * (1 - out));
    col.push(c.r, c.g, c.b);
    if (i && j) { const a = (j - 1) * xs.length + i - 1, b = a + xs.length; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }));
  const land = new THREE.BufferGeometry();
  land.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  land.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  land.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  land.setIndex(idx);
  land.computeVertexNormals();
  const ground = new THREE.Mesh(land, dappled(new THREE.MeshLambertMaterial({ map: once('floor', floorTexture), vertexColors: true })));

  // ---- the road and its shoulders: ribbons along its centreline
  const W = 5.8, SH = 3;
  const ribbon = (inner: number, outer: number, y: number, vScale: number) => {
    const p: number[] = [], t: number[] = [], ix: number[] = [], nr: number[] = [];
    for (let k = 0, z = -200; z <= 200; z += 4, k++) {
      const x = roadX(z), d = roadX(z + 0.5) - roadX(z - 0.5), l = Math.hypot(1, d), nx = 1 / l, nz = -d / l;
      for (const [o, u] of [[inner, 0], [outer, 1]]) { p.push(x + nx * o, y, z + nz * o); t.push(u, z / vScale); nr.push(0, 1, 0); }
      if (k) { const a = (k - 1) * 2; if (outer > inner) ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    g.setIndex(ix);
    return g;
  };
  let surface!: THREE.CanvasTexture;
  const map = once('road', () => { const t = asphaltTextures(); surface = once('roadSurface', () => t.surface); return t.map; });
  surface ??= once('roadSurface', () => asphaltTextures().surface);
  const road = new THREE.Mesh(ribbon(-W / 2, W / 2, 0.012, TILE), dappled(new THREE.MeshStandardMaterial({ map, roughness: 1, roughnessMap: surface, bumpMap: surface, bumpScale: 1.6, envMapIntensity: 1.15, transparent: true, depthWrite: false })));
  const duff = dappled(new THREE.MeshLambertMaterial({ map: once('duff', duffTexture), transparent: true, depthWrite: false }));
  const left = new THREE.Mesh(ribbon(-W / 2 + 0.5, -W / 2 - SH, 0.008, 6), duff), right = new THREE.Mesh(ribbon(W / 2 - 0.5, W / 2 + SH, 0.008, 6), duff);
  // (Laid down in order, before anything else that is see-through.)
  left.renderOrder = right.renderOrder = -0.5; road.renderOrder = -0.4;
  for (const m of [ground, left, right, road]) m.receiveShadow = true;
  group.add(ground, left, right, road);
  return { group, land: ground };
}
