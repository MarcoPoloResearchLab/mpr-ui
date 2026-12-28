// @ts-check

const { readFileSync } = require('node:fs');
const { extname, join } = require('node:path');
const { test, expect } = require('./support/browserCoverage');
const { googleIdentityStub } = require('./support/fixturePage');

const DEMO_ORIGIN = 'https://ui.mprlab.com';
const AUTH_ORIGIN = 'https://tauth-api.mprlab.com';
const AUTH_PATH = '/demo/tauth-demo.html';
const AUTH_URL = DEMO_ORIGIN + AUTH_PATH;
const AUTH_CONFIG_PATH = '/demo/config-ui.yaml';
const STAGING_ORIGIN = 'https://mpr-ui-staging.example.test';
const PARSER_URL = 'https://cdn.jsdelivr.net/npm/js-yaml@5.4.1/dist/browser/js-yaml.umd.min.js';
const GOOGLE_URL = 'https://accounts.google.com/gsi/client';
const REPOSITORY_ROOT = join(__dirname, '../..');
const JS_TYPE = 'text/javascript';
const SOURCE_TYPES = { '.html': 'text/html', '.js': JS_TYPE, '.css': 'text/css', '.yaml': 'text/yaml' };
const AUTH_ASSETS = new Set([
  '/demo/tauth-demo.html',
  '/demo/tauth-demo.css',
  '/demo/tauth-demo.js',
  '/demo/demo.css',
  '/demo/demo.js',
  '/demo/constants.js',
  '/js/core/backendClient.js',
  '/demo/auth-constants.js',
  '/demo/auth-provider-chooser.js',
  '/demo/status-panel.js',
  '/demo/tauth-settings-modal.js',
  AUTH_CONFIG_PATH,
  '/mpr-ui.js',
  '/mpr-ui.css',
  '/mpr-ui-config.js',
]);
const FIXTURE_PROFILE = Object.freeze({
  user_id: 'fixture-user',
  user_email: 'fixture@example.test',
  display: 'Fixture Account',
});
const FIXTURE_GOOGLE_SUBJECT = '109183750949212349080';
const FIXTURE_GOOGLE_CREDENTIAL = googleCredential(FIXTURE_GOOGLE_SUBJECT);
const AUTHENTICATING_POSTS = new Set([
  '/auth/password/login',
  '/auth/password/verify-email',
  '/auth/password/reset/complete',
  '/auth/account/password/link/verify',
]);

/** @param {string} subject */
function googleCredential(subject) {
  const claims = Buffer.from(JSON.stringify({ sub: subject, email: 'linked@example.test' }));
  return 'fixture-header.' + claims.toString('base64url') + '.fixture-signature';
}

/**
 * Serves the real demo assets under the selected origin and substitutes only
 * the TAuth HTTP boundary and provider dependencies.
 * @param {import('@playwright/test').Page} page
 * @param {{origin?: string, configYaml?: string, beforeUnlinkResponse?: () => Promise<unknown>}} [options]
 */
