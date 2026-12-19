// @ts-check
'use strict';

const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const BUNDLE_PATH = path.join(__dirname, '..', 'mpr-ui.js');
const AUTH_ORIGIN = 'https://auth.example.test';
const TENANT_ID = 'restore-tenant';
const SESSION_PATH = '/auth/session';
const PASSWORD_LOGIN_PATH = '/auth/password/login';
const GOOGLE_LOGIN_PATH = '/auth/google';
const LOGOUT_PATH = '/auth/logout';
const PROTECTED_URL = 'https://app.example.test/api/protected';
const RETRY_DELAY_MS = 250;
const RESTORE_HINT_KEY = `tauth.restore.v1:${encodeURIComponent(AUTH_ORIGIN)}:${TENANT_ID}`;
const RECOVERY_LOCK_NAME = 'mpr-ui:auth:recovery:v2:' + [AUTH_ORIGIN, TENANT_ID, SESSION_PATH].map(encodeURIComponent).join(':');
const READER = Object.freeze({ user_id: 'reader', user_email: 'reader@example.test', display: 'Reader' });
const NEXT_READER = Object.freeze({ user_id: 'next-reader', user_email: 'next-reader@example.test', display: 'Next Reader' });
const BROWSER_GLOBALS = ['MPRUI', 'window', 'document', 'navigator', 'localStorage', 'location', 'fetch', 'initAuthClient'];

const originalGlobals = new Map(BROWSER_GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));

/** @param {string} name @param {unknown} value */
function setBrowserGlobal(name, value) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

afterEach(() => {
  mock.restoreAll();
  for (const [name, descriptor] of originalGlobals) {
    delete globalThis[name];
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  }
});

/** @param {number} status @param {object} [body] */
function reply(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

/** Starts a new task after every promise callback that is ready. */
const startTask = () => new Promise((resolve) => setImmediate(resolve));

/** Runs the promise callbacks and the lock grants that are ready. */
async function settle() {
  for (let taskCount = 0; taskCount < 4; taskCount += 1) await startTask();
}

/** Grants one lock at a time in request order and in a new task, as the browser does for all tabs of an origin. */
function createLockManager() {
  /** @type {Promise<unknown>} */
  let lastHolder = Promise.resolve();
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
        lastHolder = lastHolder.then(startTask).then(() => {
          if (signal.aborted) return undefined;
          signal.removeEventListener('abort', endWait);
          const operation = Promise.resolve().then(rest.at(-1));
          resolve(operation);
          return operation.catch(() => {});
        });
      });
    },
  };
}

/** @param {{ hasRestoreHint?: boolean, hasWebLocks?: boolean }} [options] */
function openBrowser({ hasRestoreHint = true, hasWebLocks = true } = {}) {
  delete require.cache[BUNDLE_PATH];
  delete globalThis['MPRUI'];
  require(BUNDLE_PATH);
  const storage = new Map(hasRestoreHint ? [[RESTORE_HINT_KEY, '1']] : []);
  const locks = createLockManager();
  setBrowserGlobal('window', new EventTarget());
  setBrowserGlobal('document', Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }));
  setBrowserGlobal('location', { origin: 'https://app.example.test', assign() {} });
  setBrowserGlobal('localStorage', {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  });
  setBrowserGlobal('navigator', hasWebLocks ? { locks } : {});
  /** @type {{ url: string, respond: (response: Response) => Promise<unknown> }[]} */
  const requests = [];
  setBrowserGlobal('fetch', (input, init) => new Promise((resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal.reason));
    requests.push({ url: input.url ?? String(input), respond: (response) => { resolve(response); return settle(); } });
  }));
  /** @type {{ expire: () => Promise<unknown> }[]} */
  const timeLimits = [];
  mock.method(AbortSignal, 'timeout', () => {
    const limit = new AbortController();
    timeLimits.push({
      expire: () => { limit.abort(new DOMException('The time limit ended', 'TimeoutError')); return settle(); },
    });
    return limit.signal;
  });
  return {
    storage,
    locks,
    requests,
    paths: () => requests.map((request) => new URL(request.url).pathname),
    /** Ends the newest wait or request that has a time limit. */
    expireTimeLimit: () => timeLimits.at(-1).expire(),
    /** Tells whether another tab can get the recovery lock now. */
    isLockFree: async () => {
      let isFree = false;
      locks.request(RECOVERY_LOCK_NAME, () => { isFree = true; });
      await settle();
      return isFree;
    },
    /** Another tab holds the recovery lock until the test calls the returned function. */
    holdLockInAnotherTab: () => {
      /** @type {(value?: unknown) => void} */
      let finish = () => {};
      locks.request(RECOVERY_LOCK_NAME, () => new Promise((resolve) => { finish = resolve; }));
      return () => { finish(); return settle(); };
    },
    /** Mounts an auth owner, as a page load does. */
    loadPage: async (sessionPath = SESSION_PATH) => {
      const errors = [];
      const host = Object.assign(new EventTarget(), { setAttribute() {}, removeAttribute() {} });
      host.addEventListener('mpr-ui:auth:error', (event) => errors.push(event['detail']));
      const controller = globalThis['MPRUI'].createAuthHeader(host, {
        tauthUrl: AUTH_ORIGIN,
        tenantId: TENANT_ID,
        logoutPath: LOGOUT_PATH,
        sessionPath,
        providers: {
          google: { enabled: true, clientId: 'restore-client', loginPath: GOOGLE_LOGIN_PATH, noncePath: '/auth/nonce' },
          apple: { enabled: true, startPath: '/auth/apple/start', returnTo: 'current-origin', label: 'Sign in with Apple' },
          password: { enabled: true },
        },
        password: {
          loginPath: PASSWORD_LOGIN_PATH,
          signupPath: '/auth/password/signup',
          verifyEmailPath: '/auth/password/verify-email',
          resetStartPath: '/auth/password/reset/start',
          resetCompletePath: '/auth/password/reset/complete',
        },
      });
      await settle();
      return { controller, errors };
    },
  };
}

