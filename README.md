# Carambole !

Un jeu d’auto-tamponneuses 3D pour le navigateur. Il est écrit en **WebGL 1 natif** et en **JavaScript vanilla**, sans aucune bibliothèque externe, sans image et sans fichier audio.

## Lancer le jeu

- Ouvrez simplement `index.html` dans un navigateur récent (Chrome, Firefox, Edge, Safari).
- Ou servez le dossier localement :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Jouer en ligne (GitHub Pages)

Le jeu est déployé automatiquement sur GitHub Pages à chaque envoi sur la branche `main` (workflow `.github/workflows/pages.yml`).

- Adresse du jeu : https://herveheritier.github.io/carambole/
- Dans le dépôt GitHub, ouvrez **Settings > Pages** et choisissez **Source : GitHub Actions** la première fois.
- Le déploiement peut aussi être lancé à la main depuis l’onglet **Actions** (bouton « Run workflow »).

## Commandes

| Action | Clavier |
| --- | --- |
| Conduire | `ZQSD`, `WASD` ou les flèches |
| Turbo | `Espace` (maintenir) |
| Pause / reprendre | `P` ou `Échap` |
| Couper le son | `M` |
| Démarrer / rejouer | `Entrée` ou `Espace` depuis le menu ou les résultats |

Sur téléphone et tablette, des boutons tactiles apparaissent en bas de l’écran : gauche, droite, arrière et un bouton combiné accélérateur / turbo. Touchez la moitié gauche du bouton pour accélérer, la moitié droite pour accélérer avec le turbo ; vous pouvez glisser le doigt d’un côté à l’autre.

Quand l’appareil a un gyroscope, inclinez-le à gauche ou à droite pour tourner. La position au début de la manche sert de point neutre. Le clavier, les boutons tactiles et la manette restent prioritaires.

Une manette branchée (Xbox, PlayStation, Switch ou autre manette compatible avec le navigateur) est aussi reconnue. Branchez-la puis touchez un bouton pour l’activer :

| Action | Manette |
| --- | --- |
| Conduire | Stick gauche ou croix directionnelle |
| Accélérer | Gâchette droite (RT), `A` ou croix haut |
| Freiner / reculer | Gâchette gauche (LT), `B` ou croix bas |
| Turbo | Gâchette haute droite (RB) ou `X` |
| Démarrer / pause / reprendre | `Start` |

Le stick gauche permet de doser la direction et l’accélération. Le clavier et les boutons tactiles restent prioritaires quand vous les utilisez en même temps.

En option, l’**accéléromètre d’une manette DualSense** (ou DualSense Edge) sert à tourner : activez « Gyroscope DualSense » dans les **Paramètres**, puis cliquez sur « Connecter une DualSense » et autorisez la manette. Le nom de l’option reste « gyroscope », mais la direction vient de l’accéléromètre : choisissez l’**axe du gyroscope** — roulis (incliner à gauche ou à droite, par défaut), lacet (incliner à gauche ou à droite aussi : l’accéléromètre ne mesure pas la rotation autour de la verticale) ou tangage (pencher en avant ou en arrière). Le bouton « Calibrer le gyroscope » lance un calibrage guidé : gardez la manette immobile quelques secondes, la progression s’affiche, puis l’inclinaison neutre (vecteur accéléromètre de référence, en g) est enregistrée dans le navigateur et réutilisée aux connexions suivantes. Le bouton « Tester le gyroscope » ouvre un affichage en direct : une pastille suit la direction calculée, avec l’angle de l’axe choisi et l’accélération (g) sur les trois axes. Manette immobile, la pastille doit rester au centre. Le bouton « Recentrer » enregistre la position actuelle comme nouveau point neutre, et la position neutre est aussi reprise au début de chaque manche. Cette option passe par WebHID : elle demande Chrome, Edge ou Opera sur ordinateur, en HTTPS ou sur `http://localhost` (pas en `file://`). Le jeu détecte le système d’exploitation et choisit la méthode de connexion : sous Linux, le pilote noyau `hid-playstation` met la manette en mode complet ; sous Windows et macOS, le jeu lit lui-même le rapport de calibration `0x05` pour activer le mode complet (gyroscope en Bluetooth) et retente cette lecture une fois si un rapport Bluetooth réduit arrive. Fermez Steam, DS4Windows et HidHide, puis rebranchez la manette si l’ouverture échoue. Le stick, le clavier et les boutons tactiles restent prioritaires.

