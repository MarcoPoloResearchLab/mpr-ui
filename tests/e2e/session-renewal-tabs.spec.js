// @ts-check
'use strict';

const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { test: base, expect } = require('./support/browserCoverage');

const BUNDLE_SOURCE = readFileSync(join(__dirname, '../../mpr-ui.js'), 'utf8');
const SERVICE_HOST = '127.0.0.1';
const PAGE_PATH = '/';
const BUNDLE_PATH = '/mpr-ui.js';
const SESSION_PATH = '/auth/session';
const PROTECTED_PATH = '/api/protected';
const ACCESS_COOKIE = 'app_session';
const REFRESH_COOKIE = 'app_refresh';
const TENANT_ID = 'renewal-tenant';
const READER = { user_id: 'reader', user_email: 'reader@example.test', display: 'Reader' };

/**
 * @typedef {{
 *   origin: string,
 *   accessToken: string|null,
 *   refreshToken: string,
 *   renewalCount: number,
 *   isSignInRevoked: boolean,
 *   sessionHold: Promise<void>,
 * }} TAuthService
 */

/** @param {string} origin */
function renderPage(origin) {
  const authConfig = JSON.stringify({
    tauthUrl: origin,
    tenantId: TENANT_ID,
    logoutPath: '/auth/logout',
    sessionPath: SESSION_PATH,
    providers: {
      google: { enabled: false },
      apple: { enabled: true, startPath: '/auth/apple/start', returnTo: 'current-origin', label: 'Sign in with Apple' },
      password: { enabled: false },
    },
  });
  return `<!doctype html>
<title>Session renewal fixture</title>
<link rel="icon" href="data:," />
<mpr-login-button auth-config='${authConfig}'></mpr-login-button>
<script src="${BUNDLE_PATH}"></script>`;
}

/** @param {import('node:http').IncomingMessage} request */
function readCookies(request) {
  return new Map((request.headers.cookie ?? '').split('; ').map((cookie) => {
    const [name, value] = cookie.split('=');
    return [name, value];
  }));
}

/**
 * Applies the TAuth session rule. A refresh token works once, and its second use revokes the sign-in.
 * @param {TAuthService} service
 * @param {Map<string, string>} cookies
 * @returns {{ status: number, headers: Record<string, string|string[]> }}
 */
function readSession(service, cookies) {
  if (service.accessToken && cookies.get(ACCESS_COOKIE) === service.accessToken) {
    return { status: 200, headers: {} };
  }
  if (cookies.get(REFRESH_COOKIE) !== service.refreshToken) {
    service.isSignInRevoked = true;
  }
  if (service.isSignInRevoked) {
    return { status: 204, headers: {} };
  }
  service.renewalCount += 1;
  service.accessToken = `access-${service.renewalCount}`;
  service.refreshToken = `refresh-${service.renewalCount}`;
  return {
    status: 200,
    headers: {
      'set-cookie': [
        `${ACCESS_COOKIE}=${service.accessToken}; Path=/; HttpOnly`,
        `${REFRESH_COOKIE}=${service.refreshToken}; Path=/auth; HttpOnly`,
      ],
    },
  };
}

/**
 * Serves the page and its TAuth session from one origin, so the browser sends and replaces real cookies.
 * @type {import('@playwright/test').TestType<import('@playwright/test').PlaywrightTestArgs & { service: TAuthService }, {}>}
 */
const test = base.extend({
  service: async ({}, use) => {
    /** @type {TAuthService} */
    const service = {
      origin: '',
      accessToken: 'access-0',
      refreshToken: 'refresh-0',
      renewalCount: 0,
      isSignInRevoked: false,
      sessionHold: Promise.resolve(),
    };
    const server = createServer(async (request, response) => {
      const cookies = readCookies(request);
      if (request.url === PAGE_PATH) {
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(renderPage(service.origin));
        return;
      }
      if (request.url === BUNDLE_PATH) {
        response.writeHead(200, { 'content-type': 'application/javascript' }).end(BUNDLE_SOURCE);
        return;
      }
      if (request.url === SESSION_PATH) {
        const { status, headers } = readSession(service, cookies);
        await service.sessionHold;
        response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
        response.end(status === 200 ? JSON.stringify(READER) : undefined);
        return;
      }
      const isAuthorized = request.url === PROTECTED_PATH && cookies.get(ACCESS_COOKIE) === service.accessToken;
      response.writeHead(isAuthorized ? 200 : 401).end();
    });
    await new Promise((resolve) => server.listen(0, SERVICE_HOST, () => resolve(undefined)));
    const address = /** @type {import('node:net').AddressInfo} */ (server.address());
    service.origin = `http://${SERVICE_HOST}:${address.port}`;
    await use(service);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  },
});

