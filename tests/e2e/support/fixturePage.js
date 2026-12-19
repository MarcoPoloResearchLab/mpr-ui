// @ts-check

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const CDN_BUNDLE_URL = 'https://cdn.jsdelivr.net/gh/MarcoPoloResearchLab/mpr-ui@latest/mpr-ui.js';
const CDN_STYLES_URL = 'https://cdn.jsdelivr.net/gh/MarcoPoloResearchLab/mpr-ui@latest/mpr-ui.css';
const CDN_CONFIG_URL = 'https://cdn.jsdelivr.net/gh/MarcoPoloResearchLab/mpr-ui@latest/mpr-ui-config.js';
const YAML_PARSER_URL =
  'https://cdn.jsdelivr.net/npm/js-yaml@5.4.1/dist/browser/js-yaml.umd.min.js';
const GOOGLE_IDENTITY_URL = 'https://accounts.google.com/gsi/client';
const RUNTIME_CONFIG_URL = 'https://api.fixture.test/config-ui.yaml';
const RUNTIME_AUTH_ORIGIN = 'https://auth.fixture.test';
const RUNTIME_AUTH_TENANT_ID = 'fixture-config-tenant';
const RUNTIME_SESSION_PATH = '/auth/custom-session';
const RUNTIME_SESSION_URL = RUNTIME_AUTH_ORIGIN + RUNTIME_SESSION_PATH;
const RUNTIME_NONCE_URL = RUNTIME_AUTH_ORIGIN + '/auth/nonce';
const RUNTIME_RESTORE_HINT_KEY =
  'tauth.restore.v1:' +
  encodeURIComponent(RUNTIME_AUTH_ORIGIN) +
  ':' +
  encodeURIComponent(RUNTIME_AUTH_TENANT_ID);
const GOOGLE_IDENTITY_STUB = String.raw`
(function createGoogleIdentityStub() {
  const globalObject = window;
  const googleNamespace = globalObject.google || (globalObject.google = {});
  const accountsNamespace = googleNamespace.accounts || (googleNamespace.accounts = {});
  const identityNamespace = accountsNamespace.id || (accountsNamespace.id = {});

  identityNamespace.initialize = function initializeIdentity(config) {
    if (!config || typeof config !== 'object') {
      return;
    }

    const baseline = globalObject.__googleInitConfig || {};
    const payload = {};

    if (config.client_id) {
      payload.client_id = String(config.client_id);
    }
    if (config.nonce) {
      payload.nonce = String(config.nonce);
    }

    if (Object.keys(payload).length) {
      globalObject.__googleInitConfig = Object.assign({}, baseline, payload);
    }

    if (typeof config.callback === 'function') {
      identityNamespace.__callback = config.callback;
    }
  };

  identityNamespace.renderButton = function renderIdentityButton(element, options) {
    if (!element) {
      return;
    }
    const hostDocument = element.ownerDocument || document;
    element.innerHTML = '';
    const buttonElement = hostDocument.createElement('button');
    buttonElement.setAttribute('type', 'button');
    buttonElement.setAttribute('data-mpr-google-sentinel', 'true');
    buttonElement.setAttribute('data-google-state', options.state);
    const defaultLabel = options && options.text === 'signin_with'
      ? 'Sign in with Google'
      : 'Continue with Google';
    buttonElement.textContent = defaultLabel;
    buttonElement.setAttribute('aria-label', defaultLabel);
    if (options && typeof options.click_listener === 'function') {
      buttonElement.addEventListener('click', options.click_listener);
    }
    element.appendChild(buttonElement);
  };

  identityNamespace.prompt = function promptIdentity() {};
})();
`;
const REPOSITORY_ROOT = join(__dirname, '../../..');
const WORKBENCH_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/workbench.html'),
).href;
const THEME_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/theme-toggle.html'),
).href;
const FOOTER_TEXT_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/footer-text-only.html'),
).href;
const FOOTER_PRIVACY_HIDDEN_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/footer-privacy-hidden.html'),
).href;
const FOOTER_FLEX_UTILITY_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/footer-flex-utility.html'),
).href;
const FOOTER_MULTIMODE_TOGGLE_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/footer-multimode-toggle.html'),
).href;
const FOOTER_MULTIMODE_SQUARE_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/footer-multimode-square.html'),
).href;
const FOOTER_MULTIMODE_CONFLICT_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/footer-multimode-conflict.html'),
).href;
const FOOTER_TOGGLE_DEMO_CONFIG_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/footer-toggle-demo-config.html'),
).href;
const BAND_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/band-default.html'),
).href;
const CARD_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/mpr-card.html'),
).href;
const ENTITY_WORKSPACE_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/entity-workspace.html'),
).href;
const FULL_LAYOUT_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/layout-full.html'),
).href;
const HORIZONTAL_LINKS_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/horizontal-links.html'),
).href;
const DROPDOWN_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/dropdown.html'),
).href;
const USER_MENU_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/user-menu.html'),
).href;
const AUTH_TRANSITION_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/auth-transition.html'),
).href;
const AUTH_PROVIDER_CHOOSER_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/auth-provider-chooser.html'),
).href;
const LOGIN_BUTTON_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/login-button.html'),
).href;
const CONFIG_LOADER_FIXTURE_URL = 'https://static.fixture.test/config-loader.html';
const HEADER_USER_MENU_OVERFLOW_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/header-user-menu-overflow.html'),
).href;
const LEGAL_DOCUMENT_FIXTURE_URL = pathToFileURL(
  join(REPOSITORY_ROOT, 'tests/e2e/fixtures/legal-document.html'),
).href;

