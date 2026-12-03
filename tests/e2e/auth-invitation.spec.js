// @ts-check
const { test, expect } = require('./support/browserCoverage');
const { visitConfigLoaderFixture } = require('./support/fixturePage');

const invitationPath = 'https://auth.fixture.test/auth/password/invitation-acceptances';
const previewPath = 'https://auth.fixture.test/auth/password/invitation-previews';
const authHeaders = { 'access-control-allow-credentials': 'true', 'access-control-allow-origin': 'https://static.fixture.test' };
const englishPolicyFallback = "This password does not meet the application's requirements. Choose a different password.";
const localeCases = [
  {
    locale: 'en', title: 'Accept your invitation', submit: 'Accept invitation', password: 'New password',
    confirmation: 'Confirm password', policyFallback: englishPolicyFallback,
  },
  {
    locale: 'ru', title: 'Принять приглашение', submit: 'Принять приглашение', password: 'Новый пароль',
    confirmation: 'Подтвердите пароль', policyFallback: 'Этот пароль не соответствует требованиям приложения. Выберите другой пароль.',
  },
  {
    locale: 'bg', title: 'Приемане на поканата', submit: 'Приемане на поканата', password: 'Нова парола',
    confirmation: 'Потвърдете паролата', policyFallback: 'Паролата не отговаря на изискванията на приложението. Изберете друга парола.',
  },
];

/** Mounts a tenant invitation recipient form using its existing auth owner. */
async function mountInvitation(page, locale, preview = false) {
  await page.evaluate(({ locale, preview }) => {
    const owner = document.querySelector('#fixture-config-login-button');
    const config = JSON.parse(owner.getAttribute('auth-config'));
    config.password.invitationCompletePath = '/auth/password/invitation-acceptances';
    if (preview) config.password.invitationPreviewPath = '/auth/password/invitation-previews';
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
  }, { locale, preview });
  return page.locator('#invitation-form');
}

for (const copy of localeCases) {
  test(`invitation form consumes a fragment only after mounting and authenticates in ${copy.locale}`, async ({ page }) => {
    const requests = [];
    const previews = [];
    const requestURLs = [];
    page.on('request', request => requestURLs.push(request.url()));
    await page.route(previewPath, async route => {
      previews.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, headers: authHeaders, json: { email: 'invited@example.test' } });
    });
    await page.route(invitationPath, async route => {
      requests.push({ body: route.request().postDataJSON(), headers: route.request().headers() });
      await route.fulfill({
        status: 200,
        headers: authHeaders,
        json: { user_id: 'invited-reader', user_email: 'invited@example.test', display: 'Invited reader' },
      });
    });
    await visitConfigLoaderFixture(page, 'auth=invitation#token=browser-invitation-secret&other=retained');
    expect(requests).toEqual([]);
    expect(previews).toEqual([]);
    const form = await mountInvitation(page, copy.locale, true);
    await expect(form.getByRole('heading', { name: copy.title, exact: true })).toBeVisible();
    await expect(form.locator('form')).toHaveAttribute('lang', copy.locale);
    await expect(form.locator('[name=token]')).toHaveCount(0);
    await expect(form.getByText('invited@example.test', { exact: true })).toBeVisible();
    expect(previews).toEqual([{ token: 'browser-invitation-secret' }]);
    expect(new URL(page.url()).hash).toBe('#other=retained');
    expect(requests).toEqual([]);
    await form.getByLabel(copy.password, { exact: true }).fill('browser-new-password-secret');
    await form.getByLabel(copy.confirmation, { exact: true }).fill('browser-new-password-secret');
    await form.getByRole('button', { name: copy.submit, exact: true }).click();
    await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
    await expect(form.getByRole('button', { name: copy.submit, exact: true })).toBeDisabled();
    await expect(form.getByLabel(copy.password, { exact: true })).toHaveValue('');
    await expect(form.getByLabel(copy.confirmation, { exact: true })).toHaveValue('');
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

test('an unusable invitation keeps the owner signed out and clears the form', async ({ page }) => {
  await visitConfigLoaderFixture(page, 'auth=invitation#token=invalid-invitation-secret');
  const form = await mountInvitation(page, 'en');
  await page.route(invitationPath, route => route.fulfill({
    status: 401,
    headers: authHeaders,
    json: { error: 'invalid_challenge' },
  }));
  await form.getByLabel('New password', { exact: true }).fill('rejected-password-secret');
  await form.getByLabel('Confirm password', { exact: true }).fill('rejected-password-secret');
  await form.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'error');
  await expect(form.getByRole('status')).toContainText('This invitation is no longer available.');
  await expect(form.getByRole('button', { name: 'Accept invitation', exact: true })).toBeDisabled();
  await expect(form.locator('[name=token]')).toHaveCount(0);
  await expect(form.getByLabel('New password', { exact: true })).toHaveValue('');
  await expect(page.locator('#fixture-config-login-button')).toHaveAttribute('data-mpr-auth-status', 'unauthenticated');
  const events = await page.evaluate(() => window.__invitationEvents);
  expect(events.some(event => event.type === 'mpr-ui:auth:authenticated')).toBe(false);
  expect(JSON.stringify(events)).not.toMatch(/invalid-invitation-secret|rejected-password-secret/);
});

