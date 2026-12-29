// Original synthesised sounds. To use your own licensed pull-out sounds, put the files
// in /sounds and list their names in sounds/manifest.json (same order as the pickaxes).
let ac;
const files = [];

export function initAudio() {
  if (ac) { ac.resume(); return; }
  ac = new AudioContext();
  fetch('sounds/manifest.json')
    .then((r) => r.json())
    .then((list) => list.forEach((name, i) => {
      if (!name) return;
      fetch(`sounds/${name}`)
        .then((r) => r.arrayBuffer())
        .then((b) => ac.decodeAudioData(b))
        .then((audio) => { files[i] = audio; })
        .catch(() => {});
    }))
    .catch(() => {});
}

function tone(freq, delay, length, type = 'sine', volume = 0.15, to = freq) {
  const t = ac.currentTime + delay, osc = ac.createOscillator(), gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + length);
}

function noise(length, freq, volume, type = 'lowpass') {
  const n = Math.floor(ac.sampleRate * length), buffer = ac.createBuffer(1, n, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  source.buffer = buffer;
  filter.type = type;
  filter.frequency.value = freq;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start();
}

// Called only when a pickaxe is pulled out.
export function equipSound(index) {
  if (!ac) return;
  if (files[index]) {
    const source = ac.createBufferSource();
    source.buffer = files[index];
    source.connect(ac.destination);
    source.start();
    return;
  }
  if (index === 0) { noise(0.12, 3000, 0.25, 'highpass'); tone(1240, 0.02, 0.3, 'triangle', 0.18); tone(1870, 0.02, 0.22, 'square', 0.04); }
  if (index === 1) [2093, 2637, 3520, 2794].forEach((f, n) => tone(f, n * 0.035, 0.35, 'sine', 0.1));
  if (index === 2) {
    tone(120, 0, 0.25, 'sawtooth', 0.12, 900);
    [523, 784, 1047, 1568].forEach((f, n) => tone(f, 0.08 + n * 0.05, 0.3, 'triangle', 0.12));
  }
}

export function sfx(kind) {
  if (!ac) return;
  if (kind === 'place') { noise(0.07, 900, 0.35); tone(170, 0, 0.08, 'triangle', 0.2, 90); }
  if (kind === 'hit') { noise(0.1, 1600, 0.4); tone(110, 0, 0.1, 'square', 0.08, 60); }
  if (kind === 'break') { noise(0.35, 2200, 0.5); tone(90, 0, 0.25, 'sawtooth', 0.12, 40); }
}
