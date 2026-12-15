// @ts-check

const { test, expect } = require('./support/browserCoverage');
const { bundleUrl } = require('./support/fixturePage');

const APP_ORIGIN = 'https://static.fixture.test';
const AUTH_ORIGIN = 'https://auth.fixture.test';
const RETURN_TO = '/app/?billing_plan=pro&label=Agency%20Plan';
const EMAIL_TARGET = '/app/?auth=password&billing_plan=pro&label=Agency%20Plan';
const RESTORE_KEY = 'tauth.restore.v1:' + encodeURIComponent(AUTH_ORIGIN) + ':compact';
const AUTH = {
  tauthUrl: AUTH_ORIGIN, tenantId: 'compact', logoutPath: '/auth/logout', sessionPath: '/auth/session',
  providers: {
    google: { enabled: true, startPath: '/auth/google/start', returnTo: RETURN_TO },
    apple: { enabled: true, startPath: '/auth/apple/start', returnTo: RETURN_TO, label: 'Sign in with Apple' },
    password: { enabled: true, navigateTo: EMAIL_TARGET },
  },
};

/**
 * @param {import('@playwright/test').Page} page
 * @param {boolean} [includeStylesheet]
 */
async function openCompactLogin(page, includeStylesheet = true) {
  const authRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if ([AUTH_ORIGIN, 'https://accounts.google.com'].includes(url.origin)) authRequests.push(url.href);
  });
  await page.route(APP_ORIGIN + '/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><html lang="en"><body><mpr-login-button variant="icon-row"></mpr-login-button></body></html>',
  }));
  await page.route(bundleUrl, (route) => route.fulfill({ path: 'mpr-ui.js', contentType: 'text/javascript' }));
  await page.goto(APP_ORIGIN);
  if (includeStylesheet) await page.addStyleTag({ path: 'mpr-ui.css' });
  const login = page.locator('mpr-login-button');
  await login.evaluate((element, auth) => element.setAttribute('auth-config', JSON.stringify(auth)), AUTH);
  await page.addScriptTag({ url: bundleUrl });
  expect(await login.getAttribute('data-mpr-auth-error')).toBeNull();
  await expect(login).toHaveAttribute('data-mpr-auth-providers', 'google,apple,email');
  await expect(login).toHaveAttribute('data-mpr-auth-status', 'unauthenticated');
  expect(authRequests).toEqual([]);
  return login;
}

