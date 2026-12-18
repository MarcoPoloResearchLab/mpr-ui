// @ts-check
'use strict';

const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const BUNDLE_PATH = path.join(__dirname, '..', 'mpr-ui.js');
const AUTH_ORIGIN = 'https://auth.example.test';
const SESSION_PATH = '/auth/session';
const PASSWORD_CHANGE_PATH = '/auth/account/password/change';
const DISABLE_PATH = '/auth/account/disable';
const RECOVERY_SCOPE = [AUTH_ORIGIN, 'check-tenant', SESSION_PATH].map(encodeURIComponent).join(':');
const RECOVERY_RECORD_KEY = 'mpr-ui.auth.recovery.v2:' + RECOVERY_SCOPE;
const RESTORE_HINT_KEY = 'tauth.restore.v1:' + encodeURIComponent(AUTH_ORIGIN) + ':check-tenant';
const FIRST_USER = Object.freeze({ user_id: 'first-account', user_email: 'first@example.test', display: 'First Reader' });
const SECOND_USER = Object.freeze({ user_id: 'second-account', user_email: 'second@example.test', display: 'Second Reader' });
const PASSWORD_CHANGE = Object.freeze({ currentPassword: 'current-password', newPassword: 'new-password' });
const AUTH_EVENTS = ['mpr-ui:auth:authenticated', 'mpr-ui:auth:unauthenticated', 'mpr-ui:auth:error', 'mpr-ui:account:disabled'];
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

function createAuthConfig(tauthUrl = AUTH_ORIGIN) {
  return {
    tauthUrl,
    tenantId: 'check-tenant',
    logoutPath: '/auth/logout',
    sessionPath: SESSION_PATH,
    providers: {
      google: { enabled: true, clientId: 'check-client', loginPath: '/auth/google', noncePath: '/auth/nonce' },
      apple: { enabled: false },
      password: { enabled: true },
    },
    password: {
      loginPath: '/auth/password/login',
      signupPath: '/auth/password/signup',
      verifyEmailPath: '/auth/password/verify-email',
      resetStartPath: '/auth/password/reset/start',
      resetCompletePath: '/auth/password/reset/complete',
    },
    account: {
      passwordChangePath: PASSWORD_CHANGE_PATH,
      passwordLinkStartPath: '/auth/account/password/link/start',
      passwordLinkVerifyPath: '/auth/account/password/link/verify',
      googleLinkPath: '/auth/account/google/link',
      unlinkPath: '/auth/account/unlink',
      disablePath: DISABLE_PATH,
    },
  };
}

