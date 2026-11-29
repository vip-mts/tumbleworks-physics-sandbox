// Tumbleworks — world.js
// The world: every body, every weld joint, every particle, the terrain, the
// goals and the scrap purse. One fixed step advances the physics, fires the
// impact sounds, breaks glass and joints, and checks the level's win condition.
//
// The world never reads the DOM and never touches Math.random — it owns a seeded
// RNG, so a scripted build stepped N times always lands on the same frame.

import { GRAVITY, PART_BY_ID, STEP, VIEW, WELD_SNAP } from './config.js';
import { createBody, createWeld, collide, resolveContact, solveWeld, wrapAngle } from './physics.js';
import { makePart, touchPoint } from './parts.js';
import { createRandom, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_IMPACT = 1;
export const EVENT_BREAK = 2;
export const EVENT_POP = 4;
export const EVENT_SHATTER = 8;
export const EVENT_WIN = 16;
export const EVENT_ROCKET = 32;

/** Balloon lift: an upward force, so a balloon can carry a capsule or a beam. */
const BALLOON_LIFT = 3600;
/** Nothing climbs faster than this (px/s): a lifting rig approaches the star
 * gently enough to be steered, and a rocket stays in frame while it burns. */
const MAX_RISE = 340;
/** Rocket thrust acceleration along the rocket's nose, in px/s^2. */
const ROCKET_THRUST = 1200;
/** A motor wheel's target rolling speed, rad/s (a 28 px wheel at this speed
 * rolls fast enough to cross, but not so fast it launches off the deck). */
const MOTOR_SPEED = 4.0; // rad/s the motor wheels spin at
/** Normal impulse above which a hit counts as a loud impact. */
const HARD_HIT = 260;

export function createWorld(seed) {
  const random = createRandom(seed);
  const world = {
    random,
    seed,
    time: 0,
    bodies: [],
    joints: [],
    particles: [],
    statics: [],
    level: null,
    levelId: '',
    scrap: Infinity,
    scrapSpent: 0,
    running: false,
    won: false,
    winTime: 0,
    events: EVENT_NONE,
    lastImpact: 0,
    star: null,
    flag: null,
    cart: null,
    capsule: null,
    crates: [],
    platform: null,
    goalText: '',
    confetti: 0,
    shake: 0,
  };
  return world;
}

/** Drop every dynamic body, joint and particle; keep the level's terrain. */
export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => b.static);
  world.joints = [];
  world.particles = [];
  world.won = false;
  world.winTime = 0;
  world.confetti = 0;
  world.scrapSpent = 0;
  world.capsule = null;
  world.cart = null;
  world.crates = [];
}

/** Add a static box (terrain, wall, platform) to the world. */
export function addStatic(world, x, y, w, h, opts = {}) {
  const body = createBody({
    kind: opts.kind ?? 'ground',
    shape: 'box',
    x, y, w, h,
    angle: opts.angle ?? 0,
    static: true,
    restitution: opts.restitution ?? 0.1,
    friction: opts.friction ?? 0.8,
    color: opts.color ?? '#8a5a33',
    dark: opts.dark ?? '#6e4525',
    label: opts.label ?? '',
  });
  world.bodies.push(body);
  world.statics.push(body);
  return body;
}

/** Add a static circle (a boulder, a bumper) to the world. */
export function addStaticCircle(world, x, y, r, opts = {}) {
  const body = createBody({
    kind: opts.kind ?? 'ground',
    shape: 'circle',
    x, y, r,
    static: true,
    restitution: opts.restitution ?? 0.3,
    friction: opts.friction ?? 0.6,
    color: opts.color ?? '#6e4525',
    dark: opts.dark ?? '#5a3a20',
    label: opts.label ?? '',
  });
  world.bodies.push(body);
  world.statics.push(body);
  return body;
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
}

/**
 * Place a part for the player: charge scrap, create the body, and auto-weld it
 * to any dynamic body it touches, so beams chained end to end hold together.
 * Returns the body, or null when the purse is empty.
 */
