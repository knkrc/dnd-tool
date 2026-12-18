import { describe, expect, it } from "vitest";
import { apply, dot, labelOf, physical, shapeOf, type Kind, type Shape } from "../src/ui/widget/geometry.js";

const solids: Array<[Kind, number, number]> = [
  ["d4", 4, 3],
  ["d6", 6, 4],
  ["d8", 8, 3],
  ["d10", 10, 4],
  ["d12", 12, 5],
  ["d20", 20, 3],
];

function solid(kind: Kind): Shape {
  const shape = shapeOf(kind);
  if (shape === undefined) throw new Error(`${kind} has no solid`);
  return shape;
}

describe("dice solids", () => {
  it.each(solids)("%s has %i flat faces with %i corners each, facing outward", (kind, faces, corners) => {
    const shape = solid(kind);
    expect(shape.faces).toHaveLength(faces);
    for (const face of shape.faces) {
      expect(face.vertices).toHaveLength(corners);
      const reach = dot(face.vertices[0] ?? face.center, face.normal);
      for (const vertex of face.vertices) expect(dot(vertex, face.normal)).toBeCloseTo(reach, 9);
      expect(dot(face.center, face.normal)).toBeGreaterThan(0);
      expect(dot(face.up, face.normal)).toBeCloseTo(0, 9);
      expect(dot(face.right, face.normal)).toBeCloseTo(0, 9);
    }
  });

  it.each(solids.filter(([kind]) => kind !== "d4"))(
    "%s numbers its faces 1 to n, and opposite faces add up to n + 1",
    (kind, faces) => {
      const shape = solid(kind);
      const values = shape.faces.map((face) => face.value).sort((a, b) => a - b);
      expect(values).toEqual(Array.from({ length: faces }, (_, index) => index + 1));
      for (const face of shape.faces) {
        const opposite = shape.faces.find((other) => dot(other.normal, face.normal) < -0.999);
        expect((opposite?.value ?? 0) + face.value).toBe(faces + 1);
      }
    },
  );

  it.each(solids.filter(([kind]) => kind !== "d4"))("%s can land with any result on top", (kind, faces) => {
    const shape = solid(kind);
    for (let value = 1; value <= faces; value++) {
      const frame = shape.frame(value);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) expect(dot(frame[i]!, frame[j]!)).toBeCloseTo(i === j ? 1 : 0, 9);
      }
      const face = shape.faces.find((candidate) => candidate.value === value);
      const top = apply(frame, face?.normal ?? [0, 0, 0]);
      expect(top[0]).toBeCloseTo(0, 9);
      expect(top[1]).toBeCloseTo(0, 9);
      expect(top[2]).toBeCloseTo(1, 9);
    }
  });

  it("reads a d4 at its top corner, the same number on all three faces around it", () => {
    const shape = solid("d4");
    for (const face of shape.faces) {
      const values = face.corners?.map((corner) => corner.value) ?? [];
      expect(new Set(values).size).toBe(3);
      face.vertices.forEach((vertex, index) => {
        const value = face.corners?.[index]?.value ?? 0;
        const top = apply(shape.frame(value), vertex);
        expect(top[2]).toBeCloseTo(1, 9);
      });
    }
  });
});

describe("dice on the tray", () => {
  it("throws d100 as a tens die and a units die", () => {
    const faces = (value: number) =>
      physical([{ sides: 100, value, kept: true, group: 0 }]).map((die) => labelOf(die.kind, die.face));
    expect(faces(37)).toEqual(["30", "7"]);
    expect(faces(40)).toEqual(["40", "0"]);
    expect(faces(5)).toEqual(["00", "5"]);
    expect(faces(100)).toEqual(["00", "0"]);
  });

  it("shows a d10's ten as 10 and dice without a solid as tokens", () => {
    expect(labelOf("d10", 10)).toBe("10");
    expect(physical([{ sides: 3, value: 2, kept: true, group: 0 }])).toMatchObject([{ kind: "token", face: 2 }]);
  });
});
