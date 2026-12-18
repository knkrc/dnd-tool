// Dice geometry and the dice the tray draws: pure math, no DOM, so tests can run it.

export type Vec = [number, number, number];
export type Mat = [Vec, Vec, Vec];

const PHI = (1 + Math.sqrt(5)) / 2;
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec): Vec => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
export const apply = (m: Mat, v: Vec): Vec => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const column = (m: Mat, j: number): Vec => [m[0][j] ?? 0, m[1][j] ?? 0, m[2][j] ?? 0];
export const mul = (a: Mat, b: Mat): Mat => {
  const c0 = column(b, 0);
  const c1 = column(b, 1);
  const c2 = column(b, 2);
  const row = (r: Vec): Vec => [dot(r, c0), dot(r, c1), dot(r, c2)];
  return [row(a[0]), row(a[1]), row(a[2])];
};
export function rotation(axis: Vec, angle: number): Mat {
  const [x, y, z] = unit(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    [c + x * x * t, x * y * t - z * s, x * z * t + y * s],
    [y * x * t + z * s, c + y * y * t, y * z * t - x * s],
    [z * x * t - y * s, z * y * t + x * s, c + z * z * t],
  ];
}

export interface Face {
  normal: Vec;
  vertices: Vec[];
  center: Vec;
  up: Vec;
  right: Vec;
  value: number;
  /** d4: the number printed near each corner (the value of that corner). */
  corners?: Array<{ at: Vec; value: number }>;
}

export interface Shape {
  faces: Face[];
  /** The die's orientation with this result on top, before the camera tilt. */
  frame: (value: number) => Mat;
  fontSize: number;
}

/** The faces of a convex solid: for each normal, the vertices that lie furthest along it. */
function facesAround(vertices: Vec[], normals: Vec[], upToEdge: boolean): Face[] {
  return normals.map((n0) => {
    const normal = unit(n0);
    const reach = Math.max(...vertices.map((v) => dot(v, normal)));
    const ring = vertices.filter((v) => dot(v, normal) > reach - 1e-6);
    const center = scale(ring.reduce(add, [0, 0, 0]), 1 / ring.length);
    const a = unit(sub(ring[0] ?? center, center));
    const b = cross(normal, a);
    const angle = (v: Vec) => Math.atan2(dot(sub(v, center), b), dot(sub(v, center), a));
    ring.sort((p, q) => angle(p) - angle(q));
    const first = ring[0] ?? center;
    const second = ring[1] ?? center;
    const towards = upToEdge ? scale(add(first, second), 0.5) : first;
    const up = unit(sub(towards, center));
    return { normal, vertices: ring, center, up, right: cross(up, normal), value: 0 };
  });
}

/** Numbers faces 1..n so that opposite faces add up to n + 1, as on real dice. */
function numberFaces(faces: Face[]): Face[] {
  let next = 1;
  for (const face of faces) {
    if (face.value !== 0) continue;
    const opposite = faces.find((other) => dot(other.normal, face.normal) < -0.999);
    face.value = next;
    if (opposite) opposite.value = faces.length + 1 - next;
    next += 1;
  }
  return faces;
}

const faceFrame = (faces: Face[]) => (value: number): Mat => {
  const face = faces.find((f) => f.value === value) ?? faces[0];
  if (!face) return rotation([0, 0, 1], 0);
  return [face.right, face.up, face.normal];
};

