'use strict';
// Geometry builder. Every vertex: position(3) normal(3) colour(3) material(1) aux(1).
// "aux" meaning depends on material: sway weight for plants, dirt weight for terrain,
// emissive strength for glowing bits.

const MAT = {
  VOID: 0, GRASS: 1, DIRT: 2, WATER: 3, BARK: 4, LEAF: 5, STONE: 6, FIRE: 7, SPARK: 8,
  CLOTH: 9, SKIN: 10, GLASS: 11, RUNE: 12, SHROOM: 13, LILY: 14, FUR: 15, METAL: 16, MOSS: 17,
  GHOST: 18, PAPER: 19, CLOUD: 20, ROOF: 21, WOOD: 22, GOLD: 23, FLOWER: 24, BRUSH: 25, SILK: 26, MARBLE: 27, PLANK: 28, EYE: 29,
  EMPTY: 255,
};
const STRIDE = 12;

class MeshBuilder {
  constructor() { this.v = []; this.stack = [M4.ident()]; }
  get m() { return this.stack[this.stack.length - 1]; }
  push(mat) { this.stack.push(M4.mul(this.m, mat)); return this; }
  pop() { this.stack.pop(); return this; }
  with(mat, fn) { this.push(mat); fn(); this.pop(); return this; }

  vert(p, n, c, mat, aux) {
    const P = M4.xform(this.m, p), N = V.norm(M4.xdir(this.m, n));
    this.v.push(P[0], P[1], P[2], N[0], N[1], N[2], c[0], c[1], c[2], mat, aux, 0);
  }
  // raw world-space vertex (no transform) - used by terrain
  rawVert(p, n, c, mat, aux, aux2 = 0) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], mat, aux, aux2); }

  tri(a, b, c, col, mat, aux = 0) {
    // flat normal computed in world space so non-uniform scales stay correct
    const A = M4.xform(this.m, a), B = M4.xform(this.m, b), C = M4.xform(this.m, c);
    const n = V.norm(V.cross(V.sub(B, A), V.sub(C, A)));
    const ca = typeof col === 'function' ? col(A) : col;
    const ax = typeof aux === 'function' ? aux : () => aux;
    this.rawVert(A, n, ca, mat, ax(A)); this.rawVert(B, n, ca, mat, ax(B)); this.rawVert(C, n, ca, mat, ax(C));
  }
  quad(a, b, c, d, col, mat, aux = 0) { this.tri(a, b, c, col, mat, aux); this.tri(a, c, d, col, mat, aux); }

  box(center, size, col, mat, aux = 0) {
    const [cx, cy, cz] = center, [sx, sy, sz] = size.map((s) => s / 2);
    const p = (x, y, z) => [cx + x * sx, cy + y * sy, cz + z * sz];
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), col, mat, aux);
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), col, mat, aux);
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), col, mat, aux);
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), col, mat, aux);
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), col, mat, aux);
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), col, mat, aux);
  }

  // Tapered cylinder / cone between two points with smooth side normals.
  tube(p0, p1, r0, r1, seg, col, mat, aux = 0, opts = {}) {
    const axis = V.sub(p1, p0), L = V.len(axis), d = V.norm(axis);
    const ref = Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
    const u = V.norm(V.cross(d, ref)), w = V.cross(d, u);
    const slope = (r0 - r1) / (L || 1);
    const ring = (t, r) => {
      const pts = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * TAU;
        const rad = V.add(V.mul(u, Math.cos(a)), V.mul(w, Math.sin(a)));
        pts.push({ p: V.add(V.lerp(p0, p1, t), V.mul(rad, r)), n: V.norm(V.add(rad, V.mul(d, slope))) });
      }
      return pts;
    };
    const rings = opts.rings || 1;
    const ax = typeof aux === 'function' ? aux : () => aux;
    let prev = ring(0, r0);
    for (let k = 1; k <= rings; k++) {
      const t = k / rings, cur = ring(t, lerp(r0, r1, t));
      for (let i = 0; i < seg; i++) {
        const a = prev[i], b = prev[i + 1], c = cur[i + 1], e = cur[i];
        const cc = typeof col === 'function' ? col(M4.xform(this.m, a.p)) : col;
        for (const q of [a, b, c, a, c, e]) {
          const P = M4.xform(this.m, q.p);
          this.rawVert(P, V.norm(M4.xdir(this.m, q.n)), cc, mat, ax(P));
        }
      }
      prev = cur;
    }
    if (opts.cap && r1 > 0) {
      const top = ring(1, r1);
      for (let i = 0; i < seg; i++) this.tri(p1, top[i + 1].p, top[i].p, col, mat, aux);
    }
  }

  // Lumpy faceted blob: a UV-sphere with noise displacement and flat shading.
  blob(center, radii, o = {}) {
    const lat = o.lat || 7, lon = o.lon || 10, amp = o.noise ?? 0.18, seed = o.seed || 0;
    const col = o.col || [0.5, 0.5, 0.5], mat = o.mat ?? MAT.STONE, aux = o.aux ?? 0;
    const pts = [];
    for (let i = 0; i <= lat; i++) {
      const row = [];
      const th = (i / lat) * Math.PI;
      for (let j = 0; j < lon; j++) {
        const ph = (j / lon) * TAU + (i % 2) * (Math.PI / lon);
        const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const disp = 1 + amp * (vnoise(n[0] * 2.1 + seed, n[2] * 2.1 + n[1] * 1.7 + seed * 3.1) - 0.5) * 2;
        let y = n[1];
        if (o.flatBottom && y < -0.3) y = -0.3 - (y + 0.3) * 0.15;
        row.push([center[0] + n[0] * radii[0] * disp, center[1] + y * radii[1] * disp, center[2] + n[2] * radii[2] * disp]);
      }
      pts.push(row);
    }
    for (let i = 0; i < lat; i++) for (let j = 0; j < lon; j++) {
      const j2 = (j + 1) % lon;
      const a = pts[i][j], b = pts[i][j2], c = pts[i + 1][j2], d = pts[i + 1][j];
      if (i > 0) this.tri(a, b, c, col, mat, aux);
      if (i < lat - 1) this.tri(a, c, d, col, mat, aux);
    }
  }

  // Heightfield terrain in world space with smooth normals.
  terrain(h, x0, x1, z0, z1, step, colFn, auxFn, matFn, aux2Fn) {
    const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
    const e = step * 0.5;
    const N = (x, z) => V.norm([h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)]);
    const P = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      P.push({ p: [x, h(x, z), z], n: N(x, z), c: colFn(x, z), a: auxFn(x, z), m: matFn ? matFn(x, z) : MAT.GRASS, b: aux2Fn ? aux2Fn(x, z) : 0 });
    }
    const at = (i, j) => P[j * (nx + 1) + i];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      for (const q of [a, d, c, a, c, b]) this.rawVert(q.p, q.n, q.c, q.m, q.a, q.b);
    }
  }

  build() { return new Float32Array(this.v); }
}
