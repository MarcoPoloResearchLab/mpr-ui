// @ts-check
'use strict';

const { test, expect } = require('./support/browserCoverage');
const { visitConfigLoaderFixture, runtimeSessionUrl } = require('./support/fixturePage');

const AUTH_ORIGIN = 'https://auth.fixture.test';
const SESSION_PATH = new URL(runtimeSessionUrl).pathname;
const LOGOUT_PATH = '/auth/logout';
const LOGIN_PATH = '/auth/password/login';
const ACCOUNT_PATH = '/auth/account';
const RESPONSE_HEADERS = {
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type,x-requested-with,x-tauth-tenant',
  'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
  'access-control-allow-origin': 'https://static.fixture.test',
};
const FIRST_USER = { user_id: 'first-reader', user_email: 'first@example.test', display: 'First Reader' };
const SECOND_USER = { user_id: 'second-reader', user_email: 'second@example.test', display: 'Second Reader' };

/**
 * @typedef {{ path: string, user: string|null }} ServiceRequest
 * @typedef {{ user: typeof FIRST_USER|null, requests: ServiceRequest[], holdSession: Promise<unknown>|null, isOffline: boolean }} TAuthService
 */

/**
 * Serves one TAuth session to every tab of the browser context, as a shared cookie does.
 * @param {import('@playwright/test').Page} page
 * @param {TAuthService} service
 */
async function routeSharedSession(page, service) {
  await page.route((url) => url.origin === AUTH_ORIGIN && (
    [SESSION_PATH, LOGOUT_PATH, LOGIN_PATH, ACCOUNT_PATH].includes(url.pathname) || url.pathname.startsWith(ACCOUNT_PATH + '/')
  ), async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: RESPONSE_HEADERS });
    const path = new URL(request.url()).pathname;
    service.requests.push({ path, user: service.user?.user_id ?? null });
    if (service.isOffline) return route.abort('internetdisconnected');
    if (path === SESSION_PATH) await service.holdSession;
    if (path === LOGIN_PATH) service.user = SECOND_USER;
    if (path === LOGOUT_PATH) service.user = null;
    if (!service.user || path.endsWith('/disable')) {
      service.user = null;
      return route.fulfill({ status: 204, headers: RESPONSE_HEADERS });
    }
    if (path === ACCOUNT_PATH) service.user = { ...service.user, display: request.postDataJSON().display_name };
    return route.fulfill({ headers: RESPONSE_HEADERS, json: service.user });
  });
}

/**
 * Playwright keeps every page focused. The fixture controls the focus state that the browser reports.
 * @param {import('@playwright/test').BrowserContext} context
 */
async function controlTabFocus(context) {
  await context.addInitScript(() => {
    let isActive = true;
    Object.defineProperty(document, 'hidden', { get: () => !isActive });
    document.hasFocus = () => isActive && !window['isFocusPending'];
    // Chrome sends these events in this order when the user changes the tab.
    window['leaveTab'] = () => {
      window['isFocusPending'] = true;
      window.dispatchEvent(new Event('blur'));
      isActive = false;
      document.dispatchEvent(new Event('visibilitychange'));
    };
    window['returnToTab'] = () => {
      isActive = true;
      document.dispatchEvent(new Event('visibilitychange'));
      window['isFocusPending'] = false;
      window.dispatchEvent(new Event('focus'));
    };
  });
}

/**
 * Opens a tab that restores the shared session and shows its user menu and one account element.
 * @param {import('@playwright/test').Page} page
 * @param {TAuthService} service
 * @param {{ tagName: string, attributes: Record<string, string> }} element
 */
