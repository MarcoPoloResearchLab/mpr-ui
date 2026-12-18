// @ts-check
const { test, expect } = require('./support/browserCoverage');
const { visitConfigLoaderFixture } = require('./support/fixturePage');

const SIGNUP_URL = 'https://auth.fixture.test/auth/password/signup';
const SIGNUP_PASSWORD = 'signup-name-password-secret';
const LOCALE_COPY = Object.freeze([
  { locale: 'en', name: 'Your name', email: 'Email', password: 'Password', submit: 'Create account', missing: 'Enter your name to create an account.' },
  { locale: 'ru', name: 'Ваше имя', email: 'Электронная почта', password: 'Пароль', submit: 'Создать аккаунт', missing: 'Введите своё имя, чтобы создать аккаунт.' },
  { locale: 'bg', name: 'Вашето име', email: 'Имейл', password: 'Парола', submit: 'Създаване на акаунт', missing: 'Въведете името си, за да създадете акаунт.' },
]);
const SURFACES = Object.freeze(['mpr-login-button', 'mpr-header', 'mpr-password-auth']);

/**
 * Records every sign-up request that reaches the identity service.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<object[]>}
 */
async function recordSignupRequests(page) {
  const signupRequests = [];
  await page.route(SIGNUP_URL, async (route) => {
    const headers = {
      'access-control-allow-credentials': 'true',
      'access-control-allow-origin': 'https://static.fixture.test',
      'access-control-allow-headers': 'content-type,x-requested-with,x-tauth-tenant',
    };
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers });
      return;
    }
    signupRequests.push(route.request().postDataJSON());
    await route.fulfill({ status: 202, headers, json: { status: 'accepted', expires_unix: 1893456000 } });
  });
  return signupRequests;
}

/**
 * Opens the sign-up form that the selected surface owns.
 * @param {import('@playwright/test').Page} page
 * @param {string} surface
 * @param {{ locale: string, submit: string }} copy
 * @returns {Promise<import('@playwright/test').Locator>}
 */
async function openSignupForm(page, surface, copy) {
  await page.evaluate(({ surfaceTagName, locale }) => {
    const component = document.createElement(surfaceTagName);
    component.id = 'signup-surface';
    component.setAttribute('locale', locale);
    component.setAttribute(
      'auth-config',
      document.querySelector('#fixture-config-login-button').getAttribute('auth-config'),
    );
    if (surfaceTagName === 'mpr-password-auth') {
      component.setAttribute('mode', 'signup');
      component.setAttribute('auth-target', '#fixture-config-login-button');
    }
    document.body.append(component);
  }, { surfaceTagName: surface, locale: copy.locale });
  const component = page.locator('#signup-surface');
  if (surface === 'mpr-password-auth') {
    return component;
  }
  await component.locator('[data-mpr-auth-action="email"]').click();
  await component.getByRole('tab', { name: copy.submit, exact: true }).click();
  return component.locator('mpr-password-auth');
}

for (const surface of SURFACES) {
  for (const copy of LOCALE_COPY) {
    test(`${surface} requires a name before email sign-up in ${copy.locale}`, async ({ page }) => {
      const signupRequests = await recordSignupRequests(page);
      await visitConfigLoaderFixture(page);
      const form = await openSignupForm(page, surface, copy);
      const nameField = form.getByLabel(copy.name, { exact: true });
      const passwordField = form.getByLabel(copy.password, { exact: true });
      const submitButton = form.getByRole('button', { name: copy.submit, exact: true });

      await expect(nameField).toBeVisible();
      await expect(nameField).toHaveJSProperty('required', true);
      await expect(nameField).toHaveAttribute('autocomplete', 'name');
      await form.getByLabel(copy.email, { exact: true }).fill('new-reader@example.test');
      await passwordField.fill(SIGNUP_PASSWORD);

      for (const missingName of ['', ' \t ']) {
        await nameField.fill(missingName);
        await submitButton.click();
        await expect(nameField).toBeFocused();
        await expect(nameField).toHaveJSProperty('validationMessage', copy.missing);
        await expect(passwordField).toHaveValue(SIGNUP_PASSWORD);
        await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'ready');
      }
      expect(signupRequests).toEqual([]);

      await nameField.fill('  Мария Anne O’Neil ');
      await submitButton.click();
      await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
      expect(signupRequests).toEqual([{
        email: 'new-reader@example.test',
        password: SIGNUP_PASSWORD,
        display_name: 'Мария Anne O’Neil',
        avatar_url: '',
      }]);
    });
  }
}

