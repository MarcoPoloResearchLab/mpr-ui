// @ts-check

const { test, expect } = require('./support/browserCoverage');
const { visitLoginButtonFixture } = require('./support/fixturePage');

const ICON_ONLY_BUTTON_VARIANTS = Object.freeze([
  Object.freeze({ buttonShape: 'square', buttonSize: 'small' }),
  Object.freeze({ buttonShape: 'circle', buttonSize: 'small' }),
  Object.freeze({ buttonShape: 'square', buttonSize: 'large' }),
  Object.freeze({ buttonShape: 'circle', buttonSize: 'large' }),
]);

async function renderedGeometry(locator) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  if (bounds === null) {
    throw new Error('Expected the visible Google login control to have rendered bounds.');
  }

  return locator.evaluate((element, box) => {
    const styles = window.getComputedStyle(element);
    return {
      width: box.width,
      height: box.height,
      borderRadius: styles.borderRadius,
      borderTopWidth: styles.borderTopWidth,
      borderRightWidth: styles.borderRightWidth,
      borderBottomWidth: styles.borderBottomWidth,
      borderLeftWidth: styles.borderLeftWidth,
    };
  }, bounds);
}

test.describe('Standalone login button presentation', () => {
  test('F008: renders an Apple-only control without Google settings', async ({ page }) => {
    await visitLoginButtonFixture(page);
    const loginButton = page.locator('mpr-login-button#fixture-login-button');

    await loginButton.evaluate((element) => {
      element.setAttribute('auth-config', JSON.stringify({
        tauthUrl: 'https://auth.example.test',
        tenantId: 'fixture-tenant',
        logoutPath: '/auth/logout',
        sessionPath: '/auth/session',
        providers: {
          google: { enabled: false },
          apple: {
            enabled: true,
            startPath: '/auth/apple/start',
            returnTo: 'current-origin',
            label: 'Sign in with Apple',
          },
          password: { enabled: false },
        },
      }));
    });

    const appleControl = page.getByRole('button', { name: 'Sign in with Apple' });
    await expect(appleControl).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toHaveCount(0);
    await expect(loginButton).toHaveAttribute('data-mpr-auth-providers', 'apple');
    const controlBox = await appleControl.boundingBox();
    expect(controlBox).not.toBeNull();
    expect(controlBox?.width || 0).toBeGreaterThanOrEqual(140);
    expect(controlBox?.height || 0).toBeGreaterThanOrEqual(44);
    const artwork = appleControl.locator('img');
    await expect(artwork).toHaveAttribute('alt', '');
    await expect.poll(() => artwork.evaluate((image) => /** @type {HTMLImageElement} */ (image).naturalHeight)).toBe(88);
    expect((await artwork.boundingBox())?.height).toBe(controlBox?.height);
  });

  test('keeps Google and Apple visible with branded clearance on a narrow login surface', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await visitLoginButtonFixture(page);
    const loginButton = page.locator('#fixture-login-button');
    await loginButton.evaluate((element) => {
      const config = JSON.parse(element.getAttribute('auth-config') || '{}');
      config.providers.apple = {
        enabled: true,
        startPath: '/auth/apple/start',
        returnTo: '/app/',
        label: 'Sign in with Apple',
      };
      element.setAttribute('auth-config', JSON.stringify(config));
    });

    const apple = page.getByRole('button', { name: 'Sign in with Apple' });
    const google = page.getByRole('button', { name: 'Sign in with Google' });
    const group = page.locator('[data-mpr-auth-actions="controls"]');
    await expect(apple).toBeVisible();
    await expect(google).toBeVisible();
    const [appleBox, googleBox, groupBox] = await Promise.all([
      apple.boundingBox(), google.boundingBox(), group.boundingBox(),
    ]);
    if (!appleBox || !googleBox || !groupBox) {
      throw new Error('Expected rendered Google and Apple controls and their group.');
    }
    expect(appleBox.height).toBeGreaterThanOrEqual(googleBox.height);
    expect(appleBox.width).toBeGreaterThanOrEqual(googleBox.width);
    expect(appleBox.y - (googleBox.y + googleBox.height)).toBeGreaterThanOrEqual(appleBox.height / 10);
    expect(appleBox.x).toBeGreaterThanOrEqual(groupBox.x);
    expect(appleBox.x + appleBox.width).toBeLessThanOrEqual(groupBox.x + groupBox.width);
  });

  test('B059: renders one nonce-bound Google control that starts the popup flow', async ({ page }) => {
    await visitLoginButtonFixture(page);

    const loginButton = page.locator('mpr-login-button#fixture-login-button');
    const googleControl = page.getByRole('button', { name: 'Sign in with Google' });

    await expect(page.getByRole('button')).toHaveCount(1);
    await expect(googleControl).toBeVisible();
    await expect(googleControl).toBeEnabled();
    await expect(loginButton).not.toHaveAttribute('role', 'button');
    await expect(page.getByText('Legacy CTA fallback', { exact: true })).toHaveCount(0);

    const initialControlBox = await googleControl.boundingBox();
    expect(initialControlBox).not.toBeNull();
    expect(initialControlBox?.height || 0).toBeGreaterThanOrEqual(40);
    await expect(googleControl).toHaveCSS('display', 'block');

    await expect.poll(() => page.evaluate(() => window.__loginButtonRequestPaths)).toEqual(['/auth/nonce']);
    await expect.poll(() => page.evaluate(() => window.__loginButtonGoogleInitializeCalls)).toEqual([
      { clientId: 'fixture-google-client', nonce: 'fixture-login-nonce' },
    ]);
    const slotWidth = await page
      .locator('[data-mpr-auth-actions="controls"]')
      .evaluate((element) => element.clientWidth);
    await expect.poll(() => page.evaluate(() => window.__loginButtonRenderCalls)).toEqual([
      {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'pill',
        width: String(Math.min(slotWidth, 400)),
      },
    ]);

    await googleControl.click();
    await expect(page.getByRole('status', { includeHidden: true })).toBeEmpty();
    await expect(googleControl).toBeEnabled();

    await page.evaluate(() => {
      window.__loginButtonNonceFailure = true;
      document.querySelector('#fixture-login-button')?.setAttribute('button-theme', 'filled_blue');
    });

    await expect(page.getByRole('status')).toHaveText('Unable to start Google sign-in. Try again.');
    await expect(page.getByRole('status')).toBeVisible();

    await loginButton.evaluate((element) => {
      window.__loginButtonNonceFailure = false;
      element.setAttribute('button-theme', 'outline');
    });
    await expect(page.getByRole('button')).toHaveCount(1);
    await expect(googleControl).toBeVisible();

    await page.evaluate(() => {
      const loginButtonElement = document.querySelector('#fixture-login-button');
      const loginPanel = loginButtonElement?.parentElement;
      loginButtonElement?.remove();
      if (loginButtonElement && loginPanel) {
        loginPanel.appendChild(loginButtonElement);
      }
    });
    await expect(page.getByRole('button')).toHaveCount(1);
    await expect(googleControl).toBeVisible();
    await expect(loginButton).not.toHaveAttribute('role', 'button');
  });

  test('B059: popup start keeps the visible Google control geometry unchanged', async ({ page }) => {
    await visitLoginButtonFixture(page);

    const controlGroup = page.getByRole('group', { name: 'Google sign-in control' });
    const googleControl = page.getByRole('button', { name: 'Sign in with Google' });

    await expect(controlGroup).toBeVisible();
    await expect(googleControl).toBeVisible();

    const initialGroupGeometry = await renderedGeometry(controlGroup);
    const initialControlGeometry = await renderedGeometry(googleControl);

    await googleControl.click();

    await expect(page.getByRole('status', { includeHidden: true })).toBeEmpty();

    expect(await renderedGeometry(controlGroup)).toEqual(initialGroupGeometry);
    expect(await renderedGeometry(googleControl)).toEqual(initialControlGeometry);
  });

  test('B078: resizes the Google control without refreshing its nonce', async ({ page }) => {
    await visitLoginButtonFixture(page);
    const googleControl = page.getByRole('button', { name: 'Sign in with Google' });
    const controls = page.locator('[data-mpr-auth-actions="controls"]');
    await expect(googleControl).toBeVisible();

    for (const viewportWidth of [360, 480, 1280]) {
      await page.setViewportSize({ width: viewportWidth, height: 720 });
      const expectedWidth = await controls.evaluate((element) => Math.min(element.clientWidth, 400));
      await expect(googleControl).toHaveCSS('width', `${expectedWidth}px`);
      const buttonBounds = await googleControl.boundingBox();
      const slotBounds = await controls.boundingBox();
      expect(buttonBounds.x).toBeGreaterThanOrEqual(slotBounds.x);
      expect(buttonBounds.x + buttonBounds.width).toBeLessThanOrEqual(slotBounds.x + slotBounds.width);
    }

    await expect.poll(() => page.evaluate(() => window.__loginButtonRequestPaths)).toEqual(['/auth/nonce']);
    await expect.poll(() => page.evaluate(() => window.__loginButtonRenderCalls.length)).toBe(4);
    await page.locator('mpr-login-button').evaluate((element) => element.remove());
    await page.setViewportSize({ width: 360, height: 720 });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await page.evaluate(() => window.__loginButtonRenderCalls.length)).toBe(4);
  });

  test('B078: hidden login surfaces keep the provider default button width', async ({ page }) => {
    await visitLoginButtonFixture(page);

    const loginButton = page.locator('mpr-login-button#fixture-login-button');
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__loginButtonRenderCalls.length)).toBe(1);

    await page.evaluate(() => {
      document.querySelector('.login-panel')?.setAttribute('style', 'display:none');
    });
    await loginButton.evaluate((element) => {
      element.setAttribute('button-theme', 'filled_blue');
    });

    await expect.poll(() => page.evaluate(() => window.__loginButtonRenderCalls.length)).toBe(2);
    const hiddenRenderCall = await page.evaluate(() => window.__loginButtonRenderCalls[1]);
    expect(hiddenRenderCall.theme).toBe('filled_blue');
    expect(hiddenRenderCall.width).toBeUndefined();

    await page.evaluate(() => document.querySelector('.login-panel').removeAttribute('style'));
    const slotWidth = await page.locator('[data-mpr-auth-actions="controls"]').evaluate((element) => element.clientWidth);
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toHaveCSS('width', `${Math.min(slotWidth, 400)}px`);
  });

  test('B059: recovers after a nonce refresh fails and removes its timer on disconnect', async ({ page }) => {
    await page.clock.install();
    await visitLoginButtonFixture(page);

    const loginButton = page.locator('mpr-login-button#fixture-login-button');
    const googleControlHost = loginButton.locator('[data-mpr-auth-action="google"]');
    await expect.poll(() => page.evaluate(() => window.__loginButtonRequestPaths)).toEqual([
      '/auth/nonce',
    ]);

    await page.evaluate(() => {
      window.__loginButtonNonceFailure = true;
    });
    await page.clock.fastForward(4 * 60 * 1000);
    await expect.poll(() => page.evaluate(() => window.__loginButtonRequestPaths)).toEqual([
      '/auth/nonce',
      '/auth/nonce',
    ]);
    await expect(page.getByRole('status')).toHaveText(
      'Unable to start Google sign-in. Try again.',
    );
    await expect(googleControlHost).toHaveAttribute('data-mpr-google-error', 'nonce-failed');
    await expect(googleControlHost).not.toHaveAttribute('data-mpr-google-ready');
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toHaveCount(0);

    await page.evaluate(() => {
      window.__loginButtonNonceFailure = false;
    });
    await page.clock.fastForward(30 * 1000);
    await expect.poll(() => page.evaluate(() => window.__loginButtonRequestPaths)).toEqual([
      '/auth/nonce',
      '/auth/nonce',
      '/auth/nonce',
    ]);
    await expect.poll(() => page.evaluate(() => window.__loginButtonRenderCalls.length)).toBe(2);
    await expect(googleControlHost).toHaveAttribute('data-mpr-google-ready', 'true');
    await expect(googleControlHost).not.toHaveAttribute('data-mpr-google-error');

    await loginButton.evaluate((element) => element.remove());
    await page.clock.fastForward(4 * 60 * 1000);
    await expect.poll(() => page.evaluate(() => window.__loginButtonRequestPaths)).toHaveLength(3);
  });

  test('Google button becomes ready after three retryable nonce failures', async ({ page }) => {
    await page.clock.install();
    await visitLoginButtonFixture(page);
    const loginButton = page.locator('mpr-login-button#fixture-login-button');
    const googleControl = loginButton.locator('[data-mpr-auth-action="google"]');
    await expect(googleControl).toHaveAttribute('data-mpr-google-ready', 'true');
    await loginButton.evaluate((element) => {
      window.__loginButtonNonceBusyResponses = 3;
      element.setAttribute('button-theme', 'filled_blue');
    });
    await expect(googleControl).toHaveAttribute('aria-busy', 'true');
    await page.clock.runFor(3000);
    await expect(googleControl).toHaveAttribute('data-mpr-google-ready', 'true');
    await expect(loginButton.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    expect(await page.evaluate(() => window.__loginButtonRequestPaths)).toEqual(Array(5).fill('/auth/nonce'));
  });

  for (const keepMounted of [true, false]) {
    const scenario = keepMounted ? 'recovers' : 'cancels recovery on disconnect';
    test(`Google button ${scenario} after exhausting HTTP 503 retries`, async ({ page }) => {
      await page.clock.install();
      await visitLoginButtonFixture(page);
      const loginButton = page.locator('mpr-login-button#fixture-login-button');
      const googleControl = loginButton.locator('[data-mpr-auth-action="google"]');
      await expect(googleControl).toHaveAttribute('data-mpr-google-ready', 'true');
      await page.evaluate(() => { window.__loginButtonNonceBusyResponses = 4; });
      await page.clock.fastForward(4 * 60 * 1000);
      await expect(googleControl).toHaveAttribute('aria-busy', 'true');
      await page.clock.runFor(3000);
      await expect(googleControl).toHaveAttribute('data-mpr-google-error', 'nonce-failed');
      expect(await page.evaluate(() => window.__loginButtonRequestPaths)).toHaveLength(5);

      if (!keepMounted) {
        await loginButton.evaluate(element => element.remove());
      }
      await page.clock.fastForward(30 * 1000);
      if (keepMounted) {
        await expect(loginButton.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
      }
      expect(await page.evaluate(() => window.__loginButtonRequestPaths)).toHaveLength(keepMounted ? 6 : 5);
    });
  }

  test('B059: icon-only login controls preserve their square footprint', async ({ page }) => {
    await visitLoginButtonFixture(page);

    const loginButton = page.locator('mpr-login-button#fixture-login-button');
    const googleControl = page.getByRole('button', { name: 'Sign in with Google' });

    for (const buttonVariant of ICON_ONLY_BUTTON_VARIANTS) {
      await loginButton.evaluate((element, variant) => {
        element.setAttribute('button-shape', variant.buttonShape);
        element.setAttribute('button-size', variant.buttonSize);
      }, buttonVariant);

      await expect(googleControl).toBeVisible();

      expect(await page.evaluate(() => window.__loginButtonRenderCalls.at(-1).width)).toBeUndefined();

      const controlBox = await googleControl.boundingBox();
      expect(controlBox).not.toBeNull();
      if (controlBox === null) {
        throw new Error('Expected the configured Google login control to have visible bounds.');
      }

      expect(controlBox.width).toBeGreaterThan(0);
      expect(controlBox.height).toBeGreaterThan(0);
      expect(Math.abs(controlBox.width - controlBox.height)).toBeLessThanOrEqual(1);
    }
  });
});
