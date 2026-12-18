// The result card under the dice, and the line the player sends to Claude.
import type { DiceDisplay, DisplayGroup } from "../display-types.js";
import type { Strings } from "./i18n.js";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function signed(value: number): string {
  return value < 0 ? `- ${-value}` : `+ ${value}`;
}

function outcome(group: DisplayGroup, t: Strings): { text: string; good: boolean } | null {
  if (group.total === null) return { text: t.automaticFailure, good: false };
  if (group.success === undefined || group.success === null) return null;
  if (group.kind === "attack") {
    if (group.critical) return { text: t.critical, good: true };
    return { text: group.success ? t.hit : t.miss, good: group.success };
  }
  return { text: group.success ? t.success : t.failure, good: group.success };
}

/** Natural 20 or natural 1 on the d20 that decided the roll. */
function natural(group: DisplayGroup): 20 | 1 | null {
  if (group.natural === 20 || group.natural === 1) return group.natural;
  return null;
}

export function renderCard(root: HTMLElement, display: DiceDisplay, t: Strings): void {
  root.replaceChildren();
  const badges = el("div", "badges");
  if (display.mode !== "normal") {
    badges.append(el("span", "badge", display.mode === "advantage" ? t.advantage : t.disadvantage));
  }
  const decisive = display.groups[0];
  const nat = decisive ? natural(decisive) : null;
  if (nat === 20) badges.append(el("span", "badge good", t.natural20));
  if (nat === 1) badges.append(el("span", "badge bad", t.natural1));
  if (badges.childElementCount > 0) root.append(badges);

  display.groups.forEach((group, index) => {
    const row = el("div", index === 0 ? "group main" : "group");
    const head = el("div", "group-head");
    head.append(el("span", "group-kind", t.groups[group.kind]));
    if (group.note) head.append(el("span", "group-note", group.note));
    const line = el("div", "group-line");
    line.append(el("span", "total", group.total === null ? "-" : String(group.total)));
    if (group.target) line.append(el("span", "target", `${group.target.kind === "dc" ? "DC" : "AC"} ${group.target.value}`));
    const verdict = outcome(group, t);
    if (verdict) line.append(el("span", verdict.good ? "badge good" : "badge bad", verdict.text));
    const chips = el("div", "chips");
    for (const die of group.dice) {
      const chip = el("span", die.kept ? "chip" : "chip dropped", `${die.sign < 0 ? "-" : ""}d${die.sides} ${die.value}`);
      chips.append(chip);
    }
    if (group.modifier !== 0) chips.append(el("span", "chip modifier", signed(group.modifier)));
    if (group.breakdown) chips.append(el("span", "chip formula", group.breakdown));
    row.append(head, line, chips);
    root.append(row);
  });

  if (display.deathSaves) {
    const saves = display.deathSaves;
    const text = saves.dead ? t.dead : saves.stable ? t.stable : t.deathSaves(saves.successes, saves.failures);
    root.append(el("p", "saves", text));
  }
}

/** One line for the chat, in the player's language: "Stealth 22 (2d20kh1 [17, (11)] + 5), DC 15: Success". */
export function summaryLine(display: DiceDisplay, t: Strings): string {
  const parts = display.groups.map((group, index) => {
    const name = index === 0 ? display.label : t.groups[group.kind];
    if (group.total === null) return `${name}: ${t.automaticFailure}`;
    let text = `${name} ${group.total}`;
    if (group.breakdown) text += ` (${group.breakdown})`;
    const verdict = outcome(group, t);
    if (group.target && verdict) text += `, ${group.target.kind === "dc" ? "DC" : "AC"} ${group.target.value}: ${verdict.text}`;
    else if (verdict) text += `: ${verdict.text}`;
    return text;
  });
  if (display.deathSaves) {
    const saves = display.deathSaves;
    parts.push(saves.dead ? t.dead : saves.stable ? t.stable : t.deathSaves(saves.successes, saves.failures));
  }
  return parts.join("; ");
}
