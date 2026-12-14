import { NotFoundError, StoreError } from "../campaign/store.js";
import { DiceNotationError } from "../dice/notation.js";
import { RuleError } from "../rules/errors.js";

export function textBlock(text: string) {
  return { type: "text" as const, text };
}

/** Errors the player or the model can act on become tool errors; anything else is a bug and is rethrown. */
export function toolError(error: unknown) {
  if (
    error instanceof RuleError ||
    error instanceof NotFoundError ||
    error instanceof StoreError ||
    error instanceof DiceNotationError
  ) {
    return { content: [textBlock(error.message)], isError: true as const };
  }
  throw error;
}
