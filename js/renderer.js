/* Moteur de rendu WebGL 1 natif : shaders, géométrie et scène foraine. Aucune bibliothèque externe. */
(function (global) {
  'use strict';

  const M = global.M;
  const TAU = Math.PI * 2;

  const VERT_LIT = [
    'attribute vec3 aPosition;',
    'attribute vec3 aNormal;',
    'uniform mat4 uMVP;',
    'uniform mat4 uModel;',
    'uniform mat3 uNormalMat;',
    'varying vec3 vNormal;',
    'varying vec3 vWorldPos;',
    'void main() {',
    '  vec4 world = uModel * vec4(aPosition, 1.0);',
    '  vWorldPos = world.xyz;',
    '  vNormal = normalize(uNormalMat * aNormal);',
    '  gl_Position = uMVP * vec4(aPosition, 1.0);',
    '}'
  ].join('\n');

  const FRAG_LIT = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec3 vNormal;',
    'varying vec3 vWorldPos;',
    'uniform vec3 uCamPos;',
    'uniform vec3 uTint;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'uniform float uEmissive;',
    'uniform float uSpecular;',
    'uniform float uAlpha;',
    'uniform float uFloorMode;',
    'uniform float uFloorR;',
    'uniform float uTrackRx;',
    'uniform float uTrackRz;',
    'uniform float uTrackDash;',
    'void main() {',
    '  vec3 base = uTint;',
    '  if (uFloorMode > 0.5) {',
    '    vec2 p = vWorldPos.xz;',
    '    vec2 cell = floor(p * 0.44);',
    '    float checker = mod(cell.x + cell.y + 40.0, 2.0);',
    '    float r = length(p);',
    '    float R = max(uFloorR, 1.0);',
    '    if (uFloorMode < 1.5) {',
    '      base = mix(vec3(0.05, 0.06, 0.12), vec3(0.105, 0.11, 0.195), checker);',
    '      float lane = 0.0;',
    '      lane += 1.0 - smoothstep(0.055, 0.19, abs(r - 0.3125 * R));',
    '      lane += 1.0 - smoothstep(0.055, 0.19, abs(r - 0.625 * R));',
    '      base += vec3(0.04, 0.13, 0.17) * lane * 0.6;',
    '      float ring = 1.0 - smoothstep(0.05, 0.22, abs(r - 0.1375 * R));',
    '      base += vec3(0.20, 0.085, 0.02) * ring * 0.75;',
    '      base += vec3(0.05, 0.03, 0.09) * smoothstep(0.79 * R, 0.98 * R, r) * 0.8;',
    '    } else if (uFloorMode < 2.5) {',
    '      base = mix(vec3(0.035, 0.04, 0.085), vec3(0.075, 0.08, 0.15), checker);',
    '      base += vec3(0.05, 0.03, 0.09) * smoothstep(0.79 * R, 0.98 * R, r) * 0.85;',
    '    } else if (uFloorMode < 3.5) {',
    '      base = mix(vec3(0.03, 0.04, 0.08), vec3(0.065, 0.075, 0.14), checker);',
    '      float avgR = 0.5 * (uTrackRx + uTrackRz);',
    '      vec2 tp = vec2(p.x / max(uTrackRx, 1.0), p.y / max(uTrackRz, 1.0));',
    '      float q = length(tp);',
    '      float band = 1.0 - smoothstep(0.0, 0.85, abs(q - 1.0) * avgR);',
    '      float dash = step(0.5, fract(atan(tp.x, tp.y + 0.0001) * uTrackDash));',
    '      base += vec3(0.025, 0.10, 0.10) * band * (0.35 + 0.65 * dash);',
    '      base += vec3(0.05, 0.03, 0.09) * smoothstep(0.79 * R, 0.98 * R, r) * 0.85;',
    '    } else {',
    '      base = mix(vec3(0.03, 0.04, 0.08), vec3(0.065, 0.075, 0.14), checker);',
    '      base += vec3(0.05, 0.03, 0.09) * smoothstep(0.79 * R, 0.98 * R, r) * 0.85;',
    '    }',
    '  }',
    '  vec3 N = normalize(vNormal);',
    '  vec3 L = normalize(vec3(0.42, 0.82, 0.38));',
    '  float ndl = max(dot(N, L), 0.0);',
    '  float hemi = N.y * 0.5 + 0.5;',
    '  vec3 ambient = mix(vec3(0.15, 0.16, 0.27), vec3(0.35, 0.35, 0.48), hemi);',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 H = normalize(L + V);',
    '  float spec = pow(max(dot(N, H), 0.0), 42.0) * uSpecular;',
    '  vec3 lit = base * (ambient + vec3(1.0, 0.90, 0.80) * ndl * 0.95) + vec3(1.0, 0.93, 0.82) * spec;',
    '  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);',
    '  lit += base * vec3(0.25, 0.35, 0.65) * rim * 0.45;',
    '  vec3 color = mix(lit, base, clamp(uEmissive, 0.0, 1.0));',
    '  float dist = length(uCamPos - vWorldPos);',
    '  float fog = 1.0 - exp(-uFogDensity * dist * dist);',
    '  color = mix(color, uFogColor, clamp(fog, 0.0, 0.55) * (1.0 - step(0.5, uFloorMode) * 0.55));',
    '  gl_FragColor = vec4(color, uAlpha);',
    '}'
  ].join('\n');

  const VERT_SKY = [
    'attribute vec2 aPos;',
    'varying vec2 vUV;',
    'void main() {',
    '  vUV = aPos * 0.5 + 0.5;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  const FRAG_SKY = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec2 vUV;',
    'uniform float uTime;',
    'uniform float uAspect;',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
    '}',
    'void main() {',
    '  float h = clamp(vUV.y, 0.0, 1.0);',
    '  vec3 top = vec3(0.018, 0.024, 0.075);',
    '  vec3 mid = vec3(0.07, 0.045, 0.16);',
    '  vec3 horizon = vec3(0.22, 0.075, 0.25);',
    '  vec3 col = mix(mid, top, smoothstep(0.25, 1.0, h));',
    '  col = mix(horizon, col, smoothstep(0.0, 0.36, h));',
    '  float glow = exp(-pow((h - 0.08) * 6.0, 2.0));',
    '  col += vec3(0.22, 0.06, 0.20) * glow * 0.45;',
    '  vec2 uv = vec2(vUV.x * uAspect, vUV.y);',
    '  vec2 grid = uv * vec2(130.0, 85.0);',
    '  vec2 id = floor(grid);',
    '  vec2 f = fract(grid) - 0.5;',
    '  float rnd = hash(id);',
    '  if (vUV.y > 0.26 && rnd > 0.976) {',
    '    vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.62;',
    '    float d = length(f - off);',
    '    float tw = 0.65 + 0.35 * sin(uTime * (1.0 + rnd * 4.0) + rnd * 40.0);',
    '    float star = smoothstep(0.085, 0.0, d) * tw;',
    '    col += vec3(0.75, 0.85, 1.0) * star;',
    '  }',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  const VERT_FX = [
    'attribute vec3 aPosition;',
    'attribute vec4 aColor;',
    'attribute float aSize;',
    'uniform mat4 uViewProj;',
    'uniform float uPointScale;',
    'varying vec4 vColor;',
    'void main() {',
    '  vec4 clip = uViewProj * vec4(aPosition, 1.0);',
    '  gl_Position = clip;',
    '  gl_PointSize = clamp(aSize * uPointScale / max(clip.w, 0.25), 1.0, 96.0);',
    '  vColor = aColor;',
    '}'
  ].join('\n');

  const VERT_WIRE = [
    'attribute vec3 aPosition;',
    'uniform mat4 uMVP;',
    'void main() {',
    '  gl_Position = uMVP * vec4(aPosition, 1.0);',
    '}'
  ].join('\n');

  const FRAG_WIRE = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec3 uTint;',
    'void main() {',
    '  gl_FragColor = vec4(uTint, 1.0);',
    '}'
  ].join('\n');

  const FRAG_FX = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec4 vColor;',
    'void main() {',
    '  vec2 d = gl_PointCoord - 0.5;',
    '  float r = length(d) * 2.0;',
    '  if (r > 1.0) discard;',
    '  float a = pow(1.0 - r, 1.7);',
    '  gl_FragColor = vec4(vColor.rgb, vColor.a * a);',
    '}'
  ].join('\n');

  const ACCENTS = [
    [1.0, 0.24, 0.58],
    [0.16, 0.82, 1.0],
    [1.0, 0.75, 0.25],
    [0.62, 0.42, 1.0]
  ];
  const LAMP_COLORS = [
    [0.15, 0.88, 1.0],
    [1.0, 0.25, 0.58],
    [1.0, 0.76, 0.26],
    [0.62, 0.42, 1.0]
  ];

  /* ---------------- Construction de maillages ---------------- */

  function MeshBuilder() {
    this.data = [];
  }

  MeshBuilder.prototype.vert = function (px, py, pz, nx, ny, nz) {
    this.data.push(px, py, pz, nx, ny, nz);
  };

  MeshBuilder.prototype.tri = function (a, b, c) {
    this.data.push(
      a[0], a[1], a[2], a[3], a[4], a[5],
      b[0], b[1], b[2], b[3], b[4], b[5],
      c[0], c[1], c[2], c[3], c[4], c[5]
    );
  };

  MeshBuilder.prototype.quad = function (a, b, c, d) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  };

  function buildBox() {
    const b = new MeshBuilder();
    const faces = [
      [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5], [1, 0, 0]],
      [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5], [-1, 0, 0]],
      [[-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [0, 1, 0]],
      [[-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [0, -1, 0]],
      [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1]],
      [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1]]
    ];
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const n = f[4];
      const v = f.slice(0, 4).map(function (p) { return [p[0], p[1], p[2], n[0], n[1], n[2]]; });
      b.quad(v[0], v[1], v[2], v[3]);
    }
    return b.data;
  }

  function buildCylinder(segments, topRadius, bottomRadius, inward, caps) {
    const b = new MeshBuilder();
    const slope = bottomRadius - topRadius;

    for (let i = 0; i < segments; i++) {
      const a0 = i / segments * TAU;
      const a1 = (i + 1) / segments * TAU;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      let n0x = c0, n0y = slope, n0z = s0;
      let n1x = c1, n1y = slope, n1z = s1;
      let l0 = Math.hypot(n0x, n0y, n0z) || 1;
      let l1 = Math.hypot(n1x, n1y, n1z) || 1;
      n0x /= l0; n0y /= l0; n0z /= l0;
      n1x /= l1; n1y /= l1; n1z /= l1;
      if (inward) {
        n0x = -n0x; n0y = -n0y; n0z = -n0z;
        n1x = -n1x; n1y = -n1y; n1z = -n1z;
      }

      const bl = [bottomRadius * c0, -0.5, bottomRadius * s0, n0x, n0y, n0z];
      const br = [bottomRadius * c1, -0.5, bottomRadius * s1, n1x, n1y, n1z];
      const tr = [topRadius * c1, 0.5, topRadius * s1, n1x, n1y, n1z];
      const tl = [topRadius * c0, 0.5, topRadius * s0, n0x, n0y, n0z];
      b.quad(bl, br, tr, tl);

      if (caps) {
        const cb = [0, -0.5, 0, 0, -1, 0];
        const ct = [0, 0.5, 0, 0, 1, 0];
        const p0b = [bottomRadius * c0, -0.5, bottomRadius * s0, 0, -1, 0];
        const p1b = [bottomRadius * c1, -0.5, bottomRadius * s1, 0, -1, 0];
        const p0t = [topRadius * c0, 0.5, topRadius * s0, 0, 1, 0];
        const p1t = [topRadius * c1, 0.5, topRadius * s1, 0, 1, 0];
        b.tri(cb, p1b, p0b);
        b.tri(ct, p0t, p1t);
      }
    }
    return b.data;
  }

  function spherePoint(latIndex, lonIndex, latSegments, lonSegments) {
    const phi = latIndex / latSegments * Math.PI;
    const theta = lonIndex / lonSegments * TAU;
    const y = Math.cos(phi);
    const r = Math.sin(phi);
    const x = r * Math.cos(theta);
    const z = r * Math.sin(theta);
    return [x, y, z, x, y, z];
  }

  function buildSphere(latSegments, lonSegments) {
    const b = new MeshBuilder();
    for (let iy = 0; iy < latSegments; iy++) {
      for (let ix = 0; ix < lonSegments; ix++) {
        const p00 = spherePoint(iy, ix, latSegments, lonSegments);
        const p01 = spherePoint(iy, ix + 1, latSegments, lonSegments);
        const p10 = spherePoint(iy + 1, ix, latSegments, lonSegments);
        const p11 = spherePoint(iy + 1, ix + 1, latSegments, lonSegments);
        b.quad(p00, p10, p11, p01);
      }
    }
    return b.data;
  }

  function buildTorus(majorSegments, minorSegments, tubeRadius) {
    const b = new MeshBuilder();
    function point(u, v) {
      const cu = Math.cos(u), su = Math.sin(u);
      const cv = Math.cos(v), sv = Math.sin(v);
      const r = 1 + tubeRadius * cv;
      return [r * cu, tubeRadius * sv, r * su, cv * cu, sv, cv * su];
    }
    for (let i = 0; i < majorSegments; i++) {
      const u0 = i / majorSegments * TAU;
      const u1 = (i + 1) / majorSegments * TAU;
      for (let j = 0; j < minorSegments; j++) {
        const v0 = j / minorSegments * TAU;
        const v1 = (j + 1) / minorSegments * TAU;
        b.quad(point(u0, v0), point(u1, v0), point(u1, v1), point(u0, v1));
      }
    }
    return b.data;
  }

  // Arêtes uniques d'un maillage (paires de sommets), pour le rendu en fil de fer.
  function buildLines(data) {
    const seen = Object.create(null);
    const out = [];
    const count = data.length / 6;
    function key(i) {
      return Math.round(data[i * 6] * 500) + ',' + Math.round(data[i * 6 + 1] * 500) + ',' + Math.round(data[i * 6 + 2] * 500);
    }
    function edge(a, b) {
      const ka = key(a), kb = key(b);
      const id = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (seen[id]) return;
      seen[id] = 1;
      out.push(data[a * 6], data[a * 6 + 1], data[a * 6 + 2], data[b * 6], data[b * 6 + 1], data[b * 6 + 2]);
    }
    for (let i = 0; i + 2 < count; i += 3) {
      edge(i, i + 1);
      edge(i + 1, i + 2);
      edge(i + 2, i);
    }
    return out;
  }

  function buildDisk(segments) {
    const b = new MeshBuilder();
    for (let i = 0; i < segments; i++) {
      const a0 = i / segments * TAU;
      const a1 = (i + 1) / segments * TAU;
      const center = [0, 0, 0, 0, 1, 0];
      const p0 = [Math.cos(a0), 0, Math.sin(a0), 0, 1, 0];
      const p1 = [Math.cos(a1), 0, Math.sin(a1), 0, 1, 0];
      b.tri(center, p0, p1);
    }
    return b.data;
  }

  /* ---------------- Renderer ---------------- */

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      const opts = {
        antialias: true,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: 'high-performance'
      };
      const gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      if (!gl) throw new Error('Contexte WebGL indisponible');
      this.gl = gl;

      this.time = 0;
      this.viewProj = null;
      this.camPos = [0, 10, 0];
      this._mvp = new Float32Array(16);
      this._normalMat = new Float32Array(9);

      // Réglages de qualité modifiables à chaud depuis l'écran Paramètres.
      this.quality = {
        dprCap: 2,
        scale: 1,
        shadows: true,
        halos: true,
        beams: 6,
        particles: 1,
        decor: true,
        wireframe: false,
        lowPoly: false
      };

      this.sky = this._makeProgram(VERT_SKY, FRAG_SKY, [
        ['aPos', 0]
      ], ['uTime', 'uAspect']);
      this.lit = this._makeProgram(VERT_LIT, FRAG_LIT, [
        ['aPosition', 0],
        ['aNormal', 1]
      ], [
        'uMVP', 'uModel', 'uNormalMat', 'uCamPos', 'uTint', 'uFogColor',
        'uFogDensity', 'uEmissive', 'uSpecular', 'uAlpha', 'uFloorMode',
        'uFloorR', 'uTrackRx', 'uTrackRz', 'uTrackDash'
      ]);
      this.wire = this._makeProgram(VERT_WIRE, FRAG_WIRE, [
        ['aPosition', 0]
      ], ['uMVP', 'uTint']);
      this.fx = this._makeProgram(VERT_FX, FRAG_FX, [
        ['aPosition', 0],
        ['aColor', 1],
        ['aSize', 2]
      ], ['uViewProj', 'uPointScale']);

      // Deux jeux de maillages : détaillé et bas polygones (moins de segments).
      this.meshesHigh = {
        box: this._makeMesh(buildBox()),
        cylinder: this._makeMesh(buildCylinder(24, 1, 1, false, true)),
        wall: this._makeMesh(buildCylinder(80, 1, 1, true, false)),
        beam: this._makeMesh(buildCylinder(24, 1, 0.08, false, false)),
        sphere: this._makeMesh(buildSphere(12, 20)),
        torus: this._makeMesh(buildTorus(40, 10, 0.12)),
        ring: this._makeMesh(buildTorus(64, 8, 0.012)),
        disk: this._makeMesh(buildDisk(96), true)
      };
      this.meshesLow = {
        box: this._makeMesh(buildBox()),
        cylinder: this._makeMesh(buildCylinder(10, 1, 1, false, true)),
        wall: this._makeMesh(buildCylinder(28, 1, 1, true, false)),
        beam: this._makeMesh(buildCylinder(8, 1, 0.08, false, false)),
        sphere: this._makeMesh(buildSphere(6, 8)),
        torus: this._makeMesh(buildTorus(16, 6, 0.12)),
        ring: this._makeMesh(buildTorus(24, 4, 0.012)),
        disk: this._makeMesh(buildDisk(32), true)
      };
      this.meshes = this.meshesHigh;

      this.skyBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      this.fxCapacity = 1800;
      this.fxData = new Float32Array(this.fxCapacity * 8);
      this.fxBuffer = gl.createBuffer();
      this.trackCache = null;

      // Taille CSS du canvas suivie par ResizeObserver : evite de lire clientWidth
      // (qui force un calcul de mise en page) a chaque image.
      this._cssWidth = 0;
      this._cssHeight = 0;
      this._resizeObserver = null;
      if (typeof global.ResizeObserver === 'function') {
        const self = this;
        this._resizeObserver = new global.ResizeObserver(function (entries) {
          const rect = entries[0].contentRect;
          self._cssWidth = rect.width;
          self._cssHeight = rect.height;
        });
        this._resizeObserver.observe(canvas);
      }

      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clearColor(0.02, 0.02, 0.08, 1);
    }

    setQuality(opts) {
      const q = this.quality;
      const o = opts || {};
      if (o.dprCap !== undefined) q.dprCap = o.dprCap;
      if (o.scale !== undefined) q.scale = o.scale;
      if (o.shadows !== undefined) q.shadows = !!o.shadows;
      if (o.halos !== undefined) q.halos = !!o.halos;
      if (o.beams !== undefined) q.beams = o.beams;
      if (o.particles !== undefined) q.particles = o.particles;
      if (o.decor !== undefined) q.decor = !!o.decor;
      if (o.wireframe !== undefined) q.wireframe = !!o.wireframe;
      if (o.lowPoly !== undefined) {
        q.lowPoly = !!o.lowPoly;
        this.meshes = q.lowPoly ? this.meshesLow : this.meshesHigh;
      }
      if (q.wireframe) this._ensureWireLines();
    }

    _compile(type, source) {
      const gl = this.gl;
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error('Erreur de compilation shader : ' + log);
      }
      return shader;
    }

    _makeProgram(vertSrc, fragSrc, attribs, uniforms) {
      const gl = this.gl;
      const vs = this._compile(gl.VERTEX_SHADER, vertSrc);
      const fs = this._compile(gl.FRAGMENT_SHADER, fragSrc);
      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      for (let i = 0; i < attribs.length; i++) {
        gl.bindAttribLocation(program, attribs[i][1], attribs[i][0]);
      }
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error('Erreur de liaison du programme : ' + log);
      }
      const loc = {};
      for (let i = 0; i < uniforms.length; i++) {
        loc[uniforms[i]] = gl.getUniformLocation(program, uniforms[i]);
      }
      return { program: program, loc: loc };
    }

    _makeMesh(data, noLines) {
      const gl = this.gl;
      const f32 = data instanceof Float32Array ? data : new Float32Array(data);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, f32, gl.STATIC_DRAW);
      let lines = null;
      if (!noLines && this.quality.wireframe) {
        const edgeData = buildLines(f32);
        if (edgeData.length) {
          const lb = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, lb);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(edgeData), gl.STATIC_DRAW);
          lines = { buffer: lb, count: edgeData.length / 3 };
        }
      }
      const count = f32.length / 6;
      // Les donnees ne servent qu'a construire les aretes du fil de fer.
      return { buffer: buffer, count: count, lines: lines, data: noLines ? null : f32 };
    }

    // Les arêtes sont construites à la demande, au premier passage en fil de fer.
    _ensureWireLines() {
      const gl = this.gl;
      const list = [];
      for (const name in this.meshes) {
        if (name !== 'disk') list.push(this.meshes[name]);
      }
      const tc = this.trackCache;
      if (tc) {
        list.push(tc.kerbA, tc.kerbB, tc.dash, tc.start);
        if (tc.skirt) list.push(tc.skirt);
        if (tc.tunnelWall) list.push(tc.tunnelWall, tc.tunnelRoof, tc.tunnelLight);
      }
      for (let i = 0; i < list.length; i++) {
        const mesh = list[i];
        if (!mesh || mesh.lines || !mesh.data) continue;
        const edgeData = buildLines(mesh.data instanceof Float32Array ? mesh.data : new Float32Array(mesh.data));
        if (!edgeData.length) continue;
        const lb = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, lb);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(edgeData), gl.STATIC_DRAW);
        mesh.lines = { buffer: lb, count: edgeData.length / 3 };
      }
    }

    _bindMesh(mesh) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.disableVertexAttribArray(2);
    }

    _resize() {
      const canvas = this.canvas;
      const q = this.quality;
      const dpr = Math.max(0.5, Math.min((global.devicePixelRatio || 1) * q.scale, q.dprCap, 2));
      const cw = this._resizeObserver && this._cssWidth ? this._cssWidth : canvas.clientWidth;
      const ch = this._resizeObserver && this._cssHeight ? this._cssHeight : canvas.clientHeight;
      const w = Math.max(1, Math.floor(cw * dpr));
      const h = Math.max(1, Math.floor(ch * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      this.gl.viewport(0, 0, canvas.width, canvas.height);
    }

    _lit(mesh, model, tint, opts) {
      const gl = this.gl;
      const loc = this.lit.loc;
      const o = opts || {};
      const mvp = M.mul(this.viewProj, model, this._mvp);
      if (this.quality.wireframe) {
        this._litWire(mesh, model, mvp, tint, o);
        return;
      }
      gl.useProgram(this.lit.program);
      gl.uniformMatrix4fv(loc.uMVP, false, mvp);
      gl.uniformMatrix4fv(loc.uModel, false, model);
      gl.uniformMatrix3fv(loc.uNormalMat, false, M.normalMat3(model, this._normalMat));
      gl.uniform3f(loc.uTint, tint[0], tint[1], tint[2]);
      gl.uniform1f(loc.uEmissive, o.emissive || 0);
      gl.uniform1f(loc.uSpecular, o.specular || 0);
      gl.uniform1f(loc.uAlpha, o.alpha === undefined ? 1 : o.alpha);
      gl.uniform1f(loc.uFloorMode, o.floorMode || 0);
      gl.uniform1f(loc.uFloorR, o.floorR || 24);
      gl.uniform1f(loc.uTrackRx, o.trackRx || 15.2);
      gl.uniform1f(loc.uTrackRz, o.trackRz || 15.2);
      gl.uniform1f(loc.uTrackDash, o.trackDash || 3.8197186);
      this._bindMesh(mesh);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    // Fil de fer avec faces cachées : on remplit chaque face en sombre (décalée en
    // profondeur), puis on trace les arêtes. Les arêtes des faces cachées ratent
    // le test de profondeur et disparaissent.
    _litWire(mesh, model, mvp, tint, o) {
      const gl = this.gl;
      const alpha = o.alpha === undefined ? 1 : o.alpha;
      if (alpha >= 1) {
        const loc = this.lit.loc;
        gl.useProgram(this.lit.program);
        gl.uniformMatrix4fv(loc.uMVP, false, mvp);
        gl.uniformMatrix4fv(loc.uModel, false, model);
        gl.uniform3f(loc.uTint, 0.02, 0.024, 0.065);
        gl.uniform1f(loc.uEmissive, 1);
        gl.uniform1f(loc.uSpecular, 0);
        gl.uniform1f(loc.uAlpha, 1);
        gl.uniform1f(loc.uFloorMode, 0);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.5, 2.0);
        this._bindMesh(mesh);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      if (!mesh.lines) return;
      const wl = this.wire.loc;
      gl.useProgram(this.wire.program);
      gl.uniformMatrix4fv(wl.uMVP, false, mvp);
      gl.uniform3f(wl.uTint, tint[0], tint[1], tint[2]);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.lines.buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
      gl.disableVertexAttribArray(1);
      gl.disableVertexAttribArray(2);
      gl.drawArrays(gl.LINES, 0, mesh.lines.count);
    }

    _drawSky(aspect) {
      const gl = this.gl;
      gl.useProgram(this.sky.program);
      gl.uniform1f(this.sky.loc.uTime, this.time);
      gl.uniform1f(this.sky.loc.uAspect, aspect);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disableVertexAttribArray(1);
      gl.disableVertexAttribArray(2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    _drawArena(scene) {
      const meshes = this.meshes;
      const box = meshes.box;
      const cyl = meshes.cylinder;
      const sphere = meshes.sphere;
      const ring = meshes.ring;
      const classic = !scene.arena || scene.arena === 'classic';
      const bound = scene.bound || 22.6;
      const ar = bound + 1.4;               // rayon de la paroi intérieure
      const race = scene.race || null;
      const rx = race ? (race.rx || race.radius) : 15.2;
      const rz = race ? (race.rz || race.radius) : 15.2;
      const half = race ? race.halfSpan : 7.6;
      const pathTrack = !!(race && race.path);
      const floorMode = classic ? 1 : (race ? (pathTrack ? 4 : 3) : 2);

      // Sol extérieur sombre, puis piste quadrillée.
      this._lit(meshes.disk, M.mul(M.T(0, -0.06, 0), M.S(ar + 30, 1, ar + 30)), [0.045, 0.05, 0.1], { emissive: 0.35, specular: 0.02 });
      this._lit(meshes.disk, M.mul(M.T(0, 0, 0), M.S(ar + 0.5, 1, ar + 0.5)), [1, 1, 1], {
        emissive: 0, specular: 0.12, floorMode: floorMode,
        floorR: ar, trackRx: rx, trackRz: rz, trackDash: race ? race.gates * 3 / TAU : 3.8197186
      });

      // Cercles lumineux au sol.
      this._lit(ring, M.mul(M.T(0, 0.05, 0), M.S(ar - 0.55, 4.0, ar - 0.55)), [0.36, 0.22, 0.78], { emissive: 0.8 });
      if (classic) {
        this._lit(ring, M.mul(M.T(0, 0.052, 0), M.S(15.0, 4.4, 15.0)), [0.95, 0.2, 0.52], { emissive: 0.72 });
        this._lit(ring, M.mul(M.T(0, 0.054, 0), M.S(7.5, 4.4, 7.5)), [0.08, 0.72, 0.9], { emissive: 0.8 });
        this._lit(ring, M.mul(M.T(0, 0.055, 0), M.S(3.25, 4.6, 3.25)), [1.0, 0.72, 0.2], { emissive: 0.92 });
        this._lit(cyl, M.mul(M.T(0, 0.035, 0), M.S(0.9, 0.06, 0.9)), [1.0, 0.74, 0.24], { emissive: 0.85, specular: 0.2 });
      }
      if (pathTrack && scene.track) {
        // Tracé libre de karting : revêtement, vibreurs et ligne de départ suivent la spline.
        this._drawTrack(scene.track);
      } else if (race) {
        // Liserés des deux bords de la piste (cercle ou ovale).
        this._lit(ring, M.mul(M.T(0, 0.048, 0), M.S(rx - half + 0.25, 4.2, rz - half + 0.25)), [0.12, 0.5, 0.62], { emissive: 0.7 });
        this._lit(ring, M.mul(M.T(0, 0.048, 0), M.S(rx + half - 0.25, 4.2, rz + half - 0.25)), [0.12, 0.5, 0.62], { emissive: 0.7 });
      }

      // Obstacles du terrain choisi, puis portes du circuit.
      this._drawObstacles(scene.obstacles);
      this._drawGates(scene);

      // Paroi intérieure de l'arène.
      this._lit(meshes.wall, M.mul(M.T(0, 0.75, 0), M.S(ar, 1.5, ar)), [0.075, 0.065, 0.17], { emissive: 0.22, specular: 0.18 });

      // Panneaux décoratifs sur la paroi.
      if (this.quality.decor) {
        const panelCount = 20;
        const panelW = 5.7 * ar / 24;
        for (let i = 0; i < panelCount; i++) {
          const a = (i + 0.5) / panelCount * TAU;
          const bright = i % 5 === 0;
          const tint = bright
            ? ACCENTS[(i / 5) % ACCENTS.length]
            : (i % 2 ? [0.13, 0.085, 0.25] : [0.09, 0.07, 0.2]);
          const local = M.mul(M.T(Math.sin(a) * (ar - 0.14), 0.82, Math.cos(a) * (ar - 0.14)), M.mul(M.RY(a), M.S(panelW, 0.76, 0.16)));
          this._lit(box, local, tint, { emissive: bright ? 0.55 : 0.12, specular: bright ? 0.35 : 0.15 });
        }
      }

      // Bourrelet néon et liseré du bas.
      this._lit(ring, M.mul(M.T(0, 1.56, 0), M.S(ar, 20, ar)), [1.0, 0.22, 0.55], { emissive: 0.65, specular: 0.3 });
      this._lit(ring, M.mul(M.T(0, 0.34, 0), M.S(ar - 0.07, 4.2, ar - 0.07)), [0.15, 0.82, 1.0], { emissive: 1.0 });

      // Lampes autour de l'arène.
      const lampCount = this.quality.decor ? 12 : 6;
      const lampR = ar + 5.2;
      for (let i = 0; i < lampCount; i++) {
        const a = (i + 0.5) / lampCount * TAU;
        const x = Math.sin(a) * lampR;
        const z = Math.cos(a) * lampR;
        const col = LAMP_COLORS[i % LAMP_COLORS.length];
        this._lit(cyl, M.mul(M.T(x, 0.3, z), M.S(0.42, 0.6, 0.42)), [0.12, 0.13, 0.24], { emissive: 0.1, specular: 0.3 });
        this._lit(cyl, M.mul(M.T(x, 3.05, z), M.S(0.15, 5.5, 0.15)), [0.2, 0.21, 0.33], { emissive: 0.08, specular: 0.65 });
        this._lit(sphere, M.mul(M.T(x, 6.05, z), M.S(0.42, 0.42, 0.42)), col, { emissive: 1.0 });
      }
    }

    // Maillages du tracé libre : construits une fois par tracé, puis réutilisés.
    _trackMeshes(track) {
      const low = this.quality.lowPoly;
      const step = low ? 2 : 1;
      const key = (low ? 'low:' : 'full:') + track.count + ':' + track.length.toFixed(2) + ':' + track.halfSpan + ':' + (track.heightMax || 0).toFixed(2);
      if (this.trackCache && this.trackCache.key === key) return this.trackCache;
      const half = track.halfSpan;
      const n = track.count;
      const pts = track.pts;
      const elevated = !!track.elevated;

      // Rayon de courbure par point : dans un virage plus serré que la demi-largeur,
      // le bord intérieur se replierait sur lui-même. On limite donc l'écart latéral
      // de ce côté pour garder des triangles sans chevauchement.
      const latLim = [];
      for (let i = 0; i < n; i++) {
        const a = pts[(i - 4 + n) % n], b = pts[i], c = pts[(i + 4) % n];
        const abx = b.x - a.x, abz = b.z - a.z, bcx = c.x - b.x, bcz = c.z - b.z;
        const cax = a.x - c.x, caz = a.z - c.z;
        const area2 = Math.abs(abx * bcz - abz * bcx);
        const R = area2 > 1e-9
          ? Math.hypot(abx, abz) * Math.hypot(bcx, bcz) * Math.hypot(cax, caz) / (2 * area2)
          : Infinity;
        const room = Math.max(0, R - 1);
        const centrePositif = abx * bcz - abz * bcx >= 0;
        latLim.push(centrePositif ? [room, Infinity] : [Infinity, room]);
        b.ri = i;
      }
      // Position décalée latéralement, écart limité du côté intérieur du virage.
      function off(f, lateral) {
        if (f.ri !== undefined) {
          const lim = latLim[f.ri];
          if (lateral > 0 && lateral > lim[0]) lateral = lim[0];
          else if (lateral < 0 && -lateral > lim[1]) lateral = -lim[1];
        }
        return [f.x + f.nx * lateral, f.z + f.nz * lateral];
      }

      function frameAt(s) {
        let u = s / track.step;
        u = ((u % n) + n) % n;
        const i = Math.floor(u), f = u - i;
        const a = pts[i], b = pts[(i + 1) % n];
        let tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f;
        const l = Math.hypot(tx, tz) || 1;
        tx /= l; tz /= l;
        return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: (a.y || 0) + ((b.y || 0) - (a.y || 0)) * f, nx: -tz, nz: tx };
      }
      function push(builder, f0, f1, la, lb, yOff) {
        const y0 = (f0.y || 0) + yOff, y1 = (f1.y || 0) + yOff;
        const p0a = off(f0, la), p0b = off(f0, lb);
        const p1a = off(f1, la), p1b = off(f1, lb);
        const a0 = [p0a[0], y0, p0a[1], 0, 1, 0];
        const b0 = [p0b[0], y0, p0b[1], 0, 1, 0];
        const a1 = [p1a[0], y1, p1a[1], 0, 1, 0];
        const b1 = [p1b[0], y1, p1b[1], 0, 1, 0];
        builder.quad(a0, b0, b1, a1);
      }
      // Mur latéral du tablier : du bord de la piste jusqu'au sol.
      // Avec une profondeur (depth), le mur s'arrête sous le tablier : c'est le cas
      // de la partie de piste qui sert de pont au-dessus du tunnel.
      function wall(builder, f0, f1, lateral, sign, depth) {
        const e0 = off(f0, lateral), e1 = off(f1, lateral);
        const x0 = e0[0], z0 = e0[1];
        const x1 = e1[0], z1 = e1[1];
        const y0 = (f0.y || 0) + 0.05, y1 = (f1.y || 0) + 0.05;
        const b0 = depth === undefined ? -0.02 : (f0.y || 0) - depth;
        const b1 = depth === undefined ? -0.02 : (f1.y || 0) - depth;
        const nx = f0.nx * sign, nz = f0.nz * sign;
        builder.quad(
          [x0, y0, z0, nx, 0, nz], [x0, b0, z0, nx, 0, nz],
          [x1, b1, z1, nx, 0, nz], [x1, y1, z1, nx, 0, nz]
        );
      }
      // Petit bloc aligné sur les axes, pour les portiques du tunnel.
      function addBox(b, cx, cy, cz, sx, sy, sz) {
        const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5, y0 = cy - sy * 0.5, y1 = cy + sy * 0.5, z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
        b.quad([x1, y0, z0, 1, 0, 0], [x1, y1, z0, 1, 0, 0], [x1, y1, z1, 1, 0, 0], [x1, y0, z1, 1, 0, 0]);
        b.quad([x0, y0, z1, -1, 0, 0], [x0, y1, z1, -1, 0, 0], [x0, y1, z0, -1, 0, 0], [x0, y0, z0, -1, 0, 0]);
        b.quad([x0, y1, z0, 0, 1, 0], [x0, y1, z1, 0, 1, 0], [x1, y1, z1, 0, 1, 0], [x1, y1, z0, 0, 1, 0]);
        b.quad([x0, y0, z1, 0, -1, 0], [x0, y0, z0, 0, -1, 0], [x1, y0, z0, 0, -1, 0], [x1, y0, z1, 0, -1, 0]);
        b.quad([x0, y0, z1, 0, 0, 1], [x1, y0, z1, 0, 0, 1], [x1, y1, z1, 0, 0, 1], [x0, y1, z1, 0, 0, 1]);
        b.quad([x1, y0, z0, 0, 0, -1], [x0, y0, z0, 0, 0, -1], [x0, y1, z0, 0, 0, -1], [x1, y1, z0, 0, 0, -1]);
      }
      // Portique lumineux à l'entrée ou à la sortie du tunnel.
      function portal(b, f, roofY) {
        const L = half + 0.75;
        const top = roofY + 0.12;
        const base = (f.y || 0) - 0.1;
        const ep = off(f, L), eq = off(f, -L);
        addBox(b, ep[0], (base + top) * 0.5, ep[1], 0.5, top - base, 0.5);
        addBox(b, eq[0], (base + top) * 0.5, eq[1], 0.5, top - base, 0.5);
        addBox(b, f.x, top + 0.12, f.z, 2 * L + 0.5, 0.42, 0.58);
      }

      const surface = new MeshBuilder();
      const kerbA = new MeshBuilder();
      const kerbB = new MeshBuilder();
      const dash = new MeshBuilder();
      const start = new MeshBuilder();
      const skirt = elevated ? new MeshBuilder() : null;
      const tunnelWall = new MeshBuilder();
      const tunnelRoof = new MeshBuilder();
      const tunnelLight = new MeshBuilder();
      for (let i = 0; i < n; i += step) {
        const f0 = pts[i], f1 = pts[(i + step) % n];
        const seg = i / step;
        push(surface, f0, f1, -(half + 0.75), half + 0.75, 0.02);
        const kb = (seg >> 1) % 2 === 0 ? kerbA : kerbB;
        push(kb, f0, f1, half - 0.35, half + 0.75, 0.05);
        push(kb, f0, f1, -(half + 0.75), -(half - 0.35), 0.05);
        if (seg % 5 === 0) push(dash, f0, f1, -0.085, 0.085, 0.045);
        if (skirt) {
          if (f0.bridge || f1.bridge) {
            wall(skirt, f0, f1, half + 0.75, 1, 0.55);
            wall(skirt, f0, f1, -(half + 0.75), -1, 0.55);
          } else {
            wall(skirt, f0, f1, half + 0.75, 1);
            wall(skirt, f0, f1, -(half + 0.75), -1);
          }
        }
        if (f0.tunnel && f1.tunnel) {
          const L = half + 0.75;
          const y0 = (f0.y || 0) + 0.02, y1 = (f1.y || 0) + 0.02;
          const r0 = f0.roofY, r1 = f1.roofY;
          // Murs latéraux du tunnel, du sol jusqu'au plafond, normales vers l'intérieur.
          for (let sgn = -1; sgn <= 1; sgn += 2) {
            const lat = L * sgn;
            const nx = -f0.nx * sgn, nz = -f0.nz * sgn;
            const ea = off(f0, lat), eb = off(f1, lat);
            const ax = ea[0], az = ea[1];
            const bx = eb[0], bz = eb[1];
            tunnelWall.quad(
              [ax, y0, az, nx, 0, nz], [bx, y1, bz, nx, 0, nz],
              [bx, r1, bz, nx, 0, nz], [ax, r0, az, nx, 0, nz]
            );
          }
          // Plafond du tunnel, face tournée vers le bas.
          const rp0 = off(f0, L), rq0 = off(f0, -L), rp1 = off(f1, L), rq1 = off(f1, -L);
          const a0 = [rp0[0], r0, rp0[1], 0, -1, 0];
          const b0 = [rq0[0], r0, rq0[1], 0, -1, 0];
          const a1 = [rp1[0], r1, rp1[1], 0, -1, 0];
          const b1 = [rq1[0], r1, rq1[1], 0, -1, 0];
          tunnelRoof.quad(a0, b0, b1, a1);
          // Bandeaux lumineux au plafond, un segment sur deux.
          if (seg % 2 === 0) {
            const lw = 1.3, ly0 = r0 - 0.07, ly1 = r1 - 0.07;
            const ec0 = off(f0, lw), ed0 = off(f0, -lw), ec1 = off(f1, lw), ed1 = off(f1, -lw);
            const c0x = ec0[0], c0z = ec0[1];
            const d0x = ed0[0], d0z = ed0[1];
            const c1x = ec1[0], c1z = ec1[1];
            const d1x = ed1[0], d1z = ed1[1];
            tunnelLight.quad(
              [c0x, ly0, c0z, 0, -1, 0], [d0x, ly0, d0z, 0, -1, 0],
              [d1x, ly1, d1z, 0, -1, 0], [c1x, ly1, c1z, 0, -1, 0]
            );
          }
        }
      }
      // Portiques aux deux entrées du tunnel.
      for (let i = 0; i < n; i += step) {
        const cur = pts[i];
        if (!cur.tunnel) continue;
        const prev = pts[(i - step + n) % n];
        const next = pts[(i + step) % n];
        if (!prev.tunnel) portal(tunnelLight, cur, cur.roofY);
        if (!next.tunnel) portal(tunnelLight, cur, cur.roofY);
      }
      // Ligne de départ en damier, sur deux rangs et douze colonnes.
      const cols = 12;
      const cw = half * 2 / cols;
      for (let r = 0; r < 2; r++) {
        const f0 = frameAt(r * 0.8), f1 = frameAt((r + 1) * 0.8);
        for (let c = 0; c < cols; c++) {
          if ((r + c) % 2 !== 0) continue;
          push(start, f0, f1, -half + c * cw, -half + (c + 1) * cw, 0.062);
        }
      }

      this.trackCache = {
        key: key,
        surface: this._makeMesh(surface.data, true),
        kerbA: this._makeMesh(kerbA.data),
        kerbB: this._makeMesh(kerbB.data),
        dash: this._makeMesh(dash.data),
        start: this._makeMesh(start.data),
        skirt: skirt && skirt.data.length ? this._makeMesh(skirt.data) : null,
        tunnelWall: tunnelWall.data.length ? this._makeMesh(tunnelWall.data) : null,
        tunnelRoof: tunnelRoof.data.length ? this._makeMesh(tunnelRoof.data) : null,
        tunnelLight: tunnelLight.data.length ? this._makeMesh(tunnelLight.data) : null
      };
      if (this.quality.wireframe) this._ensureWireLines();
      return this.trackCache;
    }

    _drawTrack(track) {
      const m = this._trackMeshes(track);
      const id = M.T(0, 0, 0);
      if (m.skirt) this._lit(m.skirt, id, [0.06, 0.065, 0.15], { emissive: 0.18, specular: 0.15 });
      if (m.tunnelWall) {
        this._lit(m.tunnelWall, id, [0.075, 0.07, 0.17], { emissive: 0.3, specular: 0.1 });
        this._lit(m.tunnelRoof, id, [0.05, 0.055, 0.14], { emissive: 0.2, specular: 0.1 });
        this._lit(m.tunnelLight, id, [0.35, 0.9, 1.0], { emissive: 1.0 });
      }
      this._lit(m.surface, id, [0.085, 0.09, 0.17], { emissive: 0.22, specular: 0.2 });
      this._lit(m.kerbA, id, [1.0, 0.3, 0.62], { emissive: 0.7, specular: 0.2 });
      this._lit(m.kerbB, id, [0.25, 0.9, 1.0], { emissive: 0.7, specular: 0.2 });
      this._lit(m.dash, id, [0.8, 0.86, 1.0], { emissive: 0.55 });
      this._lit(m.start, id, [0.95, 0.96, 1.0], { emissive: 0.5 });
    }

    _drawObstacles(obstacles) {
      if (!obstacles || obstacles.length === 0) return;
      const meshes = this.meshes;
      const box = meshes.box;
      const cyl = meshes.cylinder;
      const sphere = meshes.sphere;
      const torus = meshes.torus;
      const ring = meshes.ring;

      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        const col = ob.color || [0.16, 0.82, 1.0];

        if (ob.shape === 'box') {
          const h = ob.h || 1.4;
          this._lit(box, M.mul(M.T(ob.x, h * 0.5, ob.z), M.S(ob.hw * 2, h, ob.hd * 2)), [0.1, 0.11, 0.22], { emissive: 0.12, specular: 0.4 });
          this._lit(box, M.mul(M.T(ob.x, h + 0.05, ob.z), M.S(ob.hw * 2 + 0.14, 0.12, ob.hd * 2 + 0.14)), col, { emissive: 0.85, specular: 0.3 });
          continue;
        }

        const r = ob.r;
        const island = ob.kind === 'island';
        if (island) {
          // Île basse : le socle et le rebord restent dans le rayon de collision,
          // pour que la voiture ne semble pas entrer dans la bordure.
          const h = ob.h || 0.55;
          const rimR = r / 1.12;
          const rimY = 1.4;
          this._lit(cyl, M.mul(M.T(ob.x, h * 0.5, ob.z), M.S(r, h, r)), [0.075, 0.075, 0.17], { emissive: 0.18, specular: 0.3 });
          this._lit(torus, M.mul(M.T(ob.x, h, ob.z), M.S(rimR, rimY, rimR)), col, { emissive: 0.85, specular: 0.3 });
          this._lit(ring, M.mul(M.T(ob.x, 0.07, ob.z), M.S(r + 0.55, 4.2, r + 0.55)), col, { emissive: 0.9 });
          this._lit(cyl, M.mul(M.T(ob.x, h + 0.45, ob.z), M.S(r * 0.42, 0.9, r * 0.42)), [0.1, 0.1, 0.22], { emissive: 0.15, specular: 0.45 });
          this._lit(sphere, M.mul(M.T(ob.x, h + 1.05, ob.z), M.S(0.46, 0.46, 0.46)), col, { emissive: 1.0 });
        } else {
          const h = ob.h || 1.0;
          // Plot tampon : cylindre sombre, anneau coloré et feu au sommet.
          this._lit(cyl, M.mul(M.T(ob.x, h * 0.5, ob.z), M.S(r, h, r)), [0.1, 0.11, 0.22], { emissive: 0.12, specular: 0.45 });
          this._lit(torus, M.mul(M.T(ob.x, h * 0.62, ob.z), M.S(r * 1.03, 3.2, r * 1.03)), col, { emissive: 0.7, specular: 0.3 });
          this._lit(ring, M.mul(M.T(ob.x, 0.06, ob.z), M.S(r + 0.45, 4.0, r + 0.45)), col, { emissive: 0.75 });
          this._lit(sphere, M.mul(M.T(ob.x, h + 0.16, ob.z), M.S(r * 0.42, r * 0.42, r * 0.42)), col, { emissive: 1.0 });
        }
      }
    }

    _drawGates(scene) {
      const gates = scene.gates;
      if (!gates || gates.length === 0) return;
      const meshes = this.meshes;
      const box = meshes.box;
      const cyl = meshes.cylinder;
      const sphere = meshes.sphere;
      const ring = meshes.ring;
      const nextIndex = scene.nextGate === undefined ? 0 : scene.nextGate;

      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        const isNext = g.index === nextIndex;
        const base = g.isFinish ? [1.0, 0.3, 0.62] : [0.5, 0.46, 1.0];
        const col = isNext ? [0.28, 1.0, 0.7] : base;
        // Longueur de la barre et positions des plots : bords de la piste (cercle ou ovale).
        const innerR = g.p0x !== undefined ? 0 : 8.15;
        const barSpan = g.barLen || 14.1;
        const gy = g.y || 0;

        // Barre lumineuse au sol, en travers de la piste.
        const bar = M.mul(M.T(g.x, gy + 0.05, g.z), M.mul(M.RY(g.angle), M.S(isNext ? 0.9 : 0.5, 0.08, barSpan)));
        this._lit(box, bar, col, { emissive: isNext ? 1.0 : 0.55, specular: 0.2 });

        // Deux plots à lumière : bord intérieur et bord extérieur.
        const h = isNext ? 2.6 : 1.9;
        for (let k = 0; k < 2; k++) {
          let px, pz;
          if (g.p0x !== undefined) {
            px = k === 0 ? g.p0x : g.p1x;
            pz = k === 0 ? g.p0z : g.p1z;
          } else {
            const rr = k === 0 ? innerR : 22.25;
            px = Math.sin(g.angle) * rr;
            pz = Math.cos(g.angle) * rr;
          }
          this._lit(cyl, M.mul(M.T(px, gy + h * 0.5, pz), M.S(0.24, h, 0.24)), [0.1, 0.11, 0.22], { emissive: 0.12, specular: 0.45 });
          this._lit(ring, M.mul(M.T(px, gy + h * 0.72, pz), M.S(0.36, 3.4, 0.36)), col, { emissive: 0.85 });
          this._lit(sphere, M.mul(M.T(px, gy + h + 0.18, pz), M.S(0.24, 0.24, 0.24)), col, { emissive: 1.0 });
        }
      }
    }

    // Drapeau du mode drapeau : balise au sol, mât, fanion et sommet lumineux.
    _drawFlag(flag, time) {
      const meshes = this.meshes;
      const box = meshes.box;
      const cyl = meshes.cylinder;
      const sphere = meshes.sphere;
      const ring = meshes.ring;
      const col = flag.color || [1.0, 0.82, 0.25];
      const x = flag.x, y = flag.y || 0, z = flag.z;
      const t = time || 0;
      const pulse = 0.7 + 0.3 * Math.sin(t * 5.2);
      this._lit(ring, M.mul(M.T(x, y + 0.07, z), M.S(1.5, 4.0, 1.5)), col, { emissive: 0.9 * pulse });
      this._lit(cyl, M.mul(M.T(x, y + 1.55, z), M.S(0.10, 3.1, 0.10)), [0.85, 0.86, 0.96], { emissive: 0.3, specular: 0.5 });
      const sway = Math.sin(t * 3.4) * 0.12;
      this._lit(box, M.mul(M.T(x + 0.62 + sway, y + 2.62, z), M.S(1.15, 0.72, 0.07)), col, { emissive: 0.85, specular: 0.2 });
      this._lit(box, M.mul(M.T(x + 0.62 + sway, y + 2.62, z), M.S(0.42, 0.72, 0.09)), [1, 1, 1], { emissive: 0.6 });
      this._lit(sphere, M.mul(M.T(x, y + 3.18, z), M.S(0.20, 0.20, 0.20)), [1.0, 0.9, 0.45], { emissive: 1.0 });
    }

    _drawCarBody(car, time) {
      const meshes = this.meshes;
      const box = meshes.box;
      const cyl = meshes.cylinder;
      const sphere = meshes.sphere;
      const torus = meshes.torus;
      const base = M.mul(M.mul(M.T(car.x, car.y || 0, car.z), M.RY(car.angle)), M.RX(car.pitch || 0));

      const col = car.color;
      const dark = M.scale3(col, 0.5);
      const light = M.mix3(col, [1, 1, 1], 0.38);
      const rubber = [0.035, 0.038, 0.055];
      const metal = [0.17, 0.18, 0.28];
      const seat = [0.10, 0.075, 0.18];
      const PI = Math.PI;

      const put = function (mesh, local, tint, emissive, specular) {
        this._lit(mesh, M.mul(base, local), tint, {
          emissive: emissive || 0,
          specular: specular === undefined ? 0.35 : specular
        });
      }.bind(this);

      // Châssis et tablier.
      put(box, M.mul(M.T(0, 0.56, 0), M.S(1.5, 0.42, 2.15)), dark, 0.04, 0.35);
      put(box, M.mul(M.T(0, 0.82, 0), M.S(1.24, 0.22, 1.86)), col, 0.10, 0.55);
      put(box, M.mul(M.T(0.75, 0.47, 0), M.S(0.18, 0.26, 1.75)), light, 0.06, 0.4);
      put(box, M.mul(M.T(-0.75, 0.47, 0), M.S(0.18, 0.26, 1.75)), light, 0.06, 0.4);

      // Bourrelet de pare-chocs et butoirs avant / arrière.
      put(torus, M.mul(M.T(0, 0.43, 0), M.S(1.06, 0.9, 1.30)), M.mix3(col, [1, 1, 1], 0.08), 0.12, 0.5);
      put(box, M.mul(M.T(0, 0.46, 1.06), M.S(1.55, 0.28, 0.26)), light, 0.1, 0.45);
      put(box, M.mul(M.T(0, 0.46, -1.06), M.S(1.55, 0.28, 0.26)), light, 0.1, 0.45);
      put(box, M.mul(M.T(0, 0.94, 0.62), M.S(0.42, 0.03, 0.66)), light, 0.2, 0.4);

      // Siège.
      put(box, M.mul(M.T(0, 0.99, -0.22), M.S(0.86, 0.16, 0.82)), seat, 0, 0.25);
      put(box, M.mul(M.T(0, 1.22, -0.56), M.S(0.86, 0.62, 0.22)), seat, 0, 0.25);
      put(box, M.mul(M.T(0, 1.22, -0.68), M.S(0.6, 0.4, 0.05)), M.mix3(col, [1, 1, 1], 0.16), 0.16, 0.35);

      // Volant.
      put(torus, M.mul(M.T(0, 1.25, 0.28), M.mul(M.RX(-1.0), M.S(0.20, 0.8, 0.20))), [0.07, 0.07, 0.11], 0, 0.5);

      // Pilote.
      put(cyl, M.mul(M.T(0, 1.28, -0.18), M.S(0.25, 0.5, 0.22)), M.mix3(col, [0.08, 0.09, 0.16], 0.55), 0.02, 0.25);
      put(sphere, M.mul(M.T(0, 1.76, -0.10), M.S(0.30, 0.31, 0.30)), light, 0.05, 0.75);
      put(box, M.mul(M.T(0, 1.78, 0.115), M.S(0.42, 0.13, 0.18)), [0.025, 0.035, 0.06], 0.05, 1.0);

      // Phares et feux arrière.
      put(sphere, M.mul(M.T(0.42, 0.86, 0.96), M.S(0.07, 0.07, 0.07)), [1, 0.95, 0.72], 1.0, 0);
      put(sphere, M.mul(M.T(-0.42, 0.86, 0.96), M.S(0.07, 0.07, 0.07)), [1, 0.95, 0.72], 1.0, 0);
      put(box, M.mul(M.T(0.43, 0.83, -0.985), M.S(0.28, 0.10, 0.08)), [1, 0.13, 0.34], 1.0, 0);
      put(box, M.mul(M.T(-0.43, 0.83, -0.985), M.S(0.28, 0.10, 0.08)), [1, 0.13, 0.34], 1.0, 0);

      // Roues.
      const wheelRot = M.RZ(PI / 2);
      for (let ix = -1; ix <= 1; ix += 2) {
        for (let iz = -1; iz <= 1; iz += 2) {
          const wheel = M.mul(M.T(ix * 0.77, 0.32, iz * 0.62), M.mul(wheelRot, M.S(0.27, 0.24, 0.27)));
          put(cyl, wheel, rubber, 0, 0.12);
        }
      }

      // Échappements et antenne.
      put(cyl, M.mul(M.T(0.32, 0.42, -1.10), M.mul(M.RX(PI / 2), M.S(0.10, 0.3, 0.10))), metal, 0.05, 0.7);
      put(cyl, M.mul(M.T(-0.32, 0.42, -1.10), M.mul(M.RX(PI / 2), M.S(0.10, 0.3, 0.10))), metal, 0.05, 0.7);
      put(cyl, M.mul(M.T(-0.46, 1.85, -0.82), M.S(0.024, 1.0, 0.024)), metal, 0.05, 0.6);
      put(sphere, M.mul(M.T(-0.46, 2.36, -0.82), M.S(0.105, 0.105, 0.105)), light, 1.0, 0);

      // Flammes de turbo aux échappements.
      if (car.boosting) {
        const f = 0.2 + 0.07 * Math.sin(time * 38 + car.x * 3);
        put(sphere, M.mul(M.T(0.32, 0.42, -1.32), M.S(f, f * 1.7, f)), [1, 0.68, 0.22], 1.0, 0);
        put(sphere, M.mul(M.T(-0.32, 0.42, -1.32), M.S(f, f * 1.7, f)), [1, 0.68, 0.22], 1.0, 0);
      }
    }

    _drawShadows(cars, skip) {
      const gl = this.gl;
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        if (car === skip) continue;
        const model = M.mul(M.T(car.x, (car.y || 0) + 0.026, car.z), M.mul(M.RY(car.angle), M.S(1.75, 1, 2.35)));
        this._lit(this.meshes.disk, model, [0, 0, 0], { emissive: 1, alpha: 0.44 });
      }
    }

    _drawAdditive(scene) {
      const gl = this.gl;
      const cars = scene.cars;
      const player = scene.player;
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

      // Halo coloré sous chaque voiture.
      if (this.quality.halos) {
        for (let i = 0; i < cars.length; i++) {
          const car = cars[i];
          const model = M.mul(M.T(car.x, (car.y || 0) + 0.09, car.z), M.mul(M.RY(car.angle), M.S(1.26, 0.65, 1.5)));
          this._lit(this.meshes.torus, model, car.color, { emissive: 1, alpha: car.boosting ? 0.5 : 0.28 });
        }
      }

      // Anneau repère autour du joueur.
      if (player) {
        const pulse = 1.95 + Math.sin(scene.time * 5) * 0.06;
        const marker = M.mul(M.T(player.x, (player.y || 0) + 0.07, player.z), M.S(pulse, 4.2, pulse));
        this._lit(this.meshes.ring, marker, [0.2, 0.9, 1.0], { emissive: 1, alpha: 0.55 });
      }

      // Faisceau qui signale la prochaine porte du circuit.
      if (scene.gates && scene.gates.length && this.quality.halos) {
        const gate = scene.gates[scene.nextGate] || scene.gates[0];
        const pulse = 0.7 + 0.3 * Math.sin(scene.time * 5.2);
        const model = M.mul(M.T(gate.x, (gate.y || 0) + 5.6, gate.z), M.S(1.5, 11.0, 1.5));
        this._lit(this.meshes.beam, model, [0.28, 1.0, 0.7], { emissive: 1, alpha: 0.06 * pulse });
      }

      // Faisceaux des lampes.
      const q = this.quality;
      const lampCount = 12;
      const lampR = (scene.bound || 22.6) + 6.6;
      const beamStep = q.decor ? (q.beams >= 6 ? 2 : q.beams >= 3 ? 4 : 0) : 0;
      for (let i = 0; i < lampCount && beamStep > 0; i += beamStep) {
        const a = (i + 0.5) / lampCount * TAU;
        const col = LAMP_COLORS[i % LAMP_COLORS.length];
        const tilt = 0.32 + 0.05 * Math.sin(scene.time * 0.45 + i);
        const base = M.mul(M.T(Math.sin(a) * lampR, 6.05, Math.cos(a) * lampR), M.mul(M.RY(a), M.RX(tilt)));
        const model = M.mul(base, M.mul(M.T(0, 6.3, 0), M.S(1.9, 12.6, 1.9)));
        this._lit(this.meshes.beam, model, col, { emissive: 1, alpha: 0.042 });
      }
    }

    _drawParticles(particles, fovRadians) {
      if (!particles || particles.length === 0) return;
      const gl = this.gl;
      const data = this.fxData;
      const cap = Math.max(80, Math.floor(this.fxCapacity * this.quality.particles));
      let n = 0;
      for (let i = 0; i < particles.length && n < cap; i++) {
        const p = particles[i];
        const o = n * 8;
        data[o] = p.x;
        data[o + 1] = p.y;
        data[o + 2] = p.z;
        data[o + 3] = p.r;
        data[o + 4] = p.g;
        data[o + 5] = p.b;
        data[o + 6] = p.alpha * Math.min(1, p.life / p.maxLife * 1.6);
        data[o + 7] = p.size * (0.35 + 0.65 * Math.min(1, p.life / p.maxLife));
        n++;
      }
      if (n === 0) return;

      gl.useProgram(this.fx.program);
      gl.uniformMatrix4fv(this.fx.loc.uViewProj, false, this.viewProj);
      const pointScale = this.canvas.height / (2 * Math.tan(fovRadians / 2));
      gl.uniform1f(this.fx.loc.uPointScale, pointScale);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 8), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, n);
    }

    render(scene) {
      const gl = this.gl;
      const cam = scene.camera;
      this._resize();

      const aspect = this.canvas.width / this.canvas.height;
      const fovRad = cam.fov * Math.PI / 180;
      // La profondeur de champ suit la taille de l’arène pour les très grands circuits.
      const farPlane = Math.max(190, (scene.bound || 22.6) * 2.5);
      const proj = M.perspective(fovRad, aspect, 0.1, farPlane);
      // Inclinaison de la caméra autour de l'axe de visée (compensation du roulis mobile).
      let camUp = [0, 1, 0];
      const roll = cam.roll || 0;
      if (roll) {
        let fx = cam.target[0] - cam.eye[0], fy = cam.target[1] - cam.eye[1], fz = cam.target[2] - cam.eye[2];
        const fl = Math.hypot(fx, fy, fz) || 1;
        fx /= fl; fy /= fl; fz /= fl;
        // droite = forward x up
        let rx = fy * camUp[2] - fz * camUp[1];
        let ry = fz * camUp[0] - fx * camUp[2];
        let rz = fx * camUp[1] - fy * camUp[0];
        const rl = Math.hypot(rx, ry, rz) || 1;
        rx /= rl; ry /= rl; rz /= rl;
        const c = Math.cos(roll), s = Math.sin(roll);
        camUp = [
          camUp[0] * c + rx * s,
          camUp[1] * c + ry * s,
          camUp[2] * c + rz * s
        ];
      }
      const view = M.lookAt(cam.eye, cam.target, camUp);
      this.viewProj = M.mul(proj, view);
      this.camPos = cam.eye;
      this.time = scene.time;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0.02, 0.02, 0.08, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Ciel en fond, sans profondeur.
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      this._drawSky(aspect);

      // Scène opaque.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.useProgram(this.lit.program);
      const loc = this.lit.loc;
      gl.uniformMatrix4fv(loc.uMVP, false, this.viewProj);
      gl.uniform3f(loc.uCamPos, this.camPos[0], this.camPos[1], this.camPos[2]);
      gl.uniform3f(loc.uFogColor, 0.045, 0.035, 0.11);
      const fogK = 22.6 / (scene.bound || 22.6);
      gl.uniform1f(loc.uFogDensity, 0.00024 * Math.min(1, fogK * fogK));

      this._drawArena(scene);

      const cars = scene.cars;
      // Vue capot : on n'affiche pas la voiture du joueur pour qu'elle ne cache pas la piste.
      const hidePlayer = scene.firstPerson ? scene.player : null;
      for (let i = 0; i < cars.length; i++) {
        if (cars[i] === hidePlayer) continue;
        this._drawCarBody(cars[i], scene.time);
      }

      if (scene.flag) this._drawFlag(scene.flag, scene.time);

      // Ombres et halos transparents.
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      if (this.quality.shadows) this._drawShadows(cars, hidePlayer);
      this._drawAdditive(scene);

      // Particules lumineuses.
      if (!this.quality.wireframe) this._drawParticles(scene.particles, fovRad);

      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
  }

  global.Renderer = Renderer;
})(window);
