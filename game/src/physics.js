// Tumbleworks — physics.js
// A small hand-written 2D rigid-body engine: gravity, SAT collision between circles
// and boxes, sequential impulse solving with friction, and weld joints that snap
// when the load on them gets too big. Everything is deterministic for a fixed step.
//
// Units are pixels and seconds. Bodies are either circles or axis-aligned boxes
// rotated by `angle`. Static bodies have infinite mass and never move.

export const TAU = Math.PI * 2;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

let nextBodyId = 1;

/**
 * Make a body. `shape` is 'circle' (r) or 'box' (w, h). Density scales mass;
 * a static body ignores density and never moves. `opts` carries the game's own
 * flags: kind, special ('balloon' | 'rocket' | 'glass'), motor, fuel, colour.
 */
export function createBody(opts) {
  const shape = opts.shape;
  const area = shape === 'circle' ? Math.PI * opts.r * opts.r : opts.w * opts.h;
  const mass = opts.static ? Infinity : Math.max(0.05, area * (opts.density ?? 1) / 1000);
  const inertia = shape === 'circle'
    ? 0.5 * mass * opts.r * opts.r
    : (mass * (opts.w * opts.w + opts.h * opts.h)) / 12;
  return {
    id: nextBodyId++,
    kind: opts.kind ?? 'part',
    shape,
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    vx: 0,
    vy: 0,
    angle: opts.angle ?? 0,
    av: 0,
    w: opts.w ?? 0,
    h: opts.h ?? 0,
    r: opts.r ?? 0,
    mass,
    invMass: opts.static ? 0 : 1 / mass,
    inertia,
    invInertia: opts.static ? 0 : 1 / inertia,
    restitution: opts.restitution ?? 0.2,
    friction: opts.friction ?? 0.5,
    static: !!opts.static,
    color: opts.color ?? '#888888',
    dark: opts.dark ?? '#555555',
    special: opts.special ?? null,
    motor: !!opts.motor,
    fuel: opts.fuel ?? 0,
    fuelMax: opts.fuel ?? 0,
    thrusting: false,
    hp: opts.hp ?? Infinity,
    broken: false,
    asleep: false,
    label: opts.label ?? '',
  };
}

/** The four corners of a box body, in world space. */
export function boxCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.w / 2;
  const hh = b.h / 2;
  return [
    { x: b.x + (-hw * c - -hh * s), y: b.y + (-hw * s + -hh * c) },
    { x: b.x + (hw * c - -hh * s), y: b.y + (hw * s + -hh * c) },
    { x: b.x + (hw * c - hh * s), y: b.y + (hw * s + hh * c) },
    { x: b.x + (-hw * c - hh * s), y: b.y + (-hw * s + hh * c) },
  ];
}

