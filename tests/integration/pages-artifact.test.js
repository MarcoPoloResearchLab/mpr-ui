// @ts-check

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { mkdtempSync, readFileSync, readdirSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { resolve, relative, extname } = require('node:path');
const test = require('node:test');
const { chromium, expect } = require('@playwright/test');
const yaml = require('js-yaml');
const { googleIdentityStub } = require('../e2e/support/fixturePage');
const readerFixture = require('../fixtures/reader-synchronization.json');

const REPOSITORY_ROOT = resolve(__dirname, '../..');
const PUBLIC_ORIGIN = 'https://ui.mprlab.com';
const AUTH_ORIGIN = 'https://tauth-api.mprlab.com';
const GOOGLE_IDENTITY_URL = 'https://accounts.google.com/gsi/client';
const YAML_PARSER_URL = 'https://cdn.jsdelivr.net/npm/js-yaml@5.4.1/dist/browser/js-yaml.umd.min.js';
const YAML_PARSER = readFileSync(resolve(REPOSITORY_ROOT, 'node_modules/js-yaml/dist/browser/js-yaml.umd.min.js'));
const AUTH_PAGE = '/demo/tauth-demo.html';
const AUTH_CONFIG = '/demo/config-ui.yaml';
const READER_FILES = Object.freeze([
  'reader-synchronization.mjs', 'reader-synchronization.d.mts',
  'docs/reader-synchronization.md', 'docs/reader-adapters.mjs',
]);
const DEMO_PAGES = Object.freeze([
  '/', '/demo/components.html', '/demo/entity-workspace.html', AUTH_PAGE,
]);
const RETIRED_PAGES = Object.freeze([
  '/demo/auth-provider-chooser.html', '/demo/standalone.html',
]);
const AUTH_SURFACES = Object.freeze([
  { path: AUTH_PAGE + '?view=sign-in', tagName: 'mpr-header' },
  { path: AUTH_PAGE + '?view=sign-in&surface=standalone', tagName: 'mpr-login-button' },
]);
const PROVIDER_CONTROLS = Object.freeze([
  'Sign in with Google', 'Sign in with Apple', 'Continue with email',
]);
const CONTENT_TYPES = Object.freeze({
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.yaml': 'application/yaml', '.svg': 'image/svg+xml',
  '.md': 'text/markdown', '.mjs': 'application/javascript',
});

/** @param {string} directory @returns {string[]} */
function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = resolve(directory, entry.name);
    assert.equal(entry.isSymbolicLink(), false, entryPath);
    return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
  });
}

/** @param {string} directory */
function contentInventory(directory) {
  return Object.fromEntries(listFiles(directory).sort().map((filePath) => [
    relative(directory, filePath),
    createHash('sha256').update(readFileSync(filePath)).digest('hex'),
  ]));
}

/** @param {import('@playwright/test').BrowserContext} context */
async function verifyReaderExample(context) {
  const page = await context.newPage();
  try {
    const url = PUBLIC_ORIGIN + '/reader-fixture';
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: '<p></p>' }));
    await page.goto(url);
    const results = await page.evaluate(async ({ input, tokens, positions }) => {
      const { createReaderSynchronization } = await import(new URL('/reader-synchronization.mjs', location.href).href);
      const { playbackHighlighter } = await import(new URL('/docs/reader-adapters.mjs', location.href).href);
      const reader = createReaderSynchronization(input);
      const paragraph = document.querySelector('p');
      const spans = tokens.map(token => {
        const span = document.createElement('span');
        span.textContent = token.value;
        paragraph.append(span);
        return span;
      });
      let positionMs = 0;
      const timer = playbackHighlighter(
        () => ({ reader, positionMs, playing: false, rate: 1 }),
        ids => spans.forEach((span, index) => {
          span.classList.toggle('active', ids.includes(tokens[index].token_id));
        }),
        window,
      );
      const observations = positions.map(([position]) => {
        positionMs = position;
        timer.synchronize();
        const ids = tokens.flatMap((token, index) => spans[index].classList.contains('active') ? [token.token_id] : []);
        return [reader.activeIndex(position), reader.nextBoundaryMs(position), ids];
      });
      timer.dispose();
      return observations;
    }, readerFixture);
    assert.deepEqual(results, readerFixture.positions.map(([, index, next]) =>
      [index, next, index === -1 ? [] : readerFixture.input.cues[index].wordIds]));
    await expect(page.locator('p')).toHaveText(readerFixture.tokens.map(token => token.value).join(''));
    await expect(page.locator('.active')).toHaveText(['Cafe\u0301', 'go']);
    await expect(page.locator('.active').first()).toBeVisible();
  } finally {
    await page.close();
  }
}

