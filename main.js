import * as THREE from '../vendor/three.module.js';
import { S, save, ACTIONS, defaultKeys, keyLabel } from './settings.js';
import { createWorld } from './world.js';
import { createBuilder, TYPES } from './build.js';
import { createPlayer } from './player.js';
import { SKIN_NAMES, PICK_NAMES, makeSkin, makePickaxe, makeArm, dispose } from './cosmetics.js';
import { initAudio, equipSound, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: S.quality !== 'low' && !S.potato, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.autoClear = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(80, 1, 0.1, 1200);
camera.rotation.order = 'YXZ';
const world = createWorld(scene);
const build = createBuilder(scene);
const player = createPlayer();
player.respawn();

// hands and menu previews are drawn in a second pass so they never clip into builds
const handScene = new THREE.Scene();
const handCamera = new THREE.PerspectiveCamera(60, 1, 0.05, 20);
const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
keyLight.position.set(1, 2, 1.5);
handScene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 2.2), keyLight);
const hands = new THREE.Group(), rig = new THREE.Group(), showcase = new THREE.Group();
rig.scale.setScalar(0.62);
hands.add(rig);
handScene.add(hands, showcase);

function refreshCosmetics() {
  dispose(rig); rig.clear();
  dispose(showcase); showcase.clear();
  const tool = makePickaxe(S.pick);
  tool.position.y = 0.34;
  const arm = makeArm(S.skin);
  arm.rotation.z = -0.5;
  rig.add(arm, tool);
  const body = makeSkin(S.skin);
  body.position.y = -0.95;
  const shelf = makePickaxe(S.pick);
  shelf.position.x = 0.95;
  shelf.rotation.z = -0.35;
  showcase.add(body, shelf);
  showcase.position.set(1.25, 0, -3.4);
}

let playing = false, locked = false, mode = 'pick', backMode = 'pick', piece = 'wall', material = 0, rotation = 0;
let holding = false, drag = null, binding = null, warning = '';
let swingT = 1, equipT = 1, lastPlace = 0, lastSwing = 0;
const down = new Set();
const dir = new THREE.Vector3(), origin = new THREE.Vector3();

function hud() {
  const slot = (name, action, on) => `<b class="${on ? 'on' : ''}">${name}<small>${keyLabel(S.keys[action])}</small></b>`;
  $('slots').innerHTML = slot(PICK_NAMES[S.pick], 'pickaxe', mode === 'pick') + TYPES.map((t) => slot(t, t, mode !== 'pick' && piece === t)).join('');
  $('info').textContent = mode === 'edit'
    ? `Editing: click tiles to cut them. ${keyLabel(S.keys.confirm)} confirms, ${keyLabel(S.keys.resetEdit)} or right-click resets.`
    : `${material ? 'Brick' : 'Wood'} (${keyLabel(S.keys.material)} to switch)`;
  $('btnReset').textContent = `Reset builds [${keyLabel(S.keys.resetBuilds)}]`;
  $('btnEnv').textContent = `${world.ocean ? 'Ocean' : 'Grass'} [${keyLabel(S.keys.environment)}]`;
  $('btnSky').textContent = `${['Daylight', 'Sunset', 'Midnight'][world.sky]} [${keyLabel(S.keys.sky)}]`;
}

