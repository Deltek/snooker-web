// Dimensions réglementaires (en millimètres) d'une table de snooker de 12 pieds.
export const W = 3569;          // longueur de la surface de jeu
export const H = 1778;          // largeur de la surface de jeu
export const R = 26.25;         // rayon d'une bille (52,5 mm de diamètre)
export const BAULK_X = 737;     // ligne de baulk
export const D_RADIUS = 292;    // rayon du "D"
export const CUSHION = 50;      // épaisseur des bandes
export const RAIL = 120;        // largeur du cadre en bois

export const BALLS = {
  cue:    { value: 0, color: '#f4f1e6', name: 'blanche' },
  red:    { value: 1, color: '#c3121c', name: 'rouge' },
  yellow: { value: 2, color: '#f3cf1c', name: 'jaune' },
  green:  { value: 3, color: '#0b5f30', name: 'verte' },
  brown:  { value: 4, color: '#7b4419', name: 'marron' },
  blue:   { value: 5, color: '#1d4fc9', name: 'bleue' },
  pink:   { value: 6, color: '#f294b5', name: 'rose' },
  black:  { value: 7, color: '#161616', name: 'noire' },
};

export const COLOUR_ORDER = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];

export const SPOTS = {
  yellow: { x: BAULK_X, y: H / 2 + D_RADIUS },
  green:  { x: BAULK_X, y: H / 2 - D_RADIUS },
  brown:  { x: BAULK_X, y: H / 2 },
  blue:   { x: W / 2, y: H / 2 },
  pink:   { x: (3 * W) / 4, y: H / 2 },
  black:  { x: W - 324, y: H / 2 },
};
