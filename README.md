# Carambole !

Un jeu d’auto-tamponneuses 3D pour le navigateur. Il est écrit en **WebGL 1 natif** et en **JavaScript vanilla**, sans aucune bibliothèque externe, sans image et sans fichier audio.

## Lancer le jeu

- Ouvrez simplement `index.html` dans un navigateur récent (Chrome, Firefox, Edge, Safari).
- Ou servez le dossier localement :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Commandes

| Action | Clavier |
| --- | --- |
| Conduire | `ZQSD`, `WASD` ou les flèches |
| Turbo | `Espace` (maintenir) |
| Pause / reprendre | `P` ou `Échap` |
| Couper le son | `M` |
| Démarrer / rejouer | `Entrée` ou `Espace` depuis le menu ou les résultats |

Sur téléphone et tablette, des boutons tactiles apparaissent en bas de l’écran : gauche, droite, avant, arrière et turbo.

## Règles

- Une manche dure **90 secondes**, contre **5 adversaires** pilotés par l’ordinateur.
- Percutez un rival lance lancée pour marquer des points. Plus le choc est fort, plus le score est élevé.
- Le turbo se vide quand vous l’utilisez et se recharge avec le temps et les charges réussies.
- Un choc contre la paroi ne rapporte rien : il faut viser les autres voitures.
- Sur le terrain **Circuit**, les portes franchies dans le bon ordre et les tours terminés rapportent aussi des points.
- Le classement final départage les six pilotes.

## Terrains

Le menu principal propose cinq terrains. Le choix sert dès la manche suivante et reste mémorisé dans le navigateur.

- **Classique** : l’arène ronde d’origine, sans obstacle.
- **Obstacles** : un pilier central, six tampons et six bornes à contourner.
- **Anneau** : une grande île au centre, le circuit fait le tour.
- **Double anneau** : deux îles côte à côte forment un circuit en huit.
- **Circuit** : une île centrale, un sens de course imposé et huit portes à franchir dans l’ordre. Chaque porte rapporte 20 points et chaque tour terminé 60 points de plus. La prochaine porte est signalée en vert (barre au sol, plots et faisceau) ; la porte de départ est rose. Rouler à contresens affiche « Sens interdit ! » et ne rapporte rien.

Les voitures rebondissent contre les obstacles comme contre la paroi, mais sans marquer de points. L’ordinateur sait aussi les éviter et, sur le Circuit, il suit le sens imposé et franchit les portes comme vous.

## Paramètres graphiques

Le bouton **Paramètres** du menu principal ouvre un écran pour équilibrer performance et qualité :

- **Automatique** : le jeu estime la puissance de la machine (cœurs, mémoire, mobile) et ajuste la résolution en direct selon la fluidité mesurée.
- **Performance**, **Équilibré**, **Qualité** : profils fixes qui changent la résolution de rendu, les ombres, les halos, les faisceaux lumineux, les panneaux décoratifs et le nombre de particules.

Le choix est enregistré dans le navigateur (`localStorage`) et s’applique immédiatement. `Échap` referme l’écran.

## Technique

- `index.html` : structure de la page et interface (HUD, menus, commandes tactiles).
- `styles.css` : mise en page, thème forain néon et adaptations mobiles.
- `js/math.js` : vecteurs, matrices 4×4, caméra et matrice des normales.
- `js/renderer.js` : contexte WebGL, shaders GLSL, génération des maillages, arène, obstacles, voitures et particules.
- `js/audio.js` : sons (chocs, turbo, compte à rebours) et ronflement du moteur synthétisés avec l’API Web Audio.
- `js/game.js` : boucle de jeu, physique arcade, collisions, terrains et obstacles, IA, score, caméra et interface.

Aucun CDN, aucune police distante et aucune dépendance npm ne sont utilisés par le jeu.
