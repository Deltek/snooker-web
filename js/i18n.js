// Traductions français / anglais. La langue par défaut suit celle du navigateur.

export const LANGS = ['fr', 'en'];
const STORAGE_KEY = 'snooker.lang';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STRINGS = {
  fr: {
    'meta.description': 'Simulation de snooker jouable dans le navigateur, à deux joueurs ou contre l\'ordinateur.',
    'aria.table': 'Table de snooker vue du dessus',
    'aria.table3d': 'Table de snooker en 3D',

    'ball.cue': 'blanche', 'ball.red': 'rouge', 'ball.yellow': 'jaune', 'ball.green': 'verte',
    'ball.brown': 'marron', 'ball.blue': 'bleue', 'ball.pink': 'rose', 'ball.black': 'noire',
    'ballOn.red': 'Rouge', 'ballOn.colour': 'Couleur',

    'player.default': 'Joueur {n}',
    'player.computer': 'Ordinateur',

    'hud.framesWon': 'Manches gagnées',
    'hud.bestBreak': 'Meilleure série :',
    'hud.ballOn': 'Bille à jouer :',
    'hud.break': 'Série',
    'hud.remaining': 'Reste',
    'hud.snookers': 'Snookers requis',
    'ai.playing': 'L\'ordinateur joue…',

    'panel.opponent': 'Adversaire',
    'opp.human': 'Deuxième joueur (même écran)',
    'opp.easy': 'Ordinateur — facile',
    'opp.medium': 'Ordinateur — moyen',
    'opp.hard': 'Ordinateur — difficile',
    'panel.language': 'Langue',
    'panel.spin': 'Effet',
    'spin.title': 'Cliquez pour choisir le point d\'impact (double-clic : centre)',
    'spin.top': 'Haut : coulé',
    'spin.bottom': 'Bas : rétro',
    'spin.side': 'Côtés : effet latéral',
    'btn.center': 'Centrer',
    'panel.power': 'Puissance',
    'power.title': 'Glissez pour doser la puissance, relâchez pour tirer',
    'power.hint': 'Glissez sur la barre puis relâchez pour tirer.',

    'btn.view3d': 'Vue 3D',
    'btn.viewTop': 'Vue du dessus',
    'btn.loading3d': 'Chargement de la 3D…',
    'btn.replay': 'Faire rejouer {name}',
    'btn.moveCue': 'Déplacer la blanche',
    'btn.restartFrame': 'Recommencer la manche',
    'btn.nextFrame': 'Manche suivante',
    'btn.newMatch': 'Nouveau match',
    'confirm.newMatch': 'Commencer un nouveau match ? Les scores seront remis à zéro.',

    'foul.noHit': 'aucune bille touchée',
    'foul.firstHit': '{ball} touchée en premier',
    'foul.potted': '{ball} empochée',
    'foul.cuePotted': 'blanche empochée',

    'msg.break': '<b>{name}</b> casse. Placez la blanche dans le D.',
    'msg.foul': 'Faute de <b>{me}</b> ({reasons}) : <b>+{value}</b> pour {other}.',
    'msg.pot': (p) => `${p.balls} empochée${p.n > 1 ? 's' : ''} : <b>+${p.points}</b>. Série de ${p.break}.`,
    'msg.miss': 'Manqué. À <b>{other}</b> de jouer.',
    'msg.tie': 'Égalité ! La noire est replacée. <b>{name}</b> joue avec la blanche en main.',
    'msg.win': '🏆 <b>{name}</b> remporte la manche {a} à {b} !',
    'msg.replay': '<b>{name}</b> doit rejouer.',
    'msg.3dHelp': 'Vue 3D : glissez horizontalement pour tourner autour de la blanche (Maj = précis), '
      + 'verticalement pour monter la caméra, molette pour zoomer. Tirez avec la barre de puissance.',
    'msg.3dError': 'Impossible de charger la vue 3D (connexion internet et WebGL requis).',

    'help.summary': 'Comment jouer',
    'help.list': `
      <li><b>Viser</b> : déplacez la souris (ou touchez la table).</li>
      <li><b>Tirer</b> : cliquez, tirez en arrière pour doser la puissance, puis relâchez.</li>
      <li><b>Vue 3D</b> (bouton ou touche V) : glissez horizontalement pour tourner autour de la blanche et viser (Maj = précis), verticalement pour monter ou descendre la caméra, molette pour zoomer. Tirez avec la barre de puissance, ou ↑/↓ puis Espace.</li>
      <li><b>Barre de puissance</b> : glissez dessus puis relâchez pour tirer (dans les deux vues).</li>
      <li><b>Clavier</b> : ←/→ affinent la visée (Maj = plus vite), ↑/↓ règlent la puissance, Espace tire.</li>
      <li><b>Blanche en main</b> : placez-la dans le D puis cliquez.</li>
      <li>Empochez une rouge, puis une couleur, et ainsi de suite. Quand il n'y a plus de rouges, les couleurs se jouent dans l'ordre : jaune, verte, marron, bleue, rose, noire.</li>
      <li>Sur une couleur, la première couleur touchée est considérée comme annoncée.</li>
      <li>Après une faute, l'adversaire peut faire rejouer le fautif.</li>
      <li>Contre l'ordinateur, vous êtes le joueur 1 ; choisissez le niveau dans « Adversaire ».</li>
      <li>Les noms des joueurs sont modifiables : cliquez dessus.</li>`,
  },

  en: {
    'meta.description': 'Snooker simulation playable in the browser, for two players or against the computer.',
    'aria.table': 'Snooker table, top view',
    'aria.table3d': 'Snooker table in 3D',

    'ball.cue': 'cue ball', 'ball.red': 'red', 'ball.yellow': 'yellow', 'ball.green': 'green',
    'ball.brown': 'brown', 'ball.blue': 'blue', 'ball.pink': 'pink', 'ball.black': 'black',
    'ballOn.red': 'Red', 'ballOn.colour': 'Colour',

    'player.default': 'Player {n}',
    'player.computer': 'Computer',

    'hud.framesWon': 'Frames won',
    'hud.bestBreak': 'Highest break:',
    'hud.ballOn': 'Ball on:',
    'hud.break': 'Break',
    'hud.remaining': 'Remaining',
    'hud.snookers': 'Snookers required',
    'ai.playing': 'The computer is playing…',

    'panel.opponent': 'Opponent',
    'opp.human': 'Second player (same screen)',
    'opp.easy': 'Computer — easy',
    'opp.medium': 'Computer — medium',
    'opp.hard': 'Computer — hard',
    'panel.language': 'Language',
    'panel.spin': 'Spin',
    'spin.title': 'Click to choose where the cue strikes the ball (double-click: centre)',
    'spin.top': 'Top: follow',
    'spin.bottom': 'Bottom: screw',
    'spin.side': 'Sides: side spin',
    'btn.center': 'Centre',
    'panel.power': 'Power',
    'power.title': 'Drag to set the power, release to shoot',
    'power.hint': 'Drag along the bar, then release to shoot.',

    'btn.view3d': '3D view',
    'btn.viewTop': 'Top view',
    'btn.loading3d': 'Loading 3D…',
    'btn.replay': 'Make {name} play again',
    'btn.moveCue': 'Move the cue ball',
    'btn.restartFrame': 'Restart frame',
    'btn.nextFrame': 'Next frame',
    'btn.newMatch': 'New match',
    'confirm.newMatch': 'Start a new match? Scores will be reset.',

    'foul.noHit': 'no ball hit',
    'foul.firstHit': '{ball} hit first',
    'foul.potted': '{ball} potted',
    'foul.cuePotted': 'cue ball potted',

    'msg.break': '<b>{name}</b> to break. Place the cue ball in the D.',
    'msg.foul': 'Foul by <b>{me}</b> ({reasons}): <b>+{value}</b> to {other}.',
    'msg.pot': (p) => `${p.balls} potted: <b>+${p.points}</b>. Break of ${p.break}.`,
    'msg.miss': 'Missed. <b>{other}</b> to play.',
    'msg.tie': 'Tie! The black is re-spotted. <b>{name}</b> plays with ball in hand.',
    'msg.win': '🏆 <b>{name}</b> wins the frame {a}–{b}!',
    'msg.replay': '<b>{name}</b> must play again.',
    'msg.3dHelp': '3D view: drag sideways to walk around the cue ball (Shift = fine), '
      + 'up or down to move the camera, scroll to zoom. Shoot with the power bar.',
    'msg.3dError': 'Could not load the 3D view (an internet connection and WebGL are required).',

    'help.summary': 'How to play',
    'help.list': `
      <li><b>Aim</b>: move the mouse (or tap the table).</li>
      <li><b>Shoot</b>: click, pull back to set the power, then release.</li>
      <li><b>3D view</b> (button or V key): drag sideways to walk around the cue ball and aim (Shift = fine), up or down to raise or lower the camera, scroll to zoom. Shoot with the power bar, or ↑/↓ then Space.</li>
      <li><b>Power bar</b>: drag along it, then release to shoot (in both views).</li>
      <li><b>Keyboard</b>: ←/→ fine-tune the aim (Shift = faster), ↑/↓ set the power, Space shoots.</li>
      <li><b>Ball in hand</b>: place the cue ball in the D, then click.</li>
      <li>Pot a red, then a colour, and so on. Once the reds are gone, the colours are played in order: yellow, green, brown, blue, pink, black.</li>
      <li>When on a colour, the first colour hit counts as the nominated ball.</li>
      <li>After a foul, the opponent can make the offender play again.</li>
      <li>Against the computer, you are player 1; choose the level under “Opponent”.</li>
      <li>Player names can be edited: click on them.</li>`,
  },
};

