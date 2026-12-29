'use strict';

/* =========================================================================
 * 3. CONSTANTS, AUTOMATIC-SUN SIMULATION (120 HZ) & LAYERED BFS SOLVER
 * ========================================================================= */
const STAGE_W = 16.0;
const STAGE_H = 9.15;
const WORLD_W = 16.0;
const WORLD_H = 9.0;
const EDGE_MARGIN = 0.3;
const SIM_HZ = 120;
const SIM_DT = 1 / SIM_HZ;
const WALK_SPEED = 3.0;
const GRACE_TIME = 0.35;
const SHATTER_TIME = 0.65;
const WIN_DURATION = 4.0;

const PALETTE_RGB = {
  0: [0.043, 0.047, 0.078],
  1: [0.118, 0.247, 0.878],
  2: [0.059, 0.663, 0.345],
  3: [0.122, 0.722, 0.820],
  4: [0.831, 0.078, 0.165],
  5: [0.631, 0.169, 0.839],
  6: [1.000, 0.690, 0.122],
  7: [1.000, 0.937, 0.816],
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/* Her own window: a narrow light left of the great ones, clear of their stonework.
 * She stands in it life-size; feet, spring and top are heights above the floor. */
function herWindow(level) {
  const first = Math.min(8, ...(level.panels[0] ? level.panels[0].regions.flatMap(r => r.poly.map(([u]) => u)) : []));
  return { x: clamp(Math.min(level.goal.x, first - 1.55), 1.55, 2.35), half: 0.55, feet: 1.62, spring: 3.28, top: 4.24 };
}

function sunArcPoint(t) {
  const u = 1 - t;
  return [
    u * u * 3.4 + 2 * u * t * 8.0 + t * t * 12.6,
    u * u * 1.55 + 2 * u * t * 0.1 + t * t * 1.55,
  ];
}

function createSim(level, initialT, dayDuration = 28) {
  const t = clamp(initialT !== undefined ? initialT : level.sun0, 0, 1);
  return {
    level,
    dayDuration,
    x: level.start.x,
    y: level.start.y,
    color: level.start.mask,
    t,
    checkpoint: { x: level.start.x, y: level.start.y, mask: level.start.mask },
    dangerTime: 0,
    shatterTime: 0,
    shatterOrigin: { x: level.start.x, y: level.start.y },
    won: false,
    winTime: 0,
    winStartT: t,
    winOrigin: { x: level.start.x, y: level.start.y },
    sunsetFailed: false,
    sunsetTime: 0,
    facing: -1,
    yaw: -Math.PI * 0.5,
    walkPhase: 0,
    moving: false,
    jumpHeight: 0,
    jumpVel: 0,
    jumpSpin: 0,
    cornerJumpCooldown: 0,
    underLight: lightAt(level, level.start.x, level.start.y, t),
    justKilned: false,
    justShattered: false,
    justWon: false,
    justSunset: false,
    justJumped: false,
    wasDanger: false,
  };
}

function triggerStatueJump(s) {
  if (s.shatterTime > 0 || s.won || s.sunsetFailed) return false;
  s.jumpVel = 5.6;
  s.jumpSpin = Math.PI * 2.0;
  s.justJumped = true;
  return true;
}

function stepSim(s, input) {
  s.justKilned = false;
  s.justShattered = false;
  s.justWon = false;
  s.justSunset = false;
  s.justJumped = false;

  if (s.cornerJumpCooldown > 0) s.cornerJumpCooldown -= SIM_DT;

  // Update playful Easter egg jump arc
  if (s.jumpHeight > 0 || s.jumpVel !== 0) {
    s.jumpHeight += s.jumpVel * SIM_DT;
    s.jumpVel -= 15.5 * SIM_DT;
    s.jumpSpin = Math.max(0, s.jumpSpin - SIM_DT * 8.6);
    if (s.jumpHeight <= 0) {
      s.jumpHeight = 0;
      s.jumpVel = 0;
      s.jumpSpin = 0;
    }
  }

  if (s.won) {
    s.winTime += SIM_DT;
    if (s.winTime > 1.1) {
      const sweep = clamp((s.winTime - 1.1) / 2.2, 0, 1);
      const ease = sweep * sweep * (3 - 2 * sweep);
      const targetT = s.winStartT < 0.5 ? 0.92 : 0.12;
      s.t = s.winStartT + (targetT - s.winStartT) * ease;
    }
    return;
  }

  if (s.sunsetFailed) {
    s.sunsetTime += SIM_DT;
    s.moving = false;
    return;
  }

  // Automatic sun advances steadily from dawn (0) to dusk (1)
  s.t += SIM_DT / s.dayDuration;
  if (s.t >= 1.0) {
    s.t = 1.0;
    s.sunsetFailed = true;
    s.sunsetTime = 0;
    s.justSunset = true;
    s.moving = false;
    return;
  }

  if (s.shatterTime > 0) {
    s.shatterTime -= SIM_DT;
    s.moving = false;
    if (s.shatterTime <= 0) {
      s.shatterTime = 0;
      s.dangerTime = 0;
      s.x = s.checkpoint.x;
      s.y = s.checkpoint.y;
      s.color = s.checkpoint.mask;
      s.underLight = lightAt(s.level, s.x, s.y, s.t);
    }
    return;
  }

  let vx = input.vx;
  let vy = input.vy;
  const mag = Math.hypot(vx, vy);
  if (mag > 1) { vx /= mag; vy /= mag; }
  s.moving = mag > 0.02;
  // Furniture and the edge of the floor hold her back; her steps keep to the way she really makes
  const fromX = s.x, fromY = s.y;
  [s.x, s.y] = besideThings(s.level, s.x + vx * WALK_SPEED * SIM_DT, s.y + vy * WALK_SPEED * SIM_DT);
  s.x = clamp(s.x, EDGE_MARGIN, WORLD_W - EDGE_MARGIN);
  s.y = clamp(s.y, EDGE_MARGIN, WORLD_H - EDGE_MARGIN);
  if (s.moving) {
    const made = Math.min(1, Math.hypot(s.x - fromX, s.y - fromY) / (WALK_SPEED * SIM_DT));
    s.walkPhase += SIM_DT * 8.2 * made;
    if (Math.abs(vx) > 0.02) s.facing = vx > 0 ? 1 : -1;
    const targetYaw = Math.atan2(vx, vy);
    let diff = targetYaw - s.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    s.yaw += diff * Math.min(1, SIM_DT * 12);
    if (made < 0.12) s.moving = false;           // up against something: she stands, facing it
  }

  // Easter egg: walking right onto the far-right bottom corner brick makes her jump!
  if (s.x >= WORLD_W - 0.85 && s.y >= WORLD_H - 0.85 && s.jumpHeight === 0 && s.cornerJumpCooldown <= 0) {
    triggerStatueJump(s);
    s.cornerJumpCooldown = 1.1;
  }

  if (input.useKiln) {
    for (const k of s.level.kilns) {
      const dx = s.x - k.x, dy = s.y - k.y;
      if (dx * dx + dy * dy <= k.r * k.r && s.color !== k.mask) {
        s.color = k.mask;
        s.justKilned = true;
        break;
      }
    }
  }

  for (const c of s.level.candles) {
    const dx = s.x - c.x, dy = s.y - c.y;
    if (dx * dx + dy * dy <= c.r * c.r) {
      s.checkpoint = { x: c.x, y: c.y, mask: s.color };
      break;
    }
  }

  const g = s.level.goal;
  const gdx = s.x - g.x, gdy = s.y - g.y;
  if (gdx * gdx + gdy * gdy <= g.r * g.r && s.color === g.mask) {
    s.won = true;
    s.justWon = true;
    s.winTime = 0;
    s.winStartT = s.t;
    s.winOrigin = { x: s.x, y: s.y };
    s.dangerTime = 0;
    s.underLight = lightAt(s.level, s.x, s.y, s.t);
    return;
  }

  const light = lightAt(s.level, s.x, s.y, s.t);
  s.underLight = light;
  if (supports(light, s.color)) {
    s.dangerTime = Math.max(0, s.dangerTime - SIM_DT * 2.5);
    s.wasDanger = false;
  } else {
    s.dangerTime += SIM_DT;
    if (s.dangerTime >= GRACE_TIME) {
      s.shatterOrigin = { x: s.x, y: s.y };
      s.shatterTime = SHATTER_TIME;
      s.dangerTime = GRACE_TIME;
      s.justShattered = true;
    }
  }
}

function smoothstepJS(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