async function stubAuthDemo(page, { origin = DEMO_ORIGIN, configYaml, beforeUnlinkResponse } = {}) {
  let authenticated = false;
  let googleLinked = false;
  let accountName = FIXTURE_PROFILE.display;
  /** @type {Array<{path: string, body: unknown}>} */
  const authRequests = [];

  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.href === DEMO_ORIGIN + '/.mprlab-release.json') {
      return route.fulfill({ json: { schema_version: 2, version: 'v4.3.22' } });
    }
    if (url.href === PARSER_URL) {
      return route.fulfill({
        path: join(REPOSITORY_ROOT, 'node_modules/js-yaml/dist/browser/js-yaml.umd.min.js'),
        contentType: JS_TYPE,
      });
    }
    if (url.href === GOOGLE_URL) {
      return route.fulfill({ body: googleIdentityStub, contentType: JS_TYPE });
    }
    if (url.origin === origin && url.pathname === AUTH_CONFIG_PATH && configYaml) {
      return route.fulfill({ body: configYaml, contentType: SOURCE_TYPES['.yaml'] });
    }
    if (url.origin === origin && AUTH_ASSETS.has(url.pathname)) {
      return route.fulfill({
        path: join(REPOSITORY_ROOT, url.pathname.slice(1)),
        contentType: SOURCE_TYPES[extname(url.pathname)],
      });
    }
    if (url.origin !== AUTH_ORIGIN) return route.abort();

    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
      'access-control-allow-headers': 'content-type,x-requested-with,x-tauth-tenant',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });

    authRequests.push({ path: url.pathname, body: request.postDataJSON() });
    if (AUTHENTICATING_POSTS.has(url.pathname)) {
      authenticated = true;
      return route.fulfill({ json: FIXTURE_PROFILE, headers });
    }
    switch (url.pathname) {
      case '/auth/nonce':
        return route.fulfill({ json: { nonce: 'fixture-demo-nonce' }, headers });
      case '/auth/session':
        return authenticated
          ? route.fulfill({ json: { ...FIXTURE_PROFILE, display: accountName }, headers })
          : route.fulfill({ status: 204, headers });
      case '/auth/password/signup':
      case '/auth/password/reset/start':
        return route.fulfill({ status: 202, json: {}, headers });
      case '/auth/logout':
        authenticated = false;
        return route.fulfill({ status: 204, headers });
      case '/auth/account':
        accountName = request.postDataJSON().display_name;
        return route.fulfill({ json: { ...FIXTURE_PROFILE, display: accountName, state: 'active' }, headers });
      case '/auth/account/password/change':
        return route.fulfill({ status: 400, headers, json: { message: 'Fixture rejected the password change' } });
      case '/auth/account/google/link':
        if (!authenticated || request.postDataJSON()?.google_id_token !== FIXTURE_GOOGLE_CREDENTIAL) {
          return route.fulfill({ status: 400, headers, json: { error: 'fixture.google_link_rejected' } });
        }
        googleLinked = true;
        return route.fulfill({ json: { ...FIXTURE_PROFILE, state: 'active' }, headers });
      case '/auth/account/unlink': {
        const link = request.postDataJSON();
        if (!authenticated || !googleLinked || link?.provider !== 'google' || link?.provider_id !== FIXTURE_GOOGLE_SUBJECT) {
          return route.fulfill({ status: 400, headers, json: { error: 'fixture.unlink_rejected' } });
        }
        googleLinked = false;
        await beforeUnlinkResponse?.();
        return route.fulfill({ json: { ...FIXTURE_PROFILE, display: 'Fixture Account After Unlink', state: 'active' }, headers });
      }
      default:
        return route.fulfill({ status: 404, headers });
    }
  });

  return authRequests;
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} url
 */
async function visitAuthDemo(page, url) {
  await page.goto(url);
  const navigation = page.getByRole('navigation', { name: 'Demo suite' });
  await expect(navigation.getByRole('link', { name: 'Authentication', exact: true }))
    .toHaveAttribute('aria-current', 'page');
}

/** @param {import('@playwright/test').Locator} owner */
async function signInWithEmail(owner) {
  await owner.getByRole('button', { name: 'Continue with email', exact: true }).click();
  const login = owner.locator('mpr-password-auth[mode="login"]');
  await login.getByLabel('Email', { exact: true }).fill(FIXTURE_PROFILE.user_email);
  await login.getByLabel('Password', { exact: true }).fill('Synthetic-Original-1');
  await login.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} credential
 */
async function linkGoogle(page, credential) {
  await page.locator('[data-auth-flow]').selectOption('google-link');
  const googleButton = page.locator('mpr-account-panel [data-mpr-google-sentinel]');
  await googleButton.click();
  await googleButton.evaluate((control, proof) => {
    window['google'].accounts.id.__callback({ credential: proof, state: control.getAttribute('data-google-state') });
  }, credential);
}

test('a staging origin in the canonical YAML starts live authentication through one config load', async ({ page }) => {
  const config = readFileSync(join(REPOSITORY_ROOT, AUTH_CONFIG_PATH.slice(1)), 'utf8');
  const stagingConfig = config.replace(`"${DEMO_ORIGIN}"`, `"${STAGING_ORIGIN}"`);
  const authRequests = await stubAuthDemo(page, { origin: STAGING_ORIGIN, configYaml: stagingConfig });
  const requestedPaths = [];
  page.on('request', (request) => requestedPaths.push(new URL(request.url()).pathname));

  await visitAuthDemo(page, STAGING_ORIGIN + AUTH_PATH + '?view=sign-in');
  await expect(page.locator('[data-auth-live]')).toBeVisible();
  await expect(page.locator('[data-demo-auth-status]')).toHaveText('Signed out');
  await expect(page.getByRole('navigation', { name: 'Sign-in placement' })).toBeVisible();
  expect(requestedPaths.filter((path) => path === AUTH_CONFIG_PATH)).toHaveLength(1);
  await expect.poll(() => authRequests.some((request) => request.path === '/auth/nonce')).toBe(true);
  await expect.poll(() => requestedPaths.includes('/gsi/client')).toBe(true);
  expect(requestedPaths.indexOf('/mpr-ui-config.js')).toBeLessThan(requestedPaths.indexOf(AUTH_CONFIG_PATH));
  expect(requestedPaths.indexOf(AUTH_CONFIG_PATH)).toBeLessThan(requestedPaths.indexOf('/mpr-ui.js'));
  expect(requestedPaths.indexOf('/mpr-ui.js')).toBeLessThan(requestedPaths.indexOf('/gsi/client'));
});