function finishEdit(apply) {
  if (mode !== 'edit') return;
  build.endEdit(apply);
  mode = backMode;
  drag = null;
  hud();
}
function equip(index) {
  finishEdit(false);
  if (mode === 'pick' && index === S.pick) return;
  mode = 'pick';
  if (index !== S.pick) { S.pick = index; save(); refreshCosmetics(); }
  equipT = 0;
  equipSound(index); // the only place in gameplay that plays a pull-out sound
  hud();
}
function select(type) {
  finishEdit(false);
  mode = 'build';
  piece = type;
  rotation = 0;
  hud();
}
function aim() {
  camera.position.set(player.pos.x, player.pos.y + 1.65, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  camera.updateMatrixWorld();
  camera.getWorldDirection(dir);
}

const actions = {
  wall: () => select('wall'),
  floor: () => select('floor'),
  stair: () => select('stair'),
  cone: () => select('cone'),
  build: () => (mode === 'pick' ? select(piece) : equip(S.pick)),
  material: () => { material ^= 1; hud(); },
  edit: () => {
    if (mode === 'edit') { finishEdit(true); return; }
    aim();
    const found = build.pick(camera.position, dir, 8);
    if (!found) return;
    backMode = mode;
    mode = 'edit';
    build.startEdit(found);
    hud();
  },
  confirm: () => finishEdit(true),
  resetEdit: () => {
    if (mode === 'edit') { build.resetEdit(); mode = backMode; drag = null; hud(); return; }
    aim();
    const found = build.pick(camera.position, dir, 8);
    if (found) build.setMask(found, 0);
  },
  pickaxe: () => equip(S.pick),
  swap: () => equip((S.pick + 1) % PICK_NAMES.length),
  resetBuilds: () => { finishEdit(false); build.clear(); },
  environment: () => {
    world.setOcean(!world.ocean);
    if (!world.ocean && player.pos.y < 0) { player.pos.y = 0; player.vy = 0; }
    hud();
  },
  sky: () => { world.nextSky(); hud(); },
};

function tryPlace(now) {
  lastPlace = now;
  if (build.place(build.target(piece, player.pos, player.yaw, player.pitch, rotation), material)) sfx('place');
}
function swing(now) {
  if (now - lastSwing < 260) return;
  lastSwing = now;
  swingT = 0;
  const hit = build.pick(camera.position, dir, 4.5);
  if (hit) sfx(build.damage(hit, 75) ? 'break' : 'hit');
}
function press() {
  aim();
  const now = performance.now();
  if (mode === 'build') tryPlace(now);
  else if (mode === 'pick') swing(now);
  else {
    const tile = build.hoverTile(camera.position, dir);
    if (tile === undefined) return;
    drag = !build.isCut(tile);
    build.setTile(tile, drag);
  }
}
function hold(now) {
  aim();
  if (mode === 'build') { if (now - lastPlace > 40) tryPlace(now); }
  else if (mode === 'pick') swing(now);
  else if (drag !== null) {
    const tile = build.hoverTile(camera.position, dir);
    if (tile !== undefined) build.setTile(tile, drag);
  }
}

// ---- input ----
function lock() {
  canvas.requestPointerLock({ unadjustedMovement: true })?.catch((e) => {
    if (e.name === 'NotSupportedError') canvas.requestPointerLock()?.catch?.(() => {});
  });
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!locked) { down.clear(); holding = false; drag = null; }
  $('pause').hidden = locked || !playing;
});
addEventListener('keydown', (e) => {
  if (binding) {
    e.preventDefault();
    if (e.code !== 'Escape') {
      if (/^(F\d+|Control|Alt|Meta|Tab)/.test(e.code)) warning = `${keyLabel(e.code)} is reserved by the browser.`;
      else { S.keys[binding] = e.code; warning = ''; save(); }
    }
    binding = null;
    renderSettings();
    return;
  }
  if (!playing || !locked) return;
  e.preventDefault();
  down.add(e.code);
  if (e.repeat) return;
  for (const name in actions) if (S.keys[name] === e.code) actions[name]();
});
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('mousedown', (e) => {
  if (!playing || e.target !== canvas) return;
  if (!locked) { lock(); return; }
  if (e.button === 0) { holding = true; press(); }
  else if (e.button === 2) {
    if (mode === 'edit') actions.resetEdit();
    else if (mode === 'build') rotation = (rotation + 1) % 4; // rotates stairs
  }
});
addEventListener('mouseup', (e) => { if (e.button === 0) { holding = false; drag = null; } });
addEventListener('mousemove', (e) => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022 * S.sens;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0022 * S.sens, -1.5, 1.5);
});
addEventListener('contextmenu', (e) => e.preventDefault());

// ---- menus ----
function renderSkins() {
  const row = (names, current, kind) => `<div class="row">${names.map((n, i) => `<button data-kind="${kind}" data-i="${i}" class="${i === current ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  $('skins').innerHTML = `<h3>Character</h3>${row(SKIN_NAMES, S.skin, 'skin')}<h3>Pickaxe</h3>${row(PICK_NAMES, S.pick, 'pick')}<p class="note">Equipped: ${SKIN_NAMES[S.skin]} with ${PICK_NAMES[S.pick]}</p>`;
}
$('skins').onclick = (e) => {
  const { kind, i } = e.target.dataset;
  if (!kind) return;
  initAudio();
  S[kind] = Number(i);
  save();
  refreshCosmetics();
  renderSkins();
  if (kind === 'pick') equipSound(S.pick);
};

