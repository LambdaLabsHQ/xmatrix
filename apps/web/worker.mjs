import handler from "./.open-next/worker.js";
import { createWebWorker } from "./worker-runtime.mjs";
export * from "./.open-next/worker.js";
export { createWebWorker } from "./worker-runtime.mjs";

const worker = {
  ...handler,
  ...createWebWorker({ fallbackHandler: handler }),
};

export default worker;