const SELECTORS = Object.freeze({
  googleButton: '[data-mpr-header="auth-actions"] [data-mpr-auth-action="google"]',
  headerNavLinks: '[data-mpr-header="nav"] a',
  footerThemeControl: '[data-mpr-footer="theme-toggle"] [data-mpr-theme-toggle="control"]',
  footerThemeWrapper: '[data-mpr-footer="theme-toggle"]',
  footerDropupButton: '[data-mpr-footer="dropdown"] [data-mpr-dropdown="trigger"]',
  footerMenu: '[data-mpr-footer="dropdown"] [data-mpr-dropdown="panel"]',
  footerPrefix: '[data-mpr-footer="prefix"]',
  eventLogEntries: '#event-log [data-test="event-log-entry"]',
  bootstrapGrid: '[data-test="bootstrap-grid"]',
  bandCardEventLog: '[data-test="band-event-log-card"].mpr-band__card',
  bandCardIntegration: '[data-test="band-integration-card"].mpr-band__card',
  standaloneCard: 'mpr-card#fixture-card',
  standaloneCardEventEntries: '#card-event-log [data-test="card-event-entry"]',
});

const LOCAL_ASSETS = Object.freeze({
  bundle: readLocalAsset('mpr-ui.js'),
  styles: readLocalAsset('mpr-ui.css'),
  config: readLocalAsset('mpr-ui-config.js'),
  yamlParser: readLocalAsset('node_modules/js-yaml/dist/browser/js-yaml.umd.min.js'),
  configLoaderFixture: readLocalAsset('tests/e2e/fixtures/config-loader.html'),
});

const RUNTIME_APPLE_RETURN_TO = '/app/?billing_plan=pro&label=Apple%2bSign%20In+Plan';

const AUTH_ONLY_RUNTIME_CONFIG = String.raw`environments:
  - description: "Cross-origin auth-only fixture"
    origins:
      - "https://static.fixture.test"
    auth:
      tauthUrl: "${RUNTIME_AUTH_ORIGIN}"
      tenantId: "${RUNTIME_AUTH_TENANT_ID}"
      logoutPath: "/auth/logout"
      sessionPath: "${RUNTIME_SESSION_PATH}"
      providers:
        google:
          enabled: true
          clientId: "fixture-config-client"
          loginPath: "/auth/google"
          noncePath: "/auth/nonce"
        apple:
          enabled: true
          startPath: "/auth/apple/start"
          returnTo: "${RUNTIME_APPLE_RETURN_TO}"
          label: "Sign in with Apple"
        password:
          enabled: true
      password:
        loginPath: "/auth/password/login"
        signupPath: "/auth/password/signup"
        verifyEmailPath: "/auth/password/verify-email"
        resetStartPath: "/auth/password/reset/start"
        resetCompletePath: "/auth/password/reset/complete"
      account:
        passwordChangePath: "/auth/account/password/change"
        passwordLinkStartPath: "/auth/account/password/link/start"
        passwordLinkVerifyPath: "/auth/account/password/link/verify"
        googleLinkPath: "/auth/account/google/link"
        unlinkPath: "/auth/account/unlink"
        disablePath: "/auth/account/disable"
        profilePath: "/auth/account"
`;