test('a page load sends its session request after another tab finishes its renewal', async () => {
  const browser = openBrowser();
  await settle();
  const finishRenewal = browser.holdLockInAnotherTab();
  const { controller } = await browser.loadPage();
  assert.deepEqual(browser.requests, []);
  assert.equal(controller.state.status, 'bootstrapping');

  await finishRenewal();
  assert.deepEqual(browser.requests.map((request) => request.url), [AUTH_ORIGIN + SESSION_PATH]);
  await browser.requests[0].respond(reply(200, READER));
  assert.equal(controller.state.status, 'authenticated');
  assert.deepEqual(controller.state.profile, READER);
  assert.deepEqual(new Set(browser.locks.names), new Set([RECOVERY_LOCK_NAME]));
  controller.destroy();
});

test('two auth owners on one page read the session one after the other', async () => {
  const browser = openBrowser();
  const firstPage = await browser.loadPage();
  const secondPage = await browser.loadPage();
  assert.equal(browser.requests.length, 1);
  await browser.requests[0].respond(reply(200, READER));
  assert.equal(firstPage.controller.state.status, 'authenticated');
  assert.equal(browser.requests.length, 2);
  await browser.requests[1].respond(reply(200, READER));
  assert.equal(secondPage.controller.state.status, 'authenticated');
  firstPage.controller.destroy();
  secondPage.controller.destroy();
});

test('a failed page-load check frees the lock before its retry', async () => {
  const browser = openBrowser();
  const { controller } = await browser.loadPage();
  assert.equal(await browser.isLockFree(), false);
  await browser.requests[0].respond(reply(503));
  assert.equal(await browser.isLockFree(), true);
  assert.equal(controller.state.status, 'bootstrapping');
  assert.equal(browser.storage.has(RESTORE_HINT_KEY), true);
  controller.destroy();
});

test('a page load that waits too long for the lock tries again', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const browser = openBrowser();
  const finishRenewal = browser.holdLockInAnotherTab();
  const { controller, errors } = await browser.loadPage();
  await browser.expireTimeLimit();
  assert.equal(controller.state.status, 'bootstrapping');
  assert.equal(browser.storage.has(RESTORE_HINT_KEY), true);
  context.mock.timers.tick(RETRY_DELAY_MS);
  await settle();
  assert.deepEqual(browser.requests, []);
  await finishRenewal();
  await browser.requests[0].respond(reply(200, READER));
  assert.equal(controller.state.status, 'authenticated');
  assert.equal(browser.requests.length, 1);
  assert.deepEqual(errors, []);
  controller.destroy();
});

test('a page-load request without an answer frees the lock and is repeated', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const browser = openBrowser();
  const { controller, errors } = await browser.loadPage();
  assert.equal(await browser.isLockFree(), false);
  await browser.expireTimeLimit();
  assert.equal(await browser.isLockFree(), true);
  assert.equal(controller.state.status, 'bootstrapping');
  context.mock.timers.tick(RETRY_DELAY_MS);
  await settle();
  await browser.requests[1].respond(reply(200, READER));
  assert.equal(controller.state.status, 'authenticated');
  assert.deepEqual(errors, []);
  controller.destroy();
});

