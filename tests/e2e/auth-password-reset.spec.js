// @ts-check
const { test, expect } = require('./support/browserCoverage');
const { visitConfigLoaderFixture } = require('./support/fixturePage');

const resetURL = 'https://auth.fixture.test/auth/password/reset/complete';
const authHeaders = { 'access-control-allow-credentials': 'true', 'access-control-allow-origin': 'https://static.fixture.test' };
const replacementPassword = '  New café password  ';

async function mountReset(page, {
  mode = 'reset-complete', linked = true, resetEnabled = true, disabled = false, fragmentParameter = 'token',
} = {}) {
  await page.evaluate(({ mode, linked, resetEnabled, disabled, fragmentParameter }) => {
    const owner = document.querySelector('#fixture-config-login-button');
    const config = JSON.parse(owner.getAttribute('auth-config'));
    config.password.resetEnabled = resetEnabled;
    owner.setAttribute('auth-config', JSON.stringify(config));
    window.__resetEvents = [];
    for (const name of ['mpr-ui:password-auth:status', 'mpr-ui:password-auth:submit', 'mpr-ui:auth:authenticated']) {
      document.addEventListener(name, event => window.__resetEvents.push(event.detail));
    }
    const form = document.createElement('mpr-password-auth');
    form.id = 'reset-form';
    form.setAttribute('mode', mode);
    form.setAttribute('auth-target', '#fixture-config-login-button');
    form.setAttribute('auth-config', owner.getAttribute('auth-config'));
    if (linked) form.setAttribute('token-fragment-parameter', fragmentParameter);
    if (disabled) form.setAttribute('disabled', '');
    document.body.append(form);
  }, { mode, linked, resetEnabled, disabled, fragmentParameter });
  return page.locator('#reset-form');
}

test('linked reset keeps the token private and preserves confirmation through rerenders', async ({ page }) => {
  const requests = [];
  let accept;
  const acceptance = new Promise(resolve => { accept = resolve; });
  await page.route(resetURL, async route => {
    requests.push(route.request().postDataJSON());
    await acceptance;
    await route.fulfill({ status: 200, headers: authHeaders, json: { user_id: 'reset-reader', user_email: 'reader@example.test' } });
  });
  await visitConfigLoaderFixture(page, 'auth=reset#token=private-reset-secret&other=retained');
  const form = await mountReset(page, { disabled: true });
  await expect(form.locator('[name=token]')).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('#other=retained');
  await form.evaluate(element => element.removeAttribute('disabled'));
  await form.evaluate(element => {
    element.addEventListener('mpr-ui:password-auth:submit', () => {
      element.setAttribute('disabled', '');
      element.removeAttribute('disabled');
    }, { once: true });
  });
  await form.getByLabel('New password', { exact: true }).fill(replacementPassword);
  await form.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect.poll(() => requests.length).toBe(1);
  expect(await form.getAttribute('data-mpr-password-auth-status')).toBe('loading');
  await form.evaluate(element => element.setAttribute('locale', 'en'));
  await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeDisabled();
  await expect(form.locator('[name=token]')).toHaveCount(0);
  accept();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
  await expect(page.locator('#fixture-config-login-button')).toHaveAttribute('data-mpr-auth-status', 'authenticated');
  await form.evaluate(element => {
    element.setAttribute('disabled', '');
    element.removeAttribute('disabled');
    element.removeAttribute('locale');
  });
  expect(await form.getAttribute('data-mpr-password-auth-status')).toBe('success');
  await expect(form.getByRole('status')).toHaveText('Your password has been reset.');
  await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeDisabled();
  await expect(form.getByRole('button', { name: 'Send a new reset link', exact: true })).toBeHidden();
  expect(requests).toEqual([{ token: 'private-reset-secret', password: replacementPassword }]);
  const publicState = await page.evaluate(() => ({
    events: window.__resetEvents,
    markup: document.body.innerHTML,
    storage: Object.entries(localStorage),
  }));
  expect(JSON.stringify(publicState)).not.toContain('private-reset-secret');
  expect(JSON.stringify(publicState)).not.toContain(replacementPassword);
  expect(publicState.events.filter(event => event.mode === 'reset-complete' && event.status === 'success')).toHaveLength(1);
  await form.evaluate(element => {
    element.setAttribute('mode', 'login');
    element.setAttribute('mode', 'reset-complete');
  });
  await expect(form.getByRole('button', { name: 'Send a new reset link', exact: true })).toBeVisible();
});

