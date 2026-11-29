// Tumbleworks — parts.js
// Turns a catalogue entry from config.js into a live physics body, and answers
// the questions the builder asks: where do two shapes touch, and what does a
// part look like when it is only a ghost under the mouse.

import { PART_BY_ID } from './config.js';
import { boxCorners, collide, createBody } from './physics.js';

/** Build the body for part `id` at (x, y) with rotation `angle`. */
export function makePart(id, x, y, angle) {
  const def = PART_BY_ID[id];
  if (!def) return null;
  const body = createBody({
    kind: 'part',
    shape: def.shape,
    x, y, angle,
    w: def.w, h: def.h, r: def.r,
    density: def.density,
    restitution: def.restitution,
    friction: def.friction,
    color: def.color,
    dark: def.dark,
    special: def.special ?? null,
    fuel: def.special === 'rocket' ? 5 : 0,
    hp: def.special === 'glass' ? 1 : Infinity,
    label: def.id,
  });
  body.partId = id;
  body.def = def;
  return body;
}

/**
 * The closest points where two bodies touch, for auto-welding. Returns null
 * when they are further apart than `maxGap`, else { x, y } between the shapes.
 */
export function touchPoint(a, b, maxGap) {
  const c = collide(a, b);
  if (c) return { x: c.px, y: c.py, depth: c.depth };
  // Not touching: measure the gap between the shapes' nearest features.
  const pa = nearestPointOn(a, b.x, b.y);
  const pb = nearestPointOn(b, a.x, a.y);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const gap = Math.hypot(dx, dy);
  if (gap > maxGap) return null;
  return { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, depth: -gap };
}

/** The nearest point on a body (circle or box) to a world point. */
export function nearestPointOn(body, x, y) {
  if (body.shape === 'circle') {
    const dx = x - body.x;
    const dy = y - body.y;
    const d = Math.hypot(dx, dy) || 1;
    return { x: body.x + (dx / d) * body.r, y: body.y + (dy / d) * body.r };
  }
  const cos = Math.cos(-body.angle);
  const sin = Math.sin(-body.angle);
  const lx = (x - body.x) * cos - (y - body.y) * sin;
  const ly = (x - body.x) * sin + (y - body.y) * cos;
  const cx = Math.max(-body.w / 2, Math.min(body.w / 2, lx));
  const cy = Math.max(-body.h / 2, Math.min(body.h / 2, ly));
  const wc = Math.cos(body.angle);
  const ws = Math.sin(body.angle);
  return { x: body.x + cx * wc - cy * ws, y: body.y + cx * ws + cy * wc };
}

/** The world-space outline points of a body, for drawing its ghost. */
export function bodyOutline(body) {
  if (body.shape === 'circle') return null;
  return boxCorners(body);
}

/** The point on a body closest to the mouse, for the drag handle. */
export function pickPoint(body, x, y) {
  return nearestPointOn(body, x, y);
}
