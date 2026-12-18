// Words on the dice tray, in the language of the conversation. Claude passes the
// user's language with each roll; labels such as "Gizlilik" come from Claude too.

export interface Strings {
  throw: string;
  yourRoll: string;
  waiting: string;
  throwing: string;
  advantage: string;
  disadvantage: string;
  natural20: string;
  natural1: string;
  critical: string;
  hit: string;
  miss: string;
  success: string;
  failure: string;
  automaticFailure: string;
  groups: Record<"dice" | "check" | "save" | "attack" | "damage" | "death_save", string>;
  deathSaves: (successes: number, failures: number) => string;
  stable: string;
  dead: string;
  sent: string;
  sendFailed: string;
  expired: string;
  failed: string;
  /** The player's message to Claude after a throw. */
  rolled: (summary: string) => string;
  throwFailed: (error: string) => string;
}

const tr: Strings = {
  throw: "Zarı at",
  yourRoll: "Senin zarın",
  waiting: "Zar atılmayı bekliyor",
  throwing: "Zar atılıyor",
  advantage: "Avantaj",
  disadvantage: "Dezavantaj",
  natural20: "Doğal 20",
  natural1: "Doğal 1",
  critical: "Kritik vuruş",
  hit: "İsabet",
  miss: "Iska",
  success: "Başarılı",
  failure: "Başarısız",
  automaticFailure: "Otomatik başarısız",
  groups: {
    dice: "Zar",
    check: "Zar",
    save: "Kurtarma zarı",
    attack: "Saldırı",
    damage: "Hasar",
    death_save: "Ölüm kurtarma zarı",
  },
  deathSaves: (successes, failures) => `Başarı ${successes}/3, başarısızlık ${failures}/3`,
  stable: "Durumu sabit",
  dead: "Öldü",
  sent: "Sonuç sohbete gönderildi",
  sendFailed: "Sonuç sohbete gönderilemedi; sonucu kendin yazabilirsin.",
  expired: "Bu zar artık beklemiyor. Claude'dan yeni bir zar iste.",
  failed: "Zar atılamadı",
  rolled: (summary) => `Zarımı attım: ${summary}`,
  throwFailed: (error) => `Zarımı atamadım: ${error}`,
};

const en: Strings = {
  throw: "Roll the dice",
  yourRoll: "Your roll",
  waiting: "Waiting for your roll",
  throwing: "Rolling",
  advantage: "Advantage",
  disadvantage: "Disadvantage",
  natural20: "Natural 20",
  natural1: "Natural 1",
  critical: "Critical hit",
  hit: "Hit",
  miss: "Miss",
  success: "Success",
  failure: "Failure",
  automaticFailure: "Automatic failure",
  groups: {
    dice: "Roll",
    check: "Check",
    save: "Saving throw",
    attack: "Attack",
    damage: "Damage",
    death_save: "Death saving throw",
  },
  deathSaves: (successes, failures) => `Successes ${successes}/3, failures ${failures}/3`,
  stable: "Stable",
  dead: "Dead",
  sent: "Result sent to the chat",
  sendFailed: "Couldn't send the result to the chat; you can type it yourself.",
  expired: "This roll is no longer waiting. Ask Claude for a new roll.",
  failed: "Couldn't roll",
  rolled: (summary) => `I rolled: ${summary}`,
  throwFailed: (error) => `I couldn't roll: ${error}`,
};

const isTurkish = (tag: string | undefined) => (tag ?? "").toLowerCase().startsWith("tr");

const TURKISH_LETTERS = /[çğıöşüÇĞİÖŞÜ]/u;
/** Words a Turkish roll label may hold when it has no Turkish letters, such as "Gizlilik". */
const TURKISH_WORDS = new Set([
  "zar", "zarı", "zarım", "zarımı", "atış", "atışı", "gizlilik", "algı", "saldırı", "hasar", "kurtarma",
  "kuvvet", "zeka", "bilgelik", "karizma", "atletizm", "akrobasi", "ikna", "araştırma", "sezgi", "tıp",
  "doğa", "din", "tarih", "avantaj", "dezavantaj", "kontrol", "kontrolü", "yetenek", "inisiyatif",
  "kılıç", "büyü", "ölüm",
]);

/** True when a label Claude wrote reads as Turkish. */
export function looksTurkish(text: string): boolean {
  if (TURKISH_LETTERS.test(text)) return true;
  return text
    .toLocaleLowerCase("tr")
    .split(/[^\p{L}]+/u)
    .some((word) => TURKISH_WORDS.has(word));
}

/**
 * The tray speaks the conversation's language: the language Claude passed with the
 * roll, else the language of the label Claude wrote, else the app's locale.
 */
export function pickStrings(from: { language?: string | undefined; label?: string | undefined; locale?: string | undefined }): Strings {
  if (from.language) return isTurkish(from.language) ? tr : en;
  if (from.label) return looksTurkish(from.label) ? tr : en;
  return isTurkish(from.locale) ? tr : en;
}
