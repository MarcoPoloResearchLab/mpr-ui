// @ts-check
'use strict';

const { test, expect } = require('./support/browserCoverage');
const { visitConfigLoaderFixture, runtimeSessionUrl } = require('./support/fixturePage');

const AUTH_ORIGIN = 'https://auth.fixture.test';
const PROFILE_PATH = '/auth/account';
const SESSION_PATH = new URL(runtimeSessionUrl).pathname;
const RESPONSE_HEADERS = {
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type,x-requested-with,x-tauth-tenant',
  'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
  'access-control-allow-origin': 'https://static.fixture.test',
};
// TAuth uses the email as the account name until the user chooses one.
const UNNAMED_PROFILE = { user_id: 'name-reader', user_email: 'reader@example.test', display: 'reader@example.test' };

/**
 * Keeps the account name as TAuth does and records each profile update.
 * @param {import('@playwright/test').Page} page
 * @param {{ sessionValid?: boolean, beforeResponse?: (name: string) => Promise<unknown> }} [service]
 * @returns {Promise<{ path: string, method: string, body: object|null }[]>}
 */
async function routeAccountProfile(page, service = {}) {
  const requests = [];
  let sessionValid = service.sessionValid !== false;
  let accountName = UNNAMED_PROFILE.display;
  await page.route((url) => url.origin === AUTH_ORIGIN && [SESSION_PATH, PROFILE_PATH].includes(url.pathname), async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: RESPONSE_HEADERS });
    const path = new URL(request.url()).pathname;
    const body = request.postDataJSON();
    requests.push({ path, method: request.method(), body });
    if (path === SESSION_PATH) {
      sessionValid = true;
      return route.fulfill({ headers: RESPONSE_HEADERS, json: { ...UNNAMED_PROFILE, display: accountName } });
    }
    if (!sessionValid) return route.fulfill({ status: 401, headers: RESPONSE_HEADERS });
    await service.beforeResponse?.(body.display_name);
    if (Array.from(body.display_name).length > 200) {
      return route.fulfill({ status: 422, headers: RESPONSE_HEADERS, json: { error: 'invalid_display_name' } });
    }
    accountName = body.display_name;
    return route.fulfill({ headers: RESPONSE_HEADERS, json: { ...UNNAMED_PROFILE, display: accountName, state: 'active' } });
  });
  return requests;
}

/**
 * Mounts the name editor beside a user menu for a signed-in user of the fixture's auth owner.
 * @param {import('@playwright/test').Page} page
 * @param {string} [locale]
 */
async function mountNameEditor(page, locale = 'en') {
  await page.evaluate(({ locale, profile }) => {
    const owner = document.querySelector('#fixture-config-login-button');
    window['MPRUI'].testing.authenticate(owner, profile);
    window['accountEvents'] = [];
    for (const name of ['mpr-ui:account-panel:submit', 'mpr-ui:account-panel:status', 'mpr-ui:account:updated']) {
      document.addEventListener(name, (event) => window['accountEvents'].push(event['detail']));
    }
    const userMenu = document.createElement('mpr-user');
    userMenu.setAttribute('display-mode', 'avatar-full-name');
    userMenu.setAttribute('logout-url', '/');
    userMenu.setAttribute('logout-label', 'Sign out');
    userMenu.setAttribute('auth-target', '#fixture-config-login-button');
    userMenu.setAttribute('auth-config', owner.getAttribute('auth-config'));
    const panel = document.createElement('mpr-account-panel');
    panel.setAttribute('action', 'name-change');
    panel.setAttribute('locale', locale);
    panel.setAttribute('auth-target', '#fixture-config-login-button');
    panel.setAttribute('auth-config', owner.getAttribute('auth-config'));
    document.body.append(userMenu, panel);
  }, { locale, profile: UNNAMED_PROFILE });
  return page.locator('mpr-account-panel');
}

/** @param {{ method: string, body: object|null }[]} requests */
const savedNames = (requests) => requests.filter((request) => request.method === 'PATCH').map((request) => request.body['display_name']);