test('the missing-name check follows scripted values and a form reset', async ({ page }) => {
  const copy = LOCALE_COPY[0];
  const signupRequests = await recordSignupRequests(page);
  await visitConfigLoaderFixture(page);
  const form = await openSignupForm(page, 'mpr-password-auth', copy);
  const nameField = form.getByLabel(copy.name, { exact: true });
  const passwordField = form.getByLabel(copy.password, { exact: true });
  const setNameWithoutInputEvent = (name) => nameField.evaluate((input, value) => {
    /** @type {HTMLInputElement} */ (input).value = value;
  }, name);
  const fillCredentials = async () => {
    await form.getByLabel(copy.email, { exact: true }).fill('scripted-reader@example.test');
    await passwordField.fill(SIGNUP_PASSWORD);
  };
  const expectMissingName = async () => {
    await passwordField.press('Enter');
    await expect(nameField).toBeFocused();
    await expect(nameField).toHaveJSProperty('validationMessage', copy.missing);
    await expect(passwordField).toHaveValue(SIGNUP_PASSWORD);
    expect(signupRequests).toEqual([]);
  };

  await fillCredentials();
  await nameField.fill('Typed Reader');
  await setNameWithoutInputEvent('   ');
  await expectMissingName();

  await nameField.fill('Typed Reader');
  await form.locator('form').evaluate((element) => /** @type {HTMLFormElement} */ (element).reset());
  await fillCredentials();
  await expectMissingName();

  await setNameWithoutInputEvent('Scripted Reader');
  await passwordField.press('Enter');
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
  expect(signupRequests.map((request) => request['display_name'])).toEqual(['Scripted Reader']);
});

test('an open sign-up form follows a locale change and keeps the name after a failed request', async ({ page }) => {
  const [englishCopy, russianCopy] = LOCALE_COPY;
  const signupRequests = await recordSignupRequests(page);
  await visitConfigLoaderFixture(page);
  const form = await openSignupForm(page, 'mpr-password-auth', englishCopy);
  await expect(form.getByLabel(englishCopy.name, { exact: true })).toHaveJSProperty('validationMessage', englishCopy.missing);
  await form.evaluate((element, locale) => element.setAttribute('locale', locale), russianCopy.locale);
  const nameField = form.getByLabel(russianCopy.name, { exact: true });
  const passwordField = form.getByLabel(russianCopy.password, { exact: true });
  const submitButton = form.getByRole('button', { name: russianCopy.submit, exact: true });
  await expect(nameField).toHaveJSProperty('validationMessage', russianCopy.missing);

  await page.route(SIGNUP_URL, (route) => route.abort(), { times: 1 });
  await nameField.fill('Retry Reader');
  await form.getByLabel(russianCopy.email, { exact: true }).fill('retry-reader@example.test');
  await passwordField.fill(SIGNUP_PASSWORD);
  await submitButton.click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'error');
  await expect(nameField).toHaveValue('Retry Reader');
  await expect(passwordField).toHaveValue('');
  expect(signupRequests).toEqual([]);

  await passwordField.fill(SIGNUP_PASSWORD);
  await submitButton.click();
  await expect(form).toHaveAttribute('data-mpr-password-auth-status', 'success');
  expect(signupRequests.map((request) => request['display_name'])).toEqual(['Retry Reader']);
});

test('only the sign-up form asks for a name', async ({ page }) => {
  await visitConfigLoaderFixture(page);
  await page.evaluate(() => {
    const owner = document.querySelector('#fixture-config-login-button');
    window['MPRUI'].testing.authenticate(owner, { user_id: 'name-reader', user_email: 'reader@example.test', display: 'Reader' });
  });
  const fieldNames = await page.evaluate(() => {
    const authConfig = document.querySelector('#fixture-config-login-button').getAttribute('auth-config');
    const readFieldNames = (tagName, attributeName, attributeValue) => {
      const component = document.createElement(tagName);
      component.setAttribute(attributeName, attributeValue);
      component.setAttribute('auth-target', '#fixture-config-login-button');
      component.setAttribute('auth-config', authConfig);
      document.body.append(component);
      const names = Array.from(component.querySelectorAll('input'), (input) => input.name);
      component.remove();
      return names;
    };
    return {
      ...Object.fromEntries(['signup', 'login', 'verify-email', 'reset-start', 'reset-complete']
        .map((mode) => [mode, readFieldNames('mpr-password-auth', 'mode', mode)])),
      ...Object.fromEntries(['password-change', 'password-link-start', 'password-link-verify']
        .map((action) => [action, readFieldNames('mpr-account-panel', 'action', action)])),
    };
  });
  expect(fieldNames).toEqual({
    signup: ['displayName', 'email', 'password'],
    login: ['email', 'password'],
    'verify-email': ['token'],
    'reset-start': ['email'],
    'reset-complete': ['token', 'password'],
    'password-change': ['currentPassword', 'newPassword'],
    'password-link-start': ['email', 'password'],
    'password-link-verify': ['token'],
  });
});
