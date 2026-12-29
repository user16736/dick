import * as THREE from '../vendor/three.module.js';
import { canvasTexture } from './world.js';

export const TYPES = ['wall', 'floor', 'stair', 'cone'];
const C = 4, H = 3; // cell width, level height
const TILES = { wall: 9, floor: 4, stair: 4, cone: 4 };
const CORNERS = [[-2, -2], [2, -2], [2, 2], [-2, 2]];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { clamp } = THREE.MathUtils;
const cache = new Map();

// thin box spanned by four corners: a->b is across a plank, b->c is along it
function slab(o, a, b, c, d, thickness, tint) {
  const h = thickness.clone().multiplyScalar(0.5);
  const top = [a, b, c, d].map((p) => p.clone().add(h));
  const bot = [a, b, c, d].map((p) => p.clone().sub(h));
  const quad = (q, u, v, shade) => {
    const uv = [[0, 0], [u, 0], [u, v], [0, v]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      o.p.push(q[i].x, q[i].y, q[i].z);
      o.u.push(...uv[i]);
      o.c.push(shade, shade, shade);
    }
  };
  const u = a.distanceTo(b) / 2, v = b.distanceTo(c) / 2;
  quad(top, u, v, tint);
  quad(bot, u, v, tint);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad([bot[i], bot[j], top[j], top[i]], bot[i].distanceTo(bot[j]) / 2, 0.1, tint * 0.75);
  }
}

// wall, floor and stair tiles. style: 0 wood, 1 brick, 2 edit grid, 3 solid (aiming)
function panel(o, type, t, style, rnd) {
  const wall = type === 'wall', n = wall ? 3 : 2, c = t % n, r = Math.floor(t / n);
  const w = wall ? 4 / 3 : 2, d = wall ? 1 : 2;
  const x0 = -2 + c * w, x1 = x0 + w, z0 = (wall ? 0 : -2) + r * d, z1 = z0 + d;
  const P = wall ? (x, y) => V(x, y, 0) : type === 'floor' ? (x, z) => V(x, 0, z) : (x, z) => V(x, ((z + 2) * H) / C, z);
  const th = wall ? V(0, 0, 0.2) : V(0, 0.2, 0);
  const rect = (a, b, e, f, thick, tint) => slab(o, P(a, e), P(b, e), P(b, f), P(a, f), thick, tint);
  if (style >= 2) {
    const m = style === 2 ? 0.05 : 0;
    return rect(x0 + m, x1 - m, z0 + m, z1 - m, th, 1);
  }
  if (style === 1) rect(x0, x1, z0, z1, th, 0.9 + rnd() * 0.15);
  else if (type === 'stair') {
    for (let j = 0; j < 4; j++) {
      const a = z0 + (j * d) / 4 + 0.04, b = a + d / 4 - 0.08;
      slab(o, P(x0, a), P(x0, b), P(x1, b), P(x1, a), th, 0.7 + rnd() * 0.4);
    }
  } else {
    for (let j = 0, m = wall ? 3 : 4; j < m; j++) {
      const a = x0 + (j * w) / m + 0.025;
      rect(a, a + w / m - 0.05, z0, z1, th, 0.7 + rnd() * 0.4);
    }
  }
  // support beams on the outer edges of the piece
  const beam = th.clone().multiplyScalar(1.35), e = 0.18;
  if (c === 0) rect(x0, x0 + e, z0, z1, beam, 0.55);
  if (c === n - 1) rect(x1 - e, x1, z0, z1, beam, 0.55);
  if (r === 0) slab(o, P(x0, z0), P(x0, z0 + e), P(x1, z0 + e), P(x1, z0), beam, 0.55);
  if (r === (wall ? 2 : 1)) slab(o, P(x0, z1 - e), P(x0, z1), P(x1, z1), P(x1, z1 - e), beam, 0.55);
  if (wall && style === 0 && r === 1) slab(o, P(x0, z0 + 0.05), P(x0, z0 + 0.25), P(x1, z1 - 0.05), P(x1, z1 - 0.25), beam, 0.65);
}

