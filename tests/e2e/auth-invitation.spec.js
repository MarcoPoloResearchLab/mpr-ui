// @ts-check
const { test, expect } = require('./support/browserCoverage');
const { visitConfigLoaderFixture } = require('./support/fixturePage');

const invitationPath = 'https://auth.fixture.test/auth/password/invitation-acceptances';
const localeCases = [
  { locale: 'en', title: 'Accept your invitation', submit: 'Accept invitation', password: 'New password', token: 'Challenge token' },
  { locale: 'ru', title: 'Принять приглашение', submit: 'Принять приглашение', password: 'Новый пароль', token: 'Код подтверждения' },
  { locale: 'bg', title: 'Приемане на поканата', submit: 'Приемане на поканата', password: 'Нова парола', token: 'Код за потвърждение' },
];

/** Mounts a tenant invitation recipient form using its existing auth owner. */
async function mountInvitation(page, locale) {
  await page.evaluate(locale => {
    const owner = document.querySelector('#fixture-config-login-button');
    const config = JSON.parse(owner.getAttribute('auth-config'));
    config.password.invitationCompletePath = '/auth/password/invitation-acceptances';
    owner.setAttribute('auth-config', JSON.stringify(config));
    window.__invitationEvents = [];
    for (const eventName of ['mpr-ui:password-auth:submit', 'mpr-ui:password-auth:status', 'mpr-ui:auth:authenticated', 'mpr-ui:auth:error']) {
      document.addEventListener(eventName, event => window.__invitationEvents.push({ type: event.type, detail: event.detail }));
    }
    const form = document.createElement('mpr-password-auth');
    form.id = 'invitation-form';
    form.setAttribute('mode', 'invitation-complete');
    form.setAttribute('locale', locale);
    form.setAttribute('auth-target', '#fixture-config-login-button');
    form.setAttribute('auth-config', owner.getAttribute('auth-config'));
    form.setAttribute('token-fragment-parameter', 'token');
    document.body.append(form);
  }, locale);
  return page.locator('#invitation-form');
}

for (const copy of localeCases) {
  test(`invitation form consumes a fragment only after mounting and authenticates in ${copy.locale}`, async ({ page }) => {
    const requests = [];
    const requestURLs = [];
    page.on('request', request => requestURLs.push(request.url()));
    await page.route(invitationPath, async route => {
      requests.push({ body: route.request().postDataJSON(), headers: route.request().headers() });
      await route.fulfill({
        status: 200,
        headers: { 'access-control-allow-credentials': 'true', 'access-control-allow-origin': 'https://static.fixture.test' },
        json: { user_id: 'invited-reader', user_email: 'invited@example.test', display: 'Invited reader' },
      });
    });
    await visitConfigLoaderFixture(page, 'auth=invitation#token=browser-invitation-secret&other=retained');
    expect(requests).toEqual([]);
    const form = await mountInvitation(page, copy.locale);
    await expect(form.getByRole('heading', { name: copy.title, exact: true })).toBeVisible();
    await expect(form.locator('form')).toHaveAttribute('lang', copy.locale);
    await expect(form.getByLabel(copy.token, { exact: true })).toHaveValue('browser-invitation-secret');
    expect(new URL(page.url()).hash).toBe('#other=retained');
    expect(requests).toEqual([]);
    await form.getByLabel(copy.password, { exact: true }).fill('browser-new-password-secret');
    await form.getByRole('button', { name: copy.submit, exact: true }).click();
    await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
    await expect(form.getByRole('button', { name: copy.submit, exact: true })).toBeDisabled();
    await expect(form.getByLabel(copy.token, { exact: true })).toHaveValue('');
    await expect(form.getByLabel(copy.password, { exact: true })).toHaveValue('');
    await expect(page.locator('#fixture-config-login-button')).toHaveAttribute('data-mpr-auth-status', 'authenticated');
    expect(requests).toHaveLength(1);
    expect(requests[0].body).toEqual({ token: 'browser-invitation-secret', password: 'browser-new-password-secret' });
    expect(requests[0].headers['x-tauth-tenant']).toBe('fixture-config-tenant');
    const events = await page.evaluate(() => window.__invitationEvents);
    expect(events.some(event => event.type === 'mpr-ui:auth:authenticated' && event.detail.profile.user_id === 'invited-reader')).toBe(true);
    expect(JSON.stringify(events)).not.toMatch(/browser-invitation-secret|browser-new-password-secret/);
    expect(requestURLs.join('\n')).not.toMatch(/browser-invitation-secret|browser-new-password-secret/);
  });
}

test('rejected invitation keeps the owner signed out, clears secrets, and permits another explicit attempt', async ({ page }) => {
  await visitConfigLoaderFixture(page, 'auth=invitation#token=invalid-invitation-secret');
  const form = await mountInvitation(page, 'en');
  await page.route(invitationPath, route => route.fulfill({
    status: 400,
    headers: { 'access-control-allow-credentials': 'true', 'access-control-allow-origin': 'https://static.fixture.test' },
    json: { error: 'invitation_invalid' },
  }));
  await form.getByLabel('New password', { exact: true }).fill('rejected-password-secret');
  await form.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'error');
  await expect(form.getByRole('status')).toHaveText('Unable to complete the request.');
  await expect(form.getByRole('button', { name: 'Accept invitation', exact: true })).toBeEnabled();
  await expect(form.getByLabel('Challenge token', { exact: true })).toHaveValue('');
  await expect(form.getByLabel('New password', { exact: true })).toHaveValue('');
  await expect(page.locator('#fixture-config-login-button')).toHaveAttribute('data-mpr-auth-status', 'unauthenticated');
  const events = await page.evaluate(() => window.__invitationEvents);
  expect(events.some(event => event.type === 'mpr-ui:auth:authenticated')).toBe(false);
  expect(JSON.stringify(events)).not.toMatch(/invalid-invitation-secret|rejected-password-secret/);
});


test('an unconfigured invitation form rejects its mode without consuming the fragment', async ({ page }) => {
  await visitConfigLoaderFixture(page, 'auth=invitation#token=unconfigured-invitation-secret');
  await page.evaluate(() => {
    const owner = document.querySelector('#fixture-config-login-button');
    const form = document.createElement('mpr-password-auth');
    form.id = 'unconfigured-invitation';
    form.setAttribute('mode', 'invitation-complete');
    form.setAttribute('auth-target', '#fixture-config-login-button');
    form.setAttribute('auth-config', owner.getAttribute('auth-config'));
    form.setAttribute('token-fragment-parameter', 'token');
    document.body.append(form);
  });
  const form = page.locator('#unconfigured-invitation');
  await expect(form).toHaveAttribute('data-mpr-password-auth-error', 'mpr-ui.auth.config_value_required');
  await expect(form.getByRole('button')).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('#token=unconfigured-invitation-secret');
});

test('an invitation-only tenant can offer login without password recovery', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  await page.evaluate(() => {
    const owner = document.querySelector('#fixture-config-login-button');
    const form = document.createElement('mpr-password-auth');
    form.id = 'invitation-only-login';
    form.setAttribute('mode', 'login');
    form.setAttribute('auth-target', '#fixture-config-login-button');
    form.setAttribute('auth-config', owner.getAttribute('auth-config'));
    document.body.append(form);
  });
  const login = page.locator('#invitation-only-login');
  await expect(login.getByRole('button', { name: 'Forgot password?' })).toBeVisible();
  await login.evaluate(form => form.setAttribute('hide-password-reset', ''));
  await expect(login.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(login.getByRole('button', { name: 'Forgot password?' })).toHaveCount(0);
});