## Règles

- Une manche dure **90 secondes**, contre **5 adversaires** pilotés par l’ordinateur.
- Percutez un rival lancé pour marquer des points. Plus le choc est fort, plus le score est élevé.
- Le turbo se vide quand vous l’utilisez et se recharge avec le temps et les charges réussies.
- Un choc contre la paroi ne rapporte rien directement : il faut viser les autres voitures.
- Sur les terrains de **circuit** (Circuit, Grand circuit, Anneau géant, Méga karting, Montagnes russes, Montagnes géantes, Montagnes titan), si vous poussez un rival et qu’il percute le bord du circuit juste après, vous marquez des points. Le joueur comme les adversaires peuvent marquer ces points.
- Sur les terrains de **circuit** (Circuit, Grand circuit, Anneau géant, Méga karting, Montagnes russes, Montagnes géantes, Montagnes titan), les portes franchies dans le bon ordre et les tours terminés rapportent aussi des points.
- Le classement final départage les six pilotes.
- Le menu principal propose aussi un carrousel **Mode** : **Carambolage** (manche classique de 90 secondes), **Drapeau**, **Course 3 tours** ou **Poursuite**. Le choix reste mémorisé dans le navigateur.
- En mode **Drapeau**, un drapeau apparaît à un emplacement aléatoire accessible du terrain (sur la piste pour un circuit). La manche dure 3 minutes. Une voiture qui touche le drapeau le porte. Le porteur doit le garder 30 secondes pour gagner la manche. Si une autre voiture percute le porteur, le drapeau passe à l’attaquant et le décompte repart de zéro. La manche s’arrête quand un pilote garde le drapeau 30 secondes, ou quand les 3 minutes sont écoulées : le porteur du drapeau gagne alors la manche, ou le meilleur score si le drapeau est libre.
- Les modes **Course 3 tours** et **Poursuite** ne se jouent que sur les terrains de **circuit**. Si vous choisissez l’un de ces modes sur un autre terrain, le jeu bascule sur le Circuit ; si vous choisissez un terrain sans circuit, le jeu revient au Carambolage.
- En mode **Course 3 tours**, le premier pilote à franchir 3 tours gagne la manche. Le temps disponible s’adapte à la longueur du circuit ; s’il est écoulé avant qu’un pilote termine, le mieux placé l’emporte. Le classement suit la progression sur la piste.
- En mode **Poursuite**, un adversaire tiré au hasard part en avance sur le circuit (environ un dixième de tour, entre 22 et 80 m) et roule un peu moins vite pour rester rattrapable. Approchez-vous à moins de 3 m de lui pour le rattraper et gagner la manche. S’il n’est pas rattrapé avant la fin du temps, il gagne. Le HUD affiche l’écart de distance restant.
- Le menu principal propose quatre niveaux de difficulté dans un carrousel, comme le terrain : **Facile**, **Normal**, **Difficile** et **Expert**. Le choix s’applique dès la manche suivante et reste mémorisé dans le navigateur.
- Dans tous les niveaux, le jeu reste adaptatif : le niveau des adversaires suit en direct l’écart de score avec vous. Chaque niveau règle seulement la vitesse de base des adversaires, l’ampleur de cette adaptation et leur agressivité.
- En **Facile**, les adversaires pilotent comme le joueur (même vitesse et même comportement de base). Sur un circuit, ils roulent toujours dans le bon sens et ne font jamais demi-tour. Ils peuvent passer devant le joueur, mais ils lèvent le pied dès qu’ils prennent trop d’avance (moins d’une demi-porte) et ne comptent jamais plus d’une porte d’avance. Le joueur peut ainsi toujours les rattraper.

## Terrains

Le menu principal propose douze terrains. Le choix sert dès la manche suivante et reste mémorisé dans le navigateur. L’arène classique a un rayon de 22,6 m ; le grand stade, les grands circuits, le Méga karting, les Montagnes russes, les Montagnes géantes et les Montagnes titan vont bien au-delà.

