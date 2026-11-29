// Tumbleworks — levels.js
// The four levels: what terrain they start with, what is already built, what
// the player has to do, and how much scrap they get. Each builder receives a
// fresh world and fills it; the world itself stays level-agnostic.
//
// Coordinates are in the 1280 x 720 view. The ground's top edge sits at y=620
// and the toolbar occupies the top 64 pixels, so the playable band is y 64..620.

import { COLORS, GROUND_Y, LEVEL_BY_ID, VIEW } from './config.js';
import { createBody, createWeld } from './physics.js';
import { addBody, addStatic, addStaticCircle } from './world.js';
import { makePart } from './parts.js';

/** Shared setup: flat ground across the whole floor, plus the sky's hills. */
function baseGround(world) {
  addStatic(world, VIEW.width / 2, GROUND_Y + 50, VIEW.width, 100, {
    kind: 'ground', color: COLORS.ground, dark: COLORS.groundDark, label: 'ground',
  });
}

/** A crate: a plain box the player can knock around. */
function crate(world, x, y, size = 44) {
  const body = createBody({
    kind: 'crate', shape: 'box', x, y, w: size, h: size,
    // Light (0.4) and slick (0.3): a heavy iron weight smashing into one
    // launches it clean off the platform instead of just nudging it a few
    // pixels, and a knocked crate keeps sliding until it falls off.
    density: 0.4, restitution: 0.15, friction: 0.3,
    color: COLORS.crate, dark: COLORS.crateDark, label: 'crate',
  });
  addBody(world, body);
  return body;
}

/** Re-weigh a body (a cart part is lighter than the same part off the shelf):
 * mass, inverse mass, inertia and inverse inertia, from its shape. */
