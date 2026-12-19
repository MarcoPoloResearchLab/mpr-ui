// @ts-check
'use strict';

const { createDeferred } = require('./deferred');

/** Starts a new task after every promise callback that is ready. */
const startTask = () => new Promise((resolve) => setImmediate(resolve));

/** Runs the promise callbacks and the lock grants that are ready. */
async function settle() {
  for (let taskCount = 0; taskCount < 4; taskCount += 1) await startTask();
}

/**
 * Replaces the Web Locks API of one browser. Each name has one holder at a time. Requests for a
 * name are granted in their order and in a new task, as the browser does for all tabs of an origin.
 */
function createLockManager() {
  /** @type {Map<string, Promise<unknown>>} */
  const lastHolders = new Map();
  /** @type {string[]} */
  const names = [];
  return {
    names,
    /** A signal ends the wait for the lock. It does not change a granted lock. @param {string} name @param {...any} rest */
    request(name, ...rest) {
      names.push(name);
      const signal = rest.length > 1 ? rest[0].signal : new AbortController().signal;
      return new Promise((resolve, reject) => {
        const endWait = () => reject(signal.reason);
        signal.addEventListener('abort', endWait);
        lastHolders.set(name, (lastHolders.get(name) ?? Promise.resolve()).then(startTask).then(() => {
          if (signal.aborted) return undefined;
          signal.removeEventListener('abort', endWait);
          const operation = Promise.resolve().then(rest.at(-1));
          resolve(operation);
          return operation.catch(() => {});
        }));
      });
    },
    /**
     * Another tab holds the lock until the test calls the returned function.
     * @param {string} name
     * @returns {() => Promise<void>}
     */
    holdInAnotherTab(name) {
      const holder = createDeferred();
      this.request(name, () => holder.promise);
      return () => { holder.resolve(); return settle(); };
    },
    /** Tells whether another tab can get the lock now. @param {string} name */
    async isFree(name) {
      let isFree = false;
      this.request(name, () => { isFree = true; });
      await settle();
      return isFree;
    },
  };
}

module.exports = { createLockManager, settle };
