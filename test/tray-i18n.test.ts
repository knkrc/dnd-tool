import { describe, expect, it } from "vitest";
import { looksTurkish, pickStrings } from "../src/ui/widget/i18n.js";

describe("dice tray language", () => {
  it("follows the language Claude passed with the roll", () => {
    expect(pickStrings({ language: "tr" }).throw).toBe("Zarı at");
    expect(pickStrings({ language: "tr-TR", locale: "en-US" }).throw).toBe("Zarı at");
    expect(pickStrings({ language: "en", label: "Gizlilik", locale: "tr-TR" }).throw).toBe("Roll the dice");
  });

  it("reads the label Claude wrote when no language was passed", () => {
    expect(pickStrings({ label: "Gizlilik", locale: "en-US" }).throw).toBe("Zarı at");
    expect(pickStrings({ label: "Gizlilik (Stealth) kontrolü", locale: "en-US" }).throw).toBe("Zarı at");
    expect(pickStrings({ label: "Stealth", locale: "tr-TR" }).throw).toBe("Roll the dice");
  });

  it("falls back to the app's locale, then English", () => {
    expect(pickStrings({ locale: "tr-TR" }).throw).toBe("Zarı at");
    expect(pickStrings({ locale: "de-DE" }).throw).toBe("Roll the dice");
    expect(pickStrings({}).throw).toBe("Roll the dice");
  });

  it("recognizes Turkish labels with and without Turkish letters", () => {
    expect(looksTurkish("Kuvvet kurtarma zarı")).toBe(true);
    expect(looksTurkish("Hasar")).toBe(true);
    expect(looksTurkish("ALGI")).toBe(true);
    expect(looksTurkish("Strength saving throw")).toBe(false);
    expect(looksTurkish("Longsword attack")).toBe(false);
  });
});