for (const { failure, fail } of [
  { failure: 'fails', fail: (browser) => browser.requests.at(-1).respond(reply(503)) },
  { failure: 'gets no answer', fail: (browser) => browser.expireTimeLimit() },
]) {
  test(`a protected-request recovery that ${failure} frees the lock before its retry`, async (context) => {
    context.mock.timers.enable({ apis: ['setTimeout'] });
    const browser = openBrowser();
    const { controller } = await browser.loadPage();
    await browser.requests[0].respond(reply(200, READER));
    const protectedResponse = controller.authenticatedFetch(PROTECTED_URL);
    await browser.requests[1].respond(reply(401));
    assert.equal(await browser.isLockFree(), false);
    await fail(browser);
    assert.equal(await browser.isLockFree(), true);
    context.mock.timers.tick(RETRY_DELAY_MS);
    await settle();
    await browser.requests[3].respond(reply(200, READER));
    await browser.requests[4].respond(reply(200, {}));
    assert.equal((await protectedResponse).status, 200);
    assert.deepEqual(browser.paths(), [SESSION_PATH, '/api/protected', SESSION_PATH, SESSION_PATH, '/api/protected']);
    controller.destroy();
  });
}

test('a page load without a restore hint needs no lock and sends no request', async () => {
  const browser = openBrowser({ hasRestoreHint: false });
  const finishRenewal = browser.holdLockInAnotherTab();
  const { controller } = await browser.loadPage();
  assert.equal(controller.state.status, 'unauthenticated');
  assert.equal(browser.locks.names.length, 1);
  await finishRenewal();
  assert.deepEqual(browser.requests, []);
  controller.destroy();
});

test('a waiting page load sends no request after the session ends in another tab', async () => {
  const browser = openBrowser();
  const finishRenewal = browser.holdLockInAnotherTab();
  const { controller, errors } = await browser.loadPage();
  browser.storage.delete(RESTORE_HINT_KEY);
  await finishRenewal();
  assert.equal(controller.state.status, 'unauthenticated');
  assert.deepEqual(browser.requests, []);
  assert.deepEqual(errors, []);
  controller.destroy();
});

test('a waiting page load sends no session request after a sign-out', async () => {
  const browser = openBrowser();
  const finishRenewal = browser.holdLockInAnotherTab();
  const { controller } = await browser.loadPage();
  const signedOut = controller.signOut();
  await finishRenewal();
  assert.deepEqual(browser.paths(), [LOGOUT_PATH]);
  await browser.requests[0].respond(reply(204));
  await signedOut;
  assert.equal(controller.state.status, 'unauthenticated');
  assert.equal(browser.storage.has(RESTORE_HINT_KEY), false);
  controller.destroy();
});

test('a waiting page load sends no request after its controller is destroyed', async () => {
  const browser = openBrowser();
  const finishRenewal = browser.holdLockInAnotherTab();
  const { controller } = await browser.loadPage();
  controller.destroy();
  await finishRenewal();
  assert.deepEqual(browser.requests, []);
});

test('repeated checks that wait for the lock need one session request', async () => {
  const browser = openBrowser();
  const finishRenewal = browser.holdLockInAnotherTab();
  const { controller } = await browser.loadPage();
  globalThis.window.dispatchEvent(new Event('focus'));
  globalThis.window.dispatchEvent(new Event('focus'));
  await finishRenewal();
  await browser.requests[0].respond(reply(200, READER));
  assert.equal(controller.state.status, 'authenticated');
  assert.equal(browser.requests.length, 1);
  controller.destroy();
});

test('a page load without the Web Locks API reports the failure and sends no request', async () => {
  const browser = openBrowser({ hasWebLocks: false });
  const { controller, errors } = await browser.loadPage();
  assert.equal(controller.state.status, 'unauthenticated');
  assert.deepEqual(browser.requests, []);
  assert.deepEqual(errors.map(({ code, status }) => ({ code, status })), [{ code: 'mpr-ui.auth.bootstrap_failed', status: null }]);
  assert.match(errors[0].message, /Web Locks/);
  controller.destroy();
});

for (const status of [403, 503]) {
  test(`a repeated page-load check that fails with HTTP ${status} keeps the restored session`, async () => {
    const browser = openBrowser();
    const { controller, errors } = await browser.loadPage();
    globalThis.window.dispatchEvent(new Event('focus'));
    await settle();
    assert.equal(browser.requests.length, 1);
    controller.setAuthenticatedForTesting(READER);
    await browser.requests[0].respond(reply(status));
    assert.equal(controller.state.status, 'authenticated');
    assert.deepEqual(controller.state.profile, READER);
    assert.equal(browser.storage.has(RESTORE_HINT_KEY), true);
    assert.deepEqual(errors, []);
    controller.destroy();
  });
}