function detect() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch { /* stockage indisponible */ }
  const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
  for (const l of prefs) {
    const code = String(l).toLowerCase().slice(0, 2);
    if (LANGS.includes(code)) return code;
  }
  return 'en';
}

let lang = detect();
export const getLang = () => lang;

/** Traduit une clé ; {param} est remplacé par params.param. */
export function t(key, params = {}) {
  const s = STRINGS[lang][key] ?? STRINGS.fr[key] ?? key;
  if (typeof s === 'function') return s(params);
  return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
}

export const ballName = (kind) => t(`ball.${kind}`);

export function ballOnLabel(ballOn) {
  if (ballOn === 'red' || ballOn === 'colour') return t(`ballOn.${ballOn}`);
  return cap(ballName(ballOn));
}

/** Texte d'une faute renvoyée par les règles : { code, ball? }. */
export function foulReason(r) {
  return t(`foul.${r.code}`, { ball: r.ball ? ballName(r.ball) : '' });
}

/** Message HTML du jeu ; les noms de joueurs sont échappés. */
export function message(key, p = {}) {
  const q = { ...p };
  for (const k of ['name', 'me', 'other']) if (q[k] !== undefined) q[k] = esc(q[k]);
  if (Array.isArray(q.reasons)) q.reasons = q.reasons.map(foulReason).join(', ');
  if (Array.isArray(q.kinds)) { q.balls = cap(q.kinds.map(ballName).join(', ')); q.n = q.kinds.length; }
  return t(key, q);
}

/** Vrai si le texte est un nom par défaut (dans n'importe quelle langue). */
export function isDefaultName(text, n) {
  return LANGS.some((l) => [STRINGS[l]['player.default'].replace('{n}', n), STRINGS[l]['player.computer']].includes(text));
}

/** Applique les traductions aux éléments marqués data-i18n* de la page. */
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = t('meta.description');
}

export function setLang(l) {
  if (!LANGS.includes(l)) return;
  lang = l;
  try { localStorage.setItem(STORAGE_KEY, l); } catch { /* stockage indisponible */ }
  applyStatic();
}
