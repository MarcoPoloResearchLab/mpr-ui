// @ts-check
'use strict';

/**
 * Creates a promise that the test settles later. Node.js 20 has no `Promise.withResolvers`.
 * @returns {{ promise: Promise<any>, resolve: (value?: any) => void }}
 */
function createDeferred() {
  /** @type {(value?: any) => void} */
  let resolve = () => {};
  const promise = new Promise((settlePromise) => { resolve = settlePromise; });
  return { promise, resolve };
}

module.exports = { createDeferred };
