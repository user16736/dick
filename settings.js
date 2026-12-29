export const ACTIONS = {
  forward: ['Forward', 'KeyW'], back: ['Backward', 'KeyS'], left: ['Left', 'KeyA'], right: ['Right', 'KeyD'],
  jump: ['Jump', 'Space'], sprint: ['Sprint', 'ShiftLeft'],
  wall: ['Wall', 'KeyQ'], floor: ['Floor', 'KeyZ'], stair: ['Stair', 'KeyX'], cone: ['Cone', 'KeyC'],
  build: ['Build mode', 'KeyB'], material: ['Switch material', 'KeyR'],
  edit: ['Edit', 'KeyF'], confirm: ['Confirm edit', 'KeyG'], resetEdit: ['Reset edit', 'KeyT'],
  pickaxe: ['Pull out pickaxe', 'Digit1'], swap: ['Switch pickaxe', 'Digit2'],
  resetBuilds: ['Reset builds', 'KeyP'], environment: ['Change environment', 'KeyO'], sky: ['Change sky', 'KeyL'],
};

export const defaultKeys = () => Object.fromEntries(Object.entries(ACTIONS).map(([action, [, code]]) => [action, code]));

let saved = {};
try { saved = JSON.parse(localStorage.getItem('rampart-rush')) || {}; } catch { /* storage unavailable */ }

export const S = {
  quality: 'medium', potato: false, bypass: false, fps: 60, showFps: true, sens: 1, skin: 0, pick: 0,
  ...saved,
  keys: { ...defaultKeys(), ...saved.keys },
};

export const save = () => { try { localStorage.setItem('rampart-rush', JSON.stringify(S)); } catch { /* ignore */ } };
export const keyLabel = (code) => code.replace(/^(Key|Digit)/, '').replace('Shift', 'Shift ').toUpperCase();