async function openTab(page, service, element) {
  await visitConfigLoaderFixture(page);
  await routeSharedSession(page, service);
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('#fixture-config-login-button')).toHaveAttribute('data-mpr-auth-status', 'authenticated');
  await page.evaluate(({ tagName, attributes }) => {
    const owner = document.querySelector('#fixture-config-login-button');
    const userMenuAttributes = { 'display-mode': 'avatar-full-name', 'logout-url': '#signed-out', 'logout-label': 'Sign out' };
    for (const [name, values] of Object.entries({ 'mpr-user': userMenuAttributes, [tagName]: attributes })) {
      const mounted = document.createElement(name);
      mounted.setAttribute('auth-target', '#fixture-config-login-button');
      mounted.setAttribute('auth-config', owner.getAttribute('auth-config'));
      for (const [attribute, value] of Object.entries(values)) mounted.setAttribute(attribute, value);
      document.body.append(mounted);
    }
  }, element);
  await expect(userName(page)).toHaveText(service.user?.display ?? '');
}

/** @param {import('@playwright/test').Page} page */
const userName = (page) => page.locator('mpr-user [data-mpr-user="name"]');

/** @param {TAuthService} service */
const accountRequests = (service) => service.requests.filter((request) => request.path.startsWith(ACCOUNT_PATH));

/** @param {TAuthService} service */
const sessionRequestCount = (service) => service.requests.filter((request) => request.path === SESSION_PATH).length;

/** @returns {TAuthService} */
const createService = () => ({ user: FIRST_USER, requests: [], holdSession: null, isOffline: false });

/**
 * Leaves the first tab and replaces the shared session in a second tab through the user interface.
 * @param {import('@playwright/test').Page} firstTab
 * @param {TAuthService} service
 */
async function signInAsSecondUser(firstTab, service) {
  const secondTab = await firstTab.context().newPage();
  await firstTab.evaluate(() => window['leaveTab']());
  await openTab(secondTab, service, { tagName: 'mpr-password-auth', attributes: { mode: 'login' } });
  await secondTab.locator('[data-mpr-user="trigger"]').click();
  await secondTab.locator('[data-mpr-user="logout"]').click();
  const loginForm = secondTab.locator('mpr-password-auth[mode="login"]').last();
  await loginForm.getByLabel('Email').fill(SECOND_USER.user_email);
  await loginForm.getByLabel('Password').fill('second-password');
  await loginForm.locator('button[type="submit"]').click();
  await expect(userName(secondTab)).toHaveText(SECOND_USER.display);
  await secondTab.evaluate(() => window['leaveTab']());
}

for (const { action, attributes, edit } of [
  {
    action: 'password-change',
    attributes: {},
    edit: async (/** @type {import('@playwright/test').Locator} */ panel) => {
      await panel.getByLabel('Current password', { exact: true }).fill('first-current-password');
      await panel.getByLabel('New password', { exact: true }).fill('first-new-password');
    },
  },
  { action: 'disable', attributes: {}, edit: async () => {} },
  {
    action: 'unlink',
    attributes: { identities: JSON.stringify([{ provider: 'google', providerId: 'first-google-subject', label: 'Google' }]) },
    edit: async (/** @type {import('@playwright/test').Locator} */ panel) => {
      await panel.locator('select').selectOption({ label: 'Google' });
    },
  },
]) {
  test(`a ${action} form never acts on the user who signed in from another tab`, async ({ context, page }) => {
    await controlTabFocus(context);
    const service = createService();
    await openTab(page, service, { tagName: 'mpr-account-panel', attributes: { action, ...attributes } });
    const panel = page.locator('mpr-account-panel');
    await edit(panel);
    await signInAsSecondUser(page, service);

    let finishSessionCheck;
    service.holdSession = new Promise((resolve) => { finishSessionCheck = resolve; });
    await page.evaluate(() => window['returnToTab']());
    await panel.locator('button[type="submit"]').click();
    finishSessionCheck();

    await expect(userName(page)).toHaveText(SECOND_USER.display);
    await expect(panel).toHaveAttribute('data-mpr-account-panel-status', 'ready');
    for (const input of await panel.locator('input[type="password"]').all()) {
      await expect(input).toHaveValue('');
    }
    expect(accountRequests(service)).toEqual([]);
    expect(service.user).toEqual(SECOND_USER);
  });
}

