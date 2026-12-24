# Optimisations de Carambole (hors DualSense)

Fichier de suivi pour reprendre le travail dans une nouvelle conversation.
Dernière mise à jour : 24 décembre 2026.

## Objectif

Améliorer la qualité et les performances du jeu sans changer son comportement visible :
moins d'allocations et de calculs par image, moins de travail au repos, code plus lisible
et moins dupliqué. Les fichiers `js/dualsense*` ne sont pas modifiés.

## État d'avancement

| # | Point | Statut |
| --- | --- | --- |
| 1 | `_lit` : matrices réutilisées (moins d'allocations par appel de dessin) | Fait (partiel) |
| 2 | `nearestOnTrack` : recherche locale autour de l'indice connu + `Math.sqrt` | Fait |
| 3 | Tracé construit une seule fois, en cache par terrain ; croisement sauté si piste plate | Fait |
| 4 | Particules : pool d'objets, plus de `M.mix3` par particule, capacité renderer alignée | Fait |
| 5 | Maillages : données en `Float32Array`, non conservées pour le sol de piste | Fait (partiel) |
| 6 | Rendu suspendu si menu masqué (inactivité) ou onglet caché | Fait |
| 7 | `pulse` inutile retiré de `_drawGates` | Fait |
| 8 | Audio moteur : une seule mise à jour par image au lieu d'une par sous-pas | Fait |
| 9 | Objets et tableaux de travail réutilisés (caméra, scène, entrées, tracé) | Fait |
| 10 | Classement : lignes déplacées seulement si l'ordre change | Fait |
| 11 | HUD : changements de classe DOM filtrés par état | Fait |
| 12 | Manette : fonctions de lecture sorties de la boucle, sans closure par image | Fait |
| 13 | CSS : `backdrop-filter` retiré des panneaux au-dessus du canvas, fond plus opaque | Fait |
| 14 | Découpage de `game.js` | Partiel : données dans `js/arenas.js` |
| 15 | IA : code d'évitement, blocage, boost et « lever le pied » dédupliqué | Fait |
| 16 | Réglages lus une seule fois ; `difficultyDef` mis en cache | Fait |
| 17 | Petits défauts (clés en double, branche redondante, `matchDuration` en double, `defer`) | Fait (partiel) |

## Détail des modifications

### `js/math.js`
- `M.mul(a, b, out)` et `M.normalMat3(m, out)` acceptent un tableau de sortie facultatif.

### `js/renderer.js`
- `_lit` réutilise `_mvp` (`Float32Array(16)`) et `_normalMat` (`Float32Array(9)`).
- `_makeMesh` passe les données en `Float32Array` et ne garde `data` que pour le fil de fer
  (pas pour le sol de piste, `noLines`).
- `_ensureWireLines` accepte aussi les `Float32Array`.
- `fxCapacity` passe de 4500 à 1800 (aligné sur `MAX_PARTICLES`).
- Taille CSS suivie par `ResizeObserver` si disponible : `_resize` ne lit plus
  `clientWidth`/`clientHeight` à chaque image.
- `pulse` inutilisé retiré de `_drawGates`.

### `js/game.js`
- `nearestOnTrack(track, x, z, yRef, hint, out)` : cherche dans une fenêtre de ±14 points
  autour du dernier indice connu, avec repli sur une recherche complète si le minimum
  tombe au bord ou sans indice. Chaque voiture et le drapeau gardent `trackIdx`, remis à
  -1 au placement ou au début de manche. Les résultats sont écrits dans des objets
  réutilisés (`this._scratch`).
- `trackPointAt(track, s, out)` écrit dans un objet réutilisé.
- `buildPathTrack` : l'étape de détection pont/tunnel (O(n²)) est sautée pour les
  pistes sans hauteur.
- `loadArena(id)` : tracé et portes construits une seule fois puis gardés dans
  `this.trackCache` et `this.gatesCache`. `buildGates(arena, track)` réutilise le tracé.
- Particules : pool `this.particlePool` ; `addParticle` réutilise un objet ; les particules
  mortes ou coupées y retournent ; `spawnSparks` et `emitBoostParticles` calculent les
  couleurs sans allouer de tableau.
- `frame()` : retour immédiat si `document.hidden` ; rendu sauté si le menu est masqué
  (`state === 'menu' && menuIdle`) ; objet `scene` et objet de drapeau réutilisés ;
  audio moteur mis à jour une fois par image.
- `updateCamera` : tableaux `desired`/`target` réutilisés.
- `readPlayerInput(out)` écrit dans l'objet d'entrée de la voiture.
- `updateLeaderboard` : suit l'ordre des lignes (`lbOrder`) et ne réordonne le DOM que
  si l'ordre change.
- `updateHud` : `hudFlags` mémorise `urgent`, `boostActive`, `boostEmpty`, `wrong` pour
  éviter les `classList.toggle` inutiles.
- `pollGamepad` : `deadZone` et `padButton` sont des fonctions de module.
- IA : méthodes `steerAwayFromWall`, `steerAroundObstacles`, `recoverAI`,
  `decideAIBoost`, `stalkLimit` ; les quatre fonctions d'IA les appellent. Les seuils de
  boost ont été unifiés (timer 0,4–0,7 s, recharge 1,6 s minimum, boost > 0,55) ; les
  conditions propres à chaque IA restent dans l'argument `allow`.
- Réglages : `readStoredSettings()` lit `localStorage` une seule fois dans
  `this.settings` ; `saveQualityMode()` construit l'objet, l'écrit et le garde en mémoire.
  Les dix fonctions `load…` lisent `this.settings`.
- `this.difficultyDef` remplace les relectures de `DIFFICULTIES[this.difficulty]`.
  (Correction du 24 décembre : une auto-affectation `this.difficultyDef = this.difficultyDef`
  laissait la valeur indéfinie et faisait échouer le démarrage, affiché à tort comme
  « WebGL indisponible ».)
- `webglcontextrestored` recharge la page pour retrouver un rendu après une perte de contexte.
- `boot()` affiche le message d'erreur réel dans l'écran « WebGL indisponible ».
- Clé `px`/`pz` en double retirée de l'objet voiture ; `resetRound` réutilise
  `this.matchTime` ; branche en double dans `handleImpact` fusionnée.
- Les terrains sont sortis dans `js/arenas.js` (`window.CARAMBOLA_ARENAS`).

### `js/arenas.js` (nouveau)
- Données `ringPosts`, `ACCENT_*` et `ARENAS` déplacées depuis `game.js`.

### `index.html`
- Scripts classiques en `defer` et chargement de `js/arenas.js` avant `js/game.js`.

### `styles.css`
- Les 12 déclarations `backdrop-filter` / `-webkit-backdrop-filter` sont retirées
  (recalcul du flou à chaque image au-dessus du canvas). `--panel` passe de 0,76 à 0,86
  d'opacité pour garder la lisibilité.

### `README.md`
- Liste technique mise à jour (`js/arenas.js`, `OPTIMISATIONS.md`).

## Vérifications

Aucun exécutable JavaScript ni navigateur n'est disponible dans l'environnement de travail
(`node`, `deno`, `bun` absents ; Chrome absent). Les contrôles faits sont donc :
- relecture des zones modifiées ;
- contrôle d'équilibrage des accolades/parenthèses par script Python ;
- recherche des motifs obsolètes.

À faire dans un navigateur (non fait ici) :
1. Ouvrir `index.html`, vérifier que le menu, les carrousels et le chargement des scripts
   fonctionnent (ordre `arenas.js` → `game.js`, `defer`).
2. Lancer une manche sur Classique, puis sur une piste à tracé (Méga karting) et sur une
   piste en hauteur (Montagnes géantes) : virages, portes, tunnel/pont, collisions.
3. Tester les quatre caméras, le mode Drapeau, le mode fil de fer, le bas polygones et le
   changement de terrain en cours de menu (cache tracé/portes).
4. Vérifier le classement en cours de manche, les alertes du HUD (temps < 10 s, turbo,
   sens interdit) et l'absence de flou derrière les panneaux.
5. Vérifier que le rendu s'arrête bien quand le menu disparaît après 6 s sans activité, et
   reprend au premier mouvement.

## Points restants (suite possible)

- **Regrouper la géométrie statique de l'arène** en quelques tampons avec couleur par
  sommet : c'est le plus gros gain de rendu restant (~150 appels de dessin par image, dont
  la majorité pour l'arène et les pièces de voiture). Nécessite un shader avec attribut
  couleur et une vérification visuelle.
- **Activer `gl.CULL_FACE`** (faces arrière masquées) : à vérifier visuellement car le sens
  d'enroulement des maillages générés n'est pas homogène.
- **`buildLines`** utilise encore des clés chaînes `x,y,z` pour dédupliquer les arêtes du
  fil de fer ; possible de dédupliquer par indice de sommet ou hachage numérique.
- **`_drawCarBody`** garde un `.bind(this)` par voiture et par image (allocation mineure).
- **Textes `QUALITY_NOTES` / `QUALITY_INFO`** : contenus proches, à fusionner si on veut
  une seule source.
- **Découpage de `game.js`** : seules les données de terrain sont sorties ; le reste
  (stockage, interface, entrées, physique, IA, HUD) est toujours dans un seul fichier
  d'environ 4 260 lignes. Découper par étapes, en gardant l'ordre des scripts ou en
  passant en modules ES.
- **Sous-échantillonnage ou fréquence réduite du rendu** en mode menu non masqué, si la
  batterie est un critère.

## Comment reprendre

1. Lire ce fichier, puis `git diff --stat` pour voir les fichiers touchés.
2. Choisir un point de « Points restants » et le traiter.
3. Vérifier dans un navigateur (étapes ci-dessus) ou au minimum avec `node --check` sur
   les fichiers JS si Node est disponible.
4. Mettre à jour le tableau d'avancement et la date en tête de ce fichier.
