import { W, H, R, BAULK_X, D_RADIUS, BALLS, COLOUR_ORDER, SPOTS } from './constants.js';
import { step } from './physics.js';
import { evaluateShot, remainingPoints, ballOnLabel, value } from './rules.js';
import { Renderer } from './renderer.js';

const MAX_SPEED = 5200; // mm/s pour une puissance de 100 %

const $ = (id) => document.getElementById(id);
const canvas = $('table');
const wrap = $('tableWrap');
const renderer = new Renderer(canvas);

const players = [
  { score: 0, frames: 0, highBreak: 0 },
  { score: 0, frames: 0, highBreak: 0 },
];
const game = {
  current: 0,
  breaker: 0,
  ballOn: 'red',
  breakPts: 0,
  mode: 'placing',   // placing | aiming | moving | over
  cueInHand: true,
  foulBy: null,      // joueur fautif pouvant être forcé à rejouer
};
const input = { aim: 0, power: 0, dragging: false, down: null, moved: false, spinX: 0, spinY: 0 };
let balls = [];
let cue = null;
let shot = null;

// ---------------------------------------------------------------- billes

function makeBall(kind, x, y) {
  return { kind, x, y, vx: 0, vy: 0, potted: false, spinV: 0, spinS: 0, spinUsed: true };
}

function rackBalls() {
  balls = [];
  cue = makeBall('cue', BAULK_X - 120, H / 2 + 140);
  balls.push(cue);
  for (const k of COLOUR_ORDER) balls.push(makeBall(k, SPOTS[k].x, SPOTS[k].y));
  const apexX = SPOTS.pink.x + 2 * R + 3;
  const gap = 2 * R + 0.4;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      balls.push(makeBall('red', apexX + row * gap * (Math.sqrt(3) / 2), H / 2 + (i - row / 2) * gap));
    }
  }
}

const redsLeft = () => balls.filter((b) => b.kind === 'red' && !b.potted).length;

function isFree(x, y, self) {
  return balls.every((b) => b === self || b.potted || Math.hypot(b.x - x, b.y - y) >= 2 * R + 0.5);
}

/** Replace une couleur sur sa mouche (ou la plus haute disponible, sinon derrière). */
function respot(kind) {
  const b = balls.find((x) => x.kind === kind);
  if (!b || !b.potted) return;
  const place = (x, y) => {
    if (!isFree(x, y, b)) return false;
    Object.assign(b, { x, y, vx: 0, vy: 0, potted: false });
    return true;
  };
  const own = SPOTS[kind];
  if (place(own.x, own.y)) return;
  for (const k of [...COLOUR_ORDER].reverse()) if (place(SPOTS[k].x, SPOTS[k].y)) return;
  for (let x = own.x; x <= W - R; x += 1) if (place(x, own.y)) return;
  for (let x = own.x; x >= R; x -= 1) if (place(x, own.y)) return;
}

function clampToD(p) {
  let x = Math.min(p.x, BAULK_X), y = p.y;
  const dx = x - BAULK_X, dy = y - H / 2;
  const d = Math.hypot(dx, dy);
  if (d > D_RADIUS) { x = BAULK_X + (dx / d) * D_RADIUS; y = H / 2 + (dy / d) * D_RADIUS; }
  return { x, y };
}

function startPlacing() {
  game.mode = 'placing';
  game.cueInHand = true;
  cue.potted = false;
  cue.vx = cue.vy = 0;
  const candidates = [
    { x: BAULK_X - 120, y: H / 2 + 140 }, { x: BAULK_X - 120, y: H / 2 - 140 },
    { x: BAULK_X - 200, y: H / 2 }, { x: BAULK_X - 60, y: H / 2 + 60 },
  ];
  const p = candidates.find((c) => isFree(c.x, c.y, cue)) || candidates[0];
  cue.x = p.x; cue.y = p.y;
}

function moveCueTo(p) {
  const c = clampToD(p);
  cue.x = c.x; cue.y = c.y;
}

// ---------------------------------------------------------------- partie

const nameOf = (i) =>
  document.querySelector(`.player[data-i="${i}"] .name`).textContent.trim() || `Joueur ${i + 1}`;

function setMessage(html, kind = '') {
  const el = $('message');
  el.innerHTML = html;
  el.className = `message ${kind}`;
}

function newFrame() {
  rackBalls();
  players.forEach((p) => (p.score = 0));
  Object.assign(game, { current: game.breaker, ballOn: 'red', breakPts: 0, foulBy: null });
  startPlacing();
  setMessage(`<b>${nameOf(game.current)}</b> casse. Placez la blanche dans le D.`);
  updateHUD();
}

function newMatch() {
  players.forEach((p) => { p.frames = 0; p.highBreak = 0; });
  game.breaker = 0;
  newFrame();
}

