import { W, H, R, CUSHION as J } from './constants.js';

// Géométrie des poches : C = recul des bandes aux poches de coin,
// M = demi-ouverture des poches du milieu.
const C = 72;
const M = 62;

// Chaque bande est un polygone de 4 points : mâchoire, nez de bande (2 points), mâchoire.
export const CUSHIONS = (() => {
  const top = [
    { x: C - J, y: -J }, { x: C, y: 0 },
    { x: W / 2 - M, y: 0 }, { x: W / 2 - M + 8, y: -J },
  ];
  const left = [
    { x: -J, y: C - J }, { x: 0, y: C },
    { x: 0, y: H - C }, { x: -J, y: H - C + J },
  ];
  const mx = (p) => ({ x: W - p.x, y: p.y });
  const my = (p) => ({ x: p.x, y: H - p.y });
  return [
    top,
    top.map(mx).reverse(),
    top.map(my).reverse(),
    top.map(mx).map(my),
    left,
    left.map(mx).reverse(),
  ];
})();

export const SEGMENTS = CUSHIONS.flatMap((poly) =>
  [[poly[0], poly[1]], [poly[1], poly[2]], [poly[2], poly[3]]].map(([a, b]) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    return { a, dx, dy, len2: dx * dx + dy * dy };
  })
);

// r = rayon de capture (le centre de la bille doit y entrer), draw = rayon affiché.
export const POCKETS = [
  { x: -20, y: -20, r: 55, draw: 58 },
  { x: W / 2, y: -40, r: 46, draw: 52 },
  { x: W + 20, y: -20, r: 55, draw: 58 },
  { x: -20, y: H + 20, r: 55, draw: 58 },
  { x: W / 2, y: H + 40, r: 46, draw: 52 },
  { x: W + 20, y: H + 20, r: 55, draw: 58 },
];

export const PHYS = {
  decel: 200,       // décélération de roulement (mm/s²)
  drag: 0.32,       // frottement proportionnel à la vitesse (1/s)
  ballE: 0.94,      // restitution bille/bille
  cushionE: 0.75,   // restitution bille/bande
  spinFactor: 0.65, // intensité de l'effet haut/rétro au contact
  sideFactor: 0.45, // intensité de l'effet latéral sur les bandes
  stop: 5,          // vitesse sous laquelle une bille s'arrête (mm/s)
};

export const MAX_SPEED = 7200; // mm/s pour une puissance de 100 %

/** Frappe la blanche : angle (rad), puissance 0..1, effet vertical et latéral -1..1. */
export function strike(cue, aim, power, spinV = 0, spinS = 0) {
  const speed = MAX_SPEED * Math.pow(power, 1.6);
  cue.vx = Math.cos(aim) * speed;
  cue.vy = Math.sin(aim) * speed;
  cue.spinV = spinV;
  cue.spinS = spinS;
  cue.spinUsed = false;
}

function pot(b, shot) {
  b.potted = true;
  b.vx = b.vy = 0;
  if (shot) {
    shot.potted.push(b);
    if (b.kind === 'cue') shot.cuePotted = true;
  }
}

function collideBalls(a, b, shot) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const min = 2 * R;
  if (d2 >= min * min || d2 === 0) return;
  const d = Math.sqrt(d2);
  const nx = dx / d, ny = dy / d;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;

  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return; // les billes s'éloignent déjà

  const cue = a.kind === 'cue' ? a : b.kind === 'cue' ? b : null;
  const before = cue ? { vx: cue.vx, vy: cue.vy } : null;

  const j = ((1 + PHYS.ballE) / 2) * rel;
  a.vx -= j * nx; a.vy -= j * ny;
  b.vx += j * nx; b.vy += j * ny;

  if (cue) {
    if (shot && !shot.firstHit) shot.firstHit = cue === a ? b : a;
    // Effet haut (suivi) ou rétro : appliqué lors du premier contact.
    if (!cue.spinUsed) {
      cue.vx += before.vx * cue.spinV * PHYS.spinFactor;
      cue.vy += before.vy * cue.spinV * PHYS.spinFactor;
      cue.spinUsed = true;
    }
  }
}

