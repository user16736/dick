import * as THREE from '../vendor/three.module.js';

const SKIES = [ // daylight, sunset, midnight
  { top: 0x2f7fd0, low: 0xcde8f8, sunC: 0xfff1cf, cloud: 0xffffff, deep: 0x0d6a8f, tint: 0xffffff, hemi: 0xcfe4ff, bounce: 0x5d7a35, sun: 2.4, amb: 1.8, stars: 0, dir: [0.35, 0.75, 0.4] },
  { top: 0x4a2d86, low: 0xff9d63, sunC: 0xffa04a, cloud: 0xff93c4, deep: 0x3a2350, tint: 0xffd0b0, hemi: 0xff9ec4, bounce: 0x4d3550, sun: 2.2, amb: 1.4, stars: 0, dir: [0.25, 0.16, -1] },
  { top: 0x040818, low: 0x1c2b4f, sunC: 0xbfd2ff, cloud: 0x263257, deep: 0x06142c, tint: 0x7080b0, hemi: 0x6680c4, bounce: 0x141c26, sun: 0.9, amb: 1.2, stars: 1, dir: [-0.35, 0.55, -0.75] },
];

const SKY_VS = `varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const SKY_FS = `
uniform vec3 top, low, sunC, cloud, dir; uniform float stars, clouds, t; varying vec3 v;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p)*.5 + noise(p*2.1)*.28 + noise(p*4.3)*.15 + noise(p*9.)*.07; }
void main(){
  vec3 d = normalize(v);
  vec3 c = mix(low, top, pow(max(d.y, 0.), .55));
  float s = max(dot(d, dir), 0.);
  c += sunC * (smoothstep(mix(.9993, .9988, stars), .9995, s) + pow(s, 60.) * .22);
  if (stars > .01 && d.y > 0.) c += stars * step(.996, hash(floor(d.xz / (d.y + .4) * 230.)));
  if (clouds > .5 && d.y > .02) {
    float f = fbm(d.xz / (d.y + .22) * 2.1 + t * .006);
    float a = smoothstep(.5, .66, f) * smoothstep(.03, .2, d.y);
    c = mix(c, mix(cloud, cloud * vec3(.6, .6, .74), smoothstep(.6, .82, f)), a);
  }
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

// grass tufts repeat every 64 m around the camera, so a fixed count covers the whole map
const BLADE_VS = `
attribute vec4 off; varying float h, r;
void main(){
  vec2 c = mod(off.xy - cameraPosition.xz, 64.) - 32. + cameraPosition.xz;
  float fade = 1. - smoothstep(20., 31., distance(c, cameraPosition.xz));
  float s = sin(off.z), k = cos(off.z);
  vec3 p = vec3(c.x + position.x*k - position.z*s, position.y*off.w*fade, c.y + position.x*s + position.z*k);
  if (abs(c.x) < 12.2 && abs(c.y) < 24.2) p = vec3(0., -9., 0.);
  h = position.y / .42; r = fract(off.z * 7.31);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const BLADE_FS = `
uniform vec3 tint; varying float h, r;
void main(){
  vec3 c = mix(vec3(.03, .11, .006), mix(vec3(.17, .4, .03), vec3(.34, .5, .05), r), h);
  gl_FragColor = vec4(c * tint, 1.);
  #include <colorspace_fragment>
}`;

const WATER_VS = `
uniform float t; uniform vec3 center; varying vec3 w;
void main(){
  vec2 q = position.xz;
  vec2 p = q*q*q*2400. + q*90. + center.xz;
  float y = (sin(p.x*.19 + t*1.3) + sin(p.y*.23 + t*1.7) + sin((p.x+p.y)*.11 + t)) * .12;
  w = vec3(p.x, center.y + y, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
const WATER_FS = `
uniform float t; uniform vec3 low, top, sunC, dir, deep; varying vec3 w;
void main(){
  vec2 p = w.xz;
  float dist = length(cameraPosition - w), k = 1. / (1. + dist * .012);
  float dx = cos(p.x*.9 + p.y*.4 + t*1.6)*.06 + cos(p.x*.37 - t)*.05;
  float dz = cos(p.y*1.1 - p.x*.3 + t*2.)*.06 + cos(p.y*.41 + t*.8)*.05;
  vec3 n = normalize(vec3(-dx*k, 1., -dz*k));
  vec3 e = normalize(cameraPosition - w);
  vec3 c = mix(deep, mix(low, top, .35), pow(1. - max(dot(n, e), 0.), 4.));
  c += sunC * pow(max(dot(reflect(-dir, n), e), 0.), 90.) * .7;
  c = mix(c, low, smoothstep(350., 1600., dist));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

export function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function createWorld(scene) {
  let sky = 0, ocean = false;
  const color = (name) => ({ value: new THREE.Color(SKIES[0][name]) });
  const U = {
    top: color('top'), low: color('low'), sunC: color('sunC'), cloud: color('cloud'), deep: color('deep'), tint: color('tint'),
    dir: { value: new THREE.Vector3(...SKIES[0].dir).normalize() },
    stars: { value: 0 }, clouds: { value: 1 }, t: { value: 0 }, center: { value: new THREE.Vector3() },
  };
  const shader = (vertexShader, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, ...extra });

  const hemi = new THREE.HemisphereLight(SKIES[0].hemi, SKIES[0].bounce, SKIES[0].amb);
  const sun = new THREE.DirectionalLight(SKIES[0].sunC, SKIES[0].sun);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.Fog(SKIES[0].low, 180, 1150);

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), shader(SKY_VS, SKY_FS, { side: THREE.BackSide, depthTest: false, depthWrite: false }));
  skyMesh.renderOrder = -1;
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  // ---- grass map ----
  const land = new THREE.Group();
  scene.add(land);
  const grass = canvasTexture(256, (g) => {
    g.fillStyle = '#4b8821';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 7000; i++) {
      g.fillStyle = `hsl(${80 + Math.random() * 20}, ${55 + Math.random() * 20}%, ${24 + Math.random() * 18}%)`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 5);
    }
  });
  grass.repeat.set(280, 280);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1120, 1120), new THREE.MeshLambertMaterial({ map: grass }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.03;
  plane.receiveShadow = true;
  land.add(plane);

  const rock = new THREE.MeshLambertMaterial({ color: 0x9b9ca8, flatShading: true });
  const turf = new THREE.MeshLambertMaterial({ color: 0x4f9a27, flatShading: true });
  function lump(geo, material, x, y, z) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.14 * Math.sin(p.getX(i) * 0.11 + p.getZ(i) * 0.09 + p.getY(i) * 0.2);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    land.add(mesh);
  }
  const cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 11, 3);
  [[-450, -140, 90, 55], [-330, -390, 70, 32], [430, -260, 100, 70], [480, 180, 80, 44], [-180, 470, 90, 48], [230, 450, 70, 36], [-470, 250, 95, 60]]
    .forEach(([x, z, r, h]) => {
      lump(cyl(r * 0.7, r, h), rock, x, h / 2, z);
      lump(cyl(r * 0.68, r * 0.75, h * 0.1), turf, x, h * 1.04, z);
      lump(cyl(r * 1.02, r * 1.15, h * 0.16), turf, x, h * 0.08, z);
    });
  [[-540, -300, 80, 135], [340, -480, 55, 80], [520, 40, 65, 100]]
    .forEach(([x, z, r, h]) => lump(new THREE.ConeGeometry(r, h, 7, 3), rock, x, h / 2, z));
  [[-90, -660, 90, 50], [110, -690, 115, 58], [10, -780, 60, 28]]
    .forEach(([x, z, r, h]) => lump(new THREE.ConeGeometry(r, h, 9, 2), turf, x, h / 2 - 2, z));

  const m4 = new THREE.Matrix4();
  const flowers = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffe23d }), 500);
  for (let i = 0; i < 500; i++) {
    const x = (Math.random() - 0.5) * 220, z = (Math.random() - 0.5) * 220;
    flowers.setMatrixAt(i, m4.makeTranslation(x, Math.abs(x) < 13 && Math.abs(z) < 25 ? -3 : 0.22, z));
  }
  land.add(flowers);

  const COUNT = 70000, off = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) off.set([Math.random() * 64, Math.random() * 64, Math.random() * 6.283, 0.6 + Math.random() * 0.8], i * 4);
  const bladeGeo = new THREE.InstancedBufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.05, 0, 0, 0.01, 0, 0, -0.09, 0.3, 0.03, 0.02, 0, 0.05, 0.08, 0, 0.05, 0.11, 0.36, 0.1, -0.03, 0, -0.07, 0.03, 0, -0.07, 0.02, 0.42, -0.02], 3));
  bladeGeo.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4));
  const blades = new THREE.Mesh(bladeGeo, shader(BLADE_VS, BLADE_FS, { side: THREE.DoubleSide }));
  blades.frustumCulled = false;
  land.add(blades);

  // ---- ocean (also the sea on the horizon of the grass map) ----
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 180, 180).rotateX(-Math.PI / 2), shader(WATER_VS, WATER_FS));
  water.frustumCulled = false;
  scene.add(water);

  // ---- 1v1 stairs: two dark flights in a V with a glass divider ----
  const gloss = (c) => new THREE.MeshPhongMaterial({ color: c, specular: 0x3d6ea8, shininess: 90 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(24, 1, 48), gloss(0x0a1424));
  deck.position.y = -0.5;
  deck.receiveShadow = true;
  const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(8, 0.6, 1.02), gloss(0x14223f), 36);
  const lips = new THREE.InstancedMesh(new THREE.BoxGeometry(8.06, 0.07, 0.12), gloss(0x3566a6), 36);
  for (let s = 0; s < 18; s++) for (const side of [-1, 1]) {
    const i = s * 2 + (side > 0 ? 1 : 0);
    steps.setMatrixAt(i, m4.makeTranslation(0, s * 0.6 + 0.3, side * (s + 1.5)));
    lips.setMatrixAt(i, m4.makeTranslation(0, s * 0.6 + 0.58, side * (s + 1.05)));
  }
  steps.castShadow = steps.receiveShadow = true;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 0.06), new THREE.MeshPhongMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.18, depthWrite: false, shininess: 120, specular: 0xffffff }));
  glass.position.y = 2.5;
  scene.add(deck, steps, lips, glass);

  const QUALITY = { // shadow map size, grass tufts, clouds, draw distance
    potato: [0, 0, 0, 700], low: [512, 9000, 0, 700], medium: [1024, 32000, 1, 1200], ultra: [2048, 70000, 1, 2500],
  };
  function quality(name) {
    const [size, tufts, clouds, far] = QUALITY[name] || QUALITY.medium;
    sun.castShadow = size > 0;
    if (size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    bladeGeo.instanceCount = tufts;
    flowers.visible = tufts > 0;
    U.clouds.value = clouds;
    scene.fog.far = far * 0.95;
    return far;
  }

  function ground(x, z, maxY) {
    let g = !ocean || (Math.abs(x) <= 12 && Math.abs(z) <= 24) ? 0 : -Infinity;
    if (g > maxY) g = -Infinity;
    const a = Math.abs(z);
    if (Math.abs(x) <= 4 && a >= 1 && a <= 19) {
      const h = Math.min(10.8, (a - 1) * 0.6 + 0.3);
      if (h <= maxY && h > g) g = h;
    }
    return g;
  }
  function collide(pos, r) {
    if (Math.abs(pos.x) < 4 + r && Math.abs(pos.z) < r + 0.05 && pos.y < 5) pos.z = pos.z < 0 ? -r - 0.05 : r + 0.05;
    if (!ocean) {
      pos.x = THREE.MathUtils.clamp(pos.x, -320, 320);
      pos.z = THREE.MathUtils.clamp(pos.z, -320, 320);
    }
  }

  const col = new THREE.Color(), vec = new THREE.Vector3();
  function update(dt, cam, time, focus) {
    const T = SKIES[sky], k = 1 - Math.exp(-dt * 10);
    for (const n of ['top', 'low', 'sunC', 'cloud', 'deep', 'tint']) U[n].value.lerp(col.set(T[n]), k);
    U.dir.value.lerp(vec.set(...T.dir).normalize(), k).normalize();
    U.stars.value += (T.stars - U.stars.value) * k;
    U.t.value = time;
    U.center.value.set(Math.round(cam.position.x / 2) * 2, ocean ? -6 : -1.5, Math.round(cam.position.z / 2) * 2);
    hemi.color.lerp(col.set(T.hemi), k);
    hemi.groundColor.lerp(col.set(T.bounce), k);
    hemi.intensity += (T.amb - hemi.intensity) * k;
    sun.color.copy(U.sunC.value);
    sun.intensity += (T.sun - sun.intensity) * k;
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(U.dir.value, 90);
    scene.fog.color.copy(U.low.value);
    skyMesh.position.copy(cam.position);
  }

  return {
    get ocean() { return ocean; },
    get sky() { return sky; },
    setOcean(v) { ocean = v; land.visible = !v; },
    nextSky() { sky = (sky + 1) % SKIES.length; },
    quality, ground, collide, update,
  };
}