test('a recipient can reveal, confirm, and retry a password without reentering the token', async ({ page }) => {
  const acceptedRequests = [];
  await page.route(invitationPath, async route => {
    acceptedRequests.push(route.request().postDataJSON());
    if (acceptedRequests.length === 1) {
      await route.fulfill({ status: 503, headers: authHeaders, json: { error: 'temporarily_unavailable' } });
    } else {
      await route.fulfill({ status: 200, headers: authHeaders, json: { user_id: 'invited-reader', user_email: 'invited@example.test' } });
    }
  });
  await visitConfigLoaderFixture(page, 'auth=invitation#token=retry-invitation-secret');
  const form = await mountInvitation(page, 'en');
  const password = form.getByLabel('New password', { exact: true });
  const confirmation = form.getByLabel('Confirm password', { exact: true });
  const accept = form.getByRole('button', { name: 'Accept invitation', exact: true });
  await password.fill('browser-password-secret');
  await confirmation.fill('mismatched-password');
  await form.getByRole('button', { name: 'Show password', exact: true }).press('Enter');
  await expect(password).toHaveAttribute('type', 'text');
  await form.getByRole('button', { name: 'Hide password', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await accept.click();
  await expect(form.getByRole('status')).toHaveText('Passwords do not match.');
  await expect(confirmation).toBeFocused();
  expect(acceptedRequests).toEqual([]);
  await confirmation.fill('browser-password-secret');
  await form.getByRole('button', { name: 'Show password confirmation', exact: true }).click();
  await expect(confirmation).toHaveAttribute('type', 'text');
  await accept.click();
  await expect(form.getByRole('status')).toContainText("Couldn't confirm setup.");
  await expect(confirmation).toHaveAttribute('type', 'password');
  await expect(password).toHaveValue('');
  await expect(confirmation).toHaveValue('');
  await password.fill('browser-password-secret');
  await confirmation.fill('browser-password-secret');
  await accept.click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
  expect(acceptedRequests).toEqual(Array(2).fill({ token: 'retry-invitation-secret', password: 'browser-password-secret' }));
});

for (const scenario of [
  { title: 'missing link', fragment: '', expected: 'Open the setup link from your invitation email.' },
  { title: 'expired link', fragment: '#token=expired-invitation-secret', previewStatus: 401, expected: 'This invitation is no longer available.' },
  { title: 'unreachable preview', fragment: '#token=preview-retry-secret', previewStatus: 503, expected: "Couldn't check your invitation." },
]) {
  test(`${scenario.title} blocks invitation submission`, async ({ page }) => {
    const previews = [];
    await page.route(previewPath, async route => {
      previews.push(route.request().postDataJSON());
      await route.fulfill({ status: scenario.previewStatus, headers: authHeaders, json: { error: scenario.previewStatus === 401 ? 'invalid_challenge' : 'temporarily_unavailable' } });
    });
    await visitConfigLoaderFixture(page, `auth=invitation${scenario.fragment}`);
    const form = await mountInvitation(page, 'en', true);
    await expect(form.getByRole('status')).toContainText(scenario.expected);
    await expect(form.getByRole('button', { name: 'Accept invitation', exact: true })).toBeDisabled();
    await expect(form.locator('[name=token]')).toHaveCount(0);
    expect(previews).toHaveLength(scenario.fragment ? 1 : 0);
  });
}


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

test('exact nonempty passwords survive invitation confirmation, sign-in, and password change', async ({ page }) => {
  const requests = [];
  for (const endpoint of [invitationPath, 'https://auth.fixture.test/auth/password/login', 'https://auth.fixture.test/auth/account/password/change']) {
    await page.route(endpoint, async route => {
      requests.push({ endpoint, body: route.request().postDataJSON() });
      await route.fulfill({ status: 200, headers: authHeaders, json: { user_id: 'exact-reader', user_email: 'exact@example.test' } });
    });
  }
  await visitConfigLoaderFixture(page, 'auth=invitation#token=exact-invitation-token');
  const invitation = await mountInvitation(page, 'en');
  const chosenPassword = ' \t\u00a0\u2003 ';
  const changedPassword = ' e\u0301🔐é ';
  await invitation.getByLabel('New password', { exact: true }).fill(chosenPassword);
  await invitation.getByLabel('Confirm password', { exact: true }).fill(' ');
  await invitation.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(invitation.getByRole('status')).toHaveText('Passwords do not match.');
  expect(requests).toEqual([]);
  await invitation.getByLabel('Confirm password', { exact: true }).fill(chosenPassword);
  await invitation.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(invitation).toHaveAttribute('data-mpr-password-auth-status', 'success');
  await page.evaluate(() => {
    const owner = document.querySelector('#fixture-config-login-button');
    window.MPRUI.testing.unauthenticate(owner);
    const login = document.createElement('mpr-password-auth');
    login.id = 'exact-login';
    login.setAttribute('mode', 'login');
    login.setAttribute('auth-target', '#fixture-config-login-button');
    login.setAttribute('auth-config', owner.getAttribute('auth-config'));
    document.body.append(login);
  });
  const login = page.locator('#exact-login');
  await login.getByLabel('Email', { exact: true }).fill('exact@example.test');
  await login.getByLabel('Password', { exact: true }).fill(chosenPassword);
  await login.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(login).toHaveAttribute('data-mpr-password-auth-status', 'success');
  await page.evaluate(() => {
    const change = document.createElement('mpr-account-panel');
    change.id = 'exact-change';
    change.setAttribute('action', 'password-change');
    change.setAttribute('auth-target', '#fixture-config-login-button');
    change.setAttribute('auth-config', document.querySelector('#fixture-config-login-button').getAttribute('auth-config'));
    document.body.append(change);
  });
  const change = page.locator('#exact-change');
  await change.getByLabel('Current password', { exact: true }).fill(chosenPassword);
  await change.getByLabel('New password', { exact: true }).fill(changedPassword);
  await change.getByRole('button', { name: 'Change password', exact: true }).click();
  await expect(change).toHaveAttribute('data-mpr-account-panel-status', 'success');
  expect(requests).toEqual([
    { endpoint: invitationPath, body: { token: 'exact-invitation-token', password: chosenPassword } },
    { endpoint: 'https://auth.fixture.test/auth/password/login', body: { email: 'exact@example.test', password: chosenPassword } },
    { endpoint: 'https://auth.fixture.test/auth/account/password/change', body: { current_password: chosenPassword, new_password: changedPassword } },
  ]);
});

for (const copy of localeCases) {
  test(`tenant policy errors preserve service text and use the ${copy.locale} fallback`, async ({ page }) => {
    const serviceMessage = '<strong>Choose a tenant-approved password.</strong>';
    /** @type {string | undefined} */
    let invitationMessage;
    await page.route(invitationPath, route => route.fulfill({
      status: 422,
      headers: authHeaders,
      json: { error: 'password_policy_violation', message: invitationMessage },
    }));
    await visitConfigLoaderFixture(page, 'auth=invitation#token=policy-invitation-token');
    const invitation = await mountInvitation(page, copy.locale);
    const acceptInvitation = invitation.getByRole('button', { name: copy.submit, exact: true });
    for (const { message, expected } of [
      { message: serviceMessage, expected: serviceMessage },
      { message: undefined, expected: copy.policyFallback },
    ]) {
      invitationMessage = message;
      await invitation.getByLabel(copy.password, { exact: true }).fill(' ');
      await invitation.getByLabel(copy.confirmation, { exact: true }).fill(' ');
      await acceptInvitation.click();
      await expect(invitation.getByRole('status')).toHaveText(expected);
      await expect(invitation).toHaveAttribute('data-mpr-password-auth-error', 'password_policy_violation');
      await expect(invitation.locator('strong')).toHaveCount(0);
      await expect(acceptInvitation).toBeEnabled();
    }

    let accountMessage;
    await page.route('https://auth.fixture.test/auth/account/password/change', route => route.fulfill({
      status: 422,
      headers: authHeaders,
      json: { error: 'password_policy_violation', message: accountMessage },
    }));
    await page.evaluate(locale => {
      const owner = document.querySelector('#fixture-config-login-button');
      window.MPRUI.testing.authenticate(owner, { user_id: 'policy-reader', user_email: 'policy@example.test' });
      const change = document.createElement('mpr-account-panel');
      change.id = 'policy-change';
      change.setAttribute('action', 'password-change');
      change.setAttribute('locale', locale);
      change.setAttribute('auth-target', '#fixture-config-login-button');
      change.setAttribute('auth-config', owner.getAttribute('auth-config'));
      document.body.append(change);
    }, copy.locale);
    const change = page.locator('#policy-change');
    for (const { message, expected } of [
      { message: ' \t ', expected: copy.policyFallback },
      { message: englishPolicyFallback, expected: englishPolicyFallback },
    ]) {
      accountMessage = message;
      await change.locator('input[name=currentPassword]').fill(' ');
      await change.getByLabel(copy.password, { exact: true }).fill('x');
      await change.locator('button[type=submit]').click();
      await expect(change.getByRole('status')).toHaveText(expected);
      await expect(change).toHaveAttribute('data-mpr-account-panel-error', 'password_policy_violation');
    }
  });
}
