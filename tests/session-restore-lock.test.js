// @ts-check
'use strict';

const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const BUNDLE_PATH = path.join(__dirname, '..', 'mpr-ui.js');
const AUTH_ORIGIN = 'https://auth.example.test';
const TENANT_ID = 'restore-tenant';
const SESSION_PATH = '/auth/session';
const PASSWORD_LOGIN_PATH = '/auth/password/login';
const GOOGLE_LOGIN_PATH = '/auth/google';
const RETRY_DELAY_MS = 250;
const RESTORE_HINT_KEY = `tauth.restore.v1:${encodeURIComponent(AUTH_ORIGIN)}:${TENANT_ID}`;
const RECOVERY_LOCK_NAME = 'mpr-ui:auth:recovery:v2:' + [AUTH_ORIGIN, TENANT_ID, SESSION_PATH].map(encodeURIComponent).join(':');
const READER = Object.freeze({ user_id: 'reader', user_email: 'reader@example.test', display: 'Reader' });
const BROWSER_GLOBALS = ['MPRUI', 'window', 'document', 'navigator', 'localStorage', 'location', 'fetch', 'initAuthClient'];

const originalGlobals = new Map(BROWSER_GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));

/** @param {string} name @param {unknown} value */
function setBrowserGlobal(name, value) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

afterEach(() => {
  for (const [name, descriptor] of originalGlobals) {
    delete globalThis[name];
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  }
});

/** @param {number} status @param {object} [body] */
function reply(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

/** Runs every promise callback that is ready. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Grants one lock at a time in request order, as the browser does for all tabs of an origin. */
function createLockManager() {
  /** @type {Promise<unknown>} */
  let lastHolder = Promise.resolve();
  const names = [];
  return {
    names,
    /** @param {string} name @param {...unknown} rest */
    request(name, ...rest) {
      names.push(name);
      const holder = lastHolder.then(/** @type {() => unknown} */ (rest.at(-1)));
      lastHolder = holder.catch(() => {});
      return holder;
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
  setBrowserGlobal('fetch', (url) => new Promise((resolve) => {
    requests.push({ url: String(url), respond: (response) => { resolve(response); return settle(); } });
  }));
  return {
    storage,
    locks,
    requests,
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
        logoutPath: '/auth/logout',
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
  let isLockFree = false;
  browser.locks.request(RECOVERY_LOCK_NAME, () => { isLockFree = true; });
  await settle();
  assert.equal(isLockFree, false);
  await browser.requests[0].respond(reply(503));
  assert.equal(isLockFree, true);
  assert.equal(controller.state.status, 'bootstrapping');
  assert.equal(browser.storage.has(RESTORE_HINT_KEY), true);
  controller.destroy();
});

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
    await browser.requests[0].respond(reply(200, READER));
    await browser.requests[1].respond(reply(status));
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
      const finishRenewal = browser.holdLockInAnotherTab();
      const { controller, errors } = await browser.loadPage();
      const signedIn = signIn(controller);
      await finishRenewal();
      assert.deepEqual(browser.requests.map((request) => request.url), [AUTH_ORIGIN + loginPath, AUTH_ORIGIN + SESSION_PATH]);
      await browser.requests[1].respond(reply(status));
      assert.equal(controller.state.status, 'authenticating');
      await browser.requests[0].respond(reply(200, READER));
      await signedIn;
      assert.equal(controller.state.status, 'authenticated');
      assert.equal(browser.storage.has(RESTORE_HINT_KEY), true);
      assert.deepEqual(errors, []);
      controller.destroy();
    });
  }

  test(`a check that starts during a ${method} sign-in leaves it alone`, async () => {
    const browser = openBrowser();
    const { controller } = await browser.loadPage();
    const signedIn = signIn(controller);
    globalThis.window.dispatchEvent(new Event('focus'));
    await browser.requests[0].respond(reply(204));
    assert.equal(controller.state.status, 'authenticating');
    await browser.requests[1].respond(reply(200, READER));
    await signedIn;
    assert.equal(controller.state.status, 'authenticated');
    controller.destroy();
  });

  test(`a failed ${method} sign-in keeps the session that the page load restores later`, async (context) => {
    context.mock.timers.enable({ apis: ['setTimeout'] });
    const browser = openBrowser();
    const { controller } = await browser.loadPage();
    const signedIn = signIn(controller).catch(() => {});
    await browser.requests[1].respond(reply(401, { error: 'rejected' }));
    await signedIn;
    assert.equal(controller.state.status, 'unauthenticated');
    await browser.requests[0].respond(reply(503));
    context.mock.timers.tick(RETRY_DELAY_MS);
    await settle();
    await browser.requests[2].respond(reply(200, READER));
    assert.equal(controller.state.status, 'authenticated');
    assert.deepEqual(controller.state.profile, READER);
    controller.destroy();
  });
}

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
  await browser.requests[1].respond(reply(204));
  await signedOut;
  assert.equal(controller.state.status, 'unauthenticated');
  await browser.requests[0].respond(reply(401, { error: 'rejected' }));
  await signedIn;
  assert.equal(controller.state.status, 'unauthenticated');
  controller.destroy();
});