for (const [port, view] of [['4178', 'sign-in'], ['4179', 'account']]) {
  test('authentication remains a static preview on port ' + port, async ({ page }) => {
    const origin = 'http://127.0.0.1:' + port;
    await stubAuthDemo(page, { origin });
    const requestedPaths = [];
    page.on('request', (request) => requestedPaths.push(new URL(request.url()).pathname));

    await visitAuthDemo(page, origin + AUTH_PATH + '?view=' + view);
    await expect(page.getByText('Static preview', { exact: true })).toBeVisible();
    await expect(page.locator('[data-config-url]')).toHaveCount(0);
    expect(requestedPaths.filter((path) => path === AUTH_CONFIG_PATH)).toHaveLength(1);
    expect(requestedPaths).not.toContain('/mpr-ui.js');
    expect(requestedPaths).not.toContain('/gsi/client');
    expect(requestedPaths.some((path) => path.startsWith('/auth/'))).toBe(false);
  });
}

test('a failed live bootstrap replaces the pending session view', async ({ page }) => {
  await stubAuthDemo(page);
  await page.route(DEMO_ORIGIN + '/mpr-ui-config.js', (route) => route.abort());

  await visitAuthDemo(page, AUTH_URL + '?view=sign-in');
  await expect(page.getByRole('alert')).toHaveText('The authentication example failed to load.');
  await expect(page.locator('[data-auth-live]')).toBeHidden();
});

const PASSWORD_CHALLENGES = [
  {
    action: 'verify-email',
    endpoint: '/auth/password/verify-email',
    submitLabel: 'Verify email',
    payload: { token: 'fixture-verify-email' },
  },
  {
    action: 'reset-complete',
    endpoint: '/auth/password/reset/complete',
    submitLabel: 'Reset password',
    payload: { token: 'fixture-reset-complete', password: 'Synthetic-Replacement-1' },
  },
];

for (const challenge of PASSWORD_CHALLENGES) {
  test('email challenge selects and submits the ' + challenge.action + ' form', async ({ page }) => {
    const authRequests = await stubAuthDemo(page);
    const challengeUrl = AUTH_URL + '?auth_action=' + challenge.action;
    await visitAuthDemo(page, challengeUrl + '#token=' + challenge.payload.token);

    const form = page.locator('mpr-password-auth[mode="' + challenge.action + '"]');
    await expect(page.locator('[data-auth-flow]')).toHaveValue(challenge.action);
    await expect(page.getByRole('navigation', { name: 'Sign-in placement' })).toBeHidden();
    await expect(page).toHaveURL(challengeUrl);
    expect(authRequests.some((request) => request.path === challenge.endpoint)).toBe(false);
    if (challenge.payload.password) {
      await form.getByLabel('New password', { exact: true }).fill(challenge.payload.password);
    }
    await form.getByRole('button', { name: challenge.submitLabel, exact: true }).click();
    await expect.poll(() => authRequests.find((request) => request.path === challenge.endpoint)?.body)
      .toEqual(challenge.payload);
    await expect(page.locator('[data-demo-auth-status]')).toHaveText('Signed in');
  });
}

