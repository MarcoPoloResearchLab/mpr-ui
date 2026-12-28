// @ts-check

const { test, expect } = require('@playwright/test');

const LOCAL_DEMO_BASE_URL = 'http://127.0.0.1:4177';
const DEMO_BASE_URL = (
  process.env.MPR_UI_DEMO_BASE_URL || LOCAL_DEMO_BASE_URL
).replace(/\/$/, '');
const DEMO_ORIGIN = new URL(DEMO_BASE_URL).origin;
const MAX_DOCUMENT_OVERFLOW_PIXELS = 1;
const MAX_HEADING_FONT_SIZE_PIXELS = 36;
const MAX_CONTROL_HEIGHT_PIXELS = 48;
const MAX_PANEL_RADIUS_PIXELS = 12;

const DEMO_ROUTES = Object.freeze([
  { name: 'Overview', path: '/', currentLink: 'MPR UI' },
  { name: 'Components', path: '/demo/components.html', currentLink: 'Components' },
  { name: 'Workspace', path: '/demo/entity-workspace.html', currentLink: 'Workspace' },
  { name: 'Authentication', path: '/demo/tauth-demo.html', currentLink: 'Authentication' },
]);
const RETIRED_ROUTES = Object.freeze([
  '/demo/auth-provider-chooser.html',
  '/demo/standalone.html',
]);
const VIEWPORTS = Object.freeze([
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'phone', width: 390, height: 844 },
]);
const NAVIGATION_LINKS = Object.freeze(['Components', 'Workspace', 'Authentication', 'Docs']);
const FOUR_POINT_SELECTIONS = Object.freeze([
  { position: 'topLeft', xRatio: 0.25, yRatio: 0.25 },
  { position: 'topRight', xRatio: 0.75, yRatio: 0.25 },
  { position: 'bottomLeft', xRatio: 0.25, yRatio: 0.75 },
  { position: 'bottomRight', xRatio: 0.75, yRatio: 0.75 },
]);

test('demo servers expose the four public routes and keep private files outside the site', async ({ request }) => {
  for (const pathname of [
    '/.env.tauth.example',
    '/demo/tauth-config.yaml',
    '/demo/bootstrap_pinguin.py',
    '/.git/config',
    ...RETIRED_ROUTES,
  ]) {
    const response = await request.get(DEMO_BASE_URL + pathname);
    expect(response.status(), pathname).toBe(404);
  }
  for (const pathname of [
    ...DEMO_ROUTES.map((route) => route.path),
    '/mpr-ui.js',
    '/demo/config-ui.yaml',
    '/docs/custom-elements.md',
  ]) {
    const response = await request.get(DEMO_BASE_URL + pathname);
    expect(response.status(), pathname).toBe(200);
  }
});

