// @ts-check
'use strict';

const { test, expect } = require('./support/browserCoverage');
const { visitConfigLoaderFixture, runtimeSessionUrl } = require('./support/fixturePage');

const AUTH_ORIGIN = 'https://auth.fixture.test';
const GOOGLE_LINK_PATH = '/auth/account/google/link';
const PASSWORD_CHANGE_PATH = '/auth/account/password/change';
const SESSION_PATH = new URL(runtimeSessionUrl).pathname;
const RESPONSE_HEADERS = {
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type,x-requested-with,x-tauth-tenant',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-origin': 'https://static.fixture.test',
};
const IDENTITY = { user_id: 'account-reader', user_email: 'reader@example.test', display: 'Account Reader' };
// TAuth returns a different profile shape from the session and the account endpoints.
const SESSION_PROFILE = { ...IDENTITY, expires: '2100-01-01T00:00:00Z' };
const ACCOUNT_PROFILE = { ...IDENTITY, state: 'active' };

/**
 * Controls the TAuth session and account endpoints. TAuth rejects an expired session
 * with an empty HTTP 401 before it reads the account action.
 * @param {import('@playwright/test').Page} page
 * @param {{ sessionValid: boolean, renewable?: boolean, renewedUser?: string, rejection?: { status: number, error: string } }} service
 * @returns {Promise<{ path: string, body: object|null }[]>}
 */
async function routeAccountService(page, service) {
  const requests = [];
  let sessionValid = service.sessionValid;
  await page.route((url) => url.origin === AUTH_ORIGIN && (url.pathname === SESSION_PATH || url.pathname.startsWith('/auth/account/')), (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: RESPONSE_HEADERS });
    const path = new URL(request.url()).pathname;
    requests.push({ path, body: request.postDataJSON() });
    if (path === SESSION_PATH) {
      if (service.renewable === false) return route.fulfill({ status: 204, headers: RESPONSE_HEADERS });
      sessionValid = true;
      return route.fulfill({ headers: RESPONSE_HEADERS, json: { ...SESSION_PROFILE, user_id: service.renewedUser || IDENTITY.user_id } });
    }
    if (!sessionValid) return route.fulfill({ status: 401, headers: RESPONSE_HEADERS });
    if (service.rejection) {
      return route.fulfill({ status: service.rejection.status, headers: RESPONSE_HEADERS, json: { error: service.rejection.error } });
    }
    return route.fulfill({ headers: RESPONSE_HEADERS, json: ACCOUNT_PROFILE });
  });
  return requests;
}

/**
 * Mounts one account panel for a signed-in user of the fixture's auth owner.
 * @param {import('@playwright/test').Page} page
 * @param {string} action
 * @param {string=} locale
 */
async function mountAccountPanel(page, action, locale) {
  await page.evaluate(({ action, locale, profile }) => {
    const owner = document.querySelector('#fixture-config-login-button');
    window['MPRUI'].testing.authenticate(owner, profile);
    window['accountStatuses'] = [];
    document.addEventListener('mpr-ui:account-panel:status', (event) => window['accountStatuses'].push(event['detail']));
    const panel = document.createElement('mpr-account-panel');
    panel.setAttribute('action', action);
    panel.setAttribute('locale', locale);
    panel.setAttribute('auth-target', '#fixture-config-login-button');
    panel.setAttribute('auth-config', owner.getAttribute('auth-config'));
    document.body.append(panel);
  }, { action, locale: locale || 'en', profile: SESSION_PROFILE });
  return page.locator('mpr-account-panel');
}

/** @param {import('@playwright/test').Locator} panel */
async function selectGoogleAccount(panel) {
  const googleButton = panel.locator('[data-mpr-google-sentinel]');
  await googleButton.click();
  await googleButton.evaluate((control) => {
    Promise.resolve(window['google'].accounts.id.__callback({
      credential: 'google-link-credential', state: control.getAttribute('data-google-state'),
    })).catch(() => {});
  });
}

/** @param {import('@playwright/test').Page} page */
const accountStatuses = (page) => page.evaluate(() => window['accountStatuses']);