test('standalone keeps a pending account challenge through sign-in and preserves placement through logout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const authRequests = await stubAuthDemo(page);
  const challengeUrl = AUTH_URL + '?auth_action=password-link-verify&surface=standalone';
  const token = 'fixture-link-token';
  await visitAuthDemo(page, challengeUrl + '#token=' + token);

  const status = page.locator('[data-demo-auth-status]');
  const flowPicker = page.locator('[data-auth-flow]');
  const owner = page.locator('mpr-login-button#demo-auth-owner');
  const account = page.locator('mpr-account-panel[action="password-link-verify"]');
  const linkGuidance = page.getByText('After Apple sign-in, follow the original verification link again.');
  await expect(flowPicker).toHaveValue('password-link-verify');
  await expect(page.getByRole('navigation', { name: 'Sign-in placement' })).toBeHidden();
  await expect(account).toHaveAttribute('data-mpr-account-panel-status', 'unauthenticated');
  await expect(linkGuidance).toBeVisible();
  await expect(page).toHaveURL(challengeUrl + '#token=' + token);

  await signInWithEmail(owner);
  await expect(status).toHaveText('Signed in');
  await expect(linkGuidance).toBeHidden();

  await expect(page).toHaveURL(challengeUrl);
  await account.getByRole('button', { name: 'Link password', exact: true }).click();
  await expect.poll(() => authRequests.find((request) => request.path === '/auth/account/password/link/verify')?.body)
    .toEqual({ token });

  await visitAuthDemo(page, AUTH_URL + '?view=account&surface=standalone');
  await expect(status).toHaveText('Signed in');
  expect(authRequests.some((request) => request.path === '/auth/session')).toBe(true);
  await flowPicker.selectOption('password-change');
  const passwordChange = page.locator('mpr-account-panel[action="password-change"]');
  await passwordChange.getByLabel('Current password', { exact: true }).fill('Synthetic-Original-1');
  await passwordChange.getByLabel('New password', { exact: true }).fill('Synthetic-Replacement-1');
  await passwordChange.getByRole('button', { name: 'Change password', exact: true }).click();
  await expect(passwordChange).toHaveAttribute('data-mpr-account-panel-status', 'error');
  await expect(owner).toHaveAttribute('data-mpr-auth-status', 'authenticated');
  await expect(status).toHaveText('Signed in');

  await flowPicker.selectOption('unlink');
  const unlink = page.locator('mpr-account-panel[action="unlink"]');
  await expect(unlink).toBeAttached();
  await expect(unlink).not.toHaveAttribute('identities', /.+/);
  await expect(unlink.locator('option')).toHaveCount(0);
  await expect(unlink.getByRole('button', { name: 'Remove identity' })).toHaveCount(0);
  await expect(page.getByText('Link Google on this page to make it available for removal.')).toBeVisible();
  expect(authRequests.some((request) => request.path === '/auth/account/unlink')).toBe(false);

  const userMenuTrigger = page.locator('mpr-user [data-mpr-user="trigger"]');
  await userMenuTrigger.click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Escape');

  await userMenuTrigger.click();
  await page.locator('mpr-user [data-mpr-user="logout"]').click();
  await expect(page).toHaveURL(AUTH_URL + '?view=sign-in&surface=standalone');
  await expect(status).toHaveText('Signed out');
  await expect(owner).toHaveCount(1);
  await expect(flowPicker).toHaveValue('login');
  expect(authRequests.filter((request) => request.path === '/auth/logout')).toHaveLength(1);

  const appleReturnUrl = await owner.evaluate(async (element) => {
    const providerAction = await window['MPRUI'].testing.prepareRedirectProvider(element, 'apple');
    return new URL(providerAction.url).searchParams.get('return_to');
  });
  expect(appleReturnUrl).toBe(AUTH_URL + '?view=sign-in&surface=standalone');

  await page.getByRole('button', { name: 'Email flows' }).click();
  await page.locator('[data-auth-flow-slot] mpr-password-auth').getByRole('button', { name: 'Forgot password?' }).click();
  await expect(flowPicker).toHaveValue('reset-start');
  await flowPicker.selectOption('signup');
  await expect(page.locator('mpr-password-auth[mode="signup"]').getByRole('button', { name: 'Create account' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('the account view opens with name editing and keeps the new name after a reload', async ({ page }) => {
  const authRequests = await stubAuthDemo(page);
  await visitAuthDemo(page, AUTH_URL + '?view=account&surface=standalone');
  const flowPicker = page.locator('[data-auth-flow]');
  await expect(flowPicker).toHaveValue('name-change');
  await signInWithEmail(page.locator('#demo-auth-owner'));
  const panel = page.locator('mpr-account-panel[action="name-change"]');
  const nameField = panel.getByLabel('Your name', { exact: true });
  await expect(nameField).toHaveValue('Fixture Account');
  await nameField.fill('Renamed Account');
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  expect(authRequests.filter((request) => request.path === '/auth/account').map((request) => request.body))
    .toEqual([{ display_name: 'Renamed Account' }]);
  await page.reload();
  await expect(nameField).toHaveValue('Renamed Account');
});

test('the account view unlinks only a successfully linked Google method in the current account', async ({ page }) => {
  const authRequests = await stubAuthDemo(page);
  await visitAuthDemo(page, AUTH_URL + '?view=account&surface=standalone');
  const flowPicker = page.locator('[data-auth-flow]');
  const status = page.locator('[data-demo-auth-status]');
  await signInWithEmail(page.locator('#demo-auth-owner'));
  await expect(status).toHaveText('Signed in');

  const unlink = page.locator('mpr-account-panel[action="unlink"]');
  await linkGoogle(page, googleCredential('rejected-fixture-subject'));
  await expect(page.locator('mpr-account-panel')).toHaveAttribute('data-mpr-account-panel-status', 'error');
  await flowPicker.selectOption('unlink');
  await expect(unlink.getByRole('button', { name: 'Remove identity' })).toHaveCount(0);

  await page.evaluate(() => {
    window['accountEventDetails'] = [];
    for (const name of ['mpr-ui:auth:authenticated', 'mpr-ui:auth:status-change', 'mpr-ui:account:updated', 'mpr-ui:account-panel:status']) {
      document.addEventListener(name, (event) => window['accountEventDetails'].push(event['detail']));
    }
  });
  await linkGoogle(page, FIXTURE_GOOGLE_CREDENTIAL);
  await expect.poll(() => page.evaluate(() => window['accountEventDetails'].some((event) => event?.action === 'google-link'))).toBe(true);
  await flowPicker.selectOption('unlink');
  await expect(unlink.getByRole('option', { name: 'Google' })).toHaveAttribute('value', '0');
  expect(await unlink.getAttribute('identities')).toBeNull();
  expect(await page.content()).not.toContain(FIXTURE_GOOGLE_SUBJECT);
  const publicState = await page.evaluate(() => JSON.stringify([
    window['accountEventDetails'], Object.entries(localStorage), Object.entries(sessionStorage),
  ]));
  expect(publicState).not.toContain(FIXTURE_GOOGLE_SUBJECT);
  expect(publicState).not.toContain(FIXTURE_GOOGLE_CREDENTIAL);

  await unlink.getByRole('button', { name: 'Remove identity' }).click();
  await expect.poll(() => authRequests.find((request) => request.path === '/auth/account/unlink')?.body)
    .toEqual({ provider: 'google', provider_id: FIXTURE_GOOGLE_SUBJECT });
  await expect(unlink.getByRole('option')).toHaveCount(0);
  const unlinkStatuses = await page.evaluate(() => window['accountEventDetails']
    .filter((detail) => detail?.action === 'unlink' && detail?.status !== 'updated'));
  expect(unlinkStatuses).toEqual([{ action: 'unlink', status: 'success' }]);
  await expect(status).toHaveText('Signed in');

  await page.evaluate(() => { window['accountEventDetails'] = []; });
  await linkGoogle(page, FIXTURE_GOOGLE_CREDENTIAL);
  await expect.poll(() => page.evaluate(() => window['accountEventDetails'].some((event) => event?.action === 'google-link'))).toBe(true);
  await page.locator('#demo-auth-owner').evaluate((owner, profile) => {
    window['MPRUI'].testing.authenticate(owner, { ...profile, user_id: 'another-fixture-user' });
  }, FIXTURE_PROFILE);
  await flowPicker.selectOption('unlink');
  await expect(unlink.getByRole('button', { name: 'Remove identity' })).toHaveCount(0);
});

test('a delayed unlink response preserves a later link for the same Google account', async ({ page }) => {
  let releaseUnlinkResponse;
  const heldUnlinkResponse = new Promise((resolve) => { releaseUnlinkResponse = resolve; });
  const authRequests = await stubAuthDemo(page, { beforeUnlinkResponse: () => heldUnlinkResponse });
  await visitAuthDemo(page, AUTH_URL + '?view=account&surface=standalone');
  const flowPicker = page.locator('[data-auth-flow]');
  const unlink = page.locator('mpr-account-panel[action="unlink"]');
  await signInWithEmail(page.locator('#demo-auth-owner'));
  await expect(page.locator('[data-demo-auth-status]')).toHaveText('Signed in');
  await page.evaluate(() => {
    window['accountUpdates'] = [];
    document.addEventListener('mpr-ui:account:updated', (event) => window['accountUpdates'].push(event['detail'].action));
  });

  await linkGoogle(page, FIXTURE_GOOGLE_CREDENTIAL);
  await expect.poll(() => page.evaluate(() => window['accountUpdates'])).toEqual(['google-link']);
  await flowPicker.selectOption('unlink');

  try {
    await unlink.getByRole('button', { name: 'Remove identity' }).click();
    await expect.poll(() => authRequests.some((request) => request.path === '/auth/account/unlink')).toBe(true);
    await linkGoogle(page, FIXTURE_GOOGLE_CREDENTIAL);
    await expect.poll(() => page.evaluate(() => window['accountUpdates'])).toEqual(['google-link', 'google-link']);
  } finally {
    releaseUnlinkResponse();
  }

  await expect.poll(() => page.evaluate(() => window['accountUpdates'])).toEqual(['google-link', 'google-link', 'unlink']);
  await flowPicker.selectOption('unlink');
  await expect(unlink.getByRole('option', { name: 'Google' })).toHaveAttribute('value', '0');
});

for (const surface of ['standalone', 'header']) {
  test('the ' + surface + ' example is the only session owner and shows one email form', async ({ page }) => {
    await stubAuthDemo(page);
    await visitAuthDemo(page, AUTH_URL + '?view=sign-in&surface=' + surface);
    await expect(page.locator('[data-demo-header] mpr-header')).toHaveCount(1);
    await expect(page.locator('mpr-header[auth-config],mpr-login-button[auth-config]')).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'View source' })).toHaveAttribute('href', /blob\/v4\.3\.22\/demo\/tauth-demo.html$/);
    await expect(page.locator('mpr-password-auth:visible')).toHaveCount(0);
    await page.locator('#demo-auth-owner').getByRole('button', { name: 'Continue with email' }).click();
    await expect(page.locator('mpr-password-auth:visible')).toHaveCount(1);
  });
}

test('session restoration leaves an explicit email challenge visible', async ({ page }) => {
  await stubAuthDemo(page);
  await visitAuthDemo(page, AUTH_URL + '?view=sign-in');
  await signInWithEmail(page.locator('#demo-auth-owner'));
  const status = page.locator('[data-demo-auth-status]');
  await expect(status).toHaveText('Signed in');
  await visitAuthDemo(page, AUTH_URL + '?auth_action=verify-email#token=fixture-verify-email');
  await expect(status).toHaveText('Signed in');
  const verify = page.getByRole('button', { name: 'Verify email', exact: true });
  await expect(verify).toBeVisible();
  await verify.click();
  await expect(page.locator('[data-auth-owner-slot]')).toBeVisible();
});

for (const { action, submitLabel, message } of [
  { action: 'signup', submitLabel: 'Create account', message: 'Completed.' },
  { action: 'reset-start', submitLabel: 'Send reset instructions', message: /^Check your email/ },
]) {
  test('a signed-in visitor sees the ' + action + ' confirmation', async ({ page }) => {
    await stubAuthDemo(page);
    await visitAuthDemo(page, AUTH_URL + '?view=sign-in');
    await signInWithEmail(page.locator('#demo-auth-owner'));
    const status = page.locator('[data-demo-auth-status]');
    await expect(status).toHaveText('Signed in');
    await page.goto('about:blank');
    await visitAuthDemo(page, AUTH_URL + '?view=sign-in#email-flows');
    await expect(status).toHaveText('Signed in');
    await page.locator('[data-auth-flow]').selectOption(action);
    const form = page.locator('[data-auth-flow-slot] mpr-password-auth');
    await form.getByLabel('Email', { exact: true }).fill(FIXTURE_PROFILE.user_email);
    if (action === 'signup') await form.getByLabel('Password', { exact: true }).fill('Synthetic-Original-1');
    await form.getByRole('button', { name: submitLabel, exact: true }).click();
    await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
    await expect(form.getByText(message)).toBeVisible();
    await page.getByRole('button', { name: 'Back to session' }).click();
    await expect(page.locator('[data-auth-owner-slot]')).toBeVisible();
  });
}

test('the header email form fits the narrowest phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await stubAuthDemo(page);
  await visitAuthDemo(page, AUTH_URL + '?view=sign-in');
  const owner = page.locator('#demo-auth-owner');
  await owner.getByRole('button', { name: 'Continue with email' }).click();
  const popup = owner.locator('[data-mpr-auth-email-panel]');
  await expect(popup).toBeVisible();
  const bounds = await popup.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
});
