import { W, H, R, BAULK_X, D_RADIUS, BALLS, COLOUR_ORDER, SPOTS } from './constants.js';
import { step, strike } from './physics.js';
import { planShot, chooseCuePlacement } from './ai.js';
import { evaluateShot, remainingPoints, value } from './rules.js';
import { t, message, ballOnLabel, applyStatic, setLang, getLang, isDefaultName } from './i18n.js';
import { Renderer } from './renderer.js';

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

// Ordinateur (joueur 2) : niveau, jeton d'annulation et animation du coup.
const ai = { level: null, token: 0, busy: false, anim: null };
const isAITurn = () =>
  ai.level !== null && game.current === 1 && (game.mode === 'placing' || game.mode === 'aiming');
function cancelAI() {
  ai.token++;
  ai.busy = false;
  ai.anim = null;
}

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
  document.querySelector(`.player[data-i="${i}"] .name`).textContent.trim() || t('player.default', { n: i + 1 });

// Le dernier message est gardé sous forme de clé + paramètres pour être retraduit au changement de langue.
// Les joueurs y sont désignés par leur numéro (name, me, other) : leur nom est relu à chaque affichage.
let lastMessage = null;
function setMessage(key, params = {}, kind = '') {
  lastMessage = { key, params, kind };
  renderMessage();
}
function renderMessage() {
  if (!lastMessage) return;
  const el = $('message');
  const p = { ...lastMessage.params };
  for (const k of ['name', 'me', 'other']) if (typeof p[k] === 'number') p[k] = nameOf(p[k]);
  el.innerHTML = message(lastMessage.key, p);
  el.className = `message ${lastMessage.kind}`;
}

function newFrame() {
  cancelAI();
  input.power = 0;
  rackBalls();
  players.forEach((p) => (p.score = 0));
  Object.assign(game, { current: game.breaker, ballOn: 'red', breakPts: 0, foulBy: null });
  startPlacing();
  setMessage('msg.break', { name: game.current });
  updateHUD();
}

function newMatch() {
  players.forEach((p) => { p.frames = 0; p.highBreak = 0; });
  game.breaker = 0;
  newFrame();
}

function shoot(power, spinV = input.spinY, spinS = input.spinX) {
  strike(cue, input.aim, power, spinV, spinS);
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
    setMessage('msg.foul', { me, other, reasons: res.reasons, value: res.foulValue }, 'foul');
  } else if (res.points > 0) {
    players[me].score += res.points;
    game.breakPts += res.points;
    const kinds = shot.potted.filter((b) => b.kind !== 'cue').map((b) => b.kind);
    setMessage('msg.pot', { kinds, points: res.points, break: game.breakPts }, 'good');
  } else {
    endBreak();
    game.current = other;
    setMessage('msg.miss', { other });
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
    setMessage('msg.tie', { name: game.current });
    return;
  }
  const w = a.score > b.score ? 0 : 1;
  players[w].frames += 1;
  game.mode = 'over';
  game.foulBy = null;
  game.breaker = 1 - game.breaker;
  setMessage('msg.win', { name: w, a: players[w].score, b: players[1 - w].score }, 'good');
}

// ---------------------------------------------------------------- interface

const els = {
  view: $('viewBtn'),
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

  // Quand l'humain commet une faute, l'ordinateur joue sans le faire rejouer.
  els.replay.hidden = game.foulBy === null || (ai.level !== null && game.current === 1);
  if (game.foulBy !== null) els.replay.textContent = t('btn.replay', { name: nameOf(game.foulBy) });
  els.moveCue.hidden = !(game.cueInHand && game.mode === 'aiming') || isAITurn();
  $('aiStatus').hidden = !isAITurn();
  els.newFrame.textContent = t(game.mode === 'over' ? 'btn.nextFrame' : 'btn.restartFrame');
  els.view.textContent = t(view3dLoading ? 'btn.loading3d' : view === '3d' ? 'btn.viewTop' : 'btn.view3d');
}

els.replay.addEventListener('click', () => {
  if (game.foulBy === null) return;
  game.current = game.foulBy;
  game.foulBy = null;
  setMessage('msg.replay', { name: game.current });
  updateHUD();
});
els.moveCue.addEventListener('click', () => {
  if (isAITurn()) return;
  if (game.cueInHand && game.mode === 'aiming') { game.mode = 'placing'; updateHUD(); }
});
els.newFrame.addEventListener('click', newFrame);
$('newMatchBtn').addEventListener('click', () => {
  if (game.mode === 'over' || confirm(t('confirm.newMatch'))) newMatch();
});
document.querySelectorAll('.player .name').forEach((el) => {
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
});

