/* Carambole : logique de jeu, physique arcade, IA, caméra et interface. */
(function (global) {
  'use strict';

  const M = global.M;
  const ARENAS = global.CARAMBOLA_ARENAS;
  const TAU = Math.PI * 2;

  const MATCH_TIME = 90;
  // Mode drapeau : manche de 3 minutes, 30 secondes de garde pour gagner.
  const FLAG_MATCH_TIME = 180;
  const FLAG_HOLD_TIME = 30;
  // Course sur circuit : 3 tours. Poursuite : rattraper un rival parti en avance.
  const RACE_LAPS = 3;
  const CHASE_CATCH_DIST = 3.2;
  const CHASE_LEADER_PACE = 0.9;
  const START_RADIUS = 13.2;
  const WALL_LIMIT = 22.6;
  const CAR_RADIUS = 1.25;
  const MIN_PAIR_DIST = CAR_RADIUS * 2;

  const MAX_SPEED = 30;
  const MAX_BOOST_SPEED = 42;
  // Mode simulation : l'accélérateur progressif dépasse la vitesse normale.
  const SIM_MAX_SPEED = 48;
  const SIM_RISE = 1.1;
  const SIM_FALL = 2.6;
  const MAX_REVERSE = 14;
  const ACCEL = 46;
  const BOOST_ACCEL = 72;
  const BRAKE = 60;
  const REVERSE_ACCEL = 26;
  const BOOST_DRAIN = 0.4;
  const BOOST_REGEN = 0.065;
  const MAX_PARTICLES = 1800;
  const SCORE_MIN_CLOSING = 3.4;
  const IMPACT_COOLDOWN = 0.45;

  const QUALITY_STORAGE_KEY = 'carambole.settings.v1';
  const QUALITY_PROFILES = {
    low: { dprCap: 1, scale: 0.7, shadows: false, halos: true, beams: 0, particles: 0.35, decor: false, wireframe: false, lowPoly: false },
    lowpoly: { dprCap: 1, scale: 0.55, shadows: false, halos: true, beams: 0, particles: 0.2, decor: false, wireframe: false, lowPoly: true },
    wire: { dprCap: 1, scale: 0.6, shadows: false, halos: false, beams: 0, particles: 0, decor: false, wireframe: true, lowPoly: false },
    medium: { dprCap: 1.5, scale: 1, shadows: true, halos: true, beams: 3, particles: 0.7, decor: true, wireframe: false, lowPoly: false },
    high: { dprCap: 2, scale: 1.25, shadows: true, halos: true, beams: 6, particles: 1, decor: true, wireframe: false, lowPoly: false }
  };
  const QUALITY_NOTES = {
    auto: 'Le jeu choisit tout seul le réglage selon la puissance de votre machine, puis ajuste la finesse d’image en direct pour garder un rythme fluide.',
    low: 'Résolution réduite, sans ombres ni faisceaux lumineux. À choisir si le jeu manque de fluidité.',
    lowpoly: 'Mode bas polygones : les objets sont simplifiés (moins de facettes), avec une résolution réduite et sans ombres ni faisceaux. Plus fluide que le mode Performance.',
    wire: 'Mode fil de fer : seules les arêtes des objets sont tracées, les faces cachées sont masquées. C’est l’affichage le plus léger, pour les machines les moins puissantes.',
    medium: 'Bon équilibre : résolution normale, ombres et quelques faisceaux lumineux.',
    high: 'Image plus fine, toutes les ombres, les halos et les faisceaux lumineux.'
  };
  const QUALITY_INFO = {
    auto: 'Le jeu choisit selon la puissance de votre machine et s’adapte en direct.',
    wire: 'Affichage en lignes uniquement, sans faces cachées. Le plus léger, pour les machines les moins puissantes.',
    lowpoly: 'Objets simplifiés avec moins de facettes. Plus fluide que Performance.',
    low: 'Résolution réduite, sans ombres ni faisceaux. Pour les petites machines.',
    medium: 'Bon compromis : résolution normale, ombres et quelques faisceaux.',
    high: 'Image plus fine, toutes les ombres, les halos et les faisceaux.'
  };
  const TIER_LABELS = { low: 'Performance', lowpoly: 'Bas polygones', wire: 'Fil de fer', medium: 'Équilibré', high: 'Qualité' };
  const CAROUSEL_VISIBLE = 3;
  const CAROUSEL_CLONES = 3;
  const CAMERA_MODES = ['pursuit', 'onboard', 'far', 'top'];
  const CAMERA_NOTES = {
    pursuit: 'Caméra de poursuite : elle suit la voiture de près, derrière elle.',
    onboard: 'Vue capot : vous voyez la piste depuis l’avant de la voiture.',
    far: 'Vue éloignée : la caméra recule et monte pour montrer plus de terrain.',
    top: 'Vue plongée : la caméra regarde l’arène presque à la verticale.'
  };
  // Niveaux de difficulté : l'adaptation au joueur reste active dans chaque niveau.
  // base = niveau moyen des adversaires, span/min/max = bornes de l'adaptation,
  // aggro = multiplicateur d'agressivité, stalk = ralentir quand un adversaire prend trop d'avance
  // sur le joueur sur un circuit, maxLead = cette avance maximale, en portes de circuit.
  const DIFFICULTIES = {
    easy: {
      label: 'Facile',
      note: 'Les adversaires pilotent comme vous. Sur un circuit, ils peuvent passer devant vous mais restent à portée : vous pouvez les rattraper. Le jeu s’adapte quand même à votre niveau.',
      base: 0.95, span: 0.1, min: 0.85, max: 1.0, aggro: 0.55, stalk: true, maxLead: 0.4
    },
    normal: {
      label: 'Normal',
      note: 'Équilibre de base : les adversaires s’adaptent à votre score, plus rapides si vous dominez, plus lents si vous êtes mené.',
      base: 1.0, span: 0.22, min: 0.78, max: 1.22, aggro: 1, stalk: false, maxLead: 0
    },
    hard: {
      label: 'Difficile',
      note: 'Adversaires plus rapides et plus mordants. Le jeu s’adapte quand même à votre niveau.',
      base: 1.08, span: 0.26, min: 0.9, max: 1.36, aggro: 1.2, stalk: false, maxLead: 0
    },
    expert: {
      label: 'Expert',
      note: 'Adversaires très rapides et agressifs. Le jeu reste adaptatif pour garder le défi.',
      base: 1.16, span: 0.3, min: 0.98, max: 1.5, aggro: 1.4, stalk: false, maxLead: 0
    }
  };
  // Modes de jeu : carambolage, drapeau, et deux courses réservées aux circuits.
  const MODES = {
    standard: {
      label: 'Carambolage',
      note: 'Le mode classique : percutez vos rivaux pour marquer des points pendant 90 secondes.'
    },
    flag: {
      label: 'Drapeau',
      note: 'Un drapeau apparaît à un emplacement libre du terrain. Attrapez-le et gardez-le 30 secondes pour gagner. Si on vous percute, le drapeau passe à l’attaquant. La manche dure 3 minutes.'
    },
    race3: {
      label: 'Course 3 tours',
      circuitOnly: true,
      note: 'Course sur circuit : le premier à franchir 3 tours gagne. Si le terrain choisi n’est pas un circuit, le Circuit est sélectionné automatiquement.'
    },
    chase: {
      label: 'Poursuite',
      circuitOnly: true,
      note: 'Poursuite sur circuit : un rival part en avance. Rattrapez-le (approchez-le à moins de 3 m) avant la fin du temps pour gagner. S’il n’est pas rattrapé à temps, il gagne. Sur un terrain sans circuit, le Circuit est choisi automatiquement.'
    }
  };

  function isRaceMode(mode) {
    return mode === 'race3' || mode === 'chase';
  }

  // Tracé libre d'un circuit : spline de Catmull-Rom fermée passant par les points de contrôle,
  // rééchantillonnée à pas constant. Chaque point porte sa tangente et sa normale.
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
    const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
    const a0 = p0[2] || 0, a1 = p1[2] || 0, a2 = p2[2] || 0, a3 = p3[2] || 0;
    const y = 0.5 * ((2 * a1) + (-a0 + a2) * t + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t2 + (-a0 + 3 * a1 - 3 * a2 + a3) * t3);
    return [x, z, Math.max(0, y)];
  }

  function buildPathTrack(race) {
    const ctrl = race.path;
    const n = ctrl.length;
    const sub = 24;
    const raw = [];
    let elevated = false;
    for (let i = 0; i < n; i++) {
      if (ctrl[i][2] > 0.01) elevated = true;
    }
    for (let i = 0; i < n; i++) {
      const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
      for (let j = 0; j < sub; j++) raw.push(catmullRom(p0, p1, p2, p3, j / sub));
    }
    raw.push(raw[0]);
    const cum = [0];
    for (let i = 1; i < raw.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    }
    const length = cum[cum.length - 1];
    const count = Math.max(8, Math.round(length / 1.6));
    const step = length / count;
    const pts = [];
    let k = 0;
    let heightMax = 0;
    for (let i = 0; i < count; i++) {
      const s = i * step;
      while (k < cum.length - 2 && cum[k + 1] < s) k++;
      const seg = Math.max(1e-9, cum[k + 1] - cum[k]);
      const t = (s - cum[k]) / seg;
      const a = raw[k], b = raw[k + 1];
      const y = a[2] + (b[2] - a[2]) * t;
      if (y > heightMax) heightMax = y;
      pts.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: y, tx: 0, tz: 0, nx: 0, nz: 0, slope: 0 });
    }
    for (let i = 0; i < count; i++) {
      const a = pts[(i - 1 + count) % count], b = pts[(i + 1) % count];
      let tx = b.x - a.x, tz = b.z - a.z;
      const l = Math.hypot(tx, tz) || 1;
      tx /= l; tz /= l;
      pts[i].tx = tx; pts[i].tz = tz;
      pts[i].nx = -tz; pts[i].nz = tx;
      pts[i].slope = (b.y - a.y) / (2 * step);
    }
    // Croisement : là où la piste passe au-dessus d'elle-même, la partie basse devient
    // un tunnel (plafond posé sous le tablier du haut) et la partie haute un pont dont
    // les murs latéraux s'arrêtent à l'épaisseur du tablier.
    // Sans hauteur (tracé plat), il ne peut pas y avoir de croisement : on saute l'étape.
    if (elevated) {
      const half = race.halfSpan;
      const slab = 0.55;
      const tunnelClear = half - 1;
      const bridgeClear = half * 2 + 2;
      for (let i = 0; i < count; i++) {
        const a = pts[i];
        let hasHigher = false, hasLower = false, roof = Infinity;
        for (let j = 0; j < count; j++) {
          const dij = Math.abs(j - i);
          if (Math.min(dij, count - dij) < 40) continue;
          const b = pts[j];
          const dx = b.x - a.x, dz = b.z - a.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > bridgeClear * bridgeClear) continue;
          if (b.y - a.y > 2.5) {
            hasHigher = true;
            if (d2 < tunnelClear * tunnelClear && b.y < roof) roof = b.y;
          } else if (a.y - b.y > 2.5) {
            hasLower = true;
          }
        }
        if (roof < Infinity) { a.tunnel = true; a.roofY = roof - slab; }
        if (hasLower) a.bridge = true;
      }
    }
    return { halfSpan: race.halfSpan, length: length, step: step, count: count, pts: pts, elevated: elevated, heightMax: heightMax };
  }

  // Point du tracé le plus proche d'une position : point, distance, abscisse curviligne, tangente et normale.
  // Une hauteur de référence (yRef) évite de confondre le pont et le tunnel quand la piste se croise.
  // hint (facultatif) donne l'indice connu précédemment : on ne cherche qu'autour de lui,
  // avec repli sur une recherche complète si le minimum tombe au bord ou sans hint.
  // out (facultatif) est un objet réutilisé pour éviter une allocation par appel.
  const TRACK_HINT_WINDOW = 14;
  function nearestOnTrack(track, x, z, yRef, hint, out) {
    const pts = track.pts;
    const n = track.count;
    const useY = typeof yRef === 'number';
    const useHint = typeof hint === 'number' && hint >= 0 && hint < n && n > TRACK_HINT_WINDOW * 2 + 1;
    let best = Infinity, bi = 0, bt = 0, bx = 0, bz = 0;
    let edgeHit = false;
    const passes = useHint ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      let base = 0, cnt = n;
      if (pass === 0 && useHint) {
        base = hint - TRACK_HINT_WINDOW;
        cnt = TRACK_HINT_WINDOW * 2 + 1;
      } else if (pass === 1) {
        best = Infinity;
        bi = 0;
        edgeHit = false;
      }
      for (let k = 0; k < cnt; k++) {
        let i = base + k;
        if (i < 0) i += n; else if (i >= n) i -= n;
        const a = pts[i], b = pts[(i + 1) % n];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l2 = dx * dx + dz * dz || 1;
        let t = ((x - a.x) * dx + (z - a.z) * dz) / l2;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        const qx = a.x + dx * t, qz = a.z + dz * t;
        const d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz);
        let score = d2;
        if (useY) {
          const dy = a.y + (b.y - a.y) * t - yRef;
          score += dy * dy;
        }
        if (score < best) {
          best = score; bi = i; bt = t; bx = qx; bz = qz;
          if (pass === 0 && useHint) edgeHit = (k === 0 || k === cnt - 1);
        }
      }
      if (pass === 0 && useHint && !edgeHit) break;
    }
    const bestDist = Math.sqrt((x - bx) * (x - bx) + (z - bz) * (z - bz));
    const a = pts[bi], b = pts[(bi + 1) % n];
    const tx = a.tx + (b.tx - a.tx) * bt, tz = a.tz + (b.tz - a.tz) * bt;
    const tl = Math.sqrt(tx * tx + tz * tz) || 1;
    const res = out || {};
    res.x = bx; res.z = bz; res.dist = bestDist; res.idx = bi; res.s = (bi + bt) * track.step;
    res.y = a.y + (b.y - a.y) * bt; res.slope = a.slope + (b.slope - a.slope) * bt;
    res.tx = tx / tl; res.tz = tz / tl; res.nx = -tz / tl; res.nz = tx / tl;
    return res;
  }

  // Point du tracé à une abscisse curviligne donnée (boucle fermée).
  function trackPointAt(track, s, out) {
    const n = track.count;
    let u = s / track.step;
    u = ((u % n) + n) % n;
    const i = Math.floor(u), f = u - i;
    const a = track.pts[i], b = track.pts[(i + 1) % n];
    const tx0 = a.tx + (b.tx - a.tx) * f, tz0 = a.tz + (b.tz - a.tz) * f;
    const tl = Math.sqrt(tx0 * tx0 + tz0 * tz0) || 1;
    const tx = tx0 / tl, tz = tz0 / tl;
    const res = out || {};
    res.x = a.x + (b.x - a.x) * f; res.z = a.z + (b.z - a.z) * f;
    res.y = a.y + (b.y - a.y) * f; res.slope = a.slope + (b.slope - a.slope) * f;
    res.tx = tx; res.tz = tz; res.nx = -tz; res.nz = tx;
    return res;
  }

  // Portes d'un circuit : segments que les voitures coupent dans le sens imposé (angle croissant).
  // Le tracé est un cercle (rayon « radius »), un ovale (demi-axes « rx » et « rz »)
  // ou un tracé libre (« path ») : liste de points de contrôle d'une spline fermée.
  function buildGates(arena, trackArg) {
    const gates = [];
    const race = arena && arena.race;
    if (!race) return gates;
    const rx = race.rx || race.radius;
    const rz = race.rz || race.radius;
    const half = race.halfSpan;
    const inset = 0.55;
    if (race.path) {
      const track = trackArg || buildPathTrack(race);
      for (let i = 0; i < race.gates; i++) {
        const idx = Math.round(i * track.count / race.gates) % track.count;
        const p = track.pts[idx];
        gates.push({
          index: i,
          angle: Math.atan2(p.nx, p.nz),
          x: p.x,
          y: p.y || 0,
          z: p.z,
          ax: p.x - p.nx * (half - inset),
          az: p.z - p.nz * (half - inset),
          bx: p.x + p.nx * (half - inset),
          bz: p.z + p.nz * (half - inset),
          tx: p.tx,
          tz: p.tz,
          reach: half + 1.5,
          barLen: half * 2 - inset * 2,
          p0x: p.x - p.nx * (half - inset),
          p0z: p.z - p.nz * (half - inset),
          p1x: p.x + p.nx * (half - inset),
          p1z: p.z + p.nz * (half - inset),
          isFinish: i === 0
        });
      }
      return gates;
    }
    for (let i = 0; i < race.gates; i++) {
      const a = i * TAU / race.gates;
      const sx = Math.sin(a), cz = Math.cos(a);
      const tx = rx * cz, tz = -rz * sx;
      const tl = Math.hypot(tx, tz) || 1;
      gates.push({
        index: i,
        angle: a,
        x: sx * rx,
        z: cz * rz,
        ax: sx * (rx - half),
        az: cz * (rz - half),
        bx: sx * (rx + half),
        bz: cz * (rz + half),
        tx: tx / tl,
        tz: tz / tl,
        reach: half + 1.5,
        barLen: half * 2 - inset * 2,
        p0x: sx * (rx - half + inset),
        p0z: cz * (rz - half + inset),
        p1x: sx * (rx + half - inset),
        p1z: cz * (rz + half - inset),
        isFinish: i === 0
      });
    }
    return gates;
  }

  // Intersection entre le trajet d'une voiture (P→Q) et une porte (A→B). Renvoie t dans [0,1], ou -1.
  function segmentHit(px, pz, qx, qz, ax, az, bx, bz) {
    const rx = qx - px, rz = qz - pz;
    const sx = bx - ax, sz = bz - az;
    const den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return -1;
    const t = ((ax - px) * sz - (az - pz) * sx) / den;
    const u = ((ax - px) * rz - (az - pz) * rx) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return -1;
    return t;
  }

  const CAR_DEFS = [
    { name: 'VOUS', color: [0.16, 0.86, 1.0], isPlayer: true, turnRate: 2.55, playerBias: 1, aggression: 1, wobblePhase: 0 },
    { name: 'MISS FLASH', color: [1.0, 0.25, 0.56], turnRate: 2.6, playerBias: 1.4, aggression: 0.95, wobblePhase: 0.4 },
    { name: 'TONNERRE', color: [1.0, 0.76, 0.2], turnRate: 2.35, playerBias: 1.05, aggression: 1.08, wobblePhase: 2.1 },
    { name: 'TURBO LOU', color: [0.3, 0.92, 0.45], turnRate: 2.65, playerBias: 1.25, aggression: 0.9, wobblePhase: 4.0 },
    { name: 'LA FUSÉE', color: [0.66, 0.43, 1.0], turnRate: 2.7, playerBias: 1.0, aggression: 1.0, wobblePhase: 1.2 },
    { name: 'BÉTON', color: [1.0, 0.48, 0.18], turnRate: 2.3, playerBias: 1.15, aggression: 1.12, wobblePhase: 5.3 }
  ];

  const SPARK_COLORS = [
    [1.0, 0.86, 0.36],
    [1.0, 0.56, 0.2],
    [1.0, 0.96, 0.82],
    [1.0, 0.32, 0.46]
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function colorCss(c) {
    return 'rgb(' + Math.round(c[0] * 255) + ', ' + Math.round(c[1] * 255) + ', ' + Math.round(c[2] * 255) + ')';
  }

  function formatScore(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  }

  function playerInput() {
    return { throttle: 0, steer: 0, boost: false };
  }

  function deadZone(v) {
    if (Math.abs(v) < 0.16) return 0;
    return M.clamp((v - Math.sign(v) * 0.16) / 0.84, -1, 1);
  }

  function padButton(buttons, i) {
    const b = buttons[i];
    if (!b) return 0;
    return typeof b === 'object' ? (b.value || 0) : (b ? 1 : 0);
  }

  function compareCars(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if (b.hits !== a.hits) return b.hits - a.hits;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.id - b.id;
  }

  class Game {
    constructor() {
      this.canvas = $('gl-canvas');
      this.renderer = new global.Renderer(this.canvas);
      this.audio = new global.GameAudio();

      this.dom = {
        hud: $('hud'),
        menu: $('menu'),
        settings: $('settings'),
        pause: $('pause'),
        results: $('results'),
        error: $('webgl-error'),
        qualityNote: $('quality-note'),
        deviceNote: $('device-note'),
        horizontalView: $('horizontal-view'),
        simulation: $('simulation-mode'),
        dualsenseGyro: $('dualsense-gyro'),
        dualsenseAxis: $('dualsense-axis'),
        dualsenseConnect: $('dualsense-connect'),
        dualsenseCalibrate: $('dualsense-calibrate'),
        dualsenseRecenter: $('dualsense-recenter'),
        dualsenseTestToggle: $('dualsense-test-toggle'),
        dualsenseTestPanel: $('dualsense-test-panel'),
        dualsenseTestMarker: $('dualsense-test-marker'),
        dualsenseTestReadout: $('dualsense-test-readout'),
        dualsenseTestRates: $('dualsense-test-rates'),
        dualsenseTestBias: $('dualsense-test-bias'),
        dualsenseNote: $('dualsense-note'),
        cameraNote: $('camera-note'),
        arenaNote: $('arena-note'),
        arenaCounter: $('arena-counter'),
        arenaViewport: $('arena-viewport'),
        arenaTrack: $('arena-track'),
        arenaPrev: $('arena-prev'),
        arenaNext: $('arena-next'),
        modeNote: $('mode-note'),
        modeCounter: $('mode-counter'),
        modeViewport: $('mode-viewport'),
        modeTrack: $('mode-track'),
        modePrev: $('mode-prev'),
        modeNext: $('mode-next'),
        difficultyNote: $('difficulty-note'),
        difficultyCounter: $('difficulty-counter'),
        difficultyViewport: $('difficulty-viewport'),
        difficultyTrack: $('difficulty-track'),
        difficultyPrev: $('difficulty-prev'),
        difficultyNext: $('difficulty-next'),
        qualityViewport: $('quality-viewport'),
        qualityTrack: $('quality-track'),
        qualityPrev: $('quality-prev'),
        qualityNext: $('quality-next'),
        qualityCounter: $('quality-counter'),
        qualityInfo: $('info-quality'),
        qualityInfoBtn: $('quality-info-btn'),
        cameraViewport: $('camera-viewport'),
        cameraTrack: $('camera-track'),
        cameraPrev: $('camera-prev'),
        cameraNext: $('camera-next'),
        cameraCounter: $('camera-counter'),
        cameraInfo: $('info-camera'),
        cameraInfoBtn: $('camera-info-btn'),
        raceHud: $('race-hud'),
        raceLap: $('race-lap'),
        raceGate: $('race-gate'),
        flagHud: $('flag-hud'),
        flagOwner: $('flag-owner'),
        flagTimer: $('flag-timer'),
        statsHud: $('stats-hud'),
        speedValue: $('speed-value'),
        fpsValue: $('fps-value'),
        countdown: $('countdown'),
        hurtFlash: $('hurt-flash'),
        muteBtn: $('mute-btn'),
        scorePanel: document.querySelector('.score-panel'),
        scoreValue: $('score-value'),
        timerPanel: document.querySelector('.timer-panel'),
        timerValue: $('timer-value'),
        boostPanel: $('boost-panel'),
        boostFill: $('boost-fill'),
        leaderboardList: $('leaderboard-list'),
        controlsHint: $('controls-hint'),
        touchControls: $('touch-controls'),
        toastLayer: $('toast-layer'),
        resultTitle: $('result-title'),
        resultSubtitle: $('result-subtitle'),
        resultList: $('result-list'),
        statScore: $('stat-score'),
        statHits: $('stat-hits'),
        statBest: $('stat-best')
      };
      this.overlays = {
        menu: this.dom.menu,
        settings: this.dom.settings,
        pause: this.dom.pause,
        results: this.dom.results,
        error: this.dom.error
      };

      this.state = 'menu';
      this.time = 0;
      this.playTime = 0;
      this.matchTime = MATCH_TIME;
      this.flag = { active: false, x: 0, y: 0, z: 0, holder: null, holdTime: 0, winner: null };
      // Modes de course : vainqueur, lièvre de la poursuite et temps de chasse.
      this.raceWinner = null;
      this.chaseLeader = null;
      this.chaseHeadStart = 0;
      this.chaseCaught = false;
      this.chaseElapsed = 0;
      // Niveau adaptatif des adversaires : 1 = niveau de base, ajusté selon l'écart de score.
      this.aiLevel = 1;
      this.countdown = 0;
      this.countdownShown = '';
      this.goFlash = 0;
      this.confettiTimer = 0;
      this.confettiTick = 0;
      this.hintTime = 0;

      this.cars = CAR_DEFS.map(function (def, i) {
        return {
          id: i,
          name: def.name,
          color: def.color,
          colorCss: colorCss(def.color),
          isPlayer: !!def.isPlayer,
          turnRate: def.turnRate,
          playerBias: def.playerBias,
          aggression: def.aggression,
          wobblePhase: def.wobblePhase,
          wobbleFreq: 1.7 + i * 0.23,
          x: 0, z: 0, y: 0, pitch: 0, px: 0, pz: 0, vx: 0, vz: 0, angle: 0, angularVel: 0, steer: 0, simLevel: 0,
          boost: 0.55, boostLocked: false, boosting: false, wasBoosting: false, flameAcc: 0,
          engineVariant: null,
          stun: 0, score: 0, hits: 0, bestHit: 0,
          input: playerInput(),
          aiThink: 0, target: -1, stuck: 0, reverseTimer: 0, aiBoostTimer: 0, aiBoostCooldown: 1.5,
          aiRest: 0, aiWanderX: 0, aiWanderZ: 0,
          gateNext: 0, laps: 0, gatesPassed: 0, trackIdx: -1, finishPos: 0,
          wrongT: 0, wrongWarned: false, laneOffset: ((i % 3) - 1) * 2.2,
          lastWallHit: -10, lastBumper: null, lastBumperTime: -10
        };
      });
      this.player = this.cars[0];

      this.particles = [];
      this.particlePool = [];
      this.lastImpact = Object.create(null);
      this.lastWrongToast = -10;

      this.keys = { up: false, down: false, left: false, right: false, boost: false };
      this.touch = { up: false, down: false, left: false, right: false, boost: false };
      this.touchButtons = Array.prototype.slice.call(document.querySelectorAll('.touch-btn'));
      this.pad = { steer: 0, gas: 0, brake: 0, boost: false };
      this.padStart = false;
      this.padConnected = false;
      // Gyroscope de la manette DualSense, lu via WebHID (dualSenseGyro).
      this.dualsense = { api: null, supported: false, connected: false, steer: 0, roll: 0, error: '', calibrating: false, calibrationPercent: -1, calibrationStart: 0, testing: false, testNext: 0 };
      this.gyro = {
        available: typeof global.DeviceOrientationEvent !== 'undefined',
        listening: false,
        asking: false,
        neutral: null,
        neutralRoll: null,
        roll: 0,
        smooth: 0,
        steer: 0
      };

      this.camera = { eye: [0, 15, 29], target: [0, 1.2, 0], fov: 54, roll: 0 };
      this.camPos = [0, 15, 29];
      this.camTarget = [0, 1.2, 0];
      // Tableaux et objets de travail réutilisés chaque image (évite les allocations).
      this._camDesired = [0, 0, 0];
      this._camTarget = [0, 0, 0];
      this._scratch = { near: {}, seek: {}, pointA: {}, pointB: {} };
      this.scene = {
        time: 0, flag: null, camera: this.camera, cars: this.cars, player: this.player,
        firstPerson: false, particles: this.particles, arena: 'classic', bound: WALL_LIMIT,
        race: null, track: null, obstacles: [], gates: [], nextGate: 0
      };
      this._flagScene = { x: 0, y: 0, z: 0, color: [1.0, 0.82, 0.25] };
      this.camFov = 54;
      this.cameraRoll = 0;
      this.shake = 0;
      this.snapCamera = false;

      this.hudVisible = false;
      this.lbEls = [];
      this.lbLastScores = [];
      this.lbOrder = [];
      this.hudFlags = { urgent: false, boostActive: false, boostEmpty: false, wrong: false };
      this.lastScoreShown = -1;
      this.lastTimerShown = '';
      this.lastBoostShown = -1;
      this.lastLbUpdate = -1;

      this.muted = false;
      this.hurtFlashTimer = 0;

      // Qualité graphique : mode automatique ou profil imposé, mémorisé localement.
      this.settingsOpen = false;
      // Menu principal masqué après une période sans activité clavier ou souris.
      this.menuIdleDelay = 6000;
      this.menuIdle = false;
      this.lastActivity = performance.now();
      this.qualityRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="quality"]'));
      this.cameraRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="camera"]'));
      // Boutons d’information des paramètres : chaque commentaire reste masqué tant qu’on ne clique pas.
      this.infoButtons = Array.prototype.slice.call(document.querySelectorAll('#settings .info-btn'));
      const nav = global.navigator || {};
      this.hardwareCores = nav.hardwareConcurrency || 0;
      this.hardwareMemory = nav.deviceMemory || 0;
      this.detectedTier = this.detectTier();
      this.settings = this.readStoredSettings();
      this.qualityMode = this.loadQualityMode();
      this.horizontalView = this.loadHorizontalView();
      this.simulation = this.loadSimulation();
      this.dualsenseGyro = this.loadDualsenseGyro();
      this.dualsenseGyroAxis = this.loadDualsenseAxis();
      this.dualsenseBias = this.loadDualsenseBias();
      this.cameraMode = this.loadCameraMode();
      this.activeTier = this.detectedTier;
      this.autoScale = 1;
      this.adaptTimer = 0;
      this.frameEma = 1 / 60;
      // Accélération lissée du joueur, transmise au son du moteur.
      this.enginePrevSpeed = 0;
      this.engineAccel = 0;
      this.carsAudioOn = false;

      // Terrain choisi dans le menu (mémorisé avec les réglages graphiques).
      this.arenaRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="arena"]'));
      this.difficultyRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="difficulty"]'));
      this.modeRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="mode"]'));
      this.carouselIndex = { arena: 0, quality: 0, camera: 0, difficulty: 0, mode: 0 };
      this.carouselPos = {};
      this.carouselWrap = {};
      this.carouselSnapTimer = {};
      this.setupCarouselClones('arena');
      this.setupCarouselClones('quality');
      this.setupCarouselClones('camera');
      this.setupCarouselClones('difficulty');
      this.setupCarouselClones('mode');
      this.trackCache = {};
      this.gatesCache = {};
      this.arenaId = this.loadArenaId();
      this.difficulty = this.loadDifficulty();
      this.difficultyDef = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
      this.mode = this.loadMode();
      // Un mode de course ne s'utilise que sur un circuit : sinon on prend le Circuit.
      if (MODES[this.mode].circuitOnly && !(ARENAS[this.arenaId] && ARENAS[this.arenaId].race)) {
        this.arenaId = 'circuit';
      }
      this.loadArena(this.arenaId);
      this.lastRaceLap = '';
      this.lastRaceGate = '';
      this.lastFlagOwner = '';
      this.lastFlagTimer = '';

      this.buildLeaderboard();
      this.bindUI();
      this.bindInput();
      this.applyQuality();
      this.applyHorizontalView();
      this.applySimulation();
      this.applyDualsenseGyro();
      this.initDualsense();
      this.syncCameraUI();
      this.syncArenaUI();
      this.syncDifficultyUI();
      this.syncModeUI();

      this.resetRound();
      this.state = 'menu';
      this.showHud(false);
      this.showOverlay('menu');

      this.lastTs = performance.now();
      this.frame = this.frame.bind(this);
      global.requestAnimationFrame(this.frame);
    }

    /* ---------------- Interface ---------------- */

    buildLeaderboard() {
      const list = this.dom.leaderboardList;
      this.lbEls = [];
      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        const li = document.createElement('li');
        li.className = 'lb-row' + (car.isPlayer ? ' is-player' : '');

        const rank = document.createElement('span');
        rank.className = 'lb-rank';
        rank.textContent = '–';

        const dot = document.createElement('span');
        dot.className = 'lb-dot';
        dot.style.setProperty('--dot', car.colorCss);

        const name = document.createElement('span');
        name.className = 'lb-name';
        name.textContent = car.name;

        const score = document.createElement('span');
        score.className = 'lb-score';
        score.textContent = '0';

        li.appendChild(rank);
        li.appendChild(dot);
        li.appendChild(name);
        li.appendChild(score);
        list.appendChild(li);
        this.lbEls[car.id] = { li: li, rank: rank, score: score };
      }
    }

    updateLeaderboard(force) {
      if (!force && !this.hudVisible) return;
      const raceMode = isRaceMode(this.mode);
      const sorted = raceMode ? this.raceStandings() : this.cars.slice().sort(compareCars);
      const order = this.lbOrder;
      let needReorder = force || order.length !== sorted.length;
      for (let i = 0; i < sorted.length; i++) {
        const car = sorted[i];
        const el = this.lbEls[car.id];
        const rankText = String(i + 1);
        if (el.rank.textContent !== rankText) el.rank.textContent = rankText;

        const shown = raceMode ? this.raceStandingText(car) : formatScore(car.score);
        const prev = this.lbLastScores[car.id];
        if (force) {
          el.score.textContent = shown;
          el.li.classList.remove('score-pop');
        } else if (prev !== shown) {
          el.score.textContent = shown;
          el.li.classList.remove('score-pop');
          void el.li.offsetWidth;
          el.li.classList.add('score-pop');
        }
        this.lbLastScores[car.id] = shown;
        if (order[i] !== car.id) needReorder = true;
        order[i] = car.id;
      }
      // On ne déplace les lignes que si l'ordre a changé (évite une mise en page par tick).
      if (needReorder) {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < sorted.length; i++) {
          frag.appendChild(this.lbEls[sorted[i].id].li);
        }
        this.dom.leaderboardList.appendChild(frag);
      }
    }

    showHud(visible) {
      this.hudVisible = !!visible;
      this.dom.hud.classList.toggle('hidden', !visible);
      this.dom.touchControls.classList.toggle('hidden', !visible);
    }

    showOverlay(name) {
      const keys = Object.keys(this.overlays);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        this.overlays[key].classList.toggle('hidden', key !== name);
      }
      if (name === 'menu') this.resetMenuIdle();
      else if (this.menuIdle) this.setMenuIdle(false);
    }

    resetMenuIdle() {
      this.lastActivity = performance.now();
      this.setMenuIdle(false);
    }

    setMenuIdle(idle) {
      idle = !!idle && this.state === 'menu' && !this.settingsOpen;
      if (this.menuIdle === idle) return;
      this.menuIdle = idle;
      this.dom.menu.classList.toggle('menu-idle', idle);
      if (idle && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    noteActivity() {
      this.lastActivity = performance.now();
      if (this.menuIdle) this.setMenuIdle(false);
    }

    updateMenuIdle() {
      if (this.state !== 'menu' || this.settingsOpen) {
        if (this.menuIdle) this.setMenuIdle(false);
        return;
      }
      if (!this.menuIdle && performance.now() - this.lastActivity >= this.menuIdleDelay) {
        this.setMenuIdle(true);
      }
    }

    showCountdown(text, isGo) {
      const el = this.dom.countdown;
      if (this.countdownShown === text && !isGo) return;
      el.textContent = text;
      el.classList.toggle('go', !!isGo);
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      this.countdownShown = text;
    }

    hideCountdown() {
      this.dom.countdown.classList.remove('show', 'go');
      this.countdownShown = '';
    }

    showToast(text, kind) {
      const layer = this.dom.toastLayer;
      while (layer.children.length >= 2) layer.removeChild(layer.firstChild);
      const el = document.createElement('div');
      el.className = 'toast ' + (kind || 'good');
      el.textContent = text;
      layer.appendChild(el);
      global.setTimeout(function () {
        if (el.parentNode === layer) layer.removeChild(el);
      }, 1150);
    }

    clearToasts() {
      const layer = this.dom.toastLayer;
      while (layer.firstChild) layer.removeChild(layer.firstChild);
    }

    flashHurt() {
      const el = this.dom.hurtFlash;
      el.classList.add('on');
      global.clearTimeout(this.hurtFlashTimer);
      this.hurtFlashTimer = global.setTimeout(function () {
        el.classList.remove('on');
      }, 70);
    }

    toggleMute() {
      this.muted = !this.muted;
      this.audio.setMuted(this.muted);
      this.dom.muteBtn.classList.toggle('muted', this.muted);
      this.dom.muteBtn.setAttribute('aria-pressed', this.muted ? 'true' : 'false');
      this.dom.muteBtn.setAttribute('aria-label', this.muted ? 'Réactiver le son' : 'Couper le son');
      this.dom.muteBtn.title = this.muted ? 'Son coupé (M)' : 'Son (M)';
      if (!this.muted) {
        this.audio.resume();
        this.audio.click();
      }
    }

    /* ---------------- Qualité graphique ---------------- */

    detectTier() {
      const nav = global.navigator || {};
      const cores = this.hardwareCores || 4;
      const mem = this.hardwareMemory || (cores >= 8 ? 8 : 4);
      const ua = nav.userAgent || '';
      const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      let points = 0;
      if (cores >= 8) points += 2;
      else if (cores >= 4) points += 1;
      if (mem >= 8) points += 2;
      else if (mem >= 4) points += 1;
      if (mobile) points -= 1;
      if (points >= 3) return 'high';
      if (points >= 1) return 'medium';
      return 'low';
    }

    // Les réglages sont lus une seule fois au démarrage, puis gardés dans this.settings.
    readStoredSettings() {
      try {
        const raw = global.localStorage.getItem(QUALITY_STORAGE_KEY);
        if (raw) {
          const data = JSON.parse(raw);
          if (data && typeof data === 'object') return data;
        }
      } catch (err) { /* stockage indisponible */ }
      return {};
    }

    loadQualityMode() {
      const data = this.settings;
      if (data && (data.quality === 'auto' || QUALITY_PROFILES[data.quality])) return data.quality;
      return 'auto';
    }

    saveQualityMode() {
      const data = {
        quality: this.qualityMode, arena: this.arenaId, difficulty: this.difficulty, mode: this.mode,
        horizontalView: this.horizontalView, simulation: this.simulation,
        dualsenseGyro: this.dualsenseGyro, dualsenseAxis: this.dualsenseGyroAxis,
        dualsenseBias: this.dualsenseBias, camera: this.cameraMode
      };
      this.settings = data;
      try {
        global.localStorage.setItem(QUALITY_STORAGE_KEY, JSON.stringify(data));
      } catch (err) { /* stockage indisponible */ }
    }

    loadHorizontalView() {
      return !!(this.settings && this.settings.horizontalView);
    }

    setHorizontalView(on) {
      on = !!on;
      if (on === this.horizontalView) return;
      this.horizontalView = on;
      this.saveQualityMode();
      this.applyHorizontalView();
      this.audio.resume();
      this.audio.click();
    }

    // La caméra compense le roulis de l'appareil pour garder toujours la même vue.
    applyHorizontalView() {
      if (this.dom.horizontalView) this.dom.horizontalView.checked = !!this.horizontalView;
    }

    loadDualsenseGyro() {
      return !!(this.settings && this.settings.dualsenseGyro);
    }

    loadDualsenseAxis() {
      const axis = this.settings && this.settings.dualsenseAxis;
      if (axis === 'roll' || axis === 'yaw' || axis === 'pitch') return axis;
      return 'roll';
    }

    loadDualsenseBias() {
      const b = this.settings && this.settings.dualsenseBias;
      // Nouveau format : vecteur accéléromètre de référence (g), de norme proche de 1.
      // Les anciens biais gyro (°/s, proches de zéro) sont ignorés.
      if (b && typeof b.x === 'number' && typeof b.y === 'number' && typeof b.z === 'number' &&
          isFinite(b.x) && isFinite(b.y) && isFinite(b.z) &&
          Math.abs(b.x) < 5 && Math.abs(b.y) < 5 && Math.abs(b.z) < 5) {
        const mag = Math.hypot(b.x, b.y, b.z);
        if (mag > 0.3 && mag < 3) return { x: b.x, y: b.y, z: b.z };
      }
      return null;
    }

    applyDualsenseGyro() {
      if (this.dom.dualsenseGyro) this.dom.dualsenseGyro.checked = !!this.dualsenseGyro;
      if (this.dom.dualsenseAxis) this.dom.dualsenseAxis.value = this.dualsenseGyroAxis;
    }

    syncDualsenseControls() {
      const d = this.dualsense;
      const busy = !!(d && d.calibrating);
      if (this.dom.dualsenseConnect) this.dom.dualsenseConnect.disabled = !d.supported || busy;
      if (this.dom.dualsenseCalibrate) this.dom.dualsenseCalibrate.disabled = !(d.supported && d.connected) || busy;
      if (this.dom.dualsenseRecenter) this.dom.dualsenseRecenter.disabled = !(d.supported && d.connected) || busy;
      if (this.dom.dualsenseAxis) this.dom.dualsenseAxis.disabled = busy;
      // Le test en direct n’a de sens que manette connectée et option active.
      if (d.testing && (!d.supported || !d.connected || !this.dualsenseGyro)) d.testing = false;
      if (this.dom.dualsenseTestToggle) {
        this.dom.dualsenseTestToggle.disabled = !(d.supported && d.connected) || busy;
        this.dom.dualsenseTestToggle.textContent = d.testing ? 'Arrêter le test' : 'Tester le gyroscope';
        this.dom.dualsenseTestToggle.setAttribute('aria-pressed', d.testing ? 'true' : 'false');
      }
      if (this.dom.dualsenseTestPanel) this.dom.dualsenseTestPanel.classList.toggle('hidden', !d.testing);
    }

    toggleDualsenseTest() {
      const d = this.dualsense;
      const api = d.api;
      if (!api || !d.connected || d.calibrating) return;
      d.testing = !d.testing;
      d.testNext = 0;
      this.syncDualsenseControls();
      if (d.testing) this.updateDualsenseTest(api, true);
      this.audio.resume();
      this.audio.click();
    }

    // Affiche en direct l’angle, la direction et la vitesse gyro pour vérifier le calibrage.
    updateDualsenseTest(api, force) {
      const d = this.dualsense;
      if (!d.testing) return;
      const now = performance.now();
      if (!force && now < d.testNext) return;
      d.testNext = now + 60;
      const DEG = 180 / Math.PI;
      const labels = { roll: 'roulis', yaw: 'lacet', pitch: 'tangage' };
      const fmt = function (v) {
        const n = (v === 0 ? 0 : v);
        return (n > 0 ? '+' : '') + n.toFixed(2);
      };
      if (this.dom.dualsenseTestMarker) {
        // Le jeu utilise un steer positif pour tourner à gauche : la pastille suit le côté de l’inclinaison.
        this.dom.dualsenseTestMarker.style.left = (50 - M.clamp(d.steer, -1, 1) * 50).toFixed(1) + '%';
      }
      const connected = !!(api && d.connected);
      if (this.dom.dualsenseTestReadout) {
        if (connected) {
          this.dom.dualsenseTestReadout.textContent = 'Axe ' + (labels[this.dualsenseGyroAxis] || 'roulis') +
            ' — angle ' + fmt(d.roll * DEG) + '° — direction ' + fmt(d.steer) + ' (la pastille suit la direction).';
        } else {
          this.dom.dualsenseTestReadout.textContent = 'Manette non connectée.';
        }
      }
      const motion = connected && api.state && api.state.motion ? api.state.motion.accel : null;
      if (this.dom.dualsenseTestRates) {
        this.dom.dualsenseTestRates.textContent = motion
          ? 'Accélération (g) : X ' + motion.x.toFixed(2) + ' · Y ' + motion.y.toFixed(2) + ' · Z ' + motion.z.toFixed(2) + '.'
          : '';
      }
      if (this.dom.dualsenseTestBias) {
        const b = this.dualsenseBias;
        this.dom.dualsenseTestBias.textContent = b
          ? 'Référence enregistrée (g) : X ' + b.x.toFixed(2) + ' · Y ' + b.y.toFixed(2) + ' · Z ' + b.z.toFixed(2) + '.'
          : 'Aucun calibrage enregistré : cliquez sur « Calibrer le gyroscope ».';
      }
    }

    setDualsenseAxis(axis) {
      if (axis !== 'roll' && axis !== 'yaw' && axis !== 'pitch') return;
      if (axis === this.dualsenseGyroAxis) return;
      this.dualsenseGyroAxis = axis;
      this.saveQualityMode();
      this.applyDualsenseGyro();
      // La position actuelle devient le point neutre pour le nouvel axe.
      if (this.dualsense.api && this.dualsense.connected) this.recenterDualsense();
      this.audio.resume();
      this.audio.click();
    }

    recenterDualsense() {
      const d = this.dualsense;
      const api = d.api;
      if (!api || !d.connected || d.calibrating) return;
      // Un calibrage utilisateur existe : on garde sa correction et on remet juste l’orientation à zéro.
      if (this.dualsenseBias && api.useUserBias) api.useUserBias(this.dualsenseBias);
      else api.recenter(60);
      d.steer = 0;
      d.roll = 0;
      if (this.dom.dualsenseNote) {
        this.dom.dualsenseNote.textContent = 'Position neutre enregistrée : gardez la manette immobile un instant.';
      }
      this.audio.resume();
      this.audio.click();
    }

    // Calibrage guidé : la manette doit rester immobile pendant la mesure du biais gyro.
    calibrateDualsense() {
      const d = this.dualsense;
      const api = d.api;
      if (!api || !d.connected || d.calibrating) return;
      d.calibrating = true;
      d.calibrationPercent = -1;
      d.calibrationStart = performance.now();
      d.steer = 0;
      d.roll = 0;
      api.calibrate(500);
      if (this.dom.dualsenseNote) {
        this.dom.dualsenseNote.textContent = 'Calibrage en cours : gardez la manette immobile (0 %).';
      }
      this.syncDualsenseControls();
      this.audio.resume();
      this.audio.click();
    }

    finishDualsenseCalibration(ok) {
      const d = this.dualsense;
      const api = d.api;
      d.calibrating = false;
      d.calibrationPercent = -1;
      d.steer = 0;
      d.roll = 0;
      if (ok && api && d.connected) {
        const bias = api.accelBias;
        if (bias && isFinite(bias.x) && isFinite(bias.y) && isFinite(bias.z) &&
            Math.abs(bias.x) < 5 && Math.abs(bias.y) < 5 && Math.abs(bias.z) < 5) {
          const mag = Math.hypot(bias.x, bias.y, bias.z);
          if (mag > 0.3 && mag < 3) {
            this.dualsenseBias = { x: bias.x, y: bias.y, z: bias.z };
            this.saveQualityMode();
          }
        }
        if (this.dom.dualsenseNote) {
          this.dom.dualsenseNote.textContent = 'Calibrage terminé : la correction est enregistrée.';
        }
      } else {
        if (api && d.connected) {
          if (this.dualsenseBias && api.useUserBias) api.useUserBias(this.dualsenseBias);
          else api.recenter(0);
        }
        if (this.dom.dualsenseNote) {
          this.dom.dualsenseNote.textContent = 'Calibrage interrompu.';
        }
      }
      this.syncDualsenseControls();
    }

    initDualsense() {
      const self = this;
      const attach = function (api) {
        if (!api || self.dualsense.api === api) return;
        self.dualsense.api = api;
        self.dualsense.supported = !!api.supported;
        api.onStatus(function () {
          const wasConnected = self.dualsense.connected;
          self.syncDualsenseStatus();
          // À la connexion, réapplique le calibrage enregistré par l’utilisateur.
          if (self.dualsense.connected && !wasConnected && self.dualsenseBias && api.useUserBias) {
            api.useUserBias(self.dualsenseBias);
            self.syncDualsenseStatus();
          }
        });
        self.syncDualsenseStatus();
        if (self.dualsenseGyro && api.supported) {
          api.autoConnect().then(function () {
            self.syncDualsenseStatus();
          }).catch(function () {
            self.syncDualsenseStatus();
          });
        }
      };
      if (global.CaramboleDualSense) attach(global.CaramboleDualSense);
      global.addEventListener('caramboleds-ready', function () {
        attach(global.CaramboleDualSense);
      });
      this.syncDualsenseStatus();
    }

    syncDualsenseStatus() {
      const d = this.dualsense;
      const api = d.api;
      d.supported = !!(api && api.supported);
      d.connected = !!(api && api.connected);
      if (!d.connected) {
        d.steer = 0;
        d.calibrating = false;
        d.calibrationPercent = -1;
        d.testing = false;
      }
      this.syncDualsenseControls();
      const note = this.dom.dualsenseNote;
      if (!note) return;
      if (d.error) {
        note.textContent = d.error;
      } else if (!d.supported) {
        note.textContent = 'WebHID n’est pas disponible dans ce navigateur. Utilisez Chrome, Edge ou Opera sur ordinateur, en HTTPS ou sur localhost.';
      } else if (!this.dualsenseGyro) {
        note.textContent = 'Option désactivée : cochez la case pour utiliser l’accéléromètre d’une manette DualSense.';
      } else if (d.connected) {
        let text = 'Manette connectée' + (api.name ? ' (' + api.name + ')' : '') + '. Inclinez la manette selon l’axe choisi' + (this.dualsenseBias ? ' ; calibrage utilisateur actif.' : ' ; la position neutre est reprise au début de chaque manche.');
        if (api.transport === 'bluetooth-lite') {
          text += ' La manette est en mode Bluetooth réduit (sans gyroscope) : éteignez-la puis rallumez-la, ou supprimez-la et réappairez-la.';
        }
        note.textContent = text;
      } else {
        let text = 'Branchez la manette puis cliquez sur « Connecter une DualSense » et autorisez-la dans la fenêtre du navigateur.';
        if (api.methodLabel) text += ' Méthode : ' + api.methodLabel + '.';
        // Sous Linux, le pilote noyau gère déjà le mode complet : pas de consigne supplémentaire.
        if (api.platform !== 'linux' && api.platformSetup) text += ' ' + api.platformSetup;
        note.textContent = text;
      }
    }

    setDualsenseGyro(on) {
      on = !!on;
      if (on === this.dualsenseGyro) return;
      this.dualsenseGyro = on;
      this.dualsense.error = '';
      this.saveQualityMode();
      this.applyDualsenseGyro();
      const api = this.dualsense.api;
      const self = this;
      if (api && api.supported) {
        if (on) {
          api.autoConnect().then(function () {
            self.syncDualsenseStatus();
          }).catch(function () {
            self.syncDualsenseStatus();
          });
        } else {
          this.dualsense.steer = 0;
          this.dualsense.calibrating = false;
          this.dualsense.calibrationPercent = -1;
          api.disconnect();
        }
      }
      this.syncDualsenseStatus();
      this.audio.resume();
      this.audio.click();
    }

    connectDualsense() {
      const api = this.dualsense.api;
      if (!api || !api.supported) {
        this.syncDualsenseStatus();
        return;
      }
      if (!this.dualsenseGyro) {
        this.dualsenseGyro = true;
        this.saveQualityMode();
        this.applyDualsenseGyro();
      }
      this.dualsense.error = '';
      const self = this;
      api.connect().then(function () {
        self.syncDualsenseStatus();
      }).catch(function (err) {
        self.dualsense.error = (err && err.message) ? err.message : 'Connexion de la manette impossible.';
        self.syncDualsenseStatus();
      });
      this.audio.resume();
      this.audio.click();
    }

    loadSimulation() {
      return !!(this.settings && this.settings.simulation);
    }

    setSimulation(on) {
      on = !!on;
      if (on === this.simulation) return;
      this.simulation = on;
      this.saveQualityMode();
      this.applySimulation();
      this.audio.resume();
      this.audio.click();
    }

    applySimulation() {
      if (this.dom.simulation) this.dom.simulation.checked = !!this.simulation;
    }

    loadCameraMode() {
      const cam = this.settings && this.settings.camera;
      if (CAMERA_MODES.indexOf(cam) !== -1) return cam;
      return 'pursuit';
    }

    setCameraMode(mode) {
      if (CAMERA_MODES.indexOf(mode) === -1 || mode === this.cameraMode) return;
      this.cameraMode = mode;
      this.saveQualityMode();
      this.syncCameraUI();
      this.snapCamera = true;
      this.audio.resume();
      this.audio.click();
    }

    syncCameraUI() {
      const radios = this.cameraRadios;
      let index = 0;
      for (let i = 0; i < radios.length; i++) {
        const active = radios[i].value === this.cameraMode;
        radios[i].checked = active;
        if (active) index = i;
      }
      this.updateCarousel('camera', index, 0);
      if (this.dom.cameraNote) this.dom.cameraNote.textContent = CAMERA_NOTES[this.cameraMode] || CAMERA_NOTES.pursuit;
      if (this.dom.cameraInfo) this.dom.cameraInfo.textContent = CAMERA_NOTES[this.cameraMode] || CAMERA_NOTES.pursuit;
      if (this.dom.cameraInfoBtn && radios[index]) {
        this.dom.cameraInfoBtn.setAttribute('aria-label', 'Informations : ' + this.radioLabel(radios[index]));
      }
    }

    loadArenaId() {
      const id = this.settings && this.settings.arena;
      if (id && ARENAS[id]) return id;
      return 'classic';
    }

    syncArenaUI() {
      const radios = this.arenaRadios;
      let index = 0;
      for (let i = 0; i < radios.length; i++) {
        const active = radios[i].value === this.arenaId;
        radios[i].checked = active;
        if (active) index = i;
      }
      this.updateCarousel('arena', index, 0);
      if (this.dom.arenaNote) this.dom.arenaNote.textContent = this.arena.note;
    }

    loadDifficulty() {
      const d = this.settings && this.settings.difficulty;
      if (d && DIFFICULTIES[d]) return d;
      return 'normal';
    }

    syncDifficultyUI() {
      const radios = this.difficultyRadios || [];
      let index = 0;
      for (let i = 0; i < radios.length; i++) {
        const active = radios[i].value === this.difficulty;
        radios[i].checked = active;
        if (active) index = i;
      }
      this.updateCarousel('difficulty', index, 0);
      const diff = this.difficultyDef;
      if (this.dom.difficultyNote) this.dom.difficultyNote.textContent = diff.note;
    }

    setDifficulty(mode) {
      if (!DIFFICULTIES[mode] || mode === this.difficulty) return;
      this.difficulty = mode;
      this.difficultyDef = DIFFICULTIES[mode];
      this.saveQualityMode();
      this.syncDifficultyUI();
      this.audio.resume();
      this.audio.click();
      if (this.state === 'menu') this.resetRound();
    }

    loadMode() {
      const m = this.settings && this.settings.mode;
      if (m && MODES[m]) return m;
      return 'standard';
    }

    syncModeUI() {
      const radios = this.modeRadios || [];
      let index = 0;
      for (let i = 0; i < radios.length; i++) {
        const active = radios[i].value === this.mode;
        radios[i].checked = active;
        if (active) index = i;
      }
      this.updateCarousel('mode', index, 0);
      const mode = MODES[this.mode] || MODES.standard;
      if (this.dom.modeNote) this.dom.modeNote.textContent = mode.note;
    }

    setMode(mode) {
      if (!MODES[mode] || mode === this.mode) return;
      this.mode = mode;
      // Mode de course : on bascule sur le Circuit si le terrain n'en est pas un.
      if (MODES[mode].circuitOnly && !this.race) {
        this.loadArena('circuit');
        this.syncArenaUI();
      }
      this.saveQualityMode();
      this.syncModeUI();
      this.audio.resume();
      this.audio.click();
      if (this.state === 'menu') this.resetRound();
    }

    radioLabel(radio) {
      const label = radio && radio.closest ? radio.closest('label') : null;
      const name = label ? label.querySelector('.quality-name, .arena-box') : null;
      return name ? name.textContent.trim() : '';
    }

    getCarousel(kind) {
      if (kind === 'quality') {
        return { radios: this.qualityRadios, track: this.dom.qualityTrack, counter: this.dom.qualityCounter };
      }
      if (kind === 'camera') {
        return { radios: this.cameraRadios, track: this.dom.cameraTrack, counter: this.dom.cameraCounter };
      }
      if (kind === 'difficulty') {
        return { radios: this.difficultyRadios || [], track: this.dom.difficultyTrack, counter: this.dom.difficultyCounter };
      }
      if (kind === 'mode') {
        return { radios: this.modeRadios || [], track: this.dom.modeTrack, counter: this.dom.modeCounter };
      }
      return { radios: this.arenaRadios, track: this.dom.arenaTrack, counter: this.dom.arenaCounter };
    }

    // Carrousel en boucle : 3 cases visibles, la case active au centre.
    // Des copies des voisins sont ajoutées avant et après la liste (voir setupCarouselClones).
    applyCarouselTransform(kind, pos, dragPx) {
      const carousel = this.getCarousel(kind);
      if (!carousel.track) return;
      const start = pos - 1;
      const offset = dragPx || 0;
      carousel.track.style.transform = 'translateX(calc(' + (-start * 100 / CAROUSEL_VISIBLE) + '% + ' + offset + 'px))';
    }

    snapCarousel(kind, index) {
      const carousel = this.getCarousel(kind);
      const count = carousel.radios.length;
      this.carouselWrap[kind] = false;
      this.carouselIndex[kind] = index;
      const pos = CAROUSEL_CLONES + ((index % count) + count) % count;
      this.carouselPos[kind] = pos;
      const track = carousel.track;
      if (!track) return;
      track.classList.add('no-transition');
      this.applyCarouselTransform(kind, pos, 0);
      void track.offsetWidth;
      global.requestAnimationFrame(function () {
        global.requestAnimationFrame(function () {
          track.classList.remove('no-transition');
        });
      });
    }

    updateCarousel(kind, index, dragPx) {
      const carousel = this.getCarousel(kind);
      const count = carousel.radios.length;
      this.carouselIndex[kind] = index;
      if (!this.carouselWrap[kind] && count) {
        const pos = CAROUSEL_CLONES + index;
        this.carouselPos[kind] = pos;
        this.applyCarouselTransform(kind, pos, dragPx);
      }
      if (carousel.counter) {
        carousel.counter.textContent = (index + 1) + ' / ' + count;
      }
      // La case centrale est toujours la case sélectionnée, même si c’est une copie.
      if (carousel.track) {
        const clones = carousel.track.querySelectorAll('.arena-clone');
        for (let i = 0; i < clones.length; i++) {
          const active = clones[i].getAttribute('data-index') === String(index);
          clones[i].classList.toggle('is-active', active);
        }
      }
    }

    stepCarousel(kind, delta) {
      const carousel = this.getCarousel(kind);
      const count = carousel.radios.length;
      if (!count) return;
      const current = this.carouselIndex[kind] || 0;
      const index = (current + delta + count) % count;
      const radio = carousel.radios[index];
      if (!radio) return;
      const total = count + CAROUSEL_CLONES * 2;
      let from = this.carouselPos[kind];
      if (from === undefined) from = CAROUSEL_CLONES + current;
      // Rester dans la zone de la piste clonée ; sinon recentrer d'abord.
      if (from + delta < 1 || from + delta > total - 2) {
        this.snapCarousel(kind, current);
        from = CAROUSEL_CLONES + current;
      }
      const animPos = from + delta;
      this.carouselWrap[kind] = true;
      this.carouselPos[kind] = animPos;
      this.applyCarouselTransform(kind, animPos, 0);
      radio.checked = true;
      if (kind === 'arena') this.setArenaId(radio.value);
      else if (kind === 'quality') this.setQualityMode(radio.value);
      else if (kind === 'difficulty') this.setDifficulty(radio.value);
      else if (kind === 'mode') this.setMode(radio.value);
      else this.setCameraMode(radio.value);
      // Après la glissière, recentrer sans animation sur la vraie case.
      const self = this;
      if (this.carouselSnapTimer[kind]) global.clearTimeout(this.carouselSnapTimer[kind]);
      this.carouselSnapTimer[kind] = global.setTimeout(function () {
        self.carouselSnapTimer[kind] = null;
        self.snapCarousel(kind, self.carouselIndex[kind] || 0);
      }, 350);
    }

    setupCarouselClones(kind) {
      const carousel = this.getCarousel(kind);
      const track = carousel.track;
      const radios = carousel.radios;
      const count = radios.length;
      if (!track || !count) return;
      const self = this;
      function makeClone(radio, dir, index) {
        const label = radio.closest ? radio.closest('label') : radio.parentElement;
        if (!label) return null;
        const clone = label.cloneNode(true);
        const inputs = clone.querySelectorAll('input');
        for (let i = 0; i < inputs.length; i++) inputs[i].parentNode.removeChild(inputs[i]);
        clone.classList.add('arena-clone');
        clone.setAttribute('aria-hidden', 'true');
        clone.setAttribute('data-index', String(index));
        clone.addEventListener('click', function (e) {
          e.preventDefault();
          self.stepCarousel(kind, dir);
        });
        return clone;
      }
      const left = document.createDocumentFragment();
      for (let i = Math.max(0, count - CAROUSEL_CLONES); i < count; i++) {
        const clone = makeClone(radios[i], -1, i);
        if (clone) left.appendChild(clone);
      }
      const right = document.createDocumentFragment();
      for (let i = 0; i < Math.min(CAROUSEL_CLONES, count); i++) {
        const clone = makeClone(radios[i], 1, i);
        if (clone) right.appendChild(clone);
      }
      track.insertBefore(left, track.firstChild);
      track.appendChild(right);
    }

    bindCarousel(kind, viewport, track, prev, next) {
      const self = this;
      if (prev) {
        prev.addEventListener('click', function () {
          self.stepCarousel(kind, -1);
        });
      }
      if (next) {
        next.addEventListener('click', function () {
          self.stepCarousel(kind, 1);
        });
      }
      if (!viewport || !track) return;
      let startX = 0;
      let dx = 0;
      let pressed = false;
      let dragging = false;
      let pointerId = null;
      viewport.addEventListener('pointerdown', function (e) {
        if (e.button !== undefined && e.button !== 0) return;
        pressed = true;
        dragging = false;
        startX = e.clientX;
        dx = 0;
        pointerId = e.pointerId;
      });
      viewport.addEventListener('pointermove', function (e) {
        if (!pressed || e.pointerId !== pointerId) return;
        const raw = e.clientX - startX;
        // Ne capturer le pointeur qu'après un vrai glissement : un simple clic
        // doit atteindre la case cliquée (copie ou option réelle).
        if (!dragging) {
          if (Math.abs(raw) < 6) return;
          dragging = true;
          track.classList.add('dragging');
          viewport.classList.add('dragging');
          try { viewport.setPointerCapture(e.pointerId); } catch (err) { /* capture indisponible */ }
        }
        const max = viewport.clientWidth / CAROUSEL_VISIBLE;
        dx = Math.max(-max, Math.min(max, raw));
        self.applyCarouselTransform(kind, self.carouselPos[kind], dx);
      });
      function endDrag(e) {
        if (!pressed || (e && e.pointerId !== undefined && e.pointerId !== pointerId)) return;
        pressed = false;
        if (!dragging) return;
        dragging = false;
        track.classList.remove('dragging');
        viewport.classList.remove('dragging');
        const delta = dx;
        dx = 0;
        if (Math.abs(delta) > 40) self.stepCarousel(kind, delta < 0 ? 1 : -1);
        else if (Math.abs(delta) > 0) self.snapCarousel(kind, self.carouselIndex[kind] || 0);
      }
      viewport.addEventListener('pointerup', endDrag);
      viewport.addEventListener('pointercancel', endDrag);
      viewport.addEventListener('dragstart', function (e) { e.preventDefault(); });
    }

    // Charge un terrain : tracé et portes sont construits une fois, puis gardés en cache.
    loadArena(id) {
      const arena = ARENAS[id] || ARENAS.classic;
      this.arenaId = id;
      this.arena = arena;
      this.obstacles = arena.obstacles;
      this.race = arena.race || null;
      this.bound = arena.bound || WALL_LIMIT;
      this.startRadius = arena.startRadius || START_RADIUS;
      if (this.race && this.race.path) {
        let track = this.trackCache[id];
        if (!track) {
          track = buildPathTrack(this.race);
          this.trackCache[id] = track;
        }
        this.track = track;
      } else {
        this.track = null;
      }
      let gates = this.gatesCache[id];
      if (!gates) {
        gates = buildGates(arena, this.track);
        this.gatesCache[id] = gates;
      }
      this.gates = gates;
    }

    setArenaId(id) {
      if (!ARENAS[id] || id === this.arenaId) return;
      this.loadArena(id);
      // Un mode de course ne s'utilise que sur un circuit : sinon retour au Carambolage.
      if (MODES[this.mode].circuitOnly && !this.race) {
        this.mode = 'standard';
        this.syncModeUI();
      }
      this.saveQualityMode();
      this.syncArenaUI();
      this.audio.resume();
      this.audio.click();
      if (this.state === 'menu') this.resetRound();
    }

    applyQuality() {
      const tier = this.qualityMode === 'auto' ? this.detectedTier : this.qualityMode;
      const base = QUALITY_PROFILES[tier] || QUALITY_PROFILES.medium;
      this.activeTier = tier;
      this.renderer.setQuality({
        dprCap: base.dprCap,
        scale: base.scale * (this.qualityMode === 'auto' ? this.autoScale : 1),
        shadows: base.shadows,
        halos: base.halos,
        beams: base.beams,
        particles: base.particles,
        decor: base.decor,
        wireframe: !!base.wireframe,
        lowPoly: !!base.lowPoly
      });
      this.syncQualityUI();
    }

    syncQualityUI() {
      const radios = this.qualityRadios;
      let index = 0;
      for (let i = 0; i < radios.length; i++) {
        const active = radios[i].value === this.qualityMode;
        radios[i].checked = active;
        if (active) index = i;
      }
      this.updateCarousel('quality', index, 0);
      if (this.dom.qualityInfo) this.dom.qualityInfo.textContent = QUALITY_INFO[this.qualityMode] || QUALITY_INFO.auto;
      if (this.dom.qualityInfoBtn && radios[index]) {
        this.dom.qualityInfoBtn.setAttribute('aria-label', 'Informations : ' + this.radioLabel(radios[index]));
      }
      this.dom.qualityNote.textContent = QUALITY_NOTES[this.qualityMode] || QUALITY_NOTES.auto;

      const parts = [];
      if (this.hardwareCores) parts.push(this.hardwareCores + ' cœurs');
      if (this.hardwareMemory) parts.push(this.hardwareMemory + ' Go de mémoire');
      let device = 'Machine détectée : ' + TIER_LABELS[this.detectedTier];
      if (parts.length) device += ' (' + parts.join(', ') + ')';
      if (this.qualityMode === 'auto') {
        device += ' · résolution auto : ' + Math.round(this.autoScale * 100) + ' %';
      }
      this.dom.deviceNote.textContent = device + '.';
    }

    setQualityMode(mode) {
      if (mode !== 'auto' && !QUALITY_PROFILES[mode]) return;
      if (mode === this.qualityMode) return;
      this.qualityMode = mode;
      this.autoScale = 1;
      this.adaptTimer = 0;
      this.frameEma = 1 / 60;
      this.saveQualityMode();
      this.applyQuality();
      this.audio.resume();
      this.audio.click();
    }

    trackPerformance(dt) {
      if (dt <= 0 || this.state === 'paused' || document.hidden) return;
      this.frameEma += (dt - this.frameEma) * 0.08;
      if (this.qualityMode !== 'auto') return;
      this.adaptTimer += dt;
      if (this.adaptTimer < 1.4) return;
      this.adaptTimer = 0;
      const fps = 1 / this.frameEma;
      let next = this.autoScale;
      if (fps < 42) next = Math.max(0.55, this.autoScale - 0.12);
      else if (fps > 57) next = Math.min(1.05, this.autoScale + 0.06);
      if (Math.abs(next - this.autoScale) > 0.01) {
        this.autoScale = next;
        this.applyQuality();
      }
    }

    closeInfo() {
      for (let i = 0; i < this.infoButtons.length; i++) {
        const btn = this.infoButtons[i];
        btn.setAttribute('aria-expanded', 'false');
        const id = btn.getAttribute('aria-controls');
        const panel = id ? document.getElementById(id) : null;
        if (panel) panel.hidden = true;
      }
    }

    toggleInfo(btn) {
      const id = btn.getAttribute('aria-controls');
      const panel = id ? document.getElementById(id) : null;
      if (!panel) return;
      const open = btn.getAttribute('aria-expanded') === 'true';
      this.closeInfo();
      if (!open) {
        panel.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
      }
      this.audio.resume();
      this.audio.click();
    }

    openSettings() {
      if (this.state !== 'menu' || this.settingsOpen) return;
      this.settingsOpen = true;
      this.clearInputs();
      this.audio.resume();
      this.audio.click();
      this.closeInfo();
      this.syncQualityUI();
      this.syncCameraUI();
      this.showOverlay('settings');
      for (let i = 0; i < this.qualityRadios.length; i++) {
        if (this.qualityRadios[i].checked) {
          try { this.qualityRadios[i].focus({ preventScroll: true }); } catch (err) { this.qualityRadios[i].focus(); }
          break;
        }
      }
    }

    closeSettings() {
      if (!this.settingsOpen) return;
      this.settingsOpen = false;
      this.closeInfo();
      this.audio.click();
      this.showOverlay('menu');
      const btn = $('settings-btn');
      if (btn) btn.focus();
    }

    /* ---------------- Événements ---------------- */

    bindUI() {
      const self = this;
      function on(id, handler) {
        const el = $(id);
        if (el) el.addEventListener('click', handler.bind(self));
      }
      on('play-btn', this.startRound);
      on('resume-btn', this.resumeGame);
      on('restart-btn', this.startRound);
      on('quit-btn', this.goToMenu);
      on('again-btn', this.startRound);
      on('menu-btn', this.goToMenu);
      on('mute-btn', this.toggleMute);
      on('settings-btn', this.openSettings);
      on('settings-back-btn', this.closeSettings);

      for (let i = 0; i < this.qualityRadios.length; i++) {
        (function (radio) {
          radio.addEventListener('change', function () {
            if (radio.checked) self.setQualityMode(radio.value);
          });
        })(this.qualityRadios[i]);
      }

      for (let i = 0; i < this.infoButtons.length; i++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            self.toggleInfo(btn);
          });
        })(this.infoButtons[i]);
      }

      for (let i = 0; i < this.arenaRadios.length; i++) {
        (function (radio) {
          radio.addEventListener('change', function () {
            if (radio.checked) self.setArenaId(radio.value);
          });
        })(this.arenaRadios[i]);
      }

      for (let i = 0; i < this.difficultyRadios.length; i++) {
        (function (radio) {
          radio.addEventListener('change', function () {
            if (radio.checked) self.setDifficulty(radio.value);
          });
        })(this.difficultyRadios[i]);
      }

      for (let i = 0; i < this.modeRadios.length; i++) {
        (function (radio) {
          radio.addEventListener('change', function () {
            if (radio.checked) self.setMode(radio.value);
          });
        })(this.modeRadios[i]);
      }

      this.bindCarousel('arena', this.dom.arenaViewport, this.dom.arenaTrack, this.dom.arenaPrev, this.dom.arenaNext);
      this.bindCarousel('mode', this.dom.modeViewport, this.dom.modeTrack, this.dom.modePrev, this.dom.modeNext);
      this.bindCarousel('difficulty', this.dom.difficultyViewport, this.dom.difficultyTrack, this.dom.difficultyPrev, this.dom.difficultyNext);
      this.bindCarousel('quality', this.dom.qualityViewport, this.dom.qualityTrack, this.dom.qualityPrev, this.dom.qualityNext);
      this.bindCarousel('camera', this.dom.cameraViewport, this.dom.cameraTrack, this.dom.cameraPrev, this.dom.cameraNext);

      if (this.dom.horizontalView) {
        this.dom.horizontalView.addEventListener('change', function () {
          self.setHorizontalView(self.dom.horizontalView.checked);
        });
      }

      if (this.dom.simulation) {
        this.dom.simulation.addEventListener('change', function () {
          self.setSimulation(self.dom.simulation.checked);
        });
      }

      if (this.dom.dualsenseGyro) {
        this.dom.dualsenseGyro.addEventListener('change', function () {
          self.setDualsenseGyro(self.dom.dualsenseGyro.checked);
        });
      }

      if (this.dom.dualsenseConnect) {
        this.dom.dualsenseConnect.addEventListener('click', function () {
          self.connectDualsense();
        });
      }

      if (this.dom.dualsenseAxis) {
        this.dom.dualsenseAxis.addEventListener('change', function () {
          self.setDualsenseAxis(self.dom.dualsenseAxis.value);
        });
      }

      if (this.dom.dualsenseCalibrate) {
        this.dom.dualsenseCalibrate.addEventListener('click', function () {
          self.calibrateDualsense();
        });
      }

      if (this.dom.dualsenseRecenter) {
        this.dom.dualsenseRecenter.addEventListener('click', function () {
          self.recenterDualsense();
        });
      }

      if (this.dom.dualsenseTestToggle) {
        this.dom.dualsenseTestToggle.addEventListener('click', function () {
          self.toggleDualsenseTest();
        });
      }

      for (let i = 0; i < this.cameraRadios.length; i++) {
        (function (radio) {
          radio.addEventListener('change', function () {
            if (radio.checked) self.setCameraMode(radio.value);
          });
        })(this.cameraRadios[i]);
      }

      this.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      this.canvas.addEventListener('webglcontextlost', function (e) {
        e.preventDefault();
        self.showOverlay('error');
      });
      this.canvas.addEventListener('webglcontextrestored', function () {
        global.location.reload();
      });
    }

    bindInput() {
      const self = this;

      global.addEventListener('keydown', function (e) {
        self.onKeyDown(e);
      });
      global.addEventListener('keyup', function (e) {
        self.onKeyUp(e);
      });
      const markActivity = function () { self.noteActivity(); };
      global.addEventListener('mousemove', markActivity, { passive: true });
      global.addEventListener('mousedown', markActivity, { passive: true });
      global.addEventListener('wheel', markActivity, { passive: true });
      global.addEventListener('touchstart', markActivity, { passive: true });
      global.addEventListener('blur', function () {
        self.clearInputs();
        if (self.state === 'playing') self.pauseGame();
      });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && self.state === 'playing') {
          self.clearInputs();
          self.pauseGame();
        }
      });

      for (let i = 0; i < this.touchButtons.length; i++) {
        (function (btn) {
          const action = btn.getAttribute('data-action');
          btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
          if (action === 'gas-boost') {
            // Un seul bouton : moitié gauche = accélérer, moitié droite = turbo + accélérer.
            const isRightSide = function (e) {
              const r = btn.getBoundingClientRect();
              return e.clientX - r.left > r.width / 2;
            };
            const applySide = function (right) {
              self.touch.boost = right;
              btn.classList.toggle('boost-on', right);
            };
            btn.addEventListener('pointerdown', function (e) {
              e.preventDefault();
              if (self.state !== 'playing' && self.state !== 'countdown') return;
              try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
              self.touch.up = true;
              applySide(isRightSide(e));
              btn.classList.add('active');
              self.audio.resume();
            });
            btn.addEventListener('pointermove', function (e) {
              if (!btn.classList.contains('active')) return;
              applySide(isRightSide(e));
            });
            const release = function () {
              self.touch.up = false;
              self.touch.boost = false;
              btn.classList.remove('active', 'boost-on');
            };
            btn.addEventListener('pointerup', release);
            btn.addEventListener('pointercancel', release);
            btn.addEventListener('lostpointercapture', release);
            return;
          }
          btn.addEventListener('pointerdown', function (e) {
            e.preventDefault();
            if (self.state !== 'playing' && self.state !== 'countdown') return;
            try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            self.touch[action] = true;
            btn.classList.add('active');
            self.audio.resume();
          });
          const release = function () {
            self.touch[action] = false;
            btn.classList.remove('active');
          };
          btn.addEventListener('pointerup', release);
          btn.addEventListener('pointercancel', release);
          btn.addEventListener('lostpointercapture', release);
        })(this.touchButtons[i]);
      }
    }

    onKeyDown(e) {
      this.noteActivity();
      const c = e.code;
      const isStartKey = c === 'Enter' || c === 'NumpadEnter' || c === 'Space';
      const target = e.target;
      const tag = target && target.tagName ? target.tagName : '';
      const onControl = tag === 'INPUT' || tag === 'BUTTON' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A';

      // Démarrage / rejouer depuis les écrans de menu et de résultats.
      // On laisse les radios et boutons focalisés réagir normalement à Entrée et Espace.
      if (isStartKey && !onControl && !this.settingsOpen && (this.state === 'menu' || this.state === 'ended')) {
        e.preventDefault();
        if (!e.repeat) this.startRound();
        return;
      }

      if (e.repeat && c !== 'Space' && c !== 'ArrowUp' && c !== 'ArrowDown' && c !== 'ArrowLeft' && c !== 'ArrowRight') {
        return;
      }

      if (c === 'KeyM') {
        if (!e.repeat) this.toggleMute();
        return;
      }

      if (c === 'KeyP' || c === 'Escape') {
        e.preventDefault();
        if (!e.repeat) {
          if (this.settingsOpen) this.closeSettings();
          else if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
        }
        return;
      }

      if (this.state !== 'playing' && this.state !== 'countdown') return;

      switch (c) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.up = true;
          e.preventDefault();
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.down = true;
          e.preventDefault();
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = true;
          e.preventDefault();
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = true;
          e.preventDefault();
          break;
        case 'Space':
          this.keys.boost = true;
          e.preventDefault();
          break;
        default:
          break;
      }
    }

    onKeyUp(e) {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.up = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.down = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = false;
          break;
        case 'Space':
          this.keys.boost = false;
          break;
        default:
          break;
      }
    }

    clearInputs() {
      const keys = this.keys;
      keys.up = keys.down = keys.left = keys.right = keys.boost = false;
      const touch = this.touch;
      touch.up = touch.down = touch.left = touch.right = touch.boost = false;
      for (let i = 0; i < this.touchButtons.length; i++) {
        this.touchButtons[i].classList.remove('active', 'boost-on');
      }
      this.pad.steer = 0;
      this.pad.gas = 0;
      this.pad.brake = 0;
      this.pad.boost = false;
      if (this.gyro) {
        this.gyro.steer = 0;
        this.gyro.neutral = null;
        this.gyro.neutralRoll = null;
      }
      if (this.dualsense) this.dualsense.steer = 0;
      this.cameraRoll = 0;
      if (this.camera) this.camera.roll = 0;
    }

    readPlayerInput(out) {
      const k = this.keys, t = this.touch, p = this.pad;
      const keyThrottle = ((k.up || t.up) ? 1 : 0) - ((k.down || t.down) ? 1 : 0);
      const keySteer = ((k.left || t.left) ? 1 : 0) - ((k.right || t.right) ? 1 : 0);
      const dsSteer = this.dualsenseGyro && this.dualsense.connected ? this.dualsense.steer : 0;
      const gyroSteer = dsSteer !== 0 ? dsSteer : (this.gyro && this.gyro.listening ? this.gyro.steer : 0);
      // Sur mobile, le bouton Turbo fait aussi accélérer.
      const touchThrottle = t.boost ? 1 : (keyThrottle !== 0 ? keyThrottle : M.clamp(p.gas - p.brake, -1, 1));
      const res = out || this.player.input;
      res.throttle = touchThrottle;
      res.steer = keySteer !== 0 ? keySteer : (p.steer !== 0 ? p.steer : gyroSteer);
      res.boost = !!(k.boost || t.boost || p.boost);
      return res;
    }

    /* ---------------- Gyroscope ---------------- */

    requestGyro() {
      const g = this.gyro;
      if (!g || !g.available || g.listening || g.asking) return;
      const DOE = global.DeviceOrientationEvent;
      if (!DOE) return;
      const self = this;
      // iOS demande l'accord de l'utilisateur, depuis un geste (clic, touche).
      if (typeof DOE.requestPermission === 'function') {
        let req;
        try { req = DOE.requestPermission(); } catch (err) { return; }
        if (!req || typeof req.then !== 'function') return;
        g.asking = true;
        req.then(function (res) {
          self.gyro.asking = false;
          if (res === 'granted') self.startGyro();
        }).catch(function () { self.gyro.asking = false; });
      } else {
        this.startGyro();
      }
    }

    startGyro() {
      const g = this.gyro;
      if (!g || g.listening) return;
      g.listening = true;
      g.neutral = null;
      const self = this;
      global.addEventListener('deviceorientation', function (e) { self.onDeviceOrientation(e); });
    }

    onDeviceOrientation(e) {
      const g = this.gyro;
      if (!g || !g.listening) return;
      if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;
      const DEG = Math.PI / 180;
      const beta = e.beta * DEG;
      const gamma = e.gamma * DEG;
      let angle = 0;
      const so = global.screen && global.screen.orientation;
      if (so && typeof so.angle === 'number') angle = so.angle;
      else if (typeof global.orientation === 'number') angle = global.orientation;
      const a = angle * DEG;
      // Gravité projetée sur les axes de l'écran : x vers la droite, y vers le haut.
      const gx = Math.cos(beta) * Math.sin(gamma) * Math.cos(a) + Math.sin(beta) * Math.sin(a);
      const gy = Math.cos(beta) * Math.sin(gamma) * Math.sin(a) - Math.sin(beta) * Math.cos(a);
      const tilt = gx;
      // Roulis de l'appareil autour de l'axe de visée : 0 quand l'écran est droit.
      const flat = Math.hypot(gx, gy);
      const roll = Math.atan2(gx, -gy);
      if (g.neutral === null) {
        g.smooth = tilt;
        g.neutral = tilt;
        g.neutralRoll = roll;
        g.roll = roll;
        g.steer = 0;
        return;
      }
      g.smooth += (tilt - g.smooth) * 0.25;
      const v = g.smooth - g.neutral;
      const mag = M.clamp((Math.abs(v) - 0.12) / 0.42, 0, 1);
      // Le jeu utilise un steer positif pour tourner à gauche.
      g.steer = v > 0 ? -mag : mag;
      // Téléphone trop à plat : le roulis n'est pas fiable, on garde la dernière valeur.
      if (flat > 0.2) g.roll = roll;
    }

    /* ---------------- Gyroscope DualSense ---------------- */

    updateDualsenseGyro(dt) {
      const d = this.dualsense;
      const api = d.api;
      // Suivi du calibrage utilisateur en cours.
      if (d.calibrating) {
        if (!d.connected || !api || !api.calibrating) {
          this.finishDualsenseCalibration(true);
        } else {
          const prog = api.calibrationProgress;
          const pct = (prog === null || prog === undefined) ? 0 : Math.round(prog * 100);
          if (pct !== d.calibrationPercent) {
            d.calibrationPercent = pct;
            if (this.dom.dualsenseNote) {
              this.dom.dualsenseNote.textContent = 'Calibrage en cours : gardez la manette immobile (' + pct + ' %).';
            }
          }
          if (performance.now() - d.calibrationStart > 8000) {
            this.finishDualsenseCalibration(false);
          }
        }
      }
      let target = 0;
      // Direction calculée par l’accéléromètre : écart d’inclinaison par rapport au vecteur neutre.
      if (this.dualsenseGyro && d.connected && !d.calibrating && api && api.state && api.state.motion && api.state.motion.accel && api.accelBias && !api.calibrating) {
        const a = api.state.motion.accel;
        const n = api.accelBias;
        const axis = this.dualsenseGyroAxis;
        // Inclinaison gauche/droite (autour de l’axe avant) et avant/arrière (autour de l’axe droit).
        const tiltX = Math.atan2(a.x, Math.hypot(a.y, a.z)) - Math.atan2(n.x, Math.hypot(n.y, n.z));
        const tiltY = Math.atan2(a.y, Math.hypot(a.x, a.z)) - Math.atan2(n.y, Math.hypot(n.x, n.z));
        let angle = 0;
        let dead = 0.1;
        let range = 0.55;
        if (axis === 'pitch') {
          // Tangage : pencher en avant ou en arrière.
          angle = tiltY;
          range = 0.5;
        } else if (axis === 'yaw') {
          // L’accéléromètre ne mesure pas la rotation autour de la verticale :
          // l’axe lacet utilise l’inclinaison gauche/droite.
          angle = -tiltX;
          dead = 0.12;
          range = 0.5;
        } else {
          // Roulis : incliner la manette à gauche donne un angle positif.
          angle = -tiltX;
        }
        d.roll = angle;
        const mag = M.clamp((Math.abs(angle) - dead) / range, 0, 1);
        // Le jeu tourne à gauche avec un steer positif : un angle positif (côté droit) donne un steer négatif.
        target = angle > 0 ? -mag : mag;
      }
      d.steer += (target - d.steer) * (1 - Math.exp(-12 * dt));
      if (Math.abs(d.steer) < 0.002) d.steer = 0;
      if (d.testing) this.updateDualsenseTest(api, false);
    }

    /* ---------------- Manette ---------------- */

    pollGamepad() {
      const nav = global.navigator;
      let active = null;
      if (nav && typeof nav.getGamepads === 'function') {
        let list = null;
        try { list = nav.getGamepads(); } catch (err) { list = null; }
        for (let i = 0; list && i < list.length; i++) {
          if (list[i] && list[i].connected !== false) { active = list[i]; break; }
        }
      }
      const pad = this.pad;
      const ds = this.dualsense;
      // Repli WebHID : la manette ouverte par WebHID peut disparaître de l’API Gamepad.
      const dsState = (this.dualsenseGyro && ds && ds.connected && ds.api) ? ds.api.state : null;
      if (!active && !dsState) {
        this.padConnected = false;
        this.padStart = false;
        pad.steer = 0;
        pad.gas = 0;
        pad.brake = 0;
        pad.boost = false;
        return;
      }
      this.padConnected = true;

      let steer = 0;
      let gas = 0;
      let brake = 0;
      let boost = false;
      let startDown = false;

      if (active) {
        const buttons = active.buttons || [];
        const axes = active.axes || [];
        // Stick gauche : X pour tourner (gauche = négatif), Y pour avancer / reculer (haut = négatif).
        const sx = deadZone(axes[0] || 0);
        const sy = deadZone(axes[1] || 0);
        steer = -sx;
        if (padButton(buttons, 14) > 0.5) steer = 1;
        else if (padButton(buttons, 15) > 0.5) steer = -1;
        // Gâchette droite (7), A (0) ou croix haut (12) pour accélérer.
        // Gâchette gauche (6), B (1) ou croix bas (13) pour freiner / reculer.
        gas = Math.max(padButton(buttons, 7), padButton(buttons, 0));
        brake = Math.max(padButton(buttons, 6), padButton(buttons, 1));
        if (sy < 0) gas = Math.max(gas, -sy);
        else if (sy > 0) brake = Math.max(brake, sy);
        if (padButton(buttons, 12) > 0.5) gas = 1;
        if (padButton(buttons, 13) > 0.5) brake = 1;
        // Turbo : gâchette droite haute RB (5) ou X / carré (2).
        boost = padButton(buttons, 5) > 0.5 || padButton(buttons, 2) > 0.5;
        // Bouton Start (9) : démarrer, mettre en pause ou reprendre.
        startDown = padButton(buttons, 9) > 0.5;
      } else {
        const b = dsState.buttons || {};
        const left = (dsState.sticks && dsState.sticks.left) || { x: 0, y: 0 };
        const tr = dsState.triggers || {};
        const r2 = tr.right && typeof tr.right.value === 'number' ? tr.right.value : 0;
        const l2 = tr.left && typeof tr.left.value === 'number' ? tr.left.value : 0;
        const sx = deadZone(left.x || 0);
        const sy = deadZone(-(left.y || 0)); // API Gamepad : Y vers le bas.
        steer = -sx;
        if (b.left) steer = 1;
        else if (b.right) steer = -1;
        gas = Math.max(r2, b.cross ? 1 : 0);
        brake = Math.max(l2, b.circle ? 1 : 0);
        if (sy < 0) gas = Math.max(gas, -sy);
        else if (sy > 0) brake = Math.max(brake, sy);
        if (b.up) gas = 1;
        if (b.down) brake = 1;
        boost = !!(b.r1 || b.square);
        startDown = !!b.options;
      }

      pad.steer = M.clamp(steer, -1, 1);
      pad.gas = M.clamp(gas, 0, 1);
      pad.brake = M.clamp(brake, 0, 1);
      pad.boost = boost;

      if (startDown && !this.padStart) this.onGamepadStart();
      this.padStart = startDown;
    }

    onGamepadStart() {
      if (this.settingsOpen) return;
      if (this.state === 'menu' || this.state === 'ended') {
        this.startRound();
      } else if (this.state === 'playing') {
        this.pauseGame();
      } else if (this.state === 'paused') {
        this.resumeGame();
      }
    }

    /* ---------------- Déroulement d'une manche ---------------- */

    resetRound() {
      this.raceWinner = null;
      this.chaseLeader = null;
      this.chaseCaught = false;
      this.chaseElapsed = 0;
      this.chaseHeadStart = 0;
      if (this.mode === 'chase' && this.race && this.cars.length > 1) {
        // Un adversaire au hasard part en avance sur la piste.
        const idx = 1 + Math.floor(Math.random() * (this.cars.length - 1));
        this.chaseLeader = this.cars[idx] || this.cars[1];
        const len = this.circuitLength();
        this.chaseHeadStart = Math.max(22, Math.min(len * 0.12, 80));
      }
      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        if (this.race) {
          // Circuit : grille de départ en deux colonnes, juste derrière la ligne de départ (porte 0).
          const row = Math.floor(i / 2), col = i % 2;
          const lane = col === 0 ? -1.7 : 1.7;
          if (this.track) {
            // Tracé libre : on recule le long du tracé depuis la ligne de départ.
            const q = trackPointAt(this.track, this.track.length - (3.4 + row * 3.5), this._scratch.pointA);
            car.x = q.x + q.nx * lane;
            car.z = q.z + q.nz * lane;
            car.y = q.y || 0;
            car.pitch = -Math.atan(q.slope || 0);
            car.angle = Math.atan2(q.tx, q.tz);
          } else {
            const a = -(0.17 + row * 0.19 + col * 0.04);
            const rx = this.race.rx || this.race.radius;
            const rz = this.race.rz || this.race.radius;
            const sx = Math.sin(a), cz = Math.cos(a);
            car.x = (rx + lane) * sx;
            car.z = (rz + lane) * cz;
            car.y = 0;
            car.pitch = 0;
            car.angle = Math.atan2(rx * Math.cos(a), -rz * Math.sin(a));
          }
        } else {
          const a = -Math.PI / 2 + i * TAU / this.cars.length;
          car.x = Math.sin(a) * this.startRadius;
          car.z = Math.cos(a) * this.startRadius;
          car.y = 0;
          car.pitch = 0;
          car.angle = Math.atan2(-car.x, -car.z);
        }
        if (car === this.chaseLeader) this.placeAheadOnCircuit(car, this.chaseHeadStart);
        car.px = car.x;
        car.pz = car.z;
        if (!this.track) { car.y = 0; car.pitch = 0; }
        car.gateNext = 0;
        car.laps = 0;
        car.gatesPassed = 0;
        car.finishPos = 0;
        car.trackIdx = -1;
        if (car === this.chaseLeader) {
          const count = this.gates.length || 1;
          const advance = Math.floor(this.chaseHeadStart / (this.circuitLength() / count));
          car.gatesPassed = advance;
          car.gateNext = advance % count;
          car.laps = Math.floor(advance / count);
        }
        car.wrongT = 0;
        car.wrongWarned = false;
        car.vx = 0;
        car.vz = 0;
        car.angularVel = 0;
        car.steer = 0;
        car.boost = 0.55;
        car.boostLocked = false;
        car.boosting = false;
        car.wasBoosting = false;
        car.simLevel = 0;
        car.flameAcc = 0;
        car.stun = 0;
        car.score = 0;
        car.hits = 0;
        car.bestHit = 0;
        car.input = playerInput();
        // Le joueur garde le moteur électrique ; chaque rivale tire un son au hasard.
        car.engineVariant = car.isPlayer ? null : this.audio.randomEngineVariant();
        car.aiThink = 0;
        car.target = -1;
        car.stuck = 0;
        car.reverseTimer = 0;
        car.aiBoostTimer = 0;
        car.aiBoostCooldown = 1.2 + i * 0.55;
        car.aiRest = 0;
        car.aiWanderX = 0;
        car.aiWanderZ = 0;
        car.lastWallHit = -10;
        car.lastBumper = null;
        car.lastBumperTime = -10;
      }

      this.matchTime = this.matchDuration();
      this.resetFlag();
      this.aiLevel = this.difficultyDef.base;
      // Recentrage du gyroscope DualSense : la position actuelle devient le point neutre.
      // Un calibrage utilisateur enregistré est conservé.
      if (this.dualsense && this.dualsense.api && this.dualsense.connected) {
        if (this.dualsenseBias && this.dualsense.api.useUserBias) this.dualsense.api.useUserBias(this.dualsenseBias);
        else this.dualsense.api.recenter(60);
      }
      this.playTime = 0;
      this.goFlash = 0;
      this.confettiTimer = 0;
      this.confettiTick = 0;
      this.countdown = 0;
      this.countdownShown = '';
      this.shake = 0;
      this.snapCamera = false;
      for (let i = 0; i < this.particles.length; i++) this.particlePool.push(this.particles[i]);
      this.particles.length = 0;
      this.lastImpact = Object.create(null);
      this.lastWrongToast = -10;
      this.lbLastScores = [];
      this.lastLbUpdate = -1;

      this.hideCountdown();
      this.clearToasts();
      this.dom.hurtFlash.classList.remove('on');
      global.clearTimeout(this.hurtFlashTimer);

      this.lastScoreShown = -1;
      this.lastTimerShown = '';
      this.lastBoostShown = -1;
      this.lastSpeedShown = '';
      this.lastFpsShown = '';
      if (this.dom.speedValue) this.dom.speedValue.textContent = '0';
      if (this.dom.fpsValue) this.dom.fpsValue.textContent = '60';
      this.dom.scoreValue.textContent = '0';
      const startTime = this.matchTime;
      this.dom.timerValue.textContent = Math.floor(startTime / 60) + ':' + String(startTime % 60).padStart(2, '0');
      this.dom.timerPanel.classList.remove('urgent');
      this.dom.scorePanel.classList.remove('bump');
      this.dom.boostFill.style.width = '55%';
      this.dom.boostPanel.classList.remove('active', 'empty');
      this.hudFlags.urgent = false;
      this.hudFlags.boostActive = false;
      this.hudFlags.boostEmpty = false;
      this.hudFlags.wrong = false;
      this.lastRaceLap = '';
      this.lastRaceGate = '';
      if (this.dom.statsHud) {
        this.dom.statsHud.classList.toggle('no-race', !this.race);
      }
      if (this.dom.raceHud) {
        this.dom.raceHud.classList.toggle('hidden', !this.race || this.flag.active);
        this.dom.raceHud.classList.remove('wrong');
        if (this.race) {
          if (this.mode === 'race3') {
            this.dom.raceLap.textContent = 'Tour 1/' + RACE_LAPS;
            this.dom.raceGate.textContent = 'Porte 1/' + this.gates.length;
          } else if (this.mode === 'chase') {
            this.dom.raceLap.textContent = 'Tour 1';
            this.dom.raceGate.textContent = 'Écart ' + Math.round(this.chaseHeadStart) + ' m';
          } else {
            this.dom.raceLap.textContent = 'Tour 1';
            this.dom.raceGate.textContent = 'Porte 1/' + this.gates.length;
          }
        }
      }
      if (this.dom.flagHud) {
        this.dom.flagHud.classList.toggle('hidden', !this.flag.active);
        this.dom.flagHud.classList.remove('wrong');
        this.dom.flagOwner.textContent = 'Libre';
        this.dom.flagTimer.textContent = FLAG_HOLD_TIME + ' s pour gagner';
      }
      this.lastFlagOwner = '';
      this.lastFlagTimer = '';
      this.updateLeaderboard(true);
    }

    startRound() {
      this.settingsOpen = false;
      this.audio.resume();
      this.audio.click();
      this.audio.startEngine();
      this.clearInputs();
      this.requestGyro();

      this.resetRound();
      this.state = 'countdown';
      this.countdown = 3.0;
      this.snapCamera = true;
      this.hintTime = 8.5;
      this.dom.controlsHint.classList.remove('faded');

      this.showOverlay(null);
      this.showHud(true);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      this.updateHud();
    }

    updateCountdown(dt) {
      const input = this.player.input;
      this.readPlayerInput(input);

      this.countdown -= dt;
      if (this.countdown > 0) {
        const n = String(Math.ceil(this.countdown));
        if (n !== this.countdownShown) {
          this.showCountdown(n, false);
          if (this.audio.ctx) {
            if (this.audio.ctx.state === 'suspended') this.audio.resume();
            this.audio.countdownBeep(false);
          }
        }
        return;
      }

      this.beginPlaying();
    }

    beginPlaying() {
      this.state = 'playing';
      this.matchTime = this.matchDuration();
      this.playTime = 0;
      this.goFlash = 0.85;
      this.showCountdown('GO !', true);
      if (this.audio.ctx) this.audio.countdownBeep(true);
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.clearInputs();
      this.audio.setEngine(0, 0, false, false);
      this.audio.click();
      this.dom.touchControls.classList.add('hidden');
      this.dom.pause.classList.remove('hidden');
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.clearInputs();
      this.requestGyro();
      this.state = 'playing';
      this.dom.pause.classList.add('hidden');
      if (this.hudVisible) this.dom.touchControls.classList.remove('hidden');
      this.lastTs = performance.now();
      this.audio.resume();
      this.audio.click();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    goToMenu() {
      this.clearInputs();
      this.audio.setEngine(0, 0, false, false);
      this.audio.click();
      this.resetRound();
      this.state = 'menu';
      this.showHud(false);
      this.showOverlay('menu');
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    endRound() {
      this.state = 'ended';
      this.matchTime = 0;
      this.goFlash = 0;
      this.hideCountdown();
      this.clearInputs();
      this.audio.setEngine(0, 0, false, false);
      this.dom.hurtFlash.classList.remove('on');

      const player = this.player;
      const flagWin = this.flag.active ? this.flag.winner : null;
      const raceMode = isRaceMode(this.mode) && !!this.race;
      let raceWin = null;
      let sorted;
      if (flagWin) {
        // Mode drapeau : le gagnant passe en tête, les autres suivent au score.
        const rest = this.cars.filter(function (c) { return c !== flagWin; }).sort(compareCars);
        sorted = [flagWin].concat(rest);
      } else if (raceMode) {
        // Course ou poursuite : le vainqueur passe en tête, puis le classement de course.
        this.raceWinner = this.raceWinner || this.raceStandings()[0];
        raceWin = this.raceWinner;
        const standings = this.raceStandings();
        sorted = [raceWin].concat(standings.filter(function (c) { return c !== raceWin; }));
      } else {
        sorted = this.cars.slice().sort(compareCars);
      }
      let rank = 1;
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i].isPlayer) { rank = i + 1; break; }
      }

      const title = this.dom.resultTitle;
      title.classList.remove('first', 'podium');
      let subtitle;

      if (flagWin) {
        if (flagWin.isPlayer) {
          title.textContent = 'Drapeau conservé !';
          title.classList.add('first');
          subtitle = 'Vous avez gardé le drapeau ' + FLAG_HOLD_TIME + ' secondes. ' + formatScore(player.score) + ' points au compteur !';
        } else {
          title.textContent = flagWin.name + ' garde le drapeau';
          title.classList.add('podium');
          subtitle = flagWin.name + ' a gardé le drapeau ' + FLAG_HOLD_TIME + ' secondes. Reprenez le volant et arrachez-le-lui !';
        }
      } else if (this.mode === 'race3' && raceMode) {
        if (raceWin && raceWin.isPlayer) {
          title.textContent = 'Course gagnée !';
          title.classList.add('first');
          subtitle = 'Vous franchissez les ' + RACE_LAPS + ' tours en premier sur ce circuit. Belle course !';
        } else {
          title.textContent = (raceWin ? raceWin.name : 'Un rival') + ' remporte la course';
          title.classList.add('podium');
          subtitle = (raceWin ? raceWin.name : 'Un rival') + ' a franchi les ' + RACE_LAPS + ' tours en premier. Vous terminez ' + rank + (rank === 1 ? 'er' : 'e') + ' : reprenez le volant pour la revanche !';
        }
      } else if (this.mode === 'chase' && raceMode) {
        const leaderName = this.chaseLeader ? this.chaseLeader.name : 'Le lièvre';
        if (raceWin && raceWin.isPlayer) {
          title.textContent = 'Poursuite réussie !';
          title.classList.add('first');
          subtitle = 'Vous avez rattrapé ' + leaderName + ' en ' + Math.round(this.chaseElapsed) + ' secondes. Il ne vous échappera plus !';
        } else {
          title.textContent = leaderName + ' garde son avance';
          title.classList.add('podium');
          const leader = this.chaseLeader;
          const gap = leader ? Math.round(Math.hypot(player.x - leader.x, player.z - leader.z)) : 0;
          subtitle = leaderName + ' a échappé à la poursuite : il vous restait ' + gap + ' m à combler à la fin du temps. Reprenez le volant et rattrapez-le !';
        }
      } else if (rank === 1) {
        title.textContent = 'Champion de l’arène !';
        title.classList.add('first');
        subtitle = 'Vous écrasez la concurrence avec ' + formatScore(player.score) + ' points. Le public en redemande !';
      } else if (rank === 2) {
        title.textContent = '2e place sur le podium';
        title.classList.add('podium');
        const diff = sorted[0].score - player.score;
        subtitle = diff > 0
          ? 'Il vous manquait ' + formatScore(diff) + ' points pour coiffer ' + sorted[0].name + '. Une charge de plus et la victoire était à vous.'
          : sorted[0].name + ' vous devance de justesse. La revanche est pour tout de suite.';
      } else if (rank === 3) {
        title.textContent = '3e place sur le podium';
        title.classList.add('podium');
        const diff = sorted[1].score - player.score;
        subtitle = diff > 0
          ? 'Encore ' + formatScore(diff) + ' points et vous doubliez ' + sorted[1].name + '. Belle bagarre dans l’arène.'
          : 'Le podium se joue à presque rien. Belle bagarre dans l’arène.';
      } else {
        title.textContent = rank + 'e place';
        const diff = sorted[2].score - player.score;
        subtitle = diff > 0
          ? 'Il vous manquait ' + formatScore(diff) + ' points pour monter sur le podium. Reprenez le volant et retentez votre chance !'
          : 'Le podium s’est joué à presque rien. Reprenez le volant et retentez votre chance !';
      }
      this.dom.resultSubtitle.textContent = subtitle;

      const list = this.dom.resultList;
      while (list.firstChild) list.removeChild(list.firstChild);
      const frag = document.createDocumentFragment();
      for (let i = 0; i < sorted.length; i++) {
        const car = sorted[i];
        const row = document.createElement('li');
        row.className = 'result-row' + (car.isPlayer ? ' is-player' : '');

        const rk = document.createElement('span');
        rk.className = 'result-rank';
        rk.textContent = String(i + 1);

        const dot = document.createElement('span');
        dot.className = 'result-dot';
        dot.style.setProperty('--dot', car.colorCss);

        const name = document.createElement('span');
        name.className = 'result-name';
        name.textContent = car.name;

        const hits = document.createElement('span');
        hits.className = 'result-hits';
        hits.textContent = car.hits + (car.hits > 1 ? ' charges' : ' charge');

        const pts = document.createElement('span');
        pts.className = 'result-points';
        pts.textContent = raceMode ? this.raceResultText(car) : formatScore(car.score);

        row.appendChild(rk);
        row.appendChild(dot);
        row.appendChild(name);
        row.appendChild(hits);
        row.appendChild(pts);
        frag.appendChild(row);
      }
      list.appendChild(frag);

      this.dom.statScore.textContent = formatScore(player.score);
      this.dom.statHits.textContent = String(player.hits);
      this.dom.statBest.textContent = formatScore(player.bestHit);

      this.showHud(false);
      this.showOverlay('results');
      this.audio.fanfare(rank === 1);

      this.shake = 0;
      this.confettiTimer = 2.5;
      this.confettiTick = 0;
      this.spawnConfetti(130);
    }

    updateEnded(dt) {
      if (this.confettiTimer > 0) {
        this.confettiTimer -= dt;
        this.confettiTick -= dt;
        if (this.confettiTick <= 0) {
          this.confettiTick = 0.2;
          this.spawnConfetti(14);
        }
      }
    }

    /* ---------------- Boucle de jeu ---------------- */

    frame(ts) {
      let dt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      if (!(dt > 0)) dt = 0;
      if (dt > 0.1) dt = 0.1;

      // Onglet caché : on ne simule ni ne rend rien, on attend simplement l'image suivante.
      if (document.hidden) {
        global.requestAnimationFrame(this.frame);
        return;
      }

      this.time += dt;
      this.trackPerformance(dt);
      this.pollGamepad();
      this.updateDualsenseGyro(dt);

      if (this.state === 'countdown') {
        this.updateCountdown(dt);
      } else if (this.state === 'playing') {
        // Sous-pas de simulation : le jeu garde le bon rythme même à faible cadence.
        let remaining = dt;
        let guard = 0;
        while (remaining > 0.0001 && this.state === 'playing' && guard < 8) {
          const step = Math.min(remaining, 1 / 45);
          this.updatePlaying(step);
          remaining -= step;
          guard++;
        }
      } else if (this.state === 'ended') {
        this.updateEnded(dt);
      }

      if (this.state !== 'paused') {
        this.updateParticles(dt);
        this.shake *= Math.exp(-7 * dt);
        if (this.shake < 0.002) this.shake = 0;
        this.updateCamera(dt);
        this.updateCameraRoll(dt);
      }

      // Audio des moteurs : une seule mise à jour par image, après tous les sous-pas.
      if (this.state === 'playing' || this.state === 'countdown') {
        const p = this.player;
        const pi = p.input;
        const speed = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
        const rawAccel = dt > 0.0005 ? (speed - this.enginePrevSpeed) / dt : 0;
        this.engineAccel += (rawAccel - this.engineAccel) * Math.min(1, dt * 12);
        this.enginePrevSpeed = speed;
        // Repère du joueur pour placer et décaler les moteurs des rivales.
        const L = this.audio.listener;
        L.x = p.x; L.z = p.z; L.vx = p.vx; L.vz = p.vz;
        L.fx = Math.sin(p.angle); L.fz = Math.cos(p.angle);
        this.audio.setEngine(speed, pi.throttle, p.boosting, true, this.engineAccel);
        for (let i = 0; i < this.cars.length; i++) {
          const car = this.cars[i];
          if (!car.isPlayer) this.audio.updateCarEngine(car, true);
        }
        this.carsAudioOn = true;
      } else {
        this.enginePrevSpeed = 0;
        this.engineAccel = 0;
        if (this.carsAudioOn) {
          for (let i = 0; i < this.cars.length; i++) {
            const car = this.cars[i];
            if (!car.isPlayer) this.audio.stopCarEngine(car);
          }
          this.carsAudioOn = false;
        }
      }

      this.updateHud();
      this.updateMenuIdle();

      // Menu masqué pour inactivité : la scène 3D n'est pas redessinée.
      if (!(this.state === 'menu' && this.menuIdle)) {
        const scene = this.scene;
        let flagScene = null;
        if (this.flag && this.flag.active && this.state !== 'menu') {
          const holder = this.flag.holder;
          const fs = this._flagScene;
          if (holder) {
            fs.x = holder.x; fs.y = (holder.y || 0) + 1.05; fs.z = holder.z; fs.color = holder.color;
          } else {
            fs.x = this.flag.x; fs.y = this.flag.y || 0; fs.z = this.flag.z;
          }
          flagScene = fs;
        }
        scene.time = this.time;
        scene.flag = flagScene;
        scene.camera = this.camera;
        scene.cars = this.cars;
        scene.player = this.player;
        scene.firstPerson = this.cameraMode === 'onboard' && this.state !== 'menu' && this.state !== 'ended';
        scene.particles = this.particles;
        scene.arena = this.arenaId;
        scene.bound = this.bound;
        scene.race = this.race;
        scene.track = this.track;
        scene.obstacles = this.obstacles;
        scene.gates = this.gates;
        scene.nextGate = this.player.gateNext;
        this.renderer.render(scene);
      }

      global.requestAnimationFrame(this.frame);
    }

    updatePlaying(dt) {
      this.playTime += dt;
      this.matchTime -= dt;

      if (this.goFlash > 0) {
        this.goFlash -= dt;
        if (this.goFlash <= 0) this.hideCountdown();
      }

      this.readPlayerInput(this.player.input);
      this.updateAIDifficulty(dt);

      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        car.px = car.x;
        car.pz = car.z;
        if (!car.isPlayer) this.updateAI(car, dt);
        this.updateDrive(car, car.input, dt);
      }

      this.resolveCollisions();
      if (this.race && !this.flag.active) {
        for (let i = 0; i < this.cars.length; i++) this.checkGates(this.cars[i]);
        this.updateWrongWay(dt);
      }
      if (this.flag.active) this.updateFlag(dt);
      this.emitBoostParticles(dt);

      if (this.hintTime > 0) {
        this.hintTime -= dt;
        if (this.hintTime <= 0) this.dom.controlsHint.classList.add('faded');
      }

      // Poursuite : la manche s'arrête dès que le joueur arrive à portée du lièvre.
      if (this.mode === 'chase' && this.race && this.state === 'playing') {
        this.chaseElapsed += dt;
        const leader = this.chaseLeader;
        if (leader && !this.chaseCaught) {
          const pd = Math.hypot(this.player.x - leader.x, this.player.z - leader.z);
          if (pd < CHASE_CATCH_DIST && Math.abs((this.player.y || 0) - (leader.y || 0)) < 2.5) {
            this.chaseCaught = true;
            this.raceWinner = this.player;
            this.showToast('RATTRAPÉ !', 'gold');
            this.endRound();
            return;
          }
        }
      }

      if (this.state === 'playing' && this.matchTime <= 0) {
        this.matchTime = 0;
        // Fin du temps en mode drapeau : le porteur du drapeau l'emporte, sinon le score décide.
        if (this.flag.active && this.flag.holder) this.flag.winner = this.flag.holder;
        // Course : le mieux placé l'emporte. Poursuite : le lièvre l'emporte s'il n'est pas rattrapé.
        if (this.mode === 'race3' && this.race && !this.raceWinner) this.raceWinner = this.raceStandings()[0];
        if (this.mode === 'chase' && this.race && !this.raceWinner) this.raceWinner = this.chaseLeader || this.raceStandings()[0];
        this.endRound();
      }
    }

    /* ---------------- Modes de course sur circuit ---------------- */

    // Longueur d'un tour : tracé libre, sinon périmètre approché de l'ellipse.
    circuitLength() {
      if (this.track) return this.track.length;
      const race = this.race;
      if (!race) return 100;
      const rx = race.rx || race.radius || 15;
      const rz = race.rz || race.radius || 15;
      return Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz)));
    }

    // Place une voiture plus loin sur le circuit (avance de la poursuite).
    placeAheadOnCircuit(car, dist) {
      const track = this.track;
      if (track) {
        const q = trackPointAt(track, dist, this._scratch.pointA);
        const lane = M.clamp(car.laneOffset, -(track.halfSpan - 2.5), track.halfSpan - 2.5);
        car.x = q.x + q.nx * lane;
        car.z = q.z + q.nz * lane;
        car.y = q.y || 0;
        car.pitch = -Math.atan(q.slope || 0);
        car.angle = Math.atan2(q.tx, q.tz);
        return;
      }
      const race = this.race;
      const rx = race.rx || race.radius;
      const rz = race.rz || race.radius;
      const lane = M.clamp(car.laneOffset, -(race.halfSpan - 2.5), race.halfSpan - 2.5);
      const frac = ((dist / this.circuitLength()) % 1 + 1) % 1;
      const a = frac * TAU;
      car.x = (rx + lane) * Math.sin(a);
      car.z = (rz + lane) * Math.cos(a);
      car.y = 0;
      car.pitch = 0;
      car.angle = Math.atan2(rx * Math.cos(a), -rz * Math.sin(a));
    }

    // Classement des courses : premier arrivé, puis progression sur la piste.
    raceStandings() {
      const self = this;
      return this.cars.slice().sort(function (a, b) {
        if (a.finishPos && b.finishPos) return a.finishPos - b.finishPos;
        if (a.finishPos) return -1;
        if (b.finishPos) return 1;
        const diff = self.raceProgress(b) - self.raceProgress(a);
        if (Math.abs(diff) > 0.0001) return diff;
        return compareCars(a, b);
      });
    }

    // Texte court affiché dans le classement et les résultats des modes de course.
    raceStandingText(car) {
      if (this.mode === 'race3') return Math.min(car.laps + 1, RACE_LAPS) + '/' + RACE_LAPS;
      return 'T' + (car.laps + 1);
    }

    raceResultText(car) {
      if (this.mode === 'race3') return Math.min(car.laps, RACE_LAPS) + '/' + RACE_LAPS + ' tours';
      return 'Tour ' + (car.laps + 1);
    }

    /* ---------------- Mode drapeau ---------------- */

    matchDuration() {
      if (this.mode === 'flag') return FLAG_MATCH_TIME;
      if (this.mode === 'race3' && this.race) {
        return Math.round(M.clamp((RACE_LAPS * this.circuitLength()) / 8 + 30, 120, 1200));
      }
      if (this.mode === 'chase' && this.race) {
        return Math.round(M.clamp(this.circuitLength() / 8 + 30, 60, 600));
      }
      return MATCH_TIME;
    }

    // Remet le drapeau en place pour la manche : actif seulement en mode drapeau.
    resetFlag() {
      const flag = this.flag;
      flag.active = this.mode === 'flag';
      flag.holder = null;
      flag.trackIdx = -1;
      flag.holdTime = 0;
      flag.winner = null;
      flag.x = 0;
      flag.y = 0;
      flag.z = 0;
      if (flag.active) this.placeFlag();
    }

    // Place le drapeau à un emplacement aléatoire accessible aux voitures.
    placeFlag() {
      const flag = this.flag;
      flag.trackIdx = -1;
      if (this.track) {
        // Circuit sur tracé : le drapeau se pose sur la piste, loin de la ligne de départ.
        const L = this.track.length;
        const s = L * (0.15 + Math.random() * 0.7);
        const maxLane = Math.max(1.4, this.track.halfSpan - 3.2);
        const lane = (Math.random() * 2 - 1) * maxLane;
        const q = trackPointAt(this.track, s, this._scratch.pointA);
        flag.x = q.x + q.nx * lane;
        flag.z = q.z + q.nz * lane;
        flag.y = q.y || 0;
        return;
      }
      if (this.race) {
        // Circuit en anneau ou en ovale : le drapeau se pose sur la piste.
        const rx = this.race.rx || this.race.radius;
        const rz = this.race.rz || this.race.radius;
        const maxOff = Math.max(1.4, this.race.halfSpan - 3.2);
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * TAU;
          const off = (Math.random() * 2 - 1) * maxOff;
          const x = (rx + off) * Math.sin(a);
          const z = (rz + off) * Math.cos(a);
          if (!this.isFreeSpot(x, z, 2.2)) continue;
          flag.x = x;
          flag.z = z;
          flag.y = 0;
          return;
        }
      }
      // Arène libre : point au hasard sur le sol, sans obstacle et loin des départs.
      const limit = Math.max(6, this.bound - 4.5);
      for (let i = 0; i < 160; i++) {
        const a = Math.random() * TAU;
        const r = Math.sqrt(Math.random()) * limit;
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r;
        if (!this.isFreeSpot(x, z, 3.0)) continue;
        let clear = true;
        for (let j = 0; j < this.cars.length; j++) {
          if (Math.hypot(x - this.cars[j].x, z - this.cars[j].z) < 6) { clear = false; break; }
        }
        if (!clear) continue;
        flag.x = x;
        flag.z = z;
        flag.y = 0;
        return;
      }
      // Repli : un point libre proche du centre.
      flag.x = 0;
      flag.z = 0;
      flag.y = 0;
      for (let r = 4; r < limit; r += 1.5) {
        for (let k = 0; k < 12; k++) {
          const a = k * TAU / 12;
          const x = Math.sin(a) * r, z = Math.cos(a) * r;
          if (this.isFreeSpot(x, z, 3.0)) { flag.x = x; flag.z = z; return; }
        }
      }
    }

    // Récupération, garde et fin de manche du drapeau.
    updateFlag(dt) {
      const flag = this.flag;
      if (!flag.active || flag.winner) return;
      if (flag.holder) {
        flag.holdTime += dt;
        if (flag.holdTime >= FLAG_HOLD_TIME) {
          flag.holdTime = FLAG_HOLD_TIME;
          flag.winner = flag.holder;
          this.showToast(flag.holder.isPlayer ? 'DRAPEAU CONSERVÉ !' : flag.holder.name + ' GAGNE !', flag.holder.isPlayer ? 'gold' : 'bad');
          this.endRound();
        }
        return;
      }
      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        if (Math.abs((car.y || 0) - flag.y) > 2.0) continue;
        if (Math.hypot(car.x - flag.x, car.z - flag.z) < CAR_RADIUS + 1.35) {
          this.giveFlag(car);
          break;
        }
      }
    }

    giveFlag(car) {
      const flag = this.flag;
      flag.holder = car;
      flag.holdTime = 0;
      this.spawnSparks(flag.x, (flag.y || 0) + 1.2, flag.z, 18, 0.65, car.color);
      if (car.isPlayer) {
        this.showToast('DRAPEAU ! GARDEZ-LE ' + FLAG_HOLD_TIME + ' S', 'gold');
        this.audio.gate(true);
      } else {
        this.showToast(car.name + ' PREND LE DRAPEAU', 'bad');
      }
    }

    // Cible à poursuivre en mode drapeau : le porteur s'il y en a un, sinon le drapeau.
    // Renvoie null pour le porteur lui-même.
    flagSeekTarget(car) {
      const flag = this.flag;
      if (flag.holder === car) return null;
      if (flag.holder) return flag.holder;
      return flag;
    }

    // Porteur du drapeau : point de fuite à l'opposé du rival le plus proche.
    pickFlee(car) {
      let near = null, bestD = Infinity;
      for (let i = 0; i < this.cars.length; i++) {
        const o = this.cars[i];
        if (o === car) continue;
        const d = Math.hypot(o.x - car.x, o.z - car.z);
        if (d < bestD) { bestD = d; near = o; }
      }
      const away = near ? Math.atan2(car.x - near.x, car.z - near.z) : Math.random() * TAU;
      for (let i = 0; i < 10; i++) {
        const a = away + (Math.random() - 0.5) * 1.6;
        const step = 10 + Math.random() * 6;
        const x = car.x + Math.sin(a) * step;
        const z = car.z + Math.cos(a) * step;
        if (this.isFreeSpot(x, z, 2.6)) {
          car.aiWanderX = x;
          car.aiWanderZ = z;
          return;
        }
      }
      car.aiWanderX = 0;
      car.aiWanderZ = 0;
    }

    // Évite la paroi de l'arène : dévie la direction vers le centre près du bord.
    steerAwayFromWall(car, dx, dz, dist, desired) {
      const r = Math.sqrt(car.x * car.x + car.z * car.z) || 0.001;
      const wallZone = this.bound - 3.6;
      if (r <= wallZone) return desired;
      const proximity = M.clamp((r - wallZone) / 3.6, 0, 1);
      const outward = (dx * car.x + dz * car.z) / (dist * r);
      const weight = proximity * Math.max(0.25, outward) * 1.8;
      const toCenter = Math.atan2(-car.x, -car.z);
      const vx = dx / dist * (1 - weight) + Math.sin(toCenter) * weight;
      const vz = dz / dist * (1 - weight) + Math.cos(toCenter) * weight;
      return Math.atan2(vx, vz);
    }

    // Évite les obstacles : dévie la direction vers le côté libre.
    steerAroundObstacles(car, desired) {
      const obstacles = this.obstacles;
      if (!obstacles.length) return desired;
      const dvx = Math.sin(desired), dvz = Math.cos(desired);
      const speedNow = Math.sqrt(car.vx * car.vx + car.vz * car.vz);
      let ax = 0, az = 0;
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        const cr = ob.shape === 'box' ? Math.sqrt(ob.hw * ob.hw + ob.hd * ob.hd) : ob.r;
        const toX = ob.x - car.x, toZ = ob.z - car.z;
        const od = Math.sqrt(toX * toX + toZ * toZ) || 0.001;
        const clear = cr + CAR_RADIUS + 1.1;
        const reach = clear + 3.4 + speedNow * 0.3;
        if (od > reach) continue;
        const ux = toX / od, uz = toZ / od;
        const facing = ux * dvx + uz * dvz;
        if (facing < -0.15) continue;
        const near = M.clamp((reach - od) / (reach - clear), 0, 1);
        const weight = near * (0.35 + facing);
        if (weight <= 0) continue;
        let cross = dvx * uz - dvz * ux;
        if (Math.abs(cross) < 0.08) cross += (car.id % 2 ? 0.08 : -0.08);
        const side = cross > 0 ? -1 : 1;
        ax += side * -dvz * weight * 1.9;
        az += side * dvx * weight * 1.9;
      }
      return (ax !== 0 || az !== 0) ? Math.atan2(dvx + ax, dvz + az) : desired;
    }

    // Blocage : déclenche une marche arrière brève. Renvoie true si l'IA recule.
    recoverAI(car, diff, absDiff, speed, dt, angleLimit, stuckLimit, reverseTime) {
      if (absDiff > angleLimit && speed < 1.4) car.stuck += dt;
      else car.stuck = Math.max(0, car.stuck - dt * 2.2);
      if (car.stuck > stuckLimit) {
        car.reverseTimer = reverseTime;
        car.stuck = 0;
        car.aiThink = Math.min(car.aiThink, 0.8);
      }
      if (car.reverseTimer > 0) {
        car.reverseTimer -= dt;
        return true;
      }
      return false;
    }

    // Boost de l'IA : renvoie true si elle doit booster à ce pas.
    decideAIBoost(car, dt, absDiff, allow) {
      if (car.aiBoostCooldown > 0) car.aiBoostCooldown -= dt;
      if (car.aiBoostTimer > 0) car.aiBoostTimer -= dt;
      let boost = car.aiBoostTimer > 0 && car.boost > 0.015;
      const aggro = car.aggression * this.difficultyDef.aggro * (0.85 + 0.15 * this.aiLevel);
      if (!boost && allow && car.aiBoostCooldown <= 0 && car.reverseTimer <= 0 && absDiff < 0.3 && car.boost > 0.55) {
        car.aiBoostTimer = 0.4 + Math.random() * 0.3;
        car.aiBoostCooldown = Math.max(1.6, 2.4 + Math.random() * 1.8 - (aggro - 1) * 1.4);
        boost = true;
      }
      return boost;
    }

    // Niveau facile : sur un circuit, limite le gaz pour qu'un adversaire ne prenne pas trop d'avance.
    stalkLimit(car) {
      const diff = this.difficultyDef;
      if (!diff.stalk || !this.race) return 1;
      const lead = this.raceProgress(car) - this.raceProgress(this.player);
      if (lead <= diff.maxLead - 0.2) return 1;
      return M.clamp(1 - (lead - diff.maxLead + 0.2) * 2.2, 0.22, 1);
    }

    // IA en mode drapeau sur une arène ou un anneau : poursuivre le drapeau, ou fuir avec.
    updateFlagAI(car, dt) {
      car.aiThink -= dt;
      let tx, tz;
      const seek = this.flagSeekTarget(car);
      if (!seek) {
        // Porteur : fuir le rival le plus proche.
        if (car.aiThink <= 0 || Math.hypot(car.aiWanderX - car.x, car.aiWanderZ - car.z) < 2.6) {
          this.pickFlee(car);
          car.aiThink = 0.7 + Math.random() * 0.5;
        }
        tx = car.aiWanderX;
        tz = car.aiWanderZ;
      } else {
        const leadScale = 1 + (this.aiLevel - 1) * 0.8;
        const lead = (0.22 + Math.min(0.14, Math.hypot(seek.vx || 0, seek.vz || 0) * 0.012)) * leadScale;
        tx = seek.x + (seek.vx || 0) * lead;
        tz = seek.z + (seek.vz || 0) * lead;
      }

      let dx = tx - car.x, dz = tz - car.z;
      const dist = Math.sqrt(dx * dx + dz * dz) || 1;
      let desired = Math.atan2(dx, dz);
      const r = Math.sqrt(car.x * car.x + car.z * car.z) || 0.001;
      desired = this.steerAwayFromWall(car, dx, dz, dist, desired);
      desired = this.steerAroundObstacles(car, desired);

      const diff = M.wrapAngle(desired - car.angle);
      const absDiff = Math.abs(diff);
      const wobble = Math.sin(this.time * car.wobbleFreq + car.wobblePhase) * 0.1;
      let steer = M.clamp(diff * 2.6 + wobble, -1, 1);
      let throttle = 1;
      if (absDiff > 2.0) throttle = 0.25;
      else if (absDiff > 1.15) throttle = 0.65;

      // Détection de blocage : marche arrière brève.
      const speed = Math.sqrt(car.vx * car.vx + car.vz * car.vz);
      if (this.recoverAI(car, diff, absDiff, speed, dt, 1.2, 1.0, 0.65)) {
        throttle = -1;
        steer = -Math.sign(diff || 1);
      }
      const boost = this.decideAIBoost(car, dt, absDiff,
        dist > 4.5 && dist < 20 && car.boost > 0.5 && r < this.bound - 1.5);

      car.input.throttle = throttle;
      car.input.steer = steer;
      car.input.boost = boost;
    }

    /* ---------------- Pilotage ---------------- */

    // Le niveau des adversaires suit la performance du joueur : s'il domine, ils deviennent
    // plus rapides et plus mordants ; s'il est mené, ils baissent légèrement le rythme.
    updateAIDifficulty(dt) {
      let sum = 0, count = 0;
      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        if (!car.isPlayer) { sum += car.score; count++; }
      }
      if (!count) return;
      const avg = sum / count;
      const player = this.player;
      const gap = player.score - avg;
      const scale = Math.max(avg, player.score, 60);
      const diff = this.difficultyDef;
      const target = M.clamp(diff.base + (gap / scale) * diff.span, diff.min, diff.max);
      this.aiLevel += (target - this.aiLevel) * (1 - Math.exp(-0.35 * dt));
    }

    updateDrive(car, input, dt) {
      const throttle = M.clamp(input.throttle, -1, 1);
      const steerIn = M.clamp(input.steer, -1, 1);

      // Mode simulation : l'accélérateur de tous les pilotes monte par paliers progressifs.
      // Plus il est enfoncé (ou maintenu), plus le niveau et la vitesse grimpent.
      const simMode = this.simulation;
      if (simMode) {
        const target = throttle > 0 ? throttle : 0;
        const rate = target > car.simLevel ? SIM_RISE * Math.max(target, 0.3) : SIM_FALL;
        car.simLevel += (target - car.simLevel) * (1 - Math.exp(-rate * dt));
        if (car.simLevel < 0.001) car.simLevel = 0;
      }

      // Turbo : réserve limitée, verrouillée quand elle est vide.
      if (!input.boost) car.boostLocked = false;
      if (car.boostLocked && car.boost > 0.3) car.boostLocked = false;

      const canBoost = !!input.boost && !car.boostLocked && car.boost > 0.015 && throttle > -0.1;
      if (canBoost) {
        car.boosting = true;
        car.boost = Math.max(0, car.boost - BOOST_DRAIN * dt);
        if (car.boost <= 0.001) {
          car.boost = 0;
          car.boostLocked = true;
          car.boosting = false;
        }
      } else {
        car.boosting = false;
        car.boost = Math.min(1, car.boost + BOOST_REGEN * dt);
      }
      if (car.boosting && !car.wasBoosting) this.onBoostStart(car);
      car.wasBoosting = car.boosting;

      if (car.stun > 0) car.stun = Math.max(0, car.stun - dt);
      const stunFactor = car.stun > 0 ? 0.55 : 1;

      let fx0 = Math.sin(car.angle), fz0 = Math.cos(car.angle);
      let vf = car.vx * fx0 + car.vz * fz0;

      // Direction progressivement appliquée.
      const aiSkill = car.isPlayer ? 1 : this.aiLevel;
      const aiTurn = 1 + (aiSkill - 1) * 0.7;
      const aiPace = 1 + (aiSkill - 1) * 0.7;
      car.steer += (steerIn - car.steer) * (1 - Math.exp(-11 * dt));
      const speedFactor = M.clamp(Math.abs(vf) / 6, 0, 1);
      const turnRate = car.turnRate * aiTurn * (0.8 + 0.34 * speedFactor) * (car.boosting ? 0.86 : 1) * stunFactor;
      const reverseSign = vf < -0.5 ? -1 : 1;

      car.angle += (car.steer * turnRate * reverseSign + car.angularVel) * dt;
      car.angularVel *= Math.exp(-2.7 * dt);
      if (car.angularVel > 5.5) car.angularVel = 5.5;
      else if (car.angularVel < -5.5) car.angularVel = -5.5;

      const fx = Math.sin(car.angle), fz = Math.cos(car.angle);
      const rx = -fz, rz = fx; // droite locale
      vf = car.vx * fx + car.vz * fz;
      let vr = car.vx * rx + car.vz * rz;

      const simLevel = simMode ? car.simLevel : 0;
      const simMax = MAX_SPEED + (SIM_MAX_SPEED - MAX_SPEED) * simLevel;
      const maxForward = (car.boosting
        ? Math.max(MAX_BOOST_SPEED, simMax + 3 * simLevel)
        : (simMode ? simMax : MAX_SPEED)) * aiPace;
      if (throttle > 0.02) {
        const accel = (car.boosting ? BOOST_ACCEL : ACCEL) * throttle * (car.stun > 0 ? 0.85 : 1) * (simMode ? 0.75 + 0.5 * simLevel : 1) * aiPace;
        if (vf < maxForward) vf = Math.min(maxForward, vf + accel * dt);
      } else if (throttle < -0.02) {
        if (vf > 1.2) {
          vf += BRAKE * throttle * dt;
        } else if (vf > -MAX_REVERSE) {
          vf = Math.max(-MAX_REVERSE, vf + REVERSE_ACCEL * throttle * dt);
        } else {
          vf = Math.min(-MAX_REVERSE, vf + 8 * dt);
        }
      } else {
        vf -= vf * 1.25 * dt;
      }

      // Résistance et dérive latérale.
      const drag = car.boosting ? 0.25 : 0.36 + 0.012 * Math.abs(vf);
      vf -= vf * drag * dt;
      if (vf > maxForward) vf = Math.max(maxForward, vf - 8 * dt);
      const grip = car.boosting ? 3.4 : 7.5;
      vr *= Math.exp(-grip * dt);

      car.vx = fx * vf + rx * vr;
      car.vz = fz * vf + rz * vr;
      car.x += car.vx * dt;
      car.z += car.vz * dt;
    }

    onBoostStart(car) {
      const fx = Math.sin(car.angle), fz = Math.cos(car.angle);
      this.spawnSparks(car.x - fx * 1.25, (car.y || 0) + 0.55, car.z - fz * 1.25, 10, 0.55, car.color, -fx, -fz);
      if (car.isPlayer) {
        this.audio.boost();
        this.addShake(0.16);
      }
    }

    addShake(v) {
      this.shake = Math.min(1.25, this.shake + v);
    }

    /* ---------------- Intelligence artificielle ---------------- */

    chooseTarget(car) {
      let best = null;
      let bestScore = -1;
      let topScore = 1;
      for (let i = 0; i < this.cars.length; i++) {
        if (this.cars[i].score > topScore) topScore = this.cars[i].score;
      }

      for (let i = 0; i < this.cars.length; i++) {
        const other = this.cars[i];
        if (other === car) continue;
        const dx = other.x - car.x, dz = other.z - car.z;
        const dist = Math.hypot(dx, dz);
        let s = 1 / (dist + 5);
        s *= 0.8 + Math.random() * 0.5;
        if (other.isPlayer) s *= car.playerBias;
        s *= 1 + Math.min(0.35, other.score / (topScore * 2.2));
        if (s > bestScore) {
          bestScore = s;
          best = other;
        }
      }

      car.target = best ? best.id : -1;
      const reaction = 1 + (1 - this.aiLevel) * 0.8;
      car.aiThink = (1.6 + Math.random() * 2.0) * reaction;
    }

    updateAI(car, dt) {
      // Mode drapeau : sur une arène ou un anneau, l'IA poursuit le drapeau ou fuit avec.
      if (this.flag.active && !this.track) {
        this.updateFlagAI(car, dt);
        return;
      }
      if (this.race) {
        this.updateCircuitAI(car, dt);
        return;
      }
      car.aiThink -= dt;
      if (car.aiThink <= 0 || car.target < 0 || car.target === car.id || !this.cars[car.target]) {
        this.chooseTarget(car);
      }
      const target = this.cars[car.target] || this.player;

      let tx, tz;
      if (car.aiRest > 0) {
        // Après une charge réussie, l'IA reprend son souffle et se replace.
        car.aiRest -= dt;
        let wdx = car.aiWanderX - car.x, wdz = car.aiWanderZ - car.z;
        if (Math.hypot(wdx, wdz) < 2.6) {
          this.pickWander(car);
          wdx = car.aiWanderX - car.x;
          wdz = car.aiWanderZ - car.z;
        }
        tx = car.aiWanderX;
        tz = car.aiWanderZ;
      } else {
        // Point d'interception simple devant la cible.
        const leadScale = 1 + (this.aiLevel - 1) * 0.8;
        const lead = (0.22 + Math.min(0.14, Math.hypot(target.vx, target.vz) * 0.012)) * leadScale;
        tx = target.x + target.vx * lead;
        tz = target.z + target.vz * lead;
      }

      let dx = tx - car.x, dz = tz - car.z;
      const dist = Math.sqrt(dx * dx + dz * dz) || 1;
      let desired = Math.atan2(dx, dz);
      const r = Math.sqrt(car.x * car.x + car.z * car.z) || 0.001;
      desired = this.steerAwayFromWall(car, dx, dz, dist, desired);
      desired = this.steerAroundObstacles(car, desired);

      const diff = M.wrapAngle(desired - car.angle);
      const absDiff = Math.abs(diff);
      const resting = car.aiRest > 0;
      const wobble = resting ? 0 : Math.sin(this.time * car.wobbleFreq + car.wobblePhase) * 0.1;
      let steer = M.clamp(diff * 2.6 + wobble, -1, 1);
      let throttle = resting ? 0.62 : 1;

      if (absDiff > 2.0) throttle = resting ? 0.3 : 0.25;
      else if (absDiff > 1.15) throttle = resting ? 0.45 : 0.65;

      // Détection de blocage : marche arrière brève.
      const speed = Math.sqrt(car.vx * car.vx + car.vz * car.vz);
      if (this.recoverAI(car, diff, absDiff, speed, dt, 1.2, 1.0, 0.65)) {
        throttle = -1;
        steer = -Math.sign(diff || 1);
      }
      let boost = !resting && this.decideAIBoost(car, dt, absDiff,
        !resting && dist > 4.5 && dist < 17 && car.boost > 0.6 && r < this.bound - 1.5);

      const stalk = this.stalkLimit(car);
      if (stalk < 1) {
        throttle = Math.min(throttle, stalk);
        boost = false;
      }
      car.input.throttle = throttle;
      car.input.steer = steer;
      car.input.boost = boost;
    }

    /* ---------------- Circuit : portes et sens imposé ---------------- */

    updateCircuitAI(car, dt) {
      if (this.track) {
        this.updatePathAI(car, dt);
        return;
      }
      car.aiThink -= dt;
      if (car.aiThink <= 0 || car.target < 0 || car.target === car.id || !this.cars[car.target]) {
        this.chooseTarget(car);
      }

      const race = this.race;
      const rx = race.rx || race.radius;
      const rz = race.rz || race.radius;
      const laneMax = Math.max(2.4, race.halfSpan - 3.6);
      const lane = M.clamp(car.laneOffset, -laneMax, laneMax);
      // Point visé devant la voiture, toujours dans le sens du circuit : jamais de demi-tour.
      const gate = this.gates[car.gateNext];
      const ang = Math.atan2(car.x / rx, car.z / rz);
      let delta = gate.angle - ang;
      delta = ((delta % TAU) + TAU) % TAU;
      const ahead = M.clamp(delta + 0.12, 0.34, 0.66);
      const ta = ang + ahead;
      let tx = (rx + lane) * Math.sin(ta);
      let tz = (rz + lane) * Math.cos(ta);

      // Petit bonus d'agressivité : viser un rival juste devant, sans quitter la piste.
      const rival = this.cars[car.target];
      if (rival && rival !== car) {
        const rdx = rival.x - car.x, rdz = rival.z - car.z;
        const rd = Math.hypot(rdx, rdz);
        const gx = tx - car.x, gz = tz - car.z;
        const gd = Math.hypot(gx, gz) || 1;
        const align = rd > 0.01 ? (rdx * gx + rdz * gz) / (rd * gd) : 0;
        if (rd < 6.5 && align > 0.55) {
          const w = 0.42 * this.difficultyDef.aggro * (1 - rd / 6.5);
          tx += rdx * w;
          tz += rdz * w;
        }
      }

      const dx = tx - car.x, dz = tz - car.z;
      const diff = M.wrapAngle(Math.atan2(dx, dz) - car.angle);
      const absDiff = Math.abs(diff);
      const wobble = Math.sin(this.time * car.wobbleFreq + car.wobblePhase) * 0.05;
      let steer = M.clamp(diff * 2.6 + wobble, -1, 1);
      let throttle = 1;
      if (absDiff > 1.9) throttle = 0.3;
      else if (absDiff > 1.0) throttle = 0.62;

      // Détection de blocage : marche arrière brève.
      const speed = Math.sqrt(car.vx * car.vx + car.vz * car.vz);
      if (this.recoverAI(car, diff, absDiff, speed, dt, 1.1, 0.9, 0.6)) {
        throttle = -1;
        steer = -Math.sign(diff || 1);
      }
      let boost = this.decideAIBoost(car, dt, absDiff, absDiff < 0.22 && car.boost > 0.55);
      // Poursuite : le lièvre roule un peu moins vite pour rester rattrapable.
      if (car === this.chaseLeader) { throttle = Math.min(throttle, CHASE_LEADER_PACE); boost = false; }

      const stalk = this.stalkLimit(car);
      if (stalk < 1) {
        throttle = Math.min(throttle, stalk);
        boost = false;
      }
      car.input.throttle = throttle;
      car.input.steer = steer;
      car.input.boost = boost;
    }

    // IA sur un tracé libre (karting) : visée avant le long du tracé, décalage de voie et levée de pied en virage.
    updatePathAI(car, dt) {
      car.aiThink -= dt;
      if (car.aiThink <= 0 || car.target < 0 || car.target === car.id || !this.cars[car.target]) {
        this.chooseTarget(car);
      }

      const track = this.track;
      const scratch = this._scratch;
      const near = nearestOnTrack(track, car.x, car.z, car.y, car.trackIdx, scratch.near);
      car.trackIdx = near.idx;
      const speed = Math.sqrt(car.vx * car.vx + car.vz * car.vz);

      // Virage prévu : visée plus courte et pied levé dans les virages serrés.
      const probe = trackPointAt(track, near.s + 7, scratch.pointA);
      const bend = 1 - (near.tx * probe.tx + near.tz * probe.tz);
      const look = M.clamp(5.4 + speed * 0.34 - bend * 3.4, 4.0, 11.0);
      const laneMax = Math.max(1.4, track.halfSpan - 3.4);
      const lane = M.clamp(car.laneOffset, -laneMax, laneMax);
      // Point visé devant la voiture, toujours dans le sens du tracé : jamais de demi-tour.
      const q = trackPointAt(track, near.s + look, scratch.pointB);
      let tx = q.x + q.nx * lane;
      let tz = q.z + q.nz * lane;

      // Mode drapeau : rejoindre le drapeau ou son porteur le long du tracé.
      if (this.flag.active) {
        const seek = this.flagSeekTarget(car);
        if (seek) {
          const tNear = nearestOnTrack(track, seek.x, seek.z, seek.y || 0, seek.trackIdx, scratch.seek);
          seek.trackIdx = tNear.idx;
          const L = track.length;
          const fwd = ((tNear.s - near.s) % L + L) % L;
          const bwd = L - fwd;
          if (fwd <= 7 || bwd <= 7) {
            tx = seek.x + tNear.nx * lane * 0.35;
            tz = seek.z + tNear.nz * lane * 0.35;
          } else if (bwd < fwd) {
            const qb = trackPointAt(track, near.s - look, scratch.pointA);
            tx = qb.x + qb.nx * lane;
            tz = qb.z + qb.nz * lane;
          }
        }
      }

      // Petit bonus d'agressivité : viser un rival juste devant, sans quitter la piste.
      const rival = this.cars[car.target];
      if (rival && rival !== car) {
        const rdx = rival.x - car.x, rdz = rival.z - car.z;
        const rd = Math.hypot(rdx, rdz);
        const gx = tx - car.x, gz = tz - car.z;
        const gd = Math.hypot(gx, gz) || 1;
        const align = rd > 0.01 ? (rdx * gx + rdz * gz) / (rd * gd) : 0;
        if (rd < 6.5 && align > 0.55) {
          const w = 0.42 * this.difficultyDef.aggro * (1 - rd / 6.5);
          tx += rdx * w;
          tz += rdz * w;
        }
      }

      const dx = tx - car.x, dz = tz - car.z;
      const diff = M.wrapAngle(Math.atan2(dx, dz) - car.angle);
      const absDiff = Math.abs(diff);
      const wobble = Math.sin(this.time * car.wobbleFreq + car.wobblePhase) * 0.05;
      let steer = M.clamp(diff * 2.6 + wobble, -1, 1);
      let throttle = 1;
      if (absDiff > 1.9) throttle = 0.3;
      else if (absDiff > 1.0) throttle = 0.62;
      if (bend > 0.75) throttle = Math.min(throttle, 0.6);
      else if (bend > 0.38) throttle = Math.min(throttle, 0.8);

      // Détection de blocage : marche arrière brève.
      if (this.recoverAI(car, diff, absDiff, speed, dt, 1.1, 0.9, 0.6)) {
        throttle = -1;
        steer = -Math.sign(diff || 1);
      }
      let boost = this.decideAIBoost(car, dt, absDiff, absDiff < 0.2 && bend < 0.25 && car.boost > 0.55);
      // Poursuite : le lièvre roule un peu moins vite pour rester rattrapable.
      if (car === this.chaseLeader) { throttle = Math.min(throttle, CHASE_LEADER_PACE); boost = false; }

      const stalk = this.stalkLimit(car);
      if (stalk < 1) {
        throttle = Math.min(throttle, stalk);
        boost = false;
      }
      car.input.throttle = throttle;
      car.input.steer = steer;
      car.input.boost = boost;
    }

    // Progression sur le circuit, en portes franchies (avec la fraction vers la porte suivante).
    raceProgress(car) {
      const gates = this.gates;
      const count = gates.length;
      if (!count) return car.gatesPassed;
      const next = gates[car.gateNext % count];
      if (!next) return car.gatesPassed;
      let frac;
      if (this.track) {
        const spacing = this.track.length / count;
        const dist = Math.hypot(next.x - car.x, next.z - car.z);
        frac = M.clamp(1 - dist / spacing, 0, 1);
      } else {
        const race = this.race;
        const rx = race.rx || race.radius;
        const rz = race.rz || race.radius;
        const ang = Math.atan2(car.x / rx, car.z / rz);
        const delta = (((next.angle - ang) % TAU) + TAU) % TAU;
        const gap = TAU / count;
        frac = M.clamp(1 - delta / gap, 0, 1);
      }
      return car.gatesPassed + frac;
    }

    checkGates(car) {
      const gates = this.gates;
      const px = car.px, pz = car.pz;
      const mx = car.x - px, mz = car.z - pz;
      const mlen = Math.hypot(mx, mz);
      if (mlen < 0.002) return;
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
                  if (Math.hypot(g.x - px, g.z - pz) > g.reach + mlen) continue;
        if (Math.abs((car.y || 0) - (g.y || 0)) > 2.5) continue;
        if (segmentHit(px, pz, car.x, car.z, g.ax, g.az, g.bx, g.bz) < 0) continue;
        if (mx * g.tx + mz * g.tz > 0) this.passGate(car, g);
        else this.wrongWayGate(car);
      }
    }

    passGate(car, gate) {
      if (gate.index !== car.gateNext) return;
      const race = this.race;
      const count = this.gates.length;
      // Niveau facile : sur un circuit, un adversaire peut être devant mais garde au plus une porte d'avance.
      const diff = this.difficultyDef;
      if (diff.stalk && race && !car.isPlayer && car.gatesPassed - this.player.gatesPassed >= Math.ceil(diff.maxLead)) {
        car.gateNext = (gate.index + 1) % count;
        return;
      }
      car.gateNext = (gate.index + 1) % count;
      car.gatesPassed += 1;
      let pts = race.points;
      let lap = false;
      if (car.gateNext === 0) {
        car.laps += 1;
        pts += race.lapBonus;
        lap = true;
      }
      car.score += pts;
      car.boost = Math.min(1, car.boost + (lap ? 0.2 : 0.06));

      if (car.isPlayer) {
        this.showToast(lap ? '+' + pts + ' TOUR ' + car.laps + ' !' : '+' + pts + ' PORTE ' + car.gateNext + '/' + count, lap ? 'gold' : 'good');
        this.audio.gate(lap);
        this.spawnSparks(gate.x, (gate.y || 0) + 1.1, gate.z, lap ? 18 : 8, 0.5, lap ? [1, 0.85, 0.3] : [0.3, 0.95, 1], gate.tx, gate.tz);
      }
      // Course de 3 tours : le premier à boucler le dernier tour gagne.
      if (this.mode === 'race3' && this.race && car.laps >= RACE_LAPS && !this.raceWinner) {
        car.finishPos = 1;
        this.raceWinner = car;
        if (car.isPlayer) this.showToast('ARRIVÉE !', 'gold');
        this.endRound();
      }
    }

    wrongWayGate(car) {
      if (!car.isPlayer) return;
      if (this.playTime - this.lastWrongToast < 2.2) return;
      this.lastWrongToast = this.playTime;
      this.showToast('SENS INTERDIT !', 'bad');
      this.audio.wrongWay();
    }

    updateWrongWay(dt) {
      const p = this.player;
      const speed = Math.hypot(p.vx, p.vz);
      let tx, tz;
      if (this.track) {
        const near = nearestOnTrack(this.track, p.x, p.z, p.y, p.trackIdx, this._scratch.near);
        p.trackIdx = near.idx;
        tx = near.tx;
        tz = near.tz;
      } else {
        const rx = this.race.rx || this.race.radius;
        const rz = this.race.rz || this.race.radius;
        const ang = Math.atan2(p.x / rx, p.z / rz);
        tx = rx * Math.cos(ang);
        tz = -rz * Math.sin(ang);
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
      }
      const along = p.vx * tx + p.vz * tz;
      if (speed > 3.5 && along < -0.4 * speed) p.wrongT += dt;
      else p.wrongT = Math.max(0, p.wrongT - dt * 2.5);
      if (p.wrongT > 0.9 && !p.wrongWarned) {
        p.wrongWarned = true;
        this.showToast('SENS INTERDIT !', 'bad');
        this.audio.wrongWay();
      } else if (p.wrongT <= 0) {
        p.wrongWarned = false;
      }
    }

    /* ---------------- Collisions et score ---------------- */

    resolveCollisions() {
      const cars = this.cars;
      const now = this.playTime;

      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          const a = cars[i], b = cars[j];
          // Une voiture sur le pont ne percute pas une voiture dans le tunnel.
          if (Math.abs((a.y || 0) - (b.y || 0)) > 2.5) continue;
          let dx = b.x - a.x, dz = b.z - a.z;
          let d2 = dx * dx + dz * dz;
          if (d2 >= MIN_PAIR_DIST * MIN_PAIR_DIST) continue;

          let d = Math.sqrt(d2);
          if (d < 0.0001) {
            dx = 1;
            dz = 0;
            d = 1;
          }
          const nx = dx / d, nz = dz / d;

          // Masse un peu plus forte quand le turbo est actif.
          const invA = a.boosting ? 1 / 1.3 : 1;
          const invB = b.boosting ? 1 / 1.3 : 1;
          const invSum = invA + invB;

          // Séparation des voitures qui se chevauchent.
          const overlap = MIN_PAIR_DIST - Math.min(d, MIN_PAIR_DIST);
          if (overlap > 0) {
            const corr = overlap * 0.9 / invSum;
            a.x -= nx * corr * invA;
            a.z -= nz * corr * invA;
            b.x += nx * corr * invB;
            b.z += nz * corr * invB;
          }

          // Vitesses de rapprochement le long de la normale (a -> b).
          const vaN = a.vx * nx + a.vz * nz;
          const vbN = -(b.vx * nx + b.vz * nz);
          const closing = vaN + vbN;

          if (closing > 0) {
            const e = 0.92;
            const impulse = (1 + e) * closing / invSum;
            a.vx -= impulse * nx * invA;
            a.vz -= impulse * nz * invA;
            b.vx += impulse * nx * invB;
            b.vz += impulse * nz * invB;

            if (closing > SCORE_MIN_CLOSING) {
              this.handleImpact(a, b, nx, nz, closing, vaN, vbN, now);
            }
          }
        }
      }

      for (let i = 0; i < cars.length; i++) {
        this.resolveObstacles(cars[i], now);
        if (this.track) this.clampTrack(cars[i], now);
        this.clampWall(cars[i], now);
      }
    }

    handleImpact(a, b, nx, nz, closing, vaN, vbN, now) {
      const key = a.id < b.id ? a.id + '-' + b.id : b.id + '-' + a.id;
      const last = this.lastImpact[key] === undefined ? -99 : this.lastImpact[key];
      if (now - last < IMPACT_COOLDOWN) return;
      this.lastImpact[key] = now;

      // L'attaquant est celui qui fonce le plus fort sur l'autre.
      let attacker, victim;
      if (vaN > vbN + 0.6) {
        attacker = a; victim = b;
      } else if (vbN > vaN + 0.6) {
        attacker = b; victim = a;
      } else if (a.boosting !== b.boosting) {
        attacker = a.boosting ? a : b;
        victim = attacker === a ? b : a;
      } else {
        attacker = Math.random() < 0.5 ? a : b;
        victim = attacker === a ? b : a;
      }

      const pts = Math.round((35 + closing * 9) * (attacker.boosting ? 1.4 : 1));
      attacker.score += pts;
      attacker.hits += 1;
      if (pts > attacker.bestHit) attacker.bestHit = pts;

      // Sur un circuit, mémorise l'auteur de la charge pour créditer son auteur si la victime percute le bord.
      if (this.race) {
        victim.lastBumper = attacker;
        victim.lastBumperTime = now;
      }

      // Le turbo se recharge en frappant.
      attacker.boost = Math.min(1, attacker.boost + 0.1 + closing * 0.004);
      victim.boost = Math.min(1, victim.boost + 0.05 + closing * 0.002);

      // Les IA marquent une courte pause après une charge pour ne pas s'acharner.
      if (!attacker.isPlayer && attacker.aiRest <= 0.15) {
        attacker.aiRest = (1.3 + Math.random() * 0.9) * (2 - this.aiLevel);
        this.pickWander(attacker);
        attacker.target = -1;
        attacker.aiThink = 0;
      }

      victim.stun = Math.max(victim.stun, Math.min(0.38, 0.12 + closing * 0.014));

      const spin = Math.min(2.4, closing * 0.12) * (0.65 + Math.random() * 0.6);
      const sign = Math.random() < 0.5 ? -1 : 1;
      const victimKick = sign * spin;
      const attackerKick = -sign * spin * 0.45;
      if (attacker === a) {
        a.angularVel += attackerKick;
        b.angularVel += victimKick;
      } else {
        b.angularVel += attackerKick;
        a.angularVel += victimKick;
      }

      const power = Math.min(1.4, closing / 13);
      const count = Math.min(34, Math.round(6 + closing * 1.4));
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;

      // Mode drapeau : une charge sur le porteur fait passer le drapeau à l'attaquant.
      if (this.flag.active && this.flag.holder === victim) {
        this.flag.holder = attacker;
        this.flag.holdTime = 0;
        this.spawnSparks(mx, 0.82, mz, 16, 0.7, attacker.color);
        if (attacker.isPlayer) {
          this.showToast('DRAPEAU VOLÉ ! GARDEZ-LE ' + FLAG_HOLD_TIME + ' S', 'gold');
        } else {
          this.showToast(attacker.name + ' PREND LE DRAPEAU', 'bad');
        }
      }

      this.spawnSparks(mx, 0.82, mz, count, power, attacker.color);

      const distP = Math.hypot(mx - this.player.x, mz - this.player.z);
      const near = Math.max(0, 1 - distP / 32);
      if (near > 0.05) this.audio.crash(near * Math.min(1, 0.35 + power * 0.7));

      if (a.isPlayer || b.isPlayer) {
        this.addShake(Math.min(0.9, 0.18 + power * 0.6));
        if (victim.isPlayer) this.flashHurt();
      }

      if (attacker.isPlayer) {
        this.showToast('+' + pts + (attacker.boosting ? ' CHARGE TURBO !' : ' CHARGE !'), attacker.boosting ? 'gold' : 'good');
        this.audio.hitConfirm();
      } else if (victim.isPlayer) {
        this.showToast('AÏE ! ' + attacker.name, 'bad');
      }
    }

    clampWall(car, now) {
      const limit = this.bound;
      const r = Math.hypot(car.x, car.z);
      if (r <= limit) return;
      const nx = car.x / r, nz = car.z / r;
      car.x = nx * limit;
      car.z = nz * limit;

      const vn = car.vx * nx + car.vz * nz;
      if (vn <= 0) return;

      car.vx -= (1 + 0.78) * vn * nx;
      car.vz -= (1 + 0.78) * vn * nz;
      car.angularVel += (Math.random() - 0.5) * Math.min(1.8, vn * 0.25);

      if (vn > 4 && now - car.lastWallHit > 0.25) {
        car.lastWallHit = now;
        if (this.race) this.awardWallBump(car, now, vn);
        const power = Math.min(1, vn / 16);
        this.spawnSparks(nx * (limit - 0.15), 0.82, nz * (limit - 0.15), Math.min(18, Math.round(3 + vn * 1.1)), power, [0.3, 0.8, 1.0], nx, nz);
        if (car.isPlayer) {
          this.addShake(Math.min(0.5, 0.07 + vn * 0.025));
          this.audio.crash(Math.min(0.6, 0.12 + vn * 0.03));
        } else {
          const distP = Math.hypot(car.x - this.player.x, car.z - this.player.z);
          if (distP < 18) this.audio.crash((1 - distP / 18) * Math.min(0.4, 0.1 + vn * 0.015));
        }
      }
    }

    // Circuit : points à l'attaquant quand sa victime récente est envoyée contre le bord.
    awardWallBump(car, now, vn) {
      const attacker = car.lastBumper;
      if (!attacker || attacker === car) return;
      if (now - car.lastBumperTime > 2.5) {
        car.lastBumper = null;
        return;
      }
      car.lastBumper = null;
      const pts = Math.round((45 + vn * 8) * (attacker.boosting ? 1.3 : 1));
      attacker.score += pts;
      attacker.hits += 1;
      if (pts > attacker.bestHit) attacker.bestHit = pts;
      attacker.boost = Math.min(1, attacker.boost + 0.08);
      if (attacker.isPlayer) {
        this.showToast('+' + pts + ' CONTRE LE BORD !', 'gold');
        this.audio.hitConfirm();
      } else if (car.isPlayer) {
        this.showToast('AÏE ! ' + attacker.name, 'bad');
      }
    }

    // Tracé de karting : les bordures de piste (à halfSpan du centre) retiennent les voitures.
    clampTrack(car, now) {
      const track = this.track;
      const near = nearestOnTrack(track, car.x, car.z, car.y, car.trackIdx, this._scratch.near);
      car.trackIdx = near.idx;
      car.y = near.y;
      car.pitch = -Math.atan(near.slope || 0);
      const limit = track.halfSpan - 0.95;
      if (near.dist <= limit) return;
      const side = ((car.x - near.x) * near.nx + (car.z - near.z) * near.nz) < 0 ? -1 : 1;
      const nx = near.nx * side, nz = near.nz * side;
      const over = near.dist - limit;
      car.x -= nx * over;
      car.z -= nz * over;

      const vn = car.vx * nx + car.vz * nz;
      if (vn <= 0) return;
      car.vx -= (1 + 0.62) * vn * nx;
      car.vz -= (1 + 0.62) * vn * nz;
      car.angularVel += (Math.random() - 0.5) * Math.min(1.4, vn * 0.2);

      if (vn > 4 && now - car.lastWallHit > 0.25) {
        car.lastWallHit = now;
        this.awardWallBump(car, now, vn);
        const power = Math.min(1, vn / 16);
        const spx = near.x + nx * limit, spz = near.z + nz * limit;
        this.spawnSparks(spx, near.y + 0.82, spz, Math.min(18, Math.round(3 + vn * 1.1)), power, [1.0, 0.5, 0.75], nx, nz);
        if (car.isPlayer) {
          this.addShake(Math.min(0.5, 0.07 + vn * 0.025));
          this.audio.crash(Math.min(0.6, 0.12 + vn * 0.03));
        } else {
          const distP = Math.hypot(car.x - this.player.x, car.z - this.player.z);
          if (distP < 18) this.audio.crash((1 - distP / 18) * Math.min(0.4, 0.1 + vn * 0.015));
        }
      }
    }

    /* ---------------- Obstacles ---------------- */

    resolveObstacles(car, now) {
      const obstacles = this.obstacles;
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        // Sur une piste en hauteur, les obstacles du sol ne gênent pas les voitures.
        const obTop = (ob.h || (ob.shape === 'box' ? 1.4 : 0.55)) + 1.4;
        if ((car.y || 0) > obTop) continue;
        let nx, nz, pen;

        if (ob.shape === 'box') {
          const cx = M.clamp(car.x, ob.x - ob.hw, ob.x + ob.hw);
          const cz = M.clamp(car.z, ob.z - ob.hd, ob.z + ob.hd);
          const dx = car.x - cx, dz = car.z - cz;
          const d = Math.hypot(dx, dz);
          if (d >= CAR_RADIUS) continue;
          if (d > 0.0001) {
            nx = dx / d;
            nz = dz / d;
            pen = CAR_RADIUS - d;
          } else {
            // Centre de la voiture dans le bloc : sortir par la face la plus proche.
            const left = car.x - (ob.x - ob.hw), right = (ob.x + ob.hw) - car.x;
            const back = car.z - (ob.z - ob.hd), front = (ob.z + ob.hd) - car.z;
            const minSide = Math.min(left, right, back, front);
            if (minSide === left) { nx = -1; nz = 0; pen = left + CAR_RADIUS; }
            else if (minSide === right) { nx = 1; nz = 0; pen = right + CAR_RADIUS; }
            else if (minSide === back) { nx = 0; nz = -1; pen = back + CAR_RADIUS; }
            else { nx = 0; nz = 1; pen = front + CAR_RADIUS; }
          }
        } else {
          const dx = car.x - ob.x, dz = car.z - ob.z;
          const d = Math.hypot(dx, dz);
          const minDist = ob.r + CAR_RADIUS;
          if (d >= minDist) continue;
          if (d > 0.0001) {
            nx = dx / d;
            nz = dz / d;
          } else {
            const r = Math.hypot(car.x, car.z);
            if (r > 0.01) { nx = car.x / r; nz = car.z / r; }
            else { nx = 1; nz = 0; }
          }
          pen = minDist - d;
        }

        car.x += nx * pen;
        car.z += nz * pen;

        const vn = car.vx * nx + car.vz * nz;
        if (vn >= 0) continue;

        car.vx -= (1 + 0.78) * vn * nx;
        car.vz -= (1 + 0.78) * vn * nz;
        const impact = -vn;
        car.angularVel += (Math.random() - 0.5) * Math.min(1.8, impact * 0.25);

        if (impact > 4 && now - car.lastWallHit > 0.25) {
          car.lastWallHit = now;
          const power = Math.min(1, impact / 16);
          this.spawnSparks(car.x - nx * CAR_RADIUS * 0.9, 0.82, car.z - nz * CAR_RADIUS * 0.9,
            Math.min(18, Math.round(3 + impact * 1.1)), power, ob.color || [0.3, 0.8, 1.0], nx, nz);
          if (car.isPlayer) {
            this.addShake(Math.min(0.5, 0.07 + impact * 0.025));
            this.audio.crash(Math.min(0.6, 0.12 + impact * 0.03));
          } else {
            const distP = Math.hypot(car.x - this.player.x, car.z - this.player.z);
            if (distP < 18) this.audio.crash((1 - distP / 18) * Math.min(0.4, 0.1 + impact * 0.015));
          }
        }
      }
    }

    isFreeSpot(x, z, margin) {
      if (Math.hypot(x, z) > this.bound - margin) return false;
      const obstacles = this.obstacles;
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        if (ob.shape === 'box') {
          const dx = Math.max(Math.abs(x - ob.x) - ob.hw, 0);
          const dz = Math.max(Math.abs(z - ob.z) - ob.hd, 0);
          if (Math.hypot(dx, dz) < margin) return false;
        } else if (Math.hypot(x - ob.x, z - ob.z) < ob.r + margin) {
          return false;
        }
      }
      return true;
    }

    pickWander(car) {
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * TAU;
        const rmin = 5;
        const rmax = Math.max(rmin + 1, this.bound * 0.72);
        const r = rmin + Math.random() * (rmax - rmin);
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (this.isFreeSpot(x, z, 3.0)) {
          car.aiWanderX = x;
          car.aiWanderZ = z;
          return;
        }
      }
      // Repli : le point de départ de la voiture est toujours libre.
      const sa = -Math.PI / 2 + car.id * TAU / this.cars.length;
      car.aiWanderX = Math.sin(sa) * this.startRadius;
      car.aiWanderZ = Math.cos(sa) * this.startRadius;
    }

    /* ---------------- Particules ---------------- */

    addParticle(x, y, z, vx, vy, vz, life, size, r, g, b, alpha, gravity, drag) {
      const p = this.particlePool.length ? this.particlePool.pop() : {};
      p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = life; p.maxLife = life;
      p.size = size;
      p.r = r; p.g = g; p.b = b; p.alpha = alpha;
      p.gravity = gravity; p.drag = drag;
      this.particles.push(p);
    }

    trimParticles() {
      const excess = this.particles.length - MAX_PARTICLES;
      if (excess > 0) {
        for (let i = 0; i < excess; i++) this.particlePool.push(this.particles[i]);
        this.particles.splice(0, excess);
      }
    }

    spawnSparks(x, y, z, count, power, color, biasX, biasZ) {
      const bx = biasX || 0, bz = biasZ || 0;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * TAU;
        const speed = (2.2 + Math.random() * 7.5) * (0.55 + power * 0.65);
        let r, g, b;
        if (color && Math.random() < 0.45) {
          r = color[0] + (1 - color[0]) * 0.55;
          g = color[1] + (1 - color[1]) * 0.55;
          b = color[2] + (1 - color[2]) * 0.55;
        } else {
          const col = SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0];
          r = col[0]; g = col[1]; b = col[2];
        }
        this.addParticle(
          x, y, z,
          Math.cos(ang) * speed + bx * 4,
          1.8 + Math.random() * 6 * (0.55 + power * 0.6),
          Math.sin(ang) * speed + bz * 4,
          0.3 + Math.random() * 0.55,
          0.10 + Math.random() * 0.24,
          r, g, b, 0.95, 19, 1.15
        );
      }
      this.trimParticles();
    }

    emitBoostParticles(dt) {
      const step = 0.028;
      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        if (!car.boosting) {
          car.flameAcc = 0;
          continue;
        }
        car.flameAcc += dt;
        while (car.flameAcc >= step) {
          car.flameAcc -= step;
          const fx = Math.sin(car.angle), fz = Math.cos(car.angle);
          const rx = -fz, rz = fx;
          const side = (Math.random() - 0.5) * 0.5;
          const back = 1.25 + Math.random() * 0.25;
          const px = car.x - fx * back + rx * side;
          const pz = car.z - fz * back + rz * side;
          const sp = 2 + Math.random() * 3;
          let cr, cg, cb;
          if (Math.random() < 0.35) {
            cr = 1; cg = 0.58; cb = 0.2;
          } else {
            cr = car.color[0] + (1 - car.color[0]) * 0.45;
            cg = car.color[1] + (0.95 - car.color[1]) * 0.45;
            cb = car.color[2] + (0.85 - car.color[2]) * 0.45;
          }
          this.addParticle(
            px, (car.y || 0) + 0.4 + Math.random() * 0.18, pz,
            car.vx * 0.25 - fx * sp + rx * ((Math.random() - 0.5) * 1.4),
            0.5 + Math.random() * 1.4,
            car.vz * 0.25 - fz * sp + rz * ((Math.random() - 0.5) * 1.4),
            0.26 + Math.random() * 0.22,
            0.30 + Math.random() * 0.28,
            cr * 1.3, cg * 1.3, cb * 1.3, 0.8, -1.2, 2.2
          );
        }
      }
      this.trimParticles();
    }

    spawnConfetti(count) {
      const palette = [
        [1.0, 0.3, 0.6],
        [0.25, 0.9, 1.0],
        [1.0, 0.8, 0.25],
        [0.5, 0.95, 0.5],
        [0.68, 0.45, 1.0]
      ];
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU;
        const r = Math.sqrt(Math.random()) * Math.min(17, this.bound * 0.6);
        const col = palette[(Math.random() * palette.length) | 0];
        this.addParticle(
          Math.sin(a) * r, 8 + Math.random() * 7, Math.cos(a) * r,
          (Math.random() - 0.5) * 3.5, -1 - Math.random() * 2, (Math.random() - 0.5) * 3.5,
          3.4 + Math.random() * 2.2,
          0.2 + Math.random() * 0.24,
          col[0], col[1], col[2], 0.95, 5.5, 0.55
        );
      }
      this.trimParticles();
    }

    updateParticles(dt) {
      const ps = this.particles;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particlePool.push(p);
          ps[i] = ps[ps.length - 1];
          ps.pop();
          continue;
        }
        p.vy -= p.gravity * dt;
        const drag = Math.exp(-p.drag * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.vz *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.06) {
          p.y = 0.06;
          if (p.vy < 0) p.vy = -p.vy * 0.32;
          p.vx *= 0.72;
          p.vz *= 0.72;
        }
      }
    }

    /* ---------------- Caméra ---------------- */

    updateCameraRoll(dt) {
      let target = 0;
      const g = this.gyro;
      if (this.horizontalView && g && g.listening && g.neutral !== null && g.neutralRoll !== null) {
        // Compensation limitée pour éviter une vue à l'envers.
        target = M.clamp(M.wrapAngle(g.roll - g.neutralRoll), -0.6, 0.6);
      }
      this.cameraRoll += (target - this.cameraRoll) * (1 - Math.exp(-9 * dt));
      if (Math.abs(this.cameraRoll) < 0.0005) this.cameraRoll = 0;
      this.camera.roll = this.cameraRoll;
    }

    updateCamera(dt) {
      if (this.state === 'menu') {
        const k = this.bound / WALL_LIMIT;
        const a = this.time * 0.115 + 0.6;
        this.camera.eye[0] = Math.sin(a) * 29.6 * k;
        this.camera.eye[1] = 15.4 * k;
        this.camera.eye[2] = Math.cos(a) * 29.6 * k;
        this.camera.target[0] = 0;
        this.camera.target[1] = 1.0;
        this.camera.target[2] = 0;
        this.camera.fov = 52;
        return;
      }

      if (this.state === 'ended') {
        const k = this.bound / WALL_LIMIT;
        const a = this.time * 0.17 + 1.1;
        this.camera.eye[0] = Math.sin(a) * 28.4 * k;
        this.camera.eye[1] = 12.6 * k;
        this.camera.eye[2] = Math.cos(a) * 28.4 * k;
        this.camera.target[0] = 0;
        this.camera.target[1] = 1.2;
        this.camera.target[2] = 0;
        this.camera.fov = 54;
        return;
      }

      const p = this.player;
      const fx = Math.sin(p.angle), fz = Math.cos(p.angle);
      const py = p.y || 0;

      // Écrans étroits (téléphone en portrait) : reculer et élargir le champ.
      const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
      const narrow = M.clamp((1.25 - aspect) / 0.8, 0, 1);
      const mode = this.cameraMode;
      const desired = this._camDesired, target = this._camTarget;
      let fovTarget;
      let posRate = 6.5, targetRate = 9;

      if (mode === 'onboard') {
        // Vue capot : œil placé sur l'avant, légèrement au-dessus de la voiture.
        desired[0] = p.x + fx * 0.85;
        desired[1] = py + 1.55 + (this.state === 'countdown' ? 0.1 : 0);
        desired[2] = p.z + fz * 0.85;
        target[0] = p.x + fx * 14; target[1] = py + 1.25 + narrow * 0.1; target[2] = p.z + fz * 14;
        fovTarget = 68 + narrow * 8 + (p.boosting ? 6 : 0);
        posRate = 26;
        targetRate = 22;
      } else if (mode === 'far') {
        const chaseDist = 15.5 + narrow * 5.0;
        const chaseHeight = 9.6 + narrow * 2.2;
        let ex = p.x - fx * chaseDist;
        let ez = p.z - fz * chaseDist;
        const er = Math.hypot(ex, ez);
        const maxR = this.bound + 7.5;
        if (er > maxR) {
          ex *= maxR / er;
          ez *= maxR / er;
        }
        const ey = chaseHeight + py + (this.state === 'countdown' ? 0.4 : 0);
        desired[0] = ex; desired[1] = ey; desired[2] = ez;
        target[0] = p.x + fx * 2.6; target[1] = py + 1.2 + narrow * 0.15; target[2] = p.z + fz * 2.6;
        fovTarget = 52 + narrow * 9 + (p.boosting ? 3.5 : 0);
        posRate = 4.6;
        targetRate = 7;
      } else if (mode === 'top') {
        // Vue plongée : la caméra monte très haut et recule un peu pour voir loin devant.
        const back = 6.5 + narrow * 2.0;
        const high = 34 + narrow * 6.0;
        let ex = p.x - fx * back;
        let ez = p.z - fz * back;
        const er = Math.hypot(ex, ez);
        const maxR = this.bound + 7.0;
        if (er > maxR) {
          ex *= maxR / er;
          ez *= maxR / er;
        }
        desired[0] = ex; desired[1] = py + high + (this.state === 'countdown' ? 0.4 : 0); desired[2] = ez;
        target[0] = p.x + fx * 6.5; target[1] = py + 0.6; target[2] = p.z + fz * 6.5;
        fovTarget = 54 + narrow * 9 + (p.boosting ? 3 : 0);
        posRate = 5.2;
        targetRate = 8;
      } else {
        const chaseDist = 7.6 + narrow * 3.0;
        const chaseHeight = 4.75 + narrow * 1.25;
        let ex = p.x - fx * chaseDist;
        let ez = p.z - fz * chaseDist;
        const er = Math.hypot(ex, ez);
        const maxR = this.bound + 5.7;
        if (er > maxR) {
          ex *= maxR / er;
          ez *= maxR / er;
        }
        const ey = chaseHeight + py + (this.state === 'countdown' ? 0.35 : 0);
        desired[0] = ex; desired[1] = ey; desired[2] = ez;
        target[0] = p.x + fx * 3.1; target[1] = py + 1.35 + narrow * 0.15; target[2] = p.z + fz * 3.1;
        fovTarget = 58 + narrow * 9 + (p.boosting ? 5.5 : 0);
      }

      if (this.snapCamera) {
        this.camPos[0] = desired[0];
        this.camPos[1] = desired[1];
        this.camPos[2] = desired[2];
        this.camTarget[0] = target[0];
        this.camTarget[1] = target[1];
        this.camTarget[2] = target[2];
        this.camFov = fovTarget;
        this.snapCamera = false;
      } else {
        const k = 1 - Math.exp(-posRate * dt);
        const kt = 1 - Math.exp(-targetRate * dt);
        this.camPos[0] += (desired[0] - this.camPos[0]) * k;
        this.camPos[1] += (desired[1] - this.camPos[1]) * k;
        this.camPos[2] += (desired[2] - this.camPos[2]) * k;
        this.camTarget[0] += (target[0] - this.camTarget[0]) * kt;
        this.camTarget[1] += (target[1] - this.camTarget[1]) * kt;
        this.camTarget[2] += (target[2] - this.camTarget[2]) * kt;
        this.camFov += (fovTarget - this.camFov) * (1 - Math.exp(-5 * dt));
      }

      let sx = 0, sy = 0;
      if (this.shake > 0.002) {
        sx = (Math.random() * 2 - 1) * this.shake * 0.55;
        sy = (Math.random() * 2 - 1) * this.shake * 0.4;
      }

      this.camera.eye[0] = this.camPos[0] + sx;
      this.camera.eye[1] = this.camPos[1] + sy;
      this.camera.eye[2] = this.camPos[2] + sx * 0.35;
      this.camera.target[0] = this.camTarget[0] + sx * 0.35;
      this.camera.target[1] = this.camTarget[1] + sy * 0.35;
      this.camera.target[2] = this.camTarget[2];
      this.camera.fov = this.camFov + this.shake * 2.0;
    }

    /* ---------------- HUD ---------------- */

    updateHud() {
      if (!this.hudVisible) return;
      const p = this.player;

      if (p.score !== this.lastScoreShown) {
        const prev = this.lastScoreShown;
        this.dom.scoreValue.textContent = formatScore(p.score);
        if (prev >= 0 && p.score > prev) {
          this.dom.scorePanel.classList.remove('bump');
          void this.dom.scorePanel.offsetWidth;
          this.dom.scorePanel.classList.add('bump');
        }
        this.lastScoreShown = p.score;
      }

      const remain = Math.max(0, Math.ceil(this.matchTime));
      const timerText = Math.floor(remain / 60) + ':' + String(remain % 60).padStart(2, '0');
      if (timerText !== this.lastTimerShown) {
        this.dom.timerValue.textContent = timerText;
        this.lastTimerShown = timerText;
      }
      const flags = this.hudFlags;
      const urgent = this.state === 'playing' && remain <= 10;
      if (urgent !== flags.urgent) {
        this.dom.timerPanel.classList.toggle('urgent', urgent);
        flags.urgent = urgent;
      }

      const pct = Math.round(p.boost * 100);
      if (pct !== this.lastBoostShown) {
        this.dom.boostFill.style.width = pct + '%';
        const track = this.dom.boostFill.parentNode;
        if (track && track.setAttribute) track.setAttribute('aria-valuenow', String(pct));
        this.lastBoostShown = pct;
      }
      const boosting = !!p.boosting;
      if (boosting !== flags.boostActive) {
        this.dom.boostPanel.classList.toggle('active', boosting);
        flags.boostActive = boosting;
      }
      const boostEmpty = !!(p.boostLocked || p.boost < 0.05);
      if (boostEmpty !== flags.boostEmpty) {
        this.dom.boostPanel.classList.toggle('empty', boostEmpty);
        flags.boostEmpty = boostEmpty;
      }

      const speedText = String(Math.round(Math.hypot(p.vx, p.vz) * 3.6));
      if (speedText !== this.lastSpeedShown) {
        this.dom.speedValue.textContent = speedText;
        this.lastSpeedShown = speedText;
      }
      const fpsText = String(Math.max(0, Math.round(1 / this.frameEma)));
      if (fpsText !== this.lastFpsShown) {
        this.dom.fpsValue.textContent = fpsText;
        this.lastFpsShown = fpsText;
      }

      if (this.race && this.dom.raceHud) {
        const wrong = p.wrongT > 0.9;
        let lapText = 'Tour ' + (p.laps + 1);
        let gateText = wrong ? 'Sens interdit !' : 'Porte ' + (p.gateNext + 1) + '/' + this.gates.length;
        if (this.mode === 'race3') {
          lapText = 'Tour ' + Math.min(p.laps + 1, RACE_LAPS) + '/' + RACE_LAPS;
        } else if (this.mode === 'chase' && this.chaseLeader) {
          const gap = Math.max(0, Math.round(Math.hypot(p.x - this.chaseLeader.x, p.z - this.chaseLeader.z)));
          gateText = wrong ? 'Sens interdit !' : 'Écart ' + gap + ' m';
        }
        if (lapText !== this.lastRaceLap) {
          this.dom.raceLap.textContent = lapText;
          this.lastRaceLap = lapText;
        }
        if (gateText !== this.lastRaceGate) {
          this.dom.raceGate.textContent = gateText;
          this.lastRaceGate = gateText;
        }
        if (wrong !== flags.wrong) {
          this.dom.raceHud.classList.toggle('wrong', wrong);
          flags.wrong = wrong;
        }
      }

      if (this.flag && this.flag.active && this.dom.flagHud) {
        const holder = this.flag.holder;
        const ownerText = holder ? (holder.isPlayer ? 'Vous' : holder.name) : 'Libre';
        if (ownerText !== this.lastFlagOwner) {
          this.lastFlagOwner = ownerText;
          this.dom.flagOwner.textContent = ownerText;
          this.dom.flagHud.classList.toggle('wrong', !!holder && !holder.isPlayer);
        }
        const left = Math.max(0, Math.ceil(FLAG_HOLD_TIME - this.flag.holdTime));
        const flagText = holder ? 'Garde ' + left + ' s' : FLAG_HOLD_TIME + ' s pour gagner';
        if (flagText !== this.lastFlagTimer) {
          this.lastFlagTimer = flagText;
          this.dom.flagTimer.textContent = flagText;
        }
      }

      if (this.time - this.lastLbUpdate > 0.12) {
        this.lastLbUpdate = this.time;
        this.updateLeaderboard(false);
      }
    }
  }

  global.Game = Game;

  function boot() {
    try {
      global.carambole = new Game();
    } catch (err) {
      if (global.console && console.error) console.error(err);
      const menu = $('menu');
      const error = $('webgl-error');
      const mute = $('mute-btn');
      if (menu) menu.classList.add('hidden');
      if (error) {
        error.classList.remove('hidden');
        const text = error.querySelector('.card-text');
        if (text && err) text.textContent = err.message || String(err);
      }
      if (mute) mute.style.display = 'none';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
