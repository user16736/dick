import * as THREE from '../vendor/three.module.js';

export function createPlayer() {
  const p = { pos: new THREE.Vector3(), vy: 0, yaw: 0, pitch: 0, grounded: true };

  p.respawn = () => { // top of one flight of the 1v1 stairs
    p.pos.set(0, 10.7, 17.8);
    p.vy = 0;
    p.yaw = 0;
    p.pitch = -0.25;
  };

  // one simulation step of at most 1/120 s; input holds 0/1 flags
  p.step = (dt, input, world, build) => {
    const f = input.forward - input.back, s = input.right - input.left;
    const move = ((input.sprint ? 9 : 6) * dt) / (Math.hypot(f, s) || 1);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), prev = p.pos.y;
    p.pos.x += (cos * s - sin * f) * move;
    p.pos.z += (-sin * s - cos * f) * move;
    world.collide(p.pos, 0.4);
    build.collide(p.pos, 0.4);

    if (input.jump && p.grounded) { p.vy = 9.2; p.grounded = false; }
    p.pos.y += p.vy * dt - 12 * dt * dt; // exact for constant gravity
    p.vy -= 24 * dt;

    const { x, z } = p.pos;
    const floor = Math.max(world.ground(x, z, prev + 0.55), build.ground(x, z, prev + 0.55));
    if (p.vy <= 0 && (p.pos.y <= floor || (p.grounded && p.pos.y - floor < 0.4))) {
      p.pos.y = floor;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
      if (p.vy > 0) {
        const roof = build.ceiling(x, z, prev + 1.8);
        if (p.pos.y + 1.8 > roof) { p.pos.y = roof - 1.8; p.vy = 0; }
      }
    }
  };
  return p;
}
