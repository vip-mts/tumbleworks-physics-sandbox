// Tumbleworks — render.js
// Everything the player sees, painted on one canvas: the sky and hills, the
// terrain, every body (each part kind draws itself), the weld bolts, the
// particles, the build toolbar, the hint bar and the win banner. The renderer
// only reads state; it never mutates the world, so a screenshot is just a
// paint of a staged world.

import { COLORS, PARTS, TOOLBAR_H, HINT_H, VIEW, toolbarLayout } from './config.js';
import { boxCorners } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const clouds = [
    { x: 120, y: 110, s: 1.0, v: 6 },
    { x: 520, y: 80, s: 0.7, v: 9 },
    { x: 900, y: 140, s: 1.2, v: 5 },
    { x: 1150, y: 90, s: 0.8, v: 7 },
  ];
  return {
    draw(state) {
      drawScene(ctx, state, clouds);
    },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, COLORS.skyTop);
  grad.addColorStop(0.7, COLORS.skyBottom);
  grad.addColorStop(1, '#cfe8c9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Sun with a soft halo.
  ctx.save();
  ctx.fillStyle = COLORS.sun;
  ctx.shadowColor = COLORS.sun;
  ctx.shadowBlur = 40;
  ctx.beginPath();
  ctx.arc(1120, 96, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCloud(ctx, x, y, s) {
  ctx.fillStyle = COLORS.cloud;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.arc(x, y, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 20 * s, y - 8 * s, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 44 * s, y, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 22 * s, y + 6 * s, 20 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawHills(ctx) {
  ctx.fillStyle = COLORS.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.quadraticCurveTo(220, 520, 480, 620);
  ctx.quadraticCurveTo(700, 540, 940, 620);
  ctx.quadraticCurveTo(1120, 560, 1280, 620);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, world) {
  for (const s of world.statics) {
    if (s.kind === 'boulder') {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(s.x - s.r * 0.3, s.y - s.r * 0.35, s.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const hw = s.w / 2;
    const hh = s.h / 2;
    // A ramp is a rotated static: draw it turned, or it would look like a
    // flat slab floating over the slope it is meant to be.
    ctx.save();
    if (s.angle) {
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.translate(-s.x, -s.y);
    }
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - hw, s.y - hh, s.w, s.h);
    if (s.kind === 'ground') {
      // Grassy top edge.
      ctx.fillStyle = COLORS.groundTop;
      ctx.fillRect(s.x - hw, s.y - hh, s.w, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let x = s.x - hw + 14; x < s.x + hw; x += 34) {
        ctx.fillRect(x, s.y - hh + 16, 5, 9);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(s.x - hw, s.y - hh, s.w, 6);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x - hw, s.y - hh, s.w, s.h);
    ctx.restore();
  }
}

function drawStarShape(ctx, x, y, r, rotation, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlag(ctx, flag, time) {
  const wave = Math.sin(time * 3) * 5;
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y);
  ctx.lineTo(flag.x, flag.y - flag.pole);
  ctx.stroke();
  ctx.fillStyle = COLORS.flag;
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y - flag.pole);
  ctx.quadraticCurveTo(flag.x + 34, flag.y - flag.pole + 4 + wave, flag.x + 62, flag.y - flag.pole + 12);
  ctx.lineTo(flag.x, flag.y - flag.pole + 26);
  ctx.closePath();
  ctx.fill();
  // The finish line on the ground.
  ctx.fillStyle = 'rgba(228, 87, 107, 0.25)';
  ctx.fillRect(flag.x - 26, flag.y - 2, 52, 4);
}

/** One body, drawn by kind: wood grain, steel rivets, spokes, strings, flames. */
function drawBody(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.shape === 'circle') {
    drawCircleBody(ctx, b, time);
  } else {
    drawBoxBody(ctx, b, time);
  }
  ctx.restore();
}

function drawCircleBody(ctx, b, time) {
  const r = b.r;
  if (b.special === 'balloon') {
    // String down to the weld point.
    ctx.strokeStyle = 'rgba(40, 50, 60, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.lineTo(0, r + 26);
    ctx.stroke();
    const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, b.color);
    grad.addColorStop(1, b.dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.dark;
    ctx.beginPath();
    ctx.moveTo(-5, r - 2);
    ctx.lineTo(5, r - 2);
    ctx.lineTo(0, r + 8);
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (b.kind === 'capsule') {
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#fff3b0');
    grad.addColorStop(0.5, b.color);
    grad.addColorStop(1, b.dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = b.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 5, 0, Math.PI * 2);
    ctx.stroke();
    // A little window.
    ctx.fillStyle = '#bfe6f5';
    ctx.beginPath();
    ctx.arc(0, -3, 9, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (b.partId === 'wheel' || b.kind === 'cartwheel') {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242c';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = COLORS.wheelHub;
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.wheelHub;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Weight: iron ball with a highlight and a handle ring.
  ctx.fillStyle = b.color;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(-r * 0.3, -r * 0.35, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = b.dark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#20242c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, -r - 2, 7, Math.PI, 0);
  ctx.stroke();
}

function drawBoxBody(ctx, b, time) {
  const hw = b.w / 2;
  const hh = b.h / 2;
  if (b.special === 'rocket') {
    // Flame while burning.
    if (b.thrusting) {
      const flick = 14 + Math.sin(time * 40 + b.id) * 6;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(-9, hh);
      ctx.lineTo(0, hh + 26 + flick);
      ctx.lineTo(9, hh);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(-5, hh);
      ctx.lineTo(0, hh + 14 + flick * 0.5);
      ctx.lineTo(5, hh);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.moveTo(0, -hh - 10);
    ctx.quadraticCurveTo(hw, -hh + 4, hw, 0);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.lineTo(-hw, 0);
    ctx.quadraticCurveTo(-hw, -hh + 4, 0, -hh - 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = b.dark;
    ctx.beginPath();
    ctx.moveTo(-hw, hh - 2);
    ctx.lineTo(-hw - 10, hh + 12);
    ctx.lineTo(-hw + 4, hh + 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hw, hh - 2);
    ctx.lineTo(hw + 10, hh + 12);
    ctx.lineTo(hw - 4, hh + 8);
    ctx.closePath();
    ctx.fill();
    // Window.
    ctx.fillStyle = '#4d8fe8';
    ctx.beginPath();
    ctx.arc(0, -hh + 12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    return;
  }
  if (b.special === 'glass') {
    ctx.fillStyle = b.color;
    ctx.fillRect(-hw, -hh, b.w, b.h);
    ctx.strokeStyle = b.dark;
    ctx.lineWidth = 2;
    ctx.strokeRect(-hw, -hh, b.w, b.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-hw + 8, -hh);
    ctx.lineTo(-hw + 8, hh);
    ctx.moveTo(hw - 8, -hh);
    ctx.lineTo(hw - 8, hh);
    ctx.stroke();
    return;
  }
  if (b.kind === 'crate') {
    ctx.fillStyle = b.color;
    ctx.fillRect(-hw, -hh, b.w, b.h);
    ctx.strokeStyle = b.dark;
    ctx.lineWidth = 3;
    ctx.strokeRect(-hw, -hh, b.w, b.h);
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.moveTo(hw, -hh);
    ctx.lineTo(-hw, hh);
    ctx.stroke();
    return;
  }
  if (b.kind === 'platform' || b.kind === 'platform-leg') {
    ctx.fillStyle = b.color;
    ctx.fillRect(-hw, -hh, b.w, b.h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(-hw, -hh, b.w, 5);
    return;
  }
  // Beams and girders: plank with grain / rivets, and a bright edge.
  ctx.fillStyle = b.color;
  ctx.fillRect(-hw, -hh, b.w, b.h);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(-hw, -hh, b.w, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(-hw, hh - 3, b.w, 3);
  ctx.strokeStyle = b.dark;
  ctx.lineWidth = 2;
  ctx.strokeRect(-hw, -hh, b.w, b.h);
  if (b.partId === 'beam') {
    ctx.strokeStyle = 'rgba(120, 70, 20, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-hw + 8, 0);
    ctx.lineTo(hw - 8, 0);
    ctx.stroke();
  } else if (b.partId === 'girder') {
    ctx.fillStyle = b.dark;
    for (const x of [-hw + 12, 0, hw - 12]) {
      ctx.beginPath();
      ctx.arc(x, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Mast: thin pole (the cart's flag pole).
  if (b.partId === 'girder' && b.w === 8) {
    ctx.fillStyle = b.dark;
    ctx.fillRect(-hw, -hh, b.w, b.h);
  }
}

function drawJoints(ctx, world) {
  ctx.fillStyle = '#2c3e50';
  ctx.strokeStyle = 'rgba(44, 62, 80, 0.9)';
  for (const j of world.joints) {
    if (j.broken) continue;
    const c = Math.cos(j.a.angle);
    const s = Math.sin(j.a.angle);
    const x = j.a.x + j.ax * c - j.ay * s;
    const y = j.a.y + j.ax * s + j.ay * c;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.kind === 'shard' || p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 6);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** The ghost of the part under the mouse, snapped to the grid. */
function drawGhost(ctx, ui) {
  if (!ui.ghost || ui.ghost.x == null) return;
  const part = PARTS.find((p) => p.id === ui.selectedPart);
  if (!part) return;
  ctx.save();
  ctx.translate(ui.ghost.x, ui.ghost.y);
  ctx.rotate(ui.ghostAngle);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = ui.ghostValid ? part.color : COLORS.danger;
  if (part.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, part.r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(-part.w / 2, -part.h / 2, part.w, part.h);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = ui.ghostValid ? '#ffffff' : COLORS.danger;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  if (part.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, part.r, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeRect(-part.w / 2, -part.h / 2, part.w, part.h);
  }
  ctx.restore();
}

function drawDragLine(ctx, ui) {
  if (!ui.dragBody || ui.dragX == null) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(ui.dragBody.x, ui.dragBody.y);
  ctx.lineTo(ui.dragX, ui.dragY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ui.dragX, ui.dragY, 5, 0, Math.PI * 2);
  ctx.fill();
}

/** A tiny icon of a part, drawn inside its toolbar button. */
function drawPartIcon(ctx, partId, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (partId === 'beam') {
    ctx.fillStyle = COLORS.wood;
    ctx.fillRect(-16, -4, 32, 8);
    ctx.strokeStyle = COLORS.woodDark;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-16, -4, 32, 8);
  } else if (partId === 'girder') {
    ctx.fillStyle = COLORS.steel;
    ctx.fillRect(-16, -5, 32, 10);
    ctx.fillStyle = COLORS.steelDark;
    ctx.beginPath();
    ctx.arc(-9, 0, 2, 0, Math.PI * 2);
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.arc(9, 0, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (partId === 'wheel') {
    ctx.fillStyle = COLORS.wheel;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.wheelHub;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(8, -8);
    ctx.moveTo(0, 0);
    ctx.lineTo(-8, 8);
    ctx.stroke();
    ctx.fillStyle = COLORS.wheelHub;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (partId === 'balloon') {
    ctx.fillStyle = COLORS.balloon;
    ctx.beginPath();
    ctx.arc(0, -2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,60,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 15);
    ctx.stroke();
  } else if (partId === 'rocket') {
    ctx.fillStyle = COLORS.rocket;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(7, -4, 7, 4);
    ctx.lineTo(7, 10);
    ctx.lineTo(-7, 10);
    ctx.lineTo(-7, 4);
    ctx.quadraticCurveTo(-7, -4, 0, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(-4, 10);
    ctx.lineTo(0, 17);
    ctx.lineTo(4, 10);
    ctx.closePath();
    ctx.fill();
  } else if (partId === 'glass') {
    ctx.fillStyle = 'rgba(170,220,240,0.8)';
    ctx.fillRect(-16, -4, 32, 8);
    ctx.strokeStyle = COLORS.glassEdge;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-16, -4, 32, 8);
  } else if (partId === 'weight') {
    ctx.fillStyle = COLORS.weight;
    ctx.beginPath();
    ctx.arc(0, 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -7, 4, Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawToolbar(ctx, ui) {
  const layout = toolbarLayout();
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(0, 0, VIEW.width, TOOLBAR_H);
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(0, TOOLBAR_H - 1, VIEW.width, 1);
  // Level tabs.
  for (const tab of layout.tabs) {
    const active = ui.levelId === tab.id;
    ctx.fillStyle = active ? COLORS.buttonHot : COLORS.button;
    roundRect(ctx, tab.x, tab.y, tab.w, tab.h, 8);
    ctx.fill();
    ctx.fillStyle = active ? '#22303c' : COLORS.text;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tab.label, tab.x + tab.w / 2, tab.y + tab.h / 2 + 1);
  }
  // Part buttons.
  for (const btn of layout.parts) {
    const selected = ui.selectedPart === btn.id;
    ctx.fillStyle = selected ? COLORS.buttonHot : COLORS.button;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
      ctx.stroke();
    }
    drawPartIcon(ctx, btn.id, btn.x + btn.w / 2, btn.y + 17);
    ctx.fillStyle = selected ? '#22303c' : COLORS.text;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${btn.label} · ${btn.cost}`, btn.x + btn.w / 2, btn.y + btn.h - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(btn.key, btn.x + 6, btn.y + 12);
  }
  // Scrap purse.
  const scrap = layout.scrap;
  ctx.fillStyle = COLORS.button;
  roundRect(ctx, scrap.x, scrap.y, scrap.w, scrap.h, 8);
  ctx.fill();
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCRAP', scrap.x + scrap.w / 2, scrap.y + 14);
  ctx.fillStyle = ui.scrap === Infinity ? COLORS.ok : COLORS.text;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(ui.scrap === Infinity ? '∞' : String(ui.scrap), scrap.x + scrap.w / 2, scrap.y + 32);
  // Run / pause button.
  const run = layout.run;
  ctx.fillStyle = ui.running ? COLORS.danger : COLORS.buttonOn;
  roundRect(ctx, run.x, run.y, run.w, run.h, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ui.running ? '❚❚ PAUSE' : '▶  RUN', run.x + run.w / 2, run.y + run.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawHintBar(ctx, ui) {
  ctx.fillStyle = 'rgba(20, 32, 44, 0.75)';
  ctx.fillRect(0, VIEW.height - HINT_H, VIEW.width, HINT_H);
  ctx.fillStyle = COLORS.textDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const level = ui.levelName;
  ctx.fillText(`${level} — ${ui.goalText}`, 12, VIEW.height - 11);
  ctx.textAlign = 'right';
  ctx.fillText('Click place · Right-click delete · Drag a part · R rotate · Space run · L next level', VIEW.width - 12, VIEW.height - 11);
  ctx.textAlign = 'left';
}

function drawTitle(ctx, ui) {
  ctx.fillStyle = 'rgba(16, 26, 38, 0.55)';
  ctx.fillRect(0, TOOLBAR_H, VIEW.width, VIEW.height - TOOLBAR_H - HINT_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('TUMBLEWORKS', VIEW.width / 2, 300);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#dfe9ef';
  ctx.fillText('A physics sandbox — build it, break it, launch it.', VIEW.width / 2, 344);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = COLORS.star;
  ctx.fillText('Click or press Space to start building', VIEW.width / 2, 396);
  ctx.textAlign = 'left';
}

function drawWinBanner(ctx, ui) {
  ctx.fillStyle = 'rgba(16, 26, 38, 0.45)';
  ctx.fillRect(0, TOOLBAR_H, VIEW.width, 120);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.star;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('★ Level complete! ★', VIEW.width / 2, TOOLBAR_H + 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`${ui.goalText}  Press L for the next level.`, VIEW.width / 2, TOOLBAR_H + 94);
  ctx.textAlign = 'left';
}

function drawScene(ctx, state, clouds) {
  const { world, ui, screen } = state;
  ctx.save();
  if (world.shake > 0.5) {
    // Deterministic shake: a wobble from the world's own clock, never Math.random,
    // so a staged screenshot is the same frame every time.
    const wob = world.shake;
    ctx.translate(Math.sin(world.time * 91.7) * wob * 0.5, Math.cos(world.time * 83.3) * wob * 0.5);
  }
  drawSky(ctx, world.time);
  for (const c of clouds) {
    const x = ((c.x + world.time * c.v) % (VIEW.width + 160)) - 80;
    drawCloud(ctx, x, c.y, c.s);
  }
  drawHills(ctx);
  drawGround(ctx, world);
  if (world.star) {
    drawStarShape(ctx, world.star.x, world.star.y, world.star.r, Math.sin(world.time * 0.8) * 0.15, COLORS.star);
  }
  if (world.flag) drawFlag(ctx, world.flag, world.time);
  for (const b of world.bodies) {
    // Bolted planks are static (so they hold the deck) but they are still
    // player-placed parts and must be drawn; only true terrain statics
    // (which live in world.statics and are drawn by drawGround) are skipped.
    if (b.static && !b.bolted) continue;
    drawBody(ctx, b, world.time);
  }
  drawJoints(ctx, world);
  drawParticles(ctx, world);
  drawGhost(ctx, ui);
  drawDragLine(ctx, ui);
  ctx.restore();
  drawToolbar(ctx, ui);
  drawHintBar(ctx, ui);
  if (screen === SCREEN_TITLE) drawTitle(ctx, ui);
  if (world.won) drawWinBanner(ctx, ui);
}