for (const fragment of ['', '#token=', '#token=&other=retained']) {
  test(`linked reset requires a usable fragment ${JSON.stringify(fragment)}`, async ({ page }) => {
    const requests = [];
    page.on('request', request => { if (request.url() === resetURL) requests.push(request.url()); });
    await visitConfigLoaderFixture(page, 'auth=reset' + fragment);
    const form = await mountReset(page);
    await expect(form.locator('[name=token]')).toHaveCount(0);
    await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeDisabled();
    await expect(form.getByRole('button', { name: 'Send a new reset link', exact: true })).toBeVisible();
    expect(new URL(page.url()).hash).toBe(fragment.includes('other') ? '#other=retained' : '');
    await form.getByRole('button', { name: 'Send a new reset link', exact: true }).click();
    await expect(form).toHaveAttribute('mode', 'reset-start');
    await expect(form.getByLabel('Email', { exact: true })).toBeFocused();
    expect(requests).toEqual([]);
  });
}

for (const code of ['invalid_challenge', 'challenge_expired', 'challenge_invalid']) {
  test(`linked reset clears a terminal ${code} token before another render`, async ({ page }) => {
    const requests = [];
    await page.route(resetURL, async route => {
      requests.push(route.request().postDataJSON());
      await route.fulfill({ status: 401, headers: authHeaders, json: { error: code } });
    });
    await visitConfigLoaderFixture(page, 'auth=reset#token=rejected-reset-secret');
    const form = await mountReset(page);
    await form.getByLabel('New password', { exact: true }).fill(replacementPassword);
    await form.getByRole('button', { name: 'Reset password', exact: true }).click();
    await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'error');
    await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeDisabled();
    await form.evaluate(element => element.setAttribute('locale', 'en'));
    await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeDisabled();
    await form.getByRole('button', { name: 'Send a new reset link', exact: true }).click();
    await expect(form).toHaveAttribute('mode', 'reset-start');
    expect(requests).toEqual([{ token: 'rejected-reset-secret', password: replacementPassword }]);
  });
}

test('manual reset uses its explicit code field', async ({ page }) => {
  const requests = [];
  await page.route(resetURL, async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, headers: authHeaders, json: { user_id: 'manual-reader', user_email: 'reader@example.test' } });
  });
  await visitConfigLoaderFixture(page);
  const form = await mountReset(page, { linked: false });
  await form.getByLabel('Challenge token', { exact: true }).fill('manual-code');
  await form.getByLabel('New password', { exact: true }).fill(replacementPassword);
  await form.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
  expect(requests).toEqual([{ token: 'manual-code', password: replacementPassword }]);
});

test('linked reset retains its token for a corrected password after a retryable failure', async ({ page }) => {
  const requests = [];
  await page.route(resetURL, async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill(requests.length === 1
      ? { status: 422, headers: authHeaders, json: { error: 'password_policy_violation', message: 'Choose a longer password.' } }
      : { status: 200, headers: authHeaders, json: { user_id: 'retry-reader', user_email: 'reader@example.test' } });
  });
  await visitConfigLoaderFixture(page, 'auth=reset#token=retry-reset-secret');
  const form = await mountReset(page);
  await form.getByLabel('New password', { exact: true }).fill('short');
  await form.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'error');
  await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeEnabled();
  await expect(form.getByRole('button', { name: 'Send a new reset link', exact: true })).toBeVisible();
  await form.getByLabel('New password', { exact: true }).fill(replacementPassword);
  await form.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
  await expect(form.getByRole('button', { name: 'Send a new reset link', exact: true })).toBeHidden();
  expect(requests).toEqual([
    { token: 'retry-reset-secret', password: 'short' },
    { token: 'retry-reset-secret', password: replacementPassword },
  ]);
});

test('linked reset cancels an unsent submission when the form changes modes', async ({ page }) => {
  await page.route(resetURL, route => route.fulfill({
    status: 200,
    headers: authHeaders,
    json: { user_id: 'reset-reader', user_email: 'reader@example.test' },
  }));
  await visitConfigLoaderFixture(page, 'auth=reset#token=changed-mode-reset-secret');
  const form = await mountReset(page);
  await form.evaluate((element, requestURL) => {
    const requestPaths = [];
    const fetch = window.fetch.bind(window);
    window.__resetRequests = requestPaths;
    window.fetch = (input, options) => {
      if (input === requestURL) requestPaths.push(input);
      return fetch(input, options);
    };
    element.addEventListener('mpr-ui:password-auth:submit', () => {
      element.setAttribute('mode', 'login');
    }, { once: true });
  }, resetURL);
  await form.getByLabel('New password', { exact: true }).fill(replacementPassword);
  await form.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(form).toHaveAttribute('mode', 'login');
  expect(await page.evaluate(() => window.__resetRequests)).toEqual([]);
});

