// Y runs down the shirt, Z points out of the chest. The panels share
// their boundary curves, leaving the neck, cuffs and waist open.
type Point = { x: number; y: number; z: number; shade: number };
type Vertex = Point & { nx: number; ny: number; nz: number };
type Panel = {
  vertices: Vertex[];
  triangles: number[];
  face: number;
  printable: boolean;
};
const { sin, cos, PI, abs, sqrt, exp, hypot } = Math;
const bell = (x: number) => exp(-x * x);
const range = (n: number, start = 0, end = 1) =>
  Array.from({ length: n + 1 }, (_, i) => start + ((end - start) * i) / n);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function panel(
  cols: number[],
  rows: number[],
  surface: (s: number, t: number) => Point,
  face: number,
  printable = false,
): Panel {
  const vertices: Vertex[] = [];
  const triangles: number[] = [];
  const w = cols.length;
  for (const t of rows)
    for (const s of cols)
      vertices.push({ ...surface(s, t), nx: 0, ny: 0, nz: 0 });
  for (let i = 0; i < vertices.length; i++) {
    const x = i % w;
    const a = vertices[x === 0 ? i : i - 1],
      b = vertices[x === w - 1 ? i : i + 1];
    const c = vertices[i < w ? i : i - w],
      d = vertices[i + w >= vertices.length ? i : i + w];
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z;
    const vx = d.x - c.x,
      vy = d.y - c.y,
      vz = d.z - c.z;
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const scale = face / (hypot(nx, ny, nz) || 1);
    const v = vertices[i];
    v.nx = nx * scale;
    v.ny = ny * scale;
    v.nz = nz * scale;
    if (x && i >= w) triangles.push(i - w - 1, i - w, i - 1, i - 1, i - w, i);
  }
  return { vertices, triangles, face, printable };
}

// The front neck dips further than the back. At the shoulder seam both
// halves meet, then separate again around the arm opening.
function shoulder(s: number, f: number): Point {
  if (abs(s) > 0.4) {
    const d = (abs(s) - 0.4) / 0.6;
    return {
      x: Math.sign(s) * (0.405 + 0.566 * d),
      y: -1.47 + 0.34 * d ** 1.3,
      z: 0,
      shade: 0.9,
    };
  }
  const a = (s * PI) / 0.8,
    depth = Math.max(0, cos(a));
  return {
    x: 0.405 * sin(a),
    y: -1.47 + (f > 0 ? 0.264 : 0.065) * depth ** 1.15,
    z: f * 0.332 * depth,
    shade: 1,
  };
}
function collar(s: number, t: number, f: number): Point {
  const p = shoulder(s, f),
    a = (s * PI) / 0.8;
  const rise = sin(t * PI) * 0.009;
  return {
    x: p.x - (0.079 * t + rise) * sin(a),
    y: p.y - t * (0.049 + (f > 0 ? 0.043 : 0.021) * cos(a)) - rise,
    z: p.z + f * (rise - 0.022 * t) * cos(a),
    shade: 0.98 - 0.08 * bell((t - 0.06) * 30),
  };
}

function body(s: number, t: number, f: number): Point {
  const side = abs(s);
  const edge = sin((s * PI) / 2);
  const around = Math.max(0, cos((s * PI) / 2));
  const top = shoulder(s, f);
  // t=1 is the underarm ring. The wider hem hangs slightly lower in the middle.
  const u = Math.min(1, t),
    v = Math.max(0, t - 1);
  const width = 0.74 - 0.035 * sin(v * PI) + 0.048 * v * v;
  const x = mix(top.x, edge * width, u);
  const hem =
    1.504 -
    0.145 * (1 - around ** 0.94) +
    0.009 * sin(7 * x + 1) +
    0.005 * cos(13 * x);
  const y = mix(top.y, mix(-0.357, hem, v), u);
  const curve = sqrt(Math.max(0, u * (2 - u)));
  const chest = 0.395 + 0.055 * bell((y + 0.695) * 2.95) + 0.02 * v;
  const neck = mix(abs(top.z), 0.322 * bell(s * 3.2), 1 - bell(12 * u));
  let depth = mix(neck, chest * around ** 0.8, curve);
  depth += 0.283 * sin(PI * u) ** 0.83 * side ** (2 + 1.9 * u);
  // Shallow folds hang from the sides, leaving the printable chest smooth.
  const fold =
    bell((x + 0.48 - 0.18 * y) * 10) * bell((y - 0.12) * 1.5) +
    bell((x - 0.295 - 0.032 * y) * 14) * bell((y - 0.7) * 1.7) +
    0.72 * bell((x - 0.53 - 0.1 * y) * 12) * bell((y - 0.55) * 1.5);
  depth +=
    (0.036 * fold + 0.009 * sin(12 * x + y * 2) * v) * around ** 0.55 * curve;
  const shade =
    1 -
    0.16 * side ** 2 * bell((t - 1.06) * 3.4) -
    0.033 * bell((y + 0.14) * 3) -
    0.038 * bell((v - 0.993) * 200) -
    0.045 * bell((t - 0.01) * 88) * (1 - side);
  return { x, y, z: f * depth, shade };
}

function sleeve(s: number, t: number, f: number, sign: number): Point {
  const p = body(sign, s, f);
  const a = PI * s;
  const across = Math.max(0, sin(a));
  const x =
    mix(p.x, sign * (1.02 + 0.221 * cos(a)), t) +
    sign * 0.023 * sin(t * PI) * cos(a);
  const y =
    mix(p.y, -0.103 - 0.056 * cos(a) + 0.022 * across, t) - 0.019 * sin(t * PI);
  const fold =
    0.032 * bell((s - 0.85 + t * 0.8) * 10) * bell((t - 0.18) * 4) +
    0.028 * bell((s - 0.02 - t * 0.42) * 10) * bell((t - 0.68) * 4);
  const z =
    mix(p.z, f * 0.237 * across, t) +
    f * (0.027 * sin(t * PI) * across + fold * across * (1 - bell(18 * t)));
  return {
    x,
    y,
    z,
    shade: 1 - 0.105 * s ** 4 - 0.083 * bell((t - 0.02) * 12) * across,
  };
}

function buildShirt() {
  const panels: Panel[] = [];
  for (const f of [1, -1]) {
    const rows = [
      0,
      0.008,
      0.015,
      0.023,
      ...range(30, 0.035, 1),
      ...range(45, 1.02, 1.93),
      1.945,
      1.95,
      1.953,
      1.956,
      1.959,
      1.962,
      1.965,
      1.98,
      1.993,
      2,
    ];
    panels.push(
      panel(range(90, -1, 1), rows, (s, t) => body(s, t, f), f, true),
    );
    panels.push(
      panel(
        range(192, -0.4, 0.4),
        [0, 0.035, 0.06, 0.09, 0.35, 0.68, 0.94, 1],
        (s, t) => collar(s, t, f),
        -f,
      ),
    );
    for (const sign of [-1, 1]) {
      const out = [
        0,
        0.021,
        0.036,
        0.055,
        ...range(32, 0.08, 0.88),
        0.89,
        0.897,
        0.904,
        0.91,
        0.917,
        0.924,
        0.97,
        1,
      ];
      panels.push(
        panel(
          out,
          rows.filter((t) => t <= 1),
          (t, s) => sleeve(s, t, f, sign),
          sign * f,
        ),
      );
    }
  }
  return panels;
}
let mesh: Panel[] | undefined;
export function shirtMesh() {
  return (mesh ??= buildShirt());
}
