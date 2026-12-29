// Original characters and tools built from simple shapes. Cosmetic only: no effect on hitbox or speed.
import * as THREE from '../vendor/three.module.js';

export const SKIN_NAMES = ['Big Biscuit', 'Gold Static', 'Captain Tidewave'];
export const PICK_NAMES = ['Ridge Pick', 'Amethyst Fang', 'Volt Maul'];

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r) => new THREE.SphereGeometry(r, 18, 14);
const dome = (r) => new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
const ring = (r, t) => new THREE.TorusGeometry(r, t, 8, 28);
const gem = (r) => new THREE.OctahedronGeometry(r);

function model() {
  const group = new THREE.Group();
  const add = (geo, color, x = 0, y = 0, z = 0, extra) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color, shininess: 40, ...extra }));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  return { group, add };
}

export function makePickaxe(i) {
  const { group, add } = model();
  add(cyl(0.035, 0.045, 1.1), [0x7a4a22, 0x2b2633, 0x17191d][i]);
  for (let n = 0; n < 3; n++) add(cyl(0.052, 0.052, 0.045), [0xe36b1e, 0xc9ccd6, 0xffd31a][i], 0, -0.5 + n * 0.09);
  if (i === 0) { // classic two-point mining pick
    add(box(0.17, 0.14, 0.13), 0x5d6670, 0, 0.52, 0, { shininess: 90 });
    for (const s of [-1, 1]) add(cone(0.065, 0.42, 4), 0xb7c1cc, s * 0.27, 0.49, 0, { shininess: 100 }).rotation.z = -s * 1.75;
  } else if (i === 1) { // curved purple crystal blade
    add(cyl(0.075, 0.05, 0.14, 6), 0xc9ccd6, 0, 0.5);
    for (let n = 0; n < 4; n++) {
      const shard = add(gem(0.14 - n * 0.024), 0xa35bff, 0.05 + n * 0.13, 0.62 - n * n * 0.024, 0, { emissive: 0x2e0a66, flatShading: true });
      shard.scale.set(1.5, 0.8, 0.6);
      shard.rotation.z = -n * 0.38;
    }
    add(gem(0.08), 0xd9b8ff, -0.11, 0.59, 0, { emissive: 0x3a1a66, flatShading: true });
  } else { // electric maul with hazard caps
    add(cyl(0.13, 0.13, 0.36, 6), 0x2a2e36, 0.03, 0.57).rotation.z = Math.PI / 2;
    add(cyl(0.142, 0.142, 0.07, 6), 0x3ff2ff, 0.03, 0.57, 0, { emissive: 0x1aa8b8 }).rotation.z = Math.PI / 2;
    for (const x of [-0.17, 0.23]) add(cyl(0.155, 0.155, 0.05, 6), 0xffd31a, x, 0.57).rotation.z = Math.PI / 2;
    add(cone(0.055, 0.17), 0xffd31a, 0, 0.78);
  }
  return group;
}

export function makeSkin(i) {
  const { group, add } = model();
  const k = [
    { top: 0x2f9e68, legs: 0x39508f, shoes: 0x3a2a20, skin: 0xeab08a, arm: 0.6 },
    { top: 0x7a35d6, legs: 0x23232f, shoes: 0xf4f4f4, skin: 0x9a6644, arm: 0.42 },
    { top: 0x0e9a96, legs: 0x0b6f74, shoes: 0xff7a1f, skin: 0xd59a6e, arm: 0.4 },
  ][i];
  for (const s of [-1, 1]) {
    add(cyl([0.18, 0.13, 0.13][i], [0.15, 0.2, 0.1][i], 0.75), k.legs, s * 0.19, 0.47);
    add(box(0.25, 0.14, 0.42), k.shoes, s * 0.19, 0.09, 0.06);
    if (i === 1) add(box(0.27, 0.05, 0.44), 0xe23b3b, s * 0.19, 0.06, 0.06);
    add(cyl(i === 2 ? 0.1 : 0.125, 0.085, 0.68), k.top, s * k.arm, 1.12).rotation.z = s * 0.22;
    add(ball(0.1), i === 2 ? 0xff7a1f : k.skin, s * (k.arm + 0.09), 0.76);
    add(ball(0.032), 0x151515, s * 0.08, 1.75, 0.21);
  }
  add(ball(0.23), k.skin, 0, 1.72);
  if (i === 0) { // chunky
    add(ball(0.52), k.top, 0, 1.1).scale.set(1.1, 0.95, 0.95);
    add(ball(0.44), k.legs, 0, 0.82).scale.set(1.08, 0.7, 0.98);
    add(cyl(0.5, 0.5, 0.08, 20), 0x6b3f1f, 0, 0.9).scale.set(1.08, 1, 0.96);
    add(box(0.14, 0.1, 0.05), 0xffcc2e, 0, 0.9, 0.5);
    add(dome(0.245), 0xd8342c, 0, 1.77);
    add(box(0.26, 0.035, 0.2), 0xd8342c, 0, 1.8, 0.27);
    add(box(0.16, 0.045, 0.04), 0x5a3018, 0, 1.66, 0.225);
  } else if (i === 1) { // rapper: oversized hoodie, chains, shades
    add(cyl(0.31, 0.4, 0.74, 16), k.top, 0, 1.17);
    add(ring(0.2, 0.07), k.top, 0, 1.53, -0.04).rotation.x = Math.PI / 2;
    add(box(0.36, 0.18, 0.06), 0x642cb4, 0, 0.98, 0.36);
    for (let n = 0; n < 3; n++) {
      const chain = add(ring(0.16 + n * 0.05, 0.017), 0xffcc2e, 0, 1.45 - n * 0.06, 0.23 - n * 0.035, { shininess: 120 });
      chain.rotation.x = -1.25 + n * 0.08;
      chain.scale.set(1, 1.25, 1);
    }
    add(cyl(0.075, 0.075, 0.03, 6), 0xffcc2e, 0, 1.16, 0.43).rotation.x = Math.PI / 2;
    add(dome(0.245), 0x15151c, 0, 1.78);
    add(box(0.26, 0.035, 0.2), 0x15151c, 0, 1.81, -0.27);
    add(box(0.32, 0.075, 0.05), 0x08080c, 0, 1.755, 0.22, { shininess: 150, specular: 0x888888 });
  } else { // superhero: teal and orange with a red cape
    add(cyl(0.35, 0.24, 0.7, 16), k.top, 0, 1.19);
    add(gem(0.14), 0xff7a1f, 0, 1.3, 0.32).scale.set(1, 1.25, 0.35);
    add(cyl(0.265, 0.27, 0.09, 16), 0xffd31a, 0, 0.84);
    add(box(0.66, 1.15, 0.035), 0xd8342c, 0, 0.98, -0.34).rotation.x = 0.12;
    add(cyl(0.234, 0.234, 0.085, 18), 0xff7a1f, 0, 1.755);
    add(dome(0.24), 0x2a1b12, 0, 1.79);
  }
  return group;
}

export function makeArm(i) {
  const { group, add } = model();
  add(cyl(i === 0 ? 0.1 : 0.085, i === 0 ? 0.13 : 0.11, 0.62), [0x2f9e68, 0x7a35d6, 0x0e9a96][i], 0, -0.32);
  add(ball(0.095), [0xeab08a, 0x9a6644, 0xff7a1f][i]);
  return group;
}

export function dispose(object) {
  object.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
}
