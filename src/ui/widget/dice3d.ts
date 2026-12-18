// Draws polyhedral dice on a canvas and throws them so that they land on given
// faces. Only a picture: the values always come from the engine.
import {
  add,
  apply,
  cross,
  dot,
  labelOf,
  mul,
  physical,
  PIPS,
  rotation,
  scale,
  shapeOf,
  sub,
  unit,
  type Kind,
  type Mat,
  type Physical,
  type TrayDie,
  type Vec,
} from "./geometry.js";

export type { TrayDie } from "./geometry.js";

const COLORS: Record<Kind, { body: Vec; ink: string }> = {
  d4: { body: [186, 117, 23], ink: "#ffffff" },
  d6: { body: [241, 239, 232], ink: "#2c2c2a" },
  d8: { body: [24, 95, 165], ink: "#ffffff" },
  d10: { body: [15, 110, 86], ink: "#ffffff" },
  d12: { body: [83, 74, 183], ink: "#ffffff" },
  d20: { body: [163, 45, 45], ink: "#ffffff" },
  tens: { body: [15, 110, 86], ink: "#ffffff" },
  units: { body: [29, 158, 117], ink: "#ffffff" },
  token: { body: [94, 94, 94], ink: "#ffffff" },
};

interface Placed extends Physical {
  x: number;
  y: number;
  size: number;
  /** Final orientation. */
  pose: Mat;
  start: number;
  duration: number;
  fromX: number;
  spinA: Vec;
  turnA: number;
  spinB: Vec;
  turnB: number;
}