- **Classique** : l’arène ronde d’origine, sans obstacle.
- **Obstacles** : un pilier central, six tampons et six bornes à contourner, dans une arène deux fois plus grande que l’arène classique (45,2 m de rayon). Les obstacles gardent leur nombre et leur taille d’origine, mais leurs distances sont doublées.
- **Anneau** : une grande île au centre, le circuit fait le tour.
- **Double anneau** : deux îles côte à côte forment un circuit en huit.
- **Circuit** : une île centrale, un sens de course imposé et huit portes à franchir dans l’ordre. Chaque porte rapporte 20 points et chaque tour terminé 60 points de plus. La prochaine porte est signalée en vert (barre au sol, plots et faisceau) ; la porte de départ est rose. Rouler à contresens affiche « Sens interdit ! » et ne rapporte rien.
- **Grand stade** : un stade de 42 m de rayon, presque deux fois plus large que l’arène classique, avec une île centrale et deux couronnes de plots.
- **Grand circuit** : un grand ovale de 12 portes tracé hors de l’arène classique (de 22 m à 46 m du centre), autour de trois îles. Chaque porte rapporte 25 points et chaque tour 80 points de plus.
- **Anneau géant** : un anneau de 36 m de rayon autour d’une île de 25 m, avec 14 portes, entièrement au-delà de l’arène classique. Mêmes points que le Grand circuit.
- **Méga karting** : une arène de 74 m de rayon. Elle contient un circuit de karting, long de 344 m et large de 13 m, qui occupe presque toute la surface (il s’étend de 26 m à 72 m du centre, jusqu’à 3 m de la paroi) : longue ligne droite, virage rapide, chicane, épingle et courbes en S. Seize portes ponctuent le tracé ; chaque porte rapporte 25 points et chaque tour 100 points de plus. Des bordures de piste (vibreurs) retiennent les voitures tout le long du tracé ; six îles occupent le centre et seize plots marquent le tour de l’arène.
- **Montagnes russes** : un grand circuit, avec une arène de 96 m de rayon (la paroi recule à 97,4 m). La piste mesure plus de 540 m de long et 15 m de large, et s’élève jusqu’à près de 9 m au-dessus du sol : longues montées, descentes rapides et bosses s’enchaînent sur un tracé qui fait presque tout le tour de l’arène. Le tablier est posé sur des murs latéraux, les voitures et la caméra suivent la pente, et les portes, barres et plots se placent à la hauteur de la piste. Vingt-quatre portes ; chaque porte rapporte 30 points et chaque tour 150 points de plus. Huit îles occupent le centre.
- **Montagnes géantes** : un très grand circuit, avec une arène de 140 m de rayon (la paroi recule à 141,4 m). La piste mesure plus de 1 000 m de long et 17 m de large, et s’élève jusqu’à plus de 12 m au-dessus du sol : encore plus de montées, de descentes et de bosses, et un tracé très sinueux qui fait le tour de l’arène. En plus, la piste passe sous elle-même : un tunnel éclairé passe sous un pont de la piste. Trente-deux portes ; chaque porte rapporte 35 points et chaque tour 200 points de plus. Huit îles occupent le centre.
- **Montagnes titan** : le plus grand circuit du jeu, avec une arène de 240 m de rayon (la paroi recule à 241,4 m). La piste mesure plus de 2 300 m de long et 34 m de large, deux fois plus large que celle des Montagnes géantes, et s’élève jusqu’à 20 m au-dessus du sol : quatre longues rangées en lacets reliées par des virages larges, avec des montées, des descentes et des bosses. Quarante portes ; chaque porte rapporte 40 points et chaque tour 300 points de plus. Neuf îles occupent les bords de l’arène et vingt-quatre plots marquent le tour de l’arène.

Sur les circuits, les portes et les bords de piste suivent le tracé (cercle, ovale ou tracé sinueux de karting). Sur le Méga karting, les Montagnes russes, les Montagnes géantes et les Montagnes titan, le tracé est une courbe fermée définie par des points de contrôle, et les bordures servent de barrières : une voiture ne peut pas couper à travers le centre. Sur les Montagnes russes, les Montagnes géantes et les Montagnes titan, chaque point de contrôle porte aussi une hauteur : la piste monte, descend et forme des bosses. Sur les Montagnes géantes, les deux portions de piste qui se croisent restent séparées : les voitures du pont ne touchent ni les voitures du tunnel ni les obstacles du sol. Les voitures rebondissent contre les obstacles comme contre la paroi, mais sans marquer de points. L’ordinateur sait aussi les éviter et, sur les circuits, il suit le sens imposé et franchit les portes comme vous.