/** Project a set of points on an axis; returns [min, max]. */
function project(points, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/** SAT overlap of two boxes on one axis; Infinity when separated. */
function axisOverlap(aPts, bPts, ax, ay) {
  const [aMin, aMax] = project(aPts, ax, ay);
  const [bMin, bMax] = project(bPts, ax, ay);
  return Math.min(aMax, bMax) - Math.max(aMin, bMin);
}

/**
 * Find a collision between two bodies. Returns null, or a contact
 * { nx, ny, px, py, depth, a, b } with a unit normal pointing from a to b.
 */
export function collide(a, b) {
  if (a.static && b.static) return null;
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const c = collideCircleBox(a, b);
    if (c) { c.nx = -c.nx; c.ny = -c.ny; c.a = b; c.b = a; }
    return c;
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const sum = a.r + b.r;
  if (distSq >= sum * sum || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  return {
    nx: dx / dist, ny: dy / dist,
    px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r,
    depth: sum - dist, a, b,
  };
}

/** Circle `c` against box `box`; normal points from the box toward the circle. */
function collideCircleBox(c, box) {
  const cos = Math.cos(-box.angle);
  const sin = Math.sin(-box.angle);
  const dx = c.x - box.x;
  const dy = c.y - box.y;
  // Circle centre in the box's local frame.
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = clamp(lx, -hw, hw);
  const cy = clamp(ly, -hh, hh);
  const ddx = lx - cx;
  const ddy = ly - cy;
  const distSq = ddx * ddx + ddy * ddy;
  if (distSq >= c.r * c.r) return null;
  let nx;
  let ny;
  let depth;
  let px;
  let py;
  if (distSq > 1e-9) {
    const dist = Math.sqrt(distSq);
    // Local normal, then back to world space.
    const lnx = ddx / dist;
    const lny = ddy / dist;
    const wc = Math.cos(box.angle);
    const ws = Math.sin(box.angle);
    nx = lnx * wc - lny * ws;
    ny = lnx * ws + lny * wc;
    depth = c.r - dist;
    px = box.x + cx * wc - cy * ws;
    py = box.y + cx * ws + cy * wc;
  } else {
    // Centre inside the box: push out along the smallest penetration axis.
    // A rolling ball sinks until its centre passes the plank's midline, and
    // then the smallest penetration is the BOTTOM face — pushing it down
    // through the plank instead of back up through the top face it came
    // through, which traps it inside the plank. So for the thin (Y) axis,
    // choose the face the circle entered through: the one opposite its
    // motion along the box's local Y axis. Only fall back to the geometric
    // side when the circle is barely moving.
    const penX = hw - Math.abs(lx);
    const penY = hh - Math.abs(ly);
    const wc = Math.cos(box.angle);
    const ws = Math.sin(box.angle);
    if (penX < penY) {
      const s = lx >= 0 ? 1 : -1;
      nx = s * wc;
      ny = s * ws;
      depth = penX + c.r;
    } else {
      // Velocity along the box's local Y axis (world -sin/+cos): positive
      // means the circle is moving toward the bottom face, so it entered
      // through the top and must leave through the top (s = -1).
      const vyLocal = c.vx * -ws + c.vy * wc;
      const s = Math.abs(vyLocal) > 1 ? (vyLocal > 0 ? -1 : 1) : (ly >= 0 ? 1 : -1);
      nx = -s * ws;
      ny = s * wc;
      depth = penY + c.r;
    }
    px = c.x - nx * c.r;
    py = c.y - ny * c.r;
  }
  return { nx, ny, px, py, depth, a: box, b: c };
}

function collideBoxBox(a, b) {
  const aPts = boxCorners(a);
  const bPts = boxCorners(b);
  const axes = [];
  for (const angle of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    axes.push({ x: Math.cos(angle), y: Math.sin(angle) });
  }
  // The separating axis is the smallest overlap. (An earlier version tried to
  // prefer the axis the centres point along, so a box sunk deep into the
  // ground would pop out the way it came in — but that shoved a beam resting
  // on a cliff's edge sideways off the cliff instead of up out of the 1 px
  // it had sunk, so it is gone: smallest overlap is the honest answer here.)
  let bestDepth = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const overlap = axisOverlap(aPts, bPts, axis.x, axis.y);
    if (overlap <= 0) return null;
    if (overlap < bestDepth) {
      bestDepth = overlap;
      bestAxis = axis;
    }
  }
  // Normal points from a toward b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact point: the deepest vertex of b inside a, else the midpoint.
  let px = (a.x + b.x) / 2;
  let py = (a.y + b.y) / 2;
  let deepest = -Infinity;
  for (const p of bPts) {
    const d = (p.x - a.x) * nx + (p.y - a.y) * ny;
    if (d > deepest) {
      deepest = d;
      px = p.x;
      py = p.y;
    }
  }
  return { nx, ny, px, py, depth: bestDepth, a, b };
}

/** Cross product (2D scalar) of r and v, and of a scalar with a vector. */
function crossRV(rx, ry, vx, vy) {
  return rx * vy - ry * vx;
}

/**
 * Resolve one contact with an impulse: restitution on the normal, Coulomb
 * friction on the tangent, and a Baumgarte push-out that separates a
 * penetration as a velocity instead of teleporting the bodies apart. A
 * teleport overshoots when the stored depth is stale (a plank carrying a
 * cart launches upward and slides off its supports); a velocity bias only
 * ever removes a tenth of the penetration a step, so a heavy load settles
 * instead of bouncing. The bias is applied on one solver pass only: the
 * stored depth does not shrink between passes, so three passes of it would
 * separate three times as much and jitter. Returns the normal impulse
 * magnitude, so the caller can score impacts.
 */
export function resolveContact(c, dt, doBias = true) {
  const { a, b, nx, ny, px, py } = c;
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  // Relative velocity at the contact point.
  const rvx = (b.vx + -b.av * rby) - (a.vx + -a.av * ray);
  const rvy = (b.vy + b.av * rbx) - (a.vy + a.av * rax);
  const vn = rvx * nx + rvy * ny;
  const raCn = crossRV(rax, ray, nx, ny);
  const rbCn = crossRV(rbx, rby, nx, ny);
  const effMass = a.invMass + b.invMass + raCn * raCn * a.invInertia + rbCn * rbCn * b.invInertia;
  if (effMass === 0) return 0;
  // Baumgarte bias: a separating velocity that removes a fifth of the
  // penetration each step (beyond a hair of slop). It is a velocity, not a
  // teleport, so it cannot overshoot the depth it was measured from.
  // Applied on one pass only (see the note above).
  const slop = 0.5;
  // A gentle Baumgarte velocity bias plus a firm positional push-out: the
  // push-out keeps a rolling ball from sinking into the deck (so its
  // centre never gets inside a plank, where the SAT would trap it), the
  // gentle bias keeps it from being catapulted off a plank corner.
  const bias = doBias ? (0.15 / dt) * Math.max(c.depth - slop, 0) : 0;
  // Plus a direct push-out, once per step, so a body that a stiff weld has
  // dragged into a slab actually leaves the slab: a velocity bias alone is
  // not enough when the weld re-pins the body every step. The push is half
  // the penetration, split by inverse mass (so a light wheel leaves a heavy
  // plank, not the other way around), and it runs once, so it cannot
  // overshoot the depth it was measured from.
  if (doBias) {
    const corr = Math.max(c.depth - slop, 0) * 0.6 / (a.invMass + b.invMass || 1);
    a.x -= nx * corr * a.invMass;
    a.y -= ny * corr * a.invMass;
    b.x += nx * corr * b.invMass;
    b.y += ny * corr * b.invMass;
  }
  let jn = 0;
  if (vn < 0) {
    const restitution = Math.min(a.restitution, b.restitution);
    jn = (-(1 + restitution) * vn + bias) / effMass;
    // A resting contact should not keep bouncing: kill restitution at low speed.
    if (vn > -60) jn = (-vn + bias) / effMass;
  } else if (bias > 0) {
    // Separating (or still) but penetrating: push apart gently.
    jn = bias / effMass;
  }
  // Friction, clamped by the normal impulse.
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const raCt = crossRV(rax, ray, tx, ty);
  const rbCt = crossRV(rbx, rby, tx, ty);
  const effMassT = a.invMass + b.invMass + raCt * raCt * a.invInertia + rbCt * rbCt * b.invInertia;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = effMassT === 0 ? 0 : -vt / effMassT;
  jt = clamp(jt, -mu * jn, mu * jn);
  const ix = nx * jn + tx * jt;
  const iy = ny * jn + ty * jt;
  a.vx -= ix * a.invMass;
  a.vy -= iy * a.invMass;
  a.av -= a.invInertia * crossRV(rax, ray, ix, iy);
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  b.av += b.invInertia * crossRV(rbx, rby, ix, iy);
  return jn;
}

/**
 * A weld joint: two bodies pinned together at local anchor points, keeping their
 * relative angle. Solved by projection each step; `stress` is the correction
 * load this step, and the joint snaps when it passes `maxStress`.
 */
export function createWeld(a, b, wx, wy, maxStress, opts = {}) {
  const ca = Math.cos(-a.angle);
  const sa = Math.sin(-a.angle);
  const cb = Math.cos(-b.angle);
  const sb = Math.sin(-b.angle);
  const dax = wx - a.x;
  const day = wy - a.y;
  const dbx = wx - b.x;
  const dby = wy - b.y;
  // An axle pins a body by its centre, not by a point on its rim: a wheel
  // bolted to a chassis must spin around its own centre, or the anchor
  // orbits the hub and yanks the chassis around with it.
  const ax = opts.pinA ? 0 : dax * ca - day * sa;
  const ay = opts.pinA ? 0 : dax * sa + day * ca;
  const bx = opts.pinB ? 0 : dbx * cb - dby * sb;
  const by = opts.pinB ? 0 : dbx * sb + dby * cb;
  return {
    a, b,
    ax, ay, bx, by,
    restAngle: wrapAngle(b.angle - a.angle),
    maxStress,
    stress: 0,
    broken: false,
    // An axle: the two bodies stay pinned at the anchor but may spin freely
    // relative to each other, so a motor wheel can roll under a chassis.
    freeSpin: !!opts.freeSpin,
  };
}

function worldAnchor(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

/** One projection pass over a weld joint; returns the stress it carried. */
export function solveWeld(j, dt) {
  if (j.broken) return 0;
  const { a, b } = j;
  const pa = worldAnchor(a, j.ax, j.ay);
  const pb = worldAnchor(b, j.bx, j.by);
  const ex = pb.x - pa.x;
  const ey = pb.y - pa.y;
  const err = Math.hypot(ex, ey);
  const totalInv = a.invMass + b.invMass;
  let stress = 0;
  if (totalInv > 0 && err > 0.001) {
    // The load is the correction distance turned into a force: how hard the
    // joint had to pull, this step, to hold the two anchors together.
    stress = (err / dt) * (1 / totalInv) * 0.016;
    // Correct the anchor error as an impulse applied AT the anchor, not as a
    // bare translation of the centres: pulling a beam's end down must rotate
    // the beam, not drag its whole body down. A translation-only correction
    // turns every angular error into a vertical shift, and a chained bridge
    // slowly walks itself off its supports.
    const ux = ex / err;
    const uy = ey / err;
    const rax = pa.x - a.x;
    const ray = pa.y - a.y;
    const rbx = pb.x - b.x;
    const rby = pb.y - b.y;
    const raCn = crossRV(rax, ray, ux, uy);
    const rbCn = crossRV(rbx, rby, ux, uy);
    const effMass = a.invMass + b.invMass
      + raCn * raCn * a.invInertia + rbCn * rbCn * b.invInertia;
    if (effMass > 0) {
      // An axle is a soft joint: its correction is gentler, so a wheel can
      // stay on the ground while the chassis it carries tilts and settles,
      // instead of the chassis dragging the wheel down through the plank
      // it is rolling on (a stiff axle turns a small tilt into a feedback
      // loop that ends with the wheel wedged under the deck).
      const stiff = j.freeSpin ? 0.15 : 0.5;
      const lambda = (err * stiff) / effMass;
      const jx = ux * lambda;
      const jy = uy * lambda;
      a.x += jx * a.invMass;
      a.y += jy * a.invMass;
      a.angle += a.invInertia * crossRV(rax, ray, jx, jy);
      b.x -= jx * b.invMass;
      b.y -= jy * b.invMass;
      b.angle -= b.invInertia * crossRV(rbx, rby, jx, jy);
    }
    // Damp the relative velocity AT the anchors (a spinning beam's end moves
    // even when its centre is still), so the joint stops jiggling and a
    // lifting body drags its load along with it.
    const vax = a.vx - a.av * ray;
    const vay = a.vy + a.av * rax;
    const vbx = b.vx - b.av * rby;
    const vby = b.vy + b.av * rbx;
    const rvx = vbx - vax;
    const rvy = vby - vay;
    const rvLen = Math.hypot(rvx, rvy);
    if (rvLen > 0.001) {
      const vx = rvx / rvLen;
      const vy = rvy / rvLen;
      const raCv = crossRV(rax, ray, vx, vy);
      const rbCv = crossRV(rbx, rby, vx, vy);
      const effMassV = a.invMass + b.invMass
        + raCv * raCv * a.invInertia + rbCv * rbCv * b.invInertia;
      if (effMassV > 0) {
        const damp = j.freeSpin ? 0.3 : 0.7;
        const lambda = (rvLen * damp) / effMassV;
        const jx = vx * lambda;
        const jy = vy * lambda;
        a.vx += jx * a.invMass;
        a.vy += jy * a.invMass;
        a.av += a.invInertia * crossRV(rax, ray, jx, jy);
        b.vx -= jx * b.invMass;
        b.vy -= jy * b.invMass;
        b.av -= b.invInertia * crossRV(rbx, rby, jx, jy);
      }
    }
  }
  // Keep the relative angle, unless this is an axle: split the angular error
  // by inverse inertia. An axle lets a wheel spin under its chassis. The
  // factor is moderate and the angular velocity is damped hard: a correction
  // that is too eager oscillates, and a welded bridge that starts rocking
  // only rocks harder, so the joint settles instead of swinging.
  const dAngle = j.freeSpin ? 0 : wrapAngle((b.angle - a.angle) - j.restAngle);
  const totalInvI = a.invInertia + b.invInertia;
  if (totalInvI > 0 && Math.abs(dAngle) > 0.0005) {
    // A firm angular hold: a chained bridge must act like one rigid deck,
    // not a rope that sags under the cart and lets its wheels lose grip.
    const corr = dAngle * 0.8;
    a.angle += corr * (a.invInertia / totalInvI);
    b.angle -= corr * (b.invInertia / totalInvI);
    const rav = b.av - a.av;
    a.av += rav * 0.5 * (a.invInertia / totalInvI);
    b.av -= rav * 0.5 * (b.invInertia / totalInvI);
    stress += Math.abs(dAngle) * 900;
  }
  j.stress = stress;
  return stress;
}
