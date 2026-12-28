// @ts-check

import {
  AUTH_DEMO_ASSET,
  AUTH_DEMO_EVENT,
  AUTH_DEMO_TEXT,
  AUTH_SURFACE,
  AUTH_VIEW,
  SESSION_PASSWORD_MODES,
  createAuthDemoLink,
  readAuthDemoRoute,
} from './auth-constants.js';
import { sourceRoot } from './demo.js';
import { bindProviderPreview } from './auth-provider-chooser.js';
import { bindAuthStatus } from './status-panel.js';
import { bindSettingsDialog, SETTINGS_MENU_ACTION } from './tauth-settings-modal.js';

const AUTH_OWNER_SELECTOR = '#demo-auth-owner';
const CHALLENGE_ATTRIBUTE = 'token-fragment-parameter';
const CHALLENGE_PARAMETER = 'token';
const AUTH_LIVE_FLOWS = Object.freeze({
  [AUTH_VIEW.SIGN_IN]: {
    title: AUTH_DEMO_TEXT.signIn,
    template: 'auth-sign-in-template',
    form: 'mpr-password-auth',
    selection: 'mode',
  },
  [AUTH_VIEW.ACCOUNT]: {
    title: AUTH_DEMO_TEXT.account,
    template: 'auth-account-template',
    form: 'mpr-account-panel',
    selection: 'action',
  },
});
const SETTINGS_MENU = Object.freeze([{ label: AUTH_DEMO_TEXT.settings, action: SETTINGS_MENU_ACTION }]);

/** @typedef {ReturnType<typeof readAuthDemoRoute>} AuthDemoRoute */

/**
 * @param {ParentNode} root
 * @param {string} selector
 * @returns {HTMLElement}
 */
function requireElement(root, selector) {
  const element = root.querySelector(selector);
  if (!(element instanceof HTMLElement)) {
    throw new Error('Missing authentication demo element: ' + selector);
  }
  return element;
}

/**
 * @param {HTMLElement} host
 * @param {string} templateId
 */
function mountTemplate(host, templateId) {
  const template = document.getElementById(templateId);
  if (!(template instanceof HTMLTemplateElement)) {
    throw new Error('Missing authentication demo template: ' + templateId);
  }

  host.replaceChildren(template.content.cloneNode(true));
  sourceRoot.then(root => {
    if (!root) return;
    for (const link of host.querySelectorAll('a[data-source]')) link.setAttribute('href', root + link.getAttribute('data-source'));
  });
}

/**
 * Loads only the bootstrap selected for this page view.
 * @param {string} source
 * @returns {Promise<void>}
 */
function loadScript(source) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = source;
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => {
      reject(new Error('Unable to load authentication demo asset: ' + source));
    }, { once: true });
    document.head.append(script);
  });
}

/**
 * @param {ParentNode} scope
 * @param {string} dimension
 * @param {string} selected
 * @param {(value: string) => string} hrefFor
 */
function configureNavigation(scope, dimension, selected, hrefFor) {
  const attribute = 'data-auth-' + dimension;
  for (const link of scope.querySelectorAll('a[' + attribute + ']')) {
    const value = link.getAttribute(attribute);
    link.setAttribute('href', hrefFor(value));
    if (value === selected) link.setAttribute('aria-current', 'page');
  }
}

/**
 * @param {HTMLElement} host
 * @param {AuthDemoRoute} route
 * @param {typeof AUTH_LIVE_FLOWS[keyof typeof AUTH_LIVE_FLOWS]} flow
 */
function mountFlow(host, route, flow) {
  mountTemplate(host, flow.template);
  const form = requireElement(host, flow.form);
  const picker = host.querySelector('[data-auth-flow]');
  if (!(picker instanceof HTMLSelectElement)) {
    throw new Error('Missing authentication demo flow selector');
  }

  if (route.challenge !== null) {
    picker.value = route.challenge;
    form.setAttribute(flow.selection, route.challenge);
    form.setAttribute(CHALLENGE_ATTRIBUTE, CHALLENGE_PARAMETER);
  }

  picker.addEventListener('change', () => {
    form.removeAttribute(CHALLENGE_ATTRIBUTE);
    form.setAttribute(flow.selection, picker.value);
  });
  form.addEventListener(AUTH_DEMO_EVENT.PASSWORD_MODE_CHANGED, () => {
    picker.value = form.getAttribute(flow.selection);
  });
}

/**
 * @param {HTMLElement} host
 * @param {AuthDemoRoute} route
 * @param {typeof AUTH_LIVE_FLOWS[keyof typeof AUTH_LIVE_FLOWS]} flow
 */
