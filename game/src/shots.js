// Tumbleworks — shots.js
// The four screenshot scenes behind ?shot=motion|collapse|toolbar|build.
// Each one loads a level, builds with the same placePart the player uses
// (free of charge, so scrap never blocks a scene), steps the physics a fixed
// number of times from a fixed seed, and hands back the screen to paint — so
// the frame is what a real game really looks like, and the same seed always
// gives the same frame.
//
//   motion    Free Yard, parts mid-flight: a weight drops on a seesaw, a
//             balloon lifts a beam, a rocket climbs.
//   collapse  Tower Topple, crates mid-air after a weight and a rocket hit.
//   toolbar   Gap Bridge in build mode, a half-built bridge and the ghost.
//   build     Star Lift, the capsule rising on balloons and a rocket.

import { GROUND_Y, STEP } from './config.js';
import { loadLevel } from './levels.js';
import { placePart, stepWorld } from './world.js';
import { SCREEN_PLAY } from './render.js';

function runSteps(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) stepWorld(world, STEP);
}

/**
 * Stage the named scene in `world` and fill in the UI state the renderer
 * needs (selected part, run/pause, ghost). Returns the screen to draw.
 */
export function stageShot(name, world, ui) {
  if (name === 'collapse') return stageCollapse(world, ui);
  if (name === 'toolbar') return stageToolbar(world, ui);
  if (name === 'build') return stageBuild(world, ui);
  return stageMotion(world, ui);
}

function stageMotion(world, ui) {
  loadLevel(world, 'yard');
  ui.levelId = 'yard';
  ui.levelName = 'Free Yard';
  ui.goalText = 'Build anything — scrap is unlimited.';
  ui.running = true;
  ui.selectedPart = 'beam';
  // A seesaw balanced on the crate stack, with a weight about to land on it.
  placePart(world, 'beam', 940, 522, -0.18, true);
  placePart(world, 'weight', 880, 180, 0, true);
  // A second weight mid-fall, and a balloon lifting a beam it is welded to.
  placePart(world, 'weight', 700, 150, 0, true);
  placePart(world, 'balloon', 320, 330, 0, true);
  placePart(world, 'beam', 320, 360, 0.1, true);
  // A rocket climbing at a tilt, flame lit, and a wheel and a glass pane.
  placePart(world, 'rocket', 950, 430, -0.5, true);
  placePart(world, 'wheel', 180, GROUND_Y - 28, 0, true);
  placePart(world, 'glass', 820, GROUND_Y - 40, 0.15, true);
  // Short run: everything is still in the air at the capture.
  runSteps(world, 0.8);
  return SCREEN_PLAY;
}

function stageCollapse(world, ui) {
  loadLevel(world, 'topple');
  ui.levelId = 'topple';
  ui.levelName = 'Tower Topple';
  ui.goalText = 'Knock every crate off the platform.';
  ui.running = true;
  ui.selectedPart = 'weight';
  // A weight dropped straight onto the pyramid's top, a rocket rammed at the
  // tower from the left, and a second weight bouncing off a beam ramp.
  placePart(world, 'weight', 930, 140, 0, true);
  placePart(world, 'rocket', 700, 540, 1.15, true);
  placePart(world, 'girder', 800, 470, 0.5, true);
  placePart(world, 'beam', 700, GROUND_Y - 30, 0.35, true);
  placePart(world, 'weight', 620, 200, 0, true);
  // Short run: the hit has landed and the crates are mid-scatter.
  runSteps(world, 1.4);
  return SCREEN_PLAY;
}

function stageToolbar(world, ui) {
  loadLevel(world, 'bridge');
  ui.levelId = 'bridge';
  ui.levelName = 'Gap Bridge';
  ui.goalText = 'Bridge the gap so the cart rolls to the flag.';
  ui.running = false;
  ui.selectedPart = 'beam';
  ui.ghostAngle = 0;
  // A half-built bridge: one beam from the left cliff, one girder reaching
  // toward the far side, and the ghost of the next beam over the gap. The
  // deck is flush with the cliffs (beams rest at GROUND_Y + 7), so the ghost
  // sits at deck height too. (Bridge beams bolt down on placement, so the
  // tilted girder stays put for the frame.)
  placePart(world, 'beam', 520, GROUND_Y + 7, 0, true);
  placePart(world, 'girder', 630, GROUND_Y + 7, 0.12, true);
  ui.ghost = { x: 690, y: GROUND_Y + 7 };
  ui.ghostValid = true;
  return SCREEN_PLAY;
}

function stageBuild(world, ui) {
  loadLevel(world, 'star');
  ui.levelId = 'star';
  ui.levelName = 'Star Lift';
  ui.goalText = 'Lift the gold capsule up to the star.';
  ui.running = true;
  ui.selectedPart = 'balloon';
  // Two balloons welded to the capsule's shoulders lift it first; once it is
  // airborne, a rocket straps on underneath (a rocket cannot fit under the
  // capsule while it sits on the ground, and a side mount torques the rig).
  // The lift acts on the whole welded rig, so at the capture the capsule is
  // just below the star, flame still lit, balloons still overhead. The win
  // banner is cleared for the frame: the shot is the climb, the win lands a
  // moment later.
  placePart(world, 'balloon', 610, 556, 0, true);
  placePart(world, 'balloon', 672, 556, 0, true);
  runSteps(world, 0.6);
  const cy = world.capsule ? world.capsule.y : GROUND_Y - 28;
  placePart(world, 'rocket', 640, cy + 53, 0, true);
  runSteps(world, 0.75);
  world.won = false;
  return SCREEN_PLAY;
}