// How far the result face leans back from the viewer: enough to look solid, little enough to read it.
const TILT = 0.22;
const CAMERA: Mat = [
  [1, 0, 0],
  [0, Math.cos(TILT), Math.sin(TILT)],
  [0, -Math.sin(TILT), Math.cos(TILT)],
];
const VIEW: Vec = [0, Math.sin(TILT), Math.cos(TILT)];
const LIGHT = unit([-0.45, 0.7, 0.6]);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export class DiceCanvas {
  private readonly ctx: CanvasRenderingContext2D;
  private placed: Placed[] = [];
  private frameId = 0;
  private landed = true;
  private width = 0;
  private height = 0;
  private readonly reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  private font = "system-ui, sans-serif";

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available.");
    this.ctx = ctx;
    this.font = getComputedStyle(document.body).fontFamily || this.font;
  }

  /** Dice resting on the tray before the throw; room is extra height below them, for the button. */
  idle(dice: TrayDie[], room = 0): void {
    this.place(dice, "idle", room);
    this.landed = true;
    this.paint(performance.now());
  }

  /** Throws the dice; resolves when the last one has landed. */
  throw(dice: TrayDie[]): Promise<void> {
    this.place(dice, "throw");
    this.landed = false;
    cancelAnimationFrame(this.frameId);
    return new Promise((resolve) => {
      const step = (now: number) => {
        const done = this.paint(now);
        if (done) {
          this.landed = true;
          this.paint(now);
          resolve();
        } else {
          this.frameId = requestAnimationFrame(step);
        }
      };
      this.frameId = requestAnimationFrame(step);
    });
  }

  /** The dice as they landed, without the throw. */
  show(dice: TrayDie[]): void {
    this.place(dice, "show");
    this.landed = true;
    this.paint(performance.now());
  }

  private place(dice: TrayDie[], mode: "idle" | "throw" | "show", room = 0): void {
    const items = physical(dice);
    const width = this.canvas.parentElement?.clientWidth || 600;
    const n = items.length;
    const size = n <= 2 ? 42 : n <= 4 ? 36 : n <= 8 ? 29 : n <= 16 ? 23 : 18;
    const slot = size * 2.65;
    const groupGap = size * 1.3;
    const rows: Array<Array<{ item: Physical; x: number }>> = [[]];
    let x = 0;
    let lastGroup = items[0]?.group ?? 0;
    for (const item of items) {
      let row = rows[rows.length - 1]!;
      if (item.group !== lastGroup && row.length > 0) x += groupGap;
      if (row.length > 0 && x + slot > width - 16) {
        row = [];
        rows.push(row);
        x = 0;
      }
      row.push({ item, x });
      x += slot;
      lastGroup = item.group;
    }
    const rowHeight = size * 2.9;
    this.width = width;
    const content = rows.length * rowHeight;
    this.height = Math.max(150, content + size * 0.9) + room;
    // Center the rows in the space above the room left for the button.
    const top = (this.height - room - content) / 2;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.canvas.style.height = `${this.height}px`;

    const now = performance.now();
    const groupEnds = new Map<number, number>();
    let groupStart = now;
    let currentGroup = items[0]?.group ?? 0;
    let indexInGroup = 0;
    this.placed = [];
    rows.forEach((row, r) => {
      const rowWidth = (row.at(-1)?.x ?? 0) + slot;
      const offset = (width - rowWidth) / 2 + slot / 2;
      for (const { item, x: rx } of row) {
        if (item.group !== currentGroup) {
          groupStart = (groupEnds.get(currentGroup) ?? now) + 250;
          currentGroup = item.group;
          indexInGroup = 0;
        }
        const duration = this.reduced ? 350 : 1250 + indexInGroup * 70;
        indexInGroup += 1;
        groupEnds.set(item.group, Math.max(groupEnds.get(item.group) ?? 0, groupStart + duration));
        const shape = shapeOf(item.kind);
        const spinOnTable = rotation(VIEW, (Math.random() - 0.5) * 0.6);
        const pose = shape ? mul(spinOnTable, mul(CAMERA, shape.frame(item.face))) : rotation(VIEW, 0);
        this.placed.push({
          ...item,
          x: offset + rx,
          y: top + r * rowHeight + rowHeight / 2 - size * 0.15,
          size,
          // Resting dice lean a little, so the tray doesn't look like a result before the throw.
          pose: mode === "idle" ? mul(rotation([0.3, 1, 0.2], 0.3), pose) : pose,
          start: groupStart,
          duration,
          fromX: -size * 2 - Math.random() * 60,
          spinA: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5],
          turnA: this.reduced ? 0.6 : (5 + Math.random() * 3) * Math.PI,
          spinB: [Math.random(), Math.random() - 0.5, 0.3],
          turnB: this.reduced ? 0 : (1 + Math.random()) * Math.PI,
        });
      }
    });
    if (mode !== "throw") for (const item of this.placed) item.start = now - item.duration;
  }

  /** Draws one frame; true when every die has landed. */
  private paint(now: number): boolean {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    let done = true;
    for (const die of this.placed) {
      const t = Math.min(1, Math.max(0, (now - die.start) / die.duration));
      if (t < 1) done = false;
      const e = easeOut(t);
      const spin = 1 - e;
      const pose = spin === 0 ? die.pose : mul(die.pose, mul(rotation(die.spinA, die.turnA * spin), rotation(die.spinB, die.turnB * spin)));
      const bounce = this.reduced ? 0 : 90 * Math.pow(1 - t, 2) * Math.abs(Math.cos(t * Math.PI * 2.6));
      const x = die.fromX + (die.x - die.fromX) * e;
      const y = die.y - bounce;
      if (now < die.start) continue;
      ctx.globalAlpha = 0.16 * (1 - Math.min(1, bounce / 160));
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.ellipse(x, die.y + die.size * 0.98, die.size * (0.95 - bounce / 500), die.size * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      const faded = this.landed && !die.kept;
      this.drawDie(die, pose, x, y, faded ? 0.32 : 1);
      if (this.landed && die.kept && die.mark) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = die.mark === "natural20" ? "#EF9F27" : "#E24B4A";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, die.size * 1.32, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    return done;
  }

  private project(p: Vec, x: number, y: number, size: number): [number, number] {
    const k = 7 / (7 - p[2]);
    return [x + p[0] * size * k, y - p[1] * size * k];
  }

  private drawDie(die: Placed, pose: Mat, x: number, y: number, alpha: number): void {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    const color = COLORS[die.kind];
    const shape = shapeOf(die.kind);
    if (!shape) {
      this.drawToken(die, pose, x, y, alpha);
      return;
    }
    const visible = shape.faces
      .map((face) => ({ face, normal: apply(pose, face.normal) }))
      .filter((entry) => entry.normal[2] > 0.01)
      .sort((a, b) => a.normal[2] - b.normal[2]);
    for (const { face, normal } of visible) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      face.vertices.forEach((v, i) => {
        const [px, py] = this.project(apply(pose, v), x, y, die.size);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      const light = 0.5 + 0.62 * Math.max(0, dot(normal, LIGHT));
      ctx.fillStyle = `rgb(${color.body.map((c) => Math.min(255, Math.round(c * light))).join(",")})`;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();
      if (normal[2] < 0.25) continue;
      ctx.globalAlpha = alpha * Math.min(1, (normal[2] - 0.25) * 3);
      ctx.fillStyle = color.ink;
      if (face.corners) {
        for (const corner of face.corners) {
          const up = unit(sub(corner.at, face.center));
          this.inFace(corner.at, cross(up, face.normal), up, pose, x, y, die.size);
          this.text(String(corner.value), shape.fontSize, false);
        }
      } else {
        this.inFace(face.center, face.right, face.up, pose, x, y, die.size);
        if (die.kind === "d6") {
          for (const [px, py] of PIPS[face.value] ?? []) {
            ctx.beginPath();
            ctx.arc(px * 30, py * 30, 8.5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const label = labelOf(die.kind, face.value);
          this.text(label, label.length > 1 && die.kind !== "d20" ? shape.fontSize * 0.85 : shape.fontSize, die.kind !== "d8");
        }
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  /** Maps 1 unit to 0.01 of the die's size on the given face, so text and pips lie on it. */
  private inFace(at: Vec, right: Vec, up: Vec, pose: Mat, x: number, y: number, size: number): void {
    const dpr = window.devicePixelRatio || 1;
    const center = apply(pose, at);
    const [ox, oy] = this.project(center, x, y, size);
    const [rx, ry] = this.project(add(center, scale(apply(pose, right), 0.01)), x, y, size);
    const [ux, uy] = this.project(add(center, scale(apply(pose, up), 0.01)), x, y, size);
    this.ctx.setTransform(dpr * (rx - ox), dpr * (ry - oy), -dpr * (ux - ox), -dpr * (uy - oy), dpr * ox, dpr * oy);
  }

  private text(label: string, fontSize: number, underlineSixAndNine: boolean): void {
    const ctx = this.ctx;
    ctx.font = `600 ${fontSize}px ${this.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 0, 0);
    if (underlineSixAndNine && (label === "6" || label === "9")) {
      ctx.fillRect(-fontSize * 0.28, fontSize * 0.42, fontSize * 0.56, fontSize * 0.07);
    }
  }

  /** A die without a solid (d2, d3, d7...): a coin that spins and shows the number. */
  private drawToken(die: Placed, pose: Mat, x: number, y: number, alpha: number): void {
    const ctx = this.ctx;
    const facing = Math.abs(apply(pose, [0, 0, 1])[2]);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = `rgb(${COLORS.token.body.join(",")})`;
    ctx.beginPath();
    ctx.ellipse(x, y, die.size * Math.max(0.15, facing), die.size, 0, 0, Math.PI * 2);
    ctx.fill();
    if (facing > 0.6) {
      ctx.fillStyle = COLORS.token.ink;
      ctx.font = `600 ${Math.round(die.size * 0.8)}px ${this.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(die.face), x, y);
    }
    ctx.globalAlpha = 1;
  }
}