function renderSettings() {
  const option = (v, current, disabled) => `<option value="${v}" ${v === current ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${v}</option>`;
  const check = (id, label, on) => `<label>${label}<input type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`;
  const codes = Object.values(S.keys);
  const binds = Object.entries(ACTIONS).map(([action, [name]]) => {
    const dup = codes.indexOf(S.keys[action]) !== codes.lastIndexOf(S.keys[action]);
    return `<label>${name}<button data-action="${action}" class="${dup ? 'dup' : ''}">${binding === action ? 'Press a key' : keyLabel(S.keys[action])}</button></label>`;
  }).join('');
  const dupes = new Set(codes).size < codes.length;
  $('settings').innerHTML = `
    <label>Graphics quality<select id="quality">${['low', 'medium', 'ultra'].map((v) => option(v, S.quality)).join('')}</select></label>
    ${check('potato', 'Potato graphics (see-through builds)', S.potato)}
    ${check('bypass', 'V-Sync bypass (unlock 120 / 240)', S.bypass)}
    <label>FPS limit<select id="fpsCap">${[60, 120, 240].map((v) => option(v, S.bypass ? S.fps : 60, v > 60 && !S.bypass)).join('')}</select></label>
    ${check('showFps', 'Show FPS counter', S.showFps)}
    <label>Mouse sensitivity<input id="sens" type="range" min="0.2" max="3" step="0.1" value="${S.sens}"></label>
    <p class="note">A web page cannot switch V-Sync off, so 120 and 240 need a display that refreshes that fast.</p>
    <h3>Keybinds</h3>
    <div class="keys">${binds}</div>
    <p class="note">${warning || (dupes ? 'Duplicate keys (red) will trigger both actions.' : 'Click a key, then press the new one. Esc cancels.')}</p>
    <button id="defaults">Reset keybinds to default</button>`;
}
$('settings').onchange = (e) => {
  const { id, value, checked } = e.target;
  if (id === 'quality') S.quality = value;
  if (id === 'potato') S.potato = checked;
  if (id === 'bypass') { S.bypass = checked; S.fps = checked ? 120 : 60; }
  if (id === 'fpsCap') S.fps = Number(value);
  if (id === 'showFps') S.showFps = checked;
  if (id === 'sens') S.sens = Number(value);
  save();
  applyGraphics();
  renderSettings();
};
$('settings').onclick = (e) => {
  const { action } = e.target.dataset;
  if (e.target.id === 'defaults') { S.keys = defaultKeys(); warning = ''; save(); }
  else if (action) binding = action;
  else return;
  renderSettings();
};

function tab(name) {
  binding = null;
  $('skins').hidden = name !== 'skins';
  $('settings').hidden = name !== 'settings';
  if (name === 'skins') renderSkins();
  if (name === 'settings') renderSettings();
}
$('tabSkins').onclick = () => tab('skins');
$('tabSettings').onclick = () => tab('settings');
$('play').onclick = () => {
  initAudio();
  tab();
  playing = true;
  $('menu').hidden = true;
  $('hud').hidden = false;
  $('pause').hidden = false;
  hud();
  lock();
  if (mode === 'pick') { equipT = 0; equipSound(S.pick); }
};
$('resume').onclick = lock;
$('quit').onclick = () => {
  finishEdit(false);
  playing = false;
  $('pause').hidden = true;
  $('hud').hidden = true;
  $('menu').hidden = false;
};
for (const [id, name] of [['btnReset', 'resetBuilds'], ['btnEnv', 'environment'], ['btnSky', 'sky']]) {
  $(id).onclick = (e) => { e.currentTarget.blur(); actions[name](); };
}

// ---- rendering ----
function resize() {
  camera.aspect = handCamera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  handCamera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
function applyGraphics() {
  const name = S.potato ? 'potato' : S.quality;
  renderer.setPixelRatio({ potato: 0.7, low: 0.8, medium: 1, ultra: Math.min(devicePixelRatio, 2) }[name]);
  camera.far = world.quality(name);
  build.potato(S.potato);
  resize();
}
addEventListener('resize', resize);

let next = 0, last = performance.now(), frames = 0, since = last;
function frame(now) {
  requestAnimationFrame(frame);
  if (now + 1 < next) return; // FPS cap
  next = Math.max(next + 1000 / (S.bypass ? S.fps : 60), now);
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;

  if (playing && locked) {
    const input = {};
    for (const a of ['forward', 'back', 'left', 'right', 'jump', 'sprint']) input[a] = down.has(S.keys[a]) ? 1 : 0;
    for (let t = dt; t > 1e-5; t -= 1 / 120) player.step(Math.min(t, 1 / 120), input, world, build);
    if (player.pos.y < -5.5) player.respawn(); // hit the ocean
    if (holding) hold(now);
  }
  if (playing) aim();
  else { camera.position.set(26, 13, 36); camera.lookAt(-6, 4, -4); }
  build.preview(playing && mode === 'build' ? build.target(piece, player.pos, player.yaw, player.pitch, rotation) : null);
  world.update(dt, camera, now / 1000, playing ? player.pos : origin);

  swingT = Math.min(1, swingT + dt * 4.5);
  equipT = Math.min(1, equipT + dt * 9);
  hands.visible = playing && mode === 'pick';
  hands.position.set(0.52, -0.57 - (1 - equipT) * 0.5, -0.95);
  rig.rotation.set(-0.3 - Math.sin(swingT * Math.PI) * 1.1, -0.3, 0.25);
  showcase.visible = !playing && !$('skins').hidden;
  showcase.children[0].rotation.y += dt;

  renderer.clear();
  renderer.render(scene, camera);
  renderer.clearDepth();
  renderer.render(handScene, handCamera);

  frames++;
  if (now - since >= 500) { // counts frames actually rendered
    $('fps').textContent = S.showFps ? `${Math.round((frames * 1000) / (now - since))} FPS` : '';
    frames = 0;
    since = now;
  }
}

applyGraphics();
refreshCosmetics();
requestAnimationFrame(frame);
