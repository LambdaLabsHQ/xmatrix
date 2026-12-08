// Factory imports may resolve these platform classes, but injected test ports
// must never construct them. In-process HTTP E2Es explicitly opt in while
// instantiating real Durable Object classes against in-memory storage.
const ALLOW_IN_PROCESS_DO_SYMBOL = Symbol.for("xmatrix.allowInProcessDoConstruction");

export class DurableObject {
  constructor(ctx, env) {
    if (!globalThis[ALLOW_IN_PROCESS_DO_SYMBOL]) {
      throw new Error("unexpected platform construction");
    }
    this.ctx = ctx;
    this.env = env;
  }
}
export class EmailMessage {
  constructor() { throw new Error("unexpected email construction"); }
}
