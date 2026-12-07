# Snooker web

Simulation de snooker jouable dans le navigateur, à deux joueurs sur le même écran.
Aucune dépendance ni étape de build : du HTML, du CSS et du JavaScript (modules ES).

## Fonctionnalités

- Table aux dimensions réglementaires (12 pieds), 15 rouges + 6 couleurs
- Physique : chocs entre billes, rebonds sur les bandes et les mâchoires des poches, frottement du tapis
- Effets : coulé, rétro et effet latéral (sélecteur de point d'impact)
- Ligne de visée avec bille fantôme et trajectoires prévues
- Vue du dessus ou vue 3D : la caméra tourne autour de la blanche pour viser (Three.js, chargé à la demande)
- Règles : alternance rouge / couleur, phase finale dans l'ordre, couleurs replacées,
  fautes (valeur minimale 4), blanche en main dans le D, « faire rejouer » après une faute,
  noire replacée en cas d'égalité, points restants et « snookers requis »
- Mode contre l'ordinateur (facile, moyen, difficile) : l'IA simule ses coups, joue la position et les sécurités
- Compteur de manches et meilleure série
- Souris, écran tactile et clavier
- Français et anglais : la langue du navigateur est choisie par défaut, modifiable dans le panneau

## Jouer en local

Les modules ES ne se chargent pas en ouvrant `index.html` directement (`file://`).
Lancez un petit serveur depuis le dossier du projet :

```bash
python3 -m http.server 8000
```

puis ouvrez <http://localhost:8000>.

## Tests

Les tests pilotent le jeu dans Chromium avec [Playwright](https://playwright.dev/python/) :
règles, physique, partie à la souris, langues, ordinateur (une manche complète par niveau) et vue 3D.
Des captures d'écran sont enregistrées dans `tests/output/`.

```bash
pip install --user playwright
python3 -m playwright install chromium
python3 tests/run_all.py
```

Sous Linux, Chromium peut demander des bibliothèques système :
`sudo apt-get install -y libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxkbcommon0 libasound2 libcups2 libcairo2 libpango-1.0-0`.

## Héberger sur GitHub Pages

1. Créez un dépôt sur GitHub (par exemple `snooker-web`) et poussez ce dossier sur la branche `main`.
2. Dans le dépôt : **Settings → Pages → Build and deployment → Source : Deploy from a branch**,
   branche `main`, dossier `/ (root)`.
3. Après une minute environ, le jeu est en ligne sur `https://<votre-utilisateur>.github.io/snooker-web/`.

## Structure

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page, tableau des scores et panneau de contrôle |
| `css/style.css` | Mise en page |
| `js/constants.js` | Dimensions de la table, billes, mouches |
| `js/physics.js` | Bandes, poches, simulation et ligne de visée |
| `js/ai.js` | Choix des coups de l'ordinateur |
| `js/rules.js` | Évaluation des coups selon les règles du snooker |
| `js/renderer.js` | Vue du dessus (canvas 2D) |
| `js/view3d.js` | Vue 3D (Three.js) |
| `js/main.js` | Déroulement de la partie et commandes |
| `js/i18n.js` | Traductions français / anglais |
| `tests/` | Tests Playwright (`run_all.py` les lance tous) |

## Simplifications

- Pas de règle du « miss » ni de « free ball ».
- Sur une couleur, la première couleur touchée est considérée comme annoncée.
- L'effet est modélisé simplement (pas de physique complète de rotation).