// Pointeur : survol = visée, glisser = puissance, relâcher = tir.
canvas.addEventListener('pointerdown', (e) => {
  if (isAITurn()) return;
  if (game.mode !== 'aiming' && game.mode !== 'placing') return;
  canvas.setPointerCapture(e.pointerId);
  input.dragging = true;
  input.down = { x: e.clientX, y: e.clientY };
  input.moved = false;
  if (game.mode === 'placing') moveCueTo(renderer.toTable(e));
});

canvas.addEventListener('pointermove', (e) => {
  if (isAITurn()) return;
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

// ---------------------------------------------------------------- vue 3D

const canvas3d = $('table3d');
let view = '2d';
let view3dLoading = false;
let r3d = null; // chargé à la demande (Three.js vient d'un CDN)
const activeRenderer = () => (view === '3d' && r3d ? r3d : renderer);

async function setView(v) {
  if (v === '3d' && !r3d) {
    els.view.disabled = true;
    view3dLoading = true;
    updateHUD();
    try {
      const { Renderer3D } = await import('./view3d.js');
      r3d = new Renderer3D(canvas3d);
    } catch (err) {
      console.error(err);
      setMessage('msg.3dError', {}, 'foul');
      v = '2d';
    }
    els.view.disabled = false;
    view3dLoading = false;
  }
  view = v;
  canvas.hidden = view === '3d';
  canvas3d.hidden = view !== '3d';
  try { localStorage.setItem('snooker.view', view); } catch { /* stockage indisponible */ }
  resize();
  updateHUD();
}
els.view.addEventListener('click', () => {
  setView(view === '3d' ? '2d' : '3d').then(() => {
    if (view === '3d') {
      setMessage('msg.3dHelp');
    }
  });
});

// Glisser horizontalement : tourner autour de la blanche (et viser) ; verticalement : hauteur.
canvas3d.addEventListener('pointerdown', (e) => {
  if (!r3d) return;
  canvas3d.setPointerCapture(e.pointerId);
  input.dragging = true;
  input.moved = false;
  input.down = { x: e.clientX, y: e.clientY };
  input.last = { x: e.clientX, y: e.clientY };
  if (game.mode === 'placing' && !isAITurn()) moveCueTo(r3d.toTable(e));
});

canvas3d.addEventListener('pointermove', (e) => {
  if (!r3d) return;
  if (game.mode === 'placing') {
    if (!isAITurn() && (e.pointerType === 'mouse' || input.dragging)) moveCueTo(r3d.toTable(e));
    return;
  }
  if (!input.dragging) return;
  const dx = e.clientX - input.last.x, dy = e.clientY - input.last.y;
  input.last = { x: e.clientX, y: e.clientY };
  if (Math.hypot(e.clientX - input.down.x, e.clientY - input.down.y) > 4) input.moved = true;
  if (!isAITurn()) input.aim += dx * (e.shiftKey ? 0.0006 : 0.004);
  r3d.orbit(-dy * 0.005);
});

canvas3d.addEventListener('pointerup', (e) => {
  if (!r3d || !input.dragging) return;
  input.dragging = false;
  if (game.mode === 'placing' && !isAITurn()) {
    moveCueTo(r3d.toTable(e));
    if (isFree(cue.x, cue.y, cue)) {
      game.mode = 'aiming';
      updateHUD();
    }
  }
});
canvas3d.addEventListener('pointercancel', () => { input.dragging = false; });
canvas3d.addEventListener('wheel', (e) => {
  if (!r3d) return;
  e.preventDefault();
  r3d.zoom(Math.exp(e.deltaY * 0.001));
}, { passive: false });

// Barre de puissance : glisser pour doser, relâcher pour tirer (dans les deux vues).
const powerEl = $('power');
function powerFromEvent(e) {
  const r = powerEl.getBoundingClientRect();
  input.power = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
}
powerEl.addEventListener('pointerdown', (e) => {
  if (game.mode !== 'aiming' || isAITurn()) return;
  powerEl.setPointerCapture(e.pointerId);
  input.sliding = true;
  powerFromEvent(e);
});
powerEl.addEventListener('pointermove', (e) => { if (input.sliding) powerFromEvent(e); });
powerEl.addEventListener('pointerup', () => {
  if (!input.sliding) return;
  input.sliding = false;
  if (game.mode === 'aiming' && !isAITurn() && input.power > 0.02) shoot(input.power);
  else input.power = 0;
});
powerEl.addEventListener('pointercancel', () => { input.sliding = false; input.power = 0; });

window.addEventListener('keydown', (e) => {
  if (e.target.isContentEditable || e.target.tagName === 'SELECT') return;
  if (e.key === 'v' || e.key === 'V') { els.view.click(); return; }
});

window.addEventListener('keydown', (e) => {
  if (e.target.isContentEditable || e.target.tagName === 'SELECT' || game.mode !== 'aiming' || isAITurn()) return;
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

// ---------------------------------------------------------------- langue

const langEl = $('lang');
function applyLanguage(l) {
  setLang(l);
  langEl.value = getLang();
  // Les noms par défaut (Joueur 1, Computer…) suivent la langue ; les noms saisis sont gardés.
  [0, 1].forEach((i) => {
    const el = document.querySelector(`.player[data-i="${i}"] .name`);
    if (!isDefaultName(el.textContent.trim(), i + 1)) return;
    el.textContent = i === 1 && ai.level ? t('player.computer') : t('player.default', { n: i + 1 });
  });
  renderMessage();
  updateHUD();
}
langEl.addEventListener('change', () => applyLanguage(langEl.value));

// ---------------------------------------------------------------- ordinateur

const opponentEl = $('opponent');
const p2Name = document.querySelector('.player[data-i="1"] .name');
let humanP2Name = null; // nom saisi pour le joueur 2 (null = nom par défaut)

function setOpponent(level) {
  cancelAI();
  input.power = 0;
  ai.level = level || null;
  opponentEl.value = level || '';
  if (ai.level) {
    if (p2Name.isContentEditable && !isDefaultName(p2Name.textContent.trim(), 2)) humanP2Name = p2Name.textContent;
    p2Name.textContent = t('player.computer');
    p2Name.contentEditable = 'false';
  } else {
    p2Name.textContent = humanP2Name || t('player.default', { n: 2 });
    p2Name.contentEditable = 'true';
  }
  try { localStorage.setItem('snooker.opponent', ai.level || ''); } catch { /* stockage indisponible */ }
  updateHUD();
}
opponentEl.addEventListener('change', () => setOpponent(opponentEl.value));

function startAITurn() {
  ai.busy = true;
  const token = ai.token;
  updateHUD();
  setTimeout(() => {
    if (token !== ai.token || !isAITurn()) { ai.busy = false; return; }
    if (game.mode === 'placing') {
      const p = chooseCuePlacement(balls, cue, game.ballOn);
      cue.x = p.x; cue.y = p.y;
      game.mode = 'aiming';
    }
    const lead = players[1].score - players[0].score;
    const plan = planShot(balls, cue, game.ballOn, ai.level, lead);
    if (token !== ai.token) return;
    setSpin(plan.spinS, -plan.spinV);
    const delta = Math.atan2(Math.sin(plan.aim - input.aim), Math.cos(plan.aim - input.aim));
    ai.anim = { plan, from: input.aim, delta, start: performance.now() };
    updateHUD();
  }, 600);
}

/** Anime la visée puis la prise d'élan de l'ordinateur, et tire. */
function driveAI(now) {
  if (ai.anim) {
    const { plan, from, delta, start } = ai.anim;
    const t = (now - start) / 1000;
    if (t < 0.7) {
      const k = t / 0.7;
      input.aim = from + delta * (k * k * (3 - 2 * k));
    } else {
      input.aim = plan.aim;
      input.power = plan.power * Math.min(1, (t - 0.7) / 0.5);
    }
    if (t >= 1.4) {
      ai.anim = null;
      ai.busy = false;
      shoot(plan.power, plan.spinV, plan.spinS);
      setSpin(0, 0);
    }
  } else if (isAITurn() && !ai.busy) {
    startAITurn();
  }
}

// ---------------------------------------------------------------- boucle

function resize() {
  const narrow = window.matchMedia('(max-width: 900px)').matches;
  if (view === '3d' && r3d) {
    const h = narrow ? Math.min(window.innerHeight * 0.65, wrap.clientWidth * 0.8) : wrap.clientHeight;
    r3d.resize(wrap.clientWidth, h);
  } else {
    renderer.resize(wrap.clientWidth, narrow ? window.innerHeight * 0.75 : wrap.clientHeight);
  }
}
new ResizeObserver(resize).observe(wrap);
window.addEventListener('resize', resize);

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  if (game.mode === 'moving' && !step(balls, dt, shot)) endShot();
  driveAI(now);
  activeRenderer().draw({
    balls, cue, mode: game.mode, aim: input.aim, power: input.power,
    ballOn: game.ballOn, placingValid: isFree(cue.x, cue.y, cue),
  });
  els.powerFill.style.width = `${Math.round(input.power * 100)}%`;
  requestAnimationFrame(loop);
}

let savedOpponent = '', savedView = '2d';
try {
  savedOpponent = localStorage.getItem('snooker.opponent') || '';
  savedView = localStorage.getItem('snooker.view') || '2d';
} catch { /* stockage indisponible */ }
applyLanguage(getLang());
newMatch();
setOpponent(savedOpponent);
resize();
if (savedView === '3d') setView('3d');
requestAnimationFrame(loop);