test('F016: one row of equally sized icon buttons preserves keyboard order and filters disabled providers', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 690 });
  const login = await openCompactLogin(page);
  const buttons = login.getByRole('button');
  await expect(buttons).toHaveCount(3);
  for (const name of ['Sign in with Google', 'Sign in with Apple', 'Sign in with email']) {
    await page.keyboard.press('Tab');
    await expect(login.getByRole('button', { name, exact: true })).toBeFocused();
  }
  await expect(buttons.last()).not.toHaveAttribute('aria-controls');
  await expect(buttons.last()).not.toHaveAttribute('aria-expanded');
  await expect(login.locator('[data-mpr-auth-provider-label]')).toHaveCount(3);
  await expect(login.locator('img')).toHaveCount(2);
  await expect.poll(() => login.locator('img').evaluateAll((images) =>
    images.every((image) => image.naturalWidth > 0))).toBe(true);
  for (const size of [40, 44, 48]) {
    if (size !== 40) {
      await login.evaluate((element, px) => element.style.setProperty('--mpr-auth-provider-size', px + 'px'), size);
    }
    const boxes = await buttons.evaluateAll((elements) => elements.map((button) => {
      const box = button.getBoundingClientRect();
      const css = getComputedStyle(button);
      const icon = button.querySelector('img,svg').getBoundingClientRect();
      return {
        width: box.width, height: box.height, top: box.top, x: box.x,
        iconWidth: icon.width, iconHeight: icon.height,
        dx: icon.x + icon.width / 2 - box.x - box.width / 2,
        dy: icon.y + icon.height / 2 - box.y - box.height / 2,
        background: css.backgroundColor, border: css.borderTopWidth,
        radii: [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomRightRadius, css.borderBottomLeftRadius],
        labelClip: getComputedStyle(button.querySelector('[data-mpr-auth-provider-label]')).clipPath,
      };
    }));
    for (const [index, box] of boxes.entries()) {
      expect(box).toMatchObject({
        width: size, height: size, top: boxes[0].top, background: 'rgb(255, 255, 255)',
        border: '1px', radii: ['0px', '0px', '6px', '0px'],
      });
      expect(Math.abs(box.dx)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(box.dy)).toBeLessThanOrEqual(0.5);
      expect(box.iconWidth).toBe(box.iconHeight);
      expect(box.labelClip).toContain('inset');
      if (index) expect(box.x - boxes[index - 1].x - size).toBeGreaterThanOrEqual(5);
    }
    const envelopeWidth = await buttons.last().locator('path').first().evaluate((path) => path.getBoundingClientRect().width);
    expect(envelopeWidth / size).toBeGreaterThanOrEqual(0.375);
    expect(envelopeWidth / size).toBeLessThanOrEqual(0.43);
  }
  await login.evaluate((element, auth) => {
    element.setAttribute('auth-config', JSON.stringify({
      ...auth, providers: { ...auth.providers, apple: { enabled: false }, password: { enabled: false } },
    }));
  }, AUTH);
  await expect(buttons).toHaveCount(1);
  await expect(buttons.first()).toHaveAccessibleName('Sign in with Google');
  await expect(buttons.first()).toHaveCSS('width', '48px');
});

test('F016: a compact row rejects GIS and can return to a redirect configuration', async ({ page }) => {
  const login = await openCompactLogin(page);
  await login.evaluate((element, auth) => {
    const google = { enabled: true, clientId: 'gis', loginPath: '/google', noncePath: '/nonce' };
    element.setAttribute('auth-config', JSON.stringify({ ...auth, providers: { ...auth.providers, google } }));
  }, AUTH);
  await expect(login).toHaveAttribute('data-mpr-auth-error', 'mpr-ui.auth.config_value_invalid');
  await expect(login.getByRole('button')).toHaveCount(0);
  await login.evaluate((element, auth) => element.setAttribute('auth-config', JSON.stringify(auth)), AUTH);
  await expect(login).not.toHaveAttribute('data-mpr-auth-error');
  await expect(login.getByRole('button')).toHaveCount(3);
});

test('F016: a shared compact row follows its owner from GIS to a redirect configuration', async ({ page }) => {
  await openCompactLogin(page);
  const gis = { enabled: true, clientId: 'gis', loginPath: '/google', noncePath: '/nonce' };
  await page.evaluate((auth) => {
    document.querySelector('mpr-login-button').id = 'owner';
    const shared = document.createElement('mpr-login-button');
    shared.id = 'shared';
    shared.setAttribute('variant', 'icon-row');
    shared.setAttribute('auth-target', '#owner');
    document.querySelector('#owner').removeAttribute('variant');
    document.querySelector('#owner').setAttribute('auth-config', JSON.stringify(auth));
    document.body.append(shared);
  }, { ...AUTH, providers: { ...AUTH.providers, google: gis } });
  const shared = page.locator('#shared');
  await expect(shared).toHaveAttribute('data-mpr-auth-error', 'mpr-ui.auth.config_value_invalid');
  await expect(shared.getByRole('button')).toHaveCount(0);
  await page.locator('#owner').evaluate((element, auth) =>
    element.setAttribute('auth-config', JSON.stringify(auth)), AUTH);
  await expect(shared).not.toHaveAttribute('data-mpr-auth-error');
  await expect(shared.getByRole('button')).toHaveCount(3);
});