export function placePart(world, partId, x, y, angle, free = false) {
  const partDef = PART_BY_ID[partId];
  if (!partDef) return null;
  const cost = partDef.cost;
  if (!free && world.scrap !== Infinity && world.scrap < cost) return null;
  const body = makePart(partId, x, y, angle);
  if (!body) return null;
  world.bodies.push(body);
  if (!free) {
    if (world.scrap !== Infinity) world.scrap -= cost;
    world.scrapSpent += cost;
  }
  // In the bridge level, structural planks bolt down the moment they are
  // placed: they become solid terrain, so the deck is a rigid road instead
  // of a springy chain that sags, slides, and launches the rover. They
  // stay deletable (bolted, not terrain), so a misplaced plank can be
  // lifted and tried again. Other parts stay dynamic, and other levels
  // are unaffected.
  const isStructural = partId === 'beam' || partId === 'girder' || partId === 'longbeam';
  if (world.levelId === 'bridge' && isStructural) {
    body.static = true;
    body.invMass = 0;
    body.invInertia = 0;
    body.vx = 0;
    body.vy = 0;
    body.av = 0;
    body.bolted = true;
    return body;
  }
  // Weld to every dynamic neighbour it touches or nearly touches. A wheel
  // welds as an axle (freeSpin) so it can roll under what it is bolted to.
  for (const other of [...world.bodies]) {
    if (other === body || other.static) continue;
    const touch = touchPoint(body, other, WELD_SNAP);
    if (!touch) continue;
    const otherWeld = other.def ? other.def.weld : body.def.weld;
    const maxStress = Math.min(body.def.weld, otherWeld);
    const freeSpin = body.partId === 'wheel' || other.partId === 'wheel';
    // A wheel is pinned by its hub: the weld point is the wheel's centre,
    // and the anchor on the wheel is its centre, so the wheel spins in place
    // instead of orbiting the bolt.
    let wx = touch.x;
    let wy = touch.y;
    let pin = {};
    if (freeSpin) {
      if (body.partId === 'wheel') {
        wx = body.x;
        wy = body.y;
        pin = { pinA: true };
      } else {
        wx = other.x;
        wy = other.y;
        pin = { pinB: true };
      }
    }
    world.joints.push(createWeld(body, other, wx, wy, maxStress, { freeSpin, ...pin }));
  }
  return body;
}

/** The dynamic body under a point (topmost first), within `radius`. Bolted
 * bridge planks count too, so the player can lift a misplaced plank. */
export function bodyAt(world, x, y, radius = 46) {
  let best = null;
  let bestD = Infinity;
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if ((b.static && !b.bolted) || b.broken) continue;
    const d = Math.hypot(b.x - x, b.y - y) - (b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2);
    if (d < radius && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** Refund a placed part: remove it, its joints, and give the scrap back.
 * Bolted bridge planks are removable too (they are player-placed, not
 * terrain); only true terrain statics are protected. */
export function deleteBody(world, body) {
  if (!body || (body.static && !body.bolted)) return false;
  const def = body.def;
  if (def && world.scrap !== Infinity) world.scrap += def.cost;
  if (def) world.scrapSpent = Math.max(0, world.scrapSpent - def.cost);
  removeBody(world, body);
  return true;
}

function addParticles(world, x, y, count, opts) {
  for (let i = 0; i < count; i++) {
    const a = world.random() * Math.PI * 2;
    const speed = range(world.random, opts.speedMin ?? 40, opts.speedMax ?? 220);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * speed + (opts.vx ?? 0),
      vy: Math.sin(a) * speed + (opts.vy ?? 0),
      life: range(world.random, 0.4, opts.life ?? 1.1),
      maxLife: opts.life ?? 1.1,
      size: range(world.random, 2, opts.size ?? 5),
      color: opts.colors[Math.floor(world.random() * opts.colors.length) % opts.colors.length],
      gravity: opts.gravity ?? 500,
      kind: opts.kind ?? 'dot',
    });
  }
}