/**
 * Answers nonce requests on a file fixture, which has no TAuth origin.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function answerNonceRequests(page) {
  await page.addInitScript(() => {
    const sendRequest = window.fetch.bind(window);
    window.fetch = (url, init) => (String(url).endsWith('/auth/nonce')
      ? Promise.resolve(Response.json({ nonce: 'fixture-google-nonce' }))
      : sendRequest(url, init));
  });
}

/**
 * Opens the workbench fixture while serving the local bundle/styles.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitWorkbenchFixture(page) {
  await Promise.all([
    answerNonceRequests(page),
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
    routeLocalAsset(page, GOOGLE_IDENTITY_URL, GOOGLE_IDENTITY_STUB, 'application/javascript'),
  ]);
  await page.goto(WORKBENCH_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the full layout fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFullLayoutFixture(page) {
  await Promise.all([
    answerNonceRequests(page),
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
    routeLocalAsset(page, GOOGLE_IDENTITY_URL, GOOGLE_IDENTITY_STUB, 'application/javascript'),
  ]);
  await page.goto(FULL_LAYOUT_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the horizontal-links fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitHorizontalLinksFixture(page) {
  await Promise.all([
    answerNonceRequests(page),
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
    routeLocalAsset(page, GOOGLE_IDENTITY_URL, GOOGLE_IDENTITY_STUB, 'application/javascript'),
  ]);
  await page.goto(HORIZONTAL_LINKS_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Loads the standalone and footer dropdown fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitDropdownFixture(page) {
  await routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript');
  await routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css');
  await page.goto(DROPDOWN_FIXTURE_URL);
}

/**
 * Opens the theme toggle fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitThemeFixturePage(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(THEME_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the text-only footer fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFooterTextFixturePage(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(FOOTER_TEXT_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the footer fixture that hides the privacy link entirely.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFooterPrivacyHiddenFixturePage(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(FOOTER_PRIVACY_HIDDEN_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the footer fixture that relies on a host-level flex utility class.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFooterFlexUtilityFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(FOOTER_FLEX_UTILITY_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the footer fixture that wires four modes but forces a toggle variant.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFooterMultimodeToggleFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(FOOTER_MULTIMODE_TOGGLE_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the footer fixture that defaults to the square variant with four modes.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFooterMultimodeSquareFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(FOOTER_MULTIMODE_SQUARE_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the footer fixture where theme config encodes a square variant but the host requests a toggle.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFooterMultimodeConflictFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(FOOTER_MULTIMODE_CONFLICT_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the footer fixture that mirrors the documented demo configuration.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitFooterToggleDemoConfigFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(FOOTER_TOGGLE_DEMO_CONFIG_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the band fixture page with local assets to exercise container-only bands.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitBandFixturePage(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(BAND_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the standalone card fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitCardFixturePage(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(CARD_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the entity workspace fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitEntityWorkspaceFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(ENTITY_WORKSPACE_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the user menu fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitUserMenuFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(USER_MENU_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the auth-transition fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitAuthTransitionFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
    routeLocalAsset(page, GOOGLE_IDENTITY_URL, GOOGLE_IDENTITY_STUB, 'application/javascript'),
  ]);
  await page.goto(AUTH_TRANSITION_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the auth provider chooser fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitAuthProviderChooserFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(AUTH_PROVIDER_CHOOSER_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the standalone login-button fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitLoginButtonFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(LOGIN_BUTTON_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the config-loader fixture with an auth-only cross-origin runtime config.
 * @param {import('@playwright/test').Page} page
 * @param {string} [query]
 * @returns {Promise<void>}
 */