const SIGN_INS = [
  {
    method: 'password',
    signIn: (controller) => controller.performPasswordAction('login', { email: 'reader@example.test', password: 'reader-password' }),
    loginPath: PASSWORD_LOGIN_PATH,
  },
  { method: 'Google', signIn: (controller) => controller.handleCredential({ credential: 'google-credential' }, 'nonce'), loginPath: GOOGLE_LOGIN_PATH },
];

for (const { method, signIn, loginPath } of SIGN_INS) {
  for (const status of [204, 403, 503]) {
    test(`a page-load check that ends with HTTP ${status} leaves a running ${method} sign-in alone`, async () => {
      const browser = openBrowser();
      const { controller, errors } = await browser.loadPage();
      const signedIn = signIn(controller);
      await browser.requests[0].respond(reply(status));
      assert.equal(controller.state.status, 'authenticating');
      assert.deepEqual(browser.paths(), [SESSION_PATH, loginPath]);
      await browser.requests[1].respond(reply(200, READER));
      await signedIn;
      assert.equal(controller.state.status, 'authenticated');
      assert.equal(browser.storage.has(RESTORE_HINT_KEY), true);
      assert.deepEqual(errors, []);
      controller.destroy();
    });
  }

  test(`a page load that waits for the lock sends no session request during a ${method} sign-in`, async () => {
    const browser = openBrowser();
    const finishRenewal = browser.holdLockInAnotherTab();
    const { controller } = await browser.loadPage();
    const signedIn = signIn(controller);
    await finishRenewal();
    assert.deepEqual(browser.paths(), [loginPath]);
    await browser.requests[0].respond(reply(200, NEXT_READER));
    await signedIn;
    assert.deepEqual(controller.state.profile, NEXT_READER);
    controller.destroy();
  });

  test(`a restored profile never replaces a running ${method} sign-in`, async () => {
    const browser = openBrowser();
    const { controller } = await browser.loadPage();
    const signedIn = signIn(controller);
    await browser.requests[0].respond(reply(200, READER));
    assert.equal(controller.state.status, 'authenticating');
    assert.equal(controller.state.profile, null);
    await browser.requests[1].respond(reply(200, NEXT_READER));
    await signedIn;
    assert.deepEqual(controller.state.profile, NEXT_READER);
    controller.destroy();
  });

  test(`a check that starts during a ${method} sign-in leaves it alone`, async () => {
    const browser = openBrowser({ hasRestoreHint: false });
    const { controller } = await browser.loadPage();
    const signedIn = signIn(controller);
    globalThis.window.dispatchEvent(new Event('focus'));
    await settle();
    assert.equal(controller.state.status, 'authenticating');
    await browser.requests[0].respond(reply(200, READER));
    await signedIn;
    assert.equal(controller.state.status, 'authenticated');
    controller.destroy();
  });

  for (const { result, response } of [
    { result: 'a restored profile', response: () => reply(200, READER) },
    { result: 'a temporary failure', response: () => reply(503) },
  ]) {
    test(`a failed ${method} sign-in restores the session after a page-load check with ${result}`, async (context) => {
      context.mock.timers.enable({ apis: ['setTimeout'] });
      const browser = openBrowser();
      const { controller } = await browser.loadPage();
      const signedIn = signIn(controller).catch(() => {});
      await browser.requests[0].respond(response());
      await browser.requests[1].respond(reply(401, { error: 'rejected' }));
      await signedIn;
      assert.equal(controller.state.status, 'unauthenticated');
      context.mock.timers.tick(RETRY_DELAY_MS);
      await settle();
      await browser.requests[2].respond(reply(200, READER));
      assert.equal(controller.state.status, 'authenticated');
      assert.deepEqual(controller.state.profile, READER);
      controller.destroy();
    });
  }
}

const SESSION_CHANGES = [
  ...SIGN_INS.map(({ method, signIn, loginPath }) => ({ change: `a ${method} sign-in`, start: signIn, path: loginPath, status: 'authenticated' })),
  { change: 'a sign-out', start: (controller) => controller.signOut(), path: LOGOUT_PATH, status: 'unauthenticated' },
];

