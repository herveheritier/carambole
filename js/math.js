/* Petites mathématiques 3D, sans dépendance. Matrices en colonnes (convention WebGL). */
(function (global) {
  'use strict';

  const M = {};

  M.clamp = function (v, a, b) {
    return v < a ? a : (v > b ? b : v);
  };

  M.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  M.mix3 = function (a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  };

  M.scale3 = function (c, k) {
    return [c[0] * k, c[1] * k, c[2] * k];
  };

  M.wrapAngle = function (a) {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  };

  M.T = function (x, y, z) {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  };

  M.S = function (x, y, z) {
    return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
  };

  M.RX = function (a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
  };

  M.RY = function (a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  };

  M.RZ = function (a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  };

  // out est facultatif : passer un tableau réutilisé évite une allocation à chaque appel.
  M.mul = function (a, b, out) {
    const o = out || new Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return o;
  };

  M.perspective = function (fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    return [
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ];
  };

  M.lookAt = function (eye, target, up) {
    let fx = target[0] - eye[0], fy = target[1] - eye[1], fz = target[2] - eye[2];
    let fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;

    // side = forward x up
    let sx = fy * up[2] - fz * up[1];
    let sy = fz * up[0] - fx * up[2];
    let sz = fx * up[1] - fy * up[0];
    let sl = Math.hypot(sx, sy, sz) || 1;
    sx /= sl; sy /= sl; sz /= sl;

    // vrai haut = side x forward
    const ux = sy * fz - sz * fy;
    const uy = sz * fx - sx * fz;
    const uz = sx * fy - sy * fx;

    return [
      sx, ux, -fx, 0,
      sy, uy, -fy, 0,
      sz, uz, -fz, 0,
      -(sx * eye[0] + sy * eye[1] + sz * eye[2]),
      -(ux * eye[0] + uy * eye[1] + uz * eye[2]),
      fx * eye[0] + fy * eye[1] + fz * eye[2],
      1
    ];
  };

  /* Matrice des normales : transposée de l'inverse de la partie 3x3. */
  M.normalMat3 = function (m, out) {
    const m00 = m[0], m01 = m[4], m02 = m[8];
    const m10 = m[1], m11 = m[5], m12 = m[9];
    const m20 = m[2], m21 = m[6], m22 = m[10];

    const c00 = m11 * m22 - m12 * m21;
    const c01 = -(m10 * m22 - m12 * m20);
    const c02 = m10 * m21 - m11 * m20;
    const c10 = -(m01 * m22 - m02 * m21);
    const c11 = m00 * m22 - m02 * m20;
    const c12 = -(m00 * m21 - m01 * m20);
    const c20 = m01 * m12 - m02 * m11;
    const c21 = -(m00 * m12 - m02 * m10);
    const c22 = m00 * m11 - m01 * m10;

    const det = m00 * c00 + m01 * c01 + m02 * c02;
    const inv = Math.abs(det) > 1e-12 ? 1 / det : 0;

    // Colonnes de la matrice cofacteur / det.
    const o = out || new Array(9);
    o[0] = c00 * inv; o[1] = c10 * inv; o[2] = c20 * inv;
    o[3] = c01 * inv; o[4] = c11 * inv; o[5] = c21 * inv;
    o[6] = c02 * inv; o[7] = c12 * inv; o[8] = c22 * inv;
    return o;
  };

  M.transformPoint = function (m, p) {
    return [
      m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
    ];
  };

  global.M = M;
})(window);