test('F016: button-shape leaves a compact row at its own size', async ({ page }) => {
  const login = await openCompactLogin(page);
  await login.evaluate((element, auth) => {
    element.setAttribute('button-shape', 'square');
    element.setAttribute('auth-config', JSON.stringify({
      ...auth, providers: { ...auth.providers, apple: { enabled: false }, password: { enabled: false } },
    }));
  }, AUTH);
  const button = await login.getByRole('button').boundingBox();
  const container = await login.locator('.mpr-login-button').boundingBox();
  expect(button?.width).toBe(40);
  expect(container?.width).toBeGreaterThanOrEqual(40);
});

for (const includeStylesheet of [true, false]) {
  test('F016: a chooser icon row follows the header size ' + (includeStylesheet ? 'with' : 'without') + ' the stylesheet', async ({ page }) => {
    await openCompactLogin(page, includeStylesheet);
    const widths = await page.evaluate(() => ['small', 'normal'].map((size) => {
      const header = document.createElement('mpr-header');
      header.setAttribute('size', size);
      header.innerHTML = '<div slot="aux"><mpr-auth-provider-chooser variant="icon-row" providers=\'["google"]\'></mpr-auth-provider-chooser></div>';
      document.body.append(header);
      return header.querySelector('mpr-auth-provider-chooser button').getBoundingClientRect().width;
    }));
    expect(widths[0]).toBeCloseTo(32.8, 1);
    expect(widths[1]).toBe(40);
  });
}

for (const provider of ['google', 'email']) {
  test('F016: stopping a slow ' + provider + ' navigation makes the row available again', async ({ page }) => {
    const login = await openCompactLogin(page);
    const destination = provider === 'email' ? APP_ORIGIN + '/app/' : AUTH_ORIGIN + '/auth/google/start';
    /** @type {() => void} */
    let release = () => {};
    const released = new Promise((resolve) => { release = () => resolve(undefined); });
    await page.route(destination + '**', async (route) => {
      await released;
      await route.abort().catch(() => {});
    });
    const disabled = login.evaluate((element, providerId) => new Promise((resolve) => {
      const button = element.querySelector('[data-mpr-auth-provider="' + providerId + '"]');
      button.click();
      setTimeout(() => {
        const before = button.disabled;
        window.stop();
        setTimeout(() => resolve([before, button.disabled]), 50);
      }, 200);
    }), provider);
    expect(await disabled).toEqual([true, false]);
    await expect(login).toHaveAttribute('data-mpr-auth-status', 'unauthenticated');
    release();
  });
}

for (const provider of ['google', 'apple', 'email']) {
  test('F016: returning to a cached page re-enables ' + provider + ' and its siblings', async ({ page }) => {
    const login = await openCompactLogin(page);
    const action = login.locator('[data-mpr-auth-provider="' + provider + '"]');
    const destination = provider === 'email' ? APP_ORIGIN + EMAIL_TARGET : AUTH_ORIGIN + '/auth/' + provider + '/start';
    // A 204 leaves the outgoing document intact so we can replay the browser's persisted pageshow.
    await page.route(destination + '**', (route) => route.fulfill({ status: 204 }));
    const sessionRequests = [];
    page.on('request', (request) => {
      if (request.url() === AUTH_ORIGIN + '/auth/session') sessionRequests.push(request.url());
    });
    async function start() {
      const navigation = page.waitForResponse((response) => response.url().startsWith(destination));
      await action.click();
      expect((await navigation).status()).toBe(204);
    }
    await start();
    const buttons = login.getByRole('button');
    const row = login.locator('[data-mpr-auth-actions="root"]');
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })));
    expect(await buttons.evaluateAll((elements) =>
      elements.every((element) => element.disabled && element.getAttribute('aria-busy') === 'true'))).toBe(true);
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    expect(await row.getAttribute('data-mpr-auth-action-status')).toBe('ready');
    expect(await buttons.evaluateAll((elements) =>
      elements.every((element) => !element.disabled && element.getAttribute('aria-busy') === 'false'))).toBe(true);
    await expect(login).toHaveAttribute('data-mpr-auth-status', 'unauthenticated');
    await expect(login.locator('[role="status"]')).toBeEmpty();
    expect(sessionRequests).toEqual([]);
    await start();
  });
}