## Paramètres graphiques

Le bouton **Paramètres** du menu principal ouvre un écran pour équilibrer performance et qualité. Il rappelle aussi la liste complète des commandes (clavier, manette et mobile) :

- **Automatique** : le jeu estime la puissance de la machine (cœurs, mémoire, mobile) et ajuste la résolution en direct selon la fluidité mesurée.
- **Performance**, **Équilibré**, **Qualité** : profils fixes qui changent la résolution de rendu, les ombres, les halos, les faisceaux lumineux, les panneaux décoratifs et le nombre de particules.
- **Bas polygones** : comme Performance, mais les objets sont simplifiés (moins de segments pour les cylindres, sphères, anneaux et le tracé du circuit). Pour les machines très limitées.
- **Fil de fer** : mode le plus léger, pour les machines les moins puissantes. Seules les arêtes des objets sont tracées, les faces cachées sont masquées. Il n’y a ni ombres, ni halos, ni faisceaux, ni particules, et la résolution est réduite.

Le choix est enregistré dans le navigateur (`localStorage`) et s’applique immédiatement. `Échap` referme l’écran.

Sur mobile, l’option **Affichage horizontal** fait que la caméra compense l’inclinaison de l’appareil quand vous tournez avec le gyroscope : le décor reste droit et la vue ne change pas. La position au début de la manche sert de point neutre. Le choix reste mémorisé.

L’option **Gyroscope DualSense** ajoute la direction à partir de l’accéléromètre d’une manette DualSense lue par WebHID (les noms affichés gardent le mot « gyroscope »). Le choix de l’axe (roulis, lacet ou tangage) et l’option restent mémorisés. Le bouton « Connecter une DualSense » ouvre le sélecteur du navigateur, « Calibrer le gyroscope » mesure et mémorise l’inclinaison neutre de la manette (manette immobile pendant la mesure), « Tester le gyroscope » affiche la direction et l’accélération en direct pour contrôler le calibrage, et « Recentrer » définit un nouveau point neutre pour la position actuelle. Une manette déjà autorisée se reconnecte seule au chargement de la page et le calibrage enregistré est réappliqué. Les boutons, sticks et gâchettes continuent de fonctionner. Le système est détecté automatiquement (Linux, Windows, macOS) et la méthode choisie s’affiche dans la note sous les boutons.

L’option **Mode simulation** rend l’accélérateur progressif pour tous les pilotes : plus vous l’enfoncez (gâchette de la manette) ou plus vous le maintenez (clavier, bouton tactile), plus le niveau monte et plus la vitesse maximale augmente. Le niveau met environ trois secondes à atteindre son maximum et redescend vite quand vous relâchez. À fond, la vitesse dépasse la vitesse normale (48 au lieu de 30) et le turbo l’augmente encore. Les adversaires ont les mêmes capacités d’accélération que vous : la progression s’applique aussi à eux. Le choix reste mémorisé.

## Sons du moteur (réglages par URL)

Le son du moteur du joueur est synthétisé par l’API Web Audio et suit la vitesse, l’accélérateur, les accélérations et décélérations, et le turbo. Trois variantes sont disponibles, choisies par le paramètre d’URL `engine` :

- `electric` (par défaut) : moteur électrique feutré, avec un souffle d’air, un ronronnement doux et un léger sifflement. Une flamme sonore accompagne le turbo, et la hauteur monte en accélération puis redescend au frein moteur.
- `thermal` : moteur thermique adouci, plus grave et plus rauque, avec un filtre qui s’ouvre à l’effort.
- `classic` : l’ancien son d’origine (dent de scie + carré), gardé pour comparaison.

