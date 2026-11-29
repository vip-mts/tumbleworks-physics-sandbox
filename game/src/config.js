// Tumbleworks — config.js
// Every tunable number for the game lives here: the view, the physics constants,
// the part catalogue, the toolbar layout and the four levels' metadata.
// Nothing in this file imports anything else, so the other modules can share it.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const GRAVITY = 900;
export const TOOLBAR_H = 64;
export const HINT_H = 30;
export const GROUND_Y = 620;
export const GRID = 8;

/** How far apart two bodies may be and still auto-weld when a part is placed. */
export const WELD_SNAP = 8;

/** Colour palette: warm sky, wooden beams, steel girders, bright toys. */
export const COLORS = {
  skyTop: '#7ec8ee',
  skyBottom: '#dff3fd',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#a8d08d',
  hillNear: '#8cc07a',
  ground: '#8a5a33',
  groundTop: '#5da24a',
  groundDark: '#6e4525',
  wood: '#c98f4e',
  woodDark: '#a06a2e',
  steel: '#7d8aa0',
  steelDark: '#5b6a80',
  wheel: '#3b3f4a',
  wheelHub: '#e8b13c',
  balloon: '#e4576b',
  balloon2: '#4d8fe8',
  rocket: '#e8e8ec',
  rocketFin: '#d84a4a',
  glass: 'rgba(170, 220, 240, 0.55)',
  glassEdge: '#7fb8d4',
  weight: '#4a4d55',
  weightHi: '#8a8f9c',
  gold: '#f2c230',
  star: '#ffe066',
  flag: '#e4576b',
  crate: '#b5773a',
  crateDark: '#8f5a26',
  ink: '#22303c',
  panel: 'rgba(20, 32, 44, 0.88)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  button: '#2c3e50',
  buttonHot: '#e8a13c',
  buttonOn: '#3d7a4d',
  text: '#f4f7f9',
  textDim: '#b9c7d1',
  danger: '#e4576b',
  ok: '#7ed491',
};

/**
 * The part catalogue. `key` selects it, `cost` is scrap, `shape` is circle or box,
 * `w`/`h`/`r` are its size in pixels, `density` scales its mass, `weld` is the
 * stress a weld joint holding it can take before snapping, and `special` marks
 * the parts with behaviour beyond plain rigid-body physics.
 */
export const PARTS = [
  { id: 'beam', key: '1', name: 'Beam', cost: 4, shape: 'box', w: 120, h: 14, density: 5.0, restitution: 0.15, friction: 0.8, color: COLORS.wood, dark: COLORS.woodDark, weld: 25, hint: 'Wooden plank — heavy, stays put under a cart' },
  { id: 'longbeam', key: '8', name: 'Long Beam', cost: 12, shape: 'box', w: 240, h: 14, density: 5.0, restitution: 0.15, friction: 0.8, color: COLORS.wood, dark: COLORS.woodDark, weld: 25, hint: 'One long plank — spans the whole gap with no joints to catch a wheel' },
  { id: 'girder', key: '2', name: 'Girder', cost: 6, shape: 'box', w: 120, h: 20, density: 6.0, restitution: 0.1, friction: 0.55, color: COLORS.steel, dark: COLORS.steelDark, weld: 40, hint: 'Steel beam — heavy, holds twice the load' },
  { id: 'wheel', key: '3', name: 'Wheel', cost: 5, shape: 'circle', r: 28, density: 1.1, restitution: 0.25, friction: 0.9, color: COLORS.wheel, dark: COLORS.wheelHub, weld: 40, hint: 'Rolls freely — motors itself on the bridge run' },
  { id: 'balloon', key: '4', name: 'Balloon', cost: 6, shape: 'circle', r: 24, density: 0.12, restitution: 0.4, friction: 0.2, color: COLORS.balloon, dark: '#b23a4d', weld: 45, special: 'balloon', hint: 'Lifts what it is welded to — pops on hard knocks' },
  { id: 'rocket', key: '5', name: 'Rocket', cost: 8, shape: 'box', w: 26, h: 54, density: 0.9, restitution: 0.1, friction: 0.4, color: COLORS.rocket, dark: COLORS.rocketFin, weld: 45, special: 'rocket', hint: 'Thrusts along its nose for 5 seconds' },
  { id: 'glass', key: '6', name: 'Glass', cost: 3, shape: 'box', w: 96, h: 10, density: 0.7, restitution: 0.05, friction: 0.3, color: COLORS.glass, dark: COLORS.glassEdge, weld: 20, special: 'glass', hint: 'Fragile pane — shatters on a hard hit' },
  { id: 'weight', key: '7', name: 'Weight', cost: 7, shape: 'circle', r: 26, density: 4.2, restitution: 0.1, friction: 0.7, color: COLORS.weight, dark: COLORS.weightHi, weld: 50, hint: 'Solid iron ball — great for knocking things over' },
];

export const PART_BY_ID = Object.fromEntries(PARTS.map((p) => [p.id, p]));
export const PART_BY_KEY = Object.fromEntries(PARTS.map((p) => [p.key, p]));

/** The four levels, in tab order. `scrap` is Infinity for the open sandbox. */
export const LEVELS = [
  { id: 'yard', name: 'Free Yard', short: 'Yard', scrap: Infinity, goal: 'Build anything — scrap is unlimited. Try a tower, a cart, a flying machine.' },
  { id: 'bridge', name: 'Gap Bridge', short: 'Bridge', scrap: 40, goal: 'Bridge the gap so the cart rolls to the flag on the far side.' },
  { id: 'star', name: 'Star Lift', short: 'Star', scrap: 30, goal: 'Lift the gold capsule up to the star with balloons and rockets.' },
  { id: 'topple', name: 'Tower Topple', short: 'Topple', scrap: 60, goal: 'Knock every crate off the platform — weights, rockets and levers all count.' },
];

export const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

/**
 * Toolbar geometry, computed once so render.js and input.js agree on where every
 * button is. Tabs on the left, part buttons in the middle, scrap + run on the right.
 */
export function toolbarLayout() {
  const tabW = 86;
  const tabH = 40;
  const tabs = LEVELS.map((level, i) => ({
    id: level.id, label: level.short, x: 12 + i * (tabW + 6), y: 12, w: tabW, h: tabH,
  }));
  const partW = 74;
  const partH = 48;
  const partX0 = 12 + LEVELS.length * (tabW + 6) + 18;
  const parts = PARTS.map((part, i) => ({
    id: part.id, label: part.name, key: part.key, cost: part.cost,
    x: partX0 + i * (partW + 6), y: 8, w: partW, h: partH,
  }));
  const runX = VIEW.width - 148;
  return {
    tabs,
    parts,
    run: { x: runX, y: 10, w: 128, h: 44 },
    scrap: { x: runX - 108, y: 10, w: 96, h: 44 },
    bar: { x: 0, y: 0, w: VIEW.width, h: TOOLBAR_H },
  };
}
