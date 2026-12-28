// @ts-check

const { test, expect } = require('./support/browserCoverage');

const BASE_URL = process.env.MPR_UI_DEMO_BASE_URL || 'http://localhost:4443';
const AUTH_DEMO_PATH = '/demo/tauth-demo.html';
const HOSTED_DEMO = 'https://ui.mprlab.com';
const LOCAL_DEMO_PORT = '4443';
const AUTH_SURFACES = Object.freeze([
  ['header', 'mpr-header', '?view=sign-in'],
  ['standalone', 'mpr-login-button', '?view=sign-in&surface=standalone'],
]);

for (const [surface, elementName, query] of AUTH_SURFACES) {
  test('live provider acceptance for the ' + surface + ' placement', async ({ page }) => {
    const origin = new URL(BASE_URL).origin;
    const requiredProviderControls = ['Sign in with Google', 'Continue with email'];
    if (origin === HOSTED_DEMO) requiredProviderControls.push('Sign in with Apple');

    await page.goto(new URL(AUTH_DEMO_PATH + query, BASE_URL).href);
    const owner = page.locator(elementName + '#demo-auth-owner');
    await expect(page.locator('[data-config-url]')).toHaveCount(1);
    await expect(owner).toHaveAttribute('auth-config', /"tenantId"/);
    for (const name of requiredProviderControls) {
      await expect(owner.getByRole('button', { name, exact: true })).toBeVisible();
    }
    if (origin !== HOSTED_DEMO) {
      await expect(owner.getByRole('button', { name: 'Sign in with Apple', exact: true })).toHaveCount(0);
    }
  });
}

test('the live stack serves the canonical four-page demo navigation', async ({ page }) => {
  await page.goto(BASE_URL);
  await expect(page).toHaveTitle('MPR UI');
  await expect(page.getByRole('heading', { name: 'Web components for MPR Lab apps' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Demo suite' });

  for (const name of ['Components', 'Workspace', 'Authentication']) {
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name: name === 'Workspace' ? 'Video library' : name, exact: true, level: 1 })).toBeVisible();
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('[data-config-url]')).toHaveCount(0);
    await expect(page.locator('script[src$="/tauth.js"]')).toHaveCount(0);
  }

  await expect(page.getByRole('heading', { name: 'Provider chooser' })).toBeVisible();
  await page.getByRole('link', { name: 'MPR UI', exact: true }).click();
  await expect(page).toHaveTitle('MPR UI');
});

test('the local email fixture signs in without browser errors', async ({ page }) => {
  test.skip(new URL(BASE_URL).port !== LOCAL_DEMO_PORT, 'Runs with the local TAuth fixture');
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));

  await page.goto(new URL(AUTH_DEMO_PATH + '?view=sign-in', BASE_URL).href);
  const owner = page.locator('#demo-auth-owner');
  await owner.getByRole('button', { name: 'Continue with email' }).click();
  const form = owner.locator('mpr-password-auth');
  await form.getByLabel('Email', { exact: true }).fill('demo@mprlab.local');
  await form.getByLabel('Password', { exact: true }).fill('mpr-ui-demo');
  await form.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page.locator('[data-demo-auth-status]')).toHaveText('Signed in');
  const userMenu = page.locator('mpr-user[auth-target="#demo-auth-owner"]');
  await expect(userMenu).toHaveAttribute('data-user-display', 'MPR UI Demo User');
  await expect(userMenu.locator('img')).toHaveAttribute('src', '/demo/demo-user.svg');
  expect(browserErrors).toEqual([]);
});