test.describe('F010: public demos share the compact MPR shell', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/*', (route) => {
      const { origin, pathname } = new URL(route.request().url());
      return origin === DEMO_ORIGIN && !pathname.startsWith('/auth/')
        ? route.continue()
        : route.abort();
    });
  });

  for (const demoRoute of DEMO_ROUTES) {
    for (const viewport of VIEWPORTS) {
      test(demoRoute.name + ' fits the ' + viewport.name + ' viewport', async ({ page }) => {
        const pageErrors = [];
        const failedLocalResponses = [];
        const authRequests = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        page.on('response', (response) => {
          const { origin, pathname } = new URL(response.url());
          if (origin === DEMO_ORIGIN && response.status() >= 400) {
            failedLocalResponses.push(response.status() + ' ' + pathname);
          }
        });
        page.on('request', (request) => {
          const { origin, pathname } = new URL(request.url());
          if (pathname.startsWith('/auth/') || origin === 'https://accounts.google.com') {
            authRequests.push(request.url());
          }
        });

        await page.setViewportSize(viewport);
        await page.goto(DEMO_BASE_URL + demoRoute.path, { waitUntil: 'load' });
        const header = page.locator('header[data-demo-header]');
        const navigation = header.getByRole('navigation', { name: 'Demo suite' });
        await expect(navigation.getByRole('link')).toHaveText([...NAVIGATION_LINKS]);
        for (const name of NAVIGATION_LINKS) {
          await expect(navigation.getByRole('link', { name, exact: true })).toBeInViewport({ ratio: 1 });
        }
        await expect(header.getByRole('link', { name: 'MPR UI', exact: true })).toBeInViewport();
        await expect(header.getByRole('link', { name: demoRoute.currentLink, exact: true }))
          .toHaveAttribute('aria-current', 'page');
        const main = page.locator('#demo-main');
        await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
        const headerFrame = await header.locator('.demo-frame').boundingBox();
        const mainFrame = await main.boundingBox();
        if (!headerFrame || !mainFrame) {
          throw new Error('Shared layout geometry is unavailable');
        }
        expect(mainFrame.x).toBeCloseTo(headerFrame.x, 0);
        expect(mainFrame.width).toBeCloseTo(headerFrame.width, 0);
        if (demoRoute.name === 'Workspace') {
          await expect(main.locator('[data-demo-video-id]').first()).toBeVisible();
        }
        if (demoRoute.name === 'Authentication') {
          await expect(main.locator('mpr-auth-provider-chooser [data-mpr-auth-provider="email"]')).toBeVisible();
        }
        const footer = page.locator('footer[data-demo-footer]');
        await expect(footer.getByRole('link', { name: 'View source', exact: true })).toBeVisible();
        await expect(footer).toHaveCSS('position', 'static');

        const visualMetrics = await page.evaluate(() => {
          const visibleButtons = Array.from(document.querySelectorAll('button')).filter(
            (buttonElement) => {
              const style = window.getComputedStyle(buttonElement);
              const rect = buttonElement.getBoundingClientRect();
              return style.display !== 'none' && style.visibility !== 'hidden' && rect.height > 0;
            },
          );
          const headingElement = document.querySelector('#demo-main h1');
          if (!headingElement) {
            throw new Error('Demo heading is unavailable');
          }
          const bodyStyle = window.getComputedStyle(document.body);
          const panels = Array.from(document.querySelectorAll('#demo-main section, #demo-main article'));
          return {
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            bodyBackgroundImage: bodyStyle.backgroundImage,
            bodyBackgroundColor: bodyStyle.backgroundColor,
            headingFontSize: Number.parseFloat(window.getComputedStyle(headingElement).fontSize),
            maximumButtonHeight: Math.max(0, ...visibleButtons.map((button) => button.getBoundingClientRect().height)),
            maximumButtonWidth: Math.max(0, ...visibleButtons.map((button) => button.getBoundingClientRect().width)),
            maximumPanelRadius: Math.max(0, ...panels.map((panel) => Number.parseFloat(window.getComputedStyle(panel).borderTopLeftRadius))),
          };
        });

        expect(visualMetrics.documentWidth).toBeLessThanOrEqual(
          visualMetrics.viewportWidth + MAX_DOCUMENT_OVERFLOW_PIXELS,
        );
        expect(visualMetrics.bodyWidth).toBeLessThanOrEqual(
          visualMetrics.viewportWidth + MAX_DOCUMENT_OVERFLOW_PIXELS,
        );
        expect(visualMetrics.bodyBackgroundImage).toBe('none');
        expect(visualMetrics.bodyBackgroundColor).toBe('rgb(15, 17, 20)');
        expect(visualMetrics.headingFontSize).toBeLessThanOrEqual(MAX_HEADING_FONT_SIZE_PIXELS);
        expect(visualMetrics.maximumButtonHeight).toBeLessThanOrEqual(MAX_CONTROL_HEIGHT_PIXELS);
        expect(visualMetrics.maximumButtonWidth).toBeLessThanOrEqual(visualMetrics.viewportWidth);
        expect(visualMetrics.maximumPanelRadius).toBeLessThanOrEqual(MAX_PANEL_RADIUS_PIXELS);
        expect(authRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
        expect(failedLocalResponses).toEqual([]);
      });
    }
  }

  test('the phone navigation connects the four pages by keyboard', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[1]);
    await page.goto(DEMO_BASE_URL + '/');
    const header = page.locator('header[data-demo-header]');
    for (const destination of [...DEMO_ROUTES.slice(1), DEMO_ROUTES[0]]) {
      const link = header.getByRole('link', { name: destination.currentLink, exact: true });
      await link.focus();
      await expect(link).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(DEMO_BASE_URL + destination.path);
    }
  });

  test('the component gallery demonstrates menu placement, section disclosure, and footer menus', async ({ page }) => {
    await page.goto(DEMO_BASE_URL + '/demo/components.html');
    const placement = page.getByLabel('Placement', { exact: true });
    const dropdown = page.locator('#gallery-dropdown');
    const trigger = dropdown.locator('[data-mpr-dropdown="trigger"]');
    const panel = dropdown.locator('[data-mpr-dropdown="panel"]');

    for (const value of ['bottom', 'top']) {
      await placement.selectOption(value);
      await expect(dropdown).toHaveAttribute('data-mpr-dropdown-placement', value);
      await trigger.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await trigger.click();
      await expect(panel).toBeVisible();
      const disclosureButtons = panel.locator('[data-mpr-dropdown="section-trigger"]');
      await expect(disclosureButtons.and(page.locator('[aria-expanded="true"]'))).toHaveCount(1);
      const collapsedSection = disclosureButtons.and(page.locator('[aria-expanded="false"]'));
      await expect(collapsedSection).toHaveCount(1);
      await expect(panel.locator('[data-mpr-dropdown="section"]')).toHaveCount(3);
      await collapsedSection.click();
      await expect(disclosureButtons.and(page.locator('[aria-expanded="true"]'))).toHaveCount(2);
      const triggerBox = await trigger.boundingBox();
      const panelBox = await panel.boundingBox();
      if (!triggerBox || !panelBox) {
        throw new Error('Menu placement geometry is unavailable');
      }
      if (value === 'top') {
        expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(triggerBox.y);
      } else {
        expect(panelBox.y).toBeGreaterThanOrEqual(triggerBox.y + triggerBox.height);
      }
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();
    }

    await page.goto(DEMO_BASE_URL + '/demo/components.html#mpr-footer');
    const footer = page.locator('#gallery-footer');
    const footerTrigger = footer.locator('[data-mpr-footer="dropdown"] [data-mpr-dropdown="trigger"]');
    await footerTrigger.click();
    await expect(footer.locator('[data-mpr-footer="dropdown"] [data-mpr-dropdown="panel"]')).toBeVisible();
  });

  test('the Authentication preview switches provider variants and emits intent', async ({ page }) => {
    await page.goto(DEMO_BASE_URL + '/demo/tauth-demo.html');
    const chooser = page.locator('#provider-demo-all');
    const variant = page.locator('[data-auth-provider-variant]');
    for (const layout of [
      { option: 'icon-row', providers: ['apple', 'google', 'email'] },
      { option: 'google-only', providers: ['google'] },
      { option: 'google-email', providers: ['google', 'email'] },
      { option: 'stack', providers: ['apple', 'google', 'email'] },
    ]) {
      await variant.selectOption(layout.option);
      await expect(chooser.locator('[data-mpr-auth-provider]')).toHaveCount(layout.providers.length);
      for (const provider of layout.providers) {
        await expect(chooser.locator('[data-mpr-auth-provider="' + provider + '"]')).toBeVisible();
      }
      if (layout.option === 'icon-row') {
        await expect(chooser).toHaveAttribute('variant', 'icon-row');
      }
    }
    const eventLog = page.locator('#provider-demo-event-log');
    for (const provider of ['apple', 'google', 'email']) {
      await chooser.locator('[data-mpr-auth-provider="' + provider + '"]').click();
      await expect(eventLog).toContainText(new RegExp('mpr-auth-provider:select[^\\n]*' + provider, 'i'));
    }
    await expect(chooser.locator('[data-mpr-auth-provider-chooser="email-panel"]')).toBeVisible();
    await page.getByRole('button', { name: 'Back to providers' }).click();
    await expect(chooser.locator('[data-mpr-auth-provider="email"]')).toBeFocused();
    await expect(chooser.locator('[data-mpr-auth-provider-chooser="email-panel"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Markup' }).click();
    await expect(page.locator('#provider-demo-markup')).toContainText('mpr-auth-provider-chooser');
  });

  test('the featured workspace opens directly and shows video details', async ({ page }) => {
    await page.goto(DEMO_BASE_URL + '/');
    await page.getByRole('link', { name: 'Full workspace' }).click();
    await expect(page).toHaveURL(DEMO_BASE_URL + '/demo/entity-workspace.html?playlist=launch-queue&video=launch-briefing');
    await page.locator('[data-demo-video-action="details"]').first().click();
    const detailDrawer = page.locator('#entity-demo-drawer');
    await expect(detailDrawer).toHaveAttribute('data-mpr-detail-drawer-open', 'true');
    const drawerMetrics = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    }));
    expect(drawerMetrics.documentWidth).toBeLessThanOrEqual(
      drawerMetrics.viewportWidth + MAX_DOCUMENT_OVERFLOW_PIXELS,
    );
  });

  for (const viewport of VIEWPORTS) {
    test('the scoped theme specimen exposes four working quadrant points on ' + viewport.name, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(DEMO_BASE_URL + '/demo/components.html#mpr-theme-toggle');
      await page.getByLabel('Theme control', { exact: true }).selectOption('quadrant');
      const frame = page.frameLocator('#theme-example');
      const toggleHost = frame.locator('#gallery-theme-toggle');
      await expect(toggleHost).toHaveAttribute('data-mpr-theme-toggle-variant', 'square');
      const control = toggleHost.locator('button[data-mpr-theme-toggle="control"][data-variant="square"]');
      const grid = control.locator('[data-mpr-theme-toggle="grid"]');
      const points = grid.locator('[data-mpr-theme-toggle="quad"]');
      await expect(control).toBeVisible();
      await expect(points).toHaveCount(4);
      await expect(grid.locator('[data-mpr-theme-toggle="quad"][data-quad-enabled="true"]')).toHaveCount(4);

      // Read the four named modes from the specimen's public configuration.
      const themeConfigSource = await toggleHost.getAttribute('theme-config');
      if (!themeConfigSource) {
        throw new Error('Theme preview configuration is unavailable');
      }
      const { control: themeControl } = JSON.parse(themeConfigSource);
      expect(themeControl.kind).toBe('quadrant');
      expect(new Set(Object.values(themeControl.choices)).size).toBe(4);

      await control.scrollIntoViewIfNeeded();
      const controlBox = await control.boundingBox();
      const gridBox = await grid.boundingBox();
      if (!controlBox || !gridBox) {
        throw new Error('Theme control geometry is unavailable');
      }

      for (const selection of FOUR_POINT_SELECTIONS) {
        const selectedMode = themeControl.choices[selection.position];
        await control.click({
          position: {
            x: gridBox.x - controlBox.x + gridBox.width * selection.xRatio,
            y: gridBox.y - controlBox.y + gridBox.height * selection.yRatio,
          },
        });
        await expect(control).toHaveAttribute('data-square-mode', selectedMode);
        await expect(frame.locator('#gallery-theme-preview')).toHaveAttribute('data-gallery-mode', selectedMode);
      }
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 17, 20)');
    });
  }
});

test('the gallery navigates by component and displays live drawer events and markup', async ({ page }) => {
  await page.goto(DEMO_BASE_URL + '/demo/components.html#mpr-detail-drawer');
  await expect(page.locator('#component-picker option')).toHaveCount(22);
  await page.getByLabel('Placement', { exact: true }).selectOption('left');
  const trigger = page.getByRole('button', { name: 'Video details' });
  await trigger.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.locator('#gallery-events')).toContainText('mpr-detail-drawer:close');
  await page.getByRole('button', { name: 'Markup' }).click();
  await expect(page.locator('#gallery-markup')).toContainText('placement="left"');
  await expect(page.locator('#gallery-markup')).toContainText('Studio briefing');
  await expect(page.locator('#gallery-stage')).toContainText('7:21');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#component-picker').selectOption('mpr-settings');
  await expect(page).toHaveURL(/#mpr-settings$/);
  await page.goBack();
  await expect(trigger).toBeVisible();
});

test('site theme persists separately from the theme example', async ({ page }) => {
  await page.goto(DEMO_BASE_URL + '/');
  await page.locator('[data-demo-header] mpr-theme-toggle input').click();
  await expect(page.locator('body')).toHaveAttribute('data-mpr-theme', 'light');
  await page.goto(DEMO_BASE_URL + '/demo/components.html#mpr-theme-toggle');
  await page.getByLabel('Theme control', { exact: true }).selectOption('cycle');
  await page.frameLocator('#theme-example').locator('mpr-theme-toggle button').click();
  await expect(page.locator('body')).toHaveAttribute('data-mpr-theme', 'light');
  await expect(page.locator('[data-demo-header] mpr-theme-toggle input')).not.toBeChecked();
});

test('Back closes a gallery drawer and restores page interaction', async ({ page }) => {
  await page.goto(DEMO_BASE_URL + '/demo/components.html#mpr-settings');
  await page.locator('#component-list a[href="#mpr-detail-drawer"]').click();
  await page.getByRole('button', { name: 'Video details' }).click();
  await expect(page.locator('#demo-main')).toHaveJSProperty('inert', true);
  await page.goBack();
  await expect(page.locator('#demo-main')).toHaveJSProperty('inert', false);
  await expect(page.locator('#gallery-stage mpr-settings')).toBeVisible();
  await page.getByRole('link', { name: 'Workspace', exact: true }).click();
  await expect(page.locator('#entity-demo-loaded')).toBeVisible();
});

test('skip to content keeps the active component and its live selection markup', async ({ page }) => {
  await page.goto(DEMO_BASE_URL + '/demo/components.html#mpr-entity-tile');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#demo-main')).toBeFocused();
  await expect(page).toHaveURL(/#mpr-entity-tile$/);
  await page.locator('#gallery-stage button').click();
  await page.getByRole('button', { name: 'Markup' }).click();
  await expect(page.locator('#gallery-markup')).toContainText('aria-pressed="true"');
});
