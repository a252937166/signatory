/**
 * A two-dimensional lattice: every point i·b1 + j·b2 for integers i and j.
 *
 * The plates draw one as a sky. It is a schematic. An ML-DSA-65 key poses the same kind of
 * question (which lattice point is nearest, which vector is short) in thousands of dimensions.
 */
export interface Lattice {
  b1: readonly [number, number];
  b2: readonly [number, number];
  origin: readonly [number, number];
}

export interface LatticePoint {
  i: number;
  j: number;
  x: number;
  y: number;
}

/** A basis read off a key hash, so that every key has its own sky. `spacing` is |b1| in pixels. */
export function latticeFromSeed(seed: string, spacing: number, origin: readonly [number, number]): Lattice {
  const byte = (n: number) => parseInt(seed.slice(2 + n * 2, 4 + n * 2) || "80", 16) / 255;
  const tilt = (-9 + 18 * byte(0)) * (Math.PI / 180);
  const opening = (60 + 16 * byte(2)) * (Math.PI / 180);
  const ratio = 0.86 + 0.24 * byte(1);
  return {
    b1: [spacing * Math.cos(tilt), spacing * Math.sin(tilt)],
    b2: [spacing * ratio * Math.cos(tilt + opening), spacing * ratio * Math.sin(tilt + opening)],
    origin,
  };
}

export function pointAt(lattice: Lattice, i: number, j: number): LatticePoint {
  return {
    i,
    j,
    x: lattice.origin[0] + i * lattice.b1[0] + j * lattice.b2[0],
    y: lattice.origin[1] + i * lattice.b1[1] + j * lattice.b2[1],
  };
}

/** Real-valued lattice coordinates of a position. */
export function coordinatesOf(lattice: Lattice, x: number, y: number): [number, number] {
  const [a, c] = lattice.b1;
  const [b, d] = lattice.b2;
  const det = a * d - b * c;
  const px = x - lattice.origin[0];
  const py = y - lattice.origin[1];
  return [(px * d - py * b) / det, (py * a - px * c) / det];
}

/**
 * The lattice point nearest to (x, y). Rounding the coordinates is not always right for a skewed
 * basis, so the eight neighbours are checked too. In two dimensions that settles it.
 */
export function nearestPoint(lattice: Lattice, x: number, y: number): LatticePoint & { distance: number } {
  const [u, v] = coordinatesOf(lattice, x, y);
  let best: (LatticePoint & { distance: number }) | undefined;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const candidate = pointAt(lattice, Math.round(u) + di, Math.round(v) + dj);
      const distance = Math.hypot(candidate.x - x, candidate.y - y);
      if (!best || distance < best.distance) best = { ...candidate, distance };
    }
  }
  return best!;
}

/**
 * Magnitude class of a point: how many times both coordinates divide by two, capped at 3.
 * Points of 8Λ are the brightest, then 4Λ, 2Λ and the rest of Λ.
 */
export function magnitudeOf(i: number, j: number): 0 | 1 | 2 | 3 {
  if (i === 0 && j === 0) return 3;
  let m = 0;
  let a = Math.abs(i);
  let b = Math.abs(j);
  while (m < 3 && a % 2 === 0 && b % 2 === 0) {
    a /= 2;
    b /= 2;
    m++;
  }
  return m as 0 | 1 | 2 | 3;
}

/** Every lattice point inside a rectangle, with a margin so that edge points are not clipped. */
export function pointsWithin(lattice: Lattice, width: number, height: number, margin = 12): LatticePoint[] {
  const corners = [
    coordinatesOf(lattice, -margin, -margin),
    coordinatesOf(lattice, width + margin, -margin),
    coordinatesOf(lattice, -margin, height + margin),
    coordinatesOf(lattice, width + margin, height + margin),
  ];
  const us = corners.map((c) => c[0]);
  const vs = corners.map((c) => c[1]);
  const points: LatticePoint[] = [];
  for (let i = Math.floor(Math.min(...us)); i <= Math.ceil(Math.max(...us)); i++) {
    for (let j = Math.floor(Math.min(...vs)); j <= Math.ceil(Math.max(...vs)); j++) {
      const p = pointAt(lattice, i, j);
      if (p.x >= -margin && p.x <= width + margin && p.y >= -margin && p.y <= height + margin) points.push(p);
    }
  }
  return points;
}

/** The lattice point of 8Λ nearest to a position: where a first-magnitude object sits. */
export function brightPointNear(lattice: Lattice, x: number, y: number): LatticePoint {
  const [u, v] = coordinatesOf(lattice, x, y);
  let best: LatticePoint | undefined;
  let bestDistance = Infinity;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const candidate = pointAt(lattice, (Math.round(u / 8) + di) * 8, (Math.round(v / 8) + dj) * 8);
      const distance = Math.hypot(candidate.x - x, candidate.y - y);
      if (distance < bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    }
  }
  return best!;
}

/**
 * The cell of a lattice point: the region of the plane nearer to that point than to any other
 * (its Voronoi cell), as a polygon around the origin. Every point of a lattice has the same cell,
 * so asking "which point is nearest?" is asking "whose cell am I in?".
 */
export function cellOf(lattice: Lattice): Array<[number, number]> {
  const [ax, ay] = lattice.b1;
  const [bx, by] = lattice.b2;
  const far = 4 * Math.max(Math.hypot(ax, ay), Math.hypot(bx, by));
  let polygon: Array<[number, number]> = [
    [-far, -far],
    [far, -far],
    [far, far],
    [-far, far],
  ];
  // Cut the square down with the perpendicular bisector towards each nearby point.
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      if (i === 0 && j === 0) continue;
      const vx = i * ax + j * bx;
      const vy = i * ay + j * by;
      const limit = (vx * vx + vy * vy) / 2;
      const next: Array<[number, number]> = [];
      for (let k = 0; k < polygon.length; k++) {
        const a = polygon[k]!;
        const b = polygon[(k + 1) % polygon.length]!;
        const da = a[0] * vx + a[1] * vy - limit;
        const db = b[0] * vx + b[1] * vy - limit;
        if (da <= 0) next.push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
          const s = da / (da - db);
          next.push([a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])]);
        }
      }
      polygon = next;
    }
  }
  return polygon;
}