// one triangular face of the cone
function coneSide(o, s, style, rnd) {
  const A = V(CORNERS[s][0], 0, CORNERS[s][1]);
  const B = V(CORNERS[(s + 1) % 4][0], 0, CORNERS[(s + 1) % 4][1]);
  const P = V(0, 1.5, 0), th = V(0, 0.16, 0);
  const at = (Q, k) => Q.clone().lerp(P, k);
  if (style) slab(o, A, B, P, P, th, 1);
  else {
    for (let j = 0; j < 5; j++) {
      const a = j / 5 + 0.012, b = (j + 1) / 5 - 0.012;
      slab(o, at(A, a), at(A, b), at(B, b), at(B, a), th, 0.7 + rnd() * 0.4);
    }
  }
  if (style >= 2) return;
  const beam = V(0, 0.24, 0);
  slab(o, A, at(A, 0.07), at(B, 0.07), B, beam, 0.55);
  const side = B.clone().sub(A).normalize().multiplyScalar(0.18);
  slab(o, A, A.clone().add(side), P, P, beam, 0.55);
}

// cached and shared: one geometry per (type, style, removed tiles)
function geometry(type, style, mask) {
  const key = `${type}${style}:${mask}`;
  if (cache.has(key)) return cache.get(key);
  const o = { p: [], u: [], c: [] };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < TILES[type]; t++) {
    if ((mask >> t) & 1) continue;
    if (type === 'cone') coneSide(o, t, style, rnd);
    else panel(o, type, t, style, rnd);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

export function createBuilder(scene) {
  const wood = canvasTexture(128, (g) => {
    g.fillStyle = '#a07d5b';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.6 ? '60,38,22' : '222,196,166'}, ${0.15 + Math.random() * 0.35})`;
      g.fillRect(Math.random() * 128, 0, 1 + Math.random() * 3, 128);
    }
  });
  const brick = canvasTexture(128, (g) => {
    g.fillStyle = '#cfc4b4';
    g.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) {
      g.fillStyle = `hsl(${8 + Math.random() * 10}, ${45 + Math.random() * 15}%, ${36 + Math.random() * 12}%)`;
      g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28);
    }
  });
  const mats = [wood, brick].map((map) => new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide }));

  const root = new THREE.Group(), overlay = new THREE.Group();
  const ghost = new THREE.Mesh(geometry('wall', 1, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  ghost.visible = false;
  scene.add(root, overlay, ghost);
  const pieces = new Map(), cells = new Map();
  const ray = new THREE.Raycaster();
  let edit = null;

  const keyOf = (t) => `${t.type === 'wall' ? `wall${t.r}` : t.type},${t.i},${t.l},${t.k}`;
  const cellsOf = (p) => (p.type !== 'wall' ? [`${p.i},${p.k}`] : [`${p.i},${p.k}`, p.r ? `${p.i - 1},${p.k}` : `${p.i},${p.k - 1}`]);

  function transform(object, t) {
    object.rotation.y = (t.r * Math.PI) / 2;
    if (t.type === 'wall') object.position.set(t.i * C + (t.r ? 0 : 2), t.l * H, t.k * C + (t.r ? 2 : 0));
    else object.position.set(t.i * C + 2, t.l * H, t.k * C + 2);
  }
  function near(x, z, reach = 1) {
    const i = Math.floor(x / C), k = Math.floor(z / C), out = new Set();
    for (let a = -reach; a <= reach; a++) {
      for (let b = -reach; b <= reach; b++) cells.get(`${i + a},${k + b}`)?.forEach((p) => out.add(p));
    }
    return out;
  }
  function supported(t) {
    if (t.l === 0) return true;
    if (Math.abs(t.i * C + 2) < 10 && Math.abs(t.k * C + 2) < 24 && t.l <= 4) return true; // beside the 1v1 stairs
    for (const p of near(t.i * C + 2, t.k * C + 2)) if (Math.abs(p.l - t.l) <= 1) return true;
    return false;
  }
  const valid = (t) => !pieces.has(keyOf(t)) && supported(t);

  function place(t, mat) {
    if (!valid(t)) return false;
    const p = { ...t, mat, mask: 0, hp: mat ? 300 : 150 };
    p.mesh = new THREE.Mesh(geometry(p.type, mat, 0), mats[mat]);
    p.mesh.castShadow = p.mesh.receiveShadow = true;
    p.mesh.userData.piece = p;
    p.mesh.raycast = function (caster, hits) { // aim at the solid shape, not the gaps between planks
      const shown = this.geometry;
      this.geometry = geometry(p.type, 3, p.mask);
      THREE.Mesh.prototype.raycast.call(this, caster, hits);
      this.geometry = shown;
    };
    transform(p.mesh, p);
    p.mesh.updateMatrix();
    p.mesh.matrixAutoUpdate = false;
    root.add(p.mesh);
    p.mesh.updateMatrixWorld();
    pieces.set(keyOf(p), p);
    for (const c of cellsOf(p)) {
      if (!cells.has(c)) cells.set(c, new Set());
      cells.get(c).add(p);
    }
    return true;
  }
  function remove(p) {
    if (edit?.piece === p) endEdit(false);
    root.remove(p.mesh);
    pieces.delete(keyOf(p));
    for (const c of cellsOf(p)) cells.get(c)?.delete(p);
  }
  function clear() {
    endEdit(false);
    root.clear();
    pieces.clear();
    cells.clear();
  }

  // ---- collision ----
  function toLocal(p, x, z) {
    const a = (p.r * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    const dx = x - p.mesh.position.x, dz = z - p.mesh.position.z;
    return [dx * c - dz * s, dx * s + dz * c, c, s];
  }
  function heights(p, x, z) { // standable surfaces above the piece base
    const out = [], solid = (t) => !((p.mask >> t) & 1), ax = Math.abs(x), az = Math.abs(z);
    if (ax > 2.001) return out;
    if (p.type === 'wall') {
      const c = clamp(Math.floor((x + 2) * 0.75), 0, 2);
      if (az < 0.3) for (let r = 0; r < 3; r++) if (solid(r * 3 + c)) out.push(r + 1);
    } else if (az <= 2.001) {
      if (p.type === 'cone') {
        if (solid(az >= ax ? (z < 0 ? 0 : 2) : x > 0 ? 1 : 3)) out.push(1.5 * (1 - Math.max(ax, az) / 2) + 0.08);
      } else if (solid((z >= 0 ? 2 : 0) + (x >= 0 ? 1 : 0))) {
        out.push(p.type === 'floor' ? 0.1 : ((z + 2) * H) / C + 0.1);
      }
    }
    return out;
  }
  function ground(x, z, maxY) {
    let best = -Infinity;
    for (const p of near(x, z)) {
      const [lx, lz] = toLocal(p, x, z);
      for (const h of heights(p, lx, lz)) {
        const y = p.l * H + h;
        if (y <= maxY && y > best) best = y;
      }
    }
    return best;
  }
  function ceiling(x, z, minY) {
    let best = Infinity;
    for (const p of near(x, z)) {
      if (p.type === 'wall') continue;
      const [lx, lz] = toLocal(p, x, z);
      for (const h of heights(p, lx, lz)) {
        const y = p.l * H + h - 0.2;
        if (y >= minY - 0.05 && y < best) best = y;
      }
    }
    return best;
  }
  function collide(pos, radius) { // walls push the player out sideways
    for (const p of near(pos.x, pos.z)) {
      if (p.type !== 'wall') continue;
      let [lx, lz, c, s] = toLocal(p, pos.x, pos.z);
      for (let t = 0; t < 9; t++) {
        if ((p.mask >> t) & 1) continue;
        const x0 = -2 + ((t % 3) * 4) / 3, y0 = p.l * H + Math.floor(t / 3);
        if (y0 + 1 <= pos.y + 0.55 || y0 >= pos.y + 1.8) continue;
        let dx = lx - clamp(lx, x0, x0 + 4 / 3), dz = lz - clamp(lz, -0.1, 0.1), d = Math.hypot(dx, dz);
        if (d >= radius) continue;
        let m = radius - d;
        if (d < 1e-4) { dx = 0; dz = lz < 0 ? -1 : 1; d = 1; m = radius + 0.1 - Math.abs(lz); }
        const px = (dx / d) * m, pz = (dz / d) * m;
        pos.x += px * c + pz * s;
        pos.z += -px * s + pz * c;
        lx += px;
        lz += pz;
      }
    }
  }

  // ---- placement ----
  function target(type, pos, yaw, pitch, rotation) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), alongZ = Math.abs(fz) >= Math.abs(fx);
    const pi = Math.floor(pos.x / C), pk = Math.floor(pos.z / C);
    if (type === 'wall') {
      const f = alongZ ? fz : fx, at = alongZ ? pos.z : pos.x, cell = alongZ ? pk : pi;
      const line = f > 0 ? cell + 1 : cell;
      const dist = Math.abs(line * C - at) / Math.abs(f);
      const base = Math.floor((pos.y + 0.3) / H);
      const l = Math.max(0, clamp(Math.floor((pos.y + 1.65 + Math.tan(pitch) * dist) / H), base - 1, base + 1));
      if (alongZ) return { type, r: 0, l, k: line, i: clamp(Math.floor((pos.x + fx * dist) / C), pi - 1, pi + 1) };
      return { type, r: 1, l, i: line, k: clamp(Math.floor((pos.z + fz * dist) / C), pk - 1, pk + 1) };
    }
    const reach = pitch < -0.95 ? 0 : 3;
    let i = Math.floor((pos.x + fx * reach) / C), k = Math.floor((pos.z + fz * reach) / C);
    if (reach && i === pi && k === pk) { if (alongZ) k += Math.sign(fz); else i += Math.sign(fx); }
    let l = Math.floor((pos.y + (type === 'floor' ? 1.2 : 1.6)) / H);
    if (pitch > 0.5) l++;
    else if (pitch < -0.5 && type !== 'floor') l = Math.floor((pos.y + 0.3) / H);
    const facing = alongZ ? (fz > 0 ? 0 : 2) : fx > 0 ? 1 : 3;
    return { type, i, k, l: Math.max(0, l), r: type === 'stair' ? (facing + rotation) % 4 : 0 };
  }
  function preview(t) {
    ghost.visible = !!t && !edit;
    if (!ghost.visible) return;
    ghost.geometry = geometry(t.type, 1, 0);
    transform(ghost, t);
    ghost.material.color.set(valid(t) ? 0x39a9ff : 0xff3b3b);
  }
  function pick(origin, dir, far) {
    ray.set(origin, dir);
    ray.far = far;
    const hit = ray.intersectObjects([...near(origin.x, origin.z, 2)].map((p) => p.mesh), false)[0];
    return hit?.object.userData.piece;
  }
  function damage(p, amount) {
    p.hp -= amount;
    if (p.hp > 0) return false;
    remove(p);
    return true;
  }

  // ---- editing ----
  const paint = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthTest: false, side: THREE.DoubleSide });
  const keepPaint = paint(0x39a9ff, 0.4), cutPaint = paint(0xffffff, 0.06);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false });
  const full = (type) => (1 << TILES[type]) - 1;

  function repaint() {
    for (const m of overlay.children) m.material = (edit.mask >> m.userData.tile) & 1 ? cutPaint : keepPaint;
  }
  function startEdit(p) {
    edit = { piece: p, mask: p.mask };
    for (let t = 0; t < TILES[p.type]; t++) {
      const m = new THREE.Mesh(geometry(p.type, 2, full(p.type) ^ (1 << t)), keepPaint);
      m.userData.tile = t;
      transform(m, p);
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), lineMat));
      overlay.add(m);
    }
    repaint();
    overlay.updateMatrixWorld(true);
  }
  function hoverTile(origin, dir) {
    if (!edit) return undefined;
    ray.set(origin, dir);
    ray.far = 12;
    return ray.intersectObjects(overlay.children, false)[0]?.object.userData.tile;
  }
  const isCut = (t) => !!(edit && (edit.mask >> t) & 1);
  function setTile(t, cut) {
    if (!edit) return;
    edit.mask = cut ? edit.mask | (1 << t) : edit.mask & ~(1 << t);
    repaint();
  }
  function setMask(p, mask) {
    p.mask = mask;
    p.mesh.geometry = geometry(p.type, p.mat, mask);
  }
  function endEdit(apply) {
    if (!edit) return;
    const { piece, mask } = edit;
    if (apply && mask !== full(piece.type)) setMask(piece, mask);
    overlay.traverse((o) => { if (o.isLineSegments) o.geometry.dispose(); });
    overlay.clear();
    edit = null;
  }
  function resetEdit() {
    if (!edit) return;
    const { piece } = edit;
    endEdit(false);
    setMask(piece, 0);
  }

  function potato(on) {
    for (const m of mats) {
      m.transparent = on;
      m.opacity = on ? 0.25 : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    }
  }

  return {
    place, clear, target, preview, pick, damage, ground, ceiling, collide,
    startEdit, hoverTile, isCut, setTile, endEdit, resetEdit, setMask, potato,
    get count() { return pieces.size; },
  };
}