/** @param {number} status @param {object} [body] */
function reply(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

/** Handles the rejection of an action that the test completes later. @param {Promise<{ status: string }>} action */
const outcomeOf = (action) => action.then((result) => result.status, (failure) => failure.code);

/** Runs every promise callback that is ready. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Mounts a controller for a signed-in user in a focused tab. The test supplies each TAuth response.
 * @param {{ withTauthClient?: boolean }} [options]
 */
async function openTab(options = {}) {
  delete require.cache[BUNDLE_PATH];
  delete globalThis['MPRUI'];
  require(BUNDLE_PATH);
  const storage = new Map();
  const page = { isVisible: true, isFocused: true };
  const windowTarget = new EventTarget();
  const documentTarget = Object.assign(new EventTarget(), { hasFocus: () => page.isFocused });
  Object.defineProperty(documentTarget, 'hidden', { get: () => !page.isVisible });
  const lockNames = [];
  setBrowserGlobal('window', windowTarget);
  setBrowserGlobal('document', documentTarget);
  setBrowserGlobal('location', { origin: 'https://app.example.test' });
  setBrowserGlobal('localStorage', {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  });
  setBrowserGlobal('navigator', {
    locks: {
      request: async (name, ...rest) => {
        lockNames.push(name);
        return rest.at(-1)();
      },
    },
  });
  const bootstrapCalls = [];
  if (options.withTauthClient) {
    setBrowserGlobal('initAuthClient', async (config) => bootstrapCalls.push(config));
  }
  /** @type {{ path: string, respond: (response: Response) => Promise<void>, fail: () => Promise<void> }[]} */
  const requests = [];
  setBrowserGlobal('fetch', (url) => new Promise((resolve, reject) => {
    requests.push({
      path: new URL(String(url)).pathname,
      respond: (response) => { resolve(response); return settle(); },
      fail: () => { reject(new TypeError('network failure')); return settle(); },
    });
  }));
  const events = [];
  const host = Object.assign(new EventTarget(), { setAttribute() {}, removeAttribute() {} });
  for (const name of AUTH_EVENTS) {
    host.addEventListener(name, (event) => events.push({ type: name, detail: event['detail'] }));
  }
  const controller = globalThis['MPRUI'].createAuthHeader(host, createAuthConfig());
  await settle();
  controller.setAuthenticatedForTesting(FIRST_USER);
  events.length = 0;
  const tab = {
    controller,
    storage,
    lockNames,
    bootstrapCalls,
    requests,
    events,
    paths: () => requests.map((request) => request.path),
    /** Chrome sends these events in this order when the user changes the tab. */
    leave: () => {
      page.isFocused = false;
      windowTarget.dispatchEvent(new Event('blur'));
      page.isVisible = false;
      documentTarget.dispatchEvent(new Event('visibilitychange'));
    },
    show: () => {
      page.isVisible = true;
      documentTarget.dispatchEvent(new Event('visibilitychange'));
    },
    focus: () => {
      page.isFocused = true;
      windowTarget.dispatchEvent(new Event('focus'));
    },
    comeBack: () => {
      tab.show();
      tab.focus();
      return settle();
    },
    loseFocus: () => {
      page.isFocused = false;
      windowTarget.dispatchEvent(new Event('blur'));
    },
    /** The document keeps its focus while a frame has it. */
    enterFrame: () => windowTarget.dispatchEvent(new Event('blur')),
    reconnect: () => {
      windowTarget.dispatchEvent(new Event('online'));
      return settle();
    },
  };
  return tab;
}

for (const { label, response, profile, status, events } of [
  { label: 'keeps the account of the same user without an event', response: () => reply(200, { ...FIRST_USER, expires: '2100-01-01T00:00:00Z' }), profile: FIRST_USER, status: 'authenticated', events: [] },
  {
    label: 'publishes the user who signed in from another tab',
    response: () => reply(200, SECOND_USER),
    profile: SECOND_USER,
    status: 'authenticated',
    events: [{ type: 'mpr-ui:auth:authenticated', detail: { profile: SECOND_USER } }],
  },
  {
    label: 'signs out when the session ended',
    response: () => reply(204),
    profile: null,
    status: 'unauthenticated',
    events: [{ type: 'mpr-ui:auth:unauthenticated', detail: { profile: null } }],
  },
  { label: 'keeps the account during a service failure', response: () => reply(503), profile: FIRST_USER, status: 'authenticated', events: [] },
  { label: 'keeps the account during a network failure', response: null, profile: FIRST_USER, status: 'authenticated', events: [] },
  {
    label: 'keeps the account and reports a permanent rejection',
    response: () => reply(401),
    profile: FIRST_USER,
    status: 'authenticated',
    events: [{ type: 'mpr-ui:auth:error', detail: { code: 'mpr-ui.auth.session_recovery_failed', message: 'TAuth could not confirm the signed-in account', status: 401 } }],
  },
  {
    label: 'keeps the account and reports an invalid profile',
    response: () => reply(200, []),
    profile: FIRST_USER,
    status: 'authenticated',
    events: [{ type: 'mpr-ui:auth:error', detail: { code: 'mpr-ui.auth.session_recovery_invalid_profile', message: 'TAuth could not confirm the signed-in account', status: 200 } }],
  },
]) {
  test(`a return to the tab ${label}`, async () => {
    const tab = await openTab();
    tab.leave();
    await tab.comeBack();
    assert.deepEqual(tab.paths(), [SESSION_PATH]);
    assert.deepEqual(tab.lockNames, ['mpr-ui:auth:recovery:v2:' + RECOVERY_SCOPE]);
    await (response ? tab.requests[0].respond(response()) : tab.requests[0].fail());
    assert.deepEqual(tab.controller.state.profile, profile);
    assert.equal(tab.controller.state.status, status);
    assert.deepEqual(tab.events, events);
    assert.equal(tab.storage.has(RESTORE_HINT_KEY), profile !== null);
    tab.controller.destroy();
  });
}

test('a confirmed account needs no session request until the user leaves the page', async () => {
  const tab = await openTab();
  await tab.comeBack();
  await tab.reconnect();
  assert.deepEqual(tab.paths(), []);

  tab.leave();
  await tab.comeBack();
  await tab.requests[0].respond(reply(200, FIRST_USER));
  await tab.comeBack();
  await tab.reconnect();
  assert.deepEqual(tab.paths(), [SESSION_PATH]);

  const pendingAction = tab.controller.performAccountAction('password-change', PASSWORD_CHANGE);
  assert.deepEqual(tab.paths(), [SESSION_PATH, PASSWORD_CHANGE_PATH]);
  await tab.requests[1].respond(reply(200, FIRST_USER));
  assert.deepEqual(await pendingAction, { action: 'password-change', status: 'updated' });
  tab.controller.destroy();
});

test('only the page with focus checks the account without an account action', async () => {
  const tab = await openTab();
  tab.leave();
  await tab.reconnect();
  tab.show();
  await tab.reconnect();
  assert.deepEqual(tab.paths(), []);
  tab.focus();
  await settle();
  assert.deepEqual(tab.paths(), [SESSION_PATH]);
  tab.controller.destroy();
});

test('a user who leaves from a frame inside the page is checked again', async () => {
  const tab = await openTab();
  tab.enterFrame();
  const pendingAction = tab.controller.performAccountAction('password-change', PASSWORD_CHANGE);
  await settle();
  await tab.requests[0].respond(reply(200, FIRST_USER));
  await tab.requests[1].respond(reply(200, FIRST_USER));
  await pendingAction;
  // The window reports no second blur when the user leaves from the frame.
  tab.focus();
  const outcome = outcomeOf(tab.controller.performAccountAction('disable', {}));
  await settle();
  assert.deepEqual(tab.paths(), [SESSION_PATH, PASSWORD_CHANGE_PATH, SESSION_PATH]);
  await tab.requests[2].respond(reply(200, SECOND_USER));
  assert.equal(await outcome, 'mpr-ui.auth.recovery_lifecycle_changed');
  assert.deepEqual(tab.paths(), [SESSION_PATH, PASSWORD_CHANGE_PATH, SESSION_PATH]);
  assert.deepEqual(tab.controller.state.profile, SECOND_USER);
  tab.controller.destroy();
});

test('a sign-in after a return to a signed-out page confirms the account', async () => {
  const tab = await openTab();
  tab.controller.setUnauthenticatedForTesting();
  tab.leave();
  await tab.comeBack();
  const pendingLogin = tab.controller.performPasswordAction('login', { email: FIRST_USER.user_email, password: 'first-password' });
  const loginRequest = tab.requests.findIndex((request) => request.path === '/auth/password/login');
  await tab.requests[loginRequest].respond(reply(200, FIRST_USER));
  await pendingLogin;
  assert.deepEqual(tab.paths().slice(loginRequest + 1), [SESSION_PATH]);
  await tab.requests[loginRequest + 1].respond(reply(200, FIRST_USER));
  void tab.controller.performAccountAction('password-change', PASSWORD_CHANGE).catch(() => {});
  assert.equal(tab.paths().at(-1), PASSWORD_CHANGE_PATH);
  tab.controller.destroy();
});

test('events during a running check report its failure once', async () => {
  const tab = await openTab();
  tab.leave();
  await tab.comeBack();
  await tab.reconnect();
  assert.deepEqual(tab.paths(), [SESSION_PATH]);
  await tab.requests[0].respond(reply(403));
  assert.deepEqual(tab.events.map((event) => event.type), ['mpr-ui:auth:error']);
  tab.controller.destroy();
});

for (const { label, end } of [
  { label: 'a sign-out', end: (controller) => { void controller.signOut(); } },
  { label: 'the removal of the controller', end: (controller) => controller.destroy() },
]) {
  test(`a check that fails after ${label} reports nothing`, async () => {
    const tab = await openTab();
    tab.leave();
    await tab.comeBack();
    end(tab.controller);
    await tab.requests[0].respond(reply(403));
    assert.deepEqual(tab.events, []);
    tab.controller.destroy();
  });
}

test('a removed controller sends the last edit of its user, and later actions check the session', async () => {
  const tab = await openTab();
  tab.controller.destroy();
  const lastEdit = outcomeOf(tab.controller.performAccountAction('password-change', PASSWORD_CHANGE));
  assert.deepEqual(tab.paths(), [PASSWORD_CHANGE_PATH]);
  await settle();
  const laterAction = outcomeOf(tab.controller.performAccountAction('disable', {}));
  await settle();
  assert.deepEqual(tab.paths(), [PASSWORD_CHANGE_PATH, SESSION_PATH]);
  await tab.requests[1].respond(reply(200, SECOND_USER));
  assert.equal(await laterAction, 'mpr-ui.auth.recovery_lifecycle_changed');
  await tab.requests[0].respond(reply(200, FIRST_USER));
  assert.equal(await lastEdit, 'mpr-ui.auth.recovery_lifecycle_changed');
  assert.deepEqual(tab.paths(), [PASSWORD_CHANGE_PATH, SESSION_PATH]);
  assert.deepEqual(tab.events, []);
});

for (const { label, session, sends, error, profile } of [
  { label: 'is sent for the same user', session: () => reply(200, FIRST_USER), sends: true, error: null, profile: FIRST_USER },
  { label: 'is rejected for another user', session: () => reply(200, SECOND_USER), sends: false, error: 'mpr-ui.auth.recovery_lifecycle_changed', profile: SECOND_USER },
  { label: 'is rejected after the session ended', session: () => reply(204), sends: false, error: 'mpr-ui.auth.recovery_lifecycle_changed', profile: null },
  { label: 'is rejected while TAuth cannot confirm the account', session: () => reply(503), sends: false, error: 'mpr-ui.auth.session_recovery_failed', profile: FIRST_USER },
]) {
  for (const { place, move } of [
    { place: 'during the check of a return', move: async (tab) => { tab.leave(); await tab.comeBack(); } },
    { place: 'on a page without focus', move: async (tab) => { tab.loseFocus(); } },
  ]) {
    test(`an account action ${place} ${label}`, async () => {
      const tab = await openTab();
      await move(tab);
      const outcome = outcomeOf(tab.controller.performAccountAction('password-change', PASSWORD_CHANGE));
      await settle();
      assert.deepEqual(tab.paths(), [SESSION_PATH]);
      await tab.requests[0].respond(session());
      assert.deepEqual(tab.paths(), sends ? [SESSION_PATH, PASSWORD_CHANGE_PATH] : [SESSION_PATH]);
      if (sends) await tab.requests[1].respond(reply(200, FIRST_USER));
      assert.equal(await outcome, error ?? 'updated');
      assert.deepEqual(tab.controller.state.profile, profile);
      tab.controller.destroy();
    });
  }
}

test('a page without focus checks the account before every account action', async () => {
  const tab = await openTab();
  tab.loseFocus();
  for (const expectedPaths of [1, 2].map((count) => Array(count).fill([SESSION_PATH, PASSWORD_CHANGE_PATH]).flat())) {
    const pendingAction = tab.controller.performAccountAction('password-change', PASSWORD_CHANGE);
    await settle();
    await tab.requests.at(-1).respond(reply(200, FIRST_USER));
    await tab.requests.at(-1).respond(reply(200, FIRST_USER));
    await pendingAction;
    assert.deepEqual(tab.paths(), expectedPaths);
  }
  tab.controller.destroy();
});

test('a check that started before the user left does not confirm the account', async () => {
  const tab = await openTab();
  tab.leave();
  await tab.comeBack();
  tab.leave();
  await tab.comeBack();
  assert.deepEqual(tab.paths(), [SESSION_PATH, SESSION_PATH]);
  await tab.requests[0].respond(reply(200, FIRST_USER));
  const outcome = outcomeOf(tab.controller.performAccountAction('password-change', PASSWORD_CHANGE));
  await settle();
  assert.deepEqual(tab.paths(), [SESSION_PATH, SESSION_PATH]);
  await tab.requests[1].respond(reply(200, SECOND_USER));
  assert.equal(await outcome, 'mpr-ui.auth.recovery_lifecycle_changed');
  assert.deepEqual(tab.controller.state.profile, SECOND_USER);
  tab.controller.destroy();
});

for (const { label, start, move } of [
  { label: 'the user leaves the page', start: async (tab) => { tab.leave(); await tab.comeBack(); }, move: async (tab) => { tab.leave(); } },
  { label: 'the user returns to the page', start: async (tab) => { tab.leave(); }, move: (tab) => tab.comeBack() },
]) {
  for (const { sessionUser, expectedOutcome, sends } of [
    { sessionUser: FIRST_USER, expectedOutcome: 'disabled', sends: true },
    { sessionUser: SECOND_USER, expectedOutcome: 'mpr-ui.auth.recovery_lifecycle_changed', sends: false },
  ]) {
    test(`an action of the first user repeats its check for ${sessionUser.user_id} when ${label}`, async () => {
      const tab = await openTab();
      await start(tab);
      const outcome = outcomeOf(tab.controller.performAccountAction('disable', {}));
      await settle();
      await move(tab);
      await tab.requests[0].respond(reply(200, FIRST_USER));
      assert.deepEqual(tab.paths(), [SESSION_PATH, SESSION_PATH]);
      await tab.requests[1].respond(reply(200, sessionUser));
      assert.deepEqual(tab.paths(), [SESSION_PATH, SESSION_PATH, ...(sends ? [DISABLE_PATH] : [])]);
      if (sends) await tab.requests[2].respond(reply(204));
      assert.equal(await outcome, expectedOutcome);
      tab.controller.destroy();
    });
  }
}

for (const { label, response } of [
  { label: 'an ended session', response: () => reply(204) },
  { label: 'another user', response: () => reply(200, SECOND_USER) },
  { label: 'a permanent rejection', response: () => reply(403) },
]) {
  test(`a check that reports ${label} after the user left changes nothing`, async () => {
    const tab = await openTab();
    tab.leave();
    await tab.comeBack();
    tab.leave();
    await tab.requests[0].respond(response());
    assert.deepEqual(tab.controller.state.profile, FIRST_USER);
    assert.deepEqual(tab.events, []);
    assert.equal(tab.storage.has(RESTORE_HINT_KEY), true);
    tab.controller.destroy();
  });
}

test('a repeated focus or visibility event does not repeat the check', async () => {
  const tab = await openTab();
  tab.leave();
  await tab.comeBack();
  await tab.comeBack();
  assert.deepEqual(tab.paths(), [SESSION_PATH]);
  await tab.requests[0].respond(reply(200, SECOND_USER));
  await tab.comeBack();
  assert.deepEqual(tab.paths(), [SESSION_PATH]);
  assert.deepEqual(tab.controller.state.profile, SECOND_USER);
  tab.controller.destroy();
});

test('a reconnection repeats a check that failed', async () => {
  const tab = await openTab();
  tab.leave();
  await tab.comeBack();
  await tab.requests[0].fail();
  await tab.reconnect();
  assert.deepEqual(tab.paths(), [SESSION_PATH, SESSION_PATH]);
  await tab.requests[1].respond(reply(200, SECOND_USER));
  assert.deepEqual(tab.controller.state.profile, SECOND_USER);
  tab.controller.destroy();
});

for (const { label, signIn } of [
  { label: 'password', signIn: (controller) => controller.performPasswordAction('login', { email: SECOND_USER.user_email, password: 'second-password' }) },
  { label: 'Google', signIn: (controller) => controller.handleCredential({ credential: 'second-credential' }, 'second-nonce') },
]) {
  test(`a ${label} sign-in on this page is newer than a running check`, async () => {
    const tab = await openTab();
    tab.leave();
    await tab.comeBack();
    const pendingSignIn = signIn(tab.controller);
    await tab.requests[1].respond(reply(200, SECOND_USER));
    await pendingSignIn;
    const pendingAction = tab.controller.performAccountAction('password-change', PASSWORD_CHANGE);
    await tab.requests[0].respond(reply(204));
    assert.deepEqual(tab.controller.state.profile, SECOND_USER);
    assert.deepEqual(tab.events.map((event) => event.type), ['mpr-ui:auth:authenticated']);
    // The new account gets its own check, and its action waits for that check.
    assert.equal(tab.paths()[2], SESSION_PATH);
    await tab.requests[2].respond(reply(200, SECOND_USER));
    await tab.requests[3].respond(reply(200, SECOND_USER));
    assert.deepEqual(await pendingAction, { action: 'password-change', status: 'updated' });
    tab.controller.destroy();
  });
}

test('a late result of an earlier action does not confirm the account', async () => {
  const tab = await openTab();
  const firstAction = tab.controller.performAccountAction('password-change', PASSWORD_CHANGE);
  tab.leave();
  await tab.comeBack();
  await tab.requests[0].respond(reply(200, FIRST_USER));
  await firstAction;
  const outcome = outcomeOf(tab.controller.performAccountAction('disable', {}));
  await settle();
  assert.deepEqual(tab.paths(), [PASSWORD_CHANGE_PATH, SESSION_PATH]);
  await tab.requests[1].respond(reply(200, SECOND_USER));
  assert.equal(await outcome, 'mpr-ui.auth.recovery_lifecycle_changed');
  assert.deepEqual(tab.paths(), [PASSWORD_CHANGE_PATH, SESSION_PATH]);
  assert.deepEqual(tab.controller.state.profile, SECOND_USER);
  tab.controller.destroy();
});

test('an account action that waits during a sign-out is not sent', async () => {
  const tab = await openTab();
  tab.leave();
  await tab.comeBack();
  const outcome = outcomeOf(tab.controller.performAccountAction('disable', {}));
  const signedOut = tab.controller.signOut();
  await tab.requests[0].respond(reply(200, FIRST_USER));
  assert.equal(await outcome, 'mpr-ui.auth.recovery_lifecycle_changed');
  assert.deepEqual(tab.paths(), [SESSION_PATH, '/auth/logout']);
  await tab.requests[1].respond(reply(204));
  await signedOut;
  assert.equal(tab.controller.state.status, 'unauthenticated');
  tab.controller.destroy();
});

test('an account action fails when another tab holds the recovery lock', async () => {
  const tab = await openTab();
  const lockTimeouts = [];
  globalThis.navigator.locks.request = async (_name, options) => {
    options.signal.throwIfAborted();
    lockTimeouts.push(options.signal);
    throw new DOMException('The lock wait ended', 'TimeoutError');
  };
  tab.loseFocus();
  await assert.rejects(tab.controller.performAccountAction('disable', {}), { code: 'mpr-ui.auth.session_recovery_failed' });
  assert.equal(lockTimeouts.length, 1);
  assert.deepEqual(tab.paths(), []);
  assert.deepEqual(tab.controller.state.profile, FIRST_USER);
  tab.controller.destroy();
});

for (const { label, sessionUser, sentActions } of [
  { label: 'repeats the action for the same user', sessionUser: FIRST_USER, sentActions: 2 },
  { label: 'keeps the action from another user', sessionUser: SECOND_USER, sentActions: 1 },
]) {
  test(`a session that another tab renewed ${label}`, async () => {
    const tab = await openTab();
    const outcome = outcomeOf(tab.controller.performAccountAction('password-change', PASSWORD_CHANGE));
    await settle();
    // The other tab completes its renewal after this page captured its own state.
    globalThis.navigator.locks.request = async (_name, ...rest) => {
      tab.storage.set(RECOVERY_RECORD_KEY, JSON.stringify({ generation: 1, status: 'authenticated', responseStatus: 200 }));
      return rest.at(-1)();
    };
    tab.leave();
    await tab.requests[0].respond(reply(401));
    await settle();
    assert.deepEqual(tab.paths(), [PASSWORD_CHANGE_PATH, SESSION_PATH]);
    await tab.requests[1].respond(reply(200, sessionUser));
    if (sentActions === 2) await tab.requests[2].respond(reply(200, FIRST_USER));
    assert.equal(await outcome, sentActions === 2 ? 'updated' : 'mpr-ui.auth.recovery_lifecycle_changed');
    assert.equal(tab.paths().filter((requestPath) => requestPath === PASSWORD_CHANGE_PATH).length, sentActions);
    assert.deepEqual(tab.controller.state.profile, { ...sessionUser });
    tab.controller.destroy();
  });
}

test('a check of an obsolete controller lifecycle changes nothing', async () => {
  const tab = await openTab();
  tab.leave();
  await tab.comeBack();
  tab.controller.updateOptions(createAuthConfig('https://next-auth.example.test'));
  tab.controller.setAuthenticatedForTesting(FIRST_USER);
  const pendingAction = tab.controller.performAccountAction('password-change', PASSWORD_CHANGE);
  await tab.requests[0].respond(reply(200, SECOND_USER));
  assert.deepEqual(tab.controller.state.profile, FIRST_USER);
  assert.deepEqual(tab.paths(), [SESSION_PATH, SESSION_PATH]);
  await tab.requests[1].respond(reply(200, FIRST_USER));
  await tab.requests[2].respond(reply(200, FIRST_USER));
  assert.deepEqual(await pendingAction, { action: 'password-change', status: 'updated' });

  tab.controller.destroy();
  const requestCount = tab.requests.length;
  tab.leave();
  await tab.comeBack();
  assert.equal(tab.requests.length, requestCount);
});

test('a page with the TAuth browser client checks the account and keeps its bootstrap', async () => {
  const tab = await openTab({ withTauthClient: true });
  assert.equal(tab.bootstrapCalls.length, 1);
  tab.leave();
  await tab.comeBack();
  await tab.requests[0].respond(reply(200, SECOND_USER));
  assert.deepEqual(tab.controller.state.profile, SECOND_USER);

  tab.controller.setUnauthenticatedForTesting();
  tab.leave();
  await tab.comeBack();
  assert.deepEqual(tab.paths(), [SESSION_PATH]);
  assert.equal(tab.bootstrapCalls.length, 1);
  tab.controller.destroy();
});
