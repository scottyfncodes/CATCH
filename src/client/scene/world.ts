// A back road at golden hour: it runs out of the redwoods at one end and
// bends past an old red barn at the other, with a meadow either side. This puts
// it together: the light, the forest, what lies about in it, what is far away.
// The ground is in terrain.ts, what grows in foliage.ts, the barn in barn.ts.
// A handful of merged and instanced meshes, so it stays cheap on phones.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildBarn } from './barn';
import { type Planted, type Tree, buildCrowns, buildFerns, buildGrass, buildOaks, canvas, once, plant, rand } from './foliage';
import { skyEnvironment } from './light';
import { SUN_DIR, buildMotes, buildShafts, dappled, installLook, shared } from './look';
import { BARN, buildGround, buildSunMap, groundHeight, roadX } from './terrain';

export { SUN_DIR };

export const PALETTE = {
  horizon: new THREE.Color('#f7b680'),
  zenith: new THREE.Color('#3f66b4'),
  sun: new THREE.Color('#ffd7a8'),
  // Haze away from the sun (toward it, the shaders turn it gold).
  fog: new THREE.Color('#bcb3c8'),
};

/** Redwood bark: deep, wandering vertical furrows, fibrous ridges between them. Tinted per tree. */
function barkTexture(): THREE.CanvasTexture {
  const W = 256, H = 512;
  const [cv, g] = canvas(W, H);
  const r = rand(53);
  g.fillStyle = '#a99d92';
  g.fillRect(0, 0, W, H);
  // Ridges: broad plates, lit down one side and shaded down the other, that split and close up again.
  for (let i = 0; i < 90; i++) {
    const x = r() * W, y0 = r() * H, len = 90 + r() * 240, w = 5 + r() * 9, seed = 1 + Math.floor(r() * 9999);
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      if (x + dx < -20 || x + dx > W + 20 || y0 + dy > H || y0 + dy + len < 0) continue;
      const path = (off: number, wd: number, style: string) => {
        const rr = rand(seed);
        g.beginPath();
        let xx = x + dx + off;
        g.moveTo(xx, y0 + dy);
        for (let y = 12; y < len; y += 12) { xx += (rr() - 0.5) * 5; g.lineTo(xx, y0 + dy + y); }
        g.strokeStyle = style; g.lineWidth = wd; g.lineCap = g.lineJoin = 'round'; g.stroke();
      };
      path(w * 0.42, w, 'rgba(26,16,13,0.82)');
      path(0, w, `hsl(${18 + r() * 12}, ${7 + r() * 8}%, ${58 + r() * 14}%)`);
      path(-w * 0.28, w * 0.34, 'rgba(255,240,222,0.6)');
    }
  }
  // Fibres.
  for (let i = 0; i < 1500; i++) {
    const x = r() * W, y = r() * H, len = 14 + r() * 60;
    g.strokeStyle = r() < 0.4 ? `rgba(255,244,232,${0.08 + r() * 0.2})` : `rgba(48,32,26,${0.1 + r() * 0.3})`;
    g.lineWidth = 0.6 + r() * 1.1;
    for (const dy of [-H, 0, H]) { g.beginPath(); g.moveTo(x, y + dy); g.lineTo(x + (r() - 0.5) * 4, y + dy + len); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The far edge of the forest: a strip of treetops, tall and short, that tiles. */
function treelineTexture(): THREE.CanvasTexture {
  const W = 1024, H = 128;
  const [cv, g] = canvas(W, H);
  const r = rand(67);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 150; i++) {
    const x = (i / 150) * W + (r() - 0.5) * 8, h = H * (0.42 + r() * 0.5), w = 5 + h * 0.1 + r() * 4;
    for (const dx of [-W, 0, W]) {
      g.beginPath(); g.moveTo(x + dx, H - h);
      const n = 7;
      for (let k = 1; k <= n; k++) { const y = H - h + (k / n) * h, ww = w * Math.pow(k / n, 0.8); g.lineTo(x + dx + ww, y); g.lineTo(x + dx + ww * 0.55, y - 1); }
      for (let k = n; k >= 1; k--) { const y = H - h + (k / n) * h, ww = w * Math.pow(k / n, 0.8); g.lineTo(x + dx - ww * 0.55, y - 1); g.lineTo(x + dx - ww, y); }
      g.fill();
    }
  }
  g.fillRect(0, H * 0.72, W, H * 0.28);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * The evening sky, painted: gold at the horizon through rose and lavender to
 * a deep blue overhead, warmer on the sun's side, high streaks of cloud lit
 * from underneath, and the sun with its glow.
 */
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: { uSunDir: { value: SUN_DIR }, uT: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir;
      uniform float uT;
      varying vec3 vDir;
      float hash(vec2 p) { vec3 q3 = fract( vec3( p.xyx ) * 0.1031 ); q3 += dot( q3, q3.yzx + 33.33 ); return fract( ( q3.x + q3.y ) * q3.z ); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
        s *= 1.07;
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        float s = max(dot(d, uSunDir), 0.0);
        vec3 col = mix(vec3(0.99, 0.74, 0.52), vec3(0.74, 0.62, 0.76), smoothstep(0.0, 0.2, h));
        col = mix(col, vec3(0.24, 0.38, 0.69), smoothstep(0.1, 0.7, h));
        // The whole sky is warmer on the sun's side.
        col = mix(col, vec3(1.0, 0.8, 0.5), pow(s, 3.0) * 0.6 * (1.0 - 0.6 * smoothstep(0.0, 0.6, h)));
        // High cloud, combed out by the wind, drifting.
        vec2 cp = d.xz / (d.y + 0.2);
        float n = fbm(vec2(cp.x * 0.8 + uT * 0.003, cp.y * 2.4));
        float cl = smoothstep(0.46, 0.74, n) * smoothstep(0.03, 0.22, h);
        vec3 cloud = mix(vec3(0.95, 0.7, 0.68), vec3(1.0, 0.88, 0.62), pow(s, 2.0));
        cloud = mix(cloud * 0.82, cloud, smoothstep(0.5, 0.8, n));
        col = mix(col, cloud, cl * 0.85);
        col += vec3(1.0, 0.84, 0.56) * (pow(s, 1400.0) * 4.0 + pow(s, 70.0) * 0.55 + pow(s, 9.0) * 0.2);
        // Below the horizon it is all haze.
        if (d.y < 0.0) col = mix(vec3(0.99, 0.74, 0.52), mix(vec3(0.74, 0.7, 0.78), vec3(1.0, 0.79, 0.5), pow(s, 4.0)), min(1.0, -d.y * 5.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export interface World {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  update(dt: number, t: number): void;
  /** Keep the sun's shadows around this spot (the play can be a long way from the middle of the road). */
  focus(x: number, z: number): void;
  /** How high the ground is here: 0 wherever people play (pictures only; the ball itself bounces at 0). */
  groundAt(x: number, z: number): number;
  /** Let the land down flat, or back up: a ring of three or more backs off into the trees, not just along the road. */
  relief(on: boolean): void;
}

export function buildWorld(lowSpec: boolean, renderer?: THREE.WebGLRenderer): World {
  installLook();
  const scene = new THREE.Scene();
  // (The haze itself is in the shaders: see look.ts. This switches it on and gives it its colour.)
  scene.fog = new THREE.Fog(PALETTE.fog, 80, 280);

  // Sky dome.
  const skyMat = skyMaterial();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat);
  sky.frustumCulled = false;
  // (Opaque things are drawn in the order they hide one another: people, trunks, leaves, the ground, and the sky in what is left.)
  sky.renderOrder = 4;
  scene.add(sky);

  // Light: low sun + sky fill.
  const hemi = new THREE.HemisphereLight('#b9c9f2', '#5a4632', renderer ? 0.62 : 1.15);
  scene.add(hemi);
  // The sky itself lights things too: warm from the sun's side, blue from above (see light.ts).
  if (renderer) {
    scene.environment = skyEnvironment(renderer, { zenith: PALETTE.zenith, horizon: PALETTE.horizon, ground: '#66703c', sun: PALETTE.sun, sunDir: SUN_DIR });
    scene.environmentIntensity = 0.62;
  }
  const sun = new THREE.DirectionalLight('#ffc88c', 3.1);
  sun.position.copy(SUN_DIR).multiplyScalar(40);
  sun.target.position.set(0, 0, 0);
  if (!lowSpec) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const s = sun.shadow.camera;
    s.left = -18; s.right = 18; s.top = 18; s.bottom = -18; s.near = 5; s.far = 90;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun, sun.target);

  const planted: Planted[] = [];
  const add = (...ps: Planted[]) => { for (const p of ps) { planted.push(p); scene.add(p.mesh); } };
  const up = new THREE.Vector3(0, 1, 0);

  // ---- where the redwoods stand: crowding both sides of the road, a few round the barn's clearing
  const trees: Tree[] = [];
  {
    const r = rand(77);
    for (const side of [-1, 1]) {
      for (let z = -190; z < 22; z += 4 + r() * 6) {
        const n = 1 + Math.floor(r() * 2);
        for (let k = 0; k < n; k++) {
          const off = 6.4 + Math.pow(r(), 1.4) * 22;
          trees.push({ x: roadX(z) + side * off, z: z + (r() - 0.5) * 3, rad: 0.55 + r() * 0.85, h: 34 + r() * 22 });
        }
      }
    }
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, d = 34 + r() * 30;
      const x = BARN.x + Math.sin(a) * d, z = BARN.z + Math.cos(a) * d;
      if (Math.abs(x - roadX(z)) < 7) continue;
      trees.push({ x, z, rad: 0.4 + r() * 0.5, h: 24 + r() * 16 });
    }
  }
  // (Nearest first, looking down the road into the forest: the far ones are hidden, and cost nothing.)
  trees.sort((a, b) => b.z - a.z);
  buildSunMap(trees);

  const { group: ground, land } = buildGround();
  land.renderOrder = 3;
  scene.add(ground, buildBarn());

  // ---- the redwoods: fluted trunks that spread into the ground, crowns far overhead
  {
    const r = rand(78);
    const profile: [number, number][] = [[2.05, -0.03], [1.62, 0], [1.24, 0.014], [1.05, 0.045], [0.96, 0.14], [0.8, 0.55], [0.4, 0.99]];
    const geo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 10);
    const pos = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x);
      uv.setXY(i, uv.getX(i) * 4, y * 9);
      // The buttresses are not round, and the flutes between them run on up the trunk.
      const low = Math.max(0, 1 - y / 0.05), k = 1 + (0.2 * low * low + 0.035) * Math.sin(a * 5 + 1.3) + 0.07 * low * Math.sin(a * 3);
      pos.setX(i, x * k); pos.setZ(i, z * k);
      const shade = (0.42 + 0.58 * Math.min(1, Math.max(0, y) / 0.05)) * (1 - 0.35 * Math.max(0, (y - 0.3) / 0.7));
      // (Moss on the side away from the sun, down where it is damp.)
      const moss = 0.3 * Math.max(0, 1 - y / 0.09) * Math.max(0, Math.cos(a - 0.88));
      col[i * 3] = shade * (1 - moss); col[i * 3 + 1] = shade * (1 + moss * 0.35); col[i * 3 + 2] = shade * (1 - moss * 0.5);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const bark = once('bark', barkTexture);
    const trunks = plant(geo, new THREE.MeshLambertMaterial({ map: bark, vertexColors: true }), trees.map((t) => {
      // (Back among the others it is darker.)
      const deep = Math.min(1, Math.max(0, (Math.abs(t.x - roadX(t.z)) - 8) / 20));
      return {
        p: new THREE.Vector3(t.x, groundHeight(t.x, t.z), t.z), q: new THREE.Quaternion().setFromAxisAngle(up, r() * 6.28), s: new THREE.Vector3(t.rad, t.h, t.rad),
        c: new THREE.Color().setHSL(0.03 + r() * 0.03, 0.4 + r() * 0.14, (0.5 + r() * 0.1) * (1 - 0.3 * deep)),
      };
    })), crowns = buildCrowns(trees, groundHeight, lowSpec);
    trunks.mesh.renderOrder = 1; crowns.mesh.renderOrder = 2;
    add(trunks, crowns);
  }

  // ---- undergrowth
  {
    const r = rand(79), clear = (x: number, z: number, m: number) => trees.every((t) => Math.hypot(t.x - x, t.z - z) > t.rad * m);
    const ferns: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < (lowSpec ? 230 : 460); i++) {
      // In drifts, thickest along the foot of the bank.
      const z = -140 + Math.pow(r(), 0.72) * 162, off = 4.9 + Math.pow(r(), 1.7) * 15, side = r() < 0.5 ? -1 : 1, x = roadX(z) + side * off;
      if (!clear(x, z, 1.25) || Math.sin(z * 0.5 + side * 2) + Math.sin(z * 0.23) < -0.9) continue;
      ferns.push({ x, y: groundHeight(x, z), z, s: (0.6 + r() * 0.6) * (off < 6.4 ? 0.8 : 1.2) });
    }
    ferns.sort((a, b) => b.z - a.z);
    add(buildFerns(ferns));
    const grass: { x: number; y: number; z: number; s: number; dry: number }[] = [];
    for (let i = 0; i < (lowSpec ? 1000 : 2000); i++) {
      const field = r() < 0.62, z = field ? 17 + Math.pow(r(), 1.3) * 66 : -34 + r() * 58, off = 4 + Math.pow(r(), field ? 1.35 : 2.2) * (field ? 26 : 12);
      const x = roadX(z) + (r() < 0.5 ? -1 : 1) * off;
      if (Math.abs(x - BARN.x) < 10 && Math.abs(z - BARN.z) < 11) continue;
      const dry = Math.min(1, Math.max(0, (off - 5) / 7)) * Math.min(1, Math.max(0, (z - 14) / 14));
      grass.push({ x, y: groundHeight(x, z), z, s: 0.2 + r() * 0.2 + dry * 0.38, dry });
    }
    add(buildGrass(grass));
  }

  // ---- what lies about: mossy boulders, a fallen redwood, stumps (all in one mesh)
  {
    const r = rand(80), parts: THREE.BufferGeometry[] = [], moss = new THREE.Color('#76803f'), v = new THREE.Vector3();
    const put = (g: THREE.BufferGeometry, base: string, mossy: number) => {
      const n = g.index ? g.toNonIndexed() : g;
      n.deleteAttribute('uv');
      n.computeVertexNormals();
      const nr = n.attributes.normal, c = new THREE.Color(), b = new THREE.Color(base), col = new Float32Array(nr.count * 3);
      for (let i = 0; i < nr.count; i++) { c.copy(b).lerp(moss, mossy * Math.max(0, nr.getY(i) * 1.5 - 0.4)); c.multiplyScalar(0.75 + 0.35 * Math.max(0, nr.getY(i))).toArray(col, i * 3); }
      n.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(n);
    };
    for (let i = 0; i < 22; i++) {
      const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, s = 0.24 + r() * r() * 0.85, seed = r() * 50;
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k);
        // Planed off here and there, the way rock breaks.
        const d = 0.86 + 0.16 * Math.sin(v.x * 2.7 + seed) * Math.sin(v.y * 3.1 + seed * 2) + 0.1 * Math.sin(v.z * 4.3 + seed);
        v.multiplyScalar(d); v.x = Math.min(v.x, 0.72); v.y = Math.min(v.y, 0.66); p.setXYZ(k, v.x, v.y, v.z);
      }
      const z = -70 + r() * 88, x = (r() < 0.5 ? -1 : 1) * (5.6 + s + r() * 7);
      g.scale(s * 1.3, s, s); g.rotateY(r() * 6.28); g.translate(x, groundHeight(x, z) + s * 0.24, z);
      put(g, r() < 0.5 ? '#7f7a74' : '#8c8174', 0.8);
    }
    const log = (x: number, z: number, len: number, rad: number, yaw: number) => {
      const g = new THREE.CylinderGeometry(rad * 0.82, rad, len, 12, 6), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + 0.06 * Math.sin(a * 5) + 0.05 * Math.sin(p.getY(k) * 2 + a * 2); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); }
      g.rotateZ(Math.PI / 2); g.rotateY(yaw); g.translate(x, groundHeight(x, z) + rad * 0.7, z);
      put(g, '#6d4a36', 1);
    };
    log(-10.5, -24, 9, 0.62, 1.15); log(11.5, -40, 13, 0.75, -1.3); log(-9.2, 11, 5.5, 0.42, 1.4); log(10, 13.5, 4.5, 0.36, -0.5);
    for (const [x, z, rad] of [[8.1, -12.5, 0.72], [-8.8, -3, 0.6], [-9.6, -48, 1]]) { const g = new THREE.CylinderGeometry(rad * 0.86, rad * 1.25, 0.9, 11, 2); g.translate(x, groundHeight(x, z) + 0.35, z); put(g, '#7a543b', 0.7); }
    const lying = new THREE.Mesh(mergeGeometries(parts)!, dappled(new THREE.MeshLambertMaterial({ vertexColors: true }), 1));
    scene.add(lying);
    planted.push({ mesh: lying as unknown as THREE.InstancedMesh, y: new Float32Array(0) });
  }

  // ---- oaks out in the meadow
  {
    const r = rand(42), spots: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + (r() - 0.5) * 0.25;
      // Leave the sun side more open so the sky glows through.
      const open = Math.abs(Math.atan2(Math.sin(a - Math.atan2(SUN_DIR.x, SUN_DIR.z)), Math.cos(a - Math.atan2(SUN_DIR.x, SUN_DIR.z)))) < 0.5;
      const d = (open ? 52 : 34) + r() * 26, s = 0.9 + r() * 0.8;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      // The redwoods own the road corridor, and the view down the road to the barn stays clear.
      if ((Math.abs(x - roadX(z)) < 24 && z < 18) || Math.hypot(x - BARN.x, z - BARN.z) < 22 || (z > 0 && Math.abs(x - roadX(z)) < 16)) continue;
      spots.push({ x, y: groundHeight(x, z), z, s });
    }
    add(...buildOaks(spots));
  }

  // ---- far away: hills all round, and the edge of the forest along the foot of them
  {
    const r = rand(99), parts: THREE.BufferGeometry[] = [], c = new THREE.Color();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, hill = new THREE.SphereGeometry(40 + r() * 30, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      hill.scale(1.4, 0.3 + r() * 0.3, 1);
      hill.translate(Math.sin(a) * 215, -2, Math.cos(a) * 215);
      const n = hill.attributes.position.count, col = new Float32Array(n * 3);
      c.set('#5f7a5c').offsetHSL((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.06);
      for (let k = 0; k < n; k++) c.toArray(col, k * 3);
      hill.setAttribute('color', new THREE.BufferAttribute(col, 3));
      hill.deleteAttribute('uv');
      parts.push(hill);
    }
    scene.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true })));
    const line = once('treeline', treelineTexture);
    const rows = ([[150, 21, 7, '#33452f'], [186, 34, 6, '#4b6050']] as const).map(([rad, h, rep, tint]) => {
      const g = new THREE.CylinderGeometry(rad, rad, h, 40, 1, true).translate(0, h / 2 - 1.5, 0), uv = g.attributes.uv, col = new Float32Array(uv.count * 3);
      c.set(tint);
      for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * rep + rad * 0.013); c.toArray(col, i * 3); }
      return g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    });
    scene.add(new THREE.Mesh(mergeGeometries(rows), new THREE.MeshBasicMaterial({ vertexColors: true, alphaMap: line, alphaTest: 0.5, side: THREE.BackSide })));
  }

  // Light coming down through the trees, and what drifts in it.
  const shafts = buildShafts(lowSpec, roadX);
  const motes = buildMotes(lowSpec, roadX);
  (motes.points.material as THREE.ShaderMaterial).uniforms.uPx.value = renderer ? renderer.getPixelRatio() : 1;
  scene.add(shafts.mesh, motes.points);
  let clock = 0, high = true;

  return {
    scene,
    sun,
    focus(x, z) {
      // In steps, so shadow edges don't swim as you walk.
      const qx = Math.round(x / 3) * 3, qz = Math.round(z / 3) * 3;
      if (sun.target.position.x === qx && sun.target.position.z === qz) return;
      sun.target.position.set(qx, 0, qz);
      sun.position.copy(SUN_DIR).multiplyScalar(40).add(sun.target.position);
      sun.target.updateMatrixWorld();
    },
    groundAt: (x, z) => (high ? groundHeight(x, z) : 0),
    relief(on) {
      if (on === high) return;
      high = on;
      // (A sliver of height left, so the ground's own shading survives.)
      land.scale.y = on ? 1 : 0.001;
      for (const p of planted) {
        if (!p.y.length) { p.mesh.visible = on; continue; }
        const a = p.mesh.instanceMatrix;
        for (let i = 0; i < p.y.length; i++) a.array[i * 16 + 13] = on ? p.y[i] : 0;
        a.needsUpdate = true;
      }
    },
    update(dt) {
      clock += dt;
      skyMat.uniforms.uT.value = clock;
      shared.uWind.value = clock;
      shafts.update(clock);
      motes.update(clock);
    },
  };
}
