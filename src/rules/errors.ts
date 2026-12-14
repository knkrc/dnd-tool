/** A request the rules don't allow, such as healing a dead character. Tools report it as an error. */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuleError";
  }
}