function shoot(power) {
  const speed = MAX_SPEED * Math.pow(power, 1.4);
  cue.vx = Math.cos(input.aim) * speed;
  cue.vy = Math.sin(input.aim) * speed;
  cue.spinV = input.spinY;
  cue.spinS = input.spinX;
  cue.spinUsed = false;
  shot = { firstHit: null, potted: [], cuePotted: false };
  game.mode = 'moving';
  game.cueInHand = false;
  game.foulBy = null;
  input.power = 0;
  updateHUD();
}

function endBreak() {
  const p = players[game.current];
  p.highBreak = Math.max(p.highBreak, game.breakPts);
  game.breakPts = 0;
}

function endShot() {
  const me = game.current, other = 1 - me;
  const res = evaluateShot(game.ballOn, shot, redsLeft());

  if (res.foul) {
    players[other].score += res.foulValue;
    endBreak();
    game.current = other;
    game.foulBy = me;
    setMessage(
      `Faute de <b>${nameOf(me)}</b> (${res.reasons.join(', ')}) : ` +
      `<b>+${res.foulValue}</b> pour ${nameOf(other)}.`, 'foul');
  } else if (res.points > 0) {
    players[me].score += res.points;
    game.breakPts += res.points;
    const potted = shot.potted.filter((b) => b.kind !== 'cue').map((b) => BALLS[b.kind].name);
    setMessage(`${potted.join(', ')} empochée${potted.length > 1 ? 's' : ''} : <b>+${res.points}</b>. Série de ${game.breakPts}.`, 'good');
  } else {
    endBreak();
    game.current = other;
    setMessage(`Manqué. À <b>${nameOf(other)}</b> de jouer.`);
  }

  [...res.respot].sort((a, b) => value(b) - value(a)).forEach(respot);
  game.ballOn = res.nextBallOn;

  if (res.frameOver || game.ballOn === null) {
    endFrame();
  } else if (shot.cuePotted) {
    startPlacing();
  } else {
    game.mode = 'aiming';
  }
  updateHUD();
}

function endFrame() {
  endBreak();
  const [a, b] = players;
  if (a.score === b.score) {
    // Égalité : la noire est replacée et rejouée.
    respot('black');
    game.ballOn = 'black';
    game.foulBy = null;
    startPlacing();
    setMessage(`Égalité ! La noire est replacée. <b>${nameOf(game.current)}</b> joue avec la blanche en main.`);
    return;
  }
  const w = a.score > b.score ? 0 : 1;
  players[w].frames += 1;
  game.mode = 'over';
  game.foulBy = null;
  game.breaker = 1 - game.breaker;
  setMessage(`🏆 <b>${nameOf(w)}</b> remporte la manche ${players[w].score} à ${players[1 - w].score} !`, 'good');
}

// ---------------------------------------------------------------- interface

const els = {
  replay: $('replayBtn'),
  moveCue: $('moveCueBtn'),
  newFrame: $('newFrameBtn'),
  powerFill: $('powerFill'),
};

function updateHUD() {
  players.forEach((p, i) => {
    const el = document.querySelector(`.player[data-i="${i}"]`);
    el.querySelector('.score').textContent = p.score;
    el.querySelector('.frames').textContent = p.frames;
    el.querySelector('.high').textContent = p.highBreak;
    el.classList.toggle('active', i === game.current && game.mode !== 'over');
  });
  const on = game.ballOn;
  $('ballOn').textContent = on ? ballOnLabel(on) : '—';
  const sw = $('ballOnSwatch');
  sw.style.background = on === 'colour'
    ? 'conic-gradient(#f3cf1c 0 60deg,#0b5f30 0 120deg,#7b4419 0 180deg,#1d4fc9 0 240deg,#f294b5 0 300deg,#161616 0)'
    : on ? BALLS[on].color : 'transparent';
  $('break').textContent = game.breakPts;
  const rem = on ? remainingPoints(redsLeft(), on) : 0;
  $('remaining').textContent = rem;
  const lead = players[1 - game.current].score - players[game.current].score;
  $('snookers').hidden = !(game.mode !== 'over' && lead > rem);

  els.replay.hidden = game.foulBy === null;
  if (game.foulBy !== null) els.replay.textContent = `Faire rejouer ${nameOf(game.foulBy)}`;
  els.moveCue.hidden = !(game.cueInHand && game.mode === 'aiming');
  els.newFrame.textContent = game.mode === 'over' ? 'Manche suivante' : 'Recommencer la manche';
}