Le véhicule du joueur utilise toujours le son `electric`. Les cinq véhicules adverses tirent chacun au hasard une des trois variantes au début de chaque manche. Leur son est spatialisé par rapport au joueur : le volume baisse avec la distance (silence au-delà d’une centaine de mètres), le son se place à gauche ou à droite selon leur direction vue par le joueur, et leur hauteur monte quand ils approchent et descend quand ils s’éloignent (effet Doppler lié à la vitesse relative).

Chaque réglage se change par l’URL, sans recharger les fichiers. Les réglages de hauteur, volume et filtre s’appliquent au joueur et aux adversaires. Le paramètre `engine` change la variante du joueur (pour essayer) ; sans lui, le joueur garde `electric`. Les valeurs hors bornes sont ramenées dans la plage autorisée ; une valeur absente ou invalide garde la valeur par défaut.

| Paramètre | Effet | Défaut |
| --- | --- | --- |
| `engine` | variante du joueur : `electric`, `thermal` ou `classic` | `electric` |
| `enginePitch` | hauteur globale (multiplicateur, 0,2 à 4) | 1 |
| `engineIdle` | hauteur au ralenti (multiplicateur, 0,2 à 4) | 1 |
| `engineRange` | écart de hauteur entre ralenti et vitesse max (multiplicateur, 0 à 4) | 1 |
| `engineCurve` | courbe hauteur / vitesse (exposant, 0,2 à 3) | 0,7 (`electric`), 0,85 (`thermal`), 1 (`classic`) |
| `engineVolume` | volume global (multiplicateur, 0 à 3) | 1 |
| `engineFilter` | ouverture du filtre et du souffle (multiplicateur, 0,2 à 5) | 1 |
| `engineQ` | résonance du filtre (0,2 à 6) | 0,9 (`electric`), 2 (`thermal`), 1,4 (`classic`) |
| `engineBreath` | niveau du souffle d’air (multiplicateur, 0 à 3) | 1 |
| `engineDetune` | écart entre les deux oscillateurs (multiplicateur, 0 à 5) | 1 |
| `engineBoost` | effet du turbo : hauteur, flamme et volume (multiplicateur, 0 à 3) | 1 |
| `engineAccel` | réaction aux accélérations (multiplicateur, 0 à 3) | 1 |
| `engineOpponentVolume` | volume des moteurs adverses (multiplicateur, 0 à 4) | 1 |
| `engineDistance` | portée des moteurs adverses (multiplicateur, 0,2 à 5) | 1 |
| `engineDoppler` | force de l’effet Doppler (multiplicateur, 0 à 3) | 1 |

Exemple : `index.html?enginePitch=0.9&engineBreath=1.4&engineBoost=1.3&engineDoppler=1.5`.

## Technique

- `index.html` : structure de la page et interface (HUD, menus, commandes tactiles).
- `styles.css` : mise en page, thème forain néon et adaptations mobiles.
- `js/math.js` : vecteurs, matrices 4×4, caméra et matrice des normales.
- `js/arenas.js` : données des terrains et des tracés (obstacles, points de contrôle, portes).
- `js/renderer.js` : contexte WebGL, shaders GLSL, génération des maillages, arène, obstacles, voitures et particules.
- `js/audio.js` : sons (chocs, turbo, compte à rebours) et moteurs (trois variantes réglables par l’URL, un moteur par voiture avec distance, panoramique et Doppler) synthétisés avec l’API Web Audio.
- `js/game.js` : boucle de jeu, physique arcade, collisions, IA, score, caméra et interface.
- `OPTIMISATIONS.md` : objectif et avancement des optimisations de performance et de qualité du code.
- `js/dualsense/` : modules ES de [herveheritier/dualSenseGyro](https://github.com/herveheritier/dualSenseGyro) (lecture WebHID de la DualSense, calibration, gyroscope et orientation), copiés dans le projet ; `platform.js` détecte le système d’exploitation et choisit la méthode de connexion, et `processor.js` expose en plus le vecteur accéléromètre moyen mesuré au calibrage.
- `js/dualsense-bridge.js` : pont entre le jeu et les modules dualSenseGyro (connexion, reconnexion, recentrage, état de la manette).

Aucun CDN, aucune police distante et aucune dépendance npm ne sont utilisés par le jeu. La seule bibliothèque tierce est dualSenseGyro, incluse dans le dépôt.