async function visitConfigLoaderFixture(page, query) {
  await page.addInitScript((restoreHintKey) => {
    window.localStorage.setItem(restoreHintKey, '1');
  }, RUNTIME_RESTORE_HINT_KEY);
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL + '*', LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
    routeLocalAsset(page, CDN_CONFIG_URL, LOCAL_ASSETS.config, 'application/javascript'),
    routeLocalAsset(page, YAML_PARSER_URL, LOCAL_ASSETS.yamlParser, 'application/javascript'),
    routeLocalAsset(page, GOOGLE_IDENTITY_URL, GOOGLE_IDENTITY_STUB, 'application/javascript'),
    routeLocalAsset(page, CONFIG_LOADER_FIXTURE_URL + '*', LOCAL_ASSETS.configLoaderFixture, 'text/html'),
    routeRuntimeConfig(page),
    routeRuntimeSession(page),
    routeRuntimeNonce(page),
  ]);
  const fixtureUrl = query ? CONFIG_LOADER_FIXTURE_URL + '?' + query : CONFIG_LOADER_FIXTURE_URL;
  await page.goto(fixtureUrl, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the header fixture that exercises slotted mpr-user dropdown overflow behavior.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitHeaderUserMenuOverflowFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
    routeLocalAsset(page, GOOGLE_IDENTITY_URL, GOOGLE_IDENTITY_STUB, 'application/javascript'),
  ]);
  await page.goto(HEADER_USER_MENU_OVERFLOW_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Opens the legal-document fixture with local assets.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function visitLegalDocumentFixture(page) {
  await Promise.all([
    routeLocalAsset(page, CDN_BUNDLE_URL, LOCAL_ASSETS.bundle, 'application/javascript'),
    routeLocalAsset(page, CDN_STYLES_URL, LOCAL_ASSETS.styles, 'text/css'),
  ]);
  await page.goto(LEGAL_DOCUMENT_FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
}

/**
 * Reads a repository-local asset.
 * @param {string} relativePath
 * @returns {string}
 */
function readLocalAsset(relativePath) {
  return readFileSync(join(REPOSITORY_ROOT, relativePath), 'utf8');
}

const TOGGLE_PSEUDO_ELEMENT = '::before';

/**
 * Captures the pseudo-element transform, background colour, and checkbox state.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 * @returns {Promise<{ transform: string, background: string, checked: boolean }>}
 */
async function captureToggleSnapshot(page, selector) {
  const handle = page.locator(selector).first();
  return handle.evaluate((element, pseudoElement) => {
    const ownerWindow = element.ownerDocument?.defaultView;
    if (!ownerWindow) {
      throw new Error('Missing owner window for toggle snapshot');
    }
    const variant = element.getAttribute('data-variant') || 'switch';
    if (variant === 'square') {
      const grid = element.querySelector('[data-mpr-theme-toggle="grid"]');
      const dot = element.querySelector('[data-mpr-theme-toggle="dot"]');
      const gridRect = grid?.getBoundingClientRect();
      const dotRect = dot?.getBoundingClientRect();
      return {
        variant,
        mode: element.getAttribute('data-square-mode') || '',
        index: Number(element.getAttribute('data-square-index') || '0'),
        dot: gridRect && dotRect
          ? {
              x: dotRect.left - gridRect.left,
              y: dotRect.top - gridRect.top,
            }
          : null,
        boxShadow: null,
      };
    }

    const pseudo = ownerWindow.getComputedStyle(element, pseudoElement);
    const control = ownerWindow.getComputedStyle(element);

    function parseTranslateX(transformValue) {
      if (!transformValue || transformValue === 'none') {
        return 0;
      }
      if (transformValue.startsWith('matrix3d(')) {
        const values = transformValue
          .slice(9, -1)
          .split(',')
          .map((entry) => parseFloat(entry.trim()));
        return Number.isFinite(values[12]) ? values[12] : 0;
      }
      if (transformValue.startsWith('matrix(')) {
        const values = transformValue
          .slice(7, -1)
          .split(',')
          .map((entry) => parseFloat(entry.trim()));
        return Number.isFinite(values[4]) ? values[4] : 0;
      }
      return 0;
    }

    function toFloat(value, fallback) {
      const parsed = parseFloat(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    }

    const transform = pseudo.getPropertyValue('transform');
    const translateX = parseTranslateX(transform);
    const knobWidth = toFloat(pseudo.getPropertyValue('width'), 0);
    const offset = toFloat(pseudo.getPropertyValue('left'), 0);
    const trackWidth = element.getBoundingClientRect().width || 0;
    const travelVar = toFloat(control.getPropertyValue('--mpr-theme-toggle-travel'), Number.NaN);
    const travelDistance = Number.isFinite(travelVar)
      ? travelVar
      : trackWidth - knobWidth - offset * 2;
    const expectedTravel = Math.max(0, trackWidth - knobWidth - offset * 2);
    const borderWidth = toFloat(control.getPropertyValue('border-top-width'), 0);

    return {
      variant,
      transform,
      background: pseudo.getPropertyValue('background-color'),
      checked: Boolean(
        /** @type {HTMLInputElement | undefined} */ (element).checked
      ),
      translateX,
      travelDistance,
      expectedTravel,
      boxShadow: (pseudo.getPropertyValue('box-shadow') || 'none').trim(),
      borderWidth,
    };
  }, TOGGLE_PSEUDO_ELEMENT);
}

/**
 * Captures background/text colour snapshots for the provided selectors.
 * @param {import('@playwright/test').Page} page
 * @param {string[]} selectors
 * @returns {Promise<Array<{ background: string, color: string } | null>>}
 */
function captureColorSnapshots(page, selectors) {
  return page.evaluate((targetSelectors) => {
    return targetSelectors.map((selector) => {
      const element = document.querySelector(selector);
      if (!element) {
        return null;
      }
      const style = window.getComputedStyle(element);
      return {
        background: style.getPropertyValue('background-color'),
        color: style.getPropertyValue('color'),
      };
    });
  }, selectors);
}

/**
 * Captures footer drop-up button offsets relative to its container.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{ offsetRight: number, offsetBottom: number } | null>}
 */
function captureDropUpMetrics(page) {
  return page.evaluate(() => {
    const footer = document.querySelector('footer.mpr-footer');
    const inner = document.querySelector('[data-mpr-footer="inner"]');
    const button = document.querySelector(
      '[data-mpr-footer="dropdown"] [data-mpr-dropdown="trigger"]',
    );
    if (!footer || !inner || !button) {
      return null;
    }
    const footerRect = footer.getBoundingClientRect();
    const innerRect = inner.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    return {
      offsetRight: innerRect.right - buttonRect.right,
      offsetBottom: footerRect.bottom - buttonRect.bottom,
    };
  });
}

/**
 * Reads the event log entry texts for assertions.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<string[]>}
 */
function readEventLogEntries(page) {
  return page.evaluate((selector) => {
    return Array.from(document.querySelectorAll(selector)).map((element) =>
      element.textContent ? element.textContent.trim() : '',
    );
  }, SELECTORS.eventLogEntries);
}

/**
 * Intercepts a CDN request and responds with a local asset payload.
 * @param {import('@playwright/test').Page} page
 * @param {string | RegExp} url
 * @param {string} body
 * @param {string} contentType
 * @returns {Promise<void>}
 */
async function routeLocalAsset(page, url, body, contentType) {
  await page.route(url, (route) => {
    route.fulfill({
      status: 200,
      headers: {
        'content-type': contentType,
      },
      body,
    });
  });
}

/**
 * Serves the browser-facing auth runtime config with CORS for the static fixture.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function routeRuntimeConfig(page) {
  await page.route(RUNTIME_CONFIG_URL, (route) => {
    route.fulfill({
      status: 200,
      headers: {
        'access-control-allow-origin': '*',
        'content-type': 'application/x-yaml; charset=utf-8',
      },
      body: AUTH_ONLY_RUNTIME_CONFIG,
    });
  });
}

/**
 * Serves the configured cross-origin session endpoint for hinted restore.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function routeRuntimeSession(page) {
  await page.route(RUNTIME_SESSION_URL, (route) => {
    route.fulfill({
      status: 204,
      headers: {
        'access-control-allow-credentials': 'true',
        'access-control-allow-headers': 'x-requested-with,x-tauth-tenant',
        'access-control-allow-methods': 'GET,OPTIONS',
        'access-control-allow-origin': 'https://static.fixture.test',
      },
    });
  });
}

/**
 * Serves the configured cross-origin Google nonce endpoint.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function routeRuntimeNonce(page) {
  await page.route(RUNTIME_NONCE_URL, (route) => {
    route.fulfill({
      status: 200,
      headers: {
        'access-control-allow-credentials': 'true',
        'access-control-allow-headers': 'content-type,x-requested-with,x-tauth-tenant',
        'access-control-allow-methods': 'POST,OPTIONS',
        'access-control-allow-origin': 'https://static.fixture.test',
        'content-type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({ nonce: 'fixture-google-nonce' }),
    });
  });
}

module.exports = {
  googleIdentityStub: GOOGLE_IDENTITY_STUB,
  visitWorkbenchFixture,
  visitFullLayoutFixture,
  visitHorizontalLinksFixture,
  visitDropdownFixture,
  visitThemeFixturePage,
  visitFooterTextFixturePage,
  visitFooterPrivacyHiddenFixturePage,
  visitFooterFlexUtilityFixture,
  visitFooterMultimodeToggleFixture,
  visitFooterMultimodeSquareFixture,
  visitFooterMultimodeConflictFixture,
  visitFooterToggleDemoConfigFixture,
  visitBandFixturePage,
  visitCardFixturePage,
  visitEntityWorkspaceFixture,
  visitUserMenuFixture,
  visitAuthTransitionFixture,
  visitAuthProviderChooserFixture,
  visitLoginButtonFixture,
  visitConfigLoaderFixture,
  visitHeaderUserMenuOverflowFixture,
  visitLegalDocumentFixture,
  captureToggleSnapshot,
  captureColorSnapshots,
  captureDropUpMetrics,
  readEventLogEntries,
  bundleUrl: CDN_BUNDLE_URL,
  runtimeAppleReturnTo: RUNTIME_APPLE_RETURN_TO,
  runtimeSessionUrl: RUNTIME_SESSION_URL,
  selectors: SELECTORS,
};