for (const provider of ['google', 'apple']) {
  test('F016: ' + provider + ' starts one TAuth redirect and restores the session after return', async ({ page }) => {
    const login = await openCompactLogin(page, false);
    const action = login.locator('[data-mpr-auth-provider="' + provider + '"]');
    await expect(action).toHaveCSS('width', '40px');
    const start = new URL('/auth/' + provider + '/start', AUTH_ORIGIN);
    start.searchParams.set('tenant_id', 'compact');
    start.searchParams.set('return_to', APP_ORIGIN + RETURN_TO);
    await page.route(AUTH_ORIGIN + '/auth/' + provider + '/start**', (route) => route.fulfill({
      contentType: 'text/html',
      body: '<script>location.replace(new URL(location.href).searchParams.get("return_to"))</script>',
    }));
    const request = page.waitForRequest((req) => req.isNavigationRequest() && req.url().startsWith(AUTH_ORIGIN));
    await action.press('Enter');
    expect((await request).url()).toBe(start.href);
    await expect(page).toHaveURL(APP_ORIGIN + RETURN_TO);
    expect(await page.evaluate((key) => localStorage.getItem(key), RESTORE_KEY)).toBe('1');
    await page.route(AUTH_ORIGIN + '/auth/session', (route) => route.fulfill({
      status: 200,
      headers: {
        'access-control-allow-credentials': 'true', 'access-control-allow-origin': APP_ORIGIN,
        'access-control-allow-headers': 'x-requested-with,x-tauth-tenant',
      },
      json: { user_id: 'session-user', user_email: 'session@example.test' },
    }));
    await login.evaluate((element, auth) => element.setAttribute('auth-config', JSON.stringify(auth)), AUTH);
    const authenticated = page.evaluate(() => new Promise((resolve) => {
      document.addEventListener('mpr-ui:auth:authenticated', () => resolve(true), { once: true });
    }));
    await page.addScriptTag({ url: bundleUrl });
    await expect(login).toHaveAttribute('data-mpr-auth-status', 'authenticated');
    expect(await authenticated).toBe(true);
  });
}

test('F016: email opens the configured local page without an inline panel or restore hint', async ({ page }) => {
  const login = await openCompactLogin(page);
  await login.getByRole('button', { name: 'Sign in with email' }).press('Space');
  await expect(page).toHaveURL(APP_ORIGIN + EMAIL_TARGET);
  expect(await page.evaluate((key) => localStorage.getItem(key), RESTORE_KEY)).toBeNull();
});

test('F016: the same owner can show the inline password form beside redirect providers', async ({ page }) => {
  const login = await openCompactLogin(page);
  await login.evaluate((element, auth) => {
    element.setAttribute('auth-config', JSON.stringify({
      ...auth,
      providers: { ...auth.providers, password: { enabled: true } },
      password: {
        loginPath: '/auth/password/login', signupPath: '/auth/password/signup',
        verifyEmailPath: '/auth/password/verify-email', resetStartPath: '/auth/password/reset/start',
        resetCompletePath: '/auth/password/reset/complete',
      },
    }));
  }, AUTH);
  const email = login.getByRole('button', { name: 'Sign in with email' });
  await expect(email).toHaveAttribute('aria-expanded', 'false');
  await email.click();
  await expect(email).toHaveAttribute('aria-expanded', 'true');
  await expect(login.getByRole('textbox', { name: 'Email' })).toBeVisible();
  await expect(login.getByRole('tab', { name: 'Create account' })).toBeVisible();
  await expect(page).toHaveURL(APP_ORIGIN + '/');
  await email.click();
  await expect(login.locator('mpr-password-auth')).toHaveCount(0);
});
