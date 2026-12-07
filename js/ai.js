import { W, H, R, BAULK_X, D_RADIUS } from './constants.js';
import { step, strike } from './physics.js';
import { evaluateShot, isBallOn } from './rules.js';

// Points visés à l'entrée de chaque poche.
const AIM_POINTS = [
  { x: 14, y: 14, middle: false }, { x: W / 2, y: -6, middle: true }, { x: W - 14, y: 14, middle: false },
  { x: 14, y: H - 14, middle: false }, { x: W / 2, y: H + 6, middle: true }, { x: W - 14, y: H - 14, middle: false },
];

export const LEVELS = {
  easy:   { aimNoise: 0.02,   powerNoise: 0.12, targets: 4,  powers: [0.4, 0.6],                    spins: [0],             budget: 150, position: false },
  medium: { aimNoise: 0.008,  powerNoise: 0.06, targets: 6,  powers: [0.35, 0.5, 0.7, 0.9],         spins: [0, -0.5, 0.5],  budget: 300, position: true },
  hard:   { aimNoise: 0.0025, powerNoise: 0.03, targets: 10, powers: [0.3, 0.42, 0.55, 0.7, 0.9],   spins: [0, -0.6, 0.6],  budget: 450, position: true },
};

function gauss() {
  const u = 1 - Math.random(), v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Vrai si une bille (hors exclues) gêne le trajet d'une bille de A vers B. */
function blocked(bs, ax, ay, bx, by, exclude) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  if (L2 === 0) return false;
  const min = 2 * R - 1;
  for (const b of bs) {
    if (b.potted || exclude.includes(b)) continue;
    let t = ((b.x - ax) * dx + (b.y - ay) * dy) / L2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + t * dx - b.x, py = ay + t * dy - b.y;
    if (px * px + py * py < min * min) return true;
  }
  return false;
}

/** Liste les empochages possibles, avec une note de facilité entre 0 et 1. */
function potOptions(bs, cue, ballOn) {
  const out = [];
  if (!ballOn) return out;
  for (const t of bs) {
    if (t.potted || !isBallOn(t.kind, ballOn)) continue;
    for (const p of AIM_POINTS) {
      const ex = p.x - t.x, ey = p.y - t.y;
      const dTP = Math.hypot(ex, ey);
      const ux = ex / dTP, uy = ey / dTP;
      if (p.middle && Math.abs(uy) < 0.55) continue; // angle trop fermé pour une poche du milieu
      const gx = t.x - ux * 2 * R, gy = t.y - uy * 2 * R;
      if (gx < R || gx > W - R || gy < R || gy > H - R) continue;
      const vx = gx - cue.x, vy = gy - cue.y;
      const dCG = Math.hypot(vx, vy);
      if (dCG < 1) continue;
      const cos = (vx * ux + vy * uy) / dCG;
      if (cos < 0.25) continue;
      if (blocked(bs, cue.x, cue.y, gx, gy, [cue, t])) continue;
      if (blocked(bs, t.x, t.y, p.x, p.y, [t])) continue;
      const ease = (cos * cos) / (1 + dCG / 3000 + dTP / 2000);
      out.push({ target: t, aim: Math.atan2(vy, vx), ease });
    }
  }
  return out;
}

const bestEase = (opts) => opts.reduce((m, o) => Math.max(m, o.ease), 0);

function simulate(balls, aim, power, spinV) {
  const bs = balls.map((b) => ({ ...b }));
  const cue = bs.find((b) => b.kind === 'cue');
  strike(cue, aim, power, spinV, 0);
  const shot = { firstHit: null, potted: [], cuePotted: false };
  for (let i = 0; i < 3000 && step(bs, 1 / 30, shot); i++);
  return { bs, cue, shot };
}

function scoreOutcome(sim, ballOn, lead, level) {
  const reds = sim.bs.filter((b) => b.kind === 'red' && !b.potted).length;
  const res = evaluateShot(ballOn, sim.shot, reds);
  if (res.foul) return -50 - res.foulValue * 10;
  if (res.points > 0) {
    if (res.frameOver) {
      const final = lead + res.points;
      return final > 0 ? 10000 : final === 0 ? 50 : -500;
    }
    let s = 100 + res.points * 4;
    if (level.position) s += 80 * bestEase(potOptions(sim.bs, sim.cue, res.nextBallOn));
    return s;
  }
  // Coup légal sans empochage : on cherche à laisser l'adversaire sans solution.
  return 10 - 120 * bestEase(potOptions(sim.bs, sim.cue, res.nextBallOn));
}