function setMass(body, mass) {
  body.mass = Math.max(0.05, mass);
  body.invMass = body.static ? 0 : 1 / body.mass;
  body.inertia = body.shape === 'circle'
    ? 0.5 * body.mass * body.r * body.r
    : (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  body.invInertia = body.static ? 0 : 1 / body.inertia;
}

/**
 * The bridge vehicle: a sliding sled (a flat box), not a rolling ball.
 * A rolling ball fights this engine: it sinks into a plank until its
 * centre is inside it (the SAT centre-inside trap), spins in the rut it
 * digs, and any contact firm enough to hold it up catapults it. A flat
 * box rests on the deck — box-on-box contact stays flat, cannot dig a
 * rut, and cannot spin in place — and the motor simply shoves it
 * forward, so it slides across the bridge like a puck on ice.
 */
function buildCart(world, x, y) {
  const sled = makePart('beam', x, y, 0);
  sled.label = 'cart';
  sled.color = '#e8a13c';
  sled.dark = '#b57a24';
  sled.motor = true;
  // A short flat sled: 80 long, 20 tall. Its bottom sits on the deck.
  sled.w = 80;
  sled.h = 20;
  sled.friction = 0.2; // slick runners, so it slides instead of grinding
  setMass(sled, 2.0);
  addBody(world, sled);
  return sled;
}

export const LEVEL_BUILDERS = {
  /** Free Yard: open ground, unlimited scrap, a few toys already out to play with. */
  yard(world) {
    baseGround(world);
    world.star = { x: VIEW.width - 150, y: 130, r: 26 };
    // A starter stack to knock over, and a wheel to roll.
    crate(world, 940, GROUND_Y - 22, 46);
    crate(world, 940, GROUND_Y - 68, 46);
    crate(world, 986, GROUND_Y - 22, 46);
    const wheel = makePart('wheel', 220, GROUND_Y - 28, 0);
    addBody(world, wheel);
    const balloon = makePart('balloon', 420, 300, 0);
    addBody(world, balloon);
  },

  /** Gap Bridge: a cliff gap, a cart on the left, a flag on the right. */
  bridge(world) {
    // The deck is flush with the ground: the beams rest in shallow notches
    // cut into the cliff edges, and on two rock pillars, all with their tops
    // at 634 — so a beam's top sits at 620, exactly the cliff-top height,
    // and the cart rolls straight across with no step to climb. Each notch
    // is exactly as wide as a beam's end (20 px), so the beam covers it and
    // a wheel never drops into the pit beside it.
    addStatic(world, 230, GROUND_Y + 50, 460, 100, { kind: 'ground', label: 'left-cliff' });
    addStatic(world, 470, GROUND_Y + 64, 20, 100, { kind: 'ground', label: 'left-notch' });
    addStatic(world, 990, GROUND_Y + 50, 580, 100, { kind: 'ground', label: 'right-cliff' });
    addStatic(world, 700, GROUND_Y + 64, 20, 100, { kind: 'ground', label: 'right-notch' });
    // No ledge under the gap: bridge planks bolt down and hold themselves,
    // and a shelf just under the deck would catch a rover ball that sinks
    // a little into a plank and wedge it between plank and shelf.
    // A couple of boulders for looks on the far cliff.
    addStaticCircle(world, 1180, GROUND_Y - 18, 26, { kind: 'boulder', label: 'boulder' });
    addStaticCircle(world, 1120, GROUND_Y - 12, 16, { kind: 'boulder', label: 'boulder' });
    world.flag = { x: 1150, y: GROUND_Y, pole: 150 };
    // Wheels rest on the ground: sled y is its centre height (h=20).
    world.cart = buildCart(world, 210, GROUND_Y - 10);
  },

  /** Star Lift: a gold capsule on the ground, a star high above it. */
  star(world) {
    baseGround(world);
    world.star = { x: VIEW.width / 2, y: 128, r: 30 };
    const capsule = createBody({
      kind: 'capsule', shape: 'circle', x: VIEW.width / 2, y: GROUND_Y - 28, r: 26,
      density: 1.4, restitution: 0.2, friction: 0.5,
      color: COLORS.gold, dark: '#b58a1a', label: 'capsule',
    });
    addBody(world, capsule);
    world.capsule = capsule;
    // A small hill to climb over on the way up is not needed; the sky is the puzzle.
    crate(world, 300, GROUND_Y - 22, 44);
    crate(world, 980, GROUND_Y - 22, 44);
  },

  /** Tower Topple: crates stacked on a platform; knock them all off. */
  topple(world) {
    baseGround(world);
    // A narrow platform (300 wide): the pyramid's base already spans
    // 858..1002, so the crates sit close to the edges and a solid hit
    // knocks them off instead of just shuffling them a few pixels. A
    // 420-wide platform let even a maximum 51-scrap bombardment leave two
    // crates parked mid-deck, which made the level effectively unwinnable.
    const platform = addStatic(world, 970, 560, 300, 24, {
      kind: 'platform', color: '#5b6a80', dark: '#42506a', label: 'platform',
    });
    addStatic(world, 840, 590, 20, 60, { kind: 'platform-leg', color: '#5b6a80', dark: '#42506a' });
    addStatic(world, 1100, 590, 20, 60, { kind: 'platform-leg', color: '#5b6a80', dark: '#42506a' });
    world.platform = platform;
    const top = 560 - 12;
    const crates = [];
    // A pyramid: three on the bottom, two above, one on top.
    for (const x of [880, 930, 980]) crates.push(crate(world, x, top - 22, 44));
    for (const x of [905, 955]) crates.push(crate(world, x, top - 66, 44));
    crates.push(crate(world, 930, top - 110, 44));
    // A gold crate on top, worth the same as the rest but prettier to drop.
    const gold = crates[crates.length - 1];
    gold.color = COLORS.gold;
    gold.dark = '#b58a1a';
    world.crates = crates;
  },
};

/** Load a level into a world: terrain, goal, scrap, and a clean slate. */
export function loadLevel(world, levelId) {
  const meta = LEVEL_BY_ID[levelId] ?? LEVEL_BY_ID.yard;
  world.bodies = [];
  world.statics = [];
  world.joints = [];
  world.particles = [];
  world.levelId = meta.id;
  world.scrap = meta.scrap;
  world.scrapSpent = 0;
  world.won = false;
  world.winTime = 0;
  world.confetti = 0;
  world.star = null;
  world.flag = null;
  world.cart = null;
  world.capsule = null;
  world.crates = [];
  world.platform = null;
  world.goalText = meta.goal;
  world.time = 0;
  LEVEL_BUILDERS[meta.id](world);
}