els.replay.addEventListener('click', () => {
  if (game.foulBy === null) return;
  game.current = game.foulBy;
  game.foulBy = null;
  setMessage(`<b>${nameOf(game.current)}</b> doit rejouer.`);
  updateHUD();
});
els.moveCue.addEventListener('click', () => {
  if (game.cueInHand && game.mode === 'aiming') { game.mode = 'placing'; updateHUD(); }
});
els.newFrame.addEventListener('click', newFrame);
$('newMatchBtn').addEventListener('click', () => {
  if (game.mode === 'over' || confirm('Commencer un nouveau match ? Les scores seront remis à zéro.')) newMatch();
});
document.querySelectorAll('.player .name').forEach((el) => {
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
});

// Pointeur : survol = visée, glisser = puissance, relâcher = tir.
canvas.addEventListener('pointerdown', (e) => {
  if (game.mode !== 'aiming' && game.mode !== 'placing') return;
  canvas.setPointerCapture(e.pointerId);
  input.dragging = true;
  input.down = { x: e.clientX, y: e.clientY };
  input.moved = false;
  if (game.mode === 'placing') moveCueTo(renderer.toTable(e));
});

canvas.addEventListener('pointermove', (e) => {
  const p = renderer.toTable(e);
  if (game.mode === 'placing') {
    if (e.pointerType === 'mouse' || input.dragging) moveCueTo(p);
    return;
  }
  if (game.mode !== 'aiming') return;
  if (input.dragging) {
    const d = Math.hypot(e.clientX - input.down.x, e.clientY - input.down.y);
    if (d > 8) input.moved = true;
    if (input.moved) input.power = Math.min(1, d / (canvas.clientWidth * 0.3));
  } else if (e.pointerType === 'mouse') {
    input.aim = Math.atan2(p.y - cue.y, p.x - cue.x);
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (!input.dragging) return;
  input.dragging = false;
  const p = renderer.toTable(e);
  if (game.mode === 'placing') {
    moveCueTo(p);
    if (isFree(cue.x, cue.y, cue)) {
      game.mode = 'aiming';
      updateHUD();
    }
    return;
  }
  if (game.mode !== 'aiming') return;
  if (input.moved && input.power > 0.02) {
    shoot(input.power);
  } else {
    input.aim = Math.atan2(p.y - cue.y, p.x - cue.x);
    input.power = 0;
  }
});

canvas.addEventListener('pointercancel', () => { input.dragging = false; input.power = 0; });

window.addEventListener('keydown', (e) => {
  if (e.target.isContentEditable || game.mode !== 'aiming') return;
  const stepAngle = ((e.shiftKey ? 1 : 0.1) * Math.PI) / 180;
  switch (e.key) {
    case 'ArrowLeft': input.aim -= stepAngle; break;
    case 'ArrowRight': input.aim += stepAngle; break;
    case 'ArrowUp': input.power = Math.min(1, input.power + 0.05); break;
    case 'ArrowDown': input.power = Math.max(0, input.power - 0.05); break;
    case ' ':
    case 'Enter':
      if (input.power > 0.02) shoot(input.power);
      break;
    default: return;
  }
  e.preventDefault();
});

// Sélecteur d'effet : point d'impact sur la blanche.
const spinEl = $('spin'), spinDot = $('spinDot');
function setSpin(x, y) {
  const d = Math.hypot(x, y);
  if (d > 0.8) { x = (x / d) * 0.8; y = (y / d) * 0.8; }
  input.spinX = x;
  input.spinY = -y;
  spinDot.style.left = `${50 + x * 50}%`;
  spinDot.style.top = `${50 + y * 50}%`;
}
function spinFromEvent(e) {
  const r = spinEl.getBoundingClientRect();
  setSpin((e.clientX - r.left - r.width / 2) / (r.width / 2), (e.clientY - r.top - r.height / 2) / (r.height / 2));
}
spinEl.addEventListener('pointerdown', (e) => { spinEl.setPointerCapture(e.pointerId); spinFromEvent(e); });
spinEl.addEventListener('pointermove', (e) => { if (e.buttons) spinFromEvent(e); });
spinEl.addEventListener('dblclick', () => setSpin(0, 0));
$('spinReset').addEventListener('click', () => setSpin(0, 0));

// ---------------------------------------------------------------- boucle

function resize() {
  const narrow = window.matchMedia('(max-width: 900px)').matches;
  const availH = narrow ? window.innerHeight * 0.75 : wrap.clientHeight;
  renderer.resize(wrap.clientWidth, availH);
}
new ResizeObserver(resize).observe(wrap);
window.addEventListener('resize', resize);

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  if (game.mode === 'moving' && !step(balls, dt, shot)) endShot();
  renderer.draw({
    balls, cue, mode: game.mode, aim: input.aim, power: input.power,
    ballOn: game.ballOn, placingValid: isFree(cue.x, cue.y, cue),
  });
  els.powerFill.style.width = `${Math.round(input.power * 100)}%`;
  requestAnimationFrame(loop);
}

newMatch();
resize();
requestAnimationFrame(loop);