for (const copy of [
  { locale: 'en', title: 'Change your name', name: 'Your name', ready: 'Changes are saved automatically.', saved: 'Saved.', invalid: 'Enter a name of 1 to 200 characters.' },
  { locale: 'ru', title: 'Изменение имени', name: 'Ваше имя', ready: 'Изменения сохраняются автоматически.', saved: 'Сохранено.', invalid: 'Введите имя длиной от 1 до 200 символов.' },
  { locale: 'bg', title: 'Промяна на името', name: 'Вашето име', ready: 'Промените се запазват автоматично.', saved: 'Запазено.', invalid: 'Въведете име с дължина от 1 до 200 знака.' },
]) {
  test(`a user who skipped the name adds and changes it in ${copy.locale}`, async ({ page }) => {
    await visitConfigLoaderFixture(page);
    const requests = await routeAccountProfile(page);
    const panel = await mountNameEditor(page, copy.locale);
    const nameField = panel.getByRole('textbox', { name: copy.name, exact: true });
    const status = panel.getByRole('status');
    const menuName = page.locator('mpr-user [data-mpr-user="name"]');
    await expect(panel.getByRole('heading', { name: copy.title, exact: true })).toBeVisible();
    await expect(nameField).toHaveValue('');
    await expect(nameField).toHaveAttribute('autocomplete', 'name');
    await expect(panel.getByRole('button')).toHaveCount(0);
    await expect(status).toHaveText(copy.ready);
    await expect(menuName).toHaveText('reader@example.test');

    await nameField.pressSequentially('Мария');
    await expect(status).toHaveText(copy.saved);
    await expect(menuName).toHaveText('Мария');
    await expect(nameField).toBeFocused();
    await nameField.pressSequentially(' O’Neil');
    await nameField.press('Enter');
    await expect(menuName).toHaveText('Мария O’Neil');
    await expect(nameField).toHaveValue('Мария O’Neil');

    await nameField.fill('я'.repeat(201));
    await nameField.blur();
    await expect(status).toHaveText(copy.invalid);
    await expect(panel).toHaveAttribute('data-mpr-account-panel-error', 'invalid_display_name');
    await nameField.fill('');
    await nameField.press('Enter');
    await expect(panel).toHaveAttribute('data-mpr-account-panel-error', 'mpr-ui.account.display_name_required');
    await expect(status).toHaveText(copy.invalid);
    await expect(menuName).toHaveText('Мария O’Neil');

    expect(savedNames(requests)).toEqual(['Мария', 'Мария O’Neil', 'я'.repeat(201)]);
    const events = await page.evaluate(() => window['accountEvents']);
    expect(events.slice(0, 3)).toEqual([
      { action: 'name-change' },
      { action: 'name-change', status: 'updated' },
      { action: 'name-change', status: 'success' },
    ]);
    expect(JSON.stringify(events)).not.toContain('Мария');
  });
}

test('an edit during a slow save stays in the field and is saved next', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  let releaseFirstSave;
  const firstSave = new Promise((resolve) => { releaseFirstSave = resolve; });
  const requests = await routeAccountProfile(page, {
    beforeResponse: (name) => (name === 'First' ? firstSave : Promise.resolve()),
  });
  const panel = await mountNameEditor(page);
  const nameField = panel.getByLabel('Your name', { exact: true });
  await nameField.fill('First');
  await nameField.press('Enter');
  await expect(panel.getByRole('status')).toHaveText('Saving…');
  await nameField.fill('Second');
  await nameField.press('Enter');
  expect(savedNames(requests)).toEqual(['First']);
  releaseFirstSave();
  await expect.poll(() => savedNames(requests)).toEqual(['First', 'Second']);
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  await expect(nameField).toHaveValue('Second');
  await expect(nameField).toBeFocused();
});

test('an expired session renews and saves the name once', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  const requests = await routeAccountProfile(page, { sessionValid: false });
  const panel = await mountNameEditor(page);
  const nameField = panel.getByLabel('Your name', { exact: true });
  await nameField.fill('Renewed Reader');
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  await expect(nameField).toHaveValue('Renewed Reader');
  expect(requests.map((request) => [request.method, request.path])).toEqual([
    ['PATCH', PROFILE_PATH], ['GET', SESSION_PATH], ['PATCH', PROFILE_PATH],
  ]);
});

test('a name that fails offline is kept and saved after the connection returns', async ({ page, context }) => {
  await visitConfigLoaderFixture(page);
  const requests = await routeAccountProfile(page);
  const panel = await mountNameEditor(page);
  const nameField = panel.getByLabel('Your name', { exact: true });
  await page.route(AUTH_ORIGIN + PROFILE_PATH, (route) => route.abort('internetdisconnected'), { times: 1 });
  await context.setOffline(true);
  await nameField.fill('Offline Reader');
  await expect(panel.getByRole('status')).toHaveText('Couldn’t save your name. Press Enter to try again.');
  await expect(nameField).toHaveValue('Offline Reader');
  await context.setOffline(false);
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  expect(savedNames(requests)).toEqual(['Offline Reader']);
});

test('a saved name keeps the password that the user types in another account form', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  await routeAccountProfile(page);
  const panel = await mountNameEditor(page);
  await panel.evaluate((element) => {
    const passwordPanel = /** @type {HTMLElement} */ (element.cloneNode(false));
    passwordPanel.id = 'password-panel';
    passwordPanel.setAttribute('action', 'password-change');
    element.after(passwordPanel);
  });
  const currentPassword = page.locator('#password-panel').getByLabel('Current password', { exact: true });
  await panel.first().getByLabel('Your name', { exact: true }).fill('Form Reader');
  await currentPassword.fill('typed-current-password');
  await expect(panel.first().getByRole('status')).toHaveText('Saved.');
  await expect(currentPassword).toHaveValue('typed-current-password');
  await expect(currentPassword).toBeFocused();
});