for (const transition of ['navigation', 'disconnect', 'auth target', 'auth options']) {
  test(`linked reset clears its token after ${transition}`, async ({ page }) => {
    const requests = [];
    page.on('request', request => { if (request.url() === resetURL) requests.push(request.url()); });
    await visitConfigLoaderFixture(page, 'auth=reset#token=discarded-reset-secret');
    const form = await mountReset(page);
    await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeEnabled();
    await form.evaluate((element, transition) => {
      if (transition === 'navigation') {
        element.setAttribute('mode', 'login');
        element.setAttribute('mode', 'reset-complete');
      } else if (transition === 'disconnect') {
        element.remove();
        document.body.append(element);
      } else if (transition === 'auth target') {
        element.setAttribute('auth-target', 'mpr-login-button#fixture-config-login-button');
      } else {
        const owner = document.querySelector('#fixture-config-login-button');
        const originalConfig = owner.getAttribute('auth-config');
        const nextConfig = JSON.parse(originalConfig);
        nextConfig.password.resetStartPath = '/auth/password/another-reset';
        owner.setAttribute('auth-config', JSON.stringify(nextConfig));
        owner.setAttribute('auth-config', originalConfig);
        element.update();
      }
    }, transition);
    await expect(form.locator('[name=token]')).toHaveCount(0);
    await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeDisabled();
    await expect(form.getByRole('button', { name: 'Send a new reset link', exact: true })).toBeVisible();
    expect(requests).toEqual([]);
  });
}

test('disabled recovery discards its link token before recovery can be enabled again', async ({ page }) => {
  const requests = [];
  page.on('request', request => { if (request.url() === resetURL) requests.push(request.url()); });
  await visitConfigLoaderFixture(page, 'auth=reset#challenge=disabled-reset-secret&other=retained');
  const form = await mountReset(page, { resetEnabled: false, fragmentParameter: 'challenge' });
  await expect(form).toHaveAttribute('data-mpr-password-auth-error', 'mpr-ui.auth.password_reset_disabled');
  expect(new URL(page.url()).hash).toBe('#other=retained');
  await expect(form.locator('form')).toHaveCount(0);

  await form.evaluate(element => {
    const owner = document.querySelector('#fixture-config-login-button');
    const config = JSON.parse(owner.getAttribute('auth-config'));
    config.password.resetEnabled = true;
    const enabledConfig = JSON.stringify(config);
    owner.setAttribute('auth-config', enabledConfig);
    element.setAttribute('auth-config', enabledConfig);
  });
  await expect(form.getByRole('button', { name: 'Reset password', exact: true })).toBeDisabled();
  await expect(form.getByRole('button', { name: 'Send a new reset link', exact: true })).toBeVisible();
  expect(requests).toEqual([]);
});

for (const resetEnabled of [false, true]) {
  test(`shared login recovery navigation follows resetEnabled=${resetEnabled}`, async ({ page }) => {
    await visitConfigLoaderFixture(page);
    const form = await mountReset(page, { mode: 'login', linked: false, resetEnabled });
    const forgot = form.getByRole('button', { name: 'Forgot password?', exact: true });
    if (!resetEnabled) {
      await expect(forgot).toHaveCount(0);
      await form.evaluate(element => element.setAttribute('mode', 'reset-start'));
      await expect(form).toHaveAttribute('data-mpr-password-auth-error', 'mpr-ui.auth.password_reset_disabled');
      return;
    }
    await form.getByLabel('Email', { exact: true }).fill('reader@example.test');
    await forgot.click();
    await expect(form).toHaveAttribute('mode', 'reset-start');
    await expect(form.getByLabel('Email', { exact: true })).toHaveValue('reader@example.test');
    await form.getByRole('button', { name: 'Back to sign in', exact: true }).click();
    await expect(form.getByLabel('Email', { exact: true })).toHaveValue('reader@example.test');
  });
}