/** @param {import('@playwright/test').Page} tab */
const expectSignedIn = (tab) => expect(tab.locator('mpr-login-button')).toHaveAttribute('data-mpr-auth-status', 'authenticated');

/** @param {import('@playwright/test').Page} tab */
const reload = (tab) => tab.reload({ waitUntil: 'load' });

/**
 * @param {import('@playwright/test').Page} tab
 * @returns {Promise<number>} the final status of the protected request
 */
const requestProtectedData = (tab) => tab.evaluate(
  async (path) => (await window['MPRUI'].authenticatedFetch(document.querySelector('mpr-login-button'), path)).status,
  PROTECTED_PATH,
);

/**
 * Signs in on the first tab and opens the app in a second tab.
 * @param {import('@playwright/test').Page} firstTab
 * @param {TAuthService} service
 * @returns {Promise<import('@playwright/test').Page>} the second tab
 */
async function openSignedInTabs(firstTab, service) {
  const context = firstTab.context();
  await context.addCookies([
    { name: ACCESS_COOKIE, value: 'access-0', domain: SERVICE_HOST, path: '/' },
    { name: REFRESH_COOKIE, value: 'refresh-0', domain: SERVICE_HOST, path: '/auth' },
  ]);
  await firstTab.goto(service.origin);
  await firstTab.evaluate(
    (restoreHintKey) => localStorage.setItem(restoreHintKey, '1'),
    `tauth.restore.v1:${encodeURIComponent(service.origin)}:${TENANT_ID}`,
  );
  const secondTab = await context.newPage();
  await Promise.all([reload(firstTab), secondTab.goto(service.origin)]);
  await Promise.all([expectSignedIn(firstTab), expectSignedIn(secondTab)]);
  return secondTab;
}

for (const { scenario, startFirst, startSecond, results } of [
  { scenario: 'two tabs that load together', startFirst: reload, startSecond: reload, results: [] },
  { scenario: 'a page load during a protected-request renewal in another tab', startFirst: requestProtectedData, startSecond: reload, results: [200] },
  { scenario: 'a protected request during a page-load renewal in another tab', startFirst: reload, startSecond: requestProtectedData, results: [200] },
]) {
  test(`${scenario}: the expired session is renewed once and nobody is signed out`, async ({ page, service }) => {
    const secondTab = await openSignedInTabs(page, service);
    let sessionRequestCount = 0;
    page.context().on('request', (request) => {
      if (new URL(request.url()).pathname === SESSION_PATH) sessionRequestCount += 1;
    });
    const observerTab = await page.context().newPage();
    await observerTab.goto(service.origin + BUNDLE_PATH);
    /** A started check has sent its request or waits for the other tab. */
    const countStartedChecks = async () => {
      const locks = await observerTab.evaluate(() => navigator.locks.query());
      return sessionRequestCount + (locks.pending ?? []).length;
    };
    service.accessToken = null;
    /** @type {() => void} */
    let releaseSession = () => {};
    service.sessionHold = new Promise((resolve) => { releaseSession = resolve; });

    const firstResult = startFirst(page);
    await expect.poll(countStartedChecks).toBe(1);
    const secondResult = startSecond(secondTab);
    await expect.poll(countStartedChecks).toBe(2);
    releaseSession();

    const statuses = (await Promise.all([firstResult, secondResult])).filter((result) => typeof result === 'number');
    expect(statuses).toEqual(results);
    await Promise.all([expectSignedIn(page), expectSignedIn(secondTab)]);
    expect(service.isSignInRevoked).toBe(false);
    expect(service.renewalCount).toBe(1);
  });
}