/**
 * Choisit un coup pour l'ordinateur.
 * @param lead avance de l'ordinateur au score (négative s'il est mené)
 * @returns { aim, power, spinV, spinS }
 */
export function planShot(balls, cue, ballOn, levelKey, lead) {
  const L = LEVELS[levelKey];
  const t0 = performance.now();
  const elapsed = () => performance.now() - t0;
  let best = null;
  const consider = (aim, power, spinV) => {
    const sc = scoreOutcome(simulate(balls, aim, power, spinV), ballOn, lead, L);
    if (!best || sc > best.score) best = { aim, power, spinV, spinS: 0, score: sc };
  };

  // 1. Tentatives d'empochage, des plus faciles aux plus difficiles.
  const opts = potOptions(balls, cue, ballOn).sort((a, b) => b.ease - a.ease).slice(0, L.targets);
  outer: for (const o of opts) {
    for (const p of L.powers) {
      for (const s of L.spins) {
        if (elapsed() > L.budget) break outer;
        consider(o.aim, p, s);
      }
    }
  }

  // 2. Sans empochage probable : coup de sécurité.
  if (!best || best.score < 100) {
    const targets = balls
      .filter((b) => !b.potted && isBallOn(b.kind, ballOn))
      .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y))
      .slice(0, 6);
    safety: for (const t of targets) {
      const d = Math.hypot(t.x - cue.x, t.y - cue.y);
      const base = Math.atan2(t.y - cue.y, t.x - cue.x);
      for (const off of [-0.85, -0.55, -0.25, 0, 0.25, 0.55, 0.85]) {
        const aim = base + Math.asin(Math.max(-1, Math.min(1, (off * 2 * R) / d)));
        for (const p of [0.22, 0.35, 0.55]) {
          if (elapsed() > L.budget * 2) break safety;
          consider(aim, p, 0);
        }
      }
    }
  }

  // 3. Toujours en faute (bille gênante, snooker) : on balaie tous les angles pour sortir par les bandes.
  if (!best || best.score < 0) {
    escape: for (const p of [0.5, 0.75, 0.35]) {
      for (let a = 0; a < 360; a += 4) {
        if (elapsed() > L.budget * 4) break escape;
        consider((a * Math.PI) / 180, p, 0);
      }
    }
  }

  if (!best) {
    const t = balls.find((b) => !b.potted && isBallOn(b.kind, ballOn)) || balls.find((b) => b !== cue && !b.potted);
    best = { aim: Math.atan2(t.y - cue.y, t.x - cue.x), power: 0.5, spinV: 0, spinS: 0 };
  }

  return {
    aim: best.aim + gauss() * L.aimNoise,
    power: Math.max(0.08, Math.min(1, best.power * (1 + gauss() * L.powerNoise))),
    spinV: best.spinV,
    spinS: 0,
  };
}

/** Choisit où poser la blanche dans le D (blanche en main). */
export function chooseCuePlacement(balls, cue, ballOn) {
  const free = (x, y) => balls.every((b) => b === cue || b.potted || Math.hypot(b.x - x, b.y - y) >= 2 * R + 1);
  let best = null;
  const saved = { x: cue.x, y: cue.y };
  for (const r of [40, 120, 200, 280]) {
    for (let a = Math.PI / 2; a <= (3 * Math.PI) / 2 + 1e-6; a += Math.PI / 8) {
      const x = BAULK_X + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r;
      if (!free(x, y)) continue;
      cue.x = x; cue.y = y;
      const e = bestEase(potOptions(balls, cue, ballOn));
      if (!best || e > best.e) best = { x, y, e };
    }
  }
  cue.x = saved.x; cue.y = saved.y;
  if (!best || best.e === 0) {
    // Rien à empocher (casse par exemple) : entre la marron et la jaune.
    const x = BAULK_X, y = H / 2 + D_RADIUS * 0.55;
    if (free(x, y)) return { x, y };
  }
  return best || { x: BAULK_X - 100, y: H / 2 };
}