for (const { change, start, path: changePath, status } of SESSION_CHANGES) {
  test(`${change} is sent after another tab finishes its renewal`, async () => {
    const browser = openBrowser({ hasRestoreHint: false });
    const { controller } = await browser.loadPage();
    const finishRenewal = browser.holdLockInAnotherTab();
    const completed = start(controller);
    await settle();
    assert.deepEqual(browser.requests, []);
    await finishRenewal();
    assert.deepEqual(browser.paths(), [changePath]);
    assert.equal(await browser.isLockFree(), false);
    await browser.requests[0].respond(reply(200, READER));
    await completed;
    assert.equal(await browser.isLockFree(), true);
    assert.equal(controller.state.status, status);
    controller.destroy();
  });

  test(`${change} is sent once when the wait for the lock takes too long`, async () => {
    const browser = openBrowser({ hasRestoreHint: false });
    const { controller } = await browser.loadPage();
    const finishRenewal = browser.holdLockInAnotherTab();
    const completed = start(controller);
    await browser.expireTimeLimit();
    assert.deepEqual(browser.paths(), [changePath]);
    await browser.requests[0].respond(reply(200, READER));
    await completed;
    await finishRenewal();
    assert.deepEqual(browser.paths(), [changePath]);
    assert.equal(controller.state.status, status);
    controller.destroy();
  });

  test(`${change} needs no Web Locks API`, async () => {
    const browser = openBrowser({ hasRestoreHint: false, hasWebLocks: false });
    const { controller } = await browser.loadPage();
    const completed = start(controller);
    await settle();
    await browser.requests[0].respond(reply(200, READER));
    await completed;
    assert.deepEqual(browser.paths(), [changePath]);
    assert.equal(controller.state.status, status);
    controller.destroy();
  });
}

test('a password sign-in without an answer frees the lock and reports its own error code', async () => {
  const browser = openBrowser({ hasRestoreHint: false });
  const { controller, errors } = await browser.loadPage();
  const signedIn = SIGN_INS[0].signIn(controller).catch(() => {});
  await settle();
  await browser.expireTimeLimit();
  await signedIn;
  assert.equal(await browser.isLockFree(), true);
  assert.equal(controller.state.status, 'unauthenticated');
  assert.deepEqual(errors, [{ code: 'mpr-ui.auth.password_login_failed', action: 'login', status: null }]);
  controller.destroy();
});

test('a password action that keeps the session does not wait for the lock', async () => {
  const browser = openBrowser({ hasRestoreHint: false });
  const { controller } = await browser.loadPage();
  browser.holdLockInAnotherTab();
  const started = controller.performPasswordAction('reset-start', { email: READER.user_email });
  await settle();
  assert.deepEqual(browser.paths(), ['/auth/password/reset/start']);
  await browser.requests[0].respond(reply(200, {}));
  await started;
  controller.destroy();
});

test('a successful sign-in ends the page-load check on a page with the TAuth browser client', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const browser = openBrowser();
  let bootstrapCount = 0;
  setBrowserGlobal('initAuthClient', async () => { bootstrapCount += 1; });
  const { controller } = await browser.loadPage();
  const signedIn = SIGN_INS[0].signIn(controller);
  await browser.requests[0].respond(reply(200, READER));
  await browser.requests[1].respond(reply(200, NEXT_READER));
  await signedIn;
  context.mock.timers.tick(RETRY_DELAY_MS);
  await settle();
  assert.deepEqual(controller.state.profile, NEXT_READER);
  assert.equal(bootstrapCount, 1);
  assert.equal(browser.requests.length, 2);
  controller.destroy();
});

test('a canceled redirect sign-in keeps the retries of the page-load check', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const browser = openBrowser();
  const { controller } = await browser.loadPage();
  await controller.startRedirectProvider('apple');
  globalThis.window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  assert.equal(controller.state.status, 'unauthenticated');
  await browser.requests[0].respond(reply(503));
  context.mock.timers.tick(RETRY_DELAY_MS);
  await settle();
  await browser.requests[1].respond(reply(200, READER));
  assert.equal(controller.state.status, 'authenticated');
  controller.destroy();
});

test('a sign-out during a sign-in ends the sign-in on a page with the TAuth browser client', async () => {
  const browser = openBrowser({ hasRestoreHint: false });
  setBrowserGlobal('initAuthClient', async () => {});
  const { controller } = await browser.loadPage('/auth/custom-session');
  const signedIn = controller.performPasswordAction('login', { email: 'reader@example.test', password: 'reader-password' }).catch(() => {});
  const signedOut = controller.signOut();
  await settle();
  await browser.requests[0].respond(reply(401, { error: 'rejected' }));
  await signedIn;
  await browser.requests[1].respond(reply(204));
  await signedOut;
  assert.deepEqual(browser.paths(), [PASSWORD_LOGIN_PATH, LOGOUT_PATH]);
  assert.equal(controller.state.status, 'unauthenticated');
  controller.destroy();
});
