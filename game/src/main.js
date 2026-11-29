// Tumbleworks — main.js
// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps while it is running, and the renderer paints what is there.
// The game moves between a title screen and play; play itself flips between
// build mode (physics paused, place parts) and run mode (physics on, drag parts).
//
// ?seed=N fixes the world's random stream. ?shot=motion|collapse|toolbar|build
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { GROUND_Y, LEVEL_BY_ID, LEVELS, PART_BY_ID, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createWorld, deleteBody, placePart, stepWorld, bodyAt, EVENT_BREAK, EVENT_IMPACT, EVENT_POP, EVENT_ROCKET, EVENT_SHATTER, EVENT_WIN } from './world.js';
import { loadLevel } from './levels.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_DELETE_HOVER, ACTION_NEXT_LEVEL, ACTION_ROTATE, ACTION_RUN, createInput } from './input.js';
import { createRenderer, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { ensureAudio, sfxBreak, sfxClick, sfxCreak, sfxPlace, sfxPop, sfxRocket, sfxShatter, sfxThud, sfxWin } from './audio.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** How stiff the mouse spring is when dragging a body in run mode. */
const DRAG_STIFFNESS = 90;
const DRAG_DAMPING = 10;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261129;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

// UI state the renderer reads every frame.
const ui = {
  levelId: 'yard',
  levelName: 'Free Yard',
  goalText: LEVEL_BY_ID.yard.goal,
  selectedPart: 'beam',
  running: false,
  scrap: Infinity,
  ghost: null,
  ghostAngle: 0,
  ghostValid: true,
  dragBody: null,
  dragX: null,
  dragY: null,
};

function syncUiFromWorld() {
  ui.levelId = world.levelId;
  ui.levelName = LEVEL_BY_ID[world.levelId].name;
  ui.goalText = world.goalText;
  ui.scrap = world.scrap;
  ui.running = world.running;
}

function switchLevel(levelId) {
  loadLevel(world, levelId);
  world.running = false;
  syncUiFromWorld();
  ui.ghost = null;
  ui.dragBody = null;
  announce(`${ui.levelName}. ${ui.goalText}`);
}

function announce(message) {
  status.textContent = message;
}

function playEvents(events) {
  if (events & EVENT_IMPACT) sfxThud(world.lastImpact);
  if (events & EVENT_BREAK) sfxBreak();
  if (events & EVENT_POP) sfxPop();
  if (events & EVENT_SHATTER) sfxShatter();
  if (events & EVENT_WIN) {
    sfxWin();
    announce(`Level complete! ${world.goalText}`);
  }
  sfxRocket(Boolean(events & EVENT_ROCKET) && world.running);
  // Welds groan before they snap: creak when any joint is near its limit.
  for (const j of world.joints) {
    if (!j.broken && j.stress > j.maxStress * 0.7) {
      sfxCreak();
      break;
    }
  }
}

function runShot(name) {
  const screen = stageShot(name, world, ui);
  syncUiFromWorld();
  // Keep the staged scene's own mode: the build-mode toolbar shot stays
  // paused, the motion shots keep running so the frame stays alive.
  world.running = ui.running;
  let painted = 0;
  function paint() {
    renderer.draw({ world, ui, screen });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let drag = null;

  const input = createInput(canvas, {
    world: () => world,
    isRunning: () => world.running,
    isTitle: () => screen === SCREEN_TITLE,
    onGesture: () => ensureAudio(),
    onMove: (x, y) => {
      if (x == null) {
        ui.ghost = null;
        return;
      }
      ui.ghost = { x, y };
    },
    onSelectPart: (id) => {
      ui.selectedPart = id;
      sfxClick();
      announce(`${PART_BY_ID[id].name} selected. ${PART_BY_ID[id].hint}`);
    },
    onLevel: (id) => {
      if (id !== world.levelId) {
        sfxClick();
        switchLevel(id);
      }
    },
    onPlace: (x, y, angle) => {
      if (y < 80 || y > VIEW.height - 40) return;
      const body = placePart(world, ui.selectedPart, x, y, angle);
      if (body) {
        sfxPlace();
      } else {
        announce('Not enough scrap — delete something first.');
      }
      syncUiFromWorld();
    },
    onDeleteAt: (x, y) => {
      const body = bodyAt(world, x, y);
      if (body) {
        deleteBody(world, body);
        sfxClick();
        syncUiFromWorld();
      }
    },
    onDragStart: (d) => {
      drag = d;
      ui.dragBody = d.body;
    },
    onDragEnd: () => {
      drag = null;
      ui.dragBody = null;
      ui.dragX = null;
      ui.dragY = null;
    },
  });

  function toggleRun() {
    world.running = !world.running;
    ui.running = world.running;
    if (!world.running) sfxRocket(false);
    announce(world.running ? 'Physics running.' : 'Build mode. Place parts, then press Space.');
  }

  function handleActions() {
    const actions = input.takeActions();
    // The title screen dismisses on Space, Enter or a click; Space also
    // starts the physics, so one keypress both enters and runs the game.
    if (screen === SCREEN_TITLE && (actions & (ACTION_CONFIRM | ACTION_RUN))) {
      screen = SCREEN_PLAY;
      announce(`Playing ${ui.levelName}. ${ui.goalText}`);
    }
    if (actions & ACTION_RUN) toggleRun();
    if (actions & ACTION_NEXT_LEVEL) {
      const i = LEVELS.findIndex((l) => l.id === world.levelId);
      switchLevel(LEVELS[(i + 1) % LEVELS.length].id);
    }
    if (actions & ACTION_ROTATE) {
      ui.ghostAngle = input.ghostAngle();
    }
    if (actions & ACTION_CLEAR) {
      switchLevel(world.levelId);
      announce('Cleared. Fresh level.');
    }
    if (actions & ACTION_DELETE_HOVER) {
      const p = input.pointer();
      const body = bodyAt(world, p.x, p.y);
      if (body) {
        deleteBody(world, body);
        syncUiFromWorld();
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (!world.running) return;
    // The mouse spring: drag a body toward the pointer.
    if (drag) {
      const b = drag.body;
      const tx = drag.dragX + drag.offsetX;
      const ty = drag.dragY + drag.offsetY;
      b.vx += ((tx - b.x) * DRAG_STIFFNESS - b.vx * DRAG_DAMPING) * STEP;
      b.vy += ((ty - b.y) * DRAG_STIFFNESS - b.vy * DRAG_DAMPING) * STEP;
      ui.dragX = drag.dragX;
      ui.dragY = drag.dragY;
    }
    const events = stepWorld(world, STEP);
    playEvents(events);
    syncUiFromWorld();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen !== SCREEN_TITLE) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // Ghost validity: inside the yard, affordable, and not over the toolbar.
    // No ghost while the physics is running — the mouse is a grabber then.
    const g = input.ghost();
    const def = PART_BY_ID[ui.selectedPart];
    ui.ghost = (screen === SCREEN_TITLE || world.running) ? null : g;
    ui.ghostAngle = input.ghostAngle();
    ui.ghostValid = Boolean(
      g && !world.running && g.y > 80 && g.y < VIEW.height - 8
      && (world.scrap === Infinity || world.scrap >= def.cost),
    );
    renderer.draw({ world, ui, screen });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.running) {
      world.running = false;
      ui.running = false;
      sfxRocket(false);
      announce('Paused.');
    }
  });

  switchLevel('yard');
  announce('Tumbleworks. Press Space or click to start building.');
  requestAnimationFrame(frame);
}

// A handle for play-testing from the console or a script: the world, the UI
// state, and the functions a test uses to build and step the world by hand.
window.__tumble = { world, ui, placePart, stepWorld, loadLevel, version: 'tumbleworks-1.0' };

if (shot) {
  runShot(shot);
} else {
  runGame();
}