/** One fixed physics step. Returns an event bitmask for sounds and banners. */
export function stepWorld(world, dt) {
  world.time += dt;
  world.events = EVENT_NONE;
  const bodies = world.bodies;

  // Special forces: balloons pull up, rockets push along their nose, motor
  // wheels roll. All of it only while the simulation is running.
  //
  // Lift and thrust act on the whole welded cluster, not just the part that
  // carries them: a balloon welded to a capsule lifts the capsule with it,
  // instead of stretching the weld while the capsule lags behind.
  function clusterOf(body) {
    const members = [body];
    let mass = body.mass;
    for (const j of world.joints) {
      if (j.broken) continue;
      const other = j.a === body ? j.b : j.b === body ? j.a : null;
      if (other && !other.static && !other.broken && !members.includes(other)) {
        members.push(other);
        mass += other.mass;
      }
    }
    return { members, mass };
  }

  for (const b of bodies) {
    if (b.static || b.broken) continue;
    b.thrusting = false;
    if (b.special === 'balloon') {
      const { members, mass } = clusterOf(b);
      const liftAccel = BALLOON_LIFT / mass;
      for (const m of members) m.vy -= liftAccel * dt;
      // A gentle sway that averages to nothing over a second or two, so a
      // balloon rig wobbles without drifting off its target.
      b.vx += Math.sin(world.time * 3.0) * 1.5 * dt;
      b.vx *= 0.985;
    }
    if (b.special === 'rocket' && b.fuel > 0) {
      b.fuel -= dt;
      b.thrusting = true;
      world.events |= EVENT_ROCKET;
      const { members, mass } = clusterOf(b);
      const thrustAccel = (ROCKET_THRUST * b.mass) / mass;
      const nx = Math.sin(b.angle);
      const ny = -Math.cos(b.angle);
      for (const m of members) {
        m.vx += nx * thrustAccel * dt;
        m.vy += ny * thrustAccel * dt;
      }
      const tx = b.x - nx * (b.h / 2);
      const ty = b.y - ny * (b.h / 2);
      addParticles(world, tx, ty, 2, {
        speedMin: 20, speedMax: 90, life: 0.5, size: 4,
        colors: ['#ffd94d', '#ff9a3c', '#ff6b4a'],
        vx: -nx * 120, vy: -ny * 120 + 60, gravity: -60, kind: 'flame',
      });
    }
    if (b.motor) {
      // Drive the wheel toward its rolling speed. The rover ball is one
      // rigid body, so a firm torque cannot pitch a chassis or lift a
      // wheel: it just rolls. A box sled has no rolling to drive, so the
      // motor shoves it forward instead: it slides across the deck.
      if (b.shape === 'circle') {
        b.av += (MOTOR_SPEED - b.av) * Math.min(1, dt * 6);
      } else {
        b.vx += (120 - b.vx) * Math.min(1, dt * 6);
      }
    }
  }

  // Integrate.
  for (const b of bodies) {
    if (b.static || b.broken) continue;
    b.vy += GRAVITY * dt;
    if (b.vy < -MAX_RISE) b.vy = -MAX_RISE;
    // Firm air damping: without it a rolling ball and the deck resonate —
    // the solver feeds a little energy every step and the ball bounces,
    // sinks, and gets launched. The motor keeps driving, so the ball
    // still rolls. Light enough (0.98) that a crate knocked by a weight
    // keeps sliding until it falls off the platform instead of stopping
    // dead a few pixels from the edge.
    b.vx *= 0.98;
    b.vy *= 0.98;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle = wrapAngle(b.angle + b.av * dt);
    b.av *= 0.9;
  }

  // Weld joints first, then collisions: the joints pull bodies together and
  // the contacts get the last word, so a wheel resting on a plank stays on
  // the plank instead of the axle weld dragging it down through the plank
  // (the weld runs after the contacts, it would win every step). Bodies
  // joined by a weld do not collide with each other: the weld holds them,
  // and a contact between them would only fight it (two beams overlapped
  // end to end would shove each other apart while the weld pulls them back).
  const weldedPairs = new Set();
  for (const j of world.joints) {
    if (j.broken) continue;
    const lo = Math.min(j.a.id, j.b.id);
    const hi = Math.max(j.a.id, j.b.id);
    weldedPairs.add(`${lo}-${hi}`);
  }
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (weldedPairs.has(`${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`)) continue;
      const c = collide(a, b);
      if (c) contacts.push(c);
    }
  }
  // Weld joints: project, and snap the ones carrying too much load.
  for (let pass = 0; pass < 3; pass++) {
    for (const j of world.joints) {
      if (j.broken) continue;
      const stress = solveWeld(j, dt);
      if (stress > j.maxStress) {
        j.broken = true;
        world.events |= EVENT_BREAK;
        const pa = { x: (j.a.x + j.b.x) / 2, y: (j.a.y + j.b.y) / 2 };
        addParticles(world, pa.x, pa.y, 8, {
          speedMin: 30, speedMax: 160, life: 0.7, size: 3,
          colors: ['#c98f4e', '#8a8f9c', '#ffffff'], kind: 'dot',
        });
      }
    }
  }
  // Collisions, solved in a few passes so stacks settle.
  for (let pass = 0; pass < 3; pass++) {
    for (const c of contacts) {
      const impulse = resolveContact(c, dt, pass === 0);
      if (pass === 0 && impulse > HARD_HIT) {
        world.lastImpact = impulse;
        world.events |= EVENT_IMPACT;
        world.shake = Math.min(7, impulse / 90);
        const { a, b } = c;
        for (const hit of [a, b]) {
          if (hit.special === 'glass' && impulse > 240) {
            hit.hp -= 1;
            if (hit.hp <= 0 && !hit.broken) {
              hit.broken = true;
              world.events |= EVENT_SHATTER;
              addParticles(world, hit.x, hit.y, 14, {
                speedMin: 60, speedMax: 320, life: 0.9, size: 4,
                colors: ['#bfe6f5', '#7fb8d4', '#e8f6fc'], kind: 'shard',
              });
            }
          }
          if (hit.special === 'balloon' && impulse > 320) {
            hit.broken = true;
            world.events |= EVENT_POP;
            addParticles(world, hit.x, hit.y, 10, {
              speedMin: 40, speedMax: 200, life: 0.6, size: 4,
              colors: ['#e4576b', '#ffffff', '#f2c230'], kind: 'shard',
            });
          }
        }
      }
    }
  }

  // Sweep the broken out of the world.
  if (bodies.some((b) => b.broken)) {
    world.bodies = bodies.filter((b) => !b.broken);
    world.joints = world.joints.filter((j) => !j.a.broken && !j.b.broken && !j.broken);
  } else {
    world.joints = world.joints.filter((j) => !j.broken);
  }

  // Particles drift and fade.
  for (const p of world.particles) {
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 18);

  // Win checks, per level.
  if (!world.won) checkWin(world);
  if (world.won && world.confetti < 90) {
    world.confetti += 1;
    addParticles(world, range(world.random, 100, VIEW.width - 100), 90, 2, {
      speedMin: 10, speedMax: 60, life: 2.2, size: 5,
      colors: ['#f2c230', '#e4576b', '#4d8fe8', '#7ed491', '#ffffff'],
      vy: 60, gravity: 160, kind: 'confetti',
    });
  }
  return world.events;
}

function checkWin(world) {
  if (world.levelId === 'bridge' && world.cart) {
    const ball = world.cart;
    if (ball.x > 1000 && ball.y < 640 && Math.abs(ball.vx) < 400) {
      win(world, 'The rover made it across!');
    }
  }
  if (world.levelId === 'star' && world.capsule && world.star) {
    const d = Math.hypot(world.capsule.x - world.star.x, world.capsule.y - world.star.y);
    if (d < 78) win(world, 'The capsule reached the star!');
  }
  if (world.levelId === 'topple' && world.crates.length > 0 && world.platform) {
    const p = world.platform;
    const left = p.x - p.w / 2;
    const right = p.x + p.w / 2;
    const top = p.y - p.h / 2;
    const allOff = world.crates.every((c) => {
      if (c.broken) return true;
      const onPlatform = c.x > left - 4 && c.x < right + 4 && c.y < top + 130 && c.y > top - 90;
      return !onPlatform;
    });
    if (allOff) win(world, 'Every crate is off the platform!');
  }
}

function win(world, message) {
  world.won = true;
  world.winTime = world.time;
  world.events |= EVENT_WIN;
  world.goalText = message;
}