function mountLiveDemo(host, route, flow) {
  mountTemplate(host, 'auth-live-template');
  requireElement(host, '[data-auth-title]').textContent = flow.title;
  const placement = requireElement(host, '[data-auth-placement]');
  placement.hidden = route.challenge !== null;
  if (!placement.hidden) {
    configureNavigation(placement, 'surface', route.surface, (surface) => createAuthDemoLink(route.view, surface));
  }

  mountTemplate(requireElement(host, '[data-auth-owner-slot]'), 'auth-owner-' + route.surface);
  const owner = requireElement(host, AUTH_OWNER_SELECTOR);
  const userMenu = requireElement(host, 'mpr-user');
  const logoutLink = createAuthDemoLink(AUTH_VIEW.SIGN_IN, route.surface);
  owner.setAttribute('logout-url', logoutLink);
  userMenu.setAttribute('logout-url', logoutLink);
  userMenu.setAttribute('menu-items', JSON.stringify(SETTINGS_MENU));

  const flowSlot = requireElement(host, '[data-auth-flow-slot]');
  mountFlow(flowSlot, route, flow);
  if (route.view === AUTH_VIEW.SIGN_IN) {
    const toggle = requireElement(host, '[data-email-toggle]');
    const ownerSlot = requireElement(host, '[data-auth-owner-slot]');
    function setEmailView(expanded) {
      flowSlot.hidden = !expanded;
      ownerSlot.hidden = expanded;
      toggle.setAttribute('aria-expanded', String(expanded));
      const signedIn = owner.getAttribute('data-mpr-auth-status') === 'authenticated';
      const backLabel = signedIn ? AUTH_DEMO_TEXT.session : AUTH_DEMO_TEXT.providers;
      toggle.textContent = expanded ? backLabel : AUTH_DEMO_TEXT.emailFlows;
      toggle.hidden = signedIn && !expanded;
    }
    setEmailView(route.challenge !== null || location.hash === '#email-flows');
    toggle.addEventListener('click', () => setEmailView(flowSlot.hidden));
    owner.addEventListener(AUTH_DEMO_EVENT.STATUS_CHANGED, () => setEmailView(!flowSlot.hidden));
    flowSlot.querySelector(flow.form).addEventListener(AUTH_DEMO_EVENT.PASSWORD_STATUS, /** @param {CustomEvent} event */ event => {
      const { mode, status } = event.detail;
      if (status === 'success' && SESSION_PASSWORD_MODES.includes(mode)) setEmailView(false);
    });
  }
  if (location.hash === '#diagnostics') requireElement(host, '#diagnostics').setAttribute('open', '');
  bindAuthStatus(owner, requireElement(host, '[data-demo-auth-status]'));

  const dialog = document.getElementById('demo-settings-modal');
  if (!(dialog instanceof HTMLDialogElement)) {
    throw new Error('Missing authentication demo settings dialog');
  }
  requireElement(dialog, '[data-auth-settings-account]').setAttribute(
    'href', createAuthDemoLink(AUTH_VIEW.ACCOUNT, route.surface),
  );
  bindSettingsDialog(userMenu, dialog);
}

async function initAuthDemo() {
  const route = readAuthDemoRoute(new URLSearchParams(window.location.search));
  const host = requireElement(document, '[data-auth-example]');
  configureNavigation(document, 'view', route.view, (view) => createAuthDemoLink(view, route.surface));

  if (route.view === AUTH_VIEW.PROVIDERS) {
    const preview = requireElement(host, '[data-auth-preview]');
    bindProviderPreview(preview);
    await loadScript(AUTH_DEMO_ASSET.BUNDLE);
    preview.hidden = false;
    return;
  }

  const flow = AUTH_LIVE_FLOWS[route.view];
  mountLiveDemo(host, route, flow);
  await loadScript(AUTH_DEMO_ASSET.CONFIG_LOADER);
  const { MPRUI } = /** @type {Window & typeof globalThis & {
    MPRUI: { whenAutoOrchestrationReady: () => Promise<void | false> }
  }} */ (window);
  if (await MPRUI.whenAutoOrchestrationReady() === false) {
    mountTemplate(host, 'auth-preview-limit');
    requireElement(host, '[data-auth-title]').textContent = flow.title;
    return;
  }
  requireElement(host, '[data-auth-live]').hidden = false;
}

initAuthDemo().catch((error) => {
  requireElement(document, '[data-auth-example]').replaceChildren();
  const errorPanel = requireElement(document, '[data-auth-startup-error]');
  errorPanel.textContent = AUTH_DEMO_TEXT.startupError;
  errorPanel.hidden = false;
  console.error('Authentication demo bootstrap failed:', error);
});