test('an expired session renews once and completes the Google link', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  const requests = await routeAccountService(page, { sessionValid: false });
  const panel = await mountAccountPanel(page, 'google-link');
  await selectGoogleAccount(panel);

  await expect(panel.getByRole('status')).toHaveText('Completed.');
  await expect(panel).toHaveAttribute('data-mpr-account-panel-status', 'success');
  expect(requests.map((request) => request.path)).toEqual([GOOGLE_LINK_PATH, SESSION_PATH, GOOGLE_LINK_PATH]);
  expect(requests[2].body).toEqual(requests[0].body);
  expect(await accountStatuses(page)).toEqual([{ action: 'google-link', status: 'success' }]);
});

test('a current session links Google without a renewal and keeps the result visible', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  const requests = await routeAccountService(page, { sessionValid: true });
  const panel = await mountAccountPanel(page, 'google-link');
  await selectGoogleAccount(panel);

  await expect(panel.getByRole('status')).toHaveText('Completed.');
  expect(requests.map((request) => request.path)).toEqual([GOOGLE_LINK_PATH]);
});

test('an ended session asks the user to sign in again', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  const requests = await routeAccountService(page, { sessionValid: false, renewable: false });
  const panel = await mountAccountPanel(page, 'google-link');
  await selectGoogleAccount(panel);

  await expect(panel).toHaveText('Sign in to manage this account.');
  await expect(panel).toHaveAttribute('data-mpr-account-panel-status', 'unauthenticated');
  expect(requests.map((request) => request.path)).toEqual([GOOGLE_LINK_PATH, SESSION_PATH]);
});

test('a session that renews for another user never receives the Google link', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  const requests = await routeAccountService(page, { sessionValid: false, renewedUser: 'another-reader' });
  const panel = await mountAccountPanel(page, 'google-link');
  await selectGoogleAccount(panel);

  await expect.poll(() => requests.map((request) => request.path)).toEqual([GOOGLE_LINK_PATH, SESSION_PATH]);
  await expect(panel).toHaveAttribute('data-mpr-account-panel-status', 'ready');
  await expect(panel.getByRole('status')).toHaveText('');
  expect(requests.filter((request) => request.path === GOOGLE_LINK_PATH)).toHaveLength(1);
});

test('a rejected account proof is not a session failure and is sent once', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  const requests = await routeAccountService(page, {
    sessionValid: true, rejection: { status: 401, error: 'invalid_password_credentials' },
  });
  const panel = await mountAccountPanel(page, 'password-change');
  await panel.getByLabel('Current password', { exact: true }).fill('incorrect-password');
  await panel.getByLabel('New password', { exact: true }).fill('replacement-password');
  await panel.getByRole('button', { name: 'Change password', exact: true }).click();

  await expect(panel.getByRole('status')).toHaveText('Unable to complete the request.');
  await expect(panel).toHaveAttribute('data-mpr-account-panel-error', 'invalid_password_credentials');
  expect(requests.map((request) => request.path)).toEqual([PASSWORD_CHANGE_PATH]);
});

for (const { locale, message } of [
  { locale: 'en', message: 'This sign-in method belongs to another account.' },
  { locale: 'ru', message: 'Этот способ входа принадлежит другому аккаунту.' },
  { locale: 'bg', message: 'Този начин на вход принадлежи на друг акаунт.' },
]) {
  test(`a Google account that belongs to another account is explained in ${locale}`, async ({ page }) => {
    await visitConfigLoaderFixture(page);
    const requests = await routeAccountService(page, {
      sessionValid: true, rejection: { status: 409, error: 'account_exists' },
    });
    const panel = await mountAccountPanel(page, 'google-link', locale);
    await selectGoogleAccount(panel);

    await expect(panel.getByRole('status')).toHaveText(message);
    await expect(panel).toHaveAttribute('data-mpr-account-panel-error', 'account_exists');
    expect(requests.map((request) => request.path)).toEqual([GOOGLE_LINK_PATH]);
  });
}