test('Pages ships the reader, exports four demos and confines live auth controls to Authentication', async () => {
  const temporaryRoot = mkdtempSync(resolve(tmpdir(), 'mpr-ui-pages-'));
  const artifactRoot = resolve(temporaryRoot, 'first');
  try {
    for (const buildDirectory of [artifactRoot, resolve(temporaryRoot, 'second')]) {
      execFileSync('docker', [
        'buildx', 'build', '--file', 'Dockerfile.pages',
        '--output', `type=local,dest=${buildDirectory}`, '.',
      ], { cwd: REPOSITORY_ROOT, stdio: 'pipe', timeout: 120000 });
    }
    const artifactInventory = contentInventory(artifactRoot);
    const artifactPaths = Object.keys(artifactInventory);
    const demoPages = artifactPaths.filter((path) => /^(?:index\.html|demo\/[^/]+\.html)$/.test(path));
    assert.deepEqual(demoPages, DEMO_PAGES.map((path) => path === '/' ? 'index.html' : path.slice(1)).sort());
    assert.deepEqual(artifactInventory, contentInventory(resolve(temporaryRoot, 'second')));
    for (const artifactPath of artifactPaths) {
      if (READER_FILES.includes(artifactPath)) continue;
      assert.match(artifactPath, /^(?:index\.html|mpr-ui(?:-config)?\.js|mpr-ui\.css|js\/core\/backendClient\.js|product-catalog\.mjs|product-directory\.css|data\/product-catalog\.json|README\.md|ARCHITECTURE\.md|CHANGELOG\.md|LICENSE|COMMERCIAL_LICENSE\.md|CONTRIBUTOR_LICENSE\.md|(?:demo|docs)\/[^/]+\.(?:html|js|css|svg|json|yaml|md))$/);
      assert.doesNotMatch(artifactPath, /(?:tauth-config|bootstrap|\.env|test|release_helper)/);
    }
    for (const requiredPath of ['index.html', 'mpr-ui.js', 'demo/config-ui.yaml', 'docs/custom-elements.md', 'product-catalog.mjs', 'product-directory.css', 'data/product-catalog.json', 'docs/product-catalog.md', 'docs/maintainer-guide.md', 'docs/auth-form-locales.md', 'LICENSE', 'COMMERCIAL_LICENSE.md', 'CONTRIBUTOR_LICENSE.md']) {
      assert.ok(artifactInventory[requiredPath], requiredPath);
    }
    for (const asset of [...READER_FILES, 'product-catalog.mjs', 'product-directory.css', 'data/product-catalog.json']) {
      assert.deepEqual(readFileSync(resolve(artifactRoot, asset)), readFileSync(resolve(REPOSITORY_ROOT, asset)));
    }
    const config = yaml.load(readFileSync(resolve(artifactRoot, 'demo/config-ui.yaml'), 'utf8'));
    const hostedEnvironments = config.environments.filter((environment) => environment.origins.includes(PUBLIC_ORIGIN));
    assert.equal(hostedEnvironments.length, 1);
    assert.equal(hostedEnvironments[0].auth.tauthUrl, AUTH_ORIGIN);
    assert.equal(hostedEnvironments[0].auth.tenantId, 'mpr-ui-demo');

    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const unhandledRequests = [];
      await context.route('**/*', async (route) => {
        unhandledRequests.push(route.request().url());
        await route.abort();
      });
      await context.route(YAML_PARSER_URL, (route) => route.fulfill({
        contentType: 'application/javascript', body: YAML_PARSER,
      }));
      await context.route(GOOGLE_IDENTITY_URL, (route) => route.fulfill({
        contentType: 'application/javascript', body: googleIdentityStub,
      }));
      await context.route(`${PUBLIC_ORIGIN}/**`, async (route) => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname === '/.mprlab-release.json') {
          return route.fulfill({ json: { schema_version: 2, version: 'v4.3.22' } });
        }
        const assetPath = pathname === '/' ? 'index.html' : pathname.slice(1);
        if (!Object.hasOwn(artifactInventory, assetPath)) {
          await route.fulfill({ status: 404 });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: CONTENT_TYPES[extname(assetPath)],
          body: readFileSync(resolve(artifactRoot, assetPath)),
        });
      });
      await context.route(`${AUTH_ORIGIN}/auth/**`, async (route) => {
        const pathname = new URL(route.request().url()).pathname;
        const headers = {
          'access-control-allow-origin': PUBLIC_ORIGIN,
          'access-control-allow-credentials': 'true',
          'access-control-allow-headers': 'content-type,x-tauth-tenant,x-requested-with',
          'access-control-allow-methods': 'GET,POST,OPTIONS',
        };
        if (route.request().method() === 'OPTIONS') {
          await route.fulfill({ status: 204, headers });
          return;
        }
        if (pathname === '/auth/nonce') {
          await route.fulfill({ headers, json: { nonce: 'pages-render-contract-nonce' } });
          return;
        }
        assert.equal(pathname, '/auth/session');
        await route.fulfill({ status: 204, headers });
      });
      await verifyReaderExample(context);
      const page = await context.newPage();
      const pageErrors = [];
      const failedSiteResponses = [];
      const authRequests = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      page.on('response', (response) => {
        if (response.url().startsWith(PUBLIC_ORIGIN + '/') && response.status() >= 400) {
          failedSiteResponses.push(response.url());
        }
      });
      page.on('request', (request) => {
        const url = request.url();
        if (url === GOOGLE_IDENTITY_URL || url === PUBLIC_ORIGIN + AUTH_CONFIG || url.startsWith(AUTH_ORIGIN + '/')) {
          authRequests.push(url);
        }
      });
      for (const pagePath of DEMO_PAGES) {
        const response = await page.goto(PUBLIC_ORIGIN + pagePath);
        assert.equal(response?.status(), 200, pagePath);
        await expect(page.getByRole('navigation', { name: 'Demo suite' }).getByRole('link'))
          .toHaveText(['Components', 'Workspace', 'Authentication', 'Docs']);
        await expect(page.locator('#demo-main').getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.locator('#demo-auth-owner')).toHaveCount(0);
      }
      const chooser = page.locator('#provider-demo-all');
      await expect(chooser.locator('[data-mpr-auth-provider]')).toHaveCount(3);
      await chooser.locator('[data-mpr-auth-provider="email"]').click();
      await expect(chooser.locator('[data-mpr-auth-provider-chooser="email-panel"]')).toBeVisible();
      assert.deepEqual(authRequests, []);

      for (const surface of AUTH_SURFACES) {
        const response = await page.goto(PUBLIC_ORIGIN + surface.path);
        assert.equal(response?.status(), 200, surface.path);
        const owner = page.locator('#demo-auth-owner');
        await expect(owner).toHaveCount(1);
        await expect(owner).toHaveJSProperty('localName', surface.tagName);
        await expect(page.locator('[data-config-url]')).toHaveCount(1);
        for (const controlName of PROVIDER_CONTROLS) {
          await expect(owner.getByRole('button', { name: controlName, exact: true })).toBeVisible();
        }
        const horizontalOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        assert.ok(horizontalOverflow <= 1, surface.path);
      }
      assert.ok(authRequests.includes(PUBLIC_ORIGIN + AUTH_CONFIG));
      assert.deepEqual(pageErrors, []);
      assert.deepEqual(failedSiteResponses, []);
      assert.deepEqual(unhandledRequests, []);
      for (const pagePath of RETIRED_PAGES) {
        const response = await page.goto(PUBLIC_ORIGIN + pagePath);
        assert.equal(response?.status(), 404, pagePath);
      }
      await context.close();
    } finally {
      await browser.close();
    }
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