test('a user who returns to the same account keeps the form and needs one session request', async ({ context, page }) => {
  await controlTabFocus(context);
  const service = createService();
  await openTab(page, service, { tagName: 'mpr-account-panel', attributes: { action: 'password-change' } });
  const panel = page.locator('mpr-account-panel');
  const currentPassword = panel.getByLabel('Current password', { exact: true });
  await currentPassword.fill('first-current-password');
  await panel.getByLabel('New password', { exact: true }).fill('first-new-password');
  service.requests.length = 0;

  await page.evaluate(() => {
    window['leaveTab']();
    window['returnToTab']();
  });
  await expect.poll(() => sessionRequestCount(service)).toBe(1);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(currentPassword).toHaveValue('first-current-password');
  await panel.locator('button[type="submit"]').click();
  await expect(panel.getByRole('status')).toHaveText('Completed.');
  expect(service.requests).toEqual([
    { path: SESSION_PATH, user: FIRST_USER.user_id },
    { path: ACCOUNT_PATH + '/password/change', user: FIRST_USER.user_id },
  ]);
});

test('a network failure keeps the user signed in and holds back the account action', async ({ context, page }) => {
  await controlTabFocus(context);
  const service = createService();
  await openTab(page, service, { tagName: 'mpr-account-panel', attributes: { action: 'disable' } });
  const panel = page.locator('mpr-account-panel');
  await signInAsSecondUser(page, service);

  service.isOffline = true;
  await page.evaluate(() => window['returnToTab']());
  await panel.locator('button[type="submit"]').click();
  await expect(panel).toHaveAttribute('data-mpr-account-panel-status', 'error');
  await expect(userName(page)).toHaveText(FIRST_USER.display);
  expect(accountRequests(service)).toEqual([]);

  service.isOffline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(userName(page)).toHaveText(SECOND_USER.display);
  await expect(panel).toHaveAttribute('data-mpr-account-panel-status', 'ready');
  expect(accountRequests(service)).toEqual([]);
});

test('an unsaved name never reaches the user who signed in from another tab', async ({ context, page }) => {
  await controlTabFocus(context);
  const service = createService();
  await openTab(page, service, { tagName: 'mpr-account-panel', attributes: { action: 'name-change' } });
  const panel = page.locator('mpr-account-panel');
  const nameField = panel.getByLabel('Your name', { exact: true });
  service.isOffline = true;
  await nameField.fill('First Draft');
  await nameField.press('Enter');
  await expect(panel).toHaveAttribute('data-mpr-account-panel-status', 'error');
  service.isOffline = false;
  await signInAsSecondUser(page, service);
  service.requests.length = 0;

  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(userName(page)).toHaveText(SECOND_USER.display);
  await expect(nameField).toHaveValue(SECOND_USER.display);
  expect(accountRequests(service)).toEqual([]);
  expect(service.user).toEqual(SECOND_USER);
});

test('a page that the user closes right after typing still sends the name', async ({ context, page }) => {
  await controlTabFocus(context);
  const service = createService();
  await openTab(page, service, { tagName: 'mpr-account-panel', attributes: { action: 'name-change' } });

  // The browser finishes this request without the page, so the page records that it sent the request.
  const reloaded = page.waitForEvent('load');
  await page.evaluate(() => {
    const sendRequest = window.fetch;
    window.fetch = (url, init) => {
      sessionStorage.setItem('last-request', JSON.stringify({ path: new URL(String(url)).pathname, keepalive: init.keepalive, body: init.body }));
      return sendRequest(url, init);
    };
    const nameField = document.querySelector('mpr-account-panel input');
    nameField.value = 'Last Edit';
    nameField.dispatchEvent(new Event('input', { bubbles: true }));
    window.location.reload();
  });
  await reloaded;
  expect(JSON.parse(await page.evaluate(() => sessionStorage.getItem('last-request')))).toEqual({
    path: ACCOUNT_PATH,
    keepalive: true,
    body: JSON.stringify({ display_name: 'Last Edit' }),
  });
});