function collideCushions(b) {
  for (const s of SEGMENTS) {
    let t = ((b.x - s.a.x) * s.dx + (b.y - s.a.y) * s.dy) / s.len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = s.a.x + t * s.dx, qy = s.a.y + t * s.dy;
    const dx = b.x - qx, dy = b.y - qy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R || d2 === 0) continue;
    const d = Math.sqrt(d2);
    const nx = dx / d, ny = dy / d;
    b.x += nx * (R - d);
    b.y += ny * (R - d);
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + PHYS.cushionE) * vn * nx;
      b.vy -= (1 + PHYS.cushionE) * vn * ny;
      if (b.spinS) {
        // L'effet latéral modifie l'angle de sortie de la bande.
        const k = b.spinS * -vn * PHYS.sideFactor;
        b.vx += -ny * k;
        b.vy += nx * k;
        b.spinS *= 0.5;
      }
    }
  }
}

function checkPockets(b, shot) {
  for (const p of POCKETS) {
    const dx = b.x - p.x, dy = b.y - p.y;
    if (dx * dx + dy * dy < p.r * p.r) { pot(b, shot); return; }
  }
  // Sécurité : une bille sortie de la surface est considérée empochée.
  const m = 2.5 * R;
  if (b.x < -m || b.x > W + m || b.y < -m || b.y > H + m) pot(b, shot);
}

function applyFriction(b, h) {
  const sp = Math.hypot(b.vx, b.vy);
  if (sp === 0) return;
  const ns = sp - (PHYS.decel + PHYS.drag * sp) * h;
  if (ns < PHYS.stop) { b.vx = b.vy = 0; return; }
  const f = ns / sp;
  b.vx *= f; b.vy *= f;
  if (b.kind === 'cue') {
    b.spinV *= 1 - 0.4 * h;
    b.spinS *= 1 - 0.3 * h;
  }
}

/**
 * Fait avancer la simulation de dt secondes.
 * Renvoie true tant qu'au moins une bille est en mouvement.
 */
export function step(balls, dt, shot) {
  const act = balls.filter((b) => !b.potted);
  let maxV = 0;
  for (const b of act) maxV = Math.max(maxV, Math.hypot(b.vx, b.vy));
  if (maxV === 0) return false;

  // Sous-pas pour qu'une bille ne parcoure jamais plus d'un tiers de rayon par pas.
  const n = Math.min(60, Math.max(1, Math.ceil((maxV * dt) / (R * 0.35))));
  const h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const b of act) {
      if (b.potted) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
    }
    for (let i = 0; i < act.length; i++) {
      if (act[i].potted) continue;
      for (let k = i + 1; k < act.length; k++) {
        if (!act[k].potted) collideBalls(act[i], act[k], shot);
      }
    }
    for (const b of act) {
      if (b.potted) continue;
      collideCushions(b);
      checkPockets(b, shot);
      applyFriction(b, h);
    }
  }
  return act.some((b) => !b.potted && (b.vx !== 0 || b.vy !== 0));
}

/** Lance un rayon depuis la blanche pour la ligne de visée. */
export function predict(balls, cue, angle) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let best = Infinity, hit = null;
  for (const b of balls) {
    if (b === cue || b.potted) continue;
    const fx = cue.x - b.x, fy = cue.y - b.y;
    const B = fx * dx + fy * dy;
    const Cc = fx * fx + fy * fy - 4 * R * R;
    const disc = B * B - Cc;
    if (disc < 0) continue;
    const t = -B - Math.sqrt(disc);
    if (t > 0 && t < best) { best = t; hit = b; }
  }
  const tx = dx > 0 ? (W - R - cue.x) / dx : dx < 0 ? (R - cue.x) / dx : Infinity;
  const ty = dy > 0 ? (H - R - cue.y) / dy : dy < 0 ? (R - cue.y) / dy : Infinity;
  const tWall = Math.max(0, Math.min(tx, ty));
  if (hit && best < tWall) {
    return { t: best, ball: hit, x: cue.x + dx * best, y: cue.y + dy * best };
  }
  return { t: tWall, ball: null, x: cue.x + dx * tWall, y: cue.y + dy * tWall };
}
