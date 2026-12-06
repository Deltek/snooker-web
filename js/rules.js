import { BALLS, COLOUR_ORDER } from './constants.js';

export const value = (kind) => BALLS[kind].value;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function ballOnLabel(ballOn) {
  if (ballOn === 'red') return 'Rouge';
  if (ballOn === 'colour') return 'Couleur';
  return cap(BALLS[ballOn].name);
}

/** Indique si une bille fait partie des billes "à jouer" (pour la surbrillance). */
export function isBallOn(kind, ballOn) {
  if (kind === 'cue') return false;
  if (ballOn === 'red') return kind === 'red';
  if (ballOn === 'colour') return kind !== 'red';
  return kind === ballOn;
}

/** Points restant sur la table. */
export function remainingPoints(redsLeft, ballOn) {
  if (ballOn === 'red' || ballOn === 'colour') {
    return redsLeft * 8 + 27 + (ballOn === 'colour' ? 7 : 0);
  }
  const i = COLOUR_ORDER.indexOf(ballOn);
  return COLOUR_ORDER.slice(i).reduce((s, k) => s + value(k), 0);
}

/**
 * Évalue un coup selon les règles du snooker.
 * @param ballOn 'red' | 'colour' | nom d'une couleur (phase finale)
 * @param shot { firstHit, potted: Ball[], cuePotted }
 * @param redsLeft nombre de rouges restant sur la table après le coup
 */
export function evaluateShot(ballOn, shot, redsLeft) {
  const potted = shot.potted.filter((b) => b.kind !== 'cue').map((b) => b.kind);
  const first = shot.firstHit ? shot.firstHit.kind : null;
  const clearance = COLOUR_ORDER.includes(ballOn);

  // Sur une couleur, la couleur touchée en premier est considérée comme annoncée.
  let nominated = ballOn;
  if (ballOn === 'colour') nominated = first && first !== 'red' ? first : null;
  const isOn = (k) => (ballOn === 'red' ? k === 'red' : k === nominated);

  const reasons = [];
  let foulValue = Math.max(4, ballOn === 'red' ? 1 : nominated ? value(nominated) : 0);

  if (!first) {
    reasons.push('aucune bille touchée');
  } else if (!isOn(first)) {
    reasons.push(`${BALLS[first].name} touchée en premier`);
    foulValue = Math.max(foulValue, value(first));
  }
  for (const k of potted) {
    if (!isOn(k)) {
      reasons.push(`${BALLS[k].name} empochée`);
      foulValue = Math.max(foulValue, value(k));
    }
  }
  if (shot.cuePotted) reasons.push('blanche empochée');

  const colours = potted.filter((k) => k !== 'red');
  const afterMiss = redsLeft > 0 ? 'red' : clearance ? ballOn : 'yellow';

  if (reasons.length) {
    return {
      foul: true, foulValue, reasons, points: 0, keepTurn: false,
      respot: colours, // les couleurs empochées sur une faute sont toujours replacées
      nextBallOn: afterMiss,
      frameOver: ballOn === 'black',
    };
  }

  const base = { foul: false, foulValue: 0, reasons, respot: [], frameOver: false };

  if (potted.length === 0) {
    return { ...base, points: 0, keepTurn: false, nextBallOn: afterMiss };
  }
  if (ballOn === 'red') {
    return { ...base, points: potted.length, keepTurn: true, nextBallOn: 'colour' };
  }
  if (ballOn === 'colour') {
    return {
      ...base, points: value(nominated), keepTurn: true,
      respot: [nominated], nextBallOn: redsLeft > 0 ? 'red' : 'yellow',
    };
  }
  // Phase finale : les couleurs dans l'ordre, sans être replacées.
  const next = COLOUR_ORDER[COLOUR_ORDER.indexOf(ballOn) + 1] || null;
  return {
    ...base, points: value(ballOn), keepTurn: true,
    nextBallOn: next, frameOver: ballOn === 'black',
  };
}