const signs = [1, -1];
const cubeVertices: Vec[] = [];
for (const x of signs) for (const y of signs) for (const z of signs) cubeVertices.push([x, y, z]);
const icoVertices: Vec[] = [];
const dodecaVertices: Vec[] = [...cubeVertices];
for (const a of signs) {
  for (const b of signs) {
    icoVertices.push([0, a, b * PHI], [a, b * PHI, 0], [a * PHI, 0, b]);
    dodecaVertices.push([0, a * PHI, b / PHI], [a / PHI, 0, b * PHI], [a * PHI, b / PHI, 0]);
  }
}
const axes: Vec[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function d4(): Shape {
  const vertices: Vec[] = [unit([1, 1, 1]), unit([1, -1, -1]), unit([-1, 1, -1]), unit([-1, -1, 1])];
  const faces = facesAround(vertices, vertices.map((v) => scale(v, -1)), false).map((face) => ({
    ...face,
    corners: face.vertices.map((v) => ({
      at: add(face.center, scale(sub(v, face.center), 0.52)),
      value: vertices.findIndex((w) => dot(w, v) > 0.999) + 1,
    })),
  }));
  return {
    faces,
    fontSize: 40,
    // The result is the number at the top corner, so that corner points up.
    frame: (value) => {
      const top = vertices[value - 1] ?? vertices[0]!;
      const other = vertices[value % 4] ?? vertices[1]!;
      const up = unit(sub(other, scale(top, dot(other, top))));
      return [cross(up, top), up, top];
    },
  };
}

function polyhedron(vertices: Vec[], normals: Vec[], fontSize: number, upToEdge = false): Shape {
  const faces = numberFaces(facesAround(vertices.map(unit), normals, upToEdge));
  return { faces, fontSize, frame: faceFrame(faces) };
}

/** Pentagonal trapezohedron: ten kites between two apexes. */
function d10(): Shape {
  const h = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5));
  const top: Vec = [0, 0, 1];
  const bottom: Vec = [0, 0, -1];
  const ring: Vec[] = [];
  for (let k = 0; k < 10; k++) {
    const angle = (k * Math.PI) / 5;
    ring.push([Math.cos(angle), Math.sin(angle), k % 2 === 0 ? h : -h]);
  }
  const at = (k: number): Vec => ring[k % 10]!;
  const kites: Vec[][] = [];
  for (let i = 0; i < 5; i++) {
    kites.push([top, at(2 * i), at(2 * i + 1), at(2 * i + 2)]);
    kites.push([bottom, at(2 * i + 3), at(2 * i + 2), at(2 * i + 1)]);
  }
  const faces = kites.map((vertices) => {
    const center = scale(vertices.reduce(add, [0, 0, 0]), 1 / 4);
    let normal = unit(cross(sub(vertices[1]!, vertices[0]!), sub(vertices[3]!, vertices[0]!)));
    if (dot(normal, center) < 0) normal = scale(normal, -1);
    const apex = vertices[0]!;
    const toApex = sub(apex, center);
    const up = unit(sub(toApex, scale(normal, dot(toApex, normal))));
    return { normal, vertices, center, up, right: cross(up, normal), value: 0 };
  });
  numberFaces(faces);
  return { faces, fontSize: 34, frame: faceFrame(faces) };
}

export type Kind = "d4" | "d6" | "d8" | "d10" | "d12" | "d20" | "tens" | "units" | "token";

const SHAPES: Partial<Record<Kind, Shape>> = {};
export function shapeOf(kind: Kind): Shape | undefined {
  if (kind === "token") return undefined;
  const key: Kind = kind === "tens" || kind === "units" ? "d10" : kind;
  SHAPES[key] ??=
    key === "d4"
      ? d4()
      : key === "d6"
        ? polyhedron(cubeVertices, axes, 0, true)
        : key === "d8"
          ? polyhedron(axes, cubeVertices, 52)
          : key === "d10"
            ? d10()
            : key === "d12"
              ? polyhedron(dodecaVertices, icoVertices, 48)
              : polyhedron(icoVertices, dodecaVertices, 36);
  return SHAPES[key];
}

export const PIPS: Record<number, Array<[number, number]>> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** A die as the tray shows it. value null: resting before the throw. */
export interface TrayDie {
  sides: number;
  value: number | null;
  kept: boolean;
  group: number;
  mark?: "natural20" | "natural1";
}

export interface Physical {
  kind: Kind;
  /** The face (or d4 corner) that ends on top; for a token, the number shown. */
  face: number;
  kept: boolean;
  group: number;
  mark?: "natural20" | "natural1" | undefined;
}

const STANDARD: Record<number, Kind> = { 4: "d4", 6: "d6", 8: "d8", 10: "d10", 12: "d12", 20: "d20" };

function randomFace(sides: number): number {
  return 1 + Math.floor(Math.random() * sides);
}

/** d100 is a tens die and a units die; dice without a solid become tokens. */
export function physical(dice: TrayDie[]): Physical[] {
  return dice.flatMap((die): Physical[] => {
    const base = { kept: die.kept, group: die.group, mark: die.mark };
    if (die.sides === 100) {
      const value = die.value ?? randomFace(100);
      const tens = Math.floor((value % 100) / 10);
      const units = value % 10;
      return [
        { ...base, kind: "tens", face: tens === 0 ? 10 : tens },
        { ...base, kind: "units", face: units === 0 ? 10 : units },
      ];
    }
    const kind = STANDARD[die.sides] ?? "token";
    return [{ ...base, kind, face: die.value ?? randomFace(kind === "token" ? die.sides : die.sides) }];
  });
}

export function labelOf(kind: Kind, value: number): string {
  if (kind === "tens") return String((value % 10) * 10).padStart(2, "0");
  if (kind === "units") return String(value % 10);
  return String(value);
}

