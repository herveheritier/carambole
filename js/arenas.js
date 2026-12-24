/* Données des terrains : obstacles et tracés. Aucune dépendance. */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;

  function ringPosts(radius, count, offset, r, colors) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const a = offset + i * TAU / count;
      list.push({ shape: 'circle', x: Math.sin(a) * radius, z: Math.cos(a) * radius, r: r, color: colors[i % colors.length] });
    }
    return list;
  }

  const ACCENT_PINK = [1.0, 0.3, 0.6];
  const ACCENT_CYAN = [0.16, 0.82, 1.0];
  const ACCENT_AMBER = [1.0, 0.75, 0.25];
  const ACCENT_VIOLET = [0.66, 0.43, 1.0];

  // Terrains : obstacles en cercle (shape 'circle', rayon r) ou en bloc (shape 'box', demi-tailles hw et hd).
  const ARENAS = {
    classic: {
      name: 'Arène classique',
      note: 'L’arène ronde d’origine : aucune cachette, que des carambolages.',
      obstacles: []
    },
    bumpers: {
      name: 'Parc à obstacles',
      note: 'Un vaste parc : un pilier central, six tampons, six bornes et de longues distances pour de grandes charges.',
      bound: 45.2,
      startRadius: 26.4,
      obstacles: [{ shape: 'circle', x: 0, z: 0, r: 3.0, kind: 'island', color: ACCENT_PINK }]
        .concat(ringPosts(20.0, 6, 0, 1.2, [ACCENT_AMBER, ACCENT_VIOLET]))
        .concat(ringPosts(36.4, 6, Math.PI / 6, 1.0, [ACCENT_CYAN, ACCENT_PINK]))
    },
    ring: {
      name: 'L’anneau',
      note: 'Une grande île occupe le centre : le circuit fait le tour et les dépassements se jouent à l’extérieur.',
      obstacles: [{ shape: 'circle', x: 0, z: 0, r: 7.9, kind: 'island', color: ACCENT_VIOLET }]
        .concat(ringPosts(17.6, 4, Math.PI / 4, 0.95, [ACCENT_CYAN, ACCENT_AMBER]))
    },
    eight: {
      name: 'Double anneau',
      note: 'Deux îles côte à côte forment un circuit en huit : croisements, sens inverses et belles frayeurs.',
      obstacles: [
        { shape: 'circle', x: -9, z: 0, r: 4.8, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: 9, z: 0, r: 4.8, kind: 'island', color: ACCENT_AMBER }
      ]
    },
    circuit: {
      name: 'Circuit',
      note: 'Un anneau à sens unique : huit portes dans l’ordre. Portes et tours rapportent des points. Suivez la porte verte.',
      obstacles: [{ shape: 'circle', x: 0, z: 0, r: 7.3, kind: 'island', color: ACCENT_CYAN }],
      race: { gates: 8, radius: 15.2, halfSpan: 7.6, points: 20, lapBonus: 60 }
    },
    stadium: {
      name: 'Grand stade',
      note: 'Immense stade : deux couronnes de plots et une île centrale pour de longs sprints et de grandes charges.',
      bound: 42,
      startRadius: 25,
      obstacles: [{ shape: 'circle', x: 0, z: 0, r: 6.2, kind: 'island', color: ACCENT_PINK }]
        .concat(ringPosts(15.5, 8, 0, 1.3, [ACCENT_AMBER, ACCENT_VIOLET]))
        .concat(ringPosts(31.5, 10, Math.PI / 10, 1.15, [ACCENT_CYAN, ACCENT_PINK]))
    },
    grandcircuit: {
      name: 'Grand circuit',
      note: 'Un grand ovale de douze portes hors de l’arène classique : trois îles au centre, 25 points par porte.',
      bound: 48,
      obstacles: [
        { shape: 'circle', x: 0, z: 0, r: 9, kind: 'island', color: ACCENT_PINK },
        { shape: 'circle', x: -17.5, z: 0, r: 6.5, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: 17.5, z: 0, r: 6.5, kind: 'island', color: ACCENT_AMBER }
      ],
      race: { gates: 12, rx: 38, rz: 30, halfSpan: 8, points: 25, lapBonus: 80 }
    },
    giantloop: {
      name: 'Anneau géant',
      note: 'Un anneau de 36 m de rayon autour d’une immense île : quatorze portes, 25 points par porte.',
      bound: 48,
      obstacles: [{ shape: 'circle', x: 0, z: 0, r: 25, kind: 'island', color: ACCENT_VIOLET }],
      race: { gates: 14, radius: 36, halfSpan: 9, points: 25, lapBonus: 80 }
    },
    megakart: {
      name: 'Méga karting',
      note: 'Un circuit de karting de 344 m : ligne droite, chicane, épingle et courbes en S. Seize portes et 100 points par tour.',
      bound: 74,
      obstacles: [
        { shape: 'circle', x: 5, z: 0.5, r: 8.6, kind: 'island', color: ACCENT_PINK },
        { shape: 'circle', x: -15, z: 13.5, r: 5.0, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: 22, z: 16, r: 5.4, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: -23.5, z: -18, r: 6.4, kind: 'island', color: ACCENT_VIOLET },
        { shape: 'circle', x: 2, z: 18.5, r: 3.2, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: -10.5, z: -8.5, r: 3.4, kind: 'island', color: ACCENT_CYAN }
      ].concat(ringPosts(73.3, 16, 0, 0.7, [ACCENT_AMBER, ACCENT_CYAN])),
      race: {
        gates: 16, halfSpan: 6.5, points: 25, lapBonus: 100,
        path: [
          [8, 47.5], [30, 44.5], [46, 37.5], [56, 23.5], [54.5, 6], [46, -5], [37.5, -13.5], [34.5, -27.5], [22, -33], [3.5, -33],
          [-13.5, -42], [-33, -47.5], [-50.5, -40.5], [-56, -23.5], [-51.5, -6], [-38.5, 0.5], [-32, 13.5], [-37.5, 27.5], [-29, 40.5], [-18, 47.5]
        ]
      }
    },
    mountains: {
      name: 'Montagnes russes',
      note: 'Plus de 540 m de piste, montées jusqu’à 9 m et bosses. Vingt-quatre portes, 150 points par tour.',
      bound: 96,
      obstacles: [
        { shape: 'circle', x: 0, z: 0, r: 16, kind: 'island', color: ACCENT_VIOLET },
        { shape: 'circle', x: -2, z: 34, r: 7, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: 2, z: 48, r: 6, kind: 'island', color: ACCENT_PINK },
        { shape: 'circle', x: 34, z: 14, r: 6, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: -38, z: 16, r: 7, kind: 'island', color: ACCENT_PINK },
        { shape: 'circle', x: 30, z: -26, r: 6, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: -32, z: -30, r: 8, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: 0, z: -48, r: 8, kind: 'island', color: ACCENT_VIOLET }
      ],
      race: {
        gates: 24, halfSpan: 7.5, points: 30, lapBonus: 150,
        // Points de contrôle [x, z, hauteur] : montées, descentes et bosses.
        path: [
          [8, 84, 0], [30, 82, 3], [50, 72, 6.2], [66, 56, 8.8], [76, 38, 7.5], [72, 18, 3.8], [62, 2, 1.0], [72, -16, 0.4], [80, -36, 2.5], [68, -54, 5.6],
          [50, -70, 8.2], [30, -82, 6.2], [10, -84, 2.4], [-10, -84, 4.8], [-30, -80, 1.4], [-50, -70, 4.2], [-68, -54, 6.8], [-78, -36, 4.0], [-82, -16, 0.6], [-76, 4, 3.2],
          [-80, 26, 6.4], [-68, 48, 8.6], [-48, 62, 5.2], [-26, 74, 2.0], [-6, 82, 1.6]
        ]
      }
    },
    giantmountains: {
      name: 'Montagnes géantes',
      note: 'Le plus grand circuit : plus de 1 000 m de piste, un tunnel sous un pont, trente-deux portes et 200 points par tour.',
      bound: 140,
      obstacles: [
        { shape: 'circle', x: 52, z: 32, r: 5, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: -16, z: 42, r: 9, kind: 'island', color: ACCENT_PINK },
        { shape: 'circle', x: 4, z: -64, r: 7, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: -2, z: -12, r: 4, kind: 'island', color: ACCENT_VIOLET },
        { shape: 'circle', x: -68, z: 30, r: 8, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: 34, z: -62, r: 6, kind: 'island', color: ACCENT_VIOLET },
        { shape: 'circle', x: 0, z: 70, r: 8, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: -60, z: 68, r: 7, kind: 'island', color: ACCENT_PINK }
      ],
      race: {
        gates: 32, halfSpan: 8.5, points: 35, lapBonus: 200,
        // Points de contrôle [x, z, hauteur] : montées, descentes et bosses.
        // Le pont (autour de z = 8, x de 40 à 0, à environ 11 m) passe au-dessus du tunnel
        // de la ligne droite nord-sud (x = 20, hauteur 0).
        path: [
          [14, 96, 0.6], [-8, 99, 2.4], [-30, 93, 5.6], [-52, 98, 2.4], [-74, 93, 6.4],
          [-90, 86, 3.4],
          [-98, 66, 9.7], [-89, 38, 8.3], [-99, 12, 5.0], [-90, -14, 7.8], [-100, -40, 3.1],
          [-90, -64, 7.6], [-82, -86, 7.9],
          [-58, -93, 12.5], [-34, -86, 7.3], [-8, -96, 8.4], [18, -88, 7.2], [44, -96, 11.7],
          [70, -88, 7.0], [83, -89, 4.5], [93, -84, 4.9], [97, -72, 8.1],
          [93, -50, 10.8], [99, -26, 6.6], [94, -8, 9.6], [87, 0, 11.2],
          [78, 4, 10.6], [62, 10, 11.8], [40, 6, 11.4], [20, 10, 11.2], [0, 6, 11.6],
          [-22, 10, 10.8], [-40, 2, 8.4],
          [-54, -12, 5.7], [-50, -34, 3.4], [-30, -48, 1.6], [-6, -46, 0.7], [10, -36, 0.4],
          [20, -22, 0.2], [20, -8, 0.0], [20, 4, 0.0], [20, 16, 0.0], [20, 28, 0.3],
          [30, 42, 2.0], [50, 50, 5.5], [62, 64, 3.9], [56, 82, 2.8], [38, 93, 4.8],
          [22, 94, 2.0]
        ]
      }
    },
    titanmountains: {
      name: 'Montagnes titan',
      note: 'Le circuit des records : plus de 2 300 m de piste large de 34 m, montées jusqu’à 20 m et quarante portes.',
      bound: 240,
      obstacles: [
        { shape: 'circle', x: 168, z: 28, r: 10, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: -192, z: -30, r: 11, kind: 'island', color: ACCENT_PINK },
        { shape: 'circle', x: -188, z: 35, r: 9, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: -182, z: -92, r: 9, kind: 'island', color: ACCENT_VIOLET },
        { shape: 'circle', x: -190, z: 95, r: 9, kind: 'island', color: ACCENT_CYAN },
        { shape: 'circle', x: -70, z: -180, r: 11, kind: 'island', color: ACCENT_AMBER },
        { shape: 'circle', x: 10, z: -185, r: 12, kind: 'island', color: ACCENT_PINK },
        { shape: 'circle', x: 90, z: -182, r: 10, kind: 'island', color: ACCENT_VIOLET },
        { shape: 'circle', x: 140, z: -168, r: 8, kind: 'island', color: ACCENT_CYAN }
      ].concat(ringPosts(239.2, 24, 0, 0.8, [ACCENT_AMBER, ACCENT_CYAN])),
      race: {
        gates: 40, halfSpan: 17, points: 40, lapBonus: 300,
        // Points de contrôle [x, z, hauteur] : quatre longues rangées en lacets,
        // reliées par des virages larges, puis un retour par l’est et le nord.
        path: [
          [-112, 116, 1.0], [-75, 126, 4.0], [-35, 116, 8.0], [5, 124, 12.5], [45, 116, 15.5], [85, 124, 11.0], [112, 116, 6.0],
          [136, 110, 3.0], [148, 96, 1.0], [148, 82, 0.5], [138, 68, 0.3],
          [124, 64, 1.2], [96, 58, 5.5], [52, 64, 2.0], [12, 56, 7.5], [-28, 64, 2.5], [-68, 56, 6.0], [-108, 62, 1.0],
          [-136, 54, 0.5], [-150, 38, 0.2], [-152, 16, 0.8], [-138, 2, 2.5],
          [-118, 2, 6.0], [-78, 8, 10.5], [-38, -2, 8.0], [2, 6, 14.0], [42, -2, 17.5], [82, 6, 12.0], [118, 0, 7.0],
          [142, -6, 3.5], [156, -20, 1.2], [158, -40, 0.5], [146, -58, 0.3],
          [128, -62, 1.5], [92, -66, 6.0], [52, -56, 2.0], [12, -64, 8.5], [-28, -56, 3.0], [-68, -64, 10.0], [-108, -58, 4.0],
          [-134, -66, 1.5], [-146, -82, 0.5], [-148, -104, 1.0], [-136, -118, 4.0],
          [-118, -122, 8.0], [-78, -114, 12.0], [-38, -124, 9.0], [2, -116, 15.0], [42, -124, 19.0], [82, -116, 13.0], [120, -122, 8.0],
          [148, -114, 4.0], [175, -96, 1.5], [195, -68, 0.5], [206, -30, 1.0], [207, 10, 3.0], [202, 50, 7.0], [194, 88, 11.0],
          [178, 122, 15.0], [158, 146, 18.0], [130, 168, 20.0], [88, 184, 18.0], [38, 191, 14.0], [-12, 192, 10.0],
          [-60, 187, 7.0], [-105, 178, 5.0], [-140, 166, 4.0], [-160, 150, 3.2], [-162, 132, 2.4], [-148, 118, 1.7], [-128, 114, 1.3]
        ]
      }
    }
  };

  global.CARAMBOLA_ARENAS = ARENAS;
})(window);
